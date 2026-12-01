// Lending infographics. They are built from the same rule files and the same calculation engine as the calculators,
// so a chart can never disagree with the tools. Each builder returns null when the data it needs is missing.
import { C, SERIES, FONT_HEAD, makePoster, stackedBars, hbars, textLines, wrap, esc, fmtNum } from '../lib/svg.mjs';
import { loadLendingEngine } from '../lib/lending-node.mjs';

const COUNTRIES = ['SG', 'MY', 'TH', 'VN', 'ID'];
const NAMES = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia' };
const COLOR = { SG: SERIES[0], MY: SERIES[1], TH: SERIES[2], VN: SERIES[3], ID: SERIES[4] };
const arr = (v) => (Array.isArray(v) ? v : []);

const params = (ctx) => {
  const P = (ctx.data && ctx.data.lendingParams) || {};
  return COUNTRIES.filter((c) => P[c] && P[c].rates).map((c) => ({ cc: c, p: P[c] }));
};

// A typical private resale apartment in each country, in local currency. Used only to express costs as a share of price.
const PRICE = { SG: 1200000, MY: 600000, TH: 3500000, VN: 3500000000, ID: 800000000 };
const SYMBOL = { SG: 'S$', MY: 'RM', TH: 'THB ', VN: 'VND ', ID: 'Rp ' };
function short(cc, n) {
  if (n >= 1e9) return `${SYMBOL[cc]}${fmtNum(n / 1e9, 1).replace(/\.0$/, '')}bn`;
  if (n >= 1e6) return `${SYMBOL[cc]}${fmtNum(n / 1e6, 1).replace(/\.0$/, '')}m`;
  return `${SYMBOL[cc]}${fmtNum(n / 1e3, 0)}k`;
}

// The buyer used for every country comparison: a citizen buying a first home, private resale apartment, bank loan.
function standardPlan(L, p, cc, extra = {}) {
  const price = PRICE[cc];
  const input = { propertyTypes: L.homeTags('apartment-resale'), residency: 'citizen', price, savings: price, incomeFixed: price / 50, monthlyDebt: 0, age: 35, tenureYears: 25, purpose: 'owner-occupied', loanCount: 0, propertiesOwned: 0, ...extra };
  const banks = L.eligibleProducts(p, input).filter((x) => x.lenderType !== 'housing-finance' && x.lenderType !== 'developer-financing');
  const productId = (banks[0] || L.eligibleProducts(p, input)[0] || {}).id;
  return L.plan(p, input, { productId });
}

// ---------- 1. Longer loan, lower payment, more interest ----------
export function loanTermTradeOff() {
  const L = loadLendingEngine();
  const principal = 500000;
  const rate = 0.035;
  const terms = [15, 20, 25, 30, 35];
  const rows = terms.map((y) => {
    const pay = L.annuityPayment(principal, rate, y * 12);
    return { y, pay, interest: pay * y * 12 - principal };
  });
  const base = rows.find((r) => r.y === 25);
  const long = rows.find((r) => r.y === 35);
  const W = 1200;
  const H = 560;
  const svg = makePoster({ id: 'loan-term-trade-off', w: W, h: H, title: 'A longer loan lowers the payment and raises the total cost', subtitle: `The same loan of 500,000 at 3.5% a year, repaid over different lengths with equal monthly payments.`, source: 'Worked example from the Oracle calculator engine. Amounts are in any currency; the pattern holds everywhere. Illustrative, not an offer.' }, (top) => {
    let b = '';
    const colW = 520;
    b += `<text x="48" y="${top + 22}" font-size="17" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Monthly payment</text>`;
    b += hbars({ x: 40, y: top + 36, w: colW, items: rows.map((r) => ({ label: `${r.y} years`, value: r.pay, color: r.y === 25 ? C.red : C.navy })), rowH: 46, labelW: 90, digits: 0, max: 4200 });
    b += `<text x="${48 + colW + 60}" y="${top + 22}" font-size="17" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Total interest over the loan</text>`;
    b += hbars({ x: 40 + colW + 60, y: top + 36, w: colW, items: rows.map((r) => ({ label: `${r.y} years`, value: r.interest, color: r.y === 25 ? C.red : C.orange })), rowH: 46, labelW: 90, digits: 0, max: 420000 });
    const cut = Math.round((1 - long.pay / base.pay) * 100);
    const more = Math.round((long.interest / base.interest - 1) * 100);
    const y0 = top + 36 + rows.length * 46 + 28;
    b += `<rect x="48" y="${y0}" width="${W - 96}" height="64" rx="14" fill="${C.redLightest}"/>`;
    b += textLines(wrap(`Stretching from 25 to 35 years cuts the monthly payment by about ${cut}% (from ${fmtNum(base.pay, 0)} to ${fmtNum(long.pay, 0)}), but the total interest rises by about ${more}% (from ${fmtNum(base.interest, 0)} to ${fmtNum(long.interest, 0)}). A shorter loan costs more each month and far less overall.`, W - 140, 15), 68, y0 + 26, { size: 15, fill: C.redDark, lh: 1.35 });
    return b;
  });
  return { slug: 'loan-term-trade-off', title: 'Loan length: payment versus total cost', blurb: 'The same loan over 15 to 35 years.', svg, caption: 'Equal monthly payments (an annuity). Real loans add fees and may change rate over time; see how mortgages work.' };
}

// ---------- 2. Where each payment goes ----------
export function paymentSplit() {
  const L = loadLendingEngine();
  const sched = L.amortize({ principal: 500000, years: 25, phases: [{ years: null, rate: 0.035, floating: false }], method: 'annuity' });
  const ys = L.yearlySummary(sched.rows);
  const pick = [1, 5, 10, 15, 20, 25];
  const W = 1200;
  const H = 670;
  const svg = makePoster({ id: 'payment-split', w: W, h: H, title: 'Early payments are mostly interest', subtitle: 'Where a year of payments goes on a 25-year loan of 500,000 at 3.5%: interest to the lender, or repaying the loan itself.', source: 'Worked example from the Oracle calculator engine. Illustrative, not an offer.' }, (top) => {
    const x = 40;
    const w = W - 80;
    const h = 380;
    let b = stackedBars({ x, y: top, w, h, max: 36000, ticks: 6, categories: pick.map((y) => `Year ${y}`), series: [{ name: 'Interest', color: C.red, values: pick.map((y) => ys[y - 1].interest) }, { name: 'Repaying the loan', color: C.navy, values: pick.map((y) => ys[y - 1].principal) }], digits: 0, showTotals: false, unit: 'per year' });
    const left = 54;
    const pw = w - left - 10;
    const slot = pw / pick.length;
    pick.forEach((y, i) => {
      const s = ys[y - 1];
      const share = Math.round((s.interest / (s.interest + s.principal)) * 100);
      b += `<text x="${(x + left + slot * i + slot / 2).toFixed(1)}" y="${top + h + 22}" font-size="14" font-weight="700" fill="${C.red}" text-anchor="middle" font-family="${FONT_HEAD}">${share}% interest</text>`;
    });
    const first = ys[0];
    const share1 = Math.round((first.interest / (first.interest + first.principal)) * 100);
    b += textLines(wrap(`In year 1, ${share1}% of what you pay is interest. The share falls every year as the balance shrinks. This is why paying extra early, or choosing a shorter loan, saves so much.`, W - 100, 14.5), 48, top + h + 54, { size: 14.5, fill: C.ink2, lh: 1.35 });
    return b;
  });
  return { slug: 'payment-split', title: 'Where each payment goes', blurb: 'Interest versus repaying the loan, year by year.', svg, caption: 'Equal monthly payments at a fixed rate. Banks that use a falling-payment (equal principal) schedule show a different pattern.' };
}

// ---------- 3. What it costs to buy ----------
export function upfrontCostsByCountry(ctx) {
  const L = loadLendingEngine();
  const list = params(ctx);
  if (list.length < 2) return null;
  const rows = list.map(({ cc, p }) => {
    const r = standardPlan(L, p, cc);
    const price = PRICE[cc];
    const sum = (kinds) => r.costs.items.filter((i) => i.counts && kinds.includes(i.kind)).reduce((s, i) => s + i.amount, 0);
    return { cc, price, tax: (sum(['tax']) / price) * 100, fee: (sum(['fee']) / price) * 100, ins: (sum(['insurance']) / price) * 100, other: (sum(['other']) / price) * 100, loanPct: Math.round((r.loan / price) * 100) };
  });
  const W = 1200;
  const H = 700;
  const svg = makePoster({ id: 'upfront-costs-by-country', w: W, h: H, title: 'What it costs to buy, on top of the price', subtitle: 'Taxes, fees and insurance a buyer must pay, as a share of the price. A citizen buying a first home, a private resale apartment, with a bank loan.', source: `Worked from each country's rule file in the Oracle calculators. Typical prices: ${rows.map((r) => `${r.cc} ${short(r.cc, r.price)}`).join(', ')}. Excludes deposits (part of the price), optional extras and taxes the seller pays.` }, (top) => {
    let b = stackedBars({ x: 40, y: top, w: W - 80, h: 420, categories: rows.map((r) => NAMES[r.cc]), series: [{ name: 'Taxes and duties', color: C.red, values: rows.map((r) => r.tax) }, { name: 'Legal, registration, bank and valuation fees', color: C.navy, values: rows.map((r) => r.fee) }, { name: 'Insurance', color: C.orange, values: rows.map((r) => r.ins) }, { name: 'Other', color: C.muted2, values: rows.map((r) => r.other) }], digits: 1, unit: '% of price', labelMin: 0.05 });
    b += textLines(wrap('Some governments cut fees for a period (for example Thailand until June 2027), and rates depend on the buyer and the home. Use the calculators for a specific purchase.', W - 100, 14), 48, top + 466, { size: 14, fill: C.muted, lh: 1.35 });
    return b;
  });
  return { slug: 'upfront-costs-by-country', title: 'What it costs to buy, by country', blurb: 'Taxes, fees and insurance as a share of the price.', svg, caption: 'Illustrative scenario computed from the rule files; not a quote. Rules and reduced rates change often.' };
}

// ---------- 4. Lending limits at a glance ----------
// Headline limits for the standard buyer, shared by the chart and the lending hub cards so they cannot disagree.
function limitsRow(L, cc, p) {
  const r = standardPlan(L, p, cc);
  const dti = r.rules.filter((x) => x.includesOtherDebts).map((x) => x.limit);
  const limit = dti.length ? Math.max(...dti) : r.rules.length ? Math.max(...r.rules.map((x) => x.limit)) : null;
  const prod = r.product;
  return { cc, ltv: r.ltv.maxLtv === null ? null : r.ltv.maxLtv * 100, limit: limit === null ? null : limit * 100, years: r.tenure.allowedYears > 0 ? Math.round(r.tenure.allowedYears) : null, rate: r.firstRate ? r.firstRate * 100 : null, prod };
}

export function standardLimits(ctx) {
  const L = loadLendingEngine();
  const out = {};
  for (const { cc, p } of params(ctx)) out[cc] = limitsRow(L, cc, p);
  return out;
}

export function lendingLimits(ctx) {
  const L = loadLendingEngine();
  const list = params(ctx);
  if (list.length < 2) return null;
  const rows = list.map(({ cc, p }) => limitsRow(L, cc, p));
  const panels = [
    ['Highest loan-to-value, first home loan (%)', rows.map((r) => ({ label: r.cc, value: r.ltv, color: COLOR[r.cc] })), 0],
    ['Debt-service limit (% of income, all debts)', rows.map((r) => ({ label: r.cc, value: r.limit, color: COLOR[r.cc] })), 0],
    ['Longest loan for a buyer aged 35 (years)', rows.map((r) => ({ label: r.cc, value: r.years, color: COLOR[r.cc] })), 0],
    ['Example first-period rate (% a year)', rows.map((r) => ({ label: r.cc, value: r.rate, color: COLOR[r.cc] })), 2],
  ];
  const W = 1300;
  const H = 760;
  const svg = makePoster({ id: 'lending-limits', w: W, h: H, title: 'Lending limits at a glance', subtitle: 'Four numbers that shape what a buyer can borrow, for the same kind of buyer in each country. SG Singapore, MY Malaysia, TH Thailand, VN Vietnam, ID Indonesia.', source: 'From each country\u2019s rule file, for a citizen aged 35 buying a first private resale apartment with a bank loan. Debt-service limit: the highest ratio counting all debts. Loan-to-value is the ceiling, not what banks usually lend. Rates are example packages, not averages.' }, (top) => {
    let b = '';
    panels.forEach(([label, items, digits], i) => {
      const x = 40 + (i % 2) * 620;
      const y = top + 12 + Math.floor(i / 2) * 290;
      b += `<text x="${x + 6}" y="${y + 6}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(label)}</text>` + hbars({ x, y: y + 22, w: 580, items, rowH: 44, labelW: 44, digits, fixed: digits > 0 });
    });
    return b;
  });
  return { slug: 'lending-limits', title: 'Lending limits at a glance', blurb: 'Loan-to-value, debt-service limit, loan length and example rate.', svg, caption: 'Limits come from law, regulators, government schemes and bank practice; the calculators label which. "n/a" means the rule file sets no such limit.' };
}

// ---------- 5. How long the journey takes ----------
export function journeyLength(ctx) {
  const J = (ctx.data && ctx.data.lendingJourneys) || {};
  const rowsBy = [];
  const end = (j, k) => Math.max(...arr(j.stages).filter((s) => !['after', 'exit'].includes(s.phase)).map((s) => (s.startDay || 0) + (Array.isArray(s.durationDays) ? (s.durationDays[k] !== undefined ? s.durationDays[k] : s.durationDays[0]) : Number(s.durationDays) || 0)));
  for (const cc of COUNTRIES) {
    const js = arr(J[cc] && J[cc].journeys);
    if (!js.length) continue;
    const spans = (scenario) => js.filter((j) => j.scenario === scenario && arr(j.stages).length).map((j) => ({ j, lo: end(j, 0), hi: end(j, 1) })).filter((x) => Number.isFinite(x.lo) && x.hi > 0).sort((a, b) => a.hi - b.hi)[0];
    const buy = spans('first-time-buyer');
    const refi = spans('refinance');
    if (buy) rowsBy.push({ cc, kind: 'First-time buyer', ...buy });
    if (refi) rowsBy.push({ cc, kind: 'Refinance', ...refi });
  }
  if (rowsBy.length < 4) return null;
  const maxDays = Math.max(...rowsBy.map((r) => r.hi));
  const step = maxDays > 250 ? 60 : maxDays > 120 ? 30 : 14;
  const axisMax = Math.ceil(maxDays / step) * step;
  const rowH = 46;
  const W = 1300;
  const H = 230 + rowsBy.length * rowH + 40;
  const svg = makePoster({ id: 'journey-length', w: W, h: H, title: 'How long does it take?', subtitle: 'Days from the first affordability check to completion (keys or transfer), for a first-time buyer of a completed home with a bank loan, and for refinancing an existing loan. The solid bar is the shorter case; the faded part is the extra time in a slower case.', source: 'Worked from each country\u2019s journey file in the Oracle (stage start days and durations). Typical ranges, not promises; new-build waits and state-scheme queues can be much longer.' }, (top) => {
    const x0 = 250;
    const x1 = W - 330;
    const X = (d) => x0 + (d / axisMax) * (x1 - x0);
    let b = '';
    for (let d = 0; d <= axisMax; d += step) {
      b += `<line x1="${X(d)}" x2="${X(d)}" y1="${top + 6}" y2="${top + 6 + rowsBy.length * rowH}" stroke="${C.line}"/><text x="${X(d)}" y="${top + 6 + rowsBy.length * rowH + 20}" font-size="12" fill="${C.muted}" text-anchor="middle">${d}</text>`;
    }
    b += `<text x="${x1}" y="${top + 6 + rowsBy.length * rowH + 40}" font-size="12" fill="${C.muted}" text-anchor="end">days</text>`;
    rowsBy.forEach((r, i) => {
      const y = top + 6 + i * rowH;
      const col = r.kind === 'Refinance' ? C.muted2 : COLOR[r.cc];
      b += `<text x="${x0 - 14}" y="${y + rowH / 2 - 3}" font-size="14" font-weight="600" fill="${C.ink}" text-anchor="end">${esc(NAMES[r.cc])}</text><text x="${x0 - 14}" y="${y + rowH / 2 + 13}" font-size="12" fill="${C.muted}" text-anchor="end">${esc(r.kind)}</text>`;
      b += `<rect x="${X(0)}" y="${y + 11}" width="${x1 - x0}" height="${rowH - 22}" rx="7" fill="${C.grey}"/>`;
      b += `<rect x="${X(0)}" y="${y + 11}" width="${Math.max(4, X(r.lo) - X(0)).toFixed(1)}" height="${rowH - 22}" rx="7" fill="${col}"/>`;
      if (r.hi > r.lo) b += `<rect x="${X(r.lo).toFixed(1)}" y="${y + 11}" width="${(X(r.hi) - X(r.lo)).toFixed(1)}" height="${rowH - 22}" rx="0" fill="${col}" fill-opacity="0.38"/>`;
      const label = r.hi > r.lo ? `${r.lo} to ${r.hi} days` : `${r.hi} days`;
      b += `<text x="${(X(r.hi) + 10).toFixed(1)}" y="${y + rowH / 2 + 4}" font-size="13" font-weight="600" fill="${C.ink}">${label} <tspan fill="${C.muted}" font-weight="400">(about ${Math.max(1, Math.round(r.hi / 7))} weeks)</tspan></text>`;
    });
    return b;
  });
  return { slug: 'journey-length', title: 'How long the journey takes', blurb: 'Days from first check to completion, by country.', svg, caption: 'Each row is one journey from the Journey explorer; open it to see every stage, document and deadline.' };
}
