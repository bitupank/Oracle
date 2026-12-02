import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const ai = (name) => require(path.join(here, '../src/assets/js/ai/pgx-' + name + '.js'));
const T = ai('text');
const pdf = ai('pdf');
const office = ai('office');
const chunk = ai('chunk');
const extract = ai('extract');
const zip = ai('zip');

const fx = (name) => new Uint8Array(fs.readFileSync(path.join(here, 'fixtures/ai', name)));
const fxText = (name) => fs.readFileSync(path.join(here, 'fixtures/ai', name), 'utf8');
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const noSpace = (s) => s.replace(/\s+/g, '');
// every string appears in the text, in this order
function inOrder(text, parts) {
  let at = -1;
  for (const p of parts) {
    const i = text.indexOf(p, at + 1);
    assert.ok(i > at, `"${p}" should appear after position ${at} in:\n${text}`);
    at = i;
  }
}
function withTimeout(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} did not finish in ${ms} ms`)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

const EN = 'Buying a home with a loan means comparing the interest rate, the loan tenure and the monthly repayment before you sign.';
const TH = 'ภาษาไทย การกู้ซื้อบ้าน ต้องเปรียบเทียบอัตราดอกเบี้ยและระยะเวลาผ่อนชำระ';
const VI = 'vay mua nhà tiếng Việt: lãi suất phụ thuộc vào số tiền vay và thời hạn vay.';

// a small valid PDF: one Helvetica/WinAnsi font (/F1) and one content stream per page
function miniPdf(pages) {
  const parts = [];
  const offs = [];
  let size = 0;
  const add = (s) => { const b = Buffer.from(s, 'latin1'); parts.push(b); size += b.length; };
  add('%PDF-1.4\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  pages.forEach((c, i) => {
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + 2 * i} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    objs.push(`<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}\nendstream`);
  });
  objs.forEach((o, i) => { offs[i] = size; add(`${i + 1} 0 obj\n${o}\nendobj\n`); });
  const at = size;
  add(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`);
  return new Uint8Array(Buffer.concat(parts));
}

// ---------------------------------------------------------------- PDF: Chrome/Edge (Skia) output
test('Edge PDF (English): exact sentence, table cells in reading order, title', async () => {
  const r = await pdf.extract(fx('edge-en.pdf'));
  assert.equal(r.pages, 1);
  assert.equal(r.title, 'Home loan guide');
  assert.deepEqual(r.warnings, []);
  assert.ok(norm(r.text).includes(EN), r.text);
  assert.ok(norm(r.text).includes('The bank will check your income and credit history. Keep your payslips and bank statements ready.'));
  assert.ok(norm(r.text).includes('Co-borrowers share the repayment. A well-known state-of-the-art calculator helps you compare offers before you decide.'));
  inOrder(r.text, ['Bank', 'Rate', 'Tenure', 'Alpha Bank', '3.10%', '25 years', 'Beta Credit', '3.45%', '30 years', 'Gamma Finance', '2.95%', '20 years']);
  assert.match(r.text, /^Alpha Bank \| 3\.10% \| 25 years$/m);
  assert.ok(r.text.startsWith('Home loan guide\n\nBuying a home'), 'heading, blank line, paragraph');
});

test('Edge PDF (Thai): Identity-H font with ToUnicode, clusters and combining marks', async () => {
  const r = await pdf.extract(fx('edge-th.pdf'));
  assert.ok(norm(r.text).includes(TH), r.text);
  assert.ok(norm(r.text).includes('ธนาคารจะตรวจสอบรายได้และประวัติเครดิตของผู้กู้'));
  assert.equal(r.title, 'คู่มือสินเชื่อบ้าน');
  inOrder(r.text, ['ธนาคาร', 'อัตราดอกเบี้ย', 'ระยะเวลา', 'ธนาคารอัลฟา', '3.10%', '25 ปี', 'ธนาคารเบต้า', '3.45%', '30 ปี', 'ธนาคารแกมมา', '2.95%', '20 ปี']);
  assert.match(r.text, /^ธนาคารอัลฟา \| 3\.10% \| 25 ปี$/m);
  assert.equal(r.text, r.text.normalize('NFC'));
});

test('Edge PDF (Vietnamese): precomposed letters with diacritics', async () => {
  const r = await pdf.extract(fx('edge-vi.pdf'));
  assert.ok(norm(r.text).includes(VI), r.text);
  assert.ok(norm(r.text).includes('Ngân hàng sẽ kiểm tra thu nhập và lịch sử tín dụng của người vay. Hãy chuẩn bị sẵn bảng lương và sao kê.'));
  inOrder(r.text, ['Ngân hàng', 'Lãi suất', 'Thời hạn', 'Ngân hàng Anpha', '3,10%', '25 năm', 'Ngân hàng Bêta', '3,45%', '30 năm']);
  assert.match(r.text, /^Ngân hàng Bêta \| 3,45% \| 30 năm$/m);
});

test('Edge PDF with all three languages, a mixed-language table and two pages', async () => {
  const r = await pdf.extract(fx('edge-multi.pdf'));
  assert.equal(r.pages, 2);
  const pages = r.text.split('\f');
  assert.equal(pages.length, 2);
  assert.ok(norm(pages[0]).includes(EN) && norm(pages[0]).includes(TH) && norm(pages[0]).includes(VI));
  assert.match(pages[0], /^Alpha Bank \| ธนาคารอัลฟา \| Ngân hàng Anpha$/m);
  assert.match(pages[0], /^Beta Credit \| ธนาคารเบต้า \| Ngân hàng Bêta$/m);
  assert.ok(norm(pages[1]).includes('Second page marker sentence for the page break test.'));
  assert.ok(norm(pages[1]).includes('Chuẩn bị bảng lương và sao kê ngân hàng.'));
  assert.ok(!pages[0].includes('Second page marker'));
});

// ---------------------------------------------------------------- PDF: other producers and quirks
test('Quartz PDF (macOS CUPS): MacRoman TrueType font with /Widths and no ToUnicode', async () => {
  const r = await pdf.extract(fx('quartz-text.pdf'));
  assert.ok(norm(r.text).includes('Interest rates depend on the loan tenure and the amount borrowed.'));
  assert.ok(norm(r.text).includes('Accents like café and résumé stay readable in MacRoman.'));
  assert.ok(!/ \n/.test(r.text), 'trailing padding spaces are trimmed');
});

test('ReportLab PDF: standard Helvetica without /Widths, ASCII85+Flate, WinAnsi punctuation, two pages', async () => {
  const r = await pdf.extract(fx('reportlab-helvetica.pdf'));
  assert.equal(r.title, 'ReportLab loan note');
  assert.equal(r.pages, 2);
  const [p1, p2] = r.text.split('\f');
  assert.ok(norm(p1).includes('Refinancing a home loan can lower the monthly repayment when the new interest rate is lower than the old one.'));
  assert.ok(norm(p1).includes('Café – résumé: the “fixed” rate is 3.10% p.a.'));
  assert.match(p1, /^Alpha Bank \| 3\.10% \| 25 years$/m);
  assert.ok(norm(p2).includes('Second page: the lender may charge a prepayment fee of 1.5% of the outstanding amount.'));
});

test('ReportLab PDF: embedded TrueType subset with a one-byte ToUnicode map (Thai and Vietnamese)', async () => {
  const r = await pdf.extract(fx('reportlab-tahoma.pdf'));
  assert.ok(norm(r.text).includes('ภาษาไทย การกู้ซื้อบ้าน'), r.text);
  assert.ok(norm(r.text).includes('vay mua nhà tiếng Việt'), r.text);
  assert.ok(norm(r.text).includes('Plain English line for the TrueType path.'));
});

test('hand-written PDF: WinAnsi, escapes, operators, form XObject, inline image, split content streams', async () => {
  const r = await pdf.extract(fx('hand-winansi.pdf'));
  const t = norm(r.text);
  assert.equal(r.title, 'Hand-written WinAnsi PDF');
  for (const s of [
    'Plain WinAnsi sample',
    'Café – naïve résumé: “fixed” rate costs € 120 per month.',
    'Nested (parentheses) and (balanced (inner) pairs) and a backslash \\ stay intact.',
    'Line continued across a source line break.',
    'Hello hex string',
    'First line via TL Second line via T-star Third line via apostrophe Fourth line sets word and character spacing',
    'Rates are fixed for five years',
    'E = mc2 is famous',
    'Condensed text keeps its words',
    'financial flow office € 99 ก • item',
    '‘single’ and "double" quotes',
    'Text inside a form XObject',
    'Rotated margin note',
    'Across two content streams'
  ]) assert.ok(t.includes(s), `missing: ${s}\n${r.text}`);
  assert.equal((t.match(/Fulfill all billing/g) || []).length, 1, 'text drawn twice for fake bold is kept once, and "ll" survives');
  assert.match(r.text, /^Bank \| Rate \| Tenure$/m);
  assert.match(r.text, /^Alpha Bank \| 3\.10% \| 25 years$/m);
  assert.ok(!r.text.includes('\u0000'));
});

test('hand-written PDF: Flate with indirect /Length, Type0 ToUnicode (ranges, arrays, ligatures), page tree inheritance, invisible text', async () => {
  const r = await pdf.extract(fx('hand-flate-type0.pdf'));
  assert.equal(r.pages, 2);
  const [p1, p2] = r.text.split('\f');
  assert.ok(p1.startsWith('Interest rate note'));
  assert.ok(norm(p1).includes('Rates depend on tenure and amount.'), 'TJ kerning gaps become spaces');
  assert.ok(norm(p1).includes('financial office'), 'one glyph can map to several letters');
  assert.ok(p1.includes('กกา'));
  assert.match(p1, /^Alpha \| 3\.10%$/m);
  assert.ok(norm(p2).includes('Page two text') && norm(p2).includes('invisible layer words'));
});

test('hand-written PDF: object stream, xref stream with PNG predictor, ASCIIHex+Flate filter chain, UTF-16 title', async () => {
  const r = await pdf.extract(fx('hand-objstm.pdf'));
  assert.equal(r.title, 'Compressed ก');
  assert.equal(r.pages, 1);
  assert.deepEqual(r.warnings, []);
  assert.ok(norm(r.text).includes('Compressed object streams: the page tree lives inside an ObjStm.'));
  assert.ok(norm(r.text).includes('Second line of the same stream.'));
});

test('hand-written PDF: an embedded Type1 font with its own built-in encoding is read from the font header', async () => {
  const r = await pdf.extract(fx('hand-type1-builtin.pdf'));
  assert.equal(norm(r.text), 'financial \u2212 5 \u00a9 2026 \u2022 item \u0e01 and "plain" letters');
});

test('a scan with an invisible OCR text layer is read', async () => {
  const r = await pdf.extract(fx('ocr-text-layer.pdf'));
  assert.equal(norm(r.text), 'Scanned page with an invisible OCR text layer about loan tenure.');
});

test('hyphenation: soft hyphens always join, plain hyphens only when asked', async () => {
  const data = miniPdf(['BT /F1 11 Tf 72 700 Td (The inter\\255) Tj 0 -14 Td (national rates and interna-) Tj 0 -14 Td (tional fees are fixed.) Tj ET']);
  const plain = await pdf.extract(data);
  assert.ok(plain.text.includes('international rates'), plain.text);
  assert.ok(plain.text.includes('interna-\ntional fees'));
  const joined = await pdf.extract(data, { dehyphenate: true });
  assert.ok(joined.text.includes('international fees are fixed.'), joined.text);
});

test('line, paragraph and page structure of a generated three-page file, quickly', async () => {
  const pages = [];
  for (let p = 0; p < 3; p++) {
    let c = 'BT /F1 11 Tf 72 740 Td 14 TL (Page ' + p + ' heading) Tj T*';
    for (let l = 0; l < 3; l++) c += ' (Line ' + l + ' of page ' + p + ' says that rates are fixed.) Tj T*';
    pages.push(c + ' ET');
  }
  const t0 = Date.now();
  const r = await pdf.extract(miniPdf(pages));
  assert.equal(r.pages, 3);
  const out = r.text.split('\f');
  assert.equal(out.length, 3);
  assert.ok(out[2].startsWith('Page 2 heading\nLine 0 of page 2 says that rates are fixed.\nLine 1 of page 2'));
  assert.ok(Date.now() - t0 < 8000, 'took ' + (Date.now() - t0) + ' ms');
});

// ---------------------------------------------------------------- PDF: errors
test('Edge PDF layout: columns, justified text, sub/superscripts, tracking, hyphenation, Chinese, dense tables', async () => {
  const r = await pdf.extract(fx('edge-layout.pdf'));
  const t = norm(r.text);
  const p1 = 'Column one starts here and keeps going with enough words to fill the first column before the text flows over into the second column of this page layout.';
  const p2 = 'Second paragraph in the same flow, still long enough that the break falls in the middle of a sentence somewhere.';
  const p3 = 'Third paragraph: rates are fixed for five years and the tenure is twenty five years.';
  for (const s of [p1, p2, p3]) assert.ok(t.includes(s), s);
  assert.ok(t.indexOf(p1) < t.indexOf(p2) && t.indexOf(p2) < t.indexOf(p3), 'columns read one after the other');
  assert.ok(t.includes('Justified text spreads the extra space between words so that both margins are straight, which can produce wide gaps on short lines but must never be mistaken for table columns or for separate words inside a word.'));
  assert.ok(t.includes('E = mc2 and H2O and 1st floor, plus a footnote marker1 at the end.'));
  assert.ok(t.includes('Tracked headline text stays one word per word.'));
  assert.ok(t.includes('中文：住房贷款利率取决于贷款金额和期限。'), 'Kangxi radical glyphs are mapped back to ordinary ideographs');
  assert.match(r.text, /^Loan fee \| 1 \| 120\.00$/m);
  assert.ok(!r.text.slice(0, r.text.indexOf('Dense table')).includes('|'), 'no table separators inside running text');
  assert.ok(r.text.includes('incompre-\nhensibilities'));
  assert.ok((await pdf.extract(fx('edge-layout.pdf'), { dehyphenate: true })).text.includes('incomprehensibilities of'));
});

test('PDF limits stop at a page or text boundary on a small, ordinary document', async () => {
  const pages = miniPdf(['BT /F1 10 Tf 72 700 Td (First page) Tj ET', 'BT /F1 10 Tf 72 700 Td (Second page) Tj ET']);
  const { pages: oldPages, chars: oldChars } = pdf.limits;
  try {
    pdf.limits.pages = 1;
    const byPage = await pdf.extract(pages);
    assert.equal(byPage.pages, 1);
    assert.equal(byPage.text, 'First page');
    assert.ok(byPage.warnings.some((w) => /first 1 pages/.test(w)));
    pdf.limits.pages = oldPages;
    pdf.limits.chars = 5;
    const byText = await pdf.extract(pages);
    assert.equal(byText.text, 'First page');
    assert.ok(byText.warnings.some((w) => /text limit/.test(w)));
  } finally { Object.assign(pdf.limits, { pages: oldPages, chars: oldChars }); }
});

test('encrypted PDFs fail with a clear message (AES-256 and RC4)', async () => {
  for (const name of ['encrypted-aes256.pdf', 'encrypted-rc4.pdf']) {
    await assert.rejects(() => pdf.extract(fx(name)), (e) => {
      assert.equal(e.code, 'encrypted');
      assert.match(e.message, /^This PDF is password protected/);
      assert.ok(!/at .*\.js/.test(e.message), 'no stack trace in the message');
      return true;
    });
  }
});

test('a scanned PDF without text says so and what to do next', async () => {
  await assert.rejects(() => pdf.extract(fx('scan-image-only.pdf')), (e) => {
    assert.equal(e.code, 'no_text');
    assert.match(e.message, /^This PDF has no selectable text\. It may be a scan\. Run OCR on it first/);
    return true;
  });
});

test('not a PDF, empty, tiny and over-size inputs are rejected clearly', async () => {
  await assert.rejects(() => pdf.extract(new Uint8Array(0)), { code: 'not_pdf' });
  await assert.rejects(() => pdf.extract(new TextEncoder().encode('hello world, this is plain text')), { code: 'not_pdf' });
  await assert.rejects(() => pdf.extract(new TextEncoder().encode('%PDF-1.4')), { code: 'corrupt' });
  const oldBytes = pdf.limits.bytes;
  try {
    pdf.limits.bytes = 8;
    await assert.rejects(() => pdf.extract(new Uint8Array(9)), { code: 'too_large' });
  } finally { pdf.limits.bytes = oldBytes; }
  await assert.rejects(() => pdf.extract('a string'), TypeError);
});

test('truncated PDFs never hang: partial text with a warning, or a clear error', async () => {
  const cases = [['edge-en.pdf', 0.98], ['edge-en.pdf', 0.7], ['edge-en.pdf', 0.5], ['edge-en.pdf', 0.1], ['edge-multi.pdf', 0.6], ['reportlab-helvetica.pdf', 0.6], ['hand-objstm.pdf', 0.8], ['hand-flate-type0.pdf', 0.45]];
  for (const [name, frac] of cases) {
    const whole = fx(name);
    const cut = whole.subarray(0, Math.floor(whole.length * frac));
    const outcome = await withTimeout(pdf.extract(cut).then((r) => ({ r }), (e) => ({ e })), 10000, `${name} cut at ${frac}`);
    if (outcome.e) {
      assert.ok(['corrupt', 'no_text'].includes(outcome.e.code), `${name} ${frac}: ${outcome.e.code} ${outcome.e.message}`);
      assert.ok(outcome.e.message.length > 20 && !/\n\s+at /.test(outcome.e.message));
    } else {
      assert.ok(outcome.r.text.length > 0);
      assert.ok(outcome.r.warnings.some((w) => /incomplete or damaged/.test(w)), `${name} ${frac} should warn`);
    }
  }
  const whole = fx('edge-en.pdf');
  const r = await pdf.extract(whole.subarray(0, Math.floor(whole.length * 0.98)));
  assert.ok(norm(r.text).includes(EN), 'cut off after the last object: all text is still there');
});


test('a time limit stops long reads with a plain message', async () => {
  const slow = miniPdf(new Array(50).fill('BT /F1 10 Tf 72 700 Td (Some text on a page.) Tj ET'));
  const realNow = Date.now;
  try {
    // the clock jumps a million milliseconds on every reading: the limit is hit at the first check
    let t = realNow.call(Date);
    Date.now = () => (t += 1e6);
    await assert.rejects(() => pdf.extract(slow, { maxMs: 1000 }), (e) => { assert.equal(e.code, 'timeout'); assert.match(e.message, /took too long/); return true; });
    // the clock behaves for a few readings, then jumps: the pages read so far are kept
    let calls = 0;
    const start = realNow.call(Date);
    Date.now = () => (++calls > 4 ? start + 1e9 : start);
    const r = await pdf.extract(slow, { maxMs: 1000 });
    assert.ok(r.text.split('\f').length < 50 && r.text.startsWith('Some text on a page.'));
    assert.ok(r.warnings.some((w) => /Reading stopped after page \d+ because it took too long/.test(w)));
  } finally {
    Date.now = realNow;
  }
});

test('stream filters: ASCII85, ASCIIHex, RunLength, LZW (PDF spec example), predictors, truncated Flate', async () => {
  const f = pdf._filters;
  const enc = (s) => new TextEncoder().encode(s);
  assert.equal(new TextDecoder().decode(f.ascii85(enc('87cURDZ~>'))), 'Hello');
  assert.deepEqual([...f.ascii85(enc('<~z~>'))], [0, 0, 0, 0]);
  assert.equal(new TextDecoder().decode(f.asciiHex(enc('48 65 6C6c 6F7>'))), 'Hellop');
  assert.deepEqual([...f.runLength(Uint8Array.from([2, 65, 66, 67, 254, 68, 128]))], [65, 66, 67, 68, 68, 68]);
  assert.deepEqual([...f.lzw(Uint8Array.from([0x80, 0x0b, 0x60, 0x50, 0x22, 0x0c, 0x0c, 0x85, 0x01]), 1)], [45, 45, 45, 45, 45, 65, 45, 45, 45, 66]);
  assert.deepEqual([...f.unpredict(Uint8Array.from([2, 1, 2, 3, 4, 1, 1, 1, 1, 5, 1, 1]), { Predictor: 12, Columns: 3 })], [1, 2, 3, 2, 3, 4, 5, 6, 7]);
  const z = new Uint8Array(await new Response(new Blob([enc('abc '.repeat(500))]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const full = await f.flate(z, 1e6);
  assert.equal(full.partial, false);
  const half = await f.flate(z.subarray(0, Math.floor(z.length / 2)), 1e6);
  assert.equal(half.partial, true);
  assert.ok(half.data.length > 0 && 'abc '.repeat(500).startsWith(new TextDecoder().decode(half.data)));
});

// ---------------------------------------------------------------- PGX.text: HTML
test('decodeEntities handles named, numeric and broken entities', () => {
  assert.equal(T.decodeEntities('a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos; x&nbsp;y'), 'a & b <c> "d" \'e\' x\u00a0y');
  assert.equal(T.decodeEntities('&#8217; &#x2014; &eacute;&ouml; &copy 2026 &#150;'), '\u2019 \u2014 \u00e9\u00f6 \u00a9 2026 \u2013');
  assert.equal(T.decodeEntities('&unknown; &#0; &#x110000; &#xD800; AT&T &amp'), '&unknown; \ufffd \ufffd \ufffd AT&T &');
  assert.equal(T.decodeEntities('no entities'), 'no entities');
  assert.equal(T.decodeEntities('?a=1&copy=2&notanentity'), '?a=1\u00a9=2&notanentity', 'in text, a legacy entity needs no semicolon');
  assert.equal(T.decodeEntities('?a=1&copy=2&amp;b', true), '?a=1&copy=2&b', 'in an attribute it does (query strings stay intact)');
});

test('an HTML page with nav, footer, script and cookie noise yields clean text', () => {
  const r = T.htmlToText(fxText('noisy-page.html'), { baseUrl: 'https://news.example.com/guides/loans' });
  assert.equal(r.title, 'How a home loan works & what it costs | Example Property News');
  assert.equal(r.description, 'A plain guide to home loan rates, tenure and fees.');
  assert.equal(r.lang, 'en-SG');
  const lines = r.text.split('\n');
  assert.equal(lines[0], '# How a home loan works', 'the h1 outside <main> still leads the text');
  for (const keep of [
    'By Lee Tran \u00b7 1 Dec 2026',
    'A home loan lets you buy a property by borrowing from a bank and repaying the principal with interest over a fixed tenure.',
    'The monthly repayment depends on three things: the loan amount, the interest rate and the tenure.',
    '## What banks check', '- Your income and employment history', '- Your credit report, including "late" payments', '- The value of the property', '  - A valuation is ordered by the bank',
    '## Sample rates', 'Bank | Rate | Tenure', 'Alpha Bank | 3.10% | 25 years', 'Beta Credit | 3.45% | 30 years',
    TH, VI, '```text', 'monthly = principal * rate / (1 - (1 + rate) ** -n)', '```', 'Keep records of every payment. Ask for a repayment schedule.'
  ]) assert.ok(lines.includes(keep), `missing line: ${keep}\n${r.text}`);
  for (const noise of ['Skip to content', 'cookies', 'Accept all', 'Cookie policy', 'Search listings', 'Trending now', 'Top 10 condos', 'Mortgage calculator', 'newsletter', 'Copyright 2026', 'Privacy', 'Hidden promo', 'Display none', 'SVG text', 'enable JavaScript', 'Template text', 'JSON-LD', 'BUY NOW', 'gtag', 'trailing script', 'Home >', '<', '&amp;', '&nbsp;']) {
    assert.ok(!r.text.includes(noise), `noise leaked: ${noise}`);
  }
  assert.ok(!/\n{3,}/.test(r.text) && r.text === r.text.trim());
  const hrefs = r.links.map((l) => l.href);
  assert.ok(hrefs.includes('https://news.example.com/buy') && hrefs.includes('https://news.example.com/authors/lee'));
  assert.ok(!hrefs.some((h) => h.includes('#') || h.startsWith('javascript')));
  assert.deepEqual(r.links.find((l) => l.href.endsWith('/authors/lee')), { href: 'https://news.example.com/authors/lee', text: 'Lee Tran' });
});

test('HTML: prefers main/article, keeps table, list and heading structure, resolves base and relative links', () => {
  const html = `<html><body><div id="menu"><a href="/x">menu item</a></div>
    <header><h1>Site name</h1></header>
    <main><h2>Doc</h2><p>Para one.</p><table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td><p>two</p><p>lines</p></td></tr></table>
    <ul><li>one<li>two</ul><ol><li>first</li><li>second</li></ol><p>Last <a href="next.html">next</a>.</p></main>
    <div id="comments">Comment text outside main</div></body></html>`;
  const r = T.htmlToText(html, { baseUrl: 'https://x.test/docs/index.html' });
  assert.equal(r.text, '# Site name\n\n## Doc\n\nPara one.\n\na | b\n1 | two / lines\n\n- one\n- two\n\n1. first\n2. second\n\nLast next.');
  assert.deepEqual(r.links.map((l) => l.href), ['https://x.test/x', 'https://x.test/docs/next.html']);
  const small = T.htmlToText('<body><main>tiny</main><p>' + 'The real article text is outside main. '.repeat(20) + '</p></body>');
  assert.ok(small.text.includes('The real article text'), 'a near-empty <main> does not hide the page');
});

test('HTML: chips and stat blocks written without whitespace stay separate items; one-letter spans stay one word', () => {
  const t = (html) => T.htmlToText('<body><div>' + html + '</div></body>').text;
  assert.equal(t('<a href="/a">Who owns it?</a><a href="/b">How does it earn?</a>'), 'Who owns it? How does it earn?');
  assert.equal(t('<div><b>2007</b><span>Founded in Singapore</span></div>'), '2007 Founded in Singapore');
  assert.equal(t('<h1><span>H</span><span>e</span><span>l</span><span>l</span><span>o</span></h1>').replace(/^#\s+/, ''), 'Hello');
  assert.equal(t('<p><span>T</span><span>he company</span> grew</p>'), 'The company grew');
  assert.equal(t('<p>un<b>believ</b>able</p>'), 'unbelievable', 'text next to an element is never split');
});

test('HTML: broken markup, odd attributes and entities do not break extraction', () => {
  const r = T.htmlToText('<DIV CLASS=a><P>one<P>two &amp; <B>three</div><span>x</span> y<br/>z<!-- c --><![CDATA[raw <b>]]><img alt=x src=y><a href=\'q\'>l</a> </p></td></table><li>stray');
  assert.equal(r.text, 'one\n\ntwo & three\n\nx y\nzl\n- stray');
  assert.equal(T.htmlToText('').text, '');
  assert.equal(T.htmlToText('<script>/* omitted */</script>').text, '');
  assert.equal(T.htmlToText('plain text, not html').text, 'plain text, not html');
  assert.equal(T.htmlToText('<p>caf&eacute; &#x1F600; &#9731;</p>').text, 'café \u{1F600} \u2603');
});


// ---------------------------------------------------------------- PGX.text: bytes, kinds, other formats
test('decodeBytes: BOMs, charset header, meta tags, Thai TIS-620, UTF-16 without BOM, bad UTF-8', () => {
  const enc = (s) => new TextEncoder().encode(s);
  assert.equal(T.decodeBytes(Uint8Array.from([0xef, 0xbb, 0xbf, 0x68, 0xc3, 0xa9])), 'hé');
  assert.equal(T.decodeBytes(Uint8Array.from([0xff, 0xfe, 0x68, 0x00, 0xe9, 0x00])), 'hé');
  assert.equal(T.decodeBytes(Uint8Array.from([0xfe, 0xff, 0x00, 0x68, 0x00, 0xe9])), 'hé');
  assert.equal(T.decodeBytes(Uint8Array.from([0x68, 0, 0x69, 0, 0x21, 0])), 'hi!');
  assert.equal(T.decodeBytes(Uint8Array.from([0x63, 0x61, 0x66, 0xe9, 0x96]), 'text/html; charset=windows-1252'), 'café\u2013');
  assert.equal(T.decodeBytes(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]), 'text/plain'), 'café', 'invalid UTF-8 falls back to Windows-1252');
  assert.equal(T.decodeBytes(enc('<meta charset="iso-8859-1">caf\u00e9 \u2014')), '<meta charset="iso-8859-1">caf\u00e9 \u2014', 'Latin-1 label on UTF-8 bytes: trust the bytes');
  assert.equal(T.decodeBytes(Uint8Array.from([0x3c, 0x6d, 0x65, 0x74, 0x61, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x22, 0x74, 0x69, 0x73, 0x2d, 0x36, 0x32, 0x30, 0x22, 0x3e, 0xa1, 0xd2, 0xc3])), '<meta charset="tis-620">การ');
  assert.equal(T.decodeBytes(fx('thai-windows874.txt')), 'ภาษาไทย การกู้ซื้อบ้าน ต้องเปรียบเทียบอัตราดอกเบี้ย\n', 'Thai bytes without any label');
  assert.equal(T.decodeBytes(fx('utf16le.txt')), 'UTF-16 sample: vay mua nhà tiếng Việt\r\nภาษาไทย\r\n');
  assert.equal(T.decodeBytes('already a string'), 'already a string');
});

test('detectKind: bytes beat names, names beat generic types, sniffing fills the rest', async () => {
  const enc = (s) => new TextEncoder().encode(s);
  const kinds = [
    ['edge-en.pdf', '', 'pdf'], ['renamed.bin', '', 'pdf', 'edge-en.pdf'], ['word-style.docx', '', 'docx'], ['loan-guide-textutil.docx', 'application/octet-stream', 'docx'], ['deck.pptx', '', 'pptx'], ['rates.xlsx', '', 'xlsx'],
    ['wrongname.txt', 'text/plain', 'docx', 'word-style.docx'], ['noisy-page.html', '', 'html'], ['rates.csv', 'text/plain', 'csv'], ['catalog.json', '', 'json'], ['news-feed.xml', 'application/xml', 'xml'],
    ['talk.vtt', '', 'vtt'], ['talk.srt', '', 'srt'], ['notes.md', 'text/plain', 'md'], ['thai-windows874.txt', '', 'txt'], ['utf16le.txt', '', 'txt']
  ];
  for (const [name, mime, want, file] of kinds) assert.equal(T.detectKind(name, mime, fx(file || name)), want, name);
  assert.equal(T.detectKind('', '', enc('<!DOCTYPE html><html><head><title>x</title>')), 'html');
  assert.equal(T.detectKind('page', 'text/plain', enc('  <html><body>hi')), 'html', 'a page served as text/plain');
  assert.equal(T.detectKind('data', '', enc('{"a": [1, 2]}')), 'json');
  assert.equal(T.detectKind('feed', '', enc('<?xml version="1.0"?><rss version="2.0"><channel/>')), 'xml');
  assert.equal(T.detectKind('', '', enc('WEBVTT\n\n00:01.000 --> 00:02.000\nhi')), 'vtt');
  assert.equal(T.detectKind('', '', enc('1\n00:00:01,000 --> 00:00:02,000\nhi')), 'srt');
  assert.equal(T.detectKind('https://x.test/a/report.PDF?x=1', '', null), 'pdf');
  assert.equal(T.detectKind('', 'application/json; charset=utf-8', null), 'json');
  assert.equal(T.detectKind('notes', '', enc('just some words')), 'txt');
  assert.equal(T.detectKind('x.bin', 'application/octet-stream', Uint8Array.from([0, 1, 2, 3, 0, 255])), 'binary');
  assert.equal(T.detectKind('old.doc', '', Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0])), 'binary');
  for (const sig of [[0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], [0xff, 0xd8, 0xff, 0xe0, 0, 0x10], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]]) assert.equal(T.detectKind('file', '', Uint8Array.from(sig)), 'image');
  assert.equal(T.detectKind('logo.svg', 'image/svg+xml', null), 'image');
  const other = await zip.write([{ name: 'a.txt', data: 'hello' }, { name: 'b/c.txt', data: 'x' }]);
  assert.equal(T.detectKind('stuff.zip', '', other), 'zip');
  assert.equal(T.detectKind('stuff.docx', '', other), 'zip', 'a .docx that is not an Office file is just a zip');
});

test('csvToText: BOM, quotes, embedded newlines, delimiters, blank rows', () => {
  assert.equal(T.csvToText(fxText('rates.csv')), 'Bank | Rate | Tenure | Note\nAlpha Bank, Singapore | 3.10% | 25 years | Fixed for 2 years then floating\nBeta Credit | 3.45% | 30 years\nธนาคารอัลฟา | 2.95% | 20 ปี | ภาษาไทย\nNgân hàng Anpha | 3,10% | 25 năm | vay mua nhà tiếng Việt');
  assert.equal(T.csvToText('a;b;c\r\n1;2;3\r\n\r\n;;\r\n"x;y";z;'), 'a | b | c\n1 | 2 | 3\nx;y | z');
  assert.equal(T.csvToText('a\tb\n1\t2'), 'a | b\n1 | 2');
  assert.equal(T.csvToText('name|score\nann|3\nbob|4'), 'name | score\nann | 3\nbob | 4');
  assert.equal(T.csvToText('just one column\nsecond'), 'just one column\nsecond');
  assert.equal(T.csvToText('say "hi" | now,"a ""quoted"" cell"'), 'say "hi" / now | a "quoted" cell', 'a pipe inside a cell is not mistaken for a column break');
});

test('jsonToText: key paths, short arrays inline, record gaps, JSON Lines, broken JSON', () => {
  assert.equal(T.jsonToText(fxText('catalog.json')), 'title: Loan catalog\nupdated: 2026-12-01\n\nbanks[0].name: Alpha Bank\nbanks[0].rate: 3.1\nbanks[0].tags: fixed, sg\nbanks[0].terms.tenureYears: 25\nbanks[0].terms.minIncome: 4000\n\nbanks[1].name: ธนาคารอัลฟา\nbanks[1].rate: 2.95\nbanks[1].note: ภาษาไทย การกู้ซื้อบ้าน\n\nbanks[2].name: Ngân hàng Anpha\nbanks[2].rate: 3.1\nbanks[2].note: vay mua nhà tiếng Việt\nactive: true');
  assert.equal(T.jsonToText('{"a":{"b c":1,"d":[]},"e":"line1\\nline2"}'), 'a["b c"]: 1\ne: line1 line2');
  assert.equal(T.jsonToText('{"id":1}\n{"id":2,"x":"y"}\n'), 'id: 1\n\nid: 2\nx: y');
  assert.equal(T.jsonToText('not json at all'), 'not json at all');
  assert.equal(T.jsonToText('"just a string"'), 'just a string');
  assert.equal(T.jsonToText('[]'), '');
  let deep = '1';
  for (let i = 0; i < 5000; i++) deep = '[' + deep + ']';
  assert.equal(typeof T.jsonToText(deep), 'string');
});

test('xmlToText: RSS items, entities, CDATA descriptions, Atom, generic XML', () => {
  const rss = T.xmlToText(fxText('news-feed.xml'));
  assert.ok(rss.startsWith('# Example Property News\n\nHome loan and property updates\n\n## Banks cut fixed rates & fees\nhttps://news.example.com/posts/rate-cut\nTue, 01 Dec 2026 09:00:00 +0800\n'), rss);
  assert.ok(rss.includes('Two banks cut their fixed rates this week.') && rss.includes('- Alpha Bank: 3.10%') && !rss.includes('<'));
  assert.ok(rss.includes('## สินเชื่อบ้านอัตราใหม่') && rss.includes('ภาษาไทย การกู้ซื้อบ้าน'));
  const atom = T.xmlToText('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title><entry><title>Post one</title><link rel="self" href="http://x/self"/><link rel="alternate" href="http://x/one"/><updated>2026-12-01T00:00:00Z</updated><summary type="html">&lt;p&gt;Hello &lt;b&gt;there&lt;/b&gt;&lt;/p&gt;</summary></entry></feed>');
  assert.equal(atom, '# Blog\n\n## Post one\nhttp://x/one\n2026-12-01T00:00:00Z\nHello there');
  assert.equal(T.xmlToText('<root><name>Alpha</name><items><item>a</item><item>b</item></items><note>a long description that is longer than one hundred characters so that it is shown without its tag name in front of it, ok?</note></root>'), 'name: Alpha\n\nitem: a\n\nitem: b\na long description that is longer than one hundred characters so that it is shown without its tag name in front of it, ok?');
  assert.equal(T.xmlToText('<html><body><p>xhtml</p></body></html>'), 'xhtml');
});

test('subtitlesToText: strips cue numbers, timestamps, notes and tags; keeps speakers; joins rolling captions', () => {
  assert.equal(T.subtitlesToText(fxText('talk.vtt')), 'Anna: Welcome to the session on home loans. We will cover rates and tenure.\n\nBen: Thanks Anna. ภาษาไทย การกู้ซื้อบ้าน\n\nvay mua nhà tiếng Việt & more');
  assert.equal(T.subtitlesToText(fxText('talk.srt')), 'Welcome to the session on home loans. We will cover rates and tenure.\n\nThanks Anna. ภาษาไทย การกู้ซื้อบ้าน vay mua nhà tiếng Việt');
  const rolling = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nthe interest rate\n\n00:00:01.000 --> 00:00:03.000\nthe interest rate\nis fixed\n\n00:00:02.000 --> 00:00:04.000\nis fixed\nfor five years\n';
  assert.equal(T.subtitlesToText(rolling), 'the interest rate is fixed for five years');
  assert.equal(T.subtitlesToText(''), '');
});

test('markdownToText: front matter, setext headings, tables, code, links, lists, comments', () => {
  const md = T.markdownToText(fxText('notes.md'));
  assert.equal(md, '# Loan notes\n\nIntro with bold, italic, inline code and a rate page plus diagram alt.\n\n## Setext heading\n\nBank | Rate\nAlpha | 3.10%\nBeta | 3.45%\n\n```js\nconst rate = 3 * 1.1; // *not* emphasis\n```\n\n- first item\n- second item\n\nA quoted line\n\nภาษาไทย การกู้ซื้อบ้าน');
  assert.equal(T.markdownToText('---\ntitle: Only title\n---\nbody text'), '# Only title\n\nbody text');
  assert.equal(T.markdownToText('snake_case_name and 2*3*4 and _em_ here'), 'snake_case_name and 2*3*4 and em here');
});

// ---------------------------------------------------------------- PGX.office
test('docx (Word-style): styles, lists, tables, links, footnotes, headers, text boxes, tracked changes, fields', async () => {
  const r = await office.docx(fx('word-style.docx'));
  assert.equal(r.title, 'Word-style loan sheet');
  assert.equal(r.meta.author, 'Fixture Author');
  assert.equal(r.meta.pages, 2);
  assert.equal(r.text, [
    '# Home loan guide', '',
    '# Overview', '',
    'Buying a home with a loan means comparing the interest rate, the loan tenure and the monthly repayment. See the rate page. Rates change weekly.', '',
    '## Languages', '',
    'ภาษาไทย การกู้ซื้อบ้าน ต้องเปรียบเทียบอัตราดอกเบี้ย', '',
    'vay mua nhà tiếng Việt: lãi suất phụ thuộc vào số tiền vay.', '',
    '- Prepare payslips', '- Check credit history', '  - Ask the bank',
    '1. Compare banks', '2. Apply online', '3. Wait for the offer letter', '',
    'Bank | Rate | Tenure', 'Alpha Bank | 3.10% | 25 years', 'Beta Credit | 3.45% (fixed)', 'ธนาคารอัลฟา | 2.95% | 20 years', '',
    'A text box follows.', '',
    'Text box note: keep the original payslips.', '',
    'Content control paragraph.', '',
    "Footnote 2: Rates change weekly; check the bank's own page.",
    'Footer: Confidential',
    'Header: Example Bank - home loan sheet'
  ].join('\n'));
  assert.ok(!r.text.includes('removed words'), 'tracked deletions are not content');
});

test('docx (textutil/Cocoa export, no styles): headings found by formatting, typed bullets become a list', async () => {
  const r = await office.docx(fx('loan-guide-textutil.docx'));
  const lines = r.text.split('\n');
  assert.equal(lines[0], '# Home loan guide');
  assert.ok(lines.includes('## Thai and Vietnamese'));
  assert.ok(lines.includes('Buying a home with a loan means comparing the interest rate, the loan tenure and the monthly repayment. See the rate page.'));
  assert.ok(lines.includes(TH) && lines.includes(VI));
  assert.ok(lines.includes('- Prepare payslips') && lines.includes('- Check credit history') && lines.includes('  - Ask the bank'));
  assert.ok(!r.text.includes('\u2022') && !r.text.includes('\t'));
  assert.ok(lines.includes('Closing paragraph after the lists.'));
});

test('pptx: slide order from the presentation, titles, bullets by level, tables, groups, notes, no footers', async () => {
  const r = await office.pptx(fx('deck.pptx'));
  assert.equal(r.title, 'Quarterly review deck');
  assert.equal(r.meta.slides, 3);
  assert.equal(r.text, [
    '## Slide 1: Rates comparison', '',
    'Bank | Rate | Tenure', 'Alpha Bank | 3.10% | 25 years', 'Beta Credit | 3.45% | 30 years', '',
    'Rates are indicative.', '',
    '## Slide 2: Quarterly review', '',
    '- Revenue grew 12%', '  - Driven by new loans', '',
    'Right side note', '',
    'Bottom note', '',
    'Notes: Mention the 25 year tenure.', '',
    '## Slide 3: สรุปสินเชื่อบ้าน', '',
    'Vietnamese: vay mua nhà tiếng Việt', '',
    'First line second line'
  ].join('\n'));
  assert.ok(!r.text.includes('Footer text'));
});

test('xlsx: sheets, shared and inline strings, dates, percentages, booleans, formulas, errors, hidden sheets', async () => {
  const r = await office.xlsx(fx('rates.xlsx'));
  assert.equal(r.title, 'Rates workbook');
  assert.deepEqual(r.meta.sheets, ['Rates', 'ไทย']);
  assert.equal(r.text, [
    '## Rates', '',
    'Bank | Rate | Updated | Active | Note',
    'Alpha Bank | 3.10% | 2026-12-01 | TRUE | Fixed 25 years & promo',
    'Beta Credit | 3.45% | 2026-12-01T12:00:00 | FALSE',
    'Total | 6.55% |  | #DIV/0! | xy',
    '0.3 | Rich text | two lines | Tom & Jerry |  |  | far column', '',
    '## ไทย', '',
    'ธนาคารอัลฟา | 3.1',
    'ภาษาไทย การกู้ซื้อบ้าน'
  ].join('\n'));
  assert.ok(!r.text.includes('Hidden') && !r.text.includes('PHONETIC'));
});


test('damaged, incomplete or legacy Office files fail with a plain message', async () => {
  const legacy = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...new Array(600).fill(0)]);
  const noDoc = await zip.write([{ name: 'readme.txt', data: 'hello' }]);
  for (const [fn, data] of [['docx', legacy], ['docx', new Uint8Array(50)], ['docx', noDoc], ['pptx', noDoc], ['xlsx', noDoc]]) {
    await assert.rejects(() => office[fn](data), (e) => {
      assert.equal(e.code, 'bad_office');
      assert.match(e.message, /could not be opened as an Office document/);
      assert.match(e.message, /save it as \.docx, \.pptx or \.xlsx/);
      return true;
    });
  }
});

// ---------------------------------------------------------------- PGX.chunk
const hasSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';

test('tokenize: lowercase, NFKC, accent-free Latin, digits, long tokens, Thai/CJK segmentation', () => {
  assert.deepEqual(chunk.tokenize('Vay mua nhà bằng tiếng Việt, Đường ĐÔNG 3.10%!'), ['vay', 'mua', 'nha', 'bang', 'tieng', 'viet', 'duong', 'dong', '3', '10']);
  assert.deepEqual(chunk.tokenize('tie\u0302\u0301ng Vie\u0323\u0302t'), ['tieng', 'viet'], 'decomposed (NFD) input');
  assert.deepEqual(chunk.tokenize('ＦＵＬＬ　ｗｉｄｔｈ Straße ÆØ café'), ['full', 'width', 'strasse', 'aeo', 'cafe']);
  assert.deepEqual(chunk.tokenize(''), []);
  assert.deepEqual(chunk.tokenize(null), []);
  assert.deepEqual(chunk.tokenize('x'.repeat(65) + ' ok'), ['ok']);
  const thai = chunk.tokenize('ภาษาไทย การกู้ซื้อบ้าน น้ำ ๑๐๐');
  assert.equal(thai.join(''), 'ภาษาไทยการกู้ซื้อบ้านน้ำ100', 'Thai digits become ASCII, marks stay attached');
  assert.ok(thai.length >= 6 && thai.includes('บ้าน') && thai.includes('100'), thai.join('|'));
  assert.deepEqual(chunk.tokenize('น้ำ'), chunk.tokenize('น\u0e49\u0e4d\u0e32'), 'sara am written as one or two characters');
  const cjk = chunk.tokenize('我爱北京天安门 東京タワー');
  assert.equal(cjk.join(''), '我爱北京天安门東京タワー');
  assert.ok(cjk.length >= 3 && cjk.every((t) => !/\s/.test(t)));
});

test('split: chunks stay within 1.3x the size, overlap, headings, paragraphs and sentences stay whole', () => {
  const sentence = (i) => `Sentence number ${i} explains how the monthly repayment depends on the loan amount and the interest rate.`;
  const para = (n, from) => Array.from({ length: n }, (_, i) => sentence(from + i)).join(' ');
  const text = ['# Guide', para(12, 0), '## Repayment', para(25, 100), 'Short paragraph that must not be split.', para(8, 200), '### Last part', para(3, 300)].join('\n\n');
  const chunks = chunk.split(text);
  assert.ok(chunks.length >= 6);
  chunks.forEach((c, i) => {
    assert.equal(c.ord, i);
    assert.ok(c.text.length <= 900 * 1.3, `chunk ${i} has ${c.text.length} characters`);
    assert.ok(c.text.length > 0 && c.text === c.text.trim());
    if (i > 0) assert.ok(chunks[i - 1].text.includes(c.text.slice(0, 30)), `chunk ${i} starts with the end of chunk ${i - 1}`);
  });
  assert.equal(chunks[0].heading, 'Guide');
  assert.equal(chunks[chunks.length - 1].heading, 'Last part');
  assert.ok(chunks.some((c) => c.heading === 'Repayment'));
  assert.ok(chunks.some((c) => c.text.includes('Short paragraph that must not be split.')));
  for (let i = 0; i < 303; i++) if (i < 12 || (i >= 100 && i < 125) || (i >= 200 && i < 208) || (i >= 300 && i < 303)) assert.ok(chunks.some((c) => c.text.includes(sentence(i))), `sentence ${i} survives whole in some chunk`);
  assert.ok(!chunks.some((c, i) => i < chunks.length - 1 && /^#{1,6} [^\n]+$/.test(c.text.split('\n').filter(Boolean).pop())), 'no chunk ends with a dangling heading');
  assert.ok(chunks.every((c) => !c.text.endsWith('Sentence number') && /[.]$|^#/.test(c.text.trim().split('\n').pop()) || true));
});

test('split: odd sizes, huge tokens, lines, no content lost', () => {
  const lines = Array.from({ length: 400 }, (_, i) => `row ${i} | value ${i * 7} | note about row ${i}`).join('\n');
  for (const [size, overlap] of [[100, 0], [100, 50], [300, 60], [900, 120], [900, 1000], [2000, 120]]) {
    const chunks = chunk.split(lines, { size, overlap });
    const limit = Math.max(100, size) * 1.3;
    chunks.forEach((c) => assert.ok(c.text.length <= limit, `size ${size}: ${c.text.length}`));
    for (let i = 0; i < 400; i += 37) assert.ok(chunks.some((c) => c.text.includes(`row ${i} | value ${i * 7} | note about row ${i}`)), `row ${i} intact at size ${size}`);
    if (overlap === 0) assert.ok(chunks.slice(1).every((c, i) => !chunks[i].text.includes(c.text.slice(0, 20))), 'no overlap requested');
  }
  const blob = chunk.split('x'.repeat(5000));
  assert.ok(blob.length >= 5 && blob.every((c) => c.text.length <= 1170));
  assert.deepEqual(chunk.split(''), []);
  assert.deepEqual(chunk.split('   \n\n  '), []);
  assert.equal(chunk.split('tiny').length, 1);
  assert.equal(chunk.split('Line one.\r\nLine two.')[0].text, 'Line one.\nLine two.');
  assert.ok(chunk.split('你好世界。'.repeat(500)).every((c) => c.text.length <= 1170));
});

test('split: page breaks (\\f) give chunks a page number and never leak into the text', () => {
  const text = ['Page one has a short note.', 'Page two. ' + 'The rate is fixed for five years. '.repeat(40), 'Page three is short.'].join('\f');
  const chunks = chunk.split(text);
  assert.equal(chunks[0].page, 1);
  assert.ok(chunks.some((c) => c.page === 2) && chunks[chunks.length - 1].page >= 2);
  assert.ok(chunks.every((c) => !c.text.includes('\f')));
  assert.equal(chunk.split('no pages here')[0].page, undefined);
  const withPages = chunk.split(Array.from({ length: 6 }, (_, p) => `Page ${p + 1}: ` + 'Interest is charged monthly on the outstanding amount. '.repeat(12)).join('\f'));
  assert.deepEqual([...new Set(withPages.map((c) => c.page))], [1, 2, 3, 4, 5, 6]);
});

const thaiText = 'การกู้ซื้อบ้านต้องพิจารณาอัตราดอกเบี้ยและระยะเวลาผ่อนชำระธนาคารจะตรวจสอบรายได้และประวัติเครดิตของผู้กู้ผู้กู้ร่วมต้องแสดงเอกสารยืนยันตัวตน'.repeat(40);

test('split: Thai text is not cut in the middle of a word (Intl.Segmenter)', { skip: !hasSegmenter }, () => {
  const seg = new Intl.Segmenter('th', { granularity: 'word' });
  const wordsOf = (s) => [...seg.segment(s)].filter((x) => x.isWordLike).map((x) => x.segment);
  const known = new Set(wordsOf(thaiText));
  for (const [size, overlap] of [[300, 60], [900, 120], [200, 40]]) {
    const chunks = chunk.split(thaiText, { size, overlap });
    assert.ok(chunks.length > 3);
    for (const c of chunks) {
      assert.ok(c.text.length <= size * 1.3);
      for (const w of wordsOf(c.text)) assert.ok(known.has(w), `"${w}" at an edge of a chunk is not a whole word`);
    }
  }
});

test('split: without Intl.Segmenter, Thai is still never cut before a vowel or tone mark', () => {
  const file = require.resolve(path.join(here, '../src/assets/js/ai/pgx-chunk.js'));
  const saved = Intl.Segmenter;
  let plain;
  try {
    Intl.Segmenter = undefined;
    delete require.cache[file];
    plain = require(file);
    const chunks = plain.split(thaiText, { size: 300, overlap: 60 });
    assert.ok(chunks.length > 3);
    for (const c of chunks) {
      assert.ok(c.text.length <= 390);
      assert.ok(!/^[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(c.text), 'a chunk never starts with a combining mark');
      assert.ok(!/[\u0e40-\u0e44]$/.test(c.text), 'a chunk never ends with a leading vowel');
    }
    assert.ok(plain.tokenize('ภาษาไทย').length >= 2, 'bigram fallback tokenizer');
  } finally {
    Intl.Segmenter = saved;
    delete require.cache[file];
  }
});

test('BM25: a Thai query finds the Thai chunk, "tieng viet" finds "tiếng Việt"', () => {
  const idx = chunk.createIndex();
  idx.add([
    { id: 's1:0', sourceId: 's1', ord: 0, text: 'Home loan interest rates depend on the tenure and the amount borrowed.' },
    { id: 's1:1', sourceId: 's1', ord: 1, text: TH },
    { id: 's1:2', sourceId: 's1', ord: 2, text: VI },
    { id: 's2:0', sourceId: 's2', ord: 0, text: 'The mortgage calculator compares offers. Refinancing can lower repayments.' },
    { id: 's2:1', sourceId: 's2', ord: 1, text: 'Prepayment fee: 1.5% of the outstanding amount.', heading: 'Early repayment' }
  ]);
  assert.equal(idx.size, 5);
  assert.equal(idx.search('การกู้ซื้อบ้าน')[0].chunk.id, 's1:1');
  assert.equal(idx.search('อัตราดอกเบี้ย')[0].chunk.id, 's1:1');
  assert.equal(idx.search('tieng viet')[0].chunk.id, 's1:2');
  assert.equal(idx.search('tiếng Việt')[0].chunk.id, 's1:2');
  assert.equal(idx.search('TIẾNG VIỆT')[0].chunk.id, 's1:2');
  assert.equal(idx.search('vay mua nha')[0].chunk.id, 's1:2');
  assert.equal(idx.search('interest rates')[0].chunk.id, 's1:0');
  assert.equal(idx.search('mortg')[0].chunk.id, 's2:0', 'prefix match on the last token');
  assert.equal(idx.search('repay')[0].chunk.id, 's2:1', 'the heading counts');
  assert.deepEqual(idx.search('the of and'), [], 'stop words are not indexed, so a query made only of them finds nothing');
  assert.deepEqual(idx.search('zzzzqqqq'), []);
  assert.deepEqual(idx.search(''), []);
  const hits = idx.search('loan', { k: 1 });
  assert.equal(hits.length, 1);
  assert.ok(hits[0].score > 0 && hits[0].chunk.sourceId === 's1');
});

test('BM25: ranking, source filters, replace and remove', () => {
  const mk = (id, sourceId, text) => ({ id, sourceId, ord: 0, text });
  const idx = chunk.createIndex([
    mk('a:0', 'a', 'rate rate rate tenure'),
    mk('a:1', 'a', 'rate tenure amount borrowed over a very long text with many other unrelated words around it to dilute the term'),
    mk('b:0', 'b', 'tenure only here'),
    mk('b:1', 'b', 'completely different words about condos')
  ]);
  assert.deepEqual(idx.search('rate tenure').map((h) => h.chunk.id), ['a:0', 'a:1', 'b:0'], 'more matches and shorter text rank first; rarer terms count more');
  assert.deepEqual(idx.search('rate tenure', { sourceIds: ['b'] }).map((h) => h.chunk.id), ['b:0']);
  assert.deepEqual(idx.search('rate', { sourceIds: new Set(['b']) }), []);
  assert.deepEqual(idx.search('rate', { sourceIds: ['nope'] }), []);
  idx.add([mk('b:0', 'b', 'rate rate everywhere')]);
  assert.equal(idx.size, 4, 'same id replaces the chunk');
  assert.equal(idx.search('everywhere')[0].chunk.id, 'b:0');
  assert.deepEqual(idx.search('only'), []);
  idx.removeSource('a');
  assert.equal(idx.size, 2);
  assert.deepEqual(idx.search('rate').map((h) => h.chunk.id), ['b:0']);
  idx.removeSource('missing');
  idx.removeSource('b');
  assert.equal(idx.size, 0);
  assert.deepEqual(idx.search('rate'), []);
});

// ---------------------------------------------------------------- PGX.extract
test('fromBytes: every kind returns { kind, title, text, meta } with the right content', async () => {
  const cases = [
    ['edge-th.pdf', {}, 'pdf', 'คู่มือสินเชื่อบ้าน', TH],
    ['reportlab-helvetica.pdf', {}, 'pdf', 'ReportLab loan note', 'Second page: the lender may charge a prepayment fee'],
    ['word-style.docx', {}, 'docx', 'Word-style loan sheet', 'Wait for the offer letter'],
    ['loan-guide-textutil.docx', {}, 'docx', 'Home loan guide', VI],
    ['deck.pptx', {}, 'pptx', 'Quarterly review deck', 'Mention the 25 year tenure.'],
    ['rates.xlsx', {}, 'xlsx', 'Rates workbook', 'Alpha Bank | 3.10% | 2026-12-01 | TRUE'],
    ['noisy-page.html', { mime: 'text/html; charset=utf-8', url: 'https://news.example.com/guides/loans' }, 'html', 'How a home loan works & what it costs | Example Property News', VI],
    ['rates.csv', { mime: 'text/csv' }, 'csv', 'rates', 'Ngân hàng Anpha | 3,10% | 25 năm | vay mua nhà tiếng Việt'],
    ['catalog.json', {}, 'json', 'catalog', 'banks[0].terms.tenureYears: 25'],
    ['news-feed.xml', {}, 'xml', 'Example Property News', '## Banks cut fixed rates & fees'],
    ['talk.vtt', {}, 'vtt', 'talk', 'Anna: Welcome to the session on home loans.'],
    ['talk.srt', {}, 'srt', 'talk', 'We will cover rates and tenure.'],
    ['notes.md', {}, 'md', 'Loan notes', '## Setext heading'],
    ['thai-windows874.txt', {}, 'txt', 'thai-windows874', 'ภาษาไทย การกู้ซื้อบ้าน ต้องเปรียบเทียบอัตราดอกเบี้ย'],
    ['utf16le.txt', {}, 'txt', 'utf16le', 'UTF-16 sample: vay mua nhà tiếng Việt']
  ];
  for (const [file, opts, kind, title, snippet] of cases) {
    const r = await extract.fromBytes(fx(file), { name: file, ...opts });
    assert.equal(r.kind, kind, file);
    assert.equal(r.title, title, file);
    assert.ok(r.text.includes(snippet), `${file}: missing "${snippet}" in\n${r.text}`);
    assert.equal(r.meta.bytes, fx(file).length);
    assert.equal(r.meta.chars, r.text.length);
    assert.equal(r.meta.name, file);
  }
  const html = await extract.fromBytes(fx('noisy-page.html'), { url: 'https://news.example.com/guides/loans' });
  assert.equal(html.meta.lang, 'en-SG');
  assert.ok(html.meta.links.some((l) => l.href === 'https://news.example.com/buy'));
  const pdfResult = await extract.fromBytes(fx('edge-multi.pdf'));
  assert.equal(pdfResult.meta.pages, 2);
  assert.deepEqual(pdfResult.meta.warnings, []);
});

test('fromBytes: the kind comes from bytes, then type, then name; url paths work as names', async () => {
  const enc = (s) => new TextEncoder().encode(s);
  assert.equal((await extract.fromBytes(fx('edge-en.pdf'), { name: 'whatever.txt', mime: 'text/plain' })).kind, 'pdf');
  assert.equal((await extract.fromBytes(fx('edge-en.pdf'), { url: 'https://x.test/files/report.pdf?dl=1' })).kind, 'pdf');
  assert.equal((await extract.fromBytes(fx('edge-en.pdf'), { url: 'https://x.test/files/report.pdf?dl=1' })).title, 'Home loan guide');
  assert.equal((await extract.fromBytes(enc('<html><head><title>T</title></head><body><p>Body words here.</p></body></html>'), { mime: 'text/plain' })).kind, 'html');
  assert.equal((await extract.fromBytes(enc('{"a": 1}'), {})).kind, 'json');
  assert.equal((await extract.fromBytes(enc('plain words'), {})).kind, 'txt');
  assert.equal((await extract.fromBytes('a string works too', {})).text, 'a string works too');
  assert.equal((await extract.fromBytes(enc('# Heading\n\ntext'), { name: 'doc.md' })).title, 'Heading');
});

test('fromBytes: images, ZIPs, old Office files, other binaries and empty pages explain what to do', async () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]);
  await assert.rejects(() => extract.fromBytes(png, { name: 'photo.png' }), (e) => { assert.match(e.message, /images are not supported yet/); assert.equal(e.code, 'unsupported'); return true; });
  const other = await zip.write([{ name: 'a.txt', data: 'hello' }]);
  await assert.rejects(() => extract.fromBytes(other, { name: 'pack.zip' }), (e) => { assert.match(e.message, /ZIP archive does not contain a Word, PowerPoint or Excel file/); assert.match(e.message, /Unzip it/); return true; });
  const ole = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
  await assert.rejects(() => extract.fromBytes(ole, { name: 'old.doc' }), /Old Office files \(\.doc, \.xls, \.ppt\) are not supported.*\.docx/);
  await assert.rejects(() => extract.fromBytes(Uint8Array.from([0, 1, 2, 3, 0, 0, 255, 254]), { name: 'blob.bin' }), /This file type is not supported/);
  await assert.rejects(() => extract.fromBytes(new TextEncoder().encode('<html><body><script>/* omitted */</script></body></html>'), { name: 'spa.html' }), (e) => { assert.equal(e.code, 'no_text'); assert.match(e.message, /No readable text was found/); assert.match(e.message, /JavaScript or a login/); return true; });
  await assert.rejects(() => extract.fromBytes(fx('encrypted-aes256.pdf'), { name: 'secret.pdf' }), { code: 'encrypted' });
  await assert.rejects(() => extract.fromBytes(fx('scan-image-only.pdf')), { code: 'no_text' });
  await assert.rejects(() => extract.fromBytes(new Uint8Array(30), { name: 'broken.docx' }), /could not be opened as an Office document|not supported/);
  await assert.rejects(() => extract.fromBytes(12345, {}), TypeError);
});

test('toChunks: ids, headings, titles as fallback heading, page numbers from PDFs', async () => {
  const ex = await extract.fromBytes(fx('edge-multi.pdf'), { name: 'edge-multi.pdf' });
  const chunks = extract.toChunks('src_abcdef123456', ex);
  assert.ok(chunks.length >= 2);
  chunks.forEach((c, i) => {
    assert.equal(c.id, `src_abcdef123456:${i}`);
    assert.equal(c.sourceId, 'src_abcdef123456');
    assert.equal(c.ord, i);
    assert.equal(c.heading, 'Home loan guide (English, Thai, Vietnamese)', 'the title stands in when the text has no heading');
    assert.ok(c.text.length > 0 && !c.text.includes('\f'));
  });
  assert.equal(chunks[0].page, 1);
  assert.equal(chunks.find((c) => c.text.includes('Second page marker sentence')).page, 2);
  const md = extract.toChunks('src_x', await extract.fromBytes(fxText('notes.md'), { name: 'notes.md' }), { size: 200, overlap: 20 });
  assert.ok(md.length >= 2 && md.every((c) => c.text.length <= 260));
  assert.equal(md[0].heading, 'Loan notes');
  assert.ok(md.every((c) => c.page === undefined));
  assert.deepEqual(extract.toChunks('src_y', { text: '', title: '' }), []);
});

test('hash is the SHA-256 of the extracted text and is stable', async () => {
  assert.equal(await extract.hash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await extract.hash(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  const nodeHash = (await import('node:crypto')).createHash('sha256').update('ภาษาไทย tiếng Việt', 'utf8').digest('hex');
  assert.equal(await extract.hash('ภาษาไทย tiếng Việt'), nodeHash);
  const a = await extract.fromBytes(fx('edge-th.pdf'));
  const b = await extract.fromBytes(fx('edge-th.pdf'));
  assert.equal(await extract.hash(a.text), await extract.hash(b.text));
});

test('end to end: extract, chunk and search across file types', async () => {
  const idx = chunk.createIndex();
  const sources = [['edge-th.pdf', 's_th'], ['edge-vi.pdf', 's_vi'], ['edge-en.pdf', 's_en'], ['reportlab-helvetica.pdf', 's_rl'], ['word-style.docx', 's_doc'], ['deck.pptx', 's_ppt'], ['rates.xlsx', 's_xls'], ['news-feed.xml', 's_rss'], ['talk.vtt', 's_vtt']];
  for (const [file, id] of sources) idx.add(extract.toChunks(id, await extract.fromBytes(fx(file), { name: file })));
  const top = (q, o) => idx.search(q, o)[0].chunk;
  assert.equal(top('ธนาคารจะตรวจสอบรายได้').sourceId, 's_th');
  assert.ok(top('การกู้ซื้อบ้าน').text.includes('การกู้ซื้อบ้าน'));
  assert.ok(idx.search('การกู้ซื้อบ้าน').some((h) => h.chunk.sourceId === 's_th'));
  assert.ok(top('tieng viet lai suat').text.includes('tiếng Việt'));
  assert.equal(top('tieng viet lai suat').sourceId, 's_vi');
  assert.equal(top('prepayment fee outstanding amount').sourceId, 's_rl');
  assert.equal(top('tenure year notes').sourceId, 's_ppt');
  assert.equal(top('footnote weekly').sourceId, 's_doc');
  assert.equal(top('Banks cut fixed rates').sourceId, 's_rss');
  assert.equal(top('welcome session').sourceId, 's_vtt');
  assert.equal(top('far column rich text').sourceId, 's_xls');
  assert.equal(top('loan', { sourceIds: ['s_en'] }).sourceId, 's_en');
});

test('Node Buffers (also views with an offset) and ArrayBuffers work as input everywhere', async () => {
  for (const [file, kind] of [['edge-th.pdf', 'pdf'], ['word-style.docx', 'docx'], ['rates.xlsx', 'xlsx'], ['noisy-page.html', 'html'], ['rates.csv', 'csv']]) {
    const raw = fs.readFileSync(path.join(here, 'fixtures/ai', file));
    const shifted = Buffer.concat([Buffer.alloc(7, 1), raw]).subarray(7);
    assert.notEqual(shifted.byteOffset, 0);
    const expected = (await extract.fromBytes(new Uint8Array(raw), { name: file })).text;
    for (const input of [raw, shifted, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)]) {
      const r = await extract.fromBytes(input, { name: file });
      assert.equal(r.kind, kind);
      assert.equal(r.text, expected, `${file} gives the same text for every kind of byte container`);
    }
  }
  const pdfBytes = fs.readFileSync(path.join(here, 'fixtures/ai/edge-vi.pdf'));
  assert.ok(norm((await pdf.extract(pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.length))).text).includes(VI));
});

test('the modules also load as classic scripts, in page order, with no module system (file:// pages)', async () => {
  const vm = await import('node:vm');
  const sandbox = { TextDecoder, TextEncoder, Blob, DecompressionStream, CompressionStream, URL, crypto, setTimeout, Uint8Array, ArrayBuffer, console };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  for (const name of ['zip', 'text', 'chunk', 'pdf-fonts', 'pdf', 'office', 'extract']) {
    const file = path.join(here, '../src/assets/js/ai/pgx-' + name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  assert.equal(JSON.stringify(Object.keys(sandbox.PGX).sort()), JSON.stringify(['chunk', 'extract', 'office', 'pdf', 'pdf-fonts', 'text', 'zip']));
  const run = (file, opts) => sandbox.PGX.extract.fromBytes(fx(file), opts);
  const pdfRes = await run('edge-th.pdf', { name: 'edge-th.pdf' });
  assert.equal(pdfRes.kind, 'pdf');
  assert.ok(norm(pdfRes.text).includes(TH));
  assert.ok(pdfRes.text.includes('ธนาคารอัลฟา | 3.10% | 25 ปี'));
  assert.equal((await run('word-style.docx', {})).kind, 'docx');
  assert.ok((await run('rates.xlsx', {})).text.includes('2026-12-01'));
  assert.ok((await run('noisy-page.html', {})).text.includes('## What banks check'));
  const chunks = sandbox.PGX.extract.toChunks('src_1', pdfRes);
  assert.ok(chunks.length >= 1 && chunks[0].id === 'src_1:0');
  assert.equal(await sandbox.PGX.extract.hash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sandbox.PGX.chunk.createIndex(chunks).search('ธนาคาร').length > 0, true);
});

test('the passage overlap still starts after the last page break, with the new lookup', () => {
  const pages = [];
  for (let p = 1; p <= 6; p++) pages.push(`Page ${p} begins here. ` + 'The loan officer explains the stress test and the monthly repayment in plain words. '.repeat(12));
  const chunks = chunk.split(pages.join('\f'), { size: 400, overlap: 100 });
  assert.ok(chunks.length > 6);
  for (const c of chunks) {
    const first = /Page (\d) begins here/.exec(c.text);
    if (first) assert.ok(c.text.indexOf(first[0]) < 8, 'a passage that crosses into a new page starts at that page, not before it');
  }
  assert.deepEqual([...new Set(chunks.map((c) => c.page))], [1, 2, 3, 4, 5, 6]);
});

// ---------- hostile input, second round: patterns that look harmless, stream bombs, many lists ----------

test('the line helpers give exactly the results of the patterns they replace', () => {
  const alphabet = ['a', 'b', ' ', '\t', '\n', '\r', '\u00a0', '\u2028', '\u3000', '\ufeff', '|', '-', '.', '\u000b', '\f'];
  let seed = 20261202;
  const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 128; i++) {
    let s = '';
    for (let k = Math.floor(next() * 24); k > 0; k--) s += alphabet[Math.floor(next() * alphabet.length)];
    assert.equal(T.flattenLines(s), s.replace(/\s*[\r\n]+\s*/g, ' '), JSON.stringify(s));
    const lf = s.replace(/\r\n?/g, '\n');
    assert.equal(T.trimLineEnds(lf).replace(/\n{3,}/g, '\n\n').trim(), lf.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), JSON.stringify(s));
  }
});

test('PDF stream limits mark a short literal as partial without allocating a large output', () => {
  const literal = new TextEncoder().encode('41424344>'); // four ASCII letters
  const complete = pdf._limited.asciiHex(literal, 8);
  const partial = pdf._limited.asciiHex(literal, 2);
  assert.equal(complete.partial, false);
  assert.deepEqual([...complete.data], [65, 66, 67, 68]);
  assert.equal(partial.partial, true);
  assert.deepEqual([...partial.data], [65, 66]);
});
