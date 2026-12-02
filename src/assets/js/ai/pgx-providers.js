/* PGX.providers: talks to OpenAI, Anthropic, Gemini, Azure OpenAI, OpenRouter, OpenAI-compatible hosts, Ollama and LM Studio
   from a browser page or from Node 22. Load order in a page: sse, providers-data, providers-errors, providers-explain,
   providers-wire, providers-read, providers.
     PGX.providers.chat(conn, { system, messages, signal }, { onToken, onStart, onUsage, fetchImpl, idleTimeoutMs, env })
         -> { text, finishReason ('stop' | 'length' | 'content_filter' | 'tool_calls' | the vendor's own), usage, model }
     PGX.providers.listModels(conn, { signal, fetchImpl, timeoutMs, env }) -> [{ id, label? }]
     PGX.providers.test(conn, { signal, fetchImpl, timeoutMs, env }) -> { ok, message, ms, model? }
     PGX.providers.explainError(err, conn) -> plain-language string      PGX.providers.TYPES, PGX.providers.PRESETS
     PGX.providers.buildRequest(conn, req, { kind: 'chat' | 'models', env }) -> { method, url, headers, body, credentials, ... }
   fetchImpl and env (the page: { browser, protocol, origin, chromium, webkit }) exist so tests can stand in for the network and the browser.
   A key is only ever placed in a request header: never in a URL, a log line, an error message or an error object.
   When conn.relay is set the request goes to the Oracle server, which holds the key and adds the provider's headers. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.providers = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var sse = dep('sse');
  var data = dep('providers-data');
  var E = dep('providers-errors');
  dep('providers-explain');
  var wire = dep('providers-wire');
  var read = dep('providers-read');

  var TYPES = data.TYPES;
  var ProviderError = E.ProviderError;
  var MAX_REPLY = 6 * 1024 * 1024;
  var MAX_BODY = 8 * 1024 * 1024;
  var MAX_ERROR_BODY = 32 * 1024;
  var PROBE_MS = 4000;
  var TEST_MS = 20000;

  function quiet(p) {
    if (p && typeof p.catch === 'function') p.catch(function () {});
  }

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function doFetch(hooks, url, init) {
    var f = hooks && typeof hooks.fetchImpl === 'function' ? hooks.fetchImpl : null;
    return f ? f(url, init) : root.fetch(url, init);
  }

  function causeCode(e) {
    return e && e.cause && typeof e.cause.code === 'string' ? e.cause.code.slice(0, 40) : '';
  }

  // One AbortSignal for the caller's Stop button plus an optional timer. touch() restarts the timer (idle timeout).
  function linkSignal(user, ms) {
    var ac = new AbortController();
    var link = { signal: ac.signal, userAborted: false, timedOut: false, ms: ms || 0, timer: null };
    function onAbort() {
      link.userAborted = true;
      ac.abort();
    }
    link.touch = function () {
      if (!link.ms) return;
      clearTimeout(link.timer);
      link.timer = setTimeout(function () { link.timedOut = true; ac.abort(); }, link.ms);
      if (link.timer && typeof link.timer.unref === 'function') link.timer.unref();
    };
    link.done = function () {
      clearTimeout(link.timer);
      if (user) user.removeEventListener('abort', onAbort);
    };
    if (user) {
      if (user.aborted) onAbort();
      else user.addEventListener('abort', onAbort, { once: true });
    }
    link.touch();
    return link;
  }

  async function readText(res, limit) {
    var body = res.body;
    if (!body || typeof body.getReader !== 'function') {
      var whole = typeof res.text === 'function' ? await res.text() : '';
      return whole.length > limit ? whole.slice(0, limit) : whole;
    }
    var reader = body.getReader();
    var dec = new TextDecoder('utf-8');
    var out = '';
    try {
      for (;;) {
        var step = await reader.read();
        if (step.done) break;
        out += dec.decode(step.value, { stream: true });
        if (out.length >= limit) { out = out.slice(0, limit); break; }
      }
      if (out.length < limit) out += dec.decode();
    } finally {
      try { quiet(reader.cancel()); } catch (e) { /* already closed */ }
    }
    return out;
  }

  function discard(res) {
    try { quiet(res.body && typeof res.body.cancel === 'function' && res.body.cancel()); } catch (e) { /* ignore */ }
  }

  // In a browser a failed fetch hides its reason. A no-cors GET resolves whenever the server answers at all, so it tells
  // "server is running but refuses this page" (CORS) from "cannot reach it". It carries no headers, key or cookies.
  // (Chromium rejects no-cors together with redirect:'manual', so the redirect option is left out here.)
  async function probe(base, hooks) {
    var ac = new AbortController();
    var timer = setTimeout(function () { ac.abort(); }, PROBE_MS);
    try {
      await doFetch(hooks, base + '/', { method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: ac.signal });
      return true;
    } catch (e) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchFailure(e, conn, r, link, hooks, env, secrets) {
    var common = { conn: conn, env: env, secrets: secrets };
    if (link.timedOut) return E.make('network', Object.assign({ detail: { timedOut: true, seconds: Math.round(link.ms / 1000) } }, common));
    if (link.userAborted || (e && e.name === 'AbortError')) return E.make('aborted', common);
    var code = 'network';
    if (env.browser && !r.relay) {
      var u = E.parseUrl(r.base);
      var blockedAnyway = u && env.protocol === 'https:' && u.protocol === 'http:' && (!r.loopback || env.webkit);
      var reachable = u && !blockedAnyway ? await probe(r.base, hooks) : undefined;
      code = E.fetchFailureCode(conn, env, reachable);
    }
    var net = causeCode(e);
    return E.make(code, Object.assign({ detail: net ? { netCode: net } : {} }, common));
  }

  // Sends the request and returns the OK response. Every other outcome throws a ProviderError. The caller must call link.done().
  async function send(conn, r, hooks, env, signal, timeoutMs) {
    var secrets = E.secretList(conn);
    var link = linkSignal(signal, timeoutMs);
    var init = { method: r.method, headers: r.headers, signal: link.signal, credentials: r.credentials, redirect: 'manual', cache: 'no-store' };
    if (r.body !== undefined) init.body = r.body;
    if (env.browser && r.loopback) init.targetAddressSpace = 'loopback';
    var res;
    try {
      res = await doFetch(hooks, r.url, init);
    } catch (e) {
      var failure = await fetchFailure(e, conn, r, link, hooks, env, secrets);
      link.done();
      throw failure;
    }
    try {
      // Redirects are never followed: a redirect could carry a key header to another host.
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
        discard(res);
        throw E.make('bad_request', { conn: conn, env: env, secrets: secrets, status: res.status, detail: { redirect: true } });
      }
      if (!res.ok) {
        var text = '';
        try { text = await readText(res, MAX_ERROR_BODY); } catch (e) { /* the status alone is enough */ }
        throw E.fromResponse(res.status, function (h) { return res.headers.get(h); }, text, conn, { env: env, secrets: secrets });
      }
    } catch (e) {
      link.done();
      throw e;
    }
    return { res: res, link: link, env: env, secrets: secrets };
  }

  // ---------- chat ----------
  function midStream(e, conn, st, link, env, secrets) {
    if (st.callbackError && e === st.callbackError) return e;
    var common = { conn: conn, env: env, secrets: secrets, partialText: st.text };
    if (e instanceof ProviderError) {
      if (typeof e.partialText !== 'string') e.partialText = st.text;
      return e;
    }
    if (link.timedOut) return E.make('network', Object.assign({ detail: { timedOut: true, seconds: Math.round(link.ms / 1000) } }, common));
    if (link.userAborted || (e && e.name === 'AbortError')) return E.make('aborted', common);
    if (e && e.code === 'sse_too_large') return E.make('parse', Object.assign({ detail: { tooLong: true } }, common));
    var net = causeCode(e);
    return E.make('network', Object.assign({ detail: net ? { midStream: true, netCode: net } : { midStream: true } }, common));
  }

  function finish(conn, st, env, secrets, hooks) {
    var common = { conn: conn, env: env, secrets: secrets, partialText: st.text };
    if (st.damaged) throw E.make('parse', Object.assign({ detail: { damaged: st.damaged } }, common));
    var reason = read.normFinish(st.finish) || (st.done ? 'stop' : null);
    if (!st.text) {
      if (reason === 'content_filter') throw E.make('bad_request', Object.assign({ detail: { filtered: true } }, common));
      if (reason === 'length') throw E.make('bad_request', Object.assign({ detail: { length: true } }, common));
      throw E.make('parse', Object.assign({ detail: { empty: true } }, common));
    }
    var usage = read.finalUsage(st);
    if (usage && typeof hooks.onUsage === 'function') hooks.onUsage(usage);
    return { text: st.text, finishReason: reason, usage: usage, model: st.model || wire.modelName(conn) };
  }

  async function chat(conn, req, hooks) {
    hooks = hooks || {};
    req = req || {};
    var env = hooks.env || E.detectEnv();
    var r = wire.buildRequest(conn, req, { kind: 'chat', env: env });
    var secrets = E.secretList(conn);
    if (req.signal && req.signal.aborted) throw E.make('aborted', { conn: conn, env: env, secrets: secrets });
    var sent = await send(conn, r, hooks, env, req.signal, hooks.idleTimeoutMs);
    var link = sent.link;
    var st = read.newState();
    var ctx = {
      streamError: function (o) { return E.fromStreamError(o, conn, { env: env, secrets: secrets, partialText: st.text }); },
      emit: function (piece) {
        if (!piece) return;
        st.text += piece;
        if (st.text.length > MAX_REPLY) throw E.make('parse', { conn: conn, env: env, secrets: secrets, partialText: st.text, detail: { tooLong: true } });
        if (typeof hooks.onToken === 'function') {
          try { hooks.onToken(piece); } catch (err) { st.callbackError = err; throw err; }
        }
      }
    };
    try {
      if (typeof hooks.onStart === 'function') {
        try { hooks.onStart(); } catch (err) { st.callbackError = err; throw err; }
      }
      link.touch();
      var type = String(sent.res.headers.get('content-type') || '').toLowerCase();
      var handler = read.handlerFor(conn);
      var onEvent = function (ev) {
        link.touch();
        st.events++;
        return handler(ev, st, ctx);
      };
      if (/^application\/(json|[\w.-]+\+json)\b/.test(type)) {
        // One whole answer. If the text turns out to be a stream with the wrong label, read it as a stream.
        var raw = await readText(sent.res, MAX_BODY);
        var j = null;
        try { j = JSON.parse(raw); } catch (err) { j = null; }
        if (j === null && /^\s*(data:|event:|:)/.test(raw)) {
          var parser = sse.createParser(onEvent);
          parser.push(raw);
          parser.end();
        } else {
          read.whole(conn, j, st, ctx);
        }
      } else {
        await sse.readStream(sent.res, onEvent, { signal: link.signal });
      }
    } catch (e) {
      throw midStream(e, conn, st, link, env, secrets);
    } finally {
      link.done();
    }
    return finish(conn, st, env, secrets, hooks);
  }

  // ---------- models ----------
  function listFailure(e, conn, link, env, secrets) {
    var common = { conn: conn, env: env, secrets: secrets };
    if (e instanceof ProviderError) return e;
    if (link.timedOut) return E.make('network', Object.assign({ detail: { timedOut: true, seconds: Math.round(link.ms / 1000) } }, common));
    if (link.userAborted || (e && e.name === 'AbortError')) return E.make('aborted', common);
    if (e instanceof SyntaxError) return E.make('parse', common);
    var net = causeCode(e);
    return E.make('network', Object.assign({ detail: net ? { midStream: true, netCode: net } : { midStream: true } }, common));
  }

  async function listModels(conn, opts) {
    opts = opts || {};
    var env = opts.env || E.detectEnv();
    var hooks = { fetchImpl: opts.fetchImpl };
    var secrets = E.secretList(conn);
    var seen = Object.create(null);
    var all = [];
    var cursor = '';
    for (var page = 0; page < 6; page++) {
      var r = wire.buildRequest(conn, null, { kind: 'models', env: env, cursor: cursor });
      var sent = await send(conn, r, hooks, env, opts.signal, opts.timeoutMs);
      var json;
      try {
        json = JSON.parse(await readText(sent.res, MAX_BODY));
      } catch (e) {
        throw listFailure(e, conn, sent.link, env, secrets);
      } finally {
        sent.link.done();
      }
      var parsed = read.parseModels(conn, json);
      var added = 0;
      parsed.items.forEach(function (m) {
        if (seen[m.id]) return;
        seen[m.id] = true;
        all.push(m);
        added++;
      });
      if (!parsed.next || !added) break;
      cursor = parsed.next;
    }
    return read.sortModels(all);
  }

  // ---------- connection test ----------
  function noListEndpoint(e) {
    if (!(e instanceof ProviderError)) return false;
    if (e.detail && e.detail.relayCode) return false;
    return e.status === 404 || e.status === 405 || e.status === 501 || e.code === 'parse';
  }

  function hasModel(list, name, type) {
    return list.some(function (m) {
      return m.id === name || (type === 'ollama' && (m.id === name + ':latest' || m.id.indexOf(name + ':') === 0));
    });
  }

  async function test(conn, opts) {
    opts = opts || {};
    var started = nowMs();
    var timeoutMs = opts.timeoutMs || TEST_MS;
    var ms = function () { return Math.max(0, Math.round(nowMs() - started)); };
    var fail = function (e) {
      return { ok: false, message: e && e.message ? e.message : 'The test did not work. Check the connection settings.', ms: ms(), code: e && e.code };
    };
    var info = conn && data.typeInfo(conn.type);
    if (!info) return fail(E.make('bad_request', { conn: conn, detail: { unknownType: true } }));
    var models;
    try {
      models = await listModels(conn, { signal: opts.signal, fetchImpl: opts.fetchImpl, env: opts.env, timeoutMs: timeoutMs });
    } catch (e) {
      if (!noListEndpoint(e)) return fail(e);
    }
    if (models) {
      if (!models.length) {
        return { ok: true, count: 0, ms: ms(), message: info.local ? 'Connected, but ' + info.short + ' has no models yet. Install or load a model there, then test again.' : 'Connected, but the service returned an empty model list. Type the model name yourself.' };
      }
      var n = models.length;
      var out = { ok: true, count: n, ms: ms(), message: 'Connected. ' + n + (n === 1 ? ' model found.' : ' models found.') };
      var name = conn.model ? String(conn.model).trim() : '';
      if (name && hasModel(models, name, conn.type)) out.model = name;
      else if (name && !info.needsDeployment) out.message += ' The model "' + name + '" is not in the list, so check its spelling.';
      else if (info.needsDeployment) out.message += ' Azure may list models rather than your deployments: type the deployment name you created.';
      return out;
    }
    // No model list on this host: a tiny chat shows whether the address, key and model work.
    if (!conn.model) {
      return { ok: false, code: 'no_model', ms: ms(), message: 'This server has no model list, so the connection could not be checked yet. Type a model name and test again.' };
    }
    try {
      await chat(conn, { messages: [{ role: 'user', content: 'Reply with OK' }], signal: opts.signal }, { fetchImpl: opts.fetchImpl, env: opts.env, idleTimeoutMs: timeoutMs, onToken: function () {} });
      return { ok: true, ms: ms(), model: String(conn.model).trim(), message: 'Connected. This server has no model list, but "' + String(conn.model).trim() + '" answered.' };
    } catch (e) {
      return fail(e);
    }
  }

  return {
    TYPES: TYPES,
    PRESETS: data.PRESETS,
    chat: chat,
    listModels: listModels,
    test: test,
    explainError: E.explainError,
    buildRequest: wire.buildRequest,
    ProviderError: ProviderError
  };
});
