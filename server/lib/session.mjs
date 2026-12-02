// Stateless login sessions: one encrypted and authenticated cookie carries the whole session.
// The cookie cannot be read, edited or forged without the server's secret key. It can only be ended by expiry or by changing the key.
import { serializeCookie, appendSetCookie, randomId } from './http.mjs';

const PURPOSE = 'session';
const ROLES = new Set(['member', 'admin']);
const MAX_ISSUED = 3500; // stay well inside the ~4 KB browser limit
const MAX_ACCEPTED = 4096;
const LEEWAY_SEC = 60;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max);

// Every value sent under this cookie name, in order. Browsers can send several (for example, one per Path).
function cookieValues(header, name) {
  const out = [];
  if (typeof header !== 'string' || !header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    let v = part.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    try { v = decodeURIComponent(v); } catch { /* use as is */ }
    out.push(v);
    if (out.length >= 4) break;
  }
  return out;
}

export function createSessions({ secretBox, ttlSec = 28800, secure = false, cookieName = 'oracle_session', path = '/', now = Date.now } = {}) {
  if (!secretBox) throw new Error('Sessions need a secret box.');
  if (!/^[A-Za-z0-9_]{1,40}$/.test(cookieName)) throw new Error('The session cookie name may only use letters, digits and underscores.');
  const ttl = Math.max(60, Math.floor(Number(ttlSec) || 28800));
  const cookiePath = !path || path === '/' ? '/' : `/${String(path).replace(/^\/+|\/+$/g, '')}`;
  if (!/^\/[A-Za-z0-9._~/%-]*$/.test(cookiePath)) throw new Error('The base path may only use letters, digits and - . _ ~ / % (no spaces or semicolons).');
  // The __Host- prefix makes browsers refuse the cookie unless it is Secure, Path=/ and has no Domain.
  const name = `${secure && cookiePath === '/' ? '__Host-' : ''}${cookieName}`;
  const cookieOptions = { path: cookiePath, httpOnly: true, secure: !!secure, sameSite: 'Lax' };

  function issue(res, user) {
    if (!user || !ROLES.has(user.role)) throw new Error('A session needs the role member or admin.');
    const iat = Math.floor(now() / 1000);
    const payload = {
      sub: clean(user.sub, 255),
      email: clean(user.email, 254),
      name: clean(user.name, 200),
      role: user.role,
      via: clean(user.via || 'session', 24),
      iat,
      exp: iat + ttl,
      sid: randomId(12),
    };
    if (!payload.sub) throw new Error('A session needs a user id.');
    const value = secretBox.encrypt(JSON.stringify(payload), PURPOSE);
    if (value.length > MAX_ISSUED) throw new Error('The session is too large to store in a cookie.');
    appendSetCookie(res, serializeCookie(name, value, { ...cookieOptions, maxAge: ttl }));
    return { ...payload };
  }

  function validate(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const { sub, email, name: display, role, via, iat, exp, sid } = p;
    if (typeof sub !== 'string' || !sub || typeof email !== 'string' || typeof display !== 'string') return null;
    if (!ROLES.has(role) || typeof via !== 'string' || typeof sid !== 'string') return null;
    if (!Number.isFinite(iat) || !Number.isFinite(exp)) return null;
    const t = now() / 1000;
    // Lowering the TTL in the configuration also shortens sessions that were already issued.
    if (exp <= t || iat + ttl <= t || iat > t + LEEWAY_SEC) return null;
    return { sub, email, name: display, role, via, iat, exp, sid };
  }

  function read(req) {
    for (const raw of cookieValues(req?.headers?.cookie, name)) {
      if (!raw || raw.length > MAX_ACCEPTED) continue;
      let payload;
      try {
        payload = JSON.parse(secretBox.decrypt(raw, PURPOSE));
      } catch {
        continue;
      }
      const user = validate(payload);
      if (user) return user;
    }
    return null;
  }

  function clear(res) {
    appendSetCookie(res, serializeCookie(name, '', { ...cookieOptions, maxAge: 0, expires: new Date(0) }));
  }

  return { issue, read, clear, cookieName: name, ttlSec: ttl, path: cookiePath, secure: !!secure };
}
