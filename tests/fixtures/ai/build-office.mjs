// Hand-built Office files for the extractor tests (made with PGX.zip). They follow the OOXML layout that Word,
// PowerPoint and Excel write, but are minimal: they are meant to exercise the extractor, not to be opened in Office.
//   word-style.docx  styles, numbering, table, hyperlink, footnote, header/footer, text box, tracked changes, fields
//   deck.pptx        slides listed out of file order, placeholders, table, group, notes
//   rates.xlsx       shared/inline strings, dates, percentages, booleans, formulas, errors, hidden sheet, Thai sheet name
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const zip = require(path.join(here, '../../../src/assets/js/ai/pgx-zip.js'));

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const rels = (items) => XML + `<Relationships xmlns="${PKG_REL}">` + items.map(([id, type, target, ext]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : REL + '/' + type}" Target="${target}"${ext ? ' TargetMode="External"' : ''}/>`).join('') + '</Relationships>';
const types = (defaults, overrides) => XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + overrides.map(([part, ct]) => `<Override PartName="${part}" ContentType="${ct}"/>`).join('') + '</Types>';
const CT = 'application/vnd.openxmlformats-officedocument.';
const core = (title, author) => XML + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">2026-11-30T09:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-01T09:30:00Z</dcterms:modified></cp:coreProperties>`;
const app = (inner) => XML + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${inner}</Properties>`;
const coreTypes = [['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ['/docProps/app.xml', CT + 'extended-properties+xml']];
const rootRels = (main) => rels([['rId1', 'officeDocument', main], ['rId2', PKG_REL + '/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]);

// ---- docx ----
async function wordStyle() {
  const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml"`;
  const run = (t, rpr = '') => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const para = (inner, ppr = '') => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${inner}</w:p>`;
  const style = (id) => `<w:pStyle w:val="${id}"/>`;
  const num = (id, lvl) => `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${id}"/></w:numPr>`;
  const cell = (inner, pr = '') => `<w:tc><w:tcPr>${pr}</w:tcPr>${inner}</w:tc>`;
  const body = [
    para(run('Home loan guide'), style('Title')),
    para(run('Overview'), style('Heading1')),
    para(run('Buying a home with a loan means comparing the ') + run('interest rate', '<w:b/>') + run(', the loan tenure and the monthly repayment. See the ') +
      `<w:hyperlink r:id="rId10" w:history="1">${run('rate page', '<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>` + run('.') +
      '<w:del w:id="1" w:author="a"><w:r><w:delText>removed words</w:delText></w:r></w:del>' + `<w:ins w:id="2" w:author="a">${run(' Rates change weekly.')}</w:ins>` +
      '<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="2"/></w:r>'),
    para(run('Languages'), style('Heading2')),
    para(run('\u0e20\u0e32\u0e29\u0e32\u0e44\u0e17\u0e22 \u0e01\u0e32\u0e23\u0e01\u0e39\u0e49\u0e0b\u0e37\u0e49\u0e2d\u0e1a\u0e49\u0e32\u0e19 \u0e15\u0e49\u0e2d\u0e07\u0e40\u0e1b\u0e23\u0e35\u0e22\u0e1a\u0e40\u0e17\u0e35\u0e22\u0e1a\u0e2d\u0e31\u0e15\u0e23\u0e32\u0e14\u0e2d\u0e01\u0e40\u0e1a\u0e35\u0e49\u0e22')),
    para(run('vay mua nh\u00e0 ti\u1ebfng Vi\u1ec7t: l\u00e3i su\u1ea5t ph\u1ee5 thu\u1ed9c v\u00e0o s\u1ed1 ti\u1ec1n vay.')),
    para(''),
    para(run('Prepare payslips'), style('ListBullet')),
    para(run('Check credit history'), style('ListBullet')),
    para(run('Ask the bank'), num(1, 1)),
    para(run('Compare banks'), num(2, 0)),
    para(run('Apply online'), num(2, 0)),
    para(run('Wait for the offer letter'), num(2, 0)),
    '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>' +
      `<w:tr>${cell(para(run('Bank', '<w:b/>')))}${cell(para(run('Rate', '<w:b/>')))}${cell(para(run('Tenure', '<w:b/>')), '<w:vMerge w:val="restart"/>')}</w:tr>` +
      `<w:tr>${cell(para(run('Alpha Bank')))}${cell(para(run('3.10%')))}${cell(para(run('25 years')), '<w:vMerge w:val="restart"/>')}</w:tr>` +
      `<w:tr>${cell(para(run('Beta Credit')))}${cell(para(run('3.45%')) + para(run('(fixed)')))}${cell(para(''), '<w:vMerge/>')}</w:tr>` +
      `<w:tr>${cell(para(run('\u0e18\u0e19\u0e32\u0e04\u0e32\u0e23\u0e2d\u0e31\u0e25\u0e1f\u0e32')))}${cell(para(run('2.95%')))}${cell(para(run('20 years')))}</w:tr></w:tbl>`,
    para(run('A text box follows. ') + '<w:r><w:pict><v:shape><v:textbox><w:txbxContent>' + para(run('Text box note: keep the original payslips.')) + '</w:txbxContent></v:textbox></v:shape></w:pict></w:r>'),
    '<w:sdt><w:sdtPr/><w:sdtContent>' + para(run('Content control paragraph.')) + '</w:sdtContent></w:sdt>',
    '<w:sectPr><w:headerReference w:type="default" r:id="rId8"/><w:footerReference w:type="default" r:id="rId9"/></w:sectPr>'
  ].join('');
  const styles = XML + `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="56"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style></w:styles>';
  const lvl = (i, fmt, text) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/></w:lvl>`;
  const numbering = XML + `<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0">${lvl(0, 'bullet', '\u2022')}${lvl(1, 'bullet', 'o')}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvl(0, 'decimal', '%1.')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  const notes = XML + `<w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1">${para('<w:r><w:separator/></w:r>')}</w:footnote><w:footnote w:type="continuationSeparator" w:id="0">${para('<w:r><w:continuationSeparator/></w:r>')}</w:footnote><w:footnote w:id="2">${para(run("Rates change weekly; check the bank's own page."))}</w:footnote></w:footnotes>`;
  const header = XML + `<w:hdr ${NS}>${para(run('Example Bank - home loan sheet'))}</w:hdr>`;
  const footer = XML + `<w:ftr ${NS}>${para(run('Confidential ') + '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>')}</w:ftr>`;
  return zip.write([
    { name: '[Content_Types].xml', data: types([], [['/word/document.xml', CT + 'wordprocessingml.document.main+xml'], ['/word/styles.xml', CT + 'wordprocessingml.styles+xml'], ['/word/numbering.xml', CT + 'wordprocessingml.numbering+xml'], ['/word/footnotes.xml', CT + 'wordprocessingml.footnotes+xml'], ['/word/header1.xml', CT + 'wordprocessingml.header+xml'], ['/word/footer1.xml', CT + 'wordprocessingml.footer+xml'], ...coreTypes]) },
    { name: '_rels/.rels', data: rootRels('word/document.xml') },
    { name: 'word/_rels/document.xml.rels', data: rels([['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footnotes', 'footnotes.xml'], ['rId8', 'header', 'header1.xml'], ['rId9', 'footer', 'footer1.xml'], ['rId10', 'hyperlink', 'https://example.com/rates', true]]) },
    { name: 'word/document.xml', data: XML + `<w:document ${NS}><w:body>${body}</w:body></w:document>` },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/numbering.xml', data: numbering },
    { name: 'word/footnotes.xml', data: notes },
    { name: 'word/header1.xml', data: header },
    { name: 'word/footer1.xml', data: footer },
    { name: 'docProps/core.xml', data: core('Word-style loan sheet', 'Fixture Author') },
    { name: 'docProps/app.xml', data: app('<Pages>2</Pages><Words>120</Words><Application>build-office.mjs</Application>') }
  ]);
}

// ---- pptx ----
async function deck() {
  const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const paras = (list) => list.map((t) => (typeof t === 'string' ? `<a:p><a:r><a:t>${esc(t)}</a:t></a:r></a:p>` : `<a:p><a:pPr lvl="${t.lvl}"/><a:r><a:t>${esc(t.t)}</a:t></a:r></a:p>`)).join('');
  const xfrm = (x, y) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="3000000" cy="500000"/></a:xfrm>`;
  const sp = (id, name, ph, pos, content) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph ? `<p:ph ${ph}/>` : ''}</p:nvPr></p:nvSpPr><p:spPr>${pos ? xfrm(pos[0], pos[1]) : ''}</p:spPr><p:txBody><a:bodyPr/>${content}</p:txBody></p:sp>`;
  const slide = (shapes) => XML + `<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld></p:sld>`;
  const cellX = (t) => `<a:tc><a:txBody><a:bodyPr/>${paras([t])}</a:txBody></a:tc>`;
  const table = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="5" name="Table 4"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="914400" y="1500000"/><a:ext cx="6000000" cy="1500000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblGrid/>` +
    [['Bank', 'Rate', 'Tenure'], ['Alpha Bank', '3.10%', '25 years'], ['Beta Credit', '3.45%', '30 years']].map((r) => `<a:tr h="370000">${r.map(cellX).join('')}</a:tr>`).join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  const slide2 = slide(
    sp(2, 'Title 1', 'type="title"', null, paras(['Rates comparison'])) + table +
    sp(3, 'TextBox 2', '', [914400, 4000000], paras(['Rates are indicative.'])) +
    sp(4, 'Footer Placeholder 3', 'type="ftr" sz="quarter" idx="11"', null, paras(['Footer text must not appear'])) +
    sp(6, 'Slide Number Placeholder 5', 'type="sldNum" sz="quarter" idx="12"', null, '<a:p><a:fld id="{1}" type="slidenum"><a:t>1</a:t></a:fld></a:p>'));
  const slide1 = slide(
    sp(2, 'Title 1', 'type="title"', null, paras(['Quarterly review'])) +
    sp(3, 'Content Placeholder 2', 'idx="1"', null, paras([{ lvl: 0, t: 'Revenue grew 12%' }, { lvl: 1, t: 'Driven by new loans' }])) +
    sp(4, 'TextBox 3', '', [914400, 5000000], paras(['Bottom note'])) +
    sp(5, 'TextBox 4', '', [5000000, 1200000], paras(['Right side note'])));
  const slide3 = slide(
    sp(2, 'Title 1', 'type="ctrTitle"', null, paras(['\u0e2a\u0e23\u0e38\u0e1b\u0e2a\u0e34\u0e19\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e1a\u0e49\u0e32\u0e19'])) +
    `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="3" name="Group 2"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sp(4, 'TextBox 3', '', [914400, 2000000], paras(['Vietnamese: vay mua nh\u00e0 ti\u1ebfng Vi\u1ec7t']))}</p:grpSp>` +
    sp(5, 'TextBox 4', '', [914400, 3000000], '<a:p><a:r><a:t>First line</a:t></a:r><a:br/><a:r><a:t>second line</a:t></a:r><a:fld id="{2}" type="datetime1"><a:t>12/1/2026</a:t></a:fld></a:p>'));
  const notes = XML + `<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sp(2, 'Slide Image Placeholder 1', 'type="sldImg"', null, '<a:p><a:endParaRPr/></a:p>')}${sp(3, 'Notes Placeholder 2', 'type="body" idx="1"', null, paras(['Mention the 25 year tenure.']))}${sp(4, 'Slide Number Placeholder 3', 'type="sldNum" idx="5"', null, '<a:p><a:fld id="{3}" type="slidenum"><a:t>2</a:t></a:fld></a:p>')}</p:spTree></p:cSld></p:notes>`;
  const PR = CT + 'presentationml.';
  return zip.write([
    { name: '[Content_Types].xml', data: types([], [['/ppt/presentation.xml', PR + 'presentation.main+xml'], ['/ppt/slides/slide1.xml', PR + 'slide+xml'], ['/ppt/slides/slide2.xml', PR + 'slide+xml'], ['/ppt/slides/slide3.xml', PR + 'slide+xml'], ['/ppt/notesSlides/notesSlide1.xml', PR + 'notesSlide+xml'], ...coreTypes]) },
    { name: '_rels/.rels', data: rootRels('ppt/presentation.xml') },
    { name: 'ppt/presentation.xml', data: XML + `<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId2"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels([['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'slide', 'slides/slide2.xml'], ['rId4', 'slide', 'slides/slide3.xml']]) },
    { name: 'ppt/slides/slide1.xml', data: slide1 },
    { name: 'ppt/slides/slide2.xml', data: slide2 },
    { name: 'ppt/slides/slide3.xml', data: slide3 },
    { name: 'ppt/slides/_rels/slide1.xml.rels', data: rels([['rId1', 'notesSlide', '../notesSlides/notesSlide1.xml']]) },
    { name: 'ppt/notesSlides/notesSlide1.xml', data: notes },
    { name: 'docProps/core.xml', data: core('Quarterly review deck', 'Fixture Author') },
    { name: 'docProps/app.xml', data: app('<Slides>3</Slides><Application>build-office.mjs</Application>') }
  ]);
}

// ---- xlsx ----
const serial = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi) / 86400000 + 25569;

async function rates() {
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const strings = ['Bank', 'Rate', 'Updated', 'Active', 'Note', 'Alpha Bank', 'Beta Credit', 'Total', null, '\u0e18\u0e19\u0e32\u0e04\u0e32\u0e23\u0e2d\u0e31\u0e25\u0e1f\u0e32', 'two\nlines', 'Tom & Jerry', 'far column'];
  const sst = XML + `<sst ${NS} count="14" uniqueCount="13">` + strings.map((s) => (s === null ? '<si><r><t xml:space="preserve">Rich </t></r><r><rPr><b/></rPr><t>text</t></r><rPh sb="0" eb="1"><t>PHONETIC</t></rPh></si>' : `<si><t xml:space="preserve">${esc(s)}</t></si>`)).join('') + '</sst>';
  const styles = XML + `<styleSheet ${NS}><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/><numFmt numFmtId="165" formatCode="0.00%"/></numFmts><cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="10"/><xf numFmtId="165"/></cellXfs></styleSheet>`;
  const c = (r, v, attrs = '') => `<c r="${r}"${attrs}>${v}</c>`;
  const s = (r, i) => c(r, `<v>${i}</v>`, ' t="s"');
  const sheet1 = XML + `<worksheet ${NS}><sheetData>` +
    `<row r="1">${s('B1', 0)}${s('C1', 1)}${s('D1', 2)}${s('E1', 3)}${s('F1', 4)}</row>` +
    `<row r="2">${s('B2', 5)}${c('C2', '<v>0.031</v>', ' s="3"')}${c('D2', `<v>${serial(2026, 12, 1)}</v>`, ' s="1"')}${c('E2', '<v>1</v>', ' t="b"')}${c('F2', '<is><t>Fixed 25 years &amp; promo</t></is>', ' t="inlineStr"')}</row>` +
    `<row r="3">${s('B3', 6)}${c('C3', '<v>0.0345</v>', ' s="3"')}${c('D3', `<v>${serial(2026, 12, 1, 12, 0)}</v>`, ' s="2"')}${c('E3', '<v>0</v>', ' t="b"')}<c r="F3"/></row>` +
    `<row r="4">${s('B4', 7)}${c('C4', '<f>SUM(C2:C3)</f><v>0.0655</v>', ' s="4"')}${c('E4', '<v>#DIV/0!</v>', ' t="e"')}${c('F4', '<f>"x"&amp;"y"</f><v>xy</v>', ' t="str"')}</row>` +
    '<row r="5"/>' +
    `<row r="6">${c('B6', '<v>0.30000000000000004</v>')}${s('C6', 8)}${s('D6', 10)}${s('E6', 11)}${s('AA6', 12)}</row>` +
    '</sheetData></worksheet>';
  const sheet2 = XML + `<worksheet ${NS}><sheetData><row r="1">${s('A1', 11)}</row><row r="2">${c('A2', '<is><t>Hidden sheet content must not appear</t></is>', ' t="inlineStr"')}</row></sheetData></worksheet>`;
  const sheet3 = XML + `<worksheet ${NS}><sheetData><row r="1">${s('A1', 9)}${c('B1', '<v>3.1</v>')}</row><row r="2">${c('A2', '<is><t>\u0e20\u0e32\u0e29\u0e32\u0e44\u0e17\u0e22 \u0e01\u0e32\u0e23\u0e01\u0e39\u0e49\u0e0b\u0e37\u0e49\u0e2d\u0e1a\u0e49\u0e32\u0e19</t></is>', ' t="inlineStr"')}</row></sheetData></worksheet>`;
  const SP = CT + 'spreadsheetml.';
  return zip.write([
    { name: '[Content_Types].xml', data: types([], [['/xl/workbook.xml', SP + 'sheet.main+xml'], ['/xl/worksheets/sheet1.xml', SP + 'worksheet+xml'], ['/xl/worksheets/sheet2.xml', SP + 'worksheet+xml'], ['/xl/worksheets/sheet3.xml', SP + 'worksheet+xml'], ['/xl/styles.xml', SP + 'styles+xml'], ['/xl/sharedStrings.xml', SP + 'sharedStrings+xml'], ...coreTypes]) },
    { name: '_rels/.rels', data: rootRels('xl/workbook.xml') },
    { name: 'xl/workbook.xml', data: XML + `<workbook ${NS} xmlns:r="${REL}"><workbookPr date1904="0"/><sheets><sheet name="Rates" sheetId="1" r:id="rId1"/><sheet name="Hidden" sheetId="2" state="hidden" r:id="rId2"/><sheet name="\u0e44\u0e17\u0e22" sheetId="3" r:id="rId3"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'worksheet', 'worksheets/sheet3.xml'], ['rId4', 'styles', 'styles.xml'], ['rId5', 'sharedStrings', 'sharedStrings.xml']]) },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1 },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2 },
    { name: 'xl/worksheets/sheet3.xml', data: sheet3 },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/sharedStrings.xml', data: sst },
    { name: 'docProps/core.xml', data: core('Rates workbook', 'Fixture Author') },
    { name: 'docProps/app.xml', data: app('<Application>build-office.mjs</Application>') }
  ]);
}

export async function buildOffice(dir) {
  fs.writeFileSync(path.join(dir, 'word-style.docx'), await wordStyle());
  fs.writeFileSync(path.join(dir, 'deck.pptx'), await deck());
  fs.writeFileSync(path.join(dir, 'rates.xlsx'), await rates());
}
