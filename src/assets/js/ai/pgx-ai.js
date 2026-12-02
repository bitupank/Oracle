/* PGX.ai: the AI connections a person has set up, and the one currently in use.
   A connection is { id, type, label, baseUrl, model, via: 'browser' | 'server', keyMode, ... } and never contains the secret itself.
   Secrets live in one of: sessionStorage (until the tab closes), IndexedDB (this device), IndexedDB encrypted with a passphrase,
   an OAuth token (PGX.oauth), or on the server (via: 'server'). Requires PGX.core, PGX.store, PGX.providers. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var store = PGX.store;
  var SESSION_PREFIX = 'pgx.key.';
  var cryptoKey = null;
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var packaged = document.documentElement.hasAttribute('data-local-ai');
  var local = { id: 'oracle:on-device', via: 'builtin', type: 'builtin', label: 'Built-in AI', model: 'Qwen2.5-0.5B-Instruct', keyMode: 'none' };
  var passages = { id: 'oracle:search', via: 'passages', type: 'passages', label: 'Search only', model: '', keyMode: 'none' };
  var canRun = packaged && /^https?:$/.test(root.location.protocol) && typeof root.Worker === 'function' && typeof root.WebAssembly === 'object' && typeof root.TransformStream === 'function' && !!root.crypto?.subtle;

  function providers() {
    if (!PGX.providers) throw new Error('The AI provider code has not loaded yet.');
    return PGX.providers;
  }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  function b64(bytes) { var s = ''; bytes.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); }
  function unb64(s) { var bin = atob(s); var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

  // ---------- passphrase encryption (WebCrypto, nothing leaves the browser) ----------
  function deriveKey(passphrase, salt) {
    return root.crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return root.crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function encryptText(key, text) {
    var iv = root.crypto.getRandomValues(new Uint8Array(12));
    return root.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(text)).then(function (ct) { return { iv: b64(iv), ct: b64(new Uint8Array(ct)) }; });
  }
  function decryptText(key, box) {
    return root.crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)).then(function (pt) { return dec.decode(pt); });
  }

  var ai = {
    get locked() { return !cryptoKey; },
    types: function () { return providers().TYPES; },

    // ----- passphrase vault -----
    hasVault: function () { return store.kv.get('vault', null).then(function (v) { return Boolean(v); }); },
    unlock: function (passphrase) {
      if (!passphrase) return Promise.reject(fail('passphrase', 'Enter your passphrase.'));
      return store.kv.get('vault', null).then(function (vault) {
        var salt = vault ? unb64(vault.salt) : root.crypto.getRandomValues(new Uint8Array(16));
        return deriveKey(passphrase, salt).then(function (key) {
          if (!vault) {
            return encryptText(key, 'pgx-ok').then(function (check) { return store.kv.set('vault', { salt: b64(salt), check: check }); }).then(function () { cryptoKey = key; });
          }
          return decryptText(key, vault.check).then(function (t) {
            if (t !== 'pgx-ok') throw new Error('bad');
            cryptoKey = key;
          }, function () { throw fail('passphrase', 'That passphrase is not right.'); });
        });
      }).then(function () { document.dispatchEvent(new CustomEvent('pgx:status')); });
    },
    lock: function () { cryptoKey = null; document.dispatchEvent(new CustomEvent('pgx:status')); },

    // ----- secrets -----
    storeKey: function (conn, key, mode, passphrase) {
      var id = conn.id;
      var wipe = function () {
        try { root.sessionStorage.removeItem(SESSION_PREFIX + id); } catch (e) { /* ignore */ }
        return store.kv.del('key:' + id);
      };
      if (!key || mode === 'none') return wipe();
      if (mode === 'session') {
        return store.kv.del('key:' + id).then(function () { root.sessionStorage.setItem(SESSION_PREFIX + id, key); });
      }
      if (mode === 'device') {
        try { root.sessionStorage.removeItem(SESSION_PREFIX + id); } catch (e) { /* ignore */ }
        return store.kv.set('key:' + id, { plain: key });
      }
      if (mode === 'device-encrypted') {
        var ready = cryptoKey ? Promise.resolve() : ai.unlock(passphrase);
        return ready.then(function () { return encryptText(cryptoKey, key); }).then(function (box) {
          try { root.sessionStorage.removeItem(SESSION_PREFIX + id); } catch (e) { /* ignore */ }
          return store.kv.set('key:' + id, { box: box });
        });
      }
      return Promise.reject(fail('mode', 'Unknown way of keeping the key.'));
    },
    getKey: function (conn) {
      if (conn.via === 'server' || conn.keyMode === 'none') return Promise.resolve('');
      if (conn.keyMode === 'oauth') {
        if (!PGX.oauth) return Promise.reject(fail('oauth', 'The sign-in code has not loaded.'));
        return PGX.oauth.getToken(conn);
      }
      if (conn.keyMode === 'session') {
        var k = root.sessionStorage.getItem(SESSION_PREFIX + conn.id);
        return k ? Promise.resolve(k) : Promise.reject(fail('missing_key', 'This connection\'s key was kept only until you closed the tab. Enter it again.'));
      }
      return store.kv.get('key:' + conn.id, null).then(function (rec) {
        if (!rec) throw fail('missing_key', 'No key is saved for this connection. Enter it again.');
        if (rec.plain) return rec.plain;
        if (!cryptoKey) throw fail('locked', 'Your saved keys are locked. Enter your passphrase to use them.');
        return decryptText(cryptoKey, rec.box).catch(function () { throw fail('locked', 'Your saved key could not be unlocked.'); });
      });
    },

    // ----- connections -----
    listBrowser: function () { return store.kv.get('connections', []); },
    listServer: function () {
      return core.ready().then(function (c) {
        if (!c.info || (c.role !== 'member' && c.role !== 'admin') || !c.info.features.serverAI) return [];
        return core.get('api/ai/providers').then(function (r) {
          return r.providers.filter(function (p) { return p.enabled; }).map(function (p) {
            return { id: 'srv:' + p.id, type: p.type, label: p.label + ' (on this server)', via: 'server', serverProviderId: p.id, keyMode: 'none', baseUrl: p.baseUrl, model: core.settings.get('ai.model.' + p.id, p.defaultModel || ''), models: p.models || [], apiVersion: p.apiVersion || '' };
          });
        }).catch(function () { return []; });
      });
    },
    list: function () {
      return Promise.all([ai.listBrowser(), ai.listServer()]).then(function (r) {
        var choices = packaged ? (canRun ? [local, passages] : [passages]) : [];
        return choices.concat(r[1], r[0]);
      });
    },
    save: function (conn, secret) {
      conn = Object.assign({ via: 'browser' }, conn);
      conn.id = conn.id || core.uid('conn');
      conn.addedAt = conn.addedAt || new Date().toISOString();
      if (secret && secret.mode) conn.keyMode = secret.mode;
      var p = secret && (secret.key || secret.mode === 'none') ? ai.storeKey(conn, secret.key, secret.mode, secret.passphrase) : Promise.resolve();
      return p.then(function () { return ai.listBrowser(); }).then(function (list) {
        var next = list.filter(function (c) { return c.id !== conn.id; }).concat([conn]);
        return store.kv.set('connections', next);
      }).then(function () {
        var cur = core.settings.get('ai.active', null);
        return !cur ? ai.setActive(conn) : null;
      }).then(function () { return conn; });
    },
    remove: function (id) {
      return Promise.all([ai.listBrowser(), store.kv.del('key:' + id)]).then(function (r) {
        try { root.sessionStorage.removeItem(SESSION_PREFIX + id); } catch (e) { /* ignore */ }
        return store.kv.set('connections', r[0].filter(function (c) { return c.id !== id; }));
      }).then(function () {
        var cur = core.settings.get('ai.active', null);
        if (cur && cur.id === id) { core.settings.del('ai.active'); document.dispatchEvent(new CustomEvent('pgx:status')); }
      });
    },
    setActive: function (conn) {
      if (!conn) { core.settings.del('ai.active'); document.dispatchEvent(new CustomEvent('pgx:status')); return Promise.resolve(); }
      core.settings.set('ai.active', { id: conn.id, label: conn.label, model: conn.model || '', via: conn.via, type: conn.type });
      document.dispatchEvent(new CustomEvent('pgx:status'));
      return Promise.resolve();
    },
    setModel: function (conn, model) {
      conn.model = model;
      if (conn.via === 'server') { core.settings.set('ai.model.' + conn.serverProviderId, model); return Promise.resolve(conn); }
      return ai.listBrowser().then(function (list) {
        return store.kv.set('connections', list.map(function (c) { return c.id === conn.id ? Object.assign({}, c, { model: model }) : c; }));
      }).then(function () { return conn; });
    },
    // Keep an explicit choice. On a packaged site the fallback is always on-device, never a cloud provider.
    active: function () {
      return ai.list().then(function (list) {
        if (!list.length) return null;
        var cur = core.settings.get('ai.active', null);
        var hit = cur && list.filter(function (c) { return c.id === cur.id; })[0];
        return hit || list[0];
      });
    },
    status: function () {
      return ai.active().then(function (conn) {
        if (!conn) return { state: 'none', label: 'No AI connected' };
        if (conn.via === 'passages') return { state: 'none', conn: conn, label: conn.label, detail: canRun ? 'Passages without loading the model.' : 'For the built-in model, open the Oracle via localhost or HTTPS in a current browser.' };
        if (conn.via === 'builtin') return { state: 'ready', conn: conn, label: conn.label, detail: 'Runs on this device. No account or API key.' };
        if (conn.via === 'browser' && (conn.keyMode === 'device-encrypted') && !cryptoKey) return { state: 'locked', conn: conn, label: conn.label + ' (locked)' };
        var viaText = conn.via === 'server' ? 'through this Oracle server' : 'directly from this browser';
        return { state: 'ready', conn: conn, label: conn.label, detail: (conn.model ? conn.model + ', ' : '') + viaText };
      });
    },

    // ----- use -----
    resolve: function (conn) {
      var base = { type: conn.type, baseUrl: conn.baseUrl, model: conn.model, apiVersion: conn.apiVersion, bearer: conn.bearer, api: conn.api, params: conn.params, headers: conn.headers };
      if (conn.via === 'server') {
        base.relay = { url: core.root + 'api/ai/relay/' + encodeURIComponent(conn.serverProviderId), headers: { 'x-oracle-client': '1' } };
        return Promise.resolve(base);
      }
      return ai.getKey(conn).then(function (key) { base.apiKey = key; return base; });
    },
    chat: function (conn, req, hooks) {
      if (conn.via === 'builtin') {
        if (!canRun) return Promise.reject(fail('local_unavailable', 'Open the Oracle via localhost or HTTPS in a current browser.'));
        return core.load('builtin').then(function () { return PGX.builtin.chat(req, hooks || {}); });
      }
      if (!conn.model) return Promise.reject(fail('no_model', 'Pick a model first. Open Connect AI, choose the connection and select or type a model name.'));
      return ai.resolve(conn).then(function (c) { return providers().chat(c, req, hooks || {}); });
    },
    // One-shot text answer, for titles and briefs.
    complete: function (conn, prompt, opts) {
      opts = opts || {};
      return ai.chat(conn, { system: opts.system, messages: [{ role: 'user', content: prompt }], signal: opts.signal }, {}).then(function (r) { return r.text; });
    },
    models: function (conn) { return ai.resolve(conn).then(function (c) { return providers().listModels(c, {}); }); },
    test: function (conn) { return ai.resolve(conn).then(function (c) { return providers().test(c, {}); }, function (e) { return { ok: false, message: e.message }; }); },
    explain: function (err, conn) { return conn && conn.via === 'builtin' ? (err && err.message) || 'The model could not run on this device.' : PGX.providers ? providers().explainError(err, conn) : (err && err.message) || 'Something went wrong.'; },
  };
  PGX.ai = ai;
})(typeof window !== 'undefined' ? window : globalThis);
