// Safe link fetching for the Oracle server. Members paste URLs, so every request is treated as hostile input.
//  - The address that was validated is the address connected to: node:http/https with a guarded `lookup`, never global fetch.
//  - Every redirect hop is re-validated and capped. Credentials never follow a redirect to another origin (scheme, host or
//    port change) and https -> http redirects are refused.
//  - Size caps count decompressed bytes and the socket is destroyed the moment a cap is hit.
//  - One total deadline (timeoutMs) plus an idle timeout (idleTimeoutMs) covering connect, headers and gaps between chunks.
//  - Errors are FetchError with plain-language messages, because members read them.
// Extra options beyond the contract: lookup (dns.lookup stub for tests), ca, idleTimeoutMs, robots (a checker from ./robots.mjs) and
// fetchImpl (a transport stub: (url, {method, headers, signal}) -> {status, headers, bytes}; it bypasses the DNS guard, so it exists
// for tests of callers only). timeoutMs is the total budget for the whole call. auth.clientAuth ('post' | 'basic') pins the OAuth
// client authentication style; by default the form body is tried first, then HTTP Basic.
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Transform, Writable, pipeline } from 'node:stream';
import { assertSafeUrl, createGuardedLookup, isInternalHost, SsrfError } from './ssrf.mjs';

export const DEFAULT_USER_AGENT = 'PropertyGuruOracle/1 (+knowledge-refresh)';

const MB = 1024 * 1024;
const EMPTY = Buffer.alloc(0);
const DEFAULT_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.9,text/plain;q=0.8,*/*;q=0.5';
const ERROR_BODY_LIMIT = 16 * 1024;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const GRAPH_ORIGIN = 'https://graph.microsoft.com';
const MAX_SHARE_URL = 8192;

export class FetchError extends Error {
  // code: blocked | timeout | too_large | status | network | tls | login_required | unsupported | robots
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'FetchError';
    this.code = code;
    const { cause, ...rest } = extra;
    Object.assign(this, rest);
    if (cause !== undefined) Object.defineProperty(this, 'cause', { value: cause, enumerable: false, configurable: true, writable: true });
  }
}

const shorten = (s, n = 60) => {
  const t = String(s ?? '');
  return t.length > n ? `${t.slice(0, n)}...` : t;
};
const span = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s === 1 ? '1 second' : `${s} seconds`;
};
const sizeLabel = (bytes) => (bytes >= MB ? `${Math.round((bytes / MB) * 10) / 10} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// ---------- headers and auth ----------
const FORBIDDEN_HEADERS = new Set(['host', 'content-length', 'transfer-encoding', 'connection', 'upgrade', 'te', 'trailer', 'keep-alive', 'proxy-connection', 'expect', 'accept-encoding']);
// Caller headers outside this list are treated as credentials and dropped when a redirect leaves the origin.
const SAFE_HEADERS = new Set(['accept', 'accept-language', 'user-agent', 'cache-control', 'pragma']);
const TOKEN_CHARS = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const BAD_VALUE = /[^\t\x20-\x7e\x80-\xff]/;

// Servers use these to decide who is calling. A link's credentials must never set them, or a request to a server on the same
// network (even this one) could pose as the proxy in front of it. Names are compared with "_" read as "-" because many servers
// (CGI, WSGI, PHP) treat X_Forwarded_User and X-Forwarded-User as the same header.
const RESERVED_PREFIXES = [
  'x-forwarded-', 'x-original-', 'x-ms-client-principal', 'x-ms-token-', 'x-auth-request-', 'x-authenticated-', 'x-authentik-', 'x-pomerium-',
  'x-vouch-', 'x-remote-', 'x-webauth-', 'x-arr-', 'x-goog-authenticated-', 'x-goog-iap-', 'x-amzn-oidc-', 'x-ssl-client-', 'x-envoy-',
  'cf-access-', 'tailscale-', 'remote-', 'sec-',
];
const RESERVED_NAMES = new Set(['forwarded', 'via', 'x-real-ip', 'x-client-ip', 'x-client-cert', 'true-client-ip', 'cf-connecting-ip', 'x-cluster-client-ip', 'origin', 'x-oracle-client']);
const canonicalHeaderName = (name) => String(name ?? '').trim().toLowerCase().replace(/_/g, '-');
export function isReservedHeader(name) {
  const n = canonicalHeaderName(name);
  return RESERVED_NAMES.has(n) || RESERVED_PREFIXES.some((p) => n.startsWith(p));
}

// `reserved` holds more names that must not be used, for example the identity headers an operator told the server to trust.
function checkHeader(name, value, reserved) {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n || n.length > 100 || !TOKEN_CHARS.test(n)) throw new FetchError('unsupported', `"${shorten(name, 40)}" is not a valid header name. Check the header settings for this source.`);
  if (FORBIDDEN_HEADERS.has(n)) throw new FetchError('unsupported', `The "${n}" header is managed by Oracle and cannot be set. Use a different header name.`);
  if (isReservedHeader(n) || (reserved && reserved.has(canonicalHeaderName(n)))) throw new FetchError('unsupported', `The "${shorten(n, 60)}" header is reserved because servers use it to decide who is calling. Use a different header name for this source.`);
  const v = String(value ?? '');
  if (BAD_VALUE.test(v)) throw new FetchError('unsupported', `The value for the "${n}" header contains characters that cannot be sent, such as a line break. Paste it again without extra lines.`);
  return [n, v];
}

const need = (value, label) => {
  if (typeof value !== 'string' || !value) throw new FetchError('unsupported', `The saved ${label} for this source is missing. Add it in the source settings.`);
  return value;
};

// Microsoft Graph: GET /shares/{shareIdOrEncodedSharingUrl}/driveItem/content, where the id is "u!" + unpadded base64url of the sharing URL.
export function graphShareUrl(url) {
  let text = String(url ?? '').trim();
  const hash = text.indexOf('#');
  if (hash >= 0) text = text.slice(0, hash);
  let u = null;
  try {
    if (text.length <= MAX_SHARE_URL) u = new URL(text);
  } catch { /* handled below */ }
  if (!u || u.protocol !== 'https:') throw new FetchError('unsupported', 'That is not a SharePoint or OneDrive sharing link. Paste the full sharing link, which starts with https://.');
  const id = Buffer.from(text, 'utf8').toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  return `${GRAPH_ORIGIN}/v1.0/shares/u!${id}/driveItem/content`;
}

function prepareAuth(auth, urlText, reserved) {
  const plan = { url: urlText, secret: {}, query: null, oauth: null, used: false };
  if (auth === undefined || auth === null) return plan;
  if (typeof auth !== 'object') throw new FetchError('unsupported', 'The saved sign-in settings for this source are not valid. Re-enter them in the source settings.');
  const put = (name, value) => {
    const [n, v] = checkHeader(name, value, reserved);
    plan.secret[n] = v;
    plan.used = true;
  };
  const type = String(auth.type || 'none');
  switch (type) {
    case 'none':
      return plan;
    case 'bearer':
      put('authorization', `Bearer ${need(auth.token, 'access token')}`);
      return plan;
    case 'basic': {
      const user = need(auth.username, 'user name');
      if (user.includes(':')) throw new FetchError('unsupported', 'A user name for basic sign-in cannot contain a colon. Check the user name in the source settings.');
      put('authorization', `Basic ${Buffer.from(`${user}:${String(auth.password ?? '')}`, 'utf8').toString('base64')}`);
      return plan;
    }
    case 'header':
      put(auth.name, need(auth.value, 'header value'));
      return plan;
    case 'cookie':
      put('cookie', need(auth.value, 'cookie'));
      return plan;
    case 'query': {
      const name = need(auth.name, 'query parameter name');
      if (name.length > 100) throw new FetchError('unsupported', 'The query parameter name for this source is too long.');
      plan.query = { name, value: need(auth.value, 'query parameter value') };
      plan.used = true;
      return plan;
    }
    case 'oauth_client_credentials':
      plan.oauth = {
        tokenUrl: need(auth.tokenUrl, 'token address'),
        clientId: need(auth.clientId, 'client ID'),
        clientSecret: need(auth.clientSecret, 'client secret'),
        scope: typeof auth.scope === 'string' ? auth.scope : '',
        resource: typeof auth.resource === 'string' ? auth.resource : '',
        style: auth.clientAuth === 'basic' || auth.clientAuth === 'post' ? auth.clientAuth : 'auto',
      };
      plan.used = true;
      return plan;
    case 'graph_share': {
      let isGraph = false;
      try {
        isGraph = new URL(urlText).origin === GRAPH_ORIGIN;
      } catch { /* vetted later */ }
      if (!isGraph) plan.url = graphShareUrl(urlText);
      put('authorization', `Bearer ${need(auth.token, 'Microsoft Graph access token')}`);
      return plan;
    }
    default:
      throw new FetchError('unsupported', `Oracle does not know the sign-in method "${shorten(type, 40)}". Pick another method in the source settings.`);
  }
}

// ---------- URL helpers ----------
// Turns the guard's SsrfError into a FetchError. Run on the first URL and on every redirect target.
function vet(text, allowPrivate) {
  try {
    return assertSafeUrl(text, { allowPrivate });
  } catch (e) {
    if (e instanceof SsrfError) throw new FetchError(e.reason === 'invalid' || e.reason === 'scheme' ? 'unsupported' : 'blocked', e.message, { cause: e });
    throw e;
  }
}

function withQueryParam(url, q) {
  let base = url;
  if (url.searchParams.has(q.name)) {
    base = new URL(url.href);
    base.searchParams.delete(q.name);
  }
  const next = new URL(base.href);
  next.search = `${base.search ? `${base.search}&` : '?'}${encodeURIComponent(q.name)}=${encodeURIComponent(q.value)}`;
  return next;
}

// The URL reported back to callers. Saved query credentials never appear. After an authenticated request was redirected to another origin
// the target is usually a pre-signed download link, so its query string is withheld too.
function displayUrl(url, plan, credsDropped) {
  const out = new URL(url.href);
  if (credsDropped && plan.used) out.search = '';
  else if (plan.query && out.searchParams.has(plan.query.name)) out.searchParams.delete(plan.query.name);
  return out;
}

// ---------- errors in plain language ----------
const TLS_CODES = /^(ERR_TLS_|ERR_SSL_|ERR_OSSL_|CERT_|DEPTH_ZERO_|SELF_SIGNED_|UNABLE_TO_|HOSTNAME_MISMATCH|EPROTO)/;

function describeNetworkError(err, u) {
  if (err instanceof FetchError) return err;
  const host = u ? u.host : 'the site';
  const c = err && err.code;
  if (c === 'ESSRF') return new FetchError('blocked', err.message, { cause: err });
  if (err && err.unpack) return new FetchError('network', `${host} sent data that Oracle could not unpack (it may be corrupted or cut short). Try again later.`, { cause: err });
  if (typeof c === 'string' && TLS_CODES.test(c)) {
    return new FetchError('tls', `Oracle could not make a secure connection to ${host}. Its security certificate or encryption setup was not accepted. Check that the link is right and the site's certificate is valid.`, { cause: err });
  }
  switch (c) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return new FetchError('network', `Oracle could not find ${host}. Check the address for typos, or try again later if the site is down.`, { cause: err });
    case 'ECONNREFUSED':
      return new FetchError('network', `${host} refused the connection. The site may be down or the address may be wrong.`, { cause: err });
    case 'ECONNRESET':
    case 'EPIPE':
    case 'ECONNABORTED':
    case 'ERR_STREAM_PREMATURE_CLOSE':
      return new FetchError('network', `The connection to ${host} was cut off before the page arrived. Try again later.`, { cause: err });
    case 'ETIMEDOUT':
      return new FetchError('timeout', `${host} did not answer in time. Try again later.`, { cause: err });
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return new FetchError('network', `Oracle could not reach ${host} from this server. Try again later or check the address.`, { cause: err });
    default:
      return new FetchError('network', `Oracle could not download this link (${shorten(c || 'network error', 40)}). Try again later.`, { cause: err });
  }
}

const tooLarge = (u, limit) => new FetchError('too_large', `This file from ${u.host} is larger than the ${sizeLabel(limit)} limit Oracle uses for linked pages. Upload a smaller file or link to a smaller page.`, { limit });

function retryAfterMs(headers) {
  const v = String(headers['retry-after'] || '').trim();
  if (!v) return undefined;
  if (/^\d{1,7}$/.test(v)) return Number(v) * 1000;
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

const LOGIN_ACTIONS = 'the credentials in the source settings, use the clipper bookmarklet while you are signed in to the page, or download the file and upload it';

function statusError(res, finalUrl, note) {
  const s = res.status;
  const host = finalUrl.host;
  const extra = { status: s, url: finalUrl.href };
  if (s === 401 || s === 403) {
    const head = s === 401 ? `${host} asked for a sign-in (HTTP 401).` : `${host} refused access (HTTP 403). The page may need a sign-in, or the site may block automated visits.`;
    let advice = `Add ${LOGIN_ACTIONS}.`;
    if (note && note.credsDropped) advice = `The site sent Oracle to a different address, and saved credentials are never sent to another site, so link to the final address instead. You can also update ${LOGIN_ACTIONS}.`;
    else if (note && note.authUsed) advice = `The saved credentials were not accepted. Update ${LOGIN_ACTIONS}.`;
    return new FetchError('login_required', `${head} ${advice}`, extra);
  }
  if (s === 404 || s === 410) return new FetchError('status', `The page was not found at ${host} (HTTP ${s}). Check the link; it may have moved or been deleted.`, extra);
  if (s === 429) return new FetchError('status', `${host} is limiting how often Oracle can fetch pages (HTTP 429). Try again later.`, { ...extra, retryAfterMs: retryAfterMs(res.headers) });
  if (s >= 500) return new FetchError('status', `${host} had a problem on its side (HTTP ${s}). This is usually temporary, so try again later.`, { ...extra, retryAfterMs: retryAfterMs(res.headers) });
  if (s >= 400) return new FetchError('status', `${host} refused the request (HTTP ${s}). Check the link and try again.`, extra);
  if (s >= 300) return new FetchError('status', `${host} answered with a redirect (HTTP ${s}) that Oracle could not follow. Open the link in your browser and use the final address.`, extra);
  return new FetchError('status', `${host} gave an unexpected answer (HTTP ${s}). Try again later.`, extra);
}

// ---------- transport: one request, no redirects ----------
const idleError = (u, o) => new FetchError('timeout', `${u.host} stopped responding for ${span(o.idleMs)}, so Oracle gave up. Try again later.`);
const totalError = (u, o) => new FetchError('timeout', `Oracle stopped waiting after ${span(o.timeoutMs)} because ${u.host} was too slow to send the page. Try again later, or upload the file instead.`);

function abortError(signal, u) {
  const reason = signal && signal.reason;
  if (reason && reason.name === 'TimeoutError') return new FetchError('timeout', `The request to ${u.host} ran out of time. Try again later.`, { cause: reason });
  return new FetchError('network', 'The download was cancelled before it finished.', { cause: reason });
}

function decodersFor(header) {
  const tokens = String(header || '').toLowerCase().split(',').map((t) => t.trim()).filter((t) => t && t !== 'identity');
  if (tokens.length > 3) throw new FetchError('unsupported', 'The site packed the page in too many layers of compression for Oracle to open it.');
  for (const t of tokens) {
    if (t !== 'gzip' && t !== 'x-gzip' && t !== 'deflate' && t !== 'br') throw new FetchError('unsupported', `The site compressed the page with "${shorten(t, 30)}", which Oracle cannot open.`);
  }
  // Content-Encoding lists the order applied, so undo it in reverse.
  return tokens.reverse().map((t) => (t === 'br' ? zlib.createBrotliDecompress() : t === 'deflate' ? zlib.createInflate() : zlib.createGunzip()));
}

const STOP = new Error('enough'); // sentinel: an error body was cut short on purpose

// Resolves { status, headers, bytes } for any final status. Redirect, 304, 204 and HEAD answers carry no body. Error bodies are only
// read when o.errorBody is set, and then only the first few KB.
function requestOnce(u, o) {
  if (o.fetchImpl) return viaImpl(u, o);
  return new Promise((resolve, reject) => {
    const secure = u.protocol === 'https:';
    let settled = false;
    let req = null;
    let idleTimer = null;
    let totalTimer = null;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(idleTimer);
      clearTimeout(totalTimer);
      if (o.signal) o.signal.removeEventListener('abort', onAbort);
      if (err) {
        if (req) req.destroy(); // closes the socket, which also stops a download that is still running
        reject(err);
      } else {
        resolve(value);
      }
    };
    const onAbort = () => finish(abortError(o.signal, u));
    const touch = () => {
      if (settled) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => finish(idleError(u, o)), o.idleMs);
    };

    if (o.signal && o.signal.aborted) return finish(abortError(o.signal, u));
    const left = o.deadline - Date.now();
    if (left <= 0) return finish(totalError(u, o));
    if (o.signal) o.signal.addEventListener('abort', onAbort, { once: true });
    totalTimer = setTimeout(() => finish(totalError(u, o)), left);

    function onResponse(res) {
      touch();
      const status = res.statusCode;
      const headers = res.headers;
      const failing = status >= 400;
      if (o.method === 'HEAD' || status === 204 || status === 304 || REDIRECTS.has(status) || (failing && !o.errorBody)) {
        res.destroy();
        return finish(null, { status, headers, bytes: EMPTY });
      }
      let decoders;
      try {
        decoders = decodersFor(headers['content-encoding']);
      } catch (e) {
        res.destroy();
        return finish(e);
      }
      const declared = Number(headers['content-length']);
      if (!failing && !decoders.length && Number.isFinite(declared) && declared > o.maxBytes) {
        res.destroy();
        return finish(tooLarge(u, o.maxBytes));
      }
      const limit = failing ? ERROR_BODY_LIMIT : o.maxBytes;
      const rawLimit = failing ? 8 * ERROR_BODY_LIMIT : o.maxBytes + Math.floor(o.maxBytes / 8) + 65536;
      const chunks = [];
      let total = 0;
      let rawTotal = 0;
      // The size caps live here: the first stage counts wire bytes, the sink counts decompressed bytes.
      const counter = new Transform({
        transform(chunk, _enc, cb) {
          rawTotal += chunk.length;
          touch();
          if (rawTotal > rawLimit) return cb(failing ? STOP : tooLarge(u, o.maxBytes));
          return cb(null, chunk);
        },
      });
      const sink = new Writable({
        write(chunk, _enc, cb) {
          if (total + chunk.length > limit) {
            if (!failing) return cb(tooLarge(u, o.maxBytes));
            chunks.push(chunk.subarray(0, limit - total));
            total = limit;
            return cb(STOP);
          }
          total += chunk.length;
          chunks.push(chunk);
          return cb();
        },
      });
      for (const d of decoders) d.on('error', (e) => { e.unpack = true; });
      pipeline(res, counter, ...decoders, sink, (err) => {
        if (err && err !== STOP) return finish(describeNetworkError(err, u));
        return finish(null, { status, headers, bytes: Buffer.concat(chunks, total) });
      });
    }

    const headers = { ...o.headers };
    if (o.body !== undefined) headers['content-length'] = String(Buffer.byteLength(o.body));
    const options = {
      protocol: u.protocol,
      hostname: u.hostname.startsWith('[') ? u.hostname.slice(1, -1) : u.hostname,
      port: u.port || (secure ? 443 : 80),
      path: u.pathname + u.search,
      method: o.method,
      headers,
      agent: false,
      lookup: o.lookup, // the guarded lookup: the socket connects to exactly the addresses it approved
    };
    if (secure && o.ca) options.ca = o.ca;
    try {
      req = (secure ? https : http).request(options);
    } catch (e) {
      return finish(new FetchError('unsupported', 'Oracle could not build a request for this link. Check the address and any custom headers.', { cause: e }));
    }
    req.on('error', (e) => finish(describeNetworkError(e, u)));
    req.on('response', onResponse);
    if (o.selfPort) {
      // Whatever the link's name resolved to, the connection that was actually made must not be one back to this server.
      const refuse = (socket) => {
        if (socket.remotePort === o.selfPort && isOwnAddress(socket.remoteAddress)) finish(new FetchError('blocked', 'This link points back at the Oracle server itself, so Oracle did not open it.'));
      };
      req.on('socket', (socket) => (socket.connecting ? socket.once('connect', () => refuse(socket)) : refuse(socket)));
    }
    touch();
    return req.end(o.body);
  });
}

function isOwnAddress(address) {
  const a = String(address || '').toLowerCase().replace(/^::ffff:/, '');
  if (!a) return false;
  if (a === '::1' || a === '::' || a === '0.0.0.0' || a.startsWith('127.')) return true;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (String(i.address).toLowerCase() === a) return true;
  }
  return false;
}

// Test transport: same result shape as requestOnce, but the request is handed to o.fetchImpl instead of a socket.
async function viaImpl(u, o) {
  const left = o.deadline - Date.now();
  if (left <= 0) throw totalError(u, o);
  const signals = [AbortSignal.timeout(left)];
  if (o.signal) signals.push(o.signal);
  const signal = AbortSignal.any(signals);
  const headers = { ...o.headers };
  if (o.body !== undefined) headers['content-length'] = String(Buffer.byteLength(o.body));
  let r;
  try {
    r = await Promise.race([
      o.fetchImpl(u.href, { method: o.method, headers, body: o.body, signal }),
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(abortError(signal, u)), { once: true })),
    ]);
  } catch (e) {
    throw describeNetworkError(e, u);
  }
  const status = Number(r && r.status);
  if (!Number.isInteger(status)) throw new FetchError('network', 'The transport returned no status.');
  const out = {};
  if (r.headers && typeof r.headers.forEach === 'function') r.headers.forEach((v, k) => { out[String(k).toLowerCase()] = String(v); });
  else for (const [k, v] of Object.entries(r.headers || {})) out[k.toLowerCase()] = Array.isArray(v) ? v : String(v);
  let bytes = EMPTY;
  if (typeof r.arrayBuffer === 'function') {
    bytes = Buffer.from(await r.arrayBuffer());
  } else if (r.bytes != null || r.body != null) {
    const b = r.bytes ?? r.body;
    bytes = typeof b === 'string' ? Buffer.from(b, 'utf8') : Buffer.from(b);
  }
  if (status >= 200 && status < 300 && bytes.length > o.maxBytes) throw tooLarge(u, o.maxBytes);
  if (status >= 400) bytes = o.errorBody ? bytes.subarray(0, ERROR_BODY_LIMIT) : EMPTY;
  return { status, headers: out, bytes };
}

// ---------- redirects ----------
// Follows redirects by hand so that every hop is vetted again and credentials can be withheld. Returns the final response for any status.
// o: { method, body, headers (not secret), secret (credential headers), query ({name,value}|null), maxRedirects, allowPrivate, robots, ... }
async function fetchCore(startUrl, o) {
  let url = startUrl;
  let credsActive = true;
  let credsDropped = false;
  let redirected = false;
  for (let hop = 0; ; hop++) {
    if (Date.now() >= o.deadline) throw totalError(url, o);
    if (o.robots && !(await o.robots.allowed(url.href))) {
      throw new FetchError('robots', `${url.host} asks automated tools not to fetch this page (in its robots.txt file), so Oracle skipped it. Open the page yourself and use the clipper bookmarklet, or upload the file.`);
    }
    const target = credsActive && o.query ? withQueryParam(url, o.query) : url;
    const sending = credsActive && (Object.keys(o.secret).length > 0 || Boolean(o.query));
    if (sending && url.protocol === 'http:' && !(o.allowPrivate && isInternalHost(url.hostname))) {
      throw new FetchError('blocked', `${url.host} uses plain http://, so the saved sign-in details would travel unprotected. Oracle only sends them over https://. Use the https:// address if the site offers one.`);
    }
    const headers = credsActive ? { ...o.headers, ...o.secret } : { ...o.headers };
    const res = await requestOnce(target, { ...o, headers });
    const location = res.headers.location;
    if (!REDIRECTS.has(res.status) || !location || o.maxRedirects === 0) {
      return { ...res, url, redirected, credsDropped, credsSent: credsActive && (Object.keys(o.secret).length > 0 || Boolean(o.query)) };
    }
    if (hop >= o.maxRedirects) {
      throw new FetchError('status', `${url.host} sent Oracle through more than ${o.maxRedirects} redirects, which usually means a sign-in loop. Open the link in your browser to check it, or add credentials in the source settings.`, { status: res.status });
    }
    let next;
    try {
      next = new URL(location, url);
    } catch {
      throw new FetchError('status', `${url.host} sent a redirect that Oracle could not follow. Open the link in your browser and use the final address.`, { status: res.status });
    }
    next.hash = '';
    if (url.protocol === 'https:' && next.protocol === 'http:') {
      throw new FetchError('blocked', `${url.host} tried to redirect from a secure https:// address to an insecure http:// one, so Oracle stopped. Use the https:// address if the site offers one.`);
    }
    next = vet(next.href, o.allowPrivate);
    if (next.origin !== url.origin && credsActive) {
      credsActive = false; // credentials belong to the origin they were saved for
      credsDropped = true;
    }
    url = next;
    redirected = true;
  }
}

// ---------- OAuth client credentials ----------
// Tokens are cached in memory until expires_in - 60 s. The key hashes tokenUrl, clientId, secret, scope and resource, so rotating the
// secret or changing the scope never reuses another source's token and no secret is kept as a map key.
const TOKEN_CACHE = new Map();
const TOKEN_PENDING = new Map();
const MAX_TOKENS = 64;
const formValue = (s) => new URLSearchParams({ v: s }).toString().slice(2); // RFC 6749 section 2.3.1 form encoding

export function clearTokenCache() {
  TOKEN_CACHE.clear();
}

function parseToken(res, tokenUrl) {
  let data = null;
  try {
    data = JSON.parse(res.bytes.toString('utf8'));
  } catch { /* handled below */ }
  const token = data && typeof data.access_token === 'string' ? data.access_token : '';
  if (!token || token.length > 8192 || BAD_VALUE.test(token)) {
    throw new FetchError('status', `The sign-in service at ${tokenUrl.host} answered but did not return a usable access token. Check the token address, scope and client settings in the source settings.`);
  }
  const type = typeof data.token_type === 'string' ? data.token_type.toLowerCase() : 'bearer';
  if (type !== 'bearer') throw new FetchError('unsupported', `The sign-in service at ${tokenUrl.host} issued a "${shorten(type, 20)}" token, but Oracle can only use bearer tokens.`);
  let expiresIn = Number(data.expires_in);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) expiresIn = 300;
  return { token, ttlMs: Math.min(Math.max(expiresIn - 60, 0), 86400) * 1000 };
}

function tokenError(res, tokenUrl) {
  const host = tokenUrl.host;
  let said = '';
  try {
    const d = JSON.parse(res.bytes.toString('utf8'));
    if (typeof d.error === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(d.error)) said = ` (the service said: ${d.error})`;
  } catch { /* the body was not JSON */ }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return new FetchError('login_required', `Oracle could not sign in to ${host} with the saved client ID and secret${said}. Check the client ID, secret, scope and token address in the source settings.`, { status: res.status });
  }
  return new FetchError('status', `The sign-in service at ${host} did not give Oracle a token (HTTP ${res.status}). Try again later.`, { status: res.status });
}

async function requestToken(a, o) {
  const tokenUrl = vet(a.tokenUrl, o.allowPrivate);
  // The client secret travels in this request (in the body or as a Basic header), so plain http is allowed only for an internal host.
  if (tokenUrl.protocol !== 'https:' && !(o.allowPrivate && isInternalHost(tokenUrl.hostname))) {
    throw new FetchError('blocked', 'The sign-in address for this source must start with https:// so the client secret is never sent in clear text. Edit the token address in the source settings.');
  }
  // Auto: send the client credentials in the form body first (what Microsoft Entra documents), then as HTTP Basic if the service refuses.
  const styles = a.style === 'auto' ? ['post', 'basic'] : [a.style];
  const own = { ...o, signal: undefined, robots: undefined, query: null, method: 'POST', maxRedirects: 0, maxBytes: 256 * 1024, errorBody: true };
  let last = null;
  for (const style of styles) {
    const form = new URLSearchParams({ grant_type: 'client_credentials' });
    if (a.scope) form.set('scope', a.scope);
    if (a.resource) form.set('resource', a.resource);
    const secret = {};
    if (style === 'basic') secret.authorization = `Basic ${Buffer.from(`${formValue(a.clientId)}:${formValue(a.clientSecret)}`, 'utf8').toString('base64')}`;
    else {
      form.set('client_id', a.clientId);
      form.set('client_secret', a.clientSecret);
    }
    let res;
    try {
      res = await fetchCore(tokenUrl, {
        ...own,
        headers: { 'user-agent': o.userAgent, accept: 'application/json', 'accept-encoding': 'gzip, deflate, br', 'content-type': 'application/x-www-form-urlencoded' },
        secret,
        body: form.toString(),
      });
    } catch (e) {
      if (e instanceof FetchError) throw new FetchError(e.code, `Oracle could not sign in first. ${e.message}`, { status: e.status, cause: e });
      throw e;
    }
    if (res.status >= 200 && res.status < 300) return parseToken(res, tokenUrl);
    last = res;
    if (res.status !== 400 && res.status !== 401) break;
  }
  throw tokenError(last, tokenUrl);
}

async function getOAuthToken(a, o, force = false) {
  const key = crypto.createHash('sha256').update(JSON.stringify([a.tokenUrl, a.clientId, a.clientSecret, a.scope, a.resource])).digest('hex');
  if (!force) {
    const hit = TOKEN_CACHE.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.token;
  }
  TOKEN_CACHE.delete(key);
  let pending = TOKEN_PENDING.get(key);
  if (!pending) {
    pending = requestToken(a, o)
      .then(({ token, ttlMs }) => {
        if (ttlMs > 0) {
          TOKEN_CACHE.set(key, { token, expiresAt: Date.now() + ttlMs });
          while (TOKEN_CACHE.size > MAX_TOKENS) TOKEN_CACHE.delete(TOKEN_CACHE.keys().next().value);
        }
        return token;
      })
      .finally(() => TOKEN_PENDING.delete(key));
    TOKEN_PENDING.set(key, pending);
  }
  return pending;
}

// ---------- public API ----------
const clamp = (v, fallback, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.min(v, max) : fallback);

function normalize(opts) {
  const timeoutMs = clamp(opts.timeoutMs, 20_000, 1, 600_000);
  const ua = typeof opts.userAgent === 'string' && opts.userAgent.trim() && !BAD_VALUE.test(opts.userAgent) ? opts.userAgent.trim() : DEFAULT_USER_AGENT;
  return {
    auth: opts.auth,
    headers: opts.headers && typeof opts.headers === 'object' ? opts.headers : {},
    etag: typeof opts.etag === 'string' ? opts.etag : '',
    lastModified: typeof opts.lastModified === 'string' ? opts.lastModified : '',
    maxBytes: clamp(opts.maxBytes, 25 * MB, 1, 1024 * MB),
    timeoutMs,
    idleMs: clamp(opts.idleTimeoutMs, Math.min(timeoutMs, 15_000), 1, 600_000),
    allowPrivate: opts.allowPrivate === true,
    userAgent: ua,
    reservedHeaders: new Set((Array.isArray(opts.reservedHeaders) ? opts.reservedHeaders : []).map(canonicalHeaderName).filter(Boolean)),
    selfPort: Number.isInteger(opts.selfPort) && opts.selfPort > 0 && opts.selfPort < 65536 ? opts.selfPort : 0,
    maxRedirects: Number.isInteger(opts.maxRedirects) ? Math.min(Math.max(opts.maxRedirects, 0), 20) : 5,
    signal: opts.signal && typeof opts.signal.addEventListener === 'function' ? opts.signal : undefined,
    lookup: typeof opts.lookup === 'function' ? opts.lookup : undefined,
    fetchImpl: typeof opts.fetchImpl === 'function' ? opts.fetchImpl : undefined,
    robots: opts.robots && typeof opts.robots.allowed === 'function' ? opts.robots : undefined,
    ca: opts.ca,
  };
}

// Response headers as a plain lowercase object. Set-Cookie is dropped: cookies from other sites are never handed to callers.
function cleanHeaders(h) {
  const out = {};
  for (const [k, v] of Object.entries(h || {})) {
    const key = k.toLowerCase();
    if (key === 'set-cookie' || key === 'set-cookie2') continue;
    out[key] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  return out;
}

// Fetches one URL. Resolves { status, notModified, finalUrl, redirected, contentType, bytes, etag, lastModified, headers, truncated:false }
// for 2xx and for 304 (when etag/lastModified were sent); everything else rejects with a FetchError.
export async function fetchResource(url, opts = {}) {
  const o = normalize(opts || {});
  const plan = prepareAuth(o.auth, String(url ?? ''), o.reservedHeaders);
  const start = vet(plan.url, o.allowPrivate);
  start.hash = ''; // fragments are never sent to the server
  const safe = { 'user-agent': o.userAgent, accept: DEFAULT_ACCEPT, 'accept-encoding': 'gzip, deflate, br' };
  const secret = {};
  for (const [k, v] of Object.entries(o.headers)) {
    const [n, val] = checkHeader(k, v, o.reservedHeaders);
    (SAFE_HEADERS.has(n) ? safe : secret)[n] = val;
  }
  Object.assign(secret, plan.secret);
  if (o.etag) safe['if-none-match'] = checkHeader('if-none-match', o.etag)[1];
  if (o.lastModified) safe['if-modified-since'] = checkHeader('if-modified-since', o.lastModified)[1];

  const base = {
    method: 'GET',
    headers: safe,
    query: plan.query,
    maxRedirects: o.maxRedirects,
    maxBytes: o.maxBytes,
    allowPrivate: o.allowPrivate,
    selfPort: o.selfPort,
    lookup: o.fetchImpl ? undefined : createGuardedLookup({ allowPrivate: o.allowPrivate, resolve: o.lookup }),
    ca: o.ca,
    fetchImpl: o.fetchImpl,
    signal: o.signal,
    robots: o.robots,
    userAgent: o.userAgent,
    timeoutMs: o.timeoutMs,
    idleMs: o.idleMs,
    deadline: Date.now() + o.timeoutMs,
  };
  const withToken = async (force) => ({ ...secret, authorization: `Bearer ${await getOAuthToken(plan.oauth, base, force)}` });

  let res = await fetchCore(start, { ...base, secret: plan.oauth ? await withToken(false) : secret });
  if (res.status === 401 && plan.oauth && res.credsSent) {
    res = await fetchCore(start, { ...base, secret: await withToken(true) }); // the token may have been revoked early: refresh once
  }

  const headers = cleanHeaders(res.headers);
  const shown = displayUrl(res.url, plan, res.credsDropped);
  const common = { finalUrl: shown.href, redirected: res.redirected, contentType: headers['content-type'] || '', headers, truncated: false };
  if (res.status === 304) {
    if (!o.etag && !o.lastModified) throw new FetchError('status', `${shown.host} answered "not modified" although Oracle had not asked for a cached copy. Try again later.`, { status: 304, url: shown.href });
    return { ...common, status: 304, notModified: true, bytes: EMPTY, etag: headers.etag || o.etag || null, lastModified: headers['last-modified'] || o.lastModified || null };
  }
  if (res.status >= 200 && res.status < 300) {
    return { ...common, status: res.status, notModified: false, bytes: res.bytes, etag: headers.etag || null, lastModified: headers['last-modified'] || null };
  }
  throw statusError(res, shown, { credsDropped: res.credsDropped, authUsed: plan.used });
}
