import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { self: {} };
vm.runInNewContext(fs.readFileSync(path.join(here, '../src/assets/js/lending-engine.js'), 'utf8'), sandbox);
const L = sandbox.self.PGLending;
const params = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/params-demo.json'), 'utf8'));
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('annuity payment repays the principal exactly', () => {
  const pay = L.annuityPayment(400000, 0.035, 300);
  const r = 0.035 / 12;
  let bal = 400000;
  for (let i = 0; i < 300; i++) bal = bal * (1 + r) - pay;
  near(bal, 0, 0.01);
  near(pay, 2002.49, 0.01);
});

test('principalFromPayment inverts annuityPayment', () => {
  const pay = L.annuityPayment(650000, 0.0425, 360);
  near(L.principalFromPayment(pay, 0.0425, 360), 650000, 0.01);
  near(L.principalFromPayment(1000, 0, 100), 100000, 1e-6);
});

test('single-phase schedule: principal sums to the loan and interest matches n*payment - P', () => {
  const s = L.amortize({ principal: 500000, years: 25, phases: [{ years: null, rate: 0.03 }] });
  const principal = s.rows.reduce((a, r) => a + r.principal, 0);
  near(principal, 500000, 0.05);
  near(s.rows[s.rows.length - 1].balance, 0, 0.01);
  const pay = L.annuityPayment(500000, 0.03, 300);
  near(s.totalInterest, pay * 300 - 500000, 0.5);
  assert.equal(s.months, 300);
});

test('equal-principal interest equals r*P*(n+1)/2 with a falling instalment', () => {
  const s = L.amortize({ principal: 240000, years: 20, method: 'equal-principal', phases: [{ years: null, rate: 0.09 }] });
  near(s.totalInterest, (0.09 / 12) * 240000 * (240 + 1) / 2, 0.5);
  assert.ok(s.rows[0].payment > s.rows[239].payment);
});

test('instalment is re-set when the rate changes after the fixed phase', () => {
  const s = L.amortize({ principal: 600000, years: 30, phases: [{ years: 2, rate: 0.02 }, { years: null, rate: 0.04 }] });
  const bal24 = s.rows[23].balance;
  near(s.rows[24].payment, L.annuityPayment(bal24, 0.04, 360 - 24), 0.01);
  assert.equal(s.phasePayments.length, 2);
});

test('extra monthly payments shorten the loan and cut interest', () => {
  const a = L.amortize({ principal: 500000, years: 25, phases: [{ years: null, rate: 0.035 }] });
  const b = L.amortize({ principal: 500000, years: 25, phases: [{ years: null, rate: 0.035 }], extraMonthly: 500 });
  assert.ok(b.months < a.months);
  assert.ok(b.totalInterest < a.totalInterest);
  near(b.rows[b.rows.length - 1].balance, 0, 0.01);
});

test('a flat rate is far lower than the effective rate it implies', () => {
  const eff = L.flatToEffective(100000, 0.03, 5);
  assert.ok(eff > 0.055 && eff < 0.062, `effective ${eff}`);
});

test('progressive duty on S$1,000,000 with the demo bands is S$24,600', () => {
  const bands = params.upfront.charges.find((c) => c.id === 'bsd').variants[0].calc.bands;
  near(L.progressive(1000000, bands), 24600, 0.01);
  near(L.progressive(180000, bands), 1800, 0.01);
  near(L.progressive(1500000, bands), 24600 + 20000, 0.01);
});

test('when-selectors match on tags, residency, ranges and flags', () => {
  const ctx = { propertyTypes: ['private', 'apartment', 'resale'], residency: 'citizen', loanCount: 0, propertiesOwned: 1, age: 40, price: 900000, firstHome: false };
  assert.ok(L.matches({ propertyTypes: ['private'] }, ctx));
  assert.ok(!L.matches({ propertyTypes: ['public'] }, ctx));
  assert.ok(L.matches({ propertyTypes: ['any'], residency: ['any'] }, ctx));
  assert.ok(L.matches({ propertiesOwned: { min: 1, max: 1 } }, ctx));
  assert.ok(!L.matches({ propertiesOwned: { min: 2, max: null } }, ctx));
  assert.ok(!L.matches({ firstHome: true }, ctx));
  assert.ok(L.matches({ buyerAge: { min: 21, max: 65 } }, ctx));
});

test('home tags: different kinds must all match, tags of one kind are alternatives', () => {
  const resale = { propertyTypes: ['private', 'apartment', 'resale'] };
  const offplan = { propertyTypes: ['private', 'apartment', 'offplan'] };
  const hdbResale = { propertyTypes: ['public', 'resale'] };
  const hdbNew = { propertyTypes: ['public', 'new'] };
  assert.ok(!L.matches({ propertyTypes: ['private', 'offplan'] }, resale));
  assert.ok(L.matches({ propertyTypes: ['private', 'offplan'] }, offplan));
  assert.ok(L.matches({ propertyTypes: ['landed', 'apartment'] }, resale), 'landed or apartment');
  assert.ok(L.matches({ propertyTypes: ['new', 'offplan'] }, offplan), 'new or off-plan');
  assert.ok(L.matches({ propertyTypes: ['public', 'resale'] }, hdbResale));
  assert.ok(!L.matches({ propertyTypes: ['public', 'resale'] }, hdbNew));
  assert.ok(L.matches({ propertyTypes: ['public'] }, hdbNew));
  assert.ok(!L.matches({ propertyTypes: ['public', 'resale'] }, resale));
});

test('lenderTypes narrows a rule to some loan products; free text is ignored', () => {
  const bank = { propertyTypes: ['public'], lenderType: 'bank' };
  const hdb = { propertyTypes: ['public'], lenderType: 'housing-finance' };
  assert.ok(L.matches({ lenderTypes: ['bank'] }, bank));
  assert.ok(!L.matches({ lenderTypes: ['bank'] }, hdb));
  assert.ok(L.matches({ lenderTypes: ['bank', 'housing-finance'] }, hdb));
  assert.ok(L.matches({ lenderTypes: 'GHB (state bank)' }, bank), 'free text is display only');
  assert.ok(L.matches({ lenderTypes: ['Banks'] }, hdb), 'unknown vocabulary is not enforced');
  assert.ok(L.matches({ lenderTypes: ['bank'] }, { propertyTypes: ['public'] }), 'no product, no filter');
});

test('deposits are part of the price, not an extra cost', () => {
  const p = { upfront: { charges: [
    { id: 'dep', name: 'Deposit', kind: 'deposit', payer: 'buyer', base: 'price', variants: [{ label: 'all', when: {}, calc: { type: 'flat', rate: 0.2 } }] },
    { id: 'legal', name: 'Legal', kind: 'fee', payer: 'buyer', base: 'fixed', variants: [{ label: 'all', when: {}, calc: { type: 'fixed', amount: 2000 } }] },
  ] } };
  const u = L.plan({ rates: { products: [{ id: 'x', phases: [{ years: null, rateType: 'fixed', rate: 0.03 }] }] }, ltv: { tiers: [{ appliesWhen: {}, maxLtv: 0.8 }] }, upfront: p.upfront }, { price: 500000, savings: 500000, incomeFixed: 20000, age: 35, tenureYears: 25 }).costs;
  near(u.totalBuyer, 2000, 0.001);
  const dep = u.items.find((i) => i.id === 'dep');
  assert.equal(dep.counts, false);
  assert.equal(dep.partOfPrice, true);
  near(dep.amount, 100000, 0.001);
});

test('plan: LTV binds for a private home and TDSR binds when income is low', () => {
  const base = { propertyTypes: ['private', 'apartment'], residency: 'citizen', price: 800000, savings: 400000, incomeFixed: 14000, monthlyDebt: 500, age: 35, tenureYears: 25 };
  const rich = L.plan(params, base, { productId: 'fixed2' });
  near(rich.loanAllowed, 600000, 0.5);
  assert.equal(rich.binding, 'ltv');
  const poor = L.plan(params, { ...base, incomeFixed: 6000 }, { productId: 'fixed2' });
  assert.equal(poor.binding, 'tdsr');
  const room = 0.55 * 6000 - 500;
  near(poor.ruleCap, L.principalFromPayment(room, 0.04, 300), 0.5);
  assert.ok(poor.loan <= poor.loanAllowed + 1e-6);
});

test('plan: public homes use MSR (housing payment only) and stress rate floor applies', () => {
  const p = L.plan(params, { propertyTypes: ['public', 'resale'], residency: 'citizen', price: 500000, savings: 200000, incomeFixed: 8000, monthlyDebt: 1200, age: 33, tenureYears: 25 }, { productId: 'float' });
  const msr = p.rules.find((r) => r.id === 'msr');
  assert.ok(msr && msr.testRate >= 0.04);
  near(msr.roomPerMonth, 0.3 * 8000, 1e-6);
  const tdsr = p.rules.find((r) => r.id === 'tdsr');
  near(tdsr.roomPerMonth, 0.55 * 8000 - 1200, 1e-6);
});

test('plan: tenure is capped by age and by the stretch limit; stretching lowers LTV', () => {
  const old = L.plan(params, { propertyTypes: ['private'], residency: 'citizen', price: 800000, savings: 400000, incomeFixed: 15000, age: 50, tenureYears: 30 }, {});
  assert.equal(old.tenure.years, 15);
  assert.ok(old.tenure.limitedByAge);
  const stretched = L.plan(params, { propertyTypes: ['private'], residency: 'citizen', price: 800000, savings: 400000, incomeFixed: 15000, age: 30, tenureYears: 35 }, {});
  assert.ok(stretched.tenure.stretched);
  assert.equal(stretched.ltv.maxLtv, 0.55);
});

test('upfront costs: foreigner ABSD, first variant wins, seller charges excluded, caps and mins apply', () => {
  const c = L.normalise({ propertyTypes: ['private'], residency: 'foreigner', price: 1000000, savings: 0 });
  const u = L.upfrontCosts(params, c, 500000);
  const by = Object.fromEntries(u.items.map((i) => [i.id, i]));
  near(by.absd.amount, 600000, 0.01);
  near(by.bsd.amount, 24600, 0.01);
  near(by.legal.amount, 3000, 0.01);
  near(by['mortgage-fee'].amount, 500, 0.01);
  assert.equal(by.agent.counts, false);
  near(u.totalBuyer, 600000 + 24600 + 3000 + 500, 0.01);
  near(u.totalLow, 600000 + 24600 + 2500 + 500, 0.01);
});

test('max affordable price spends the savings and respects LTV', () => {
  const input = { propertyTypes: ['private'], residency: 'citizen', savings: 300000, incomeFixed: 16000, monthlyDebt: 0, age: 34, tenureYears: 25 };
  const r = L.maxAffordablePrice(params, input, { productId: 'fixed2' });
  assert.ok(r.price > 0);
  assert.ok(r.plan.cashGap < 1, `gap ${r.plan.cashGap}`);
  const higher = L.plan(params, { ...input, price: r.price * 1.05 }, { productId: 'fixed2' });
  assert.ok(higher.cashGap > 0 || higher.loan < higher.price * 0.75 - 1 || !higher.withinLimits);
});

test('floating phases follow the benchmark and stress shifts them', () => {
  const prod = params.rates.products[0];
  const base = L.productPhases(params, prod, 0);
  near(base[1].rate, 0.015 + 0.0055, 1e-9);
  const shocked = L.productPhases(params, prod, 0.02);
  near(shocked[0].rate, 0.026, 1e-9);
  near(shocked[1].rate, 0.015 + 0.0055 + 0.02, 1e-9);
});

test('refinance: break-even months = net costs / monthly saving', () => {
  const r = L.refinance({ balance: 500000, remainingYears: 20, currentRate: 0.04, newRate: 0.03, switchingCosts: 2500, penalty: 0, cashback: 500 });
  near(r.monthlySaving, L.annuityPayment(500000, 0.04, 240) - L.annuityPayment(500000, 0.03, 240), 1e-6);
  near(r.breakEvenMonths, 2000 / r.monthlySaving, 1e-6);
  assert.ok(r.lifetimeSaving > 0);
  const none = L.refinance({ balance: 500000, remainingYears: 20, currentRate: 0.03, newRate: 0.035, switchingCosts: 1000 });
  assert.equal(none.breakEvenMonths, Infinity);
});

test('home types: public housing is split into new and resale only when the data tells them apart', () => {
  const split = { upfront: { charges: [{ variants: [{ when: { propertyTypes: ['public', 'resale'] } }, { when: { propertyTypes: ['private'] } }] }] } };
  const flat = { upfront: { charges: [{ variants: [{ when: { propertyTypes: ['public'] } }, { when: { propertyTypes: ['private'] } }] }] } };
  const none = { upfront: { charges: [{ variants: [{ when: { propertyTypes: ['private'] } }] }] } };
  const ids = (p) => L.homeTypesFor(p).map((h) => h.id);
  assert.ok(ids(split).includes('public-resale') && ids(split).includes('public-new') && !ids(split).includes('public'));
  assert.ok(ids(flat).includes('public') && !ids(flat).includes('public-resale'));
  assert.ok(!ids(none).includes('public') && !ids(none).includes('public-resale'));
  assert.ok(!ids(flat).includes('land'));
  const withLand = { upfront: { charges: [{ variants: [{ when: { propertyTypes: ['land'] } }] }] } };
  assert.ok(ids(withLand).includes('land'));
});

test('home types: persona preset tags map to the closest home type', () => {
  const split = { upfront: { charges: [{ variants: [{ when: { propertyTypes: ['public', 'resale'] } }] }] } };
  assert.equal(L.homeFromTags(split, ['public', 'resale']), 'public-resale');
  assert.equal(L.homeFromTags(split, ['public', 'new']), 'public-new');
  assert.equal(L.homeFromTags(split, ['private', 'apartment', 'resale']), 'apartment-resale');
  assert.equal(L.homeFromTags(split, ['private', 'apartment', 'new']), 'apartment-new');
  assert.equal(L.homeFromTags(split, ['private', 'apartment', 'new', 'offplan']), 'apartment-offplan');
  assert.equal(L.homeFromTags(split, ['private', 'landed', 'new']), 'landed-new');
  assert.equal(JSON.stringify(L.homeTags('apartment-offplan')), JSON.stringify(['private', 'apartment', 'offplan']));
});

test('product eligibility: appliesWhen filters the loan packages offered', () => {
  const p = { rates: { products: [
    { id: 'state', lenderType: 'housing-finance', appliesWhen: { propertyTypes: ['public'], residency: ['citizen'] }, phases: [] },
    { id: 'bank', lenderType: 'bank', phases: [] },
  ] } };
  const ids = (input) => L.eligibleProducts(p, input).map((x) => x.id);
  assert.deepEqual(ids({ propertyTypes: ['public', 'resale'], residency: 'citizen' }), ['state', 'bank']);
  assert.deepEqual(ids({ propertyTypes: ['private', 'apartment', 'resale'], residency: 'citizen' }), ['bank']);
  assert.deepEqual(ids({ propertyTypes: ['public', 'resale'], residency: 'foreigner' }), ['bank']);
});

test('eligibility: matching rules come back strictest first and only not-allowed blocks the plan', () => {
  const params = {
    rates: { products: [{ id: 'x', phases: [{ years: null, rateType: 'fixed', rate: 0.03 }] }] },
    ltv: { tiers: [{ appliesWhen: {}, maxLtv: 0.8 }] },
    eligibility: [
      { id: 'floor', appliesWhen: { propertyTypes: ['private'], residency: ['foreigner'], price: { min: 0, max: 1000000 } }, status: 'restricted', title: 'Minimum price', plain: 'x' },
      { id: 'ban', appliesWhen: { propertyTypes: ['public'], residency: ['foreigner'] }, status: 'not-allowed', title: 'No public housing', plain: 'x' },
      { id: 'cap', appliesWhen: { propertyTypes: ['public'] }, status: 'conditions', title: 'Income cap', plain: 'x' },
    ],
  };
  const base = { price: 500000, savings: 300000, incomeFixed: 20000, age: 35, tenureYears: 25 };
  const pub = L.plan(params, { ...base, propertyTypes: ['public', 'resale'], residency: 'foreigner' }, {});
  assert.equal(pub.blocked, true);
  assert.equal(Array.from(pub.eligibility, (e) => e.id).join(','), 'ban,cap', 'strictest first');
  const citizen = L.plan(params, { ...base, propertyTypes: ['public', 'resale'], residency: 'citizen' }, {});
  assert.equal(citizen.blocked, false);
  assert.equal(Array.from(citizen.eligibility, (e) => e.id).join(','), 'cap');
  const priv = L.plan(params, { ...base, propertyTypes: ['private', 'apartment', 'resale'], residency: 'foreigner' }, {});
  assert.equal(priv.blocked, false);
  assert.equal(Array.from(priv.eligibility, (e) => e.id).join(','), 'floor');
  const dear = L.plan(params, { ...base, price: 2000000, propertyTypes: ['private', 'apartment', 'resale'], residency: 'foreigner' }, {});
  assert.equal(dear.eligibility.length, 0, 'price range keeps the floor rule from matching');
});

test('age limit: a hard cap shortens the loan, a soft cap ("reduces-ltv") keeps the length and lowers the LTV tier', () => {
  const mk = (effect) => ({
    rates: { products: [{ id: 'x', phases: [{ years: null, rateType: 'fixed', rate: 0.03 }] }] },
    ltv: { tiers: [{ appliesWhen: {}, maxLtv: 0.75, reducedLtv: { value: 0.55, when: 'past age 65' } }] },
    tenure: { rules: [{ appliesWhen: {}, maxYears: 30, maxYearsStretch: 35, maxAgeAtMaturity: 65, ...(effect ? { ageLimitEffect: effect } : {}) }] },
  });
  const buyer = { propertyTypes: ['private', 'apartment', 'resale'], price: 1000000, savings: 1000000, incomeFixed: 50000, age: 54, tenureYears: 20 };
  const hard = L.plan(mk(null), buyer, {});
  assert.equal(hard.tenure.years, 11, '65 - 54 = 11 years when the cap is hard');
  assert.equal(hard.tenure.limitedByAge, true);
  assert.equal(hard.ltv.maxLtv, 0.75);
  const soft = L.plan(mk('reduces-ltv'), buyer, {});
  assert.equal(soft.tenure.years, 20, 'the loan keeps the requested length');
  assert.equal(soft.tenure.pastAge, true);
  assert.equal(soft.tenure.limitedByAge, false);
  assert.equal(soft.ltv.maxLtv, 0.55);
  assert.equal(soft.ltv.reducedBy, 'age');
  const young = L.plan(mk('reduces-ltv'), { ...buyer, age: 35 }, {});
  assert.equal(young.ltv.maxLtv, 0.75, 'ends before 65: no reduction');
  const stretched = L.plan(mk('reduces-ltv'), { ...buyer, age: 35, tenureYears: 33 }, {});
  assert.equal(stretched.ltv.maxLtv, 0.55);
  assert.equal(stretched.ltv.reducedBy, 'length');
});

test('optional charges are listed with their range but never added to the required total', () => {
  const params = {
    rates: { products: [{ id: 'x', phases: [{ years: null, rateType: 'fixed', rate: 0.03 }] }] },
    ltv: { tiers: [{ appliesWhen: {}, maxLtv: 0.8 }] },
    upfront: { charges: [
      { id: 'duty', name: 'Duty', kind: 'tax', payer: 'buyer', base: 'price', variants: [{ label: 'all', when: {}, calc: { type: 'flat', rate: 0.01 } }] },
      { id: 'cover', name: 'Optional insurance', kind: 'insurance', payer: 'buyer', optional: true, base: 'fixed', variants: [{ label: 'all', when: {}, calc: { type: 'range', low: 1000, high: 5000, unit: 'amount' } }] },
      { id: 'seller', name: 'Seller tax', kind: 'tax', payer: 'seller', optional: true, base: 'price', variants: [{ label: 'all', when: {}, calc: { type: 'flat', rate: 0.1 } }] },
    ] },
  };
  const c = L.plan(params, { price: 500000, savings: 500000, incomeFixed: 20000, age: 35, tenureYears: 25 }, {}).costs;
  near(c.totalBuyer, 5000, 0.001);
  near(c.optionalLow, 1000, 0.001);
  near(c.optionalHigh, 5000, 0.001);
  const cover = c.items.find((i) => i.id === 'cover');
  assert.equal(cover.counts, false);
  assert.equal(cover.optional, true);
  assert.equal(c.items.find((i) => i.id === 'seller').optional, false, 'seller-paid charges are not the buyer\'s optional extras');
});

test('age limit already passed: no loan, binding limit is age, allowed years never negative', () => {
  const params = {
    rates: { products: [{ id: 'x', phases: [{ years: null, rateType: 'fixed', rate: 0.05 }] }] },
    ltv: { tiers: [{ appliesWhen: {}, maxLtv: 0.8 }] },
    tenure: { rules: [{ appliesWhen: {}, maxYears: 25, maxYearsStretch: 30, maxAgeAtMaturity: 55 }] },
  };
  const r = L.plan(params, { price: 500000, savings: 500000, incomeFixed: 20000, age: 58, tenureYears: 20 }, {});
  assert.equal(r.tenure.allowedYears, 0);
  assert.equal(r.tenure.blockedByAge, true);
  assert.equal(r.loanAllowed, 0);
  assert.equal(r.binding, 'age');
  const ok = L.plan(params, { price: 500000, savings: 500000, incomeFixed: 20000, age: 40, tenureYears: 20 }, {});
  assert.equal(ok.tenure.blockedByAge, false);
  assert.ok(ok.loanAllowed > 0);
});

