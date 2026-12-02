/* PGX['pdf-fonts']: font helpers for PGX.pdf (glyph names, standard encodings, ToUnicode CMaps, widths, font loading).
   Not meant to be used on its own; PGX.pdf passes in a context { get(obj), stream(obj), warn(msg) }. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['pdf-fonts'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  // ---- glyph names (Adobe Glyph List subset: Latin, punctuation, Greek, common symbols) ----
  var GLYPH = Object.create(null);
  function def(names, start) {
    for (var i = 0; i < names.length; i++) if (names[i]) GLYPH[names[i]] = String.fromCharCode(start + i);
  }
  def('space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at'.split(' '), 32);
  def('bracketleft backslash bracketright asciicircum underscore grave'.split(' '), 91);
  def('braceleft bar braceright asciitilde'.split(' '), 123);
  def('nbspace exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot sfthyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis'.split(' '), 0xa0);
  def('Amacron amacron Abreve abreve Aogonek aogonek Cacute cacute Ccircumflex ccircumflex Cdotaccent cdotaccent Ccaron ccaron Dcaron dcaron Dcroat dcroat Emacron emacron Ebreve ebreve Edotaccent edotaccent Eogonek eogonek Ecaron ecaron Gcircumflex gcircumflex Gbreve gbreve Gdotaccent gdotaccent Gcommaaccent gcommaaccent Hcircumflex hcircumflex Hbar hbar Itilde itilde Imacron imacron Ibreve ibreve Iogonek iogonek Idotaccent dotlessi IJ ij Jcircumflex jcircumflex Kcommaaccent kcommaaccent kgreenlandic Lacute lacute Lcommaaccent lcommaaccent Lcaron lcaron Ldot ldot Lslash lslash Nacute nacute Ncommaaccent ncommaaccent Ncaron ncaron napostrophe Eng eng Omacron omacron Obreve obreve Ohungarumlaut ohungarumlaut OE oe Racute racute Rcommaaccent rcommaaccent Rcaron rcaron Sacute sacute Scircumflex scircumflex Scedilla scedilla Scaron scaron Tcommaaccent tcommaaccent Tcaron tcaron Tbar tbar Utilde utilde Umacron umacron Ubreve ubreve Uring uring Uhungarumlaut uhungarumlaut Uogonek uogonek Wcircumflex wcircumflex Ycircumflex ycircumflex Ydieresis Zacute zacute Zdotaccent zdotaccent Zcaron zcaron longs'.split(' '), 0x100);
  var EXTRA = 'Tcedilla:162 tcedilla:163 Gcedilla:122 gcedilla:123 Kcedilla:136 kcedilla:137 Lcedilla:13B lcedilla:13C Ncedilla:145 ncedilla:146 Rcedilla:156 rcedilla:157 Scommaaccent:218 scommaaccent:219 florin:192 Ohorn:1A0 ohorn:1A1 Uhorn:1AF uhorn:1B0 circumflex:2C6 caron:2C7 breve:2D8 dotaccent:2D9 ring:2DA ogonek:2DB tilde:2DC hungarumlaut:2DD softhyphen:AD endash:2013 emdash:2014 quoteleft:2018 quoteright:2019 quotesinglbase:201A quotedblleft:201C quotedblright:201D quotedblbase:201E dagger:2020 daggerdbl:2021 bullet:2022 ellipsis:2026 perthousand:2030 guilsinglleft:2039 guilsinglright:203A fraction:2044 Euro:20AC trademark:2122 ' +
    'minus:2212 arrowleft:2190 arrowup:2191 arrowright:2192 arrowdown:2193 arrowboth:2194 lessequal:2264 greaterequal:2265 notequal:2260 approxequal:2248 infinity:221E summation:2211 product:220F partialdiff:2202 integral:222B radical:221A asteriskmath:2217 bulletoperator:2219 lozenge:25CA checkmark:2713 fi:FB01 fl:FB02 ff:FB00 ffi:FB03 ffl:FB04 ' +
    'Alpha:391 Beta:392 Gamma:393 Delta:394 Epsilon:395 Zeta:396 Eta:397 Theta:398 Iota:399 Kappa:39A Lambda:39B Mu:39C Nu:39D Xi:39E Omicron:39F Pi:3A0 Rho:3A1 Sigma:3A3 Tau:3A4 Upsilon:3A5 Phi:3A6 Chi:3A7 Psi:3A8 Omega:3A9 alpha:3B1 beta:3B2 gamma:3B3 delta:3B4 epsilon:3B5 zeta:3B6 eta:3B7 theta:3B8 iota:3B9 kappa:3BA lambda:3BB nu:3BD xi:3BE omicron:3BF pi:3C0 rho:3C1 sigma1:3C2 sigma:3C3 tau:3C4 upsilon:3C5 phi:3C6 chi:3C7 psi:3C8 omega:3C9';
  EXTRA.split(' ').forEach(function (kv) {
    var p = kv.split(':');
    GLYPH[p[0]] = String.fromCharCode(parseInt(p[1], 16));
  });
  GLYPH.nbspace = ' ';
  GLYPH.space = ' ';

  function glyphToUnicode(name) {
    if (!name) return '';
    var dot = name.indexOf('.');
    if (dot === 0) return '';
    if (dot > 0) name = name.slice(0, dot);
    if (name.length === 1) return name;
    var g = GLYPH[name];
    if (g !== undefined) return g;
    if (name.indexOf('_') > 0) {
      var parts = name.split('_');
      var out = '';
      for (var i = 0; i < parts.length && i < 8; i++) out += glyphToUnicode(parts[i]);
      return out;
    }
    var m = /^uni((?:[0-9A-Fa-f]{4})+)$/.exec(name);
    if (m) {
      var hex = m[1];
      var s = '';
      for (var k = 0; k + 4 <= hex.length && k < 64; k += 4) s += String.fromCharCode(parseInt(hex.slice(k, k + 4), 16));
      return s;
    }
    m = /^u([0-9A-Fa-f]{4,6})$/.exec(name);
    if (m) {
      var cp = parseInt(m[1], 16);
      if (cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) return String.fromCodePoint(cp);
    }
    return '';
  }

  // ---- base encodings: arrays of 256 strings ----
  var ENC_CACHE = {};
  function latinTable(label) {
    var t = new Array(256);
    var dec = null;
    if (label) {
      try { dec = new TextDecoder(label); } catch (e) { dec = null; }
    }
    for (var i = 0; i < 256; i++) {
      var s = '';
      if (i < 32) s = '';
      else if (i < 127) s = String.fromCharCode(i);
      else if (dec) s = dec.decode(new Uint8Array([i]));
      else s = i >= 0xa0 ? String.fromCharCode(i) : '';
      t[i] = s;
    }
    return t;
  }

  function baseEncoding(name) {
    if (ENC_CACHE[name]) return ENC_CACHE[name];
    var t;
    if (name === 'WinAnsiEncoding') {
      // 0x80-0x9F spelled out because some engines decode windows-1252 as ISO-8859-1; unused codes are bullets
      t = latinTable(null);
      var c1 = '\u20ac\u2022\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u2022\u017d\u2022\u2022\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u2022\u017e\u0178';
      for (var j = 0; j < 32; j++) t[0x80 + j] = c1.charAt(j);
      t[0x7f] = '\u2022';
      t[0xa0] = ' ';
      t[0xad] = '\u00ad';
    } else if (name === 'MacRomanEncoding') {
      t = latinTable('macintosh');
      t[0xca] = ' ';
    } else {
      // StandardEncoding (Adobe): ASCII except two quotes, plus a sparse upper half
      t = new Array(256);
      for (var i = 0; i < 256; i++) t[i] = i >= 32 && i < 127 ? String.fromCharCode(i) : '';
      t[0x27] = '\u2019';
      t[0x60] = '\u2018';
      var hi = { 161: 'exclamdown', 162: 'cent', 163: 'sterling', 164: 'fraction', 165: 'yen', 166: 'florin', 167: 'section', 168: 'currency', 169: 'quotesingle', 170: 'quotedblleft', 171: 'guillemotleft', 172: 'guilsinglleft', 173: 'guilsinglright', 174: 'fi', 175: 'fl', 177: 'endash', 178: 'dagger', 179: 'daggerdbl', 180: 'periodcentered', 182: 'paragraph', 183: 'bullet', 184: 'quotesinglbase', 185: 'quotedblbase', 186: 'quotedblright', 187: 'guillemotright', 188: 'ellipsis', 189: 'perthousand', 191: 'questiondown', 193: 'grave', 194: 'acute', 195: 'circumflex', 196: 'tilde', 197: 'macron', 198: 'breve', 199: 'dotaccent', 200: 'dieresis', 202: 'ring', 203: 'cedilla', 205: 'hungarumlaut', 206: 'ogonek', 207: 'caron', 208: 'emdash', 225: 'AE', 227: 'ordfeminine', 232: 'Lslash', 233: 'Oslash', 234: 'OE', 235: 'ordmasculine', 241: 'ae', 245: 'dotlessi', 248: 'lslash', 249: 'oslash', 250: 'oe', 251: 'germandbls' };
      Object.keys(hi).forEach(function (k) { t[+k] = glyphToUnicode(hi[k]); });
    }
    ENC_CACHE[name] = t;
    return t;
  }

  // ---- CMaps (ToUnicode streams and embedded encoding CMaps) ----
  function latin1(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 8192)));
    return s;
  }

  function hexToUnits(h) {
    if (h.length <= 2) return String.fromCharCode(parseInt(h || '0', 16));
    var s = '';
    for (var i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(parseInt(h.substr(i, 4), 16));
    return s;
  }

  function incUnits(base, k) {
    if (!k || !base) return base;
    return base.slice(0, -1) + String.fromCharCode((base.charCodeAt(base.length - 1) + k) & 0xffff);
  }

  function parseCMap(bytes) {
    var s = latin1(bytes);
    var n = s.length;
    var cm = { spaces: [], lens: [], chars: new Map(), ranges: [], lookup: null };
    var mode = '';
    var acc = [];
    var inArr = false;
    var arr = [];
    var entries = 0;
    var MAX = 400000;

    function addRange(lo, hi, base) {
      if (hi < lo || hi - lo > 0x10ffff) return;
      if (hi - lo < 256) { for (var c = lo; c <= hi; c++) cm.chars.set(c, incUnits(base, c - lo)); } else cm.ranges.push({ lo: lo, hi: hi, base: base });
    }
    function onHex(h) {
      if (entries++ > MAX) return;
      if (mode === 'bfchar') {
        acc.push(h);
        if (acc.length === 2) { cm.chars.set(parseInt(acc[0], 16), hexToUnits(acc[1])); acc.length = 0; }
      } else if (mode === 'bfrange') {
        if (inArr) arr.push(h);
        else {
          acc.push(h);
          if (acc.length === 3) { addRange(parseInt(acc[0], 16), parseInt(acc[1], 16), hexToUnits(acc[2])); acc.length = 0; }
        }
      } else if (mode === 'cs') {
        acc.push(h);
        if (acc.length === 2) {
          cm.spaces.push({ len: Math.max(1, Math.ceil(acc[0].length / 2)), lo: parseInt(acc[0], 16), hi: parseInt(acc[1], 16) });
          acc.length = 0;
        }
      }
    }

    var p = 0;
    while (p < n) {
      var c = s.charCodeAt(p);
      if (c <= 32) { p++; continue; }
      if (c === 37) { while (p < n && s.charCodeAt(p) !== 10 && s.charCodeAt(p) !== 13) p++; continue; }
      if (c === 60) {
        if (s.charCodeAt(p + 1) === 60) { p += 2; continue; }
        var e = s.indexOf('>', p + 1);
        if (e < 0) break;
        onHex(s.slice(p + 1, e).replace(/\s+/g, ''));
        p = e + 1;
        continue;
      }
      if (c === 91) { if (mode === 'bfrange') { inArr = true; arr = []; } p++; continue; }
      if (c === 93) {
        if (inArr) {
          inArr = false;
          if (acc.length >= 2) {
            var lo = parseInt(acc[0], 16);
            for (var k = 0; k < arr.length && k < 70000; k++) cm.chars.set(lo + k, hexToUnits(arr[k]));
          }
          acc.length = 0;
        }
        p++;
        continue;
      }
      if (c === 40) {
        var depth = 0;
        while (p < n) {
          var ch = s.charCodeAt(p++);
          if (ch === 92) p++;
          else if (ch === 40) depth++;
          else if (ch === 41 && --depth <= 0) break;
        }
        continue;
      }
      var q = p + 1;
      while (q < n) {
        var d = s.charCodeAt(q);
        if (d <= 32 || d === 47 || d === 60 || d === 62 || d === 91 || d === 93 || d === 40 || d === 37) break;
        q++;
      }
      var w = s.slice(p, q);
      p = q;
      if (w.charAt(0) === '/') continue;
      if (w === 'beginbfchar') { mode = 'bfchar'; acc.length = 0; }
      else if (w === 'beginbfrange') { mode = 'bfrange'; acc.length = 0; inArr = false; }
      else if (w === 'begincodespacerange') { mode = 'cs'; acc.length = 0; }
      else if (w.slice(0, 3) === 'end' || w.slice(0, 5) === 'begin') { mode = ''; acc.length = 0; inArr = false; }
    }
    cm.ranges.sort(function (a, b) { return a.lo - b.lo; });
    var seen = {};
    cm.spaces.forEach(function (r) { seen[r.len] = true; });
    cm.lens = Object.keys(seen).map(Number).sort();
    cm.lookup = function (code) {
      var v = this.chars.get(code);
      if (v !== undefined) return v;
      var r = this.ranges;
      if (!r.length) return undefined;
      var lo = 0;
      var hi = r.length - 1;
      while (lo < hi) {
        var mid = (lo + hi + 1) >> 1;
        if (r[mid].lo <= code) lo = mid; else hi = mid - 1;
      }
      for (var i = lo; i >= 0 && i > lo - 4; i--) if (code >= r[i].lo && code <= r[i].hi) return incUnits(r[i].base, code - r[i].lo);
      return undefined;
    };
    return cm;
  }

  // ---- widths of the standard fonts (Helvetica/Arial, Times, Courier), per 1000 em, ASCII 32..126 ----
  var HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var TIMES = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];

  function widthFamily(base) {
    var b = base.toLowerCase();
    if (/courier|mono|consolas|menlo|typewriter|lucida console/.test(b)) return 'mono';
    if (/times|serif|georgia|garamond|palatino|minion|cambria|century|bookman/.test(b) && !/sans/.test(b)) return 'times';
    return 'helv';
  }

  // approximate widths per character code when the PDF carries no /Widths
  function standardWidths(base, uni) {
    var fam = widthFamily(base);
    var w = new Array(256);
    for (var i = 0; i < 256; i++) {
      var u = uni[i] ? uni[i].charCodeAt(0) : 0;
      if (fam === 'mono') w[i] = 600;
      else if (u >= 32 && u <= 126) w[i] = (fam === 'times' ? TIMES : HELV)[u - 32];
      else w[i] = fam === 'times' ? 500 : 556;
    }
    var standard = /^(helvetica|arial|times|courier|symbol|zapfdingbats)/i.test(base.replace(/\s+/g, ''));
    return { w: w, exact: standard };
  }

  // ---- font loading ----
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  async function loadFont(fd, ctx) {
    var get = ctx.get;
    var sub = get(fd.Subtype);
    var base = String(get(fd.BaseFont) || '').replace(/^[A-Z]{6}\+/, '');
    var toUni = null;
    var tu = fd.ToUnicode !== undefined ? get(fd.ToUnicode) : null;
    if (tu && ctx.isStream(tu)) {
      try { toUni = parseCMap(await ctx.stream(tu)); } catch (e) { ctx.warn('A font mapping table could not be read.'); }
    }
    if (sub === 'Type0') return loadType0(fd, toUni, ctx);
    return loadSimple(fd, sub, base, toUni, ctx);
  }

  async function loadType0(fd, toUni, ctx) {
    var get = ctx.get;
    var desc = get(fd.DescendantFonts);
    var cf = Array.isArray(desc) ? get(desc[0]) : desc;
    if (!cf || typeof cf !== 'object') cf = {};
    var dw = num(get(cf.DW), 1000);
    var wMap = new Map();
    var wRanges = [];
    var W = get(cf.W);
    if (Array.isArray(W)) {
      for (var i = 0; i < W.length && i < 600000;) {
        var c0 = num(get(W[i]), -1);
        var nx = get(W[i + 1]);
        if (Array.isArray(nx)) {
          for (var j = 0; j < nx.length; j++) wMap.set(c0 + j, num(get(nx[j]), dw));
          i += 2;
        } else {
          var c1 = num(nx, -1);
          var wv = num(get(W[i + 2]), dw);
          if (c0 >= 0 && c1 >= c0) wRanges.push([c0, c1, wv]);
          i += 3;
        }
      }
      wRanges.sort(function (a, b) { return a[0] - b[0]; });
    }
    function cw(code) {
      var v = wMap.get(code);
      if (v !== undefined) return v;
      var lo = 0;
      var hi = wRanges.length - 1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        var r = wRanges[mid];
        if (code < r[0]) hi = mid - 1;
        else if (code > r[1]) lo = mid + 1;
        else return r[2];
      }
      return dw;
    }
    var enc = get(fd.Encoding);
    var encName = typeof enc === 'string' ? enc : '';
    var spaces = toUni && toUni.spaces.length ? toUni.spaces : null;
    if (!spaces && enc && ctx.isStream(enc)) {
      try {
        var ecm = parseCMap(await ctx.stream(enc));
        if (ecm.spaces.length) spaces = ecm.spaces;
      } catch (e) { /* keep the default code length */ }
    }
    var lens = [];
    if (spaces) spaces.forEach(function (r) { if (lens.indexOf(r.len) < 0) lens.push(r.len); });
    lens.sort();
    if (!lens.length) lens = [2];
    var fixed = lens.length === 1 ? lens[0] : 0;
    var ucs2 = /UCS2|UTF16/.test(encName);

    function pickLen(bytes, at) {
      for (var li = 0; li < lens.length; li++) {
        var L = lens[li];
        if (at + L > bytes.length) break;
        var code = 0;
        for (var k = 0; k < L; k++) code = code * 256 + bytes[at + k];
        for (var s = 0; s < spaces.length; s++) if (spaces[s].len === L && code >= spaces[s].lo && code <= spaces[s].hi) return L;
      }
      return lens[0];
    }

    return {
      kind: 'cid',
      exact: !!(W || cf.DW !== undefined),
      noUnicode: !toUni && !ucs2,
      decode: function (bytes, out) {
        var t = '';
        var w = 0;
        var cnt = 0;
        var i = 0;
        var n = bytes.length;
        while (i < n) {
          var len = fixed || pickLen(bytes, i);
          if (i + len > n) break;
          var code = 0;
          for (var k = 0; k < len; k++) code = code * 256 + bytes[i + k];
          i += len;
          cnt++;
          var u = toUni ? toUni.lookup(code) : undefined;
          if (u !== undefined) t += u;
          else if (ucs2 && len === 2) t += String.fromCharCode(code);
          w += cw(code);
        }
        out.text = t;
        out.width = w;
        out.spaces = 0;
        out.count = cnt;
      }
    };
  }

  // The clear-text header of an embedded Type1 font lists its own encoding as "dup 65 /A put" lines
  function type1Encoding(bytes) {
    var head = latin1(bytes.subarray(0, Math.min(bytes.length, 65536)));
    var end = head.indexOf('eexec');
    if (end > 0) head = head.slice(0, end);
    var at = head.indexOf('/Encoding');
    if (at < 0 || /^\/Encoding\s+StandardEncoding/.test(head.slice(at, at + 40))) return null;
    var re = /dup\s+(\d{1,3})\s*\/(\S{1,64})\s+put/g;
    var enc = {};
    var n = 0;
    re.lastIndex = at;
    for (var m = re.exec(head); m && n < 512; m = re.exec(head)) { enc[+m[1]] = m[2]; n++; }
    return n ? enc : null;
  }

  async function loadSimple(fd, sub, base, toUni, ctx) {
    var get = ctx.get;
    var enc = get(fd.Encoding);
    var encDict = enc && typeof enc === 'object' && !ctx.isStream(enc) && !Array.isArray(enc) ? enc : null;
    var baseName = typeof enc === 'string' ? enc : encDict ? get(encDict.BaseEncoding) : null;
    var table;
    if (baseName === 'WinAnsiEncoding' || baseName === 'MacRomanEncoding') table = baseEncoding(baseName).slice();
    else if (baseName === 'StandardEncoding' || baseName === 'MacExpertEncoding') table = baseEncoding('StandardEncoding').slice();
    else table = baseEncoding(sub === 'TrueType' ? 'WinAnsiEncoding' : 'StandardEncoding').slice();
    var fdsc0 = get(fd.FontDescriptor);
    var program = !baseName && !toUni && sub !== 'TrueType' && fdsc0 && typeof fdsc0 === 'object' ? get(fdsc0.FontFile) : null;
    if (program && ctx.isStream(program)) {
      try {
        var builtIn = type1Encoding(await ctx.stream(program));
        if (builtIn) Object.keys(builtIn).forEach(function (k) { var u = glyphToUnicode(builtIn[k]); if (u && +k < 256) table[+k] = u; });
      } catch (e) { /* keep the standard encoding */ }
    }
    var diff = encDict ? get(encDict.Differences) : null;
    if (Array.isArray(diff)) {
      var code = 0;
      for (var i = 0; i < diff.length; i++) {
        var d = get(diff[i]);
        if (typeof d === 'number') code = d;
        else if (typeof d === 'string') {
          if (code >= 0 && code < 256) table[code] = glyphToUnicode(d);
          code++;
        }
      }
    }
    if (toUni) {
      for (var c = 0; c < 256; c++) {
        var u = toUni.lookup(c);
        if (u !== undefined) table[c] = u;
      }
    }
    var first = num(get(fd.FirstChar), 0);
    var widths = get(fd.Widths);
    var fdsc = get(fd.FontDescriptor);
    var missing = fdsc && typeof fdsc === 'object' ? num(get(fdsc.MissingWidth), 0) : 0;
    var wid;
    var exact = false;
    if (Array.isArray(widths)) {
      var scale = 1;
      if (sub === 'Type3') {
        var fm = get(fd.FontMatrix);
        scale = Array.isArray(fm) ? num(get(fm[0]), 0.001) * 1000 : 1;
      }
      exact = true;
      wid = new Array(256);
      for (var k = 0; k < 256; k++) wid[k] = missing;
      for (var m = 0; m < widths.length; m++) {
        var cc = first + m;
        if (cc >= 0 && cc < 256) wid[cc] = num(get(widths[m]), missing) * scale;
      }
    } else {
      var sw = standardWidths(base, table);
      wid = sw.w;
      exact = sw.exact;
    }
    return {
      kind: 'simple',
      exact: exact,
      noUnicode: false,
      decode: function (bytes, out) {
        var t = '';
        var w = 0;
        var sp = 0;
        var n = bytes.length;
        for (var j = 0; j < n; j++) {
          var b = bytes[j];
          t += table[b];
          w += wid[b];
          if (b === 32) sp++;
        }
        out.text = t;
        out.width = w;
        out.spaces = sp;
        out.count = n;
      }
    };
  }

  return {
    glyphToUnicode: glyphToUnicode,
    baseEncoding: baseEncoding,
    parseCMap: parseCMap,
    standardWidths: standardWidths,
    loadFont: loadFont
  };
});
