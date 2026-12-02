// "AI & knowledge" and "Radar" sections: interactive pages (chat, connect, knowledge, reports, plug-in, radar feed, watchlist, briefs).
// Each page is a shell with a mount point; the code in assets/js/ai/ builds the interface in the browser, so the pages also work offline.
import { CATEGORIES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';
import { head } from './data-pages.mjs';
import { PAGES_A } from '../lib/ai-copy.mjs';
import { PAGES_B } from '../lib/ai-copy-2.mjs';

const PAGES = [...PAGES_A, ...PAGES_B];

const CARD_TONES = { ai: 'blue', radar: 'orange' };

function pageHtml(ctx, p) {
  const R = rootPrefix(p.route);
  const cat = CATEGORIES[p.cat];
  const items = ctx.articles.filter((a) => a.cat === p.cat);
  const crumbItems = p.route === `${p.cat}/index.html`
    ? [{ label: cat.title }]
    : [{ label: cat.title, href: `${R}${p.cat}/index.html` }, { label: p.title }];
  const cards = p.cards
    ? `<div class="grid grid--3 pgx-cards">${p.cards
        .map((c) => `<a class="card pgx-linkcard tone-${c.tone || CARD_TONES[p.cat] || 'blue'}" href="${R}${c.href}"><span class="icon-tile">${icon(c.icon, { size: 22 })}</span><h3 class="card-title">${E(c.title)}</h3><p>${E(c.text)}</p><span class="more">${E(c.cta || 'Open')} ${icon('arrow-right', { size: 14 })}</span></a>`)
        .join('')}</div>`
    : '';
  const articles = p.listArticles && items.length
    ? `<section aria-labelledby="art-h"><h2 id="art-h">Read how it works</h2><ul class="pgx-articles">${items.map((a) => `<li><a href="${R}${a.route}">${E(a.title)}</a><span class="pgx-articles__sum">${E(a.summary || '')}</span></li>`).join('')}</ul></section>`
    : '';
  const mount = p.mount
    ? `<div class="pgx-app" id="pgx-app" data-pgx-page="${E(p.mount)}" aria-busy="true"><p class="pgx-muted">Loading…</p></div><noscript><p class="callout callout--orange"><span class="callout__label">Needs JavaScript</span> This screen is interactive. The rest of the Oracle works without JavaScript.</p></noscript>`
    : '';
  const main = `${crumbs(p.route, crumbItems)}${head(p.cat, p.title, p.lede, p.icon)}${mount}${cards}${p.after || ''}${articles}`;
  return renderLayout(ctx, {
    route: p.route,
    title: p.title,
    description: p.summary,
    main,
    currentCat: p.cat,
    bodyClass: `pgx-page pgx-page--${p.mount || 'hub'}`,
    head: `<link rel="stylesheet" href="${R}assets/css/ai.css" data-pgx-css>`,
    scriptsAfter: p.mount ? `<script src="${R}assets/js/ai/pgx-core.js" defer></script>\n<script src="${R}assets/js/ai/pgx-page.js" defer></script>` : '',
  });
}

export function registerAiPages(ctx) {
  for (const p of PAGES) {
    ctx.generated.push({
      route: p.route,
      cat: p.cat,
      title: p.title,
      nav: p.nav !== false,
      order: p.order ?? 0,
      icon: p.icon,
      summary: p.summary,
      render: () => pageHtml(ctx, p),
    });
    const text = [p.lede, p.summary, ...(p.search || [])].join(' ');
    ctx.index.add({ t: 's', u: p.route, p: p.title, c: p.cat, h: p.title, x: text, k: (p.keywords || '') });
    for (const q of p.questions || []) ctx.index.add({ t: 'q', u: p.route, p: p.title, c: p.cat, h: q.q, x: q.a, k: p.keywords || '', b: [q.a] });
  }
}
