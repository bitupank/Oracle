// "Top hidden insights": every "What most people miss" bullet in the knowledge base on one filterable page.
// It is generated from the articles, so it never goes stale when a page is edited.
import { CATEGORIES, COUNTRY_NAMES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E, plural } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';

const ROUTE = 'start/top-hidden-insights.html';
const SHOWS_WORKING = /\b(inference|estimate|my arithmetic|my sum|my calculation|my reading)\b/i;

// The first sentence of an insight is its headline.
function splitHeadline(t) {
  const m = t.match(/^(.{12,170}?[.!?])\s+(?=[A-Z0-9“"(])/);
  return m ? { head: m[1], rest: t.slice(m[0].length) } : { head: '', rest: t };
}

export function registerInsightsPage(ctx) {
  const items = [];
  for (const a of ctx.articles) {
    if (a.cat === 'start') continue;
    const s = a.sections.find((x) => x.kind === 'insights' && x.bullets && x.bullets.length);
    if (!s) continue;
    for (const t of s.bullets) items.push({ a, s, t, ...splitHeadline(t), working: SHOWS_WORKING.test(t) });
  }
  ctx.insightCount = items.length;

  const catOrder = Object.keys(CATEGORIES).filter((id) => items.some((i) => i.a.cat === id));
  const byCat = new Map(catOrder.map((id) => [id, items.filter((i) => i.a.cat === id)]));
  const pages = new Set(items.map((i) => i.a.route)).size;

  ctx.generated.push({
    route: ROUTE,
    cat: 'start',
    title: 'Top hidden insights',
    nav: true,
    order: 3,
    icon: 'lightbulb',
    summary: 'Every “What most people miss” point on the site, gathered in one searchable list.',
    render: () => {
      const R = rootPrefix(ROUTE);
      const chip = (v, label, n) => `<button type="button" class="filter-chip" data-v="${E(v)}" aria-pressed="false">${E(label)}${n ? ` <span class="n">${n}</span>` : ''}</button>`;
      const groups = catOrder
        .map((id) => {
          const c = CATEGORIES[id];
          const list = byCat.get(id);
          return `<section class="ins-group" data-cat="${id}" aria-labelledby="ins-h-${id}"><h2 id="ins-h-${id}"><span class="icon-tile tone-${c.tone || 'red'}">${icon(c.icon || 'file', { size: 18 })}</span>${E(c.title)} <span class="n">${list.length}</span></h2><ul class="ins-list">${list
            .map((i) => {
              const countries = i.a.countries.length && i.a.countries.length < 5 ? i.a.countries.map((x) => `<span class="chip" title="${E(COUNTRY_NAMES[x] || x)}">${E(x)}</span>`).join('') : '';
              return `<li class="ins-item" data-ev="${i.working ? 'w' : ''}"><p>${i.head ? `<strong>${E(i.head)}</strong> ` : ''}${E(i.rest)}</p><div class="ins-foot"><a href="${R}${i.a.route}#${i.s.id}">${E(i.a.title)} →</a>${countries}${i.working ? '<span class="chip tone-purple">shows its working</span>' : ''}</div></li>`;
            })
            .join('')}</ul></section>`;
        })
        .join('');
      const inner = items.length
        ? `<div class="cat-head tone-purple"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('lightbulb', { size: 30 })}</span><div><h1>Top hidden insights</h1><p>The things that sit between the lines of filings, price lists, app stores and regulations. Every page ends with a short list of points most readers miss. This page gathers them all in one place.</p></div></div>
<div class="acr-stats"><div><b>${items.length}</b><span>insights</span></div><div><b>${pages}</b><span>pages</span></div><div><b>${catOrder.length}</b><span>categories</span></div><div><b>${items.filter((i) => i.working).length}</b><span>show their working</span></div></div>
<div class="callout callout--blue"><p><span class="callout__label">How to read these</span> Each insight comes from the sourced page it links to. Some are plain facts that are easy to miss. Others are our own reading of the numbers. Those that include the arithmetic or the reasoning are tagged “shows its working”, so you can check them. Open the linked page for the sources.</p></div>
<div class="toolbar"><input type="search" id="ins-q" placeholder="Search ${items.length} insights: revenue, Thailand, mortgage, agents…" aria-label="Search insights" autocomplete="off"></div>
<div class="ins-filters" role="group" aria-label="Filter insights">
<div class="filter-row"><span class="filter-label">Topic</span>${catOrder.map((id) => chip(id, CATEGORIES[id].title, byCat.get(id).length)).join('')}</div>
<div class="filter-row"><span class="filter-label">Evidence</span>${chip('w', 'Shows its working', items.filter((i) => i.working).length)}</div>
</div>
<p id="ins-status" class="ins-status" aria-live="polite">Showing all ${items.length} insights.</p>
${groups}
<p id="ins-empty" class="callout callout--grey" hidden><span class="callout__label">No match</span> Nothing matches that search. Try a shorter word, or clear the filters.</p>`
        : `<div class="cat-head tone-purple"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('lightbulb', { size: 30 })}</span><div><h1>Top hidden insights</h1><p>Insights appear here as the knowledge-base pages are written.</p></div></div>`;
      return renderLayout(ctx, {
        route: ROUTE,
        title: 'Top hidden insights',
        description: `${items.length} non-obvious findings about PropertyGuru, its markets, money, product, regulation and lending, gathered from every page.`,
        main: `${crumbs(ROUTE, [{ label: 'Start here', href: `${R}start/index.html` }, { label: 'Top hidden insights' }])}${inner}`,
        currentCat: 'start',
        scriptsAfter: items.length ? `<script src="${R}assets/js/insights-ui.js" defer></script>` : '',
      });
    },
  });

  ctx.index.add({
    t: 'p',
    u: ROUTE,
    p: 'Top hidden insights',
    c: 'start',
    h: 'Top hidden insights',
    x: `All ${plural(items.length, 'insight')} that most readers miss, gathered from every category page, with search and filters.`,
    k: 'hidden insights surprising non-obvious things people miss findings',
  });
}
