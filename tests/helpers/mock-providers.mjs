// Mock AI providers for tests and for the UI sandbox: one loopback server, one URL prefix per provider.
//   const mock = await startMockProviders({ port: 0 });   // port 4191 in the UI sandbox. Prints nothing.
//   mock.url, mock.port, mock.requests (live array of what arrived: { method, path, headers, body, provider, aborted, done }),
//   mock.preflights (CORS OPTIONS requests, kept apart so `requests` only holds real calls), mock.setScenario(name, opts), mock.reset(), mock.close()
// Prefixes: /openai /anthropic /gemini /azure /openrouter /compat (base .../compat/v1) /ollama /lmstudio. A bare /v1/... also means /openai.
// The valid key is MOCK_KEY.
// Scenarios (apply to every provider unless opts.only names one or a list):
//   normal (default) | slow {delayMs, headDelayMs} | split {gapMs,sizes}: bytes cut mid-line and mid-character | error-mid-stream {after}
//   drop-mid-stream {after}: the connection is cut | bad-json-chunk {after} | rate-limit (429 + Retry-After 7) | quota | unauthorized | forbidden | server-error (500)
//   http-error {status} | echo-key {status}: errors that repeat every request header back (tests secret scrubbing)
//   no-models-endpoint | models-paged | models-array | models-together | no-stream (a whole JSON answer instead of a stream)
//   Any scenario also accepts { only: 'openai' | [..] } to limit it to some providers, { reply: 'text' } to change the answer,
//   and { acceptKey: 'other-key' } to treat one more key as valid.
// Any model name starting with nope, missing or unknown gets the provider's "model not found" error. Replies are Thai, Vietnamese and one 4-byte character.
import http from 'node:http';

export const MOCK_KEY = 'test-key';
export const MOCK_REPLY = 'Xin chào! สวัสดีครับ. Tiếng Việt: Tôi có thể giúp gì cho bạn? ภาษาไทย: ยินดีต้อนรับ. OK \u{1F44D}';
export const MOCK_MODELS = {
  openai: ['gpt-mock', 'gpt-mock-mini'],
  anthropic: ['claude-mock-sonnet', 'claude-mock-haiku', 'claude-mock-opus'],
  gemini: ['gemini-mock-flash', 'gemini-mock-pro'],
  azure: ['mock-deployment', 'gpt-mock'],
  openrouter: ['mock/chat-model', 'mock/other-model'],
  compat: ['mock-compat-large', 'mock-compat-small'],
  ollama: ['llama-mock:latest', 'qwen-mock:7b'],
  lmstudio: ['lms-mock-7b'],
};

const PREFIX_RE = /^\/(openai|anthropic|gemini|azure|openrouter|compat|ollama|lmstudio)(\/.*)?$/;
const ALLOW_HEADERS = 'authorization, content-type, accept, anthropic-version, anthropic-dangerous-direct-browser-access, x-api-key, x-goog-api-key, api-key, http-referer, x-title, x-openrouter-title, x-oracle-client';
const GEMINI_STATUS = { 400: 'INVALID_ARGUMENT', 401: 'UNAUTHENTICATED', 403: 'PERMISSION_DENIED', 404: 'NOT_FOUND', 429: 'RESOURCE_EXHAUSTED', 500: 'INTERNAL', 503: 'UNAVAILABLE' };
const ANTHROPIC_TYPE = { 400: 'invalid_request_error', 401: 'authentication_error', 403: 'permission_error', 404: 'not_found_error', 413: 'request_too_large', 429: 'rate_limit_error', 500: 'api_error', 529: 'overloaded_error' };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const maskKey = (k) => (String(k || '').length > 7 ? `${k.slice(0, 3)}****${k.slice(-4)}` : '****');
const isUnknownModel = (m) => /^(nope|missing|unknown)(-|$)/i.test(String(m || ''));

function pieces(text) {
  const graphemes = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  const out = [];
  for (let i = 0; i < graphemes.length; i += 4) out.push(graphemes.slice(i, i + 4).join(''));
  return out;
}

// ---------- error bodies in each vendor's shape ----------
function errorFor(provider, status, message, extra = {}) {
  switch (provider) {
    case 'anthropic': return { type: 'error', error: { type: extra.type || ANTHROPIC_TYPE[status] || 'api_error', message }, request_id: 'req_mock' };
    case 'gemini': return { error: { code: status, message, status: GEMINI_STATUS[status] || 'UNKNOWN' } };
    case 'azure': return { error: { code: extra.code || String(status), message } };
    case 'openrouter': return { error: { code: status, message } };
    default: return { error: { message, type: extra.type || 'invalid_request_error', param: null, code: extra.code || null } };
  }
}

function notFoundBody(provider, model) {
  switch (provider) {
    case 'anthropic': return errorFor(provider, 404, `model: ${model}`);
    case 'gemini': return errorFor(provider, 404, `models/${model} is not found for API version v1beta, or is not supported for generateContent. Call ListModels to see the list of available models and their supported methods.`);
    case 'azure': return errorFor(provider, 404, 'The API deployment for this resource does not exist. If you created the deployment within the last 5 minutes, please wait a moment and try again.', { code: 'DeploymentNotFound' });
    case 'ollama': return errorFor(provider, 404, `model "${model}" not found, try pulling it first`, { type: 'api_error' });
    default: return errorFor(provider, 404, `The model \`${model}\` does not exist or you do not have access to it.`, { code: 'model_not_found' });
  }
}

function scenarioError(provider, name, opts, req) {
  const status = Number(opts.status) || { forbidden: 403, 'rate-limit': 429, quota: 429, 'server-error': 500, 'echo-key': 401 }[name] || 500;
  const extra = {};
  let message = 'Something went wrong.';
  if (name === 'rate-limit') {
    message = 'Rate limit reached for the mock model in organization org-mock on requests per min (RPM): Limit 3, Used 3, Requested 1. Please try again in 20s.';
    extra.code = 'rate_limit_exceeded';
  } else if (name === 'quota') {
    message = 'You exceeded your current quota, please check your plan and billing details.';
    extra.code = 'insufficient_quota';
    extra.type = 'insufficient_quota';
  } else if (name === 'forbidden') {
    message = 'Country, region, or territory not supported';
    extra.code = 'unsupported_country_region_territory';
  } else if (name === 'server-error') {
    message = 'The server had an error while processing your request. Sorry about that!';
    extra.type = 'server_error';
  } else if (name === 'echo-key') {
    message = `Request rejected. What the server received: ${JSON.stringify(req.headers)} for ${req.url}`;
  }
  const headers = name === 'rate-limit' ? { 'retry-after': '7' } : {};
  return { status, body: errorFor(provider, status, message, extra), headers };
}

// ---------- credentials ----------
function receivedKey(provider, req, u) {
  const h = req.headers;
  const bearer = /^Bearer\s+(.+)$/i.exec(h.authorization || '');
  switch (provider) {
    case 'anthropic': return (bearer && bearer[1]) || h['x-api-key'] || '';
    case 'gemini': return h['x-goog-api-key'] || u.searchParams.get('key') || '';
    case 'azure': return h['api-key'] || (bearer && bearer[1]) || '';
    default: return (bearer && bearer[1]) || '';
  }
}

function authProblem(provider, req, u, force = false, accept = '') {
  if (provider === 'ollama' || provider === 'lmstudio') return null;
  const h = req.headers;
  if (provider === 'anthropic' && /^Bearer /i.test(h.authorization || '') && h['x-api-key']) {
    return { status: 400, body: errorFor(provider, 400, 'Send only one of x-api-key and Authorization.') };
  }
  const key = receivedKey(provider, req, u);
  if ((key === MOCK_KEY || (accept && key === accept)) && !force) return null;
  const masked = maskKey(key);
  const bodies = {
    anthropic: errorFor(provider, 401, 'invalid x-api-key'),
    gemini: errorFor(provider, 401, 'Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.'),
    azure: errorFor(provider, 401, 'Access denied due to invalid subscription key or wrong API endpoint. Make sure to provide a valid key for an active subscription and use a correct regional API endpoint for your resource.'),
    openrouter: errorFor(provider, 401, 'No auth credentials found'),
  };
  return { status: 401, body: bodies[provider] || errorFor(provider, 401, `Incorrect API key provided: ${masked}. You can find your API key at https://platform.openai.com/account/api-keys.`, { code: 'invalid_api_key' }) };
}

// ---------- model lists in each vendor's shape ----------
const titleCase = (id) => id.replace(/[-/:]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function modelsBody(provider, u, sc) {
  const ids = MOCK_MODELS[provider];
  if (provider === 'anthropic') {
    const all = ids.map((id) => ({ type: 'model', id, display_name: titleCase(id), created_at: '2026-01-01T00:00:00Z' }));
    if (sc.name !== 'models-paged') return { data: all, first_id: all[0].id, has_more: false, last_id: all.at(-1).id };
    const after = u.searchParams.get('after_id');
    const start = after ? all.findIndex((m) => m.id === after) + 1 : 0;
    const page = all.slice(start, start + 2);
    return { data: page, first_id: page[0]?.id ?? null, has_more: start + 2 < all.length, last_id: page.at(-1)?.id ?? null };
  }
  if (provider === 'gemini') {
    const all = ids.map((id) => ({ name: `models/${id}`, displayName: titleCase(id), supportedGenerationMethods: ['generateContent', 'countTokens'] }));
    all.push({ name: 'models/text-embedding-mock', displayName: 'Text Embedding Mock', supportedGenerationMethods: ['embedContent'] });
    if (sc.name !== 'models-paged') return { models: all };
    const start = Number(u.searchParams.get('pageToken') || 0);
    const page = all.slice(start, start + 2);
    return start + 2 < all.length ? { models: page, nextPageToken: String(start + 2) } : { models: page };
  }
  if (provider === 'openrouter') {
    const text = ids.map((id) => ({ id, canonical_slug: id, name: `Mock: ${titleCase(id)}`, context_length: 8192, architecture: { input_modalities: ['text'], output_modalities: ['text'] } }));
    return { data: [...text, { id: 'mock/image-model', name: 'Mock: Image', architecture: { output_modalities: ['image'] } }] };
  }
  if (sc.name === 'models-together') {
    return [...ids.map((id) => ({ id, object: 'model', type: 'chat', display_name: `Mock ${titleCase(id)}` })), { id: 'mock-image-model', object: 'model', type: 'image', display_name: 'Mock Image' }];
  }
  const extra = provider === 'openai' ? ['text-embedding-3-small', 'whisper-1'] : [];
  const items = [...ids, ...extra].map((id) => ({ id, object: 'model', created: 1767225600, owned_by: 'mock' }));
  return sc.name === 'models-array' ? items : { object: 'list', data: items };
}

// ---------- request checks: a wrong shape gets the vendor's own 400, so adapter mistakes show up ----------
const bad = (provider, message, code) => ({ status: 400, body: errorFor(provider, 400, message, { code }) });

function checkMessages(provider, messages) {
  if (!Array.isArray(messages) || !messages.length) return bad(provider, 'messages: field required');
  for (const [i, m] of messages.entries()) {
    if (!m || !['system', 'developer', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content) {
      return bad(provider, `Invalid value for 'messages[${i}]': expected a role and non-empty string content.`);
    }
  }
  return null;
}

function checkChat(provider, b, api) {
  if (!b || typeof b !== 'object' || typeof b.model !== 'string' || !b.model) return bad(provider, 'you must provide a model parameter');
  if (provider === 'anthropic') {
    for (const k of ['temperature', 'top_p', 'top_k']) {
      if (k in b) return bad(provider, `\`${k}\` is not supported with anthropic-version 2026-10-21 and returns an error even at its default value.`);
    }
    if (!Number.isInteger(b.max_tokens) || b.max_tokens < 1) return bad(provider, 'max_tokens: Field required');
    return checkMessages(provider, b.messages) || (b.messages.some((m) => m.role !== 'user' && m.role !== 'assistant') ? bad(provider, 'messages: roles must be user or assistant') : null);
  }
  if (provider === 'gemini') {
    if (!Array.isArray(b.contents) || !b.contents.length) return bad(provider, 'contents is not specified');
    for (const c of b.contents) {
      if (!['user', 'model'].includes(c && c.role)) return bad(provider, 'Please use a valid role: user, model.');
      if (!Array.isArray(c.parts) || typeof (c.parts[0] || {}).text !== 'string') return bad(provider, 'Invalid JSON payload: parts must hold text.');
    }
    return null;
  }
  if (api === 'responses') {
    if ('messages' in b) return bad(provider, "Unknown parameter: 'messages'.", 'unknown_parameter');
    if ('max_tokens' in b || 'max_completion_tokens' in b) return bad(provider, 'Unknown parameter: use max_output_tokens.', 'unknown_parameter');
    if (!(typeof b.input === 'string' ? b.input : Array.isArray(b.input) && b.input.length)) return bad(provider, "Missing required parameter: 'input'.", 'missing_required_parameter');
    return null;
  }
  const messageProblem = checkMessages(provider, b.messages);
  if (messageProblem) return messageProblem;
  if ((provider === 'openai' || provider === 'azure') && 'max_tokens' in b) return bad(provider, "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead.", 'unsupported_parameter');
  if (provider === 'compat' && 'max_completion_tokens' in b) return bad(provider, 'Unrecognized request argument supplied: max_completion_tokens', 'unknown_parameter');
  if (b.stream_options && typeof b.stream_options.include_usage !== 'boolean') return bad(provider, "Invalid type for 'stream_options.include_usage': expected a boolean.");
  return null;
}

// ---------- stream frames per vendor ----------
const sseFrame = (o, event) => `${event ? `event: ${event}\n` : ''}data: ${typeof o === 'string' ? o : JSON.stringify(o)}\n\n`;

// Each builder returns { head, parts (one per piece of text), tail, error, bad } so scenarios can cut the stream anywhere.
function chatFrames(c) {
  const base = { id: 'chatcmpl-mock', object: 'chat.completion.chunk', created: 1767225600, model: c.model };
  const choice = (delta, finish = null) => ({ ...base, choices: [{ index: 0, delta, finish_reason: finish }] });
  const head = [];
  if (c.provider === 'azure') head.push(sseFrame({ choices: [], created: 0, id: '', model: '', object: '', prompt_filter_results: [{ prompt_index: 0, content_filter_results: { hate: { filtered: false, severity: 'safe' } } }] }));
  if (c.provider === 'openrouter') head.push(': OPENROUTER PROCESSING\n\n');
  head.push(sseFrame(choice({ role: 'assistant', content: '' })));
  if (c.provider === 'compat' || c.provider === 'lmstudio') head.push(sseFrame(choice({ reasoning_content: 'hidden-thoughts' })));
  const parts = c.pieces.map((p, i) => (c.provider === 'openrouter' && i === 2 ? ': OPENROUTER PROCESSING\n\n' : '') + sseFrame(choice({ content: p })));
  const tail = [sseFrame(choice({}, 'stop'))];
  if (c.includeUsage) {
    const usage = { prompt_tokens: 12, completion_tokens: c.pieces.length, total_tokens: 12 + c.pieces.length };
    // OpenRouter's usage chunk carries one content-free choice; the others send an empty choices array.
    tail.push(sseFrame(c.provider === 'openrouter' ? { ...choice({ role: 'assistant', content: '' }), usage } : { ...base, choices: [], usage }));
  }
  tail.push('data: [DONE]\n\n');
  return { head, parts, tail, error: sseFrame({ error: { message: 'The server had an error while processing your request.', type: 'server_error', code: 'server_error' } }), bad: 'data: {"choices":[{"index":0,"delta":{"content":"oops\n\n' };
}

function responsesFrames(c) {
  const ev = (name, o) => sseFrame({ type: name, ...o }, name);
  const response = { id: 'resp_mock', object: 'response', model: c.model };
  const n = c.pieces.length;
  return {
    head: [
      ev('response.created', { response: { ...response, status: 'in_progress' } }),
      ev('response.in_progress', { response: { ...response, status: 'in_progress' } }),
      ev('response.output_item.added', { output_index: 0, item: { id: 'msg_mock', type: 'message', role: 'assistant', content: [] } }),
    ],
    parts: c.pieces.map((p) => ev('response.output_text.delta', { item_id: 'msg_mock', output_index: 0, content_index: 0, delta: p })),
    tail: [
      ev('response.output_text.done', { item_id: 'msg_mock', output_index: 0, content_index: 0, text: c.pieces.join('') }),
      ev('response.completed', { response: { ...response, status: 'completed', usage: { input_tokens: 12, output_tokens: n, total_tokens: 12 + n } } }),
    ],
    error: ev('error', { code: 'server_error', message: 'The server had an error while processing your request.' }),
    bad: 'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"oops\n\n',
  };
}

function anthropicFrames(c) {
  const ev = (name, o) => sseFrame({ type: name, ...o }, name);
  return {
    head: [
      ev('message_start', { message: { id: 'msg_mock', type: 'message', role: 'assistant', model: c.model, content: [], stop_reason: null, usage: { input_tokens: 12, output_tokens: 1 } } }),
      ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } }),
      ev('ping', {}),
      ev('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'hidden-thoughts' } }),
      ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'sig-mock' } }),
      ev('content_block_stop', { index: 0 }),
      ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } }),
    ],
    parts: c.pieces.map((p) => ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: p } })),
    tail: [
      ev('content_block_stop', { index: 1 }),
      ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: c.pieces.length } }),
      ev('message_stop', {}),
    ],
    error: ev('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }),
    bad: 'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"oops\n\n',
  };
}

// Gemini ends its events with CRLF CRLF and has no [DONE] marker.
function geminiFrames(c) {
  const d = (o) => `data: ${JSON.stringify(o)}\r\n\r\n`;
  const n = c.pieces.length;
  const chunk = (text, extra = {}) => ({ candidates: [{ content: { role: 'model', parts: [{ text }] }, index: 0, ...extra }], modelVersion: c.model });
  return {
    head: [d({ candidates: [{ content: { role: 'model', parts: [{ text: 'hidden-thoughts', thought: true }] }, index: 0 }], modelVersion: c.model })],
    parts: c.pieces.map((p) => d(chunk(p))),
    tail: [d({ ...chunk('', { finishReason: 'STOP' }), usageMetadata: { promptTokenCount: 12, candidatesTokenCount: n, totalTokenCount: 12 + n } })],
    error: d({ error: { code: 503, message: 'The model is overloaded. Please try again later.', status: 'UNAVAILABLE' } }),
    bad: 'data: {"candidates":[{"content":{"parts":[{"text":"oops\r\n\r\n',
  };
}

const FRAMES = { chat: chatFrames, responses: responsesFrames, anthropic: anthropicFrames, gemini: geminiFrames };

function wholeBody(kind, c) {
  const text = c.pieces.join('');
  const n = c.pieces.length;
  if (kind === 'anthropic') return { id: 'msg_mock', type: 'message', role: 'assistant', model: c.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 12, output_tokens: n } };
  if (kind === 'gemini') return { candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', index: 0 }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: n, totalTokenCount: 12 + n }, modelVersion: c.model };
  if (kind === 'responses') return { id: 'resp_mock', object: 'response', status: 'completed', model: c.model, output: [{ id: 'msg_mock', type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }], usage: { input_tokens: 12, output_tokens: n, total_tokens: 12 + n } };
  return { id: 'chatcmpl-mock', object: 'chat.completion', created: 1767225600, model: c.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 12, completion_tokens: n, total_tokens: 12 + n } };
}

async function streamOut(res, rec, frames, sc, cors) {
  if (rec.closed) return;
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', ...cors });
  const alive = () => !rec.closed;
  const write = (s) => alive() && res.write(s);
  const after = Number.isInteger(sc.opts.after) ? sc.opts.after : 4;
  let list;
  if (sc.name === 'error-mid-stream') list = [...frames.head, ...frames.parts.slice(0, after), frames.error];
  else if (sc.name === 'drop-mid-stream') list = [...frames.head, ...frames.parts.slice(0, after)];
  else if (sc.name === 'bad-json-chunk') list = [...frames.head, ...frames.parts.slice(0, after), frames.bad, ...frames.parts.slice(after), ...frames.tail];
  else list = [...frames.head, ...frames.parts, ...frames.tail];
  if (sc.name === 'split') {
    // Cuts at odd sizes (mid-line) plus inside EVERY multi-byte character: Thai letters are 3 bytes, Vietnamese 2 or 3,
    // the thumbs-up 4, so each one is torn between chunks.
    const bytes = Buffer.from(list.join(''), 'utf8');
    const sizes = sc.opts.sizes || [1, 2, 5, 11, 3, 29, 7, 17];
    const cuts = new Set();
    for (let i = 0, k = 0; i < bytes.length; k++) {
      i += sizes[k % sizes.length];
      if (i < bytes.length) cuts.add(i);
    }
    for (let i = 1; i < bytes.length; i++) if ((bytes[i] & 0xc0) === 0x80) cuts.add(i);
    const points = [0, ...[...cuts].sort((a, b) => a - b), bytes.length];
    for (let n = 0; n + 1 < points.length && alive(); n++) {
      write(bytes.subarray(points[n], points[n + 1]));
      // gapMs 0 yields to the event loop once, so the reader sees each write as its own chunk.
      await (sc.opts.gapMs > 0 ? sleep(sc.opts.gapMs) : new Promise((resolve) => setImmediate(resolve)));
    }
  } else if (sc.name === 'slow') {
    for (const f of list) {
      if (!alive()) break;
      write(f);
      await sleep(sc.opts.delayMs ?? 40);
    }
  } else {
    for (const f of list) write(f);
  }
  if (sc.name === 'drop-mid-stream') {
    // Cut the connection without finishing the chunked body, like a network failure.
    await sleep(20);
    res.socket && res.socket.destroy();
    return;
  }
  if (alive()) res.end();
}

// ---------- routing ----------
function routeOf(provider, sub, method) {
  if (provider === 'gemini') {
    if (method === 'GET' && sub === '/v1beta/models') return { kind: 'models' };
    const g = /^\/v1beta\/models\/([^/:]+):(streamGenerateContent|generateContent)$/.exec(sub);
    return method === 'POST' && g ? { kind: 'chat', api: 'gemini', model: decodeURIComponent(g[1]), stream: g[2] === 'streamGenerateContent' } : null;
  }
  if (provider === 'anthropic') {
    if (method === 'GET' && sub === '/v1/models') return { kind: 'models' };
    return method === 'POST' && sub === '/v1/messages' ? { kind: 'chat', api: 'anthropic' } : null;
  }
  let tail = null;
  let legacy = false;
  let deployment = '';
  if (provider === 'azure') {
    const d = /^\/openai\/deployments\/([^/]+)\/chat\/completions$/.exec(sub);
    if (d) { legacy = true; tail = '/chat/completions'; deployment = decodeURIComponent(d[1]); }
    else if (sub === '/openai/responses' || sub === '/openai/models') { legacy = true; tail = sub.slice('/openai'.length); }
    else if (sub.startsWith('/openai/v1/')) tail = sub.slice('/openai/v1'.length);
  } else if (provider === 'compat') {
    tail = sub.replace(/^\/v1(?=\/)/, '');
  } else if (sub.startsWith('/v1/')) {
    tail = sub.slice('/v1'.length);
  }
  if (tail === '/models' && method === 'GET') return { kind: 'models', legacy };
  if (method !== 'POST') return null;
  if (tail === '/chat/completions') return { kind: 'chat', api: 'chat', legacy, deployment };
  if (tail === '/responses') return { kind: 'chat', api: 'responses', legacy };
  return null;
}

const KNOWN_SCENARIOS = ['normal', 'slow', 'split', 'error-mid-stream', 'drop-mid-stream', 'bad-json-chunk', 'rate-limit', 'quota', 'unauthorized', 'forbidden', 'server-error', 'http-error', 'echo-key', 'no-models-endpoint', 'models-paged', 'models-array', 'models-together', 'no-stream'];
const FAILING = ['rate-limit', 'quota', 'forbidden', 'server-error', 'http-error', 'echo-key'];

async function readBody(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const c of req) {
    total += c.length;
    if (total > limit) break;
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseBody(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

export async function startMockProviders({ port = 0 } = {}) {
  const requests = [];
  const preflights = [];
  const sockets = new Set();
  let scenario = { name: 'normal', opts: {} };
  const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'retry-after, x-request-id, request-id' };

  function preflight(req, res, provider) {
    preflights.push({ method: 'OPTIONS', path: req.url, headers: { ...req.headers }, provider: provider || '' });
    const asked = String(req.headers['access-control-request-headers'] || '');
    if (provider === 'anthropic' && !/anthropic-dangerous-direct-browser-access/i.test(asked)) {
      // Like the real API: a browser preflight without the opt-in header is refused and carries no CORS headers.
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify(errorFor('anthropic', 400, "CORS requests must set 'anthropic-dangerous-direct-browser-access' header")));
      return;
    }
    const allowHeaders = { ...cors, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': asked || ALLOW_HEADERS, 'access-control-max-age': '600' };
    if (req.headers['access-control-request-private-network'] === 'true') allowHeaders['access-control-allow-private-network'] = 'true';
    res.writeHead(204, allowHeaders);
    res.end();
  }

  async function handle(req, res) {
    const u = new URL(req.url, 'http://127.0.0.1');
    // A bare /v1/... is the same as /openai/v1/...
    const match = PREFIX_RE.exec(u.pathname) || (/^\/v1\//.test(u.pathname) ? [u.pathname, 'openai', u.pathname] : null);
    if (req.method === 'OPTIONS') return preflight(req, res, match && match[1]);
    const text = await readBody(req);
    const provider = match ? match[1] : '';
    const rec = { method: req.method, path: req.url, headers: { ...req.headers }, body: parseBody(text), provider, aborted: false, done: false, closed: false };
    requests.push(rec);
    res.on('close', () => {
      rec.closed = true;
      if (res.writableFinished) rec.done = true;
      else rec.aborted = true;
    });
    if (!match) return json(res, 404, { error: { message: 'No such mock provider. Use /openai, /anthropic, /gemini, /azure, /openrouter, /compat, /ollama or /lmstudio.' } }, cors);

    const only = scenario.opts.only ? [].concat(scenario.opts.only) : null;
    const sc = !only || only.includes(provider) ? scenario : { name: 'normal', opts: {} };
    if (FAILING.includes(sc.name)) {
      const e = scenarioError(provider, sc.name, sc.opts, req);
      return json(res, e.status, e.body, { ...cors, ...e.headers });
    }
    const denied = authProblem(provider, req, u, sc.name === 'unauthorized', sc.opts.acceptKey);
    if (denied) return json(res, denied.status, denied.body, cors);
    if (provider === 'anthropic') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(req.headers['anthropic-version'] || '')) return json(res, 400, errorFor(provider, 400, 'anthropic-version: header is required and must be a date such as 2026-10-21'), cors);
      if (req.headers.origin && req.headers['anthropic-dangerous-direct-browser-access'] !== 'true') {
        return json(res, 400, errorFor(provider, 400, "CORS requests must set 'anthropic-dangerous-direct-browser-access' header"), cors);
      }
    }

    const route = routeOf(provider, match[2] || '/', req.method);
    if (!route) return json(res, 404, errorFor(provider, 404, 'Resource not found'), cors);
    if (route.legacy && !u.searchParams.get('api-version')) return json(res, 400, errorFor(provider, 400, 'Missing required query parameter: api-version', { code: 'BadRequest' }), cors);
    if (sc.opts.headDelayMs) await sleep(sc.opts.headDelayMs);
    if (rec.closed) return undefined;
    if (route.kind === 'models') {
      if (sc.name === 'no-models-endpoint') return json(res, 404, errorFor(provider, 404, 'Resource not found'), cors);
      return json(res, 200, modelsBody(provider, u, sc), cors);
    }

    const body = rec.body && typeof rec.body === 'object' ? rec.body : {};
    const model = route.model || route.deployment || body.model || '';
    const problem = checkChat(provider, { model, ...body }, route.api);
    if (problem) return json(res, problem.status, problem.body, cors);
    if (isUnknownModel(model)) return json(res, 404, notFoundBody(provider, model), cors);
    const kind = { responses: 'responses', anthropic: 'anthropic', gemini: 'gemini' }[route.api] || 'chat';
    const c = { provider, model, pieces: pieces(typeof sc.opts.reply === 'string' ? sc.opts.reply : MOCK_REPLY), includeUsage: Boolean(body.stream_options && body.stream_options.include_usage) };
    const wantStream = route.api === 'gemini' ? route.stream : body.stream === true;
    if (!wantStream || sc.name === 'no-stream') return json(res, 200, wholeBody(kind, c), cors);
    return streamOut(res, rec, FRAMES[kind](c), sc, cors);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => {
      try {
        if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json', ...cors });
        res.end();
      } catch { /* the client is gone */ }
    });
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.setNoDelay(true);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const actual = server.address().port;
  return {
    url: `http://127.0.0.1:${actual}`,
    port: actual,
    requests,
    preflights,
    setScenario(name = 'normal', opts = {}) {
      if (!KNOWN_SCENARIOS.includes(name)) throw new Error(`Unknown mock scenario "${name}". Known: ${KNOWN_SCENARIOS.join(', ')}`);
      scenario = { name, opts };
    },
    reset() {
      requests.length = 0;
      preflights.length = 0;
      scenario = { name: 'normal', opts: {} };
    },
    async close() {
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
