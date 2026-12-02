// The news radar engine. It polls RSS/Atom/JSON feeds, Google News searches, App Store lookups and watched pages politely,
// keeps only titles, short summaries and links, and answers the radar API (see createRadar below).
//
// Rules this file enforces:
//   - at most 3 requests at once, never two at once to the same host, at least 1 s between requests to a host (2.5 s for
//     news.google.com), 3 MB and 20 s per response, conditional GET with the stored ETag / Last-Modified
//   - rss and gnews are read as feeds (no robots check, see the notes in data/radar-presets.json); page sources must pass robots.txt
//     before every fetch; nothing is polled more than once an hour
//   - a failing source keeps its old items, backs off (interval x 2^failures, up to 24 h, never faster than its interval) and shows a
//     plain-language error; after 14 days in error it is turned off with a note
//   - items are headlines only (title <= 240, summary <= 500 characters); a watched page keeps line fingerprints, never page text
//   - at most 200 items per source and 5,000 overall; one write of radar/items per refresh
//
// Store keys: radar/items { v, updatedAt, items }, radar/state { v, lastRefreshAt, sources }, radar/overrides { id: { enabled, every } },
// radar/custom [ source records ].
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { HttpError } from './http.mjs';
import { assertSafeUrl } from './ssrf.mjs';
import { createRobotsChecker } from './robots.mjs';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const feed = require('../../src/assets/js/ai/pgx-feed.js');

export const USER_AGENT = 'PropertyGuruOracleRadar/1.0';
export const INTERVALS = Object.freeze({ '1h': 60, '6h': 360, '12h': 720, '1d': 1440, '7d': 10080 });
export const LIMITS = Object.freeze({
  concurrency: 3,
  hostGapMs: 1000,
  googleGapMs: 2500,
  maxBytes: 3 * 1024 * 1024,
  timeoutMs: 20_000,
  perSource: 200,
  total: 5000,
  customSources: 200,
  nameChars: 80,
  backoffCapMs: 24 * 3600_000,
  autoDisableDays: 14,
  pageLines: 2000,
});
const KINDS = ['rss', 'gnews', 'itunes', 'page'];
const REGIONS = ['sg', 'my', 'th', 'vn', 'id', 'au', 'us', 'gb', 'global', 'apac'];
const MINE = 'mine'; // group of sources a member adds without choosing a group
const DAY = 86_400_000;
const ACCEPT_FEED = 'application/rss+xml, application/atom+xml, application/feed+json, application/json;q=0.9, application/xml;q=0.8, text/xml;q=0.8, */*;q=0.5';
const ACCEPT_PAGE = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5';
const CHALLENGE = /cf-chl|Just a moment|Attention Required|Checking your browser|_Incapsula_|Pardon Our Interruption|px-captcha|datadome|captcha-delivery|Enable JavaScript and cookies|Verify you are human/i;

// ---------- small helpers ----------
const iso = (ms) => new Date(ms).toISOString();
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

// The name shown in messages: the host, and the port when it is not the default one.
function hostLabel(url) {
  try { return new URL(url).host.toLowerCase(); } catch { return ''; }
}

// http(s) only, no credentials in the address; '' otherwise.
function httpUrl(text) {
  try {
    const u = new URL(String(text || '').trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}

function normTags(v) {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const out = [];
  for (const t of list.slice(0, 40)) {
    const s = String(t).trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 32);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= 12) break;
  }
  return out;
}

// Lowercase and without Latin accents (Vietnamese "tiếng" -> "tieng"); Thai and CJK marks are left alone.
function fold(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().normalize('NFC');
}

const SENSITIVE = new Set(['key', 'token', 'secret', 'password', 'passwd', 'pass', 'sig', 'signature', 'auth', 'apikey', 'api_key', 'api-key', 'session', 'sessionid', 'sid', 'code', 'credential', 'credentials', 'bearer']);
const sensitiveName = (name) => { const n = name.toLowerCase(); return SENSITIVE.has(n) || n.endsWith('token') || n.endsWith('secret') || n.endsWith('password'); };

// Source lists are public, so secrets a member put in the query string of a custom source are never shown.
function redactUrl(url) {
  let u;
  try { u = new URL(url); } catch { return url; }
  let hit = false;
  for (const [k] of [...u.searchParams]) {
    if (sensitiveName(k)) { u.searchParams.set(k, '***'); hit = true; }
  }
  return hit ? u.href : url;
}

const badRequest = (message, code = 'invalid_source') => new HttpError(400, message, code);

// These feeds are explicitly designated user-initiated in the source catalogue.
function manualOnly(def) {
  if (def.kind === 'gnews') return true;
  const host = hostOf(def.url);
  if (host === 'news.google.com') return /^\/rss\/search\/?$/.test(new URL(def.url).pathname);
  return host === 'github.com' && new URL(def.url).pathname.endsWith('.atom');
}

function dueTime(def, state, floorMin) {
  const saved = Date.parse(state?.nextDueAt || '');
  const last = Date.parse(state?.lastAttemptAt || state?.lastFetchedAt || '');
  if (!Number.isFinite(saved) || !Number.isFinite(last)) return saved;
  // A shorter preset interval takes effect on existing installs, but must never shorten error backoff or Retry-After.
  const due = state.error || state.failures ? saved : Math.min(saved, last + def.intervalMin * 60_000);
  return floorMin > def.intervalMin ? Math.max(due, last + floorMin * 60_000) : due;
}

// ---------- presets ----------
function loadPresets(file, warn) {
  const empty = { asOf: null, notes: [], groups: [], keywords: {}, sources: [] };
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    warn(`The radar presets could not be read (${e && e.code ? e.code : 'invalid file'}), so only your own sources will be used.`);
    return empty;
  }
  if (!isObj(doc)) return empty;
  const groups = [];
  for (const g of Array.isArray(doc.groups) ? doc.groups : []) {
    if (isObj(g) && /^[a-z0-9][a-z0-9-]*$/.test(str(g.id, 40)) && !groups.some((x) => x.id === g.id)) {
      groups.push({ id: g.id, label: str(g.title || g.label, 80) || g.id, description: str(g.description, 200) });
    }
  }
  const ids = new Set(groups.map((g) => g.id));
  const keywords = {};
  if (isObj(doc.keywords)) for (const [k, v] of Object.entries(doc.keywords)) if (Array.isArray(v)) keywords[k] = v.filter((w) => typeof w === 'string' && w.trim()).slice(0, 1000);
  const sources = [];
  for (const p of Array.isArray(doc.sources) ? doc.sources : []) {
    const def = presetDef(p, ids, groups);
    if (!def) warn(`A radar preset was skipped because it is incomplete (${str(isObj(p) ? p.id : '', 60) || 'no id'}).`);
    else if (sources.some((s) => s.id === def.id)) warn(`A radar preset id appears twice and the second one was skipped (${def.id}).`);
    else sources.push(def);
  }
  return { asOf: str(doc.asOf, 40) || null, notes: (Array.isArray(doc.notes) ? doc.notes : []).filter((n) => typeof n === 'string').slice(0, 20), groups, keywords, sources };
}

function sourceUrl(kind, p) {
  if (kind === 'gnews') {
    try { return feed.googleNewsUrl({ query: p.query, hl: p.hl, gl: p.gl }); } catch { return httpUrl(p.url); }
  }
  if (kind === 'itunes') {
    return /^\d{1,15}$/.test(String(p.appId)) && /^[A-Za-z]{2}$/.test(String(p.country))
      ? `https://itunes.apple.com/lookup?id=${p.appId}&country=${String(p.country).toLowerCase()}`
      : httpUrl(p.url);
  }
  return httpUrl(p.url);
}

function presetDef(p, groupIds, groups) {
  if (!isObj(p)) return null;
  const id = str(p.id, 80);
  const kind = KINDS.includes(p.kind) ? p.kind : '';
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !kind) return null;
  const url = sourceUrl(kind, p);
  if (!url) return null;
  const every = feed.everyToMinutes(p.every);
  const def = {
    id,
    name: str(p.title, LIMITS.nameChars) || id,
    kind,
    url,
    group: groupIds.has(p.group) ? p.group : (groups[0] && groups[0].id) || MINE,
    tags: normTags(p.tags),
    region: REGIONS.includes(p.region) ? p.region : 'global',
    intervalMin: Object.values(INTERVALS).includes(every) ? every : INTERVALS['1d'],
    preset: true,
  };
  if (kind === 'gnews') def.query = str(p.query, 300);
  if (kind === 'itunes') def.appId = String(p.appId);
  const country = str(p.country, 2) || (kind === 'gnews' ? str(p.gl, 2) : '');
  if (country) def.country = country.toUpperCase();
  if (str(p.why, 400)) def.why = str(p.why, 400);
  if (isObj(p.verified)) def.verified = p.verified;
  return def;
}

// A stored custom source record becomes the same definition shape as a preset.
function customDef(r) {
  const def = {
    id: r.id, name: r.name, kind: r.kind, url: r.url, group: r.group, tags: r.tags || [], region: r.region || 'global',
    intervalMin: INTERVALS[r.every] || INTERVALS['1d'], preset: false, enabled: r.enabled !== false,
  };
  if (r.query) def.query = r.query;
  if (r.appId) def.appId = r.appId;
  if (r.country) def.country = r.country;
  if (r.why) def.why = r.why;
  return def;
}

// ---------- validating a member's own source ----------
function parseInterval(v) {
  const minutes = typeof v === 'number' ? v : /^\s*\d+\s*$/.test(String(v)) ? Number(v) : feed.everyToMinutes(v);
  const key = Object.keys(INTERVALS).find((k) => INTERVALS[k] === minutes);
  if (!key) throw badRequest('Pick how often to check: every 1 hour, 6 hours, 12 hours, 1 day or 7 days. Oracle never checks a source more often than once an hour.');
  return key;
}

function searchText(input) {
  if (Array.isArray(input.keywords)) {
    const terms = input.keywords.map((k) => String(k).replace(/"/g, '').trim()).filter(Boolean).slice(0, 12);
    return terms.map((t) => (/\s/.test(t) ? `"${t}"` : t)).join(' OR ');
  }
  const q = typeof input.query === 'string' ? input.query : typeof input.keywords === 'string' ? input.keywords : '';
  return q.replace(/\s+/g, ' ').trim();
}

// input: what the member sent; base: the stored record when editing (its kind is fixed). Returns { rec, key } or throws a 400 with a plain message.
function normalizeCustom(input, base, ctx) {
  const kind = base ? base.kind : str(input.kind, 12).toLowerCase();
  if (!KINDS.includes(kind)) throw badRequest('Pick what kind of source this is: a feed (rss), a Google News search (gnews), an App Store app (itunes) or a web page to watch (page).');
  if (base && input.kind && String(input.kind).toLowerCase() !== base.kind) throw badRequest('A source cannot change its kind. Remove it and add a new one instead.');
  const has = (k) => input[k] !== undefined && input[k] !== null;
  const rec = { id: base ? base.id : '', kind };

  let name = has('name') ? input.name : has('title') ? input.title : undefined;
  if (name !== undefined && typeof name !== 'string') throw badRequest('The name must be text.');
  name = name === undefined ? (base ? base.name : '') : name.trim();
  if (name.length > LIMITS.nameChars) throw badRequest(`The name can have at most ${LIMITS.nameChars} characters. Shorten it and try again.`);

  if (kind === 'rss' || kind === 'page') {
    let url = has('url') ? input.url : base && base.url;
    if (base && typeof url === 'string' && url === redactUrl(base.url)) url = base.url; // the redacted form the list showed
    if (typeof url !== 'string' || !url.trim()) throw badRequest(kind === 'page' ? 'Add the web address of the page to watch. It starts with http:// or https://.' : 'Add the web address of the feed. It starts with http:// or https://.');
    if (url.length > 2000) throw badRequest('That web address is too long.');
    try {
      const safe = assertSafeUrl(url, { allowPrivate: ctx.allowPrivate });
      safe.hash = ''; // a fragment is never sent to the server
      rec.url = safe.href;
    } catch (e) {
      throw badRequest(e && e.message ? e.message : 'That web address cannot be used.');
    }
    if (!name) name = hostOf(rec.url);
  } else if (kind === 'gnews') {
    const query = has('query') || has('keywords') ? searchText(input) : base && base.query;
    if (!query) throw badRequest('Add the words to search Google News for, for example: "99.co" OR PropertyGuru.');
    if (query.length > 200) throw badRequest('The search is too long. Keep it under 200 characters.');
    const country = str(has('country') ? input.country : has('gl') ? input.gl : base ? base.country : 'SG', 20).toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) throw badRequest('Add a two-letter country code for the news search, for example SG.');
    let hl = str(has('hl') ? input.hl : has('language') ? input.language : has('lang') ? input.lang : base && base.hl !== `en-${base.country}` ? base.hl : '', 20); // an edit keeps a chosen language, not the default one
    hl = !hl || hl.toLowerCase() === 'en' ? `en-${country}` : hl.toLowerCase().replace(/-([a-z]{2})$/, (m, r) => `-${r.toUpperCase()}`);
    if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(hl)) throw badRequest('The language must look like en, vi, th or en-SG.');
    rec.query = query;
    rec.country = country;
    rec.hl = hl;
    rec.url = feed.googleNewsUrl({ query, hl, gl: country });
    if (!name) name = query.length > LIMITS.nameChars ? `${query.slice(0, LIMITS.nameChars - 1)}\u2026` : query;
  } else {
    const appId = String(has('appId') ? input.appId : base ? base.appId : '').trim();
    if (!/^\d{1,15}$/.test(appId)) throw badRequest('Add the App Store app id: the number after "id" in the app address, for example 482524585.');
    const country = str(has('country') ? input.country : base ? base.country : '', 20).toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) throw badRequest('Add the App Store country as two letters, for example SG.');
    rec.appId = appId;
    rec.country = country;
    rec.url = `https://itunes.apple.com/lookup?id=${appId}&country=${country.toLowerCase()}`;
    if (!name) name = `App ${appId} (${country})`;
  }
  rec.name = name;

  const group = has('group') ? str(input.group, 40) : base ? base.group : MINE;
  if (group !== MINE && !ctx.groupIds.has(group)) throw badRequest('That group does not exist. Pick one from the list, or leave it empty for "My sources".');
  rec.group = group;
  rec.tags = has('tags') ? normTags(input.tags) : base ? base.tags || [] : [];
  const region = has('region') ? str(input.region, 10).toLowerCase() : base ? base.region : rec.country && REGIONS.includes(rec.country.toLowerCase()) ? rec.country.toLowerCase() : 'global';
  if (!REGIONS.includes(region)) throw badRequest(`Pick a region: ${REGIONS.join(', ')}.`);
  rec.region = region;
  const every = has('every') ? input.every : has('intervalMin') ? input.intervalMin : undefined;
  rec.every = every !== undefined ? parseInterval(every) : base ? base.every : kind === 'rss' && !manualOnly(rec) ? '1h' : '1d';
  if (has('enabled') && typeof input.enabled !== 'boolean') throw badRequest('Enabled must be true or false.');
  rec.enabled = has('enabled') ? input.enabled : base ? base.enabled !== false : true;
  const why = has('why') ? str(input.why, 200) : base ? base.why : '';
  if (why) rec.why = why;
  rec.createdAt = base ? base.createdAt : undefined;
  return { rec, key: keyOf(kind, rec.url) };
}

// ---------- errors in plain language ----------
class RadarError extends Error {
  constructor(code, message, extra) {
    super(message);
    this.code = code;
    if (extra) Object.assign(this, extra);
  }
}

const robotsMessage = (host) => `${host} asks automated tools not to read this page (its robots.txt file says no), so Oracle will not watch it. Turn the source off, or check the page yourself.`;

// What a member sees when a source fails: what happened, and what Oracle or they can do next.
function describeError(err, def) {
  const host = hostLabel(def.url) || 'the site';
  if (err instanceof RadarError) return { message: err.message, code: err.code, retryAfterMs: err.retryAfterMs };
  const code = err && err.code;
  const status = err && err.status;
  let message;
  if (code === 'robots') message = robotsMessage(host);
  else if (code === 'timeout') message = `${host} did not answer in time. Oracle will try again later.`;
  else if (code === 'too_large') message = `${host} sent more than ${LIMITS.maxBytes / 1048576} MB, which is too much for a radar source, so Oracle skipped it. Pick a smaller feed.`;
  else if (code === 'login_required') message = `${host} refused the request (HTTP ${status || 403}). Some sites block automated readers or need a sign-in. Oracle will keep trying slowly; turn the source off if it keeps failing.`;
  else if (code === 'status' && (status === 404 || status === 410)) message = `${host} no longer has anything at this address (HTTP ${status}). The feed may have moved: check the link, or remove the source.`;
  else if (code === 'status' && status === 429) message = `${host} asked Oracle to slow down (HTTP 429). Oracle will wait longer before the next check.`;
  else if (code === 'status' && status >= 500) message = `${host} had a problem on its side (HTTP ${status}). This is usually temporary, so Oracle will try again later.`;
  else if (code === 'status') message = `${host} answered with HTTP ${status || 'an unexpected status'}. Check the link; Oracle will try again later.`;
  else if ((code === 'blocked' || code === 'tls' || code === 'network' || code === 'unsupported') && err.message) message = err.message;
  else message = `Oracle could not read ${host} this time. It will try again later.`;
  return { message: message.length > 400 ? `${message.slice(0, 399)}\u2026` : message, code: code || 'error', retryAfterMs: err && err.retryAfterMs };
}

// Wait before the next try: interval x 2^failures up to 24 h, but never sooner than the interval itself; Retry-After is honoured (up to 7 days).
export function backoffMs(intervalMin, failures, retryAfterMs) {
  const base = intervalMin * 60_000;
  const grown = Math.min(base * 2 ** Math.min(Math.max(failures, 0), 12), LIMITS.backoffCapMs);
  let delay = Math.max(base, grown);
  if (retryAfterMs > 0) delay = Math.max(delay, Math.min(retryAfterMs, 7 * DAY));
  return delay;
}

// ---------- pacing ----------
// One job per host at a time, a quiet gap after each request to a host, and a global limit. The gap passes before a global slot is
// taken, so a host that must wait never blocks the others. Uses a monotonic clock; `sleep` can be replaced in tests.
function createPacer({ concurrency, hostGapMs, googleGapMs, sleep }) {
  const lastEnd = new Map();
  const tails = new Map();
  const queue = [];
  let active = 0;
  const gap = (host) => (host === 'news.google.com' ? googleGapMs : hostGapMs);
  const acquire = () => new Promise((resolve) => { if (active < concurrency) { active++; resolve(); } else queue.push(resolve); });
  const free = () => { const next = queue.shift(); if (next) next(); else active--; };

  async function wait(host) {
    const last = lastEnd.get(host);
    if (last === undefined) return;
    const left = last + gap(host) - performance.now();
    if (left > 0) await sleep(left);
  }
  function mark(host) {
    lastEnd.set(host, performance.now());
    if (lastEnd.size > 1000) lastEnd.delete(lastEnd.keys().next().value);
  }
  async function run(host, job) {
    const prev = tails.get(host) || Promise.resolve();
    let done;
    const mine = new Promise((resolve) => { done = resolve; });
    const tail = prev.then(() => mine);
    tails.set(host, tail);
    await prev;
    try {
      await wait(host);
      await acquire();
      try { return await job(); } finally { mark(host); free(); }
    } finally {
      done();
      if (tails.get(host) === tail) tails.delete(host);
    }
  }
  return { run, wait, mark };
}

// ---------- page text ----------
function resolveTextTools(extractText) {
  const given = [extractText, extractText && extractText.text].find((t) => t && typeof t.htmlToText === 'function');
  if (given) return given;
  try {
    return require('../../src/assets/js/ai/pgx-text.js');
  } catch { /* PGX.text is missing: use the small reader below */ }
  return {
    htmlToText: (html) => ({ title: feed.cleanText((/<title[^>]*>([^<]{0,300})/i.exec(html) || [])[1] || '', 200), text: feed.htmlToLines(html) }),
    decodeBytes: (bytes) => new TextDecoder('utf-8').decode(bytes),
  };
}

// The first `max` non-empty lines of a text, whitespace collapsed (what a page baseline and its comparison both use).
function capLines(text, max) {
  const out = [];
  for (const raw of String(text || '').split(/\r\n|\r|\n/, max * 4)) {
    const l = raw.replace(/\s+/g, ' ').trim();
    if (l) out.push(l);
    if (out.length >= max) break;
  }
  return out.join('\n');
}

// ---------- fetching one source ----------
// env: { fetchResource, allowPrivate, timeoutMs, fetchOptions, robots, tools, clock }. Every function resolves
// { items?, notModified?, etag?, lastModified?, page?, baseline?, warnings? } or throws (RadarError, FetchError, ...).
function createFetchers(env) {
  const request = (url, accept, prev, extra) => env.fetchResource(url, {
    userAgent: USER_AGENT,
    timeoutMs: env.timeoutMs,
    maxBytes: LIMITS.maxBytes,
    allowPrivate: env.allowPrivate,
    maxRedirects: 5,
    headers: { accept },
    etag: prev.etag || undefined,
    lastModified: prev.lastModified || undefined,
    ...env.fetchOptions,
    ...extra,
  });
  // what to send next time: a 304 keeps the stored validators unless the server sent new ones
  const validators = (res, prev) => ({
    etag: res.etag || (res.notModified ? prev.etag : null) || null,
    lastModified: res.lastModified || (res.notModified ? prev.lastModified : null) || null,
  });

  async function feedSource(def, prev) {
    const res = await request(def.url, ACCEPT_FEED, prev);
    if (res.notModified) return { notModified: true, ...validators(res, prev) };
    const host = hostLabel(def.url);
    const parsed = feed.parseBytes(res.bytes, { baseUrl: res.finalUrl || def.url, kind: def.kind, contentType: res.contentType, now: env.clock });
    if (parsed.format === 'html') throw new RadarError('not_feed', `${host} sent a web page instead of a feed. The address may have changed, or the site may be asking visitors to prove they are human. Open the link in a browser to check it.`);
    if (parsed.format === 'empty') throw new RadarError('not_feed', `${host} sent an empty answer instead of a feed. Oracle will try again later.`);
    if (parsed.format === 'unknown') throw new RadarError('not_feed', `${host} did not send a feed Oracle can read. ${parsed.warnings[0] || ''} Check that the link points at the feed itself.`.replace(/\s+/g, ' '));
    return { items: parsed.items.filter((i) => i.url), warnings: parsed.warnings, ...validators(res, prev) };
  }

  async function itunesSource(def, prev) {
    const res = await request(def.url, 'application/json', prev);
    if (res.notModified) return { notModified: true, ...validators(res, prev) };
    let json;
    try { json = JSON.parse(new TextDecoder('utf-8').decode(res.bytes)); } catch { json = null; }
    if (!json) throw new RadarError('not_feed', 'The App Store did not send an answer Oracle can read. It will try again later.');
    const items = feed.parseItunes(json, { appId: def.appId, country: def.country, now: env.clock });
    if (!items.length) throw new RadarError('no_app', `The App Store returned no app with id ${def.appId} for ${def.country}. The app may have been removed from that store, or the id may be wrong.`);
    return { items, ...validators(res, prev) };
  }

  async function pageSource(def, prev) {
    const host = hostLabel(def.url);
    if (!(await env.robots.allowed(def.url))) throw new RadarError('robots', robotsMessage(host));
    const res = await request(def.url, ACCEPT_PAGE, prev, { robots: env.robots });
    if (res.notModified) return { notModified: true, ...validators(res, prev) };
    const type = String(res.contentType || '').toLowerCase();
    if (type && !/html|xml|text\/plain/.test(type)) throw new RadarError('not_page', `${host} sent a file that is not a web page (${type.split(';')[0]}). Oracle can only watch web pages.`);
    const html = env.tools.decodeBytes ? env.tools.decodeBytes(res.bytes, res.contentType) : new TextDecoder('utf-8').decode(res.bytes);
    const read = (await env.tools.htmlToText(html, { baseUrl: def.url })) || {}; // may run in a worker thread, so it can be a promise
    const text = capLines(read.text, LIMITS.pageLines);
    if (CHALLENGE.test(String(html).slice(0, 20000)) && text.length < 600) throw new RadarError('challenge', `${host} showed a check for human visitors instead of the page, so Oracle could not read it. It will try again later.`);
    if (text.replace(/\s+/g, '').length < 40) throw new RadarError('empty_page', `${host} sent a page with almost no readable text (it may need JavaScript). Oracle cannot watch it.`);
    const lines = feed.fingerprint(text);
    const hash = sha256(lines.join(','));
    const out = { page: { hash, lines, title: feed.cleanText(read.title, 200) }, ...validators(res, prev), items: [] };
    if (!prev.page) { out.baseline = true; return out; } // first sight: remember the page, say nothing
    if (prev.page.hash === hash) return out;
    const diff = feed.diffText(prev.page.lines, text);
    if (diff.changed) {
      out.items.push({ guid: `page:${hash.slice(0, 16)}`, title: feed.clip(`Page changed: ${def.name}`, 240), url: def.url, summary: diff.summary, publishedAt: iso(env.clock()), changed: true });
    }
    return out;
  }

  return { gnews: feedSource, rss: feedSource, itunes: itunesSource, page: pageSource };
}

// ---------- the radar ----------
const validItem = (i) => isObj(i) && typeof i.id === 'string' && typeof i.title === 'string' && typeof i.url === 'string' && isObj(i.source) && typeof i.source.id === 'string' && Array.isArray(i.tags);
const validCustom = (r) => isObj(r) && /^custom-[0-9a-f]{6,}$/.test(String(r.id)) && KINDS.includes(r.kind) && typeof r.url === 'string' && typeof r.name === 'string' && typeof r.group === 'string';
const keyOf = (kind, url) => `${kind}|${feed.canonicalUrl(url) || url}`;
const cloneItem = (i) => ({ ...i, source: { ...i.source }, tags: [...i.tags] });
const countryOf = (d) => (d.region && d.region !== 'global' && d.region !== 'apac' ? d.region.toUpperCase() : undefined);
const timeOf = (i) => Date.parse(i.publishedAt || i.firstSeenAt) || 0;
const newest = (a, b) => timeOf(b) - timeOf(a) || (a.firstSeenAt < b.firstSeenAt ? 1 : a.firstSeenAt > b.firstSeenAt ? -1 : 0) || (a.id < b.id ? -1 : 1);

// Keeps the newest 200 per source and the newest 5,000 overall.
function applyCaps(list) {
  const bySource = new Map();
  for (const i of list) {
    if (!bySource.has(i.source.id)) bySource.set(i.source.id, []);
    bySource.get(i.source.id).push(i);
  }
  let kept = [];
  for (const g of bySource.values()) {
    if (g.length > LIMITS.perSource) g.sort(newest);
    for (const i of g.length > LIMITS.perSource ? g.slice(0, LIMITS.perSource) : g) kept.push(i);
  }
  kept.sort(newest);
  if (kept.length > LIMITS.total) kept = kept.slice(0, LIMITS.total);
  return kept;
}

/* createRadar({ store, fetchResource, config, log, root, presetsPath, extractText, now }) -> {
     sources(), groups(), items(q), upsertSource(input), removeSource(id), refresh({ sourceId, force }), status(), presetsInfo() }
   store: createStore(dir) from ./store.mjs.  fetchResource: ./fetcher.mjs (or a function with the same result shape).
   config.allowPrivate lets sources point at private addresses.  extractText: PGX.text (htmlToText, decodeBytes); when it is
   missing, src/assets/js/ai/pgx-text.js is loaded.  now: () => ms, an injectable clock for scheduling and dates.
   Extra options for tests and tools: sleep, hostGapMs, googleGapMs, concurrency, timeoutMs, watchdogMs, fetchOptions.
   refresh also takes { sourceIds, group } and returns { at, sources, ok, failed, notModified, added, skipped, durationMs, errors }. */
export function createRadar({ store, fetchResource, config, log, root, presetsPath, extractText, now, sleep, hostGapMs, googleGapMs, concurrency, timeoutMs, watchdogMs, fetchOptions } = {}) {
  if (!store || typeof store.read !== 'function') throw new TypeError('createRadar needs a store.');
  if (typeof fetchResource !== 'function') throw new TypeError('createRadar needs a fetchResource function.');
  const say = (level, m) => { try { if (log && typeof log[level] === 'function') log[level](m); } catch { /* logging must never break the radar */ } };
  const rootDir = root || path.resolve(HERE, '../..');
  const presets = loadPresets(presetsPath || path.join(rootDir, 'data/radar-presets.json'), (m) => say('warn', `Radar: ${m}`));
  const clock = () => {
    const v = typeof now === 'function' ? now() : Date.now();
    const n = v instanceof Date ? v.getTime() : Number(v);
    return Number.isFinite(n) ? n : Date.now();
  };
  const allowPrivate = Boolean(config && config.allowPrivate);
  const presetById = new Map(presets.sources.map((s) => [s.id, s]));
  const groupIds = new Set(presets.groups.map((g) => g.id));
  const pacer = createPacer({
    concurrency: concurrency || LIMITS.concurrency,
    hostGapMs: hostGapMs ?? LIMITS.hostGapMs,
    googleGapMs: googleGapMs ?? LIMITS.googleGapMs,
    sleep: sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
  });
  const robotsFetch = async (url, o) => {
    const host = hostOf(url);
    await pacer.wait(host); // robots.txt is a request to the host too
    try { return await fetchResource(url, o); } finally { pacer.mark(host); }
  };
  const robots = createRobotsChecker({ fetchResource: robotsFetch, userAgent: USER_AGENT, fetchOptions: { allowPrivate, ...(fetchOptions || {}) }, now: clock });
  const fetchers = createFetchers({ fetchResource, allowPrivate, timeoutMs: timeoutMs || LIMITS.timeoutMs, fetchOptions: fetchOptions || {}, robots, tools: resolveTextTools(extractText), clock });
  // A last line of defence: whatever a source does, one job gives up after the request timeout plus room for robots.txt and reading.
  const watchdog = watchdogMs || (timeoutMs || LIMITS.timeoutMs) + 25_000;
  const guarded = (promise) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('The source took too long.'), { code: 'timeout' })), watchdog);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });

  const cache = { items: null, sig: null, derived: null };
  const meta = { lastRefreshAt: null, items: 0, sources: presets.sources.length, failed: 0 };
  let running = null;

  // ----- stored data -----
  // A changed items file (for example refreshed by tools/radar-refresh.mjs) invalidates the in-memory copy.
  const itemsSig = () => {
    try {
      if (typeof store.file !== 'function') return null;
      const s = fs.statSync(store.file('radar/items'));
      return `${s.mtimeMs}:${s.size}`;
    } catch { return 'none'; }
  };
  function setItems(list, sig) {
    cache.items = list;
    cache.sig = sig;
    cache.derived = null;
    meta.items = list.length;
  }
  async function loadItems() {
    const sig = itemsSig(); // taken before reading: a write that lands meanwhile makes the next call reload
    if (cache.items && cache.sig === sig) return cache.items;
    const doc = await store.read('radar/items', null);
    setItems(doc && Array.isArray(doc.items) ? doc.items.filter(validItem) : [], sig);
    return cache.items;
  }
  async function loadState() {
    const doc = await store.read('radar/state', null);
    const st = { lastRefreshAt: isObj(doc) && typeof doc.lastRefreshAt === 'string' ? doc.lastRefreshAt : null, sources: isObj(doc) && isObj(doc.sources) ? doc.sources : {} };
    meta.lastRefreshAt = st.lastRefreshAt;
    return st;
  }
  const loadOverrides = async () => { const doc = await store.read('radar/overrides', null); return isObj(doc) ? doc : {}; };
  const loadCustom = async () => { const doc = await store.read('radar/custom', null); return Array.isArray(doc) ? doc.filter(validCustom) : []; };

  // Every source with its effective enabled flag and interval (presets first, then the member's own).
  async function definitions() {
    const [custom, overrides] = await Promise.all([loadCustom(), loadOverrides()]);
    const apply = (def, o) => {
      if (isObj(o)) {
        if (typeof o.enabled === 'boolean') def.enabled = o.enabled;
        if (INTERVALS[o.every]) def.intervalMin = INTERVALS[o.every];
      }
      return def;
    };
    return [...presets.sources.map((p) => apply({ ...p, enabled: true }, overrides[p.id])), ...custom.map((r) => apply(customDef(r), overrides[r.id]))];
  }
  function recomputeMeta(defs, st) {
    meta.sources = defs.length;
    meta.failed = defs.filter((d) => d.enabled && st.sources[d.id] && st.sources[d.id].error).length;
  }

  function derived() {
    if (cache.derived) return cache.derived;
    const time = new Map(), hay = new Map(), ukey = new Map();
    for (const it of cache.items) {
      time.set(it.id, timeOf(it));
      hay.set(it.id, fold(`${it.title} ${it.summary || ''} ${it.source.name || ''}`));
      ukey.set(it.id, feed.canonicalUrl(it.url));
    }
    return (cache.derived = { time, hay, ukey, sorted: [...cache.items].sort(newest) });
  }

  const countsOf = (list) => { const m = new Map(); for (const i of list) m.set(i.source.id, (m.get(i.source.id) || 0) + 1); return m; };

  function recordOf(def, s = {}, counts) {
    const rec = { id: def.id, name: def.name, kind: def.kind, url: def.preset ? def.url : redactUrl(def.url) };
    if (def.query) rec.query = def.query;
    if (def.appId) rec.appId = def.appId;
    if (def.country) rec.country = def.country;
    Object.assign(rec, { group: def.group, tags: [...def.tags], region: def.region, enabled: def.enabled, intervalMin: def.intervalMin, preset: def.preset });
    rec.status = !def.enabled ? 'disabled' : s.error ? 'error' : s.lastFetchedAt ? 'ok' : 'pending';
    if (def.enabled && s.error) rec.error = s.error;
    else if (!def.enabled && s.note) rec.error = s.note;
    rec.lastFetchedAt = s.lastFetchedAt || null;
    if (manualOnly(def)) rec.manualOnly = true;
    const due = dueTime(def, s, config?.scheduler?.radarIntervalMin);
    rec.nextDueAt = def.enabled && Number.isFinite(due) ? iso(due) : null;
    rec.itemCount = counts.get(def.id) || 0;
    if (def.why) rec.why = def.why;
    if (def.verified) rec.verified = def.verified;
    return rec;
  }

  async function sources() {
    const [defs, st, list] = await Promise.all([definitions(), loadState(), loadItems()]);
    recomputeMeta(defs, st);
    const counts = countsOf(list);
    return defs.map((d) => recordOf(d, st.sources[d.id], counts));
  }

  async function groups() {
    const out = presets.groups.map((g) => ({ ...g }));
    if ((await loadCustom()).some((r) => r.group === MINE)) out.push({ id: MINE, label: 'My sources', description: 'Sources added on this Oracle.' });
    return out;
  }

  // newest first; q is accent-insensitive and every word must appear; the same story from two sources is shown once
  async function items(q = {}) {
    await loadItems();
    const d = derived();
    const tag = str(q.tag, 40).toLowerCase();
    const terms = fold(str(q.q, 200)).split(/\s+/).filter(Boolean).slice(0, 8);
    const sourceId = str(q.sourceId, 80);
    const group = str(q.group, 40);
    const country = str(q.country, 2).toUpperCase();
    const since = q.since ? new Date(q.since).getTime() : NaN;
    const wanted = Number(q.limit);
    const limit = Number.isFinite(wanted) && wanted >= 1 ? Math.min(Math.floor(wanted), LIMITS.total) : 50;
    const out = [];
    const seen = new Map();
    // Items from sources a member added are for members: when presetOnly is set, only the built-in sources' items are returned.
    const presetOnly = q.presetOnly === true;
    for (const it of d.sorted) {
      if (presetOnly && !presetById.has(it.source.id)) continue;
      if (sourceId && it.source.id !== sourceId) continue;
      if (group && it.group !== group) continue;
      if (country && it.country !== country) continue;
      if (tag && !it.tags.includes(tag)) continue;
      if (!Number.isNaN(since) && d.time.get(it.id) < since) continue;
      if (terms.length) {
        const text = d.hay.get(it.id);
        if (!terms.every((t) => text.includes(t))) continue;
      }
      const key = sourceId ? '' : d.ukey.get(it.id);
      if (key) {
        const at = seen.get(key);
        if (at !== undefined) {
          for (const t of it.tags) if (!out[at].tags.includes(t)) out[at].tags.push(t);
          continue;
        }
        seen.set(key, out.length);
      }
      out.push(cloneItem(it));
      if (out.length >= limit) break;
    }
    return out;
  }

  // ----- refreshing -----
  function merge(ctx, d, incoming, atMs) {
    const stamp = iso(atMs);
    const feedLike = d.kind === 'rss' || d.kind === 'gnews'; // pages and App Store entries share one address for every item
    let urls = ctx.byUrl.get(d.id);
    if (!urls) ctx.byUrl.set(d.id, (urls = new Map()));
    const uses = new Map();
    if (feedLike) for (const raw of incoming) { const k = feed.canonicalUrl(raw.url); if (k) uses.set(k, (uses.get(k) || 0) + 1); }
    const seen = new Set();
    const country = countryOf(d);
    for (const raw of incoming) {
      const id = feed.itemId(d.id, raw);
      const key = feed.canonicalUrl(raw.url);
      const tags = feed.tag(raw, { sourceTags: d.tags, keywords: presets.keywords });
      const name = d.kind === 'gnews' && raw.sourceName ? raw.sourceName : d.name; // Google News names the publisher; the radar source is only the search
      let it = ctx.byId.get(id);
      if (it && seen.has(it)) continue; // the feed lists an entry twice: the first copy wins
      if (!it && feedLike && key && uses.get(key) === 1) {
        const twin = urls.get(key); // the same article under a new guid is the same item
        if (twin && !seen.has(twin)) it = twin;
      }
      if (it) {
        Object.assign(it, { title: raw.title, summary: raw.summary || it.summary, url: raw.url, tags, fetchedAt: stamp });
        if (raw.publishedAt && (!it.publishedAt || raw.publishedAt < it.publishedAt)) it.publishedAt = raw.publishedAt;
      } else {
        it = { id, title: raw.title, url: raw.url, source: { id: d.id, name }, summary: raw.summary || '', publishedAt: raw.publishedAt || null, fetchedAt: stamp, firstSeenAt: stamp, tags, group: d.group, kind: d.kind };
        ctx.working.push(it);
        ctx.byId.set(id, it);
        ctx.newIds.add(id);
      }
      seen.add(it);
      if (key) urls.set(key, it);
      Object.assign(it, { source: { id: d.id, name }, group: d.group, kind: d.kind });
      if (country) it.country = country; else delete it.country;
    }
  }

  async function runRefresh(opts) {
    const startedMs = clock();
    const t0 = performance.now();
    const [defs, st] = await Promise.all([definitions(), loadState()]);
    const known = new Set(defs.map((d) => d.id));
    const wantIds = new Set([opts.sourceId, ...(Array.isArray(opts.sourceIds) ? opts.sourceIds : [])].filter(Boolean).map(String));
    for (const id of wantIds) if (!known.has(id)) throw new HttpError(404, 'That source was not found. Refresh the list and try again.', 'not_found');
    const group = str(opts.group, 40);
    const pool = defs.filter((d) => (!wantIds.size || wantIds.has(d.id)) && (!group || d.group === group));
    if (wantIds.size === 1 && pool.length === 1 && !pool[0].enabled) throw new HttpError(400, 'That source is turned off. Turn it on first, then refresh it.', 'source_disabled');
    const force = opts.force === true;
    const due = [];
    let skipped = 0;
    for (const d of pool) {
      const dueAt = dueTime(d, st.sources[d.id], opts.background ? config?.scheduler?.radarIntervalMin : 0);
      if (!d.enabled || (opts.background && manualOnly(d)) || (!force && Number.isFinite(dueAt) && dueAt > startedMs)) skipped++;
      else due.push(d);
    }
    const summary = { at: iso(startedMs), sources: due.length, ok: 0, failed: 0, notModified: 0, added: 0, skipped, durationMs: 0, errors: [] };
    if (!due.length) return summary;

    const outcomes = new Map();
    await Promise.all(due.map(async (d) => {
      const prev = { ...(st.sources[d.id] || {}) };
      try {
        outcomes.set(d.id, { ok: await pacer.run(hostOf(d.url), () => guarded(fetchers[d.kind](d, prev))), at: clock() });
      } catch (err) {
        const e = describeError(err, d);
        outcomes.set(d.id, { err: e, at: clock() });
        say('info', `Radar: ${d.id} could not be read (${e.code}).`);
      }
    }));

    const ctx = { working: (await loadItems()).map(cloneItem), byId: new Map(), byUrl: new Map(), newIds: new Set() };
    for (const it of ctx.working) {
      ctx.byId.set(it.id, it);
      const k = feed.canonicalUrl(it.url);
      if (!k) continue;
      if (!ctx.byUrl.has(it.source.id)) ctx.byUrl.set(it.source.id, new Map());
      ctx.byUrl.get(it.source.id).set(k, it);
    }
    const disable = new Set();
    for (const d of due) {
      const o = outcomes.get(d.id);
      const s = { ...(st.sources[d.id] || {}), lastAttemptAt: iso(o.at) };
      if (o.ok) {
        const r = o.ok;
        for (const k of ['error', 'errorCode', 'errorSince', 'note']) delete s[k];
        Object.assign(s, { failures: 0, lastFetchedAt: iso(o.at), nextDueAt: iso(startedMs + d.intervalMin * 60_000), etag: r.etag || undefined, lastModified: r.lastModified || undefined });
        if (r.page) s.page = { ...r.page, at: iso(o.at) };
        if (r.notModified) summary.notModified++;
        else if (r.items && r.items.length) merge(ctx, d, r.items, o.at);
        summary.ok++;
      } else {
        const e = o.err;
        s.failures = (s.failures || 0) + 1;
        s.error = e.message;
        s.errorCode = e.code;
        s.errorSince = s.errorSince || iso(o.at);
        s.nextDueAt = iso(startedMs + backoffMs(d.intervalMin, s.failures, e.retryAfterMs));
        summary.failed++;
        summary.errors.push({ id: d.id, name: d.name, error: e.message });
        if (o.at - Date.parse(s.errorSince) >= LIMITS.autoDisableDays * DAY) {
          disable.add(d.id);
          s.note = `Turned off automatically on ${iso(o.at).slice(0, 10)} because it failed for ${LIMITS.autoDisableDays} days. Last problem: ${e.message} Turn it on again to retry.`;
        }
      }
      st.sources[d.id] = s;
    }

    const finishedMs = clock();
    const knownNow = new Set((await definitions()).map((d) => d.id)); // a source removed during the run takes its items with it
    const kept = applyCaps(ctx.working.filter((i) => knownNow.has(i.source.id)));
    summary.added = kept.reduce((n, i) => n + (ctx.newIds.has(i.id) ? 1 : 0), 0);
    await store.write('radar/items', { v: 1, updatedAt: iso(finishedMs), items: kept });
    setItems(kept, itemsSig());
    await store.update('radar/state', (cur) => {
      const mine = isObj(cur) && isObj(cur.sources) ? { ...cur.sources } : {};
      for (const d of due) mine[d.id] = st.sources[d.id];
      for (const id of Object.keys(mine)) if (!knownNow.has(id)) delete mine[id];
      return { v: 1, lastRefreshAt: iso(finishedMs), sources: mine };
    }, null);
    if (disable.size) {
      await store.update('radar/overrides', (cur) => {
        const all = isObj(cur) ? { ...cur } : {};
        for (const id of disable) all[id] = { ...(isObj(all[id]) ? all[id] : {}), enabled: false };
        return all;
      }, {});
    }
    meta.lastRefreshAt = iso(finishedMs);
    recomputeMeta(await definitions(), await loadState());
    summary.durationMs = Math.round(performance.now() - t0);
    return summary;
  }

  // One refresh at a time: a second call while one runs gets the running one.
  function refresh(opts) {
    if (running) return running;
    running = runRefresh(isObj(opts) ? opts : {}).finally(() => { running = null; });
    return running;
  }

  // ----- the member's own sources, and switching presets on and off -----
  const validation = () => ({ allowPrivate, groupIds });
  const presetKeys = new Map(presets.sources.map((p) => [keyOf(p.kind, p.url), p]));

  async function patchState(id, fn) {
    await store.update('radar/state', (cur) => {
      const base = isObj(cur) ? cur : { lastRefreshAt: null, sources: {} };
      const mine = isObj(base.sources) ? { ...base.sources } : {};
      if (isObj(mine[id])) mine[id] = fn({ ...mine[id] });
      return { ...base, v: 1, sources: mine };
    }, null);
  }
  // A source that was turned on again starts clean and is due at the next refresh.
  const clean = (s) => { for (const k of ['error', 'errorCode', 'errorSince', 'note', 'nextDueAt']) delete s[k]; s.failures = 0; return s; };
  const reschedule = (min) => (s) => {
    const at = Date.parse(s.lastAttemptAt || s.lastFetchedAt || '');
    if (!s.error && Number.isFinite(at)) s.nextDueAt = iso(at + min * 60_000);
    return s;
  };
  async function setOverride(id, fn) {
    await store.update('radar/overrides', (cur) => {
      const all = isObj(cur) ? { ...cur } : {};
      const o = fn({ ...(isObj(all[id]) ? all[id] : {}) });
      if (Object.keys(o).length) all[id] = o; else delete all[id];
      return all;
    }, {});
  }
  async function recordFor(id) {
    const [defs, st, list] = await Promise.all([definitions(), loadState(), loadItems()]);
    return recordOf(defs.find((d) => d.id === id), st.sources[id], countsOf(list));
  }

  async function updatePreset(p, body) {
    const flag = body.enabled;
    if (flag !== undefined && flag !== null && typeof flag !== 'boolean') throw badRequest('Enabled must be true or false.');
    const raw = body.every !== undefined ? body.every : body.intervalMin;
    const every = raw !== undefined && raw !== null && raw !== '' ? parseInterval(raw) : undefined;
    await setOverride(p.id, (o) => {
      if (typeof flag === 'boolean') { if (flag) delete o.enabled; else o.enabled = false; }
      if (every) { if (INTERVALS[every] === p.intervalMin) delete o.every; else o.every = every; }
      return o;
    });
    if (flag === true) await patchState(p.id, clean);
    if (every) await patchState(p.id, reschedule(INTERVALS[every]));
    return recordFor(p.id);
  }

  async function patchItemsOf(rec) {
    const d = customDef(rec);
    await store.update('radar/items', (cur) => {
      if (!isObj(cur) || !Array.isArray(cur.items)) return undefined;
      for (const it of cur.items) {
        if (!validItem(it) || it.source.id !== d.id) continue;
        if (d.kind !== 'gnews') it.source.name = d.name;
        Object.assign(it, { group: d.group, kind: d.kind });
        const c = countryOf(d);
        if (c) it.country = c; else delete it.country;
        it.tags = feed.tag(it, { sourceTags: d.tags, keywords: presets.keywords });
      }
      return cur;
    }, null);
    cache.items = null;
  }

  async function updateCustom(id, body) {
    const list = await loadCustom();
    const base = list.find((r) => r.id === id);
    if (!base) throw new HttpError(404, 'That source was not found. Refresh the list and try again.', 'not_found');
    const { rec, key } = normalizeCustom(body, base, validation());
    const twin = list.find((r) => r.id !== id && keyOf(r.kind, r.url) === key) || presetKeys.get(key);
    if (twin) throw new HttpError(409, `That address is already on the radar as "${twin.name}".`, 'duplicate_source');
    await store.update('radar/custom', (cur) => (Array.isArray(cur) ? cur : []).map((r) => (r && r.id === id ? rec : r)), []);
    if (rec.url !== base.url) await patchState(id, (s) => { for (const k of ['etag', 'lastModified', 'page', 'lastFetchedAt', 'lastAttemptAt']) delete s[k]; return clean(s); }); // a new address starts from scratch
    if (typeof body.enabled === 'boolean') {
      await setOverride(id, (o) => { delete o.enabled; return o; }); // the member's choice replaces an automatic switch-off
      if (body.enabled) await patchState(id, clean);
    }
    if (INTERVALS[rec.every] !== INTERVALS[base.every]) await patchState(id, reschedule(INTERVALS[rec.every]));
    await patchItemsOf(rec);
    return recordFor(id);
  }

  async function createCustom(body) {
    const { rec, key } = normalizeCustom(body, null, validation());
    const preset = presetKeys.get(key);
    if (preset) throw new HttpError(409, `That source is already on the radar as "${preset.name}". Turn that one on instead of adding it again.`, 'duplicate_source');
    rec.id = `custom-${feed.hash(key).slice(0, 10)}`;
    await store.update('radar/custom', (cur) => {
      const list = Array.isArray(cur) ? cur.filter(validCustom) : [];
      const at = list.findIndex((r) => r.id === rec.id);
      if (at >= 0) { Object.assign(rec, { createdAt: list[at].createdAt, url: list[at].url }); list[at] = rec; return list; } // the same address again updates it, as stored
      if (list.length >= LIMITS.customSources) throw badRequest(`You can add up to ${LIMITS.customSources} sources of your own. Remove one before adding another.`, 'too_many_sources');
      rec.createdAt = iso(clock());
      list.push(rec);
      return list;
    }, []);
    return recordFor(rec.id);
  }

  async function upsertSource(input) {
    const body = isObj(input) ? input : {};
    const id = str(body.id, 80);
    if (!id) return createCustom(body);
    if (presetById.has(id)) return updatePreset(presetById.get(id), body);
    if (id.startsWith('custom-')) return updateCustom(id, body);
    throw new HttpError(404, 'That source was not found. Refresh the list and try again.', 'not_found');
  }

  async function removeSource(id) {
    id = str(id, 80);
    if (presetById.has(id)) throw new HttpError(400, 'This source comes with the radar and cannot be deleted. Turn it off instead.', 'preset_protected');
    if (!(await loadCustom()).some((r) => r.id === id)) return false;
    await store.update('radar/custom', (cur) => (Array.isArray(cur) ? cur : []).filter((r) => r && r.id !== id), []);
    await store.update('radar/state', (cur) => {
      if (!isObj(cur) || !isObj(cur.sources)) return undefined;
      const mine = { ...cur.sources };
      delete mine[id];
      return { ...cur, sources: mine };
    }, null);
    await setOverride(id, () => ({}));
    await store.update('radar/items', (cur) => (isObj(cur) && Array.isArray(cur.items) ? { ...cur, items: cur.items.filter((i) => !(isObj(i) && isObj(i.source) && i.source.id === id)) } : undefined), null);
    cache.items = null;
    return true;
  }

  const status = () => ({ lastRefreshAt: meta.lastRefreshAt, items: meta.items, sources: meta.sources, failed: meta.failed, refreshing: running !== null });
  const presetsInfo = () => ({ asOf: presets.asOf, notes: [...presets.notes], count: presets.sources.length });

  // Fill the counts that status() reports before the first request arrives.
  Promise.all([definitions(), loadState(), loadItems()]).then(([defs, st]) => recomputeMeta(defs, st)).catch((e) => say('warn', `Radar: saved radar data could not be read (${e && e.code ? e.code : 'error'}).`));

  return { sources, groups, items, upsertSource, removeSource, refresh, status, presetsInfo };
}
