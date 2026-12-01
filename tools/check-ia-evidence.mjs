// Validates the research files that feed the information-architecture (IA) section.
//   node tools/check-ia-evidence.mjs                          -> every data/ia-evidence/*.json
//   node tools/check-ia-evidence.mjs data/ia-evidence/ia-sg.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'data/ia-evidence');
const BRANDS = ['pg-sg', 'pg-my', 'ip-my', 'dd-th', 'bds-vn', 'cg-sg', 'agentnet-sg', 'agentnet-my', 'agentnet-th', 'agentnet-vn', 'ipro-my', 'group', 'other'];
const MEDIUMS = ['web', 'mweb', 'ios', 'android', 'agent-app-ios', 'agent-app-android', 'agent-web', 'help', 'other'];
const READ_VIA = ['wayback-html', 'wayback-text', 'itunes-api', 'store-listing', 'help-centre', 'company-page', 'press', 'search-extract', 'screenshot', 'oracle-page', 'other'];
const COMPONENTS = ['mega-menu', 'header', 'footer', 'tab-bar', 'drawer', 'account-menu', 'login-modal', 'notification-panel', 'breadcrumb', 'bottom-bar', 'toolbar', 'sitemap', 'other'];
const KINDS = ['hub', 'search', 'list', 'detail', 'directory', 'profile', 'form', 'tool', 'content', 'account', 'modal', 'flow-step', 'dashboard', 'settings', 'help', 'legal', 'other'];
const STATUS = ['observed', 'reported', 'inferred', 'absent', 'unknown'];
const CONF = ['high', 'medium', 'low'];

let errors = 0;
let warnings = 0;
const err = (f, p, m) => {
  errors++;
  console.log(`  ERROR ${p}: ${m}`);
};
const warn = (f, p, m) => {
  warnings++;
  console.log(`  warn  ${p}: ${m}`);
};
const isStr = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?/.test(v);

const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => path.join('data/ia-evidence', f)) : [];
if (!files.length) {
  console.log('No IA evidence files yet.');
  process.exit(0);
}

for (const f of files) {
  const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
  console.log(path.relative(ROOT, abs));
  let d;
  try {
    d = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    err(f, '(file)', `invalid JSON: ${e.message}`);
    continue;
  }
  if (!isStr(d.agent)) err(f, 'agent', 'required');
  if (!isDate(d.asOf)) err(f, 'asOf', 'YYYY-MM-DD required');
  if (!isStr(d.scope, 10)) err(f, 'scope', 'required: what this file covers');
  for (const k of ['captures', 'navigation', 'pageTypes', 'flows', 'findings', 'notConfirmed']) if (!Array.isArray(d[k])) err(f, k, 'array required (may be empty)');

  const capIds = new Set();
  (d.captures || []).forEach((c, i) => {
    const p = `captures[${i}]${c && c.id ? ` (${c.id})` : ''}`;
    if (!c || typeof c !== 'object') return err(f, p, 'must be an object');
    if (!isStr(c.id) || !/^[a-z0-9][a-z0-9-]*$/.test(c.id)) err(f, `${p}.id`, 'lowercase letters, digits and hyphens');
    if (capIds.has(c.id)) err(f, `${p}.id`, 'duplicate id');
    capIds.add(c.id);
    if (!BRANDS.includes(c.brand)) err(f, `${p}.brand`, `one of ${BRANDS.join('|')}`);
    if (!MEDIUMS.includes(c.medium)) err(f, `${p}.medium`, `one of ${MEDIUMS.join('|')}`);
    if (!isStr(c.title)) err(f, `${p}.title`, 'required');
    if (!isStr(c.publisher)) err(f, `${p}.publisher`, 'required');
    if (!isStr(c.url) || !/^https?:\/\/[^\s]+\.[^\s]+/.test(c.url)) err(f, `${p}.url`, 'valid http(s) URL required');
    if (!isDate(c.date)) err(f, `${p}.date`, 'YYYY-MM or YYYY-MM-DD');
    if (!READ_VIA.includes(c.readVia)) err(f, `${p}.readVia`, `one of ${READ_VIA.join('|')}`);
  });

  const refs = (ids, p) => {
    if (!Array.isArray(ids) || !ids.length) return warn(f, p, 'cite at least one capture id');
    for (const id of ids) if (!capIds.has(id)) err(f, p, `unknown capture id "${id}"`);
  };
  const conf = (v, p) => {
    if (!CONF.includes(v)) err(f, p, `one of ${CONF.join('|')}`);
  };

  const walk = (items, p, depth = 0) => {
    if (!Array.isArray(items)) return err(f, p, 'items must be an array');
    items.forEach((it, i) => {
      const q = `${p}[${i}]`;
      if (!it || typeof it !== 'object') return err(f, q, 'must be an object');
      if (!isStr(it.label)) err(f, `${q}.label`, 'required (exact label as shown)');
      if (it.children !== undefined) {
        if (depth >= 5) warn(f, q, 'very deep nesting');
        walk(it.children, `${q}.children`, depth + 1);
      }
    });
  };

  const navIds = new Set();
  (d.navigation || []).forEach((n, i) => {
    const p = `navigation[${i}]${n && n.id ? ` (${n.id})` : ''}`;
    if (!n || typeof n !== 'object') return err(f, p, 'must be an object');
    if (!isStr(n.id)) err(f, `${p}.id`, 'required');
    if (navIds.has(n.id)) err(f, `${p}.id`, 'duplicate id');
    navIds.add(n.id);
    if (!BRANDS.includes(n.brand)) err(f, `${p}.brand`, `one of ${BRANDS.join('|')}`);
    if (!MEDIUMS.includes(n.medium)) err(f, `${p}.medium`, `one of ${MEDIUMS.join('|')}`);
    if (!COMPONENTS.includes(n.component)) err(f, `${p}.component`, `one of ${COMPONENTS.join('|')}`);
    refs(n.captureIds, `${p}.captureIds`);
    walk(n.items, `${p}.items`);
    conf(n.confidence, `${p}.confidence`);
  });

  const ptIds = new Set();
  (d.pageTypes || []).forEach((t, i) => {
    const p = `pageTypes[${i}]${t && t.id ? ` (${t.id})` : ''}`;
    if (!t || typeof t !== 'object') return err(f, p, 'must be an object');
    if (!isStr(t.id)) err(f, `${p}.id`, 'required');
    if (ptIds.has(t.id)) err(f, `${p}.id`, 'duplicate id');
    ptIds.add(t.id);
    if (!BRANDS.includes(t.brand)) err(f, `${p}.brand`, `one of ${BRANDS.join('|')}`);
    if (!isStr(t.label)) err(f, `${p}.label`, 'required');
    if (!KINDS.includes(t.kind)) err(f, `${p}.kind`, `one of ${KINDS.join('|')}`);
    if (!t.mediums || typeof t.mediums !== 'object') err(f, `${p}.mediums`, 'object of medium -> status required');
    else
      for (const [m, s] of Object.entries(t.mediums)) {
        if (!MEDIUMS.includes(m)) err(f, `${p}.mediums.${m}`, `unknown medium; use ${MEDIUMS.join('|')}`);
        if (!STATUS.includes(s)) err(f, `${p}.mediums.${m}`, `status one of ${STATUS.join('|')}`);
      }
    for (const k of ['modules', 'filters', 'actions', 'entryPoints', 'exits']) if (t[k] !== undefined && !(Array.isArray(t[k]) && t[k].every((x) => isStr(x)))) err(f, `${p}.${k}`, 'array of strings');
    if (!Array.isArray(t.modules) || !t.modules.length) warn(f, `${p}.modules`, 'list the modules in page order');
    refs(t.captureIds, `${p}.captureIds`);
    conf(t.confidence, `${p}.confidence`);
  });

  (d.flows || []).forEach((fl, i) => {
    const p = `flows[${i}]${fl && fl.id ? ` (${fl.id})` : ''}`;
    if (!fl || typeof fl !== 'object') return err(f, p, 'must be an object');
    if (!isStr(fl.id)) err(f, `${p}.id`, 'required');
    if (!BRANDS.includes(fl.brand)) err(f, `${p}.brand`, `one of ${BRANDS.join('|')}`);
    if (!MEDIUMS.includes(fl.medium)) err(f, `${p}.medium`, `one of ${MEDIUMS.join('|')}`);
    if (!isStr(fl.label)) err(f, `${p}.label`, 'required');
    if (!Array.isArray(fl.steps) || fl.steps.length < 2) err(f, `${p}.steps`, 'at least 2 steps');
    else
      fl.steps.forEach((s, j) => {
        if (!s || !isStr(s.screen)) err(f, `${p}.steps[${j}].screen`, 'required');
        if (s && s.ui !== undefined && !(Array.isArray(s.ui) && s.ui.every((x) => isStr(x)))) err(f, `${p}.steps[${j}].ui`, 'array of strings');
      });
    refs(fl.captureIds, `${p}.captureIds`);
    conf(fl.confidence, `${p}.confidence`);
  });

  (d.findings || []).forEach((x, i) => {
    const p = `findings[${i}]`;
    if (!x || !isStr(x.text, 15)) err(f, `${p}.text`, 'required');
    if (x && !['observation', 'inference', 'gap'].includes(x.type)) err(f, `${p}.type`, 'observation|inference|gap');
    if (x && x.captureIds) refs(x.captureIds, `${p}.captureIds`);
    else if (x && x.type === 'observation') warn(f, p, 'an observation should cite a capture');
  });
  (d.notConfirmed || []).forEach((x, i) => {
    if (!x || !isStr(x.item) || !isStr(x.why)) err(f, `notConfirmed[${i}]`, 'item and why required');
  });
  console.log(`  ${capIds.size} captures · ${(d.navigation || []).length} navigation blocks · ${(d.pageTypes || []).length} page types · ${(d.flows || []).length} flows · ${(d.findings || []).length} findings`);
}

console.log(`\n${errors} error(s), ${warnings} warning(s).`);
process.exit(errors ? 1 : 0);
