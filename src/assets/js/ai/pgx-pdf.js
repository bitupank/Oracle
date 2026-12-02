/* PGX.pdf: a dependency-free PDF text extractor for browsers and Node 22+.
     await PGX.pdf.extract(bytes, { dehyphenate?, maxMs? }) -> { text, pages, title?, warnings: [String] }
   Pages are separated by a form feed (\f) so callers can map text back to page numbers.
   Reads objects by scanning the file (works with damaged or truncated files), Flate/LZW/ASCII85/ASCIIHex/RunLength
   streams with PNG/TIFF predictors, object streams, the page tree, content-stream text operators, simple fonts
   (WinAnsi/MacRoman/Standard/Differences), Type0 fonts with ToUnicode CMaps, and form XObjects.
   Throws Errors with a plain-language message and a .code: not_pdf, too_large, encrypted, corrupt, no_text, timeout.
   Not supported: password-protected files, scanned pages without a text layer (no OCR), vertical writing. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.pdf = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var LIM = { bytes: 60 * 1024 * 1024, pages: 1500, chars: 5000000, stream: 64 * 1024 * 1024, objStm: 64 * 1024 * 1024, objStmTotal: 192 * 1024 * 1024, decodedTotal: 1024 * 1024 * 1024, pageLines: 100000 };
  var MAX_TOKEN = 4096; // longest keyword or name that is kept
  var MAX_STRING = 8 * 1024 * 1024; // longest string literal that is kept

  var MSG = {
    not_pdf: 'This file does not look like a PDF. Check that it is a real PDF file and add it again.',
    too_large: 'This PDF is larger than the 60 MB limit. Split it into smaller files or remove large images, then add it again.',
    too_much: 'This PDF unpacks into far more data than a normal document of its size, so reading it was stopped. Split it into smaller files or remove large images, then add it again.',
    encrypted: 'This PDF is password protected, so its text cannot be read. Open it, save an unprotected copy (for example, print it to a new PDF), and add that copy instead.',
    corrupt: 'This PDF looks damaged or incomplete, so its text could not be read. Open it in a PDF viewer and save a fresh copy, then add that copy.',
    no_text: 'This PDF has no selectable text. It may be a scan. Run OCR on it first (for example in Adobe Acrobat or a free OCR tool), then add the searchable copy.',
    unmapped: 'This PDF has text, but its fonts do not say which characters they contain, so the text cannot be read. Export it again from the original program (use Save as PDF or Print to PDF), or run OCR on it, then add the new copy.',
    timeout: 'Reading this PDF took too long, so it was stopped. Try a smaller file, or split it into parts, and add it again.'
  };
  function fail(code, key) {
    var e = new Error(MSG[key || code]);
    e.code = code;
    return e;
  }

  // ---- byte classes and the object lexer ----
  var WS = new Uint8Array(256);
  [0, 9, 10, 12, 13, 32].forEach(function (c) { WS[c] = 1; });
  var DL = new Uint8Array(256);
  '()<>[]{}/%'.split('').forEach(function (ch) { DL[ch.charCodeAt(0)] = 1; });

  function Ref(n, g) { this.n = n; this.g = g; }
  function Kw(v) { this.v = v; }
  function Stream(dict, start, end, bytes) { this.dict = dict; this.start = start; this.end = end; this.bytes = bytes; }
  Stream.prototype.raw = function () { return this.bytes.subarray(this.start, this.end); };

  function Lexer(b, pos, end, refs) {
    this.b = b;
    this.p = pos || 0;
    this.e = end === undefined ? b.length : end;
    this.refs = !!refs;
  }
  Lexer.prototype.skip = function () {
    var b = this.b;
    var p = this.p;
    var e = this.e;
    while (p < e) {
      var c = b[p];
      if (WS[c]) p++;
      else if (c === 37) { while (p < e && b[p] !== 10 && b[p] !== 13) p++; } else break;
    }
    this.p = p;
  };

  function hexDigit(c) {
    if (c >= 48 && c <= 57) return c - 48;
    if (c >= 65 && c <= 70) return c - 55;
    if (c >= 97 && c <= 102) return c - 87;
    return -1;
  }

  Lexer.prototype.name = function () {
    var b = this.b;
    var p = this.p + 1;
    var e = this.e;
    var s = '';
    while (p < e && !WS[b[p]] && !DL[b[p]]) {
      var c = b[p];
      if (c === 35 && p + 2 < e && hexDigit(b[p + 1]) >= 0 && hexDigit(b[p + 2]) >= 0) {
        if (s.length < MAX_TOKEN) s += String.fromCharCode(hexDigit(b[p + 1]) * 16 + hexDigit(b[p + 2]));
        p += 3;
      } else {
        if (s.length < MAX_TOKEN) s += String.fromCharCode(c);
        p++;
      }
    }
    this.p = p;
    return s;
  };

  Lexer.prototype.litString = function () {
    var b = this.b;
    var p = this.p + 1;
    var e = this.e;
    var depth = 1;
    var out = [];
    // The whole string is read to find where it ends, but only its first MAX_STRING bytes are kept.
    function put(v) { if (out.length < MAX_STRING) out.push(v); }
    while (p < e) {
      var c = b[p++];
      if (c === 92) {
        if (p >= e) break;
        var d = b[p++];
        if (d === 110) put(10);
        else if (d === 114) put(13);
        else if (d === 116) put(9);
        else if (d === 98) put(8);
        else if (d === 102) put(12);
        else if (d >= 48 && d <= 55) {
          var v = d - 48;
          if (p < e && b[p] >= 48 && b[p] <= 55) { v = v * 8 + b[p++] - 48; if (p < e && b[p] >= 48 && b[p] <= 55) v = v * 8 + b[p++] - 48; }
          put(v & 255);
        } else if (d === 13) { if (p < e && b[p] === 10) p++; } else if (d === 10) { /* line continuation */ } else put(d);
      } else if (c === 40) { depth++; put(c); } else if (c === 41) {
        if (--depth === 0) break;
        put(c);
      } else if (c === 13) { if (p < e && b[p] === 10) p++; put(10); } else put(c);
    }
    this.p = p;
    return new Uint8Array(out);
  };

  Lexer.prototype.hexString = function () {
    var b = this.b;
    var p = this.p + 1;
    var e = this.e;
    var out = [];
    var hi = -1;
    while (p < e) {
      var c = b[p++];
      if (c === 62) break;
      var h = hexDigit(c);
      if (h < 0) continue;
      if (hi < 0) hi = h;
      else {
        if (out.length < MAX_STRING) out.push(hi * 16 + h);
        hi = -1;
      }
    }
    if (hi >= 0 && out.length < MAX_STRING) out.push(hi * 16);
    this.p = p;
    return new Uint8Array(out);
  };

  // fast path for plain numbers; returns undefined when the token is not a plain number
  Lexer.prototype.number = function () {
    var b = this.b;
    var p = this.p;
    var e = this.e;
    var sign = 1;
    while (p < e && (b[p] === 45 || b[p] === 43)) { if (b[p] === 45) sign = -1; p++; }
    var v = 0;
    var digits = 0;
    while (p < e && b[p] >= 48 && b[p] <= 57) { v = v * 10 + (b[p] - 48); p++; digits++; }
    if (p < e && b[p] === 46) {
      p++;
      var scale = 0.1;
      while (p < e && b[p] >= 48 && b[p] <= 57) { v += (b[p] - 48) * scale; scale /= 10; p++; digits++; }
    }
    if (!digits || (p < e && !WS[b[p]] && !DL[b[p]])) return undefined;
    this.p = p;
    return v * sign;
  };

  Lexer.prototype.value = function (depth) {
    this.skip();
    var b = this.b;
    if (this.p >= this.e) return undefined;
    var c = b[this.p];
    depth = depth || 0;
    if (c === 47) return this.name();
    if (c === 40) return this.litString();
    if (c === 60) {
      if (b[this.p + 1] === 60) return this.dict(depth + 1);
      return this.hexString();
    }
    if (c === 91) return this.array(depth + 1);
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) { this.p++; return new Kw(String.fromCharCode(c)); }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      var start = this.p;
      var n = this.number();
      if (n !== undefined) {
        if (this.refs && n >= 0 && n % 1 === 0 && c >= 48 && c <= 57) {
          var save = this.p;
          this.skip();
          var g = this.number();
          if (g !== undefined && g >= 0 && g % 1 === 0) {
            this.skip();
            if (b[this.p] === 82 && (this.p + 1 >= this.e || WS[b[this.p + 1]] || DL[b[this.p + 1]])) { this.p++; return new Ref(n, g); }
          }
          this.p = save;
        }
        return n;
      }
      this.p = start;
    }
    var q = this.p;
    var e = this.e;
    while (q < e && !WS[b[q]] && !DL[b[q]]) q++;
    if (q === this.p) q++;
    var w = '';
    var wEnd = Math.min(q, this.p + MAX_TOKEN); // a keyword is a few letters; a run of millions is damage, and is skipped over, not stored
    for (var i = this.p; i < wEnd; i++) w += String.fromCharCode(b[i]);
    this.p = q;
    if (w === 'true') return true;
    if (w === 'false') return false;
    if (w === 'null') return null;
    return new Kw(w);
  };

  Lexer.prototype.array = function (depth) {
    if (depth > 48) throw fail('corrupt');
    this.p++;
    var out = [];
    while (out.length < 3000000) {
      var v = this.value(depth);
      if (v === undefined) break;
      if (v instanceof Kw) {
        if (v.v === ']') break;
        if (v.v === 'endobj' || v.v === 'stream' || v.v === 'endstream') { this.p -= v.v.length; break; }
        continue;
      }
      out.push(v);
    }
    return out;
  };

  Lexer.prototype.dict = function (depth) {
    if (depth > 48) throw fail('corrupt');
    var b = this.b;
    this.p += 2;
    var d = Object.create(null);
    var count = 0;
    while (count++ < 200000) {
      this.skip();
      if (this.p >= this.e) break;
      if (b[this.p] === 62 && b[this.p + 1] === 62) { this.p += 2; break; }
      var k = this.value(depth);
      if (k === undefined) break;
      if (typeof k !== 'string') {
        if (k instanceof Kw && (k.v === 'endobj' || k.v === 'stream' || k.v === 'endstream')) { this.p -= k.v.length; break; }
        continue;
      }
      this.skip();
      if (b[this.p] === 62 && b[this.p + 1] === 62) { d[k] = null; continue; }
      var v = this.value(depth);
      if (v === undefined) break;
      if (v instanceof Kw) {
        if (v.v === 'endobj' || v.v === 'stream' || v.v === 'endstream') { this.p -= v.v.length; break; }
        v = null;
      }
      d[k] = v;
    }
    return d;
  };

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    throw new TypeError('PGX.pdf.extract needs a Uint8Array or ArrayBuffer');
  }

  function latin1(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i += 16384) parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 16384))));
    return parts.join('');
  }

  // ---- stream filters ----
  async function inflate(data, format, maxOut) {
    var chunks = [];
    var total = 0;
    var partial = false;
    try {
      var reader = new Blob([data]).stream().pipeThrough(new DecompressionStream(format)).getReader();
      for (;;) {
        var r = await reader.read();
        if (r.done) break;
        total += r.value.length;
        chunks.push(r.value);
        if (total > maxOut) { partial = true; try { await reader.cancel(); } catch (e) { /* ignore */ } break; }
      }
    } catch (e) { partial = true; }
    var out = new Uint8Array(total);
    var off = 0;
    for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].length; }
    return { data: out, partial: partial };
  }

  function zlibHeaderAt(d, i) {
    return i + 1 < d.length && (d[i] & 15) === 8 && ((d[i] << 8) | d[i + 1]) % 31 === 0;
  }

  async function flate(data, maxOut) {
    var start = 0;
    while (start < 6 && start < data.length && !zlibHeaderAt(data, start)) start++;
    if (start >= 6 || start >= data.length) start = 0;
    var r = await inflate(start ? data.subarray(start) : data, 'deflate', maxOut);
    if (!r.data.length && data.length > 2) {
      var raw = await inflate(data.subarray(zlibHeaderAt(data, start) ? start + 2 : start), 'deflate-raw', maxOut);
      if (raw.data.length) return raw;
    }
    return r;
  }

  // A growable byte buffer with a hard size limit. Every stream decoder writes through it, so a tiny
  // compressed stream can never be expanded into more than `max` bytes (a "decompression bomb").
  function Sink(max, hint) {
    this.a = new Uint8Array(Math.min(max, Math.max(1024, hint || 0)));
    this.n = 0;
    this.max = max;
    this.partial = false;
  }
  Sink.prototype.room = function (k) {
    if (this.n + k <= this.a.length) return true;
    if (this.n + k > this.max) { this.partial = true; return false; }
    var b = new Uint8Array(Math.min(this.max, Math.max(this.a.length * 2, this.n + k)));
    b.set(this.a.subarray(0, this.n));
    this.a = b;
    return true;
  };
  Sink.prototype.push = function (v) {
    if (!this.room(1)) return false;
    this.a[this.n++] = v;
    return true;
  };
  Sink.prototype.result = function () { return { data: this.a.subarray(0, this.n), partial: this.partial }; };

  function ascii85(d, maxOut) {
    var sink = new Sink(maxOut, d.length);
    var tuple = 0;
    var count = 0;
    var i = 0;
    if (d[0] === 60 && d[1] === 126) i = 2;
    for (; i < d.length; i++) {
      var c = d[i];
      if (c === 126) break;
      if (WS[c]) continue;
      if (c === 122 && count === 0) {
        if (!(sink.push(0) && sink.push(0) && sink.push(0) && sink.push(0))) return sink.result();
        continue;
      }
      if (c < 33 || c > 117) continue;
      tuple = tuple * 85 + (c - 33);
      if (++count === 5) {
        if (!(sink.push((tuple >>> 24) & 255) && sink.push((tuple >>> 16) & 255) && sink.push((tuple >>> 8) & 255) && sink.push(tuple & 255))) return sink.result();
        tuple = 0;
        count = 0;
      }
    }
    if (count > 1) {
      for (var k = count; k < 5; k++) tuple = tuple * 85 + 84;
      var four = [(tuple >>> 24) & 255, (tuple >>> 16) & 255, (tuple >>> 8) & 255, tuple & 255];
      for (var j = 0; j < count - 1; j++) sink.push(four[j]);
    }
    return sink.result();
  }

  function asciiHex(d, maxOut) {
    var sink = new Sink(maxOut, d.length >> 1);
    var hi = -1;
    for (var i = 0; i < d.length; i++) {
      var c = d[i];
      if (c === 62) break;
      var h = hexDigit(c);
      if (h < 0) continue;
      if (hi < 0) hi = h;
      else {
        if (!sink.push(hi * 16 + h)) return sink.result();
        hi = -1;
      }
    }
    if (hi >= 0) sink.push(hi * 16);
    return sink.result();
  }

  function runLength(d, maxOut) {
    var sink = new Sink(maxOut, d.length * 2);
    var i = 0;
    while (i < d.length) {
      var n = d[i++];
      if (n === 128) break;
      if (n < 128) {
        for (var k = 0; k <= n && i < d.length; k++) if (!sink.push(d[i++])) return sink.result();
      } else {
        var v = d[i++];
        var run = 257 - n;
        if (!sink.room(run)) return sink.result();
        sink.a.fill(v, sink.n, sink.n + run);
        sink.n += run;
      }
    }
    return sink.result();
  }

  function lzw(data, early, maxOut) {
    early = early === 0 ? 0 : 1;
    var prefix = new Int32Array(4097);
    var suffix = new Uint8Array(4097);
    var len = new Int32Array(4097);
    for (var z = 0; z < 256; z++) len[z] = 1;
    var sink = new Sink(maxOut, data.length * 4);
    var out = sink.a;
    var op = 0;
    var next = 258;
    var bits = 9;
    var buf = 0;
    var nbuf = 0;
    var prev = -1;
    var pos = 0;
    // makes room for n more bytes; false when that would pass the limit
    function room(n) {
      sink.n = op;
      if (!sink.room(n)) return false;
      out = sink.a;
      return true;
    }
    function done() {
      sink.n = op;
      return sink.result();
    }
    for (;;) {
      while (nbuf < bits) {
        if (pos >= data.length) return done();
        buf = (buf << 8) | data[pos++];
        nbuf += 8;
      }
      var code = (buf >> (nbuf - bits)) & ((1 << bits) - 1);
      nbuf -= bits;
      buf &= (1 << nbuf) - 1;
      if (code === 256) { next = 258; bits = 9; prev = -1; continue; }
      if (code === 257) break;
      var l;
      if (code < next && (code < 256 || len[code] > 0)) {
        l = len[code];
        if (!room(l)) return done();
        var c = code;
        var k = op + l - 1;
        while (c >= 258) { out[k--] = suffix[c]; c = prefix[c]; }
        out[k] = c;
      } else if (code === next && prev >= 0) {
        l = len[prev] + 1;
        if (!room(l)) return done();
        var c2 = prev;
        var k2 = op + l - 2;
        while (c2 >= 258) { out[k2--] = suffix[c2]; c2 = prefix[c2]; }
        out[k2] = c2;
        out[op + l - 1] = out[op];
      } else break;
      if (prev >= 0 && next < 4096) {
        prefix[next] = prev;
        suffix[next] = out[op];
        len[next] = len[prev] + 1;
        next++;
      }
      op += l;
      prev = code;
      var n2 = next + early;
      bits = n2 >= 2048 ? 12 : n2 >= 1024 ? 11 : n2 >= 512 ? 10 : 9;
    }
    return done();
  }

  function unpredict(data, parms) {
    var pred = parms && typeof parms.Predictor === 'number' ? parms.Predictor : 1;
    if (pred < 2) return data;
    var colors = typeof parms.Colors === 'number' ? parms.Colors : 1;
    var bpc = typeof parms.BitsPerComponent === 'number' ? parms.BitsPerComponent : 8;
    var cols = typeof parms.Columns === 'number' ? parms.Columns : 1;
    var bpp = Math.max(1, (colors * bpc + 7) >> 3);
    var rowLen = (colors * bpc * cols + 7) >> 3;
    if (rowLen < 1 || rowLen > 1 << 26) return data;
    var i;
    if (pred === 2) {
      if (bpc !== 8) return data;
      var t = new Uint8Array(data);
      for (var r0 = 0; r0 + rowLen <= t.length; r0 += rowLen) for (i = r0 + bpp; i < r0 + rowLen; i++) t[i] = (t[i] + t[i - bpp]) & 255;
      return t;
    }
    var rows = Math.ceil(data.length / (rowLen + 1));
    var out = new Uint8Array(rows * rowLen);
    var prevRow = new Uint8Array(rowLen);
    var cur = new Uint8Array(rowLen);
    var produced = 0;
    for (var r = 0; r < rows; r++) {
      var base = r * (rowLen + 1);
      var ft = data[base];
      var avail = Math.min(rowLen, data.length - base - 1);
      if (avail <= 0) break;
      for (i = 0; i < rowLen; i++) {
        var x = i < avail ? data[base + 1 + i] : 0;
        var a = i >= bpp ? cur[i - bpp] : 0;
        var up = prevRow[i];
        var c = i >= bpp ? prevRow[i - bpp] : 0;
        var v;
        if (ft === 1) v = x + a;
        else if (ft === 2) v = x + up;
        else if (ft === 3) v = x + ((a + up) >> 1);
        else if (ft === 4) {
          var pp = a + up - c;
          var pa = Math.abs(pp - a);
          var pb = Math.abs(pp - up);
          var pc = Math.abs(pp - c);
          v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
        } else v = x;
        cur[i] = v & 255;
      }
      out.set(cur, r * rowLen);
      produced = r * rowLen + avail;
      var tmp = prevRow;
      prevRow = cur;
      cur = tmp;
    }
    return out.subarray(0, Math.min(out.length, Math.max(produced, 0)));
  }

  var IMAGE_FILTERS = { DCTDecode: 1, DCT: 1, JPXDecode: 1, CCITTFaxDecode: 1, CCF: 1, JBIG2Decode: 1 };

  // returns { data, partial, image }
  async function applyFilters(raw, filter, parms, get, maxOut) {
    var list = get(filter);
    if (list == null) return { data: raw, partial: false, image: false };
    if (!Array.isArray(list)) list = [list];
    var plist = get(parms);
    if (!Array.isArray(plist)) plist = [plist];
    var data = raw;
    var partial = false;
    for (var i = 0; i < list.length; i++) {
      var name = get(list[i]);
      var p = get(plist[i]);
      if (!p || typeof p !== 'object' || Array.isArray(p)) p = null;
      if (p) for (var key in p) p[key] = get(p[key]);
      if (name === 'FlateDecode' || name === 'Fl') {
        var r = await flate(data, maxOut);
        data = r.data;
        partial = partial || r.partial;
        if (p) data = unpredict(data, p);
      } else if (name === 'LZWDecode' || name === 'LZW') {
        var lz = lzw(data, p && typeof p.EarlyChange === 'number' ? p.EarlyChange : 1, maxOut);
        data = lz.data;
        partial = partial || lz.partial;
        if (p) data = unpredict(data, p);
      } else if (name === 'ASCII85Decode' || name === 'A85') {
        var a85 = ascii85(data, maxOut);
        data = a85.data;
        partial = partial || a85.partial;
      } else if (name === 'ASCIIHexDecode' || name === 'AHx') {
        var hex = asciiHex(data, maxOut);
        data = hex.data;
        partial = partial || hex.partial;
      } else if (name === 'RunLengthDecode' || name === 'RL') {
        var rl = runLength(data, maxOut);
        data = rl.data;
        partial = partial || rl.partial;
      } else if (name === 'Crypt') continue;
      else if (IMAGE_FILTERS[name]) return { data: null, partial: false, image: true };
      else return { data: null, partial: true, image: false };
    }
    return { data: data, partial: partial, image: false };
  }

  // ---- document model: objects found by scanning the file ----
  function isDict(v) { return v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === null; }

  function textString(bytes) {
    var i;
    var s = '';
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      for (i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      return s;
    }
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      for (i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
      return s;
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3));
    return latin1(bytes);
  }

  function Doc(bytes) {
    this.b = bytes;
    this.s = latin1(bytes);
    this.objs = new Map();
    this.objStms = [];
    this.xrefDicts = [];
    this.trailers = [];
    this.warnings = [];
    this.warned = Object.create(null);
    this.lost = false;
    this.fonts = new Map();
    this.forms = new Map();
    this.sawImage = false;
    this.unmapped = false;
    this.deadline = Infinity;
  }
  Doc.prototype.warn = function (msg) {
    if (!this.warned[msg]) { this.warned[msg] = true; this.warnings.push(msg); }
  };
  Doc.prototype.get = function (v) {
    for (var i = 0; i < 40 && v instanceof Ref; i++) {
      var o = this.objs.get(v.n);
      v = o ? o.v : null;
    }
    return v === undefined || v instanceof Ref ? null : v;
  };

  Doc.prototype.body = function (lx) {
    var b = this.b;
    var v = lx.value(0);
    if (v instanceof Kw) v = null;
    var end = lx.p;
    if (isDict(v)) {
      lx.skip();
      var p = lx.p;
      if (b[p] === 115 && b[p + 1] === 116 && b[p + 2] === 114 && b[p + 3] === 101 && b[p + 4] === 97 && b[p + 5] === 109) {
        var ds = p + 6;
        if (b[ds] === 13 && b[ds + 1] === 10) ds += 2;
        else if (b[ds] === 10 || b[ds] === 13) ds += 1;
        var de = -1;
        var len = v.Length;
        if (typeof len === 'number' && len >= 0 && ds + len <= b.length) {
          var t = ds + len;
          var lim = Math.min(b.length, t + 4);
          while (t < lim && WS[b[t]]) t++;
          if (this.s.startsWith('endstream', t)) de = ds + len;
        }
        if (de < 0) {
          var idx = this.s.indexOf('endstream', ds);
          if (idx < 0) { de = b.length; this.lost = true; } else {
            de = idx;
            if (de > ds && b[de - 1] === 10) de--;
            if (de > ds && b[de - 1] === 13) de--;
          }
          return { v: new Stream(v, ds, de, b), end: idx < 0 ? b.length : idx + 9 };
        }
        return { v: new Stream(v, ds, de, b), end: de + 9 };
      }
    }
    return { v: v, end: end };
  };

  Doc.prototype.scan = function () {
    var s = this.s;
    var b = this.b;
    var n = b.length;
    var p = 0;
    for (;;) {
      var i = s.indexOf('obj', p);
      if (i < 0) break;
      p = i + 3;
      var nc = i + 3 < n ? b[i + 3] : 32;
      if ((nc >= 65 && nc <= 90) || (nc >= 97 && nc <= 122)) continue;
      if (i >= 3 && b[i - 1] === 100 && b[i - 2] === 110 && b[i - 3] === 101) continue;
      var q = i - 1;
      if (q < 0 || !WS[b[q]]) continue;
      while (q >= 0 && WS[b[q]]) q--;
      var genEnd = q;
      while (q >= 0 && b[q] >= 48 && b[q] <= 57) q--;
      if (genEnd - q < 1 || genEnd - q > 5 || q < 0 || !WS[b[q]]) continue;
      while (q >= 0 && WS[b[q]]) q--;
      var numEnd = q;
      while (q >= 0 && b[q] >= 48 && b[q] <= 57) q--;
      if (numEnd - q < 1 || numEnd - q > 9) continue;
      var num = +s.slice(q + 1, numEnd + 1);
      var rec;
      try { rec = this.body(new Lexer(b, i + 3, n, true)); } catch (e) { continue; }
      if (rec.end > p) p = rec.end;
      if (this.objs.size > 2500000) { this.warn('This PDF has an unusually large number of objects; only the first part was read.'); break; }
      this.objs.set(num, { v: rec.v, pos: i });
      if (rec.v instanceof Stream) {
        var ty = rec.v.dict.Type;
        if (ty === 'ObjStm') this.objStms.push({ st: rec.v, pos: i });
        else if (ty === 'XRef') this.xrefDicts.push({ d: rec.v.dict, pos: i });
      }
    }
    var tp = 0;
    for (;;) {
      var ti = s.indexOf('trailer', tp);
      if (ti < 0) break;
      tp = ti + 7;
      try {
        var lx = new Lexer(b, tp, n, true);
        lx.skip();
        if (b[lx.p] === 60) {
          var d = lx.value(0);
          if (isDict(d)) this.trailers.push({ d: d, pos: ti });
        }
      } catch (e2) { /* ignore a damaged trailer */ }
    }
    var eof = s.lastIndexOf('%%EOF');
    if (eof < 0 || eof < n - 2048 || s.lastIndexOf('startxref') < 0) this.lost = true;
  };

  Doc.prototype.isEncrypted = function () {
    var all = this.trailers.concat(this.xrefDicts);
    for (var i = 0; i < all.length; i++) if (all[i].d.Encrypt != null) return true;
    return false;
  };

  Doc.prototype.data = async function (st, maxOut) {
    var self = this;
    if (this.unpacked > LIM.decodedTotal) throw fail('too_much');
    var r = await applyFilters(st.raw(), st.dict.Filter, st.dict.DecodeParms, function (x) { return self.get(x); }, maxOut || LIM.stream);
    if (r.image) { this.sawImage = true; return null; }
    // Everything unpacked from this file, added up: many streams that each stay under their own limit still cannot add up to gigabytes of work.
    if (r.data) {
      this.unpacked = (this.unpacked || 0) + r.data.length;
      if (this.unpacked > LIM.decodedTotal) throw fail('too_much');
    }
    return r.data;
  };

  Doc.prototype.expandObjStms = async function () {
    var budget = LIM.objStmTotal; // all object streams together, so many small compressed streams cannot add up to gigabytes
    for (var i = 0; i < this.objStms.length; i++) {
      if (this.objs.size > 2500000 || budget <= 0) break;
      var os = this.objStms[i];
      var data = await this.data(os.st, Math.min(LIM.objStm, budget));
      if (data) budget -= data.length;
      var n = this.get(os.st.dict.N);
      var first = this.get(os.st.dict.First);
      if (!data || typeof n !== 'number' || typeof first !== 'number') continue;
      var head = new Lexer(data, 0, Math.min(first, data.length), false);
      var pairs = [];
      for (var k = 0; k < n && k < 200000; k++) {
        var on = head.value(0);
        var off = head.value(0);
        if (typeof on !== 'number' || typeof off !== 'number') break;
        pairs.push([on, off]);
      }
      for (var j = 0; j < pairs.length; j++) {
        var cur = this.objs.get(pairs[j][0]);
        if (cur && cur.pos > os.pos) continue;
        try {
          var v = new Lexer(data, first + pairs[j][1], data.length, true).value(0);
          if (v !== undefined && !(v instanceof Kw)) this.objs.set(pairs[j][0], { v: v, pos: os.pos });
        } catch (e) { /* skip a damaged member */ }
      }
    }
  };

  Doc.prototype.trailerValue = function (key) {
    var all = this.trailers.concat(this.xrefDicts).sort(function (a, c) { return c.pos - a.pos; });
    for (var i = 0; i < all.length; i++) if (all[i].d[key] != null) return all[i].d[key];
    return null;
  };

  Doc.prototype.catalog = function () {
    var r = this.get(this.trailerValue('Root'));
    if (isDict(r)) return r;
    var found = null;
    this.objs.forEach(function (o) { if (isDict(o.v) && o.v.Type === 'Catalog') found = o.v; });
    return found;
  };

  Doc.prototype.title = function () {
    var info = this.get(this.trailerValue('Info'));
    var t = isDict(info) ? this.get(info.Title) : null;
    if (t instanceof Uint8Array) {
      var s = textString(t).replace(/[\u0000-\u001f]+/g, ' ').trim();
      if (s && s.toLowerCase() !== 'untitled') return s.slice(0, 300);
    }
    return undefined;
  };

  Doc.prototype.pages = function () {
    var out = [];
    var root = this.catalog();
    var top = root ? this.get(root.Pages) : null;
    if (isDict(top)) {
      var stack = [{ n: top, res: null }];
      var seen = new Set();
      var guard = 0;
      while (stack.length && out.length <= LIM.pages && guard++ < 300000) {
        var it = stack.pop();
        var node = this.get(it.n);
        if (!isDict(node) || seen.has(node)) continue;
        seen.add(node);
        var res = node.Resources !== undefined ? node.Resources : it.res;
        var kids = this.get(node.Kids);
        if (Array.isArray(kids) && node.Type !== 'Page') {
          for (var k = kids.length - 1; k >= 0; k--) stack.push({ n: kids[k], res: res });
        } else out.push({ dict: node, res: res });
      }
    }
    if (!out.length) {
      var nums = [];
      this.objs.forEach(function (o, num) { if (isDict(o.v) && o.v.Type === 'Page') nums.push(num); });
      nums.sort(function (a, c) { return a - c; });
      for (var i = 0; i < nums.length && out.length <= LIM.pages; i++) out.push({ dict: this.objs.get(nums[i]).v, res: null });
      if (out.length) this.warn('The page list in this PDF is damaged, so pages are read in file order.');
    }
    return out;
  };

  Doc.prototype.pageContent = async function (page) {
    var c = this.get(page.dict.Contents);
    var list = Array.isArray(c) ? c : [c];
    var parts = [];
    var total = 0;
    for (var i = 0; i < list.length && i < 4000; i++) {
      var st = this.get(list[i]);
      if (!(st instanceof Stream)) continue;
      var d = await this.data(st);
      if (d && d.length) { parts.push(d); total += d.length + 1; }
    }
    if (parts.length === 1) return parts[0];
    var out = new Uint8Array(total);
    var off = 0;
    for (var j = 0; j < parts.length; j++) { out.set(parts[j], off); off += parts[j].length; out[off++] = 10; }
    return out;
  };

  // ---- content streams: text operators, positions and line assembly ----
  function createInterp(doc) {
    var F = dep('pdf-fonts');
    var ctm = new Float64Array([1, 0, 0, 1, 0, 0]);
    var tm = new Float64Array([1, 0, 0, 1, 0, 0]);
    var tlm = new Float64Array([1, 0, 0, 1, 0, 0]);
    var stack = [];
    var font = null;
    var fs = 0;
    var tcs = 0;
    var tws = 0;
    var th = 1;
    var tl = 0;
    var rise = 0;
    var out = { text: '', width: 0, spaces: 0, count: 0 };
    var lines = [];
    var active = false;
    var lDir = 0;
    var lAc = 0;
    var lFs = 0;
    var lStart = 0;
    var lMax = 0;
    var lParts = [];
    var lSegs = null;
    var lSegStart = 0;
    var lastText = '';
    var lastA0 = 0;
    var lastA1 = 0;
    var lastAc = 0;
    var fontMaps = new Map();
    var formStack = [];
    var fctx = {
      get: function (v) { return doc.get(v); },
      isStream: function (v) { return v instanceof Stream; },
      stream: function (st) { return doc.data(st, 24 * 1024 * 1024).then(function (d) { return d || new Uint8Array(0); }); },
      warn: function (m) { doc.warn(m); }
    };

    function finish() {
      if (!active) return;
      active = false;
      var text;
      var segs = null;
      if (lSegs) {
        lSegs.push({ a0: lSegStart, a1: lMax, t: lParts.join('') });
        segs = lSegs;
        text = segs.map(function (s) { return s.t; }).join(' ');
      } else text = lParts.join('');
      if (lines.length >= LIM.pageLines) {
        doc.warn('Some pages have more separate pieces of text than can be read, so part of their text was skipped.');
        lSegs = null;
        lParts = [];
        return;
      }
      lines.push({ t: text, ac: lAc, fs: lFs, dir: lDir, a0: lStart, a1: lMax, segs: segs });
      lSegs = null;
      lParts = [];
    }

    function emit(text, a0, a1, ac, em, dir, exact) {
      var blank = !/\S/.test(text);
      if (active) {
        var mx = lFs > em ? lFs : em;
        var d = ac - lAc;
        if (dir === lDir && d <= 0.6 * mx && d >= -0.6 * mx) {
          var gap = a0 - lMax;
          if (blank) {
            lParts.push(' ');
            if (a1 > lMax) lMax = a1;
            return;
          }
          // fake bold: the same text drawn again a hair to the side of the previous fragment
          if (text === lastText && Math.abs(a0 - lastA0) < 0.35 * (lastA1 - lastA0) && Math.abs(ac - lastAc) < 0.1 * mx) return;
          if (gap >= -mx) {
            if (exact && gap > 0.8 * mx) {
              if (!lSegs) lSegs = [];
              lSegs.push({ a0: lSegStart, a1: lMax, t: lParts.join('') });
              lParts = [];
              lSegStart = a0;
            } else if (gap > (exact ? 0.15 : 0.45) * mx) lParts.push(' ');
            lParts.push(text);
            if (a1 > lMax) lMax = a1;
            if (em > lFs) lFs = em;
            lastText = text;
            lastA0 = a0;
            lastA1 = a1;
            lastAc = ac;
            return;
          }
        }
        finish();
      }
      if (blank) return;
      active = true;
      lDir = dir;
      lAc = ac;
      lFs = em;
      lStart = a0;
      lMax = a1;
      lParts = [text];
      lSegs = null;
      lSegStart = a0;
      lastText = text;
      lastA0 = a0;
      lastA1 = a1;
      lastAc = ac;
    }

    function show(bytes) {
      if (!font) return;
      font.decode(bytes, out);
      var adv = ((out.width / 1000) * fs + tcs * out.count + tws * out.spaces) * th;
      var text = out.text;
      if (text) {
        var a = tm[0] * ctm[0] + tm[1] * ctm[2];
        var b = tm[0] * ctm[1] + tm[1] * ctm[3];
        var c = tm[2] * ctm[0] + tm[3] * ctm[2];
        var d = tm[2] * ctm[1] + tm[3] * ctm[3];
        var e = tm[4] * ctm[0] + tm[5] * ctm[2] + ctm[4];
        var f = tm[4] * ctm[1] + tm[5] * ctm[3] + ctm[5];
        if (rise) { e += c * rise; f += d * rise; }
        var em = Math.abs(fs) * Math.sqrt(c * c + d * d);
        if (!(em > 0.01)) em = 1;
        var x1 = e + adv * a;
        var y1 = f + adv * b;
        var dir = Math.abs(a) >= Math.abs(b) ? (a >= 0 ? 0 : 2) : b >= 0 ? 1 : 3;
        if (dir === 0) emit(text, e, x1, f, em, 0, font.exact);
        else if (dir === 1) emit(text, f, y1, -e, em, 1, font.exact);
        else if (dir === 2) emit(text, -e, -x1, -f, em, 2, font.exact);
        else emit(text, -f, -y1, e, em, 3, font.exact);
        if (font.noUnicode) {
          doc.unmapped = true;
          doc.warn('Some text uses a font without a Unicode table and could not be read.');
        }
      }
      tm[4] += adv * tm[0];
      tm[5] += adv * tm[1];
    }

    function showArray(arr) {
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (typeof it === 'number') {
          var tx = (-it / 1000) * fs * th;
          tm[4] += tx * tm[0];
          tm[5] += tx * tm[1];
        } else if (it instanceof Uint8Array) show(it);
      }
    }

    function td(tx, ty) {
      tlm[4] = tx * tlm[0] + ty * tlm[2] + tlm[4];
      tlm[5] = tx * tlm[1] + ty * tlm[3] + tlm[5];
      tm.set(tlm);
    }

    function concat(m) {
      var a = m[0] * ctm[0] + m[1] * ctm[2];
      var b = m[0] * ctm[1] + m[1] * ctm[3];
      var c = m[2] * ctm[0] + m[3] * ctm[2];
      var d = m[2] * ctm[1] + m[3] * ctm[3];
      var e = m[4] * ctm[0] + m[5] * ctm[2] + ctm[4];
      var f = m[4] * ctm[1] + m[5] * ctm[3] + ctm[5];
      ctm[0] = a; ctm[1] = b; ctm[2] = c; ctm[3] = d; ctm[4] = e; ctm[5] = f;
    }

    function save() {
      if (stack.length < 256) stack.push([new Float64Array(ctm), font, fs, tcs, tws, th, tl, rise]);
    }
    function restore() {
      var s = stack.pop();
      if (!s) return;
      ctm.set(s[0]);
      font = s[1]; fs = s[2]; tcs = s[3]; tws = s[4]; th = s[5]; tl = s[6]; rise = s[7];
    }

    async function loadEntry(ent) {
      var key = ent instanceof Ref ? ent.n : doc.get(ent);
      if (doc.fonts.has(key)) return doc.fonts.get(key);
      var fd = doc.get(ent);
      var f = null;
      if (isDict(fd)) {
        try { f = await F.loadFont(fd, fctx); } catch (e) { doc.warn('A font in this PDF could not be read.'); }
      }
      doc.fonts.set(key, f);
      return f;
    }

    async function fontMap(res) {
      var r = doc.get(res);
      if (!isDict(r)) return new Map();
      if (fontMaps.has(r)) return fontMaps.get(r);
      var m = new Map();
      var fd = doc.get(r.Font);
      if (isDict(fd)) {
        var names = Object.keys(fd);
        for (var i = 0; i < names.length && i < 2000; i++) {
          var f = await loadEntry(fd[names[i]]);
          if (f) m.set(names[i], f);
        }
      }
      fontMaps.set(r, m);
      return m;
    }

    function skipInline(lx) {
      var b = lx.b;
      for (var g = 0; g < 200; g++) {
        var t = lx.value(0);
        if (t === undefined || (t instanceof Kw && t.v === 'ID')) break;
      }
      var p = lx.p;
      if (p < b.length && WS[b[p]]) p++;
      var e = b.length;
      for (var i = p; i + 1 < e; i++) {
        if (b[i] === 69 && b[i + 1] === 73 && (i === p || WS[b[i - 1]]) && (i + 2 >= e || WS[b[i + 2]])) {
          var ok = true;
          for (var k = i + 2; k < Math.min(e, i + 12); k++) if (b[k] > 127 || (b[k] < 32 && !WS[b[k]])) { ok = false; break; }
          if (ok) { lx.p = i + 2; return; }
        }
      }
      lx.p = e;
      doc.sawImage = true;
    }

    async function doXObject(name, res, depth) {
      if (depth > 6 || typeof name !== 'string') return;
      var r = doc.get(res);
      var xo = isDict(r) ? doc.get(r.XObject) : null;
      var st = isDict(xo) ? doc.get(xo[name]) : null;
      if (!(st instanceof Stream)) return;
      var sub = st.dict.Subtype;
      if (sub === 'Image') { doc.sawImage = true; return; }
      if (sub !== 'Form' || formStack.indexOf(st) >= 0) return;
      var data = doc.forms.get(st);
      if (!data) {
        data = await doc.data(st);
        if (!data) return;
        if (data.length < 4000000 && doc.forms.size < 300) doc.forms.set(st, data);
      }
      var m = doc.get(st.dict.Matrix);
      save();
      if (Array.isArray(m) && m.length >= 6) {
        var mm = new Float64Array(6);
        for (var i = 0; i < 6; i++) mm[i] = typeof doc.get(m[i]) === 'number' ? doc.get(m[i]) : (i === 0 || i === 3 ? 1 : 0);
        concat(mm);
      }
      formStack.push(st);
      try { await run(data, st.dict.Resources !== undefined ? st.dict.Resources : res, depth + 1); } finally {
        formStack.pop();
        restore();
      }
    }

    async function run(b, res, depth) {
      var fonts = await fontMap(res);
      var lx = new Lexer(b, 0, b.length, false);
      var ops = [];
      var n = 0;
      var ticks = 0;
      while (true) {
        if ((++ticks & 0x3fff) === 0 && Date.now() > doc.deadline) throw new Error('time');
        lx.skip();
        if (lx.p >= lx.e) break;
        var c = b[lx.p];
        var v;
        if ((c >= 48 && c <= 57) || c === 45 || c === 43 || c === 46) {
          v = lx.number();
          if (v !== undefined) {
            if (n < 64) ops[n++] = v;
            continue;
          }
        }
        v = lx.value(0);
        if (v === undefined) break;
        if (!(v instanceof Kw)) {
          if (n < 64) ops[n++] = v;
          continue;
        }
        switch (v.v) {
          case 'Tj':
            if (ops[n - 1] instanceof Uint8Array) show(ops[n - 1]);
            break;
          case 'TJ':
            if (Array.isArray(ops[n - 1])) showArray(ops[n - 1]);
            break;
          case "'":
            td(0, -tl);
            if (ops[n - 1] instanceof Uint8Array) show(ops[n - 1]);
            break;
          case '"':
            if (typeof ops[n - 3] === 'number') tws = ops[n - 3];
            if (typeof ops[n - 2] === 'number') tcs = ops[n - 2];
            td(0, -tl);
            if (ops[n - 1] instanceof Uint8Array) show(ops[n - 1]);
            break;
          case 'Td':
            if (n >= 2 && typeof ops[n - 2] === 'number' && typeof ops[n - 1] === 'number') td(ops[n - 2], ops[n - 1]);
            break;
          case 'TD':
            if (n >= 2 && typeof ops[n - 1] === 'number') { tl = -ops[n - 1]; td(ops[n - 2], ops[n - 1]); }
            break;
          case 'T*':
            td(0, -tl);
            break;
          case 'Tm':
            if (n >= 6) for (var i = 0; i < 6; i++) { tm[i] = +ops[n - 6 + i] || 0; tlm[i] = tm[i]; }
            break;
          case 'BT':
            tm.set([1, 0, 0, 1, 0, 0]);
            tlm.set(tm);
            break;
          case 'Tf':
            if (n >= 2) {
              font = fonts.get(ops[n - 2]) || null;
              fs = typeof ops[n - 1] === 'number' ? ops[n - 1] : 0;
            }
            break;
          case 'Tc': if (typeof ops[n - 1] === 'number') tcs = ops[n - 1]; break;
          case 'Tw': if (typeof ops[n - 1] === 'number') tws = ops[n - 1]; break;
          case 'Tz': if (typeof ops[n - 1] === 'number') th = ops[n - 1] / 100; break;
          case 'TL': if (typeof ops[n - 1] === 'number') tl = ops[n - 1]; break;
          case 'Ts': if (typeof ops[n - 1] === 'number') rise = ops[n - 1]; break;
          case 'cm':
            if (n >= 6) concat(ops.slice(n - 6, n).map(function (x) { return +x || 0; }));
            break;
          case 'q': save(); break;
          case 'Q': restore(); break;
          case 'Do': await doXObject(ops[n - 1], res, depth); break;
          case 'BI': skipInline(lx); break;
          default: break;
        }
        n = 0;
      }
    }

    return {
      runPage: async function (bytes, res) {
        ctm.set([1, 0, 0, 1, 0, 0]);
        tm.set(ctm);
        tlm.set(ctm);
        stack.length = 0;
        font = null; fs = 0; tcs = 0; tws = 0; th = 1; tl = 0; rise = 0;
        active = false;
        lines = [];
        lSegs = null;
        await run(bytes, res, 0);
        finish();
        var got = lines;
        lines = [];
        return got;
      }
    };
  }

  // ---- page text ----
  function tidy(s) { return s.replace(/[ \t\u00a0]+/g, ' ').trim(); }

  // a line is part of a table when a gap on it lines up with a gap on a nearby line
  function markTables(L) {
    for (var i = 0; i < L.length; i++) {
      var ln = L[i];
      if (!ln.segs || ln.segs.length < 2) continue;
      var tol = 0.08 * ln.fs;
      for (var d = -2; d <= 2 && !ln.tab; d++) {
        var nb = d ? L[i + d] : null;
        if (!nb || !nb.segs || nb.dir !== ln.dir) continue;
        for (var k = 1; k < ln.segs.length && !ln.tab; k++) {
          var s = ln.segs[k];
          for (var m = 0; m < nb.segs.length; m++) {
            var o = nb.segs[m];
            if (Math.abs(s.a0 - o.a0) <= tol || Math.abs(s.a1 - o.a1) <= tol || Math.abs(s.a0 + s.a1 - o.a0 - o.a1) <= 2 * tol) { ln.tab = true; break; }
          }
        }
      }
    }
  }

  // bullets and list numbers sit in their own column, but that column is not a table
  var MARKER = /^(?:[\u2022\u2023\u25e6\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1\u00b7\u2043*+>\-\u2013\u2014]|\(?[0-9]{1,3}(?:\.[0-9]{1,3}){0,4}[.)]?|\(?[A-Za-z][.)]|\(?(?:[ivxlcdm]{1,5}|[IVXLCDM]{1,5})[.)])$/;

  function assemble(lines, opts) {
    var L = [];
    var i;
    for (i = 0; i < lines.length; i++) {
      var t0 = tidy(lines[i].t);
      if (t0) { lines[i].text = t0; L.push(lines[i]); }
    }
    markTables(L);
    for (i = 0; i < L.length; i++) {
      var ln = L[i];
      if (!ln.tab) continue;
      var cells = ln.segs.map(function (s) { return tidy(s.t); }).filter(Boolean);
      if (cells.length > 1 && MARKER.test(cells[0])) cells.splice(0, 2, cells[0] + ' ' + cells[1]);
      if (cells.length > 1) ln.cells = cells;
      else { ln.tab = false; ln.text = cells[0] || ln.text; }
    }
    var parts = [];
    for (i = 0; i < L.length; i++) {
      var cur = L[i];
      var text = cur.tab ? cur.cells.join(' | ') : cur.text;
      if (i > 0) {
        var pv = L[i - 1];
        var em = Math.min(pv.fs, cur.fs) || 10;
        var pitch = pv.ac - cur.ac;
        var sep = '\n';
        if (pv.dir !== cur.dir || pitch < -0.6 * em || Math.max(pv.fs, cur.fs) / em > 1.25) sep = '\n\n';
        else if (pv.tab && cur.tab) { if (pitch > 3.5 * em) sep = '\n\n'; } else if (pitch > 1.7 * em) sep = '\n\n';
        var prev = parts[parts.length - 1];
        if (sep === '\n' && opts.dehyphenate && /[a-z\u00df-\u024f]-$/.test(prev) && /^[a-z\u00df-\u024f]/.test(text)) {
          parts[parts.length - 1] = prev.slice(0, -1);
          parts.push(text);
          continue;
        }
        parts.push(sep);
      }
      parts.push(text);
    }
    return parts.join('');
  }

  var LIGATURES = { '\ufb00': 'ff', '\ufb01': 'fi', '\ufb02': 'fl', '\ufb03': 'ffi', '\ufb04': 'ffl', '\ufb05': 'st', '\ufb06': 'st' };

  function cleanPage(s) {
    s = s.replace(/\u00ad\n(?=\S)/g, '')
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\u2060\ufeff\ufffe\uffff]/g, '')
      .replace(/[\ufb00-\ufb06]/g, function (m) { return LIGATURES[m]; })
      .replace(/[\t\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
      .replace(/\u0e4d([\u0e48-\u0e4b])\u0e32/g, '$1\u0e33')
      .replace(/\u0e4d\u0e32/g, '\u0e33');
    s = s.normalize('NFC').replace(/[\u2e80-\u2eff\u2f00-\u2fdf]+/g, function (m) { return m.normalize('NFKC'); });
    return s.replace(/ {2,}/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function yieldNow() {
    return typeof setTimeout === 'function' ? new Promise(function (r) { setTimeout(r, 0); }) : Promise.resolve();
  }

  async function extract(input, opts) {
    opts = opts || {};
    var bytes = toBytes(input);
    if (bytes.length > LIM.bytes) throw fail('too_large');
    if (bytes.length < 8 || latin1(bytes.subarray(0, Math.min(bytes.length, 1100))).indexOf('%PDF-') < 0) throw fail('not_pdf');
    var doc = new Doc(bytes);
    doc.scan();
    if (!doc.objs.size) throw fail('corrupt');
    if (doc.isEncrypted()) throw fail('encrypted');
    await doc.expandObjStms();
    var pages = doc.pages();
    if (!pages.length) throw fail('corrupt');
    if (pages.length > LIM.pages) {
      pages.length = LIM.pages;
      doc.warn('Only the first ' + LIM.pages + ' pages were read because the file has more pages than the limit.');
    }
    var interp = createInterp(doc);
    var deadline = Date.now() + (opts.maxMs || 120000);
    doc.deadline = deadline;
    var texts = [];
    var chars = 0;
    var timedOut = false;
    for (var i = 0; i < pages.length; i++) {
      if (Date.now() > deadline) { timedOut = true; doc.warn('Reading stopped after page ' + i + ' because it took too long.'); break; }
      var t = '';
      try {
        var content = await doc.pageContent(pages[i]);
        t = cleanPage(assemble(await interp.runPage(content, pages[i].res), opts));
      } catch (e) {
        if (e && e.code === 'too_much') throw e; // the whole file is too much, not just this page
        if (e && e.message === 'time') timedOut = true;
        doc.warn('Page ' + (i + 1) + ' could not be read completely.');
      }
      texts.push(t);
      chars += t.length;
      if (chars > LIM.chars) {
        doc.warn('The text limit was reached after page ' + (i + 1) + ', so the rest of the file was skipped.');
        break;
      }
      if (i % 25 === 24) await yieldNow();
    }
    var text = texts.join('\f');
    if (text.replace(/[\s\f]+/g, '').length < 3) {
      if (timedOut) throw fail('timeout');
      if (doc.unmapped) throw fail('no_text', 'unmapped');
      throw fail(doc.lost ? 'corrupt' : 'no_text');
    }
    if (doc.lost) doc.warn('This PDF looks incomplete or damaged, so only the text that could be read is included.');
    var res = { text: text, pages: pages.length, warnings: doc.warnings };
    var title = doc.title();
    if (title) res.title = title;
    return res;
  }

  // The decoders return { data, partial } and stop at a size limit. _filters keeps the plain "bytes in, bytes out" shape for tests;
  // _limited shows the limit at work.
  return {
    extract: extract,
    limits: LIM,
    _filters: {
      ascii85: function (d, max) { return ascii85(d, max || LIM.stream).data; },
      asciiHex: function (d, max) { return asciiHex(d, max || LIM.stream).data; },
      runLength: function (d, max) { return runLength(d, max || LIM.stream).data; },
      lzw: function (d, early, max) { return lzw(d, early, max || LIM.stream).data; },
      unpredict: unpredict,
      flate: flate
    },
    _limited: { ascii85: ascii85, asciiHex: asciiHex, runLength: runLength, lzw: lzw }
  };
});
