/* PGX.text: turns raw bytes and markup into clean plain text. Runs in browsers and Node 22+ without a DOM.
     decodeEntities(s)                 decodeBytes(bytes, contentType) -> String
     detectKind(name, mime, bytes)     htmlToText(html, { baseUrl }) -> { title, text, description, lang, links }
     csvToText  jsonToText  xmlToText  subtitlesToText(text, kind)  markdownToText
     trimLineEnds(s)  flattenLines(s)   (linear-time line clean-ups other modules reuse)
   Linear time on untrusted input is the goal: hand-written scanners instead of patterns that rescan a long run of
   spaces (tests/ai-extract.test.mjs measures how the main functions scale on hostile text). */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.text = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  // ---- entities ----
  var NAMED = Object.create(null);
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ').forEach(function (n, i) { NAMED[n] = String.fromCharCode(160 + i); });
  ('amp:26 lt:3C gt:3E quot:22 apos:27 OElig:152 oelig:153 Scaron:160 scaron:161 Yuml:178 fnof:192 circ:2C6 tilde:2DC ensp:2002 emsp:2003 thinsp:2009 zwnj:200C zwj:200D lrm:200E rlm:200F ndash:2013 mdash:2014 lsquo:2018 rsquo:2019 sbquo:201A ldquo:201C rdquo:201D bdquo:201E dagger:2020 Dagger:2021 bull:2022 hellip:2026 permil:2030 prime:2032 Prime:2033 lsaquo:2039 rsaquo:203A oline:203E frasl:2044 euro:20AC trade:2122 larr:2190 uarr:2191 rarr:2192 darr:2193 harr:2194 lArr:21D0 rArr:21D2 hArr:21D4 forall:2200 part:2202 exist:2203 empty:2205 nabla:2207 isin:2208 notin:2209 ni:220B prod:220F sum:2211 minus:2212 lowast:2217 radic:221A prop:221D infin:221E ang:2220 and:2227 or:2228 cap:2229 cup:222A int:222B there4:2234 sim:223C cong:2245 asymp:2248 ne:2260 equiv:2261 le:2264 ge:2265 sub:2282 sup:2283 nsub:2284 sube:2286 supe:2287 oplus:2295 otimes:2297 perp:22A5 sdot:22C5 lceil:2308 rceil:2309 lfloor:230A rfloor:230B lang:2329 rang:232A loz:25CA spades:2660 clubs:2663 hearts:2665 diams:2666 ' +
    'Alpha:391 Beta:392 Gamma:393 Delta:394 Epsilon:395 Zeta:396 Eta:397 Theta:398 Iota:399 Kappa:39A Lambda:39B Mu:39C Nu:39D Xi:39E Omicron:39F Pi:3A0 Rho:3A1 Sigma:3A3 Tau:3A4 Upsilon:3A5 Phi:3A6 Chi:3A7 Psi:3A8 Omega:3A9 alpha:3B1 beta:3B2 gamma:3B3 delta:3B4 epsilon:3B5 zeta:3B6 eta:3B7 theta:3B8 iota:3B9 kappa:3BA lambda:3BB mu:3BC nu:3BD xi:3BE omicron:3BF pi:3C0 rho:3C1 sigmaf:3C2 sigma:3C3 tau:3C4 upsilon:3C5 phi:3C6 chi:3C7 psi:3C8 omega:3C9').split(' ').forEach(function (kv) {
    var p = kv.split(':');
    NAMED[p[0]] = String.fromCharCode(parseInt(p[1], 16));
  });
  var NO_SEMI = { amp: 1, lt: 1, gt: 1, quot: 1, nbsp: 1, copy: 1, reg: 1 };
  var C1 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

  function fromCode(cp) {
    if (!(cp > 0) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '\ufffd';
    if (cp >= 0x80 && cp <= 0x9f) return C1.charAt(cp - 0x80);
    return String.fromCodePoint(cp);
  }

  function decodeEntities(s, inAttribute) {
    if (!s || s.indexOf('&') < 0) return s || '';
    return String(s).replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));?/g, function (m, dec, hex, name) {
      if (dec) return fromCode(parseInt(dec, 10));
      if (hex) return fromCode(parseInt(hex, 16));
      var v = NAMED[name];
      if (v === undefined) return m;
      if (m.charAt(m.length - 1) !== ';' && (inAttribute || !NO_SEMI[name])) return m;
      return v;
    });
  }

  // ---- linear-time line helpers ----
  // Patterns such as /[ \t]+\n/ or /\s*[\r\n]+\s*/ look harmless but take quadratic time on one long run of spaces,
  // because the engine retries them from every position in the run. These scanners touch each character once.
  function isSpaceCode(c) {
    // the characters JavaScript's \s matches
    return c === 32 || (c >= 9 && c <= 13) || c === 160 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff;
  }

  // Removes the spaces and tabs at the end of every line (and of the text).
  function trimLineEnds(s) {
    var lines = String(s).split('\n');
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var e = l.length;
      while (e > 0 && (l.charCodeAt(e - 1) === 32 || l.charCodeAt(e - 1) === 9)) e--;
      if (e !== l.length) lines[i] = l.slice(0, e);
    }
    return lines.join('\n');
  }

  // Same as s.replace(/\s*[\r\n]+\s*/g, ' '): a run of white space that holds a line break becomes one space.
  function flattenLines(s) {
    s = String(s);
    if (s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
    var parts = [];
    var n = s.length;
    var i = 0;
    var last = 0;
    while (i < n) {
      if (!isSpaceCode(s.charCodeAt(i))) { i++; continue; }
      var j = i;
      var br = false;
      while (j < n && isSpaceCode(s.charCodeAt(j))) {
        var c = s.charCodeAt(j);
        if (c === 10 || c === 13) br = true;
        j++;
      }
      if (br) { parts.push(s.slice(last, i), ' '); last = j; }
      i = j;
    }
    parts.push(s.slice(last));
    return parts.join('');
  }

  // ---- text clean-up shared by every extractor ----
  function cleanText(s) {
    return trimLineEnds(String(s)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u200b\u2060\ufeff\ufffe\uffff]/g, '')
      .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
      .normalize('NFC'))
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    throw new TypeError('PGX.text needs a Uint8Array or ArrayBuffer');
  }

  // ---- bytes to string ----
  function win1252(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i += 8192) {
      var end = Math.min(bytes.length, i + 8192);
      var codes = new Array(end - i);
      for (var j = i; j < end; j++) {
        var b = bytes[j];
        codes[j - i] = b >= 0x80 && b <= 0x9f ? C1.charCodeAt(b - 0x80) : b;
      }
      parts.push(String.fromCharCode.apply(null, codes));
    }
    return parts.join('');
  }

  var LABELS = { utf8: 'utf-8', 'unicode-1-1-utf-8': 'utf-8', 'us-ascii': 'win1252', ascii: 'win1252', latin1: 'win1252', 'iso-8859-1': 'win1252', 'iso8859-1': 'win1252', 'windows-1252': 'win1252', cp1252: 'win1252', 'x-cp1252': 'win1252', 'l1': 'win1252', 'tis-620': 'windows-874', 'iso-8859-11': 'windows-874', 'windows-874': 'windows-874', cp874: 'windows-874', 'x-windows-874': 'windows-874', 'dos-874': 'windows-874', utf16: 'utf-16le', 'utf-16': 'utf-16le', ucs2: 'utf-16le', 'ucs-2': 'utf-16le', 'x-sjis': 'shift_jis', 'x-gbk': 'gbk', 'x-euc-kr': 'euc-kr' };

  function decodeWith(label, bytes) {
    label = String(label || '').trim().toLowerCase().replace(/^["']|["']$/g, '');
    var l = LABELS[label] || label;
    if (l === 'win1252') return win1252(bytes);
    try { return new TextDecoder(l).decode(bytes); } catch (e) { return null; }
  }

  function charsetFromType(ct) {
    if (!ct) return '';
    var m = /charset\s*=\s*["']?([A-Za-z0-9._:-]+)/i.exec(String(ct));
    return m ? m[1] : '';
  }

  // charset named inside the document: <meta charset>, <meta http-equiv>, or an XML declaration
  function sniffCharset(bytes) {
    var n = Math.min(bytes.length, 4096);
    var s = '';
    for (var i = 0; i < n; i++) s += String.fromCharCode(bytes[i]);
    s = s.toLowerCase();
    var at = s.indexOf('charset');
    var guard = 0;
    while (at >= 0 && guard++ < 8) {
      var p = at + 7;
      while (p < s.length && (s.charAt(p) === ' ' || s.charAt(p) === '=' || s.charAt(p) === '"' || s.charAt(p) === "'")) p++;
      var q = p;
      while (q < s.length && /[a-z0-9._:-]/.test(s.charAt(q))) q++;
      if (q > p) return s.slice(p, q);
      at = s.indexOf('charset', at + 7);
    }
    if (s.slice(0, 5) === '<?xml') {
      var e = s.indexOf('encoding', 5);
      var close = s.indexOf('?>');
      if (e > 0 && (close < 0 || e < close)) {
        var m = /encoding\s*=\s*["']([A-Za-z0-9._:-]+)/.exec(s.slice(e, e + 60));
        if (m) return m[1];
      }
    }
    return '';
  }

  function looksThai(bytes) {
    var n = Math.min(bytes.length, 20000);
    var high = 0;
    var cons = 0;
    var thai = 0;
    for (var i = 0; i < n; i++) {
      var b = bytes[i];
      if (b < 0x80) continue;
      high++;
      if (b >= 0xa1 && b <= 0xce) cons++;
      if (b >= 0xa1 && b <= 0xfb) thai++;
    }
    return high >= 8 && cons / high >= 0.35 && thai / high >= 0.95;
  }

  function strictUtf8(bytes) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return null; }
  }

  function decodeBytes(input, contentType) {
    if (typeof input === 'string') return input;
    var b = toBytes(input);
    var n = b.length;
    var out;
    if (n >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(b.subarray(3));
    if (n >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
    if (n >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
    if (n >= 4 && b[0] !== 0 && b[1] === 0 && b[2] !== 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
    if (n >= 4 && b[0] === 0 && b[1] !== 0 && b[2] === 0 && b[3] !== 0) return new TextDecoder('utf-16be').decode(b);
    var declared = charsetFromType(contentType) || sniffCharset(b);
    var label = declared ? (LABELS[declared.toLowerCase()] || declared.toLowerCase()) : '';
    if (label && label !== 'utf-8') {
      // pages often claim Latin-1 but really contain UTF-8
      if (label === 'win1252') {
        var u = strictUtf8(b);
        if (u !== null && /[^\u0000-\u007f]/.test(u.slice(0, 20000))) return u;
      }
      out = decodeWith(label, b);
      if (out !== null) return out;
    }
    out = strictUtf8(b);
    if (out !== null) return out;
    if (looksThai(b)) {
      out = decodeWith('windows-874', b);
      if (out !== null) return out;
    }
    return win1252(b);
  }

  // ---- what kind of file is this? ----
  var EXT = { html: 'html', htm: 'html', xhtml: 'html', shtml: 'html', md: 'md', markdown: 'md', mdx: 'md', csv: 'csv', tsv: 'csv', json: 'json', jsonl: 'json', ndjson: 'json', geojson: 'json', xml: 'xml', rss: 'xml', atom: 'xml', xsd: 'xml', vtt: 'vtt', srt: 'srt', txt: 'txt', text: 'txt', log: 'txt', pdf: 'pdf', docx: 'docx', docm: 'docx', dotx: 'docx', pptx: 'pptx', pptm: 'pptx', potx: 'pptx', ppsx: 'pptx', xlsx: 'xlsx', xlsm: 'xlsx', xltx: 'xlsx', zip: 'zip', png: 'image', jpg: 'image', jpeg: 'image', jfif: 'image', gif: 'image', webp: 'image', bmp: 'image', tif: 'image', tiff: 'image', heic: 'image', avif: 'image', svg: 'image', ico: 'image' };
  var MIME = { 'text/html': 'html', 'application/xhtml+xml': 'html', 'text/markdown': 'md', 'text/x-markdown': 'md', 'text/csv': 'csv', 'application/csv': 'csv', 'text/tab-separated-values': 'csv', 'application/json': 'json', 'application/ld+json': 'json', 'application/x-ndjson': 'json', 'application/xml': 'xml', 'text/xml': 'xml', 'application/rss+xml': 'xml', 'application/atom+xml': 'xml', 'text/vtt': 'vtt', 'application/x-subrip': 'srt', 'text/srt': 'srt', 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'image/svg+xml': 'image' };
  var GENERIC = { '': 1, 'application/octet-stream': 1, 'binary/octet-stream': 1, 'application/x-download': 1, 'application/download': 1, 'text/plain': 1 };

  function ascii(bytes, from, len) {
    var s = '';
    for (var i = from; i < Math.min(bytes.length, from + len); i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function zipEntryNames(b) {
    var min = Math.max(0, b.length - 22 - 65535);
    var eocd = -1;
    for (var i = b.length - 22; i >= min; i--) {
      if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    var count = b[eocd + 10] | (b[eocd + 11] << 8);
    var p = (b[eocd + 16] | (b[eocd + 17] << 8) | (b[eocd + 18] << 16) | (b[eocd + 19] << 24)) >>> 0;
    var names = [];
    for (var k = 0; k < count && k < 5000; k++) {
      if (p + 46 > b.length || b[p] !== 0x50 || b[p + 1] !== 0x4b || b[p + 2] !== 1 || b[p + 3] !== 2) break;
      var nlen = b[p + 28] | (b[p + 29] << 8);
      var elen = b[p + 30] | (b[p + 31] << 8);
      var clen = b[p + 32] | (b[p + 33] << 8);
      names.push(ascii(b, p + 46, nlen));
      p += 46 + nlen + elen + clen;
    }
    return names;
  }

  function zipKind(b, ext, mimeKind) {
    var names = zipEntryNames(b);
    if (names) {
      var has = function (n) { return names.indexOf(n) >= 0; };
      if (has('word/document.xml')) return 'docx';
      if (has('ppt/presentation.xml')) return 'pptx';
      if (has('xl/workbook.xml')) return 'xlsx';
      return 'zip';
    }
    // the directory could not be read: believe the name or the type
    var k = EXT[ext];
    if (k === 'docx' || k === 'pptx' || k === 'xlsx') return k;
    if (mimeKind === 'docx' || mimeKind === 'pptx' || mimeKind === 'xlsx') return mimeKind;
    return 'zip';
  }

  function magicKind(b) {
    var n = b.length;
    if (n >= 5 && ascii(b, 0, 1024).indexOf('%PDF-') >= 0) return 'pdf';
    if (n >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) && (b[3] === 4 || b[3] === 6)) return 'zip';
    if (n >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image';
    if (n >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image';
    if (n >= 6 && ascii(b, 0, 4) === 'GIF8') return 'image';
    if (n >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image';
    if (n >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a))) return 'image';
    if (n >= 12 && ascii(b, 4, 4) === 'ftyp' && /^(heic|heix|hevc|mif1|avif|msf1)/.test(ascii(b, 8, 4))) return 'image';
    if (n >= 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'binary';
    if (n >= 2 && b[0] === 0x1f && b[1] === 0x8b) return 'binary';
    return '';
  }

  function sniffText(b) {
    var s = decodeBytes(b.subarray(0, 3000), '').replace(/^\s+/, '');
    var low = s.slice(0, 1024).toLowerCase();
    if (low.indexOf('<!doctype html') === 0 || low.indexOf('<html') === 0 || /<(head|body)[\s>]/.test(low.slice(0, 600))) return 'html';
    if (low.indexOf('<?xml') === 0 || /^<(rss|feed|urlset|sitemapindex)[\s>]/.test(low)) return 'xml';
    if (s.slice(0, 6) === 'WEBVTT') return 'vtt';
    if (/^\d+\s*\r?\n\d\d:\d\d:\d\d[,.]\d\d\d\s*-->/.test(s)) return 'srt';
    if (/^[{[]\s*["{[\]0-9tfn}-]/.test(s)) return 'json';
    return '';
  }

  function looksBinary(b) {
    if (b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))) return false;
    if (b.length >= 4 && ((b[0] !== 0 && b[1] === 0 && b[2] !== 0 && b[3] === 0) || (b[0] === 0 && b[1] !== 0 && b[2] === 0 && b[3] !== 0))) return false;
    var n = Math.min(b.length, 4096);
    var odd = 0;
    for (var i = 0; i < n; i++) {
      var c = b[i];
      if (c === 0) return true;
      if (c < 9 || (c > 13 && c < 32 && c !== 27)) odd++;
    }
    return n > 0 && odd / n > 0.1;
  }

  function detectKind(name, mime, bytes) {
    var b = bytes ? toBytes(bytes) : null;
    var ext = '';
    var nm = String(name || '').split(/[?#]/)[0];
    var dot = nm.lastIndexOf('.');
    if (dot >= 0 && dot > nm.lastIndexOf('/')) ext = nm.slice(dot + 1).toLowerCase();
    var mt = String(mime || '').split(';')[0].trim().toLowerCase();
    var mimeKind = MIME[mt] || (/^image\//.test(mt) ? 'image' : '');
    if (b && b.length) {
      var m = magicKind(b);
      if (m === 'zip') return zipKind(b, ext, mimeKind);
      if (m) return m;
    }
    var kind = '';
    if (mimeKind && !GENERIC[mt]) kind = mimeKind;
    else if (EXT[ext]) kind = EXT[ext];
    else if (mimeKind) kind = mimeKind;
    if (kind === 'pdf' || kind === 'docx' || kind === 'pptx' || kind === 'xlsx' || kind === 'zip') {
      // the name or type says binary, the bytes say otherwise
      if (b && b.length && !looksBinary(b)) kind = '';
      else return kind;
    }
    if (b && b.length) {
      if (kind === 'image' || kind === 'binary') return kind;
      var sn = sniffText(b);
      if (sn === 'html' && kind !== 'html') return 'html';
      if (!kind && sn) kind = sn;
      if (!kind) return looksBinary(b) ? 'binary' : 'txt';
      return kind;
    }
    return kind || (mt.indexOf('text/') === 0 ? 'txt' : 'binary');
  }

  // ---- markup parser: a forgiving tree builder (HTML rules by default, case-sensitive when xml) ----
  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1, keygen: 1 };
  var RAWTAG = { script: 1, style: 1, noscript: 1, iframe: 1, xmp: 1, noembed: 1, noframes: 1, textarea: 2, title: 2 };
  var CLOSES_P = { address: 1, article: 1, aside: 1, blockquote: 1, details: 1, div: 1, dl: 1, fieldset: 1, figcaption: 1, figure: 1, footer: 1, form: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, header: 1, hr: 1, main: 1, nav: 1, ol: 1, p: 1, pre: 1, section: 1, table: 1, ul: 1 };
  var P_BARRIER = { table: 1, td: 1, th: 1, li: 1, dd: 1, dt: 1, ul: 1, ol: 1, caption: 1, button: 1, template: 1, object: 1 };
  var END_BARRIER = { table: 1, td: 1, th: 1, caption: 1, template: 1, object: 1 };
  var TABLEISH = { table: 1, tbody: 1, thead: 1, tfoot: 1, tr: 1, td: 1, th: 1, caption: 1 };

  function isWs(c) { return c === 32 || c === 9 || c === 10 || c === 13 || c === 12; }
  function isNameChar(c) { return !(isWs(c) || c === 47 || c === 62 || c === 60 || c !== c); }

  function findClose(src, from, name) {
    var len = name.length;
    var p = from;
    for (var g = 0; g < 200000; g++) {
      var i = src.indexOf('</', p);
      if (i < 0) return -1;
      if (src.substr(i + 2, len).toLowerCase() === name) {
        var c = src.charCodeAt(i + 2 + len);
        if (c !== c || c === 62 || c === 47 || isWs(c)) return i;
      }
      p = i + 2;
    }
    return -1;
  }

  function parseMarkup(src, xml) {
    var root = { t: '#root', a: null, c: [], p: null, d: 0 };
    var cur = root;
    var n = src.length;
    var i = 0;
    var count = 0;

    function text(s, raw) {
      if (!s) return;
      cur.c.push(raw ? s : decodeEntities(s));
    }
    function findOpen(names, barriers) {
      for (var a = cur; a && a !== root; a = a.p) {
        if (names[a.t]) return a;
        if (barriers[a.t]) return null;
      }
      return null;
    }
    function implied(name) {
      var a;
      if (CLOSES_P[name]) { a = findOpen({ p: 1 }, P_BARRIER); if (a) cur = a.p; } else if (name === 'li') { a = findOpen({ li: 1 }, { ul: 1, ol: 1, menu: 1, table: 1 }); if (a) cur = a.p; } else if (name === 'dt' || name === 'dd') { a = findOpen({ dt: 1, dd: 1 }, { dl: 1 }); if (a) cur = a.p; } else if (name === 'tr') { a = findOpen({ tr: 1 }, { table: 1 }); if (a) cur = a.p; } else if (name === 'td' || name === 'th') { a = findOpen({ td: 1, th: 1 }, { tr: 1, table: 1 }); if (a) cur = a.p; } else if (name === 'thead' || name === 'tbody' || name === 'tfoot') { a = findOpen({ thead: 1, tbody: 1, tfoot: 1 }, { table: 1 }); if (a) cur = a.p; } else if (name === 'option') { a = findOpen({ option: 1 }, { select: 1 }); if (a) cur = a.p; }
    }
    function closeTag(name) {
      for (var a = cur; a && a !== root; a = a.p) {
        if (a.t === name) { cur = a.p; return; }
        if (END_BARRIER[a.t] && !TABLEISH[name]) return;
      }
    }

    while (i < n && count < 1500000) {
      var lt = src.indexOf('<', i);
      if (lt < 0) { text(src.slice(i)); break; }
      if (lt > i) text(src.slice(i, lt));
      var c1 = src.charCodeAt(lt + 1);
      if (c1 === 33) {
        if (src.startsWith('<!--', lt)) { var ce = src.indexOf('-->', lt + 4); i = ce < 0 ? n : ce + 3; continue; }
        if (src.startsWith('<![CDATA[', lt)) {
          // real text in XML; in HTML it is a bogus comment and ignored
          var de = src.indexOf(']]>', lt + 9);
          if (xml) text(src.slice(lt + 9, de < 0 ? n : de), true);
          i = de < 0 ? n : de + 3;
          continue;
        }
        var be = src.indexOf('>', lt + 2);
        i = be < 0 ? n : be + 1;
        continue;
      }
      if (c1 === 63) { var pe = src.indexOf('>', lt + 2); i = pe < 0 ? n : pe + 1; continue; }
      if (c1 === 47) {
        var k = lt + 2;
        while (k < n && isNameChar(src.charCodeAt(k))) k++;
        var ename = src.slice(lt + 2, k);
        var ge = src.indexOf('>', k);
        i = ge < 0 ? n : ge + 1;
        if (ename) closeTag(xml ? ename : ename.toLowerCase());
        continue;
      }
      if (!((c1 >= 65 && c1 <= 90) || (c1 >= 97 && c1 <= 122) || c1 === 95 || c1 === 58)) { text('<', true); i = lt + 1; continue; }
      var j = lt + 1;
      while (j < n && isNameChar(src.charCodeAt(j))) j++;
      var name = src.slice(lt + 1, j);
      if (!xml) name = name.toLowerCase();
      var attrs = null;
      var selfClose = false;
      var na = 0;
      var m = j;
      for (var guard = 0; guard < 400; guard++) {
        while (m < n && isWs(src.charCodeAt(m))) m++;
        if (m >= n) break;
        var ch = src.charCodeAt(m);
        if (ch === 62) { m++; break; }
        if (ch === 47) {
          if (src.charCodeAt(m + 1) === 62) { selfClose = true; m += 2; break; }
          m++;
          continue;
        }
        var as = m;
        while (m < n) {
          var cc = src.charCodeAt(m);
          if (isWs(cc) || cc === 61 || cc === 62 || (cc === 47 && src.charCodeAt(m + 1) === 62)) break;
          m++;
        }
        if (m === as) { m++; continue; }
        var an = src.slice(as, m);
        if (!xml) an = an.toLowerCase();
        while (m < n && isWs(src.charCodeAt(m))) m++;
        var av = '';
        if (src.charCodeAt(m) === 61) {
          m++;
          while (m < n && isWs(src.charCodeAt(m))) m++;
          var q = src.charCodeAt(m);
          if (q === 34 || q === 39) {
            var qe = src.indexOf(src.charAt(m), m + 1);
            if (qe < 0) { av = src.slice(m + 1); m = n; } else { av = src.slice(m + 1, qe); m = qe + 1; }
          } else {
            var vs = m;
            while (m < n && !isWs(src.charCodeAt(m)) && src.charCodeAt(m) !== 62) m++;
            av = src.slice(vs, m);
          }
        }
        if (na < 40) {
          if (!attrs) attrs = Object.create(null);
          if (!(an in attrs)) { attrs[an] = av.length > 4000 ? av.slice(0, 4000) : decodeEntities(av, true); na++; }
        }
      }
      i = m;
      if (!xml) implied(name);
      var node = { t: name, a: attrs, c: [], p: cur, d: cur.d + 1 };
      cur.c.push(node);
      count++;
      if (selfClose || (!xml && VOID[name])) continue;
      if (!xml && RAWTAG[name]) {
        var endAt = findClose(src, i, name);
        var body = src.slice(i, endAt < 0 ? n : endAt);
        if (RAWTAG[name] === 2) node.c.push(decodeEntities(body));
        if (endAt < 0) i = n;
        else {
          var gt = src.indexOf('>', endAt);
          i = gt < 0 ? n : gt + 1;
        }
        continue;
      }
      if (node.d < 220) cur = node;
    }
    return root;
  }

  function plain(node, cap) {
    var out = '';
    (function go(nd) {
      if (out.length > cap) return;
      if (typeof nd === 'string') { out += nd; return; }
      if (nd.t === 'script' || nd.t === 'style' || nd.t === 'template') return;
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
    })(node);
    return out.replace(/[ \t\n\r\f]+/g, ' ').trim();
  }

  // ---- HTML to readable text ----
  var DROP = { script: 1, style: 1, nav: 1, footer: 1, aside: 1, svg: 1, noscript: 1, template: 1, head: 1, button: 1, select: 1, textarea: 1, input: 1, iframe: 1, object: 1, embed: 1, canvas: 1, audio: 1, video: 1, map: 1, datalist: 1, dialog: 1, math: 1, title: 1 };
  var DROP_ROLES = { navigation: 1, contentinfo: 1, complementary: 1, search: 1, dialog: 1, alertdialog: 1 };
  var PARA = { p: 1, pre: 1, blockquote: 1, table: 1, figure: 1, dl: 1, address: 1, fieldset: 1, hr: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1 };
  var LINE = { div: 1, section: 1, article: 1, main: 1, header: 1, li: 1, tr: 1, dt: 1, dd: 1, figcaption: 1, summary: 1, caption: 1, center: 1, form: 1, body: 1, html: 1, details: 1, legend: 1 };
  var COOKIE = /cookie[-_ ]?(banner|notice|consent|bar|popup|wall)|cookiebanner|cookieconsent|gdpr[-_ ]?(banner|consent|notice)|consent[-_ ]?(banner|popup|manager)|onetrust|cc-window|cc-banner/;
  var S_START = 0;
  var S_TEXT = 1;
  var S_SPACE = 2;
  var S_NL = 3;
  var S_BLANK = 4;

  function countTags(node, tags, limit) {
    var n = 0;
    var seen = 0;
    (function go(nd) {
      if (typeof nd === 'string' || n >= limit || seen++ > 6000) return;
      if (tags[nd.t] || (nd.a && nd.a.role === 'main')) n++;
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
    })(node);
    return n;
  }

  function dropped(node) {
    var t = node.t;
    if (DROP[t]) return true;
    var a = node.a;
    if (t === 'form') return countTags(node, { main: 1, article: 1, p: 1, h2: 1, h3: 1 }, 4) < 3;
    if (!a) return false;
    if (a.hidden !== undefined || String(a['aria-hidden']).toLowerCase() === 'true') return true;
    if (a.style && a.style.length < 1500) {
      var s = a.style.toLowerCase().replace(/\s+/g, '');
      if (s.indexOf('display:none') >= 0 || s.indexOf('visibility:hidden') >= 0) return true;
    }
    if (a.role && DROP_ROLES[a.role.toLowerCase()]) return true;
    if (t !== 'html' && t !== 'body' && t !== 'main' && t !== 'article' && (a.id || a.class)) {
      var k = ((a.id || '') + ' ' + (a.class || '')).toLowerCase();
      if (k.length < 400 && COOKIE.test(k)) return true;
    }
    return false;
  }

  function Out() { this.b = []; this.state = S_START; this.hasText = false; }
  Out.prototype.trim = function () {
    var l = this.b.length - 1;
    if (l >= 0 && this.state === S_SPACE) {
      var s = this.b[l];
      var e = s.length;
      while (e > 0 && s.charCodeAt(e - 1) === 32) e--;
      this.b[l] = s.slice(0, e);
    }
  };
  Out.prototype.text = function (s) {
    var t = s.replace(/[ \t\n\r\f]+/g, ' ');
    if (!t) return;
    if (this.state !== S_TEXT && t.charCodeAt(0) === 32) t = t.slice(1);
    if (!t) return;
    this.b.push(t);
    this.state = t.charCodeAt(t.length - 1) === 32 ? S_SPACE : S_TEXT;
    this.hasText = true;
  };
  Out.prototype.raw = function (s) {
    if (!s) return;
    this.b.push(s);
    this.state = s.charCodeAt(s.length - 1) === 10 ? S_NL : S_TEXT;
    this.hasText = true;
  };
  Out.prototype.prefix = function (s) { this.b.push(s); this.state = S_SPACE; };
  Out.prototype.nl = function () {
    if (this.state === S_START || this.state === S_NL || this.state === S_BLANK) return;
    this.trim();
    this.b.push('\n');
    this.state = S_NL;
  };
  Out.prototype.blank = function () {
    if (this.state === S_START || this.state === S_BLANK) return;
    if (this.state === S_NL) { this.b.push('\n'); this.state = S_BLANK; return; }
    this.trim();
    this.b.push('\n\n');
    this.state = S_BLANK;
  };
  Out.prototype.snap = function () { return { len: this.b.length, state: this.state, hasText: this.hasText }; };
  Out.prototype.undo = function (s) { this.b.length = s.len; this.state = s.state; this.hasText = s.hasText; };
  Out.prototype.toString = function () { return this.b.join(''); };

  function preText(node) {
    var out = '';
    (function go(nd) {
      if (out.length > 400000) return;
      if (typeof nd === 'string') { out += nd; return; }
      if (nd.t === 'script' || nd.t === 'style') return;
      if (nd.t === 'br') { out += '\n'; return; }
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
      if (nd.t === 'div' || nd.t === 'p' || nd.t === 'li' || nd.t === 'tr') out += '\n';
    })(node);
    // trim the newlines at both ends and the spaces and tabs at the end of each line, one pass each
    var a = 0;
    var b = out.length;
    while (a < b && out.charCodeAt(a) === 10) a++;
    while (b > a && out.charCodeAt(b - 1) === 10) b--;
    return trimLineEnds(out.slice(a, b));
  }

  function collectRows(node, rows, caps) {
    for (var i = 0; i < node.c.length; i++) {
      var ch = node.c[i];
      if (typeof ch === 'string') continue;
      if (ch.t === 'tr') {
        var cells = [];
        for (var k = 0; k < ch.c.length; k++) if (typeof ch.c[k] !== 'string' && (ch.c[k].t === 'td' || ch.c[k].t === 'th')) cells.push(ch.c[k]);
        if (cells.length) rows.push(cells);
      } else if (ch.t === 'thead' || ch.t === 'tbody' || ch.t === 'tfoot') collectRows(ch, rows, caps);
      else if (ch.t === 'caption') caps.push(ch);
    }
  }

  function renderTable(node, out, st) {
    var rows = [];
    var caps = [];
    collectRows(node, rows, caps);
    out.blank();
    caps.forEach(function (c) { renderChildren(c, out, st); out.nl(); });
    for (var r = 0; r < rows.length && r < 20000; r++) {
      var cells = rows[r].map(function (cell) {
        var sub = new Out();
        renderChildren(cell, sub, { lists: [], inLi: 0, pre: false });
        return sub.toString().trim();
      });
      var multi = cells.some(function (c) { return c.indexOf('\n') >= 0; });
      // short multi-line cells (lists, two paragraphs) still belong to their row; long ones are page layout
      var compact = multi && cells.every(function (c) { return c.length <= 300 && c.split('\n').length <= 12; });
      if (compact) {
        cells = cells.map(function (c) { return c.replace(/\n{1,2}/g, ' / '); });
        multi = false;
      }
      if (!multi) {
        var line = cells.join(' | ');
        if (line.replace(/[ |]/g, '')) { out.nl(); out.raw(line); }
      } else {
        for (var c = 0; c < cells.length; c++) if (cells[c]) { out.blank(); out.raw(cells[c]); }
      }
    }
    out.blank();
  }

  // elements that sit side by side without whitespace are separate items (chips, stat blocks), not one word
  var SIDE_BY_SIDE = { a: 1, span: 1, b: 1, strong: 1, small: 1, em: 1, i: 1, label: 1, time: 1, u: 1, mark: 1, abbr: 1 };

  function renderChildren(node, out, st) {
    var prev = null;
    var prevLen = 0;
    for (var i = 0; i < node.c.length; i++) {
      var ch = node.c[i];
      var el = typeof ch === 'string' ? null : ch;
      // a one-letter element is a drop cap or an animated letter, not an item of its own
      if (el && prev && prevLen !== 1 && SIDE_BY_SIDE[el.t] && SIDE_BY_SIDE[prev.t] && out.state === S_TEXT) out.text(' ');
      var from = out.b.length;
      render(ch, out, st);
      prev = el;
      prevLen = el && SIDE_BY_SIDE[el.t] && out.b.length - from <= 3 ? out.b.slice(from).join('').trim().length : 0;
    }
  }

  function render(node, out, st) {
    if (typeof node === 'string') {
      if (st.pre) out.raw(node);
      else out.text(node);
      return;
    }
    var t = node.t;
    if (dropped(node)) return;
    var s;
    if (t.length === 2 && t.charCodeAt(0) === 104 && t.charCodeAt(1) >= 49 && t.charCodeAt(1) <= 54) {
      out.blank();
      s = out.snap();
      out.prefix('######'.slice(0, t.charCodeAt(1) - 48) + ' ');
      renderChildren(node, out, st);
      if (out.b.length === s.len + 1 || !out.hasText) out.undo(s);
      out.blank();
      return;
    }
    if (t === 'br') { if (out.state === S_TEXT || out.state === S_SPACE) out.nl(); else out.blank(); return; }
    if (t === 'img') return;
    if (t === 'table') { renderTable(node, out, st); return; }
    if (t === 'pre') {
      var code = preText(node);
      if (!code.trim()) return;
      var lang = '';
      var kid = node.c.length === 1 && typeof node.c[0] !== 'string' && node.c[0].t === 'code' ? node.c[0] : null;
      var cls = kid && kid.a && kid.a.class ? /(?:^|\s)(?:language|lang)-([A-Za-z0-9_+#.-]{1,20})/.exec(kid.a.class) : null;
      if (cls) lang = cls[1];
      out.blank();
      out.raw('```' + lang + '\n' + code + '\n```');
      out.blank();
      return;
    }
    if (t === 'ul' || t === 'ol') {
      var top = st.lists.length === 0;
      st.lists.push({ o: t === 'ol', n: parseInt(node.a && node.a.start, 10) || 1 });
      if (top) out.blank(); else out.nl();
      renderChildren(node, out, st);
      st.lists.pop();
      if (top) out.blank(); else out.nl();
      return;
    }
    if (t === 'li') {
      var list = st.lists[st.lists.length - 1];
      out.nl();
      s = out.snap();
      var pad = '  '.repeat(Math.max(0, st.lists.length - 1));
      out.prefix(pad + (list && list.o ? list.n++ + '. ' : '- '));
      st.inLi++;
      renderChildren(node, out, st);
      st.inLi--;
      if (out.b.length === s.len + 1 || !out.hasText) out.undo(s);
      out.nl();
      return;
    }
    if (t === 'a' && node.a && node.a.href && node.a.href.charAt(0) === '#' && /^skip to/i.test(plain(node, 80))) return;
    var para = PARA[t] && !(t === 'p' && st.inLi > 0);
    var line = !para && (LINE[t] || (t === 'p' && st.inLi > 0));
    if (para) out.blank();
    else if (line) out.nl();
    renderChildren(node, out, st);
    if (para) out.blank();
    else if (line) out.nl();
  }

  function textLen(node, cap) {
    var n = 0;
    (function go(nd) {
      if (n > cap) return;
      if (typeof nd === 'string') { n += nd.trim().length; return; }
      if (dropped(nd)) return;
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
    })(node);
    return n;
  }

  function findAll(node, pred, stopAtHit, out, limit) {
    if (typeof node === 'string' || out.length >= limit || dropped(node)) return;
    if (pred(node)) {
      out.push(node);
      if (stopAtHit) return;
    }
    for (var k = 0; k < node.c.length; k++) findAll(node.c[k], pred, stopAtHit, out, limit);
  }

  function findTag(node, tag) {
    if (typeof node === 'string') return null;
    if (node.t === tag) return node;
    for (var k = 0; k < node.c.length; k++) {
      var r = findTag(node.c[k], tag);
      if (r) return r;
    }
    return null;
  }

  function within(node, roots) {
    for (var a = node; a; a = a.p) if (roots.indexOf(a) >= 0) return true;
    return false;
  }

  function resolveUrl(href, base) {
    href = String(href || '').trim();
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel|data|sms|about|blob):/i.test(href)) return '';
    try {
      var u = new URL(href, base || undefined);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      u.hash = '';
      return u.href;
    } catch (e) { return ''; }
  }

  function collectLinks(root, base) {
    var links = [];
    var seen = Object.create(null);
    (function go(nd) {
      if (typeof nd === 'string' || links.length >= 1500) return;
      var t = nd.t;
      if (t === 'script' || t === 'style' || t === 'template' || t === 'noscript' || t === 'svg' || t === 'head') return;
      var a = nd.a;
      if (a && (a.hidden !== undefined || String(a['aria-hidden']).toLowerCase() === 'true')) return;
      if (t === 'a' && a && a.href) {
        var href = resolveUrl(a.href, base);
        if (href && !seen[href]) {
          seen[href] = 1;
          var label = plain(nd, 300) || a['aria-label'] || a.title || '';
          if (!label) {
            var im = findTag(nd, 'img');
            label = im && im.a && im.a.alt ? im.a.alt : '';
          }
          links.push({ href: href, text: label.trim().slice(0, 200) });
        }
      }
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
    })(root);
    return links;
  }

  function metaValue(doc, key) {
    var found = '';
    (function go(nd) {
      if (found || typeof nd === 'string') return;
      if (nd.t === 'meta' && nd.a && (nd.a.name || nd.a.property || '').toLowerCase() === key && nd.a.content) { found = nd.a.content; return; }
      if (nd.t === 'body') return;
      for (var k = 0; k < nd.c.length; k++) go(nd.c[k]);
    })(doc);
    return found.replace(/\s+/g, ' ').trim();
  }

  function htmlToText(html, opts) {
    opts = opts || {};
    html = String(html == null ? '' : html);
    if (html.length > 30000000) html = html.slice(0, 30000000);
    var doc = parseMarkup(html, false);
    var htmlEl = findTag(doc, 'html');
    var body = findTag(doc, 'body') || doc;
    var titleEl = findTag(doc, 'title');
    var title = titleEl ? plain(titleEl, 600) : '';
    var h1 = null;
    var h1s = [];
    findAll(body, function (nd) { return nd.t === 'h1'; }, true, h1s, 1);
    if (h1s.length) h1 = h1s[0];
    if (!title) title = metaValue(doc, 'og:title') || (h1 ? plain(h1, 300) : '');
    var description = metaValue(doc, 'description') || metaValue(doc, 'og:description') || metaValue(doc, 'twitter:description');
    var lang = ((htmlEl && htmlEl.a && htmlEl.a.lang) || '').trim();
    var baseHref = '';
    var baseEl = findTag(doc, 'base');
    if (baseEl && baseEl.a && baseEl.a.href) baseHref = resolveUrl(baseEl.a.href, opts.baseUrl) || '';
    var base = baseHref || opts.baseUrl || '';

    var roots = [body];
    var total = textLen(body, 5e7);
    var mains = [];
    findAll(body, function (nd) { return nd.t === 'main' || (nd.a && nd.a.role === 'main'); }, true, mains, 6);
    var picked = null;
    if (mains.length) {
      var ml = mains.reduce(function (s, m) { return s + textLen(m, 5e7); }, 0);
      if (ml >= 200 || ml >= 0.3 * total) picked = mains;
    }
    if (!picked) {
      var arts = [];
      findAll(body, function (nd) { return nd.t === 'article'; }, true, arts, 300);
      if (arts.length) {
        var al = arts.reduce(function (s, m) { return s + textLen(m, 5e7); }, 0);
        if (al >= 200 || al >= 0.3 * total) picked = arts;
      }
    }
    var out = new Out();
    var st = { lists: [], inLi: 0, pre: false };
    if (picked) {
      roots = picked;
      if (h1 && !within(h1, roots) && plain(h1, 300)) {
        out.raw('# ' + plain(h1, 300));
        out.blank();
      }
    }
    for (var r = 0; r < roots.length; r++) {
      render(roots[r], out, st);
      out.blank();
    }
    var text = cleanText(out.toString());
    return { title: cleanText(title).replace(/\n+/g, ' ').slice(0, 300), text: text, description: cleanText(description).slice(0, 600), lang: lang, links: collectLinks(body === doc ? doc : doc, base) };
  }

  // ---- CSV / TSV ----
  function guessDelimiter(text) {
    var sample = text.slice(0, 8000).split('\n').slice(0, 20).filter(function (line) { return line.trim().length > 0; });
    var best = ',';
    var bestScore = 0;
    [',', ';', '\t', '|'].forEach(function (d) {
      // how many delimiters each line has outside quotes; a real delimiter shows up the same number of times on most lines
      var freq = {};
      sample.forEach(function (line) {
        var n = 0;
        var q = false;
        for (var i = 0; i < line.length; i++) {
          var ch = line.charAt(i);
          if (ch === '"') q = !q;
          else if (ch === d && !q) n++;
        }
        freq[n] = (freq[n] || 0) + 1;
      });
      var modal = 0;
      var modalN = 0;
      Object.keys(freq).forEach(function (k) { if (+k > 0 && freq[k] > modalN) { modal = +k; modalN = freq[k]; } });
      var score = modalN * (1 + Math.min(modal, 5) / 10);
      if (score > bestScore) { bestScore = score; best = d; }
    });
    return best;
  }

  function parseCsv(text, d, maxRows) {
    var rows = [];
    var row = [];
    var field = '';
    var i = 0;
    var n = text.length;
    var dc = d.charCodeAt(0);
    var start = 0;
    while (i < n) {
      var c = text.charCodeAt(i);
      if (c === 34 && i === start && field === '') {
        var p = i + 1;
        var buf = '';
        for (;;) {
          var q = text.indexOf('"', p);
          if (q < 0) { buf += text.slice(p); p = n; break; }
          buf += text.slice(p, q);
          if (text.charCodeAt(q + 1) === 34) { buf += '"'; p = q + 2; continue; }
          p = q + 1;
          break;
        }
        field = buf;
        i = p;
        start = p;
        continue;
      }
      if (c === dc) { row.push(field + text.slice(start, i)); field = ''; i++; start = i; continue; }
      if (c === 10 || c === 13) {
        row.push(field + text.slice(start, i));
        field = '';
        rows.push(row);
        row = [];
        if (c === 13 && text.charCodeAt(i + 1) === 10) i++;
        i++;
        start = i;
        if (rows.length >= maxRows) return rows;
        continue;
      }
      i++;
    }
    if (start < n || field !== '' || row.length) { row.push(field + text.slice(start)); rows.push(row); }
    return rows;
  }

  function csvToText(text) {
    text = String(text == null ? '' : text).replace(/^\ufeff/, '');
    var rows = parseCsv(text, guessDelimiter(text), 100001);
    var truncated = rows.length > 100000;
    if (truncated) rows.length = 100000;
    var out = [];
    var chars = 0;
    for (var r = 0; r < rows.length; r++) {
      var cells = rows[r].map(function (c) { return flattenLines(c).replace(/\|/g, '/').trim(); });
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      if (!cells.length) continue;
      var line = cells.join(' | ');
      chars += line.length + 1;
      if (chars > 5000000) { truncated = true; break; }
      out.push(line);
    }
    if (truncated) out.push('(The rest of this table was left out because it is very large.)');
    return cleanText(out.join('\n'));
  }

  // ---- JSON ----
  function jsonToText(text) {
    text = String(text == null ? '' : text).replace(/^\ufeff/, '');
    var data;
    try { data = JSON.parse(text); } catch (e) {
      var recs = [];
      var ok = true;
      var rawLines = text.split('\n');
      for (var i = 0; i < rawLines.length && ok; i++) {
        var l = rawLines[i].trim();
        if (!l) continue;
        try { recs.push(JSON.parse(l)); } catch (e2) { ok = false; }
      }
      if (!ok || !recs.length) return cleanText(text);
      data = recs;
    }
    var lines = [];
    var chars = 0;
    function key(path, k) {
      return path + (/^[A-Za-z_$][\w$-]*$/.test(k) ? (path ? '.' : '') + k : '[' + JSON.stringify(k) + ']');
    }
    function emit(path, v) {
      var s = flattenLines(v).trim();
      if (!s && typeof v === 'string') return;
      var line = path ? path + ': ' + s : s;
      chars += line.length + 1;
      lines.push(line);
    }
    function walk(v, path, depth) {
      if (lines.length > 150000 || chars > 5000000) return;
      if (v === null || v === undefined) return;
      if (typeof v !== 'object') { emit(path, v); return; }
      if (depth > 40) return;
      var i;
      if (Array.isArray(v)) {
        var simple = v.length <= 12 && v.every(function (x) { return x !== null && typeof x !== 'object'; });
        if (simple) {
          var joined = v.join(', ');
          if (joined.length <= 160) { if (v.length) emit(path, joined); return; }
        }
        for (i = 0; i < v.length; i++) {
          if (v[i] !== null && typeof v[i] === 'object' && depth <= 3 && lines.length && lines[lines.length - 1] !== '') lines.push('');
          // records of a top-level list are told apart by the blank line, so they get no [n] prefix
          walk(v[i], path === '' && v[i] !== null && typeof v[i] === 'object' && !Array.isArray(v[i]) ? '' : path + '[' + i + ']', depth + 1);
        }
        return;
      }
      var keys = Object.keys(v);
      for (i = 0; i < keys.length; i++) walk(v[keys[i]], key(path, keys[i]), depth + 1);
    }
    walk(data, '', 0);
    return cleanText(lines.join('\n'));
  }

  // ---- XML, RSS and Atom ----
  function localName(n) { var c = n.indexOf(':'); return c >= 0 ? n.slice(c + 1) : n; }
  function elements(node) { return node.c.filter(function (x) { return typeof x !== 'string'; }); }
  function childNamed(node, name) {
    for (var i = 0; i < node.c.length; i++) if (typeof node.c[i] !== 'string' && localName(node.c[i].t) === name) return node.c[i];
    return null;
  }
  function childrenNamed(node, name) { return elements(node).filter(function (x) { return localName(x.t) === name; }); }
  function valueOf(node) { return node ? plain(node, 200000) : ''; }
  function htmlish(s) { return s && /<[a-z!/][^>]*>/i.test(s) ? htmlToText(s).text : s; }

  function feedToText(rootEl) {
    var out = [];
    var channel = childNamed(rootEl, 'channel') || rootEl;
    var title = valueOf(childNamed(channel, 'title'));
    var desc = valueOf(childNamed(channel, 'description')) || valueOf(childNamed(channel, 'subtitle'));
    if (title) out.push('# ' + title);
    if (desc) out.push(htmlish(desc));
    var items = childrenNamed(channel, 'item').concat(childrenNamed(rootEl, 'item'), childrenNamed(rootEl, 'entry'));
    for (var i = 0; i < items.length && i < 2000; i++) {
      var it = items[i];
      var lines = [];
      lines.push('## ' + (valueOf(childNamed(it, 'title')) || 'Untitled'));
      var links = childrenNamed(it, 'link');
      var link = links.filter(function (l) { return !l.a || !l.a.rel || l.a.rel === 'alternate'; })[0] || links[0];
      var href = link && link.a && link.a.href ? link.a.href : valueOf(link);
      if (href) lines.push(href);
      var date = valueOf(childNamed(it, 'pubDate')) || valueOf(childNamed(it, 'published')) || valueOf(childNamed(it, 'updated')) || valueOf(childNamed(it, 'date'));
      if (date) lines.push(date);
      var body = valueOf(childNamed(it, 'encoded')) || valueOf(childNamed(it, 'content')) || valueOf(childNamed(it, 'description')) || valueOf(childNamed(it, 'summary'));
      var bodyNode = childNamed(it, 'encoded') || childNamed(it, 'content') || childNamed(it, 'description') || childNamed(it, 'summary');
      if (bodyNode) {
        var raw = bodyNode.c.filter(function (x) { return typeof x === 'string'; }).join('');
        body = raw && /<[a-z!/]/i.test(raw) ? htmlToText(raw).text : body;
      }
      if (body) lines.push(body);
      out.push(lines.join('\n'));
    }
    return cleanText(out.join('\n\n'));
  }

  function xmlToText(xml) {
    xml = String(xml == null ? '' : xml);
    var doc = parseMarkup(xml, true);
    var rootEl = elements(doc)[0];
    if (!rootEl) return cleanText(xml);
    var name = localName(rootEl.t).toLowerCase();
    if (name === 'html') return htmlToText(xml).text;
    if (name === 'rss' || name === 'feed' || name === 'rdf') return feedToText(rootEl);
    var lines = [];
    var chars = 0;
    (function go(nd, depth) {
      if (depth > 60 || lines.length > 150000 || chars > 5000000) return;
      var kids = elements(nd);
      var own = nd.c.filter(function (x) { return typeof x === 'string'; }).join(' ').replace(/\s+/g, ' ').trim();
      var tag = localName(nd.t);
      if (!kids.length) {
        if (own) { var l = own.length < 100 ? tag + ': ' + own : own; chars += l.length; lines.push(l); }
        return;
      }
      if (own) { chars += own.length; lines.push(own); }
      var same = kids.length > 1 && kids.every(function (k) { return k.t === kids[0].t; });
      for (var i = 0; i < kids.length; i++) {
        if (same && lines.length && lines[lines.length - 1] !== '') lines.push('');
        go(kids[i], depth + 1);
      }
    })(rootEl, 0);
    return cleanText(lines.join('\n'));
  }

  // ---- subtitles (WebVTT and SubRip) ----
  function cueSeconds(s) {
    var m = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(s);
    if (!m) return null;
    return (m[1] ? +m[1] * 3600 : 0) + +m[2] * 60 + +m[3] + +('0.' + m[4]);
  }

  function subtitlesToText(text) {
    var blocks = String(text == null ? '' : text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/);
    var paras = [];
    var cur = '';
    var lastEnd = -100;
    var lastSpeaker = '';
    var lastLine = '';
    var chars = 0;
    function flush() {
      if (cur.trim()) { paras.push(cur.trim()); chars += cur.length; }
      cur = '';
    }
    for (var b = 0; b < blocks.length && chars < 5000000; b++) {
      var lines = blocks[b].split('\n');
      var at = -1;
      for (var i = 0; i < lines.length && i < 4; i++) if (lines[i].indexOf('-->') >= 0) { at = i; break; }
      if (at < 0) continue;
      var parts = lines[at].split('-->');
      var start = cueSeconds(parts[0]);
      var end = cueSeconds(parts[1] || '');
      var speaker = '';
      var texts = [];
      for (var k = at + 1; k < lines.length; k++) {
        var raw = lines[k];
        var vm = /^<v(?:\.[^\s>]*)?\s+([^>]{1,60})>/.exec(raw);
        if (vm && !speaker) speaker = vm[1].trim();
        var t = decodeEntities(raw.replace(/\{\\[^}]*\}/g, '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
        if (t && t !== lastLine) { texts.push(t); lastLine = t; }
      }
      if (!texts.length) continue;
      var line = texts.join(' ');
      var newPara = start !== null && start - lastEnd > 3 || (speaker && speaker !== lastSpeaker) || (cur.length > 500 && /[.!?\u3002\uff01\uff1f\u2026]$/.test(cur));
      if (newPara) flush();
      if (speaker && speaker !== lastSpeaker) cur = speaker + ': ';
      if (speaker) lastSpeaker = speaker;
      cur += (cur && !/: $/.test(cur) ? ' ' : '') + line;
      if (end !== null) lastEnd = end;
    }
    flush();
    return cleanText(paras.join('\n\n'));
  }

  // ---- Markdown ----
  function stripComments(s) {
    var out = '';
    var p = 0;
    for (var g = 0; g < 100000; g++) {
      var a = s.indexOf('<!--', p);
      if (a < 0) break;
      var e = s.indexOf('-->', a + 4);
      out += s.slice(p, a);
      if (e < 0) { p = s.length; break; }
      p = e + 3;
    }
    return out + s.slice(p);
  }

  function mdInline(line) {
    return line
      .replace(/!\[([^\]]*)\]\([^)\n]*\)/g, '$1')
      .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
      .replace(/\[([^\]\n]+)\]\[[^\]\n]*\]/g, '$1')
      .replace(/<((?:https?|mailto):[^>\s]+)>/g, '$1')
      .replace(/\[\^[^\]\n]+\]/g, '')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1$2')
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, '$1$2')
      .replace(/~~([^~\n]+)~~/g, '$1')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/?[A-Za-z][^<>\n]{0,200}>/g, '');
  }

  // Markdown inside one very long line, a piece at a time, so that an unclosed "[" or "*" repeated thousands of times
  // cannot make the patterns above run away. A link that straddles a piece boundary is simply left as typed.
  var MD_PIECE = 600;
  function mdInlineSafe(line) {
    if (line.length <= MD_PIECE) return mdInline(line);
    var out = [];
    var a = 0;
    while (a < line.length) {
      var b = Math.min(line.length, a + MD_PIECE);
      if (b < line.length) {
        var sp = line.lastIndexOf(' ', b);
        if (sp > a + 200) b = sp;
        else if ((line.charCodeAt(b) & 0xfc00) === 0xdc00) b--; // never cut a surrogate pair in two
      }
      out.push(mdInline(line.slice(a, b)));
      a = b;
    }
    return out.join('');
  }

  // "| a  |  b |" -> "a | b" without patterns that rescan long runs of spaces
  function tidyTableRow(line) {
    var t = line.trim();
    if (t.charCodeAt(0) === 124) t = t.slice(1);
    if (t.charCodeAt(t.length - 1) === 124) t = t.slice(0, -1);
    return t.split('|').map(function (c) { return c.trim(); }).join(' | ');
  }

  function markdownToText(md) {
    var s = String(md == null ? '' : md).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    var title = '';
    if (s.slice(0, 4) === '---\n') {
      var fe = s.indexOf('\n---', 4);
      if (fe > 0 && fe < 6000) {
        var fm = /^title:\s*["']?(.+?)["']?\s*$/m.exec(s.slice(4, fe));
        if (fm) title = fm[1];
        s = s.slice(fe + 4).replace(/^\n/, '');
      }
    }
    s = stripComments(s);
    var lines = s.split('\n');
    var out = [];
    var fence = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var fm2 = /^\s{0,3}(```+|~~~+)/.exec(line);
      if (fence) {
        out.push(line);
        if (fm2 && fm2[1].charAt(0) === fence.charAt(0) && fm2[1].length >= fence.length) fence = '';
        continue;
      }
      if (fm2) { fence = fm2[1]; out.push(line); continue; }
      if (/^\s{0,3}\[[^\]]{1,80}\]:\s*\S+/.test(line)) continue;
      if (line.length > MD_PIECE) {
        // too long to be a heading, a table row or a rule: only the cheap anchored clean-ups apply
        out.push(mdInlineSafe(line.replace(/^(\s*)>\s?/, '$1').replace(/^(\s*)[*+]\s+/, '$1- ')));
        continue;
      }
      if (line.indexOf('|') >= 0 && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) continue;
      var next = lines[i + 1];
      if (next !== undefined && line.trim() && !/^\s*([-*+>#]|\d+[.)])\s/.test(line) && /^\s{0,3}(=+|-+)\s*$/.test(next) && !/^\s*\|/.test(line)) {
        out.push((/=/.test(next) ? '# ' : '## ') + line.trim());
        i++;
        continue;
      }
      line = line.replace(/^(\s{0,3}#{1,6}\s+.*?)\s+#+\s*$/, '$1').replace(/^(\s*)>\s?/, '$1').replace(/^(\s*)[*+]\s+/, '$1- ');
      if (/^\s*\|.*\|\s*$/.test(line)) line = tidyTableRow(line);
      out.push(mdInline(line));
    }
    s = decodeEntities(out.join('\n'));
    if (title && !/^\s*#\s/.test(s)) s = '# ' + title + '\n\n' + s;
    return cleanText(s);
  }

  return {
    decodeEntities: decodeEntities,
    cleanText: cleanText,
    decodeBytes: decodeBytes,
    detectKind: detectKind,
    htmlToText: htmlToText,
    csvToText: csvToText,
    jsonToText: jsonToText,
    xmlToText: xmlToText,
    subtitlesToText: subtitlesToText,
    markdownToText: markdownToText,
    parseMarkup: parseMarkup,
    plain: plain,
    trimLineEnds: trimLineEnds,
    flattenLines: flattenLines
  };
});
