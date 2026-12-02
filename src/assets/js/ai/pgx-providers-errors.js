/* PGX['providers-errors']: ProviderError, secret scrubbing, parsing of provider error bodies and the builders that turn
   a failed response, a stream error event or a failed fetch into a ProviderError. Nothing here keeps the connection object
   or any key on the error it returns. The plain-language wording is in PGX['providers-explain'] (loaded after this file).
   explainError(err, conn, env) -> string. env is { browser, protocol, origin, chromium, webkit } and defaults to the current page. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['providers-errors'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var data = dep('providers-data');

  var CODES = ['auth', 'forbidden', 'not_found', 'rate_limit', 'quota', 'bad_request', 'server', 'network', 'cors', 'mixed_content', 'aborted', 'no_model', 'parse'];

  // Error codes the Oracle server itself uses on /api/ai/relay (see server/lib/relay.mjs and auth.mjs).
  var RELAY_CODES = {
    unauthorized: 'auth', invalid_admin_token: 'auth', forbidden: 'forbidden', cross_site: 'forbidden', csrf: 'forbidden',
    origin_not_allowed: 'forbidden', rate_limited: 'rate_limit', unknown_provider: 'not_found', path_not_allowed: 'bad_request',
    too_large: 'bad_request', invalid_json: 'bad_request', method_not_allowed: 'bad_request', upstream_unreachable: 'network',
    upstream_redirect: 'bad_request', secret_unreadable: 'server', server_error: 'server'
  };

  var QUOTA_RE = /insufficient_quota|exceeded your current quota|credit balance is too low|insufficient credits|out of credits|payment required|billing_error|spend(ing)? limit|exhausted your (credit|quota)/i;
  var KEY_RE = /api key not valid|api_key_invalid|invalid api key|incorrect api key|invalid x-api-key|invalid_api_key/i;
  var CONTEXT_RE = /context[_ ]length|maximum context|too many tokens|prompt is too long|input is too long|exceeds the (model|context)|reduce the length/i;

  class ProviderError extends Error {
    constructor(code, message, props) {
      super(message);
      props = props || {};
      this.name = code === 'aborted' ? 'AbortError' : 'ProviderError';
      this.code = code;
      this.status = props.status || 0;
      this.providerMessage = props.providerMessage || '';
      if (props.retryAfter != null) this.retryAfter = props.retryAfter;
      if (typeof props.partialText === 'string') this.partialText = props.partialText;
      if (props.detail) this.detail = props.detail;
    }
    toJSON() {
      return { name: this.name, code: this.code, status: this.status, message: this.message, providerMessage: this.providerMessage, retryAfter: this.retryAfter };
    }
  }

  // ---------- environment and addresses ----------
  function detectEnv() {
    var nav = root.navigator || {};
    var loc = root.location || {};
    var ua = String(nav.userAgent || '');
    var chromium = /Chrome\/|Chromium\/|CriOS\/|Edg\//.test(ua);
    var ios = /iPhone|iPad|iPod/.test(ua);
    return {
      browser: typeof root.document !== 'undefined' || typeof root.importScripts === 'function',
      protocol: String(loc.protocol || ''),
      origin: String(loc.origin || ''),
      chromium: chromium && !ios,
      webkit: ios || (/Safari\//.test(ua) && !chromium && !/Android/.test(ua))
    };
  }

  function parseUrl(s) {
    try { return new URL(String(s)); } catch (e) { return null; }
  }

  function isLoopback(hostname) {
    var h = String(hostname || '').toLowerCase();
    return h === 'localhost' || /\.localhost$/.test(h) || h === '[::1]' || h === '::1' || /^127\.[0-9]+\.[0-9]+\.[0-9]+$/.test(h);
  }

  // ---------- secrets ----------
  function hideSecrets(s, secrets) {
    (secrets || []).forEach(function (k) {
      k = typeof k === 'string' ? k : '';
      if (k.length >= 4) s = s.split(k).join('[key hidden]');
    });
    return s;
  }

  function scrub(text, secrets, max) {
    var s = text == null ? '' : String(text);
    if (!s) return '';
    s = hideSecrets(s, secrets);
    s = s.replace(/\bBearer\s+[A-Za-z0-9._~+\/=*-]{6,}/gi, 'Bearer [key hidden]');
    s = s.replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_*.-]{3,}/g, '[key hidden]');
    s = s.replace(/\bAIza[0-9A-Za-z_*-]{16,}/g, '[key hidden]');
    s = s.replace(/\b[A-Fa-f0-9]{32,}\b/g, '[key hidden]');
    s = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    var limit = max || 400;
    return s.length > limit ? s.slice(0, limit - 3) + '...' : s;
  }

  // ---------- provider error bodies ----------
  function str(v) { return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''; }

  // Reads the OpenAI, Anthropic, Gemini, Azure, OpenRouter, Ollama and Oracle-server error shapes.
  function parseErrorBody(text) {
    var out = { message: '', type: '', status: '', code: '' };
    var t = String(text || '').trim();
    if (!t) return out;
    var j = null;
    var c = t.charCodeAt(0);
    if (c === 123 || c === 91) { try { j = JSON.parse(t); } catch (e) { j = null; } }
    if (j === null) {
      if (t.length <= 300 && c !== 60) out.message = t;
      return out;
    }
    return readErrorJson(j, out);
  }

  function readErrorJson(j, out) {
    out = out || { message: '', type: '', status: '', code: '' };
    if (Array.isArray(j)) j = j[0] || {};
    var e = j && j.error !== undefined ? j.error : j;
    if (typeof e === 'string') {
      out.message = e;
    } else if (e && typeof e === 'object') {
      out.message = str(e.message) || str(e.msg) || str(e.detail);
      out.type = str(e.type);
      out.status = str(e.status);
      out.code = str(e.code);
      if (Array.isArray(e.details)) {
        e.details.forEach(function (d) { if (d && typeof d.reason === 'string' && !out.code) out.code = d.reason; });
      }
      var raw = e.metadata && typeof e.metadata.raw === 'string' ? e.metadata.raw : '';
      if (raw && !out.message) out.message = raw;
    }
    if (!out.message && j && typeof j === 'object') {
      if (typeof j.message === 'string') out.message = j.message;
      else if (typeof j.detail === 'string') out.message = j.detail;
      else if (Array.isArray(j.detail)) out.message = j.detail.map(function (d) { return d && d.msg; }).filter(Boolean).join('; ');
    }
    return out;
  }

  function parseRetryAfter(v) {
    if (v == null) return null;
    var s = String(v).trim();
    if (!s) return null;
    if (/^[0-9]+(\.[0-9]+)?$/.test(s)) return Math.min(Math.ceil(Number(s)), 7 * 86400);
    var t = Date.parse(s);
    return isFinite(t) ? Math.max(0, Math.round((t - Date.now()) / 1000)) : null;
  }

  function codeForStatus(status, p) {
    var blob = (p.message + ' ' + p.type + ' ' + p.code).toLowerCase();
    if (QUOTA_RE.test(blob) && !/retry in|retrydelay|per minute|per second/i.test(blob)) return 'quota';
    if (/cors requests are not allowed/.test(blob)) return 'forbidden';
    if (KEY_RE.test(blob)) return 'auth';
    if (status === 401) return 'auth';
    if (status === 402) return 'quota';
    if (status === 403) return 'forbidden';
    if (status === 404) return 'not_found';
    if (status === 429) return 'rate_limit';
    if (status === 408 || status === 504 || status >= 500) return 'server';
    return 'bad_request';
  }

  function secretList(conn) {
    var out = [];
    if (!conn) return out;
    if (typeof conn.apiKey === 'string') out.push(conn.apiKey, conn.apiKey.trim());
    [conn.headers, conn.relay && conn.relay.headers].forEach(function (h) {
      if (!h) return;
      Object.keys(h).forEach(function (k) {
        if (/auth|key|token|secret|cookie/i.test(k) && typeof h[k] === 'string') out.push(h[k], h[k].replace(/^Bearer\s+/i, ''));
      });
    });
    return out;
  }

  // ---------- building errors ----------
  // The wording lives in PGX['providers-explain'], which is loaded after this file and only used when an error is made.
  var explainMod = null;
  function words() {
    return explainMod || (explainMod = dep('providers-explain'));
  }

  function clip(s) {
    s = String(s || '');
    return s.length > 160 ? s.slice(0, 157) + '...' : s;
  }

  function cleanDetail(d) {
    var out = {};
    var any = false;
    Object.keys(d || {}).forEach(function (k) {
      var v = d[k];
      if (typeof v === 'string') { out[k] = v.slice(0, 60); any = true; }
      else if (typeof v === 'number' || typeof v === 'boolean') { out[k] = v; any = true; }
    });
    return any ? out : undefined;
  }

  // c = { conn, env, secrets, status, providerMessage, retryAfter, partialText, detail }
  function make(code, c) {
    c = c || {};
    var secrets = (c.secrets || []).concat(secretList(c.conn));
    var pm = scrub(c.providerMessage, secrets);
    var detail = cleanDetail(c.detail);
    var x = words().describe(c.conn, c.env);
    x.status = c.status || 0;
    x.pm = pm;
    x.retry = c.retryAfter;
    x.detail = detail || {};
    x.partial = c.partialText || '';
    var message = hideSecrets(words().explainText(code, x), secrets);
    return new ProviderError(code, message, { status: c.status, providerMessage: pm, retryAfter: c.retryAfter, partialText: c.partialText, detail: detail });
  }

  function fromResponse(status, getHeader, text, conn, c) {
    c = c || {};
    var p = parseErrorBody(text);
    var relayCode = conn && conn.relay && conn.relay.url && !p.type && !p.status && Object.prototype.hasOwnProperty.call(RELAY_CODES, p.code) ? p.code : '';
    var code = relayCode ? RELAY_CODES[relayCode] : codeForStatus(status, p);
    var retry = parseRetryAfter(typeof getHeader === 'function' ? getHeader('retry-after') : null);
    return make(code, { conn: conn, env: c.env, secrets: c.secrets, status: status, providerMessage: p.message, retryAfter: retry, detail: relayCode ? { relayCode: relayCode } : {} });
  }

  // An error event in the middle of a stream (OpenAI-style, Anthropic, Gemini or Responses shapes).
  function fromStreamError(e, conn, c) {
    c = c || {};
    var o = e && typeof e === 'object' ? e : { message: String(e == null ? '' : e) };
    var inner = o.error && typeof o.error === 'object' ? o.error : o;
    var p = readErrorJson({ error: inner });
    var n = Number(inner.code);
    var blob = (p.type + ' ' + p.status + ' ' + p.code + ' ' + p.message).toLowerCase();
    var code;
    if (QUOTA_RE.test(blob)) code = 'quota';
    else if (/authentication|unauthenticated|invalid_api_key|api_key/.test(blob)) code = 'auth';
    else if (/permission|forbidden/.test(blob)) code = 'forbidden';
    else if (/not_found/.test(blob)) code = 'not_found';
    else if (/rate_limit|resource_exhausted|too_many/.test(blob)) code = 'rate_limit';
    else if (/invalid_request|invalid_argument|context_length/.test(blob)) code = 'bad_request';
    else if (n >= 400) code = codeForStatus(n, p);
    else code = 'server';
    return make(code, { conn: conn, env: c.env, secrets: c.secrets, status: n >= 400 ? n : 0, providerMessage: p.message, partialText: c.partialText, detail: { midStream: true } });
  }

  // What a failed fetch() means. In a browser the reason is hidden, so the result is a best guess:
  // https page to plain http, or (with proof the server answers) a CORS refusal, otherwise a plain network failure.
  function fetchFailureCode(conn, env, reachable) {
    env = env || detectEnv();
    if (!env.browser || !conn || (conn.relay && conn.relay.url)) return 'network';
    var t = data.typeInfo(conn.type);
    var u = parseUrl(conn.baseUrl || (t && t.defaultBase) || '');
    if (u && env.protocol === 'https:' && u.protocol === 'http:' && (!isLoopback(u.hostname) || env.webkit)) return 'mixed_content';
    return reachable === true ? 'cors' : 'network';
  }

  function classifyUnknown(err, conn, env) {
    var e = err && typeof err === 'object' ? err : { message: String(err == null ? '' : err) };
    var msg = typeof e.message === 'string' ? e.message : '';
    if (e.name === 'AbortError') return { code: 'aborted' };
    var fetchFail = e instanceof TypeError || /failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(msg);
    if (fetchFail) {
      var cause = e.cause && typeof e.cause.code === 'string' ? e.cause.code.slice(0, 40) : '';
      return { code: fetchFailureCode(conn, env), detail: cause ? { netCode: cause } : {} };
    }
    // Errors from the Oracle code itself (for example "no key saved") already carry a plain message.
    if (msg && typeof e.code === 'string') return { text: msg };
    if (msg) return { text: 'Something went wrong: ' + clip(msg) + ' Try again; if it keeps happening, check the connection settings in Connect AI.' };
    return { text: 'Something went wrong. Try again; if it keeps happening, check the connection settings in Connect AI.' };
  }

  function explainError(err, conn, env) {
    var secrets = secretList(conn);
    if (err instanceof ProviderError) {
      var x = words().describe(conn, env);
      x.status = err.status;
      x.pm = err.providerMessage;
      x.retry = err.retryAfter;
      x.detail = err.detail || {};
      x.partial = err.partialText || '';
      return hideSecrets(words().explainText(err.code, x), secrets);
    }
    var info = classifyUnknown(err, conn, env);
    if (info.text) return hideSecrets(scrub(info.text, secrets, 600), secrets);
    return make(info.code, { conn: conn, env: env, detail: info.detail }).message;
  }

  return {
    CODES: CODES,
    CONTEXT_RE: CONTEXT_RE,
    ProviderError: ProviderError,
    make: make,
    fromResponse: fromResponse,
    fromStreamError: fromStreamError,
    fetchFailureCode: fetchFailureCode,
    explainError: explainError,
    detectEnv: detectEnv,
    isLoopback: isLoopback,
    parseUrl: parseUrl,
    scrub: scrub,
    secretList: secretList,
    parseRetryAfter: parseRetryAfter,
    parseErrorBody: parseErrorBody
  };
});
