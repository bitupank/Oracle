// Data-driven pages. Every renderer tolerates missing/partial data because several research agents write the JSON.
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, COUNTRY_NAMES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E, plural } from '../lib/content.mjs';
import { renderLayout, crumbs, relPath, rootPrefix } from './layout.mjs';
import { C } from '../lib/svg.mjs';
import { registerInfographics } from '../infographics/index.mjs';

const arr = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);
const str = (v) => (v === null || v === undefined ? '' : String(v));
const ok = (d) => d && !d.__invalid;

// Agents sometimes store "2026-10-09 (accessed 2026-11-03)" in date fields; show only the part before the first parenthesis.
const cleanDate = (d) => str(d).split(/\s*\(/)[0].trim();
export function srcLink(s, { short = false } = {}) {
  if (!s) return '';
  const label = short ? s.publisher || s.title || s.url : [s.publisher, s.title].filter(Boolean).join(' — ') || s.url;
  const cd = cleanDate(s.date);
  const date = cd ? ` <span class="src-meta">(${E(cd)})</span>` : '';
  return s.url ? `<a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(label)}</a>${date}` : `${E(label)}${date}`;
}
const srcText = (s) => (s ? [s.publisher, s.title].filter(Boolean).join(' — ') + (s.url ? ` <${s.url}>` : '') : '');

// Strips the "Illustrative composite — not from a real interview:" label and the quotation marks around the quote itself.
const cleanQuote = (q) => {
  let t = str(q).trim();
  const m = t.match(/^illustrative composite[^:“"]*[:—-]\s*["“]?([\s\S]*?)["”]?$/i);
  if (m) t = m[1];
  return t.replace(/^["“]+|["”]+$/g, '').trim();
};

export const PERSONA_GROUP = {
  'home-seeker': { label: 'Home seekers', tone: 'red' },
  agent: { label: 'Agents', tone: 'navy' },
  developer: { label: 'Developers', tone: 'orange' },
  finance: { label: 'Lenders & brokers', tone: 'green' },
  owner: { label: 'Owners & landlords', tone: 'purple' },
  internal: { label: 'Inside PropertyGuru', tone: 'grey' },
  stakeholder: { label: 'Regulators & stakeholders', tone: 'gold' },
};
const GROUP = PERSONA_GROUP;
const GLOSS_CATS = {
  'sg-property': 'Singapore property', 'my-property': 'Malaysia property', 'th-property': 'Thailand property', 'vn-property': 'Vietnam property', 'id-property': 'Indonesia property',
  'property-general': 'Property basics', finance: 'Finance & deals', 'portal-business': 'Portal business', 'product-tech': 'Product & tech', regulation: 'Regulation & law', company: 'Company & brands',
};

export function shell(ctx, route, cat, title, description, inner, { crumbItems, bodyClass = '' } = {}) {
  const c = CATEGORIES[cat] || { title: cat };
  const R = rootPrefix(route);
  const items = crumbItems || [{ label: c.title, href: `${R}${cat}/index.html` }, { label: title }];
  return renderLayout(ctx, { route, title, description, main: `${crumbs(route, items)}${inner}`, currentCat: cat, bodyClass });
}
export function head(cat, title, lede, ic) {
  const c = CATEGORIES[cat] || { tone: 'red', icon: 'file' };
  return `<div class="cat-head tone-${c.tone}"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon(ic || c.icon, { size: 30 })}</span><div><h1>${E(title)}</h1><p>${E(lede)}</p></div></div>`;
}
function chipsRow(items, filterName) {
  return `<div class="filter-row" role="group" aria-label="Filter by ${filterName}">${items
    .map((i) => `<button type="button" class="filter-chip" data-filter="${filterName}" data-value="${E(i.value)}" aria-pressed="false">${E(i.label)}</button>`)
    .join('')}</div>`;
}
const initials = (name) => str(name).split(/[\s&,/-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

// ---------------- Glossary ----------------
function glossaryPage(ctx, terms) {
  const route = 'glossary/index.html';
  const sorted = [...terms].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
  const byTerm = new Map(sorted.map((t) => [t.term.toLowerCase(), t]));
  const letters = {};
  for (const t of sorted) {
    const l = (t.term[0] || '#').toUpperCase().replace(/[^A-Z]/g, '#');
    (letters[l] ||= []).push(t);
  }
  const cats = [...new Set(sorted.map((t) => t.category))].filter(Boolean);
  const nav = Object.keys(letters).map((l) => `<a class="chip tone-grey" href="#letter-${l === '#' ? 'num' : l}">${l}</a>`).join(' ');
  const body = Object.entries(letters)
    .map(([l, list]) => `<h2 class="gl-letter" id="letter-${l === '#' ? 'num' : l}">${l}</h2>${list
      .map((t) => {
        const rel = arr(t.related)
          .map((r) => {
            const x = byTerm.get(str(r).toLowerCase());
            return x ? `<a href="#${E(x.slug)}">${E(x.term)}</a>` : '';
          })
          .filter(Boolean)
          .join(', ');
        const countries = arr(t.countries).map((c) => `<span class="chip tone-grey">${E(c)}</span>`).join('');
        return `<article class="gl-item" id="${E(t.slug)}" data-cat="${E(t.category)}" data-text="${E((t.term + ' ' + arr(t.aka).join(' ') + ' ' + t.definition + ' ' + str(t.whyItMatters)).toLowerCase())}"><h3>${E(t.term)}${arr(t.aka).length ? `<span class="aka">also: ${E(arr(t.aka).join(', '))}</span>` : ''}<span class="chip tone-${t.category === 'regulation' ? 'red' : 'blue'}">${E(GLOSS_CATS[t.category] || t.category || '')}</span>${countries}</h3><p>${E(t.definition)}</p>${t.whyItMatters ? `<p class="why"><strong>Why it matters:</strong> ${E(t.whyItMatters)}</p>` : ''}${t.example ? `<p class="why"><strong>Example:</strong> ${E(t.example)}</p>` : ''}${rel ? `<p class="why"><strong>Related:</strong> ${rel}</p>` : ''}${t.source ? `<p class="why"><span class="src-meta">Source: ${srcLink(t.source, { short: true })}</span></p>` : ''}</article>`;
      })
      .join('')}`)
    .join('');
  const main = `${head('glossary', 'Glossary', 'Terms of art from Southeast Asian property, portal economics, finance, regulation and tech, in plain words.', 'book')}
<div class="toolbar"><input type="search" id="gl-q" placeholder="Search ${terms.length} terms (try: stamp duty, ARPA, off-plan)" aria-label="Search glossary"><span class="chip tone-grey" id="gl-count"></span></div>
${chipsRow(cats.map((c) => ({ value: c, label: GLOSS_CATS[c] || c })), 'cat')}
<p style="display:flex;flex-wrap:wrap;gap:6px">${nav}</p>
<div id="gl-body">${body}</div>
<script>window.addEventListener('DOMContentLoaded',function(){PGFilter({input:'#gl-q',items:'.gl-item',chips:'.filter-chip',counter:'#gl-count',onApply:function(){document.querySelectorAll('.gl-letter').forEach(function(h){var n=h.nextElementSibling,any=false;while(n&&n.classList.contains('gl-item')){if(!n.hidden)any=true;n=n.nextElementSibling}h.hidden=!any})}})});</script>`;
  return renderLayout(ctx, { route, title: 'Glossary', description: 'Plain-language glossary of property, portal, finance, regulation and tech terms.', main: `${crumbs(route, [{ label: 'Glossary' }])}${main}`, currentCat: 'glossary' });
}

// ---------------- Personas ----------------
function personaAvatar(ctx, p, R, size = 64) {
  const g = GROUP[p.group] || GROUP.stakeholder;
  if (ctx.personaImages.has(p.id)) return `<img class="avatar" src="${R}assets/images/personas/${E(p.id)}.jpg" alt="" width="${size}" height="${size}" loading="lazy">`;
  return `<span class="avatar tone-${g.tone}" aria-hidden="true">${E(initials(p.name))}</span>`;
}
function personaCard(ctx, p, route) {
  const R = rootPrefix(route);
  const g = GROUP[p.group] || GROUP.stakeholder;
  const countries = arr(p.countries);
  return `<a class="card persona-card tone-${g.tone}" href="${R}users/personas/${E(p.id)}.html" data-group="${E(p.group)}" data-country="${E(countries.join(' '))}" data-text="${E((p.name + ' ' + p.archetype + ' ' + str(p.tagline) + ' ' + str(p.snapshot && p.snapshot.occupation)).toLowerCase())}">${personaAvatar(ctx, p, R)}<div><h3>${E(p.name)}</h3><div class="arch">${E(p.archetype)}</div><div class="meta-row" style="margin-top:6px"><span class="chip tone-${g.tone}">${E(g.label)}</span>${countries.map((c) => `<span class="chip tone-grey">${E(c)}</span>`).join('')}</div><p class="tag">${E(str(p.tagline).replace(/^["“”]|["“”]$/g, ''))}</p></div></a>`;
}
function list(items, cls = '') {
  const a = arr(items).filter(Boolean);
  return a.length ? `<ul${cls ? ` class="${cls}"` : ''}>${a.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : '<p class="src-meta">Not documented.</p>';
}
function personaIndex(ctx, personas) {
  const route = 'users/personas/index.html';
  const groups = [...new Set(personas.map((p) => p.group))].filter(Boolean);
  const countries = [...new Set(personas.flatMap((p) => arr(p.countries)))].filter(Boolean);
  const main = `${head('users', 'Personas', `${plural(personas.length, 'evidence-informed proto-persona')} across home seekers, agents, developers, lenders and internal teams. Built from public data, not interviews.`, 'people')}
<aside class="callout callout--blue"><p><span class="callout__label">Read this first</span> These are <strong>proto-personas</strong>: composite archetypes assembled from regulator statistics, published consumer research and public job descriptions. Names are fictional. Quotes are illustrative. Use them to frame research, then validate them with real people (see <a href="${relPath(route, 'users/research-gaps-and-validation-plan.html')}">the validation plan</a>).</p></aside>
<div class="toolbar"><input type="search" id="p-q" placeholder="Search personas (try: first-time buyer, agent, developer)" aria-label="Search personas"><span class="chip tone-grey" id="p-count"></span></div>
${chipsRow(groups.map((g) => ({ value: g, label: (GROUP[g] || { label: g }).label })), 'group')}
${chipsRow(countries.map((c) => ({ value: c, label: COUNTRY_NAMES[c] || c })), 'country')}
<h2 class="visually-hidden">Persona cards</h2>
<div class="grid grid--3" id="p-grid">${personas.map((p) => personaCard(ctx, p, route)).join('')}</div>
<script>window.addEventListener('DOMContentLoaded',function(){PGFilter({input:'#p-q',items:'#p-grid .card',chips:'.filter-chip',counter:'#p-count'})});</script>`;
  return renderLayout(ctx, { route, title: 'Personas', description: 'Evidence-informed proto-personas for PropertyGuru users.', main: `${crumbs(route, [{ label: 'Users & personas', href: '../index.html' }, { label: 'Personas' }])}${main}`, currentCat: 'users' });
}
function personaDetail(ctx, p, i, all) {
  const route = `users/personas/${p.id}.html`;
  const R = rootPrefix(route);
  const g = GROUP[p.group] || GROUP.stakeholder;
  const snap = p.snapshot || {};
  const kv = [
    ['Group', g.label], ['Countries', arr(p.countries).map((c) => COUNTRY_NAMES[c] || c).join(', ')], ['Age', snap.age], ['Role', snap.occupation], ['Household', snap.household],
    ['Income', snap.income], ['Location', snap.location], ['Languages', arr(snap.languages).join(', ')], ['Devices', arr(snap.devices).join(', ')],
  ].filter(([, v]) => v);
  const prev = i > 0 ? all[i - 1] : null;
  const next = i < all.length - 1 ? all[i + 1] : null;
  const portrait = ctx.personaImages.has(p.id) ? `<img class="portrait" src="${R}assets/images/personas/${E(p.id)}.jpg" alt="Illustration of ${E(p.name)}, ${E(p.archetype)}" width="640" height="640">` : `<div class="portrait tone-${g.tone}" aria-hidden="true">${E(initials(p.name))}</div>`;
  const evidence = arr(p.evidence)
    .map((e) => `<li>${E(e.claim)} <span class="src-meta">— ${srcLink(e.source, { short: true })}</span></li>`)
    .join('');
  const block = (title, items) => `<section class="pl-block"><h2>${E(title)}</h2>${list(items)}</section>`;
  const inner = `<div class="persona-detail tone-${g.tone}">
<aside class="persona-side">${portrait}<ul class="kv">${kv.map(([k, v]) => `<li><b>${E(k)}</b><span>${E(v)}</span></li>`).join('')}</ul>${p.marketSizeNote ? `<p style="font-size:13px;color:var(--muted);margin-top:12px"><strong>Segment size:</strong> ${E(p.marketSizeNote)}</p>` : ''}</aside>
<article>
<span class="eyebrow">${icon('people', { size: 16 })} ${E(g.label)} · ${E(p.archetype)}</span>
<h1 style="font-size:clamp(30px,4vw,40px);margin:10px 0 8px">${E(p.name)}</h1>
<div class="meta-row" style="margin-bottom:18px"><span class="chip tone-${p.confidence === 'high' ? 'green' : p.confidence === 'medium' ? 'orange' : 'red'}">${icon('shield', { size: 13 })} ${E(str(p.confidence || 'low'))} confidence</span><span class="chip tone-grey">Proto-persona</span></div>
${p.quote ? `<blockquote class="persona-quote">${E(cleanQuote(p.quote))}<small>Illustrative composite — not from a real interview.</small></blockquote>` : ''}
<div class="grid grid--2" style="gap:0 36px">
<div>${block('Goals', p.goals)}${block('Jobs to be done', p.jobsToBeDone)}${block('Frustrations', p.frustrations)}${block('Behaviours', p.behaviours)}</div>
<div>${block('Channels and tools', p.channels)}${block('How they decide', p.decisionCriteria)}${block('What they need from PropertyGuru', p.needsFromPropertyGuru)}${block('Design implications', p.designImplications)}</div>
</div>
${block('Success looks like', p.successMetrics)}${block('Risks and unknowns', p.risks)}
<section class="pl-block"><h2>Evidence behind this persona</h2>${evidence ? `<ul>${evidence}</ul>` : '<p class="src-meta">No sourced evidence recorded.</p>'}</section>
<nav class="pager" aria-label="More personas">${prev ? `<a class="prev" href="${prev.id}.html"><small>← Previous persona</small>${E(prev.name)} · ${E(prev.archetype)}</a>` : '<span></span>'}${next ? `<a class="next" href="${next.id}.html"><small>Next persona →</small>${E(next.name)} · ${E(next.archetype)}</a>` : '<span></span>'}</nav>
</article></div>`;
  return renderLayout(ctx, { route, title: `${p.name} — ${p.archetype}`, description: str(p.tagline), main: `${crumbs(route, [{ label: 'Users & personas', href: `${R}users/index.html` }, { label: 'Personas', href: 'index.html' }, { label: p.name }])}${inner}`, currentCat: 'users' });
}

// ---------------- Journeys ----------------
function emotionCurve(j) {
  const st = arr(j.stages);
  if (st.length < 2) return '';
  const w = Math.max(640, st.length * 130);
  const h = 190;
  const padX = 50;
  const x = (i) => padX + ((w - padX * 2) / (st.length - 1)) * i;
  const y = (e) => 30 + (5 - Math.max(1, Math.min(5, Number(e) || 3))) * 30;
  const pts = st.map((s, i) => [x(i), y(s.emotion), Number(s.emotion) || 3]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
  const col = (e) => (e >= 4 ? C.green : e <= 2 ? C.red : C.gold);
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Emotion curve across the stages of ${E(j.title)}"><rect x="0" y="${y(3.5)}" width="${w}" height="60" fill="${C.grey2}"/>${[5, 3, 1].map((e) => `<text x="8" y="${y(e) + 4}" font-size="11" fill="${C.muted}">${e === 5 ? 'delighted' : e === 3 ? 'neutral' : 'frustrated'}</text>`).join('')}<path d="${d}" fill="none" stroke="${C.red}" stroke-width="3" stroke-linejoin="round"/>${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="${col(p[2])}" stroke="#fff" stroke-width="3"><title>${E(st[i].name)}: ${p[2]}/5</title></circle><text x="${p[0]}" y="${h - 14}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${C.ink2}">${E(st[i].name)}</text>`).join('')}</svg>`;
}
function journeysPage(ctx, journeys, personasById) {
  const route = 'users/journeys/index.html';
  const body = journeys
    .map((j) => {
      const p = personasById.get(j.personaId);
      const stages = arr(j.stages)
        .map((s) => `<div class="stage"><h4>${E(s.name)}</h4><p style="margin:0 0 6px;color:var(--ink-2)">${E(s.goal)}</p>${arr(s.actions).length ? `<h5>Actions</h5>${list(s.actions)}` : ''}${arr(s.touchpoints).length ? `<h5>Touchpoints</h5>${list(s.touchpoints)}` : ''}${arr(s.thoughts).length ? `<h5>Thinking</h5>${list(s.thoughts)}` : ''}${arr(s.painPoints).length ? `<h5>Pain points</h5>${list(s.painPoints, 'pain')}` : ''}${arr(s.opportunities).length ? `<h5>Opportunities</h5>${list(s.opportunities, 'opp')}` : ''}${s.propertyguruRole ? `<h5>PropertyGuru's role</h5><p style="margin:0">${E(s.propertyguruRole)}</p>` : ''}</div>`)
        .join('');
      const ev = arr(j.evidence).map((e) => `<li>${E(e.claim)} <span class="src-meta">— ${srcLink(e.source, { short: true })}</span></li>`).join('');
      return `<section class="journey" id="${E(j.id)}"><h2 style="font-size:26px">${E(j.title)}</h2><p class="lede" style="font-size:16px">${E(j.scenario)}${p ? ` Persona: <a href="${relPath(route, `users/personas/${p.id}.html`)}">${E(p.name)} (${E(p.archetype)})</a>.` : ''}</p><div class="journey__curve">${emotionCurve(j)}</div><div class="stages">${stages}</div>${ev ? `<details><summary style="cursor:pointer;font-weight:600">Evidence behind this journey</summary><ul>${ev}</ul></details>` : ''}</section>`;
    })
    .join('');
  const toc = journeys.map((j) => `<a class="chip tone-grey" href="#${E(j.id)}">${E(j.title)}</a>`).join(' ');
  const main = `${head('users', 'Journeys', 'Stage-by-stage journeys with emotion curves, pain points and opportunities. Evidence-informed, not interview-based.', 'flow')}<p style="display:flex;gap:6px;flex-wrap:wrap">${toc}</p>${body}`;
  return renderLayout(ctx, { route, title: 'Journeys', description: 'Journey maps for home seekers, agents and developers.', main: `${crumbs(route, [{ label: 'Users & personas', href: '../index.html' }, { label: 'Journeys' }])}${main}`, currentCat: 'users' });
}

// ---------------- Competitors ----------------
const THREAT = { high: 'High', medium: 'Medium', low: 'Low' };
function competitorCards(ctx, comps) {
  return comps
    .map((c) => {
      const tl = str(c.threatToPropertyGuru).toLowerCase();
      const moves = arr(c.recentMoves).slice(0, 2).map((m) => `<li>${E(m.date)} — ${E(m.event)}</li>`).join('');
      const t = c.trafficEstimate && c.trafficEstimate.value !== null && c.trafficEstimate.value !== undefined ? `${Number(c.trafficEstimate.value).toLocaleString('en-US')} ${E(c.trafficEstimate.unit || '')} (${E(c.trafficEstimate.period || '')}; ${E(c.trafficEstimate.method || 'estimate')})` : '';
      return `<article class="card comp-card" id="${E(c.id)}" data-country="${E(arr(c.countries).join(' '))}" data-type="${E(c.type)}" data-threat="${E(tl)}" data-text="${E((c.name + ' ' + str(c.owner) + ' ' + str(c.model) + ' ' + arr(c.keyFeatures).join(' ')).toLowerCase())}"><h3>${E(c.name)}${THREAT[tl] ? `<span class="threat threat--${tl}">${THREAT[tl]} threat</span>` : ''}</h3><div class="meta-row"><span class="chip tone-grey">${E(str(c.type).replace('-', ' '))}</span>${arr(c.countries).map((x) => `<span class="chip tone-blue">${E(x)}</span>`).join('')}</div><dl>${c.owner ? `<dt>Owner</dt><dd>${E(c.owner)}</dd>` : ''}${c.founded ? `<dt>Founded</dt><dd>${E(c.founded)}${c.hq ? ` · ${E(c.hq)}` : ''}</dd>` : ''}${c.model ? `<dt>Earns by</dt><dd>${E(c.model)}</dd>` : ''}${c.audience ? `<dt>Audience</dt><dd>${E(c.audience)}</dd>` : ''}${t ? `<dt>Traffic</dt><dd>${t}</dd>` : ''}${arr(c.strengths).length ? `<dt>Strengths</dt><dd>${E(arr(c.strengths).join('; '))}</dd>` : ''}${arr(c.weaknesses).length ? `<dt>Weaknesses</dt><dd>${E(arr(c.weaknesses).join('; '))}</dd>` : ''}${c.threatReason ? `<dt>Why</dt><dd>${E(c.threatReason)}</dd>` : ''}${moves ? `<dt>Recent</dt><dd><ul style="margin:0;padding-left:16px">${moves}</ul></dd>` : ''}</dl><p class="src-meta" style="margin-top:10px">Evidence: ${E(c.evidenceQuality || 'n/a')} · ${arr(c.sources).slice(0, 3).map((s) => srcLink(s, { short: true })).join(' · ')}</p></article>`;
    })
    .join('');
}
function competitorsPage(ctx, comps) {
  const route = 'competitors/directory.html';
  const pg = comps.filter((c) => /^pg-/.test(c.id));
  const rivals = comps.filter((c) => !/^pg-/.test(c.id));
  const countries = [...new Set(rivals.flatMap((c) => arr(c.countries)))].filter(Boolean).sort();
  const types = [...new Set(rivals.map((c) => c.type))].filter(Boolean);
  const main = `${head('competitors', 'Competitor directory', `${plural(rivals.length, 'competitor')} profiled across Southeast Asia and global benchmarks: owners, models, strengths, weaknesses and threat level.`, 'chess')}
<div class="toolbar"><input type="search" id="c-q" placeholder="Search competitors (try: 99.co, REA, WhatsApp, subscription)" aria-label="Search competitors"><span class="chip tone-grey" id="c-count"></span></div>
${chipsRow(countries.map((c) => ({ value: c, label: COUNTRY_NAMES[c] || c })), 'country')}
${chipsRow(types.map((t) => ({ value: t, label: str(t).replace('-', ' ') })), 'type')}
${chipsRow(['high', 'medium', 'low'].map((t) => ({ value: t, label: `${THREAT[t]} threat` })), 'threat')}
<h2 class="visually-hidden">Competitor profiles</h2>
<div class="grid grid--3" id="c-grid">${competitorCards(ctx, rivals)}</div>
${pg.length ? `<div class="section-head"><div><h2>PropertyGuru reference entries</h2><p>How PropertyGuru itself appears per market, for side-by-side reading.</p></div></div><div class="grid grid--3">${competitorCards(ctx, pg)}</div>` : ''}
<script>window.addEventListener('DOMContentLoaded',function(){PGFilter({input:'#c-q',items:'#c-grid .card',chips:'.filter-chip',counter:'#c-count'})});</script>`;
  return renderLayout(ctx, { route, title: 'Competitor directory', description: 'Profiles of PropertyGuru competitors and global benchmarks.', main: `${crumbs(route, [{ label: 'Competitors', href: 'index.html' }, { label: 'Directory' }])}${main}`, currentCat: 'competitors' });
}
function heatmapPage(ctx, fm) {
  const route = 'competitors/feature-heatmap.html';
  const features = arr(fm.features);
  const platforms = arr(fm.platforms);
  const sym = { yes: '✔', partial: '◐', no: '✕', unknown: '?' };
  const groups = [...new Set(features.map((f) => f.group))];
  let rows = '';
  for (const g of groups) {
    rows += `<tr class="group"><th colspan="${platforms.length + 1}">${E(g)}</th></tr>`;
    for (const f of features.filter((x) => x.group === g)) {
      rows += `<tr><th scope="row" title="${E(f.definition || '')}">${E(f.label)}</th>${platforms
        .map((p) => {
          const cell = (fm.cells && fm.cells[p.id] && fm.cells[p.id][f.id]) || { value: 'unknown' };
          const v = ['yes', 'partial', 'no', 'unknown'].includes(cell.value) ? cell.value : 'unknown';
          return `<td class="v-${v}" title="${E(`${p.name} — ${f.label}: ${v}${cell.evidence ? '. ' + cell.evidence : ''}`)}">${sym[v]}<span class="visually-hidden">${v}</span></td>`;
        })
        .join('')}</tr>`;
    }
  }
  const main = `${head('competitors', 'Feature heatmap', 'Who offers what: PropertyGuru versus its main rivals. Cells are filled only where a help page, press release, store listing or archived page shows the feature.', 'grid')}
<aside class="callout callout--orange"><p><span class="callout__label">Evidence note</span> Most rivals block automated access, so "unknown" is common and is not the same as "no". Hover a cell to see the evidence note.</p></aside>
<div class="legend"><span><i style="background:#bfeed6"></i>Yes</span><span><i style="background:#ffe2a8"></i>Partial</span><span><i style="background:#ffd0cb"></i>No</span><span><i style="background:var(--grey)"></i>Unknown</span></div>
<div class="table-wrap" tabindex="0" role="region" aria-label="Feature matrix"><table class="matrix"><thead><tr><th scope="col"><span class="visually-hidden">Feature</span></th>${platforms.map((p) => `<th scope="col">${E(p.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  return renderLayout(ctx, { route, title: 'Feature heatmap', description: 'Feature comparison between PropertyGuru and rivals.', main: `${crumbs(route, [{ label: 'Competitors', href: 'index.html' }, { label: 'Feature heatmap' }])}${main}`, currentCat: 'competitors' });
}

// ---------------- Data explorers ----------------
function financeExplorer(ctx, fin) {
  const route = 'finance/data-explorer.html';
  const series = arr(fin.series);
  const periods = [...new Set(series.flatMap((s) => arr(s.points).map((p) => p.period)))];
  const head0 = `<tr><th>Metric</th><th>Unit</th>${periods.map((p) => `<th>${E(p)}</th>`).join('')}</tr>`;
  const rows = series
    .map((s) => {
      const map = new Map(arr(s.points).map((p) => [p.period, p]));
      return `<tr><th scope="row">${E(s.label)}</th><td>${E(s.unit || '')}</td>${periods.map((p) => { const pt = map.get(p); return `<td title="${E(pt && pt.source ? str(pt.source.title) : '')}">${pt && pt.value !== null && pt.value !== undefined ? E(Number(pt.value).toLocaleString('en-US', { maximumFractionDigits: 2 })) : '–'}</td>`; }).join('')}</tr>`;
    })
    .join('');
  const sources = new Map();
  for (const s of series) for (const p of arr(s.points)) if (p.source && p.source.url) sources.set(p.source.url, p.source);
  const defs = arr(fin.definitions).map((d) => `<li><strong>${E(d.term)}:</strong> ${E(d.meaning)}</li>`).join('');
  const proj = arr(fin.projections)
    .map((s) => `<tr><th scope="row">${E(s.label)}</th><td>${E(s.unit || '')}</td><td>${arr(s.points).map((p) => `${E(p.period)}: ${p.value === null ? '–' : E(Number(p.value).toLocaleString('en-US'))}`).join(' · ')}</td></tr>`)
    .join('');
  const main = `${head('finance', 'Finance data explorer', `Every financial series extracted from filings and releases, in one table. Currency and units as reported (${str(fin.meta && fin.meta.currencyDefault) || 'SGD'}).`, 'database')}
<div class="table-wrap" tabindex="0" role="region" aria-label="Financial series"><table class="data"><thead>${head0}</thead><tbody>${rows}</tbody></table></div>
${proj ? `<h2 style="margin-top:32px">Management projections (from the merger proxy)</h2><div class="table-wrap"><table class="data"><thead><tr><th>Metric</th><th>Unit</th><th>Projection</th></tr></thead><tbody>${proj}</tbody></table></div>` : ''}
${defs ? `<h2 style="margin-top:32px">Definitions</h2><ul>${defs}</ul>` : ''}
<h2 style="margin-top:32px">Sources</h2><ol>${[...sources.values()].map((s) => `<li>${srcLink(s)}</li>`).join('')}</ol>`;
  for (const s of series) {
    const txt = arr(s.points).filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.period}: ${p.value}`).join('; ');
    if (txt) ctx.index.add({ t: 'f', u: route, p: 'Finance data explorer', c: 'finance', h: `${s.label} (${s.unit || ''})`, x: `${s.label} (${s.unit || ''}) by period — ${txt}`, k: 'financial data revenue profit ebitda numbers' });
  }
  ctx.exportMd.push(`# Finance data\n\n${series.map((s) => `## ${s.label} (${s.unit || ''})\n${arr(s.points).filter((p) => p.value !== null && p.value !== undefined).map((p) => `- ${p.period}: ${p.value}${p.source ? ` (source: ${srcText(p.source)})` : ''}`).join('\n')}`).join('\n\n')}`);
  return renderLayout(ctx, { route, title: 'Finance data explorer', description: 'All financial series in one place.', main: `${crumbs(route, [{ label: 'Finance', href: 'index.html' }, { label: 'Data explorer' }])}${main}`, currentCat: 'finance' });
}
function marketExplorer(ctx, ms) {
  const route = 'countries/data-explorer.html';
  const stats = arr(ms.stats);
  const countries = ['SG', 'MY', 'TH', 'VN', 'ID'].filter((c) => stats.some((s) => s.country === c));
  const metrics = [...new Map(stats.map((s) => [s.metric, s.label || s.metric])).entries()];
  const get = (c, m) => stats.find((s) => s.country === c && s.metric === m);
  const rows = metrics
    .map(([m, label]) => `<tr><th scope="row">${E(label)}</th>${countries.map((c) => { const s = get(c, m); return `<td>${s && s.value !== null && s.value !== undefined ? `${E(typeof s.value === 'number' ? s.value.toLocaleString('en-US') : s.value)} <span class="src-meta">${E(s.unit || '')} · ${E(s.period || '')}</span>${s.source && s.source.url ? ` <a href="${E(s.source.url)}" target="_blank" rel="noopener noreferrer" aria-label="Source for ${E(label)} ${E(c)}">↗</a>` : ''}` : '–'}</td>`; }).join('')}</tr>`)
    .join('');
  const main = `${head('countries', 'Country data explorer', 'The same metrics for each market, with period and source, so you can compare like with like.', 'database')}
<div class="table-wrap" tabindex="0" role="region" aria-label="Market statistics"><table class="data"><thead><tr><th>Metric</th>${countries.map((c) => `<th>${E(COUNTRY_NAMES[c] || c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  for (const [m, label] of metrics) {
    const txt = countries.map((c) => { const s = get(c, m); return s && s.value !== null && s.value !== undefined ? `${COUNTRY_NAMES[c]}: ${s.value} ${s.unit || ''} (${s.period || ''})` : ''; }).filter(Boolean).join('; ');
    if (txt) ctx.index.add({ t: 'f', u: route, p: 'Country data explorer', c: 'countries', h: label, x: `${label} — ${txt}`, k: 'market statistics country comparison data' });
  }
  ctx.exportMd.push(`# Market statistics by country\n\n${metrics.map(([m, label]) => `## ${label}\n${countries.map((c) => { const s = get(c, m); return s && s.value !== null && s.value !== undefined ? `- ${COUNTRY_NAMES[c]}: ${s.value} ${s.unit || ''} (${s.period || ''})${s.source ? ` — source: ${srcText(s.source)}` : ''}` : ''; }).filter(Boolean).join('\n')}`).join('\n\n')}`);
  return renderLayout(ctx, { route, title: 'Country data explorer', description: 'Side-by-side market statistics.', main: `${crumbs(route, [{ label: 'Country playbooks', href: 'index.html' }, { label: 'Data explorer' }])}${main}`, currentCat: 'countries' });
}
function regulationData(ctx) {
  const route = 'regulations/data-tables.html';
  const fo = ctx.data['foreign-ownership'];
  const tx = ctx.data['tax-rates'];
  const cm = ctx.data['cooling-measures'];
  let inner = head('regulations', 'Regulation data tables', 'Foreign-ownership rules, tax rates and Singapore cooling measures, each with its official source.', 'scales');
  inner += `<aside class="callout callout--red"><p><span class="callout__label">Not legal advice</span> Rules change. Check the cited official source before acting.</p></aside>`;
  if (ok(fo) && arr(fo.countries).length) {
    inner += `<h2 style="margin-top:28px">Can foreigners buy? (as of ${E(fo.asOf)})</h2><div class="table-wrap" tabindex="0" role="region" aria-label="Foreign ownership"><table class="data"><thead><tr><th>Country</th><th>Apartment</th><th>Landed</th><th>Minimum price</th><th>Quota / cap</th><th>Tenure</th><th>Summary</th><th>Sources</th></tr></thead><tbody>${arr(fo.countries).map((c) => `<tr><th scope="row">${E(c.name)}</th><td>${E(c.apartment)}</td><td>${E(c.landed)}</td><td>${c.minimumPrice && c.minimumPrice.value ? E(`${c.minimumPrice.currency || ''} ${Number(c.minimumPrice.value).toLocaleString('en-US')}`) + (c.minimumPrice.note ? ` <span class="src-meta">${E(c.minimumPrice.note)}</span>` : '') : E(c.minimumPrice && c.minimumPrice.note ? c.minimumPrice.note : '–')}</td><td>${E(c.quotaOrCap || '–')}</td><td>${E(c.maxTenure || '–')}</td><td>${E(c.summary)}</td><td>${arr(c.sources).slice(0, 2).map((s) => srcLink(s, { short: true })).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`;
    for (const c of arr(fo.countries)) ctx.index.add({ t: 'r', u: route, p: 'Regulation data tables', c: 'regulations', h: `Foreign buyers in ${c.name}`, x: `${c.name}: apartment ${c.apartment}; landed ${c.landed}. ${c.summary || ''} Quota/cap: ${c.quotaOrCap || 'n/a'}. Tenure: ${c.maxTenure || 'n/a'}. Statutes: ${arr(c.keyStatutes).join(', ')}.`, k: 'foreigner foreign buyer ownership property law' });
    ctx.exportMd.push(`# Foreign ownership rules (as of ${fo.asOf})\n\n${arr(fo.countries).map((c) => `## ${c.name}\nApartment: ${c.apartment}. Landed: ${c.landed}. ${c.summary || ''} Quota/cap: ${c.quotaOrCap || 'n/a'}. Tenure: ${c.maxTenure || 'n/a'}. Sources: ${arr(c.sources).map(srcText).join('; ')}`).join('\n\n')}`);
  }
  if (ok(tx) && arr(tx.countries).length) {
    inner += `<h2 style="margin-top:32px">Tax snapshot (as of ${E(tx.asOf)})</h2><div class="table-wrap" tabindex="0" role="region" aria-label="Tax rates"><table class="data"><thead><tr><th>Country</th><th>Corporate income tax</th><th>VAT / GST</th><th>Foreign digital services</th><th>Withholding on services</th><th>Property purchase duty</th><th>Property gains</th></tr></thead><tbody>${arr(tx.countries).map((c) => `<tr><th scope="row">${E(COUNTRY_NAMES[c.code] || c.code)}</th><td>${E(c.corporateIncomeTax && (c.corporateIncomeTax.rate || '') + (c.corporateIncomeTax.note ? ' — ' + c.corporateIncomeTax.note : ''))}</td><td>${E(c.vatGst && ((c.vatGst.name || '') + ' ' + (c.vatGst.rate || '') + (c.vatGst.note ? ' — ' + c.vatGst.note : '')))}</td><td>${E(c.digitalServicesForeignProviders || '–')}</td><td>${E(c.withholdingOnServices || '–')}</td><td>${E(c.propertyPurchaseDuty || '–')}</td><td>${E(c.propertyGainsTax || '–')}</td></tr>`).join('')}</tbody></table></div>`;
    for (const c of arr(tx.countries)) ctx.index.add({ t: 'r', u: route, p: 'Regulation data tables', c: 'regulations', h: `Tax snapshot: ${COUNTRY_NAMES[c.code] || c.code}`, x: `Corporate income tax ${c.corporateIncomeTax && c.corporateIncomeTax.rate}. ${c.vatGst && c.vatGst.name} ${c.vatGst && c.vatGst.rate}. Foreign digital services: ${c.digitalServicesForeignProviders || 'n/a'}. Withholding: ${c.withholdingOnServices || 'n/a'}. Property purchase duty: ${c.propertyPurchaseDuty || 'n/a'}. Property gains: ${c.propertyGainsTax || 'n/a'}.`, k: 'tax gst vat sst corporate income stamp duty' });
  }
  if (ok(cm) && arr(cm.measures).length) {
    const ms = arr(cm.measures);
    inner += `<h2 style="margin-top:32px">Singapore property cooling measures, ${E(str(ms[0].date).slice(0, 4))}–${E(str(ms[ms.length - 1].date).slice(0, 4))}</h2><div class="table-wrap" tabindex="0" role="region" aria-label="Cooling measures"><table class="data"><thead><tr><th>Date</th><th>Measure</th><th>Type</th><th>Direction</th><th>What changed</th><th>Source</th></tr></thead><tbody>${ms.map((m) => `<tr><td style="white-space:nowrap">${E(m.date)}</td><th scope="row">${E(m.measure)}</th><td>${E(m.category)}</td><td><span class="chip tone-${m.direction === 'tighten' ? 'red' : m.direction === 'loosen' ? 'green' : 'grey'}">${E(m.direction)}</span></td><td>${E(m.summary)}</td><td>${srcLink(m.source, { short: true })}</td></tr>`).join('')}</tbody></table></div>`;
    for (const m of ms) ctx.index.add({ t: 'r', u: route, p: 'Regulation data tables', c: 'regulations', h: `${m.date}: ${m.measure}`, x: `${m.date} — ${m.measure} (${m.category}, ${m.direction}): ${m.summary}`, k: 'singapore cooling measure absd ssd tdsr ltv stamp duty' });
  }
  return renderLayout(ctx, { route, title: 'Regulation data tables', description: 'Foreign ownership, tax and cooling measures data tables.', main: `${crumbs(route, [{ label: 'Regulations & law', href: 'index.html' }, { label: 'Data tables' }])}${inner}`, currentCat: 'regulations' });
}
function appStoreData(ctx, ad) {
  const route = 'design/app-store-data.html';
  const apps = arr(ad.apps);
  const ra = ad.reviewAnalysis || {};
  const inner = `${head('design', 'App store data', 'Store-listing facts and coded review themes for PropertyGuru group apps.', 'phone')}
<div class="table-wrap" tabindex="0" role="region" aria-label="Apps"><table class="data"><thead><tr><th>App</th><th>Platform</th><th>Country</th><th>Version</th><th>Updated</th><th>Rating</th><th>Ratings</th><th>Size</th><th>Developer</th></tr></thead><tbody>${apps.map((a) => `<tr><th scope="row">${a.url ? `<a href="${E(a.url)}" target="_blank" rel="noopener noreferrer">${E(a.name)}</a>` : E(a.name)}</th><td>${E(a.platform)}</td><td>${E(a.country)}</td><td>${E(a.version)}</td><td>${E(a.lastUpdated)}</td><td>${E(a.rating)}</td><td>${a.ratingCount ? Number(a.ratingCount).toLocaleString('en-US') : '–'}</td><td>${a.sizeMb ? E(a.sizeMb) + ' MB' : '–'}</td><td>${E(a.developer)}</td></tr>`).join('')}</tbody></table></div>
${arr(ra.themes).length ? `<h2 style="margin-top:32px">Review themes</h2><p>${E(ra.method || '')} Sample: ${E(ra.sampleSize || 'n/a')} reviews, ${E(ra.period || '')}. ${E(ra.limitations || '')}</p><div class="table-wrap" tabindex="0" role="region" aria-label="Review themes"><table class="data"><thead><tr><th>Theme</th><th>Sentiment</th><th>Count</th><th>Share</th><th>Paraphrased examples</th><th>Design implication</th></tr></thead><tbody>${arr(ra.themes).map((t) => `<tr><th scope="row">${E(t.theme)}</th><td>${E(t.sentiment)}</td><td>${E(t.count)}</td><td>${t.share !== undefined && t.share !== null ? E(Math.round(t.share * 100) + '%') : '–'}</td><td>${E(arr(t.paraphrasedExamples).join(' · '))}</td><td>${E(t.designImplication || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  for (const t of arr(ra.themes)) ctx.index.add({ t: 'a', u: route, p: 'App store data', c: 'design', h: `Review theme: ${t.theme}`, x: `${t.theme} (${t.sentiment}, ${t.count} reviews, ${t.share !== null && t.share !== undefined ? Math.round(t.share * 100) + '%' : ''}). Examples: ${arr(t.paraphrasedExamples).join(' / ')}. Design implication: ${t.designImplication || ''}`, k: 'app store reviews complaints users voice' });
  return renderLayout(ctx, { route, title: 'App store data', description: 'App store facts and review themes.', main: `${crumbs(route, [{ label: 'Design audit', href: 'index.html' }, { label: 'App store data' }])}${inner}`, currentCat: 'design' });
}

// ---------------- Registration ----------------
export function registerDataPages(ctx) {
  const D = ctx.data;
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
  ctx.personaImages = new Set();
  const pdir = path.join(root, 'assets/images/personas');
  if (fs.existsSync(pdir)) for (const f of fs.readdirSync(pdir)) if (/\.jpg$/i.test(f)) ctx.personaImages.add(f.replace(/\.jpg$/i, ''));

  // Glossary
  if (ok(D.glossary) && arr(D.glossary.terms).length) {
    const terms = arr(D.glossary.terms).filter((t) => t.term && t.slug && t.definition);
    ctx.glossaryCount = terms.length;
    ctx.generated.push({ route: 'glossary/index.html', cat: 'glossary', title: 'Glossary', render: (c) => glossaryPage(c, terms) });
    for (const t of terms) ctx.index.add({ t: 'g', u: `glossary/index.html#${t.slug}`, p: 'Glossary', c: 'glossary', h: t.term, x: `${t.definition} ${t.whyItMatters ? 'Why it matters: ' + t.whyItMatters : ''}`, k: `${arr(t.aka).join(' ')} ${t.category || ''}` });
    ctx.exportMd.push(`# Glossary\n\n${terms.map((t) => `## ${t.term}\n${t.definition}${t.whyItMatters ? `\nWhy it matters: ${t.whyItMatters}` : ''}${arr(t.aka).length ? `\nAlso known as: ${arr(t.aka).join(', ')}` : ''}`).join('\n\n')}`);
  }

  // Personas + journeys
  let personas = [];
  if (ok(D.personas) && arr(D.personas.personas).length) {
    personas = arr(D.personas.personas).filter((p) => p.id && p.name);
    const order = Object.keys(GROUP);
    personas.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
    const seen = new Set();
    for (const p of personas) {
      if (!seen.has(p.group) && seen.size < 6) {
        p.featured = true;
        seen.add(p.group);
      }
    }
    ctx.personas = personas;
    ctx.personaCard = (p, route) => personaCard(ctx, p, route);
    ctx.generated.push({ route: 'users/personas/index.html', cat: 'users', title: 'Personas (all)', nav: true, order: 0.5, summary: `${personas.length} proto-personas with goals, frustrations and design implications.`, icon: 'people', render: (c) => personaIndex(c, personas) });
    personas.forEach((p, i) => {
      ctx.generated.push({ route: `users/personas/${p.id}.html`, cat: 'users', title: p.name, render: (c) => personaDetail(c, p, i, personas) });
      ctx.index.add({ t: 'p', u: `users/personas/${p.id}.html`, p: 'Personas', c: 'users', h: `${p.name}: ${p.archetype}`, x: [p.tagline, cleanQuote(p.quote), ...arr(p.goals), ...arr(p.jobsToBeDone), ...arr(p.frustrations), ...arr(p.behaviours), ...arr(p.channels), ...arr(p.decisionCriteria), ...arr(p.needsFromPropertyGuru), ...arr(p.designImplications), ...arr(p.successMetrics), ...arr(p.risks), p.marketSizeNote, p.snapshot && p.snapshot.occupation, p.snapshot && p.snapshot.household].filter(Boolean).join(' '), k: `persona ${p.group} ${arr(p.countries).join(' ')} user archetype` });
    });
    ctx.exportMd.push(`# Personas (proto-personas built from public evidence)\n\n${personas.map((p) => `## ${p.name} — ${p.archetype} (${(GROUP[p.group] || {}).label || p.group}; ${arr(p.countries).join(', ')})\n${p.tagline || ''}\nGoals: ${arr(p.goals).join('; ')}\nJobs to be done: ${arr(p.jobsToBeDone).join('; ')}\nFrustrations: ${arr(p.frustrations).join('; ')}\nBehaviours: ${arr(p.behaviours).join('; ')}\nChannels: ${arr(p.channels).join('; ')}\nNeeds from PropertyGuru: ${arr(p.needsFromPropertyGuru).join('; ')}\nDesign implications: ${arr(p.designImplications).join('; ')}\nConfidence: ${p.confidence}`).join('\n\n')}`);
  }
  if (ok(D.journeys) && arr(D.journeys.journeys).length) {
    const journeys = arr(D.journeys.journeys);
    const byId = new Map(personas.map((p) => [p.id, p]));
    ctx.generated.push({ route: 'users/journeys/index.html', cat: 'users', title: 'Journeys (all)', nav: true, order: 0.6, summary: `${journeys.length} stage-by-stage journeys with emotion curves.`, icon: 'flow', render: (c) => journeysPage(c, journeys, byId) });
    for (const j of journeys) {
      arr(j.stages).forEach((s) => ctx.index.add({ t: 'j', u: `users/journeys/index.html#${j.id}`, p: j.title, c: 'users', h: `${j.title}: ${s.name}`, x: [s.goal, ...arr(s.actions), ...arr(s.touchpoints), ...arr(s.thoughts), ...arr(s.painPoints), ...arr(s.opportunities), s.propertyguruRole].filter(Boolean).join(' '), k: 'journey stage pain points opportunities' }));
    }
    ctx.exportMd.push(`# Journeys\n\n${journeys.map((j) => `## ${j.title}\n${j.scenario}\n${arr(j.stages).map((s) => `- ${s.name}: goal ${s.goal}. Pain points: ${arr(s.painPoints).join('; ')}. Opportunities: ${arr(s.opportunities).join('; ')}`).join('\n')}`).join('\n\n')}`);
  }

  // Competitors
  const comps = [...(ok(D['competitors-regional']) ? arr(D['competitors-regional'].competitors) : []), ...(ok(D['competitors-global']) ? arr(D['competitors-global'].competitors) : [])].filter((c) => c.id && c.name);
  ctx.competitors = comps;
  if (comps.length) {
    ctx.generated.push({ route: 'competitors/directory.html', cat: 'competitors', title: 'Competitor directory', nav: true, order: 0.5, summary: `${comps.filter((c) => !/^pg-/.test(c.id)).length} competitors with owner, model, strengths, weaknesses and threat level.`, icon: 'chess', render: (c) => competitorsPage(c, comps) });
    for (const c of comps) ctx.index.add({ t: 'c', u: `competitors/directory.html#${c.id}`, p: 'Competitor directory', c: 'competitors', h: c.name, x: [c.owner && `Owner: ${c.owner}.`, c.model && `Earns by: ${c.model}.`, c.audience && `Audience: ${c.audience}.`, arr(c.strengths).length && `Strengths: ${arr(c.strengths).join('; ')}.`, arr(c.weaknesses).length && `Weaknesses: ${arr(c.weaknesses).join('; ')}.`, c.threatReason && `Threat to PropertyGuru (${c.threatToPropertyGuru}): ${c.threatReason}`, ...arr(c.recentMoves).map((m) => `${m.date}: ${m.event}`)].filter(Boolean).join(' '), k: `competitor rival ${arr(c.countries).join(' ')} ${c.type}` });
    ctx.exportMd.push(`# Competitor profiles\n\n${comps.map((c) => `## ${c.name} (${arr(c.countries).join(', ')}; ${c.type})\nOwner: ${c.owner || 'n/a'}. Earns by: ${c.model || 'n/a'}. Threat: ${c.threatToPropertyGuru || 'n/a'} — ${c.threatReason || ''}\nStrengths: ${arr(c.strengths).join('; ')}\nWeaknesses: ${arr(c.weaknesses).join('; ')}\nRecent moves: ${arr(c.recentMoves).map((m) => `${m.date} ${m.event}`).join('; ')}`).join('\n\n')}`);
  }
  if (ok(D['feature-matrix']) && arr(D['feature-matrix'].features).length) {
    const fm = D['feature-matrix'];
    ctx.generated.push({ route: 'competitors/feature-heatmap.html', cat: 'competitors', title: 'Feature heatmap', nav: true, order: 6.5, summary: 'Who offers which features, with evidence on hover.', icon: 'grid', render: (c) => heatmapPage(c, fm) });
    for (const f of arr(fm.features)) {
      const vals = arr(fm.platforms).map((p) => `${p.name}: ${(((fm.cells || {})[p.id] || {})[f.id] || {}).value || 'unknown'}`).join('; ');
      ctx.index.add({ t: 'c', u: 'competitors/feature-heatmap.html', p: 'Feature heatmap', c: 'competitors', h: `Feature: ${f.label}`, x: `${f.label} — ${f.definition || ''} ${vals}`, k: 'feature comparison matrix' });
    }
  }

  // Data explorers
  if (ok(D.financials) && arr(D.financials.series).length) ctx.generated.push({ route: 'finance/data-explorer.html', cat: 'finance', title: 'Finance data explorer', nav: true, order: 0.5, summary: 'Every financial series with sources.', icon: 'database', render: (c) => financeExplorer(c, D.financials) });
  if (ok(D['market-stats']) && arr(D['market-stats'].stats).length) ctx.generated.push({ route: 'countries/data-explorer.html', cat: 'countries', title: 'Country data explorer', nav: true, order: 0.5, summary: 'Same metrics for each market, with sources.', icon: 'database', render: (c) => marketExplorer(c, D['market-stats']) });
  if ((ok(D['foreign-ownership']) && arr(D['foreign-ownership'].countries).length) || (ok(D['cooling-measures']) && arr(D['cooling-measures'].measures).length) || (ok(D['tax-rates']) && arr(D['tax-rates'].countries).length)) ctx.generated.push({ route: 'regulations/data-tables.html', cat: 'regulations', title: 'Data tables', nav: true, order: 0.5, summary: 'Foreign ownership, tax and cooling-measure tables.', icon: 'database', render: (c) => regulationData(c) });
  if (ok(D['app-store']) && arr(D['app-store'].apps).length) ctx.generated.push({ route: 'design/app-store-data.html', cat: 'design', title: 'App store data', nav: true, order: 4.5, summary: 'Store facts and review themes.', icon: 'phone', render: (c) => appStoreData(c, D['app-store']) });

  // Infographics (adds gallery + one page each; may also inject figures into articles)
  registerInfographics(ctx, { head, shell, srcLink });

  // Category-level extras (cards at top of category pages)
  for (const g of ctx.generated) {
    if (g.summary && g.nav) (ctx.extras[g.cat] ||= []).push({ title: g.title, route: g.route, summary: g.summary, icon: g.icon });
  }
  ctx.starterQuestions = ['Who owns PropertyGuru now?', 'How does PropertyGuru make money?', 'Can foreigners buy property in Singapore?', 'What does TDSR mean?', 'How much can I borrow for a home in Singapore?', 'Who are PropertyGuru’s biggest competitors?'];
}
