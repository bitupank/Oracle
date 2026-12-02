/* PGX.feed: reads RSS 2.0, Atom 1.0, RSS 1.0 (RDF) and JSON Feed 1.x, App Store lookups and watched pages for the Oracle radar.
   Runs in browsers and Node 22+ with no DOM and no dependencies. Everything it reads is untrusted:
     - DOCTYPE and ENTITY declarations are skipped and never expanded (billion-laughs safe)
     - hand-written scanners with bounded loops and no nested quantifiers; huge, deep or broken input is cut off and
       reported in `warnings` instead of hanging
     - only titles, short summaries (<= 500 chars) and http(s) links are kept; full article bodies are never returned
   API
     parse(text, { baseUrl, sourceId, kind, now, maxItems }) -> { title, items, warnings, format }
        format is found from the content, not from a header: 'rss' | 'atom' | 'rdf' | 'json' | 'html' | 'unknown' | 'empty'
        item: { guid, title, url, summary, publishedAt (ISO or null), author?, sourceName? }
        kind 'gnews' moves the " - Publisher" ending of Google News titles into sourceName
     parseBytes(bytes, { contentType, ...same options }) -> same; decodes by BOM, XML declaration, charset header, then UTF-8
        (windows-1252 when the bytes are not valid UTF-8)
     parseItunes(json, { appId, country, now }) -> [{ guid, title, url, summary, publishedAt, meta }]   one item per app version
     diffText(oldTextOrFingerprint, newText) -> { changed, added, removed, addedCount, removedCount, summary }
     fingerprint(text) -> [short line hashes]: lets a caller keep a baseline without keeping the page text
     tag(item, { sourceTags, keywords }) -> [tag]        canonicalUrl(url)        itemId(sourceId, item)
     googleNewsUrl({ query, hl, gl })        everyToMinutes('6h') -> 360        parseDate(text, now) -> ISO | null
     cleanText(markupOrText, max)   clip(text, max)   decodeEntities(text)   hash(text)   PUBLIC_TAGS   LIMITS
     stripBoilerplate(summary, title) removes "[...]", "(more...)", "Read more", "Continue reading" and WordPress's
        "The post <title> appeared first on <site>." from the end of a summary (parse does this for every summary, never for titles) */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.feed = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  var LIMITS = {
    maxInputChars: 12 * 1024 * 1024, // longer input is cut off and reported
    maxItems: 200,                   // items returned per feed
    scanItems: 1000,                 // entries read before scanning stops (the newest maxItems are kept)
    maxNodes: 200000,
    maxDepth: 64,
    maxTag: 4096,
    maxAttrs: 40,
    maxText: 65536,                  // per element; only a short excerpt is ever used
    title: 240,
    summary: 500
  };
  var PUBLIC_TAGS = ['competitor', 'regulation', 'market', 'design', 'product', 'company', 'ai'];

  // ---- entities ----
  var NAMED = Object.create(null);
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ').forEach(function (nm, i) { NAMED[nm] = String.fromCharCode(160 + i); });
  ('amp:26 lt:3C gt:3E quot:22 apos:27 OElig:152 oelig:153 Scaron:160 scaron:161 Yuml:178 fnof:192 circ:2C6 tilde:2DC ensp:2002 emsp:2003 thinsp:2009 zwnj:200C zwj:200D lrm:200E rlm:200F ndash:2013 mdash:2014 lsquo:2018 rsquo:2019 sbquo:201A ldquo:201C rdquo:201D bdquo:201E dagger:2020 Dagger:2021 bull:2022 hellip:2026 permil:2030 prime:2032 Prime:2033 lsaquo:2039 rsaquo:203A euro:20AC trade:2122 larr:2190 uarr:2191 rarr:2192 darr:2193 harr:2194 minus:2212 asymp:2248 ne:2260 le:2264 ge:2265 infin:221E').split(' ').forEach(function (kv) {
    var p = kv.split(':');
    NAMED[p[0]] = String.fromCharCode(parseInt(p[1], 16));
  });
  // numeric references 128-159 mean windows-1252 characters, as in HTML
  var C1 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

  function fromCode(cp) {
    if (!(cp > 0) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '';
    if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) return '';
    if (cp >= 0x80 && cp <= 0x9f) return C1.charAt(cp - 0x80);
    return String.fromCodePoint(cp);
  }

  // Numeric references, the five XML entities and common HTML names. Unknown names (including anything a DOCTYPE
  // declared) stay as literal text: nothing is ever expanded.
  function decodeEntities(s) {
    s = String(s == null ? '' : s);
    if (s.indexOf('&') < 0) return s;
    return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/g, function (m, dec, hex, name) {
      if (dec) return fromCode(parseInt(dec, 10));
      if (hex) return fromCode(parseInt(hex, 16));
      var v = NAMED[name];
      return v === undefined ? m : v;
    });
  }

  // ---- linear searching helpers: a miss is remembered, so repeated searches never rescan the whole input ----
  function makeFinder(s, needle) {
    var at = -2;
    return function (from) {
      if (at === -1) return -1;
      if (at >= from) return at;
      at = s.indexOf(needle, from);
      return at;
    };
  }
  function makeRegexFinder(s, re) {
    var at = -2;
    return function (from) {
      if (at === -1) return -1;
      if (at >= from) return at;
      re.lastIndex = from;
      var m = re.exec(s);
      at = m ? m.index : -1;
      return at;
    };
  }

  // ---- markup to text ----
  var BLOCK = Object.create(null);
  'address article aside blockquote br dd details div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tbody td tfoot th thead tr ul'.split(' ').forEach(function (t) { BLOCK[t] = 1; });

  function tagName(s, from, to) {
    var i = from;
    if (s.charCodeAt(i) === 47) i++;
    var st = i;
    while (i < to && i - st < 12) {
      var ch = s.charCodeAt(i);
      if (!((ch >= 48 && ch <= 57) || (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122))) break;
      i++;
    }
    return s.slice(st, i).toLowerCase();
  }

  // Removes tags and comments, and drops the contents of script and style. Block tags become a space (or a newline with
  // lines = true); inline tags vanish so that words are not split. One pass, no backtracking.
  function stripTags(s, lines) {
    s = String(s == null ? '' : s);
    if (s.indexOf('<') < 0) return s;
    var n = s.length, out = '', i = 0, last = 0;
    var findGt = makeFinder(s, '>');
    var findCommentEnd = makeFinder(s, '-->');
    var rawEnd = {};
    while (i < n) {
      var lt = s.indexOf('<', i);
      if (lt < 0) break;
      var c = s.charCodeAt(lt + 1);
      if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 47 || c === 33 || c === 63)) { i = lt + 1; continue; }
      out += s.slice(last, lt);
      last = lt;
      if (c === 33 && s.charCodeAt(lt + 2) === 45 && s.charCodeAt(lt + 3) === 45) {
        var ce = findCommentEnd(lt + 4);
        if (ce < 0) { last = n; break; }
        i = last = ce + 3;
        continue;
      }
      var g = findGt(lt + 1);
      if (g < 0 || g - lt > LIMITS.maxTag) { i = lt + 1; continue; } // not a real tag: the '<' stays as text
      var name = tagName(s, lt + 1, g);
      if (c !== 47 && (name === 'script' || name === 'style')) {
        var find = rawEnd[name] || (rawEnd[name] = makeRegexFinder(s, new RegExp('</' + name, 'gi')));
        var e = find(g + 1);
        var g2 = e < 0 ? -1 : findGt(e);
        if (g2 < 0) { last = n; break; } // never closed: drop the rest
        out += ' ';
        i = last = g2 + 1;
        continue;
      }
      out += BLOCK[name] ? (lines ? '\n' : ' ') : '';
      i = last = g + 1;
    }
    return out + s.slice(last);
  }

  var BAD_CHARS = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  function collapse(s) {
    s = s.replace(BAD_CHARS, '').replace(/\s+/g, ' ').trim();
    return s.normalize ? s.normalize('NFC') : s;
  }

  var COMBINING = /[\u0300-\u036f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u200d\ufe0f]/;
  var segmenter = null;
  function wordSegmenter() {
    if (segmenter === null) {
      try { segmenter = new root.Intl.Segmenter('th', { granularity: 'word' }); } catch (e) { segmenter = false; }
    }
    return segmenter;
  }

  // Cuts at a word boundary (a space, or a word break for Thai and CJK) and adds an ellipsis; the result is at most max characters.
  function clip(s, max) {
    s = String(s == null ? '' : s);
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1);
    var lc = cut.charCodeAt(cut.length - 1);
    if (lc >= 0xd800 && lc <= 0xdbff) cut = cut.slice(0, -1);
    for (var guard = 0; guard < 4 && cut.length > 1 && COMBINING.test(s.charAt(cut.length)); guard++) cut = cut.slice(0, -1);
    if (s.charAt(cut.length) !== ' ') {
      var sp = cut.lastIndexOf(' ');
      if (sp >= cut.length * 0.6) cut = cut.slice(0, sp);
      else {
        var seg = wordSegmenter();
        var part = seg && seg.segment(cut).containing(cut.length - 1);
        if (part && part.index >= cut.length * 0.5) cut = cut.slice(0, part.index);
      }
    }
    var end = cut.length;
    while (end > 0 && ' ,;:-\u2013\u2014(['.indexOf(cut.charAt(end - 1)) >= 0) end--;
    return cut.slice(0, end) + '\u2026';
  }

  // Plain text from text that may hold markup, entities or CDATA leftovers. Escaped markup is handled too (second pass).
  function cleanText(input, max) {
    var s = String(input == null ? '' : input);
    if (s.length > 200000) s = s.slice(0, 200000);
    s = stripTags(s);
    if (s.indexOf('&') >= 0) {
      s = decodeEntities(s);
      s = stripTags(s);
    }
    s = collapse(s);
    return max ? clip(s, max) : s;
  }

  // ---- URLs ----
  // Only absolute http(s) links without credentials are accepted; relative links resolve against base.
  function acceptUrl(href, base) {
    href = String(href == null ? '' : href).trim();
    if (!href || href.length > 2048) return '';
    var u;
    try { u = base ? new URL(href, base) : new URL(href); } catch (e) { return ''; }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return '';
    return u.href.length > 2048 ? '' : u.href;
  }

  var TRACKING = /^(?:utm_[a-z0-9_]*|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|ref|ref_src)$/;
  function safeDecode(s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }

  // Lowercase host, no fragment, tracking parameters removed, the rest sorted by name. The original encoding of kept parameters is preserved.
  function canonicalUrl(url) {
    var s = String(url == null ? '' : url).trim();
    if (!s || s.length > 4096) return '';
    var u;
    try { u = new URL(s); } catch (e) { return ''; }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return '';
    u.hash = '';
    if (u.search.length > 1) {
      var parts = u.search.slice(1).split('&', 200);
      var kept = [];
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        var eq = parts[i].indexOf('=');
        var key = eq < 0 ? parts[i] : parts[i].slice(0, eq);
        if (TRACKING.test(safeDecode(key).toLowerCase())) continue;
        kept.push({ key: key, raw: parts[i], at: i });
      }
      kept.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : a.at - b.at; });
      u.search = kept.length ? '?' + kept.map(function (k) { return k.raw; }).join('&') : '';
    }
    return u.href;
  }

  // ---- hashing (not cryptographic): a stable 64-bit hex string ----
  function hex8(n) { return ('00000000' + (n >>> 0).toString(16)).slice(-8); }
  function hash(text) {
    var str = String(text == null ? '' : text);
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return hex8(h2) + hex8(h1);
  }

  function itemId(sourceId, item) {
    item = item || {};
    var key = String(item.guid || '').trim() || canonicalUrl(item.url) || String(item.url || '').trim() || String(item.title || '').trim();
    return hash(String(sourceId || '') + '\n' + key.slice(0, 8192));
  }

  // ---- dates ----
  var MONTH = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  var ZONES = { z: 0, gmt: 0, ut: 0, utc: 0, est: -300, edt: -240, cst: -360, cdt: -300, mst: -420, mdt: -360, pst: -480, pdt: -420,
    sgt: 480, hkt: 480, myt: 480, pht: 480, wita: 480, awst: 480, ict: 420, wib: 420, jst: 540, kst: 540, wit: 540,
    acst: 570, aest: 600, acdt: 630, aedt: 660, nzst: 720, nzdt: 780, cet: 60, cest: 120, eet: 120, eest: 180, msk: 180 };
  var ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt\s](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
  var CLOCK = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?$/;

  function nowMs(now) {
    var v = typeof now === 'function' ? now() : now;
    if (v instanceof Date) v = v.getTime();
    return typeof v === 'number' && isFinite(v) ? v : Date.now();
  }

  // '+0800', '+08:00', '+8', 'Z', 'GMT', 'GMT+8', 'EST'; unknown abbreviations are read as UTC. Returns minutes east of UTC, or null.
  function zoneOffset(tok) {
    var t = String(tok).trim().toLowerCase();
    if (!t) return 0;
    var m = /^(?:gmt|utc|ut)?([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(t);
    if (m) return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + (m[3] ? +m[3] : 0));
    if (ZONES[t] !== undefined) return ZONES[t];
    return /^[a-z]{1,5}$/.test(t) ? 0 : null;
  }

  function toTime(y, mo, d, H, M, S, off) {
    if (!(y >= 1990 && y <= 2200) || mo < 0 || mo > 11 || d < 1 || d > 31 || H > 23 || M > 59 || S > 60 || off === null) return null;
    var t = Date.UTC(y, mo, d, H, M, S > 59 ? 59 : S);
    var chk = new Date(t);
    if (chk.getUTCDate() !== d || chk.getUTCMonth() !== mo) return null; // 31 Feb and the like
    return t - off * 60000;
  }

  // RFC 822 / 2822 and the common loose variants: "Tue, 10 Jun 2003 04:00:00 GMT", "10 Jun 2003", "June 10, 2003 4:00 PM +0800".
  function parseLoose(text) {
    var tok = text.replace(/\([^)]{0,40}\)/g, ' ').replace(/,/g, ' ').trim().split(/\s+/);
    if (tok.length < 3 || tok.length > 9) return null;
    var i = 0, d, mo, ys;
    var monthOf = function (w) { return /^[A-Za-z]{3,9}\.?$/.test(w) ? MONTH[w.slice(0, 3).toLowerCase()] : undefined; };
    if (/^[A-Za-z]{3,9}\.?$/.test(tok[0]) && monthOf(tok[0]) === undefined) i++; // weekday
    var a = tok[i], b = tok[i + 1], c = tok[i + 2];
    if (a === undefined || b === undefined || c === undefined) return null;
    if (/^\d{1,2}$/.test(a)) { d = +a; mo = monthOf(b); ys = c; }
    else { mo = monthOf(a); d = /^\d{1,2}(?:st|nd|rd|th)?$/i.test(b) ? parseInt(b, 10) : NaN; ys = c; }
    if (mo === undefined || !(d >= 1) || !/^\d{2,4}$/.test(ys)) return null;
    var y = +ys;
    if (ys.length === 2) y += y < 50 ? 2000 : 1900; else if (ys.length === 3) y += 1900;
    i += 3;
    var H = 0, M = 0, S = 0, m = i < tok.length ? CLOCK.exec(tok[i]) : null;
    if (m) {
      H = +m[1]; M = +m[2]; S = m[3] ? +m[3] : 0;
      i++;
      if (i < tok.length && /^[ap]\.?m\.?$/i.test(tok[i])) {
        var pm = tok[i].charAt(0).toLowerCase() === 'p';
        if (H < 1 || H > 12) return null;
        H = (H % 12) + (pm ? 12 : 0);
        i++;
      }
    }
    var off = 0;
    if (i < tok.length) { off = zoneOffset(tok[i]); i++; }
    if (i < tok.length) return null;
    return toTime(y, mo, d, H, M, S, off);
  }

  // RFC 822 and ISO 8601 text to an ISO string. Dates in the future are clamped to now, anything unreadable gives null.
  function parseDate(text, now) {
    var s = String(text == null ? '' : text).trim();
    if (!s || s.length > 80) return null;
    var t = null, m = ISO_DATE.exec(s);
    if (m) {
      t = toTime(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), m[8] ? zoneOffset(m[8]) : 0);
      if (t !== null && m[7]) t += Math.floor(+('0.' + m[7]) * 1000); // fraction of a second
    } else {
      t = parseLoose(s);
    }
    if (t === null || !isFinite(t)) return null;
    var cap = nowMs(now);
    return new Date(t > cap ? cap : t).toISOString();
  }

  // '1h' -> 60, '6h' -> 360, '1d' -> 1440, '7d' -> 10080; null when the text is not a number followed by m, h, d or w.
  function everyToMinutes(every) {
    var m = /^\s*(\d{1,4})\s*(m|min|h|hr|d|w)\s*$/i.exec(String(every == null ? '' : every));
    if (!m || +m[1] < 1) return null;
    var u = m[2].toLowerCase();
    return +m[1] * (u === 'h' || u === 'hr' ? 60 : u === 'd' ? 1440 : u === 'w' ? 10080 : 1);
  }

  // The URL Google News serves its RSS search from, for example hl 'en-SG', gl 'SG' -> ...&hl=en-SG&gl=SG&ceid=SG:en
  function googleNewsUrl(opts) {
    opts = opts || {};
    var query = String(opts.query == null ? (opts.q == null ? '' : opts.q) : opts.query).replace(/\s+/g, ' ').trim();
    if (!query) throw new TypeError('A Google News address needs a search query.');
    var gl = opts.gl ? String(opts.gl).trim().toUpperCase() : '';
    var hl = opts.hl ? String(opts.hl).trim() : '';
    if (gl && !/^[A-Z]{2}$/.test(gl)) throw new TypeError('gl must be a two-letter country code such as SG.');
    if (hl && !/^[a-z]{2,3}(?:-[A-Za-z]{2})?$/.test(hl)) throw new TypeError('hl must be a language code such as en-SG or vi.');
    if (!hl) hl = gl ? 'en-' + gl : 'en-US';
    if (!gl) gl = hl.indexOf('-') > 0 ? hl.slice(hl.indexOf('-') + 1).toUpperCase() : 'US';
    return 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=' + hl + '&gl=' + gl + '&ceid=' + gl + ':' + hl.split('-')[0];
  }

  // ---- tolerant XML scanner: builds a small tree, never expands entities, never recurses on input depth ----
  function isSpace(c) { return c === 32 || c === 9 || c === 10 || c === 13 || c === 12; }
  function isNameStart(c) { return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 58 || c > 127; }
  var VOID = Object.create(null);
  'br hr img meta input col area embed wbr param'.split(' ').forEach(function (t) { VOID[t] = 1; });

  function normName(raw) {
    var n = raw.trim().toLowerCase();
    if (n.length > 64) n = n.slice(0, 64);
    var i = n.indexOf(':');
    if (i > 0) {
      var p = n.slice(0, i);
      if (p === 'atom' || p === 'a10' || p === 'rss') n = n.slice(i + 1);
    }
    return n;
  }

  function parseAttrs(t, i) {
    var out = null, n = t.length, count = 0;
    while (i < n && count < LIMITS.maxAttrs) {
      var prev = i;
      while (i < n && isSpace(t.charCodeAt(i))) i++;
      if (i >= n) break;
      var st = i, ch;
      while (i < n && !isSpace(ch = t.charCodeAt(i)) && ch !== 61) i++;
      var key = t.slice(st, i).toLowerCase();
      while (i < n && isSpace(t.charCodeAt(i))) i++;
      var val = '';
      if (t.charCodeAt(i) === 61) {
        i++;
        while (i < n && isSpace(t.charCodeAt(i))) i++;
        var q = t.charCodeAt(i);
        if (q === 34 || q === 39) {
          var e = t.indexOf(t.charAt(i), i + 1);
          if (e < 0) e = n;
          val = t.slice(i + 1, e);
          i = e + 1;
        } else {
          st = i;
          while (i < n && !isSpace(t.charCodeAt(i))) i++;
          val = t.slice(st, i);
        }
      }
      if (key) {
        out = out || Object.create(null);
        out[key] = decodeEntities(val);
        count++;
      }
      if (i === prev) i++;
    }
    return out;
  }

  function scan(s, warn) {
    var n = s.length;
    var stack = [{ n: '#root', a: null, c: [], len: 0 }];
    var items = [];
    var nodes = 0, scanned = 0, pos = 0, stop = false, declared = false;
    var findGt = makeFinder(s, '>');
    var findBracket = makeFinder(s, '[');
    var findCdataEnd = makeFinder(s, ']]>');
    var findCommentEnd = makeFinder(s, '-->');
    var findPiEnd = makeFinder(s, '?>');
    var findSubsetEnd = makeRegexFinder(s, /\]\s*>/g);

    function addText(text) {
      var t = stack[stack.length - 1];
      if (!text || t.len >= LIMITS.maxText) return;
      if (t.len + text.length > LIMITS.maxText) text = text.slice(0, LIMITS.maxText - t.len);
      t.len += text.length;
      var k = t.c.length - 1;
      if (k >= 0 && typeof t.c[k] === 'string') t.c[k] += text; else t.c.push(text);
    }
    function inItem() {
      for (var k = stack.length - 1; k > 0; k--) if (stack[k].n === 'item' || stack[k].n === 'entry') return true;
      return false;
    }
    function closeTo(len) { // an end tag closes everything opened inside it; unclosed items still count (cut-off feeds)
      while (stack.length > len) {
        var nd = stack.pop();
        if ((nd.n === 'item' || nd.n === 'entry') && !inItem()) {
          items.push(nd);
          if (++scanned >= LIMITS.scanItems) stop = true;
        }
      }
    }

    while (pos < n && !stop) {
      var lt = s.indexOf('<', pos);
      if (lt < 0) { addText(decodeEntities(s.slice(pos, pos + LIMITS.maxText))); break; }
      if (lt > pos) addText(decodeEntities(s.slice(pos, Math.min(lt, pos + LIMITS.maxText))));
      var c1 = s.charCodeAt(lt + 1);
      if (c1 === 33) {
        if (s.charCodeAt(lt + 2) === 45 && s.charCodeAt(lt + 3) === 45) {
          var ce = findCommentEnd(lt + 4);
          if (ce < 0) { warn('The feed ends inside a comment.'); break; }
          pos = ce + 3;
        } else if (s.startsWith('<![CDATA[', lt)) {
          var de = findCdataEnd(lt + 9);
          addText(s.slice(lt + 9, Math.min(de < 0 ? n : de, lt + 9 + LIMITS.maxText)));
          if (de < 0) { warn('The feed ends inside a CDATA section.'); break; }
          pos = de + 3;
        } else { // DOCTYPE and other declarations are skipped and never expanded
          var gd = findGt(lt + 2);
          var br = findBracket(lt + 2);
          if (br >= 0 && (gd < 0 || br < gd)) {
            if (!declared) { declared = true; warn('The feed declares its own entities (DOCTYPE). Oracle ignores them, so any &name; stays as plain text.'); }
            var se = findSubsetEnd(br);
            gd = se < 0 ? -1 : findGt(se);
          }
          if (gd < 0) { warn('The feed ends inside a declaration.'); break; }
          pos = gd + 1;
        }
      } else if (c1 === 63) {
        var pe = findPiEnd(lt + 2);
        if (pe < 0) break;
        pos = pe + 2;
      } else if (c1 === 47) {
        var ge = findGt(lt + 2);
        if (ge < 0 || ge - lt > LIMITS.maxTag) { addText('<'); pos = lt + 1; continue; }
        var nm = normName(s.slice(lt + 2, ge));
        for (var k = stack.length - 1; k > 0; k--) if (stack[k].n === nm) { closeTo(k); break; }
        pos = ge + 1;
      } else if (isNameStart(c1)) {
        var gs = findGt(lt + 1);
        if (gs < 0 || gs - lt > LIMITS.maxTag) { addText('<'); pos = lt + 1; continue; }
        var inner = s.slice(lt + 1, gs);
        var selfClose = inner.charCodeAt(inner.length - 1) === 47;
        if (selfClose) inner = inner.slice(0, -1);
        var ne = 0;
        while (ne < inner.length && !isSpace(inner.charCodeAt(ne))) ne++;
        var node = { n: normName(inner.slice(0, ne)), a: ne < inner.length ? parseAttrs(inner, ne) : null, c: [], len: 0 };
        if (++nodes > LIMITS.maxNodes) { warn('The feed has more elements than Oracle reads, so the rest was skipped.'); break; }
        stack[stack.length - 1].c.push(node);
        if (!selfClose && !VOID[node.n]) {
          if (stack.length >= LIMITS.maxDepth) { warn('The feed nests elements too deeply, so the rest was skipped.'); break; }
          stack.push(node);
        }
        pos = gs + 1;
      } else {
        addText('<');
        pos = lt + 1;
      }
    }
    var rootNode = stack[0];
    closeTo(1);
    if (stop) warn('The feed has more than ' + LIMITS.scanItems + ' entries; Oracle read the first ' + LIMITS.scanItems + '.');
    return { root: rootNode, items: items };
  }

  function textOf(nd, max) {
    var parts = [], total = 0;
    (function walk(x, depth) {
      for (var i = 0; i < x.c.length && total < max; i++) {
        var ch = x.c[i];
        if (typeof ch === 'string') { parts.push(ch); total += ch.length; }
        else if (depth < 8) {
          if (BLOCK[ch.n]) parts.push(' ');
          walk(ch, depth + 1);
          if (BLOCK[ch.n]) parts.push(' ');
        }
      }
    })(nd, 0);
    var out = parts.join('');
    return out.length > max ? out.slice(0, max) : out;
  }

  function kidsOf(nd) { // direct child elements by name; Media RSS groups count as part of the item
    var m = Object.create(null);
    function add(x, into) {
      for (var i = 0; i < x.c.length; i++) {
        var ch = x.c[i];
        if (typeof ch !== 'string') (into[ch.n] || (into[ch.n] = [])).push(ch);
      }
    }
    add(nd, m);
    var g = m['media:group'];
    if (g) {
      var inner = Object.create(null);
      add(g[0], inner);
      for (var key in inner) if (!m[key]) m[key] = inner[key];
    }
    return m;
  }

  function pickText(m, names, max) {
    for (var i = 0; i < names.length; i++) {
      var list = m[names[i]];
      for (var j = 0; list && j < list.length && j < 3; j++) {
        var t = textOf(list[j], max);
        if (t.trim()) return t;
      }
    }
    return '';
  }

  // The article link: Atom rel="alternate", RSS <link> text, FeedBurner's original link, then a URL-shaped guid or id.
  function pickLink(m, base, about) {
    var good = [], other = [], origin = m['feedburner:origlink'];
    if (origin) good.push([textOf(origin[0], 2048), base]);
    var links = m.link || [];
    for (var i = 0; i < links.length && i < 20; i++) {
      var a = links[i].a;
      if (a && a.href !== undefined) {
        if ((a.rel || 'alternate').trim().toLowerCase() !== 'alternate') continue;
        var type = (a.type || '').toLowerCase();
        (!type || type.indexOf('html') >= 0 ? good : other).push([a.href, a['xml:base'] ? acceptUrl(a['xml:base'], base) || base : base]);
      } else {
        good.push([textOf(links[i], 2048), base]);
      }
    }
    var all = good.concat(other);
    for (var k = 0; k < all.length; k++) {
      var u = acceptUrl(all[k][0], all[k][1]);
      if (u) return u;
    }
    var last = [pickText(m, ['guid', 'id'], 2048).trim(), about || ''];
    for (var j = 0; j < last.length; j++) if (/^https?:\/\//i.test(last[j])) { var v = acceptUrl(last[j]); if (v) return v; }
    return '';
  }

  var DATE_NAMES = ['pubdate', 'published', 'dc:date', 'dcterms:issued', 'dcterms:created', 'date', 'updated', 'dcterms:modified', 'issued', 'created', 'modified'];
  function pickDate(m, now) {
    for (var i = 0; i < DATE_NAMES.length; i++) {
      var list = m[DATE_NAMES[i]];
      for (var j = 0; list && j < list.length && j < 2; j++) {
        var d = parseDate(textOf(list[j], 80), now);
        if (d) return d;
      }
    }
    return null;
  }

  function pickAuthor(m) {
    var list = m.author || m['dc:creator'];
    if (!list) return '';
    var nd = list[0], name = kidsOf(nd).name;
    var t = cleanText(name ? textOf(name[0], 200) : textOf(nd, 200));
    if (t.indexOf('@') >= 0) { // "mail@example.com (Jo Smith)" or "Jo (jo@example.com)": keep the name, never the address
      t = t.replace(/[^\s()<>]{1,80}@[^\s()<>]{1,80}/g, ' ').replace(/\(\s*\)|<\s*>/g, ' ').trim();
      if (t.charAt(0) === '(' && t.charAt(t.length - 1) === ')') t = t.slice(1, -1);
    }
    return clip(t.replace(/\s+/g, ' ').trim(), 120);
  }

  var SEPARATORS = [' - ', ' \u2013 ', ' \u2014 ', ' | ', ' \u00b7 '];
  function stripPublisher(title, publisher) {
    var lt = title.toLowerCase(), lp = publisher.toLowerCase();
    for (var i = 0; i < SEPARATORS.length; i++) {
      var tail = SEPARATORS[i] + lp;
      if (lt.length > tail.length && lt.slice(-tail.length) === tail) return title.slice(0, title.length - tail.length).trim();
    }
    return title;
  }
  function normKey(s) { return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }

  // ---- boilerplate at the end of summaries (WordPress and similar) ----
  // "[...]", "(more...)", "Read more", "Continue reading ->" and "The post X appeared first on Y." are not part of what the
  // publisher said, so they are cut from the end of a summary (never from a title). An excerpt that was cut off keeps an ellipsis.
  var MORE_PHRASES = ['read more', 'read the full article', 'read the full story', 'read the full post', 'read full article', 'read full story', 'read the rest', 'continue reading', 'keep reading', 'click here to read more', 'view full post'];
  var TITLE_LEADS = ['continue reading ', 'read more about ', 'keep reading '];
  var TAIL_GLYPHS = ' \u00a0\u2192\u00bb\u203a>|\u2014\u2013-:\u00b7';
  var BREAKS = '.!?\u2026]\u00bb>|\u2014\u2013:)';

  function asciiLower(s) { return s.replace(/[A-Z]+/g, function (m) { return m.toLowerCase(); }); } // same length as s
  function looseKey(s) { return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }                // letters and digits only
  function sameTitle(a, b) { // a footer may quote the title in full while the item title was clipped
    a = looseKey(a);
    b = looseKey(b);
    if (!a || !b) return false;
    return a === b || (Math.min(a.length, b.length) >= 8 && (a.indexOf(b) === 0 || b.indexOf(a) === 0));
  }
  function trimTail(s) {
    var e = s.length;
    while (e > 0 && TAIL_GLYPHS.indexOf(s.charAt(e - 1)) >= 0) e--;
    return s.slice(0, e);
  }
  function endsSentence(s) {
    var e = s.length;
    while (e > 0 && '"\'\u201d\u2019)]\u00bb'.indexOf(s.charAt(e - 1)) >= 0) e--;
    return e > 0 && '.!?\u2026\u3002\uff01\uff1f'.indexOf(s.charAt(e - 1)) >= 0;
  }
  function onlyDots(t) {
    if (!t || t.length > 4) return false;
    for (var i = 0; i < t.length; i++) if (t.charAt(i) !== '.' && t.charAt(i) !== '\u2026') return false;
    return true;
  }

  // Where "The post X appeared first on Y." starts, when it ends the text and X is this item's title; otherwise -1.
  function footerAt(s, low, title) {
    var k = Math.max(low.lastIndexOf(' appeared first on '), low.lastIndexOf(' first appeared on '));
    if (k < 0 || s.length - k > 260) return -1;
    var start = low.lastIndexOf('the post ', k);
    if (start < 0 || k - start > 320 || (start > 0 && /[A-Za-z0-9]/.test(s.charAt(start - 1)))) return -1;
    var quoted = s.slice(start + 9, k);
    if (!quoted.trim()) return -1;
    if (title ? !sameTitle(quoted, title) : quoted.length > 200) return -1;
    return start;
  }

  // "[...]", "[ ... ]", "(more...)" at the end
  function markerAt(s, low) {
    var open = s.charAt(s.length - 1) === ']' ? '[' : s.charAt(s.length - 1) === ')' ? '(' : '';
    if (!open) return -1;
    var at = s.lastIndexOf(open, s.length - 2);
    if (at < 0 || s.length - at > 16) return -1;
    var inner = low.slice(at + 1, -1).trim();
    if (open === '(') {
      if (inner.indexOf('more') !== 0) return -1;
      inner = inner.slice(4).trim();
    }
    return onlyDots(inner) ? at : -1;
  }

  // "Read more", "Continue reading", "Continue reading "Title" ->" at the end. A lower-case phrase only counts after a sentence break.
  function readMoreAt(s, low, title) {
    var e = low.length;
    while (e > 0 && (TAIL_GLYPHS.indexOf(low.charAt(e - 1)) >= 0 || '.\u2026'.indexOf(low.charAt(e - 1)) >= 0)) e--;
    var head = low.slice(0, e), i, at;
    var boundary = function (pos) {
      var j = pos - 1;
      while (j >= 0 && s.charAt(j) === ' ') j--;
      if (j < 0 || BREAKS.indexOf(s.charAt(j)) >= 0) return true;
      return /[A-Z]/.test(s.charAt(pos)) && j < pos - 1; // "Read more" as a separate, capitalised link text
    };
    for (i = 0; i < MORE_PHRASES.length; i++) {
      var p = MORE_PHRASES[i];
      at = head.length - p.length;
      if (at >= 0 && head.slice(at) === p && boundary(at)) return at;
    }
    if (!title) return -1;
    for (i = 0; i < TITLE_LEADS.length; i++) {
      at = head.lastIndexOf(TITLE_LEADS[i]);
      if (at >= 0 && head.length - at <= 300 && boundary(at) && sameTitle(s.slice(at + TITLE_LEADS[i].length, e), title)) return at;
    }
    return -1;
  }

  function stripBoilerplate(text, title) {
    var s = String(text == null ? '' : text).trim(), cut = false;
    for (var round = 0; round < 8 && s; round++) {
      var low = asciiLower(s);
      var at = footerAt(s, low, title);
      if (at >= 0) { s = s.slice(0, at).trim(); continue; }
      at = markerAt(s, low);
      if (at >= 0) { s = trimTail(s.slice(0, at)).trim(); cut = true; continue; }
      at = readMoreAt(s, low, title);
      if (at >= 0) { s = trimTail(s.slice(0, at)).trim(); cut = true; continue; }
      break;
    }
    return cut && s && !endsSentence(s) ? s + '\u2026' : s;
  }

  // One raw entry becomes the public item shape; null when nothing useful is left (no title and no summary).
  function finishItem(r, ctx) {
    var title = cleanText(r.title);
    var summary = stripBoilerplate(cleanText(r.summary), title); // WordPress footers and "Read more" tails; titles are left alone
    var publisher = cleanText(r.publisher, 120);
    if (ctx.kind === 'gnews' && publisher && title) title = stripPublisher(title, publisher);
    if (summary && title) {
      var tk = normKey(title), sk = normKey(summary);
      if (sk === tk || (tk && sk.indexOf(tk) === 0 && sk.length - tk.length <= 60)) summary = ''; // Google News repeats the headline
    }
    if (!title && summary) {
      title = clip(summary, 100);
      if (summary.length <= 100) summary = '';
    }
    if (!title) return null;
    var item = {
      guid: String(r.guid || '').trim().slice(0, 1024),
      title: clip(title, LIMITS.title),
      url: r.url || '',
      summary: clip(summary, LIMITS.summary),
      publishedAt: r.date || null
    };
    var author = r.author ? cleanText(r.author, 120) : '';
    if (author) item.author = author;
    if (publisher) item.sourceName = publisher;
    return item;
  }

  function entryOf(nd, ctx) { // RSS 2.0 item, RSS 1.0 item or Atom entry
    var m = kidsOf(nd);
    var xb = nd.a && nd.a['xml:base'];
    var base = xb ? acceptUrl(xb, ctx.base) || ctx.base : ctx.base;
    var summary = pickText(m, ['description', 'summary', 'dc:description', 'media:description', 'itunes:summary'], 8192);
    if (!summary) summary = pickText(m, ['content:encoded', 'content'], 12000).slice(0, 12000); // only an excerpt of it is ever used
    return {
      guid: pickText(m, ['guid', 'id'], 1024).trim() || (nd.a && nd.a['rdf:about']) || '',
      title: pickText(m, ['title', 'dc:title'], 2000),
      url: pickLink(m, base, nd.a && nd.a['rdf:about']),
      summary: summary,
      date: pickDate(m, ctx.now),
      author: pickAuthor(m),
      publisher: m.source ? textOf(m.source[0], 200) : ''
    };
  }

  function pickNewest(list, max) { // more entries than we keep: keep the newest, in document order
    if (list.length <= max) return list;
    var idx = list.map(function (it, i) { return { i: i, t: it.publishedAt ? Date.parse(it.publishedAt) : -1 }; });
    idx.sort(function (a, b) { return b.t - a.t || a.i - b.i; });
    return idx.slice(0, max).map(function (x) { return x.i; }).sort(function (a, b) { return a - b; }).map(function (i) { return list[i]; });
  }

  function parseJsonFeed(text, ctx, warn) {
    var data;
    try { data = JSON.parse(text); } catch (e) { warn('This looks like JSON but could not be read; it may be cut off.'); return null; }
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.items)) { warn('This is JSON, but not a JSON Feed.'); return null; }
    var str = function (v) { return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''; };
    var home = acceptUrl(str(data.home_page_url), ctx.base) || ctx.base;
    var out = [];
    for (var i = 0; i < data.items.length && i < LIMITS.scanItems; i++) {
      var it = data.items[i];
      if (!it || typeof it !== 'object') continue;
      var who = Array.isArray(it.authors) && it.authors[0] ? it.authors[0] : it.author;
      out.push({
        guid: str(it.id),
        title: str(it.title),
        url: acceptUrl(str(it.url), home) || acceptUrl(str(it.external_url), home),
        summary: str(it.summary) || str(it.content_text).slice(0, 4000) || str(it.content_html).slice(0, 12000),
        date: parseDate(str(it.date_published) || str(it.date_modified), ctx.now),
        author: who && typeof who === 'object' ? str(who.name) : '',
        publisher: ''
      });
    }
    return { title: cleanText(str(data.title), LIMITS.title), entries: out };
  }

  function decodeFeedBytes(bytes, contentType, warn) {
    var b = bytes instanceof Uint8Array ? bytes : bytes && bytes.buffer ? new Uint8Array(bytes.buffer, bytes.byteOffset || 0, bytes.byteLength) : new Uint8Array(bytes || 0);
    if (b.length > LIMITS.maxInputChars) {
      var end = LIMITS.maxInputChars;
      while (end > 0 && (b[end - 1] & 0xc0) === 0x80) end--; // do not cut a UTF-8 character in half
      if (end > 0 && b[end - 1] >= 0xc0) end--;
      b = b.subarray(0, end);
      warn('The feed is larger than ' + Math.round(LIMITS.maxInputChars / 1048576) + ' MB, so Oracle read only the first part.');
    }
    var label = '';
    if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) label = 'utf-8';
    else if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) label = 'utf-16le';
    else if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) label = 'utf-16be';
    else if (b.length >= 4 && b[0] === 0x3c && b[1] === 0 && b[2] === 0x3f && b[3] === 0) label = 'utf-16le';
    else if (b.length >= 4 && b[0] === 0 && b[1] === 0x3c && b[2] === 0 && b[3] === 0x3f) label = 'utf-16be';
    if (!label) {
      var peek = '';
      for (var i = 0; i < b.length && i < 400; i++) peek += String.fromCharCode(b[i]);
      var m = /^\s*<\?xml[^>]*?\bencoding\s*=\s*["']([A-Za-z0-9._-]{1,40})["']/.exec(peek);
      var h = /charset\s*=\s*["']?([A-Za-z0-9._-]{1,40})/i.exec(String(contentType || ''));
      label = m ? m[1] : h ? h[1] : 'utf-8';
    }
    label = label.toLowerCase();
    // Node decodes 0x80-0x9F of the single-byte Latin labels as control characters; browsers map them to windows-1252 letters.
    var decode = function (lab, fatal) {
      var text = new TextDecoder(lab, fatal ? { fatal: true } : undefined).decode(b);
      return lab.indexOf('utf') === 0 ? text : text.replace(/[\u0080-\u009f]/g, function (c) { return C1.charAt(c.charCodeAt(0) - 0x80); });
    };
    try {
      if (label === 'utf-8' || label === 'utf8') {
        try { return decode('utf-8', true); } catch (e) {
          warn('The feed says it is UTF-8 but contains bytes that are not, so Oracle read it as windows-1252.');
          return decode('windows-1252');
        }
      }
      return decode(label);
    } catch (e) {
      warn('The feed names a text encoding (' + label + ') that is not available here, so Oracle read it as UTF-8.');
      return decode('utf-8');
    }
  }

  var HTML_ROOTS = { html: 1, head: 1, body: 1, title: 1, div: 1, p: 1, center: 1, h1: 1, h2: 1, table: 1, pre: 1, span: 1, a: 1, font: 1, meta: 1, style: 1, script: 1 };

  function firstElement(nd) {
    for (var i = 0; i < nd.c.length; i++) if (typeof nd.c[i] !== 'string') return nd.c[i];
    return null;
  }

  function feedTitle(rootEl) {
    if (!rootEl) return '';
    var m = kidsOf(rootEl);
    return cleanText(pickText(m.channel ? kidsOf(m.channel[0]) : m, ['title'], 2000), LIMITS.title);
  }

  function run(input, opts, warnings) {
    var warn = function (msg) { if (warnings.length < 20 && warnings.indexOf(msg) < 0) warnings.push(msg); };
    var s = typeof input === 'string' ? input : input == null ? '' : String(input);
    if (s.length > LIMITS.maxInputChars) {
      s = s.slice(0, LIMITS.maxInputChars);
      warn('The feed is larger than ' + Math.round(LIMITS.maxInputChars / 1048576) + ' MB, so Oracle read only the first part.');
    }
    var ctx = { base: opts.baseUrl ? acceptUrl(opts.baseUrl) : '', kind: opts.kind || '', now: opts.now };
    var max = opts.maxItems > 0 ? Math.min(Math.floor(opts.maxItems), LIMITS.maxItems) : LIMITS.maxItems;
    var res = { title: '', items: [], warnings: warnings, format: 'unknown' };
    var start = 0;
    while (start < s.length && start < 4096 && (s.charCodeAt(start) <= 32 || s.charCodeAt(start) === 0xfeff)) start++;
    var first = s.charAt(start), entries = null;
    if (!first) {
      res.format = 'empty';
      warn('The feed is empty.');
      return res;
    }
    if (first === '{' || first === '[') {
      var js = parseJsonFeed(s, ctx, warn);
      if (js) { res.format = 'json'; res.title = js.title; entries = js.entries; }
    } else if (first === '<') {
      var tree = scan(s, warn);
      var rootEl = firstElement(tree.root);
      var rn = rootEl ? rootEl.n : '';
      if (rn === 'rss') res.format = 'rss';
      else if (rn === 'feed') res.format = 'atom';
      else if (rn === 'rdf:rdf' || rn === 'rdf') res.format = 'rdf';
      else if (tree.items.length) res.format = tree.items[0].n === 'entry' ? 'atom' : 'rss';
      else if (HTML_ROOTS[rn]) res.format = 'html';
      if (res.format === 'html') warn('This is a web page, not a feed.');
      else if (res.format === 'unknown') warn('This is XML, but not an RSS, Atom or RDF feed.');
      else {
        var xb = rootEl && rootEl.a && rootEl.a['xml:base'];
        if (xb) ctx.base = acceptUrl(xb, ctx.base) || ctx.base;
        res.title = feedTitle(rootEl);
        entries = tree.items.map(function (nd) { return entryOf(nd, ctx); });
      }
    } else {
      warn('This is plain text, not a feed.');
    }
    if (!entries) return res;
    var items = [], skipped = 0, noLink = 0;
    for (var i = 0; i < entries.length; i++) {
      var it = finishItem(entries[i], ctx);
      if (!it) skipped++;
      else {
        if (!it.url) noLink++;
        items.push(it);
      }
    }
    if (skipped) warn(skipped + (skipped === 1 ? ' entry had' : ' entries had') + ' no title and was skipped.');
    if (noLink) warn(noLink + (noLink === 1 ? ' entry has' : ' entries have') + ' no usable web link.');
    if (items.length > max) warn('The feed has more than ' + max + ' entries; Oracle kept the newest ' + max + '.');
    res.items = pickNewest(items, max);
    return res;
  }

  function parse(text, opts) {
    return run(text, opts || {}, []);
  }

  function parseBytes(bytes, opts) {
    opts = opts || {};
    var warnings = [];
    var text = decodeFeedBytes(bytes, opts.contentType, function (m) { warnings.push(m); });
    return run(text, opts, warnings);
  }

  // ---- App Store lookup (https://itunes.apple.com/lookup?id=...&country=...) ----
  function parseItunes(json, opts) {
    opts = opts || {};
    var data = json;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch (e) { return []; }
    }
    var results = data && Array.isArray(data.results) ? data.results : [];
    var want = opts.appId != null && opts.appId !== '' ? String(opts.appId) : '';
    var num = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : null; };
    var out = [];
    for (var i = 0; i < results.length && i < 50; i++) {
      var r = results[i];
      if (!r || typeof r !== 'object') continue;
      var id = r.trackId != null ? String(r.trackId) : want;
      if (!id || (want && id !== want)) continue;
      var version = cleanText(typeof r.version === 'string' || typeof r.version === 'number' ? String(r.version) : '', 40);
      if (!version) continue;
      var name = cleanText(r.trackName || r.trackCensoredName || r.bundleId || '', 120) || id;
      var meta = {
        appId: id,
        version: version,
        averageUserRating: num(r.averageUserRating),
        userRatingCount: num(r.userRatingCount),
        averageUserRatingForCurrentVersion: num(r.averageUserRatingForCurrentVersion),
        userRatingCountForCurrentVersion: num(r.userRatingCountForCurrentVersion)
      };
      if (opts.country) meta.country = String(opts.country).toLowerCase();
      out.push({
        guid: id + ':' + version,
        title: clip(name + ' ' + version + ' released', LIMITS.title),
        summary: cleanText(r.releaseNotes, LIMITS.summary),
        url: acceptUrl(r.trackViewUrl),
        publishedAt: parseDate(r.currentVersionReleaseDate, opts.now),
        meta: meta
      });
    }
    return out;
  }

  // ---- page changes: line based, whitespace noise ignored ----
  var MAX_DIFF_LINES = 5000;
  function linesOf(text) {
    var raw = String(text == null ? '' : text).split(/\r\n|\r|\n/, MAX_DIFF_LINES), out = [];
    for (var i = 0; i < raw.length; i++) {
      var l = raw[i].replace(/\s+/g, ' ').trim();
      if (l) out.push(l.length > 1000 ? l.slice(0, 1000) : l);
    }
    return out;
  }

  // Short hashes of the normalised lines: a baseline that holds no page text.
  function fingerprint(text) {
    return linesOf(text).map(function (l) { return hash(l).slice(0, 10); });
  }

  // oldText may be text or a fingerprint(); with a fingerprint the removed lines are only counted, not listed.
  function diffText(oldText, newText, opts) {
    var cap = opts && opts.maxLines > 0 ? opts.maxLines : 50;
    var fp = Array.isArray(oldText);
    var keyOf = function (l) { return fp ? hash(l).slice(0, 10) : l; };
    var newLines = linesOf(newText);
    var oldLines = fp ? null : linesOf(oldText);
    var left = new Map();
    var oldKeys = fp ? oldText : oldLines;
    for (var i = 0; i < oldKeys.length; i++) left.set(oldKeys[i], (left.get(oldKeys[i]) || 0) + 1);
    var added = [], addedCount = 0;
    for (var j = 0; j < newLines.length; j++) {
      var k = keyOf(newLines[j]), c = left.get(k);
      if (c > 0) left.set(k, c - 1);
      else {
        addedCount++;
        if (added.length < cap) added.push(clip(newLines[j], 300));
      }
    }
    var removedCount = 0;
    left.forEach(function (c) { removedCount += c; });
    var removed = [];
    if (oldLines) {
      for (var m = 0; m < oldLines.length && removed.length < cap; m++) {
        var rc = left.get(oldLines[m]);
        if (rc > 0) { left.set(oldLines[m], rc - 1); removed.push(clip(oldLines[m], 300)); }
      }
    }
    var summary = '';
    if (addedCount) {
      var shown = added.slice(0, 5).map(function (l) { return l.replace(/^(?:#{1,6}|[-*>])\s+/, ''); }); // list and heading marks are not part of the text
      summary = addedCount + (addedCount === 1 ? ' new line: ' : ' new lines: ') + shown.join(' | ') + (addedCount > 5 ? ' (+' + (addedCount - 5) + ' more)' : '');
      if (removedCount) summary += ' (' + removedCount + (removedCount === 1 ? ' line' : ' lines') + ' removed)';
    } else if (removedCount) {
      summary = removedCount + (removedCount === 1 ? ' line was removed.' : ' lines were removed.');
    }
    return { changed: addedCount + removedCount > 0, added: added, removed: removed, addedCount: addedCount, removedCount: removedCount, summary: clip(summary, LIMITS.summary) };
  }

  // Text of a page when PGX.text is not available: block tags become line breaks.
  function htmlToLines(html) {
    var s = decodeEntities(stripTags(String(html == null ? '' : html).slice(0, 2000000), true));
    return s.split('\n').map(collapse).filter(Boolean).join('\n');
  }

  // ---- tags ----
  var LATIN_WORD = /[0-9A-Za-z\u00c0-\u024f\u1e00-\u1eff]/;
  var compiled = typeof WeakMap === 'function' ? new WeakMap() : null;
  function fold(s) {
    s = String(s == null ? '' : s).toLowerCase();
    return s.normalize ? s.normalize('NFC') : s;
  }

  // Keywords with any non-ASCII character (Thai, Vietnamese, CJK) match as plain substrings, the rest only as whole words.
  function compile(list) {
    var hit = compiled && compiled.get(list);
    if (hit && hit.len === list.length) return hit;
    var words = [], subs = [];
    for (var i = 0; i < list.length && i < 2000; i++) {
      var k = fold(list[i]).trim();
      if (!k) continue;
      (/[^\u0000-\u007f]/.test(k) ? subs : words).push(k);
    }
    hit = { len: list.length, words: words, subs: subs };
    if (compiled) compiled.set(list, hit);
    return hit;
  }

  function hasWord(hay, k) {
    var from = 0, head = LATIN_WORD.test(k.charAt(0)), tail = LATIN_WORD.test(k.charAt(k.length - 1));
    for (var guard = 0; guard < 50; guard++) {
      var at = hay.indexOf(k, from);
      if (at < 0) return false;
      var end = at + k.length;
      var okStart = !head || at === 0 || !LATIN_WORD.test(hay.charAt(at - 1));
      var okEnd = !tail || end >= hay.length || !LATIN_WORD.test(hay.charAt(end));
      if (okStart && okEnd) return true;
      from = at + 1;
    }
    return false;
  }

  function matchesAny(hay, list) {
    var c = compile(list), i;
    for (i = 0; i < c.subs.length; i++) if (hay.indexOf(c.subs[i]) >= 0) return true;
    for (i = 0; i < c.words.length; i++) if (hasWord(hay, c.words[i])) return true;
    return false;
  }

  // Source tags that belong to the public tag set, then every keyword group that appears in the title or summary.
  function tag(item, opts) {
    opts = opts || {};
    var out = [], seen = Object.create(null), i;
    var st = Array.isArray(opts.sourceTags) ? opts.sourceTags : [];
    for (i = 0; i < st.length; i++) {
      var t = String(st[i]).trim().toLowerCase();
      if (PUBLIC_TAGS.indexOf(t) >= 0 && !seen[t]) { seen[t] = 1; out.push(t); }
    }
    var kw = opts.keywords;
    if (kw && typeof kw === 'object' && item) {
      var hay = fold((item.title || '') + ' ' + (item.summary || ''));
      var groups = Object.keys(kw);
      for (i = 0; i < groups.length; i++) {
        var g = groups[i];
        if (PUBLIC_TAGS.indexOf(g) >= 0 && !seen[g] && Array.isArray(kw[g]) && matchesAny(hay, kw[g])) { seen[g] = 1; out.push(g); }
      }
    }
    return out;
  }

  return {
    parse: parse,
    parseBytes: parseBytes,
    parseItunes: parseItunes,
    diffText: diffText,
    fingerprint: fingerprint,
    tag: tag,
    canonicalUrl: canonicalUrl,
    itemId: itemId,
    googleNewsUrl: googleNewsUrl,
    everyToMinutes: everyToMinutes,
    parseDate: parseDate,
    cleanText: cleanText,
    stripBoilerplate: stripBoilerplate,
    clip: clip,
    decodeEntities: decodeEntities,
    htmlToLines: htmlToLines,
    hash: hash,
    PUBLIC_TAGS: PUBLIC_TAGS,
    LIMITS: LIMITS
  };
});
