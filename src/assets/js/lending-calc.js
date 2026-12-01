/* PropertyGuru Oracle: country mortgage calculators. Needs lending-engine.js and lending-data.js (window.PG_LENDING). */
(function () {
  'use strict';
  var L = window.PGLending;
  var DATA = window.PG_LENDING;
  var root = document.getElementById('pg-calc');
  if (!root || !L || !DATA) return;
  var ROOT = window.PG_ROOT || '';

  var COUNTRY_NAMES = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia' };
  var UI = {
    SG: { residency: { citizen: 'Singapore citizen', pr: 'Permanent resident', foreigner: 'Foreigner' }, home: { public: 'HDB flat', 'public-resale': 'HDB flat, resale', 'public-new': 'HDB flat, new from HDB (BTO)' }, price: 900000, savings: 200000, income: 9000, debt: 500, age: 34 },
    MY: { residency: { citizen: 'Malaysian', pr: 'Permanent resident', foreigner: 'Foreigner' }, home: { public: 'Subsidised or affordable home' }, price: 500000, savings: 80000, income: 7000, debt: 600, age: 33 },
    TH: { residency: { citizen: 'Thai national', pr: 'Permanent resident', foreigner: 'Foreigner' }, home: { public: 'Government-scheme home' }, price: 3500000, savings: 700000, income: 60000, debt: 5000, age: 33 },
    VN: { residency: { citizen: 'Vietnamese citizen', pr: 'Long-term resident', foreigner: 'Foreigner' }, home: { public: 'Social housing' }, price: 3500000000, savings: 1000000000, income: 40000000, debt: 3000000, age: 33 },
    ID: { residency: { citizen: 'Indonesian citizen', pr: 'Permanent resident', foreigner: 'Foreigner' }, home: { public: 'Subsidised house (KPR subsidi)' }, price: 800000000, savings: 120000000, income: 15000000, debt: 1500000, age: 33 },
  };
  var BASIS = { law: 'Law', 'regulator-rule': 'Regulator rule', 'government-scheme': 'Government scheme', 'bank-practice': 'Bank practice (not law)' };

  var ORDER = ['SG', 'MY', 'TH', 'VN', 'ID'];
  var countries = ORDER.filter(function (c) {
    return DATA.params && DATA.params[c] && DATA.params[c].rates;
  });
  if (!countries.length) {
    root.innerHTML = '<div class="callout callout--grey"><p><span class="callout__label">Data not ready</span> The country rule files are still being researched. This page builds itself from them as soon as they are published.</p></div>';
    return;
  }

  /* ----- helpers ----- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  var cur = { country: countries[0], tab: 'plan' };
  function P() {
    return DATA.params[cur.country];
  }
  function sym() {
    return P().currencySymbol || P().currency || '';
  }
  function grp(n) {
    return Math.round(n).toLocaleString('en-US');
  }
  function money(n) {
    if (!isFinite(n)) return '–';
    var neg = n < 0;
    var a = Math.abs(n);
    var big = P().currency === 'VND' || P().currency === 'IDR';
    var s;
    if (a >= 1e9 && big) s = (a / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace(/\.?0+$/, '') + ' bn';
    else if (a >= 1e6 && big) s = (a / 1e6).toFixed(1).replace(/\.0$/, '') + ' m';
    else s = grp(a);
    return (neg ? '−' : '') + sym() + (/^[A-Za-z]/.test(sym()) ? ' ' : '') + s;
  }
  function moneyFull(n) {
    return (n < 0 ? '−' : '') + sym() + (/^[A-Za-z]/.test(sym()) ? ' ' : '') + grp(Math.abs(n));
  }
  function pct(v, d) {
    return (v * 100).toFixed(d === undefined ? 1 : d).replace(/\.0+$/, '') + '%';
  }
  function yrs(m) {
    var y = Math.floor(m / 12);
    var r = m % 12;
    return y + (y === 1 ? ' year' : ' years') + (r ? ' ' + r + ' mo' : '');
  }
  function parseNum(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function homeIds(c) {
    return L.homeTypesFor(DATA.params[c]).map(function (h) { return h.id; });
  }
  function defaults(c) {
    var u = UI[c] || UI.SG;
    var pr = DATA.params[c];
    var ids = homeIds(c);
    var home = ids.indexOf('public-resale') >= 0 ? 'public-resale' : 'apartment-resale';
    return {
      home: home,
      price: u.price,
      savings: u.savings,
      purpose: 'owner-occupied',
      residency: 'citizen',
      age: u.age,
      incomeFixed: u.income,
      incomeVariable: 0,
      incomeRental: 0,
      monthlyDebt: u.debt,
      loanCount: 0,
      propertiesOwned: 0,
      tenureYears: 25,
      product: '',
      customRate: '',
      method: (pr.repayment && pr.repayment.defaultMethod) || 'annuity',
      extraMonthly: 0,
    };
  }
  var STATE = {};

  // Round to two significant digits so example figures look like a person chose them.
  function niceUp(n) {
    if (!(n > 0)) return 0;
    var m = Math.pow(10, Math.floor(Math.log(n) / Math.LN10) - 1);
    return Math.ceil(n / m - 1e-9) * m;
  }
  function niceDown(n) {
    if (!(n > 0)) return 0;
    var m = Math.pow(10, Math.floor(Math.log(n) / Math.LN10) - 1);
    return Math.floor(n / m + 1e-9) * m;
  }
  // Makes the starting example internally consistent under the country's real rules: the price comes down until the income
  // rules support most of it, then savings are set to cover the cash needed. The user then edits it to their own figures.
  function fitExample(c, s) {
    var pr = DATA.params[c];
    var probe = Object.assign({}, s);
    var price = s.price;
    var r;
    try {
      for (var i = 0; i < 30; i++) {
        probe.price = price;
        probe.savings = 1e15;
        r = L.plan(pr, toEngine(probe), { productId: probe.product });
        if (r.loanAllowed === Infinity || r.loanAllowed >= 0.7 * price) break;
        price *= 0.95;
      }
      s.price = niceDown(price);
      probe.price = s.price;
      r = L.plan(pr, toEngine(probe), { productId: probe.product });
      // Never less than 10% of the price: the engine's cash figure is a minimum, and buyers keep a reserve.
      s.savings = Math.max(niceUp(r.cashNeeded * 1.15), niceUp(s.price * 0.1));
    } catch (e) {}
  }
  function freshState(c) {
    var s = defaults(c);
    STATE[c] = s;
    ensureProduct(c, s);
    s.product = bestProduct(c, s);
    fitExample(c, s);
    return s;
  }
  function load(c) {
    var saved = null;
    try {
      saved = JSON.parse(localStorage.getItem('pg-calc:' + c) || 'null');
    } catch (e) {}
    if (!saved) return freshState(c);
    var s = defaults(c);
    for (var k in saved) if (k in s) s[k] = saved[k];
    if (homeIds(c).indexOf(s.home) < 0) s.home = defaults(c).home;
    STATE[c] = s;
    ensureProduct(c, s);
    return s;
  }
  function save() {
    try {
      localStorage.setItem('pg-calc:' + cur.country, JSON.stringify(STATE[cur.country]));
    } catch (e) {}
  }
  function homeTags(id) {
    return L.homeTags(id);
  }
  function toEngine(s) {
    return {
      propertyTypes: homeTags(s.home),
      residency: s.residency,
      price: s.price,
      savings: s.savings,
      incomeFixed: s.incomeFixed,
      incomeVariable: s.incomeVariable,
      incomeRental: s.incomeRental,
      monthlyDebt: s.monthlyDebt,
      age: s.age,
      loanCount: s.loanCount,
      propertiesOwned: s.propertiesOwned,
      purpose: s.purpose,
      firstHome: s.propertiesOwned === 0,
      tenureYears: s.tenureYears,
      method: s.method,
    };
  }
  function opts(s, shift) {
    return { productId: s.product, customRate: s.customRate === '' ? null : parseNum(s.customRate) / 100, rateShift: shift || 0, extraMonthly: s.extraMonthly };
  }

  /* ----- markup ----- */
  function field(id, label, html, hint) {
    return '<div class="f"><label for="f-' + id + '">' + label + '</label>' + html + (hint ? '<small>' + hint + '</small>' : '') + '</div>';
  }
  function numInput(id, v, hint, label, suffix) {
    return field(id, label, '<div class="inp"><input id="f-' + id + '" data-k="' + id + '" type="text" inputmode="decimal" autocomplete="off" value="' + esc(grp(v)) + '">' + (suffix ? '<span>' + suffix + '</span>' : '<span>' + esc(sym()) + '</span>') + '</div>', hint);
  }
  function select(id, label, opts2, val, hint) {
    return field(id, label, '<select id="f-' + id + '" data-k="' + id + '">' + opts2.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select>', hint);
  }
  function homeLabel(c, h) {
    var u = UI[c] || UI.SG;
    if (h.id === 'public') return u.home.public || h.label;
    if (h.id === 'public-resale') return u.home['public-resale'] || (u.home.public || 'Public or subsidised housing') + ', resale';
    if (h.id === 'public-new') return u.home['public-new'] || (u.home.public || 'Public or subsidised housing') + ', new';
    return h.label;
  }
  function homeOptions(c) {
    return L.homeTypesFor(DATA.params[c]).map(function (h) { return [h.id, homeLabel(c, h)]; });
  }

  /* Loan packages that suit the buyer: a product may restrict itself with appliesWhen (for example a state housing loan). */
  function productList(c, s) {
    var pr = DATA.params[c];
    var list = L.eligibleProducts(pr, toEngine(s));
    return list.length ? list : pr.rates.products || [];
  }
  function productOptions(c, s) {
    var pr = DATA.params[c];
    return productList(c, s).map(function (p) {
      var ph = L.productPhases(pr, p, 0);
      return [p.id, p.label + ' · about ' + pct(ph[0].rate, 2) + (ph.length > 1 ? ' then ' + pct(ph[ph.length - 1].rate, 2) : '')];
    });
  }
  function ensureProduct(c, s) {
    var list = productList(c, s);
    if (!list.some(function (p) { return p.id === s.product; })) s.product = list.length ? list[0].id : '';
  }
  // The first suitable package that the lender would not refuse outright (for example because of the age limit).
  function bestProduct(c, s) {
    var list = productList(c, s);
    var pr = DATA.params[c];
    for (var i = 0; i < list.length; i++) {
      try {
        if (!L.plan(pr, toEngine(s), { productId: list[i].id }).tenure.blockedByAge) return list[i].id;
      } catch (e) {}
    }
    return list.length ? list[0].id : '';
  }
  // Rebuilds the package list after the home, status or loan history changes.
  function syncProducts() {
    var s = STATE[cur.country];
    ensureProduct(cur.country, s);
    var sel = document.getElementById('f-product');
    if (!sel) return;
    var o = productOptions(cur.country, s);
    var sig = o.map(function (x) { return x[0]; }).join('|');
    if (sel.getAttribute('data-sig') !== sig) {
      sel.innerHTML = o.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join('');
      sel.setAttribute('data-sig', sig);
    }
    if (sel.value !== s.product) sel.value = s.product;
  }

  function formHtml(s) {
    var pr = P();
    var u = UI[cur.country] || UI.SG;
    var products = productOptions(cur.country, s);
    var methods = ((pr.repayment && pr.repayment.methodsOffered) || ['annuity']).map(function (m) {
      return [m, { annuity: 'Equal monthly payments (annuity)', 'equal-principal': 'Falling payments (equal principal)', 'interest-only': 'Interest only', 'flat-rate': 'Flat rate' }[m] || m];
    });
    var maxTen = 35;
    return (
      '<fieldset><legend>The home</legend>' +
      select('home', 'Type of home', homeOptions(cur.country), s.home) +
      numInput('price', s.price, 'The agreed or expected price.', 'Home price') +
      numInput('savings', s.savings, 'Cash plus any retirement or housing savings you may use.', 'Savings for down payment and costs') +
      select('purpose', 'What is it for?', [['owner-occupied', 'I will live in it'], ['investment', 'Investment or rental']], s.purpose) +
      '</fieldset><fieldset><legend>About the buyer</legend>' +
      select('residency', 'Status', Object.keys(u.residency).map(function (k) { return [k, u.residency[k]]; }), s.residency) +
      numInput('age', s.age, 'Age of the oldest borrower. It limits how long the loan can run.', 'Age', 'years') +
      numInput('incomeFixed', s.incomeFixed, 'Gross (before tax and deductions), per month.', 'Fixed monthly income') +
      numInput('incomeVariable', s.incomeVariable, 'Average monthly bonus, commission or irregular income.', 'Variable monthly income') +
      numInput('incomeRental', s.incomeRental, 'Rent you already receive each month.', 'Rental income') +
      numInput('monthlyDebt', s.monthlyDebt, 'Card minimums, car, study and personal loans, other mortgages.', 'Other monthly debt payments') +
      select('loanCount', 'Housing loans you already have', [[0, 'None'], [1, 'One'], [2, 'Two or more']], s.loanCount) +
      select('propertiesOwned', 'Homes you already own', [[0, 'None (first home)'], [1, 'One'], [2, 'Two or more']], s.propertiesOwned) +
      '</fieldset><fieldset><legend>The loan</legend>' +
      select('product', 'Example loan package', products, s.product, 'Indicative market examples as of ' + esc(pr.asOf) + '. Replace with a quote from a lender.') +
      field('customRate', 'Or use your own rate', '<div class="inp"><input id="f-customRate" data-k="customRate" type="text" inputmode="decimal" placeholder="e.g. 3.6" value="' + esc(s.customRate) + '"><span>% a year</span></div>') +
      field('tenureYears', 'Loan length', '<div class="inp inp--range"><input id="f-tenureYears" data-k="tenureYears" type="range" min="5" max="' + maxTen + '" step="1" value="' + esc(s.tenureYears) + '"><output id="o-tenureYears">' + esc(s.tenureYears) + ' years</output></div>') +
      select('method', 'Repayment style', methods, s.method) +
      numInput('extraMonthly', s.extraMonthly, 'Optional: pay more each month to cut interest.', 'Extra monthly repayment') +
      '</fieldset>'
    );
  }

  /* ----- results ----- */
  function badge(ok, yes, no) {
    return '<span class="badge ' + (ok ? 'badge--ok' : 'badge--bad') + '">' + (ok ? yes || 'Within limit' : no || 'Over limit') + '</span>';
  }
  function basisTag(b) {
    return '<span class="basis basis--' + esc(b) + '">' + esc(BASIS[b] || b || '') + '</span>';
  }

  function chart(rows) {
    var yearly = L.yearlySummary(rows);
    if (!yearly.length) return '';
    var W = 640;
    var H = 240;
    var pad = { l: 84, r: 12, t: 14, b: 28 };
    var maxPaid = Math.max.apply(null, yearly.map(function (y) { return y.paid; })) || 1;
    var maxBal = Math.max.apply(null, yearly.map(function (y, i) { return i === 0 ? y.balance + y.principal : y.balance; })) || 1;
    var pw = W - pad.l - pad.r;
    var ph = H - pad.t - pad.b;
    var bw = Math.max(3, Math.min(22, pw / yearly.length - 3));
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Each year of the loan: how much of the payments is interest and how much repays the loan, with the remaining balance as a line" class="calc-chart">';
    for (var t = 0; t <= 4; t++) {
      var yy = pad.t + ph - (ph * t) / 4;
      out += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + yy + '" y2="' + yy + '" stroke="#eaecf0"/><text x="' + (pad.l - 6) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="10.5" fill="#5a6067">' + esc(money((maxPaid * t) / 4)) + '</text>';
    }
    var pts = [];
    yearly.forEach(function (y, i) {
      var x = pad.l + (pw / yearly.length) * (i + 0.5);
      var hP = (y.principal / maxPaid) * ph;
      var hI = (y.interest / maxPaid) * ph;
      out += '<rect x="' + (x - bw / 2) + '" y="' + (pad.t + ph - hP) + '" width="' + bw + '" height="' + hP + '" fill="#008549"><title>Year ' + y.year + ': ' + esc(moneyFull(y.principal)) + ' repays the loan</title></rect>';
      out += '<rect x="' + (x - bw / 2) + '" y="' + (pad.t + ph - hP - hI) + '" width="' + bw + '" height="' + hI + '" fill="#c20000"><title>Year ' + y.year + ': ' + esc(moneyFull(y.interest)) + ' interest</title></rect>';
      pts.push([x, pad.t + ph - (y.balance / maxBal) * ph]);
      if (yearly.length <= 20 || y.year % 5 === 0) out += '<text x="' + x + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10.5" fill="#3e4246">' + y.year + '</text>';
    });
    out += '<path d="M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L') + '" fill="none" stroke="#00113d" stroke-width="2.2"/>';
    out += '</svg><div class="legend"><span><i style="background:#c20000"></i>Interest each year</span><span><i style="background:#008549"></i>Loan repaid each year</span><span><i style="background:#00113d;height:3px"></i>Balance still owed</span></div>';
    return out;
  }

  function explain(r) {
    var pr = P();
    var lines = [];
    var s = r.input;
    var rule = r.bindingRule && r.rules.filter(function (x) { return x.id === r.bindingRule.id; })[0];
    r.rules.forEach(function (x) {
      lines.push(
        '<li><strong>' + esc(x.name) + '</strong> (' + esc(BASIS[x.basis] || x.basis) + '): lenders count ' + esc(moneyFull(x.recognisedIncome)) + ' of your monthly income. At most ' + pct(x.limit, 0) + ' of it, ' + esc(moneyFull(x.limit * x.recognisedIncome)) + ', may go to ' + (x.includesOtherDebts ? 'all your debt payments' : 'the home loan') + '.' +
          (x.includesOtherDebts && x.otherDebts ? ' Your other debts take ' + esc(moneyFull(x.otherDebts)) + ', which leaves ' + esc(moneyFull(x.roomPerMonth)) + ' a month.' : ' That leaves ' + esc(moneyFull(x.roomPerMonth)) + ' a month for the home loan.') +
          ' Tested at ' + pct(x.testRate, 2) + (x.usesStress ? ' (a stress rate, higher than today\u2019s rate)' : '') + ' over ' + yrs(r.tenure.years * 12) + ', that supports a loan of about ' + esc(money(x.maxLoan)) + '.</li>'
      );
    });
    if (r.ltv.tier) lines.push('<li><strong>Loan-to-value (LTV)</strong> (' + esc(BASIS[r.ltv.tier.basis] || r.ltv.tier.basis) + '): for this case the cap is ' + pct(r.ltv.maxLtv, 0) + ' of the price, which is ' + esc(money(r.ltvCap)) + '. ' + esc(r.ltv.tier.label) + '.' + (r.ltv.reduced ? (r.ltv.reducedBy === 'age' ? ' The cap is lower because the loan would run past age ' + esc(r.tenure.rule.maxAgeAtMaturity) + '.' : ' The cap is lower because the loan is longer than the standard limit.') : '') + (r.ltv.tier.conditions ? ' ' + esc(r.ltv.tier.conditions) : '') + '</li>');
    if (r.tenure.rule) lines.push('<li><strong>Loan length:</strong> you asked for ' + r.tenure.desired + ' years. This case allows up to ' + (Math.round(r.tenure.allowedYears * 10) / 10) + ' years' + (r.tenure.limitedByAge ? ' because of the age limit at the end of the loan' : '') + (r.tenure.stretched ? ' (longer than the standard ' + r.tenure.capYears + ' years, so the LTV cap is lower)' : '') + (r.tenure.pastAge ? ' (the loan would end after age ' + esc(r.tenure.rule.maxAgeAtMaturity) + ', so the LTV cap is lower; many banks also set their own age limit, so ask the lender)' : '') + '. We used ' + r.tenure.years + '.</li>');
    lines.push('<li><strong>The answer:</strong> the smallest of these limits sets the maximum loan: ' + (r.loanAllowed === Infinity ? 'no limit found' : esc(money(r.loanAllowed)) + ' (' + esc(bindingText(r)) + ')') + '.</li>');
    if (s.price) lines.push('<li><strong>Down payment:</strong> price ' + esc(moneyFull(s.price)) + ' minus loan ' + esc(moneyFull(r.loan)) + ' = ' + esc(moneyFull(r.downPayment)) + (r.minCashAmount ? '. At least ' + esc(moneyFull(r.minCashAmount)) + ' of it must be cash.' : '.') + '</li>');
    var sch = r.schedule;
    lines.push('<li><strong>Monthly payment:</strong> ' + esc(moneyFull(r.loan)) + ' over ' + yrs(r.tenure.years * 12) + ' at ' + pct(r.firstRate, 2) + ' is about ' + esc(moneyFull(sch.firstPayment)) + ' a month' + (sch.phasePayments.length > 1 ? '. After the first period the rate changes to ' + pct(sch.phasePayments[sch.phasePayments.length - 1].rate, 2) + ' and the payment becomes about ' + esc(moneyFull(sch.phasePayments[sch.phasePayments.length - 1].payment)) : '') + '.</li>');
    return '<ol class="explain">' + lines.join('') + '</ol>';
  }
  function bindingText(r) {
    if (r.binding === 'ltv') return 'limited by the loan-to-value cap';
    if (r.binding === 'none') return 'no limit found';
    if (r.binding === 'age') return 'the lender\u2019s age limit at the end of the loan has already passed';
    return 'limited by ' + (r.bindingRule ? r.bindingRule.name : 'the income rules');
  }

  var ELIG = {
    'not-allowed': ['Not allowed', 'bad'],
    'approval-needed': ['Approval needed', 'warn'],
    restricted: ['Restricted', 'warn'],
    conditions: ['Conditions apply', 'info'],
  };
  function eligibilityHtml(r) {
    if (!r.eligibility || !r.eligibility.length) return '';
    return '<section class="elig" aria-label="Who may buy this home"><h2>Can this buyer do this?</h2>' + r.eligibility.map(function (e) {
      var t = ELIG[e.status] || ['Note', 'info'];
      var src = e.source && e.source.url ? ' <a href="' + esc(e.source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(e.source.publisher || 'Source') + '</a>' : '';
      return '<div class="elig-item elig--' + t[1] + '"><span class="elig-tag">' + esc(t[0]) + '</span><div><strong>' + esc(e.title) + '</strong><p>' + esc(e.plain) + '</p><p class="elig-meta">' + (e.basis ? basisTag(e.basis) : '') + src + '</p></div></div>';
    }).join('') + '</section>';
  }

  function resultsHtml(s) {
    var pr = P();
    var inp = toEngine(s);
    var r = L.plan(pr, inp, opts(s, 0));
    var maxP = L.maxAffordablePrice(pr, inp, opts(s, 0));
    var stress = [0, 0.01, 0.02].map(function (sh) {
      return L.plan(pr, inp, opts(s, sh));
    });
    var tt = L.tenureTable(pr, inp, opts(s, 0));
    var fails = r.rules.filter(function (x) { return !x.pass; });
    var cashOk = r.cashGap <= 0;
    var verdictOk = r.withinLimits && cashOk && r.loan > 0 && !r.blocked;
    var out = '';

    if (r.blocked) {
      out += '<div class="calc-verdict bad" role="status"><strong>As described, this purchase is not permitted.</strong> The numbers below only show what the arithmetic would be. They are not something this buyer can do. See the rule below.</div>';
    } else {
      out += '<div class="calc-verdict ' + (verdictOk ? 'ok' : 'warn') + '" role="status"><strong>' + (verdictOk ? 'On these numbers, this looks within the rules.' : 'On these numbers, something is over a limit.') + '</strong> ' +
        (fails.length ? 'The ' + esc(fails.map(function (x) { return x.name; }).join(' and ')) + ' check is over its limit. ' : '') + (!cashOk ? 'You are about ' + esc(money(r.cashGap)) + ' short on cash for the down payment and costs. ' : '') + 'This is a general guide, not an approval.</div>';
    }
    out += eligibilityHtml(r);

    out += '<div class="calc-cards">' +
      '<div class="k"><span>You could borrow up to</span><b>' + esc(r.loanAllowed === Infinity ? '–' : money(r.loanAllowed)) + '</b><small>' + esc(bindingText(r)) + '</small></div>' +
      '<div class="k"><span>Loan for this home</span><b>' + esc(money(r.loan)) + '</b><small>' + (r.loanToValue !== null ? pct(r.loanToValue, 0) + ' of the price' : '') + '</small></div>' +
      '<div class="k"><span>Monthly payment</span><b>' + esc(money(r.schedule.firstPayment)) + '</b><small>' + (r.schedule.phasePayments.length > 1 ? 'then about ' + esc(money(r.schedule.phasePayments[r.schedule.phasePayments.length - 1].payment)) : 'for ' + yrs(r.schedule.months)) + '</small></div>' +
      '<div class="k"><span>Cash needed now</span><b>' + esc(money(r.cashNeeded)) + '</b><small>' + (cashOk ? 'you have ' + esc(money(s.savings)) : 'short by ' + esc(money(r.cashGap))) + '</small></div>' +
      '</div>';

    out += '<div class="calc-maxprice"><strong>Homes up to about ' + esc(money(maxP.price)) + '</strong> would fit your income, the loan-to-value cap and your savings, once taxes and fees are counted (based on the first loan package above).</div>';

    out += '<h2>Checks</h2><div class="table-wrap"><table class="data calc-table"><thead><tr><th>Check</th><th>Your figure</th><th>Limit</th><th>Result</th></tr></thead><tbody>';
    r.rules.forEach(function (x) {
      out += '<tr><th scope="row">' + esc(x.name) + '<br>' + basisTag(x.basis) + '</th><td>' + (x.ratio === null ? '–' : pct(x.ratio, 1)) + '</td><td>' + pct(x.limit, 0) + '</td><td>' + badge(x.pass) + '</td></tr>';
    });
    if (r.ltv.tier) out += '<tr><th scope="row">Loan-to-value<br>' + basisTag(r.ltv.tier.basis) + '</th><td>' + (r.loanToValue === null ? '–' : pct(r.loanToValue, 0)) + '</td><td>' + pct(r.ltv.maxLtv, 0) + '</td><td>' + badge(r.loanToValue === null || r.loanToValue <= r.ltv.maxLtv + 1e-6) + '</td></tr>';
    out += '<tr><th scope="row">Loan length</th><td>' + r.tenure.desired + ' years</td><td>up to ' + (Math.round(r.tenure.allowedYears * 10) / 10) + ' years</td><td>' + badge(r.tenure.desired <= r.tenure.allowedYears + 1e-9, 'Allowed', 'Shortened') + '</td></tr>';
    out += '<tr><th scope="row">Cash for down payment and costs</th><td>' + esc(money(r.cashNeeded)) + '</td><td>' + esc(money(s.savings)) + ' available</td><td>' + badge(cashOk, 'Covered', 'Short') + '</td></tr>';
    out += '</tbody></table></div>';

    out += '<h2>What you would pay each month</h2>' + chart(r.schedule.rows);
    out += '<div class="table-wrap"><table class="data calc-table"><thead><tr><th>If interest rates move</th><th>Rate at the start</th><th>First payment</th><th>Latest payment</th><th>Total interest</th></tr></thead><tbody>';
    [['Today\u2019s example', 0], ['Rates rise 1 point', 1], ['Rates rise 2 points', 2]].forEach(function (row, i) {
      var q = stress[i];
      out += '<tr><th scope="row">' + row[0] + '</th><td>' + pct(q.firstRate, 2) + '</td><td>' + esc(moneyFull(q.schedule.firstPayment)) + '</td><td>' + esc(moneyFull(q.schedule.phasePayments.length ? q.schedule.phasePayments[q.schedule.phasePayments.length - 1].payment : 0)) + '</td><td>' + esc(money(q.schedule.totalInterest)) + '</td></tr>';
    });
    out += '</tbody></table></div><p class="note">Floating-rate parts of a package move with the market; fixed periods do not. Total repaid over the loan: ' + esc(money(r.schedule.totalPaid)) + ' for a loan of ' + esc(money(r.loan)) + '.</p>';

    out += '<h2>Costs when you buy</h2><div class="table-wrap"><table class="data calc-table"><thead><tr><th>Cost</th><th>Amount</th><th>Who pays</th><th>When</th></tr></thead><tbody>';
    r.costs.items.forEach(function (it) {
      var amt = it.high - it.low > 0.5 ? esc(money(it.low)) + ' to ' + esc(money(it.high)) : esc(moneyFull(it.amount));
      var who = it.partOfPrice ? 'Counted in the price' : it.optional ? 'You, if you choose it' : it.payer;
      out += '<tr class="' + (it.counts ? '' : 'muted') + '"><th scope="row">' + esc(it.name) + (it.optional ? ' <span class="chip chip--opt">Optional, not added up</span>' : '') + '<small>' + esc(it.variantLabel || '') + '</small></th><td>' + amt + '</td><td>' + esc(who) + '</td><td>' + esc(it.whenDue) + '</td></tr>';
    });
    out += '<tr class="total"><th scope="row">Taxes and fees you must pay (estimate)</th><td colspan="3">' + esc(moneyFull(r.costs.totalBuyer)) + (r.costs.totalHigh - r.costs.totalLow > 0.5 ? ' (range ' + esc(moneyFull(r.costs.totalLow)) + ' to ' + esc(moneyFull(r.costs.totalHigh)) + ')' : '') + '</td></tr>';
    if (r.costs.optionalHigh > 0) out += '<tr class="total total--soft"><th scope="row">Optional extras, not included above</th><td colspan="3">' + esc(moneyFull(r.costs.optionalLow)) + (r.costs.optionalHigh - r.costs.optionalLow > 0.5 ? ' to ' + esc(moneyFull(r.costs.optionalHigh)) : '') + '</td></tr>';
    out += '<tr class="total"><th scope="row">Down payment (price minus loan)</th><td colspan="3">' + esc(moneyFull(r.downPayment)) + '</td></tr>';
    out += '<tr class="total"><th scope="row">Cash needed now</th><td colspan="3">' + esc(moneyFull(r.cashNeeded)) + '</td></tr></tbody></table></div>';

    out += '<h2>Shorter or longer loan</h2><div class="table-wrap"><table class="data calc-table"><thead><tr><th>Loan length</th><th>Monthly payment</th><th>Total interest</th><th>Allowed here?</th></tr></thead><tbody>';
    tt.forEach(function (row) {
      out += '<tr><th scope="row">' + row.years + ' years</th><td>' + esc(moneyFull(row.payment)) + '</td><td>' + esc(money(row.interest)) + '</td><td>' + badge(row.allowed, 'Yes', 'No') + '</td></tr>';
    });
    out += '</tbody></table></div>';

    if (s.extraMonthly > 0) {
      var base = L.plan(pr, inp, opts(Object.assign({}, s, { extraMonthly: 0 }), 0));
      out += '<p class="calc-callout">Paying ' + esc(moneyFull(s.extraMonthly)) + ' extra each month finishes the loan about ' + yrs(Math.max(0, base.schedule.months - r.schedule.months)) + ' earlier and saves about ' + esc(money(base.schedule.totalInterest - r.schedule.totalInterest)) + ' in interest. Check for early-repayment penalties first.</p>';
    }

    out += '<details class="calc-explain" open><summary>How these numbers were worked out</summary>' + explain(r) + '</details>';

    var notes = (pr.calculatorNotes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    var gaps = (pr.knownGaps || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    out += '<details class="calc-explain"><summary>Rules used in ' + esc(COUNTRY_NAMES[cur.country]) + ' (as of ' + esc(pr.asOf) + ')</summary><ul class="rules">' +
      pr.affordability.rules.map(function (x) { return '<li><strong>' + esc(x.name) + ':</strong> ' + esc(x.plain) + ' ' + basisTag(x.basis) + (x.source ? ' <a href="' + esc(x.source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.source.publisher) + '</a>' : '') + '</li>'; }).join('') +
      (pr.ltv.tiers || []).map(function (x) { return '<li><strong>' + esc(x.label) + ':</strong> up to ' + pct(x.maxLtv, 0) + ' of the price' + (x.minCash ? ', at least ' + pct(x.minCash, 0) + ' in cash' : '') + '. ' + basisTag(x.basis) + (x.source ? ' <a href="' + esc(x.source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.source.publisher) + '</a>' : '') + '</li>'; }).join('') +
      '</ul>' + (notes ? '<h4>What the calculator handles specially</h4><ul>' + notes + '</ul>' : '') + (gaps ? '<h4>What could not be verified</h4><ul>' + gaps + '</ul>' : '') + '<p class="note">Rules change. Always confirm with the lender and the regulator. Information only, not legal or financial advice.</p></details>';
    return { html: out, plan: r, maxPrice: maxP };
  }

  /* ----- other tools ----- */
  function refinanceHtml(c) {
    var st = STATE[c].refi || { balance: 500000, remainingYears: 20, currentRate: 4, newRate: 3, switchingCosts: 2500, penalty: 0, cashback: 0 };
    STATE[c].refi = st;
    var row = function (id, label, v, suf, hint) {
      return field('refi-' + id, label, '<div class="inp"><input id="f-refi-' + id + '" data-r="' + id + '" type="text" inputmode="decimal" value="' + esc(typeof v === 'number' && v >= 1000 ? grp(v) : v) + '"><span>' + suf + '</span></div>', hint);
    };
    return '<div class="calc-split"><form class="calc-form" onsubmit="return false" aria-label="Refinance inputs"><fieldset><legend>Your current loan</legend>' +
      row('balance', 'Amount still owed', st.balance, esc(sym())) + row('remainingYears', 'Years left', st.remainingYears, 'years') + row('currentRate', 'Current rate', st.currentRate, '% a year') +
      '</fieldset><fieldset><legend>The new offer</legend>' + row('newRate', 'New rate', st.newRate, '% a year') +
      row('switchingCosts', 'Legal, valuation and other switching costs', st.switchingCosts, esc(sym())) + row('penalty', 'Early-repayment penalty on the old loan', st.penalty, esc(sym()), 'Often a percentage of the amount repaid early, while you are in a lock-in period.') + row('cashback', 'Cashback or legal subsidy from the new lender', st.cashback, esc(sym())) +
      '</fieldset></form><div class="calc-results" id="refi-out"></div></div>';
  }
  function refinanceOut(c) {
    var st = STATE[c].refi;
    var r = L.refinance({ balance: parseNum(st.balance), remainingYears: parseNum(st.remainingYears), currentRate: parseNum(st.currentRate) / 100, newRate: parseNum(st.newRate) / 100, switchingCosts: parseNum(st.switchingCosts), penalty: parseNum(st.penalty), cashback: parseNum(st.cashback) });
    var good = r.monthlySaving > 0 && isFinite(r.breakEvenMonths) && r.lifetimeSaving > 0;
    var html = '<div class="calc-verdict ' + (good ? 'ok' : 'warn') + '" role="status"><strong>' + (good ? 'Switching looks worth it if you stay.' : 'Switching does not pay off on these numbers.') + '</strong> ' + (isFinite(r.breakEvenMonths) ? 'The costs are earned back in about ' + yrs(Math.ceil(r.breakEvenMonths)) + '.' : 'The new payment is not lower, so the costs are never earned back.') + '</div>' +
      '<div class="calc-cards"><div class="k"><span>Payment now</span><b>' + esc(money(r.currentPayment)) + '</b></div><div class="k"><span>Payment after switching</span><b>' + esc(money(r.newPayment)) + '</b></div><div class="k"><span>Saved each month</span><b>' + esc(money(r.monthlySaving)) + '</b></div><div class="k"><span>Net switching cost</span><b>' + esc(money(r.netCosts)) + '</b></div></div>' +
      '<p>Over the ' + yrs(r.remainingMonths) + ' left, the lower rate saves about <strong>' + esc(money(r.lifetimeSaving)) + '</strong> after costs. If the new rate is a short fixed offer, the real saving depends on what the rate becomes afterwards. Lock-in periods and penalties are the main traps; see the ' + esc(COUNTRY_NAMES[c]) + ' rules for typical terms: <em>' + esc((P().refinancing || {}).typicalLockIn || '') + '</em></p>';
    document.getElementById('refi-out').innerHTML = html;
  }
  function converterHtml() {
    return '<div class="calc-split"><form class="calc-form" onsubmit="return false" aria-label="Flat rate converter"><fieldset><legend>Quoted flat rate</legend>' +
      field('fl-rate', 'Flat rate', '<div class="inp"><input id="f-fl-rate" type="text" inputmode="decimal" value="3"><span>% a year</span></div>', 'Interest charged on the original amount for the whole term.') +
      field('fl-years', 'Loan length', '<div class="inp"><input id="f-fl-years" type="text" inputmode="decimal" value="5"><span>years</span></div>') + '</fieldset></form><div class="calc-results" id="fl-out"></div></div>';
  }
  function converterOut() {
    var rate = parseNum(document.getElementById('f-fl-rate').value) / 100;
    var y = Math.max(0.25, parseNum(document.getElementById('f-fl-years').value));
    var eff = L.flatToEffective(100000, rate, y);
    document.getElementById('fl-out').innerHTML = '<div class="calc-cards"><div class="k"><span>Quoted flat rate</span><b>' + pct(rate, 2) + '</b></div><div class="k"><span>True yearly rate (effective)</span><b>' + pct(eff, 2) + '</b></div></div><p>A flat rate charges interest on the full original amount even as you repay it. The equivalent reducing-balance rate is close to <strong>' + (rate > 0 ? (eff / rate).toFixed(1) : '–') + ' times</strong> the quoted number. Compare loans on the effective rate (APR, EIR or ELR), not the flat rate.</p>';
  }

  /* ----- shell ----- */
  function personaOptions(c) {
    var list = (DATA.presets || []).filter(function (p) { return p.preset && p.preset.country === c; });
    return list;
  }

  function shell() {
    var tabs = countries.map(function (c) {
      return '<button type="button" role="tab" class="tab" data-country="' + c + '" aria-selected="' + (c === cur.country ? 'true' : 'false') + '">' + esc(COUNTRY_NAMES[c]) + '</button>';
    }).join('');
    var presets = personaOptions(cur.country);
    var pr = P();
    var s = STATE[cur.country] || load(cur.country);
    var tools = [['plan', 'Plan a purchase'], ['refi', 'Refinance check'], ['flat', 'Flat-rate converter']];
    root.innerHTML = '<div class="calc-top"><div class="tabs" role="tablist" aria-label="Country">' + tabs + '</div>' +
      '<p class="calc-meta">Rules and example rates as of <strong>' + esc(pr.asOf) + '</strong> · currency ' + esc(pr.currency) + ' · ' + esc(pr.headline || '') + '</p>' +
      (presets.length ? '<div class="f f--inline"><label for="f-preset">Try a persona</label><select id="f-preset"><option value="">Choose…</option>' + presets.map(function (p) { return '<option value="' + esc(p.personaId) + '">' + esc(p.name + ': ' + p.archetype) + '</option>'; }).join('') + '</select><span id="preset-note"></span></div>' : '') +
      '<div class="tools" role="tablist" aria-label="Tool">' + tools.map(function (t) { return '<button type="button" role="tab" class="tab tab--tool" data-tool="' + t[0] + '" aria-selected="' + (t[0] === cur.tab ? 'true' : 'false') + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div id="tool-plan" class="calc-split"' + (cur.tab === 'plan' ? '' : ' hidden') + '><form class="calc-form" id="calc-form" onsubmit="return false" aria-label="Purchase inputs">' + formHtml(s) + '<div class="calc-actions"><button type="button" class="btn btn--ghost btn--sm" id="calc-reset">Reset to defaults</button><button type="button" class="btn btn--ghost btn--sm" id="calc-copy">Copy summary</button><button type="button" class="btn btn--ghost btn--sm" id="calc-print">Print</button></div></form><div class="calc-results" id="calc-results" aria-live="polite"></div></div>' +
      '<div id="tool-refi"' + (cur.tab === 'refi' ? '' : ' hidden') + '>' + refinanceHtml(cur.country) + '</div>' +
      '<div id="tool-flat"' + (cur.tab === 'flat' ? '' : ' hidden') + '>' + converterHtml() + '</div>' +
      '<p class="note calc-disclaimer">Illustrative only. Not an offer, an approval, legal advice or financial advice. Lenders apply their own checks and prices. Nothing you type leaves your browser.</p>';
    bind();
    run();
  }

  var lastResult = null;
  function run() {
    var s = STATE[cur.country];
    if (!document.getElementById('calc-results')) return;
    syncProducts();
    try {
      lastResult = resultsHtml(s);
      document.getElementById('calc-results').innerHTML = lastResult.html;
    } catch (e) {
      document.getElementById('calc-results').innerHTML = '<div class="callout callout--red"><p><span class="callout__label">Calculator error</span> ' + esc(e.message) + '. The rule data for this country may be incomplete.</p></div>';
    }
    refinanceOut(cur.country);
    converterOut();
    if (window.PGMarkScrollables) window.PGMarkScrollables();
  }

  var numeric = { price: 1, savings: 1, age: 1, incomeFixed: 1, incomeVariable: 1, incomeRental: 1, monthlyDebt: 1, extraMonthly: 1 };
  var asNumber = { loanCount: 1, propertiesOwned: 1, tenureYears: 1 };
  function bind() {
    [].forEach.call(root.querySelectorAll('[data-country]'), function (b) {
      b.addEventListener('click', function () {
        cur.country = b.getAttribute('data-country');
        if (!STATE[cur.country]) load(cur.country);
        history.replaceState(null, '', '#' + cur.country);
        shell();
      });
    });
    [].forEach.call(root.querySelectorAll('[data-tool]'), function (b) {
      b.addEventListener('click', function () {
        cur.tab = b.getAttribute('data-tool');
        ['plan', 'refi', 'flat'].forEach(function (t) {
          var el = document.getElementById('tool-' + t);
          if (el) el.hidden = t !== cur.tab;
        });
        [].forEach.call(root.querySelectorAll('[data-tool]'), function (x) {
          x.setAttribute('aria-selected', x === b ? 'true' : 'false');
        });
      });
    });
    var form = document.getElementById('calc-form');
    if (form) {
      form.addEventListener('input', function (e) {
        var t = e.target;
        var k = t.getAttribute('data-k');
        if (!k) return;
        var s = STATE[cur.country];
        if (numeric[k]) s[k] = parseNum(t.value);
        else if (asNumber[k]) s[k] = parseNum(t.value);
        else s[k] = t.value;
        if (k === 'tenureYears') document.getElementById('o-tenureYears').textContent = s[k] + ' years';
        if (k === 'customRate') s[k] = t.value;
        save();
        run();
      });
      form.addEventListener('change', function (e) {
        var t = e.target;
        var k = t.getAttribute('data-k');
        if (k && numeric[k]) t.value = grp(parseNum(t.value));
      });
    }
    [].forEach.call(root.querySelectorAll('[data-r]'), function (inp) {
      inp.addEventListener('input', function () {
        STATE[cur.country].refi[inp.getAttribute('data-r')] = inp.value;
        refinanceOut(cur.country);
      });
    });
    ['f-fl-rate', 'f-fl-years'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', converterOut);
    });
    var reset = document.getElementById('calc-reset');
    if (reset) reset.addEventListener('click', function () {
      try { localStorage.removeItem('pg-calc:' + cur.country); } catch (e) {}
      load(cur.country);
      shell();
    });
    var copy = document.getElementById('calc-copy');
    if (copy) copy.addEventListener('click', function () {
      if (!lastResult) return;
      var r = lastResult.plan;
      var text = 'PropertyGuru Oracle calculator (' + COUNTRY_NAMES[cur.country] + ', rules as of ' + P().asOf + ', illustrative)\n' +
        'Home price ' + moneyFull(r.input.price) + ' | loan ' + moneyFull(r.loan) + ' | maximum loan on these inputs ' + (r.loanAllowed === Infinity ? 'n/a' : moneyFull(r.loanAllowed)) + ' (' + bindingText(r) + ')\n' +
        'Monthly payment ' + moneyFull(r.schedule.firstPayment) + ' at ' + pct(r.firstRate, 2) + ' over ' + r.tenure.years + ' years | cash needed now ' + moneyFull(r.cashNeeded) + '\n' +
        r.rules.map(function (x) { return x.name + ' ' + (x.ratio === null ? 'n/a' : pct(x.ratio, 1)) + ' of ' + pct(x.limit, 0) + ' allowed'; }).join(' | ') + '\nNot an offer or advice.';
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy summary'; }, 1600); });
    });
    var pr = document.getElementById('calc-print');
    if (pr) pr.addEventListener('click', function () { window.print(); });
    var preset = document.getElementById('f-preset');
    if (preset) preset.addEventListener('change', function () { applyPreset(preset.value); });
  }

  function applyPreset(id) {
    var p = (DATA.presets || []).filter(function (x) { return x.personaId === id; })[0];
    if (!p || !p.preset) return;
    var c = p.preset;
    var s = STATE[cur.country];
    var home = L.homeFromTags(DATA.params[cur.country], c.propertyTypes || []);
    Object.assign(s, { home: home, price: c.price || s.price, savings: c.cashSavings || 0, residency: c.residency || 'citizen', age: c.age || s.age, incomeFixed: c.incomeFixed || 0, incomeVariable: c.incomeVariable || 0, incomeRental: c.incomeRental || 0, monthlyDebt: c.monthlyDebt || 0, loanCount: c.loanCount || 0, propertiesOwned: c.propertiesOwned || 0, tenureYears: c.tenureYears || 25, purpose: c.purpose || 'owner-occupied' });
    s.product = bestProduct(cur.country, s);
    save();
    var keep = id;
    shell();
    var sel = document.getElementById('f-preset');
    if (sel) sel.value = keep;
    var note = document.getElementById('preset-note');
    if (note) note.innerHTML = 'Illustrative scenario for <a href="' + ROOT + 'users/personas/' + esc(p.personaId) + '.html">' + esc(p.name) + '</a>. ' + esc(c.note || '');
  }

  /* ----- start ----- */
  var hash = (location.hash || '').replace('#', '').split(':');
  if (hash[0] && countries.indexOf(hash[0]) >= 0) cur.country = hash[0];
  load(cur.country);
  shell();
  if (hash[1]) applyPreset(hash[1]);
})();
