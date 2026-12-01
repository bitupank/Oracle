/* PropertyGuru Oracle: mortgage engine. Pure functions, no DOM. Browser: window.PGLending. Tests load it with node:vm. */
(function (root, factory) {
  root.PGLending = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function num(v, d) {
    var n = Number(v);
    return isFinite(n) ? n : d === undefined ? 0 : d;
  }
  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }
  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  /* ---------- Core mortgage maths ---------- */

  function annuityPayment(principal, annualRate, months) {
    if (principal <= 0 || months <= 0) return 0;
    var r = annualRate / 12;
    if (Math.abs(r) < 1e-12) return principal / months;
    return (principal * r) / (1 - Math.pow(1 + r, -months));
  }

  function principalFromPayment(payment, annualRate, months) {
    if (payment <= 0 || months <= 0) return 0;
    var r = annualRate / 12;
    if (Math.abs(r) < 1e-12) return payment * months;
    return (payment * (1 - Math.pow(1 + r, -months))) / r;
  }

  // Annual rate that makes a level monthly payment repay the principal (used to turn a flat rate into an effective rate).
  function rateFromPayment(principal, payment, months) {
    if (principal <= 0 || months <= 0 || payment * months <= principal) return 0;
    var lo = 0;
    var hi = 1;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (annuityPayment(principal, mid, months) > payment) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  }

  function flatToEffective(principal, flatRate, years) {
    var months = Math.round(years * 12);
    var payment = (principal + principal * flatRate * years) / months;
    return rateFromPayment(principal, payment, months);
  }

  // phases: [{ years: number|null, rate: annual decimal }]; null years runs to the end of the loan.
  function layoutPhases(phases, totalMonths) {
    var out = [];
    var start = 1;
    (phases && phases.length ? phases : [{ years: null, rate: 0 }]).forEach(function (p, i) {
      if (start > totalMonths) return;
      var len = p.years === null || p.years === undefined ? totalMonths - start + 1 : Math.round(p.years * 12);
      var end = Math.min(totalMonths, start + Math.max(1, len) - 1);
      out.push({ index: i, from: start, to: end, rate: num(p.rate) });
      start = end + 1;
    });
    if (out.length && out[out.length - 1].to < totalMonths) out[out.length - 1].to = totalMonths;
    return out;
  }

  function phaseAt(laid, month) {
    for (var i = 0; i < laid.length; i++) if (month >= laid[i].from && month <= laid[i].to) return laid[i];
    return laid[laid.length - 1];
  }

  /*
   * Month-by-month schedule. method: annuity | equal-principal | interest-only | flat-rate.
   * Extra repayments shorten the loan. Rates may change by phase; the instalment is re-set when the rate changes.
   */
  function amortize(o) {
    var P = num(o.principal);
    var years = num(o.years);
    var n = Math.round(years * 12);
    var method = o.method || 'annuity';
    var laid = layoutPhases(o.phases, n);
    var extra = num(o.extraMonthly);
    var lumps = o.lumpSums || [];
    var ioMonths = Math.round(num(o.interestOnlyYears) * 12);
    var rows = [];
    var balance = P;
    var totalInterest = 0;
    var totalPaid = 0;
    var payment = 0;
    var lastIdx = -1;
    var flatRate = laid.length ? laid[0].rate : 0;
    if (P <= 0 || n <= 0) return { months: 0, rows: rows, totalInterest: 0, totalPaid: 0, phasePayments: [], firstPayment: 0, lastPayment: 0 };
    var phasePayments = [];
    for (var m = 1; m <= n && balance > 0.005; m++) {
      var ph = phaseAt(laid, m);
      var r = (method === 'flat-rate' ? flatRate : ph.rate) / 12;
      var interest;
      var principalPart;
      var pay;
      if (method === 'flat-rate') {
        interest = (P * flatRate) / 12;
        principalPart = Math.min(balance, P / n);
        pay = interest + principalPart;
      } else if (method === 'equal-principal') {
        interest = balance * r;
        principalPart = Math.min(balance, P / n);
        pay = principalPart + interest;
      } else if (method === 'interest-only' || m <= ioMonths) {
        interest = balance * r;
        principalPart = 0;
        pay = interest;
        lastIdx = -1;
      } else {
        if (ph.index !== lastIdx) {
          payment = annuityPayment(balance, ph.rate, n - m + 1);
          lastIdx = ph.index;
        }
        interest = balance * r;
        principalPart = Math.min(balance, payment - interest);
        pay = principalPart + interest;
      }
      var extraNow = Math.min(balance - principalPart, extra);
      for (var k = 0; k < lumps.length; k++) if (lumps[k].month === m) extraNow += Math.min(balance - principalPart - extraNow, num(lumps[k].amount));
      if (extraNow < 0) extraNow = 0;
      balance = Math.max(0, balance - principalPart - extraNow);
      totalInterest += interest;
      totalPaid += pay + extraNow;
      rows.push({ m: m, payment: pay + extraNow, interest: interest, principal: principalPart + extraNow, balance: balance, rate: method === 'flat-rate' ? flatRate : ph.rate });
      var last = phasePayments[phasePayments.length - 1];
      if (!last || last.phase !== ph.index) phasePayments.push({ phase: ph.index, fromMonth: m, toMonth: m, payment: pay, rate: method === 'flat-rate' ? flatRate : ph.rate });
      else last.toMonth = m;
    }
    return { months: rows.length, rows: rows, totalInterest: totalInterest, totalPaid: totalPaid, phasePayments: phasePayments, firstPayment: rows.length ? rows[0].payment : 0, lastPayment: rows.length ? rows[rows.length - 1].payment : 0 };
  }

  function yearlySummary(rows) {
    var out = [];
    rows.forEach(function (r) {
      var y = Math.ceil(r.m / 12);
      var o = out[y - 1] || (out[y - 1] = { year: y, interest: 0, principal: 0, paid: 0, balance: 0 });
      o.interest += r.interest;
      o.principal += r.principal;
      o.paid += r.payment;
      o.balance = r.balance;
    });
    return out;
  }

  /* ---------- Rule matching ---------- */

  function inRange(v, r) {
    if (!r || v === undefined || v === null) return true;
    if (r.min !== null && r.min !== undefined && v < r.min) return false;
    if (r.max !== null && r.max !== undefined && v > r.max) return false;
    return true;
  }

  function hasAny(list, v) {
    return !list || !list.length || list.indexOf('any') >= 0 || list.indexOf(v) >= 0;
  }

  // Home tags fall into three kinds. Tags of different kinds must all be present (['private', 'offplan'] = a private off-plan
  // home); tags of the same kind are alternatives (['landed', 'apartment'] = landed or apartment).
  var TAG_KIND = { public: 'sector', private: 'sector', apartment: 'form', landed: 'form', land: 'form', 'new': 'stage', resale: 'stage', offplan: 'stage' };
  var LENDER_TYPES = ['bank', 'state-bank', 'housing-finance', 'developer-financing', 'finance-company', 'digital-bank', 'islamic-bank'];

  function tagsMatch(whenTags, tags) {
    if (!whenTags || !whenTags.length || whenTags.indexOf('any') >= 0) return true;
    var kinds = {};
    whenTags.forEach(function (t) {
      var k = TAG_KIND[t] || t;
      (kinds[k] = kinds[k] || []).push(t);
    });
    return Object.keys(kinds).every(function (k) {
      return kinds[k].some(function (t) {
        return (tags || []).indexOf(t) >= 0;
      });
    });
  }

  // lenderTypes narrows a rule to some loan products. Only values from the shared vocabulary are enforced; free text is display only.
  function lenderMatches(whenTypes, lenderType) {
    if (!Array.isArray(whenTypes) || !whenTypes.length || !lenderType || LENDER_TYPES.indexOf(lenderType) < 0) return true;
    var known = whenTypes.filter(function (t) {
      return LENDER_TYPES.indexOf(t) >= 0;
    });
    if (!known.length || known.length < whenTypes.length) return true;
    return known.indexOf(lenderType) >= 0;
  }

  function matches(when, c) {
    if (!when) return true;
    if (!tagsMatch(when.propertyTypes, c.propertyTypes)) return false;
    if (!lenderMatches(when.lenderTypes, c.lenderType)) return false;
    if (!hasAny(when.residency, c.residency)) return false;
    if (when.purpose && when.purpose.length && when.purpose.indexOf('any') < 0 && c.purpose && when.purpose.indexOf(c.purpose) < 0) return false;
    if (!inRange(c.loanCount, when.loanCount)) return false;
    if (!inRange(c.propertiesOwned, when.propertiesOwned)) return false;
    if (!inRange(c.price, when.price)) return false;
    if (!inRange(c.loanAmount, when.loanAmount)) return false;
    if (!inRange(c.age, when.buyerAge)) return false;
    if (when.firstHome !== undefined && c.firstHome !== undefined && when.firstHome !== c.firstHome) return false;
    return true;
  }

  function pickFirst(list, c, key) {
    var arr = list || [];
    for (var i = 0; i < arr.length; i++) if (matches(arr[i][key || 'appliesWhen'], c)) return arr[i];
    return null;
  }

  /* ---------- Home types and product eligibility ---------- */

  // The kinds of home the calculators can describe. A data rule's `propertyTypes` refers to these tags.
  var HOME_TYPES = [
    { id: 'public', label: 'Public or subsidised housing', tags: ['public'] },
    { id: 'public-resale', label: 'Public or subsidised housing, resale', tags: ['public', 'resale'] },
    { id: 'public-new', label: 'Public or subsidised housing, new', tags: ['public', 'new'] },
    { id: 'apartment-resale', label: 'Private apartment or condo, resale', tags: ['private', 'apartment', 'resale'] },
    { id: 'apartment-new', label: 'Private apartment or condo, new', tags: ['private', 'apartment', 'new'] },
    { id: 'apartment-offplan', label: 'Private apartment, under construction', tags: ['private', 'apartment', 'offplan'] },
    { id: 'landed-resale', label: 'Landed house, resale', tags: ['private', 'landed', 'resale'] },
    { id: 'landed-new', label: 'Landed house, new', tags: ['private', 'landed', 'new'] },
    { id: 'land', label: 'Land plot, no building yet', tags: ['private', 'land', 'resale'] },
  ];

  function homeTags(id) {
    for (var i = 0; i < HOME_TYPES.length; i++) if (HOME_TYPES[i].id === id) return HOME_TYPES[i].tags.slice();
    return ['private'];
  }

  function tagSets(node, out) {
    out = out || [];
    if (Array.isArray(node)) node.forEach(function (x) { tagSets(x, out); });
    else if (node && typeof node === 'object') {
      if (Array.isArray(node.propertyTypes)) out.push(node.propertyTypes);
      Object.keys(node).forEach(function (k) { tagSets(node[k], out); });
    }
    return out;
  }

  // Home types worth offering for a country: public housing is split into new and resale only when the data tells them apart.
  function homeTypesFor(params) {
    var sets = tagSets(params);
    var uses = function (tag) {
      return sets.some(function (s) { return s.indexOf(tag) >= 0; });
    };
    var publicSplit = sets.some(function (s) {
      return s.indexOf('public') >= 0 && (s.indexOf('resale') >= 0 || s.indexOf('new') >= 0 || s.indexOf('offplan') >= 0);
    });
    return HOME_TYPES.filter(function (h) {
      if (h.id === 'public') return uses('public') && !publicSplit;
      if (h.id === 'public-resale' || h.id === 'public-new') return publicSplit;
      if (h.id === 'land') return uses('land');
      return true;
    });
  }

  // Best home type for a set of tags (used for persona presets). Public and off-plan count for more than the other tags.
  function homeFromTags(params, tags) {
    var weight = function (t) {
      return t === 'public' || t === 'offplan' ? 3 : 2;
    };
    var best = null;
    var bestScore = -Infinity;
    homeTypesFor(params).forEach(function (h) {
      var score = 0;
      h.tags.forEach(function (t) {
        score += (tags || []).indexOf(t) >= 0 ? weight(t) : -weight(t);
      });
      (tags || []).forEach(function (t) {
        if (h.tags.indexOf(t) < 0 && (t === 'public' || t === 'offplan')) score -= weight(t);
      });
      if (score > bestScore) {
        bestScore = score;
        best = h.id;
      }
    });
    return best || 'apartment-resale';
  }

  // Loan packages that suit this buyer. A product may carry `appliesWhen` (same selectors as rules), e.g. a state housing loan.
  function eligibleProducts(params, input) {
    var c = normalise(input);
    var list = (params.rates && params.rates.products) || [];
    return list.filter(function (p) {
      return matches(p.appliesWhen, Object.assign({}, c, { lenderType: p.lenderType }));
    });
  }

  /* ---------- Who may buy what ---------- */

  var ELIG_RANK = { 'not-allowed': 0, 'approval-needed': 1, restricted: 2, conditions: 3 };

  // Rules about who may buy which home (foreigner bans, price floors, approvals). Strictest first.
  function eligibilityFor(params, input) {
    var c = normalise(input);
    var list = ((params && params.eligibility) || []).filter(function (e) {
      return matches(e.appliesWhen, c);
    });
    var rank = function (e) {
      return ELIG_RANK[e.status] === undefined ? 9 : ELIG_RANK[e.status];
    };
    return list.slice().sort(function (a, b) {
      return rank(a) - rank(b);
    });
  }

  /* ---------- Products and rates ---------- */

  function benchmarkValue(params, id) {
    var list = (params.rates && params.rates.benchmarks) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id && isNum(list[i].latest)) return list[i].latest / 100;
    return null;
  }

  // Turns an indicative product into rate phases. shift (decimal) is added to floating phases for stress tests.
  function productPhases(params, product, shift) {
    var out = [];
    var lastKnown = null;
    ((product && product.phases) || []).forEach(function (ph) {
      var rate = null;
      var floating = ph.rateType === 'floating';
      if (!floating) rate = num(ph.rate);
      else {
        var b = ph.benchmark && ph.benchmark !== 'bank-board-rate' ? benchmarkValue(params, ph.benchmark) : null;
        if (b !== null && isNum(ph.spread)) rate = b + ph.spread;
        else if (isNum(ph.rate)) rate = ph.rate;
        else if (lastKnown !== null) rate = lastKnown;
        else rate = 0.04;
        rate += num(shift);
      }
      lastKnown = rate;
      out.push({ years: ph.years === undefined ? null : ph.years, rate: Math.max(0, rate), floating: floating });
    });
    return out.length ? out : [{ years: null, rate: 0.04, floating: true }];
  }

  /* ---------- Tenure, LTV, affordability ---------- */

  function resolveTenure(params, c, desired) {
    var rule = pickFirst((params.tenure && params.tenure.rules) || [], c);
    var cap = rule && isNum(rule.maxYears) ? rule.maxYears : desired;
    var stretch = rule && isNum(rule.maxYearsStretch) ? rule.maxYearsStretch : null;
    var maxAge = rule && isNum(rule.maxAgeAtMaturity) ? rule.maxAgeAtMaturity : null;
    var ageLimit = maxAge !== null && isNum(c.age) ? maxAge - c.age : Infinity;
    // ageLimitEffect "reduces-ltv": the loan may run past the age limit, but the lower loan-to-value tier then applies.
    var softAge = !!rule && rule.ageLimitEffect === 'reduces-ltv';
    var allowed = Math.max(0, Math.min(stretch || cap, softAge ? Infinity : ageLimit));
    var years = Math.max(1, Math.min(desired, allowed));
    return {
      rule: rule,
      years: years,
      desired: desired,
      capYears: cap,
      stretchYears: stretch,
      ageLimitYears: ageLimit,
      softAge: softAge,
      pastAge: softAge && ageLimit !== Infinity && years > ageLimit,
      stretched: years > cap,
      limitedByAge: !softAge && ageLimit < Math.min(stretch || cap, desired),
      blockedByAge: !softAge && ageLimit < 1,
      allowedYears: allowed,
    };
  }

  function resolveLtv(params, c, tenure) {
    var tier = pickFirst((params.ltv && params.ltv.tiers) || [], c);
    if (!tier) return { tier: null, maxLtv: null, minCash: 0, reduced: false, reducedBy: null };
    var maxLtv = tier.maxLtv;
    var reduced = false;
    var reducedBy = null;
    if (tier.reducedLtv && tenure && (tenure.stretched || tenure.pastAge) && isNum(tier.reducedLtv.value)) {
      maxLtv = tier.reducedLtv.value;
      reduced = true;
      reducedBy = tenure.stretched ? 'length' : 'age';
    }
    return { tier: tier, maxLtv: maxLtv, minCash: num(tier.minCash), reduced: reduced, reducedBy: reducedBy };
  }

  function recognisedIncome(rule, inc) {
    var rec = rule.incomeRecognition || {};
    var f = isNum(rec.fixed) ? rec.fixed : 1;
    var v = isNum(rec.variable) ? rec.variable : 1;
    var rn = isNum(rec.rental) ? rec.rental : 1;
    return inc.fixed * f + inc.variable * v + inc.rental * rn;
  }

  function normalise(input) {
    var i = input || {};
    return {
      propertyTypes: i.propertyTypes || [],
      residency: i.residency || 'citizen',
      price: num(i.price),
      savings: num(i.savings),
      income: { fixed: num(i.incomeFixed), variable: num(i.incomeVariable), rental: num(i.incomeRental) },
      monthlyDebt: num(i.monthlyDebt),
      age: i.age === undefined || i.age === null || i.age === '' ? 35 : num(i.age),
      loanCount: num(i.loanCount),
      propertiesOwned: num(i.propertiesOwned),
      purpose: i.purpose || 'owner-occupied',
      firstHome: i.firstHome === undefined ? num(i.propertiesOwned) === 0 : !!i.firstHome,
      tenureYears: num(i.tenureYears, 25),
      method: i.method || null,
    };
  }

  function ratioChecks(params, c, tenure, loan, firstPhaseRate, payment) {
    var out = [];
    ((params.affordability && params.affordability.rules) || []).forEach(function (rule) {
      if (!matches(rule.appliesWhen, c)) return;
      var inc = recognisedIncome(rule, c.income);
      var capTotal = rule.limit * inc;
      var others = rule.includesOtherDebts === false ? 0 : c.monthlyDebt;
      var stress = isNum(rule.stressRate) ? rule.stressRate : isNum(rule.typicalStressRate) ? rule.typicalStressRate : firstPhaseRate;
      var testRate = Math.max(stress, firstPhaseRate);
      var room = Math.max(0, capTotal - others);
      var maxLoan = principalFromPayment(room, testRate, Math.round(tenure.years * 12));
      var testPayment = loan > 0 ? annuityPayment(loan, testRate, Math.round(tenure.years * 12)) : 0;
      var ratio = inc > 0 ? (others + testPayment) / inc : null;
      out.push({
        id: rule.id,
        name: rule.name,
        basis: rule.basis,
        limit: rule.limit,
        recognisedIncome: inc,
        includesOtherDebts: rule.includesOtherDebts !== false,
        otherDebts: others,
        testRate: testRate,
        usesStress: isNum(rule.stressRate) || isNum(rule.typicalStressRate),
        roomPerMonth: room,
        maxLoan: maxLoan,
        testPayment: testPayment,
        ratio: ratio,
        pass: ratio !== null && ratio <= rule.limit + 1e-9,
        rule: rule,
      });
    });
    return out;
  }

  /* ---------- Upfront costs ---------- */

  function progressive(base, bands) {
    var prev = 0;
    var total = 0;
    for (var i = 0; i < bands.length; i++) {
      var upper = bands[i].upTo === null || bands[i].upTo === undefined ? Infinity : bands[i].upTo;
      var slice = Math.min(base, upper) - prev;
      if (slice > 0) total += slice * bands[i].rate;
      prev = upper;
      if (base <= upper) break;
    }
    return total;
  }

  function baseOf(charge, price, loan) {
    switch (charge.base) {
      case 'loan':
        return loan;
      case 'fixed':
        return 0;
      default:
        return price;
    }
  }

  function evalCalc(calc, base, charge) {
    var b = Math.max(0, base - num(calc.deduct));
    var low;
    var high;
    var amount;
    if (calc.type === 'progressive') amount = progressive(b, calc.bands || []);
    else if (calc.type === 'flat') amount = b * num(calc.rate);
    else if (calc.type === 'fixed') amount = num(calc.amount);
    else if (calc.type === 'range') {
      var lo = calc.unit === 'rate' ? b * num(calc.low) : num(calc.low);
      var hi = calc.unit === 'rate' ? b * num(calc.high) : num(calc.high);
      low = lo;
      high = hi;
      amount = (lo + hi) / 2;
    } else amount = 0;
    function bound(v) {
      if (isNum(calc.cap)) v = Math.min(v, calc.cap);
      if (isNum(calc.min)) v = Math.max(v, calc.min);
      return v;
    }
    amount = bound(amount);
    if (low !== undefined) {
      low = bound(low);
      high = bound(high);
    }
    return { amount: amount, low: low === undefined ? amount : low, high: high === undefined ? amount : high };
  }

  function upfrontCosts(params, c, loan) {
    var items = [];
    var totals = { buyer: 0, low: 0, high: 0, optLow: 0, optHigh: 0 };
    var ctx = Object.assign({}, c, { loanAmount: loan });
    ((params.upfront && params.upfront.charges) || []).forEach(function (ch) {
      var variant = null;
      var variants = ch.variants || [];
      for (var i = 0; i < variants.length; i++) {
        if (matches(variants[i].when, ctx)) {
          variant = variants[i];
          break;
        }
      }
      if (!variant) return;
      var r = evalCalc(variant.calc, baseOf(ch, c.price, loan), ch);
      // Deposits are part of the price; optional charges (for example insurance the lender cannot require) are listed but not added up.
      var partOfPrice = ch.kind === 'deposit';
      var optional = ch.optional === true;
      var buyerPays = ch.payer === 'buyer' || ch.payer === 'either';
      var counts = !partOfPrice && !optional && buyerPays;
      items.push({ id: ch.id, name: ch.name, kind: ch.kind, payer: ch.payer, whenDue: ch.whenDue, plain: ch.plain, variantLabel: variant.label, amount: r.amount, low: r.low, high: r.high, counts: counts, partOfPrice: partOfPrice, optional: optional && buyerPays, charge: ch, calc: variant.calc });
      if (counts) {
        totals.buyer += r.amount;
        totals.low += r.low;
        totals.high += r.high;
      } else if (optional && buyerPays && !partOfPrice) {
        totals.optLow += r.low;
        totals.optHigh += r.high;
      }
    });
    return { items: items, totalBuyer: totals.buyer, totalLow: totals.low, totalHigh: totals.high, optionalLow: totals.optLow, optionalHigh: totals.optHigh };
  }

  /* ---------- The "plan a purchase" calculation ---------- */

  function plan(params, input, opts) {
    var o = opts || {};
    var c = normalise(input);
    var products = (params.rates && params.rates.products) || [];
    var product = null;
    for (var i = 0; i < products.length; i++) if (products[i].id === o.productId) product = products[i];
    if (!product) product = eligibleProducts(params, input)[0] || products[0] || null;
    var shift = num(o.rateShift);
    c.lenderType = product ? product.lenderType : undefined;
    var phases = o.customRate !== undefined && o.customRate !== null && o.customRate !== '' ? [{ years: null, rate: num(o.customRate) + shift, floating: true }] : productPhases(params, product, shift);
    var firstRate = phases[0].rate;
    var tenure = resolveTenure(params, c, c.tenureYears);
    var ltv = resolveLtv(params, Object.assign({}, c, { loanAmount: undefined }), tenure);
    var months = Math.round(tenure.years * 12);
    var method = c.method || (params.repayment && params.repayment.defaultMethod) || 'annuity';

    // Largest loan the ratio rules allow at this tenure and rate.
    var rules = ratioChecks(params, c, tenure, 0, firstRate, 0);
    var ruleCap = Infinity;
    var bindingRule = null;
    rules.forEach(function (r) {
      if (r.maxLoan < ruleCap) {
        ruleCap = r.maxLoan;
        bindingRule = r;
      }
    });
    var ltvCap = c.price > 0 && ltv.maxLtv !== null ? c.price * ltv.maxLtv : Infinity;

    var wanted = o.loanAmount !== undefined && o.loanAmount !== null && o.loanAmount !== '' ? num(o.loanAmount) : c.price > 0 ? Math.min(c.price * (ltv.maxLtv !== null ? ltv.maxLtv : 0.8), ruleCap === Infinity ? Infinity : ruleCap) : ruleCap === Infinity ? 0 : ruleCap;
    var loan = Math.max(0, c.price > 0 ? Math.min(wanted, c.price) : wanted);
    var loanAllowed = tenure.blockedByAge ? 0 : Math.min(ruleCap, ltvCap);

    var checks = ratioChecks(params, c, tenure, loan, firstRate, 0);
    var sched = amortize({ principal: loan, years: tenure.years, phases: phases, method: method, extraMonthly: num(o.extraMonthly), interestOnlyYears: num(o.interestOnlyYears) });
    var costs = upfrontCosts(params, Object.assign({}, c, { price: c.price }), loan);
    var downPayment = Math.max(0, c.price - loan);
    var cashNeeded = downPayment + costs.totalBuyer;
    var minCashAmount = ltv.minCash * c.price;

    var binding = 'none';
    if (tenure.blockedByAge) binding = 'age';
    else if (loanAllowed === Infinity) binding = 'none';
    else if (ruleCap <= ltvCap) binding = bindingRule ? bindingRule.id : 'rules';
    else binding = 'ltv';

    var eligibility = eligibilityFor(params, input);

    return {
      input: c,
      eligibility: eligibility,
      blocked: eligibility.some(function (e) { return e.status === 'not-allowed'; }),
      product: product,
      phases: phases,
      firstRate: firstRate,
      tenure: tenure,
      method: method,
      ltv: ltv,
      rules: checks,
      ruleCap: ruleCap,
      ltvCap: ltvCap,
      loanAllowed: loanAllowed,
      binding: binding,
      bindingRule: bindingRule,
      loan: loan,
      withinLimits: loan <= loanAllowed + 1e-6 && checks.every(function (r) { return r.pass; }),
      schedule: sched,
      costs: costs,
      downPayment: downPayment,
      minCashAmount: minCashAmount,
      cashNeeded: cashNeeded,
      cashGap: Math.max(0, cashNeeded - c.savings),
      loanToValue: c.price > 0 ? loan / c.price : null,
      months: months,
    };
  }

  // Highest price the household could pay, given income rules, LTV and savings (search over price).
  function maxAffordablePrice(params, input, opts) {
    var o = opts || {};
    var base = plan(params, Object.assign({}, input, { price: 0 }), o);
    var cap = base.ruleCap === Infinity ? 0 : base.ruleCap;
    var c = normalise(input);
    var lo = 0;
    var hi = Math.max(1, (c.savings + cap) * 2.5);
    for (var i = 0; i < 70; i++) {
      var mid = (lo + hi) / 2;
      var p = plan(params, Object.assign({}, input, { price: mid }), Object.assign({}, o, { loanAmount: null }));
      var loan = Math.min(p.loanAllowed === Infinity ? 0 : p.loanAllowed, mid);
      var costs = upfrontCosts(params, Object.assign({}, c, { price: mid }), loan);
      var need = mid - loan + costs.totalBuyer;
      if (need <= c.savings && loan >= 0) lo = mid;
      else hi = mid;
    }
    var best = plan(params, Object.assign({}, input, { price: lo }), Object.assign({}, o, { loanAmount: null }));
    return { price: lo, plan: best };
  }

  function tenureTable(params, input, opts, years) {
    return (years || [10, 15, 20, 25, 30, 35]).map(function (y) {
      var p = plan(params, Object.assign({}, input, { tenureYears: y }), opts);
      return { years: y, allowed: y <= p.tenure.allowedYears + 1e-9, payment: p.schedule.firstPayment, interest: p.schedule.totalInterest, loan: p.loan };
    });
  }

  /* ---------- Refinancing ---------- */

  function refinance(o) {
    var months = Math.max(1, Math.round(num(o.remainingYears) * 12));
    var bal = num(o.balance);
    var cur = annuityPayment(bal, num(o.currentRate), months);
    var nu = annuityPayment(bal, num(o.newRate), months);
    var costs = num(o.switchingCosts) + num(o.penalty) - num(o.cashback);
    var saving = cur - nu;
    var breakEven = saving > 0 ? Math.max(0, costs) / saving : Infinity;
    return {
      currentPayment: cur,
      newPayment: nu,
      monthlySaving: saving,
      netCosts: costs,
      breakEvenMonths: breakEven,
      horizonSaving: saving * Math.min(months, Math.round(num(o.horizonYears, o.remainingYears) * 12)) - costs,
      lifetimeSaving: saving * months - costs,
      remainingMonths: months,
      currentInterest: cur * months - bal,
      newInterest: nu * months - bal,
    };
  }

  return {
    annuityPayment: annuityPayment,
    principalFromPayment: principalFromPayment,
    rateFromPayment: rateFromPayment,
    flatToEffective: flatToEffective,
    amortize: amortize,
    yearlySummary: yearlySummary,
    matches: matches,
    pickFirst: pickFirst,
    HOME_TYPES: HOME_TYPES,
    homeTags: homeTags,
    homeTypesFor: homeTypesFor,
    homeFromTags: homeFromTags,
    eligibleProducts: eligibleProducts,
    eligibilityFor: eligibilityFor,
    productPhases: productPhases,
    benchmarkValue: benchmarkValue,
    resolveTenure: resolveTenure,
    resolveLtv: resolveLtv,
    normalise: normalise,
    progressive: progressive,
    upfrontCosts: upfrontCosts,
    plan: plan,
    maxAffordablePrice: maxAffordablePrice,
    tenureTable: tenureTable,
    refinance: refinance,
    round2: round2,
  };
});
