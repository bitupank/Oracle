/* PropertyGuru Oracle: prototype screens, supply side. AgentNet (agents), developer workspace, owner tools. Sample data only. */
(function (root) {
  'use strict';
  const P = root.PGProto;
  const { esc, cx, ic, btn, iconBtn, pill, tabs, seg, field, toggle, badge, avatar, stars, callout, kv, hot, isHot, photo, price, num, logo, split, spark, mark, stepper, checklist, timeline, table } = P;
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const NAV = {
    agent: [['dashboard', 'Dashboard', 'home'], ['listings', 'Listings', 'list'], ['leads', 'Leads', 'mail'], ['featured', 'Featured Agent', 'crown'], ['insights', 'Market Insights', 'chart'], ['reviews', 'Ratings & Reviews', 'star'], ['rewards', 'Rewards', 'gift'], ['developer', 'Developer Options', 'building']],
    dev: [['dashboard', 'Campaign overview', 'home'], ['project', 'Project page', 'building'], ['leads', 'Leads', 'mail'], ['agents', 'Agent network', 'users'], ['media', 'Media and brochures', 'camera'], ['reports', 'Reports', 'chart']],
  };
  P.supplyFrame = function (s, fmt, ctx, body, o) {
    o = o || {};
    const b = ctx.b, role = o.role || 'agent', user = o.user || (role === 'dev' ? 'Sample Developer' : 'Alicia Tan');
    const items = NAV[role];
    if (fmt === 'web') {
      const nav = items.map((n) => `<a href="#" class="pf-an__i${n[0] === o.nav ? ' is-on' : ''}"${o.nav === n[0] && !isHot(ctx, 'nav-' + n[0]) ? ' aria-current="page"' : ''}${hot(ctx, 'nav-' + n[0])}>${ic(n[2], 20)}<span>${esc(n[1])}</span></a>`).join('');
      return `<div class="pf-an"><aside class="pf-an__side">${logo(b, { size: 30 })}<span class="pf-an__tag">${role === 'dev' ? 'Developer workspace' : 'AgentNet'}</span><nav aria-label="${role === 'dev' ? 'Developer workspace' : 'Agent portal'}">${nav}</nav><div class="pf-an__foot">${ic('help', 18)}<span>Help centre</span></div></aside><div class="pf-an__main"><header class="pf-an__top"><h1 class="pf-h3">${esc(o.title || '')}</h1><span class="pf-grow"></span>${role === 'agent' ? `<span class="pf-rpill">${ic('star', 14)} 3.7</span>` : ''}${iconBtn('bell', 'Notifications', { kind: 'ghost', hot: isHot(ctx, 'bell'), dot: !!o.dot })}${avatar(user, { size: 36 })}</header><div class="pf-scroll">${body}</div></div></div>${o.overlayHost || ''}`;
    }
    if (fmt === 'mweb') {
      return `<header class="pf-mh">${logo(b, { size: 30 })}<span class="pf-grow"></span>${iconBtn('bell', 'Notifications', { kind: 'ghost', dot: !!o.dot })}<button type="button" class="pf-mh__burger" aria-label="Open menu"${hot(ctx, 'menu')}>${ic('menu', 26)}</button></header><div class="pf-scroll"><h1 class="pf-h3 pf-anm__t">${esc(o.title || '')}</h1>${body}</div>`;
    }
    const bar = `<header class="pf-appbar pf-appbar--left">${mark(30, b.color)}<b class="pf-appbar__t">${esc(o.title || 'AgentNet')}</b><span class="pf-grow"></span>${role === 'agent' ? `<span class="pf-rpill">${ic('star', 14)} 3.7</span>` : ''}${avatar(user, { size: 34 })}</header>`;
    const idx = o.tab == null ? 0 : o.tab;
    const tbar = `<nav class="pf-tabbar" aria-label="Primary">${b.tabs.map((t, i) => `<a href="#" class="${i === idx ? 'is-on' : ''}"${i === idx ? ' aria-current="page"' : ''}${hot(ctx, 'tab-' + slug(t[0]))}>${ic(t[1], 24)}<span>${esc(t[0])}</span></a>`).join('')}</nav>`;
    return `${o.appbar !== undefined ? o.appbar : bar}<div class="pf-scroll">${body}</div>${o.stick || ''}${tbar}`;
  };
  const sup = (s, fmt, ctx, body, o) => P.supplyFrame(s, fmt, ctx, body, o);
  const roleOf = (b) => (b.role === 'dev' ? 'dev' : 'agent');
  const SAMPLE = 'Sample data';

  // ---------- generic dashboard ----------
  const kpi = (k) => `<div class="pf-kpi${k.tone ? ' pf-kpi--' + k.tone : ''}"${k.hot ? ' data-hot="1"' : ''}><span class="pf-cap">${esc(k.l)}</span><b>${esc(k.v)}</b>${k.d ? `<small>${esc(k.d)}</small>` : ''}</div>`;
  P.layouts.dash = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, role = p.role || 'agent';
    const kpis = (p.kpis || []).map((k, i) => kpi(Object.assign({}, k, { hot: isHot(ctx, 'kpi-' + i) }))).join('');
    const secs = (p.sections || []).map((x, si) => {
      let inner = '';
      if (x.type === 'tasks') inner = `<ul class="pf-rows">${x.rows.map((r, i) => `<li class="pf-row-i"${isHot(ctx, `task-${si}-${i}`) ? ' data-hot="1"' : ''}><i class="pf-row-i__ic">${ic(r[2] || 'bell', 20)}</i><div class="pf-grow"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>${r[3] ? badge(r[3], r[4] || 'grey') : ic('chevron-right', 18)}</li>`).join('')}</ul>`;
      else if (x.type === 'bars') inner = `<div class="pf-bars">${x.rows.map((r) => `<div class="pf-bars__r"><span>${esc(r[0])}</span><div><i style="width:${r[1]}%"></i></div><b>${esc(r[2])}</b></div>`).join('')}</div>`;
      else if (x.type === 'table') inner = table(x.cols, x.rows);
      else if (x.type === 'cards') inner = `<div class="pf-grid3">${x.rows.map((r, i) => `<div class="pf-card"${isHot(ctx, `card-${si}-${i}`) ? ' data-hot="1"' : ''}><b>${esc(r[0])}</b><p class="pf-cap">${esc(r[1])}</p>${r[2] ? `<p class="pf-card__v">${esc(r[2])}</p>` : ''}</div>`).join('')}</div>`;
      else if (x.type === 'text') inner = `<p class="pf-desc">${esc(x.text)}</p>${x.callout ? callout(esc(x.callout), x.tone || 'blue', 'info') : ''}`;
      else if (x.type === 'chart') inner = `<div class="pf-chart">${spark(x.data, { w: fmt === 'web' ? 520 : 300, h: 120, label: x.label || 'Trend' })}<p class="pf-cap">${esc(x.note || '')}</p></div>`;
      return `<section class="pf-sec pf-dsec"><h2 class="pf-h4">${esc(x.title)}</h2>${inner}</section>`;
    }).join('');
    const top = p.sub ? `<div class="pf-subcard">${p.sub.map((x) => `<div><span class="pf-cap">${esc(x.l)}</span><b>${esc(x.v)}</b>${x.link ? `<a href="#" class="pf-link"${isHot(ctx, 'credits') ? ' data-hot="1"' : ''}>${esc(x.link)}</a>` : ''}</div>`).join('')}</div>` : '';
    const body = `<main class="pf-dash">${top}${kpis ? `<div class="pf-kpis">${kpis}</div>` : ''}${p.callout ? callout(esc(p.callout), p.tone || 'blue', 'info') : ''}${secs}${p.cta ? `<button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'cta')}>${esc(p.cta)}</button>` : ''}<p class="pf-cap pf-dash__s">${SAMPLE}</p></main>`;
    return sup(s, fmt, ctx, body, { role, nav: p.nav || 'dashboard', title: p.title || 'Dashboard', tab: p.tab, dot: p.dot });
  };

  // ---------- listings manager ----------
  P.layouts.manager = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), role = p.role || 'agent';
    const rows = (p.rows || D.sale.slice(0, 4).map((it, i) => [it.title, `${it.beds} bed · ${it.baths} bath · ${P.sizeLabel(b, it)}`, P.price(it.price, b), i === 1 ? '1 listing issue to fix' : '', i === 0 ? 'Reposted 2 days ago' : 'Listing expires on 12 Jan'])).map((r, i) => `<li class="pf-mrow"${isHot(ctx, 'row-' + i) ? ' data-hot="1"' : ''}>${photo(['tower', 'hdb', 'tower', 'landed'][i % 4], r[0], { cls: 'pf-mrow__ph' })}<div class="pf-grow"><b class="pf-ell">${esc(r[0])}</b><span class="pf-cap pf-ell">${esc(r[1])}</span><b class="pf-mrow__p">${esc(r[2])}</b>${r[3] ? `<span class="pf-mrow__issue">${ic('info', 14)}${esc(r[3])}</span>` : ''}<span class="pf-cap">${esc(r[4] || '')}</span></div>${fmt === 'web' ? spark([3, 4, 4, 6, 5, 8, 9], { w: 90, h: 30, label: 'Views, last 7 days' }) : ''}${iconBtn('more', 'More actions', { kind: 'ghost', hot: isHot(ctx, 'more-' + i) })}</li>`).join('');
    const tool = `<div class="pf-mtool"><div class="pf-input pf-grow">${ic('search', 18)}<input value="" placeholder="Search listings" aria-label="Search listings" readonly></div>${pill('Filter', { icon: 'filter' })}${pill('Sort', { icon: 'sort' })}${pill('Active Listings', { on: true })}</div>`;
    const head = `<div class="pf-mhead"><span><b>${esc(p.count || '52 Listings')}</b> | <a href="#" class="pf-link">Select Listings</a></span><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'create')}>${ic('plus', 18)}<span>${esc(p.create || 'Create New Listing')}</span></button></div>`;
    const credits = `<div class="pf-credits"><span>${ic('coin', 16)} ${esc(p.credits || '981,599 ad credits')}</span><span>${ic('layers', 16)} Ultimate Account</span></div>`;
    const body = `<main class="pf-dash">${credits}${tool}${head}<ul class="pf-mlist">${rows}</ul></main>`;
    return sup(s, fmt, ctx, body, { role, nav: p.nav || 'listings', title: p.title || 'Listings', tab: p.tab == null ? 1 : p.tab });
  };

  // ---------- leads inbox ----------
  const LEADS = [['Jason Koh', 'Hot', 'Interested in Harbourview Residences. Can view this weekend.', 'WhatsApp', '2h'], ['Mei Ling', '', 'Is the 3-bedroom still available?', 'Enquiry form', '5h'], ['Arun K', 'Seller', 'Asks for a valuation of his own unit.', 'Phone call', 'Yesterday'], ['Sarah Lim', '', 'Please share the floor plan.', 'Email', 'Yesterday'], ['Wong family', 'Hot', 'Loan pre-approved, ready to make an offer.', 'WhatsApp', '2 days ago']];
  P.layouts.leads = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, role = p.role || 'agent';
    const rows = (p.rows || LEADS).map((r, i) => `<li class="pf-leadrow"${isHot(ctx, 'lead-' + i) ? ' data-hot="1"' : ''}>${avatar(r[0], { size: 44 })}<div class="pf-grow"><b>${esc(r[0])} ${r[1] === 'Hot' ? badge('Hot', 'orange', 'flame') : r[1] ? badge(r[1], 'blue') : ''}</b><span class="pf-cap pf-ell">${esc(r[2])}</span><span class="pf-cap">${esc(r[3])} · ${esc(r[4])}</span></div><div class="pf-leadrow__act">${iconBtn('whatsapp', 'WhatsApp', { kind: 'ghost', hot: isHot(ctx, 'wa-' + i) })}${iconBtn('phone', 'Call', { kind: 'ghost' })}</div></li>`).join('');
    const body = `<main class="pf-dash"><div class="pf-darkcard"><div><b>What is a Lead?</b><p>A lead is a buyer or tenant who contacted you about a listing, by form, WhatsApp, email or phone.</p></div><button type="button" class="pf-btn pf-btn--white pf-btn--sm">Learn more</button></div><div class="pf-mtool"><div class="pf-input pf-grow">${ic('search', 18)}<input placeholder="Search for leads" aria-label="Search for leads" readonly></div></div><div class="pf-chips">${['Filter', 'Seller', 'Hot', 'Unread'].map((c, i) => pill(c, { icon: i === 0 ? 'filter' : null, on: i === 2 && p.hotOn, hot: isHot(ctx, 'chip-' + i) })).join('')}</div><h2 class="pf-h4 pf-leadrow__g">Yesterday</h2><ul class="pf-leads">${rows}</ul><p class="pf-cap pf-dash__s">${SAMPLE}</p></main>`;
    return sup(s, fmt, ctx, body, { role, nav: 'leads', title: 'Leads', tab: 2, dot: true });
  };
  P.layouts.lead = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, role = p.role || 'agent', r = (p.lead || LEADS[0]);
    const body = `<main class="pf-dash"><div class="pf-prof__top">${avatar(r[0], { size: 64 })}<div class="pf-grow"><h2 class="pf-h3">${esc(r[0])} ${badge(r[1] || 'New', r[1] === 'Hot' ? 'orange' : 'blue')}</h2><p class="pf-cap">${esc(r[3])} · ${esc(r[4])}</p></div></div><div class="pf-prof__cta"><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'whatsapp')}>${ic('whatsapp', 18)}<span>Reply on WhatsApp</span></button><button type="button" class="pf-btn pf-btn--outline"${hot(ctx, 'call')}>${ic('phone', 18)}<span>Call</span></button></div><section class="pf-sec"><h2 class="pf-h4">Message</h2><p class="pf-desc">${esc(r[2])}</p></section><section class="pf-sec"><h2 class="pf-h4">About the enquiry</h2>${kv([['Listing', P.demoFor(b.id).sale[0].title], ['Budget stated', 'Not provided'], ['Wants to view', 'This weekend'], ['Consent', 'Agreed to be contacted']])}</section><section class="pf-sec"><h2 class="pf-h4">Progress</h2>${timeline([{ t: 'Enquiry received', d: r[3] + ' · ' + r[4], state: 'done' }, { t: 'You replied', d: 'Reply within the hour improves conversion', state: 'now' }, { t: 'Viewing booked', d: 'Add to calendar' }, { t: 'Offer or close' }])}</section></main>`;
    return sup(s, fmt, ctx, body, { role, nav: 'leads', title: 'Lead', tab: 2 });
  };

  // ---------- plans / featured agent ----------
  P.layouts.plans = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, role = p.role || 'agent';
    const cards = (p.cards || [['Harbourview Residences', '7 Slots Available', '420 credits / month', '12 agents · 48 listings'], ['The Marlow at Newton', '3 Slots Available', '510 credits / month', '9 agents · 31 listings'], ['Parkline Suites', '7 Slots Available', '300 credits / month', '15 agents · 70 listings']]).map((c, i) => `<div class="pf-card pf-plan"><b>${esc(c[0])}</b><div>${badge(c[1], 'green')}</div><p class="pf-card__v">${esc(c[2])}</p><p class="pf-cap">${esc(c[3])}</p><button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'book-' + i)}>${esc(p.cta || 'Book Now')}</button></div>`).join('');
    const body = `<main class="pf-dash">${tabs(p.tabs || ['Active', 'Condo', 'MRT'], p.tab || 1, { label: 'Featured agent types' })}<h2 class="pf-h3 pf-plan__h">${esc(p.heading || 'Condo Featured Agent')}</h2><p class="pf-cap">${esc(p.note || 'Limited to 7 slots for each project.')}</p><div class="pf-grid3">${cards}</div><p class="pf-cap pf-dash__s">${SAMPLE}</p></main>`;
    return sup(s, fmt, ctx, body, { role, nav: p.nav || 'featured', title: p.title || 'Featured Agent', tab: 3 });
  };

  // ---------- stats presets ----------
  const AN_KPIS = [{ l: 'Active listings', v: '52', d: '3 need attention' }, { l: 'Leads this week', v: '18', d: '+4 vs last week', tone: 'green' }, { l: 'Listing views', v: '3,240', d: 'Last 7 days' }, { l: 'Ad credits', v: '981,599', d: 'View credit details' }];
  P.layouts['an-dash'] = function (s, fmt, ctx) {
    const p = Object.assign({}, s.p || {});
    p.sub = [{ l: 'Credits', v: '981,599 Ad Credits', link: 'View Credit Details' }, { l: 'Package', v: 'Ultimate Account', link: '' }, { l: 'Valid until', v: '31 Dec' }];
    p.kpis = p.kpis || AN_KPIS;
    p.sections = p.sections || [{ title: 'Today', type: 'tasks', rows: [['3 new leads', 'Reply within an hour to keep them warm', 'mail', 'New', 'green'], ['1 listing issue to fix', 'Photo count is below the portal minimum', 'info', 'Fix', 'orange'], ['Renew expiring listings', '4 listings expire in 7 days', 'refresh']] }, { title: 'Market insights', type: 'chart', data: [3, 4, 4, 5, 6, 6, 8, 9], label: 'Views trend', note: 'Views on your listings, last 8 weeks' }];
    p.title = p.title || 'Dashboard';
    return P.layouts.dash(Object.assign({}, s, { p }), fmt, ctx);
  };
  P.layouts['dev-dash'] = function (s, fmt, ctx) {
    const p = Object.assign({ role: 'dev', nav: 'dashboard', title: 'Campaign overview' }, s.p || {});
    p.kpis = p.kpis || [{ l: 'Project page views', v: '48,300', d: 'Since launch' }, { l: 'Leads', v: '1,260', d: '+18% this week', tone: 'green' }, { l: 'WhatsApp enquiries', v: '540', d: 'From project page' }, { l: 'Cost per lead', v: b$(ctx, 38), d: 'Sample' }];
    p.sections = p.sections || [{ title: 'Where leads come from', type: 'bars', rows: [['Project page', 46, '580'], ['Agent network', 31, '390'], ['Search ads', 15, '190'], ['Social', 8, '100']] }, { title: 'Next steps', type: 'tasks', rows: [['Brief agents on the launch price list', 'Send the e-brochure to 120 agents', 'users'], ['Review leads waiting for a call', '86 leads not yet contacted', 'mail', '86', 'orange']] }];
    return P.layouts.dash(Object.assign({}, s, { p }), fmt, ctx);
  };
  const b$ = (ctx, n) => (ctx.b.cur === '₫' ? `${num(n * 25000 / 1000)}K ₫` : `${ctx.b.cur} ${n}`);
})(typeof self !== 'undefined' ? self : this);
