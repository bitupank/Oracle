// OpenID Connect sign-in for the Oracle server: Authorization Code flow with PKCE (S256), state and nonce.
// Hostile input everywhere: the ID token is verified (signature, issuer, audience, time, nonce) before a single claim is trusted.
// Nothing is logged, tokens never appear in URLs, and the access token is never kept.
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { HttpError, parseCookies, serializeCookie } from './http.mjs';
import { safeEqual, sha256Hex } from './secrets.mjs';

const STATE_PURPOSE = 'oidc-state';
const STATE_TTL_SEC = 600;
const LEEWAY_SEC = 120;
const DISCOVERY_TTL_MS = 3_600_000;
const JWKS_TTL_MS = 3_600_000;
const JWKS_COOLDOWN_MS = 10_000;
const MAX_ID_TOKEN = 65_536;
const MAX_JSON_BYTES = 1 << 20;
const FETCH_TIMEOUT_MS = 10_000;
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (status, code, message, reason) => new HttpError(status, message, code, reason ? { reason } : undefined);

const TOKEN_MESSAGES = {
  malformed: 'The sign-in response was not in the expected format, so it was rejected. Try again; if it keeps happening, ask the administrator.',
  alg_not_allowed: 'The sign-in response used a signing method that is not accepted, so it was rejected.',
  unsupported_header: 'The sign-in response used features this Oracle does not accept, so it was rejected.',
  unknown_kid: 'The sign-in response was signed with a key this Oracle does not know. Try again in a minute; if it keeps happening, ask the administrator to check the provider settings.',
  bad_signature: 'The sign-in response could not be verified, so it was rejected.',
  iss_mismatch: 'The sign-in response came from a different provider than the one this Oracle trusts, so it was rejected.',
  tenant_mismatch: 'The sign-in response came from an organisation this Oracle cannot verify, so it was rejected.',
  aud_mismatch: 'The sign-in response was issued for a different application, so it was rejected.',
  azp_mismatch: 'The sign-in response was issued for a different application, so it was rejected.',
  expired: 'The sign-in response has expired. Try again; if it keeps happening, check that the server clock is correct.',
  not_yet_valid: 'The sign-in response is not valid yet. Check that the server clock is correct.',
  nonce_mismatch: 'This sign-in does not match the one started in this browser, so it was rejected. Start again.',
  missing_claim: 'The sign-in response is missing details this Oracle needs, so it was rejected.',
  email_unverified: 'The provider has not verified your email address, so you cannot sign in with it. Verify it with the provider, then try again.',
  email_missing: 'The provider did not share an email address, which this Oracle needs to check who may sign in.',
  not_allowed: 'Your account is not on the list of people allowed to sign in to this Oracle. Ask the administrator to add you.',
  tenant_not_allowed: 'Your Microsoft organisation is not on the list of organisations allowed to sign in to this Oracle. Ask the administrator to add it.',
};
const DENIED = new Set(['not_allowed', 'tenant_not_allowed', 'email_unverified']);
const tokenError = (reason) =>
  fail(DENIED.has(reason) ? 403 : 401, reason === 'not_allowed' || reason === 'tenant_not_allowed' ? 'sso_not_allowed' : 'id_token_invalid', TOKEN_MESSAGES[reason], reason);

const parseUrl = (v) => { try { return new URL(v); } catch { return null; } };
const isLoopbackName = (h) => {
  const x = String(h).replace(/^\[|\]$/g, '').toLowerCase();
  return x === 'localhost' || x === '::1' || /^127(\.\d{1,3}){3}$/.test(x);
};
const printable = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max);
const lowerList = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean);
const normGroup = (g) => (GUID_RE.test(g) ? g.toLowerCase() : g);

// ---------- return path (open-redirect protection) ----------
const PROBE_ORIGIN = 'http://return-to.invalid';

// Accepts only a same-site path that starts with a single slash. Everything else becomes `fallback`.
export function safeReturnTo(raw, fallback = '/') {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) return fallback;
  // Printable ASCII only: browsers silently drop tabs and line breaks inside URLs, which could turn "/<tab>/host" into "//host".
  if (!/^\/[\x21-\x7e]*$/.test(raw)) return fallback;
  let form = raw;
  let settled = false;
  for (let round = 0; round < 4 && !settled; round++) {
    if (form.startsWith('//') || form.includes('\\') || /[\x00-\x1f\x7f]/.test(form)) return fallback;
    let next;
    try { next = decodeURIComponent(form); } catch { return fallback; }
    settled = next === form;
    form = next;
  }
  if (!settled) return fallback;
  try {
    const u = new URL(raw, PROBE_ORIGIN);
    if (u.origin !== PROBE_ORIGIN || u.pathname.startsWith('//')) return fallback;
  } catch {
    return fallback;
  }
  return raw;
}

// ---------- network ----------
async function defaultFetchJson(url, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(url, { method, headers: { accept: 'application/json', ...headers }, body, redirect: 'manual', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  const chunks = [];
  let size = 0;
  const reader = res.body?.getReader();
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_JSON_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('The response was too large.');
      }
      chunks.push(value);
    }
  }
  let json = null;
  try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* not JSON */ }
  return { status: res.status, json };
}

// ---------- JWS ----------
const ALGS = Object.freeze({
  RS256: { kty: 'RSA', hash: 'sha256' },
  RS384: { kty: 'RSA', hash: 'sha384' },
  RS512: { kty: 'RSA', hash: 'sha512' },
  PS256: { kty: 'RSA', hash: 'sha256', pss: true },
  PS384: { kty: 'RSA', hash: 'sha384', pss: true },
  PS512: { kty: 'RSA', hash: 'sha512', pss: true },
  ES256: { kty: 'EC', hash: 'sha256', crv: 'P-256', size: 64 },
  ES384: { kty: 'EC', hash: 'sha384', crv: 'P-384', size: 96 },
  ES512: { kty: 'EC', hash: 'sha512', crv: 'P-521', size: 132 },
});

const B64URL = /^[A-Za-z0-9_-]+$/;

function decodeJsonPart(part) {
  if (!B64URL.test(part)) return null;
  try {
    const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

// The key type comes from the provider's key set, never from the token, so a token cannot choose how it is checked.
function importJwk(jwk) {
  try {
    if (jwk.kty === 'RSA' && typeof jwk.n === 'string' && typeof jwk.e === 'string') {
      const key = crypto.createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
      if ((key.asymmetricKeyDetails?.modulusLength || 0) < 2048) return null;
      return { kty: 'RSA', key };
    }
    if (jwk.kty === 'EC' && typeof jwk.x === 'string' && typeof jwk.y === 'string' && ['P-256', 'P-384', 'P-521'].includes(jwk.crv)) {
      return { kty: 'EC', crv: jwk.crv, key: crypto.createPublicKey({ key: { kty: 'EC', crv: jwk.crv, x: jwk.x, y: jwk.y }, format: 'jwk' }) };
    }
  } catch { /* unusable key */ }
  return null;
}

function parseJwks(json) {
  if (!json || !Array.isArray(json.keys)) return [];
  const out = [];
  for (const jwk of json.keys.slice(0, 64)) {
    if (!jwk || typeof jwk !== 'object') continue;
    if (jwk.use !== undefined && jwk.use !== 'sig') continue;
    if (Array.isArray(jwk.key_ops) && !jwk.key_ops.includes('verify')) continue;
    const k = importJwk(jwk);
    if (k) out.push({ ...k, kid: typeof jwk.kid === 'string' ? jwk.kid : '', alg: typeof jwk.alg === 'string' ? jwk.alg : '' });
  }
  return out;
}

function selectKeys(keys, alg, kid) {
  const spec = ALGS[alg];
  const fit = keys.filter((k) => k.kty === spec.kty && (!spec.crv || k.crv === spec.crv) && (!k.alg || k.alg === alg));
  if (kid) return fit.filter((k) => k.kid === kid);
  return fit.length === 1 ? fit : []; // no kid: only safe when there is no ambiguity
}

function checkSignature(alg, key, signingInput, signature) {
  const spec = ALGS[alg];
  const data = Buffer.from(signingInput, 'ascii');
  try {
    if (spec.kty === 'EC') {
      if (signature.length !== spec.size) return false;
      return crypto.verify(spec.hash, data, { key, dsaEncoding: 'ieee-p1363' }, signature);
    }
    if (spec.pss) {
      return crypto.verify(spec.hash, data, { key, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST }, signature);
    }
    return crypto.verify(spec.hash, data, { key, padding: crypto.constants.RSA_PKCS1_PADDING }, signature);
  } catch {
    return false;
  }
}

// ---------- people ----------
function normEmail(v) {
  if (typeof v !== 'string') return '';
  const e = v.trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]{1,64}@[^\s@]{1,253}$/.test(e) || /[\u0000-\u001f\u007f]/.test(e)) return '';
  return e;
}

// A claim by exact name, or by dotted path such as realm_access.roles (Keycloak).
function claimAt(claims, name) {
  if (Object.prototype.hasOwnProperty.call(claims, name)) return claims[name];
  if (!name.includes('.')) return undefined;
  let cur = claims;
  for (const part of name.split('.')) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function groupsOf(claims, name) {
  const v = claimAt(claims, name);
  const list = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  return list.filter((g) => typeof g === 'string' && g && g.length <= 256).slice(0, 500);
}

// ---------- configuration ----------
const MULTI_TENANT = /\/(common|organizations|consumers)\//i;
const CONSUMERS_TID = '9188040d-6c67-4c5b-b112-36a304b66dad';
const GOOGLE_ISSUER = 'https://accounts.google.com';
const TENANTS_PROBLEM =
  'Single sign-on is set up for Microsoft accounts from any organisation, but no allowed organisations are listed, so sign-in is switched off for safety. The administrator needs to list the allowed tenant IDs (ORACLE_OIDC_ALLOWED_TENANTS) or put the tenant ID in the issuer address.';

function normalizeConfig(c) {
  const issuer = typeof c.issuer === 'string' ? c.issuer.trim() : ''; // compared exactly: a trailing slash matters
  const url = parseUrl(issuer);
  if (!url || !/^https?:$/.test(url.protocol) || url.search || url.hash || url.username || url.password) {
    throw new Error('The single sign-on issuer must be a full web address such as https://login.example.com, without a query string.');
  }
  if (url.protocol !== 'https:' && !isLoopbackName(url.hostname)) {
    throw new Error('The single sign-on issuer must start with https:// (plain http is only allowed for localhost).');
  }
  const clientId = typeof c.clientId === 'string' ? c.clientId.trim() : '';
  if (!clientId) throw new Error('Single sign-on needs a client ID from your identity provider.');
  const scopes = (Array.isArray(c.scopes) && c.scopes.length ? c.scopes : ['openid', 'profile', 'email']).map(String).filter((s) => /^[\x21\x23-\x5b\x5d-\x7e]{1,100}$/.test(s));
  if (!scopes.includes('openid')) scopes.unshift('openid');
  const isEntra = c.isEntra === true;
  const strings = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).trim()).filter(Boolean);
  return {
    issuer,
    httpOk: url.protocol === 'http:',
    clientId,
    clientSecret: typeof c.clientSecret === 'string' ? c.clientSecret : '',
    scopes: [...new Set(scopes)],
    allowedDomains: lowerList(c.allowedDomains).map((d) => d.replace(/^@/, '')),
    allowedEmails: lowerList(c.allowedEmails),
    allowedTenants: lowerList(c.allowedTenants),
    adminEmails: lowerList(c.adminEmails),
    adminSubs: strings(c.adminSubs),
    adminGroups: strings(c.adminGroups).map(normGroup),
    groupClaim: typeof c.groupClaim === 'string' && c.groupClaim.trim() ? c.groupClaim.trim() : 'groups',
    requireEmailVerified: c.requireEmailVerified !== false,
    isEntra,
    multiTenant: isEntra && MULTI_TENANT.test(url.pathname),
    label: printable(c.label || 'Sign in with SSO', 60) || 'Sign in with SSO',
  };
}

function disabledOidc() {
  const off = () => { throw fail(404, 'sso_disabled', 'Single sign-on is not set up on this server. Ask the administrator, or use an admin token.'); };
  return { enabled: false, label: '', problem: null, startLogin: async () => off(), handleCallback: async () => off(), discovery: async () => off() };
}

const formEncode = (s) => encodeURIComponent(s);

export function createOidc(oidcConfig, { secretBox, fetchJson = defaultFetchJson, now = Date.now } = {}) {
  if (!oidcConfig) return disabledOidc();
  if (!secretBox) throw new Error('Single sign-on needs a secret box.');
  const cfg = normalizeConfig(oidcConfig);
  const problem = cfg.multiTenant && !cfg.allowedTenants.length ? TENANTS_PROBLEM : null;
  let disco = null;
  let discoAt = 0;
  let discoPending = null;
  let keys = null;
  let keysAt = 0;
  let keysTriedAt = -Infinity;
  let keysPending = null;
  const used = new Map(); // sha256(state) -> expiry (ms): each state works once

  const unreachable = () => fail(502, 'sso_unreachable', 'The sign-in provider could not be reached. Wait a minute and try again, or ask the administrator to check the single sign-on settings.');
  async function remote(url, init) {
    try { return await fetchJson(url, init); } catch { throw unreachable(); }
  }
  const misconfigured = () => fail(503, 'sso_misconfigured', problem);

  // ----- discovery -----
  function issuerMatches(value) {
    if (typeof value !== 'string') return false;
    if (!cfg.multiTenant) return value === cfg.issuer;
    const template = cfg.issuer.replace(MULTI_TENANT, '/{tenantid}/');
    const consumers = /\/consumers\//i.test(cfg.issuer) ? cfg.issuer.replace(MULTI_TENANT, `/${CONSUMERS_TID}/`) : null;
    return value === template || value === consumers;
  }

  function endpointOk(value) {
    const u = typeof value === 'string' ? parseUrl(value) : null;
    if (!u || u.username || u.password || u.hash) return null;
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && cfg.httpOk && isLoopbackName(u.hostname)) return u.href;
    return null;
  }

  async function loadDiscovery() {
    const res = await remote(`${cfg.issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`);
    const doc = res && res.status === 200 ? res.json : null;
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
      throw fail(502, 'sso_discovery_failed', 'The sign-in provider did not return its settings. Check the issuer address in the single sign-on settings.');
    }
    if (!issuerMatches(doc.issuer)) {
      throw fail(502, 'sso_issuer_mismatch', `The sign-in provider describes itself as "${printable(doc.issuer, 120)}", which is not the issuer this Oracle is set up for ("${printable(cfg.issuer, 120)}"). Use exactly the issuer the provider reports, including any trailing slash.`);
    }
    const authorization = endpointOk(doc.authorization_endpoint);
    const token = endpointOk(doc.token_endpoint);
    const jwks = endpointOk(doc.jwks_uri);
    if (!authorization || !token || !jwks) {
      throw fail(502, 'sso_discovery_invalid', 'The sign-in provider gave addresses that are not safe to use (they must start with https://). Check the single sign-on settings.');
    }
    const lists = (field) => (Array.isArray(doc[field]) ? doc[field] : null);
    if (lists('response_types_supported') && !lists('response_types_supported').includes('code')) throw fail(502, 'sso_discovery_invalid', 'The sign-in provider does not offer the authorization code flow, which this Oracle needs.');
    if (lists('grant_types_supported') && !lists('grant_types_supported').includes('authorization_code')) throw fail(502, 'sso_discovery_invalid', 'The sign-in provider does not offer the authorization code flow, which this Oracle needs.');
    if (lists('code_challenge_methods_supported') && !lists('code_challenge_methods_supported').includes('S256')) throw fail(502, 'sso_discovery_invalid', 'The sign-in provider does not support PKCE (S256), which this Oracle requires.');
    if (lists('id_token_signing_alg_values_supported') && !lists('id_token_signing_alg_values_supported').some((a) => Object.hasOwn(ALGS, a))) {
      throw fail(502, 'sso_discovery_invalid', 'The sign-in provider signs its responses with methods this Oracle does not accept.');
    }
    const methods = lists('token_endpoint_auth_methods_supported');
    disco = Object.freeze({
      issuer: doc.issuer,
      authorization_endpoint: authorization,
      token_endpoint: token,
      jwks_uri: jwks,
      token_endpoint_auth_methods_supported: methods ? methods.filter((m) => typeof m === 'string').slice(0, 20) : null,
    });
    discoAt = now();
    return disco;
  }

  function discovery() {
    if (disco && now() - discoAt < DISCOVERY_TTL_MS) return Promise.resolve(disco);
    if (!discoPending) discoPending = loadDiscovery().finally(() => { discoPending = null; });
    return discoPending;
  }

  // ----- signing keys -----
  async function loadKeys() {
    const res = await remote(disco.jwks_uri);
    const parsed = res && res.status === 200 ? parseJwks(res.json) : [];
    if (!parsed.length) throw fail(502, 'sso_keys_unavailable', 'The sign-in provider did not publish usable signing keys. Try again in a minute, or ask the administrator to check the provider.');
    keys = parsed;
    keysAt = now();
    return keys;
  }

  function getKeys(force) {
    if (!force && keys && now() - keysAt < JWKS_TTL_MS) return Promise.resolve(keys);
    if (!keysPending) {
      keysTriedAt = now();
      keysPending = loadKeys().finally(() => { keysPending = null; });
    }
    return keysPending;
  }

  // An unknown key id triggers one refresh (rotation), but never more than one per cooldown.
  async function findKeys(alg, kid) {
    let found = selectKeys(await getKeys(false), alg, kid);
    if (!found.length && now() - keysTriedAt >= JWKS_COOLDOWN_MS) found = selectKeys(await getKeys(true), alg, kid);
    return found;
  }

  // ----- ID token -----
  async function verifyJws(token) {
    if (typeof token !== 'string' || !token || token.length > MAX_ID_TOKEN) throw tokenError('malformed');
    const parts = token.split('.');
    if (parts.length !== 3) throw tokenError('malformed');
    const header = decodeJsonPart(parts[0]);
    if (!header) throw tokenError('malformed');
    // "none", HS* and anything unlisted stop here; a token never gets to pick how it is verified.
    if (typeof header.alg !== 'string' || !Object.hasOwn(ALGS, header.alg)) throw tokenError('alg_not_allowed');
    if (header.crit !== undefined || (typeof header.typ === 'string' && /at\+jwt/i.test(header.typ))) throw tokenError('unsupported_header');
    if (header.kid !== undefined && (typeof header.kid !== 'string' || header.kid.length > 256)) throw tokenError('malformed');
    if (!B64URL.test(parts[2])) throw tokenError('malformed');
    const claims = decodeJsonPart(parts[1]);
    if (!claims) throw tokenError('malformed');
    const candidates = await findKeys(header.alg, header.kid || '');
    if (!candidates.length) throw tokenError('unknown_kid');
    const signature = Buffer.from(parts[2], 'base64url');
    if (!candidates.some((k) => checkSignature(header.alg, k.key, `${parts[0]}.${parts[1]}`, signature))) throw tokenError('bad_signature');
    return claims;
  }

  function checkClaims(claims, expectedNonce) {
    const nowSec = Math.floor(now() / 1000);
    const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
    let accepted = cfg.issuer === GOOGLE_ISSUER ? [cfg.issuer, 'accounts.google.com'] : [cfg.issuer];
    if (cfg.multiTenant) {
      if (typeof claims.tid !== 'string' || !GUID_RE.test(claims.tid)) throw tokenError('tenant_mismatch');
      accepted = [disco.issuer.replace('{tenantid}', () => claims.tid)];
    }
    if (typeof claims.iss !== 'string' || !accepted.includes(claims.iss)) throw tokenError('iss_mismatch');
    const aud = claims.aud;
    const audiences = typeof aud === 'string' ? [aud] : Array.isArray(aud) && aud.length && aud.every((a) => typeof a === 'string') ? aud : null;
    if (!audiences || !audiences.includes(cfg.clientId)) throw tokenError('aud_mismatch');
    if (claims.azp !== undefined && claims.azp !== cfg.clientId) throw tokenError('azp_mismatch');
    if (audiences.length > 1 && claims.azp !== cfg.clientId) throw tokenError('azp_mismatch');
    if (!isNum(claims.exp) || !isNum(claims.iat)) throw tokenError('missing_claim');
    if (claims.exp + LEEWAY_SEC <= nowSec) throw tokenError('expired');
    if (claims.iat - LEEWAY_SEC > nowSec) throw tokenError('not_yet_valid');
    if (claims.nbf !== undefined) {
      if (!isNum(claims.nbf)) throw tokenError('malformed');
      if (claims.nbf - LEEWAY_SEC > nowSec) throw tokenError('not_yet_valid');
    }
    if (typeof claims.nonce !== 'string' || !claims.nonce || !safeEqual(claims.nonce, expectedNonce)) throw tokenError('nonce_mismatch');
    if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) throw tokenError('missing_claim');
    const tenant = typeof claims.tid === 'string' && GUID_RE.test(claims.tid) ? claims.tid.toLowerCase() : '';
    if (cfg.isEntra && !tenant) throw tokenError('tenant_mismatch');
    if (cfg.allowedTenants.length && !cfg.allowedTenants.includes(tenant)) throw tokenError('tenant_not_allowed');
    return tenant;
  }

  // ----- who is signing in -----
  function buildUser(claims, tenant) {
    const text = (v) => (typeof v === 'string' ? printable(v, 200) : '');
    const email = claims.email === undefined ? '' : normEmail(claims.email);
    const verified = claims.email_verified === true || claims.email_verified === 'true' || claims.xms_edov === true;
    if (email && cfg.requireEmailVerified && !verified) throw tokenError('email_unverified');
    if (cfg.allowedDomains.length || cfg.allowedEmails.length) {
      if (!email) throw tokenError('email_missing');
      const domain = email.slice(email.lastIndexOf('@') + 1);
      if (!cfg.allowedEmails.includes(email) && !cfg.allowedDomains.includes(domain)) throw tokenError('not_allowed');
    }
    // Entra: the email claim can be edited, so people are identified by organisation + object id. Email is for display.
    const oid = typeof claims.oid === 'string' && GUID_RE.test(claims.oid) ? claims.oid.toLowerCase() : '';
    const id = cfg.isEntra ? `${tenant}:${oid || claims.sub}` : claims.sub;
    if (id.length > 255) throw tokenError('missing_claim');
    const groups = [...new Set([...groupsOf(claims, cfg.groupClaim), ...groupsOf(claims, 'groups'), ...groupsOf(claims, 'roles')])].slice(0, 500);
    const admin =
      (email && cfg.adminEmails.includes(email)) ||
      cfg.adminSubs.some((a) => a === claims.sub || a === id || (oid && GUID_RE.test(a) && a.toLowerCase() === oid)) ||
      groups.some((g) => cfg.adminGroups.includes(normGroup(g)));
    const name = text(claims.name) || text(claims.preferred_username) || (email ? email.slice(0, email.lastIndexOf('@')) : '') || 'Signed-in user';
    return { sub: id, email, name, groups: groups.slice(0, 50), role: admin ? 'admin' : 'member' };
  }

  // ----- the sign-in round trip -----
  const stateCookieName = (state, ru) => `${ru.protocol === 'https:' ? '__Secure-' : ''}oracle_oidc_${sha256Hex(state).slice(0, 16)}`;
  const stateCookieOptions = (ru) => ({ path: ru.pathname, httpOnly: true, secure: ru.protocol === 'https:', sameSite: 'Lax' });
  const stateProblem = (reason, message) =>
    fail(400, 'sso_state_invalid', message || 'Your sign-in could not be completed: it was not started in this browser, it took more than 10 minutes, or cookies are blocked. Open the sign-in link again and make sure this site may use cookies.', reason);

  function redirectTarget(value) {
    const u = typeof value === 'string' ? parseUrl(value) : null;
    if (!u || !/^https?:$/.test(u.protocol) || u.hash || u.username || u.password || !/^\/[A-Za-z0-9._~/%-]*$/.test(u.pathname)) {
      throw fail(400, 'bad_host', 'The address used to reach this server cannot be used for sign-in. Open the Oracle at the address the administrator gave you.');
    }
    return u;
  }

  function markUsed(key, expiresMs) {
    const t = now();
    if (used.size >= 5000) for (const [k, v] of used) if (v <= t) used.delete(k);
    if (used.size >= 10000) used.delete(used.keys().next().value);
    used.set(key, expiresMs);
  }

  function providerDeclined(q) {
    const code = /^[a-z_]{1,40}$/.test(q.error) ? q.error : 'error';
    const detail = typeof q.error_description === 'string' ? printable(q.error_description, 300) : '';
    return fail(401, 'sso_declined', `The sign-in provider did not complete the sign-in (${code}).${detail ? ` It said: ${detail}` : ''} Try again, or ask the administrator if it keeps happening.`, code);
  }

  async function exchange(doc, code, verifier, redirectUri) {
    const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
    const headers = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
    if (cfg.clientSecret) {
      const offered = doc.token_endpoint_auth_methods_supported;
      if (offered && !offered.includes('client_secret_basic') && offered.includes('client_secret_post')) {
        form.set('client_id', cfg.clientId);
        form.set('client_secret', cfg.clientSecret);
      } else {
        headers.authorization = `Basic ${Buffer.from(`${formEncode(cfg.clientId)}:${formEncode(cfg.clientSecret)}`).toString('base64')}`;
      }
    } else {
      form.set('client_id', cfg.clientId); // public client: PKCE is the proof
    }
    const res = await remote(doc.token_endpoint, { method: 'POST', headers, body: form.toString() });
    const json = res && res.json && typeof res.json === 'object' && !Array.isArray(res.json) ? res.json : null;
    if (!res || res.status !== 200 || !json || json.error) {
      const why = json && typeof json.error === 'string' && /^[a-z_]{1,40}$/.test(json.error) ? json.error : `HTTP ${Number(res && res.status) || 'error'}`;
      throw fail(502, 'sso_token_rejected', `The sign-in provider did not accept the sign-in (${why}). Start the sign-in again; if it keeps happening, ask the administrator to check the client ID and secret.`, why);
    }
    if (typeof json.id_token !== 'string' || !json.id_token) {
      throw fail(502, 'sso_no_id_token', 'The sign-in provider did not send an ID token. The administrator should check that the "openid" scope is allowed for this application.');
    }
    return json.id_token; // the access token in the same response is deliberately dropped
  }

  async function startLogin({ redirectUri, returnTo } = {}) {
    if (problem) throw misconfigured();
    const ru = redirectTarget(redirectUri);
    const doc = await discovery();
    const state = crypto.randomBytes(24).toString('base64url');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const verifier = crypto.randomBytes(48).toString('base64url');
    const t = Math.floor(now() / 1000);
    const payload = { v: 1, s: state, n: nonce, c: verifier, r: safeReturnTo(returnTo, '/'), u: redirectUri, iat: t, exp: t + STATE_TTL_SEC };
    const url = new URL(doc.authorization_endpoint);
    const params = {
      response_type: 'code',
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      scope: cfg.scopes.join(' '),
      state,
      nonce,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    };
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const cookie = serializeCookie(stateCookieName(state, ru), secretBox.encrypt(JSON.stringify(payload), STATE_PURPOSE), { ...stateCookieOptions(ru), maxAge: STATE_TTL_SEC });
    return { location: url.href, setCookies: [cookie] };
  }

  async function handleCallback({ query, cookies, redirectUri } = {}) {
    if (problem) throw misconfigured();
    const ru = redirectTarget(redirectUri);
    const q = query instanceof URLSearchParams ? Object.fromEntries(query) : query && typeof query === 'object' ? query : {};
    const state = typeof q.state === 'string' ? q.state : '';
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(state)) throw stateProblem('missing_state');
    const name = stateCookieName(state, ru);
    const clear = serializeCookie(name, '', { ...stateCookieOptions(ru), maxAge: 0, expires: new Date(0) });
    const refuse = (err) => { err.clearCookies = [clear]; return err; };
    const jar = typeof cookies === 'string' ? parseCookies(cookies) : cookies instanceof Map ? Object.fromEntries(cookies) : cookies || {};
    const raw = typeof jar[name] === 'string' ? jar[name] : '';
    if (!raw) throw refuse(stateProblem('no_cookie'));
    let payload;
    try { payload = JSON.parse(secretBox.decrypt(raw, STATE_PURPOSE)); } catch { throw refuse(stateProblem('bad_cookie')); }
    if (!payload || payload.v !== 1 || ['s', 'n', 'r', 'u'].some((k) => typeof payload[k] !== 'string') || !Number.isFinite(payload.exp)) throw refuse(stateProblem('bad_cookie'));
    if (typeof payload.c !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(payload.c)) {
      throw refuse(stateProblem('no_verifier', 'Your sign-in could not be completed because its security details are missing. Open the sign-in link again.'));
    }
    if (now() >= payload.exp * 1000) throw refuse(stateProblem('expired'));
    if (!safeEqual(payload.s, state)) throw refuse(stateProblem('state_mismatch'));
    if (payload.u !== redirectUri) throw refuse(stateProblem('redirect_mismatch'));
    const stateKey = sha256Hex(state);
    if (used.has(stateKey)) throw refuse(stateProblem('replayed', 'This sign-in link was already used. Open the sign-in link again.'));
    markUsed(stateKey, payload.exp * 1000);
    try {
      if (typeof q.error === 'string' && q.error) throw providerDeclined(q);
      const code = typeof q.code === 'string' ? q.code : '';
      if (!code || code.length > 4096) throw fail(400, 'sso_no_code', 'The sign-in provider did not send back a sign-in code. Try again.');
      const doc = await discovery();
      const claims = await verifyJws(await exchange(doc, code, payload.c, redirectUri));
      const user = buildUser(claims, checkClaims(claims, payload.n));
      return { user, returnTo: safeReturnTo(payload.r, '/'), clearCookies: [clear] };
    } catch (e) {
      if (e instanceof HttpError && !e.clearCookies) e.clearCookies = [clear];
      throw e;
    }
  }

  return { enabled: true, label: cfg.label, problem, startLogin, handleCallback, discovery };
}
