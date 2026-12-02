/* PGX.pages.connect: the "Connect an AI" screen.
   Pick a way, fill the few fields it needs, test, save. A key lives only in a password field, in memory while a call runs, and in the
   places PGX.ai documents (this tab, this device, or this device locked with a passphrase). Nothing here logs, prints or links a secret.
   Vendor statements on screen were checked against vendor documents on 2 December 2026.
   Requires PGX.core, PGX.ai, PGX.providers and PGX.oauth. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var h = core.h;
  var NS = 'http://www.w3.org/2000/svg';
  var NEW_TAB = ' (opens in a new tab)';
  var SCOPE_DEFAULT = 'https://cognitiveservices.azure.com/.default';
  var SCOPE_ALT = 'https://ai.azure.com/.default';
  var ORDER = ['openai', 'anthropic', 'gemini', 'azure-openai', 'openrouter', 'openai-compatible', 'ollama', 'lmstudio'];
  var seq = 0;
  PGX.pages = PGX.pages || {};

  // 24px stroke icons (Feather style). Each icon is a list of path strings joined with |.
  var ICONS = {
    key: 'M15.5 7.5 19 11l3-3-3.5-3.5|M11.4 11.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z|M11.4 11.6 19 4|M21 2l-2 2',
    lock: 'M7 11h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z|M8 11V7a4 4 0 0 1 8 0v4',
    unlock: 'M7 11h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z|M8 11V7a4 4 0 0 1 7.5-2',
    eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyeoff: 'M17.9 17.9A10 10 0 0 1 12 20C5 20 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2|M1 1l22 22',
    check: 'M20 6 9 17l-5-5',
    alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z|M12 9v4|M12 17h.01',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 16v-4|M12 8h.01',
    ext: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6|M15 3h6v6|M10 14 21 3',
    copy: 'M9 9h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z|M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    trash: 'M3 6h18|M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6|M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2|M10 11v6|M14 11v6',
    edit: 'M12 20h9|M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    refresh: 'M23 4v6h-6|M1 20v-6h6|M3.5 9a9 9 0 0 1 14.9-3.4L23 10|M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
    cloud: 'M18 10h-1.3A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z',
    laptop: 'M4 5h16a1 1 0 0 1 1 1v10H3V6a1 1 0 0 1 1-1z|M2 20h20',
    server: 'M4 3h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z|M4 13h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z|M7 7h.01|M7 17h.01',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2|M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    route: 'M16 3h5v5|M4 20 21 3|M21 16v5h-5|M15 15l6 6|M4 4l5 5',
    spark: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z|M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z',
    chevron: 'M9 6l6 6-6 6',
    x: 'M18 6 6 18|M6 6l12 12',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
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

  function nid(p) { seq += 1; return 'pgx-conn-' + (p || 'x') + seq; }
  function msgOf(e) { return (e && e.message) || 'Something went wrong. Try again.'; }
  function dot(state) { return h('span', { class: 'ai-dot pgx-dot--' + state, 'aria-hidden': 'true' }); }
  function ext(href, text) {
    return h('a', { class: 'pgx-conn-ext', href: href, target: '_blank', rel: 'noopener noreferrer' }, text, h('span', { class: 'pgx-sr' }, NEW_TAB), icon('ext', 13));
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

  // Native dialog. opts: { title, body, actions, returnFocus, onClose }. Esc closes it; focus goes back to where it was.
  function openDialog(opts) {
    var back = opts.returnFocus || document.activeElement;
    var id = nid('dlg');
    var d = h('dialog', { class: 'pgx-dialog pgx-conn-dialog', 'aria-labelledby': id },
      h('div', { class: 'pgx-dialog__head' }, h('h2', { id: id }, opts.title), h('button', { type: 'button', class: 'pgx-btn-icon', 'aria-label': 'Close', onclick: function () { d.close(); } }, icon('x', 18))),
      h('div', { class: 'pgx-dialog__body' }, opts.body),
      opts.actions ? h('div', { class: 'pgx-dialog__foot' }, opts.actions) : null);
    d.addEventListener('close', function () {
      d.remove();
      if (opts.onClose) opts.onClose(d.returnValue);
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
      d = openDialog({ title: o.title, body: h('p', null, o.text), actions: [no, yes], returnFocus: o.returnFocus, onClose: function () { finish(false); } });
    });
  }

  // Passphrase prompt that unlocks the key vault. Resolves true when unlocked.
  function unlockDialog(returnFocus) {
    return new Promise(function (resolve) {
      var id = nid('unl');
      var pass = h('input', { class: 'pgx-input', id: id, type: 'password', autocomplete: 'current-password', spellcheck: 'false', autofocus: true });
      var err = h('p', { class: 'pgx-error', 'aria-live': 'polite' });
      var ok = false;
      var d;
      var go = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
        busy(go, function () {
          return PGX.ai.unlock(pass.value).then(function () { ok = true; pass.value = ''; d.close(); }, function (e) { err.textContent = msgOf(e) + ' Try again.'; pass.setAttribute('aria-invalid', 'true'); pass.focus(); });
        });
      } }, 'Unlock');
      pass.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
      d = openDialog({
        title: 'Unlock your saved keys',
        body: h('div', { class: 'pgx-stack' }, h('p', null, 'Enter the passphrase you chose when you saved a key on this device with a passphrase. It unlocks the keys for this visit only.'),
          h('div', { class: 'pgx-field' }, h('label', { for: id }, 'Passphrase'), pass, err)),
        actions: [h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { d.close(); } }, 'Cancel'), go],
        returnFocus: returnFocus,
        onClose: function () { resolve(ok); },
      });
    });
  }

  function section(id, title, lead) {
    var head = h('h2', { id: id, tabindex: '-1' }, title);
    var body = h('div', { class: 'pgx-conn-body' });
    var el = h('section', { class: 'pgx-card pgx-conn-sec', 'aria-labelledby': id }, head, lead ? h('p', { class: 'pgx-conn-lead' }, lead) : null, body);
    return { el: el, head: head, body: body };
  }

  // A labelled field with optional help text and an error slot (wrapper.err) that setError() fills in.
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
  function toggle(el, show) { el.classList.toggle('pgx-hidden', !show); }
  function callout(kind, label, text) {
    return h('div', { class: 'callout callout--' + kind + ' pgx-conn-result' }, h('p', null, label ? h('span', { class: 'callout__label' }, label) : null, label ? ' ' : null, text));
  }
  function copyButton(text, name) {
    return h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Copy ' + name, onclick: function () {
      core.copyText(text).then(function () { core.toast('Copied', 'ok'); }, function () { core.toast('Copy failed. Select the text and copy it yourself.', 'error'); });
    } }, icon('copy', 14), 'Copy');
  }

  // ---------- status ----------
  function statusSection(ctx) {
    var s = section('status', 'What is connected now');
    s.body.appendChild(h('p', { class: 'pgx-muted' }, 'Checking…'));
    function row(label, content) { return h('div', { class: 'pgx-conn-fact' }, h('dt', null, label), h('dd', null, content)); }
    function render() {
      return PGX.ai.status().catch(function () { return { state: 'none' }; }).then(function (st) {
        var info = core.info;
        var ai;
        if (st.state === 'ready') {
          ai = [dot('ready'), h('strong', null, st.label), h('span', { class: 'pgx-muted' }, st.detail ? ' (' + st.detail + ')' : '')];
          if (!st.conn || !st.conn.model) {
            var admin = core.info && core.info.auth.role === 'admin';
            ai.push(h('p', { class: 'pgx-conn-warn' }, st.conn && st.conn.via === 'server'
              ? 'No model is set for this server provider, so the chat cannot write answers. ' + (admin ? 'Set a default model under Team server AI.' : 'Ask an administrator to set a default model.')
              : 'No model is chosen yet, so the chat cannot write answers. Choose Edit under Saved connections and pick one.'));
          }
        } else if (st.conn && st.conn.via === 'passages') {
          ai = [h('strong', null, st.label), h('p', { class: 'pgx-muted' }, st.detail)];
        } else if (st.state === 'locked') {
          var unlock = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { unlockDialog(unlock).then(function (ok) { if (ok) core.toast('Keys unlocked for this visit.', 'ok'); }); } }, icon('unlock', 14), 'Unlock keys');
          ai = [dot('warn'), h('strong', null, st.label), h('p', { class: 'pgx-muted' }, 'Your key is saved on this device and locked with your passphrase. Unlock it to use it.'), unlock];
        } else {
          ai = [dot('warn'), h('strong', null, 'No AI connected'), h('p', { class: 'pgx-muted' }, 'The chat still shows the best passages from the Oracle and your own sources. Connect an AI to get written answers.')];
        }
        var runs = info ? 'Oracle server, version ' + info.version + '.' : 'Plain files. There is no Oracle server, so your keys stay in this browser.';
        var a = info && info.auth;
        var who = !info ? 'Not needed without the server.' : a.via === 'local' ? 'This computer is the admin.' : a.role === 'anonymous' ? 'Not signed in.' : 'Signed in as ' + (a.user && (a.user.name || a.user.email) || 'a member') + ' (' + a.role + ').';
        s.body.textContent = '';
        s.body.appendChild(h('dl', { class: 'pgx-conn-facts' }, row('AI for the chat', h('div', { class: 'pgx-conn-ai' }, ai)), row('Where the Oracle runs', runs), row('Sign-in', who)));
        s.body.appendChild(h('p', { class: 'pgx-conn-readmore' }, icon('info', 16), h('span', null, 'New to this? ', h('a', { href: core.root + 'ai/connect-your-ai.html' }, 'Read the details'), ' about which logins work and which do not.')));
      });
    }
    return { sec: s, render: render };
  }

  // ---------- pick a way ----------
  function chooser(ctx) {
    var s = section('ways', 'Pick a way to connect', 'Choose the line that sounds like you. Each one takes you to the right place on this page.');
    function render() {
      var info = core.info;
      var items = [
        { ic: 'key', title: 'I have an API key', text: 'From OpenAI, Anthropic, Google or another company. Paste it, test it, save it.', to: 'byo' },
        { ic: 'user', title: 'I use a Microsoft work account', text: 'Azure OpenAI with Microsoft sign-in. Your IT team sets it up once.', to: 'oauth', pick: 'microsoft' },
        { ic: 'route', title: 'I want a key made for me', text: 'OpenRouter signs you in and creates a key for this site. You copy nothing.', to: 'oauth', pick: 'openrouter' },
        { ic: 'laptop', title: 'I want to use a model on my computer', text: 'Ollama or LM Studio. No key and no account.', to: 'byo', pick: 'ollama' },
        { ic: 'server', title: info ? 'My team has an Oracle server' : 'I want a server to hold the keys', text: info ? 'Sign in and the server\u2019s AI is ready to use. Nobody pastes a key.' : 'The Oracle server can hold keys for a team. See how to start it.', to: info && info.auth.role !== 'anonymous' ? 'server' : 'signin' },
        { ic: 'alert', title: 'I only have ChatGPT, Claude or Gemini', text: 'A chat subscription cannot be used here. See why, and what to do instead.', to: 'limits' },
      ];
      s.body.textContent = '';
      s.body.appendChild(h('ul', { class: 'pgx-conn-ways' }, items.map(function (it) {
        return h('li', null, h('a', { class: 'pgx-conn-way', href: '#' + it.to, onclick: function () { ctx.pick(it.to, it.pick); } },
          h('span', { class: 'pgx-conn-way__icon' }, icon(it.ic, 20)), h('span', { class: 'pgx-grow' }, h('strong', null, it.title), h('span', { class: 'pgx-conn-way__text' }, it.text)), icon('chevron', 18)));
      })));
    }
    return { sec: s, render: render };
  }

  // ---------- sign in to this Oracle ----------
  function signinSection(ctx) {
    var s = section('signin', 'Sign in to this Oracle (optional)');
    function staticCard() {
      return h('div', { class: 'pgx-stack' },
        h('p', null, 'You are using the Oracle as plain files, so there is no Oracle server to sign in to. Everything on this page still works. Your keys and your knowledge stay in this browser.'),
        h('details', { class: 'pgx-conn-more' }, h('summary', null, 'What an Oracle server adds'), h('ul', { class: 'pgx-conn-list' }, [
          'AI keys held on the server, so nobody has to paste one',
          'Shared knowledge for a team',
          'Link fetching, including pages that need a login',
          'Scheduled refresh of links',
          'A live radar (the plain files show a snapshot)',
        ].map(function (t) { return h('li', null, t); }))),
        h('p', null, 'To start it on your computer, run ', h('code', null, 'node server/index.mjs'), ' in the Oracle folder. ', h('a', { href: core.root + 'ai/run-offline-or-host.html' }, 'How to run or host the Oracle'), '.'));
    }
    function signedIn(a) {
      var local = a.via === 'local';
      var who = a.user && (a.user.name || a.user.email) || 'a member';
      var via = { local: 'No sign-in is needed on this computer.', proxy: 'Your organisation signed you in before this page loaded.', 'admin-token': 'You signed in with the admin token.', session: 'You signed in with single sign-on (SSO).', bearer: 'This browser sent an access token.' }[a.via] || '';
      var out = h('div', { class: 'pgx-stack' },
        h('p', null, h('strong', null, local ? 'This computer is the admin' : 'Signed in as ' + who), ' ', h('span', { class: 'pgx-badge pgx-badge--ok' }, a.role)),
        via ? h('p', { class: 'pgx-muted' }, via) : null,
        h('p', null, 'You can use the AI keys held on this server and add to the shared knowledge.'));
      if (a.via === 'admin-token' || a.via === 'session') {
        var out2 = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
          busy(out2, function () {
            return core.post('api/auth/logout').then(function () { return core.refresh(); }).then(function () { ctx.refreshAll(); core.toast('Signed out.', 'ok'); }, function (e) { core.toast(msgOf(e), 'error'); });
          });
        } }, 'Sign out');
        out.appendChild(out2);
      }
      return out;
    }
    function anonymous(info) {
      var m = info.auth.methods || {};
      var parts = [];
      if (m.oidc && m.oidc.enabled) {
        parts.push(h('div', { class: 'pgx-stack' },
          h('p', null, 'Sign in with your work account to use this server\u2019s AI keys and shared knowledge. SSO (single sign-on) means one work login that many tools accept.'),
          h('div', null, h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
            root.location.assign(core.root + 'api/auth/login?return=' + encodeURIComponent(root.location.pathname + root.location.search));
          } }, icon('user', 16), m.oidc.label || 'Sign in with SSO'))));
      }
      if (m.adminToken) {
        var tok = h('input', { class: 'pgx-input', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '512' });
        var tokField = field(nid('tok'), 'Admin token', tok, 'A long secret code set by the person who runs this server. It works like a password, so keep it private.');
        var msg = tokField.err;
        msg.setAttribute('aria-live', 'polite');
        var go = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
          if (!tok.value.trim()) { setError(tok, msg, 'Enter the admin token first.'); tok.focus(); return; }
          busy(go, function () {
            var value = tok.value.trim();
            return core.post('api/auth/admin-token', { token: value }).then(function () {
              tok.value = '';
              return core.refresh();
            }).then(function () { ctx.refreshAll(); core.toast('Signed in.', 'ok'); }, function (e) { setError(tok, msg, msgOf(e)); tok.focus(); });
          });
        } }, 'Sign in');
        tok.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
        tok.addEventListener('input', function () { setError(tok, msg, ''); });
        parts.push(h('div', { class: 'pgx-stack' }, tokField, h('div', null, go)));
      }
      if (m.proxy) parts.push(h('p', null, 'Sign-in on this server is handled by your organisation before the page loads, and it did not recognise you. Ask the administrator for access.'));
      if (!parts.length) {
        parts.push(info.auth.canEnableLocalAdmin
          ? h('div', { class: 'pgx-stack' },
            h('p', null, 'This server has no sign-in set up. You can read the Oracle and use your own AI.'),
            h('p', null, 'To use the server\u2019s AI keys and the shared knowledge from this computer, stop the server and start it again with ', h('code', null, 'node server/index.mjs --local-admin'), ', or set ', h('code', null, 'ORACLE_ADMIN_TOKEN'), ' and sign in with that token. ', h('a', { href: core.root + 'ai/run-offline-or-host.html' }, 'More about signing in'), '.'),
            h('p', { class: 'pgx-muted' }, 'Use --local-admin only if nothing else on this computer (a reverse proxy or a tunnel) passes other people\u2019s visits to the server. To the server, such a visit looks exactly like you.'))
          : h('p', null, 'This server has no sign-in set up. You can read the Oracle and use your own AI. The server\u2019s AI keys and adding to the shared knowledge need a signed-in account, so ask the person who runs the server.'));
      }
      return h('div', { class: 'pgx-stack' }, parts);
    }
    function render() {
      var info = core.info;
      s.body.textContent = '';
      s.body.appendChild(!info ? staticCard() : info.auth.role !== 'anonymous' ? signedIn(info.auth) : anonymous(info));
    }
    return { sec: s, render: render };
  }

  // ---------- how the key is kept ----------
  var KEEP = [
    { v: 'session', title: 'Until I close this tab', text: 'Safest. The key is forgotten when you close the tab, so you paste it again next time.' },
    { v: 'device', title: 'On this device', text: 'The key stays in this browser, so you do not paste it again. Anyone who can use this browser profile could read it.' },
    { v: 'device-encrypted', title: 'On this device, locked with a passphrase', text: 'The key is encrypted, which means scrambled so that only your passphrase can read it. You enter the passphrase once per visit. If you forget it, you enter the key again. Nothing else is lost.' },
  ];

  function keepChooser(prefix) {
    var secure = core.isSecure && Boolean(root.crypto && root.crypto.subtle);
    var vault = { exists: false };
    var name = prefix + '-keep';
    var radios = {};
    var box = h('fieldset', { class: 'pgx-fieldset pgx-conn-keep' }, h('legend', null, 'How should the key be kept?'));
    KEEP.forEach(function (opt) {
      var r = h('input', { type: 'radio', name: name, value: opt.v, checked: opt.v === 'session', disabled: opt.v === 'device-encrypted' && !secure, onchange: sync });
      radios[opt.v] = r;
      box.appendChild(h('label', { class: 'pgx-conn-opt' }, r, h('span', null, h('strong', null, opt.title), h('span', { class: 'pgx-help' }, opt.text),
        opt.v === 'device-encrypted' && !secure ? h('span', { class: 'pgx-conn-warn' }, 'Not available here. This page is not on https or localhost, so the browser blocks the encryption this needs.') : null)));
    });
    var p1 = h('input', { class: 'pgx-input', type: 'password', spellcheck: 'false', autocapitalize: 'off' });
    var p2 = h('input', { class: 'pgx-input', type: 'password', autocomplete: 'new-password', spellcheck: 'false', autocapitalize: 'off' });
    var f1 = field(prefix + '-p1', 'Choose a passphrase', p1, '');
    var f2 = field(prefix + '-p2', 'Repeat the passphrase', p2);
    var unlocked = h('p', { class: 'pgx-help' }, 'Your saved keys are unlocked for this visit, so there is nothing to enter. This key will be locked with the same passphrase.');
    var passBox = h('div', { class: 'pgx-conn-pass pgx-hidden' }, f1, f2, unlocked);
    box.appendChild(passBox);

    function read() {
      var mode = 'session';
      Object.keys(radios).forEach(function (k) { if (radios[k].checked) mode = k; });
      return { mode: mode, passphrase: p1.value };
    }
    function sync() {
      var enc = read().mode === 'device-encrypted';
      toggle(passBox, enc);
      if (!enc) return;
      var open = vault.exists && !PGX.ai.locked;
      f1.querySelector('label').textContent = vault.exists ? 'Your passphrase' : 'Choose a passphrase';
      f1.querySelector('.pgx-help').textContent = vault.exists ? 'This unlocks your saved keys. The key you save now is locked with the same passphrase.' : 'Use at least 8 characters. Nobody can recover it for you.';
      toggle(f1, !open);
      toggle(f2, !vault.exists);
      toggle(unlocked, open);
    }
    function refresh() { return PGX.ai.hasVault().then(function (v) { vault.exists = v; sync(); }, function () { sync(); }); }
    function check() {
      if (read().mode !== 'device-encrypted') return null;
      if (!secure) return { input: radios['device-encrypted'], message: 'Locking with a passphrase needs a page on https or localhost. Choose another way of keeping the key.' };
      if (vault.exists) return PGX.ai.locked && !p1.value ? { input: p1, message: 'Enter your passphrase to continue.' } : null;
      if (p1.value.length < 8) return { input: p1, message: 'Use at least 8 characters for the passphrase.' };
      if (p1.value !== p2.value) return { input: p2, message: 'The two passphrases do not match. Type the same one in both boxes.' };
      return null;
    }
    function setMode(m) { if (radios[m] && !radios[m].disabled) radios[m].checked = true; sync(); }
    function reset() { radios.session.checked = true; p1.value = ''; p2.value = ''; sync(); }
    refresh();
    document.addEventListener('pgx:status', sync);
    return { el: box, read: read, check: check, setMode: setMode, reset: reset, refresh: refresh, input: p1, focusFirst: function () { radios.session.focus(); } };
  }

  // What is known about the saved key, without showing it: server, none, signed-in, ok, unlocked, locked or missing.
  function keyState(conn) {
    if (conn.via === 'server') return Promise.resolve('server');
    if (conn.keyMode === 'oauth') return Promise.resolve(PGX.oauth.signedIn(conn) ? 'signed-in' : 'sign-in-needed');
    if (!conn.keyMode || conn.keyMode === 'none') return Promise.resolve('none');
    return PGX.ai.getKey(conn).then(function () { return conn.keyMode === 'device-encrypted' ? 'unlocked' : 'ok'; }, function (e) { return e && e.code === 'locked' ? 'locked' : 'missing'; });
  }
  function keyText(conn, state) {
    return {
      server: 'Key held by the server',
      none: 'No key needed',
      'signed-in': 'Signed in with Microsoft until this tab closes',
      'sign-in-needed': 'Microsoft sign-in has ended',
      ok: conn.keyMode === 'device' ? 'Key kept on this device' : 'Key kept until you close this tab',
      unlocked: 'Key kept on this device, locked with a passphrase (unlocked now)',
      locked: 'Locked: enter your passphrase',
      missing: conn.keyMode === 'session' ? 'Key missing: it was kept only until the tab closed' : 'Key missing: enter it again',
    }[state] || '';
  }

  function isLoopbackPage() { return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(root.location.hostname); }

  // The one setting that depends on the page: where Ollama must allow this page to call it.
  function localHelp(typeId) {
    if (typeId !== 'ollama') return [];
    if (root.location.protocol === 'file:') return ['This page was opened as a file, so the browser sends the origin null. Start Ollama with OLLAMA_ORIGINS=null (or *).'];
    if (isLoopbackPage()) return ['This page is on ' + root.location.hostname + ', which Ollama allows by default.'];
    return ['This page is at ' + root.location.origin + '. Start Ollama with OLLAMA_ORIGINS=' + root.location.origin + ' and restart it.'];
  }

  // ---------- the connection form (used for "Connect your own AI", edits, and the OpenRouter return) ----------
  function presetList() {
    var P = PGX.providers.PRESETS;
    if (!P) return [];
    return Array.isArray(P) ? P : Object.keys(P).map(function (k) { return Object.assign({ id: k }, P[k]); });
  }
  function baseHelp(typeId, t) {
    if (typeId === 'azure-openai') return 'The address of your Azure OpenAI resource, for example https://my-resource.openai.azure.com';
    if (t.local) return 'Where it runs on your computer. The usual address is ' + (t.defaultBase || 'the one shown') + '.';
    return 'The web address of the service, including the version part (often ending in /v1). The quick picks above fill this in for you.';
  }

  function connForm(ctx, o) {
    o = o || {};
    var P = PGX.providers;
    var TYPES = P.TYPES || {};
    var pre = nid('f');
    var st = { type: '', preset: null, api: '', editing: null, pending: '', keyState: 'none' };
    var keep = keepChooser(pre);

    var title = h('h3', { class: 'pgx-conn-formtitle', tabindex: '-1' });
    var label = h('input', { class: 'pgx-input', type: 'text', maxlength: '80', autocomplete: 'off' });
    var fLabel = field(pre + '-label', 'Name', label, 'Shown in the chat\u2019s connection menu.');
    var base = h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var fBase = field(pre + '-base', 'Base address', base, '');
    var apiVer = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: '2024-10-21' });
    var apiSel = h('select', { class: 'pgx-select' }, API_STYLES.map(function (a) { return h('option', { value: a[0] }, a[1]); }));
    var bearer = h('input', { type: 'checkbox' });
    var fApiSel = field(pre + '-apis', 'API style', apiSel, 'Most services accept the default. OpenAI recommends the newer Responses style for new projects, and xAI needs it.');
    var fApiVer = field(pre + '-apiv', 'API version (older Azure setups only)', apiVer, 'Leave this empty to use the current v1 addresses. Fill it in only if your resource needs an older dated version.');
    var fBearer = h('label', { class: 'pgx-check pgx-conn-bearer' }, bearer, h('span', null, 'Send the key as a Bearer token. Use this when you paste a Microsoft Entra token instead of an Azure key.'));
    var more = h('details', { class: 'pgx-conn-more pgx-hidden' }, h('summary', null, 'More options'), fApiSel, fApiVer, fBearer);

    var key = h('input', { class: 'pgx-input', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' });
    var eye = h('button', { type: 'button', class: 'btn btn--ghost pgx-conn-eye', 'aria-label': 'Show key', onclick: function () { showKey(key.type === 'password'); } }, icon('eye', 16), h('span', null, 'Show'));
    var fKey = field(pre + '-key', 'API key', key, 'Paste it here. It is hidden as you type and is sent only to the AI company.');
    var keyRow = h('div', { class: 'pgx-conn-inline' });
    fKey.insertBefore(keyRow, key);
    keyRow.appendChild(key);
    keyRow.appendChild(eye);
    var keyLink = h('p', { class: 'pgx-help' });
    var storedHint = h('p', { class: 'pgx-help' });
    fKey.insertBefore(keyLink, fKey.err);
    fKey.insertBefore(storedHint, fKey.err);
    var keyHost = h('div');
    var optBody = h('div', { class: 'pgx-conn-optkey' });
    var optKey = h('details', { class: 'pgx-conn-more pgx-hidden' }, h('summary', null, 'My server asks for a key'), optBody);
    var pendingNote = h('p', { class: 'pgx-conn-ok pgx-hidden' }, icon('check', 16), ' OpenRouter made a key for this site. It is held in this page only and is never shown. Choose how to keep it below.');
    var oauthNote = h('p', { class: 'pgx-conn-warn pgx-hidden' }, 'This connection signs in with Microsoft, so it has no key. To change the tenant or the application, use the Microsoft card below.');

    var model = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', list: pre + '-models' });
    var list = h('datalist', { id: pre + '-models' });
    var fModel = field(pre + '-model', 'Model', model, '');
    var loadBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { busy(loadBtn, runModels); } }, icon('refresh', 16), 'Load models');
    var modelRow = h('div', { class: 'pgx-conn-inline' });
    fModel.insertBefore(modelRow, model);
    modelRow.appendChild(model);
    modelRow.appendChild(loadBtn);
    var modelNote = h('p', { class: 'pgx-help', 'aria-live': 'polite' });
    fModel.insertBefore(modelNote, fModel.err);

    var testBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { busy(testBtn, runTest); } }, icon('check', 16), 'Test connection');
    var saveBtn = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { busy(saveBtn, runSave); } }, 'Save and use');
    var cancelBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { if (o.onDiscard) o.onDiscard(); else { reset(); if (o.onReset) o.onReset(); } } }, 'Cancel');
    var result = h('div', { class: 'pgx-conn-resultbox', 'aria-live': 'polite' });
    var good = h('details', { class: 'pgx-conn-more pgx-hidden' }, h('summary', null, 'Good to know'), h('div', { class: 'pgx-conn-good pgx-stack' }));
    var el = h('div', { class: 'pgx-conn-form pgx-hidden' }, title, fLabel, fBase, keyHost, optKey, pendingNote, oauthNote, fModel, list, more, keep.el,
      h('div', { class: 'pgx-conn-actions' }, testBtn, saveBtn, cancelBtn), result, good);

    function showKey(on) {
      key.type = on ? 'text' : 'password';
      eye.setAttribute('aria-label', on ? 'Hide key' : 'Show key');
      eye.replaceChildren(icon(on ? 'eyeoff' : 'eye', 16), h('span', null, on ? 'Hide' : 'Show'));
    }
    function hasStoredKey() { return st.keyState === 'ok' || st.keyState === 'unlocked' || st.keyState === 'locked'; }
    function syncKeep() {
      var t = TYPES[st.type] || {};
      var oauth = st.editing && st.editing.keyMode === 'oauth';
      toggle(keep.el, !oauth && ((t.needsKey !== false && !t.local) || Boolean(st.pending) || Boolean(key.value.trim()) || hasStoredKey()));
    }
    function showResult(kind, lab, text) { result.textContent = ''; result.appendChild(callout(kind, lab, text)); }
    function clearErrors() {
      Array.prototype.forEach.call(el.querySelectorAll('[aria-invalid]'), function (i) { i.removeAttribute('aria-invalid'); });
      Array.prototype.forEach.call(el.querySelectorAll('.pgx-field > .pgx-error'), function (p) { p.textContent = ''; });
    }
    function fail(bad) {
      clearErrors();
      var w = bad.input.closest('.pgx-field');
      setError(bad.input, w ? w.err : result, bad.message);
      bad.input.focus();
    }
    function renderGood(t, typeId) {
      var box = good.lastChild;
      box.textContent = '';
      if (t.corsNote) box.appendChild(h('p', null, t.corsNote));
      if ((t.notes || []).length) box.appendChild(h('ul', { class: 'pgx-conn-list' }, t.notes.map(function (n) { return h('li', null, n); })));
      if (st.preset && st.preset.note) box.appendChild(h('p', null, st.preset.note));
      localHelp(typeId).forEach(function (x) { box.appendChild(h('p', null, x)); });
      toggle(good, box.childNodes.length > 0);
      good.open = false;
    }

    function apply(typeId, v) {
      var t = TYPES[typeId];
      var pr = st.preset;
      var localish = Boolean(t.local || (pr && pr.local));
      v = v || {};
      st.type = typeId;
      st.api = v.api != null ? v.api : (pr && pr.api) || '';
      title.textContent = o.title || (st.editing ? 'Edit ' + (st.editing.label || t.label) : 'Details for ' + t.label);
      label.value = v.label != null ? v.label : pr ? pr.label : t.label;
      toggle(fBase, Boolean(t.needsBase || localish));
      base.value = v.baseUrl != null ? v.baseUrl : pr ? pr.baseUrl : t.defaultBase || '';
      base.placeholder = t.basePlaceholder || '';
      fBase.querySelector('.pgx-help').textContent = baseHelp(typeId, t);
      var styled = Boolean(t.defaultApi);
      var azure = typeId === 'azure-openai';
      toggle(fApiSel, styled);
      apiSel.value = st.api === 'responses' ? 'responses' : '';
      toggle(fApiVer, azure);
      apiVer.value = v.apiVersion || '';
      toggle(fBearer, azure);
      bearer.checked = Boolean(v.bearer) && azure;
      toggle(more, styled || azure);
      more.open = Boolean(v.bearer || v.apiVersion || st.api);
      fModel.querySelector('label').textContent = t.modelLabel || 'Model';
      fModel.querySelector('.pgx-help').textContent = t.needsDeployment
        ? 'The name you gave the deployment in Azure. It is not always the model\u2019s own name. If the list does not show it, type it.'
        : 'The name of the AI model to use. Select Load models to see the ones your account can use, or type a name.';
      model.value = v.model || '';
      list.textContent = '';
      modelNote.textContent = '';
      toggle(loadBtn, t.supportsList !== false);
      var oauth = st.editing && st.editing.keyMode === 'oauth';
      var optional = t.local && typeId !== 'ollama';
      (optional ? optBody : keyHost).appendChild(fKey);
      toggle(keyHost, !t.local && !oauth && !st.pending);
      toggle(optKey, optional && !oauth);
      toggle(pendingNote, Boolean(st.pending));
      toggle(oauthNote, Boolean(oauth));
      key.value = '';
      showKey(false);
      fKey.querySelector('label').textContent = t.keyLabel || 'API key';
      key.placeholder = t.keyPlaceholder || '';
      keyLink.textContent = '';
      if (t.keyUrl && !t.local) keyLink.appendChild(ext(t.keyUrl, 'Where do I get a key?'));
      storedHint.textContent = '';
      saveBtn.textContent = st.editing ? 'Save changes' : 'Save and use';
      cancelBtn.textContent = o.onDiscard ? 'Discard' : 'Cancel';
      toggle(cancelBtn, Boolean(st.editing) || Boolean(o.onDiscard));
      result.textContent = '';
      renderGood(t, typeId);
      syncKeep();
      clearErrors();
      toggle(el, true);
    }

    function values() {
      var t = TYPES[st.type] || {};
      var azure = st.type === 'azure-openai';
      return { type: st.type, label: label.value.trim() || t.label || '', baseUrl: base.value.trim(), model: model.value.trim(), apiVersion: azure ? apiVer.value.trim() : '', bearer: azure && bearer.checked, key: st.pending || key.value.trim(), mode: keep.read().mode, api: t.defaultApi ? apiSel.value : st.api };
    }
    function validate(v, intent) {
      var t = TYPES[v.type] || {};
      var oauth = st.editing && st.editing.keyMode === 'oauth';
      if ((t.needsBase || t.local || (st.preset && st.preset.local)) && !/^https?:\/\/[^\s/]+/i.test(v.baseUrl)) return { input: base, message: 'Enter the address of the server, starting with http:// or https://.' };
      if (t.needsDeployment && !v.model) return { input: model, message: 'Enter the deployment name from your Azure resource.' };
      if (!oauth && t.needsKey !== false && !t.local && v.type !== 'openai-compatible' && !v.key && !hasStoredKey()) return { input: key, message: 'Paste your API key first. If you do not have one, use "Where do I get a key?" above.' };
      if (intent === 'save') {
        if (!v.model) return { input: model, message: 'Choose a model, or type its name. Select Load models to see the ones you can use.' };
        var storing = Boolean(v.key) || (st.editing && hasStoredKey() && v.mode !== st.editing.keyMode);
        var bad = storing && !oauth ? keep.check() : null;
        if (bad) return bad;
      }
      return null;
    }
    // The conn handed to PGX.providers: a typed key is used from memory; a saved key is read through PGX.ai.
    function callConn(v) {
      var c = { type: v.type, baseUrl: v.baseUrl || (TYPES[v.type] || {}).defaultBase || '', model: v.model };
      if (v.apiVersion) c.apiVersion = v.apiVersion;
      if (v.api) c.api = v.api;
      if (v.bearer) c.bearer = true;
      if (v.key) { c.apiKey = v.key; return Promise.resolve(c); }
      if (st.editing && (hasStoredKey() || st.editing.keyMode === 'oauth')) {
        return PGX.ai.resolve(Object.assign({}, st.editing, { baseUrl: c.baseUrl, model: c.model, apiVersion: c.apiVersion, bearer: c.bearer })).then(function (r) { if (c.api) r.api = c.api; return r; });
      }
      return Promise.resolve(c);
    }
    function runTest() {
      var v = values();
      var bad = validate(v, 'test');
      if (bad) return fail(bad);
      clearErrors();
      showResult('blue', '', 'Testing the connection…');
      return callConn(v).then(function (c) { return P.test(c, {}); }).then(function (r) {
        var ok = Boolean(r && r.ok);
        showResult(ok ? 'green' : 'red', ok ? 'It works' : 'It did not work', ((r && r.message) || (ok ? 'Connected.' : 'The test failed.')) + (r && r.ms ? ' (' + r.ms + ' ms)' : '') + (ok && !v.model ? ' Next, choose a model and save.' : ''));
        if (!ok && TYPES[v.type] && TYPES[v.type].local) good.open = true;
      }, function (e) { showResult('red', 'It did not work', msgOf(e)); });
    }
    function runModels() {
      var v = values();
      var bad = validate(v, 'models');
      if (bad) return fail(bad);
      clearErrors();
      modelNote.textContent = 'Loading models…';
      return callConn(v).then(function (c) { return P.listModels(c, {}); }).then(function (items) {
        items = Array.isArray(items) ? items : [];
        list.textContent = '';
        items.forEach(function (m) {
          var id = typeof m === 'string' ? m : m.id;
          var lab = typeof m === 'string' ? '' : m.label;
          list.appendChild(h('option', { value: id, label: lab && lab !== id ? lab : null }));
        });
        modelNote.textContent = items.length ? items.length + (items.length === 1 ? ' model' : ' models') + ' loaded. Select the box and pick one, or type a name.' : 'The list came back empty. Type the model name yourself.';
      }, function (e) { modelNote.textContent = msgOf(e) + ' You can still type a model name.'; });
    }
    function buildConn(v) {
      var t = TYPES[v.type];
      var c = Object.assign({}, st.editing || {}, { type: v.type, label: v.label, baseUrl: v.baseUrl || t.defaultBase || '', model: v.model, via: 'browser' });
      if (v.apiVersion) c.apiVersion = v.apiVersion; else delete c.apiVersion;
      if (v.api) c.api = v.api; else delete c.api;
      if (v.bearer) c.bearer = true; else if (!(st.editing && st.editing.keyMode === 'oauth')) delete c.bearer;
      if (st.preset) c.preset = st.preset.id; else delete c.preset;
      return c;
    }
    function runSave() {
      var v = values();
      var bad = validate(v, 'save');
      if (bad) return fail(bad);
      clearErrors();
      var conn = buildConn(v);
      var kp = keep.read();
      var wasEditing = Boolean(st.editing);
      var oauth = wasEditing && st.editing.keyMode === 'oauth';
      var secret;
      var prep = Promise.resolve();
      if (oauth) secret = undefined;
      else if (v.key) secret = { key: v.key, mode: kp.mode, passphrase: kp.passphrase };
      else if (hasStoredKey() && kp.mode !== st.editing.keyMode) prep = PGX.ai.getKey(st.editing).then(function (k) { secret = { key: k, mode: kp.mode, passphrase: kp.passphrase }; });
      else if (hasStoredKey()) secret = undefined;
      else secret = { mode: 'none' };
      return prep.then(function () { return PGX.ai.save(conn, secret); }).then(function (saved) {
        var cur = core.settings.get('ai.active', null);
        return (!wasEditing || !cur || cur.id === saved.id ? PGX.ai.setActive(saved) : Promise.resolve()).then(function () { return saved; });
      }).then(function (saved) {
        keep.refresh();
        reset();
        if (o.onSaved) o.onSaved(saved, wasEditing);
      }, function (e) {
        if (e && e.code === 'passphrase') fail({ input: keep.input, message: msgOf(e) + ' Try again.' });
        else showResult('red', 'Could not save', msgOf(e));
      });
    }

    function select(typeId, preset, pendingKey) {
      if (!TYPES[typeId]) return;
      st.editing = null;
      st.keyState = 'none';
      st.pending = pendingKey || '';
      st.preset = preset || null;
      apply(typeId);
    }
    function edit(conn) {
      if (!TYPES[conn.type]) { core.toast('This connection uses a provider this version does not know. Remove it and add it again.', 'error'); return; }
      st.editing = conn;
      st.pending = '';
      st.keyState = 'none';
      st.preset = presetList().filter(function (p) { return p.id === conn.preset; })[0] || null;
      apply(conn.type, { label: conn.label, baseUrl: conn.baseUrl, model: conn.model, apiVersion: conn.apiVersion, api: conn.api, bearer: conn.bearer });
      keep.setMode(conn.keyMode);
      return keyState(conn).then(function (s) {
        st.keyState = s;
        var hint = { ok: 'A key is saved. Leave this blank to keep it.', unlocked: 'A key is saved. Leave this blank to keep it.', locked: 'A key is saved but locked. Leave this blank to keep it. Unlock your keys first if you want to test it.', missing: 'No key is saved now. Enter it again.' }[s];
        storedHint.textContent = hint || '';
        syncKeep();
      });
    }
    function reset() {
      st.type = ''; st.preset = null; st.api = ''; st.editing = null; st.pending = ''; st.keyState = 'none';
      key.value = '';
      showKey(false);
      keep.reset();
      list.textContent = '';
      modelNote.textContent = '';
      result.textContent = '';
      clearErrors();
      toggle(el, false);
    }
    key.addEventListener('input', syncKeep);
    el.addEventListener('input', function (e) {
      var w = e.target.closest && e.target.closest('.pgx-field');
      if (w && w.err && e.target.getAttribute('aria-invalid')) setError(e.target, w.err, '');
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) showKey(false); });
    return { el: el, select: select, edit: edit, reset: reset, focus: function () { label.focus(); }, title: title, isOpen: function () { return !el.classList.contains('pgx-hidden'); } };
  }

  // ---------- connect your own AI ----------
  var ICON_FOR = { openai: 'spark', anthropic: 'spark', gemini: 'spark', 'azure-openai': 'cloud', openrouter: 'route', 'openai-compatible': 'server', ollama: 'laptop', lmstudio: 'laptop' };
  var BLURB = {
    openai: 'Paste an API key from the OpenAI developer platform.',
    anthropic: 'Paste an API key from the Anthropic Console.',
    gemini: 'Paste an API key from Google AI Studio.',
    'azure-openai': 'Your own Azure OpenAI resource, with a key.',
    openrouter: 'One key for models from many companies.',
    'openai-compatible': 'Mistral, Groq and other hosts. Quick picks fill in the address.',
    ollama: 'Models on your own computer. No key.',
    lmstudio: 'Models on your own computer. No key.',
  };
  var API_STYLES = [['', 'Chat Completions (the default)'], ['responses', 'Responses (the newer style)']];

  function byoSection(ctx) {
    var TYPES = PGX.providers.TYPES || {};
    var s = section('byo', 'Connect your own AI', 'Pick a company, fill in the few fields it needs, test it, then save. Here the key goes from this browser straight to the AI company.');
    var ids = ORDER.filter(function (k) { return TYPES[k]; }).concat(Object.keys(TYPES).filter(function (k) { return ORDER.indexOf(k) < 0; }));
    var legendId = nid('legend');
    var group = nid('pick');
    var live = h('p', { class: 'pgx-sr', 'aria-live': 'polite' });
    var done = h('div', { 'aria-live': 'polite' });
    var inputs = {};
    var presetBtns = {};
    var presets = presetList();
    var pointer = false;
    var form = connForm(ctx, {
      onSaved: function (saved, wasEditing) {
        clearPick();
        var box = callout('green', wasEditing ? 'Saved' : 'Connected', '');
        box.firstChild.appendChild(document.createTextNode((saved.label || 'Your AI') + (wasEditing ? ' is updated. ' : ' is saved and in use. ')));
        box.firstChild.appendChild(h('a', { href: core.root + 'ai/chat.html' }, 'Try it in the chat'));
        box.firstChild.appendChild(document.createTextNode('.'));
        box.setAttribute('tabindex', '-1');
        done.textContent = '';
        done.appendChild(box);
        box.focus();
        ctx.refreshAll();
      },
      onReset: function () { clearPick(); },
    });

    function clearPick() {
      Object.keys(inputs).forEach(function (k) { inputs[k].checked = false; });
      Object.keys(presetBtns).forEach(function (k) { presetBtns[k].setAttribute('aria-pressed', 'false'); });
    }
    function revealForm() {
      // A tap on a card far above the form would leave the form off screen, so bring it up. Keyboard users stay where they are.
      if (!pointer) return;
      var r = form.title.getBoundingClientRect();
      if (r.top > root.innerHeight * 0.55 || r.top < 0) form.title.scrollIntoView();
    }
    function pickType(id, preset) {
      if (!inputs[id]) return;
      clearPick();
      inputs[id].checked = true;
      if (preset && presetBtns[preset.id]) presetBtns[preset.id].setAttribute('aria-pressed', 'true');
      done.textContent = '';
      form.select(id, preset || null);
      live.textContent = TYPES[id].label + (preset ? ' (' + preset.label + ')' : '') + ' chosen. The details to fill in are below.';
      revealForm();
    }
    function editConn(conn) {
      clearPick();
      if (inputs[conn.type]) inputs[conn.type].checked = true;
      if (conn.preset && presetBtns[conn.preset]) presetBtns[conn.preset].setAttribute('aria-pressed', 'true');
      done.textContent = '';
      form.edit(conn);
      s.head.scrollIntoView();
      form.focus();
    }

    s.body.appendChild(h('ol', { class: 'pgx-conn-flow' }, ['Pick a way', 'Fill in the details', 'Test', 'Save'].map(function (t) { return h('li', null, t); })));
    s.body.appendChild(h('details', { class: 'pgx-conn-more' }, h('summary', null, 'What is an API key?'),
      h('p', null, 'An API key is a long secret code, like a password for software. You make one in your account with an AI company. When this page asks the company for an answer, it shows the key to prove who is asking, and the company bills that account. A ChatGPT or Claude subscription is a different thing. See ', h('a', { href: '#limits' }, 'What does not work'), ' below.')));
    var cards = h('div', { class: 'pgx-conn-types' }, ids.map(function (id) {
      var t = TYPES[id];
      var input = h('input', { type: 'radio', name: group, value: id, class: 'pgx-conn-type__input', onchange: function () { pickType(id); } });
      inputs[id] = input;
      return h('label', { class: 'pgx-conn-type' }, input, h('span', { class: 'pgx-conn-type__body' },
        h('span', { class: 'pgx-conn-type__icon' }, icon(ICON_FOR[id] || 'spark', 20)), h('strong', null, t.label), h('span', { class: 'pgx-conn-type__text' }, BLURB[id] || t.short || ''),
        t.local ? h('span', { class: 'pgx-badge pgx-badge--info' }, 'No key needed') : null));
    }));
    s.body.appendChild(h('fieldset', { class: 'pgx-conn-pick', 'aria-labelledby': legendId }, h('p', { class: 'pgx-conn-pick__title', id: legendId }, 'Which AI do you want to use?'), cards));
    if (presets.length && TYPES['openai-compatible']) {
      s.body.appendChild(h('div', { class: 'pgx-conn-presets', role: 'group', 'aria-label': 'Quick picks for other hosts' }, h('span', { class: 'pgx-conn-presets__label', 'aria-hidden': 'true' }, 'Quick picks for other hosts:'),
        presets.map(function (p) {
          var b = h('button', { type: 'button', class: 'filter-chip', 'aria-pressed': 'false', onclick: function () { pickType('openai-compatible', p); } }, p.label);
          presetBtns[p.id] = b;
          return b;
        })));
    }
    s.body.appendChild(live);
    s.body.appendChild(h('p', { class: 'pgx-muted pgx-conn-hint' }, 'Choose one of the options above to see the few fields it needs.'));
    s.body.appendChild(form.el);
    s.body.appendChild(done);
    s.el.addEventListener('pointerdown', function () { pointer = true; });
    s.el.addEventListener('keydown', function () { pointer = false; });
    return { sec: s, select: pickType, edit: editConn, form: form };
  }

  // ---------- sign in with a provider ----------
  function microsoftCard(ctx) {
    var id = nid('ms');
    var support = PGX.oauth.support('entra');
    var tenant = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var client = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var endpoint = h('input', { class: 'pgx-input', type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', placeholder: 'https://my-resource.openai.azure.com' });
    var deployment = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var scope = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', list: id + '-scopes', value: SCOPE_DEFAULT });
    var fields = [
      field(id + '-tenant', 'Tenant ID', tenant, 'Your organisation\u2019s directory ID in Microsoft Entra. Your IT team can give it to you.'),
      field(id + '-client', 'Application (client) ID', client, 'From the app registration your IT team made for this site.'),
      field(id + '-endpoint', 'Endpoint', endpoint, 'The address of your Azure OpenAI resource.'),
      field(id + '-deploy', 'Deployment name', deployment, 'The name you gave the deployment in Azure.'),
      field(id + '-scope', 'Scope', scope, 'This asks Microsoft for permission to call Azure OpenAI. The default is the one in Microsoft\u2019s REST reference. Some how-to samples use ' + SCOPE_ALT + ' instead. Try that one if you get an access error.'),
    ];
    var redirect = h('input', { class: 'pgx-input pgx-mono', type: 'text', readonly: true, value: PGX.oauth.callbackUrl(), 'aria-label': 'Redirect address to register' });
    var msg = h('div', { 'aria-live': 'polite' });
    var go = h('button', { type: 'button', class: 'btn btn--primary', disabled: !support.ok, onclick: function () { busy(go, start); } }, icon('user', 16), 'Sign in with Microsoft');
    function bad(input, text) { fields.forEach(function (f) { f.err.textContent = ''; }); var w = input.closest('.pgx-field'); setError(input, w.err, text); input.focus(); }
    function start() {
      var t = tenant.value.trim();
      var c = client.value.trim();
      var ep = endpoint.value.trim().replace(/\/+$/, '');
      var dep = deployment.value.trim();
      var sc = scope.value.replace(/\boffline_access\b/g, '').trim() || SCOPE_DEFAULT;
      msg.textContent = '';
      if (!/^[\w.-]+$/.test(t)) return bad(tenant, 'Enter the tenant ID. It is a long code with dashes, or your organisation\u2019s domain name.');
      if (!/^[\w.-]+$/.test(c)) return bad(client, 'Enter the application (client) ID from the app registration.');
      if (!/^https:\/\/[^\s/]+/i.test(ep)) return bad(endpoint, 'Enter the address of your Azure OpenAI resource, starting with https://');
      if (!dep) return bad(deployment, 'Enter the deployment name from Azure.');
      return PGX.ai.listBrowser().then(function (list) {
        var same = list.filter(function (x) { return x.keyMode === 'oauth' && x.oauth && x.oauth.tenant === t && x.oauth.clientId === c && x.baseUrl === ep; })[0];
        var conn = Object.assign({}, same || {}, { type: 'azure-openai', label: 'Azure OpenAI (Microsoft sign-in)', baseUrl: ep, model: dep, via: 'browser', bearer: true, keyMode: 'oauth', oauth: { kind: 'entra', tenant: t, clientId: c, scope: sc } });
        return PGX.ai.save(conn);
      }).then(function (saved) { return PGX.oauth.startEntra({ connId: saved.id, tenant: t, clientId: c, scope: sc }); })
        .catch(function (e) { msg.textContent = ''; msg.appendChild(callout('red', 'Could not start the sign-in', msgOf(e))); });
    }
    var body = h('div', { class: 'pgx-stack pgx-conn-cardbody' },
      h('p', null, 'Use your work or school Microsoft account instead of a key. Your IT team registers this site once, then you sign in.'),
      h('div', null, h('p', { class: 'pgx-conn-sub' }, 'Before you start'), h('ul', { class: 'pgx-conn-list' }, [
        'An app registration in Microsoft Entra ID for this site, with the redirect address below.',
        'The role "Cognitive Services OpenAI User" on the Azure OpenAI resource, given to your account.',
        'A custom subdomain on the resource, which means an address like https://my-name.openai.azure.com.',
        'This page on https, or on http://localhost.',
      ].map(function (t) { return h('li', null, t); }))),
      h('div', { class: 'pgx-field' }, h('label', { for: id + '-redirect' }, 'Redirect address to register'),
        h('div', { class: 'pgx-conn-inline' }, redirect, copyButton(PGX.oauth.callbackUrl(), 'the redirect address')),
        h('p', { class: 'pgx-help' }, 'Register exactly this address, with the type "Single-page application". Another type fails when this page asks Microsoft for a token.')),
      fields, h('datalist', { id: id + '-scopes' }, h('option', { value: SCOPE_DEFAULT }), h('option', { value: SCOPE_ALT })),
      callout('gold', 'Honest note', 'Not tested against a live tenant by the Oracle\u2019s authors. Single-page app sign-ins last up to 24 hours, so you sign in again after that.'),
      support.ok ? null : h('p', { class: 'pgx-conn-warn' }, support.reason),
      h('div', null, go), msg);
    redirect.id = id + '-redirect';
    var card = h('details', { class: 'pgx-conn-card pgx-conn-ms' }, h('summary', null, h('span', { class: 'pgx-conn-way__icon' }, icon('cloud', 20)),
      h('span', { class: 'pgx-grow' }, h('strong', null, 'Microsoft sign-in for Azure OpenAI'), h('span', { class: 'pgx-conn-way__text' }, 'For work accounts. Needs a one-time setup by your IT team.')), icon('chevron', 18)), body);
    return { el: card, open: function () { card.open = true; tenant.focus({ preventScroll: true }); } };
  }

  function oauthSection(ctx) {
    var s = section('oauth', 'Sign in with a provider', 'Two providers let you sign in instead of pasting a key. Both need this page on https, or on http://localhost. A page opened as a file cannot use them.');
    var support = PGX.oauth.support('openrouter');
    var orBody = h('div', { class: 'pgx-stack pgx-conn-cardbody' });
    var orMsg = h('div', { 'aria-live': 'polite' });
    var go = h('button', { type: 'button', class: 'btn btn--primary', disabled: !support.ok, onclick: function () {
      busy(go, function () { return PGX.oauth.startOpenRouter().catch(function (e) { orMsg.textContent = ''; orMsg.appendChild(callout('red', 'Could not start the sign-in', msgOf(e))); }); });
    } }, icon('route', 16), 'Sign in with OpenRouter');
    orBody.appendChild(h('p', null, 'OpenRouter is a service that offers AI models. You sign in on its site and approve this Oracle. OpenRouter then makes a key for this site and sends you back here. You copy nothing.'));
    if (!support.ok) orBody.appendChild(h('p', { class: 'pgx-conn-warn' }, support.reason));
    orBody.appendChild(h('div', null, go));
    orBody.appendChild(orMsg);
    var orCard = h('div', { class: 'pgx-conn-card' }, h('h3', { class: 'pgx-conn-cardtitle' }, h('span', { class: 'pgx-conn-way__icon' }, icon('route', 20)), 'OpenRouter'), orBody);
    var ms = microsoftCard(ctx);
    s.body.appendChild(h('div', { class: 'pgx-conn-cards' }, orCard, ms.el));

    // After OpenRouter sends the person back with a key: keep it in memory only, ask how to keep it, and save.
    function openRouterReturn(key) {
      var form = connForm(ctx, {
        title: 'Finish the OpenRouter connection',
        onDiscard: function () { form.reset(); form.el.remove(); orMsg.textContent = ''; },
        onSaved: function (saved) {
          form.el.remove();
          var box = callout('green', 'Connected', (saved.label || 'OpenRouter') + ' is saved and in use.');
          box.setAttribute('tabindex', '-1');
          orMsg.textContent = '';
          orMsg.appendChild(box);
          box.focus();
          ctx.refreshAll();
        },
      });
      orBody.insertBefore(form.el, orMsg);
      form.select('openrouter', null, key);
      orMsg.textContent = '';
      orMsg.appendChild(callout('green', 'Signed in', 'OpenRouter signed you in. Choose a model and how to keep the key, then save.'));
      form.title.scrollIntoView();
      form.title.focus();
    }
    return { sec: s, openRouterReturn: openRouterReturn, expand: function (which) { if (which === 'microsoft') ms.open(); else go.focus({ preventScroll: true }); } };
  }

  // ---------- team server AI ----------
  function slug(text, taken, fallback) {
    var base = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || fallback;
    var id = base;
    for (var n = 2; taken.indexOf(id) >= 0; n++) id = base + '-' + n;
    return id;
  }

  function providerDialog(state, existing, done) {
    var types = state.types.length ? state.types : Object.keys(PGX.providers.TYPES || {}).map(function (k) { return { id: k, label: PGX.providers.TYPES[k].label, base: PGX.providers.TYPES[k].defaultBase }; });
    var pre = nid('sp');
    var typeSel = h('select', { class: 'pgx-select', disabled: Boolean(existing) }, types.map(function (t) { return h('option', { value: t.id, selected: existing ? existing.type === t.id : t.id === 'openai' }, t.label); }));
    var label = h('input', { class: 'pgx-input', type: 'text', maxlength: '80', autocomplete: 'off', value: existing ? existing.label : '' });
    var base = h('input', { class: 'pgx-input', type: 'url', autocomplete: 'off', spellcheck: 'false', value: existing ? existing.baseUrl : '' });
    var dmodel = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', value: existing ? existing.defaultModel : '' });
    var models = h('textarea', { class: 'pgx-textarea', rows: '3', spellcheck: 'false' });
    models.value = existing ? (existing.models || []).join('\n') : '';
    var apiv = h('input', { class: 'pgx-input', type: 'text', autocomplete: 'off', spellcheck: 'false', value: existing ? existing.apiVersion : '' });
    var key = h('input', { class: 'pgx-input', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    var on = h('input', { type: 'checkbox', checked: existing ? existing.enabled !== false : true });
    var drop = h('input', { type: 'checkbox' });
    var fLabel = field(pre + '-l', 'Name', label, 'Shown to members in the connection menu.');
    var fBase = field(pre + '-b', 'Base address', base, '');
    var fKey = field(pre + '-k', 'API key', key, existing && existing.hasKey ? 'A key is saved. Leave this blank to keep it. If you change the address above, enter the key again: a saved key is only used with the address it was saved for.' : 'Stored encrypted on the server. It is never sent back to any browser.');
    var fApi = field(pre + '-a', 'API version (older Azure setups only)', apiv, 'Leave empty for the current v1 addresses.');
    var err = h('div', { 'aria-live': 'polite' });
    var touched = Boolean(existing);
    base.addEventListener('input', function () { touched = true; });
    function typeNow() { return types.filter(function (t) { return t.id === typeSel.value; })[0] || {}; }
    function sync() {
      var t = typeNow();
      if (!touched) base.value = t.base || '';
      fBase.querySelector('.pgx-help').textContent = t.base ? 'The usual address is ' + t.base + '.' : 'Enter the address of the service.';
      toggle(fApi, typeSel.value === 'azure-openai');
      toggle(fKey, !/^(ollama|lmstudio)$/.test(typeSel.value) || Boolean(existing && existing.hasKey));
    }
    typeSel.addEventListener('change', sync);
    base.addEventListener('input', function () { setError(base, fBase.err, ''); });
    sync();
    var save = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
      busy(save, function () {
        var u = base.value.trim();
        if (!/^https?:\/\/[^\s/]+/i.test(u)) { setError(base, fBase.err, 'Enter the address, starting with https:// (or http:// for a server on this network).'); base.focus(); return; }
        setError(base, fBase.err, '');
        var id = existing ? existing.id : slug(label.value, state.ids, typeSel.value);
        var body = { type: typeSel.value, label: label.value.trim() || typeNow().label || typeSel.value, baseUrl: u, defaultModel: dmodel.value.trim(), models: models.value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean), apiVersion: apiv.value.trim(), enabled: on.checked };
        if (key.value) body.key = key.value;
        else if (drop.checked) body.key = null;
        return core.put('api/admin/providers/' + encodeURIComponent(id), body).then(function () { key.value = ''; d.close(); done(); core.toast('Saved ' + body.label + '.', 'ok'); }, function (e) { err.textContent = ''; err.appendChild(callout('red', 'Could not save', msgOf(e))); });
      });
    } }, existing ? 'Save changes' : 'Add provider');
    var d = openDialog({
      title: existing ? 'Edit ' + existing.label : 'Add a server provider',
      body: h('div', { class: 'pgx-stack' }, field(pre + '-t', 'Type', typeSel), fLabel, fBase, field(pre + '-m', 'Default model', dmodel, 'Used when a member has not chosen one.'), field(pre + '-ms', 'Other models to offer (optional)', models, 'One model name per line.'), fApi, fKey,
        existing && existing.hasKey ? h('label', { class: 'pgx-check' }, drop, h('span', null, 'Remove the saved key')) : null,
        h('label', { class: 'pgx-check' }, on, h('span', null, 'Turn this provider on for members')), err),
      actions: [h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { d.close(); } }, 'Cancel'), save],
    });
  }

  function serverSection(ctx) {
    var s = section('server', 'Team server AI');
    var token = 0;
    function result(p) { return h('div', { 'aria-live': 'polite', class: 'pgx-conn-resultbox' }); }
    function admin(mine) {
      var state = { types: [], ids: [] };
      var list = h('div', { class: 'pgx-stack' }, h('p', { class: 'pgx-muted' }, 'Loading the providers…'));
      var add = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { providerDialog(state, null, function () { load(true); }); } }, 'Add a provider');
      s.body.appendChild(h('div', { class: 'pgx-stack' }, h('p', null, 'These AI providers are held on this server. Members use them without any key, and a key is never sent back to a browser.'), h('div', null, add), list));
      function card(p) {
        var out = result();
        var env = p.source === 'env';
        var t = (PGX.providers.TYPES || {})[p.type] || {};
        var test = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Test ' + p.label, onclick: function () {
          busy(test, function () {
            out.textContent = '';
            out.appendChild(callout('blue', '', 'Testing…'));
            return PGX.ai.test({ via: 'server', serverProviderId: p.id, type: p.type, baseUrl: p.baseUrl, model: p.defaultModel || (p.models || [])[0] || '', keyMode: 'none' }).then(function (r) {
              out.textContent = '';
              out.appendChild(callout(r && r.ok ? 'green' : 'red', r && r.ok ? 'It works' : 'It did not work', ((r && r.message) || '') + (r && r.ms ? ' (' + r.ms + ' ms)' : '')));
            });
          });
        } }, 'Test');
        var acts = [test];
        if (!env) {
          var edit = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Edit ' + p.label, onclick: function () { providerDialog(state, p, function () { load(true); }); } }, icon('edit', 14), 'Edit');
          var del = h('button', { type: 'button', class: 'btn btn--danger btn--sm', 'aria-label': 'Delete ' + p.label, onclick: function () {
            confirmDialog({ title: 'Delete ' + p.label + '?', text: 'Members will no longer be able to use it, and its saved key is deleted from the server. This cannot be undone.', confirmLabel: 'Delete', danger: true }).then(function (yes) {
              if (!yes) return;
              core.del('api/admin/providers/' + encodeURIComponent(p.id)).then(function () { core.toast('Deleted ' + p.label + '.', 'ok'); return load(true); }, function (e) { core.toast(msgOf(e), 'error'); });
            });
          } }, icon('trash', 14), 'Delete');
          acts.push(edit, del);
        }
        return h('li', { class: 'pgx-conn-item' }, h('div', { class: 'pgx-conn-item__main' }, h('div', { class: 'pgx-grow' },
          h('strong', null, p.label), ' ', h('span', { class: 'pgx-badge ' + (p.enabled === false ? 'pgx-badge--warn' : 'pgx-badge--ok') }, p.enabled === false ? 'Off' : 'On'),
          env ? [' ', h('span', { class: 'pgx-badge' }, 'Set by the server\u2019s environment, read-only')] : null,
          h('div', { class: 'pgx-muted pgx-small' }, (t.label || p.type) + ' \u00b7 ' + p.baseUrl + ' \u00b7 ' + (p.defaultModel ? 'default model ' + p.defaultModel : 'no default model') + ' \u00b7 ' + (p.hasKey ? 'A key is saved' : 'No key saved'))), h('div', { class: 'pgx-conn-item__acts' }, acts)), out);
      }
      function load(mutated) {
        return core.get('api/admin/providers').then(function (r) {
          if (mine !== token) return;
          state.types = r.types || [];
          state.ids = (r.providers || []).map(function (p) { return p.id; });
          list.textContent = '';
          list.appendChild((r.providers || []).length ? h('ul', { class: 'pgx-conn-items' }, r.providers.map(card)) : h('div', { class: 'pgx-empty' }, h('strong', null, 'No server providers yet'), 'Add one so members can use an AI without a key.'));
          if (mutated) {
            if (document.activeElement === document.body || !document.activeElement) add.focus();
            return core.refresh().then(function () { ctx.refreshSaved(); });
          }
        }, function (e) {
          list.textContent = '';
          list.appendChild(callout('red', 'Could not load the providers', msgOf(e)));
        });
      }
      load(false);
    }
    function member(mine) {
      return PGX.ai.listServer().then(function (items) {
        if (mine !== token) return;
        if (!items.length) { s.body.appendChild(h('p', null, 'No AI is set up on this server yet. An administrator can add one here.')); return; }
        s.body.appendChild(h('div', { class: 'pgx-stack' }, h('p', null, 'You can use these AI providers without any key. Choose one under Saved connections.'),
          h('ul', { class: 'pgx-conn-items' }, items.map(function (c) { return h('li', { class: 'pgx-conn-item' }, h('div', { class: 'pgx-conn-item__main' }, h('div', { class: 'pgx-grow' }, h('strong', null, c.label), h('div', { class: 'pgx-muted pgx-small' }, ((PGX.providers.TYPES || {})[c.type] || {}).label + (c.model ? ' \u00b7 ' + c.model : '')))));
          }))));
      });
    }
    function render() {
      var info = core.info;
      var mine = ++token;
      toggle(s.el, Boolean(info));
      s.body.textContent = '';
      if (!info) return;
      if (info.auth.role === 'admin') admin(mine);
      else if (info.auth.role === 'member') member(mine);
      else s.body.appendChild(h('p', null, 'Sign in to use the AI keys held on this server. An administrator sets them up, so you do not paste anything. ', h('a', { href: '#signin' }, 'Go to sign-in'), '.'));
    }
    return { sec: s, render: render };
  }

  // ---------- saved connections ----------
  // Tests through PGX.ai so the saved key is read the normal way; keeps conn.api (the xAI quick pick needs it).
  function testConn(conn) {
    if (conn.via === 'server') return PGX.ai.test(conn);
    return PGX.ai.resolve(conn).then(function (c) { if (conn.api) c.api = conn.api; return PGX.providers.test(c, {}); }, function (e) { return { ok: false, message: msgOf(e), code: e && e.code }; });
  }

  function savedSection(ctx) {
    var s = section('saved', 'Saved connections');
    var token = 0;
    var refocus = '';
    function vaultButton(locked) {
      var b = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'data-vault': '', onclick: function () {
        refocus = '[data-vault]';
        if (locked) unlockDialog(function () { return s.body.querySelector('[data-vault]'); }).then(function (ok) { if (ok) core.toast('Keys unlocked for this visit.', 'ok'); });
        else PGX.ai.lock();
      } }, icon(locked ? 'unlock' : 'lock', 14), locked ? 'Unlock keys' : 'Lock keys now');
      return b;
    }
    function item(conn, activeId, group) {
      var t = (PGX.providers.TYPES || {})[conn.type] || {};
      var radio = h('input', { type: 'radio', name: group, value: conn.id, checked: conn.id === activeId, onchange: function () {
        PGX.ai.setActive(conn).then(function () { core.toast('Now using ' + conn.label + '.', 'ok'); });
      } });
      if (conn.via === 'builtin' || conn.via === 'passages') {
        return h('li', { class: 'pgx-conn-item' }, h('label', { class: 'pgx-conn-radio' }, radio, h('strong', null, conn.label)),
          h('p', { class: 'pgx-muted pgx-small' }, conn.via === 'builtin'
            ? 'Qwen2.5 runs on this device. The first question loads 398 MB from this Oracle. No provider, API key or sign-in.'
            : 'Find and read matching passages without loading a model.'));
      }
      var out = h('div', { class: 'pgx-conn-resultbox', 'aria-live': 'polite' });
      var keyLine = h('div', { class: 'pgx-conn-keyline pgx-small pgx-muted' }, 'Checking the key…');
      keyState(conn).then(function (st) {
        keyLine.textContent = '';
        var bad = st === 'missing' || st === 'locked' || st === 'sign-in-needed';
        keyLine.className = 'pgx-conn-keyline pgx-small ' + (bad ? 'pgx-conn-warn' : 'pgx-muted');
        keyLine.appendChild(icon(bad ? 'alert' : 'key', 14));
        keyLine.appendChild(document.createTextNode(' ' + keyText(conn, st)));
      });
      var test = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Test ' + conn.label, onclick: function () {
        busy(test, function () {
          out.textContent = '';
          out.appendChild(callout('blue', '', 'Testing…'));
          return testConn(conn).then(function (r) {
            out.textContent = '';
            out.appendChild(callout(r && r.ok ? 'green' : 'red', r && r.ok ? 'It works' : 'It did not work', ((r && r.message) || 'There was no answer.') + (r && r.ms ? ' (' + r.ms + ' ms)' : '')));
            if (r && !r.ok && r.code === 'locked') {
              var u = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { unlockDialog(u); } }, icon('unlock', 14), 'Unlock keys');
              out.appendChild(u);
            }
          });
        });
      } }, 'Test');
      var acts = [test];
      if (conn.via !== 'server') {
        acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Edit ' + conn.label, onclick: function () { ctx.byo.edit(conn); } }, icon('edit', 14), 'Edit'));
        if (conn.keyMode === 'oauth' && conn.oauth && !PGX.oauth.signedIn(conn)) {
          acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Sign in again for ' + conn.label, onclick: function () {
            PGX.oauth.startEntra({ connId: conn.id, tenant: conn.oauth.tenant, clientId: conn.oauth.clientId, scope: conn.oauth.scope }).catch(function (e) { core.toast(msgOf(e), 'error'); });
          } }, 'Sign in again'));
        }
        var rm = h('button', { type: 'button', class: 'btn btn--danger btn--sm', 'aria-label': 'Remove ' + conn.label, onclick: function () {
          confirmDialog({ title: 'Remove ' + conn.label + '?', text: 'This deletes the connection and its saved key from this browser. You can add it again later.', confirmLabel: 'Remove', danger: true }).then(function (yes) {
            if (!yes) return;
            PGX.ai.remove(conn.id).then(function () { core.toast('Removed ' + conn.label + '.', 'ok'); refocus = 'h2'; return ctx.refreshAll(); }, function (e) { core.toast(msgOf(e), 'error'); });
          });
        } }, icon('trash', 14), 'Remove');
        acts.push(rm);
      }
      // A server provider has no Edit: the person picks among the models the administrator offers.
      var modelPick = null;
      if (conn.via === 'server' && (conn.models || []).length) {
        var names = conn.models.slice();
        if (conn.model && names.indexOf(conn.model) < 0) names.unshift(conn.model);
        modelPick = h('label', { class: 'pgx-conn-modelpick pgx-small' }, 'Model ', h('select', { class: 'pgx-select', 'aria-label': 'Model for ' + conn.label, onchange: function (e) {
          var value = e.target.value;
          PGX.ai.setModel(conn, value).then(function () {
            var cur = core.settings.get('ai.active', null);
            return cur && cur.id === conn.id ? PGX.ai.setActive(conn) : null;
          }).then(function () { core.toast('The model for ' + conn.label + ' is now ' + value + '.', 'ok'); });
        } }, names.map(function (n) { return h('option', { value: n, selected: n === conn.model }, n); })));
      }
      return h('li', { class: 'pgx-conn-item' }, h('div', { class: 'pgx-conn-item__main' },
        h('div', { class: 'pgx-grow' }, h('label', { class: 'pgx-conn-radio' }, radio, h('span', null, h('strong', null, conn.label), conn.id === activeId ? [' ', h('span', { class: 'pgx-badge pgx-badge--ok' }, 'In use')] : null)),
          h('div', { class: 'pgx-muted pgx-small pgx-conn-meta' }, (t.label || conn.type) + ' \u00b7 ' + (conn.model || 'no model chosen yet') + ' \u00b7 ' + (conn.via === 'server' ? 'through this Oracle server' : 'directly from this browser')), modelPick, keyLine),
        h('div', { class: 'pgx-conn-item__acts' }, acts)), out);
    }
    function render() {
      var mine = ++token;
      return Promise.all([PGX.ai.list().catch(function () { return []; }), PGX.ai.status().catch(function () { return { state: 'none' }; }), PGX.ai.hasVault().catch(function () { return false; })]).then(function (r) {
        if (mine !== token) return;
        var list = r[0];
        var activeId = r[1].conn && r[1].conn.id;
        s.body.textContent = '';
        if (r[2]) s.body.appendChild(h('div', { class: 'pgx-conn-vault' }, icon(PGX.ai.locked ? 'lock' : 'unlock', 18), h('span', { class: 'pgx-grow' }, PGX.ai.locked ? 'Your passphrase-locked keys are locked. Unlock them to use those connections.' : 'Your passphrase-locked keys are unlocked for this visit.'), vaultButton(PGX.ai.locked)));
        if (!list.length) {
          s.body.appendChild(h('div', { class: 'pgx-empty' }, h('strong', null, 'No connections saved yet'), 'Pick a way above to add one. It shows up here.'));
        } else {
          var group = nid('active');
          s.body.appendChild(h('fieldset', { class: 'pgx-conn-savedset' }, h('legend', { class: 'pgx-sr' }, 'Which connection should the chat use?'), h('ul', { class: 'pgx-conn-items' }, list.map(function (c) { return item(c, activeId, group); }))));
        }
        if (refocus) { var t = refocus === 'h2' ? s.head : s.body.querySelector(refocus); if (t) t.focus(); refocus = ''; }
      });
    }
    return { sec: s, render: render };
  }

  // ---------- what does not work ----------
  var LIMITS = [
    { who: 'ChatGPT', text: 'OpenAI\'s \'Sign in with ChatGPT\' is limited to open-source tools that run on your own computer, so a website cannot offer it. Use an API key, or Azure OpenAI with Microsoft sign-in.', href: 'https://developers.openai.com/siwc/token-sharing-open-source.md', link: 'OpenAI documentation' },
    { who: 'Claude', text: 'Anthropic does not permit other apps to offer Claude.ai login or to use Free, Pro, Max or Ultra plan credentials for their users. Use an API key from the Claude Console.', href: 'https://code.claude.com/docs/en/legal-and-compliance.md', link: 'Anthropic documentation' },
    { who: 'Gemini', text: 'Google documents API keys (from Google AI Studio) and a Google Cloud sign-in, but no way to use a Gemini app plan, and its Gemini CLI terms bar third-party use of its sign-in. Use an API key.', href: 'https://aistudio.google.com/docs/api-key.md', link: 'Google documentation' },
  ];
  function limitsSection() {
    var s = section('limits', 'What does not work');
    s.body.appendChild(h('div', { class: 'callout callout--orange pgx-conn-limits' },
      h('p', null, h('span', { class: 'callout__label' }, 'Checked 2 Dec 2026'), ' A chat subscription is not a login for other apps. These statements come from each company\u2019s own documents.'),
      h('ul', { class: 'pgx-conn-list' }, LIMITS.map(function (l) { return h('li', null, h('strong', null, l.who + ':'), ' ' + l.text + ' ', ext(l.href, l.link)); })),
      h('p', null, h('a', { href: core.root + 'ai/connect-your-ai.html' }, 'Read the details'), ' for every provider, including the ones that do work.')));
    return { sec: s };
  }

  // ---------- the page ----------
  function build(page, ret) {
    var ctx = {};
    var status = statusSection(ctx);
    var ways = chooser(ctx);
    var signin = signinSection(ctx);
    var byo = byoSection(ctx);
    var oauth = oauthSection(ctx);
    var server = serverSection(ctx);
    var saved = savedSection(ctx);
    var limits = limitsSection();
    var live = h('div', { class: 'pgx-conn-return', 'aria-live': 'polite' });
    ctx.byo = byo;
    ctx.refreshSaved = function () { return saved.render(); };
    ctx.refreshAll = function () { ways.render(); signin.render(); server.render(); return Promise.all([status.render(), saved.render()]); };
    ctx.pick = function (to, what) {
      if (what === 'ollama') byo.select('ollama');
      else if (what === 'openrouter' || what === 'microsoft') oauth.expand(what);
    };
    page.textContent = '';
    page.appendChild(live);
    [status, ways, signin, byo, oauth, server, saved, limits].forEach(function (x) { page.appendChild(x.sec.el); });
    ctx.refreshAll();
    document.addEventListener('pgx:status', core.debounce(function () { status.render(); saved.render(); }, 30));

    if (ret.e) live.appendChild(callout('red', 'The sign-in did not finish', msgOf(ret.e)));
    else if (ret.r && ret.r.kind === 'openrouter') {
      var k = ret.r.key;
      ret.r = null;
      oauth.openRouterReturn(k);
    } else if (ret.r && ret.r.kind === 'entra') {
      PGX.ai.listBrowser().then(function (list) {
        var c = list.filter(function (x) { return x.id === ret.r.connId; })[0];
        if (!c) { live.appendChild(callout('red', 'The sign-in did not finish', 'The connection for this sign-in was not found. Start the Microsoft sign-in again.')); return; }
        return PGX.ai.setActive(c).then(function () {
          live.appendChild(callout('green', 'Signed in', 'Microsoft sign-in worked. ' + c.label + ' is ready and in use. It lasts until you close this tab, and for single-page apps up to 24 hours.'));
          ctx.refreshAll();
        });
      });
    } else if (location.hash.length > 1) {
      var target = null;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { target = null; }
      if (target) { target.scrollIntoView(); if (target.focus) target.focus({ preventScroll: true }); }
    }
  }

  PGX.pages.connect = {
    mount: function (el) {
      var returned;
      try { returned = PGX.oauth.handleReturn(); } catch (e) { returned = Promise.reject(e); }
      var settled = Promise.resolve(returned).then(function (r) { return { r: r }; }, function (e) { return { e: e }; });
      el.textContent = '';
      var page = h('div', { class: 'pgx-conn' }, h('p', { class: 'pgx-muted' }, 'Checking this Oracle…'));
      el.appendChild(page);
      return Promise.all([core.ready(), settled]).then(function (res) { build(page, res[1]); });
    },
  };
})(window);
