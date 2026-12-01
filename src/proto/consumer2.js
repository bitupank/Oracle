/* PropertyGuru Oracle: prototype screens, consumer part 2. Tools, profile, lists, content, external sites, chat, menu, account, forms. */
(function (root) {
  'use strict';
  const P = root.PGProto;
  const { esc, cx, ic, btn, iconBtn, pill, tabs, seg, field, toggle, badge, avatar, stars, callout, kv, hot, isHot, photo, price, num, logo, crumbs, split, spark, mark, stepper, checklist, timeline, table } = P;
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // generic layouts share the spec that P.render is rendering right now
  const page = (fmt, ctx, inner, o) => P.frame(P.cur || {}, fmt, ctx, inner, o);

  // ---------- calculators ----------
  const RULES = {
    SG: 'In Singapore, the Total Debt Servicing Ratio (TDSR) caps all monthly debt repayments at 55% of gross monthly income, and HDB flats and ECs also face a 30% Mortgage Servicing Ratio.',
    MY: 'In Malaysia each bank sets a debt service ratio. Banks look at your income, your other loans and your credit record (CCRIS).',
    TH: 'In Thailand banks look at your income, your debts and your credit record, and apply a debt-to-income limit of their own.',
    VN: 'In Vietnam banks look at your income proof, existing debts and the property, and set the amount and rate under their own policy.',
    ID: 'In Indonesia banks check your income, existing instalments and BI Checking (SLIK) record before they approve a loan.',
  };
  P.RULES = RULES;
  P.layouts.calc = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id);
    const it = D.sale[p.i || 0], afford = p.mode === 'afford';
    const income = p.income || (b.cur === '₫' ? 45000000 : b.cur === 'Rp' ? 22000000 : b.cur === '฿' ? 85000 : b.cur === 'RM' ? 9500 : 9000);
    const debts = p.debts || Math.round(income * 0.08);
    const cap = income * (b.country === 'SG' ? 0.55 : 0.5) - debts;
    const yrs = p.years || 25, rate = p.rate || 3.2;
    const loan = cap * ((1 - Math.pow(1 + rate / 1200, -yrs * 12)) / (rate / 1200));
    const maxPrice = loan / 0.75;
    const tabsEl = tabs(['Mortgage', 'Affordability', 'Refinance'], afford ? 1 : 0, { label: 'Calculators', hot: ctx.hot === 'tab-afford' ? 1 : undefined });
    const sgFields = `${field('Year of birth', '1994')}${field('Monthly income', num(income), { suffix: b.cur })}${field('Monthly expenses', num(debts), { suffix: b.cur })}${field('Cash', num(60000), { suffix: b.cur })}${field('CPF', num(80000), { suffix: b.cur })}${field('Loan tenure', String(yrs), { suffix: 'years' })}`;
    const left = afford
      ? `<div class="pf-grid2">${b.id === 'pg-sg' ? sgFields : `${field('Monthly income', num(income), { suffix: b.cur })}${field('Monthly debts', num(debts), { suffix: b.cur })}${field('Loan tenure', String(yrs), { suffix: 'years' })}${field('Interest rate (stress test)', rate.toFixed(2), { suffix: '% p.a.' })}`}</div>${callout(esc(RULES[b.country] || RULES.SG), 'blue', 'info')}`
      : P.calcBlock(b, ctx, it, { cta: false });
    const right = afford
      ? `<div class="pf-calcbox__out"><p class="pf-cap">You may be able to borrow up to</p><p class="pf-calcbox__m"><b>${esc(price(Math.round(loan / 1000) * 1000, b))}</b></p><p class="pf-cap">Estimated maximum property price: <b>${esc(price(Math.round(maxPrice / 10000) * 10000, b))}</b> at 75% loan-to-value</p>${split([{ l: 'Loan you can service', v: loan, t: price(Math.round(loan / 1000) * 1000, b) }, { l: 'Cash and savings needed', v: loan / 3, t: price(Math.round(loan / 3 / 1000) * 1000, b) }])}<button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'cta')}>See properties in your budget</button><p class="pf-cap">Illustrative only. A bank decides the amount it will lend.</p></div>`
      : `<div class="pf-calcbox__out"><p class="pf-h4">Next step</p><p>Compare home loan packages and speak to a mortgage specialist.</p><button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'cta')}>${esc(p.cta || 'Check affordability')}</button><button type="button" class="pf-btn pf-btn--outline pf-btn--block">Compare home loans</button></div>`;
    const body = `<main class="pf-tool-page"><div class="pf-tool-page__in">${fmt === 'app' ? '' : crumbs(['Home', 'Tools', afford ? 'Affordability calculator' : 'Mortgage calculator'])}<h1 class="pf-h1">${afford ? 'Affordability calculator' : 'Mortgage calculator'}</h1><p class="pf-lead">${afford ? 'See how much you could borrow and the property price that fits.' : 'Estimate your monthly repayment before you talk to a bank.'}</p>${tabsEl}<div class="pf-tool-page__grid"><div>${left}</div><div>${right}</div></div></div></main>`;
    return page(fmt, ctx, body, { footer: true, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: afford ? 'Affordability' : 'Mortgage calculator' }) : undefined, tab: fmt === 'app' ? 2 : null, user: p.user });
  };

  // ---------- agent directory (Find Agent) ----------
  P.layouts.agentdir = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id);
    const cards = D.agents.slice(0, p.n || 3).map((ag, i) => P.agentCard(b, D, ag, i, ctx)).join('');
    const stories = `<div class="pf-stories" aria-label="Agent stories">${D.agents.map((a) => `<span class="pf-story">${avatar(a.name, { size: 60 })}<small>${esc(a.name.split(' ')[0])}</small></span>`).join('')}</div>`;
    const inputs = `<div class="pf-agentsearch">${field('Location', p.loc || '', { icon: 'pin', ph: 'Location', hot: isHot(ctx, 'location') })}${field('Agent Name', '', { icon: 'search', ph: 'Agent Name', hot: isHot(ctx, 'agent-name') })}</div>`;
    const body = `<main class="pf-wrap pf-agentdir">${fmt === 'web' ? crumbs(['Home', 'Agent Directory']) : ''}<h1 class="pf-h2">Find an agent</h1>${inputs}${stories}<h2 class="pf-h4">Showing 10,704 Agents in ${esc(b.country === 'SG' ? 'Singapore' : b.country)}</h2><p class="pf-cap" style="margin-bottom:16px">Best agents who make selling simple.</p>${cards}</main>`;
    return P.frame(s, fmt, ctx, body, { appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Find an agent' }) : undefined, tab: fmt === 'app' ? 0 : null, active: 'Find Agent', user: p.user });
  };
  // ---------- agent profile ----------
  P.layouts.agentprofile = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), ag = D.agents[p.i || 0];
    const head = `<div class="pf-prof"><div class="pf-prof__top">${avatar(ag.name, { size: fmt === 'web' ? 112 : 80 })}<div class="pf-grow"><h1 class="pf-h2">${esc(ag.name)} ${ic('verified', 22, 'pf-ver')}</h1><p>${esc(ag.agency)}</p><p class="pf-cap">${esc(ag.reg)} · Registration checked ${ic('check', 12)}</p><p class="pf-row">${stars(ag.rate, ag.rev)}</p></div></div><div class="pf-prof__stats"><div><b>${ag.deals}</b><span>Deals in 24 months</span></div><div><b>${(ag.rate * 20).toFixed(0)}%</b><span>Recommend</span></div><div><b>${Math.round(ag.deals / 3)}</b><span>Active listings</span></div></div><div class="pf-prof__cta"><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'whatsapp')}>${ic('whatsapp', 18)}<span>WhatsApp</span></button><button type="button" class="pf-btn pf-btn--outline"${hot(ctx, 'contact')}>Send enquiry</button></div></div>`;
    const about = `<section class="pf-sec"><h2 class="pf-h3">About</h2><p class="pf-desc">Sample profile written for the prototype. Specialises in ${esc(D.areas[0])} and ${esc(D.areas[1])}. Speaks English and a local language. Helps first-time buyers, upgraders and investors.</p></section>`;
    const reviews = `<section class="pf-sec"><h2 class="pf-h3">Reviews (${ag.rev})</h2>${['Clear and patient, explained every step.', 'Replied within minutes and arranged the viewing in one day.'].map((t, i) => `<div class="pf-review"><div class="pf-row">${avatar(['Mei Ling', 'Arun K'][i], { size: 32 })}<b>${['Mei Ling', 'Arun K'][i]}</b>${stars('5.0')}</div><p>${esc(t)}</p></div>`).join('')}</section>`;
    const listings = `<section class="pf-sec"><h2 class="pf-h3">Active listings</h2><div class="pf-grid3">${D.sale.slice(0, 2).map((it, i) => P.listingCard(b, D, it, i, {}, { mode: 'sale' })).join('')}</div></section>`;
    const body = `<main class="pf-wrap pf-agentpage">${fmt === 'web' ? crumbs(['Home', 'Find Agent', ag.name]) : ''}${head}${about}${reviews}${listings}</main>`;
    return page(fmt, ctx, body, { appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Agent profile' }) : undefined, tab: null, user: p.user, active: 'Find Agent' });
  };

  // ---------- lists: saved, activity, notifications, alerts ----------
  P.layouts.list = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), kind = p.kind || 'activity';
    let inner = '', title = 'My Activities';
    if (kind === 'saved') {
      title = 'Saved';
      inner = `<div class="pf-grid3">${D.sale.slice(0, 3).map((it, i) => P.listingCard(b, D, it, i, ctx, { mode: 'sale', saved: [0, 1, 2] })).join('')}</div>`;
    } else if (kind === 'notifications') {
      title = 'Notifications';
      inner = `<ul class="pf-rows">${(p.rows || [['New listing in ' + D.areas[0], 'A new 3-room match was posted 10 minutes ago', '10m'], ['Price drop', D.sale[1].title + ' is now ' + price(D.sale[1].price - 20000, b), '3h'], ['Agent replied', D.agents[0].name + ' sent you a message', '1d']]).map((r, i) => `<li class="pf-row-i"${isHot(ctx, 'row-' + i) ? ' data-hot="1"' : ''}><i class="pf-row-i__ic">${ic(i === 2 ? 'chat' : i === 1 ? 'tag' : 'bell', 20)}</i><div class="pf-grow"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div><small>${esc(r[2])}</small></li>`).join('')}</ul>`;
    } else if (kind === 'alerts') {
      title = 'Saved searches';
      inner = `<ul class="pf-rows">${[[D.areas[0] + ', 3 bedrooms', 'Daily email and push'], [D.areas[1] + ', under ' + price(D.sale[D.sale.length - 1].price, b), 'Instant push']].map((r, i) => `<li class="pf-row-i"><i class="pf-row-i__ic">${ic('search', 20)}</i><div class="pf-grow"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>${toggle('Alert', i === 0, { hot: isHot(ctx, 'alert-' + i) }).replace('pf-toggle', 'pf-toggle pf-toggle--mini')}</li>`).join('')}</ul>`;
    } else {
      const rows = p.rows || [[D.sale[0].title, D.agents[0].name + ' replied: "Viewing is possible on Saturday"', 'Agent replied', 'green'], [D.sale[1].title, 'Enquiry sent', 'Waiting', 'grey'], [D.sale[2].title, 'Viewing booked for Sunday 11:00', 'Viewing', 'blue']];
      inner = `${tabs(['Enquiries', 'Viewings', 'Saved', 'Searches'], p.tab || 0, { label: 'Activity' })}<ul class="pf-rows">${rows.map((r, i) => `<li class="pf-row-i"${isHot(ctx, 'row-' + i) ? ' data-hot="1"' : ''}>${photo('tower', r[0], { cls: 'pf-row-i__ph' })}<div class="pf-grow"><b class="pf-ell">${esc(r[0])}</b><span>${esc(r[1])}</span></div>${badge(r[2], r[3] || 'grey')}</li>`).join('')}</ul>`;
    }
    const body = `<main class="pf-wrap pf-listpage"><h1 class="pf-h2">${esc(title)}</h1>${inner}</main>`;
    return page(fmt, ctx, body, { appbar: fmt === 'app' ? P.appBar(b, ctx, { title, home: false }) : undefined, tab: fmt === 'app' ? (kind === 'saved' || kind === 'activity' ? 1 : 2) : null, user: p.user !== false ? 'Sample Buyer' : undefined, dot: kind === 'notifications' });
  };

  // ---------- content: guides and articles ----------
  P.layouts.content = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {};
    const secs = (p.sections || [{ h: 'What to know first', t: 'A short, plain explanation of the rule or step.', list: ['Check your eligibility', 'Work out your budget', 'Keep your documents ready'] }]).map((x) => `<section class="pf-sec"><h2 class="pf-h3">${esc(x.h)}</h2>${x.t ? `<p class="pf-desc">${esc(x.t)}</p>` : ''}${x.list ? checklist(x.list) : ''}${x.callout ? callout(esc(x.callout), x.tone || 'blue', 'info') : ''}</section>`).join('');
    const cta = p.cta ? `<div class="pf-ctacard"><div><h3 class="pf-h4">${esc(p.cta.title)}</h3><p class="pf-cap">${esc(p.cta.text || '')}</p></div><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'cta')}>${esc(p.cta.label)}</button></div>` : '';
    const toc = fmt === 'web' ? `<aside class="pf-toc"><h3 class="pf-h4">In this guide</h3>${(p.sections || []).map((x) => `<a href="#">${esc(x.h)}</a>`).join('')}</aside>` : '';
    const body = `<main class="pf-wrap pf-article">${fmt === 'web' ? crumbs(['Home', p.section || 'Guides', p.title || 'Guide']) : ''}<div class="pf-article__hero">${photo(p.art || 'interior', p.title || 'guide', { cls: 'pf-article__img' })}</div><div class="pf-article__grid"><article><p class="pf-cap">${esc(p.tag || 'Guide')} · ${esc(p.read || '6 min read')}</p><h1 class="pf-h1">${esc(p.title || 'Guide')}</h1><p class="pf-lead">${esc(p.lead || '')}</p>${secs}${cta}</article>${toc}</div></main>`;
    return page(fmt, ctx, body, { footer: true, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: p.section || 'Guides' }) : undefined, tab: fmt === 'app' ? 0 : null, active: 'Guides', user: p.user });
  };

  // ---------- off-platform site (neutral wireframe, never PropertyGuru) ----------
  P.layouts.offsite = function (s, fmt, ctx) {
    const p = s.p || {};
    const fields = (p.fields || []).map((f) => field(f[0], f[1], { state: f[2] || '', help: f[3] || '', suffix: f[4] || '' })).join('');
    const rows = p.rows ? table(p.rows[0], p.rows.slice(1)) : '';
    const body = `<div class="pf-ext"><div class="pf-extframe">${ic('external', 14)}<span>Illustration of an external site (${esc(p.site || 'External site')}). Not a PropertyGuru screen.</span></div><header class="pf-ext__h"><b>${esc(p.site || 'External site')}</b>${fmt === 'web' ? '<nav aria-label="External site"><a href="#">Home</a><a href="#">Services</a><a href="#">Help</a></nav>' : ''}<span class="pf-grow"></span>${p.user ? `<span class="pf-cap">${esc(p.user)}</span>` : ''}</header><main class="pf-ext__m">${p.steps ? stepper(p.steps, p.active || 0) : ''}<h1 class="pf-h3">${esc(p.title || '')}</h1>${p.text ? `<p class="pf-desc">${esc(p.text)}</p>` : ''}${p.callout ? callout(esc(p.callout), p.tone || 'blue', 'info') : ''}${fields ? `<div class="pf-grid2">${fields}</div>` : ''}${rows}${p.list ? checklist(p.list) : ''}${p.cta ? `<button type="button" class="pf-btn pf-btn--dark"${hot(ctx, 'cta')}>${esc(p.cta)}</button>` : ''}</main></div>`;
    return `<div class="pf-scroll">${body}</div>`;
  };

  // ---------- chat thread (WhatsApp-style, off-platform) ----------
  P.layouts.thread = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), ag = D.agents[p.i || 0];
    const msgs = (p.msgs || [['me', 'Hi, I saw your listing on PropertyGuru. Is it still available?', '10:02'], ['them', 'Hi! Yes, it is. Would you like to view this Saturday?', '10:04']]).map((m, i) => `<div class="pf-msg pf-msg--${m[0]}"><p>${esc(m[1])}</p><small>${esc(m[2])}${m[0] === 'me' ? ' ✓✓' : ''}</small></div>`).join('');
    const body = `<div class="pf-chat"><header class="pf-chat__h">${fmt === 'web' ? '' : iconBtn('back', 'Back', { kind: 'ghost' })}${avatar(ag.name, { size: 40 })}<div class="pf-grow"><b>${esc(ag.name)}</b><small>${esc(p.status || 'online')}</small></div>${iconBtn('phone', 'Call', { kind: 'ghost' })}</header><div class="pf-chat__b">${p.card ? `<div class="pf-msg pf-msg--card">${photo('tower', p.card, { cls: 'pf-msg__ph' })}<b>${esc(p.card)}</b><small>Shared from PropertyGuru</small></div>` : ''}${msgs}</div><div class="pf-chat__f"><div class="pf-input pf-chat__in"${hot(ctx, 'compose')}><span>Type a message</span></div><button type="button" class="pf-ibtn pf-ibtn--red" aria-label="Send"${hot(ctx, 'send')}>${ic('send', 20)}</button></div></div>`;
    return fmt === 'web' ? `<div class="pf-scroll"><div class="pf-extframe">${ic('external', 14)}<span>Illustration of WhatsApp Web. Not a PropertyGuru screen.</span></div><div class="pf-chatweb">${body}</div></div>` : `<div class="pf-extframe">${ic('external', 14)}<span>Illustration of WhatsApp. Not a PropertyGuru screen.</span></div>${body}`;
  };

  // ---------- menu (mobile) ----------
  P.layouts.menu = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {};
    if (fmt === 'web') return P.layouts.home({ p: { mega: p.mega || b.nav[0].l, user: p.user }, hot: ctx.hot }, 'web', Object.assign({}, ctx, { hot: ctx.hot || 'mega-first' }));
    const items = b.nav.map((n) => `<li><a href="#" class="pf-menu__i"${hot(ctx, 'nav-' + slug(n.l))}><span>${esc(n.l)}</span>${n.drop ? ic('chevron-right', 18) : ''}</a></li>`).join('');
    const sg = b.id === 'pg-sg';
    const acct = sg ? `<ul class="pf-menu__sec"><li><a href="#" class="pf-menu__i"${hot(ctx, 'my-activities')}><span>My Activities</span>${ic('chevron-right', 18)}</a></li><li><a href="#" class="pf-menu__i"><span>Watchlists</span>${ic('chevron-right', 18)}</a></li><li><a href="#" class="pf-menu__i"><span>My Account</span>${ic('chevron-down', 18)}</a><p class="pf-cap pf-menu__sub">Profile · Track Home · Change Password · Email Preferences · Enquiry Preferences · AskGuru Asked Questions · Feedback · Log Out</p></li></ul>` : '';
    const forAgents = sg ? `<ul class="pf-menu__sec"><li class="pf-menu__h">For Agents</li><li><a href="#" class="pf-menu__i"><span>Login to AgentNet</span></a></li><li><a href="#" class="pf-menu__i"><span>Agent Offerings</span></a></li></ul>` : '';
    const tail = sg ? '' : `<ul class="pf-menu__sec"><li><a href="#" class="pf-menu__i">${ic('help', 20)}<span>Help centre</span></a></li><li><a href="#" class="pf-menu__i">${ic('globe', 20)}<span>Country and language</span></a></li></ul>`;
    const body = `<main class="pf-menu"><div class="pf-menu__top">${p.user ? `<div class="pf-row">${avatar(p.user, { size: 44 })}<div><b>${esc(p.user)}</b><span class="pf-cap">View profile</span></div></div>` : `<button type="button" class="pf-btn pf-btn--primary pf-btn--block"${hot(ctx, 'login')}>${sg ? 'Login / Create Account' : 'Login or sign up'}</button>`}</div>${p.user ? acct : ''}<ul>${items}</ul>${forAgents}${tail}</main>`;
    if (fmt === 'app') return P.frame(s, fmt, ctx, body, { appbar: P.appBar(b, ctx, { title: 'More' }), tab: b.tabs.length - 1 });
    return `<div class="pf-scroll"><div class="pf-mh">${logo(b, { size: 32 })}<span class="pf-grow"></span>${iconBtn('close', 'Close menu', { kind: 'ghost' })}</div>${body}</div>`;
  };

  // ---------- account ----------
  P.layouts.account = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, name = p.user || 'Sample Buyer';
    const side = ['Profile', 'Saved searches', 'Notifications', 'Linked accounts', 'Privacy'];
    const main = `<div class="pf-acc"><div class="pf-row">${avatar(name, { size: 64 })}<div><h1 class="pf-h3">${esc(name)}</h1><p class="pf-cap">sample.buyer@example.com · +65 9•• 4567 ${ic('check', 12)}</p></div></div><h2 class="pf-h4">Notifications</h2>${toggle('New listing alerts', true, { hot: isHot(ctx, 'alert') })}${toggle('Price drop on saved properties', true)}${toggle('Messages from agents', true)}${toggle('Marketing emails', false)}<h2 class="pf-h4">Privacy</h2><p class="pf-cap">${esc(p.privacy || 'You can ask us to export or delete your data at any time. We share your details only with the agent or developer you contact.')}</p></div>`;
    const body = fmt === 'web' ? `<main class="pf-wrap pf-accpage"><nav class="pf-accnav" aria-label="Account">${side.map((x, i) => `<a href="#" class="${i === 2 ? 'is-on' : ''}">${esc(x)}</a>`).join('')}</nav>${main}</main>` : `<main class="pf-wrap">${main}</main>`;
    return page(fmt, ctx, body, { appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Account' }) : undefined, tab: fmt === 'app' ? b.tabs.length - 1 : null, user: name });
  };

  // ---------- home value / sell ----------
  P.layouts.homevalue = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id), it = D.sale[p.i || 0];
    const est = it.price * 1.02;
    const body = `<main class="pf-wrap pf-hv"><h1 class="pf-h2">Home Value</h1><p class="pf-lead">${esc(p.lead || 'See what a similar home sold for and what yours might be worth.')}</p><div class="pf-hv__addr"><div class="pf-input is-focus"${hot(ctx, 'address')}>${ic('search', 20)}<input value="${esc(p.addr || it.title)}" aria-label="Property address" readonly></div></div><div class="pf-hv__est"><p class="pf-cap">Estimated value</p><p class="pf-calcbox__m"><b>${esc(price(est, b))}</b></p><p class="pf-cap">Range ${esc(price(est * 0.95, b))} to ${esc(price(est * 1.06, b))} · ${esc(P.listUnit(b, { price: est, size: it.size }, 'sale'))}</p><p>${badge('+3.1% in 12 months', 'green', 'trending')}</p></div>${tabs(['Market trends', 'Prepare to sell'], p.tab || 0, { label: 'Home value sections', hot: ctx.hot === 'tab-prep' ? 1 : undefined })}<section class="pf-sec"><h2 class="pf-h4">Units sold nearby</h2>${table(['Unit', 'Size', 'Sold for', 'Date'], [[esc(it.title), P.sizeLabel(b, it), price(it.price * 0.99, b), 'Mar 2026'], [esc(it.title), P.sizeLabel(b, it), price(it.price * 1.03, b), 'Jan 2026'], [esc(D.sale[D.sale.length - 1].title), P.sizeLabel(b, D.sale[D.sale.length - 1]), price(D.sale[D.sale.length - 1].price, b), 'Nov 2025']])}</section>${callout('Selling soon? Talk to an agent who has sold in your building.', 'blue', 'users')}<button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'cta')}>${esc(p.cta || 'Find an agent to sell')}</button></main>`;
    return page(fmt, ctx, body, { footer: true, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Home Value' }) : undefined, tab: fmt === 'app' ? 0 : null, active: 'Sell', user: p.user });
  };

  // ---------- generic multi-step form ----------
  P.layouts.form = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {};
    const fields = (p.fields || []).map((f) => (f[4] === 'select' ? `<div class="pf-field"><span class="pf-label">${esc(f[0])}</span><div class="pf-input">${f[5] ? ic(f[5], 18) : ''}<span class="pf-grow">${esc(f[1])}</span>${ic('chevron-down', 16)}</div></div>` : f[4] === 'upload' ? `<div class="pf-upload"${isHot(ctx, f[6] || 'upload') ? ' data-hot="1"' : ''}>${ic('upload', 24)}<b>${esc(f[0])}</b><span class="pf-cap">${esc(f[1])}</span></div>` : field(f[0], f[1], { state: f[2] || '', help: f[3] || '', suffix: f[5] && f[4] !== 'select' ? f[5] : '' }))).join('');
    const side = p.side ? `<aside class="pf-form__side"><h3 class="pf-h4">${esc(p.side.title)}</h3>${kv(p.side.rows)}${p.side.note ? `<p class="pf-cap">${esc(p.side.note)}</p>` : ''}</aside>` : '';
    const body = `<main class="pf-form-page">${p.steps ? stepper(p.steps, p.active || 0) : ''}<div class="pf-form__grid"><section class="pf-form__main"><h1 class="pf-h3">${esc(p.title || '')}</h1>${p.text ? `<p class="pf-desc">${esc(p.text)}</p>` : ''}${p.callout ? callout(esc(p.callout), p.tone || 'blue', 'info') : ''}<div class="pf-grid2">${fields}</div>${p.list ? checklist(p.list) : ''}<div class="pf-form__acts"><button type="button" class="pf-btn pf-btn--outline">Back</button><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'next')}>${esc(p.cta || 'Continue')}</button></div></section>${side}</div></main>`;
    return page(fmt, ctx, body, { appbar: fmt === 'app' ? P.appBar(b, ctx, { title: p.bar || p.title || 'Form' }) : undefined, tab: null, user: p.user, active: p.active_nav });
  };
})(typeof self !== 'undefined' ? self : this);
