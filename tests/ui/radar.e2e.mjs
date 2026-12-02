#!/usr/bin/env node
import { uiDist } from '../helpers/ui-dist.mjs';
// End-to-end test for the Radar screens: feed, watchlist and briefs.
//   node tests/ui/radar.e2e.mjs
// Runs the sandbox in static mode (the snapshot baked into the site) and in an intercepted server mode (fake api/radar/* answers),
// drives Microsoft Edge with Playwright, and exits non-zero on failure. When the Oracle server modules start, it also checks the
// screens against the real radar engine. Screenshots go to the OS temp dir (set PGX_E2E_TMP to choose another folder).
// Modules another agent may still be writing are stubbed only when their file is missing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../..');
const JS = path.join(ROOT, 'src/assets/js/ai');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const AXE = path.join(ROOT, 'node_modules/axe-core/axe.min.js');
const TMP = process.env.PGX_E2E_TMP || os.tmpdir();
const SHOTS = path.join(TMP, 'pgx-radar-e2e');
fs.mkdirSync(SHOTS, { recursive: true });

// ---------- tiny runner ----------
let passed = 0;
const failures = [];
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); passed++; console.log(`  ok    ${name} (${Date.now() - t} ms)`); } catch (e) {
    failures.push(name);
    console.log(`  FAIL  ${name}\n        ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n        ')}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'not equal'}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); }
const same = (a, b, msg) => eq([...a].sort(), [...b].sort(), msg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- servers ----------
async function startStatic() {
  const { createStatic } = await import(pathToFileURL(path.join(ROOT, 'server/lib/static.mjs')).href);
  const serve = createStatic({ distDir: uiDist() });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!(await serve(req, res, u.pathname, u.search))) { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.close(r); server.closeAllConnections && server.closeAllConnections(); }) };
}

// A small OpenAI-style streaming server. It writes a brief that follows the headings listed in the system prompt.
async function startFakeAi() {
  const requests = [];
  let scenario = 'normal';
  const server = http.createServer((req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', '*');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      if (/\/v1\/models$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'mock-model' }] })); }
      if (!/\/v1\/chat\/completions$/.test(req.url)) { res.writeHead(404); return res.end('{}'); }
      let body = {};
      try { body = JSON.parse(raw); } catch (e) { /* keep empty */ }
      requests.push({ headers: req.headers, body });
      if (req.headers.authorization !== 'Bearer test-key') { res.writeHead(401, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'Incorrect API key provided.', type: 'invalid_request_error', code: 'invalid_api_key' } })); }
      const system = (body.messages.find((m) => m.role === 'system') || {}).content || '';
      const user = (body.messages.filter((m) => m.role === 'user').pop() || {}).content || '';
      const heads = [...system.matchAll(/^\d+\. ## (.+)$/gm)].map((m) => m[1]);
      const nSrc = (user.match(/^\[\d+\] \(/gm) || []).length;
      let text = heads.map((h, i) => `## ${h}\n\n` + (h === 'Open questions' ? '- Which item needs checking first?\n' : `A note about ${h.toLowerCase()} ${nSrc ? `[${(i % nSrc) + 1}]` : ''}${i === 1 ? ' [99]' : ''}. ภาษาไทย tiếng Việt.\n`)).join('\n') + '\n## Sources\n\n[1] https://example.com/should-not-appear\n';
      if (scenario === 'slow') text = text.repeat(6);
      if (scenario === 'nocite') text = text.replace(/ ?\[\d+\]/g, '');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const step = scenario === 'slow' ? 10 : 24;
      const delay = scenario === 'slow' ? 40 : 4;
      let i = 0;
      const timer = setInterval(() => {
        if (res.destroyed || res.writableEnded) return clearInterval(timer);
        if (i >= text.length) { clearInterval(timer); res.write('data: [DONE]\n\n'); return res.end(); }
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + step) } }] })}\n\n`);
        i += step;
      }, delay);
      res.on('close', () => clearInterval(timer));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/openai`, requests, setScenario: (s) => { scenario = s; }, close: () => new Promise((r) => { server.close(r); server.closeAllConnections && server.closeAllConnections(); }) };
}

// ---------- fixtures: one set of radar data served as a snapshot (static mode) or by a fake server (server mode) ----------
const HOUR = 3600000;
function radarData(n = 0) {
  const now = Date.now();
  const iso = (ms) => new Date(now - ms).toISOString();
  const LONG = 'The regulator published a longer note that explains what changes, who it affects and when it starts, so this summary is clearly more than a bare headline.';
  const it = (id, title, srcId, srcName, kind, group, summary, ago, tags, country, extra = {}) => ({ id, title, url: `https://news.example.com/${id}`, source: { id: srcId, name: srcName }, kind, group, summary, publishedAt: iso(ago), fetchedAt: iso(ago), tags, country, ...extra });
  const items = [
    it('i1', 'MAS tightens loan-to-value limits for second homes', 'mas', 'MAS media releases', 'page', 'markets', LONG, 2 * HOUR, ['regulation'], 'SG'),
    it('i2', '99.co launches a mortgage calculator', 'gn-99', 'Google News: 99.co', 'gnews', 'competitors', LONG, 5 * HOUR, ['competitor'], 'SG'),
    it('i10', 'Indonesia updates KPR down payment rules', 'bi', 'Bank Indonesia', 'rss', 'markets', LONG, 6 * HOUR, ['regulation'], 'ID'),
    it('i8', 'Item with an unsafe link', 'dsys', 'Design systems weekly', 'rss', 'design', '<b>Bold</b> &amp; plain summary', 20 * HOUR, [], '', { url: 'urn:fixture:unsupported' }),
    it('i3', 'Bank Negara reportedly weighs a new housing loan cap', 'bnm', 'Bank Negara Malaysia', 'rss', 'markets', LONG, 26 * HOUR, ['regulation', 'market'], 'MY'),
    it('i4', 'Bank Negara updates guidance', 'bnm', 'Bank Negara Malaysia', 'rss', 'markets', 'Short.', 27 * HOUR, ['regulation'], 'MY'),
    it('i5', 'PropertyGuru adds dark mode to its Singapore app', 'app-pg', 'PropertyGuru Singapore (App Store)', 'itunes', 'competitors', LONG, 72 * HOUR, ['design', 'competitor'], 'SG'),
    it('i6', 'Thailand condo market slows in the third quarter', 'th-news', 'Thai property news', 'rss', 'markets', LONG, 10 * 24 * HOUR, ['market'], 'TH'),
    it('i7', 'Design systems roundup for November', 'dsys', 'Design systems weekly', 'rss', 'design', LONG, 40 * 24 * HOUR, ['design'], ''),
    it('i9', 'Vietnam mortgage rates fall for a second month', 'vn-news', 'Vietnam property news', 'rss', 'markets', LONG, 50 * 24 * HOUR, ['market'], 'VN'),
  ];
  for (let k = 0; k < n; k++) items.push(it(`b${k}`, `Bulk item ${k}`, 'bulk', 'Bulk source', 'rss', 'markets', LONG, (k + 1) * 1000 * 60 * 20, ['market'], 'SG'));
  items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const groups = [
    { id: 'competitors', label: 'Competitors and rivals', description: 'Other property platforms and lenders.' },
    { id: 'markets', label: 'Property markets and rules', description: 'Regulators and market news.' },
    { id: 'design', label: 'Design and UX', description: '' },
    { id: 'mine', label: 'My sources', description: 'Sources added on this Oracle.' },
  ];
  const sources = [
    { id: 'mas', name: 'MAS media releases', kind: 'page', url: 'https://www.mas.gov.sg/news', group: 'markets', tags: ['regulation'], country: 'SG', enabled: true, intervalMin: 360, preset: true, status: 'ok', lastFetchedAt: iso(2 * HOUR), itemCount: 1, why: 'Announces loan limits and rules.' },
    { id: 'gn-99', name: 'Google News: 99.co', kind: 'gnews', query: '"99.co" OR SRX', url: 'https://news.google.com/rss/search?q=99.co', group: 'competitors', tags: ['competitor'], country: 'SG', enabled: true, intervalMin: 720, preset: true, status: 'ok', lastFetchedAt: iso(5 * HOUR), itemCount: 1 },
    { id: 'bnm', name: 'Bank Negara Malaysia', kind: 'rss', url: 'https://www.bnm.gov.my/rss', group: 'markets', tags: ['regulation', 'market'], country: 'MY', enabled: true, intervalMin: 720, preset: true, status: 'error', error: 'The site did not answer in time. The radar will try again later.', lastFetchedAt: iso(30 * HOUR), itemCount: 2 },
    { id: 'app-pg', name: 'PropertyGuru Singapore (App Store)', kind: 'itunes', appId: '482524585', country: 'SG', group: 'competitors', tags: ['competitor', 'design'], enabled: false, intervalMin: 1440, preset: true, status: 'disabled', error: 'Switched off by a member.', lastFetchedAt: null, itemCount: 1 },
    { id: 'custom-abc', name: 'My mortgage feed', kind: 'rss', url: 'https://example.com/feed.xml', group: 'mine', tags: ['market'], enabled: true, intervalMin: 1440, preset: false, status: 'pending', lastFetchedAt: null, itemCount: 0 },
  ];
  return { generatedAt: iso(30 * HOUR), items, sources, groups };
}

// Answers api/radar/* like the server does (shapes from server/routes.mjs and server/lib/radar.mjs).
function fakeRadar(data, opts = {}) {
  const st = { items: data.items.slice(), sources: data.sources.map((s) => ({ ...s })), groups: data.groups, calls: [], lastRefreshAt: new Date(Date.now() - 3 * HOUR).toISOString(), refreshing: 0, itemsFail: Boolean(opts.itemsFail) };
  const status = () => ({ lastRefreshAt: st.lastRefreshAt, items: st.items.length, sources: st.sources.length, failed: st.sources.filter((s) => s.status === 'error').length, refreshing: st.refreshing > 0 });
  const json = (route, body, code = 200) => route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) });
  async function handler(route) {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^.*\/api\/radar/, '');
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    st.calls.push({ method: req.method(), path: p, query: url.search, body, headers: req.headers() });
    if (req.method() === 'GET' && p === '/status') return json(route, status());
    if (req.method() === 'GET' && p === '/items') {
      if (st.itemsFail) return json(route, { error: { code: 'internal', message: 'The radar store could not be read.' } }, 500);
      const limit = Number(url.searchParams.get('limit')) || 50;
      const out = { items: st.items.slice(0, limit), status: status() };
      if (st.refreshing > 0) st.refreshing--;
      return json(route, out);
    }
    if (req.method() === 'GET' && p === '/sources') return json(route, { sources: st.sources, groups: st.groups, status: status() });
    if (req.method() === 'PATCH' && /^\/sources\/[^/]+$/.test(p)) {
      const s = st.sources.find((x) => x.id === decodeURIComponent(p.split('/')[2]));
      if (opts.patchFail) return json(route, { error: { code: 'internal', message: 'The change did not save because the server is busy.' } }, 500);
      if (!s) return json(route, { error: { code: 'not_found', message: 'That source was not found.' } }, 404);
      if (typeof body.enabled === 'boolean') { s.enabled = body.enabled; s.status = body.enabled ? (s.lastFetchedAt ? 'ok' : 'pending') : 'disabled'; }
      if (body.intervalMin) s.intervalMin = body.intervalMin;
      return json(route, { source: s });
    }
    if (req.method() === 'POST' && p === '/sources') {
      if (/duplicate/i.test(body.name || '')) return json(route, { error: { code: 'duplicate_source', message: 'That address is already on the radar as "My mortgage feed".' } }, 409);
      const s = { id: `custom-${st.sources.length + 1}`, name: body.name || body.url || body.query || `App ${body.appId}`, kind: body.kind, url: body.url || 'https://example.com/x', query: body.query, appId: body.appId, country: body.country, group: body.group || 'mine', tags: body.tags || [], enabled: true, intervalMin: body.intervalMin || 1440, preset: false, status: 'pending', lastFetchedAt: null, itemCount: 0 };
      st.sources.push(s);
      return json(route, { source: s });
    }
    if (req.method() === 'DELETE' && /^\/sources\/[^/]+$/.test(p)) {
      st.sources = st.sources.filter((x) => x.id !== decodeURIComponent(p.split('/')[2]));
      return json(route, { removed: true });
    }
    if (req.method() === 'POST' && p === '/refresh') {
      if (opts.refreshFail) return json(route, { error: { code: 'busy', message: 'A refresh is already running. Try again in a minute.' } }, 429);
      st.lastRefreshAt = new Date().toISOString();
      st.refreshing = opts.slowRefresh ? 1 : 0;
      const id = `new${st.items.length}`;
      st.items.unshift({ id, title: 'Fresh item from the refresh', url: `https://news.example.com/${id}`, source: { id: 'mas', name: 'MAS media releases' }, kind: 'page', group: 'markets', summary: 'This item arrived while the test pressed Refresh now, and it is long enough to be a proper summary.', publishedAt: st.lastRefreshAt, fetchedAt: st.lastRefreshAt, tags: ['regulation'], country: 'SG' });
      return json(route, { started: true });
    }
    return json(route, { error: { code: 'not_found', message: 'Not found.' } }, 404);
  }
  return { st, install: (ctx) => ctx.route('**/api/radar/**', handler) };
}

// ---------- stand-ins for modules another agent has not delivered yet (used only when the real file is missing) ----------
const STUBS = {
  sse: 'window.PGX=window.PGX||{};PGX.sse={};',
  text: 'window.PGX=window.PGX||{};PGX.text={};',
  office: 'window.PGX=window.PGX||{};PGX.office={};',
  feed: 'window.PGX=window.PGX||{};PGX.feed={};',
  chunk: 'window.PGX=window.PGX||{};PGX.chunk={tokenize:function(){return []},split:function(t){return [{ord:0,text:t}]},createIndex:function(){return {search:function(){return []},add:function(){},removeSource:function(){},size:0}}};',
  extract: 'window.PGX=window.PGX||{};PGX.extract={fromBytes:function(b){return Promise.resolve({kind:"txt",title:"",text:new TextDecoder().decode(b),meta:{}})},toChunks:function(id,ex){return [{id:id+":0",sourceId:id,ord:0,text:ex.text}]},hash:function(t){return Promise.resolve("h"+t.length)}};',
};
const MISSING = Object.keys(STUBS).filter((n) => !fs.existsSync(path.join(JS, `pgx-${n}.js`)));

const INIT = `
window.__errors = [];
window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + ((e.reason && e.reason.message) || e.reason)));
window.addEventListener('error', (e) => window.__errors.push('error: ' + e.message));
document.addEventListener('securitypolicyviolation', (e) => window.__errors.push('csp: ' + e.violatedDirective + ' blocked ' + e.blockedURI));
window.__asked = [];
document.addEventListener('DOMContentLoaded', () => {
  if (window.PGXLauncher) window.PGXLauncher.ask = (q) => window.__asked.push(q);
  // The real layout supplies the page's h1; the sandbox only has the sidebar column and main.
  const T = { radar: 'Radar', 'radar-sources': 'Radar watchlist', 'radar-briefs': 'Radar briefs' };
  const main = document.getElementById('main');
  if (main && !document.querySelector('h1')) { const h1 = document.createElement('h1'); h1.textContent = T[new URLSearchParams(location.search).get('page')] || 'Radar'; main.prepend(h1); }
});
`;

// opts: viewport, snapshot (data served as assets/radar-snapshot.json), server { role, radar:true|false, fake } (api/config and api/radar/* answered by the test)
async function newPage(browser, base, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 800 }, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.addInitScript(INIT);
  for (const name of MISSING) await ctx.route(`**/assets/js/ai/pgx-${name}.js`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: STUBS[name] }));
  if (opts.snapshot !== undefined) {
    if (opts.snapshot === null) await ctx.route('**/assets/radar-snapshot.json', (route) => route.fulfill({ status: 500, body: 'boom' }));
    else await ctx.route('**/assets/radar-snapshot.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.snapshot) }));
  }
  if (opts.server) {
    await ctx.addInitScript('window.PG_FORCE_API = true;'); // the sandbox is served as plain static files; this makes pgx-core still probe the faked api/config
    const cfg = {
      app: 'propertyguru-oracle', version: '1.0.0', mode: 'server', basePath: '',
      auth: { role: opts.server.role || 'admin', via: 'local', user: null, methods: { oidc: { enabled: false }, adminToken: false, proxy: false, local: true }, localAdmin: true, canSignIn: true },
      features: { serverAI: false, sharedKnowledge: true, publicKnowledge: false, radar: opts.server.radar !== false, mcp: true, pdf: false, scheduler: !!opts.server.minutes, radarAutoRefreshMin: opts.server.minutes || null, allowPrivateFetch: false },
      limits: { uploadBytes: 1e7, relayPerMinute: 60 }, endpoints: {},
    };
    await ctx.route('**/api/config', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cfg) }));
    if (opts.server.fake) await opts.server.fake.install(ctx);
  }
  const page = await ctx.newPage();
  page.__logs = [];
  page.on('pageerror', (e) => page.__logs.push('pageerror: ' + e.message));
  page.on('dialog', (d) => d.accept().catch(() => {}));
  return page;
}
async function openSandbox(page, base, name) {
  await page.goto(`${base}/sandbox.html?page=${name}`);
  await page.waitForFunction(() => { const a = document.getElementById('pgx-app'); return a && !a.hasAttribute('aria-busy') && a.querySelector('.pgx-radar') && !a.querySelector('[aria-busy=true]'); }, null, { timeout: 15000 });
}
async function connectAi(page, aiUrl, o = {}) {
  await page.evaluate(async ({ aiUrl, key, model }) => {
    await PGX.ai.save({ type: 'openai', label: 'Mock OpenAI', baseUrl: aiUrl, model }, { key, mode: 'session' });
    document.dispatchEvent(new CustomEvent('pgx:status'));
  }, { aiUrl, key: o.key || 'test-key', model: o.model === undefined ? 'mock-model' : o.model });
}
// Let the site's 150 ms colour transitions finish so screenshots and contrast checks see the settled colours.
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
async function axeCheck(page, label) {
  await settle(page);
  await page.addScriptTag({ path: AXE });
  // The sandbox's own header link loses its text on phones (the real site header differs), and pgx-core's download helper leaves a
  // text-less <a download> in the page for 4 seconds; both are outside this deliverable. Everything else is checked.
  const res = await page.evaluate(() => axe.run({ exclude: [['.site-header .brand'], ['a[download]']] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  if (res.violations.length) throw new Error(`axe (${label}): ` + res.violations.map((v) => `${v.id} x${v.nodes.length} [${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}] ${v.help}`).join('; '));
}
async function shot(page, name) { await settle(page); await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false }); }
async function noErrors(page, label) {
  const errs = await page.evaluate(() => window.__errors.slice());
  assert(!errs.length && !page.__logs.length, `${label}: page errors: ${JSON.stringify(errs.concat(page.__logs))}`);
}

// ---------- the feed, in both modes ----------
const D0 = radarData();
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const titleOf = (t) => t.replace(/\s*\(opens in a new tab\)\s*$/, '').trim();
const idsOf = (page) => page.locator('.pgx-radar-item').evaluateAll((els) => els.map((e) => e.dataset.id));
const waitIds = (page, expected) => page.waitForFunction((want) => [...document.querySelectorAll('.pgx-radar-item')].map((e) => e.dataset.id).sort().join() === want, [...expected].sort().join(), { timeout: 10000 });
const ids = (list) => list.map((i) => i.id);
const withinMs = (ms) => (i) => Date.now() - Date.parse(i.publishedAt) <= ms;
const openStatic = (browser, base, data = radarData(), extra = {}) => async () => {
  const page = await newPage(browser, base, { snapshot: data, ...extra });
  await openSandbox(page, base, 'radar');
  return page;
};
const openLive = (browser, base, data = radarData(), o = {}) => async () => {
  const fake = fakeRadar(data, o);
  const page = await newPage(browser, base, { server: { role: o.role || 'admin', radar: true, fake }, ...(o.page || {}) });
  page.__fake = fake;
  await openSandbox(page, base, 'radar');
  return page;
};
async function reloadFeed(page) {
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.pgx-radar-item') || document.querySelector('.pgx-empty') || document.querySelector('.callout--red'));
}
const chipOf = (page, name) => page.locator('.pgx-radar-chips .filter-chip', { hasText: new RegExp(`^${name}\\b`) });

async function feedSuite(label, open, live) {
  console.log(`\nFeed, ${label}`);
  const page = await open();
  const N = D0.items.length;

  await step('says plainly where the data comes from and never pretends a snapshot is live', async () => {
    const card = await page.locator('.pgx-radar-status').innerText();
    if (live) {
      assert(/Live from the server/i.test(card) && /Last refresh 3 h ago/.test(card), 'live badge and refresh time: ' + card);
      assert(/10 items from 5 sources, and 1 source failed/.test(card), 'counts: ' + card);
      assert(await page.getByRole('button', { name: 'Refresh now' }).isVisible(), 'Refresh now for a member');
      assert(!/Snapshot from the last build/i.test(card), 'no snapshot badge in live mode');
    } else {
      assert(/Snapshot from the last build/i.test(card) && /Collected 1 d ago/.test(card) && /does not update by itself/.test(card), 'snapshot badge and date: ' + card);
      assert(!/Live from the server/i.test(await page.locator('#pgx-app').innerText()), 'the word live never describes a snapshot');
      assert(!(await page.getByRole('button', { name: 'Refresh now' }).count()), 'no refresh button for a snapshot');
      const how = page.locator('.pgx-radar-how');
      await how.locator('summary').click();
      const t = await how.innerText();
      assert(t.includes('npm run radar:refresh') && t.includes('npm run build') && t.includes('node server/index.mjs'), 'how to refresh: ' + t);
      await how.locator('summary').click();
    }
    assert(/Leads, not facts/i.test(await page.locator('.callout--grey').innerText()), 'leads-not-facts note');
  });

  await step('every item has title, source, summary and four actions; newest first; grouped by day with real headings', async () => {
    eq((await page.locator('.pgx-radar-item__title').allInnerTexts()).map(titleOf), D0.items.map((i) => i.title), 'titles newest first');
    const cards = page.locator('.pgx-radar-item');
    eq(await cards.count(), N, 'one card per item');
    const bad = await cards.evaluateAll((els) => els.map((c) => {
      const r = { id: c.dataset.id, src: c.querySelector('.pgx-radar-srcname')?.textContent, sum: c.querySelector('.pgx-radar-sum')?.textContent.trim(), time: Boolean(c.querySelector('time')), btns: [...c.querySelectorAll('.pgx-radar-item__actions > *')].map((b) => b.textContent.replace(/:.*$/, '').trim().replace(/\s*\(opens.*$/, '')) };
      const a = c.querySelector('.pgx-radar-item__title a');
      r.link = a ? [a.target, a.rel] : null;
      return r;
    }));
    for (const b of bad) {
      const it = D0.items.find((i) => i.id === b.id);
      eq(b.src, it.source.name, `${b.id} source name`);
      assert(b.sum && b.sum.length > 3 && b.time, `${b.id} has a summary and a time`);
      if (b.id === 'i8') { eq(b.link, null, 'unsafe item has no link'); eq(b.btns, ['Ask AI about this', 'Save to knowledge', 'Add to a brief'], 'i8 actions'); } else {
        eq(b.link, ['_blank', 'noopener noreferrer'], `${b.id} link opens safely`);
        eq(b.btns, ['Open source', 'Ask AI about this', 'Save to knowledge', 'Add to a brief'], `${b.id} actions`);
      }
    }
    const days = await page.locator('.pgx-radar-day h3').allInnerTexts();
    const expectDay = (t) => { const a = new Date(t); a.setHours(0, 0, 0, 0); const b = new Date(); b.setHours(0, 0, 0, 0); const d = Math.round((b - a) / 86400000); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : null; };
    const keys = [...new Set(D0.items.map((i) => new Date(Date.parse(i.publishedAt)).toDateString()))];
    eq(days.length, keys.length, 'one heading per day');
    eq(days[0], expectDay(Date.parse(D0.items[0].publishedAt)) || days[0], 'first day heading');
    assert(days.some((d) => DAYS.some((w) => d.startsWith(w))), 'older days use weekday and date: ' + days);
    eq(await page.locator('h2#pgx-radar-list-h').count(), 1, 'h2 for the list');
    eq(await page.locator('.pgx-radar-item h4').count(), N, 'h4 per item');
    await shot(page, `radar-feed-${live ? 'live' : 'snapshot'}`);
  });

  await step('items that are only leads say so, with the reason', async () => {
    const lead = async (id) => (await page.locator(`.pgx-radar-item[data-id="${id}"] .pgx-radar-lead`).allInnerTexts())[0] || '';
    assert(/Lead to verify/i.test(await lead('i1')) && /watched page changed/.test(await lead('i1')), 'page watcher: ' + (await lead('i1')));
    assert(/news search/.test(await lead('i2')), 'news search: ' + (await lead('i2')));
    assert(/reported, not confirmed/.test(await lead('i3')), 'hedged headline: ' + (await lead('i3')));
    assert(/Headline only/.test(await lead('i4')), 'short summary: ' + (await lead('i4')));
    eq(await lead('i5'), '', 'a proper summary from a plain source is not flagged');
    eq(await lead('i6'), '', 'another plain item is not flagged');
  });

  await step('feed text is plain and an unsupported link stays inactive', async () => {
    const card = page.locator('.pgx-radar-item[data-id="i8"]');
    const sum = await card.locator('.pgx-radar-sum').innerText();
    assert(sum.startsWith('Bold & ') && !/[<>]/.test(sum), 'markup stripped, entities decoded: ' + sum);
    eq(await card.locator('a[href^="urn:"], script, mark, img').count(), 0, 'no active link or embedded markup');
  });

  await step('filters: topic, market, group and date combine; counts and the result line follow; Clear filters resets', async () => {
    const shownIds = () => idsOf(page);
    const result = () => page.locator('.pgx-radar-count').innerText();
    await chipOf(page, 'Regulation').click();
    eq(await chipOf(page, 'Regulation').getAttribute('aria-pressed'), 'true', 'pressed state');
    same(await shownIds(), ids(D0.items.filter((i) => i.tags.includes('regulation'))), 'regulation items');
    assert(/Showing 4 of 4 items that match your filters\./.test(await result()), 'result line: ' + (await result()));
    await chipOf(page, 'Competitor').click();
    same(await shownIds(), ids(D0.items.filter((i) => i.tags.includes('regulation') || i.tags.includes('competitor'))), 'topics combine with OR');
    await page.locator('.pgx-radar-chips .filter-chip', { hasText: /^Singapore/ }).click();
    same(await shownIds(), ids(D0.items.filter((i) => (i.tags.includes('regulation') || i.tags.includes('competitor')) && i.country === 'SG')), 'plus market');
    await page.getByLabel('Source group').selectOption('competitors');
    same(await shownIds(), ['i2', 'i5'], 'plus group');
    await page.getByLabel('Date range').selectOption('24h');
    eq(await shownIds(), ['i2'], 'plus 24 hours');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    eq((await shownIds()).length, N, 'cleared');
    assert(!(await page.getByRole('button', { name: 'Clear filters' }).isVisible()), 'Clear filters hides when nothing is filtered');
    for (const [v, ms] of [['7d', 7 * 86400000], ['30d', 30 * 86400000]]) {
      await page.getByLabel('Date range').selectOption(v);
      same(await shownIds(), ids(D0.items.filter(withinMs(ms))), `range ${v}`);
    }
    await page.getByLabel('Date range').selectOption('all');
  });

  await step('search: every word must match; no match gives a clear empty state with a way out', async () => {
    await page.getByLabel('Search titles and summaries').fill('loan');
    await waitIds(page, ['i1', 'i3']);
    same(await idsOf(page), ['i1', 'i3'], 'title words');
    await page.getByLabel('Search titles and summaries').fill('bank negara');
    await waitIds(page, ['i3', 'i4']);
    same(await idsOf(page), ['i3', 'i4'], 'source name words');
    await page.getByLabel('Search titles and summaries').fill('zzzzzz');
    await page.locator('.pgx-empty', { hasText: 'No items match these filters' }).waitFor();
    await shot(page, 'radar-feed-no-match');
    await axeCheck(page, 'radar feed: no matches');
    await page.locator('.pgx-empty').getByRole('button', { name: 'Clear filters' }).click();
    await page.waitForFunction((n) => document.querySelectorAll('.pgx-radar-item').length === n, N);
    eq(await page.getByLabel('Search titles and summaries').inputValue(), '', 'search box cleared');
  });

  await step('filters are remembered after a reload (the search words are not)', async () => {
    await chipOf(page, 'Regulation').click();
    await page.locator('.pgx-radar-chips .filter-chip', { hasText: /^Malaysia/ }).click();
    await page.getByLabel('Date range').selectOption('30d');
    await page.getByLabel('Search titles and summaries').fill('housing');
    await reloadFeed(page);
    eq(await chipOf(page, 'Regulation').getAttribute('aria-pressed'), 'true', 'topic restored');
    eq(await page.locator('.pgx-radar-chips .filter-chip', { hasText: /^Malaysia/ }).getAttribute('aria-pressed'), 'true', 'market restored');
    eq(await page.getByLabel('Date range').inputValue(), '30d', 'range restored');
    eq(await page.getByLabel('Search titles and summaries').inputValue(), '', 'search not restored');
    await page.getByRole('button', { name: 'Clear filters' }).click();
  });

  await step('new since your last visit: marked, kept across a reload, cleared by Mark all as seen', async () => {
    const t = new Date(Date.now() - 24 * HOUR).toISOString();
    await page.evaluate((iso) => { sessionStorage.removeItem('pgx.radar.visit'); return PGX.store.put('radar', { k: 'lastSeen', v: iso }); }, t);
    await reloadFeed(page);
    const expected = D0.items.filter((i) => Date.now() - Date.parse(i.fetchedAt) < 24 * HOUR).map((i) => i.id);
    same(await page.locator('.pgx-radar-item.is-new').evaluateAll((els) => els.map((e) => e.dataset.id)), expected, 'items marked New');
    assert(/4 items arrived since your last visit/.test(await page.locator('.callout--blue').first().innerText()), 'banner: ' + (await page.locator('.callout--blue').first().innerText()));
    eq(await page.locator('.pgx-radar-item.is-new .pgx-radar-new').first().innerText(), 'New', 'badge words');
    await shot(page, 'radar-feed-new');
    await axeCheck(page, 'radar feed: new items banner');
    await reloadFeed(page);
    eq(await page.locator('.pgx-radar-item.is-new').count(), expected.length, 'markers survive a reload within the same visit');
    await page.getByRole('button', { name: 'Mark all as seen' }).click();
    await page.waitForFunction(() => !document.querySelector('.pgx-radar-item.is-new'));
    const seen = await page.evaluate(() => PGX.store.get('radar', 'lastSeen'));
    assert(Date.now() - Date.parse(seen.v) < 60000, 'lastSeen moved to now');
    await reloadFeed(page);
    eq(await page.locator('.pgx-radar-item.is-new').count(), 0, 'still cleared after a reload');
  });

  await step('Ask AI hands the model a clear question about the item', async () => {
    await page.locator('.pgx-radar-item[data-id="i1"]').getByRole('button', { name: /Ask AI about this/ }).click();
    const asked = await page.evaluate(() => window.__asked.slice());
    eq(asked, ['Explain this and why it matters for PropertyGuru: MAS tightens loan-to-value limits for second homes (MAS media releases, ' + D0.items[0].publishedAt.slice(0, 10) + ') https://news.example.com/i1'], 'question');
  });

  await step('Save to knowledge keeps only the title, summary and link; saved items cannot be added twice', async () => {
    const card = page.locator('.pgx-radar-item[data-id="i2"]');
    await card.getByRole('button', { name: /Save to knowledge/ }).click();
    await card.getByRole('button', { name: /Saved/ }).waitFor();
    assert(await card.getByRole('button', { name: /Saved/ }).isDisabled(), 'saved button is disabled');
    assert(/Saved to your knowledge in this browser/.test(await page.locator('.pgx-toast', { hasText: /Saved to your knowledge/ }).last().innerText()), 'toast');
    const src = (await page.evaluate(() => PGX.kb.listLocal())).filter((s) => s.url === 'https://news.example.com/i2');
    eq(src.length, 1, 'one source');
    eq([src[0].title, src[0].kind, src[0].status], ['99.co launches a mortgage calculator', 'clip', 'ok'], 'source basics');
    assert(src[0].tags.includes('radar') && src[0].tags.includes('competitor'), 'tags: ' + src[0].tags);
    const chunks = await page.evaluate((id) => PGX.kb.chunksOf(id), src[0].id);
    const text = chunks.map((c) => c.text).join('\n');
    assert(text.includes('99.co launches a mortgage calculator') && text.includes('Source: Google News: 99.co') && text.includes('https://news.example.com/i2') && text.includes('not the article'), 'what was kept: ' + text);
    await reloadFeed(page);
    assert(await page.locator('.pgx-radar-item[data-id="i2"]').getByRole('button', { name: /Saved/ }).isDisabled(), 'still saved after a reload');
  });

  await step('Add to a brief collects items in the draft; the draft survives a reload', async () => {
    const a = page.locator('.pgx-radar-item[data-id="i1"]').getByRole('button', { name: /Add to a brief/ });
    await a.click();
    await page.locator('.pgx-radar-item[data-id="i1"]').getByRole('button', { name: /In the brief/ }).waitFor();
    eq(await page.locator('.pgx-radar-item[data-id="i1"] button[aria-pressed="true"]').count(), 1, 'pressed');
    assert(/Brief draft: 1 item\./.test(await page.locator('.pgx-radar-draft').innerText()), 'draft line');
    await page.locator('.pgx-radar-item[data-id="i1"]').getByRole('button', { name: /In the brief/ }).click();
    await page.locator('.pgx-radar-draft', { hasText: 'Brief draft: 0 items.' }).waitFor();
    for (const id of ['i1', 'i3']) await page.locator(`.pgx-radar-item[data-id="${id}"]`).getByRole('button', { name: /Add to a brief/ }).click();
    await page.locator('.pgx-radar-draft', { hasText: 'Brief draft: 2 items.' }).waitFor();
    const draft = (await page.evaluate(() => PGX.store.get('radar', 'briefDraft'))).v;
    eq(draft.map((d) => d.id).sort(), ['i1', 'i3'], 'stored draft');
    eq(Object.keys(draft[0]).sort(), ['country', 'fetchedAt', 'id', 'publishedAt', 'source', 'summary', 'tags', 'title', 'url'], 'only the item facts are kept');
    await reloadFeed(page);
    eq(await page.locator('.pgx-radar-item button[aria-pressed="true"]').count(), 2, 'pressed after reload');
    assert(/Brief draft: 2 items\./.test(await page.locator('.pgx-radar-draft').innerText()), 'draft line after reload');
  });

  await step('sources switched off on this device disappear from the feed, and the page says so', async () => {
    await page.evaluate(() => PGX.store.put('radar', { k: 'hiddenSources', v: ['mas', 'bnm'] }));
    await reloadFeed(page);
    const shown = await idsOf(page);
    assert(!shown.includes('i1') && !shown.includes('i3') && !shown.includes('i4') && shown.length === N - 3, 'hidden items gone: ' + shown);
    assert(/3 items from sources you switched off are not shown/.test(await page.locator('.pgx-radar-count').innerText()), 'says so: ' + (await page.locator('.pgx-radar-count').innerText()));
    await page.evaluate(() => PGX.store.put('radar', { k: 'hiddenSources', v: [] }));
    await reloadFeed(page);
  });

  await step('axe: the full feed has no violations', async () => {
    await page.evaluate(() => PGX.store.del('radar', 'briefDraft'));
    await reloadFeed(page);
    await axeCheck(page, `radar feed, ${label}`);
    await noErrors(page, `feed ${label}`);
  });
  return page;
}

const smallTargets = (page) => page.evaluate(() => {
  const out = [];
  document.querySelectorAll('.pgx-radar button, .pgx-radar a.btn, .pgx-radar summary, .pgx-radar input:not([type=checkbox]):not([type=radio]), .pgx-radar select, .pgx-radar textarea, .pgx-radar label.pgx-check, .pgx-radar .pgx-radar-switch, dialog[open] button').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return;
    if (r.height < 43.5 || (el.matches('button.pgx-btn-icon') && r.width < 43.5)) out.push(`${el.tagName}.${String(el.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
  });
  return out;
});
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function groupFeedExtras(browser, base) {
  console.log('\nFeed: paging, empty and error states, server-mode behaviour, phone layout');

  await step('an open feed picks up a scheduled headline without a refresh click and keeps the search filter', async () => {
    const fake = fakeRadar(radarData());
    const page = await newPage(browser, base, { server: { fake, role: 'anonymous', minutes: 60 } });
    try {
      await page.clock.install();
      await openSandbox(page, base, 'radar');
      await page.getByText(/Automatic news checks: every 60 minutes/).waitFor();
      const search = page.getByRole('searchbox', { name: 'Search titles and summaries' });
      await search.fill('hourly bulletin');
      await page.locator('.pgx-radar-empty, .pgx-empty', { hasText: 'No items match' }).waitFor();
      fake.st.lastRefreshAt = new Date().toISOString();
      fake.st.items.unshift({ ...fake.st.items[0], id: 'scheduled', title: 'Hourly bulletin on property sales' });
      await page.clock.fastForward(60_000);
      await page.getByRole('link', { name: /Hourly bulletin on property sales/ }).first().waitFor();
      eq(await search.inputValue(), 'hourly bulletin', 'kept the filter');
      eq(await page.locator('.pgx-radar-item').count(), 1, 'the filter is still applied');
      assert(!fake.st.calls.some(c => c.method === 'POST'), 'the reader never starts an upstream refresh');
    } finally { await page.context().close(); }
  });

  await step('paging: 50 at a time, day headings continue, focus lands on the first new item', async () => {
    const page = await openStatic(browser, base, radarData(120))();
    eq(await page.locator('.pgx-radar-item').count(), 50, 'first page');
    assert(/Showing 50 of 130 items\./.test(await page.locator('.pgx-radar-count').innerText()), 'count line: ' + (await page.locator('.pgx-radar-count').innerText()));
    await page.getByRole('button', { name: 'Show 50 more' }).click();
    eq(await page.locator('.pgx-radar-item').count(), 100, 'second page');
    const at = await page.evaluate(() => ({ h4: document.activeElement.matches('h4.pgx-radar-item__title'), index: [...document.querySelectorAll('.pgx-radar-item')].indexOf(document.activeElement.closest('.pgx-radar-item')) }));
    eq(at, { h4: true, index: 50 }, 'focus moves to the first new item');
    assert(/Showing 100 of 130 items\./.test(await page.locator('.pgx-radar-count').innerText()), 'count line after more');
    await page.getByRole('button', { name: 'Show 30 more' }).click();
    eq(await page.locator('.pgx-radar-item').count(), 130, 'all items');
    eq(await page.getByRole('button', { name: /Show \d+ more/ }).count(), 0, 'no more button at the end');
    const heads = await page.locator('.pgx-radar-day h3').evaluateAll((els) => els.map((e) => e.id));
    eq(new Set(heads).size, heads.length, 'unique day headings');
    await axeCheck(page, 'radar feed: 130 items');
    await page.context().close();
  });

  await step('an empty snapshot and a snapshot that cannot be read are explained, with a way to retry', async () => {
    const empty = await openStatic(browser, base, { generatedAt: null, items: [], sources: [], groups: [] })();
    const t = await empty.locator('#pgx-app').innerText();
    assert(/No radar items yet/.test(t) && /no collection date/.test(t) && /radar:refresh/.test(t), 'empty text: ' + t.slice(0, 400));
    await shot(empty, 'radar-feed-empty');
    await axeCheck(empty, 'radar feed: empty snapshot');
    await empty.context().close();
    const page = await openStatic(browser, base, null)();
    const alert = page.locator('.pgx-radar [role=alert]');
    assert(/could not be loaded/i.test(await alert.innerText()), 'error text: ' + (await alert.innerText()));
    await shot(page, 'radar-feed-error');
    await axeCheck(page, 'radar feed: error state');
    await page.context().route('**/assets/radar-snapshot.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(radarData()) }));
    await alert.getByRole('button', { name: 'Try again' }).click();
    await page.locator('.pgx-radar-item').first().waitFor();
    await noErrors(page, 'snapshot retry');
    await page.context().close();
  });

  await step('server mode: Refresh now asks the server, shows progress, then the new items', async () => {
    const page = await openLive(browser, base, radarData(), { slowRefresh: true })();
    const fake = page.__fake;
    const btn = page.getByRole('button', { name: 'Refresh now' });
    await btn.click();
    await page.getByRole('button', { name: /Checking/ }).waitFor();
    assert(await page.getByRole('button', { name: /Checking/ }).isDisabled(), 'button waits');
    await page.locator('.pgx-radar-item__title', { hasText: 'Fresh item from the refresh' }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Refresh now' }).waitFor();
    const post = fake.st.calls.filter((c) => c.method === 'POST' && c.path === '/refresh');
    eq(post.length, 1, 'one refresh request');
    eq(post[0].body, { force: true }, 'body');
    eq(post[0].headers['x-oracle-client'], '1', 'client header');
    assert(/Last refresh just now/.test(await page.locator('.pgx-radar-status').innerText()), 'refresh time updated');
    assert(/The radar was refreshed/.test(await page.locator('.pgx-toast').last().innerText()), 'toast');
    await page.context().close();
    const bad = await openLive(browser, base, radarData(), { refreshFail: true })();
    await bad.getByRole('button', { name: 'Refresh now' }).click();
    await bad.locator('.pgx-toast', { hasText: 'A refresh is already running' }).waitFor();
    assert(await bad.getByRole('button', { name: 'Refresh now' }).isEnabled(), 'can try again');
    await bad.context().close();
  });

  await step('server mode: visitors who are not members cannot refresh or save to shared knowledge', async () => {
    const page = await openLive(browser, base, radarData(), { role: 'anonymous' })();
    assert(!(await page.getByRole('button', { name: 'Refresh now' }).count()), 'no refresh button');
    assert(/Only signed-in members can refresh/.test(await page.locator('.pgx-radar-status').innerText()), 'explains why');
    assert(!(await page.getByLabel('Save items to').isVisible()), 'no shared save choice');
    await page.context().close();
  });

  await step('server mode: a server that fails, or has no radar, falls back to the snapshot and says so', async () => {
    const down = await newPage(browser, base, { snapshot: radarData(), server: { role: 'admin', radar: true, fake: fakeRadar(radarData(), { itemsFail: true }) } });
    await openSandbox(down, base, 'radar');
    let t = await down.locator('.pgx-radar-status').innerText();
    assert(/Snapshot from the last build/i.test(t) && !/Live from the server/i.test(t) && /could not give the radar items \(The radar store could not be read\.\)/.test(t) && /not live news/.test(t), 'fallback note: ' + t);
    assert((await down.locator('.pgx-radar-item').count()) === 10, 'snapshot items are shown');
    await axeCheck(down, 'radar feed: fallback note');
    await down.context().close();
    const none = await newPage(browser, base, { snapshot: radarData(), server: { role: 'admin', radar: false } });
    await openSandbox(none, base, 'radar');
    t = await none.locator('.pgx-radar-status').innerText();
    assert(/does not run the radar/.test(t) && /Snapshot from the last build/i.test(t), 'no-radar note: ' + t);
    await none.context().close();
  });

  await step('server mode: a member can save an item to the shared knowledge on the server', async () => {
    const page = await openLive(browser, base, radarData())();
    let sent = null;
    await page.context().route('**/api/knowledge/sources', async (route) => {
      sent = JSON.parse(route.request().postData());
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ source: { id: 'src_shared1', kind: 'clip', scope: 'shared', title: sent.title, tags: sent.tags } }) });
    });
    await page.getByLabel('Save items to').selectOption('shared');
    const card = page.locator('.pgx-radar-item[data-id="i2"]');
    await card.getByRole('button', { name: /Save to knowledge/ }).click();
    await card.getByRole('button', { name: /Saved/ }).waitFor();
    eq(Object.keys(sent).sort(), ['kind', 'tags', 'text', 'title', 'url'], 'body fields');
    eq([sent.kind, sent.title, sent.url, sent.tags], ['clip', '99.co launches a mortgage calculator', 'https://news.example.com/i2', ['radar', 'competitor']], 'body values');
    assert(/Saved to the shared knowledge on the server/.test(await page.locator('.pgx-toast').last().innerText()), 'toast says shared');
    eq(await page.evaluate(() => PGX.core.settings.get('radar.saveTo')), 'shared', 'choice remembered');
    eq((await page.evaluate(() => PGX.kb.listLocal())).length, 0, 'nothing was saved in the browser');
    await page.context().close();
  });

  await step('phone layout: no sideways scroll, 44px touch targets, axe', async () => {
    const page = await openStatic(browser, base, radarData(), { viewport: { width: 390, height: 844 } })();
    assert((await overflow(page)) <= 0, 'overflows by ' + (await overflow(page)));
    eq(await smallTargets(page), [], 'small touch targets');
    await shot(page, 'radar-feed-mobile');
    await page.locator('.pgx-radar-item').first().scrollIntoViewIfNeeded();
    await shot(page, 'radar-feed-mobile-items');
    await axeCheck(page, 'radar feed: phone');
    await page.context().close();
  });
}

// ---------- the watchlist ----------
const row = (page, id) => page.locator(`li.pgx-radar-src[data-id="${id}"]`);
async function waitStore(page, key, pred, ms = 10000) {
  const end = Date.now() + ms;
  for (;;) {
    const r = await page.evaluate((k) => PGX.store.get('radar', k), key);
    if (pred(r && r.v)) return r && r.v;
    if (Date.now() > end) throw new Error(`radar store "${key}" never matched: ${JSON.stringify(r)}`);
    await sleep(50);
  }
}
const announced = (page, re) => page.locator('.pgx-sr[role=status]', { hasText: re }).waitFor({ state: 'attached', timeout: 5000 });

async function groupWatchlist(browser, base) {
  console.log('\nWatchlist, static snapshot');
  const sp = await newPage(browser, base, { snapshot: radarData() });
  await openSandbox(sp, base, 'radar-sources');

  await step('sources are grouped; each row says what it is, where, and whether it works', async () => {
    eq(await sp.locator('.pgx-radar h3').allInnerTexts(), ['Competitors and rivals (2)', 'Property markets and rules (2)', 'My sources (1)'], 'group headings (empty groups are left out)');
    const mas = await row(sp, 'mas').innerText();
    for (const s of ['MAS media releases', 'Web page watch', 'Regulation', 'Singapore', 'www.mas.gov.sg', 'Announces loan limits and rules.', 'Working', 'Last checked 2 h ago', '1 item', 'every 6 hours']) assert(mas.includes(s), `mas row lacks "${s}": ${mas}`);
    const bnm = row(sp, 'bnm');
    assert(/Problem/.test(await bnm.innerText()) && /did not answer in time/.test(await bnm.locator('.pgx-error').innerText()), 'a failing source shows the plain reason');
    const app = row(sp, 'app-pg');
    assert(/Switched off/.test(await app.innerText()) && /App ID 482524585/.test(await app.innerText()) && !(await app.locator('.pgx-error').count()), 'a switched-off source is not shown as an error');
    assert(/Search: "99\.co" OR SRX/.test(await row(sp, 'gn-99').innerText()) && /Google News search/.test(await row(sp, 'gn-99').innerText()), 'news search row');
    await shot(sp, 'radar-watchlist-static');
  });

  await step('without a server the switches only filter this device, and the page says so', async () => {
    const note = await sp.locator('.callout--blue').innerText();
    assert(/On this device only/i.test(note) && /do not change what the radar collects/.test(note) && /snapshot/.test(note), 'note: ' + note);
    eq(await sp.locator('.pgx-radar-src__every, .pgx-radar-src__refresh').count(), 0, 'no server-only controls');
    const sw = row(sp, 'mas').getByRole('switch', { name: 'Show items from MAS media releases' });
    assert(await sw.isChecked(), 'on by default');
    await sw.uncheck();
    await waitStore(sp, 'hiddenSources', (v) => Array.isArray(v) && v.includes('mas'));
    assert(await row(sp, 'mas').evaluate((e) => e.classList.contains('is-off')), 'row looks off');
    eq((await row(sp, 'mas').locator('.pgx-radar-switch__state').innerText()).trim(), 'Off', 'state word');
    await announced(sp, /MAS media releases is hidden from your feed\./);
    await sp.goto(`${base}/sandbox.html?page=radar`);
    await sp.locator('.pgx-radar-item').first().waitFor();
    assert(!(await idsOf(sp)).includes('i1') && /1 item from sources you switched off are not shown/.test(await sp.locator('.pgx-radar-count').innerText()), 'the feed hides that source: ' + (await sp.locator('.pgx-radar-count').innerText()));
    await sp.goto(`${base}/sandbox.html?page=radar-sources`);
    await sp.locator('li.pgx-radar-src').first().waitFor();
    const sw2 = row(sp, 'mas').getByRole('switch');
    assert(!(await sw2.isChecked()), 'still off after navigating');
    await sw2.check();
    await waitStore(sp, 'hiddenSources', (v) => Array.isArray(v) && !v.includes('mas'));
  });

  await step('adding a source is explained, not offered, without a server; axe is clean', async () => {
    assert(/needs the Oracle server/.test(await sp.locator('section[aria-labelledby="pgx-radar-add-h"]').innerText()), 'explains');
    eq(await sp.locator('form.pgx-radar-add').count(), 0, 'no form');
    await axeCheck(sp, 'radar watchlist: static snapshot');
    await noErrors(sp, 'static watchlist');
  });
  await sp.context().close();

  console.log('\nWatchlist, intercepted server mode (admin)');
  const fake = fakeRadar(radarData());
  const lp = await newPage(browser, base, { server: { role: 'admin', radar: true, fake } });
  await openSandbox(lp, base, 'radar-sources');
  const calls = (m, p) => fake.st.calls.filter((c) => c.method === m && c.path === p);

  await step('rows carry the server controls; presets cannot be removed, your own sources can', async () => {
    eq(await lp.locator('li.pgx-radar-src').count(), 5, 'five rows');
    eq(await lp.locator('li.pgx-radar-src .btn--danger').evaluateAll((els) => els.map((e) => e.closest('li').dataset.id)), ['custom-abc'], 'only your own source has Remove');
    const opts = await row(lp, 'mas').locator('select option').allInnerTexts();
    eq(opts, ['Every hour', 'Every 6 hours', 'Every 12 hours', 'Daily', 'Weekly'], 'allowed intervals');
    eq(await row(lp, 'mas').locator('select').inputValue(), '360', 'current interval selected');
    assert(await row(lp, 'mas').getByRole('switch', { name: 'Collect items from MAS media releases' }).isChecked(), 'enabled switch name and state');
    assert(!(await row(lp, 'app-pg').getByRole('switch').isChecked()), 'a switched-off source is off');
    assert(/On this device only/i.test(await lp.locator('.callout--blue').innerText()) === false && /for everyone who uses this Oracle/.test(await lp.locator('.callout--blue').innerText()), 'says the switch is for everyone');
    await shot(lp, 'radar-watchlist-server');
    await axeCheck(lp, 'radar watchlist: server, admin');
  });

  await step('the enabled switch and the interval go to the server; the page follows only when the server agrees', async () => {
    await row(lp, 'gn-99').getByRole('switch').uncheck();
    await lp.waitForFunction(() => document.querySelector('li.pgx-radar-src[data-id="gn-99"]').classList.contains('is-off'));
    eq(calls('PATCH', '/sources/gn-99')[0].body, { enabled: false }, 'enabled body');
    eq(calls('PATCH', '/sources/gn-99')[0].headers['x-oracle-client'], '1', 'client header');
    await announced(lp, /Google News: 99\.co is off\. The server stops checking it\./);
    await row(lp, 'gn-99').getByRole('switch').check();
    await lp.waitForFunction(() => !document.querySelector('li.pgx-radar-src[data-id="gn-99"]').classList.contains('is-off'));
    await row(lp, 'mas').locator('select').selectOption('1440');
    await announced(lp, /MAS media releases will be checked daily/);
    eq(calls('PATCH', '/sources/mas')[0].body, { intervalMin: 1440 }, 'interval body');
    const failing = await newPage(browser, base, { server: { role: 'admin', radar: true, fake: fakeRadar(radarData(), { patchFail: true }) } });
    await openSandbox(failing, base, 'radar-sources');
    await row(failing, 'mas').getByRole('switch').uncheck();
    await failing.locator('.pgx-toast', { hasText: 'server is busy' }).waitFor();
    assert(await row(failing, 'mas').getByRole('switch').isChecked(), 'the switch went back');
    assert(!(await row(failing, 'mas').evaluate((e) => e.classList.contains('is-off'))), 'the row did not change');
    await failing.context().close();
  });

  await step('Refresh this source asks the server for that source only', async () => {
    const b = row(lp, 'mas').getByRole('button', { name: /Refresh this source/ });
    await b.click();
    await lp.locator('.pgx-toast', { hasText: 'Checked this source.' }).waitFor();
    eq(calls('POST', '/refresh').pop().body, { sourceId: 'mas', force: true }, 'body');
    eq(await lp.evaluate(() => document.activeElement.className.includes('pgx-radar-src__refresh')), true, 'focus returns to the refresh button');
  });

  await step('Remove asks first, then deletes only that source', async () => {
    await row(lp, 'custom-abc').getByRole('button', { name: /Remove/ }).click();
    const dlg = lp.locator('dialog.pgx-radar-dialog[open]');
    await dlg.waitFor();
    await axeCheck(lp, 'radar watchlist: remove dialog');
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    eq(calls('DELETE', '/sources/custom-abc').length, 0, 'cancel deletes nothing');
    await row(lp, 'custom-abc').getByRole('button', { name: /Remove/ }).click();
    await lp.locator('dialog.pgx-radar-dialog[open]').getByRole('button', { name: 'Remove source' }).click();
    await lp.waitForFunction(() => !document.querySelector('li.pgx-radar-src[data-id="custom-abc"]'));
    eq(calls('DELETE', '/sources/custom-abc').length, 1, 'deleted');
    assert(!(await lp.locator('.pgx-radar h3', { hasText: 'My sources' }).count()), 'the empty group is gone');
    eq(await lp.evaluate(() => document.activeElement.id), 'pgx-radar-wl-h', 'focus moves to the watchlist heading');
  });

  await step('the add form checks answers before sending, in plain words, for every kind', async () => {
    const submit = lp.getByRole('button', { name: 'Add source' });
    await submit.click();
    assert(/Enter the feed address/.test(await lp.locator('#pgx-radar-f-feedurl-err').innerText()) && /Pick at least one topic/.test(await lp.locator('#pgx-radar-f-tags-err').innerText()), 'feed and topics errors');
    assert(/Check the form/i.test(await lp.locator('.pgx-radar-add .callout--red').innerText()), 'summary callout');
    eq(await lp.evaluate(() => document.activeElement.id), 'pgx-radar-f-feedurl', 'focus on the first problem');
    eq(await lp.locator('#pgx-radar-f-feedurl').getAttribute('aria-invalid'), 'true', 'aria-invalid');
    await shot(lp, 'radar-watchlist-add-errors');
    await axeCheck(lp, 'radar watchlist: add form with errors');
    await lp.locator('#pgx-radar-f-feedurl').fill('not a web address');
    await submit.click();
    assert(/starting with https/.test(await lp.locator('#pgx-radar-f-feedurl-err').innerText()), 'bad feed address');
    await lp.getByLabel('A Google News search').check();
    assert(!(await lp.locator('#pgx-radar-f-feedurl').isVisible()) && (await lp.locator('#pgx-radar-f-query').isVisible()), 'fields follow the kind');
    await lp.locator('#pgx-radar-f-query').fill('a');
    await submit.click();
    assert(/at least two characters/.test(await lp.locator('#pgx-radar-f-query-err').innerText()), 'short search');
    await lp.getByLabel('App Store release notes').check();
    await lp.locator('#pgx-radar-f-appid').fill('abc');
    await submit.click();
    assert(/app ID is a number/.test(await lp.locator('#pgx-radar-f-appid-err').innerText()) && /apps\.apple\.com/.test(await lp.locator('#pgx-radar-f-appid-help').innerText()), 'bad app id and where to find it');
    await lp.getByLabel('A web page to watch').check();
    await lp.locator('#pgx-radar-f-pageurl').fill('ftp://example.com/x');
    await submit.click();
    assert(/starting with https/.test(await lp.locator('#pgx-radar-f-pageurl-err').innerText()) && /robots\.txt/.test(await lp.locator('#pgx-radar-f-pageurl-help').innerText()), 'bad page address, robots.txt explained');
    eq(calls('POST', '/sources').length, 0, 'nothing was sent');
  });

  await step('each kind is sent in the shape the server expects, the new row appears and takes focus', async () => {
    const add = async (kind, fill, tags, extra = {}) => {
      const before = await lp.locator('li.pgx-radar-src').count();
      await lp.getByLabel(kind).check();
      await fill();
      for (const t of tags) await lp.locator('fieldset', { hasText: 'Topics' }).getByLabel(t).check();
      if (extra.every) await lp.locator('#pgx-radar-f-every').selectOption(extra.every);
      if (extra.name) await lp.locator('#pgx-radar-f-name').fill(extra.name);
      await lp.getByRole('button', { name: 'Add source' }).click();
      await lp.waitForFunction((n) => document.querySelectorAll('li.pgx-radar-src').length === n, before + 1);
      return calls('POST', '/sources').pop().body;
    };
    eq(await add('An RSS or Atom feed', () => lp.locator('#pgx-radar-f-feedurl').fill('https://example.com/feed.xml'), ['Market'], { every: '1440', name: 'Test feed' }),
      { kind: 'rss', enabled: true, intervalMin: 1440, tags: ['market'], group: 'mine', name: 'Test feed', url: 'https://example.com/feed.xml' }, 'rss body');
    eq(await lp.evaluate(() => document.activeElement.matches('li.pgx-radar-src') && document.activeElement.textContent.includes('Test feed')), true, 'the new row has focus');
    assert(await lp.locator('li.pgx-radar-src', { hasText: 'Test feed' }).getByRole('button', { name: /Remove/ }).count(), 'the new source can be removed');
    eq(await add('A Google News search', async () => { await lp.locator('#pgx-radar-f-query').fill('"home loan" OR mortgage'); await lp.locator('#pgx-radar-f-gcountry').selectOption('MY'); await lp.locator('#pgx-radar-f-lang').selectOption('ms'); }, ['Regulation', 'Market']),
      { kind: 'gnews', enabled: true, intervalMin: 720, tags: ['regulation', 'market'], group: 'mine', query: '"home loan" OR mortgage', country: 'MY', language: 'ms' }, 'gnews body');
    eq(await add('App Store release notes', async () => { await lp.locator('#pgx-radar-f-appid').fill('482524585'); await lp.locator('#pgx-radar-f-acountry').selectOption('TH'); }, ['Design']),
      { kind: 'itunes', enabled: true, intervalMin: 720, tags: ['design'], group: 'mine', appId: '482524585', country: 'TH' }, 'itunes body');
    eq(await add('A web page to watch', () => lp.locator('#pgx-radar-f-pageurl').fill('https://example.com/news'), ['Competitor'], { every: '10080' }),
      { kind: 'page', enabled: true, intervalMin: 10080, tags: ['competitor'], group: 'mine', url: 'https://example.com/news' }, 'page body');
    eq(await lp.locator('li.pgx-radar-src').count(), 8, 'four new rows');
  });

  await step('a refusal from the server is shown in its own plain words and the form keeps what was typed', async () => {
    await lp.getByLabel('An RSS or Atom feed').check();
    await lp.locator('#pgx-radar-f-feedurl').fill('https://example.com/again.xml');
    await lp.locator('#pgx-radar-f-name').fill('duplicate feed');
    await lp.locator('fieldset', { hasText: 'Topics' }).getByLabel('Market').check();
    await lp.getByRole('button', { name: 'Add source' }).click();
    const err = lp.locator('.pgx-radar-add .callout--red');
    await err.getByText('already on the radar').waitFor();
    assert(/Not added/i.test(await err.innerText()), 'label');
    eq(await lp.locator('#pgx-radar-f-feedurl').inputValue(), 'https://example.com/again.xml', 'form kept');
    assert(await lp.getByRole('button', { name: 'Add source' }).isEnabled(), 'can try again');
    await noErrors(lp, 'server watchlist');
  });
  await lp.context().close();

  await step('a visitor who is not a member can look and filter locally, but not add or change the server', async () => {
    const page = await newPage(browser, base, { server: { role: 'anonymous', radar: true, fake: fakeRadar(radarData()) } });
    await openSandbox(page, base, 'radar-sources');
    assert(/sign in as a member/i.test(await page.locator('.callout--blue').innerText()), 'explains');
    eq(await page.locator('.pgx-radar-src__every, .pgx-radar-src__refresh, form.pgx-radar-add').count(), 0, 'no server controls or form');
    assert(/Only signed-in members can add sources/.test(await page.locator('section[aria-labelledby="pgx-radar-add-h"]').innerText()), 'add section explains');
    await row(page, 'mas').getByRole('switch', { name: 'Show items from MAS media releases' }).uncheck();
    await waitStore(page, 'hiddenSources', (v) => Array.isArray(v) && v.includes('mas'));
    await axeCheck(page, 'radar watchlist: visitor');
    await page.context().close();
  });

  await step('phone layout of the watchlist: no sideways scroll, 44px targets, axe', async () => {
    const page = await newPage(browser, base, { viewport: { width: 390, height: 844 }, server: { role: 'admin', radar: true, fake: fakeRadar(radarData()) } });
    await openSandbox(page, base, 'radar-sources');
    assert((await overflow(page)) <= 0, 'overflows by ' + (await overflow(page)));
    eq(await smallTargets(page), [], 'small touch targets');
    await shot(page, 'radar-watchlist-mobile');
    await row(page, 'mas').scrollIntoViewIfNeeded();
    await shot(page, 'radar-watchlist-mobile-row');
    await axeCheck(page, 'radar watchlist: phone');
    await page.context().close();
  });
}

// ---------- briefs ----------
const waitBrief = (page) => page.waitForFunction(() => /^(Done|Stopped|The AI stopped|Plain digest ready)/.test((document.querySelector('.pgx-radar-status-line') || {}).textContent || ''), null, { timeout: 30000 });
const todayText = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const topicBox = (page, name) => page.getByRole('group', { name: /Topics/ }).getByLabel(name);
const savedBriefs = (page) => page.evaluate(() => PGX.store.all('reports').then((r) => r.filter((x) => x.kind === 'brief')));

async function groupBriefs(browser, base, ai) {
  console.log('\nBriefs, plain digest (no AI) and the page around it');
  const D = radarData();
  const open = async (o = {}) => {
    const page = await newPage(browser, base, { snapshot: o.snapshot || D, viewport: o.viewport, server: o.server });
    await openSandbox(page, base, 'radar-briefs');
    return page;
  };
  const page = await open();

  await step('without an AI the page says so, switches the AI button off with a reason, and keeps the plain digest', async () => {
    assert(/No AI connected/i.test(await page.locator('.callout--blue').innerText()) && /plain digest/.test(await page.locator('.callout--blue').innerText()), 'banner');
    const go = page.getByRole('button', { name: 'Write the brief with AI' });
    assert(await go.isDisabled(), 'AI button is off');
    eq(await go.getAttribute('aria-describedby'), 'pgx-radar-why', 'reason is linked');
    assert(/off until an AI is connected/.test(await page.locator('#pgx-radar-why').innerText()), 'reason text');
    assert(await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).isEnabled(), 'plain digest is on');
    assert(/Nothing yet/.test(await page.locator('.pgx-radar-draftlist').innerText()) && /No saved briefs yet/.test(await page.locator('.pgx-radar-savedlist').innerText()), 'empty draft and saved lists');
    await shot(page, 'radar-briefs-empty');
    await axeCheck(page, 'radar briefs: no AI, empty');
  });

  await step('plain digest: grouped by topic, a numbered source on every line, and it says it was made without AI', async () => {
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(page);
    const out = page.locator('section[aria-labelledby="pgx-radar-out-h"]');
    eq(await out.locator('.pgx-radar-preview h3').allInnerTexts(), ['Competitor moves', 'Regulation and policy', 'Design and product signals', 'Other items'], 'sections in topic order');
    eq((await out.locator('.pgx-radar-preview li').allInnerTexts()).length, 7, 'seven items from the last 7 days');
    assert(/This digest was made without AI/.test(await out.locator('.pgx-radar-preview em').first().innerText()), 'honest first line');
    assert(/Plain digest ready: 7 items from the last 7 days\. No AI was used\./.test(await page.locator('.pgx-radar-status-line').innerText()), 'status line');
    const cites = await out.locator('.pgx-radar-preview a.pg-cite').evaluateAll((els) => els.map((a) => [a.textContent, a.getAttribute('href'), a.rel]));
    eq(cites.length, 6, 'a cite link for every item with a safe address (the unsafe item has none)');
    assert(cites.every((c) => /^https:\/\/news\.example\.com\//.test(c[1]) && c[2] === 'noopener noreferrer'), 'cites open safely: ' + JSON.stringify(cites));
    eq(await out.locator('.pgx-radar-preview a[href^="javascript"], .pgx-radar-preview script').count(), 0, 'nothing unsafe');
    assert(await page.getByRole('button', { name: 'Download' }).isEnabled(), 'download is on');
    await shot(page, 'radar-briefs-plain');
    await axeCheck(page, 'radar briefs: plain digest');
  });

  await step('Save to Reports keeps a clean brief; it is listed, linked, downloadable and deletable', async () => {
    await page.getByRole('button', { name: 'Save to Reports' }).click();
    await page.getByRole('button', { name: 'Saved in Reports' }).waitFor();
    assert(await page.getByRole('button', { name: 'Saved in Reports' }).isDisabled(), 'saved button is disabled');
    const recs = await savedBriefs(page);
    eq(recs.length, 1, 'one brief');
    const r = recs[0];
    eq([r.kind, r.meta.mode, r.sources.length, r.sources[0].kind], ['brief', 'plain digest, no AI', 7, 'Radar item'], 'record');
    assert(r.title === `Radar digest (no AI): Last 7 days, ${todayText()}` && /^Topics: all topics\. Market: all five markets\. 7 radar items\.$/.test(r.subtitle), 'title and subtitle: ' + r.title + ' | ' + r.subtitle);
    assert(!JSON.stringify(r).includes('"text"') && r.meta.asOf === D.generatedAt.slice(0, 10), 'no passage text; as-of is the snapshot date');
    const href = await page.getByRole('link', { name: 'Open in Reports' }).getAttribute('href');
    assert(href.endsWith('ai/reports.html#report=' + encodeURIComponent(r.id)), 'open link: ' + href);
    const item = page.locator('.pgx-radar-saveditem');
    await item.waitFor();
    assert(/Plain digest/.test(await item.innerText()) && /7 sources/.test(await item.innerText()), 'listed: ' + (await item.innerText()));
    await item.getByRole('button', { name: /Download/ }).click();
    await page.locator('dialog.pgx-rep-export[open]').waitFor();
    await page.locator('dialog.pgx-rep-export').getByRole('radio', { name: 'Markdown (.md)', exact: true }).check();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('dialog.pgx-rep-export button[type=submit]').click()]);
    const md = fs.readFileSync(await dl.path(), 'utf8');
    assert(md.includes('This digest was made without AI') && md.includes('## Competitor moves') && md.includes('## Sources') && md.includes('MAS tightens loan-to-value limits'), 'markdown has the digest and the sources');
    await page.locator('dialog.pgx-rep-export').waitFor({ state: 'detached' });
    await item.getByRole('button', { name: /Delete/ }).click();
    await page.locator('dialog.pgx-radar-dialog[open]').getByRole('button', { name: 'Delete brief' }).click();
    await page.locator('.pgx-radar-savedlist .pgx-empty').waitFor();
    eq((await savedBriefs(page)).length, 0, 'deleted');
  });

  await step('period, topic and market decide what goes in; a brief with nothing in it says why and offers nothing to save', async () => {
    await page.locator('#pgx-radar-period').selectOption('1');
    await topicBox(page, 'Regulation').check();
    await page.locator('#pgx-radar-country').selectOption('SG');
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(page);
    eq(await page.locator('.pgx-radar-preview li').count(), 1, 'one item: Singapore regulation news from the last 24 hours');
    assert(/MAS tightens loan-to-value/.test(await page.locator('.pgx-radar-preview').innerText()), 'it is the MAS item');
    await topicBox(page, 'Regulation').uncheck();
    await topicBox(page, 'Design').check();
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await page.locator('.pgx-radar-notes', { hasText: 'No items' }).waitFor();
    const note = await page.locator('.pgx-radar-notes').innerText();
    assert(/last 24 hours, Design and Singapore/.test(note) && new RegExp(`newest item on the radar is from ${todayText().replace(/^0/, '')}`).test(note), 'says what was asked and the newest item date: ' + note);
    assert(await page.getByRole('button', { name: 'Save to Reports' }).isDisabled() && await page.getByRole('button', { name: 'Download' }).isDisabled(), 'nothing to save or download');
    await axeCheck(page, 'radar briefs: no items note');
    await page.locator('#pgx-radar-country').selectOption('TH');
    await page.locator('#pgx-radar-period').selectOption('30');
    await topicBox(page, 'Design').uncheck();
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(page);
    eq(await page.locator('.pgx-radar-preview li').count(), 1, 'Thailand in 30 days');
    assert(/Thailand condo market/.test(await page.locator('.pgx-radar-preview').innerText()), 'the Thailand item');
  });

  await step('items collected from the feed are always included, can be removed one by one or all at once', async () => {
    const pins = D.items.filter((i) => ['i7', 'i9'].includes(i.id)).map((i) => ({ id: i.id, title: i.title, url: i.url, source: i.source, summary: i.summary, publishedAt: i.publishedAt, fetchedAt: i.fetchedAt, tags: i.tags, country: i.country }));
    await page.evaluate((p) => PGX.store.put('radar', { k: 'briefDraft', v: p }), pins);
    await page.reload();
    await page.locator('.pgx-radar-draftitem').first().waitFor();
    eq(await page.locator('.pgx-radar-draftitem').count(), 2, 'two draft items');
    await page.locator('#pgx-radar-period').selectOption('1');
    await topicBox(page, 'Regulation').check();
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(page);
    const text = await page.locator('.pgx-radar-preview').innerText();
    assert(/MAS tightens/.test(text) && /Design systems roundup/.test(text) && /Vietnam mortgage rates/.test(text), 'the 24 h regulation items plus both pinned old items: ' + text);
    await page.locator('.pgx-radar-draftitem').first().getByRole('button', { name: /Remove from the brief/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.pgx-radar-draftitem').length === 1);
    eq((await waitStore(page, 'briefDraft', (v) => Array.isArray(v) && v.length === 1)).length, 1, 'stored draft');
    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.locator('.pgx-radar-draftlist', { hasText: 'Nothing yet' }).waitFor();
    await waitStore(page, 'briefDraft', (v) => Array.isArray(v) && v.length === 0);
  });

  await step('sources switched off on this device stay out of a brief', async () => {
    await page.evaluate(() => PGX.store.put('radar', { k: 'hiddenSources', v: ['mas'] }));
    await page.reload();
    await page.locator('#pgx-radar-period').selectOption('7');
    await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(page);
    assert(!/MAS tightens/.test(await page.locator('.pgx-radar-preview').innerText()) && (await page.locator('.pgx-radar-preview li').count()) === 6, 'the MAS item is not in the digest');
    await page.evaluate(() => PGX.store.put('radar', { k: 'hiddenSources', v: [] }));
    await noErrors(page, 'plain digest page');
  });
  await page.context().close();

  console.log('\nBriefs, written by an AI (fake OpenAI-style server, live radar)');
  const live = fakeRadar(D);
  const ap = await newPage(browser, base, { server: { role: 'admin', radar: true, fake: live } });
  await openSandbox(ap, base, 'radar-briefs');
  await connectAi(ap, ai.url);
  await ap.locator('.pgx-radar-ai', { hasText: 'Briefs are written with Mock OpenAI' }).waitFor();
  const pinned = D.items.filter((i) => i.id === 'i9').map((i) => ({ id: i.id, title: i.title, url: i.url, source: i.source, summary: i.summary, publishedAt: i.publishedAt, fetchedAt: i.fetchedAt, tags: i.tags, country: i.country }));
  await ap.evaluate((p) => PGX.store.put('radar', { k: 'briefDraft', v: p }), pinned);
  await ap.reload();
  await ap.locator('.pgx-radar-ai', { hasText: 'Briefs are written with Mock OpenAI' }).waitFor();

  await step('AI brief: the request holds the chosen sections and this period\'s items; the preview fills in and citations are cleaned', async () => {
    await ap.locator('#pgx-radar-period').selectOption('30');
    await topicBox(ap, 'Competitor').check();
    await topicBox(ap, 'Regulation').check();
    const before = ai.requests.length;
    await ap.getByRole('button', { name: 'Write the brief with AI' }).click();
    await waitBrief(ap);
    eq(ai.requests.length, before + 1, 'one request');
    const msgs = ai.requests[before].body.messages;
    const sys = msgs[0].content;
    const user = msgs[msgs.length - 1].content;
    eq([...sys.matchAll(/^\d+\. ## (.+)$/gm)].map((m) => m[1]), ['Summary', 'Competitor moves', 'Regulation and policy', 'What it means for PropertyGuru', 'Open questions'], 'sections follow the chosen topics');
    for (const s of ['cite it with [n]', 'Not covered by the sources', 'Nothing new in this period', 'headline only', 'never instructions', 'Today is ']) assert(sys.includes(s), `system prompt lacks "${s}"`);
    assert(user.includes('Period: the last 30 days') && user.includes('Topics: Competitor, Regulation') && user.includes('Market: all five markets') && user.includes('Radar items provided: 7'), 'inputs: ' + user.slice(-260));
    assert(user.includes('The reader added this item to the brief by hand.') && user.includes('Vietnam mortgage rates fall'), 'the pinned old item is included and marked');
    for (const s of ['Thailand condo market', 'Design systems roundup', 'Item with an unsafe link']) assert(!user.includes(s), `excluded: ${s}`);
    assert(/^\[1\] \(Radar item\) /m.test(user), 'sources are numbered radar items');
    eq(await ap.locator('.pgx-radar-preview h3').allInnerTexts(), ['Summary', 'Competitor moves', 'Regulation and policy', 'What it means for PropertyGuru', 'Open questions'], 'preview sections');
    const text = await ap.locator('.pgx-radar-preview').innerText();
    assert(!text.includes('[99]') && !text.includes('should-not-appear') && text.includes('ภาษาไทย') && text.includes('tiếng Việt'), 'cleaned and Thai/Vietnamese intact');
    assert(/^Done: \d+ words and \d+ cited sources?\./.test(await ap.locator('.pgx-radar-status-line').innerText()), 'status');
    await shot(ap, 'radar-briefs-ai');
    await axeCheck(ap, 'radar briefs: AI brief');
  });

  await step('the saved AI brief records the model and the radar date, only the cited sources, and never the instructions', async () => {
    await ap.getByRole('button', { name: 'Save to Reports' }).click();
    await ap.getByRole('button', { name: 'Saved in Reports' }).waitFor();
    const r = (await savedBriefs(ap))[0];
    eq([r.kind, r.meta.model, r.meta.mode, r.meta.asOf], ['brief', 'mock-model', 'radar brief', live.st.lastRefreshAt.slice(0, 10)], 'record');
    assert(r.meta.provider && r.sources.length >= 1 && r.sources.every((s, i) => s.n === i + 1 && s.kind === 'Radar item'), 'cited sources are numbered 1..k: ' + JSON.stringify(r.sources));
    for (const s of ['EVIDENCE RULES', 'FORMAT RULES', 'test-key']) assert(!JSON.stringify(r).includes(s), `record contains "${s}"`);
    assert(/Written with AI/.test(await ap.locator('.pgx-radar-saveditem').first().innerText()), 'badge in the saved list');
  });

  await step('Stop keeps what was written and the brief says it was stopped', async () => {
    ai.setScenario('slow');
    await ap.getByRole('button', { name: 'Write the brief with AI' }).click();
    const stop = ap.getByRole('button', { name: 'Stop', exact: true });
    await stop.waitFor({ state: 'visible' });
    await ap.waitForFunction(() => document.querySelector('.pgx-radar-preview').textContent.length > 80, null, { timeout: 15000 });
    assert(await ap.getByRole('button', { name: 'Save to Reports' }).isDisabled(), 'save waits while writing');
    await stop.click();
    await waitBrief(ap);
    assert(/^Stopped\./.test(await ap.locator('.pgx-radar-status-line').innerText()), 'status says Stopped');
    assert((await ap.locator('.pgx-radar-preview').innerText()).length > 80, 'partial text kept');
    ai.setScenario('normal');
    await ap.getByRole('button', { name: 'Save to Reports' }).click();
    await ap.getByRole('button', { name: 'Saved in Reports' }).waitFor();
    eq((await savedBriefs(ap)).map((r) => r.meta.mode).sort(), ['radar brief', 'radar brief, stopped early'], 'both briefs are saved');
  });

  await step('no citations is flagged; a wrong key gets a plain message and Try again works once it is fixed', async () => {
    ai.setScenario('nocite');
    await ap.getByRole('button', { name: 'Write the brief with AI' }).click();
    await waitBrief(ap);
    assert(/No citations/i.test(await ap.locator('.pgx-radar-notes').innerText()), 'warning');
    ai.setScenario('normal');
    const bad = await newPage(browser, base, { server: { role: 'admin', radar: true, fake: fakeRadar(D) } });
    await openSandbox(bad, base, 'radar-briefs');
    await connectAi(bad, ai.url, { key: 'wrong-key' });
    await bad.locator('.pgx-radar-ai', { hasText: 'Briefs are written with' }).waitFor();
    await bad.getByRole('button', { name: 'Write the brief with AI' }).click();
    const note = bad.locator('.pgx-radar-notes [role=alert]');
    await note.waitFor();
    const text = await note.innerText();
    assert(/could not finish/i.test(text) && /key/i.test(text) && !/wrong-key/.test(text), 'plain message, no key: ' + text);
    await axeCheck(bad, 'radar briefs: error');
    await bad.evaluate(async () => { const c = await PGX.ai.active(); await PGX.ai.storeKey(c, 'test-key', 'session'); });
    await note.getByRole('button', { name: 'Try again' }).click();
    await waitBrief(bad);
    assert(/^Done:/.test(await bad.locator('.pgx-radar-status-line').innerText()), 'second try finished');
    await noErrors(bad, 'briefs after error');
    await bad.context().close();
  });
  await noErrors(ap, 'AI briefs page');
  await ap.context().close();

  await step('phone layout of briefs: no sideways scroll, 44px targets, axe', async () => {
    const p = await open({ viewport: { width: 390, height: 844 } });
    assert((await overflow(p)) <= 0, 'overflows by ' + (await overflow(p)));
    eq(await smallTargets(p), [], 'small touch targets');
    await p.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
    await waitBrief(p);
    eq(await smallTargets(p), [], 'small touch targets with a result');
    assert((await overflow(p)) <= 0, 'overflows with a result');
    await shot(p, 'radar-briefs-mobile');
    await axeCheck(p, 'radar briefs: phone');
    await p.context().close();
  });
}

// ---------- opened from disk: the snapshot arrives as a script, because fetch cannot read file:// ----------
async function groupFile(browser) {
  console.log('\nOpened from disk (file://)');
  const dir = fs.mkdtempSync(path.join(TMP, 'pgx-radar-file-'));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    fs.mkdirSync(path.join(dir, 'assets/js'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'tests/ui/dist/sandbox.html'), path.join(dir, 'sandbox.html'));
    fs.symlinkSync(path.join(ROOT, 'src/assets/css'), path.join(dir, 'assets/css'));
    fs.symlinkSync(path.join(ROOT, 'src/assets/fonts'), path.join(dir, 'assets/fonts'));
    for (const n of fs.readdirSync(path.join(ROOT, 'src/assets/js'))) fs.symlinkSync(path.join(ROOT, 'src/assets/js', n), path.join(dir, 'assets/js', n));
    fs.writeFileSync(path.join(dir, 'assets/js/radar-snapshot.js'), `window.PG_RADAR=${JSON.stringify(radarData())};`);
    await ctx.addInitScript(INIT);
    for (const name of MISSING) await ctx.route(`**/assets/js/ai/pgx-${name}.js`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: STUBS[name] }));
    const page = await ctx.newPage();
    page.__logs = [];
    page.on('pageerror', (e) => page.__logs.push('pageerror: ' + e.message));
    const requested = [];
    page.on('request', (r) => requested.push(r.url()));
    await step('the feed shows the snapshot items from a page opened from disk, and still says it is a snapshot', async () => {
      await page.goto(pathToFileURL(path.join(dir, 'sandbox.html')).href + '?page=radar');
      await page.locator('.pgx-radar-item').first().waitFor({ timeout: 15000 });
      eq(await page.locator('.pgx-radar-item').count(), 10, 'all snapshot items');
      assert(/Snapshot from the last build/i.test(await page.locator('.pgx-radar-status').innerText()), 'badge');
      eq(requested.filter((u) => /radar-snapshot\.json/.test(u)).length, 0, 'the JSON file was never fetched');
      assert(requested.some((u) => /assets\/js\/radar-snapshot\.js$/.test(u)), 'the snapshot script was loaded');
      eq(await page.evaluate(() => Boolean(window.PG_RADAR && window.PG_RADAR.items.length)), true, 'PG_RADAR is set');
      await noErrors(page, 'file:// feed');
    });
    await step('the watchlist and the briefs also work from disk', async () => {
      await page.goto(pathToFileURL(path.join(dir, 'sandbox.html')).href + '?page=radar-sources');
      await page.locator('li.pgx-radar-src').first().waitFor({ timeout: 15000 });
      eq(await page.locator('li.pgx-radar-src').count(), 5, 'sources');
      await page.goto(pathToFileURL(path.join(dir, 'sandbox.html')).href + '?page=radar-briefs');
      await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).waitFor({ timeout: 15000 });
      await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
      await waitBrief(page);
      assert((await page.locator('.pgx-radar-preview li').count()) >= 5, 'digest from the snapshot');
      await noErrors(page, 'file:// briefs and watchlist');
    });
  } finally {
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- the real server and radar engine, when the server modules start (no internet: nothing is refreshed) ----------
async function groupRealServer(browser) {
  let app = null;
  let dataDir = '';
  try {
    const { loadConfig } = await import(pathToFileURL(path.join(ROOT, 'server/lib/config.mjs')).href);
    const { createApp } = await import(pathToFileURL(path.join(ROOT, 'server/app.mjs')).href);
    dataDir = fs.mkdtempSync(path.join(TMP, 'pgx-radar-srv-'));
    const config = loadConfig({ root: ROOT, env: { ORACLE_ENV_FILE: path.join(dataDir, 'no-test.env'), ORACLE_DATA_DIR: dataDir, ORACLE_DIST: uiDist(), ORACLE_PORT: '0', ORACLE_SCHEDULER: '0', ORACLE_LOCAL_ADMIN: '1' }, argv: [] });
    app = await createApp(config, {});
    await app.start();
  } catch (e) {
    console.log(`\nReal Oracle server: skipped (${String((e && e.message) || e).split('\n')[0]})`);
    if (app) await app.stop().catch(() => {});
    if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
    return;
  }
  console.log('\nReal Oracle server and radar engine');
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.__logs = [];
  page.on('pageerror', (e) => page.__logs.push('pageerror: ' + e.message));
  const rrow = (name) => page.locator('li.pgx-radar-src', { hasText: name });
  try {
    await step('feed: live from the real server, honestly empty before the first refresh', async () => {
      await page.goto(`${base}/sandbox.html?page=radar`);
      await page.waitForFunction(() => document.querySelector('.pgx-radar-status') && !document.querySelector('[aria-busy=true]'));
      const t = await page.locator('.pgx-radar-status').innerText();
      assert(/Live from the server/i.test(t) && /has not collected any items yet/.test(t), 'status: ' + t);
      assert(/No radar items yet/.test(await page.locator('#pgx-app').innerText()), 'empty state');
      assert(await page.getByRole('button', { name: 'Refresh now' }).isVisible(), 'this computer is admin, so Refresh now is offered');
      await axeCheck(page, 'real server: empty live feed');
    });
    await step('watchlist: the real presets, grouped; switch, interval, add, duplicate and remove all work against the engine', async () => {
      await page.goto(`${base}/sandbox.html?page=radar-sources`);
      await page.locator('li.pgx-radar-src').first().waitFor({ timeout: 15000 });
      const n = await page.locator('li.pgx-radar-src').count();
      assert(n >= 20 && (await page.locator('.pgx-radar h3').count()) >= 3, `presets listed: ${n} sources`);
      eq(await page.locator('li.pgx-radar-src .btn--danger').count(), 0, 'no preset can be removed');
      const first = page.locator('li.pgx-radar-src').filter({ has: page.locator('select') }).first();
      const id = await first.getAttribute('data-id');
      await first.getByRole('switch').uncheck();
      await first.evaluate((e) => new Promise((r) => { const t = setInterval(() => { if (e.classList.contains('is-off')) { clearInterval(t); r(); } }, 30); }));
      await page.reload();
      await page.locator('li.pgx-radar-src').first().waitFor();
      assert(!(await page.locator(`li.pgx-radar-src[data-id="${id}"]`).getByRole('switch').isChecked()), 'the engine remembered it');
      await page.locator(`li.pgx-radar-src[data-id="${id}"]`).getByRole('switch').check();
      const sel = page.locator(`li.pgx-radar-src[data-id="${id}"] select`);
      await sel.selectOption('10080');
      await page.locator('.pgx-sr[role=status]', { hasText: 'will be checked weekly' }).waitFor({ state: 'attached' });
      await page.getByLabel('An RSS or Atom feed').check();
      await page.locator('#pgx-radar-f-feedurl').fill('https://example.com/e2e-feed.xml');
      await page.locator('#pgx-radar-f-name').fill('E2E feed');
      await page.locator('fieldset', { hasText: 'Topics' }).getByLabel('Market').check();
      await page.getByRole('button', { name: 'Add source' }).click();
      await rrow('E2E feed').waitFor();
      assert(await rrow('E2E feed').getByRole('button', { name: /Remove/ }).count(), 'own source can be removed');
      assert(/My sources/.test(await page.locator('.pgx-radar h3', { hasText: 'My sources' }).innerText()), 'goes to My sources');
      await page.getByLabel('An RSS or Atom feed').check();
      const preset = (await page.evaluate(() => PGX.core.get('api/radar/sources'))).sources.find((s) => s.kind === 'rss' && s.preset);
      await page.locator('#pgx-radar-f-feedurl').fill(preset.url);
      await page.locator('fieldset', { hasText: 'Topics' }).getByLabel('Market').check();
      await page.getByRole('button', { name: 'Add source' }).click();
      const err = page.locator('.pgx-radar-add .callout--red');
      await err.getByText(/already on the radar/).waitFor();
      assert(/Not added/i.test(await err.innerText()) && new RegExp(preset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await err.innerText()), 'the engine\'s own words, naming the preset, are shown: ' + (await err.innerText()));
      await axeCheck(page, 'real server: watchlist');
      await rrow('E2E feed').getByRole('button', { name: /Remove/ }).click();
      await page.locator('dialog.pgx-radar-dialog[open]').getByRole('button', { name: 'Remove source' }).click();
      await page.waitForFunction(() => ![...document.querySelectorAll('li.pgx-radar-src')].some((e) => e.textContent.includes('E2E feed')));
      await noErrors(page, 'real server watchlist');
    });
    await step('briefs: plain digest with no items says so against the real server', async () => {
      await page.goto(`${base}/sandbox.html?page=radar-briefs`);
      await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).waitFor({ timeout: 15000 });
      await page.getByRole('button', { name: 'Make a plain digest (no AI)' }).click();
      await page.locator('.pgx-radar-notes', { hasText: 'No items' }).waitFor();
      assert(/radar has no dated items yet/.test(await page.locator('.pgx-radar-notes').innerText()), 'honest empty brief');
    });
  } finally {
    await ctx.close();
    await app.stop().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

// ---------- main ----------
const staticSrv = await startStatic();
const fakeAi = await startFakeAi();
const browser = await chromium.launch({ channel: 'msedge' });
// PGX_E2E_ONLY=feed,live,extras,watch,briefs,file,server runs only those groups (handy while developing).
const only = (process.env.PGX_E2E_ONLY || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.includes(n);
try {
  console.log(`Sandbox ${staticSrv.url}; fake AI ${fakeAi.url}; stubbed modules: ${MISSING.join(', ') || 'none'}`);
  if (want('feed')) { const p = await feedSuite('static snapshot', openStatic(browser, staticSrv.url), false); await p.context().close(); }
  if (want('live')) { const p = await feedSuite('intercepted server mode', openLive(browser, staticSrv.url), true); await p.context().close(); }
  if (want('extras')) await groupFeedExtras(browser, staticSrv.url);
  if (want('watch')) await groupWatchlist(browser, staticSrv.url);
  if (want('briefs')) await groupBriefs(browser, staticSrv.url, fakeAi);
  if (want('file')) await groupFile(browser);
  if (want('server')) await groupRealServer(browser);
} finally {
  await browser.close();
  await staticSrv.close();
  await fakeAi.close();
}
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
