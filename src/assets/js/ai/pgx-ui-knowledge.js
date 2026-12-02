/* PGX.pages.knowledge: add your own links, files and text, keep links fresh, and test what the search finds.
   Two places to keep knowledge: in this browser (always, no server) and shared on the Oracle server (members only).
   Secrets for links that need a login are typed into password fields, sent once to the server, and never shown again.
   Requires PGX.core, PGX.store, PGX.kb. PGX.extract loads on demand when something is added. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var h = core.h;
  var NS = 'http://www.w3.org/2000/svg';
  var NEW_TAB = ' (opens in a new tab)';
  var CHECK_MS = 5 * 60 * 1000;
  var ACCEPT = '.pdf,.docx,.pptx,.xlsx,.html,.htm,.txt,.md,.markdown,.csv,.json,.xml,.vtt,.srt';
  var TYPES_TEXT = 'PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), web pages (.html), text, Markdown, CSV, JSON, XML and subtitle files (.vtt, .srt)';
  var SCHEDULES = [['manual', 'Only when I choose Refresh'], ['60', 'Every hour'], ['360', 'Every 6 hours'], ['1440', 'Every day'], ['10080', 'Every week']];
  var seq = 0;
  PGX.pages = PGX.pages || {};

  var ICONS = {
    link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71|M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M16 13H8|M16 17H8|M10 9H8',
    text: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2|M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
    clip: 'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M20 4 8.12 15.88|M14.47 14.48 20 20|M8.12 8.12 12 12',
    search: 'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z|M21 21l-4.3-4.3',
    upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M17 8l-5-5-5 5|M12 3v12',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M7 10l5 5 5-5|M12 15V3',
    eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 7v5l3 3',
    lock: 'M7 11h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z|M8 11V7a4 4 0 0 1 8 0v4',
    check: 'M20 6 9 17l-5-5',
    alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z|M12 9v4|M12 17h.01',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 16v-4|M12 8h.01',
    ext: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6|M15 3h6v6|M10 14 21 3',
    copy: 'M9 9h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z|M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    trash: 'M3 6h18|M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6|M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2|M10 11v6|M14 11v6',
    edit: 'M12 20h9|M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    refresh: 'M23 4v6h-6|M1 20v-6h6|M3.5 9a9 9 0 0 1 14.9-3.4L23 10|M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
    x: 'M18 6 6 18|M6 6l12 12',
    chevron: 'M9 6l6 6-6 6',
    database: 'M12 3C7 3 3 4.3 3 6v12c0 1.7 4 3 9 3s9-1.3 9-3V6c0-1.7-4-3-9-3z|M3 6c0 1.7 4 3 9 3s9-1.3 9-3|M3 12c0 1.7 4 3 9 3s9-1.3 9-3',
  };
  function icon(name, size) {
    var s = document.createElementNS(NS, 'svg');
    var attrs = { class: 'icon', width: size || 18, height: size || 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' };
    Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    String(ICONS[name] || '').split('|').forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    });
    return s;
  }

  function nid(p) { seq += 1; return 'pgx-kn-' + (p || 'x') + seq; }
  function msgOf(e) { return (e && e.message) || 'Something went wrong. Try again.'; }
  function toggle(el, show) { el.classList.toggle('pgx-hidden', !show); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function clipText(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '\u2026' : s; }
  function num(n) { return Number(n || 0).toLocaleString(); }
  function parseTags(text) {
    var seen = {};
    return String(text || '').split(',').map(function (t) { return t.trim().slice(0, 40); }).filter(function (t) { var k = t.toLowerCase(); if (!t || seen[k]) return false; seen[k] = true; return true; }).slice(0, 12);
  }
  function fmtIn(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    var s = Math.round((t - Date.now()) / 1000);
    if (s <= 30) return 'due now';
    if (s < 3600) return 'in ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'in ' + Math.round(s / 3600) + ' h';
    return 'in ' + Math.round(s / 86400) + ' d';
  }
  function clock(t) { return new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }
  function bytesBig(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : core.fmtBytes(n); }
  function scheduleValue(src) { return src.refresh && src.refresh.mode === 'auto' ? String(src.refresh.everyMin) : 'manual'; }
  function scheduleFrom(v) { return v === 'manual' ? { mode: 'manual', everyMin: 1440 } : { mode: 'auto', everyMin: Number(v) }; }
  function scheduleSelect(value, label) {
    var opts = SCHEDULES.slice();
    if (value !== 'manual' && !opts.some(function (o) { return o[0] === value; })) opts.push([value, 'Every ' + value + ' minutes']);
    return h('select', { class: 'pgx-select', 'aria-label': label }, opts.map(function (o) { return h('option', { value: o[0], selected: o[0] === value }, o[1]); }));
  }
  // Source addresses come from the server's list and from clipped pages, so only http(s) addresses are ever made into links.
  function safeHref(u) {
    try {
      var x = new URL(String(u == null ? '' : u).trim());
      return /^https?:$/.test(x.protocol) ? x.href : '';
    } catch (e) { return ''; }
  }
  function ext(href, text) {
    var safe = safeHref(href);
    if (!safe) return h('span', null, text);
    return h('a', { class: 'pgx-kn-ext', href: safe, target: '_blank', rel: 'noopener noreferrer' }, text, h('span', { class: 'pgx-sr' }, NEW_TAB), icon('ext', 13));
  }
  function callout(kind, label, text) {
    return h('div', { class: 'callout callout--' + kind + ' pgx-kn-result' }, h('p', null, label ? h('span', { class: 'callout__label' }, label) : null, label ? ' ' : null, text));
  }

  // Runs fn with the button disabled, then restores the button and the keyboard focus a disabled button would lose.
  function busy(btn, fn) {
    if (btn.disabled) return Promise.resolve();
    var had = document.activeElement === btn;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    return Promise.resolve().then(fn).catch(function () { /* every caller shows its own error */ }).then(function () {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (had && document.body.contains(btn)) btn.focus();
    });
  }

  function field(id, label, input, help) {
    var hasHelp = help !== undefined && help !== null;
    input.id = id;
    input.setAttribute('aria-describedby', (hasHelp ? id + '-h ' : '') + id + '-e');
    var err = h('p', { class: 'pgx-error', id: id + '-e' });
    var w = h('div', { class: 'pgx-field' }, h('label', { for: id }, label), input, hasHelp ? h('p', { class: 'pgx-help', id: id + '-h' }, help) : null, err);
    w.err = err;
    return w;
  }
  function setError(input, errEl, message) {
    if (message) { input.setAttribute('aria-invalid', 'true'); errEl.textContent = message; } else { input.removeAttribute('aria-invalid'); errEl.textContent = ''; }
  }
  // Clear a field's error as soon as the person edits it.
  function clearOnInput(host) {
    host.addEventListener('input', function (e) {
      var w = e.target.closest && e.target.closest('.pgx-field');
      if (w && w.err && e.target.getAttribute('aria-invalid')) setError(e.target, w.err, '');
    });
  }
  function invalid(input, message) {
    var w = input.closest('.pgx-field');
    setError(input, w ? w.err : input, message);
    input.focus();
    return false;
  }

  // Native dialog. opts: { title, body, actions, returnFocus, onClose, wide }. Esc closes it; focus goes back to where it was.
  function openDialog(opts) {
    var back = opts.returnFocus || document.activeElement;
    var id = nid('dlg');
    var d = h('dialog', { class: 'pgx-dialog pgx-kn-dialog' + (opts.wide ? ' pgx-kn-dialog--wide' : ''), 'aria-labelledby': id },
      h('div', { class: 'pgx-dialog__head' }, h('h2', { id: id }, opts.title), h('button', { type: 'button', class: 'pgx-btn-icon', 'aria-label': 'Close', onclick: function () { d.close(); } }, icon('x', 18))),
      h('div', { class: 'pgx-dialog__body' }, opts.body),
      opts.actions ? h('div', { class: 'pgx-dialog__foot' }, opts.actions) : null);
    d.addEventListener('close', function () {
      d.remove();
      if (opts.onClose) opts.onClose();
      var t = typeof back === 'function' ? back() : back;
      if (t && t.focus && document.body.contains(t)) t.focus();
    });
    document.body.appendChild(d);
    d.showModal();
    return d;
  }
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (v) { if (!done) { done = true; resolve(v); } };
      var d;
      var yes = h('button', { type: 'button', class: 'btn ' + (o.danger ? 'btn--danger' : 'btn--primary'), onclick: function () { finish(true); d.close(); } }, o.confirmLabel || 'OK');
      var no = h('button', { type: 'button', class: 'btn btn--ghost', autofocus: true, onclick: function () { d.close(); } }, 'Cancel');
      d = openDialog({ title: o.title, body: h('p', null, o.text), actions: [no, yes], onClose: function () { finish(false); } });
    });
  }

  // ---------- login for shared links (secrets are write-only: the server keeps them and only reports the type) ----------
  // field: [name, label, input type, help, optional]
  var AUTH = [
    { v: 'none', label: 'No login needed' },
    { v: 'bearer', label: 'An access token (Bearer)', fields: [['token', 'Access token', 'password', 'A long secret code the site gave you. It works like a password.']] },
    { v: 'basic', label: 'A user name and password', fields: [['username', 'User name', 'text', 'It cannot contain a colon.'], ['password', 'Password', 'password']] },
    { v: 'header', label: 'A custom header', fields: [['name', 'Header name', 'text', 'For example X-Api-Key.'], ['value', 'Header value', 'password']] },
    { v: 'cookie', label: 'A cookie from a signed-in session', fields: [['value', 'Cookie', 'password', 'Paste the cookie text as your browser sends it, for example session=abc123.']] },
    { v: 'query', label: 'A key added to the web address', fields: [['name', 'Parameter name', 'text', 'For example api_key.'], ['value', 'Key', 'password', 'The Oracle adds it to the address when it fetches the page. It is never shown again.']] },
    { v: 'oauth_client_credentials', label: 'App sign-in (client credentials)', fields: [['tokenUrl', 'Token address', 'url', 'Where the Oracle asks for an access token.'], ['clientId', 'Client ID', 'text'], ['clientSecret', 'Client secret', 'password'], ['scope', 'Scope (optional)', 'text', undefined, true], ['resource', 'Resource (optional)', 'text', undefined, true]] },
    { v: 'graph_share', label: 'Microsoft 365 share link (SharePoint or OneDrive)', fields: [['token', 'Microsoft Graph access token', 'password', 'The Oracle turns the share link into the Microsoft Graph address that returns the file.']] },
  ];
  var AUTH_NAME = {};
  AUTH.forEach(function (a) { AUTH_NAME[a.v] = a.label; });

  function authFields(prefix, opts) {
    opts = opts || {};
    var sel = h('select', { class: 'pgx-select' }, (opts.keep ? [h('option', { value: 'keep' }, 'Keep the saved login')] : []).concat(AUTH.map(function (a) { return h('option', { value: a.v }, a.label); })));
    var box = h('div', { class: 'pgx-stack' });
    var inputs = {};
    var fType = field(prefix + '-type', 'Sign-in method', sel, 'Most pages need none. Secrets are sent to the server once and are never shown again.');
    function render() {
      box.textContent = '';
      inputs = {};
      var def = AUTH.filter(function (a) { return a.v === sel.value; })[0];
      ((def && def.fields) || []).forEach(function (f) {
        var inp = h('input', { class: 'pgx-input', type: f[2], autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
        inputs[f[0]] = inp;
        box.appendChild(field(prefix + '-' + f[0], f[1], inp, f[3]));
      });
    }
    sel.addEventListener('change', render);
    render();
    var el = h('div', { class: 'pgx-stack' }, fType, box);
    clearOnInput(el);
    // Returns { keep } | { auth } | { error, input }. Secrets stay in the inputs until read.
    function read() {
      var v = sel.value;
      if (v === 'keep') return { keep: true };
      if (v === 'none') return { auth: { type: 'none' } };
      var def = AUTH.filter(function (a) { return a.v === v; })[0];
      var out = { type: v };
      for (var i = 0; i < def.fields.length; i++) {
        var f = def.fields[i];
        var val = inputs[f[0]].value.trim();
        if (val) out[f[0]] = val;
        else if (!f[4]) return { error: 'Fill in "' + f[1] + '".', input: inputs[f[0]] };
      }
      return { auth: out };
    }
    function reset() { sel.value = opts.keep ? 'keep' : 'none'; render(); }
    if (opts.keep) sel.value = 'keep';
    render();
    return { el: el, read: read, reset: reset, select: sel };
  }

  // ---------- add panel ----------
  function tabset(label, defs) {
    var list = h('div', { class: 'pgx-tabs pgx-kn-tabs', role: 'tablist', 'aria-label': label });
    var names = defs.map(function (d) { return d.name; });
    var btns = {};
    var panels = {};
    var current = '';
    defs.forEach(function (d) {
      var tid = nid('tab');
      var pid = nid('panel');
      btns[d.name] = h('button', { type: 'button', class: 'pgx-tab', role: 'tab', id: tid, 'aria-controls': pid, 'aria-selected': 'false', tabindex: '-1', onclick: function () { select(d.name); } }, icon(d.icon, 16), h('span', null, d.title));
      panels[d.name] = h('div', { class: 'pgx-kn-panel pgx-hidden', role: 'tabpanel', id: pid, 'aria-labelledby': tid }, d.panel);
      list.appendChild(btns[d.name]);
    });
    function select(name, focus) {
      current = name;
      names.forEach(function (n) {
        btns[n].setAttribute('aria-selected', n === name ? 'true' : 'false');
        btns[n].tabIndex = n === name ? 0 : -1;
        toggle(panels[n], n === name);
      });
      if (focus) btns[name].focus();
      if (defs.filter(function (d) { return d.name === name; })[0].onShow) defs.filter(function (d) { return d.name === name; })[0].onShow();
    }
    list.addEventListener('keydown', function (e) {
      var i = names.indexOf(current);
      var next = e.key === 'ArrowRight' ? (i + 1) % names.length : e.key === 'ArrowLeft' ? (i + names.length - 1) % names.length : e.key === 'Home' ? 0 : e.key === 'End' ? names.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      select(names[next], true);
    });
    return { list: list, panels: names.map(function (n) { return panels[n]; }), select: select };
  }

  function tagsField(prefix) {
    var input = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', maxlength: '300', placeholder: 'lending, singapore' });
    return { input: input, el: field(prefix, 'Tags (optional)', input, 'Words that help you find it again. Separate them with commas.') };
  }

  function linkPanel(ctx) {
    var url = h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', placeholder: 'https://example.com/page', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var title = h('input', { class: 'pgx-input', type: 'text', maxlength: '200', autocomplete: 'off' });
    var tags = tagsField(nid('ltags'));
    var sched = scheduleSelect('1440', null);
    var fSched = field(nid('lsched'), 'Keep it up to date', sched, '');
    var auth = authFields(nid('auth'));
    var authBox = h('details', { class: 'pgx-kn-more pgx-hidden' }, h('summary', null, 'This link needs a login'), auth.el);
    var note = h('p', { class: 'pgx-kn-note' });
    var out = h('div', { class: 'pgx-kn-resultbox', 'aria-live': 'polite' });
    var fUrl = field(nid('lurl'), 'Web address', url);
    var fTitle = field(nid('ltitle'), 'Title (optional)', title, 'Leave it empty to use the page\u2019s own title.');
    var add = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { busy(add, submit); } }, icon('link', 16), 'Add link');
    var el = h('div', { class: 'pgx-stack' }, fUrl, fTitle, tags.el, fSched, authBox, note, h('div', null, add), out);
    clearOnInput(el);

    function onScope() {
      var shared = ctx.scope() === 'shared';
      toggle(authBox, shared);
      fSched.querySelector('.pgx-help').textContent = shared
        ? 'The server checks on its own schedule, even when nobody has this page open.'
        : 'In this browser the Oracle checks when this page is open: when you arrive, then every 5 minutes for links that are due.';
      note.textContent = '';
      if (!shared) {
        note.appendChild(document.createTextNode('A browser can read another site\u2019s page only if that site allows it, and many sites do not. If adding fails, use the Clipper, paste the text, upload the file, or ' + (core.info ? 'add the link to the shared knowledge, where the server fetches pages for you.' : 'run the Oracle server, which can fetch pages itself.')));
        note.className = 'pgx-kn-note callout callout--blue';
      } else {
        note.appendChild(document.createTextNode('The server fetches the page for you. Pages that need a login can be added with the sign-in method above.'));
        note.className = 'pgx-kn-note';
      }
    }
    function submit() {
      var u = url.value.trim();
      var parsed = null;
      try { parsed = new URL(u); } catch (e) { parsed = null; }
      if (!parsed || !/^https?:$/.test(parsed.protocol)) return invalid(url, 'That does not look like a web address. Start it with https:// and paste the whole address.');
      var shared = ctx.scope() === 'shared';
      var a = shared ? auth.read() : { auth: { type: 'none' } };
      if (a.error) { authBox.open = true; return invalid(a.input, a.error); }
      var o = { url: u, title: title.value.trim() || undefined, tags: parseTags(tags.input.value), refresh: scheduleFrom(sched.value) };
      if (shared && a.auth && a.auth.type !== 'none') o.auth = a.auth;
      out.textContent = '';
      out.appendChild(callout('blue', '', shared ? 'The server is fetching the page…' : 'Fetching the page…'));
      var adding = shared ? PGX.kb.addSharedLink(o) : PGX.kb.addLink(o);
      // pgx-kb replaces a title typed here with the page's own title, so set it again once the page is in.
      if (!shared && o.title) adding = adding.then(function (src) { return src && src.title !== o.title ? PGX.kb.update(src.id, { title: o.title }).then(function () { src.title = o.title; return src; }) : src; });
      return adding.then(function (src) {
        // The server keeps a link even when its first fetch fails, and says why.
        out.textContent = '';
        if (src && (src.status === 'error' || src.status === 'blocked')) out.appendChild(callout('gold', 'Added with a problem', clipText(src.title, 80) + ' was added, but the first fetch failed. ' + (src.error || '')));
        else out.appendChild(callout('green', 'Added', clipText(src && src.title || u, 80) + ' was added' + (src && src.chunkCount ? ' as ' + plural(src.chunkCount, 'passage') : '') + '.'));
        url.value = '';
        title.value = '';
        tags.input.value = '';
        auth.reset();
        ctx.refreshList();
      }, function (e) {
        out.textContent = '';
        var box = callout('red', 'Could not add the link', msgOf(e));
        if (!shared) {
          box.appendChild(h('div', { class: 'pgx-row pgx-kn-after' },
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { ctx.tabs.select('clipper', true); } }, 'Use the clipper'),
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { ctx.tabs.select('paste', true); } }, 'Paste the text instead')));
        }
        out.appendChild(box);
      });
    }
    return { el: el, onScope: onScope };
  }

  function filesPanel(ctx) {
    var tags = tagsField(nid('ftags'));
    var live = h('p', { class: 'pgx-sr', 'aria-live': 'polite' });
    var queue = h('ul', { class: 'pgx-kn-queue' });
    var input = h('input', { type: 'file', multiple: true, accept: ACCEPT, class: 'pgx-sr', onchange: function () { take(input.files); input.value = ''; } });
    var pick = h('label', { class: 'btn btn--primary pgx-kn-pick' }, icon('upload', 16), 'Choose files', input);
    var drop = h('div', { class: 'pgx-kn-drop' }, icon('upload', 28), h('p', { class: 'pgx-kn-drop__title' }, 'Drag files here'), h('p', { class: 'pgx-muted' }, 'or'), pick,
      h('p', { class: 'pgx-help' }, 'You can add several at once. Accepted: ' + TYPES_TEXT + '.'));
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
    ['dragleave', 'dragend'].forEach(function (n) { drop.addEventListener(n, function () { drop.classList.remove('is-over'); }); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); if (e.dataTransfer && e.dataTransfer.files) take(e.dataTransfer.files); });
    input.addEventListener('focus', function () { pick.classList.add('is-focus'); });
    input.addEventListener('blur', function () { pick.classList.remove('is-focus'); });
    var el = h('div', { class: 'pgx-stack' }, tags.el, drop, live, queue);
    var chain = Promise.resolve();

    function row(file) {
      var status = h('span', { class: 'pgx-kn-qstatus' }, 'Waiting');
      var bar = h('progress', { class: 'pgx-kn-progress pgx-hidden', 'aria-label': 'Reading ' + file.name });
      var li = h('li', { class: 'pgx-kn-qrow', 'data-state': 'waiting' }, h('span', { class: 'pgx-kn-qname' }, icon('file', 16), file.name, h('span', { class: 'pgx-muted pgx-small' }, ' ' + core.fmtBytes(file.size))), status, bar);
      queue.appendChild(li);
      return { li: li, status: status, bar: bar };
    }
    function scanHint(msg) {
      return /no readable text|no text/i.test(msg) ? ' If this file is a scan or a photo of a page, it has no text for the Oracle to read. Paste the text instead, or make a copy that has text.' : '';
    }
    function addOne(file, r, shared, tagList) {
      r.li.dataset.state = 'reading';
      r.status.textContent = 'Reading…';
      toggle(r.bar, true);
      var limit = core.info && core.info.limits && core.info.limits.uploadBytes;
      var p = shared && limit && file.size > limit
        ? Promise.reject(new Error('This file is ' + core.fmtBytes(file.size) + '. The server accepts files up to ' + core.fmtBytes(limit) + '. Split it or add a smaller version.'))
        : shared ? PGX.kb.addSharedFile(file, { tags: tagList }) : PGX.kb.addFile(file, { tags: tagList });
      return p.then(function (src) {
        r.li.dataset.state = 'ok';
        r.status.textContent = 'Added' + (src && src.chunkCount ? ' as ' + plural(src.chunkCount, 'passage') : '') + '.';
        live.textContent = 'Added ' + file.name + '.';
      }, function (e) {
        var msg = msgOf(e);
        r.li.dataset.state = 'error';
        r.status.textContent = 'Not added. ' + msg + scanHint(msg);
        live.textContent = 'Could not add ' + file.name + '.';
      }).then(function () { toggle(r.bar, false); });
    }
    function take(list) {
      var files = Array.prototype.slice.call(list || []);
      if (!files.length) return;
      var shared = ctx.scope() === 'shared';
      var tagList = parseTags(tags.input.value);
      var rows = files.map(function (f) { return { f: f, r: row(f) }; });
      chain = chain.then(function () {
        return rows.reduce(function (p, it) { return p.then(function () { return addOne(it.f, it.r, shared, tagList); }); }, Promise.resolve());
      }).then(function () { ctx.refreshList(); }, function () { /* each row shows its own result */ });
    }
    function onShow() { core.load(['extract']).catch(function () { /* the add will report it */ }); }
    return { el: el, take: take, onShow: onShow };
  }

  function pastePanel(ctx) {
    var title = h('input', { class: 'pgx-input', type: 'text', maxlength: '200', autocomplete: 'off' });
    var text = h('textarea', { class: 'pgx-textarea pgx-kn-paste', rows: '8', spellcheck: 'false' });
    var from = h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://example.com/where-it-came-from' });
    var tags = tagsField(nid('ptags'));
    var count = h('span', { class: 'pgx-muted pgx-small' }, '0 characters');
    var out = h('div', { class: 'pgx-kn-resultbox', 'aria-live': 'polite' });
    var fText = field(nid('ptext'), 'Text', text, 'Paste notes, an email, a transcript or anything else. It is cut into passages and searched like the rest.');
    var add = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { busy(add, submit); } }, icon('text', 16), 'Add text');
    var el = h('div', { class: 'pgx-stack' }, field(nid('ptitle'), 'Title', title, 'A short name so you can recognise it later.'), fText, count, field(nid('pfrom'), 'Where it came from (optional)', from, 'A web address, if there is one. It is only shown with the source.'), tags.el, h('div', null, add), out);
    clearOnInput(el);
    text.addEventListener('input', function () { count.textContent = num(text.value.length) + ' characters'; });
    function submit() {
      var body = text.value;
      if (body.trim().length < 5) return invalid(text, 'Paste some text first. It needs at least a few words.');
      var f = from.value.trim();
      if (f) { try { if (!/^https?:$/.test(new URL(f).protocol)) throw 0; } catch (e) { return invalid(from, 'That is not a web address. Start it with https:// or leave it empty.'); } }
      var o = { title: title.value.trim() || 'Pasted text', text: body, url: f || undefined, tags: parseTags(tags.input.value) };
      var shared = ctx.scope() === 'shared';
      out.textContent = '';
      return (shared ? PGX.kb.addSharedText(o) : PGX.kb.addText(o)).then(function (src) {
        out.appendChild(callout('green', 'Added', clipText(o.title, 80) + ' was added' + (src && src.chunkCount ? ' as ' + plural(src.chunkCount, 'passage') : '') + '.'));
        title.value = ''; text.value = ''; from.value = ''; tags.input.value = ''; count.textContent = '0 characters';
        ctx.refreshList();
      }, function (e) { out.appendChild(callout('red', 'Could not add the text', msgOf(e))); });
    }
    return { el: el };
  }

  // pgx-kb builds the bookmarklet for ai/knowledge/index.html, but this screen lives at ai/knowledge.html.
  function bookmarklet() {
    var href = PGX.kb.clipperHref();
    try { return 'javascript:' + encodeURIComponent(decodeURIComponent(href.slice(11)).replace('ai/knowledge/index.html', 'ai/knowledge.html')); } catch (e) { return href; }
  }
  function clipperPanel() {
    var href = bookmarklet();
    var link = h('a', { class: 'btn btn--primary pgx-kn-bookmarklet', href: href, draggable: 'true', onclick: function (e) { e.preventDefault(); core.toast('Drag this button to your bookmarks bar instead of selecting it.', 'ok'); } }, icon('clip', 16), 'Clip to Oracle');
    var copy = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
      core.copyText(href).then(function () { core.toast('Copied. Paste it as the address of a new bookmark.', 'ok'); }, function () { core.toast('Copy failed. Drag the button to your bookmarks bar instead.', 'error'); });
    } }, icon('copy', 16), 'Copy the bookmarklet');
    return { el: h('div', { class: 'pgx-stack' },
      h('p', null, 'A clipper is a bookmark that sends the page you are reading to the Oracle. It works on pages the Oracle cannot fetch itself, such as pages behind a login.'),
      h('ol', { class: 'pgx-kn-steps' }, [
        'Show your browser\u2019s bookmarks bar.',
        'Drag the button below onto the bookmarks bar.',
        'Open the page you want to keep. Select some text first if you only want a part.',
        'Select the new bookmark. The Oracle opens here with the text ready to add.',
      ].map(function (t) { return h('li', null, t); })),
      h('div', { class: 'pgx-row' }, link, copy),
      h('p', { class: 'pgx-help' }, 'You cannot drag with a keyboard. Use Copy the bookmarklet, make a new bookmark and paste it as the address. Some sites block bookmarklets. If nothing happens there, copy the text yourself and use Paste text. The page text goes straight from that tab to this one and is not sent anywhere until you add it.')), href: href };
  }

  function clipCard(ctx, clip) {
    var title = h('input', { class: 'pgx-input', type: 'text', maxlength: '200', autocomplete: 'off', value: clip.title });
    var tags = tagsField(nid('ctags'));
    var out = h('div', { class: 'pgx-kn-resultbox', 'aria-live': 'polite' });
    var add = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { busy(add, submit); } }, 'Add this page');
    var drop = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { el.remove(); core.toast('The clipped page was discarded.', 'ok'); } }, 'Discard');
    var el = h('section', { class: 'pgx-card pgx-kn-clip', 'aria-labelledby': 'pgx-kn-clip-h' }, h('h2', { id: 'pgx-kn-clip-h', tabindex: '-1' }, 'A page was clipped'),
      h('p', { class: 'pgx-muted' }, 'From ' + (clip.url || 'another tab') + ' \u00b7 ' + num(clip.text.length) + ' characters'),
      h('p', { class: 'pgx-kn-preview' }, clipText(clip.text, 400)), field(nid('ctitle'), 'Title', title), tags.el,
      h('div', { class: 'pgx-row' }, add, drop), out);
    clearOnInput(el);
    function submit() {
      var shared = ctx.scope() === 'shared' && ctx.canWrite();
      var o = { kind: 'clip', title: title.value.trim() || clip.title, text: clip.text, url: clip.url || undefined, tags: parseTags(tags.input.value) };
      return (shared ? PGX.kb.addSharedText(o) : PGX.kb.addText(o)).then(function () {
        core.toast('Added ' + clipText(o.title, 60) + (shared ? ' to the shared knowledge.' : ' to this browser.'), 'ok');
        el.remove();
        ctx.refreshList();
      }, function (e) { out.textContent = ''; out.appendChild(callout('red', 'Could not add the page', msgOf(e))); });
    }
    return el;
  }

  // ---------- the list of sources ----------
  var KIND_ICON = { link: 'link', file: 'file', text: 'text', clip: 'clip' };
  var KIND_NAME = { link: 'Link', file: 'File', text: 'Pasted text', clip: 'Clipped page' };
  var STATUS = { ok: ['ok', 'Ready', 'check'], pending: ['info', 'Waiting', 'clock'], error: ['bad', 'Problem', 'alert'], blocked: ['warn', 'Blocked', 'lock'] };

  function statusBadge(status) {
    var s = STATUS[status] || STATUS.pending;
    return h('span', { class: 'pgx-badge pgx-badge--' + s[0] }, icon(s[2], 12), s[1]);
  }
  function resultName(e) { return e.status === 'error' ? 'Problem' : e.status === 'unchanged' ? 'No change' : e.changed ? 'New content' : 'Added'; }

  function viewDialog(ctx, src) {
    var shared = (src.scope || ctx.scope()) === 'shared';
    var chunks = h('div', { class: 'pgx-stack' }, h('p', { class: 'pgx-muted' }, 'Loading the passages…'));
    var hist = src.history || [];
    var rows = hist.map(function (e) {
      return h('tr', null, h('td', null, core.fmtDateTime(e.at)), h('td', null, resultName(e)), h('td', null, e.bytes ? core.fmtBytes(e.bytes) : ''), h('td', null, e.note || ''));
    });
    var table = hist.length
      ? h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Recent checks of ' + src.title }, h('table', { class: 'data' },
        h('thead', null, h('tr', null, ['When', 'Result', 'Size', 'Note'].map(function (c) { return h('th', { scope: 'col' }, c); }))), h('tbody', null, rows)))
      : h('p', { class: 'pgx-muted' }, 'Nothing has been checked yet.');
    var facts = [['Kind', KIND_NAME[src.kind] || src.kind], ['Status', (STATUS[src.status] || STATUS.pending)[1]], src.url ? ['Address', src.url] : null, src.fileName ? ['File', src.fileName] : null,
      ['Text', num(src.charCount) + ' characters in ' + plural(src.chunkCount || 0, 'passage')], ['Added', core.fmtDateTime(src.addedAt)], src.lastChangedAt ? ['Last changed', core.fmtDateTime(src.lastChangedAt)] : null].filter(Boolean);
    var body = h('div', { class: 'pgx-stack' },
      h('dl', { class: 'pgx-kn-facts' }, facts.map(function (f) { return h('div', null, h('dt', null, f[0]), h('dd', null, f[1])); })),
      src.error ? h('p', { class: 'pgx-kn-error' }, icon('alert', 14), ' ' + src.error) : null,
      h('h3', null, 'Recent checks'), h('p', { class: 'pgx-help' }, 'The last ' + Math.min(hist.length, 20) + ' of at most 20, newest first.'), table,
      h('h3', null, 'First passages'), chunks);
    (shared ? core.get('api/knowledge/sources/' + encodeURIComponent(src.id) + '/chunks').then(function (r) { return r.chunks || []; }) : PGX.kb.chunksOf(src.id)).then(function (list) {
      list = list.slice().sort(function (a, b) { return a.ord - b.ord; });
      chunks.textContent = '';
      if (!list.length) { chunks.appendChild(h('p', { class: 'pgx-muted' }, 'No passages are stored for this source.')); return; }
      chunks.appendChild(h('p', { class: 'pgx-help' }, 'Showing ' + Math.min(5, list.length) + ' of ' + list.length + '.'));
      chunks.appendChild(h('ol', { class: 'pgx-kn-chunks' }, list.slice(0, 5).map(function (c) {
        return h('li', null, c.heading || c.page ? h('strong', null, [c.heading, c.page ? 'page ' + c.page : ''].filter(Boolean).join(' \u00b7 ')) : null, h('p', null, clipText(c.text, 360)));
      })));
    }, function (e) { chunks.textContent = ''; chunks.appendChild(h('p', { class: 'pgx-kn-error' }, msgOf(e))); });
    var d = openDialog({ title: src.title || 'Source', body: body, wide: true, actions: [h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { d.close(); } }, 'Close')] });
  }

  function editDialog(ctx, src, after) {
    var shared = (src.scope || ctx.scope()) === 'shared';
    var pre = nid('ed');
    var title = h('input', { class: 'pgx-input', type: 'text', maxlength: '200', autocomplete: 'off', value: src.title || '' });
    var tags = h('input', { class: 'pgx-input', type: 'text', maxlength: '300', autocomplete: 'off', value: (src.tags || []).join(', ') });
    var notes = h('textarea', { class: 'pgx-textarea', rows: '3', maxlength: '1000' });
    notes.value = src.notes || '';
    var sched = src.kind === 'link' ? scheduleSelect(scheduleValue(src), null) : null;
    var hasLogin = shared && src.kind === 'link';
    var auth = hasLogin ? authFields(pre + '-auth', { keep: src.authType && src.authType !== 'none' }) : null;
    var err = h('div', { 'aria-live': 'polite' });
    var save = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
      busy(save, function () {
        if (!title.value.trim()) return invalid(title, 'A source needs a title.');
        var patch = { title: title.value.trim(), tags: parseTags(tags.value), notes: notes.value };
        if (sched) patch.refresh = scheduleFrom(sched.value);
        if (auth) {
          var a = auth.read();
          if (a.error) return invalid(a.input, a.error);
          if (a.auth) patch.auth = a.auth;
        }
        return (shared ? PGX.kb.updateShared(src.id, patch) : PGX.kb.update(src.id, patch)).then(function () { d.close(); core.toast('Saved ' + clipText(patch.title, 60) + '.', 'ok'); after(); }, function (e) { err.textContent = ''; err.appendChild(callout('red', 'Could not save', msgOf(e))); });
      });
    } }, 'Save changes');
    var loginNote = auth && src.authType && src.authType !== 'none'
      ? 'A login is saved: ' + (AUTH_NAME[src.authType] || src.authType) + (src.authHint ? ' (' + src.authHint + ')' : '') + '. The secret is never shown. Keep it, replace it, or choose No login needed to remove it.'
      : null;
    var body = h('div', { class: 'pgx-stack' }, field(pre + '-t', 'Title', title), field(pre + '-g', 'Tags', tags, 'Separate them with commas.'), field(pre + '-n', 'Notes (optional)', notes, 'Only you and other people with access see these. They are not searched.'),
      sched ? field(pre + '-s', 'Keep it up to date', sched) : null,
      auth ? h('details', { class: 'pgx-kn-more', open: Boolean(src.authType && src.authType !== 'none') }, h('summary', null, 'Login for this link'), loginNote ? h('p', { class: 'pgx-help' }, loginNote) : null, auth.el) : null, err);
    clearOnInput(body);
    var d = openDialog({ title: 'Edit ' + clipText(src.title, 50), body: body, actions: [h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { d.close(); } }, 'Cancel'), save] });
  }

  function sourceItem(ctx, src) {
    var shared = (src.scope || ctx.scope()) === 'shared';
    var canWrite = shared ? ctx.canWrite() : true;
    var detId = nid('det');
    var isLink = src.kind === 'link';
    var details = h('dl', { class: 'pgx-kn-facts pgx-hidden', id: detId });
    var facts = [src.url ? ['Address', ext(src.url, src.url)] : null, src.fileName ? ['File name', src.fileName] : null, src.mime ? ['Type', String(src.mime).split(';')[0]] : null, ['Size', core.fmtBytes(src.bytes)],
      ['Text', num(src.charCount) + ' characters in ' + plural(src.chunkCount || 0, 'passage')], ['Added', core.fmtDateTime(src.addedAt)], src.lastFetchedAt ? ['Last checked', core.fmtDateTime(src.lastFetchedAt)] : null,
      src.lastChangedAt ? ['Last changed', core.fmtDateTime(src.lastChangedAt)] : null, src.nextDueAt ? ['Next check', core.fmtDateTime(src.nextDueAt)] : null, (src.tags || []).length ? ['Tags', src.tags.join(', ')] : null,
      src.notes ? ['Notes', src.notes] : null, shared && src.authType && src.authType !== 'none' ? ['Login', (AUTH_NAME[src.authType] || src.authType) + (src.authHint ? ' (' + src.authHint + ')' : '')] : null].filter(Boolean);
    facts.forEach(function (f) { details.appendChild(h('div', null, h('dt', null, f[0]), h('dd', null, f[1]))); });
    var chev = icon('chevron', 16);
    var titleBtn = h('button', { type: 'button', class: 'pgx-kn-title', 'aria-expanded': 'false', 'aria-controls': detId, 'data-act': 'title', onclick: function () {
      var open = titleBtn.getAttribute('aria-expanded') !== 'true';
      titleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle(details, open);
      li.classList.toggle('is-open', open);
    } }, h('span', { class: 'pgx-kn-title__text' }, src.title || 'Untitled'), chev);
    var where = src.url ? ext(src.url, clipText(src.url, 80)) : src.fileName ? h('span', null, src.fileName) : h('span', null, KIND_NAME[src.kind] || '');
    var meta = h('div', { class: 'pgx-kn-meta' }, statusBadge(src.status),
      h('span', null, num(src.charCount) + ' characters, ' + plural(src.chunkCount || 0, 'passage')),
      src.lastFetchedAt ? h('span', null, 'Checked ' + core.timeAgo(src.lastFetchedAt)) : null,
      isLink && src.refresh && src.refresh.mode === 'auto' && src.nextDueAt ? h('span', null, 'Next check ' + fmtIn(src.nextDueAt)) : null,
      (src.tags || []).map(function (t) { return h('span', { class: 'chip pgx-kn-tag' }, t); }));
    var acts = [];
    if (isLink && canWrite) {
      var sched = scheduleSelect(scheduleValue(src), 'Refresh schedule for ' + src.title);
      sched.setAttribute('data-act', 'sched');
      sched.addEventListener('change', function () {
        var patch = { refresh: scheduleFrom(sched.value) };
        (shared ? PGX.kb.updateShared(src.id, patch) : PGX.kb.update(src.id, patch)).then(function () { core.toast('Schedule saved.', 'ok'); ctx.refocus = { id: src.id, act: 'sched' }; return ctx.refreshList(); }, function (e) { core.toast(msgOf(e), 'error'); });
      });
      var refresh = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'data-act': 'refresh', 'aria-label': 'Refresh now: ' + src.title, onclick: function () {
        busy(refresh, function () {
          return (shared ? PGX.kb.refreshShared(src.id, true) : PGX.kb.refresh(src.id)).then(function (r) {
            core.toast(r.error ? 'Could not refresh. The problem is shown on the source.' : r.changed ? 'New content found and re-indexed.' : 'Checked. Nothing has changed.', r.error ? 'error' : 'ok');
            ctx.refocus = { id: src.id, act: 'refresh' };
            return ctx.refreshList();
          }, function (e) { core.toast(msgOf(e), 'error'); });
        });
      } }, icon('refresh', 14), 'Refresh now');
      acts.push(sched, refresh);
    }
    acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'data-act': 'view', 'aria-label': 'View: ' + src.title, onclick: function () { viewDialog(ctx, src); } }, icon('eye', 14), 'View'));
    if (canWrite) {
      acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'data-act': 'edit', 'aria-label': 'Edit: ' + src.title, onclick: function () { ctx.refocus = { id: src.id, act: 'edit' }; editDialog(ctx, src, function () { ctx.refreshList(); }); } }, icon('edit', 14), 'Edit'));
      acts.push(h('button', { type: 'button', class: 'btn btn--danger btn--sm', 'data-act': 'delete', 'aria-label': 'Delete: ' + src.title, onclick: function () {
        confirmDialog({ title: 'Delete ' + clipText(src.title, 60) + '?', text: 'It is removed from search' + (shared ? ' for everyone who uses this server' : '') + '. A file you uploaded is not changed. This cannot be undone.', confirmLabel: 'Delete', danger: true }).then(function (yes) {
          if (!yes) return;
          (shared ? PGX.kb.removeShared(src.id) : PGX.kb.remove(src.id)).then(function () { core.toast('Deleted ' + clipText(src.title, 60) + '.', 'ok'); ctx.refocus = { id: '', act: 'heading' }; return ctx.refreshList(); }, function (e) { core.toast(msgOf(e), 'error'); });
        });
      } }, icon('trash', 14), 'Delete'));
    }
    var li = h('li', { class: 'pgx-kn-item', 'data-id': src.id, 'data-status': src.status },
      h('div', { class: 'pgx-kn-item__main' }, h('span', { class: 'pgx-kn-kind', title: KIND_NAME[src.kind] || '' }, icon(KIND_ICON[src.kind] || 'file', 20), h('span', { class: 'pgx-sr' }, KIND_NAME[src.kind] + ': ')),
        h('div', { class: 'pgx-grow' }, h('div', { class: 'pgx-kn-head' }, titleBtn), h('div', { class: 'pgx-kn-where pgx-small' }, where), meta,
          (src.status === 'error' || src.status === 'blocked') && src.error ? h('p', { class: 'pgx-kn-error' }, icon('alert', 14), ' ' + src.error) : null),
        h('div', { class: 'pgx-kn-acts' }, acts)), details);
    return li;
  }

  // ---------- test search ----------
  function searchSection(ctx) {
    var s = section('search', 'Test the search', 'This is what the chat looks through before it asks the AI. Type a question or a few keywords and see the best passages.');
    var q = h('input', { class: 'pgx-input', type: 'search', autocomplete: 'off', spellcheck: 'false' });
    var out = h('div', { class: 'pgx-kn-hits', 'aria-live': 'polite' });
    var token = 0;
    var go = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { busy(go, function () { return run(q.value.trim()); }); } }, icon('search', 16), 'Search');
    var fq = field(nid('q'), 'Question or keywords', q);
    var row = h('div', { class: 'pgx-kn-inline' });
    fq.insertBefore(row, q);
    row.appendChild(q);
    row.appendChild(go);
    function run(text) {
      var mine = ++token;
      out.textContent = '';
      if (!text) return Promise.resolve();
      out.appendChild(h('p', { class: 'pgx-muted' }, 'Searching…'));
      var shared = ctx.scope() === 'shared';
      return (shared ? PGX.kb.searchShared(text, { k: 5 }) : PGX.kb.searchLocal(text, { k: 5 })).then(function (hits) {
        if (mine !== token) return;
        out.textContent = '';
        if (!hits.length) { out.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'No passages matched'), 'Try different words, or add more knowledge above.')); return; }
        out.appendChild(h('p', { class: 'pgx-help' }, 'The best ' + plural(hits.length, 'match', 'matches') + ' in ' + (shared ? 'the shared knowledge' : 'this browser') + ', best first.'));
        out.appendChild(h('ol', { class: 'pgx-kn-hitlist' }, hits.map(function (hit) {
          var src = hit.source || {};
          var where = [hit.chunk.heading, hit.chunk.page ? 'page ' + hit.chunk.page : ''].filter(Boolean).join(' \u00b7 ');
          return h('li', null, h('div', null, src.url ? ext(src.url, src.title || src.url) : h('strong', null, src.title || src.fileName || 'Source'), where ? h('span', { class: 'pgx-muted pgx-small' }, ' \u00b7 ' + where) : null), h('p', { class: 'pgx-kn-passage' }, clipText(hit.chunk.text, 320)));
        })));
      }, function (e) { if (mine !== token) return; out.textContent = ''; out.appendChild(callout('red', 'The search did not work', msgOf(e))); });
    }
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    q.addEventListener('input', core.debounce(function () { run(q.value.trim()); }, 400));
    s.body.appendChild(fq);
    s.body.appendChild(out);
    return { sec: s, rerun: function () { if (q.value.trim()) run(q.value.trim()); else out.textContent = ''; } };
  }

  // ---------- storage, backup and restore (this browser only) ----------
  function dataSection(ctx) {
    var s = section('data', 'Your data in this browser', 'Everything you add here is kept in this browser, on this computer. A backup lets you move it or keep a copy.');
    var info = h('p', { class: 'pgx-kn-storage', 'aria-live': 'polite' }, 'Checking storage…');
    var persist = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
      busy(persist, function () { return PGX.store.persist().then(function (ok) { core.toast(ok ? 'The browser will keep this data.' : 'The browser did not promise that. Your data is still saved. Make a backup now and then.', ok ? 'ok' : 'error'); return paint(); }); });
    } }, 'Ask the browser to keep it');
    var exportBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
      busy(exportBtn, function () {
        return PGX.store.exportAll().then(function (data) {
          var d = new Date();
          var stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          core.download(JSON.stringify(data), 'oracle-backup-' + stamp + '.json', 'application/json');
          out.textContent = '';
          out.appendChild(callout('green', 'Backup made', 'It holds ' + plural((data.sources || []).length, 'source') + ', ' + plural((data.chats || []).length, 'chat') + ' and ' + plural((data.reports || []).length, 'report') + '. Your AI keys are not in it.'));
        }, function (e) { out.textContent = ''; out.appendChild(callout('red', 'The backup did not work', msgOf(e))); });
      });
    } }, icon('download', 16), 'Export backup');
    var file = h('input', { type: 'file', accept: '.json,application/json', class: 'pgx-sr', onchange: function () { var f = file.files[0]; file.value = ''; if (f) importFile(f); } });
    var importBtn = h('label', { class: 'btn btn--ghost pgx-kn-pick' }, icon('upload', 16), 'Import backup', file);
    file.addEventListener('focus', function () { importBtn.classList.add('is-focus'); });
    file.addEventListener('blur', function () { importBtn.classList.remove('is-focus'); });
    var out = h('div', { class: 'pgx-kn-resultbox', 'aria-live': 'polite' });
    function importFile(f) {
      f.text().then(function (text) {
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        if (!data || data.format !== 'pgx-backup') throw new Error('This file is not an Oracle backup. Choose a file made with Export backup.');
        var n = function (k) { return Array.isArray(data[k]) ? data[k].length : 0; };
        return confirmDialog({ title: 'Import this backup?', text: 'It holds ' + plural(n('sources'), 'source') + ', ' + plural(n('chats'), 'chat') + ' and ' + plural(n('reports'), 'report') + '. Items that already exist here with the same ID are replaced. The page reloads afterwards so the search can see the new sources.', confirmLabel: 'Import' }).then(function (yes) {
          if (!yes) return;
          return PGX.store.importAll(data).then(function (r) {
            root.sessionStorage.setItem('pgx.kn.notice', 'Imported ' + plural(r.sources, 'source') + ', ' + plural(r.chats, 'chat') + ' and ' + plural(r.reports, 'report') + '.');
            root.location.reload();
          });
        });
      }).catch(function (e) { out.textContent = ''; out.appendChild(callout('red', 'The import did not work', msgOf(e))); });
    }
    function paint() {
      return Promise.all([PGX.store.open(), PGX.store.estimate(), root.navigator.storage && root.navigator.storage.persisted ? root.navigator.storage.persisted().catch(function () { return null; }) : Promise.resolve(null)]).then(function (r) {
        var est = r[1];
        info.textContent = '';
        if (!PGX.store.persistent) {
          info.appendChild(callout('red', 'Storage is blocked', 'This browser blocks storage, so your knowledge lasts only until you close this tab. Make a backup to keep it.'));
          return;
        }
        info.appendChild(document.createTextNode('Stored in this browser. ' + (est && est.quota ? 'Using ' + bytesBig(est.usage) + ' of about ' + bytesBig(est.quota) + '. ' : '')
          + (r[2] === true ? 'The browser has promised to keep this data.' : r[2] === false ? 'The browser may clear this data if the disk runs low, so make a backup now and then.' : '')));
      });
    }
    s.body.appendChild(info);
    s.body.appendChild(h('div', { class: 'pgx-row' }, exportBtn, importBtn, persist));
    s.body.appendChild(h('p', { class: 'pgx-help' }, 'A backup is one file with your sources, their text, your chats and your reports. It never holds your AI keys.'));
    s.body.appendChild(out);
    paint();
    return { sec: s, paint: paint };
  }

  // ---------- where to keep it ----------
  function scopeSection(ctx, S, onChange) {
    var s = section('scope', 'Where to keep it');
    var name = nid('scope');
    var desc = h('p', { class: 'pgx-kn-scopedesc', 'aria-live': 'polite' });
    var radios = {};
    function seg(value, title) {
      var r = h('input', { type: 'radio', name: name, value: value, checked: S.scope === value, onchange: function () { onChange(value); } });
      radios[value] = r;
      return h('label', { class: 'pgx-kn-seg' }, r, h('span', null, title));
    }
    function paint() {
      desc.textContent = S.scope === 'shared'
        ? 'Kept on the Oracle server, so everyone who can use this server can search it. Only signed-in members can add to it.'
        : 'Kept in this browser only. When you ask the AI a question, only the passages that match it are sent along.';
    }
    if (S.shared) {
      s.body.appendChild(h('fieldset', { class: 'pgx-kn-scope' }, h('legend', { class: 'pgx-sr' }, 'Where should your knowledge be kept?'), seg('browser', 'In this browser'), seg('shared', 'Shared on the server')));
    } else {
      s.body.appendChild(h('p', null, h('strong', null, 'In this browser.'), ' Nothing here needs a server or a login.'));
      if (core.info) s.body.appendChild(h('p', { class: 'pgx-muted' }, 'This server also keeps shared knowledge for signed-in members. ', h('a', { href: core.root + 'ai/connect.html#signin' }, 'Sign in on the Connect page'), ' to use it.'));
    }
    s.body.appendChild(desc);
    paint();
    return { sec: s, paint: paint, set: function (v) { if (radios[v]) radios[v].checked = true; paint(); } };
  }

  // ---------- the sources section ----------
  function section(id, title, lead) {
    var head = h('h2', { id: id, tabindex: '-1' }, title);
    var body = h('div', { class: 'pgx-kn-body' });
    var el = h('section', { class: 'pgx-card pgx-kn-sec', 'aria-labelledby': id }, head, lead ? h('p', { class: 'pgx-kn-lead' }, lead) : null, body);
    return { el: el, head: head, body: body };
  }

  function sourcesSection(ctx, S) {
    var s = section('sources', 'Your sources', 'Each source is cut into passages of about 900 characters so the search can find the right part. Select a title to see its details.');
    var count = h('p', { class: 'pgx-kn-count', 'aria-live': 'polite' });
    var auto = h('p', { class: 'pgx-help pgx-kn-auto' });
    var all = h('button', { type: 'button', class: 'btn btn--ghost btn--sm pgx-hidden', onclick: function () { busy(all, refreshAll); } }, icon('refresh', 14), 'Refresh all links');
    var state = h('div');
    var list = h('ul', { class: 'pgx-kn-list' });
    s.body.appendChild(h('div', { class: 'pgx-kn-listhead' }, count, all));
    s.body.appendChild(auto);
    s.body.appendChild(state);
    s.body.appendChild(list);
    var token = 0;

    function paintAuto() {
      if (S.scope === 'shared') { auto.textContent = 'The server checks links on their own schedule, even when nobody has this page open.'; return; }
      var any = S.sources.some(function (x) { return x.kind === 'link' && x.refresh && x.refresh.mode === 'auto'; });
      auto.textContent = any
        ? 'Automatic checks run while this page is open: ' + (S.timer.last ? 'last at ' + clock(S.timer.last) + ', ' : '') + 'next at about ' + clock(S.timer.next) + '.'
        : 'No link is set to refresh by itself. Choose a schedule on a link to turn that on.';
    }
    function render() {
      state.textContent = '';
      list.textContent = '';
      var links = S.sources.filter(function (x) { return x.kind === 'link'; }).length;
      count.textContent = S.sources.length ? plural(S.sources.length, 'source') + (links ? ', ' + plural(links, 'link') : '') : '';
      toggle(all, links > 0 && (S.scope === 'browser' || S.canWrite));
      if (!S.sources.length) {
        state.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'Nothing here yet'),
          S.scope === 'shared' ? (S.canWrite ? 'Add a link, a file or some text above to share it with everyone who uses this server.' : 'Nothing has been shared yet.') : 'Add a link, a file or some text above. It stays in this browser.'));
        return;
      }
      S.sources.forEach(function (x) { list.appendChild(sourceItem(ctx, x)); });
      if (ctx.refocus) {
        var r = ctx.refocus;
        ctx.refocus = null;
        var t = r.act === 'heading' ? s.head : list.querySelector('li[data-id="' + r.id + '"] [data-act="' + r.act + '"]');
        if (t) t.focus();
      }
    }
    function load() {
      var mine = ++token;
      if (!S.sources.length) { state.textContent = ''; state.appendChild(h('div', { class: 'pgx-skeleton pgx-kn-skel' })); }
      return (S.scope === 'shared' ? PGX.kb.listShared() : PGX.kb.listLocal()).then(function (items) {
        if (mine !== token) return;
        S.sources = items.slice().sort(function (a, b) { return String(b.addedAt).localeCompare(String(a.addedAt)); });
        render();
      }, function (e) {
        if (mine !== token) return;
        S.sources = [];
        list.textContent = '';
        count.textContent = '';
        state.textContent = '';
        var retry = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { load(); } }, 'Try again');
        state.appendChild(callout('red', 'Could not load the sources', msgOf(e)));
        state.firstChild.appendChild(h('div', { class: 'pgx-kn-after' }, retry));
      }).then(paintAuto);
    }
    function refreshAll() {
      var links = S.sources.filter(function (x) { return x.kind === 'link'; });
      var summary = function (r) { core.toast('Checked ' + plural(r.checked, 'link') + ': ' + r.changed + ' changed, ' + r.failed + ' could not be read.', r.failed ? 'error' : 'ok'); };
      if (S.scope === 'shared') {
        count.textContent = 'Refreshing every link…';
        return PGX.kb.refreshAllShared(true).then(summary, function (e) { core.toast(msgOf(e), 'error'); }).then(load);
      }
      var out = { checked: 0, changed: 0, failed: 0 };
      return links.reduce(function (p, x) {
        return p.then(function () {
          count.textContent = 'Refreshing ' + (out.checked + 1) + ' of ' + links.length + '…';
          return PGX.kb.refresh(x.id).then(function (r) { out.checked++; if (r.changed) out.changed++; if (r.error) out.failed++; }, function () { out.checked++; out.failed++; });
        });
      }, Promise.resolve()).then(function () { summary(out); return load(); });
    }
    return { sec: s, load: load, paintAuto: paintAuto };
  }

  // ---------- the page ----------
  function build(page, o) {
    var S = { scope: 'browser', shared: o.shared, canWrite: o.canWrite, sources: [], timer: { last: 0, next: Date.now() + CHECK_MS } };
    if (S.shared && core.settings.get('kn.scope', 'browser') === 'shared') S.scope = 'shared';
    var ctx = { scope: function () { return S.scope; }, canWrite: function () { return S.canWrite; }, refocus: null, tabs: null, refreshList: null };
    var link = linkPanel(ctx);
    var files = filesPanel(ctx);
    var paste = pastePanel(ctx);
    var clipper = clipperPanel();
    ctx.tabs = tabset('Add knowledge', [
      { name: 'link', title: 'Link', icon: 'link', panel: link.el },
      { name: 'files', title: 'Files', icon: 'file', panel: files.el, onShow: files.onShow },
      { name: 'paste', title: 'Paste text', icon: 'text', panel: paste.el },
      { name: 'clipper', title: 'Clipper', icon: 'clip', panel: clipper.el },
    ]);
    var addSec = section('add', 'Add knowledge');
    var denied = callout('blue', 'Read only', 'You can read and search the shared knowledge. Adding to it needs a member account. Sign in on the Connect page, or ask the administrator for access.');
    denied.firstChild.appendChild(document.createTextNode(' '));
    denied.firstChild.appendChild(h('a', { href: core.root + 'ai/connect.html#signin' }, 'Go to sign-in'));
    var addWrap = h('div', null, ctx.tabs.list, ctx.tabs.panels);
    addSec.body.appendChild(denied);
    addSec.body.appendChild(addWrap);
    var sources = sourcesSection(ctx, S);
    var search = searchSection(ctx);
    var data = dataSection(ctx);
    ctx.refreshList = function () { return sources.load(); };
    var scope = scopeSection(ctx, S, function (v) { setScope(v); });

    function paintScope() {
      var shared = S.scope === 'shared';
      link.onScope();
      toggle(denied, shared && !S.canWrite);
      toggle(addWrap, !(shared && !S.canWrite));
      toggle(data.sec.el, !shared);
      scope.paint();
    }
    function setScope(v) {
      S.scope = v === 'shared' && S.shared ? 'shared' : 'browser';
      core.settings.set('kn.scope', S.scope);
      S.sources = [];
      paintScope();
      search.rerun();
      return ctx.refreshList();
    }

    page.textContent = '';
    var notice = null;
    try { notice = root.sessionStorage.getItem('pgx.kn.notice'); root.sessionStorage.removeItem('pgx.kn.notice'); } catch (e) { notice = null; }
    if (notice) page.appendChild(callout('green', 'Backup imported', notice));
    page.appendChild(scope.sec.el);
    var clipEl = o.clip ? clipCard(ctx, o.clip) : null;
    if (clipEl) page.appendChild(clipEl);
    [addSec, sources.sec, search.sec, data.sec].forEach(function (x) { page.appendChild(x.el); });
    ctx.tabs.select('link');
    paintScope();

    function tick() {
      S.timer.last = Date.now();
      S.timer.next = S.timer.last + CHECK_MS;
      return PGX.kb.refreshDue().then(function (r) {
        sources.paintAuto();
        if (r && r.checked && S.scope === 'browser') return ctx.refreshList();
      }, function () { sources.paintAuto(); });
    }
    ctx.refreshList().then(tick);
    var iv = root.setInterval(tick, CHECK_MS);
    root.addEventListener('pagehide', function () { root.clearInterval(iv); });

    if (clipEl) clipEl.querySelector('h2').focus();
    else if (root.location.hash.length > 1) {
      var target = null;
      try { target = document.getElementById(decodeURIComponent(root.location.hash.slice(1))); } catch (e) { target = null; }
      if (target) { target.scrollIntoView(); if (target.focus) target.focus({ preventScroll: true }); }
    }
  }

  PGX.pages.knowledge = {
    mount: function (el) {
      var clip = PGX.kb.readClip();
      el.textContent = '';
      var page = h('div', { class: 'pgx-kn' }, h('p', { class: 'pgx-muted' }, 'Loading your knowledge…'));
      el.appendChild(page);
      return core.ready().then(function () {
        return Promise.all([PGX.kb.sharedAvailable().catch(function () { return false; }), PGX.kb.canWriteShared().catch(function () { return false; })]);
      }).then(function (r) { build(page, { shared: r[0], canWrite: r[1], clip: clip }); });
    },
  };
})(window);
