import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const aiDir = path.join(here, '../src/assets/js/ai');
const md = require(path.join(aiDir, 'pgx-md.js'));
const zip = require(path.join(aiDir, 'pgx-zip.js'));
const report = require(path.join(aiDir, 'pgx-report.js'));

// Scratch files live next to the tests (not in the system temp folder) and are removed afterwards.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-md-report-'));
const cleanup = () => fs.rmSync(scratch, { recursive: true, force: true });
process.on('exit', cleanup);
test.after(cleanup);

const tool = (cmd, args) => !spawnSync(cmd, args, { encoding: 'utf8' }).error;
const hasUnzip = tool('unzip', ['-v']);
const hasXmllint = tool('xmllint', ['--version']);
const hasTextutil = process.platform === 'darwin' && tool('textutil', ['-help']);

// ---------------------------------------------------------------------------------------------------------
// Strict HTML checker: every "<" must start a well-formed tag from an allow-list, attributes are double
// quoted and escaped, tags nest properly, and every href is http(s), mailto or relative.

const TAG_RE = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z][a-z0-9-]*(?:="[^"<>]*")?)*)\s*>/y;
const ATTR_RE = /\s+([a-z][a-z0-9-]*)(?:="([^"]*)")?/g;
const VOID = new Set(['br', 'hr', 'meta']);
const decodeAttr = (v) => v.replace(/&(amp|lt|gt|quot|#39);/g, (m, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[n]);

function scan(html, extraEntities = []) {
  const tags = [];
  const stack = [];
  const badAmp = new RegExp('&(?!(?:amp|lt|gt|quot|#39' + extraEntities.map((e) => '|' + e).join('') + ');)');
  let i = 0;
  for (;;) {
    const lt = html.indexOf('<', i);
    const text = html.slice(i, lt === -1 ? html.length : lt);
    assert.ok(!text.includes('>'), 'raw ">" in text: ' + text.slice(0, 80));
    assert.ok(!badAmp.test(text), 'bare "&" in text: ' + text.slice(0, 80));
    if (lt === -1) break;
    TAG_RE.lastIndex = lt;
    const m = TAG_RE.exec(html);
    assert.ok(m && m.index === lt, 'malformed tag near: ' + JSON.stringify(html.slice(lt, lt + 80)));
    i = TAG_RE.lastIndex;
    const [, close, name, rest] = m;
    const attrs = {};
    if (close) assert.equal(rest.trim(), '', 'attributes on a closing tag');
    else {
      for (const a of rest.matchAll(ATTR_RE)) {
        assert.ok(!(a[1] in attrs), 'duplicate attribute ' + a[1]);
        assert.ok(!badAmp.test(a[2] || ''), 'bare "&" in attribute: ' + a[2]);
        attrs[a[1]] = a[2] === undefined ? '' : decodeAttr(a[2]);
      }
    }
    tags.push({ name, close: Boolean(close), attrs });
    if (close) assert.equal(stack.pop(), name, `unbalanced </${name}>`);
    else if (!VOID.has(name)) stack.push(name);
  }
  assert.deepEqual(stack, [], 'unclosed tags');
  return tags;
}

const FRAGMENT = {
  p: [], br: [], strong: [], em: [], del: [], code: ['class'], pre: ['class', 'data-lang', 'tabindex', 'role', 'aria-label'],
  a: ['class', 'data-n', 'href', 'title', 'rel', 'target'], h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], ul: [], ol: ['start'],
  li: ['class'], blockquote: [], hr: [], table: [], thead: [], tbody: [], tr: [], th: ['scope', 'align'], td: ['align'],
  div: ['class', 'tabindex', 'role', 'aria-label'], span: ['class', 'role', 'aria-label']
};

function assertHref(href) {
  assert.ok(href.length > 0, 'empty href');
  const probe = href.replace(/[\s\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '');
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(probe);
  if (m) assert.ok(['http', 'https', 'mailto'].includes(m[1].toLowerCase()), 'unsafe scheme in href: ' + href);
}

function checkTags(tags, allowed) {
  for (const t of tags) {
    assert.ok(Object.hasOwn(allowed, t.name), 'tag not allowed: <' + t.name + '>');
    if (t.close) continue;
    for (const [k, v] of Object.entries(t.attrs)) {
      assert.ok(allowed[t.name].includes(k), `attribute not allowed: <${t.name} ${k}>`);
      if (k === 'href') {
        assert.equal(t.name, 'a');
        assertHref(v);
      }
      if (k === 'target') assert.equal(v, '_blank');
    }
    if (t.name === 'a') assert.equal(t.attrs.rel, 'noopener noreferrer', 'links need rel="noopener noreferrer"');
  }
}
function checkFragment(html) {
  const tags = scan(html);
  checkTags(tags, FRAGMENT);
  return tags;
}

const visibleText = (html) => html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (m, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[n]);
const anchors = (html) => checkFragment(html).filter((t) => t.name === 'a' && !t.close);
const cite = (n) => (n >= 1 && n <= 4 ? { href: '#src-' + n, title: 'Source ' + n } : null);
const render = (s, o) => md.render(s, { throwOnError: true, ...o });

// ---------------------------------------------------------------------------------------------------------
// Strict XML parser for the DOCX parts: well-formed or it throws. Returns a small tree.

const XML_CHAR = /^[\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]*$/u;
const NAME = '[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?';
const XTAG = new RegExp(`<(/?)(${NAME})((?:\\s+${NAME}="[^"<&]*(?:&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);[^"<&]*)*")*)\\s*(/?)>`, 'y');
const XATTR = new RegExp(`\\s+(${NAME})="([^"]*)"`, 'g');
const BAD_XML_AMP = /&(?!(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)/;
const unescapeXml = (s) => s.replace(/&(?:(amp|lt|gt|quot|apos)|#([0-9]+)|#x([0-9a-fA-F]+));/g, (m, n, d, h) => (n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n] : String.fromCodePoint(d ? +d : parseInt(h, 16))));

function parseXml(xml, label) {
  assert.ok(XML_CHAR.test(xml), label + ': contains characters XML 1.0 does not allow');
  const decl = /^<\?xml version="1\.0" encoding="UTF-8"(?: standalone="yes")?\?>\s*/.exec(xml);
  assert.ok(decl, label + ': missing or odd XML declaration');
  const root = { name: '#document', attrs: {}, kids: [] };
  const stack = [{ node: root, ns: new Set(['xml']) }];
  let rootCount = 0;
  let i = decl[0].length;
  for (;;) {
    const lt = xml.indexOf('<', i);
    const text = xml.slice(i, lt === -1 ? xml.length : lt);
    const top = stack[stack.length - 1];
    if (text) {
      assert.ok(!text.includes('>') && !BAD_XML_AMP.test(text), label + ': bad text ' + JSON.stringify(text.slice(0, 60)));
      if (top.node === root) assert.match(text, /^\s*$/, label + ': text outside the root element');
      else top.node.kids.push(text);
    }
    if (lt === -1) break;
    XTAG.lastIndex = lt;
    const m = XTAG.exec(xml);
    assert.ok(m && m.index === lt, label + ': malformed tag near ' + JSON.stringify(xml.slice(lt, lt + 80)));
    i = XTAG.lastIndex;
    const [, close, name, attrText, selfClose] = m;
    if (close) {
      assert.ok(!selfClose && stack.length > 1 && top.node.name === name, `${label}: </${name}> does not close <${top.node.name}>`);
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const a of attrText.matchAll(XATTR)) {
      assert.ok(!(a[1] in attrs), `${label}: duplicate attribute ${a[1]} on <${name}>`);
      attrs[a[1]] = unescapeXml(a[2]);
    }
    const ns = new Set(top.ns);
    for (const k of Object.keys(attrs)) if (k.startsWith('xmlns:')) ns.add(k.slice(6));
    for (const n of [name, ...Object.keys(attrs).filter((k) => !k.startsWith('xmlns'))]) {
      if (n.includes(':')) assert.ok(ns.has(n.split(':')[0]), `${label}: undeclared prefix in ${n}`);
    }
    const node = { name, attrs, kids: [] };
    if (top.node === root) assert.equal(++rootCount, 1, label + ': more than one root element');
    top.node.kids.push(node);
    if (!selfClose) stack.push({ node, ns });
  }
  assert.equal(stack.length, 1, label + ': unclosed element <' + stack[stack.length - 1].node.name + '>');
  assert.equal(rootCount, 1, label + ': no root element');
  return root.kids[0];
}
const els = (node) => node.kids.filter((k) => typeof k !== 'string');
function* walk(node) {
  yield node;
  for (const k of els(node)) yield* walk(k);
}
const all = (node, name) => [...walk(node)].filter((n) => n.name === name);
const textOf = (node) => node.kids.map((k) => (typeof k === 'string' ? unescapeXml(k) : textOf(k))).join('');

// Child order the WordprocessingML schema requires (Word rejects files that break it).
const ORDER = {
  'w:pPr': 'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange',
  'w:rPr': 'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath',
  'w:tblPr': 'tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook',
  'w:tcPr': 'cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText vAlign hideMark',
  'w:sectPr': 'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid',
  'w:style': 'name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed qFormat locked personal personalCompose personalReply rsid pPr rPr tblPr trPr tcPr tblStylePr',
  'w:lvl': 'start numFmt lvlRestart pStyle isLgl suff lvlText lvlPicBulletId legacy lvlJc pPr rPr',
  'w:abstractNum': 'nsid multiLevelType tmpl name styleLink numStyleLink lvl',
  'w:pBdr': 'top left bottom right between bar',
  'w:tblBorders': 'top left bottom right insideH insideV',
  'w:tblCellMar': 'top left bottom right',
  'w:docDefaults': 'rPrDefault pPrDefault',
  'w:settings': 'zoom defaultTabStop characterSpacingControl compat',
  'w:tbl': 'tblPr tblGrid tr',
  'w:tr': 'trPr tc',
  'w:numbering': 'abstractNum num'
};
function assertSchemaOrder(root, label) {
  for (const n of walk(root)) {
    const order = ORDER[n.name];
    if (!order) continue;
    const list = order.split(' ').map((x) => 'w:' + x);
    let last = -1;
    for (const k of els(n)) {
      const at = list.indexOf(k.name);
      assert.ok(at >= 0, `${label}: <${k.name}> is not allowed inside <${n.name}>`);
      assert.ok(at >= last, `${label}: <${k.name}> is out of order inside <${n.name}>`);
      last = at;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Fixtures

const MIXED = [
  '# Mortgage basics', '',
  'Intro with **bold**, *italic*, ~~strike~~, `code [1]`, a [link](https://example.com/a?x=1&y=2 "Title"), autolink https://example.org/a_b_c, <https://x.example> and cites [1][2] [3,4].',
  'Hard break with two spaces  ', 'next line and backslash\\', 'last line. Escapes: \\*not em\\* \\_x\\_ \\[1\\] &amp; &lt;b&gt; &#35;',
  '', 'Setext One', '==========', '', 'Setext Two', '----------', '',
  '## Steps', '',
  '1. First step', '   - nested **bold** bullet', '     1. deep ordered', '   - [x] done task', '   - [ ] open task', '2. Second step', '',
  '- loose one', '', '- loose two', '',
  '| Bank | Rate | Fee |', '|:-----|:----:|----:|', '| A | 3.5% | 1% |', '| B \\| C | `x` | **y** |', '',
  '```js', 'const a = "<b>"; // [1]', '```', '', '~~~', 'tilde fence with ``` inside', '~~~', '',
  '> quoted *text*', '> - quoted bullet', '', '---', '',
  'Literal <mark>example</mark> & fees.', '',
  'Thai: ภาษาไทย **ตัวหนา** การกู้ซื้อบ้าน. Vietnamese: vay mua nhà *tiếng Việt*.', '',
  '    indented code', '', 'The end.'
].join('\n');

function bigDoc(minBytes) {
  let s = '';
  while (s.length < minBytes) s += MIXED + '\n\n';
  return s;
}

// ---------------------------------------------------------------------------------------------------------
test('raw markup is escaped by the markdown renderer, not inserted as an element', () => {
  const html = render('Example <mark>fixed rate</mark> & fees');
  checkFragment(html);
  assert.ok(html.includes('&lt;mark&gt;fixed rate&lt;/mark&gt;'));
  assert.ok(!html.includes('<mark>'));
});

test('safe web links, fragments and mail are distinguished from unsupported schemes', () => {
  for (const url of ['https://example.test/rates', 'mailto:member@example.test', '#rates', '/rates']) assert.ok(md.safeUrl(url));
  for (const url of ['ftp://example.test/rates', 'urn:fixture:rates', '', null]) assert.equal(md.safeUrl(url), '');
  assert.match(render('[rates](https://example.test/rates)'), /rel="noopener noreferrer"/);
  assert.doesNotMatch(render('[rates](#rates)'), /target=/);
});

test('images are never loaded: ![alt](url) becomes a link with the alt text', () => {
  let html;
  html = render('![A chart of rates](https://cdn.example/chart.png "Chart")');
  assert.equal(html, '<p><a class="pg-img-link" href="https://cdn.example/chart.png" title="Chart" rel="noopener noreferrer" target="_blank">A chart of rates</a></p>');
  for (const s of ['![rates](https://example.test/chart)', '![sample](urn:fixture:unsupported)']) {
    const tags = checkFragment(render(s));
    assert.ok(!tags.some((t) => t.name === 'img' || 'src' in t.attrs || 'srcset' in t.attrs), s);
  }
  html = render('[![logo](https://cdn.example/l.png)](https://example.com)');
  assert.equal(html, '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank">logo</a></p>');
});

test('link title text containing an ampersand stays in one attribute', () => {
  const [a] = anchors(render('[guide](https://example.test/guide "Rates & fees")'));
  assert.equal(a.attrs.title, 'Rates & fees');
});

test('citation markers inside code and link text are not linked', () => {
  const calls = [];
  const spy = (n) => { calls.push(n); return cite(n); };
  for (const s of ['`[1]`', 'text `see [1] and [2,3]` text', '```\n[1]\n```', '~~~\n[1][2]\n~~~', '    [1]', '\\[1\\]']) {
    const html = render(s, { cite: spy });
    assert.doesNotMatch(html, /pg-cite/, s);
    assert.deepEqual(anchors(html), [], s);
  }
  assert.deepEqual(calls, [], 'cite() is not asked about markers in code');
  assert.equal(render('`[1]` and [1]', { cite }).match(/pg-cite/g).length, 1);
  const html = render('[see [1]](https://a.example) then [2]', { cite });
  assert.equal(anchors(html).length, 2);
  assert.match(visibleText(html), /see \[1\] then 2/);
  assert.doesNotMatch(render('![see [1]](https://x.example/i.png)', { cite }), /pg-cite/);
});

// ---------------------------------------------------------------------------------------------------------
// (b) Streaming robustness

test('every prefix of a long mixed document renders safely, and nothing after an unfinished construct is lost', () => {
  const freshFile = path.join(aiDir, 'pgx-md.js');
  const before = render(MIXED, { cite });
  const sentinel = '\n\nZZZSENTINEL';
  for (let k = 0; k <= MIXED.length; k++) {
    const prefix = MIXED.slice(0, k);
    checkFragment(render(prefix, { cite })); // render() throws on any internal error because of throwOnError
    const withTail = render(prefix + sentinel, { cite });
    assert.ok(visibleText(withTail).includes('ZZZSENTINEL'), `text after an unfinished construct was lost at ${k}: ${JSON.stringify(prefix.slice(-40))}`);
  }
  // no state is carried between calls: the complete text renders exactly as it does in a brand-new module
  delete require.cache[require.resolve(freshFile)];
  const fresh = require(freshFile);
  const oneShot = fresh.render(MIXED, { cite, throwOnError: true });
  assert.equal(render(MIXED, { cite }), oneShot);
  assert.equal(before, oneShot);
});

test('streaming a document chunk by chunk ends with the same HTML as a one-shot render', () => {
  const text = MIXED + '\n\n' + MIXED;
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return 1 + (seed % n); };
  let acc = '';
  let last = '';
  for (let k = 0; k < text.length; ) {
    k = Math.min(text.length, k + rnd(40));
    acc = text.slice(0, k);
    last = render(acc, { cite });
  }
  assert.equal(acc, text);
  assert.equal(last, render(text, { cite }));
  // and with every code unit cut in the middle of a surrogate pair or combining sequence
  const tricky = 'Emoji **😀** *tiếng Việt* ภาษาไทย ~~x~~ [1]';
  for (let k = 0; k <= tricky.length; k++) checkFragment(render(tricky.slice(0, k), { cite }));
});

test('unclosed constructs keep their text and do not swallow what follows', () => {
  assert.equal(render('**bold\n\nnext'), '<p>**bold</p>\n<p>next</p>');
  assert.equal(render('a *b'), '<p>a *b</p>');
  assert.equal(render('~~gone'), '<p>~~gone</p>');
  assert.equal(render('[open **bold** after'), '<p>[open <strong>bold</strong> after</p>');
  assert.equal(render('`never closed **x**'), '<p>`never closed <strong>x</strong></p>');
  assert.equal(render('![al'), '<p>![al</p>');
  assert.equal(render('[1'), '<p>[1</p>');
  assert.equal(render('see [1,2', { cite }), '<p>see [1,2</p>');
  assert.equal(render('x &am'), '<p>x &amp;am</p>');
  assert.equal(render('x <b'), '<p>x &lt;b</p>');
  const open = render('Intro\n\n```js\nlet a = 1;\n\nmore **text** [1]', { cite });
  assert.match(open, /<code class="lang-js">let a = 1;\n\nmore \*\*text\*\* \[1\]\n<\/code>/);
  assert.deepEqual(md.parse('```js\nx').map((b) => [b.t, b.open]), [['code', true]]);
  assert.deepEqual(md.parse('```js\nx\n```').map((b) => [b.t, b.open]), [['code', false]]);
  assert.equal(render('| a | b |'), '<p>| a | b |</p>');
  assert.match(render('| a | b |\n|---|---|'), /<th scope="col">a<\/th><th scope="col">b<\/th>/);
  assert.match(render('| a | b |\n|---|---|\n| 1'), /<td>1<\/td><td><\/td>/);
  assert.equal(render('Para\n-'), '<p>Para\n-</p>');
  assert.equal(render('>'), '');
  assert.equal(render('#'), '');
  assert.equal(render(''), '');
  assert.equal(render(null), '');
  assert.equal(render('   \n\n  \t\n'), '');
});

// ---------------------------------------------------------------------------------------------------------
// (c) Markdown features

test('tables: header, alignment, escaped pipes, uneven rows, inline markup, and where they end', () => {
  const html = render('| Name | Rate | Fee |\n|:-----|:----:|----:|\n| A | 3.5% | 1% |\n| B \\| C | `x` | **y** |\n| short |\n\nafter');
  checkFragment(html);
  assert.match(html, /<th scope="col" align="left">Name<\/th><th scope="col" align="center">Rate<\/th><th scope="col" align="right">Fee<\/th>/);
  assert.match(html, /<td align="left">B \| C<\/td><td align="center"><code>x<\/code><\/td><td align="right"><strong>y<\/strong><\/td>/);
  assert.match(html, /<td align="left">short<\/td><td align="center"><\/td><td align="right"><\/td>/);
  assert.match(html, /<\/table><\/div>\n<p>after<\/p>$/);
  assert.equal(render('Intro\n| a | b |\n|---|---|\n| 1 | 2 |\nnot a row'),
    '<p>Intro</p>\n<div class="table-wrap pg-table" tabindex="0" role="region" aria-label="Table 1"><table>\n<thead>\n<tr><th scope="col">a</th><th scope="col">b</th></tr>\n</thead>\n<tbody>\n<tr><td>1</td><td>2</td></tr>\n</tbody>\n</table></div>\n<p>not a row</p>');
  assert.match(render('a | b\n--|--\n1 | 2'), /<th scope="col">a<\/th><th scope="col">b<\/th>[\s\S]*<td>1<\/td><td>2<\/td>/);
  assert.match(render('| a | b |\n| - | - |\n| 1 | 2 | 3 |'), /<tr><td>1<\/td><td>2<\/td><\/tr>/);
  assert.equal((render('| a |\n|---|\n| 1 |\n\n| b |\n|---|\n| 2 |').match(/aria-label="Table \d"/g) || []).join(), 'aria-label="Table 1",aria-label="Table 2"');
  assert.doesNotMatch(render('| a | b |\n|---|\n| 1 | 2 |'), /<table>/, 'a delimiter row with a different number of cells is not a table');
});

test('lists: nesting, numbering, tight and loose, task lists', () => {
  assert.equal(render('- a\n  - b\n    - c\n- d'), '<ul>\n<li>a\n<ul>\n<li>b\n<ul>\n<li>c</li>\n</ul>\n</li>\n</ul>\n</li>\n<li>d</li>\n</ul>');
  assert.equal(render('1. one\n   - sub\n     1. deep\n2. two'), '<ol>\n<li>one\n<ul>\n<li>sub\n<ol>\n<li>deep</li>\n</ol>\n</li>\n</ul>\n</li>\n<li>two</li>\n</ol>');
  assert.equal(render('1. Step\n  - two-space child\n2. Step'), render('1. Step\n   - two-space child\n2. Step'), 'a 2-space sub list under 1. is nested too');
  assert.equal(render('3. a\n4. b'), '<ol start="3">\n<li>a</li>\n<li>b</li>\n</ol>');
  assert.equal(render('- a\n\n- b'), '<ul>\n<li><p>a</p>\n</li>\n<li><p>b</p>\n</li>\n</ul>');
  assert.equal(render('- [x] done\n- [ ] todo'),
    '<ul>\n<li class="pg-task"><span class="task-box is-done" role="img" aria-label="Done"></span> done</li>\n<li class="pg-task"><span class="task-box" role="img" aria-label="To do"></span> todo</li>\n</ul>');
  assert.equal(render('- [x]no\n- [link](https://a.example)').includes('pg-task'), false);
  assert.equal(render('Text:\n- a\n- b\n\nText2:\n2. b'), '<p>Text:</p>\n<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<p>Text2:\n2. b</p>');
  assert.equal(render('- a\n- b\n* c').split('<ul>').length, 3, 'a different bullet character starts a new list');
  const para = render('- item\n\n  second paragraph\n- next');
  assert.match(para, /<li><p>item<\/p>\n<p>second paragraph<\/p>\n<\/li>/);
  assert.match(render('1. Install:\n\n    ```bash\n    npm i\n    ```\n\n2. Run'), /<li><p>Install:<\/p>\n<pre class="pg-code code" data-lang="bash"[^>]*><code class="lang-bash">npm i\n<\/code><\/pre>\n<\/li>/);
  assert.equal(render('- item one\ncontinues here\n- two'), '<ul>\n<li>item one\ncontinues here</li>\n<li>two</li>\n</ul>');
});

test('fenced code with ``` and ~~~: language, plain text, longer fences, unclosed fences', () => {
  assert.equal(render('```js\nlet x = 1 < 2;\n```'),
    '<pre class="pg-code code" data-lang="js" tabindex="0" role="region" aria-label="Code sample, js"><code class="lang-js">let x = 1 &lt; 2;\n</code></pre>');
  assert.equal(render('~~~\ntilde ``` inside\n~~~'), '<pre class="pg-code code" tabindex="0" role="region" aria-label="Code sample"><code>tilde ``` inside\n</code></pre>');
  assert.equal(render('````\n```\nnot closed by three\n````'), '<pre class="pg-code code" tabindex="0" role="region" aria-label="Code sample"><code>```\nnot closed by three\n</code></pre>');
  assert.match(render('```js {1,3} title\ncode\n```'), /data-lang="js"/);
  assert.match(render('```c++\nint x;\n```'), /<code class="lang-c\+\+">/);
  assert.equal(render('```\n<b>&amp; **x** [1]</b>\n```', { cite }).includes('&lt;b&gt;&amp;amp; **x** [1]&lt;/b&gt;'), true, 'code is plain text');
  assert.equal(md.parse('```\n```')[0].text, '');
  assert.ok(render('```go\nfunc main() {\n\tfmt.Println()\n}\n```').includes('\n\tfmt.Println()\n'), 'tabs inside a fence at column 0 are kept');
  assert.equal(md.parse('~~~\n\ta\n\t\tb\n~~~')[0].text, '\ta\n\t\tb');
  assert.equal(md.parse('Para\n\n    indented\n      more\n\nAfter')[1].text, 'indented\n  more');
  const lists = render('- item\n  ```\n  code\n  ```\n- next');
  assert.match(lists, /<li>item\n<pre[^>]*><code>code\n<\/code><\/pre>\n<\/li>\n<li>next<\/li>/);
});

test('hard breaks, soft breaks and backslash or entity escapes', () => {
  assert.equal(render('a  \nb\\\nc\nd'), '<p>a<br>\nb<br>\nc\nd</p>');
  assert.equal(render('\\*not em\\* \\_x\\_ \\[1\\] \\\\ \\# \\<b\\> &amp; &lt;b&gt; &#35; &copy; &bogus;'), '<p>*not em* _x_ [1] \\ # &lt;b&gt; &amp; &lt;b&gt; # \u00a9 &amp;bogus;</p>');
  assert.equal(render('a\\b \\a'), '<p>a\\b \\a</p>', 'a backslash before a letter stays');
  assert.equal(render('x &#0; &#x110000; &#xD800; y'), '<p>x \ufffd \ufffd \ufffd y</p>');
  assert.equal(render('`<mark>`'), '<p><code>&lt;mark&gt;</code></p>');
});

test('autolinks: <url>, bare URLs with trailing punctuation, www., email, and disallowed schemes', () => {
  const html = render('See https://example.com/a_b, (https://example.com/x), https://en.wikipedia.org/wiki/Foo_(bar). www.example.org/path? <a@b.co> <ftp://x.example/f> https://x.example/a*b* <https://y.example/q?a=1&b=2>');
  const links = anchors(html).map((a) => a.attrs.href);
  assert.deepEqual(links, ['https://example.com/a_b', 'https://example.com/x', 'https://en.wikipedia.org/wiki/Foo_(bar)', 'https://www.example.org/path', 'mailto:a@b.co', 'https://x.example/a*b', 'https://y.example/q?a=1&b=2']);
  assert.ok(html.includes('&lt;ftp://x.example/f&gt;'));
  assert.ok(html.includes(', (<a href="https://example.com/x"'));
  assert.equal(render('word_https://not.example and xhttps://not.example').includes('<a'), false);
  assert.equal(anchors(render('<https://x.example> **https://y.example**')).length, 2);
  assert.equal(anchors(render('`https://x.example`\n\n```\nhttps://y.example\n```')).length, 0);
  assert.equal(anchors(render('[https://x.example](https://y.example)')).length, 1, 'no link inside link text');
  assert.equal(anchors(render('http://' + 'a'.repeat(5000))).length, 0, 'over-long URLs are left as text');
});

test('headings: ATX, closing hashes, setext, and what is not a heading', () => {
  assert.equal(render('# H1 #\n## H2 ##   \n###### H6\n####### not heading\n#nospace'), '<h1>H1</h1>\n<h2>H2</h2>\n<h6>H6</h6>\n<p>####### not heading\n#nospace</p>');
  assert.equal(render('Title\n=====\n\nSub\n---\n\nPara\n-\n\n---'), '<h1>Title</h1>\n<h2>Sub</h2>\n<p>Para\n-</p>\n<hr>');
  assert.equal(render('Two line\ntitle\n====='), '<h1>Two line\ntitle</h1>');
  assert.equal(render('Para\n***\nafter'), '<p>Para</p>\n<hr>\n<p>after</p>');
  assert.equal(render('***\n\n___\n\n- - -\n\n* * *'), '<hr>\n<hr>\n<hr>\n<hr>');
  assert.equal(render('# <b>x</b> `c` [1]', { cite }).startsWith('<h1>&lt;b&gt;x&lt;/b&gt; <code>c</code> <a class="pg-cite"'), true);
  assert.equal(render('# T', { headingOffset: 1 }), '<h2>T</h2>');
  assert.equal(render('###### T', { headingOffset: 3 }), '<h6>T</h6>');
});

test('blockquotes, emphasis rules and non-Latin text', () => {
  assert.equal(render('> quote *em*\n> more\n\nafter'), '<blockquote>\n<p>quote <em>em</em>\nmore</p>\n</blockquote>\n<p>after</p>');
  assert.equal(render('> a\n> > b\n> > - c\n>\n> d'), '<blockquote>\n<p>a</p>\n<blockquote>\n<p>b</p>\n<ul>\n<li>c</li>\n</ul>\n</blockquote>\n<p>d</p>\n</blockquote>');
  assert.equal(render('**bold**text a*b*c snake_case_word 2 * 3 * 4 ***both*** _under_ __strong__ *foo**bar**baz* ~~del~~ ~single~'),
    '<p><strong>bold</strong>text a<em>b</em>c snake_case_word 2 * 3 * 4 <em><strong>both</strong></em> <em>under</em> <strong>strong</strong> <em>foo<strong>bar</strong>baz</em> <del>del</del> ~single~</p>');
  assert.equal(render('**bold *nested* bold** and ***a** b*'), '<p><strong>bold <em>nested</em> bold</strong> and <em><strong>a</strong> b</em></p>');
  assert.equal(render('ภาษาไทย **ตัวหนา**ต่อ และ *เอียง* tiếng Việt: **đậm** **😀 ok**'),
    '<p>ภาษาไทย <strong>ตัวหนา</strong>ต่อ และ <em>เอียง</em> tiếng Việt: <strong>đậm</strong> <strong>😀 ok</strong></p>');
  assert.equal(render('a\n\n\n\nb'), '<p>a</p>\n<p>b</p>');
  assert.equal(render('line one\r\nline two\rline three'), '<p>line one\nline two\nline three</p>');
  assert.equal(render('\ttabbed code\n\t\tmore'), render('    tabbed code\n        more'));
});

// ---------------------------------------------------------------------------------------------------------
// (d) Citations

test('citation markers [1], [1][2] and [1,2] map through cite(n)', () => {
  const calls = [];
  const spy = (n) => { calls.push(n); return cite(n); };
  const html = render('One [1]. Two [1][2]. Three [1,2]. Four [3, 4].', { cite: spy });
  const cites = anchors(html).filter((a) => a.attrs.class === 'pg-cite');
  assert.deepEqual(cites.map((a) => a.attrs['data-n']), ['1', '1', '2', '1', '2', '3', '4']);
  assert.deepEqual(cites.map((a) => a.attrs.href), ['#src-1', '#src-1', '#src-2', '#src-1', '#src-2', '#src-3', '#src-4']);
  assert.equal(cites[0].attrs.title, 'Source 1');
  assert.ok(calls.length === 7 && calls.every((n) => Number.isInteger(n)));
  assert.ok(html.includes('One <a class="pg-cite" data-n="1" href="#src-1" title="Source 1" rel="noopener noreferrer">1</a>.'));
  assert.ok(html.includes('Two <a class="pg-cite" data-n="1" href="#src-1" title="Source 1" rel="noopener noreferrer">1</a><a class="pg-cite" data-n="2"'));
  assert.equal(render('x [1]', { cite }).includes('target='), false, 'in-page citations stay in the tab');
});

test('markers without a source stay as text', () => {
  assert.equal(render('a [9] b [1,9] c', { cite }), '<p>a [9] b <a class="pg-cite" data-n="1" href="#src-1" title="Source 1" rel="noopener noreferrer">1</a>[9] c</p>');
  assert.equal(render('a [1] [1,2] [1][2]'), '<p>a [1] [1,2] [1][2]</p>', 'no cite callback: nothing is linked');
  assert.equal(render('a [1] b', { cite: () => null }), '<p>a [1] b</p>');
  for (const s of ['[0]', '[1234]', '[a]', '[1;2]', '[ 1 ]', '[1,]', '[,1]', '[]', '[1.5]', '[-1]']) assert.equal(render(s, { cite }), '<p>' + s + '</p>', s);
  const link = render('[1](https://example.com)', { cite });
  assert.deepEqual(anchors(link).map((a) => a.attrs.class), [undefined], 'a real link with text "1" is a link, not a citation');
  assert.match(render('**[1]** and *[2]*', { cite }), /<strong><a class="pg-cite" data-n="1"[^>]*>1<\/a><\/strong> and <em><a class="pg-cite" data-n="2"/);
  assert.match(render('| a |\n|---|\n| [1] |\n\n- item [2]\n\n> quote [3]\n\n# Head [4]', { cite }).replace(/<a[^>]*>(\d)<\/a>/g, '<$1>'), /<td><1><\/td>[\s\S]*<li>item <2><\/li>[\s\S]*<p>quote <3><\/p>[\s\S]*<h1>Head <4><\/h1>/);
});

// ---------------------------------------------------------------------------------------------------------
// API: parse, toText, escapeHtml

test('parse returns the documented AST', () => {
  const ast = md.parse('# T\n\n- [x] a\n- b\n\n  c\n\n| h |\n|:-:|\n| v |\n\n```js\nx\n```\n\n> q\n\n---', { cite });
  assert.deepEqual(ast.map((b) => b.t), ['heading', 'list', 'table', 'code', 'quote', 'hr']);
  assert.equal(ast[0].level, 1);
  assert.deepEqual(ast[1].items.map((i) => i.checked), [true, null]);
  assert.equal(ast[1].tight, false);
  assert.equal(ast[1].ordered, false);
  assert.deepEqual(ast[2].align, ['center']);
  assert.deepEqual(ast[2].head, [[{ t: 'text', v: 'h' }]]);
  assert.deepEqual(ast[2].rows, [[[{ t: 'text', v: 'v' }]]]);
  assert.deepEqual([ast[3].lang, ast[3].text, ast[3].open], ['js', 'x', false]);
  assert.equal(ast[4].c[0].t, 'paragraph');
  const inline = md.parse('a **b** `c` [d](https://e.example "t") [1] ![i](https://f.example/i.png)\nnext  \nhard', { cite })[0].c;
  assert.deepEqual(inline.map((n) => n.t), ['text', 'strong', 'text', 'code', 'text', 'link', 'text', 'cite', 'text', 'link', 'soft', 'text', 'br', 'text']);
  assert.deepEqual(inline[5], { t: 'link', href: 'https://e.example', title: 't', c: [{ t: 'text', v: 'd' }], image: false, auto: false });
  assert.deepEqual(inline[7], { t: 'cite', n: 1, href: '#src-1', title: 'Source 1' });
  assert.equal(inline[9].image, true);
  assert.equal(md.parse('1. a\n2. b')[0].ordered, true);
  assert.equal(md.parse('3. a')[0].start, 3);
  assert.deepEqual(md.parse(''), []);
  assert.deepEqual(md.parse(undefined), []);
});

test('toText gives readable plain text', () => {
  const text = md.toText('# Title\n\nSome **bold** and [a link](https://example.com) with `code` and a cite [1].\n\n## Sub\n\n- one\n  - nested\n- [x] done\n\n1. first\n2. second\n\n| A | B |\n|---|---|\n| 1 | 22 |\n\n```js\nlet x = 1;\n```\n\n> quoted\n\n---\n\nAutolink https://x.example/a');
  assert.equal(text, [
    'Title', '=====', '', 'Some bold and a link (https://example.com) with code and a cite [1].', '', 'Sub', '---', '', '- one', '  - nested', '- [x] done', '',
    '1. first', '2. second', '', 'A   | B', '----|----', '1   | 22', '', '    let x = 1;', '', '> quoted', '', '----------------------------------------', '', 'Autolink https://x.example/a'
  ].join('\n'));
  assert.equal(md.toText(''), '');
  assert.equal(md.toText('**rates**'), 'rates');
});

test('escapeHtml escapes the five special characters and tolerates non-strings', () => {
  assert.equal(md.escapeHtml('<a href="x">\'&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(md.escapeHtml(null), '');
  assert.equal(md.escapeHtml(42), '42');
  assert.equal(md.escapeHtml('plain'), 'plain');
});

// ---------------------------------------------------------------------------------------------------------
// Performance

test('100 KB of mixed markdown renders well inside the budget', (t) => {
  const doc = bigDoc(100 * 1024);
  assert.ok(doc.length >= 100 * 1024);
  const file = path.join(aiDir, 'pgx-md.js');
  delete require.cache[require.resolve(file)];
  const cold = require(file);
  let t0 = performance.now();
  const html = cold.render(doc, { cite, throwOnError: true });
  const first = performance.now() - t0;
  t0 = performance.now();
  cold.render(doc, { cite });
  const second = performance.now() - t0;
  t.diagnostic(`${(doc.length / 1024).toFixed(0)} KB -> ${(html.length / 1024).toFixed(0)} KB html: first render ${first.toFixed(1)} ms, second ${second.toFixed(1)} ms`);
  assert.ok(first < 250, `first render took ${first.toFixed(0)} ms`);
  assert.ok(second < 250, `second render took ${second.toFixed(0)} ms`);
  assert.ok(html.length > doc.length);
  const parsed = cold.parse(doc);
  assert.ok(parsed.length > 100);
});

// ---------------------------------------------------------------------------------------------------------
// Reports: fixtures and helpers

const THAI = 'ภาษาไทย การกู้ซื้อบ้าน';
const VIET = 'vay mua nhà tiếng Việt';
const REPORT_MD = [
  '# Home loan basics', '',
  `Intro with **bold**, *italic*, ~~gone~~, \`inline code\`, [a link](https://example.com/a?x=1&y=2 "T") and cites [1][2]. Thai: ${THAI}. Vietnamese: ${VIET}.`, '',
  '## Lists', '', '- bullet one', '  - nested bullet', '    1. deep ordered', '- [x] done task', '- [ ] open task', '', '3. third item', '4. fourth item', '',
  '### Table', '', '| Bank | Rate | Fee |', '|:-----|:----:|----:|', '| A | 3.5% | 1% |', '| B | 3.6% | 0.5% |', '',
  '## Code', '', '```js', 'const a = "<b>";', '\tif (a) { return 1 & 2; }', '```', '', '> quoted *text*', '> - quoted bullet', '', '---', '', 'End of body.'
].join('\n');

const sample = (extra) => ({
  title: `Home loan & tiếng Việt: ${THAI}`, subtitle: 'What to know before you apply', createdAt: '2026-12-02T00:34:16+05:30', author: 'Bito', markdown: REPORT_MD,
  sources: [{ n: 1, title: 'Bank rates <2026>', url: 'https://bank.example/rates?a=1&b=2', kind: 'web', note: 'Updated daily' }, { n: 2, title: 'Oracle: loans page' }],
  meta: { model: 'gpt-x', provider: 'OpenAI', mode: 'Oracle + AI', asOf: '2026-11-30' }, includeConversation: true,
  messages: [{ role: 'user', content: 'How do loans work?\nSecond line', at: '2026-12-02T00:30:00+05:30' }, { role: 'assistant', content: '## Short answer\nIt **works** [1].\n\n- a\n- b', at: '2026-12-02T00:31:00+05:30' }],
  ...extra
});
const utf8 = (res) => Buffer.from(res.bytes).toString('utf8');
const norm = (s) => s.replace(/\s+/g, ' ').trim();

const DOC_TAGS = {
  ...FRAGMENT, html: ['lang'], head: [], meta: ['charset', 'name', 'content', 'http-equiv'], title: [], style: [], body: [], header: ['class'], main: ['id'],
  article: [], section: ['aria-labelledby'], footer: [], dl: ['class'], dt: [], dd: [], p: ['class', 'role'], ol: ['class', 'role', 'start'], li: ['id', 'value', 'class'],
  h1: ['id'], h2: ['id'], h3: ['id'], h4: ['id'], h5: ['id'], h6: ['id'], div: ['class', 'tabindex', 'role', 'aria-label']
};
function checkDocument(html) {
  assert.match(html, /^<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">/);
  const rest = html.replace(/^<!doctype html>\n/, '').replace(/<style>[\s\S]*?<\/style>/, '<style></style>');
  const tags = scan(rest, ['middot']);
  checkTags(tags, DOC_TAGS);
  return tags;
}

// ---------------------------------------------------------------------------------------------------------
// (e) DOCX

test('docx: a valid package with well-formed parts, resolving relationships and complete content types', async () => {
  const res = await report.build('docx', sample());
  assert.equal(res.mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(res.filename, 'home-loan-tieng-viet-2026-12-02.docx');
  const file = path.join(scratch, res.filename);
  fs.writeFileSync(file, res.bytes);
  if (hasUnzip) {
    const r = spawnSync('unzip', ['-t', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /No errors detected/);
  }
  const files = await zip.read(res.bytes);
  const names = [...files.keys()];
  assert.deepEqual(names, ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml', 'word/numbering.xml', 'word/settings.xml', 'word/footer1.xml', 'docProps/core.xml', 'docProps/app.xml']);

  const dom = {};
  for (const [name, bytes] of files) {
    dom[name] = parseXml(new TextDecoder('utf-8', { fatal: true }).decode(bytes), name);
    assertSchemaOrder(dom[name], name);
  }
  if (hasXmllint && hasUnzip) {
    const dir = path.join(scratch, 'unzipped');
    assert.equal(spawnSync('unzip', ['-o', '-q', file, '-d', dir]).status, 0);
    for (const name of names) {
      const r = spawnSync('xmllint', ['--noout', path.join(dir, name)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `xmllint rejected ${name}: ${r.stderr}`);
    }
  }

  // [Content_Types].xml covers every part, and only parts that exist
  const overrides = new Map(all(dom['[Content_Types].xml'], 'Override').map((o) => [o.attrs.PartName, o.attrs.ContentType]));
  const defaults = new Map(all(dom['[Content_Types].xml'], 'Default').map((d) => [d.attrs.Extension, d.attrs.ContentType]));
  for (const name of names) {
    if (name === '[Content_Types].xml') continue;
    assert.ok(overrides.has('/' + name) || defaults.has(name.split('.').pop()), 'no content type for ' + name);
    if (!name.endsWith('.rels')) assert.ok(overrides.has('/' + name), name + ' needs an explicit Override');
  }
  for (const part of overrides.keys()) assert.ok(files.has(part.slice(1)), 'Override for a missing part ' + part);
  const W = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  assert.equal(overrides.get('/word/document.xml'), W + 'document.main+xml');
  assert.equal(overrides.get('/word/styles.xml'), W + 'styles+xml');
  assert.equal(overrides.get('/word/numbering.xml'), W + 'numbering+xml');
  assert.equal(overrides.get('/word/footer1.xml'), W + 'footer+xml');
  assert.equal(overrides.get('/word/settings.xml'), W + 'settings+xml');
  assert.equal(defaults.get('rels'), 'application/vnd.openxmlformats-package.relationships+xml');

  // relationships: unique ids, internal targets exist, external targets are http(s) or mailto
  const rels = {};
  for (const [relsName, base] of [['_rels/.rels', ''], ['word/_rels/document.xml.rels', 'word/']]) {
    rels[relsName] = new Map();
    for (const r of all(dom[relsName], 'Relationship')) {
      assert.ok(!rels[relsName].has(r.attrs.Id), 'duplicate relationship id ' + r.attrs.Id);
      rels[relsName].set(r.attrs.Id, r);
      if (r.attrs.TargetMode === 'External') assert.match(r.attrs.Target, /^(https?:\/\/|mailto:)/);
      else assert.ok(files.has(base + r.attrs.Target), `relationship target ${r.attrs.Target} is missing`);
    }
  }
  assert.deepEqual([...rels['_rels/.rels'].values()].map((r) => r.attrs.Target), ['word/document.xml', 'docProps/core.xml', 'docProps/app.xml']);
  const docRels = rels['word/_rels/document.xml.rels'];
  const used = [];
  for (const part of ['word/document.xml', 'word/footer1.xml']) for (const n of walk(dom[part])) if (n.attrs['r:id']) used.push(n.attrs['r:id']);
  for (const id of used) assert.ok(docRels.has(id), 'r:id without a relationship: ' + id);
  const external = [...docRels.values()].filter((r) => r.attrs.TargetMode === 'External').map((r) => r.attrs.Target).sort();
  assert.deepEqual(external, ['https://bank.example/rates?a=1&b=2', 'https://example.com/a?x=1&y=2']);
  assert.equal(new Set(external).size, external.length, 'repeated links share one relationship');

  // styles, numbering and bookmarks referenced by the document exist
  const doc = dom['word/document.xml'];
  const styles = dom['word/styles.xml'];
  const styleIds = new Set(all(styles, 'w:style').map((s) => s.attrs['w:styleId']));
  for (const id of ['Normal', 'Title', 'Subtitle', 'Heading1', 'Heading2', 'Heading3', 'Code', 'CodeChar', 'Quote', 'ListParagraph', 'OracleTable', 'TableText', 'Footer']) assert.ok(styleIds.has(id), 'missing style ' + id);
  for (const part of ['word/document.xml', 'word/footer1.xml']) {
    for (const n of walk(dom[part])) if (['w:pStyle', 'w:rStyle', 'w:tblStyle'].includes(n.name)) assert.ok(styleIds.has(n.attrs['w:val']), 'unknown style ' + n.attrs['w:val']);
  }
  for (const s of all(styles, 'w:style')) for (const k of ['w:basedOn', 'w:next']) for (const ref of all(s, k)) assert.ok(styleIds.has(ref.attrs['w:val']), `${s.attrs['w:styleId']} points at a missing style`);
  const numbering = dom['word/numbering.xml'];
  const abstractIds = new Set(all(numbering, 'w:abstractNum').map((a) => a.attrs['w:abstractNumId']));
  const nums = new Map(all(numbering, 'w:num').map((n) => [n.attrs['w:numId'], all(n, 'w:abstractNumId')[0].attrs['w:val']]));
  for (const abs of nums.values()) assert.ok(abstractIds.has(abs));
  for (const a of all(numbering, 'w:abstractNum')) assert.equal(all(a, 'w:lvl').length, 9);
  for (const n of all(doc, 'w:numId')) assert.ok(nums.has(n.attrs['w:val']), 'unknown numId ' + n.attrs['w:val']);
  assert.ok(all(numbering, 'w:startOverride').some((o) => o.attrs['w:val'] === '3'), 'the numbered list that starts at 3 restarts at 3');
  const starts = all(doc, 'w:bookmarkStart');
  assert.deepEqual(starts.map((b) => b.attrs['w:name']), ['src_1', 'src_2']);
  assert.deepEqual(all(doc, 'w:bookmarkEnd').map((b) => b.attrs['w:id']), starts.map((b) => b.attrs['w:id']));
  const anchorsUsed = all(doc, 'w:hyperlink').filter((h) => h.attrs['w:anchor']).map((h) => h.attrs['w:anchor']);
  assert.deepEqual(anchorsUsed, ['src_1', 'src_2'], 'the two citation markers jump to their sources');
  assert.ok(starts.every((b) => anchorsUsed.includes(b.attrs['w:name'])));
});

test('docx: headings, lists, table, code, quote, footer and properties', async () => {
  const files = await zip.read((await report.build('docx', sample())).bytes);
  const read = (n) => parseXml(new TextDecoder().decode(files.get(n)), n);
  const doc = read('word/document.xml');
  const body = all(doc, 'w:body')[0];
  const kids = els(body);
  assert.equal(kids.at(-1).name, 'w:sectPr');
  assert.equal(kids.at(-2).name, 'w:p', 'the body must not end with a table');
  assert.equal(all(kids.at(-1), 'w:footerReference').length, 1);
  const paras = all(body, 'w:p');
  const styleOf = (p) => (all(p, 'w:pStyle')[0] || { attrs: {} }).attrs['w:val'] || 'Normal';
  const byStyle = (id) => paras.filter((p) => styleOf(p) === id).map(textOf);
  assert.deepEqual(byStyle('Title'), [`Home loan & tiếng Việt: ${THAI}`]);
  assert.deepEqual(byStyle('Subtitle'), ['What to know before you apply']);
  assert.deepEqual(byStyle('Heading1'), ['Home loan basics', 'Sources', 'Conversation']);
  assert.deepEqual(byStyle('Heading2'), ['Lists', 'Code']);
  assert.deepEqual(byStyle('Heading3'), ['Table', 'Short answer']);
  assert.deepEqual(byStyle('Meta').slice(0, 5), ['Created: 2 December 2026, 00:34', 'Author: Bito', 'Model: gpt-x (OpenAI)', 'Mode: Oracle + AI', 'Knowledge as of: 30 November 2026']);
  assert.deepEqual(byStyle('Notice'), ['AI-generated; check the cited pages.']);

  // runs: bold, italic, strike, inline code and the Thai and Vietnamese text
  const intro = paras.find((p) => textOf(p).startsWith('Intro with'));
  assert.ok(textOf(intro).includes(THAI) && textOf(intro).includes(VIET));
  const runOf = (word) => all(intro, 'w:r').find((r) => textOf(r) === word);
  assert.ok(all(runOf('bold'), 'w:b').length === 1 && all(runOf('bold'), 'w:bCs').length === 1);
  assert.ok(all(runOf('italic'), 'w:i').length === 1 && all(runOf('italic'), 'w:iCs').length === 1);
  assert.ok(all(runOf('gone'), 'w:strike').length === 1);
  assert.equal(all(runOf('inline code'), 'w:rStyle')[0].attrs['w:val'], 'CodeChar');

  // lists: bullets and numbers share nothing, nesting uses levels, the second ordered list starts at 3
  const numOf = (text) => { const p = paras.find((q) => textOf(q).includes(text)); const n = all(p, 'w:numPr')[0]; return n && [all(n, 'w:ilvl')[0].attrs['w:val'], all(n, 'w:numId')[0].attrs['w:val']]; };
  assert.deepEqual(numOf('bullet one'), ['0', '1']);
  assert.deepEqual(numOf('nested bullet'), ['1', '1']);
  assert.equal(numOf('deep ordered')[0], '2');
  assert.notEqual(numOf('deep ordered')[1], '1', 'an ordered list uses its own numbering');
  assert.equal(numOf('third item')[1], numOf('fourth item')[1]);
  assert.ok(textOf(paras.find((p) => textOf(p).includes('done task'))).startsWith('\u2611'));
  assert.ok(textOf(paras.find((p) => textOf(p).includes('open task'))).startsWith('\u2610'));

  // table: grid matches every row, header row repeats and is shaded, alignment is kept, a paragraph follows
  const tbl = all(body, 'w:tbl')[0];
  const cols = all(tbl, 'w:gridCol').length;
  assert.equal(cols, 3);
  const rows = all(tbl, 'w:tr');
  assert.equal(rows.length, 3);
  for (const tr of rows) {
    const cells = els(tr).filter((k) => k.name === 'w:tc');
    assert.equal(cells.length, cols);
    for (const tc of cells) assert.equal(els(tc).at(-1).name, 'w:p', 'a cell ends with a paragraph');
  }
  assert.equal(all(rows[0], 'w:tblHeader').length, 1);
  assert.equal(all(rows[1], 'w:tblHeader').length, 0);
  assert.ok(all(rows[0], 'w:shd').length === 3 && all(rows[0], 'w:shd')[0].attrs['w:fill'] === 'F7F8FA');
  assert.deepEqual(all(rows[1], 'w:jc').map((j) => j.attrs['w:val']), ['left', 'center', 'right']);
  assert.deepEqual(rows.map((tr) => els(tr).filter((k) => k.name === 'w:tc').map(textOf)), [['Bank', 'Rate', 'Fee'], ['A', '3.5%', '1%'], ['B', '3.6%', '0.5%']]);
  assert.equal(els(body)[els(body).indexOf(tbl) + 1].name, 'w:p');

  // code block: one shaded paragraph, line breaks and a tab, content untouched
  const code = paras.find((p) => styleOf(p) === 'Code');
  assert.equal(all(code, 'w:br').length, 1);
  assert.equal(all(code, 'w:tab').length, 1);
  assert.equal(textOf(code), 'const a = "<b>";if (a) { return 1 & 2; }');
  assert.deepEqual(paras.filter((p) => styleOf(p) === 'Quote').map(textOf), ['quoted text']);
  assert.ok(paras.some((p) => textOf(p) === 'quoted bullet'));
  assert.ok(paras.some((p) => all(p, 'w:pBdr').length === 1 && textOf(p) === '' && styleOf(p) === 'Normal'), 'a horizontal rule becomes a bordered paragraph');

  // sources and conversation
  const sources = paras.filter((p) => styleOf(p) === 'Source').map(textOf);
  assert.deepEqual(sources, ['[1]Bank rates <2026> (web)https://bank.example/rates?a=1&b=2Updated daily', '[2]Oracle: loans page']);
  const footer = read('word/footer1.xml');
  assert.deepEqual(all(footer, 'w:fldSimple').map((f) => f.attrs['w:instr'].trim()), ['PAGE', 'NUMPAGES']);
  assert.ok(textOf(footer).includes('AI-generated; check the cited pages.'));
  const core = read('docProps/core.xml');
  assert.equal(textOf(all(core, 'dc:title')[0]), `Home loan & tiếng Việt: ${THAI}`);
  assert.equal(textOf(all(core, 'dc:creator')[0]), 'Bito');
  assert.equal(textOf(all(core, 'dcterms:created')[0]), '2026-12-01T19:04:16Z');
  assert.equal(all(core, 'dcterms:created')[0].attrs['xsi:type'], 'dcterms:W3CDTF');
  assert.equal(textOf(all(read('docProps/app.xml'), 'Application')[0]), 'PropertyGuru Oracle');
});

test('docx: textutil opens it and the text round-trips', { skip: !hasTextutil }, async () => {
  const res = await report.build('docx', sample());
  const file = path.join(scratch, 'roundtrip.docx');
  fs.writeFileSync(file, res.bytes);
  const out = spawnSync('textutil', ['-convert', 'txt', '-stdout', file], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  const got = norm(out.stdout);
  const expected = [
    `Home loan & tiếng Việt: ${THAI}`, 'What to know before you apply', 'Created: 2 December 2026, 00:34', 'Author: Bito', 'Model: gpt-x (OpenAI)', 'Mode: Oracle + AI',
    'Knowledge as of: 30 November 2026', 'AI-generated; check the cited pages.', 'Home loan basics',
    `Intro with bold, italic, gone, inline code, a link and cites [1][2]. Thai: ${THAI}. Vietnamese: ${VIET}.`, 'Lists', 'bullet one', 'nested bullet', 'deep ordered',
    'done task', 'open task', 'third item', 'fourth item', 'Table', 'Bank Rate Fee A 3.5% 1% B 3.6% 0.5%', 'Code', 'const a = "<b>"; if (a) { return 1 & 2; }', 'quoted text',
    'quoted bullet', 'End of body.', 'Sources', '[1] Bank rates <2026> (web) https://bank.example/rates?a=1&b=2 Updated daily', '[2] Oracle: loans page', 'Conversation',
    'You - 2 December 2026, 00:30', 'How do loans work? Second line', 'Oracle - 2 December 2026, 00:31', 'Short answer', 'It works [1].'
  ];
  let at = 0;
  for (const piece of expected) {
    const i = got.indexOf(piece, at);
    assert.ok(i >= 0, `missing or out of order in the textutil output: ${JSON.stringify(piece)}`);
    at = i + piece.length;
  }
});

test('docx: hostile text cannot break the XML, and the output is deterministic', async () => {
  const evil = 'x\u0000y\u0001z\u0008 \ud800 lone \udc00 low ]]> <![CDATA[ & &amp; <b> \u2028 \ufffe\uffff \u001f';
  const make = () => report.build('docx', sample({
    title: evil, subtitle: evil, author: evil, meta: { model: evil, provider: evil, mode: evil, asOf: evil },
    markdown: `# ${evil}\n\n${evil}\n\n- ${evil}\n\n| ${evil} |\n|---|\n| ${evil} |\n\n\`\`\`\n${evil}\n\`\`\`\n\n[${evil}](https://a.example/?q=${encodeURIComponent(evil.replace(/[\ud800-\udfff]/g, ''))}&x=1 "${evil.replace(/"/g, '')}")\n\n> ${evil}\n\n\`${evil}\``,
    sources: [{ n: 1, title: evil, url: 'https://a.example/?a=<>&"\'', kind: evil, note: evil }], messages: [{ role: 'user', content: evil }, { role: 'assistant', content: evil }]
  }));
  const a = await make();
  const files = await zip.read(a.bytes);
  for (const [name, bytes] of files) assertSchemaOrder(parseXml(new TextDecoder('utf-8', { fatal: true }).decode(bytes), name), name);
  const b = await make();
  assert.deepEqual(a.bytes, b.bytes);
  assert.equal(a.filename, b.filename);
  assert.match(a.filename, /^[a-z0-9]+(?:-[a-z0-9]+)*-2026-12-02\.docx$/);
});

test('docx: a 100 KB report builds quickly and stays valid', async (t) => {
  const t0 = performance.now();
  const res = await report.build('docx', sample({ markdown: bigDoc(100 * 1024) }));
  const ms = performance.now() - t0;
  t.diagnostic(`100 KB markdown -> ${(res.bytes.length / 1024).toFixed(0)} KB docx in ${ms.toFixed(0)} ms`);
  assert.ok(ms < 10000, `took ${ms.toFixed(0)} ms`);
  const files = await zip.read(res.bytes);
  const doc = parseXml(new TextDecoder().decode(files.get('word/document.xml')), 'word/document.xml');
  assertSchemaOrder(doc, 'word/document.xml');
  const ids = all(doc, 'w:numId').map((n) => n.attrs['w:val']);
  const nums = new Set(all(parseXml(new TextDecoder().decode(files.get('word/numbering.xml')), 'numbering'), 'w:num').map((n) => n.attrs['w:numId']));
  for (const id of ids) assert.ok(nums.has(id));
});

// ---------------------------------------------------------------------------------------------------------
// (f) HTML report

test('html: one self-contained file, no external references, escaped title, landmarks and sources', async () => {
  const res = await report.build('html', sample({ title: 'Rates & fees' }));
  assert.equal(res.mime, 'text/html;charset=utf-8');
  assert.equal(res.filename, 'rates-fees-2026-12-02.html');
  const html = utf8(res);
  const tags = checkDocument(html);
  const names = new Set(tags.map((t) => t.name));
  for (const bad of ['script', 'link', 'img', 'iframe', 'object', 'embed', 'source', 'video', 'audio', 'form', 'input', 'button', 'base', 'svg', 'picture']) assert.ok(!names.has(bad), `<${bad}> must not appear`);
  for (const t of tags) for (const k of Object.keys(t.attrs)) assert.doesNotMatch(k, /^(src|srcset|style|data|action|poster|background|on.+)$/, `<${t.name} ${k}>`);
  assert.ok(!tags.some((t) => t.name === 'meta' && /refresh/i.test(t.attrs['http-equiv'] || '')));
  const css = /<style>([\s\S]*)<\/style>/.exec(html)[1];
  assert.doesNotMatch(css, /@import|url\s*\(/i, 'the report stylesheet is self-contained');
  // outside href attributes and the stylesheet, the only URL is the visible source address
  const rest = html.replace(/<style>[\s\S]*<\/style>/, '').replace(/ href="[^"]*"/g, '');
  assert.deepEqual(rest.match(/https?:\/\/[^\s<"]*/g), ['https://bank.example/rates?a=1&amp;b=2']);
  const external = tags.filter((t) => t.name === 'a' && /^https?:/.test(t.attrs.href || '')).map((t) => t.attrs.href).sort();
  assert.deepEqual(external, ['https://bank.example/rates?a=1&b=2', 'https://example.com/a?x=1&y=2']);
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">/);

  assert.ok(html.includes('Rates &amp; fees'));
  assert.ok(!/<script/i.test(html));

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  for (const n of ['header', 'main', 'footer']) assert.equal(tags.filter((t) => t.name === n && !t.close).length, 1, n);
  assert.equal(tags.filter((t) => t.name === 'h1' && !t.close).length, 1, 'the title is the only h1');
  assert.match(html, /<h2>Home loan basics<\/h2>/, 'body headings start below the title');
  assert.match(html, /<h3>Lists<\/h3>[\s\S]*<h4>Table<\/h4>/);
});

test('html: header block, citations that jump to numbered sources, optional conversation', async () => {
  const html = utf8(await report.build('html', sample()));
  assert.ok(html.includes('<p class="sub">What to know before you apply</p>'));
  assert.ok(html.includes('<div><dt>Created</dt><dd>2 December 2026, 00:34</dd></div>'));
  assert.ok(html.includes('<div><dt>Model</dt><dd>gpt-x (OpenAI)</dd></div>'));
  assert.ok(html.includes('<div><dt>Knowledge as of</dt><dd>30 November 2026</dd></div>'));
  assert.ok(html.includes('<p class="notice" role="note">AI-generated; check the cited pages.</p>'));
  assert.equal((html.match(/<a class="pg-cite" data-n="\d" href="#src-\d"/g) || []).length, 2);
  assert.ok(html.includes('<li id="src-1" value="1"><span class="n">[1]</span><span><a href="https://bank.example/rates?a=1&amp;b=2" rel="noopener noreferrer" target="_blank">Bank rates &lt;2026&gt;</a><span class="kind">web</span><span class="url">https://bank.example/rates?a=1&amp;b=2</span><span class="note">Updated daily</span></span></li>'));
  assert.ok(html.includes('<li id="src-2" value="2"><span class="n">[2]</span><span><span class="title">Oracle: loans page</span></span></li>'));
  assert.match(html, /<section aria-labelledby="conv-h">\n<h2 id="conv-h">Conversation<\/h2>\n<div class="msg user"><p class="who">You &middot; 2 December 2026, 00:30<\/p><p class="text">How do loans work\?\nSecond line<\/p><\/div>/);
  assert.match(html, /<div class="msg assistant"><p class="who">Oracle &middot; 2 December 2026, 00:31<\/p><h3>Short answer<\/h3>/);
  assert.ok(html.includes('Saved from PropertyGuru Oracle on 2 December 2026, 00:34. AI-generated; check the cited pages.'));
  const without = utf8(await report.build('html', sample({ includeConversation: false })));
  assert.doesNotMatch(without, /Conversation|How do loans work/);
  const bare = utf8(await report.build('html', { title: 'Only a title', markdown: '', createdAt: '2026-12-02' }));
  checkDocument(bare);
  assert.doesNotMatch(bare, /<article>|Sources|Conversation/);
  assert.ok(bare.includes('<div><dt>Created</dt><dd>2 December 2026</dd></div>'));
});

test('html: print stylesheet, readable measure, system fonts and the Oracle palette', async () => {
  const css = /<style>([\s\S]*)<\/style>/.exec(utf8(await report.build('html', sample())))[1];
  assert.match(css, /@page\{margin:[^}]+\}/);
  assert.match(css, /@media print\{/);
  const [screen, print] = css.split('@media print{');
  assert.match(print, /a\[href\^="http"\]:after\{content:" \(" attr\(href\) "\)"/);
  assert.doesNotMatch(screen, /attr\(href\)/, 'URLs are only added in print');
  assert.match(print, /\.sources a\[href\]:after\{content:none\}/, 'the source list already shows its URLs');
  assert.match(print, /break-after:avoid/);
  assert.match(print, /break-inside:avoid/);
  assert.match(print, /thead\{display:table-header-group\}/);
  assert.match(print, /\.hint\{display:none\}/);
  assert.match(css, /max-width:72ch/);
  assert.match(css, /font:11pt\/1\.65 Inter,"Segoe UI",system-ui/);
  assert.match(css, /--accent:#c20000/);
  assert.match(css, /--ink:#1c1f22/);
  assert.match(css, /"Noto Sans Thai"/);
  assert.match(css, /pre\.pg-code\{[^}]*overflow-x:auto/);
  assert.match(print, /pre\.pg-code\{white-space:pre-wrap/);
});

test('report text stays inert in a standalone HTML export', async () => {
  const html = utf8(await report.build('html', sample({ title: 'Guide <mark>', markdown: 'Example <mark>text</mark>.' })));
  checkDocument(html);
  assert.ok(html.includes('&lt;mark&gt;'));
  assert.ok(!html.includes('<mark>'));
});

// ---------------------------------------------------------------------------------------------------------
// md, txt and json reports

test('md report: header, notice, verbatim body, sources and optional conversation', async () => {
  const res = await report.build('md', sample({ title: 'Loans *2026* [draft]', subtitle: 'sub_title' }));
  const out = utf8(res);
  assert.equal(res.mime, 'text/markdown;charset=utf-8');
  assert.equal(res.filename, 'loans-2026-draft-2026-12-02.md');
  assert.ok(out.startsWith('# Loans \\*2026\\* \\[draft\\]\n\n_sub\\_title_\n\n> AI-generated; check the cited pages.\n\n- **Created:** 2 December 2026, 00:34\n- **Author:** Bito\n- **Model:** gpt-x (OpenAI)\n- **Mode:** Oracle + AI\n- **Knowledge as of:** 30 November 2026\n\n---\n\n# Home loan basics'));
  assert.ok(out.includes(REPORT_MD));
  assert.ok(out.includes('## Sources\n\n- [1] [Bank rates \\<2026\\>](https://bank.example/rates?a=1&b=2) (web) - Updated daily\n- [2] Oracle: loans page\n'));
  assert.ok(out.includes('## Conversation\n\n**You** - 2 December 2026, 00:30\n\nHow do loans work?\nSecond line\n\n---\n\n**Oracle** - 2 December 2026, 00:31\n\n## Short answer'));
  assert.ok(out.endsWith('- b\n\n---\n'));
  assert.ok(out.includes(THAI) && out.includes(VIET));
  checkFragment(md.render(out, { cite }));
  assert.doesNotMatch(utf8(await report.build('md', sample({ includeConversation: false }))), /Conversation|How do loans work/);
  assert.doesNotMatch(utf8(await report.build('md', sample({ messages: undefined }))), /Conversation/);
  const url = utf8(await report.build('md', sample({ sources: [{ n: 1, title: 'a (b) c', url: 'https://x.example/a_(b) c' }] })));
  assert.ok(url.includes('[a (b) c](https://x.example/a_%28b%29%20c)'));
});

test('txt report: readable plain text without markdown markers', async () => {
  const res = await report.build('txt', sample());
  const out = utf8(res);
  assert.equal(res.mime, 'text/plain;charset=utf-8');
  const title = `Home loan & tiếng Việt: ${THAI}`;
  assert.ok(out.startsWith(`${title}\n${'='.repeat(Math.min(72, title.length))}\n\nWhat to know before you apply\n\nCreated: 2 December 2026, 00:34\nAuthor: Bito\nModel: gpt-x (OpenAI)\nMode: Oracle + AI\nKnowledge as of: 30 November 2026\nAI-generated; check the cited pages.\n`));
  assert.ok(out.includes('Intro with bold, italic, gone, inline code, a link (https://example.com/a?x=1&y=2) and cites [1][2].'));
  assert.doesNotMatch(out, /\*\*|~~|```|\[a link\]/);
  assert.ok(out.includes('Sources\n-------\n[1] Bank rates <2026> (web)\n    https://bank.example/rates?a=1&b=2\n    Updated daily\n[2] Oracle: loans page\n'));
  assert.ok(out.includes('Conversation\n------------\n\nYou - 2 December 2026, 00:30:\nHow do loans work?\nSecond line\n\nOracle - 2 December 2026, 00:31:\nShort answer\n------------\n\nIt works [1].\n\n- a\n- b\n'));
  assert.ok(out.includes(THAI) && out.includes(VIET));
  assert.ok(out.endsWith('\n') && !out.endsWith('\n\n'));
});

test('json report: valid JSON with the report data and no BOM', async () => {
  const res = await report.build('json', sample());
  assert.equal(res.mime, 'application/json');
  assert.notEqual(res.bytes[0], 0xef);
  const data = JSON.parse(utf8(res));
  assert.equal(data.format, 'propertyguru-oracle-report');
  assert.equal(data.version, 1);
  assert.equal(data.title, `Home loan & tiếng Việt: ${THAI}`);
  assert.equal(data.createdAt, '2026-12-02T00:34:16+05:30');
  assert.equal(data.notice, 'AI-generated; check the cited pages.');
  assert.deepEqual(data.meta, { model: 'gpt-x', provider: 'OpenAI', mode: 'Oracle + AI', asOf: '2026-11-30' });
  assert.equal(data.markdown, REPORT_MD);
  assert.deepEqual(data.sources, [{ n: 1, title: 'Bank rates <2026>', url: 'https://bank.example/rates?a=1&b=2', kind: 'web', note: 'Updated daily' }, { n: 2, title: 'Oracle: loans page' }]);
  assert.deepEqual(data.messages.map((m) => [m.role, m.at]), [['user', '2026-12-02T00:30:00+05:30'], ['assistant', '2026-12-02T00:31:00+05:30']]);
  assert.equal(JSON.parse(utf8(await report.build('json', sample({ includeConversation: false })))).messages, undefined);
});

test('sources are normalised: numbering, duplicates, unsafe and relative URLs, long text', async () => {
  const res = await report.build('json', {
    title: 't', markdown: 'x [1] [2] [3]',
    sources: [
      { title: 'no number' }, { n: 2, title: 'two', url: 'https://two.example' }, { n: 2, title: 'duplicate two' }, { n: '7', title: 'seven', url: 'urn:fixture:unsupported' },
      { n: 3, title: '', url: 'https://host.example/path' }, { n: 0, title: 'zero', url: '/relative/page' }, null, 'junk', { n: 1000, title: 'huge n' }, { title: 'x'.repeat(1000), note: 'y'.repeat(2000) }
    ]
  });
  const s = JSON.parse(utf8(res)).sources;
  assert.deepEqual(s.map((x) => x.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(s.map((x) => x.title.slice(0, 12)), ['no number', 'two', 'host.example', 'zero', 'huge n', 'x'.repeat(12), 'seven']);
  assert.equal(s[1].url, 'https://two.example');
  assert.equal(s[2].url, 'https://host.example/path');
  assert.equal(s[3].url, undefined);
  assert.equal(s[6].url, undefined);
  assert.equal(s[5].title.length, 300);
  assert.ok(s[5].title.endsWith('\u2026'));
  assert.equal(s[5].note.length, 800);
  assert.ok(!s.some((x) => x.title === 'duplicate two'));
});

// ---------------------------------------------------------------------------------------------------------
// (g) File names, formats and errors

test('file names are ASCII-safe kebab-case with the date and at most 80 characters', async () => {
  const f = (title, createdAt = '2026-12-02T10:00:00+07:00', fmt = 'md') => report.filename(fmt, { title, createdAt });
  assert.equal(f('Hello World!'), 'hello-world-2026-12-02.md');
  assert.equal(f('Vay mua nhà bằng tiếng Việt', undefined, 'docx'), 'vay-mua-nha-bang-tieng-viet-2026-12-02.docx');
  assert.equal(f('Đường Đại học'), 'duong-dai-hoc-2026-12-02.md');
  assert.equal(f('Crème brûlée & Straße'), 'creme-brulee-strasse-2026-12-02.md');
  assert.equal(f('ภาษาไทย การกู้ซื้อบ้าน', undefined, 'html'), 'oracle-report-2026-12-02.html');
  assert.equal(f('Loans 2026: ภาษาไทย ok'), 'loans-2026-ok-2026-12-02.md');
  assert.equal(f(''), 'oracle-report-2026-12-02.md');
  assert.equal(f(undefined), 'oracle-report-2026-12-02.md');
  assert.equal(f('C:\\Windows\\CON'), 'c-windows-con-2026-12-02.md');
  assert.equal(f('  --Spaced   out--  '), 'spaced-out-2026-12-02.md');
  assert.equal(f('Ａｌｌ ｆｕｌｌｗｉｄｔｈ'), 'all-fullwidth-2026-12-02.md');
  const re = /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}-\d{2}-\d{2}\.(md|html|docx|txt|json)$/;
  const nasty = ['a'.repeat(300), '   ', '<sample>', 'rates: $ / month', 'ภาษาไทย', 'résumé.pdf'];
  for (const fmt of report.formats) {
    for (const title of nasty) {
      const name = f(title, '2026-12-02', fmt);
      assert.match(name, re, name);
      assert.ok(name.length <= 80, `${name.length} characters: ${name}`);
      assert.ok(/^[\x21-\x7e]+$/.test(name), 'printable ASCII only: ' + name);
    }
    assert.ok(f('a'.repeat(300), '2026-12-02', fmt).length >= 78, 'long titles use the room that is there');
  }
  // the date is the one written in createdAt, and falls back to the local date
  assert.equal(f('x', '2026-12-02T23:59:59-08:00'), 'x-2026-12-02.md');
  assert.equal(f('x', '2026-12-01T20:00:00Z'), 'x-2026-12-01.md');
  assert.equal(f('x', '2026-01-05'), 'x-2026-01-05.md');
  assert.equal(f('x', new Date(2026, 11, 2, 23, 30)), 'x-2026-12-02.md', 'a Date is read in local time');
  const today = report.localIso().slice(0, 10);
  assert.equal(f('x', 'garbage'), `x-${today}.md`);
  assert.equal(f('x', '2026-13-45'), `x-${today}.md`);
  assert.equal(f('x', null), `x-${today}.md`);
  assert.match(report.localIso(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  assert.equal(Date.parse(report.localIso(new Date(1700000000000))), 1700000000000, 'the offset is right');
  for (const fmt of report.formats) {
    const res = await report.build(fmt, sample());
    assert.equal(res.filename, report.filename(fmt, sample()));
    assert.match(res.filename, re);
    assert.ok(res.bytes instanceof Uint8Array && res.bytes.length > 100);
    assert.equal(res.mime, { md: 'text/markdown;charset=utf-8', html: 'text/html;charset=utf-8', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain;charset=utf-8', json: 'application/json' }[fmt]);
  }
});

test('build rejects unknown formats and missing reports in plain language, and accepts forgiving format names', async () => {
  await assert.rejects(() => report.build('pdf', sample()), /Unknown report format "pdf"\. Choose md, html, docx, txt or json\./);
  await assert.rejects(() => report.build('', sample()), /Unknown report format/);
  await assert.rejects(() => report.build(undefined, sample()), /Unknown report format/);
  await assert.rejects(() => report.build('md', null), /There is no report to save yet\. Ask a question first, then try again\./);
  await assert.rejects(() => report.build('md', 'text'), /no report to save yet/);
  assert.throws(() => report.filename('exe', {}), /Unknown report format/);
  assert.ok((await report.build('.MD', sample())).filename.endsWith('.md'));
  assert.ok((await report.build(' Docx'.trim(), sample())).filename.endsWith('.docx'));
  for (const fmt of report.formats) {
    const res = await report.build(fmt, { title: 'Minimal', markdown: 'one line' });
    assert.ok(res.bytes.length > 50, fmt);
    assert.match(res.filename, /^minimal-\d{4}-\d{2}-\d{2}\./);
  }
  const frozen = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && frozen(v)); return Object.freeze(o); };
  for (const fmt of report.formats) await report.build(fmt, frozen(sample()));
});

test('classic-script load: no require, globals on PGX, and PGX.report finds its parts when it builds', async () => {
  const load = (files) => {
    const sandbox = { TextEncoder, TextDecoder, Blob, CompressionStream, DecompressionStream };
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    for (const f of files) vm.runInContext(fs.readFileSync(path.join(aiDir, f), 'utf8'), sandbox, { filename: f });
    return sandbox;
  };
  const all5 = load(['pgx-zip.js', 'pgx-md.js', 'pgx-report-docx.js', 'pgx-report-html.js', 'pgx-report.js']);
  assert.deepEqual(Object.keys(all5.PGX).sort(), ['md', 'report', 'report-docx', 'report-html', 'zip']);
  assert.equal(all5.PGX.md.render('**x** [1]'), '<p><strong>x</strong> [1]</p>');
  const html = await all5.PGX.report.build('html', sample());
  assert.match(Buffer.from(html.bytes).toString('utf8'), /^<!doctype html>/);
  const docx = await all5.PGX.report.build('docx', sample());
  const files = await zip.read(Uint8Array.from(docx.bytes));
  assert.equal(files.size, 10);
  parseXml(new TextDecoder().decode(files.get('word/document.xml')), 'word/document.xml');
  const partial = load(['pgx-md.js', 'pgx-report.js']);
  assert.match(Buffer.from((await partial.PGX.report.build('md', sample())).bytes).toString('utf8'), /^# Home loan/);
  await assert.rejects(() => partial.PGX.report.build('docx', sample()), /PGX\.report-docx must be loaded before this module/);
  await assert.rejects(() => partial.PGX.report.build('html', sample()), /PGX\.report-html must be loaded before this module/);
  await assert.rejects(() => load(['pgx-report.js']).PGX.report.build('txt', sample()), /PGX\.md must be loaded before this module/);
});

test('the browser modules avoid eval, DOM, network APIs and debug output', () => {
  for (const file of ['pgx-md.js', 'pgx-report.js', 'pgx-report-html.js', 'pgx-report-docx.js']) {
    const src = fs.readFileSync(path.join(aiDir, file), 'utf8');
    assert.doesNotMatch(src, /\beval\s*\(|new\s+Function\b|\bFunction\s*\(|document\.(write|cookie|body|createElement|querySelector|getElementById)|\bwindow\.|DOMParser|\.innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket|\bimport\s*\(/, file);
    assert.doesNotMatch(src, /^\s*(import|export)\s/m, file);
    assert.doesNotMatch(src, /console\.\w+/, file);
    assert.doesNotMatch(src, /\p{Extended_Pictographic}/u, file);
    assert.match(src, /^\/\* PGX[.\[]/, file + ' starts with a doc comment');
  }
});

// ---------------------------------------------------------------------------------------------------------
// Fuzzing: random markdown-like text, always safe and well-formed

function fuzzDocs(count, seed) {
  const tokens = ['a', ' ', '\n', '*', '_', '`', '>', '|', '[1]', '**bold**', '<mark>', '&', 'ไทย', 'Việt', 'https://example.test/rates'];
  let s = seed;
  const rnd = (n) => { s = (s * 1664525 + 1013904223) >>> 0; return s % n; };
  const docs = [];
  for (let i = 0; i < count; i++) {
    let text = '';
    for (let k = 5 + rnd(120); k > 0; k--) text += tokens[rnd(tokens.length)];
    docs.push(text);
  }
  return docs;
}

test('fuzz: random markdown-like text renders to safe, well-formed HTML', () => {
  for (const text of fuzzDocs(Number(process.env.PGX_FUZZ) || 4000, 424242)) {
    const html = render(text, { cite });
    checkFragment(html);
    assert.equal(render(text, { cite }), html, 'rendering is deterministic');
    md.toText(text);
  }
});

test('fuzz: random markdown-like reports give a well-formed DOCX and a safe HTML document', async () => {
  const docs = fuzzDocs(120, 777);
  for (let i = 0; i < docs.length; i++) {
    const input = sample({
      title: docs[i].slice(0, 60), subtitle: docs[(i + 1) % docs.length].slice(0, 80), markdown: docs[i],
      sources: [{ n: 1, title: docs[(i + 2) % docs.length].slice(0, 40), url: 'https://a.example/?q=' + i, kind: docs[(i + 3) % docs.length].slice(0, 10), note: docs[(i + 4) % docs.length].slice(0, 50) }],
      messages: [{ role: 'user', content: docs[(i + 5) % docs.length] }, { role: 'assistant', content: docs[(i + 6) % docs.length] }]
    });
    const files = await zip.read((await report.build('docx', input)).bytes);
    for (const [name, bytes] of files) assertSchemaOrder(parseXml(new TextDecoder('utf-8', { fatal: true }).decode(bytes), name), name);
    const doc = parseXml(new TextDecoder().decode(files.get('word/document.xml')), 'word/document.xml');
    const kids = els(all(doc, 'w:body')[0]);
    assert.equal(kids.at(-2).name, 'w:p');
    const rels = new Set(all(parseXml(new TextDecoder().decode(files.get('word/_rels/document.xml.rels')), 'rels'), 'Relationship').map((r) => r.attrs.Id));
    for (const n of walk(doc)) if (n.attrs['r:id']) assert.ok(rels.has(n.attrs['r:id']));
    const tags = checkDocument(utf8(await report.build('html', input)));
    assert.ok(!tags.some((t) => ['script', 'img', 'iframe'].includes(t.name)));
  }
});

test('reports written by hand or made without AI do not claim to be AI-generated', async () => {
  const report = require(path.join(aiDir, 'pgx-report.js'));
  const base = { title: 'Notes', createdAt: '2026-12-02T08:00:00Z', markdown: '## Heading\n\nSome text [1].', sources: [{ n: 1, title: 'A page', url: 'https://example.org/a' }] };
  const text = async (r) => new TextDecoder().decode((await report.build('txt', r)).bytes);
  assert.match(await text({ ...base, meta: { mode: 'chat' } }), /AI-generated; check the cited pages\./);
  for (const meta of [{ mode: 'No AI digest' }, { mode: 'written by hand' }, { mode: 'manual' }]) {
    const out = await text({ ...base, meta });
    assert.ok(!/AI-generated/.test(out), meta.mode);
    assert.match(out, /Check the cited pages before you rely on it\./);
  }
  assert.ok(!/AI-generated/.test(await text({ ...base, aiGenerated: false, meta: { mode: 'chat' } })));
  const html = new TextDecoder().decode((await report.build('html', { ...base, meta: { mode: 'No AI digest' } })).bytes);
  assert.ok(!/AI-generated/.test(html));
});
