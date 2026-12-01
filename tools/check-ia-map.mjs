// Validates an evidence-to-model mapping written by a research agent.
//   node tools/check-ia-map.mjs data/ia-map/ia-sg.json [more.json ...]
// The mapping ties raw evidence (data/ia-evidence/<agent>.json) to node ids in data/ia-model.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const model = JSON.parse(fs.readFileSync(path.join(root, 'data/ia-model.json'), 'utf8'));
const files = process.argv.slice(2);
if (!files.length) {
  console.log('usage: node tools/check-ia-map.mjs <map.json> [...]');
  process.exit(0);
}
const MEDIA = new Set(['web', 'mweb', 'app', 'aapp', 'aweb', 'msg', 'int']);
const KINDS = new Set(['area', 'page', 'module', 'flow', 'overlay', 'action']);
const ZONES = new Set(model.zones.map((z) => z.id));
const BRANDS = new Set(['pg-sg', 'pg-my', 'ip-my', 'dd-th', 'bds-vn', 'agentnet-sg', 'agentnet-my', 'agentnet-th', 'agentnet-vn', 'dev-sg', 'dev-my', 'dev-th', 'dev-vn', 'ip-pro-my', 'cg-sg']);
const modelIds = new Set(model.nodes.map((n) => n.id));
// Nodes added by other researchers' map files; the build merges every newNodes list before applying brand entries.
const otherNew = new Map();
const mapDir = path.join(root, 'data/ia-map');
if (fs.existsSync(mapDir)) {
  for (const f of fs.readdirSync(mapDir).filter((x) => x.endsWith('.json'))) {
    try { for (const n of JSON.parse(fs.readFileSync(path.join(mapDir, f), 'utf8')).newNodes || []) if (!otherNew.has(n.id)) otherNew.set(n.id, f); } catch { /* a map still being written */ }
  }
}
let errors = 0, warnings = 0;
const err = (f, m) => { errors++; console.log(`ERROR ${f}: ${m}`); };
const warn = (f, m) => { warnings++; console.log(`warn  ${f}: ${m}`); };
const stat = /^[oriaup-]{7}$/;

for (const file of files) {
  const base = path.basename(file);
  let map;
  try { map = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { err(base, 'invalid JSON: ' + e.message); continue; }
  if (!map.agent) err(base, 'missing agent');
  if (!BRANDS.has(map.brand) && !Array.isArray(map.brands)) err(base, `brand "${map.brand}" not allowed (or give "brands": [...])`);
  const evFile = path.join(root, 'data/ia-evidence', `${map.agent}.json`);
  const ev = fs.existsSync(evFile) ? JSON.parse(fs.readFileSync(evFile, 'utf8')) : null;
  if (!ev) err(base, `no evidence file at data/ia-evidence/${map.agent}.json`);
  const evIds = new Set();
  const ptIds = new Set();
  if (ev) {
    for (const k of ['captures', 'navigation', 'pageTypes', 'flows', 'findings']) for (const x of ev[k] || []) evIds.add(x.id);
    for (const p of ev.pageTypes || []) ptIds.add(p.id);
  }
  const newIds = new Set((map.newNodes || []).map((n) => n.id));
  const known = (id) => modelIds.has(id) || newIds.has(id) || (otherNew.has(id) && otherNew.get(id) !== base);
  const checkEv = (where, arr) => {
    if (!Array.isArray(arr)) return;
    for (const id of arr) if (ev && !evIds.has(id)) err(base, `${where}: evidence id "${id}" is not in your evidence file`);
  };
  const seen = new Set();
  for (const n of map.nodes || []) {
    if (!known(n.id)) err(base, `nodes: unknown node id "${n.id}"`);
    const key = `${n.id}|${n.brand || map.brand}`;
    if (seen.has(key)) err(base, `nodes: duplicate entry ${key}`);
    seen.add(key);
    if (n.brand && !BRANDS.has(n.brand)) err(base, `nodes ${n.id}: brand "${n.brand}" not allowed`);
    if (n.m !== undefined && !stat.test(n.m)) err(base, `nodes ${n.id}: m "${n.m}" must be 7 chars of o r i a u p -`);
    if (n.route !== undefined && !/^(\/|https?:)/.test(n.route)) err(base, `nodes ${n.id}: route should start with / or http`);
    if (n.mods && (!Array.isArray(n.mods) || n.mods.length > 16 || n.mods.some((x) => typeof x !== 'string' || x.length > 200))) err(base, `nodes ${n.id}: mods must be up to 16 strings of 200 chars`);
    if (n.note && n.note.length > 300) err(base, `nodes ${n.id}: note over 300 chars`);
    if (n.c && !/^[hml]$/.test(n.c)) err(base, `nodes ${n.id}: c must be h, m or l`);
    if (n.lab) for (const k of Object.keys(n.lab)) if (!MEDIA.has(k)) err(base, `nodes ${n.id}: lab key "${k}" is not a medium id`);
    if (!n.ev || !n.ev.length) warn(base, `nodes ${n.id}: no evidence ids`);
    checkEv(`nodes ${n.id}`, n.ev);
  }
  for (const n of map.newNodes || []) {
    if (modelIds.has(n.id)) err(base, `newNodes: "${n.id}" already exists in the model`);
    else if (otherNew.has(n.id) && otherNew.get(n.id) !== base) warn(base, `newNodes: "${n.id}" was already added by ${otherNew.get(n.id)}; drop it here and reuse the id`);
    if (n.brand && !BRANDS.has(n.brand)) err(base, `newNodes ${n.id}: brand "${n.brand}" not allowed`);
    if (!/^[a-z0-9]+(\.[a-z0-9-]+)*$/.test(n.id)) err(base, `newNodes: bad id "${n.id}" (lowercase dotted path)`);
    if (!known(n.p) && n.p !== '') err(base, `newNodes ${n.id}: unknown parent "${n.p}"`);
    if (!ZONES.has(n.z)) err(base, `newNodes ${n.id}: zone "${n.z}" invalid`);
    if (!KINDS.has(n.k)) err(base, `newNodes ${n.id}: kind "${n.k}" invalid`);
    if (!stat.test(n.m || '')) err(base, `newNodes ${n.id}: m invalid`);
    if (!n.s || n.s.length > 240) err(base, `newNodes ${n.id}: s required, 240 chars max`);
    if (!n.l) err(base, `newNodes ${n.id}: l required`);
    checkEv(`newNodes ${n.id}`, n.ev);
  }
  for (const c of map.changes || []) {
    if (!known(c.id)) err(base, `changes: unknown node "${c.id}"`);
    if (!['s', 'm', 'l', 'k', 'c'].includes(c.field)) err(base, `changes ${c.id}: field must be s, m, l, k or c`);
    if (c.field === 'm' && !stat.test(c.value)) err(base, `changes ${c.id}: m value invalid`);
    if (!c.why) err(base, `changes ${c.id}: why is required`);
  }
  for (const [pt, node] of Object.entries(map.pageTypeMap || {})) {
    if (ev && !ptIds.has(pt)) err(base, `pageTypeMap: "${pt}" is not a pageType id in your evidence`);
    if (!known(node)) err(base, `pageTypeMap ${pt}: unknown node "${node}"`);
  }
  for (const nv of map.navigation || []) {
    if (!MEDIA.has(nv.medium)) err(base, `navigation: medium "${nv.medium}" invalid`);
    if (!nv.title || !Array.isArray(nv.items)) err(base, 'navigation: needs title and items');
    const walk = (items) => items.forEach((it) => {
      if (!it.label) err(base, 'navigation item without label');
      if (it.to && !known(it.to)) err(base, `navigation item "${it.label}": unknown node "${it.to}"`);
      if (it.kids) walk(it.kids);
    });
    walk(nv.items || []);
    checkEv(`navigation ${nv.title}`, nv.ev);
  }
  const mapped = new Set((map.nodes || []).map((n) => n.id));
  const brandNodes = model.nodes.filter((n) => !/^[-]{7}$/.test(n.m));
  console.log(`${base}: ${map.nodes?.length || 0} node entries, ${map.newNodes?.length || 0} new nodes, ${map.changes?.length || 0} changes, ${Object.keys(map.pageTypeMap || {}).length} page-type links, ${map.navigation?.length || 0} navigation models, ${mapped.size}/${brandNodes.length} model nodes covered`);
}
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
