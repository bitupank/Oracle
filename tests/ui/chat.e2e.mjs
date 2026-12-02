import { MODEL_PARTS } from '../../assets/local-ai/model.js';
import { uiDist } from '../helpers/ui-dist.mjs';
// End-to-end checks for the AI chat (drawer and full page). Run: node tests/ui/chat.e2e.mjs
// Starts its own servers on random free ports: the UI sandbox (static mode), a scripted fake AI, the mock AI providers
// (tests/helpers/mock-providers.mjs) and, when it starts, the real Oracle server (server mode). Needs Microsoft Edge and axe-core.
// Screenshots go to $PGX_SHOTS, else the OS temp folder. Exits 1 when anything fails.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
const DIST = uiDist();
const AXE = path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js');
const SHOTS = process.env.PGX_SHOTS || path.join(os.tmpdir(), 'pgx-chat-shots');
const AI_DIR = path.join(ROOT, 'src', 'assets', 'js', 'ai');
const hasModule = (n) => fs.existsSync(path.join(AI_DIR, `pgx-${n}.js`));
fs.mkdirSync(SHOTS, { recursive: true });

// ---------- servers ----------
const { createStatic } = await import('../../server/lib/static.mjs');
function listen(server) { return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port))); }
function closeServer(s) { return new Promise((r) => { s.close(() => r()); s.closeAllConnections?.(); }); }
async function startStatic(dir = DIST) {
  const serve = createStatic({ distDir: dir });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!(await serve(req, res, u.pathname, u.search))) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); }
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, close: () => closeServer(server) };
}

const REPLY_1 = `PropertyGuru earns money from agent subscriptions and developer advertising [1]. Loans bring referral fees [2][3], and one claim cites a source that does not exist [9].

## How the pieces fit

- **Listings**: agents pay to list and to boost [1]
- *Loans*: banks pay a fee per approved lead [2]

| Market | Rule | Source |
|---|---|---|
| Singapore | HDB loan at a fixed rate | [2] |
| Malaysia | Margin of finance up to 90% | [3] |

\`\`\`js
const first = items[1]; // not a citation
\`\`\`

- [x] Checked the sources
- [ ] Ask a follow-up

### Open questions

Rates change often, so confirm the date on each page. Thai works too: สวัสดี. Tiếng Việt too.`;
const REPLY_2 = 'Second version: agents pay for subscriptions and developers pay for ads [1][2].';
const MARKUP_REPLY = 'Hello <mark>bold</mark>. Normal text follows.';

// A scripted OpenAI-style server. Question words choose the behaviour: HOLD pauses the stream until release(), SLOW is slow, FAIL is a 500.
async function startFakeAI() {
  const st = { requests: [], seen: {}, aborted: 0, gate: null };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept, x-oracle-client', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const u = new URL(req.url, 'http://x');
    if (req.headers.authorization !== 'Bearer test-key') {
      res.writeHead(401, { 'content-type': 'application/json', ...cors });
      return res.end(JSON.stringify({ error: { message: 'Incorrect API key provided: wron****key.', type: 'invalid_request_error', code: 'invalid_api_key' } }));
    }
    if (u.pathname.endsWith('/models')) { res.writeHead(200, { 'content-type': 'application/json', ...cors }); return res.end(JSON.stringify({ data: [{ id: 'gpt-fake' }] })); }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    st.requests.push({ path: u.pathname, body });
    const last = body.messages[body.messages.length - 1].content;
    const q = last.slice(last.lastIndexOf('QUESTION'));
    st.seen[q] = (st.seen[q] || 0) + 1;
    if (/\bFAIL\b/.test(q)) { res.writeHead(500, { 'content-type': 'application/json', ...cors }); return res.end(JSON.stringify({ error: { message: 'The server had an error.', type: 'server_error' } })); }
    const text = /\bMARKUP\b/.test(q) ? MARKUP_REPLY : st.seen[q] === 1 ? REPLY_1 : REPLY_2;
    let done = false;
    res.on('close', () => { if (!done) st.aborted++; });
    res.writeHead(200, { 'content-type': 'text/event-stream', ...cors });
    const pieces = text.match(/[\s\S]{1,7}/g);
    for (let i = 0; i < pieces.length; i++) {
      if (res.destroyed) return;
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: pieces[i] } }] })}\n\n`);
      if (/\bHOLD\b/.test(q) && i === 12) await new Promise((r) => { st.gate = r; res.on('close', r); });
      await new Promise((r) => setTimeout(r, /\bSLOW\b/.test(q) ? 90 : 6));
    }
    done = true;
    res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  });
  const port = await listen(server);
  st.url = `http://127.0.0.1:${port}`;
  st.release = () => { if (st.gate) { st.gate(); st.gate = null; } };
  st.reset = () => { st.requests.length = 0; st.seen = {}; st.aborted = 0; };
  st.close = () => closeServer(server);
  return st;
}

// ---------- page helpers ----------
const ORACLE_STUB = `(() => {
  const hits = [
    { s: 9, d: { p: 'How PropertyGuru makes money', h: 'Revenue streams', u: 'company/business-model.html#revenue', x: 'PropertyGuru earns from agent subscriptions, developer advertising and fintech referrals. Listings are free to browse for buyers.', c: 'company' } },
    { s: 7, d: { p: 'Singapore home loans', h: 'HDB loan versus bank loan', u: 'lending/singapore.html#hdb', x: 'An HDB loan comes from the Housing and Development Board at a fixed concessionary rate. A bank loan has a floating or fixed rate set by the bank.', c: 'lending' } },
    { s: 5, d: { p: 'Mortgage tool rules in Malaysia', h: 'Margin of finance', u: 'lending/malaysia.html#mof', x: 'Banks in Malaysia usually finance up to 90 percent of the price for a first home, with lower limits for later purchases.', c: 'lending' } },
  ];
  window.__queries = [];
  window.PGOracle = { ready(cb) { cb(); }, search(q) { window.__queries.push(q); return /zzzz/i.test(q) ? { hits: [] } : { hits }; } };
})();`;
const PAGE_HTML = `<h1>Loan basics</h1><p>${'A short page about home loans, margins of finance and the documents a bank asks for. '.repeat(6)} Unique page phrase: kestrel-77.</p><button id="behind" type="button" onclick="window.__behind=(window.__behind||0)+1">Page button</button>`;
const IGNORED = /Content Security Policy|Failed to load resource|knowledge\.css|radar\.css|radar-snapshot|api\/config|favicon/i;
let browser;
let site;
let fake;
let mock;
let oracle;
let opened = [];

async function openApp({ viewport = { width: 1280, height: 800 }, mobile = false, pageName = 'none', base, search = '', hash = '', init = [], content = true } = {}) {
  const ctx = await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORED.test(m.text() + ' ' + m.location().url)) problems.push('console: ' + m.text()); });
  await page.addInitScript(ORACLE_STUB);
  for (const s of init) await page.addInitScript(s);
  await page.goto(`${base || site.url}/sandbox.html?page=${pageName}${search}${hash}`);
  await page.evaluate(() => { const b = document.querySelector('.brand'); if (b && !b.getAttribute('aria-label')) b.setAttribute('aria-label', 'PGX sandbox home'); }); // the sandbox brand link has no text on phones; the real layout labels it
  if (content && pageName === 'none') await page.evaluate((html) => { document.getElementById('pgx-app').innerHTML = html; document.getElementById('pgx-app').removeAttribute('aria-busy'); }, PAGE_HTML);
  if (pageName === 'chat') { // the real page layout has the h1 above the chat; the sandbox does not, and the resize lets the chat re-measure
    await page.waitForSelector('.pgx-chat--page');
    await page.evaluate(() => { const h1 = document.createElement('h1'); h1.textContent = 'AI chat'; document.getElementById('main').prepend(h1); window.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(150);
  }
  opened.push({ ctx, page, problems });
  return { ctx, page, problems };
}
async function done(app) {
  const p = app.problems.slice();
  await app.ctx.close();
  if (p.length) throw new Error('Browser problems: ' + p.slice(0, 4).join(' || '));
}
const D = '.pgx-chat-drawer';
const P = '.pgx-chat--page';
async function openDrawer(page) {
  await page.click('[data-pgx-open]');
  await page.waitForSelector(`${D}.is-open`);
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('pgx-chat-ta'));
}
const connectFake = (page, o = {}) => { fake.reset(); return page.evaluate(async ([url, o]) => {
  await PGX.ai.save({ type: 'openai', label: o.label || 'Fake AI', baseUrl: url + '/openai', model: o.model === undefined ? 'gpt-fake' : o.model }, { key: o.key || 'test-key', mode: o.mode || 'session', passphrase: o.passphrase });
}, [fake.url, o]); };
const connectMock = (page, o = {}) => page.evaluate(async ([url, o]) => {
  await PGX.ai.save({ type: 'openai', label: 'Mock OpenAI', baseUrl: url + '/openai', model: 'gpt-mock' }, { key: o.key || 'test-key', mode: 'session' });
}, [mock.url, o]);
async function ask(page, text, scope = D) {
  await page.fill(`${scope} .pgx-chat-ta`, text);
  await page.keyboard.press('Enter');
}
// An answer is finished when its actions show, or when a note (error, lock prompt) is on screen and nothing is running.
const waitDone = (page, scope = D, timeout = 20000) => page.waitForFunction((s) => {
  const root = document.querySelector(s);
  const msgs = root.querySelectorAll('.pgx-chat-msg--assistant');
  const last = msgs[msgs.length - 1];
  return last && last.getAttribute('aria-busy') === 'false' && root.querySelector('.pgx-chat-send').getAttribute('data-mode') === 'send';
}, scope, { timeout });
const text = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

async function axeViolations(page) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  const r = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] }));
  return r.violations.map((v) => `${v.id} [${v.impact}] ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' => ' + (n.failureSummary || '').split('\n').slice(1, 3).join(' ').trim()).join(' | ')}`);
}
async function axeClean(page, label) {
  const v = await axeViolations(page);
  if (v.length) throw new Error(`axe found ${v.length} problem(s) in ${label}: ${v.join(' ;; ')}`);
}

// ---------- tiny runner ----------
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg || 'values differ'}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const ok = (v, msg) => { if (!v) throw new Error(msg || 'expected a truthy value'); };
class Skip extends Error {}
const needMock = () => { if (!mock) throw new Skip('tests/helpers/mock-providers.mjs is not available'); };
const needServer = () => { if (!oracle) throw new Skip('the Oracle server did not start'); };

// ---------- tests: the pure functions ----------
test('citations: renumbering across answers, unknown numbers dropped, code left alone, report built from a chat', async () => {
  const app = await openApp();
  const { page } = app;
  await page.evaluate(() => PGX.core.load(['chat']));
  const r = await page.evaluate(() => {
    const src = (n, title, url) => ({ n, kind: 'oracle', title, heading: '', url, text: 'x' });
    const A = { id: 'a1', role: 'assistant', model: 'm1', provider: 'P', content: 'First [1] and [2][3]. Unknown [9]. Code `a[1]` stays.\n```\nb[2]\n```\nList [1, 3].', sources: [src(1, 'Alpha', 'https://x.test/a'), src(2, 'Beta', 'https://x.test/b'), src(3, 'Gamma', 'https://x.test/c')] };
    const B = { id: 'a2', role: 'assistant', model: 'm1', content: 'Second [2] and [1].', sources: [src(1, 'Gamma', 'https://x.test/c'), src(2, 'Delta', 'https://x.test/d')] };
    const U = { id: 'u1', role: 'user', content: 'Question?' };
    const C = { id: 'a3', role: 'assistant', content: 'No citations at all.', sources: [src(1, 'Epsilon', 'https://x.test/e')] };
    const out = PGX.chat.renumberCitations([A, U, B, C]);
    const lone = PGX.chat.renumberCitations([{ id: 'z', role: 'assistant', content: 'Nothing cited.', sources: [src(1, 'Zeta', '')] }]);
    const chat = { id: 'c1', title: 'Test chat', messages: [{ id: 'u1', role: 'user', content: 'What is A?', at: '2026-12-01T10:00:00Z' }, A, { id: 'u2', role: 'user', content: 'What is B?', at: '2026-12-01T10:01:00Z' }, B] };
    const whole = PGX.chat.chatToReport(chat, { includeConversation: true });
    const one = PGX.chat.chatToReport(chat, { messageIds: ['a2'] });
    return { out, lone, whole, one };
  });
  eq(r.out.sources.map((s) => `${s.n}:${s.title}`).join(), '1:Alpha,2:Beta,3:Gamma,4:Delta,5:Epsilon', 'one global numbering, first use first, a source seen twice keeps one number');
  eq(r.out.messages[0].content, 'First [1] and [2][3]. Unknown. Code `a[1]` stays.\n```\nb[2]\n```\nList [1][3].', 'unknown [9] is removed, lists are split, code is untouched');
  eq(r.out.messages[2].content, 'Second [4] and [3].', 'the second answer uses the global numbers');
  eq(r.out.messages[3].sources.length, 1, 'an answer with no citations still lists what it was based on');
  ok(r.out.sources[4].note && /not cited/.test(r.out.sources[4].note), 'an uncited source is marked');
  ok(!r.out.sources[0].note, 'a cited source has no note');
  eq(r.lone.sources.length, 1, 'a lone uncited answer keeps its source');
  eq(r.whole.title, 'Test chat');
  eq(r.whole.chatId, 'c1');
  eq(r.whole.sources.map((s) => s.n).join(), '1,2,3,4');
  ok(r.whole.markdown.startsWith('## What is A?'), 'several answers get a heading per question');
  ok(/## What is B\?\n\nSecond \[4\] and \[3\]\./.test(r.whole.markdown), 'second answer renumbered in the body');
  eq(r.whole.messages.length, 4, 'the conversation is included');
  eq(r.whole.includeConversation, true);
  eq(r.whole.meta.model, 'm1');
  eq(r.whole.meta.mode, 'chat');
  eq(r.one.title, 'What is B?', 'a single exported answer is titled by its question');
  ok(!/^##/.test(r.one.markdown), 'a single answer has no question heading');
  eq(r.one.sources.map((s) => s.title).join(), 'Delta,Gamma', 'numbers follow first use inside the exported answer');
  eq(r.one.includeConversation, false);
  await done(app);
});

// ---------- tests: the drawer ----------
test('drawer: keyboard open, semantics, page behind stays usable, Esc closes in order and returns the focus', async () => {
  const app = await openApp();
  const { page } = app;
  await page.focus('[data-pgx-open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${D}.is-open`);
  await page.waitForFunction(() => document.activeElement.classList.contains('pgx-chat-ta'));
  const a = await page.evaluate(() => {
    const d = document.querySelector('.pgx-chat-drawer');
    const log = d.querySelector('.pgx-chat-log');
    return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), label: d.getAttribute('aria-label'), logRole: log.getAttribute('role'), live: log.getAttribute('aria-live'), expanded: document.querySelector('[data-pgx-open]').getAttribute('aria-expanded'), full: d.querySelector('a[aria-label="Open full page"]').getAttribute('href'), polite: Boolean(d.querySelector('[role="status"][aria-live="polite"]')), top: Math.round(d.getBoundingClientRect().top), width: Math.round(d.getBoundingClientRect().width), header: Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom) };
  });
  eq(a.role, 'dialog'); eq(a.modal, 'false'); eq(a.label, 'AI chat'); eq(a.logRole, 'log'); eq(a.live, 'off'); eq(a.expanded, 'true'); ok(a.polite, 'a polite status region exists');
  ok(/ai\/chat\.html$/.test(a.full), 'the full page link');
  eq(a.width, 440, 'desktop width'); eq(a.top, a.header, 'the drawer sits below the site header');
  await page.click('#behind');
  eq(await page.evaluate(() => window.__behind), 1, 'the page behind stays usable');
  await page.click(`${D} .pgx-chat-pill`);
  ok(await page.isVisible(`${D} .pgx-chat-pop`), 'the connection menu opens');
  await page.keyboard.press('Escape');
  ok(!(await page.isVisible(`${D} .pgx-chat-pop`)), 'Esc closes the menu first');
  ok(await page.evaluate(() => document.querySelector('.pgx-chat-drawer').classList.contains('is-open')), 'the drawer stays open');
  eq(await page.evaluate(() => document.activeElement.classList.contains('pgx-chat-pill')), true, 'the focus goes back to the pill');
  await page.focus(`${D} .pgx-chat-ta`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pgx-chat-drawer').classList.contains('is-open'));
  eq(await page.evaluate(() => document.activeElement === document.querySelector('[data-pgx-open]')), true, 'the focus returns to the trigger');
  eq(await page.evaluate(() => document.querySelector('[data-pgx-open]').getAttribute('aria-expanded')), 'false');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.pgx-chat-drawer')).visibility === 'hidden', null, { timeout: 5000 }).catch(() => {});
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.pgx-chat-drawer')).visibility), 'hidden', 'a closed drawer is out of the tab order');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('a');
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => document.querySelector('.pgx-chat-drawer').classList.contains('is-open')), false, 'a bare letter key does not open the chat (WCAG 2.1.4)');
  await page.keyboard.press('Alt+KeyA');
  await page.waitForSelector(`${D}.is-open`);
  await page.waitForFunction(() => document.activeElement.classList.contains('pgx-chat-ta'));
  await page.click(`${D} [aria-label="Close chat"]`);
  await page.waitForFunction(() => !document.querySelector('.pgx-chat-drawer').classList.contains('is-open'));
  eq(await page.evaluate(() => document.activeElement === document.querySelector('[data-pgx-open]')), true, 'the close button returns the focus too');
  await page.evaluate(() => PGXLauncher.ask('What is PropertyGuru?'));
  await page.waitForSelector(`${D}.is-open .pgx-chat-msg--user`);
  eq(await text(page, `${D} .pgx-chat-msg--user .pgx-chat-utext`), 'What is PropertyGuru?', 'PGXLauncher.ask opens the chat and asks');
  await waitDone(page);
  await done(app);
});

test('no AI connected: the best passages with clickable citations, a clear next step, axe clean', async () => {
  const app = await openApp();
  const { page, ctx } = app;
  await openDrawer(page);
  const starters = await page.$$eval(`${D} .pgx-chat-starter`, (b) => b.map((x) => x.innerText.trim()));
  eq(starters.length, 6, 'six starter questions');
  eq(starters[0], "What is PropertyGuru's business model?");
  ok(/No AI is connected/.test(await text(page, `${D} .pgx-chat-banner`)), 'the empty state says no AI is connected');
  eq(await page.$eval(`${D} .pgx-chat-pill__label`, (e) => e.textContent), 'No AI connected');
  await axeClean(page, 'drawer, empty state, no AI');
  await shot(page, 'drawer-empty');
  await page.click(`${D} .pgx-chat-starter >> nth=0`);
  await waitDone(page);
  const msg = `${D} .pgx-chat-msg--assistant`;
  ok(/No AI connected/.test(await text(page, `${msg} .pgx-badge`)), 'the answer is labelled');
  ok(/best matching passages, not a written answer/.test(await text(page, `${msg} .pgx-chat-lead`)), 'a note explains what this is, before the passages');
  const cta = await page.getAttribute(`${msg} .pgx-chat-lead a.btn`, 'href');
  ok(/ai\/connect\.html$/.test(cta), 'a call to action links to the Connect page');
  eq(await page.$eval(`${msg} h3.pgx-sr`, (e) => e.textContent), 'Oracle said, with no AI connected', 'visually hidden label');
  const cites = await page.$$eval(`${msg} a.pg-cite`, (a) => a.map((x) => ({ n: x.textContent, href: x.getAttribute('href'), rel: x.rel, target: x.target, name: x.getAttribute('aria-label') })));
  ok(cites.length >= 3, 'citation chips are drawn');
  ok(cites.every((c) => /noopener/.test(c.rel) && /noreferrer/.test(c.rel) && c.target === '_blank'), 'chips open in a new tab safely');
  ok(cites.every((c) => /^Source \d: /.test(c.name)), 'chips have a real name for screen readers');
  const [popup] = await Promise.all([ctx.waitForEvent('page'), page.click(`${msg} a.pg-cite >> nth=0`)]);
  ok(/company\/business-model\.html/.test(popup.url()), 'a chip opens the cited page');
  await popup.close();
  await page.click(`${msg} details.pgx-chat-sources > summary`);
  const items = await page.$$eval(`${msg} .pgx-chat-src`, (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  eq(items.length, 3, 'three sources listed');
  ok(/Oracle page/.test(items[0]) && /Revenue streams/.test(items[0]) && /agent subscriptions/.test(items[0]), 'kind, title, heading and passage');
  ok(/Searched: Oracle pages \(3 hits\), your knowledge \(0 hits\), radar \(0 hits\)/.test(await text(page, `${msg} .pgx-chat-searched`)), 'what was searched');
  await shot(page, 'drawer-no-ai-answer');
  await axeClean(page, 'drawer, answered, no AI');
  await done(app);
});

// ---------- tests: answering ----------
test('streaming: pieces arrive and re-render at a calm rate, Stop is reachable, citations become chips, one announcement', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  fake.reset();
  await page.evaluate(() => {
    window.__live = [];
    window.__renders = [];
    const live = document.querySelector('.pgx-chat-drawer [role="status"]');
    new MutationObserver(() => window.__live.push(live.textContent)).observe(live, { childList: true, characterData: true, subtree: true });
    const log = document.querySelector('.pgx-chat-drawer .pgx-chat-log');
    new MutationObserver((recs) => { if (recs.some((r) => r.target.classList && r.target.classList.contains('pgx-chat-md'))) window.__renders.push(performance.now()); }).observe(log, { childList: true, subtree: true });
  });
  await ask(page, 'How does PropertyGuru make money? HOLD');
  await page.waitForFunction(() => { const b = document.querySelector('.pgx-chat-drawer .pgx-chat-md'); return b && b.innerText.length > 40; });
  const mid = await page.evaluate(() => {
    const send = document.querySelector('.pgx-chat-drawer .pgx-chat-send');
    const msg = document.querySelector('.pgx-chat-drawer .pgx-chat-msg--assistant');
    return { mode: send.getAttribute('data-mode'), label: send.innerText.trim(), disabled: send.disabled, busy: msg.getAttribute('aria-busy'), actions: msg.querySelector('.pgx-chat-actions').hidden, sources: msg.querySelector('details').hidden };
  });
  eq(mid.mode, 'stop', 'the send button turns into Stop'); eq(mid.label, 'Stop'); eq(mid.disabled, false, 'Stop can be pressed'); eq(mid.busy, 'true');
  eq(mid.actions, true, 'no actions while writing'); eq(mid.sources, true, 'sources wait for the end');
  await shot(page, 'drawer-streaming');
  await axeClean(page, 'drawer, streaming');
  fake.release();
  await waitDone(page);
  await page.waitForFunction(() => window.__live.some(Boolean));
  const r = await page.evaluate(() => {
    const msg = document.querySelector('.pgx-chat-drawer .pgx-chat-msg--assistant');
    const md = msg.querySelector('.pgx-chat-md');
    const labels = Array.from(md.querySelectorAll('[role="region"]')).map((x) => x.getAttribute('aria-label'));
    return {
      cites: Array.from(md.querySelectorAll('a.pg-cite')).map((a) => a.textContent), headings: Array.from(md.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((x) => x.tagName + ':' + x.textContent),
      code: md.querySelector('pre code').textContent, tasks: md.querySelectorAll('li.pg-task').length, done: md.querySelectorAll('.task-box.is-done').length, labels, uniqueLabels: new Set(labels).size,
      table: Boolean(md.querySelector('.table-wrap.pg-table table th[scope="col"]')), raw: md.innerText, noCode: (() => { const c = md.cloneNode(true); c.querySelectorAll('pre').forEach((p) => p.remove()); return c.innerText; })(), badge: msg.querySelector('.pgx-badge--info').textContent, summary: msg.querySelector('details > summary').innerText.trim(),
      actions: Array.from(msg.querySelectorAll('.pgx-chat-act')).map((b) => b.innerText.trim()), label: msg.querySelector('h3.pgx-sr').textContent, live: window.__live.filter(Boolean), renders: window.__renders, html: document.body.innerHTML,
    };
  });
  eq(r.cites.join(), '1,2,3,1,2,2,3', 'seven chips, and the unknown [9] is gone'); ok(!/\[9\]/.test(r.raw) && !/\[\d\]/.test(r.noCode), 'no raw markers are left outside code');
  eq(r.headings.join(), 'H4:How the pieces fit,H5:Open questions', 'answer headings start under the message heading and never skip a level');
  ok(/items\[1\]/.test(r.code), 'code is left alone'); eq(r.tasks, 2); eq(r.done, 1); ok(r.table, 'tables keep header cells');
  ok(r.labels.length >= 2 && r.uniqueLabels === r.labels.length && r.labels.every((l) => /answer 1$/.test(l)), 'scrollable regions have unique names: ' + r.labels.join(' / '));
  eq(r.badge, 'gpt-fake', 'the model is shown'); eq(r.summary, 'Sources (3)'); eq(r.actions.join(), 'Copy,Regenerate,Add to report,Export'); eq(r.label, 'Oracle AI said');
  eq(r.live.length, 1, 'one announcement, not one per token'); ok(/^Answer ready\. 3 sources\.$/.test(r.live[0]), r.live[0]);
  const gaps = r.renders.slice(1).map((t, i) => t - r.renders[i]);
  ok(r.renders.length >= 3 && gaps.filter((g) => g < 60).length <= 2, `re-renders are spaced at least 80 ms apart (${gaps.map(Math.round).join(',')})`);
  ok(!r.html.includes('test-key'), 'the key never reaches the page');
  const req = fake.requests[0].body;
  eq(req.stream, true); eq(req.model, 'gpt-fake'); eq(req.messages[0].role, 'system'); ok(/PropertyGuru Oracle assistant/.test(req.messages[0].content), 'the Oracle system prompt');
  const user = req.messages[req.messages.length - 1].content;
  ok(/SOURCES\n\[1\] \(Oracle page\) How PropertyGuru makes money > Revenue streams/.test(user) && /QUESTION\nHow does PropertyGuru make money\? HOLD$/.test(user), 'numbered sources and the question are sent');
  await shot(page, 'drawer-answered');
  await axeClean(page, 'drawer, answered');
  await done(app);
});

test('Stop keeps the partial text and labels it; Regenerate still works afterwards', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  fake.reset();
  await ask(page, 'Explain loans HOLD');
  await page.waitForFunction(() => { const b = document.querySelector('.pgx-chat-drawer .pgx-chat-md'); return b && b.innerText.length > 40; });
  await page.click(`${D} .pgx-chat-send`);
  await waitDone(page);
  const kept = await text(page, `${D} .pgx-chat-md`);
  ok(kept.length > 40 && !/Open questions/.test(kept), 'the partial text is kept');
  ok(/Stopped/.test(await text(page, `${D} .pgx-chat-badges`)), 'it is labelled Stopped');
  ok(/The answer above is incomplete/.test(await text(page, `${D} .pgx-chat-notes`)));
  await page.waitForTimeout(400);
  eq(await text(page, `${D} .pgx-chat-md`), kept, 'nothing more arrives after Stop');
  for (let i = 0; i < 30 && fake.aborted < 1; i++) await new Promise((r) => setTimeout(r, 100));
  eq(fake.aborted, 1, 'the connection was closed');
  eq(await page.getAttribute(`${D} .pgx-chat-send`, 'data-mode'), 'send');
  await page.click(`${D} .pgx-chat-act:has-text("Regenerate")`);
  await waitDone(page);
  ok(/Second version/.test(await text(page, `${D} .pgx-chat-md`)), 'regenerated');
  ok(!/Stopped/.test(await text(page, `${D} .pgx-chat-badges`)), 'the new answer is not labelled stopped');
  await done(app);
});

test('regenerate and follow-ups: the last answer is replaced, history is sent without old citations, short questions reuse the earlier one', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  fake.reset();
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  await ask(page, 'And in Malaysia?');
  await waitDone(page);
  eq(await page.$$eval(`${D} .pgx-chat-msg--assistant`, (m) => m.length), 2);
  const actionsOf = (which) => page.evaluate((w) => { const m = document.querySelectorAll('.pgx-chat-drawer .pgx-chat-msg--assistant'); return Array.from(m[w === 'first' ? 0 : m.length - 1].querySelectorAll('.pgx-chat-act')).map((x) => x.innerText.trim()).join(); }, which);
  eq(await actionsOf('first'), 'Copy,Add to report,Export', 'an older answer cannot be regenerated');
  eq(await actionsOf('last'), 'Copy,Regenerate,Add to report,Export', 'the last one can');
  ok((await page.evaluate(() => window.__queries.at(-1))).startsWith('How does PropertyGuru make money?'), 'the follow-up is searched together with the question before it');
  const second = fake.requests[1].body.messages;
  eq(second.length, 4, 'system, earlier question, earlier answer, new question');
  ok(second[1].role === 'user' && second[2].role === 'assistant' && !/advertising \[1\]|\[2\]\[3\]|\[9\]/.test(second[2].content) && /advertising\./.test(second[2].content), 'the earlier answer is sent without its old [n] numbers');
  await page.click(`${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-act:has-text("Regenerate")`);
  await waitDone(page);
  eq(await page.$$eval(`${D} .pgx-chat-msg--assistant`, (m) => m.length), 2, 'still two answers');
  eq(await page.$$eval(`${D} .pgx-chat-msg--user`, (m) => m.length), 2, 'and two questions');
  ok(/Second version/.test(await text(page, `${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-md`)), 'the last answer was replaced');
  eq(fake.requests.length, 3);
  eq(JSON.stringify(fake.requests[2].body.messages), JSON.stringify(fake.requests[1].body.messages), 'the same request is sent again');
  await done(app);
});

test('real providers against the mock server: Thai and Vietnamese text, Stop on a slow stream, a rate limit and Retry', async () => {
  needMock();
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectMock(page);
  mock.setScenario('normal');
  await ask(page, 'Say hello');
  await waitDone(page);
  const full = await text(page, `${D} .pgx-chat-msg--assistant .pgx-chat-md`);
  ok(full.includes('Tiếng Việt') && full.includes('สวัสดีครับ') && full.includes('\u{1F44D}'), 'multi-byte text survives: ' + full);
  ok(/gpt-mock/.test(await text(page, `${D} .pgx-chat-badges`)));
  mock.setScenario('slow', { delayMs: 250 });
  await ask(page, 'Say hello again');
  await page.waitForFunction(() => { const b = document.querySelector('.pgx-chat-drawer .pgx-chat-msg--assistant:last-of-type .pgx-chat-md'); return b && b.innerText.length > 5; });
  await page.click(`${D} .pgx-chat-send`);
  await waitDone(page);
  const partial = await text(page, `${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-md`);
  ok(partial.length > 0 && partial.length < full.length, 'a partial answer was kept');
  ok(/Stopped/.test(await text(page, `${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-badges`)));
  for (let i = 0; i < 30 && !(mock.requests.at(-1) || {}).aborted; i++) await new Promise((r) => setTimeout(r, 100));
  ok(mock.requests.at(-1).aborted, 'the mock server saw the connection close');
  mock.setScenario('rate-limit');
  await ask(page, 'Say hello a third time');
  await waitDone(page);
  const note = await text(page, `${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-callout`);
  ok(note.length > 30 && !/\{|"error"|429/.test(note), 'a plain rate-limit message: ' + note);
  mock.setScenario('normal');
  await page.click(`${D} .pgx-chat-callout button:has-text("Retry")`);
  await waitDone(page);
  ok((await text(page, `${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-md`)).includes('สวัสดีครับ'), 'Retry works once the problem is gone');
  await done(app);
});

// ---------- tests: errors and the lock ----------
test('a wrong key is explained in plain words, the passages stay in view, and Retry works once the key is fixed', async () => {
  needMock();
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectMock(page, { key: 'not-the-key' });
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  const msg = `${D} .pgx-chat-msg--assistant`;
  const note = await text(page, `${msg} .pgx-chat-callout`);
  ok(/key/i.test(note) && !/401|\{|"error"/.test(note), 'plain words: ' + note);
  ok(!(await page.content()).includes('not-the-key'), 'the key is never shown');
  ok(await page.$eval(`${msg} details.pgx-chat-sources`, (d) => d.open), 'the best passages are open, so there is still something useful');
  const inView = await page.evaluate(() => { const c = document.querySelector('.pgx-chat-drawer .pgx-chat-callout').getBoundingClientRect(); const l = document.querySelector('.pgx-chat-drawer .pgx-chat-log').getBoundingClientRect(); return c.top >= l.top - 1 && c.bottom <= l.bottom + 1; });
  ok(inView, 'the explanation is scrolled into view');
  await shot(page, 'drawer-error');
  await axeClean(page, 'drawer, error');
  await page.evaluate(async () => { const [c] = await PGX.ai.listBrowser(); await PGX.ai.save(c, { key: 'test-key', mode: 'session' }); });
  await page.click(`${msg} .pgx-chat-callout button:has-text("Retry")`);
  await waitDone(page);
  ok((await text(page, `${msg} .pgx-chat-md`)).includes('สวัสดีครับ'), 'the answer arrives after Retry');
  eq(await page.$$eval(`${msg} .pgx-chat-callout`, (n) => n.length), 0, 'the error note is gone');
  await done(app);
});

test('a lost key or a missing model sends the person to the Connect page', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await page.evaluate(() => sessionStorage.clear());
  await ask(page, 'First question');
  await waitDone(page);
  ok(/key/i.test(await text(page, `${D} .pgx-chat-callout`)), 'says what to do about the key');
  ok(/ai\/connect\.html#saved$/.test(await page.getAttribute(`${D} .pgx-chat-callout a.btn`, 'href')), 'links to the saved connections');
  await page.evaluate(async () => { const [c] = await PGX.ai.listBrowser(); await PGX.ai.save({ ...c, model: '' }, { key: 'test-key', mode: 'session' }); });
  await page.click(`${D} .pgx-chat-callout button:has-text("Retry")`);
  await waitDone(page);
  ok(/model/i.test(await text(page, `${D} .pgx-chat-callout`)), 'says to pick a model');
  await done(app);
});

test('locked vault: an inline passphrase prompt, a wrong passphrase refused, then the answer continues; or show the passages', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page, { mode: 'device-encrypted', passphrase: 'correct horse battery' });
  await page.evaluate(() => PGX.ai.lock());
  await page.waitForFunction(() => /locked/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-pill').innerText));
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  const msg = `${D} .pgx-chat-msg--assistant`;
  ok(await page.isVisible(`${msg} .pgx-chat-lead input[type="password"]`), 'a passphrase field appears in the answer');
  eq(await page.getAttribute(`${D} .pgx-chat-send`, 'data-mode'), 'send', 'nothing is running');
  await page.fill(`${msg} .pgx-chat-lead input[type="password"]`, 'not the passphrase');
  await page.click(`${msg} .pgx-chat-lead button:has-text("Unlock and continue")`);
  await page.waitForSelector(`${msg} .pgx-chat-lead .pgx-error:not([hidden])`);
  ok(/not right/.test(await text(page, `${msg} .pgx-chat-lead .pgx-error`)), 'a wrong passphrase is refused');
  ok(await page.evaluate(() => PGX.ai.locked), 'still locked');
  await axeClean(page, 'drawer, lock prompt');
  await page.fill(`${msg} .pgx-chat-lead input[type="password"]`, 'correct horse battery');
  await page.click(`${msg} .pgx-chat-lead button:has-text("Unlock and continue")`);
  await page.waitForFunction(() => document.querySelector('.pgx-chat-drawer .pgx-chat-md') && document.querySelector('.pgx-chat-drawer .pgx-chat-md').innerText.includes('PropertyGuru earns money'));
  await waitDone(page);
  eq(await page.$$eval(`${msg} .pgx-chat-lead *`, (n) => n.length), 0, 'the prompt is gone');
  ok(!(await page.content()).includes('correct horse battery'), 'the passphrase is never left in the page');
  eq(await page.evaluate(() => document.querySelector('.pgx-chat-drawer .pgx-chat-pill .ai-dot').className.includes('pgx-dot--ready')), true, 'the pill shows a ready connection');
  await page.evaluate(() => PGX.ai.lock());
  await ask(page, 'And what about loans?');
  await waitDone(page);
  await page.click(`${D} .pgx-chat-msg--assistant:last-of-type .pgx-chat-lead button:has-text("Show the best passages instead")`);
  const shown = `${D} .pgx-chat-msg--assistant:last-of-type`;
  ok(/Keys locked/.test(await text(page, `${shown} .pgx-badge`)), 'honestly labelled: the AI is locked, not missing');
  ok(await page.isVisible(`${shown} a.pg-cite`), 'the passages come with citations');
  await done(app);
});

// ---------- tests: history ----------
test('history: a chat survives a reload, opens from the list and from #chat=, can be deleted', async () => {
  const app = await openApp({ pageName: 'chat', content: false });
  const { page } = app;
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  await connectFake(page);
  fake.reset();
  await ask(page, 'How does PropertyGuru make money?', P);
  await waitDone(page, P);
  const before = await text(page, `${P} .pgx-chat-msg--assistant .pgx-chat-md`);
  const id = await page.evaluate(() => location.hash.slice(6));
  ok(/^chat_/.test(id), 'the address holds the chat id');
  eq(await text(page, `${P} .pgx-chat-main .pgx-chat-h`), 'How does PropertyGuru make money?', 'the title is the first question');
  await page.reload();
  await page.waitForSelector(`${P} .pgx-chat-msg--assistant .pgx-chat-md`);
  await page.evaluate(() => { const h1 = document.createElement('h1'); h1.textContent = 'AI chat'; document.getElementById('main').prepend(h1); }); // a reload loses the heading the test added
  eq(await text(page, `${P} .pgx-chat-msg--assistant .pgx-chat-md`), before, 'the same answer after a reload');
  eq(await text(page, `${P} .pgx-chat-msg--assistant details > summary`), 'Sources (3)', 'with its sources');
  eq(await page.$$eval(`${P} .pgx-chat-item`, (l) => l.length), 1, 'one chat in the list');
  eq(await page.evaluate(() => PGX.store.count('chats')), 1, 'kept in the browser store');
  await page.click(`${P} .pgx-chat-newbig`);
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  eq(await page.evaluate(() => location.hash), '', 'a new chat clears the address');
  await page.evaluate((i) => { location.hash = '#chat=' + i; }, id);
  await page.waitForSelector(`${P} .pgx-chat-msg--assistant .pgx-chat-md`);
  eq(await text(page, `${P} .pgx-chat-msg--assistant .pgx-chat-md`), before, '#chat= opens that chat');
  await page.click(`${P} .pgx-chat-newbig`);
  await page.click(`${P} .pgx-chat-item__open`);
  await page.waitForSelector(`${P} .pgx-chat-msg--assistant .pgx-chat-md`);
  eq(await page.getAttribute(`${P} .pgx-chat-item__open`, 'aria-current'), 'true', 'the open chat is marked in the list');
  await page.click(`${P} .pgx-chat-item__del`);
  ok(await page.isVisible(`${P} .pgx-chat-item__ask`), 'deleting asks first');
  await axeClean(page, 'full page, delete confirmation');
  await page.click(`${P} .pgx-chat-item__ask button:has-text("Keep")`);
  eq(await page.evaluate(() => PGX.store.count('chats')), 1, 'Keep keeps it');
  await page.click(`${P} .pgx-chat-item__del`);
  await page.click(`${P} .pgx-chat-item__ask button:has-text("Delete")`);
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  eq(await page.evaluate(() => PGX.store.count('chats')), 0, 'deleted from the store');
  ok(/No saved chats yet/.test(await text(page, `${P} .pgx-chat-list`)));
  await done(app);
});

test('drawer: the conversation returns after a reload in the same tab and the open state can be restored', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  const before = await text(page, `${D} .pgx-chat-md`);
  eq(await page.evaluate(() => sessionStorage.getItem('pgx.chat.drawer')), '1', 'open state is remembered for the tab');
  await page.reload();
  await page.evaluate(() => PGX.core.load(['chat']).then(() => PGX.chat.restoreDrawer()));
  await page.waitForSelector(`${D}.is-open .pgx-chat-md`);
  eq(await text(page, `${D} .pgx-chat-md`), before, 'the same conversation');
  eq(await page.evaluate(() => document.activeElement.classList.contains('pgx-chat-ta')), false, 'restoring does not steal the focus');
  await page.click(`${D} [aria-label="Close chat"]`);
  await page.reload();
  await page.evaluate(() => PGX.core.load(['chat']).then(() => PGX.chat.restoreDrawer()));
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => Boolean(document.querySelector('.pgx-chat-drawer'))), false, 'a closed drawer stays closed');
  await done(app);
});

test('page: ?q= asks once, starters come from the site index when it is there', async () => {
  const app = await openApp({ pageName: 'chat', content: false, search: '&q=What%20is%20PropertyGuru%3F' });
  const { page } = app;
  await page.waitForSelector(`${P} .pgx-chat-msg--assistant`);
  await waitDone(page, P);
  eq(await text(page, `${P} .pgx-chat-msg--user .pgx-chat-utext`), 'What is PropertyGuru?');
  ok(!/[?&]q=/.test(await page.evaluate(() => location.search)) && /page=chat/.test(await page.evaluate(() => location.search)), 'the question leaves the address, the rest stays');
  await page.reload();
  await page.waitForSelector(`${P} .pgx-chat-msg--user`);
  eq(await page.$$eval(`${P} .pgx-chat-msg--user`, (m) => m.length), 1, 'a reload does not ask again');
  await done(app);
  const early = await openApp({ pageName: 'chat', content: false, init: ['window.PG_INDEX = { starters: ["S one?","S two?","S three?","S four?","S five?","S six?","S seven?"] };'] });
  await early.page.waitForSelector(`${P} .pgx-chat-starter`);
  eq((await early.page.$$eval(`${P} .pgx-chat-starter`, (b) => b.map((x) => x.innerText.trim()))).join('|'), 'S one?|S two?|S three?|S four?|S five?|S six?', 'the first six site starters');
  await done(early);
  const late = await openApp({ pageName: 'chat', content: false, init: ['window.PGOracle.ready = (cb) => setTimeout(() => { window.PG_INDEX = { starters: ["Late one?","Late two?","Late three?","Late four?","Late five?","Late six?"] }; cb(); }, 30);'] });
  await late.page.waitForSelector(`${P} .pgx-chat-starter`);
  eq(await late.page.$eval(`${P} .pgx-chat-starter`, (b) => b.innerText.trim()), "What is PropertyGuru's business model?", 'defaults first');
  await late.page.focus(`${P} .pgx-chat-ta`);
  await late.page.waitForFunction(() => /Late one/.test(document.querySelector('.pgx-chat--page .pgx-chat-starter').innerText), null, { timeout: 5000 });
  await done(late);
});

// ---------- tests: the composer ----------
test('composer: Enter sends, Shift+Enter adds a line, an input method is respected, the box grows to eight lines', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  const ta = `${D} .pgx-chat-ta`;
  const oneLine = await page.$eval(ta, (t) => t.getBoundingClientRect().height);
  eq(await page.$eval(`${D} .pgx-chat-send`, (b) => b.disabled), true, 'Send waits for some text');
  await page.type(ta, 'line one');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('line two');
  eq(await page.inputValue(ta), 'line one\nline two', 'Shift+Enter adds a line');
  eq(await page.$$eval(`${D} .pgx-chat-msg--user`, (m) => m.length), 0, 'and does not send');
  ok((await page.$eval(ta, (t) => t.getBoundingClientRect().height)) > oneLine + 10, 'the box grew');
  const prevented = await page.evaluate(() => { const t = document.querySelector('.pgx-chat-drawer .pgx-chat-ta'); const e = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; });
  eq(prevented, false, 'Enter while an input method is composing is left to it');
  eq(await page.$$eval(`${D} .pgx-chat-msg--user`, (m) => m.length), 0, 'and does not send either');
  await page.fill(ta, Array.from({ length: 14 }, (_, i) => 'row ' + i).join('\n'));
  const big = await page.$eval(ta, (t) => { const s = getComputedStyle(t); return { h: t.getBoundingClientRect().height, ov: s.overflowY, line: parseFloat(s.lineHeight), pad: parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) }; });
  ok(big.h <= big.line * 8 + big.pad + 1 && big.h >= big.line * 7, `eight lines at most (${big.h})`);
  eq(big.ov, 'auto', 'then it scrolls');
  await page.fill(ta, 'first line\nsecond line');
  await page.keyboard.press('Enter');
  await waitDone(page);
  eq(await page.$eval(`${D} .pgx-chat-msg--user .pgx-chat-utext`, (p) => p.innerText), 'first line\nsecond line', 'line breaks are kept in the question');
  eq(await page.inputValue(ta), '', 'the box is emptied');
  eq(Math.round(await page.$eval(ta, (t) => t.getBoundingClientRect().height)), Math.round(oneLine), 'and shrinks back');
  await done(app);
});

test('connection menu: lists the connections, switches the active one and the answer follows', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await page.evaluate(async (url) => { await PGX.ai.save({ type: 'openai', label: 'Second AI', baseUrl: url + '/openai', model: 'gpt-second' }, { key: 'test-key', mode: 'session' }); }, fake.url);
  await page.click(`${D} .pgx-chat-pill`);
  await page.waitForFunction(() => document.querySelectorAll('.pgx-chat-drawer .pgx-chat-radio').length === 2);
  ok(await page.isChecked(`${D} .pgx-chat-radio:has-text("Fake AI") input`), 'the active one is selected');
  ok(/ai\/connect\.html$/.test(await page.getAttribute(`${D} .pgx-chat-pop a.btn`, 'href')), 'a link to manage connections');
  await axeClean(page, 'drawer, connection menu open');
  await page.check(`${D} .pgx-chat-radio:has-text("Second AI") input`);
  await page.waitForFunction(() => /Second AI/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-pill__label').textContent));
  eq(await text(page, `${D} .pgx-chat-pill__model`), 'gpt-second', 'the model is shown in the pill');
  ok(await page.evaluate(() => /^r:/.test(document.activeElement.dataset.k || '')), 'the keyboard focus stays on the radio after the menu redraws');
  await page.keyboard.press('Escape');
  await ask(page, 'Which AI answers?');
  await waitDone(page);
  eq(fake.requests[0].body.model, 'gpt-second', 'the request uses the chosen connection');
  await done(app);
});

test('options and scopes: remembered after a reload, used for the search and for the AI instructions', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await page.click(`${D} .pgx-chat-optbtn`);
  await axeClean(page, 'drawer, options open');
  const sel = `${D} .pgx-chat-opts select`;
  await page.selectOption(`${sel} >> nth=0`, 'designer');
  await page.selectOption(`${sel} >> nth=1`, 'TH');
  await page.selectOption(`${sel} >> nth=2`, '6');
  await page.click(`${D} .pgx-chat-chip[data-k="radar"]`);
  eq(await page.getAttribute(`${D} .pgx-chat-chip[data-k="radar"]`, 'aria-pressed'), 'false');
  await page.evaluate(() => { const o = PGX.rag.retrieve; window.__ropts = []; PGX.rag.retrieve = function (q, opts) { window.__ropts.push({ q, opts }); return o.call(this, q, opts); }; });
  await ask(page, 'What is the HDB loan?');
  await waitDone(page);
  const r = await page.evaluate(() => window.__ropts[0]);
  eq(r.opts.radar, false, 'radar is off'); eq(r.opts.oracle, true); eq(r.opts.maxSources, 6); ok(/Thailand$/.test(r.q), 'the market is added to the search words: ' + r.q);
  const system = fake.requests[0].body.messages[0].content;
  ok(/product or UX designer/.test(system) && /focused on Thailand/.test(system), 'the audience and market reach the AI instructions');
  await page.click(`${D} details.pgx-chat-sources > summary`);
  const note = await text(page, `${D} details.pgx-chat-sources .pgx-chat-searched`);
  ok(/Not searched: radar\./.test(note) && /Search words used: What is the HDB loan\? Thailand/.test(note), 'the note says what was and was not searched: ' + note);
  await page.reload();
  await openDrawer(page);
  await page.click(`${D} .pgx-chat-optbtn`);
  eq(await page.inputValue(`${sel} >> nth=0`), 'designer'); eq(await page.inputValue(`${sel} >> nth=1`), 'TH'); eq(await page.inputValue(`${sel} >> nth=2`), '6');
  eq(await page.getAttribute(`${D} .pgx-chat-chip[data-k="radar"]`, 'aria-pressed'), 'false', 'the scope choice is remembered');
  await page.click(`${D} .pgx-chat-chip[data-k="oracle"]`);
  await page.click(`${D} .pgx-chat-chip[data-k="mine"]`);
  ok(await page.isVisible(`${D} .pgx-chat-nosrc`), 'with nothing selected the drawer says no sources are searched');
  await done(app);
});

test('attachments and page context: used for one question, shown as chips, optionally kept in My knowledge', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  eq(await page.$$eval(`${D} button[aria-pressed]`, (b) => b.filter((x) => x.textContent.replace(/\s+/g, ' ').trim() === 'Use this page as context').length), 1, 'the page toggle has the full name');
  await page.click(`${D} .pgx-chat-chip[data-k="page"]`);
  eq(await page.getAttribute(`${D} .pgx-chat-chip[data-k="page"]`, 'aria-pressed'), 'true');
  await page.setInputFiles(`${D} input[type="file"]`, [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Zebra facts: the loan margin in the test file is 77 percent.') }, { name: 'broken.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 1, 2, 3, 0, 255, 254, 0, 0, 7, 8, 0]) }]);
  await page.waitForFunction(() => !/Reading/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-attached').innerText));
  eq(await page.$$eval(`${D} .pgx-chat-file`, (f) => f.length), 2, 'two chips');
  eq(await page.$$eval(`${D} .pgx-chat-file.is-error`, (f) => f.length), 1, 'the unreadable file is flagged with a reason');
  await axeClean(page, 'drawer, attached files (one unreadable)');
  await page.click(`${D} .pgx-chat-file.is-error .pgx-chat-file__x`);
  eq(await page.$$eval(`${D} .pgx-chat-file`, (f) => f.length), 1, 'and can be removed');
  await page.check(`${D} .pgx-chat-keep input`);
  await ask(page, 'What is the margin?');
  await waitDone(page);
  const body = fake.requests[0].body.messages.at(-1).content;
  ok(/ATTACHED FOR THIS QUESTION/.test(body) && /loan margin in the test file is 77 percent/.test(body), 'the file text is sent');
  ok(/This page:/.test(body) && /kestrel-77/.test(body), 'the page text is sent');
  const chips = await page.$$eval(`${D} .pgx-chat-ufiles li`, (l) => l.map((x) => x.textContent));
  ok(chips.some((c) => /notes\.txt/.test(c)) && chips.some((c) => /This page/.test(c)), 'the question shows what came with it');
  eq(await page.$eval(`${D} .pgx-chat-attached`, (e) => e.hidden), true, 'the files are used for this question only');
  await page.waitForFunction(() => PGX.kb.listLocal().then((l) => l.some((s) => s.fileName === 'notes.txt')) && true);
  eq(await page.evaluate(async () => (await PGX.kb.listLocal()).some((s) => s.fileName === 'notes.txt')), true, 'kept in My knowledge when asked');
  await ask(page, 'And a second question?');
  await waitDone(page);
  const second = fake.requests[1].body.messages.at(-1).content;
  ok(!/Zebra facts/.test(second.split('QUESTION')[0].split('ATTACHED FOR THIS QUESTION')[1] || ''), 'the file is not sent again');
  ok(/kestrel-77/.test(second), 'the page toggle stays on until it is turned off');
  await done(app);
});

test('a source without a web address: its citation jumps to the passage in the list', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await page.evaluate(() => PGX.kb.addText({ title: 'My field notes', text: 'Quokka research notes: the quokka loan rule is unusual and specific to the quokka market.' }));
  await page.click(`${D} .pgx-chat-chip[data-k="oracle"]`);
  await page.click(`${D} .pgx-chat-chip[data-k="radar"]`);
  await ask(page, 'quokka loan rule');
  await waitDone(page);
  const href = await page.getAttribute(`${D} a.pg-cite`, 'href');
  ok(/^#pgx-src-/.test(href), 'an in-page link: ' + href);
  await page.click(`${D} a.pg-cite`);
  ok(await page.$eval(`${D} details.pgx-chat-sources`, (d) => d.open), 'the list opens');
  eq(await page.evaluate(() => document.activeElement.classList.contains('pgx-chat-src')), true, 'the passage takes the focus');
  ok(/Your knowledge/.test(await text(page, `${D} .pgx-chat-src`)) && /quokka loan rule/.test(await text(page, `${D} .pgx-chat-src`)), 'kind and passage');
  await done(app);
});

test('safety: markup in an answer or a question is shown as text, never run', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await ask(page, 'MARKUP question: <b>bold</b>');
  await waitDone(page);
  const user = page.locator('.pgx-chat-drawer .pgx-chat-utext').last();
  const reply = page.locator('.pgx-chat-drawer .pgx-chat-md').last();
  ok((await user.innerText()).includes('<b>bold</b>'), 'the question is plain text');
  eq(await user.locator('b').count(), 0);
  eq(await reply.locator('mark').count(), 0, 'reply markup was not inserted into the DOM');
  ok(/Hello/.test(await reply.innerText()) && /bold/.test(await reply.innerText()), 'the answer stays readable');
  await done(app);
});

// ---------- tests: reports ----------
test('reports: answers are collected, Export opens the dialog with one global numbering, one answer or the whole chat can be exported', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  await ask(page, 'What are the loan rules?');
  await waitDone(page);
  await page.evaluate(async () => {
    await PGX.core.load(['ui-reports']);
    const original = PGX.reportsUi.exportDialog;
    window.__exports = [];
    PGX.reportsUi.exportDialog = function (r, opts) { window.__exports.push({ report: JSON.parse(JSON.stringify(r)), trigger: opts && opts.trigger && opts.trigger.textContent.trim() }); return original.call(PGX.reportsUi, r, opts); };
  });
  const add = (n) => page.locator(`${D} .pgx-chat-msg--assistant`).nth(n).locator('.pgx-chat-act:has-text("report")');
  await add(0).click();
  eq(await add(0).getAttribute('aria-pressed'), 'true', 'the button shows it is on');
  eq((await add(0).innerText()).trim(), 'Added to report');
  eq((await text(page, `${D} .pgx-chat-tray`)).replace(/\s+/g, ' ').trim().startsWith('1 answer in your report'), true, 'a tray counts the answers');
  await add(1).click();
  ok(/2 answers in your report/.test(await text(page, `${D} .pgx-chat-tray`)));
  await axeClean(page, 'drawer, report tray');
  await page.click(`${D} .pgx-chat-tray button:has-text("Export report")`);
  let ex = await page.evaluate(() => window.__exports);
  eq(ex.length, 1);
  const rep = ex[0].report;
  eq(rep.sources.length, 3, 'two answers cite the same three pages, so three sources, not six');
  ok(/^## How does PropertyGuru make money\?/.test(rep.markdown) && /## What are the loan rules\?/.test(rep.markdown), 'a heading per question');
  eq(rep.meta.provider, 'Fake AI'); eq(rep.meta.model, 'gpt-fake'); eq(rep.meta.mode, 'chat'); ok(/^chat_/.test(rep.chatId));
  ok(ex[0].trigger.includes('Export report'), 'the button that opened it is passed so the focus can return');
  ok(/\[1\]/.test(rep.markdown) && !/\[9\]/.test(rep.markdown), 'citations are renumbered and the dangling one is gone');
  const dialog = hasModule('ui-reports');
  if (dialog) {
    await page.waitForSelector('dialog[open]');
    await shot(page, 'export-dialog');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    eq(await page.evaluate(() => document.activeElement.textContent.includes('Export report')), true, 'the focus returns to the button that opened the dialog');
  }
  await page.locator(`${D} .pgx-chat-msg--assistant`).nth(1).locator('.pgx-chat-act:has-text("Export")').click();
  ex = await page.evaluate(() => window.__exports);
  eq(ex.length, 2);
  eq(ex[1].report.title, 'What are the loan rules?', 'one answer is titled by its question');
  ok(!/^##/.test(ex[1].report.markdown), 'and has no question heading');
  if (dialog) { await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog[open]')); }
  await page.click(`${D} .pgx-chat-strip .pgx-chat-linkbtn`);
  ex = await page.evaluate(() => window.__exports);
  eq(ex.length, 3);
  eq(ex[2].report.messages.length, 4, 'the whole chat comes with its conversation');
  eq(ex[2].report.includeConversation, true);
  if (dialog) { await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog[open]')); }
  await page.click(`${D} .pgx-chat-tray button:has-text("Clear")`);
  eq(await page.$eval(`${D} .pgx-chat-tray`, (t) => t.hidden), true, 'Clear empties the report tray');
  eq(await page.$$eval(`${D} .pgx-chat-act[aria-pressed="true"]`, (b) => b.length), 0, 'and the buttons reset');
  await done(app);
});

test('reports: when the export dialog cannot load, a Markdown file is saved instead', async () => {
  const app = await openApp();
  const { page } = app;
  await page.route('**/pgx-ui-reports.js', (r) => r.abort());
  await openDrawer(page);
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(`${D} .pgx-chat-act:has-text("Export")`)]);
  ok(/\.md$/.test(download.suggestedFilename()), 'a .md file: ' + download.suggestedFilename());
  const content = fs.readFileSync(await download.path(), 'utf8');
  ok(/PropertyGuru earns money/.test(content) && /Sources/.test(content) && /Revenue streams/.test(content), 'the answer and its sources');
  await page.waitForSelector('.pgx-toast');
  await done(app);
});

// ---------- tests: phones, the full page, server mode ----------
const smallTargets = (page) => page.evaluate(() => {
  const sel = '.pgx-chat-drawer button, .pgx-chat-drawer a[href], .pgx-chat-drawer input, .pgx-chat-drawer select, .pgx-chat-drawer textarea, .pgx-chat-drawer summary';
  return Array.from(document.querySelectorAll(sel)).filter((el) => {
    if (el.closest('[hidden]') || el.closest('.pgx-md') || el.type === 'hidden') return false; // links inside the answer text are inline links
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    const target = el.type === 'radio' || el.type === 'checkbox' ? el.closest('label') || el : el;
    const r = target.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5);
  }).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
});

test('mobile 390x844: a full-screen drawer, 44 px targets, the composer above the keyboard, axe clean in every state', async () => {
  const app = await openApp({ viewport: { width: 390, height: 844 }, mobile: true });
  const { page } = app;
  await page.tap('[data-pgx-open]');
  await page.waitForSelector(`${D}.is-open`);
  await page.waitForTimeout(400);
  const box = await page.evaluate(() => { const r = document.querySelector('.pgx-chat-drawer').getBoundingClientRect(); const top = document.elementFromPoint(195, 8); return { x: r.x, y: r.y, w: r.width, h: r.height, lock: getComputedStyle(document.documentElement).overflow, onTop: Boolean(top && top.closest('.pgx-chat-drawer')) }; });
  eq([box.x, box.y, box.w, box.h].join(), '0,0,390,844', 'the drawer fills the screen'); eq(box.lock, 'hidden', 'the page behind does not scroll'); ok(box.onTop, 'it covers the site header');
  eq((await smallTargets(page)).join(' | '), '', 'targets under 44 px, empty state');
  await shot(page, 'mobile-empty');
  await axeClean(page, 'mobile, empty');
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money? HOLD');
  await page.waitForFunction(() => { const b = document.querySelector('.pgx-chat-drawer .pgx-chat-md'); return b && b.innerText.length > 40; });
  await shot(page, 'mobile-streaming');
  await axeClean(page, 'mobile, streaming');
  eq((await smallTargets(page)).join(' | '), '', 'targets under 44 px, streaming');
  fake.release();
  await waitDone(page);
  await page.click(`${D} details.pgx-chat-sources > summary`);
  eq((await smallTargets(page)).join(' | '), '', 'targets under 44 px, answered');
  await shot(page, 'mobile-answered');
  await axeClean(page, 'mobile, answered');
  await ask(page, 'This will FAIL');
  await waitDone(page);
  eq((await smallTargets(page)).join(' | '), '', 'targets under 44 px, error');
  await shot(page, 'mobile-error');
  await axeClean(page, 'mobile, error');
  await page.fill(`${D} .pgx-chat-ta`, '');
  await page.setViewportSize({ width: 390, height: 430 });
  await page.waitForFunction(() => Math.round(document.querySelector('.pgx-chat-drawer').getBoundingClientRect().height) === 430);
  const kb = await page.evaluate(() => { const c = document.querySelector('.pgx-chat-drawer .pgx-chat-composer').getBoundingClientRect(); const t = document.querySelector('.pgx-chat-drawer .pgx-chat-ta').getBoundingClientRect(); const l = document.querySelector('.pgx-chat-drawer .pgx-chat-log').getBoundingClientRect(); return { bottom: c.bottom, ta: t.bottom, logH: l.height, vv: visualViewport.height, short: document.querySelector('.pgx-chat-drawer').classList.contains('is-short'), scopes: getComputedStyle(document.querySelector('.pgx-chat-drawer .pgx-chat-scopes')).display }; });
  ok(kb.bottom <= 431 && kb.ta <= 431, `the composer stays on screen when the keyboard takes space (${Math.round(kb.bottom)} of ${kb.vv})`);
  ok(kb.short && kb.scopes === 'none', 'the extra rows fold away while the keyboard is open');
  ok(kb.logH > 120, 'the conversation keeps some room: ' + Math.round(kb.logH));
  await shot(page, 'mobile-keyboard');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => Math.round(document.querySelector('.pgx-chat-drawer').getBoundingClientRect().height) === 844);
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.pgx-chat-drawer .pgx-chat-scopes')).display), 'flex', 'and come back afterwards');
  await page.tap(`${D} [aria-label="Chat history"]`);
  await page.waitForSelector(`${D} .pgx-chat-side.is-open`);
  await page.waitForTimeout(300);
  eq(await page.$eval(`${D} .pgx-chat-main`, (m) => m.inert), true, 'the conversation is inert behind the history panel');
  eq((await smallTargets(page)).join(' | '), '', 'targets under 44 px, history');
  await shot(page, 'mobile-history');
  await axeClean(page, 'mobile, history panel');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pgx-chat-drawer .pgx-chat-side').classList.contains('is-open'));
  eq(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Chat history', 'the focus returns to the history button');
  eq(await page.evaluate(() => document.querySelector('.pgx-chat-drawer').classList.contains('is-open')), true, 'the drawer stays open after the first Esc');
  await done(app);
});

test('full page: a history column beside the conversation, a panel on small screens, axe clean', async () => {
  const app = await openApp({ pageName: 'chat', content: false });
  const { page } = app;
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  const g = await page.evaluate(() => { const c = document.querySelector('.pgx-chat--page'); const side = c.querySelector('.pgx-chat-side').getBoundingClientRect(); return { side: Math.round(side.width), hist: getComputedStyle(c.querySelector('.pgx-chat-histbtn')).display, h: Math.round(c.getBoundingClientRect().height), bottom: Math.round(c.getBoundingClientRect().bottom), vh: innerHeight, banner: Boolean(c.querySelector('.pgx-chat-banner')) }; });
  eq(g.side, 276, 'a history column'); eq(g.hist, 'none', 'no history button while the column shows'); ok(g.bottom <= g.vh, `the composer is on screen at 1280x800 (${g.bottom} of ${g.vh})`); ok(g.banner, 'the no-AI banner shows');
  await shot(page, 'page-empty');
  await axeClean(page, 'full page, empty');
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money?', P);
  await waitDone(page, P);
  await shot(page, 'page-answered');
  await axeClean(page, 'full page, answered');
  await page.setViewportSize({ width: 800, height: 700 });
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.pgx-chat--page .pgx-chat-histbtn')).display !== 'none'), true, 'the history button appears');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.pgx-chat--page .pgx-chat-side')).visibility === 'hidden', null, { timeout: 4000 }).catch(() => {});
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.pgx-chat--page .pgx-chat-side')).visibility), 'hidden', 'and the column folds away');
  await page.click(`${P} .pgx-chat-histbtn`);
  await page.waitForSelector(`${P} .pgx-chat-side.is-open`);
  await page.waitForTimeout(300);
  eq(await page.$$eval(`${P} .pgx-chat-item`, (l) => l.length), 1, 'the chat is listed in the panel');
  await shot(page, 'page-narrow-history');
  await axeClean(page, 'full page, narrow, history panel open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pgx-chat--page .pgx-chat-side').classList.contains('is-open'));
  eq(await page.evaluate(() => document.activeElement.classList.contains('pgx-chat-histbtn')), true, 'the focus returns to the history button');
  await done(app);
});

test('server mode: shared knowledge appears as a scope when the Oracle server is running, and not in static files', async () => {
  needServer();
  const staticApp = await openApp({ pageName: 'chat', content: false });
  await staticApp.page.waitForSelector(`${P} .pgx-chat-scopes .pgx-chat-chip`);
  eq(await staticApp.page.evaluate(() => PGX.core.mode), 'static');
  eq(await staticApp.page.$$eval(`${P} .pgx-chat-chip[data-k="shared"]`, (c) => c.length), 0, 'no shared scope without a server');
  await done(staticApp);
  const app = await openApp({ base: oracle.base, pageName: 'chat', content: false });
  const { page } = app;
  await page.waitForSelector(`${P} .pgx-chat-chip[data-k="shared"]`);
  eq(await page.evaluate(() => PGX.core.mode), 'server');
  eq(await page.getAttribute(`${P} .pgx-chat-chip[data-k="shared"]`, 'aria-pressed'), 'true');
  await ask(page, 'How does PropertyGuru make money?', P);
  await waitDone(page, P);
  await page.click(`${P} details.pgx-chat-sources > summary`);
  ok(/shared knowledge \(0 hits\)/.test(await text(page, `${P} .pgx-chat-searched`)), 'the shared scope was searched: ' + (await text(page, `${P} .pgx-chat-searched`)));
  await page.click(`${P} .pgx-chat-chip[data-k="shared"]`);
  await page.reload();
  await page.waitForSelector(`${P} .pgx-chat-chip[data-k="shared"]`);
  eq(await page.getAttribute(`${P} .pgx-chat-chip[data-k="shared"]`, 'aria-pressed'), 'false', 'the choice is remembered');
  await done(app);
});

// ---------- tests: smaller behaviours ----------
test('attachments: files dropped on the chat are attached, with a drop zone while dragging', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await page.evaluate(() => {
    window.__dt = new DataTransfer();
    window.__dt.items.add(new File(['Dropped text: the quokka margin is 12 percent.'], 'dropped.txt', { type: 'text/plain' }));
    const chat = document.querySelector('.pgx-chat-drawer .pgx-chat');
    for (const type of ['dragenter', 'dragover']) chat.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  });
  ok(await page.isVisible(`${D} .pgx-chat-drop`), 'a drop zone shows while a file is dragged over');
  await page.evaluate(() => document.querySelector('.pgx-chat-drawer .pgx-chat').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__dt })));
  await page.waitForFunction(() => /dropped\.txt/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-attached').innerText) && !/Reading/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-attached').innerText));
  ok(!(await page.isVisible(`${D} .pgx-chat-drop`)), 'the drop zone goes away');
  eq(await page.$$eval(`${D} .pgx-chat-file`, (f) => f.length), 1, 'one chip for the dropped file');
  await done(app);
});

test('reduced motion: the drawer slides without animation and the dots stand still', async () => {
  const app = await openApp();
  const { page } = app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDrawer(page);
  const r = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.className = 'pgx-chat-dots';
    probe.appendChild(document.createElement('i'));
    document.querySelector('.pgx-chat-drawer .pgx-chat').appendChild(probe);
    const anim = getComputedStyle(probe.firstChild).animationName;
    probe.remove();
    return { duration: getComputedStyle(document.querySelector('.pgx-chat-drawer')).transitionDuration, anim };
  });
  eq(r.duration, '0s', 'no slide'); eq(r.anim, 'none', 'no bouncing dots');
  await done(app);
});

test('on the chat page, the header button and Ask links use the page chat instead of opening a second one', async () => {
  const app = await openApp({ pageName: 'chat', content: false });
  const { page } = app;
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  await page.click('[data-pgx-open]');
  await page.waitForFunction(() => document.activeElement.classList.contains('pgx-chat-ta'));
  eq(await page.$$eval('.pgx-chat-drawer', (d) => d.length), 0, 'no drawer, the page chat takes the focus');
  await page.evaluate(() => PGXLauncher.ask('What is PropertyGuru?'));
  await page.waitForSelector(`${P} .pgx-chat-msg--user`);
  eq(await text(page, `${P} .pgx-chat-msg--user .pgx-chat-utext`), 'What is PropertyGuru?', 'an Ask link asks in the page chat');
  await waitDone(page, P);
  await page.evaluate(() => PGXLauncher.ask('What is a TDSR?'));
  await page.waitForFunction(() => document.querySelector('.pgx-chat--page .pgx-chat-msg--user .pgx-chat-utext') && document.querySelector('.pgx-chat--page .pgx-chat-msg--user .pgx-chat-utext').innerText === 'What is a TDSR?');
  eq(await page.$$eval(`${P} .pgx-chat-msg--user`, (m) => m.length), 1, 'a new topic starts a new chat');
  await waitDone(page, P);
  eq(await page.$$eval(`${P} .pgx-chat-item`, (l) => l.length), 2, 'and the first chat stays in the list');
  eq(await page.$$eval('.pgx-chat-drawer', (d) => d.length), 0);
  await done(app);
});

test('a question that never got an answer is offered again with Retry', async () => {
  const app = await openApp({ pageName: 'chat', content: false });
  const { page } = app;
  await connectFake(page);
  await page.evaluate(() => { const t = new Date().toISOString(); return PGX.store.put('chats', { id: 'chat_interrupted', title: 'Half done', createdAt: t, updatedAt: t, messages: [{ id: 'm1', role: 'user', content: 'Unanswered question', at: t }], settings: {} }); });
  await page.evaluate(() => { location.hash = '#chat=chat_interrupted'; });
  await page.waitForSelector(`${P} .pgx-chat-callout`);
  ok(/did not get an answer/.test(await text(page, `${P} .pgx-chat-callout`)), 'says what happened');
  await page.click(`${P} .pgx-chat-callout button:has-text("Retry")`);
  await waitDone(page, P);
  ok(/PropertyGuru earns money/.test(await text(page, `${P} .pgx-chat-md`)), 'the answer arrives');
  await done(app);
});

test('Copy puts the answer as Markdown on the clipboard; Jump to latest returns to the end of a long answer', async () => {
  const app = await openApp();
  const { page, ctx } = app;
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openDrawer(page);
  await connectFake(page);
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  await page.click(`${D} .pgx-chat-act:has-text("Copy")`);
  await page.waitForFunction(() => /Copied/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-act').innerText));
  eq(await page.evaluate(() => navigator.clipboard.readText()), REPLY_1, 'the raw Markdown, with its citation numbers');
  await page.evaluate(() => { document.querySelector('.pgx-chat-drawer .pgx-chat-log').scrollTop = 0; });
  await page.waitForSelector(`${D} .pgx-chat-jump:not([hidden])`);
  await page.click(`${D} .pgx-chat-jump`);
  await page.waitForFunction(() => { const l = document.querySelector('.pgx-chat-drawer .pgx-chat-log'); return l.scrollHeight - l.scrollTop - l.clientHeight < 5; });
  eq(await page.$eval(`${D} .pgx-chat-jump`, (b) => b.hidden), true, 'the button goes away at the end');
  await done(app);
});

test('an error that repeats the request headers never puts the key on screen or in a saved chat', async () => {
  needMock();
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await connectMock(page);
  mock.setScenario('echo-key');
  await ask(page, 'How does PropertyGuru make money?');
  await waitDone(page);
  mock.setScenario('normal');
  ok((await text(page, `${D} .pgx-chat-callout`)).length > 20, 'an explanation is shown');
  const html = await page.content();
  ok(!html.includes('test-key') && !/Bearer/i.test(await text(page, `${D} .pgx-chat-callout`)), 'the key is not on screen');
  const saved = await page.evaluate(async () => JSON.stringify(await PGX.store.all('chats')) + JSON.stringify(localStorage));
  ok(!saved.includes('test-key'), 'the key is not in the saved chat or the saved settings');
  await done(app);
});

// ---------- tests: the built site ----------
let built;
test('built site: the chat page and a content page work with the real search, layout and styles', async () => {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(distDir, 'ai', 'chat.html'))) throw new Skip('dist/ai/chat.html is not built');
  built = built || await startStatic(distDir);
  const css = ['base', 'pages', 'chat', 'connect', 'knowledge', 'reports', 'radar'].map((n) => path.join(ROOT, 'src', 'assets', 'css', 'ai', `${n}.css`)).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // the built copy of the scripts and styles may be older than the source, so the source files are laid over it
  await ctx.route('**/assets/js/ai/*.js', (r) => { const f = path.join(AI_DIR, path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'text/javascript' }) : r.continue(); });
  await ctx.route('**/assets/css/ai.css', (r) => r.fulfill({ body: css, contentType: 'text/css' }));
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  opened.push({ ctx, page, problems });
  const open = async (url) => { for (let i = 0; i < 5; i++) { const r = await page.goto(url); if (r && r.ok()) return; await new Promise((x) => setTimeout(x, 1000)); } throw new Error('could not open ' + url); }; // the site may be rebuilt while this runs
  await open(`${built.url}/ai/chat.html`);
  await page.waitForSelector(`${P} .pgx-chat-empty`);
  await page.getByRole('button', { name: 'Use search only', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.pgx-chat-pill__label')?.textContent === 'Search only');
  const first = await page.$eval(`${P} .pgx-chat-starter`, (b) => b.innerText.trim());
  await page.click(`${P} .pgx-chat-starter >> nth=0`);
  await waitDone(page, P, 60000);
  const msg = `${P} .pgx-chat-msg--assistant`;
  const cites = await page.$$eval(`${msg} a.pg-cite`, (a) => a.map((x) => x.getAttribute('href')));
  ok(cites.length >= 1 && cites.every((h) => /^\.\.\/[\w/-]+\.html(#[\w-]+)?$/.test(h)), `real Oracle pages are cited with relative links: ${cites.join()} (asked: ${first})`);
  await page.click(`${msg} details.pgx-chat-sources > summary`);
  ok(/Oracle pages are current as of 1 December 2026|Oracle pages are current as of \d/.test(await text(page, `${msg} details.pgx-chat-sources`)), 'the as-of date comes from the site footer');
  eq(await page.evaluate(() => { const c = document.querySelector('.pgx-chat--page').getBoundingClientRect(); return c.bottom <= innerHeight + 1; }), true, 'the chat fits the window below the page heading');
  const violations = async (sel) => (await page.evaluate(async (s) => { if (!window.axe) return null; const r = await axe.run({ include: [[s]] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] }); return r.violations.map((v) => v.id + ' ' + v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')); }, sel));
  await page.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  eq((await violations('.pgx-chat--page')).join(' ;; '), '', 'axe inside the chat on the built page');
  await shot(page, 'built-page-answered');
  await open(`${built.url}/lending/index.html`);
  await page.click('[data-pgx-open]');
  await page.waitForSelector(`${D}.is-open`);
  ok(await page.isVisible(`${D} .pgx-chat-chip[data-k="page"]`), 'a content page offers to use its text');
  await ask(page, 'Which loan rules matter most for a mortgage tool in Malaysia?');
  await waitDone(page, D, 60000);
  ok(/Malaysia/i.test(await text(page, `${D} .pgx-chat-msg--assistant`)), 'a real answer about Malaysia');
  await shot(page, 'built-content-drawer');
  await page.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  eq((await violations(D)).join(' ;; '), '', 'axe inside the drawer on a built content page');
  const left = problems.filter((p) => !IGNORED.test(p));
  if (left.length) throw new Error('Browser problems: ' + left.slice(0, 3).join(' || '));
});

test('bundled model: real on-device answers from the Oracle and an attachment, with no external requests or relay', async () => {
  built = built || await startStatic(path.join(ROOT, 'dist'));
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const blocked = [], modelReads = [];
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== built.url || url.pathname.startsWith('/api/')) { blocked.push(url.pathname); return route.abort(); }
    if (url.pathname.includes('.gguf')) modelReads.push(url.pathname);
    return route.continue();
  });
  const page = await ctx.newPage();
  opened.push({ ctx, page, problems: [] });
  await page.goto(built.url + '/ai/chat.html');
  await page.getByRole('button', { name: 'Use search only', exact: true }).waitFor();
  eq(modelReads.length, 0, 'reading the site does not load the weights');
  await ask(page, 'What does loan-to-value (LTV) mean for a home loan? Answer in one sentence.', P);
  await waitDone(page, P, 120000);
  const answer = page.locator(`${P} .pgx-chat-msg--assistant`).last();
  const body = await answer.locator('.pgx-chat-md').innerText();
  ok(/(ratio|percent|value of|property.{0,30}value)/i.test(body), 'a generated answer about loan-to-value: ' + body);
  ok(await answer.locator('.pgx-chat-srclist a').count() > 0, 'the evidence links to actual Oracle pages');
  eq(modelReads.join(','), MODEL_PARTS.map(p => '/assets/local-ai/' + p.file).join(','), 'every part came from the local site, once and in order');
  // The text reader is lazy too; open it before disconnecting this already-loaded hosted page.
  await page.setInputFiles(`${P} input[type="file"]`, { name: 'handover-note.txt', mimeType: 'text/plain', buffer: Buffer.from('Handover note: the sample apartment has a turquoise key pouch. Leave the pouch at reception after the viewing.') });
  await page.locator(`${P} .pgx-chat-keep`).waitFor();
  await ctx.setOffline(true);
  await ask(page, 'Summarize the attached handover note in one sentence including the colour of the key pouch.', P);
  await waitDone(page, P, 120000);
  const summary = await answer.locator('.pgx-chat-md').innerText();
  ok(/turquoise/i.test(summary), 'a generated summary of the attachment while offline: ' + summary);
  ok(/handover-note\.txt/.test(await answer.locator('.pgx-chat-srclist').textContent()), 'the attachment is a numbered source');
  eq(blocked.join(', '), '', 'no request attempted an external origin or an Oracle API');
});

test('bundled model: an incomplete package gives a visible error and search still works without a provider', async () => {
  built = built || await startStatic(path.join(ROOT, 'dist'));
  const ctx = await browser.newContext();
  const blocked = [];
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== built.url || u.pathname.startsWith('/api/')) { blocked.push(u.pathname); return route.abort(); }
    if (u.pathname === '/assets/local-ai/' + MODEL_PARTS[1].file) return route.fulfill({ status: 404, body: '' });
    return route.continue();
  });
  const page = await ctx.newPage();
  opened.push({ ctx, page, problems: [] });
  await page.goto(built.url + '/ai/chat.html');
  await page.getByRole('button', { name: 'Use search only', exact: true }).waitFor();
  await ask(page, 'Singapore home loan fees', P);
  await waitDone(page, P, 20000);
  ok(/model part could not be opened/i.test(await text(page, '.pgx-chat-notes')), 'the error is not presented as a generated answer');
  await page.click(`${P} .pgx-chat-pill`);
  await page.getByRole('radio', { name: /Search only/ }).check();
  await page.click(`${P} .pgx-chat-pill`);
  await ask(page, 'Singapore stamp duty', P);
  await waitDone(page, P);
  ok(/Search only/.test(await page.locator(`${P} .pgx-chat-msg--assistant`).last().innerText()), 'passage search is still usable');
  eq(blocked.join(', '), '', 'failure never falls back to an AI service');
});

test('honest about gaps: no matching sources, a long question title, and Stop while the passages are still being searched', async () => {
  const app = await openApp();
  const { page } = app;
  await openDrawer(page);
  await ask(page, 'zzzz nothing matches this');
  await waitDone(page);
  ok(/could not find anything/.test(await text(page, `${D} .pgx-chat-md`)), 'without an AI, a plain "nothing found" answer');
  ok(/Searched: Oracle pages \(0 hits\)/.test(await text(page, `${D} .pgx-chat-searched`)), 'and what was searched');
  await connectFake(page);
  await ask(page, 'zzzz still nothing');
  await waitDone(page);
  const last = `${D} .pgx-chat-msg--assistant:last-of-type`;
  ok(/No sources matched/.test(await text(page, `${last} .pgx-chat-callout`)) && /general knowledge/.test(await text(page, `${last} .pgx-chat-callout`)), 'an AI answer with no sources says it is general knowledge');
  const long = 'Please explain the difference between an HDB concessionary loan and a bank loan for a first-time buyer in Singapore';
  await page.click(`${D} [aria-label="New chat"]`);
  await ask(page, long);
  await waitDone(page);
  const title = (await page.evaluate(async () => (await PGX.store.all('chats')).map((c) => c.title))).find((t) => t.startsWith('Please explain'));
  ok(title.length <= 60 && title.length >= 55, `the title is the first question, cut at 60 characters (${title.length})`);
  ok(title.endsWith('\u2026'), 'and ends with an ellipsis: ' + title);
  await page.click(`${D} [aria-label="New chat"]`);
  await page.evaluate(() => { const o = PGX.rag.retrieve; PGX.rag.retrieve = function (q, opts) { return new Promise((r) => setTimeout(r, 1500)).then(() => o.call(this, q, opts)); }; });
  fake.reset();
  await ask(page, 'A slow search question');
  await page.waitForFunction(() => /Searching the Oracle/.test(document.querySelector('.pgx-chat-drawer .pgx-chat-status').innerText));
  eq(await page.getAttribute(`${D} .pgx-chat-send`, 'data-mode'), 'stop', 'Stop is available during the search');
  await page.click(`${D} .pgx-chat-send`);
  await waitDone(page);
  ok(/No text was written/.test(await text(page, `${D} .pgx-chat-notes`)) && /Stopped/.test(await text(page, `${D} .pgx-chat-badges`)), 'stopped before any text');
  eq(fake.requests.length, 0, 'the AI was never asked');
  await done(app);
});

// ---------- run ----------
async function main() {
  const filter = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  site = await startStatic();
  fake = await startFakeAI();
  try {
    const m = await import('../helpers/mock-providers.mjs');
    mock = await m.startMockProviders({ port: 0 });
  } catch (e) { console.log(`note: mock AI providers unavailable (${e.message})`); }
  try {
    const h = await import('../helpers/server-harness.mjs');
    oracle = await h.startOracle({ dist: h.UI_DIST });
  } catch (e) { console.log(`note: the Oracle server did not start (${String(e.message).split('\n')[0]}); server-mode checks are skipped`); }
  browser = await chromium.launch({ channel: 'msedge' });
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const t of tests) {
    if (filter.length && !filter.some((f) => t.name.includes(f))) continue;
    const t0 = Date.now();
    opened = [];
    try {
      await t.fn();
      passed++;
      console.log(`  ok    ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
      if (e instanceof Skip) { skipped++; console.log(`  skip  ${t.name}: ${e.message}`); continue; }
      failed++;
      console.log(`  FAIL  ${t.name}\n        ${String(e.message).split('\n').join('\n        ')}`);
      const o = opened[opened.length - 1];
      if (o) {
        const file = path.join(SHOTS, `failed-${failed}.png`);
        await o.page.screenshot({ path: file }).then(() => console.log(`        screenshot: ${file}`), () => {});
        console.log('        chat text: ' + (await o.page.evaluate(() => { const d = document.querySelector('.pgx-chat-drawer, .pgx-chat--page'); return d ? d.innerText.replace(/\s+/g, ' ').slice(-600) : '(no chat on the page)'; }).catch(() => '(page closed)')));
        if (o.problems.length) console.log('        browser problems: ' + o.problems.slice(0, 5).join(' || '));
      }
    } finally {
      for (const o of opened) await o.ctx.close().catch(() => {}); // a failed test may leave its browser context open
    }
  }
  await browser.close();
  await Promise.all([site.close(), fake.close(), mock && mock.close(), oracle && oracle.stop(), built && built.close()].filter(Boolean));
  console.log(`\n${passed} passed, ${failed} failed, ${skipped} skipped. Screenshots: ${SHOTS}`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
