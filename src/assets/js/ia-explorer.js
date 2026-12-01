/* PropertyGuru Oracle: information-architecture explorer.
   Data: window.PG_IA (nodes, tasks, roles, personas, navs, evidence). State lives in the URL hash:
   #p=<persona>&b=<brand>&t=<map|matrix|nav|heat>&n=<node>&q=<text>&m=<mediums>&s=<statuses> */
(function () {
  'use strict';
  var IA = window.PG_IA;
  var root = document.getElementById('ex');
  if (!IA || !root) return;
  var R = window.PG_ROOT || '';
  var MEDS = IA.mediums, MIDX = {}, MSHORT = {};
  MEDS.forEach(function (m, i) { MIDX[m.id] = i; MSHORT[m.id] = m.short; });
  var STATW = {};
  IA.status.forEach(function (s) { STATW[s.id] = s; });
  var NODES = IA.nodes, BY = {}, KIDS = {};
  NODES.forEach(function (n) { BY[n.id] = n; (KIDS[n.p || ''] = KIDS[n.p || ''] || []).push(n); });
  var ZONES = IA.zones, ZBY = {};
  ZONES.forEach(function (z) { ZBY[z.id] = z; });
  var BR = {};
  IA.brands.forEach(function (b) { BR[b.id] = b; });
  var SUPPLY_OF = { 'pg-sg': 'agentnet-sg', 'pg-my': 'agentnet-my', 'ip-my': 'ipro-my', 'dd-th': 'agentnet-th', 'bds-vn': 'agentnet-vn' };
  var CONSUMER_OF = { 'agentnet-sg': 'pg-sg', 'agentnet-my': 'pg-my', 'ipro-my': 'ip-my', 'agentnet-th': 'dd-th', 'agentnet-vn': 'bds-vn' };
  var SIZES = { web: [1440, 900], mweb: [390, 697], app: [390, 797] };
  var FMT = { web: 'Desktop web', mweb: 'Mobile web', app: 'App' };
  var TABS = ['map', 'matrix', 'nav', 'heat'];

  var el = function (id) { return document.getElementById(id); };
  var main = el('ex-main'), detail = el('ex-detail'), statusEl = el('ex-status');
  var selP = el('ex-persona'), selB = el('ex-brand'), inQ = el('ex-q');
  var state = { p: '', b: IA.reference, t: 'map', q: '', med: {}, st: {}, sel: '', open: {}, hide: true, pm: 'web', all: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function refBrand(z) { return z === 'agent' || z === 'dev' ? 'agentnet-sg' : 'pg-sg'; }
  function effBrand(n, b) {
    var sup = n.z === 'agent' || n.z === 'dev';
    if (sup && SUPPLY_OF[b]) return SUPPLY_OF[b];
    if (!sup && CONSUMER_OF[b]) return CONSUMER_OF[b];
    return b;
  }
  function stat(n, b, mi) {
    var eb = effBrand(n, b), o = n.b && n.b[eb] && n.b[eb].m;
    if (o && o.charAt(mi) && o.charAt(mi) !== '-') return o.charAt(mi);
    var base = n.m.charAt(mi);
    if (eb !== refBrand(n.z) && (base === 'o' || base === 'r')) return 'i';
    return base;
  }
  function brandData(n, b) { var eb = effBrand(n, b); return (n.b && n.b[eb]) || null; }
  function labelOf(n, b) { var d = brandData(n, b); return (d && d.l) || n.l; }
  function pathOf(n) { var out = [], x = n; while (x) { out.unshift(x); x = x.p ? BY[x.p] : null; } return out; }
  var PRESENT = 'orip';

  // ---------- persona weights ----------
  var PW = {};
  function weightsFor(pid) {
    if (PW[pid]) return PW[pid];
    var p = IA.personas[pid];
    var role = IA.roles[p.role];
    var t = { c: role.c.slice(), r: role.r.slice(), o: role.o.slice() };
    var drop = {};
    (p.drop || []).forEach(function (x) { drop[x] = 1; });
    ['c', 'r', 'o'].forEach(function (k) { t[k] = t[k].filter(function (x) { return !drop[x]; }); });
    (p.add || []).forEach(function (x) { if (t.c.indexOf(x) < 0 && t.r.indexOf(x) < 0 && t.o.indexOf(x) < 0) t.r.push(x); });
    var tb = {};
    IA.tasks.forEach(function (x) { tb[x.id] = x; });
    var w = {};
    var bump = function (id, v) { if (!(w[id] >= v)) w[id] = v; };
    ['c', 'r', 'o'].forEach(function (k) {
      t[k].forEach(function (tid) {
        var task = tb[tid];
        if (!task) return;
        task.path.forEach(function (nid) {
          bump(nid, IA.weights[k]);
          var n = BY[nid];
          while (n && n.p) { bump(n.p, IA.weights[k] * 0.8); n = BY[n.p]; }
        });
      });
    });
    return (PW[pid] = { w: w, t: t, tb: tb });
  }
  function weight(n) { return state.p ? weightsFor(state.p).w[n.id] || 0 : 1; }
  function band(v) { return v >= 0.8 ? 'core' : v >= 0.5 ? 'regular' : v >= 0.25 ? 'occasional' : 'none'; }
  var BAND = { core: 'Core', regular: 'Regular', occasional: 'Occasional', none: 'Not used' };

  // ---------- filtering ----------
  var BLOB = {};
  function blob(n) {
    if (BLOB[n.id]) return BLOB[n.id];
    var parts = [n.id, n.l, n.s, n.k, (ZBY[n.z] || {}).label];
    (n.act || []).forEach(function (x) { parts.push(x); });
    Object.keys(n.b || {}).forEach(function (k) { var d = n.b[k]; parts.push(d.l, d.route, d.note); (d.mods || []).slice(0, 6).forEach(function (m) { parts.push(m); }); });
    return (BLOB[n.id] = parts.filter(Boolean).join(' ').toLowerCase());
  }
  function passes(n) {
    if (state.q) { var terms = state.q.split(/\s+/); for (var i = 0; i < terms.length; i++) if (blob(n).indexOf(terms[i]) < 0) return false; }
    var meds = Object.keys(state.med), sts = Object.keys(state.st);
    if (meds.length || sts.length) {
      var ok = false, use = meds.length ? meds : MEDS.map(function (m) { return m.id; });
      use.forEach(function (m) {
        var c = stat(n, state.b, MIDX[m]);
        if (sts.length ? state.st[c] : PRESENT.indexOf(c) >= 0) ok = true;
      });
      if (!ok) return false;
    }
    if (state.p && state.hide && weight(n) < 0.25) return false;
    return true;
  }
  function hasFilter() { return !!(state.q || Object.keys(state.med).length || Object.keys(state.st).length || (state.p && state.hide)); }
  function visible() {
    var vis = {}, ctx = {}, count = 0;
    NODES.forEach(function (n) { if (passes(n)) { vis[n.id] = 1; count++; } });
    Object.keys(vis).forEach(function (id) { var n = BY[id]; while (n && n.p) { if (!vis[n.p]) ctx[n.p] = 1; n = BY[n.p]; } });
    return { vis: vis, ctx: ctx, count: count };
  }

  // ---------- small parts ----------
  function cell(letter, medId, cls) {
    return '<span class="cell cell--' + (letter === '-' ? 'na' : letter) + (cls ? ' ' + cls : '') + '" title="' + esc((MSHORT[medId] || '') + ': ' + ((STATW[letter] || {}).label || '')) + '">' + (letter === '-' ? '–' : letter.toUpperCase()) + '</span>';
  }
  function stChip(letter, label) { return '<span class="st st--' + (letter === '-' ? 'na' : letter) + '" title="' + esc((STATW[letter] || {}).desc || '') + '"><b aria-hidden="true">' + (letter === '-' ? '–' : letter.toUpperCase()) + '</b><span>' + esc(label || (STATW[letter] || {}).label || '') + '</span></span>'; }
  function dots(n) { return MEDS.map(function (m, i) { return cell(stat(n, state.b, i), m.id); }).join(''); }

  // ---------- map (tree) ----------
  function rowHTML(n, set, auto) {
    var kids = (KIDS[n.id] || []).filter(function (k) { return set.vis[k.id] || set.ctx[k.id]; });
    var open = auto || state.all ? true : !!state.open[n.id];
    var v = weight(n), dim = state.p && v < 0.25;
    var caret = kids.length ? '<button type="button" class="tr__caret" data-caret="' + esc(n.id) + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Collapse ' : 'Expand ') + esc(n.l) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>' : '<span class="tr__caret"></span>';
    var w = state.p ? '<span class="tr__w" title="' + esc(BAND[band(v)]) + '"><i style="width:' + Math.round(v * 100) + '%"></i></span>' : '<span></span>';
    var h = '<li><div class="tr' + (state.sel === n.id ? ' is-sel' : '') + (dim ? ' is-dim' : '') + '" data-id="' + esc(n.id) + '">' + caret + '<button type="button" class="tr__name" data-sel="' + esc(n.id) + '"' + (state.sel === n.id ? ' aria-current="true"' : '') + '>' + esc(labelOf(n, state.b)) + '<small>' + esc(n.k) + (kids.length ? ' · ' + kids.length : '') + '</small></button><span class="tr__dots">' + dots(n) + '</span>' + w + '</div>';
    if (kids.length && open) h += '<ul>' + kids.map(function (k) { return rowHTML(k, set, auto); }).join('') + '</ul>';
    return h + '</li>';
  }
  function renderMap(set) {
    var auto = hasFilter();
    var out = '<div class="tools-row"><button type="button" class="btn btn--ghost btn--sm" data-act="expand">Expand all</button><button type="button" class="btn btn--ghost btn--sm" data-act="collapse">Collapse all</button>';
    if (state.p) out += '<label class="vw-toggle"><input type="checkbox" data-act="hide"' + (state.hide ? ' checked' : '') + '> Hide nodes this persona rarely uses</label>';
    out += '<span class="tools-key">Columns: ' + MEDS.map(function (m) { return esc(m.short); }).join(' · ') + '</span></div>';
    var any = false;
    ZONES.forEach(function (z) {
      var roots = (KIDS[''] || []).filter(function (n) { return n.z === z.id && (set.vis[n.id] || set.ctx[n.id]); });
      if (!roots.length) return;
      any = true;
      out += '<h2 class="tz"><span class="chip tone-' + esc(z.tone) + '">' + esc(z.label) + '</span><small>' + esc(z.desc) + '</small></h2><ul class="tree">' + roots.map(function (n) { return rowHTML(n, set, auto); }).join('') + '</ul>';
    });
    if (!any) out += '<p class="callout callout--grey"><span class="callout__label">No match</span> Nothing matches these filters. Clear a filter or choose a different product.</p>';
    return out;
  }

  // ---------- matrix ----------
  function flat(set) {
    var out = [];
    var walk = function (n, d) {
      if (!(set.vis[n.id] || set.ctx[n.id])) return;
      out.push({ n: n, d: d });
      (KIDS[n.id] || []).forEach(function (k) { walk(k, d + 1); });
    };
    ZONES.forEach(function (z) { (KIDS[''] || []).filter(function (n) { return n.z === z.id; }).forEach(function (n) { walk(n, 0); }); });
    return out;
  }
  function renderMatrix(set) {
    var rows = flat(set), lastZone = '';
    var h = '<div class="mx-wrap" tabindex="0" role="region" aria-label="Matrix of nodes by medium"><table class="mx"><thead><tr><th scope="col">Node</th>' + MEDS.map(function (m) { return '<th scope="col" title="' + esc(m.desc) + '">' + esc(m.short) + '</th>'; }).join('') + (state.p ? '<th scope="col">Use</th>' : '') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var n = r.n;
      if (n.z !== lastZone) { lastZone = n.z; h += '<tr class="mx-z"><th colspan="' + (MEDS.length + 1 + (state.p ? 1 : 0)) + '" scope="colgroup">' + esc((ZBY[n.z] || {}).label) + '</th></tr>'; }
      var v = weight(n);
      h += '<tr data-sel="' + esc(n.id) + '" class="' + (state.sel === n.id ? 'is-sel ' : '') + (state.p && v < 0.25 ? 'is-dim' : '') + '"><th scope="row" style="padding-left:' + (10 + r.d * 16) + 'px"><button type="button" class="tr__name" data-sel="' + esc(n.id) + '">' + esc(labelOf(n, state.b)) + '</button></th>' + MEDS.map(function (m, i) { return '<td class="c">' + cell(stat(n, state.b, i), m.id) + '</td>'; }).join('') + (state.p ? '<td><span class="band band--' + band(v) + '">' + esc(BAND[band(v)]) + '</span></td>' : '') + '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  // ---------- navigation models ----------
  function navItems(items) {
    return '<ul>' + items.map(function (it) {
      var lab = it.to && BY[it.to] ? '<a href="#n=' + encodeURIComponent(it.to) + '" data-node="' + esc(it.to) + '">' + esc(it.label) + '</a>' : '<span>' + esc(it.label) + '</span>';
      return '<li>' + lab + (it.kids && it.kids.length ? navItems(it.kids) : '') + '</li>';
    }).join('') + '</ul>';
  }
  function navBlock(nv) {
    var evs = (nv.ev || []).map(function (id) { var e = IA.ev[id]; return e ? '<a href="' + esc(e.u) + '" target="_blank" rel="noopener noreferrer">' + esc(e.t) + (e.d ? ' (' + esc(e.d) + ')' : '') + '</a>' : ''; }).join('');
    return '<div class="navm"><h2>' + esc(nv.title) + ' ' + stChip((nv.status || 'i').charAt(0), '') + '<span class="chip tone-blue">' + esc(MSHORT[nv.medium] || nv.medium) + '</span><span class="chip">' + esc((BR[nv.brand] || { short: nv.brand }).short) + '</span></h2>' + (nv.note ? '<p class="note">' + esc(nv.note) + '</p>' : '') + navItems(nv.items || []) + (evs ? '<p class="ev-list">Evidence: ' + evs + '</p>' : '') + '</div>';
  }
  function renderNav() {
    var mine = IA.navs.filter(function (nv) { return nv.brand === state.b; });
    var pair = SUPPLY_OF[state.b] || CONSUMER_OF[state.b];
    var rel = pair ? IA.navs.filter(function (nv) { return nv.brand === pair; }) : [];
    var out = '<p class="wn-note">How people get around. Labels are copied as PropertyGuru shows them, with glosses for Thai and Vietnamese. Click a label to jump to the matching node.</p>';
    if (!mine.length) out += '<p class="callout callout--grey"><span class="callout__label">Not captured</span> No navigation model was recorded for ' + esc((BR[state.b] || {}).label || state.b) + '. Try another product.</p>';
    out += mine.map(navBlock).join('');
    if (rel.length) out += '<h2 class="tz"><span class="chip">' + esc((BR[pair] || {}).label) + '</span><small>The paired ' + (SUPPLY_OF[state.b] ? 'agent' : 'consumer') + ' product</small></h2>' + rel.map(navBlock).join('');
    return out;
  }

  // ---------- persona heatmap ----------
  function renderHeat() {
    var rows = [], max = {};
    Object.keys(IA.personas).forEach(function (pid) {
      var w = weightsFor(pid).w, sums = {};
      ZONES.forEach(function (z) { sums[z.id] = 0; });
      Object.keys(w).forEach(function (nid) { var n = BY[nid]; if (n) sums[n.z] += w[nid]; });
      ZONES.forEach(function (z) { max[z.id] = Math.max(max[z.id] || 0, sums[z.id]); });
      rows.push({ id: pid, p: IA.personas[pid], sums: sums });
    });
    var groups = Object.keys(IA.groups);
    var h = '<p class="wn-note">Each column is scaled to its busiest persona. Click a row to apply that persona as the lens.</p><div class="heat-wrap" tabindex="0" role="region" aria-label="Persona by zone heatmap"><table class="heat-table"><thead><tr><th scope="col">Persona</th>' + ZONES.map(function (z) { return '<th scope="col" class="heat-h"><span>' + esc(z.label.replace(/ \(.*\)/, '')) + '</span></th>'; }).join('') + '<th scope="col">Main media</th></tr></thead><tbody>';
    groups.forEach(function (g) {
      var ps = rows.filter(function (r) { return r.p.g === g; });
      if (!ps.length) return;
      h += '<tr class="heat-g"><th colspan="' + (ZONES.length + 2) + '" scope="colgroup">' + esc(IA.groups[g].label) + '</th></tr>';
      ps.forEach(function (r) {
        h += '<tr data-p="' + esc(r.id) + '"' + (state.p === r.id ? ' class="is-sel"' : '') + '><th scope="row">' + esc(r.p.n) + '</th>' + ZONES.map(function (z) {
          var v = max[z.id] ? r.sums[z.id] / max[z.id] : 0, lvl = v >= 0.75 ? 4 : v >= 0.5 ? 3 : v >= 0.25 ? 2 : v > 0.04 ? 1 : 0;
          return '<td class="heat heat--' + lvl + '" title="' + esc(z.label + ': ' + Math.round(v * 100) + '% of the highest use in this zone') + '"></td>';
        }).join('') + '<td>' + esc(r.p.med.slice(0, 3).map(function (m) { return MSHORT[m] || m; }).join(', ')) + '</td></tr>';
      });
    });
    return h + '</tbody></table></div>';
  }

  // ---------- detail panel ----------
  function evidenceFor(n, b) {
    var eb = effBrand(n, b), d = n.b && n.b[eb], ids = [];
    if (d && d.ev) ids = ids.concat(d.ev);
    (n.pt || []).forEach(function (p) { if (!p.brand || p.brand === eb || p.brand === b) ids = ids.concat(p.caps || []); });
    var seen = {}, out = [];
    ids.forEach(function (id) { if (!seen[id] && IA.ev[id]) { seen[id] = 1; out.push(IA.ev[id]); } });
    return out;
  }
  function previewBrand(n) {
    var b = state.b, sup = n.z === 'agent' || n.z === 'dev';
    if (sup) { b = SUPPLY_OF[b] || b; if (b === 'ipro-my') b = 'agentnet-my'; if (!/^agentnet/.test(b)) b = 'agentnet-sg'; return b; }
    b = CONSUMER_OF[b] || b;
    return ['pg-sg', 'pg-my', 'ip-my', 'dd-th', 'bds-vn'].indexOf(b) < 0 ? 'pg-sg' : b;
  }
  function mountPreview(n) {
    var pv = detail.querySelector('.pv');
    if (!pv || !window.PGProto || !n.pr) return;
    var box = pv.querySelector('.pv__box'), inner = box.firstElementChild, f = state.pm, sz = SIZES[f];
    var width = f === 'web' ? Math.max(200, pv.clientWidth - 2) : 190, k = width / sz[0];
    box.style.width = Math.round(sz[0] * k) + 'px';
    box.style.height = Math.round(sz[1] * k) + 'px';
    inner.style.width = sz[0] + 'px';
    inner.style.height = sz[1] + 'px';
    inner.style.transform = 'scale(' + k + ')';
    var sh = inner.shadowRoot || inner.attachShadow({ mode: 'open' });
    var spec = { layout: n.pr[0], brand: previewBrand(n), p: JSON.parse(JSON.stringify(n.pr[1] || {})), hot: '', ov: n.pr[3] || null };
    var html = '';
    try { html = window.PGProto.render(spec, f); } catch (e) { html = '<p style="padding:16px">Preview unavailable.</p>'; }
    sh.innerHTML = '<link rel="stylesheet" href="' + R + 'assets/css/proto.css"><div>' + html + '</div>';
  }
  function renderDetail() {
    var n = BY[state.sel];
    if (!n) { detail.innerHTML = '<p class="ex-hint">Select a node to see what it is, where it lives, what is on it, how we know and what it looks like.</p>'; return; }
    var b = state.b, eb = effBrand(n, b), d = brandData(n, b);
    var h = '<div class="dp"><p class="path">' + pathOf(n).slice(0, -1).map(function (x) { return '<a href="#n=' + encodeURIComponent(x.id) + '" data-node="' + esc(x.id) + '">' + esc(x.l) + '</a>'; }).join(' › ') + '</p><h2>' + esc(labelOf(n, b)) + '</h2><p><span class="chip tone-' + esc((ZBY[n.z] || {}).tone || 'grey') + '">' + esc((ZBY[n.z] || {}).label) + '</span> <span class="chip">' + esc(n.k) + '</span>' + (n.c ? ' <span class="chip">' + esc({ h: 'High', m: 'Medium', l: 'Low' }[(d && d.c) || n.c] || '') + ' confidence</span>' : '') + (n.added ? ' <span class="chip tone-gold">Added from evidence</span>' : '') + '</p><p>' + esc(n.s) + '</p>';
    if (state.p) {
      var P = IA.personas[state.p], pw = weightsFor(state.p), v = pw.w[n.id] || 0;
      var crossing = [];
      ['c', 'r', 'o'].forEach(function (k) { pw.t[k].forEach(function (tid) { var t = pw.tb[tid]; if (t && t.path.indexOf(n.id) >= 0) crossing.push({ t: t, k: k }); }); });
      h += '<div class="persona-box"><b>For ' + esc(P.n) + ': ' + esc(BAND[band(v)]) + '</b>' + (crossing.length ? '<span>Tasks that cross this node: ' + crossing.map(function (c) { return esc(c.t.l) + ' (' + ({ c: 'core', r: 'regular', o: 'occasional' })[c.k] + ')'; }).join('; ') + '.</span>' : '<span>None of this persona’s tasks cross this node directly' + (v ? ', but a child or parent does.' : '.') + '</span>') + '<a href="' + R + 'ia/persona/' + esc(state.p) + '.html">Open the full persona lens</a></div>';
    }
    h += '<h3>Where it lives, by medium</h3><ul class="meds">' + MEDS.map(function (m, i) {
      var c = stat(n, b, i), lab = (n.lab && n.lab[m.id]) || (d && d.lab && d.lab[m.id]);
      return '<li class="' + (c === '-' ? 'is-off' : '') + '"><span>' + esc(m.short) + '</span><span>' + stChip(c, '') + (lab ? ' <small>shown as “' + esc(lab) + '”</small>' : '') + '</span></li>';
    }).join('') + '</ul>';
    if (eb !== b) h += '<p class="src-meta">Judged on ' + esc((BR[eb] || {}).label || eb) + ', the matching ' + (SUPPLY_OF[b] ? 'agent' : 'consumer') + ' product.</p>';
    if (d && (d.route || d.note || (d.mods && d.mods.length))) {
      h += '<h3>On ' + esc((BR[eb] || {}).short || eb) + '</h3>';
      if (d.route) h += '<p><span class="route">' + esc(d.route) + '</span></p>';
      if (d.note) h += '<p class="why">' + esc(d.note) + '</p>';
      if (d.mods && d.mods.length) h += '<ul class="plain">' + d.mods.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    } else if (eb !== IA.reference && eb !== refBrand(n.z)) {
      h += '<p class="src-meta">Nothing product-specific was recorded for ' + esc((BR[eb] || {}).label || eb) + '. The status above is the reference product’s evidence, downgraded to inferred.</p>';
    }
    if (n.act && n.act.length) h += '<h3>Main actions</h3><ul class="plain">' + n.act.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    var pts = (n.pt || []).filter(function (p) { return !p.brand || p.brand === eb || p.brand === b; }).slice(0, 3);
    if (pts.length) {
      h += '<h3>What the page is made of</h3>' + pts.map(function (p) {
        var mods = (p.mods || []).length ? '<details><summary>' + plural(p.mods.length, 'module') + ' seen</summary><ul>' + p.mods.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>' : '';
        var fil = (p.filters || []).length ? '<details><summary>Filters and options</summary><ul>' + p.filters.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>' : '';
        var act = (p.actions || []).length ? '<details><summary>Actions</summary><ul>' + p.actions.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>' : '';
        return '<div class="pt"><b>' + esc(p.label) + '</b>' + (p.route ? '<span class="route">' + esc(p.route) + '</span>' : '') + (p.note ? '<p>' + esc(p.note) + '</p>' : '') + mods + fil + act + ((p.entry && p.entry.length) ? '<p class="src-meta">Reached from: ' + esc(p.entry.join('; ')) + '</p>' : '') + ((p.exits && p.exits.length) ? '<p class="src-meta">Leads to: ' + esc(p.exits.join('; ')) + '</p>' : '') + '</div>';
      }).join('');
    }
    if (n.chg && n.chg.length) h += '<h3>Corrected by evidence</h3>' + n.chg.map(function (c) { return '<p class="chg"><b>' + esc(c.f === 's' ? 'Description' : c.f === 'm' ? 'Status' : c.f === 'l' ? 'Label' : c.f === 'k' ? 'Kind' : 'Confidence') + ' changed.</b> ' + esc(c.why) + '</p>'; }).join('');
    if (n.pr && window.PGProto) {
      h += '<h3>What it looks like</h3><div class="pv"><div class="pv__tabs" role="group" aria-label="Preview format">' + ['web', 'mweb', 'app'].map(function (f) { return '<button type="button" data-pm="' + f + '" aria-pressed="' + (state.pm === f) + '">' + esc(FMT[f]) + '</button>'; }).join('') + '</div><div class="pv__box"><div class="pv__inner"></div></div><p class="src-meta">A reconstruction rebuilt from public evidence, with sample content. Not a PropertyGuru file.</p></div>';
    }
    var used = (IA.usedIn || {})[n.id];
    if (used && used.length) h += '<h3>Used in these prototype steps</h3><ul class="plain">' + used.map(function (u) { var pr = IA.protos[u[0]]; return pr ? '<li><a href="' + R + 'ia/prototype/' + esc(pr.id) + '.html#s=' + u[1] + '">' + esc(pr.title) + '</a> <span class="src-meta">step ' + u[1] + '</span></li>' : ''; }).join('') + '</ul>';
    if (n.tasks && n.tasks.length) {
      var tb = {};
      IA.tasks.forEach(function (x) { tb[x.id] = x; });
      h += '<h3>Tasks that pass through it</h3><ul class="plain">' + n.tasks.map(function (t) { return tb[t] ? '<li>' + esc(tb[t].l) + '</li>' : ''; }).join('') + '</ul>';
    }
    var kids = KIDS[n.id] || [];
    if (kids.length) h += '<h3>Inside it</h3><ul class="plain">' + kids.map(function (k) { return '<li><a href="#n=' + encodeURIComponent(k.id) + '" data-node="' + esc(k.id) + '">' + esc(k.l) + '</a></li>'; }).join('') + '</ul>';
    var evs = evidenceFor(n, b);
    if (evs.length) h += '<h3>How we know</h3><ul class="ev-links">' + evs.slice(0, 8).map(function (e) { return '<li><a href="' + esc(e.u) + '" target="_blank" rel="noopener noreferrer">' + esc(e.t) + '</a><span>' + esc([e.p, e.d, e.v].filter(Boolean).join(' · ')) + '</span></li>'; }).join('') + '</ul>';
    else h += '<h3>How we know</h3><p class="src-meta">No dated capture is attached to this node for ' + esc((BR[eb] || {}).short || eb) + '. Its status comes from the reference product or from reasoning.</p>';
    var others = Object.keys(n.b || {}).filter(function (k) { return k !== eb; });
    if (others.length) h += '<h3>Other products</h3><ul class="meds">' + others.map(function (k) { var o = n.b[k], bm = o.m || n.m; return '<li><span>' + esc((BR[k] || { short: k }).short) + '</span><span>' + MEDS.map(function (m, i) { return bm.charAt(i) !== '-' ? cell(bm.charAt(i), m.id) : ''; }).join('') + (o.note ? '<br><small>' + esc(o.note) + '</small>' : '') + '</span></li>'; }).join('') + '</ul>';
    h += '</div>';
    detail.innerHTML = h;
    mountPreview(n);
  }

  // ---------- controls ----------
  function renderControls() {
    el('ex-med').innerHTML = MEDS.map(function (m) { return '<button type="button" class="filter-chip" data-med="' + m.id + '" aria-pressed="' + !!state.med[m.id] + '" title="' + esc(m.desc) + '">' + esc(m.short) + '</button>'; }).join('');
    el('ex-stat').innerHTML = IA.status.filter(function (s) { return s.id !== '-'; }).map(function (s) { return '<button type="button" class="filter-chip" data-st="' + s.id + '" aria-pressed="' + !!state.st[s.id] + '" title="' + esc(s.desc) + '">' + stChip(s.id, s.label) + '</button>'; }).join('') + '<button type="button" class="btn btn--ghost btn--sm" data-act="clear">Clear filters</button>';
    selP.value = state.p;
    selB.value = state.b;
    inQ.value = state.q;
  }
  function render() {
    var set = visible();
    root.setAttribute('data-ready', '1');
    TABS.forEach(function (t) { var b = el('ex-t-' + (t === 'nav' ? 'nav' : t)); if (b) b.setAttribute('aria-selected', t === state.t); });
    var who = state.p ? ' for ' + IA.personas[state.p].n : '';
    statusEl.textContent = state.t === 'nav' || state.t === 'heat' ? '' : 'Showing ' + set.count + ' of ' + NODES.length + ' nodes' + who + ' on ' + (BR[state.b] || {}).label + '.';
    main.innerHTML = state.t === 'map' ? renderMap(set) : state.t === 'matrix' ? renderMatrix(set) : state.t === 'nav' ? renderNav() : renderHeat();
    renderControls();
    renderDetail();
  }

  // ---------- hash ----------
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    var oldSel = state.sel;
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
      if (k === 'p') state.p = IA.personas[v] ? v : '';
      if (k === 'b' && BR[v]) state.b = v;
      if (k === 't' && TABS.indexOf(v) >= 0) state.t = v;
      if (k === 'n') state.sel = BY[v] ? v : '';
      if (k === 'q') state.q = v.toLowerCase();
      if (k === 'm') { state.med = {}; v.split(',').forEach(function (x) { if (MIDX[x] !== undefined) state.med[x] = 1; }); }
      if (k === 's') { state.st = {}; v.split(',').forEach(function (x) { if (STATW[x]) state.st[x] = 1; }); }
    });
    if (state.p && h.indexOf('b=') < 0) state.b = IA.personas[state.p].brand || state.b;
    if (state.sel && state.sel !== oldSel) { var n = BY[state.sel]; while (n && n.p) { state.open[n.p] = 1; n = BY[n.p]; } }
  }
  function writeHash() {
    var parts = [];
    if (state.p) parts.push('p=' + encodeURIComponent(state.p));
    if (state.b !== IA.reference) parts.push('b=' + encodeURIComponent(state.b));
    if (state.t !== 'map') parts.push('t=' + state.t);
    if (state.sel) parts.push('n=' + encodeURIComponent(state.sel));
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (Object.keys(state.med).length) parts.push('m=' + Object.keys(state.med).join(','));
    if (Object.keys(state.st).length) parts.push('s=' + Object.keys(state.st).join(','));
    try { history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  function change() { writeHash(); render(); }
  function select(id) {
    state.sel = id;
    var n = BY[id];
    while (n && n.p) { state.open[n.p] = 1; n = BY[n.p]; }
    change();
    if (window.matchMedia && window.matchMedia('(max-width: 1100px)').matches) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- events ----------
  main.addEventListener('click', function (e) {
    var t = e.target;
    var caret = t.closest('[data-caret]');
    if (caret) { var id = caret.getAttribute('data-caret'); state.open[id] = !state.open[id]; render(); return; }
    var sel = t.closest('[data-sel]');
    if (sel) { select(sel.getAttribute('data-sel')); return; }
    var act = t.closest('[data-act]');
    if (act) {
      var a = act.getAttribute('data-act');
      if (a === 'expand') { state.all = true; render(); }
      if (a === 'collapse') { state.all = false; state.open = {}; (KIDS[''] || []).forEach(function (n) { state.open[n.id] = 1; }); render(); }
      return;
    }
    var node = t.closest('[data-node]');
    if (node) { e.preventDefault(); state.t = 'map'; select(node.getAttribute('data-node')); return; }
    var pr = t.closest('tr[data-p]');
    if (pr) { state.p = pr.getAttribute('data-p'); state.b = IA.personas[state.p].brand || state.b; state.t = 'map'; change(); }
  });
  main.addEventListener('change', function (e) {
    if (e.target.matches('[data-act="hide"]')) { state.hide = e.target.checked; change(); }
  });
  detail.addEventListener('click', function (e) {
    var t = e.target;
    var node = t.closest('[data-node]');
    if (node) { e.preventDefault(); select(node.getAttribute('data-node')); return; }
    var pm = t.closest('[data-pm]');
    if (pm) { state.pm = pm.getAttribute('data-pm'); renderDetail(); }
  });
  root.addEventListener('click', function (e) {
    var t = e.target;
    var med = t.closest('[data-med]');
    if (med) { var m = med.getAttribute('data-med'); if (state.med[m]) delete state.med[m]; else state.med[m] = 1; change(); return; }
    var st = t.closest('[data-st]');
    if (st) { var s = st.getAttribute('data-st'); if (state.st[s]) delete state.st[s]; else state.st[s] = 1; change(); return; }
    var tab = t.closest('[data-tab]');
    if (tab) { state.t = tab.getAttribute('data-tab'); change(); return; }
    var act = t.closest('.ex-chips [data-act="clear"]');
    if (act) { state.med = {}; state.st = {}; state.q = ''; change(); }
  });
  selP.addEventListener('change', function () { state.p = selP.value; if (state.p) state.b = IA.personas[state.p].brand || state.b; change(); });
  selB.addEventListener('change', function () { state.b = selB.value; change(); });
  var qT = 0;
  inQ.addEventListener('input', function () { clearTimeout(qT); qT = setTimeout(function () { state.q = inQ.value.trim().toLowerCase(); change(); }, 140); });
  window.addEventListener('hashchange', function () { readHash(); render(); });

  (KIDS[''] || []).forEach(function (n) { state.open[n.id] = 1; });
  readHash();
  render();
})();
