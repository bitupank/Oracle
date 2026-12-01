// Validates the acronym datasets that drive the Acronyms section.
//   node tools/check-acronyms.mjs                    -> checks every data/acronyms*.json and cross-references across them
//   node tools/check-acronyms.mjs data/acronyms-core.json
//   node tools/check-acronyms.mjs --strict           -> unresolved cross-references become errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KINDS = ['acronym', 'initialism', 'abbreviation', 'shorthand', 'local-term', 'brand', 'ticker'];
const DOMAINS = ['property', 'lending', 'regulation', 'tax', 'legal', 'finance', 'markets', 'company', 'portal-business', 'product-tech', 'design-ux', 'data-ai', 'general'];
const COUNTRIES = ['SG', 'MY', 'TH', 'VN', 'ID', 'GLOBAL'];
const STRICT = process.argv.includes('--strict');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));

let errors = 0;
let warnings = 0;
const err = (p, m) => {
  errors++;
  console.log(`  ERROR ${p}: ${m}`);
};
const warn = (p, m) => {
  warnings++;
  console.log(`  warn  ${p}: ${m}`);
};
const isStr = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;

const files = args.length ? args : fs.readdirSync(path.join(ROOT, 'data')).filter((f) => /^acronyms.*\.json$/.test(f)).map((f) => path.join('data', f));
if (!files.length) {
  console.log('No acronym data files yet.');
  process.exit(0);
}

const all = [];
for (const f of files) {
  const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
  console.log(path.relative(ROOT, abs));
  let d;
  try {
    d = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    err('(file)', `invalid JSON: ${e.message}`);
    continue;
  }
  if (!/^\d{4}-\d{2}$/.test(d.asOf || '')) err('asOf', 'must be YYYY-MM');
  if (!Array.isArray(d.entries)) {
    err('entries', 'array required');
    continue;
  }
  d.entries.forEach((e, i) => {
    const p = `entries[${i}]${e && e.slug ? ` (${e.slug})` : ''}`;
    if (!e || typeof e !== 'object') return err(p, 'must be an object');
    all.push({ ...e, __file: path.basename(abs), __p: p });
    if (!isStr(e.acronym) || e.acronym.length > 24) err(`${p}.acronym`, 'required, at most 24 characters');
    if (!isStr(e.slug) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug)) err(`${p}.slug`, 'lowercase letters, digits and hyphens only');
    if (!isStr(e.expansion, 3)) err(`${p}.expansion`, 'required (what the letters stand for, in full)');
    if (!KINDS.includes(e.kind)) err(`${p}.kind`, `one of ${KINDS.join('|')}`);
    if (!Array.isArray(e.domains) || !e.domains.length || !e.domains.every((x) => DOMAINS.includes(x))) err(`${p}.domains`, `non-empty array of ${DOMAINS.join('|')}`);
    if (!Array.isArray(e.countries) || !e.countries.length || !e.countries.every((x) => COUNTRIES.includes(x))) err(`${p}.countries`, `non-empty array of ${COUNTRIES.join('|')}`);
    if (!isStr(e.plain, 20)) err(`${p}.plain`, 'required plain-language meaning (at least 20 characters)');
    if (!isStr(e.inContext, 15)) err(`${p}.inContext`, 'required: a sentence or mini-scenario showing it in use');
    if (!isStr(e.whyItMatters, 15)) err(`${p}.whyItMatters`, 'required');
    for (const k of ['formula', 'example', 'localName']) if (e[k] !== undefined && !isStr(e[k])) err(`${p}.${k}`, 'must be a non-empty string when present');
    for (const k of ['confusedWith', 'related', 'pages']) if (e[k] !== undefined && !(Array.isArray(e[k]) && e[k].every((x) => isStr(x)))) err(`${p}.${k}`, 'must be an array of strings');
    if (e.source !== undefined) {
      const s = e.source;
      if (!s || typeof s !== 'object') err(`${p}.source`, 'must be an object');
      else {
        for (const k of ['title', 'publisher', 'url', 'date']) if (!isStr(s[k])) err(`${p}.source.${k}`, 'required');
        if (isStr(s.url) && !/^https?:\/\/[^\s]+\.[^\s]+/.test(s.url)) err(`${p}.source.url`, `invalid URL: ${s.url}`);
      }
    } else if (e.domains && e.domains.some((x) => ['regulation', 'tax', 'legal', 'lending'].includes(x)) && ['acronym', 'initialism', 'local-term'].includes(e.kind)) {
      warn(`${p}.source`, 'regulatory, tax, legal and lending entries should cite an official or reputable source');
    }
  });
}

const bySlug = new Map();
for (const e of all) {
  if (bySlug.has(e.slug)) err(e.__p, `duplicate slug "${e.slug}" (also in ${bySlug.get(e.slug).__file})`);
  else bySlug.set(e.slug, e);
}
const ref = STRICT ? err : warn;
for (const e of all)
  for (const k of ['confusedWith', 'related'])
    for (const r of e[k] || []) if (!bySlug.has(r)) ref(`${e.__p}.${k}`, `"${r}" is not an acronym slug in the loaded files`);

const groups = new Map();
for (const e of all) {
  const key = String(e.acronym).toLowerCase();
  groups.set(key, [...(groups.get(key) || []), e]);
}
for (const [k, list] of groups) if (list.length > 1 && list.some((e) => !/-/.test(e.slug) )) warn(`"${k}"`, `${list.length} entries share these letters; give each a distinctive slug (e.g. ltv-loan-to-value, ltv-lifetime-value): ${list.map((e) => e.slug).join(', ')}`);

console.log(`\n${all.length} entries in ${files.length} file(s); ${groups.size} distinct spellings; ${[...groups.values()].filter((l) => l.length > 1).length} homonyms.`);
console.log(`${errors} error(s), ${warnings} warning(s).`);
process.exit(errors ? 1 : 0);
