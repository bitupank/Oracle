// QA for the prototype library: builds every journey, renders every step in all three formats and reports problems.
//   node tools/check-proto.mjs            -> summary and problems
//   node tools/check-proto.mjs --verbose  -> also lists every prototype
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProto } from '../src/lib/proto-bundle.mjs';
import { buildIaModel, BRANDS } from '../src/lib/ia.mjs';
import { buildPersonaPrototypes, buildLoanPrototypes } from '../src/lib/proto-flows.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.ORACLE_DATA_DIR || path.join(ROOT, 'data');
const verbose = process.argv.includes('--verbose');
const readJ = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));

const P = loadProto(path.join(ROOT, 'src'));
const model = buildIaModel(dataDir);
const brandsById = Object.fromEntries(BRANDS.map((b) => [b.id, b]));
const journeys = readJ('journeys.json');
const lending = {};
for (const f of fs.readdirSync(dataDir).filter((x) => /^lending-journeys-[A-Z]{2}\.json$/.test(x))) lending[f.match(/-([A-Z]{2})\.json$/)[1]] = readJ(f);
const personas = readJ('personas.json');
const personaIds = new Set((Array.isArray(personas) ? personas : personas.personas || []).map((p) => p.id));

const protos = [...buildPersonaPrototypes({ model, journeys, brandsById }), ...buildLoanPrototypes({ model, lendingJourneys: lending, brandsById })];
let steps = 0, renders = 0, problems = 0;
const issue = (id, msg) => { problems++; console.log(`  ${id}: ${msg}`); };
const FORMATS = ['web', 'mweb', 'app'];
const kinds = {};

for (const pr of protos) {
  if (!pr.steps.length) issue(pr.id, 'no steps');
  if (pr.personaId && !personaIds.has(pr.personaId)) issue(pr.id, `unknown persona ${pr.personaId}`);
  pr.steps.forEach((s, i) => {
    steps++;
    const id = `${pr.id}#${i + 1}`;
    if (!s.title || !s.story) issue(id, 'missing title or story');
    if (s.story && s.story.length > 420) issue(id, `story is ${s.story.length} characters`);
    for (const n of s.nodes) if (!model.byId[n]) issue(id, `unknown node ${n}`);
    for (const f of FORMATS) {
      const spec = JSON.parse(JSON.stringify(s.screen));
      const o = (s.fmt && s.fmt[f]) || {};
      if (o.p) Object.assign(spec.p, o.p);
      if (o.hot) spec.hot = o.hot;
      if (o.ov !== undefined) spec.ov = o.ov;
      kinds[s.st[f]] = (kinds[s.st[f]] || 0) + 1;
      let html = '';
      try { html = P.render(spec, f); renders++; } catch (e) { issue(id, `${f}: render threw ${e.message}`); continue; }
      if (/undefined|NaN|\[object/.test(html)) issue(id, `${f}: output has undefined/NaN: ${(html.match(/.{24}(undefined|NaN|\[object).{16}/) || [''])[0]}`);
      const hot = (html.match(/data-hot="1"/g) || []).length;
      if (!hot) issue(id, `${f}: no hot target for "${spec.hot}" in ${spec.layout}`);
      else if (hot > 2) issue(id, `${f}: ${hot} hot targets for "${spec.hot}"`);
      if (!P.layouts[spec.layout]) issue(id, `${f}: unknown layout ${spec.layout}`);
    }
  });
  if (verbose) console.log(`${pr.kind.padEnd(7)} ${pr.id} (${pr.country}, ${pr.brand}): ${pr.steps.length} steps, ${pr.stages.length} stages`);
}
const persona = protos.filter((p) => p.kind === 'persona').length;
console.log(`${protos.length} prototypes (${persona} persona journeys, ${protos.length - persona} loan journeys), ${steps} steps, ${renders} renders`);
console.log('step evidence by format:', JSON.stringify(kinds));
console.log(problems ? `${problems} problem(s)` : 'No problems.');
process.exit(problems ? 1 : 0);
