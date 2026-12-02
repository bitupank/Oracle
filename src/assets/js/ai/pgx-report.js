/* PGX.report: builds the downloadable report files for the Oracle. Runs in browsers and in Node 22+.
     await PGX.report.build(format, report) -> { bytes: Uint8Array, mime, filename }
       format: 'md' | 'html' | 'docx' | 'txt' | 'json'
       report: { title, subtitle?, createdAt (ISO string, shown as written; a Date also works), author?, markdown (the body),
                 sources: [{ n, title, url?, kind?, note? }], meta: { model?, provider?, mode?, asOf? },
                 messages?: [{ role, content, at? }], includeConversation?: boolean }
     PGX.report.filename(format, report) -> 'kebab-title-YYYY-MM-DD.ext' (ASCII only, at most 80 characters)
     PGX.report.localIso(date?) -> ISO time with the local offset, e.g. 2026-12-02T00:34:16+05:30
   Citation markers [n] in the body link to the matching source (n) in html and docx.
   The html and docx builders live in pgx-report-html.js and pgx-report-docx.js (PGX['report-html'] and
   PGX['report-docx']); this file prepares one normalised "doc" for them: { title, subtitle, author, createdAt,
   dateText, dateIso, meta, metaLines:[[label,value]], notice, markdown, sources:[{n,title,url,kind,note}],
   messages:[{role,label,content,at,atIso}]|null }. Source urls are kept only when they are http(s).
   Browser load order: pgx-zip.js, pgx-md.js, pgx-report-docx.js, pgx-report-html.js, pgx-report.js. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.report = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var NOTICE = 'AI-generated; check the cited pages.';
  var NOTICE_PLAIN = 'Check the cited pages before you rely on it.';
  // Reports written by hand, or digests made without an AI, must not claim to be AI-generated.
  function isPlain(report, meta) {
    return report.aiGenerated === false || /\b(no ai|without ai|by hand|written|manual)\b/i.test(String((meta && meta.mode) || ''));
  }
  var MIME = {
    md: 'text/markdown;charset=utf-8',
    html: 'text/html;charset=utf-8',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    txt: 'text/plain;charset=utf-8',
    json: 'application/json'
  };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MAX = { title: 200, subtitle: 400, line: 160, srcTitle: 300, srcNote: 800, sources: 500, messages: 500, markdown: 5 * 1024 * 1024, message: 400 * 1024 };

  function cut(s, max) {
    if (s.length <= max) return s;
    var e = max - 1;
    if (e > 0 && s.charCodeAt(e - 1) >= 0xd800 && s.charCodeAt(e - 1) <= 0xdbff) e--;
    return s.slice(0, e) + '\u2026';
  }
  // Single-line text: control characters and runs of whitespace collapse to one space.
  function one(v, max) {
    if (v == null) return '';
    return cut(String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim(), max);
  }
  function body(v, max) {
    if (v == null) return '';
    var s = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    return s.length > max ? s.slice(0, max) : s;
  }
  function p2(n) { return n < 10 ? '0' + n : String(n); }
  function rep(ch, n) { return n > 0 ? new Array(n + 1).join(ch) : ''; }

  var RE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
  function parseIso(s) {
    var m = RE_ISO.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var mo = +m[2];
    var d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: +m[1], mo: mo, d: d, hh: m[4] || '', mm: m[5] || '' };
  }
  function formatDate(p) { return p.d + ' ' + MONTHS[p.mo - 1] + ' ' + p.y + (p.hh ? ', ' + p.hh + ':' + p.mm : ''); }
  function localIso(d) {
    d = d instanceof Date && !isNaN(d) ? d : new Date();
    var off = -d.getTimezoneOffset();
    var a = Math.abs(off);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) +
      (off < 0 ? '-' : '+') + p2(Math.floor(a / 60)) + ':' + p2(a % 60);
  }

  function kebab(s) {
    s = String(s == null ? '' : s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u0111\u0110]/g, 'd').replace(/\u00df/g, 'ss').toLowerCase();
    return s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function fileName(title, dateIso, ext) {
    var room = 80 - (ext.length + 12); // "-" + YYYY-MM-DD + "." + ext
    var base = kebab(title).slice(0, room).replace(/-+$/, '') || 'oracle-report';
    return base + '-' + dateIso + '.' + ext;
  }
  function formatName(format) {
    var f = String(format == null ? '' : format).toLowerCase().replace(/^\./, '');
    if (!MIME[f]) throw new Error('Unknown report format "' + one(format, 20) + '". Choose md, html, docx, txt or json.');
    return f;
  }
  function isoDate(p) { return p.y + '-' + p2(p.mo) + '-' + p2(p.d); }
  function createdOf(report) {
    var v = report && report.createdAt;
    if (v instanceof Date || typeof v === 'number') v = localIso(new Date(v));
    var when = v != null && parseIso(v) ? String(v).trim() : localIso(new Date());
    return { when: when, p: parseIso(when) };
  }
  function filename(format, report) {
    var c = createdOf(report);
    return fileName(one(report && report.title, MAX.title) || 'Oracle report', isoDate(c.p), formatName(format));
  }

  function hostOf(url) {
    var m = /^https?:\/\/([^\/?#]+)/i.exec(url);
    return m ? m[1] : '';
  }

  function normalize(report) {
    if (!report || typeof report !== 'object') throw new Error('There is no report to save yet. Ask a question first, then try again.');
    var md = dep('md');
    var c = createdOf(report);
    var meta = report.meta && typeof report.meta === 'object' ? report.meta : {};
    var doc = {
      title: one(report.title, MAX.title) || 'Oracle report',
      subtitle: one(report.subtitle, MAX.subtitle),
      author: one(report.author, MAX.line),
      createdAt: c.when,
      dateText: formatDate(c.p),
      dateIso: isoDate(c.p),
      meta: { model: one(meta.model, MAX.line), provider: one(meta.provider, MAX.line), mode: one(meta.mode, MAX.line), asOf: one(meta.asOf, MAX.line) },
      notice: isPlain(report, meta) ? NOTICE_PLAIN : NOTICE,
      markdown: body(report.markdown, MAX.markdown),
      sources: [],
      messages: null
    };
    var m = doc.meta;
    var asOf = parseIso(m.asOf);
    doc.metaLines = [['Created', doc.dateText]];
    if (doc.author) doc.metaLines.push(['Author', doc.author]);
    if (m.model || m.provider) doc.metaLines.push(['Model', m.model && m.provider ? m.model + ' (' + m.provider + ')' : m.model || m.provider]);
    if (m.mode) doc.metaLines.push(['Mode', m.mode]);
    if (m.asOf) doc.metaLines.push(['Knowledge as of', asOf ? formatDate(asOf) : m.asOf]);

    var list = Array.isArray(report.sources) ? report.sources : [];
    var used = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var n0 = list[i] && parseInt(list[i].n, 10);
      if (n0 >= 1 && n0 <= 999) used[n0] = (used[n0] || 0) + 1;
    }
    var next = 1;
    var seen = {};
    for (i = 0; i < list.length && doc.sources.length < MAX.sources; i++) {
      var s = list[i];
      if (!s || typeof s !== 'object') continue;
      var n = parseInt(s.n, 10);
      if (!(n >= 1 && n <= 999)) {
        while (used[next]) next++;
        n = next++;
      }
      if (seen[n]) continue;
      seen[n] = true;
      var url = md.safeUrl(s.url);
      if (!/^https?:\/\//i.test(url)) url = '';
      doc.sources.push({ n: n, title: one(s.title, MAX.srcTitle) || hostOf(url) || 'Source ' + n, url: url, kind: one(s.kind, 40), note: one(s.note, MAX.srcNote) });
    }
    doc.sources.sort(function (a, b) { return a.n - b.n; });

    if (report.includeConversation && Array.isArray(report.messages)) {
      doc.messages = [];
      for (i = 0; i < report.messages.length && doc.messages.length < MAX.messages; i++) {
        var msg = report.messages[i];
        if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue;
        var at = parseIso(msg.at);
        doc.messages.push({ role: msg.role, label: msg.role === 'user' ? 'You' : 'Oracle', content: body(msg.content, MAX.message), at: at ? formatDate(at) : '', atIso: at ? String(msg.at).trim() : '' });
      }
    }
    return doc;
  }

  // ---- markdown, text and JSON files ------------------------------------------------------------------------

  function mdEsc(s) { return s.replace(/[\\`*_\[\]<>|~]/g, '\\$&').replace(/^([#>+\-=])/, '\\$1'); }
  function mdUrl(u) { return u.replace(/[()<>\s]/g, function (ch) { return '%' + ('0' + ch.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }); }

  function buildMarkdown(doc) {
    var out = ['# ' + mdEsc(doc.title), ''];
    if (doc.subtitle) out.push('_' + mdEsc(doc.subtitle) + '_', '');
    out.push('> ' + doc.notice, '');
    doc.metaLines.forEach(function (l) { out.push('- **' + l[0] + ':** ' + mdEsc(l[1])); });
    out.push('');
    if (doc.markdown.trim()) out.push('---', '', doc.markdown.trim(), '');
    if (doc.sources.length) {
      out.push('## Sources', '');
      doc.sources.forEach(function (s) {
        out.push('- [' + s.n + '] ' + (s.url ? '[' + mdEsc(s.title) + '](' + mdUrl(s.url) + ')' : mdEsc(s.title)) + (s.kind ? ' (' + mdEsc(s.kind) + ')' : '') + (s.note ? ' - ' + mdEsc(s.note) : ''));
      });
      out.push('');
    }
    if (doc.messages && doc.messages.length) {
      out.push('## Conversation', '');
      doc.messages.forEach(function (m) { out.push('**' + m.label + '**' + (m.at ? ' - ' + m.at : ''), '', m.content.trim(), '', '---', ''); });
    }
    return out.join('\n').trimEnd() + '\n';
  }

  function buildText(doc) {
    var md = dep('md');
    var out = [doc.title, rep('=', Math.min(72, doc.title.length)), ''];
    if (doc.subtitle) out.push(doc.subtitle, '');
    doc.metaLines.forEach(function (l) { out.push(l[0] + ': ' + l[1]); });
    out.push(doc.notice, '', rep('-', 72), '');
    var text = md.toText(doc.markdown);
    if (text) out.push(text, '');
    if (doc.sources.length) {
      out.push('Sources', '-------');
      doc.sources.forEach(function (s) {
        out.push('[' + s.n + '] ' + s.title + (s.kind ? ' (' + s.kind + ')' : ''));
        if (s.url) out.push('    ' + s.url);
        if (s.note) out.push('    ' + s.note);
      });
      out.push('');
    }
    if (doc.messages && doc.messages.length) {
      out.push('Conversation', '------------');
      doc.messages.forEach(function (m) { out.push('', m.label + (m.at ? ' - ' + m.at : '') + ':', m.role === 'user' ? m.content.trim() : md.toText(m.content)); });
      out.push('');
    }
    return out.join('\n').trimEnd() + '\n';
  }

  function buildJson(doc) {
    var o = {
      format: 'propertyguru-oracle-report',
      version: 1,
      title: doc.title,
      subtitle: doc.subtitle || undefined,
      createdAt: doc.createdAt,
      author: doc.author || undefined,
      notice: doc.notice,
      meta: doc.meta,
      markdown: doc.markdown,
      sources: doc.sources.map(function (s) {
        return { n: s.n, title: s.title, url: s.url || undefined, kind: s.kind || undefined, note: s.note || undefined };
      })
    };
    if (doc.messages) o.messages = doc.messages.map(function (m) { return { role: m.role, content: m.content, at: m.atIso || undefined }; });
    return JSON.stringify(o, null, 2) + '\n';
  }

  async function build(format, report) {
    var fmt = formatName(format);
    var doc = normalize(report);
    var bytes;
    if (fmt === 'docx') bytes = await dep('report-docx').build(doc);
    else {
      var text = fmt === 'html' ? dep('report-html').build(doc) : fmt === 'md' ? buildMarkdown(doc) : fmt === 'txt' ? buildText(doc) : buildJson(doc);
      bytes = new TextEncoder().encode(text);
    }
    return { bytes: bytes, mime: MIME[fmt], filename: fileName(doc.title, doc.dateIso, fmt) };
  }

  return { build: build, filename: filename, localIso: localIso, formats: ['md', 'html', 'docx', 'txt', 'json'] };
});
