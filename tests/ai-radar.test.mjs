// Radar engine tests: PGX.feed (parser, tags, diffs), server/lib/radar.mjs (polling, storage, validation) and tools/radar-refresh.mjs.
// No real network: feeds come from fixtures, a fake fetchResource, or mock servers on 127.0.0.1. Scratch files live in a folder
// inside tests/fixtures/ai/radar that is removed when the file finishes.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { createStore } from '../server/lib/store.mjs';
import { loadConfig } from '../server/lib/config.mjs';
import { createScheduler } from '../server/lib/scheduler.mjs';
import { FetchError, fetchResource } from '../server/lib/fetcher.mjs';
import { createRadar, LIMITS, USER_AGENT, INTERVALS, backoffMs } from '../server/lib/radar.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const FX = path.join(here, 'fixtures/ai/radar');
const feed = require(path.join(ROOT, 'src/assets/js/ai/pgx-feed.js'));
const PGX_TEXT = require(path.join(ROOT, 'src/assets/js/ai/pgx-text.js'));
const read = (name) => fs.readFileSync(path.join(FX, name), 'utf8');
const NOW = Date.parse('2026-12-02T00:00:00Z');
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-radar-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const scratch = (name) => fs.mkdtempSync(path.join(TMP, `${name}-`));

// ============================================================ PGX.feed: parsing
test('RSS 2.0: clean titles and summaries, links resolved, full bodies never kept', () => {
  const r = feed.parse(read('rss-news.xml'), { baseUrl: 'https://news.example.com/feed.xml', now: NOW });
  assert.equal(r.format, 'rss');
  assert.equal(r.title, 'Property & Markets Weekly');
  assert.equal(r.items.length, 7);
  const [mas, ohmy, guidOnly, unsupported, future, badDate] = r.items;
  assert.equal(mas.title, 'MAS tightens LTV limits & keeps TDSR at 55%');
  assert.equal(mas.guid, 'mas-ltv-2026-12-01');
  assert.equal(mas.url, 'https://news.example.com/2026/12/mas-ltv?utm_source=rss&utm_medium=feed&id=42#top');
  assert.equal(mas.publishedAt, '2026-12-01T01:30:00.000Z'); // 09:30 +0800
  assert.equal(mas.summary, 'The Monetary Authority said on Tuesday that the loan-to-value limit will fall…', 'the "Read more" link text is not part of the summary');
  assert.equal(mas.author, 'Mei Lin', 'the e-mail address is dropped');
  assert.equal(ohmy.title, 'Ohmyhome — new app release – what’s changed');
  assert.equal(ohmy.url, 'https://news.example.com/2026/11/ohmyhome-app');
  assert.ok(ohmy.summary.length <= 500 && ohmy.summary.endsWith('…'), 'a feed without summary gets a short excerpt');
  assert.ok(!/[<>]|sample hidden content|Beyond this point/.test(ohmy.summary));
  assert.ok(!JSON.stringify(r).includes('FULL-ARTICLE-MARKER'), 'content:encoded is never returned');
  assert.equal(guidOnly.url, 'https://news.example.com/2026/11/guid-only', 'a permalink guid is the link when there is no <link>');
  assert.equal(unsupported.url, '', 'non-web links are dropped');
  assert.equal(future.publishedAt, '2026-12-02T00:00:00.000Z', 'future dates clamp to now');
  assert.equal(badDate.publishedAt, null);
  assert.match(r.warnings.join(' '), /no usable web link/);
});

test('Google News: "Headline - Publisher" is split and the repeated headline summary is dropped', () => {
  const r = feed.parse(read('gnews.xml'), { kind: 'gnews', now: NOW });
  assert.equal(r.items.length, 3);
  assert.equal(r.items[0].title, 'Prices climb in Q4 as buyers return');
  assert.equal(r.items[0].sourceName, 'The Straits Times');
  assert.equal(r.items[0].summary, '');
  assert.equal(r.items[1].title, 'Singapore - Malaysia rail link costs rise', 'only the publisher at the end is removed');
  assert.equal(r.items[1].sourceName, 'CNA');
  assert.equal(r.items[2].title, 'SRX data shows condo rents flat');
  assert.equal(feed.parse(read('gnews.xml'), { now: NOW }).items[0].title, 'Prices climb in Q4 as buyers return - The Straits Times', 'other kinds keep titles as they are');
});

test('Atom 1.0: rel="alternate" link, xml:base, published before updated, no bodies', () => {
  const r = feed.parse(read('atom.xml'), { baseUrl: 'https://other.example/feed', now: NOW });
  assert.equal(r.format, 'atom');
  assert.equal(r.title, 'Design Systems Blog');
  assert.equal(r.items.length, 3);
  const [tokens, a11y, bare] = r.items;
  assert.equal(tokens.url, 'https://blog.example.com/posts/tokens-2?ref=feed&page=2', 'not the self, edit or related links');
  assert.equal(tokens.title, 'Design tokens: what changed in 2.0');
  assert.equal(tokens.publishedAt, '2026-11-25T00:00:00.000Z');
  assert.equal(tokens.summary, 'A short summary of the tokens release.');
  assert.equal(tokens.author, 'Ann Lee');
  assert.equal(tokens.guid, 'tag:blog.example.com,2026:tokens-2');
  assert.ok(!JSON.stringify(r).includes('ATOM-BODY-MARKER'), 'the body is not used when a summary exists');
  assert.equal(a11y.url, 'https://blog.example.com/posts/a11y-checklist');
  assert.equal(a11y.summary, 'An xhtml body with markup and a second paragraph. Second paragraph of the body.');
  assert.equal(a11y.publishedAt, '2026-11-20T10:30:00.000Z');
  assert.equal(bare.url, 'https://blog.example.com/posts/id-link', 'an http id is the last resort link');
});

test('RSS 1.0 (RDF) and JSON Feed 1.1 are read by content', () => {
  const rdf = feed.parse(read('rdf.xml'), { now: NOW });
  assert.equal(rdf.format, 'rdf');
  assert.equal(rdf.title, 'Bank Notices (RDF)');
  assert.deepEqual(rdf.items.map((i) => [i.title, i.url, i.publishedAt]), [
    ['Overnight policy rate held at 3.00%', 'https://rdf.example.org/notice/7', '2026-11-27T06:00:00.000Z'],
    ['Housing loan guideline update', 'https://rdf.example.org/notice/6', '2026-11-20T00:00:00.000Z'],
  ]);
  assert.equal(rdf.items[0].guid, 'https://rdf.example.org/notice/7');
  const json = feed.parse(read('jsonfeed.json'), { baseUrl: 'https://base.example/', now: NOW });
  assert.equal(json.format, 'json');
  assert.equal(json.title, 'Changelog (JSON Feed)');
  assert.equal(json.items.length, 3);
  assert.equal(json.items[0].title, 'Dev Mode gets variables & code');
  assert.equal(json.items[0].url, 'https://changelog.example.dev/entries/dev-mode', 'relative urls resolve against home_page_url');
  assert.equal(json.items[0].summary, 'Inspect variables and copy code in one place.');
  assert.equal(json.items[1].url, 'https://elsewhere.example.net/story', 'external_url when there is no url');
  assert.equal(json.items[1].summary, '', 'a title made from the text is not repeated as the summary');
  assert.equal(json.items[2].publishedAt, '2026-11-11T00:00:00.000Z', 'date_modified when there is no date_published');
  assert.ok(!JSON.stringify(json).includes('JSON-BODY-MARKER'));
});

test('empty feeds, blank input, plain text and an HTML error page served as 200', () => {
  const empty = feed.parse(read('empty-feed.xml'));
  assert.deepEqual([empty.format, empty.items.length, empty.title], ['rss', 0, 'A feed with nothing in it yet']);
  assert.equal(feed.parse('   \n').format, 'empty');
  assert.equal(feed.parse('hello, I am not a feed').format, 'unknown');
  assert.equal(feed.parse('<?xml version="1.0"?><response><ok>1</ok></response>').format, 'unknown');
  const html = feed.parse(read('error-page.html'));
  assert.equal(html.format, 'html');
  assert.equal(html.items.length, 0);
  assert.match(html.warnings[0], /web page, not a feed/);
  assert.equal(feed.parse('{"hello": "world"}').format, 'unknown');
  assert.equal(feed.parse('{"items": [').format, 'unknown');
});

test('text rules: tags, entities, CDATA, escaped markup, whitespace and the length limits', () => {
  assert.equal(feed.cleanText('<b>Plain</b> &amp; short'), 'Plain & short');
  assert.equal(feed.cleanText('<p>Tom &amp; Jerry</p>'), 'Tom & Jerry');
  assert.equal(feed.cleanText('&lt;b&gt;bold&lt;/b&gt; text'), 'bold text', 'escaped markup is removed too');
  assert.equal(feed.cleanText('&#65;&#x42;&#67; &rsquo;&mdash;&hellip; &copy; &#0; &#150; Q&A AT&T'), 'ABC ’—… © – Q&A AT&T');
  assert.equal(feed.cleanText('Hel<b>lo</b> <i>wor</i>ld'), 'Hello world', 'inline tags do not split words');
  assert.equal(feed.cleanText('  one \n\t two\u00a0\u00a0three  '), 'one two three');
  assert.equal(feed.cleanText('a\u202eb\u0007c'), 'abc', 'bidi overrides and control characters are removed');
  assert.equal(feed.cleanText('5 < 6 and 7 > 3'), '5 < 6 and 7 > 3');
  const long = 'word '.repeat(200).trim();
  const cut = feed.clip(long, 50);
  assert.ok(cut.length <= 50 && cut.endsWith('…'));
  assert.ok(long.startsWith(cut.slice(0, -1)) && long.charAt(cut.length - 1) === ' ', 'cut at a word boundary');
  const xml = (title, summary) => `<rss><channel><item><title>${title}</title><link>https://a.example/x</link><description>${summary}</description></item></channel></rss>`;
  const item = feed.parse(xml(long + long, long.repeat(5))).items[0];
  assert.ok(item.title.length <= 240 && item.title.endsWith('…'));
  assert.ok(item.summary.length <= 500 && item.summary.endsWith('…'));
  const original = 'ภาษาไทยการกู้ซื้อบ้าน'.repeat(80);
  const thai = feed.parse(xml('ไทย', original)).items[0].summary;
  assert.ok(thai.length <= 500 && thai.endsWith('…') && !/[\ud800-\udfff]/.test(thai));
  assert.ok(original.startsWith(thai.slice(0, -1)) && !/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(original.charAt(thai.length - 1)), 'not cut in front of a Thai vowel or tone mark');
});

test('links: only http(s) without credentials, relative ones resolve against baseUrl', () => {
  const xml = (link) => `<rss><channel><item><title>t</title><link>${link}</link></item></channel></rss>`;
  const url = (link, base) => feed.parse(xml(link), { baseUrl: base }).items[0].url;
  assert.equal(url('/a/b?x=1', 'https://site.example/feed/'), 'https://site.example/a/b?x=1');
  assert.equal(url('c.html', 'https://site.example/feed/'), 'https://site.example/feed/c.html');
  assert.equal(url('//cdn.example/x', 'https://site.example/'), 'https://cdn.example/x');
  for (const bad of ['urn:fixture:link', 'ftp://example.test/entry', '']) {
    assert.equal(url(bad), '', bad);
  }
});

test('WordPress boilerplate leaves summaries, never titles: "[...]", "(more...)", "Read more", "Continue reading", "The post X appeared first on Y."', () => {
  const r = feed.parse(read('wordpress.xml'), { baseUrl: 'https://blog.example.com/feed/', now: NOW });
  assert.equal(r.format, 'rss');
  assert.deepEqual(r.items.map((i) => [i.title, i.summary]), [
    ['Rates stay high', 'Interest rates are set to stay high next year, analysts say.'],
    ['Why the cut falls mid-sentence', 'Interest rates are set to stay…'],
    ['Mortgage tools get easier', 'Mortgage tools for first-time buyers are getting easier to use.'],
    ['Simpler forms', 'Designers keep asking for simpler loan forms…'],
    ['Review of the rule next month', 'The central bank said it will review the rule next month…'],
    ['What’s new in the app', 'A tour of the redesigned search screen.'],
    ['Parcel delays at the property fair', 'The post office said parcels from the property fair appeared first on Tuesday. Readers asked us to read more about lending rules, so here is a guide to the new limits.'],
    ['Title only post', ''],
    ['Stacked tails', 'Banks are changing how they price home loans for first-time buyers…'],
    ['Excerpt from the body', 'Opening paragraph of the body that stays. Second paragraph.'],
    ['Continue reading: a guide to loans [...]', 'A short guide.'],
  ]);
  assert.ok(!JSON.stringify(r).includes('WP-BODY-MARKER'));
  r.items.forEach((i, n) => {
    if (n !== 6) assert.doesNotMatch(i.summary, /appeared first on|\[…\]|\[\.\.\.\]|\(more|read more|continue reading/i, i.title);
  });
});

test('stripBoilerplate: only tails at the very end, a footer must quote this item’s title, and it is safe on unusual text', () => {
  const strip = feed.stripBoilerplate;
  const footer = 'The post Rates stay high appeared first on Example Blog.';
  const cases = [
    [`Rates fall. ${footer}`, 'Rates stay high', 'Rates fall.'],
    [`Rates fall. ${footer}`, undefined, 'Rates fall.'],
    ['Rates fall. The post Rates stay high first appeared on Example Blog', 'Rates stay high', 'Rates fall.'],
    [`Rates fall. ${footer}`, 'Rates stay high and more', 'Rates fall.'],
    [`Rates fall. ${footer}`, 'A different title', `Rates fall. ${footer}`],
    ['Rates will fall [...]', '', 'Rates will fall…'],
    ['Rates will fall. [...]', '', 'Rates will fall.'],
    ['Rates will fall […]', '', 'Rates will fall…'],
    ['Rates will fall [ … ]', '', 'Rates will fall…'],
    ['Rates will fall (more...)', '', 'Rates will fall…'],
    ['Rates will fall (more…)', '', 'Rates will fall…'],
    ['Rates will fall. Read more', '', 'Rates will fall.'],
    ['Rates will fall. Read More »', '', 'Rates will fall.'],
    ['Rates will fall. READ MORE →', '', 'Rates will fall.'],
    ['Rates will fall… Read more...', '', 'Rates will fall…'],
    ['Rates will fall Read more', '', 'Rates will fall…'],
    ['Rates will fall. Continue reading', '', 'Rates will fall.'],
    ['Rates will fall. Continue reading →', '', 'Rates will fall.'],
    ['Rates will fall. Continue reading "Rates stay high" →', 'Rates stay high', 'Rates will fall.'],
    ['Rates will fall. Continue reading Rates stay high', 'Rates stay high', 'Rates will fall.'],
    ['Rates will fall. Continue reading something else entirely', 'Rates stay high', 'Rates will fall. Continue reading something else entirely'],
    ['Rates will fall. Keep reading', '', 'Rates will fall.'],
    ['Rates will fall. Read the full article', '', 'Rates will fall.'],
    [`Rates will fall […] Read more » ${footer}`, 'Rates stay high', 'Rates will fall…'],
    ['Read more', '', ''],
    ['[...]', '', ''],
    ['The post T appeared first on S.', 'T', ''],
    ['Readers asked us to read more about lending rules.', '', 'Readers asked us to read more about lending rules.'],
    ['Anyone who wants to read more', '', 'Anyone who wants to read more'],
    ['We spread more cheer, Bread more', '', 'We spread more cheer, Bread more'],
    ['If you keep reading', '', 'If you keep reading'],
    ['The post office said it appeared first on Tuesday.', 'Parcel delays', 'The post office said it appeared first on Tuesday.'],
    ['Text with a [bracket] inside and [1]', '', 'Text with a [bracket] inside and [1]'],
    ['Footnote (more info) and (more than 5)', '', 'Footnote (more info) and (more than 5)'],
    ['', '', ''],
    [null, '', ''],
    [undefined, undefined, ''],
  ];
  for (const [input, title, expected] of cases) {
    assert.equal(strip(input, title), expected, String(input));
    assert.equal(strip(strip(input, title), title), strip(input, title), `idempotent: ${input}`);
  }
});

test('more than 200 entries: 200 are kept, the newest ones, in document order', () => {
  const at = (i) => new Date(Date.UTC(2026, 0, 1) + i * HOUR).toUTCString();
  const mk = (i) => `<item><title>Item ${i}</title><link>https://a.example/${i}</link><pubDate>${at(i)}</pubDate></item>`;
  const wrap = (list) => `<rss><channel><title>T</title>${list.join('')}</channel></rss>`;
  const ascending = feed.parse(wrap(Array.from({ length: 500 }, (_, i) => mk(i))), { now: NOW });
  assert.equal(ascending.items.length, 200);
  assert.equal(ascending.items[0].title, 'Item 300');
  assert.equal(ascending.items.at(-1).title, 'Item 499');
  const descending = feed.parse(wrap(Array.from({ length: 500 }, (_, i) => mk(499 - i))), { now: NOW });
  assert.equal(descending.items[0].title, 'Item 499');
  assert.equal(descending.items.at(-1).title, 'Item 300');
  assert.match(descending.warnings.join(' '), /kept the newest 200/);
  assert.equal(feed.parse(wrap(Array.from({ length: 30 }, (_, i) => mk(i))), { maxItems: 10 }).items.length, 10);
});

test('a feed declaration is ignored and its single literal entity is not substituted', () => {
  const xml = '<!DOCTYPE rss [<!ENTITY sample "Quarterly bulletin">]><rss><channel><title>&sample;</title>' +
    '<item><title>Quarterly update</title><link>https://news.example.test/update</link></item></channel></rss>';
  const r = feed.parse(xml);
  assert.equal(r.title, '&sample;');
  assert.equal(r.items[0].title, 'Quarterly update');
  assert.match(r.warnings.join(' '), /declares its own entities/);
});

test('malformed XML: what parsed is returned, with warnings', () => {
  const cut = read('rss-news.xml').slice(0, read('rss-news.xml').indexOf('<title>Guid is the only link') + 60);
  const r = feed.parse(cut, { baseUrl: 'https://news.example.com/', now: NOW });
  assert.equal(r.format, 'rss');
  assert.equal(r.items.length, 3, 'the half-written third entry still counts');
  assert.equal(r.items[0].title, 'MAS tightens LTV limits & keeps TDSR at 55%');
  const sloppy = feed.parse('<rss><channel><title>Sloppy</title><item><title>One</title></wrong><link>https://a.example/1</link><description>First <p>para</description></item><item><title>Two</title><link>https://a.example/2</link></item></channel>');
  assert.deepEqual(sloppy.items.map((i) => [i.title, i.url, i.summary]), [['One', 'https://a.example/1', 'First para'], ['Two', 'https://a.example/2', '']]);
  assert.deepEqual(feed.parse('<rss><channel><item><title>A</title><link>https://a.example/a</link><description>Hi <br> there &amp; <img src=x> end</description></item></channel></rss>').items[0].summary, 'Hi there & end');
});

test('parseBytes: windows-1252, UTF-16, mislabelled UTF-8, unknown encodings and header charsets', () => {
  const head = '<?xml version="1.0" encoding="windows-1252"?><rss version="2.0"><channel><title>Caf';
  const bytes = Buffer.concat([
    Buffer.from(head, 'latin1'), Buffer.from([0xe9]), Buffer.from('</title><item><title>It', 'latin1'), Buffer.from([0x92]), Buffer.from('s ', 'latin1'),
    Buffer.from([0x96]), Buffer.from(' r', 'latin1'), Buffer.from([0xe9]), Buffer.from('sum', 'latin1'), Buffer.from([0xe9, 0x20, 0x80]),
    Buffer.from('5</title><link>http://a.example/1</link></item></channel></rss>', 'latin1'),
  ]);
  const r = feed.parseBytes(bytes);
  assert.equal(r.title, 'Café');
  assert.equal(r.items[0].title, 'It’s – résumé €5');
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<rss><channel><title>U16</title><item><title>ไทย tiếng Việt</title><link>http://a.example/1</link></item></channel></rss>', 'utf16le')]);
  assert.equal(feed.parseBytes(utf16).items[0].title, 'ไทย tiếng Việt');
  const utf8 = feed.parseBytes(Buffer.from(read('thai-vietnamese.xml'), 'utf8'));
  assert.equal(utf8.items[1].title, 'Giá nhà tại TP.HCM tăng mạnh, Ngân hàng Nhà nước siết tín dụng bất động sản');
  const wrong = feed.parseBytes(Buffer.concat([Buffer.from('<rss><channel><item><title>Caf'), Buffer.from([0xe9]), Buffer.from('</title><link>http://a.example/1</link></item></channel></rss>')]));
  assert.equal(wrong.items[0].title, 'Café');
  assert.match(wrong.warnings.join(' '), /not valid|not, so Oracle read it as windows-1252/);
  const unknown = feed.parseBytes(Buffer.from('<?xml version="1.0" encoding="klingon-9"?><rss><channel><item><title>K</title><link>http://a.example/k</link></item></channel></rss>'));
  assert.equal(unknown.items[0].title, 'K');
  assert.match(unknown.warnings.join(' '), /klingon-9/);
  const header = feed.parseBytes(Buffer.concat([Buffer.from('<rss><channel><item><title>Caf'), Buffer.from([0xe9]), Buffer.from('</title><link>http://a.example/1</link></item></channel></rss>')]), { contentType: 'application/rss+xml; charset=iso-8859-1' });
  assert.equal(header.items[0].title, 'Café');
  assert.equal(feed.parseBytes(new Uint8Array(0)).format, 'empty');
});

// ============================================================ PGX.feed: dates, urls, tags, diffs, App Store
test('dates: RFC 822 and ISO 8601 forms, zones, two-digit years, the future clamps, nonsense is null', () => {
  const d = (s) => feed.parseDate(s, NOW);
  assert.equal(d('Tue, 10 Jun 2003 04:00:00 GMT'), '2003-06-10T04:00:00.000Z');
  assert.equal(d('Wed, 02 Oct 2002 13:00:00 +0200'), '2002-10-02T11:00:00.000Z');
  assert.equal(d('Wed, 02 Oct 2002 08:00:00 EST'), '2002-10-02T13:00:00.000Z');
  assert.equal(d('Wed, 02 Oct 02 08:00:00 -0500'), '2002-10-02T13:00:00.000Z');
  assert.equal(d('02 Oct 2002 08:00 GMT'), '2002-10-02T08:00:00.000Z');
  assert.equal(d('Sat, 29 Nov 2025 10:00:00 SGT'), '2025-11-29T02:00:00.000Z');
  assert.equal(d('Tue, 03 Jun 2025 10:00:00 +0000 (UTC)'), '2025-06-03T10:00:00.000Z');
  assert.equal(d('June 10, 2003 4:00 PM +0800'), '2003-06-10T08:00:00.000Z');
  assert.equal(d('2026-11-26T08:12:49Z'), '2026-11-26T08:12:49.000Z');
  assert.equal(d('2026-11-26T08:12:49.123+08:00'), '2026-11-26T00:12:49.123Z');
  assert.equal(d('2026-11-26T08:12:49+0800'), '2026-11-26T00:12:49.000Z');
  assert.equal(d('2026-11-26 08:12'), '2026-11-26T08:12:00.000Z');
  assert.equal(d('2026-11-26'), '2026-11-26T00:00:00.000Z');
  assert.equal(d('2099-01-01T00:00:00Z'), '2026-12-02T00:00:00.000Z', 'a date in the future is clamped to now');
  assert.equal(feed.parseDate('2099-01-01', () => Date.parse('2030-05-05T05:05:05Z')), '2030-05-05T05:05:05.000Z', 'now can be a function');
  for (const bad of ['', '   ', 'garbage', 'yesterday', '2026-02-31', 'Mon, 32 Jan 2026 00:00:00 GMT', '1970-01-01T00:00:00Z', '0000-00-00 00:00:00', 'x'.repeat(500), null, undefined, 12345]) {
    assert.equal(d(bad), null, String(bad).slice(0, 30));
  }
});

test('canonicalUrl, itemId, googleNewsUrl and everyToMinutes', () => {
  assert.equal(feed.canonicalUrl('HTTPS://Example.COM:443/Path/?b=2&utm_source=x&a=1&fbclid=z&ref=q&gclid=1&c=%20d&utm_medium=m#frag'), 'https://example.com/Path/?a=1&b=2&c=%20d');
  assert.equal(feed.canonicalUrl('https://a.example/x?z=1&y=2&y=1'), 'https://a.example/x?y=2&y=1&z=1');
  assert.equal(feed.canonicalUrl('https://a.example'), 'https://a.example/');
  assert.equal(feed.canonicalUrl('https://a.example/x?utm_source=1'), 'https://a.example/x');
  for (const bad of ['urn:fixture:link', 'ftp://example.test/entry', '']) assert.equal(feed.canonicalUrl(bad), '', bad);

  const id = feed.itemId('s1', { guid: 'g1' });
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal(id, feed.itemId('s1', { guid: 'g1', url: 'https://other.example/' }), 'the guid wins over the link');
  assert.notEqual(id, feed.itemId('s2', { guid: 'g1' }));
  assert.equal(feed.itemId('s1', { url: 'https://a.example/x?utm_source=1#t' }), feed.itemId('s1', { url: 'https://A.example/x' }));
  assert.notEqual(feed.itemId('s1', { url: 'https://a.example/x?id=1' }), feed.itemId('s1', { url: 'https://a.example/x?id=2' }));

  assert.equal(feed.googleNewsUrl({ query: 'EdgeProp', hl: 'en-SG', gl: 'SG' }), 'https://news.google.com/rss/search?q=EdgeProp&hl=en-SG&gl=SG&ceid=SG:en');
  assert.equal(feed.googleNewsUrl({ query: '"99.co" OR  SRX', gl: 'sg' }), 'https://news.google.com/rss/search?q=%2299.co%22%20OR%20SRX&hl=en-SG&gl=SG&ceid=SG:en');
  assert.equal(feed.googleNewsUrl({ query: 'bất động sản', hl: 'vi', gl: 'VN' }), 'https://news.google.com/rss/search?q=b%E1%BA%A5t%20%C4%91%E1%BB%99ng%20s%E1%BA%A3n&hl=vi&gl=VN&ceid=VN:vi');
  assert.throws(() => feed.googleNewsUrl({ query: '  ' }), /search query/);
  assert.throws(() => feed.googleNewsUrl({ query: 'x', gl: 'SGP' }), /country code/);
  assert.deepEqual(['1h', '6h', '12h', '1d', '7d', '30m', '2w'].map(feed.everyToMinutes), [60, 360, 720, 1440, 10080, 30, 20160]);
  for (const bad of ['', 'soon', '0h', '6', null]) assert.equal(feed.everyToMinutes(bad), null, String(bad));

  const presets = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radar-presets.json'), 'utf8'));
  let gnews = 0;
  for (const s of presets.sources) {
    assert.ok(Object.values(INTERVALS).includes(feed.everyToMinutes(s.every)), `${s.id}: every ${s.every}`);
    if (s.kind !== 'gnews') continue;
    gnews++;
    assert.equal(feed.googleNewsUrl({ query: s.query, hl: s.hl, gl: s.gl }), s.url, s.id);
  }
  assert.ok(gnews >= 20, 'the real presets file has Google News searches');
});

test('tags: public source tags plus keyword groups; whole words for Latin text, substrings for Thai and Vietnamese', () => {
  const kw = { design: ['ux', 'aria'], competitor: ['99.co', 'nhà tốt'], regulation: ['ltv', 'opr', 'sora', 'ธปท.'], market: ['property prices', 'giá nhà', 'คอนโด', 'hdb'], ignored: ['zzz'] };
  const tag = (title, summary = '', sourceTags = []) => feed.tag({ title, summary }, { sourceTags, keywords: kw });
  assert.deepEqual(tag('Nothing here', '', ['competitor', 'portal', 'news', 'ai', 'AI', 'competitor', 'banana']), ['competitor', 'ai'], 'only the public tags, once each');
  assert.deepEqual(tag('A luxury flat, malaria, Oprah and an approach'), [], 'a keyword is not matched inside another word');
  assert.deepEqual(tag('New UX research'), ['design']);
  assert.deepEqual(tag('Why (UX) matters', 'and ux-design too'), ['design']);
  assert.deepEqual(tag('ARIA labels for HDB resale'), ['design', 'market'], 'matched in title, case-insensitive');
  assert.deepEqual(tag('Shorter text', 'the sora rate fell'), ['regulation'], 'the summary counts too');
  assert.deepEqual(tag('99.co launches an app', '', ['market']), ['market', 'competitor'], 'source tags first, then the keyword groups');
  assert.deepEqual(tag('see 199.com and 99.company'), [], 'punctuation inside the keyword does not loosen the word boundary');
  assert.deepEqual(tag('ธปท. ผ่อนเกณฑ์LTVช่วยคอนโด'), ['regulation', 'market'], 'Thai is matched as plain substrings, even glued to Latin words');
  assert.deepEqual(tag('Giá nhà tăng mạnh'), ['market']);
  assert.deepEqual(tag('GIÁ NHÀ TĂNG'), ['market']);
  assert.deepEqual(tag('Gia\u0301 nha\u0300 tăng'), ['market'], 'decomposed Vietnamese is normalised first');
  assert.deepEqual(tag('Nhà Tốt ra mắt'), ['competitor']);
  assert.deepEqual(feed.tag({ title: 'x' }), []);
  assert.deepEqual(feed.tag(null, { sourceTags: ['design'] }), ['design']);

  const presets = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radar-presets.json'), 'utf8'));
  const real = (title, sourceTags = []) => feed.tag({ title, summary: '' }, { sourceTags, keywords: presets.keywords });
  assert.ok(real('MAS lowers the LTV limit for second homes').includes('regulation'));
  assert.ok(real('ราคาที่อยู่อาศัยปรับตัวขึ้น').includes('market'));
  assert.ok(real('Giá nhà tại TP.HCM tăng').includes('market'));
  assert.ok(real('Figma ships a new design system update').includes('design'));
  assert.ok(real('PropNex and ERA Singapore agents').includes('competitor'));
  assert.deepEqual(real('Plain words only'), []);
});

test('diffText and fingerprint: line based, whitespace noise ignored, output capped', () => {
  const same = feed.diffText('Alpha\n  Beta   gamma \n\n\tDelta', 'Alpha\nBeta gamma\nDelta\n');
  assert.deepEqual([same.changed, same.added, same.removed, same.summary], [false, [], [], '']);
  const d = feed.diffText('one\ntwo\nthree', 'one\nTWO\nthree\nfour');
  assert.deepEqual([d.changed, d.added, d.removed, d.addedCount, d.removedCount], [true, ['TWO', 'four'], ['two'], 2, 1]);
  assert.equal(d.summary, '2 new lines: TWO | four (1 line removed)');
  assert.equal(feed.diffText('a\nb\nc', 'c\na\nb').changed, false, 'only a different order is not a change');
  assert.deepEqual(feed.diffText('a\na', 'a').removed, ['a'], 'repeated lines are counted');
  assert.equal(feed.diffText('x', 'x\n- A list item\n# A heading').summary, '2 new lines: A list item | A heading');
  assert.equal(feed.diffText('x\ny', 'x').summary, '1 line was removed.');
  assert.equal(feed.diffText('', '').changed, false);
  assert.equal(feed.diffText(null, 'first').added[0], 'first');

  const lines = Array.from({ length: 200 }, (_, i) => `new line number ${i}`);
  const big = feed.diffText('old', lines.join('\n'));
  assert.equal(big.added.length, 50);
  assert.equal(big.addedCount, 200);
  assert.ok(big.summary.length <= 500 && big.summary.startsWith('200 new lines:'));
  const long = feed.diffText('', 'x'.repeat(2000));
  assert.ok(long.added[0].length <= 300);

  const print = feed.fingerprint('Alpha\nBeta gamma\nDelta');
  assert.deepEqual(print, feed.fingerprint('  Alpha \n\nBeta   gamma\n\tDelta\n'));
  assert.ok(print.every((k) => /^[0-9a-f]{10}$/.test(k)));
  const against = feed.diffText(print, 'Alpha\nBeta gamma\nNew thing\nDelta');
  assert.deepEqual([against.changed, against.added, against.removed, against.removedCount], [true, ['New thing'], [], 0]);
  assert.equal(feed.diffText(print, 'Alpha\nBeta gamma\nDelta').changed, false);
  assert.equal(feed.diffText(print, 'Alpha').removedCount, 2, 'removed lines are counted when only a fingerprint is kept');
});

test('parseItunes: one item per app version with notes, link, date and ratings in meta', () => {
  const [a, ...rest] = feed.parseItunes(JSON.parse(read('itunes-v1.json')), { appId: '482524585', country: 'SG', now: NOW });
  assert.equal(rest.length, 0);
  assert.deepEqual(a, {
    guid: '482524585:12.3.1',
    title: 'PropertyGuru Singapore 12.3.1 released',
    summary: 'Search is faster & saved searches now sync across devices. - New map filters - Bug fixes',
    url: 'https://apps.apple.com/sg/app/propertyguru-singapore/id482524585?uo=4',
    publishedAt: '2026-11-26T08:12:49.000Z',
    meta: { appId: '482524585', version: '12.3.1', averageUserRating: 4.77, userRatingCount: 12345, averageUserRatingForCurrentVersion: 4.5, userRatingCountForCurrentVersion: 210, country: 'sg' },
  });
  const v2 = feed.parseItunes(read('itunes-v2.json'), { appId: 482524585 });
  assert.equal(v2[0].guid, '482524585:12.4.0', 'the version is part of the identity, JSON text is accepted');
  assert.equal(v2[0].meta.averageUserRating, 4.8);
  assert.deepEqual(feed.parseItunes(JSON.parse(read('itunes-v1.json')), { appId: '999' }), [], 'another app id is ignored');
  assert.deepEqual(feed.parseItunes('not json', {}), []);
  assert.deepEqual(feed.parseItunes({ resultCount: 0, results: [] }, { appId: '1' }), []);
  assert.deepEqual(feed.parseItunes({ results: [{ trackId: 1, trackName: 'No version' }] }, { appId: '1' }), []);
  const notes = feed.parseItunes({ results: [{ trackId: 1, trackName: 'App', version: '1', releaseNotes: 'word '.repeat(400), currentVersionReleaseDate: '2099-01-01T00:00:00Z' }] }, { appId: '1', now: NOW })[0];
  assert.ok(notes.summary.length <= 500 && notes.summary.endsWith('…'));
  assert.equal(notes.publishedAt, '2026-12-02T00:00:00.000Z');
  assert.equal(notes.url, '');
});

test('pgx-feed.js is a classic script as well as a CommonJS module, with no DOM and no eval', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src/assets/js/ai/pgx-feed.js'), 'utf8');
  const sandbox = { Intl, TextDecoder, URL };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  assert.equal(typeof sandbox.PGX.feed.parse, 'function');
  assert.equal(sandbox.PGX.feed.everyToMinutes('6h'), 360);
  assert.equal(sandbox.PGX.feed.parse('<rss><channel><item><title>A</title><link>https://a.example/</link></item></channel></rss>').items.length, 1);
  assert.deepEqual(Object.keys(feed).sort(), Object.keys(sandbox.PGX.feed).sort());
  for (const name of ['parse', 'parseBytes', 'parseItunes', 'diffText', 'tag', 'canonicalUrl', 'itemId', 'googleNewsUrl', 'everyToMinutes']) assert.equal(typeof feed[name], 'function', name);
  assert.doesNotMatch(code, /\bdocument\.|\bwindow\.|DOMParser|XMLHttpRequest|\beval\s*\(|new Function\b|\bimport\s*\(/);
});

// ============================================================ radar engine: helpers
const U = {
  bt: 'https://feeds.example/bt.xml',
  ux: 'https://blog.example/feed.atom',
  vn: 'https://news.example.vn/rss.xml',
  gn: feed.googleNewsUrl({ query: '"99.co" OR SRX', hl: 'en-SG', gl: 'SG' }),
  app: 'https://itunes.apple.com/lookup?id=482524585&country=sg',
  page: 'https://pages.example/mas/news',
  robots: 'https://pages.example/robots.txt',
  hourly: 'https://feeds.example/hourly.xml',
  weekly: 'https://feeds.example/weekly.xml',
};
const makeClock = (t = NOW) => { const c = { t, now: () => c.t, advance(ms) { c.t += ms; return c; } }; return c; };
const body = (name, type = 'application/rss+xml') => ({ body: read(name), type });
const allRoutes = () => ({
  [U.bt]: body('rss-news.xml'),
  [U.ux]: body('atom.xml', 'application/atom+xml'),
  [U.vn]: body('thai-vietnamese.xml'),
  [U.gn]: body('gnews.xml'),
  [U.app]: body('itunes-v1.json', 'application/json'),
  [U.page]: body('page-v1.html', 'text/html; charset=utf-8'),
  [U.robots]: { body: 'User-agent: *\nAllow: /\n', type: 'text/plain' },
  [U.hourly]: body('rdf.xml', 'application/rdf+xml'),
  [U.weekly]: body('jsonfeed.json', 'application/feed+json'),
});

// A stand-in for fetchResource: routes maps a url to { body, type, etag, lastModified }, an Error to throw, or a function of (opts, call).
function fakeNet(routes) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    const call = { url, opts, startedAt: performance.now(), endedAt: 0 };
    calls.push(call);
    let r = routes[url];
    if (typeof r === 'function') r = await r(opts, call);
    if (fn.delay) await new Promise((resolve) => setTimeout(resolve, fn.delay));
    call.endedAt = performance.now();
    if (r instanceof Error) throw r;
    if (!r) throw new FetchError('status', 'Not found.', { status: 404 });
    if (r.etag && opts.etag === r.etag) return { status: 304, notModified: true, finalUrl: url, redirected: false, contentType: '', bytes: Buffer.alloc(0), etag: r.etag, lastModified: r.lastModified || null, headers: {}, truncated: false };
    const bytes = Buffer.isBuffer(r.body) ? r.body : Buffer.from(String(r.body ?? ''), 'utf8');
    return { status: 200, notModified: false, finalUrl: url, redirected: false, contentType: r.type || 'application/rss+xml', bytes, etag: r.etag || null, lastModified: r.lastModified || null, headers: {}, truncated: false };
  };
  fn.calls = calls;
  fn.delay = 0;
  fn.hits = (url) => calls.filter((c) => c.url === url).length;
  return fn;
}

function mkRadar(o = {}) {
  const clock = o.clock || makeClock();
  const routes = o.routes || allRoutes();
  const net = fakeNet(routes);
  const dir = o.dir || scratch('radar');
  const store = createStore(dir);
  const extractText = o.extractText === undefined ? PGX_TEXT : o.extractText || undefined;
  const radar = createRadar({
    store, fetchResource: o.fetchResource || net, config: o.config || {}, root: ROOT, presetsPath: o.presets || path.join(FX, 'presets-test.json'),
    extractText, now: clock.now, hostGapMs: 0, googleGapMs: 0, ...(o.options || {}),
  });
  return { radar, store, net, routes, clock, dir };
}
const find = async (radar, id) => (await radar.sources()).find((s) => s.id === id);
const fetchedCount = (net) => net.calls.filter((c) => !c.url.endsWith('/robots.txt')).length;

// ============================================================ radar engine: shapes, filters, scheduling
test('radar: presets become sources and groups in the contract shapes', async () => {
  const { radar } = mkRadar();
  assert.deepEqual(radar.status(), { lastRefreshAt: null, items: 0, sources: 8, failed: 0, refreshing: false });
  const sources = await radar.sources();
  assert.deepEqual(sources.map((s) => s.id), ['bt', 'ux-blog', 'vn-news', 'gn-99', 'app-pg', 'mas-page', 'hourly', 'weekly']);
  assert.deepEqual(sources[0], {
    id: 'bt', name: 'Business Times property', kind: 'rss', url: U.bt, group: 'markets', tags: ['market', 'news'], region: 'sg',
    enabled: true, intervalMin: 360, preset: true, status: 'pending', lastFetchedAt: null, nextDueAt: null, itemCount: 0,
  });
  const by = Object.fromEntries(sources.map((s) => [s.id, s]));
  assert.deepEqual([by['gn-99'].kind, by['gn-99'].query, by['gn-99'].country, by['gn-99'].url, by['gn-99'].intervalMin], ['gnews', '"99.co" OR SRX', 'SG', U.gn, 720]);
  assert.deepEqual([by['app-pg'].kind, by['app-pg'].appId, by['app-pg'].country, by['app-pg'].url], ['itunes', '482524585', 'SG', U.app]);
  assert.equal(by['mas-page'].why, 'No feed exists.');
  assert.deepEqual([by.hourly.intervalMin, by.weekly.intervalMin, by['ux-blog'].intervalMin, by['vn-news'].intervalMin], [60, 10080, 1440, 720]);
  assert.deepEqual(await radar.groups(), [
    { id: 'markets', label: 'Markets', description: '' }, { id: 'design', label: 'Design', description: '' },
    { id: 'product', label: 'Apps', description: '' }, { id: 'competitors', label: 'Competitors', description: '' },
  ]);
  const info = radar.presetsInfo();
  assert.deepEqual([info.asOf, info.count, info.notes.length], ['2026-12-02', 8, 1]);
  const real = createRadar({ store: createStore(scratch('real')), fetchResource: fakeNet({}), root: ROOT, now: makeClock().now });
  assert.equal((await real.sources()).length, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radar-presets.json'), 'utf8')).sources.length, 'the default presets file is used');
  assert.ok((await real.groups()).every((g) => g.id && g.label && typeof g.description === 'string'));
});

test('radar: a refresh fetches every due source and stores items in the contract shape', async () => {
  const t = mkRadar();
  const r = await t.radar.refresh({});
  assert.deepEqual([r.sources, r.ok, r.failed, r.notModified, r.skipped, r.errors], [8, 8, 0, 0, 0, []]);
  assert.equal(r.at, new Date(NOW).toISOString());
  assert.equal(r.added, 20);
  assert.equal(typeof r.durationMs, 'number');
  for (const c of t.net.calls.filter((c) => c.url !== U.robots)) {
    assert.equal(c.opts.userAgent, USER_AGENT);
    assert.equal(c.opts.maxBytes, 3 * 1024 * 1024);
    assert.equal(c.opts.timeoutMs, 20_000);
    assert.equal(c.opts.allowPrivate, false);
    assert.ok(c.opts.headers.accept, c.url);
  }
  assert.equal(USER_AGENT, 'PropertyGuruOracleRadar/1.0');
  assert.deepEqual([LIMITS.concurrency, LIMITS.hostGapMs, LIMITS.googleGapMs, LIMITS.maxBytes, LIMITS.timeoutMs, LIMITS.perSource, LIMITS.total, LIMITS.customSources], [3, 1000, 2500, 3 * 1024 * 1024, 20_000, 200, 5000, 200]);

  const items = await t.radar.items({ limit: 500 });
  assert.equal(items.length, 20);
  for (const it of items) {
    assert.deepEqual(Object.keys(it).filter((k) => k !== 'country').sort(), ['fetchedAt', 'firstSeenAt', 'group', 'id', 'kind', 'publishedAt', 'source', 'summary', 'tags', 'title', 'url']);
    assert.deepEqual(Object.keys(it.source).sort(), ['id', 'name']);
    assert.ok(it.summary.length <= 500 && it.title.length <= 240 && /^https?:\/\//.test(it.url));
  }
  const times = items.map((i) => Date.parse(i.publishedAt || i.firstSeenAt));
  assert.deepEqual(times, [...times].sort((a, b) => b - a), 'newest first');

  const mas = items.find((i) => i.title.startsWith('MAS tightens'));
  assert.deepEqual(mas, {
    id: feed.itemId('bt', { guid: 'mas-ltv-2026-12-01' }),
    title: 'MAS tightens LTV limits & keeps TDSR at 55%',
    url: 'https://feeds.example/2026/12/mas-ltv?utm_source=rss&utm_medium=feed&id=42#top',
    source: { id: 'bt', name: 'Business Times property' },
    summary: 'The Monetary Authority said on Tuesday that the loan-to-value limit will fall…',
    publishedAt: '2026-12-01T01:30:00.000Z',
    fetchedAt: new Date(NOW).toISOString(),
    firstSeenAt: new Date(NOW).toISOString(),
    tags: ['market', 'regulation'],
    group: 'markets',
    kind: 'rss',
    country: 'SG',
  });
  assert.equal(items.filter((i) => i.source.id === 'bt').length, 5, 'the repeated guid and the entry without a link are not stored');
  const counts = Object.fromEntries((await t.radar.sources()).map((s) => [s.id, s.itemCount]));
  assert.deepEqual(counts, { bt: 5, 'ux-blog': 3, 'vn-news': 3, 'gn-99': 3, 'app-pg': 1, 'mas-page': 0, hourly: 2, weekly: 3 });
  const gn = items.find((i) => i.title.startsWith('Prices climb'));
  assert.deepEqual([gn.source, gn.kind, gn.tags, gn.country, gn.summary], [{ id: 'gn-99', name: 'The Straits Times' }, 'gnews', ['competitor'], 'SG', ''], 'Google News items name the publisher');
  const th = items.find((i) => i.title.startsWith('ธปท.'));
  assert.deepEqual([th.tags, th.country, th.group], [['market', 'regulation'], 'VN', 'markets']);
  assert.equal(items.find((i) => i.source.id === 'hourly').country, undefined, 'apac has no country');
  assert.equal(items.find((i) => i.source.id === 'weekly').country, undefined, 'global has no country');
  assert.deepEqual(radar_status(t.radar), { lastRefreshAt: new Date(NOW).toISOString(), items: 20, sources: 8, failed: 0, refreshing: false });
  const bt = await find(t.radar, 'bt');
  assert.deepEqual([bt.status, bt.lastFetchedAt, bt.nextDueAt, bt.itemCount], ['ok', new Date(NOW).toISOString(), new Date(NOW + 6 * HOUR).toISOString(), 5]);
});
const radar_status = (radar) => radar.status();

test('radar: WordPress boilerplate never reaches a stored summary, and titles are stored as published', async () => {
  const t = mkRadar({ routes: { ...allRoutes(), [U.bt]: body('wordpress.xml') } });
  await t.radar.refresh({ sourceId: 'bt', force: true });
  const items = await t.radar.items({ sourceId: 'bt', limit: 50 });
  assert.equal(items.length, 11);
  const by = Object.fromEntries(items.map((i) => [i.title, i.summary]));
  assert.equal(by['Rates stay high'], 'Interest rates are set to stay high next year, analysts say.');
  assert.equal(by['Title only post'], '');
  assert.equal(by['Continue reading: a guide to loans [...]'], 'A short guide.', 'a title that looks like a tail is kept');
  const raw = fs.readFileSync(t.store.file('radar/items'), 'utf8');
  assert.doesNotMatch(raw, /appeared first on Example Property Blog|WP-BODY-MARKER/);
});

test('radar: items() filters, searches without accents, and shows one copy of a story', async () => {
  const t = mkRadar();
  t.routes[U.hourly] = { body: `<rss><channel><title>Syndicated</title><item><title>Ohmyhome app release syndicated</title><link>https://news.example.com/2026/11/ohmyhome-app?utm_source=syndication</link><pubDate>Sun, 29 Nov 2026 02:00:00 GMT</pubDate></item></channel></rss>` };
  await t.radar.refresh({});
  const all = await t.radar.items({ limit: 500 });
  assert.equal(all.length, 18, 'the same story from two sources is listed once');
  const story = all.filter((i) => /ohmyhome/i.test(i.url));
  assert.equal(story.length, 1);
  assert.deepEqual([story[0].source.id, story[0].tags], ['hourly', ['design', 'competitor', 'market']], 'the newest copy is shown with the tags of both');
  assert.equal((await t.radar.items({ sourceId: 'hourly' })).length, 1, 'but each source still lists its own copy');
  assert.equal((await t.radar.items({ sourceId: 'bt' })).length, 5);
  assert.equal((await t.radar.items()).length, 18, 'default limit is 50');
  assert.deepEqual((await t.radar.items({ limit: 3 })).map((i) => i.id), all.slice(0, 3).map((i) => i.id));
  assert.equal((await t.radar.items({ limit: 0 })).length, 18, 'a nonsense limit falls back to the default');

  const regulation = await t.radar.items({ tag: 'regulation', limit: 100 });
  assert.ok(regulation.length >= 2 && regulation.every((i) => i.tags.includes('regulation')));
  assert.deepEqual((await t.radar.items({ tag: 'REGULATION', limit: 100 })).map((i) => i.id), regulation.map((i) => i.id));
  assert.equal((await t.radar.items({ tag: 'ai' })).length, 0);

  const q = async (text, extra = {}) => (await t.radar.items({ q: text, limit: 100, ...extra })).map((i) => i.title);
  assert.deepEqual(await q('tieng noi'), ['Giá nhà tại TP.HCM tăng mạnh, Ngân hàng Nhà nước siết tín dụng bất động sản'], 'accent-insensitive');
  assert.equal((await q('GIA NHA')).length, 1);
  assert.deepEqual(await q('ltv tdsr'), ['MAS tightens LTV limits & keeps TDSR at 55%'], 'every word must match');
  assert.deepEqual(await q('ltv nothingelse'), []);
  assert.deepEqual(await q('straits times'), ['Prices climb in Q4 as buyers return'], 'the source name is searched too');
  assert.equal((await q('ธปท')).length, 1, 'Thai is searched as written');
  assert.equal((await q('')).length, 18);

  assert.equal((await t.radar.items({ sourceId: 'gn-99' })).length, 3);
  assert.deepEqual([...new Set((await t.radar.items({ group: 'design', limit: 100 })).map((i) => i.source.id))].sort(), ['hourly', 'ux-blog', 'weekly']);
  assert.equal((await t.radar.items({ country: 'vn', limit: 100 })).length, 3);
  assert.ok((await t.radar.items({ country: 'SG', limit: 100 })).every((i) => i.country === 'SG'));
  const since = '2026-12-01';
  const newer = await t.radar.items({ since, limit: 100 });
  assert.ok(newer.length > 0 && newer.length < 18);
  assert.ok(newer.every((i) => Date.parse(i.publishedAt || i.firstSeenAt) >= Date.parse(since)));
  assert.deepEqual((await t.radar.items({ since: new Date(since), limit: 100 })).map((i) => i.id), newer.map((i) => i.id), 'since can be a Date');
  assert.equal((await t.radar.items({ since: 'banana', limit: 100 })).length, 18, 'an unreadable date is ignored');
});

test('radar: only enabled sources that are due are fetched; force fetches everything enabled', async () => {
  const t = mkRadar();
  await t.radar.refresh({});
  assert.equal(fetchedCount(t.net), 8);
  let r = await t.radar.refresh({});
  assert.deepEqual([r.sources, r.skipped, fetchedCount(t.net)], [0, 8, 8], 'nothing is due right after a refresh');
  assert.equal((await t.radar.sources()).every((s) => s.nextDueAt > new Date(NOW).toISOString()), true);
  t.clock.advance(HOUR);
  r = await t.radar.refresh({});
  assert.deepEqual([r.sources, r.skipped, t.net.hits(U.hourly)], [1, 7, 2], 'only the hourly feed is due after an hour');
  t.clock.advance(5 * HOUR);
  r = await t.radar.refresh({});
  assert.equal(r.sources, 3, 'bt (6h), the page (6h) and the hourly feed');
  assert.deepEqual([t.net.hits(U.bt), t.net.hits(U.page), t.net.hits(U.vn), t.net.hits(U.weekly)], [2, 2, 1, 1]);
  t.clock.advance(6 * HOUR);
  assert.equal((await t.radar.refresh({})).sources, 5, 'the 12h sources join in');
  r = await t.radar.refresh({ force: true });
  assert.equal(r.sources, 8, 'force ignores the schedule');

  await t.radar.upsertSource({ id: 'bt', enabled: false });
  const before = fetchedCount(t.net);
  r = await t.radar.refresh({ force: true });
  assert.deepEqual([r.sources, r.skipped, fetchedCount(t.net) - before], [7, 1, 7], 'a source that is turned off is never fetched');
  await assert.rejects(() => t.radar.refresh({ sourceId: 'bt' }), (e) => e.status === 400 && /turned off/.test(e.message));
  await assert.rejects(() => t.radar.refresh({ sourceId: 'nope' }), (e) => e.status === 404 && /not found/.test(e.message));
  r = await t.radar.refresh({ sourceId: 'weekly', force: true });
  assert.deepEqual([r.sources, t.net.hits(U.weekly)], [1, 4]);
  r = await t.radar.refresh({ sourceId: 'weekly' });
  assert.deepEqual([r.sources, r.skipped], [0, 1], 'a single source that is not due is skipped unless forced');
  r = await t.radar.refresh({ group: 'product', force: true });
  assert.equal(r.sources, 1);
});

test('radar: a second refresh while one is running gets the running one', async () => {
  const t = mkRadar();
  t.net.delay = 5;
  const a = t.radar.refresh({});
  const b = t.radar.refresh({ force: true });
  assert.equal(a, b);
  assert.equal(t.radar.status().refreshing, true);
  await a;
  assert.equal(t.radar.status().refreshing, false);
  assert.equal(fetchedCount(t.net), 8, 'one fetch per source');
  assert.notEqual(t.radar.refresh({}), a, 'a later call starts a new run');
});

test('localhost scheduler ingests a changed news headline after 60 minutes, without a browser or a manual refresh', async (t) => {
  const dir = scratch('hourly-local');
  const config = loadConfig({ root: dir, env: {} });
  assert.equal(config.host, '127.0.0.1');
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/radar-presets.json'), 'utf8'));
  const direct = catalog.sources.find(s => s.id === 'edgeprop-my');
  const presets = writePresets('hourly-local', [direct]);
  const xml = n => `<rss><channel><item><title>News ${n}</title><link>https://news.example/${n}</link></item></channel></rss>`;
  const r = mkRadar({ dir, config, presets, routes: { [direct.url]: { body: xml(1), etag: '"a"' } } });
  const jobs = [];
  let finishKnowledge;
  const log = { info() {}, error(e) { assert.fail(e); } };
  const scheduler = createScheduler({ config, log, knowledge: { refreshDue: () => new Promise(resolve => { finishKnowledge = resolve; }) },
    radar: { refresh: opts => { const p = r.radar.refresh(opts); jobs.push(p); return p; } } });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const advance = async ms => {
    r.clock.advance(ms); t.mock.timers.tick(ms);
    await jobs.at(-1);
    await new Promise(resolve => setImmediate(resolve));
  };
  try {
    scheduler.start();
    await advance(20_000);
    assert.equal(r.net.hits(direct.url), 1, 'a pending knowledge job does not block news');
    r.routes[direct.url] = { body: xml(2), etag: '"b"' };
    await advance(HOUR - 1);
    assert.equal(r.net.hits(direct.url), 1, 'not before 60 minutes');
    await advance(1);
    assert.equal(r.net.hits(direct.url), 2);
    assert.equal(r.net.calls.at(-1).opts.etag, '"a"');
    assert.ok((await r.radar.items()).some(i => i.title === 'News 2'));
  } finally { scheduler.stop(); finishKnowledge?.({ checked: 0 }); }
});

test('hourly upgrade shortens old healthy deadlines but preserves Watchlist overrides, Retry-After, disabled and manual-only sources', async () => {
  const r = mkRadar();
  const at = delta => new Date(NOW + delta).toISOString();
  await r.radar.upsertSource({ id: 'bt', every: '7d' });
  await r.radar.upsertSource({ id: 'weekly', enabled: false });
  const userFeed = await r.radar.upsertSource({ kind: 'rss', url: 'https://news.example/team.rss' });
  assert.equal(userFeed.intervalMin, 60);
  await r.radar.upsertSource({ id: userFeed.id, enabled: false });
  const gh = await r.radar.upsertSource({ kind: 'rss', url: 'https://github.com/example/project/releases.atom' });
  const stored = { lastFetchedAt: at(-HOUR), lastAttemptAt: at(-HOUR), nextDueAt: at(5 * HOUR), failures: 0 };
  await r.store.write('radar/state', { sources: { hourly: stored, bt: { ...stored, nextDueAt: at(6 * DAY) },
    'vn-news': { ...stored, error: 'Publisher asked us to wait', failures: 1, nextDueAt: at(2 * DAY) } } });
  assert.equal((await find(r.radar, 'hourly')).nextDueAt, at(0));
  await r.radar.refresh({ background: true });
  assert.equal(r.net.hits(U.hourly), 1);
  for (const url of [U.bt, U.vn, U.weekly, U.gn, gh.url, userFeed.url]) assert.equal(r.net.hits(url), 0, url);
  assert.equal((await find(r.radar, 'vn-news')).nextDueAt, at(2 * DAY));
  await r.radar.refresh({ sourceId: 'gn-99' });
  assert.equal(r.net.hits(U.gn), 1, 'an explicit feed read is still available');
});

// ============================================================ radar engine: failures, honest errors, pages, App Store
test('radar: backoff is interval x 2^failures up to 24 h, never faster than the interval, Retry-After is honoured', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 40].map((n) => backoffMs(60, n) / HOUR), [2, 4, 8, 16, 24, 24, 24]);
  assert.deepEqual([1, 2, 3, 9].map((n) => backoffMs(360, n) / HOUR), [12, 24, 24, 24]);
  assert.equal(backoffMs(10080, 1), 7 * DAY, 'a weekly source is never retried sooner than a week');
  assert.equal(backoffMs(1440, 3), DAY);
  assert.equal(backoffMs(60, 1, 3 * HOUR), 3 * HOUR);
  assert.equal(backoffMs(60, 1, 10 * 60_000), 2 * HOUR);
  assert.equal(backoffMs(60, 1, 90 * DAY), 7 * DAY, 'Retry-After is capped at a week');
  assert.equal(backoffMs(60, 0), HOUR);
});

test('radar: a failing source keeps its items, backs off, and is switched off after 14 days in error', async () => {
  const t = mkRadar();
  await t.radar.refresh({});
  const kept = await t.radar.items({ sourceId: 'hourly' });
  assert.equal(kept.length, 2);
  t.routes[U.hourly] = new FetchError('status', 'x', { status: 503 });
  t.clock.advance(HOUR);
  const firstFailure = t.clock.t;
  const delays = [];
  for (let i = 0; i < 6; i++) {
    const r = await t.radar.refresh({ sourceId: 'hourly' });
    assert.deepEqual([r.sources, r.ok, r.failed], [1, 0, 1]);
    const s = await find(t.radar, 'hourly');
    delays.push((Date.parse(s.nextDueAt) - t.clock.t) / HOUR);
    assert.equal(s.status, 'error');
    t.clock.t = Date.parse(s.nextDueAt);
  }
  assert.deepEqual(delays, [2, 4, 8, 16, 24, 24]);
  const s = await find(t.radar, 'hourly');
  assert.match(s.error, /feeds\.example had a problem on its side \(HTTP 503\)\. This is usually temporary, so Oracle will try again later\./);
  assert.equal(s.lastFetchedAt, new Date(NOW).toISOString(), 'the last good fetch is still shown');
  assert.deepEqual(await t.radar.items({ sourceId: 'hourly' }), kept, 'the old items are kept');
  assert.deepEqual(t.radar.status().failed, 1);
  assert.deepEqual((await t.radar.sources()).filter((x) => x.status === 'error').map((x) => x.id), ['hourly']);

  let attempts = 0;
  let record;
  while (!(record = await find(t.radar, 'hourly')).error?.startsWith('Turned off') && attempts++ < 40) {
    await t.radar.refresh({ sourceId: 'hourly' });
    const cur = await find(t.radar, 'hourly');
    if (!cur.enabled) break;
    t.clock.t = Date.parse(cur.nextDueAt);
  }
  record = await find(t.radar, 'hourly');
  assert.equal(record.enabled, false);
  assert.equal(record.status, 'disabled');
  assert.ok(t.clock.t - firstFailure >= 14 * DAY && t.clock.t - firstFailure < 16 * DAY, `switched off after ${(t.clock.t - firstFailure) / DAY} days`);
  assert.match(record.error, /^Turned off automatically on 2026-12-\d\d because it failed for 14 days\. Last problem: feeds\.example had a problem on its side \(HTTP 503\)\..* Turn it on again to retry\.$/);
  const calls = t.net.hits(U.hourly);
  await t.radar.refresh({ force: true });
  assert.equal(t.net.hits(U.hourly), calls, 'a switched-off source is not fetched, not even by force');
  assert.equal((await t.radar.items({ sourceId: 'hourly' })).length, 2, 'its items stay visible');

  t.routes[U.hourly] = body('rdf.xml');
  const back = await t.radar.upsertSource({ id: 'hourly', enabled: true });
  assert.deepEqual([back.enabled, back.status, back.error, back.nextDueAt], [true, 'ok', undefined, null], 'turning it on again clears the error and makes it due at once');
  const r = await t.radar.refresh({ sourceId: 'hourly' });
  assert.deepEqual([r.ok, r.failed], [1, 0]);
  const healed = await find(t.radar, 'hourly');
  assert.deepEqual([healed.status, healed.error], ['ok', undefined]);
  assert.equal(Date.parse(healed.nextDueAt) - t.clock.t, HOUR, 'back on its normal schedule');
});

test('radar: every failure becomes a plain message that says what happened and what comes next', async () => {
  const cases = [
    [new FetchError('timeout', 'x'), /^feeds\.example did not answer in time\. Oracle will try again later\.$/],
    [new FetchError('status', 'x', { status: 404 }), /no longer has anything at this address \(HTTP 404\)\. The feed may have moved: check the link, or remove the source\./],
    [new FetchError('status', 'x', { status: 429, retryAfterMs: 3 * HOUR }), /asked Oracle to slow down \(HTTP 429\)\. Oracle will wait longer/],
    [new FetchError('status', 'x', { status: 502 }), /problem on its side \(HTTP 502\)/],
    [new FetchError('login_required', 'x', { status: 403 }), /refused the request \(HTTP 403\)\. Some sites block automated readers or need a sign-in\./],
    [new FetchError('too_large', 'x'), /sent more than 3 MB, which is too much for a radar source/],
    [new FetchError('blocked', 'This address points to a private or internal network, which Oracle does not fetch from a server.'), /^This address points to a private or internal network/],
    [new FetchError('network', 'Oracle could not find feeds.example. Check the address for typos, or try again later if the site is down.'), /could not find feeds\.example/],
    [new FetchError('robots', 'x'), /robots\.txt/],
    [new Error('boom\n    at secret (/srv/app/radar.mjs:1:1)'), /^Oracle could not read feeds\.example this time\. It will try again later\.$/],
  ];
  for (const [error, expected] of cases) {
    const t = mkRadar();
    t.routes[U.hourly] = error;
    const r = await t.radar.refresh({ sourceId: 'hourly', force: true });
    assert.deepEqual([r.ok, r.failed], [0, 1]);
    const s = await find(t.radar, 'hourly');
    assert.equal(s.status, 'error');
    assert.match(s.error, expected);
    assert.doesNotMatch(s.error, /\n|\bat \S+ \(|\/srv\/|Error:|undefined|\[object/);
    assert.ok(s.error.length < 400);
    assert.equal(r.errors[0].error, s.error);
    if (error.retryAfterMs) assert.ok(Date.parse(s.nextDueAt) - NOW >= error.retryAfterMs, 'Retry-After pushes the next try out');
  }
});

test('radar: a source that never answers cannot hold up the others or hang the run', async () => {
  const t = mkRadar({ options: { timeoutMs: 20, watchdogMs: 150 } });
  t.routes[U.hourly] = () => new Promise(() => {}); // never settles
  const began = performance.now();
  const r = await t.radar.refresh({});
  assert.ok(performance.now() - began < 3000);
  assert.deepEqual([r.ok, r.failed], [7, 1]);
  assert.equal((await find(t.radar, 'hourly')).error, 'feeds.example did not answer in time. Oracle will try again later.');
  assert.equal(t.radar.status().refreshing, false);
  t.routes[U.hourly] = body('rdf.xml');
  t.clock.advance(2 * HOUR);
  assert.equal((await t.radar.refresh({})).ok, 1, 'and the source recovers when it answers again');
});

test('radar: a web page or nonsense instead of a feed is an error, an empty feed is fine', async () => {
  const t = mkRadar();
  t.routes[U.bt] = { body: read('error-page.html'), type: 'text/html' };
  t.routes[U.ux] = { body: '', type: 'application/atom+xml' };
  t.routes[U.vn] = { body: '<?xml version="1.0"?><error>nope</error>', type: 'text/xml' };
  t.routes[U.hourly] = { body: read('empty-feed.xml') };
  t.routes[U.weekly] = { body: '{"hello": "world"}', type: 'application/json' };
  const r = await t.radar.refresh({});
  assert.deepEqual([r.ok, r.failed], [4, 4]);
  const by = Object.fromEntries((await t.radar.sources()).map((s) => [s.id, s]));
  assert.match(by.bt.error, /^feeds\.example sent a web page instead of a feed\. The address may have changed, or the site may be asking visitors to prove they are human\. Open the link in a browser to check it\.$/);
  assert.match(by['ux-blog'].error, /blog\.example sent an empty answer instead of a feed/);
  assert.match(by['vn-news'].error, /news\.example\.vn did not send a feed Oracle can read\. This is XML, but not an RSS, Atom or RDF feed\./);
  assert.match(by.weekly.error, /did not send a feed Oracle can read\. This is JSON, but not a JSON Feed/);
  assert.deepEqual([by.hourly.status, by.hourly.itemCount, by.hourly.error], ['ok', 0, undefined]);
  assert.equal(by.bt.itemCount, 0);
});

test('radar: conditional GET sends the stored ETag and Last-Modified and keeps the items on a 304', async () => {
  const t = mkRadar();
  t.routes[U.bt] = { ...body('rss-news.xml'), etag: '"v1"', lastModified: 'Tue, 01 Dec 2026 00:00:00 GMT' };
  await t.radar.refresh({});
  const first = t.net.calls.find((c) => c.url === U.bt);
  assert.deepEqual([first.opts.etag, first.opts.lastModified], [undefined, undefined]);
  const stored = await t.radar.items({ sourceId: 'bt' });
  t.clock.advance(7 * HOUR);
  const r = await t.radar.refresh({ sourceId: 'bt' });
  assert.deepEqual([r.sources, r.ok, r.notModified, r.added], [1, 1, 1, 0]);
  const second = t.net.calls.filter((c) => c.url === U.bt)[1];
  assert.deepEqual([second.opts.etag, second.opts.lastModified], ['"v1"', 'Tue, 01 Dec 2026 00:00:00 GMT']);
  assert.deepEqual(await t.radar.items({ sourceId: 'bt' }), stored, 'a 304 changes nothing');
  const s = await find(t.radar, 'bt');
  assert.deepEqual([s.status, s.lastFetchedAt, s.nextDueAt], ['ok', new Date(t.clock.t).toISOString(), new Date(t.clock.t + 6 * HOUR).toISOString()]);
  t.routes[U.bt] = { body: read('rss-news.xml').replace('Dated far in the future', 'Dated far in the future (updated)'), etag: '"v2"' };
  t.clock.advance(7 * HOUR);
  const r2 = await t.radar.refresh({ sourceId: 'bt' });
  assert.deepEqual([r2.notModified, r2.added], [0, 0], 'a new ETag with the same entries adds nothing');
  assert.equal((await t.radar.items({ sourceId: 'bt' })).some((i) => i.title === 'Dated far in the future (updated)'), true, 'but an edited title is updated');
  t.clock.advance(7 * HOUR);
  await t.radar.refresh({ sourceId: 'bt' });
  assert.equal(t.net.calls.filter((c) => c.url === U.bt).at(-1).opts.etag, '"v2"');
});

test('radar page watch: the first fetch is a silent baseline and only a real change makes a "Page changed" item', async () => {
  const t = mkRadar();
  await t.radar.refresh({ sourceId: 'mas-page', force: true });
  assert.deepEqual(await t.radar.items({ sourceId: 'mas-page' }), [], 'first sight says nothing');
  let page = await find(t.radar, 'mas-page');
  assert.deepEqual([page.status, page.itemCount, page.error], ['ok', 0, undefined]);
  assert.deepEqual(t.net.calls.map((c) => c.url), [U.robots, U.page], 'robots.txt comes first');
  assert.equal(t.net.calls[0].opts.userAgent, USER_AGENT);

  t.clock.advance(6 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 0, 'the same page again');
  t.routes[U.page] = { body: read('page-v1.html').replace(/<li>/g, '\n\n      <li>').replace('Showing 3', 'Showing   3').replace('<nav>', '<nav class="x"> changed menu '), type: 'text/html' };
  t.clock.advance(6 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 0, 'whitespace and navigation changes are not news');

  t.routes[U.page] = body('page-v2.html', 'text/html');
  t.clock.advance(6 * HOUR);
  const r = await t.radar.refresh({ sourceId: 'mas-page' });
  assert.deepEqual([r.ok, r.added], [1, 1]);
  const items = await t.radar.items({ sourceId: 'mas-page' });
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    id: feed.itemId('mas-page', { guid: `page:${items[0].id && (await t.store.read('radar/state')).sources['mas-page'].page.hash.slice(0, 16)}` }),
    title: 'Page changed: MAS releases',
    url: U.page,
    source: { id: 'mas-page', name: 'MAS releases' },
    summary: '2 new lines: LTV limits lowered for second home loans 1 Dec 2026 | Showing 4 releases. (1 line removed)',
    publishedAt: new Date(t.clock.t).toISOString(),
    fetchedAt: new Date(t.clock.t).toISOString(),
    firstSeenAt: new Date(t.clock.t).toISOString(),
    tags: ['regulation'],
    group: 'markets',
    kind: 'page',
    country: 'SG',
  });

  const state = JSON.stringify(await t.store.read('radar/state'));
  const stored = JSON.stringify(await t.store.read('radar/items'));
  for (const text of ['PRIVATE-MARKER-LINE-ALPHA', 'Mortgage servicing', 'FOOTER-ONLY-TEXT', 'Financial stability report']) {
    assert.ok(!state.includes(text) && !stored.includes(text), `page text is not stored: ${text}`);
  }
  const baseline = (await t.store.read('radar/state')).sources['mas-page'].page;
  assert.deepEqual(Object.keys(baseline).sort(), ['at', 'hash', 'lines', 'title']);
  assert.match(baseline.hash, /^[0-9a-f]{64}$/);
  assert.ok(baseline.lines.length >= 5 && baseline.lines.every((k) => /^[0-9a-f]{10}$/.test(k)));

  t.clock.advance(6 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 1, 'the same page again adds nothing');
  t.routes[U.page] = body('page-v1.html', 'text/html');
  t.clock.advance(6 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 2, 'going back is a change too');
  t.routes[U.page] = body('page-v2.html', 'text/html');
  t.clock.advance(6 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 2, 'a page that flips back and forth does not repeat items');
});

test('radar page watch: robots.txt is checked before the page, a "no" is an honest error, feeds skip robots', async () => {
  const t = mkRadar();
  await t.radar.refresh({});
  assert.equal(t.net.hits(U.robots), 1);
  assert.deepEqual(t.net.calls.filter((c) => c.url.endsWith('/robots.txt')).map((c) => c.url), [U.robots], 'only the page origin is asked: rss and Google News are read as feeds');
  const pageCalls = t.net.hits(U.page);

  t.routes[U.robots] = { body: 'User-agent: *\nDisallow: /mas/\n', type: 'text/plain' };
  t.clock.advance(2 * HOUR); // the cached robots.txt (one hour) has expired
  const r = await t.radar.refresh({ sourceId: 'mas-page', force: true });
  assert.deepEqual([r.ok, r.failed], [0, 1]);
  assert.equal(t.net.hits(U.page), pageCalls, 'the page itself is not requested');
  let page = await find(t.radar, 'mas-page');
  assert.equal(page.status, 'error');
  assert.equal(page.error, 'pages.example asks automated tools not to read this page (its robots.txt file says no), so Oracle will not watch it. Turn the source off, or check the page yourself.');

  t.routes[U.robots] = { body: 'User-agent: *\nDisallow: /\n\nUser-agent: PropertyGuruOracleRadar\nAllow: /mas/\n', type: 'text/plain' };
  t.clock.advance(2 * HOUR);
  await t.radar.refresh({ sourceId: 'mas-page', force: true });
  page = await find(t.radar, 'mas-page');
  assert.deepEqual([page.status, page.error], ['ok', undefined], 'the group for our own agent wins over *');
});

test('radar page watch: challenge pages, empty pages and files are errors that leave the baseline alone', async () => {
  const t = mkRadar();
  await t.radar.refresh({ sourceId: 'mas-page', force: true });
  const run = async (route) => {
    t.routes[U.page] = route;
    t.clock.advance(6 * HOUR);
    await t.radar.refresh({ sourceId: 'mas-page', force: true });
    return find(t.radar, 'mas-page');
  };
  assert.match((await run({ body: read('error-page.html'), type: 'text/html' })).error, /^pages\.example showed a check for human visitors instead of the page, so Oracle could not read it\. It will try again later\.$/);
  assert.match((await run({ body: '<html><body><p>Hi</p></body></html>', type: 'text/html' })).error, /almost no readable text \(it may need JavaScript\)/);
  assert.match((await run({ body: '%PDF-1.7 ...', type: 'application/pdf' })).error, /sent a file that is not a web page \(application\/pdf\)/);
  assert.match((await run({ body: 'x', type: 'text/html', ...{} })).error, /almost no readable text/);
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 0, 'errors never become items');
  const back = await run(body('page-v1.html', 'text/html'));
  assert.deepEqual([back.status, back.error], ['ok', undefined]);
  assert.equal((await t.radar.items({ sourceId: 'mas-page' })).length, 0, 'the page is the same as the baseline');
});

test('radar page watch: 304 keeps the baseline; the text reader is the injected PGX.text, or pgx-text.js when none is given', async () => {
  const t = mkRadar();
  t.routes[U.page] = { ...body('page-v1.html', 'text/html'), etag: '"p1"' };
  await t.radar.refresh({ sourceId: 'mas-page', force: true });
  t.clock.advance(6 * HOUR);
  const r = await t.radar.refresh({ sourceId: 'mas-page' });
  assert.deepEqual([r.ok, r.notModified], [1, 1]);
  assert.equal(t.net.calls.filter((c) => c.url === U.page).at(-1).opts.etag, '"p1"');

  const spy = { calls: 0, htmlToText(html, opts) { this.calls++; assert.equal(opts.baseUrl, U.page); return { title: 'T', text: html.includes('v2') ? 'stub line one\nstub line two is new and long enough' : 'stub line one is here and long enough to count as text\nstub line two' }; } };
  const s = mkRadar({ extractText: spy });
  s.routes[U.page] = { body: '<p>v1</p>', type: 'text/html' };
  await s.radar.refresh({ sourceId: 'mas-page', force: true });
  s.routes[U.page] = { body: '<p>v2</p>', type: 'text/html' };
  s.clock.advance(6 * HOUR);
  await s.radar.refresh({ sourceId: 'mas-page' });
  assert.equal(spy.calls, 2, 'htmlToText of the injected extractText is used');
  assert.match((await s.radar.items({ sourceId: 'mas-page' }))[0].summary, /^2 new lines: stub line one \| stub line two is new and long enough/);

  const d = mkRadar({ extractText: null });
  await d.radar.refresh({ sourceId: 'mas-page', force: true });
  d.routes[U.page] = { body: read('page-v1.html').replace('NAV-ONLY-LINK', 'NAV-CHANGED').replace('FOOTER-ONLY-TEXT', 'FOOTER-CHANGED'), type: 'text/html' };
  d.clock.advance(6 * HOUR);
  await d.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await d.radar.items({ sourceId: 'mas-page' })).length, 0, 'pgx-text.js is loaded by default: navigation and footers are ignored');
  d.routes[U.page] = body('page-v2.html', 'text/html');
  d.clock.advance(6 * HOUR);
  await d.radar.refresh({ sourceId: 'mas-page' });
  assert.equal((await d.radar.items({ sourceId: 'mas-page' })).length, 1);
});

test('radar iTunes: the current version is reported once, a new version adds one item, a missing app is an error', async () => {
  const t = mkRadar();
  await t.radar.refresh({ sourceId: 'app-pg', force: true });
  let items = await t.radar.items({ sourceId: 'app-pg' });
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    id: feed.itemId('app-pg', { guid: '482524585:12.3.1' }),
    title: 'PropertyGuru Singapore 12.3.1 released',
    url: 'https://apps.apple.com/sg/app/propertyguru-singapore/id482524585?uo=4',
    source: { id: 'app-pg', name: 'PropertyGuru app' },
    summary: 'Search is faster & saved searches now sync across devices. - New map filters - Bug fixes',
    publishedAt: '2026-11-26T08:12:49.000Z',
    fetchedAt: new Date(NOW).toISOString(),
    firstSeenAt: new Date(NOW).toISOString(),
    tags: ['product'],
    group: 'product',
    kind: 'itunes',
    country: 'SG',
  });
  t.clock.advance(DAY);
  await t.radar.refresh({ sourceId: 'app-pg' });
  assert.equal((await t.radar.items({ sourceId: 'app-pg' })).length, 1, 'the same version is not reported again');
  t.routes[U.app] = body('itunes-v2.json', 'application/json');
  t.clock.advance(DAY);
  await t.radar.refresh({ sourceId: 'app-pg' });
  items = await t.radar.items({ sourceId: 'app-pg' });
  assert.deepEqual(items.map((i) => i.title), ['PropertyGuru Singapore 12.4.0 released', 'PropertyGuru Singapore 12.3.1 released'], 'one item per version, newest first');
  t.routes[U.app] = { body: '{"resultCount":0,"results":[]}', type: 'application/json' };
  t.clock.advance(DAY);
  await t.radar.refresh({ sourceId: 'app-pg' });
  const s = await find(t.radar, 'app-pg');
  assert.equal(s.status, 'error');
  assert.equal(s.error, 'The App Store returned no app with id 482524585 for SG. The app may have been removed from that store, or the id may be wrong.');
  assert.equal(s.itemCount, 2);
  t.routes[U.app] = { body: '<html>nope</html>', type: 'text/html' };
  t.clock.t = Date.parse(s.nextDueAt);
  await t.radar.refresh({ sourceId: 'app-pg' });
  assert.match((await find(t.radar, 'app-pg')).error, /^The App Store did not send an answer Oracle can read\./);
});

// ============================================================ radar engine: custom sources and storage
const writePresets = (name, sources, extra = {}) => {
  const file = path.join(TMP, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({ asOf: '2026-12-02', notes: [], groups: [{ id: 'g', title: 'G' }], keywords: {}, sources, ...extra }));
  return file;
};

test('radar custom sources: bad input is a 400 in plain language, and nothing is added', async () => {
  const t = mkRadar();
  const bad = (input, pattern, status = 400) => assert.rejects(() => t.radar.upsertSource(input), (e) => {
    assert.equal(e.status, status, JSON.stringify(input));
    assert.match(e.message, pattern);
    assert.doesNotMatch(e.message, /\bat \S+ \(|Error:|undefined|\[object/);
    return true;
  });
  const ok = { kind: 'rss', url: 'https://feeds.example/x.xml' };
  await bad({}, /Pick what kind of source/);
  await bad({ kind: 'blog', url: 'https://a.example/x' }, /Pick what kind of source/);
  await bad({ kind: 'rss' }, /Add the web address of the feed/);
  await bad({ kind: 'page' }, /Add the web address of the page to watch/);
  await bad({ kind: 'rss', url: 'not a url' }, /does not look like a web address/);
  await bad({ kind: 'rss', url: 'ftp://files.example/feed' }, /http:\/\/ or https:\/\//);
  await bad({ kind: 'rss', url: 'https://user:secret@feeds.example/x.xml' }, /user name or password/);
  await bad({ kind: 'rss', url: `https://feeds.example/${'a'.repeat(2100)}` }, /too long/);
  for (const url of ['http://localhost/feed.xml', 'http://10.1.2.3/feed']) {
    await bad({ kind: 'rss', url }, /private or internal network/);
  }
  await bad({ ...ok, name: 'x'.repeat(81) }, /name can have at most 80 characters/);
  await bad({ ...ok, name: 42 }, /name must be text/);
  await bad({ ...ok, every: '30m' }, /never checks a source more often than once an hour/);
  await bad({ ...ok, every: '2d' }, /Pick how often to check/);
  await bad({ ...ok, intervalMin: 15 }, /Pick how often to check/);
  await bad({ ...ok, group: 'nope' }, /group does not exist/);
  await bad({ ...ok, region: 'mars' }, /Pick a region/);
  await bad({ ...ok, enabled: 'yes' }, /Enabled must be true or false/);
  await bad({ kind: 'gnews' }, /Add the words to search Google News for/);
  await bad({ kind: 'gnews', query: 'x'.repeat(201) }, /search is too long/);
  await bad({ kind: 'gnews', query: 'prices', country: 'Singapore' }, /two-letter country code/);
  await bad({ kind: 'gnews', query: 'prices', country: 'SG', language: 'english' }, /language must look like/);
  await bad({ kind: 'itunes', appId: 'abc', country: 'SG' }, /App Store app id/);
  await bad({ kind: 'itunes', appId: '123' }, /App Store country/);
  await bad({ id: 'custom-0123456789', name: 'x' }, /not found/, 404);
  await bad({ id: 'mystery', name: 'x' }, /not found/, 404);
  await bad({ id: 'bt', every: '5m' }, /Pick how often/);
  await bad({ id: 'bt', enabled: 'no' }, /Enabled must be true or false/);
  assert.equal((await t.radar.sources()).length, 8);
  assert.deepEqual(await t.store.list('radar'), [], 'a refused source leaves no trace');
  const open = mkRadar({ config: { allowPrivate: true } });
  assert.equal((await open.radar.upsertSource({ kind: 'rss', url: 'http://127.0.0.1:8123/feed.xml' })).url, 'http://127.0.0.1:8123/feed.xml', 'an administrator can allow private addresses');
});

test('radar custom sources: feeds, pages, Google News searches and App Store apps can be added, edited and removed', async () => {
  const t = mkRadar();
  const rss = await t.radar.upsertSource({ kind: 'rss', url: 'https://blog.mine.example/feed.xml#top', tags: ['Design', 'my notes', 'ux!'], every: '12h' });
  assert.match(rss.id, /^custom-[0-9a-f]{10}$/);
  assert.deepEqual(rss, {
    id: rss.id, name: 'blog.mine.example', kind: 'rss', url: 'https://blog.mine.example/feed.xml', group: 'mine', tags: ['design', 'my-notes', 'ux'], region: 'global',
    enabled: true, intervalMin: 720, preset: false, status: 'pending', lastFetchedAt: null, nextDueAt: null, itemCount: 0,
  });
  const gn = await t.radar.upsertSource({ kind: 'gnews', keywords: ['99.co', 'new launch'], country: 'sg', language: 'en', name: 'Launch watch', tags: 'competitor, market', group: 'competitors' });
  assert.deepEqual([gn.query, gn.country, gn.region, gn.group, gn.tags, gn.intervalMin], ['99.co OR "new launch"', 'SG', 'sg', 'competitors', ['competitor', 'market'], 1440]);
  assert.equal(gn.url, feed.googleNewsUrl({ query: '99.co OR "new launch"', hl: 'en-SG', gl: 'SG' }), 'built with googleNewsUrl from keywords, country and language');
  const vn = await t.radar.upsertSource({ kind: 'gnews', query: 'bất động sản', country: 'VN', language: 'vi' });
  assert.match(vn.url, /&hl=vi&gl=VN&ceid=VN:vi$/);
  assert.match((await t.radar.upsertSource({ id: vn.id, country: 'TH' })).url, /&hl=vi&gl=TH&ceid=TH:vi$/, 'a chosen language stays when the country changes');
  assert.match((await t.radar.upsertSource({ id: gn.id, country: 'MY' })).url, /&hl=en-MY&gl=MY&ceid=MY:en$/, 'the default language follows the country');
  assert.deepEqual([vn.name, vn.region], ['bất động sản', 'vn']);
  const app = await t.radar.upsertSource({ kind: 'itunes', appId: '1069299307', country: 'sg', name: 'EdgeProp app' });
  assert.deepEqual([app.url, app.country, app.appId, app.name], ['https://itunes.apple.com/lookup?id=1069299307&country=sg', 'SG', '1069299307', 'EdgeProp app']);
  const page = await t.radar.upsertSource({ kind: 'page', url: 'https://pages.mine.example/news', every: '1h' });
  assert.deepEqual([page.kind, page.intervalMin, page.url], ['page', 60, 'https://pages.mine.example/news']);
  assert.equal((await t.radar.sources()).length, 13);
  assert.deepEqual((await t.radar.groups()).map((g) => g.id), ['markets', 'design', 'product', 'competitors', 'mine']);
  assert.deepEqual((await t.radar.groups()).at(-1), { id: 'mine', label: 'My sources', description: 'Sources added on this Oracle.' });

  const same = await t.radar.upsertSource({ kind: 'rss', url: 'https://BLOG.mine.example/feed.xml?utm_source=x', name: 'Mine again' });
  assert.deepEqual([same.id, same.name], [rss.id, 'Mine again'], 'the same address is the same source');
  assert.equal((await t.radar.sources()).length, 13);
  await assert.rejects(() => t.radar.upsertSource({ kind: 'rss', url: U.bt }), (e) => e.status === 409 && /already on the radar as "Business Times property"/.test(e.message));
  await assert.rejects(() => t.radar.upsertSource({ kind: 'gnews', query: '"99.co" OR SRX', country: 'SG', language: 'en-SG' }), (e) => e.status === 409);

  t.routes['https://blog.mine.example/feed.xml'] = body('rdf.xml');
  await t.radar.refresh({ sourceId: rss.id });
  assert.equal((await find(t.radar, rss.id)).itemCount, 2);
  const edited = await t.radar.upsertSource({ id: rss.id, name: 'Renamed', group: 'design', tags: ['design'], every: '7d' });
  assert.deepEqual([edited.name, edited.group, edited.tags, edited.intervalMin, edited.status, edited.itemCount], ['Renamed', 'design', ['design'], 10080, 'ok', 2]);
  assert.equal(Date.parse(edited.nextDueAt) - Date.parse(edited.lastFetchedAt), 7 * DAY, 'a new interval reschedules the next check');
  const moved = await t.radar.items({ sourceId: rss.id });
  assert.deepEqual([moved[0].source.name, moved[0].group, moved[0].tags.includes('design')], ['Renamed', 'design', true], 'its items follow the edit');
  await assert.rejects(() => t.radar.upsertSource({ id: rss.id, kind: 'page' }), /cannot change its kind/);
  const moved2 = await t.radar.upsertSource({ id: rss.id, url: 'https://blog.mine.example/other.xml' });
  assert.deepEqual([moved2.status, moved2.lastFetchedAt, moved2.url], ['pending', null, 'https://blog.mine.example/other.xml'], 'a new address is checked afresh');
  await assert.rejects(() => t.radar.upsertSource({ id: rss.id, url: U.bt }), (e) => e.status === 409);
  const off = await t.radar.upsertSource({ id: rss.id, enabled: false });
  assert.deepEqual([off.enabled, off.status], [false, 'disabled']);

  assert.equal(await t.radar.removeSource(rss.id), true);
  assert.equal(await t.radar.removeSource(rss.id), false);
  assert.equal(await t.radar.removeSource('no-such-source'), false);
  assert.equal((await t.radar.items({ sourceId: rss.id })).length, 0, 'its items go with it');
  assert.equal((await t.radar.sources()).length, 12);
  assert.equal(((await t.store.read('radar/state')).sources || {})[rss.id], undefined);
  await assert.rejects(() => t.radar.removeSource('bt'), (e) => e.status === 400 && /cannot be deleted\. Turn it off instead\./.test(e.message));
});

test('radar presets: only on/off and the interval can change; the choice is stored as an override', async () => {
  const t = mkRadar();
  const bt = await t.radar.upsertSource({ id: 'bt', enabled: false, every: '12h', name: 'Hacked', url: 'http://evil.example/', tags: ['x'], group: 'design' });
  assert.deepEqual([bt.enabled, bt.status, bt.intervalMin, bt.name, bt.url, bt.group, bt.tags], [false, 'disabled', 720, 'Business Times property', U.bt, 'markets', ['market', 'news']]);
  assert.deepEqual(await t.store.read('radar/overrides'), { bt: { enabled: false, every: '12h' } });
  assert.equal((await t.radar.upsertSource({ id: 'bt', intervalMin: 60 })).intervalMin, 60, 'intervalMin works as well as every');
  const back = await t.radar.upsertSource({ id: 'bt', enabled: true, every: '6h' });
  assert.deepEqual([back.enabled, back.intervalMin], [true, 360]);
  assert.deepEqual(await t.store.read('radar/overrides'), {}, 'the default needs no override');
  assert.equal(await t.radar.upsertSource({ id: 'bt' }).then((s) => s.name), 'Business Times property', 'an update without changes is fine');
});

test('radar custom sources: a secret in the address is never shown and survives an edit', async () => {
  const t = mkRadar();
  const secret = 'https://feeds.example/private.xml?token=SECRET123&x=1';
  t.routes[secret] = body('rdf.xml');
  const rec = await t.radar.upsertSource({ kind: 'rss', url: secret, name: 'Private' });
  assert.equal(rec.url, 'https://feeds.example/private.xml?token=***&x=1');
  assert.doesNotMatch(JSON.stringify(await t.radar.sources()), /SECRET123/);
  await t.radar.upsertSource({ id: rec.id, name: 'Private feed', url: rec.url });
  await t.radar.refresh({ sourceId: rec.id, force: true });
  assert.equal(t.net.hits(secret), 1, 'the stored address, with its secret, is the one fetched');
  assert.equal((await t.radar.items({ sourceId: rec.id })).length, 2);
});

test('radar custom sources: at most 200, and the same address still updates', async () => {
  const t = mkRadar();
  for (let i = 0; i < 200; i++) await t.radar.upsertSource({ kind: 'rss', url: `https://many.example/feed-${i}.xml` });
  assert.equal((await t.radar.sources()).length, 208);
  await assert.rejects(() => t.radar.upsertSource({ kind: 'rss', url: 'https://many.example/one-more.xml' }), (e) => e.status === 400 && /up to 200 sources of your own\. Remove one before adding another\./.test(e.message));
  assert.equal((await t.radar.upsertSource({ kind: 'rss', url: 'https://many.example/feed-7.xml', name: 'Seven' })).name, 'Seven');
  const first = (await t.radar.sources()).find((s) => s.url === 'https://many.example/feed-0.xml');
  assert.equal(await t.radar.removeSource(first.id), true);
  assert.equal((await t.radar.upsertSource({ kind: 'rss', url: 'https://many.example/one-more.xml' })).kind, 'rss');
  assert.equal((await t.store.read('radar/custom')).length, 200);
});

test('radar: sources, overrides, state and items persist across createRadar calls', async () => {
  const dir = scratch('persist');
  const a = mkRadar({ dir });
  await a.radar.upsertSource({ id: 'bt', enabled: false });
  await a.radar.upsertSource({ id: 'ux-blog', every: '12h' });
  const mine = await a.radar.upsertSource({ kind: 'rss', url: 'https://blog.mine.example/feed.xml', name: 'Mine', every: '6h' });
  a.routes['https://blog.mine.example/feed.xml'] = { body: '<rss><channel><title>Mine</title><item><title>Mine one</title><link>https://blog.mine.example/1</link></item><item><title>Mine two</title><link>https://blog.mine.example/2</link></item></channel></rss>' };
  await a.radar.refresh({});
  const sources = await a.radar.sources();
  const items = await a.radar.items({ limit: 100 });
  assert.ok(items.length > 10);
  assert.deepEqual((await a.store.list('radar')).sort(), ['radar/custom', 'radar/items', 'radar/overrides', 'radar/state']);
  assert.deepEqual(await a.store.read('radar/overrides'), { bt: { enabled: false }, 'ux-blog': { every: '12h' } });
  const doc = await a.store.read('radar/items');
  assert.deepEqual([doc.v, typeof doc.updatedAt, doc.items.length], [1, 'string', items.length]);
  const custom = await a.store.read('radar/custom');
  assert.deepEqual(Object.keys(custom[0]).sort(), ['createdAt', 'enabled', 'every', 'group', 'id', 'kind', 'name', 'region', 'tags', 'url']);

  const b = mkRadar({ dir, clock: a.clock });
  assert.deepEqual(await b.radar.sources(), sources);
  assert.deepEqual(await b.radar.items({ limit: 100 }), items);
  assert.deepEqual(b.radar.status(), { lastRefreshAt: new Date(NOW).toISOString(), items: items.length, sources: 9, failed: 0, refreshing: false });
  assert.equal(sources.find((s) => s.id === 'bt').enabled, false);
  assert.equal(sources.find((s) => s.id === 'ux-blog').intervalMin, 720);
  assert.equal(sources.find((s) => s.id === mine.id).name, 'Mine');
  const r = await b.radar.refresh({});
  assert.equal(r.sources, 0, 'the new instance knows what is not due yet');
  assert.equal(b.net.calls.length, 0);
});

test('radar: headlines only; full article text is never stored or returned', async () => {
  const t = mkRadar();
  await t.radar.refresh({});
  for (const name of ['radar/items', 'radar/state']) {
    const raw = fs.readFileSync(t.store.file(name), 'utf8');
    for (const marker of ['FULL-ARTICLE-MARKER', 'ATOM-BODY-MARKER', 'JSON-BODY-MARKER', 'Beyond this point', '<p>', '<script']) assert.ok(!raw.includes(marker), `${name} must not contain ${marker}`);
  }
  const items = await t.radar.items({ limit: 100 });
  const longest = Math.max(...items.map((i) => i.summary.length));
  assert.ok(longest > 400 && longest <= 500, `summaries are short excerpts (longest ${longest})`);
  assert.ok(items.every((i) => i.title.length <= 240 && !/[<>]/.test(i.title + i.summary.replace(/ > /g, ''))));
});

// A presets file with n feeds s01.. and a store seeded with old items: seed(s, count) lists the counts per source.
function seedCaps(name, feeds, counts) {
  const sources = Array.from({ length: feeds }, (_, i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, group: 'g', title: `Feed ${i + 1}`, kind: 'rss', url: `https://caps${i + 1}.example/feed.xml`, every: '1d', tags: ['market'], region: 'sg' }));
  const seeded = [];
  const base = NOW - 10 * DAY;
  sources.forEach((s, n) => {
    for (let i = 0; i < (counts[s.id] ?? counts.default); i++) {
      const at = new Date(base - (i * 30 + n) * 60_000).toISOString();
      seeded.push({ id: `seed-${s.id}-${i}`, title: `Old ${s.id} ${i}`, url: `https://caps.example/${s.id}/${i}`, source: { id: s.id, name: s.title }, summary: '', publishedAt: at, fetchedAt: at, firstSeenAt: at, tags: ['market'], group: 'g', kind: 'rss', country: 'SG' });
    }
  });
  const dir = scratch(name);
  const fresh = Array.from({ length: 30 }, (_, i) => `<item><title>Fresh ${i}</title><link>https://caps1.example/fresh/${i}</link><pubDate>${new Date(NOW - i * HOUR).toUTCString()}</pubDate></item>`).join('');
  const t = mkRadar({ dir, presets: writePresets(name, sources), routes: { 'https://caps1.example/feed.xml': { body: `<rss><channel><title>x</title>${fresh}</channel></rss>` } } });
  return { t, seeded, ready: t.store.write('radar/items', { v: 1, updatedAt: new Date(base).toISOString(), items: seeded }) };
}
const timeOfItem = (i) => Date.parse(i.publishedAt);

test('radar: at most 200 items per source, the oldest go first', async () => {
  const { t, seeded, ready } = seedCaps('caps-source', 12, { default: 100, s02: 230 });
  await ready;
  const r = await t.radar.refresh({ sourceId: 's01', force: true });
  assert.equal(r.added, 30);
  const kept = (await t.store.read('radar/items')).items;
  const of = (id) => kept.filter((i) => i.source.id === id);
  assert.equal(of('s02').length, 200);
  const dropped = seeded.filter((i) => i.source.id === 's02' && !kept.some((k) => k.id === i.id));
  assert.equal(dropped.length, 30);
  assert.ok(dropped.every((d) => of('s02').every((k) => timeOfItem(k) >= timeOfItem(d))), 'the 30 oldest of s02 were dropped');
  assert.equal(of('s01').length, 130, 'a source under the cap keeps everything');
  assert.equal(kept.length, 11 * 100 + 230 + 30 - 30, 'nothing else was dropped');
});

test('radar: at most 5,000 items overall, the oldest go first and new items are never the ones dropped', async () => {
  const { t, seeded, ready } = seedCaps('caps-total', 30, { default: 170 });
  await ready;
  assert.equal(seeded.length, 5100);
  assert.equal((await t.radar.items({ limit: 5000 })).length, 5000, 'the response is capped too');
  const r = await t.radar.refresh({ sourceId: 's01', force: true });
  assert.equal(r.added, 30);
  const kept = (await t.store.read('radar/items')).items;
  assert.equal(kept.length, 5000);
  assert.equal(t.radar.status().items, 5000);
  assert.equal(kept.filter((i) => i.title.startsWith('Fresh')).length, 30);
  const keptIds = new Set(kept.map((i) => i.id));
  const dropped = seeded.filter((i) => !keptIds.has(i.id));
  assert.equal(dropped.length, 130);
  const oldestKept = Math.min(...kept.map(timeOfItem));
  assert.ok(dropped.every((d) => timeOfItem(d) <= oldestKept), 'only the oldest 130 were dropped');
  const perSource = {};
  for (const i of kept) perSource[i.source.id] = (perSource[i.source.id] || 0) + 1;
  assert.ok(Object.values(perSource).every((n) => n <= 200));
});

test('radar: at most 3 requests at once, one per host at a time, with a quiet gap per host (longer for Google News)', async () => {
  const sources = [];
  for (let i = 0; i < 4; i++) sources.push({ id: `a${i}`, group: 'g', title: `A${i}`, kind: 'rss', url: `https://a.example/f${i}.xml`, every: '1d', tags: [], region: 'sg' });
  for (let i = 0; i < 3; i++) sources.push({ id: `b${i}`, group: 'g', title: `B${i}`, kind: 'rss', url: `https://b.example/f${i}.xml`, every: '1d', tags: [], region: 'sg' });
  for (let i = 0; i < 3; i++) sources.push({ id: `g${i}`, group: 'g', title: `G${i}`, kind: 'gnews', query: `topic ${i}`, hl: 'en-SG', gl: 'SG', every: '12h', tags: [], region: 'sg' });
  for (let i = 0; i < 3; i++) sources.push({ id: `c${i}`, group: 'g', title: `C${i}`, kind: 'rss', url: `https://c${i}.example/f.xml`, every: '1d', tags: [], region: 'sg' });
  const file = writePresets('presets-rate', sources);
  const routes = {};
  for (const s of sources) routes[s.kind === 'gnews' ? feed.googleNewsUrl({ query: s.query, hl: s.hl, gl: s.gl }) : s.url] = { body: `<rss><channel><item><title>${s.id}</title><link>https://x.example/${s.id}</link></item></channel></rss>` };
  const t = mkRadar({ presets: file, routes, options: { hostGapMs: 60, googleGapMs: 150, concurrency: 3 } });
  t.net.delay = 20;
  const began = performance.now();
  const r = await t.radar.refresh({});
  const took = performance.now() - began;
  assert.deepEqual([r.sources, r.ok, r.failed], [13, 13, 0]);
  const tolerance = 8;
  const byHost = new Map();
  for (const c of t.net.calls) {
    const host = new URL(c.url).hostname;
    if (!byHost.has(host)) byHost.set(host, []);
    byHost.get(host).push(c);
  }
  assert.equal(byHost.get('a.example').length, 4);
  for (const [host, calls] of byHost) {
    calls.sort((x, y) => x.startedAt - y.startedAt);
    const gap = host === 'news.google.com' ? 150 : 60;
    for (let i = 1; i < calls.length; i++) {
      assert.ok(calls[i].startedAt >= calls[i - 1].endedAt, `${host}: two requests at once`);
      assert.ok(calls[i].startedAt - calls[i - 1].endedAt >= gap - tolerance, `${host}: only ${Math.round(calls[i].startedAt - calls[i - 1].endedAt)} ms between requests`);
    }
  }
  const edges = t.net.calls.flatMap((c) => [[c.startedAt, 1], [c.endedAt, -1]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let live = 0;
  let peak = 0;
  for (const [, d] of edges) { live += d; peak = Math.max(peak, live); }
  assert.equal(peak, 3, 'three requests run together, never more');
  assert.ok(took >= 2 * 150 + 3 * 20 - tolerance, `three Google News searches take at least two gaps (${Math.round(took)} ms)`);
});

// ============================================================ the real fetcher against local mock servers
const listen = (handler) => new Promise((resolve) => {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1', () => resolve({
    port: server.address().port,
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections?.(); }),
  }));
});

test('radar with the real fetcher: a mock server answers 200, then 304 to the stored ETag and Last-Modified', async () => {
  const seen = [];
  const mock = await listen((req, res) => {
    seen.push({ url: req.url, headers: req.headers });
    if (req.url !== '/feed.xml') { res.writeHead(404); return res.end('no'); }
    if (req.headers['if-none-match'] === '"abc"') { res.writeHead(304, { etag: '"abc"' }); return res.end(); }
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', etag: '"abc"', 'last-modified': 'Tue, 01 Dec 2026 00:00:00 GMT' });
    return res.end(read('rss-news.xml'));
  });
  try {
    const url = `http://127.0.0.1:${mock.port}/feed.xml`;
    const file = writePresets('presets-live', [{ id: 'live', group: 'g', title: 'Live feed', kind: 'rss', url, every: '6h', tags: ['market'], region: 'sg' }]);
    const t = mkRadar({ fetchResource, presets: file, config: { allowPrivate: true } });
    const r1 = await t.radar.refresh({ force: true });
    assert.deepEqual([r1.ok, r1.added], [1, 5]);
    t.clock.advance(7 * HOUR);
    const r2 = await t.radar.refresh({});
    assert.deepEqual([r2.ok, r2.notModified, r2.added], [1, 1, 0]);
    assert.equal(seen.length, 2);
    assert.equal(seen[0].headers['if-none-match'], undefined);
    assert.equal(seen[1].headers['if-none-match'], '"abc"');
    assert.equal(seen[1].headers['if-modified-since'], 'Tue, 01 Dec 2026 00:00:00 GMT');
    for (const s of seen) {
      assert.equal(s.headers['user-agent'], 'PropertyGuruOracleRadar/1.0');
      assert.match(s.headers.accept, /application\/rss\+xml/);
    }
    const items = await t.radar.items({ sourceId: 'live' });
    assert.equal(items.length, 5);
    assert.equal(items.find((i) => i.title.startsWith('MAS tightens')).url.startsWith(`http://127.0.0.1:${mock.port}/2026/12/mas-ltv`), true, 'relative links resolve against the feed address');

    const strict = mkRadar({ fetchResource, presets: file });
    await strict.radar.refresh({ force: true });
    const s = await find(strict.radar, 'live');
    assert.equal(s.status, 'error');
    assert.match(s.error, /private or internal network/);
    assert.equal(seen.length, 2, 'without allowPrivate no request reaches the server');
  } finally {
    await mock.close();
  }
});

test('radar with the real fetcher: a host name that resolves to a private address is refused when it is fetched', async () => {
  let asked = 0;
  const lookup = (hostname, options, callback) => { asked++; callback(null, [{ address: '10.0.0.5', family: 4 }]); };
  const t = mkRadar({ fetchResource, options: { fetchOptions: { lookup } } });
  const rec = await t.radar.upsertSource({ kind: 'rss', url: 'https://evil.example/feed.xml' });
  assert.equal(rec.status, 'pending', 'the name looks public, so it is accepted until it is fetched');
  const r = await t.radar.refresh({ sourceId: rec.id, force: true });
  assert.deepEqual([r.ok, r.failed], [0, 1]);
  const s = await find(t.radar, rec.id);
  assert.match(s.error, /^evil\.example resolves to a private or internal address, so Oracle did not connect to it\./);
  assert.ok(asked >= 1);
});

test('radar: damaged or hand-edited files are ignored instead of crashing', async () => {
  const dir = scratch('damaged');
  fs.mkdirSync(path.join(dir, 'radar'), { recursive: true });
  const good = { id: 'ok', title: 'T', url: 'https://a.example/', source: { id: 'bt', name: 'B' }, tags: [], summary: '', publishedAt: null, firstSeenAt: '2026-12-01T00:00:00.000Z', fetchedAt: '2026-12-01T00:00:00.000Z', group: 'markets', kind: 'rss' };
  fs.writeFileSync(path.join(dir, 'radar/items.json'), JSON.stringify({ v: 1, items: [{ id: 1 }, 'x', null, good] }));
  fs.writeFileSync(path.join(dir, 'radar/custom.json'), JSON.stringify([{ id: 'custom-1' }, 'x', { id: 'custom-0123456789', kind: 'rss', name: 'N', url: 'https://a.example/f', group: 'mine', tags: [], region: 'global', every: '1d', enabled: true }]));
  fs.writeFileSync(path.join(dir, 'radar/state.json'), 'this is not json');
  fs.writeFileSync(path.join(dir, 'radar/overrides.json'), '[1,2,3]');
  const t = mkRadar({ dir });
  assert.equal((await t.radar.sources()).length, 9);
  assert.deepEqual((await t.radar.items()).map((i) => i.id), ['ok']);
  const r = await t.radar.refresh({ sourceId: 'bt', force: true });
  assert.deepEqual([r.ok, r.failed], [1, 0]);
  assert.throws(() => createRadar({ fetchResource: fakeNet({}) }), /needs a store/);
  assert.throws(() => createRadar({ store: createStore(scratch('x')) }), /needs a fetchResource/);
  const missing = createRadar({ store: createStore(scratch('nopresets')), fetchResource: fakeNet({}), presetsPath: path.join(TMP, 'does-not-exist.json'), now: makeClock().now });
  assert.deepEqual(await missing.sources(), [], 'without presets the radar still works for custom sources');
  assert.equal((await missing.upsertSource({ kind: 'rss', url: 'https://a.example/feed.xml' })).group, 'mine');
});

// ============================================================ tools/radar-refresh.mjs
const CLI = path.join(ROOT, 'tools/radar-refresh.mjs');
function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

test('CLI: --help lists every option, and wrong options exit with 2 and a plain message', async () => {
  const help = await runCli(['--help']);
  assert.equal(help.code, 0);
  for (const flag of ['--only', '--group', '--max-items', '--out', '--store', '--offline', '--timeout', '--presets', '--force', '--allow-private']) assert.ok(help.out.includes(flag), flag);
  assert.match(help.out, /Exit code: 0 unless every source that was checked failed/);
  const missing = path.join(TMP, 'missing-presets.json');
  const cases = [
    [['--bogus'], /Unknown option --bogus\. Run with --help/],
    [['--max-items', '0'], /--max-items must be a whole number from 1 to 5000/],
    [['--max-items', 'lots'], /--max-items must be a whole number/],
    [['--timeout', '5'], /--timeout must be a number of milliseconds/],
    [['--store'], /--store needs a value/],
    [['--offline=yes'], /--offline does not take a value/],
    [['--presets', missing], /was not found/],
    [['--presets', path.join(FX, 'presets-test.json'), '--only', 'no-such-source', '--store', path.join(TMP, 'cli-usage-store'), '--out', path.join(TMP, 'cli-usage.json')], /That source was not found/],
  ];
  for (const [args, pattern] of cases) {
    const r = await runCli(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.err, pattern);
    assert.doesNotMatch(r.err, /\n\s+at /, 'no stack trace');
  }
});

test('CLI: refreshes against local mock servers, writes an atomic snapshot, respects the schedule, ETags, robots and --offline', async () => {
  const seen = [];
  const mock = await listen((req, res) => {
    seen.push({ url: req.url, headers: req.headers });
    if (req.url === '/feed.xml') {
      if (req.headers['if-none-match'] === '"v1"') { res.writeHead(304, { etag: '"v1"' }); return res.end(); }
      res.writeHead(200, { 'content-type': 'application/rss+xml', etag: '"v1"' });
      return res.end(read('rss-news.xml'));
    }
    if (req.url === '/broken.xml') { res.writeHead(500); return res.end('oops'); }
    if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /denied\n'); }
    if (req.url === '/page' || req.url === '/denied') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(read('page-v1.html')); }
    res.writeHead(404);
    return res.end('no');
  });
  try {
    const base = `http://127.0.0.1:${mock.port}`;
    const mk = (id, p, kind = 'rss', every = '6h') => ({ id, group: 'g', title: `Source ${id}`, kind, url: `${base}${p}`, every, tags: ['market'], region: 'sg', ...(kind === 'page' ? { why: 'No feed.' } : {}) });
    const presets = writePresets('cli-presets', [mk('rss-ok', '/feed.xml'), mk('rss-bad', '/broken.xml'), mk('page-ok', '/page', 'page'), mk('page-denied', '/denied', 'page')], { groups: [{ id: 'g', title: 'Group G' }] });
    const store = path.join(TMP, 'cli-store');
    const out = path.join(TMP, 'out/snapshot.json');
    const args = ['--presets', presets, '--store', store, '--out', out, '--allow-private', '--max-items', '3', '--timeout', '5000'];

    const first = await runCli(args);
    assert.equal(first.code, 0, first.err);
    assert.match(first.out, /Checked 4 sources: 2 ok, 2 failed\. 5 new items\./);
    assert.match(first.out, /failed: rss-bad: 127\.0\.0\.1:\d+ had a problem on its side \(HTTP 500\)/);
    assert.match(first.out, /failed: page-denied: 127\.0\.0\.1:\d+ asks automated tools not to read this page/);
    assert.match(first.out, /Snapshot: .*snapshot\.json \(3 items, 4 sources\)/);
    const snap = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual(Object.keys(snap).sort(), ['asOf', 'generatedAt', 'groups', 'items', 'sources']);
    assert.equal(snap.asOf, '2026-12-02');
    assert.ok(Math.abs(Date.parse(snap.generatedAt) - Date.now()) < 60_000);
    assert.deepEqual(snap.groups, [{ id: 'g', label: 'Group G', description: '' }]);
    assert.equal(snap.items.length, 3, '--max-items');
    assert.deepEqual(snap.items.map((i) => i.title), (await (async () => {
      const all = JSON.parse(fs.readFileSync(path.join(store, 'radar/items.json'), 'utf8')).items;
      return all.sort((a, b) => Date.parse(b.publishedAt || b.firstSeenAt) - Date.parse(a.publishedAt || a.firstSeenAt)).slice(0, 3).map((i) => i.title);
    })()), 'the newest items come first');
    assert.deepEqual(snap.sources.map((s) => [s.id, s.status]), [['rss-ok', 'ok'], ['rss-bad', 'error'], ['page-ok', 'ok'], ['page-denied', 'error']]);
    for (const s of snap.sources) {
      assert.deepEqual(Object.keys(s).filter((k) => k !== 'error').sort(), ['enabled', 'group', 'id', 'intervalMin', 'itemCount', 'kind', 'lastFetchedAt', 'name', 'preset', 'region', 'status', 'tags']);
      assert.equal(s.error !== undefined, s.status === 'error');
    }
    assert.equal(snap.sources[0].itemCount, 5);
    assert.deepEqual(fs.readdirSync(path.dirname(out)), ['snapshot.json'], 'the snapshot is written atomically: no temporary file is left');
    const paths = seen.map((r) => r.url);
    assert.ok(paths.indexOf('/robots.txt') < paths.indexOf('/page'), 'robots.txt before the page');
    assert.equal(paths.includes('/denied'), false, 'a page that robots.txt forbids is never requested');
    assert.ok(seen.every((r) => r.headers['user-agent'] === 'PropertyGuruOracleRadar/1.0'));
    assert.equal(snap.items.some((i) => i.kind === 'page'), false, 'the first sight of a page is only a baseline');

    const requests = seen.length;
    const second = await runCli(args);
    assert.equal(second.code, 0);
    assert.match(second.out, /Checked 0 sources: 0 ok, 0 failed\. 0 new items\.\nNothing was due \(4 sources skipped\)\. Use --force to fetch anyway\./);
    assert.equal(seen.length, requests, 'nothing is fetched before it is due');
    assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).items.length, 3);

    const only = await runCli([...args, '--only', 'rss-ok']);
    assert.equal(only.code, 0);
    assert.match(only.out, /Checked 1 source: 1 ok \(1 unchanged\), 0 failed\. 0 new items\./);
    assert.equal(seen.at(-1).headers['if-none-match'], '"v1"', 'the stored ETag is sent');

    const before = seen.length;
    const offlineOut = path.join(TMP, 'out/offline.json');
    const offline = await runCli(['--presets', presets, '--store', store, '--out', offlineOut, '--offline', '--max-items', '3']);
    assert.equal(offline.code, 0, offline.err);
    assert.match(offline.out, /Offline: rebuilt the snapshot from .*cli-store: 3 items from 1 of 4 sources\./);
    assert.equal(seen.length, before, '--offline makes no request');
    const rebuilt = JSON.parse(fs.readFileSync(offlineOut, 'utf8'));
    assert.deepEqual(rebuilt.items, snap.items);
    assert.deepEqual(rebuilt.sources.map((s) => [s.id, s.status]), snap.sources.map((s) => [s.id, s.status]));
  } finally {
    await mock.close();
  }
});

test('CLI: exits 1 only when every source that was checked failed, and still writes the snapshot', async () => {
  const mock = await listen((req, res) => { res.writeHead(500); res.end('oops'); });
  try {
    const mk = (id, url) => ({ id, group: 'g', title: id, kind: 'rss', url, every: '6h', tags: [], region: 'sg' });
    const presets = writePresets('cli-allfail', [mk('a', `http://127.0.0.1:${mock.port}/a.xml`), mk('b', 'http://127.0.0.1:1/b.xml')]);
    const out = path.join(TMP, 'out/allfail.json');
    const r = await runCli(['--presets', presets, '--store', path.join(TMP, 'cli-allfail-store'), '--out', out, '--allow-private', '--timeout', '3000']);
    assert.equal(r.code, 1);
    assert.match(r.out, /Checked 2 sources: 0 ok, 2 failed\. 0 new items\./);
    assert.match(r.out, /failed: b: 127\.0\.0\.1:1 refused the connection/);
    const snap = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual(snap.sources.map((s) => s.status), ['error', 'error']);
    assert.deepEqual(snap.items, []);
  } finally {
    await mock.close();
  }
});
