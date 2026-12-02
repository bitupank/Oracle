/* PGX.pages.radar, PGX.pages['radar-sources'] and PGX.pages['radar-briefs']: the three radar screens.
   Static files show the snapshot taken at the last build and say so; the Oracle server gives live data and lets members refresh.
   Needs PGX.core, PGX.store, PGX.md, PGX.ai, PGX.rag and PGX.kb. Safe by construction: the only innerHTML is the output of
   PGX.md.render(); feed text is always set as text, and links are limited to http(s). */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var store = PGX.store;
  var h = core.h;
  PGX.pages = PGX.pages || {};

  // ---------- constants ----------
  var TAGS = [['competitor', 'Competitor'], ['regulation', 'Regulation'], ['market', 'Market'], ['design', 'Design']];
  var TAG_LABEL = { competitor: 'Competitor', regulation: 'Regulation', market: 'Market', design: 'Design' };
  var COUNTRIES = [['SG', 'Singapore'], ['MY', 'Malaysia'], ['TH', 'Thailand'], ['VN', 'Vietnam'], ['ID', 'Indonesia']];
  var KINDS = { rss: 'RSS or Atom feed', gnews: 'Google News search', itunes: 'App Store release notes', page: 'Web page watch' };
  var RANGES = [['all', 'All time', 0], ['30d', 'Last 30 days', 30], ['7d', 'Last 7 days', 7], ['24h', 'Last 24 hours', 1]];
  var PAGE_SIZE = 50;

  // ---------- small helpers ----------
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ICONS = {
    refresh: ['M20 11a8 8 0 0 0-14.5-4.3L4 8', 'M4 4v4h4', 'M4 13a8 8 0 0 0 14.5 4.3L20 16', 'M20 20v-4h-4'],
    search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
    external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
    spark: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
    bookmark: ['M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z'],
    listplus: ['M4 6h11', 'M4 12h7', 'M4 18h7', 'M17 14v6', 'M14 17h6'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    plus: ['M12 5v14', 'M5 12h14'],
    trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
    x: ['M6 6l12 12', 'M18 6L6 18'],
    download: ['M12 4v11', 'M7 11l5 5 5-5', 'M5 20h14'],
    stop: ['M7 7h10v10H7z'],
    save: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4', 'M8 20v-6h8v6'],
    file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h4'],
  };
  function icon(name, size) {
    var s = document.createElementNS(SVG_NS, 'svg');
    var attrs = { viewBox: '0 0 24 24', width: size || 16, height: size || 16, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'icon' };
    Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    (ICONS[name] || []).forEach(function (d) { var p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }
  function btn(label, o) {
    o = o || {};
    return h('button', { type: o.type || 'button', class: 'btn ' + (o.cls || 'btn--ghost') + (o.sm ? ' btn--sm' : ''), id: o.id, onclick: o.onclick, disabled: o.disabled }, o.icon ? icon(o.icon, 15) : null, label, o.sr ? h('span', { class: 'pgx-sr' }, o.sr) : null);
  }
  // Feeds are hostile input: only http(s) links (and file: when this page is itself a file) are ever used as a link.
  function safeHref(u) {
    u = String(u == null ? '' : u).trim();
    if (!u) return '';
    try {
      var x = new URL(String(u || ''), root.location.href);
      if (/^https?:$/.test(x.protocol) || (x.protocol === 'file:' && root.location.protocol === 'file:')) return x.href;
    } catch (e) { /* not a link */ }
    return '';
  }
  // Feed text sometimes still holds markup or entities. Strip them; the result is only ever put in the page as text.
  function plain(s) {
    return String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
  }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function dayText(d) { return (d || new Date()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function nowIso() { return PGX.report && PGX.report.localIso ? PGX.report.localIso() : new Date().toISOString(); }
  function countryName(c) { var m = COUNTRIES.filter(function (x) { return x[0] === c; })[0]; return m ? m[1] : c; }
  function parseEvery(s) { var m = /^(\d+)\s*([mhd])$/i.exec(String(s || '')); return m ? Number(m[1]) * { m: 1, h: 60, d: 1440 }[m[2].toLowerCase()] : 0; }
  function everyText(min) {
    if (!min) return 'not set';
    if (min === 10080) return 'weekly';
    if (min % 1440 === 0) return min === 1440 ? 'daily' : 'every ' + min / 1440 + ' days';
    if (min % 60 === 0) return min === 60 ? 'every hour' : 'every ' + min / 60 + ' hours';
    return 'every ' + min + ' minutes';
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function siteAsOf() {
    var f = document.querySelector('.site-footer');
    var m = f && /knowledge as of ([^.]+)\./i.exec(f.textContent || '');
    return m ? m[1].trim() : '';
  }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dayLabel(t) {
    if (!t) return 'Date unknown';
    var a = new Date(t); a.setHours(0, 0, 0, 0);
    var b = new Date(); b.setHours(0, 0, 0, 0);
    var diff = Math.round((b - a) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: a.getFullYear() === b.getFullYear() ? undefined : 'numeric' });
  }

  // A native <dialog>; focus returns to the trigger.
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var ret = o.trigger || document.activeElement;
      var title = h('h2', { id: core.uid('rc') }, o.title);
      var cancel = h('button', { type: 'submit', class: 'btn btn--ghost', value: 'cancel' }, o.cancelLabel || 'Cancel');
      var ok = h('button', { type: 'submit', class: 'btn ' + (o.danger ? 'btn--danger' : 'btn--primary'), value: 'ok' }, o.confirmLabel || 'OK');
      var dlg = h('dialog', { class: 'pgx-dialog pgx-radar-dialog', 'aria-labelledby': title.id },
        h('form', { method: 'dialog' }, h('div', { class: 'pgx-dialog__head' }, title), h('div', { class: 'pgx-dialog__body' }, h('p', null, o.message)), h('div', { class: 'pgx-dialog__foot' }, cancel, ok)));
      dlg.addEventListener('close', function () {
        var yes = dlg.returnValue === 'ok';
        dlg.remove();
        if (ret && ret.isConnected && ret.focus) ret.focus();
        resolve(yes);
      });
      document.body.appendChild(dlg);
      dlg.showModal();
      cancel.focus();
    });
  }

  // ---------- local state kept in the radar store ----------
  function getRow(k, d) { return store.get('radar', k).then(function (r) { return r && r.v !== undefined ? r.v : d; }, function () { return d; }); }
  function putRow(k, v) { return store.put('radar', { k: k, v: v }).catch(function () { /* storage blocked: the choice lasts until the page closes */ }); }
  function snapItem(it) { return { id: it.id, title: it.title, url: it.url, source: it.source, summary: clip(it.summary, 600), publishedAt: it.publishedAt, fetchedAt: it.fetchedAt, tags: it.tags, country: it.country }; }

  // "New since your last visit": lastSeen holds the time of the previous visit. A visit lasts until 30 minutes pass without
  // opening a radar page, so a reload or a move to the watchlist keeps the markers.
  async function visitStart() {
    var now = Date.now();
    var kept = null;
    try { kept = JSON.parse(root.sessionStorage.getItem('pgx.radar.visit') || 'null'); } catch (e) { kept = null; }
    var prev;
    if (kept && now - kept.at < 30 * 60000) prev = kept.prev;
    else prev = await getRow('lastSeen', null);
    try { root.sessionStorage.setItem('pgx.radar.visit', JSON.stringify({ at: now, prev: prev })); } catch (e) { /* private mode */ }
    await putRow('lastSeen', new Date(now).toISOString());
    return prev;
  }
  function markSeen() {
    var now = new Date().toISOString();
    try { root.sessionStorage.setItem('pgx.radar.visit', JSON.stringify({ at: Date.now(), prev: now })); } catch (e) { /* private mode */ }
    return putRow('lastSeen', now).then(function () { return now; });
  }

  // ---------- radar data: live from the server, or the snapshot baked into the site ----------
  function normItem(it, srcById) {
    var src = it.source && srcById[it.source.id] ? srcById[it.source.id] : null;
    var when = it.publishedAt || it.fetchedAt || '';
    return {
      id: String(it.id || it.url || it.title),
      title: plain(it.title) || 'Untitled item',
      url: safeHref(it.url),
      source: { id: String((it.source && it.source.id) || ''), name: plain((it.source && it.source.name) || (src && src.name) || '') || 'Unknown source' },
      summary: plain(it.summary),
      publishedAt: it.publishedAt || '',
      fetchedAt: it.fetchedAt || '',
      t: Date.parse(when) || 0,
      seenAt: Date.parse(it.fetchedAt || it.publishedAt || '') || 0,
      tags: (Array.isArray(it.tags) ? it.tags : []).map(String),
      country: String(it.country || '').toUpperCase(),
      group: String(it.group || (src && src.group) || ''),
      kind: String(it.kind || (src ? src.kind : '') || ''),
    };
  }
  function normSource(s) {
    return {
      id: String(s.id),
      name: plain(s.name || s.title || s.id),
      kind: s.kind || 'rss',
      url: safeHref(s.url),
      query: plain(s.query || ''),
      appId: String(s.appId || ''),
      country: String(s.country || s.gl || '').toUpperCase(),
      tags: (Array.isArray(s.tags) ? s.tags : []).map(String),
      group: String(s.group || ''),
      enabled: s.enabled !== false,
      manualOnly: s.manualOnly === true,
      intervalMin: Number(s.intervalMin) || parseEvery(s.every) || 0,
      preset: s.preset,
      hasPresetField: Object.prototype.hasOwnProperty.call(s, 'preset'),
      status: s.status || (s.error ? 'error' : s.lastFetchedAt ? 'ok' : 'pending'),
      error: plain(s.error || ''),
      lastFetchedAt: s.lastFetchedAt || null,
      itemCount: Number.isFinite(Number(s.itemCount)) && s.itemCount !== null && s.itemCount !== undefined ? Number(s.itemCount) : null,
      why: plain(s.why || s.description || ''),
    };
  }
  function normGroup(g) { return { id: String(g.id), label: plain(g.label || g.title || g.id), description: plain(g.description || g.why || '') }; }

  // Resolves { mode:'live'|'snapshot', items, sources, groups, status, generatedAt, note, error, canRefresh, canEdit, truncated }.
  async function loadModel() {
    var c = await core.ready();
    var m = { mode: 'snapshot', items: [], sources: [], groups: [], status: null, generatedAt: null, note: '', error: '', canRefresh: false, canEdit: false, truncated: false };
    var raw = null;
    if (c.info && c.info.features && c.info.features.radar) {
      try {
        var r = await Promise.all([core.get('api/radar/items?limit=200'), core.get('api/radar/sources').catch(function () { return null; })]);
        raw = { items: r[0].items || [], sources: (r[1] && r[1].sources) || [], groups: (r[1] && r[1].groups) || [] };
        m.mode = 'live';
        m.status = r[0].status || (r[1] && r[1].status) || null;
        m.truncated = raw.items.length >= 200;
        m.canRefresh = c.role === 'member' || c.role === 'admin';
        m.canEdit = m.canRefresh;
      } catch (e) {
        m.note = 'The server could not give the radar items (' + ((e && e.message) || 'unknown error') + '). This is the snapshot from the last build, not live news.';
      }
    } else if (c.info) {
      m.note = 'This server does not run the radar, so this is the snapshot from the last build, not live news.';
    }
    if (!raw) {
      var snap = await core.radarSnapshot();
      if (snap) { raw = { items: snap.items || [], sources: snap.sources || [], groups: snap.groups || [] }; m.generatedAt = snap.generatedAt || null; }
      else m.error = 'The radar snapshot could not be loaded. Reload the page. If it keeps failing, the site may have been built without it.';
    }
    if (raw) {
      m.sources = raw.sources.map(normSource);
      m.groups = raw.groups.map(normGroup);
      var byId = {};
      m.sources.forEach(function (s) { byId[s.id] = s; });
      m.items = raw.items.map(function (it) { return normItem(it, byId); }).sort(function (a, b) { return b.t - a.t; });
    }
    return m;
  }

  // Why an item is only a lead. Empty when nothing suggests more care than usual.
  var HEDGE = /\b(reportedly|rumou?r(?:s|ed)?|unconfirmed|allegedly|sources say|said to|leak(?:ed|s)?|speculat\w*)\b/i;
  function leadReason(it) {
    if (!it.summary || it.summary.length < 60 || it.summary.toLowerCase() === it.title.toLowerCase()) return 'Headline only. Open the source to read the story.';
    if (it.kind === 'gnews') return 'Found by a news search. The headline can differ from the article, so check the source.';
    if (it.kind === 'page') return 'A watched page changed. The radar cannot tell what the change means, so open the page.';
    if (HEDGE.test(it.title + ' ' + it.summary)) return 'The text says this is reported, not confirmed. Check the source.';
    return '';
  }

  // ---------- the status card every radar page starts with ----------
  function dataLine(m) {
    if (m.mode === 'live') {
      var s = m.status || {};
      var n = Number.isFinite(s.items) ? s.items : m.items.length;
      var k = Number.isFinite(s.sources) ? s.sources : m.sources.length;
      return (s.lastRefreshAt ? 'Last refresh ' + core.timeAgo(s.lastRefreshAt) + ' (' + core.fmtDateTime(s.lastRefreshAt) + '). ' : 'The server has not collected any items yet. ') +
        plural(n, 'item') + (k ? ' from ' + plural(k, 'source') : '') + (s.failed ? ', and ' + plural(s.failed, 'source') + ' failed' : '') + '.' + (s.refreshing ? ' Refreshing now.' : '');
    }
    return (m.generatedAt ? 'Collected ' + core.timeAgo(m.generatedAt) + ' (' + core.fmtDateTime(m.generatedAt) + '). ' : 'This copy has no collection date. ') +
      'It is a copy made when the site was built and it does not update by itself. ' + plural(m.items.length, 'item') + '.';
  }
  function howToRefresh() {
    return h('details', { class: 'pgx-radar-how' }, h('summary', null, 'How do I get fresh items?'),
      h('ol', null,
        h('li', null, 'Open a terminal in the Oracle folder on the computer that builds the site.'),
        h('li', null, 'Run ', h('code', null, 'npm run radar:refresh'), ' to collect new items.'),
        h('li', null, 'Rebuild the site with ', h('code', null, 'npm run build'), ' and publish it again.')),
      h('p', null, 'Or start the Oracle server with ', h('code', null, 'node server/index.mjs'), '. It keeps the radar live and can refresh on a schedule.'));
  }
  // o.refresh(button) runs the refresh; o.extra is a list of nodes shown under the text.
  function statusCard(m, o) {
    o = o || {};
    var live = m.mode === 'live';
    var minutes = core.info && core.info.features && core.info.features.radarAutoRefreshMin;
    var action = null;
    if (live && m.canRefresh && o.refresh) {
      action = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function (e) { o.refresh(e.currentTarget); } }, icon('refresh', 16), 'Refresh now');
    }
    var card = h('section', { class: 'pgx-card pgx-radar-status', 'aria-labelledby': 'pgx-radar-status-h' },
      h('div', { class: 'pgx-row pgx-row--between' },
        h('div', { class: 'pgx-grow' },
          h('h2', { id: 'pgx-radar-status-h' }, 'Where this data comes from'),
          h('p', { class: 'pgx-radar-mode' }, h('span', { class: 'pgx-badge ' + (live ? 'pgx-badge--ok' : 'pgx-badge--warn') }, live ? 'Live from the server' : 'Snapshot from the last build'), ' ', h('span', { class: 'pgx-radar-data' }, dataLine(m)))),
        action),
      m.note ? h('div', { class: 'callout callout--gold', role: 'status' }, h('p', null, h('span', { class: 'callout__label' }, 'Not live'), ' ' + m.note)) : null,
      !live && !m.error ? h('div', { class: 'callout callout--orange' }, h('p', null, h('span', { class: 'callout__label' }, 'Snapshot'), ' You are looking at items saved when this site was built. They can be days or weeks old. News that came out since then is not here.'), howToRefresh()) : null,
      live ? h('p', { class: 'pgx-help' }, (m.canRefresh ? '' : 'Only signed-in members can refresh manually. ') +
        (minutes ? 'Automatic news checks: every ' + minutes + ' minutes, even with the browser closed. Some sources have longer waits or are manual only.' : 'Automatic news checks are off on this server.')) : null,
      m.truncated ? h('p', { class: 'pgx-help' }, 'Showing the newest 200 items.') : null,
      o.extra || null);
    return card;
  }
  async function runRefresh(m, reload, button, sourceId) {
    var label = button.lastChild.textContent;
    button.disabled = true;
    button.lastChild.textContent = 'Checking…';
    try {
      await core.post('api/radar/refresh', sourceId ? { sourceId: sourceId, force: true } : { force: true });
      var fresh = await reload();
      for (var i = 0; i < 20 && fresh && fresh.status && fresh.status.refreshing; i++) {
        await new Promise(function (r) { setTimeout(r, 3000); });
        fresh = await reload();
      }
      core.toast(sourceId ? 'Checked this source.' : 'The radar was refreshed.', 'ok');
    } catch (e) {
      core.toast((e && e.message) || 'The refresh did not work. Try again in a minute.', 'error');
    } finally {
      if (button.isConnected) { button.disabled = false; button.lastChild.textContent = label; }
    }
  }

  // ---------- page 1: the feed ----------
  function createFeed(el) {
    var saved = core.settings.get('radar.filters', null) || {};
    var st = {
      m: null, hidden: [], draft: [], prev: null, shown: PAGE_SIZE, savedUrls: {}, sharedOk: false, saveTo: core.settings.get('radar.saveTo', 'browser'),
      f: { tags: Array.isArray(saved.tags) ? saved.tags : [], country: saved.country || 'all', group: saved.group || 'all', range: saved.range || 'all', q: '' },
    };
    var ui = {};
    var live = h('div', { class: 'pgx-sr', role: 'status', 'aria-live': 'polite' });
    function announce(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 40); }

    function days() { var r = RANGES.filter(function (x) { return x[0] === st.f.range; })[0]; return r ? r[2] : 0; }
    // Items that pass every filter except the one named in skip (used for the counts beside each filter choice).
    function visible(skip) {
      var f = st.f;
      var cutoff = days() ? Date.now() - days() * 86400000 : 0;
      var terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
      return st.m.items.filter(function (it) {
        if (st.hidden.indexOf(it.source.id) >= 0) return false;
        if (skip !== 'range' && cutoff && it.t < cutoff) return false;
        if (skip !== 'tags' && f.tags.length && !it.tags.some(function (t) { return f.tags.indexOf(t) >= 0; })) return false;
        if (skip !== 'country' && f.country !== 'all' && it.country !== f.country) return false;
        if (skip !== 'group' && f.group !== 'all' && it.group !== f.group) return false;
        if (terms.length) { var hay = (it.title + ' ' + it.summary + ' ' + it.source.name).toLowerCase(); if (!terms.every(function (t) { return hay.indexOf(t) >= 0; })) return false; }
        return true;
      });
    }
    function filtersActive() { var f = st.f; return Boolean(f.tags.length || f.country !== 'all' || f.group !== 'all' || f.range !== 'all' || f.q.trim()); }
    function saveFilters() { core.settings.set('radar.filters', { tags: st.f.tags, country: st.f.country, group: st.f.group, range: st.f.range }); }
    function isNew(it) { return Boolean(st.prev) && it.seenAt > Date.parse(st.prev); }

    // ----- filters -----
    var chipEls = { tags: {}, country: {} };
    function chip(label, key, value, on) {
      var count = h('span', { class: 'n', 'aria-hidden': 'true' });
      var b = h('button', { type: 'button', class: 'filter-chip', 'aria-pressed': 'false', onclick: on }, label, ' ', count, h('span', { class: 'pgx-sr' }));
      chipEls[key][value] = { btn: b, count: count, sr: b.lastChild, label: label };
      return b;
    }
    function buildFilters() {
      var tagChips = TAGS.map(function (t) {
        return chip(t[1], 'tags', t[0], function () {
          var i = st.f.tags.indexOf(t[0]);
          if (i >= 0) st.f.tags.splice(i, 1); else st.f.tags.push(t[0]);
          changed();
        });
      });
      var countryChips = [chip('All markets', 'country', 'all', function () { st.f.country = 'all'; changed(); })].concat(COUNTRIES.map(function (c) {
        return chip(c[1], 'country', c[0], function () { st.f.country = c[0]; changed(); });
      }));
      ui.q = h('input', { class: 'pgx-input', id: 'pgx-radar-q', type: 'search', autocomplete: 'off', placeholder: 'For example: loan-to-value', oninput: core.debounce(function () { st.f.q = ui.q.value; changed(true); }, 250) });
      ui.group = h('select', { class: 'pgx-select', id: 'pgx-radar-group', onchange: function () { st.f.group = ui.group.value; changed(); } });
      ui.range = h('select', { class: 'pgx-select', id: 'pgx-radar-range', onchange: function () { st.f.range = ui.range.value; changed(); } }, RANGES.map(function (r) { return h('option', { value: r[0] }, r[1]); }));
      ui.clear = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { st.f = { tags: [], country: 'all', group: 'all', range: 'all', q: '' }; ui.q.value = ''; changed(); ui.q.focus(); } }, 'Clear filters');
      ui.saveTo = h('select', { class: 'pgx-select', id: 'pgx-radar-saveto', onchange: function () { st.saveTo = ui.saveTo.value; core.settings.set('radar.saveTo', st.saveTo); } },
        h('option', { value: 'browser' }, 'This browser'), h('option', { value: 'shared' }, 'Shared on the server'));
      ui.saveToRow = h('div', { class: 'pgx-field pgx-hidden' }, h('label', { for: 'pgx-radar-saveto' }, 'Save items to'), ui.saveTo);
      return h('form', { class: 'pgx-card pgx-radar-filters', role: 'search', 'aria-label': 'Filter the radar feed', onsubmit: function (e) { e.preventDefault(); } },
        h('div', { class: 'pgx-field pgx-radar-search' }, h('label', { for: 'pgx-radar-q' }, 'Search titles and summaries'), ui.q),
        h('div', { class: 'pgx-radar-chipgroup', role: 'group', 'aria-labelledby': 'pgx-radar-topic-h' }, h('span', { class: 'pgx-label', id: 'pgx-radar-topic-h' }, 'Topic'), h('div', { class: 'pgx-radar-chips' }, tagChips)),
        h('div', { class: 'pgx-radar-chipgroup', role: 'group', 'aria-labelledby': 'pgx-radar-market-h' }, h('span', { class: 'pgx-label', id: 'pgx-radar-market-h' }, 'Market'), h('div', { class: 'pgx-radar-chips' }, countryChips)),
        h('div', { class: 'pgx-radar-selects' },
          h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-radar-group' }, 'Source group'), ui.group),
          h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-radar-range' }, 'Date range'), ui.range),
          ui.saveToRow),
        h('div', { class: 'pgx-row' }, ui.clear));
    }
    function paintFilters() {
      TAGS.forEach(function (t) {
        var c = chipEls.tags[t[0]];
        var n = visible('tags').filter(function (it) { return it.tags.indexOf(t[0]) >= 0; }).length;
        c.btn.setAttribute('aria-pressed', st.f.tags.indexOf(t[0]) >= 0 ? 'true' : 'false');
        c.count.textContent = n;
        c.sr.textContent = ' (' + plural(n, 'item') + ')';
      });
      var inCountry = visible('country');
      Object.keys(chipEls.country).forEach(function (code) {
        var c = chipEls.country[code];
        var n = code === 'all' ? inCountry.length : inCountry.filter(function (it) { return it.country === code; }).length;
        c.btn.setAttribute('aria-pressed', st.f.country === code ? 'true' : 'false');
        c.count.textContent = n;
        c.sr.textContent = ' (' + plural(n, 'item') + ')';
      });
      var inGroup = visible('group');
      ui.group.textContent = '';
      ui.group.appendChild(h('option', { value: 'all' }, 'All groups (' + inGroup.length + ')'));
      st.m.groups.forEach(function (g) {
        ui.group.appendChild(h('option', { value: g.id, selected: st.f.group === g.id }, g.label + ' (' + inGroup.filter(function (it) { return it.group === g.id; }).length + ')'));
      });
      ui.group.value = st.f.group;
      ui.range.value = st.f.range;
      ui.clear.classList.toggle('pgx-hidden', !filtersActive());
    }
    function changed(fromTyping) {
      st.shown = PAGE_SIZE;
      saveFilters();
      paintFilters();
      renderList(0);
    }

    // ----- one item -----
    function itemNode(it, n) {
      var nameBit = ': ' + clip(it.title, 70);
      var tid = 'pgx-radar-t-' + n;
      var title = it.url ? h('a', { href: it.url, target: '_blank', rel: 'noopener noreferrer' }, it.title, h('span', { class: 'pgx-sr' }, ' (opens in a new tab)')) : it.title;
      var iso = it.t ? new Date(it.t).toISOString() : '';
      var lead = leadReason(it);
      var inDraft = st.draft.some(function (d) { return d.id === it.id; });
      var isSaved = Boolean(it.url && st.savedUrls[it.url]);
      var tags = it.tags.filter(function (t) { return TAG_LABEL[t]; }).slice(0, 4).map(function (t) { return h('span', { class: 'pgx-radar-tag pgx-radar-tag--' + t }, TAG_LABEL[t]); });
      var saveBtn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', disabled: isSaved, onclick: function () { saveItem(it, saveBtn); } }, icon(isSaved ? 'check' : 'bookmark', 15), h('span', null, isSaved ? 'Saved' : 'Save to knowledge'), h('span', { class: 'pgx-sr' }, nameBit));
      var briefBtn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-pressed': inDraft ? 'true' : 'false', onclick: function () { toggleDraft(it, briefBtn); } }, icon(inDraft ? 'check' : 'listplus', 15), h('span', null, inDraft ? 'In the brief' : 'Add to a brief'), h('span', { class: 'pgx-sr' }, nameBit));
      return h('li', { class: 'pgx-radar-item' + (isNew(it) ? ' is-new' : ''), dataset: { id: it.id } },
        h('article', { 'aria-labelledby': tid },
          h('h4', { class: 'pgx-radar-item__title', id: tid, tabindex: '-1' }, title),
          h('p', { class: 'pgx-radar-item__meta' },
            h('span', { class: 'pgx-radar-srcname' }, it.source.name), ' · ',
            iso ? h('time', { datetime: iso, title: core.fmtDateTime(iso) }, core.timeAgo(iso)) : h('span', null, 'Date unknown'),
            isNew(it) ? [' ', h('span', { class: 'pgx-badge pgx-badge--info pgx-radar-new' }, 'New')] : null,
            tags.length ? [' ', tags] : null,
            it.country ? [' ', h('span', { class: 'pgx-radar-tag' }, countryName(it.country))] : null),
          it.summary ? h('p', { class: 'pgx-radar-sum' }, it.summary) : h('p', { class: 'pgx-radar-sum pgx-muted' }, 'No summary from the source.'),
          lead ? h('p', { class: 'pgx-radar-lead' }, h('span', { class: 'pgx-badge pgx-badge--warn' }, 'Lead to verify'), ' ' + lead) : null,
          h('div', { class: 'pgx-row pgx-radar-item__actions' },
            it.url ? h('a', { class: 'btn btn--ghost btn--sm', href: it.url, target: '_blank', rel: 'noopener noreferrer' }, icon('external', 15), 'Open source', h('span', { class: 'pgx-sr' }, nameBit + ' (opens in a new tab)')) : null,
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { askAi(it); } }, icon('spark', 15), 'Ask AI about this', h('span', { class: 'pgx-sr' }, nameBit)),
            saveBtn, briefBtn)));
    }
    function askAi(it) {
      var q = 'Explain this and why it matters for PropertyGuru: ' + it.title + ' (' + it.source.name + ', ' + (it.t ? new Date(it.t).toISOString().slice(0, 10) : 'date unknown') + ')' + (it.url ? ' ' + it.url : '');
      if (root.PGXLauncher && root.PGXLauncher.ask) root.PGXLauncher.ask(q);
      else core.toast('The AI chat could not open. Reload the page and try again.', 'error');
    }
    async function saveItem(it, b) {
      var shared = st.saveTo === 'shared' && st.sharedOk;
      b.disabled = true;
      b.querySelector('span').textContent = 'Saving…';
      var text = [it.title, '', it.summary || 'No summary from the source.', '', 'Source: ' + it.source.name, it.t ? 'Published: ' + new Date(it.t).toISOString().slice(0, 10) : '', it.url ? 'Link: ' + it.url : '', '', 'Saved from the Oracle radar. Only the title, the short summary and the link were kept, not the article.'].join('\n');
      var payload = { title: it.title, text: text, url: it.url || undefined, tags: ['radar'].concat(it.tags.filter(function (t) { return TAG_LABEL[t]; })), kind: 'clip' };
      try {
        if (shared) await PGX.kb.addSharedText(payload); else await PGX.kb.addText(payload);
        if (it.url) st.savedUrls[it.url] = true;
        b.replaceChildren(icon('check', 15), h('span', null, 'Saved'), h('span', { class: 'pgx-sr' }, ': ' + clip(it.title, 70)));
        core.toast(shared ? 'Saved to the shared knowledge on the server.' : 'Saved to your knowledge in this browser.', 'ok');
      } catch (e) {
        b.disabled = false;
        b.querySelector('span').textContent = 'Save to knowledge';
        core.toast((e && e.message) || 'The item could not be saved. Try again.', 'error');
      }
    }
    async function toggleDraft(it, b) {
      var i = st.draft.findIndex(function (d) { return d.id === it.id; });
      if (i >= 0) st.draft.splice(i, 1); else st.draft.push(snapItem(it));
      await putRow('briefDraft', st.draft);
      var on = i < 0;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.replaceChildren(icon(on ? 'check' : 'listplus', 15), h('span', null, on ? 'In the brief' : 'Add to a brief'), h('span', { class: 'pgx-sr' }, ': ' + clip(it.title, 70)));
      paintDraftLink();
      announce(on ? 'Added to your brief draft. ' + plural(st.draft.length, 'item') + ' in the draft.' : 'Removed from your brief draft.');
    }
    function paintDraftLink() {
      ui.draftLink.textContent = '';
      ui.draftLink.appendChild(h('span', null, 'Brief draft: ' + plural(st.draft.length, 'item') + '. '));
      ui.draftLink.appendChild(h('a', { href: core.root + 'radar/briefs.html' }, 'Open radar briefs'));
    }

    // ----- the list, grouped by day -----
    function renderList(focusFrom) {
      var all = visible();
      var shown = all.slice(0, st.shown);
      var total = st.m.items.length;
      var hiddenN = st.m.items.filter(function (it) { return st.hidden.indexOf(it.source.id) >= 0; }).length;
      ui.count.textContent = all.length
        ? 'Showing ' + shown.length + ' of ' + plural(all.length, 'item') + (filtersActive() ? ' that match your filters' : '') + '.' + (hiddenN ? ' ' + plural(hiddenN, 'item') + ' from sources you switched off are not shown.' : '')
        : '';
      ui.list.textContent = '';
      ui.more.textContent = '';
      ui.empty.textContent = '';
      if (!all.length) {
        if (!total) ui.empty.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'No radar items yet'), st.m.mode === 'live' ? 'The server has not collected any items. A member can use Refresh now, or you can check the Watchlist page.' : 'The snapshot has no items. Run npm run radar:refresh and rebuild the site, or start the Oracle server.'));
        else ui.empty.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'No items match these filters'), 'Try a different topic or a longer date range. ', btn('Clear filters', { sm: true, onclick: function () { ui.clear.click(); } })));
        return;
      }
      var lastKey = '';
      var ul = null;
      var firstNew = null;
      shown.forEach(function (it, i) {
        var key = it.t ? dayKey(it.t) : 'unknown';
        if (key !== lastKey) {
          lastKey = key;
          var hid = 'pgx-radar-day-' + key;
          ul = h('ul', { class: 'pgx-radar-items' });
          ui.list.appendChild(h('section', { class: 'pgx-radar-day', 'aria-labelledby': hid }, h('h3', { id: hid }, dayLabel(it.t)), ul));
        }
        var node = itemNode(it, i);
        ul.appendChild(node);
        if (i === focusFrom && focusFrom > 0) firstNew = node.querySelector('h4');
      });
      if (all.length > shown.length) {
        ui.more.appendChild(btn('Show ' + Math.min(PAGE_SIZE, all.length - shown.length) + ' more', { onclick: function () { var from = st.shown; st.shown += PAGE_SIZE; renderList(from); } }));
      }
      if (firstNew) firstNew.focus();
    }
    function paintNew() {
      ui.newBox.textContent = '';
      if (!st.prev) { ui.newBox.appendChild(h('p', { class: 'pgx-help' }, 'This is your first visit on this device. From your next visit, items that arrive in between are marked New.')); return; }
      var n = st.m.items.filter(function (it) { return st.hidden.indexOf(it.source.id) < 0 && isNew(it); }).length;
      if (!n) return;
      ui.newBox.appendChild(h('div', { class: 'callout callout--blue' }, h('p', null, h('span', { class: 'callout__label' }, 'New'), ' ' + plural(n, 'item') + ' arrived since your last visit (' + core.fmtDateTime(st.prev) + ').'),
        h('div', { class: 'pgx-row pgx-radar-actions' }, btn('Mark all as seen', { sm: true, onclick: async function () { st.prev = await markSeen(); paintNew(); renderList(0); announce('All items are marked as seen.'); } }))));
    }

    function render() {
      var m = st.m;
      el.textContent = '';
      ui.draftLink = h('p', { class: 'pgx-radar-draft pgx-small' });
      var card = statusCard(m, { refresh: function (b) { runRefresh(m, reloadData, b); }, extra: ui.draftLink });
      var root_ = h('div', { class: 'pgx-radar pgx-stack pgx-stack--lg' }, live, card);
      if (m.error) {
        root_.appendChild(h('div', { class: 'callout callout--red', role: 'alert' }, h('p', null, h('span', { class: 'callout__label' }, 'No data'), ' ' + m.error), h('div', { class: 'pgx-row pgx-radar-actions' }, btn('Try again', { onclick: function () { start(); } }))));
        el.appendChild(root_);
        return;
      }
      root_.appendChild(h('div', { class: 'callout callout--grey' }, h('p', null, h('span', { class: 'callout__label' }, 'Leads, not facts'), ' The radar keeps only titles, short summaries and links. Treat each item as a lead and open the source before you rely on it.')));
      ui.newBox = h('div', { class: 'pgx-stack' });
      ui.count = h('p', { class: 'pgx-radar-count', role: 'status', 'aria-live': 'polite' });
      ui.list = h('div', { class: 'pgx-radar-days' });
      ui.empty = h('div');
      ui.more = h('div', { class: 'pgx-radar-more' });
      root_.appendChild(ui.newBox);
      root_.appendChild(buildFilters());
      root_.appendChild(h('section', { class: 'pgx-stack', 'aria-labelledby': 'pgx-radar-list-h' }, h('h2', { id: 'pgx-radar-list-h' }, 'Latest items'), ui.count, ui.empty, ui.list, ui.more));
      el.appendChild(root_);
      ui.q.value = st.f.q;
      ui.saveTo.value = st.saveTo;
      ui.saveToRow.classList.toggle('pgx-hidden', !st.sharedOk);
      paintDraftLink();
      paintNew();
      paintFilters();
      renderList(0);
    }
    async function reloadData() {
      var m = await loadModel();
      st.m = m;
      if (!m.error) render();
      return m;
    }
    var pollTimer, checking = false;
    async function checkForNews() {
      if (!el.isConnected) { clearInterval(pollTimer); document.removeEventListener('visibilitychange', checkForNews); return; }
      if (checking || document.hidden) return;
      var previous = st.m;
      checking = true;
      try {
        var status = await core.get('api/radar/status');
        if (previous !== st.m) return;
        if (previous.mode === 'live' && previous.status && status.lastRefreshAt === previous.status.lastRefreshAt) {
          previous.status = status;
        } else {
          var m = await loadModel();
          if (previous !== st.m) return;
          if (m.mode !== 'live') throw new Error('The live feed is unavailable.');
          st.m = m;
          if (previous.mode !== 'live') render();
          else {
            var active = document.activeElement, row = active && active.closest('.pgx-radar-item');
            var slot = row ? Array.from(row.querySelectorAll('a,button,h4')).indexOf(active) : -1;
            paintNew(); paintFilters(); renderList(0);
            if (slot >= 0) {
              var kept = Array.from(ui.list.querySelectorAll('.pgx-radar-item')).find(function (it) { return it.dataset.id === row.dataset.id; });
              ((kept && kept.querySelectorAll('a,button,h4')[slot]) || ui.q).focus({ preventScroll: true });
            }
          }
        }
        el.querySelector('.pgx-radar-data').textContent = dataLine(st.m);
      } catch {
        el.querySelector('.pgx-radar-data').textContent = dataLine(st.m) + ' Cannot reach the live feed. Showing the last loaded headlines; will retry.';
      } finally { checking = false; }
    }
    async function start() {
      el.textContent = '';
      el.appendChild(h('div', { class: 'pgx-stack', 'aria-busy': 'true' }, h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--a' }), h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--b' })));
      var r = await Promise.all([loadModel(), getRow('hiddenSources', []), getRow('briefDraft', []), visitStart(), PGX.kb.canWriteShared().catch(function () { return false; }), PGX.kb.listLocal().catch(function () { return []; })]);
      st.m = r[0]; st.hidden = Array.isArray(r[1]) ? r[1] : []; st.draft = Array.isArray(r[2]) ? r[2] : []; st.prev = r[3]; st.sharedOk = r[4];
      r[5].forEach(function (s) { if (s.url) st.savedUrls[s.url] = true; });
      render();
      if (!pollTimer && core.info && core.info.features.radar) {
        pollTimer = setInterval(checkForNews, 60_000);
        document.addEventListener('visibilitychange', checkForNews);
      }
    }
    return { start: start };
  }

  // ---------- page 2: the watchlist ----------
  var LANGS = [['en', 'English'], ['th', 'Thai'], ['vi', 'Vietnamese'], ['id', 'Bahasa Indonesia'], ['ms', 'Bahasa Melayu']];
  var INTERVALS = [60, 360, 720, 1440, 10080];
  function hostOf(u) { try { return new URL(u).hostname; } catch (e) { return ''; } }

  function createSources(el) {
    var st = { m: null, hidden: [] };
    var rows = {};
    var live = h('div', { class: 'pgx-sr', role: 'status', 'aria-live': 'polite' });
    function announce(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 40); }
    function local() { return !st.m.canEdit; }
    function isOn(s) { return local() ? st.hidden.indexOf(s.id) < 0 : s.enabled; }
    function isCustom(s) { return s.hasPresetField && !s.preset; }

    function statusBits(s) {
      var out = [];
      if (s.status === 'error') out.push(h('span', { class: 'pgx-badge pgx-badge--bad' }, 'Problem'));
      else if (s.status === 'ok') out.push(h('span', { class: 'pgx-badge pgx-badge--ok' }, 'Working'));
      else if (s.status === 'disabled') out.push(h('span', { class: 'pgx-badge' }, 'Switched off'));
      else if (st.m.mode === 'live') out.push(h('span', { class: 'pgx-badge' }, 'Not checked yet'));
      var bits = [];
      if (s.lastFetchedAt) bits.push('Last checked ' + core.timeAgo(s.lastFetchedAt));
      else if (st.m.mode === 'live') bits.push('Never checked');
      else bits.push('Status is only known on a live server');
      if (s.itemCount !== null) bits.push(plural(s.itemCount, 'item'));
      if (s.manualOnly) bits.push('Manual refresh only');
      else if (s.intervalMin) bits.push(everyText(s.intervalMin));
      out.push(h('span', { class: 'pgx-small pgx-muted' }, ' ' + bits.join(' · ')));
      if (s.error) out.push(h('p', { class: (s.status === 'error' ? 'pgx-error' : 'pgx-small pgx-muted') + ' pgx-radar-src__err' }, s.error));
      return out;
    }

    function sourceRow(s, n) {
      var on = isOn(s);
      var sw = h('input', { type: 'checkbox', role: 'switch', id: 'pgx-radar-sw-' + n, checked: on });
      var state = h('span', { class: 'pgx-radar-switch__state', 'aria-hidden': 'true' }, on ? 'On' : 'Off');
      var li = h('li', { class: 'pgx-radar-src' + (on ? '' : ' is-off'), tabindex: '-1', dataset: { id: s.id } });
      sw.addEventListener('change', function () { toggle(s, sw, state, li); });
      var detail = s.kind === 'gnews' && s.query ? 'Search: ' + s.query : s.kind === 'itunes' && s.appId ? 'App ID ' + s.appId : s.url ? hostOf(s.url) : '';
      var tags = s.tags.filter(function (t) { return TAG_LABEL[t]; }).map(function (t) { return h('span', { class: 'pgx-radar-tag pgx-radar-tag--' + t }, TAG_LABEL[t]); });
      var ctrl = h('div', { class: 'pgx-radar-src__ctrl' },
        h('label', { class: 'pgx-radar-switch', for: sw.id }, sw, h('span', { class: 'pgx-radar-switch__ui', 'aria-hidden': 'true' }), state, h('span', { class: 'pgx-sr' }, (local() ? 'Show items from ' : 'Collect items from ') + s.name)));
      if (!local()) {
        var every = h('select', { class: 'pgx-select', id: 'pgx-radar-ev-' + n, onchange: function () { setInterval_(s, every); } },
          (INTERVALS.indexOf(s.intervalMin) < 0 && s.intervalMin ? [s.intervalMin].concat(INTERVALS) : INTERVALS).map(function (m) { return h('option', { value: m, selected: m === s.intervalMin }, cap(everyText(m))); }));
        var refresh = h('button', { type: 'button', class: 'btn btn--ghost btn--sm pgx-radar-src__refresh', onclick: function () { refreshOne(s, refresh, n); } }, icon('refresh', 15), h('span', null, 'Refresh this source'), h('span', { class: 'pgx-sr' }, ': ' + s.name));
        if (!s.manualOnly) ctrl.appendChild(h('div', { class: 'pgx-field pgx-radar-src__every' }, h('label', { for: every.id }, 'How often', h('span', { class: 'pgx-sr' }, ' ' + s.name)), every));
        ctrl.appendChild(refresh);
        if (isCustom(s)) ctrl.appendChild(h('button', { type: 'button', class: 'btn btn--danger btn--sm', onclick: function (e) { removeOne(s, e.currentTarget); } }, icon('trash', 15), 'Remove', h('span', { class: 'pgx-sr' }, ': ' + s.name)));
      }
      li.appendChild(h('div', { class: 'pgx-radar-src__main' },
        h('p', { class: 'pgx-radar-src__name' }, h('strong', null, s.name), ' ', h('span', { class: 'pgx-badge' }, KINDS[s.kind] || s.kind), s.country ? [' ', h('span', { class: 'pgx-radar-tag' }, countryName(s.country))] : null, tags.length ? [' ', tags] : null),
        detail ? h('p', { class: 'pgx-small pgx-muted pgx-radar-src__detail' }, detail) : null,
        s.why ? h('p', { class: 'pgx-small pgx-muted' }, s.why) : null,
        h('div', { class: 'pgx-radar-src__status' }, statusBits(s))));
      li.appendChild(ctrl);
      rows[s.id] = { li: li, n: n };
      return li;
    }

    async function toggle(s, sw, state, li) {
      var on = sw.checked;
      if (!local()) {
        sw.disabled = true;
        try { await core.patch('api/radar/sources/' + encodeURIComponent(s.id), { enabled: on }); s.enabled = on; } catch (e) {
          sw.checked = !on; sw.disabled = false; sw.focus();
          core.toast((e && e.message) || 'The change did not save. Try again.', 'error');
          return;
        }
        sw.disabled = false;
        sw.focus();
      } else {
        var i = st.hidden.indexOf(s.id);
        if (on && i >= 0) st.hidden.splice(i, 1);
        if (!on && i < 0) st.hidden.push(s.id);
        await putRow('hiddenSources', st.hidden);
      }
      state.textContent = on ? 'On' : 'Off';
      li.classList.toggle('is-off', !on);
      announce(s.name + (local() ? (on ? ' is shown in your feed.' : ' is hidden from your feed.') : (on ? ' is on. The server will check it.' : ' is off. The server stops checking it.')));
    }
    async function setInterval_(s, sel) {
      sel.disabled = true;
      try { await core.patch('api/radar/sources/' + encodeURIComponent(s.id), { intervalMin: Number(sel.value) }); s.intervalMin = Number(sel.value); announce(s.name + ' will be checked ' + everyText(s.intervalMin) + '.'); } catch (e) {
        sel.value = String(s.intervalMin);
        core.toast((e && e.message) || 'The change did not save. Try again.', 'error');
      }
      sel.disabled = false;
      sel.focus();
    }
    async function reloadRow(id) {
      var m = await loadModel();
      st.m = m;
      var ns = m.sources.filter(function (x) { return x.id === id; })[0];
      var old = rows[id];
      if (ns && old) { var li = sourceRow(ns, old.n); old.li.replaceWith(li); var b = li.querySelector('.pgx-radar-src__refresh'); if (b) b.focus(); }
      return m;
    }
    function refreshOne(s, b, n) { runRefresh(st.m, function () { return reloadRow(s.id); }, b, s.id); }
    async function removeOne(s, b) {
      var yes = await confirmDialog({ title: 'Remove this source?', message: '“' + s.name + '” will stop being checked. Items it already collected stay in the feed until they are replaced by newer ones.', confirmLabel: 'Remove source', danger: true, trigger: b });
      if (!yes) return;
      try { await core.del('api/radar/sources/' + encodeURIComponent(s.id)); } catch (e) { core.toast((e && e.message) || 'The source could not be removed. Try again.', 'error'); return; }
      st.m = await loadModel();
      render();
      announce('Source removed.');
      var hd = document.getElementById('pgx-radar-wl-h');
      if (hd) hd.focus();
    }

    // ----- add a source (server and member only) -----
    function addSection() {
      var m = st.m;
      var box = h('section', { class: 'pgx-card pgx-stack', 'aria-labelledby': 'pgx-radar-add-h' }, h('h2', { id: 'pgx-radar-add-h' }, 'Add a source'));
      if (m.mode !== 'live') { box.appendChild(h('p', { class: 'pgx-muted' }, 'Adding a source needs the Oracle server. Plain files show a fixed snapshot, so a new source would have nothing to feed. Start the server with ', h('code', null, 'node server/index.mjs'), ' to add feeds, searches, apps and pages.')); return box; }
      if (!m.canEdit) { box.appendChild(h('p', { class: 'pgx-muted' }, 'Only signed-in members can add sources. Sign in on the Connect AI page, then come back.')); return box; }
      var inputs = {};
      var errs = {};
      function fld(id, label, control, help, group) {
        var err = h('p', { class: 'pgx-error', id: 'pgx-radar-f-' + id + '-err', role: 'alert' });
        control.id = 'pgx-radar-f-' + id;
        control.setAttribute('aria-describedby', (help ? 'pgx-radar-f-' + id + '-help ' : '') + err.id);
        inputs[id] = control; errs[id] = err;
        return h('div', { class: 'pgx-field pgx-radar-kindfield', dataset: { kind: group || '' } }, h('label', { for: control.id }, label), help ? h('p', { class: 'pgx-help', id: 'pgx-radar-f-' + id + '-help' }, help) : null, control, err);
      }
      var sel = function (opts, val) { return h('select', { class: 'pgx-select' }, opts.map(function (o) { return h('option', { value: o[0], selected: o[0] === val }, o[1]); })); };
      var kinds = [['rss', 'An RSS or Atom feed'], ['gnews', 'A Google News search'], ['itunes', 'App Store release notes'], ['page', 'A web page to watch']];
      var kindRadios = kinds.map(function (k, i) {
        var r = h('input', { type: 'radio', name: 'pgx-radar-kind', id: 'pgx-radar-kind-' + k[0], value: k[0], checked: i === 0 });
        r.addEventListener('change', syncKind);
        return h('div', { class: 'pgx-check' }, r, h('label', { for: r.id }, k[1]));
      });
      var fields = [
        fld('feedurl', 'Feed address', h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', placeholder: 'https://example.com/feed.xml', autocomplete: 'off' }), 'The address of the feed, usually ending in .xml, .rss or .atom.', 'rss'),
        fld('query', 'Search words', h('input', { class: 'pgx-input', type: 'text', maxlength: '200', autocomplete: 'off', placeholder: 'For example: "home loan" OR mortgage' }), 'Use quotes for an exact phrase and OR between choices.', 'gnews'),
        fld('gcountry', 'Country', sel(COUNTRIES, 'SG'), '', 'gnews'),
        fld('lang', 'Language', sel(LANGS, 'en'), '', 'gnews'),
        fld('appid', 'App ID', h('input', { class: 'pgx-input', type: 'text', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', placeholder: '482524585' }), 'Open the app’s page in the App Store on the web. The ID is the number after “id” in the address. For apps.apple.com/sg/app/propertyguru/id482524585 it is 482524585.', 'itunes'),
        fld('acountry', 'Store country', sel(COUNTRIES, 'SG'), '', 'itunes'),
        fld('pageurl', 'Page address', h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', placeholder: 'https://example.com/news', autocomplete: 'off' }), 'The Oracle tells you when the text on this page changes. It respects the site’s robots.txt, so a page that asks not to be watched is skipped.', 'page'),
      ];
      var tagBoxes = TAGS.map(function (t) { return h('input', { type: 'checkbox', value: t[0] }); });
      var tagErr = h('p', { class: 'pgx-error', id: 'pgx-radar-f-tags-err', role: 'alert' });
      var tagSet = h('fieldset', { class: 'pgx-fieldset', 'aria-describedby': 'pgx-radar-f-tags-err' }, h('legend', null, 'Topics'), h('div', { class: 'pgx-radar-checks' }, TAGS.map(function (t, i) { return h('label', { class: 'pgx-check' }, tagBoxes[i], h('span', null, t[1])); })), tagErr);
      var group = fld('group', 'Group', sel([['mine', 'My sources']].concat(m.groups.filter(function (g) { return g.id !== 'mine'; }).map(function (g) { return [g.id, g.label]; })), 'mine'), '', '');
      var every = fld('every', 'Check every', sel(INTERVALS.map(function (x) { return [String(x), cap(everyText(x))]; }), '60'), 'News feeds default to hourly. Choose a longer wait if the publisher asks for one.', '');
      var name = fld('name', 'Name (optional)', h('input', { class: 'pgx-input', type: 'text', maxlength: '80', autocomplete: 'off', placeholder: 'For example: Mortgage news' }), 'How this source is called in the feed. Leave it empty to use the address or the search words.', '');
      var formErr = h('div', { class: 'callout callout--red pgx-hidden', role: 'alert' });
      var go = h('button', { type: 'submit', class: 'btn btn--primary' }, icon('plus', 16), h('span', null, 'Add source'));
      function kind() { return kindRadios.map(function (d) { return d.firstChild; }).filter(function (r) { return r.checked; })[0].value; }
      function syncKind() {
        var k = kind();
        inputs.every.value = k === 'rss' ? '60' : '720';
        every.classList.toggle('pgx-hidden', k === 'gnews');
        fields.forEach(function (f) { f.classList.toggle('pgx-hidden', f.dataset.kind !== k); });
      }
      function fail(id, msg) { errs[id].textContent = msg; inputs[id].setAttribute('aria-invalid', 'true'); }
      async function submit() {
        Object.keys(errs).forEach(function (k) { errs[k].textContent = ''; inputs[k].removeAttribute('aria-invalid'); });
        tagErr.textContent = '';
        formErr.classList.add('pgx-hidden');
        var k = kind();
        var first = null;
        var body = { kind: k, enabled: true, intervalMin: Number(inputs.every.value), tags: tagBoxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }), group: inputs.group.value };
        if (inputs.name.value.trim()) body.name = inputs.name.value.trim();
        function bad(id, msg) { fail(id, msg); if (!first) first = inputs[id]; }
        var httpUrl = function (v) { try { return /^https?:$/.test(new URL(v).protocol); } catch (e) { return false; } };
        if (k === 'rss') { var u = inputs.feedurl.value.trim(); if (!httpUrl(u)) bad('feedurl', 'Enter the feed address, starting with https:// or http://.'); body.url = u; }
        if (k === 'page') { var p = inputs.pageurl.value.trim(); if (!httpUrl(p)) bad('pageurl', 'Enter the page address, starting with https:// or http://.'); body.url = p; }
        if (k === 'gnews') { body.query = inputs.query.value.trim(); body.country = inputs.gcountry.value; body.language = inputs.lang.value; if (body.query.length < 2) bad('query', 'Enter at least two characters to search for.'); }
        if (k === 'itunes') { body.appId = inputs.appid.value.trim(); body.country = inputs.acountry.value; if (!/^\d{5,15}$/.test(body.appId)) bad('appid', 'The app ID is a number. Find it in the app’s App Store web address, after “id”.'); }
        if (!body.tags.length) { tagErr.textContent = 'Pick at least one topic.'; if (!first) first = tagBoxes[0]; }
        if (first) { formErr.textContent = ''; formErr.appendChild(h('p', null, h('span', { class: 'callout__label' }, 'Check the form'), ' Some answers need fixing before the source can be added.')); formErr.classList.remove('pgx-hidden'); first.focus(); return; }
        go.disabled = true;
        go.lastChild.textContent = 'Adding…';
        try {
          var res = await core.post('api/radar/sources', body);
          st.m = await loadModel();
          render();
          core.toast(res.source && res.source.manualOnly ? 'Source added. Use Refresh this source to check it.' : 'Source added. The server will check it soon.', 'ok');
          announce('Source added.');
          var row = res && res.source && rows[res.source.id];
          if (row) row.li.focus();
        } catch (e) {
          go.disabled = false;
          go.lastChild.textContent = 'Add source';
          formErr.textContent = '';
          formErr.appendChild(h('p', null, h('span', { class: 'callout__label' }, 'Not added'), ' ' + ((e && e.message) || 'The server could not add this source. Check the details and try again.')));
          formErr.classList.remove('pgx-hidden');
        }
      }
      box.appendChild(h('form', { class: 'pgx-stack pgx-radar-add', novalidate: true, onsubmit: function (e) { e.preventDefault(); submit(); } },
        h('p', { class: 'pgx-muted' }, 'The radar keeps only titles, short summaries and links from what you add.'),
        h('fieldset', { class: 'pgx-fieldset' }, h('legend', null, 'What do you want to watch?'), h('div', { class: 'pgx-radar-kinds' }, kindRadios)),
        fields, name, tagSet, group, every, formErr, h('div', { class: 'pgx-row' }, go)));
      syncKind();
      return box;
    }

    function render() {
      var m = st.m;
      rows = {};
      el.textContent = '';
      var root_ = h('div', { class: 'pgx-radar pgx-stack pgx-stack--lg' }, live, statusCard(m));
      if (m.error) { root_.appendChild(h('div', { class: 'callout callout--red', role: 'alert' }, h('p', null, h('span', { class: 'callout__label' }, 'No data'), ' ' + m.error), h('div', { class: 'pgx-row pgx-radar-actions' }, btn('Try again', { onclick: function () { start(); } })))); el.appendChild(root_); return; }
      root_.appendChild(h('div', { class: 'callout callout--blue' }, h('p', null, h('span', { class: 'callout__label' }, local() ? 'On this device only' : 'Server watchlist'), local()
        ? ' The switches below only choose which items you see on this device. They do not change what the radar collects' + (m.mode === 'live' ? ' (sign in as a member to change that).' : ', because this site shows a snapshot.')
        : ' Switching a source off stops the server from checking it for everyone who uses this Oracle.')));
      var all = m.sources.slice();
      var n = 0;
      var wl = h('section', { class: 'pgx-stack pgx-stack--lg', 'aria-labelledby': 'pgx-radar-wl-h' }, h('h2', { id: 'pgx-radar-wl-h', tabindex: '-1' }, 'Your watchlist'));
      if (!all.length) wl.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'No sources are listed'), m.mode === 'live' ? 'The server has no sources yet. Add one below.' : 'This snapshot does not list its sources. Start the Oracle server to see and change them.'));
      var groups = m.groups.slice();
      var known = {};
      groups.forEach(function (g) { known[g.id] = true; });
      if (all.some(function (s) { return !known[s.group]; })) groups.push({ id: '', label: 'Other sources', description: '' });
      groups.forEach(function (g, gi) {
        var list = all.filter(function (s) { return g.id ? s.group === g.id : !known[s.group]; });
        if (!list.length) return;
        var hid = 'pgx-radar-g-' + gi;
        wl.appendChild(h('section', { class: 'pgx-stack', 'aria-labelledby': hid }, h('h3', { id: hid }, g.label + ' (' + list.length + ')'), g.description ? h('p', { class: 'pgx-muted' }, g.description) : null,
          h('ul', { class: 'pgx-radar-sources' }, list.map(function (s) { return sourceRow(s, n++); }))));
      });
      root_.appendChild(wl);
      root_.appendChild(addSection());
      el.appendChild(root_);
    }
    async function start() {
      el.textContent = '';
      el.appendChild(h('div', { class: 'pgx-stack', 'aria-busy': 'true' }, h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--a' }), h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--b' })));
      var r = await Promise.all([loadModel(), getRow('hiddenSources', [])]);
      st.m = r[0]; st.hidden = Array.isArray(r[1]) ? r[1] : [];
      render();
    }
    return { start: start };
  }

  // ---------- page 3: briefs ----------
  var SECTION = { competitor: 'Competitor moves', regulation: 'Regulation and policy', market: 'Market and demand', design: 'Design and product signals' };
  var SECTION_NOTE = {
    competitor: 'Launches, partnerships, funding and app changes by other property platforms and lenders.',
    regulation: 'Rule changes, consultations, and central bank or housing authority news.',
    market: 'Prices, volumes, rates and affordability signals.',
    design: 'App changes, design-system news and interface patterns worth noting.',
  };
  function escMd(s) { return String(s).replace(/([\\`*_[\]<>])/g, '\\$1'); }
  var PERIODS = [[7, 'Last 7 days'], [1, 'Last 24 hours'], [30, 'Last 30 days']];

  function createBriefs(el) {
    var st = { m: null, hidden: [], draft: [], ai: { state: 'none' }, U: null, out: null, running: false, ctl: null, stream: '' };
    var ui = {};
    var live = h('div', { class: 'pgx-sr', role: 'status', 'aria-live': 'polite' });
    function announce(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 40); }
    function ready() { return st.ai.state === 'ready'; }

    // ----- the AI banner and the choices -----
    async function refreshAi() {
      try { st.ai = await PGX.ai.status(); } catch (e) { st.ai = { state: 'none' }; }
      paintAi();
    }
    function paintAi() {
      if (!ui.aiBox) return;
      var s = st.ai;
      ui.aiBox.textContent = '';
      if (s.state === 'ready') {
        ui.aiBox.appendChild(h('p', { class: 'pgx-muted pgx-radar-ai' }, h('span', { class: 'ai-dot pgx-dot--ready', 'aria-hidden': 'true' }), ' Briefs are written with ' + s.label + (s.detail ? ' (' + s.detail + ').' : '.') + ' ', h('a', { href: core.root + 'ai/connect.html' }, 'Change the AI')));
      } else if (s.state === 'locked') {
        var pass = h('input', { class: 'pgx-input', id: 'pgx-radar-pass', type: 'password', autocomplete: 'off', spellcheck: 'false' });
        var msg = h('p', { class: 'pgx-error', role: 'alert' });
        ui.aiBox.appendChild(h('div', { class: 'callout callout--gold' }, h('p', null, h('span', { class: 'callout__label' }, 'Key locked'), ' Your saved AI key is locked with a passphrase. Enter it to write briefs, or make a plain digest without an AI.'),
          h('form', { class: 'pgx-row pgx-radar-unlock', onsubmit: async function (e) {
            e.preventDefault(); msg.textContent = '';
            try { await PGX.ai.unlock(pass.value); await refreshAi(); announce('Your key is unlocked.'); } catch (err) { msg.textContent = (err && err.message) || 'That passphrase did not work.'; pass.focus(); }
          } }, h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-radar-pass' }, 'Passphrase'), pass), h('button', { type: 'submit', class: 'btn btn--primary' }, 'Unlock')), msg));
      } else {
        ui.aiBox.appendChild(h('div', { class: 'callout callout--blue' }, h('p', null, h('span', { class: 'callout__label' }, 'No AI connected'), ' A brief written by an AI needs one. You can still make a plain digest below: it lists the items by topic and needs no AI. ', h('a', { href: core.root + 'ai/connect.html' }, 'Connect an AI'))));
      }
      if (ui.go) ui.go.disabled = !ready() || st.running || !st.U;
      if (ui.why) ui.why.textContent = !st.U ? 'The brief writer did not load. Reload the page, or make a plain digest.' : ready() ? '' : 'Writing a brief is off until an AI is connected and unlocked.';
    }
    function values() {
      return { days: Number(ui.period.value), country: ui.country.value, tags: ui.tagBoxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }) };
    }
    // Items for the brief: this period, these topics, this market, minus sources switched off, plus anything added from the feed.
    function pick(f) {
      var cutoff = Date.now() - f.days * 86400000;
      var base = st.m.items.filter(function (it) {
        return st.hidden.indexOf(it.source.id) < 0 && it.t >= cutoff && (!f.tags.length || it.tags.some(function (t) { return f.tags.indexOf(t) >= 0; })) && (f.country === 'all' || it.country === f.country);
      }).slice(0, 30);
      var pins = st.draft.filter(function (d) { return !base.some(function (b) { return b.id === d.id; }); }).map(function (d) {
        return Object.assign({ t: Date.parse(d.publishedAt || d.fetchedAt || '') || 0, kind: '' }, d, { pinned: true });
      });
      var ids = {};
      st.draft.forEach(function (d) { ids[d.id] = true; });
      return base.map(function (it) { return Object.assign({}, it, { pinned: Boolean(ids[it.id]) }); }).concat(pins).sort(function (a, b) { return b.t - a.t; });
    }
    function itemSources(list) {
      return list.map(function (it, i) {
        var day = it.t ? new Date(it.t).toISOString().slice(0, 10) : '';
        var meta = [it.tags.length ? 'Tags: ' + it.tags.join(', ') : '', it.country ? 'Market: ' + it.country : '', it.pinned ? 'The reader added this item to the brief by hand.' : ''].filter(Boolean).join('. ');
        return { n: i + 1, kind: 'radar', title: it.title, heading: it.source.name, url: it.url || '', text: clip((day ? day + '. ' : '') + (it.summary || it.title) + (meta ? ' ' + meta + '.' : ''), 700) };
      });
    }
    function describe(f, n) {
      var topics = f.tags.length ? f.tags.map(function (t) { return TAG_LABEL[t]; }).join(', ') : 'all topics';
      var period = f.days === 1 ? 'last 24 hours' : 'last ' + f.days + ' days';
      return { topics: topics, period: period, market: f.country === 'all' ? 'all five markets' : countryName(f.country), title: period.charAt(0).toUpperCase() + period.slice(1) + ', ' + dayText(), subtitle: 'Topics: ' + topics + '. Market: ' + (f.country === 'all' ? 'all five markets' : countryName(f.country)) + '. ' + plural(n, 'radar item') + '.' };
    }
    function plainDigest(list, f) {
      var groups = {};
      var other = [];
      list.forEach(function (it, i) { var t = it.tags.filter(function (x) { return SECTION[x]; })[0]; (t ? (groups[t] = groups[t] || []) : other).push([it, i + 1]); });
      var line = function (p) { var it = p[0]; return '- **' + escMd(it.title) + '** (' + escMd(it.source.name) + (it.t ? ', ' + dayText(new Date(it.t)) : '') + ') [' + p[1] + ']' + (it.summary ? ' ' + escMd(clip(it.summary, 280)) : ''); };
      var md = ['*This digest was made without AI. It lists the radar items collected for the period, grouped by topic. Nothing here is summarised or checked, and each item is only a lead until you read its source.*', ''];
      TAGS.forEach(function (t) { if (groups[t[0]]) md = md.concat(['## ' + SECTION[t[0]], ''], groups[t[0]].map(line), ['']); });
      if (other.length) md = md.concat(['## Other items', ''], other.map(line), ['']);
      return md.join('\n');
    }
    function briefTemplate(f, d) {
      var tags = f.tags.length ? f.tags : TAGS.map(function (t) { return t[0]; });
      return {
        name: 'Radar brief',
        purpose: 'Tell the team what changed on the radar in the ' + d.period + ', grouped by topic, so nobody has to read every headline, and say what it means for a loan and mortgage product.',
        reader: 'A designer, researcher or product manager who has five minutes and will open the original page for anything that matters.',
        notes: 'Every source is a radar item: a headline or short summary collected from an outlet. It is a lead, not a verified fact. Put each item under the closest topic heading. Write one bullet per item, or per cluster of items about one event: what happened, the date, the outlet, [n], and a short clause on why it matters. When a heading has nothing, write "Nothing new in this period." Items marked as added by the reader were chosen by hand, so mention them even if they are old. When a bullet rests on a headline only, say "headline only". Do not use anything that is not in the sources.',
        headings: [['Summary', 'Three to five bullets: the changes that matter most, newest or most important first, and one line on how reliable the evidence is.']]
          .concat(tags.map(function (t) { return [SECTION[t], SECTION_NOTE[t]]; }))
          .concat([['What it means for PropertyGuru', 'Two to four design or product implications for a loan and mortgage product. Start each with "Inference:" unless a source states it.']]),
        length: 'about 400 to 800 words',
      };
    }

    // ----- the brief on screen -----
    var flushTimer = 0;
    function say(t) { ui.status.textContent = t || ''; }
    function renderPreview() {
      var o = st.out;
      var byN = {};
      o.sources.forEach(function (s) { byN[s.n] = s; });
      var text = st.running ? st.stream : o.markdown;
      ui.preview.textContent = '';
      if (!text.trim()) return;
      // PGX.md.render escapes all raw HTML, so its output is the one string allowed into innerHTML.
      ui.preview.innerHTML = PGX.md.render(text, { headingOffset: 1, linkTarget: '_blank', cite: function (n) { var s = byN[n]; var u = s && safeHref(s.url); return u ? { href: u, title: s.title } : null; } });
    }
    function streamTo(t) { st.stream = t; if (!flushTimer) flushTimer = setTimeout(function () { flushTimer = 0; renderPreview(); }, 80); }
    function paintOut() {
      var o = st.out;
      ui.out.classList.toggle('pgx-hidden', !o);
      if (!o) return;
      ui.outTitle.textContent = o.title;
      ui.stop.classList.toggle('pgx-hidden', !st.running);
      ui.save.disabled = st.running || Boolean(o.id) || !o.markdown.trim();
      ui.save.lastChild.textContent = o.id ? 'Saved in Reports' : 'Save to Reports';
      ui.dl.disabled = st.running || !o.markdown.trim();
      ui.openLink.classList.toggle('pgx-hidden', !o.id);
      if (o.id) ui.openLink.setAttribute('href', core.root + 'ai/reports.html#report=' + encodeURIComponent(o.id));
      if (ui.go) ui.go.disabled = !ready() || st.running || !st.U;
      ui.plain.disabled = st.running;
    }
    function showOut(o) {
      st.out = o;
      ui.notes.textContent = '';
      renderPreview();
      paintOut();
    }
    function noteNode(tone, label, text, extra) {
      return h('div', { class: 'callout callout--' + tone, role: tone === 'red' ? 'alert' : null }, h('p', null, h('span', { class: 'callout__label' }, label), ' ' + text), extra || null);
    }
    async function run(useAi) {
      var f = values();
      var d = describe(f, 0);
      var list = pick(f);
      if (!list.length) {
        var newest = st.m.items[0];
        showOut({ title: 'No items for this brief', markdown: '', sources: [], meta: {}, kind: 'brief' });
        ui.notes.appendChild(noteNode('gold', 'No items', 'Nothing matches the ' + d.period + ', ' + d.topics + ' and ' + d.market + '.' + (newest && newest.t ? ' The newest item on the radar is from ' + dayText(new Date(newest.t)) + '. Try a longer period or fewer filters.' : ' The radar has no dated items yet.')));
        say('');
        ui.outHead.focus();
        return;
      }
      d = describe(f, list.length);
      var sources = itemSources(list);
      var asOf = (st.m.status && st.m.status.lastRefreshAt) || st.m.generatedAt || '';
      var rec = { title: (useAi ? 'Radar brief: ' : 'Radar digest (no AI): ') + d.title, subtitle: d.subtitle, createdAt: nowIso(), kind: 'brief', markdown: '', sources: sources, meta: { mode: useAi ? 'radar brief' : 'plain digest, no AI', asOf: String(asOf).slice(0, 10) } };
      if (!useAi) {
        rec.markdown = plainDigest(list, f);
        rec.sources = sources.map(function (s) { return { n: s.n, title: s.title, url: s.url || undefined, kind: 'radar' }; });
        showOut(rec);
        say('Plain digest ready: ' + plural(list.length, 'item') + ' from the ' + d.period + '. No AI was used. Nothing is summarised or checked.');
        announce('Plain digest ready.');
        ui.outHead.focus();
        return;
      }
      var ctl = new AbortController();
      st.ctl = ctl; st.running = true; st.stream = '';
      showOut(rec);
      ui.outHead.focus();
      say('Writing from ' + plural(list.length, 'radar item') + '…');
      announce('Writing the brief.');
      var text = '';
      var res = null;
      var error = null;
      var conn = null;
      try {
        await refreshAi();
        if (!ready()) { var gone = new Error('No AI is connected any more. Open Connect AI to set one up, then try again.'); gone.code = 'missing_key'; throw gone; }
        conn = st.ai.conn;
        var built = PGX.rag.buildMessages({ question: 'Write the radar brief described in your instructions.\nPeriod: the ' + d.period + ' (to ' + dayText() + ')\nTopics: ' + d.topics + '\nMarket: ' + d.market + '\nRadar items provided: ' + list.length, sources: sources, asOf: siteAsOf() });
        res = await PGX.ai.chat(conn, { system: st.U.systemPrompt(briefTemplate(f, d), siteAsOf()), messages: built.messages, signal: ctl.signal }, { onToken: function (t) { text += t; streamTo(text); } });
        if (res && typeof res.text === 'string' && res.text.length >= text.length) text = res.text;
      } catch (e) { error = e; }
      st.running = false; st.ctl = null;
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = 0; }
      var stopped = ctl.signal.aborted;
      var c = st.U.compactCitations(st.U.stripSourcesSection(text), sources);
      rec.markdown = c.markdown;
      rec.sources = c.sources;
      rec.meta.model = (res && res.model) || (conn && conn.model) || '';
      rec.meta.provider = conn ? (PGX.providers && PGX.providers.TYPES && PGX.providers.TYPES[conn.type] ? PGX.providers.TYPES[conn.type].short || PGX.providers.TYPES[conn.type].label : conn.type) : '';
      if (stopped) rec.meta.mode = 'radar brief, stopped early'; else if (error) rec.meta.mode = 'radar brief, incomplete';
      showOut(rec);
      var n = c.markdown.trim() ? c.markdown.trim().split(/\s+/).length : 0;
      if (stopped) { say('Stopped. The text so far is kept (' + plural(n, 'word') + '). You can save it, download it or write it again.'); announce('Writing stopped.'); }
      else if (error) {
        var code = error.code;
        var msg = code === 'locked' ? 'Your saved AI key is locked. Enter your passphrase above, then try again.' : (PGX.ai.explain ? PGX.ai.explain(error, conn) : error.message) || 'Something went wrong.';
        if (code === 'locked') refreshAi();
        ui.notes.appendChild(noteNode('red', 'The AI could not finish', msg + (n ? ' The text so far is kept below.' : ''), h('div', { class: 'pgx-row pgx-radar-actions' }, btn('Try again', { onclick: function () { run(true); } }),
          code === 'missing_key' || code === 'no_model' || code === 'signin_required' ? h('a', { class: 'btn btn--ghost', href: core.root + 'ai/connect.html' }, 'Open Connect AI') : null)));
        say('The AI stopped with an error.');
        announce('The AI stopped with an error.');
      } else {
        say('Done: ' + plural(n, 'word') + ' and ' + plural(c.cited, 'cited source') + '. Every item is a lead, so check the sources that matter.');
        announce('The brief is ready.');
        if (n && !c.cited) ui.notes.appendChild(noteNode('gold', 'No citations', 'The AI did not cite any of the ' + plural(list.length, 'radar item') + '. Treat every claim as unchecked and compare it with the items yourself.'));
      }
    }
    async function saveOut() {
      var o = st.out;
      ui.save.disabled = true;
      try {
        var rec = await st.U.saveReport(o, { title: o.title, subtitle: o.subtitle });
        o.id = rec.id;
        paintOut();
        core.toast('Saved in Reports.', 'ok');
        announce('Brief saved in Reports.');
        loadSaved();
      } catch (e) { ui.save.disabled = false; core.toast('The brief could not be saved. Download it to keep a copy.', 'error'); }
    }
    function download(rec, trigger, saved) {
      if (!st.U) { core.toast('The download part did not load. Reload the page and try again.', 'error'); return; }
      st.U.exportDialog(rec, { trigger: trigger, saved: saved });
    }

    // ----- items added from the feed, and saved briefs -----
    function paintDraft() {
      ui.draftList.textContent = '';
      if (!st.draft.length) { ui.draftList.appendChild(h('li', { class: 'pgx-muted' }, 'Nothing yet. On the feed, choose “Add to a brief” on an item to collect it here. Collected items are always part of the next brief.')); ui.clearDraft.classList.add('pgx-hidden'); return; }
      ui.clearDraft.classList.remove('pgx-hidden');
      st.draft.forEach(function (d) {
        var rm = h('button', { type: 'button', class: 'pgx-btn-icon', 'aria-label': 'Remove from the brief: ' + clip(d.title, 60), onclick: async function () {
          st.draft = st.draft.filter(function (x) { return x.id !== d.id; });
          await putRow('briefDraft', st.draft);
          paintDraft();
          announce('Removed from the brief draft.');
          ui.draftHead.focus();
        } }, icon('x', 16));
        ui.draftList.appendChild(h('li', { class: 'pgx-radar-draftitem' }, h('span', { class: 'pgx-grow' }, h('strong', null, d.title), h('span', { class: 'pgx-small pgx-muted' }, ' ' + ((d.source && d.source.name) || '') + (d.publishedAt ? ', ' + dayText(new Date(d.publishedAt)) : ''))), rm));
      });
    }
    async function loadSaved() {
      var rows = [];
      try { rows = (await store.all('reports')).filter(function (r) { return r.kind === 'brief'; }); } catch (e) { rows = []; }
      var stamp = function (r) { return Date.parse(r.updatedAt || r.createdAt || '') || 0; };
      rows.sort(function (a, b) { return stamp(b) - stamp(a); });
      ui.saved.textContent = '';
      if (!rows.length) { ui.saved.appendChild(h('li', { class: 'pgx-empty' }, h('strong', null, 'No saved briefs yet'), 'Make a brief above and choose Save to Reports.')); return; }
      rows.forEach(function (r) {
        var name = r.title || 'Radar brief';
        var dl = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { download(r, dl, true); } }, icon('download', 15), 'Download', h('span', { class: 'pgx-sr' }, ': ' + name));
        var del = h('button', { type: 'button', class: 'btn btn--danger btn--sm', onclick: async function () {
          var yes = await confirmDialog({ title: 'Delete this brief?', message: '“' + name + '” will be removed from Reports in this browser. Download it first if you want to keep a copy.', confirmLabel: 'Delete brief', danger: true, trigger: del });
          if (!yes) return;
          try { await store.del('reports', r.id); } catch (e) { core.toast('The brief could not be deleted. Try again.', 'error'); return; }
          await loadSaved(); announce('Brief deleted.'); ui.savedHead.focus();
        } }, icon('trash', 15), 'Delete', h('span', { class: 'pgx-sr' }, ': ' + name));
        ui.saved.appendChild(h('li', { class: 'pgx-rep-item pgx-radar-saveditem', dataset: { id: r.id } },
          h('div', { class: 'pgx-radar-saveditem__main' }, h('h3', { class: 'pgx-radar-saveditem__title' }, h('a', { href: core.root + 'ai/reports.html#report=' + encodeURIComponent(r.id) }, name)),
            h('p', { class: 'pgx-small pgx-muted' }, h('span', { class: 'pgx-badge ' + (/no AI/.test((r.meta && r.meta.mode) || '') ? '' : 'pgx-badge--ai') }, /no AI/.test((r.meta && r.meta.mode) || '') ? 'Plain digest' : 'Written with AI'), ' ' + core.fmtDateTime(r.updatedAt || r.createdAt) + ' · ' + plural((r.sources || []).length, 'source'))),
          h('div', { class: 'pgx-row' }, dl, del)));
      });
    }

    function render() {
      var m = st.m;
      el.textContent = '';
      ui.aiBox = h('div');
      ui.period = h('select', { class: 'pgx-select', id: 'pgx-radar-period' }, PERIODS.map(function (p) { return h('option', { value: p[0] }, p[1]); }));
      ui.country = h('select', { class: 'pgx-select', id: 'pgx-radar-country' }, [h('option', { value: 'all' }, 'All five markets')].concat(COUNTRIES.map(function (c) { return h('option', { value: c[0] }, c[1]); })));
      ui.tagBoxes = TAGS.map(function (t) { return h('input', { type: 'checkbox', value: t[0] }); });
      ui.go = h('button', { type: 'button', class: 'btn btn--primary', 'aria-describedby': 'pgx-radar-why', onclick: function () { run(true); } }, icon('spark', 16), 'Write the brief with AI');
      ui.plain = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { run(false); } }, icon('file', 16), 'Make a plain digest (no AI)');
      ui.why = h('p', { class: 'pgx-help', id: 'pgx-radar-why' });
      ui.outHead = h('h2', { id: 'pgx-radar-out-h', tabindex: '-1' }, 'Your brief');
      ui.outTitle = h('p', { class: 'pgx-radar-outtitle' });
      ui.status = h('p', { class: 'pgx-radar-status-line pgx-muted', role: 'status', 'aria-live': 'polite' });
      ui.notes = h('div', { class: 'pgx-stack pgx-radar-notes' });
      ui.preview = h('div', { class: 'pgx-md pgx-radar-preview', tabindex: '0', role: 'region', 'aria-label': 'Preview of the brief' });
      ui.stop = btn('Stop', { icon: 'stop', cls: 'btn--primary pgx-hidden', onclick: function () { if (st.ctl) st.ctl.abort(); } });
      ui.save = btn('Save to Reports', { icon: 'save', cls: 'btn--primary', onclick: saveOut });
      ui.dl = btn('Download', { icon: 'download', onclick: function () { download(st.out, ui.dl, Boolean(st.out.id)); } });
      ui.openLink = h('a', { class: 'btn btn--ghost pgx-hidden', href: '#' }, 'Open in Reports');
      ui.out = h('section', { class: 'pgx-card pgx-stack pgx-hidden', 'aria-labelledby': 'pgx-radar-out-h' }, ui.outHead, ui.outTitle, h('div', { class: 'pgx-row' }, ui.stop, ui.save, ui.dl, ui.openLink), ui.status, ui.notes, ui.preview);
      ui.draftHead = h('h2', { id: 'pgx-radar-draft-h', tabindex: '-1' }, 'Items you added from the feed');
      ui.draftList = h('ul', { class: 'pgx-radar-draftlist' });
      ui.clearDraft = btn('Clear all', { sm: true, onclick: async function () { st.draft = []; await putRow('briefDraft', []); paintDraft(); announce('The brief draft is empty.'); } });
      ui.savedHead = h('h2', { id: 'pgx-radar-saved-h', tabindex: '-1' }, 'Saved briefs');
      ui.saved = h('ul', { class: 'pgx-rep-list pgx-radar-savedlist' });
      el.appendChild(h('div', { class: 'pgx-radar pgx-stack pgx-stack--lg' }, live, statusCard(m),
        m.error ? h('div', { class: 'callout callout--red', role: 'alert' }, h('p', null, h('span', { class: 'callout__label' }, 'No data'), ' ' + m.error)) : null,
        ui.aiBox,
        h('section', { class: 'pgx-card pgx-stack', 'aria-labelledby': 'pgx-radar-mk-h' },
          h('h2', { id: 'pgx-radar-mk-h' }, 'Make a brief'),
          h('p', { class: 'pgx-muted' }, 'A brief summarises the radar items from one period, grouped by topic, with the source on every line. Items you collected from the feed are always included.'),
          h('form', { class: 'pgx-stack', onsubmit: function (e) { e.preventDefault(); } },
            h('div', { class: 'pgx-radar-briefform' },
              h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-radar-period' }, 'Period'), ui.period),
              h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-radar-country' }, 'Market'), ui.country, h('p', { class: 'pgx-help' }, 'Items with no market are left out when you pick one.'))),
            h('fieldset', { class: 'pgx-fieldset' }, h('legend', null, 'Topics (leave all unticked for every topic)'), h('div', { class: 'pgx-radar-checks' }, TAGS.map(function (t, i) { return h('label', { class: 'pgx-check' }, ui.tagBoxes[i], h('span', null, t[1])); }))),
            h('div', { class: 'pgx-row' }, ui.go, ui.plain),
            ui.why)),
        ui.out,
        h('section', { class: 'pgx-card pgx-stack', 'aria-labelledby': 'pgx-radar-draft-h' }, h('div', { class: 'pgx-row pgx-row--between' }, ui.draftHead, ui.clearDraft), ui.draftList),
        h('section', { class: 'pgx-stack', 'aria-labelledby': 'pgx-radar-saved-h' }, ui.savedHead, ui.saved)));
      paintDraft();
      paintAi();
      paintOut();
      loadSaved();
    }
    async function start() {
      el.textContent = '';
      el.appendChild(h('div', { class: 'pgx-stack', 'aria-busy': 'true' }, h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--a' }), h('div', { class: 'pgx-skeleton pgx-radar-skel pgx-radar-skel--b' })));
      var r = await Promise.all([loadModel(), getRow('hiddenSources', []), getRow('briefDraft', []), core.load(['ui-reports']).then(function () { return PGX.reportsUi; }, function () { return null; })]);
      st.m = r[0]; st.hidden = Array.isArray(r[1]) ? r[1] : []; st.draft = Array.isArray(r[2]) ? r[2] : []; st.U = r[3];
      try { st.ai = await PGX.ai.status(); } catch (e) { st.ai = { state: 'none' }; }
      render();
      document.addEventListener('pgx:status', refreshAi);
      root.addEventListener('beforeunload', function (e) { if (st.running) { e.preventDefault(); e.returnValue = ''; } });
    }
    return { start: start };
  }

  PGX.radarUi = { leadReason: leadReason, plain: plain, safeHref: safeHref };
  PGX.pages.radar = { mount: function (el) { return createFeed(el).start(); } };
  PGX.pages['radar-sources'] = { mount: function (el) { return createSources(el).start(); } };
  PGX.pages['radar-briefs'] = { mount: function (el) { return createBriefs(el).start(); } };
})(window);
