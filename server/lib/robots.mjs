// robots.txt support (RFC 9309 subset) for page-watch and radar polling. Links a member adds by hand are not checked.
// Rules: the group naming our product token beats the '*' group, the longest matching Allow/Disallow wins (Allow on a tie),
// '*' matches any run of characters and a trailing '$' anchors the end. A missing file (any 4xx) allows everything.
// Deviation from RFC 9309 section 2.3.1.4: a server error or network failure allows fetching for a short time instead of
// disallowing everything; set whenUnreachable: 'disallow' for the strict reading.
// Untrusted input: lines, rules and pattern length are capped and matching never uses backtracking regexes.

export const DEFAULT_USER_AGENT = 'PropertyGuruOracle/1 (+knowledge-refresh)';

const MAX_LINES = 20000;
const MAX_RULES = 5000;
const MAX_RULE_LENGTH = 2048;
const MAX_PATH_LENGTH = 4096;
const ROBOTS_MAX_BYTES = 1 << 20; // RFC 9309 asks parsers to handle at least 500 KiB

const productToken = (value) => {
  const m = /^[A-Za-z0-9_-]+/.exec(String(value || '').trim());
  return m ? m[0].toLowerCase() : '';
};

const isHex = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const isUnreserved = (b) => (b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || b === 45 || b === 46 || b === 95 || b === 126;

// Percent-encode non-ASCII as UTF-8, decode escaped unreserved characters, upper-case the other escapes (RFC 9309 section 2.2.2).
function normalizePath(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 37 && i + 2 < text.length && isHex(text.charCodeAt(i + 1)) && isHex(text.charCodeAt(i + 2))) {
      const hex = text.slice(i + 1, i + 3);
      const byte = parseInt(hex, 16);
      out += isUnreserved(byte) ? String.fromCharCode(byte) : `%${hex.toUpperCase()}`;
      i += 2;
    } else if (code < 128) {
      out += text[i];
    } else {
      const cp = text.codePointAt(i);
      if (cp > 0xffff) i++;
      for (const byte of Buffer.from(String.fromCodePoint(cp), 'utf8')) out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  }
  return out;
}

function compileRule(allow, value) {
  let pattern = normalizePath(value);
  const anchored = pattern.endsWith('$');
  if (anchored) pattern = pattern.slice(0, -1);
  return { allow, length: value.length, segments: pattern.split('*'), anchored };
}

// Linear glob match: the first segment is anchored at the start, middle segments are found left to right, the last may be anchored at the end.
function ruleMatches(rule, path) {
  const segs = rule.segments;
  if (!path.startsWith(segs[0])) return false;
  let pos = segs[0].length;
  if (segs.length === 1) return rule.anchored ? path.length === pos : true;
  for (let i = 1; i < segs.length - 1; i++) {
    const at = path.indexOf(segs[i], pos);
    if (at < 0) return false;
    pos = at + segs[i].length;
  }
  const last = segs[segs.length - 1];
  if (rule.anchored) return path.length - last.length >= pos && path.endsWith(last);
  return path.indexOf(last, pos) >= 0;
}

// Returns { groups: [{ agents: ['*' | 'token'], rules: [...] }] }. Unknown lines (sitemap, crawl-delay, ...) are skipped without ending a group.
export function parseRobots(input) {
  let text = String(input ?? '');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const groups = [];
  let cur = null;
  let rules = 0;
  const lines = text.split(/\r\n|\r|\n/, MAX_LINES);
  for (let line of lines) {
    const hash = line.indexOf('#');
    if (hash >= 0) line = line.slice(0, hash);
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      if (!cur || cur.hasRules) {
        cur = { agents: [], rules: [], hasRules: false };
        groups.push(cur);
      }
      cur.agents.push(value === '*' ? '*' : productToken(value));
    } else if (field === 'allow' || field === 'disallow') {
      if (!cur) continue; // rules outside a group are ignored
      cur.hasRules = true;
      if (!value || value.length > MAX_RULE_LENGTH || rules >= MAX_RULES) continue; // an empty Disallow means "nothing is blocked"
      cur.rules.push(compileRule(field === 'allow', value));
      rules++;
    }
  }
  return { groups: groups.map(({ agents, rules: r }) => ({ agents, rules: r })) };
}

// pathAndQuery is the URL path plus query, e.g. '/a/b?x=1'.
export function robotsAllows(parsed, userAgent, pathAndQuery) {
  const token = productToken(userAgent);
  const path = normalizePath(String(pathAndQuery || '/').slice(0, MAX_PATH_LENGTH));
  if (path === '/robots.txt') return true;
  let specific = false;
  const rules = [];
  for (const g of parsed.groups) {
    if (token && g.agents.includes(token)) {
      specific = true;
      for (const r of g.rules) rules.push(r);
    }
  }
  if (!specific) {
    for (const g of parsed.groups) {
      if (g.agents.includes('*')) for (const r of g.rules) rules.push(r);
    }
  }
  let best = null;
  for (const r of rules) {
    if (!ruleMatches(r, path)) continue;
    if (!best || r.length > best.length || (r.length === best.length && r.allow && !best.allow)) best = r;
  }
  return best ? best.allow : true;
}

const PASS_THROUGH = ['allowPrivate', 'lookup', 'ca', 'fetchImpl', 'signal', 'timeoutMs', 'idleTimeoutMs'];

// fetchResource is the fetcher from ./fetcher.mjs (or any function with the same shape). fetchOptions may carry allowPrivate, lookup and
// similar transport settings; credentials are never forwarded to robots.txt requests.
export function createRobotsChecker({
  fetchResource,
  userAgent = DEFAULT_USER_AGENT,
  ttlMs = 3_600_000,
  errorTtlMs = 60_000,
  fetchOptions = {},
  whenUnreachable = 'allow',
  now = Date.now,
  maxEntries = 500,
} = {}) {
  if (typeof fetchResource !== 'function') throw new TypeError('createRobotsChecker needs a fetchResource function.');
  const cache = new Map(); // origin -> { expires, parsed, unreachable }
  const inflight = new Map();
  const transport = {};
  for (const k of PASS_THROUGH) if (fetchOptions[k] !== undefined) transport[k] = fetchOptions[k];

  async function load(origin) {
    let entry;
    try {
      const res = await fetchResource(`${origin}/robots.txt`, {
        timeoutMs: 10_000,
        ...transport,
        userAgent,
        maxBytes: ROBOTS_MAX_BYTES,
        maxRedirects: 5,
        headers: { accept: 'text/plain, */*;q=0.1' },
      });
      entry = { expires: now() + ttlMs, parsed: parseRobots(new TextDecoder('utf-8').decode(res.bytes)), unreachable: false };
    } catch (err) {
      const status = err && err.status;
      if (status >= 400 && status < 500 && status !== 429) entry = { expires: now() + ttlMs, parsed: null, unreachable: false };
      else entry = { expires: now() + errorTtlMs, parsed: null, unreachable: true };
    }
    cache.set(origin, entry);
    if (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return entry;
  }

  function entryFor(origin) {
    const hit = cache.get(origin);
    if (hit && hit.expires > now()) return hit;
    let p = inflight.get(origin);
    if (!p) {
      p = load(origin).finally(() => inflight.delete(origin));
      inflight.set(origin, p);
    }
    return p;
  }

  async function allowed(url) {
    let u;
    try {
      u = new URL(String(url));
    } catch {
      return false;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const entry = await entryFor(u.origin);
    if (entry.unreachable) return whenUnreachable !== 'disallow';
    if (!entry.parsed) return true;
    return robotsAllows(entry.parsed, userAgent, u.pathname + u.search);
  }

  return { allowed, clear: () => cache.clear(), userAgent };
}
