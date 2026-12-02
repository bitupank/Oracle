// Small HTTP toolkit for the Oracle server: routing, body parsing, cookies, JSON helpers, host and origin checks.
// No dependencies. Handlers are plain async functions: (ctx) => any. See server/index.mjs for how they are wired.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message, code, extra) {
    super(message);
    this.status = status;
    this.code = code || (status >= 500 ? 'server_error' : 'bad_request');
    this.extra = extra;
  }
}

// ---------- cookies ----------
export function parseCookies(header) {
  const out = Object.create(null);
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    let v = part.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

export function serializeCookie(name, value, o = {}) {
  let s = `${name}=${encodeURIComponent(value)}`;
  s += `; Path=${o.path || '/'}`;
  if (o.maxAge !== undefined) s += `; Max-Age=${Math.floor(o.maxAge)}`;
  if (o.expires) s += `; Expires=${o.expires.toUTCString()}`;
  if (o.httpOnly !== false) s += '; HttpOnly';
  if (o.secure) s += '; Secure';
  s += `; SameSite=${o.sameSite || 'Lax'}`;
  return s;
}

export function appendSetCookie(res, cookie) {
  const prev = res.getHeader('set-cookie');
  res.setHeader('set-cookie', prev ? [].concat(prev, cookie) : cookie);
}

// ---------- bodies ----------
// A body that stops arriving for `idleMs`, or that is far slower than a dial-up line overall, is cut off. Otherwise one open
// connection could be held for hours by trickling a byte at a time.
export async function readBody(req, { limit = 1 << 20, idleMs = 30_000 } = {}) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > limit) throw new HttpError(413, `The request body is larger than ${limit} bytes.`, 'too_large');
  const chunks = [];
  let total = 0;
  let stalled = false;
  let idle = null;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { stalled = true; req.destroy(); }, idleMs);
  };
  const overall = setTimeout(() => { stalled = true; req.destroy(); }, Math.max(60_000, Math.ceil(limit / 51_200) * 1000));
  arm();
  try {
    for await (const c of req) {
      arm();
      total += c.length;
      if (total > limit) {
        req.destroy();
        throw new HttpError(413, `The request body is larger than ${limit} bytes.`, 'too_large');
      }
      chunks.push(c);
    }
  } catch (e) {
    if (stalled) throw new HttpError(408, 'The upload stalled, so it was cancelled. Check the connection and try again.', 'request_timeout');
    throw e;
  } finally {
    clearTimeout(idle);
    clearTimeout(overall);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, { limit = 1 << 20 } = {}) {
  const buf = await readBody(req, { limit });
  if (!buf.length) return {};
  try {
    const v = JSON.parse(buf.toString('utf8'));
    if (v === null || typeof v !== 'object') throw new Error('not an object');
    return v;
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.', 'invalid_json');
  }
}

// ---------- responses ----------
export function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store', ...headers });
  res.end(text);
}
export function sendText(res, status, text, headers = {}) {
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store', ...headers });
  res.end(text);
}
export function sendBytes(res, status, bytes, type, headers = {}) {
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'content-type': type, 'content-length': bytes.length, 'cache-control': 'no-store', ...headers });
  res.end(bytes);
}
export function sendRedirect(res, location, status = 302, headers = {}) {
  res.writeHead(status, { location, 'cache-control': 'no-store', ...headers });
  res.end();
}
export function sendError(res, err) {
  if (err instanceof HttpError) return sendJson(res, err.status, { error: { code: err.code, message: err.message, ...(err.extra || {}) } });
  return sendJson(res, 500, { error: { code: 'server_error', message: 'Something went wrong on the server.' } });
}

// ---------- routing ----------
function compile(pattern) {
  const keys = [];
  const re = new RegExp(
    '^' +
      pattern
        .replace(/[.+*?^${}()|[\]\\]/g, '\\$&')
        .replace(/\/:([A-Za-z_][A-Za-z0-9_]*)/g, (m, k) => {
          keys.push(k);
          return '/([^/]+)';
        })
        .replace(/\/\\\*$/, '(?:/(.*))?') +
      '/?$',
  );
  return { re, keys, wildcard: /\/\*$/.test(pattern) };
}

export class Router {
  constructor() {
    this.routes = [];
  }
  add(method, pattern, handler, meta = {}) {
    this.routes.push({ method: method.toUpperCase(), pattern, handler, meta, ...compile(pattern) });
    return this;
  }
  get(p, h, m) { return this.add('GET', p, h, m); }
  post(p, h, m) { return this.add('POST', p, h, m); }
  put(p, h, m) { return this.add('PUT', p, h, m); }
  patch(p, h, m) { return this.add('PATCH', p, h, m); }
  delete(p, h, m) { return this.add('DELETE', p, h, m); }
  match(method, pathname) {
    const allowed = new Set();
    for (const r of this.routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      if (r.method !== method.toUpperCase() && !(method === 'HEAD' && r.method === 'GET')) {
        allowed.add(r.method);
        continue;
      }
      const params = {};
      r.keys.forEach((k, i) => {
        try { params[k] = decodeURIComponent(m[i + 1]); } catch { params[k] = m[i + 1]; }
      });
      if (r.wildcard) params['*'] = m[r.keys.length + 1] || '';
      return { handler: r.handler, params, meta: r.meta };
    }
    return allowed.size ? { methodNotAllowed: [...allowed] } : null;
  }
}

// ---------- request facts ----------
export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xff) return xff;
  }
  return req.socket.remoteAddress || '';
}

// What a request is counted against for limits. Behind a trusted proxy the last forwarded entry is the one the proxy itself saw,
// so a visitor cannot dodge a limit by inventing addresses at the front of the header.
export function peerKey(req, trustProxy) {
  if (trustProxy) {
    const last = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    if (last && last.length <= 64) return last;
  }
  return (req.socket && req.socket.remoteAddress) || '';
}

export function hostName(req) {
  return String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
}

export function isLoopbackHost(h) {
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost');
}

// DNS-rebinding defence: a request must name a host the operator expects.
export function hostAllowed(req, allowed) {
  if (!allowed || !allowed.length) return true;
  const h = hostName(req);
  return allowed.some((a) => (a.startsWith('*.') ? h.endsWith(a.slice(1)) : h === a));
}

// The origin people use to reach the server, for building redirect URLs.
export function externalOrigin(req, config) {
  if (config.publicUrl) return new URL(config.publicUrl).origin;
  const proto = config.trustProxy && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : req.socket.encrypted ? 'https' : 'http';
  const host = (config.trustProxy && req.headers['x-forwarded-host']) || req.headers.host || 'localhost';
  return `${proto}://${String(host).split(',')[0].trim()}`;
}

// Cross-site request forgery defence for state-changing calls made from a browser.
export function sameSiteOk(req, config) {
  const m = req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return true;
  if (/^Bearer\s+\S+/i.test(String(req.headers.authorization || ''))) return true;
  const origin = req.headers.origin;
  if (origin) {
    if (origin === 'null') return false;
    try {
      const o = new URL(origin);
      const ext = new URL(externalOrigin(req, config));
      if (o.origin === ext.origin) return true;
      return (config.allowedOrigins || []).includes(o.origin);
    } catch {
      return false;
    }
  }
  const sfs = req.headers['sec-fetch-site'];
  if (sfs) return sfs === 'same-origin' || sfs === 'none';
  return !req.headers.cookie; // no origin and no cookie: a command-line client
}

export function randomId(bytes = 12) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function timingSafeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) {
    crypto.timingSafeEqual(ba, ba);
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

// Counts the open connections of each remote address and says no once one address holds too many. `exempt(ip)` marks addresses that are
// never counted.
export function connectionGuard({ perAddress = 200, exempt = () => false } = {}) {
  const counts = new Map();
  return function accept(socket) {
    const ip = socket.remoteAddress || '';
    if (exempt(ip)) return true;
    const n = (counts.get(ip) || 0) + 1;
    if (n > perAddress) return false;
    counts.set(ip, n);
    socket.once('close', () => {
      const left = (counts.get(ip) || 1) - 1;
      if (left <= 0) counts.delete(ip); else counts.set(ip, left);
    });
    return true;
  };
}

// A tiny in-memory token bucket per key, for rate limiting expensive or abusable endpoints.
export function rateLimiter({ windowMs = 60_000, max = 60 } = {}) {
  const hits = new Map();
  let last = Date.now();
  return (key) => {
    const now = Date.now();
    if (now - last > windowMs) {
      for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
      last = now;
    }
    let h = hits.get(key);
    if (!h || now - h.start > windowMs) {
      h = { start: now, n: 0 };
      hits.set(key, h);
    }
    h.n++;
    return h.n <= max;
  };
}
