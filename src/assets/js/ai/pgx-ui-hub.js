/* PGX.pages.hub: the "check your setup" panel on the AI & knowledge page. Read-only; links to where each thing is fixed. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var h = core.h;
  PGX.pages = PGX.pages || {};

  function row(state, title, detail, action) {
    return h('li', { class: 'pgx-setup__row' },
      h('span', { class: 'ai-dot pgx-dot--' + state, 'aria-hidden': 'true' }),
      h('div', { class: 'pgx-grow' }, h('strong', null, title), h('span', { class: 'pgx-muted' }, ' ' + detail)),
      action ? h('a', { class: 'btn btn--ghost btn--sm', href: core.root + action.href }, action.label) : null,
      h('span', { class: 'pgx-sr' }, state === 'ready' ? 'Good' : state === 'warn' ? 'Optional or needs attention' : 'Not set up'));
  }

  function radarInfo(info) {
    if (info && info.features && info.features.radar) {
      return core.get('api/radar/items?limit=1').then(function (r) {
        var s = r.status || {};
        return { live: true, at: s.lastRefreshAt || s.lastFetchedAt || null, count: s.items };
      }).catch(function () { return { live: true, at: null }; });
    }
    return core.radarSnapshot().then(function (j) {
      return { live: false, at: j && j.generatedAt, count: j && j.items ? j.items.length : 0 };
    }).catch(function () { return { live: false, at: null, count: 0 }; });
  }

  PGX.pages.hub = {
    mount: function (el) {
      el.textContent = '';
      var card = h('section', { class: 'pgx-card pgx-setup', 'aria-labelledby': 'pgx-setup-h' }, h('h2', { id: 'pgx-setup-h' }, 'Your setup'), h('p', { class: 'pgx-muted' }, 'Checking…'));
      el.appendChild(card);
      return core.ready().then(function (c) {
        var info = c.info;
        return Promise.all([
          PGX.ai.status().catch(function () { return { state: 'none' }; }),
          PGX.kb.listLocal().catch(function () { return []; }),
          PGX.kb.sharedAvailable().then(function (ok) { return ok ? PGX.kb.listShared() : null; }).catch(function () { return null; }),
          PGX.store.estimate(),
          radarInfo(info),
        ]).then(function (r) {
          var ai = r[0]; var local = r[1]; var shared = r[2]; var est = r[3]; var radar = r[4];
          var rows = [];
          rows.push(info
            ? row('ready', 'Oracle server', 'Running (version ' + info.version + '). Link fetching, refresh, radar and relays are available.')
            : row('warn', 'Oracle server', 'Not running, so you are using the plain files. Everything still works; link fetching and live radar need the server.', { href: 'ai/run-offline-or-host.html', label: 'How to run it' }));
          if (info) {
            var who = info.auth.user ? 'Signed in as ' + (info.auth.user.name || info.auth.user.email) + ' (' + info.auth.role + ').' : info.auth.role === 'admin' ? 'This computer is the admin (no sign-in needed).' : 'Not signed in. Sign in to use the server’s AI keys and shared knowledge.';
            rows.push(row(info.auth.role === 'anonymous' ? 'warn' : 'ready', 'Sign-in', who, info.auth.role === 'anonymous' ? { href: 'ai/connect.html#signin', label: 'Sign in' } : null));
          }
          rows.push(ai.state === 'ready'
            ? row('ready', 'AI connection', ai.label + (ai.detail ? ' (' + ai.detail + ')' : '') + '.', { href: 'ai/connect.html', label: 'Change' })
            : ai.state === 'locked'
              ? row('warn', 'AI connection', 'Your saved key is locked. Enter your passphrase to use it.', { href: 'ai/connect.html', label: 'Unlock' })
              : ai.conn && ai.conn.via === 'passages' ? row('ready', 'Search only', ai.detail, { href: 'ai/connect.html', label: 'Change' })
              : row('bad', 'AI connection', 'None yet. The chat still lists the best passages; connect an AI for written answers.', { href: 'ai/connect.html', label: 'Connect an AI' }));
          rows.push(row(local.length ? 'ready' : 'warn', 'Your knowledge (this browser)', local.length + (local.length === 1 ? ' source' : ' sources') + '.', { href: 'ai/knowledge.html', label: 'Manage' }));
          if (shared) {
            var bad = shared.filter(function (s) { return s.status === 'error' || s.status === 'blocked'; }).length;
            rows.push(row(bad ? 'warn' : 'ready', 'Shared knowledge (server)', shared.length + (shared.length === 1 ? ' source' : ' sources') + (bad ? ', ' + bad + ' need attention.' : '.'), { href: 'ai/knowledge.html', label: 'Manage' }));
          }
          rows.push(row(radar.at ? 'ready' : 'warn', 'Radar', (radar.live ? 'Live. ' : 'Snapshot. ') + (radar.at ? 'Last update ' + core.timeAgo(radar.at) + (radar.count ? ', ' + radar.count + ' items.' : '.') : 'No items collected yet.'), { href: 'radar/index.html', label: 'Open' }));
          rows.push(row(PGX.store.persistent ? 'ready' : 'bad', 'Browser storage', PGX.store.persistent ? 'Available' + (est && est.quota ? ' (' + core.fmtBytes(est.usage) + ' used of about ' + core.fmtBytes(est.quota) + ').' : '.') : 'Blocked by the browser, so your knowledge and chats last only until you close this tab.'));
          rows.push(row(core.isSecure ? 'ready' : 'warn', 'Secure connection', core.isSecure ? 'Yes. Copy buttons, sign-in with providers and encryption are available.' : 'This page is not on https or localhost, so some browser features (clipboard, passphrase encryption, sign-in with providers) are limited.'));
          card.textContent = '';
          card.appendChild(h('h2', { id: 'pgx-setup-h' }, 'Your setup'));
          card.appendChild(h('ul', { class: 'pgx-setup__list' }, rows));
        });
      });
    },
  };
})(window);
