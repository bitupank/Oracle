// Content and data checks. Exit code 1 when hard errors exist.
//   node tools/check.mjs [--strict]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArticles, parseFrontMatter } from '../src/lib/content.mjs';
import { CATEGORIES } from '../src/config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');
const articles = loadArticles(path.join(ROOT, 'content'));
const errors = [];
const warns = [];
const E = (a, m) => errors.push(`${a.cat}/${a.slug}: ${m}`);
const W = (a, m) => warns.push(`${a.cat}/${a.slug}: ${m}`);

const routes = new Set(articles.map((a) => `${a.cat}/${a.slug}`));
const extraRoutes = new Set(['oracle', 'sources', 'infographics', 'glossary', 'users/personas', 'users/journeys', 'competitors/directory', 'competitors/feature-heatmap', 'finance/data-explorer', 'countries/data-explorer', 'regulations/data-tables', 'design/app-store-data', 'start/top-hidden-insights', 'start/confidence-ledger', 'start/video-overview', 'start/whats-new', 'infographics/index', 'ai/chat', 'ai/connect', 'ai/knowledge', 'ai/reports', 'ai/plug-in', 'radar/sources', 'radar/briefs']);
for (const c of Object.keys(CATEGORIES)) extraRoutes.add(c);
// Pages generated from data: lending tools and tables, one acronym page per entry, one page per persona.
for (const r of ['calculators', 'journeys', 'tracker', 'rates-and-benchmarks', 'fees-and-taxes-explorer', 'lenders-and-schemes', 'country-comparison', 'persona-loan-matrix', 'data-downloads']) extraRoutes.add(`lending/${r}`);
// Information-architecture pages generated from data: explorer, persona lenses, prototype library, one viewer per journey.
for (const r of ['explorer', 'personas', 'prototypes']) extraRoutes.add(`ia/${r}`);
{
  const dd = path.join(ROOT, 'data');
  const readAll = (re) => (fs.existsSync(dd) ? fs.readdirSync(dd).filter((f) => re.test(f)) : []);
  for (const f of readAll(/^acronyms.*\.json$/)) {
    try {
      for (const e of JSON.parse(fs.readFileSync(path.join(dd, f), 'utf8')).entries || []) if (e.slug) extraRoutes.add(`acronyms/${e.slug}`);
    } catch (e) {}
  }
  try {
    for (const p of JSON.parse(fs.readFileSync(path.join(dd, 'personas.json'), 'utf8')).personas || []) if (p.id) { extraRoutes.add(`users/personas/${p.id}`); extraRoutes.add(`ia/persona/${p.id}`); }
  } catch (e) {}
  try {
    for (const j of JSON.parse(fs.readFileSync(path.join(dd, 'journeys.json'), 'utf8')).journeys || []) if (j.id) extraRoutes.add(`ia/prototype/${j.id}`);
    for (const f of readAll(/^lending-journeys-[A-Z]{2}\.json$/)) {
      const d = JSON.parse(fs.readFileSync(path.join(dd, f), 'utf8'));
      for (const j of Array.isArray(d) ? d : d.journeys || []) if (j.id) extraRoutes.add(`ia/prototype/${j.id}`);
    }
  } catch (e) {}
}

for (const a of articles) {
  const raw = a.raw;
  const id = `${a.cat}/${a.slug}`;
  if (!CATEGORIES[a.cat]) E(a, `unknown category ${a.cat}`);
  if (!a.title) E(a, 'missing title');
  if (!a.summary) E(a, 'missing summary');
  else if (a.summary.length > 240) W(a, `summary is ${a.summary.length} characters (max about 220)`);
  if (!['high', 'medium', 'low'].includes(a.confidence)) W(a, 'confidence missing or not high|medium|low');
  if (!a.asOf) W(a, 'asOf missing');
  {
    const fm = parseFrontMatter(fs.readFileSync(a.file, 'utf8')).meta;
    if (fm.updated !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(fm.updated))) E(a, `updated must be YYYY-MM-DD, got "${fm.updated}"`);
  }
  const titles = a.sections.map((s) => s.title.toLowerCase());
  if (a.sections[0] && a.sections[0].kind !== 'tldr') W(a, 'first section is not "In one minute"');
  if (!titles.includes('questions this page answers')) W(a, 'no "Questions this page answers" section');
  else {
    const n = (a.sections.find((s) => s.kind === 'questions') || {}).questions.length;
    if (n < 4) W(a, `only ${n} questions listed`);
  }
  if (a.cat !== 'start' && a.sources.length === 0) E(a, 'no sources');
  for (const s of a.sources) {
    if (s.defined === false) E(a, `citation [^${s.id}] has no definition`);
    else if (!s.url) W(a, `source ${s.n} has no URL`);
    if (/example\.invalid|localhost|127\.0\.0\.1/.test(s.url || '')) E(a, `placeholder URL in source ${s.n}`);
    if (s.unreferenced) W(a, `source ${s.id} defined but never cited`);
  }
  if (/\bTODO\b|\bTBD\b|@@NEXT@@|lorem ipsum/i.test(raw)) E(a, 'placeholder text found (TODO/TBD/@@NEXT@@/lorem)');
  if (/<(div|span|table|img|script|style)\b/i.test(raw.replace(/<span class="sev [^"]*">[^<]*<\/span>/g, ''))) W(a, 'raw HTML in markdown');
  if (a.words < 350) W(a, `short page (${a.words} words)`);
  for (const m of raw.matchAll(/\]\((\/[^)\s#]*)(#[^)]*)?\)/g)) {
    const p = m[1].replace(/^\//, '').replace(/\/$/, '');
    if (!routes.has(p) && !extraRoutes.has(p)) (strict ? errors : warns).push(`${id}: link to unknown page /${p}`);
  }
  const h2s = a.sections.length;
  if (h2s < 4) W(a, `only ${h2s} sections`);
}

// Data files
const dataDir = path.join(ROOT, 'data');
const dataFiles = fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')) : [];
for (const f of dataFiles) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
    if (f === 'glossary.json') {
      const slugs = new Set();
      for (const t of j.terms) {
        if (slugs.has(t.slug)) errors.push(`glossary: duplicate slug ${t.slug}`);
        slugs.add(t.slug);
      }
      const names = new Set(j.terms.map((t) => t.term.toLowerCase()));
      let bad = 0;
      for (const t of j.terms) for (const r of t.related || []) if (!names.has(String(r).toLowerCase())) bad++;
      if (bad) warns.push(`glossary: ${bad} related terms do not exist`);
    }
    if (f === 'personas.json') {
      const ids = new Set(j.personas.map((p) => p.id));
      const imgDir = path.join(ROOT, 'assets/images/personas');
      for (const p of j.personas) if (!fs.existsSync(path.join(imgDir, `${p.id}.jpg`))) warns.push(`personas: no portrait for ${p.id}`);
      const jj = JSON.parse(fs.readFileSync(path.join(dataDir, 'journeys.json'), 'utf8'));
      for (const x of jj.journeys) if (!ids.has(x.personaId)) warns.push(`journeys: ${x.id} references unknown persona ${x.personaId}`);
    }
  } catch (e) {
    errors.push(`data/${f}: invalid JSON — ${e.message.slice(0, 90)}`);
  }
}

// Report
const byCat = {};
for (const a of articles) byCat[a.cat] = (byCat[a.cat] || 0) + 1;
console.log(`Checked ${articles.length} articles (${Object.entries(byCat).map(([k, v]) => `${k} ${v}`).join(', ')}) and ${dataFiles.length} data files.`);
const sev = [['ERRORS', errors], ['WARNINGS', warns]];
for (const [label, list] of sev) {
  console.log(`\n${label}: ${list.length}`);
  for (const l of list.slice(0, 60)) console.log('  - ' + l);
  if (list.length > 60) console.log(`  … ${list.length - 60} more`);
}
process.exit(errors.length ? 1 : strict && warns.length ? 1 : 0);
