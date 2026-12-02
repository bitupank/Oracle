// Re-checks every source in data/radar-presets.json against the live web.
//   node tools/check-radar-presets.mjs [--file path] [--only id,id] [--group id] [--delay ms] [--timeout ms]
//                                      [--max-age-days n] [--min-ok 0.8] [--offline] [--json]
// Prints the HTTP status, item count and newest item date of every source, then a summary.
//   rss / gnews  must return RSS, Atom or JSON Feed XML/JSON with an item newer than --max-age-days (default 365)
//   itunes       the lookup must return the app
//   page         robots.txt must allow it (read first, so a disallowed page is never fetched) and it must return real HTML (no bot challenge)
// Requests run one at a time and start at least --delay ms apart (default 1000), so the overall rate stays at
// 1 request per second; Google News is spaced further apart. Each request times out after --timeout ms (default 15000).
// Exit code 1 when the file is invalid or fewer than --min-ok (default 0.8) of the checked sources work.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (compatible; PropertyGuruOracleRadar/1.0)';
const KINDS = ['rss', 'gnews', 'itunes', 'page'];
const EVERY = ['1h', '6h', '12h', '1d', '7d'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const HOST_GAP = { 'news.google.com': 2500 };
const ACCEPT_FEED = 'application/rss+xml, application/atom+xml, application/feed+json, application/json, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5';
const ACCEPT_PAGE = 'text/html,application/xhtml+xml,*/*;q=0.8';
const CHALLENGE = /cf-chl|Just a moment|Attention Required|Checking your browser|_Incapsula_|Pardon Our Interruption|Request unsuccessful|px-captcha|datadome|captcha-delivery|Access Denied|Enable JavaScript and cookies|Verify you are human/i;

const opt = { file: path.join(ROOT, 'data/radar-presets.json'), only: [], group: '', delay: 1000, timeout: 15000, maxAgeDays: 365, minOk: 0.8, offline: false, json: false };
const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) {
  const own = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  console.log(own.slice(0, own.findIndex((l) => !l.startsWith('//'))).map((l) => l.slice(3)).join('\n'));
  process.exit(0);
}
for (let i = 0; i < argv.length; i++) {
  const [flag, inline] = argv[i].split(/=(.*)/s);
  const value = () => (inline !== undefined ? inline : argv[++i]);
  if (flag === '--file') opt.file = path.resolve(value());
  else if (flag === '--only') opt.only = String(value()).split(',').filter(Boolean);
  else if (flag === '--group') opt.group = String(value());
  else if (flag === '--delay') opt.delay = Number(value());
  else if (flag === '--timeout') opt.timeout = Number(value());
  else if (flag === '--max-age-days') opt.maxAgeDays = Number(value());
  else if (flag === '--min-ok') opt.minOk = Number(value());
  else if (flag === '--offline') opt.offline = true;
  else if (flag === '--json') opt.json = true;
  else {
    console.error(`Unknown option ${argv[i]}. See the comment at the top of tools/check-radar-presets.mjs.`);
    process.exit(2);
  }
}
if ([opt.delay, opt.timeout, opt.maxAgeDays, opt.minOk].some((n) => !Number.isFinite(n) || n < 0)) {
  console.error('--delay, --timeout, --max-age-days and --min-ok need non-negative numbers.');
  process.exit(2);
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const gnewsUrl = (s) => `https://news.google.com/rss/search?q=${encodeURIComponent(s.query)}&hl=${s.hl}&gl=${s.gl}&ceid=${s.gl}:${s.hl.split('-')[0]}`;
const itunesUrl = (s) => `https://itunes.apple.com/lookup?id=${s.appId}&country=${s.country}`;
const sourceUrl = (s) => (s.kind === 'gnews' ? gnewsUrl(s) : s.kind === 'itunes' ? itunesUrl(s) : s.url);

// ---------- structure ----------
function validate(doc) {
  const errors = [];
  const warns = [];
  const E = (m) => errors.push(m);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { errors: ['the file must contain a JSON object'], warns };
  if (!ISO.test(str(doc.asOf))) E('asOf must be a YYYY-MM-DD date');
  const groupIds = new Set();
  if (!Array.isArray(doc.groups) || !doc.groups.length) E('groups must be a non-empty array');
  else {
    for (const g of doc.groups) {
      if (!g || !SLUG.test(str(g.id)) || !str(g.title)) E(`bad group ${JSON.stringify(g)}`);
      else if (groupIds.has(g.id)) E(`duplicate group id ${g.id}`);
      else groupIds.add(g.id);
    }
  }
  if (!doc.keywords || typeof doc.keywords !== 'object' || Array.isArray(doc.keywords)) E('keywords must be an object of arrays');
  else {
    for (const [k, list] of Object.entries(doc.keywords)) {
      if (!Array.isArray(list) || !list.length || list.some((w) => !str(w))) E(`keywords.${k} must be a non-empty array of strings`);
      else if (new Set(list.map((w) => w.toLowerCase())).size !== list.length) warns.push(`keywords.${k} has duplicates`);
    }
  }
  if (!Array.isArray(doc.sources) || !doc.sources.length) {
    E('sources must be a non-empty array');
    return { errors, warns };
  }
  const ids = new Set();
  doc.sources.forEach((s, i) => {
    const at = `sources[${i}]${s && s.id ? ` (${s.id})` : ''}`;
    if (!s || typeof s !== 'object') return E(`${at}: not an object`);
    if (!SLUG.test(str(s.id))) E(`${at}: id must use lowercase letters, digits and hyphens`);
    else if (ids.has(s.id)) E(`${at}: duplicate id`);
    else ids.add(s.id);
    if (!groupIds.has(s.group)) E(`${at}: unknown group ${JSON.stringify(s.group)}`);
    if (!str(s.title)) E(`${at}: title is missing`);
    if (!KINDS.includes(s.kind)) return E(`${at}: kind must be one of ${KINDS.join(', ')}`);
    if (!EVERY.includes(s.every)) E(`${at}: every must be one of ${EVERY.join(', ')}`);
    if (!Array.isArray(s.tags) || !s.tags.length || s.tags.some((t) => !str(t))) E(`${at}: tags must be a non-empty array of strings`);
    if (!str(s.region)) E(`${at}: region is missing`);
    const v = s.verified;
    if (!v || !ISO.test(str(v.at)) || !Number.isInteger(v.status)) E(`${at}: verified needs at (YYYY-MM-DD) and status`);
    else if (s.kind !== 'page' && (!Number.isInteger(v.items) || !ISO.test(str(v.latest)) || !['rss', 'atom', 'json'].includes(v.type))) E(`${at}: verified needs items, latest and type (rss, atom or json)`);
    if (s.kind === 'gnews') {
      if (!str(s.query) || !/^[a-z]{2}(-[A-Z]{2})?$/.test(str(s.hl)) || !/^[A-Z]{2}$/.test(str(s.gl))) E(`${at}: gnews needs query, hl (for example en-SG) and gl (for example SG)`);
      else if (s.url !== undefined && s.url !== gnewsUrl(s)) E(`${at}: url does not match query, hl and gl`);
    } else if (s.kind === 'itunes') {
      if (!/^\d+$/.test(String(s.appId)) || !/^[a-z]{2}$/.test(str(s.country))) E(`${at}: itunes needs appId (digits) and country (for example sg)`);
      else if (s.url !== undefined && s.url !== itunesUrl(s)) E(`${at}: url does not match appId and country`);
    } else if (!/^https:\/\/[^\s]+$/.test(str(s.url))) E(`${at}: url must be an https URL`);
    if (s.kind === 'page' && !str(s.why)) E(`${at}: page sources need a short why`);
  });
  for (const id of groupIds) if (!doc.sources.some((s) => s && s.group === id)) warns.push(`group ${id} has no sources`);
  if (doc.sources.length < 60 || doc.sources.length > 90) warns.push(`${doc.sources.length} sources (the target is 60 to 90)`);
  return { errors, warns };
}

// ---------- network ----------
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastStart = 0;
const lastByHost = new Map();
async function pace(host) {
  const next = Math.max(lastStart + opt.delay, (lastByHost.get(host) || 0) + Math.max(opt.delay, HOST_GAP[host] || 0));
  if (next > Date.now()) await sleep(next - Date.now());
  lastStart = Date.now();
  lastByHost.set(host, lastStart);
}
const decodeBody = (buf) => (buf.length > 3 && buf[1] === 0 && buf[3] === 0 ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\uFEFF/, '');

async function get(url, accept) {
  const host = new URL(url).host;
  for (let attempt = 0; ; attempt++) {
    await pace(host);
    let res;
    try {
      const resp = await fetch(url, { redirect: 'follow', headers: { 'user-agent': UA, accept, 'accept-language': 'en' }, signal: AbortSignal.timeout(opt.timeout) });
      res = { status: resp.status, ctype: resp.headers.get('content-type') || '', body: decodeBody(Buffer.from(await resp.arrayBuffer())), retryAfter: Number(resp.headers.get('retry-after')) || 0 };
    } catch (e) {
      const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
      return { status: 0, ctype: '', body: '', error: timedOut ? `timeout after ${opt.timeout / 1000} s` : String((e && e.cause && e.cause.code) || (e && e.message) || e) };
    }
    if ((res.status === 429 || res.status === 503) && attempt === 0) {
      await sleep(Math.min(res.retryAfter || 5, 20) * 1000);
      continue;
    }
    return res;
  }
}

// ---------- parsing ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const text = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (m, n) => ENT[n])
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const tagText = (block, names) => {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'));
    if (m && m[1].trim()) return text(m[1]);
  }
  return '';
};
const toTime = (s) => {
  const t = Date.parse(s || '');
  return Number.isNaN(t) ? null : t;
};

function parseFeed(body) {
  const t = body.trimStart();
  if (t.startsWith('{')) {
    try {
      const j = JSON.parse(t);
      if (Array.isArray(j.items) && (/jsonfeed/i.test(j.version || '') || 'feed_url' in j || 'title' in j)) return { type: 'json', items: j.items.length, times: j.items.map((i) => toTime(i.date_published || i.date_modified)).filter(Boolean) };
    } catch {
      /* not JSON */
    }
    return { reason: 'JSON, but not a JSON Feed' };
  }
  const xml = t.replace(/^(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|\s)+/i, '');
  if (/^<(!doctype html|html)/i.test(t) || /^<html/i.test(xml)) return { reason: CHALLENGE.test(body.slice(0, 20000)) ? 'bot challenge page' : 'HTML instead of a feed' };
  const type = /^<(rss|rdf:RDF)[\s>]/i.test(xml) ? 'rss' : /^<feed[\s>]/i.test(xml) ? 'atom' : '';
  if (!type) return { reason: 'not a feed' };
  const blocks = xml.match(type === 'atom' ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
  const times = blocks.map((b) => toTime(tagText(b, ['pubDate', 'published', 'dc:date', 'issued', 'date', 'updated']))).filter(Boolean);
  return { type, items: blocks.length, times };
}

function parseRobots(body) {
  const groups = [];
  let cur = null;
  let lastAgent = false;
  for (const raw of body.split(/\r?\n/)) {
    const m = raw.replace(/#.*$/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (!cur || !lastAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(m[2].trim().toLowerCase());
      lastAgent = true;
    } else {
      lastAgent = false;
      if (cur && (key === 'allow' || key === 'disallow')) cur.rules.push({ allow: key === 'allow', pattern: m[2].trim() });
    }
  }
  return groups;
}
function matchingRule(groups, target) {
  let own = groups.filter((g) => g.agents.some((a) => a !== '*' && 'propertyguruoracleradar'.includes(a)));
  if (!own.length) own = groups.filter((g) => g.agents.includes('*'));
  let best = null;
  for (const r of own.flatMap((g) => g.rules)) {
    if (!r.pattern) continue;
    const re = new RegExp('^' + [...r.pattern].map((c, i, a) => (c === '*' ? '.*' : c === '$' && i === a.length - 1 ? '$' : c.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join(''));
    if (re.test(target) && (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow))) best = r;
  }
  return best;
}
const robots = new Map();
async function robotsAllows(url) {
  const u = new URL(url);
  if (!robots.has(u.origin)) {
    const r = await get(`${u.origin}/robots.txt`, 'text/plain,*/*');
    const usable = r.status >= 200 && r.status < 300 && !/^\s*<(!doctype|html)/i.test(r.body);
    robots.set(u.origin, { groups: usable ? parseRobots(r.body) : [], reachable: r.status > 0 && r.status < 500 });
  }
  const rec = robots.get(u.origin);
  if (!rec.reachable) return { allowed: false, why: 'robots.txt unreachable' };
  const rule = matchingRule(rec.groups, u.pathname + u.search);
  return rule && !rule.allow ? { allowed: false, why: `robots.txt disallows ${rule.pattern}` } : { allowed: true };
}

// ---------- checks ----------
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
async function check(s) {
  const url = sourceUrl(s);
  const res = { id: s.id, group: s.group, kind: s.kind, ok: false, status: 0, items: null, latest: null, type: null, note: '' };
  if (s.kind === 'page') {
    res.type = 'html';
    const rb = await robotsAllows(url);
    if (!rb.allowed) {
      res.note = rb.why;
      return res;
    }
    const r = await get(url, ACCEPT_PAGE);
    res.status = r.status;
    const visible = text(r.body.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' '));
    if (r.error) res.note = r.error;
    else if (r.status < 200 || r.status >= 300) res.note = `HTTP ${r.status}`;
    else if (CHALLENGE.test(r.body.slice(0, 20000))) res.note = 'bot challenge page';
    else if (/^\s*[{[]/.test(r.body) || (r.ctype && !/html/i.test(r.ctype))) res.note = `not HTML (${r.ctype || 'unknown type'})`;
    else if (visible.length < 300) res.note = `thin content (${visible.length} characters of text)`;
    else res.ok = true;
    return res;
  }
  const r = await get(url, ACCEPT_FEED);
  res.status = r.status;
  if (r.error) {
    res.note = r.error;
    return res;
  }
  if (s.kind === 'itunes') {
    let j = null;
    try {
      j = JSON.parse(r.body);
    } catch {
      /* handled below */
    }
    const app = j && Array.isArray(j.results) ? j.results.find((a) => String(a.trackId) === String(s.appId)) : null;
    res.type = 'json';
    res.items = j && Number.isInteger(j.resultCount) ? j.resultCount : 0;
    res.latest = app && app.currentVersionReleaseDate ? app.currentVersionReleaseDate.slice(0, 10) : null;
    if (r.status !== 200) res.note = `HTTP ${r.status}`;
    else if (!app) res.note = 'lookup did not return the app';
    else res.ok = true;
    return res;
  }
  const feed = parseFeed(r.body);
  res.type = feed.type || null;
  res.items = feed.items ?? null;
  const now = Date.now();
  const times = (feed.times || []).filter((t) => t <= now + 36 * 3600e3);
  if (times.length) res.latest = day(Math.max(...times));
  if (r.status < 200 || r.status >= 300) res.note = `HTTP ${r.status}`;
  else if (!feed.type) res.note = feed.reason;
  else if (!feed.items) res.note = 'feed has no items';
  else if (!res.latest) res.note = 'no item dates';
  else if (now - Date.parse(res.latest) > opt.maxAgeDays * 86400e3) res.note = `stale (newest item ${res.latest})`;
  else res.ok = true;
  return res;
}

// ---------- run ----------
let doc;
try {
  doc = JSON.parse(fs.readFileSync(opt.file, 'utf8'));
} catch (e) {
  console.error(`Cannot read ${path.relative(process.cwd(), opt.file)}: ${e.message}`);
  process.exit(1);
}
const { errors, warns } = validate(doc);
for (const w of warns) console.error(`warning: ${w}`);
for (const e of errors) console.error(`error: ${e}`);
if (errors.length) {
  console.error(`${errors.length} structural error(s); fix them before relying on the live check.`);
  process.exit(1);
}

let sources = doc.sources.filter((s) => (!opt.only.length || opt.only.includes(s.id)) && (!opt.group || s.group === opt.group));
if (opt.offline) {
  console.log(`Structure ok: ${doc.sources.length} sources in ${doc.groups.length} groups (asOf ${doc.asOf}). Live check skipped (--offline).`);
  process.exit(0);
}
if (!sources.length) {
  console.error('No sources matched --only/--group.');
  process.exit(1);
}

if (!opt.json) console.log(`Checking ${sources.length} source(s) from ${path.relative(process.cwd(), opt.file) || opt.file}, one request at a time (${opt.delay} ms apart, ${opt.timeout / 1000} s timeout)\n`);
const results = [];
for (const s of sources) {
  let r;
  try {
    r = await check(s);
  } catch (e) {
    r = { id: s.id, group: s.group, kind: s.kind, ok: false, status: 0, items: null, latest: null, type: null, note: `check crashed: ${e.message}` };
  }
  results.push(r);
  if (!opt.json) {
    const items = r.items == null ? '-' : r.kind === 'itunes' ? `${r.items} app` : `${r.items} items`;
    console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.id.padEnd(26)} ${r.kind.padEnd(6)} ${String(r.status || '-').padEnd(3)}  ${items.padEnd(10)}  newest ${(r.latest || '-').padEnd(10)}${r.note ? `  ${r.note}` : ''}`);
  }
}

const okCount = results.filter((r) => r.ok).length;
const rate = okCount / results.length;
if (opt.json) console.log(JSON.stringify({ file: path.relative(process.cwd(), opt.file), checked: results.length, ok: okCount, rate: Number(rate.toFixed(3)), minOk: opt.minOk, results }, null, 2));
else {
  const perGroup = doc.groups.map((g) => {
    const rs = results.filter((r) => r.group === g.id);
    return rs.length ? `${g.id} ${rs.filter((r) => r.ok).length}/${rs.length}` : null;
  });
  console.log(`\n${okCount}/${results.length} sources work (${(rate * 100).toFixed(1)}%; need at least ${(opt.minOk * 100).toFixed(0)}%)`);
  console.log(`By group: ${perGroup.filter(Boolean).join(', ')}`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) console.log(`Failing: ${bad.map((r) => r.id).join(', ')}`);
}
process.exitCode = rate < opt.minOk ? 1 : 0;
