// "Confidence ledger": every inference, estimate, unverified point and undisclosed fact on the site, in one filterable list.
// Built from the callouts already written in the articles (To verify, Not disclosed, Estimate, Inference, Caution), so it
// never goes stale when a page is edited.
import { CATEGORIES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E, stripTags } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';

const ROUTE = 'start/confidence-ledger.html';
const KINDS = [
  { key: 'To verify', tone: 'gold', blurb: 'Points the researcher could not confirm, or where sources disagree. Check these before relying on them.' },
  { key: 'Not disclosed', tone: 'grey', blurb: 'Facts that a company or regulator does not publish. A gap, not an oversight.' },
  { key: 'Estimate', tone: 'orange', blurb: 'Numbers worked out from other numbers. The working is shown on the page.' },
  { key: 'Inference', tone: 'blue', blurb: 'Reasoned conclusions that go beyond what a source says.' },
  { key: 'Caution', tone: 'red', blurb: 'Warnings about how far a fact, a rule or a calculation can be trusted.' },
];
const CALLOUT = /<aside class="callout callout--[a-z]+"><p><span class="callout__label">([^<]+)<\/span>([\s\S]*?)<\/aside>/g;

function clean(html) {
  const t = stripTags(html.replace(/<sup class="cite">[\s\S]*?<\/sup>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > 520 ? t.slice(0, 517).replace(/\s+\S*$/, '') + '…' : t;
}

export function registerLedgerPage(ctx) {
  const items = [];
  for (const a of ctx.articles) {
    if (a.cat === 'start') continue;
    for (const s of a.sections) {
      CALLOUT.lastIndex = 0;
      let m;
      while ((m = CALLOUT.exec(s.html))) {
        const kind = KINDS.find((k) => k.key === m[1].trim());
        if (!kind) continue;
        const text = clean(m[2]);
        if (text.length < 25) continue;
        items.push({ kind: kind.key, text, a, sec: s });
      }
    }
  }
  ctx.ledgerCount = items.length;
  const kinds = KINDS.filter((k) => items.some((i) => i.kind === k.key));
  const cats = Object.keys(CATEGORIES).filter((id) => items.some((i) => i.a.cat === id));
  const count = (k) => items.filter((i) => i.kind === k).length;

  ctx.generated.push({
    route: ROUTE,
    cat: 'start',
    title: 'Confidence ledger',
    nav: true,
    order: 5,
    icon: 'shield',
    summary: 'Every inference, estimate, unverified point and undisclosed fact on the site, in one filterable list.',
    render: () => {
      const R = rootPrefix(ROUTE);
      const chip = (g, v, label, n) => `<button type="button" class="filter-chip" data-g="${g}" data-v="${E(v)}" aria-pressed="false">${E(label)}${n ? ` <span class="n">${n}</span>` : ''}</button>`;
      const groups = kinds
        .map((k) => {
          const list = items.filter((i) => i.kind === k.key);
          return `<section class="ins-group ledger-group" data-kind="${E(k.key)}" aria-labelledby="lg-${E(k.key.replace(/\s+/g, '-'))}"><h2 id="lg-${E(k.key.replace(/\s+/g, '-'))}"><span class="chip tone-${k.tone}">${E(k.key)}</span> <span class="n">${list.length}</span></h2><p class="ledger-blurb">${E(k.blurb)}</p><ul class="ins-list">${list
            .map((i) => `<li class="ins-item" data-cat="${E(i.a.cat)}"><p>${E(i.text)}</p><div class="ins-foot"><a href="${R}${i.a.route}#${i.sec.id}">${E(i.a.title)} →</a><span class="chip">${E((CATEGORIES[i.a.cat] || {}).title || i.a.cat)}</span></div></li>`)
            .join('')}</ul></section>`;
        })
        .join('');
      const inner = items.length
        ? `<div class="cat-head tone-gold"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('shield', { size: 30 })}</span><div><h1>Confidence ledger</h1><p>What this site is sure of, and what it is not. Every page marks its weaker claims with a coloured label. This page collects them all, so you can see the whole picture at once and check the ones that matter to you.</p></div></div>
<div class="acr-stats">${kinds.map((k) => `<div><b>${count(k.key)}</b><span>${E(k.key)}</span></div>`).join('')}</div>
<div class="callout callout--blue"><p><span class="callout__label">How to use this</span> Anything marked <strong>To verify</strong> or <strong>Not disclosed</strong> is a known gap. <strong>Estimate</strong> and <strong>Inference</strong> are our own reasoning, shown so you can disagree. Open the linked page to see the sources and the working. This is a research case study, not legal or financial advice.</p></div>
<div class="toolbar"><input type="search" id="lg-q" placeholder="Search ${items.length} flagged points: revenue, Thailand, mortgage, licence…" aria-label="Search the ledger" autocomplete="off"></div>
<div class="ins-filters" role="group" aria-label="Filter the ledger">
<div class="filter-row"><span class="filter-label">Label</span>${kinds.map((k) => chip('kind', k.key, k.key, count(k.key))).join('')}</div>
<div class="filter-row"><span class="filter-label">Topic</span>${cats.map((id) => chip('cat', id, CATEGORIES[id].title, items.filter((i) => i.a.cat === id).length)).join('')}</div>
</div>
<p id="lg-status" class="ins-status" aria-live="polite">Showing all ${items.length} points.</p>
${groups}
<p id="lg-empty" class="callout callout--grey" hidden><span class="callout__label">No match</span> Nothing matches that search. Try a shorter word, or clear the filters.</p>`
        : `<div class="cat-head tone-gold"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('shield', { size: 30 })}</span><div><h1>Confidence ledger</h1><p>Flagged points appear here as the pages are written.</p></div></div>`;
      return renderLayout(ctx, {
        route: ROUTE,
        title: 'Confidence ledger',
        description: `${items.length} points the research could not confirm, could not find, estimated or inferred, gathered from every page.`,
        main: `${crumbs(ROUTE, [{ label: 'Start here', href: `${R}start/index.html` }, { label: 'Confidence ledger' }])}${inner}`,
        currentCat: 'start',
        scriptsAfter: items.length ? `<script src="${R}assets/js/ledger-ui.js" defer></script>` : '',
      });
    },
  });

  ctx.index.add({
    t: 'p',
    u: ROUTE,
    p: 'Confidence ledger',
    c: 'start',
    h: 'Confidence ledger: what we could not verify',
    x: `${items.length} flagged points across the site: unverified claims, undisclosed facts, estimates and inferences, with links to each page.`,
    k: 'confidence ledger could not verify unverified undisclosed estimate inference caveats limits gaps uncertain',
  });
}
