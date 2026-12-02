// Hand-written PDFs for the extractor tests: every producer quirk below is deliberate.
//   hand-winansi.pdf      uncompressed streams, standard Helvetica/Times/Courier, text operators, form XObject, inline image
//   hand-flate-type0.pdf  Flate streams, indirect /Length, Type0 Identity-H font with ToUnicode, nested page tree
//   hand-objstm.pdf       object stream + cross-reference stream with a PNG predictor, ASCIIHex+Flate filter chain
//   hand-type1-builtin.pdf embedded Type1 font that uses its own built-in encoding (no /Encoding, no ToUnicode)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

class Pdf {
  constructor() {
    this.chunks = [];
    this.size = 0;
    this.offsets = new Map();
    this.add('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');
  }
  add(x) {
    const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1');
    this.chunks.push(b);
    this.size += b.length;
  }
  obj(n, body) {
    this.offsets.set(n, this.size);
    this.add(`${n} 0 obj\n`);
    this.add(body);
    this.add('\nendobj\n');
  }
  stream(n, dict, data, lengthRef) {
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1');
    this.offsets.set(n, this.size);
    this.add(`${n} 0 obj\n<< ${dict} /Length ${lengthRef ? lengthRef + ' 0 R' : d.length} >>\nstream\n`);
    this.add(d);
    this.add('\nendstream\nendobj\n');
  }
  finish(root, info) {
    const max = Math.max(...this.offsets.keys());
    const at = this.size;
    let x = `xref\n0 ${max + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= max; i++) x += this.offsets.has(i) ? String(this.offsets.get(i)).padStart(10, '0') + ' 00000 n \n' : '0000000000 65535 f \n';
    this.add(`${x}trailer\n<< /Size ${max + 1} /Root ${root} 0 R${info ? ` /Info ${info} 0 R` : ''} >>\nstartxref\n${at}\n%%EOF\n`);
    return Buffer.concat(this.chunks);
  }
}

const WIN = { '\u20ac': 0x80, '\u2013': 0x96, '\u2014': 0x97, '\u201c': 0x93, '\u201d': 0x94, '\u2018': 0x91, '\u2019': 0x92, '\u2022': 0x95 };
// a PDF literal string in WinAnsi
function lit(s) {
  let out = '';
  for (const ch of s) {
    const code = WIN[ch] ?? ch.charCodeAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') out += '\\' + ch;
    else if (code >= 128 || code < 32) out += '\\' + code.toString(8).padStart(3, '0');
    else out += ch;
  }
  return `(${out})`;
}

function winansi() {
  const pdf = new Pdf();
  const head = [
    '% a comment that must be ignored (Tj)',
    'BT /F1 18 Tf 72 720 Td ' + lit('Plain WinAnsi sample') + ' Tj',
    '/F1 11 Tf 0 -28 Td ' + lit('Caf\u00e9 \u2013 na\u00efve r\u00e9sum\u00e9: \u201cfixed\u201d rate costs \u20ac 120 per month.') + ' Tj',
    '0 -14 Td (Nested \\(parentheses\\) and (balanced (inner) pairs) and a backslash \\\\ stay intact.) Tj',
    '0 -14 Td (Line continued \\\n across a source line break.) Tj',
    '0 -14 Td <48656C6C6F20686578 20737472696E67> Tj ET',
    "BT /F1 11 Tf 72 600 Td 14 TL (First line via TL) Tj T* (Second line via T-star) Tj (Third line via apostrophe) '",
    '2 1 (Fourth line sets word and character spacing) " 0 Tc 0 Tw ET',
    'BT/F1 11 Tf 72 520 Td[(Rates)-280(are)-280(fixed)-280(for)-280(five)-280(years)]TJ ET',
    'BT /F1 11 Tf 72 480 Td (Bank) Tj ET BT /F1 11 Tf 220 480 Td (Rate) Tj ET BT /F1 11 Tf 320 480 Td (Tenure) Tj ET',
    'BT /F1 11 Tf 72 466 Td (Alpha Bank) Tj ET BT /F1 11 Tf 220 466 Td (3.10%) Tj ET BT /F1 11 Tf 320 466 Td (25 years) Tj ET',
    'BT /F1 11 Tf 72 440 Td (E = mc) Tj 5 Ts (2) Tj 0 Ts ( is famous) Tj ET',
    'BT /F1 11 Tf 80 Tz 72 424 Td (Condensed text keeps its words) Tj 100 Tz ET',
    'BT /F1 11 Tf 72 408 Td (Fulfill all billing) Tj ET BT /F1 11 Tf 72.3 408 Td (Fulfill all billing) Tj ET',
    'BT /F2 12 Tf 72 380 Td (\\001nancial \\002ow o\\003ce \\004 99 \\005 \\006 item) Tj ET',
    'BT /F3 11 Tf 72 360 Td (\\140single\\047 and "double" quotes) Tj ET',
    'q 1 0 0 1 0 -100 cm /Fm1 Do Q',
    'q 0 1 -1 0 40 300 cm BT /F1 10 Tf 0 0 Td (Rotated margin note) Tj ET Q',
    '/Artifact <</Type /Pagination>> BDC BT /F1 9 Tf 72 40 Td (Page footer 1) Tj ET EMC'
  ].join('\n');
  // the bytes of this inline image contain " EI " (not the end of the image) followed by binary data
  const inline = Buffer.concat([Buffer.from('\nq 50 0 0 50 400 100 cm BI /W 3 /H 3 /CS /G /BPC 8 ID '), Buffer.from([0x00, 0x20, 0x45, 0x49, 0x20, 0xff, 0xfe, 0xfd, 0xfc]), Buffer.from('\nEI Q\nBT /F1 11 Tf 72 330 Td\n')]);
  pdf.obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pdf.obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  pdf.obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R /F2 7 0 R /F3 8 0 R >> /XObject << /Fm1 9 0 R >> >> >>');
  pdf.stream(4, '', Buffer.concat([Buffer.from(head, 'latin1'), inline]));
  pdf.stream(5, '', '(Across two content streams) Tj ET\n');
  pdf.obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  pdf.obj(7, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [1 /fi /fl /ffi 4 /Euro /uni0E01 /bullet] >> >>');
  pdf.obj(8, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  pdf.stream(9, '/Type /XObject /Subtype /Form /BBox [0 0 612 792] /Matrix [1 0 0 1 0 0] /Resources << /Font << /F1 6 0 R >> >>', 'BT /F1 11 Tf 72 360 Td (Text inside a form XObject) Tj ET\n');
  pdf.obj(10, '<< /Title (Hand-written WinAnsi PDF) /Producer (build-handpdf.mjs) >>');
  return pdf.finish(1, 10);
}

// ---- Type0 / Identity-H with a ToUnicode map: glyph ids are positions in this alphabet ----
const ALPHABET = ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.,:;%0123456789';
const GID_FI = 100;
const GID_FFI = 101;
const GID_KO = 200; // U+0E01
const GID_KAA = 201; // two characters: U+0E01 U+0E32
const hex4 = (n) => n.toString(16).padStart(4, '0');
// glyph string from text (mapped through ALPHABET) and raw glyph ids
const g = (...parts) => '<' + parts.map((p) => (typeof p === 'number' ? hex4(p) : [...p].map((ch) => hex4(ALPHABET.indexOf(ch) + 1)).join(''))).join('') + '>';
const words = (text) => '[' + text.split(' ').map((w) => g(w)).join(' -300 ') + '] TJ';

function flateType0() {
  const pdf = new Pdf();
  const cmap = [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CMapName /Adobe-Identity-UCS def /CMapType 2 def',
    '1 begincodespacerange <0000> <FFFF> endcodespacerange',
    '1 beginbfchar <0001> <0020> endbfchar',
    '5 beginbfrange',
    '<0002> <001B> <0061>',
    '<001C> <0035> <0041>',
    '<0036> <0038> [<002E> <002C> <003A>]',
    '<003B> <0044> <0030>',
    '<00C8> <00C8> [<0E01>]',
    'endbfrange',
    '5 beginbfchar',
    '<0039> <003B>',
    '<003A> <0025>',
    '<0064> <00660069>',
    '<0065> <006600660069>',
    '<00C9> <0E010E32>',
    'endbfchar',
    'endcmap CMapName currentdict /CMap defineresource pop end end'
  ].join('\n');
  const page1 = [
    '0.2 0.2 0.2 rg',
    'BT /F1 18 Tf 72 720 Td ' + words('Interest rate note') + ' ET',
    'BT /F1 11 Tf 72 690 Td ' + words('Rates depend on tenure and amount.') + ' ET',
    'BT /F1 11 Tf 72 670 Td [' + g(GID_FI, 'nancial') + ' -300 ' + g('o', GID_FFI, 'ce') + '] TJ ET',
    'BT /F1 11 Tf 72 650 Td [' + g(GID_KO) + g(GID_KAA) + '] TJ ET',
    'BT /F1 11 Tf 1 0 0 1 72 620 Tm ' + g('Bank') + ' Tj ET BT /F1 11 Tf 1 0 0 1 200 620 Tm ' + g('Rate') + ' Tj ET',
    'BT /F1 11 Tf 1 0 0 1 72 606 Tm ' + g('Alpha') + ' Tj ET BT /F1 11 Tf 1 0 0 1 200 606 Tm ' + g('3.10%') + ' Tj ET'
  ].join('\n');
  const page2 = 'BT /F1 11 Tf 72 700 Td ' + words('Page two text') + ' ET\nBT /F1 11 Tf 3 Tr 72 680 Td ' + words('invisible layer words') + ' ET\n';
  const widths = '[1 [278] 2 27 560 28 53 700 54 63 556 100 [600] 101 [900] 200 [550] 201 [800]]';
  pdf.obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pdf.obj(2, '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>');
  pdf.obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>');
  pdf.obj(4, '<< /Type /Pages /Parent 2 0 R /Kids [10 0 R] /Count 1 /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> >>');
  const c1 = zlib.deflateSync(Buffer.from(page1, 'latin1'));
  pdf.stream(5, '/Filter /FlateDecode', c1, 6);
  pdf.obj(6, String(c1.length));
  pdf.obj(7, '<< /Type /Font /Subtype /Type0 /BaseFont /ABCDEF+TestSans /Encoding /Identity-H /DescendantFonts [8 0 R] /ToUnicode 9 0 R >>');
  pdf.obj(8, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ABCDEF+TestSans /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 600 /W ${widths} /CIDToGIDMap /Identity >>`);
  pdf.stream(9, '/Filter /FlateDecode', zlib.deflateSync(Buffer.from(cmap, 'latin1')));
  pdf.obj(10, '<< /Type /Page /Parent 4 0 R /Contents 11 0 R >>');
  pdf.stream(11, '/Filter /FlateDecode', zlib.deflateSync(Buffer.from(page2, 'latin1')));
  return pdf.finish(1);
}

// ---- object stream + cross-reference stream ----
function utf16Hex(s) {
  return 'FEFF' + [...s].map((ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('');
}

function objStm() {
  const content = 'BT /F1 14 Tf 72 700 Td (Compressed object streams: the page tree lives inside an ObjStm.) Tj 0 -20 Td (Second line of the same stream.) Tj ET\n';
  const members = [
    [1, '<< /Type /Catalog /Pages 2 0 R >>'],
    [2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 4 0 R >> >> >>'],
    [4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'],
    [5, `<< /Title <${utf16Hex('Compressed \u0e01')}> /Producer (build-handpdf.mjs) >>`]
  ];
  let head = '';
  let body = '';
  for (const [n, s] of members) {
    head += `${n} ${body.length} `;
    body += s + '\n';
  }
  const pdf = new Pdf();
  pdf.stream(6, '/Filter [/ASCIIHexDecode /FlateDecode]', zlib.deflateSync(Buffer.from(content, 'latin1')).toString('hex').toUpperCase() + '>');
  pdf.stream(7, `/Type /ObjStm /N ${members.length} /First ${head.length} /Filter /FlateDecode`, zlib.deflateSync(Buffer.from(head + body, 'latin1')));
  const xrefAt = pdf.size;
  const off3 = (o) => [(o >> 16) & 255, (o >> 8) & 255, o & 255];
  // rows: type, field 2 (3 bytes), field 3 (1 byte) for objects 0..8
  const rows = [[0, 0, 0, 0, 255]];
  for (let i = 0; i < members.length; i++) rows.push([2, 0, 0, 7, i]);
  rows.push([1, ...off3(pdf.offsets.get(6)), 0]);
  rows.push([1, ...off3(pdf.offsets.get(7)), 0]);
  rows.push([1, ...off3(xrefAt), 0]);
  let prev = [0, 0, 0, 0, 0];
  const raw = [];
  for (const r of rows) {
    raw.push(2, ...r.map((v, i) => (v - prev[i] + 256) & 255)); // PNG "Up" filter
    prev = r;
  }
  pdf.stream(8, '/Type /XRef /Size 9 /W [1 3 1] /Root 1 0 R /Info 5 0 R /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 5 >>', zlib.deflateSync(Buffer.from(raw)));
  pdf.add(`startxref\n${xrefAt}\n%%EOF\n`);
  return Buffer.concat(pdf.chunks);
}

// ---- embedded Type1 font that relies on its own built-in encoding (no /Encoding, no ToUnicode) ----
function type1Builtin() {
  const pdf = new Pdf();
  const header = [
    '%!PS-AdobeFont-1.0: TestRoman 001.000', '/FontName /ABCDEF+TestRoman def', '/Encoding 256 array', '0 1 255 {1 index exch /.notdef put} for',
    'dup 1 /fi put', 'dup 2 /minus put', 'dup 3 /copyright put', 'dup 4 /bullet put', 'dup 5 /uni0E01 put', 'readonly def', 'currentdict end', 'currentfile eexec', ''
  ].join('\n');
  const program = Buffer.concat([Buffer.from(header, 'latin1'), Buffer.from([0xd9, 0x8a, 0x44, 0x01, 0xff, 0x00, 0x10, 0x80])]);
  pdf.obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pdf.obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  pdf.obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>');
  pdf.stream(4, '', 'BT /F1 12 Tf 72 700 Td (\\001nancial \\002 5 \\003 2026 \\004 item \\005 and "plain" letters) Tj ET\n');
  pdf.obj(5, `<< /Type /Font /Subtype /Type1 /BaseFont /ABCDEF+TestRoman /FirstChar 1 /LastChar 126 /Widths [${new Array(126).fill(500).join(' ')}] /FontDescriptor 6 0 R >>`);
  pdf.obj(6, '<< /Type /FontDescriptor /FontName /ABCDEF+TestRoman /Flags 4 /FontBBox [0 0 1000 1000] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile 7 0 R >>');
  pdf.stream(7, `/Filter /FlateDecode /Length1 ${header.length} /Length2 8 /Length3 0`, zlib.deflateSync(program));
  return pdf.finish(1);
}

export function buildHandPdfs(dir) {
  fs.writeFileSync(path.join(dir, 'hand-winansi.pdf'), winansi());
  fs.writeFileSync(path.join(dir, 'hand-flate-type0.pdf'), flateType0());
  fs.writeFileSync(path.join(dir, 'hand-objstm.pdf'), objStm());
  fs.writeFileSync(path.join(dir, 'hand-type1-builtin.pdf'), type1Builtin());
}
