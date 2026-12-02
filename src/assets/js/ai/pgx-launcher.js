/* PGX launcher: the only AI script loaded on every page (about 3 KB).
   Wires the header "AI chat" button and the Alt+A shortcut, shows connection status, and loads the chat only when asked. */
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
      var local = !a && document.documentElement.hasAttribute('data-local-ai') && /^https?:$/.test(location.protocol) && typeof Worker === 'function' && typeof WebAssembly === 'object' && typeof TransformStream === 'function' && !!window.crypto?.subtle;
      b.setAttribute('data-state', local || (a && a.via !== 'passages') ? 'ready' : 'none');
      var dot = b.querySelector('[data-pgx-status]');
      if (dot) dot.title = local ? 'Built-in AI runs on this device.' : a && a.via === 'passages' ? 'Search only' : a ? 'AI connected: ' + (a.label || 'your AI') : 'The chat searches the Oracle.';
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
      // Close the search overlay first so the chat is not hidden behind it.
      if (document.querySelector('.oracle-overlay.is-open')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      open({ ask: ask.getAttribute('data-pgx-ask'), trigger: ask });
    }
  });

  // Alt+A, not a bare letter key: single-character shortcuts must be avoidable (WCAG 2.1.4) and would fire while someone reads with a screen reader.
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !e.altKey) return;
    if (e.code !== 'KeyA') return;
    if (document.querySelector('.oracle-overlay.is-open')) return;
    e.preventDefault();
    open({ trigger: document.querySelector('[data-pgx-open]') });
  });

  root.addEventListener('storage', paintStatus);
  document.addEventListener('pgx:status', paintStatus);
  paintStatus();

  // If the drawer was open on the previous page of this tab, bring it back (never on the full chat page).
  (function restore() {
    var wasOpen = false;
    try { wasOpen = root.sessionStorage.getItem('pgx.chat.drawer') === '1'; } catch (e) { /* private mode */ }
    if (!wasOpen || (document.body && document.body.classList.contains('pgx-page--chat'))) return;
    ensure().then(function (chat) { if (chat && chat.restoreDrawer) chat.restoreDrawer(); }).catch(function () { /* the button still works */ });
  })();

  root.PGXLauncher = { open: open, ask: function (q) { open({ ask: q }); }, paintStatus: paintStatus };
})(window);
