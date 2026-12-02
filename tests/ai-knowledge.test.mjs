import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createStore } from '../server/lib/store.mjs';
import { createSecretBox } from '../server/lib/secrets.mjs';
import { createKnowledge, rewriteUrl } from '../server/lib/knowledge.mjs';
import { createSafeExtract } from '../server/lib/extract-safe.mjs';
import { FetchError } from '../server/lib/fetcher.mjs';

const require = createRequire(import.meta.url);
const extract = require('../src/assets/js/ai/pgx-extract.js');
const chunkLib = require('../src/assets/js/ai/pgx-chunk.js');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-kn-'));
  const store = createStore(path.join(dir, 'data'));
  const secretBox = createSecretBox({ keyFile: path.join(dir, 'secret.key') });
  let clock = Date.parse('2026-12-02T08:00:00Z');
  const now = () => clock;
  const calls = [];
  let behaviour = () => ({ status: 200, bytes: Buffer.from('<html><head><title>Rates</title></head><body><main><p>The policy rate is two point five percent this quarter.</p></main></body></html>'), contentType: 'text/html', etag: '"a"' });
  const fetchResource = async (url, opts) => {
    calls.push({ url, opts });
    const r = behaviour(url, opts, calls.length);
    if (r instanceof Error) throw r;
    if (opts.etag && r.etag === opts.etag) return { status: 304, notModified: true, finalUrl: url };
    return { status: 200, notModified: false, finalUrl: url, ...r };
  };
  const config = { limits: { sources: 5, fetchBytes: 1 << 20 }, scheduler: { defaultIntervalMin: 1440 }, allowPrivate: false };
  const make = (reader = extract) => createKnowledge({ store, secretBox, config, fetchResource, extract: reader, chunkLib, log: { info() {}, warn() {}, error() {} }, now });
  return { dir, store, make, calls, advance: (ms) => { clock += ms; }, setBehaviour: (f) => { behaviour = f; }, config, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('share links are turned into links that return the real content', () => {
  assert.equal(rewriteUrl('https://docs.google.com/document/d/ABC123/edit?usp=sharing'), 'https://docs.google.com/document/d/ABC123/export?format=txt');
  assert.equal(rewriteUrl('https://docs.google.com/spreadsheets/d/SHEET9/edit#gid=0'), 'https://docs.google.com/spreadsheets/d/SHEET9/export?format=csv');
  assert.equal(rewriteUrl('https://docs.google.com/presentation/d/SLIDES/edit'), 'https://docs.google.com/presentation/d/SLIDES/export?format=txt');
  assert.equal(rewriteUrl('https://github.com/acme/repo/blob/main/docs/guide.md'), 'https://raw.githubusercontent.com/acme/repo/main/docs/guide.md');
  assert.equal(rewriteUrl('https://www.dropbox.com/s/abc/file.pdf?dl=0'), 'https://www.dropbox.com/s/abc/file.pdf?dl=1');
  assert.equal(rewriteUrl('https://example.org/page'), 'https://example.org/page');
  assert.equal(rewriteUrl('not a url'), 'not a url');
});

test('scheduled refresh: only due links, change detection, history and backoff', async () => {
  const t = setup();
  try {
    const kn = t.make();
    const src = await kn.addLink({ url: 'https://example.org/rates', refresh: { mode: 'auto', everyMin: 60 } });
    assert.equal(src.status, 'ok');
    assert.equal(src.title, 'Rates');
    assert.equal(src.refresh.everyMin, 60);
    assert.ok(Date.parse(src.nextDueAt) >= Date.parse('2026-12-02T09:00:00Z'));
    const manual = await kn.addLink({ url: 'https://example.org/manual', refresh: { mode: 'manual' } });
    assert.equal(manual.nextDueAt, undefined);
    const before = t.calls.length;

    assert.deepEqual(await kn.refreshDue(), { checked: 0, changed: 0, failed: 0 }, 'nothing is due yet');
    t.advance(2 * 3600_000);
    const r1 = await kn.refreshDue();
    assert.equal(r1.checked, 1, 'only the auto link is due, never the manual one');
    assert.equal(t.calls.length, before + 1);
    assert.equal(t.calls.at(-1).opts.etag, '"a"', 'sends the stored etag');
    let list = await kn.list();
    assert.equal(list.find((s) => s.id === src.id).history[0].status, 'unchanged');

    t.setBehaviour(() => ({ bytes: Buffer.from('<html><head><title>Rates</title></head><body><main><p>The policy rate was cut to two percent today.</p></main></body></html>'), contentType: 'text/html', etag: '"b"' }));
    t.advance(2 * 3600_000);
    const r2 = await kn.refreshDue();
    assert.equal(r2.changed, 1);
    assert.ok((await kn.search('policy rate cut two percent')).some((h) => /cut to two percent/.test(h.chunk.text)));
    assert.ok(!(await kn.search('two point five percent')).some((h) => h.source.id === src.id && /point five/.test(h.chunk.text)), 'the old text is replaced');

    // same text under a new etag: fetched again, recorded as identical
    t.setBehaviour(() => ({ bytes: Buffer.from('<html><head><title>Rates</title></head><body><main><p>The policy rate was cut to two percent today.</p></main></body></html>'), contentType: 'text/html', etag: '"c"' }));
    t.advance(2 * 3600_000);
    await kn.refreshDue();
    list = await kn.list();
    const h = list.find((s) => s.id === src.id).history;
    assert.equal(h[0].status, 'unchanged');
    assert.match(h[0].note, /identical/);

    // failures back off and keep the last good copy
    t.setBehaviour(() => new FetchError('status', 'The site answered 503. Try again later.', { status: 503 }));
    const gaps = [];
    for (let i = 0; i < 4; i++) {
      t.advance(30 * 3600_000);
      await kn.refreshDue();
      const s = (await kn.list()).find((x) => x.id === src.id);
      assert.equal(s.status, 'error');
      assert.match(s.error, /503/);
      gaps.push(Date.parse(s.nextDueAt) - Date.parse(s.lastFetchedAt));
    }
    assert.ok(gaps[3] > gaps[0], `backoff grows: ${gaps.join(', ')}`);
    assert.ok(gaps.every((g) => g <= 25 * 3600_000), 'never longer than about a day');
    assert.ok((await kn.search('policy rate cut two percent')).length >= 1, 'the last good copy still answers');
    for (let i = 0; i < 30; i++) await kn.refresh(src.id);
    assert.ok((await kn.list()).find((x) => x.id === src.id).history.length <= 20, 'history is capped at 20');
  } finally { t.cleanup(); }
});

test('login-gated links are blocked with advice, secrets are encrypted and never returned', async () => {
  const t = setup();
  try {
    const kn = t.make();
    t.setBehaviour(() => new FetchError('login_required', 'This page needs you to sign in.', { status: 401 }));
    const src = await kn.addLink({ url: 'https://intranet.example/doc', auth: { type: 'bearer', token: 'tok-SECRET-1234' } });
    assert.equal(src.status, 'blocked');
    assert.equal(src.authType, 'bearer');
    assert.ok(!JSON.stringify(src).includes('tok-SECRET-1234'));
    assert.equal(t.calls[0].opts.auth.token, 'tok-SECRET-1234', 'the fetcher receives the decrypted secret');
    const onDisk = fs.readFileSync(path.join(t.dir, 'data/knowledge/auth.json'), 'utf8');
    assert.ok(!onDisk.includes('tok-SECRET-1234'));
    const basic = await kn.update(src.id, { auth: { type: 'basic', username: 'priya', password: 'pw-SECRET' } });
    assert.equal(basic.authType, 'basic');
    assert.equal(basic.authHint, 'priya');
    assert.ok(!JSON.stringify(basic).includes('pw-SECRET'));
    await assert.rejects(() => kn.update(src.id, { auth: { type: 'telepathy' } }), /Unknown sign-in type/);
    const cleared = await kn.update(src.id, { auth: { type: 'none' } });
    assert.equal(cleared.authType, 'none');
    assert.ok(!fs.readFileSync(path.join(t.dir, 'data/knowledge/auth.json'), 'utf8').includes('priya'));
  } finally { t.cleanup(); }
});

test('input checks, limits, schedule minimum and persistence across restarts', async () => {
  const t = setup();
  try {
    let kn = t.make();
    await assert.rejects(() => kn.addLink({ url: 'ftp://example.org/x' }), /http and https/);
    await assert.rejects(() => kn.addLink({ url: 'banana' }), /web address/);
    const a = await kn.addLink({ url: 'https://example.org/one', refresh: { mode: 'auto', everyMin: 1 } });
    assert.equal(a.refresh.everyMin, 15, 'the minimum refresh interval is 15 minutes');
    await assert.rejects(() => kn.addLink({ url: 'https://example.org/one' }), /already/);
    await kn.addContent({ kind: 'text', title: 'Notes', text: 'Tenure and loan to value limits differ by property type in Singapore.' });
    await kn.addContent({ kind: 'file', name: 'sheet.csv', mime: 'text/csv', bytes: Buffer.from('country,rate\nThailand,2.1\nVietnam,6.4\n') });
    await assert.rejects(() => kn.addContent({ kind: 'text', title: 'Empty', text: '  ' }), /readable text/);
    await kn.addContent({ kind: 'text', title: 'Third', text: 'A third note with enough words to be indexed properly.' });
    await kn.addContent({ kind: 'text', title: 'Fourth', text: 'A fourth note with enough words to be indexed properly.' });
    await assert.rejects(() => kn.addContent({ kind: 'text', title: 'Sixth', text: 'One more note beyond the limit of five sources.' }), /at most 5 sources/);

    kn = t.make(); // a new manager reads everything back from disk
    const list = await kn.list();
    assert.equal(list.length, 5);
    assert.ok((await kn.search('loan to value Singapore')).some((h) => h.source.title === 'Notes'));
    assert.ok((await kn.search('Vietnam 6.4')).some((h) => h.source.fileName === 'sheet.csv'));
    const notes = list.find((s) => s.title === 'Notes');
    assert.equal((await kn.refresh(notes.id).catch((e) => e.message)).toString(), 'Uploaded files and pasted text cannot be refreshed. Add the new version instead.');
    assert.equal(await kn.remove(notes.id), true);
    assert.equal(await kn.remove(notes.id), false);
    assert.ok(!fs.existsSync(path.join(t.dir, `data/knowledge/chunks/${notes.id}.json`)));
    assert.equal((await kn.search('loan to value Singapore')).filter((h) => h.source.id === notes.id).length, 0);
    const stats = await kn.stats();
    assert.equal(stats.sources, 4);
  } finally { t.cleanup(); }
});

test('a refresh interval is always a sane whole number of minutes, so one odd value cannot stop every refresh', async () => {
  const t = setup();
  try {
    const kn = t.make();
    const a = await kn.addLink({ url: 'https://example.org/a', refresh: { mode: 'auto', everyMin: 1e20 } });
    assert.equal(a.refresh.everyMin, 43200, 'capped at a month');
    assert.ok(Number.isFinite(Date.parse(a.nextDueAt)), 'a due time that can be written down');
    for (const bad of [Infinity, -5, 'soon', NaN, null]) {
      const u = await kn.update(a.id, { refresh: { mode: 'auto', everyMin: bad } });
      assert.equal(u.refresh.everyMin, 1440, `${bad} falls back to the default`);
      assert.ok(Number.isFinite(Date.parse(u.nextDueAt)));
    }
    const b = await kn.addLink({ url: 'https://example.org/b', refresh: { mode: 'auto', everyMin: 60 } });

    // A file saved by an earlier version with an absurd value is repaired on load, and the other sources still refresh.
    const file = path.join(t.dir, 'data/knowledge/sources.json');
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const bad = raw.find((s) => s.id === a.id);
    bad.refresh.everyMin = 1e20;
    bad.nextDueAt = new Date(Date.parse('2026-12-02T07:00:00Z')).toISOString();
    raw.find((s) => s.id === b.id).nextDueAt = new Date(Date.parse('2026-12-02T07:00:00Z')).toISOString();
    fs.writeFileSync(file, JSON.stringify(raw));
    const kn2 = t.make();
    const run = await kn2.refreshDue();
    assert.equal(run.checked, 2, 'both due sources were refreshed');
    const after = await kn2.list();
    assert.equal(after.find((s) => s.id === a.id).refresh.everyMin, 43200);
    assert.ok(after.every((s) => Number.isFinite(Date.parse(s.nextDueAt))));
  } finally { t.cleanup(); }
});

test('link addresses cannot hide secrets: user names are refused, visitors see only where a link is, odd labels are dropped', async () => {
  const t = setup();
  t.config.limits.sources = 50;
  try {
    const kn = t.make();
    await assert.rejects(() => kn.addLink({ url: 'https://bob:hunter2@example.org/doc' }), /user name or password/);
    const src = await kn.addLink({ url: 'https://example.org/doc.pdf?sig=SECRET123&page=2&access_token=tok9', auth: { type: 'basic', username: 'priya', password: 'pw' } });
    const manager = (await kn.list())[0];
    assert.match(manager.url, /sig=SECRET123/, 'a person who manages sources sees the address they typed');
    assert.equal(manager.authHint, 'priya');
    const viewer = (await kn.list({ redact: true }))[0];
    const shown = JSON.stringify(viewer);
    assert.ok(!shown.includes('SECRET123') && !shown.includes('tok9'), shown);
    assert.equal(viewer.url, 'https://example.org/', 'a link that needs a sign-in shows only its site');
    assert.equal(viewer.authHint, undefined);
    assert.equal((await kn.get(src.id, { redact: true })).authHint, undefined);
    const hits = await kn.search('policy rate', { redact: true });
    assert.ok(hits.length > 0 && !JSON.stringify(hits).includes('SECRET123'));
    assert.match(JSON.stringify(await kn.search('policy rate')), /SECRET123/, 'unredacted search is unchanged');

    // Whatever the secret is called or wherever it hides, a visitor never sees the query, the fragment, a user name or a ;matrix parameter.
    const sneaky = [
      'https://example.org/a/report.pdf?licenseKey=K1&userKey=K2&pass=K3&pw=K4&ticket=K5&otp=K6&inviteCode=K7&hash=K8&k=K9&t=K10&resourcekey=K11',
      'https://example.org/b/report.pdf?a=1;token=K12&b=2',
      'https://example.org/c/report.pdf#access_token=K13',
      'https://example.org/d/report.pdf#/view?token=K14',
      'https://example.org/e;jsessionid=K15/report.pdf;v=K16',
    ];
    for (const url of sneaky) await kn.addContent({ kind: 'text', title: 'T', text: 'Some pasted text with enough words in it for the index.', url });
    const seen = JSON.stringify(await kn.list({ redact: true })) + JSON.stringify(await kn.search('pasted text', { redact: true }));
    assert.ok(!/K\d{1,2}\b/.test(seen), seen);
    assert.ok(seen.includes('https://example.org/a/report.pdf') && seen.includes('https://example.org/e/report.pdf'), 'the site and path stay so a visitor can tell what it is');

    for (const url of ['not a URL', 'ftp://example.test/guide', '', 42]) {
      const clip = await kn.addContent({ kind: 'clip', title: 'Clip', text: 'Some clipped text with enough words in it.', url });
      assert.equal(clip.url, undefined, String(url).slice(0, 30));
    }
    const ok = await kn.addContent({ kind: 'text', title: 'Okay', text: 'Some pasted text with enough words in it.', url: 'https://example.org/page' });
    assert.equal(ok.url, 'https://example.org/page');
  } finally { t.cleanup(); }
});

test('link sign-in cannot use header names that tell a server who is calling', async () => {
  const t = setup();
  t.config.proxyAuth = { userHeader: 'x-corp-user', emailHeader: 'x-corp-mail', groupsHeader: '' };
  try {
    const kn = t.make();
    for (const name of ['x-corp-user', 'X-CORP-MAIL', 'Sec-Fetch-Site']) {
      await assert.rejects(() => kn.addLink({ url: `https://example.org/h-${name}`, auth: { type: 'header', name, value: 'admin@example.com' } }), /reserved/, name);
    }
    assert.equal((await kn.list()).length, 0, 'nothing was stored by the refused attempts');
    const ok = await kn.addLink({ url: 'https://example.org/ok', auth: { type: 'header', name: 'X-Api-Key', value: 'k' } });
    assert.equal(ok.authType, 'header');
    await assert.rejects(() => kn.update(ok.id, { auth: { type: 'header', name: 'x-forwarded-email', value: 'a@b.c' } }), /reserved/);
  } finally { t.cleanup(); }
});

test('ordinary files are read in a worker and errors are reported in plain language', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const safe = createSafeExtract({ root, extract, timeoutSec: 30 });
  const ex = await safe.fromBytes(Buffer.from('<html><head><title>Hi</title></head><body><main><p>Hello there, this is a page with words.</p></main></body></html>'), { name: 'a.html', mime: 'text/html' });
  assert.equal(ex.title, 'Hi');
  const chunks = await safe.toChunks('src_1', ex);
  assert.equal(chunks[0].sourceId, 'src_1');
  assert.equal(await safe.hash('abc'), await extract.hash('abc'));
  await assert.rejects(() => safe.fromBytes(Buffer.from([0, 1, 2, 3, 4, 5]), { name: 'x.bin' }), /not supported/, 'the reader\'s own plain-language errors pass through');
});

test('a bounded worker checks queue admission, timeout logging, and web page extraction', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const stand = new URL('./helpers/delay-worker.mjs', import.meta.url);
  const warned = [];
  const log = { warn: (m) => warned.push(m) };

  // One running read and one waiting read fill the configured queue.
  const narrow = createSafeExtract({ root, extract, workerFile: stand, parallel: 1, maxWaiting: 1, timeoutSec: 20, log });
  const first = narrow.fromBytes(Buffer.from('x'), { mode: 'sleep' });
  const second = narrow.fromBytes(Buffer.from('x'), { mode: 'sleep' });
  await assert.rejects(() => narrow.fromBytes(Buffer.from('x'), { mode: 'sleep' }), (e) => e.code === 'busy' && /busy reading other files/.test(e.message));
  assert.equal((await first).mode, 'sleep');
  assert.equal((await second).mode, 'sleep');
  assert.equal((await narrow.fromBytes(Buffer.from('x'), { mode: 'sleep' })).mode, 'sleep', 'once the queue has drained a new reading is accepted');

  const slow = createSafeExtract({ root, extract, workerFile: stand, timeoutSec: 0.02, log });
  await assert.rejects(() => slow.fromBytes(Buffer.from('fixture-private-marker'), {}), { code: 'too_slow' });
  assert.ok(warned.some((m) => /stopped/.test(m)));
  assert.ok(warned.every((m) => !m.includes('fixture-private-marker')));

  // A synthetic worker error exercises the error mapping without allocating extra memory.
  await assert.rejects(() => narrow.fromBytes(Buffer.from('fixture-private-marker'), { mode: 'limit-notice' }), { code: 'too_big' });
  assert.ok(warned.some((m) => m.includes('ERR_WORKER_OUT_OF_MEMORY')));
  assert.ok(warned.every((m) => !m.includes('fixture-private-marker')));

  // the real worker reads a web page the same way the radar needs it
  const real = createSafeExtract({ root, extract, log });
  const page = await real.htmlToText('<html><head><title>Hi</title></head><body><nav>menu</nav><main><h1>Loan news</h1><p>Rates are steady this month.</p></main></body></html>', { baseUrl: 'https://example.org/' });
  assert.equal(page.title, 'Hi');
  assert.match(page.text, /Loan news/);
  assert.match(page.text, /Rates are steady this month\./);
  assert.ok(!warned.some((m) => /Loan|Rates/.test(m)), 'nothing from a page is ever written to the log');
});
