// Loans & mortgages: hub, calculators, journey explorer, tracker and reference tables built from data/lending-*.json.
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, COUNTRY_NAMES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';
import { PERSONA_GROUP } from './data-pages.mjs';
import { standardLimits } from '../infographics/lending.mjs';

const arr = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);
const str = (v) => (v === null || v === undefined ? '' : String(v));
const n2 = (v) => (Array.isArray(v) ? v.length : 0);
const COUNTRIES = ['SG', 'MY', 'TH', 'VN', 'ID'];
const BASIS = { law: 'Law', 'regulator-rule': 'Regulator rule', 'government-scheme': 'Government scheme', 'bank-practice': 'Bank practice (not law)' };
const SCENARIO = {
  'first-time-buyer': 'First-time buyer', upgrader: 'Upgrader', investor: 'Investor', 'foreign-buyer': 'Foreign buyer', refinance: 'Refinance', 'off-plan': 'Off-plan or new launch',
  'public-housing': 'Public or subsidised housing', 'self-employed': 'Self-employed or irregular income', 'seller-with-loan': 'Selling with a mortgage', 'second-home': 'Second home', other: 'Other',
};
const PHASE = { prepare: 'Prepare', apply: 'Apply', approve: 'Approval', legal: 'Legal', complete: 'Completion', after: 'After completion', refinance: 'Refinance', exit: 'Exit' };

const cleanDate = (d) => str(d).split(/\s*\(/)[0].trim();
function srcLink(s) {
  if (!s || !s.url) return '';
  const label = [s.publisher, s.title].filter(Boolean).join(' — ') || s.url;
  const cd = cleanDate(s.date);
  return `<a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(label)}</a>${cd ? ` <span class="src-meta">(${E(cd)})</span>` : ''}`;
}
const sym = (p) => p.currencySymbol || p.currency || '';
const compact = (n, p) => {
  const big = p.currency === 'VND' || p.currency === 'IDR';
  const a = Math.abs(n);
  if (big && a >= 1e9) return `${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace(/\.?0+$/, '')} billion`;
  if (big && a >= 1e6) return `${(a / 1e6).toFixed(1).replace(/\.0$/, '')} million`;
  return Math.round(a).toLocaleString('en-US');
};
const money = (n, p) => `${n < 0 ? '−' : ''}${sym(p)}${/^[A-Za-z]/.test(sym(p)) ? ' ' : ''}${compact(n, p)}`;
const pct = (v, d = 1) => `${(v * 100).toFixed(d).replace(/\.0+$/, '')}%`;

// Plain-language description of a charge formula.
export function describeCalc(calc, p) {
  if (!calc) return '';
  const extra = [calc.deduct ? `after deducting ${money(calc.deduct, p)}` : '', calc.min ? `at least ${money(calc.min, p)}` : '', calc.cap ? `capped at ${money(calc.cap, p)}` : ''].filter(Boolean).join(', ');
  let t = '';
  if (calc.type === 'flat') t = `${pct(calc.rate, 2)} of the amount`;
  else if (calc.type === 'fixed') t = money(calc.amount, p);
  else if (calc.type === 'range') t = calc.unit === 'rate' ? `${pct(calc.low, 2)} to ${pct(calc.high, 2)} of the amount` : `${money(calc.low, p)} to ${money(calc.high, p)}`;
  else if (calc.type === 'progressive') {
    let prev = 0;
    t = arr(calc.bands)
      .map((b, i) => {
        const part = b.upTo === null || b.upTo === undefined ? `${pct(b.rate, 2)} above ${money(prev, p)}` : i === 0 ? `${pct(b.rate, 2)} on the first ${money(b.upTo, p)}` : `${pct(b.rate, 2)} on the next ${money(b.upTo - prev, p)}`;
        prev = b.upTo || prev;
        return part;
      })
      .join('; ');
  }
  return extra ? `${t} (${extra})` : t;
}
const describeWhen = (w) => {
  if (!w || !Object.keys(w).length) return 'Everyone';
  const bits = [];
  const r = (x) => (x ? `${x.min ?? 0}${x.max === null || x.max === undefined ? '+' : x.max === x.min ? '' : `–${x.max}`}` : '');
  if (w.residency && !w.residency.includes('any')) bits.push(w.residency.join(' or '));
  if (w.propertyTypes && !w.propertyTypes.includes('any')) bits.push(w.propertyTypes.join(' / '));
  if (w.propertiesOwned) bits.push(`already owns ${r(w.propertiesOwned)} home(s)`);
  if (w.loanCount) bits.push(`${r(w.loanCount)} existing housing loan(s)`);
  if (w.firstHome === true) bits.push('first home');
  if (w.purpose && !w.purpose.includes('any')) bits.push(w.purpose.join(' or '));
  if (w.price) bits.push(`price ${w.price.min ? `from ${w.price.min}` : ''}${w.price.max ? ` up to ${w.price.max}` : ''}`.trim());
  if (w.buyerAge) bits.push(`age ${r(w.buyerAge)}`);
  return bits.join(', ') || 'Everyone';
};

export function registerLendingPages(ctx, { head }) {
  const D = ctx.data;
  const params = D.lendingParams || {};
  const journeysBy = D.lendingJourneys || {};
  const pl = D['persona-lending'] && !D['persona-lending'].__invalid ? D['persona-lending'] : null;
  const have = COUNTRIES.filter((c) => params[c]);
  const haveJ = COUNTRIES.filter((c) => journeysBy[c] && arr(journeysBy[c].journeys).length);
  ctx.extraAssets = ctx.extraAssets || {};

  // ---- Persona presets and names for the calculators ----
  const personas = arr(ctx.personas);
  const pById = new Map(personas.map((p) => [p.id, p]));
  const presets = pl
    ? arr(pl.personas)
        .filter((x) => x.calcPreset && x.calcPreset.country && pById.has(x.personaId))
        .map((x) => ({ personaId: x.personaId, name: pById.get(x.personaId).name, archetype: pById.get(x.personaId).archetype, preset: x.calcPreset }))
    : [];
  ctx.extraAssets['assets/js/lending-data.js'] = `window.PG_LENDING=${JSON.stringify({ params, presets })};`;
  const jPayload = {};
  for (const c of haveJ) jPayload[c] = { asOf: journeysBy[c].asOf, journeys: journeysBy[c].journeys };
  ctx.extraAssets['assets/js/lending-journeys.js'] = `window.PG_JOURNEYS=${JSON.stringify({ journeys: jPayload, personas: personas.map((p) => ({ id: p.id, name: p.name, archetype: p.archetype })) })};`;

  const lendArticles = ctx.articles.filter((a) => a.cat === 'lending');
  const bySlug = new Map(lendArticles.map((a) => [a.slug, a]));
  const link = (R, slug, label) => (bySlug.has(slug) ? `<a href="${R}lending/${slug}.html">${E(label || bySlug.get(slug).title)}</a>` : E(label || slug));

  function page(route, title, description, inner, { scripts = '', crumbLabel } = {}) {
    const R = rootPrefix(route);
    const main = `${crumbs(route, [{ label: CATEGORIES.lending.title, href: `${R}lending/index.html` }, { label: crumbLabel || title }])}${inner}`;
    return renderLayout(ctx, { route, title, description, main, currentCat: 'lending', scriptsAfter: scripts });
  }
  const scriptTag = (R, f) => `<script src="${R}assets/js/${f}" defer></script>`;
  const notReady = (what) => `<div class="callout callout--grey"><p><span class="callout__label">Data pending</span> ${E(what)} is built from research files that are still being written. This page fills itself in when they are published.</p></div>`;

  // ======= Hub =======
  ctx.generated.push({
    route: 'lending/index.html',
    cat: 'lending',
    title: 'Loans & mortgages',
    render: (c) => {
      const route = 'lending/index.html';
      const R = '';
      const limits = standardLimits(ctx);
      const pc = (v) => `${Math.round(v)}%`;
      const tool = (href, ic, t, d) => `<a class="card" href="${href}"><span class="icon-tile tone-green">${icon(ic, { size: 22 })}</span><h3>${E(t)}</h3><p>${E(d)}</p></a>`;
      const countryCard = (cc) => {
        const p = params[cc];
        const pre = { SG: 'singapore', MY: 'malaysia', TH: 'thailand', VN: 'vietnam', ID: 'indonesia' }[cc];
        const pages = lendArticles.filter((a) => a.slug.startsWith(`${pre}-`)).sort((a, b) => a.order - b.order);
        const lim = limits[cc];
        const facts = p
          ? `<ul class="kv"><li><span>Currency</span><b>${E(p.currency)}</b></li>${lim && lim.limit ? `<li><span>Debt-service limit</span><b>${pc(lim.limit)}</b></li>` : ''}${lim && lim.ltv ? `<li><span>Highest loan-to-value</span><b>up to ${pc(lim.ltv)}</b></li>` : ''}<li><span>Foreign borrowers</span><b>${E(p.foreignBorrowers ? p.foreignBorrowers.canBorrowLocally : 'n/a')}</b></li></ul>`
          : '<p class="muted">Rules data pending.</p>';
        return `<section class="card card--static"><h3>${E(COUNTRY_NAMES[cc])}</h3>${facts}<ul class="plain-list">${pages.map((a) => `<li><a href="${a.slug}.html">${E(a.title.replace(/^[^:]*:\s*/, '') || a.title)}</a></li>`).join('') || '<li class="muted">Pages in progress</li>'}</ul></section>`;
      };
      const kit = lendArticles.filter((a) => a.slug.startsWith('kit-')).sort((a, b) => a.order - b.order);
      const start = ['overview', 'how-mortgages-work', 'country-comparison'].map((s) => bySlug.get(s)).filter(Boolean);
      const inner = `${head('lending', 'Loans & mortgages', 'How home loans really work in Singapore, Malaysia, Thailand, Vietnam and Indonesia, with working calculators, step-by-step journeys, a progress tracker and a design kit for building a loan tool.', 'calculator')}
<aside class="callout callout--blue"><p><span class="callout__label">Why this section exists</span> PropertyGuru is planning to add loan support (this is from the project brief; it is not announced in the public sources used here). This section is the resource pack for designing that tool: rules, costs, journeys, trackers, personas and design guidance, country by country.</p></aside>
<div class="section-head"><div><h2>Try the tools</h2><p>Everything runs in your browser. Nothing you type is sent anywhere.</p></div></div>
<div class="grid grid--4">${tool('calculators.html', 'calculator', 'Calculators', 'How much can I borrow, what will it cost each month, what do I pay upfront, should I refinance. Per country, with the local rules built in.')}${tool('journeys.html', 'flow', 'Journey explorer', 'Every step from first check to key collection and beyond, with the law, documents, deadlines and what to track.')}${tool('tracker.html', 'check', 'Loan tracker', 'Pick a journey, set a start date and tick off stages, documents and deadlines. Saved in your browser; export to calendar.')}${tool('persona-loan-matrix.html', 'people', 'Persona loan matrix', 'How each of the personas would handle a loan offer: readiness, needs, deal-breakers and a ready-made calculator scenario.')}</div>
<div class="section-head"><div><h2>Start with the basics</h2></div></div>
<div class="grid grid--3">${start.map((a) => `<a class="card" href="${a.slug}.html"><span class="icon-tile tone-green">${icon('book', { size: 22 })}</span><h3>${E(a.title)}</h3><p>${E(a.summary || '')}</p></a>`).join('') || notReady('The overview pages')}</div>
<div class="section-head"><div><h2>Country by country</h2><p>Market and lenders, rules and ratios, costs and taxes, journeys, tracking, consumer protection, and the rules for a lending portal.</p></div></div>
<div class="grid grid--3">${COUNTRIES.map(countryCard).join('')}</div>
<p class="muted" style="font-size:13.5px;margin:-4px 0 28px">Limits are for a citizen buying a first private resale apartment with a bank loan, worked out by the same engine as the calculators. Some, such as Malaysia's debt-service cap, are bank practice and not law. Other buyers and homes differ, so use the calculators.</p>
<div class="section-head"><div><h2>Reference tables</h2></div></div>
<div class="grid grid--4">${tool('country-comparison.html', 'grid', 'Country comparison', 'Ratios, loan-to-value, tenure, rates, foreigners and complaints bodies side by side.')}${tool('rates-and-benchmarks.html', 'trending', 'Rates & benchmarks', 'Policy and benchmark rates and indicative loan packages, dated and sourced.')}${tool('fees-and-taxes-explorer.html', 'coins', 'Fees & taxes', 'Every upfront and recurring charge with its formula, payer and due date.')}${tool('lenders-and-schemes.html', 'building', 'Lenders & schemes', 'Who lends, government schemes, credit bureaus, regulators and where to complain.')}</div>
${kit.length ? `<div class="section-head"><div><h2>Design kit for the loan tool</h2><p>Brief, data and integrations, UX patterns, tracker design, benchmarks, metrics, risks, open questions and local-language terms.</p></div></div><div class="grid grid--3">${kit.map((a) => `<a class="card" href="${a.slug}.html"><span class="icon-tile tone-red">${icon('pen', { size: 22 })}</span><h3>${E(a.title)}</h3><p>${E(a.summary || '')}</p></a>`).join('')}</div>` : ''}`;
      return renderLayout(ctx, { route, title: 'Loans & mortgages', description: CATEGORIES.lending.blurb, main: `${crumbs(route, [{ label: 'Loans & mortgages' }])}${inner}`, currentCat: 'lending' });
    },
  });

  // ======= Calculators =======
  ctx.generated.push({
    route: 'lending/calculators.html', cat: 'lending', title: 'Calculators', nav: true, order: 1, summary: 'Country-specific mortgage calculators with the local rules built in.', icon: 'calculator',
    render: (c) => {
      const route = 'lending/calculators.html';
      const R = rootPrefix(route);
      const inner = `${head('lending', 'Mortgage calculators', 'Pick a country. The calculators apply that country’s loan-to-value caps, debt-service ratios, tenure and age limits, taxes and fees, then explain every number in plain words.', 'calculator')}
<p class="lede-note">Rules and example rates are as of the date shown on each tab. They come from the country pages in this section, each rule labelled as law, regulator rule, government scheme or bank practice. <a href="${R}lending/kit-calculator-logic-explained.html">How the maths works</a>.</p>
<div id="pg-calc" class="calc"><noscript><p>The calculators need JavaScript. The rules they use are written out in the country pages.</p></noscript></div>`;
      return page(route, 'Mortgage calculators', 'Country-specific mortgage calculators: affordability, monthly payments, upfront costs, refinancing.', inner, { scripts: `${scriptTag(R, 'lending-engine.js')}${scriptTag(R, 'lending-data.js')}${scriptTag(R, 'lending-calc.js')}`, crumbLabel: 'Calculators' });
    },
  });

  // ======= Journeys + tracker =======
  const jCount = haveJ.reduce((a, c) => a + arr(journeysBy[c].journeys).length, 0);
  ctx.generated.push({
    route: 'lending/journeys.html', cat: 'lending', title: 'Journey explorer', nav: true, order: 2, summary: `${jCount || 'Step-by-step'} home-loan journeys with law, documents, deadlines and what to track.`, icon: 'flow',
    render: () => {
      const route = 'lending/journeys.html';
      const R = rootPrefix(route);
      const inner = `${head('lending', 'Home-loan journeys', 'From the first affordability check to the day the loan is repaid: each stage with who does what, the documents, the legal basis, the deadlines, the risks and the status a borrower can track.', 'flow')}
${haveJ.length ? '' : notReady('The journeys')}
<div id="pg-journeys" class="journeys"><noscript><p>The explorer needs JavaScript.</p></noscript></div>`;
      return page(route, 'Journey explorer', 'Stage-by-stage home-loan journeys by country and scenario.', inner, { scripts: `${scriptTag(R, 'lending-journeys.js')}${scriptTag(R, 'lending-journeys-ui.js')}`, crumbLabel: 'Journey explorer' });
    },
  });
  ctx.generated.push({
    route: 'lending/tracker.html', cat: 'lending', title: 'Loan tracker', nav: true, order: 3, summary: 'Track your own loan journey: stages, documents, deadlines and after-completion reminders.', icon: 'check',
    render: () => {
      const route = 'lending/tracker.html';
      const R = rootPrefix(route);
      const inner = `${head('lending', 'Loan tracker', 'Choose a journey, set the start date, and tick off stages, documents and deadlines. It saves in this browser only. Export a calendar file or a backup.', 'check')}
<aside class="callout callout--grey"><p><span class="callout__label">Prototype</span> This tracker shows how a borrower could follow a loan before and after the money moves. It does not connect to any lender. Dates are typical ranges, not promises.</p></aside>
${haveJ.length ? '' : notReady('The tracker')}
<div id="pg-tracker" class="tracker"><noscript><p>The tracker needs JavaScript.</p></noscript></div>`;
      return page(route, 'Loan tracker', 'Track a home-loan journey with deadlines and after-completion reminders.', inner, { scripts: `${scriptTag(R, 'lending-journeys.js')}${scriptTag(R, 'lending-journeys-ui.js')}`, crumbLabel: 'Loan tracker' });
    },
  });

  // ======= Country comparison =======
  ctx.generated.push({
    route: 'lending/country-comparison.html', cat: 'lending', title: 'Country comparison', nav: true, order: 4, summary: 'Ratios, LTV, tenure, rates, foreigners and complaints bodies side by side.', icon: 'grid',
    render: () => {
      const route = 'lending/country-comparison.html';
      const R = rootPrefix(route);
      const cols = have;
      const cell = (fn) => cols.map((c) => `<td>${fn(params[c], c) || '–'}</td>`).join('');
      const rows = [];
      const add = (label, fn) => rows.push(`<tr><th scope="row">${E(label)}</th>${cell(fn)}</tr>`);
      add('Currency', (p) => E(p.currency));
      add('Rules as of', (p) => E(p.asOf));
      add('Who sets the main rules', (p) => arr(p.regulators).slice(0, 2).map((r) => E(r.name)).join('<br>'));
      add('Income-based limits', (p) => arr(p.affordability && p.affordability.rules).map((r) => `<b>${E(r.name.replace(/\s*\(.*$/, ''))}</b> ${pct(r.limit, 0)} <span class="basis basis--${E(r.basis)}">${E(BASIS[r.basis] || r.basis)}</span>`).join('<br>'));
      add('Stress or test rate', (p) => arr(p.affordability && p.affordability.rules).filter((r) => r.stressRate !== null && r.stressRate !== undefined || r.typicalStressRate !== null && r.typicalStressRate !== undefined).map((r) => `${E(r.name.replace(/\s*\(.*$/, ''))}: ${pct(r.stressRate ?? r.typicalStressRate, 2)}${r.stressRate === null || r.stressRate === undefined ? ' (lender practice)' : ''}`).join('<br>'));
      add('Loan-to-value (LTV) caps', (p) => arr(p.ltv && p.ltv.tiers).slice(0, 5).map((t) => `${E(t.label)}: <b>${pct(t.maxLtv, 0)}</b>`).join('<br>'));
      add('Maximum loan length', (p) => arr(p.tenure && p.tenure.rules).slice(0, 3).map((t) => `${E(t.label)}: ${t.maxYears} yrs${t.maxYearsStretch ? ` (to ${t.maxYearsStretch})` : ''}${t.maxAgeAtMaturity ? `, age ≤ ${t.maxAgeAtMaturity} at end` : ''}`).join('<br>'));
      add('Repayment style', (p) => E(arr(p.repayment && p.repayment.methodsOffered).join(', ')));
      add('Benchmark rate (latest)', (p) => arr(p.rates && p.rates.benchmarks).slice(0, 2).map((b) => `${E(b.name)}: ${b.latest === null || b.latest === undefined ? 'n/a' : `${b.latest}%`} <span class="src-meta">(${E(b.asOf)})</span>`).join('<br>'));
      add('Indicative first-period rates', (p) => {
        const r = arr(p.rates && p.rates.products).map((x) => (arr(x.phases)[0] || {}).rate).filter((v) => typeof v === 'number');
        return r.length ? `${pct(Math.min(...r), 2)} to ${pct(Math.max(...r), 2)}` : '';
      });
      add('Foreigners can borrow locally?', (p) => `<b>${E(p.foreignBorrowers ? p.foreignBorrowers.canBorrowLocally : '')}</b>${p.foreignBorrowers && typeof p.foreignBorrowers.maxLtv === 'number' ? ` (LTV up to ${pct(p.foreignBorrowers.maxLtv, 0)})` : ''}`);
      add('Biggest upfront charges', (p) => arr(p.upfront && p.upfront.charges).filter((x) => x.kind === 'tax').slice(0, 3).map((x) => E(x.name)).join('<br>'));
      add('Government schemes', (p) => arr(p.schemes).slice(0, 3).map((s) => E(s.name)).join('<br>'));
      add('Credit bureaus', (p) => arr(p.bureaus).map((b) => E(b.name)).join('<br>'));
      add('Where to complain', (p) => arr(p.complaints).map((b) => E(b.body)).join('<br>'));
      const table = cols.length
        ? `<div class="table-wrap"><table class="data compare"><thead><tr><th>Topic</th>${cols.map((c) => `<th>${E(COUNTRY_NAMES[c])}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
        : notReady('The comparison');
      const inner = `${head('lending', 'Country comparison', 'The same questions, answered for each country. Each cell comes from that country’s rules file, with its source on the country page.', 'grid')}
<aside class="callout callout--red"><p><span class="callout__label">Not legal advice</span> Rules change; "bank practice" is not law. Check the country page and the lender.</p></aside>${table}
<p class="note">Reading tip: compare the <em>label</em> on each number (law, regulator rule, government scheme or bank practice) before comparing the numbers.</p>
<p>Next: ${link(R, 'overview', 'overview')} · <a href="${R}lending/calculators.html">calculators</a> · <a href="${R}lending/fees-and-taxes-explorer.html">fees and taxes</a></p>`;
      return page(route, 'Country comparison', 'Mortgage rules compared across five countries.', inner, { crumbLabel: 'Country comparison' });
    },
  });

  // ======= Rates =======
  ctx.generated.push({
    route: 'lending/rates-and-benchmarks.html', cat: 'lending', title: 'Rates & benchmarks', nav: true, order: 5, summary: 'Policy and benchmark rates and indicative loan packages, dated and sourced.', icon: 'trending',
    render: () => {
      const route = 'lending/rates-and-benchmarks.html';
      const blocks = have
        .map((c) => {
          const p = params[c];
          const bm = arr(p.rates && p.rates.benchmarks);
          const pr = arr(p.rates && p.rates.products);
          const phaseText = (x) => arr(x.phases).map((ph) => `${ph.years ? `${ph.years} yr` : 'then'} ${ph.rateType === 'fixed' ? pct(ph.rate, 2) : `${E(ph.benchmark)}${typeof ph.spread === 'number' ? ` + ${pct(ph.spread, 2)}` : ''}`}`).join(' → ');
          return `<section class="card card--static" id="${c}"><h2>${E(COUNTRY_NAMES[c])}</h2>
<h3>Benchmarks</h3><div class="table-wrap"><table class="data"><thead><tr><th>Rate</th><th>Latest</th><th>As of</th><th>What it is</th><th>Source</th></tr></thead><tbody>${bm.map((b) => `<tr><th scope="row">${E(b.name)}</th><td>${b.latest === null || b.latest === undefined ? 'n/a' : `${b.latest}%`}</td><td>${E(b.asOf)}</td><td>${E(b.plain)}</td><td>${srcLink(b.source)}</td></tr>`).join('')}</tbody></table></div>
<h3>Indicative loan packages</h3><div class="table-wrap"><table class="data"><thead><tr><th>Package</th><th>Lender type</th><th>Structure</th><th>Rate path</th><th>Lock-in</th><th>Penalty</th><th>As of</th><th>Source</th></tr></thead><tbody>${pr.map((x) => `<tr><th scope="row">${E(x.label)}</th><td>${E(x.lenderType)}</td><td>${E(x.structure)}</td><td>${phaseText(x)}${x.rateRange ? `<br><span class="src-meta">range ${pct(x.rateRange.low, 2)} to ${pct(x.rateRange.high, 2)}</span>` : ''}</td><td>${x.lockInYears ? `${x.lockInYears} yr` : '–'}</td><td>${E(x.prepaymentPenalty || '')}</td><td>${E(x.asOf)}</td><td>${srcLink(x.source)}</td></tr>`).join('')}</tbody></table></div>
${p.rates && p.rates.sampleDisclosure ? `<p class="note"><strong>How rates must be shown:</strong> ${E(p.rates.sampleDisclosure)}</p>` : ''}</section>`;
        })
        .join('');
      const inner = `${head('lending', 'Rates & benchmarks', 'Official policy and benchmark rates and indicative packages from lenders’ own pages. Indicative means a guide, not an offer.', 'trending')}${blocks || notReady('The rates')}`;
      return page(route, 'Rates and benchmarks', 'Benchmark rates and indicative mortgage packages by country.', inner, { crumbLabel: 'Rates & benchmarks' });
    },
  });

  // ======= Fees and taxes =======
  ctx.generated.push({
    route: 'lending/fees-and-taxes-explorer.html', cat: 'lending', title: 'Fees & taxes', nav: true, order: 6, summary: 'Every upfront and recurring charge with its formula, payer and due date.', icon: 'coins',
    render: () => {
      const route = 'lending/fees-and-taxes-explorer.html';
      const R = rootPrefix(route);
      const blocks = have
        .map((c) => {
          const p = params[c];
          const charges = arr(p.upfront && p.upfront.charges);
          return `<section class="card card--static" id="${c}"><h2>${E(COUNTRY_NAMES[c])}</h2><p class="muted">Rules as of ${E(p.asOf)}. Amounts in ${E(p.currency)}.</p>
${charges.map((ch) => `<details class="charge"><summary><strong>${E(ch.name)}</strong> <span class="chip">${E(ch.kind)}</span>${ch.optional ? ' <span class="chip chip--opt">optional</span>' : ''} <span class="muted">paid by ${E(ch.payer)} · ${E(ch.whenDue)}</span></summary><p>${E(ch.plain)}</p><div class="table-wrap"><table class="data"><thead><tr><th>Who or what</th><th>How it is worked out</th></tr></thead><tbody>${arr(ch.variants).map((v) => `<tr><th scope="row">${E(v.label)}<br><span class="src-meta">${E(describeWhen(v.when))}</span></th><td>${E(describeCalc(v.calc, p))} <span class="src-meta">on ${E(ch.base === 'loan' ? 'the loan' : ch.base === 'fixed' ? 'a set amount' : 'the price')}</span></td></tr>`).join('')}</tbody></table></div><p class="src">${srcLink(ch.source)}${ch.note ? ` · ${E(ch.note)}` : ''}</p></details>`).join('')}
${arr(p.recurring).length ? `<h3>Recurring costs</h3><ul>${arr(p.recurring).map((r) => `<li><strong>${E(r.name)}:</strong> ${E(r.plain)} ${r.calc ? `<span class="muted">${E(r.calc)}</span>` : ''} ${srcLink(r.source)}</li>`).join('')}</ul>` : ''}</section>`;
        })
        .join('');
      const inner = `${head('lending', 'Fees & taxes', 'Taxes, stamp duties, legal and bank fees, insurance and recurring costs, with the formula, who pays and when. Use the calculators to apply them to a price.', 'coins')}<aside class="callout callout--red"><p><span class="callout__label">Not legal advice</span> Duties and fees change often. Confirm with the revenue authority, the land office and a lawyer.</p></aside>${blocks || notReady('The fee tables')}<p><a class="btn" href="${R}lending/calculators.html">Estimate costs for a price</a></p>`;
      return page(route, 'Fees and taxes', 'Upfront and recurring home-buying and mortgage costs by country.', inner, { crumbLabel: 'Fees & taxes' });
    },
  });

  // ======= Data downloads =======
  {
    const files = [];
    const put = (name, obj, what, countries) => {
      const text = JSON.stringify(obj, null, 2);
      ctx.extraAssets[`downloads/${name}`] = text;
      files.push({ name, what, countries, bytes: Buffer.byteLength(text) });
    };
    for (const c of have) {
      const p = params[c];
      const n = (v) => arr(v).length;
      put(`lending-params-${c}.json`, p, `Rules and prices: ${n(p.ltv && p.ltv.tiers)} loan-to-value tiers, ${n(p.affordability && p.affordability.rules)} income rules, ${n(p.tenure && p.tenure.rules)} tenure rules, ${n(p.rates && p.rates.products)} loan packages, ${n(p.upfront && p.upfront.charges)} charges, ${n(p.eligibility)} who-may-buy rules, ${n(p.schemes)} schemes, ${n(p.lenders)} lenders.`, COUNTRY_NAMES[c]);
    }
    for (const c of haveJ) {
      const j = journeysBy[c];
      put(`lending-journeys-${c}.json`, j, `${n2(j.journeys)} journeys with ${arr(j.journeys).reduce((a, x) => a + arr(x.stages).length, 0)} stages: who does what, documents, legal basis, deadlines, risks, tracking events and after-completion items.`, COUNTRY_NAMES[c]);
    }
    if (pl) put('persona-lending.json', pl, `${n2(pl.personas)} personas with readiness, needs, trust triggers, deal-breakers, key questions and calculator scenarios.`, 'All');
    const manifest = { generated: 'PropertyGuru Oracle', asOf: have.map((c) => params[c].asOf).sort().pop() || '', note: 'Research data from public sources. Each rule carries a source and a label (law, regulator rule, government scheme or bank practice). Illustrative; verify before use. Not legal or financial advice.', files: files.map((f) => ({ file: f.name, bytes: f.bytes, description: f.what })), engine: 'assets/js/lending-engine.js' };
    ctx.extraAssets['downloads/manifest.json'] = JSON.stringify(manifest, null, 2);

    ctx.index.add({ t: 'p', u: 'lending/data-downloads.html', p: 'Loans & mortgages', c: 'lending', h: 'Data downloads', x: `Download the lending rule files for each country, the journeys, the persona scenarios and the calculation engine as JSON and JavaScript, to reuse in a prototype or a loan tool. ${files.length} files.`, k: 'download dataset json rules journeys personas engine reuse data files' });
    ctx.generated.push({
      route: 'lending/data-downloads.html', cat: 'lending', title: 'Data downloads', nav: true, order: 9, summary: 'The rule files, journeys and persona scenarios behind the tools, as JSON, plus the calculation engine.', icon: 'download',
      render: () => {
        const route = 'lending/data-downloads.html';
        const R = rootPrefix(route);
        const kb = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);
        const rows = files.map((f) => `<tr><th scope="row"><a href="${R}downloads/${E(f.name)}" download>${E(f.name)}</a></th><td class="nowrap">${E(f.countries)}</td><td>${E(f.what)}</td><td class="nowrap">${kb(f.bytes)}</td></tr>`).join('');
        const inner = `${head('lending', 'Data downloads', 'The same files that power the calculators, journeys and tracker, ready to reuse in a prototype or a real loan tool.', 'download')}
<aside class="callout callout--red"><p><span class="callout__label">Use with care</span> This is research data compiled from public sources. Every rule carries a source and a label saying whether it is law, a regulator rule, a government scheme or bank practice. Rates and fees move; check each value against its source before relying on it. It is not legal or financial advice.</p></aside>
${files.length ? `<div class="table-wrap" tabindex="0" role="region" aria-label="Downloadable files"><table class="data"><thead><tr><th>File</th><th>Country</th><th>What is inside</th><th>Size</th></tr></thead><tbody>${rows}</tbody></table></div><p><a class="btn btn--ghost" href="${R}downloads/manifest.json" download>Download the manifest</a> <a class="btn btn--ghost" href="${R}assets/js/lending-engine.js" download>Download the calculation engine</a></p>` : notReady('The data files')}
<h2>How to use them</h2>
<ol>
<li>Load a rule file for a country. Every rule has a <code>when</code> selector (who it applies to) and a <code>source</code>.</li>
<li>Call the engine: <code>PGLending.plan(params, input, { productId })</code> returns the largest loan allowed, the binding limit, the monthly payment, the upfront costs and the checks, with a plain-language reason for each.</li>
<li>Show <code>eligibility</code> next to the numbers, so a buyer who cannot do something sees why before looking at a price.</li>
<li>Keep the <code>basis</code> label (law, regulator rule, government scheme, bank practice) visible, so users can tell a rule from a habit.</li>
</ol>
<pre class="code" tabindex="0" role="region" aria-label="Example code: using the calculation engine"><code>// Node (the engine is a plain script that sets PGLending)
import fs from 'node:fs'; import vm from 'node:vm';
const sandbox = { self: {} };
vm.runInNewContext(fs.readFileSync('lending-engine.js', 'utf8'), sandbox);
const L = sandbox.self.PGLending;
const params = JSON.parse(fs.readFileSync('lending-params-SG.json', 'utf8'));
const r = L.plan(params, { propertyTypes: ['private', 'apartment', 'resale'], residency: 'citizen',
  price: 1200000, savings: 400000, incomeFixed: 12000, monthlyDebt: 500, age: 35, tenureYears: 25 }, {});
console.log(r.loanAllowed, r.binding, r.schedule.firstPayment);</code></pre>
<p>The logic is explained step by step in ${link(R, 'kit-calculator-logic-explained', 'how the calculators work')}, and the data fields and integration patterns are in ${link(R, 'kit-data-and-integrations', 'data and integrations')}.</p>`;
        return page(route, 'Data downloads', 'Download the lending rule files, journeys, persona scenarios and the calculation engine.', inner, { crumbLabel: 'Data downloads' });
      },
    });
  }

  // ======= Lenders and schemes =======
  ctx.generated.push({
    route: 'lending/lenders-and-schemes.html', cat: 'lending', title: 'Lenders & schemes', nav: true, order: 7, summary: 'Who lends, government schemes, credit bureaus, regulators and complaints bodies.', icon: 'building',
    render: () => {
      const route = 'lending/lenders-and-schemes.html';
      const blocks = have
        .map((c) => {
          const p = params[c];
          return `<section class="card card--static" id="${c}"><h2>${E(COUNTRY_NAMES[c])}</h2>
<h3>Lenders</h3><div class="table-wrap"><table class="data"><thead><tr><th>Lender</th><th>Type</th><th>Known for</th><th>Source</th></tr></thead><tbody>${arr(p.lenders).map((l) => `<tr><th scope="row">${E(l.name)}</th><td>${E(l.type)}</td><td>${E(l.note || '')}</td><td>${srcLink(l.source)}</td></tr>`).join('')}</tbody></table></div>
<h3>Government schemes</h3>${arr(p.schemes).map((s) => `<div class="mini"><strong>${E(s.name)}</strong> <span class="muted">${E(s.agency || '')}</span><p>${E(s.plain)}</p><p><b>For:</b> ${E(s.forWhom)}<br><b>Terms:</b> ${E(s.terms)}</p><p class="src">${srcLink(s.source)}</p></div>`).join('')}
<h3>Credit bureaus</h3><ul>${arr(p.bureaus).map((b) => `<li><strong>${b.url ? `<a href="${E(b.url)}" target="_blank" rel="noopener noreferrer">${E(b.name)}</a>` : E(b.name)}</strong>: ${E(b.role || '')} ${b.consumerRights ? `<br><span class="muted">Your rights: ${E(b.consumerRights)}</span>` : ''}</li>`).join('')}</ul>
<h3>Regulators</h3><ul>${arr(p.regulators).map((b) => `<li><a href="${E(b.url)}" target="_blank" rel="noopener noreferrer">${E(b.name)}</a>: ${E(b.role || '')}</li>`).join('')}</ul>
<h3>Where to complain</h3><ul>${arr(p.complaints).map((b) => `<li><a href="${E(b.url)}" target="_blank" rel="noopener noreferrer">${E(b.body)}</a>: ${E(b.scope || '')}</li>`).join('')}</ul></section>`;
        })
        .join('');
      const inner = `${head('lending', 'Lenders & schemes', 'The institutions around a home loan: who lends, which government schemes help, who holds credit reports, who regulates, and where a borrower can complain.', 'building')}${blocks || notReady('The directory')}`;
      return page(route, 'Lenders and schemes', 'Lenders, schemes, credit bureaus, regulators and complaint channels by country.', inner, { crumbLabel: 'Lenders & schemes' });
    },
  });

  // ======= Persona loan matrix =======
  if (pl && arr(pl.personas).length) {
    const rows = arr(pl.personas).filter((x) => pById.has(x.personaId));
    const READY = { ready: 'Ready', curious: 'Curious', hesitant: 'Hesitant', blocked: 'Blocked', 'not-applicable': 'Not a borrower' };
    ctx.generated.push({
      route: 'lending/persona-loan-matrix.html', cat: 'lending', title: 'Persona loan matrix', nav: true, order: 40.5, summary: 'How each persona would handle a loan offer, with a ready-made calculator scenario.', icon: 'people',
      render: () => {
        const route = 'lending/persona-loan-matrix.html';
        const R = rootPrefix(route);
        const groups = [...new Set(rows.map((x) => pById.get(x.personaId).group))];
        const chip = (name, val, label) => `<button type="button" class="filter-chip" data-filter="${name}" data-value="${E(val)}" aria-pressed="false">${E(label)}</button>`;
        const body = rows
          .map((x) => {
            const p = pById.get(x.personaId);
            const cc = x.country || arr(p.countries)[0] || '';
            return `<details class="pmx" data-text="${E([p.name, p.archetype, x.currentBehaviour, x.whyYesOrNo].join(' ').toLowerCase())}" data-country="${E(cc)}" data-group="${E(p.group)}" data-ready="${E(x.readiness)}"><summary><span class="who"><b>${E(p.name)}</b> <span class="muted">${E(p.archetype)}</span></span><span class="chip">${E(cc)}</span><span class="chip chip--${E(x.readiness)}">${E(READY[x.readiness] || x.readiness)}</span><span class="muted">${E(arr(x.likelyScenarios).map((s) => SCENARIO[s] || s).join(', '))}</span></summary>
<div class="pmx__body"><p><strong>How they handle financing today.</strong> ${E(x.currentBehaviour)}</p><p><strong>Would they use a portal loan offer?</strong> ${E(x.wouldUsePortalLoanOffer)}. ${E(x.whyYesOrNo)}</p>
<div class="pmx__cols"><div><h4>Needs</h4><ul>${arr(x.needsFromTool).map((t) => `<li>${E(t)}</li>`).join('')}</ul></div><div><h4>Trust triggers</h4><ul>${arr(x.trustTriggers).map((t) => `<li>${E(t)}</li>`).join('')}</ul></div><div><h4>Deal-breakers</h4><ul>${arr(x.dealBreakers).map((t) => `<li>${E(t)}</li>`).join('')}</ul></div></div>
${arr(x.keyQuestions).length ? `<h4>Questions they would ask</h4><ul>${arr(x.keyQuestions).map((t) => `<li>${E(t)}</li>`).join('')}</ul>` : ''}
${arr(x.regulatoryFlags).length ? `<h4>Rules that bite</h4><ul>${arr(x.regulatoryFlags).map((t) => `<li>${E(t)}</li>`).join('')}</ul>` : ''}
${x.riskOfHarm ? `<p><strong>Risk of harm if the tool is wrong:</strong> ${E(x.riskOfHarm)}</p>` : ''}${arr(x.designImplications).length ? `<h4>Design implications</h4><ul>${arr(x.designImplications).map((t) => `<li>${E(t)}</li>`).join('')}</ul>` : ''}
<p class="pmx__links"><a href="${R}users/personas/${E(x.personaId)}.html">Full persona</a>${x.calcPreset ? ` · <a class="btn btn--sm" href="${R}lending/calculators.html#${E(x.calcPreset.country)}:${E(x.personaId)}">Try this scenario in the calculator</a>` : ''}</p></div></details>`;
          })
          .join('');
        const inner = `${head('lending', 'Persona loan matrix', 'For each persona: how ready they are to use a loan offer inside a property portal, what they need, what would stop them, and a calculator scenario to explore.', 'people')}
<div class="toolbar"><input type="search" id="pm-q" placeholder="Search ${rows.length} personas" aria-label="Search personas"><span class="muted" id="pm-count"></span></div>
<div class="filter-row" role="group" aria-label="Filter by country">${['SG', 'MY', 'TH', 'VN', 'ID'].map((c) => chip('country', c, COUNTRY_NAMES[c])).join('')}</div>
<div class="filter-row" role="group" aria-label="Filter by readiness">${Object.keys(READY).map((k) => chip('ready', k, READY[k])).join('')}</div>
<div class="filter-row" role="group" aria-label="Filter by group">${groups.map((g) => chip('group', g, (PERSONA_GROUP[g] && PERSONA_GROUP[g].label) || g)).join('')}</div>
<div class="pmx-list">${body}</div>
<script>document.addEventListener('DOMContentLoaded',function(){if(window.PGFilter)PGFilter({input:'#pm-q',items:'.pmx',chips:'.filter-chip',counter:'#pm-count'});});</script>
<p class="note">Illustrative scenarios and proto-personas built from public evidence. Not interview data.</p>`;
        return page(route, 'Persona loan matrix', 'How each persona would handle a loan offer.', inner, { crumbLabel: 'Persona loan matrix' });
      },
    });
  }

  // ======= Search docs =======
  const add = (u, p, h, x, k) => ctx.index.add({ t: 'l', u, p, c: 'lending', h, x, k });
  for (const c of have) {
    const p = params[c];
    const cn = COUNTRY_NAMES[c];
    const kw = `${cn} ${c} mortgage home loan housing loan lending`;
    for (const r of arr(p.affordability && p.affordability.rules)) add('lending/country-comparison.html', 'Country comparison', `${cn}: ${r.name}`, `${r.plain} Limit ${pct(r.limit, 0)} of ${r.denominator}. Counts ${r.numerator}. ${r.stressRate !== null && r.stressRate !== undefined ? `Tested at ${pct(r.stressRate, 2)}.` : ''} ${BASIS[r.basis] || r.basis}. As of ${p.asOf}.`, `${kw} debt service ratio affordability`);
    for (const t of arr(p.ltv && p.ltv.tiers)) add('lending/country-comparison.html', 'Country comparison', `${cn}: loan-to-value, ${t.label}`, `Up to ${pct(t.maxLtv, 0)} of the price${t.minCash ? `, at least ${pct(t.minCash, 0)} in cash` : ''}. ${t.conditions || ''} ${BASIS[t.basis] || t.basis}. As of ${p.asOf}.`, `${kw} LTV down payment`);
    for (const t of arr(p.tenure && p.tenure.rules)) add('lending/country-comparison.html', 'Country comparison', `${cn}: loan length, ${t.label}`, `Up to ${t.maxYears} years${t.maxYearsStretch ? ` (stretch to ${t.maxYearsStretch}: ${t.stretchCondition || ''})` : ''}${t.maxAgeAtMaturity ? `, age at the end up to ${t.maxAgeAtMaturity}` : ''}.`, `${kw} tenure age maximum`);
    for (const ch of arr(p.upfront && p.upfront.charges)) add('lending/fees-and-taxes-explorer.html', 'Fees & taxes', `${cn}: ${ch.name}`, `${ch.plain} Paid by ${ch.payer}, due ${ch.whenDue}. ${arr(ch.variants).map((v) => `${v.label}: ${describeCalc(v.calc, p)}`).join('. ')}.`, `${kw} stamp duty tax fee cost upfront`);
    for (const b of arr(p.rates && p.rates.benchmarks)) add('lending/rates-and-benchmarks.html', 'Rates & benchmarks', `${cn}: ${b.name}`, `${b.plain} Latest ${b.latest === null || b.latest === undefined ? 'n/a' : `${b.latest}%`} as of ${b.asOf}.`, `${kw} interest rate benchmark`);
    for (const x of arr(p.rates && p.rates.products)) add('lending/rates-and-benchmarks.html', 'Rates & benchmarks', `${cn}: ${x.label}`, `${x.structure} package from ${x.lenderType}. ${arr(x.phases).map((ph) => (ph.rateType === 'fixed' ? `${ph.years || 'rest'} years fixed ${pct(ph.rate, 2)}` : `floating ${ph.benchmark} + ${pct(ph.spread || 0, 2)}`)).join(', then ')}. Lock-in ${x.lockInYears || 'none'}. ${x.prepaymentPenalty || ''}`, `${kw} rate package fixed floating`);
    for (const s of arr(p.schemes)) add('lending/lenders-and-schemes.html', 'Lenders & schemes', `${cn}: ${s.name}`, `${s.plain} For: ${s.forWhom}. Terms: ${s.terms}`, `${kw} scheme subsidy first home`);
    for (const l of arr(p.lenders)) add('lending/lenders-and-schemes.html', 'Lenders & schemes', `${cn}: ${l.name} (${l.type})`, l.note || '', `${kw} bank lender`);
    for (const b of arr(p.bureaus)) add('lending/lenders-and-schemes.html', 'Lenders & schemes', `${cn}: ${b.name}`, `${b.role || ''} ${b.consumerRights || ''}`, `${kw} credit report bureau`);
  }
  for (const c of haveJ) {
    const cn = COUNTRY_NAMES[c];
    for (const j of arr(journeysBy[c].journeys)) {
      add(`lending/journeys.html#${j.id}`, 'Journey explorer', `${cn} journey: ${j.title}`, `${j.plain} Typical duration: ${j.typicalDuration}. ${arr(j.stages).length} stages from ${arr(j.stages)[0] && arr(j.stages)[0].title} to ${arr(j.stages).slice(-1)[0] && arr(j.stages).slice(-1)[0].title}.`, `${cn} ${c} mortgage journey steps process`);
      for (const s of arr(j.stages)) add(`lending/journeys.html#${j.id}`, 'Journey explorer', `${cn}: ${j.title}: ${s.title}`, [s.what, arr(s.documents).length ? `Documents: ${arr(s.documents).join('; ')}.` : '', arr(s.legal).length ? `Law: ${arr(s.legal).map((l) => `${l.point} (${l.ref})`).join('; ')}.` : '', arr(s.deadlines).length ? `Deadlines: ${arr(s.deadlines).map((d) => `${d.label}: ${d.rule}`).join('; ')}.` : '', arr(s.costs).length ? `Costs: ${arr(s.costs).join('; ')}.` : '', arr(s.risks).length ? `Risks: ${arr(s.risks).join('; ')}.` : ''].filter(Boolean).join(' '), `${cn} ${c} mortgage loan step stage ${PHASE[s.phase] || s.phase}`);
    }
  }

  // ======= Exports =======
  if (have.length) {
    ctx.exportMd.push(
      `# Loans and mortgages: rules by country\n\n${have
        .map((c) => {
          const p = params[c];
          return `## ${COUNTRY_NAMES[c]} (rules as of ${p.asOf})\n${p.headline}\n- Income-based limits: ${arr(p.affordability.rules).map((r) => `${r.name} ${pct(r.limit, 0)} (${BASIS[r.basis] || r.basis})`).join('; ')}\n- LTV: ${arr(p.ltv.tiers).map((t) => `${t.label} ${pct(t.maxLtv, 0)}`).join('; ')}\n- Tenure: ${arr(p.tenure.rules).map((t) => `${t.label} ${t.maxYears} years`).join('; ')}\n- Charges: ${arr(p.upfront.charges).map((ch) => `${ch.name} (${arr(ch.variants).map((v) => `${v.label}: ${describeCalc(v.calc, p)}`).join(' | ')})`).join('; ')}`;
        })
        .join('\n\n')}`,
    );
  }
  for (const c of haveJ) {
    ctx.exportMd.push(`# Home-loan journeys: ${COUNTRY_NAMES[c]}\n\n${arr(journeysBy[c].journeys).map((j) => `## ${j.title}\n${j.plain} (${j.typicalDuration})\n${arr(j.stages).map((s, i) => `${i + 1}. ${s.title}: ${s.what}`).join('\n')}`).join('\n\n')}`);
  }
  ctx.lendingHave = have;
  ctx.lendingJourneyCount = jCount;
}
