/* PropertyGuru Oracle: acronym explorer and text decoder. Needs window.PG_ACRONYMS (acronyms.js). */
(function () {
  'use strict';
  var DATA = window.PG_ACRONYMS || [];
  var resEl = document.getElementById('acr-results');
  if (!resEl || !DATA.length) return;
  var qEl = document.getElementById('acr-q');
  var sortEl = document.getElementById('acr-sort');
  var countEl = document.getElementById('acr-count');
  var azEl = document.getElementById('acr-az');
  var moreEl = document.getElementById('acr-more');
  var staticEl = document.getElementById('acr-static');
  if (staticEl) staticEl.hidden = true;

  var DOMAINS = { property: 'Property', lending: 'Lending', regulation: 'Regulation', tax: 'Tax', legal: 'Legal', finance: 'Finance', markets: 'Markets', company: 'Company', 'portal-business': 'Portal business', 'product-tech': 'Product & tech', 'design-ux': 'Design & UX', 'data-ai': 'Data & AI', general: 'General' };
  var KINDS = { acronym: 'Acronym', initialism: 'Initialism', abbreviation: 'Abbreviation', shorthand: 'Industry shorthand', 'local-term': 'Local term', brand: 'Brand', ticker: 'Ticker' };
  var CTRY = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia', GLOBAL: 'Global' };
  var PAGE = 60;

  var st = { q: '', d: '', c: '', k: '', m: false, u: false, letter: '', sort: 'rel', shown: PAGE };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').toLowerCase();
  }
  function letterOf(a) {
    var c = a.charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : '#';
  }
  DATA.forEach(function (e) {
    e._hay = norm([e.a, e.e, e.p, e.l, e.x, e.w, e.d.join(' '), e.c.join(' ')].join(' '));
    e._ex = norm(e.e);
    e._l = letterOf(e.a);
  });

  /* ----- hash state ----- */
  function readHash() {
    var h = (location.hash || '').replace(/^#/, '');
    h.split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (!p[0]) return;
      var v = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
      if (p[0] === 'q') st.q = v;
      else if (p[0] === 'd' || p[0] === 'c' || p[0] === 'k' || p[0] === 'letter') st[p[0]] = v;
      else if (p[0] === 'm') st.m = v === '1';
      else if (p[0] === 'u') st.u = v === '1';
      else if (p[0] === 'sort') st.sort = v;
    });
  }
  function writeHash() {
    var parts = [];
    if (st.q) parts.push('q=' + encodeURIComponent(st.q));
    ['d', 'c', 'k', 'letter'].forEach(function (k) {
      if (st[k]) parts.push(k + '=' + encodeURIComponent(st[k]));
    });
    if (st.m) parts.push('m=1');
    if (st.u) parts.push('u=1');
    if (st.sort !== 'rel') parts.push('sort=' + st.sort);
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search);
  }

  /* ----- search ----- */
  function score(e, toks, raw) {
    var s = 0;
    var a = norm(e.a);
    if (a === raw) s += 200;
    else if (a.indexOf(raw) === 0) s += 90;
    else if (raw.length > 1 && a.indexOf(raw) >= 0) s += 40;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (a === t) s += 120;
      else if (a.indexOf(t) === 0) s += 50;
      if (e._ex.indexOf(t) >= 0) s += 30;
      if (norm(e.l).indexOf(t) >= 0) s += 25;
      if (norm(e.p).indexOf(t) >= 0) s += 12;
      if (e._hay.indexOf(t) >= 0) s += 4;
    }
    if (e._ex === raw) s += 150;
    return s + Math.min(10, e.u);
  }
  function tokens(q) {
    return norm(q)
      .replace(/^(what('| i)?s|what does|what is|meaning of|define|explain)\s+/, '')
      .replace(/\s+(stand for|mean|means)\??$/, '')
      .replace(/[?]/g, '')
      .split(/\s+/)
      .filter(Boolean);
  }
  function matches() {
    var toks = tokens(st.q);
    var raw = toks.join(' ');
    var out = [];
    for (var i = 0; i < DATA.length; i++) {
      var e = DATA[i];
      if (st.d && e.d.indexOf(st.d) < 0) continue;
      if (st.c && e.c.indexOf(st.c) < 0) continue;
      if (st.k && e.k !== st.k) continue;
      if (st.m && e.h < 2) continue;
      if (st.u && !e.u) continue;
      if (st.letter && e._l !== st.letter) continue;
      if (toks.length) {
        var ok = true;
        for (var j = 0; j < toks.length; j++) if (e._hay.indexOf(toks[j]) < 0) ok = false;
        if (!ok) continue;
        out.push([score(e, toks, raw), e]);
      } else out.push([0, e]);
    }
    var sort = st.sort === 'rel' && !toks.length ? 'az' : st.sort;
    if (sort === 'rel') out.sort(function (a, b) { return b[0] - a[0] || a[1].a.localeCompare(b[1].a); });
    else if (sort === 'used') out.sort(function (a, b) { return b[1].u - a[1].u || a[1].a.localeCompare(b[1].a); });
    else out.sort(function (a, b) { return a[1].a.localeCompare(b[1].a, 'en', { numeric: true, sensitivity: 'base' }) || a[1].e.localeCompare(b[1].e); });
    return out.map(function (x) { return x[1]; });
  }

  /* ----- render ----- */
  function card(e) {
    var tags = e.d.map(function (d) { return '<span class="chip">' + esc(DOMAINS[d] || d) + '</span>'; }).join(' ') + ' ' + e.c.map(function (c) { return '<span class="chip tone-blue">' + esc(CTRY[c] || c) + '</span>'; }).join(' ');
    return '<article class="acr-item"><header><h2><a href="' + esc(e.s) + '.html"><span class="acr-a">' + esc(e.a) + '</span></a> <span class="acr-e">' + esc(e.e) + '</span></h2><div class="acr-tags"><span class="chip chip--kind">' + esc(KINDS[e.k] || e.k) + '</span> ' + tags + (e.h > 1 ? ' <span class="chip chip--multi" title="These letters have several meanings">' + e.h + ' meanings</span>' : '') + '</div></header>' +
      '<p class="acr-p">' + esc(e.p) + '</p>' + (e.l ? '<p class="acr-l"><strong>Local name:</strong> ' + esc(e.l) + '</p>' : '') +
      '<details><summary>In context, and why it matters</summary><p class="acr-x">' + esc(e.x) + '</p><p><strong>Why it matters:</strong> ' + esc(e.w) + '</p>' + (e.f ? '<p><code>' + esc(e.f) + '</code></p>' : '') + '</details>' +
      '<footer><a href="' + esc(e.s) + '.html">Open page' + (e.u ? ' · used on ' + e.u + (e.u === 1 ? ' page' : ' pages') : '') + ' →</a><button type="button" class="linkbtn" data-copy="' + esc(e.a + ' = ' + e.e) + '">Copy</button></footer></article>';
  }
  var current = [];
  function render() {
    current = matches();
    countEl.textContent = current.length + (current.length === 1 ? ' match' : ' matches');
    var slice = current.slice(0, st.shown);
    resEl.innerHTML = slice.length ? slice.map(card).join('') : '<div class="callout callout--grey"><p><span class="callout__label">No match</span> Nothing matches. Try fewer words, a different spelling, or clear a filter. The Oracle search (press /) also looks inside pages.</p></div>';
    moreEl.hidden = current.length <= st.shown;
    if (!moreEl.hidden) moreEl.textContent = 'Show ' + Math.min(PAGE, current.length - st.shown) + ' more (' + (current.length - st.shown) + ' left)';
    [].forEach.call(document.querySelectorAll('.acr-filters .filter-chip'), function (b) {
      var f = b.getAttribute('data-f');
      var v = b.getAttribute('data-v');
      var on = f === 'm' ? st.m : f === 'u' ? st.u : st[f] === v;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderAz();
  }
  function renderAz() {
    var counts = {};
    var tmp = st.letter;
    st.letter = '';
    matchesForAz().forEach(function (e) { counts[e._l] = (counts[e._l] || 0) + 1; });
    st.letter = tmp;
    var letters = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    azEl.innerHTML = '<button type="button" class="az' + (!st.letter ? ' on' : '') + '" data-l="">All</button>' + letters.map(function (l) {
      return '<button type="button" class="az' + (st.letter === l ? ' on' : '') + '" data-l="' + l + '"' + (counts[l] ? '' : ' disabled') + '>' + l + '</button>';
    }).join('');
  }
  function matchesForAz() {
    var keep = st.letter;
    st.letter = '';
    var m = matches();
    st.letter = keep;
    return m;
  }
  function refresh(resetShown) {
    if (resetShown !== false) st.shown = PAGE;
    writeHash();
    render();
  }

  /* ----- events ----- */
  var timer;
  qEl.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      st.q = qEl.value.trim();
      refresh();
    }, 120);
  });
  sortEl.addEventListener('change', function () {
    st.sort = sortEl.value;
    refresh();
  });
  document.querySelector('.acr-filters').addEventListener('click', function (e) {
    var b = e.target.closest('.filter-chip');
    if (!b) return;
    var f = b.getAttribute('data-f');
    var v = b.getAttribute('data-v');
    if (f === 'm') st.m = !st.m;
    else if (f === 'u') st.u = !st.u;
    else st[f] = st[f] === v ? '' : v;
    refresh();
  });
  azEl.addEventListener('click', function (e) {
    var b = e.target.closest('.az');
    if (!b || b.disabled) return;
    st.letter = b.getAttribute('data-l');
    refresh();
  });
  moreEl.addEventListener('click', function () {
    st.shown += PAGE;
    refresh(false);
  });
  resEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function () {
      b.textContent = 'Copied';
      setTimeout(function () { b.textContent = 'Copy'; }, 1400);
    });
  });
  window.addEventListener('hashchange', function () {
    st = { q: '', d: '', c: '', k: '', m: false, u: false, letter: '', sort: 'rel', shown: PAGE };
    readHash();
    qEl.value = st.q;
    sortEl.value = st.sort;
    render();
  });

  /* ----- decoder ----- */
  var CTX = {
    lending: ['lending', 'regulation', 'tax', 'property', 'legal', 'finance'],
    property: ['property', 'legal', 'regulation', 'tax', 'lending'],
    finance: ['finance', 'markets', 'company', 'portal-business'],
    tech: ['product-tech', 'data-ai', 'design-ux', 'general'],
    portal: ['portal-business', 'finance', 'company'],
  };
  var byKey = {};
  DATA.forEach(function (e) {
    (byKey[e.a.toLowerCase()] = byKey[e.a.toLowerCase()] || []).push(e);
  });
  var names = Object.keys(byKey).filter(function (k) { return k.length >= 2; }).map(function (k) { return byKey[k][0].a; }).sort(function (a, b) { return b.length - a.length; });
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var re = names.length ? new RegExp('(?<![A-Za-z0-9])(?:' + names.map(reEsc).join('|') + ')(?![A-Za-z0-9])', 'g') : null;
  function best(list, ctx) {
    var pref = CTX[ctx] || [];
    var b = list[0];
    var bs = -1;
    list.forEach(function (e) {
      var s = 0;
      e.d.forEach(function (d) {
        var i = pref.indexOf(d);
        if (i >= 0) s = Math.max(s, (pref.length - i) * 2);
      });
      s += Math.min(3, e.u / 3);
      if (s > bs) { bs = s; b = e; }
    });
    return b;
  }
  function decode() {
    var text = document.getElementById('acr-text').value;
    var ctx = document.getElementById('acr-ctx').value;
    var out = document.getElementById('acr-dec-out');
    if (!text.trim()) {
      out.innerHTML = '<p class="muted">Paste some text first.</p>';
      return;
    }
    var seen = {};
    var order = [];
    var html = '';
    var last = 0;
    var m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      var key = m[0].toLowerCase();
      var list = byKey[key];
      if (!list) continue;
      html += esc(text.slice(last, m.index)) + '<mark class="acr-hit" title="' + esc(best(list, ctx).e) + '">' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
      if (!seen[key]) {
        seen[key] = true;
        order.push(key);
      }
    }
    html += esc(text.slice(last));
    if (!order.length) {
      out.innerHTML = '<p class="muted">No known acronyms found in that text.</p>';
      return;
    }
    out.innerHTML = '<div class="acr-dec-text">' + html.replace(/\n/g, '<br>') + '</div><p class="muted">' + order.length + ' acronym' + (order.length === 1 ? '' : 's') + ' found.</p><dl class="acr-dec-list">' + order.map(function (k) {
      var list = byKey[k];
      var b = best(list, ctx);
      var alts = list.filter(function (x) { return x !== b; });
      return '<div><dt><a href="' + esc(b.s) + '.html">' + esc(b.a) + '</a></dt><dd><strong>' + esc(b.e) + '.</strong> ' + esc(b.p) + (alts.length ? '<br><span class="muted">Other meanings: ' + alts.map(function (x) { return '<a href="' + esc(x.s) + '.html">' + esc(x.e) + '</a>'; }).join(' · ') + '</span>' : '') + '</dd></div>';
    }).join('') + '</dl>';
  }
  var dec = document.getElementById('acr-decode');
  if (dec && re) dec.addEventListener('click', decode);

  /* ----- start ----- */
  readHash();
  qEl.value = st.q;
  sortEl.value = st.sort;
  render();
})();
