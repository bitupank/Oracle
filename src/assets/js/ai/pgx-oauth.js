/* PGX.oauth: browser sign-in flows that produce an AI credential.
   - OpenRouter: authorization code + PKCE; the result is an API key created for this site (no app registration needed).
   - Microsoft Entra: authorization code + PKCE as a single-page app, for Azure OpenAI. Needs an app registration in your tenant
     with a redirect URI of type "Single-page application" set to this site's Connect page. Not tested against a live tenant.
   Neither works from file:// pages. Requires PGX.core. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var PENDING = 'pgx.oauth.pending.';
  var TOKEN = 'pgx.oauth.token.';
  var REFRESH = 'pgx.oauth.refresh.';
  var enc = new TextEncoder();

  function b64url(bytes) {
    var s = '';
    new Uint8Array(bytes).forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function random(n) { return b64url(root.crypto.getRandomValues(new Uint8Array(n))); }
  function challenge(verifier) { return root.crypto.subtle.digest('SHA-256', enc.encode(verifier)).then(b64url); }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  function callbackUrl() { return new URL(core.root + 'ai/connect.html', root.location.href).href; }
  function hostname() { return root.location.hostname; }

  function support(kind) {
    if (root.location.protocol === 'file:') return { ok: false, reason: 'Sign-in with a provider needs the Oracle to be served over http or https, not opened as a file. Run the Oracle server (node server/index.mjs) or host it.' };
    if (!root.crypto || !root.crypto.subtle) return { ok: false, reason: 'This page is not in a secure context, so the browser blocks the encryption sign-in needs. Use https or localhost.' };
    var h = hostname();
    var isHttps = root.location.protocol === 'https:';
    if (kind === 'openrouter' && !isHttps && h !== 'localhost') return { ok: false, reason: 'OpenRouter only sends people back to an https address or to http://localhost. Open the Oracle at http://localhost:' + (root.location.port || '80') + ' instead of ' + h + '.' };
    if (kind === 'entra' && !isHttps && h !== 'localhost') return { ok: false, reason: 'Microsoft only accepts https or http://localhost redirect addresses. Open the Oracle at http://localhost:' + (root.location.port || '80') + ' or host it on https.' };
    return { ok: true };
  }

  function savePending(state, data) { root.sessionStorage.setItem(PENDING + state, JSON.stringify(Object.assign({ at: Date.now() }, data))); }
  function takePending(state) {
    var raw = root.sessionStorage.getItem(PENDING + state);
    if (raw) root.sessionStorage.removeItem(PENDING + state);
    try { var p = JSON.parse(raw); return p && Date.now() - p.at < 15 * 60 * 1000 ? p : null; } catch (e) { return null; }
  }

  var oauth = {
    support: support,
    callbackUrl: callbackUrl,

    startOpenRouter: function () {
      var s = support('openrouter');
      if (!s.ok) return Promise.reject(fail('unsupported', s.reason));
      var verifier = random(48);
      var state = 'or.' + random(12);
      return challenge(verifier).then(function (ch) {
        savePending(state, { kind: 'openrouter', verifier: verifier, returnTo: root.location.href.split('#')[0].split('?')[0] });
        var u = 'https://openrouter.ai/auth?callback_url=' + encodeURIComponent(callbackUrl()) + '&code_challenge=' + ch + '&code_challenge_method=S256&state=' + encodeURIComponent(state) + '&key_label=' + encodeURIComponent('PropertyGuru Oracle');
        root.location.assign(u);
      });
    },

    // cfg: { connId, tenant, clientId, scope? }
    startEntra: function (cfg) {
      var s = support('entra');
      if (!s.ok) return Promise.reject(fail('unsupported', s.reason));
      if (!cfg.tenant || !cfg.clientId) return Promise.reject(fail('config', 'Enter the tenant ID and the application (client) ID first.'));
      var verifier = random(48);
      var state = 'ms.' + random(12);
      var scope = (cfg.scope || 'https://cognitiveservices.azure.com/.default') + ' offline_access';
      return challenge(verifier).then(function (ch) {
        savePending(state, { kind: 'entra', verifier: verifier, connId: cfg.connId, tenant: cfg.tenant, clientId: cfg.clientId, scope: scope, returnTo: root.location.href.split('#')[0].split('?')[0] });
        var u = 'https://login.microsoftonline.com/' + encodeURIComponent(cfg.tenant) + '/oauth2/v2.0/authorize?client_id=' + encodeURIComponent(cfg.clientId) + '&response_type=code&redirect_uri=' + encodeURIComponent(callbackUrl()) + '&response_mode=query&scope=' + encodeURIComponent(scope) + '&state=' + encodeURIComponent(state) + '&code_challenge=' + ch + '&code_challenge_method=S256';
        root.location.assign(u);
      });
    },

    // Call when the Connect page loads. Resolves null when this is not a sign-in return.
    handleReturn: function () {
      var q = new URLSearchParams(root.location.search);
      var state = q.get('state');
      if (!state || !/^(or|ms)\./.test(state) || !(q.get('code') || q.get('error'))) return Promise.resolve(null);
      var clean = function () {
        // Remove only the sign-in parameters; keep anything else on the address.
        var rest = new URLSearchParams(root.location.search);
        ['code', 'state', 'error', 'error_description', 'session_state', 'iss'].forEach(function (k) { rest.delete(k); });
        var qs = rest.toString();
        root.history.replaceState(null, '', root.location.pathname + (qs ? '?' + qs : '') + root.location.hash);
      };
      var pending = takePending(state);
      if (q.get('error')) {
        clean();
        return Promise.reject(fail('denied', 'Sign-in was cancelled or refused' + (q.get('error_description') ? ': ' + q.get('error_description') : '.')));
      }
      if (!pending) { clean(); return Promise.reject(fail('state', 'This sign-in link expired or was not started here. Start again.')); }
      var code = q.get('code');
      clean();
      if (pending.kind === 'openrouter') {
        return fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: code, code_verifier: pending.verifier, code_challenge_method: 'S256' }) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.key) throw fail('exchange', (j.error && j.error.message) || 'OpenRouter did not return a key. Start the sign-in again.'); return { kind: 'openrouter', key: j.key }; }); }, function () { throw fail('network', 'Could not reach OpenRouter. Check your connection and try again.'); });
      }
      var body = new URLSearchParams({ client_id: pending.clientId, grant_type: 'authorization_code', code: code, redirect_uri: callbackUrl(), code_verifier: pending.verifier, scope: pending.scope });
      return fetch('https://login.microsoftonline.com/' + encodeURIComponent(pending.tenant) + '/oauth2/v2.0/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.access_token) throw fail('exchange', 'Microsoft did not accept the sign-in' + (j.error_description ? ': ' + String(j.error_description).split('\r')[0] : '.') + ' Check that the redirect address is registered as a Single-page application and matches exactly: ' + callbackUrl());
          oauth.keep(pending.connId, j, pending);
          return { kind: 'entra', connId: pending.connId, ok: true };
        }); }, function () { throw fail('network', 'Could not reach Microsoft sign-in. If this keeps happening, the redirect address may not be registered as a Single-page application.'); });
    },

    keep: function (connId, tok, pending) {
      root.sessionStorage.setItem(TOKEN + connId, JSON.stringify({ at: tok.access_token, exp: Date.now() + (Number(tok.expires_in) || 3600) * 1000 - 60000 }));
      if (tok.refresh_token) root.sessionStorage.setItem(REFRESH + connId, JSON.stringify({ rt: tok.refresh_token, tenant: pending.tenant, clientId: pending.clientId, scope: pending.scope }));
    },

    // Current Microsoft access token for a connection, refreshing it quietly when possible.
    getToken: function (conn) {
      var id = conn.id;
      var cur = null;
      try { cur = JSON.parse(root.sessionStorage.getItem(TOKEN + id) || 'null'); } catch (e) { /* ignore */ }
      if (cur && cur.exp > Date.now()) return Promise.resolve(cur.at);
      var r = null;
      try { r = JSON.parse(root.sessionStorage.getItem(REFRESH + id) || 'null'); } catch (e) { /* ignore */ }
      if (!r) return Promise.reject(fail('signin_required', 'Your Microsoft sign-in has ended. Sign in again on the Connect page.'));
      var body = new URLSearchParams({ client_id: r.clientId, grant_type: 'refresh_token', refresh_token: r.rt, scope: r.scope });
      return fetch('https://login.microsoftonline.com/' + encodeURIComponent(r.tenant) + '/oauth2/v2.0/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body })
        .then(function (resp) { return resp.json().catch(function () { return {}; }).then(function (j) {
          if (!resp.ok || !j.access_token) { root.sessionStorage.removeItem(REFRESH + id); throw fail('signin_required', 'Your Microsoft sign-in has ended (single-page app sign-ins last up to 24 hours). Sign in again on the Connect page.'); }
          oauth.keep(id, j, r);
          return j.access_token;
        }); }, function () { throw fail('network', 'Could not reach Microsoft sign-in to renew your session.'); });
    },
    signedIn: function (conn) { return Boolean(root.sessionStorage.getItem(TOKEN + conn.id) || root.sessionStorage.getItem(REFRESH + conn.id)); },
    signOut: function (conn) { root.sessionStorage.removeItem(TOKEN + conn.id); root.sessionStorage.removeItem(REFRESH + conn.id); },
  };
  PGX.oauth = oauth;
})(typeof window !== 'undefined' ? window : globalThis);
