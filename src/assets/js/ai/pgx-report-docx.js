/* PGX['report-docx']: the Word (.docx) report, built from the PGX.md AST and PGX.zip. Valid OOXML with styles,
   numbering, hyperlinks, bookmarks (citation markers jump to the source list) and a footer with page numbers.
   Called by PGX.report with its normalised doc; use PGX.report.build('docx', report) instead of calling this. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['report-docx'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var INK = '1C1F22';
  var MUTED = '5A6067';
  var ACCENT = 'C20000';
  var ACCENT_DARK = '940000';
  var LINE = 'DDE1E7';
  var SOFT = 'F7F8FA';
  var GREY = 'EFF1F5';
  var LINK = '0C59BC';
  var TEXT_W = 9638; // A4 page with 2 cm margins, in twentieths of a point

  var DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  var NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  var FONT = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Tahoma"/>';
  var MONO = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas" w:cs="Consolas"/>';

  // XML 1.0 cannot carry most control characters; hostile text may contain them.
  function xmlSafe(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''); }
  function esc(s) { return xmlSafe(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---- static parts -----------------------------------------------------------------------------------------

  function sz(half) { return '<w:sz w:val="' + half + '"/><w:szCs w:val="' + half + '"/>'; }
  function color(c) { return '<w:color w:val="' + c + '"/>'; }
  function side(name, width, space, c) { return '<w:' + name + ' w:val="single" w:sz="' + width + '" w:space="' + space + '" w:color="' + c + '"/>'; }
  function pstyle(id, name, o) {
    return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/>' +
      (o.next ? '<w:next w:val="' + o.next + '"/>' : '') + '<w:uiPriority w:val="' + (o.ui || 20) + '"/><w:qFormat/>' +
      (o.ppr ? '<w:pPr>' + o.ppr + '</w:pPr>' : '') + (o.rpr ? '<w:rPr>' + o.rpr + '</w:rPr>' : '') + '</w:style>';
  }

  function stylesXml() {
    var heading = function (n, half, before) {
      return pstyle('Heading' + n, 'heading ' + n, {
        next: 'Normal', ui: 9,
        ppr: '<w:keepNext/><w:keepLines/><w:spacing w:before="' + before + '" w:after="100"/><w:outlineLvl w:val="' + (n - 1) + '"/>',
        rpr: '<w:b/><w:bCs/>' + color(INK) + sz(half)
      });
    };
    var box = side('top', 4, 6, LINE) + side('left', 4, 6, LINE) + side('bottom', 4, 6, LINE) + side('right', 4, 6, LINE);
    var grid = GRID;
    return DECL + '<w:styles ' + NS_W + '>' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' + FONT + sz(22) + '<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="th-TH"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
      pstyle('Title', 'Title', { next: 'Normal', ui: 10, ppr: '<w:keepNext/><w:pBdr>' + side('bottom', 18, 6, ACCENT) + '</w:pBdr><w:spacing w:before="0" w:after="160"/>', rpr: '<w:b/><w:bCs/>' + color(INK) + sz(48) }) +
      pstyle('Subtitle', 'Subtitle', { next: 'Normal', ui: 11, ppr: '<w:spacing w:after="120"/>', rpr: color(MUTED) + sz(28) }) +
      heading(1, 32, 360) + heading(2, 28, 280) + heading(3, 24, 220) + heading(4, 22, 180) + heading(5, 22, 180) + heading(6, 22, 180) +
      pstyle('Meta', 'Meta', { ppr: '<w:spacing w:after="20"/>', rpr: color(MUTED) + sz(19) }) +
      pstyle('Notice', 'Notice', { ppr: '<w:pBdr>' + side('left', 24, 8, ACCENT) + '</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="FFF0F0"/><w:spacing w:before="160" w:after="200"/><w:ind w:left="170"/>', rpr: color(ACCENT_DARK) + sz(20) }) +
      pstyle('ListParagraph', 'List Paragraph', { ui: 34, ppr: '<w:spacing w:after="60"/><w:ind w:left="720"/><w:contextualSpacing/>' }) +
      pstyle('Quote', 'Quote', { ui: 29, ppr: '<w:pBdr>' + side('left', 18, 10, LINE) + '</w:pBdr><w:spacing w:after="120"/><w:ind w:left="360"/>', rpr: '<w:i/><w:iCs/>' + color('3E4246') }) +
      pstyle('Code', 'Code', { ppr: '<w:pBdr>' + box + '</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="' + SOFT + '"/><w:spacing w:before="60" w:after="160" w:line="264" w:lineRule="auto"/>', rpr: MONO + sz(19) }) +
      '<w:style w:type="character" w:styleId="CodeChar"><w:name w:val="Code Char"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="20"/><w:qFormat/><w:rPr>' + MONO + sz(20) + '<w:shd w:val="clear" w:color="auto" w:fill="' + GREY + '"/></w:rPr></w:style>' +
      pstyle('TableText', 'Table Text', { ppr: '<w:spacing w:before="40" w:after="40" w:line="259" w:lineRule="auto"/>', rpr: sz(20) }) +
      pstyle('Source', 'Source', { ppr: '<w:spacing w:after="80"/><w:ind w:left="567" w:hanging="567"/>' }) +
      pstyle('Footer', 'footer', { ui: 99, ppr: '<w:tabs><w:tab w:val="right" w:pos="' + TEXT_W + '"/></w:tabs><w:spacing w:after="0"/>', rpr: color(MUTED) + sz(18) }) +
      '<w:style w:type="table" w:styleId="OracleTable"><w:name w:val="Oracle Table"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="59"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
      '<w:tblPr><w:tblBorders>' + grid + '</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:bCs/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="' + SOFT + '"/></w:tcPr></w:tblStylePr></w:style>' +
      '</w:styles>';
  }

  // numId 1 is the bullet list; every numbered list gets its own w:num so it restarts at its own start number.
  function numberingXml(extra) {
    var lvl = function (i, bullet) {
      var fmt = bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
      var text = bullet ? ['\u2022', '\u2013', '\u2022'][i % 3] : '%' + (i + 1) + '.';
      return '<w:lvl w:ilvl="' + i + '"><w:start w:val="1"/><w:numFmt w:val="' + fmt + '"/><w:lvlText w:val="' + text + '"/><w:lvlJc w:val="left"/>' +
        '<w:pPr><w:ind w:left="' + 720 * (i + 1) + '" w:hanging="360"/></w:pPr>' +
        (bullet ? '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:hint="default"/></w:rPr>' : '') + '</w:lvl>';
    };
    var abs = function (id, bullet) {
      var s = '<w:abstractNum w:abstractNumId="' + id + '"><w:nsid w:val="5A3C000' + id + '"/><w:multiLevelType w:val="hybridMultilevel"/>';
      for (var i = 0; i < 9; i++) s += lvl(i, bullet);
      return s + '</w:abstractNum>';
    };
    return DECL + '<w:numbering ' + NS_W + '>' + abs(1, true) + abs(2, false) +
      '<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>' + extra.join('') + '</w:numbering>';
  }

  function settingsXml() {
    return DECL + '<w:settings ' + NS_W + '><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>' +
      '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
  }

  function footerXml(notice) {
    var t = function (s) { return '<w:r><w:t xml:space="preserve">' + esc(s) + '</w:t></w:r>'; };
    var field = function (instr) { return '<w:fldSimple w:instr=" ' + instr + ' "><w:r><w:t>1</w:t></w:r></w:fldSimple>'; };
    return DECL + '<w:ftr ' + NS_W + ' ' + NS_R + '><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>' + t(notice) + '<w:r><w:tab/></w:r>' + t('Page ') + field('PAGE') + t(' of ') + field('NUMPAGES') + '</w:p></w:ftr>';
  }

  function coreXml(doc, when) {
    var iso = when.toISOString().replace(/\.\d{3}Z$/, 'Z');
    return DECL + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(doc.title) + '</dc:title><dc:subject>' + esc(doc.subtitle) + '</dc:subject><dc:creator>' + esc(doc.author || 'PropertyGuru Oracle') + '</dc:creator>' +
      '<dc:description>' + esc(doc.notice) + '</dc:description><cp:lastModifiedBy>PropertyGuru Oracle</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified></cp:coreProperties>';
  }
  function appXml() {
    return DECL + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>PropertyGuru Oracle</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><Company>PropertyGuru</Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0000</AppVersion></Properties>';
  }

  var OVERRIDES = {
    '/word/document.xml': 'wordprocessingml.document.main+xml',
    '/word/styles.xml': 'wordprocessingml.styles+xml',
    '/word/numbering.xml': 'wordprocessingml.numbering+xml',
    '/word/settings.xml': 'wordprocessingml.settings+xml',
    '/word/footer1.xml': 'wordprocessingml.footer+xml'
  };
  function contentTypesXml() {
    var s = DECL + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>';
    Object.keys(OVERRIDES).forEach(function (k) { s += '<Override PartName="' + k + '" ContentType="application/vnd.openxmlformats-officedocument.' + OVERRIDES[k] + '"/>'; });
    return s + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
  }
  function rootRelsXml() {
    return DECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="' + REL + 'extended-properties" Target="docProps/app.xml"/></Relationships>';
  }
  function docRelsXml(links) {
    return DECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + REL + 'styles" Target="styles.xml"/><Relationship Id="rId2" Type="' + REL + 'numbering" Target="numbering.xml"/>' +
      '<Relationship Id="rId3" Type="' + REL + 'settings" Target="settings.xml"/><Relationship Id="rId4" Type="' + REL + 'footer" Target="footer1.xml"/>' +
      links.join('') + '</Relationships>';
  }

  // ---- document body ----------------------------------------------------------------------------------------

  var GRID = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (n) { return side(n, 4, 0, LINE); }).join('');
  var BR = '<w:r><w:br/></w:r>';
  var SECT = '<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  var SPACER = '<w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="exact"/></w:pPr></w:p>';

  function ext(f, add) {
    var o = {};
    var k;
    for (k in f) o[k] = f[k];
    for (k in add) o[k] = add[k];
    return o;
  }
  function rPr(f) {
    var x = '';
    if (f.style) x += '<w:rStyle w:val="' + f.style + '"/>';
    if (f.sym) x += '<w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" w:eastAsia="Segoe UI Symbol" w:cs="Segoe UI Symbol"/>';
    if (f.b) x += '<w:b/><w:bCs/>';
    if (f.i) x += '<w:i/><w:iCs/>';
    if (f.del) x += '<w:strike/>';
    if (f.color) x += color(f.color);
    if (f.size) x += sz(f.size);
    if (f.u) x += '<w:u w:val="single"/>';
    if (f.sup) x += '<w:vertAlign w:val="superscript"/>';
    return x ? '<w:rPr>' + x + '</w:rPr>' : '';
  }
  function run(text, f) {
    text = xmlSafe(text);
    if (text === '') return '';
    var pr = rPr(f || {});
    var parts = text.split('\t');
    var s = '';
    for (var i = 0; i < parts.length; i++) {
      if (i > 0) s += '<w:r>' + pr + '<w:tab/></w:r>';
      if (parts[i]) s += '<w:r>' + pr + '<w:t xml:space="preserve">' + esc(parts[i]) + '</w:t></w:r>';
    }
    return s;
  }
  // Paragraph properties in the order the schema requires.
  function pPr(p) {
    var x = '';
    if (p.style) x += '<w:pStyle w:val="' + p.style + '"/>';
    if (p.keepNext) x += '<w:keepNext/>';
    if (p.num) x += '<w:numPr><w:ilvl w:val="' + p.num[0] + '"/><w:numId w:val="' + p.num[1] + '"/></w:numPr>';
    if (p.border) x += p.border;
    if (p.spacing) x += p.spacing;
    if (p.ind) x += '<w:ind w:left="' + p.ind + '"' + (p.hang ? ' w:hanging="' + p.hang + '"' : '') + '/>';
    if (p.jc) x += '<w:jc w:val="' + p.jc + '"/>';
    return x ? '<w:pPr>' + x + '</w:pPr>' : '';
  }
  function para(p, inner) { return '<w:p>' + pPr(p) + (inner || '') + '</w:p>'; }

  function makeCtx(md) {
    var c = { md: md, links: [], linkIds: {}, nums: [], bookmark: 1 };
    c.link = function (url) {
      if (!c.linkIds[url]) {
        var id = 'rId' + (10 + c.links.length);
        c.linkIds[url] = id;
        c.links.push('<Relationship Id="' + id + '" Type="' + REL + 'hyperlink" Target="' + esc(url) + '" TargetMode="External"/>');
      }
      return c.linkIds[url];
    };
    c.ordered = function (start, ilvl) {
      var id = 2 + c.nums.length;
      c.nums.push('<w:num w:numId="' + id + '"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="' + ilvl + '"><w:startOverride w:val="' + (start | 0) + '"/></w:lvlOverride></w:num>');
      return id;
    };
    return c;
  }

  function inl(nodes, f, ctx) {
    var s = '';
    for (var k = 0; k < nodes.length; k++) {
      var n = nodes[k];
      switch (n.t) {
        case 'text': s += run(n.v, f); break;
        case 'code': s += run(n.v, ext(f, { style: 'CodeChar' })); break;
        case 'em': s += inl(n.c, ext(f, { i: 1 }), ctx); break;
        case 'strong': s += inl(n.c, ext(f, { b: 1 }), ctx); break;
        case 'del': s += inl(n.c, ext(f, { del: 1 }), ctx); break;
        case 'br': s += BR; break;
        case 'soft': s += run(' ', f); break;
        case 'link': {
          var inner = inl(n.c, ext(f, { color: LINK, u: 1 }), ctx);
          s += /^(https?:|mailto:)/i.test(n.href) ? '<w:hyperlink r:id="' + ctx.link(n.href) + '" w:history="1">' + inner + '</w:hyperlink>' : inner;
          break;
        }
        case 'cite':
          s += '<w:hyperlink w:anchor="src_' + (n.n | 0) + '" w:history="1">' + run('[' + (n.n | 0) + ']', ext(f, { color: LINK, sup: 1 })) + '</w:hyperlink>';
          break;
      }
    }
    return s;
  }
  function plainLen(nodes) {
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var x = nodes[i];
      if (x.t === 'text' || x.t === 'code') n += x.v.length;
      else if (x.c) n += plainLen(x.c);
      else n += x.t === 'cite' ? 3 : 1;
    }
    return n;
  }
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

  // o = { ind: left indent from list items, q: block quote depth, hoff: heading shift }
  function tableXml(b, ctx, o) {
    var cols = b.head.length;
    var indent = o.ind + 360 * o.q;
    var total = Math.max(TEXT_W - indent, 1440);
    var weight = [];
    var c;
    var r;
    for (c = 0; c < cols; c++) {
      var m = plainLen(b.head[c]);
      for (r = 0; r < b.rows.length; r++) m = Math.max(m, plainLen(b.rows[r][c] || []));
      weight.push(Math.max(6, Math.min(60, m)));
    }
    var sum = weight.reduce(function (a, x) { return a + x; }, 0);
    var widths = weight.map(function (w) { return Math.max(360, Math.floor(total * w / sum)); });
    var width = widths.reduce(function (a, x) { return a + x; }, 0);
    var row = function (cells, head) {
      var s = '<w:tr><w:trPr><w:cantSplit/>' + (head ? '<w:tblHeader/>' : '') + '</w:trPr>';
      for (var i = 0; i < cols; i++) {
        s += '<w:tc><w:tcPr><w:tcW w:w="' + widths[i] + '" w:type="dxa"/>' + (head ? '<w:shd w:val="clear" w:color="auto" w:fill="' + SOFT + '"/>' : '') + '</w:tcPr>' +
          para({ style: 'TableText', jc: b.align[i] || '' }, inl(cells[i] || [], head ? { b: 1 } : {}, ctx)) + '</w:tc>';
      }
      return s + '</w:tr>';
    };
    var s = '<w:tbl><w:tblPr><w:tblStyle w:val="OracleTable"/><w:tblW w:w="' + width + '" w:type="dxa"/>' + (indent ? '<w:tblInd w:w="' + indent + '" w:type="dxa"/>' : '') +
      '<w:tblBorders>' + GRID + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + row(b.head, true);
    for (r = 0; r < b.rows.length; r++) s += row(b.rows[r], false);
    return s + '</w:tbl>' + SPACER;
  }

  function listXml(b, ctx, o, depth) {
    var ilvl = Math.min(depth, 8);
    var numId = b.ordered ? ctx.ordered(b.start, ilvl) : 1;
    var left = o.ind + 360 * o.q + 720 * (ilvl + 1);
    var inner = { ind: o.ind + 720 * (ilvl + 1), q: o.q, hoff: o.hoff };
    var s = '';
    b.items.forEach(function (it) {
      var task = it.checked === true || it.checked === false;
      var lead = task ? run((it.checked ? '\u2611' : '\u2610') + '\t', { sym: 1 }) : '';
      var marker = function (text) {
        return para(task ? { style: 'ListParagraph', ind: left, hang: 360 } : { style: 'ListParagraph', num: [ilvl, numId], ind: left, hang: 360 }, text);
      };
      var first = true;
      it.c.forEach(function (blk) {
        if (blk.t === 'paragraph') s += first ? marker(lead + inl(blk.c, {}, ctx)) : para({ ind: left }, inl(blk.c, {}, ctx));
        else {
          if (first) s += marker(lead);
          s += blk.t === 'list' ? listXml(blk, ctx, o, ilvl + 1) : blockXml(blk, ctx, inner);
        }
        first = false;
      });
      if (first) s += marker(lead);
    });
    return s;
  }

  function blockXml(b, ctx, o) {
    var left = o.ind + 360 * o.q;
    switch (b.t) {
      case 'heading': return para({ style: 'Heading' + Math.min(6, b.level + o.hoff) }, inl(b.c, {}, ctx));
      case 'paragraph': return para({ style: o.q ? 'Quote' : '', ind: left }, inl(b.c, {}, ctx));
      case 'code': {
        var lines = b.text.split('\n');
        var s = '';
        for (var i = 0; i < lines.length; i++) s += run(lines[i]) + (i < lines.length - 1 ? BR : '');
        return para({ style: 'Code', ind: left }, s);
      }
      case 'quote': return blocksXml(b.c, ctx, { ind: o.ind, q: o.q + 1, hoff: o.hoff });
      case 'hr': return para({ border: '<w:pBdr>' + side('bottom', 6, 1, 'C0C4CC') + '</w:pBdr>', spacing: '<w:spacing w:before="120" w:after="120"/>', ind: left }, '');
      case 'list': return listXml(b, ctx, o, 0);
      case 'table': return tableXml(b, ctx, o);
    }
    return '';
  }
  function blocksXml(blocks, ctx, o) {
    var s = '';
    for (var i = 0; i < blocks.length; i++) s += blockXml(blocks[i], ctx, o);
    return s;
  }

  function sourcesXml(doc, ctx) {
    var s = para({ style: 'Heading1' }, run('Sources'));
    doc.sources.forEach(function (src) {
      var id = ctx.bookmark++;
      var link = function (text, f) { return '<w:hyperlink r:id="' + ctx.link(src.url) + '" w:history="1">' + run(text, ext(f, { color: LINK, u: 1 })) + '</w:hyperlink>'; };
      var inner = '<w:bookmarkStart w:id="' + id + '" w:name="src_' + src.n + '"/>' + run('[' + src.n + ']', { b: 1 }) + '<w:r><w:tab/></w:r>' +
        (src.url ? link(src.title, {}) : run(src.title)) + (src.kind ? run(' (' + src.kind + ')', { color: MUTED }) : '');
      if (src.url) inner += BR + link(src.url, { size: 19 });
      if (src.note) inner += BR + run(src.note);
      s += para({ style: 'Source' }, inner + '<w:bookmarkEnd w:id="' + id + '"/>');
    });
    return s;
  }

  function conversationXml(doc, ctx) {
    var s = para({ style: 'Heading1' }, run('Conversation'));
    doc.messages.forEach(function (m) {
      s += para({ style: 'Meta', keepNext: 1 }, run(m.label, { b: 1 }) + (m.at ? run(' - ' + m.at) : ''));
      if (m.role === 'user') {
        var lines = m.content.split('\n');
        s += para({}, lines.map(function (l, i) { return run(l) + (i < lines.length - 1 ? BR : ''); }).join(''));
      } else {
        var blocks = ctx.md.parse(m.content);
        s += blocksXml(blocks, ctx, { ind: 0, q: 0, hoff: Math.max(0, 3 - minHeading(blocks)) });
      }
    });
    return s;
  }

  async function build(doc) {
    var md = dep('md');
    var zip = dep('zip');
    var ctx = makeCtx(md);
    var byN = {};
    doc.sources.forEach(function (s) { byN[s.n] = s; });
    var cite = function (n) { return byN[n] ? { href: '#src-' + n } : null; };
    var body = para({ style: 'Title' }, run(doc.title));
    if (doc.subtitle) body += para({ style: 'Subtitle' }, run(doc.subtitle));
    doc.metaLines.forEach(function (l) { body += para({ style: 'Meta' }, run(l[0] + ': ', { b: 1 }) + run(l[1])); });
    body += para({ style: 'Notice' }, run(doc.notice));
    body += blocksXml(md.parse(doc.markdown, { cite: cite }), ctx, { ind: 0, q: 0, hoff: 0 });
    if (doc.sources.length) body += sourcesXml(doc, ctx);
    if (doc.messages && doc.messages.length) body += conversationXml(doc, ctx);

    var when = new Date(doc.createdAt);
    if (isNaN(when)) when = new Date();
    return zip.write([
      { name: '[Content_Types].xml', data: contentTypesXml() },
      { name: '_rels/.rels', data: rootRelsXml() },
      { name: 'word/document.xml', data: DECL + '<w:document ' + NS_W + ' ' + NS_R + '><w:body>' + body + SECT + '</w:body></w:document>' },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml(ctx.links) },
      { name: 'word/styles.xml', data: stylesXml() },
      { name: 'word/numbering.xml', data: numberingXml(ctx.nums) },
      { name: 'word/settings.xml', data: settingsXml() },
      { name: 'word/footer1.xml', data: footerXml(doc.notice) },
      { name: 'docProps/core.xml', data: coreXml(doc, when) },
      { name: 'docProps/app.xml', data: appXml() }
    ], { date: when });
  }

  return { build: build };
});
