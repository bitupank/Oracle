/* PropertyGuru Oracle: prototype screens, home loan companion (a proposed concept, not a live PropertyGuru product). */
(function (root) {
  'use strict';
  const P = root.PGProto;
  const { esc, ic, badge, callout, checklist, timeline, stepper, tabs, hot, isHot, price, num, field } = P;
  const page = (s, fmt, ctx, inner, o) => P.frame(s, fmt, ctx, inner, o);
  const cut = (t, n) => (String(t || '').length > n ? String(t).slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : String(t || ''));
  const ul = (a) => `<ul class="pf-ulist">${(a || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const concept = badge('Concept: home loan companion', 'purple', 'sparkle');
  const barStick = (ctx, label, key) => ({ m: `<div class="pf-stick"><button type="button" class="pf-btn pf-btn--primary pf-grow pf-btn--lg"${hot(ctx, key)}>${esc(label)}</button></div>` });

  P.layouts['loan-hub'] = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, j = p.j || {}, st = p.stages || [], now = p.now || 0;
    const pct = Math.round((now / Math.max(1, st.length)) * 100);
    const steps = st.map((x, i) => ({ t: x.title, d: x.phase + (x.days ? ' · about ' + x.days + ' days' : ''), state: i < now ? 'done' : i === now ? 'now' : '' }));
    const cur = st[now] || st[0] || {};
    const docs = (cur.documents || []).slice(0, 5).map((t, i) => ({ t, done: i === 0 }));
    const dl = (cur.deadlines || []).slice(0, 3).map((d) => `<li><span>${esc(d.label)}</span>${badge(d.days ? d.days + ' days' : 'Check rule', 'orange')}</li>`).join('');
    const body = `<main class="pf-lh"><div class="pf-lh__top"><div>${concept}<h1 class="pf-h2" style="margin-top:8px">${esc(j.title || 'Your home loan journey')}</h1><p>${esc(cut(j.plain, 230))}</p></div></div><div class="pf-prog"><div class="pf-row"><b>${pct}% of the way</b><span class="pf-grow"></span><span class="pf-cap">${esc(now + 1)} of ${st.length} steps</span></div><div class="pf-prog__bar"><i style="width:${Math.max(4, pct)}%"></i></div>${j.duration ? `<p class="pf-cap">Typical duration: ${esc(cut(j.duration, 150))}</p>` : ''}</div><div class="pf-next"><div><p class="pf-cap">Next step</p><h2 class="pf-h4">${esc(cur.title || '')}</h2><p class="pf-cap">${esc(cut(cur.what, 130))}</p></div><button type="button" class="pf-btn pf-btn--primary"${hot(ctx, 'next')}>${esc(p.cta || 'Open this step')}</button></div><div class="pf-lh__grid"><section class="pf-panel"><h2 class="pf-h4">Your steps</h2>${timeline(steps)}</section><div style="display:grid;gap:16px"><section class="pf-panel"><h2 class="pf-h4">Documents for this step</h2>${checklist(docs)}</section>${dl ? `<section class="pf-panel"><h2 class="pf-h4">Dates to watch</h2><ul class="pf-dl">${dl}</ul></section>` : ''}</div></div></main>`;
    return page(s, fmt, ctx, body, { footer: false, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'My home loan' }) : undefined, tab: fmt === 'app' ? 2 : null, active: 'More', user: 'Sample Buyer' });
  };

  P.layouts['loan-stage'] = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, st = p.stage || {}, phases = p.phases || [];
    const pi = Math.max(0, phases.indexOf(st.phase));
    const docs = (st.documents || []).map((t, i) => ({ t, done: !!p.docsDone && i < p.docsDone, tag: p.docsDone && i < p.docsDone ? 'Uploaded' : '', tone: 'green' }));
    const acts = (st.buyerActions || []).map((t) => ({ t }));
    const dl = (st.deadlines || []).map((d) => `<li><span>${esc(d.label)}<small class="pf-cap" style="display:block">${esc(cut(d.rule, 90))}</small></span>${d.days ? badge(d.days + ' days', 'orange') : badge('Rule-based', 'grey')}</li>`).join('');
    const legal = (st.legal || []).slice(0, 3).map((l) => `<li>${esc(cut(l.point, 220))}<span class="pf-src" style="display:block">Source: ${esc(cut(l.ref, 90))}</span></li>`).join('');
    const track = (st.track || []).map((t) => `<div><b>${esc(t.event)}</b><div class="pf-statuses">${(t.statuses || []).map((x, i) => `<span class="pf-badge pf-badge--${i === 0 ? 'grey' : i === (t.statuses.length - 1) ? 'green' : 'blue'}">${esc(x)}</span>`).join('')}</div>${t.tip ? `<p class="pf-cap" style="margin-top:6px">Tip: ${esc(t.tip)}</p>` : ''}</div>`).join('');
    const panel = (h, inner) => (inner ? `<section class="pf-panel"><h2 class="pf-h4">${esc(h)}</h2>${inner}</section>` : '');
    const body = `<main class="pf-stage">${phases.length ? stepper(phases.slice(0, 6), Math.min(pi, 5)) : ''}<div><p class="pf-cap">Step ${esc((p.i || 0) + 1)} of ${esc(p.n || 1)} · ${esc(st.phase || '')}</p><h1 class="pf-h2" style="margin:6px 0 8px">${esc(st.title || '')}</h1>${concept}</div><div class="pf-plain"><b>In plain words</b>${esc(cut(st.what, 520))}</div><div class="pf-stage__grid">${panel('What you do', checklist(acts))}${panel('Documents', checklist(docs))}${panel('What you get', ul(st.outputs))}${panel('Costs', ul(st.costs))}${panel('Deadlines', dl ? `<ul class="pf-dl">${dl}</ul>` : '')}${panel('Risks to know', (st.risks || []).length ? callout(esc((st.risks || []).slice(0, 3).join(' · ')), 'orange', 'info') : '')}</div>${panel('Your legal protections', legal ? `<ul class="pf-ulist">${legal}</ul>` : '')}${panel('Track this step', track)}${fmt === 'web' ? `<div><button type="button" class="pf-btn pf-btn--primary pf-btn--lg"${hot(ctx, 'done')}>${esc(p.cta || 'Mark step done')}</button></div>` : ''}</main>`;
    return page(s, fmt, ctx, body, { footer: false, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Step ' + ((p.i || 0) + 1) + ' of ' + (p.n || 1) }) : undefined, tab: null, stick: barStick(ctx, p.cta || 'Mark step done', 'done'), active: 'More', user: 'Sample Buyer' });
  };

  P.layouts['loan-lenders'] = function (s, fmt, ctx) {
    const b = ctx.b, p = s.p || {}, D = P.demoFor(b.id);
    const cards = D.lenders.map((l, i) => `<article class="pf-lender"><div><h3>${esc(l.name)}</h3><p class="pf-cap">${esc(l.note)}</p><p class="pf-cap">${esc(l.tenure)} · up to ${esc(l.ltv)}</p></div><div class="pf-lender__rate">${esc(l.rate)}<button type="button" class="pf-btn pf-btn--${i === 0 ? 'primary' : 'outline'} pf-btn--sm" style="display:flex;margin:8px 0 0 auto"${hot(ctx, 'lender-' + i)}>${esc(p.cta || 'Check eligibility')}</button></div></article>`).join('');
    const body = `<main class="pf-lh"><div>${concept}<h1 class="pf-h2" style="margin-top:8px">Compare home loan packages</h1><p class="pf-lead">Rates below are samples written for this prototype, not offers. A lender decides the rate and amount after it checks your income and the property.</p></div>${callout('Pre-qualification here would be a soft check. It would not affect your credit record and it is not a loan approval.', 'blue', 'shield')}<div class="pf-lenders">${cards}</div></main>`;
    return page(s, fmt, ctx, body, { footer: false, appbar: fmt === 'app' ? P.appBar(b, ctx, { title: 'Home loans' }) : undefined, tab: fmt === 'app' ? 2 : null, active: 'More', user: 'Sample Buyer' });
  };
})(typeof self !== 'undefined' ? self : this);
