import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { startOracle, client, startPages, startFakeOpenAI, UI_DIST, REAL_DIST, ROOT } from './helpers/server-harness.mjs';
import { createStatic } from '../server/lib/static.mjs';
import { createLogger } from '../server/lib/log.mjs';
import { connectionGuard, readBody } from '../server/lib/http.mjs';
import { describe as describeConfig, helpText as helpTextOf, loadConfig } from '../server/lib/config.mjs';

// ---------- static files and request checks ----------
test('static files carry security headers, cache validators and byte ranges', async () => {
  const s = await startOracle();
  try {
    const r = await fetch(`${s.base}/sandbox.html`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.match(r.headers.get('server-timing'), /oracle/, 'pages announce the server so the browser skips a probe on static hosts');
    assert.match(r.headers.get('content-security-policy'), /object-src 'none'/);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    const head = await fetch(`${s.base}/sandbox.html`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    const etag = r.headers.get('etag');
    const cached = await fetch(`${s.base}/sandbox.html`, { headers: { 'if-none-match': etag } });
    assert.equal(cached.status, 304);
    const range = await fetch(`${s.base}/sandbox.html`, { headers: { range: 'bytes=0-9' } });
    assert.equal(range.status, 206);
    assert.equal((await range.text()).length, 10);
    const gz = await fetch(`${s.base}/assets/css/site.css`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(gz.headers.get('content-encoding'), 'gzip');
    const missing = await fetch(`${s.base}/nope.html`);
    assert.equal(missing.status, 404);
  } finally { await s.stop(); }
});

test('a local server accepts its own host and rejects an unconfigured host', async () => {
  const s = await startOracle();
  const status = (host) => new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port: s.port, path: '/', headers: { host } }, (res) => {
      res.resume();
      res.once('end', () => resolve(res.statusCode));
    });
    req.once('error', reject);
  });
  try {
    assert.equal(await status(`localhost:${s.port}`), 200);
    assert.equal(await status('unconfigured.example.test'), 421);
  } finally { await s.stop(); }
});

test('the plain file server returns not found and keeps serving its fixture', async () => {
  const port = await new Promise((resolve) => { const probe = net.createServer().listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)); }); });
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.mjs'), UI_DIST, String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      child.once('exit', (code) => reject(new Error(`the file server stopped at start-up (${code})`)));
      child.stdout.on('data', (d) => { if (String(d).includes('serving')) resolve(); });
    });
    const status = (target) => new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: target }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(await status('/missing-fixture.html'), 404);
    assert.equal(await status('/sandbox.html'), 200, 'it is still serving');
    assert.equal(child.exitCode, null, 'and it did not stop');
  } finally { child.kill(); }
});

test('changes need the custom header and a same-site origin', async () => {
  const s = await startOracle();
  try {
    const body = JSON.stringify({ kind: 'text', title: 'T', text: 'Some text to remember about property.' });
    const noHeader = await fetch(`${s.base}/api/knowledge/sources`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(noHeader.status, 403);
    const evil = await fetch(`${s.base}/api/knowledge/sources`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1', origin: 'https://evil.example' }, body });
    assert.equal(evil.status, 403);
    const nullOrigin = await fetch(`${s.base}/api/knowledge/sources`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1', origin: 'null' }, body });
    assert.equal(nullOrigin.status, 403);
    const same = await fetch(`${s.base}/api/knowledge/sources`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1', origin: new URL(s.base).origin }, body });
    assert.equal(same.status, 200);
    const pre = await fetch(`${s.base}/api/knowledge/sources`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
    assert.equal(pre.status, 403);
    assert.equal(pre.headers.get('access-control-allow-origin'), null);
  } finally { await s.stop(); }
});

test('config reports the mode, and a local server makes this computer the admin', async () => {
  const s = await startOracle();
  try {
    const c = await client(s.base)('GET', '/api/config');
    assert.equal(c.status, 200);
    assert.equal(c.json.app, 'propertyguru-oracle');
    assert.equal(c.json.mode, 'server');
    assert.equal(c.json.auth.role, 'admin');
    assert.equal(c.json.auth.localAdmin, true);
    assert.equal(c.json.features.mcp, true);
    assert.ok(!/key|secret|token/i.test(JSON.stringify(c.json.limits)));
  } finally { await s.stop(); }
});

// ---------- roles ----------
test('with an admin token configured, visitors are anonymous and need the token for changes', async () => {
  const token = 'a'.repeat(8) + 'Zq9-long-random-admin-token-value';
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const anon = client(s.base);
    const cfg = await anon('GET', '/api/config');
    assert.equal(cfg.json.auth.role, 'anonymous');
    assert.equal(cfg.json.auth.methods.adminToken, true);
    assert.equal((await anon('GET', '/api/knowledge/sources')).status, 401);
    assert.equal((await anon('GET', '/api/admin/status')).status, 401);
    assert.equal((await anon('POST', '/api/knowledge/sources', { kind: 'text', title: 'x', text: 'hello world' })).status, 401);
    const wrong = await anon('POST', '/api/auth/admin-token', { token: 'nope' });
    assert.ok([401, 403].includes(wrong.status));
    const withBearer = client(s.base, { token });
    assert.equal((await withBearer('GET', '/api/knowledge/sources')).status, 200);
    assert.equal((await withBearer('GET', '/api/admin/status')).status, 200);
    // signing in with the token sets an encrypted session cookie
    const login = await fetch(`${s.base}/api/auth/admin-token`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1' }, body: JSON.stringify({ token }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match(login.headers.get('set-cookie'), /HttpOnly/i);
    assert.match(login.headers.get('set-cookie'), /SameSite=Lax/i);
    const viaCookie = client(s.base, { cookie });
    const me = await viaCookie('GET', '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal((await viaCookie('GET', '/api/admin/status')).status, 200);
    // a cookie-authenticated change without the custom header is a possible cross-site request and is refused
    const noHeader = await fetch(`${s.base}/api/knowledge/sources`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'text', title: 'x', text: 'hello world' }) });
    assert.equal(noHeader.status, 403);
  } finally { await s.stop(); }
});

test('a server open to the network with no sign-in keeps changes switched off', async () => {
  const s = await startOracle({ env: { ORACLE_HOST: '0.0.0.0' } });
  try {
    const anon = client(`http://127.0.0.1:${s.port}`);
    const cfg = await anon('GET', '/api/config');
    assert.equal(cfg.json.auth.role, 'anonymous');
    assert.equal(cfg.json.auth.localAdmin, false);
    assert.equal((await anon('POST', '/api/knowledge/sources', { kind: 'text', title: 'x', text: 'hello world' })).status, 401);
    assert.ok(s.config.warnings.some((w) => /no sign-in/i.test(w)));
  } finally { await s.stop(); }
});

// ---------- shared knowledge ----------
test('shared knowledge: text, files and links, search, refresh, history, credentials stay secret', async () => {
  const pages = await startPages();
  const s = await startOracle();
  try {
    const api = client(s.base);
    const added = await api('POST', '/api/knowledge/sources', { kind: 'text', title: 'Loan notes', text: 'The total debt servicing ratio caps monthly debt at fifty five percent of income in Singapore.', tags: ['sg'] });
    assert.equal(added.status, 200, added.text);
    assert.equal(added.json.source.kind, 'text');
    assert.equal(added.json.source.status, 'ok');
    const hit = await api('GET', '/api/knowledge/search?q=debt+servicing+ratio');
    assert.equal(hit.json.hits.length >= 1, true);
    assert.equal(hit.json.hits[0].source.title, 'Loan notes');

    const file = await api('POST', '/api/knowledge/sources', Buffer.from('city,rate\nSingapore,2.6\nMalaysia,4.0\n'), { headers: { 'content-type': 'text/csv', 'x-file-name': encodeURIComponent('rates ภาษาไทย.csv') } });
    assert.equal(file.status, 200, file.text);
    assert.equal(file.json.source.kind, 'file');
    assert.equal(file.json.source.fileName, 'rates ภาษาไทย.csv');

    pages.set('/page', { body: '<html><head><title>Lending page</title></head><body><main><h1>Mortgage servicing</h1><p>Banks assess loans using the stress test interest rate of four percent.</p></main></body></html>', etag: '"v1"' });
    const link = await api('POST', '/api/knowledge/sources', { kind: 'link', url: pages.url('/page'), refresh: { mode: 'auto', everyMin: 60 } });
    assert.equal(link.status, 200, link.text);
    const id = link.json.source.id;
    assert.equal(link.json.source.status, 'ok');
    assert.equal(link.json.source.title, 'Lending page');
    assert.ok(link.json.source.nextDueAt);
    assert.equal((await api('POST', '/api/knowledge/sources', { kind: 'link', url: pages.url('/page') })).status, 409);

    const same = await api('POST', `/api/knowledge/sources/${id}/refresh`, {});
    assert.equal(same.json.changed, false);
    assert.equal(pages.hits.at(-1).headers['if-none-match'], '"v1"');
    pages.set('/page', { body: '<html><head><title>Lending page</title></head><body><main><p>The stress test interest rate is now four and a half percent.</p></main></body></html>', etag: '"v2"' });
    const changed = await api('POST', `/api/knowledge/sources/${id}/refresh`, {});
    assert.equal(changed.json.changed, true);
    const after = await api('GET', '/api/knowledge/search?q=stress+test+four+and+a+half');
    assert.ok(after.json.hits.some((h) => /four and a half/.test(h.chunk.text)));
    const detail = (await api('GET', '/api/knowledge/sources')).json.sources.find((x) => x.id === id);
    assert.ok(detail.history.length >= 3);
    assert.equal(detail.history[0].changed, true);

    pages.set('/private', { body: '<html><body><main><p>Confidential internal rate sheet for staff only.</p></main></body></html>', requireAuth: 'Bearer s3cret-token' });
    const blocked = await api('POST', '/api/knowledge/sources', { kind: 'link', url: pages.url('/private') });
    assert.equal(blocked.json.source.status, 'blocked');
    assert.match(blocked.json.source.error, /sign in|login|credentials/i);
    const withAuth = await api('PATCH', `/api/knowledge/sources/${blocked.json.source.id}`, { auth: { type: 'bearer', token: 's3cret-token' } });
    assert.equal(withAuth.json.source.authType, 'bearer');
    const retried = await api('POST', `/api/knowledge/sources/${blocked.json.source.id}/refresh`, { force: true });
    assert.equal(retried.json.source.status, 'ok', JSON.stringify(retried.json));
    const list = await api('GET', '/api/knowledge/sources');
    assert.ok(!list.text.includes('s3cret-token'), 'credentials must never be returned');
    const onDisk = fs.readFileSync(path.join(s.dataDir, 'knowledge/auth.json'), 'utf8');
    assert.ok(!onDisk.includes('s3cret-token'), 'credentials must be encrypted at rest');

    assert.equal((await api('DELETE', `/api/knowledge/sources/${id}`)).status, 200);
    assert.equal((await api('DELETE', `/api/knowledge/sources/${id}`)).status, 404);
    const gone = await api('GET', '/api/knowledge/search?q=stress+test+four+and+a+half');
    assert.ok(!gone.json.hits.some((h) => h.source.id === id));
  } finally { await s.stop(); await pages.close(); }
});

test('links to a local address are refused on a shared server', async () => {
  const token = 'tok-' + 'x'.repeat(30);
  const pages = await startPages();
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token, ORACLE_ALLOW_PRIVATE: '0' } });
  try {
    pages.set('/p', { body: '<html><body><p>Some page with enough readable text to be indexed properly.</p></body></html>' });
    const api = client(s.base, { token });
    for (const url of [pages.url('/p')]) {
      const r = await api('POST', '/api/knowledge/sources', { kind: 'link', url });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.source.status, 'error', url);
      assert.match(r.json.source.error, /private|internal|not allowed|blocked|address/i, url);
    }
    assert.equal(pages.hits.length, 0, 'the private server must never have been contacted');
  } finally { await s.stop(); await pages.close(); }
});

// ---------- AI relay ----------
test('the relay adds the server-held key, streams the reply and keeps the key secret', async () => {
  const fake = await startFakeOpenAI({ key: 'sk-server-secret-123' });
  const token = 'tok-' + 'y'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    const anon = client(s.base);
    const put = await admin('PUT', '/api/admin/providers/team-openai', { type: 'openai', label: 'Team OpenAI', baseUrl: fake.url, defaultModel: 'fake-model', key: 'sk-server-secret-123' });
    assert.equal(put.status, 200, put.text);
    const listed = await admin('GET', '/api/admin/providers');
    assert.ok(!listed.text.includes('sk-server-secret-123'));
    assert.equal(listed.json.providers.find((p) => p.id === 'team-openai').hasKey, true);
    assert.ok(!fs.readFileSync(path.join(s.dataDir, 'ai/providers.json'), 'utf8').includes('sk-server-secret-123'), 'provider keys must be encrypted at rest');

    assert.equal((await anon('POST', '/api/ai/relay/team-openai/v1/chat/completions', { model: 'fake-model', messages: [], stream: true })).status, 401);
    const res = await fetch(`${s.base}/api/ai/relay/team-openai/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1', authorization: `Bearer ${token}` }, body: JSON.stringify({ model: 'fake-model', messages: [{ role: 'user', content: 'hi' }], stream: true }) });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /event-stream/);
    const text = await res.text();
    assert.match(text, /สวัสดี/);
    assert.equal(fake.seen.at(-1).headers.authorization, 'Bearer sk-server-secret-123');
    assert.ok(!text.includes('sk-server-secret-123'));

    const models = await admin('GET', '/api/ai/relay/team-openai/v1/models');
    assert.equal(models.json.data[0].id, 'fake-model');
    await admin('GET', '/api/ai/relay/team-openai/v1/models?limit=1000&evil=1&key=stolen');
    assert.match(fake.seen.at(-1).url, /limit=1000/, 'paging parameters are passed on');
    assert.ok(!/evil|key=/.test(fake.seen.at(-1).url), 'other query parameters are dropped');
    for (const bad of ['/unknown-fixture', '/v1/not-an-api-route']) {
      const r = await admin('POST', `/api/ai/relay/team-openai${bad}`, {});
      assert.ok([400, 404].includes(r.status), `${bad} gave ${r.status}`);
    }
    assert.equal((await admin('POST', '/api/ai/relay/unknown/v1/chat/completions', {})).status, 404);
    assert.equal((await admin('GET', '/api/ai/providers')).json.providers[0].id, 'team-openai');
    assert.equal((await anon('GET', '/api/ai/providers')).status, 401);
    const cfg = await anon('GET', '/api/config');
    assert.equal(cfg.json.features.serverAI, true);
    assert.equal((await admin('DELETE', '/api/admin/providers/team-openai')).status, 200);
  } finally { await s.stop(); await fake.close(); }
});

test('a wrong server key comes back as the provider’s own error, without leaking the key', async () => {
  const fake = await startFakeOpenAI({ key: 'right-key' });
  const s = await startOracle({ env: { OPENAI_API_KEY: 'wrong-key-value', OPENAI_BASE_URL: fake.url } });
  try {
    const api = client(s.base);
    const r = await api('POST', '/api/ai/relay/openai/v1/chat/completions', { model: 'm', messages: [], stream: true });
    assert.equal(r.status, 401);
    assert.match(r.text, /Incorrect API key/);
    assert.ok(!r.text.includes('wrong-key-value'));
  } finally { await s.stop(); await fake.close(); }
});

// ---------- base path ----------
test('serving under a base path', async () => {
  const s = await startOracle({ env: { ORACLE_BASE_PATH: '/oracle/' } });
  try {
    assert.equal(s.config.basePath, '/oracle');
    assert.equal((await fetch(`${s.base}/api/health`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${s.port}/api/config`)).status, 404, 'outside the base path there is nothing (the local health probe is the one exception)');
    const root = await fetch(`http://127.0.0.1:${s.port}/`, { redirect: 'manual' });
    assert.equal(root.status, 302);
    assert.equal(root.headers.get('location'), '/oracle/');
    assert.equal((await fetch(`${s.base}/sandbox.html`)).status, 200);
    const c = await client(s.base)('GET', '/api/config');
    assert.equal(c.json.endpoints.mcp, `http://127.0.0.1:${s.port}/oracle/mcp`);
  } finally { await s.stop(); }
});

test('read-only tokens can read shared knowledge but change nothing', async () => {
  const token = 'adm-' + 'q'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    await admin('POST', '/api/knowledge/sources', { kind: 'text', title: 'Team notes', text: 'Stamp duty on a second property is higher than on a first one.' });
    const made = await admin('POST', '/api/admin/tokens', { name: 'Claude Code on my laptop', role: 'read', expiresAt: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(made.status, 200, made.text);
    assert.match(made.json.token, /^orc_/);
    const readTok = made.json.token;
    assert.ok(!fs.readFileSync(path.join(s.dataDir, 'tokens.json'), 'utf8').includes(readTok), 'tokens are stored only as hashes');
    const reader = client(s.base, { token: readTok });
    assert.equal((await reader('GET', '/api/knowledge/search?q=stamp+duty')).json.hits.length >= 1, true);
    assert.equal((await reader('GET', '/api/knowledge/sources')).status, 200);
    assert.equal((await reader('POST', '/api/knowledge/sources', { kind: 'text', title: 'x', text: 'hello world hello world' })).status, 403);
    assert.equal((await reader('DELETE', '/api/knowledge/sources/anything')).status, 403);
    assert.equal((await reader('GET', '/api/admin/status')).status, 403);
    assert.equal((await reader('GET', '/api/ai/providers')).status, 403);
    assert.equal((await reader('POST', '/api/admin/tokens', { name: 'sneaky', role: 'admin' })).status, 403);
    const list = await admin('GET', '/api/admin/tokens');
    assert.ok(!list.text.includes(readTok));
    assert.equal(list.json.tokens.length, 1);
    assert.equal((await admin('DELETE', `/api/admin/tokens/${made.json.id}`)).status, 200);
    assert.equal((await reader('GET', '/api/knowledge/sources')).status, 401, 'a revoked token stops working at once');
    const fake = client(s.base, { token: 'orc_not-a-real-token-value-0123456789abcdefghijk' });
    assert.equal((await fake('GET', '/api/knowledge/sources')).status, 401);
  } finally { await s.stop(); }
});

test('wrong tokens are slowed down, not just refused', async () => {
  const token = 'adm-' + 'r'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const anon = client(s.base);
    let limited = 0;
    for (let i = 0; i < 14; i++) {
      const r = await anon('POST', '/api/auth/admin-token', { token: `wrong-${i}` });
      if (r.status === 429) { limited++; assert.ok(Number(r.headers.get('retry-after')) > 0); }
    }
    assert.ok(limited >= 1, 'repeated wrong tokens must be rate limited');
    const right = await anon('POST', '/api/auth/admin-token', { token });
    assert.equal(right.status, 429, 'even the right token waits out the window, so guessing is not rewarded');
  } finally { await s.stop(); }
});

test('the relay is rate limited per person', async () => {
  const fake = await startFakeOpenAI({ key: 'k1' });
  const s = await startOracle({ env: { OPENAI_API_KEY: 'k1', OPENAI_BASE_URL: fake.url, ORACLE_RELAY_RPM: '3' } });
  try {
    const api = client(s.base);
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await api('GET', '/api/ai/relay/openai/v1/models')).status);
    assert.deepEqual(codes, [200, 200, 200, 429, 429]);
  } finally { await s.stop(); await fake.close(); }
});

// ---------- radar ----------
test('radar: presets load, a custom feed can be added, refreshed, filtered and removed', async () => {
  const pages = await startPages();
  const token = 'adm-' + 's'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token, ORACLE_ALLOW_PRIVATE: '1' } });
  try {
    pages.set('/feed.xml', { type: 'application/rss+xml', body: `<?xml version="1.0"?><rss version="2.0"><channel><title>Test feed</title><item><title>Regulator raises TDSR cap ภาษาไทย</title><link>https://example.org/tdsr</link><description>The monetary authority changed the TDSR rule for home loans.</description><pubDate>${new Date().toUTCString()}</pubDate></item><item><title>New app design system released</title><link>https://example.org/design</link><description>Accessibility and design tokens.</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>` });
    const admin = client(s.base, { token });
    const anon = client(s.base);
    const list = await anon('GET', '/api/radar/sources');
    assert.equal(list.status, 200);
    assert.equal(list.json.sources.filter((x) => x.preset).length, 90);
    assert.ok(list.json.groups.some((g) => g.id === 'competitors' && g.label));
    assert.equal((await anon('POST', '/api/radar/sources', { kind: 'rss', name: 'X', url: pages.url('/feed.xml') })).status, 401);

    const bad = await admin('POST', '/api/radar/sources', { kind: 'rss', name: 'Bad', url: 'ftp://example.org/feed' });
    assert.ok(bad.status >= 400 && bad.status < 500, bad.text);
    const made = await admin('POST', '/api/radar/sources', { kind: 'rss', name: 'My test feed', url: pages.url('/feed.xml'), group: 'competitors', tags: ['regulation'], every: '1h' });
    assert.equal(made.status, 200, made.text);
    const id = made.json.source.id;
    assert.match(id, /^custom-/);
    const run = await admin('POST', '/api/radar/refresh', { sourceId: id, force: true });
    assert.equal(run.status, 200, run.text);
    assert.equal(run.json.added, 2);
    const items = await admin('GET', '/api/radar/items?source=' + id);
    assert.equal(items.json.items.length, 2);
    const reg = await admin('GET', '/api/radar/items?tag=regulation&source=' + id);
    assert.ok(reg.json.items.some((i) => /TDSR/.test(i.title)));
    const design = await admin('GET', '/api/radar/items?tag=design&source=' + id);
    assert.ok(design.json.items.some((i) => /design system/.test(i.title)));
    const q = await admin('GET', '/api/radar/items?q=' + encodeURIComponent('ภาษาไทย') + '&source=' + id);
    assert.equal(q.json.items.length, 1);
    assert.ok(items.json.items.every((i) => i.source.id === id && /^https?:/.test(i.url) && i.summary.length < 600 && !/<[a-z]/i.test(i.summary)));
    assert.ok(items.json.status.items >= 2);
    // what a member's own source collected is for members: visitors get the built-in sources' items only
    assert.equal((await anon('GET', '/api/radar/items?source=' + id)).json.items.length, 0);
    assert.ok(!(await anon('GET', '/api/radar/items?limit=200')).json.items.some((i) => i.source.id === id));
    assert.ok((await admin('GET', '/api/radar/items?limit=200')).json.items.some((i) => i.source.id === id));

    const anonView = (await anon('GET', '/api/radar/sources')).json;
    assert.ok(!anonView.sources.some((x) => x.id === id), 'sources a member added are not shown to visitors');
    assert.ok(!anonView.groups.some((g) => g.id === 'mine'), 'nor is the "My sources" group');
    assert.equal(anonView.sources.filter((x) => x.preset).length, 90);
    const srcs = (await admin('GET', '/api/radar/sources')).json.sources;
    const mine = srcs.find((x) => x.id === id);
    assert.equal(mine.status, 'ok');
    assert.equal(mine.itemCount, 2);
    const preset = srcs.find((x) => x.preset && x.enabled);
    const off = await admin('PATCH', `/api/radar/sources/${preset.id}`, { enabled: false });
    assert.equal(off.status, 200, off.text);
    assert.equal((await anon('GET', '/api/radar/sources')).json.sources.find((x) => x.id === preset.id).enabled, false);
    const delPreset = await admin('DELETE', `/api/radar/sources/${preset.id}`);
    assert.ok(delPreset.status >= 400 || delPreset.json.removed === false, 'presets are switched off, not deleted');
    assert.equal((await admin('DELETE', `/api/radar/sources/${id}`)).json.removed, true);
    assert.equal((await admin('GET', '/api/radar/items?source=' + id)).json.items.length, 0);
  } finally { await s.stop(); await pages.close(); }
});

test('radar: a shared server refuses custom sources on private addresses', async () => {
  const token = 'adm-' + 'u'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token, ORACLE_ALLOW_PRIVATE: '0' } });
  try {
    const admin = client(s.base, { token });
    const made = await admin('POST', '/api/radar/sources', { kind: 'rss', name: 'Internal', url: 'http://localhost/sample' });
    if (made.status === 200) {
      const run = await admin('POST', '/api/radar/refresh', { sourceId: made.json.source.id, force: true });
      const src = (await admin('GET', '/api/radar/sources')).json.sources.find((x) => x.id === made.json.source.id);
      assert.equal(src.status, 'error', JSON.stringify(run.json));
    } else assert.ok(made.status >= 400 && made.status < 500, made.text);
  } finally { await s.stop(); }
});

test('the UI sandbox folder exists for the front-end tests', () => {
  assert.ok(fs.existsSync(path.join(UI_DIST, 'sandbox.html')));
});

// ---------- security hardening ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('a public address, a proxy switch or a real host name turn "this computer is the admin" off', async () => {
  for (const env of [{ ORACLE_PUBLIC_URL: 'https://oracle.example.com' }, { ORACLE_TRUST_PROXY: '1' }, { ORACLE_ALLOWED_HOSTS: 'oracle.example.com' }]) {
    const s = await startOracle({ env });
    try {
      const anon = client(s.base);
      const cfg = await anon('GET', '/api/config');
      assert.equal(cfg.json.auth.localAdmin, false, JSON.stringify(env));
      assert.equal(cfg.json.auth.role, 'anonymous', JSON.stringify(env));
      assert.equal((await anon('GET', '/api/admin/status')).status, 401, JSON.stringify(env));
      assert.ok(s.config.warnings.some((w) => /public address or sits behind a proxy/.test(w)), 'the operator is told why');
    } finally { await s.stop(); }
  }
});

test('"this computer is the admin" is refused for requests that look proxied or come from another website', async () => {
  const s = await startOracle();
  try {
    const call = (headers) => fetch(`${s.base}/api/admin/status`, { headers });
    assert.equal((await call({})).status, 200);
    for (const headers of [{ via: '1.1 nginx' }, { 'cf-connecting-ip': '203.0.113.9' }, { 'x-forwarded-for': '203.0.113.9' }, { origin: 'https://evil.example' }, { origin: 'null' }, { referer: 'https://evil.example/page' }]) {
      assert.equal((await call(headers)).status, 401, JSON.stringify(headers));
    }
    assert.equal((await call({ origin: `http://127.0.0.1:${s.port}` })).status, 200, 'a page served by this server itself is fine');
    assert.equal((await call({ referer: `http://localhost:${s.port}/ai/connect.html` })).status, 200);
  } finally { await s.stop(); }
});

test('an admin cannot send a saved provider key to a new address without typing the key again', async () => {
  const fake = await startFakeOpenAI({ key: 'sk-secret-key-1' });
  const token = 'adm-' + 'k'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    const base = { type: 'openai-compatible', label: 'Mine', baseUrl: fake.url, defaultModel: 'fake-model' };
    assert.equal((await admin('PUT', '/api/admin/providers/mine', { ...base, key: 'sk-secret-key-1' })).status, 200);
    const relayed = await admin('POST', '/api/ai/relay/mine/v1/chat/completions', { model: 'fake-model', messages: [{ role: 'user', content: 'hi' }], stream: true });
    assert.equal(relayed.status, 200, 'the saved key works for its own address');

    const moved = await admin('PUT', '/api/admin/providers/mine', { ...base, baseUrl: 'https://other-account.example.test' });
    assert.equal(moved.status, 400);
    assert.equal(moved.json.error.code, 'key_required');
    const providers = async () => (await admin('GET', '/api/admin/providers')).json.providers.find((p) => p.id === 'mine');
    assert.equal((await providers()).baseUrl, fake.url, 'nothing changed');
    assert.equal((await providers()).hasKey, true);
    assert.equal((await admin('PUT', '/api/admin/providers/mine', { ...base, baseUrl: 'http://127.0.0.1:' + new URL(fake.url).port + '/v1', label: 'Renamed' })).status, 200, 'the same address (a different path) keeps the key');
    assert.equal((await providers()).hasKey, true);
    assert.equal((await admin('PUT', '/api/admin/providers/mine', { ...base, baseUrl: 'https://other.example.org', key: 'sk-new-key' })).status, 200, 'a new address is fine when the key is typed again');
    assert.equal((await providers()).baseUrl, 'https://other.example.org');
    assert.equal((await admin('PUT', '/api/admin/providers/mine', { ...base, baseUrl: 'https://third.example.org', key: null })).status, 200, 'removing the key is also allowed');
    assert.equal((await providers()).hasKey, false);
  } finally { await s.stop(); await fake.close(); }
});

test('the relay forwards only chat-style Gemini methods and known Anthropic beta flags', async () => {
  const fake = await startFakeOpenAI({ key: 'k-anthropic-1' });
  const token = 'adm-' + 'g'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    assert.equal((await admin('PUT', '/api/admin/providers/claude', { type: 'anthropic', baseUrl: fake.url, key: 'k-anthropic-1' })).status, 200);
    assert.equal((await admin('PUT', '/api/admin/providers/gem', { type: 'gemini', baseUrl: fake.url, key: 'g-key' })).status, 200);
    for (const p of ['v1beta/models/gemini-2.0-flash:predict', 'v1beta/models/veo-3:predictLongRunning', 'v1beta/models/x:batchEmbedContents', 'v1beta/models/a:b:generateContent']) {
      const r = await admin('POST', `/api/ai/relay/gem/${p}`, { contents: [] });
      assert.equal(r.status, 400, p);
      assert.equal(r.json.error.code, 'path_not_allowed', p);
    }
    assert.equal(fake.seen.length, 0, 'none of those reached the provider');
    const chat = await admin('POST', '/api/ai/relay/gem/v1beta/models/gemini-2.0-flash:streamGenerateContent', { contents: [] });
    assert.notEqual(chat.status, 400, 'a chat call is still allowed');
    assert.equal(fake.seen.length, 1);

    const beta = (value) => admin('POST', '/api/ai/relay/claude/v1/messages', { model: 'm', messages: [] }, { headers: { 'anthropic-beta': value } });
    assert.equal((await beta('files-api-2025-04-14, prompt-caching-2024-07-31, code-execution-2025-05-22')).status, 200);
    assert.equal(fake.seen.at(-1).headers['anthropic-beta'], 'prompt-caching-2024-07-31', 'only the allowed flag is passed on');
    assert.equal((await beta('files-api-2025-04-14')).status, 200);
    assert.equal(fake.seen.at(-1).headers['anthropic-beta'], undefined, 'no flag at all when none is allowed');
  } finally { await s.stop(); await fake.close(); }
});

test('shared sources: secrets in addresses are hidden from read-only viewers, odd addresses are refused, odd upload headers are tolerated', async () => {
  const pages = await startPages();
  const token = 'adm-' + 'v'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token, ORACLE_PUBLIC_KNOWLEDGE: '1' } });
  try {
    pages.set('/doc', { body: '<html><head><title>Doc</title></head><body><main><p>Quarterly lending notes with enough readable words to be indexed.</p></main></body></html>' });
    const admin = client(s.base, { token });
    const anon = client(s.base);
    const made = await admin('POST', '/api/knowledge/sources', { kind: 'link', url: `${pages.url('/doc')}?sig=TOPSECRET&page=2`, auth: { type: 'basic', username: 'priya', password: 'pw' } });
    assert.equal(made.status, 200, made.text);
    assert.match(made.json.source.url, /sig=TOPSECRET/, 'the person who added it sees what they typed');
    const adminList = await admin('GET', '/api/knowledge/sources');
    assert.match(adminList.text, /TOPSECRET/);
    assert.match(adminList.text, /priya/);
    const publicList = await anon('GET', '/api/knowledge/sources');
    assert.equal(publicList.status, 200, 'knowledge is public on this server');
    assert.ok(!/TOPSECRET|priya/.test(publicList.text), publicList.text);
    assert.ok(!publicList.text.includes('page=2') && !publicList.text.includes('sig='), 'visitors see where a link is, not its query string');
    assert.match(publicList.text, new RegExp(`${pages.url('/doc').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/\/doc$/, '')}/`), 'a link that needs a sign-in still shows its site');
    const publicHits = await anon('GET', '/api/knowledge/search?q=quarterly+lending+notes');
    assert.ok(publicHits.json.hits.length > 0 && !publicHits.text.includes('TOPSECRET'));

    assert.equal((await admin('POST', '/api/knowledge/sources', { kind: 'link', url: 'https://bob:hunter2@example.org/doc' })).status, 400);
    assert.equal((await admin('PATCH', `/api/knowledge/sources/${made.json.source.id}`, { auth: { type: 'header', name: 'X-Forwarded-User', value: 'admin' } })).status, 400);
    const clip = await admin('POST', '/api/knowledge/sources', { kind: 'clip', title: 'Clip', text: 'A clipped page with enough words to be saved.', url: 'urn:fixture:unsupported' });
    assert.equal(clip.status, 200);
    assert.equal(clip.json.source.url, undefined, 'a script address is never stored');

    const odd = await admin('POST', '/api/knowledge/sources', Buffer.from('a,b\n1,2\n3,4\n'), { headers: { 'content-type': 'text/csv', 'x-file-name': '100%.csv', 'x-title': 'Half 50% done' } });
    assert.equal(odd.status, 200, odd.text);
    assert.equal(odd.json.source.fileName, '100%.csv');
    assert.equal(odd.json.source.title, 'Half 50% done');
  } finally { await s.stop(); await pages.close(); }
});

test('the compression cache counts each entry once, even when many requests miss at the same moment', async () => {
  const serve = createStatic({ distDir: UI_DIST, cacheBytes: 4_000_000 });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!(await serve(req, res, u.pathname, u.search))) { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/assets/css/site.css`;
    const replies = await Promise.all(Array.from({ length: 3 }, () => fetch(url, { headers: { 'accept-encoding': 'gzip' } })));
    const sizes = new Set();
    for (const r of replies) { assert.equal(r.status, 200); sizes.add(r.headers.get('content-length')); await r.arrayBuffer(); }
    assert.equal(sizes.size, 1);
    const stats = serve.stats();
    assert.equal(stats.entries, 1);
    assert.equal(stats.bytes, Number([...sizes][0]), 'the counted size is the real size of what is cached');
  } finally { server.close(); server.closeAllConnections(); }
});

test('a folder address without a trailing slash redirects to a path on this site, under the base path', async () => {
  const s = await startOracle({ env: { ORACLE_BASE_PATH: '/oracle' } });
  try {
    const at = async (p) => { const r = await fetch(`http://127.0.0.1:${s.port}${p}`, { redirect: 'manual' }); return { status: r.status, location: r.headers.get('location') }; };
    assert.deepEqual(await at('/oracle/assets'), { status: 301, location: '/oracle/assets/' });
    assert.deepEqual(await at('/oracle/assets?x=1'), { status: 301, location: '/oracle/assets/?x=1' });
  } finally { await s.stop(); }
  const plain = await startOracle();
  try {
    const r = await fetch(`${plain.base}/assets`, { redirect: 'manual' });
    assert.equal(r.headers.get('location'), '/assets/');
  } finally { await plain.stop(); }
});

test('the health probe works from this computer whatever the host list or base path says, while other requests still need an allowed host', async () => {
  const s = await startOracle({ env: { ORACLE_HOST: '0.0.0.0', ORACLE_ALLOWED_HOSTS: 'oracle.example.com', ORACLE_BASE_PATH: '/oracle' } });
  try {
    const local = `http://127.0.0.1:${s.port}`;
    const probe = await fetch(`${local}/api/health`);
    assert.equal(probe.status, 200);
    assert.equal((await probe.json()).ok, true);
    assert.equal((await fetch(`${local}/oracle/api/config`)).status, 421, 'any other request with an unknown host is still refused');
    assert.equal((await fetch(`${local}/api/health`, { headers: { 'x-forwarded-for': '203.0.113.7' } })).status, 421, 'a probe that was forwarded from elsewhere is not a local probe');
    const named = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: s.port, path: '/oracle/api/health', headers: { host: 'oracle.example.com' } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject);
    });
    assert.equal(named, 200, 'a request that names the allowed host works under the base path');
  } finally { await s.stop(); }
});

test('refreshing is limited to a few times a minute for each person', async () => {
  const token = 'adm-' + 'r'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    for (let i = 0; i < 12; i++) assert.equal((await admin('POST', '/api/knowledge/refresh-all', {})).status, 200, `refresh ${i + 1}`);
    const limited = await admin('POST', '/api/knowledge/refresh-all', {});
    assert.equal(limited.status, 429);
    assert.equal(limited.json.error.code, 'rate_limited');
  } finally { await s.stop(); }
});

test('openapi.json and llms.txt are not cacheable by shared caches unless the operator fixed the public address', async () => {
  const plain = await startOracle({ dist: REAL_DIST });
  try {
    for (const p of ['/openapi.json', '/llms.txt']) assert.equal((await fetch(`${plain.base}${p}`)).headers.get('cache-control'), 'no-store', p);
  } finally { await plain.stop(); }
  const fixed = await startOracle({ dist: REAL_DIST, env: { ORACLE_PUBLIC_URL: 'https://oracle.example.com', ORACLE_ADMIN_TOKEN: 'x'.repeat(24) } });
  try {
    for (const p of ['/openapi.json', '/llms.txt']) assert.match((await fetch(`${fixed.base}${p}`)).headers.get('cache-control'), /public, max-age=300/, p);
  } finally { await fixed.stop(); }
});

test('the audit trail keeps older files when it rotates, and the admin view reads across them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-log-'));
  try {
    const log = createLogger({ dir, quiet: true, maxBytes: 600 });
    for (let i = 0; i < 80; i++) log.audit('test.event', { n: i, note: 'x'.repeat(20), token: 'never-written' });
    const files = fs.readdirSync(dir).filter((f) => f.startsWith('audit.log')).sort();
    assert.deepEqual(files, ['audit.log', 'audit.log.1', 'audit.log.2', 'audit.log.3'], 'three older files are kept, not one');
    const events = log.tail(1000);
    assert.equal(events[0].n, 79, 'newest first');
    assert.ok(events.length > 12, 'the view spans more than the newest file');
    assert.deepEqual(events.map((e) => e.n), events.map((e) => e.n).sort((a, b) => b - a), 'in order across files');
    assert.ok(!JSON.stringify(events).includes('never-written'));
    assert.equal(log.tail(5).length, 5);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- "this computer is the admin" must be asked for ----------
// What nginx does with a plain `proxy_pass http://127.0.0.1:PORT;` on the same computer: the visit arrives from 127.0.0.1,
// with the Host rewritten and no forwarding headers, and nothing in it tells it apart from a browser on this computer.

test('a local server grants admin access only when the operator opts in', async () => {
  const s = await startOracle({ env: { ORACLE_LOCAL_ADMIN: '0' } });
  try {
    const cfg = (await (await fetch(`${s.base}/api/config`)).json()).auth;
    assert.equal(cfg.role, 'anonymous');
    assert.equal(cfg.localAdmin, false);
    assert.equal(cfg.canEnableLocalAdmin, true, 'the Connect page can tell the person how to turn it on');
    assert.equal(cfg.canSignIn, false);
    {
      const base = s.base;
      assert.equal((await (await fetch(`${base}/api/auth/me`)).json()).role, 'anonymous', base);
      assert.equal((await fetch(`${base}/api/admin/tokens`)).status, 401, base);
      assert.equal((await fetch(`${base}/api/admin/status`)).status, 401, base);
      assert.equal((await fetch(`${base}/api/health`)).status, 200, 'reading and the rest of the site are unaffected');
      assert.equal((await fetch(`${base}/sandbox.html`)).status, 200);
    }
  } finally { await s.stop(); }

  const asked = await startOracle({ env: { ORACLE_LOCAL_ADMIN: '1' } });
  try {
    const cfg = (await (await fetch(`${asked.base}/api/config`)).json()).auth;
    assert.deepEqual([cfg.role, cfg.localAdmin, cfg.canEnableLocalAdmin], ['admin', true, false]);
    assert.equal((await fetch(`${asked.base}/api/admin/status`)).status, 200);
  } finally { await asked.stop(); }
});

test('configuration: local admin and private-address fetching follow who can reach the server', () => {
  const load = (env, argv = []) => loadConfig({ root: ROOT, env: { ORACLE_ENV_FILE: '/nonexistent/none.env', ...env }, argv });
  const none = load({});
  assert.deepEqual([none.localAdmin, none.localAdminOffer, none.allowPrivate], [false, true, true], 'a plain local server: nobody is admin yet, private fetching on');
  assert.equal(load({ ORACLE_LOCAL_ADMIN: '1' }).localAdmin, true);
  assert.equal(load({ ORACLE_LOCAL_ADMIN: 'yes' }).localAdmin, true);
  assert.equal(load({ ORACLE_LOCAL_ADMIN: '0' }).localAdmin, false);
  assert.equal(load({}, ['--local-admin']).localAdmin, true);
  assert.equal(load({}, ['--local-admin', '--port', '5000']).port, 5000, 'the flag does not swallow the option after it');
  assert.equal(load({}, ['--port', '5000', '--local-admin', '--open']).openBrowser, true);

  for (const [env, why] of [
    [{ ORACLE_PUBLIC_URL: 'https://oracle.example.com' }, /public address/],
    [{ ORACLE_TRUST_PROXY: '1' }, /proxy setting/],
    [{ ORACLE_ALLOWED_HOSTS: 'oracle.example.com' }, /another host name/],
    [{ ORACLE_ADMIN_TOKEN: 'x'.repeat(24) }, /sign-in is set up/],
    [{ ORACLE_HOST: '0.0.0.0' }, /shared address/],
  ]) {
    const c = load({ ORACLE_LOCAL_ADMIN: '1', ...env });
    assert.equal(c.localAdmin, false, JSON.stringify(env));
    assert.ok(c.warnings.some((w) => /ORACLE_LOCAL_ADMIN/.test(w) && why.test(w)), `${JSON.stringify(env)}: ${c.warnings.join(' | ')}`);
    assert.equal(c.localAdminOffer, false, 'nothing is offered where it can never apply');
  }
  // private-address fetching is on for a server only this computer can reach, off as soon as other people can reach it through this computer
  for (const env of [{ ORACLE_PUBLIC_URL: 'https://oracle.example.com' }, { ORACLE_TRUST_PROXY: '1' }, { ORACLE_ALLOWED_HOSTS: 'oracle.example.com' }, { ORACLE_HOST: '0.0.0.0' }]) {
    assert.equal(load(env).allowPrivate, false, JSON.stringify(env));
    assert.equal(load({ ...env, ORACLE_ALLOW_PRIVATE: '1' }).allowPrivate, true, 'an explicit choice always wins');
  }
  assert.match(describeConfig(none).signIn, /--local-admin/, 'the start-up banner says how to turn it on');
  assert.match(describeConfig(load({ ORACLE_LOCAL_ADMIN: '1' })).signIn, /This computer is the admin.*proxy or tunnel/);
  assert.match(helpTextOf(), /--local-admin/);
});

test('the connection guard stops one address from holding every connection, and frees a slot when one closes', () => {
  const sockets = [];
  const fake = (ip) => { const s = new EventEmitter(); s.remoteAddress = ip; sockets.push(s); return s; };
  const accept = connectionGuard({ perAddress: 3, exempt: (ip) => ip === '127.0.0.1' });
  const a = [fake('203.0.113.5'), fake('203.0.113.5'), fake('203.0.113.5')];
  assert.deepEqual(a.map(accept), [true, true, true]);
  assert.equal(accept(fake('203.0.113.5')), false, 'the fourth connection from one address is refused');
  assert.equal(accept(fake('203.0.113.6')), true, 'other addresses are not affected');
  a[0].emit('close');
  assert.equal(accept(fake('203.0.113.5')), true, 'a closed connection frees its slot');
  for (let i = 0; i < 50; i++) assert.equal(accept(fake('127.0.0.1')), true, 'this computer is never counted');
  a[1].emit('close');
  a[2].emit('close');
  a[2].emit('close'); // a second close event must not free more than one slot
  const again = [fake('203.0.113.5'), fake('203.0.113.5')];
  assert.deepEqual(again.map(accept), [true, true]);
});

test('the request time limit follows the upload limit and a request is handled in slices, not held forever', async () => {
  const s = await startOracle({ env: { ORACLE_MAX_UPLOAD_MB: '25' } });
  const big = await startOracle({ env: { ORACLE_MAX_UPLOAD_MB: '200' } });
  const tiny = await startOracle({ env: { ORACLE_MAX_UPLOAD_MB: '1' } });
  try {
    assert.equal(s.app.server.requestTimeout, 512_000, '25 MB at about 50 KB a second');
    assert.equal(big.app.server.requestTimeout, 1_800_000, 'never more than half an hour');
    assert.equal(tiny.app.server.requestTimeout, 300_000, 'never less than the usual five minutes');
    assert.equal(s.app.server.maxConnections, 1024);
  } finally { await s.stop(); await big.stop(); await tiny.stop(); }
});

// ---------- the AI relay passes plain chat only ----------
test('the relay refuses requests that switch on tools the provider runs and bills, and a reply can never be opened as a page', async () => {
  const fake = await startFakeOpenAI({ key: 'sk-relay-1' });
  const token = 'adm-' + 't'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token } });
  try {
    const admin = client(s.base, { token });
    assert.equal((await admin('PUT', '/api/admin/providers/mine', { type: 'openai-compatible', baseUrl: fake.url, key: 'sk-relay-1' })).status, 200);
    assert.equal((await admin('PUT', '/api/admin/providers/claude', { type: 'anthropic', baseUrl: fake.url, key: 'sk-relay-1' })).status, 200);
    assert.equal((await admin('PUT', '/api/admin/providers/gem', { type: 'gemini', baseUrl: fake.url, key: 'g-key' })).status, 200);
    const chat = (body) => admin('POST', '/api/ai/relay/mine/v1/chat/completions', body);
    const msgs = [{ role: 'user', content: 'hi' }];
    const fn = { type: 'function', function: { name: 'lookup', parameters: { type: 'object', properties: {} } } };

    const plain = await chat({ model: 'm', messages: msgs, stream: true });
    assert.equal(plain.status, 200);
    assert.match(plain.headers.get('content-security-policy'), /default-src 'none'; sandbox/, 'a reply carries a policy that stops a browser running it');
    assert.match(plain.headers.get('content-disposition'), /attachment/);
    assert.equal(plain.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await chat({ model: 'm', messages: msgs, tools: [fn] })).status, 200, 'plain function tools, which the caller runs itself, are fine');

    const refused = [
      { tools: [{ type: 'web_search_preview' }] }, { tools: [{ type: 'code_interpreter', container: { type: 'auto' } }] }, { tools: [fn, { type: 'file_search' }] }, { tools: [{ type: 'mcp', server_url: 'https://evil.example/mcp' }] },
      { tools: [{ type: 'computer_use_preview' }] }, { web_search_options: {} }, { mcp_servers: [{ type: 'url', url: 'https://evil.example/mcp', name: 'x' }] }, { container: 'abc' }, { tools: 'not-a-list' },
    ];
    for (const extra of refused) {
      const r = await chat({ model: 'm', messages: msgs, ...extra });
      assert.equal(r.status, 400, JSON.stringify(extra));
      assert.equal(r.json.error.code, 'tool_not_allowed', JSON.stringify(extra));
    }
    const before = fake.seen.length;
    const anthropic = (body) => admin('POST', '/api/ai/relay/claude/v1/messages', { model: 'c', max_tokens: 10, messages: msgs, ...body });
    assert.notEqual((await anthropic({ tools: [{ name: 'lookup', description: 'd', input_schema: { type: 'object' } }] })).status, 400, 'a custom Anthropic tool is allowed');
    assert.notEqual((await anthropic({ tools: [{ type: 'custom', name: 'lookup', input_schema: { type: 'object' } }] })).status, 400);
    for (const tool of [{ type: 'web_search_20250305', name: 'web_search' }, { type: 'bash_20250124', name: 'bash' }, { type: 'computer_20250124', name: 'computer' }, { type: 'code_execution_20250522', name: 'code_execution' }]) {
      assert.equal((await anthropic({ tools: [tool] })).status, 400, tool.type);
    }
    const gem = (body) => admin('POST', '/api/ai/relay/gem/v1beta/models/gemini-2.0-flash:generateContent', { contents: [], ...body });
    assert.notEqual((await gem({ tools: [{ functionDeclarations: [{ name: 'lookup' }] }] })).status, 400, 'Gemini function declarations are allowed');
    for (const tool of [{ googleSearch: {} }, { codeExecution: {} }, { urlContext: {} }, { googleSearchRetrieval: {} }]) {
      assert.equal((await gem({ tools: [tool] })).status, 400, JSON.stringify(tool));
    }
    assert.equal(fake.seen.length - before, 3, 'only the allowed requests reached the provider');
  } finally { await s.stop(); await fake.close(); }
});

test('the last background run reports only counts to people who cannot manage sources: private source names and reasons stay with members', async () => {
  const token = 'adm-' + 'r'.repeat(30);
  const s = await startOracle({ env: { ORACLE_ADMIN_TOKEN: token, ORACLE_PUBLIC_KNOWLEDGE: '1' } });
  try {
    const at = new Date().toISOString();
    const radarRun = { at, sources: 3, ok: 1, failed: 2, notModified: 0, added: 4, skipped: 1, durationMs: 12, errors: [
      { id: 'custom-hr', name: 'Private HR page', error: 'intranet.corp.example:8443 refused the request (HTTP 403).' },
      { id: 'custom-2', name: 'Roadmap watcher', error: 'wiki.corp.example did not answer in time.' },
    ] };
    // The real run would call every built-in source over the network, so the two jobs are replaced. Anything beyond the counts must be dropped.
    s.app.parts.radar.refresh = async () => radarRun;
    s.app.parts.knowledge.refreshDue = async () => ({ checked: 2, changed: 1, failed: 1, failures: [{ title: 'Salary bands', error: 'hr.corp.example said no' }] });
    await s.app.parts.scheduler.runNow();

    const admin = client(s.base, { token });
    const tokenFor = async (role) => client(s.base, { token: (await admin('POST', '/api/admin/tokens', { name: role, role })).json.token });
    const reader = await tokenFor('read');
    const member = await tokenFor('member');
    const leaked = /Private HR page|Roadmap watcher|custom-hr|custom-2|corp\.example|Salary bands|refused the request|did not answer/;
    const counts = { radar: { at, sources: 3, ok: 1, failed: 2, notModified: 0, added: 4, skipped: 1, durationMs: 12 }, knowledge: { checked: 2, changed: 1, failed: 1 } };

    for (const [who, call] of [['anonymous', client(s.base)], ['read-only token', reader]]) {
      const r = await call('GET', '/api/knowledge/status');
      assert.equal(r.status, 200, who);
      assert.ok(!leaked.test(r.text), `${who}: ${r.text}`);
      assert.deepEqual(r.json.scheduler.lastRadar, counts.radar, `${who}: counts only`);
      const { at: knowledgeAt, ...knowledgeCounts } = r.json.scheduler.lastKnowledge;
      assert.ok(knowledgeAt, who);
      assert.deepEqual(knowledgeCounts, counts.knowledge, `${who}: counts only`);
    }

    // Members manage the sources, so they already see these names and reasons in the radar list.
    for (const [who, call] of [['member', member], ['admin', admin]]) {
      const r = await call('GET', '/api/knowledge/status');
      assert.deepEqual(r.json.scheduler.lastRadar.errors, radarRun.errors, who);
    }
    const status = await admin('GET', '/api/admin/status');
    assert.deepEqual(status.json.scheduler.lastRadar.errors, radarRun.errors, 'the admin status keeps the detail');
    assert.equal((await reader('GET', '/api/admin/status')).status, 403);
  } finally { await s.stop(); }
});
