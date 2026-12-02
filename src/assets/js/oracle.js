/* PropertyGuru Oracle — in-browser search and answer engine (BM25F + synonyms + question matching).
   No network calls: it only reads assets/js/index.js, which is built from the site's own content. */
(function () {
  'use strict';
  var ROOT = window.PG_ROOT || '';
  var TYPE_LABEL = { s: 'Article', q: 'Answer', p: 'Persona', j: 'Journey', g: 'Glossary', c: 'Competitor', e: 'Timeline', f: 'Data', r: 'Rule', a: 'App', i: 'Infographic', m: 'Market data', y: 'Acronym', l: 'Lending data', u: 'What’s new', n: 'IA node', x: 'Prototype' };
  var STOP = {};
  ('a an the and or of to in on for with by is are was were be been being it its this that these those as at from about into over under ' +
    'what who whom whose which when where why how do does did can could should would will shall may might i we you they he she them our your their my me us not no ' +
    'if then than so such also more most much many any some each every other another there here have has had having tell please give show explain biggest main major largest today now currently')
    .split(' ')
    .forEach(function (w) {
      STOP[w] = 1;
    });
  var SYN = {
    pg: ['propertyguru', 'guru'], propertyguru: ['pg', 'guru'], eqt: ['bpea', 'owner', 'private'], owner: ['eqt', 'shareholder', 'ownership'], ownership: ['owner', 'shareholder', 'eqt'],
    agent: ['salesperson', 'broker', 'negotiator', 'realtor'], broker: ['agent', 'negotiator'], salesperson: ['agent'], negotiator: ['agent'],
    foreigner: ['foreign', 'expat', 'overseas', 'nonresident'], foreign: ['foreigner', 'overseas'], expat: ['foreigner', 'overseas'],
    rival: ['competitor', 'competition'], competitor: ['rival', 'competition'], competition: ['competitor', 'rival'],
    rule: ['regulation', 'law', 'act', 'legal', 'requirement'], law: ['regulation', 'act', 'rule', 'legal'], regulation: ['law', 'rule', 'act', 'legal'], legal: ['law', 'regulation'],
    money: ['revenue', 'monetise', 'monetize', 'earn', 'income'], earn: ['revenue', 'income'], revenue: ['sale', 'income', 'turnover'], profit: ['ebitda', 'margin', 'income', 'earnings', 'loss'], profitable: ['profit', 'ebitda'],
    price: ['pricing', 'cost', 'fee'], pricing: ['price', 'cost', 'fee', 'plan'], cost: ['price', 'fee', 'expense'], fee: ['commission', 'cost', 'price'],
    buy: ['purchase', 'buyer'], purchase: ['buy', 'buyer'], sell: ['seller', 'sale'], rent: ['rental', 'tenant', 'lease', 'landlord'], rental: ['rent', 'tenant', 'lease'],
    app: ['mobile', 'ios', 'android', 'application'], mobile: ['app', 'phone', 'responsive'], website: ['web', 'site', 'desktop'],
    tax: ['stamp', 'duty', 'gst', 'vat', 'absd', 'sst'], stamp: ['duty', 'absd', 'bsd', 'ssd'],
    singapore: ['sg', 'hdb'], sg: ['singapore'], malaysia: ['malaysian', 'kuala', 'lumpur'], thailand: ['thai', 'ddproperty', 'bangkok'], vietnam: ['vietnamese', 'batdongsan', 'hanoi', 'saigon'], indonesia: ['indonesian', 'rumah', 'jakarta'],
    ipo: ['listing', 'spac', 'nyse', 'listed'], spac: ['bridgetown', 'ipo', 'listing'], listed: ['nyse', 'ipo', 'spac'], delisted: ['private', 'eqt', 'take-private'],
    employee: ['headcount', 'staff', 'people'], staff: ['employee', 'headcount'], headcount: ['employee', 'staff'],
    founder: ['founded', 'founders', 'cofounder'], ceo: ['chief', 'executive', 'leadership'], leader: ['leadership', 'ceo', 'executive', 'management'],
    ads: ['advertising', 'advertisement', 'advert'], ad: ['advertising', 'advertisement'], listing: ['listings', 'advert', 'ad'],
    persona: ['personas', 'user', 'archetype'], user: ['customer', 'persona'], customer: ['user', 'client'],
    competitor99: ['99co'], '99co': ['99', 'co'], iproperty: ['rea'], rea: ['iproperty', 'realestate'],
    ai: ['artificial', 'intelligence', 'machine', 'learning', 'ml', 'llm'], ml: ['machine', 'learning', 'ai'],
    privacy: ['pdpa', 'data', 'protection', 'personal'], pdpa: ['privacy', 'data', 'protection'], data: ['dataset', 'statistics'],
    stack: ['technology', 'tech', 'framework'], tech: ['technology', 'engineering', 'stack'], engineering: ['tech', 'technology', 'stack'],
    design: ['ux', 'ui', 'usability', 'visual'], ux: ['design', 'usability'], ui: ['design', 'interface'], accessibility: ['a11y', 'wcag', 'screen', 'reader'], a11y: ['accessibility', 'wcag'],
    mortgage: ['loan', 'finance', 'lending', 'home', 'loans', 'housing', 'kpr', 'financing'], loan: ['mortgage', 'lending', 'ltv', 'tdsr', 'housing', 'financing'], loans: ['loan', 'mortgage'], lending: ['loan', 'mortgage'],
    borrow: ['loan', 'mortgage', 'afford', 'affordability', 'lending'], afford: ['borrow', 'affordability', 'tdsr', 'msr', 'dsr'], affordability: ['afford', 'borrow', 'tdsr', 'dsr', 'msr'],
    interest: ['rate', 'rates', 'sora', 'benchmark'], rate: ['interest', 'benchmark', 'rates'], rates: ['rate', 'interest', 'benchmark'], refinance: ['refinancing', 'repricing', 'switch', 'takeover'], refinancing: ['refinance', 'repricing', 'switch'],
    deposit: ['downpayment', 'down', 'payment', 'cash'], downpayment: ['deposit', 'cash', 'ltv'], calculator: ['calculate', 'simulation', 'estimator', 'tool'], calculate: ['calculator', 'estimate'],
    tracker: ['track', 'status', 'progress'], journey: ['steps', 'process', 'stages'], process: ['journey', 'steps', 'stages'], steps: ['journey', 'process', 'stages'],
    acronym: ['abbreviation', 'stands', 'stand', 'meaning'], abbreviation: ['acronym', 'stands', 'meaning'], stand: ['acronym', 'meaning', 'expansion'], stands: ['acronym', 'meaning', 'expansion'],
    kpr: ['mortgage', 'loan', 'indonesia', 'kredit'], ltv: ['loan', 'value', 'mortgage', 'financing'], tdsr: ['debt', 'servicing', 'ratio', 'borrow'], msr: ['mortgage', 'servicing', 'ratio'], dsr: ['debt', 'service', 'ratio'],
    seo: ['search', 'organic', 'traffic', 'google'], traffic: ['visits', 'visitors', 'audience', 'mau'], audience: ['traffic', 'users', 'mau'],
    developer: ['developers', 'project', 'newlaunch', 'builder'], developers: ['developer', 'project'],
    risk: ['risks', 'threat', 'weakness'], weakness: ['risk', 'weak'], strength: ['moat', 'advantage'], moat: ['advantage', 'defensible', 'strength'],
    year: ['annual', 'fy'], founded: ['founder', 'history', 'started', 'began'], history: ['timeline', 'founded', 'milestone'], timeline: ['history', 'milestone'],
    country: ['market', 'countries'], countries: ['market', 'country'], market: ['country', 'markets'],
  };

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }
  function stem(w) {
    if (w.length <= 3 || /^\d/.test(w)) return w;
    if (/ies$/.test(w) && w.length > 4) w = w.slice(0, -3) + 'y';
    else if (/sses$/.test(w)) w = w.slice(0, -2);
    else if (/[^su]s$/.test(w)) w = w.slice(0, -1);
    if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
    return w;
  }
  function tokenize(s, keepStop) {
    var m = norm(s).match(/[a-z0-9]+(?:[.'’\-][a-z0-9]+)*/g) || [];
    var out = [];
    m.forEach(function (t) {
      t = t.replace(/['’]s$/, '');
      if (!t) return;
      var parts = /[.\-]/.test(t) ? t.split(/[.\-]/).filter(Boolean) : [];
      if (keepStop || !STOP[t]) out.push(stem(t));
      parts.forEach(function (p) {
        if (keepStop || !STOP[p]) out.push(stem(p));
      });
    });
    return out;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- Index ---------- */
  var S = { ready: false, loading: false, waiters: [], docs: [], post: null, avgdl: 1, N: 0, dl: null, norm: [], data: null };

  function build(data) {
    S.data = data;
    S.docs = data.docs;
    S.N = S.docs.length;
    S.post = Object.create(null);
    S.dl = new Float32Array(S.N);
    var total = 0;
    for (var i = 0; i < S.N; i++) {
      var d = S.docs[i];
      var tf = Object.create(null);
      var len = 0;
      function add(text, w) {
        var tk = tokenize(text);
        for (var j = 0; j < tk.length; j++) {
          tf[tk[j]] = (tf[tk[j]] || 0) + w;
          len += w;
        }
      }
      add(d.h || '', 3);
      add(d.k || '', 2);
      add(d.p || '', 1.5);
      add(d.x || '', 1);
      S.dl[i] = len || 1;
      total += len;
      for (var t in tf) (S.post[t] || (S.post[t] = [])).push([i, tf[t]]);
    }
    S.avgdl = total / Math.max(1, S.N);
    S.ready = true;
  }

  function loadIndex(cb) {
    if (S.ready) return cb();
    S.waiters.push(cb);
    if (S.loading) return;
    S.loading = true;
    function done() {
      build(window.PG_INDEX);
      S.waiters.splice(0).forEach(function (f) {
        f();
      });
    }
    if (window.PG_INDEX) return done();
    var s = document.createElement('script');
    s.src = ROOT + 'assets/js/index.js';
    s.onload = done;
    s.onerror = function () {
      S.loading = false;
    };
    document.head.appendChild(s);
  }

  function normText(i) {
    var d = S.docs[i];
    if (d._n === undefined) {
      d._n = norm((d.h || '') + ' ' + (d.x || ''));
      d._h = norm(d.h || '');
      d._hp = (d._h.match(/[a-z0-9]+/g) || []).filter(function (w) { return !STOP[w]; }).join(' ');
    }
    return d;
  }

  /* ---------- Search ---------- */
  function parseQuery(raw) {
    var q = { raw: raw, terms: [], exp: Object.create(null), set: Object.create(null), phrase: '' };
    var extra = [];
    (raw.match(/\b(SG|MY|TH|VN|ID)\b/g) || []).forEach(function (c) {
      extra.push({ SG: 'singapore', MY: 'malaysia', TH: 'thailand', VN: 'vietnam', ID: 'indonesia' }[c]);
    });
    var base = tokenize(raw);
    if (!base.length) base = tokenize(raw, true);
    extra.forEach(function (e) {
      base.push(stem(e));
    });
    base.forEach(function (t) {
      if (q.terms.indexOf(t) === -1) q.terms.push(t);
    });
    q.terms.forEach(function (t) {
      q.set[t] = 1;
      var syn = SYN[t] || SYN[norm(t)];
      if (syn)
        syn.forEach(function (s) {
          var st = stem(norm(s));
          if (!q.set[st] && !q.exp[st]) q.exp[st] = 0.45;
        });
    });
    var words = norm(raw).match(/[a-z0-9]+/g) || [];
    q.phrase = words.filter(function (w) {
      return !STOP[w];
    }).join(' ');
    return q;
  }


  /* ---------- Intent: categories and countries named in the question ---------- */
  var CAT_INTENT = [
    [/\b(competitors?|rivals?|competition|compete[sd]?|benchmarks?|swot)\b/, 'competitors'],
    [/\b(regulations?|laws?|legal|statutes?|stamp duty|tax(es)?|licen[cs]e[sd]?|pdpa|absd|compliance)\b/, 'regulations'],
    [/\b(personas?|journeys?|jobs to be done|segments?)\b/, 'users'],
    [/\b(accessibility|a11y|wcag|audit|heuristics?|usability|screenshots?|design language)\b/, 'design'],
    [/\b(ebitda|revenues?|profits?|financials?|margins?|cash flow|valuation|arpa)\b/, 'finance'],
    [/\b(seo|campaigns?|marketing|taglines?|brand(ing)?)\b/, 'marketing'],
    [/\b(pricing|price plans?|packages|churn|renewals?)\b/, 'sales'],
    [/\b(tech stack|architecture|frameworks?|engineering|infrastructure)\b/, 'engineering'],
    [/\b(fraud|scams?|verified|moderation|support)\b/, 'operations'],
    [/\b(history|founders?|founded|owners?|ownership|acquisitions?|investors?|leadership|ceo)\b/, 'company'],
    [/\b(loans?|mortgages?|borrow(ing)?|lending|lenders?|interest rates?|down ?payment|refinanc\w*|tdsr|msr|dsr|ltv|sora|kpr|calculators?|instal?lments?|tenure|repay\w*)\b/, 'lending'],
    [/\b(acronyms?|abbreviations?|stands? for|stand for|what does \w+ mean|meaning of)\b/, 'acronyms'],
    [/\b(information architecture|site ?maps?|navigation|menus?|mega ?menus?|tab ?bars?|prototypes?|wireframes?|mock-?ups?|screens?|page types?|app structure)\b/, 'ia'],
  ];
  var COUNTRY_INTENT = [
    [/\b(singapore|sg|hdb)\b/i, 'singapore'],
    [/\bmalaysia(n)?\b/i, 'malaysia'],
    [/\b(thailand|thai)\b/i, 'thailand'],
    [/\b(vietnam(ese)?|viet nam)\b/i, 'vietnam'],
    [/\bindonesia(n)?\b/i, 'indonesia'],
  ];
  // Questions about the site itself point at one page, whatever words the page happens to contain.
  var PAGE_INTENT = [
    [/(could ?n[o']?t|can ?n[o']?t|unable to|not) (be )?(verified|confirmed|disclosed|found)|unverified|unconfirmed|uncertain|how (sure|confident|reliable|accurate)|confidence|caveats?|limitations?|\bgaps?\b|which (numbers|figures|claims|facts|statements) (are|is) (estimates?|estimated|inferred|uncertain|guesses)|what is missing/, ['start/confidence-ledger.html', 'start/methodology-and-limits.html']],
    [/\b(executive summary|tl;?dr|in a nutshell|short version|the whole case study)\b|\bsummary of (the )?(company|propertyguru|case study)\b/, ['start/executive-summary.html']],
    [/\b(video|watch|explainer|walkthrough|guided tour)\b/, ['start/video-overview.html']],
    [/what['’]?s new|\bwhat (has |have )?(changed|been updated)|\b(latest|recent|new) (updates?|changes|information|developments)\b|\bchanges? since\b|\bsince (the )?(3|third) november\b|\bupdated (pages?|facts?)\b/, ['start/whats-new.html']],
    [/\b(downloads?|datasets?|json|raw data|data files?|rule files?|calculation engine|reuse the (data|rules))\b/, ['lending/data-downloads.html']],
    [/hidden insights?|surprising|non-?obvious|people miss|most people miss|secrets?/, ['start/top-hidden-insights.html']],
    [/\binformation architecture\b|\bsite ?maps?\b|\bproduct map\b|\bnavigation (model|structure|map|menus?)\b|\bmenu structure\b|\bpage types?\b|\bscreen inventory\b|\bapp structure\b/, ['ia/explorer.html', 'ia/overview.html']],
    [/\bprototypes?\b|\bclickable\b|\bmock-?ups?\b|\bwireframes?\b|\b1:1\b/, ['ia/prototypes.html', 'ia/how-the-prototypes-work.html']],
    [/\bfrom the (perspective|point of view) of\b|\b(persona|role|user)['’]?s? (lens|view|perspective)\b|\bpersona lens(es)?\b/, ['ia/personas.html']],
  ];
  function intents(raw) {
    var low = raw.toLowerCase();
    var cats = {};
    var pages = [];
    PAGE_INTENT.forEach(function (r) {
      if (r[0].test(low)) pages = pages.concat(r[1]);
    });
    CAT_INTENT.forEach(function (r) {
      if (r[0].test(low)) cats[r[1]] = 1;
    });
    var countries = [];
    COUNTRY_INTENT.forEach(function (r) {
      if (r[0].test(raw)) countries.push(r[1]);
    });
    return { cats: cats, countries: countries, pages: pages };
  }
  function overlapScore(qTokens, headingTokens) {
    if (!qTokens.length || !headingTokens.length) return 0;
    var a = {};
    qTokens.forEach(function (t) { a[t] = 1; });
    var inter = 0;
    var union = Object.keys(a).length;
    var seen = {};
    headingTokens.forEach(function (t) {
      if (seen[t]) return;
      seen[t] = 1;
      if (a[t]) inter++;
      else union++;
    });
    return inter / union;
  }

  function search(raw, opts) {
    opts = opts || {};
    var q = parseQuery(raw);
    if (!q.terms.length) return { q: q, hits: [] };
    var intent = intents(raw);
    var N = S.N;
    var score = new Float32Array(N);
    var cov = new Uint8Array(N);
    var k1 = 1.2;
    var b = 0.6;
    function apply(term, w, isOriginal) {
      var p = S.post[term];
      if (!p) {
        // prefix match for longer terms (as-you-type)
        if (term.length >= 4 && isOriginal) {
          for (var key in S.post) {
            if (key.indexOf(term) === 0) apply(key, w * 0.6, false);
          }
        }
        return;
      }
      var df = p.length;
      var idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      for (var i = 0; i < p.length; i++) {
        var di = p[i][0];
        var tf = p[i][1];
        var s = (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * S.dl[di]) / S.avgdl));
        score[di] += w * s;
        if (isOriginal) cov[di]++;
      }
    }
    q.terms.forEach(function (t) {
      apply(t, 1, true);
    });
    Object.keys(q.exp).forEach(function (t) {
      apply(t, q.exp[t], false);
    });
    // A page the question is clearly about must be a candidate even when it shares no word with the question.
    if (intent.pages.length) {
      for (var pi = 0; pi < N; pi++) {
        var pd = S.docs[pi];
        if (pd.t === 'p' && score[pi] <= 0 && intent.pages.indexOf(pd.u.split('#')[0]) !== -1) {
          score[pi] = 0.5;
          cov[pi] = 1;
        }
      }
    }
    var hits = [];
    var nt = q.terms.length;
    var multi = q.phrase.indexOf(' ') !== -1;
    for (var i = 0; i < N; i++) {
      if (score[i] <= 0) continue;
      var d = S.docs[i];
      if (opts.cat && d.c !== opts.cat && d.t !== opts.cat) continue;
      var c = Math.min(1, cov[i] / nt);
      var s = score[i] * (0.5 + 0.5 * c);
      if (d.t === 'q') {
        s *= 1.3;
        var ov = overlapScore(q.terms, tokenize(d.h));
        s += 24 * ov * ov * ov;
      }
      if (intent.cats[d.c]) s *= 1.25;
      if (intent.pages.length) {
        var pu = d.u.split('#')[0];
        if (intent.pages.indexOf(pu) !== -1) s += d.t === 'p' ? 24 : d.t === 'n' ? 0 : 8;
      }
      if (intent.countries.length) {
        var uu = d.u.toLowerCase();
        var hit = false;
        var soft = false;
        for (var ci = 0; ci < intent.countries.length; ci++) {
          if (uu.indexOf(intent.countries[ci]) !== -1) hit = true;
          else if (d._kn === undefined ? (d._kn = norm(d.k || '')) && d._kn.indexOf(intent.countries[ci]) !== -1 : d._kn.indexOf(intent.countries[ci]) !== -1) soft = true;
        }
        if (hit) s *= 1.6;
        else if (soft) s *= 1.2;
      }
      if (multi || nt === 1) {
        var nd = normText(i);
        if (q.phrase && nd._n.indexOf(q.phrase) !== -1) s += multi ? 3 : 0.8;
        if (q.phrase && (nd._h.indexOf(q.phrase) !== -1 || nd._hp.indexOf(q.phrase) !== -1)) s += multi ? 5 : 2.5;
        if ((d.t === 'g' || d.t === 'p' || d.t === 'c') && nd._h === q.phrase) s += 12;
        if (d.t === 'y' && (nd._h.split(' ')[0] === q.phrase || nd._h.indexOf(q.phrase + ' ') === 0)) s += 14;
        if (d.t === 'q' && nd._h === norm(raw).replace(/[^a-z0-9 ]/g, '').trim()) s += 12;
      }
      hits.push({ i: i, s: s, d: d });
    }
    hits.sort(function (a, b2) {
      return b2.s - a.s;
    });
    // group: max 2 per page (articles) and 1 for others
    var seen = Object.create(null);
    var out = [];
    var nodeHits = 0;
    for (var h = 0; h < hits.length && out.length < (opts.limit || 14); h++) {
      var hd = hits[h].d;
      // IA nodes all live on the explorer page, so they are grouped by node, and capped so they do not crowd out articles.
      if (hd.t === 'n' && nodeHits >= 4) continue;
      var u = (hd.t === 'n' ? hd.u : hd.u.split('#')[0]) + '|' + (hd.t === 's' || hd.t === 'q' ? 'a' : hd.t);
      var cap = hd.t === 's' ? 2 : 1;
      seen[u] = (seen[u] || 0) + 1;
      if (seen[u] > cap) continue;
      if (hd.t === 'n') nodeHits++;
      out.push(hits[h]);
    }
    return { q: q, hits: out, total: hits.length };
  }

  /* ---------- Rendering helpers ---------- */
  function highlight(text, qset) {
    return String(text)
      .split(/([A-Za-z0-9\u00C0-\u1EF9][A-Za-z0-9\u00C0-\u1EF9.'’\-]*)/)
      .map(function (part, i) {
        if (i % 2 === 0) return esc(part);
        var st = stem(norm(part).replace(/['’]s$/, ''));
        return qset[st] ? '<mark>' + esc(part) + '</mark>' : esc(part);
      })
      .join('');
  }
  function bestSnippet(text, qset, max) {
    var sentences = String(text).match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [String(text)];
    var best = 0;
    var bestScore = -1;
    sentences.forEach(function (s, i) {
      var tk = tokenize(s);
      var seen = {};
      var sc = 0;
      tk.forEach(function (t) {
        if (qset[t] && !seen[t]) {
          seen[t] = 1;
          sc++;
        }
      });
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    });
    var out = sentences[best].trim();
    var j = best + 1;
    while (out.length < max * 0.6 && j < sentences.length) out += ' ' + sentences[j++].trim();
    if (out.length > max) out = out.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
    return out;
  }
  function typeLabel(d) {
    if (d.t === 'p') return /^users\/personas\//.test(d.u) ? 'Persona' : /^ia\/persona\//.test(d.u) ? 'Persona lens' : 'Page';
    return TYPE_LABEL[d.t] || 'Result';
  }
  function href(d) {
    return ROOT + d.u;
  }
  function catName(c) {
    return (S.data.cats && S.data.cats[c]) || c || '';
  }

  // Adds an "Ask AI" button to the answer card. The AI chat (assets/js/ai) answers the same question from the same pages.
  function renderAnswer(top, q) {
    var html = renderAnswerBase(top, q);
    var btn = '<button class="btn btn--ghost btn--sm" type="button" data-pgx-ask="' + esc(q.raw) + '">Ask AI</button>';
    return html.replace(/<\/div><\/section>$/, btn + '</div></section>');
  }
  function renderAnswerBase(top, q) {
    var d = top.d;
    var url = href(d);
    if (d.t === 'q') {
      var items = (d.b || []).map(function (b) {
        return '<li>' + highlight(b, q.set) + '</li>';
      });
      return '<section class="answer" aria-label="Best answer"><h2>Answer · in one minute</h2><ul>' + items.join('') + '</ul><div class="from"><span>From <a href="' + url + '" data-result>' + esc(d.p) + '</a></span><button class="btn btn--ghost btn--sm" type="button" data-copy>Copy with source</button></div></section>';
    }
    if (d.t === 'y') {
      return '<section class="answer" aria-label="Acronym"><h2>Acronym · ' + esc(d.h) + '</h2><p>' + highlight(d.x, q.set) + '</p><div class="from"><a href="' + url + '" data-result>Open the acronym page →</a></div></section>';
    }
    if (d.t === 'g') {
      return '<section class="answer" aria-label="Definition"><h2>Glossary · ' + esc(d.h) + '</h2><p>' + highlight(d.x, q.set) + '</p><div class="from"><a href="' + url + '" data-result>Open in glossary →</a><button class="btn btn--ghost btn--sm" type="button" data-copy>Copy with source</button></div></section>';
    }
    return '<section class="answer" aria-label="Best passage"><h2>Best passage · ' + esc(typeLabel(d)) + '</h2><p>' + highlight(bestSnippet(d.x, q.set, 420), q.set) + '</p><div class="from"><span>' + esc(catName(d.c)) + ' › <a href="' + url + '" data-result>' + esc(d.p) + (d.h && d.h !== d.p ? ' — ' + esc(d.h) : '') + '</a></span><button class="btn btn--ghost btn--sm" type="button" data-copy>Copy with source</button></div></section>';
  }
  function renderResult(hit, q, idx) {
    var d = hit.d;
    var snip = d.t === 'q' ? (d.b || []).slice(0, 2).join(' ') : bestSnippet(d.x, q.set, 260);
    var title = d.t === 'q' ? d.h : d.t === 's' ? d.p : d.h || d.p;
    var sub = d.t === 's' && d.h ? d.h : d.t === 'q' ? d.p : '';
    return '<a class="result" id="res-' + idx + '" href="' + href(d) + '" data-result><div class="result__top"><span class="chip tone-grey">' + esc(typeLabel(d)) + '</span><span class="result__path">' + esc(catName(d.c)) + '</span></div><div class="result__title">' + highlight(title, q.set) + '</div>' + (sub ? '<div class="result__path">' + esc(sub) + '</div>' : '') + '<p class="result__text">' + highlight(snip, q.set) + '</p></a>';
  }

  /* ---------- UI controller ---------- */
  var RECENT_KEY = 'pg-oracle-recent';
  function recent() {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }
  function pushRecent(q) {
    try {
      var r = recent().filter(function (x) {
        return x !== q;
      });
      r.unshift(q);
      localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 6)));
    } catch (e) {
      /* ignore */
    }
  }

  function mount(root, opts) {
    opts = opts || {};
    var inline = !!opts.inline;
    root.innerHTML =
      '<div class="oracle-bar"><span aria-hidden="true">' + (window.PG_ICON_SEARCH || '🔎') + '</span>' +
      '<input type="search" aria-controls="oracle-list" aria-label="Ask a question or search" placeholder="Ask anything: Who owns PropertyGuru? Can foreigners buy in Thailand?" autocomplete="off" spellcheck="false">' +
      (inline ? '' : '<button class="close" type="button" aria-label="Close">Esc</button>') + '</div>' +
      '<div class="oracle-body"><div class="filter-row" role="group" aria-label="Filter results"></div><div id="oracle-list" role="region" aria-label="Results"></div><div class="visually-hidden" role="status" id="oracle-status"></div></div>';
    var input = root.querySelector('input');
    var list = root.querySelector('#oracle-list');
    var statusEl = root.querySelector('#oracle-status');
    var filters = root.querySelector('.filter-row');
    var active = null;
    var sel = -1;
    var last = { q: '', results: null };
    var cat = '';

    function chips() {
      var cats = [['', 'All']];
      var map = S.data.cats || {};
      ['company', 'business', 'finance', 'regulations', 'lending', 'competitors', 'countries', 'users', 'design', 'engineering', 'operations', 'sales', 'marketing', 'acronyms'].forEach(function (c) {
        if (map[c]) cats.push([c, map[c]]);
      });
      cats.push(['g', 'Glossary'], ['p', 'Personas'], ['f', 'Data']);
      filters.innerHTML = cats
        .map(function (c) {
          return '<button type="button" class="filter-chip" data-cat="' + c[0] + '" aria-pressed="' + (cat === c[0]) + '">' + esc(c[1]) + '</button>';
        })
        .join('');
    }

    function options() {
      return [].slice.call(list.querySelectorAll('[data-result]'));
    }
    function setSel(i) {
      var opts2 = options();
      if (!opts2.length) return;
      sel = (i + opts2.length) % opts2.length;
      opts2.forEach(function (o, k) {
        if (k === sel) o.setAttribute('data-active', 'true');
        else o.removeAttribute('data-active');
        if (!o.id) o.id = 'opt-' + k;
      });
      input.setAttribute('aria-activedescendant', opts2[sel].id);
      opts2[sel].scrollIntoView({ block: 'nearest' });
    }

    function empty() {
      var starters = (S.data.starters || []).slice(0, 8);
      var rec = recent();
      var html = '<p class="oracle-hint">Type a question or a keyword. The Oracle searches every page, persona, glossary term, competitor profile and data table in this knowledge base. Answers are extracted from sourced text, never invented.</p>';
      if (rec.length) html += '<div class="oracle-section-title">Recent</div><div class="oracle-suggest">' + rec.map(function (r) { return '<button type="button" class="q-chip" data-q="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div>';
      html += '<div class="oracle-section-title">Try asking</div><div class="oracle-suggest">' + starters.map(function (r) { return '<button type="button" class="q-chip" data-q="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div>';
      html += '<div class="oracle-section-title">Browse</div><div class="oracle-suggest">' + Object.keys(S.data.cats || {}).map(function (c) { return '<a class="q-chip" href="' + ROOT + c + '/index.html">' + esc(S.data.cats[c]) + '</a>'; }).join('') + '</div>';
      list.innerHTML = html;
      statusEl.textContent = '';
    }

    function run(raw, push) {
      raw = (raw || '').trim();
      sel = -1;
      input.removeAttribute('aria-activedescendant');
      if (!raw) {
        last = { q: '', results: null };
        empty();
        if (inline && opts.onQuery) opts.onQuery('');
        return;
      }
      var res = search(raw, { cat: cat });
      last = { q: raw, results: res };
      if (inline && opts.onQuery) opts.onQuery(raw);
      if (!res.hits.length) {
        list.innerHTML = '<div class="oracle-empty"><p><strong>No match for “' + esc(raw) + '”.</strong></p><p>Try fewer words, a country name, or a term from the glossary.</p></div>';
        statusEl.textContent = 'No match found';
        return;
      }
      var top = res.hits[0];
      var html = renderAnswer(top, res.q);
      var rest = res.hits.slice(1);
      html += '<div class="oracle-section-title">' + res.total + ' matching passages · showing ' + rest.length + ' more</div>';
      html += rest.map(function (h, i) { return renderResult(h, res.q, i + 1); }).join('');
      if (!inline) html += '<p class="oracle-hint"><a href="' + ROOT + 'oracle/index.html?q=' + encodeURIComponent(raw) + '">Open these results on the Oracle page →</a></p>';
      list.innerHTML = html;
      statusEl.textContent = res.total + ' matching passages';
      if (push) pushRecent(raw);
    }

    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        run(input.value, false);
      }, 90);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSel(sel + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSel(sel - 1);
      } else if (e.key === 'Enter') {
        var o = options();
        if (sel >= 0 && o[sel]) {
          e.preventDefault();
          pushRecent(input.value.trim());
          o[sel].click();
        } else if (o.length) {
          e.preventDefault();
          pushRecent(input.value.trim());
          run(input.value, true);
        }
      }
    });
    root.addEventListener('click', function (e) {
      var q = e.target.closest('[data-q]');
      if (q) {
        input.value = q.getAttribute('data-q');
        run(input.value, true);
        input.focus();
        return;
      }
      var c = e.target.closest('[data-cat]');
      if (c) {
        cat = c.getAttribute('data-cat') === cat ? '' : c.getAttribute('data-cat');
        chips();
        run(input.value, false);
        return;
      }
      var cp = e.target.closest('[data-copy]');
      if (cp && last.results && last.results.hits.length) {
        var d = last.results.hits[0].d;
        var text = 'Q: ' + last.q + '\nA: ' + (d.t === 'q' ? (d.b || []).map(function (b) { return '- ' + b; }).join('\n') : bestSnippet(d.x, last.results.q.set, 600)) + '\nSource: ' + d.p + ' — ' + new URL(href(d), location.href).href;
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { cp.textContent = 'Copied'; }, function () {
          var ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); cp.textContent = 'Copied'; } catch (err) { /* ignore */ }
          ta.remove();
        });
        return;
      }
      var link = e.target.closest('a[data-result]');
      if (link && input.value.trim()) pushRecent(input.value.trim());
      if (e.target.closest('.close') && opts.onClose) opts.onClose();
    });

    chips();
    empty();
    return {
      input: input,
      ask: function (q) {
        input.value = q;
        run(q, true);
      },
      focus: function () {
        input.focus();
        input.select();
      },
      refresh: function () {
        chips();
        run(input.value, false);
      },
    };
  }

  /* ---------- Overlay (all pages) ---------- */
  var overlay = null;
  var ctrl = null;
  var lastFocus = null;
  function openOverlay(q) {
    lastFocus = document.activeElement;
    loadIndex(function () {
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'oracle-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Ask the Oracle');
        var panel = document.createElement('div');
        panel.className = 'oracle-panel';
        overlay.appendChild(panel);
        document.body.appendChild(overlay);
        ctrl = mount(panel, { onClose: closeOverlay });
        overlay.addEventListener('mousedown', function (e) {
          if (e.target === overlay) closeOverlay();
        });
        overlay.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeOverlay();
          } else if (e.key === 'Tab') {
            var f = [].slice.call(overlay.querySelectorAll('input,button,a[href]')).filter(function (x) { return x.offsetParent !== null; });
            if (!f.length) return;
            var first = f[0];
            var lastEl = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
            else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
          }
        });
      }
      overlay.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      if (q) ctrl.ask(q);
      else ctrl.refresh();
      ctrl.focus();
    });
  }
  function closeOverlay() {
    if (!overlay) return;
    overlay.classList.remove('is-open');
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var ask = e.target.closest('[data-ask]');
    var open = e.target.closest('[data-open-oracle]');
    var onPage = document.body.classList.contains('oracle-page');
    if (ask) {
      e.preventDefault();
      if (onPage && window.__oraclePage) window.__oraclePage.ask(ask.getAttribute('data-ask'));
      else openOverlay(ask.getAttribute('data-ask'));
    } else if (open) {
      e.preventDefault();
      if (onPage && window.__oraclePage) window.__oraclePage.focus();
      else openOverlay();
    }
  });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    var onPage = document.body.classList.contains('oracle-page');
    if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (onPage && window.__oraclePage) window.__oraclePage.focus();
      else openOverlay();
    }
  });

  // Hero search form on the home page: use overlay instead of navigating when index can load.
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('form.ask-box');
    if (!f) return;
    // default GET navigation to oracle/index.html?q=... works without JS; nothing to do.
  });

  /* ---------- Oracle page ---------- */
  function initPage() {
    var host = document.getElementById('oracle-root');
    if (!host) return;
    document.body.classList.add('oracle-page');
    loadIndex(function () {
      var panel = document.createElement('div');
      panel.className = 'oracle-panel oracle-panel--inline';
      panel.style.boxShadow = 'var(--shadow-md)';
      panel.style.border = '1px solid var(--line)';
      host.innerHTML = '';
      host.appendChild(panel);
      var c = mount(panel, {
        inline: true,
        onQuery: function (q) {
          try {
            var u = new URL(location.href);
            if (q) u.searchParams.set('q', q);
            else u.searchParams.delete('q');
            history.replaceState(null, '', u.toString());
          } catch (e) { /* file:// may block */ }
        },
      });
      window.__oraclePage = c;
      var q = new URLSearchParams(location.search).get('q');
      if (q) c.ask(q);
      else c.input.focus();
    });
  }

  // Warm the index shortly after load so the first search is instant.
  function warm() {
    if (S.ready || S.loading) return;
    loadIndex(function () {});
  }
  document.addEventListener('DOMContentLoaded', function () {
    var icon = document.querySelector('.search-trigger svg');
    window.PG_ICON_SEARCH = icon ? icon.outerHTML : '';
    initPage();
    var t = document.querySelector('.search-trigger');
    if (t) {
      t.addEventListener('mouseenter', warm, { once: true });
      t.addEventListener('focus', warm, { once: true });
    }
    document.querySelectorAll('[data-oracle-input]').forEach(function (i) {
      i.addEventListener('focus', warm, { once: true });
    });
    if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 4000 });
    else setTimeout(warm, 2500);
  });
  window.PGOracle = { search: search, open: openOverlay, ready: function (cb) { loadIndex(cb); } };
})();
