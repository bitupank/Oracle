// Validates the lending data files that drive the calculators, journey explorer and tracker.
//   node tools/check-lending.mjs                      -> checks every data/lending-*.json
//   node tools/check-lending.mjs data/lending-params-SG.json data/lending-journeys-SG.json
// Exit code 1 when any error is found. Warnings never fail the run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COUNTRIES = ['SG', 'MY', 'TH', 'VN', 'ID'];
const PROPERTY_TYPES = ['any', 'public', 'private', 'landed', 'apartment', 'new', 'resale', 'offplan', 'land'];
const RESIDENCY = ['any', 'citizen', 'pr', 'foreigner'];
const PURPOSE = ['any', 'owner-occupied', 'investment'];
const WHEN_KEYS = ['propertyTypes', 'residency', 'loanCount', 'propertiesOwned', 'price', 'loanAmount', 'buyerAge', 'firstHome', 'purpose', 'lenderTypes'];
const LENDER_TYPES = ['bank', 'state-bank', 'housing-finance', 'developer-financing', 'finance-company', 'digital-bank', 'islamic-bank'];
const ELIGIBILITY_STATUS = ['not-allowed', 'approval-needed', 'restricted', 'conditions'];
const BASIS = ['law', 'regulator-rule', 'government-scheme', 'bank-practice'];
const CALC_TYPES = ['progressive', 'flat', 'fixed', 'range'];
const CHARGE_KINDS = ['tax', 'fee', 'insurance', 'deposit', 'other'];
const CHARGE_BASE = ['price', 'loan', 'greater-of-price-and-valuation', 'valuation', 'fixed'];
const STRUCTURES = ['fixed', 'floating', 'hybrid', 'subsidised', 'islamic'];
const PHASES = ['prepare', 'apply', 'approve', 'legal', 'complete', 'after', 'refinance', 'exit'];
const SCENARIOS = ['first-time-buyer', 'upgrader', 'investor', 'foreign-buyer', 'refinance', 'off-plan', 'public-housing', 'self-employed', 'seller-with-loan', 'second-home', 'other'];
const METHODS = ['annuity', 'equal-principal', 'interest-only', 'flat-rate'];

let errors = 0;
let warnings = 0;
const err = (file, p, msg) => {
  errors++;
  console.log(`  ERROR ${p}: ${msg}`);
};
const warn = (file, p, msg) => {
  warnings++;
  console.log(`  warn  ${p}: ${msg}`);
};

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isArr = (v) => Array.isArray(v);

function source(file, p, s, required = true) {
  if (s === undefined || s === null) {
    if (required) err(file, p, 'missing source {title, publisher, url, date}');
    return;
  }
  if (typeof s !== 'object') return err(file, p, 'source must be an object');
  for (const k of ['title', 'publisher', 'url', 'date']) if (!isStr(s[k])) err(file, `${p}.${k}`, 'required non-empty string');
  if (isStr(s.url) && !/^https?:\/\/[^\s]+\.[^\s]+/.test(s.url)) err(file, `${p}.url`, `not a valid http(s) URL: ${s.url}`);
}

function range(file, p, r, intOnly = false) {
  if (r === undefined) return;
  if (!r || typeof r !== 'object') return err(file, p, 'expected {min, max}');
  for (const k of ['min', 'max']) if (r[k] !== null && r[k] !== undefined && !isNum(r[k])) err(file, `${p}.${k}`, 'must be a number or null');
  if (isNum(r.min) && isNum(r.max) && r.min > r.max) err(file, p, 'min is greater than max');
  if (intOnly) for (const k of ['min', 'max']) if (isNum(r[k]) && !Number.isInteger(r[k])) err(file, `${p}.${k}`, 'must be an integer');
}

function when(file, p, w) {
  if (w === undefined) return;
  if (!w || typeof w !== 'object' || isArr(w)) return err(file, p, 'when must be an object');
  for (const k of Object.keys(w)) if (!WHEN_KEYS.includes(k)) err(file, `${p}.${k}`, `unknown key; allowed: ${WHEN_KEYS.join(', ')}`);
  if (w.propertyTypes !== undefined) {
    if (!isArr(w.propertyTypes)) err(file, `${p}.propertyTypes`, 'must be an array');
    else for (const v of w.propertyTypes) if (!PROPERTY_TYPES.includes(v)) err(file, `${p}.propertyTypes`, `"${v}" not in ${PROPERTY_TYPES.join('|')}`);
  }
  if (w.residency !== undefined) {
    if (!isArr(w.residency)) err(file, `${p}.residency`, 'must be an array');
    else for (const v of w.residency) if (!RESIDENCY.includes(v)) err(file, `${p}.residency`, `"${v}" not in ${RESIDENCY.join('|')}`);
  }
  if (w.purpose !== undefined && !(isArr(w.purpose) && w.purpose.every((v) => PURPOSE.includes(v)))) err(file, `${p}.purpose`, `array of ${PURPOSE.join('|')}`);
  for (const k of ['loanCount', 'propertiesOwned']) range(file, `${p}.${k}`, w[k], true);
  for (const k of ['price', 'loanAmount', 'buyerAge']) range(file, `${p}.${k}`, w[k]);
  if (w.firstHome !== undefined && typeof w.firstHome !== 'boolean') err(file, `${p}.firstHome`, 'must be true or false');
  if (w.lenderTypes !== undefined) {
    if (!isArr(w.lenderTypes)) err(file, `${p}.lenderTypes`, `must be an array of ${LENDER_TYPES.join('|')}`);
    else for (const v of w.lenderTypes) if (!LENDER_TYPES.includes(v)) warn(file, `${p}.lenderTypes`, `"${v}" is not in ${LENDER_TYPES.join('|')}; free text is NOT enforced by the calculators`);
  }
}

function ratio(file, p, v, max = 1) {
  if (v === null || v === undefined) return;
  if (!isNum(v)) return err(file, p, 'must be a number (decimal ratio, e.g. 0.75 for 75%)');
  if (v < 0 || v > max) err(file, p, `${v} is outside 0..${max}; ratios are decimals (0.75 = 75%)`);
}

function calc(file, p, c) {
  if (!c || typeof c !== 'object') return err(file, p, 'calc must be an object');
  if (!CALC_TYPES.includes(c.type)) return err(file, `${p}.type`, `must be one of ${CALC_TYPES.join('|')}`);
  if (c.type === 'progressive') {
    if (!isArr(c.bands) || !c.bands.length) return err(file, `${p}.bands`, 'progressive needs a non-empty bands array');
    let prev = 0;
    c.bands.forEach((b, i) => {
      if (!isNum(b.rate)) err(file, `${p}.bands[${i}].rate`, 'must be a number');
      else ratio(file, `${p}.bands[${i}].rate`, b.rate, 1.5);
      if (b.upTo === null) {
        if (i !== c.bands.length - 1) err(file, `${p}.bands[${i}].upTo`, 'null (no upper limit) is only allowed in the last band');
      } else if (!isNum(b.upTo)) err(file, `${p}.bands[${i}].upTo`, 'must be a number or null');
      else {
        if (b.upTo <= prev) err(file, `${p}.bands[${i}].upTo`, 'bands must ascend; upTo is the cumulative upper limit of the band');
        prev = b.upTo;
      }
    });
    if (c.bands[c.bands.length - 1].upTo !== null) warn(file, `${p}.bands`, 'last band should have upTo: null');
  } else if (c.type === 'flat') {
    ratio(file, `${p}.rate`, c.rate, 1.5);
    if (!isNum(c.rate)) err(file, `${p}.rate`, 'flat needs a numeric rate');
  } else if (c.type === 'fixed') {
    if (!isNum(c.amount)) err(file, `${p}.amount`, 'fixed needs a numeric amount');
  } else if (c.type === 'range') {
    if (!(isNum(c.low) && isNum(c.high))) err(file, p, 'range needs numeric low and high');
    else if (c.low > c.high) err(file, p, 'low is greater than high');
    if (!['rate', 'amount'].includes(c.unit)) err(file, `${p}.unit`, 'range needs unit "rate" (share of base) or "amount"');
  }
  for (const k of ['cap', 'min', 'deduct']) if (c[k] !== undefined && c[k] !== null && !isNum(c[k])) err(file, `${p}.${k}`, 'must be a number');
}

function checkParams(file, d) {
  if (!COUNTRIES.includes(d.country)) err(file, 'country', `must be one of ${COUNTRIES.join('|')}`);
  if (!/^\d{4}-\d{2}$/.test(d.asOf || '')) err(file, 'asOf', 'must be YYYY-MM');
  for (const k of ['currency', 'currencySymbol', 'headline']) if (!isStr(d[k])) err(file, k, 'required non-empty string');

  const rp = d.repayment;
  if (!rp) err(file, 'repayment', 'required');
  else {
    if (!METHODS.includes(rp.defaultMethod)) err(file, 'repayment.defaultMethod', `one of ${METHODS.join('|')}`);
    if (!isArr(rp.methodsOffered) || !rp.methodsOffered.length || !rp.methodsOffered.every((m) => METHODS.includes(m))) err(file, 'repayment.methodsOffered', `array of ${METHODS.join('|')}`);
    for (const k of ['interestCalc', 'paymentFrequency']) if (!isStr(rp[k])) err(file, `repayment.${k}`, 'required non-empty string');
  }

  const aff = d.affordability;
  if (!aff || !isArr(aff.rules) || !aff.rules.length) err(file, 'affordability.rules', 'at least one rule required (use basis "bank-practice" when the cap is lender policy)');
  else {
    const ids = new Set();
    aff.rules.forEach((r, i) => {
      const p = `affordability.rules[${i}]`;
      if (!isStr(r.id)) err(file, `${p}.id`, 'required');
      else if (ids.has(r.id)) err(file, `${p}.id`, `duplicate id ${r.id}`);
      else ids.add(r.id);
      for (const k of ['name', 'plain', 'numerator', 'denominator']) if (!isStr(r[k])) err(file, `${p}.${k}`, 'required non-empty string');
      if (!BASIS.includes(r.basis)) err(file, `${p}.basis`, `one of ${BASIS.join('|')}`);
      if (typeof r.includesOtherDebts !== 'boolean') err(file, `${p}.includesOtherDebts`, 'required true/false: true when the numerator counts ALL the borrower\'s debt payments (TDSR, DSR, DTI); false when it counts only the housing-loan payment (MSR)');
      ratio(file, `${p}.limit`, r.limit);
      if (!isNum(r.limit)) err(file, `${p}.limit`, 'required number');
      ratio(file, `${p}.stressRate`, r.stressRate, 0.5);
      ratio(file, `${p}.typicalStressRate`, r.typicalStressRate, 0.5);
      if (r.stressRate === undefined && r.typicalStressRate === undefined) warn(file, `${p}`, 'give stressRate (rule) or typicalStressRate (lender practice), or null for both if none');
      when(file, `${p}.appliesWhen`, r.appliesWhen);
      if (r.incomeRecognition) for (const [k, v] of Object.entries(r.incomeRecognition)) if (k !== 'note') ratio(file, `${p}.incomeRecognition.${k}`, v);
      source(file, `${p}.source`, r.source);
    });
  }
  if (!isStr(aff && aff.incomeDefinition)) err(file, 'affordability.incomeDefinition', 'required (gross | net of statutory deductions | other, explained)');

  const ltv = d.ltv;
  if (!ltv || !isArr(ltv.tiers) || !ltv.tiers.length) err(file, 'ltv.tiers', 'at least one tier required');
  else {
    if (!isStr(ltv.basis)) err(file, 'ltv.basis', 'required (price | valuation | lower of price and valuation)');
    const ids = new Set();
    ltv.tiers.forEach((t, i) => {
      const p = `ltv.tiers[${i}]`;
      if (!isStr(t.id)) err(file, `${p}.id`, 'required');
      else if (ids.has(t.id)) err(file, `${p}.id`, `duplicate id ${t.id}`);
      else ids.add(t.id);
      if (!isStr(t.label)) err(file, `${p}.label`, 'required');
      if (!isNum(t.maxLtv)) err(file, `${p}.maxLtv`, 'required number');
      ratio(file, `${p}.maxLtv`, t.maxLtv);
      ratio(file, `${p}.minCash`, t.minCash);
      if (t.reducedLtv) {
        ratio(file, `${p}.reducedLtv.value`, t.reducedLtv.value);
        if (!isStr(t.reducedLtv.when)) err(file, `${p}.reducedLtv.when`, 'required');
      }
      if (!BASIS.includes(t.basis)) err(file, `${p}.basis`, `one of ${BASIS.join('|')}`);
      when(file, `${p}.appliesWhen`, t.appliesWhen);
      source(file, `${p}.source`, t.source);
    });
  }

  const ten = d.tenure;
  if (!ten || !isArr(ten.rules) || !ten.rules.length) err(file, 'tenure.rules', 'at least one rule required');
  else
    ten.rules.forEach((r, i) => {
      const p = `tenure.rules[${i}]`;
      if (!isStr(r.id)) err(file, `${p}.id`, 'required');
      if (!isStr(r.label)) err(file, `${p}.label`, 'required');
      if (!isNum(r.maxYears)) err(file, `${p}.maxYears`, 'required number');
      for (const k of ['maxYearsStretch', 'maxAgeAtMaturity', 'minAge']) if (r[k] !== undefined && r[k] !== null && !isNum(r[k])) err(file, `${p}.${k}`, 'must be a number or null');
      if (r.ageLimitEffect !== undefined && !['hard', 'reduces-ltv'].includes(r.ageLimitEffect)) err(file, `${p}.ageLimitEffect`, 'one of hard | reduces-ltv');
      if (r.ageLimitEffect === 'reduces-ltv' && !isNum(r.maxAgeAtMaturity)) err(file, `${p}.ageLimitEffect`, 'reduces-ltv needs maxAgeAtMaturity');
      if (!BASIS.includes(r.basis)) err(file, `${p}.basis`, `one of ${BASIS.join('|')}`);
      when(file, `${p}.appliesWhen`, r.appliesWhen);
      source(file, `${p}.source`, r.source);
    });

  const rates = d.rates;
  if (!rates) err(file, 'rates', 'required');
  else {
    if (!isArr(rates.benchmarks) || !rates.benchmarks.length) err(file, 'rates.benchmarks', 'at least one benchmark (policy or reference rate) required');
    else
      rates.benchmarks.forEach((b, i) => {
        const p = `rates.benchmarks[${i}]`;
        for (const k of ['id', 'name', 'plain', 'unit', 'asOf']) if (!isStr(b[k])) err(file, `${p}.${k}`, 'required');
        if (b.latest !== null && !isNum(b.latest)) err(file, `${p}.latest`, 'number in percent (e.g. 1.65) or null if not found');
        source(file, `${p}.source`, b.source);
      });
    const benchIds = new Set((rates.benchmarks || []).map((b) => b.id));
    if (!isArr(rates.products) || !rates.products.length) err(file, 'rates.products', 'at least three indicative products required');
    else {
      if (rates.products.length < 3) warn(file, 'rates.products', 'fewer than 3 products');
      rates.products.forEach((pr, i) => {
        const p = `rates.products[${i}]`;
        for (const k of ['id', 'label', 'lenderType', 'asOf']) if (!isStr(pr[k])) err(file, `${p}.${k}`, 'required');
        if (isStr(pr.lenderType) && !LENDER_TYPES.includes(pr.lenderType)) warn(file, `${p}.lenderType`, `"${pr.lenderType}" is not one of ${LENDER_TYPES.join('|')}; rules with lenderTypes cannot tell this product's lender apart`);
        when(file, `${p}.appliesWhen`, pr.appliesWhen);
        if (!STRUCTURES.includes(pr.structure)) err(file, `${p}.structure`, `one of ${STRUCTURES.join('|')}`);
        if (!isArr(pr.phases) || !pr.phases.length) err(file, `${p}.phases`, 'required (years, rateType, rate or benchmark+spread)');
        else
          pr.phases.forEach((ph, j) => {
            const q = `${p}.phases[${j}]`;
            if (ph.years !== null && !isNum(ph.years)) err(file, `${q}.years`, 'number of years, or null for "until maturity"');
            if (!['fixed', 'floating'].includes(ph.rateType)) err(file, `${q}.rateType`, 'fixed or floating');
            if (ph.rateType === 'fixed') {
              if (!isNum(ph.rate)) err(file, `${q}.rate`, 'fixed phases need a numeric annual rate (decimal)');
              else ratio(file, `${q}.rate`, ph.rate, 0.5);
            } else {
              if (!isStr(ph.benchmark)) err(file, `${q}.benchmark`, 'floating phases need a benchmark id from rates.benchmarks (or "bank-board-rate")');
              else if (ph.benchmark !== 'bank-board-rate' && !benchIds.has(ph.benchmark)) err(file, `${q}.benchmark`, `"${ph.benchmark}" is not in rates.benchmarks`);
              if (!isNum(ph.spread)) err(file, `${q}.spread`, 'floating phases need a numeric spread (decimal, e.g. 0.005)');
              else if (ph.spread < -0.2 || ph.spread > 0.2) err(file, `${q}.spread`, `${ph.spread} is outside -0.2..0.2; spreads are decimals (0.005 = 0.5 points) and may be negative for "benchmark minus" products`);
              if (isNum(ph.rate)) ratio(file, `${q}.rate`, ph.rate, 0.5);
            }
          });
        source(file, `${p}.source`, pr.source);
      });
    }
  }

  // Optional but expected: who may buy what (foreigner bans, price floors, approvals), shown next to the calculator results.
  if (d.eligibility === undefined || (isArr(d.eligibility) && d.eligibility.length === 0)) {
    warn(file, 'eligibility', 'missing: add who-may-buy-what rules (foreign buyers, citizens only, land, minimum prices, approvals)');
  } else if (!isArr(d.eligibility)) err(file, 'eligibility', 'must be an array');
  else {
    const seen = new Set();
    d.eligibility.forEach((e, i) => {
      const p = `eligibility[${i}]`;
      if (!isStr(e.id)) err(file, `${p}.id`, 'required');
      else if (seen.has(e.id)) err(file, `${p}.id`, `duplicate id ${e.id}`);
      else seen.add(e.id);
      when(file, `${p}.appliesWhen`, e.appliesWhen);
      if (!ELIGIBILITY_STATUS.includes(e.status)) err(file, `${p}.status`, `one of ${ELIGIBILITY_STATUS.join('|')}`);
      for (const k of ['title', 'plain']) if (!isStr(e[k])) err(file, `${p}.${k}`, 'required');
      if (!BASIS.includes(e.basis)) err(file, `${p}.basis`, `one of ${BASIS.join('|')}`);
      source(file, `${p}.source`, e.source);
    });
  }

  const up = d.upfront;
  if (!up || !isArr(up.charges) || up.charges.length < 3) err(file, 'upfront.charges', 'at least three charges required (taxes, legal/registration fees, valuation, insurance, bank fees)');
  else {
    const ids = new Set();
    up.charges.forEach((c, i) => {
      const p = `upfront.charges[${i}]`;
      if (!isStr(c.id)) err(file, `${p}.id`, 'required');
      else if (ids.has(c.id)) err(file, `${p}.id`, `duplicate id ${c.id}`);
      else ids.add(c.id);
      for (const k of ['name', 'plain', 'whenDue']) if (!isStr(c[k])) err(file, `${p}.${k}`, 'required');
      if (!CHARGE_KINDS.includes(c.kind)) err(file, `${p}.kind`, `one of ${CHARGE_KINDS.join('|')}`);
      if (!['buyer', 'seller', 'either', 'lender'].includes(c.payer)) err(file, `${p}.payer`, 'buyer | seller | either | lender');
      if (c.optional !== undefined && typeof c.optional !== 'boolean') err(file, `${p}.optional`, 'must be true or false');
      if (c.optional !== true && c.payer !== 'seller' && /\boptional\b/i.test(`${c.name} ${(c.variants || []).map((v) => v.label).join(' ')}`)) warn(file, `${p}.optional`, `"${c.id}" is described as optional: set "optional": true so it is listed but not added to the required total`);
      if (!CHARGE_BASE.includes(c.base)) err(file, `${p}.base`, `one of ${CHARGE_BASE.join('|')}`);
      if (!isArr(c.variants) || !c.variants.length) err(file, `${p}.variants`, 'at least one variant (use when:{} for "applies to everyone")');
      else
        c.variants.forEach((v, j) => {
          if (!isStr(v.label)) err(file, `${p}.variants[${j}].label`, 'required');
          when(file, `${p}.variants[${j}].when`, v.when);
          calc(file, `${p}.variants[${j}].calc`, v.calc);
        });
      source(file, `${p}.source`, c.source);
    });
  }

  if (!isArr(d.recurring)) err(file, 'recurring', 'array required (property tax, insurance renewals, maintenance charges, ...)');
  else d.recurring.forEach((r, i) => {
    for (const k of ['id', 'name', 'plain']) if (!isStr(r[k])) err(file, `recurring[${i}].${k}`, 'required');
    source(file, `recurring[${i}].source`, r.source);
  });

  const rf = d.refinancing;
  if (!rf) err(file, 'refinancing', 'required');
  else for (const k of ['typicalLockIn', 'typicalPenalty', 'switchingCostsPlain', 'breakEvenNote']) if (!isStr(rf[k])) err(file, `refinancing.${k}`, 'required');

  const fb = d.foreignBorrowers;
  if (!fb) err(file, 'foreignBorrowers', 'required');
  else {
    if (!['yes', 'limited', 'rarely', 'no'].includes(fb.canBorrowLocally)) err(file, 'foreignBorrowers.canBorrowLocally', 'yes | limited | rarely | no');
    if (!isStr(fb.rules)) err(file, 'foreignBorrowers.rules', 'required');
    ratio(file, 'foreignBorrowers.maxLtv', fb.maxLtv);
    source(file, 'foreignBorrowers.source', fb.source);
  }

  for (const [key, min] of [['schemes', 1], ['lenders', 5], ['bureaus', 1], ['regulators', 2], ['complaints', 1]]) {
    if (!isArr(d[key]) || d[key].length < min) err(file, key, `array with at least ${min} item(s) required`);
    else
      d[key].forEach((it, i) => {
        if (!isStr(it.name) && !isStr(it.body)) err(file, `${key}[${i}].name`, 'required');
        if (key === 'schemes') {
          for (const k of ['id', 'plain', 'forWhom', 'terms']) if (!isStr(it[k])) err(file, `${key}[${i}].${k}`, 'required');
          source(file, `${key}[${i}].source`, it.source);
        }
        if (key === 'lenders' && !isStr(it.type)) err(file, `${key}[${i}].type`, 'required');
        if (key === 'lenders') source(file, `${key}[${i}].source`, it.source);
        if (key === 'regulators' || key === 'complaints') if (!isStr(it.url) || !/^https?:\/\//.test(it.url)) err(file, `${key}[${i}].url`, 'required http(s) URL');
      });
  }
  if (!isArr(d.calculatorNotes)) err(file, 'calculatorNotes', 'array required (may be empty)');
  if (!isArr(d.knownGaps)) err(file, 'knownGaps', 'array required (may be empty)');
}

function checkJourneys(file, d) {
  if (!COUNTRIES.includes(d.country)) err(file, 'country', `must be one of ${COUNTRIES.join('|')}`);
  if (!/^\d{4}-\d{2}$/.test(d.asOf || '')) err(file, 'asOf', 'must be YYYY-MM');
  if (!isArr(d.journeys) || d.journeys.length < 5) return err(file, 'journeys', 'at least five journeys required');
  const jids = new Set();
  d.journeys.forEach((j, ji) => {
    const jp = `journeys[${ji}]`;
    if (!isStr(j.id)) err(file, `${jp}.id`, 'required');
    else if (jids.has(j.id)) err(file, `${jp}.id`, `duplicate id ${j.id}`);
    else jids.add(j.id);
    for (const k of ['title', 'plain', 'typicalDuration']) if (!isStr(j[k])) err(file, `${jp}.${k}`, 'required');
    if (!SCENARIOS.includes(j.scenario)) err(file, `${jp}.scenario`, `one of ${SCENARIOS.join('|')}`);
    if (j.personaIds !== undefined && !(isArr(j.personaIds) && j.personaIds.every(isStr))) err(file, `${jp}.personaIds`, 'array of persona ids');
    if (!isArr(j.stages) || j.stages.length < 6) err(file, `${jp}.stages`, 'at least six stages required');
    else {
      const sids = new Set();
      let lastStart = -1;
      j.stages.forEach((s, si) => {
        const p = `${jp}.stages[${si}]`;
        if (!isStr(s.id)) err(file, `${p}.id`, 'required');
        else if (sids.has(s.id)) err(file, `${p}.id`, `duplicate stage id ${s.id}`);
        else sids.add(s.id);
        if (!PHASES.includes(s.phase)) err(file, `${p}.phase`, `one of ${PHASES.join('|')}`);
        for (const k of ['title', 'what']) if (!isStr(s[k])) err(file, `${p}.${k}`, 'required');
        if (!Number.isInteger(s.startDay) || s.startDay < 0) err(file, `${p}.startDay`, 'integer >= 0 (typical day offset from the start of the journey)');
        else {
          if (s.startDay < lastStart) warn(file, `${p}.startDay`, 'stages should be ordered by startDay');
          lastStart = s.startDay;
        }
        if (!(isArr(s.durationDays) && s.durationDays.length === 2 && s.durationDays.every(Number.isInteger) && s.durationDays[0] >= 0 && s.durationDays[0] <= s.durationDays[1])) err(file, `${p}.durationDays`, '[minDays, maxDays] integers');
        for (const k of ['who', 'buyerActions', 'documents', 'outputs', 'costs', 'risks']) if (!isArr(s[k]) || !s[k].every(isStr)) err(file, `${p}.${k}`, 'array of strings (may be empty)');
        if (!isArr(s.who) || !s.who.length) err(file, `${p}.who`, 'at least one actor');
        if (!isArr(s.legal)) err(file, `${p}.legal`, 'array required (may be empty when no rule applies)');
        else s.legal.forEach((l, li) => {
          if (!isStr(l.point)) err(file, `${p}.legal[${li}].point`, 'required');
          if (!isStr(l.ref)) err(file, `${p}.legal[${li}].ref`, 'required (statute, notice or guideline name)');
          if (!isStr(l.sourceUrl) || !/^https?:\/\//.test(l.sourceUrl)) err(file, `${p}.legal[${li}].sourceUrl`, 'required http(s) URL');
        });
        if (!isArr(s.deadlines)) err(file, `${p}.deadlines`, 'array required (may be empty)');
        else s.deadlines.forEach((dl, di) => {
          if (!isStr(dl.label) || !isStr(dl.rule)) err(file, `${p}.deadlines[${di}]`, 'label and rule required');
          if (dl.days !== undefined && dl.days !== null && !isNum(dl.days)) err(file, `${p}.deadlines[${di}].days`, 'number or null');
        });
        if (!isArr(s.track) || !s.track.length) err(file, `${p}.track`, 'at least one tracked event required');
        else s.track.forEach((t, ti) => {
          if (!isStr(t.event)) err(file, `${p}.track[${ti}].event`, 'required');
          if (!isArr(t.statuses) || t.statuses.length < 2 || !t.statuses.every(isStr)) err(file, `${p}.track[${ti}].statuses`, 'at least two status strings');
        });
        if (!isStr(s.toolOpportunity)) err(file, `${p}.toolOpportunity`, 'required (an opinion, phrased as such)');
        if (!isArr(s.sources) || !s.sources.length) err(file, `${p}.sources`, 'at least one source per stage');
        else s.sources.forEach((src, k) => source(file, `${p}.sources[${k}]`, src));
      });
      if (!j.stages.some((s) => s.phase === 'complete')) warn(file, `${jp}.stages`, 'no stage with phase "complete"');
    }
    if (!isArr(j.afterCompletion) || j.afterCompletion.length < 4) err(file, `${jp}.afterCompletion`, 'at least four after-completion items required (payments, rate resets, insurance, refinancing windows, statements...)');
    else j.afterCompletion.forEach((a, ai) => {
      for (const k of ['id', 'title', 'cadence', 'what', 'track']) if (!isStr(a[k])) err(file, `${jp}.afterCompletion[${ai}].${k}`, 'required');
    });
  });
}

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(path.join(ROOT, 'data')).filter((f) => /^lending-(params|journeys)-[A-Z]{2}\.json$/.test(f)).map((f) => path.join('data', f));

if (!files.length) {
  console.log('No lending data files yet.');
  process.exit(0);
}

for (const f of files) {
  const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
  console.log(path.relative(ROOT, abs));
  let d;
  try {
    d = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    err(f, '(file)', `invalid JSON: ${e.message}`);
    continue;
  }
  const base = path.basename(abs);
  if (/^lending-params-/.test(base)) checkParams(f, d);
  else if (/^lending-journeys-/.test(base)) checkJourneys(f, d);
  else warn(f, '(file)', 'unrecognised file name; expected lending-params-XX.json or lending-journeys-XX.json');
  const m = base.match(/-([A-Z]{2})\.json$/);
  if (m && d.country !== m[1]) err(f, 'country', `file name says ${m[1]} but country is ${d.country}`);
}
console.log(`\n${errors} error(s), ${warnings} warning(s).`);
process.exit(errors ? 1 : 0);
