/* PGX['providers-wire']: what goes over the wire for each provider (address, headers, body) and how each provider's
   reply is read (streamed events, one whole JSON answer, model lists). Pure functions with no network access.
   Facts verified on 2 December 2026: Anthropic needs "anthropic-version: 2026-10-21", Bearer auth and rejects temperature;
   Gemini keeps the key in "x-goog-api-key"; Azure uses the v1 routes unless an older dated api-version is set.
   Used by PGX.providers. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['providers-wire'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var data = dep('providers-data');
  var E = dep('providers-errors');

  var ANTHROPIC_VERSION = '2026-10-21';
  var APP_TITLE = 'PropertyGuru Oracle';
  var DEFAULT_MAX_TOKENS = 4096;
  var FORBIDDEN_HEADERS = /^(host|connection|content-length|transfer-encoding|upgrade|via|cookie|origin|referer|user-agent|proxy-.*|sec-.*)$/;
  // Token-limit field names for Chat Completions (the Responses API always uses max_output_tokens).
  var CHAT_TOKEN_FIELD = { openai: 'max_completion_tokens', 'azure-openai': 'max_completion_tokens', openrouter: 'max_completion_tokens', 'openai-compatible': 'max_tokens', ollama: 'max_tokens', lmstudio: 'max_tokens' };
  var USAGE_BY_DEFAULT = { openai: true, 'azure-openai': true, openrouter: true, ollama: true };
  var BASE_TAILS = /\/(chat\/completions|responses|models|messages)$/;
  var VERSION_TAIL = { openai: /\/v1$/, anthropic: /\/v1$/, openrouter: /\/v1$/, ollama: /\/v1$/, lmstudio: /\/v1$/, gemini: /\/v1(beta)?$/, 'azure-openai': /\/openai(\/v1)?$/ };

  function bad(conn, code, detail) {
    return E.make(code, { conn: conn, detail: detail });
  }

  function toText(c) {
    if (typeof c === 'string') return c;
    if (c == null) return '';
    if (Array.isArray(c)) return c.map(toText).join('');
    if (typeof c === 'object' && typeof c.text === 'string') return c.text;
    return typeof c === 'number' || typeof c === 'boolean' ? String(c) : '';
  }

  function positiveInt(v) {
    var n = Math.floor(Number(v));
    return isFinite(n) && n > 0 ? n : 0;
  }

  // ---------- connection details ----------
  function cleanKey(conn) {
    if (conn.apiKey == null || conn.apiKey === '') return '';
    var k = String(conn.apiKey).trim().replace(/^Bearer\s+/i, '');
    if (!k) return '';
    if (/[^\x21-\x7e]/.test(k)) throw bad(conn, 'auth', { badKey: true });
    return k;
  }

  // The address up to where this module adds its own path. Accepts a pasted full endpoint or a version suffix.
  function baseFor(conn) {
    var raw = String(conn.baseUrl == null ? '' : conn.baseUrl).trim() || data.typeInfo(conn.type).defaultBase;
    if (!raw) throw bad(conn, 'bad_request', { needAddress: true });
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = (/^(localhost|127\.|\[::1\])/i.test(raw) ? 'http://' : 'https://') + raw;
    var u = E.parseUrl(raw);
    if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) throw bad(conn, 'bad_request', { badAddress: true });
    if (u.username || u.password) throw bad(conn, 'bad_request', { addressCredentials: true });
    if (u.search || u.hash) throw bad(conn, 'bad_request', { addressQuery: true });
    var path = u.pathname.replace(/\/+$/, '');
    for (var i = 0; i < 3; i++) {
      var m = BASE_TAILS.exec(path);
      if (!m) break;
      path = path.slice(0, m.index);
    }
    if (VERSION_TAIL[conn.type]) path = path.replace(VERSION_TAIL[conn.type], '');
    return u.origin + path;
  }

  // 'chat' or 'responses' for OpenAI-shaped types, 'native' for Anthropic and Gemini.
  function apiFor(conn) {
    if (conn.type === 'anthropic' || conn.type === 'gemini') return 'native';
    if (conn.api === 'responses' || conn.api === 'chat') return conn.api;
    var u = E.parseUrl(conn.baseUrl || '');
    if (u && u.hostname === 'api.x.ai') return 'responses';
    return data.typeInfo(conn.type).defaultApi || 'chat';
  }

  function modelName(conn) {
    var m = String(conn.model == null ? '' : conn.model).trim();
    return conn.type === 'gemini' ? m.replace(/^models\//, '') : m;
  }

  function route(conn, kind, cursor) {
    var chat = kind === 'chat';
    var resp = apiFor(conn) === 'responses';
    var model = encodeURIComponent(modelName(conn));
    switch (conn.type) {
      case 'openai': case 'openrouter': case 'ollama': case 'lmstudio':
        return chat ? (resp ? '/v1/responses' : '/v1/chat/completions') : '/v1/models';
      case 'openai-compatible':
        return chat ? (resp ? '/responses' : '/chat/completions') : '/models';
      case 'anthropic':
        return chat ? '/v1/messages' : '/v1/models?limit=1000' + (cursor ? '&after_id=' + encodeURIComponent(cursor) : '');
      case 'gemini':
        return chat ? '/v1beta/models/' + model + ':streamGenerateContent?alt=sse' : '/v1beta/models?pageSize=1000' + (cursor ? '&pageToken=' + encodeURIComponent(cursor) : '');
      default: {
        var v = String(conn.apiVersion || '').trim();
        var legacy = Boolean(v) && !/^(v1|preview)$/i.test(v);
        var q = legacy ? '?api-version=' + encodeURIComponent(v) : /^preview$/i.test(v) ? '?api-version=preview' : '';
        if (!chat) return (legacy ? '/openai/models' : '/openai/v1/models') + q;
        if (legacy) return resp ? '/openai/responses' + q : '/openai/deployments/' + model + '/chat/completions' + q;
        return (resp ? '/openai/v1/responses' : '/openai/v1/chat/completions') + q;
      }
    }
  }

  // ---------- headers ----------
  function cleanHeaders(h) {
    var out = {};
    if (!h || typeof h !== 'object') return out;
    Object.keys(h).forEach(function (k) {
      var name = String(k).toLowerCase();
      var v = h[k];
      if (typeof v !== 'string' || !/^[a-z0-9-]+$/.test(name) || FORBIDDEN_HEADERS.test(name) || /[\u0000-\u001f\u007f]/.test(v)) return;
      out[name] = v;
    });
    return out;
  }

  function buildHeaders(conn, kind, key, relay, env) {
    var h = {};
    if (kind === 'chat') h['content-type'] = 'application/json';
    h.accept = kind === 'chat' ? 'text/event-stream' : 'application/json';
    // Through the Oracle server the server adds the key and the provider's own headers.
    if (relay) return Object.assign(h, cleanHeaders(relay.headers));
    switch (conn.type) {
      case 'anthropic': {
        var v = String(conn.apiVersion || '').trim() || ANTHROPIC_VERSION;
        if (!/^[0-9A-Za-z._-]{1,40}$/.test(v)) throw bad(conn, 'bad_request', { badVersion: true });
        if (key) h.authorization = 'Bearer ' + key;
        h['anthropic-version'] = v;
        if (env.browser) h['anthropic-dangerous-direct-browser-access'] = 'true';
        break;
      }
      case 'gemini':
        if (key) h['x-goog-api-key'] = key;
        break;
      case 'azure-openai':
        if (key) h[conn.bearer ? 'authorization' : 'api-key'] = conn.bearer ? 'Bearer ' + key : key;
        break;
      case 'openrouter':
        if (key) h.authorization = 'Bearer ' + key;
        h['x-title'] = APP_TITLE;
        if (env.browser && /^https?:/.test(env.origin || '')) h['http-referer'] = env.origin;
        break;
      default:
        if (key) h.authorization = 'Bearer ' + key;
    }
    return Object.assign(h, cleanHeaders(conn.headers));
  }

  // ---------- bodies ----------
  function prepare(req) {
    var system = [];
    var messages = [];
    if (req && req.system) system.push(toText(req.system));
    ((req && req.messages) || []).forEach(function (m) {
      if (!m) return;
      var text = toText(m.content);
      if (!text.trim()) return;
      var r = m.role === 'system' || m.role === 'developer' ? 'system' : m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user';
      if (r === 'system') system.push(text);
      else messages.push({ role: r, content: text });
    });
    return { system: system.filter(Boolean).join('\n\n'), messages: messages };
  }

  // Anthropic and Gemini want turns to alternate, so neighbours with the same role are joined.
  function mergeSameRole(messages) {
    var out = [];
    messages.forEach(function (m) {
      var last = out[out.length - 1];
      if (last && last.role === m.role) last.content += '\n\n' + m.content;
      else out.push({ role: m.role, content: m.content });
    });
    return out;
  }

  function buildBody(conn, req) {
    var p = prepare(req);
    if (!p.messages.length) throw bad(conn, 'bad_request', { nothingToSend: true });
    var params = conn.params || {};
    var maxTokens = positiveInt(params.maxTokens);
    var temp = typeof params.temperature === 'number' && isFinite(params.temperature) ? params.temperature : null;
    var model = modelName(conn);
    var b;
    if (conn.type === 'anthropic') {
      b = { model: model, max_tokens: maxTokens || DEFAULT_MAX_TOKENS, stream: true };
      if (p.system) b.system = p.system;
      b.messages = mergeSameRole(p.messages);
      return b;
    }
    if (conn.type === 'gemini') {
      b = {};
      if (p.system) b.systemInstruction = { parts: [{ text: p.system }] };
      b.contents = mergeSameRole(p.messages).map(function (m) {
        return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
      });
      var g = {};
      if (maxTokens) g.maxOutputTokens = maxTokens;
      if (temp !== null) g.temperature = temp;
      if (Object.keys(g).length) b.generationConfig = g;
      return b;
    }
    if (apiFor(conn) === 'responses') {
      b = { model: model };
      if (p.system) b.instructions = p.system;
      b.input = p.messages.map(function (m) { return { role: m.role, content: m.content }; });
      b.stream = true;
      b.store = false;
      if (maxTokens) b.max_output_tokens = maxTokens;
      if (temp !== null) b.temperature = temp;
      return b;
    }
    b = { model: model, messages: (p.system ? [{ role: 'system', content: p.system }] : []).concat(p.messages), stream: true };
    var wantUsage = params.includeUsage === true || (params.includeUsage !== false && USAGE_BY_DEFAULT[conn.type] === true);
    if (wantUsage) b.stream_options = { include_usage: true };
    if (maxTokens) b[CHAT_TOKEN_FIELD[conn.type]] = maxTokens;
    if (temp !== null) b.temperature = temp;
    return b;
  }

  // The request for chat (kind 'chat', needs req) or for the model list (kind 'models').
  // The result holds the key in a header: never log it.
  function buildRequest(conn, req, opts) {
    opts = opts || {};
    if (!conn || typeof conn !== 'object' || !data.typeInfo(conn.type)) throw bad(conn, 'bad_request', { unknownType: true });
    var kind = opts.kind === 'models' ? 'models' : 'chat';
    var env = opts.env || E.detectEnv();
    var relay = conn.relay && conn.relay.url ? conn.relay : null;
    if (kind === 'chat' && !modelName(conn)) throw E.make('no_model', { conn: conn });
    var key = relay ? '' : cleanKey(conn);
    var base = relay ? '' : baseFor(conn);
    var path = route(conn, kind, opts.cursor);
    var out = {
      method: kind === 'chat' ? 'POST' : 'GET',
      url: (relay ? String(relay.url).replace(/\/+$/, '') : base) + path,
      headers: buildHeaders(conn, kind, key, relay, env),
      credentials: relay ? 'same-origin' : 'omit',
      relay: Boolean(relay),
      base: base,
      loopback: Boolean(base) && E.isLoopback(E.parseUrl(base).hostname),
      kind: kind,
      api: apiFor(conn)
    };
    if (kind === 'chat') out.body = JSON.stringify(buildBody(conn, req));
    return out;
  }

  return {
    buildRequest: buildRequest,
    apiFor: apiFor,
    baseFor: baseFor,
    modelName: modelName,
    toText: toText,
    ANTHROPIC_VERSION: ANTHROPIC_VERSION
  };
});
