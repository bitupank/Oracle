/* PGX['report-html']: the self-contained HTML report (one file, inline CSS, no scripts, no network requests).
   Called by PGX.report with its normalised doc; use PGX.report.build('html', report) instead of calling this. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['report-html'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var HEAD_FONT = 'Poppins,Inter,"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,"Noto Sans Thai","Leelawadee UI",Tahoma,sans-serif';
  var MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace';

  // Colours and fonts follow the Oracle site. Change --accent to re-colour the whole report.
  var CSS = [
    ':root{--ink:#1c1f22;--ink-2:#3e4246;--muted:#5a6067;--line:#eaecf0;--line-2:#dde1e7;--soft:#f7f8fa;--grey:#eff1f5;--accent:#c20000;--accent-dark:#940000;--accent-soft:#fff0f0;color-scheme:light}',
    '*,*::before,*::after{box-sizing:border-box}',
    'html{-webkit-text-size-adjust:100%}',
    'body{margin:0;background:#fff;color:var(--ink);font:11pt/1.65 Inter,"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,"Noto Sans Thai","Leelawadee UI",Tahoma,sans-serif;overflow-wrap:break-word}',
    'header,main,footer{max-width:72ch;margin:0 auto}',
    '@media screen{body{font-size:12pt;padding:40px 20px 64px}}',
    'h1,h2,h3,h4,h5,h6{font-family:' + HEAD_FONT + ';font-weight:600;line-height:1.25;letter-spacing:-.01em;margin:1.7em 0 .5em;break-after:avoid;page-break-after:avoid}',
    'h1{font-size:1.95em;margin:0 0 .25em}',
    'h2{font-size:1.45em;padding-top:.7em;border-top:1px solid var(--line)}',
    'h3{font-size:1.2em}h4{font-size:1.05em}h5,h6{font-size:1em}article>h2:first-child{margin-top:0;padding-top:0;border-top:0}',
    'p,ul,ol,blockquote,pre,dl{margin:0 0 1em}',
    'ul,ol{padding-left:1.6em}li{margin:.3em 0}li>ul,li>ol{margin:.3em 0}li::marker{color:var(--accent)}',
    'a{color:var(--accent);text-underline-offset:3px}a:hover{color:var(--accent-dark)}',
    'strong{font-weight:600}',
    'code{font-family:' + MONO + ';font-size:.9em;background:var(--grey);padding:.05em .35em;border-radius:5px}',
    'pre.pg-code{background:var(--soft);border:1px solid var(--line-2);border-radius:8px;padding:.8em 1em;overflow-x:auto;font:.85em/1.55 ' + MONO + ';white-space:pre}',
    'pre.pg-code code{background:none;padding:0;font:inherit;border-radius:0}',
    'blockquote{margin-left:0;padding:.1em 1.1em;border-left:3px solid #ffc7c3;color:var(--ink-2)}',
    'hr{border:0;border-top:1px solid var(--line-2);margin:2em 0}',
    '.table-wrap{overflow-x:auto;margin:0 0 1.1em;border:1px solid var(--line);border-radius:8px}',
    'table{border-collapse:collapse;width:100%;font-size:.92em}',
    'th,td{text-align:left;vertical-align:top;padding:.55em .8em;border-bottom:1px solid var(--line)}',
    'th{background:var(--soft);font-weight:600}tr:last-child td{border-bottom:0}',
    '[align=center]{text-align:center}[align=right]{text-align:right}',
    '.task-box{display:inline-block;width:.9em;height:.9em;margin-right:.35em;vertical-align:-.1em;border:1.5px solid var(--muted);border-radius:3px}',
    '.task-box.is-done{background:var(--accent);border-color:var(--accent);box-shadow:inset 0 0 0 2px #fff}',
    'li.pg-task{list-style:none;margin-left:-1.4em}',
    'a.pg-cite{font-size:.75em;line-height:0;vertical-align:super;text-decoration:none;padding:0 .1em}a.pg-cite::before{content:"["}a.pg-cite::after{content:"]"}',
    '.doc-head{padding-bottom:1.2em;margin-bottom:1.6em;border-bottom:3px solid var(--accent)}',
    '.sub{font-size:1.15em;color:var(--ink-2);margin:.2em 0 .9em}',
    '.meta{display:flex;flex-wrap:wrap;gap:.3em 1.6em;margin:.9em 0;font-size:.85em}.meta dt{display:inline;color:var(--muted)}.meta dt::after{content:": "}.meta dd{display:inline;margin:0;font-weight:500}',
    '.notice{margin:.9em 0 0;padding:.55em .9em;background:var(--accent-soft);border-left:3px solid var(--accent);border-radius:0 6px 6px 0;font-size:.9em;color:var(--accent-dark)}',
    '.hint{margin:.7em 0 0;color:var(--muted);font-size:.8em}',
    '.sources{list-style:none;padding:0}.sources li{display:grid;grid-template-columns:3.2em 1fr;gap:0 .5em;margin:.6em 0;padding:.15em .3em;border-radius:6px;break-inside:avoid}',
    '.sources li:target{background:var(--accent-soft)}.sources .n{font-weight:600;color:var(--accent-dark)}',
    '.sources .kind{display:inline-block;margin-left:.5em;padding:0 .55em;border-radius:99px;background:var(--grey);font-size:.75em;color:var(--ink-2)}',
    '.sources .url{display:block;font-size:.85em;color:var(--muted);word-break:break-all}.sources .note{display:block;font-size:.9em;color:var(--ink-2)}',
    '.msg{margin:1.2em 0;padding:.2em 0 .2em 1em;border-left:3px solid var(--line-2)}.msg.assistant{border-left-color:var(--accent)}',
    '.msg .who{margin:0 0 .3em;font-size:.8em;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}.msg .text{white-space:pre-wrap}',
    'footer{margin-top:3em;padding-top:1em;border-top:1px solid var(--line);color:var(--muted)}footer p{margin:0;font-size:.85em}',
    '@page{margin:18mm 16mm 20mm}',
    '@media print{',
    'body{font-size:11pt;padding:0;color:#000}.hint{display:none}',
    'a{color:inherit;text-decoration:none}',
    'a[href^="http"]:after{content:" (" attr(href) ")";font-size:.85em;color:var(--muted);word-break:break-all}',
    '.sources a[href]:after{content:none}',
    'h1,h2,h3,h4,h5,h6{break-after:avoid}p{orphans:3;widows:3}',
    'pre.pg-code{white-space:pre-wrap;overflow:visible;break-inside:avoid}',
    '.table-wrap{overflow:visible;border:0}table{font-size:.85em}thead{display:table-header-group}',
    'tr,blockquote,li,.msg{break-inside:avoid}',
    '}'
  ].join('\n');

  function minHeading(blocks) {
    var min = 7;
    (function walk(list) {
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (b.t === 'heading') min = Math.min(min, b.level);
        else if (b.t === 'quote') walk(b.c);
        else if (b.t === 'list') for (var k = 0; k < b.items.length; k++) walk(b.items[k].c);
      }
    })(blocks);
    return min;
  }

  function build(doc) {
    var md = dep('md');
    var esc = md.escapeHtml;
    var byN = {};
    doc.sources.forEach(function (s) { byN[s.n] = s; });
    var cite = function (n) { return byN[n] ? { href: '#src-' + n, title: byN[n].title } : null; };
    // The title owns the only h1: body headings start at h2.
    var offset = Math.max(0, 2 - minHeading(md.parse(doc.markdown)));
    var h = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">',
      '<meta name="referrer" content="no-referrer">',
      '<meta name="robots" content="noindex">',
      '<meta name="color-scheme" content="light">',
      '<meta name="generator" content="PropertyGuru Oracle">',
      '<title>' + esc(doc.title) + ' - PropertyGuru Oracle</title>',
      '<style>',
      CSS,
      '</style>',
      '</head>',
      '<body>',
      '<header class="doc-head">',
      '<h1>' + esc(doc.title) + '</h1>'
    ];
    if (doc.subtitle) h.push('<p class="sub">' + esc(doc.subtitle) + '</p>');
    h.push('<dl class="meta">');
    doc.metaLines.forEach(function (l) { h.push('<div><dt>' + esc(l[0]) + '</dt><dd>' + esc(l[1]) + '</dd></div>'); });
    h.push('</dl>', '<p class="notice" role="note">' + esc(doc.notice) + '</p>',
      '<p class="hint">To save a PDF, use your browser\'s Print command and choose Save as PDF.</p>', '</header>', '<main id="content">');

    if (doc.markdown.trim()) h.push('<article>', md.render(doc.markdown, { cite: cite, linkTarget: '_blank', headingOffset: offset }), '</article>');

    if (doc.sources.length) {
      h.push('<section aria-labelledby="sources-h">', '<h2 id="sources-h">Sources</h2>', '<ol class="sources" role="list">');
      doc.sources.forEach(function (s) {
        var title = s.url
          ? '<a href="' + esc(s.url) + '" rel="noopener noreferrer" target="_blank">' + esc(s.title) + '</a>'
          : '<span class="title">' + esc(s.title) + '</span>';
        h.push('<li id="src-' + s.n + '" value="' + s.n + '"><span class="n">[' + s.n + ']</span><span>' + title +
          (s.kind ? '<span class="kind">' + esc(s.kind) + '</span>' : '') +
          (s.url ? '<span class="url">' + esc(s.url) + '</span>' : '') +
          (s.note ? '<span class="note">' + esc(s.note) + '</span>' : '') + '</span></li>');
      });
      h.push('</ol>', '</section>');
    }

    if (doc.messages && doc.messages.length) {
      h.push('<section aria-labelledby="conv-h">', '<h2 id="conv-h">Conversation</h2>');
      doc.messages.forEach(function (m) {
        h.push('<div class="msg ' + m.role + '"><p class="who">' + esc(m.label) + (m.at ? ' &middot; ' + esc(m.at) : '') + '</p>' +
          (m.role === 'assistant' ? md.render(m.content, { linkTarget: '_blank', headingOffset: Math.max(0, 3 - minHeading(md.parse(m.content))) }) : '<p class="text">' + esc(m.content) + '</p>') + '</div>');
      });
      h.push('</section>');
    }

    h.push('</main>', '<footer><p>Saved from PropertyGuru Oracle on ' + esc(doc.dateText) + '. ' + esc(doc.notice) + '</p></footer>', '</body>', '</html>', '');
    return h.join('\n');
  }

  return { build: build };
});
