/* PGX.core: shared browser plumbing for the AI, knowledge and radar features.
   - detects whether the Oracle is running with its server (api/config) or as plain static files
   - small API client, settings, event bus, toasts and a safe DOM builder
   Works from file:// (static mode, no network detection). Classic script, no dependencies. */
(function (root) {
  'use strict';
  var PGX = (root.PGX = root.PGX || {});
  var ROOT = root.PG_ROOT || '';
  var isFile = root.location.protocol === 'file:';

  // ---------- events ----------
  var handlers = {};
  function on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return function () { off(evt, fn); }; }
  function off(evt, fn) { handlers[evt] = (handlers[evt] || []).filter(function (f) { return f !== fn; }); }
  function emit(evt, data) { (handlers[evt] || []).slice().forEach(function (f) { try { f(data); } catch (e) { /* a listener must not break others */ } }); }

  // ---------- settings (small preferences only; secrets and bulk data live elsewhere) ----------
  var mem = {};
  var SETTINGS_KEY = 'pgx.settings';
  function readAll() {
    try { return JSON.parse(root.localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) { return mem; }
  }
  var settings = {
    get: function (k, d) { var a = readAll(); return a[k] === undefined ? d : a[k]; },
    set: function (k, v) {
      var a = readAll();
      a[k] = v;
      try { root.localStorage.setItem(SETTINGS_KEY, JSON.stringify(a)); } catch (e) { mem = a; }
      emit('settings', { key: k, value: v });
    },
    del: function (k) {
      var a = readAll();
      delete a[k];
      try { root.localStorage.setItem(SETTINGS_KEY, JSON.stringify(a)); } catch (e) { mem = a; }
      emit('settings', { key: k, value: undefined });
    },
  };

  // ---------- helpers ----------
  function uid(prefix) {
    var b = new Uint8Array(9);
    root.crypto.getRandomValues(b);
    var s = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return (prefix || 'id') + '_' + s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  }
  function timeAgo(iso) {
    if (!iso) return 'never';
    var t = Date.parse(iso);
    if (!isFinite(t)) return 'unknown';
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + ' d ago';
    return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function fmtDateTime(iso) {
    var t = Date.parse(iso);
    return isFinite(t) ? new Date(t).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms);
    };
  }
  function download(data, filename, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.hidden = true;
    a.setAttribute('aria-hidden', 'true');
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  function copyText(text) {
    if (root.navigator.clipboard && root.isSecureContext) return root.navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); } finally { ta.remove(); }
    });
  }

  // DOM builder: h('div', {class:'x', onclick: fn, 'aria-label': 'y'}, 'text', childNode, [more]). Never parses HTML.
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'open') { if (v) el[k] = true; }
        else el.setAttribute(k, v === true ? '' : String(v));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { append(el, x); });
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }

  // ---------- toasts ----------
  var live;
  function toast(message, kind) {
    if (!live) {
      live = h('div', { class: 'pgx-toasts', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(live);
    }
    var t = h('div', { class: 'pgx-toast' + (kind ? ' pgx-toast--' + kind : '') }, message);
    live.appendChild(t);
    setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { t.remove(); }, 300); }, kind === 'error' ? 7000 : 3500);
  }

  // ---------- API client and server detection ----------
  function ApiError(status, data, fallback) {
    var e = new Error((data && data.error && data.error.message) || (typeof data === 'string' && data.slice(0, 200)) || fallback || 'The request failed.');
    e.status = status;
    e.code = (data && data.error && data.error.code) || 'error';
    e.data = data;
    return e;
  }
  function api(method, path, body, opts) {
    opts = opts || {};
    var init = { method: method, credentials: 'same-origin', headers: { 'x-oracle-client': '1', accept: 'application/json' }, signal: opts.signal };
    if (body !== undefined && body !== null) {
      if (body instanceof Blob || body instanceof ArrayBuffer || body instanceof Uint8Array) {
        init.body = body;
        Object.keys(opts.headers || {}).forEach(function (k) { init.headers[k] = opts.headers[k]; });
      } else {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
    }
    return fetch(ROOT + path, init).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (opts.raw && r.ok) return r;
      return (/json/.test(ct) ? r.json() : r.text()).catch(function () { return null; }).then(function (data) {
        if (!r.ok) throw ApiError(r.status, data);
        return data;
      });
    });
  }

  var info = null;
  var detecting = null;
  // The Oracle server adds "Server-Timing: oracle" to every page it serves, which a page can read without any request.
  // On plain static hosting the header is absent, so we skip the probe and keep the console clean (a 404 would be logged).
  function serverHint() {
    try {
      var nav = root.performance && root.performance.getEntriesByType && root.performance.getEntriesByType('navigation')[0];
      if (nav && nav.serverTiming) return nav.serverTiming.some(function (t) { return t.name === 'oracle'; }) ? 'yes' : 'no';
    } catch (e) { /* unsupported */ }
    return 'unknown';
  }
  function detect(force) {
    if (detecting && !force) return detecting;
    detecting = new Promise(function (resolve) {
      if (isFile || !root.fetch) return resolve(null);
      if (serverHint() === 'no' && !root.PG_FORCE_API && !force) return resolve(null);
      var ctl = root.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); resolve(null); }, 2500);
      fetch(ROOT + 'api/config', { credentials: 'same-origin', headers: { accept: 'application/json' }, signal: ctl && ctl.signal })
        .then(function (r) { return r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null; })
        .then(function (j) { clearTimeout(timer); resolve(j && j.app === 'propertyguru-oracle' ? j : null); })
        .catch(function () { clearTimeout(timer); resolve(null); });
    }).then(function (j) {
      info = j;
      emit('core:ready', core);
      return core;
    });
    return detecting;
  }

  var core = {
    root: ROOT,
    isFile: isFile,
    isSecure: root.isSecureContext !== false,
    get info() { return info; },
    get mode() { return info ? 'server' : 'static'; },
    get role() { return info ? info.auth.role : 'anonymous'; },
    ready: function () { return detect(false); },
    refresh: function () { return detect(true); },
    api: api,
    get: function (p, o) { return api('GET', p, undefined, o); },
    post: function (p, b, o) { return api('POST', p, b, o); },
    patch: function (p, b, o) { return api('PATCH', p, b, o); },
    put: function (p, b, o) { return api('PUT', p, b, o); },
    del: function (p, o) { return api('DELETE', p, undefined, o); },
    // The Oracle's own origin plus base path, as a full URL ending without a slash.
    siteBase: function () {
      var u = new URL(ROOT || './', root.location.href);
      return (u.origin === 'null' ? u.href : u.origin + u.pathname).replace(/\/$/, '');
    },
    on: on, off: off, emit: emit, settings: settings,
    uid: uid, esc: esc, fmtBytes: fmtBytes, timeAgo: timeAgo, fmtDateTime: fmtDateTime, debounce: debounce, download: download, copyText: copyText, toast: toast, h: h,
  };
  // ---------- lazy module loader (classic scripts, works from file://) ----------
  // name -> modules that must be loaded first. Files are assets/js/ai/pgx-<name>.js
  var MODULES = {
    core: [], store: [], md: [], zip: [], text: [], chunk: [], feed: [], sse: [],
    'providers-data': [], 'providers-errors': ['providers-data'], 'providers-explain': ['providers-data', 'providers-errors'],
    'providers-wire': ['providers-data', 'providers-errors'], 'providers-read': ['providers-wire'],
    'report-docx': ['zip', 'md'], 'report-html': ['md'],
    pdf: ['zip', 'pdf-fonts'], 'pdf-fonts': [], office: ['zip', 'text'], extract: ['zip', 'text', 'pdf', 'office', 'chunk'], report: ['zip', 'md', 'report-docx', 'report-html'],
    providers: ['sse', 'providers-data', 'providers-errors', 'providers-explain', 'providers-wire', 'providers-read'], oauth: ['providers'], ai: ['store', 'providers', 'oauth'], kb: ['store', 'chunk'], rag: ['chunk', 'kb', 'ai'],
    chat: ['md', 'ai', 'rag', 'kb', 'store', 'report'],
    'ui-connect': ['ai'], 'ui-knowledge': ['kb', 'store', 'ai'], 'ui-reports': ['report', 'store', 'md', 'ai', 'rag'], 'ui-radar': ['store', 'feed', 'ai', 'kb', 'md', 'rag'],
    'ui-plugin': ['ai'], 'ui-hub': ['ai', 'kb'],
  };
  var loaded = {};
  var pending = {};
  function loadOne(name) {
    if (loaded[name]) return Promise.resolve();
    if (pending[name]) return pending[name];
    var deps = (MODULES[name] || []).map(loadOne);
    pending[name] = Promise.all(deps).then(function () {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = ROOT + 'assets/js/ai/pgx-' + name + '.js';
        s.onload = function () { loaded[name] = true; resolve(); };
        s.onerror = function () { delete pending[name]; reject(new Error('Could not load the "' + name + '" part of the AI features.')); };
        document.head.appendChild(s);
      });
    });
    return pending[name];
  }
  function loadCss() {
    if (document.querySelector('link[data-pgx-css]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = ROOT + 'assets/css/ai.css';
    l.setAttribute('data-pgx-css', '');
    document.head.appendChild(l);
  }
  core.load = function (names) {
    loadCss();
    var list = Array.isArray(names) ? names : [names];
    return list.reduce(function (p, n) { return p.then(function () { return loadOne(n); }); }, Promise.resolve());
  };
  core.modules = MODULES;
  // The radar snapshot baked at build time. Loaded as a script so it also works when the site is opened from disk (fetch cannot read file://).
  core.radarSnapshot = function () {
    if (root.PG_RADAR) return Promise.resolve(root.PG_RADAR);
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = ROOT + 'assets/js/radar-snapshot.js';
      s.onload = function () { resolve(root.PG_RADAR || null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    }).then(function (snap) {
      if (snap || isFile) return snap;
      return fetch(ROOT + 'assets/radar-snapshot.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    });
  };
  // Modules already on the page (loaded with <script> tags) count as loaded.
  ['core', 'store'].forEach(function (n) { if (PGX[n]) loaded[n] = true; });

  PGX.core = core;
  PGX.h = h;
  loaded.core = true;
})(typeof window !== 'undefined' ? window : globalThis);
