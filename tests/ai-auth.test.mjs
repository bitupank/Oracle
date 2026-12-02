// Authentication layer tests: secretBox, sessions, API tokens, OIDC (against a real local mock provider), auth precedence and the HTTP routes.
// Local fixtures only; checks cover normal flows, configuration and rejection of invalid input.
import test, { after, before, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { HttpError, Router, readJson, sendError, sendJson } from '../server/lib/http.mjs';
import { createStore } from '../server/lib/store.mjs';
import { createSecretBox, hashToken, newToken, redact, safeEqual } from '../server/lib/secrets.mjs';
import { createSessions } from '../server/lib/session.mjs';
import { createOidc, safeReturnTo } from '../server/lib/oidc.mjs';
import { createTokenStore } from '../server/lib/tokens.mjs';
import { buildAuthRoutes, createAuth } from '../server/lib/auth.mjs';
import { BAD_TOKENS, startMockIdp } from './helpers/mock-idp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-auth-test-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const IS_WIN = process.platform === 'win32';
const ADMIN = 'admin-token-for-tests-0123456789abcdef';
const T0 = Date.UTC(2026, 11, 2, 12, 0, 0);
const TENANT = '11111111-2222-3333-4444-555555555555';
const OTHER_TENANT = '99999999-8888-7777-6666-555555555555';
const OID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const REDIRECT = 'http://oracle.test/oracle/api/auth/callback';

let dirCount = 0;
const freshDir = () => {
  const d = path.join(TMP, `t${++dirCount}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
function makeClock(start = T0) {
  const c = { t: start, now: () => c.t, advance: (sec) => { c.t += sec * 1000; } };
  return c;
}
const sec = (clock) => Math.floor(clock.now() / 1000);

// ---------- assertions ----------
function assertPlain(message) {
  assert.ok(!/node:internal|\.mjs:\d+|\n\s+at /.test(message), `message looks like a stack trace: ${message}`);
  assert.ok(message.length > 10 && message.length < 700, `message has an odd length: ${message}`);
}
async function expectError(work, { status, code, reason, message } = {}) {
  let err;
  try { await (typeof work === 'function' ? work() : work); } catch (e) { err = e; }
  assert.ok(err, 'expected an error, but nothing was thrown');
  assert.ok(err instanceof HttpError, `expected an HttpError, got: ${err && err.stack}`);
  if (status !== undefined) assert.equal(err.status, status, err.message);
  if (code !== undefined) assert.equal(err.code, code, err.message);
  if (reason !== undefined) assert.equal(err.extra && err.extra.reason, reason, err.message);
  if (message) assert.match(err.message, message);
  assertPlain(err.message);
  return err;
}
function spyOnTimingSafeEqual() {
  const original = crypto.timingSafeEqual;
  const spy = { calls: 0, restore: () => { crypto.timingSafeEqual = original; } };
  crypto.timingSafeEqual = (a, b) => { spy.calls++; return original(a, b); };
  return spy;
}

// ---------- fake requests and responses (for unit tests without sockets) ----------
function fakeReq({ ip = '203.0.113.9', host = 'oracle.example.com', headers = {}, raw } = {}) {
  const h = { host };
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = v;
  return { method: 'GET', url: '/', headers: h, socket: { remoteAddress: ip }, rawHeaders: raw };
}
function fakeRes() {
  const headers = new Map();
  return {
    headersSent: false,
    getHeader: (k) => headers.get(k.toLowerCase()),
    setHeader: (k, v) => headers.set(k.toLowerCase(), v),
    cookies: () => [].concat(headers.get('set-cookie') || []),
  };
}
const pair = (setCookie) => setCookie.split(';')[0];
const attr = (setCookie, name) => setCookie.split(';').map((s) => s.trim()).find((s) => s.toLowerCase().startsWith(`${name.toLowerCase()}=`))?.split('=').slice(1).join('=');
const hasFlag = (setCookie, flag) => setCookie.split(';').map((s) => s.trim().toLowerCase()).includes(flag.toLowerCase());
const cookieHeader = (setCookies) => setCookies.map(pair).join('; ');
const jarOf = (setCookies) => Object.fromEntries(setCookies.map((c) => { const p = pair(c); const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }));
const flip = (s, i) => `${s.slice(0, i)}${s[i] === 'A' ? 'B' : 'A'}${s.slice(i + 1)}`;

// ---------- building blocks ----------
const oidcFor = (idp, extra = {}) => ({
  issuer: idp.issuer, clientId: idp.clientId, clientSecret: idp.clientSecret, scopes: ['openid', 'profile', 'email'],
  allowedDomains: [], allowedEmails: [], allowedTenants: [], adminEmails: [], adminSubs: [], adminGroups: [], groupClaim: 'groups',
  requireEmailVerified: true, isEntra: false, label: 'Sign in with SSO', ...extra,
});

function buildStack(patch = {}, clock = makeClock()) {
  const dir = freshDir();
  const config = { basePath: '', publicUrl: '', trustProxy: false, secureCookies: false, adminToken: '', sessionTtlSec: 28800, oidc: null, proxyAuth: null, localAdmin: false, allowedOrigins: [], ...patch };
  const secretBox = createSecretBox({ keyFile: path.join(dir, 'secret.key') });
  const sessions = createSessions({ secretBox, ttlSec: config.sessionTtlSec, secure: config.secureCookies, cookieName: 'oracle_session', path: config.basePath || '/', now: clock.now });
  const oidc = config.oidc ? createOidc(config.oidc, { secretBox, now: clock.now }) : { enabled: false };
  const store = createStore(path.join(dir, 'data'));
  const tokens = createTokenStore({ store, secretBox, now: clock.now });
  const auth = createAuth({ config, secretBox, sessions, oidc, tokens, now: clock.now });
  return { dir, clock, config, secretBox, sessions, oidc, store, tokens, auth };
}

// The pipeline the real server uses: route match, authenticate, role check, handler, JSON out.
async function startApp(parts) {
  const { config, auth, sessions, oidc, tokens } = parts;
  const router = new Router();
  const audit = [];
  buildAuthRoutes(router, { auth, config, sessions, oidc, tokens, log: { audit: (event, data) => audit.push({ event, ...data }) } });
  router.get('/api/debug/headers', (ctx) => ({ headers: { ...ctx.req.headers }, raw: [...ctx.req.rawHeaders] }));
  router.get('/api/debug/member', (ctx) => { auth.requireRole(ctx.auth, 'member'); return { ok: true, role: ctx.auth.role }; });
  const base = config.basePath || '';
  const notFound = (res) => sendJson(res, 404, { error: { code: 'not_found', message: 'Not found.' } });
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let pathname = url.pathname;
      if (base) {
        if (pathname !== base && !pathname.startsWith(`${base}/`)) return notFound(res);
        pathname = pathname.slice(base.length) || '/';
      }
      const m = router.match(req.method, pathname);
      if (!m) return notFound(res);
      if (m.methodNotAllowed) return sendJson(res, 405, { error: { code: 'method_not_allowed', message: 'That method is not supported here.' } });
      const a = await auth.authenticate(req);
      const needs = m.meta.role || 'anonymous';
      if (needs !== 'anonymous') auth.requireRole(a, needs);
      const ctx = { req, res, url, params: m.params, query: Object.fromEntries(url.searchParams), auth: a, config, json: (o) => readJson(req, o) };
      const out = await m.handler(ctx);
      if (out !== undefined && !res.headersSent) sendJson(res, 200, out);
    } catch (e) {
      if (res.headersSent) res.destroy(); else sendError(res, e);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, base, audit, api: `${url}${base}`, close: async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); } };
}

const pathMatches = (reqPath, cookiePath) => reqPath === cookiePath || reqPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`);

// A tiny browser: cookie jar with Path matching, no automatic redirects, one request at a time.
class Browser {
  constructor() { this.jar = new Map(); }
  header(url) {
    const u = new URL(url);
    return [...this.jar.values()].filter((c) => pathMatches(u.pathname, c.path)).map((c) => `${c.name}=${c.value}`).join('; ');
  }
  absorb(res) {
    for (const line of res.headers.getSetCookie()) {
      const [first, ...rest] = line.split(';').map((s) => s.trim());
      const eq = first.indexOf('=');
      const attrs = Object.fromEntries(rest.map((a) => { const i = a.indexOf('='); return i < 0 ? [a.toLowerCase(), true] : [a.slice(0, i).toLowerCase(), a.slice(i + 1)]; }));
      const cookie = { name: first.slice(0, eq), value: first.slice(eq + 1), path: attrs.path || '/', attrs, line };
      if ('max-age' in attrs && Number(attrs['max-age']) <= 0) this.jar.delete(`${cookie.name}|${cookie.path}`);
      else this.jar.set(`${cookie.name}|${cookie.path}`, cookie);
    }
  }
  get(name) { return [...this.jar.values()].find((c) => c.name === name); }
  find(prefix) { return [...this.jar.values()].find((c) => c.name.startsWith(prefix)); }
  async request(url, init = {}) {
    const headers = { ...(init.headers || {}) };
    const cookie = this.header(url);
    if (cookie) headers.cookie = cookie;
    const res = await fetch(url, { ...init, headers, redirect: 'manual' });
    this.absorb(res);
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, location: res.headers.get('location'), get json() { return JSON.parse(text); } };
  }
  // Same-site JSON POST like the Oracle's own front end sends.
  post(app, route, body, extra = {}) {
    return this.request(`${app.api}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: app.url, 'x-oracle-client': '1', ...extra }, body: JSON.stringify(body ?? {}) });
  }
}

function rawRequest(url, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

// ======================================================================= secretBox
describe('secretBox', () => {
  const box = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });

  test('round trip with a fresh IV every time', () => {
    const text = 'sk-test 0123456789 tiếng Việt สวัสดี';
    const a = box.encrypt(text);
    assert.match(a, /^v1\.[A-Za-z0-9_-]+$/);
    assert.notEqual(box.encrypt(text), a);
    assert.equal(box.decrypt(a), text);
    assert.equal(box.decrypt(box.encrypt('')), '');
    assert.ok(!a.includes('tiếng') && !a.includes('0123456789'));
  });

  test('every single-character change to a ciphertext is detected', () => {
    const token = box.encrypt('provider key: do not leak');
    for (let i = 0; i < token.length; i++) {
      assert.throws(() => box.decrypt(flip(token, i)), (e) => e.code === 'decrypt_failed', `position ${i} was accepted`);
    }
    for (const bad of [token.slice(0, -1), `${token}A`, token.replace('v1.', 'v2.'), token.slice(3), '', 'v1.', 'v1.AAAA', `v1.${'A'.repeat(100)}`, null, undefined, 42, {}, ['x'], 'v1.' + 'A'.repeat(24)]) {
      assert.throws(() => box.decrypt(bad), (e) => e.code === 'decrypt_failed', `accepted ${String(bad).slice(0, 20)}`);
    }
  });

  test('a different spelling of the same bytes is refused too, so ciphertexts are not malleable', () => {
    const token = box.encrypt('x'); // 29 raw bytes: the last character carries unused bits, so alternative spellings exist
    const body = token.slice(3);
    const bytes = Buffer.from(body, 'base64url');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const variants = [...alphabet].filter((c) => c !== body.at(-1)).map((c) => body.slice(0, -1) + c).filter((v) => Buffer.from(v, 'base64url').equals(bytes));
    assert.ok(variants.length > 0, 'the test needs at least one alternative spelling');
    assert.equal(box.decrypt(token), 'x');
    for (const v of variants) assert.throws(() => box.decrypt(`v1.${v}`), (e) => e.code === 'decrypt_failed');
  });

  test('decryption errors are plain language and never contain the secret', () => {
    const token = box.encrypt('super secret');
    try { box.decrypt(flip(token, 20)); assert.fail('should throw'); } catch (e) {
      assertPlain(e.message);
      assert.ok(!e.message.includes('super secret') && !e.message.includes(token));
    }
  });

  test('a different key cannot decrypt, the same key can', () => {
    const a = createSecretBox({ key: 'a'.repeat(32) });
    const b = createSecretBox({ key: 'b'.repeat(32) });
    const a2 = createSecretBox({ key: 'a'.repeat(32) });
    const token = a.encrypt('hello');
    assert.throws(() => b.decrypt(token), (e) => e.code === 'decrypt_failed');
    assert.equal(a2.decrypt(token), 'hello');
    assert.equal(a.fingerprint, a2.fingerprint);
    assert.notEqual(a.fingerprint, b.fingerprint);
  });

  test('ciphertext is bound to its purpose', () => {
    const token = box.encrypt('payload', 'session');
    assert.equal(box.decrypt(token, 'session'), 'payload');
    for (const purpose of ['oidc-state', '', 'Session']) assert.throws(() => box.decrypt(token, purpose), (e) => e.code === 'decrypt_failed');
    assert.throws(() => box.decrypt(box.encrypt('x'), 'session'), (e) => e.code === 'decrypt_failed');
  });

  test('the key file is private (0600) and survives restarts', { skip: IS_WIN }, () => {
    const dir = path.join(freshDir(), 'nested', 'data');
    const file = path.join(dir, 'secret.key');
    const first = createSecretBox({ keyFile: file });
    assert.deepEqual(first.notes, [], 'the file is created private from the start, so nothing has to be tightened afterwards');
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
    assert.equal(first.source, 'file');
    const before = fs.readFileSync(file, 'utf8');
    const token = first.encrypt('persisted');
    const second = createSecretBox({ keyFile: file });
    assert.equal(second.decrypt(token), 'persisted');
    assert.equal(second.fingerprint, first.fingerprint);
    assert.equal(fs.readFileSync(file, 'utf8'), before);
    assert.ok(!fs.readdirSync(dir).some((n) => n.endsWith('.tmp')));
  });

  test('a key file readable by others is tightened to 0600 and reported', { skip: IS_WIN }, () => {
    const file = path.join(freshDir(), 'secret.key');
    createSecretBox({ keyFile: file });
    fs.chmodSync(file, 0o644);
    const again = createSecretBox({ keyFile: file });
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(again.notes.length, 1);
    assertPlain(again.notes[0]);
  });

  test('a damaged key file is refused and never silently replaced', () => {
    const file = path.join(freshDir(), 'secret.key');
    fs.writeFileSync(file, 'garbage', { mode: 0o600 });
    assert.throws(() => createSecretBox({ keyFile: file }), (e) => { assertPlain(e.message); return e.code === 'bad_key_file'; });
    assert.equal(fs.readFileSync(file, 'utf8'), 'garbage');
  });

  test('a configured key wins, must be long enough, and writes no file', () => {
    const file = path.join(freshDir(), 'secret.key');
    assert.throws(() => createSecretBox({ key: 'short', keyFile: file }), (e) => { assertPlain(e.message); return e.code === 'weak_key'; });
    const configured = createSecretBox({ key: 'k'.repeat(40), keyFile: file });
    assert.equal(configured.source, 'config');
    assert.ok(!fs.existsSync(file));
    assert.throws(() => createSecretBox({}), (e) => e.code === 'no_key');
    assert.equal(createSecretBox({ key: '   ', keyFile: file }).source, 'file');
  });

  test('the fingerprint is short and reveals nothing about the key', () => {
    const key = 'correct horse battery staple 42';
    const fp = createSecretBox({ key }).fingerprint;
    assert.match(fp, /^[0-9a-f]{12}$/);
    assert.ok(!key.includes(fp) && !Buffer.from(key).toString('hex').includes(fp));
  });

  test('token helpers: format, uniqueness, hash-only and redaction', () => {
    const t = newToken();
    assert.match(t, /^orc_[A-Za-z0-9_-]{43}$/);
    assert.match(newToken('mcp'), /^mcp_[A-Za-z0-9_-]{43}$/);
    assert.throws(() => newToken('Bad Prefix'));
    assert.equal(new Set(Array.from({ length: 500 }, () => newToken())).size, 500);
    assert.equal(hashToken(t), crypto.createHash('sha256').update(t).digest('hex'));
    assert.equal(box.hashToken(t), hashToken(t));
    const shown = redact(t);
    assert.ok(shown.length < 12 && !shown.includes(t.slice(8, 30)));
    assert.equal(redact('short'), '****');
    assert.equal(redact(undefined), '');
  });

  test('safeEqual compares in constant time through crypto.timingSafeEqual', () => {
    const spy = spyOnTimingSafeEqual();
    try {
      assert.equal(safeEqual('abc', 'abc'), true);
      assert.equal(safeEqual('abc', 'abd'), false);
      assert.equal(safeEqual('a', 'a-much-longer-value'), false);
      assert.equal(spy.calls, 3);
    } finally { spy.restore(); }
    assert.equal(safeEqual('', ''), true);
    for (const v of [null, undefined, 1, {}, []]) assert.equal(safeEqual(v, v), false);
  });
});

// ======================================================================= sessions
describe('sessions', () => {
  const USER = { sub: 'user-1', email: 'alice@example.com', name: 'Alice', role: 'member', via: 'oidc' };
  function make(opts = {}, clock = makeClock()) {
    const box = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });
    const sessions = createSessions({ secretBox: box, ttlSec: 3600, secure: false, cookieName: 'oracle_session', path: '/', now: clock.now, ...opts });
    return { box, clock, sessions };
  }
  const issue = (sessions, user = USER) => { const res = fakeRes(); sessions.issue(res, user); return res.cookies()[0]; };
  const reqWith = (cookie) => fakeReq({ headers: { cookie: pair(cookie) } });
  const valueOf = (cookie) => pair(cookie).split('=')[1];

  test('issue then read, with safe cookie attributes', () => {
    const { sessions } = make();
    const cookie = issue(sessions);
    assert.match(cookie, /^oracle_session=v1\./);
    assert.equal(attr(cookie, 'Path'), '/');
    assert.equal(attr(cookie, 'Max-Age'), '3600');
    assert.equal(attr(cookie, 'SameSite'), 'Lax');
    assert.ok(hasFlag(cookie, 'HttpOnly') && !hasFlag(cookie, 'Secure') && !/Domain=/i.test(cookie));
    const user = sessions.read(reqWith(cookie));
    assert.deepEqual({ sub: user.sub, email: user.email, name: user.name, role: user.role, via: user.via }, USER);
    assert.equal(user.exp - user.iat, 3600);
    assert.ok(user.sid.length >= 10);
    assert.ok(!cookie.includes('alice') && !Buffer.from(valueOf(cookie).slice(3), 'base64url').toString('latin1').includes('alice'));
  });

  test('Secure and the __Host- prefix only when secure and Path=/', () => {
    const root = make({ secure: true }).sessions;
    assert.equal(root.cookieName, '__Host-oracle_session');
    const c = issue(root);
    assert.ok(c.startsWith('__Host-oracle_session=') && hasFlag(c, 'Secure') && attr(c, 'Path') === '/' && !/Domain=/i.test(c));
    const sub = make({ secure: true, path: '/oracle' }).sessions;
    assert.equal(sub.cookieName, 'oracle_session');
    const s = issue(sub);
    assert.ok(hasFlag(s, 'Secure') && attr(s, 'Path') === '/oracle');
    const plain = issue(make({ path: '/oracle/' }).sessions);
    assert.ok(attr(plain, 'Path') === '/oracle' && !hasFlag(plain, 'Secure'));
  });

  test('changing any character of the cookie signs nobody in', () => {
    const { sessions } = make();
    const value = valueOf(issue(sessions));
    for (let i = 0; i < value.length; i++) {
      assert.equal(sessions.read(fakeReq({ headers: { cookie: `oracle_session=${flip(value, i)}` } })), null, `position ${i} was accepted`);
    }
    const stranger = valueOf(issue(make().sessions));
    for (const bad of ['', 'garbage', 'v1.', stranger, `${value}.`, value.slice(1)]) {
      assert.equal(sessions.read(fakeReq({ headers: { cookie: `oracle_session=${bad}` } })), null);
    }
    assert.equal(sessions.read(fakeReq()), null);
  });

  test('sessions expire, and cookies from the future are refused', () => {
    const { sessions, clock, box } = make({ ttlSec: 3600 });
    const cookie = issue(sessions);
    clock.advance(3599);
    assert.ok(sessions.read(reqWith(cookie)));
    clock.advance(2);
    assert.equal(sessions.read(reqWith(cookie)), null);
    const now = makeClock();
    const reader = createSessions({ secretBox: box, ttlSec: 3600, path: '/', now: now.now });
    const ahead = (secs) => createSessions({ secretBox: box, ttlSec: 3600, path: '/', now: () => now.now() + secs * 1000 });
    assert.ok(reader.read(reqWith(issue(ahead(30)))), 'a little clock skew is fine');
    assert.equal(reader.read(reqWith(issue(ahead(3600)))), null);
  });

  test('lowering the TTL also shortens sessions that already exist', () => {
    const { box, clock, sessions: long } = make({ ttlSec: 3600 });
    const short = createSessions({ secretBox: box, ttlSec: 600, path: '/', now: clock.now });
    const cookie = issue(long);
    clock.advance(700);
    assert.ok(long.read(reqWith(cookie)));
    assert.equal(short.read(reqWith(cookie)), null);
  });

  test('oversize cookies are ignored without even trying to decrypt', () => {
    const { box, clock } = make();
    let decrypts = 0;
    const counting = { ...box, decrypt: (...a) => { decrypts++; return box.decrypt(...a); } };
    const sessions = createSessions({ secretBox: counting, ttlSec: 3600, path: '/', now: clock.now });
    const good = issue(sessions);
    assert.equal(sessions.read(fakeReq({ headers: { cookie: `oracle_session=${'A'.repeat(5000)}` } })), null);
    assert.equal(sessions.read(fakeReq({ headers: { cookie: `oracle_session=${valueOf(good)}${'A'.repeat(5000)}` } })), null);
    assert.equal(decrypts, 0);
    assert.ok(sessions.read(reqWith(good)));
    assert.equal(decrypts, 1);
  });

  test('the cookie stays under 3.5 KB even with huge names', () => {
    const { sessions } = make();
    const huge = '\u20ac'.repeat(400);
    const cookie = issue(sessions, { sub: huge, email: huge, name: huge, role: 'admin', via: 'oidc' });
    assert.ok(valueOf(cookie).length < 3500, `cookie value is ${valueOf(cookie).length} characters`);
    const user = sessions.read(reqWith(cookie));
    assert.deepEqual([user.sub.length, user.email.length, user.name.length], [255, 254, 200]);
  });

  test('the first valid cookie wins when a browser sends several', () => {
    const { sessions } = make();
    const good = valueOf(issue(sessions));
    for (const header of [`oracle_session=garbage; oracle_session=${good}`, `oracle_session=${good}; oracle_session=garbage`]) {
      assert.equal(sessions.read(fakeReq({ headers: { cookie: header } })).sub, 'user-1');
    }
  });

  test('clear expires the cookie with the same scope', () => {
    const res = fakeRes();
    make({ secure: true, path: '/oracle' }).sessions.clear(res);
    const [c] = res.cookies();
    assert.ok(attr(c, 'Max-Age') === '0' && /Expires=Thu, 01 Jan 1970/.test(c) && attr(c, 'Path') === '/oracle' && hasFlag(c, 'Secure') && hasFlag(c, 'HttpOnly'));
  });

  test('control characters never reach the cookie, bad calls are refused', () => {
    const { sessions } = make();
    const user = sessions.read(reqWith(issue(sessions, { ...USER, name: 'Al\r\nice\u0000' })));
    assert.ok(!/[\u0000-\u001f]/.test(user.name));
    for (const bad of [{ ...USER, role: 'anonymous' }, { ...USER, role: 'owner' }, { ...USER, role: undefined }, { ...USER, sub: '' }, null]) {
      assert.throws(() => sessions.issue(fakeRes(), bad));
    }
    assert.throws(() => createSessions({ secretBox: make().box, cookieName: 'bad name;' }));
    for (const path of ['/a;Domain=evil.example', '/oracle ', '/a\nSample', '/caf\u00e9']) {
      assert.throws(() => createSessions({ secretBox: make().box, path }), /base path/, path);
    }
  });
});

// ======================================================================= API tokens
describe('API tokens', () => {
  function make(clock = makeClock()) {
    const dir = freshDir();
    const secretBox = createSecretBox({ keyFile: path.join(dir, 'secret.key') });
    const store = createStore(path.join(dir, 'data'));
    return { clock, secretBox, store, file: path.join(dir, 'data', 'tokens.json'), tokens: createTokenStore({ store, secretBox, now: clock.now }) };
  }

  test('the token is shown once and only its hash is stored', async () => {
    const { tokens, file } = make();
    const out = await tokens.create({ name: 'CI', role: 'member' });
    assert.match(out.token, /^orc_[A-Za-z0-9_-]{43}$/);
    assert.match(out.id, /^tok_/);
    assert.ok(!('hash' in out.record) && !('token' in out.record));
    const rows = await tokens.list();
    assert.equal(rows.length, 1);
    assert.ok(!('hash' in rows[0]) && !('token' in rows[0]));
    const raw = fs.readFileSync(file, 'utf8');
    assert.ok(!raw.includes(out.token), 'the plain token is in the file');
    for (let i = 0; i + 12 <= out.token.length; i++) assert.ok(!raw.includes(out.token.slice(i, i + 12)), `a piece of the token is in the file at ${i}`);
    assert.equal(JSON.parse(raw).tokens[0].hash, hashToken(out.token));
    if (!IS_WIN) assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  });

  test('verify accepts the real token and rejects look-alikes', async () => {
    const { tokens } = make();
    const out = await tokens.create({ name: 'CI', role: 'member' });
    const rec = await tokens.verify(out.token);
    assert.equal(rec.id, out.id);
    assert.equal(rec.role, 'member');
    assert.ok(!('hash' in rec));
    const t = out.token;
    const lookalikes = [flip(t, 10), t.slice(0, -1), `${t}A`, t.toUpperCase(), t.replace('orc_', 'xyz_'), t.slice(4), '', ` ${t}`, `${t} `, newToken(), `orc_${'A'.repeat(43)}`, 'a'.repeat(10_000), null, undefined, 1234, {}, [t]];
    for (const bad of lookalikes) assert.equal(await tokens.verify(bad), null, String(bad).slice(0, 30));
    await tokens.flush();
  });

  test('verify compares against every stored hash through timingSafeEqual', async () => {
    const { tokens } = make();
    const made = [];
    for (const n of ['a', 'b', 'c']) made.push(await tokens.create({ name: n, role: 'member' }));
    const spy = spyOnTimingSafeEqual();
    try {
      assert.ok(await tokens.verify(made[1].token));
      assert.equal(spy.calls, 3, 'a match must still look at all records');
      assert.equal(await tokens.verify(newToken()), null);
      assert.equal(spy.calls, 6);
      await tokens.verify('not-a-token');
      assert.equal(spy.calls, 6, 'junk is rejected before any lookup');
    } finally { spy.restore(); }
    await tokens.flush();
  });

  test('tokens expire, and bad expiry dates are refused', async () => {
    const clock = makeClock();
    const { tokens } = make(clock);
    const out = await tokens.create({ name: 'temp', role: 'member', expiresAt: new Date(clock.now() + 60_000).toISOString() });
    assert.ok(await tokens.verify(out.token));
    clock.advance(59);
    assert.ok(await tokens.verify(out.token));
    clock.advance(2);
    assert.equal(await tokens.verify(out.token), null);
    assert.equal((await tokens.list())[0].status, 'expired');
    for (const bad of [new Date(clock.now() - 1000).toISOString(), 'not a date', clock.now() - 5, new Date(clock.now() + 21 * 365 * 86_400_000).toISOString()]) {
      await expectError(tokens.create({ name: 'x', role: 'member', expiresAt: bad }), { status: 400, code: 'invalid_token_expiry' });
    }
    assert.ok((await tokens.create({ name: 'a', role: 'read', expiresAt: clock.now() + 5000 })).record.expiresAt);
    assert.ok((await tokens.create({ name: 'b', role: 'read', expiresAt: new Date(clock.now() + 5000) })).record.expiresAt);
    await tokens.flush();
  });

  test('revoked tokens stop working at once and stay revoked after a restart', async () => {
    const ctx = make();
    const out = await ctx.tokens.create({ name: 'r', role: 'admin' });
    const kept = await ctx.tokens.create({ name: 'kept', role: 'member' });
    assert.ok(await ctx.tokens.verify(out.token));
    assert.equal(await ctx.tokens.revoke(out.id), true);
    assert.equal(await ctx.tokens.verify(out.token), null);
    const restarted = createTokenStore({ store: ctx.store, secretBox: ctx.secretBox, now: ctx.clock.now });
    assert.equal(await restarted.verify(out.token), null);
    assert.ok(await restarted.verify(kept.token), 'other tokens survive a restart');
    const row = (await restarted.list()).find((r) => r.id === out.id);
    assert.equal(row.status, 'revoked');
    assert.ok(row.revokedAt);
    for (const id of ['', 'not-a-token-id', undefined, 12]) assert.equal(await ctx.tokens.revoke(id), false);
    assert.equal(await ctx.tokens.revoke(out.id), true, 'revoking twice is harmless');
    await restarted.flush();
    await ctx.tokens.flush();
  });

  test('names and roles are validated', async () => {
    const { tokens } = make();
    for (const name of [undefined, '', '   ', 'x'.repeat(81)]) await expectError(tokens.create({ name, role: 'member' }), { status: 400, code: 'invalid_token_name' });
    for (const role of [undefined, 'owner', 'root', 'ADMIN', 'anonymous', '']) await expectError(tokens.create({ name: 'n', role }), { status: 400, code: 'invalid_token_role' });
    const odd = await tokens.create({ name: 'line\r\nbreak', role: 'read' });
    assert.ok(!/[\r\n]/.test(odd.record.name));
    assert.equal(odd.record.role, 'read');
  });

  test('lastUsedAt is written at most once a minute', async () => {
    const clock = makeClock();
    const ctx = make(clock);
    let updates = 0;
    const counting = { ...ctx.store, update: (...a) => { updates++; return ctx.store.update(...a); } };
    const tokens = createTokenStore({ store: counting, secretBox: ctx.secretBox, now: clock.now });
    const out = await tokens.create({ name: 'u', role: 'member' });
    assert.equal(updates, 1);
    await tokens.verify(out.token);
    await tokens.flush();
    assert.equal(updates, 2);
    const first = (await tokens.list())[0].lastUsedAt;
    assert.equal(first, new Date(clock.now()).toISOString());
    clock.advance(30);
    await tokens.verify(out.token);
    await tokens.flush();
    assert.equal(updates, 2);
    clock.advance(31);
    await tokens.verify(out.token);
    await tokens.flush();
    assert.equal(updates, 3);
    assert.notEqual((await tokens.list())[0].lastUsedAt, first);
  });

  test('there is a limit on how many tokens exist, and parallel creates are not lost', async () => {
    const { tokens } = make();
    await Promise.all(Array.from({ length: 10 }, (_, i) => tokens.create({ name: `p${i}`, role: 'read' })));
    assert.equal((await tokens.list()).length, 10);
    for (let i = 10; i < 200; i++) await tokens.create({ name: `t${i}`, role: 'read' });
    await expectError(tokens.create({ name: 'one too many', role: 'read' }), { status: 400, code: 'too_many_tokens' });
  });
});

// ======================================================================= return path
describe('return path (open redirect protection)', () => {
  const FALLBACK = '/start/';
  test('an external URL or missing return path uses the local fallback', () => {
    for (const value of ['https://outside.example.test/', null, '']) assert.equal(safeReturnTo(value, FALLBACK), FALLBACK);
  });

  test('ordinary same-site paths pass through unchanged', () => {
    for (const ok of ['/', '/ai/', '/ai/chat/?q=hello%20world#top', '/oracle/ai/knowledge/', '/a/b/c.html', '/search?q=a&b=c', '/a;b=c', '/@user', '/p/with-dash_and.dot~tilde', '/a/../b']) {
      assert.equal(safeReturnTo(ok, FALLBACK), ok);
    }
  });
});

// ======================================================================= OIDC, against the local mock provider
const viaFetch = async (url, init = {}) => {
  const res = await fetch(url, { ...init, redirect: 'manual' });
  let json = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, json };
};
const stateCookieName = (jar) => Object.keys(jar).find((k) => k.includes('oracle_oidc_'));
const b64sha = (s) => crypto.createHash('sha256').update(s).digest('base64url');

// setup(): an oidc instance wired to the mock provider and a shared clock. begin(): start a sign-in and let the provider send us back.
function oidcKit(getIdp) {
  function setup(extra = {}, { clock = makeClock(), fetchJson } = {}) {
    getIdp().configure({ now: clock.now });
    const secretBox = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });
    const oidc = createOidc(oidcFor(getIdp(), extra), { secretBox, now: clock.now, ...(fetchJson ? { fetchJson } : {}) });
    return { clock, secretBox, oidc };
  }
  async function begin(s, { redirectUri = REDIRECT, returnTo = '/ai/' } = {}) {
    getIdp().addRedirectUri(redirectUri);
    const start = await s.oidc.startLogin({ redirectUri, returnTo });
    const res = await fetch(start.location, { redirect: 'manual' });
    await res.text();
    assert.equal(res.status, 302);
    const query = Object.fromEntries(new URL(res.headers.get('location')).searchParams);
    const cookies = jarOf(start.setCookies);
    return {
      start, query, cookies, redirectUri,
      finish: (over = {}) => s.oidc.handleCallback({ query: over.query ?? query, cookies: over.cookies ?? cookies, redirectUri: over.redirectUri ?? redirectUri }),
    };
  }
  return { setup, begin, login: async (s, opts) => (await begin(s, opts)).finish() };
}

describe('OIDC: configuration, discovery and the authorization request', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());
  const { setup, begin } = oidcKit(() => idp);

  test('configuration problems are explained in plain language', () => {
    const secretBox = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });
    const build = (o) => createOidc(oidcFor(idp, o), { secretBox });
    const cases = [
      [{ issuer: 'http://idp.example.com' }, /https/], [{ issuer: 'ftp://idp.example.com' }, /web address/], [{ issuer: 'https://idp.example.com/?a=1' }, /web address/],
      [{ issuer: 'not a url' }, /web address/], [{ issuer: '' }, /web address/], [{ clientId: '' }, /client ID/], [{ clientId: undefined }, /client ID/],
    ];
    for (const [bad, pattern] of cases) assert.throws(() => build(bad), (e) => { assertPlain(e.message); return pattern.test(e.message); });
    for (const ok of ['https://login.example.com', 'http://localhost:8080', 'http://127.0.0.1:9', 'https://tenant.auth0.com/']) assert.doesNotThrow(() => build({ issuer: ok }));
    assert.throws(() => createOidc(oidcFor(idp), {}), /secret box/i);
    assert.equal(build({ label: '' }).label, 'Sign in with SSO');
    assert.equal(build({ label: 'Sign in with Contoso' }).label, 'Sign in with Contoso');
  });

  test('without configuration SSO is off and says so', async () => {
    const off = createOidc(null, {});
    assert.equal(off.enabled, false);
    await expectError(off.startLogin({ redirectUri: REDIRECT }), { status: 404, code: 'sso_disabled' });
    await expectError(off.handleCallback({}), { status: 404, code: 'sso_disabled' });
  });

  test('discovery whose issuer differs from the configured one is refused (and not cached)', async () => {
    const s = setup();
    idp.configure({ discovery: { issuer: 'https://evil.example' } });
    const err = await expectError(s.oidc.startLogin({ redirectUri: REDIRECT }), { status: 502, code: 'sso_issuer_mismatch' });
    assert.ok(err.message.includes('https://evil.example') && err.message.includes(idp.issuer));
    await expectError(s.oidc.discovery(), { code: 'sso_issuer_mismatch' });
    idp.configure({ discovery: {} });
    assert.ok((await s.oidc.startLogin({ redirectUri: REDIRECT })).location.startsWith(`${idp.url}/authorize?`));
  });

  test('the issuer must match exactly, including a trailing slash (Auth0 style)', async () => {
    idp.configure({ issuerPath: '/' });
    assert.equal(idp.issuer, `${idp.url}/`);
    const exact = setup();
    assert.equal(exact.oidc.enabled, true);
    const out = await (async () => { const f = await begin(exact); return exact.oidc.handleCallback({ query: f.query, cookies: f.cookies, redirectUri: f.redirectUri }); })();
    assert.equal(out.user.sub, 'user-1');
    const trimmed = setup({ issuer: idp.url });
    await expectError(trimmed.oidc.startLogin({ redirectUri: REDIRECT }), { code: 'sso_issuer_mismatch' });
    idp.reset();
    const withSlash = setup({ issuer: `${idp.url}/` });
    await expectError(withSlash.oidc.startLogin({ redirectUri: REDIRECT }), { code: 'sso_issuer_mismatch' });
  });

  test('unsafe or incomplete discovery documents are refused', async () => {
    const cases = [
      { jwks_uri: 'not a URL' }, { token_endpoint: '' },
      { code_challenge_methods_supported: ['plain'] }, { response_types_supported: ['token'] }, { grant_types_supported: ['implicit'] },
      { id_token_signing_alg_values_supported: ['not-supported', 'none'] },
    ];
    for (const doc of cases) {
      idp.reset();
      idp.configure({ discovery: doc });
      const s = setup();
      await expectError(s.oidc.startLogin({ redirectUri: REDIRECT }), { status: 502, code: 'sso_discovery_invalid' });
    }
  });

  test('provider outages and junk documents give plain errors', async () => {
    const down = setup({}, { fetchJson: async () => { throw new Error('ECONNREFUSED secret-host.internal'); } });
    const err = await expectError(down.oidc.startLogin({ redirectUri: REDIRECT }), { status: 502, code: 'sso_unreachable' });
    assert.ok(!err.message.includes('secret-host'));
    for (const reply of [{ status: 500, json: null }, { status: 200, json: [] }, { status: 200, json: 'text' }, { status: 302, json: null }]) {
      const s = setup({}, { fetchJson: async () => reply });
      await expectError(s.oidc.startLogin({ redirectUri: REDIRECT }), { status: 502, code: 'sso_discovery_failed' });
    }
  });

  test('discovery is cached for an hour', async () => {
    const s = setup();
    await begin(s);
    await begin(s);
    assert.equal(idp.requestsTo('/.well-known/openid-configuration').length, 1);
    s.clock.advance(3601);
    await begin(s);
    assert.equal(idp.requestsTo('/.well-known/openid-configuration').length, 2);
  });

  test('the authorization request carries PKCE S256, state, nonce and the openid scope', async () => {
    const s = setup({ scopes: ['profile'] });
    const a = await begin(s);
    const b = await begin(s);
    const loc = new URL(a.start.location);
    const q = loc.searchParams;
    assert.equal(`${loc.origin}${loc.pathname}`, `${idp.url}/authorize`);
    assert.deepEqual([q.get('response_type'), q.get('client_id'), q.get('redirect_uri'), q.get('scope'), q.get('code_challenge_method')], ['code', idp.clientId, REDIRECT, 'openid profile', 'S256']);
    assert.match(q.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
    assert.ok(q.get('state').length >= 30 && q.get('nonce').length >= 30);
    const q2 = new URL(b.start.location).searchParams;
    for (const k of ['state', 'nonce', 'code_challenge']) assert.notEqual(q.get(k), q2.get(k), `${k} must be fresh for every sign-in`);
    assert.ok(!/id_token|access_token|client_secret/.test(a.start.location));
    const [cookie] = a.start.setCookies;
    assert.ok(cookie.startsWith('oracle_oidc_') && hasFlag(cookie, 'HttpOnly') && !hasFlag(cookie, 'Secure'));
    assert.deepEqual([attr(cookie, 'SameSite'), attr(cookie, 'Max-Age'), attr(cookie, 'Path')], ['Lax', '600', '/oracle/api/auth/callback']);
    const value = decodeURIComponent(pair(cookie).split('=')[1]);
    for (const secret of [q.get('state'), q.get('nonce')]) assert.ok(!value.includes(secret), 'the cookie must be encrypted');
    const payload = JSON.parse(s.secretBox.decrypt(value, 'oidc-state'));
    assert.deepEqual([payload.s, payload.n, payload.r, payload.u, payload.v], [q.get('state'), q.get('nonce'), '/ai/', REDIRECT, 1]);
    assert.equal(b64sha(payload.c), q.get('code_challenge'), 'the challenge is the S256 hash of the stored verifier');
    assert.ok(payload.c.length >= 43 && !value.includes(payload.c));
    assert.equal(payload.exp - payload.iat, 600);
  });

  test('https return addresses get a Secure, __Secure- prefixed state cookie scoped to the callback', async () => {
    const s = setup();
    const { start } = await begin(s, { redirectUri: 'https://oracle.example.com/api/auth/callback' });
    const [cookie] = start.setCookies;
    assert.ok(cookie.startsWith('__Secure-oracle_oidc_') && hasFlag(cookie, 'Secure') && attr(cookie, 'Path') === '/api/auth/callback');
  });

  test('return addresses must be plain web addresses', async () => {
    const s = setup();
    for (const bad of ['not a URL', 'ftp://example.test/return', undefined, 42]) {
      await expectError(s.oidc.startLogin({ redirectUri: bad }), { status: 400, code: 'bad_host' });
      await expectError(s.oidc.handleCallback({ redirectUri: bad, query: {}, cookies: {} }), { status: 400, code: 'bad_host' });
    }
  });
});

describe('OIDC: the callback', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());
  const { setup, begin, login } = oidcKit(() => idp);
  const tokenRequests = () => idp.requestsTo('/token');
  const expectCleared = (err) => {
    assert.equal(err.clearCookies && err.clearCookies.length, 1, 'the one-time cookie must be cleared');
    assert.equal(attr(err.clearCookies[0], 'Max-Age'), '0');
  };

  test('happy path: PKCE and client authentication are used, and no token is kept', async () => {
    const s = setup();
    const flow = await begin(s);
    assert.ok(!('error' in flow.query), 'the provider insists on PKCE; the request satisfied it');
    const out = await flow.finish();
    assert.deepEqual(out.user, { sub: 'user-1', email: 'alice@example.com', name: 'Alice Example', groups: [], role: 'member' });
    assert.equal(out.returnTo, '/ai/');
    assert.equal(out.clearCookies.length, 1);
    assert.equal(attr(out.clearCookies[0], 'Max-Age'), '0');
    assert.ok(out.clearCookies[0].startsWith(`${stateCookieName(flow.cookies)}=`));
    assert.ok(!/mock-access|eyJ|access_token|id_token/.test(JSON.stringify(out)), 'no token may be returned');
    const [req] = tokenRequests();
    assert.equal(Buffer.from(req.headers.authorization.slice(6), 'base64').toString(), `${idp.clientId}:${idp.clientSecret}`);
    assert.ok(!('client_secret' in req.form));
    assert.deepEqual([req.form.grant_type, req.form.redirect_uri], ['authorization_code', REDIRECT]);
    assert.equal(b64sha(req.form.code_verifier), new URL(flow.start.location).searchParams.get('code_challenge'));
    assert.equal(req.headers['content-type'], 'application/x-www-form-urlencoded');
  });

  for (const [label, patch] of [['RS256', {}], ['ES256', { signWith: 'ec' }], ['PS256', { rsaAlg: 'PS256' }], ['RS256 from a key set without alg members', { omitAlg: true }]]) {
    test(`accepts ${label} ID tokens`, async () => {
      idp.configure(patch);
      assert.equal((await login(setup())).user.sub, 'user-1');
    });
  }

  test('client_secret_post is used when the provider only offers that', async () => {
    idp.configure({ authMethods: ['client_secret_post'], advertisedAuthMethods: ['client_secret_post'] });
    await login(setup());
    const [req] = tokenRequests();
    assert.equal(req.headers.authorization, undefined);
    assert.deepEqual([req.form.client_id, req.form.client_secret], [idp.clientId, idp.clientSecret]);
  });

  test('public clients send no secret, only PKCE', async () => {
    idp.configure({ authMethods: ['none'] });
    await login(setup({ clientSecret: '' }));
    const [req] = tokenRequests();
    assert.ok(req.headers.authorization === undefined && !('client_secret' in req.form) && req.form.client_id === idp.clientId && req.form.code_verifier);
  });

  test('a wrong client secret is refused by the provider and never echoed back', async () => {
    const err = await expectError(login(setup({ clientSecret: 'WRONG-SECRET-VALUE-123' })), { status: 502, code: 'sso_token_rejected', reason: 'invalid_client' });
    assert.ok(!err.message.includes('WRONG-SECRET-VALUE-123') && !err.message.includes(idp.clientSecret));
    expectCleared(err);
  });

  test('secrets with special characters survive Basic authentication', async () => {
    idp.configure({ clientSecret: 'p@ss:w/rd+~% \u00e9&=;' });
    await login(setup());
    assert.equal(tokenRequests().length, 1);
  });

  const stateFailures = {
    'a missing state parameter': { make: (f) => ({ query: { code: f.query.code } }), reason: 'missing_state' },
    'an invalid state': { make: (f) => ({ query: { ...f.query, state: '?' } }), reason: 'missing_state' },
    'repeated state parameters': { make: (f) => ({ query: { ...f.query, state: [f.query.state, 'x'] } }), reason: 'missing_state' },
    'a state that matches no cookie': { make: (f) => ({ query: { ...f.query, state: flip(f.query.state, 3) } }), reason: 'no_cookie' },
    'no cookie at all': { make: () => ({ cookies: {} }), reason: 'no_cookie' },
    'a tampered cookie': { make: (f, n) => ({ cookies: { [n]: flip(f.cookies[n], 40) } }), reason: 'bad_cookie' },
    'a truncated cookie': { make: (f, n) => ({ cookies: { [n]: f.cookies[n].slice(0, -4) } }), reason: 'bad_cookie' },
    'a different return address': { make: () => ({ redirectUri: 'http://oracle.test/other/callback' }), reason: 'redirect_mismatch' },
  };
  for (const [label, { make, reason }] of Object.entries(stateFailures)) {
    test(`refuses ${label}`, async () => {
      const s = setup();
      const flow = await begin(s);
      const err = await expectError(flow.finish(make(flow, stateCookieName(flow.cookies), s)), { status: 400, code: 'sso_state_invalid', reason });
      if (reason !== 'missing_state') expectCleared(err);
      assert.equal(tokenRequests().length, 0, 'the provider must not be contacted');
      assert.equal((await flow.finish()).user.sub, 'user-1', 'a bad attempt does not burn the genuine sign-in');
    });
  }

  test('the sign-in must be finished within 10 minutes', async () => {
    const fresh = setup();
    const flow = await begin(fresh);
    fresh.clock.advance(599);
    assert.equal((await flow.finish()).user.sub, 'user-1');
    const late = setup();
    const slow = await begin(late);
    late.clock.advance(601);
    expectCleared(await expectError(slow.finish(), { status: 400, code: 'sso_state_invalid', reason: 'expired' }));
    assert.equal(tokenRequests().length, 1, 'only the first sign-in reached the provider');
  });

  test('two sign-ins can be open at once, each with its own cookie', async () => {
    const s = setup();
    const a = await begin(s, { returnTo: '/a/' });
    const b = await begin(s, { returnTo: '/b/' });
    const jar = { ...a.cookies, ...b.cookies };
    assert.equal((await b.finish({ cookies: jar })).returnTo, '/b/');
    assert.equal((await a.finish({ cookies: jar })).returnTo, '/a/');
  });

  test('accepts a URLSearchParams query and a raw Cookie header', async () => {
    const s = setup();
    const flow = await begin(s);
    const header = Object.entries(flow.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    assert.equal((await flow.finish({ query: new URLSearchParams(flow.query), cookies: header })).user.sub, 'user-1');
  });

  test('a provider that declines is reported in plain language, with no token request', async () => {
    idp.configure({ authorizeError: { error: 'access_denied', description: 'Example decline\nplease try later' } });
    const s = setup();
    const flow = await begin(s);
    assert.equal(flow.query.error, 'access_denied');
    const err = await expectError(flow.finish(), { status: 401, code: 'sso_declined', reason: 'access_denied' });
    assert.match(err.message, /Example decline please try later/);
    assert.doesNotMatch(err.message, /[\r\n]/);
    expectCleared(err);
    assert.equal(tokenRequests().length, 0);
    const odd = await begin(setup());
    const err2 = await expectError(() => odd.finish({ query: { state: odd.query.state, error: '<note>' } }), { code: 'sso_declined', reason: 'error' });
    assert.ok(!/[<>\r\n]/.test(err2.message));
  });

  test('a callback without a code is refused', async () => {
    const flow = await begin(setup());
    for (const code of [undefined, '', ['a', 'b'], 'x'.repeat(5000)]) {
      const f = await begin(setup());
      await expectError(f.finish({ query: { state: f.query.state, code } }), { status: 400, code: 'sso_no_code' });
    }
    assert.equal((await flow.finish()).user.sub, 'user-1');
  });

  test('a redirect from the token endpoint is not followed, so credentials stay where they were sent', async () => {
    idp.configure({ tokenRedirect: true });
    await expectError(login(setup()), { status: 502, code: 'sso_token_rejected', message: /HTTP 307/ });
    assert.equal(idp.requestsTo('/token-elsewhere').length, 0);
  });

  test('provider failures give plain errors', async () => {
    idp.configure({ tokenFailure: 500 });
    await expectError(login(setup()), { status: 502, code: 'sso_token_rejected', message: /did not accept the sign-in \(server_error\)/ });
    idp.configure({ tokenFailure: 0, omitIdToken: true });
    await expectError(login(setup()), { status: 502, code: 'sso_no_id_token' });
    const unreachable = setup({}, { fetchJson: async (url, init) => { if (init && init.method === 'POST') throw new Error('socket hang up'); return viaFetch(url, init); } });
    idp.configure({ omitIdToken: false });
    await expectError(login(unreachable), { status: 502, code: 'sso_unreachable' });
  });
});

describe('OIDC: ID token validation', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());
  const { setup, begin, login } = oidcKit(() => idp);
  const jwksRequests = () => idp.requestsTo('/jwks').length;

  const REJECTED = [
    ['unknown-kid', 'unknown_kid'], ['wrong-iss', 'iss_mismatch'], ['wrong-aud', 'aud_mismatch'],
    ['azp-mismatch', 'azp_mismatch'], ['multi-aud-no-azp', 'azp_mismatch'], ['single-aud-wrong-azp', 'azp_mismatch'],
    ['aud-array-without-client', 'aud_mismatch'], ['expired', 'expired'], ['expired-beyond-leeway', 'expired'],
    ['not-yet-valid', 'not_yet_valid'], ['iat-future', 'not_yet_valid'], ['no-exp', 'missing_claim'],
    ['no-iat', 'missing_claim'], ['wrong-nonce', 'nonce_mismatch'], ['missing-nonce', 'nonce_mismatch'],
    ['email-unverified', 'email_unverified'], ['no-sub', 'missing_claim'], ['crit-header', 'unsupported_header'],
    ['typ-at-jwt', 'unsupported_header'],
  ];

  test('every bad-token switch of the mock provider has a rejection test', () => {
    assert.deepEqual(REJECTED.map((r) => r[0]).sort(), [...BAD_TOKENS].sort());
  });
  for (const [bad, reason] of REJECTED) {
    test(`rejects an ID token with ${bad}`, async () => {
      idp.configure({ bad });
      const err = await expectError(login(setup()), { status: reason === 'email_unverified' ? 403 : 401, code: 'id_token_invalid', reason });
      assert.equal(err.clearCookies.length, 1);
      assert.equal(tokenCount(), 1, 'the code was exchanged, the token was then refused');
    });
  }
  const tokenCount = () => idp.requestsTo('/token').length;

  test('unusual but valid tokens are accepted: inside the leeway, several audiences with azp', async () => {
    const t = Math.floor(T0 / 1000);
    for (const claims of [{ exp: t - 60 }, { nbf: t + 60 }, { iat: t + 60 }, { aud: [idp.clientId] }, { aud: [idp.clientId, 'other'], azp: idp.clientId }, { azp: idp.clientId }]) {
      idp.reset();
      idp.configure({ claims });
      assert.equal((await login(setup())).user.sub, 'user-1', JSON.stringify(claims));
    }
  });

  test('a token without a key id is only accepted when exactly one key could have signed it', async () => {
    idp.configure({ bad: 'no-kid' });
    assert.equal((await login(setup())).user.sub, 'user-1');
    idp.reset();
    idp.rotateKeys({ keepOld: true });
    idp.configure({ bad: 'no-kid' });
    await expectError(login(setup()), { code: 'id_token_invalid', reason: 'unknown_kid' });
  });

  test('a rotated signing key is picked up by one refresh', async () => {
    const s = setup();
    await login(s);
    assert.equal(jwksRequests(), 1);
    idp.rotateKeys();
    s.clock.advance(11);
    assert.equal((await login(s)).user.sub, 'user-1');
    assert.equal(jwksRequests(), 2);
    await login(s);
    assert.equal(jwksRequests(), 2, 'the new key is cached now');
  });

  test('unknown keys are re-fetched at most once every 10 seconds', async () => {
    const s = setup();
    await login(s);
    idp.rotateKeys();
    s.clock.advance(5);
    await expectError(login(s), { reason: 'unknown_kid' });
    assert.equal(jwksRequests(), 1, 'too soon to ask the provider again');
    s.clock.advance(6);
    await login(s);
    assert.equal(jwksRequests(), 2);
  });

  test('keys are cached for an hour', async () => {
    const s = setup();
    await login(s);
    await login(s);
    assert.equal(jwksRequests(), 1);
    s.clock.advance(3601);
    await login(s);
    assert.equal(jwksRequests(), 2);
  });

  test('unusable key sets are refused', async () => {
    const weak = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ format: 'jwk' });
    const sets = [
      { status: 200, json: { keys: [{ kty: 'oct', k: 'AAAA' }, { kty: 'RSA', n: 'AQAB', e: 'AQAB' }, null, 'x'] } },
      { status: 200, json: { keys: [{ ...weak, kid: 'weak', use: 'sig' }] } },
      { status: 200, json: { keys: [{ ...idp.jwks().keys[0], use: 'enc' }] } },
      { status: 200, json: { keys: [{ ...idp.jwks().keys[0], key_ops: ['encrypt'] }] } },
      { status: 200, json: { nope: true } },
      { status: 500, json: null },
    ];
    for (const reply of sets) {
      const s = setup({}, { fetchJson: async (url, init) => (url.endsWith('/jwks') ? reply : viaFetch(url, init)) });
      await expectError(login(s), { status: 502, code: 'sso_keys_unavailable' });
    }
  });

  const skewed = (ms, patch = {}) => { const s = setup(); idp.configure({ now: () => s.clock.now() + ms, ...patch }); return login(s); };
  test('clock differences up to two minutes are tolerated', async () => {
    assert.equal((await skewed(100_000)).user.sub, 'user-1');
    assert.equal((await skewed(-(3600 + 60) * 1000)).user.sub, 'user-1');
  });
  test('larger clock differences are refused', async () => {
    await expectError(skewed(200_000), { reason: 'not_yet_valid' });
    await expectError(skewed(-(3600 + 200) * 1000), { reason: 'expired' });
  });

  const POLICY = [
    ['domain allowed', { allowedDomains: ['example.com'] }, { email: 'alice@example.com' }, 'ok'],
    ['domain, upper-case address', { allowedDomains: ['example.com'] }, { email: 'Alice@EXAMPLE.com' }, 'ok'],
    ['domain with a leading @ in the settings', { allowedDomains: ['@example.com'] }, {}, 'ok'],
    ['another domain', { allowedDomains: ['example.com'] }, { email: 'bob@evil.com' }, 'not_allowed'],
    ['look-alike suffix', { allowedDomains: ['example.com'] }, { email: 'x@evilexample.com' }, 'not_allowed'],
    ['look-alike prefix', { allowedDomains: ['example.com'] }, { email: 'x@example.com.evil.com' }, 'not_allowed'],
    ['sub-domain', { allowedDomains: ['example.com'] }, { email: 'x@sub.example.com' }, 'not_allowed'],
    ['trailing dot', { allowedDomains: ['example.com'] }, { email: 'x@example.com.' }, 'not_allowed'],
    ['two @ signs', { allowedDomains: ['example.com'] }, { email: 'a@evil.com@example.com' }, 'email_missing'],
    ['no email at all', { allowedDomains: ['example.com'] }, { email: undefined }, 'email_missing'],
    ['an email address on the list', { allowedEmails: ['carol@else.org'] }, { email: 'Carol@Else.org' }, 'ok'],
    ['an email address not on the list', { allowedEmails: ['carol@else.org'] }, { email: 'dave@else.org' }, 'not_allowed'],
    ['either list may match', { allowedEmails: ['carol@else.org'], allowedDomains: ['example.com'] }, { email: 'alice@example.com' }, 'ok'],
    ['no lists: any verified user', {}, { email: 'anyone@anywhere.net' }, 'ok'],
    ['no lists and no email', {}, { email: undefined, email_verified: undefined }, 'ok'],
    ['unverified email', {}, { email_verified: false }, 'email_unverified'],
    ['verification missing', {}, { email_verified: undefined }, 'email_unverified'],
    ['verified as the text "true"', {}, { email_verified: 'true' }, 'ok'],
    ['verified as the text "false"', {}, { email_verified: 'false' }, 'email_unverified'],
    ['verified as the number 1', {}, { email_verified: 1 }, 'email_unverified'],
    ['verified as "yes"', {}, { email_verified: 'yes' }, 'email_unverified'],
    ['verification switched off', { requireEmailVerified: false }, { email_verified: undefined }, 'ok'],
    ['unverified with verification off', { requireEmailVerified: false }, { email_verified: false }, 'ok'],
    ['an unverified email cannot pass an allow-list', { allowedDomains: ['example.com'] }, { email_verified: false }, 'email_unverified'],
  ];
  for (const [label, extra, user, expected] of POLICY) {
    test(`policy: ${label}`, async () => {
      idp.setUser(user);
      const run = login(setup(extra));
      if (expected === 'ok') { assert.equal((await run).user.sub, 'user-1'); return; }
      await expectError(run, { status: expected === 'email_missing' ? 401 : 403, reason: expected });
    });
  }

  const ROLES = [
    ['admin by email', { adminEmails: ['ALICE@example.com'] }, {}, 'admin'],
    ['not an admin', { adminEmails: ['someone@else.org'] }, {}, 'member'],
    ['admin by group', { adminGroups: ['oracle-admins'] }, { groups: ['staff', 'oracle-admins'] }, 'admin'],
    ['group names are case-sensitive', { adminGroups: ['Oracle-Admins'] }, { groups: ['oracle-admins'] }, 'member'],
    ['GUID groups ignore case', { adminGroups: ['AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'] }, { groups: [OID] }, 'admin'],
    ['groups given as one text', { adminGroups: ['ops'] }, { groups: 'ops' }, 'admin'],
    ['a named group claim', { adminGroups: ['ops'], groupClaim: 'teams' }, { teams: ['ops'] }, 'admin'],
    ['a nested group claim (Keycloak)', { adminGroups: ['ops'], groupClaim: 'realm_access.roles' }, { realm_access: { roles: ['ops'] } }, 'admin'],
    ['the roles claim counts too', { adminGroups: ['Oracle.Admin'] }, { roles: ['Oracle.Admin'] }, 'admin'],
    ['the groups claim counts when another claim is named', { adminGroups: ['ops'], groupClaim: 'teams' }, { groups: ['ops'] }, 'admin'],
    ['non-text group entries are ignored', { adminGroups: ['ops'] }, { groups: [1, null, {}, ['ops']] }, 'member'],
    ['admin by sub', { adminSubs: ['user-1'] }, {}, 'admin'],
    ['somebody else is the admin by sub', { adminSubs: ['user-2'] }, {}, 'member'],
  ];
  for (const [label, extra, user, role] of ROLES) {
    test(`role: ${label}`, async () => {
      idp.setUser(user);
      assert.equal((await login(setup(extra))).user.role, role);
    });
  }

  test('names and addresses are cleaned up', async () => {
    idp.setUser({ name: undefined, preferred_username: undefined, email: ' Alice.Smith@Example.COM ', groups: Array.from({ length: 600 }, (_, i) => `g${i}`) });
    const out = await login(setup());
    assert.deepEqual([out.user.email, out.user.name, out.user.groups.length], ['alice.smith@example.com', 'alice.smith', 50]);
    idp.setUser({ name: 'Al\r\nice\u0000 <b>', groups: undefined });
    const odd = (await login(setup())).user.name;
    assert.ok(!/[\u0000-\u001f]/.test(odd) && odd.startsWith('Al') && odd.includes('ice'));
  });

  test('nothing is written to the console, even when sign-in fails', async () => {
    const written = [];
    const saved = {};
    for (const m of ['log', 'info', 'warn', 'error', 'debug']) { saved[m] = console[m]; console[m] = (...a) => written.push(a.join(' ')); }
    try {
      await login(setup());
      idp.configure({ bad: 'expired' });
      await expectError(login(setup()), { reason: 'expired' });
      idp.configure({ bad: null, tokenFailure: 500 });
      await expectError(login(setup()), { code: 'sso_token_rejected' });
    } finally {
      for (const m of Object.keys(saved)) console[m] = saved[m];
    }
    assert.deepEqual(written, []);
  });
});

describe('OIDC: Microsoft Entra, multi-tenant issuers and Google', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());
  const { setup, login } = oidcKit(() => idp);
  const CONSUMERS = '9188040d-6c67-4c5b-b112-36a304b66dad';
  const entra = (extra = {}) => ({ isEntra: true, requireEmailVerified: false, ...extra });
  const entraUser = (user = {}) => idp.setUser({ sub: 'entra-sub', tid: TENANT, oid: OID, email: 'alice@contoso.com', email_verified: undefined, name: 'Alice', ...user });
  // Single tenant: the tenant id is in the issuer path. Multi-tenant: the provider publishes a {tenantid} template.
  const singleTenant = (user) => { idp.configure({ issuerPath: `/${TENANT}/v2.0` }); entraUser(user); };
  const multi = (user, extra) => {
    idp.configure({ issuerPath: '/organizations/v2.0', tenantTemplate: true });
    entraUser(user);
    return setup(entra({ allowedTenants: [TENANT], ...extra }));
  };

  test('Entra without email_verified is accepted', async () => {
    singleTenant();
    const out = await login(setup(entra()));
    assert.deepEqual(out.user, { sub: `${TENANT}:${OID}`, email: 'alice@contoso.com', name: 'Alice', groups: [], role: 'member' });
  });

  test('a provider that is not Entra must verify the email address', async () => {
    singleTenant();
    await expectError(login(setup({ isEntra: false, requireEmailVerified: true })), { status: 403, reason: 'email_unverified' });
    await expectError(login(setup({ isEntra: true, requireEmailVerified: true })), { status: 403, reason: 'email_unverified' });
    idp.setUser({ xms_edov: true });
    assert.equal((await login(setup({ isEntra: true, requireEmailVerified: true }))).user.sub, `${TENANT}:${OID}`);
  });

  test('Entra users are identified by tenant and object id, never by email', async () => {
    singleTenant();
    const first = (await login(setup(entra()))).user;
    idp.setUser({ email: 'someone.else@evil.com', sub: 'another-sub' });
    const second = (await login(setup(entra()))).user;
    assert.equal(second.sub, first.sub, 'the same person, whatever the email says');
    assert.equal(second.email, 'someone.else@evil.com', 'email is kept for display');
    idp.setUser({ oid: undefined, sub: 'only-sub' });
    assert.equal((await login(setup(entra()))).user.sub, `${TENANT}:only-sub`);
    idp.setUser({ oid: 'not-a-guid' });
    assert.equal((await login(setup(entra()))).user.sub, `${TENANT}:only-sub`);
    idp.setUser({ oid: OID, tid: OTHER_TENANT });
    assert.equal((await login(setup(entra()))).user.sub, `${OTHER_TENANT}:${OID}`, 'another tenant is another person');
  });

  test('Entra tokens without a usable tenant claim are refused', async () => {
    for (const tid of [undefined, 'contoso', '', 42]) {
      singleTenant({ tid });
      await expectError(login(setup(entra())), { status: 401, reason: 'tenant_mismatch' });
    }
  });

  test('a multi-tenant Microsoft issuer is switched off until allowed tenants are listed', async () => {
    const secretBox = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });
    for (const seg of ['common', 'organizations', 'consumers']) {
      const issuer = `https://login.microsoftonline.com/${seg}/v2.0`;
      const oidc = createOidc(oidcFor(idp, { issuer, isEntra: true, requireEmailVerified: false }), { secretBox });
      assert.match(oidc.problem, /ORACLE_OIDC_ALLOWED_TENANTS/);
      assertPlain(oidc.problem);
      await expectError(oidc.startLogin({ redirectUri: REDIRECT }), { status: 503, code: 'sso_misconfigured' });
      await expectError(oidc.handleCallback({ redirectUri: REDIRECT, query: {}, cookies: {} }), { status: 503, code: 'sso_misconfigured' });
      assert.equal(createOidc(oidcFor(idp, { issuer, isEntra: true, allowedTenants: [TENANT] }), { secretBox }).problem, null);
    }
    const plain = (issuer, isEntra) => createOidc(oidcFor(idp, { issuer, isEntra }), { secretBox }).problem;
    assert.equal(plain(`https://login.microsoftonline.com/${TENANT}/v2.0`, true), null, 'a tenant id in the path pins the tenant');
    assert.equal(plain('https://login.microsoftonline.com/common/v2.0', false), null, 'only Entra gets the multi-tenant rules');
  });

  test('a tenant that is not allowed cannot sign in', async () => {
    const err = await expectError(login(multi({}, { allowedTenants: [OTHER_TENANT] })), { status: 403, code: 'sso_not_allowed', reason: 'tenant_not_allowed' });
    assert.match(err.message, /organisation/);
  });

  test('an allowed tenant signs in, and the issuer is the discovery template with that tenant filled in', async () => {
    const out = await login(multi({}, { allowedTenants: [TENANT.toUpperCase()] }));
    assert.equal(out.user.sub, `${TENANT}:${OID}`);
    assert.equal(JSON.parse(Buffer.from(idp.mint('n').split('.')[1], 'base64url')).iss, `${idp.url}/${TENANT}/v2.0`);
  });

  test('multi-tenant: any other token issuer is refused', async () => {
    const cases = [
      ['an issuer for another tenant', { iss: `${idp.url}/${OTHER_TENANT}/v2.0` }, 'iss_mismatch'],
      ['the unexpanded template', { iss: `${idp.url}/{tenantid}/v2.0` }, 'iss_mismatch'],
      ['the configured multi-tenant address', { iss: `${idp.url}/organizations/v2.0` }, 'iss_mismatch'],
      ['an issuer on another host', { iss: `https://evil.example/${TENANT}/v2.0` }, 'iss_mismatch'],
      ['a tenant that is not a GUID', { tid: 'contoso', iss: `${idp.url}/contoso/v2.0` }, 'tenant_mismatch'],
      ['no tenant claim', { tid: undefined }, 'tenant_mismatch'],
    ];
    for (const [label, claims, reason] of cases) {
      idp.reset();
      idp.configure({ claims });
      await expectError(login(multi()), { reason }, label);
    }
    idp.reset();
    assert.equal((await login(multi())).user.sub, `${TENANT}:${OID}`, 'control: the genuine token passes');
  });

  test('multi-tenant: discovery must report the template and nothing else', async () => {
    for (const issuer of [`${idp.url}/{tenantid}/v1.0`, `${idp.url}/organizations/v2.0`, `https://evil.example/{tenantid}/v2.0`, `${idp.url}/${TENANT}/v2.0`, undefined]) {
      idp.reset();
      const s = multi();
      idp.configure({ discovery: { issuer } });
      await expectError(s.oidc.startLogin({ redirectUri: REDIRECT }), { code: 'sso_issuer_mismatch' }, String(issuer));
    }
  });

  test('the {tenantid} template is only accepted for Microsoft Entra', async () => {
    idp.configure({ issuerPath: '/organizations/v2.0', tenantTemplate: true });
    await expectError(setup({ isEntra: false }).oidc.startLogin({ redirectUri: REDIRECT }), { code: 'sso_issuer_mismatch' });
  });

  test('personal Microsoft accounts (consumers) use their fixed tenant', async () => {
    idp.configure({ issuerPath: '/consumers/v2.0', discovery: { issuer: `${idp.url}/${CONSUMERS}/v2.0` }, claims: { iss: `${idp.url}/${CONSUMERS}/v2.0` } });
    entraUser({ sub: 'p-sub', tid: CONSUMERS, email: 'me@outlook.com' });
    assert.equal((await login(setup(entra({ allowedTenants: [CONSUMERS] })))).user.sub, `${CONSUMERS}:${OID}`);
    await expectError(login(setup(entra({ allowedTenants: [TENANT] }))), { reason: 'tenant_not_allowed' });
  });

  for (const [label, adminSubs, role] of [
    ['an object id', [OID], 'admin'], ['an object id in capitals', [OID.toUpperCase()], 'admin'], ['tenant:object id', [`${TENANT}:${OID}`], 'admin'],
    ['the token sub', ['entra-sub'], 'admin'], ['somebody else', ['other-sub', OTHER_TENANT], 'member'],
  ]) {
    test(`adminSubs matches ${label}`, async () => {
      singleTenant();
      assert.equal((await login(setup(entra({ adminSubs })))).user.role, role);
    });
  }

  test('Entra roles and groups both count towards admin', async () => {
    singleTenant({ roles: ['Oracle.Admin'] });
    assert.equal((await login(setup(entra({ adminGroups: ['Oracle.Admin'] })))).user.role, 'admin');
    singleTenant({ roles: undefined, groups: [OTHER_TENANT.toUpperCase()] });
    assert.equal((await login(setup(entra({ adminGroups: [OTHER_TENANT] })))).user.role, 'admin');
    singleTenant({ roles: ['Reader'], groups: ['nope'] });
    assert.equal((await login(setup(entra({ adminGroups: ['Oracle.Admin'] })))).user.role, 'member');
  });

  test('allowedTenants is enforced whenever it is set, even without Entra', async () => {
    idp.setUser({ tid: undefined });
    await expectError(login(setup({ allowedTenants: [TENANT] })), { reason: 'tenant_not_allowed' });
    idp.setUser({ tid: TENANT });
    assert.equal((await login(setup({ allowedTenants: [TENANT] }))).user.sub, 'user-1');
  });

  test('email allow-lists still apply on Entra when an administrator sets them', async () => {
    singleTenant({ email: 'mallory@evil.com' });
    await expectError(login(setup(entra({ allowedDomains: ['contoso.com'] }))), { status: 403, reason: 'not_allowed' });
  });

  // Stub the Google discovery and token responses; never call the provider.
  async function googleLogin(iss, issuer = 'https://accounts.google.com') {
    const clock = makeClock();
    idp.configure({ now: clock.now, claims: { iss } });
    let nonce = '';
    const fetchJson = async (url) => {
      if (url === `${issuer}/.well-known/openid-configuration`) {
        return { status: 200, json: { issuer, authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth', token_endpoint: 'https://oauth2.googleapis.com/token', jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs', response_types_supported: ['code'], code_challenge_methods_supported: ['plain', 'S256'], id_token_signing_alg_values_supported: ['RS256'], token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'] } };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/certs') return { status: 200, json: idp.jwks() };
      if (url === 'https://oauth2.googleapis.com/token') return { status: 200, json: { access_token: 'x', id_token: idp.mint(nonce) } };
      throw new Error(`unexpected request to ${url}`);
    };
    const secretBox = createSecretBox({ keyFile: path.join(freshDir(), 'secret.key') });
    const oidc = createOidc(oidcFor(idp, { issuer }), { secretBox, now: clock.now, fetchJson });
    const redirectUri = 'https://oracle.example.com/api/auth/callback';
    const start = await oidc.startLogin({ redirectUri, returnTo: '/' });
    const q = new URL(start.location).searchParams;
    nonce = q.get('nonce');
    return oidc.handleCallback({ query: { code: 'abc', state: q.get('state') }, cookies: jarOf(start.setCookies), redirectUri });
  }

  test('Google: both spellings of the issuer are accepted', async () => {
    for (const iss of ['https://accounts.google.com', 'accounts.google.com']) assert.equal((await googleLogin(iss)).user.sub, 'user-1', iss);
  });

  test('Google: nothing else passes as its issuer, and the bare form is not accepted for other providers', async () => {
    for (const iss of ['https://accounts.google.com/', 'accounts.google.com/', 'http://accounts.google.com', 'https://accounts.google.com.evil.com', 'ACCOUNTS.GOOGLE.COM']) {
      await expectError(googleLogin(iss), { reason: 'iss_mismatch' }, iss);
    }
    await expectError(googleLogin('accounts.google.com', 'https://login.example.com'), { reason: 'iss_mismatch' });
  });
});

// ======================================================================= authenticate(): who is this?
describe('auth: precedence, API tokens, admin token and brute force', () => {
  const SSO = { issuer: 'https://login.example.com', clientId: 'client', clientSecret: 'secret' };
  const bearer = (token, extra = {}) => fakeReq({ headers: { authorization: `Bearer ${token}` }, ...extra });
  const withCookie = (cookies, extra = {}) => fakeReq({ headers: { cookie: cookieHeader(cookies) }, ...extra });
  const sessionFor = (st, user) => { const res = fakeRes(); st.sessions.issue(res, user); return res.cookies(); };
  const ANON = { role: 'anonymous', user: null, via: 'none' };

  test('visitors without credentials are anonymous', async () => {
    const st = buildStack();
    assert.deepEqual(await st.auth.authenticate(fakeReq()), ANON);
    assert.throws(() => createAuth({}), /configuration/);
  });

  test('methods() says what is switched on, and never reveals secrets', () => {
    assert.deepEqual(buildStack().auth.methods(), { oidc: { enabled: false, label: '' }, adminToken: false, proxy: false, local: false });
    const st = buildStack({ adminToken: ADMIN, localAdmin: true, proxyAuth: { trustedIps: [] }, oidc: oidcFor(SSO, { label: 'Sign in with Contoso' }) });
    const m = st.auth.methods();
    assert.deepEqual(m, { oidc: { enabled: true, label: 'Sign in with Contoso' }, adminToken: true, proxy: true, local: true });
    assert.ok(!JSON.stringify(m).includes(ADMIN) && !JSON.stringify(m).includes('secret'));
  });

  test('API tokens: member, admin and read-only tokens', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const member = await st.tokens.create({ name: 'm', role: 'member' });
    const admin = await st.tokens.create({ name: 'a', role: 'admin' });
    const read = await st.tokens.create({ name: 'r', role: 'read' });
    const m = await st.auth.authenticate(bearer(member.token));
    assert.deepEqual([m.role, m.via, m.credential, m.user], ['member', 'bearer', 'api-token', { id: `token:${member.id}`, name: 'm', email: '' }]);
    assert.equal((await st.auth.authenticate(bearer(admin.token))).role, 'admin');
    const r = await st.auth.authenticate(bearer(read.token));
    assert.deepEqual([r.role, r.via, r.token.role], ['anonymous', 'bearer', 'read'], 'a read token is never a member');
    assert.ok(st.auth.hasRole(r, 'read') && !st.auth.hasRole(r, 'member') && !st.auth.hasRole(ANON, 'read'));
    assert.equal((await st.auth.authenticate(bearer(member.token.toUpperCase()))).role, 'anonymous');
    assert.equal((await st.auth.authenticate(fakeReq({ headers: { authorization: `bearer ${member.token}` } }))).role, 'member', 'the scheme name is case-insensitive');
    await st.tokens.flush();
  });

  test('the admin token also works as a bearer credential', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const a = await st.auth.authenticate(bearer(ADMIN));
    assert.deepEqual([a.role, a.via, a.credential, a.user.id], ['admin', 'bearer', 'admin-token', 'admin-token']);
    assert.equal((await st.auth.authenticate(bearer(`${ADMIN}x`))).role, 'anonymous');
    assert.equal((await st.auth.authenticate(bearer(ADMIN.slice(0, -1)))).role, 'anonymous');
  });

  test('an empty admin token setting never matches an empty credential', async () => {
    const st = buildStack({ adminToken: '' });
    for (const header of ['Bearer ', 'Bearer', 'Bearer x', 'Bearer undefined', 'Bearer null']) {
      assert.deepEqual(await st.auth.authenticate(fakeReq({ headers: { authorization: header } })), ANON, header);
    }
    const res = fakeRes();
    for (const token of ['', undefined, null, 'x']) await expectError(st.auth.loginWithAdminToken(fakeReq(), res, token), { status: 404, code: 'admin_token_disabled' });
    assert.deepEqual(res.cookies(), [], 'no session may ever be issued');
  });

  test('unusable Authorization headers are ignored and do not use up the failure budget', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const good = await st.tokens.create({ name: 'g', role: 'member' });
    for (let i = 0; i < 25; i++) {
      for (const header of ['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer ', 'Bearer a b', `Bearer ${'x'.repeat(700)}`, 'Token abc']) {
        assert.deepEqual(await st.auth.authenticate(fakeReq({ headers: { authorization: header } })), ANON);
      }
    }
    assert.equal((await st.auth.authenticate(bearer(good.token))).role, 'member');
    await st.tokens.flush();
  });

  test('expired and revoked API tokens fall back to anonymous', async () => {
    const st = buildStack();
    const temp = await st.tokens.create({ name: 't', role: 'admin', expiresAt: new Date(st.clock.now() + 60_000).toISOString() });
    const gone = await st.tokens.create({ name: 'g', role: 'admin' });
    assert.equal((await st.auth.authenticate(bearer(temp.token))).role, 'admin');
    assert.equal((await st.auth.authenticate(bearer(gone.token))).role, 'admin');
    st.clock.advance(61);
    await st.tokens.revoke(gone.id);
    assert.deepEqual(await st.auth.authenticate(bearer(temp.token)), ANON);
    assert.deepEqual(await st.auth.authenticate(bearer(gone.token)), ANON);
    await st.tokens.flush();
  });

  test('the precedence is bearer, session, trusted proxy, local, anonymous', async () => {
    const proxyAuth = { userHeader: 'x-forwarded-user', emailHeader: 'x-forwarded-email', groupsHeader: '', trustedIps: ['127.0.0.1'], adminEmails: [], adminGroups: [] };
    const st = buildStack({ adminToken: ADMIN, localAdmin: true, proxyAuth });
    const member = await st.tokens.create({ name: 'm', role: 'member' });
    const adminSession = sessionFor(st, { sub: `admin-token:${st.secretBox.mac(`admin-token:${ADMIN}`).slice(0, 32)}`, email: '', name: 'Administrator', role: 'admin', via: 'admin-token' });
    const local = { ip: '127.0.0.1', host: 'localhost' };
    const trusted = { 'x-forwarded-user': 'bob' };
    assert.equal((await st.auth.authenticate(fakeReq({ ...local, headers: { ...trusted, cookie: cookieHeader(adminSession), authorization: `Bearer ${member.token}` } }))).via, 'bearer');
    assert.equal((await st.auth.authenticate(fakeReq({ ...local, headers: { ...trusted, cookie: cookieHeader(adminSession), authorization: 'Bearer junk' } }))).via, 'admin-token', 'an invalid bearer falls through to the session');
    assert.equal((await st.auth.authenticate(fakeReq({ ...local, headers: { ...trusted, cookie: cookieHeader(adminSession) } }))).via, 'admin-token');
    assert.deepEqual((await st.auth.authenticate(fakeReq({ ...local, headers: trusted }))).via, 'proxy');
    assert.equal((await st.auth.authenticate(fakeReq({ ...local }))).via, 'local');
    assert.deepEqual(await st.auth.authenticate(fakeReq({ ip: '203.0.113.9', host: 'oracle.example.com' })), ANON);
    await st.tokens.flush();
  });

  test('an SSO session counts only while SSO is configured', async () => {
    const st = buildStack({ oidc: oidcFor(SSO) });
    const cookies = sessionFor(st, { sub: 'u-1', email: 'a@example.com', name: 'Alice', role: 'member', via: 'oidc' });
    const a = await st.auth.authenticate(withCookie(cookies));
    assert.deepEqual([a.role, a.via, a.credential, a.user], ['member', 'session', 'sso', { id: 'u-1', name: 'Alice', email: 'a@example.com' }]);
    assert.match(a.expiresAt, /^\d{4}-\d\d-\d\dT/);
    st.config.oidc = null;
    assert.deepEqual(await st.auth.authenticate(withCookie(cookies)), ANON);
    const off = buildStack({ oidc: null });
    assert.deepEqual(await off.auth.authenticate(withCookie(sessionFor(off, { sub: 'u', email: '', name: 'x', role: 'admin', via: 'oidc' }))), ANON);
  });

  test('admin-token login sets a session that is tied to the current admin token', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const res = fakeRes();
    const result = await st.auth.loginWithAdminToken(fakeReq(), res, ADMIN);
    assert.deepEqual(result, { role: 'admin', user: { id: 'admin-token', name: 'Administrator', email: '' }, via: 'admin-token', credential: 'admin-token' });
    const cookies = res.cookies();
    assert.ok(hasFlag(cookies[0], 'HttpOnly') && attr(cookies[0], 'SameSite') === 'Lax');
    const a = await st.auth.authenticate(withCookie(cookies));
    assert.deepEqual([a.role, a.via, a.credential], ['admin', 'admin-token', 'admin-token']);
    const payload = JSON.parse(st.secretBox.decrypt(decodeURIComponent(pair(cookies[0]).split('=')[1]), 'session'));
    assert.match(payload.sub, /^admin-token:[0-9a-f]{32}$/);
    assert.ok(!JSON.stringify(payload).includes(ADMIN.slice(0, 12)) && !pair(cookies[0]).includes(ADMIN.slice(0, 12)));
    st.config.adminToken = `${ADMIN}-rotated`;
    assert.deepEqual(await st.auth.authenticate(withCookie(cookies)), ANON, 'rotating the token ends old sessions');
    st.config.adminToken = '';
    assert.deepEqual(await st.auth.authenticate(withCookie(cookies)), ANON, 'removing the token ends old sessions');
    st.config.adminToken = ADMIN;
    assert.equal((await st.auth.authenticate(withCookie(cookies))).role, 'admin');
  });

  test('wrong admin tokens are refused without a session', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const wrong = ['wrong', `${ADMIN}x`, ADMIN.slice(0, -1), ADMIN.toUpperCase(), '', ` ${ADMIN}`, 123, null, undefined, {}, [ADMIN], 'x'.repeat(600)];
    for (const [i, token] of wrong.entries()) {
      const res = fakeRes();
      await expectError(st.auth.loginWithAdminToken(fakeReq({ ip: `198.51.100.${i + 1}` }), res, token), { status: 401, code: 'invalid_admin_token' });
      assert.deepEqual(res.cookies(), []);
    }
  });

  test('admin-token brute force is rate limited per address, even for the right token', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const ip = '198.51.100.7';
    for (let i = 0; i < 10; i++) await expectError(st.auth.loginWithAdminToken(fakeReq({ ip }), fakeRes(), `guess-${i}`), { status: 401 });
    const res = fakeRes();
    const err = await expectError(st.auth.loginWithAdminToken(fakeReq({ ip }), res, ADMIN), { status: 429, code: 'rate_limited', message: /minute/ });
    assert.ok(Number(res.getHeader('retry-after')) > 0 && Number(res.getHeader('retry-after')) <= 300);
    assert.ok(err.extra.retryAfterSec > 0);
    assert.deepEqual(res.cookies(), []);
    await expectError(st.auth.authenticate(bearer(ADMIN, { ip })), { status: 429, code: 'rate_limited' });
    assert.equal((await st.auth.loginWithAdminToken(fakeReq({ ip: '198.51.100.8' }), fakeRes(), ADMIN)).role, 'admin', 'other addresses are unaffected');
    st.clock.advance(150);
    await expectError(st.auth.loginWithAdminToken(fakeReq({ ip }), fakeRes(), ADMIN), { status: 429 });
    st.clock.advance(151);
    assert.equal((await st.auth.loginWithAdminToken(fakeReq({ ip }), fakeRes(), ADMIN)).role, 'admin', 'the window is five minutes');
  });

  test('successful logins do not use up the budget', async () => {
    const st = buildStack({ adminToken: ADMIN });
    for (let i = 0; i < 30; i++) assert.equal((await st.auth.loginWithAdminToken(fakeReq({ ip: '198.51.100.9' }), fakeRes(), ADMIN)).role, 'admin');
  });

  test('wrong bearer tokens count against the same budget as wrong logins', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const good = await st.tokens.create({ name: 'g', role: 'member' });
    const ip = '198.51.100.20';
    for (let i = 0; i < 6; i++) assert.deepEqual(await st.auth.authenticate(bearer(`guess-${i}`, { ip })), ANON);
    for (let i = 0; i < 4; i++) await expectError(st.auth.loginWithAdminToken(fakeReq({ ip }), fakeRes(), `guess-${i}`), { status: 401 });
    await expectError(st.auth.authenticate(bearer('one-more-guess', { ip })), { status: 429, code: 'rate_limited' });
    await expectError(st.auth.authenticate(bearer(good.token, { ip })), { status: 429 }, 'even a valid token is not checked while blocked');
    assert.equal((await st.auth.authenticate(bearer(good.token, { ip: '198.51.100.21' }))).role, 'member');
    assert.deepEqual(await st.auth.authenticate(fakeReq({ ip })), ANON, 'requests without a bearer are not blocked');
    await st.tokens.flush();
  });

  test('secrets are compared through crypto.timingSafeEqual', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const spy = spyOnTimingSafeEqual();
    try {
      await expectError(st.auth.loginWithAdminToken(fakeReq({ ip: '198.51.100.40' }), fakeRes(), 'nope'), { status: 401 });
      assert.equal(spy.calls, 1);
      assert.equal((await st.auth.authenticate(bearer(ADMIN))).role, 'admin');
      assert.equal(spy.calls, 2);
      const res = fakeRes();
      await st.auth.loginWithAdminToken(fakeReq({ ip: '198.51.100.41' }), res, ADMIN);
      assert.equal(spy.calls, 3);
      await st.auth.authenticate(withCookie(res.cookies()));
      assert.equal(spy.calls, 4, 'the session is tied to the token through a constant-time comparison too');
    } finally { spy.restore(); }
  });
});

describe('auth: trusted proxies, Azure Easy Auth, local admin and roles', () => {
  const PROXY = { userHeader: 'x-forwarded-user', emailHeader: 'x-forwarded-email', groupsHeader: 'x-forwarded-groups', trustedIps: ['10.0.0.5'], adminEmails: ['root@example.com'], adminGroups: ['ops', 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'] };
  const proxyStack = (patch = {}, proxy = {}) => buildStack({ proxyAuth: { ...PROXY, ...proxy }, ...patch });
  const ANON = { role: 'anonymous', user: null, via: 'none' };
  const fromProxy = (headers, extra = {}) => fakeReq({ ip: '10.0.0.5', headers, ...extra });
  const NAME = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name';
  const ROLE = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';
  const principal = (claims, extra = {}) => Buffer.from(JSON.stringify({ auth_typ: 'aad', name_typ: NAME, role_typ: ROLE, claims, ...extra })).toString('base64');
  const easy = (claims, headers = {}, extra = {}) => fromProxy({ 'x-ms-client-principal': principal(claims), 'x-ms-client-principal-id': OID, ...headers }, extra);
  const identity = (a) => [a.role, a.user && a.user.id, a.via];

  test('untrusted callers have no proxy identity', async () => {
    const st = proxyStack();
    assert.deepEqual(await st.auth.authenticate(fakeReq({ ip: '192.0.2.50' })), ANON);
  });

  test('custom identity header names are stripped for untrusted callers too, and so are the defaults when proxy auth is off', async () => {
    const st = proxyStack({}, { userHeader: 'x-auth-request-user', emailHeader: 'x-auth-request-email', groupsHeader: 'x-auth-request-groups' });
    const req = fakeReq({ ip: '203.0.113.9', headers: { 'x-auth-request-user': 'a', 'x-auth-request-email': 'b@c.d', 'x-auth-request-groups': 'ops', 'x-forwarded-user': 'a' } });
    assert.deepEqual(await st.auth.authenticate(req), ANON);
    assert.deepEqual(Object.keys(req.headers).filter((h) => /^x-/.test(h)), []);
    const off = buildStack({ trustProxy: true, proxyAuth: null });
    const req2 = fakeReq({ ip: '10.0.0.5', headers: { 'x-forwarded-user': 'root', 'x-forwarded-email': 'root@example.com', 'x-ms-client-principal': principal([]) } });
    assert.deepEqual(await off.auth.authenticate(req2), ANON, 'trustProxy alone never creates identities');
    assert.deepEqual(Object.keys(req2.headers).filter((h) => /^x-/.test(h)), []);
  });

  test('trusted proxies: user, email and groups become the identity, and headers stay', async () => {
    const st = proxyStack();
    const req = fromProxy({ 'x-forwarded-user': 'bob' });
    assert.deepEqual(await st.auth.authenticate(req), { role: 'member', user: { id: 'bob', name: 'bob', email: '' }, via: 'proxy', credential: 'proxy' });
    assert.equal(req.headers['x-forwarded-user'], 'bob');
    assert.deepEqual(identity(await st.auth.authenticate(fromProxy({ 'x-forwarded-email': 'Carol@Example.com' }))), ['member', 'carol@example.com', 'proxy']);
    assert.equal((await st.auth.authenticate(fromProxy({ 'x-forwarded-user': 'root', 'x-forwarded-email': 'ROOT@example.com' }))).role, 'admin');
    for (const groups of ['staff, ops', 'staff;ops', 'staff|ops', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee']) {
      assert.equal((await st.auth.authenticate(fromProxy({ 'x-forwarded-user': 'g', 'x-forwarded-groups': groups }))).role, 'admin', groups);
    }
    assert.equal((await st.auth.authenticate(fromProxy({ 'x-forwarded-user': 'g', 'x-forwarded-groups': 'staff, operations' }))).role, 'member');
    assert.deepEqual(await st.auth.authenticate(fromProxy({})), ANON, 'a trusted proxy that sends no identity');
  });

  const TRUST = [
    ['a listed address', { trustedIps: ['10.0.0.5'] }, {}, '10.0.0.5', true],
    ['an unlisted address', { trustedIps: ['10.0.0.5'] }, {}, '10.0.0.6', false],
    ['an IPv4-mapped IPv6 socket', { trustedIps: ['10.0.0.5'] }, {}, '::ffff:10.0.0.5', true],
    ['inside a CIDR range', { trustedIps: ['10.0.0.0/24'] }, {}, '10.0.0.200', true],
    ['outside a CIDR range', { trustedIps: ['10.0.0.0/24'] }, {}, '10.0.1.5', false],
    ['inside an IPv6 range', { trustedIps: ['fd00::/8'] }, {}, 'fd12::1', true],
    ['outside an IPv6 range', { trustedIps: ['fd00::/8'] }, {}, '2001:db8::1', false],
    ['unusable entries trust nobody', { trustedIps: ['not-an-ip', '10.0.0.0/99'] }, {}, '10.0.0.5', false],
    ['no list and no trustProxy', { trustedIps: [] }, {}, '10.0.0.5', false],
    ['no list but trustProxy', { trustedIps: [] }, { trustProxy: true }, '203.0.113.9', true],
    ['an explicit list wins over trustProxy', { trustedIps: ['10.0.0.5'] }, { trustProxy: true }, '203.0.113.9', false],
    ['a broken list is no reason to trust everybody', { trustedIps: ['garbage'] }, { trustProxy: true }, '203.0.113.9', false],
  ];
  for (const [label, proxy, patch, ip, trusted] of TRUST) {
    test(`proxy trust: ${label} -> ${trusted ? 'believed' : 'ignored'}`, async () => {
      const st = proxyStack(patch, proxy);
      const a = await st.auth.authenticate(fakeReq({ ip, headers: { 'x-forwarded-user': 'bob' } }));
      assert.equal(a.via, trusted ? 'proxy' : 'none');
    });
  }

  test('unusable identity headers are refused, not guessed at', async () => {
    const st = proxyStack();
    const BAD = [
      ['a duplicated user header', { 'x-forwarded-user': 'a, b' }, ['X-Forwarded-User', 'a', 'X-Forwarded-User', 'b']],
      ['a duplicated email header', { 'x-forwarded-email': 'a@x.com, b@x.com' }, ['X-Forwarded-Email', 'a@x.com', 'X-Forwarded-Email', 'b@x.com']],
      ['a duplicated groups header', { 'x-forwarded-user': 'bob', 'x-forwarded-groups': 'a, ops' }, ['x-forwarded-user', 'bob', 'X-Forwarded-Groups', 'a', 'X-Forwarded-Groups', 'ops']],
      ['a control character', { 'x-forwarded-user': 'bo\u0000b' }],
      ['a very long user name', { 'x-forwarded-user': 'u'.repeat(256) }],
      ['a very long email', { 'x-forwarded-email': `${'a'.repeat(300)}@example.com` }],
      ['an email that is not one', { 'x-forwarded-email': 'not-an-email' }],
      ['two addresses in one header', { 'x-forwarded-email': 'a@x.com, b@x.com' }],
      ['an email with two @ signs', { 'x-forwarded-email': 'a@b@c.com' }],
      ['an email with a space', { 'x-forwarded-email': 'a b@c.com' }],
      ['an oversized groups header', { 'x-forwarded-user': 'bob', 'x-forwarded-groups': 'g'.repeat(9000) }],
    ];
    for (const [label, headers, raw] of BAD) assert.deepEqual(await st.auth.authenticate(fromProxy(headers, { raw })), ANON, label);
  });

  test('Azure Easy Auth: identity from X-MS-CLIENT-PRINCIPAL and its id header', async () => {
    const st = proxyStack();
    const a = await st.auth.authenticate(easy([{ typ: NAME, val: 'Alice Easy' }, { typ: 'preferred_username', val: 'Alice@Contoso.com' }, { typ: 'groups', val: 'staff' }]));
    assert.deepEqual(a, { role: 'member', user: { id: OID, name: 'Alice Easy', email: 'alice@contoso.com' }, via: 'proxy', credential: 'proxy' });
  });

  test('Azure Easy Auth: groups and role claims decide admin, other claims do not', async () => {
    const st = proxyStack();
    const role = async (claims, extra) => (await st.auth.authenticate(easy(claims, {}, extra))).role;
    assert.equal(await role([{ typ: ROLE, val: 'ops' }]), 'admin');
    assert.equal(await role([{ typ: 'roles', val: 'ops' }]), 'admin');
    assert.equal(await role([{ typ: 'role', val: 'ops' }]), 'admin');
    assert.equal(await role([{ typ: 'groups', val: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }]), 'admin');
    assert.equal(await role([{ typ: 'custom-role', val: 'ops' }]), 'member');
    assert.equal((await st.auth.authenticate(fromProxy({ 'x-ms-client-principal': principal([{ typ: 'custom-role', val: 'ops' }], { role_typ: 'custom-role' }), 'x-ms-client-principal-id': OID }))).role, 'admin', 'the principal names its own role claim type');
    assert.equal(await role([{ typ: 'department', val: 'ops' }]), 'member');
    assert.equal(await role([{ typ: 'groups', val: 'staff' }, { typ: ROLE, val: 'Reader' }]), 'member');
    assert.equal(await role([{ typ: 'emails', val: 'root@example.com' }]), 'admin', 'admin by email');
  });

  test('Azure Easy Auth: email claim types, id fallbacks and the name header', async () => {
    const st = proxyStack();
    for (const typ of ['email', 'emails', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', 'upn']) {
      assert.equal((await st.auth.authenticate(easy([{ typ, val: 'x@contoso.com' }]))).user.email, 'x@contoso.com', typ);
    }
    const noId = (claims, headers = {}) => fromProxy({ 'x-ms-client-principal': principal(claims), ...headers });
    assert.equal((await st.auth.authenticate(noId([{ typ: 'http://schemas.microsoft.com/identity/claims/objectidentifier', val: OID }]))).user.id, OID);
    assert.equal((await st.auth.authenticate(noId([{ typ: 'sub', val: 'sub-1' }]))).user.id, 'sub-1');
    assert.deepEqual(await st.auth.authenticate(noId([{ typ: 'name', val: 'No Id' }])), ANON, 'no id at all: nobody');
    const named = await st.auth.authenticate(easy([], { 'x-ms-client-principal-name': 'dana@contoso.com' }));
    assert.deepEqual([named.user.name, named.user.email], ['dana@contoso.com', 'dana@contoso.com']);
  });

  test('Azure Easy Auth: configured headers win when both are present', async () => {
    const st = proxyStack();
    assert.deepEqual(identity(await st.auth.authenticate(easy([{ typ: NAME, val: 'Easy' }], { 'x-forwarded-user': 'header-user' }))), ['member', 'header-user', 'proxy']);
  });

  test('Azure Easy Auth: unusable principals are refused', async () => {
    const st = proxyStack();
    const b64 = (v) => Buffer.from(v).toString('base64');
    const junk = Array.from({ length: 501 }, (_, i) => ({ typ: 'groups', val: `g${i}` }));
    const BAD = [
      ['not base64', { 'x-ms-client-principal': '!!!not base64!!!' }],
      ['not JSON', { 'x-ms-client-principal': b64('not json') }],
      ['no claims array', { 'x-ms-client-principal': b64('{"claims":"x"}') }],
      ['an empty object', { 'x-ms-client-principal': b64('{}') }],
      ['too many claims', { 'x-ms-client-principal': principal(junk) }],
      ['an oversized header', { 'x-ms-client-principal': 'A'.repeat(30_000) }],
      ['an id with a control character', { 'x-ms-client-principal-id': 'a\u0001b' }],
      ['an oversized id', { 'x-ms-client-principal-id': 'i'.repeat(300) }],
    ];
    for (const [label, headers] of BAD) assert.deepEqual(await st.auth.authenticate(easy([{ typ: NAME, val: 'x' }], headers)), ANON, label);
    const doubled = easy([], {}, { raw: ['X-MS-CLIENT-PRINCIPAL', 'a', 'X-MS-CLIENT-PRINCIPAL', 'b'] });
    assert.deepEqual(await st.auth.authenticate(doubled), ANON, 'a duplicated principal header');
    assert.equal((await st.auth.authenticate(fromProxy({ 'x-ms-client-principal': principal([null, 5, 'x', { typ: 1, val: 2 }, { typ: NAME, val: 'Valid' }]), 'x-ms-client-principal-id': OID }))).user.name, 'Valid', 'junk claim entries are skipped');
    assert.equal((await st.auth.authenticate(easy([], {}, { ip: '203.0.113.9' }))).via, 'none', 'an untrusted address cannot use it');
  });

  const LOCAL = [
    ['a loopback socket and Host', { ip: '127.0.0.1', host: 'localhost:4173' }, {}, true],
    ['the 127.0.0.1 Host', { ip: '127.0.0.1', host: '127.0.0.1:4173' }, {}, true],
    ['IPv6 loopback', { ip: '::1', host: '[::1]:4173' }, {}, true],
    ['an IPv4-mapped loopback socket', { ip: '::ffff:127.0.0.1', host: 'localhost' }, {}, true],
    ['another 127.x address', { ip: '127.0.0.2', host: 'localhost' }, {}, true],
    ['a remote socket claiming localhost', { ip: '203.0.113.9', host: 'localhost' }, {}, false],
    ['a private-network socket', { ip: '192.168.1.20', host: 'localhost' }, {}, false],
    ['a *.localhost name', { ip: '127.0.0.1', host: 'oracle.localhost' }, {}, false],
    ['a reverse proxy on this computer (X-Forwarded-For)', { ip: '127.0.0.1', host: 'localhost', headers: { 'x-forwarded-for': '203.0.113.9' } }, {}, false],
    ['a Forwarded header', { ip: '127.0.0.1', host: 'localhost', headers: { forwarded: 'for=203.0.113.9' } }, {}, false],
    ['an X-Forwarded-Host header', { ip: '127.0.0.1', host: 'localhost', headers: { 'x-forwarded-host': 'oracle.example.com' } }, {}, false],
    ['an X-Real-IP header', { ip: '127.0.0.1', host: 'localhost', headers: { 'x-real-ip': '203.0.113.9' } }, {}, false],
    ['a request driven by another site (Sec-Fetch-Site: cross-site)', { ip: '127.0.0.1', host: 'localhost', headers: { 'sec-fetch-site': 'cross-site' } }, {}, false],
    ['a request from another origin on this computer (same-site)', { ip: '127.0.0.1', host: 'localhost', headers: { 'sec-fetch-site': 'same-site' } }, {}, false],
    ['a same-origin request (Sec-Fetch-Site: same-origin)', { ip: '127.0.0.1', host: 'localhost', headers: { 'sec-fetch-site': 'same-origin' } }, {}, true],
    ['a typed address (Sec-Fetch-Site: none)', { ip: '127.0.0.1', host: 'localhost', headers: { 'sec-fetch-site': 'none' } }, {}, true],
    ['local admin switched off', { ip: '127.0.0.1', host: 'localhost' }, { localAdmin: false }, false],
    ['trustProxy on', { ip: '127.0.0.1', host: 'localhost' }, { trustProxy: true }, false],
  ];
  test('local admin needs a loopback socket, a loopback Host and no sign of a proxy', async () => {
    for (const [label, req, patch, allowed] of LOCAL) {
      const st = buildStack({ localAdmin: true, ...patch });
      const a = await st.auth.authenticate(fakeReq(req));
      if (allowed) assert.deepEqual(a, { role: 'admin', user: { id: 'local', name: 'This computer', email: '' }, via: 'local', credential: 'local' }, label);
      else assert.deepEqual(a, ANON, label);
    }
  });

  test('requireRole: 401 when nobody is signed in, 403 when the role is too low, plain messages', () => {
    const { auth } = buildStack();
    const member = { role: 'member', user: { id: 'u' }, via: 'session' };
    const admin = { role: 'admin', user: { id: 'a' }, via: 'session' };
    const read = { role: 'anonymous', user: { id: 'token:x' }, via: 'bearer', token: { id: 'x', name: 'r', role: 'read' } };
    const thrown = (a, role) => { try { auth.requireRole(a, role); } catch (e) { return e; } return null; };
    for (const role of ['read', 'member', 'admin']) {
      for (const nobody of [ANON, null, undefined]) {
        const e = thrown(nobody, role);
        assert.ok(e instanceof HttpError && e.status === 401 && e.code === 'unauthorized', `${role} for nobody`);
        assertPlain(e.message);
      }
    }
    assert.equal(thrown(member, 'member'), null);
    assert.equal(thrown(member, 'read'), null);
    for (const role of ['read', 'member', 'admin']) assert.equal(thrown(admin, role), null);
    const e1 = thrown(member, 'admin');
    assert.ok(e1.status === 403 && e1.code === 'forbidden' && /administrator/.test(e1.message));
    assert.equal(thrown(read, 'read'), null);
    const e2 = thrown(read, 'member');
    assert.ok(e2.status === 403 && /read-only/.test(e2.message));
    assert.equal(thrown(read, 'admin').status, 403);
    assert.throws(() => auth.requireRole(admin, 'owner'), /Unknown role/);
    assert.throws(() => auth.requireRole(admin, 'anonymous'), /Unknown role/);
  });
});

// ======================================================================= HTTP, end to end (buildAuthRoutes on a Router)
async function withApp(idp, { basePath = '', sso = true, extra = {}, config = {} } = {}, fn) {
  const clock = makeClock();
  idp.configure({ now: clock.now });
  const stack = buildStack({ basePath, adminToken: ADMIN, oidc: sso ? oidcFor(idp, extra) : null, ...config }, clock);
  const app = await startApp(stack);
  idp.addRedirectUri(`${app.api}/api/auth/callback`);
  try { await fn({ app, stack, clock, browser: new Browser() }); } finally { await app.close(); }
}
// login -> provider -> callback, the way a browser follows the redirects.
async function signIn(browser, app, returnTo) {
  const login = await browser.request(`${app.api}/api/auth/login${returnTo === undefined ? '' : `?return=${encodeURIComponent(returnTo)}`}`);
  assert.equal(login.status, 302, login.text);
  const authorize = await browser.request(login.location);
  assert.equal(authorize.status, 302, authorize.text);
  const callback = await browser.request(authorize.location);
  return { login, authorize, callback };
}
const meOf = async (browser, app) => (await browser.request(`${app.api}/api/auth/me`)).json;

describe('HTTP: sign-in end to end', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());

  test('login -> provider -> callback -> session cookie -> /api/auth/me -> logout', async () => {
    await withApp(idp, {}, async ({ app, browser }) => {
      assert.deepEqual(await meOf(browser, app), { authenticated: false, role: 'anonymous', user: null, via: 'none', expiresAt: null, methods: { oidc: { enabled: true, label: 'Sign in with SSO' }, adminToken: true, proxy: false, local: false } });
      const { login, authorize, callback } = await (async () => {
        const login = await browser.request(`${app.api}/api/auth/login?return=${encodeURIComponent('/ai/chat/')}`);
        assert.equal(login.status, 302);
        assert.ok(login.location.startsWith(`${idp.url}/authorize?`));
        const state = browser.find('oracle_oidc_');
        assert.ok(state && state.path === '/api/auth/callback' && state.attrs['max-age'] === '600' && 'httponly' in state.attrs && state.attrs.samesite === 'Lax');
        const authorize = await browser.request(login.location);
        assert.ok(authorize.location.startsWith(`${app.api}/api/auth/callback?code=`));
        return { login, authorize, callback: await browser.request(authorize.location) };
      })();
      assert.equal(callback.status, 302);
      assert.equal(callback.location, '/ai/chat/');
      assert.ok(!browser.find('oracle_oidc_'), 'the one-time cookie is cleared');
      const session = browser.get('oracle_session');
      assert.ok(session && session.path === '/' && 'httponly' in session.attrs && session.attrs.samesite === 'Lax' && session.attrs['max-age'] === '28800');
      for (const text of [login.location, authorize.location, callback.location, callback.text]) assert.ok(!/id_token|access_token|mock-access|eyJ/.test(text), 'no token in any URL or body');
      const me = await meOf(browser, app);
      assert.deepEqual([me.authenticated, me.role, me.via, me.user], [true, 'member', 'session', { id: 'user-1', name: 'Alice Example', email: 'alice@example.com' }]);
      assert.match(me.expiresAt, /^\d{4}-\d\d-\d\dT/);
      assert.equal((await browser.request(`${app.api}/api/debug/member`)).status, 200);
      assert.equal((await browser.request(`${app.api}/api/admin/tokens`)).status, 403, 'members are not admins');
      const out = await browser.post(app, '/api/auth/logout');
      assert.deepEqual([out.status, out.json], [200, { ok: true }]);
      assert.ok(!browser.get('oracle_session'));
      assert.equal((await meOf(browser, app)).role, 'anonymous');
      assert.deepEqual(app.audit.map((e) => e.event), ['auth.login', 'auth.logout']);
      assert.ok(!/eyJ|mock-access|oracle-test-secret/.test(JSON.stringify(app.audit)));
    });
  });

  test('an administrator from the provider gets the admin role', async () => {
    await withApp(idp, { extra: { adminEmails: ['alice@example.com'] } }, async ({ app, browser }) => {
      await signIn(browser, app);
      assert.equal((await meOf(browser, app)).role, 'admin');
      assert.equal((await browser.request(`${app.api}/api/admin/tokens`)).status, 200);
    });
  });

  test('a tampered state cookie is refused and cleared', async () => {
    await withApp(idp, {}, async ({ app, browser }) => {
      const login = await browser.request(`${app.api}/api/auth/login`);
      const held = browser.find('oracle_oidc_');
      held.value = flip(held.value, 40);
      const authorize = await browser.request(login.location);
      const res = await browser.request(authorize.location);
      assert.deepEqual([res.status, res.json.error.reason], [400, 'bad_cookie']);
      assert.ok(!browser.find('oracle_oidc_'), 'the bad cookie is cleared');
      assert.ok(!browser.get('oracle_session'));
      assert.equal(idp.requestsTo('/token').length, 0);
    });
  });

  test('a callback with no state cookie at all is refused', async () => {
    await withApp(idp, {}, async ({ app, browser }) => {
      const login = await browser.request(`${app.api}/api/auth/login`);
      const authorize = await browser.request(login.location);
      const stranger = new Browser();
      const res = await stranger.request(authorize.location);
      assert.deepEqual([res.status, res.json.error.reason], [400, 'no_cookie']);
    });
  });

  test('a sign-in that took more than 10 minutes is refused', async () => {
    await withApp(idp, {}, async ({ app, browser, clock }) => {
      const login = await browser.request(`${app.api}/api/auth/login`);
      const authorize = await browser.request(login.location);
      clock.advance(601);
      const res = await browser.request(authorize.location);
      assert.deepEqual([res.status, res.json.error.reason], [400, 'expired']);
    });
  });

  test('failed sign-ins show browsers a readable, safe page and everything else JSON', async () => {
    idp.configure({ authorizeError: { error: 'access_denied', description: 'Example decline <note>' } });
    await withApp(idp, {}, async ({ app, browser }) => {
      const login = await browser.request(`${app.api}/api/auth/login`, { headers: { accept: 'text/html' } });
      const authorize = await browser.request(login.location);
      const page = await browser.request(authorize.location, { headers: { accept: 'text/html,application/xhtml+xml' } });
      assert.equal(page.status, 401);
      assert.match(page.headers.get('content-type'), /^text\/html/);
      assert.ok(!page.text.includes('<note>'), 'provider markup is not inserted into the page');
      assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
      assert.equal(page.headers.get('cache-control'), 'no-store');
      assert.ok(page.text.includes('href="/"'));
      assert.ok(!browser.find('oracle_oidc_'));
      const json = await (async () => {
        const l = await browser.request(`${app.api}/api/auth/login`);
        const a = await browser.request(l.location);
        return browser.request(a.location);
      })();
      assert.deepEqual([json.status, json.json.error.code, json.json.error.reason], [401, 'sso_declined', 'access_denied']);
    });
  });

  test('session cookies: tampering, oversize and expiry all mean signed out', async () => {
    await withApp(idp, {}, async ({ app, browser, clock }) => {
      await signIn(browser, app);
      const session = browser.get('oracle_session');
      const good = session.value;
      assert.equal((await meOf(browser, app)).role, 'member');
      session.value = flip(good, 30);
      assert.equal((await meOf(browser, app)).role, 'anonymous', 'tampered');
      session.value = `${good}${'A'.repeat(5000)}`;
      assert.equal((await browser.request(`${app.api}/api/auth/me`)).status, 200);
      assert.equal((await meOf(browser, app)).role, 'anonymous', 'oversize');
      session.value = good;
      clock.advance(8 * 3600 - 5);
      assert.equal((await meOf(browser, app)).role, 'member', 'still valid just before the end');
      clock.advance(10);
      assert.equal((await meOf(browser, app)).role, 'anonymous', 'expired');
    });
  });

  test('a logout from another site is blocked, and the session survives', async () => {
    await withApp(idp, {}, async ({ app, browser }) => {
      await signIn(browser, app);
      const url = `${app.api}/api/auth/logout`;
      const attempts = [
        { headers: {} },
        { headers: { origin: 'https://evil.example' } },
        { headers: { origin: 'null' } },
        { headers: { 'sec-fetch-site': 'cross-site' } },
        { headers: { origin: app.url.replace('127.0.0.1', 'localhost') } },
      ];
      for (const { headers } of attempts) {
        const res = await browser.request(url, { method: 'POST', headers });
        assert.deepEqual([res.status, res.json.error.code], [403, 'cross_site'], JSON.stringify(headers));
      }
      assert.equal((await meOf(browser, app)).role, 'member');
      assert.equal((await browser.request(url, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } })).status, 200);
    });
  });

  test('without SSO the login routes say so', async () => {
    await withApp(idp, { sso: false }, async ({ app, browser }) => {
      const login = await browser.request(`${app.api}/api/auth/login`);
      assert.deepEqual([login.status, login.json.error.code], [404, 'sso_disabled']);
      const page = await browser.request(`${app.api}/api/auth/login`, { headers: { accept: 'text/html' } });
      assert.equal(page.status, 404);
      assert.match(page.headers.get('content-type'), /text\/html/);
      assert.equal((await browser.request(`${app.api}/api/auth/callback?code=x&state=y`)).status, 404);
      assert.equal((await browser.request(`${app.api}/api/auth/logout`)).status, 405);
    });
  });
});

describe('HTTP: base path, proxies, API tokens and brute force', () => {
  let idp;
  before(async () => { idp = await startMockIdp(); });
  after(() => idp.close());
  beforeEach(() => idp.reset());
  const PROXY = { userHeader: 'x-forwarded-user', emailHeader: 'x-forwarded-email', groupsHeader: 'x-forwarded-groups', adminEmails: ['root@example.com'], adminGroups: [] };

  test('a deployment under /oracle keeps cookies, redirects and routes under the base path', async () => {
    await withApp(idp, { basePath: '/oracle' }, async ({ app, browser }) => {
      assert.equal(app.api, `${app.url}/oracle`);
      const login = await browser.request(`${app.api}/api/auth/login`);
      assert.equal(login.status, 302);
      assert.equal(new URL(new URL(login.location).searchParams.get('redirect_uri')).pathname, '/oracle/api/auth/callback');
      assert.equal(browser.find('oracle_oidc_').path, '/oracle/api/auth/callback');
      const authorize = await browser.request(login.location);
      assert.ok(authorize.location.startsWith(`${app.url}/oracle/api/auth/callback?code=`));
      const callback = await browser.request(authorize.location);
      assert.equal(callback.location, '/oracle/', 'the default return path is the base path');
      assert.equal(browser.get('oracle_session').path, '/oracle');
      assert.match(browser.header(`${app.url}/oracle/api/auth/me`), /oracle_session=/);
      assert.equal(browser.header(`${app.url}/api/auth/me`), '', 'not sent outside the base path');
      assert.equal(browser.header(`${app.url}/oracle2/api/auth/me`), '', 'not sent to a sibling that only shares the prefix');
      const me = await browser.request(`${app.api}/api/auth/me`);
      assert.equal(me.headers.get('cache-control'), 'no-store');
      assert.equal(me.json.role, 'member');
      assert.equal((await browser.request(`${app.url}/api/auth/me`)).status, 404);
      const second = await signIn(browser, app, '/oracle/ai/chat/');
      assert.equal(second.callback.location, '/oracle/ai/chat/');
      const out = await browser.post(app, '/api/auth/logout');
      assert.equal(out.status, 200);
      assert.equal(attr(out.headers.getSetCookie()[0], 'Path'), '/oracle');
      assert.equal((await meOf(browser, app)).role, 'anonymous');
    });
  });

  test('secure deployments use a __Host- session cookie, except under a base path', async () => {
    await withApp(idp, { config: { secureCookies: true } }, async ({ app, browser }) => {
      const { callback } = await signIn(browser, app);
      const set = callback.headers.getSetCookie().find((c) => c.startsWith('__Host-oracle_session='));
      assert.ok(set && hasFlag(set, 'Secure') && hasFlag(set, 'HttpOnly') && attr(set, 'Path') === '/' && !/Domain=/i.test(set));
      assert.equal((await meOf(browser, app)).role, 'member');
    });
    await withApp(idp, { basePath: '/oracle', config: { secureCookies: true } }, async ({ app, browser }) => {
      const { callback } = await signIn(browser, app);
      const set = callback.headers.getSetCookie().find((c) => c.startsWith('oracle_session='));
      assert.ok(set && hasFlag(set, 'Secure') && attr(set, 'Path') === '/oracle');
    });
  });

  test('headers from a trusted proxy over real HTTP become the identity', async () => {
    await withApp(idp, { sso: false, config: { proxyAuth: { ...PROXY, trustedIps: ['127.0.0.1', '::1'] } } }, async ({ app }) => {
      const me = async (headers) => JSON.parse((await rawRequest(`${app.api}/api/auth/me`, { headers })).text);
      const bob = await me({ 'x-forwarded-user': 'bob' });
      assert.deepEqual([bob.role, bob.via, bob.user.id], ['member', 'proxy', 'bob']);
      assert.equal((await me({ 'x-forwarded-user': 'r', 'x-forwarded-email': 'root@example.com' })).role, 'admin');
      assert.equal((await me({ 'x-forwarded-user': ['a', 'b'] })).role, 'anonymous', 'a duplicated header line is refused');
      const principal = Buffer.from(JSON.stringify({ auth_typ: 'aad', claims: [{ typ: 'name', val: 'Easy Alice' }] })).toString('base64');
      const easy = await me({ 'x-ms-client-principal': principal, 'x-ms-client-principal-id': OID });
      assert.deepEqual([easy.via, easy.user.id, easy.user.name], ['proxy', OID, 'Easy Alice']);
    });
  });

  test('admin API tokens: create, use as a bearer credential, list and revoke', async () => {
    await withApp(idp, { sso: false }, async ({ app, browser }) => {
      const url = (p) => `${app.api}${p}`;
      const call = async (token, route = '/api/debug/member', init = {}) => {
        const res = await fetch(url(route), { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
        const text = await res.text();
        return { status: res.status, json: text ? JSON.parse(text) : null };
      };
      assert.equal((await browser.request(url('/api/admin/tokens'))).status, 401);
      const wrong = await browser.post(app, '/api/auth/admin-token', { token: 'wrong-token-value' });
      assert.deepEqual([wrong.status, wrong.json.error.code], [401, 'invalid_admin_token']);
      assert.ok(!browser.get('oracle_session'));
      const ok = await browser.post(app, '/api/auth/admin-token', { token: ADMIN });
      assert.deepEqual([ok.status, ok.json.ok, ok.json.role, ok.json.via], [200, true, 'admin', 'admin-token']);
      assert.ok(!browser.get('oracle_session').line.includes(ADMIN.slice(0, 12)));
      assert.deepEqual((await browser.request(url('/api/admin/tokens'))).json, { tokens: [] });

      const created = await browser.post(app, '/api/admin/tokens', { name: 'MCP client', role: 'member' });
      assert.equal(created.status, 200);
      assert.equal(created.headers.get('cache-control'), 'no-store');
      const { id, token, record } = created.json;
      assert.match(token, /^orc_[A-Za-z0-9_-]{43}$/);
      assert.deepEqual([record.name, record.role, record.status, 'hash' in record], ['MCP client', 'member', 'active', false]);
      const listed = await browser.request(url('/api/admin/tokens'));
      assert.ok(!listed.text.includes(token) && !listed.text.includes(hashToken(token)), 'the list never shows the token or its hash');
      assert.equal(listed.json.tokens.length, 1);

      const used = await call(token);
      assert.deepEqual([used.status, used.json.role], [200, 'member']);
      assert.equal((await call(token, '/api/admin/tokens')).status, 403, 'a member token is not an admin');
      const memberCreate = await call(token, '/api/admin/tokens', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"x","role":"admin"}' });
      assert.equal(memberCreate.status, 403, 'a member token cannot mint tokens');
      assert.equal((await call(null, '/api/admin/tokens')).status, 401);

      const viewer = (await browser.post(app, '/api/admin/tokens', { name: 'viewer', role: 'read' })).json;
      const readUse = await call(viewer.token);
      assert.equal(readUse.status, 403);
      assert.match(readUse.json.error.message, /read-only/);

      const revoke = (tokenId, headers = { origin: app.url }) => browser.request(url(`/api/admin/tokens/${tokenId}`), { method: 'DELETE', headers });
      const del = await revoke(id);
      assert.deepEqual([del.status, del.json], [200, { ok: true }]);
      assert.equal((await call(token)).status, 401, 'a revoked token stops working at once');
      assert.equal((await revoke(id)).status, 200, 'revoking twice is harmless');
      assert.equal((await revoke('tok_doesnotexist')).status, 404);
      for (const bad of [{ role: 'member' }, { name: 'x', role: 'owner' }, { name: 'x', role: 'member', expiresAt: '2001-01-01' }, { name: 'x'.repeat(100), role: 'read' }]) {
        assert.equal((await browser.post(app, '/api/admin/tokens', bad)).status, 400, JSON.stringify(bad));
      }
      assert.equal((await call(ADMIN, '/api/admin/tokens')).status, 200, 'the admin token works as a bearer credential too');

      for (const origin of ['https://evil.example', 'null']) {
        const res = await browser.request(url('/api/admin/tokens'), { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ name: 'csrf', role: 'admin' }) });
        assert.deepEqual([res.status, res.json.error.code], [403, 'cross_site']);
        assert.equal((await revoke(viewer.id, { origin })).status, 403);
      }
      assert.equal((await call(viewer.token, '/api/debug/member')).status, 403, 'the viewer token survived the forged revoke (and is still only read-only)');
      assert.equal((await browser.request(url('/api/admin/tokens'))).json.tokens.length, 2);
      assert.deepEqual(app.audit.map((e) => e.event).filter((e) => e.startsWith('token.')), ['token.create', 'token.create', 'token.revoke', 'token.revoke']);
      const trail = JSON.stringify(app.audit);
      assert.ok(!trail.includes(token) && !trail.includes(ADMIN) && !trail.includes(viewer.token));
    });
  });

  test('the admin routes enforce the role themselves, even if the server pipeline does not', async () => {
    const st = buildStack({ adminToken: ADMIN });
    const router = new Router();
    buildAuthRoutes(router, { auth: st.auth, config: st.config, sessions: st.sessions, oidc: st.oidc, tokens: st.tokens });
    const who = {
      anonymous: { role: 'anonymous', user: null, via: 'none' },
      read: { role: 'anonymous', user: { id: 'token:x', name: 'r', email: '' }, via: 'bearer', token: { id: 'x', name: 'r', role: 'read' } },
      member: { role: 'member', user: { id: 'u', name: 'u', email: '' }, via: 'session' },
    };
    for (const [method, route, params] of [['GET', '/api/admin/tokens', {}], ['POST', '/api/admin/tokens', {}], ['DELETE', '/api/admin/tokens/tok_x', { id: 'tok_x' }]]) {
      const m = router.match(method, route);
      for (const [name, status] of [['anonymous', 401], ['read', 403], ['member', 403]]) {
        const ctx = { req: fakeReq({ headers: {} }), res: fakeRes(), url: new URL(`http://x${route}`), params, query: {}, auth: who[name], config: st.config, json: async () => ({ name: 'sneaky', role: 'admin' }) };
        await expectError(async () => m.handler(ctx), { status }, `${method} ${route} as ${name}`);
      }
    }
    assert.deepEqual(await st.tokens.list(), [], 'nothing was created');
  });

  test('malformed admin-token requests are refused', async () => {
    await withApp(idp, { sso: false }, async ({ app, browser }) => {
      const post = (body) => browser.request(`${app.api}/api/auth/admin-token`, { method: 'POST', headers: { 'content-type': 'application/json', origin: app.url }, body });
      assert.deepEqual([(await post('{not json')).status, (await post('"text"')).status], [400, 400]);
      assert.equal((await post(JSON.stringify({ token: 'x'.repeat(6000) }))).status, 413);
      for (const body of ['[1,2]', '{}', '{"token":123}', '{"token":null}', '{"token":["x"]}']) assert.equal((await post(body)).status, 401, body);
      assert.ok(!browser.get('oracle_session'));
    });
  });

});

describe('source hygiene', () => {
  const files = ['secrets', 'session', 'oidc', 'tokens', 'auth'].map((n) => path.join(ROOT, 'server', 'lib', `${n}.mjs`));

  test('only node: built-ins and sibling modules are imported', () => {
    const allowed = new Set(['./http.mjs', './store.mjs', './secrets.mjs', './session.mjs', './oidc.mjs', './tokens.mjs']);
    for (const file of files) {
      const imports = [...fs.readFileSync(file, 'utf8').matchAll(/^import\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
      assert.ok(imports.length > 0);
      for (const spec of imports) assert.ok(spec.startsWith('node:') || allowed.has(spec), `${path.basename(file)} imports ${spec}`);
    }
  });

  test('no eval, no dynamic code, no child processes, no logging, no environment access', () => {
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      for (const pattern of [/\beval\s*\(/, /new\s+Function\s*\(/, /child_process/, /console\.(log|info|warn|error|debug)/, /process\.env/, /Math\.random/]) {
        assert.ok(!pattern.test(src), `${path.basename(file)} matches ${pattern}`);
      }
    }
  });
});
