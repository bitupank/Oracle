// Who is making this request? One place decides, in a fixed order, and fails closed.
// Sign-in is only ever needed to unlock the AI features (server-held keys, shared knowledge, refresh, admin). The rest of the site stays open.
import net from 'node:net';
import { Buffer } from 'node:buffer';
import { HttpError, appendSetCookie, clientIp, externalOrigin, hostName, parseCookies, sameSiteOk, sendRedirect } from './http.mjs';
import { safeEqual, sha256Hex } from './secrets.mjs';
import { safeReturnTo } from './oidc.mjs';

const RANK = { anonymous: 0, read: 1, member: 2, admin: 3 };
const WINDOW_MS = 5 * 60_000;
const MAX_FAILURES = 10; // wrong admin tokens or API tokens per address per window
const MAX_FAILURES_PER_SOCKET = 50; // all addresses behind one connecting socket (a proxy), so rotating forwarded addresses does not help
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTITY_HEADERS = [
  'x-forwarded-user', 'x-forwarded-email', 'x-forwarded-groups',
  'x-ms-client-principal', 'x-ms-client-principal-id', 'x-ms-client-principal-name', 'x-ms-client-principal-idp',
];
const FORWARDING_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'forwarded', 'x-real-ip', 'via', 'cf-connecting-ip', 'cf-ray', 'x-client-ip', 'true-client-ip', 'x-original-forwarded-for'];
const EASY_AUTH_GROUP_TYPES = new Set([
  'groups', 'roles', 'role',
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role', 'http://schemas.microsoft.com/ws/2008/06/identity/claims/groups',
  'http://schemas.xmlsoap.org/claims/Group',
]);
const EASY_AUTH_EMAIL_TYPES = ['email', 'emails', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', 'upn', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/upn'];
const EASY_AUTH_ID_TYPES = ['http://schemas.microsoft.com/identity/claims/objectidentifier', 'oid', 'sub', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];

const normGroup = (g) => (GUID_RE.test(g) ? g.toLowerCase() : g);
const printable = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max);
const lowerList = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean);

function normalizeIp(addr) {
  let a = String(addr || '').trim().toLowerCase();
  if (a.startsWith('::ffff:') && net.isIPv4(a.slice(7))) a = a.slice(7);
  const zone = a.indexOf('%');
  return zone > 0 ? a.slice(0, zone) : a;
}
const socketIp = (req) => normalizeIp(req.socket && req.socket.remoteAddress);
const isLoopbackIp = (a) => a === '::1' || /^127(\.\d{1,3}){3}$/.test(a);

// Exact addresses and CIDR ranges, IPv4 or IPv6. Entries that cannot be understood trust nobody.
function ipMatcher(entries) {
  const list = new net.BlockList();
  for (const raw of Array.isArray(entries) ? entries : []) {
    const [addr, bits] = String(raw).trim().split('/');
    const a = normalizeIp(addr);
    const family = net.isIPv4(a) ? 'ipv4' : net.isIPv6(a) ? 'ipv6' : null;
    if (!family) continue;
    try {
      if (bits === undefined) list.addAddress(a, family);
      else if (/^\d{1,3}$/.test(bits) && Number(bits) <= (family === 'ipv4' ? 32 : 128)) list.addSubnet(a, Number(bits), family);
    } catch { /* ignore an unusable entry */ }
  }
  return (ip) => {
    const a = normalizeIp(ip);
    const family = net.isIPv4(a) ? 'ipv4' : net.isIPv6(a) ? 'ipv6' : null;
    return family ? list.check(a, family) : false;
  };
}

function stripHeaders(req, names) {
  for (const n of names) delete req.headers[n];
  try {
    const distinct = req.headersDistinct;
    if (distinct) for (const n of names) delete distinct[n];
  } catch { /* not a real request */ }
  if (Array.isArray(req.rawHeaders)) {
    for (let i = req.rawHeaders.length - 2; i >= 0; i -= 2) if (names.includes(String(req.rawHeaders[i]).toLowerCase())) req.rawHeaders.splice(i, 2);
  }
}

const headerLines = (req, name) => {
  if (!Array.isArray(req.rawHeaders)) return 1;
  let n = 0;
  for (let i = 0; i < req.rawHeaders.length; i += 2) if (String(req.rawHeaders[i]).toLowerCase() === name) n++;
  return n;
};

// '' = not sent, null = sent but unusable (duplicated, too long or with control characters), otherwise the value.
function singleHeader(req, name, max) {
  if (!name) return '';
  const v = req.headers[name];
  if (v === undefined) return '';
  if (typeof v !== 'string' || headerLines(req, name) > 1) return null;
  const s = v.trim();
  if (!s) return '';
  return s.length > max || /[\u0000-\u001f\u007f]/.test(s) ? null : s;
}

function plainEmail(v) {
  const e = String(v || '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@,;]{1,64}@[^\s@,;]{1,253}$/.test(e) ? e : '';
}

function bearerToken(req) {
  const h = req.headers.authorization;
  if (typeof h !== 'string' || h.length > 600) return '';
  const m = /^Bearer[ \t]+(\S{1,512})[ \t]*$/i.exec(h);
  return m ? m[1] : '';
}

// Counts failures only, per key, in a fixed window. Time comes from `now` so tests can move it.
function failureTracker(now, max) {
  const map = new Map();
  return {
    waitSec(key) {
      const e = map.get(key);
      if (!e) return 0;
      const left = e.start + WINDOW_MS - now();
      if (left <= 0) { map.delete(key); return 0; }
      return e.count >= max ? Math.ceil(left / 1000) : 0;
    },
    fail(key) {
      const t = now();
      let e = map.get(key);
      if (!e || t - e.start >= WINDOW_MS) { e = { start: t, count: 0 }; map.set(key, e); }
      e.count++;
      if (map.size > 10_000) {
        for (const [k, v] of map) if (t - v.start >= WINDOW_MS) map.delete(k);
        if (map.size > 10_000) map.delete(map.keys().next().value);
      }
    },
  };
}

function groupList(text) {
  return String(text || '').split(/[,;|]/).map((s) => s.trim()).filter((s) => s && s.length <= 256).slice(0, 200);
}

// Azure App Service "Easy Auth": X-MS-CLIENT-PRINCIPAL is Base64 JSON { auth_typ, claims:[{typ,val}], name_typ, role_typ }.
function easyAuthIdentity(req) {
  const raw = singleHeader(req, 'x-ms-client-principal', 24_576);
  if (raw === '') return undefined;
  if (raw === null || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw)) return null;
  let principal;
  try { principal = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); } catch { return null; }
  if (!principal || typeof principal !== 'object' || !Array.isArray(principal.claims) || principal.claims.length > 500) return null;
  const claims = principal.claims.filter((c) => c && typeof c.typ === 'string' && typeof c.val === 'string');
  const first = (types) => { for (const t of types) { const c = claims.find((x) => x.typ === t); if (c && c.val) return c.val; } return ''; };
  const idHeader = singleHeader(req, 'x-ms-client-principal-id', 255);
  const nameHeader = singleHeader(req, 'x-ms-client-principal-name', 320);
  if (idHeader === null || nameHeader === null) return null;
  const id = printable(idHeader || first(EASY_AUTH_ID_TYPES), 255);
  if (!id) return null;
  const roleType = typeof principal.role_typ === 'string' ? principal.role_typ : '';
  const nameType = typeof principal.name_typ === 'string' ? principal.name_typ : '';
  const preferred = first(['preferred_username']);
  const email = plainEmail(first(EASY_AUTH_EMAIL_TYPES)) || plainEmail(preferred) || plainEmail(nameHeader);
  const groups = [...new Set(claims.filter((c) => EASY_AUTH_GROUP_TYPES.has(c.typ) || (roleType && c.typ === roleType)).map((c) => c.val).filter((g) => g && g.length <= 256))].slice(0, 200);
  const name = printable((nameType && first([nameType])) || first(['name']) || preferred || nameHeader || email || id, 200);
  return { id, name, email, groups };
}

export function createAuth({ config, secretBox, sessions, oidc, tokens, now = Date.now } = {}) {
  if (!config) throw new Error('Authentication needs the server configuration.');
  const proxy = config.proxyAuth || null;
  const trustList = proxy && Array.isArray(proxy.trustedIps) && proxy.trustedIps.length ? ipMatcher(proxy.trustedIps) : null;
  const identityHeaders = [...new Set([...IDENTITY_HEADERS, proxy && proxy.userHeader, proxy && proxy.emailHeader, proxy && proxy.groupsHeader].filter(Boolean))];
  const byAddress = failureTracker(now, MAX_FAILURES);
  const bySocket = failureTracker(now, MAX_FAILURES_PER_SOCKET);
  const iso = (sec) => new Date(sec * 1000).toISOString();
  const anonymous = () => ({ role: 'anonymous', user: null, via: 'none' });

  // With an explicit list, only those proxies are believed. Without one, the operator's trustProxy switch decides.
  function proxyTrusted(req) {
    if (!proxy) return false;
    if (trustList) return trustList(socketIp(req));
    return config.trustProxy === true;
  }

  // The address failures are counted against. Behind a trusted proxy the last forwarded entry is the one the proxy itself saw.
  function addressKey(req) {
    if (config.trustProxy) {
      const last = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
      if (last && last.length <= 64) return last;
    }
    return clientIp(req, false);
  }

  function guard(req, res) {
    const wait = Math.max(byAddress.waitSec(addressKey(req)), bySocket.waitSec(socketIp(req)));
    if (!wait) return;
    if (res && !res.headersSent) res.setHeader('retry-after', String(wait));
    throw new HttpError(429, `Too many wrong tokens from this address. Wait about ${Math.max(1, Math.ceil(wait / 60))} minute(s) before trying again.`, 'rate_limited', { retryAfterSec: wait });
  }
  function recordFailure(req) {
    byAddress.fail(addressKey(req));
    bySocket.fail(socketIp(req));
  }

  // A session minted by admin-token login is tied to the current admin token, so changing or removing the token ends it.
  const adminSubject = () => `admin-token:${(secretBox && secretBox.mac ? secretBox.mac(`admin-token:${config.adminToken}`) : sha256Hex(config.adminToken)).slice(0, 32)}`;

  async function bearerIdentity(presented) {
    if (config.adminToken && safeEqual(presented, config.adminToken)) {
      return { role: 'admin', user: { id: 'admin-token', name: 'Administrator', email: '' }, via: 'bearer', credential: 'admin-token' };
    }
    const rec = tokens ? await tokens.verify(presented) : null;
    if (!rec) return null;
    const user = { id: `token:${rec.id}`, name: rec.name, email: '' };
    const token = { id: rec.id, name: rec.name, role: rec.role };
    // A read-only token is not a member: role stays anonymous so any check that only knows member/admin fails closed.
    return { role: rec.role === 'read' ? 'anonymous' : rec.role, user, via: 'bearer', credential: 'api-token', token };
  }

  function sessionIdentity(req) {
    const s = sessions && sessions.read(req);
    if (!s) return null;
    const expiresAt = iso(s.exp);
    if (s.via === 'admin-token') {
      if (!config.adminToken || !safeEqual(s.sub, adminSubject())) return null;
      return { role: 'admin', user: { id: 'admin-token', name: 'Administrator', email: '' }, via: 'admin-token', credential: 'admin-token', expiresAt };
    }
    if (s.via === 'oidc') {
      if (!config.oidc || !oidc || !oidc.enabled) return null;
      return { role: s.role, user: { id: s.sub, name: s.name, email: s.email }, via: 'session', credential: 'sso', expiresAt };
    }
    return null;
  }

  function proxyIdentity(req) {
    let who;
    const id = singleHeader(req, proxy.userHeader, 255);
    const email = singleHeader(req, proxy.emailHeader, 320);
    const groupsText = singleHeader(req, proxy.groupsHeader, 8192);
    if (id === null || email === null || groupsText === null) return null; // sent but unusable: refuse, do not guess
    if (id || email) {
      const mail = plainEmail(email);
      if (email && !mail) return null;
      who = { id: printable(id || mail, 255), name: printable(id || mail, 200), email: mail, groups: groupList(groupsText) };
    } else {
      who = easyAuthIdentity(req);
      if (!who) return null;
    }
    const admin = (who.email && lowerList(proxy.adminEmails).includes(who.email)) || who.groups.some((g) => (Array.isArray(proxy.adminGroups) ? proxy.adminGroups : []).map(normGroup).includes(normGroup(g)));
    return { role: admin ? 'admin' : 'member', user: { id: who.id, name: who.name, email: who.email }, via: 'proxy', credential: 'proxy' };
  }

  // A browser page can only name this computer when it was opened from this computer. A proxy on the same machine that rewrites Host
  // but passes the visitor's Origin or Referer along is caught here.
  const fromThisComputer = (value) => {
    if (value === undefined) return true;
    try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(String(value)).hostname); } catch { return false; }
  };

  // Only a browser on this very computer: loopback socket, loopback Host, no sign of a proxy, and not driven by another site.
  function localIdentity(req) {
    if (config.localAdmin !== true || config.trustProxy || config.publicUrl) return null;
    if (!isLoopbackIp(socketIp(req))) return null;
    if (!['localhost', '127.0.0.1', '::1'].includes(hostName(req))) return null;
    if (FORWARDING_HEADERS.some((h) => req.headers[h] !== undefined)) return null;
    if (!fromThisComputer(req.headers.origin) || !fromThisComputer(req.headers.referer)) return null;
    // Ambient authority must never be usable from a web page on another origin, even one on this same computer.
    const site = req.headers['sec-fetch-site'];
    if (site !== undefined && site !== 'same-origin' && site !== 'none') return null;
    return { role: 'admin', user: { id: 'local', name: 'This computer', email: '' }, via: 'local', credential: 'local' };
  }

  async function authenticate(req) {
    const trusted = proxyTrusted(req);
    if (!trusted) stripHeaders(req, identityHeaders); // never let a spoofed identity header reach later code
    const presented = bearerToken(req);
    if (presented) {
      guard(req);
      const found = await bearerIdentity(presented);
      if (found) return found;
      recordFailure(req);
    }
    const fromSession = sessionIdentity(req);
    if (fromSession) return fromSession;
    if (trusted) {
      const fromProxy = proxyIdentity(req);
      if (fromProxy) return fromProxy;
    }
    return localIdentity(req) || anonymous();
  }

  async function loginWithAdminToken(req, res, token) {
    if (!config.adminToken) throw new HttpError(404, 'Admin token sign-in is not turned on for this server.', 'admin_token_disabled');
    guard(req, res);
    if (typeof token !== 'string' || !token || token.length > 512 || !safeEqual(token, config.adminToken)) {
      recordFailure(req);
      throw new HttpError(401, 'That admin token is not correct. Check it and try again.', 'invalid_admin_token');
    }
    sessions.issue(res, { sub: adminSubject(), email: '', name: 'Administrator', role: 'admin', via: 'admin-token' });
    return { role: 'admin', user: { id: 'admin-token', name: 'Administrator', email: '' }, via: 'admin-token', credential: 'admin-token' };
  }

  const rankOf = (a) => (a && a.token && a.token.role === 'read' && a.role === 'anonymous' ? RANK.read : RANK[a && a.role] ?? 0);
  const hasRole = (a, role) => rankOf(a) >= RANK[role];

  function requireRole(a, role) {
    if (!Object.hasOwn(RANK, role) || role === 'anonymous') throw new Error(`Unknown role: ${role}`);
    if (hasRole(a, role)) return a;
    if (!a || (a.role === 'anonymous' && !a.token)) {
      throw new HttpError(401, 'Sign in to use this feature. Ask the administrator if you do not have an account.', 'unauthorized');
    }
    if (a.token && a.role === 'anonymous') {
      throw new HttpError(403, 'This API token is read-only. Ask an administrator for a member token to use this feature.', 'forbidden');
    }
    throw new HttpError(403, role === 'admin' ? 'This needs an administrator. Your account is a regular member.' : 'Your account is not allowed to do this. Ask an administrator.', 'forbidden');
  }

  const methods = () => ({
    oidc: { enabled: Boolean(oidc && oidc.enabled), label: oidc && oidc.enabled ? String(oidc.label || 'Sign in with SSO') : '' },
    adminToken: Boolean(config.adminToken),
    proxy: Boolean(config.proxyAuth),
    local: config.localAdmin === true,
  });

  return { authenticate, loginWithAdminToken, requireRole, hasRole, methods };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Browsers that land on a failed sign-in get a readable page instead of raw JSON. The message is escaped; no scripts, no external requests.
function sendErrorPage(res, status, message, homeHref) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sign-in problem</title></head><body style="font:16px/1.5 system-ui,Segoe UI,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem;color:#1b1b1b"><h1 style="font-size:1.4rem">Sign-in problem</h1><p>${escapeHtml(message)}</p><p><a href="${escapeHtml(homeHref)}">Back to the Oracle</a></p></body></html>`;
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  res.end(body);
}

// deps: { auth, config, sessions, oidc, tokens, log? }. Paths are relative to the base path; the server mounts them.
export function buildAuthRoutes(router, { auth, config, sessions, oidc, tokens, log } = {}) {
  if (!router || !auth || !config || !sessions) throw new Error('buildAuthRoutes needs a router, auth, config and sessions.');
  const base = String(config.basePath || '').replace(/\/+$/, '');
  const home = `${base}/`;
  const audit = (event, data) => { try { log && log.audit && log.audit(event, data); } catch { /* auditing must never break sign-in */ } };
  const callbackUri = (req) => `${externalOrigin(req, config)}${base}/api/auth/callback`;
  const ssoOn = () => Boolean(oidc && oidc.enabled && typeof oidc.startLogin === 'function');
  const csrf = (ctx) => {
    if (!sameSiteOk(ctx.req, config)) throw new HttpError(403, 'This request came from another site and was blocked.', 'cross_site');
  };
  const who = (ctx) => (ctx.auth && ctx.auth.user ? ctx.auth.user.id : undefined);

  // Sign-in errors: always clear the one-time state cookie; show a page to browsers and JSON to everything else.
  function sendSignInError(ctx, e) {
    if (!(e instanceof HttpError)) throw e;
    for (const c of e.clearCookies || []) appendSetCookie(ctx.res, c);
    if (!/text\/html/i.test(String(ctx.req.headers.accept || ''))) throw e;
    sendErrorPage(ctx.res, e.status, e.message, home);
    return undefined;
  }

  router.get('/api/auth/me', (ctx) => ({
    authenticated: ctx.auth.role !== 'anonymous' || Boolean(ctx.auth.token),
    role: ctx.auth.role,
    user: ctx.auth.user,
    via: ctx.auth.via,
    expiresAt: ctx.auth.expiresAt || null,
    methods: auth.methods(),
  }));

  router.get('/api/auth/login', async (ctx) => {
    try {
      if (!ssoOn()) throw new HttpError(404, 'Single sign-on is not set up on this server. Ask the administrator, or sign in with an admin token.', 'sso_disabled');
      const returnTo = safeReturnTo(ctx.query.return, home);
      const { location, setCookies } = await oidc.startLogin({ redirectUri: callbackUri(ctx.req), returnTo });
      for (const c of setCookies) appendSetCookie(ctx.res, c);
      sendRedirect(ctx.res, location);
      return undefined;
    } catch (e) {
      return sendSignInError(ctx, e);
    }
  });

  router.get('/api/auth/callback', async (ctx) => {
    try {
      if (!ssoOn() || typeof oidc.handleCallback !== 'function') throw new HttpError(404, 'Single sign-on is not set up on this server.', 'sso_disabled');
      const out = await oidc.handleCallback({ query: ctx.query, cookies: parseCookies(ctx.req.headers.cookie), redirectUri: callbackUri(ctx.req) });
      sessions.issue(ctx.res, { sub: out.user.sub, email: out.user.email, name: out.user.name, role: out.user.role, via: 'oidc' });
      for (const c of out.clearCookies || []) appendSetCookie(ctx.res, c);
      audit('auth.login', { via: 'sso', user: out.user.sub, role: out.user.role });
      sendRedirect(ctx.res, safeReturnTo(out.returnTo, home));
      return undefined;
    } catch (e) {
      if (e instanceof HttpError) audit('auth.login_failed', { via: 'sso', reason: (e.extra && e.extra.reason) || e.code });
      return sendSignInError(ctx, e);
    }
  });

  router.post('/api/auth/logout', (ctx) => {
    csrf(ctx);
    sessions.clear(ctx.res);
    audit('auth.logout', { user: who(ctx) });
    return { ok: true };
  });

  router.post('/api/auth/admin-token', async (ctx) => {
    csrf(ctx);
    const body = await ctx.json({ limit: 4096 });
    try {
      const a = await auth.loginWithAdminToken(ctx.req, ctx.res, body.token);
      audit('auth.login', { via: 'admin-token', role: 'admin' });
      return { ok: true, role: a.role, user: a.user, via: a.via };
    } catch (e) {
      if (e instanceof HttpError) audit('auth.login_failed', { via: 'admin-token', reason: e.code });
      throw e;
    }
  });

  const admin = { role: 'admin' };
  router.get('/api/admin/tokens', async (ctx) => {
    auth.requireRole(ctx.auth, 'admin');
    return { tokens: await tokens.list() };
  }, admin);

  router.post('/api/admin/tokens', async (ctx) => {
    auth.requireRole(ctx.auth, 'admin');
    csrf(ctx);
    const body = await ctx.json({ limit: 8192 });
    const out = await tokens.create({ name: body.name, role: body.role, expiresAt: body.expiresAt, createdBy: who(ctx) });
    audit('token.create', { id: out.id, name: out.record.name, role: out.record.role, by: who(ctx) });
    return out; // the only time the token itself is shown
  }, admin);

  router.delete('/api/admin/tokens/:id', async (ctx) => {
    auth.requireRole(ctx.auth, 'admin');
    csrf(ctx);
    if (!(await tokens.revoke(ctx.params.id))) throw new HttpError(404, 'That token was not found. It may have been removed already.', 'not_found');
    audit('token.revoke', { id: ctx.params.id, by: who(ctx) });
    return { ok: true };
  }, admin);
}
