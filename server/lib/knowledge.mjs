// Shared knowledge: sources people add (links, files, pasted text), kept fresh on a schedule, searchable with BM25.
// Link credentials are encrypted at rest and never sent back to the browser.
import crypto from 'node:crypto';
import { isReservedHeader } from './fetcher.mjs';

const newId = () => `src_${crypto.randomBytes(9).toString('base64url')}`;
const iso = (t) => new Date(t).toISOString();
const MIN_EVERY = 15;
const MAX_EVERY = 60 * 24 * 30; // a month
const MAX_HISTORY = 20;
const MAX_URL = 2048;
const MAX_TEXT_CHARS = 10_000_000; // per source; the search index holds every word in memory
const AUTH_TYPES = ['none', 'bearer', 'basic', 'header', 'cookie', 'query', 'oauth_client_credentials', 'graph_share'];

// What a person who cannot manage sources sees of a link: where it is, never how to get in. A query string, a fragment, a user
// name or a ";matrix=parameter" can each carry a secret, so none of them is shown (a deny-list of "secret-looking" names always
// misses some). A link that needs a sign-in shows only its site. An address whose own path is the secret (an "anyone with the
// link" document) cannot be recognised, so those should not be added to a server whose knowledge is public.
export function redactUrl(raw, { signedIn = false } = {}) {
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    if (u.origin === 'null') return '';
    if (signedIn) return `${u.origin}/`;
    return u.origin + u.pathname.split('/').map((seg) => seg.split(';')[0]).join('/');
  } catch { return ''; }
}

// The address kept with pasted text or a clipped page is only a label. Anything that is not a plain web address is dropped.
function cleanLabelUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > MAX_URL) return undefined;
  try {
    const u = new URL(raw.trim());
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.toString() : undefined;
  } catch { return undefined; }
}

// Turns "share" links into the address that returns the real content.
export function rewriteUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return raw; }
  const h = u.hostname.toLowerCase();
  let m;
  if (h === 'docs.google.com' && (m = /^\/(document|spreadsheets|presentation)\/d\/([^/]+)/.exec(u.pathname))) {
    const fmt = { document: 'txt', spreadsheets: 'csv', presentation: 'txt' }[m[1]];
    return `https://docs.google.com/${m[1]}/d/${m[2]}/export?format=${fmt}`;
  }
  if (h === 'github.com' && (m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(u.pathname))) return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
  if ((h === 'www.dropbox.com' || h === 'dropbox.com') && u.searchParams.get('dl') !== '1') {
    u.searchParams.set('dl', '1');
    return u.toString();
  }
  return raw;
}

export function publicSource(s, { redact = false } = {}) {
  const { auth, ...rest } = s;
  if (!redact) return rest;
  // People who cannot manage sources see what a source is, not how it signs in or any secret in its address.
  const { authHint, ...safe } = rest;
  if (safe.url) safe.url = redactUrl(safe.url, { signedIn: Boolean(s.authType && s.authType !== 'none') });
  return safe;
}

export function createKnowledge({ store, secretBox, config, fetchResource, extract, chunkLib, log = console, now = Date.now }) {
  let sources = null;
  let authMap = null;
  const chunksCache = new Map();
  let index = chunkLib.createIndex([]);
  let ready = null;
  // Header names the server itself reads to learn who is calling; a link's credentials may not set them.
  const proxyHeaders = new Set([config.proxyAuth && config.proxyAuth.userHeader, config.proxyAuth && config.proxyAuth.emailHeader, config.proxyAuth && config.proxyAuth.groupsHeader].filter(Boolean).map((h) => String(h).toLowerCase().replace(/_/g, '-')));
  // Lets other requests be answered between two slices of work.
  const tick = () => new Promise((r) => setImmediate(r));
  // Adds passages to the search index a slice at a time, so indexing a very long text never blocks the server for long.
  async function addToIndex(chunks) {
    for (let i = 0; i < chunks.length; i += 400) {
      index.add(chunks.slice(i, i + 400));
      if (i + 400 < chunks.length) await tick();
    }
  }

  async function init() {
    sources = (await store.read('knowledge/sources', [])) || [];
    authMap = (await store.read('knowledge/auth', {})) || {};
    for (const s of sources) if (s.refresh) s.refresh = clampRefresh(s.refresh, s.refresh.mode === 'auto' ? 'auto' : 'manual');
    index = chunkLib.createIndex([]);
    for (const s of sources) {
      const chunks = await store.read(`knowledge/chunks/${s.id}`, []);
      if (chunks.length) await addToIndex(chunks);
    }
  }
  const load = () => (ready ||= init());

  const saveSources = () => store.write('knowledge/sources', sources);
  const saveAuth = () => store.write('knowledge/auth', authMap);
  const find = (id) => sources.find((s) => s.id === id);

  function authFor(id) {
    const enc = authMap[id];
    if (!enc) return { type: 'none' };
    try { return JSON.parse(secretBox.decrypt(enc)); } catch { return { type: 'none', broken: true }; }
  }

  function cleanAuth(a) {
    if (!a || !a.type || a.type === 'none') return null;
    if (!AUTH_TYPES.includes(a.type)) throw Object.assign(new Error(`Unknown sign-in type "${a.type}".`), { status: 400 });
    const str = (v, n) => String(v ?? '').slice(0, n);
    const out = { type: a.type };
    if (a.type === 'bearer' || a.type === 'graph_share') out.token = str(a.token, 8192);
    if (a.type === 'basic') Object.assign(out, { username: str(a.username, 256), password: str(a.password, 1024) });
    if (a.type === 'header') {
      const name = str(a.name, 128).trim();
      if (isReservedHeader(name) || proxyHeaders.has(name.toLowerCase().replace(/_/g, '-'))) throw Object.assign(new Error(`The "${name}" header is reserved because servers use it to decide who is calling. Use a different header name.`), { status: 400 });
      Object.assign(out, { name, value: str(a.value, 4096) });
    }
    if (a.type === 'cookie') out.value = str(a.value, 8192);
    if (a.type === 'query') Object.assign(out, { name: str(a.name, 128), value: str(a.value, 4096) });
    if (a.type === 'oauth_client_credentials') Object.assign(out, { tokenUrl: str(a.tokenUrl, 2048), clientId: str(a.clientId, 512), clientSecret: str(a.clientSecret, 2048), scope: str(a.scope, 512), resource: str(a.resource, 512) });
    return out;
  }

  const authHint = (a) => (a.type === 'basic' ? a.username : a.type === 'header' || a.type === 'query' ? a.name : a.type === 'oauth_client_credentials' ? a.clientId : '');

  // A refresh interval is always a whole number of minutes between the minimum and a month, whatever was sent.
  function clampRefresh(r, fallbackMode = 'manual') {
    const mode = r && r.mode === 'auto' ? 'auto' : r && r.mode === 'manual' ? 'manual' : fallbackMode;
    const asked = Math.round(Number(r && r.everyMin));
    const every = Number.isFinite(asked) && asked > 0 ? Math.min(MAX_EVERY, Math.max(MIN_EVERY, asked)) : config.scheduler.defaultIntervalMin;
    return { mode, everyMin: every };
  }

  function nameFromUrl(u) {
    try { return decodeURIComponent(new URL(u).pathname.split('/').filter(Boolean).pop() || new URL(u).hostname); } catch { return u; }
  }

  async function storeChunks(src, extracted) {
    if (extracted.text.length > MAX_TEXT_CHARS) {
      throw Object.assign(new Error(`This source holds more than ${MAX_TEXT_CHARS / 1_000_000} million characters of text (several thousand pages). Split it into smaller files and add them one by one.`), { status: 422 });
    }
    const chunks = await extract.toChunks(src.id, extracted);
    index.removeSource(src.id);
    await addToIndex(chunks);
    await store.write(`knowledge/chunks/${src.id}`, chunks);
    src.chunkCount = chunks.length;
    src.charCount = extracted.text.length;
    return chunks;
  }

  function pushHistory(src, entry) {
    src.history = [{ at: iso(now()), ...entry }, ...(src.history || [])].slice(0, MAX_HISTORY);
  }

  // Fetches a link source, extracts text and stores chunks if the content changed.
  async function pull(src, { force = false } = {}) {
    const auth = authFor(src.id);
    const target = rewriteUrl(src.url);
    try {
      const res = await fetchResource(target, {
        auth,
        etag: force ? undefined : src.etag,
        lastModified: force ? undefined : src.lastModified,
        maxBytes: config.limits.fetchBytes,
        allowPrivate: config.allowPrivate,
        selfPort: config.listenPort || config.port,
        reservedHeaders: [...proxyHeaders],
      });
      const at = iso(now());
      src.lastFetchedAt = at;
      if (res.notModified) {
        src.status = 'ok';
        delete src.error;
        src.failures = 0;
        pushHistory(src, { status: 'unchanged', changed: false, note: 'The site says nothing changed.' });
        return { changed: false };
      }
      const ex = await extract.fromBytes(res.bytes, { name: nameFromUrl(res.finalUrl || target), mime: res.contentType, url: res.finalUrl || target });
      if (!ex.text || ex.text.trim().length < 20) throw Object.assign(new Error('No readable text was found. The page may load its content with JavaScript. Try the clipper bookmarklet or upload the file.'), { code: 'empty' });
      const hash = await extract.hash(ex.text);
      src.etag = res.etag || undefined;
      src.lastModified = res.lastModified || undefined;
      src.bytes = res.bytes.length;
      src.status = 'ok';
      delete src.error;
      src.failures = 0;
      if (ex.title && (!src.titleEdited)) src.title = ex.title;
      if (hash === src.contentHash && !force) {
        pushHistory(src, { status: 'unchanged', changed: false, bytes: res.bytes.length, note: 'Fetched again; the text is identical.' });
        return { changed: false };
      }
      const changed = Boolean(src.contentHash);
      await storeChunks(src, ex);
      src.contentHash = hash;
      src.lastChangedAt = at;
      src.mime = res.contentType;
      pushHistory(src, { status: 'ok', changed, bytes: res.bytes.length, note: changed ? 'New content found and re-indexed.' : 'Added.' });
      return { changed: true };
    } catch (e) {
      const code = e.code || 'error';
      src.status = code === 'login_required' ? 'blocked' : 'error';
      src.error = e.message || 'The link could not be read.';
      src.failures = (src.failures || 0) + 1;
      src.lastFetchedAt = iso(now());
      pushHistory(src, { status: 'error', changed: false, note: src.error });
      return { changed: false, error: src.error };
    } finally {
      scheduleNext(src);
    }
  }

  // Never throws: a source with an odd saved interval must not stop the other sources from refreshing.
  function scheduleNext(src) {
    delete src.nextDueAt;
    if (!src.refresh || src.refresh.mode !== 'auto' || src.kind !== 'link') return;
    try {
      const asked = Math.round(Number(src.refresh.everyMin));
      const every = Number.isFinite(asked) && asked > 0 ? Math.min(MAX_EVERY, Math.max(MIN_EVERY, asked)) : config.scheduler.defaultIntervalMin;
      const base = every * 60_000;
      const backoff = src.failures ? Math.min(base * 2 ** Math.min(src.failures, 6), 24 * 3_600_000) : base;
      const jitter = Math.floor(Math.random() * Math.min(base * 0.1, 600_000));
      src.nextDueAt = iso(now() + backoff + jitter);
    } catch { /* leave it unscheduled; an admin can still refresh it by hand */ }
  }

  function assertCapacity() {
    if (sources.length >= config.limits.sources) throw Object.assign(new Error(`This server keeps at most ${config.limits.sources} sources. Remove some first.`), { status: 400 });
  }

  async function addLink({ url, title, tags, refresh, auth, notes }) {
    await load();
    assertCapacity();
    let u;
    try { u = new URL(String(url).trim()); } catch { throw Object.assign(new Error('That does not look like a web address. Start it with https://'), { status: 400 }); }
    if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error('Only http and https links can be added.'), { status: 400 });
    if (u.username || u.password) throw Object.assign(new Error('This link has a user name or password inside it. Remove them from the address and use the sign-in options instead.'), { status: 400 });
    if (u.toString().length > MAX_URL) throw Object.assign(new Error('That web address is too long.'), { status: 400 });
    const dup = sources.find((s) => s.kind === 'link' && s.url === u.toString());
    if (dup) throw Object.assign(new Error('This link is already in the knowledge list.'), { status: 409, existingId: dup.id });
    const src = {
      id: newId(), kind: 'link', scope: 'shared', title: String(title || u.hostname + u.pathname).slice(0, 200), titleEdited: Boolean(title),
      url: u.toString(), bytes: 0, charCount: 0, chunkCount: 0, tags: (tags || []).map((t) => String(t).slice(0, 40)).slice(0, 12), notes: notes ? String(notes).slice(0, 1000) : undefined,
      refresh: clampRefresh(refresh, 'auto'), status: 'pending', addedAt: iso(now()), history: [],
    };
    const a = cleanAuth(auth);
    sources.push(src);
    if (a) {
      authMap[src.id] = secretBox.encrypt(JSON.stringify(a));
      src.authType = a.type;
      src.authHint = authHint(a);
      await saveAuth();
    } else src.authType = 'none';
    await pull(src, { force: true });
    await saveSources();
    return publicSource(src);
  }

  async function addContent({ kind, name, mime, bytes, title, text, tags, url, notes }) {
    await load();
    assertCapacity();
    const src = {
      id: newId(), kind, scope: 'shared', title: String(title || name || 'Pasted text').slice(0, 200), titleEdited: Boolean(title), fileName: name, mime,
      url: cleanLabelUrl(url), bytes: bytes ? bytes.length : Buffer.byteLength(text || ''), charCount: 0, chunkCount: 0, tags: (tags || []).map((t) => String(t).slice(0, 40)).slice(0, 12),
      notes: notes ? String(notes).slice(0, 1000) : undefined, refresh: { mode: 'manual', everyMin: config.scheduler.defaultIntervalMin }, status: 'pending', addedAt: iso(now()), history: [], authType: 'none',
    };
    try {
      const ex = bytes ? await extract.fromBytes(bytes, { name, mime, url: src.url }) : { kind: 'txt', title: src.title, text: String(text || ''), meta: {} };
      if (!ex.text || ex.text.trim().length < 5) throw new Error('No readable text was found in this file.');
      if (!title && ex.title) src.title = ex.title.slice(0, 200);
      await storeChunks(src, ex);
      src.contentHash = await extract.hash(ex.text);
      src.status = 'ok';
      src.lastFetchedAt = src.lastChangedAt = iso(now());
      pushHistory(src, { status: 'ok', changed: false, bytes: src.bytes, note: 'Added.' });
    } catch (e) {
      // "busy" means the server is reading other files right now, which is not a problem with this file.
      throw Object.assign(new Error(e.message || 'The file could not be read.'), { status: e && e.code === 'busy' ? 503 : 422 });
    }
    sources.push(src);
    await saveSources();
    return publicSource(src);
  }

  async function update(id, patch) {
    await load();
    const src = find(id);
    if (!src) throw Object.assign(new Error('That source was not found.'), { status: 404 });
    if (typeof patch.title === 'string' && patch.title.trim()) { src.title = patch.title.trim().slice(0, 200); src.titleEdited = true; }
    if (Array.isArray(patch.tags)) src.tags = patch.tags.map((t) => String(t).slice(0, 40)).slice(0, 12);
    if (typeof patch.notes === 'string') src.notes = patch.notes.slice(0, 1000);
    if (patch.refresh && src.kind === 'link') { src.refresh = clampRefresh(patch.refresh, src.refresh.mode); scheduleNext(src); }
    if (patch.auth !== undefined && src.kind === 'link') {
      const a = cleanAuth(patch.auth);
      if (a) { authMap[id] = secretBox.encrypt(JSON.stringify(a)); src.authType = a.type; src.authHint = authHint(a); }
      else { delete authMap[id]; src.authType = 'none'; delete src.authHint; }
      await saveAuth();
    }
    await saveSources();
    return publicSource(src);
  }

  async function remove(id) {
    await load();
    const i = sources.findIndex((s) => s.id === id);
    if (i < 0) return false;
    sources.splice(i, 1);
    index.removeSource(id);
    delete authMap[id];
    await Promise.all([saveSources(), saveAuth(), store.remove(`knowledge/chunks/${id}`)]);
    return true;
  }

  async function refresh(id, opts = {}) {
    await load();
    const src = find(id);
    if (!src) throw Object.assign(new Error('That source was not found.'), { status: 404 });
    if (src.kind !== 'link') throw Object.assign(new Error('Uploaded files and pasted text cannot be refreshed. Add the new version instead.'), { status: 400 });
    const r = await pull(src, opts);
    await saveSources();
    return { source: publicSource(src), ...r };
  }

  async function refreshMany(list, opts) {
    const out = { checked: 0, changed: 0, failed: 0 };
    for (const src of list) {
      let r;
      try { r = await pull(src, opts); } catch (e) { r = { changed: false, error: (e && e.message) || 'This source could not be refreshed.' }; }
      out.checked++;
      if (r.changed) out.changed++;
      if (r.error) out.failed++;
      await new Promise((res) => setTimeout(res, 300));
    }
    await saveSources();
    return out;
  }

  async function refreshAll(opts) {
    await load();
    return refreshMany(sources.filter((s) => s.kind === 'link'), opts);
  }

  async function refreshDue() {
    await load();
    const t = now();
    return refreshMany(sources.filter((s) => s.kind === 'link' && s.refresh && s.refresh.mode === 'auto' && s.nextDueAt && Date.parse(s.nextDueAt) <= t));
  }

  async function search(query, { k = 8, sourceIds, redact = false } = {}) {
    await load();
    return index.search(query, { k, sourceIds }).map(({ chunk, score }) => {
      const s = find(chunk.sourceId) || {};
      return { score, source: { id: s.id, title: s.title, url: redact ? redactUrl(s.url, { signedIn: Boolean(s.authType && s.authType !== 'none') }) : s.url, kind: s.kind, fileName: s.fileName }, chunk: { id: chunk.id, text: chunk.text, heading: chunk.heading, page: chunk.page } };
    });
  }

  return {
    load,
    list: async ({ redact = false } = {}) => { await load(); return sources.map((s) => publicSource(s, { redact })); },
    get: async (id, { redact = false } = {}) => { await load(); const s = find(id); return s ? publicSource(s, { redact }) : null; },
    chunksOf: async (id) => { await load(); return find(id) ? store.read(`knowledge/chunks/${id}`, []) : null; },
    stats: async () => { await load(); return { sources: sources.length, chunks: index.size, errors: sources.filter((s) => s.status === 'error' || s.status === 'blocked').length, auto: sources.filter((s) => s.refresh && s.refresh.mode === 'auto').length }; },
    addLink, addContent, update, remove, refresh, refreshAll, refreshDue, search,
  };
}
