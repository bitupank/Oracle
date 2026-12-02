/* PGX.md: a small, safe Markdown renderer for the Oracle chat and reports. Runs in browsers and in Node 22+.
   No dependencies and no DOM. The output is safe by construction:
     - every piece of raw HTML in the input is escaped, never passed through
     - links are limited to http:, https:, mailto: and relative paths, checked after entity decoding and after
       removing whitespace, control and invisible characters
     - images are never loaded: ![alt](url) becomes a link that shows the alt text
   API
     PGX.md.render(markdown, { cite(n) -> {href,title}|null, linkTarget: '_blank', headingOffset: 0 }) -> html string
        headingOffset shifts every heading level down (h1 -> h2 with 1), capped at h6, for pages that own the h1.
     PGX.md.parse(markdown, { cite }) -> blocks (the AST below, used by the report builders)
     PGX.md.toText(markdown) -> plain text
     PGX.md.escapeHtml(text) -> string        PGX.md.safeUrl(url) -> cleaned url, or '' when it is not allowed
     render() also takes throwOnError (for tests): rethrow an internal error instead of returning the text escaped.
   Output hooks for CSS: pre.pg-code.code with data-lang and code.lang-xxx, a.pg-cite[data-n], a.pg-img-link,
   li.pg-task with span.task-box(.is-done), div.table-wrap.pg-table around each table, align="" on th and td.
   Raw "<br>" is not interpreted (it shows as text), like every other tag.
   Block nodes
     { t:'heading', level:1..6, c:[inline] }   { t:'paragraph', c:[inline] }   { t:'quote', c:[block] }   { t:'hr' }
     { t:'code', lang, text, open }            open is true when the closing fence has not arrived (streaming)
     { t:'list', ordered, start, tight, items:[{ c:[block], checked:null|true|false }] }
     { t:'table', align:[null|'left'|'center'|'right'], head:[[inline]], rows:[[[inline]]] }
   Inline nodes
     { t:'text', v }   { t:'code', v }   { t:'em'|'strong'|'del', c:[inline] }   { t:'br' }   { t:'soft' }
     { t:'link', href, title, c:[inline], image, auto }   href has always passed safeUrl()
     { t:'cite', n, href, title }                         only produced when opts.cite(n) returned something
   Streaming: render() is a pure function of its input. Call it again with the longer text on every chunk.
   An unclosed fence, table, bracket or emphasis never throws and never hides text.
   Differences from CommonMark, on purpose: no raw HTML, no reference links, no lazy continuation inside block
   quotes, a setext "-" underline needs two or more dashes (so a half-typed "- item" is not a heading), only
   "~~" strikethrough, empty headings are dropped. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.md = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  var MAX_DEPTH = 24; // nested quotes and lists; deeper content is kept as plain text
  var MAX_URL = 2048;
  var MAX_TITLE = 400;
  var MAX_CELLS = 200;
  var SEARCH_CAP = 100; // openers examined for one closing emphasis run

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(s) {
    s = s == null ? '' : String(s);
    return /[&<>"']/.test(s) ? s.replace(/[&<>"']/g, function (c) { return ESC[c]; }) : s;
  }

  var NAMED = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '\u00a9', reg: '\u00ae', trade: '\u2122',
    hellip: '\u2026', mdash: '\u2014', ndash: '\u2013', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d',
    bull: '\u2022', middot: '\u00b7', times: '\u00d7', divide: '\u00f7', deg: '\u00b0', plusmn: '\u00b1', euro: '\u20ac',
    pound: '\u00a3', yen: '\u00a5', cent: '\u00a2', sect: '\u00a7', para: '\u00b6', laquo: '\u00ab', raquo: '\u00bb',
    larr: '\u2190', rarr: '\u2192', uarr: '\u2191', darr: '\u2193', harr: '\u2194', ne: '\u2260', le: '\u2264', ge: '\u2265',
    // punctuation entities, so "javascript&colon;..." is judged as the URL a browser-side decoder would see
    colon: ':', Tab: '\t', NewLine: '\n', sol: '/', bsol: '\\', lpar: '(', rpar: ')', lsqb: '[', rsqb: ']', lcub: '{', rcub: '}',
    period: '.', comma: ',', semi: ';', excl: '!', quest: '?', num: '#', percnt: '%', lowbar: '_', ast: '*', plus: '+', equals: '=',
    dollar: '$', commat: '@', grave: '`', verbar: '|', Hat: '^'
  };
  var RE_ENT = /^(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z][a-zA-Z0-9]{1,31})$/;
  var RE_ESCAPES = /\\([!-\/:-@\[-`{-~])|&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z][a-zA-Z0-9]{1,31});/g;

  // Text for the body of an entity (without & and ;), or null when it is not one we know.
  function entityText(body) {
    var cp;
    if (body.charCodeAt(0) === 35) {
      var hex = body.charCodeAt(1) === 120 || body.charCodeAt(1) === 88;
      cp = hex ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!(cp > 0 && cp <= 0x10ffff) || (cp >= 0xd800 && cp <= 0xdfff)) return '\ufffd';
      return String.fromCodePoint(cp);
    }
    return Object.prototype.hasOwnProperty.call(NAMED, body) ? NAMED[body] : null;
  }
  // Resolves backslash escapes and entities in one pass (link destinations and titles).
  function unescapeText(s) {
    if (s.indexOf('\\') === -1 && s.indexOf('&') === -1) return s;
    return s.replace(RE_ESCAPES, function (m, esc, ent) {
      if (esc) return esc;
      var r = entityText(ent);
      return r == null ? m : r;
    });
  }
  // Entity starting at s[i] === '&': { v, end } or null. The scan is bounded so '&&&&...' stays linear.
  function entityAt(s, i) {
    var lim = Math.min(s.length, i + 34);
    var k = i + 1;
    while (k < lim && s.charCodeAt(k) !== 59) k++;
    if (k >= lim) return null;
    var body = s.slice(i + 1, k);
    if (!RE_ENT.test(body)) return null;
    var r = entityText(body);
    return r == null ? null : { v: r, end: k + 1 };
  }

  var RE_INVIS = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
  var RE_SPACE = /[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g;
  var RE_SCHEME = /^([a-z][a-z0-9+.\-]*):/i;

  // Returns the URL ready for an href attribute, or '' when it must not become a link. Browsers drop tabs,
  // newlines and other invisible characters inside URLs, so the scheme is judged on the stripped string.
  function safeUrl(raw) {
    if (raw == null) return '';
    var s = String(raw);
    if (s.length > MAX_URL) return '';
    s = s.replace(RE_INVIS, '');
    var m = RE_SCHEME.exec(s.replace(RE_SPACE, ''));
    if (m) {
      var sch = m[1].toLowerCase();
      if (sch !== 'http' && sch !== 'https' && sch !== 'mailto') return '';
    }
    s = s.trim();
    return s ? s.replace(RE_SPACE, '%20') : '';
  }

  function isAsciiPunct(c) { return (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126); }
  function isAlnum(c) { return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122); }
  var RE_PUNCT = /[\p{P}\p{S}]/u;
  // Flanking rules work on code points; -1 stands for the start or end of the text and counts as whitespace.
  function isSpaceCp(c) {
    return c === -1 || c === 32 || (c >= 9 && c <= 13) || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x205f || c === 0x3000;
  }
  function isPunctCp(c) { return c < 128 ? isAsciiPunct(c) : RE_PUNCT.test(String.fromCodePoint(c)); }
  function cpBefore(s, i) {
    if (i <= 0) return -1;
    var c = s.charCodeAt(i - 1);
    if (c >= 0xdc00 && c <= 0xdfff && i >= 2) {
      var h = s.charCodeAt(i - 2);
      if (h >= 0xd800 && h <= 0xdbff) return ((h - 0xd800) << 10) + (c - 0xdc00) + 0x10000;
    }
    return c;
  }
  function cpAt(s, i) { return i >= s.length ? -1 : s.codePointAt(i); }

  // Characters the inline scanner has to look at; everything else is copied through in runs.
  var SPECIAL = new Uint8Array(128);
  [92, 96, 42, 95, 126, 91, 93, 33, 60, 38, 10, 104, 72, 119, 87].forEach(function (c) { SPECIAL[c] = 1; });

  // "1", "1,2", "1, 2" -> [1,2]; anything else -> null. Used for citation markers like [1] and [1,2].
  function parseCiteList(s) {
    var n = s.length;
    if (n === 0 || n > 40) return null;
    var nums = [];
    var i = 0;
    for (;;) {
      var st = i;
      while (i < n && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) i++;
      if (i === st || i - st > 3) return null;
      var v = parseInt(s.slice(st, i), 10);
      if (v < 1) return null;
      nums.push(v);
      while (i < n && s.charCodeAt(i) === 32) i++;
      if (i === n) return nums;
      if (s.charCodeAt(i) !== 44) return null;
      i++;
      while (i < n && s.charCodeAt(i) === 32) i++;
    }
  }
  function lookupCite(fn, n) {
    var r;
    try { r = fn(n); } catch (e) { return null; }
    if (typeof r === 'string') r = { href: r };
    if (!r || typeof r !== 'object') return null;
    var href = safeUrl(r.href);
    if (!href) return null;
    return { href: href, title: r.title == null ? '' : String(r.title).slice(0, 300) };
  }

  function skipWs(s, i) {
    var nl = 0;
    for (var n = s.length; i < n; i++) {
      var c = s.charCodeAt(i);
      if (c === 10) { if (++nl > 1) break; } else if (c !== 32 && c !== 9 && c !== 13) break;
    }
    return i;
  }

  // "(dest "title")" starting at s[p] === '('. Returns { dest, title, end } or null. Bounded, so unclosed
  // "[a](" repeated many times stays cheap.
  function parseLinkTail(s, p) {
    var n = s.length;
    var i = skipWs(s, p + 1);
    var dest;
    var c = s.charCodeAt(i);
    var e;
    if (c === 60) {
      e = i + 1;
      while (e < n && e - i <= MAX_URL) {
        var ch = s.charCodeAt(e);
        if (ch === 62) break;
        if (ch === 60 || ch === 10 || ch === 13) return null;
        e += ch === 92 && isAsciiPunct(s.charCodeAt(e + 1)) ? 2 : 1;
      }
      if (s.charCodeAt(e) !== 62) return null;
      dest = s.slice(i + 1, e);
      i = e + 1;
    } else {
      var depth = 0;
      e = i;
      while (e < n && e - i <= MAX_URL) {
        var d = s.charCodeAt(e);
        if (d === 92 && isAsciiPunct(s.charCodeAt(e + 1))) { e += 2; continue; }
        if (d <= 32) break;
        if (d === 40) depth++;
        else if (d === 41) { if (depth === 0) break; depth--; }
        e++;
      }
      if (depth !== 0 || e - i > MAX_URL) return null;
      dest = s.slice(i, e);
      i = e;
    }
    var j = skipWs(s, i);
    var title = null;
    var q = s.charCodeAt(j);
    if (j > i && (q === 34 || q === 39 || q === 40)) {
      var close = q === 40 ? 41 : q;
      var k = j + 1;
      while (k < n && k - j <= MAX_TITLE && s.charCodeAt(k) !== close) k += s.charCodeAt(k) === 92 ? 2 : 1;
      if (s.charCodeAt(k) !== close || k - j > MAX_TITLE) return null;
      title = s.slice(j + 1, k);
      j = skipWs(s, k + 1);
    }
    if (s.charCodeAt(j) !== 41) return null;
    return { dest: dest, title: title, end: j + 1 };
  }

  var RE_URI_AUTO = /^[a-zA-Z][a-zA-Z0-9+.\-]{1,31}:[^\s<>]*$/;
  var RE_EMAIL = /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*$/;
  function angleEnd(s, i) {
    var lim = Math.min(s.length, i + 1024);
    for (var k = i + 1; k < lim; k++) {
      var c = s.charCodeAt(k);
      if (c === 62) return k;
      if (c <= 32 || c === 60) return -1;
    }
    return -1;
  }

  // Bare URLs (https://..., www....) in running text, following the GitHub rules for trailing punctuation.
  function autolinkAt(s, i) {
    var c = s.charCodeAt(i) | 32;
    var p;
    var www = false;
    if (c === 104) {
      if ((s.charCodeAt(i + 1) | 32) !== 116 || (s.charCodeAt(i + 2) | 32) !== 116 || (s.charCodeAt(i + 3) | 32) !== 112) return null;
      p = i + 4;
      if ((s.charCodeAt(p) | 32) === 115) p++;
      if (s.charCodeAt(p) !== 58 || s.charCodeAt(p + 1) !== 47 || s.charCodeAt(p + 2) !== 47) return null;
      p += 3;
    } else {
      if ((s.charCodeAt(i + 1) | 32) !== 119 || (s.charCodeAt(i + 2) | 32) !== 119 || s.charCodeAt(i + 3) !== 46) return null;
      www = true;
      p = i + 4;
    }
    var h = s.charCodeAt(p);
    if (!(isAlnum(h) || h >= 128)) return null;
    var n = s.length;
    var e = p;
    while (e < n && e - i < MAX_URL) {
      var ch = s.charCodeAt(e);
      if (ch <= 32 || ch === 60 || ch === 62 || ch === 34 || ch === 96 || ch === 92 || ch === 0xa0 || (ch >= 0x2000 && ch <= 0x200b) || (ch >= 0x3000 && ch <= 0x303f) || (ch >= 0xff00 && ch <= 0xffef)) break;
      e++;
    }
    if (e - i >= MAX_URL) return null;
    var open = -1;
    var closeN = 0;
    while (e > p) {
      var t = s.charCodeAt(e - 1);
      if (t === 63 || t === 33 || t === 46 || t === 44 || t === 58 || t === 42 || t === 95 || t === 126 || t === 39 || t === 34) { e--; continue; }
      if (t === 41) {
        if (open < 0) {
          open = 0;
          for (var q = i; q < e; q++) {
            var qc = s.charCodeAt(q);
            if (qc === 40) open++;
            else if (qc === 41) closeN++;
          }
        }
        if (closeN > open) { closeN--; e--; continue; }
        break;
      }
      if (t === 59) {
        var a = e - 2;
        while (a > p && e - a < 34 && isAlnum(s.charCodeAt(a))) a--;
        if (s.charCodeAt(a) === 38 && a < e - 2) { e = a; continue; }
      }
      break;
    }
    if (e <= p) return null;
    var text = s.slice(i, e);
    var href = safeUrl(www ? 'https://' + text : text);
    if (!href) return null;
    return { end: e, node: { t: 'link', href: href, title: '', c: [{ t: 'text', v: text }], image: false, auto: true } };
  }
  function autolinkBoundary(pc) {
    if (pc < 128) return !(isAlnum(pc) || pc === 95 || pc === 47 || pc === 64 || pc === 46 || pc === 45 || pc === 61 || pc === 37 || pc === 35);
    return true;
  }

  // ---- inline parser ----------------------------------------------------------------------------------------

  var MAX_RUN_MATCH = 8; // emphasis pairs one delimiter run may take part in (bounds nesting depth)
  var MAX_OPEN_STACK = 64;

  function addNode(list, nd) {
    if (nd.t === 'text') {
      var last = list.length ? list[list.length - 1] : null;
      if (last && last.t === 'text') last.v += nd.v;
      else list.push({ t: 'text', v: nd.v });
    } else list.push(nd);
  }

  // Pairs up emphasis, strong and strikethrough runs from delims[from..] (the CommonMark rules, with bounded
  // searches). The matches are recorded on the runs: opens/closes list the wrappers, innermost first.
  function resolveDelims(delims, from) {
    var stack = [];
    for (var k = from; k < delims.length; k++) {
      var d = delims[k];
      if (d.close) {
        while (d.n > 0 && (!d.closes || d.closes.length < MAX_RUN_MATCH)) {
          var found = -1;
          for (var s = stack.length - 1, steps = 0; s >= 0 && steps < SEARCH_CAP; s--, steps++) {
            var o = stack[s];
            if (o.ch !== d.ch || (o.opens && o.opens.length >= MAX_RUN_MATCH)) continue;
            if ((d.open || o.close) && d.orig % 3 !== 0 && (o.orig + d.orig) % 3 === 0) continue;
            found = s;
            break;
          }
          if (found < 0) break;
          var op = stack[found];
          var use = d.ch === '~' ? 2 : d.n >= 2 && op.n >= 2 ? 2 : 1;
          var kind = d.ch === '~' ? 'del' : use === 2 ? 'strong' : 'em';
          (op.opens || (op.opens = [])).push(kind);
          (d.closes || (d.closes = [])).push(kind);
          op.n -= use;
          d.n -= use;
          stack.length = op.n > 0 ? found + 1 : found;
        }
        if (d.n > 0 && d.open && stack.length < MAX_OPEN_STACK) stack.push(d);
      } else if (d.open && stack.length < MAX_OPEN_STACK) stack.push(d);
    }
  }

  // Turns the flat token list (text, code, breaks, links, delimiter runs) into a tree of inline nodes.
  function build(tokens, from) {
    var root = { c: [] };
    var stack = [root];
    var top = root;
    var x;
    for (var k = from; k < tokens.length; k++) {
      var tk = tokens[k];
      if (tk.t !== 'd') { addNode(top.c, tk); continue; }
      if (tk.closes) {
        for (x = 0; x < tk.closes.length; x++) {
          if (stack.length > 1) { var done = stack.pop(); top = stack[stack.length - 1]; top.c.push(done); }
        }
      }
      if (tk.n > 0) addNode(top.c, { t: 'text', v: tk.ch.repeat(tk.n) });
      if (tk.opens) {
        for (x = tk.opens.length - 1; x >= 0; x--) { var nd = { t: tk.opens[x], c: [] }; stack.push(nd); top = nd; }
      }
    }
    while (stack.length > 1) { var rest = stack.pop(); stack[stack.length - 1].c.push(rest); }
    return root.c;
  }

  // Links cannot contain links: nested links and citations inside link text become plain text.
  function unlink(list) {
    var out = [];
    for (var k = 0; k < list.length; k++) {
      var nd = list[k];
      if (nd.t === 'link') {
        var inner = unlink(nd.c);
        for (var x = 0; x < inner.length; x++) addNode(out, inner[x]);
      } else if (nd.t === 'cite') addNode(out, { t: 'text', v: '[' + nd.n + ']' });
      else {
        if (nd.c) nd.c = unlink(nd.c);
        addNode(out, nd);
      }
    }
    return out;
  }
  function hasContent(nodes) {
    for (var k = 0; k < nodes.length; k++) {
      if (nodes[k].t !== 'text' || /\S/.test(nodes[k].v)) return true;
    }
    return false;
  }
  function labelFor(href, title, image) {
    var t = href.replace(/^https?:\/\//i, '').replace(/^mailto:/i, '');
    var q = t.search(/[?#]/);
    if (q > 0) t = t.slice(0, q);
    if (t.length > 60) t = t.slice(0, 59) + '\u2026';
    return image ? title || 'Image: ' + t : t;
  }

  function parseInline(src, ctx) {
    var n = src.length;
    if (n === 0) return [];
    var cite = ctx && typeof ctx.cite === 'function' ? ctx.cite : null;
    var out = []; // tokens: text, code, br, soft, link, cite, delimiter runs (t:'d'), unresolved bracket texts (b:true)
    var delims = [];
    var brackets = [];
    var i = 0;
    var ts = 0; // start of the literal text run that has not been added to out yet
    var barrier = 0; // brackets below this height can no longer start links (links do not nest)
    var lastParen = -2; // index of the last ')' in src (looked up once); no ')' after a '](' means no link
    var tailBudget = 20 * n + 20000; // characters that failed "(...)" scans may cost in total, so "[a](" repeated stays linear
    var ticks = null;

    function addText(s) {
      var last = out.length ? out[out.length - 1] : null;
      if (last && last.t === 'text' && !last.b) last.v += s;
      else out.push({ t: 'text', v: s });
    }
    function flush(end) { if (end > ts) addText(src.slice(ts, end)); }
    function skipLead(p) {
      while (p < n && (src.charCodeAt(p) === 32 || src.charCodeAt(p) === 9)) p++;
      return p;
    }
    // Backtick runs indexed by length once, so unmatched backticks cannot make the scan quadratic.
    function nextTick(len, from) {
      if (!ticks) {
        ticks = Object.create(null);
        for (var k = src.indexOf('`'); k !== -1; ) {
          var e = k + 1;
          while (src.charCodeAt(e) === 96) e++;
          var rec = ticks[e - k] || (ticks[e - k] = { at: [], p: 0 });
          rec.at.push(k);
          k = src.indexOf('`', e);
        }
      }
      var r = ticks[len];
      if (!r) return -1;
      while (r.p < r.at.length && r.at[r.p] < from) r.p++;
      return r.p < r.at.length ? r.at[r.p] : -1;
    }

    while (i < n) {
      var c = src.charCodeAt(i);
      if (c >= 128 || SPECIAL[c] === 0) { i++; continue; }
      var at = i;
      switch (c) {
        case 92: { // backslash: escape or hard break
          var nx = src.charCodeAt(i + 1);
          if (isAsciiPunct(nx)) { flush(i); addText(src.charAt(i + 1)); i += 2; ts = i; }
          else if (nx === 10) { flush(i); out.push({ t: 'br' }); i = skipLead(i + 2); ts = i; }
          break;
        }
        case 96: { // code span
          var e = i + 1;
          while (src.charCodeAt(e) === 96) e++;
          var len = e - i;
          var close = nextTick(len, e);
          if (close < 0) { i = e; break; }
          flush(i);
          var body = src.slice(e, close).replace(/\n/g, ' ');
          if (body.length > 2 && body.charCodeAt(0) === 32 && body.charCodeAt(body.length - 1) === 32 && /[^ ]/.test(body)) body = body.slice(1, -1);
          out.push({ t: 'code', v: body });
          i = close + len;
          ts = i;
          break;
        }
        case 42: case 95: case 126: { // * _ ~ : emphasis delimiter runs
          var j = i + 1;
          while (src.charCodeAt(j) === c) j++;
          var run = j - i;
          if (c === 126 && run !== 2) { i = j; break; }
          var before = cpBefore(src, i);
          var after = cpAt(src, j);
          var bSp = isSpaceCp(before);
          var aSp = isSpaceCp(after);
          var bP = !bSp && isPunctCp(before);
          var aP = !aSp && isPunctCp(after);
          var left = !aSp && (!aP || bSp || bP);
          var right = !bSp && (!bP || aSp || aP);
          var canOpen = c === 95 ? left && (!right || bP) : left;
          var canClose = c === 95 ? right && (!left || aP) : right;
          if (canOpen || canClose) {
            flush(i);
            var d = { t: 'd', ch: String.fromCharCode(c), n: run, orig: run, open: canOpen, close: canClose, opens: null, closes: null };
            out.push(d);
            delims.push(d);
            ts = j;
          }
          i = j;
          break;
        }
        case 91: // [
          flush(i);
          out.push({ t: 'text', v: '[', b: true });
          brackets.push({ idx: out.length - 1, image: false, dh: delims.length, pos: i });
          i++;
          ts = i;
          break;
        case 33: // ! (only special in front of [)
          if (src.charCodeAt(i + 1) === 91) {
            flush(i);
            out.push({ t: 'text', v: '![', b: true });
            brackets.push({ idx: out.length - 1, image: true, dh: delims.length, pos: i + 1 });
            i += 2;
            ts = i;
          }
          break;
        case 93: { // ]
          if (!brackets.length) break;
          var op = brackets.pop();
          var active = op.image || brackets.length >= barrier;
          if (barrier > brackets.length) barrier = brackets.length;
          if (!active) break;
          var link = null;
          if (src.charCodeAt(i + 1) === 40) {
            if (lastParen === -2) lastParen = src.lastIndexOf(')');
            if (lastParen > i + 1 && tailBudget > 0) {
              link = parseLinkTail(src, i + 1);
              tailBudget -= link ? link.end - i : MAX_URL;
            }
          }
          if (link) {
            var href = safeUrl(unescapeText(link.dest));
            var title = link.title == null ? '' : unescapeText(link.title).replace(RE_INVIS, ' ').trim();
            flush(i);
            resolveDelims(delims, op.dh);
            var kids = build(out, op.idx + 1);
            out.length = op.idx;
            delims.length = op.dh;
            if (href) {
              kids = unlink(kids);
              if (!hasContent(kids)) kids = [{ t: 'text', v: labelFor(href, title, op.image) }];
              out.push({ t: 'link', href: href, title: title, c: kids, image: op.image, auto: false });
            } else {
              for (var z = 0; z < kids.length; z++) out.push(kids[z]);
            }
            if (!op.image) barrier = brackets.length;
            i = link.end;
            ts = i;
            break;
          }
          if (!op.image && cite && i - op.pos <= 41) {
            var nums = parseCiteList(src.slice(op.pos + 1, i));
            if (nums) {
              var infos = [];
              var any = false;
              for (var q = 0; q < nums.length; q++) {
                infos.push(lookupCite(cite, nums[q]));
                if (infos[q]) any = true;
              }
              if (any) {
                out.length = op.idx;
                delims.length = op.dh;
                for (var r = 0; r < nums.length; r++) {
                  if (infos[r]) out.push({ t: 'cite', n: nums[r], href: infos[r].href, title: infos[r].title });
                  else addText('[' + nums[r] + ']');
                }
                i++;
                ts = i;
              }
            }
          }
          break;
        }
        case 60: { // < : <https://...> and <name@example.com>
          var gt = angleEnd(src, i);
          if (gt > 0) {
            var inner = src.slice(i + 1, gt);
            var hrefA = '';
            if (RE_URI_AUTO.test(inner)) hrefA = safeUrl(inner);
            else if (inner.length < 255 && RE_EMAIL.test(inner)) hrefA = 'mailto:' + inner;
            if (hrefA) {
              flush(i);
              out.push({ t: 'link', href: hrefA, title: '', c: [{ t: 'text', v: inner }], image: false, auto: true });
              i = gt + 1;
              ts = i;
            }
          }
          break;
        }
        case 38: { // & : entity
          var ent = entityAt(src, i);
          if (ent) { flush(i); addText(ent.v); i = ent.end; ts = i; }
          break;
        }
        case 10: { // line break: two or more trailing spaces make it hard
          var sp = i;
          while (sp > ts && src.charCodeAt(sp - 1) === 32) sp--;
          flush(sp);
          out.push({ t: i - sp >= 2 ? 'br' : 'soft' });
          i = skipLead(i + 1);
          ts = i;
          break;
        }
        default: // h, H, w, W : bare URLs
          if (i === 0 || autolinkBoundary(src.charCodeAt(i - 1))) {
            var al = autolinkAt(src, i);
            if (al) { flush(i); out.push(al.node); i = al.end; ts = i; }
          }
      }
      if (i === at) i++;
    }
    flush(n);
    resolveDelims(delims, 0);
    return build(out, 0);
  }

  // ---- block parser -----------------------------------------------------------------------------------------

  function indentOf(l) {
    var k = 0;
    while (l.charCodeAt(k) === 32) k++;
    return k;
  }
  function isBlankFrom(l, k) {
    for (var n = l.length; k < n; k++) {
      var c = l.charCodeAt(k);
      if (c !== 32 && c !== 9) return false;
    }
    return true;
  }
  function isBlank(l) { return isBlankFrom(l, 0); }
  // Leading tabs become spaces (4-column stops); tabs inside the text are left alone.
  function detab(line) {
    if (line.indexOf('\t') === -1) return line;
    var out = '';
    var col = 0;
    var i = 0;
    for (; i < line.length; i++) {
      var c = line.charCodeAt(i);
      if (c === 9) { var add = 4 - (col % 4); out += '    '.slice(0, add); col += add; } else if (c === 32) { out += ' '; col++; } else break;
    }
    return out + line.slice(i);
  }
  // Tabs are expanded everywhere except inside a code fence that opens at column 0, so code keeps its tabs.
  function splitLines(text) {
    if (text.indexOf('\u0000') !== -1) text = text.replace(/\u0000/g, '\ufffd');
    var lines = text.split(/\r\n|\r|\n/);
    if (text.indexOf('\t') === -1) return lines;
    var fence = null;
    for (var k = 0; k < lines.length; k++) {
      var l = lines[k];
      if (fence) {
        if (fenceClose(l, indentOf(l), fence)) fence = null;
        continue;
      }
      if (l.indexOf('\t') !== -1) lines[k] = l = detab(l);
      var c = l.charCodeAt(0);
      if (c === 96 || c === 126) fence = fenceOpen(l, 0);
    }
    return lines;
  }

  function atx(l, ind) {
    var n = l.length;
    var j = ind;
    while (l.charCodeAt(j) === 35) j++;
    var level = j - ind;
    if (level < 1 || level > 6) return null;
    if (j < n && l.charCodeAt(j) !== 32 && l.charCodeAt(j) !== 9) return null;
    var end = n;
    while (end > j && (l.charCodeAt(end - 1) === 32 || l.charCodeAt(end - 1) === 9)) end--;
    var k = end;
    while (k > j && l.charCodeAt(k - 1) === 35) k--;
    if (k < end && (k === j || l.charCodeAt(k - 1) === 32 || l.charCodeAt(k - 1) === 9)) {
      end = k;
      while (end > j && (l.charCodeAt(end - 1) === 32 || l.charCodeAt(end - 1) === 9)) end--;
    }
    return { level: level, text: l.slice(j, end).trim() };
  }
  function setextLevel(l, ind) {
    var c = l.charCodeAt(ind);
    if (c !== 61 && c !== 45) return 0;
    var j = ind;
    while (l.charCodeAt(j) === c) j++;
    if (c === 45 && j - ind < 2) return 0;
    return isBlankFrom(l, j) ? (c === 61 ? 1 : 2) : 0;
  }
  function isHr(l, ind) {
    var c = l.charCodeAt(ind);
    if (c !== 45 && c !== 42 && c !== 95) return false;
    var cnt = 0;
    for (var j = ind; j < l.length; j++) {
      var d = l.charCodeAt(j);
      if (d === c) cnt++;
      else if (d !== 32 && d !== 9) return false;
    }
    return cnt >= 3;
  }

  function fenceOpen(l, ind) {
    var c = l.charCodeAt(ind);
    var j = ind;
    while (l.charCodeAt(j) === c) j++;
    if (j - ind < 3) return null;
    var info = l.slice(j).trim();
    if (c === 96 && info.indexOf('`') !== -1) return null;
    return { ch: c, len: j - ind, indent: ind, info: info };
  }
  function fenceClose(l, ind, f) {
    var j = ind;
    while (l.charCodeAt(j) === f.ch) j++;
    return j - ind >= f.len && isBlankFrom(l, j);
  }
  function stripIndent(l, k) {
    var s = 0;
    while (s < k && l.charCodeAt(s) === 32) s++;
    return s ? l.slice(s) : l;
  }
  function langOf(info) {
    var w = /^[^\s{]*/.exec(info)[0].toLowerCase();
    return /^[a-z0-9_+#.\-]{1,30}$/.test(w) ? w : '';
  }
  function trackFence(f, line) {
    var ind = indentOf(line);
    if (f) return ind <= 3 && fenceClose(line, ind, f) ? null : f;
    if (ind <= 3) {
      var c = line.charCodeAt(ind);
      if (c === 96 || c === 126) return fenceOpen(line, ind);
    }
    return null;
  }

  // "- x", "* x", "+ x", "1. x", "1) x" at column ind. offset is where the item content starts.
  function listMarker(l, ind) {
    var c = l.charCodeAt(ind);
    var j = ind;
    var ordered = false;
    var start = 1;
    if (c === 45 || c === 42 || c === 43) j++;
    else if (c >= 48 && c <= 57) {
      while (j - ind < 10 && l.charCodeAt(j) >= 48 && l.charCodeAt(j) <= 57) j++;
      var d = l.charCodeAt(j);
      if (j - ind > 9 || (d !== 46 && d !== 41)) return null;
      start = parseInt(l.slice(ind, j), 10);
      c = d;
      ordered = true;
      j++;
    } else return null;
    var a = l.charCodeAt(j);
    if (j < l.length && a !== 32 && a !== 9) return null;
    var k = j;
    while (k < l.length && (l.charCodeAt(k) === 32 || l.charCodeAt(k) === 9)) k++;
    var blank = k >= l.length;
    var offset = blank || k - j > 4 ? j + 1 : k;
    return { ind: ind, ordered: ordered, start: start, type: c, empty: blank, offset: offset, text: blank ? '' : l.slice(offset) };
  }

  // Can this line interrupt a paragraph, a table or a list item's lazy continuation?
  function startsBlock(l, ind, inPara) {
    if (ind > 3) return false;
    var c = l.charCodeAt(ind);
    if (c === 35) return !!atx(l, ind);
    if (c === 96 || c === 126) return !!fenceOpen(l, ind);
    if (c === 62) return true;
    if ((c === 45 || c === 42 || c === 95) && isHr(l, ind)) return true;
    if (c === 45 || c === 42 || c === 43 || (c >= 48 && c <= 57)) {
      var m = listMarker(l, ind);
      if (m && (!inPara || (!m.empty && (!m.ordered || m.start === 1)))) return true;
    }
    return false;
  }
  function canLazy(last, fence) {
    if (fence || last === '') return false;
    var ind = indentOf(last);
    var c = last.charCodeAt(ind);
    if (c === 35 || c === 96 || c === 126) return false;
    return !isHr(last, ind);
  }

  var RE_DELIM_ROW = /^[\s|:\-]+$/;
  function splitRow(line) {
    var s = line.trim();
    if (s.charCodeAt(0) === 124) s = s.slice(1);
    if (s.length > 0 && s.charCodeAt(s.length - 1) === 124 && s.charCodeAt(s.length - 2) !== 92) s = s.slice(0, -1);
    var cells = [];
    var start = 0;
    for (var k = 0; k < s.length && cells.length <= MAX_CELLS; k++) {
      var c = s.charCodeAt(k);
      if (c === 92) k++;
      else if (c === 124) { cells.push(s.slice(start, k)); start = k + 1; }
    }
    cells.push(s.slice(start));
    return cells;
  }
  function isDelimCell(s) {
    s = s.trim();
    var a = 0;
    var b = s.length;
    if (s.charCodeAt(a) === 58) a++;
    if (b > a && s.charCodeAt(b - 1) === 58) b--;
    if (b <= a) return false;
    for (var k = a; k < b; k++) if (s.charCodeAt(k) !== 45) return false;
    return true;
  }
  function isTableStart(lines, i) {
    if (i + 1 >= lines.length || lines[i].indexOf('|') === -1) return false;
    var d = lines[i + 1];
    if (d.indexOf('|') === -1 || d.indexOf('-') === -1 || !RE_DELIM_ROW.test(d)) return false;
    var dc = splitRow(d);
    for (var k = 0; k < dc.length; k++) if (!isDelimCell(dc[k])) return false;
    return splitRow(lines[i]).length === dc.length;
  }
  function parseTable(lines, i, ctx) {
    var n = lines.length;
    var head = splitRow(lines[i]);
    var delim = splitRow(lines[i + 1]);
    var cols = Math.min(head.length, MAX_CELLS);
    var align = [];
    var cell = function (text) { return parseInline(text.trim().replace(/\\\|/g, '|'), ctx); };
    var k;
    for (k = 0; k < cols; k++) {
      var d = delim[k].trim();
      var l = d.charCodeAt(0) === 58;
      var r = d.charCodeAt(d.length - 1) === 58;
      align.push(l && r ? 'center' : r ? 'right' : l ? 'left' : null);
    }
    var t = { t: 'table', align: align, head: [], rows: [] };
    for (k = 0; k < cols; k++) t.head.push(cell(head[k]));
    i += 2;
    while (i < n) {
      var line = lines[i];
      var ind = indentOf(line);
      if (isBlankFrom(line, ind) || line.indexOf('|') === -1 || startsBlock(line, ind, false)) break;
      var cells = splitRow(line);
      var row = [];
      for (k = 0; k < cols; k++) row.push(cell(cells[k] || ''));
      t.rows.push(row);
      i++;
    }
    return { block: t, next: i };
  }

  var RE_TASK = /^\[([ xX])\](?:[ \t]+|$)/;
  function parseList(lines, start, first, depth, ctx) {
    var n = lines.length;
    var items = [];
    var m = first;
    var i = start;
    var loose = false;
    for (;;) {
      var offset = m.offset;
      var itemLines = [m.text];
      var fence = trackFence(null, m.text);
      var j = i + 1;
      var trailing = false;
      while (j < n) {
        var l = lines[j];
        var li = indentOf(l);
        if (isBlankFrom(l, li)) {
          var k = j + 1;
          while (k < n && isBlank(lines[k])) k++;
          var absorb = k < n && indentOf(lines[k]) >= offset && !(itemLines.length === 1 && itemLines[0] === '');
          if (!absorb) { trailing = true; j = k; break; }
          for (var b = j; b < k; b++) itemLines.push('');
          j = k;
          continue;
        }
        var piece = null;
        if (li >= offset) piece = l.slice(offset);
        else {
          var lm = li <= 3 ? listMarker(l, li) : null;
          if (lm) {
            // "1. step" followed by an indented "- sub item" is meant as a nested list
            if (lm.ordered !== m.ordered && li >= m.ind + 2 && !isHr(l, li)) piece = l.slice(li);
            else break;
          } else if (isHr(l, li) || startsBlock(l, li, false)) break;
          else if (canLazy(itemLines[itemLines.length - 1], fence)) piece = l.slice(li);
          else break;
        }
        itemLines.push(piece);
        fence = trackFence(fence, piece);
        j++;
      }
      var checked = null;
      var tk = RE_TASK.exec(itemLines[0]);
      if (tk) {
        checked = tk[1] !== ' ';
        itemLines[0] = itemLines[0].slice(tk[0].length);
      }
      var kids = parseBlocks(itemLines, depth + 1, ctx);
      if (ctx.gaps) loose = true;
      items.push({ c: kids, checked: checked });
      i = j;
      if (i >= n) break;
      var nx = lines[i];
      var ni = indentOf(nx);
      var nm = ni <= 3 ? listMarker(nx, ni) : null;
      if (nm && nm.ordered === first.ordered && nm.type === first.type && !isHr(nx, ni)) {
        if (trailing) loose = true;
        m = nm;
        continue;
      }
      break;
    }
    return { block: { t: 'list', ordered: first.ordered, start: first.start, tight: !loose, items: items }, next: i };
  }

  function parseBlocks(lines, depth, ctx) {
    var out = [];
    var n = lines.length;
    var i = 0;
    var gaps = false; // a blank line between two blocks of this level (makes a list item loose)
    var blank = false;
    if (depth >= MAX_DEPTH) {
      var flat = lines.join('\n').trim();
      if (flat) out.push({ t: 'paragraph', c: parseInline(flat, ctx) });
      ctx.gaps = false;
      return out;
    }
    while (i < n) {
      var line = lines[i];
      var ind = indentOf(line);
      if (isBlankFrom(line, ind)) { blank = true; i++; continue; }
      if (blank && out.length) gaps = true;
      blank = false;
      var c = line.charCodeAt(ind);
      var k;

      if (ind >= 4) { // indented code
        var code = [];
        for (;;) {
          code.push(lines[i].slice(4));
          i++;
          k = i;
          while (k < n && isBlank(lines[k])) k++;
          if (k < n && indentOf(lines[k]) >= 4) {
            for (var z = i; z < k; z++) code.push('');
            i = k;
            continue;
          }
          break;
        }
        out.push({ t: 'code', lang: '', text: code.join('\n'), open: false });
        continue;
      }
      if (c === 35) {
        var h = atx(line, ind);
        if (h) {
          if (h.text) out.push({ t: 'heading', level: h.level, c: parseInline(h.text, ctx) });
          i++;
          continue;
        }
      } else if (c === 96 || c === 126) {
        var f = fenceOpen(line, ind);
        if (f) {
          var body = [];
          var closed = false;
          i++;
          while (i < n) {
            var fl = lines[i];
            var fi = indentOf(fl);
            if (fi <= 3 && fenceClose(fl, fi, f)) { closed = true; i++; break; }
            body.push(stripIndent(fl, f.indent));
            i++;
          }
          out.push({ t: 'code', lang: langOf(f.info), text: body.join('\n'), open: !closed });
          continue;
        }
      } else if (c === 62) {
        var inner = [];
        while (i < n) {
          var ql = lines[i];
          var qi = indentOf(ql);
          if (qi > 3 || ql.charCodeAt(qi) !== 62) break;
          var s = qi + 1;
          if (ql.charCodeAt(s) === 32) s++;
          inner.push(ql.slice(s));
          i++;
        }
        var qk = parseBlocks(inner, depth + 1, ctx);
        if (qk.length) out.push({ t: 'quote', c: qk });
        continue;
      }
      if ((c === 45 || c === 42 || c === 95) && isHr(line, ind)) { out.push({ t: 'hr' }); i++; continue; }
      if (c === 45 || c === 42 || c === 43 || (c >= 48 && c <= 57)) {
        var m = listMarker(line, ind);
        if (m) {
          var lr = parseList(lines, i, m, depth, ctx);
          out.push(lr.block);
          i = lr.next;
          continue;
        }
      }
      if (isTableStart(lines, i)) {
        var tr = parseTable(lines, i, ctx);
        out.push(tr.block);
        i = tr.next;
        continue;
      }

      var para = [line.slice(ind)];
      var setext = 0;
      i++;
      while (i < n) {
        var pl = lines[i];
        var pi = indentOf(pl);
        if (isBlankFrom(pl, pi)) break;
        if (pi <= 3) {
          setext = setextLevel(pl, pi);
          if (setext) { i++; break; }
          if (startsBlock(pl, pi, true)) break;
        }
        if (isTableStart(lines, i)) break;
        para.push(pl.slice(pi));
        i++;
      }
      var text = para.join('\n').trimEnd();
      if (setext) out.push({ t: 'heading', level: setext, c: parseInline(text, ctx) });
      else out.push({ t: 'paragraph', c: parseInline(text, ctx) });
    }
    ctx.gaps = gaps;
    return out;
  }

  function parse(markdown, opts) {
    var text = markdown == null ? '' : String(markdown);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var ctx = { cite: opts && typeof opts.cite === 'function' ? opts.cite : null, gaps: false };
    return parseBlocks(splitLines(text), 0, ctx);
  }

  // ---- HTML output ------------------------------------------------------------------------------------------

  var TARGETS = { _blank: 1, _self: 1, _parent: 1, _top: 1 };

  function anchor(href, title, inner, o, cls, n) {
    var a = '<a' + (cls ? ' class="' + cls + '"' : '') + (n ? ' data-n="' + (n | 0) + '"' : '') + ' href="' + escapeHtml(href) + '"';
    if (title) a += ' title="' + escapeHtml(title) + '"';
    a += ' rel="noopener noreferrer"';
    if (o.target && href.charCodeAt(0) !== 35 && !/^mailto:/i.test(href)) a += ' target="' + o.target + '"';
    return a + '>' + inner + '</a>';
  }

  function renderInline(nodes, o) {
    var s = '';
    for (var k = 0; k < nodes.length; k++) {
      var nd = nodes[k];
      switch (nd.t) {
        case 'text': s += escapeHtml(nd.v); break;
        case 'code': s += '<code>' + escapeHtml(nd.v) + '</code>'; break;
        case 'em': s += '<em>' + renderInline(nd.c, o) + '</em>'; break;
        case 'strong': s += '<strong>' + renderInline(nd.c, o) + '</strong>'; break;
        case 'del': s += '<del>' + renderInline(nd.c, o) + '</del>'; break;
        case 'br': s += '<br>\n'; break;
        case 'soft': s += '\n'; break;
        case 'link': s += anchor(nd.href, nd.title, renderInline(nd.c, o), o, nd.image ? 'pg-img-link' : ''); break;
        case 'cite': s += anchor(nd.href, nd.title, String(nd.n | 0), o, 'pg-cite', nd.n); break;
      }
    }
    return s;
  }

  function renderCode(b) {
    var lang = escapeHtml(b.lang || '');
    return '<pre class="pg-code code"' + (lang ? ' data-lang="' + lang + '"' : '') + ' tabindex="0" role="region" aria-label="' + (lang ? 'Code sample, ' + lang : 'Code sample') + '"><code' +
      (lang ? ' class="lang-' + lang + '"' : '') + '>' + escapeHtml(b.text) + '\n</code></pre>';
  }

  function renderCell(tag, nodes, align, o) {
    return '<' + tag + (tag === 'th' ? ' scope="col"' : '') + (align ? ' align="' + align + '"' : '') + '>' + renderInline(nodes, o) + '</' + tag + '>';
  }
  function renderTable(b, o) {
    o.tables++;
    var s = '<div class="table-wrap pg-table" tabindex="0" role="region" aria-label="Table ' + o.tables + '"><table>\n<thead>\n<tr>';
    var k;
    for (k = 0; k < b.head.length; k++) s += renderCell('th', b.head[k], b.align[k], o);
    s += '</tr>\n</thead>\n';
    if (b.rows.length) {
      s += '<tbody>\n';
      for (var r = 0; r < b.rows.length; r++) {
        s += '<tr>';
        for (k = 0; k < b.rows[r].length; k++) s += renderCell('td', b.rows[r][k], b.align[k], o);
        s += '</tr>\n';
      }
      s += '</tbody>\n';
    }
    return s + '</table></div>';
  }

  function renderList(b, o) {
    var tag = b.ordered ? 'ol' : 'ul';
    var s = '<' + tag + (b.ordered && b.start !== 1 ? ' start="' + (b.start | 0) + '"' : '') + '>\n';
    for (var k = 0; k < b.items.length; k++) {
      var it = b.items[k];
      var task = it.checked === true || it.checked === false;
      s += '<li' + (task ? ' class="pg-task"' : '') + '>';
      if (task) s += '<span class="task-box' + (it.checked ? ' is-done' : '') + '" role="img" aria-label="' + (it.checked ? 'Done' : 'To do') + '"></span> ';
      s += renderBlocks(it.c, o, b.tight);
      var last = it.c.length ? it.c[it.c.length - 1] : null;
      s += (last && (last.t !== 'paragraph' || !b.tight) ? '\n' : '') + '</li>\n';
    }
    return s + '</' + tag + '>';
  }

  function renderBlock(b, o, tight) {
    switch (b.t) {
      case 'heading': {
        var hl = Math.min(6, (b.level | 0) + o.hoff);
        return '<h' + hl + '>' + renderInline(b.c, o) + '</h' + hl + '>';
      }
      case 'paragraph': return tight ? renderInline(b.c, o) : '<p>' + renderInline(b.c, o) + '</p>';
      case 'code': return renderCode(b);
      case 'quote': return '<blockquote>\n' + renderBlocks(b.c, o, false) + '\n</blockquote>';
      case 'hr': return '<hr>';
      case 'list': return renderList(b, o);
      case 'table': return renderTable(b, o);
    }
    return '';
  }
  function renderBlocks(list, o, tight) {
    var parts = [];
    for (var k = 0; k < list.length; k++) parts.push(renderBlock(list[k], o, tight));
    return parts.join('\n');
  }

  function render(markdown, opts) {
    opts = opts || {};
    var target = opts.linkTarget === undefined ? '_blank' : opts.linkTarget;
    var o = { target: target && TARGETS[target] === 1 ? target : '', tables: 0, hoff: Math.max(0, Math.min(5, opts.headingOffset | 0)) };
    try {
      return renderBlocks(parse(markdown, opts), o, false);
    } catch (e) {
      if (opts.throwOnError) throw e;
      return '<p>' + escapeHtml(String(markdown == null ? '' : markdown)).replace(/\n/g, '<br>\n') + '</p>';
    }
  }

  // ---- plain text output ------------------------------------------------------------------------------------

  function rep(ch, n) { return n > 0 ? new Array(n + 1).join(ch) : ''; }

  function textInline(nodes) {
    var s = '';
    for (var k = 0; k < nodes.length; k++) {
      var nd = nodes[k];
      switch (nd.t) {
        case 'text': case 'code': s += nd.v; break;
        case 'em': case 'strong': case 'del': s += textInline(nd.c); break;
        case 'br': s += '\n'; break;
        case 'soft': s += ' '; break;
        case 'link': {
          var label = textInline(nd.c);
          s += nd.auto || label === nd.href ? label : label + ' (' + nd.href + ')';
          break;
        }
        case 'cite': s += '[' + nd.n + ']'; break;
      }
    }
    return s;
  }
  function textBlock(b, tight) {
    switch (b.t) {
      case 'heading': {
        var t = textInline(b.c);
        return b.level === 1 ? t + '\n' + rep('=', Math.min(t.length, 72)) : b.level === 2 ? t + '\n' + rep('-', Math.min(t.length, 72)) : t;
      }
      case 'paragraph': return textInline(b.c);
      case 'code': return b.text.split('\n').map(function (l) { return l ? '    ' + l : ''; }).join('\n');
      case 'quote': return textBlocks(b.c, false).split('\n').map(function (l) { return l ? '> ' + l : '>'; }).join('\n');
      case 'hr': return rep('-', 40);
      case 'list':
        return b.items.map(function (it, idx) {
          var mark = (b.ordered ? b.start + idx + '. ' : '- ') + (it.checked === true ? '[x] ' : it.checked === false ? '[ ] ' : '');
          var gap = rep(' ', mark.length);
          return textBlocks(it.c, b.tight).split('\n').map(function (l, x) { return x === 0 ? (mark + l).trimEnd() : l ? gap + l : ''; }).join('\n');
        }).join(b.tight ? '\n' : '\n\n');
      case 'table': {
        var rows = [b.head].concat(b.rows).map(function (r) {
          return r.map(function (cell) { return textInline(cell).replace(/\s+/g, ' ').trim(); });
        });
        var w = b.head.map(function (x, c) {
          return Math.max(3, Math.min(40, rows.reduce(function (m, r) { return Math.max(m, r[c].length); }, 0)));
        });
        var line = function (r) { return r.map(function (cell, c) { return cell + rep(' ', w[c] - cell.length); }).join(' | ').trimEnd(); };
        var out = [line(rows[0]), w.map(function (x) { return rep('-', x); }).join('-|-')];
        for (var r = 1; r < rows.length; r++) out.push(line(rows[r]));
        return out.join('\n');
      }
    }
    return '';
  }
  function textBlocks(list, tight) {
    return list.map(function (b) { return textBlock(b, tight); }).join(tight ? '\n' : '\n\n');
  }
  function toText(markdown) {
    return textBlocks(parse(markdown, null), false).trim();
  }

  return { render: render, parse: parse, toText: toText, escapeHtml: escapeHtml, safeUrl: safeUrl };
});
