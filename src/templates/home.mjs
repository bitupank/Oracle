// Home page and category index templates.
import { CATEGORIES, NAV_GROUPS, SITE, CONFIDENCE } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml, stripTags, plural, fmtDate } from '../lib/content.mjs';
import { renderLayout, crumbs, relPath, rootPrefix } from './layout.mjs';

const STARTER_QUESTIONS = [
  'Who owns PropertyGuru now?',
  'How does PropertyGuru make money?',
  'Can foreigners buy property in Singapore?',
  'What does TDSR mean?',
  'How does a home loan work in Malaysia?',
  'What did EQT pay for PropertyGuru?',
];

const COUNTRY_CARDS = [
  { code: 'SG', name: 'Singapore', img: 'country-singapore-sm.jpg', slug: 'singapore', line: 'Home base. HDB, condos and the world’s most active cooling-measure policy.' },
  { code: 'MY', name: 'Malaysia', img: 'country-malaysia-sm.jpg', slug: 'malaysia', line: 'Foreign-buyer thresholds, strata title and a fast-growing portal rivalry.' },
  { code: 'TH', name: 'Thailand', img: 'country-thailand-sm.jpg', slug: 'thailand', line: 'Condo-led market, LINE-first behaviour and the 49% foreign quota.' },
  { code: 'VN', name: 'Vietnam', img: 'country-vietnam-sm.jpg', slug: 'vietnam', line: 'Off-plan, broker-driven and moving fast under new land and housing laws.' },
  { code: 'ID', name: 'Indonesia', img: 'country-indonesia-sm.jpg', slug: 'indonesia', line: 'A market PropertyGuru no longer operates in. What it teaches.' },
];

export function renderHome(ctx) {
  const route = 'index.html';
  const R = rootPrefix(route);
  const counts = (id) => (ctx.navItems[id] || []).length;

  const catCards = Object.entries(CATEGORIES)
    .filter(([id]) => !['sources'].includes(id))
    .map(([id, c]) => {
      const href = id === 'glossary' ? 'glossary/index.html' : `${id}/index.html`;
      const n = id === 'glossary' ? ctx.glossaryCount : id === 'acronyms' ? ctx.acronymCount || counts(id) : id === 'infographics' ? ctx.infographicCount : counts(id);
      return `<a class="card cat-card tone-${c.tone}" href="${R}${href}"><span class="icon-tile">${icon(c.icon, { size: 22 })}</span>${n ? `<span class="count">${n}</span>` : ''}<h3>${escapeHtml(c.title)}</h3><p>${escapeHtml(c.blurb)}</p></a>`;
    })
    .join('');

  const countryCards = COUNTRY_CARDS.map((c) => {
    const exists = ctx.routeSet.has(`countries/${c.slug}.html`);
    const href = exists ? `countries/${c.slug}.html` : 'countries/index.html';
    return `<a class="card country-card" href="${R}${href}"><img src="${R}assets/images/${c.img}" alt="" loading="lazy" width="720" height="480"><div class="body"><span class="chip tone-red">${c.code}</span><h3>${c.name}</h3><p>${escapeHtml(c.line)}</p></div></a>`;
  }).join('');

  // Hidden insights: first insight bullet from distinct categories.
  const seenCat = new Set();
  const strip = [];
  for (const a of ctx.articles) {
    if (strip.length >= 6) break;
    if (a.cat === 'start' || seenCat.has(a.cat)) continue;
    const s = a.sections.find((x) => x.kind === 'insights' && x.bullets && x.bullets.length);
    if (!s) continue;
    seenCat.add(a.cat);
    let t = s.bullets[0];
    if (t.length > 230) t = t.slice(0, 227).replace(/\s+\S*$/, '') + '…';
    strip.push({ a, t });
  }
  const insights = strip.length
    ? `<div class="section-head"><div><h2>Things most people miss</h2><p>A sample of non-obvious findings from across the knowledge base.</p></div><a href="${R}start/top-hidden-insights.html">All hidden insights →</a></div><div class="insight-strip">${strip
        .map(({ a, t }) => `<a class="card" href="${R}${a.route}"><span class="chip tone-purple">${icon('lightbulb', { size: 13 })} ${escapeHtml((CATEGORIES[a.cat] || {}).title || a.cat)}</span><p style="margin-top:10px">${escapeHtml(t)}</p><span class="more">${escapeHtml(a.title)} →</span></a>`)
        .join('')}</div>`
    : '';

  const infoCards = (ctx.infographics || [])
    .slice(0, 4)
    .map((g) => `<a class="card" href="${R}${g.route}" style="padding:0;overflow:hidden"><div class="gallery"><div class="thumb" style="border-bottom:1px solid var(--line);aspect-ratio:16/10">${g.thumb}</div></div><div style="padding:12px 16px 16px"><h3 style="margin:0 0 4px;font-size:16px">${escapeHtml(g.title)}</h3><p>${escapeHtml(g.blurb)}</p></div></a>`)
    .join('');
  const infoSection = infoCards
    ? `<div class="section-head"><div><h2>See it, don’t read it</h2><p>Download any chart as SVG or PNG for your own slides.</p></div><a href="${R}infographics/index.html">All infographics →</a></div><div class="grid grid--4" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${infoCards}</div>`
    : '';

  const personaSection = ctx.personas && ctx.personas.length
    ? `<div class="section-head"><div><h2>Who uses PropertyGuru</h2><p>${ctx.personas.length} evidence-informed personas across home seekers, agents, developers, lenders and internal teams.</p></div><a href="${R}users/personas/index.html">All personas →</a></div><div class="grid grid--3">${ctx.personas
        .filter((p) => p.featured)
        .slice(0, 6)
        .map((p) => ctx.personaCard(p, route))
        .join('')}</div>`
    : '';

  const upd = ctx.updateInfo && ctx.updateInfo.count
    ? `<a class="update-banner" href="${R}start/whats-new.html"><span class="icon-tile tone-green">${icon('sparkle', { size: 22 })}</span><div><span class="eyebrow">Updated ${escapeHtml(fmtDate(ctx.updateInfo.batch))}</span><strong>${plural(ctx.updateInfo.count, 'change')} since ${escapeHtml(SITE.baselineAsOf)}</strong><p>${ctx.updateInfo.latest.map((e) => escapeHtml(e.title)).join(' · ')}</p></div><span class="more">See what’s new →</span></a>`
    : '';

  const hero = `<section class="hero" aria-labelledby="hero-title">
  <div>
    <span class="eyebrow">${icon('compass', { size: 16 })} Independent case study · ${escapeHtml(SITE.asOf)}</span>
    <h1 id="hero-title">The Oracle for everything <em>PropertyGuru</em></h1>
    <p class="lede">Company, business, money, law, competitors, users, design and engineering — explained in plain language, sourced, and searchable. Ask a question and get an answer with receipts.</p>
    <form class="ask-box" action="${R}oracle/index.html" method="get" role="search">
      <label class="visually-hidden" for="hero-q">Ask a question</label>
      ${icon('search', { size: 20 })}
      <input id="hero-q" name="q" type="search" placeholder="Try: How does PropertyGuru make money?" autocomplete="off" data-oracle-input>
      <button class="btn btn--primary" type="submit">Ask</button>
    </form>
    <div class="try-row">${STARTER_QUESTIONS.map((q) => `<a class="q-chip" href="${R}oracle/index.html?q=${encodeURIComponent(q)}" data-ask="${escapeHtml(q)}">${escapeHtml(q)}</a>`).join('')}</div>
  </div>
  <div class="hero__media"><img src="${R}assets/images/hero-skyline.jpg" alt="Illustration of Southeast Asian skylines framed by a magnifying glass over a small red house" width="1536" height="1024" fetchpriority="high"></div>
</section>
<div class="stat-row" aria-label="Headline facts">
  <div class="stat"><b>2007</b><span>Founded in Singapore</span></div>
  <div class="stat"><b>4 markets</b><span>Singapore · Malaysia · Thailand · Vietnam</span></div>
  <div class="stat"><b>31M+</b><span>Monthly property seekers</span><small>Company claim, Dec 2024</small></div>
  <div class="stat"><b>50,000+</b><span>Agents on the platform</span><small>Company claim, Dec 2024</small></div>
  <div class="stat"><b>US$1.1B</b><span>EQT take-private, equity value</span><small>US$6.70 per share, closed 13 Dec 2024</small></div>
</div>`;

  const main = `<div class="home">
${hero}
${upd}
<div class="feature-band">
  <a class="feature" href="${R}start/executive-summary.html"><span class="icon-tile tone-red">${icon('compass', { size: 26 })}</span><div><span class="eyebrow">Start here</span><h2>Executive summary</h2><p>The whole case study in ten minutes: what PropertyGuru is, how it earns, where it competes, what changed in 2024 to 2026, and why loans are next.</p></div></a>
  ${ctx.video ? `<a class="feature" href="${R}start/video-overview.html"><span class="icon-tile tone-navy">${icon('play', { size: 26 })}</span><div><span class="eyebrow">Watch · ${Math.floor(ctx.video.duration / 60)}:${String(ctx.video.duration % 60).padStart(2, '0')}</span><h2>${escapeHtml(ctx.video.title)}</h2><p>A narrated, captioned tour of the company, its money, its markets, the design audit and the loans plan.</p></div></a>` : ''}  <a class="feature" href="${R}lending/index.html"><span class="icon-tile tone-green">${icon('calculator', { size: 26 })}</span><div><span class="eyebrow">New</span><h2>Loans &amp; mortgages</h2><p>Country-by-country lending rules, costs and journeys; working calculators; a loan tracker; and a design kit for building PropertyGuru’s loan tool.</p></div></a>
  <a class="feature" href="${R}acronyms/index.html"><span class="icon-tile tone-purple">${icon('abc', { size: 26 })}</span><div><span class="eyebrow">New</span><h2>Acronyms</h2><p>${ctx.acronymCount ? `${ctx.acronymCount} abbreviations` : 'Abbreviations'} decoded: meaning, context, country and where this site uses them. Search, filter, or paste text to decode it.</p></div></a>
  ${ctx.iaInfo ? `<a class="feature" href="${R}ia/explorer.html"><span class="icon-tile tone-blue">${icon('map', { size: 26 })}</span><div><span class="eyebrow">New</span><h2>Product map</h2><p>The structure of PropertyGuru’s website and apps, seen through ${ctx.iaInfo.personas} personas: ${ctx.iaInfo.nodes} nodes across ${ctx.iaInfo.mediums} mediums, and ${ctx.iaInfo.protos} clickable prototypes of user journeys in desktop web, mobile web and app.</p></div></a>` : ''}
  <a class="feature" href="${R}ai/index.html"><span class="icon-tile tone-purple">${icon('chat', { size: 26 })}</span><div><span class="eyebrow">New</span><h2>Power the Oracle with AI</h2><p>Chat with the Oracle using your own AI (ChatGPT, Claude, Gemini, Azure, local models), add your documents and links, keep them fresh and download reports. No login to read; sign in only to use the AI. Runs offline or on your own domain.</p></div></a>
  <a class="feature" href="${R}radar/index.html"><span class="icon-tile tone-orange">${icon('radar', { size: 26 })}</span><div><span class="eyebrow">New</span><h2>Radar</h2><p>Live news, competitor moves, regulation and design signals about PropertyGuru and its markets, with sources, filters and one-click “ask AI about this”.</p></div></a>
</div>
<div class="section-head"><div><h2>Browse by topic</h2><p>${plural(ctx.articles.length, 'article')}, ${plural(ctx.glossaryCount || 0, 'glossary term')} and ${plural(ctx.personas ? ctx.personas.length : 0, 'persona')}, all cross-linked.</p></div></div>
<div class="grid grid--4" style="grid-template-columns:repeat(auto-fit,minmax(250px,1fr))">${catCards}</div>
<div class="section-head"><div><h2>Five markets, five different games</h2><p>Same company, very different rules, buyers and competitors.</p></div><a href="${R}countries/index.html">Country playbooks →</a></div>
<div class="grid grid--5">${countryCards}</div>
${insights}
${infoSection}
${personaSection}
</div>`;
  return renderLayout(ctx, { route, title: SITE.name, description: SITE.tagline, main, currentCat: '', bodyClass: 'is-home' });
}

export function renderCategory(ctx, catId) {
  const route = `${catId}/index.html`;
  const R = rootPrefix(route);
  const c = CATEGORIES[catId];
  const pages = (ctx.articles || []).filter((a) => a.cat === catId).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  const extras = (ctx.extras[catId] || []).map(
    (e) => `<a class="card tone-${c.tone}" href="${relPath(route, e.route)}"><span class="icon-tile">${icon(e.icon || 'sparkle', { size: 22 })}</span><h3>${escapeHtml(e.title)}</h3><p>${escapeHtml(e.summary || '')}</p><span class="more">Open →</span></a>`,
  );
  const rows = pages
    .map((a) => {
      const conf = CONFIDENCE[a.confidence];
      return `<a class="page-row" href="${relPath(route, a.route)}"><div><h3>${escapeHtml(a.title)}</h3><p>${escapeHtml(a.summary)}</p></div><div class="meta">${a.updated ? `<span class="chip tone-green">Updated ${escapeHtml(fmtDate(a.updated))}</span>` : ''}${conf ? `<span class="chip tone-${conf.tone}">${conf.label}</span>` : ''}<span class="chip tone-grey">${a.readMins} min</span></div></a>`;
    })
    .join('');
  const main = `${crumbs(route, [{ label: c.title }])}
<div class="cat-head tone-${c.tone}"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon(c.icon, { size: 30 })}</span><div><h1>${escapeHtml(c.title)}</h1><p>${escapeHtml(c.blurb)}</p></div></div>
${extras.length ? `<h2 class="visually-hidden">Tools and data pages</h2><div class="grid grid--3" style="margin-bottom:24px">${extras.join('')}</div>` : ''}
<h2 class="visually-hidden">Pages in this section</h2>
<div class="page-list">${rows || '<p class="lede">Pages for this section are still being written.</p>'}</div>`;
  return renderLayout(ctx, { route, title: c.title, description: c.blurb, main, currentCat: catId });
}
