/* PropertyGuru Oracle: prototype viewer. Mounts reconstructed screens (PGProto) in a shadow root inside a device frame.
   Data: window.PG_PROTO[id] (steps, stages, node labels). State lives in the URL hash: #f=app&s=3 */
(function () {
  'use strict';
  var root = document.getElementById('vw');
  if (!root || !window.PGProto || !window.PG_PROTO) return;
  var D = window.PG_PROTO[root.getAttribute('data-id')];
  if (!D) return;
  var R = window.PG_ROOT || '';
  var SIZES = { web: [1440, 900], mweb: [390, 697], app: [390, 797] };
  var FNAME = { web: 'Desktop web', mweb: 'Mobile web', app: 'App' };
  var ST = {
    observed: ['Observed', 'Rebuilt from something seen in a dated capture, page data or store frame.'],
    reported: ['Reported', 'Rebuilt from a source that describes it (help centre, store text) without a screenshot.'],
    inferred: ['Inferred', 'A reasoned guess. Treat this screen as a hypothesis.'],
    external: ['Off-platform', 'This happens outside PropertyGuru. The screen is a neutral illustration of that site or app.'],
    proposed: ['Proposed', 'Part of the loan concept in this Oracle. It does not exist in PropertyGuru today.'],
    absent: ['Not available', 'Evidence shows this does not exist in this medium. The screen shows the nearest equivalent.'],
    unknown: ['Unknown', 'Could not be checked. The screen is a placeholder.']
  };
  var LET = { o: 'observed', r: 'reported', i: 'inferred', a: 'absent', u: 'unknown', p: 'proposed', '-': 'inferred' };
  var el = function (id) { return document.getElementById(id); };
  var stage = el('vw-stage'), wrap = el('vw-wrap'), panel = el('vw-panel'), listEl = el('vw-steps'), live = el('vw-live'), count = el('vw-count');
  var state = { f: 'web', s: 0, actual: false };
  var shadow = null, mountEl = null, devEl = null, toastT = 0;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    h.split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0] === 'f' && SIZES[p[1]]) state.f = p[1];
      if (p[0] === 's') { var n = parseInt(p[1], 10); if (n >= 1 && n <= D.steps.length) state.s = n - 1; }
      if (p[0] === 'a' && p[1] === '1') state.actual = true;
    });
  }
  function writeHash() {
    var h = 'f=' + state.f + '&s=' + (state.s + 1) + (state.actual ? '&a=1' : '');
    try { history.replaceState(null, '', '#' + h); } catch (e) { /* file:// or sandbox */ }
  }

  // ---------- device frames ----------
  var ICONS = {
    signal: '<svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>',
    wifi: '<svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><path d="M8 11.2 5.8 9a3.1 3.1 0 0 1 4.4 0zM3.6 6.8a6.2 6.2 0 0 1 8.8 0l-1.3 1.3a4.4 4.4 0 0 0-6.2 0zM1.2 4.4a9.6 9.6 0 0 1 13.6 0l-1.3 1.3a7.8 7.8 0 0 0-11 0z"/></svg>',
    batt: '<svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><rect x=".5" y=".5" width="22" height="11" rx="3" fill="none" stroke="currentColor" opacity=".5"/><rect x="2" y="2" width="19" height="8" rx="2"/><rect x="23.5" y="4" width="2" height="4" rx="1" opacity=".5"/></svg>'
  };
  function statusBar() { return '<div class="dv-status" aria-hidden="true"><span class="dv-time">9:41</span><span class="dv-island"></span><span class="dv-sys">' + ICONS.signal + ICONS.wifi + ICONS.batt + '</span></div>'; }
  function lockIcon() { return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>'; }
  function buildDevice(f, step) {
    var sz = SIZES[f], url = (step.url || '').replace(/^https?:\/\//, '');
    var host = url.split('/')[0];
    var screen = '<div class="dv-screen" id="vw-screen" style="width:' + sz[0] + 'px;height:' + sz[1] + 'px"></div>';
    if (f === 'web') {
      return '<div class="dv dv--web" style="width:' + (sz[0] + 2) + 'px"><div class="dv-chrome" aria-hidden="true"><div class="dv-strip"><span class="dv-dots"><i></i><i></i><i></i></span><span class="dv-tab">' + esc(host || 'PropertyGuru') + '</span></div><div class="dv-bar"><div class="dv-url">' + lockIcon() + '<span>' + esc(url || host) + '</span></div></div></div>' + screen + '</div>';
    }
    if (f === 'mweb') {
      return '<div class="dv dv--phone"><div class="dv-in" style="width:390px">' + statusBar() + screen + '<div class="dv-safari" aria-hidden="true"><div class="dv-safari__bar"><span>aA</span><b>' + lockIcon() + ' <span class="dv-host">' + esc(host) + '</span></b><span>&#8635;</span></div><i class="dv-home"></i></div></div></div>';
    }
    return '<div class="dv dv--phone"><div class="dv-in" style="width:390px">' + statusBar() + screen + '<i class="dv-home dv-home--over"></i></div></div>';
  }
  function devSize(f) {
    var sz = SIZES[f];
    if (f === 'web') return [sz[0] + 2, sz[1] + 86];
    if (f === 'mweb') return [390 + 24, 47 + sz[1] + 100 + 24];
    return [390 + 24, 47 + sz[1] + 24];
  }
  function fit() {
    if (!devEl) return;
    var sz = devSize(state.f), k = 1;
    var full = document.fullscreenElement === wrap || wrap.classList.contains('is-full');
    if (!state.actual) {
      var W = Math.max(280, stage.clientWidth - 2);
      var H = full ? window.innerHeight - 24 : Math.max(480, Math.min(window.innerHeight - 190, 900));
      k = state.f === 'web' && !full ? Math.min(1, W / sz[0]) : Math.min(1, W / sz[0], H / sz[1]);
    }
    devEl.style.transform = 'scale(' + k + ')';
    devEl.parentNode.style.width = Math.round(sz[0] * k) + 'px';
    devEl.parentNode.style.height = Math.round(sz[1] * k) + 'px';
    stage.classList.toggle('is-actual', state.actual);
    var sc = el('vw-scale');
    if (sc) sc.textContent = state.actual ? 'Actual size (1:1)' : 'Scaled to ' + Math.round(k * 100) + '% to fit';
    state.k = k;
  }

  // ---------- screens ----------
  function specFor(step, f) {
    var base = step.screen, o = (step.fmt && step.fmt[f]) || {};
    var spec = { layout: base.layout, brand: base.brand, hot: o.hot || base.hot, ov: o.ov !== undefined ? o.ov : base.ov, p: {} };
    var k;
    for (k in base.p) spec.p[k] = base.p[k];
    if (o.p) for (k in o.p) spec.p[k] = o.p[k];
    return spec;
  }
  function ensureShadow() {
    var host = el('vw-screen');
    shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : null;
    if (!shadow) { host.textContent = 'This browser cannot show the prototype.'; return; }
    shadow.innerHTML = '<link rel="stylesheet" href="' + R + 'assets/css/proto.css"><div id="mount" style="visibility:hidden"></div>';
    mountEl = shadow.getElementById('mount');
    var link = shadow.querySelector('link');
    var ready = function () { mountEl.style.visibility = ''; scrollHot(); };
    link.addEventListener('load', ready);
    link.addEventListener('error', ready);
    if (link.sheet) ready();
    shadow.addEventListener('click', onClick);
    shadow.addEventListener('keydown', onKey);
  }
  function scrollHot() {
    if (!mountEl) return;
    var hot = mountEl.querySelector('[data-hot]');
    var sc = mountEl.querySelector('.pf-scroll');
    if (!hot || !sc) return;
    var k = state.k || 1;
    var r = hot.getBoundingClientRect(), v = sc.getBoundingClientRect();
    var top = (r.top - v.top) / k, bot = (r.bottom - v.top) / k;
    if (bot > sc.clientHeight - 8 || top < 8) sc.scrollTop = Math.max(0, sc.scrollTop + top - sc.clientHeight / 2 + (bot - top) / 2);
  }
  function mount() {
    if (!mountEl) return;
    var step = D.steps[state.s];
    mountEl.innerHTML = window.PGProto.render(specFor(step, state.f), state.f);
    var pf = mountEl.firstElementChild;
    if (pf) pf.classList.add('pf-enter');
    scrollHot();
  }
  function toast(msg) {
    var pf = mountEl && mountEl.firstElementChild;
    if (!pf) return;
    var old = pf.querySelector('.pf-toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'pf-toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    pf.appendChild(t);
    clearTimeout(toastT);
    toastT = setTimeout(function () { if (t.parentNode) t.remove(); }, 2600);
    live.textContent = msg;
  }
  function onClick(e) {
    var t = e.target;
    if (t.closest('[data-hot]')) { e.preventDefault(); go(state.s + 1); return; }
    var tab = t.closest('.pf-tab, .pf-sc__tab, .pf-sugtabs button, .pf-seg__b');
    if (tab) {
      var group = tab.parentNode;
      Array.prototype.forEach.call(group.children, function (c) { c.classList.remove('is-active', 'is-on'); c.setAttribute('aria-selected', 'false'); c.setAttribute('aria-pressed', 'false'); });
      tab.classList.add(tab.classList.contains('pf-seg__b') || group.classList.contains('pf-sugtabs') ? 'is-on' : 'is-active');
      tab.setAttribute('aria-selected', 'true'); tab.setAttribute('aria-pressed', 'true');
      e.preventDefault();
      return;
    }
    var sw = t.closest('.pf-sw');
    if (sw) { var on = !sw.classList.contains('is-on'); sw.classList.toggle('is-on', on); sw.setAttribute('aria-checked', on); e.preventDefault(); return; }
    var pill = t.closest('.pf-pill[aria-pressed]');
    if (pill) { var pr = pill.classList.toggle('is-on'); pill.setAttribute('aria-pressed', pr); e.preventDefault(); return; }
    if (t.closest('a,button,input,.pf-input,.pf-sc__input,.pf-srp__input,.pf-lc,.pf-pc,.pf-ac')) {
      e.preventDefault();
      toast('That control is not part of this journey. Follow the pulsing blue target.');
    }
  }
  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-hot]') && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') {
      e.preventDefault();
      go(state.s + 1);
    }
  }

  // ---------- panel ----------
  var EMO = ['', 'Frustrated', 'Uneasy', 'Neutral', 'Positive', 'Delighted'];
  function chip(letter, label) { var w = LET[letter] || 'unknown'; return '<span class="vw-chip vw-chip--' + w + '" title="' + esc(ST[w][1]) + '"><b>' + esc(letter === '-' ? 'n/a' : letter.toUpperCase()) + '</b>' + esc(label) + '</span>'; }
  function list(a) { return a && a.length ? '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  function renderPanel() {
    var step = D.steps[state.s], st = D.stages[step.stage] || {}, f = state.f;
    var kind = step.st[f], info = ST[kind] || ST.unknown;
    var med = step.ns[f] || '';
    var nodes = step.nodes.map(function (id, i) {
      var l = (D.nl && D.nl[id]) || id;
      return '<li><a href="' + R + 'ia/explorer.html#n=' + encodeURIComponent(id) + '">' + chip(med.charAt(i) || 'u', l) + '</a></li>';
    }).join('');
    var mix = ['web', 'mweb', 'app'].map(function (x) { var w = step.st[x]; return '<li class="' + (x === f ? 'is-now' : '') + '"><span>' + FNAME[x] + '</span><b class="vw-dot vw-dot--' + w + '"></b>' + esc(ST[w][0]) + '</li>'; }).join('');
    var html = '<p class="vw-stagelab">Stage ' + (step.stage + 1) + ' of ' + D.stages.length + ': ' + esc(st.n || '') + '</p>';
    html += '<h2 class="vw-title">' + esc(step.title) + '</h2><p class="vw-story">' + esc(step.story) + '</p>';
    html += '<div class="vw-ev vw-ev--' + kind + '"><b>' + esc(info[0]) + ' in ' + FNAME[f].toLowerCase() + '</b><span>' + esc(info[1]) + (step.ext ? ' Site shown: ' + esc(step.ext) + '.' : '') + '</span></div>';
    if (step.note) html += '<p class="vw-note"><b>Design note.</b> ' + esc(step.note) + '</p>';
    html += '<ul class="vw-mix" aria-label="Evidence in each format">' + mix + '</ul>';
    if (nodes) html += '<h3 class="vw-h">Where this lives in the information architecture</h3><ul class="vw-nodes">' + nodes + '</ul>';
    if (step.opp) html += '<h3 class="vw-h">What a loan companion adds here</h3><p class="vw-opp">' + esc(step.opp) + '</p>';
    if (step.src && step.src.length) html += '<h3 class="vw-h">Sources for this step</h3><ul class="vw-src">' + step.src.map(function (s) { return '<li><a href="' + esc(s.u) + '" target="_blank" rel="noopener noreferrer">' + esc(s.t) + '</a>' + (s.p ? ' <span>' + esc(s.p) + (s.d ? ', ' + esc(s.d) : '') + '</span>' : '') + '</li>'; }).join('') + '</ul>';
    var ctx = '';
    if (st.g) ctx += '<p><b>Goal.</b> ' + esc(st.g) + '</p>';
    if (st.e) ctx += '<p><b>How it feels.</b> ' + esc(EMO[st.e] || '') + ' (' + st.e + ' of 5)</p>';
    if (st.pain && st.pain.length) ctx += '<p><b>Pain points</b></p>' + list(st.pain);
    if (st.opp && st.opp.length) ctx += '<p><b>Opportunities</b></p>' + list(st.opp);
    if (st.role) ctx += '<p><b>PropertyGuru’s role.</b> ' + esc(st.role) + '</p>';
    if (st.tp && st.tp.length) ctx += '<p><b>Touchpoints.</b> ' + esc(st.tp.join('; ')) + '</p>';
    if (ctx) html += '<details class="vw-ctx"' + (state.sOpen ? ' open' : '') + '><summary>About this stage of the journey</summary>' + ctx + '</details>';
    panel.innerHTML = html;
    var det = panel.querySelector('.vw-ctx');
    if (det) det.addEventListener('toggle', function () { state.sOpen = det.open; });
  }
  function renderList() {
    var out = '', last = -1;
    D.steps.forEach(function (s, i) {
      if (s.stage !== last) { if (last >= 0) out += '</ol></li>'; out += '<li class="vw-grp"><span class="vw-grp__n">' + esc((D.stages[s.stage] || {}).n || '') + '</span><ol>'; last = s.stage; }
      out += '<li><button type="button" data-i="' + i + '" class="vw-stepbtn' + (i === state.s ? ' is-now' : '') + '"' + (i === state.s ? ' aria-current="step"' : '') + '><b class="vw-dot vw-dot--' + s.st[state.f] + '"></b><span class="vw-sn">' + (i + 1) + '</span><span>' + esc(s.title) + '</span></button></li>';
    });
    listEl.innerHTML = out + (last >= 0 ? '</ol></li>' : '');
    listEl.querySelectorAll('.vw-stepbtn').forEach(function (b) { b.addEventListener('click', function () { go(parseInt(b.getAttribute('data-i'), 10)); }); });
  }
  function updateChrome() {
    var step = D.steps[state.s];
    count.textContent = 'Step ' + (state.s + 1) + ' of ' + D.steps.length;
    ['web', 'mweb', 'app'].forEach(function (x) { root.classList.toggle('is-f-' + x, x === state.f); });
    root.querySelectorAll('[data-f]').forEach(function (b) { var on = b.getAttribute('data-f') === state.f; b.setAttribute('aria-selected', on); b.classList.toggle('is-on', on); });
    var prev = root.querySelector('[data-act="prev"]'), next = root.querySelector('[data-act="next"]');
    prev.disabled = state.s === 0;
    next.disabled = state.s === D.steps.length - 1;
    var chk = root.querySelector('[data-act="actual"]');
    chk.checked = state.actual;
    live.textContent = 'Step ' + (state.s + 1) + ' of ' + D.steps.length + ': ' + step.title;
  }

  // ---------- control ----------
  function build() {
    var step = D.steps[state.s];
    var holder = el('vw-holder');
    holder.innerHTML = buildDevice(state.f, step);
    devEl = holder.firstElementChild;
    ensureShadow();
  }
  function updateUrl(step) {
    var url = (step.url || '').replace(/^https?:\/\//, ''), host = url.split('/')[0];
    var u = devEl.querySelector('.dv-url span'), t = devEl.querySelector('.dv-tab'), m = devEl.querySelector('.dv-host');
    if (u) u.textContent = url || host;
    if (t) t.textContent = host || 'PropertyGuru';
    if (m) m.textContent = host;
  }
  function go(i) {
    if (i < 0) i = 0;
    if (i >= D.steps.length) { toast('End of this journey. Use Restart to go again.'); return; }
    state.s = i;
    renderAll();
  }
  function renderAll() {
    updateUrl(D.steps[state.s]);
    mount();
    renderPanel(); renderList(); updateChrome(); fit(); writeHash();
  }
  function setFormat(f) {
    if (f === state.f) return;
    state.f = f;
    build(); renderAll();
  }
  function bind() {
    root.querySelectorAll('[data-f]').forEach(function (b) { b.addEventListener('click', function () { setFormat(b.getAttribute('data-f')); }); });
    root.querySelector('[data-act="prev"]').addEventListener('click', function () { go(state.s - 1); });
    root.querySelector('[data-act="next"]').addEventListener('click', function () { go(state.s + 1); });
    root.querySelector('[data-act="restart"]').addEventListener('click', function () { go(0); });
    root.querySelector('[data-act="actual"]').addEventListener('change', function (e) { state.actual = e.target.checked; fit(); writeHash(); });
    var fs = root.querySelector('[data-act="full"]');
    fs.addEventListener('click', function () {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (wrap.requestFullscreen) wrap.requestFullscreen().catch(function () { wrap.classList.toggle('is-full'); fit(); });
      else { wrap.classList.toggle('is-full'); fit(); }
    });
    document.addEventListener('fullscreenchange', function () { fit(); });
    window.addEventListener('resize', function () { fit(); });
    window.addEventListener('hashchange', function () { var a = state.f; readHash(); if (a !== state.f) build(); renderAll(); });
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(state.s + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(state.s - 1); }
    });
    root.classList.add('is-ready');
  }

  readHash();
  bind();
  build();
  renderAll();
})();
