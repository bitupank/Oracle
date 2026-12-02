// "What's new": every change recorded in data/updates/*.json since the previous knowledge baseline, on one filterable page.
// The changelogs are written by the research agents that refresh each area, so the page never drifts from the data.
import { COUNTRY_NAMES, CONFIDENCE, SITE } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E, plural, fmtDate } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';

const ROUTE = 'start/whats-new.html';
const KIND = {
  new: { label: 'New', tone: 'green', blurb: 'Happened or was published after the baseline.' },
  update: { label: 'Updated', tone: 'blue', blurb: 'A fact the Oracle already stated has changed in value or status.' },
  correction: { label: 'Correction', tone: 'orange', blurb: 'The Oracle was wrong or incomplete, and now says it right.' },
};
const AREA = {
  regulation: 'Regulation',
  'lending-rates': 'Loan rates',
  'lending-rules': 'Loan rules',
  market: 'Market',
  company: 'Company',
  finance: 'Finance',
  product: 'Product',
  people: 'People',
  sales: 'Sales',
  marketing: 'Marketing',
  operations: 'Operations',
  engineering: 'Engineering',
  design: 'Design',
  competitor: 'Competitors',
  other: 'Other',
};
const COUNTRY_ORDER = ['SG', 'MY', 'TH', 'VN', 'ID'];

const cleanDate = (d) => String(d || '').split(/\s*\(/)[0].trim();
const groupWide = (e) => !e.countries.length || e.countries.includes('ALL');
// Long article titles read badly as link text, so keep the part before the first colon when there is one.
const shortTitle = (t) => {
  const s = String(t);
  const i = s.indexOf(':');
  if (i >= 12 && s.length > 48) return s.slice(0, i);
  return s.length > 64 ? `${s.slice(0, 63).replace(/\s+\S*$/, '')}…` : s;
};

export function registerWhatsNewPage(ctx) {
  const batches = (ctx.data.updates || []).filter((b) => Array.isArray(b.entries));
  const entries = batches
    .flatMap((b) => b.entries.map((e) => ({ ...e, countries: Array.isArray(e.countries) ? e.countries : [], pages: Array.isArray(e.pages) ? e.pages : [], sources: Array.isArray(e.sources) ? e.sources : [], batch: b.batch })))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.title).localeCompare(String(b.title)));
  const unchanged = batches.flatMap((b) => (Array.isArray(b.unchanged) ? b.unchanged : []));
  const notConfirmed = batches.flatMap((b) => (Array.isArray(b.notConfirmed) ? b.notConfirmed : []));
  const batchDate = batches.map((b) => String(b.batch || '')).sort().pop() || '';
  const pageSet = new Set(entries.flatMap((e) => e.pages.map((p) => String(p).replace(/^\//, '').replace(/\.html$/, ''))));
  ctx.updateInfo = { count: entries.length, batch: batchDate, pages: pageSet.size, latest: entries.slice(0, 3) };
  if (!entries.length) return;

  const countriesTouched = COUNTRY_ORDER.filter((c) => entries.some((e) => e.countries.includes(c)));
  const kindsPresent = Object.keys(KIND).filter((k) => entries.some((e) => e.kind === k));
  const areasPresent = Object.keys(AREA).filter((k) => entries.some((e) => e.area === k));
  const hasGroup = entries.some(groupWide);

  ctx.generated.push({
    route: ROUTE,
    cat: 'start',
    title: 'What’s new',
    nav: true,
    order: 1.5,
    icon: 'sparkle',
    summary: `${plural(entries.length, 'change')} since ${SITE.baselineAsOf}: rates, rules, market data, company and competitor news, the product map and app versions, each with sources and the pages it touched.`,
    render: () => {
      const R = rootPrefix(ROUTE);
      const titleOf = (route) => {
        const r = String(route).replace(/^\//, '').replace(/\.html$/, '');
        const a = ctx.articles.find((x) => `${x.cat}/${x.slug}` === r);
        if (a) return a.title;
        const g = ctx.generated.find((x) => x.route === `${r}.html`);
        return g ? g.title : r;
      };
      const chip = (g, v, label, n) => `<button type="button" class="filter-chip" data-g="${g}" data-v="${E(v)}" aria-pressed="false">${E(label)}${n ? ` <span class="n">${n}</span>` : ''}</button>`;
      const countryLabel = (c) => COUNTRY_NAMES[c] || c;
      const cards = entries
        .map((e) => {
          const kind = KIND[e.kind] || KIND.update;
          const conf = CONFIDENCE[e.confidence];
          const keys = groupWide(e) ? ['group'] : e.countries;
          const where = groupWide(e) ? '<span class="chip tone-grey">Group-wide</span>' : e.countries.map((c) => `<span class="chip">${E(countryLabel(c))}</span>`).join('');
          const pages = [...new Set(e.pages.map((p) => String(p).replace(/^\//, '').replace(/\.html$/, '')))]
            .map((p) => `<li><a href="${R}${p}.html">${E(shortTitle(titleOf(p)))}</a></li>`)
            .join('');
          const sources = e.sources
            .map((s) => `<li><a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(s.publisher || s.title)}</a>${cleanDate(s.date) ? ` <span class="src-meta">(${E(cleanDate(s.date))})</span>` : ''}</li>`)
            .join('');
          return `<li class="wn-item" id="wn-${E(e.id)}" data-kind="${E(e.kind)}" data-area="${E(e.area)}" data-countries="${E(keys.join(' '))}">
<div class="wn-top"><span class="chip tone-${kind.tone}">${E(kind.label)}</span><span class="chip tone-grey">${E(fmtDate(e.date))}</span><span class="chip tone-purple">${E(AREA[e.area] || e.area)}</span>${where}${conf ? `<span class="chip tone-${conf.tone}">${E(conf.label)}</span>` : ''}</div>
<h3>${E(e.title)}</h3>
<p>${E(e.plain)}</p>
<p class="wn-why"><strong>Why it matters.</strong> ${E(e.why)}</p>
<div class="wn-foot"><div><span class="wn-label">Pages updated</span><ul>${pages}</ul></div><div><span class="wn-label">Sources</span><ul>${sources}</ul></div></div>
</li>`;
        })
        .join('');

      const checked = unchanged.length
        ? `<section aria-labelledby="wn-h-checked"><h2 id="wn-h-checked">Checked and still correct <span class="n">${unchanged.length}</span></h2><p class="wn-note">These facts change often, so they were checked again. They were still right, so no page needed editing.</p><ul class="wn-checked">${unchanged
            .map((u) => `<li>${E(u.item)}${u.source && u.source.url ? ` <a href="${E(u.source.url)}" target="_blank" rel="noopener noreferrer">${E(u.source.publisher || u.source.title || 'Source')}</a>` : ''} <span class="src-meta">(checked ${E(fmtDate(u.checked))})</span></li>`)
            .join('')}</ul></section>`
        : '';
      const unconfirmed = notConfirmed.length
        ? `<section aria-labelledby="wn-h-unconfirmed"><h2 id="wn-h-unconfirmed">Heard about, not confirmed <span class="n">${notConfirmed.length}</span></h2><p class="wn-note">The researchers could not confirm these from a source they could open, so nothing on the site relies on them. Treat them as leads.</p><ul class="wn-checked">${notConfirmed
            .map((n) => `<li><strong>${E(n.item)}</strong> ${E(n.why)}</li>`)
            .join('')}</ul></section>`
        : '';

      const inner = `<div class="cat-head tone-green"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('sparkle', { size: 30 })}</span><div><h1>What’s new</h1><p>Everything that changed in the Oracle since ${E(SITE.baselineAsOf)}, as checked on ${E(fmtDate(batchDate))}. Each item says what changed, why it matters, which pages were edited and where the facts come from.</p></div></div>
<div class="acr-stats"><div><b>${entries.length}</b><span>changes</span></div><div><b>${pageSet.size}</b><span>pages updated</span></div><div><b>${countriesTouched.length}</b><span>countries touched</span></div><div><b>${unchanged.length}</b><span>facts re-checked, unchanged</span></div></div>
<div class="callout callout--blue"><p><span class="callout__label">How this was made</span> There have been three passes. On 24 November researchers re-checked the facts that move fastest: policy and loan rates, laws and tax rules, market data, PropertyGuru’s own news and its rivals. On 1 December the product map (information architecture and prototypes) was built from dated captures, and the pages that evidence contradicted were corrected, including app versions, agent prices and the Finance pages. They opened each source, edited the pages in place and logged every change here. A page that changed shows an “Updated” tag next to its date. On 2 December the AI chat, knowledge, reports, plug-in and radar sections were added, with their vendor facts read from the vendors’ own documents that day; they change no earlier page. Prose is drafted by a language model, so check anything you will rely on against the linked source.</p></div>
<div class="toolbar"><input type="search" id="wn-q" placeholder="Search ${entries.length} changes: BI-Rate, stamp duty, Budget, app rating…" aria-label="Search changes" autocomplete="off"></div>
<div class="wn-filters" role="group" aria-label="Filter changes">
<div class="filter-row"><span class="filter-label">Type</span>${kindsPresent.map((k) => chip('kind', k, KIND[k].label, entries.filter((e) => e.kind === k).length)).join('')}</div>
<div class="filter-row"><span class="filter-label">Country</span>${countriesTouched.map((c) => chip('country', c, countryLabel(c), entries.filter((e) => e.countries.includes(c)).length)).join('')}${hasGroup ? chip('country', 'group', 'Group-wide', entries.filter(groupWide).length) : ''}</div>
<div class="filter-row"><span class="filter-label">Topic</span>${areasPresent.map((a) => chip('area', a, AREA[a], entries.filter((e) => e.area === a).length)).join('')}</div>
</div>
<p id="wn-status" class="ins-status" aria-live="polite">Showing all ${entries.length} changes.</p>
<section aria-labelledby="wn-h-changes"><h2 id="wn-h-changes">Changes, newest first <span class="n">${entries.length}</span></h2><ul class="wn-list">${cards}</ul></section>
<p id="wn-empty" class="callout callout--grey" hidden><span class="callout__label">No match</span> Nothing matches that search. Try a shorter word, or clear the filters.</p>
${checked}
${unconfirmed}`;
      return renderLayout(ctx, {
        route: ROUTE,
        title: 'What’s new',
        description: `${plural(entries.length, 'change')} to the PropertyGuru Oracle since ${SITE.baselineAsOf}: rates, rules, market data, company and competitor news.`,
        main: `${crumbs(ROUTE, [{ label: 'Start here', href: `${R}start/index.html` }, { label: 'What’s new' }])}${inner}`,
        currentCat: 'start',
        scriptsAfter: `<script src="${R}assets/js/whatsnew-ui.js" defer></script>`,
      });
    },
  });

  for (const e of entries) {
    const where = groupWide(e) ? 'group-wide' : e.countries.map((c) => COUNTRY_NAMES[c] || c).join(' ');
    ctx.index.add({
      t: 'u',
      u: `${ROUTE}#wn-${e.id}`,
      p: 'What’s new',
      c: 'start',
      h: e.title,
      x: `${e.plain} ${e.why} (${fmtDate(e.date)})`,
      k: `what's new latest update changed change since november 2026 ${KIND[e.kind] ? KIND[e.kind].label : ''} ${AREA[e.area] || ''} ${where}`,
    });
  }
  ctx.index.add({
    t: 'q',
    u: ROUTE,
    p: 'What’s new',
    c: 'start',
    h: `What has changed since ${SITE.baselineAsOf}?`,
    x: entries.map((e) => e.title).join('. '),
    k: 'what is new latest updates recent changes since november 2026 news',
    b: entries.slice(0, 6).map((e) => `${e.title} (${fmtDate(e.date)})`),
  });
  ctx.exportMd.push(
    `# What’s new since ${SITE.baselineAsOf} (checked ${fmtDate(batchDate)})\n\n${entries
      .map((e) => `## ${e.title}\n\n${fmtDate(e.date)} · ${(KIND[e.kind] || KIND.update).label} · ${AREA[e.area] || e.area} · ${groupWide(e) ? 'Group-wide' : e.countries.map((c) => COUNTRY_NAMES[c] || c).join(', ')}\n\n${e.plain}\n\nWhy it matters: ${e.why}\n\nSources: ${e.sources.map((s) => `${s.publisher || s.title} ${s.url}`).join('; ')}`)
      .join('\n\n')}`,
  );
}
