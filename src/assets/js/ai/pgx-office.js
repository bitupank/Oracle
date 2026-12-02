/* PGX.office: text from Word, PowerPoint and Excel files (OOXML), built on PGX.zip and PGX.text.
     await PGX.office.docx(bytes) / .pptx(bytes) / .xlsx(bytes) -> { text, title?, meta? }
   Paragraphs, headings (#), lists, tables (a | b), footnotes, headers and footers (docx); slides, tables, notes (pptx);
   sheets, rows, shared strings, dates and booleans (xlsx, 20,000 rows per sheet). */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.office = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var MAX_ROWS = 20000;
  var MAX_CHARS = 5000000;
  var BAD_FILE = 'This file could not be opened as an Office document. It may be damaged, password protected, or in an old format (.doc, .ppt, .xls). Open it in Office, save it as .docx, .pptx or .xlsx, and add it again.';

  function utf8(bytes) { return new TextDecoder('utf-8').decode(bytes).replace(/^\ufeff/, ''); }

  async function openZip(bytes, wanted) {
    try {
      return await dep('zip').read(bytes, { only: wanted, maxEntry: 80 * 1024 * 1024, maxTotal: 200 * 1024 * 1024, maxEntries: 20000 });
    } catch (e) {
      var err = new Error(BAD_FILE);
      err.code = 'bad_office';
      throw err;
    }
  }

  function xmlOf(files, name) {
    var b = files.get(name);
    if (!b) return null;
    var doc = dep('text').parseMarkup(utf8(b), true);
    return kids(doc)[0] || doc;
  }

  function kids(n) { return n ? n.c.filter(function (x) { return typeof x !== 'string'; }) : []; }
  function first(n, name) {
    if (!n) return null;
    for (var i = 0; i < n.c.length; i++) if (typeof n.c[i] !== 'string' && n.c[i].t === name) return n.c[i];
    return null;
  }
  function all(n, name) { return kids(n).filter(function (x) { return x.t === name; }); }
  function attr(n, name) { return n && n.a && n.a[name] !== undefined ? n.a[name] : ''; }

  function descendants(n, name, out) {
    out = out || [];
    kids(n).forEach(function (k) {
      if (k.t === name) out.push(k);
      descendants(k, name, out);
    });
    return out;
  }
  function textOf(n) {
    var s = '';
    (function go(x) {
      if (typeof x === 'string') { s += x; return; }
      for (var i = 0; i < x.c.length; i++) go(x.c[i]);
    })(n);
    return s;
  }
  function squash(s) { return s.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim(); }

  function coreMeta(files) {
    var core = xmlOf(files, 'docProps/core.xml');
    var app = xmlOf(files, 'docProps/app.xml');
    var meta = {};
    var title = '';
    if (core) {
      kids(core).forEach(function (k) {
        var v = squash(textOf(k));
        if (!v) return;
        if (k.t === 'dc:title') title = v;
        else if (k.t === 'dc:creator') meta.author = v;
        else if (k.t === 'dcterms:created') meta.created = v;
        else if (k.t === 'dcterms:modified') meta.modified = v;
        else if (k.t === 'dc:subject') meta.subject = v;
        else if (k.t === 'cp:keywords') meta.keywords = v;
      });
    }
    if (app) {
      kids(app).forEach(function (k) {
        var v = squash(textOf(k));
        if (k.t === 'Pages' && +v) meta.pages = +v;
        else if (k.t === 'Slides' && +v) meta.slides = +v;
        else if (k.t === 'Words' && +v) meta.words = +v;
        else if (k.t === 'Application' && v) meta.application = v;
      });
    }
    return { title: title, meta: meta };
  }

  function finish(text, cm, extra) {
    var T = dep('text');
    var out = { text: T.cleanText(text) };
    if (cm.title) out.title = cm.title.slice(0, 300);
    var meta = Object.assign({}, cm.meta, extra || {});
    if (Object.keys(meta).length) out.meta = meta;
    return out;
  }

  // ---- docx ----
  function styleIndex(files) {
    var st = xmlOf(files, 'word/styles.xml');
    var map = {};
    if (st) {
      all(st, 'w:style').forEach(function (s) {
        var id = attr(s, 'w:styleId');
        var pPr = first(s, 'w:pPr');
        var numPr = first(pPr, 'w:numPr');
        var outline = first(pPr, 'w:outlineLvl');
        map[id] = {
          name: attr(first(s, 'w:name'), 'w:val'),
          base: attr(first(s, 'w:basedOn'), 'w:val'),
          numId: numPr ? attr(first(numPr, 'w:numId'), 'w:val') : '',
          ilvl: numPr ? attr(first(numPr, 'w:ilvl'), 'w:val') : '',
          outline: outline ? +attr(outline, 'w:val') : -1
        };
      });
    }
    return map;
  }

  function headingLevel(styleId, styles) {
    for (var i = 0; i < 6 && styleId; i++) {
      var s = styles[styleId];
      var m = /^heading\s*([1-9])$/i.exec(styleId) || (s && /^heading\s*([1-9])$/i.exec(s.name));
      if (m) return +m[1];
      if (styleId === 'Title' || (s && /^title$/i.test(s.name))) return 1;
      if (styleId === 'Subtitle' || (s && /^subtitle$/i.test(s.name))) return 2;
      if (s && s.outline >= 0 && s.outline < 9) return s.outline + 1;
      styleId = s ? s.base : '';
    }
    return 0;
  }

  function styleNumbering(styleId, styles) {
    for (var i = 0; i < 6 && styleId; i++) {
      var s = styles[styleId];
      if (!s) return null;
      if (s.numId) return { numId: s.numId, ilvl: s.ilvl || '0' };
      styleId = s.base;
    }
    return null;
  }

  function numberingIndex(files) {
    var nm = xmlOf(files, 'word/numbering.xml');
    var abstracts = {};
    var nums = {};
    if (nm) {
      all(nm, 'w:abstractNum').forEach(function (a) {
        var levels = {};
        all(a, 'w:lvl').forEach(function (l) { levels[attr(l, 'w:ilvl')] = attr(first(l, 'w:numFmt'), 'w:val'); });
        abstracts[attr(a, 'w:abstractNumId')] = levels;
      });
      all(nm, 'w:num').forEach(function (n) { nums[attr(n, 'w:numId')] = attr(first(n, 'w:abstractNumId'), 'w:val'); });
    }
    return { abstracts: abstracts, nums: nums };
  }

  // Documents without heading styles (for example exports from other tools) mark headings only by bold, larger text.
  // Returns a function (paragraph, text) -> heading level or 0, or null when the document uses real heading styles.
  function formattingHeadings(bodyNode, styles, files) {
    var st = xmlOf(files, 'word/styles.xml');
    var dflt = +attr(first(first(first(first(st, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr'), 'w:sz'), 'w:val') || 22;
    function runs(node, out) {
      kids(node).forEach(function (k) {
        if (k.t === 'w:r') out.push(k);
        else if (k.t !== 'w:del' && k.t !== 'w:pPr' && k.t !== 'w:rPr' && k.t !== 'w:moveFrom') runs(k, out);
      });
      return out;
    }
    var info = new Map();
    var weight = {};
    var styled = false;
    descendants(bodyNode, 'w:p').forEach(function (p) {
      var pPr = first(p, 'w:pPr');
      if (headingLevel(attr(first(pPr, 'w:pStyle'), 'w:val'), styles) || first(pPr, 'w:outlineLvl')) styled = true;
      var chars = 0;
      var size = 0;
      var bold = true;
      runs(p, []).forEach(function (r) {
        var t = descendants(r, 'w:t').map(textOf).join('').trim();
        if (!t) return;
        var rPr = first(r, 'w:rPr');
        var b = first(rPr, 'w:b');
        chars += t.length;
        if (!size) size = +attr(first(rPr, 'w:sz'), 'w:val') || dflt;
        bold = bold && !!b && !/^(0|false|off)$/i.test(attr(b, 'w:val'));
      });
      if (!chars) return;
      info.set(p, { chars: chars, size: size, bold: bold });
      weight[size] = (weight[size] || 0) + chars;
    });
    if (styled) return null;
    var bodySize = dflt;
    var best = 0;
    Object.keys(weight).forEach(function (s) { if (weight[s] > best) { best = weight[s]; bodySize = +s; } });
    return function (p, text) {
      var i = info.get(p);
      if (!i || text.length > 160 || i.size < bodySize * 1.15 || !(i.bold || i.size >= bodySize * 1.3)) return 0;
      var ratio = i.size / bodySize;
      return ratio >= 1.8 ? 1 : ratio >= 1.4 ? 2 : 3;
    };
  }

  async function docx(bytes) {
    var files = await openZip(bytes, function (n) {
      return /^word\/(document|footnotes|endnotes|styles|numbering)\.xml$/.test(n) || /^word\/(header|footer)\d*\.xml$/.test(n) || /^docProps\/(core|app)\.xml$/.test(n);
    });
    var docXml = xmlOf(files, 'word/document.xml');
    if (!docXml) {
      var err = new Error(BAD_FILE);
      err.code = 'bad_office';
      throw err;
    }
    var styles = styleIndex(files);
    var numbering = numberingIndex(files);
    var counters = {};

    // page numbers, dates and similar fields change on every print, so their results are not content
    var VOLATILE = /^\s*(PAGE|NUMPAGES|SECTIONPAGES|DATE|TIME|PRINTDATE|SAVEDATE)\b/i;

    function runText(r, extra, st) {
      var s = '';
      kids(r).forEach(function (k) {
        var t = k.t;
        if (t === 'w:fldChar') {
          var ty = attr(k, 'w:fldCharType');
          var cur = st.fields[st.fields.length - 1];
          if (ty === 'begin') st.fields.push({ instr: '', skip: false });
          else if (ty === 'separate' && cur) cur.skip = VOLATILE.test(cur.instr);
          else if (ty === 'end') st.fields.pop();
          return;
        }
        if (t === 'w:instrText') {
          if (st.fields.length) st.fields[st.fields.length - 1].instr += textOf(k);
          return;
        }
        if (st.fields.some(function (f) { return f.skip; })) return;
        if (t === 'w:t') s += textOf(k);
        else if (t === 'w:tab' || t === 'w:ptab') s += ' ';
        else if (t === 'w:br' || t === 'w:cr') s += '\n';
        else if (t === 'w:noBreakHyphen') s += '-';
        else if (t === 'w:drawing' || t === 'w:pict' || t === 'mc:AlternateContent') {
          descendants(t === 'mc:AlternateContent' ? (first(k, 'mc:Choice') || k) : k, 'w:txbxContent').forEach(function (tb) { extra.push(tb); });
        }
      });
      return s;
    }
    function inline(node, extra, st) {
      st = st || { fields: [] };
      var s = '';
      kids(node).forEach(function (k) {
        var t = k.t;
        if (t === 'w:r') s += runText(k, extra, st);
        else if (t === 'w:del' || t === 'w:moveFrom' || t === 'w:pPr' || t === 'w:rPr') return;
        else if (t === 'w:fldSimple' && VOLATILE.test(attr(k, 'w:instr'))) return;
        else if (t === 'mc:AlternateContent') s += inline(first(k, 'mc:Choice') || k, extra, st);
        else if (t === 'w:oMath' || t === 'm:oMath') s += squash(textOf(k));
        else s += inline(k, extra, st);
      });
      return s;
    }

    function listMarker(p, pPr) {
      var numPr = first(pPr, 'w:numPr');
      var numId = numPr ? attr(first(numPr, 'w:numId'), 'w:val') : '';
      var ilvl = numPr ? attr(first(numPr, 'w:ilvl'), 'w:val') || '0' : '0';
      if (!numId) {
        var sn = styleNumbering(attr(first(pPr, 'w:pStyle'), 'w:val'), styles);
        if (sn) { numId = sn.numId; ilvl = sn.ilvl; }
      }
      if (!numId || numId === '0') return null;
      var fmt = (numbering.abstracts[numbering.nums[numId]] || {})[ilvl] || 'bullet';
      var level = Math.min(Math.max(+ilvl || 0, 0), 64);
      var pad = '  '.repeat(Math.min(level, 8));
      if (fmt === 'bullet') return pad + '- ';
      // one counter per level of each list; a new item at a level restarts every deeper level of that list
      var levels = counters[numId] || (counters[numId] = []);
      levels[level] = (levels[level] || 0) + 1;
      levels.length = level + 1;
      return pad + levels[level] + '. ';
    }

    function paragraph(p, blocks) {
      var pPr = first(p, 'w:pPr');
      var extra = [];
      var text = squash(inline(p, extra));
      var sid = attr(first(pPr, 'w:pStyle'), 'w:val');
      var lvl = headingLevel(sid, styles);
      var ol = first(pPr, 'w:outlineLvl');
      if (!lvl && ol && +attr(ol, 'w:val') < 9) lvl = +attr(ol, 'w:val') + 1;
      if (text) {
        var mk = lvl ? null : listMarker(p, pPr);
        if (!lvl && !mk) {
          // bullets typed or exported as plain characters
          var bm = /^([\u2022\u25cf\u00b7\u25aa\u25a0\u25e6\u25cb\u25ab\u25a1])\s*/.exec(text);
          if (bm) {
            mk = (/[\u25e6\u25cb\u25ab\u25a1]/.test(bm[1]) ? '  ' : '') + '- ';
            text = text.slice(bm[0].length);
          }
        }
        if (!lvl && !mk && looks) lvl = looks(p, text);
        if (lvl) blocks.push({ k: 'h', t: '#'.repeat(Math.min(lvl, 6)) + ' ' + text });
        else if (mk) blocks.push({ k: 'li', t: mk + text });
        else blocks.push({ k: 'p', t: text });
      } else blocks.push({ k: 'gap', t: '' });
      extra.forEach(function (tb) { body(tb, blocks); });
    }

    function cellText(tc) {
      var parts = [];
      descendants(tc, 'w:p').forEach(function (p) {
        var s = squash(inline(p, [])).replace(/\n+/g, ' ');
        if (s) parts.push(s);
      });
      return parts.join(' ');
    }

    function table(tbl, blocks) {
      var rows = [];
      all(tbl, 'w:tr').forEach(function (tr) {
        var cells = all(tr, 'w:tc').map(function (tc) {
          var vm = first(first(tc, 'w:tcPr'), 'w:vMerge');
          return vm && !attr(vm, 'w:val') ? '' : cellText(tc).replace(/\|/g, '/');
        });
        while (cells.length && !cells[cells.length - 1]) cells.pop();
        if (cells.length) rows.push(cells.join(' | '));
      });
      if (rows.length) blocks.push({ k: 'tbl', t: rows.join('\n') });
    }

    function body(node, blocks) {
      kids(node).forEach(function (k) {
        var t = k.t;
        if (t === 'w:p') paragraph(k, blocks);
        else if (t === 'w:tbl') table(k, blocks);
        else if (t === 'w:sdt' || t === 'w:sdtContent' || t === 'w:customXml' || t === 'w:ins' || t === 'w:txbxContent') body(k, blocks);
        else if (t === 'mc:AlternateContent') body(first(k, 'mc:Choice') || k, blocks);
      });
    }

    // Collects parts and remembers the last character, so a file with a million paragraphs is not re-read for every one of them.
    function render(blocks) {
      var parts = [];
      var last = '';
      var prev = '';
      function add(s) {
        if (!s) return;
        parts.push(s);
        last = s.charAt(s.length - 1);
      }
      blocks.forEach(function (b) {
        if (b.k === 'gap') { if (prev && prev !== 'gap') add('\n'); prev = 'gap'; return; }
        if (last) add(prev === 'li' && b.k === 'li' ? '\n' : last === '\n' ? '\n' : '\n\n');
        add(b.t);
        prev = b.k;
      });
      return parts.join('');
    }

    var bodyNode = first(docXml, 'w:body') || docXml;
    var looks = formattingHeadings(bodyNode, styles, files);
    var main = [];
    body(bodyNode, main);
    var text = render(main);

    // footnotes, endnotes, headers and footers, each distinct text once
    var tail = [];
    ['word/footnotes.xml', 'word/endnotes.xml'].forEach(function (name) {
      var x = xmlOf(files, name);
      if (!x) return;
      var label = name.indexOf('foot') > 0 ? 'Footnote' : 'Endnote';
      all(x, name.indexOf('foot') > 0 ? 'w:footnote' : 'w:endnote').forEach(function (n) {
        if (attr(n, 'w:type') && attr(n, 'w:type') !== 'normal') return;
        var blocks = [];
        body(n, blocks);
        var t = render(blocks).replace(/\n+/g, ' ').trim();
        if (t) tail.push(label + ' ' + attr(n, 'w:id') + ': ' + t);
      });
    });
    var seen = {};
    Array.from(files.keys()).sort().forEach(function (name) {
      var m = /^word\/(header|footer)\d*\.xml$/.exec(name);
      if (!m) return;
      var blocks = [];
      body(xmlOf(files, name), blocks);
      var t = render(blocks).replace(/\n+/g, ' ').trim();
      if (!t || seen[t] || /^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(t)) return;
      seen[t] = 1;
      tail.push((m[1] === 'header' ? 'Header' : 'Footer') + ': ' + t);
    });
    if (tail.length) text += '\n\n' + tail.join('\n');
    return finish(text, coreMeta(files));
  }

  // ---- shared helpers for pptx and xlsx ----
  function resolvePath(baseDir, target) {
    var parts = (target.charAt(0) === '/' ? target.slice(1) : baseDir + target).split('/');
    var out = [];
    parts.forEach(function (p) {
      if (p === '..') out.pop();
      else if (p && p !== '.') out.push(p);
    });
    return out.join('/');
  }

  function relsMap(xml, baseDir) {
    var map = {};
    all(xml, 'Relationship').forEach(function (r) {
      if (attr(r, 'TargetMode') === 'External') return;
      map[attr(r, 'Id')] = { path: resolvePath(baseDir, attr(r, 'Target')), type: attr(r, 'Type') };
    });
    return map;
  }

  function bad() {
    var err = new Error(BAD_FILE);
    err.code = 'bad_office';
    return err;
  }

  // ---- pptx ----
  function drawingParagraphs(txBody, shapeKind) {
    var lines = [];
    all(txBody, 'a:p').forEach(function (p) {
      var s = '';
      kids(p).forEach(function (k) {
        if (k.t === 'a:r') s += textOf(first(k, 'a:t') || { c: [] });
        else if (k.t === 'a:br') s += ' ';
        else if (k.t === 'a:fld' && !/slidenum|datetime/i.test(attr(k, 'type'))) s += textOf(first(k, 'a:t') || { c: [] });
      });
      s = squash(s);
      if (!s) return;
      var pPr = first(p, 'a:pPr');
      var lvl = +attr(pPr, 'lvl') || 0;
      var bulleted = !first(pPr, 'a:buNone') && (first(pPr, 'a:buChar') || first(pPr, 'a:buAutoNum') || shapeKind === 'body');
      lines.push(bulleted ? '  '.repeat(Math.min(lvl, 6)) + '- ' + s : s);
    });
    return lines;
  }

  async function pptx(bytes) {
    var files = await openZip(bytes, function (n) {
      return /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|notesSlides\/notesSlide\d+\.xml)$/.test(n) || /^docProps\/(core|app)\.xml$/.test(n);
    });
    var pres = xmlOf(files, 'ppt/presentation.xml');
    if (!pres) throw bad();
    var rels = relsMap(xmlOf(files, 'ppt/_rels/presentation.xml.rels') || { c: [] }, 'ppt/');
    var slidePaths = descendants(pres, 'p:sldId').map(function (s) { return rels[attr(s, 'r:id')] && rels[attr(s, 'r:id')].path; }).filter(function (p) { return p && files.has(p); });
    if (!slidePaths.length) {
      slidePaths = Array.from(files.keys()).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); }).sort(function (a, b) { return parseInt(a.replace(/\D+/g, ''), 10) - parseInt(b.replace(/\D+/g, ''), 10); });
    }
    var out = [];
    var firstTitle = '';
    var chars = 0;
    for (var i = 0; i < slidePaths.length && chars < MAX_CHARS; i++) {
      var slide = xmlOf(files, slidePaths[i]);
      var items = [];
      var order = 0;
      var tree = first(first(slide, 'p:cSld'), 'p:spTree');
      (function walk(node) {
        kids(node).forEach(function (k) {
          if (k.t === 'p:sp') {
            var ph = first(first(first(k, 'p:nvSpPr'), 'p:nvPr'), 'p:ph');
            var type = attr(ph, 'type');
            if (/^(dt|ftr|sldNum|hdr)$/.test(type)) return;
            var role = /title/i.test(type) ? 'title' : type === 'subTitle' ? 'sub' : ph && type !== 'pic' ? 'body' : 'other';
            var tb = first(k, 'p:txBody');
            if (!tb) return;
            var off = first(first(first(k, 'p:spPr'), 'a:xfrm'), 'a:off');
            var lines = drawingParagraphs(tb, role === 'body' ? 'body' : '');
            if (lines.length) items.push({ role: role, lines: lines, x: off ? +attr(off, 'x') : null, y: off ? +attr(off, 'y') : null, n: order++ });
          } else if (k.t === 'p:graphicFrame') {
            var off2 = first(first(k, 'p:xfrm'), 'a:off');
            descendants(k, 'a:tbl').forEach(function (tbl) {
              var rows = all(tbl, 'a:tr').map(function (tr) {
                var cells = all(tr, 'a:tc').map(function (tc) { return drawingParagraphs(first(tc, 'a:txBody') || { c: [] }, '').join(' ').replace(/\|/g, '/'); });
                while (cells.length && !cells[cells.length - 1]) cells.pop();
                return cells.join(' | ');
              }).filter(Boolean);
              if (rows.length) items.push({ role: 'table', lines: rows, x: off2 ? +attr(off2, 'x') : null, y: off2 ? +attr(off2, 'y') : null, n: order++ });
            });
          } else if (k.t === 'p:grpSp') walk(k);
          else if (k.t === 'mc:AlternateContent') walk(first(k, 'mc:Choice') || k);
        });
      })(tree);
      var title = '';
      var titleItem = items.filter(function (it) { return it.role === 'title'; })[0];
      if (titleItem) title = titleItem.lines.join(' ').replace(/^- /, '');
      if (title && !firstTitle) firstTitle = title;
      var rest = items.filter(function (it) { return it !== titleItem; });
      var placed = rest.filter(function (it) { return it.y !== null && it.role !== 'sub' && it.role !== 'body'; });
      var fixed = rest.filter(function (it) { return placed.indexOf(it) < 0; });
      placed.sort(function (a, b) { return Math.abs(a.y - b.y) < 91440 ? a.x - b.x : a.y - b.y; });
      var block = ['## Slide ' + (i + 1) + (title ? ': ' + title : '')];
      fixed.concat(placed).forEach(function (it) { block.push(it.lines.join('\n')); });
      var relFile = slidePaths[i].replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels');
      var srels = relsMap(xmlOf(files, relFile) || { c: [] }, 'ppt/slides/');
      Object.keys(srels).forEach(function (id) {
        if (!/\/notesSlide$/.test(srels[id].type) || !files.has(srels[id].path)) return;
        var notes = xmlOf(files, srels[id].path);
        var nl = [];
        descendants(notes, 'p:sp').forEach(function (sp) {
          var ph = first(first(first(sp, 'p:nvSpPr'), 'p:nvPr'), 'p:ph');
          if (attr(ph, 'type') !== 'body') return;
          drawingParagraphs(first(sp, 'p:txBody') || { c: [] }, '').forEach(function (l) { nl.push(l); });
        });
        if (nl.length) block.push('Notes: ' + nl.join(' '));
      });
      var text = block.join('\n\n');
      chars += text.length;
      out.push(text);
    }
    var cm = coreMeta(files);
    if (!cm.title && firstTitle) cm.title = firstTitle;
    return finish(out.join('\n\n'), cm, { slides: slidePaths.length });
  }

  // ---- xlsx ----
  var BUILTIN_DATE = {};
  [14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58].forEach(function (n) { BUILTIN_DATE[n] = true; });

  function formatKind(code) {
    var c = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
    if (/[dmyhs]/i.test(c) && !/^general$/i.test(c.trim())) return 'date';
    if (c.indexOf('%') >= 0) return { pct: (/\.(0+)/.exec(c) || ['', ''])[1].length };
    return '';
  }

  function styleKinds(files) {
    var st = xmlOf(files, 'xl/styles.xml');
    var kinds = [];
    if (!st) return kinds;
    var custom = {};
    descendants(st, 'numFmt').forEach(function (n) { custom[attr(n, 'numFmtId')] = formatKind(attr(n, 'formatCode')); });
    descendants(first(st, 'cellXfs') || { c: [] }, 'xf').forEach(function (xf) {
      var id = attr(xf, 'numFmtId');
      var kind = '';
      if (custom[id] !== undefined) kind = custom[id];
      else if (BUILTIN_DATE[+id]) kind = 'date';
      else if (+id === 9) kind = { pct: 0 };
      else if (+id === 10) kind = { pct: 2 };
      kinds.push(kind);
    });
    return kinds;
  }

  function isoFromSerial(v, is1904) {
    var days = is1904 ? v - 24107 : v - 25569;
    var ms = Math.round(days * 86400000 / 1000) * 1000;
    var d = new Date(ms);
    if (isNaN(d.getTime())) return String(v);
    var iso = d.toISOString();
    if (v % 1 === 0) return iso.slice(0, 10);
    if (v < 1) return iso.slice(11, 19);
    return iso.slice(0, 19);
  }

  function numberText(raw) {
    var n = Number(raw);
    return isFinite(n) ? String(+n.toPrecision(15)) : raw;
  }

  function tagText(s, tag) {
    var open = s.indexOf('<' + tag);
    while (open >= 0) {
      var c = s.charCodeAt(open + tag.length + 1);
      if (c === 62 || c === 32 || c === 47) break;
      open = s.indexOf('<' + tag, open + 1);
    }
    if (open < 0) return null;
    var gt = s.indexOf('>', open);
    if (gt < 0 || s.charCodeAt(gt - 1) === 47) return '';
    var end = s.indexOf('</' + tag + '>', gt);
    return s.slice(gt + 1, end < 0 ? s.length : end);
  }

  function allTagText(s, tag) {
    var out = '';
    var p = 0;
    for (var g = 0; g < 100000; g++) {
      var open = s.indexOf('<' + tag, p);
      if (open < 0) break;
      var c = s.charCodeAt(open + tag.length + 1);
      if (c !== 62 && c !== 32 && c !== 47) { p = open + 1; continue; }
      var gt = s.indexOf('>', open);
      if (gt < 0) break;
      if (s.charCodeAt(gt - 1) === 47) { p = gt + 1; continue; }
      var end = s.indexOf('</' + tag + '>', gt);
      if (end < 0) break;
      out += s.slice(gt + 1, end);
      p = end + tag.length + 3;
    }
    return out;
  }

  // Removes every open...close block. An opening that is never closed is left alone, like a lazy pattern would,
  // but without rescanning to the end of the text for each opening.
  function stripBlocks(s, open, close) {
    var p = s.indexOf(open);
    if (p < 0) return s;
    var out = '';
    var last = 0;
    while (p >= 0) {
      var e = s.indexOf(close, p + open.length);
      if (e < 0) break;
      out += s.slice(last, p);
      last = e + close.length;
      p = s.indexOf(open, last);
    }
    return out + s.slice(last);
  }

  function sharedStrings(files) {
    var b = files.get('xl/sharedStrings.xml');
    if (!b) return [];
    var xml = utf8(b);
    var T = dep('text');
    var out = [];
    var p = 0;
    for (var g = 0; g < 2000000; g++) {
      var open = xml.indexOf('<si', p);
      if (open < 0) break;
      var c = xml.charCodeAt(open + 3);
      if (c !== 62 && c !== 32 && c !== 47) { p = open + 3; continue; }
      var gt = xml.indexOf('>', open);
      if (gt < 0) break;
      if (xml.charCodeAt(gt - 1) === 47) { out.push(''); p = gt + 1; continue; }
      var end = xml.indexOf('</si>', gt);
      if (end < 0) end = xml.length;
      var body = stripBlocks(xml.slice(gt + 1, end), '<rPh', '</rPh>');
      out.push(T.decodeEntities(allTagText(body, 't')));
      p = end + 5;
    }
    return out;
  }

  function colNumber(ref) {
    var n = 0;
    for (var i = 0; i < ref.length; i++) {
      var c = ref.charCodeAt(i);
      if (c < 65 || c > 90) break;
      n = n * 26 + (c - 64);
    }
    return n;
  }

  function scanSheet(xml, shared, kinds, is1904) {
    var T = dep('text');
    var rows = [];
    var truncated = false;
    var p = 0;
    for (var g = 0; g < 5000000; g++) {
      var i = xml.indexOf('<row', p);
      if (i < 0) break;
      var ch = xml.charCodeAt(i + 4);
      if (ch !== 32 && ch !== 62 && ch !== 47) { p = i + 4; continue; }
      var gt = xml.indexOf('>', i);
      if (gt < 0) break;
      var self = xml.charCodeAt(gt - 1) === 47;
      var end = self ? gt + 1 : xml.indexOf('</row>', gt);
      if (end < 0) end = xml.length;
      var rowXml = self ? '' : xml.slice(gt + 1, end);
      p = self ? gt + 1 : end + 6;
      if (!rowXml) continue;
      if (rows.length >= MAX_ROWS) { truncated = true; break; }
      var cells = [];
      var cp = 0;
      var next = 1;
      for (var k = 0; k < 20000; k++) {
        var ci = rowXml.indexOf('<c', cp);
        if (ci < 0) break;
        var c2 = rowXml.charCodeAt(ci + 2);
        if (c2 !== 32 && c2 !== 62 && c2 !== 47) { cp = ci + 2; continue; }
        var cg = rowXml.indexOf('>', ci);
        if (cg < 0) break;
        var tag = rowXml.slice(ci + 2, cg);
        var selfC = tag.charCodeAt(tag.length - 1) === 47;
        var cend = selfC ? cg + 1 : rowXml.indexOf('</c>', cg);
        if (cend < 0) cend = rowXml.length;
        var inner = selfC ? '' : rowXml.slice(cg + 1, cend);
        cp = selfC ? cg + 1 : cend + 4;
        var rm = /\br="([A-Z]+)\d*"/.exec(tag);
        var col = rm ? colNumber(rm[1]) : next;
        next = col + 1;
        if (col > 500 || col < 1) continue;
        var tm = /\bt="([^"]*)"/.exec(tag);
        var sm = /\bs="(\d+)"/.exec(tag);
        var type = tm ? tm[1] : 'n';
        var val = '';
        if (type === 'inlineStr') val = T.decodeEntities(allTagText(inner, 't'));
        else {
          var v = tagText(inner, 'v');
          if (v !== null && v !== '') {
            if (type === 's') val = shared[+v] === undefined ? '' : shared[+v];
            else if (type === 'str' || type === 'd') val = T.decodeEntities(v);
            else if (type === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
            else if (type === 'e') val = T.decodeEntities(v);
            else {
              var kind = sm ? kinds[+sm[1]] : '';
              if (kind === 'date' && isFinite(+v)) val = isoFromSerial(+v, is1904);
              else if (kind && kind.pct !== undefined && isFinite(+v)) val = (+v * 100).toFixed(kind.pct) + '%';
              else val = numberText(v);
            }
          }
        }
        val = T.flattenLines(val).replace(/\|/g, '/').trim();
        if (val) cells[col] = val;
      }
      if (cells.length) rows.push(cells);
    }
    return { rows: rows, truncated: truncated };
  }

  async function xlsx(bytes) {
    var files = await openZip(bytes, function (n) {
      return /^xl\/(workbook|styles|sharedStrings)\.xml$/.test(n) || n === 'xl/_rels/workbook.xml.rels' || /^xl\/worksheets\/[^/]+\.xml$/.test(n) || /^docProps\/(core|app)\.xml$/.test(n);
    });
    var wb = xmlOf(files, 'xl/workbook.xml');
    if (!wb) throw bad();
    var rels = relsMap(xmlOf(files, 'xl/_rels/workbook.xml.rels') || { c: [] }, 'xl/');
    var pr = descendants(wb, 'workbookPr')[0];
    var is1904 = /^(1|true)$/i.test(attr(pr, 'date1904'));
    var shared = sharedStrings(files);
    var kinds = styleKinds(files);
    var out = [];
    var chars = 0;
    var names = [];
    var sheets = descendants(wb, 'sheet');
    for (var i = 0; i < sheets.length && chars < MAX_CHARS; i++) {
      var sh = sheets[i];
      var state = attr(sh, 'state');
      if (state === 'hidden' || state === 'veryHidden') continue;
      var rel = rels[attr(sh, 'r:id')];
      var path = rel ? rel.path : 'xl/worksheets/sheet' + (i + 1) + '.xml';
      var b = files.get(path);
      if (!b) continue;
      var res = scanSheet(utf8(b), shared, kinds, is1904);
      var minCol = 1e9;
      res.rows.forEach(function (r) {
        for (var c = 1; c < r.length; c++) if (r[c]) { if (c < minCol) minCol = c; break; }
      });
      var lines = res.rows.map(function (r) {
        var cells = [];
        var gap = 0;
        for (var c = minCol; c < r.length; c++) {
          // a long run of empty columns adds nothing; keep at most two
          if (!r[c] && ++gap > 2) continue;
          if (r[c]) gap = 0;
          cells.push(r[c] || '');
        }
        while (cells.length && !cells[cells.length - 1]) cells.pop();
        return cells.join(' | ');
      }).filter(Boolean);
      if (res.truncated) lines.push('(Only the first ' + MAX_ROWS + ' rows of this sheet are included.)');
      var name = attr(sh, 'name');
      names.push(name);
      if (!lines.length) continue;
      var block = '## ' + (name || 'Sheet ' + (i + 1)) + '\n\n' + lines.join('\n');
      chars += block.length;
      out.push(block);
    }
    return finish(out.join('\n\n'), coreMeta(files), { sheets: names });
  }

  return {
    docx: docx,
    pptx: pptx,
    xlsx: xlsx
  };
});
