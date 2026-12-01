// Server-held AI providers and the streaming relay. Members call /api/ai/relay/<provider>/<path>; the server adds the key.
// Only providers an admin configured (or that came from environment variables) can be reached, and only on known API paths.
import { Readable } from 'node:stream';
import { HttpError, readBody } from './http.mjs';

export const PROVIDER_TYPES = {
  openai: { label: 'OpenAI', base: 'https://api.openai.com', paths: [/^\/v1\/(chat\/completions|responses|models(\/[\w.:-]+)?|embeddings)$/] },
  anthropic: { label: 'Anthropic Claude', base: 'https://api.anthropic.com', paths: [/^\/v1\/(messages|models(\/[\w.:-]+)?)$/] },
  gemini: { label: 'Google Gemini', base: 'https://generativelanguage.googleapis.com', paths: [/^\/v1(beta)?\/models(\/[\w.:-]+)?$/, /^\/v1(beta)?\/models\/[\w.-]+:(generateContent|streamGenerateContent|countTokens)$/] },
  'azure-openai': { label: 'Azure OpenAI', base: '', paths: [/^\/openai\/(v1\/)?(chat\/completions|responses|models)$/, /^\/openai\/deployments\/[\w.-]+\/chat\/completions$/] },
  openrouter: { label: 'OpenRouter', base: 'https://openrouter.ai/api', paths: [/^\/v1\/(chat\/completions|models)$/] },
  'openai-compatible': { label: 'OpenAI-compatible server', base: '', paths: [/^\/(v1\/)?(chat\/completions|models|embeddings)$/] },
  ollama: { label: 'Ollama (local models)', base: 'http://127.0.0.1:11434', paths: [/^\/v1\/(chat\/completions|models)$/, /^\/api\/(chat|tags|show)$/] },
  lmstudio: { label: 'LM Studio (local models)', base: 'http://127.0.0.1:1234', paths: [/^\/v1\/(chat\/completions|models)$/] },
};

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

function authHeaders(p, key) {
  if (!key) return {};
  switch (p.type) {
    case 'anthropic': return { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    case 'gemini': return { 'x-goog-api-key': key };
    case 'azure-openai': return p.bearer ? { authorization: `Bearer ${key}` } : { 'api-key': key };
    default: return { authorization: `Bearer ${key}` };
  }
}

function fromEnv(E) {
  const out = [];
  const add = (o) => out.push({ source: 'env', enabled: true, ...o });
  if (E.OPENAI_API_KEY) add({ id: 'openai', type: 'openai', label: 'OpenAI', baseUrl: E.OPENAI_BASE_URL || PROVIDER_TYPES.openai.base, key: E.OPENAI_API_KEY, defaultModel: E.OPENAI_MODEL || '' });
  if (E.ANTHROPIC_API_KEY) add({ id: 'anthropic', type: 'anthropic', label: 'Anthropic Claude', baseUrl: E.ANTHROPIC_BASE_URL || PROVIDER_TYPES.anthropic.base, key: E.ANTHROPIC_API_KEY, defaultModel: E.ANTHROPIC_MODEL || '' });
  if (E.GEMINI_API_KEY || E.GOOGLE_API_KEY) add({ id: 'gemini', type: 'gemini', label: 'Google Gemini', baseUrl: PROVIDER_TYPES.gemini.base, key: E.GEMINI_API_KEY || E.GOOGLE_API_KEY, defaultModel: E.GEMINI_MODEL || '' });
  if (E.OPENROUTER_API_KEY) add({ id: 'openrouter', type: 'openrouter', label: 'OpenRouter', baseUrl: PROVIDER_TYPES.openrouter.base, key: E.OPENROUTER_API_KEY, defaultModel: E.OPENROUTER_MODEL || '' });
  if (E.AZURE_OPENAI_ENDPOINT && E.AZURE_OPENAI_API_KEY) add({ id: 'azure-openai', type: 'azure-openai', label: 'Azure OpenAI', baseUrl: E.AZURE_OPENAI_ENDPOINT, key: E.AZURE_OPENAI_API_KEY, defaultModel: E.AZURE_OPENAI_DEPLOYMENT || '', apiVersion: E.AZURE_OPENAI_API_VERSION || '' });
  if (E.OLLAMA_HOST) add({ id: 'ollama', type: 'ollama', label: 'Ollama (local models)', baseUrl: /^https?:/.test(E.OLLAMA_HOST) ? E.OLLAMA_HOST : `http://${E.OLLAMA_HOST}`, key: '', defaultModel: E.OLLAMA_MODEL || '' });
  if (E.OPENAI_COMPATIBLE_BASE_URL) add({ id: 'custom', type: 'openai-compatible', label: E.OPENAI_COMPATIBLE_LABEL || 'Custom model server', baseUrl: E.OPENAI_COMPATIBLE_BASE_URL, key: E.OPENAI_COMPATIBLE_API_KEY || '', defaultModel: E.OPENAI_COMPATIBLE_MODEL || '' });
  return out;
}

export function createProviders({ store, secretBox, config }) {
  const env = fromEnv(config.env || {});

  async function stored() { return (await store.read('ai/providers', [])) || []; }

  const publicView = (p) => ({ id: p.id, type: p.type, label: p.label, baseUrl: p.baseUrl, defaultModel: p.defaultModel || '', models: p.models || [], apiVersion: p.apiVersion || '', enabled: p.enabled !== false, hasKey: Boolean(p.key || p.keyEnc), source: p.source || 'admin' });

  async function all() {
    const s = await stored();
    const ids = new Set(env.map((e) => e.id));
    return [...env, ...s.filter((x) => !ids.has(x.id))];
  }

  async function list() {
    return (await all()).map(publicView);
  }

  async function resolve(id) {
    const p = (await all()).find((x) => x.id === id && x.enabled !== false);
    if (!p) return null;
    let key = p.key || '';
    if (!key && p.keyEnc) {
      try { key = secretBox.decrypt(p.keyEnc); } catch { throw new HttpError(500, 'The stored key for this provider cannot be read. Enter it again in Admin settings.', 'secret_unreadable'); }
    }
    return { ...p, key };
  }

  async function upsert(input) {
    const type = String(input.type || '');
    if (!PROVIDER_TYPES[type]) throw new HttpError(400, `Unknown provider type "${type}".`);
    const id = String(input.id || type).toLowerCase();
    if (!ID_RE.test(id)) throw new HttpError(400, 'The provider id may use lowercase letters, numbers and dashes.');
    if (env.some((e) => e.id === id)) throw new HttpError(409, 'This provider is set by an environment variable on the server. Change it there.');
    let baseUrl = String(input.baseUrl || PROVIDER_TYPES[type].base || '').trim().replace(/\/+$/, '');
    if (!baseUrl) throw new HttpError(400, 'Enter the base address for this provider.');
    try {
      const u = new URL(baseUrl);
      if (!/^https?:$/.test(u.protocol)) throw new Error('scheme');
      if (u.username || u.password) throw new Error('credentials');
    } catch { throw new HttpError(400, 'The base address must be a full http(s) URL without a user name or password.'); }
    return store.update('ai/providers', async (cur) => {
      const list = cur || [];
      const prev = list.find((x) => x.id === id);
      const rec = {
        id, type, label: String(input.label || PROVIDER_TYPES[type].label).slice(0, 80), baseUrl,
        defaultModel: String(input.defaultModel || '').slice(0, 120), models: Array.isArray(input.models) ? input.models.map((m) => String(m).slice(0, 120)).slice(0, 100) : (prev && prev.models) || [],
        apiVersion: String(input.apiVersion || '').slice(0, 40), enabled: input.enabled !== false, bearer: Boolean(input.bearer), source: 'admin',
        keyEnc: typeof input.key === 'string' && input.key.length ? secretBox.encrypt(input.key) : prev ? prev.keyEnc : undefined,
      };
      if (input.key === null) delete rec.keyEnc;
      return [...list.filter((x) => x.id !== id), rec];
    }, []).then(() => id);
  }

  async function remove(id) {
    let removed = false;
    await store.update('ai/providers', (cur) => {
      const list = cur || [];
      removed = list.some((x) => x.id === id);
      return list.filter((x) => x.id !== id);
    }, []);
    return removed;
  }

  return { list, resolve, upsert, remove, publicView, hasAny: async () => (await all()).some((p) => p.enabled !== false) };
}

// Handler for POST/GET /api/ai/relay/:provider/*
export function createRelay({ providers, config, limiter, log, audit }) {
  return async function relay(ctx) {
    const { req, res, params, auth } = ctx;
    const key = auth.user ? auth.user.id : req.socket.remoteAddress;
    if (!limiter(key)) throw new HttpError(429, 'Too many AI requests. Wait a minute and try again.', 'rate_limited');
    const p = await providers.resolve(params.provider);
    if (!p) throw new HttpError(404, 'That AI provider is not set up on this server.', 'unknown_provider');
    const rest = `/${String(params['*'] || '').replace(/^\/+/, '')}`;
    const spec = PROVIDER_TYPES[p.type];
    if (rest.includes('..') || rest.includes('//') || !spec.paths.some((re) => re.test(rest))) throw new HttpError(400, 'That API path is not allowed through the relay.', 'path_not_allowed');
    if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'Only GET and POST are supported.');

    const base = new URL(p.baseUrl.replace(/\/+$/, '') + '/');
    const target = new URL(rest.replace(/^\//, ''), base);
    if (target.origin !== base.origin) throw new HttpError(400, 'That API path is not allowed through the relay.', 'path_not_allowed');
    const reqUrl = new URL(req.url, 'http://x');
    for (const k of ['alt', 'api-version']) {
      const v = reqUrl.searchParams.get(k);
      if (v) target.searchParams.set(k, v.slice(0, 40));
    }
    if (p.type === 'azure-openai' && !target.searchParams.has('api-version') && !/\/openai\/v1\//.test(target.pathname)) target.searchParams.set('api-version', p.apiVersion || '2024-10-21');

    const body = req.method === 'POST' ? await readBody(req, { limit: 8 << 20 }) : undefined;
    const headers = { accept: req.headers.accept || 'application/json', 'content-type': req.headers['content-type'] || 'application/json', ...authHeaders(p, p.key) };
    if (!body) delete headers['content-type'];
    for (const h of ['anthropic-beta']) if (req.headers[h] && p.type === 'anthropic') headers[h] = String(req.headers[h]).slice(0, 200);

    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    let idle;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => ac.abort(), 180_000); };
    arm();
    let up;
    try {
      up = await fetch(target, { method: req.method, headers, body, signal: ac.signal, redirect: 'manual' });
    } catch (e) {
      clearTimeout(idle);
      throw new HttpError(502, ac.signal.aborted ? 'The AI provider took too long to answer.' : `The AI provider could not be reached (${e.cause && e.cause.code ? e.cause.code : 'network error'}). Check the base address and that the service is running.`, 'upstream_unreachable');
    }
    if (up.status >= 300 && up.status < 400) { clearTimeout(idle); throw new HttpError(502, 'The AI provider answered with a redirect, which the relay does not follow.', 'upstream_redirect'); }
    const out = { 'content-type': up.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' };
    for (const h of ['retry-after', 'x-request-id', 'request-id']) if (up.headers.get(h)) out[h] = up.headers.get(h);
    res.writeHead(up.status, out);
    audit('ai.relay', { user: auth.user && auth.user.id, provider: p.id, status: up.status });
    if (!up.body) { clearTimeout(idle); return res.end(); }
    const src = Readable.fromWeb(up.body);
    src.on('data', arm);
    src.on('error', () => res.destroy());
    src.on('end', () => clearTimeout(idle));
    src.pipe(res);
    return undefined;
  };
}
