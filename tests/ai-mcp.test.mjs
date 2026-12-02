import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startOracle, client, startPages, REAL_DIST, ROOT } from './helpers/server-harness.mjs';
import { findBrowser } from '../server/lib/pdf.mjs';

const haveSite = fs.existsSync(path.join(REAL_DIST, 'assets/js/index.js')) && fs.existsSync(path.join(REAL_DIST, 'assets/knowledge.json'));
const skipSite = haveSite ? false : 'run "node build.mjs" first';
const TOKEN = 'mcp-' + 'z'.repeat(30);

const rpc = (id, method, params = {}) => ({ jsonrpc: '2.0', id, method, params });
const modernHeaders = (method, name) => ({ 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(name ? { 'mcp-name': name } : {}) });
const meta = { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} } };
async function post(base, body, headers) {
  const res = await fetch(`${base}/mcp`, { method: 'POST', headers: headers || { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
}

test('MCP legacy handshake (2025 era): initialize, ping, tools/list, tools/call', { skip: skipSite }, async () => {
  const s = await startOracle({ dist: REAL_DIST, env: { ORACLE_ADMIN_TOKEN: TOKEN } });
  try {
    const init = await post(s.base, rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }));
    assert.equal(init.status, 200);
    assert.equal(init.json.result.protocolVersion, '2025-06-18');
    assert.equal(init.json.result.serverInfo.name, 'propertyguru-oracle');
    assert.ok(init.json.result.capabilities.tools);
    assert.equal(init.headers.get('mcp-session-id'), null, 'the server is stateless and must not mint sessions');
    const older = await post(s.base, rpc(2, 'initialize', { protocolVersion: '2099-01-01' }));
    assert.ok(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].includes(older.json.result.protocolVersion));
    const note = await post(s.base, { jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(note.status, 202);
    const ping = await post(s.base, rpc(3, 'ping'));
    assert.deepEqual(ping.json.result, {});
    const list = await post(s.base, rpc(4, 'tools/list'));
    const names = list.json.result.tools.map((t) => t.name);
    assert.deepEqual(names, ['search', 'fetch', 'list_categories', 'radar_latest'].filter((n) => names.includes(n)), 'anonymous sees only public tools');
    assert.ok(!names.includes('search_knowledge'));
    for (const t of list.json.result.tools) { assert.equal(t.annotations.readOnlyHint, true); assert.equal(t.inputSchema.type, 'object'); }
    const call = await post(s.base, rpc(5, 'tools/call', { name: 'search', arguments: { query: 'HDB loan eligibility', limit: 3 } }));
    assert.equal(call.json.result.isError, undefined);
    const parsed = JSON.parse(call.json.result.content[0].text);
    assert.deepEqual(parsed, call.json.result.structuredContent);
    assert.ok(parsed.results.length >= 1);
    for (const r of parsed.results) { assert.ok(r.id && r.title && /^http/.test(r.url)); }
    const page = await post(s.base, rpc(6, 'tools/call', { name: 'fetch', arguments: { id: parsed.results[0].id } }));
    const doc = JSON.parse(page.json.result.content[0].text);
    assert.ok(doc.text.length > 200 && doc.title && /^http/.test(doc.url));
    const unknown = await post(s.base, rpc(7, 'tools/call', { name: 'delete_everything', arguments: {} }));
    assert.equal(unknown.json.error.code, -32602);
    const empty = await post(s.base, rpc(8, 'tools/call', { name: 'search', arguments: { query: '   ' } }));
    assert.equal(empty.json.result.isError, true);
    const gated = await post(s.base, rpc(9, 'tools/call', { name: 'search_knowledge', arguments: { query: 'x' } }));
    assert.equal(gated.json.result.isError, true);
    assert.match(gated.json.result.content[0].text, /token/i);
    const withToken = await post(s.base, rpc(10, 'tools/list'), { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${TOKEN}` });
    assert.ok(withToken.json.result.tools.some((t) => t.name === 'search_knowledge'));
    const batch = await post(s.base, [rpc(11, 'ping'), rpc(12, 'tools/list')]);
    assert.equal(batch.json.length, 2);
  } finally { await s.stop(); }
});

test('MCP 2026-07-28: discovery, header checks and cache hints', { skip: skipSite }, async () => {
  const s = await startOracle({ dist: REAL_DIST, env: { ORACLE_ADMIN_TOKEN: TOKEN } });
  try {
    const d = await post(s.base, rpc('d1', 'server/discover', meta), modernHeaders('server/discover'));
    assert.equal(d.status, 200);
    assert.equal(d.json.result.resultType, 'complete');
    assert.ok(d.json.result.supportedVersions.includes('2026-07-28'));
    assert.equal(d.json.result._meta['io.modelcontextprotocol/serverInfo'].name, 'propertyguru-oracle');
    assert.equal(typeof d.json.result.ttlMs, 'number');
    assert.ok(['public', 'private'].includes(d.json.result.cacheScope));

    const l = await post(s.base, rpc(1, 'tools/list', meta), modernHeaders('tools/list'));
    assert.equal(l.json.result.resultType, 'complete');
    assert.ok(l.json.result.ttlMs >= 0);
    assert.equal(l.json.result.cacheScope, 'public');
    const c = await post(s.base, rpc(2, 'tools/call', { name: 'search', arguments: { query: 'cooling measures stamp duty' }, ...meta }), modernHeaders('tools/call', 'search'));
    assert.equal(c.status, 200);
    assert.equal(c.json.result.resultType, 'complete');
    assert.ok(c.json.result.structuredContent.results.length >= 1);

    // every header must agree with the body
    const missingMethod = await post(s.base, rpc(3, 'tools/list', meta), { ...modernHeaders('tools/list'), 'mcp-method': '' });
    assert.equal(missingMethod.status, 400);
    assert.equal(missingMethod.json.error.code, -32020);
    const wrongMethod = await post(s.base, rpc(3, 'tools/list', meta), modernHeaders('ping'));
    assert.equal(wrongMethod.status, 400);
    assert.equal(wrongMethod.json.error.code, -32020);
    const wrongName = await post(s.base, rpc(4, 'tools/call', { name: 'search', arguments: { query: 'x' }, ...meta }), modernHeaders('tools/call', 'fetch'));
    assert.equal(wrongName.status, 400);
    assert.equal(wrongName.json.error.code, -32020);
    const noName = await post(s.base, rpc(4, 'tools/call', { name: 'search', arguments: { query: 'x' }, ...meta }), modernHeaders('tools/call'));
    assert.equal(noName.status, 400);
    const b64 = `=?base64?${Buffer.from('search').toString('base64')}?=`;
    const encodedName = await post(s.base, rpc(5, 'tools/call', { name: 'search', arguments: { query: 'loan' }, ...meta }), modernHeaders('tools/call', b64));
    assert.equal(encodedName.status, 200);
    const noMeta = await post(s.base, rpc(6, 'tools/list', {}), modernHeaders('tools/list'));
    assert.equal(noMeta.status, 400);
    assert.equal(noMeta.json.error.code, -32020);
    const wrongMeta = await post(s.base, rpc(6, 'tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2025-11-25' } }), modernHeaders('tools/list'));
    assert.equal(wrongMeta.status, 400);

    const unsupported = await post(s.base, rpc(7, 'tools/list', meta), { ...modernHeaders('tools/list'), 'mcp-protocol-version': '2099-01-01' });
    assert.equal(unsupported.status, 400);
    assert.equal(unsupported.json.error.code, -32022);
    assert.ok(unsupported.json.error.data.supported.includes('2026-07-28'));
    const notFound = await post(s.base, rpc(8, 'resources/subscribe', meta), modernHeaders('resources/subscribe'));
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json.error.code, -32601);
    const initInModern = await post(s.base, rpc(9, 'initialize', { protocolVersion: '2026-07-28', ...meta }), modernHeaders('initialize'));
    assert.equal(initInModern.status, 404, 'initialize does not exist in the 2026 revision');
    const batch = await post(s.base, [rpc(1, 'tools/list', meta)], modernHeaders('tools/list'));
    assert.equal(batch.status, 400);
    const note = await post(s.base, { jsonrpc: '2.0', method: 'notifications/initialized' }, modernHeaders('notifications/initialized'));
    assert.equal(note.status, 202);
    const priv = await post(s.base, rpc(10, 'tools/list', meta), { ...modernHeaders('tools/list'), authorization: `Bearer ${TOKEN}` });
    assert.equal(priv.json.result.cacheScope, 'private');
    assert.ok(priv.json.result.tools.some((t) => t.name === 'list_knowledge_sources'));
  } finally { await s.stop(); }
});

test('MCP endpoint transport rules: POST only, JSON only, origin checked', { skip: skipSite }, async () => {
  const s = await startOracle({ dist: REAL_DIST });
  try {
    for (const method of ['GET', 'DELETE']) {
      const r = await fetch(`${s.base}/mcp`, { method });
      assert.equal(r.status, 405);
      assert.equal(r.headers.get('allow'), 'POST');
    }
    const text = await fetch(`${s.base}/mcp`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
    assert.equal(text.status, 415);
    const bad = await fetch(`${s.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, -32700);
    const evil = await fetch(`${s.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify(rpc(1, 'tools/list')) });
    assert.equal(evil.status, 403);
    const same = await fetch(`${s.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', origin: new URL(s.base).origin }, body: JSON.stringify(rpc(1, 'tools/list')) });
    assert.equal(same.status, 200);
  } finally { await s.stop(); }
});

test('MCP: anonymous calls leave no audit entries and are rate limited, signed-in calls are audited, third-party text tools are marked open-world', { skip: skipSite }, async () => {
  const events = [];
  const logger = { info() {}, warn() {}, error() {}, audit: (event, data) => events.push({ event, ...data }), tail: () => [] };
  const s = await startOracle({ dist: REAL_DIST, logger, env: { ORACLE_ADMIN_TOKEN: TOKEN, ORACLE_MCP_RPM: '10' } });
  try {
    const call = (id, name, args) => post(s.base, rpc(id, 'tools/call', { name, arguments: args }));
    for (let i = 0; i < 3; i++) assert.equal((await call(i, 'list_categories', {})).status, 200);
    assert.equal((await call(50, 'delete_everything', {})).json.error.code, -32602);
    assert.deepEqual(events.filter((e) => e.event === 'mcp.tool'), [], 'public and unknown calls are not written to the audit trail');
    for (let i = 0; i < 6; i++) assert.equal((await post(s.base, rpc(100 + i, 'tools/list'))).status, 200);
    const blocked = await post(s.base, rpc(200, 'tools/list'));
    assert.equal(blocked.status, 429, 'the eleventh anonymous request in a minute is refused');
    assert.equal(blocked.json.error.code, 'rate_limited');

    const bearer = { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${TOKEN}` };
    const signed = await post(s.base, rpc(300, 'tools/call', { name: 'list_categories', arguments: {} }), bearer);
    assert.equal(signed.status, 200, 'a signed-in caller has a separate allowance');
    assert.deepEqual(events.filter((e) => e.event === 'mcp.tool').map((e) => [e.tool, e.role]), [['list_categories', 'admin']]);
    const tools = (await post(s.base, rpc(301, 'tools/list'), bearer)).json.result.tools;
    const open = Object.fromEntries(tools.map((t) => [t.name, t.annotations.openWorldHint]));
    assert.deepEqual(open, { search: false, fetch: false, list_categories: false, radar_latest: true, search_knowledge: true, list_knowledge_sources: true });
  } finally { await s.stop(); }
});

test('MCP: shared sources are listed and searched without secrets from their addresses', { skip: skipSite }, async () => {
  const s = await startOracle({ dist: REAL_DIST, env: { ORACLE_ADMIN_TOKEN: TOKEN } });
  try {
    const admin = client(s.base, { token: TOKEN });
    const added = await admin('POST', '/api/knowledge/sources', { kind: 'text', title: 'Lending notes', text: 'Quarterly lending notes with enough readable words to be indexed.', url: 'https://example.org/notes?token=TOPSECRET&page=2' });
    assert.equal(added.status, 200, added.text);
    const bearer = { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${TOKEN}` };
    const list = await post(s.base, rpc(1, 'tools/call', { name: 'list_knowledge_sources', arguments: {} }), bearer);
    const found = await post(s.base, rpc(2, 'tools/call', { name: 'search_knowledge', arguments: { query: 'quarterly lending notes' } }), bearer);
    for (const r of [list, found]) {
      const body = JSON.stringify(r.json);
      assert.ok(body.includes('Lending notes'), body);
      assert.ok(!body.includes('TOPSECRET'), 'secrets in addresses never reach an AI tool');
      assert.ok(body.includes('https://example.org/notes'), 'the site and path are still shown');
      assert.ok(!body.includes('page=2') && !body.includes('token='), 'the query string never reaches an AI tool');
    }
  } finally { await s.stop(); }
});

test('radar: what a member\'s own page source collected stays with members, in the feed and in MCP', { skip: skipSite }, async () => {
  const pages = await startPages();
  const s = await startOracle({ dist: REAL_DIST, env: { ORACLE_ADMIN_TOKEN: TOKEN, ORACLE_ALLOW_PRIVATE: '1' } });
  try {
    const page = (v) => `<html><head><title>Private release notes</title></head><body><main><h1>Release notes</h1>${Array.from({ length: 8 }, (_, i) => `<p>Line ${i} of the private roadmap notes, version ${v}, for the design team.</p>`).join('')}</main></body></html>`;
    pages.set('/private/changelog', { body: page(1) });
    const admin = client(s.base, { token: TOKEN });
    const made = await admin('POST', '/api/radar/sources', { kind: 'page', name: 'Private page', url: `${pages.url('/private/changelog')}?sig=SUPERSECRET123&id=7` });
    assert.equal(made.status, 200, made.text);
    const id = made.json.source.id;
    assert.equal((await admin('POST', '/api/radar/refresh', { sourceId: id, force: true })).status, 200); // the first look is only remembered
    pages.set('/private/changelog', { body: page(2) });
    const run = await admin('POST', '/api/radar/refresh', { sourceId: id, force: true });
    assert.equal(run.json.added, 1, JSON.stringify(run.json));

    const own = (await admin('GET', `/api/radar/items?source=${id}`)).json.items;
    assert.equal(own.length, 1, 'a member sees what their own source found');
    assert.match(own[0].url, /SUPERSECRET123/);

    const anon = client(s.base);
    for (const p of ['/api/radar/items', `/api/radar/items?source=${id}`, '/api/radar/items?q=roadmap&limit=200', '/api/radar/sources']) {
      const r = await anon('GET', p);
      assert.equal(r.status, 200, p);
      assert.ok(!/SUPERSECRET123|roadmap|Private page|Private release/i.test(r.text), `${p}: ${r.text.slice(0, 200)}`);
    }

    const readToken = (await admin('POST', '/api/admin/tokens', { name: 'reader', role: 'read' })).json.token;
    const latest = (headers) => post(s.base, rpc(1, 'tools/call', { name: 'radar_latest', arguments: { query: 'roadmap', limit: 30 } }), { 'content-type': 'application/json', accept: 'application/json', ...headers });
    const leaked = /SUPERSECRET123|roadmap|Private page/i;
    assert.ok(!leaked.test(JSON.stringify((await latest({})).json)), 'anonymous AI tools never see it');
    assert.ok(!leaked.test(JSON.stringify((await latest({ authorization: `Bearer ${readToken}` })).json)), 'nor do tools holding a read-only token');
    assert.match(JSON.stringify((await latest({ authorization: `Bearer ${TOKEN}` })).json), /Page changed: Private page/, 'a member\'s own tools do');
  } finally { await s.stop(); await pages.close(); }
});

test('search and page APIs, OpenAPI description and llms.txt use the real address', { skip: skipSite }, async () => {
  const s = await startOracle({ dist: REAL_DIST });
  try {
    const api = client(s.base);
    const sr = await api('GET', '/api/search?q=' + encodeURIComponent('first time buyer HDB loan') + '&limit=5');
    assert.equal(sr.status, 200);
    assert.ok(sr.json.results.length >= 1 && sr.json.results.length <= 5);
    assert.ok(sr.json.results.every((r) => r.url.startsWith(s.base + '/')));
    assert.equal((await api('GET', '/api/search')).status, 400);
    const pg = await api('GET', '/api/page?path=' + encodeURIComponent(sr.json.results[0].path.split('#')[0]));
    assert.equal(pg.status, 200);
    assert.ok(pg.json.text.length > 100);
    assert.equal((await api('GET', '/api/page?path=nope/missing.html')).status, 404);
    const cat = await api('GET', '/api/categories');
    assert.ok(cat.json.categories.some((c) => c.id === 'lending'));
    const oa = await api('GET', '/openapi.json');
    assert.equal(oa.json.openapi, '3.1.0');
    assert.equal(oa.json.servers[0].url, s.base);
    assert.ok(oa.json.paths['/api/search'] && oa.json.paths['/api/page']);
    const llms = await api('GET', '/llms.txt');
    assert.match(llms.text, new RegExp(`${s.base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/mcp`));
    assert.match(llms.headers.get('content-type'), /text\/plain/);
  } finally { await s.stop(); }
});

test('server-made PDF from a report (needs Chrome, Edge or Chromium)', { skip: !findBrowser('') ? 'no headless browser installed' : !fs.existsSync(path.join(ROOT, 'src/assets/js/ai/pgx-report.js')) ? 'report builder not present' : false }, async () => {
  const s = await startOracle();
  try {
    const api = client(s.base);
    const report = { title: 'Test report ภาษาไทย', markdown: '## Summary\n\nA short report with a [link](https://example.org) and a list:\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |', sources: [{ n: 1, title: 'Source one', url: 'https://example.org/one' }], meta: { model: 'm', provider: 'p', mode: 'chat', asOf: '2 December 2026' } };
    const res = await fetch(`${s.base}/api/report/pdf`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1' }, body: JSON.stringify({ report }) });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.ok(bytes.length > 1500);
    assert.equal((await api('POST', '/api/report/pdf', { report: { title: 'x' } })).status, 400);
  } finally { await s.stop(); }
});
