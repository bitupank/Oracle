// Validates the update changelogs in data/updates/*.json (the source of the "What's new" page).
//   node tools/check-updates.mjs [file ...]
// Exit code 1 when hard errors exist.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArticles, parseFrontMatter } from '../src/lib/content.mjs';
import { CATEGORIES } from '../src/config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'data/updates');
const BASELINE = '2026-11-03';

const KINDS = ['new', 'update', 'correction'];
const AREAS = ['regulation', 'lending-rates', 'lending-rules', 'market', 'company', 'finance', 'product', 'people', 'sales', 'marketing', 'operations', 'engineering', 'design', 'competitor', 'other'];
const COUNTRIES = ['SG', 'MY', 'TH', 'VN', 'ID', 'ALL'];
const CONF = ['high', 'medium', 'low'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const articles = loadArticles(path.join(ROOT, 'content'));
const byRoute = new Map(articles.map((a) => [`${a.cat}/${a.slug}`, a]));
const generated = new Set([
  'lending/calculators', 'lending/journeys', 'lending/tracker', 'lending/rates-and-benchmarks', 'lending/fees-and-taxes-explorer', 'lending/lenders-and-schemes',
  'lending/country-comparison', 'lending/persona-loan-matrix', 'lending/data-downloads', 'competitors/directory', 'competitors/feature-heatmap', 'finance/data-explorer',
  'countries/data-explorer', 'regulations/data-tables', 'design/app-store-data', 'users/personas', 'users/journeys', 'infographics/index', 'glossary', 'sources', 'oracle',
  'ia/explorer', 'ia/personas', 'ia/prototypes',
  'ai/chat', 'ai/connect', 'ai/knowledge', 'ai/reports', 'ai/plug-in', 'radar/sources', 'radar/briefs',
  ...Object.keys(CATEGORIES),
]);

const errors = [];
const warns = [];
const files = process.argv.slice(2).length
  ? process.argv.slice(2).map((f) => path.resolve(f))
  : fs.existsSync(DIR)
    ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(DIR, f))
    : [];

const ids = new Map();
let entryCount = 0;

const isSource = (s) => s && typeof s === 'object' && typeof s.url === 'string' && /^https?:\/\/\S+$/.test(s.url) && !/example\.invalid|localhost|127\.0\.0\.1/.test(s.url) && typeof s.title === 'string' && s.title.trim();
const str = (v) => (typeof v === 'string' ? v.trim() : '');

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const E = (m) => errors.push(`${rel}: ${m}`);
  const W = (m) => warns.push(`${rel}: ${m}`);
  let j;
  try {
    j = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    E(`invalid JSON: ${e.message.slice(0, 100)}`);
    continue;
  }
  if (!ISO.test(str(j.batch))) E('batch must be a YYYY-MM-DD date');
  if (!str(j.agent)) E('agent is missing');
  if (!str(j.scope)) W('scope is missing');
  if (!Array.isArray(j.entries)) {
    E('entries must be an array');
    continue;
  }
  j.entries.forEach((e, i) => {
    const at = `entries[${i}]${e && e.id ? ` (${e.id})` : ''}`;
    entryCount++;
    if (!e || typeof e !== 'object') return E(`${at}: not an object`);
    if (!/^[a-z0-9][a-z0-9-]{3,80}$/.test(str(e.id))) E(`${at}: id must be kebab-case, 4 to 81 characters`);
    else if (ids.has(e.id)) E(`${at}: id also used in ${ids.get(e.id)}`);
    else ids.set(e.id, rel);
    if (!KINDS.includes(e.kind)) E(`${at}: kind must be one of ${KINDS.join(', ')}`);
    if (!AREAS.includes(e.area)) E(`${at}: area must be one of ${AREAS.join(', ')}`);
    if (!Array.isArray(e.countries) || e.countries.some((c) => !COUNTRIES.includes(c))) E(`${at}: countries must be an array of ${COUNTRIES.join(', ')} (empty for group-wide items)`);
    if (!ISO.test(str(e.date))) E(`${at}: date must be YYYY-MM-DD`);
    else if (e.kind === 'new' && e.date < BASELINE) E(`${at}: kind "new" needs a date on or after ${BASELINE}; use "update" or "correction" for older facts`);
    else if (ISO.test(str(j.batch)) && e.date > j.batch) E(`${at}: date is after the batch date`);
    const title = str(e.title);
    if (!title) E(`${at}: title is missing`);
    else if (title.length > 110) E(`${at}: title is ${title.length} characters (max 110)`);
    const plain = str(e.plain);
    if (!plain) E(`${at}: plain is missing`);
    else if (plain.length > 450) E(`${at}: plain is ${plain.length} characters (max 450)`);
    const why = str(e.why);
    if (!why) E(`${at}: why is missing`);
    else if (why.length > 320) E(`${at}: why is ${why.length} characters (max 320)`);
    if (!Array.isArray(e.pages) || !e.pages.length) E(`${at}: pages must list at least one page you changed because of this entry`);
    else {
      for (const p of e.pages) {
        const route = String(p).replace(/^\//, '').replace(/\.html$/, '');
        const a = byRoute.get(route);
        if (!a && !generated.has(route)) E(`${at}: unknown page "${p}" (use category/slug, for example lending/indonesia-lending-rules-and-ratios)`);
        else if (a) {
          const fm = parseFrontMatter(fs.readFileSync(a.file, 'utf8')).meta;
          if (!fm.updated || String(fm.updated) < j.batch) W(`${at}: page ${route} is not marked "updated: ${j.batch}" (or later) in its front matter`);
        }
      }
    }
    if (!Array.isArray(e.sources) || !e.sources.length) E(`${at}: at least one source is required`);
    else e.sources.forEach((s, k) => !isSource(s) && E(`${at}: sources[${k}] needs title, publisher, url (http/https) and date`));
    if (!CONF.includes(e.confidence)) E(`${at}: confidence must be one of ${CONF.join(', ')}`);
    if (e.kind === 'new' && /\b(inference|estimate)\b/i.test(plain)) W(`${at}: keep plain to facts; put your reading in "why" and label it Inference`);
  });
  for (const [k, u] of (j.unchanged || []).entries()) {
    if (!str(u.item)) E(`unchanged[${k}]: item is missing`);
    if (!ISO.test(str(u.checked))) E(`unchanged[${k}]: checked must be YYYY-MM-DD`);
    if (!isSource(u.source)) E(`unchanged[${k}]: source needs title, publisher, url and date`);
  }
  for (const [k, n] of (j.notConfirmed || []).entries()) {
    if (!str(n.item) || !str(n.why)) E(`notConfirmed[${k}]: item and why are required`);
  }
  for (const [k, f] of (j.followUps || []).entries()) {
    if (!str(f.page) || !str(f.what)) E(`followUps[${k}]: page and what are required`);
  }
  if (!j.entries.length && !(j.unchanged || []).length) W('no entries and nothing listed as unchanged');
}

if (!files.length) warns.push('no changelog files found in data/updates');
console.log(`Checked ${files.length} changelog file(s) with ${entryCount} entries.`);
if (warns.length) console.log(`\nWARNINGS: ${warns.length}\n${warns.map((w) => `  - ${w}`).join('\n')}`);
console.log(`\nERRORS: ${errors.length}`);
if (errors.length) console.log(errors.map((e) => `  - ${e}`).join('\n'));
process.exit(errors.length ? 1 : 0);
