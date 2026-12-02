/* PGX.extract: one entry point from raw bytes to clean text and searchable chunks.
     await PGX.extract.fromBytes(bytes, { name, mime, url }) -> { kind, title, text, meta }
     PGX.extract.toChunks(sourceId, extracted, { size, overlap }) -> [{ id, sourceId, ord, text, heading?, page? }]
     await PGX.extract.hash(text) -> sha256 hex of the text
   Needs PGX.text and PGX.chunk; PGX.pdf, PGX.office and PGX.zip are only needed for those file types.
   Error messages are plain language and say what to do next. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.extract = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var MESSAGES = {
    zip: 'This ZIP archive does not contain a Word, PowerPoint or Excel file. Unzip it and add the files inside one by one.',
    image: 'This file is an image, and images are not supported yet. Add a text, PDF or Office version of the same content instead.',
    legacy: 'Old Office files (.doc, .xls, .ppt) are not supported. Open the file in Office, save a copy as .docx, .xlsx or .pptx, and add that copy.',
    binary: 'This file type is not supported. Add a PDF, a Word, PowerPoint or Excel file, a web page, or a text, Markdown, CSV, JSON, XML or subtitle file.',
    empty: 'No readable text was found in this file. If it is a web page that needs JavaScript or a login to show its content, copy the text or use the clipper instead.'
  };

  function problem(key, code) {
    var e = new Error(MESSAGES[key]);
    e.code = code || key;
    return e;
  }

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (data && data.buffer instanceof ArrayBuffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (typeof data === 'string') return new TextEncoder().encode(data);
    throw new TypeError('PGX.extract.fromBytes needs a Uint8Array, ArrayBuffer or string');
  }

  function nameFromUrl(url) {
    if (!url) return '';
    try {
      var path = new URL(url).pathname;
      var last = path.slice(path.lastIndexOf('/') + 1);
      return decodeURIComponent(last);
    } catch (e) { return ''; }
  }

  function fileTitle(name) {
    var base = String(name || '').split(/[\\/]/).pop().replace(/\.[A-Za-z0-9]{1,6}$/, '').replace(/[_]+/g, ' ').trim();
    return base.slice(0, 200);
  }

  function headingTitle(text) {
    var m = /^#{1,3}[ \t]+(.+)$/m.exec(text.slice(0, 4000));
    return m ? m[1].replace(/[ \t]+#+$/, '').trim().slice(0, 200) : '';
  }

  async function fromBytes(input, opts) {
    opts = opts || {};
    var T = dep('text');
    var b = toBytes(input);
    var name = opts.name || nameFromUrl(opts.url);
    var kind = T.detectKind(name, opts.mime, b);
    var text = '';
    var title = '';
    var meta = {};
    var r;
    switch (kind) {
      case 'html':
        r = T.htmlToText(T.decodeBytes(b, opts.mime), { baseUrl: opts.url });
        text = r.text;
        title = r.title;
        meta = { description: r.description, lang: r.lang, links: r.links };
        break;
      case 'pdf':
        r = await dep('pdf').extract(b);
        text = r.text;
        title = r.title || '';
        meta = { pages: r.pages, warnings: r.warnings };
        break;
      case 'docx':
      case 'pptx':
      case 'xlsx':
        r = await dep('office')[kind](b);
        text = r.text;
        title = r.title || '';
        meta = r.meta || {};
        break;
      case 'csv': text = T.csvToText(T.decodeBytes(b, opts.mime)); break;
      case 'json': text = T.jsonToText(T.decodeBytes(b, opts.mime)); break;
      case 'xml': text = T.xmlToText(T.decodeBytes(b, opts.mime)); break;
      case 'vtt':
      case 'srt': text = T.subtitlesToText(T.decodeBytes(b, opts.mime)); break;
      case 'md': text = T.markdownToText(T.decodeBytes(b, opts.mime)); break;
      case 'txt': text = T.cleanText(T.decodeBytes(b, opts.mime)); break;
      case 'zip': throw problem('zip', 'unsupported');
      case 'image': throw problem('image', 'unsupported');
      default:
        if (/\.(doc|xls|ppt)$/i.test(name || '') || (b.length > 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0)) throw problem('legacy', 'unsupported');
        throw problem('binary', 'unsupported');
    }
    if (!/\S/.test(text)) throw problem('empty', 'no_text');
    title = (title || headingTitle(text) || fileTitle(name) || '').trim();
    meta.bytes = b.length;
    meta.chars = text.length;
    if (name) meta.name = name;
    if (opts.mime) meta.mime = String(opts.mime).split(';')[0].trim();
    return { kind: kind, title: title, text: text, meta: meta };
  }

  function toChunks(sourceId, extracted, opts) {
    var pieces = dep('chunk').split(extracted.text, opts);
    var fallback = extracted.title ? String(extracted.title).slice(0, 200) : '';
    return pieces.map(function (p) {
      var c = { id: sourceId + ':' + p.ord, sourceId: sourceId, ord: p.ord, text: p.text };
      var heading = p.heading || fallback;
      if (heading) c.heading = heading;
      if (p.page) c.page = p.page;
      return c;
    });
  }

  async function hash(text) {
    var subtle = (root.crypto && root.crypto.subtle) || (typeof crypto !== 'undefined' && crypto.subtle);
    if (!subtle) throw new Error('This browser cannot compute checksums (it needs a secure page, https or localhost).');
    var digest = await subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    var bytes = new Uint8Array(digest);
    var hex = '';
    for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return hex;
  }

  return { fromBytes: fromBytes, toChunks: toChunks, hash: hash, nameFromUrl: nameFromUrl };
});
