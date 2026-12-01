// Information-architecture model: merges the seed model (data/ia-model.json) with the evidence mappings that the research agents
// write (data/ia-map/*.json) and the raw evidence (data/ia-evidence/*.json). Also derives persona relevance.
import fs from 'node:fs';
import path from 'node:path';

const MEDIA = ['web', 'mweb', 'app', 'aapp', 'aweb', 'msg', 'int'];
export const MIDX = Object.fromEntries(MEDIA.map((m, i) => [m, i]));
const readJ = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const listJson = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);
const clip = (s, n) => (typeof s === 'string' && s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

// the brand a node's base status string describes
export const refBrand = (zone) => (zone === 'agent' || zone === 'dev' ? 'agentnet-sg' : 'pg-sg');

export const BRANDS = [
  { id: 'pg-sg', label: 'PropertyGuru Singapore', short: 'PG Singapore', country: 'SG', reference: true, domain: 'propertyguru.com.sg' },
  { id: 'pg-my', label: 'PropertyGuru Malaysia', short: 'PG Malaysia', country: 'MY', domain: 'propertyguru.com.my' },
  { id: 'ip-my', label: 'iProperty Malaysia', short: 'iProperty', country: 'MY', domain: 'iproperty.com.my' },
  { id: 'dd-th', label: 'DDproperty Thailand', short: 'DDproperty', country: 'TH', domain: 'ddproperty.com' },
  { id: 'bds-vn', label: 'Batdongsan Vietnam', short: 'Batdongsan', country: 'VN', domain: 'batdongsan.com.vn' },
  { id: 'agentnet-sg', label: 'AgentNet Singapore', short: 'AgentNet SG', country: 'SG', supply: true, domain: 'agentnet.propertyguru.com.sg' },
  { id: 'agentnet-my', label: 'AgentNet Malaysia', short: 'AgentNet MY', country: 'MY', supply: true, domain: 'agentnet.propertyguru.com.my' },
  { id: 'ipro-my', label: 'iProperty PRO Malaysia', short: 'iProperty PRO', country: 'MY', supply: true, domain: 'iproperty.com.my' },
  { id: 'agentnet-th', label: 'DDproperty AgentNet', short: 'AgentNet TH', country: 'TH', supply: true, domain: 'agentnet.ddproperty.com' },
  { id: 'agentnet-vn', label: 'Batdongsan seller tools', short: 'Seller VN', country: 'VN', supply: true, domain: 'batdongsan.com.vn' },
];

export function buildIaModel(dataDir) {
  const seed = readJ(path.join(dataDir, 'ia-model.json'));
  const nodes = seed.nodes.map((n) => ({ ...n, b: {}, pt: [] }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const maps = [];
  const warnings = [];
  for (const f of listJson(path.join(dataDir, 'ia-map'))) {
    try {
      maps.push({ file: f, ...readJ(path.join(dataDir, 'ia-map', f)) });
    } catch (e) {
      warnings.push(`data/ia-map/${f} is not valid JSON yet and was skipped: ${e.message.slice(0, 80)}`);
    }
  }
  const evidence = {};
  for (const f of listJson(path.join(dataDir, 'ia-evidence'))) {
    try {
      const d = readJ(path.join(dataDir, 'ia-evidence', f));
      evidence[d.agent || f.replace(/\.json$/, '')] = d;
    } catch (e) {
      warnings.push(`data/ia-evidence/${f} is not valid JSON yet and was skipped`);
    }
  }
  const mapBrand = (m) => m.brand || (m.brands && m.brands[0]) || 'pg-sg';

  // new nodes first, so brand entries can point at them
  for (const m of maps) {
    for (const nn of m.newNodes || []) {
      const dup = byId.get(nn.id);
      if (dup) {
        // The same id was added by another researcher: keep the first definition, keep this brand's findings.
        const db = nn.brand || mapBrand(m);
        if (dup.added && dup.added !== m.agent && !dup.b[db]) dup.b[db] = { m: nn.m, route: nn.route, mods: (nn.mods || []).slice(0, 12).map((x) => clip(x, 160)), ev: nn.ev || [], c: nn.c };
        continue;
      }
      const ref = refBrand(nn.z);
      const bb = nn.brand || mapBrand(m);
      const base = bb === ref ? nn.m : nn.m.replace(/[^-]/g, 'u');
      const n = { id: nn.id, p: nn.p || '', z: nn.z, l: nn.l, k: nn.k, m: base, s: nn.s, c: nn.c || 'm', b: {}, pt: [], src: [], added: m.agent };
      n.b[bb] = { m: nn.m, route: nn.route, mods: (nn.mods || []).slice(0, 12).map((x) => clip(x, 160)), ev: nn.ev || [], c: nn.c };
      nodes.push(n);
      byId.set(n.id, n);
    }
  }
  for (const m of maps) {
    for (const ch of m.changes || []) {
      const n = byId.get(ch.id);
      if (!n) { warnings.push(`${m.file}: change for unknown node ${ch.id}`); continue; }
      n[ch.field] = ch.value;
      (n.chg = n.chg || []).push({ f: ch.field, v: ch.value, why: clip(ch.why, 300), by: m.agent });
    }
  }
  for (const m of maps) {
    for (const e of m.nodes || []) {
      const n = byId.get(e.id);
      if (!n) { warnings.push(`${m.file}: entry for unknown node ${e.id}`); continue; }
      const brand = e.brand || mapBrand(m);
      const cur = n.b[brand] || {};
      const entry = { ...cur };
      for (const k of ['m', 'l', 'route', 'note', 'c']) if (e[k] !== undefined) entry[k] = k === 'note' ? clip(e[k], 300) : e[k];
      if (e.lab) entry.lab = e.lab;
      if (e.mods) entry.mods = e.mods.slice(0, 12).map((x) => clip(x, 160));
      if (e.ev) entry.ev = [...new Set([...(cur.ev || []), ...e.ev])];
      n.b[brand] = entry;
      if (brand === refBrand(n.z) && e.m && !(n.chg || []).some((c) => c.f === 'm')) n.m = e.m;
    }
  }
  // page types from the evidence, attached to the nodes they describe
  const evById = {};
  for (const [agent, d] of Object.entries(evidence)) {
    for (const k of ['captures', 'navigation', 'pageTypes', 'flows', 'findings']) for (const x of d[k] || []) evById[x.id] = { agent, kind: k, rec: x };
  }
  for (const m of maps) {
    const d = evidence[m.agent];
    if (!d) continue;
    for (const [ptId, nodeId] of Object.entries(m.pageTypeMap || {})) {
      const n = byId.get(nodeId);
      const pt = (d.pageTypes || []).find((x) => x.id === ptId);
      if (!n || !pt) continue;
      n.pt.push({
        id: pt.id, brand: pt.brand, label: pt.label, kind: pt.kind, route: clip(pt.routePattern, 240), example: pt.exampleUrl, med: pt.mediums,
        mods: (pt.modules || []).slice(0, 12).map((x) => clip(typeof x === 'string' ? x : JSON.stringify(x), 200)),
        filters: (pt.filters || []).slice(0, 6).map((x) => clip(typeof x === 'string' ? x : JSON.stringify(x), 180)),
        actions: (pt.actions || []).slice(0, 8).map((x) => clip(typeof x === 'string' ? x : JSON.stringify(x), 120)),
        entry: (pt.entryPoints || []).slice(0, 5).map((x) => clip(String(x), 120)),
        exits: (pt.exits || []).slice(0, 5).map((x) => clip(String(x), 120)),
        caps: pt.captureIds || [], c: pt.confidence, note: clip(pt.note, 260),
      });
    }
  }
  // editorial merge layer: collapses near-duplicate nodes that two researchers added and fixes parents (data/ia-merge.json)
  const redirect = {};
  const mergeFile = path.join(dataDir, 'ia-merge.json');
  if (fs.existsSync(mergeFile)) {
    const cfg = readJ(mergeFile);
    for (const mg of cfg.merge || []) {
      const f = byId.get(mg.from), t = byId.get(mg.into);
      if (!f || !t) { warnings.push(`ia-merge: cannot merge ${mg.from} into ${mg.into}`); continue; }
      for (const [bk, bv] of Object.entries(f.b)) {
        if (!t.b[bk]) t.b[bk] = bv;
        else {
          const cur = t.b[bk];
          cur.mods = [...new Set([...(cur.mods || []), ...(bv.mods || [])])].slice(0, 12);
          cur.ev = [...new Set([...(cur.ev || []), ...(bv.ev || [])])];
          if (!cur.route && bv.route) cur.route = bv.route;
          if (!cur.note && bv.note) cur.note = bv.note;
        }
      }
      t.pt.push(...f.pt);
      for (const n of nodes) if (n.p === f.id) n.p = t.id;
      nodes.splice(nodes.indexOf(f), 1);
      byId.delete(f.id);
      redirect[f.id] = t.id;
    }
    for (const rp of cfg.reparent || []) {
      const n = byId.get(rp.id);
      if (n && (rp.p === '' || byId.has(rp.p))) n.p = rp.p;
      else warnings.push(`ia-merge: cannot reparent ${rp.id} under ${rp.p}`);
    }
  }
  // navigation models
  const navs = [];
  for (const m of maps) for (const nv of m.navigation || []) navs.push({ ...nv, brand: nv.brand || mapBrand(m), by: m.agent });
  const remap = (items) => (items || []).forEach((it) => { if (it.to && redirect[it.to]) it.to = redirect[it.to]; remap(it.kids); });
  navs.forEach((nv) => remap(nv.items));
  // evidence index: only the captures that something refers to
  const resolveCaptures = (id) => {
    const hit = evById[id];
    if (!hit) return [];
    if (hit.kind === 'captures') return [id];
    return hit.rec.captureIds || [];
  };
  // every evidence id (capture, navigation block, page type, flow or finding) is reduced to the dated captures behind it
  for (const n of nodes) {
    for (const b of Object.values(n.b)) if (b.ev) b.ev = [...new Set(b.ev.flatMap(resolveCaptures))];
  }
  for (const nv of navs) if (nv.ev) nv.ev = [...new Set(nv.ev.flatMap(resolveCaptures))];
  const ev = {};
  const markCap = (cid) => {
    const hit = evById[cid];
    if (!hit || hit.kind !== 'captures' || ev[cid]) return;
    const c = hit.rec;
    ev[cid] = { t: clip(c.title, 140), u: c.url, d: c.date, v: c.readVia, p: clip(c.publisher || '', 60), b: c.brand, m: c.medium, n: clip(c.note || '', 220) };
  };
  for (const n of nodes) {
    for (const b of Object.values(n.b)) (b.ev || []).forEach(markCap);
    n.pt.forEach((p) => p.caps.forEach(markCap));
  }
  navs.forEach((nv) => (nv.ev || []).forEach(markCap));
  // findings, conflicts and gaps for the findings page
  const findings = [];
  const gaps = [];
  const conflicts = [];
  for (const [agent, d] of Object.entries(evidence)) {
    for (const f of d.findings || []) {
      findings.push({ id: `${agent}:${f.id}`, agent, type: f.type, text: f.text, brand: f.brand, medium: f.medium, caps: f.captureIds || [] });
      (f.captureIds || []).forEach(markCap);
    }
    for (const g of d.notConfirmed || []) gaps.push({ agent, item: g.item, why: g.why });
    for (const c of d.conflicts || []) conflicts.push({ agent, item: c.item, detail: c.detail });
  }
  // task index on nodes
  const tasks = seed.tasks;
  for (const t of tasks) for (const id of t.path) { const n = byId.get(id); if (n) (n.tasks = n.tasks || []).push(t.id); }
  const model = { ...seed, nodes, tasks, byId: Object.fromEntries(nodes.map((n) => [n.id, n])), navs, ev, findings, gaps, conflicts, maps: maps.map((m) => ({ file: m.file, agent: m.agent, brands: m.brands || [mapBrand(m)], nodes: (m.nodes || []).length, added: (m.newNodes || []).length })), warnings };
  return model;
}

// ---------- persona relevance ----------
export function personaTasks(ip, personaId) {
  const p = ip.personas[personaId];
  if (!p) return { c: [], r: [], o: [] };
  const role = ip.roles[p.role];
  const out = { c: [...role.c], r: [...role.r], o: [...role.o] };
  const drop = new Set(p.drop || []);
  for (const k of ['c', 'r', 'o']) out[k] = out[k].filter((t) => !drop.has(t));
  for (const t of p.add || []) if (!out.c.includes(t) && !out.r.includes(t) && !out.o.includes(t)) out.r.push(t);
  return out;
}
export function personaWeights(model, ip, personaId) {
  const t = personaTasks(ip, personaId);
  const W = ip.weights;
  const tasksById = Object.fromEntries(model.tasks.map((x) => [x.id, x]));
  const w = {};
  const bump = (id, v) => { if (!(w[id] >= v)) w[id] = v; };
  for (const k of ['c', 'r', 'o']) {
    for (const tid of t[k]) {
      const task = tasksById[tid];
      if (!task) continue;
      for (const nid of task.path) {
        bump(nid, W[k]);
        let n = model.byId[nid];
        while (n && n.p) { bump(n.p, W[k] * 0.8); n = model.byId[n.p]; }
      }
    }
  }
  return { weights: w, tasks: t };
}
export const bandOf = (v) => (v >= 0.8 ? 'core' : v >= 0.5 ? 'regular' : v >= 0.25 ? 'occasional' : 'none');

// status letter for a node in a brand and medium, falling back to the reference brand's evidence as 'inferred'
const SUPPLY_OF = { 'pg-sg': 'agentnet-sg', 'pg-my': 'agentnet-my', 'ip-my': 'ipro-my', 'dd-th': 'agentnet-th', 'bds-vn': 'agentnet-vn' };
const CONSUMER_OF = { 'agentnet-sg': 'pg-sg', 'agentnet-my': 'pg-my', 'ipro-my': 'ip-my', 'agentnet-th': 'dd-th', 'agentnet-vn': 'bds-vn' };
// consumer nodes are judged on a consumer product and supply nodes on the matching agent product
export function effBrand(node, brand) {
  const supplyNode = node.z === 'agent' || node.z === 'dev';
  if (supplyNode && SUPPLY_OF[brand]) return SUPPLY_OF[brand];
  if (!supplyNode && CONSUMER_OF[brand]) return CONSUMER_OF[brand];
  return brand;
}
export function statusFor(node, brandIn, medium) {
  const brand = effBrand(node, brandIn);
  const i = MIDX[medium];
  const o = node.b && node.b[brand] && node.b[brand].m;
  // a dash inside a product-specific string means "nothing recorded for this medium", so the reference evidence still applies
  if (o && o[i] && o[i] !== '-') return o[i];
  const base = node.m[i];
  if (brand !== refBrand(node.z) && (base === 'o' || base === 'r')) return 'i';
  return base;
}
