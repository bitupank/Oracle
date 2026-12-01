// Acronyms: searchable explorer plus one page per acronym, built from data/acronyms*.json.
import { CATEGORIES, COUNTRY_NAMES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';
import { DOMAIN_LABELS, KIND_LABELS, groupByLetters, buildUsage } from '../lib/acronyms.mjs';

const arr = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);
const cleanDate = (d) => String(d || '').split(/\s*\(/)[0].trim();
const CTRY = { ...COUNTRY_NAMES, GLOBAL: 'Global' };

function srcLink(s) {
  if (!s || !s.url) return '';
  const label = [s.publisher, s.title].filter(Boolean).join(' — ') || s.url;
  const d = cleanDate(s.date);
  return `<a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(label)}</a>${d ? ` <span class="src-meta">(${E(d)})</span>` : ''}`;
}

export function registerAcronymPages(ctx, { head }) {
  const list = arr(ctx.acronyms);
  ctx.extraAssets = ctx.extraAssets || {};
  const cheat = ctx.articles.filter((a) => a.cat === 'acronyms').sort((a, b) => a.order - b.order);
  const groups = groupByLetters(list);
  const usage = list.length ? buildUsage(ctx.articles, list) : new Map();
  const bySlug = new Map(list.map((e) => [e.slug, e]));
  const articleRoutes = new Map(ctx.articles.map((a) => [`${a.cat}/${a.slug}`, a]));
  const countsBy = (key) => {
    const m = {};
    for (const e of list) for (const v of arr(e[key])) m[v] = (m[v] || 0) + 1;
    return m;
  };
  const dCount = countsBy('domains');
  const cCount = countsBy('countries');
  const kCount = {};
  for (const e of list) kCount[e.kind] = (kCount[e.kind] || 0) + 1;
  ctx.acronymCount = list.length;

  // Compact payload for the explorer and decoder.
  ctx.extraAssets['assets/js/acronyms.js'] = `window.PG_ACRONYMS=${JSON.stringify(
    list.map((e) => ({ a: e.acronym, s: e.slug, e: e.expansion, k: e.kind, d: arr(e.domains), c: arr(e.countries), p: e.plain, x: e.inContext, w: e.whyItMatters, f: e.formula || '', l: e.localName || '', u: (usage.get(e.slug) || []).length, h: groups.get(e.acronym.toLowerCase()).length })),
  )};`;

  ctx.generated.push({
    route: 'acronyms/index.html',
    cat: 'acronyms',
    title: 'Acronyms',
    render: () => {
      const route = 'acronyms/index.html';
      const R = rootPrefix(route);
      const chip = (name, val, label, n) => `<button type="button" class="filter-chip" data-f="${name}" data-v="${E(val)}" aria-pressed="false">${E(label)}${n ? ` <span class="n">${n}</span>` : ''}</button>`;
      const homonymGroups = [...groups.values()].filter((g) => g.length > 1).length;
      const inner = list.length
        ? `${head('acronyms', 'Acronyms', 'Every abbreviation you will meet in property, lending, regulation, tax, finance, tech and design: what the letters stand for, what it means in plain words, where and how it is used, and what it is confused with.', 'abc')}
<div class="acr-stats"><div><b>${list.length}</b><span>entries</span></div><div><b>${groups.size}</b><span>distinct spellings</span></div><div><b>${homonymGroups}</b><span>spellings with several meanings</span></div><div><b>${Object.keys(dCount).length}</b><span>domains</span></div><div><b>${Object.keys(cCount).filter((c) => c !== 'GLOBAL').length}</b><span>countries</span></div></div>
<div class="toolbar acr-toolbar"><input type="search" id="acr-q" placeholder="Search ${list.length} entries: TDSR, stamp duty, what does LTV mean, kredit pemilikan…" aria-label="Search acronyms" autocomplete="off"><select id="acr-sort" aria-label="Sort"><option value="rel">Best match</option><option value="az">A to Z</option><option value="used">Most used on this site</option></select><span class="muted" id="acr-count" aria-live="polite"></span></div>
<div class="acr-az" id="acr-az" role="group" aria-label="Jump to letter"></div>
<div class="acr-filters">
<div class="filter-row" role="group" aria-label="Filter by domain"><span class="filter-label">Domain</span>${Object.keys(DOMAIN_LABELS).filter((d) => dCount[d]).map((d) => chip('d', d, DOMAIN_LABELS[d], dCount[d])).join('')}</div>
<div class="filter-row" role="group" aria-label="Filter by country"><span class="filter-label">Country</span>${['SG', 'MY', 'TH', 'VN', 'ID', 'GLOBAL'].filter((c) => cCount[c]).map((c) => chip('c', c, CTRY[c], cCount[c])).join('')}</div>
<div class="filter-row" role="group" aria-label="Filter by type"><span class="filter-label">Type</span>${Object.keys(KIND_LABELS).filter((k) => kCount[k]).map((k) => chip('k', k, KIND_LABELS[k], kCount[k])).join('')}${chip('m', 'multi', 'Several meanings', homonymGroups)}${chip('u', 'used', 'Used on this site', list.filter((e) => (usage.get(e.slug) || []).length).length)}</div>
</div>
<div id="acr-results" class="acr-results" aria-live="polite"></div>
<div class="acr-more"><button type="button" class="btn btn--ghost" id="acr-more" hidden>Show more</button></div>
<details class="acr-decoder" id="acr-decoder"><summary>${icon('sparkle', { size: 18 })} Decode a piece of text</summary><p>Paste a paragraph from a filing, a bank page, a regulator notice or a spec. Every acronym it contains is listed with its meaning. Where letters have several meanings, pick the context.</p>
<div class="acr-dec-grid"><div><label for="acr-text">Your text</label><textarea id="acr-text" rows="7" placeholder="e.g. The TDSR caps total monthly debt at 55% of gross income, and the LTV for a second loan is 45%. ARPA rose as CEA tightened rules."></textarea><div class="acr-dec-actions"><label for="acr-ctx" class="muted">Context</label><select id="acr-ctx"><option value="">Any</option><option value="lending">Lending</option><option value="property">Property and law</option><option value="finance">Finance and company</option><option value="tech">Tech, data and design</option><option value="portal">Portal business</option></select><button type="button" class="btn btn--sm" id="acr-decode">Decode</button></div></div><div id="acr-dec-out" aria-live="polite"></div></div></details>
${cheat.length ? `<div class="section-head"><div><h2>Cheat sheets</h2><p>How the families of acronyms fit together.</p></div></div><div class="grid grid--3">${cheat.map((a) => `<a class="card" href="${a.slug}.html"><span class="icon-tile tone-purple">${icon('abc', { size: 22 })}</span><h3>${E(a.title)}</h3><p>${E(a.summary || '')}</p></a>`).join('')}</div>` : ''}
<div id="acr-static" class="acr-static"><h2 class="sr-only">All acronyms</h2><ul>${list.map((e) => `<li><a href="${E(e.slug)}.html"><b>${E(e.acronym)}</b> ${E(e.expansion)}</a></li>`).join('')}</ul></div>`
        : `${head('acronyms', 'Acronyms', 'Every abbreviation in property, lending, regulation, tax, finance, tech and design.', 'abc')}<div class="callout callout--grey"><p><span class="callout__label">Data pending</span> The acronym dataset is still being compiled. This explorer builds itself from it as soon as it is published.</p></div>${cheat.length ? `<div class="grid grid--3">${cheat.map((a) => `<a class="card" href="${a.slug}.html"><h3>${E(a.title)}</h3><p>${E(a.summary || '')}</p></a>`).join('')}</div>` : ''}`;
      return renderLayout(ctx, {
        route,
        title: 'Acronyms',
        description: `Searchable explorer of ${list.length || 'hundreds of'} abbreviations in property, lending, regulation, tax, finance, tech and design.`,
        main: `${crumbs(route, [{ label: 'Acronyms' }])}${inner}`,
        currentCat: 'acronyms',
        scriptsAfter: list.length ? `<script src="${R}assets/js/acronyms.js" defer></script><script src="${R}assets/js/acronyms-ui.js" defer></script>` : '',
      });
    },
  });

  list.forEach((e, i) => {
    const route = `acronyms/${e.slug}.html`;
    const same = (groups.get(e.acronym.toLowerCase()) || []).filter((x) => x.slug !== e.slug);
    ctx.generated.push({
      route,
      cat: 'acronyms',
      title: `${e.acronym}: ${e.expansion}`,
      render: () => {
        const R = rootPrefix(route);
        const use = usage.get(e.slug) || [];
        const miniCard = (x, note) => `<a class="acr-mini" href="${E(x.slug)}.html"><b>${E(x.acronym)}</b><span>${E(x.expansion)}</span><small>${E(note || x.plain)}</small></a>`;
        const conf = arr(e.confusedWith).map((s) => bySlug.get(s)).filter(Boolean);
        const rel = arr(e.related).map((s) => bySlug.get(s)).filter(Boolean);
        const pages = arr(e.pages).map((p) => articleRoutes.get(p)).filter(Boolean);
        const prev = list[i - 1];
        const next = list[i + 1];
        const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'DefinedTerm', name: e.acronym, alternateName: e.expansion, description: e.plain, termCode: e.slug, inDefinedTermSet: 'PropertyGuru Oracle acronyms' }).replace(/</g, '\\u003c')}</script>`;
        const inner = `<article class="acr-page">
<div class="cat-head tone-purple"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('abc', { size: 30 })}</span><div><p class="eyebrow">${E(KIND_LABELS[e.kind] || e.kind)}</p><h1>${E(e.acronym)} <span class="acr-exp">${E(e.expansion)}</span></h1><p>${arr(e.domains).map((d) => `<span class="chip">${E(DOMAIN_LABELS[d] || d)}</span>`).join(' ')} ${arr(e.countries).map((c) => `<span class="chip tone-blue">${E(CTRY[c] || c)}</span>`).join(' ')}</p></div></div>
<section class="acr-card"><h2>What it means</h2><p class="acr-plain">${E(e.plain)}</p>${e.localName ? `<p><strong>Local name:</strong> ${E(e.localName)}</p>` : ''}</section>
<section class="acr-card"><h2>In context</h2><blockquote class="acr-quote">${E(e.inContext)}</blockquote></section>
<section class="acr-card"><h2>Why it matters</h2><p>${E(e.whyItMatters)}</p>${e.formula ? `<p class="acr-formula"><strong>Formula:</strong> <code>${E(e.formula)}</code></p>` : ''}${e.example ? `<p><strong>Example:</strong> ${E(e.example)}</p>` : ''}</section>
${same.length ? `<section class="acr-card"><h2>Same letters, other meanings</h2><div class="acr-mini-grid">${same.map((x) => miniCard(x)).join('')}</div></section>` : ''}
${conf.length ? `<section class="acr-card"><h2>Often confused with</h2><div class="acr-mini-grid">${conf.map((x) => miniCard(x)).join('')}</div></section>` : ''}
${rel.length ? `<section class="acr-card"><h2>Related</h2><div class="acr-mini-grid">${rel.map((x) => miniCard(x, x.expansion)).join('')}</div></section>` : ''}
<section class="acr-card"><h2>Where this site uses it</h2>${use.length ? `<ul class="acr-use">${use.slice(0, 8).map((u) => `<li><a href="${R}${u.route}">${E(u.title)}</a><span class="muted">${E(CATEGORIES[u.cat] ? CATEGORIES[u.cat].title : u.cat)}</span><q>${E(u.snippet)}</q></li>`).join('')}</ul>${use.length > 8 ? `<p class="muted">and ${use.length - 8} more pages</p>` : ''}` : '<p class="muted">It is not used in the written pages yet.</p>'}${pages.length ? `<h3>Learn more</h3><ul>${pages.map((a) => `<li><a href="${R}${a.route}">${E(a.title)}</a></li>`).join('')}</ul>` : ''}</section>
${e.source ? `<p class="src"><strong>Source:</strong> ${srcLink(e.source)}</p>` : ''}
<nav class="acr-pn" aria-label="Neighbouring entries">${prev ? `<a href="${E(prev.slug)}.html">← ${E(prev.acronym)}</a>` : '<span></span>'}<a href="index.html#q=${encodeURIComponent(e.acronym)}">Search the explorer</a>${next ? `<a href="${E(next.slug)}.html">${E(next.acronym)} →</a>` : '<span></span>'}</nav></article>`;
        return renderLayout(ctx, { route, title: `${e.acronym}: ${e.expansion}`, description: `${e.acronym} stands for ${e.expansion}. ${e.plain}`.slice(0, 280), main: `${crumbs(route, [{ label: 'Acronyms', href: 'index.html' }, { label: e.acronym }])}${inner}`, currentCat: 'acronyms', head: ld });
      },
    });
    ctx.index.add({
      t: 'y',
      u: route,
      p: 'Acronyms',
      c: 'acronyms',
      h: `${e.acronym}: ${e.expansion}`,
      x: [e.plain, e.inContext, e.whyItMatters && `Why it matters: ${e.whyItMatters}`, e.formula, e.localName].filter(Boolean).join(' '),
      k: `acronym abbreviation stands for meaning what does ${e.acronym.toLowerCase()} mean ${arr(e.domains).join(' ')} ${arr(e.countries).join(' ')}`,
    });
  });

  if (list.length) {
    ctx.exportMd.push(`# Acronyms\n\n${list.map((e) => `- **${e.acronym}** (${e.expansion}; ${arr(e.domains).join(', ')}; ${arr(e.countries).join(', ')}): ${e.plain}`).join('\n')}`);
  }
}
