// A real local OpenID Connect provider for tests, served on 127.0.0.1: discovery, JWKS (RSA and EC keys), an authorize
// endpoint that redirects back with code + state, and a token endpoint that checks PKCE (S256) and client authentication.
// The mock signs with throwaway keys. Claim switches cover ordinary validation failures.
import http from 'node:http';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const b64u = (v) => Buffer.from(v).toString('base64url');
const enc = (o) => b64u(JSON.stringify(o));
const TENANT = '11111111-2222-3333-4444-555555555555';
const SEGMENT = /\/(organizations|common|consumers)\//i;

// Key generation is slow, so each key is made once per process and shared by every provider instance.
const pool = { rsa: [], ec: [] };
function keyPair(kind, index) {
  while (pool[kind].length <= index) {
    const n = pool[kind].length;
    const { publicKey, privateKey } = kind === 'rsa'
      ? crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
      : crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    pool[kind].push({ kind, publicKey, privateKey, kid: `${kind}-${n}-${crypto.randomBytes(3).toString('hex')}` });
  }
  return pool[kind][index];
}

function sign(alg, privateKey, input) {
  const data = Buffer.from(input);
  if (alg === 'RS256') return crypto.sign('sha256', data, privateKey);
  if (alg === 'PS256') return crypto.sign('sha256', data, { key: privateKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST });
  if (alg === 'ES256') return crypto.sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' });
  throw new Error(`The mock provider cannot sign with ${alg}.`);
}

const defaults = () => ({
  issuerPath: '', // '' | '/' (trailing slash, like Auth0) | '/organizations/v2.0' ...
  tenantTemplate: false, // discovery issuer contains {tenantid}; tokens get the tenant in iss
  authMethods: ['client_secret_basic'], // what the token endpoint accepts
  advertisedAuthMethods: null, // what discovery claims (defaults to authMethods)
  rsaAlg: 'RS256',
  omitAlg: false, // publish keys without an "alg" member, like Microsoft does
  keyIndex: 0,
  keepOld: [],
  discovery: {}, // overrides merged into the discovery document
  user: { sub: 'user-1', email: 'alice@example.com', email_verified: true, name: 'Alice Example' },
  claims: {}, // overrides merged into the ID token payload (undefined removes a claim)
  bad: null,
  signWith: 'rsa',
  authorizeError: null,
  tokenFailure: 0,
  omitIdToken: false,
  requirePkce: true,
  tokenRedirect: false, // answer the token request with a redirect, as a hostile or misconfigured provider might
});

export const BAD_TOKENS = [
  'unknown-kid', 'wrong-iss', 'wrong-aud', 'azp-mismatch',
  'multi-aud-no-azp', 'single-aud-wrong-azp', 'aud-array-without-client', 'expired',
  'expired-beyond-leeway', 'not-yet-valid', 'iat-future', 'no-exp',
  'no-iat', 'wrong-nonce', 'missing-nonce', 'email-unverified',
  'no-sub', 'crit-header', 'typ-at-jwt',
];

export async function startMockIdp(initial = {}) {
  const base = { clientId: 'oracle-test-client', clientSecret: 'oracle-test-secret-0123456789', redirectUris: [], now: Date.now };
  const state = { ...base, ...defaults(), ...initial };
  const codes = new Map();
  const requests = [];
  let origin = '';

  const issuer = () => origin + state.issuerPath;
  const docIssuer = () => (state.tenantTemplate ? origin + state.issuerPath.replace(SEGMENT, '/{tenantid}/') : issuer());
  const tokenIssuer = (tid) => (state.tenantTemplate ? origin + state.issuerPath.replace(SEGMENT, `/${tid || TENANT}/`) : issuer());
  const currentKeys = () => ({ rsa: keyPair('rsa', state.keyIndex), ec: keyPair('ec', state.keyIndex) });
  const jwkOf = (k) => ({ ...k.publicKey.export({ format: 'jwk' }), kid: k.kid, use: 'sig', ...(state.omitAlg ? {} : { alg: k.kind === 'rsa' ? state.rsaAlg : 'ES256' }) });
  const jwks = () => {
    const cur = currentKeys();
    const keys = [jwkOf(cur.rsa), jwkOf(cur.ec)];
    for (const i of state.keepOld) keys.push(jwkOf(keyPair('rsa', i)), jwkOf(keyPair('ec', i)));
    return { keys };
  };

  function discoveryDoc() {
    return {
      issuer: docIssuer(),
      authorization_endpoint: `${origin}/authorize`,
      token_endpoint: `${origin}/token`,
      jwks_uri: `${origin}/jwks`,
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256', 'ES256'],
      token_endpoint_auth_methods_supported: state.advertisedAuthMethods || state.authMethods,
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['openid', 'profile', 'email'],
      ...state.discovery,
    };
  }

  // The ID token for one authorization code, shaped by the `bad` switch.
  function mint(nonce) {
    const t = Math.floor(state.now() / 1000);
    const claims = { sub: 'user-1', aud: state.clientId, exp: t + 3600, iat: t, nonce, ...state.user, ...state.claims };
    if (!('iss' in state.claims)) claims.iss = tokenIssuer(claims.tid);
    const cur = currentKeys();
    const useEc = state.signWith === 'ec';
    const key = useEc ? cur.ec : cur.rsa;
    const alg = useEc ? 'ES256' : state.rsaAlg;
    const header = { alg, typ: 'JWT', kid: key.kid };
    const bad = state.bad;
    switch (bad) {
      case null: break;
      case 'unknown-kid': header.kid = 'no-such-key'; break;
      case 'no-kid': delete header.kid; break;
      case 'wrong-iss': claims.iss = 'https://evil.example'; break;
      case 'wrong-aud': claims.aud = 'some-other-client'; break;
      case 'azp-mismatch': claims.aud = [state.clientId, 'other-app']; claims.azp = 'other-app'; break;
      case 'multi-aud-no-azp': claims.aud = [state.clientId, 'other-app']; delete claims.azp; break;
      case 'single-aud-wrong-azp': claims.azp = 'other-app'; break;
      case 'aud-array-without-client': claims.aud = ['other-app']; break;
      case 'expired': claims.exp = t - 3600; claims.iat = t - 7200; break;
      case 'expired-beyond-leeway': claims.exp = t - 130; break;
      case 'not-yet-valid': claims.nbf = t + 3600; break;
      case 'iat-future': claims.iat = t + 3600; break;
      case 'no-exp': delete claims.exp; break;
      case 'no-iat': delete claims.iat; break;
      case 'wrong-nonce': claims.nonce = 'not-the-nonce-that-was-sent'; break;
      case 'missing-nonce': delete claims.nonce; break;
      case 'email-unverified': claims.email_verified = false; break;
      case 'no-sub': delete claims.sub; break;
      case 'crit-header': header.crit = ['exp']; break;
      case 'typ-at-jwt': header.typ = 'at+jwt'; break;
      default: throw new Error(`The mock provider does not know the bad-token switch "${bad}".`);
    }
    const input = `${enc(header)}.${enc(claims)}`;
    return `${input}.${b64u(sign(alg, key.privateKey, input))}`;
  }

  // ----- http plumbing -----
  const send = (res, status, body, type = 'application/json', extra = {}) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, { 'content-type': type, 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store', ...extra });
    res.end(text);
  };
  const readText = async (req, limit = 65_536) => {
    const chunks = [];
    let n = 0;
    for await (const c of req) { n += c.length; if (n > limit) throw new Error('too large'); chunks.push(c); }
    return Buffer.concat(chunks).toString('utf8');
  };

  function authorize(url, res) {
    const q = url.searchParams;
    if (q.get('client_id') !== state.clientId) return send(res, 400, 'unknown client', 'text/plain');
    const redirect = q.get('redirect_uri');
    if (!state.redirectUris.includes(redirect)) return send(res, 400, 'redirect_uri is not registered', 'text/plain');
    const back = (params) => {
      const to = new URL(redirect);
      for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) to.searchParams.set(k, v);
      res.writeHead(302, { location: to.href, 'cache-control': 'no-store' });
      res.end();
    };
    const stateParam = q.get('state') ?? undefined;
    if (q.get('response_type') !== 'code') return back({ error: 'unsupported_response_type', state: stateParam });
    const challenge = q.get('code_challenge') || '';
    if (state.requirePkce && (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge))) {
      return back({ error: 'invalid_request', error_description: 'PKCE with S256 is required', state: stateParam });
    }
    if (!(q.get('scope') || '').split(' ').includes('openid')) return back({ error: 'invalid_scope', state: stateParam });
    if (state.authorizeError) return back({ error: state.authorizeError.error, error_description: state.authorizeError.description, state: stateParam });
    const code = crypto.randomBytes(24).toString('base64url');
    codes.set(code, { redirect, challenge, nonce: q.get('nonce'), scope: q.get('scope'), used: false });
    return back({ code, state: stateParam });
  }

  async function token(req, res) {
    const form = new URLSearchParams(await readText(req));
    requests.at(-1).form = Object.fromEntries(form);
    if (state.tokenFailure) return send(res, state.tokenFailure, { error: 'server_error' });
    if (state.tokenRedirect) {
      res.writeHead(307, { location: `${origin}/token-elsewhere`, 'cache-control': 'no-store' });
      return res.end();
    }
    let id;
    let secret = '';
    let method = 'none';
    const header = req.headers.authorization;
    if (header && /^Basic /i.test(header)) {
      method = 'client_secret_basic';
      const raw = Buffer.from(header.slice(6), 'base64').toString('utf8');
      const cut = raw.indexOf(':');
      id = decodeURIComponent(raw.slice(0, cut));
      secret = decodeURIComponent(raw.slice(cut + 1));
    } else if (form.has('client_secret')) {
      method = 'client_secret_post';
      id = form.get('client_id');
      secret = form.get('client_secret');
    } else {
      id = form.get('client_id');
    }
    if (!state.authMethods.includes(method) || id !== state.clientId || (method !== 'none' && secret !== state.clientSecret)) {
      return send(res, 401, { error: 'invalid_client' });
    }
    if (form.get('grant_type') !== 'authorization_code') return send(res, 400, { error: 'unsupported_grant_type' });
    const rec = codes.get(form.get('code'));
    if (!rec) return send(res, 400, { error: 'invalid_grant', error_description: 'unknown code' });
    if (rec.used) { return send(res, 400, { error: 'invalid_grant', error_description: 'code already used' }); }
    rec.used = true;
    if (form.get('redirect_uri') !== rec.redirect) return send(res, 400, { error: 'invalid_grant', error_description: 'redirect_uri mismatch' });
    const verifier = form.get('code_verifier') || '';
    if (rec.challenge && (!verifier || b64u(crypto.createHash('sha256').update(verifier).digest()) !== rec.challenge)) {
      return send(res, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
    }
    return send(res, 200, { access_token: `mock-access-${crypto.randomBytes(8).toString('hex')}`, token_type: 'Bearer', expires_in: 3600, scope: rec.scope, id_token: state.omitIdToken ? undefined : mint(rec.nonce) });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      requests.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: { ...req.headers } });
      const discoPath = `${state.issuerPath.replace(/\/+$/, '')}/.well-known/openid-configuration`;
      if (req.method === 'GET' && url.pathname === discoPath) return send(res, 200, discoveryDoc());
      if (req.method === 'GET' && url.pathname === '/jwks') return send(res, 200, jwks());
      if (req.method === 'GET' && url.pathname === '/authorize') return authorize(url, res);
      if (req.method === 'POST' && url.pathname === '/token') return await token(req, res);
      if (url.pathname === '/token-elsewhere') return send(res, 200, { access_token: 'should-never-be-asked-for' });
      return send(res, 404, { error: 'not_found' });
    } catch (e) {
      return send(res, 500, { error: 'mock_failure', message: String(e && e.message) });
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;

  return {
    url: origin,
    get issuer() { return issuer(); },
    get clientId() { return state.clientId; },
    get clientSecret() { return state.clientSecret; },
    requests,
    requestsTo: (path) => requests.filter((r) => r.path === path),
    configure(patch) { Object.assign(state, patch); return this; },
    setUser(patch) { state.user = { ...state.user, ...patch }; return this; },
    addRedirectUri(uri) { if (!state.redirectUris.includes(uri)) state.redirectUris.push(uri); return this; },
    rotateKeys({ keepOld = false } = {}) {
      const old = state.keyIndex;
      state.keyIndex++;
      state.keepOld = keepOld ? [...state.keepOld, old] : [];
      keyPair('rsa', state.keyIndex);
      keyPair('ec', state.keyIndex);
      return this;
    },
    reset() { Object.assign(state, defaults()); codes.clear(); requests.length = 0; return this; },
    jwks,
    mint,
    currentKid: (kind = 'rsa') => currentKeys()[kind].kid,
    async close() { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); },
  };
}
