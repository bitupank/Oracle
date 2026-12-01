// Information-architecture section: explorer, persona lenses, prototype library and 58 prototype viewers.
// Data comes from data/ia-model.json (+ evidence maps), data/ia-personas.json, data/journeys.json and the loan journeys.
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, SITE } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E, plural } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';
import { PERSONA_GROUP } from './data-pages.mjs';
import { buildIaModel, personaWeights, personaTasks, bandOf, statusFor, BRANDS, refBrand } from '../lib/ia.mjs';
import { protoBundle } from '../lib/proto-bundle.mjs';
import { buildPersonaPrototypes, buildLoanPrototypes, protoSummary, COUNTRY_NAME } from '../lib/proto-flows.mjs';

const STATUS_WORD = { o: 'Observed', r: 'Reported', i: 'Inferred', a: 'Absent', u: 'Unknown', p: 'Proposed', '-': 'Not applicable' };
const MED_ORDER = ['web', 'mweb', 'app', 'aapp', 'aweb', 'msg', 'int'];
const MIDX = Object.fromEntries(MED_ORDER.map((m, i) => [m, i]));
const R_EXPLORER = 'ia/explorer.html';
const BAND_LABEL = { core: 'Core', regular: 'Regular', occasional: 'Occasional' };
const EV_LABEL = { observed: 'Observed', reported: 'Reported', inferred: 'Inferred', external: 'Off-platform', proposed: 'Proposed', absent: 'Not available', unknown: 'Unknown' };

const st = (letter, label) => `<span class="st st--${letter === '-' ? 'na' : letter}" title="${E(STATUS_WORD[letter] || '')}"><b aria-hidden="true">${letter === '-' ? '–' : letter.toUpperCase()}</b>${label ? `<span>${E(label)}</span>` : `<span class="sr-only">${E(STATUS_WORD[letter] || '')}</span>`}</span>`;

export function registerIaPages(ctx, { dataDir, root, srcDir }) {
  const ipPath = path.join(dataDir, 'ia-personas.json');
  if (!fs.existsSync(path.join(dataDir, 'ia-model.json')) || !fs.existsSync(ipPath)) return;
  const model = buildIaModel(dataDir);
  const ip = JSON.parse(fs.readFileSync(ipPath, 'utf8'));
  const personas = ctx.personas || [];
  const personaById = new Map(personas.map((p) => [p.id, p]));
  const brandsById = Object.fromEntries(BRANDS.map((b) => [b.id, b]));
  const journeys = ctx.data.journeys || {};
  const lending = ctx.data.lendingJourneys || {};
  const protos = [...buildPersonaPrototypes({ model, journeys, brandsById }), ...buildLoanPrototypes({ model, lendingJourneys: lending, brandsById })];
  const protoById = new Map(protos.map((p) => [p.id, p]));
  const summaries = protos.map(protoSummary);
  ctx.ia = { model, ip, protos, summaries };
  const nodes = model.nodes;
  const byId = model.byId;
  const zoneById = Object.fromEntries(model.zones.map((z) => [z.id, z]));
  const medById = Object.fromEntries(model.mediums.map((m) => [m.id, m]));
  const nodePath = (id) => { const out = []; let n = byId[id]; while (n) { out.unshift(n.l); n = n.p ? byId[n.p] : null; } return out; };

  // ---------- shared assets ----------
  ctx.extraAssets = ctx.extraAssets || {};
  const bundle = protoBundle(srcDir);
  ctx.extraAssets['assets/js/proto-render.js'] = bundle.js;
  ctx.extraAssets['assets/css/proto.css'] = bundle.css;
  const used = (pr) => [...new Set(pr.steps.flatMap((s) => s.nodes))];
  for (const pr of protos) {
    const nl = {};
    for (const id of used(pr)) nl[id] = byId[id] ? byId[id].l : id;
    const payload = { id: pr.id, title: pr.title, kind: pr.kind, side: pr.side, brand: pr.brand, country: pr.country, stages: pr.stages, steps: pr.steps, nl };
    ctx.extraAssets[`assets/js/proto/${pr.id}.js`] = `window.PG_PROTO=window.PG_PROTO||{};window.PG_PROTO[${JSON.stringify(pr.id)}]=${JSON.stringify(payload)};`;
  }
  // explorer payload: only what the client needs
  const slimNode = (n) => {
    const o = { id: n.id, p: n.p, z: n.z, l: n.l, k: n.k, m: n.m, s: n.s };
    if (n.c) o.c = n.c;
    if (n.act) o.act = n.act;
    if (n.lab) o.lab = n.lab;
    if (n.src) o.src = n.src;
    if (n.pr) o.pr = n.pr;
    if (n.tasks) o.tasks = n.tasks;
    if (n.b && Object.keys(n.b).length) o.b = n.b;
    if (n.pt && n.pt.length) o.pt = n.pt;
    if (n.chg) o.chg = n.chg;
    if (n.added) o.added = n.added;
    return o;
  };
  const personaPayload = {};
  for (const p of personas) {
    const x = ip.personas[p.id];
    if (!x) continue;
    personaPayload[p.id] = { n: p.name, a: p.archetype, g: p.group, c: p.countries || [], t: p.tagline || '', role: x.role, brand: x.brand, med: x.med, add: x.add, drop: x.drop, sees: x.sees, gaps: x.gaps, img: ctx.personaImages && ctx.personaImages.has(p.id) ? 1 : 0 };
  }
  const usedIn = {};
  protos.forEach((pr, pi) => pr.steps.forEach((s, si) => s.nodes.forEach((id) => {
    const a = (usedIn[id] = usedIn[id] || []);
    if (a.length < 8 && !a.some((x) => x[0] === pi)) a.push([pi, si + 1]);
  })));
  ctx.extraAssets['assets/js/ia-data.js'] = `window.PG_IA=${JSON.stringify({
    asOf: model.version, reference: model.reference, mediums: model.mediums, status: model.status, zones: model.zones, brands: BRANDS, sources: model.sources,
    nodes: nodes.map(slimNode), tasks: model.tasks, roles: ip.roles, weights: ip.weights, personas: personaPayload, groups: PERSONA_GROUP,
    navs: model.navs, ev: model.ev, findings: model.findings, gaps: model.gaps, conflicts: model.conflicts,
    protos: summaries, usedIn,
  })};`;

  // ---------- helpers ----------
  const head = (tone, ic, title, lede) => `<div class="cat-head tone-${tone}"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon(ic, { size: 30 })}</span><div><h1>${E(title)}</h1><p>${lede}</p></div></div>`;
  const legend = () => `<ul class="st-legend" aria-label="Evidence legend">${model.status.filter((s) => s.id !== '-').map((s) => `<li>${st(s.id, s.label)}<small>${E(s.desc)}</small></li>`).join('')}</ul>`;
  const mediumChips = (mediums) => mediums.map((m) => `<span class="chip tone-blue">${E((medById[m] || { short: m }).short)}</span>`).join('');

  const evidenceCounts = () => {
    const c = { o: 0, r: 0, i: 0, a: 0, u: 0, p: 0 };
    for (const n of nodes) for (const ch of n.m) if (c[ch] !== undefined) c[ch]++;
    return c;
  };
  const ec = evidenceCounts();
  const totalStatus = Object.values(ec).reduce((a, b) => a + b, 0);
  const nBrandEntries = nodes.reduce((a, n) => a + Object.keys(n.b || {}).length, 0);
  const nPersonaProtos = protos.filter((p) => p.kind === 'persona').length;
  const nLoanProtos = protos.length - nPersonaProtos;
  const nSteps = protos.reduce((a, p) => a + p.steps.length, 0);
  ctx.iaInfo = { nodes: nodes.length, mediums: model.mediums.length, personas: Object.keys(personaPayload).length, protos: protos.length, steps: nSteps };

  // ---------- explorer ----------
  const outline = () => {
    const kids = {};
    for (const n of nodes) (kids[n.p || ''] = kids[n.p || ''] || []).push(n);
    const render = (parent) => (kids[parent] || []).map((n) => `<li><span class="ol-l">${E(n.l)}</span> <span class="ol-m">${MED_ORDER.map((m) => (n.m[MIDX[m]] === '-' ? '' : st(n.m[MIDX[m]], (medById[m] || {}).short))).join('')}</span><span class="ol-s">${E(n.s)}</span>${kids[n.id] ? `<ul>${render(n.id)}</ul>` : ''}</li>`).join('');
    return model.zones.map((z) => {
      const roots = nodes.filter((n) => !n.p && n.z === z.id);
      if (!roots.length) return '';
      return `<h2>${E(z.label)}</h2><ul class="ol">${roots.map((n) => `<li><span class="ol-l">${E(n.l)}</span> <span class="ol-m">${MED_ORDER.map((m) => (n.m[MIDX[m]] === '-' ? '' : st(n.m[MIDX[m]], (medById[m] || {}).short))).join('')}</span><span class="ol-s">${E(n.s)}</span>${kids[n.id] ? `<ul>${render(n.id)}</ul>` : ''}</li>`).join('')}</ul>`;
    }).join('');
  };
  const personaOptions = () => Object.entries(PERSONA_GROUP).map(([g, meta]) => {
    const ps = personas.filter((p) => p.group === g && ip.personas[p.id]);
    return ps.length ? `<optgroup label="${E(meta.label)}">${ps.map((p) => `<option value="${E(p.id)}">${E(p.name)}</option>`).join('')}</optgroup>` : '';
  }).join('');
  ctx.generated.push({
    route: R_EXPLORER,
    cat: 'ia',
    title: 'Information architecture explorer',
    nav: true,
    order: 1,
    icon: 'map',
    summary: `${nodes.length} nodes across ${model.mediums.length} mediums and ${BRANDS.length} products, with a persona lens, evidence status on every cell and a live preview of each screen.`,
    render: () => {
      const R = rootPrefix(R_EXPLORER);
      const inner = `${head('blue', 'map', 'Information architecture explorer', `The whole PropertyGuru product map in one place: ${nodes.length} nodes across web, mobile web, apps, agent tools and messages. Pick a persona and the map re-weights to what that person actually uses. Every cell says how we know.`)}
<div class="acr-stats"><div><b>${nodes.length}</b><span>nodes in the map</span></div><div><b>${model.mediums.length}</b><span>mediums</span></div><div><b>${Object.keys(personaPayload).length}</b><span>persona lenses</span></div><div><b>${nBrandEntries}</b><span>product-specific findings</span></div><div><b>${protos.length}</b><span>prototypes linked</span></div></div>
<div class="callout callout--blue"><p><span class="callout__label">How to read it</span> PropertyGuru does not publish its architecture. This map is rebuilt from dated captures, page data, store screenshots and help centres, and each cell carries a status: <strong>observed</strong>, <strong>reported</strong>, <strong>inferred</strong>, <strong>absent</strong>, <strong>unknown</strong> or <strong>proposed</strong>. Treat inferred and proposed cells as hypotheses. The reference product is PropertyGuru Singapore.</p></div>
<section class="ex" id="ex" aria-label="Explorer" data-loading="true">
<div class="ex-controls">
<div class="f f--inline"><label for="ex-persona">Persona lens</label><select id="ex-persona"><option value="">Everyone</option>${personaOptions()}</select></div>
<div class="f f--inline"><label for="ex-brand">Product</label><select id="ex-brand">${BRANDS.map((b) => `<option value="${b.id}">${E(b.label)}${b.reference ? ' (reference)' : ''}</option>`).join('')}</select></div>
<div class="f f--inline ex-search"><label for="ex-q">Filter</label><input type="search" id="ex-q" placeholder="mortgage, WhatsApp, leads, OTP…" autocomplete="off"></div>
</div>
<div class="ex-chips"><span class="filter-label">Mediums</span><div id="ex-med" role="group" aria-label="Show nodes present in these mediums"></div></div>
<div class="ex-chips"><span class="filter-label">Evidence</span><div id="ex-stat" role="group" aria-label="Show nodes with these evidence levels"></div></div>
<div class="ex-tabs" role="tablist" aria-label="Views"><button role="tab" id="ex-t-map" aria-selected="true" data-tab="map">Map</button><button role="tab" id="ex-t-matrix" aria-selected="false" data-tab="matrix">Matrix</button><button role="tab" id="ex-t-nav" aria-selected="false" data-tab="nav">Navigation</button><button role="tab" id="ex-t-heat" aria-selected="false" data-tab="heat">Persona heatmap</button></div>
<p id="ex-status" class="ins-status" aria-live="polite"></p>
<div class="ex-body"><div class="ex-main" id="ex-main" tabindex="-1"><div class="ex-fallback"><p>The interactive explorer needs JavaScript. The full outline is below.</p>${outline()}</div></div><aside class="ex-detail" id="ex-detail" aria-label="Node detail"><p class="ex-hint">Select a node to see what it is, where it lives, what is on it, how we know and what it looks like.</p></aside></div>
</section>
<section aria-labelledby="ex-h-legend"><h2 id="ex-h-legend">What the statuses mean</h2>${legend()}<p class="src-meta">Across all nodes and mediums there are ${totalStatus} status cells: ${ec.o} observed, ${ec.r} reported, ${ec.i} inferred, ${ec.a} absent, ${ec.u} unknown and ${ec.p} proposed.</p></section>`;
      return renderLayout(ctx, {
        route: R_EXPLORER,
        title: 'Information architecture explorer',
        description: `Interactive map of ${nodes.length} PropertyGuru product nodes across web, mobile web, apps, agent tools and messages, with a persona lens and evidence status.`,
        main: `${crumbs(R_EXPLORER, [{ label: 'Information architecture', href: `${R}ia/index.html` }, { label: 'Explorer' }])}${inner}`,
        currentCat: 'ia',
        bodyClass: 'page-ia',
        scriptsAfter: `<script src="${R}assets/js/ia-data.js" defer></script><script src="${R}assets/js/proto-render.js" defer></script><script src="${R}assets/js/ia-explorer.js" defer></script>`,
      });
    },
  });
  for (const n of nodes) {
    ctx.index.add({ t: 'n', u: `${R_EXPLORER}#n=${n.id}`, p: 'Information architecture', c: 'ia', h: `${nodePath(n.id).join(' › ')}`, x: `${n.s} ${(n.act || []).join('. ')} ${Object.values(n.b || {}).map((b) => [b.l, b.route, ...(b.mods || []), b.note].filter(Boolean).join(' ')).join(' ')}`, k: `information architecture site map navigation ${zoneById[n.z] ? zoneById[n.z].label : ''} ${n.k} ${MED_ORDER.filter((m) => !'-au'.includes(n.m[MIDX[m]])).map((m) => medById[m].label).join(' ')}` });
  }
  ctx.index.add({ t: 'p', u: R_EXPLORER, p: 'Information architecture explorer', c: 'ia', h: 'Information architecture explorer', x: `The whole PropertyGuru product map: ${nodes.length} nodes across ${model.mediums.length} mediums, with a persona lens, a matrix, navigation models and a persona heatmap. Every cell says how we know: observed, reported, inferred, absent, unknown or proposed.`, k: 'information architecture site map sitemap navigation menu structure screens pages page types explorer persona lens matrix heatmap mediums web mobile app' });
  ctx.exportMd.push(`# Information architecture (nodes and where they live)\n\n${nodes.map((n) => `- **${nodePath(n.id).join(' › ')}** (${(zoneById[n.z] || {}).label}; ${n.k}): ${n.s} Status by medium: ${MED_ORDER.map((m) => `${medById[m].short} ${STATUS_WORD[n.m[MIDX[m]]]}`).join(', ')}.`).join('\n')}`);

  // ---------- persona lens pages ----------
  const topTasks = (pid) => {
    const t = personaTasks(ip, pid);
    const tasksById = Object.fromEntries(model.tasks.map((x) => [x.id, x]));
    return ['c', 'r', 'o'].flatMap((k) => t[k].map((id) => ({ ...tasksById[id], band: k === 'c' ? 'core' : k === 'r' ? 'regular' : 'occasional' })));
  };
  const zoneScore = (pid) => {
    const { weights } = personaWeights(model, ip, pid);
    const sums = Object.fromEntries(model.zones.map((z) => [z.id, 0]));
    for (const [nid, w] of Object.entries(weights)) { const n = byId[nid]; if (n) sums[n.z] += w; }
    return sums;
  };
  const maxZone = {};
  const zoneScores = {};
  for (const pid of Object.keys(personaPayload)) {
    zoneScores[pid] = zoneScore(pid);
    for (const z of model.zones) maxZone[z.id] = Math.max(maxZone[z.id] || 0, zoneScores[pid][z.id]);
  }
  const heatCell = (pid, z) => {
    const v = maxZone[z.id] ? zoneScores[pid][z.id] / maxZone[z.id] : 0;
    const lvl = v >= 0.75 ? 4 : v >= 0.5 ? 3 : v >= 0.25 ? 2 : v > 0.04 ? 1 : 0;
    return `<td class="heat heat--${lvl}" title="${E(z.label)}: ${Math.round(v * 100)}% of the highest use in this zone"><span class="sr-only">${lvl ? ['', 'Light', 'Some', 'Strong', 'Heavy'][lvl] : 'None'}</span></td>`;
  };

  const R_PERS = 'ia/personas.html';
  ctx.generated.push({
    route: R_PERS,
    cat: 'ia',
    title: 'Persona lenses',
    nav: true,
    order: 2,
    icon: 'people',
    summary: `The map through the eyes of ${Object.keys(personaPayload).length} personas: what each one uses, in which medium, and where the architecture lets them down.`,
    render: () => {
      const R = rootPrefix(R_PERS);
      const groups = Object.entries(PERSONA_GROUP).map(([g, meta]) => ({ g, meta, ps: personas.filter((p) => p.group === g && ip.personas[p.id]) })).filter((x) => x.ps.length);
      const card = (p) => {
        const x = ip.personas[p.id];
        const img = ctx.personaImages && ctx.personaImages.has(p.id) ? `<img class="avatar" src="${R}assets/images/personas/${E(p.id)}.jpg" alt="" width="56" height="56" loading="lazy">` : '';
        const meds = x.med.slice(0, 3).map((m) => (medById[m] || { short: m }).short).join(', ');
        const nProto = protos.filter((pr) => pr.personaIds.includes(p.id)).length;
        return `<li class="pl-card" data-g="${E(p.group)}" data-c="${E((p.countries || []).join(' '))}" data-q="${E(`${p.name} ${p.archetype} ${x.role}`.toLowerCase())}"><a href="${R}ia/persona/${E(p.id)}.html">${img}<span class="pl-card__t"><b>${E(p.name)}</b><small>${E(p.archetype)}</small></span></a><p class="pl-card__m">${E(meds)}</p><table class="heat-row" aria-hidden="true"><tr>${model.zones.map((z) => heatCell(p.id, z)).join('')}</tr></table><p class="pl-card__f"><span>${E(ip.roles[x.role].label)}</span><span>${nProto ? plural(nProto, 'prototype') : 'no prototype'}</span></p></li>`;
      };
      const table = `<div class="table-wrap"><table class="heat-table"><caption class="sr-only">Persona by zone heatmap</caption><thead><tr><th scope="col">Persona</th>${model.zones.map((z) => `<th scope="col" class="heat-h"><span>${E(z.label.replace(/ \(.*\)/, ''))}</span></th>`).join('')}<th scope="col">Main media</th></tr></thead><tbody>${groups.map((gr) => `<tr class="heat-g"><th colspan="${model.zones.length + 2}" scope="colgroup">${E(gr.meta.label)}</th></tr>${gr.ps.map((p) => `<tr><th scope="row"><a href="${R}ia/persona/${E(p.id)}.html">${E(p.name)}</a></th>${model.zones.map((z) => heatCell(p.id, z)).join('')}<td>${E(ip.personas[p.id].med.slice(0, 3).map((m) => (medById[m] || { short: m }).short).join(', '))}</td></tr>`).join('')}`).join('')}</tbody></table></div>`;
      const inner = `${head('blue', 'people', 'Persona lenses', `The same map looks different to every person who uses it. Each lens re-weights ${nodes.length} nodes by the tasks that persona does, in the media that persona uses. Open one to see its map slice, its gaps and its prototypes.`)}
<div class="callout callout--grey"><p><span class="callout__label">How the lenses are made</span> Each persona is given a role template of tasks (core, regular, occasional) and then adjusted by hand. Tasks walk paths through the map, so a node is core, regular or occasional for a persona depending on the tasks that cross it. The task lists are analysis written for this Oracle, built from the persona files and the evidence. They are not PropertyGuru data.</p></div>
<div class="toolbar"><input type="search" id="pl-q" placeholder="Search ${Object.keys(personaPayload).length} personas…" aria-label="Search personas" autocomplete="off"></div>
<div class="wn-filters" role="group" aria-label="Filter personas"><div class="filter-row"><span class="filter-label">Group</span>${groups.map((gr) => `<button type="button" class="filter-chip" data-g="${E(gr.g)}" aria-pressed="false">${E(gr.meta.label)} <span class="n">${gr.ps.length}</span></button>`).join('')}</div></div>
<p id="pl-status" class="ins-status" aria-live="polite">Showing all ${Object.keys(personaPayload).length} personas.</p>
<ul class="pl-grid" id="pl-grid">${groups.flatMap((gr) => gr.ps).map(card).join('')}</ul>
<section aria-labelledby="pl-h-heat"><h2 id="pl-h-heat">Who uses which part of the product</h2><p class="wn-note">Darker means more of that zone sits on the persona’s task paths. Each column is scaled to its busiest persona, so compare down a column, not across a row.</p>${table}</section>`;
      return renderLayout(ctx, {
        route: R_PERS,
        title: 'Persona lenses',
        description: `The PropertyGuru product map through ${Object.keys(personaPayload).length} personas: tasks, media, map slice and gaps.`,
        main: `${crumbs(R_PERS, [{ label: 'Information architecture', href: `${R}ia/index.html` }, { label: 'Persona lenses' }])}${inner}`,
        currentCat: 'ia',
        scriptsAfter: `<script src="${R}assets/js/ia-library.js" defer></script>`,
      });
    },
  });
  ctx.index.add({ t: 'p', u: R_PERS, p: 'Persona lenses', c: 'ia', h: 'Persona lenses on the information architecture', x: `The same product map seen through ${Object.keys(personaPayload).length} personas: buyers, renters, owners, agents, developers and lenders. Each lens re-weights ${nodes.length} nodes by the tasks that persona does and the media that persona uses, and lists the gaps.`, k: 'persona lens perspective point of view information architecture buyer renter owner agent developer heatmap tasks media gaps' });

  for (const p of personas) {
    const x = ip.personas[p.id];
    if (!x) continue;
    const route = `ia/persona/${p.id}.html`;
    ctx.generated.push({
      route,
      cat: 'ia',
      title: `Information architecture for ${p.name}`,
      render: () => {
        const R = rootPrefix(route);
        const { weights } = personaWeights(model, ip, p.id);
        const tasks = topTasks(p.id);
        const meds = x.med;
        const brand = x.brand;
        const g = PERSONA_GROUP[p.group] || { label: p.group, tone: 'grey' };
        const portrait = ctx.personaImages && ctx.personaImages.has(p.id) ? `<img class="portrait" src="${R}assets/images/personas/${E(p.id)}.jpg" alt="Illustration of ${E(p.name)}, ${E(p.archetype)}" width="160" height="160">` : '';
        const taskRows = tasks.map((t) => {
          const pathHtml = t.path.map((id) => `<a class="nodechip" href="${R}${R_EXPLORER}#p=${E(p.id)}&n=${E(id)}">${E((byId[id] || { l: id }).l)}</a>`).join('<span class="arr" aria-hidden="true">→</span>');
          return `<tr><td><span class="band band--${t.band}">${BAND_LABEL[t.band]}</span></td><th scope="row">${E(t.l)}<small>${E(t.g)}</small></th><td class="path">${pathHtml}</td></tr>`;
        }).join('');
        const zoneBlocks = model.zones.map((z) => {
          const rows = nodes.filter((n) => n.z === z.id && (weights[n.id] || 0) >= 0.5).sort((a, b) => (weights[b.id] - weights[a.id]) || a.l.localeCompare(b.l));
          if (!rows.length) return '';
          return `<h3>${E(z.label)}</h3><div class="table-wrap"><table class="ia-table"><thead><tr><th scope="col">Node</th><th scope="col">Use</th>${meds.slice(0, 3).map((m) => `<th scope="col">${E((medById[m] || { short: m }).short)}</th>`).join('')}</tr></thead><tbody>${rows.map((n) => `<tr><th scope="row"><a href="${R}${R_EXPLORER}#p=${E(p.id)}&n=${E(n.id)}">${E(n.l)}</a><small>${E(nodePath(n.id).slice(0, -1).join(' › '))}</small></th><td><span class="band band--${bandOf(weights[n.id])}">${BAND_LABEL[bandOf(weights[n.id])]}</span></td>${meds.slice(0, 3).map((m) => `<td>${st(statusFor(n, brand, m), '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        }).join('');
        const myProtos = protos.filter((pr) => pr.personaIds.includes(p.id));
        const protoCards = myProtos.map((pr) => `<li class="pcard"><a href="${R}ia/prototype/${E(pr.id)}.html"><span class="chip tone-${pr.kind === 'loan' ? 'green' : 'blue'}">${pr.kind === 'loan' ? 'Loan journey' : 'Persona journey'}</span><b>${E(pr.title)}</b><small>${plural(pr.steps.length, 'step')} · ${COUNTRY_NAME[pr.country] || pr.country} · web, mobile web and app</small></a></li>`).join('');
        const frus = (p.frustrations || []).slice(0, 4).map((f) => `<li>${E(f)}</li>`).join('');
        const imp = (p.designImplications || []).slice(0, 4).map((f) => `<li>${E(f)}</li>`).join('');
        const inner = `<div class="cat-head tone-${g.tone}">${portrait || `<span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('people', { size: 30 })}</span>`}<div><h1>${E(p.name)}: the product map</h1><p>${E(p.tagline || p.archetype)}</p><p class="pt-chips"><span class="chip tone-${g.tone}">${E(g.label)}</span><span class="chip">${E(ip.roles[x.role].label)}</span>${(p.countries || []).map((c) => `<span class="chip">${E(COUNTRY_NAME[c] || c)}</span>`).join('')}${mediumChips(meds.slice(0, 4))}</p></div></div>
<p><a class="btn btn--primary" href="${R}${R_EXPLORER}#p=${E(p.id)}&b=${E(brand)}">${icon('map', { size: 16 })} Open this lens in the explorer</a> <a class="btn btn--ghost" href="${R}users/personas/${E(p.id)}.html">Read the full persona</a></p>
<section aria-labelledby="pp-h-sees"><h2 id="pp-h-sees">How the architecture looks from here</h2><p>${E(x.sees)}</p><p class="src-meta">This is analysis for the Oracle: it combines the persona file with the evidence-based map. Their main product is ${E((brandsById[brand] || { label: brand }).label)}, and their media in order of use are ${E(meds.map((m) => (medById[m] || { short: m }).short).join(', '))}.</p></section>
<section aria-labelledby="pp-h-gaps"><h2 id="pp-h-gaps">Where it lets them down</h2><ul class="bullets">${x.gaps.map((gp) => `<li>${E(gp)}</li>`).join('')}</ul>${frus ? `<div class="two-col"><div><h3>From the persona file: frustrations</h3><ul class="bullets">${frus}</ul></div><div><h3>Design implications</h3><ul class="bullets">${imp}</ul></div></div>` : ''}</section>
<section aria-labelledby="pp-h-tasks"><h2 id="pp-h-tasks">What they do, and the path it takes through the map</h2><div class="table-wrap"><table class="ia-table ia-table--tasks"><thead><tr><th scope="col">How often</th><th scope="col">Task</th><th scope="col">Path through the map</th></tr></thead><tbody>${taskRows}</tbody></table></div></section>
<section aria-labelledby="pp-h-slice"><h2 id="pp-h-slice">Their slice of the map</h2><p class="wn-note">Nodes that are core or regular for this persona, with evidence status in their three most-used media (${E(meds.slice(0, 3).map((m) => (medById[m] || { short: m }).short).join(', '))}) for ${E((brandsById[brand] || { label: brand }).label)}. A dash means the node does not belong in that medium.</p>${zoneBlocks}</section>
<section aria-labelledby="pp-h-proto"><h2 id="pp-h-proto">Prototypes for ${E(p.name.split(' ')[0])}</h2>${protoCards ? `<ul class="pcard-grid">${protoCards}</ul>` : '<p>No prototype is scripted for this persona. Their lens still shows which prototypes cover the screens they use.</p>'}</section>`;
        return renderLayout(ctx, {
          route,
          title: `Information architecture for ${p.name}`,
          description: `${p.name}: the PropertyGuru product map through this persona. Tasks, media, map slice, gaps and prototypes.`,
          main: `${crumbs(route, [{ label: 'Information architecture', href: `${R}ia/index.html` }, { label: 'Persona lenses', href: `${R}${R_PERS}` }, { label: p.name }])}${inner}`,
          currentCat: 'ia',
        });
      },
    });
    ctx.index.add({ t: 'p', u: route, p: 'Persona lenses', c: 'ia', h: `Information architecture for ${p.name}`, x: `${x.sees} ${x.gaps.join(' ')} Tasks: ${topTasks(p.id).map((t) => t.l).join('; ')}`, k: `persona lens information architecture map media ${x.med.join(' ')} ${ip.roles[x.role].label}` });
  }

  // ---------- prototype library ----------
  const R_LIB = 'ia/prototypes.html';
  ctx.generated.push({
    route: R_LIB,
    cat: 'ia',
    title: 'Prototype library',
    nav: true,
    order: 3,
    icon: 'flow',
    summary: `${protos.length} clickable prototypes, one for every user journey, each in desktop web, mobile web and app at real pixel size.`,
    render: () => {
      const R = rootPrefix(R_LIB);
      const countries = ['SG', 'MY', 'TH', 'VN', 'ID'];
      const card = (pr) => {
        const p = personaById.get(pr.personaId);
        const total = pr.steps.length;
        const mix = {};
        for (const s of pr.steps) mix[s.st.web] = (mix[s.st.web] || 0) + 1;
        const bar = ['observed', 'reported', 'inferred', 'external', 'proposed', 'absent', 'unknown'].filter((k) => mix[k]).map((k) => `<i class="ev ev--${k}" style="flex:${mix[k]}" title="${mix[k]} ${E(EV_LABEL[k])}"></i>`).join('');
        const img = p && ctx.personaImages && ctx.personaImages.has(p.id) ? `<img class="avatar" src="${R}assets/images/personas/${E(p.id)}.jpg" alt="" width="40" height="40" loading="lazy">` : '';
        return `<li class="pcard pcard--lib" data-kind="${pr.kind}" data-c="${pr.country}" data-q="${E(`${pr.title} ${p ? p.name : ''} ${COUNTRY_NAME[pr.country]}`.toLowerCase())}"><a href="${R}ia/prototype/${E(pr.id)}.html"><div class="pcard__top"><span class="chip tone-${pr.kind === 'loan' ? 'green' : 'blue'}">${pr.kind === 'loan' ? 'Loan journey' : 'Persona journey'}</span><span class="chip">${E(COUNTRY_NAME[pr.country])}</span></div><b>${E(pr.title)}</b><p class="pcard__p">${img}<span>${p ? E(p.name) : 'No persona yet'}</span></p><div class="evbar" role="img" aria-label="Evidence mix on desktop web">${bar}</div><small>${plural(total, 'step')} · ${plural(pr.stages.length, 'stage')}</small></a></li>`;
      };
      const chip = (g, v, label, n) => `<button type="button" class="filter-chip" data-g="${g}" data-v="${E(v)}" aria-pressed="false">${E(label)}${n ? ` <span class="n">${n}</span>` : ''}</button>`;
      const inner = `${head('blue', 'flow', 'Prototype library', `One clickable prototype for every user journey: ${nPersonaProtos} persona journeys and ${nLoanProtos} loan journeys, ${nSteps} steps in all. Each one runs in desktop web, mobile web and the app, at true pixel size or scaled to fit.`)}
<div class="acr-stats"><div><b>${protos.length}</b><span>prototypes</span></div><div><b>${nSteps}</b><span>screens per format</span></div><div><b>${nSteps * 3}</b><span>screens in total</span></div><div><b>3</b><span>formats each</span></div></div>
<div class="callout callout--orange"><p><span class="callout__label">What “1:1” means here</span> Each prototype is one-to-one with a journey: every stage of the journey has its own screens. The screens run at the real size of the format (1440 × 900 for desktop web, 390 × 697 for mobile web and 390 × 797 for the app), and you can switch off scaling to see them at true pixels. They are <strong>reconstructions from public evidence</strong>, not PropertyGuru’s own files. Steps are tagged observed, reported, inferred, off-platform or proposed so you can see how much weight each deserves. Listings, names and prices are fictional samples.</p></div>
<div class="toolbar"><input type="search" id="pl-q" placeholder="Search ${protos.length} prototypes: first-time buyer, refinance, BTO, agent…" aria-label="Search prototypes" autocomplete="off"></div>
<div class="wn-filters" role="group" aria-label="Filter prototypes"><div class="filter-row"><span class="filter-label">Type</span>${chip('kind', 'persona', 'Persona journeys', nPersonaProtos)}${chip('kind', 'loan', 'Loan journeys', nLoanProtos)}</div><div class="filter-row"><span class="filter-label">Country</span>${countries.map((c) => chip('c', c, COUNTRY_NAME[c], protos.filter((p) => p.country === c).length)).join('')}</div></div>
<p id="pl-status" class="ins-status" aria-live="polite">Showing all ${protos.length} prototypes.</p>
<h2>Persona journeys</h2><ul class="pcard-grid" id="pl-grid-a">${protos.filter((p) => p.kind === 'persona').map(card).join('')}</ul>
<h2>Loan journeys</h2><p class="wn-note">A home-loan companion that does not exist yet, built from the Oracle’s country-by-country lending research. All of it is proposed.</p><ul class="pcard-grid" id="pl-grid-b">${protos.filter((p) => p.kind === 'loan').map(card).join('')}</ul>
<p id="pl-empty" class="callout callout--grey" hidden><span class="callout__label">No match</span> No prototype matches that search. Try fewer words, or clear the filters.</p>
<section aria-labelledby="pl-h-legend"><h2 id="pl-h-legend">How much weight each step deserves</h2><ul class="st-legend">${['observed', 'reported', 'inferred', 'external', 'proposed', 'absent'].map((k) => `<li><span class="evtag evtag--${k}">${E(EV_LABEL[k])}</span></li>`).join('')}</ul></section>`;
      return renderLayout(ctx, {
        route: R_LIB,
        title: 'Prototype library',
        description: `${protos.length} clickable PropertyGuru user-journey prototypes in desktop web, mobile web and app, rebuilt from public evidence.`,
        main: `${crumbs(R_LIB, [{ label: 'Information architecture', href: `${R}ia/index.html` }, { label: 'Prototypes' }])}${inner}`,
        currentCat: 'ia',
        scriptsAfter: `<script src="${R}assets/js/ia-library.js" defer></script>`,
      });
    },
  });
  ctx.index.add({ t: 'q', u: R_LIB, p: 'Prototype library', c: 'ia', h: 'Is there a prototype of each user journey?', x: `Yes. There are ${protos.length} prototypes: ${nPersonaProtos} persona journeys and ${nLoanProtos} loan journeys, each in desktop web, mobile web and app.`, k: 'prototype journey clickable web mobile app 1:1', b: [`${protos.length} prototypes, ${nSteps} steps`, 'Desktop web 1440×900, mobile web 390×697, app 390×797', 'Steps are tagged observed, reported, inferred, off-platform or proposed'] });
  ctx.index.add({ t: 'p', u: R_LIB, p: 'Prototype library', c: 'ia', h: 'Prototype library: one clickable prototype per user journey', x: `${protos.length} clickable prototypes (${nPersonaProtos} persona journeys and ${nLoanProtos} loan journeys), ${nSteps} steps each, in desktop web, mobile web and app at true pixel size or scaled to fit. Screens are reconstructions from public evidence with fictional sample content.`, k: 'prototype prototypes clickable mockup wireframe journey user journey 1:1 desktop web mobile web app screens loan persona' });

  // ---------- one viewer per prototype ----------
  for (const pr of protos) {
    const route = `ia/prototype/${pr.id}.html`;
    const persona = personaById.get(pr.personaId);
    ctx.generated.push({
      route,
      cat: 'ia',
      title: pr.title,
      render: () => {
        const R = rootPrefix(route);
        const first = pr.steps[0];
        const stageNames = pr.stages.map((s) => s.n);
        const stepsHtml = pr.steps.map((s) => `<li><b>${E(s.title)}</b> <span class="evtag evtag--${s.st.web}">${E(EV_LABEL[s.st.web])}</span><br><span>${E(s.story)}</span></li>`).join('');
        const personaLine = persona ? `<a href="${R}ia/persona/${E(persona.id)}.html">${E(persona.name)}</a> (<a href="${R}users/personas/${E(persona.id)}.html">persona file</a>)` : 'No persona in the Oracle yet';
        const others = (pr.personaIds || []).slice(1).map((id) => personaById.get(id)).filter(Boolean).map((q) => `<a href="${R}ia/persona/${E(q.id)}.html">${E(q.name)}</a>`);
        const inner = `${head(pr.kind === 'loan' ? 'green' : 'blue', 'flow', pr.title, pr.kind === 'loan' ? `A clickable prototype of the proposed loan companion for this journey, in ${COUNTRY_NAME[pr.country]}. ${E(String(pr.intro).slice(0, 240).replace(/\s+\S*$/, ''))}…` : E(pr.intro))}
<p class="vw-meta"><span class="chip tone-${pr.kind === 'loan' ? 'green' : 'blue'}">${pr.kind === 'loan' ? 'Loan journey' : 'Persona journey'}</span><span class="chip">${E(COUNTRY_NAME[pr.country])}</span><span class="chip">${E((brandsById[pr.brand] || { label: pr.brand }).label)}${pr.brand === 'loan-id' ? ' (concept)' : ''}</span><span class="chip">${plural(pr.steps.length, 'step')}</span> Persona: ${personaLine}${others.length ? `; also ${others.join(', ')}` : ''}</p>
<section class="vw" id="vw" data-id="${E(pr.id)}" aria-label="Prototype viewer">
<div id="vw-wrap" class="vw-wrap">
<div class="vw-bar"><div class="vw-formats" role="tablist" aria-label="Format"><button type="button" role="tab" data-f="web" aria-selected="true">Desktop web <small>1440×900</small></button><button type="button" role="tab" data-f="mweb" aria-selected="false">Mobile web <small>390×697</small></button><button type="button" role="tab" data-f="app" aria-selected="false">App <small>390×797</small></button></div>
<div class="vw-ctl"><button type="button" class="btn btn--ghost btn--sm" data-act="prev">${icon('arrow-left', { size: 16 })} Previous</button><span id="vw-count" class="vw-count" aria-hidden="true">Step 1 of ${pr.steps.length}</span><button type="button" class="btn btn--primary btn--sm" data-act="next">Next ${icon('arrow-right', { size: 16 })}</button><button type="button" class="btn btn--ghost btn--sm" data-act="restart">Restart</button><label class="vw-toggle"><input type="checkbox" data-act="actual"> Actual size (1:1)</label><button type="button" class="btn btn--ghost btn--sm" data-act="full">Full screen</button></div></div>
<div class="vw-main"><div class="vw-stagecol"><h2 class="sr-only">Prototype screen</h2><div class="vw-stage" id="vw-stage" role="region" aria-label="Prototype screen. Click the pulsing blue target to go to the next step. Left and right arrow keys change step." tabindex="0"><div class="vw-holder" id="vw-holder"></div></div><p class="vw-hint"><span id="vw-scale">Scaled to fit</span> · Click the pulsing blue target, or use Next. Everything else is inert. Sample content only.</p></div>
<aside class="vw-panel" id="vw-panel" aria-label="About this step"><p class="vw-stagelab">Stage 1 of ${pr.stages.length}: ${E(stageNames[first.stage] || '')}</p><h2 class="vw-title">${E(first.title)}</h2><p class="vw-story">${E(first.story)}</p></aside></div>
</div>
<div id="vw-live" class="sr-only" aria-live="polite" role="status"></div>
<h2 class="vw-h2">All ${pr.steps.length} steps</h2><ol class="vw-steps" id="vw-steps"></ol>
</section>
<noscript><p class="callout callout--grey">The interactive prototype needs JavaScript. Here are the steps in words.</p><ol class="vw-plain">${stepsHtml}</ol></noscript>
<section aria-labelledby="vw-h-honest"><h2 id="vw-h-honest">How to read this prototype</h2><ul class="bullets"><li><strong>Reconstruction.</strong> The screens are rebuilt from dated public evidence and the Oracle’s own audit. They are not PropertyGuru’s files, and layout detail is approximate. Names, prices and listings are fictional.</li><li><strong>Evidence tags.</strong> Each step is tagged for the format you are viewing: observed, reported, inferred, off-platform or proposed. A step can be observed on desktop and inferred on the app.</li><li><strong>Language.</strong> Screens are in English. The real Thai and Vietnamese products are in Thai and Vietnamese.</li><li><strong>Where it sits.</strong> Each step lists the information-architecture nodes it uses, linked to the <a href="${R}${R_EXPLORER}">explorer</a>.</li></ul></section>`;
        return renderLayout(ctx, {
          route,
          title: pr.title,
          description: `Clickable prototype of the journey “${pr.title}” in desktop web, mobile web and app, rebuilt from public evidence.`,
          main: `${crumbs(route, [{ label: 'Information architecture', href: `${R}ia/index.html` }, { label: 'Prototypes', href: `${R}${R_LIB}` }, { label: pr.title.length > 60 ? `${pr.title.slice(0, 58)}…` : pr.title }])}${inner}`,
          currentCat: 'ia',
          bodyClass: 'page-ia page-viewer',
          scriptsAfter: `<script src="${R}assets/js/proto-render.js" defer></script><script src="${R}assets/js/proto/${E(pr.id)}.js" defer></script><script src="${R}assets/js/proto-viewer.js" defer></script>`,
        });
      },
    });
    ctx.index.add({ t: 'x', u: route, p: 'Prototype library', c: 'ia', h: pr.title, x: `${pr.intro} ${pr.steps.map((s) => `${s.title}. ${s.story}`).join(' ')}`.slice(0, 3800), k: `prototype clickable journey ${pr.kind} ${COUNTRY_NAME[pr.country]} web mobile app screens ${persona ? persona.name : ''}` });
  }
  ctx.exportMd.push(`# Prototypes (one clickable prototype per user journey)\n\n${protos.map((pr) => `## ${pr.title}\n${pr.kind === 'loan' ? 'Loan journey' : 'Persona journey'} · ${COUNTRY_NAME[pr.country]} · ${pr.steps.length} steps\n${pr.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.story}`).join('\n')}`).join('\n\n')}`);
}
