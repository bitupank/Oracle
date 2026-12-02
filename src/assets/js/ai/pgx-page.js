/* PGX page bootstrap: mounts the interactive app for pages that carry <div data-pgx-page="name">.
   Pages: chat, connect, knowledge, reports, radar, radar-sources, radar-briefs, plug-in, hub. */
(function (root) {
  'use strict';
  var MAP = {
    chat: ['chat'],
    connect: ['ui-connect'],
    knowledge: ['ui-knowledge'],
    reports: ['ui-reports'],
    radar: ['ui-radar'],
    'radar-sources': ['ui-radar'],
    'radar-briefs': ['ui-radar'],
    'plug-in': ['ui-plugin'],
    hub: ['ui-hub'],
  };

  function fail(el, e) {
    el.textContent = '';
    var p = document.createElement('p');
    p.className = 'callout callout--red';
    p.setAttribute('role', 'alert');
    p.textContent = (e && e.message) || 'This page could not start.';
    el.appendChild(p);
  }

  function start() {
    var el = document.querySelector('[data-pgx-page]');
    if (!el) return;
    var name = el.getAttribute('data-pgx-page');
    var mods = MAP[name];
    if (!mods || !root.PGX || !root.PGX.core) return;
    root.PGX.core.load(mods).then(function () {
      var page = root.PGX.pages && root.PGX.pages[name];
      if (!page) throw new Error('The "' + name + '" page code did not register itself.');
      el.removeAttribute('aria-busy');
      return page.mount(el, { name: name });
    }).catch(function (e) { fail(el, e); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
