/* PropertyGuru Oracle: home-loan journey explorer and personal tracker. Needs window.PG_JOURNEYS (lending-journeys.js). */
(function () {
  'use strict';
  var DATA = window.PG_JOURNEYS || { journeys: {}, personas: [] };
  var explorer = document.getElementById('pg-journeys');
  var tracker = document.getElementById('pg-tracker');
  var ROOT = window.PG_ROOT || '';
  var COUNTRY = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia' };
  var SCENARIO = { 'first-time-buyer': 'First-time buyer', upgrader: 'Upgrader', investor: 'Investor', 'foreign-buyer': 'Foreign buyer', refinance: 'Refinance', 'off-plan': 'Off-plan or new launch', 'public-housing': 'Public or subsidised housing', 'self-employed': 'Self-employed or irregular income', 'seller-with-loan': 'Selling with a mortgage', 'second-home': 'Second home', other: 'Other' };
  var PHASE = { prepare: 'Prepare', apply: 'Apply', approve: 'Approval', legal: 'Legal', complete: 'Completion', after: 'After completion', refinance: 'Refinance', exit: 'Exit' };
  var PHASE_COLOR = { prepare: '#0c59bc', apply: '#00113d', approve: '#007a43', legal: '#7a1fd6', complete: '#c20000', after: '#4b5158', refinance: '#a63400', exit: '#3e4246' };
  var countries = ['SG', 'MY', 'TH', 'VN', 'ID'].filter(function (c) { return DATA.journeys[c] && DATA.journeys[c].journeys && DATA.journeys[c].journeys.length; });
  var personaName = {};
  (DATA.personas || []).forEach(function (p) { personaName[p.id] = p; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function list(items, cls) {
    items = items || [];
    return items.length ? '<ul' + (cls ? ' class="' + cls + '"' : '') + '>' + items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>' : '<p class="muted">None</p>';
  }
  function getJourney(c, id) {
    var d = DATA.journeys[c];
    if (!d) return null;
    for (var i = 0; i < d.journeys.length; i++) if (d.journeys[i].id === id) return d.journeys[i];
    return null;
  }
  function range(s) {
    var a = s.startDay;
    var b = s.startDay + (s.durationDays ? s.durationDays[1] : 0);
    return a === b ? 'Day ' + a : 'Day ' + a + ' to ' + b;
  }

  /* ---------- dates ---------- */
  function iso(d) {
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }
  function parse(s) {
    var p = String(s).split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }
  function addDays(s, n) {
    var d = parse(s);
    d.setUTCDate(d.getUTCDate() + Math.round(n));
    return iso(d);
  }
  function today() {
    var n = new Date();
    return iso(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())));
  }
  function diffDays(a, b) {
    return Math.round((parse(a) - parse(b)) / 86400000);
  }
  function nice(s) {
    if (!s) return '';
    var d = parse(s);
    return d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  /* ---------- stage card ---------- */
  function stageCard(j, s, i, open) {
    var legal = (s.legal || []).map(function (l) {
      return '<li>' + esc(l.point) + ' <a href="' + esc(l.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(l.ref) + '</a></li>';
    }).join('');
    var tr = (s.track || []).map(function (t) {
      return '<li><strong>' + esc(t.event) + '</strong> ' + (t.statuses || []).map(function (x) { return '<span class="pill">' + esc(x) + '</span>'; }).join(' ') + (t.tip ? '<br><span class="muted">' + esc(t.tip) + '</span>' : '') + '</li>';
    }).join('');
    var dl = (s.deadlines || []).map(function (d) {
      return '<li><strong>' + esc(d.label) + ':</strong> ' + esc(d.rule) + (d.days ? ' <span class="muted">(' + d.days + ' days)</span>' : '') + '</li>';
    }).join('');
    var src = (s.sources || []).map(function (x) {
      return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.publisher + ': ' + x.title) + '</a>';
    }).join(' · ');
    return '<li class="ls" id="s-' + esc(j.id) + '-' + esc(s.id) + '"><details' + (open ? ' open' : '') + '><summary><span class="num" style="background:' + (PHASE_COLOR[s.phase] || '#5a6067') + '">' + (i + 1) + '</span><span class="t">' + esc(s.title) + '</span><span class="chip" style="color:' + (PHASE_COLOR[s.phase] || '#5a6067') + '">' + esc(PHASE[s.phase] || s.phase) + '</span><span class="when">' + range(s) + '</span></summary>' +
      '<div class="ls__body"><p class="what">' + esc(s.what) + '</p>' +
      '<div class="ls__cols"><div><h5>Who is involved</h5><p>' + (s.who || []).map(function (w) { return '<span class="chip">' + esc(w) + '</span>'; }).join(' ') + '</p></div><div><h5>You do</h5>' + list(s.buyerActions) + '</div><div><h5>Documents</h5>' + list(s.documents) + '</div><div><h5>You get</h5>' + list(s.outputs) + '</div></div>' +
      (legal ? '<h5>The law behind it</h5><ul>' + legal + '</ul>' : '') +
      ((s.costs || []).length ? '<h5>Costs at this step</h5>' + list(s.costs) : '') + (dl ? '<h5>Deadlines</h5><ul>' + dl + '</ul>' : '') + ((s.risks || []).length ? '<h5>Watch out for</h5>' + list(s.risks) : '') +
      (tr ? '<h5>What to track</h5><ul class="track">' + tr + '</ul>' : '') +
      (s.toolOpportunity ? '<div class="callout callout--blue"><p><span class="callout__label">Where a portal tool could help</span> ' + esc(s.toolOpportunity) + '</p></div>' : '') +
      (src ? '<p class="src">Sources: ' + src + '</p>' : '') + '</div></details></li>';
  }

  function gantt(j) {
    var stages = j.stages || [];
    var max = 30;
    stages.forEach(function (s) { max = Math.max(max, s.startDay + (s.durationDays ? s.durationDays[1] : 0)); });
    var W = 920;
    var left = 240;
    var rowH = 26;
    var top = 28;
    var H = top + stages.length * rowH + 12;
    var step = max <= 45 ? 7 : max <= 120 ? 14 : max <= 400 ? 30 : max <= 900 ? 90 : 180;
    var x = function (d) { return left + (d / max) * (W - left - 16); };
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="gantt" role="group" aria-label="Timeline of the stages across the journey. Each bar shows the typical start day and duration.">';
    for (var d = 0; d <= max; d += step) out += '<line x1="' + x(d) + '" x2="' + x(d) + '" y1="' + (top - 6) + '" y2="' + (H - 8) + '" stroke="#eaecf0"/><text x="' + x(d) + '" y="14" text-anchor="middle" font-size="10.5" fill="#5a6067">' + (max > 120 ? Math.round(d / 30) + ' mo' : d === 0 ? 'Day 0' : d) + '</text>';
    stages.forEach(function (s, i) {
      var y = top + i * rowH;
      var col = PHASE_COLOR[s.phase] || '#5a6067';
      var mn = s.durationDays ? s.durationDays[0] : 0;
      var mx = s.durationDays ? s.durationDays[1] : 0;
      var title = s.title.length > 34 ? s.title.slice(0, 33) + '…' : s.title;
      out += '<a href="#s-' + esc(j.id) + '-' + esc(s.id) + '" data-stage="' + esc(s.id) + '"><text x="' + (left - 10) + '" y="' + (y + 16) + '" text-anchor="end" font-size="11.5" fill="#1c1f22">' + (i + 1) + '. ' + esc(title) + '</text>' +
        '<rect x="' + x(s.startDay) + '" y="' + (y + 5) + '" width="' + Math.max(4, x(s.startDay + mn) - x(s.startDay)) + '" height="14" rx="4" fill="' + col + '"></rect>' +
        '<rect x="' + x(s.startDay + mn) + '" y="' + (y + 5) + '" width="' + Math.max(0, x(s.startDay + mx) - x(s.startDay + mn)) + '" height="14" rx="4" fill="' + col + '" opacity=".28"></rect><title>' + esc(s.title) + ': ' + range(s) + (mn !== mx ? ' (' + mn + ' to ' + mx + ' days)' : '') + '</title></a>';
    });
    return out + '</svg><div class="legend">' + Object.keys(PHASE_COLOR).filter(function (p) { return stages.some(function (s) { return s.phase === p; }); }).map(function (p) { return '<span><i style="background:' + PHASE_COLOR[p] + '"></i>' + PHASE[p] + '</span>'; }).join('') + '<span><i style="background:#9aa0a6;opacity:.45"></i>Range it can run to</span></div>';
  }

  /* ---------- explorer ---------- */
  function initExplorer() {
    if (!explorer) return;
    if (!countries.length) {
      explorer.innerHTML = '';
      return;
    }
    var st = { country: countries[0], scenario: '', q: '', jid: '' };
    var hash = (location.hash || '').replace('#', '');
    if (hash) countries.forEach(function (c) {
      DATA.journeys[c].journeys.forEach(function (j) { if (j.id === hash) { st.country = c; st.jid = j.id; } });
    });
    function jlist() {
      var q = st.q.toLowerCase();
      return DATA.journeys[st.country].journeys.filter(function (j) {
        if (st.scenario && j.scenario !== st.scenario) return false;
        if (!q) return true;
        var hay = [j.title, j.plain, j.scenario].concat((j.stages || []).map(function (s) { return s.title + ' ' + s.what; })).join(' ').toLowerCase();
        return hay.indexOf(q) >= 0;
      });
    }
    function draw() {
      var d = DATA.journeys[st.country];
      var all = d.journeys;
      var scen = {};
      all.forEach(function (j) { scen[j.scenario] = 1; });
      var shown = jlist();
      if (!st.jid || !shown.some(function (j) { return j.id === st.jid; })) st.jid = shown.length ? shown[0].id : '';
      var cur = st.jid ? getJourney(st.country, st.jid) : null;
      var html = '<div class="tabs" role="tablist" aria-label="Country">' + countries.map(function (c) { return '<button type="button" role="tab" class="tab" data-c="' + c + '" aria-selected="' + (c === st.country ? 'true' : 'false') + '">' + esc(COUNTRY[c]) + ' <span class="n">' + DATA.journeys[c].journeys.length + '</span></button>'; }).join('') + '</div>' +
        '<p class="calc-meta">Rules as of <strong>' + esc(d.asOf) + '</strong>. Durations are typical ranges, not promises.</p>' +
        '<div class="toolbar"><input type="search" id="j-q" placeholder="Search steps, documents, laws…" aria-label="Search journeys" value="' + esc(st.q) + '"><select id="j-s" aria-label="Scenario"><option value="">All scenarios</option>' + Object.keys(scen).map(function (k) { return '<option value="' + k + '"' + (k === st.scenario ? ' selected' : '') + '>' + esc(SCENARIO[k] || k) + '</option>'; }).join('') + '</select><span class="muted">' + shown.length + ' of ' + all.length + ' journeys</span></div>' +
        '<div class="j-split"><nav class="j-list" aria-label="Journeys">' + (shown.map(function (j) {
          var names = (j.personaIds || []).map(function (id) { return personaName[id] ? personaName[id].name : ''; }).filter(Boolean).slice(0, 2).join(', ');
          return '<button type="button" class="j-card' + (j.id === st.jid ? ' on' : '') + '" data-j="' + esc(j.id) + '"><b>' + esc(j.title) + '</b><span class="chip">' + esc(SCENARIO[j.scenario] || j.scenario) + '</span><small>' + esc(j.typicalDuration) + ' · ' + j.stages.length + ' stages</small>' + (names ? '<small class="muted">Fits: ' + esc(names) + '</small>' : '') + '</button>';
        }).join('') || '<p class="muted">No journey matches.</p>') + '</nav><div class="j-detail">' + (cur ? detail(cur) : '') + '</div></div>';
      explorer.innerHTML = html;
      bind();
      if (window.PGMarkScrollables) window.PGMarkScrollables();
    }
    function detail(j) {
      var persons = (j.personaIds || []).map(function (id) { return personaName[id] ? '<a href="' + ROOT + 'users/personas/' + esc(id) + '.html">' + esc(personaName[id].name) + '</a>' : ''; }).filter(Boolean).join(', ');
      var after = (j.afterCompletion || []).map(function (a) {
        return '<tr><th scope="row">' + esc(a.title) + '</th><td>' + esc(a.cadence) + '</td><td>' + esc(a.what) + '</td><td>' + esc(a.track) + (a.legal ? '<br><span class="muted">' + esc(a.legal) + '</span>' : '') + (a.risk ? '<br><span class="muted">Risk: ' + esc(a.risk) + '</span>' : '') + '</td></tr>';
      }).join('');
      return '<header class="j-head"><h2 id="' + esc(j.id) + '">' + esc(j.title) + '</h2><p><span class="chip">' + esc(SCENARIO[j.scenario] || j.scenario) + '</span></p><p class="j-duration"><strong>How long it takes:</strong> ' + esc(j.typicalDuration) + '</p><p>' + esc(j.plain) + '</p>' + (persons ? '<p class="muted">Personas this fits: ' + persons + '</p>' : '') +
        '<p><a class="btn btn--sm" href="' + ROOT + 'lending/tracker.html#new:' + st.country + ':' + esc(j.id) + '">Track this journey</a> <button type="button" class="btn btn--ghost btn--sm" id="j-print">Print</button> <button type="button" class="btn btn--ghost btn--sm" id="j-open">Expand all</button></p></header>' +
        '<h3>Timeline</h3>' + gantt(j) + '<h3>Step by step</h3><ol class="ls-list">' + j.stages.map(function (s, i) { return stageCard(j, s, i, false); }).join('') + '</ol>' +
        '<h3>After completion</h3><div class="table-wrap"><table class="data"><thead><tr><th>Item</th><th>How often</th><th>What it is</th><th>What to watch</th></tr></thead><tbody>' + after + '</tbody></table></div>';
    }
    function bind() {
      [].forEach.call(explorer.querySelectorAll('[data-c]'), function (b) {
        b.addEventListener('click', function () { st.country = b.getAttribute('data-c'); st.jid = ''; st.scenario = ''; draw(); });
      });
      [].forEach.call(explorer.querySelectorAll('[data-j]'), function (b) {
        b.addEventListener('click', function () { st.jid = b.getAttribute('data-j'); history.replaceState(null, '', '#' + st.jid); draw(); var h = document.querySelector('.j-detail'); if (h && window.innerWidth < 900) h.scrollIntoView({ behavior: 'smooth' }); });
      });
      var q = document.getElementById('j-q');
      q.addEventListener('input', function () { st.q = q.value; var pos = q.selectionStart; draw(); var n = document.getElementById('j-q'); n.focus(); n.setSelectionRange(pos, pos); });
      document.getElementById('j-s').addEventListener('change', function (e) { st.scenario = e.target.value; draw(); });
      var pr = document.getElementById('j-print');
      if (pr) pr.addEventListener('click', function () { [].forEach.call(explorer.querySelectorAll('details'), function (d) { d.open = true; }); window.print(); });
      var op = document.getElementById('j-open');
      if (op) op.addEventListener('click', function () {
        var all = [].slice.call(explorer.querySelectorAll('.ls details'));
        var anyClosed = all.some(function (d) { return !d.open; });
        all.forEach(function (d) { d.open = anyClosed; });
        op.textContent = anyClosed ? 'Collapse all' : 'Expand all';
      });
      [].forEach.call(explorer.querySelectorAll('.gantt a'), function (a) {
        a.addEventListener('click', function (e) {
          var t = document.getElementById((a.getAttribute('href') || '').slice(1));
          if (!t) return;
          e.preventDefault();
          var dd = t.querySelector('details');
          if (dd) dd.open = true;
          t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
    draw();
  }

  /* ---------- tracker ---------- */
  var KEY = 'pg-tracker:v1';
  var STATUS = [['not-started', 'Not started'], ['in-progress', 'In progress'], ['waiting', 'Waiting on someone'], ['done', 'Done'], ['blocked', 'Blocked']];
  function loadStore() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.trackers) return s;
    } catch (e) {}
    return { active: null, trackers: [] };
  }
  var store = loadStore();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }
  function uid() {
    return 't' + Math.random().toString(36).slice(2, 9);
  }
  function active() {
    for (var i = 0; i < store.trackers.length; i++) if (store.trackers[i].id === store.active) return store.trackers[i];
    return null;
  }
  function stState(t, s) {
    t.stages = t.stages || {};
    return (t.stages[s.id] = t.stages[s.id] || { status: 'not-started', notes: '', checks: {}, events: {}, actualStart: '', doneOn: '' });
  }
  function stageStart(t, s) {
    var st = stState(t, s);
    return st.actualStart || addDays(t.start, s.startDay);
  }
  function dates(t, j) {
    var out = [];
    j.stages.forEach(function (s, i) {
      var start = stageStart(t, s);
      var st = stState(t, s);
      (s.deadlines || []).forEach(function (d) {
        if (typeof d.days === 'number') out.push({ date: addDays(start, d.days), label: d.label, rule: d.rule, stage: s.title, stageId: s.id, kind: 'deadline', done: st.status === 'done' });
      });
      out.push({ date: addDays(start, s.durationDays ? s.durationDays[1] : 0), label: 'Target finish: ' + s.title, rule: 'Typical window ends', stage: s.title, stageId: s.id, kind: 'window', done: st.status === 'done' });
    });
    (j.afterCompletion || []).forEach(function (a) {
      var ad = (t.after && t.after[a.id]) || {};
      if (ad.nextDate) out.push({ date: ad.nextDate, label: a.title, rule: ad.note || a.what, stage: 'After completion', stageId: a.id, kind: 'after', done: false });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }
  function progress(t, j) {
    var done = 0;
    var docs = 0;
    var docsDone = 0;
    j.stages.forEach(function (s) {
      var st = stState(t, s);
      if (st.status === 'done') done++;
      (s.documents || []).forEach(function (d, i) { docs++; if (st.checks['d' + i]) docsDone++; });
    });
    return { done: done, total: j.stages.length, docs: docs, docsDone: docsDone };
  }
  function ics(t, j, lead) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PropertyGuru Oracle//Loan tracker//EN', 'CALSCALE:GREGORIAN'];
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    dates(t, j).forEach(function (d, i) {
      if (d.done) return;
      var day = d.date.replace(/-/g, '');
      var next = addDays(d.date, 1).replace(/-/g, '');
      lines.push('BEGIN:VEVENT', 'UID:' + t.id + '-' + i + '@pg-oracle', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day, 'DTEND;VALUE=DATE:' + next, 'SUMMARY:' + String(d.label).replace(/[,;\n]/g, ' '), 'DESCRIPTION:' + String(j.title + ' - ' + d.stage + '. ' + (d.rule || '')).replace(/[,;\n]/g, ' '));
      if (lead > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Loan tracker reminder', 'TRIGGER:-P' + lead + 'D', 'END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function initTracker() {
    if (!tracker) return;
    if (!countries.length) { tracker.innerHTML = ''; return; }
    var view = store.trackers.length ? 'dash' : 'new';
    var pre = { country: countries[0], jid: '' };
    var h = (location.hash || '').replace('#', '').split(':');
    if (h[0] === 'new') {
      view = 'new';
      if (h[1] && countries.indexOf(h[1]) >= 0) pre.country = h[1];
      if (h[2]) pre.jid = h[2];
    }
    function newForm() {
      var js = DATA.journeys[pre.country].journeys;
      if (!pre.jid || !js.some(function (j) { return j.id === pre.jid; })) pre.jid = js[0].id;
      tracker.innerHTML = '<form class="t-new" id="t-new" onsubmit="return false"><h2>Start a tracker</h2><div class="f"><label for="t-c">Country</label><select id="t-c">' + countries.map(function (c) { return '<option value="' + c + '"' + (c === pre.country ? ' selected' : '') + '>' + esc(COUNTRY[c]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="f"><label for="t-j">Journey</label><select id="t-j">' + js.map(function (j) { return '<option value="' + esc(j.id) + '"' + (j.id === pre.jid ? ' selected' : '') + '>' + esc(j.title) + '</option>'; }).join('') + '</select><small id="t-jd"></small></div>' +
        '<div class="f"><label for="t-n">Name (optional)</label><input id="t-n" type="text" placeholder="e.g. Our first flat"></div>' +
        '<div class="f"><label for="t-d">Start date</label><input id="t-d" type="date" value="' + today() + '"><small>Day 0 of the journey: usually the day you start checking what you can borrow, or the day the option is granted.</small></div>' +
        '<p><button type="button" class="btn" id="t-go">Create tracker</button>' + (store.trackers.length ? ' <button type="button" class="btn btn--ghost" id="t-cancel">Cancel</button>' : '') + '</p></form>';
      var jd = function () {
        var j = getJourney(document.getElementById('t-c').value, document.getElementById('t-j').value);
        document.getElementById('t-jd').textContent = j ? j.plain + ' (' + j.typicalDuration + ')' : '';
      };
      jd();
      document.getElementById('t-c').addEventListener('change', function (e) { pre.country = e.target.value; pre.jid = ''; newForm(); });
      document.getElementById('t-j').addEventListener('change', function (e) { pre.jid = e.target.value; jd(); });
      document.getElementById('t-go').addEventListener('click', function () {
        var j = getJourney(pre.country, document.getElementById('t-j').value);
        if (!j) return;
        var t = { id: uid(), name: document.getElementById('t-n').value.trim() || j.title, country: pre.country, journeyId: j.id, start: document.getElementById('t-d').value || today(), stages: {}, after: {}, created: today() };
        store.trackers.push(t);
        store.active = t.id;
        persist();
        history.replaceState(null, '', location.pathname);
        view = 'dash';
        dash();
      });
      var c = document.getElementById('t-cancel');
      if (c) c.addEventListener('click', function () { view = 'dash'; dash(); });
    }

    function dash() {
      if (view === 'new' || !store.trackers.length) return newForm();
      var t = active() || store.trackers[0];
      store.active = t.id;
      var j = getJourney(t.country, t.journeyId);
      if (!j) {
        tracker.innerHTML = '<div class="callout callout--red"><p>This tracker refers to a journey that is no longer in the dataset (' + esc(t.journeyId) + '). Delete it and start a new one.</p><p><button class="btn btn--sm" id="t-del">Delete tracker</button></p></div>';
        document.getElementById('t-del').addEventListener('click', function () { store.trackers = store.trackers.filter(function (x) { return x.id !== t.id; }); store.active = null; persist(); view = 'dash'; dash(); });
        return;
      }
      var pr = progress(t, j);
      var ds = dates(t, j);
      var now = today();
      var next = null;
      for (var i = 0; i < j.stages.length; i++) if (stState(t, j.stages[i]).status !== 'done') { next = j.stages[i]; break; }
      var upcoming = ds.filter(function (d) { return !d.done && d.kind !== 'window'; });
      var overdue = upcoming.filter(function (d) { return d.date < now; }).length;
      var soon = upcoming.filter(function (d) { return d.date >= now && diffDays(d.date, now) <= 14; }).length;
      var pctDone = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;

      var head = '<div class="t-bar"><div class="f f--inline"><label for="t-sel">Tracker</label><select id="t-sel">' + store.trackers.map(function (x) { return '<option value="' + x.id + '"' + (x.id === t.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(COUNTRY[x.country]) + ')</option>'; }).join('') + '</select></div><div class="t-actions"><button class="btn btn--sm" id="t-newbtn">New tracker</button><button class="btn btn--ghost btn--sm" id="t-ics">Add dates to calendar (.ics)</button><button class="btn btn--ghost btn--sm" id="t-exp">Export backup</button><label class="btn btn--ghost btn--sm" for="t-imp">Import</label><input id="t-imp" type="file" accept="application/json" hidden><button class="btn btn--ghost btn--sm" id="t-print">Print</button><button class="btn btn--ghost btn--sm" id="t-del">Delete</button></div></div>';
      var summary = '<div class="calc-cards"><div class="k"><span>Stages done</span><b>' + pr.done + ' of ' + pr.total + '</b><div class="bar"><i style="width:' + pctDone + '%"></i></div></div><div class="k"><span>Documents ticked</span><b>' + pr.docsDone + ' of ' + pr.docs + '</b></div><div class="k"><span>Next up</span><b class="small">' + (next ? esc(next.title) : 'All stages done') + '</b><small>' + (next ? 'Typical window ' + nice(stageStart(t, next)) + ' to ' + nice(addDays(stageStart(t, next), next.durationDays[1])) : '') + '</small></div><div class="k ' + (overdue ? 'bad' : '') + '"><span>Deadlines</span><b>' + overdue + ' overdue · ' + soon + ' in 14 days</b></div></div>';
      var dateRows = ds.filter(function (d) { return !d.done; }).slice(0, 14).map(function (d) {
        var n = diffDays(d.date, now);
        var tag = d.date < now ? '<span class="badge badge--bad">Overdue</span>' : n <= 14 ? '<span class="badge badge--warn">In ' + n + ' days</span>' : '<span class="badge">' + nice(d.date) + '</span>';
        return '<tr class="' + d.kind + '"><th scope="row">' + nice(d.date) + '</th><td>' + esc(d.label) + '<br><span class="muted">' + esc(d.rule || '') + '</span></td><td>' + esc(d.stage) + '</td><td>' + tag + '</td></tr>';
      }).join('');
      var stagesHtml = j.stages.map(function (s, i) {
        var st = stState(t, s);
        var cls = st.status === 'done' ? ' is-done' : st.status === 'blocked' ? ' is-blocked' : '';
        var acts = (s.buyerActions || []).map(function (a, k) { return '<label class="chk"><input type="checkbox" data-s="' + esc(s.id) + '" data-c="a' + k + '"' + (st.checks['a' + k] ? ' checked' : '') + '> ' + esc(a) + '</label>'; }).join('');
        var docs = (s.documents || []).map(function (a, k) { return '<label class="chk"><input type="checkbox" data-s="' + esc(s.id) + '" data-c="d' + k + '"' + (st.checks['d' + k] ? ' checked' : '') + '> ' + esc(a) + '</label>'; }).join('');
        var evs = (s.track || []).map(function (e, k) { return '<div class="f f--inline"><label>' + esc(e.event) + '</label><select data-s="' + esc(s.id) + '" data-e="' + k + '">' + (e.statuses || []).map(function (x) { return '<option' + ((st.events[k] || e.statuses[0]) === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>'; }).join('');
        var dls = (s.deadlines || []).filter(function (d) { return typeof d.days === 'number'; }).map(function (d) { return '<li><strong>' + esc(d.label) + '</strong> by ' + nice(addDays(stageStart(t, s), d.days)) + ' <span class="muted">(' + esc(d.rule) + ')</span></li>'; }).join('');
        return '<li class="ls t-stage' + cls + '" id="ts-' + esc(s.id) + '"><details' + (next && next.id === s.id ? ' open' : '') + '><summary><span class="num" style="background:' + (PHASE_COLOR[s.phase] || '#5a6067') + '">' + (i + 1) + '</span><span class="t">' + esc(s.title) + '</span><span class="chip">' + esc(PHASE[s.phase] || s.phase) + '</span><span class="when">' + nice(stageStart(t, s)) + ' to ' + nice(addDays(stageStart(t, s), s.durationDays[1])) + '</span><span class="badge st-' + st.status + '">' + esc((STATUS.filter(function (x) { return x[0] === st.status; })[0] || [])[1]) + '</span></summary><div class="ls__body"><p class="what">' + esc(s.what) + '</p>' +
          '<div class="ls__cols"><div class="f"><label for="st-' + esc(s.id) + '">Status</label><select id="st-' + esc(s.id) + '" data-s="' + esc(s.id) + '" data-status>' + STATUS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === st.status ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' + (st.doneOn ? '<small>Done on ' + nice(st.doneOn) + '</small>' : '') + '</div><div class="f"><label for="sa-' + esc(s.id) + '">Actual start date</label><input id="sa-' + esc(s.id) + '" type="date" data-s="' + esc(s.id) + '" data-actual value="' + esc(st.actualStart) + '"><small>Set when it really starts; deadlines move with it.</small></div></div>' +
          (acts ? '<h5>You do</h5><div class="checks">' + acts + '</div>' : '') + (docs ? '<h5>Documents to gather</h5><div class="checks">' + docs + '</div>' : '') + (dls ? '<h5>Deadlines for this stage</h5><ul>' + dls + '</ul>' : '') + (evs ? '<h5>Track</h5>' + evs : '') +
          '<div class="f"><label for="sn-' + esc(s.id) + '">Notes</label><textarea id="sn-' + esc(s.id) + '" rows="2" data-s="' + esc(s.id) + '" data-notes placeholder="Reference numbers, who you spoke to…">' + esc(st.notes) + '</textarea></div></div></details></li>';
      }).join('');
      var after = (j.afterCompletion || []).map(function (a) {
        var ad = (t.after[a.id] = t.after[a.id] || { nextDate: '', note: '' });
        var left = ad.nextDate ? diffDays(ad.nextDate, now) : null;
        return '<tr><th scope="row">' + esc(a.title) + '<br><span class="muted">' + esc(a.cadence) + '</span></th><td>' + esc(a.what) + '<br><span class="muted">Track: ' + esc(a.track) + '</span></td><td><input type="date" data-a="' + esc(a.id) + '" value="' + esc(ad.nextDate) + '" aria-label="Next date for ' + esc(a.title) + '"><br><input type="text" data-an="' + esc(a.id) + '" placeholder="Note" value="' + esc(ad.note) + '" aria-label="Note for ' + esc(a.title) + '"></td><td>' + (left === null ? '' : left < 0 ? '<span class="badge badge--bad">' + -left + ' days ago</span>' : '<span class="badge">' + left + ' days</span>') + '</td></tr>';
      }).join('');

      tracker.innerHTML = head + '<div class="t-title"><h2>' + esc(t.name) + '</h2><p class="muted">' + esc(j.title) + ' · ' + esc(COUNTRY[t.country]) + ' · started <label class="inline">on <input type="date" id="t-start" value="' + esc(t.start) + '"></label></p></div>' + summary +
        '<h3>Coming up</h3>' + (dateRows ? '<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>What</th><th>Stage</th><th></th></tr></thead><tbody>' + dateRows + '</tbody></table></div>' : '<p class="muted">Nothing outstanding.</p>') +
        '<h3>Stages</h3><ol class="ls-list">' + stagesHtml + '</ol><h3>After completion</h3><div class="table-wrap"><table class="data"><thead><tr><th>Item</th><th>What</th><th>Next date</th><th></th></tr></thead><tbody>' + after + '</tbody></table></div>' +
        '<p class="note">Saved in this browser only (localStorage). Clearing site data removes it, so export a backup if it matters. Dates are typical, not promises. Not legal or financial advice.</p>';
      persist();
      bindDash(t, j);
      if (window.PGMarkScrollables) window.PGMarkScrollables();
    }

    function bindDash(t, j) {
      document.getElementById('t-sel').addEventListener('change', function (e) { store.active = e.target.value; persist(); dash(); });
      document.getElementById('t-newbtn').addEventListener('click', function () { view = 'new'; newForm(); });
      document.getElementById('t-print').addEventListener('click', function () { [].forEach.call(tracker.querySelectorAll('details'), function (d) { d.open = true; }); window.print(); });
      document.getElementById('t-del').addEventListener('click', function () {
        if (!confirm('Delete this tracker from this browser?')) return;
        store.trackers = store.trackers.filter(function (x) { return x.id !== t.id; });
        store.active = store.trackers.length ? store.trackers[0].id : null;
        persist();
        view = store.trackers.length ? 'dash' : 'new';
        dash();
      });
      document.getElementById('t-ics').addEventListener('click', function () { download('loan-tracker-' + t.country + '.ics', ics(t, j, 3), 'text/calendar'); });
      document.getElementById('t-exp').addEventListener('click', function () { download('loan-tracker-backup.json', JSON.stringify(store, null, 2), 'application/json'); });
      document.getElementById('t-imp').addEventListener('change', function (e) {
        var f = e.target.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var d = JSON.parse(r.result);
            if (d && Array.isArray(d.trackers)) { store = d; persist(); view = 'dash'; dash(); }
          } catch (er) { alert('That file is not a tracker backup.'); }
        };
        r.readAsText(f);
      });
      document.getElementById('t-start').addEventListener('change', function (e) { if (e.target.value) { t.start = e.target.value; persist(); dash(); } });
      curT = t;
      curJ = j;
    }
    function updateProgress(t, j) {
      var pr = progress(t, j);
      var cards = tracker.querySelectorAll('.calc-cards .k b');
      if (cards[1]) cards[1].textContent = pr.docsDone + ' of ' + pr.docs;
    }
    var curT = null;
    var curJ = null;
    tracker.addEventListener('change', function (e) {
      var t = curT;
      var j = curJ;
      if (!t || !j) return;
      var el = e.target;
      var sid = el.getAttribute('data-s');
      if (sid) {
        var s = j.stages.filter(function (x) { return x.id === sid; })[0];
        if (!s) return;
        var st = stState(t, s);
        var y = window.scrollY;
        if (el.hasAttribute('data-status')) {
          st.status = el.value;
          st.doneOn = el.value === 'done' ? today() : '';
          if (el.value === 'in-progress' && !st.actualStart) st.actualStart = today();
          persist();
          dash();
          window.scrollTo(0, y);
          return;
        }
        if (el.hasAttribute('data-actual')) {
          st.actualStart = el.value;
          persist();
          dash();
          window.scrollTo(0, y);
          return;
        }
        if (el.getAttribute('data-c')) {
          st.checks[el.getAttribute('data-c')] = el.checked;
          persist();
          updateProgress(t, j);
          return;
        }
        if (el.getAttribute('data-e') !== null) {
          st.events[el.getAttribute('data-e')] = el.value;
          persist();
          return;
        }
      }
      var aid = el.getAttribute('data-a');
      if (aid && t.after[aid]) {
        t.after[aid].nextDate = el.value;
        persist();
        var y2 = window.scrollY;
        dash();
        window.scrollTo(0, y2);
      }
    });
    tracker.addEventListener('input', function (e) {
      var t = curT;
      var j = curJ;
      var el = e.target;
      if (!t || !j) return;
      if (el.hasAttribute('data-notes')) {
        var s = j.stages.filter(function (x) { return x.id === el.getAttribute('data-s'); })[0];
        if (s) stState(t, s).notes = el.value;
        persist();
      } else if (el.getAttribute('data-an') && t.after[el.getAttribute('data-an')]) {
        t.after[el.getAttribute('data-an')].note = el.value;
        persist();
      }
    });
    dash();
  }

  initExplorer();
  initTracker();
})();
