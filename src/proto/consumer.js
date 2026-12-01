/* PropertyGuru Oracle: prototype screens, consumer part 1. Chrome, cards, home, search, results, detail, overlays. */
(function (root) {
  'use strict';
  const P = root.PGProto;
  const { esc, cx, ic, btn, iconBtn, pill, tabs, seg, field, toggle, badge, avatar, stars, callout, kv, hot, isHot, photo, price, num, logo, crumbs, split, spark, mark } = P;
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const AGC = ['#5b2a72', '#00113d', '#0a5c57', '#942f00', '#7a4d00'];
  const KIND_ART = { condo: 'tower', hdb: 'hdb', landed: 'landed', house: 'landed', apt: 'tower' };
  const pmt = (loan, ratePct, years) => {
    const r = ratePct / 100 / 12, n = years * 12;
    return r ? (loan * r) / (1 - Math.pow(1 + r, -n)) : loan / n;
  };
  P.pmt = pmt;

  // ---------- site chrome ----------
  // Mega menu and footer labels are the October 2026 Singapore wording from the evidence files; other brands fall back to a generic menu.
  P.MEGA = {
    'pg-sg': {
      Buy: { cols: [['HDB Directory', ['5 Room Flats', '4 Room Flats', '3 Room Flats']], ['Condo Directory', ['Executive Condos', '3 Bedroom Condos', '2 Bedroom Condos']], ['Landed', ['Good Class Bungalows', 'Bungalows', 'Terraced Houses']], ['Buying Resources', ['Find an Agent']]], all: 'View All Properties for Sale' },
      Rent: { cols: [['HDB Directory', ['3 Room Flats', '2 Room Flats', 'HDB Room Rentals']], ['Condo Directory', ['2 Bedroom Condos', '1 Bedroom Condos', 'Condo Room Rentals']], ['Landed', ['Bungalows', 'Terraced Houses', 'Landed House Room Rentals']], ['Rental Resources', ['Find an Agent']]], all: 'View All Rental Properties' },
      Sell: { cols: [['Seller Tools', ['Sell Property', 'Home Value', 'Find an Agent']]] },
      More: { cols: [['Agent', ['Login to AgentNet', 'Agent Offerings']], ['Commercial Properties', ['CommercialGuru']], ['Help Resources', ['Find an Agent', 'AskGuru']]] },
    },
    generic: {
      Buy: { cols: [['Property types', ['Condos', 'Houses', 'Commercial']], ['Resources', ['Find an Agent', 'Guides']]], all: 'View All Properties for Sale' },
      Rent: { cols: [['Property types', ['Condos', 'Houses', 'Rooms']], ['Resources', ['Find an Agent', 'Guides']]], all: 'View All Rental Properties' },
      Sell: { cols: [['Seller tools', ['Sell property', 'Home value']]] },
      More: { cols: [['Agents', ['Agent login']], ['Help', ['Help centre']]] },
    },
  };
  P.FOOTER = {
    'pg-sg': [['PropertyGuru', ['AskGuru', 'Property Guides', 'HDB BTO Launches', 'HDB Resale Prices', 'AgentNet Login', 'Sell/Rent Your Properties', 'Sitemap']], ['Directories', ['Condo Directory', 'HDB Directory', 'Agent Directory']], ['Properties For Sale', ['Singapore Properties For Sale', 'HDB Properties For Sale', 'Condominiums For Sale', 'Executive Condos For Sale', 'Landed Houses For Sale']], ['Properties For Rent', ['Singapore Properties For Rent', 'HDB Properties For Rent', 'Condominiums For Rent', 'Room Rentals', 'Landed Houses For Rent']]],
    generic: [['Company', ['About us', 'Careers', 'Contact us']], ['Explore', ['Buy', 'Rent', 'New projects', 'Find agent']], ['Guides', ['Property guides', 'Sitemap']], ['Legal', ['Terms of service', 'Privacy policy']]],
  };
  P.webHeader = function (b, ctx, o) {
    o = o || {};
    const nav = (o.nav || b.nav)
      .map((d) => `<a href="#" class="pf-wh__i${o.active === d.l ? ' is-on' : ''}"${hot(ctx, 'nav-' + slug(d.l))}>${esc(d.l)}${d.drop ? ic('chevron-down', 16) : ''}</a>`)
      .join('');
    const menu = (P.MEGA[b.id] || P.MEGA.generic)[o.mega];
    const mega = o.mega && menu ? `<div class="pf-mega" role="menu" aria-label="${esc(o.mega)} menu">${menu.cols.map((c) => `<div><h3>${esc(c[0])}</h3>${c[1].map((l, i) => `<a href="#"${i === 0 && isHot(ctx, 'mega-first') ? ' data-hot="1"' : ''}>${esc(l)}</a>`).join('')}</div>`).join('')}${menu.all ? `<div class="pf-mega__all"><a href="#"${isHot(ctx, 'mega-all') ? ' data-hot="1"' : ''}>${esc(menu.all)} ${ic('arrow', 16)}</a></div>` : ''}</div>` : '';
    const hdr = b.hdr || {};
    const navChars = (o.nav || b.nav).reduce((a, d) => a + d.l.length, 0);
    return `<header class="pf-wh${navChars > 60 || (hdr.post && navChars > 40) ? ' pf-wh--dense' : ''}" role="banner">${logo(b, { size: 38 })}<nav class="pf-wh__nav" aria-label="Main">${nav}</nav><div class="pf-wh__r">${hdr.post ? `<button type="button" class="pf-btn pf-btn--outline pf-btn--sm"${hot(ctx, 'post')}>${esc(hdr.post)}</button>` : ''}<button type="button" class="pf-install"${hot(ctx, 'install')}>${ic('phoneapp', 18)}<span>${esc(hdr.install || 'Install app')}</span>${ic('chevron-down', 16)}</button>${iconBtn('bell', 'Notifications', { kind: 'ghost', hot: isHot(ctx, 'bell'), dot: !!o.dot })}${o.user ? `<button type="button" class="pf-wh__user"${hot(ctx, 'account')} aria-label="${esc(P.initials(o.user))} account menu">${avatar(o.user, { size: 40 })}${ic('chevron-down', 16)}</button>` : `<button type="button" class="pf-btn pf-btn--primary pf-btn--sm pf-login"${hot(ctx, 'login')}>${esc(hdr.login || 'Login')}</button>`}</div>${mega}</header>`;
  };
  P.mwebHeader = function (b, ctx, o) {
    o = o || {};
    return `<header class="pf-mh" role="banner">${logo(b, { size: 32 })}<span class="pf-grow"></span>${o.user ? '' : `<button type="button" class="pf-btn pf-btn--primary pf-btn--sm"${hot(ctx, 'get-app')}>${esc((b.hdr && b.hdr.getApp) || 'Get app')}</button>`}<button type="button" class="pf-mh__burger" aria-label="Open menu"${hot(ctx, 'menu')}>${ic('menu', 26)}</button></header>${b.cg && o.cg !== false ? `<a href="#" class="pf-cgstrip">Switch to CommercialGuru ${ic('external', 14)}</a>` : ''}`;
  };
  P.appBar = function (b, ctx, o) {
    o = o || {};
    if (o.home) return `<header class="pf-appbar pf-appbar--left">${logo(b, { size: 30 })}<span class="pf-grow"></span>${iconBtn('bell', 'Notifications', { kind: 'ghost', hot: isHot(ctx, 'bell'), dot: !!o.dot })}</header>`;
    return `<header class="pf-appbar">${iconBtn('back', 'Back', { kind: 'ghost', hot: isHot(ctx, 'back') })}<h1 class="pf-ell">${esc(o.title || '')}</h1>${o.right || '<span style="width:40px"></span>'}</header>`;
  };
  P.tabBar = function (b, ctx, active) {
    return `<nav class="pf-tabbar" aria-label="Primary">${b.tabs.map((t, i) => `<a href="#" class="${i === active ? 'is-on' : ''}"${i === active ? ' aria-current="page"' : ''}${hot(ctx, 'tab-' + slug(t[0]))}>${ic(t[1], 24)}<span>${esc(t[0])}</span></a>`).join('')}</nav>`;
  };
  P.footer = function (b) {
    const cols = P.FOOTER[b.id] || P.FOOTER.generic;
    const sg = b.id === 'pg-sg';
    return `<footer class="pf-ft"><div class="pf-ft__in"><div>${logo(b, { size: 34 })}<p class="pf-cap">Footer reconstructed from public pages. Link groups are shortened.</p></div>${cols.map((c) => `<div><h3>${esc(c[0])}</h3>${c[1].map((l) => `<a href="#">${esc(l)}</a>`).join('')}</div>`).join('')}</div><div class="pf-ft__b"><span>${sg ? 'Acceptable Use Policy · Terms of Service · Privacy Policy · Terms of Purchase' : 'Terms of service · Privacy policy'}</span><span>${ic('globe', 16)} ${sg ? 'Change Country: Malaysia, Thailand, Vietnam' : esc(b.country)}</span></div></footer>`;
  };

  // frame: wraps a layout body with the right chrome for the format
  P.frame = function (s, fmt, ctx, body, o) {
    o = o || {};
    const b = ctx.b;
    if (b.supply) {
      const sp = s.p || {};
      return P.supplyFrame(s, fmt, ctx, body, { role: sp.role || 'agent', nav: sp.nav || 'listings', title: sp.title || o.title || '', tab: sp.tab == null ? 1 : sp.tab, user: sp.user });
    }
    if (fmt === 'web') return `<div class="pf-scroll">${P.webHeader(b, ctx, o)}${body}${o.footer ? P.footer(b) : ''}</div>${o.stick && o.stick.web ? o.stick.web : ''}`;
    if (fmt === 'mweb') return `<div class="pf-scroll">${P.mwebHeader(b, ctx, o)}${body}${o.footer ? P.footer(b) : ''}</div>${o.stick && o.stick.m ? o.stick.m : ''}`;
    return `${o.appbar !== undefined ? o.appbar : P.appBar(b, ctx, { home: true })}<div class="pf-scroll">${body}</div>${o.stick && o.stick.m ? o.stick.m : ''}${o.tab != null ? P.tabBar(b, ctx, o.tab) : ''}`;
  };

  // ---------- cards ----------
  const agentOf = (D, it) => D.agents[(it.agent || 0) % D.agents.length];
  const gallery = (it, i, o) => {
    o = o || {};
    return photo(KIND_ART[it.kind] === 'tower' && i % 2 ? 'interior' : KIND_ART[it.kind] || 'tower', `${it.title}${i}`, { cls: o.cls, inner: `<div class="pf-photo__tr">${iconBtn('eye-off', 'Hide this listing', { kind: 'solid', size: 18, hot: isHot(o.ctx, 'hide-' + i) })}${iconBtn('heart', 'Save listing', { kind: 'solid', size: 18, hot: isHot(o.ctx, 'save-' + i), pressed: !!o.saved })}</div>${o.dots === false ? '' : '<div class="pf-photo__dots"><i></i><i></i><i></i><i></i><i></i></div>'}${it.tag === 'Developer Listing' ? `<span class="pf-photo__bl">${badge('Developer Listing', 'navy')}</span>` : ''}` });
  };
  P.listingCard = function (b, D, it, i, ctx, o) {
    o = o || {};
    const mode = o.mode || 'sale', a = agentOf(D, it), saved = (o.saved || []).indexOf(i) >= 0;
    const facts = `<ul class="pf-lc__facts"><li>${ic('bed', 18)}${it.beds}<span class="pf-sr"> bedrooms</span></li><li>${ic('bath', 18)}${it.baths}<span class="pf-sr"> bathrooms</span></li><li>${ic('area', 18)}${esc(P.sizeLabel(b, it))}</li></ul>`;
    return `<article class="pf-lc"${isHot(ctx, 'card-' + i) ? ' data-hot="1"' : ''} aria-label="${esc(it.title)}"><div class="pf-lc__agent" style="--ag:${AGC[(it.agent || 0) % AGC.length]}">${avatar(a.name, { size: 40, color: '#ffffff33' })}<div class="pf-grow"><b class="pf-ell">${esc(a.name)}</b><span class="pf-ell">${esc(a.agency)}</span></div><button type="button" class="pf-btn pf-btn--white pf-btn--sm"${isHot(ctx, 'contact-' + i) ? ' data-hot="1"' : ''}>Contact</button></div>${gallery(it, i, { cls: 'pf-lc__photo', ctx, saved })}${it.quote ? `<p class="pf-lc__quote">${ic('chat', 14)}<span class="pf-ell">${esc(it.quote)}</span></p>` : ''}<div class="pf-lc__body"><p class="pf-lc__price"><b>${esc(P.listPrice(b, it, mode))}</b>${mode === 'sale' ? `<span>${esc(P.listUnit(b, it, mode))}</span>` : ''}${it.tag === 'Verified' ? `<i class="pf-ver" title="Verified listing">${ic('verified', 18)}</i>` : ''}</p><h3 class="pf-lc__title">${esc(it.title)}</h3><p class="pf-lc__addr">${esc(it.addr)}</p>${facts}${it.mrt ? `<p class="pf-lc__mrt">${ic('train', 16)}${esc(it.mrt)}</p>` : ''}<p class="pf-lc__age">${it.tenure ? esc(it.tenure) + ' · ' : ''}Listed ${2 + i} days ago</p></div></article>`;
  };
  P.projectCard = function (b, D, pj, i, ctx) {
    return `<article class="pf-pc"${isHot(ctx, 'card-' + i) ? ' data-hot="1"' : ''} aria-label="${esc(pj.name)}">${photo('tower', pj.name, { cls: 'pf-pc__photo', inner: `<div class="pf-photo__tr">${iconBtn('heart', 'Shortlist project', { kind: 'solid', size: 18, hot: isHot(ctx, 'save-' + i) })}</div>` })}<div class="pf-pc__body"><div class="pf-pc__tags">${pj.tags.map((t) => badge(t, 'grey')).join('')}</div><h3>${esc(pj.name)}</h3><p class="pf-lc__addr">${esc(pj.addr)}</p>${pj.mrt ? `<p class="pf-lc__mrt">${ic('train', 16)}${esc(pj.mrt)}</p>` : ''}<p class="pf-pc__from"><span>Starting from</span><b>${pj.from ? esc(price(pj.from, b)) : 'Price On Enquiry'}</b></p><p class="pf-cap">${esc(pj.beds)} · ${esc(pj.size)}</p><p class="pf-cap">${esc(pj.dev)}</p></div></article>`;
  };
  P.agentCard = function (b, D, ag, i, ctx) {
    const years = 3 + ((i * 5) % 9), act = 4 + ((i * 7) % 20);
    return `<article class="pf-ac"${isHot(ctx, 'card-' + i) ? ' data-hot="1"' : ''} aria-label="${esc(ag.name)}">${avatar(ag.name, { size: 72 })}<div class="pf-grow"><h3>${esc(ag.name)} ${ic('verified', 16, 'pf-ver')}</h3><div class="pf-row">${stars(ag.rate, ag.rev)}<span class="pf-cap">(${ag.rev} reviews)</span></div><p class="pf-cap pf-ell">${esc(ag.agency)} · ${esc(ag.reg)}</p>${i === 0 ? `<p>${badge('Agent of the Year 2025', 'gold', 'crown')}</p>` : ''}<p class="pf-cap">${ag.deals} sold properties in 3 years · ${act} active sale listings · ${years} years with PropertyGuru</p></div><button type="button" class="pf-btn pf-btn--outline pf-btn--sm"${isHot(ctx, 'contact-' + i) ? ' data-hot="1"' : ''}>Contact</button></article>`;
  };
  const pinLabel = (n, b) => {
    const t = n >= 1e9 ? [n / 1e9, 'B'] : n >= 1e6 ? [n / 1e6, 'M'] : [n / 1e3, 'K'];
    return `${b.cur} ${String(Math.round(t[0] * 100) / 100)}${t[1]}`;
  };
  const pinMap = (D, b, n, ctx, hotIdx) => {
    const pins = [[24, 30], [52, 22], [70, 46], [38, 58], [58, 72], [18, 70]];
    return `<div class="pf-map" role="img" aria-label="Map with ${n} listings">${P.art('map', 'map')}${pins.slice(0, n).map((p, i) => `<span class="pf-pin${i === 0 ? ' is-on' : ''}" style="left:${p[0]}%;top:${p[1]}%"${hotIdx === i ? ' data-hot="1"' : ''}>${esc(pinLabel(D.sale[i % D.sale.length].price, b))}</span>`).join('')}<div class="pf-map__ctl">${iconBtn('plus', 'Zoom in', { kind: 'solid', size: 18 })}${iconBtn('locate', 'My location', { kind: 'solid', size: 18 })}</div></div>`;
  };

  // ---------- home ----------
  const searchTabs = (b, ctx, active) => `<div class="pf-sc__tabs" role="tablist" aria-label="Search type">${b.intents.map((t, i) => `<button type="button" role="tab" aria-selected="${i === active}" class="pf-sc__tab${i === active ? ' is-active' : ''}"${hot(ctx, 'tab-' + slug(t))}>${esc(t)}</button>`).join('')}</div>`;
  const quickPills = (b, ctx, on) => `<div class="pf-quick">${b.quick.map((q, i) => pill(q, { icon: ['building', 'dollar', 'bed'][i] || 'sliders', hot: isHot(ctx, 'quick-' + i), on: (on || []).indexOf(i) >= 0 })).join('')}</div>`;
  P.layouts.home = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), active = p.tab || 0;
    const q = p.q || '';
    const searchRow = `<div class="pf-sc__row"><div class="pf-sc__input${p.focus ? ' is-focus' : ''}"${hot(ctx, 'search')}>${ic('search', 20)}<input type="text" value="${esc(q)}" placeholder="${esc(p.ph || b.ph)}" aria-label="Search by location, project or address" readonly></div><button type="button" class="pf-btn pf-btn--primary pf-sc__go"${hot(ctx, 'search-btn')}>${ic('search', 20)}${fmt === 'web' ? '<span>Search</span>' : '<span class="pf-sr">Search</span>'}</button></div>`;
    const sellPanel = `<div class="pf-sellpanel"><p class="pf-label">Enter your home address</p><div class="pf-sc__row"><div class="pf-sc__input${p.focus ? ' is-focus' : ''}"${hot(ctx, 'search')}>${ic('search', 20)}<input type="text" value="${esc(q)}" placeholder="Search your condo / HDB / street / postcode" aria-label="Your home address" readonly></div><button type="button" class="pf-btn pf-btn--primary pf-sc__go"${hot(ctx, 'search-btn')}><span>Get Started</span></button></div><p class="pf-cap">Need professional help? <a href="#" class="pf-link"${hot(ctx, 'find-selling-agents')}>${active === 2 ? 'Find selling agents' : 'Find agents'}</a></p></div>`;
    const sgSell = b.id === 'pg-sg' && active >= 2;
    const card = `<div class="pf-sc">${searchTabs(b, ctx, active)}${b.cg && fmt === 'web' ? `<a href="#" class="pf-sc__cg"${hot(ctx, 'cg')}>Switch to CommercialGuru ${ic('external', 14)}</a>` : ''}${sgSell ? sellPanel : searchRow + quickPills(b, ctx)}</div>`;
    const projs = D.projects.slice(0, fmt === 'web' ? 3 : 2).map((pj, i) => P.projectCard(b, D, pj, i, { hot: ctx.hot === 'proj-0' && i === 0 ? 'card-0' : '' })).join('');
    const awards = `<section class="pf-sec pf-mod"><h2 class="pf-h2">Asia Property Awards</h2><div class="pf-award"><p>Best Breakthrough Developer</p><h3>Singapore's Developers Bring Home the Gold</h3><button type="button" class="pf-btn pf-btn--white pf-btn--sm">Learn More</button></div></section>`;
    const latest = `<section class="pf-sec pf-mod"><div class="pf-row"><h2 class="pf-h2 pf-grow" style="margin:0">Latest Projects</h2><a href="#" class="pf-link"${hot(ctx, 'view-more')}>View More</a></div><div class="${fmt === 'web' ? 'pf-grid3' : 'pf-hscroll'}" style="margin-top:16px">${projs}</div></section>`;
    const askguru = `<section class="pf-sec pf-mod"><div class="pf-askblock"><div class="pf-grow"><h2 class="pf-h3">AskGuru</h2><p>Make confident property decisions with advice from our PropertyGuru community of experts</p><div class="pf-chips" style="margin-top:12px">${['Home Buying', 'Condo Questions', 'HDB Questions', 'Home Selling'].map((c) => pill(c)).join('')}</div></div><div class="pf-askblock__btns"><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'ask-question')}>Ask a Question</button><button type="button" class="pf-btn pf-btn--outline">Browse Questions</button></div></div></section>`;
    const seo = `<section class="pf-sec pf-mod"><div class="pf-seocards">${['Most Properties', 'User Reviews', 'Latest Launches', 'Rental Properties'].map((t) => `<a href="#" class="pf-seocard"><b>${t}</b>${ic('arrow', 18)}</a>`).join('')}</div></section>`;
    const mods = b.id === 'pg-sg' ? [awards, latest, askguru, seo] : [latest];
    const body = fmt === 'web'
      ? `<main><section class="pf-mast"><div class="pf-mast__bg">${P.art('tower', 'masthead')}</div>${card}</section><div class="pf-wrap">${mods.join('')}</div></main>`
      : `<main class="pf-home-m"><section class="pf-hero-m">${fmt === 'app' ? '<h1 class="pf-h1">Find your home</h1>' : ''}${card}</section>${mods.join('')}</main>`;
    return P.frame(s, fmt, ctx, body, { footer: true, tab: fmt === 'app' ? 0 : null, mega: p.mega, active: p.active, user: p.user });
  };

  // ---------- suggest ----------
  P.layouts.suggest = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), q = p.q || D.suggest[0][0].slice(0, 4);
    const sug = (p.sug || D.suggest).map((x, i) => `<li><a href="#" class="pf-sug"${hot(ctx, 'sug-' + i)}>${ic(/MRT|BTS|LRT|Metro/.test(x[1]) ? 'train' : /Project/.test(x[1]) ? 'building' : 'pin', 20)}<span><b>${esc(x[0])}</b><small>${esc(x[1])}</small></span></a></li>`).join('');
    const recent = `<h2 class="pf-h4 pf-sug__h">Recent searches</h2><ul>${[D.areas[1], D.areas[0]].map((a) => `<li><a href="#" class="pf-sug">${ic('clock', 20)}<span><b>${esc(a)}</b><small>${esc(p.mode === 'rent' ? 'Rent' : 'Buy')}</small></span></a></li>`).join('')}</ul>`;
    const sugTabs = b.id === 'pg-sg' ? `<div class="pf-sugtabs" role="tablist" aria-label="Search suggestions">${['Recent', 'Saved', 'Search by'].map((t, i) => `<button type="button" role="tab" aria-selected="${i === (p.by ? 2 : 0)}" class="${i === (p.by ? 2 : 0) ? 'is-on' : ''}">${t}</button>`).join('')}</div>` : '';
    const byList = ['Search by MRT/LRT', 'Search by District', 'Search by Area', 'Search by HDB Estate', 'Anywhere in Singapore'].map((t, i) => `<li><a href="#" class="pf-sug"${hot(ctx, 'by-' + i)}>${ic(i === 0 ? 'train' : i === 4 ? 'globe' : 'pin', 20)}<span><b>${esc(t)}</b></span></a></li>`).join('');
    if (fmt === 'web') return P.layouts.home({ p: { tab: p.tab || 0, q, focus: true } }, 'web', ctx).replace('<div class="pf-sc__row">', '<div class="pf-sc__row pf-sc__row--sug">').replace(/(<div class="pf-quick">)/, `<div class="pf-sugbox" role="group" aria-label="Suggestions">${sugTabs}<ul>${p.by ? byList : sug}</ul></div>$1`);
    const top = `<div class="pf-sugbar">${iconBtn('back', 'Back', { kind: 'ghost' })}<div class="pf-sc__input is-focus">${ic('search', 20)}<input type="text" value="${esc(q)}" aria-label="Search" readonly><span class="pf-clear">${ic('close', 16)}</span></div></div>`;
    const body = `<main class="pf-sugpage">${top}${sugTabs}<ul aria-label="Suggestions">${p.by ? byList : sug}</ul>${p.by ? '' : recent}</main>`;
    return `<div class="pf-scroll">${body}</div>`;
  };

  // ---------- results ----------
  const ruleCount = (b, p) => p.countLabel || (p.kind === 'project' ? '1,240 new projects' : p.kind === 'agent' ? '2,380 agents' : p.mode === 'rent' ? '3,700 properties for rent' : '4,900 properties for sale');
  P.layouts.results = function (s, fmt, ctx) {
    if ((s.p || {}).kind === 'agent') return P.layouts.agentdir(s, fmt, ctx);
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), mode = p.mode || 'sale', kind = p.kind || 'listing';
    const src = kind === 'project' ? D.projects : kind === 'agent' ? D.agents : D[mode];
    const idx = p.items || src.map((_, i) => i);
    const cards = idx.slice(0, p.n || 3).map((i) => (kind === 'project' ? P.projectCard(b, D, src[i], i, ctx) : kind === 'agent' ? P.agentCard(b, D, src[i], i, ctx) : P.listingCard(b, D, src[i], i, ctx, { mode, saved: p.saved }))).join('');
    const filters = p.filters || [];
    const pills = `<div class="pf-pills">${pill('Filters', { icon: 'filter', badge: filters.length ? String(filters.length) : '', hot: isHot(ctx, 'filters') })}${b.quick.map((q, i) => pill(filters.indexOf(q) >= 0 ? q : p.pillOn && p.pillOn[i] ? p.pillOn[i] : q, { icon: ['building', 'dollar', 'bed'][i] || 'sliders', on: !!(p.pillOn && p.pillOn[i]) || filters.indexOf(q) >= 0, hot: isHot(ctx, 'quick-' + i) })).join('')}</div>`;
    const tabList = p.tabs || b.resTabs || (b.country === 'SG' ? ['All', 'New Projects', 'Eligible Properties'] : ['All', 'New Project']);
    const tabsEl = tabList.length ? tabs(tabList, p.tab || 0, { hot: ctx.hot === 'tab-1' ? 1 : undefined, label: 'Result types' }) : '';
    const q = p.q === undefined ? (kind === 'agent' ? '' : D.areas[0]) : p.q;
    const searchRow = `<div class="pf-srp__search"><div class="pf-srp__input"${hot(ctx, 'search')}>${ic('search', 20)}<input type="text" value="${esc(q)}" placeholder="Search Location" aria-label="Search location" readonly></div>${fmt === 'web' ? `<button type="button" class="pf-btn pf-btn--outline"${hot(ctx, 'save-search')}>${ic('bookmark', 20)}<span>Save Search</span></button>` : iconBtn('bookmark', 'Save search', { hot: isHot(ctx, 'save-search') })}</div>`;
    const sortEl = fmt === 'web' ? `<button type="button" class="pf-btn pf-btn--outline pf-btn--sm pf-sort"${hot(ctx, 'sort')}>${ic('sort', 18)}<span>${esc(p.sort || 'Recommended')}</span>${ic('chevron-down', 16)}</button>` : `<button type="button" class="pf-btn pf-btn--outline pf-btn--sm pf-ibtn-sq" aria-label="Sort"${hot(ctx, 'sort')}>${ic('sort', 20)}</button>`;
    const mapOn = p.view === 'map';
    const toggleRow = fmt === 'web'
      ? `<div class="pf-srp__bar"><label class="pf-maptoggle">Map View ${`<button type="button" role="switch" aria-checked="${mapOn}" aria-label="Map View" class="pf-sw${mapOn ? ' is-on' : ''}"${hot(ctx, 'map-toggle')}><i></i></button>`}</label>${sortEl}</div>`
      : `<div class="pf-srp__bar"><span class="pf-grow">${esc(ruleCount(b, p))}</span>${sortEl}</div>${seg(['List', 'Map'], mapOn ? 1 : 0, { icons: ['list', 'map'], hot: ctx.hot === 'map-toggle' ? 1 : undefined, label: 'View' })}`;
    let body;
    if (fmt === 'web') {
      const rail = mapOn ? pinMap(D, b, Math.min(6, idx.length + 2), ctx) : `<aside class="pf-rail"><h2 class="pf-h3">Explore ${esc(b.name)}</h2><p>There are ${esc(ruleCount(b, p))}. Use the property search tool to find the right new launch and resale properties with detailed information, market insights and verified agents.</p><a href="#">Show More</a><h3>Properties by bedroom</h3><p><a href="#">2 Bedrooms</a> | <a href="#">3 Bedrooms</a></p><h3>Properties by ownership</h3><p><a href="#">Freehold</a> | <a href="#">99-year Leasehold</a></p><h3>Properties by price</h3><p><a href="#">Under ${esc(b.cur)} 600 K</a> | <a href="#">Under ${esc(b.cur)} 700 K</a></p></aside>`;
      body = `<main class="pf-srp"><div class="pf-srp__in">${crumbs(['Home', kind === 'agent' ? 'Find an Agent' : kind === 'project' ? 'New Projects' : mode === 'rent' ? 'Property for Rent' : 'Apartment & Condo for Sale'])}${searchRow}${pills}${tabsEl}<p class="pf-srp__count">${esc(ruleCount(b, p))}</p><div class="pf-srp__grid${mapOn ? ' is-map' : ''}"><section aria-label="Results">${toggleRow}${cards}</section>${rail}</div></div></main>`;
    } else if (mapOn) {
      body = `<main class="pf-srp pf-srp--m">${`<div class="pf-srp__top">${searchRow}${pills}${seg(['List', 'Map'], 1, { icons: ['list', 'map'], hot: ctx.hot === 'map-toggle' ? 0 : undefined, label: 'View' })}</div>`}<div class="pf-srp__mapwrap">${pinMap(D, b, 6, ctx)}<div class="pf-srp__peek">${P.listingCard(b, D, src[0], 0, ctx, { mode })}</div></div></main>`;
    } else {
      body = `<main class="pf-srp pf-srp--m">${fmt === 'mweb' ? crumbs(['Home', 'Apartment & Condo for Sale']) : ''}${searchRow}${pills}${tabsEl}${toggleRow}${cards}</main>`;
    }
    const appbar = fmt === 'app' ? `<header class="pf-appbar">${iconBtn('back', 'Back', { kind: 'ghost' })}<h1>Search Results</h1><span style="width:40px"></span></header>` : undefined;
    return P.frame(s, fmt, ctx, body, { appbar, tab: fmt === 'app' ? 0 : null, mega: p.mega, active: mode === 'rent' ? 'Rent' : 'Buy', user: p.user });
  };

  // ---------- detail ----------
  const calcBlock = (b, ctx, it, o) => {
    o = o || {};
    const priceN = it.price || 1500000, down = o.down || 0.25, yrs = o.years || 25, rate = o.rate || 3.2;
    const loan = priceN * (1 - down), m = pmt(loan, rate, yrs), tot = m * yrs * 12;
    return `<div class="pf-calcbox"><div class="pf-calcbox__in"><div class="pf-grid2">${field('Property price', num(priceN), { suffix: b.cur })}${field('Down payment', Math.round(down * 100) + '%', { suffix: b.cur + ' ' + num(priceN * down) })}${field('Loan tenure', String(yrs), { suffix: 'years' })}${field('Interest rate', rate.toFixed(2), { suffix: '% p.a.' })}${b.id === 'pg-sg' ? `<a href="#" class="pf-link"${hot(ctx, 'best-rate')}>Apply today's best rate</a>` : ''}</div><div class="pf-calcbox__out"><p class="pf-cap">Estimated monthly repayment</p><p class="pf-calcbox__m"><b>${esc(b.cur)} ${num(m)}</b><span>/ month</span></p>${split([{ l: 'Principal', v: loan, t: b.cur + ' ' + num(loan) }, { l: 'Interest', v: Math.max(0, tot - loan), t: b.cur + ' ' + num(Math.max(0, tot - loan)) }])}<p class="pf-cap">Illustrative only. Banks decide the real rate, tenure and approved amount.</p></div></div>${o.cta === false ? '' : callout(`<b>Can I afford this property?</b> Check what you can borrow from your income and debts before you contact an agent. <a href="#" class="pf-link"${hot(ctx, 'afford')}>Check affordability</a>`, 'blue', 'calculator')}</div>`;
  };
  P.calcBlock = calcBlock;
  P.layouts.detail = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), mode = p.mode || 'sale', isPj = p.kind === 'project';
    const it = isPj ? null : D[mode][p.i || 0], pj = isPj ? D.projects[p.i || 0] : null;
    const a = isPj ? null : agentOf(D, it);
    const title = isPj ? pj.name : it.title, addr = isPj ? pj.addr : it.addr;
    const gal = fmt === 'web'
      ? `<div class="pf-gal">${[0, 1, 2, 3, 4].map((k) => photo(isPj ? (k % 2 ? 'interior' : 'tower') : k % 2 ? 'interior' : KIND_ART[it.kind] || 'tower', title + k, { cls: 'pf-gal__' + k, inner: k === 4 ? `<span class="pf-gal__more">${ic('camera', 18)} See all 24 photos</span>` : '' })).join('')}</div>`
      : `<div class="pf-galm">${photo(isPj ? 'tower' : KIND_ART[it.kind] || 'tower', title, { cls: 'pf-galm__p', inner: `<div class="pf-photo__tl">${iconBtn('back', 'Back', { kind: 'solid', size: 20 })}</div><div class="pf-photo__tr">${iconBtn('heart', 'Save', { kind: 'solid', size: 18, hot: isHot(ctx, 'save') })}${iconBtn('share', 'Share', { kind: 'solid', size: 18 })}${iconBtn('more', 'More', { kind: 'solid', size: 18 })}</div><div class="pf-photo__dots"><i></i><i></i><i></i><i></i><i></i></div><span class="pf-chip-photo pf-photo__cnt">${ic('camera', 14)} 24</span>` })}</div>`;
    const head = isPj
      ? `<div class="pf-dh"><div class="pf-dh__logo">${mark(44, '#9aa3ab')}</div><div class="pf-grow"><h1 class="pf-h1">${esc(title)}</h1><p class="pf-dh__tag">${esc(pj.tagline || '')}</p><p class="pf-dh__addr">${esc(addr)}</p>${pj.mrt ? `<p class="pf-lc__mrt">${ic('train', 16)}${esc(pj.mrt)}</p>` : ''}<div class="pf-pc__tags">${pj.tags.map((t) => badge(t, 'grey')).join('')}</div></div>${fmt === 'web' ? `<button type="button" class="pf-btn pf-btn--outline pf-btn--sm">See on Map</button>` : ''}</div><div class="pf-fromrow"><div><span class="pf-cap">Starting from</span><b class="pf-h3">${pj.from ? esc(price(pj.from, b)) : 'Price On Enquiry'}</b></div><ul class="pf-ficons"><li><i>${ic('bed', 22)}</i>${esc(pj.beds)} bed</li><li><i>${ic('bath', 22)}</i>1, 2, 3, 4 bath</li><li><i>${ic('area', 22)}</i>${esc(pj.size)}</li></ul><button type="button" class="pf-btn pf-btn--outline pf-btn--sm"${hot(ctx, 'unit-types')}>See Unit Types and Prices</button></div>`
      : `<div class="pf-dh pf-dh--l"><div class="pf-grow"><p class="pf-dprice"><b>${esc(P.listPrice(b, it, mode))}</b>${mode === 'sale' ? `<span>${esc(P.listUnit(b, it, mode))}</span>` : ''}${it.tag === 'Verified' ? `<i class="pf-ver">${ic('verified', 20)}</i>` : ''}</p><h1 class="pf-h3">${esc(title)}</h1><p class="pf-dh__addr">${esc(addr)}</p>${it.mrt ? `<p class="pf-lc__mrt">${ic('train', 16)}${esc(it.mrt)}</p>` : ''}</div></div><ul class="pf-ficons pf-ficons--l"><li><i>${ic('bed', 22)}</i>${it.beds} bed</li><li><i>${ic('bath', 22)}</i>${it.baths} bath</li><li><i>${ic('area', 22)}</i>${esc(P.sizeLabel(b, it))}</li><li><i>${ic('building', 22)}</i>${esc(it.tenure || 'Rental')}</li></ul>`;
    const about = `<section class="pf-sec"><h2 class="pf-h3">About this property</h2><p class="pf-lc__quote pf-lc__quote--bar">${esc(isPj ? pj.tagline : it.quote)}</p><p class="pf-desc">${isPj ? `Introducing ${esc(title)}, a development by ${esc(pj.dev)}. Designed for everyday convenience with transport links nearby, a full range of facilities and a choice of unit types. This is a sample description written for the prototype.` : `A well-kept ${esc(it.kind === 'hdb' ? 'HDB flat' : it.kind === 'landed' || it.kind === 'house' ? 'landed home' : 'unit')} at ${esc(addr)}. Close to transport, schools and daily amenities. Viewing by appointment. This is a sample description written for the prototype.`}</p></section>`;
    const amen = `<section class="pf-sec" id="pf-amen"><h2 class="pf-h3">What's nearby</h2><div class="pf-chips">${[['train', 'MRT / LRT'], ['bus', 'Bus'], ['school', 'Schools'], ['bookmark', 'Saved places']].map((c) => pill(c[1], { icon: c[0] })).join('')}</div><div class="pf-mapbox">${P.art('map', 'nearby')}</div></section>`;
    const mort = isPj ? '' : `<section class="pf-sec" id="pf-mort"><h2 class="pf-h3">Mortgage calculator</h2>${calcBlock(b, ctx, it)}</section>`;
    const insights = isPj ? `<section class="pf-sec"><h2 class="pf-h3">Unit types and prices</h2><table class="pf-table"><thead><tr><th scope="col">Unit type</th><th scope="col">Size</th><th scope="col">Price</th></tr></thead><tbody>${[['1 bedroom', '474 - 560 ' + b.area], ['2 bedrooms', '656 - 850 ' + b.area], ['3 bedrooms', '1,001 - 1,270 ' + b.area]].map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>Price On Enquiry</td></tr>`).join('')}</tbody></table></section>` : `<section class="pf-sec"><h2 class="pf-h3">Price insights</h2><div class="pf-ins"><div><span class="pf-cap">Estimated value</span><b>${esc(price(it.price * 0.97, b))}</b></div><div><span class="pf-cap">Nearby average</span><b>${esc(P.listUnit(b, it, 'sale') || '-')}</b></div>${spark([4, 5, 5, 6, 7, 7, 8, 9], { w: 160, h: 48, label: 'Price trend for the last 12 months' })}</div></section>`;
    const agentBlock = isPj ? `<div class="pf-enq__who">${mark(36, '#9aa3ab')}<b>${esc(pj.dev)}</b></div>` : `<div class="pf-enq__who">${avatar(a.name, { size: 48 })}<div><b>${esc(a.name)}</b><span class="pf-cap">${esc(a.agency)} · ${esc(a.reg)}</span><span>${stars(a.rate, a.rev)}</span></div></div>`;
    const enqCard = `<aside class="pf-enq" aria-label="Contact">${agentBlock}<button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'whatsapp')}>${ic('whatsapp', 20)}<span>${!isPj && b.id === 'pg-sg' ? 'WhatsApp Web' : !isPj && b.id === 'pg-my' ? 'Chat on WhatsApp' : 'WhatsApp'}</span></button>${!isPj && b.id === 'pg-my' ? '<button type="button" class="pf-btn pf-btn--outline pf-btn--block">View Phone Number</button>' : ''}<button type="button" class="pf-btn pf-btn--outline pf-btn--block"${hot(ctx, 'enquire')}>${!isPj && b.id === 'pg-sg' ? 'Other ways to enquire' : !isPj && b.id === 'pg-my' ? 'Send Enquiry' : 'Enquire Now'}</button><p class="pf-cap pf-enq__c">I confirm that I have read the <a href="#">privacy policy</a> and allow my information to be shared with this ${isPj ? 'developer' : 'agent'} who may contact me later.</p></aside>`;
    const stickWeb = `<div class="pf-stick pf-stick--web"><div class="pf-row pf-grow">${isPj ? mark(32, '#9aa3ab') : avatar(a.name, { size: 36 })}<b>${esc(isPj ? pj.dev : a.name)}</b></div>${iconBtn('whatsapp', 'WhatsApp', { kind: 'red' })}<button type="button" class="pf-btn pf-btn--outline pf-btn--sm">Enquire</button></div>`;
    const stickM = `<div class="pf-stick">${isPj ? '' : `<div class="pf-row pf-grow">${avatar(a.name, { size: 36 })}<div class="pf-grow"><b class="pf-ell">${esc(a.name)}</b><span class="pf-cap pf-ell">${esc(a.agency)}</span></div></div>`}${iconBtn('whatsapp', 'WhatsApp', { kind: 'red', hot: isHot(ctx, 'whatsapp') })}<button type="button" class="pf-btn pf-btn--primary ${isPj ? 'pf-grow' : ''}"${hot(ctx, 'enquire')}>${isPj ? 'Enquire Now' : 'Contact Agent'}</button></div>`;
    let body;
    const crumbList = ['Home', isPj ? 'New Projects' : mode === 'rent' ? 'For Rent' : 'For Sale', title];
    if (fmt === 'web') {
      body = `<main class="pf-detail"><div class="pf-detail__in">${crumbs(crumbList)}${gal}<div class="pf-detail__grid"><div class="pf-detail__main"><div class="pf-detail__acts">${pill('Shortlist', { icon: 'heart', on: true, hot: isHot(ctx, 'save') })}${pill('Share', { icon: 'share' })}${iconBtn('more', 'More actions')}</div>${head}${about}${amen}${mort}${insights}</div><div class="pf-detail__side">${enqCard}</div></div></div></main>`;
    } else if (fmt === 'mweb') {
      body = `<main class="pf-detail pf-detail--m">${gal}<div class="pf-pad">${head}${about}${amen}${mort}${insights}</div></main>`;
    } else {
      const tabNames = ['Amenities', 'Mortgage', 'Price Insights', 'Price History'];
      const tabI = p.tab || 0;
      const sections = [amen, mort || insights, insights, insights];
      body = `<main class="pf-detail pf-detail--m">${gal}<div class="pf-pad">${head}${tabs(tabNames, tabI, { label: 'Property sections' })}${sections[tabI]}${about}</div></main>`;
    }
    return P.frame(s, fmt, ctx, body, { appbar: '', stick: { web: stickWeb, m: stickM }, tab: null, active: mode === 'rent' ? 'Rent' : 'Buy', user: p.user });
  };

  // ---------- overlays ----------
  const modalWrap = (fmt, inner, o) => {
    o = o || {};
    return fmt === 'web'
      ? `<div class="pf-ov" role="dialog" aria-modal="true" aria-label="${esc(o.label || 'Dialog')}"><div class="pf-scrim"></div><div class="pf-modal"><span class="pf-modal__x">${iconBtn('close', 'Close', { kind: 'ghost' })}</span>${inner}</div></div>`
      : `<div class="pf-ov${o.full ? ' pf-ov--full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.label || 'Dialog')}"><div class="pf-scrim"></div><div class="pf-sheet"><div class="pf-sheet__grab"></div>${inner}</div></div>`;
  };
  P.overlays = {
    enquiry(s, fmt, ctx, o) {
      const b = ctx.b, D = P.demoFor(b.id), a = D.agents[(o.agent || 0) % D.agents.length], title = o.title || D.sale[0].title;
      const phone = b.country === 'SG' ? '+65' : b.country === 'MY' ? '+60' : b.country === 'TH' ? '+66' : b.country === 'VN' ? '+84' : '+62';
      return modalWrap(fmt, `<h2 class="pf-ov-title">Contact ${esc(o.who || a.name)}</h2><p class="pf-cap">About ${esc(title)}</p><div class="pf-form">${field('Name', o.name || 'Sample Buyer', { focus: false })}${field('Mobile number', '9123 4567', { icon: null, suffix: phone, state: o.err ? 'error' : '', help: o.err ? 'Enter a valid mobile number so the agent can reach you.' : '' })}${field('Email', 'sample.buyer@example.com')}<label class="pf-field"><span class="pf-label">Message</span><div class="pf-input pf-ta"><span>${esc(o.msg || `Hi, I am interested in ${title}. Please contact me.`)}</span></div></label><label class="pf-consent"><span class="pf-cbx is-on">${ic('check', 14)}</span><span>I agree to the <a href="#">terms of use</a> and <a href="#">privacy policy</a> and allow my details to be shared with this ${o.dev ? 'developer' : 'agent'}.</span></label><button type="button" class="pf-btn pf-btn--primary pf-btn--block pf-btn--lg"${hot(ctx, 'send')}>${o.cta || 'Send enquiry'}</button><button type="button" class="pf-btn pf-btn--wa pf-btn--block">${ic('whatsapp', 20)}<span>Chat on WhatsApp instead</span></button></div>`, { label: 'Enquiry' });
    },
    otp(s, fmt, ctx, o) {
      if ((o.step || 2) === 1) {
        return modalWrap(fmt, `<h2 class="pf-ov-title">Add mobile number</h2><p class="pf-cap">Agents respond 4x faster when they can call you.</p><p class="pf-desc" style="margin:10px 0 16px">Verify your phone number to secure your account and connect with trusted agents about relevant properties.</p>${field('Mobile Number', o.phone || '9123 4567', { suffix: o.cc || '+65', focus: true })}<button type="button" class="pf-btn pf-btn--primary pf-btn--block pf-btn--lg"${hot(ctx, 'confirm')}>Confirm</button>`, { label: 'Add mobile number' });
      }
      return modalWrap(fmt, `<h2 class="pf-ov-title">Verify OTP</h2><p class="pf-cap">We sent a code via ${esc(o.via || 'SMS')} to ${esc(o.phone || '+65 9••• 4567')}. Enter it below to verify your number.</p><div class="pf-otp">${[4, 8, 2, 7, '', ''].map((d) => `<span class="${d === '' ? '' : 'is-fill'}">${d}</span>`).join('')}</div><p class="pf-cap">Didn't receive? <a href="#">Resend code</a></p><div class="pf-row" style="gap:12px"><button type="button" class="pf-btn pf-btn--outline pf-grow">Back</button><button type="button" class="pf-btn pf-btn--primary pf-grow"${hot(ctx, 'verify')}>Submit</button></div>`, { label: 'Verify OTP' });
    },
    login(s, fmt, ctx, o) {
      const T = {
        enquire: ['Log In or Sign Up', 'Please verify your identity by logging in or creating an account with us. This will also help increase your chances of response from agents.'],
        hide: ['Log In or Sign Up', 'Please log in to your account or sign up for a new account to hide this listing.'],
        report: ['Log In or Sign Up', 'Please log in to your account or sign up for a new account to report this listing.'],
        save: ['Welcome to Property Guru', 'Please Login or Sign-up to save the search and create an email alert.'],
        shortlist: ['Log In or Sign Up', 'Please log in to your account or sign up for a new account to shortlist this property.'],
      }[o.why || 'default'] || ['Welcome to PropertyGuru', 'Get the most out of your PropertyGuru experience by logging in or signing up.'];
      const wa = o.why === 'enquire' || !o.why;
      return modalWrap(fmt, `<h2 class="pf-ov-title">${esc(T[0])}</h2><p class="pf-cap">${esc(T[1])}</p><div class="pf-form">${field('Mobile number or email', o.value || 'sample.buyer@example.com', { focus: true })}${wa ? `<button type="button" class="pf-btn pf-btn--primary pf-btn--block pf-btn--lg"${hot(ctx, 'wa-code')}>${ic('whatsapp', 20)}<span>Get code via WhatsApp</span></button><p class="pf-cap">We'll send a verification code via WhatsApp to confirm it's really you. Your number is shared only with the agent you're contacting.</p>` : ''}<button type="button" class="pf-btn ${wa ? 'pf-btn--outline' : 'pf-btn--primary'} pf-btn--block pf-btn--lg"${hot(ctx, 'continue')}>Continue</button></div>`, { label: T[0] });
    },
    contact(s, fmt, ctx, o) {
      const items = fmt === 'web' ? [['qr', 'WhatsApp Mobile', 'Scan to start a new WhatsApp chat on your mobile device'], ['phone', 'View Phone Number', 'Reveal the agent number'], ['mail', 'Send Enquiry', 'Message the agent through PropertyGuru']] : [['whatsapp', 'Continue to WhatsApp', 'Chat with the agent'], ['phone', 'Continue to Call', 'Call the agent'], ['mail', 'Send Enquiry', 'Fill in a short form']];
      return modalWrap(fmt, `<h2 class="pf-ov-title">${fmt === 'web' ? 'Other ways to enquire' : 'Contact Agent'}</h2><ul class="pf-sortlist">${items.map((x, i) => `<li><button type="button"${hot(ctx, 'way-' + i)}><span class="pf-row" style="gap:12px">${ic(x[0], 22)}<span><b>${esc(x[1])}</b><small style="display:block;color:var(--mut)">${esc(x[2])}</small></span></span>${ic('chevron-right', 18)}</button></li>`).join('')}</ul>`, { label: 'Contact options' });
    },
    sent(s, fmt, ctx, o) {
      return modalWrap(fmt, `<div class="pf-done"><span class="pf-done__i">${ic('check', 32)}</span><h2 class="pf-ov-title">${esc(o.title || 'Enquiry sent')}</h2><p>${esc(o.text || 'The agent will reply by WhatsApp or phone. You can follow the conversation under My Activities.')}</p><button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'done')}>${esc(o.cta || 'View my activities')}</button><button type="button" class="pf-btn pf-btn--ghost pf-btn--block">Keep searching</button></div>`, { label: 'Confirmation' });
    },
    share(s, fmt, ctx) {
      return modalWrap(fmt, `<h2 class="pf-ov-title">Share this listing</h2><div class="pf-share">${[['whatsapp', 'WhatsApp'], ['mail', 'Email'], ['link', 'Copy link'], ['chat', 'Messages']].map((x, i) => `<button type="button"${i === 0 ? hot(ctx, 'share-wa') : ''}><i>${ic(x[0], 24)}</i><span>${x[1]}</span></button>`).join('')}</div>`, { label: 'Share' });
    },
    filters(s, fmt, ctx, o) {
      const b = ctx.b;
      const chips = (a, on) => `<div class="pf-chips">${a.map((x, i) => pill(x, { on: on.indexOf(i) >= 0 })).join('')}</div>`;
      const inner = `<div class="pf-fhead"><h2 class="pf-ov-title">Filters</h2><button type="button" class="pf-link">Reset</button></div><h3 class="pf-h4">Property type</h3>${chips(b.country === 'SG' ? ['Condo', 'HDB', 'Landed', 'Commercial'] : ['Condo', 'Apartment', 'Landed', 'Commercial'], o.type || [0])}<h3 class="pf-h4">Price range</h3><div class="pf-grid2">${field('Min', num(o.min || 0), { suffix: b.cur })}${field('Max', o.max ? num(o.max) : 'No max', { suffix: b.cur })}</div><h3 class="pf-h4">Bedrooms</h3>${chips(['Studio', '1', '2', '3', '4', '5+'], o.beds || [])}<h3 class="pf-h4">More filters</h3>${toggle('Verified Listings', !!o.verified, { hot: isHot(ctx, 'verified') })}${toggle('Everyone Welcome', false)}<button type="button" class="pf-btn pf-btn--primary pf-btn--block pf-btn--lg"${hot(ctx, 'apply')}>Show 1,243 results</button>`;
      return modalWrap(fmt, inner, { label: 'Filters', full: true });
    },
    sort(s, fmt, ctx) {
      return modalWrap(fmt, `<h2 class="pf-ov-title">Sort by</h2><ul class="pf-sortlist">${['Recommended', 'Newest', 'Price: low to high', 'Price: high to low', 'Size: large to small'].map((x, i) => `<li><button type="button" class="${i === 0 ? 'is-on' : ''}"${i === 2 ? hot(ctx, 'sort-opt') : ''}>${esc(x)}${i === 0 ? ic('check', 18) : ''}</button></li>`).join('')}</ul>`, { label: 'Sort' });
    },
    appgate(s, fmt, ctx) {
      return modalWrap(fmt, `<h2 class="pf-ov-title">Try it on our app</h2><p class="pf-desc" style="margin:10px 0 16px">This feature is only available in the app. Enjoy enhanced tools for a smoother experience on app.</p><button type="button" class="pf-btn pf-btn--primary pf-btn--block pf-btn--lg"${hot(ctx, 'got-it')}>Got it</button>`, { label: 'Try it on our app' });
    },
  };

  // The prototype is a picture of a screen. Its landmarks would duplicate the host page's own, so they become plain groups.
  // Scrolling panes get a tab stop so keyboard users can scroll them, and heading levels never skip below the host page's h2.
  const flatten = (html) => {
    let prev = 2;
    return html
      .replace(/ role="(?:banner|main|contentinfo|complementary|navigation)"/g, '')
      .replace(/<(main|header|footer|aside)\b/g, '<div data-el="$1"')
      .replace(/<\/(?:main|header|footer|aside)>/g, '</div>')
      .replace(/<nav\b/g, '<div role="group" data-el="nav"')
      .replace(/<\/nav>/g, '</div>')
      .replace(/<div class="pf-scroll">/g, '<div class="pf-scroll" tabindex="0" role="group" aria-label="Screen content">')
      .replace(/<div class="pf-chat__b">/g, '<div class="pf-chat__b" tabindex="0" role="group" aria-label="Conversation">')
      .replace(/<h([1-6])\b/g, (m, n) => {
        const level = Math.min(Math.max(Number(n), 3), prev + 1);
        prev = level;
        return `<h${n} aria-level="${level}"`;
      });
  };

  // top-level render
  P.render = function (s, fmt, opts) {
    opts = opts || {};
    const b = P.brandOf(s.brand);
    const ctx = { b, hot: s.hot || '', fmt };
    const lay = P.layouts[s.layout];
    P.cur = s;
    let inner;
    if (!lay) inner = `<div class="pf-scroll"><p style="padding:24px">Missing layout: ${esc(s.layout)}</p></div>`;
    else inner = lay(s, fmt, ctx);
    if (s.ov && P.overlays[s.ov.kind]) {
      const octx = { b, hot: s.hot || '', fmt };
      inner += P.overlays[s.ov.kind](s, fmt, octx, s.ov.p || {});
    }
    return flatten(`<div class="pf pf--${fmt}" style="--brand:${b.color}" data-layout="${esc(s.layout)}">${inner}</div>`);
  };
})(typeof self !== 'undefined' ? self : this);
