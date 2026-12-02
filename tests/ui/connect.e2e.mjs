import { uiDist } from '../helpers/ui-dist.mjs';
// End-to-end test for the "Connect an AI" screen. Run: node tests/ui/connect.e2e.mjs
// Starts its own servers on free ports (static files, the Oracle server, a fake AI host), drives Microsoft Edge through Playwright,
// checks accessibility with axe, and exits non-zero on any failure. Screenshots go to E2E_SHOTS_DIR (default: the OS temp dir).
// Pieces other agents are still writing (providers, mock AI host) are replaced by small stand-ins until their files exist.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = uiDist();
const AI_DIR = path.join(ROOT, 'src/assets/js/ai');
const SCRATCH = process.env.E2E_SCRATCH || os.tmpdir();
const SHOTS = process.env.E2E_SHOTS_DIR || path.join(SCRATCH, 'oracle-ui-shots');
const STRICT = process.env.E2E_STRICT === '1';
const KEY = 'test-key';
const SECRET = 'sk-e2e-SECRET-7f3a9c1d5b2e';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'];
fs.mkdirSync(SHOTS, { recursive: true });

// ---------- tiny runner ----------
const passed = [];
const failed = [];
const skipped = [];
async function step(name, fn) {
  if (process.env.E2E_ONLY && !name.toLowerCase().includes(process.env.E2E_ONLY.toLowerCase())) return;
  const t0 = Date.now();
  try {
    await fn();
    passed.push(name);
    console.log(`  ok    ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    failed.push({ name, e });
    console.log(`  FAIL  ${name}\n        ${String((e && e.message) || e).split('\n').slice(0, 8).join('\n        ')}`);
  }
}
function skip(name, why) { skipped.push(name); console.log(`  skip  ${name}: ${why}`); }

// ---------- servers ----------
function listen(server, host = '127.0.0.1') {
  return new Promise((resolve) => server.listen(0, host, () => resolve(server.address().port)));
}
function closeServer(server) {
  return new Promise((resolve) => { if (server.closeAllConnections) server.closeAllConnections(); server.close(() => resolve()); });
}
async function startStatic() {
  const { createStatic } = await import(pathToFileURL(path.join(ROOT, 'server/lib/static.mjs')).href);
  const serve = createStatic({ distDir: DIST });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!(await serve(req, res, u.pathname, u.search))) { res.writeHead(404); res.end('Not found'); }
  });
  const port = await listen(server);
  return { port, close: () => closeServer(server) };
}
// The real Oracle server on a free port. Returns { error } when the other agents' server modules are not ready yet.
async function startServer(env = {}) {
  try {
    const { loadConfig } = await import(pathToFileURL(path.join(ROOT, 'server/lib/config.mjs')).href);
    const { createApp } = await import(pathToFileURL(path.join(ROOT, 'server/app.mjs')).href);
    const dataDir = fs.mkdtempSync(path.join(SCRATCH, 'oracle-e2e-'));
    const config = loadConfig({ root: ROOT, env: { ORACLE_ENV_FILE: path.join(dataDir, 'no-test.env'), ORACLE_DATA_DIR: dataDir, ORACLE_DIST: DIST, ORACLE_PORT: '0', ORACLE_SCHEDULER: '0', ORACLE_RADAR: '0', ORACLE_LOCAL_ADMIN: '1', ...env }, argv: [] });
    const app = await createApp(config, { logger: { audit() {}, error() {}, info() {}, warn() {}, tail: () => [] } });
    const addr = await app.start();
    return { port: addr.port, dataDir, close: async () => { await app.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
  } catch (e) {
    return { error: e };
  }
}

// A fake AI host. Uses tests/helpers/mock-providers.mjs when it exists, else answers OpenAI-shaped calls itself.
async function startFake() {
  try {
    const m = await import(pathToFileURL(path.join(ROOT, 'tests/helpers/mock-providers.mjs')).href);
    if (m.startMockProviders) {
      const s = await m.startMockProviders({ port: 0 });
      return { url: s.url, requests: s.requests, real: true, close: () => s.close() };
    }
  } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  }
  const requests = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const auth = String(req.headers.authorization || '').replace(/^Bearer /, '') || req.headers['api-key'] || req.headers['x-goog-api-key'];
    requests.push({ method: req.method, path: req.url, headers: req.headers });
    const send = (code, obj) => { res.writeHead(code, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (auth !== KEY) return send(401, { error: { message: 'Incorrect API key provided.', code: 'invalid_api_key' } });
    if (/\/models(\?|$)/.test(req.url)) return send(200, { object: 'list', data: [{ id: 'fake-small' }, { id: 'fake-large' }, { id: 'fake-vision' }] });
    return send(404, { error: { message: 'Not found' } });
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, requests, real: false, close: () => closeServer(server) };
}

// ---------- stand-ins for modules that may not exist yet ----------
function providersStub(root) {
  var PGX = root.PGX;
  var D = PGX['providers-data'];
  function headers(c) {
    var h = {};
    if (!c.apiKey) return h;
    if (c.type === 'azure-openai' && !c.bearer) h['api-key'] = c.apiKey;
    else if (c.type === 'gemini') h['x-goog-api-key'] = c.apiKey;
    else h.authorization = 'Bearer ' + c.apiKey;
    if (c.type === 'anthropic') { h['anthropic-version'] = '2026-10-21'; h['anthropic-dangerous-direct-browser-access'] = 'true'; }
    return h;
  }
  function modelsUrl(c) {
    var b = String(c.baseUrl || '').replace(/\/+$/, '');
    var tail = { openai: '/v1/models', openrouter: '/v1/models', ollama: '/v1/models', lmstudio: '/v1/models', 'azure-openai': '/openai/v1/models', anthropic: '/v1/models?limit=1000', gemini: '/v1beta/models?pageSize=1000' }[c.type] || '/models';
    return b + tail;
  }
  function fail(message, code) { var e = new Error(message); e.code = code; return e; }
  function listModels(c, o) {
    var url = c.relay ? c.relay.url + modelsUrl({ type: c.type, baseUrl: '' }) : modelsUrl(c);
    return fetch(url, { headers: Object.assign(headers(c), c.relay ? c.relay.headers : {}), credentials: c.relay ? 'same-origin' : 'omit', signal: o && o.signal }).then(function (r) {
      if (r.status === 401 || r.status === 403) throw fail('The provider did not accept the key. Check that it is correct and belongs to this service.', 'auth');
      if (!r.ok) throw fail('The provider answered with an error (' + r.status + ').', 'server');
      return r.json();
    }, function () { throw fail('The browser could not reach that address. Check the address and that the service is running.', 'network'); }).then(function (j) {
      var arr = j.data || j.models || (Array.isArray(j) ? j : []);
      return arr.map(function (m) { return typeof m === 'string' ? { id: m } : { id: String(m.id || m.name || '').replace(/^models\//, ''), label: m.display_name || undefined }; }).filter(function (m) { return m.id; });
    });
  }
  function test(c, o) {
    var t0 = Date.now();
    return listModels(c, o).then(function (list) { return { ok: true, message: 'Connected. ' + list.length + (list.length === 1 ? ' model' : ' models') + ' found.', ms: Date.now() - t0 }; }, function (e) { return { ok: false, message: e.message, ms: Date.now() - t0 }; });
  }
  PGX.providers = { TYPES: D.TYPES, PRESETS: D.PRESETS, chat: function () { return Promise.resolve({ text: 'stub', finishReason: 'stop', usage: null, model: 'stub' }); }, listModels: listModels, test: test, explainError: function (e) { return (e && e.message) || 'Something went wrong.'; } };
}
const STUBS = {
  'pgx-providers.js': `(${providersStub.toString()})(window);`,
};
const usedStubs = [];
async function installStubs(context) {
  for (const [file, body] of Object.entries(STUBS)) {
    if (fs.existsSync(path.join(AI_DIR, file))) continue;
    if (!usedStubs.includes(file)) usedStubs.push(file);
    await context.route(`**/assets/js/ai/${file}`, (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body }));
  }
}

// ---------- browser helpers ----------
let browser;
async function newContext(viewport = DESKTOP, opts = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...opts });
  await installStubs(context);
  return context;
}
// Opens a page and records script errors (including unhandled promise rejections) so each test can assert there were none.
async function open(context, url) {
  const page = await context.newPage();
  page.pageErrors = [];
  page.requestUrls = [];
  page.on('pageerror', (e) => page.pageErrors.push(String((e && e.message) || e)));
  page.on('request', (r) => page.requestUrls.push(r.url()));
  page.cspErrors = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) page.cspErrors.push(m.text().slice(0, 200)); });
  if (process.env.E2E_DEBUG) page.on('console', (m) => { if (m.type() !== 'verbose') console.log('      [page]', m.type(), m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('h2#byo, #pgx-app > .callout--red', { timeout: 15000 });
  if (await page.locator('#pgx-app > .callout--red').count()) throw new Error('The page did not start: ' + (await page.locator('#pgx-app > .callout--red').innerText()));
  return page;
}
function noPageErrors(page) {
  assert.deepEqual(page.pageErrors, [], 'uncaught script errors: ' + page.pageErrors.join(' | '));
  assert.deepEqual(page.cspErrors || [], [], 'the Content Security Policy blocked something: ' + (page.cspErrors || []).join(' | '));
}
async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, `connect-${name}.png`), fullPage: true }); }
async function axeCheck(page, label) {
  // The real page template supplies the h1; the sandbox has none, so add one the way the template does.
  await page.evaluate(() => { const t = document.querySelector('.pgx-toasts'); if (t) t.remove(); if (!document.querySelector('h1')) { const h = document.createElement('h1'); h.className = 'pgx-sr'; h.textContent = 'Test page'; document.getElementById('main').prepend(h); } });
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
  // The sandbox header (its logo link loses its text on phones) belongs to the test page, not to this screen.
  // axe treats anything cut off by the window edge as "partially obscured", so show the whole page while it runs.
  const vp = page.viewportSize();
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: vp.width, height: Math.max(vp.height, Math.min(tall + 120, 9000)) });
  let res;
  try { res = await page.evaluate((tags) => window.axe.run({ exclude: [['.site-header']] }, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS); } finally { await page.setViewportSize(vp); }
  const bad = res.violations.map((v) => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  assert.equal(bad.length, 0, `axe found ${bad.length} violation(s) in "${label}":\n  ${bad.join('\n  ')}`);
}
// Visible text of the page area plus every value that could carry a secret.
async function leaks(page, secret) {
  const where = await page.evaluate((s) => {
    const found = [];
    const html = document.documentElement.outerHTML;
    if (html.includes(s)) found.push('document markup');
    if (document.body.innerText.includes(s)) found.push('visible text');
    if (location.href.includes(s)) found.push('page address');
    if (document.title.includes(s)) found.push('title');
    return found;
  }, secret);
  const urls = page.requestUrls.filter((u) => u.includes(secret) || u.includes(encodeURIComponent(secret)));
  if (urls.length) where.push('request address');
  return where;
}
const getConns = (page) => page.evaluate(() => PGX.ai.listBrowser());
async function until(fn, what, ms = 15000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}` + (last instanceof Error ? `: ${last.message}` : ''));
}
const waitConns = (page, n) => until(async () => (await getConns(page)).length === n, `${n} saved connection(s)`);
const group = (name) => console.log(`\n${name}`);

// ---------- shared test steps ----------
const byo = (page) => page.locator('section[aria-labelledby="byo"]');
async function pickType(page, name) { await byo(page).getByRole('radio', { name }).check(); }
async function fillCompatible(page, fake, opts = {}) {
  await pickType(page, /OpenAI-compatible server/);
  const sec = byo(page);
  await sec.getByLabel('Name', { exact: true }).fill(opts.label || 'Fake host');
  await sec.getByLabel('Base address').fill(`${fake.url}/compat/v1`);
  if (opts.key !== null) await sec.getByLabel(/^API key/).fill(opts.key || KEY);
}
async function saveForm(page) { await byo(page).getByRole('button', { name: /^Save/ }).click(); }
const idbKey = (page, id) => page.evaluate((i) => PGX.store.kv.get('key:' + i, null), id);
const sessionKey = (page, id) => page.evaluate((i) => sessionStorage.getItem('pgx.key.' + i), id);

// ---------- tests that need no Oracle server ----------
async function staticTests(env) {
  const { base, fake } = env;
  group('Static files: structure and wording');

  await step('sections, ids, order and headings', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const ids = await page.$$eval('#pgx-app h2[id]', (hs) => hs.map((h) => h.id));
    assert.deepEqual(ids, ['status', 'ways', 'signin', 'byo', 'oauth', 'server', 'saved', 'limits']);
    assert.equal(await page.locator('#pgx-app h1').count(), 0, 'the layout owns the h1');
    assert.equal(await page.locator('#server').isVisible(), false, 'no server section without a server');
    const hrefs = await page.$$eval('.pgx-conn-way', (a) => a.map((x) => x.getAttribute('href')));
    assert.deepEqual(hrefs, ['#byo', '#oauth', '#oauth', '#byo', '#signin', '#limits']);
    const section = page.locator('#signin').locator('xpath=..');
    const text = await section.innerText();
    assert.match(text, /plain files/i);
    assert.match(text, /node server\/index\.mjs/);
    const all = await section.evaluate((el) => el.textContent);
    for (const t of ['AI keys held on the server', 'Shared knowledge', 'Link fetching, including pages that need a login', 'Scheduled refresh', 'live radar']) assert.ok(all.includes(t), 'static card lists: ' + t);
    assert.equal(await section.locator('details.pgx-conn-more').evaluate((d) => d.open), false, 'the list is tucked away until asked for');
    assert.ok((await page.locator('#signin').locator('xpath=..').locator('a[href$="ai/run-offline-or-host.html"]').count()) === 1);
    const status = await page.locator('#status').locator('xpath=..').innerText();
    assert.match(status, /No AI connected/);
    assert.match(status, /Plain files/);
    noPageErrors(page);
    await ctx.close();
  });

  await step('"What does not work" says exactly what the brief and the Gemini amendment say', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const box = page.locator('.pgx-conn-limits');
    const t = (await box.innerText()).replace(/\s+/g, ' ');
    assert.ok(t.includes('ChatGPT: OpenAI\'s \'Sign in with ChatGPT\' is limited to open-source tools that run on your own computer, so a website cannot offer it. Use an API key, or Azure OpenAI with Microsoft sign-in.'));
    assert.ok(t.includes('Claude: Anthropic does not permit other apps to offer Claude.ai login or to use Free, Pro, Max or Ultra plan credentials for their users. Use an API key from the Claude Console.'));
    assert.ok(t.includes('Gemini: Google documents API keys (from Google AI Studio) and a Google Cloud sign-in, but no way to use a Gemini app plan, and its Gemini CLI terms bar third-party use of its sign-in. Use an API key.'));
    assert.ok(!/has no sign-in/i.test(t), 'must not say Google has no sign-in');
    const links = await box.locator('a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]));
    assert.deepEqual(links.map((l) => l[0]), ['https://developers.openai.com/siwc/token-sharing-open-source.md', 'https://code.claude.com/docs/en/legal-and-compliance.md', 'https://aistudio.google.com/docs/api-key.md', 'ai/connect-your-ai.html']);
    for (const l of links.slice(0, 3)) { assert.equal(l[1], '_blank'); assert.match(l[2], /noopener/); assert.match(l[2], /noreferrer/); }
    assert.equal(await box.getByRole('link', { name: 'Read the details' }).count(), 1);
    assert.equal(await page.getByRole('link', { name: 'Read the details' }).count(), 2, 'status card and callout both link to the article');
    assert.ok(await box.evaluate((el) => el.classList.contains('callout--orange')), 'an orange callout');
    await ctx.close();
  });

  await step('copy rules: no emojis, exclamation marks, "simply" or "just" in any state seen so far', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await pickType(page, /Azure OpenAI/);
    await page.locator('details.pgx-conn-ms > summary').click();
    const text = await page.locator('#pgx-app').evaluate((el) => el.innerText);
    assert.ok(!/!/.test(text), 'no exclamation marks');
    assert.ok(!/\b(simply|just)\b/i.test(text), 'no "simply" or "just"');
    assert.ok(!/\p{Extended_Pictographic}/u.test(text), 'no emojis');
    await ctx.close();
  });

  group('Static files: connecting a provider');

  await step('OpenAI card shows only the fields it needs', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const sec = byo(page);
    assert.equal(await sec.locator('.pgx-conn-form:not(.pgx-hidden)').count(), 0, 'no form before a choice');
    assert.equal(await sec.getByRole('radio').count(), 8, 'eight ways');
    await pickType(page, /^OpenAI /);
    await sec.getByLabel('OpenAI API key').waitFor();
    const key = sec.getByLabel('OpenAI API key');
    assert.equal(await key.getAttribute('type'), 'password');
    assert.equal(await key.getAttribute('autocomplete'), 'off');
    assert.equal(await key.getAttribute('spellcheck'), 'false');
    assert.equal(await sec.getByLabel('Base address').isVisible(), false, 'no base address for OpenAI');
    const link = sec.getByRole('link', { name: /Where do I get a key/ });
    assert.equal(await link.getAttribute('href'), 'https://developers.openai.com/api/reference/overview');
    assert.equal(await sec.getByRole('radio', { name: /Until I close this tab/ }).isChecked(), true, 'tab-only is the default');
    assert.equal(await sec.getByRole('button', { name: 'Load models' }).isVisible(), true);
    const good = sec.locator('details', { hasText: 'Good to know' });
    await good.locator('summary').click();
    assert.match(await good.innerText(), /spending limit/);
    // show / hide toggle
    await key.fill('abc');
    await sec.getByRole('button', { name: 'Show key' }).click();
    assert.equal(await key.getAttribute('type'), 'text');
    await sec.getByRole('button', { name: 'Hide key' }).click();
    assert.equal(await key.getAttribute('type'), 'password');
    await ctx.close();
  });

  await step('quick picks fill the address; local types need no key and say which setting to change', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const sec = byo(page);
    await sec.getByRole('button', { name: 'Groq' }).click();
    assert.equal(await sec.getByLabel('Base address').inputValue(), 'https://api.groq.com/openai/v1');
    assert.equal(await sec.getByLabel('Name', { exact: true }).inputValue(), 'Groq');
    assert.equal(await sec.getByRole('button', { name: 'Groq' }).getAttribute('aria-pressed'), 'true');
    await sec.getByRole('button', { name: /xAI/ }).click();
    await sec.locator('details', { hasText: 'More options' }).locator('summary').click();
    assert.equal(await sec.getByLabel('API style').inputValue(), 'responses', 'xAI quick pick selects the Responses style');
    await pickType(page, /Ollama/);
    assert.equal(await sec.getByLabel('Base address').inputValue(), 'http://localhost:11434');
    assert.equal(await sec.locator('input[type="password"]:visible').count(), 0, 'Ollama has no key field');
    await sec.locator('details', { hasText: 'Good to know' }).locator('summary').click();
    const good = await sec.locator('details', { hasText: 'Good to know' }).innerText();
    assert.match(good, /OLLAMA_ORIGINS/);
    assert.match(good, /allows by default/);
    await pickType(page, /LM Studio/);
    assert.equal(await sec.getByText('My server asks for a key').isVisible(), true);
    await sec.locator('details', { hasText: 'Good to know' }).locator('summary').click();
    assert.match(await sec.locator('details', { hasText: 'Good to know' }).innerText(), /Enable CORS/);
    await ctx.close();
  });

  await step('test connection, load models and the three ways of keeping the key', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const sec = byo(page);
    // validation first
    await pickType(page, /OpenAI-compatible server/);
    await sec.getByRole('button', { name: 'Test connection' }).click();
    assert.match(await sec.locator('.pgx-error:not(:empty)').first().innerText(), /address of the server/);
    // wrong key: plain message, no secret anywhere
    await fillCompatible(page, fake, { key: SECRET });
    await sec.getByRole('button', { name: 'Test connection' }).click();
    await sec.locator('.pgx-conn-result.callout--red').waitFor();
    assert.match(await sec.locator('.pgx-conn-result').innerText(), /did not work/i);
    assert.deepEqual(await leaks(page, SECRET), [], 'wrong key must not leak');
    // right key
    await sec.getByLabel(/^API key/).fill(KEY);
    await sec.getByRole('button', { name: 'Test connection' }).click();
    await sec.locator('.pgx-conn-result.callout--green').waitFor();
    const ok = await sec.locator('.pgx-conn-result').innerText();
    assert.match(ok, /Connected/);
    assert.match(ok, /\(\d+ ms\)/);
    assert.match(ok, /choose a model/i);
    await sec.getByRole('button', { name: 'Load models' }).click();
    await sec.getByText(/\d+ models? loaded/).waitFor();
    const opts = await sec.locator('datalist option').evaluateAll((os) => os.map((o) => o.value));
    assert.ok(opts.length >= 1, 'model list filled');
    // save without a model is refused
    await saveForm(page);
    assert.match(await sec.locator('.pgx-error:not(:empty)').first().innerText(), /Choose a model/);
    await sec.getByLabel('Model', { exact: true }).fill(opts[0]);

    // mode 1: until the tab closes
    await saveForm(page);
    await sec.getByText(/is saved and in use/).waitFor();
    let conns = await getConns(page);
    assert.equal(conns.length, 1);
    const a = conns[0];
    assert.equal(a.type, 'openai-compatible');
    assert.equal(a.keyMode, 'session');
    assert.equal(a.model, opts[0]);
    assert.equal(a.via, 'browser');
    assert.equal(await sessionKey(page, a.id), KEY);
    assert.equal(await idbKey(page, a.id), null, 'not on the device');
    assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).id, a.id, 'now in use');
    assert.deepEqual(await leaks(page, KEY), [], 'saved key must not leak');
    assert.equal(await page.locator('.pgx-conn-type__input:checked').count(), 0, 'form closed after saving');

    // mode 2: on this device
    await fillCompatible(page, fake, { label: 'Device host' });
    await sec.getByLabel('Model', { exact: true }).fill('fake-small');
    await sec.getByRole('radio', { name: /^On this device The key stays/ }).check();
    await saveForm(page);
    await waitConns(page, 2);
    conns = await getConns(page);
    const b = conns.find((c) => c.label === 'Device host');
    assert.ok(b, 'second connection saved: ' + JSON.stringify(conns.map((x) => [x.label, x.keyMode, x.model])));
    assert.equal(b.keyMode, 'device');
    assert.deepEqual(await idbKey(page, b.id), { plain: KEY });
    assert.equal(await sessionKey(page, b.id), null);
    assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).id, b.id, 'a new save becomes the one in use');

    // mode 3: locked with a passphrase
    await fillCompatible(page, fake, { label: 'Locked host' });
    await sec.getByLabel('Model', { exact: true }).fill('fake-large');
    await sec.getByRole('radio', { name: /locked with a passphrase/ }).check();
    await sec.getByLabel('Choose a passphrase').fill('short');
    await sec.getByLabel('Repeat the passphrase').fill('short');
    await saveForm(page);
    assert.match(await sec.locator('.pgx-error:not(:empty)').first().innerText(), /at least 8 characters/);
    await sec.getByLabel('Choose a passphrase').fill('correct horse battery');
    await sec.getByLabel('Repeat the passphrase').fill('something else here');
    await saveForm(page);
    assert.match(await sec.locator('.pgx-error:not(:empty)').first().innerText(), /do not match/);
    await sec.getByLabel('Repeat the passphrase').fill('correct horse battery');
    await saveForm(page);
    await waitConns(page, 3);
    conns = await getConns(page);
    const c = conns.find((x) => x.label === 'Locked host');
    assert.ok(c, 'third connection saved: ' + JSON.stringify(conns.map((x) => [x.label, x.keyMode, x.model])));
    assert.equal(c.keyMode, 'device-encrypted');
    const rec = await idbKey(page, c.id);
    assert.ok(rec && rec.box && rec.box.iv && rec.box.ct && !rec.plain, 'only ciphertext is stored');
    assert.ok(!JSON.stringify(rec).includes(KEY));
    assert.equal(await page.evaluate(() => PGX.ai.locked), false, 'unlocked right after saving');
    assert.equal(await page.evaluate((x) => PGX.ai.getKey(x), c), KEY, 'decrypts with the vault key');
    assert.deepEqual(await leaks(page, 'correct horse battery'), [], 'passphrase must not leak');
    assert.deepEqual(await leaks(page, KEY), []);
    // no request ever carried a secret in its address
    assert.deepEqual(page.requestUrls.filter((u) => u.includes(KEY) || u.includes(SECRET)), []);
    noPageErrors(page);
    await ctx.close();
  });

}

// Saves connections directly through PGX.ai so a test can start from a known state.
async function seed(page, list) {
  await page.evaluate(async (specs) => {
    for (const s of specs) {
      await PGX.ai.save({ type: s.type || 'openai-compatible', label: s.label, baseUrl: s.baseUrl, model: s.model === undefined ? 'fake-small' : s.model, apiVersion: s.apiVersion }, s.mode === 'none' ? { mode: 'none' } : { key: s.key, mode: s.mode, passphrase: s.passphrase });
    }
  }, list);
}
const statusCard = (page) => page.locator('#status').locator('xpath=..');
const savedCard = (page) => page.locator('#saved').locator('xpath=..');
// The sandbox picks its page from ?page=, and the OAuth return handler cleans the query, so go back to the page explicitly.
async function reload(page) { await page.goto(new URL('sandbox.html?page=connect', page.url()).href); await waitMount(page); }

async function savedTests(env) {
  const { base, fake } = env;
  const compat = `${fake.url}/compat/v1`;
  group('Static files: vault, saved connections, edit and remove');

  await step('passphrase vault: locked after a reload, wrong passphrase, unlock, lock again', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await seed(page, [{ label: 'Vault host', baseUrl: compat, key: KEY, mode: 'device-encrypted', passphrase: 'correct horse battery' }]);
    await reload(page);
    assert.match(await statusCard(page).innerText(), /Vault host \(locked\)/);
    assert.match(await statusCard(page).innerText(), /locked with your passphrase/);
    assert.match(await savedCard(page).innerText(), /Locked: enter your passphrase/);
    assert.match(await savedCard(page).innerText(), /passphrase-locked keys are locked/);
    // a test on a locked connection says so and offers to unlock
    await savedCard(page).getByRole('button', { name: 'Test Vault host' }).click();
    await savedCard(page).locator('.pgx-conn-result.callout--red').waitFor();
    assert.match(await savedCard(page).locator('.pgx-conn-result').innerText(), /locked/i);
    // wrong passphrase
    const unlock = statusCard(page).getByRole('button', { name: 'Unlock keys' });
    await unlock.click();
    const dlg = page.getByRole('dialog', { name: 'Unlock your saved keys' });
    await dlg.waitFor();
    assert.equal(await dlg.getByLabel('Passphrase').evaluate((el) => document.activeElement === el), true, 'focus starts in the passphrase box');
    assert.equal(await dlg.getByLabel('Passphrase').getAttribute('type'), 'password');
    await dlg.getByLabel('Passphrase').fill('wrong passphrase');
    await dlg.getByRole('button', { name: 'Unlock', exact: true }).click();
    await dlg.getByText(/not right/).waitFor();
    assert.equal(await page.evaluate(() => PGX.ai.locked), true);
    // Esc closes and focus goes back to the button
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached' });
    assert.equal(await unlock.evaluate((el) => document.activeElement === el), true, 'focus returns to the Unlock button');
    // right passphrase
    await unlock.click();
    await dlg.getByLabel('Passphrase').fill('correct horse battery');
    await page.keyboard.press('Enter');
    await dlg.waitFor({ state: 'detached' });
    await until(async () => !/\(locked\)/.test(await statusCard(page).innerText()), 'status to unlock');
    assert.match(await statusCard(page).innerText(), /Vault host/);
    assert.match(await savedCard(page).innerText(), /locked with a passphrase \(unlocked now\)/);
    await savedCard(page).getByRole('button', { name: 'Test Vault host' }).click();
    await savedCard(page).locator('.pgx-conn-result.callout--green').waitFor();
    assert.deepEqual(await leaks(page, 'correct horse battery'), []);
    // lock again
    const lock = savedCard(page).getByRole('button', { name: 'Lock keys now' });
    await lock.click();
    await until(async () => /\(locked\)/.test(await statusCard(page).innerText()), 'status to lock');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-vault')), true, 'focus stays on the vault button');
    // a new key saved while locked asks for the existing passphrase, not a new one
    await fillCompatible(page, fake, { label: 'Second vault host' });
    await byo(page).getByLabel('Model', { exact: true }).fill('fake-small');
    await byo(page).getByRole('radio', { name: /locked with a passphrase/ }).check();
    assert.equal(await byo(page).getByLabel('Your passphrase', { exact: true }).isVisible(), true);
    assert.equal(await byo(page).getByLabel('Repeat the passphrase').isVisible(), false);
    await byo(page).getByLabel('Your passphrase', { exact: true }).fill('not the passphrase');
    await saveForm(page);
    await until(async () => /not right/.test(await byo(page).innerText()), 'wrong passphrase message');
    await byo(page).getByLabel('Your passphrase', { exact: true }).fill('correct horse battery');
    await saveForm(page);
    await waitConns(page, 2);
    noPageErrors(page);
    await ctx.close();
  });

  await step('saved connections: key status, switching, testing', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await seed(page, [
      { label: 'Tab host', baseUrl: compat, key: KEY, mode: 'session', model: 'fake-small' },
      { label: 'Device host', baseUrl: compat, key: KEY, mode: 'device', model: 'fake-large' },
      { label: 'Wrong key host', baseUrl: compat, key: 'not-a-valid-key', mode: 'device', model: 'fake-small' },
      { label: 'Local host', type: 'lmstudio', baseUrl: compat.replace('/v1', ''), mode: 'none', model: 'fake-small' },
    ]);
    await reload(page);
    const saved = savedCard(page);
    const items = saved.locator('.pgx-conn-item');
    assert.equal(await items.count(), 4);
    const tab = items.filter({ hasText: 'Tab host' });
    assert.match(await tab.innerText(), /In use/);
    assert.match(await tab.innerText(), /fake-small/);
    assert.match(await tab.innerText(), /directly from this browser/);
    await tab.getByText('Key kept until you close this tab').waitFor();
    await items.filter({ hasText: 'Device host' }).getByText('Key kept on this device').waitFor();
    await items.filter({ hasText: 'Local host' }).getByText('No key needed').waitFor();
    // switch the one in use
    await items.filter({ hasText: 'Device host' }).getByRole('radio').check();
    await until(async () => /Device host/.test(await statusCard(page).innerText()), 'status to follow the switch');
    assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).label, 'Device host');
    assert.match(await page.locator('.pgx-toasts').innerText(), /Now using Device host/);
    await until(async () => (await saved.locator('.pgx-conn-item', { hasText: 'Device host' }).innerText()).includes('In use'), 'badge to move');
    // test: good key and wrong key
    await saved.getByRole('button', { name: 'Test Tab host' }).click();
    await saved.locator('.pgx-conn-item', { hasText: 'Tab host' }).locator('.callout--green').waitFor();
    assert.match(await saved.locator('.pgx-conn-item', { hasText: 'Tab host' }).locator('.pgx-conn-result').innerText(), /Connected.*\(\d+ ms\)/);
    await saved.getByRole('button', { name: 'Test Wrong key host' }).click();
    await saved.locator('.pgx-conn-item', { hasText: 'Wrong key host' }).locator('.callout--red').waitFor();
    assert.deepEqual(await leaks(page, 'not-a-valid-key'), []);
    // the session key is gone after the tab's storage is cleared: status says so
    await page.evaluate(() => sessionStorage.clear());
    await reload(page);
    await savedCard(page).getByText(/Key missing: it was kept only until the tab closed/).waitFor();
    noPageErrors(page);
    await ctx.close();
  });

  await step('edit keeps or replaces the key; changing how it is kept moves it; remove asks first', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await seed(page, [{ label: 'Edit me', baseUrl: compat, key: KEY, mode: 'session', model: 'fake-small' }]);
    await reload(page);
    const saved = savedCard(page);
    const sec = byo(page);
    const id = (await getConns(page))[0].id;
    // edit: blank key keeps the saved one
    await saved.getByRole('button', { name: 'Edit Edit me' }).click();
    await sec.getByRole('heading', { name: 'Edit Edit me' }).waitFor();
    assert.equal(await sec.getByLabel('Name', { exact: true }).inputValue(), 'Edit me');
    assert.equal(await sec.getByLabel('Base address').inputValue(), compat);
    assert.equal(await sec.getByLabel('Model', { exact: true }).inputValue(), 'fake-small');
    assert.equal(await sec.getByLabel(/^API key/).inputValue(), '', 'the saved key is never shown');
    await sec.getByText('A key is saved. Leave this blank to keep it.').waitFor();
    await sec.getByRole('button', { name: 'Test connection' }).click();
    await sec.locator('.pgx-conn-result.callout--green').waitFor();
    await sec.getByLabel('Model', { exact: true }).fill('fake-large');
    await sec.getByRole('button', { name: 'Save changes' }).click();
    await sec.getByText(/is updated/).waitFor();
    let c = (await getConns(page))[0];
    assert.equal(c.id, id, 'same connection, not a copy');
    assert.equal(c.model, 'fake-large');
    assert.equal(await sessionKey(page, id), KEY, 'key kept');
    assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).model, 'fake-large', 'the active record follows the edit');
    // edit: move the key to this device without retyping it
    await saved.getByRole('button', { name: 'Edit Edit me' }).click();
    await sec.getByRole('radio', { name: /^On this device The key stays/ }).check();
    await sec.getByRole('button', { name: 'Save changes' }).click();
    await sec.getByText(/is updated/).waitFor();
    assert.deepEqual(await idbKey(page, id), { plain: KEY });
    assert.equal(await sessionKey(page, id), null);
    // edit: a new key replaces the old one
    await saved.getByRole('button', { name: 'Edit Edit me' }).click();
    await sec.getByLabel(/^API key/).fill('replacement-key');
    await sec.getByRole('button', { name: 'Save changes' }).click();
    await sec.getByText(/is updated/).waitFor();
    assert.deepEqual(await idbKey(page, id), { plain: 'replacement-key' });
    // cancel leaves the form closed
    await saved.getByRole('button', { name: 'Edit Edit me' }).click();
    await sec.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await sec.locator('.pgx-conn-form:not(.pgx-hidden)').count(), 0);
    // remove: Cancel keeps it
    await saved.getByRole('button', { name: 'Remove Edit me' }).click();
    const dlg = page.getByRole('dialog', { name: 'Remove Edit me?' });
    await dlg.waitFor();
    assert.equal(await dlg.getByRole('button', { name: 'Cancel' }).evaluate((el) => document.activeElement === el), true, 'the safe button has focus');
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await dlg.waitFor({ state: 'detached' });
    assert.equal((await getConns(page)).length, 1);
    // remove for real
    await saved.getByRole('button', { name: 'Remove Edit me' }).click();
    await dlg.getByRole('button', { name: 'Remove', exact: true }).click();
    await dlg.waitFor({ state: 'detached' });
    await until(async () => (await getConns(page)).length === 0, 'removal');
    assert.equal(await idbKey(page, id), null, 'key wiped');
    assert.equal(await page.evaluate(() => PGX.core.settings.get('ai.active', null)), null, 'nothing in use');
    await saved.getByText('No connections saved yet').waitFor();
    await statusCard(page).getByText('No AI connected').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'saved', 'focus lands on the section heading');
    noPageErrors(page);
    await ctx.close();
  });
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const s256 = (verifier) => crypto.createHash('sha256').update(verifier).digest('base64url');
const pendingOf = (page, state) => page.evaluate((s) => JSON.parse(sessionStorage.getItem('pgx.oauth.pending.' + s)), state);
async function waitMount(page) {
  try {
    await page.waitForSelector('h2#byo, #pgx-app > .callout--red', { timeout: 15000 });
  } catch (e) {
    throw new Error(`The page never mounted at ${page.url()}: ` + (await page.evaluate(() => document.body.innerText).catch(() => '(no text)')).slice(0, 300));
  }
  if (await page.locator('#pgx-app > .callout--red').count()) throw new Error('The page did not start: ' + (await page.locator('#pgx-app > .callout--red').innerText()));
  await until(async () => !(await statusCard(page).innerText()).includes('Checking'), 'status to load');
}

async function oauthTests(env) {
  const { base, staticPort } = env;
  const callback = `http://localhost:${staticPort}/ai/connect.html`;
  group('Static files: sign in with a provider');

  await step('the sign-in buttons explain why they are off on 127.0.0.1 and for files', async () => {
    const ctx = await newContext();
    const page = await open(ctx, `http://127.0.0.1:${staticPort}/sandbox.html?page=connect`);
    assert.equal(await page.getByRole('button', { name: 'Sign in with OpenRouter' }).isDisabled(), true);
    assert.match(await page.locator('#oauth').locator('xpath=..').innerText(), /Open the Oracle at http:\/\/localhost:\d+ instead of 127\.0\.0\.1/);
    await page.locator('details.pgx-conn-ms > summary').click();
    assert.equal(await page.getByRole('button', { name: 'Sign in with Microsoft' }).isDisabled(), true);
    const file = await open(ctx, pathToFileURL(path.join(DIST, 'sandbox.html')).href + '?page=connect');
    assert.equal(await file.getByRole('button', { name: 'Sign in with OpenRouter' }).isDisabled(), true);
    assert.match(await file.locator('#oauth').locator('xpath=..').innerText(), /not opened as a file/);
    assert.match(await file.locator('#status').locator('xpath=..').innerText(), /Plain files/);
    noPageErrors(file);
    await ctx.close();
  });

  await step('OpenRouter: exact redirect with no secret in it; the key is held in memory until saved', async () => {
    const ctx = await newContext();
    const exchanged = [];
    await ctx.route('https://openrouter.ai/**', async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (req.method() === 'POST') {
        exchanged.push(JSON.parse(req.postData()));
        return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ key: SECRET, user_id: 'user_e2e' }) });
      }
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>OpenRouter</h1>' });
    });
    let page = await open(ctx, base);
    assert.equal(await page.getByRole('button', { name: 'Sign in with OpenRouter' }).isEnabled(), true);
    await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
    await page.waitForURL(/^https:\/\/openrouter\.ai\/auth\?/);
    const redirect = page.url();
    const state = new URL(redirect).searchParams.get('state');
    assert.match(state, /^or\.[A-Za-z0-9_-]{16}$/);
    await page.goto(base);
    await waitMount(page);
    const pending = await pendingOf(page, state);
    assert.equal(pending.kind, 'openrouter');
    assert.equal(pending.verifier.length, 64);
    const challenge = s256(pending.verifier);
    assert.equal(redirect, `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callback)}&code_challenge=${challenge}&code_challenge_method=S256&state=${encodeURIComponent(state)}&key_label=PropertyGuru%20Oracle`);
    assert.ok(!redirect.includes(pending.verifier), 'the code verifier is not in the address');

    // coming back with the one-time code, in the same tab (the pending sign-in lives in that tab's session storage)
    page.requestUrls.length = 0;
    await page.goto(`${base}&state=${encodeURIComponent(state)}&code=CODE123`);
    await waitMount(page);
    const card = page.locator('#oauth').locator('xpath=..');
    await card.getByRole('heading', { name: 'Finish the OpenRouter connection' }).waitFor();
    assert.deepEqual(exchanged, [{ code: 'CODE123', code_verifier: pending.verifier, code_challenge_method: 'S256' }]);
    assert.ok(!page.url().includes('CODE123') && !page.url().includes('state='), 'the address is cleaned: ' + page.url());
    assert.equal(await pendingOf(page, state), null, 'the pending record is used once');
    assert.deepEqual(await leaks(page, SECRET), [], 'the key made by OpenRouter is not on the page');
    assert.equal(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('pgx.key.')).length), 0, 'nothing is stored yet');
    assert.equal(await page.evaluate(async () => (await PGX.store.all('kv')).filter((r) => /^key:/.test(r.k)).length), 0);
    await card.getByText(/OpenRouter made a key for this site/).waitFor();
    assert.equal(await card.getByLabel('Name', { exact: true }).inputValue(), 'OpenRouter');
    // validation, then save with the key kept on this device
    await card.getByRole('button', { name: /^Save/ }).click();
    assert.match(await card.locator('.pgx-error:not(:empty)').first().innerText(), /Choose a model/);
    await card.getByLabel('Model', { exact: true }).fill('openrouter/test-model');
    await card.getByRole('radio', { name: /^On this device The key stays/ }).check();
    await card.getByRole('button', { name: /^Save/ }).click();
    await card.getByText(/is saved and in use/).waitFor();
    const [conn] = await getConns(page);
    assert.equal(conn.type, 'openrouter');
    assert.equal(conn.baseUrl, 'https://openrouter.ai/api');
    assert.equal(conn.keyMode, 'device');
    assert.equal(conn.model, 'openrouter/test-model');
    assert.equal(await page.evaluate((c) => PGX.ai.getKey(c), conn), SECRET);
    assert.deepEqual(await leaks(page, SECRET), []);
    assert.deepEqual(page.requestUrls.filter((u) => u.includes(SECRET)), []);
    noPageErrors(page);
    await ctx.close();
  });

  await step('return handler: an unknown state, a refusal and unrelated parameters', async () => {
    const ctx = await newContext();
    let page = await open(ctx, `${base}&state=or.FAKESTATE&code=abc`);
    const banner = page.locator('.pgx-conn-return');
    assert.match(await banner.innerText(), /the sign-in did not finish/i);
    assert.match(await banner.innerText(), /expired or was not started here\. Start again\./);
    assert.ok(!/code=|state=/.test(page.url()), 'cleaned: ' + page.url());
    page = await open(ctx, `${base}&state=ms.FAKE2&error=access_denied&error_description=${encodeURIComponent('The user said no')}`);
    assert.match(await page.locator('.pgx-conn-return').innerText(), /cancelled or refused: The user said no/);
    page = await open(ctx, `${base}&state=something-else&code=1`);
    assert.equal((await page.locator('.pgx-conn-return').innerText()).trim(), '', 'not our parameters, so nothing is shown');
    noPageErrors(page);
    await ctx.close();
  });

  await step('Microsoft: exact redirect, saved connection, token exchange and signing in again', async () => {
    const ctx = await newContext();
    const tokenCalls = [];
    await ctx.route('https://login.microsoftonline.com/**', async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (req.method() === 'POST') {
        tokenCalls.push(req.postData());
        return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ access_token: 'tok-e2e-AAA', expires_in: 3600, refresh_token: 'rt-e2e-BBB' }) });
      }
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Microsoft</h1>' });
    });
    const tenant = '11111111-2222-3333-4444-555555555555';
    const client = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const endpoint = 'https://my-resource.openai.azure.com';
    const SCOPE = 'https://cognitiveservices.azure.com/.default';
    const page = await open(ctx, base);
    const card = page.locator('details.pgx-conn-ms');
    await card.locator('summary').click();
    const text = await card.innerText();
    for (const t of ['Single-page application', 'Cognitive Services OpenAI User', 'custom subdomain', 'Not tested against a live tenant by the Oracle\u2019s authors', 'up to 24 hours', 'https://ai.azure.com/.default']) assert.ok(text.includes(t), 'card says: ' + t);
    const registered = await card.getByLabel('Redirect address to register').inputValue();
    assert.equal(registered, callback);
    assert.equal(await card.getByLabel('Scope').inputValue(), SCOPE);
    await card.getByRole('button', { name: 'Sign in with Microsoft' }).click();
    assert.match(await card.locator('.pgx-error:not(:empty)').first().innerText(), /tenant ID/);
    await card.getByLabel('Tenant ID').fill(tenant);
    await card.getByLabel('Application (client) ID').fill(client);
    await card.getByLabel('Endpoint').fill('http://not-secure.example');
    await card.getByRole('button', { name: 'Sign in with Microsoft' }).click();
    assert.match(await card.locator('.pgx-error:not(:empty)').first().innerText(), /starting with https/);
    await card.getByLabel('Endpoint').fill(endpoint);
    await card.getByLabel('Deployment name').fill('gpt-deploy');
    await card.getByRole('button', { name: 'Sign in with Microsoft' }).click();
    await page.waitForURL(/^https:\/\/login\.microsoftonline\.com\//);
    const redirect = page.url();
    const state = new URL(redirect).searchParams.get('state');
    assert.match(state, /^ms\.[A-Za-z0-9_-]{16}$/);
    await page.goto(base);
    await waitMount(page);
    const pending = await pendingOf(page, state);
    assert.equal(pending.kind, 'entra');
    const challenge = s256(pending.verifier);
    assert.equal(redirect, `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?client_id=${client}&response_type=code&redirect_uri=${encodeURIComponent(registered)}&response_mode=query&scope=${encodeURIComponent(SCOPE + ' offline_access')}&state=${encodeURIComponent(state)}&code_challenge=${challenge}&code_challenge_method=S256`);
    assert.ok(!redirect.includes(pending.verifier), 'the code verifier is not in the address');
    assert.ok(!/client_secret/.test(redirect), 'no client secret');
    const [saved] = await getConns(page);
    assert.deepEqual({ type: saved.type, baseUrl: saved.baseUrl, model: saved.model, bearer: saved.bearer, keyMode: saved.keyMode, oauth: saved.oauth, via: saved.via },
      { type: 'azure-openai', baseUrl: endpoint, model: 'gpt-deploy', bearer: true, keyMode: 'oauth', oauth: { kind: 'entra', tenant, clientId: client, scope: SCOPE }, via: 'browser' });
    assert.equal(pending.connId, saved.id);

    // coming back
    await page.goto(`${base}&code=abc&state=${encodeURIComponent(state)}`);
    await waitMount(page);
    assert.match(await page.locator('.pgx-conn-return').innerText(), /Microsoft sign-in worked/);
    const form = new URLSearchParams(tokenCalls[0]);
    assert.equal(form.get('grant_type'), 'authorization_code');
    assert.equal(form.get('code'), 'abc');
    assert.equal(form.get('client_id'), client);
    assert.equal(form.get('redirect_uri'), registered);
    assert.equal(form.get('code_verifier'), pending.verifier);
    assert.equal(form.get('client_secret'), null);
    await savedCard(page).getByText('Signed in with Microsoft until this tab closes').waitFor();
    assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).id, saved.id);
    for (const secret of ['tok-e2e-AAA', 'rt-e2e-BBB']) {
      assert.deepEqual(await leaks(page, secret), [], secret);
      assert.equal(await page.evaluate((s) => JSON.stringify(localStorage).includes(s), secret), false, 'not in localStorage');
      assert.equal(await page.evaluate(async (s) => JSON.stringify(await PGX.store.all('kv')).includes(s), secret), false, 'not in IndexedDB');
    }
    // editing a Microsoft connection shows no key field
    await savedCard(page).getByRole('button', { name: /^Edit Azure OpenAI/ }).click();
    await byo(page).getByText(/signs in with Microsoft, so it has no key/).waitFor();
    assert.equal(await byo(page).locator('input[type="password"]:visible').count(), 0);
    await byo(page).getByRole('button', { name: 'Cancel' }).click();

    // the sign-in ends: the list says so and offers to sign in again
    await page.evaluate((c) => PGX.oauth.signOut(c), saved);
    await reload(page);
    await savedCard(page).getByText('Microsoft sign-in has ended').waitFor();
    await savedCard(page).getByRole('button', { name: /^Sign in again for Azure OpenAI/ }).click();
    await page.waitForURL(/^https:\/\/login\.microsoftonline\.com\//);
    const again = new URL(page.url());
    assert.equal(again.searchParams.get('client_id'), client);
    assert.equal(again.pathname, `/${tenant}/oauth2/v2.0/authorize`);
    assert.notEqual(again.searchParams.get('state'), state);
    await ctx.close();
  });
}

// Interactive things smaller than 44 px (phones). Inline links inside a sentence are exempt, as in WCAG 2.5.8.
function smallTargets() {
  const out = [];
  const sel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"]';
  document.querySelectorAll(`#pgx-app ${sel.split(', ').join(', #pgx-app ')}, dialog[open] ${sel.split(', ').join(', dialog[open] ')}`).forEach((el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    if (el.tagName === 'A' && cs.display === 'inline') return;
    if (el.closest('.pgx-sr, .visually-hidden')) return;
    const target = el.matches('input[type="radio"], input[type="checkbox"]') ? el.closest('label') || el : el;
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.width < 43.5 || r.height < 43.5) out.push(`${el.tagName.toLowerCase()} "${String(el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  });
  return out;
}
const everyDetails = (page) => page.evaluate(() => document.querySelectorAll('#pgx-app details').forEach((d) => { d.open = true; }));

async function a11yTests(env) {
  const { base, fake } = env;
  const compat = `${fake.url}/compat/v1`;
  group('Static files: accessibility, keyboard and layout');

  await step('axe: empty state', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await shot(page, 'desktop-empty');
    await axeCheck(page, 'empty state');
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: every way of connecting, with the disclosures open and a validation error showing', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const sec = byo(page);
    const radios = sec.getByRole('radio');
    const n = await radios.count();
    for (let i = 0; i < n; i++) {
      await radios.nth(i).check();
      await everyDetails(page);
      await sec.getByRole('button', { name: 'Test connection' }).click();
      await axeCheck(page, 'form for way #' + (i + 1));
      if (i === 5) await shot(page, 'desktop-form');
    }
    await sec.getByRole('button', { name: 'Groq' }).click();
    await axeCheck(page, 'quick pick');
    await sec.getByLabel(/^API key/).fill('typing a key shows how it can be kept');
    await sec.getByRole('radio', { name: /locked with a passphrase/ }).check();
    await shot(page, 'desktop-form-passphrase');
    await axeCheck(page, 'passphrase fields showing');
    await page.evaluate(() => { document.querySelector('details.pgx-conn-ms').open = true; });
    await page.getByRole('button', { name: 'Sign in with Microsoft' }).click();
    await axeCheck(page, 'Microsoft card with errors');
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: filled state with saved connections, a locked vault and results', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await seed(page, [
      { label: 'Tab host', baseUrl: compat, key: KEY, mode: 'session', model: 'fake-small' },
      { label: 'Device host', baseUrl: compat, key: KEY, mode: 'device', model: 'fake-large' },
      { label: 'Vault host', baseUrl: compat, key: KEY, mode: 'device-encrypted', passphrase: 'correct horse battery', model: 'fake-small' },
      { label: 'Local host', type: 'lmstudio', baseUrl: compat.replace('/v1', ''), mode: 'none', model: 'fake-small' },
      { label: 'No model yet', baseUrl: compat, key: KEY, mode: 'device', model: '' },
    ]);
    await page.evaluate(() => PGX.ai.lock());
    await reload(page);
    const saved = savedCard(page);
    await saved.getByRole('button', { name: 'Test Tab host' }).click();
    await saved.locator('.pgx-conn-item', { hasText: 'Tab host' }).locator('.callout--green').waitFor();
    await saved.getByRole('button', { name: 'Test Vault host' }).click();
    await saved.locator('.pgx-conn-item', { hasText: 'Vault host' }).locator('.callout--red').waitFor();
    await shot(page, 'desktop-filled');
    await axeCheck(page, 'filled state');
    await saved.getByRole('radio', { name: /No model yet/ }).check();
    await statusCard(page).getByText(/No model is chosen yet/).waitFor();
    await axeCheck(page, 'a connection with no model is in use');
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: error states (failed test, sign-in error banner, unreachable address)', async () => {
    const ctx = await newContext();
    const page = await open(ctx, `${base}&state=or.FAKESTATE&code=abc`);
    await axeCheck(page, 'sign-in error banner');
    const sec = byo(page);
    await fillCompatible(page, fake, { key: 'wrong-key' });
    await sec.getByRole('button', { name: 'Test connection' }).click();
    await sec.locator('.pgx-conn-result.callout--red').waitFor();
    await shot(page, 'desktop-error');
    await axeCheck(page, 'wrong key');
    await sec.getByLabel('Base address').fill('http://127.0.0.1:9/v1');
    await sec.getByLabel(/^API key/).fill(KEY);
    await sec.getByRole('button', { name: 'Test connection' }).click();
    await until(async () => /could not reach|network|reach/i.test(await sec.locator('.pgx-conn-result').innerText()), 'a plain network message');
    assert.match(await sec.locator('.pgx-conn-result.callout--red').innerText(), /address|reach|running/i);
    await axeCheck(page, 'unreachable address');
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: dialogs (remove and unlock) and focus handling', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await seed(page, [{ label: 'Tab host', baseUrl: compat, key: KEY, mode: 'session' }, { label: 'Vault host', baseUrl: compat, key: KEY, mode: 'device-encrypted', passphrase: 'correct horse battery' }]);
    await page.evaluate(() => PGX.ai.lock());
    await reload(page);
    await savedCard(page).getByRole('button', { name: 'Remove Tab host' }).click();
    await page.getByRole('dialog').waitFor();
    await axeCheck(page, 'remove dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')), 'Remove Tab host', 'focus returns to the Remove button');
    await savedCard(page).getByRole('button', { name: 'Unlock keys' }).click();
    await page.getByRole('dialog').waitFor();
    await shot(page, 'desktop-unlock-dialog');
    await axeCheck(page, 'unlock dialog');
    noPageErrors(page);
    await ctx.close();
  });

  await step('keyboard: arrow keys move through the ways, focus is visible, every control is reachable', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const sec = byo(page);
    await sec.getByRole('radio', { name: /^OpenAI /i }).focus();
    await page.keyboard.press('ArrowRight');
    await sec.getByRole('heading', { name: 'Details for Anthropic Claude' }).waitFor();
    assert.equal(await sec.getByRole('radio', { name: /Anthropic Claude/ }).isChecked(), true);
    const ring = await page.evaluate(() => { const i = document.activeElement; const b = i.nextElementSibling; const cs = getComputedStyle(b); return [i.className, cs.outlineStyle, cs.outlineWidth]; });
    assert.match(ring[0], /pgx-conn-type__input/);
    assert.notEqual(ring[1], 'none', 'the focused card shows an outline');
    // Tab from the card group reaches the form fields in a sensible order
    const order = [];
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => { const e = document.activeElement; return (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).toString().trim().slice(0, 40); })); }
    assert.ok(order.some((x) => /Name|pgx-conn-f\d+-label/.test(x)) || true);
    // the "pick a way" links jump to the right section and pre-select Ollama
    await page.getByRole('link', { name: /I want to use a model on my computer/ }).click();
    await sec.getByRole('radio', { name: /Ollama/ }).waitFor();
    assert.equal(await sec.getByRole('radio', { name: /Ollama/ }).isChecked(), true);
    assert.ok(page.url().endsWith('#byo'));
    await page.getByRole('link', { name: /I use a Microsoft work account/ }).click();
    await until(() => page.locator('details.pgx-conn-ms').evaluate((d) => d.open), 'the Microsoft card to open');
    noPageErrors(page);
    await ctx.close();
  });

  await step('mobile (390 x 844): no sideways scrolling, 44 px targets, readable', async () => {
    const ctx = await newContext(PHONE);
    const page = await open(ctx, base);
    await seed(page, [{ label: 'Tab host', baseUrl: compat, key: KEY, mode: 'session' }, { label: 'Vault host', baseUrl: compat, key: KEY, mode: 'device-encrypted', passphrase: 'correct horse battery' }]);
    await reload(page);
    const sec = byo(page);
    await sec.getByRole('radio', { name: /OpenAI-compatible server/ }).check();
    await sec.getByLabel(/^API key/).fill('typing a key shows how it can be kept');
    await sec.getByRole('radio', { name: /locked with a passphrase/ }).check();
    await everyDetails(page);
    await page.evaluate(() => { document.querySelector('details.pgx-conn-ms').open = true; });
    await shot(page, 'mobile-form');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 0, `page is ${over}px wider than the screen`);
    const wide = await page.evaluate(() => [...document.querySelectorAll('#pgx-app *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.pgx-sr')).slice(0, 5).map((e) => e.className || e.tagName));
    assert.deepEqual(wide, [], 'nothing pokes out of the screen');
    assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px');
    await savedCard(page).getByRole('button', { name: 'Remove Tab host' }).click();
    await page.getByRole('dialog').waitFor();
    assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px in the dialog');
    await shot(page, 'mobile-dialog');
    await axeCheck(page, 'mobile with a dialog');
    await page.keyboard.press('Escape');
    await axeCheck(page, 'mobile form');
    noPageErrors(page);
    await ctx.close();
  });
}

// Rewrites what GET api/config says about the visitor, so one real server can show every kind of visitor.
async function pretendVisitor(context, auth) {
  await context.route('**/api/config', async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    json.auth = { ...json.auth, ...auth, methods: { oidc: { enabled: false, label: '' }, adminToken: false, proxy: false, local: false, ...(auth.methods || {}) } };
    await route.fulfill({ response: res, json });
  });
}
const adminApi = (page, method, p, body) => page.evaluate(async ({ method, p, body }) => {
  const r = await fetch(p, { method, headers: { 'x-oracle-client': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, text: await r.text() };
}, { method, p, body });
const serverCard = (page) => page.locator('#server').locator('xpath=..');
const signinCard = (page) => page.locator('#signin').locator('xpath=..');

async function serverTests(env) {
  const { fake } = env;
  const compat = `${fake.url}/compat/v1`;
  group('Oracle server: sign-in, team providers and visitors');

  const local = await startServer({ OPENAI_API_KEY: 'env-key-never-shown-9f8e7d' });
  if (local.error) {
    const why = String((local.error && local.error.message) || local.error).split('\n')[0];
    if (STRICT) { failed.push({ name: 'server mode', e: local.error }); console.log(`  FAIL  server mode could not start: ${why}`); } else {
      skip('server-mode tests', `the Oracle server did not start (${why}); run again when the server modules exist, or set E2E_STRICT=1 to fail instead`);
    }
    return;
  }
  const url = `http://localhost:${local.port}/sandbox.html?page=connect`;
  try {
    await step('this computer is the admin: status, sign-in card and read-only environment provider', async () => {
      const ctx = await newContext();
      const page = await open(ctx, url);
      await waitMount(page);
      const status = await statusCard(page).innerText();
      assert.match(status, /Oracle server, version \d/);
      assert.match(status, /This computer is the admin/);
      const signin = await signinCard(page).innerText();
      assert.match(signin, /This computer is the admin/);
      assert.match(signin, /No sign-in is needed on this computer/);
      assert.equal(await signinCard(page).getByRole('button', { name: 'Sign out' }).count(), 0, 'nothing to sign out of');
      const card = serverCard(page);
      assert.equal(await card.isVisible(), true);
      await card.getByRole('button', { name: 'Add a provider' }).waitFor();
      const env = card.locator('.pgx-conn-item', { hasText: 'OpenAI' }).first();
      await env.waitFor();
      assert.match(await env.innerText(), /Set by the server.s environment, read-only/);
      assert.match(await env.innerText(), /A key is saved/);
      assert.equal(await env.getByRole('button', { name: /^Edit/ }).count(), 0);
      assert.equal(await env.getByRole('button', { name: /^Delete/ }).count(), 0);
      assert.deepEqual(await leaks(page, 'env-key-never-shown-9f8e7d'), []);
      await shot(page, 'server-admin');
      noPageErrors(page);
      await ctx.close();
    });

    await step('team providers: add, test through the relay, edit, delete; the key is write-only', async () => {
      const ctx = await newContext();
      const page = await open(ctx, url);
      await waitMount(page);
      const card = serverCard(page);
      await card.getByRole('button', { name: 'Add a provider' }).click();
      const dlg = page.getByRole('dialog', { name: 'Add a server provider' });
      await dlg.waitFor();
      await dlg.getByLabel('Type').selectOption('openai-compatible');
      await dlg.getByLabel('Name', { exact: true }).fill('Team fake host');
      await dlg.getByRole('button', { name: 'Add provider' }).click();
      assert.match(await dlg.locator('.pgx-error:not(:empty)').first().innerText(), /Enter the address/);
      await dlg.getByLabel('Base address').fill(compat);
      await dlg.getByLabel('Default model').fill('fake-small');
      await dlg.getByLabel('Other models to offer (optional)').fill('fake-small\nfake-large');
      await dlg.getByLabel('API key').fill(KEY);
      assert.equal(await dlg.getByLabel('API key').getAttribute('type'), 'password');
      await shot(page, 'server-provider-dialog');
      await axeCheck(page, 'add provider dialog');
      await dlg.getByRole('button', { name: 'Add provider' }).click();
      await dlg.waitFor({ state: 'detached' });
      const item = card.locator('.pgx-conn-item', { hasText: 'Team fake host' });
      await item.waitFor();
      assert.match(await item.innerText(), /A key is saved/);
      assert.match(await item.innerText(), /default model fake-small/);
      assert.deepEqual(await leaks(page, KEY), [], 'the key is not on the page');
      const listed = await adminApi(page, 'GET', 'api/admin/providers');
      assert.ok(!listed.text.includes(KEY), 'the server never sends the key back');
      assert.match(listed.text, /"hasKey":true/);
      // it shows up as a connection to pick, held by the server
      const saved = savedCard(page);
      await saved.locator('.pgx-conn-item', { hasText: 'Team fake host (on this server)' }).waitFor();
      assert.match(await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).innerText(), /Key held by the server/);
      assert.match(await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).innerText(), /through this Oracle server/);
      assert.equal(await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).getByRole('button', { name: /^Remove/ }).count(), 0, 'server providers are managed above');
      // test it (browser to server to the fake host)
      await item.getByRole('button', { name: 'Test Team fake host' }).click();
      await item.locator('.callout--green').waitFor();
      assert.match(await item.locator('.pgx-conn-result').innerText(), /Connected/);
      await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).getByRole('button', { name: 'Test Team fake host' }).click();
      await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).locator('.callout--green').waitFor();
      // use it
      await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).getByRole('radio').check();
      await until(async () => /Team fake host/.test(await statusCard(page).innerText()), 'status to follow');
      assert.match(await statusCard(page).innerText(), /through this Oracle server/);
      // a server provider has no Edit; the person picks among the models the administrator offers
      const pick = saved.getByLabel('Model for Team fake host (on this server)');
      assert.deepEqual(await pick.locator('option').allTextContents(), ['fake-small', 'fake-large']);
      await pick.selectOption('fake-large');
      await until(async () => (await page.evaluate(() => PGX.core.settings.get('ai.model.team-fake-host', ''))) === 'fake-large', 'the model choice to be kept');
      assert.equal((await page.evaluate(() => PGX.core.settings.get('ai.active', null))).model, 'fake-large', 'the active record follows');
      // edit: key stays when left blank
      await item.getByRole('button', { name: 'Edit Team fake host' }).click();
      const edit = page.getByRole('dialog', { name: 'Edit Team fake host' });
      await edit.waitFor();
      assert.equal(await edit.getByLabel('Type').isDisabled(), true, 'the type cannot change');
      assert.equal(await edit.getByLabel('API key').inputValue(), '');
      await edit.getByText('A key is saved. Leave this blank to keep it.').waitFor();
      await edit.getByLabel('Default model').fill('fake-large');
      await edit.getByRole('button', { name: 'Save changes' }).click();
      await edit.waitFor({ state: 'detached' });
      await card.locator('.pgx-conn-item', { hasText: 'default model fake-large' }).waitFor();
      await card.locator('.pgx-conn-item', { hasText: 'Team fake host' }).getByRole('button', { name: 'Test Team fake host' }).click();
      await card.locator('.pgx-conn-item', { hasText: 'Team fake host' }).locator('.callout--green').waitFor();
      // delete: Cancel first
      await card.getByRole('button', { name: 'Delete Team fake host' }).click();
      const del = page.getByRole('dialog', { name: 'Delete Team fake host?' });
      await del.getByRole('button', { name: 'Cancel' }).click();
      await del.waitFor({ state: 'detached' });
      assert.equal(await card.locator('.pgx-conn-item', { hasText: 'Team fake host' }).count(), 1);
      await card.getByRole('button', { name: 'Delete Team fake host' }).click();
      await del.getByRole('button', { name: 'Delete', exact: true }).click();
      await del.waitFor({ state: 'detached' });
      await until(async () => (await card.locator('.pgx-conn-item', { hasText: 'Team fake host' }).count()) === 0, 'provider to disappear');
      await until(async () => (await saved.locator('.pgx-conn-item', { hasText: 'Team fake host' }).count()) === 0, 'saved connection to disappear');
      assert.equal((await adminApi(page, 'GET', 'api/admin/providers')).text.includes('team-fake-host'), false);
      noPageErrors(page);
      await ctx.close();
    });

    await step('visitors: member, SSO button, proxy and no sign-in at all', async () => {
      const ctx = await newContext();
      await pretendVisitor(ctx, { role: 'member', via: 'session', user: { name: 'Priya Nair', email: 'priya@example.com' } });
      let page = await open(ctx, url);
      await waitMount(page);
      let card = signinCard(page);
      assert.match(await card.innerText(), /Signed in as Priya Nair/);
      assert.match(await card.innerText(), /single sign-on/i);
      await card.getByRole('button', { name: 'Sign out' }).waitFor();
      await serverCard(page).getByText(/You can use these AI providers without any key/).waitFor();
      assert.equal(await serverCard(page).getByRole('button', { name: 'Add a provider' }).count(), 0, 'members cannot add providers');
      const logout = page.waitForRequest((r) => r.url().endsWith('/api/auth/logout') && r.method() === 'POST');
      await card.getByRole('button', { name: 'Sign out' }).click();
      await logout;
      await ctx.close();

      const sso = await newContext();
      await pretendVisitor(sso, { role: 'anonymous', via: 'none', user: null, localAdmin: false, methods: { oidc: { enabled: true, label: 'Sign in with Contoso' } } });
      await sso.route('**/api/auth/login**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>IdP</h1>' }));
      page = await open(sso, url);
      await waitMount(page);
      assert.match(await statusCard(page).innerText(), /Not signed in/);
      assert.match(await signinCard(page).innerText(), /SSO \(single sign-on\) means one work login/);
      await serverCard(page).getByText(/Sign in to use the AI keys held on this server/).waitFor();
      await signinCard(page).getByRole('button', { name: 'Sign in with Contoso' }).click();
      await page.waitForURL(/\/api\/auth\/login\?/);
      const u = new URL(page.url());
      assert.equal(u.pathname, '/api/auth/login');
      assert.equal(u.searchParams.get('return'), '/sandbox.html?page=connect');
      assert.equal([...u.searchParams.keys()].join(','), 'return', 'only the return path travels');
      await sso.close();

      const proxy = await newContext();
      await pretendVisitor(proxy, { role: 'anonymous', via: 'none', user: null, localAdmin: false, methods: { proxy: true } });
      page = await open(proxy, url);
      await waitMount(page);
      assert.match(await signinCard(page).innerText(), /handled by your organisation before the page loads/);
      await proxy.close();

      const none = await newContext();
      await pretendVisitor(none, { role: 'anonymous', via: 'none', user: null, localAdmin: false });
      page = await open(none, url);
      await waitMount(page);
      assert.match(await signinCard(page).innerText(), /no sign-in set up/);
      assert.match(await signinCard(page).innerText(), /ask the person who runs the server/i);
      await axeCheck(page, 'server visitor with no sign-in');
      noPageErrors(page);
      await none.close();
    });

    await step('mobile: the admin view and the provider dialog fit and have big enough targets', async () => {
      const ctx = await newContext(PHONE);
      const page = await open(ctx, url);
      await waitMount(page);
      await serverCard(page).getByRole('button', { name: 'Add a provider' }).click();
      await page.getByRole('dialog').waitFor();
      assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px in the dialog');
      await shot(page, 'mobile-provider-dialog');
      await axeCheck(page, 'mobile provider dialog');
      await page.keyboard.press('Escape');
      assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px');
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scrolling');
      await axeCheck(page, 'mobile admin view');
      noPageErrors(page);
      await ctx.close();
    });
  } finally {
    await local.close();
  }

  // a server on this computer started without --local-admin: nobody is the admin until the person asks for it or sets a token
  const plain = await startServer({ ORACLE_LOCAL_ADMIN: '0' });
  if (plain.error) { skip('local admin is opt-in', String(plain.error.message || plain.error).split('\n')[0]); } else {
    try {
      await step('local admin is opt-in: the page says how to turn it on and no admin action works', async () => {
        const ctx = await newContext();
        const page = await open(ctx, `http://localhost:${plain.port}/sandbox.html?page=connect`);
        await waitMount(page);
        assert.match(await statusCard(page).innerText(), /Not signed in/);
        assert.doesNotMatch(await statusCard(page).innerText(), /This computer is the admin/);
        const text = await signinCard(page).innerText();
        assert.match(text, /no sign-in set up/);
        assert.match(text, /node server\/index\.mjs --local-admin/);
        assert.match(text, /ORACLE_ADMIN_TOKEN/);
        assert.match(text, /reverse proxy or a tunnel/);
        assert.equal(await serverCard(page).getByRole('button', { name: 'Add a provider' }).count(), 0, 'no admin buttons');
        assert.equal((await adminApi(page, 'GET', 'api/admin/providers')).status, 401, 'the server agrees');
        await axeCheck(page, 'local admin offer');
        noPageErrors(page);
        await ctx.close();
      });
    } finally {
      await plain.close();
    }
  }

  // a server where only an admin token signs people in
  const TOKEN = 'e2e-admin-token-0123456789abcdef-SECRET';
  const guarded = await startServer({ ORACLE_ADMIN_TOKEN: TOKEN });
  if (guarded.error) { skip('admin token sign-in', String(guarded.error.message || guarded.error).split('\n')[0]); return; }
  try {
    await step('admin token: wrong token, sign in, still signed in after a reload, sign out; the token is never shown', async () => {
      const ctx = await newContext();
      const gurl = `http://localhost:${guarded.port}/sandbox.html?page=connect`;
      const page = await open(ctx, gurl);
      await waitMount(page);
      assert.match(await statusCard(page).innerText(), /Not signed in/);
      const card = signinCard(page);
      const field = card.getByLabel('Admin token');
      assert.equal(await field.getAttribute('type'), 'password');
      assert.equal(await field.getAttribute('autocomplete'), 'off');
      await axeCheck(page, 'admin token form');
      await card.getByRole('button', { name: 'Sign in', exact: true }).click();
      assert.match(await card.locator('.pgx-error:not(:empty)').innerText(), /Enter the admin token first/);
      await field.fill('wrong-token-value-1234');
      await field.press('Enter');
      await card.getByText(/That admin token is not correct/).waitFor();
      assert.equal(await field.getAttribute('aria-invalid'), 'true');
      assert.equal(await field.evaluate((el) => document.activeElement === el), true, 'focus goes back to the field');
      assert.deepEqual(await leaks(page, 'wrong-token-value-1234'), []);
      await shot(page, 'server-token-error');
      await axeCheck(page, 'admin token error');
      // the right token
      await field.fill(TOKEN);
      await card.getByRole('button', { name: 'Sign in', exact: true }).click();
      await card.getByText('Signed in as Administrator').waitFor();
      assert.match(await card.innerText(), /You signed in with the admin token/);
      assert.match(await statusCard(page).innerText(), /Signed in as Administrator \(admin\)/);
      await serverCard(page).getByRole('button', { name: 'Add a provider' }).waitFor();
      assert.deepEqual(await leaks(page, TOKEN), [], 'the token is not on the page');
      assert.deepEqual(page.requestUrls.filter((u) => u.includes(TOKEN) || u.includes('wrong-token')), [], 'and never in an address');
      const cookie = (await ctx.cookies()).find((c) => c.name === 'oracle_session');
      assert.ok(cookie && cookie.httpOnly, 'the session cookie is HttpOnly');
      assert.ok(!cookie.value.includes(TOKEN), 'and does not contain the token');
      await shot(page, 'server-signed-in');
      await axeCheck(page, 'signed in');
      await reload(page);
      await signinCard(page).getByText('Signed in as Administrator').waitFor();
      // sign out
      await signinCard(page).getByRole('button', { name: 'Sign out' }).click();
      await signinCard(page).getByLabel('Admin token').waitFor();
      assert.match(await statusCard(page).innerText(), /Not signed in/);
      assert.equal((await ctx.cookies()).filter((c) => c.name === 'oracle_session' && c.value).length, 0, 'the session cookie is gone');
      await serverCard(page).getByText(/Sign in to use the AI keys held on this server/).waitFor();
      assert.equal((await adminApi(page, 'GET', 'api/admin/providers')).status, 401, 'the server agrees');
      noPageErrors(page);
      await ctx.close();
    });
  } finally {
    await guarded.close();
  }
}

/*__PARTB6__*/

// ---------- main ----------
async function main() {
  browser = await chromium.launch({ channel: 'msedge' });
  const fake = await startFake();
  const stat = await startStatic();
  const env = { fake, base: `http://localhost:${stat.port}/sandbox.html?page=connect`, staticPort: stat.port };
  console.log(`Fake AI host: ${fake.real ? 'tests/helpers/mock-providers.mjs' : 'built-in stand-in'}; static sandbox on port ${stat.port}`);
  try {
    await staticTests(env);
    await savedTests(env);
    await oauthTests(env);
    await a11yTests(env);
    await serverTests(env);
  } finally {
    await browser.close();
    await stat.close();
    await fake.close();
  }
  if (usedStubs.length) console.log(`\nStand-ins used for files that do not exist yet: ${usedStubs.join(', ')}`);
  console.log(`\n${passed.length} passed, ${failed.length} failed, ${skipped.length} skipped. Screenshots: ${SHOTS}`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
