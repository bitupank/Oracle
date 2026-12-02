// Static-site generator for PropertyGuru Oracle.
//   node build.mjs          -> writes ./dist
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArticles, escapeHtml } from './src/lib/content.mjs';
import { CATEGORIES, SITE } from './src/config.mjs';
import { buildGlossaryMatcher } from './src/lib/glossary-link.mjs';
import { IndexBuilder } from './src/lib/search-index.mjs';
import { renderArticle } from './src/templates/article.mjs';
import { renderHome, renderCategory } from './src/templates/home.mjs';
import { renderOraclePage, renderSourcesPage, render404, collectSources } from './src/templates/misc.mjs';
import { registerDataPages, head as pageHead } from './src/templates/data-pages.mjs';
import { registerLendingPages } from './src/templates/lending-pages.mjs';
import { registerIaPages } from './src/templates/ia-pages.mjs';
import { registerAcronymPages } from './src/templates/acronym-pages.mjs';
import { registerInsightsPage } from './src/templates/insights-page.mjs';
import { registerVideoPage } from './src/templates/video-page.mjs';
import { registerLedgerPage } from './src/templates/ledger-page.mjs';
import { registerWhatsNewPage } from './src/templates/whatsnew-page.mjs';
import { registerAiPages } from './src/templates/ai-pages.mjs';
import { mergeAcronyms, groupByLetters, toGlossaryTerm } from './src/lib/acronyms.mjs';
import { relPath } from './src/templates/layout.mjs';
import { acquireModel, writeModelParts, verifyLocalAi } from './tools/verify-local-ai.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const t0 = Date.now();

function readJson(name) {
  const f = path.join(process.env.ORACLE_DATA_DIR || path.join(ROOT, 'data'), `${name}.json`);
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    console.warn(`! data/${name}.json is not valid JSON: ${e.message}`);
    return { __invalid: e.message };
  }
}
function write(rel, content) {
  const f = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}
function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const modelFile = await acquireModel(path.join(ROOT, '.cache/local-ai'), process.env.ORACLE_GGUF_PATH);
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// ---------- Load ----------
const articles = loadArticles(path.join(ROOT, 'content'));
const dataNames = ['timeline', 'financials', 'competitors-regional', 'competitors-global', 'feature-matrix', 'personas', 'journeys', 'glossary', 'market-stats', 'foreign-ownership', 'cooling-measures', 'tax-rates', 'app-store', 'design-audit'];
const data = {};
for (const n of dataNames) data[n] = readJson(n);

// Lending and acronym data arrive as several files written by different agents.
const dataDir = process.env.ORACLE_DATA_DIR || path.join(ROOT, 'data');
const listData = (re) => (fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter((f) => re.test(f)).sort() : []);
data.lendingParams = {};
data.lendingJourneys = {};
for (const f of listData(/^lending-params-[A-Z]{2}\.json$/)) {
  const d = readJson(f.replace(/\.json$/, ''));
  if (d && !d.__invalid) data.lendingParams[f.match(/-([A-Z]{2})\.json$/)[1]] = d;
}
for (const f of listData(/^lending-journeys-[A-Z]{2}\.json$/)) {
  const d = readJson(f.replace(/\.json$/, ''));
  if (d && !d.__invalid) data.lendingJourneys[f.match(/-([A-Z]{2})\.json$/)[1]] = d;
}
if (process.env.ORACLE_DEMO_LENDING) {
  const fx = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures', n), 'utf8'));
  if (!data.lendingParams.SG) data.lendingParams.SG = fx('params-demo.json');
  if (!data.lendingJourneys.SG && fs.existsSync(path.join(ROOT, 'tests/fixtures/journeys-demo.json'))) data.lendingJourneys.SG = fx('journeys-demo.json');
}
data['persona-lending'] = readJson('persona-lending');
// Change logs written by the refresh agents (data/updates/*.json) feed the "What's new" page.
data.updates = [];
{
  const dir = path.join(dataDir, 'updates');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort() : []) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (j && Array.isArray(j.entries)) data.updates.push({ file: f, ...j });
    } catch (e) {
      console.warn(`! data/updates/${f} is not valid JSON: ${e.message}`);
    }
  }
}
data.acronymSets = listData(/^acronyms.*\.json$/)
  .map((f) => readJson(f.replace(/\.json$/, '')))
  .filter((d) => d && !d.__invalid && Array.isArray(d.entries));

const ctx = {
  articles,
  data,
  navItems: {},
  extras: {},
  generated: [],
  routeSet: new Set(),
  index: new IndexBuilder(),
  exportMd: [],
  warnings: [],
  glossaryLink: null,
  glossaryCount: 0,
  personas: [],
  infographics: [],
  infographicCount: 0,
};

const gl = data.glossary && data.glossary.terms ? data.glossary.terms : [];
ctx.acronyms = mergeAcronyms(data.acronymSets);
const homonyms = groupByLetters(ctx.acronyms);
const acrTerms = ctx.acronyms.map((e) => toGlossaryTerm(e, homonyms));
const acrNames = new Set(ctx.acronyms.map((e) => e.acronym.toLowerCase()));
ctx.glossaryLink = buildGlossaryMatcher([...gl.filter((t) => !acrNames.has(String(t.term).toLowerCase())), ...acrTerms]);
ctx.glossaryCount = gl.length;

ctx.allSources = collectSources(ctx);

// Data-driven pages register routes, nav entries and search docs.
registerDataPages(ctx);
registerLendingPages(ctx, { head: pageHead });
registerIaPages(ctx, { dataDir, root: ROOT, srcDir: path.join(ROOT, 'src') });
registerAcronymPages(ctx, { head: pageHead });
registerInsightsPage(ctx);
registerVideoPage(ctx, ROOT);
registerLedgerPage(ctx);
registerWhatsNewPage(ctx);
registerAiPages(ctx);
// Generated start pages (what's new, insights, ledger, video) also appear as cards on the Start here index.
for (const g of ctx.generated) {
  if (g.cat !== 'start' || !g.nav || !g.summary) continue;
  const list = (ctx.extras.start ||= []);
  if (!list.some((x) => x.route === g.route)) list.push({ title: g.title, route: g.route, summary: g.summary, icon: g.icon, order: g.order ?? 50 });
}
if (ctx.extras.start) ctx.extras.start.sort((a, b) => a.order - b.order);

// ---------- Routes & nav ----------
for (const id of Object.keys(CATEGORIES)) ctx.routeSet.add(id === 'start' ? 'start/index.html' : `${id}/index.html`);
ctx.routeSet.add('index.html');
ctx.routeSet.add('oracle/index.html');
ctx.routeSet.add('404.html');
for (const a of articles) ctx.routeSet.add(a.route);
for (const g of ctx.generated) ctx.routeSet.add(g.route);

for (const id of Object.keys(CATEGORIES)) {
  const navTitle = (t) => {
    const i = t.indexOf(':');
    return i >= 12 && t.length > 34 ? t.slice(0, i) : t.length > 56 ? t.slice(0, 55).replace(/\s+\S*$/, '') + '…' : t;
  };
  const items = articles.filter((a) => a.cat === id).map((a) => ({ title: navTitle(a.title), route: a.route, order: a.order }));
  for (const g of ctx.generated.filter((x) => x.cat === id && x.nav)) items.push({ title: g.title, route: g.route, order: g.order ?? 0 });
  items.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  ctx.navItems[id] = items;
}


// ---------- Audit figure shortcodes ----------
const annotationsFile = path.join(ROOT, 'assets/audit/annotated/annotations.json');
const annotations = fs.existsSync(annotationsFile) ? JSON.parse(fs.readFileSync(annotationsFile, 'utf8')) : {};
function rootOf(route) {
  const depth = route.split('/').length - 1;
  return depth === 0 ? '' : '../'.repeat(depth);
}

const PALETTE = [
  ['Brand red', '#c20000', '--pg-brand-primary'], ['Red, bright (hover)', '#ff0f0f', '--pg-brand-primary-light'], ['Red tint', '#ffc7c3', '--pg-brand-primary-lighter'], ['Red wash', '#fff0f0', '--pg-brand-primary-lightest'],
  ['Ink (body text)', '#1c1f22', '--pg-black'], ['Navy', '#00113d', '--pg-blue'], ['Navy, dark', '#00071a', '--pg-blue-dark'], ['Blue wash', '#e5ecff', '--pg-blue-light'],
  ['Panel grey', '#eff1f5', '--pg-grey'], ['Secondary grey', '#5a6067', '--pg-grey-dark'], ['Dark grey', '#3e4246', '--pg-grey-darkest'], ['Border grey', '#cccccc', '--pg-grey-medium'],
  ['Green', '#008549', '--pg-green'], ['Green, dark', '#005730', '--pg-green-dark'], ['Green wash', '#e5fff4', '--pg-green-light'], ['Orange', '#cc4100', '--pg-orange'],
  ['Orange wash', '#ffeee5', '--pg-orange-light'], ['Purple', '#9c24ff', '--pg-purple'], ['Purple wash', '#f8f0ff', '--pg-purple-light'], ['Gold (icon)', '#cc8100', '--pg-icon-brand-gold'],
];
function paletteHtml() {
  return `<div class="swatches">${PALETTE.map(([n, h, t]) => `<div class="swatch"><i style="background:${h};${h === '#ffffff' ? 'border-bottom:1px solid var(--line)' : ''}"></i><div><b>${n}</b><code>${h}</code><br><code>${t}</code></div></div>`).join('')}</div>`;
}

function shotFigure(id, route) {
  const a = annotations[id];
  if (!a) {
    ctx.warnings.push(`missing annotated shot ${id} in ${route}`);
    return '';
  }
  const R = rootOf(route);
  const pins = a.pins.map((p) => `<span class="pin" style="left:${p.x}%;top:${p.y}%" title="${escapeHtml(p.label)}">${p.n}</span>`).join('');
  const legend = a.pins.map((p) => `<li><b>${p.n}</b><span><strong>${escapeHtml(p.label)}.</strong> ${escapeHtml(p.note)}</span></li>`).join('');
  const vp = a.viewport === 'mobile' ? 'mobile web (390 px wide)' : 'desktop web (1440 px wide)';
  return `<figure class="shot-fig ${a.viewport}"><div class="shot"><img src="${R}assets/audit/annotated/${id}.jpg" alt="Annotated screenshot of ${escapeHtml(a.label)}, ${vp}. Numbered pins are explained in the list below." width="${a.width}" height="${a.height}" loading="lazy">${pins}</div><figcaption><strong>${escapeHtml(a.label)}</strong> · ${vp} · archived snapshot ${escapeHtml(a.snapshot)} · scripts blocked · people and listing photos blurred.</figcaption><ol class="shot-legend">${legend}</ol></figure>`;
}
function pageFigure(spec, route) {
  const [file, caption] = spec.split('|');
  const R = rootOf(route);
  const mobile = /mobile/.test(file);
  const alt = `Full-page capture, ${file.replace('.', ' ')}`;
  return `<figure class="pageshot ${mobile ? 'phone' : ''}"><div class="pageshot__frame"><img src="${R}assets/audit/pages/${file}.jpg" alt="${escapeHtml(alt)}. People and listing photos are blurred." loading="lazy"></div><figcaption>${escapeHtml(caption || '')} <a href="${R}assets/audit/pages/${file}.jpg" target="_blank" rel="noopener">Open full size</a>. Scripts blocked; people and listing photos blurred.</figcaption></figure>`;
}

// ---------- Internal link rewriting in article HTML ----------
function resolveInternal(href, fromRoute) {
  const m = href.match(/^\/([^#?]*)(#.*)?$/);
  if (!m) return null;
  const p = m[1].replace(/\/$/, '');
  const hash = m[2] || '';
  if (p === '') return relPath(fromRoute, 'index.html') + hash;
  for (const c of [`${p}.html`, `${p}/index.html`]) if (ctx.routeSet.has(c)) return relPath(fromRoute, c) + hash;
  return null;
}
for (const a of articles) {
  for (const s of a.sections) {
    s.html = s.html.replace(/<p>\{\{palette\}\}<\/p>/g, () => paletteHtml());
    s.html = s.html.replace(/<p>\{\{shot:([a-z0-9-]+)\}\}<\/p>/g, (m, id) => shotFigure(id, a.route));
    s.html = s.html.replace(/<p>\{\{page:([^}]+)\}\}<\/p>/g, (m, spec) => pageFigure(spec, a.route));
    s.html = s.html.replace(/href="(\/[^"]*)"/g, (m, h) => {
      if (h.startsWith('//')) return m;
      const r = resolveInternal(h.replace(/&amp;/g, '&'), a.route);
      if (r === null) {
        ctx.warnings.push(`unresolved link ${h} in ${a.route}`);
        return m;
      }
      return `href="${r}"`;
    });
  }
}

// ---------- Index (articles) ----------
for (const a of articles) ctx.index.addArticle(a);

// ---------- Render ----------
let pageCount = 0;
function emit(route, html) {
  write(route, html);
  pageCount++;
}
for (const a of articles) emit(a.route, renderArticle(ctx, a));
for (const id of Object.keys(CATEGORIES)) {
  if (ctx.generated.some((g) => g.route === `${id}/index.html`)) continue;
  if (id === 'sources') continue;
  emit(`${id}/index.html`, renderCategory(ctx, id));
}
for (const g of ctx.generated) emit(g.route, g.render(ctx));
emit('index.html', renderHome(ctx));
emit('oracle/index.html', renderOraclePage(ctx));
emit('sources/index.html', renderSourcesPage(ctx));
emit('404.html', render404(ctx));
write('_headers', '/*\n  X-Robots-Tag: noindex, nofollow\n');

// ---------- Assets ----------
const css = ['fonts.css', 'site.css'].map((f) => fs.readFileSync(path.join(ROOT, 'src/assets/css', f), 'utf8')).join('\n');
write('assets/css/site.css', css);
{
  // The AI, knowledge and radar screens ship as one stylesheet, loaded only on pages that use them.
  const dir = path.join(ROOT, 'src/assets/css/ai');
  const parts = ['base', 'pages', 'chat', 'connect', 'knowledge', 'reports', 'radar'].map((n) => path.join(dir, `${n}.css`)).filter((f) => fs.existsSync(f));
  write('assets/css/ai.css', parts.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
}
copyDir(path.join(ROOT, 'src/assets/fonts'), path.join(DIST, 'assets/fonts'));
copyDir(path.join(ROOT, 'src/assets/js'), path.join(DIST, 'assets/js'));
const aiSource = path.join(ROOT, 'assets/local-ai');
const aiDist = path.join(DIST, 'assets/local-ai');
copyDir(path.join(aiSource, 'licenses'), path.join(aiDist, 'licenses'));
for (const name of ['engine.html', 'engine.js', 'model.js', 'wllama-2.3.7.js', 'wllama-2.3.7.wasm', 'NOTICE.txt']) {
  fs.copyFileSync(path.join(aiSource, name), path.join(aiDist, name));
}
await writeModelParts(modelFile, aiDist);
await verifyLocalAi(aiDist);
for (const [rel, content] of Object.entries(ctx.extraAssets || {})) write(rel, content);
copyDir(path.join(ROOT, 'assets/images'), path.join(DIST, 'assets/images'));
if (fs.existsSync(path.join(ROOT, 'assets/infographics'))) copyDir(path.join(ROOT, 'assets/infographics'), path.join(DIST, 'assets/infographics'));
if (ctx.writeInfographicFiles) {
  const b64 = (f) => fs.readFileSync(path.join(ROOT, 'src/assets/fonts', f)).toString('base64');
  const face = (fam, w, f) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(data:font/woff2;base64,${b64(f)}) format('woff2')}`;
  const fontCss = [face('Inter', '100 900', 'inter-latin.woff2'), face('Poppins', 500, 'poppins-latin-500.woff2'), face('Poppins', 600, 'poppins-latin-600.woff2'), face('Poppins', 700, 'poppins-latin-700.woff2')].join('');
  ctx.writeInfographicFiles(write, fontCss);
}
if (fs.existsSync(path.join(ROOT, 'assets/audit'))) copyDir(path.join(ROOT, 'assets/audit'), path.join(DIST, 'assets/audit'));
if (fs.existsSync(path.join(ROOT, 'assets/video'))) copyDir(path.join(ROOT, 'assets/video'), path.join(DIST, 'assets/video'));

// ---------- Search index + exports ----------
const idx = ctx.index.serialize(ctx.starterQuestions || []);
write('assets/js/index.js', `window.PG_INDEX=${JSON.stringify(idx)};`);
if (gl.length || acrTerms.length) {
  const g = {};
  const usedSlugs = (ctx.glossaryLink && ctx.glossaryLink.usedSlugs) || new Set();
  for (const t of gl) g[t.slug] = { t: t.term, d: t.definition, w: t.whyItMatters || '', s: t.slug };
  for (const t of acrTerms) if (usedSlugs.has(t.slug)) g[t.slug] = { t: `${t.term} · ${t.definition.split('. ')[0]}`, d: t.definition.slice(t.definition.indexOf('. ') + 2), w: t.whyItMatters || '', s: t.slug, u: t.url, l: t.label, o: t.alts };
  write('assets/js/glossary.js', `window.PG_GLOSSARY=${JSON.stringify(g)};`);
}
const md = [];
md.push(`# ${SITE.name} — full knowledge base\n\nKnowledge as of ${SITE.asOf}. ${SITE.disclaimer}\n\nEach section below is one page of the website. Citations are footnotes at the end of each page.\n`);
for (const a of articles) {
  md.push(`\n\n---\n\n# ${a.title}\n\nCategory: ${(CATEGORIES[a.cat] || {}).title || a.cat} · URL: ${a.route}${a.asOf ? ` · As of: ${a.asOf}` : ''}${a.confidence ? ` · Confidence: ${a.confidence}` : ''}\n\n${a.summary ? `> ${a.summary}\n\n` : ''}${a.raw.trim()}\n`);
}
for (const part of ctx.exportMd) md.push(`\n\n---\n\n${part}\n`);
write('assets/knowledge-base.md', md.join(''));
write('assets/knowledge.json', JSON.stringify({ site: SITE.name, asOf: SITE.asOf, docs: idx.docs.map((d) => ({ type: d.t, url: d.u, page: d.p, category: d.c, heading: d.h, text: d.x })) }));

// ---------- AI-facing files ----------
{
  // The radar snapshot is written by tools/radar-refresh.mjs; the plain files show it when no server is running.
  const snap = path.join(ROOT, 'data/radar/snapshot.json');
  const snapJson = fs.existsSync(snap) ? fs.readFileSync(snap, 'utf8') : JSON.stringify({ generatedAt: null, items: [], sources: [], groups: [] });
  write('assets/radar-snapshot.json', snapJson);
  write('assets/js/radar-snapshot.js', `window.PG_RADAR=${snapJson.trim()};`);
  // llms.txt with relative links. The server answers /llms.txt itself with absolute addresses.
  const cats = Object.entries(CATEGORIES)
    .map(([id, c]) => `- [${c.title}](${id === 'start' ? 'start' : id}/index.html): ${c.blurb}`)
    .join('\n');
  write(
    'llms.txt',
    `# ${SITE.name}\n\n> ${SITE.tagline} A plain-language knowledge base about PropertyGuru and the property and mortgage markets it serves. Knowledge as of ${SITE.asOf}.\n\n## Ways to use it\n- [Full text in one file](assets/knowledge-base.md): every page as Markdown, best for loading into a model.\n- Search index as JSON: assets/knowledge.json\n\n## Categories\n${cats}\n\n## Notes\n- Figures carry an "as of" date and a confidence label. Prefer the page's own date over general knowledge.\n`,
  );
}

// ---------- Report ----------
const words = articles.reduce((n, a) => n + a.words, 0);
console.log(`Built ${pageCount} pages in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path.relative(process.cwd(), DIST) || '.'}`);
console.log(`  articles: ${articles.length} (${words.toLocaleString()} words) · search docs: ${idx.docs.length} · sources: ${ctx.allSources.length} · glossary terms: ${gl.length}`);
const missing = articles.flatMap((a) => a.sources.filter((s) => s.defined === false).map((s) => `${a.route} [^${s.id}]`));
if (missing.length) console.warn(`! ${missing.length} citations without a definition, e.g. ${missing.slice(0, 3).join(', ')}`);
if (ctx.warnings.length) console.warn(`! ${ctx.warnings.length} warnings, e.g.\n  ${ctx.warnings.slice(0, 8).join('\n  ')}`);
