/* PGX.chunk: tokenizer, text splitter and BM25 index for the knowledge base. No dependencies.
     tokenize(text) -> [String]                 lowercase, NFKC, accent-free Latin; Thai/CJK/Khmer/Lao/Burmese through Intl.Segmenter
     split(text, { size: 900, overlap: 120 }) -> [{ ord, text, heading?, page? }]
        splits on paragraphs, lines, sentences, words, never inside a word; a form feed (\f) marks a PDF page break
     createIndex(chunks) -> { search(query, { k: 8, sourceIds }) -> [{ chunk, score }], add(chunks), removeSource(id), size } */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.chunk = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  var segmenter;
  function getSegmenter() {
    if (segmenter === undefined) {
      try { segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null; } catch (e) { segmenter = null; }
    }
    return segmenter;
  }

  // ---- tokenizer ----
  var STOP = {};
  'a an the of to in on at for and or is are was were be it its this that with as by from'.split(' ').forEach(function (w) { STOP[w] = 1; });
  var SEG_RUN = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
  var FOLD = { '\u0111': 'd', '\u00f0': 'd', '\u00f8': 'o', '\u0142': 'l', '\u0127': 'h', '\u0131': 'i', '\u00e6': 'ae', '\u0153': 'oe', '\u00df': 'ss', '\u00fe': 'th' };

  function normalize(s) {
    return String(s)
      .normalize('NFKC')
      .replace(/\u0e4d\u0e32/g, '\u0e33')
      .replace(/\u0ecd\u0eb2/g, '\u0eb3')
      .replace(/[\u0e50-\u0e59]/g, function (d) { return String(d.charCodeAt(0) - 0xe50); })
      .toLowerCase()
      .replace(/[\u00c0-\u024f\u1e00-\u1eff]+/g, function (m) { return m.normalize('NFD'); })
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u0111\u00f0\u00f8\u0142\u0127\u0131\u00e6\u0153\u00df\u00fe]/g, function (c) { return FOLD[c]; });
  }

  function pushLatin(part, out) {
    var words = part.split(/[^\p{L}\p{N}\p{M}]+/u);
    for (var i = 0; i < words.length; i++) if (words[i] && words[i].length <= 64) out.push(words[i]);
  }

  function pushRun(run, out) {
    var seg = getSegmenter();
    var i;
    if (seg) {
      var it = seg.segment(run)[Symbol.iterator]();
      for (var r = it.next(); !r.done; r = it.next()) {
        var w = r.value;
        if (w.isWordLike && w.segment.length <= 64) out.push(w.segment);
      }
      return;
    }
    if (run.length === 1) { out.push(run); return; }
    for (i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2));
  }

  function tokenize(text) {
    var s = normalize(text == null ? '' : text);
    var out = [];
    var last = 0;
    SEG_RUN.lastIndex = 0;
    for (var m = SEG_RUN.exec(s); m; m = SEG_RUN.exec(s)) {
      if (m.index > last) pushLatin(s.slice(last, m.index), out);
      pushRun(m[0], out);
      last = m.index + m[0].length;
    }
    if (last < s.length) pushLatin(s.slice(last), out);
    return out;
  }

  // ---- BM25 index ----
  function createIndex(initial) {
    var K1 = 1.2;
    var B = 0.75;
    var docs = new Map();
    var byChunk = new Map();
    var bySource = new Map();
    var postings = new Map();
    var nextId = 1;
    var totalLen = 0;
    var sorted = null;

    function indexTokens(chunk) {
      var toks = tokenize(chunk.text).filter(function (t) { return !STOP[t]; });
      if (chunk.heading) {
        var h = tokenize(chunk.heading).filter(function (t) { return !STOP[t]; });
        toks = toks.concat(h, h);
      }
      return toks;
    }

    function removeDoc(id) {
      var d = docs.get(id);
      if (!d) return;
      d.tf.forEach(function (n, term) {
        var p = postings.get(term);
        if (p) { p.delete(id); if (!p.size) postings.delete(term); }
      });
      totalLen -= d.len;
      docs.delete(id);
      byChunk.delete(d.chunk.id);
      var set = bySource.get(d.chunk.sourceId);
      if (set) { set.delete(id); if (!set.size) bySource.delete(d.chunk.sourceId); }
      sorted = null;
    }

    function add(chunks) {
      for (var i = 0; i < chunks.length; i++) {
        var chunk = chunks[i];
        if (!chunk || typeof chunk.text !== 'string') continue;
        if (chunk.id !== undefined && byChunk.has(chunk.id)) removeDoc(byChunk.get(chunk.id));
        var toks = indexTokens(chunk);
        var tf = new Map();
        for (var k = 0; k < toks.length; k++) tf.set(toks[k], (tf.get(toks[k]) || 0) + 1);
        var id = nextId++;
        docs.set(id, { chunk: chunk, len: toks.length, tf: tf });
        if (chunk.id !== undefined) byChunk.set(chunk.id, id);
        var src = chunk.sourceId;
        if (!bySource.has(src)) bySource.set(src, new Set());
        bySource.get(src).add(id);
        tf.forEach(function (n, term) {
          var p = postings.get(term);
          if (!p) { p = new Map(); postings.set(term, p); }
          p.set(id, n);
        });
        totalLen += toks.length;
      }
      sorted = null;
    }

    function removeSource(sourceId) {
      var set = bySource.get(sourceId);
      if (!set) return;
      Array.from(set).forEach(removeDoc);
    }

    function prefixTerms(prefix, limit) {
      if (!sorted) sorted = Array.from(postings.keys()).sort();
      var lo = 0;
      var hi = sorted.length;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (sorted[mid] < prefix) lo = mid + 1; else hi = mid;
      }
      var out = [];
      for (var i = lo; i < sorted.length && out.length < limit && sorted[i].indexOf(prefix) === 0; i++) out.push(sorted[i]);
      return out;
    }

    function search(query, opts) {
      opts = opts || {};
      var k = opts.k > 0 ? opts.k : 8;
      var all = tokenize(query);
      var toks = all.filter(function (t) { return !STOP[t]; });
      if (!toks.length) toks = all;
      if (!toks.length || !docs.size) return [];
      var allowed = null;
      if (opts.sourceIds) {
        allowed = new Set();
        (opts.sourceIds instanceof Set ? Array.from(opts.sourceIds) : opts.sourceIds).forEach(function (sid) {
          var s = bySource.get(sid);
          if (s) s.forEach(function (id) { allowed.add(id); });
        });
        if (!allowed.size) return [];
      }
      var weights = new Map();
      toks.forEach(function (t, i) {
        if (!weights.has(t)) weights.set(t, 1);
        if (i !== toks.length - 1) return;
        var last = t;
        var latin = /^[a-z0-9]+$/.test(last);
        if (last.length >= 2 && (latin || !postings.has(last))) {
          prefixTerms(last, 40).forEach(function (p) { if (!weights.has(p)) weights.set(p, 0.5); });
        }
      });
      var avgdl = totalLen / docs.size || 1;
      var N = docs.size;
      var scores = new Map();
      var matched = new Map();
      weights.forEach(function (w, term) {
        var p = postings.get(term);
        if (!p) return;
        var idf = Math.log(1 + (N - p.size + 0.5) / (p.size + 0.5));
        p.forEach(function (tf, id) {
          if (allowed && !allowed.has(id)) return;
          var d = docs.get(id);
          var s = (w * idf * (tf * (K1 + 1))) / (tf + K1 * (1 - B + (B * d.len) / avgdl));
          scores.set(id, (scores.get(id) || 0) + s);
          matched.set(id, (matched.get(id) || 0) + 1);
        });
      });
      var hits = [];
      scores.forEach(function (s, id) { hits.push({ id: id, score: s * (1 + 0.1 * (matched.get(id) - 1)) }); });
      hits.sort(function (a, b) { return b.score - a.score || a.id - b.id; });
      return hits.slice(0, k).map(function (h) { return { chunk: docs.get(h.id).chunk, score: h.score }; });
    }

    if (initial && initial.length) add(initial);
    return {
      search: search,
      add: add,
      removeSource: removeSource,
      get size() { return docs.size; }
    };
  }

  // ---- splitter ----
  function isSpace(c) { return c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 160 || c === 0x3000; }
  // marks that must stay with the letter before them, and Thai/Lao vowels written before the consonant
  function isCombining(c) {
    return (c >= 0x300 && c <= 0x36f) || c === 0xe31 || (c >= 0xe34 && c <= 0xe3a) || (c >= 0xe47 && c <= 0xe4e) || c === 0xeb1 || (c >= 0xeb4 && c <= 0xebc) || (c >= 0xec8 && c <= 0xecd) || (c >= 0x102b && c <= 0x103e) || (c >= 0x17b4 && c <= 0x17d3) || (c >= 0x1ab0 && c <= 0x1aff) || (c >= 0x20d0 && c <= 0x20ff) || c === 0x200d || c === 0x200c;
  }
  function isLeadVowel(c) { return (c >= 0xe40 && c <= 0xe44) || (c >= 0xec0 && c <= 0xec4) || c === 0x1031; }
  function isLowerLetter(ch) { return ch !== ch.toUpperCase() && ch === ch.toLowerCase(); }

  function trimRange(text, s, e) {
    while (s < e && isSpace(text.charCodeAt(s))) s++;
    while (e > s && isSpace(text.charCodeAt(e - 1))) e--;
    return e > s ? [s, e] : null;
  }

  function paragraphs(text, s, e) {
    var out = [];
    var start = s;
    var i = s;
    function push(a, b) { var r = trimRange(text, a, b); if (r) out.push(r); }
    while (i < e) {
      var c = text.charCodeAt(i);
      if (c === 12) { push(start, i); start = i + 1; i++; continue; }
      if (c === 10) {
        var j = i + 1;
        while (j < e && (text.charCodeAt(j) === 32 || text.charCodeAt(j) === 9)) j++;
        if (j < e && text.charCodeAt(j) === 10) {
          push(start, i);
          var k = j;
          while (k < e && (text.charCodeAt(k) === 10 || text.charCodeAt(k) === 32 || text.charCodeAt(k) === 9)) k++;
          start = k;
          i = k;
          continue;
        }
      }
      i++;
    }
    push(start, e);
    return out;
  }

  function lines(text, s, e) {
    var out = [];
    var start = s;
    for (var i = text.indexOf('\n', s); i >= 0 && i < e; i = text.indexOf('\n', i + 1)) {
      var r = trimRange(text, start, i);
      if (r) out.push(r);
      start = i + 1;
    }
    var last = trimRange(text, start, e);
    if (last) out.push(last);
    return out;
  }

  var CLOSERS = '"\')]}\u2019\u201d\u00bb';
  function sentences(text, s, e) {
    var out = [];
    var start = s;
    for (var i = s; i < e; i++) {
      var ch = text.charAt(i);
      var cjk = ch === '\u3002' || ch === '\uff01' || ch === '\uff1f' || ch === '\u2026';
      if (!cjk && ch !== '.' && ch !== '?' && ch !== '!') continue;
      var j = i + 1;
      while (j < e && CLOSERS.indexOf(text.charAt(j)) >= 0) j++;
      if (!cjk) {
        if (j < e && !isSpace(text.charCodeAt(j))) continue;
        var k = j;
        while (k < e && isSpace(text.charCodeAt(k))) k++;
        if (k < e && isLowerLetter(text.charAt(k))) continue;
        if (ch === '.' && i >= 2 && /[A-Z]/.test(text.charAt(i - 1)) && !/[A-Za-z]/.test(text.charAt(i - 2))) continue;
      }
      var r = trimRange(text, start, j);
      if (r) out.push(r);
      start = j;
      i = j - 1;
    }
    var last = trimRange(text, start, e);
    if (last) out.push(last);
    return out;
  }

  function words(text, s, e) {
    var out = [];
    var i = s;
    while (i < e) {
      while (i < e && isSpace(text.charCodeAt(i))) i++;
      var a = i;
      while (i < e && !isSpace(text.charCodeAt(i))) i++;
      if (i > a) out.push([a, i]);
    }
    return out;
  }

  // cuts a long unbroken run into pieces of at most `size`, on word boundaries when a segmenter exists
  function hard(text, s, e, size) {
    var out = [];
    var seg = getSegmenter();
    var a = s;
    while (a < e) {
      var b = Math.min(e, a + size);
      if (b < e) {
        var cut = -1;
        if (seg) {
          var it = seg.segment(text.slice(a, b + 20))[Symbol.iterator]();
          for (var r = it.next(); !r.done; r = it.next()) {
            var end = a + r.value.index + r.value.segment.length;
            if (end <= b) cut = end; else break;
          }
        }
        if (cut <= a) {
          cut = b;
          while (cut > a + 1 && (isCombining(text.charCodeAt(cut)) || isLeadVowel(text.charCodeAt(cut - 1)))) cut--;
        }
        b = cut > a ? cut : Math.min(e, a + size);
      }
      out.push([a, b]);
      a = b;
    }
    return out;
  }

  var NO_SPACE_SCRIPT = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

  // first index >= pos that starts a word, so an overlap never begins in the middle of one
  function wordStartAtOrAfter(text, pos, limit) {
    var p = pos;
    if (p >= limit) return limit;
    if (isSpace(text.charCodeAt(p - 1))) return p;
    var seg = NO_SPACE_SCRIPT.test(text.charAt(p - 1)) || NO_SPACE_SCRIPT.test(text.charAt(p)) ? getSegmenter() : null;
    if (seg) {
      var run = p;
      while (run > 0 && p - run < 400 && !isSpace(text.charCodeAt(run - 1))) run--;
      var it = seg.segment(text.slice(run, limit))[Symbol.iterator]();
      for (var r = it.next(); !r.done; r = it.next()) {
        var at = run + r.value.index;
        if (at >= p) return at;
      }
      return limit;
    }
    while (p < limit && !isSpace(text.charCodeAt(p - 1))) p++;
    while (p < limit && isCombining(text.charCodeAt(p))) p++;
    return p;
  }

  function split(input, opts) {
    opts = opts || {};
    var size = opts.size > 0 ? Math.max(100, opts.size | 0) : 900;
    var overlap = opts.overlap === undefined ? 120 : Math.max(0, opts.overlap | 0);
    overlap = Math.min(overlap, Math.floor(size * 0.25));
    var text = String(input == null ? '' : input).replace(/\r\n?/g, '\n');
    if (!/\S/.test(text)) return [];

    var breaks = [];
    for (var f = text.indexOf('\f'); f >= 0; f = text.indexOf('\f', f + 1)) breaks.push(f);
    function pageAt(pos) {
      var lo = 0;
      var hi = breaks.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (breaks[mid] < pos) lo = mid + 1; else hi = mid; }
      return lo + 1;
    }
    // position of the last page break at or before `pos`, or -1 (looked up in the sorted list, never by scanning the text)
    function lastBreakAtOrBefore(pos) {
      var n = pageAt(pos + 1) - 1;
      return n > 0 ? breaks[n - 1] : -1;
    }
    var heads = [];
    var pos = 0;
    while (pos < text.length) {
      var nl = text.indexOf('\n', pos);
      if (nl < 0) nl = text.length;
      if (text.charCodeAt(pos) === 35) {
        var hm = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(text.slice(pos, Math.min(nl, pos + 300)));
        if (hm) heads.push({ pos: pos, text: hm[1] });
      }
      pos = nl + 1;
    }
    function headingAt(p) {
      var lo = 0;
      var hi = heads.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (heads[mid].pos <= p) lo = mid + 1; else hi = mid; }
      return lo ? heads[lo - 1].text : '';
    }
    function isHeadStart(p) {
      var i = headingIndex(p);
      return i >= 0;
    }
    function headingIndex(p) {
      var lo = 0;
      var hi = heads.length - 1;
      while (lo <= hi) { var mid = (lo + hi) >> 1; if (heads[mid].pos === p) return mid; if (heads[mid].pos < p) lo = mid + 1; else hi = mid - 1; }
      return -1;
    }

    var units = [];
    function refine(s, e, level) {
      if (e - s <= size) { units.push([s, e]); return; }
      var parts = level === 1 ? lines(text, s, e) : level === 2 ? sentences(text, s, e) : level === 3 ? words(text, s, e) : hard(text, s, e, size);
      if (level < 4 && parts.length <= 1) { refine(s, e, level + 1); return; }
      for (var i = 0; i < parts.length; i++) refine(parts[i][0], parts[i][1], level + 1);
    }
    var paras = paragraphs(text, 0, text.length);
    for (var p = 0; p < paras.length; p++) refine(paras[p][0], paras[p][1], 1);

    // pack neighbouring units into chunks of at most `size`
    var ranges = [];
    var cur = [];
    function flush() {
      if (cur.length) ranges.push([cur[0][0], cur[cur.length - 1][1]]);
      cur = [];
    }
    for (var u = 0; u < units.length; u++) {
      var us = units[u][0];
      var ue = units[u][1];
      var head = text.charCodeAt(us) === 35 && isHeadStart(us);
      if (cur.length) {
        var cs = cur[0][0];
        var ce = cur[cur.length - 1][1];
        var newPage = breaks.length > 0 && pageAt(us) !== pageAt(ce - 1);
        var newSection = head && ce - cs >= size * 0.35;
        if (ue - cs > size || newPage || newSection) {
          var tail = cur[cur.length - 1];
          if (cur.length > 1 && tail[2] && !newPage && ue - tail[0] <= size) {
            cur.pop();
            flush();
            cur = [tail];
          } else flush();
        }
      }
      cur.push([us, ue, head]);
    }
    flush();

    var chunks = [];
    for (var c = 0; c < ranges.length; c++) {
      var start = ranges[c][0];
      var from = start;
      if (c > 0 && overlap > 0) {
        var prev = ranges[c - 1];
        var target = Math.max(prev[0], start - overlap);
        var ov = wordStartAtOrAfter(text, target, start);
        var lastBreak = lastBreakAtOrBefore(start);
        if (lastBreak >= ov) ov = lastBreak + 1;
        if (ov < start && start - ov >= 12) from = ov;
      }
      var body = text.slice(from, ranges[c][1]).replace(/\f/g, '\n\n').trim();
      if (!body) continue;
      var chunk = { ord: chunks.length, text: body };
      var hd = headingAt(start);
      if (hd) chunk.heading = hd;
      if (breaks.length) chunk.page = pageAt(start);
      chunks.push(chunk);
    }
    return chunks;
  }

  return {
    tokenize: tokenize,
    split: split,
    createIndex: createIndex
  };
});
