import { uiDist } from '../helpers/ui-dist.mjs';
// End-to-end test for the "Knowledge sources" screen. Run: node tests/ui/knowledge.e2e.mjs
// Starts its own servers on free ports (static files, the Oracle server, a small web host with pages to add as links), drives Microsoft Edge
// through Playwright, checks accessibility with axe, and exits non-zero on any failure.
// Screenshots go to E2E_SHOTS_DIR (default: the OS temp dir). E2E_ONLY=<part of a step name> runs matching steps; E2E_STRICT=1 makes a
// missing Oracle server a failure instead of a skip.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = uiDist();
const AI_DIR = path.join(ROOT, 'src/assets/js/ai');
const FIX = path.join(ROOT, 'tests/fixtures/ai');
const SCRATCH = process.env.E2E_SCRATCH || os.tmpdir();
const SHOTS = process.env.E2E_SHOTS_DIR || path.join(SCRATCH, 'oracle-ui-shots');
const STRICT = process.env.E2E_STRICT === '1';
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
const group = (name) => console.log(`\n${name}`);

// ---------- servers ----------
function listen(server, host = '127.0.0.1') { return new Promise((resolve) => server.listen(0, host, () => resolve(server.address().port))); }
function closeServer(server) { return new Promise((resolve) => { if (server.closeAllConnections) server.closeAllConnections(); server.close(() => resolve()); }); }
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
async function startServer(env = {}) {
  try {
    const { loadConfig } = await import(pathToFileURL(path.join(ROOT, 'server/lib/config.mjs')).href);
    const { createApp } = await import(pathToFileURL(path.join(ROOT, 'server/app.mjs')).href);
    const dataDir = fs.mkdtempSync(path.join(SCRATCH, 'oracle-e2e-'));
    const config = loadConfig({ root: ROOT, env: { ORACLE_ENV_FILE: path.join(dataDir, 'no-test.env'), ORACLE_DATA_DIR: dataDir, ORACLE_DIST: DIST, ORACLE_PORT: '0', ORACLE_SCHEDULER: '0', ORACLE_RADAR: '0', ORACLE_LOCAL_ADMIN: '1', ...env }, argv: [] });
    const app = await createApp(config, { logger: { audit() {}, error() {}, info() {}, warn() {}, tail: () => [] } });
    const addr = await app.start();
    return { port: addr.port, close: async () => { await app.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
  } catch (e) {
    return { error: e };
  }
}
// A small web host with pages to add as links. Its text can change between refreshes.
const RATES_TEXT = 'Alpha Bank offers a fixed home loan rate of 3.10 percent for twenty five years.';
async function startContent() {
  const state = { rates: RATES_TEXT, protectedToken: 'page-token-4f2a9c', hits: [] };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    state.hits.push({ path: u.pathname, authorization: req.headers.authorization || '' });
    const html = (code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', ...headers }); res.end(body); };
    const open = { 'access-control-allow-origin': '*' };
    if (u.pathname === '/rates.html') return html(200, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home loan rates</title></head><body><main><h1>Home loan rates</h1><p>${state.rates}</p></main></body></html>`, open);
    if (u.pathname === '/closed.html') return html(200, '<!doctype html><title>Closed page</title><main><p>This page does not let other sites read it, so a browser cannot add it.</p></main>');
    if (u.pathname === '/article.html') return html(200, '<!doctype html><html><head><meta charset="utf-8"><title>Clipping source</title></head><body><main><h1>Clipping source</h1><p>Fixed rate packages differ in lock-in length and early repayment fees.</p></main></body></html>');
    if (u.pathname === '/protected.html') {
      if (req.headers.authorization !== `Bearer ${state.protectedToken}`) return html(401, 'Sign in required');
      return html(200, '<!doctype html><title>Members page</title><main><h1>Members page</h1><p>Private mortgage broker commissions are listed here.</p></main>');
    }
    return html(404, 'Not found');
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, state, close: () => closeServer(server) };
}

// ---------- fixtures: real files when present, small generated ones otherwise ----------
function fixture(name, fallback) {
  const p = path.join(FIX, name);
  if (fs.existsSync(p)) return { name, buffer: fs.readFileSync(p), mimeType: '' };
  return fallback ? { name, buffer: Buffer.from(fallback), mimeType: '' } : null;
}
const NOTES = fixture('notes.md', '# Loan notes\n\nAlpha 3.10% and Beta 3.45%.\n\nภาษาไทย การกู้ซื้อบ้าน\n');
const RATES = fixture('rates.csv', 'Bank,Rate\nAlpha Bank,3.10%\nBeta Credit,3.45%\n');
const DOCX = fixture('loan-guide-textutil.docx');
const PPTX = fixture('deck.pptx');
const XLSX = fixture('rates.xlsx');
const PDF = fixture('edge-en.pdf');
const SCAN = fixture('scan-image-only.pdf');

// ---------- browser helpers ----------
let browser;
async function newContext(viewport = DESKTOP, opts = {}) { return browser.newContext({ viewport, acceptDownloads: true, ...opts }); }
async function open(context, url) {
  const page = await context.newPage();
  page.pageErrors = [];
  page.cspErrors = [];
  page.on('pageerror', (e) => page.pageErrors.push(String((e && e.message) || e)));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) page.cspErrors.push(m.text().slice(0, 200)); });
  if (process.env.E2E_DEBUG) page.on('console', (m) => { if (m.type() !== 'verbose') console.log('      [page]', m.type(), m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await waitMount(page);
  return page;
}
async function waitMount(page) {
  try {
    await page.waitForSelector('h2#sources, #pgx-app > .callout--red', { timeout: 15000 });
  } catch (e) {
    throw new Error(`The page never mounted at ${page.url()}: ` + (await page.evaluate(() => document.body.innerText).catch(() => '(no text)')).slice(0, 300));
  }
  if (await page.locator('#pgx-app > .callout--red').count()) throw new Error('The page did not start: ' + (await page.locator('#pgx-app > .callout--red').innerText()));
  await until(async () => (await page.locator('#sources').locator('xpath=..').locator('.pgx-skeleton').count()) === 0, 'the list to load');
}
function noPageErrors(page) {
  assert.deepEqual(page.pageErrors, [], 'uncaught script errors: ' + page.pageErrors.join(' | '));
  assert.deepEqual(page.cspErrors, [], 'the Content Security Policy blocked something: ' + page.cspErrors.join(' | '));
}
async function until(fn, what, ms = 15000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}` + (last instanceof Error ? `: ${last.message}` : ''));
}
async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, `knowledge-${name}.png`), fullPage: true }); }
async function axeCheck(page, label) {
  // The real page template supplies the h1; the sandbox has none, so add one the way the template does.
  await page.evaluate(() => { window.scrollTo(0, 0); const t = document.querySelector('.pgx-toasts'); if (t) t.remove(); if (!document.querySelector('h1')) { const h = document.createElement('h1'); h.className = 'pgx-sr'; h.textContent = 'Test page'; document.getElementById('main').prepend(h); } });
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
  // The sandbox header (its logo link loses its text on phones) belongs to the test page, not to this screen.
  // axe treats anything cut off by the window edge as "partially obscured", so show the whole page while it runs.
  const vp = page.viewportSize();
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: vp.width, height: Math.max(vp.height, Math.min(tall + 120, 9000)) });
  let res;
  try { res = await page.evaluate((tags) => window.axe.run({ exclude: [['.site-header']] }, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS); } finally { await page.setViewportSize(vp); }
  const bad = res.violations.map((v) => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' [' + n.any.concat(n.all).map((a) => a.message).join('; ').slice(0, 160) + ']').join(' | ')}`);
  assert.equal(bad.length, 0, `axe found ${bad.length} violation(s) in "${label}":\n  ${bad.join('\n  ')}`);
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
    const target = el.matches('input[type="radio"], input[type="checkbox"], input[type="file"]') ? el.closest('label') || el : el;
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.width < 43.5 || r.height < 43.5) out.push(`${el.tagName.toLowerCase()} "${String(el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  });
  return out;
}

// Where a secret shows up on the page: markup, visible text, address or title.
async function leaks(page, secret) {
  return page.evaluate((s) => {
    const found = [];
    if (document.documentElement.outerHTML.includes(s)) found.push('document markup');
    if (document.body.innerText.includes(s)) found.push('visible text');
    if (location.href.includes(s)) found.push('page address');
    if (document.title.includes(s)) found.push('title');
    return found;
  }, secret);
}

// ---------- helpers for this screen ----------
const addCard = (page) => page.locator('#add').locator('xpath=..');
const listCard = (page) => page.locator('#sources').locator('xpath=..');
const searchCard = (page) => page.locator('#search').locator('xpath=..');
const dataCard = (page) => page.locator('#data').locator('xpath=..');
const scopeCard = (page) => page.locator('#scope').locator('xpath=..');
const item = (page, title) => listCard(page).locator('.pgx-kn-item', { hasText: title });
const tab = (page, name) => addCard(page).getByRole('tab', { name });
const stored = (page) => page.evaluate(() => PGX.store.all('sources'));
const chunkCount = (page, id) => page.evaluate((i) => PGX.store.byIndex('chunks', 'sourceId', i).then((c) => c.length), id);
async function addText(page, title, text, tags) {
  await tab(page, 'Paste text').click();
  const panel = addCard(page).getByRole('tabpanel');
  await panel.getByLabel('Title', { exact: true }).fill(title);
  await panel.getByLabel('Text', { exact: true }).fill(text);
  if (tags) await panel.getByLabel('Tags (optional)').fill(tags);
  await panel.getByRole('button', { name: 'Add text' }).click();
  await panel.getByText(/was added/).waitFor();
}
async function addLink(page, url, opts = {}) {
  await tab(page, 'Link').click();
  const panel = addCard(page).getByRole('tabpanel');
  await panel.getByLabel('Web address').fill(url);
  if (opts.title) await panel.getByLabel('Title (optional)').fill(opts.title);
  if (opts.tags) await panel.getByLabel('Tags (optional)').fill(opts.tags);
  if (opts.schedule) await panel.getByLabel('Keep it up to date').selectOption(opts.schedule);
  await panel.getByRole('button', { name: 'Add link' }).click();
}
async function addFiles(page, files) {
  await tab(page, 'Files').click();
  await addCard(page).getByRole('tabpanel').locator('input[type="file"]').setInputFiles(files.map((f) => ({ name: f.name, mimeType: f.mimeType || '', buffer: f.buffer })));
}

// ---------- tests that need no Oracle server ----------
async function basicTests(env) {
  const { base, content } = env;
  group('In this browser: structure, text, files and links');

  await step('sections, tabs and the honest note about links', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const ids = await page.$$eval('#pgx-app h2[id]', (hs) => hs.map((h) => h.id));
    assert.deepEqual(ids, ['scope', 'add', 'sources', 'search', 'data']);
    assert.equal(await page.locator('#pgx-app h1').count(), 0);
    const tabs = addCard(page).getByRole('tab');
    assert.deepEqual(await tabs.allInnerTexts(), ['Link', 'Files', 'Paste text', 'Clipper']);
    assert.equal(await tab(page, 'Link').getAttribute('aria-selected'), 'true');
    for (const t of await tabs.all()) {
      const panelId = await t.getAttribute('aria-controls');
      assert.equal(await page.locator('#' + panelId).getAttribute('aria-labelledby'), await t.getAttribute('id'));
    }
    assert.equal(await addCard(page).getByRole('tabpanel').count(), 1, 'only the selected panel is in the tab order');
    await tab(page, 'Link').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await tab(page, 'Files').getAttribute('aria-selected'), 'true');
    assert.equal(await tab(page, 'Files').evaluate((el) => document.activeElement === el), true, 'focus follows the arrow keys');
    await page.keyboard.press('End');
    assert.equal(await tab(page, 'Clipper').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Home');
    assert.equal(await tab(page, 'Link').getAttribute('aria-selected'), 'true');
    const text = await addCard(page).innerText();
    assert.match(text, /A browser can read another site.s page only if that site allows it, and many sites do not/);
    assert.match(text, /run the Oracle server, which can fetch pages itself/);
    await tab(page, 'Files').click();
    assert.match(await addCard(page).getByRole('tabpanel').innerText(), /Accepted: PDF, Word \(\.docx\), PowerPoint \(\.pptx\), Excel \(\.xlsx\), web pages/);
    assert.match(await listCard(page).innerText(), /Nothing here yet/);
    assert.match(await scopeCard(page).innerText(), /In this browser\./);
    assert.match(await dataCard(page).innerText(), /Stored in this browser/);
    assert.match(await dataCard(page).innerText(), /never holds your AI keys/);
    noPageErrors(page);
    await ctx.close();
  });

  await step('paste text: validation, adding, the list row and its details', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await tab(page, 'Paste text').click();
    const panel = addCard(page).getByRole('tabpanel');
    await panel.getByRole('button', { name: 'Add text' }).click();
    assert.match(await panel.locator('.pgx-error:not(:empty)').first().innerText(), /Paste some text first/);
    await panel.getByLabel('Text', { exact: true }).fill('Valuation fee and legal fee are paid at completion. The processing fee is waived for refinancing.');
    assert.match(await panel.innerText(), /\d+ characters/);
    await panel.getByLabel('Where it came from (optional)').fill('not a web address');
    await panel.getByRole('button', { name: 'Add text' }).click();
    assert.match(await panel.locator('.pgx-error:not(:empty)').first().innerText(), /not a web address/);
    await panel.getByLabel('Where it came from (optional)').fill('');
    await addText(page, 'Fee schedule', 'Valuation fee and legal fee are paid at completion. The processing fee is waived for refinancing.', 'fees, singapore, fees');
    const row = item(page, 'Fee schedule');
    await row.waitFor();
    const t = await row.innerText();
    assert.match(t, /Pasted text/);
    assert.match(t, /Ready/);
    assert.match(t, /\d+ characters, 1 passage/);
    assert.match(t, /Checked just now/);
    assert.deepEqual(await row.locator('.pgx-kn-tag').allInnerTexts(), ['fees', 'singapore'], 'tags are trimmed and de-duplicated');
    assert.equal(await row.getByRole('button', { name: /^Refresh now/ }).count(), 0, 'pasted text cannot be refreshed');
    const title = row.getByRole('button', { name: 'Fee schedule', exact: true });
    assert.equal(await title.getAttribute('aria-expanded'), 'false');
    await title.click();
    assert.equal(await title.getAttribute('aria-expanded'), 'true');
    const details = await row.locator('dl').innerText();
    for (const w of ['Size', 'Text', 'Added', 'Tags']) assert.ok(details.includes(w), 'details show ' + w);
    const [src] = await stored(page);
    assert.equal(src.kind, 'text');
    assert.equal(src.scope, 'browser');
    assert.equal(src.status, 'ok');
    assert.ok(await chunkCount(page, src.id) >= 1);
    assert.equal((await panel.getByLabel('Title', { exact: true }).inputValue()), '', 'the form is cleared');
    await shot(page, 'text-added');
    noPageErrors(page);
    await ctx.close();
  });

  await step('files: several at once with a result for each, errors in plain words, drag and drop', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const png = { name: 'photo.png', buffer: Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(64)]) };
    const files = [NOTES, RATES, DOCX, PPTX, XLSX, PDF, SCAN, png].filter(Boolean);
    await tab(page, 'Files').click();
    await addCard(page).getByRole('tabpanel').getByLabel('Tags (optional)').fill('upload');
    await addFiles(page, files);
    const rows = addCard(page).locator('.pgx-kn-qrow');
    assert.equal(await rows.count(), files.length);
    await until(async () => (await rows.evaluateAll((r) => r.filter((x) => x.dataset.state === 'waiting' || x.dataset.state === 'reading').length)) === 0, 'every file to finish', 60000);
    const result = {};
    for (const r of await rows.all()) result[(await r.locator('.pgx-kn-qname').innerText()).split('\n')[0].trim()] = [await r.getAttribute('data-state'), await r.locator('.pgx-kn-qstatus').innerText()];
    for (const f of [NOTES, RATES, DOCX, PPTX, XLSX, PDF].filter(Boolean)) {
      const key = Object.keys(result).find((k) => k.startsWith(f.name));
      assert.equal(result[key][0], 'ok', `${f.name}: ${result[key][1]}`);
      assert.match(result[key][1], /Added as \d+ passages?/);
    }
    const pngKey = Object.keys(result).find((k) => k.startsWith('photo.png'));
    assert.equal(result[pngKey][0], 'error');
    assert.match(result[pngKey][1], /images are not supported/);
    if (SCAN) {
      const key = Object.keys(result).find((k) => k.startsWith('scan-image-only.pdf'));
      assert.equal(result[key][0], 'error', result[key][1]);
      assert.match(result[key][1], /No readable text was found|no selectable text/i);
      assert.match(result[key][1], /scan/i);
    }
    // the list now has one row per file that worked
    const good = [NOTES, RATES, DOCX, PPTX, XLSX, PDF].filter(Boolean).length;
    await until(async () => (await listCard(page).locator('.pgx-kn-item').count()) === good, 'the list to show the added files');
    assert.match(await item(page, 'Loan notes').innerText(), /File|notes\.md/);
    assert.deepEqual(await item(page, 'Loan notes').locator('.pgx-kn-tag').allInnerTexts(), ['upload']);
    await shot(page, 'files-added');
    // drag and drop
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['A dropped file about lock-in periods and early repayment fees.'], 'dropped.txt', { type: 'text/plain' }));
      const zone = document.querySelector('.pgx-kn-drop');
      zone.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
      window.__over = zone.classList.contains('is-over');
      zone.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    assert.equal(await page.evaluate(() => window.__over), true, 'the drop zone reacts while dragging');
    await item(page, 'dropped').waitFor();
    assert.ok((await stored(page)).some((s) => s.fileName === 'dropped.txt' && s.kind === 'file'));
    assert.equal(await page.locator('.pgx-kn-drop.is-over').count(), 0);
    noPageErrors(page);
    await ctx.close();
  });

  await step('links: adding, the schedule, and what happens when a site does not allow it', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    const panelFor = () => addCard(page).getByRole('tabpanel');
    await addLink(page, 'not a link');
    assert.match(await panelFor().locator('.pgx-error:not(:empty)').first().innerText(), /does not look like a web address/);
    await addLink(page, 'ftp://example.com/file');
    assert.match(await panelFor().locator('.pgx-error:not(:empty)').first().innerText(), /does not look like a web address/);
    await addLink(page, `${content.url}/rates.html`, { tags: 'rates', schedule: '60' });
    await panelFor().getByText(/was added as \d+ passages?/).waitFor();
    const row = item(page, 'Home loan rates');
    await row.waitFor();
    const text = await row.innerText();
    assert.match(text, /Link|rates\.html/);
    assert.match(text, /Ready/);
    assert.match(text, /Checked just now/);
    assert.match(text, /Next check in (1 h|60 min)/);
    assert.equal(await row.getByRole('link', { name: /rates\.html/ }).getAttribute('target'), '_blank');
    assert.match(await row.getByRole('link', { name: /rates\.html/ }).getAttribute('rel'), /noopener/);
    let [src] = await stored(page);
    assert.equal(src.kind, 'link');
    assert.deepEqual({ mode: src.refresh.mode, everyMin: src.refresh.everyMin }, { mode: 'auto', everyMin: 60 });
    assert.ok(src.nextDueAt);
    // inline schedule
    const sched = row.getByLabel('Refresh schedule for Home loan rates');
    assert.equal(await sched.inputValue(), '60');
    await sched.selectOption('1440');
    await until(async () => (await stored(page))[0].refresh.everyMin === 1440, 'the daily schedule to be saved');
    await listCard(page).getByLabel('Refresh schedule for Home loan rates').selectOption('manual');
    await until(async () => (await stored(page))[0].refresh.mode === 'manual', 'manual to be saved');
    await until(async () => !/Next check/.test(await item(page, 'Home loan rates').innerText()), 'the next check to disappear');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')), 'Refresh schedule for Home loan rates', 'focus stays on the schedule');
    // a site that does not allow other sites to read it
    await addLink(page, `${content.url}/closed.html`);
    const box = panelFor().locator('.callout--red');
    await box.waitFor();
    assert.match(await box.innerText(), /could not add the link/i);
    assert.match(await box.innerText(), /This browser was not allowed to read that page/);
    assert.equal((await stored(page)).length, 1, 'a failed link is not saved');
    await box.getByRole('button', { name: 'Use the clipper' }).click();
    assert.equal(await tab(page, 'Clipper').getAttribute('aria-selected'), 'true');
    await tab(page, 'Link').click();
    await addLink(page, `${content.url}/closed.html`);
    await panelFor().locator('.callout--red').getByRole('button', { name: 'Paste the text instead' }).click();
    assert.equal(await tab(page, 'Paste text').getAttribute('aria-selected'), 'true');
    noPageErrors(page);
    await ctx.close();
  });
}

async function readDownload(dl) {
  const chunks = [];
  for await (const c of await dl.createReadStream()) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

async function manageTests(env) {
  const { base, content, staticPort } = env;
  group('In this browser: refresh, history, edit, delete, search, backup and the clipper');

  await step('refresh and history: no change, new content, and the view dialog', async () => {
    content.state.rates = 'Alpha Bank offers a fixed home loan rate of 3.10 percent for twenty five years.';
    const ctx = await newContext();
    const page = await open(ctx, base);
    await addLink(page, `${content.url}/rates.html`);
    const row = item(page, 'Home loan rates');
    await row.waitFor();
    await row.getByRole('button', { name: 'Refresh now: Home loan rates' }).click();
    await page.locator('.pgx-toast', { hasText: 'Checked. Nothing has changed.' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')), 'Refresh now: Home loan rates', 'focus stays on the button after the list redraws');
    content.state.rates = 'Alpha Bank now offers 2.95 percent for the first two years. Beta Credit offers 3.45 percent.';
    await item(page, 'Home loan rates').getByRole('button', { name: 'Refresh now: Home loan rates' }).click();
    await page.locator('.pgx-toast', { hasText: 'New content found and re-indexed.' }).waitFor();
    const view = item(page, 'Home loan rates').getByRole('button', { name: 'View: Home loan rates' });
    await view.click();
    const dlg = page.getByRole('dialog', { name: 'Home loan rates' });
    await dlg.waitFor();
    assert.deepEqual(await dlg.locator('th').allInnerTexts(), ['When', 'Result', 'Size', 'Note']);
    const results = await dlg.locator('tbody tr td:nth-child(2)').allInnerTexts();
    assert.deepEqual(results, ['New content', 'No change', 'Added'], 'newest first');
    assert.match(await dlg.locator('tbody tr').first().innerText(), /New content found and re-indexed/);
    assert.match(await dlg.innerText(), /First passages/);
    assert.match(await dlg.locator('ol.pgx-kn-chunks').innerText(), /2\.95 percent/);
    assert.match(await dlg.innerText(), /The last 3 of at most 20, newest first/);
    await shot(page, 'view-dialog');
    await axeCheck(page, 'view dialog');
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached' });
    assert.equal(await view.evaluate((el) => document.activeElement === el), true, 'focus returns to View');
    noPageErrors(page);
    await ctx.close();
  });

  await step('edit and delete ask before they act and keep focus sensible', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await addText(page, 'Doc A', 'Alpha bravo charlie delta echo foxtrot.', 'one');
    await addText(page, 'Doc B', 'Golf hotel india juliet kilo lima.', 'two');
    await item(page, 'Doc B').waitFor();
    await item(page, 'Doc A').getByRole('button', { name: 'Edit: Doc A' }).click();
    const dlg = page.getByRole('dialog', { name: 'Edit Doc A' });
    await dlg.waitFor();
    await dlg.getByLabel('Title').fill('');
    await dlg.getByRole('button', { name: 'Save changes' }).click();
    assert.match(await dlg.locator('.pgx-error:not(:empty)').innerText(), /needs a title/);
    await dlg.getByLabel('Title').fill('Doc A renamed');
    await dlg.getByLabel('Tags').fill('one, renamed');
    await dlg.getByLabel('Notes (optional)').fill('Checked by Priya.');
    assert.equal(await dlg.getByLabel('Keep it up to date').count(), 0, 'text has no schedule');
    await dlg.getByRole('button', { name: 'Save changes' }).click();
    await dlg.waitFor({ state: 'detached' });
    const row = item(page, 'Doc A renamed');
    await row.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-act')), 'edit', 'focus returns to Edit');
    assert.deepEqual(await row.locator('.pgx-kn-tag').allInnerTexts(), ['one', 'renamed']);
    await row.getByRole('button', { name: 'Doc A renamed', exact: true }).click();
    assert.match(await row.locator('dl').innerText(), /Checked by Priya/);
    const a = (await stored(page)).find((s) => s.title === 'Doc A renamed');
    assert.equal(a.notes, 'Checked by Priya.');
    assert.equal(a.titleEdited, true);
    // delete: cancel first
    await item(page, 'Doc B').getByRole('button', { name: 'Delete: Doc B' }).click();
    const del = page.getByRole('dialog', { name: 'Delete Doc B?' });
    await del.waitFor();
    assert.match(await del.innerText(), /removed from search/);
    assert.equal(await del.getByRole('button', { name: 'Cancel' }).evaluate((el) => document.activeElement === el), true, 'the safe button has focus');
    await del.getByRole('button', { name: 'Cancel' }).click();
    await del.waitFor({ state: 'detached' });
    assert.equal(await item(page, 'Doc B').count(), 1);
    assert.equal(await item(page, 'Doc B').getByRole('button', { name: 'Delete: Doc B' }).evaluate((el) => document.activeElement === el), true, 'focus returns to Delete');
    const b = (await stored(page)).find((s) => s.title === 'Doc B');
    await item(page, 'Doc B').getByRole('button', { name: 'Delete: Doc B' }).click();
    await del.getByRole('button', { name: 'Delete', exact: true }).click();
    await del.waitFor({ state: 'detached' });
    await until(async () => (await item(page, 'Doc B').count()) === 0, 'the source to disappear');
    assert.equal(await chunkCount(page, b.id), 0, 'its passages are gone');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'sources', 'focus lands on the list heading');
    await searchCard(page).getByLabel('Question or keywords').fill('golf hotel');
    await searchCard(page).getByRole('button', { name: 'Search' }).click();
    await searchCard(page).getByText('No passages matched').waitFor();
    noPageErrors(page);
    await ctx.close();
  });

  await step('test search: typing, Enter, words in Thai and no match', async () => {
    content.state.rates = RATES_TEXT;
    const ctx = await newContext();
    const page = await open(ctx, base);
    await addFiles(page, [NOTES, RATES]);
    await until(async () => (await listCard(page).locator('.pgx-kn-item').count()) === 2, 'both files');
    await addLink(page, `${content.url}/rates.html`);
    await item(page, 'Home loan rates').waitFor();
    const q = searchCard(page).getByLabel('Question or keywords');
    await q.pressSequentially('fixed home loan rate', { delay: 30 });
    const hits = searchCard(page).locator('.pgx-kn-hitlist li');
    await hits.first().waitFor();
    assert.match(await hits.first().innerText(), /Home loan rates/);
    assert.match(await hits.first().innerText(), /fixed home loan rate/i);
    assert.equal(await hits.first().getByRole('link', { name: /Home loan rates/ }).getAttribute('href'), `${content.url}/rates.html`);
    assert.match(await searchCard(page).innerText(), /best \d+ (match|matches) in this browser/);
    await q.fill('การกู้ซื้อบ้าน');
    await q.press('Enter');
    await searchCard(page).locator('.pgx-kn-hitlist li', { hasText: 'Loan notes' }).waitFor();
    await q.fill('zzzqqq nothing like this');
    await searchCard(page).getByRole('button', { name: 'Search' }).click();
    await searchCard(page).getByText('No passages matched').waitFor();
    await q.fill('');
    await until(async () => (await searchCard(page).locator('.pgx-kn-hits').innerText()) === '', 'the results to clear');
    noPageErrors(page);
    await ctx.close();
  });

  await step('refresh all links', async () => {
    content.state.rates = RATES_TEXT;
    const ctx = await newContext();
    const page = await open(ctx, base);
    await addLink(page, `${content.url}/rates.html`, { title: 'Rates one' });
    await item(page, 'Rates one').waitFor();
    await addLink(page, `${content.url}/rates.html?copy=2`, { title: 'Rates two' });
    await item(page, 'Rates two').waitFor();
    await addText(page, 'Just text', 'Some text that is not a link at all.');
    const all = listCard(page).getByRole('button', { name: 'Refresh all links' });
    assert.match(await listCard(page).innerText(), /3 sources, 2 links/);
    await all.click();
    await page.locator('.pgx-toast', { hasText: /Checked 2 links: \d+ changed, 0 could not be read/ }).waitFor();
    assert.equal(await all.isEnabled(), true, 'the button is back');
    noPageErrors(page);
    await ctx.close();
  });

  await step('automatic checks: on arrival and every 5 minutes while the page is open, with the next time shown', async () => {
    const ctx = await newContext();
    const page = await ctx.newPage();
    page.pageErrors = [];
    page.cspErrors = [];
    page.on('pageerror', (e) => page.pageErrors.push(String(e.message)));
    await page.clock.install({ time: new Date('2026-12-02T09:00:00') });
    await page.goto(base);
    await waitMount(page);
    content.state.rates = 'Alpha Bank offers a fixed home loan rate of 3.10 percent for twenty five years.';
    await addLink(page, `${content.url}/rates.html`, { schedule: '60' });
    await item(page, 'Home loan rates').waitFor();
    const auto = listCard(page).locator('.pgx-kn-auto');
    await until(async () => /Automatic checks run while this page is open: last at .+, next at about .+\./.test(await auto.innerText()), 'the automatic check line');
    const before = await auto.innerText();
    // the site changes and the link falls due
    content.state.rates = 'Alpha Bank now offers 2.95 percent and a new green loan package for energy saving homes.';
    await page.evaluate(async () => { const [s] = await PGX.store.all('sources'); s.nextDueAt = new Date(Date.now() - 60000).toISOString(); await PGX.store.put('sources', s); });
    await page.clock.runFor('05:01');
    await until(async () => (await auto.innerText()) !== before, 'the line to show the new times');
    await until(async () => (await stored(page))[0].history.length >= 2, 'the due link to be refreshed', 20000);
    assert.equal((await stored(page))[0].history[0].changed, true, 'the new text was found');
    assert.match(await item(page, 'Home loan rates').innerText(), /Checked (just now|\d+ min ago)/);
    const next = await auto.innerText();
    assert.match(next, /last at 0?9:0[5-9]/, 'the last check moved on by about five minutes: ' + next);
    noPageErrors(page);
    await ctx.close();
  });

  await step('clipper: the bookmarklet points at this screen, the clipped page is offered, added or discarded', async () => {
    const ctx = await newContext(DESKTOP, { permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await open(ctx, base);
    await tab(page, 'Clipper').click();
    const panel = addCard(page).getByRole('tabpanel');
    const link = panel.getByRole('link', { name: 'Clip to Oracle' });
    const href = await link.getAttribute('href');
    assert.match(href, /^javascript:/);
    assert.equal(await link.getAttribute('draggable'), 'true');
    const code = decodeURIComponent(href.slice('javascript:'.length));
    assert.ok(code.includes(`http://localhost:${staticPort}/ai/knowledge.html`), 'the target is the knowledge page: ' + code.slice(0, 200));
    assert.ok(!code.includes('ai/knowledge/index.html'));
    await link.click();
    await page.locator('.pgx-toast', { hasText: 'Drag this button to your bookmarks bar' }).waitFor();
    assert.match(page.url(), /sandbox\.html/, 'selecting it does nothing here');
    await panel.getByRole('button', { name: 'Copy the bookmarklet' }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), href);
    assert.match(await panel.innerText(), /cannot drag with a keyboard/);
    // run the bookmarklet on another page, the way a browser would
    const source = await ctx.newPage();
    await source.goto(`${content.url}/article.html`);
    const opened = await source.evaluate((c) => { let got = null; window.open = (u, n) => { got = [u, n]; }; (0, eval)(c); return got; }, code);
    assert.equal(opened[0], `http://localhost:${staticPort}/ai/knowledge.html`);
    assert.match(opened[1], /^pgx-clip:/);
    const clip = JSON.parse(decodeURIComponent(opened[1].slice(9)));
    assert.equal(clip.u, `${content.url}/article.html`);
    assert.equal(clip.t, 'Clipping source');
    assert.match(clip.x, /Fixed rate packages differ/);
    // the window the bookmarklet opens: window.name carries the text
    const win = await ctx.newPage();
    await win.addInitScript((n) => { window.name = n; }, opened[1]);
    win.pageErrors = [];
    win.cspErrors = [];
    win.on('pageerror', (e) => win.pageErrors.push(String(e.message)));
    await win.goto(base);
    await waitMount(win);
    const card = win.locator('section.pgx-kn-clip');
    await card.waitFor();
    assert.match(await card.innerText(), /A page was clipped/);
    assert.match(await card.innerText(), /Fixed rate packages differ/);
    assert.match(await card.innerText(), new RegExp(clip.u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(await card.getByLabel('Title').inputValue(), 'Clipping source');
    assert.equal(await win.evaluate(() => document.activeElement && document.activeElement.id), 'pgx-kn-clip-h', 'focus goes to the clip card');
    assert.equal(await win.evaluate(() => window.name), '', 'the text is removed from window.name');
    await shot(win, 'clip-card');
    await axeCheck(win, 'clip card');
    await card.getByLabel('Title').fill('Fixed rate packages (clipped)');
    await card.getByRole('button', { name: 'Add this page' }).click();
    await item(win, 'Fixed rate packages (clipped)').waitFor();
    assert.equal(await win.locator('section.pgx-kn-clip').count(), 0);
    assert.match(await item(win, 'Fixed rate packages (clipped)').innerText(), /Clipped page/);
    const [saved] = await stored(win);
    assert.equal(saved.kind, 'clip');
    assert.equal(saved.url, `${content.url}/article.html`);
    // discard
    const win2 = await ctx.newPage();
    await win2.addInitScript((n) => { window.name = n; }, opened[1]);
    await win2.goto(base);
    await waitMount(win2);
    await win2.locator('section.pgx-kn-clip').getByRole('button', { name: 'Discard' }).click();
    await win2.locator('section.pgx-kn-clip').waitFor({ state: 'detached' });
    assert.equal((await stored(win2)).length, 1, 'nothing more was added');
    noPageErrors(win);
    await ctx.close();
  });

  await step('backup: export holds no keys; import asks first, restores sources and makes them searchable', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await page.evaluate(() => PGX.ai.save({ type: 'openai-compatible', label: 'Backup key host', baseUrl: 'http://127.0.0.1:1/v1', model: 'm' }, { key: 'test-key-in-backup-check', mode: 'device' }));
    await addText(page, 'Backup doc', 'The zebra crossing rule applies near every elementary school in the city.', 'backup');
    await addLink(page, `${content.url}/rates.html`, { title: 'Backup link' });
    await item(page, 'Backup link').waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), dataCard(page).getByRole('button', { name: 'Export backup' }).click()]);
    assert.match(dl.suggestedFilename(), /^oracle-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const text = await readDownload(dl);
    const json = JSON.parse(text);
    assert.equal(json.format, 'pgx-backup');
    assert.equal(json.sources.length, 2);
    assert.ok(json.chunks.length >= 2);
    assert.ok(!text.includes('test-key-in-backup-check') && !text.includes('connections'), 'no keys in a backup');
    await dataCard(page).getByText(/Backup made/i).waitFor();
    assert.match(await dataCard(page).innerText(), /2 sources.*0 chats.*0 reports/s);

    const other = await newContext();
    const fresh = await open(other, base);
    assert.equal((await stored(fresh)).length, 0);
    const input = dataCard(fresh).locator('input[type="file"]');
    await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
    await dataCard(fresh).getByText(/This file is not an Oracle backup/).waitFor();
    await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('this is not json at all') });
    await until(async () => (await dataCard(fresh).locator('.callout--red').count()) >= 1, 'a plain message for a wrong file');
    await input.setInputFiles({ name: 'oracle-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    const dlg = fresh.getByRole('dialog', { name: 'Import this backup?' });
    await dlg.waitFor();
    assert.match(await dlg.innerText(), /2 sources, 0 chats and 0 reports/);
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    assert.equal((await stored(fresh)).length, 0, 'cancel imports nothing');
    await input.setInputFiles({ name: 'oracle-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await dlg.getByRole('button', { name: 'Import', exact: true }).click();
    await fresh.waitForLoadState('load');
    await fresh.waitForSelector('h2#sources');
    await until(async () => (await fresh.locator('.pgx-kn-item').count()) === 2, 'the imported sources');
    assert.match(await fresh.locator('.callout', { hasText: 'Backup imported' }).first().innerText(), /Imported 2 sources, 0 chats and 0 reports/);
    await searchCard(fresh).getByLabel('Question or keywords').fill('zebra crossing rule');
    await searchCard(fresh).getByRole('button', { name: 'Search' }).click();
    await searchCard(fresh).locator('.pgx-kn-hitlist li', { hasText: 'Backup doc' }).waitFor();
    assert.equal(await fresh.evaluate(() => sessionStorage.getItem('pgx.kn.notice')), null, 'the notice shows once');
    await axeCheck(fresh, 'after an import');
    noPageErrors(page);
    await other.close();
    await ctx.close();
  });
}

// A list with one of everything: pasted text, a link, files, a link with a problem and a blocked link.
async function fillList(page, content) {
  content.state.rates = RATES_TEXT;
  await addText(page, 'Fee schedule', 'Valuation fee and legal fee are paid at completion.', 'fees');
  await addLink(page, `${content.url}/rates.html`, { tags: 'rates', schedule: '60' });
  await item(page, 'Home loan rates').waitFor();
  await addLink(page, `${content.url}/rates.html?b=1`, { title: 'Members page' });
  await item(page, 'Members page').waitFor();
  await addFiles(page, [NOTES, RATES].filter(Boolean));
  await until(async () => (await listCard(page).locator('.pgx-kn-item').count()) === 3 + [NOTES, RATES].filter(Boolean).length, 'the list to fill');
  await page.evaluate(async () => {
    const all = await PGX.store.all('sources');
    const a = all.find((s) => s.title === 'Home loan rates');
    a.status = 'error';
    a.error = 'The page answered with an error (500). The Oracle will try again at the next check.';
    const b = all.find((s) => s.title === 'Members page');
    b.status = 'blocked';
    b.error = 'This page needs you to sign in. Use the clipper while signed in, or add it on the server with credentials.';
    await PGX.store.putMany('sources', [a, b]);
  });
  await page.goto(page.url());
  await waitMount(page);
}

async function a11yTests(env) {
  const { base, content } = env;
  group('In this browser: accessibility and layout');

  await step('axe: empty state, with every way of adding open', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await shot(page, 'desktop-empty');
    for (const name of ['Link', 'Files', 'Paste text', 'Clipper']) {
      await tab(page, name).click();
      await axeCheck(page, `empty state, ${name} tab`);
    }
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: filled state with every kind of source, a problem and a blocked link, details open', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await fillList(page, content);
    const problem = item(page, 'Home loan rates');
    assert.match(await problem.innerText(), /Problem/);
    assert.match(await problem.innerText(), /The page answered with an error \(500\)/);
    assert.match(await item(page, 'Members page').innerText(), /Blocked/);
    assert.match(await item(page, 'Members page').innerText(), /needs you to sign in/);
    await item(page, 'Fee schedule').getByRole('button', { name: 'Fee schedule', exact: true }).click();
    await problem.getByRole('button', { name: 'Home loan rates', exact: true }).click();
    await shot(page, 'desktop-filled');
    await axeCheck(page, 'filled state');
    await searchCard(page).getByLabel('Question or keywords').fill('valuation fee');
    await searchCard(page).locator('.pgx-kn-hitlist li').first().waitFor();
    await axeCheck(page, 'filled state with search results');
    noPageErrors(page);
    await ctx.close();
  });

  await step('axe: error states (bad input, a site that refuses, files that cannot be read) and dialogs', async () => {
    const ctx = await newContext();
    const page = await open(ctx, base);
    await addLink(page, 'nope');
    await axeCheck(page, 'a validation error on the link form');
    await addLink(page, `${content.url}/closed.html`);
    await addCard(page).locator('.callout--red').waitFor();
    await shot(page, 'desktop-link-error');
    await axeCheck(page, 'a link a browser cannot read');
    await addFiles(page, [{ name: 'photo.png', buffer: Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(64)]) }, NOTES]);
    await until(async () => (await addCard(page).locator('.pgx-kn-qrow[data-state="error"]').count()) === 1 && (await addCard(page).locator('.pgx-kn-qrow[data-state="ok"]').count()) === 1, 'the file results');
    await axeCheck(page, 'file results with an error');
    await item(page, 'Loan notes').getByRole('button', { name: 'Edit: Loan notes' }).click();
    await page.getByRole('dialog').waitFor();
    await axeCheck(page, 'edit dialog');
    await page.keyboard.press('Escape');
    await item(page, 'Loan notes').getByRole('button', { name: 'Delete: Loan notes' }).click();
    await page.getByRole('dialog').waitFor();
    await axeCheck(page, 'delete dialog');
    await page.keyboard.press('Escape');
    await item(page, 'Loan notes').getByRole('button', { name: 'View: Loan notes' }).click();
    await page.getByRole('dialog').waitFor();
    await axeCheck(page, 'view dialog');
    noPageErrors(page);
    await ctx.close();
  });

  await step('mobile (390 x 844): no sideways scrolling, 44 px targets, axe, dialogs', async () => {
    const ctx = await newContext(PHONE);
    const page = await open(ctx, base);
    await fillList(page, content);
    await item(page, 'Fee schedule').getByRole('button', { name: 'Fee schedule', exact: true }).click();
    await tab(page, 'Files').click();
    await shot(page, 'mobile-filled');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scrolling');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#pgx-app *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('.pgx-sr')).slice(0, 5).map((e) => e.className || e.tagName)), [], 'nothing pokes out of the screen');
    assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px');
    for (const name of ['Link', 'Paste text', 'Clipper']) {
      await tab(page, name).click();
      assert.deepEqual(await page.evaluate(smallTargets), [], `targets under 44 px on the ${name} tab`);
    }
    await axeCheck(page, 'mobile filled state');
    await item(page, 'Fee schedule').getByRole('button', { name: 'Edit: Fee schedule' }).click();
    await page.getByRole('dialog').waitFor();
    assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px in the edit dialog');
    await shot(page, 'mobile-edit-dialog');
    await axeCheck(page, 'mobile edit dialog');
    await page.keyboard.press('Escape');
    await item(page, 'Fee schedule').getByRole('button', { name: 'View: Fee schedule' }).click();
    await page.getByRole('dialog').waitFor();
    assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px in the view dialog');
    await axeCheck(page, 'mobile view dialog');
    noPageErrors(page);
    await ctx.close();
  });
}

async function sharedTests(env) {
  const { content } = env;
  group('Oracle server: shared knowledge');
  const srv = await startServer({});
  if (srv.error) {
    const why = String((srv.error && srv.error.message) || srv.error).split('\n')[0];
    if (STRICT) { failed.push({ name: 'server mode', e: srv.error }); console.log(`  FAIL  server mode could not start: ${why}`); } else skip('shared knowledge', `the Oracle server did not start (${why}); set E2E_STRICT=1 to fail instead`);
    return;
  }
  const url = `http://localhost:${srv.port}/sandbox.html?page=knowledge`;
  const api = (page, method, p, body) => page.evaluate(async ({ method, p, body }) => {
    const r = await fetch(p, { method, headers: { 'x-oracle-client': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, text: await r.text() };
  }, { method, p, body });
  try {
    await step('shared scope: switch, add text, file and link, logins for protected links, refresh, search, delete', async () => {
      content.state.rates = RATES_TEXT;
      const ctx = await newContext();
      const page = await open(ctx, url);
      const scope = scopeCard(page);
      assert.equal(await scope.getByRole('radio', { name: 'In this browser' }).isChecked(), true);
      assert.equal(await dataCard(page).isVisible(), true);
      await scope.getByRole('radio', { name: 'Shared on the server' }).check();
      await scope.getByText(/Kept on the Oracle server/).waitFor();
      assert.equal(await dataCard(page).isVisible(), false, 'backups are for this browser only');
      assert.equal(await page.evaluate(() => PGX.core.settings.get('kn.scope', '')), 'shared');
      assert.match(await addCard(page).innerText(), /The server fetches the page for you/);
      // text, file
      await addText(page, 'Shared note', 'The zebra crossing rule applies near every elementary school.', 'team');
      await item(page, 'Shared note').waitFor();
      assert.match((await api(page, 'GET', 'api/knowledge/sources')).text, /Shared note/);
      await addFiles(page, [NOTES]);
      await item(page, 'Loan notes').waitFor();
      // a protected page without its login: added, with the reason
      await addLink(page, `${content.url}/protected.html`, { title: 'Members page' });
      await addCard(page).getByText(/Added with a problem/).waitFor();
      const members = item(page, 'Members page');
      await members.waitFor();
      assert.match(await members.innerText(), /Blocked|Problem/);
      // add the login by editing, then refresh
      await members.getByRole('button', { name: 'Edit: Members page' }).click();
      const dlg = page.getByRole('dialog', { name: 'Edit Members page' });
      await dlg.locator('summary', { hasText: 'Login for this link' }).click();
      await dlg.getByLabel('Sign-in method').selectOption('bearer');
      await dlg.getByRole('button', { name: 'Save changes' }).click();
      assert.match(await dlg.locator('.pgx-error:not(:empty)').innerText(), /Fill in "Access token"/);
      await dlg.getByLabel('Access token').fill(content.state.protectedToken);
      assert.equal(await dlg.getByLabel('Access token').getAttribute('type'), 'password');
      await dlg.getByRole('button', { name: 'Save changes' }).click();
      await dlg.waitFor({ state: 'detached' });
      await item(page, 'Members page').getByRole('button', { name: 'Refresh now: Members page' }).click();
      await page.locator('.pgx-toast', { hasText: /New content found|Checked/ }).waitFor();
      await until(async () => /Ready/.test(await item(page, 'Members page').innerText()), 'the protected page to be read');
      const list = (await api(page, 'GET', 'api/knowledge/sources')).text;
      assert.ok(!list.includes(content.state.protectedToken), 'the server never sends the token back');
      assert.match(list, /"authType":"bearer"/);
      assert.deepEqual(await leaks(page, content.state.protectedToken), [], 'the token is not on the page');
      await item(page, 'Members page').getByRole('button', { name: 'Members page', exact: true }).click();
      assert.match(await item(page, 'Members page').locator('dl').innerText(), /Login\s*An access token \(Bearer\)/);
      assert.ok(content.state.hits.some((h) => h.path === '/protected.html' && h.authorization === `Bearer ${content.state.protectedToken}`), 'the server sent the login');
      // the saved login is described, kept by default, and can be removed
      await item(page, 'Members page').getByRole('button', { name: 'Edit: Members page' }).click();
      assert.match(await dlg.innerText(), /A login is saved: An access token \(Bearer\)\. The secret is never shown/);
      assert.equal(await dlg.getByLabel('Sign-in method').inputValue(), 'keep');
      await dlg.getByLabel('Sign-in method').selectOption('none');
      await dlg.getByRole('button', { name: 'Save changes' }).click();
      await dlg.waitFor({ state: 'detached' });
      assert.match((await api(page, 'GET', 'api/knowledge/sources')).text, /"authType":"none"/);
      // a login typed while adding
      await addLink(page, `${content.url}/protected.html?second=1`, { title: 'Second members page' });
      await tab(page, 'Link').click();
      const panel = addCard(page).getByRole('tabpanel');
      await panel.getByLabel('Web address').fill(`${content.url}/protected.html?third=1`);
      await panel.getByLabel('Title (optional)').fill('Third members page');
      await panel.locator('summary', { hasText: 'This link needs a login' }).click();
      await panel.getByLabel('Sign-in method').selectOption('bearer');
      await panel.getByLabel('Access token').fill(content.state.protectedToken);
      await panel.getByRole('button', { name: 'Add link' }).click();
      await panel.getByText(/Third members page was added/).waitFor();
      assert.equal(await panel.getByLabel('Web address').inputValue(), '', 'the form is cleared');
      assert.deepEqual(await leaks(page, content.state.protectedToken), []);
      // an ordinary link with a schedule, then the server's own schedule list
      await addLink(page, `${content.url}/rates.html`, { schedule: '360' });
      const rates = item(page, 'Home loan rates');
      await rates.waitFor();
      assert.ok(content.state.hits.some((h) => h.path === '/rates.html'), 'the server fetched the page itself');
      assert.equal(await rates.getByLabel('Refresh schedule for Home loan rates').inputValue(), '360');
      await rates.getByLabel('Refresh schedule for Home loan rates').selectOption('manual');
      await until(async () => /"mode":"manual"/.test((await api(page, 'GET', 'api/knowledge/sources')).text.split('Home loan rates')[1] || ''), 'the schedule to reach the server');
      assert.match(await listCard(page).locator('.pgx-kn-auto').innerText(), /The server checks links on their own schedule/);
      // view (passages come from the server), refresh all, search
      await item(page, 'Shared note').getByRole('button', { name: 'View: Shared note' }).click();
      const view = page.getByRole('dialog', { name: 'Shared note' });
      await view.getByText('First passages').waitFor();
      await view.locator('ol.pgx-kn-chunks').waitFor();
      await shot(page, 'shared-view');
      await page.keyboard.press('Escape');
      await listCard(page).getByRole('button', { name: 'Refresh all links' }).click();
      await page.locator('.pgx-toast', { hasText: /Checked \d+ links?/ }).waitFor();
      await searchCard(page).getByLabel('Question or keywords').fill('zebra crossing rule');
      await searchCard(page).getByRole('button', { name: 'Search' }).click();
      await searchCard(page).locator('.pgx-kn-hitlist li', { hasText: 'Shared note' }).waitFor();
      assert.match(await searchCard(page).innerText(), /in the shared knowledge/);
      await shot(page, 'shared-filled');
      await axeCheck(page, 'shared scope, filled');
      // delete
      await item(page, 'Shared note').getByRole('button', { name: 'Delete: Shared note' }).click();
      const del = page.getByRole('dialog', { name: 'Delete Shared note?' });
      assert.match(await del.innerText(), /for everyone who uses this server/);
      await del.getByRole('button', { name: 'Delete', exact: true }).click();
      await until(async () => (await item(page, 'Shared note').count()) === 0, 'the shared source to go');
      assert.ok(!(await api(page, 'GET', 'api/knowledge/sources')).text.includes('Shared note'));
      // the choice is remembered
      await page.goto(url);
      await waitMount(page);
      assert.equal(await scopeCard(page).getByRole('radio', { name: 'Shared on the server' }).isChecked(), true);
      noPageErrors(page);
      await ctx.close();
    });

    await step('shared scope on a phone', async () => {
      const ctx = await newContext(PHONE);
      const page = await open(ctx, url);
      await scopeCard(page).getByRole('radio', { name: 'Shared on the server' }).check();
      await item(page, 'Home loan rates').waitFor();
      await addCard(page).getByRole('tabpanel').locator('summary', { hasText: 'This link needs a login' }).click();
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scrolling');
      assert.deepEqual(await page.evaluate(smallTargets), [], 'targets under 44 px');
      await shot(page, 'mobile-shared');
      await axeCheck(page, 'mobile shared scope');
      noPageErrors(page);
      await ctx.close();
    });
  } finally {
    await srv.close();
  }

  // a team server: visitors can read the shared knowledge, only signed-in members can add to it
  const TOKEN = 'e2e-admin-token-0123456789abcdef-SECRET';
  const guarded = await startServer({ ORACLE_ADMIN_TOKEN: TOKEN, ORACLE_PUBLIC_KNOWLEDGE: '1' });
  if (guarded.error) { skip('read-only visitor', String(guarded.error.message || guarded.error).split('\n')[0]); return; }
  try {
    await step('a visitor can read and search shared knowledge but not add; signing in lets them', async () => {
      const gurl = `http://localhost:${guarded.port}/sandbox.html?page=knowledge`;
      const seeded = await fetch(`http://127.0.0.1:${guarded.port}/api/knowledge/sources`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'text', title: 'Public note', text: 'Open house viewing hours are on weekends from ten to four.' }) });
      assert.equal(seeded.status, 200);
      const ctx = await newContext();
      const page = await open(ctx, gurl);
      await scopeCard(page).getByRole('radio', { name: 'Shared on the server' }).check();
      await item(page, 'Public note').waitFor();
      assert.match(await addCard(page).innerText(), /You can read and search the shared knowledge\. Adding to it needs a member account/);
      assert.equal(await addCard(page).getByRole('tab').first().isVisible(), false, 'no add tabs for a visitor');
      assert.equal(await addCard(page).getByRole('link', { name: 'Go to sign-in' }).getAttribute('href'), 'ai/connect.html#signin');
      const row = item(page, 'Public note');
      assert.deepEqual(await row.getByRole('button', { name: /^(Edit|Delete|Refresh)/ }).count(), 0, 'no way to change it');
      assert.equal(await row.getByRole('button', { name: 'View: Public note' }).count(), 1);
      await searchCard(page).getByLabel('Question or keywords').fill('open house viewing');
      await searchCard(page).getByRole('button', { name: 'Search' }).click();
      await searchCard(page).locator('.pgx-kn-hitlist li', { hasText: 'Public note' }).waitFor();
      await axeCheck(page, 'read-only visitor');
      // sign in with the admin token (as the Connect page does), then reload
      assert.equal((await page.evaluate(async (t) => (await fetch('api/auth/admin-token', { method: 'POST', headers: { 'x-oracle-client': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: t }) })).status, TOKEN)), 200);
      await page.goto(gurl);
      await waitMount(page);
      assert.equal(await addCard(page).getByRole('tab').first().isVisible(), true, 'members can add');
      assert.equal(await item(page, 'Public note').getByRole('button', { name: 'Delete: Public note' }).count(), 1);
      noPageErrors(page);
      await ctx.close();
    });
  } finally {
    await guarded.close();
  }
}

/*__PARTK6__*/

// ---------- main ----------
async function main() {
  browser = await chromium.launch({ channel: 'msedge' });
  const content = await startContent();
  const stat = await startStatic();
  const env = { content, base: `http://localhost:${stat.port}/sandbox.html?page=knowledge`, staticPort: stat.port };
  console.log(`Static sandbox on port ${stat.port}; link host ${content.url}`);
  try {
    await basicTests(env);
    await manageTests(env);
    await a11yTests(env);
    await sharedTests(env);
  } finally {
    await browser.close();
    await stat.close();
    await content.close();
  }
  console.log(`\n${passed.length} passed, ${failed.length} failed, ${skipped.length} skipped. Screenshots: ${SHOTS}`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
