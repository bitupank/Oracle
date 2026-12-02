/* PGX.zip: a small ZIP reader and writer that runs in browsers and in Node 22+ with no dependencies.
   Uses the standard CompressionStream and DecompressionStream ('deflate-raw'). Not for ZIP64 archives.
     await PGX.zip.read(bytes, { only, maxEntry, maxTotal, maxEntries }) -> Map(name -> Uint8Array)
     PGX.zip.list(bytes) -> [{ name, size, compressedSize, method, dir }]
     await PGX.zip.write([{ name, data: Uint8Array|string, compress?: boolean, date?: Date }]) -> Uint8Array
     PGX.zip.crc32(bytes) -> number */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.zip = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  var LIMITS = { maxEntry: 64 * 1024 * 1024, maxTotal: 256 * 1024 * 1024, maxEntries: 20000 };

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function toBytes(data) {
    if (typeof data === 'string') return new TextEncoder().encode(data);
    if (data instanceof Uint8Array) return data;
    if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    throw new TypeError('zip: data must be a string, Uint8Array or ArrayBuffer');
  }

  async function pipeBytes(bytes, transform, maxOut) {
    var stream = new Blob([bytes]).stream().pipeThrough(transform);
    var reader = stream.getReader();
    var chunks = [];
    var total = 0;
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      total += r.value.length;
      if (maxOut && total > maxOut) {
        try { await reader.cancel(); } catch (e) { /* ignore */ }
        throw new Error('zip: entry is larger than the allowed ' + maxOut + ' bytes');
      }
      chunks.push(r.value);
    }
    var out = new Uint8Array(total);
    var off = 0;
    for (var i = 0; i < chunks.length; i++) {
      out.set(chunks[i], off);
      off += chunks[i].length;
    }
    return out;
  }

  function inflateRaw(bytes, maxOut) {
    if (typeof DecompressionStream === 'undefined') throw new Error('zip: this environment has no DecompressionStream');
    return pipeBytes(bytes, new DecompressionStream('deflate-raw'), maxOut);
  }
  function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined') throw new Error('zip: this environment has no CompressionStream');
    return pipeBytes(bytes, new CompressionStream('deflate-raw'), 0);
  }

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  function decodeName(bytes, utf8) {
    try { return new TextDecoder(utf8 ? 'utf-8' : 'utf-8', { fatal: true }).decode(bytes); } catch (e) {
      var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return s;
    }
  }

  function readDirectory(bytes) {
    bytes = toBytes(bytes);
    if (bytes.length < 22) throw new Error('zip: file is too small to be a ZIP archive');
    var eocd = -1;
    var min = Math.max(0, bytes.length - 22 - 65535);
    for (var i = bytes.length - 22; i >= min; i--) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip: not a ZIP archive (no end-of-central-directory record)');
    var count = u16(bytes, eocd + 10);
    var cdSize = u32(bytes, eocd + 12);
    var cdOff = u32(bytes, eocd + 16);
    if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) throw new Error('zip: ZIP64 archives are not supported');
    if (cdOff + cdSize > bytes.length) throw new Error('zip: the central directory points outside the file');
    var entries = [];
    var p = cdOff;
    for (var n = 0; n < count; n++) {
      if (p + 46 > bytes.length || u32(bytes, p) !== 0x02014b50) throw new Error('zip: corrupt central directory');
      var flags = u16(bytes, p + 8);
      var method = u16(bytes, p + 10);
      var csize = u32(bytes, p + 20);
      var size = u32(bytes, p + 24);
      var nlen = u16(bytes, p + 28);
      var elen = u16(bytes, p + 30);
      var clen = u16(bytes, p + 32);
      var local = u32(bytes, p + 42);
      if (csize === 0xffffffff || size === 0xffffffff) throw new Error('zip: ZIP64 entries are not supported');
      var name = decodeName(bytes.subarray(p + 46, p + 46 + nlen), (flags & 0x800) !== 0);
      entries.push({ name: name, method: method, compressedSize: csize, size: size, local: local, flags: flags, dir: /\/$/.test(name), crc: u32(bytes, p + 16) });
      p += 46 + nlen + elen + clen;
    }
    return entries;
  }

  function list(bytes) {
    return readDirectory(bytes).map(function (e) {
      return { name: e.name, size: e.size, compressedSize: e.compressedSize, method: e.method, dir: e.dir };
    });
  }

  async function read(bytes, opts) {
    opts = opts || {};
    bytes = toBytes(bytes);
    var maxEntry = opts.maxEntry || LIMITS.maxEntry;
    var maxTotal = opts.maxTotal || LIMITS.maxTotal;
    var maxEntries = opts.maxEntries || LIMITS.maxEntries;
    var entries = readDirectory(bytes);
    if (entries.length > maxEntries) throw new Error('zip: too many entries (' + entries.length + ')');
    var out = new Map();
    var total = 0;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.dir) continue;
      if (e.flags & 1) throw new Error('zip: encrypted entries are not supported');
      if (opts.only && !opts.only(e.name)) continue;
      if (e.size > maxEntry) throw new Error('zip: entry "' + e.name + '" is larger than the allowed size');
      total += e.size;
      if (total > maxTotal) throw new Error('zip: the archive expands to more than the allowed size');
      var lo = e.local;
      if (lo + 30 > bytes.length || u32(bytes, lo) !== 0x04034b50) throw new Error('zip: corrupt local header for "' + e.name + '"');
      var start = lo + 30 + u16(bytes, lo + 26) + u16(bytes, lo + 28);
      var raw = bytes.subarray(start, start + e.compressedSize);
      if (raw.length !== e.compressedSize) throw new Error('zip: truncated data for "' + e.name + '"');
      var data;
      if (e.method === 0) data = raw.slice();
      else if (e.method === 8) data = await inflateRaw(raw, maxEntry);
      else throw new Error('zip: unsupported compression method ' + e.method + ' for "' + e.name + '"');
      if (data.length !== e.size) throw new Error('zip: size mismatch for "' + e.name + '"');
      out.set(e.name, data);
    }
    return out;
  }

  function dosDateTime(d) {
    d = d instanceof Date ? d : new Date(1980, 0, 1);
    var y = Math.max(1980, d.getFullYear());
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var date = ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time & 0xffff, date: date & 0xffff };
  }

  async function write(entries, opts) {
    opts = opts || {};
    var enc = new TextEncoder();
    var parts = [];
    var central = [];
    var offset = 0;
    function push(b) { parts.push(b); offset += b.length; }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var name = String(e.name).replace(/^\/+/, '');
      var nameBytes = enc.encode(name);
      var data = toBytes(e.data == null ? '' : e.data);
      var crc = crc32(data);
      var method = 0;
      var body = data;
      var wantCompress = e.compress !== undefined ? e.compress : opts.compress !== false;
      if (wantCompress && data.length > 64) {
        var z = await deflateRaw(data);
        if (z.length < data.length) { body = z; method = 8; }
      }
      var dt = dosDateTime(e.date || opts.date);
      var head = new Uint8Array(30);
      var hv = new DataView(head.buffer);
      hv.setUint32(0, 0x04034b50, true);
      hv.setUint16(4, 20, true);
      hv.setUint16(6, 0x800, true);
      hv.setUint16(8, method, true);
      hv.setUint16(10, dt.time, true);
      hv.setUint16(12, dt.date, true);
      hv.setUint32(14, crc, true);
      hv.setUint32(18, body.length, true);
      hv.setUint32(22, data.length, true);
      hv.setUint16(26, nameBytes.length, true);
      hv.setUint16(28, 0, true);
      var localOffset = offset;
      push(head);
      push(nameBytes);
      push(body);
      var ch = new Uint8Array(46);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, e.mode ? (3 << 8) | 20 : 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, dt.time, true);
      cv.setUint16(14, dt.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, body.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      if (e.mode) cv.setUint32(38, ((e.mode & 0xffff) << 16) >>> 0, true);
      cv.setUint32(42, localOffset, true);
      central.push(ch, nameBytes);
    }
    var cdStart = offset;
    for (var c = 0; c < central.length; c++) push(central[c]);
    var cdSize = offset - cdStart;
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdStart, true);
    push(end);
    var out = new Uint8Array(offset);
    var o = 0;
    for (var k = 0; k < parts.length; k++) { out.set(parts[k], o); o += parts[k].length; }
    return out;
  }

  return { read: read, list: list, write: write, crc32: crc32, limits: LIMITS };
});
