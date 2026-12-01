// OpenID Connect sign-in for the Oracle server: Authorization Code flow with PKCE (S256), state and nonce.
// Hostile input everywhere: the ID token is verified (signature, issuer, audience, time, nonce) before a single claim is trusted.
// Nothing is logged, tokens never appear in URLs, and the access token is never kept.
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { HttpError, serializeCookie } from './http.mjs';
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
};
const tokenError = (reason) => fail(reason === 'not_allowed' || reason === 'email_unverified' ? 403 : 401, reason === 'not_allowed' ? 'sso_not_allowed' : 'id_token_invalid', TOKEN_MESSAGES[reason], reason);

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
    if (form.startsWith('//') || form.includes('\\') || /[\x00-\x20\x7f]/.test(form)) return fallback;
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

// <part 2 follows>
