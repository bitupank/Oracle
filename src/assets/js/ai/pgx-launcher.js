/* PGX launcher: the only AI script loaded on every page (about 3 KB).
   Wires the header "AI chat" button and the A shortcut, shows connection status, and loads the chat only when asked. */
(function (root) {
  'use strict';
  var ROOT = root.PG_ROOT || '';
  var loading = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function ensure() {
    if (loading) return loading;
    loading = (root.PGX && root.PGX.core ? Promise.resolve() : loadScript(ROOT + 'assets/js/ai/pgx-core.js'))
      .then(function () { return root.PGX.core.load(['chat']); })
      .then(function () { return root.PGX.chat; })
      .catch(function (e) { loading = null; throw e; });
    return loading;
  }

  function active() {
    try { return (JSON.parse(root.localStorage.getItem('pgx.settings') || '{}') || {})['ai.active'] || null; } catch (e) { return null; }
  }

  function paintStatus() {
    var a = active();
    document.querySelectorAll('[data-pgx-open]').forEach(function (b) {
      b.setAttribute('data-state', a ? 'ready' : 'none');
      var dot = b.querySelector('[data-pgx-status]');
      if (dot) dot.title = a ? 'AI connected: ' + (a.label || 'your AI') : 'No AI connected yet. The chat still searches the Oracle.';
    });
  }

  function open(opts) {
    ensure().then(function (chat) { chat.openDrawer(opts || {}); }).catch(function (e) {
      var msg = (e && e.message) || 'The AI chat could not load.';
      var n = document.createElement('div');
      n.className = 'pgx-toasts';
      n.setAttribute('role', 'alert');
      n.innerHTML = '<div class="pgx-toast pgx-toast--error"></div>';
      n.firstChild.textContent = msg;
      document.body.appendChild(n);
      setTimeout(function () { n.remove(); }, 6000);
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-pgx-open]');
    if (t) {
      e.preventDefault();
      open({ trigger: t });
      return;
    }
    var ask = e.target.closest && e.target.closest('[data-pgx-ask]');
    if (ask) {
      e.preventDefault();
      open({ ask: ask.getAttribute('data-pgx-ask'), trigger: ask });
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var el = document.activeElement;
    var typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    if (!typing && (e.key === 'a' || e.key === 'A') && !document.querySelector('.oracle-overlay.is-open')) {
      e.preventDefault();
      open({ trigger: document.querySelector('[data-pgx-open]') });
    }
  });

  root.addEventListener('storage', paintStatus);
  document.addEventListener('pgx:status', paintStatus);
  paintStatus();

  root.PGXLauncher = { open: open, ask: function (q) { open({ ask: q }); }, paintStatus: paintStatus };
})(window);
