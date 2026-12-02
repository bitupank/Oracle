// Tests for the AI provider layer: PGX.sse and PGX.providers (OpenAI, Anthropic, Gemini, Azure OpenAI, OpenRouter,
// OpenAI-compatible hosts, Ollama, LM Studio). Only loopback mock servers are used. See helpers/mock-providers.mjs.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import util from 'node:util';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startMockProviders, MOCK_KEY, MOCK_REPLY } from './helpers/mock-providers.mjs';
import { PROVIDER_TYPES, createRelay } from '../server/lib/relay.mjs';
import { sendError } from '../server/lib/http.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const aiDir = path.join(here, '../src/assets/js/ai');
const sse = require(path.join(aiDir, 'pgx-sse.js'));
const P = require(path.join(aiDir, 'pgx-providers.js'));
const E = require(path.join(aiDir, 'pgx-providers-errors.js'));

const mock = await startMockProviders({ port: 0 });
after(() => mock.close());

const enc = new TextEncoder();
const KINDS = ['openai', 'anthropic', 'gemini', 'azure', 'openrouter', 'compat', 'ollama', 'lmstudio'];
const BROWSER = { browser: true, protocol: 'https:', origin: 'https://oracle.example', chromium: true, webkit: false };
const SAFARI = { ...BROWSER, chromium: false, webkit: true };
const FILEPAGE = { browser: true, protocol: 'file:', origin: 'null', chromium: true, webkit: false };
// Synthetic sentinels only: recognizable key formats exercise redaction, never real provider accounts.
const LEAK_KEY = 'sk-live-LEAKCHECK-0123456789abcdefABCDEF';

function conn(kind, extra = {}) {
  const u = mock.url;
  const table = {
    openai: { type: 'openai', baseUrl: `${u}/openai`, model: 'gpt-mock' },
    anthropic: { type: 'anthropic', baseUrl: `${u}/anthropic`, model: 'claude-mock-sonnet' },
    gemini: { type: 'gemini', baseUrl: `${u}/gemini`, model: 'gemini-mock-flash' },
    azure: { type: 'azure-openai', baseUrl: `${u}/azure`, model: 'mock-deployment' },
    openrouter: { type: 'openrouter', baseUrl: `${u}/openrouter`, model: 'mock/chat-model' },
    compat: { type: 'openai-compatible', baseUrl: `${u}/compat/v1`, model: 'mock-compat-large' },
    ollama: { type: 'ollama', baseUrl: `${u}/ollama`, model: 'llama-mock' },
    lmstudio: { type: 'lmstudio', baseUrl: `${u}/lmstudio`, model: 'lms-mock-7b' },
  };
  return { apiKey: MOCK_KEY, ...table[kind], ...extra };
}

// Every stream format and route variant: [name, kind, conn overrides, whether usage is expected by default].
const STREAM_CASES = [
  ['openai chat', 'openai', {}, true],
  ['openai responses', 'openai', { api: 'responses' }, true],
  ['anthropic', 'anthropic', {}, true],
  ['gemini', 'gemini', {}, true],
  ['azure v1', 'azure', {}, true],
  ['azure responses', 'azure', { api: 'responses' }, true],
  ['azure legacy', 'azure', { apiVersion: '2024-10-21' }, true],
  ['openrouter', 'openrouter', {}, true],
  ['compat chat', 'compat', {}, false],
  ['compat responses', 'compat', { api: 'responses' }, true],
  ['ollama', 'ollama', {}, true],
  ['lmstudio', 'lmstudio', {}, false],
];

const turn = (content = 'Hello') => ({ messages: [{ role: 'user', content }] });
const ask = (c, hooks = {}, req = {}) => P.chat(c, { ...turn(), ...req }, hooks);
const fresh = (name = 'normal', opts = {}) => { mock.reset(); mock.setScenario(name, opts); };
const lastRequest = () => mock.requests.at(-1);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (fn, ms = 3000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error('timed out waiting for a condition');
    await sleep(10);
  }
};
const failure = async (promise) => {
  try { await promise; } catch (e) { return e; }
  return assert.fail('expected a rejection');
};
const everything = (e) => [e.message, e.stack, util.inspect(e, { depth: 12, showHidden: true }), JSON.stringify(e)].join('\n');
const jsonResponse = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const streamResponse = (chunks, status = 200) => new Response(new ReadableStream({
  start(c) {
    for (const ch of chunks) c.enqueue(typeof ch === 'string' ? enc.encode(ch) : ch);
    c.close();
  },
}), { status, headers: { 'content-type': 'text/event-stream' } });
const closeServer = (server) => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });

// Wraps fetch so the test can see every chunk the network delivered.
function recordingFetch(chunks) {
  return async (url, init) => {
    const res = await fetch(url, init);
    if (!res.body || !res.ok) return res;
    const reader = res.body.getReader();
    const body = new ReadableStream({
      async pull(ctrl) {
        const step = await reader.read();
        if (step.done) ctrl.close();
        else { chunks.push(step.value); ctrl.enqueue(step.value); }
      },
      cancel(reason) { return reader.cancel(reason); },
    });
    return new Response(body, { status: res.status, headers: res.headers });
  };
}

// ---------- PGX.sse ----------
test('sse parser: CRLF, CR and LF line ends, multi-line data, id, retry, comments and unknown fields', () => {
  const got = [];
  const p = sse.createParser((e) => got.push(e));
  p.push('data: one\r\ndata: two\r\n\r\n');
  p.push('event: ping\rid: 7\rretry: 1500\rdata: x\r\r');
  p.push(': a comment\n\ndata:   spaced\n\nunknown: field\ndata\n\n');
  assert.deepEqual(got, [
    { event: 'message', data: 'one\ntwo' },
    { event: 'ping', data: 'x', id: '7', retry: 1500 },
    { event: 'message', data: '  spaced' },
    { event: 'message', data: '' },
  ]);
});

test('sse parser: a CRLF cut between two chunks is one line end, and a lone CR at the end of a chunk is a line end', () => {
  const got = [];
  const p = sse.createParser((e) => got.push(e.data));
  p.push('data: a\r');
  p.push('\n\r');
  p.push('\ndata: b\n');
  p.push('\n');
  assert.deepEqual(got, ['a', 'b']);
});

test('sse parser: end() delivers an event with no closing blank line, and an event with no data is never delivered', () => {
  const got = [];
  const p = sse.createParser((e) => got.push(e));
  p.push('event: only-a-name\n\ndata: last');
  p.end();
  assert.deepEqual(got, [{ event: 'message', data: 'last' }]);
});

test('sse parser: drops a leading BOM and refuses a single event larger than the limit', () => {
  const got = [];
  const p = sse.createParser((e) => got.push(e.data));
  p.push('\uFEFFdata: ok\n\n');
  assert.deepEqual(got, ['ok']);
  const long = sse.createParser(() => {}, { maxEvent: 100 });
  assert.throws(() => long.push(`data: ${'x'.repeat(200)}\n`), (e) => e.code === 'sse_too_large');
  const noNewline = sse.createParser(() => {}, { maxEvent: 100 });
  assert.throws(() => noNewline.push('x'.repeat(200)), (e) => e.code === 'sse_too_large');
});

const THAI_VI = 'สวัสดีครับ Xin chào, tiếng Việt, ภาษาไทย \u{1F44D}';
const oneEvent = (text) => enc.encode(`data: ${JSON.stringify({ t: text })}\n\n`);

test('readStream keeps Thai, Vietnamese and 4-byte characters whole when a chunk ends inside a character (every byte offset)', async () => {
  const bytes = oneEvent(THAI_VI);
  let inside = 0;
  for (let i = 1; i < bytes.length; i++) {
    const got = [];
    await sse.readStream(streamResponse([bytes.slice(0, i), bytes.slice(i)]), (ev) => got.push(JSON.parse(ev.data).t));
    assert.deepEqual(got, [THAI_VI], `cut at byte ${i}`);
    if ((bytes[i] & 0xc0) === 0x80) inside++;
  }
  assert.ok(inside > 20, 'the sweep covers many cuts inside multi-byte characters');
});

test('readStream copes with one byte per chunk', async () => {
  const bytes = oneEvent(THAI_VI);
  const got = [];
  await sse.readStream(streamResponse(Array.from(bytes, (b) => Uint8Array.of(b))), (ev) => got.push(JSON.parse(ev.data).t));
  assert.deepEqual(got, [THAI_VI]);
});

test('readStream rejects with AbortError when the signal fires or is already aborted', async () => {
  const ac = new AbortController();
  const open = new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode('data: 1\n\n')); } }));
  const seen = [];
  const run = sse.readStream(open, (ev) => seen.push(ev.data), { signal: ac.signal });
  await until(() => seen.length === 1);
  ac.abort();
  await assert.rejects(run, { name: 'AbortError' });
  await assert.rejects(sse.readStream(streamResponse(['data: x\n\n']), () => {}, { signal: ac.signal }), { name: 'AbortError' });
});

test('readStream stops when the handler returns false: no more events, and the connection is cancelled', async () => {
  let cancelled = false;
  const body = new ReadableStream({
    pull(c) { c.enqueue(enc.encode('data: a\n\ndata: b\n\n')); },
    cancel() { cancelled = true; },
  });
  const got = [];
  await sse.readStream(new Response(body), (ev) => { got.push(ev.data); return false; });
  assert.deepEqual(got, ['a']);
  await until(() => cancelled);
});

test('readStream reads the whole text when the response has no stream body', async () => {
  const got = [];
  await sse.readStream({ text: async () => 'data: a\n\ndata: b\n\n' }, (ev) => got.push(ev.data));
  assert.deepEqual(got, ['a', 'b']);
});

// ---------- types and presets ----------
test('TYPES describe the eight connection types with every field the Connect screen uses', () => {
  assert.deepEqual(Object.keys(P.TYPES), ['openai', 'anthropic', 'gemini', 'azure-openai', 'openrouter', 'openai-compatible', 'ollama', 'lmstudio']);
  const fields = ['id', 'label', 'short', 'defaultBase', 'keyLabel', 'keyUrl', 'keyPlaceholder', 'needsKey', 'needsBase', 'needsDeployment', 'supportsList', 'local', 'defaultApi', 'corsNote', 'notes'];
  for (const [id, t] of Object.entries(P.TYPES)) {
    for (const f of fields) assert.ok(f in t, `${id} lacks ${f}`);
    assert.equal(t.id, id);
    assert.ok(t.label && t.short && t.corsNote.length > 40, id);
    assert.ok(Array.isArray(t.notes) && t.notes.length >= 2 && t.notes.every((n) => typeof n === 'string' && n.length > 10), id);
    assert.equal(t.keyPlaceholder, '', `${id}: no key format is documented, so none is promised`);
    assert.ok(t.keyUrl === '' || /^https:\/\//.test(t.keyUrl), id);
    assert.ok(Object.isFrozen(t), id);
  }
  assert.deepEqual(Object.entries(P.TYPES).filter(([, t]) => t.local).map(([id]) => id), ['ollama', 'lmstudio']);
  assert.equal(P.TYPES['azure-openai'].needsDeployment, true);
  assert.equal(P.TYPES['openai-compatible'].needsBase, true);
  assert.equal(P.TYPES.ollama.needsKey, false);
  assert.equal(P.TYPES.ollama.defaultBase, 'http://localhost:11434');
  assert.equal(P.TYPES.lmstudio.defaultBase, 'http://localhost:1234');
  assert.equal(P.TYPES.openai.defaultBase, 'https://api.openai.com');
  assert.equal(P.TYPES.openai.defaultApi, 'chat');
});

test('CORS notes name the exact setting to change', () => {
  assert.match(P.TYPES.ollama.corsNote, /OLLAMA_ORIGINS/);
  assert.match(P.TYPES.ollama.corsNote, /null/);
  assert.match(P.TYPES.ollama.corsNote, /Safari/);
  assert.match(P.TYPES.lmstudio.corsNote, /Enable CORS/);
  assert.match(P.TYPES.lmstudio.corsNote, /lms server start --cors/);
  assert.match(P.TYPES.anthropic.corsNote, /zero data retention/);
  assert.match(P.TYPES['azure-openai'].corsNote, /CORS policy/);
});

test('PRESETS are the OpenAI-compatible quick picks from the verified facts, without retired or changed services', () => {
  assert.deepEqual(P.PRESETS.map((p) => [p.id, p.baseUrl]), [
    ['mistral', 'https://api.mistral.ai/v1'],
    ['groq', 'https://api.groq.com/openai/v1'],
    ['together', 'https://api.together.ai/v1'],
    ['fireworks', 'https://api.fireworks.ai/inference/v1'],
    ['deepseek', 'https://api.deepseek.com'],
    ['xai', 'https://api.x.ai/v1'],
    ['cerebras', 'https://api.cerebras.ai/v1'],
    ['llamacpp', 'http://127.0.0.1:9931/v1'],
  ]);
  for (const p of P.PRESETS) assert.ok(p.label && p.note.length > 10, p.id);
  assert.equal(P.PRESETS.find((p) => p.id === 'xai').api, 'responses');
  assert.equal(P.PRESETS.filter((p) => p.api).length, 1);
  assert.ok(!P.PRESETS.some((p) => /github|perplexity/i.test(p.id + p.label + p.baseUrl)));
});

// ---------- exact requests ----------
const req1 = { system: 'Be brief.', messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }, { role: 'user', content: 'Sawasdee' }] };
const body = (r) => JSON.parse(r.body);
const KEY = 'k-12345678';

test('OpenAI chat request: path, Bearer key, stream options, no temperature and no token limit unless set', () => {
  const r = P.buildRequest({ type: 'openai', model: 'gpt-x', apiKey: KEY }, req1);
  assert.equal(r.method, 'POST');
  assert.equal(r.url, 'https://api.openai.com/v1/chat/completions');
  assert.deepEqual(r.headers, { 'content-type': 'application/json', accept: 'text/event-stream', authorization: `Bearer ${KEY}` });
  assert.equal(r.credentials, 'omit');
  assert.deepEqual(body(r), { model: 'gpt-x', messages: [{ role: 'system', content: 'Be brief.' }, ...req1.messages], stream: true, stream_options: { include_usage: true } });
  const withParams = body(P.buildRequest({ type: 'openai', model: 'gpt-x', apiKey: KEY, params: { temperature: 0.3, maxTokens: 200 } }, req1));
  assert.equal(withParams.temperature, 0.3);
  assert.equal(withParams.max_completion_tokens, 200);
  assert.ok(!('max_tokens' in withParams));
  assert.ok(!('stream_options' in body(P.buildRequest({ type: 'openai', model: 'gpt-x', params: { includeUsage: false } }, req1))));
});

test('OpenAI Responses request: instructions, input, max_output_tokens, store off, no stream_options', () => {
  const r = P.buildRequest({ type: 'openai', model: 'gpt-x', api: 'responses', apiKey: KEY, params: { maxTokens: 64 } }, req1);
  assert.equal(r.url, 'https://api.openai.com/v1/responses');
  assert.deepEqual(body(r), { model: 'gpt-x', instructions: 'Be brief.', input: req1.messages, stream: true, store: false, max_output_tokens: 64 });
});

test('Anthropic request: Bearer key, dated version header, required max_tokens, system field, never a temperature', () => {
  const c = { type: 'anthropic', model: 'claude-x', apiKey: KEY, params: { temperature: 0.2 } };
  const r = P.buildRequest(c, req1);
  assert.equal(r.url, 'https://api.anthropic.com/v1/messages');
  assert.deepEqual(r.headers, { 'content-type': 'application/json', accept: 'text/event-stream', authorization: `Bearer ${KEY}`, 'anthropic-version': '2026-10-21' });
  assert.deepEqual(body(r), { model: 'claude-x', max_tokens: 4096, stream: true, system: 'Be brief.', messages: req1.messages });
  assert.equal(body(P.buildRequest({ ...c, params: { maxTokens: 300 } }, req1)).max_tokens, 300);
  assert.equal(P.buildRequest({ ...c, apiVersion: '2027-01-01' }, req1).headers['anthropic-version'], '2027-01-01');
  assert.equal(P.buildRequest(c, req1, { env: BROWSER }).headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.ok(!('anthropic-dangerous-direct-browser-access' in r.headers), 'only direct browser calls send the opt-in header');
});

test('Anthropic and Gemini join neighbouring turns with the same role, and empty turns are dropped', () => {
  const messy = { messages: [{ role: 'user', content: 'A' }, { role: 'user', content: 'B' }, { role: 'assistant', content: '   ' }, { role: 'user', content: 'C' }] };
  assert.deepEqual(body(P.buildRequest({ type: 'anthropic', model: 'm', apiKey: KEY }, messy)).messages, [{ role: 'user', content: 'A\n\nB\n\nC' }]);
  assert.deepEqual(body(P.buildRequest({ type: 'gemini', model: 'm', apiKey: KEY }, messy)).contents, [{ role: 'user', parts: [{ text: 'A\n\nB\n\nC' }] }]);
});

test('Gemini request: key in x-goog-api-key and never in the URL, user/model roles, systemInstruction, generationConfig only when set', () => {
  const c = { type: 'gemini', model: 'models/gemini-x', apiKey: 'AIzaFakeKey-123456789012345' };
  const r = P.buildRequest(c, req1);
  assert.equal(r.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-x:streamGenerateContent?alt=sse');
  assert.ok(!r.url.includes('AIza') && !/[?&]key=/.test(r.url));
  assert.deepEqual(r.headers, { 'content-type': 'application/json', accept: 'text/event-stream', 'x-goog-api-key': c.apiKey });
  assert.deepEqual(body(r), {
    systemInstruction: { parts: [{ text: 'Be brief.' }] },
    contents: [{ role: 'user', parts: [{ text: 'Hi' }] }, { role: 'model', parts: [{ text: 'Hello' }] }, { role: 'user', parts: [{ text: 'Sawasdee' }] }],
  });
  assert.deepEqual(body(P.buildRequest({ ...c, params: { temperature: 0.5, maxTokens: 99 } }, req1)).generationConfig, { maxOutputTokens: 99, temperature: 0.5 });
});

test('Azure OpenAI: v1 route with api-key, Bearer for Entra tokens, and the dated legacy route when an api-version is set', () => {
  const c = { type: 'azure-openai', baseUrl: 'https://res.openai.azure.com', model: 'my deployment', apiKey: KEY };
  const r = P.buildRequest(c, req1);
  assert.equal(r.url, 'https://res.openai.azure.com/openai/v1/chat/completions');
  assert.equal(r.headers['api-key'], KEY);
  assert.ok(!('authorization' in r.headers));
  assert.equal(body(r).model, 'my deployment');
  assert.deepEqual(body(r).stream_options, { include_usage: true });
  const bearer = P.buildRequest({ ...c, bearer: true }, req1);
  assert.equal(bearer.headers.authorization, `Bearer ${KEY}`);
  assert.ok(!('api-key' in bearer.headers));
  const url = (extra) => P.buildRequest({ ...c, ...extra }, req1).url;
  assert.equal(url({ apiVersion: '2024-10-21' }), 'https://res.openai.azure.com/openai/deployments/my%20deployment/chat/completions?api-version=2024-10-21');
  assert.equal(url({ apiVersion: 'preview' }), 'https://res.openai.azure.com/openai/v1/chat/completions?api-version=preview');
  assert.equal(url({ apiVersion: 'v1' }), 'https://res.openai.azure.com/openai/v1/chat/completions');
  assert.equal(url({ api: 'responses' }), 'https://res.openai.azure.com/openai/v1/responses');
  assert.equal(url({ api: 'responses', apiVersion: '2024-10-21' }), 'https://res.openai.azure.com/openai/responses?api-version=2024-10-21');
  assert.equal(url({ baseUrl: 'https://res.openai.azure.com/openai/v1/' }), 'https://res.openai.azure.com/openai/v1/chat/completions');
  assert.equal(body(P.buildRequest({ ...c, params: { maxTokens: 50 } }, req1)).max_completion_tokens, 50);
});

test('OpenRouter: /api/v1 path, Bearer key, attribution headers only from a real web page', () => {
  const c = { type: 'openrouter', model: 'vendor/model', apiKey: KEY };
  const node = P.buildRequest(c, req1);
  assert.equal(node.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(node.headers.authorization, `Bearer ${KEY}`);
  assert.equal(node.headers['x-title'], 'PropertyGuru Oracle');
  assert.ok(!('http-referer' in node.headers));
  assert.equal(P.buildRequest(c, req1, { env: BROWSER }).headers['http-referer'], 'https://oracle.example');
  assert.ok(!('http-referer' in P.buildRequest(c, req1, { env: FILEPAGE }).headers), 'a file page has no usable origin');
  assert.deepEqual(body(node).stream_options, { include_usage: true });
  assert.equal(body(P.buildRequest({ ...c, params: { maxTokens: 10 } }, req1)).max_completion_tokens, 10);
  assert.equal(P.buildRequest({ ...c, baseUrl: 'https://openrouter.ai/api/v1' }, req1).url, node.url);
});

test('OpenAI-compatible hosts: the base already holds the version, max_tokens, usage only on request, pasted endpoints are trimmed', () => {
  const c = { type: 'openai-compatible', baseUrl: 'https://api.groq.com/openai/v1', model: 'm', apiKey: KEY };
  const r = P.buildRequest(c, req1);
  assert.equal(r.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(body(r).stream_options, undefined);
  assert.deepEqual(body(P.buildRequest({ ...c, params: { includeUsage: true } }, req1)).stream_options, { include_usage: true });
  const limited = body(P.buildRequest({ ...c, params: { maxTokens: 5 } }, req1));
  assert.equal(limited.max_tokens, 5);
  assert.ok(!('max_completion_tokens' in limited));
  assert.equal(P.buildRequest({ ...c, baseUrl: 'https://api.groq.com/openai/v1/chat/completions' }, req1).url, r.url);
  assert.equal(P.buildRequest({ ...c, baseUrl: 'https://api.groq.com/openai/v1/' }, req1).url, r.url);
  assert.equal(P.buildRequest({ ...c, baseUrl: 'https://api.deepseek.com' }, req1).url, 'https://api.deepseek.com/chat/completions');
  assert.equal(P.buildRequest({ ...c, apiKey: '' }, req1).headers.authorization, undefined);
});

test('Ollama and LM Studio: /v1 paths on their default ports, no key header without a key, max_tokens, usage rules', () => {
  const o = P.buildRequest({ type: 'ollama', model: 'llama3' }, req1);
  assert.equal(o.url, 'http://localhost:11434/v1/chat/completions');
  assert.deepEqual(o.headers, { 'content-type': 'application/json', accept: 'text/event-stream' });
  assert.deepEqual(body(o).stream_options, { include_usage: true });
  assert.equal(o.loopback, true);
  const l = P.buildRequest({ type: 'lmstudio', model: 'qwen', params: { maxTokens: 12 } }, req1);
  assert.equal(l.url, 'http://localhost:1234/v1/chat/completions');
  assert.equal(body(l).stream_options, undefined);
  assert.equal(body(l).max_tokens, 12);
  assert.equal(P.buildRequest({ type: 'lmstudio', model: 'qwen', apiKey: KEY }, req1).headers.authorization, `Bearer ${KEY}`);
  assert.equal(P.buildRequest({ type: 'ollama', model: 'llama3', baseUrl: 'localhost:11434/v1' }, req1).url, o.url);
});

test('xAI uses the Responses API (chat completions is deprecated there) even if the saved connection forgot the api field', () => {
  const xai = P.PRESETS.find((p) => p.id === 'xai');
  const via = (extra) => P.buildRequest({ type: 'openai-compatible', baseUrl: xai.baseUrl, model: 'grok-x', apiKey: KEY, ...extra }, req1);
  assert.equal(via({ api: xai.api }).url, 'https://api.x.ai/v1/responses');
  assert.equal(via({}).url, 'https://api.x.ai/v1/responses');
  assert.equal(via({ api: 'chat' }).url, 'https://api.x.ai/v1/chat/completions');
  assert.ok(body(via({})).input && !body(via({})).messages);
});

test('model list requests per provider', () => {
  const m = (c) => P.buildRequest({ apiKey: KEY, ...c }, null, { kind: 'models' });
  assert.equal(m({ type: 'openai' }).url, 'https://api.openai.com/v1/models');
  assert.equal(m({ type: 'anthropic' }).url, 'https://api.anthropic.com/v1/models?limit=1000');
  assert.equal(m({ type: 'gemini' }).url, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000');
  assert.equal(m({ type: 'azure-openai', baseUrl: 'https://r.openai.azure.com' }).url, 'https://r.openai.azure.com/openai/v1/models');
  assert.equal(m({ type: 'azure-openai', baseUrl: 'https://r.openai.azure.com', apiVersion: '2024-10-21' }).url, 'https://r.openai.azure.com/openai/models?api-version=2024-10-21');
  assert.equal(m({ type: 'openrouter' }).url, 'https://openrouter.ai/api/v1/models');
  assert.equal(m({ type: 'openai-compatible', baseUrl: 'https://api.mistral.ai/v1' }).url, 'https://api.mistral.ai/v1/models');
  assert.equal(m({ type: 'ollama' }).url, 'http://localhost:11434/v1/models');
  assert.equal(m({ type: 'lmstudio' }).url, 'http://localhost:1234/v1/models');
  assert.equal(m({ type: 'anthropic' }).method, 'GET');
  assert.equal(m({ type: 'anthropic' }).body, undefined);
  assert.equal(m({ type: 'gemini' }).headers['x-goog-api-key'], KEY);
  assert.ok(!('content-type' in m({ type: 'openai' }).headers));
  assert.equal(m({ type: 'anthropic' }, 'abc').headers.accept, 'application/json');
});

test('addresses and keys are checked before anything is sent, and the error never repeats what was typed', () => {
  const secret = 'SECRETPASS-42';
  const cases = [
    [{ type: 'openai', baseUrl: `https://user:${secret}@example.com/v1`, model: 'm', apiKey: KEY }, 'bad_request', /user name or password/],
    [{ type: 'openai', baseUrl: `https://example.com/v1?key=${secret}`, model: 'm', apiKey: KEY }, 'bad_request', /"\?" or "#"/],
    [{ type: 'openai', baseUrl: `ftp://example.com/${secret}`, model: 'm', apiKey: KEY }, 'bad_request', /does not look right/],
    [{ type: 'openai-compatible', baseUrl: '', model: 'm' }, 'bad_request', /Enter the server address first/],
    [{ type: 'openai', model: 'm', apiKey: `sk-live-${secret}\nsecond line` }, 'auth', /space, a line break/],
    [{ type: 'openai', model: 'm', apiKey: `sk live ${secret}` }, 'auth', /space, a line break/],
    [{ type: 'openai', model: '', apiKey: KEY }, 'no_model', /Pick a model first/],
    [{ type: 'mystery', model: 'm' }, 'bad_request', /type Oracle does not know/],
    [{ type: 'anthropic', model: 'm', apiKey: KEY, apiVersion: '2026 10 21' }, 'bad_request', /API version/],
  ];
  for (const [c, code, re] of cases) {
    let err = null;
    try { P.buildRequest(c, req1); } catch (e) { err = e; }
    assert.ok(err instanceof P.ProviderError, JSON.stringify(c));
    assert.equal(err.code, code);
    assert.match(err.message, re);
    assert.ok(!everything(err).includes(secret), 'the typed text must not come back');
  }
});

test('a key pasted with spaces around it or a "Bearer " prefix is cleaned, an empty conversation is refused, odd headers are dropped', () => {
  assert.equal(P.buildRequest({ type: 'openai', model: 'm', apiKey: `  Bearer ${KEY}\n` }, req1).headers.authorization, `Bearer ${KEY}`);
  let err = null;
  try { P.buildRequest({ type: 'openai', model: 'm' }, { messages: [{ role: 'user', content: '   ' }] }); } catch (e) { err = e; }
  assert.match(err.message, /nothing to send/i);
  const h = P.buildRequest({ type: 'openai', model: 'm', apiKey: KEY, headers: { 'X-Team': 'design', Origin: 'https://evil.example', Cookie: 'a=b', 'bad name': 'x', 'X-Bad': 'line\nbreak' } }, req1).headers;
  assert.equal(h['x-team'], 'design');
  for (const k of ['origin', 'cookie', 'bad name', 'x-bad']) assert.ok(!(k in h), k);
});

// ---------- relay mode ----------
const RELAY_BASE = 'https://oracle.example/api/ai/relay/p1';
const RELAY = { url: `${RELAY_BASE}/`, headers: { 'x-oracle-client': '1' } };

test('relay mode: same path under the relay URL, same-origin credentials, no key and no provider headers', () => {
  const kinds = [
    [{ type: 'openai' }, '/v1/chat/completions'],
    [{ type: 'openai', api: 'responses' }, '/v1/responses'],
    [{ type: 'anthropic' }, '/v1/messages'],
    [{ type: 'gemini' }, '/v1beta/models/m:streamGenerateContent?alt=sse'],
    [{ type: 'azure-openai' }, '/openai/v1/chat/completions'],
    [{ type: 'azure-openai', apiVersion: '2024-10-21' }, '/openai/deployments/m/chat/completions?api-version=2024-10-21'],
    [{ type: 'openrouter' }, '/v1/chat/completions'],
    [{ type: 'openai-compatible', baseUrl: 'https://api.groq.com/openai/v1' }, '/chat/completions'],
    [{ type: 'ollama' }, '/v1/chat/completions'],
    [{ type: 'lmstudio' }, '/v1/chat/completions'],
  ];
  for (const [c, tail] of kinds) {
    const r = P.buildRequest({ model: 'm', apiKey: 'MUST-NOT-LEAVE-1234', bearer: true, headers: { 'x-own': '1' }, relay: RELAY, ...c }, req1, { env: BROWSER });
    assert.equal(r.url, RELAY_BASE + tail, c.type);
    assert.equal(r.credentials, 'same-origin', c.type);
    assert.deepEqual(r.headers, { 'content-type': 'application/json', accept: 'text/event-stream', 'x-oracle-client': '1' }, c.type);
    assert.ok(!JSON.stringify(r).includes('MUST-NOT-LEAVE'), c.type);
  }
  const list = P.buildRequest({ type: 'anthropic', model: 'm', relay: RELAY }, null, { kind: 'models', env: BROWSER });
  assert.equal(list.url, `${RELAY_BASE}/v1/models?limit=1000`);
  assert.deepEqual(list.headers, { accept: 'application/json', 'x-oracle-client': '1' });
});

// Every path this module can send through the relay must be on server/lib/relay.mjs's allowlist.
const relayPath = ({ type, api, kind }) => {
  const c = { type, model: 'gemini-x', api, relay: { url: RELAY_BASE }, baseUrl: type === 'openai-compatible' ? 'https://h.example/v1' : undefined };
  return P.buildRequest(c, req1, { kind }).url.slice(RELAY_BASE.length).split('?')[0];
};
const relayAllows = (combo) => PROVIDER_TYPES[combo.type].paths.some((re) => re.test(relayPath(combo)));

test('relay allowlist: the default chat and model-list paths of every type are allowed by server/lib/relay.mjs', () => {
  for (const type of Object.keys(P.TYPES)) {
    assert.ok(PROVIDER_TYPES[type], `relay.mjs knows ${type}`);
    for (const kind of ['chat', 'models']) assert.ok(relayAllows({ type, kind }), `${type} ${kind}: ${relayPath({ type, kind })}`);
  }
  assert.ok(relayAllows({ type: 'openai', api: 'responses', kind: 'chat' }));
  assert.ok(relayAllows({ type: 'azure-openai', api: 'responses', kind: 'chat' }));
  const legacy = { type: 'azure-openai', apiVersion: '2024-10-21', model: 'dep', relay: { url: RELAY_BASE } };
  for (const kind of ['chat', 'models']) {
    const p = P.buildRequest(legacy, req1, { kind }).url.slice(RELAY_BASE.length).split('?')[0];
    assert.ok(PROVIDER_TYPES['azure-openai'].paths.some((re) => re.test(p)), p);
  }
});

test('relay allowlist: the Responses API for compatible hosts such as xAI', () => {
  for (const type of ['openai-compatible', 'openrouter', 'ollama', 'lmstudio']) {
    assert.ok(relayAllows({ type, api: 'responses', kind: 'chat' }), `${type}: ${relayPath({ type, api: 'responses', kind: 'chat' })}`);
  }
});

// ---------- what the server really receives ----------
test('the mock server receives exactly what each adapter promises: path, key header, body fields', async () => {
  const want = {
    openai: ['/openai/v1/chat/completions', 'authorization', `Bearer ${MOCK_KEY}`],
    anthropic: ['/anthropic/v1/messages', 'authorization', `Bearer ${MOCK_KEY}`],
    gemini: ['/gemini/v1beta/models/gemini-mock-flash:streamGenerateContent?alt=sse', 'x-goog-api-key', MOCK_KEY],
    azure: ['/azure/openai/v1/chat/completions', 'api-key', MOCK_KEY],
    openrouter: ['/openrouter/v1/chat/completions', 'authorization', `Bearer ${MOCK_KEY}`],
    compat: ['/compat/v1/chat/completions', 'authorization', `Bearer ${MOCK_KEY}`],
    ollama: ['/ollama/v1/chat/completions', 'authorization', `Bearer ${MOCK_KEY}`],
    lmstudio: ['/lmstudio/v1/chat/completions', 'authorization', `Bearer ${MOCK_KEY}`],
  };
  for (const kind of KINDS) {
    fresh();
    await ask(conn(kind), {}, { system: 'S' });
    const r = lastRequest();
    assert.equal(r.method, 'POST', kind);
    assert.equal(r.path, want[kind][0], kind);
    assert.equal(r.headers[want[kind][1]], want[kind][2], kind);
    assert.ok(!r.path.includes(MOCK_KEY), `${kind}: the key is not in the URL`);
    assert.equal(r.headers['content-type'], 'application/json', kind);
    assert.equal(r.headers.accept, 'text/event-stream', kind);
    assert.ok(!('temperature' in r.body) && !('top_p' in r.body), `${kind}: no sampling parameters unless asked`);
  }
  fresh();
  await ask(conn('anthropic'), {}, { system: 'S' });
  assert.deepEqual(Object.keys(lastRequest().body).sort(), ['max_tokens', 'messages', 'model', 'stream', 'system']);
  assert.equal(lastRequest().headers['anthropic-version'], '2026-10-21');
  assert.ok(!('anthropic-dangerous-direct-browser-access' in lastRequest().headers));
  fresh();
  await ask(conn('azure', { apiVersion: '2024-10-21' }));
  assert.equal(lastRequest().path, '/azure/openai/deployments/mock-deployment/chat/completions?api-version=2024-10-21');
  fresh();
  await ask(conn('openai', { api: 'responses' }), {}, { system: 'S' });
  assert.equal(lastRequest().path, '/openai/v1/responses');
  assert.equal(lastRequest().body.instructions, 'S');
  fresh();
  await ask(conn('compat', { params: { maxTokens: 30, temperature: 0.4 } }));
  assert.equal(lastRequest().body.max_tokens, 30);
  assert.equal(lastRequest().body.temperature, 0.4);
  fresh();
  await ask(conn('openai', { params: { maxTokens: 30 } }));
  assert.equal(lastRequest().body.max_completion_tokens, 30);
});

test('Anthropic from a browser sends the opt-in header, which the mock demands whenever an Origin header is present', async () => {
  fresh();
  const withOrigin = (url, init) => fetch(url, { ...init, headers: { ...init.headers, origin: 'http://127.0.0.1:4190' } });
  const ok = await P.chat(conn('anthropic'), turn(), { env: BROWSER, fetchImpl: withOrigin });
  assert.equal(ok.text, MOCK_REPLY);
  assert.equal(lastRequest().headers['anthropic-dangerous-direct-browser-access'], 'true');
  const err = await failure(P.chat(conn('anthropic'), turn(), { fetchImpl: withOrigin }));
  assert.equal(err.code, 'bad_request');
});

// ---------- streaming ----------
test('every adapter streams the Thai and Vietnamese reply intact, with usage, finish reason and model', async () => {
  for (const [name, kind, extra, usage] of STREAM_CASES) {
    fresh();
    const pieces = [];
    const seenUsage = [];
    let started = 0;
    const r = await ask(conn(kind, extra), {
      onToken: (t) => pieces.push(t),
      onStart: () => { started++; assert.equal(pieces.length, 0, 'onStart comes before the first token'); },
      onUsage: (u) => seenUsage.push(u),
    });
    assert.equal(r.text, MOCK_REPLY, name);
    assert.equal(pieces.join(''), MOCK_REPLY, name);
    assert.ok(pieces.length > 5, `${name} arrives in pieces`);
    assert.equal(started, 1, name);
    assert.equal(r.finishReason, 'stop', name);
    assert.equal(r.model, conn(kind, extra).model, name);
    const expected = usage ? { input: 12, output: pieces.length } : null;
    assert.deepEqual(r.usage, expected, name);
    assert.deepEqual(seenUsage, expected ? [expected] : [], name);
    assert.ok(!r.text.includes('hidden-thoughts'), `${name}: reasoning is never mixed into the answer`);
  }
  fresh();
  const asked = await ask(conn('compat', { params: { includeUsage: true } }));
  assert.deepEqual(asked.usage, { input: 12, output: 21 }, 'includeUsage asks compatible hosts for usage');
});

test('a server that ignores stream:true and answers with one JSON document still works', async () => {
  for (const [name, kind, extra] of STREAM_CASES) {
    fresh('no-stream');
    const pieces = [];
    const r = await ask(conn(kind, extra), { onToken: (t) => pieces.push(t) });
    assert.equal(r.text, MOCK_REPLY, name);
    assert.deepEqual(pieces, [MOCK_REPLY], name);
    assert.equal(r.finishReason, 'stop', name);
    assert.equal(r.usage.input, 12, name);
  }
});

test('tokens arrive while the server is still sending, not after it has finished', async () => {
  fresh('slow', { delayMs: 25 });
  const t0 = Date.now();
  let firstAt = 0;
  const r = await ask(conn('openai'), { onToken: () => { firstAt ||= Date.now() - t0; } });
  const total = Date.now() - t0;
  assert.equal(r.text, MOCK_REPLY);
  assert.ok(firstAt < total / 2, `first token after ${firstAt} ms of ${total} ms`);
});

// ---------- Thai and Vietnamese across chunk boundaries ----------
const cutsInsideCharacters = (chunks) => chunks.filter((c, i) => i > 0 && (c[0] & 0xc0) === 0x80).length;

test('Thai and Vietnamese text survives a network that cuts the stream mid-line and mid-character (loopback, every stream format)', async () => {
  for (const [name, kind, extra] of STREAM_CASES) {
    fresh('split');
    const chunks = [];
    const pieces = [];
    const r = await ask(conn(kind, extra), { onToken: (t) => pieces.push(t), fetchImpl: recordingFetch(chunks) });
    assert.equal(r.text, MOCK_REPLY, name);
    assert.equal(pieces.join(''), MOCK_REPLY, name);
    assert.ok(chunks.length > 100, `${name}: the mock really sent many small chunks (${chunks.length})`);
    assert.ok(cutsInsideCharacters(chunks) > 40, `${name}: chunk boundaries fell inside characters (${cutsInsideCharacters(chunks)})`);
  }
});

test('Thai and Vietnamese text survives every possible cut inside a character, replayed from a recorded stream (no network)', async () => {
  const continuationBytes = enc.encode(MOCK_REPLY).filter((b) => (b & 0xc0) === 0x80).length;
  assert.ok(continuationBytes > 60);
  const sweep = [['openai chat', 'openai', {}], ['openai responses', 'openai', { api: 'responses' }], ['anthropic', 'anthropic', {}], ['gemini', 'gemini', {}], ['openrouter', 'openrouter', {}]];
  for (const [name, kind, extra] of sweep) {
    fresh();
    const rec = [];
    await ask(conn(kind, extra), { fetchImpl: recordingFetch(rec) });
    const raw = Buffer.concat(rec.map((c) => Buffer.from(c)));
    let checked = 0;
    for (let i = 1; i < raw.length; i++) {
      if ((raw[i] & 0xc0) !== 0x80) continue;
      const r = await P.chat(conn(kind, extra), turn(), { fetchImpl: async () => streamResponse([raw.subarray(0, i), raw.subarray(i)]) });
      assert.equal(r.text, MOCK_REPLY, `${name}: cut at byte ${i}`);
      checked++;
    }
    assert.ok(checked >= continuationBytes, `${name}: ${checked} cuts checked`);
    const single = await P.chat(conn(kind, extra), turn(), { fetchImpl: async () => streamResponse(Array.from(raw, (b) => Uint8Array.of(b))) });
    assert.equal(single.text, MOCK_REPLY, `${name}: one byte at a time`);
  }
});

// ---------- abort and time limits ----------
test('abort: Stop in the middle of an answer rejects with code aborted, keeps the partial text, and the server sees the connection close', async () => {
  for (const kind of KINDS) {
    fresh('slow', { delayMs: 20 });
    const ac = new AbortController();
    const pieces = [];
    const err = await failure(ask(conn(kind), { onToken: (t) => { pieces.push(t); if (pieces.length === 3) ac.abort(); } }, { signal: ac.signal }));
    assert.ok(err instanceof P.ProviderError, kind);
    assert.equal(err.code, 'aborted', kind);
    assert.equal(err.name, 'AbortError', kind);
    assert.match(err.message, /Stopped/, kind);
    assert.equal(err.partialText, pieces.join(''), kind);
    assert.ok(err.partialText.length > 0 && MOCK_REPLY.startsWith(err.partialText), `${kind}: the partial text is the start of the reply`);
    await until(() => lastRequest().aborted, 2000);
    assert.equal(lastRequest().done, false, `${kind}: the server was cut off before it finished`);
    const count = pieces.length;
    await sleep(80);
    assert.equal(pieces.length, count, `${kind}: no tokens after Stop`);
  }
});

test('abort: nothing is sent when already aborted, and a request waiting for its first byte is cancelled', async () => {
  fresh();
  const early = await failure(ask(conn('openai'), {}, { signal: AbortSignal.abort() }));
  assert.equal(early.code, 'aborted');
  assert.equal(mock.requests.length, 0);
  fresh('slow', { headDelayMs: 600 });
  const ac = new AbortController();
  const run = failure(ask(conn('anthropic'), {}, { signal: ac.signal }));
  await until(() => mock.requests.length === 1);
  ac.abort();
  const waiting = await run;
  assert.equal(waiting.code, 'aborted');
  assert.equal(waiting.partialText, undefined, 'nothing had streamed yet');
  await until(() => lastRequest().aborted, 2000);
});

test('abort also cancels model listing and the connection test', async () => {
  fresh('slow', { headDelayMs: 600 });
  const ac = new AbortController();
  const list = failure(P.listModels(conn('openai'), { signal: ac.signal }));
  await until(() => mock.requests.length === 1);
  ac.abort();
  assert.equal((await list).code, 'aborted');
  const ac2 = new AbortController();
  const check = P.test(conn('openai'), { signal: ac2.signal });
  await until(() => mock.requests.length === 2);
  ac2.abort();
  const res = await check;
  assert.equal(res.ok, false);
  assert.match(res.message, /Stopped/);
});

test('an idle timeout turns a silent server into a plain network error', async () => {
  fresh('slow', { headDelayMs: 1500 });
  const err = await failure(ask(conn('openai'), { idleTimeoutMs: 1000 }));
  assert.equal(err.code, 'network');
  assert.match(err.message, /did not answer within 1 second/);
  const res = await P.test(conn('openai'), { timeoutMs: 300 });
  assert.equal(res.ok, false);
  assert.match(res.message, /did not answer/);
});

// ---------- failures in the middle of an answer ----------
test('an error event in the middle of a stream becomes a ProviderError that keeps the text received so far', async () => {
  for (const [name, kind, extra] of STREAM_CASES) {
    fresh('error-mid-stream', { after: 4 });
    const pieces = [];
    const err = await failure(ask(conn(kind, extra), { onToken: (t) => pieces.push(t) }));
    assert.ok(err instanceof P.ProviderError, name);
    assert.equal(err.code, 'server', name);
    assert.equal(pieces.length, 4, name);
    assert.equal(err.partialText, pieces.join(''), name);
    assert.ok(err.partialText.length > 0 && MOCK_REPLY.startsWith(err.partialText), name);
    assert.match(err.message, /already arrived is kept/, name);
    assert.ok(!/[{}]|TypeError|undefined/.test(err.message), `${name}: plain language: ${err.message}`);
  }
});

test('a damaged JSON chunk is reported as a parse error after the rest of the answer was delivered', async () => {
  for (const [name, kind, extra] of STREAM_CASES) {
    fresh('bad-json-chunk', { after: 4 });
    const pieces = [];
    const err = await failure(ask(conn(kind, extra), { onToken: (t) => pieces.push(t) }));
    assert.equal(err.code, 'parse', name);
    assert.equal(err.partialText, MOCK_REPLY, name);
    assert.equal(pieces.join(''), MOCK_REPLY, name);
    assert.match(err.message, /arrived damaged/, name);
  }
});

test('a connection cut in the middle of an answer is a network error that keeps the partial text', async () => {
  for (const kind of ['openai', 'anthropic', 'gemini']) {
    fresh('drop-mid-stream', { after: 4 });
    const pieces = [];
    const err = await failure(ask(conn(kind), { onToken: (t) => pieces.push(t) }));
    assert.equal(err.code, 'network', kind);
    assert.equal(err.partialText, pieces.join(''), kind);
    assert.ok(pieces.length >= 1, kind);
    assert.match(err.message, /cut off before the answer finished/, kind);
  }
});

test('an empty answer, a filtered answer and a length cut-off are errors with advice, not blank replies', async () => {
  fresh('normal', { reply: '' });
  const empty = await failure(ask(conn('openai')));
  assert.equal(empty.code, 'parse');
  assert.match(empty.message, /empty answer/);
  const filtered = await failure(ask(conn('gemini'), {}, {}).then(() => null, (e) => e) && P.chat(conn('gemini'), turn(), {
    fetchImpl: async () => streamResponse([`data: ${JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } })}\r\n\r\n`]),
  }));
  assert.equal(filtered.code, 'bad_request');
  assert.match(filtered.message, /safety filter/);
  const cut = await failure(P.chat(conn('openai'), turn(), {
    fetchImpl: async () => streamResponse([`data: ${JSON.stringify({ choices: [{ delta: { content: '' }, finish_reason: 'length' }] })}\n\n`, 'data: [DONE]\n\n']),
  }));
  assert.equal(cut.code, 'bad_request');
  assert.match(cut.message, /length limit/);
});

test('finish reasons are normalised: stop, length, content_filter', async () => {
  const run = (frames, c = conn('openai')) => P.chat(c, turn(), { fetchImpl: async () => streamResponse(frames) });
  const chat = (reason) => [`data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' }, finish_reason: reason }] })}\n\n`, 'data: [DONE]\n\n'];
  assert.equal((await run(chat('length'))).finishReason, 'length');
  assert.equal((await run(chat('content_filter'))).finishReason, 'content_filter');
  const claude = (reason) => [
    `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } })}\n\n`,
    `event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: reason } })}\n\n`,
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ];
  assert.equal((await run(claude('max_tokens'), conn('anthropic'))).finishReason, 'length');
  assert.equal((await run(claude('end_turn'), conn('anthropic'))).finishReason, 'stop');
  assert.equal((await run(claude('refusal'), conn('anthropic'))).finishReason, 'content_filter');
  const gemini = (reason) => [`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: reason }] })}\r\n\r\n`];
  assert.equal((await run(gemini('MAX_TOKENS'), conn('gemini'))).finishReason, 'length');
  assert.equal((await run(gemini('STOP'), conn('gemini'))).finishReason, 'stop');
});

test('a callback that throws is the caller\'s error and passes through unchanged', async () => {
  fresh();
  const boom = new Error('UI exploded');
  const err = await failure(ask(conn('openai'), { onToken: () => { throw boom; } }));
  assert.equal(err, boom);
});

// ---------- HTTP failures ----------
test('HTTP failures map to the right code, status and a plain message for every adapter', async () => {
  const cases = [
    ['unauthorized', {}, 'auth', 401],
    ['forbidden', {}, 'forbidden', 403],
    ['rate-limit', {}, 'rate_limit', 429],
    ['quota', {}, 'quota', 429],
    ['server-error', {}, 'server', 500],
  ];
  for (const kind of KINDS) {
    for (const [scenario, opts, code, status] of cases) {
      if (scenario === 'unauthorized' && (kind === 'ollama' || kind === 'lmstudio')) continue;
      fresh(scenario, opts);
      const err = await failure(ask(conn(kind)));
      const label = `${kind}/${scenario}`;
      assert.ok(err instanceof P.ProviderError, label);
      assert.equal(err.code, code, label);
      assert.equal(err.status, status, label);
      assert.ok(err.providerMessage.length > 5, `${label}: the vendor's own message is kept`);
      assert.ok(err.message.length > 40 && /[.!]$/.test(err.message), label);
      assert.ok(!/[{}]|TypeError|ProviderError|\bat \w+ \(|\bundefined\b/.test(err.message), `${label}: plain language: ${err.message}`);
      assert.equal(err.partialText, undefined, label);
      if (scenario === 'rate-limit') {
        assert.equal(err.retryAfter, 7, label);
        assert.match(err.message, /about 7 seconds/, label);
      }
    }
  }
});

test('an unknown model is "not found" with advice that names the model', async () => {
  for (const kind of KINDS) {
    fresh();
    const err = await failure(ask(conn(kind, { model: 'nope-model' })));
    assert.equal(err.code, 'not_found', kind);
    assert.equal(err.status, 404, kind);
    assert.match(err.message, /nope-model/, kind);
    if (kind !== 'azure') assert.match(err.providerMessage, /nope-model/, kind);
  }
  fresh();
  assert.match((await failure(ask(conn('ollama', { model: 'nope-model' })))).message, /ollama pull nope-model/);
  assert.match((await failure(ask(conn('azure', { model: 'nope-model' })))).message, /deployment "nope-model"/);
});

test('the same errors explained for the real hosted services', async () => {
  fresh('unauthorized');
  const hosted = {
    openai: { type: 'openai', baseUrl: 'https://api.openai.com', model: 'gpt-x' },
    anthropic: { type: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-x' },
    gemini: { type: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-x' },
    azure: { type: 'azure-openai', baseUrl: 'https://res.openai.azure.com', model: 'dep' },
    openrouter: { type: 'openrouter', baseUrl: 'https://openrouter.ai/api', model: 'a/b' },
  };
  const want = {
    openai: /^OpenAI did not accept the key\. Check that you pasted the whole key with no spaces/,
    anthropic: /^Claude did not accept the key\./,
    gemini: /^Gemini did not accept the key\./,
    azure: /Azure key only works with the resource it belongs to.*right region/,
    openrouter: /^OpenRouter did not accept the key\./,
  };
  for (const kind of Object.keys(hosted)) {
    const err = await failure(ask(conn(kind)));
    assert.match(P.explainError(err, hosted[kind]), want[kind], kind);
  }
});

test('vendor-specific error shapes are understood: Gemini invalid key, Anthropic organization CORS refusal, credit, context length, relay messages', () => {
  const make = (status, bodyObject, c, headers = {}) => E.fromResponse(status, (h) => headers[h] ?? null, JSON.stringify(bodyObject), c, {});
  const gem = make(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] } }, { type: 'gemini', model: 'g' });
  assert.equal(gem.code, 'auth');
  const zdr = make(401, { type: 'error', error: { type: 'authentication_error', message: 'CORS requests are not allowed for this Organization' } }, { type: 'anthropic', model: 'c' });
  assert.equal(zdr.code, 'forbidden');
  assert.match(zdr.message, /organization does not allow requests from a web page/);
  const credit = make(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } }, { type: 'anthropic', model: 'c' });
  assert.equal(credit.code, 'quota');
  const context = make(400, { error: { message: "This model's maximum context length is 128000 tokens. However, your messages resulted in 130000 tokens.", type: 'invalid_request_error', code: 'context_length_exceeded' } }, { type: 'openai', model: 'gpt-x' });
  assert.equal(context.code, 'bad_request');
  assert.match(context.message, /longer than "gpt-x" can read/);
  assert.equal(make(402, { error: { code: 402, message: 'Insufficient credits. Add more using https://openrouter.ai/credits' } }, { type: 'openrouter', model: 'x/y' }).code, 'quota');
  const gemRate = make(429, { error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details. Please retry in 14.7s.', status: 'RESOURCE_EXHAUSTED' } }, { type: 'gemini', model: 'g' });
  assert.equal(gemRate.code, 'rate_limit');
  assert.match(gemRate.message, /free allowance/);
  const dated = make(429, { error: { message: 'slow down' } }, { type: 'openai', model: 'm' }, { 'retry-after': new Date(Date.now() + 120_000).toUTCString() });
  assert.ok(dated.retryAfter >= 115 && dated.retryAfter <= 125);
  assert.match(dated.message, /about 2 minutes/);
  const azureFilter = make(400, { error: { code: 'content_filter', message: "The response was filtered due to the prompt triggering Azure OpenAI's content management policy." } }, { type: 'azure-openai', baseUrl: 'https://r.openai.azure.com', model: 'd' });
  assert.match(azureFilter.message, /safety filter/);
  const rc = { type: 'openai', model: 'm', relay: { url: 'https://oracle.example/api/ai/relay/p1' } };
  const limited = make(429, { error: { code: 'rate_limited', message: 'Too many AI requests. Wait a minute and try again.' } }, rc);
  assert.equal(limited.code, 'rate_limit');
  assert.equal(limited.message, 'Too many AI requests. Wait a minute and try again.');
  assert.equal(make(404, { error: { code: 'unknown_provider', message: 'That AI provider is not set up on this server.' } }, rc).code, 'not_found');
  const signIn = make(401, { error: { code: 'unauthorized', message: 'Sign in to use this feature. Ask the administrator if you do not have an account.' } }, rc);
  assert.equal(signIn.code, 'auth');
  assert.match(signIn.message, /^Sign in to use this feature/);
  const forwarded = make(401, { error: { message: 'Incorrect API key provided: sk-****abcd', type: 'invalid_request_error', code: 'invalid_api_key' } }, rc);
  assert.equal(forwarded.code, 'auth');
  assert.match(forwarded.message, /Oracle server/);
  assert.ok(!forwarded.providerMessage.includes('sk-****abcd'), 'masked key shapes are hidden too');
});

// ---------- model lists ----------
test('model lists: every vendor shape is read and sorted, and non-chat models are left out', async () => {
  const ids = {
    openai: ['gpt-mock', 'gpt-mock-mini'],
    anthropic: ['claude-mock-haiku', 'claude-mock-opus', 'claude-mock-sonnet'],
    gemini: ['gemini-mock-flash', 'gemini-mock-pro'],
    azure: ['gpt-mock', 'mock-deployment'],
    openrouter: ['mock/chat-model', 'mock/other-model'],
    compat: ['mock-compat-large', 'mock-compat-small'],
    ollama: ['llama-mock:latest', 'qwen-mock:7b'],
    lmstudio: ['lms-mock-7b'],
  };
  for (const kind of KINDS) {
    fresh();
    const list = await P.listModels(conn(kind));
    assert.deepEqual(list.map((m) => m.id), ids[kind], kind);
  }
  fresh();
  assert.deepEqual((await P.listModels(conn('anthropic')))[0], { id: 'claude-mock-haiku', label: 'Claude Mock Haiku' });
  assert.equal(lastRequest().path, '/anthropic/v1/models?limit=1000');
  assert.equal(lastRequest().headers.authorization, `Bearer ${MOCK_KEY}`);
  assert.deepEqual((await P.listModels(conn('gemini')))[0], { id: 'gemini-mock-flash', label: 'Gemini Mock Flash' });
  assert.equal(lastRequest().path, '/gemini/v1beta/models?pageSize=1000');
  assert.equal(lastRequest().headers['x-goog-api-key'], MOCK_KEY);
  assert.equal((await P.listModels(conn('openrouter')))[0].label, 'Mock: Mock Chat Model');
  assert.equal((await P.listModels(conn('azure'))).length, 2);
  assert.equal(lastRequest().path, '/azure/openai/v1/models');
  await P.listModels(conn('azure', { apiVersion: '2024-10-21' }));
  assert.equal(lastRequest().path, '/azure/openai/models?api-version=2024-10-21');
});

test('plain arrays and Together-style lists are tolerated, and paged lists are followed to the end', async () => {
  fresh('models-array');
  assert.deepEqual((await P.listModels(conn('compat'))).map((m) => m.id), ['mock-compat-large', 'mock-compat-small']);
  fresh('models-together');
  assert.deepEqual(await P.listModels(conn('compat')), [
    { id: 'mock-compat-large', label: 'Mock Mock Compat Large' },
    { id: 'mock-compat-small', label: 'Mock Mock Compat Small' },
  ]);
  fresh('models-paged');
  assert.deepEqual((await P.listModels(conn('anthropic'))).map((m) => m.id), ['claude-mock-haiku', 'claude-mock-opus', 'claude-mock-sonnet']);
  assert.equal(mock.requests.length, 2);
  assert.match(mock.requests[1].path, /after_id=claude-mock-haiku/);
  fresh('models-paged');
  assert.deepEqual((await P.listModels(conn('gemini'))).map((m) => m.id), ['gemini-mock-flash', 'gemini-mock-pro']);
  assert.match(mock.requests[1].path, /pageToken=2/);
  let calls = 0;
  const stuck = async () => { calls++; return jsonResponse(200, { data: [{ id: 'a', display_name: 'A' }], has_more: true, last_id: 'a' }); };
  assert.deepEqual(await P.listModels({ type: 'anthropic', model: 'm', apiKey: KEY }, { fetchImpl: stuck }), [{ id: 'a', label: 'A' }]);
  assert.equal(calls, 2, 'a server that ignores the paging cursor (as the relay does) cannot make the list loop');
});

test('listModels reports a missing model list as not found, and unreadable replies as a parse error', async () => {
  fresh('no-models-endpoint');
  const err = await failure(P.listModels(conn('openai')));
  assert.equal(err.code, 'not_found');
  const html = await failure(P.listModels(conn('openai'), { fetchImpl: async () => new Response('<html>Welcome</html>', { status: 200, headers: { 'content-type': 'text/html' } }) }));
  assert.equal(html.code, 'parse');
  assert.match(html.message, /could not read/);
});

// ---------- connection test ----------
test('test() gives short plain-language results', async () => {
  fresh();
  const ok = await P.test(conn('openai'));
  assert.deepEqual({ ok: ok.ok, message: ok.message, model: ok.model }, { ok: true, message: 'Connected. 2 models found.', model: 'gpt-mock' });
  assert.ok(ok.ms >= 0 && ok.ms < 5000);
  assert.equal((await P.test(conn('lmstudio'))).message, 'Connected. 1 model found.');
  const typo = await P.test(conn('openai', { model: 'gpt-typo' }));
  assert.equal(typo.ok, true);
  assert.match(typo.message, /^Connected\. 2 models found\. The model "gpt-typo" is not in the list/);
  assert.equal(typo.model, undefined);
  assert.match((await P.test(conn('azure', { model: 'my-deployment' }))).message, /Azure may list models rather than your deployments/);
  assert.equal((await P.test(conn('ollama', { model: 'llama-mock' }))).model, 'llama-mock', 'an Ollama name without a tag matches name:latest');
  const empty = await P.test(conn('ollama'), { fetchImpl: async () => jsonResponse(200, { object: 'list', data: [] }) });
  assert.match(empty.message, /Ollama has no models yet/);
  fresh('unauthorized');
  const denied = await P.test(conn('openai'));
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'auth');
  assert.match(denied.message, /did not accept the key|asked for a key/);
  const unknown = await P.test({ type: 'mystery' });
  assert.equal(unknown.ok, false);
  assert.match(unknown.message, /type Oracle does not know/);
});

test('test() falls back to a tiny chat when the host has no model list', async () => {
  fresh('no-models-endpoint');
  const res = await P.test(conn('openai'));
  assert.equal(res.ok, true);
  assert.match(res.message, /no model list, but "gpt-mock" answered/);
  assert.equal(res.model, 'gpt-mock');
  assert.deepEqual(mock.requests.map((r) => `${r.method} ${r.path}`), ['GET /openai/v1/models', 'POST /openai/v1/chat/completions']);
  assert.equal(lastRequest().body.messages.at(-1).content, 'Reply with OK');
  const noModel = await P.test(conn('openai', { model: '' }));
  assert.equal(noModel.ok, false);
  assert.equal(noModel.code, 'no_model');
  assert.match(noModel.message, /Type a model name/);
  fresh('no-models-endpoint');
  const wrong = await P.test(conn('openai', { model: 'nope-model' }));
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'not_found');
});

// ---------- network failures: in Node, and as a browser reports them ----------
const browserFetch = (probe = 'fail') => {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    if (init && init.mode === 'no-cors' && probe === 'ok') return new Response(null, { status: 200 });
    throw new TypeError('Failed to fetch');
  };
  impl.calls = calls;
  return impl;
};
const browserRun = async (c, env, probe = 'fail') => {
  const f = browserFetch(probe);
  const err = await failure(P.chat({ apiKey: KEY, model: 'm', ...c }, turn(), { env, fetchImpl: f }));
  return { err, calls: f.calls };
};

const closedPort = () => new Promise((resolve) => {
  const s = http.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

test('outside a browser, failures are described from the real cause', async () => {
  const port = await closedPort();
  const dead = await failure(ask(conn('openai', { baseUrl: `http://127.0.0.1:${port}` })));
  assert.equal(dead.code, 'network');
  assert.equal(dead.message, `Nothing is listening at http://127.0.0.1:${port}. Start the server and try again.`);
  const refused = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:11434'), { code: 'ECONNREFUSED' }) }); };
  const e1 = await failure(P.chat({ type: 'ollama', model: 'llama3' }, turn(), { fetchImpl: refused }));
  assert.equal(e1.message, 'Nothing is listening at http://localhost:11434. Start Ollama and try again.');
  const dns = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); };
  const e2 = await failure(P.chat({ type: 'openai-compatible', baseUrl: 'https://api.typo.example/v1', model: 'm' }, turn(), { fetchImpl: dns }));
  assert.equal(e2.message, 'The address api.typo.example could not be found. Check the spelling and your internet connection.');
  const e3 = await failure(P.chat({ type: 'openai', model: 'm' }, turn(), { fetchImpl: async () => { throw new TypeError('fetch failed'); } }));
  assert.match(e3.message, /^This computer could not reach api\.openai\.com\./);
});

test('browsers: mixed content, CORS refusal (the server answers a no-cors probe), plain network failure, Safari and file pages', async () => {
  let r = await browserRun({ type: 'openai-compatible', baseUrl: 'http://models.example.test/v1' }, BROWSER);
  assert.equal(r.err.code, 'mixed_content');
  assert.match(r.err.message, /This page is on https, but models\.example\.test is plain http, and browsers block that\. Use an https address/);
  assert.equal(r.calls.length, 1, 'no probe is needed when the browser must have blocked it');
  r = await browserRun({ type: 'ollama' }, BROWSER, 'ok');
  assert.equal(r.err.code, 'cors');
  assert.match(r.err.message, /^Ollama is running at http:\/\/localhost:11434 but is refusing requests from this page\. Set OLLAMA_ORIGINS to https:\/\/oracle\.example, then restart Ollama\./);
  r = await browserRun({ type: 'ollama' }, BROWSER, 'fail');
  assert.equal(r.err.code, 'network');
  assert.match(r.err.message, /^Could not reach Ollama at http:\/\/localhost:11434\. Check that it is running\./);
  assert.match(r.err.message, /OLLAMA_ORIGINS to https:\/\/oracle\.example/);
  assert.match(r.err.message, /Chrome may also ask whether this site can connect to other apps on this computer\. Choose Allow/);
  r = await browserRun({ type: 'ollama' }, FILEPAGE, 'ok');
  assert.match(r.err.message, /OLLAMA_ORIGINS to null \(the value browsers use for pages opened from a file\)/);
  r = await browserRun({ type: 'lmstudio' }, BROWSER, 'ok');
  assert.match(r.err.message, /LM Studio is running at http:\/\/localhost:1234 but is refusing requests/);
  assert.match(r.err.message, /"Enable CORS".*lms server start --cors/);
  r = await browserRun({ type: 'openai-compatible', baseUrl: 'http://127.0.0.1:9931/v1' }, BROWSER, 'ok');
  assert.match(r.err.message, /^The server is running at http:\/\/127\.0\.0\.1:9931\/v1 but is refusing/);
  assert.match(r.err.message, /llama\.cpp, start it with --cors-origins including https:\/\/oracle\.example/);
  r = await browserRun({ type: 'ollama' }, SAFARI, 'ok');
  assert.equal(r.err.code, 'mixed_content');
  assert.match(r.err.message, /^Safari does not let a page on https reach http:\/\/localhost or other plain-http addresses, so Ollama cannot be used from here\. Open the Oracle in Chrome, Edge or Firefox/);
  assert.equal(r.calls.length, 1);
  r = await browserRun({ type: 'openai', baseUrl: 'https://api.openai.com' }, BROWSER, 'ok');
  assert.equal(r.err.code, 'cors');
  assert.match(r.err.message, /OpenAI is reachable but does not allow requests from this web page \(a browser safety rule called CORS\)\. If this Oracle has a server connection for it, use that instead/);
  r = await browserRun({ type: 'openai', baseUrl: 'https://api.openai.com' }, BROWSER, 'fail');
  assert.equal(r.err.code, 'network');
  assert.match(r.err.message, /^This browser could not reach api\.openai\.com\. Check your internet connection\. A VPN, firewall, ad blocker/);
});

test('browser requests omit credentials and never follow redirects; loopback access is requested only when needed; the probe is a bare no-cors GET', async () => {
  let r = await browserRun({ type: 'ollama', apiKey: LEAK_KEY }, BROWSER, 'ok');
  assert.equal(r.calls.length, 2);
  const [main, probe] = r.calls;
  assert.equal(main.init.targetAddressSpace, 'loopback');
  assert.deepEqual([main.init.credentials, main.init.redirect, main.init.cache], ['omit', 'manual', 'no-store']);
  assert.equal(probe.url, 'http://localhost:11434/');
  assert.deepEqual({ method: probe.init.method, mode: probe.init.mode, credentials: probe.init.credentials, headers: probe.init.headers }, { method: 'GET', mode: 'no-cors', credentials: 'omit', headers: undefined });
  assert.ok(!('redirect' in probe.init), 'Chromium rejects no-cors together with redirect:manual (found with a real browser)');
  assert.ok(!JSON.stringify(probe).includes(LEAK_KEY), 'the probe never carries the key');
  r = await browserRun({ type: 'openai', baseUrl: 'https://api.openai.com' }, BROWSER, 'ok');
  assert.ok(!('targetAddressSpace' in r.calls[0].init));
  r = await browserRun({ type: 'ollama' }, { ...BROWSER, browser: false }, 'ok');
  assert.ok(!('targetAddressSpace' in r.calls[0].init));
  assert.equal(r.calls.length, 1, 'outside a browser there is no probe');
  const f = browserFetch('ok');
  const err = await failure(P.chat({ type: 'openai', model: 'm', relay: { url: 'https://oracle.example/api/ai/relay/o', headers: {} } }, turn(), { env: BROWSER, fetchImpl: f }));
  assert.equal(err.code, 'network');
  assert.match(err.message, /could not reach the Oracle server/);
  assert.equal(f.calls.length, 1, 'through the Oracle server there is no CORS question');
  assert.equal(f.calls[0].init.credentials, 'same-origin');
});

// ---------- wording ----------
test('explainError: wording for each situation is specific and actionable', () => {
  const hosted = { type: 'openai', baseUrl: 'https://api.openai.com', model: 'gpt-x' };
  const azure = { type: 'azure-openai', baseUrl: 'https://r.openai.azure.com', model: 'gpt-4o' };
  const say = (code, c = hosted, extra = {}) => P.explainError(new P.ProviderError(code, 'x', extra), c);
  assert.match(say('auth'), /^OpenAI did not accept the key\./);
  assert.match(say('auth', azure), /Azure key only works with the resource it belongs to/);
  assert.match(say('auth', { type: 'lmstudio', model: 'q' }), /turn off Require Authentication/);
  assert.match(say('auth', { type: 'ollama', model: 'q' }), /clear the key box if it needs none/);
  assert.match(say('forbidden', azure), /Cognitive Services OpenAI User/);
  assert.match(say('forbidden', hosted, { providerMessage: 'Country, region, or territory not supported' }), /not available in your country or region/);
  assert.match(say('forbidden'), /may not be allowed to use "gpt-x"/);
  assert.match(say('forbidden', { type: 'ollama', model: 'm' }), /^Ollama is running at http:\/\/localhost:11434 but is refusing requests from this page\. Set OLLAMA_ORIGINS to the address of this page/, 'an Ollama 403 means this page is not in OLLAMA_ORIGINS');
  assert.match(say('quota', { type: 'ollama', model: 'm' }), /reached a usage limit/);
  assert.doesNotMatch(say('parse'), /OpenAI-compatible/);
  assert.match(say('parse', { type: 'openai-compatible', baseUrl: 'https://h.example/v1', model: 'm' }), /usually ends with \/v1/);
  assert.match(say('not_found', { type: 'ollama', model: 'llama3' }), /ollama pull llama3/);
  assert.match(say('not_found', { type: 'lmstudio', model: 'qwen' }), /Load a model in LM Studio/);
  assert.match(say('not_found', azure), /deployment "gpt-4o"/);
  assert.match(say('not_found', { type: 'openai-compatible', baseUrl: 'https://api.groq.com/openai/v1', model: 'm' }), /api\.groq\.com does not know "m".*version part, for example \/v1/);
  assert.match(say('rate_limit', hosted, { retryAfter: 45 }), /Wait about 45 seconds and try again/);
  assert.match(say('rate_limit', hosted, { retryAfter: 600 }), /Wait about 10 minutes/);
  assert.match(say('rate_limit', hosted, { retryAfter: 7200 }), /Wait about 2 hours/);
  assert.match(say('rate_limit'), /Wait a minute and try again/);
  assert.match(say('quota'), /run out of credit or reached its spending limit/);
  assert.match(say('server', hosted, { status: 503 }), /\(error 503\)/);
  assert.match(say('server', hosted, { status: 529 }), /very busy/);
  assert.match(say('server', { type: 'ollama', model: 'm' }, { status: 500, providerMessage: 'model requires more system memory' }), /short of memory/);
  assert.match(say('bad_request', hosted, { providerMessage: 'Unsupported value: temperature does not support 0.2 with this model.' }), /does not accept the temperature setting/);
  assert.match(say('bad_request', hosted, { providerMessage: 'Something odd' }), /could not process this request \(it said: "Something odd"\)/);
  assert.match(say('mixed_content', { type: 'openai-compatible', baseUrl: 'http://models.example.test/v1', model: 'm' }), /Use an https address/);
  assert.equal(say('aborted'), 'Stopped before the answer finished.');
  assert.match(say('no_model'), /^Pick a model first\./);
  assert.match(say('parse'), /could not read/);
  assert.match(say('network', hosted, { detail: { timedOut: true, seconds: 20 } }), /did not answer within 20 seconds/);
  assert.match(say('auth', hosted, { partialText: 'abc' }), /The part of the answer that already arrived is kept\.$/);
  assert.match(say('network', { type: 'openai', model: 'm', relay: { url: 'x' } }), /could not reach the Oracle server/);
});

test('explainError understands plain errors from the rest of the app and from fetch', () => {
  assert.equal(P.explainError(Object.assign(new Error('No key is saved for this connection. Enter it again.'), { code: 'missing_key' })), 'No key is saved for this connection. Enter it again.');
  assert.match(P.explainError(new Error('boom')), /^Something went wrong: boom Try again/);
  assert.match(P.explainError(Object.assign(new Error('x'), { name: 'AbortError' })), /^Stopped/);
  assert.match(P.explainError(new TypeError('Failed to fetch'), { type: 'openai', model: 'm' }), /could not reach api\.openai\.com/);
  assert.match(P.explainError('just a string'), /^Something went wrong: just a string/);
  assert.match(P.explainError(undefined), /^Something went wrong\./);
});

// ---------- the key never leaks ----------
test('no provider source file logs, evaluates code or writes to the console streams', () => {
  for (const f of ['pgx-sse', 'pgx-providers', 'pgx-providers-data', 'pgx-providers-errors', 'pgx-providers-explain', 'pgx-providers-wire', 'pgx-providers-read']) {
    const src = fs.readFileSync(path.join(aiDir, `${f}.js`), 'utf8');
    assert.ok(!/\bconsole\b|process\.std(out|err)|\beval\s*\(|new Function/.test(src), f);
  }
});

const LEAK_SCENARIOS = [
  ['unauthorized', {}], ['forbidden', {}], ['rate-limit', {}], ['quota', {}], ['server-error', {}],
  ['echo-key', { status: 401 }], ['echo-key', { status: 403 }], ['echo-key', { status: 429 }], ['echo-key', { status: 500 }], ['echo-key', { status: 400 }],
  ['error-mid-stream', {}], ['bad-json-chunk', {}], ['drop-mid-stream', {}],
];

test('the key never appears in an error message, error object, stack, URL or console output (every adapter, every failure)', async () => {
  const logged = [];
  const saved = {};
  for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace']) { saved[m] = console[m]; console[m] = (...a) => logged.push([m, ...a]); }
  try {
    for (const kind of KINDS) {
      for (const [name, opts] of LEAK_SCENARIOS) {
        if (name === 'unauthorized' && (kind === 'ollama' || kind === 'lmstudio')) continue;
        fresh(name, { ...opts, acceptKey: LEAK_KEY });
        const label = `${kind}/${name}${opts.status ? `/${opts.status}` : ''}`;
        const err = await failure(ask(conn(kind, { apiKey: LEAK_KEY, model: 'gpt-x' })));
        const blob = everything(err);
        assert.ok(err instanceof P.ProviderError, label);
        assert.ok(!blob.includes(LEAK_KEY) && !blob.includes('LEAKCHECK'), `${label}: the key is in the error`);
        assert.ok(!/Bearer\s+sk-/i.test(blob), label);
        assert.ok(!('cause' in err), `${label}: no raw cause is attached`);
        for (const r of mock.requests) assert.ok(!r.path.includes('LEAKCHECK'), `${label}: the key is in the URL`);
        if (name === 'echo-key') assert.match(err.providerMessage, /\[key hidden\]/, `${label}: the echoed key was scrubbed`);
      }
    }
  } finally {
    for (const m of Object.keys(saved)) console[m] = saved[m];
  }
  assert.deepEqual(logged, [], 'nothing was logged');
});

test('the key does not leak from model lists and connection tests either', async () => {
  for (const kind of KINDS) {
    fresh('echo-key', { status: 401 });
    const c = conn(kind, { apiKey: LEAK_KEY });
    const err = await failure(P.listModels(c));
    assert.ok(!everything(err).includes(LEAK_KEY), kind);
    const res = await P.test(c);
    assert.equal(res.ok, false, kind);
    assert.ok(!JSON.stringify(res).includes(LEAK_KEY), kind);
    for (const r of mock.requests) assert.ok(!r.path.includes('LEAKCHECK'), kind);
  }
});

test('network failures and hostile fetch implementations cannot smuggle the key into errors', async () => {
  const dead = await failure(ask(conn('openai', { baseUrl: `http://127.0.0.1:${await closedPort()}`, apiKey: LEAK_KEY })));
  assert.equal(dead.code, 'network');
  assert.ok(!everything(dead).includes(LEAK_KEY));
  const leaky = async () => { throw Object.assign(new TypeError(`Headers.append: "Bearer ${LEAK_KEY}" is an invalid header value.`), { cause: { code: 'ERR_INVALID_CHAR', message: LEAK_KEY } }); };
  const viaFetch = await failure(P.chat(conn('openai', { apiKey: LEAK_KEY }), turn(), { fetchImpl: leaky }));
  assert.equal(viaFetch.code, 'network');
  assert.ok(!everything(viaFetch).includes(LEAK_KEY), 'the original message and cause are dropped, not wrapped');
  const viaString = await failure(P.chat(conn('openai', { apiKey: LEAK_KEY }), turn(), { fetchImpl: async () => { throw LEAK_KEY; } }));
  assert.ok(!everything(viaString).includes(LEAK_KEY));
  const said = P.explainError(new Error(`something about ${LEAK_KEY} broke`), { type: 'openai', apiKey: LEAK_KEY });
  assert.ok(!said.includes(LEAK_KEY));
  assert.match(said, /\[key hidden\]/);
  assert.ok(!P.explainError(new Error('bad header "Bearer sk-abc123456789XYZ"')).includes('sk-abc123456789XYZ'), 'common key shapes are hidden even when the key is not given');
  assert.ok(!P.explainError(new Error('key AIzaSyA1234567890abcdefghijklmnop failed')).includes('AIzaSyA1234567890abcdefghijklmnop'));
});

test('the key never goes into a URL: chat, model lists, relay mode, every adapter', () => {
  for (const kind of KINDS) {
    for (const k of ['chat', 'models']) {
      const direct = P.buildRequest(conn(kind, { apiKey: LEAK_KEY }), turn(), { kind: k });
      const relayed = P.buildRequest(conn(kind, { apiKey: LEAK_KEY, relay: RELAY }), turn(), { kind: k });
      for (const r of [direct, relayed]) assert.ok(!r.url.includes('LEAKCHECK') && !/[?&](key|api[-_]?key|token)=/i.test(r.url), `${kind}/${k}: ${r.url}`);
      assert.ok(!JSON.stringify(relayed).includes('LEAKCHECK'), `${kind}/${k}: relay requests carry no key at all`);
    }
  }
});

test('redirects are never followed, so a key header cannot be forwarded to another host', async () => {
  const hits = [];
  const target = http.createServer((req, res) => { hits.push(req.headers); res.end('{}'); });
  await new Promise((resolve) => target.listen(0, '127.0.0.1', resolve));
  const hop = http.createServer((req, res) => {
    res.writeHead(307, { location: `http://127.0.0.1:${target.address().port}/stolen` });
    res.end();
  });
  await new Promise((resolve) => hop.listen(0, '127.0.0.1', resolve));
  try {
    const baseUrl = `http://127.0.0.1:${hop.address().port}`;
    for (const kind of ['openai', 'anthropic', 'gemini', 'azure']) {
      const err = await failure(ask(conn(kind, { baseUrl, apiKey: LEAK_KEY })));
      assert.equal(err.code, 'bad_request', kind);
      assert.match(err.message, /answered with a redirect/, kind);
      assert.ok(!everything(err).includes(LEAK_KEY), kind);
    }
    assert.equal((await failure(P.listModels(conn('gemini', { baseUrl, apiKey: LEAK_KEY })))).code, 'bad_request');
    assert.deepEqual(hits, [], 'the redirect target never received a request');
  } finally {
    await Promise.all([closeServer(target), closeServer(hop)]);
  }
});

// ---------- through the real relay handler (server/lib/relay.mjs) ----------
async function startRelay(records) {
  let allow = true;
  const providers = { resolve: async (id) => (records[id] ? { ...records[id], enabled: true } : null) };
  const relay = createRelay({ providers, config: {}, limiter: () => allow, log: {}, audit: () => {} });
  const server = http.createServer(async (req, res) => {
    const m = /^\/api\/ai\/relay\/([^/]+)\/(.*)$/.exec(new URL(req.url, 'http://x').pathname);
    try {
      await relay({ req, res, params: { provider: m && m[1], '*': m ? m[2] : '' }, auth: { user: { id: 'u1' } } });
    } catch (e) {
      sendError(res, e);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, setAllow(v) { allow = v; }, close: () => closeServer(server) };
}

const relayRecords = () => ({
  o: { id: 'o', type: 'openai', baseUrl: `${mock.url}/openai`, key: MOCK_KEY },
  a: { id: 'a', type: 'anthropic', baseUrl: `${mock.url}/anthropic`, key: MOCK_KEY },
  g: { id: 'g', type: 'gemini', baseUrl: `${mock.url}/gemini`, key: MOCK_KEY },
  z: { id: 'z', type: 'azure-openai', baseUrl: `${mock.url}/azure`, key: MOCK_KEY },
  zl: { id: 'zl', type: 'azure-openai', baseUrl: `${mock.url}/azure`, key: MOCK_KEY, apiVersion: '2024-10-21' },
  r: { id: 'r', type: 'openrouter', baseUrl: `${mock.url}/openrouter`, key: MOCK_KEY },
  c: { id: 'c', type: 'openai-compatible', baseUrl: `${mock.url}/compat/v1`, key: MOCK_KEY },
  ol: { id: 'ol', type: 'ollama', baseUrl: `${mock.url}/ollama`, key: '' },
  l: { id: 'l', type: 'lmstudio', baseUrl: `${mock.url}/lmstudio`, key: '' },
});

test('through the real relay handler: the server adds the key and the provider headers, this module sends neither', async () => {
  const relay = await startRelay(relayRecords());
  try {
    const cases = [['o', 'openai'], ['a', 'anthropic'], ['g', 'gemini'], ['z', 'azure'], ['zl', 'azure'], ['r', 'openrouter'], ['c', 'compat'], ['ol', 'ollama'], ['l', 'lmstudio']];
    for (const [id, kind] of cases) {
      fresh();
      const sent = [];
      const spy = (url, init) => { sent.push({ url, init }); return fetch(url, init); };
      const c = {
        ...conn(kind, id === 'zl' ? { apiVersion: '2024-10-21' } : {}),
        apiKey: undefined,
        baseUrl: undefined,
        relay: { url: `${relay.url}/api/ai/relay/${id}`, headers: { 'x-oracle-client': '1' } },
      };
      const pieces = [];
      const r = await P.chat(c, turn(), { onToken: (t) => pieces.push(t), fetchImpl: spy });
      assert.equal(r.text, MOCK_REPLY, id);
      assert.ok(pieces.length > 5, id);
      assert.deepEqual(Object.keys(sent[0].init.headers).sort(), ['accept', 'content-type', 'x-oracle-client'], id);
      assert.equal(sent[0].init.credentials, 'same-origin', id);
      const up = lastRequest();
      const keyed = { o: up.headers.authorization, a: up.headers.authorization, g: up.headers['x-goog-api-key'], z: up.headers['api-key'], zl: up.headers['api-key'], r: up.headers.authorization, c: up.headers.authorization };
      if (id in keyed) assert.ok([MOCK_KEY, `Bearer ${MOCK_KEY}`].includes(keyed[id]), `${id}: the relay added the key`);
      assert.ok(!up.path.includes(MOCK_KEY), id);
      if (id === 'a') {
        assert.equal(up.headers['anthropic-version'], '2026-10-21');
        assert.ok(!('anthropic-dangerous-direct-browser-access' in up.headers));
        assert.equal(up.headers.origin, undefined);
      }
      if (id === 'zl') assert.equal(up.path, '/azure/openai/deployments/mock-deployment/chat/completions?api-version=2024-10-21');
      assert.ok((await P.listModels(c, { fetchImpl: spy })).length >= 1, `${id}: model list`);
    }
  } finally {
    await relay.close();
  }
});

test('the relay\'s own errors and the provider\'s forwarded errors are both explained plainly', async () => {
  const relay = await startRelay(relayRecords());
  try {
    const via = (id, extra = {}) => ({ type: 'openai', model: 'gpt-mock', relay: { url: `${relay.url}/api/ai/relay/${id}`, headers: { 'x-oracle-client': '1' } }, ...extra });
    fresh();
    const unknown = await failure(P.chat(via('nope'), turn()));
    assert.equal(unknown.code, 'not_found');
    assert.equal(unknown.message, 'That AI provider is not set up on this server.');
    relay.setAllow(false);
    const limited = await failure(P.chat(via('o'), turn()));
    assert.equal(limited.code, 'rate_limit');
    assert.equal(limited.message, 'Too many AI requests. Wait a minute and try again.');
    relay.setAllow(true);
    const blockedRes = await fetch(`${relay.url}/api/ai/relay/c/files`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-oracle-client': '1' }, body: '{}' });
    assert.equal(blockedRes.status, 400);
    const blocked = (await blockedRes.json()).error;
    assert.equal(blocked.code, 'path_not_allowed');
    assert.equal(blocked.message, 'That API path is not allowed through the relay.');
    fresh('rate-limit');
    const forwarded = await failure(P.chat(via('o'), turn()));
    assert.equal(forwarded.code, 'rate_limit');
    assert.equal(forwarded.retryAfter, 7, 'Retry-After passes through the relay');
    fresh('unauthorized');
    const rejected = await failure(P.chat(via('o'), turn()));
    assert.equal(rejected.code, 'auth');
    assert.match(rejected.message, /The Oracle server was not let in/);
    const down = await failure(P.chat(via('o', { relay: { url: `http://127.0.0.1:${await closedPort()}/api/ai/relay/o`, headers: {} } }), turn()));
    assert.equal(down.code, 'network');
    assert.match(down.message, /could not reach the Oracle server/);
  } finally {
    await relay.close();
  }
});

// ---------- the mock server itself ----------
test('mock server: stable exports, and it prints nothing when started from another process', () => {
  for (const k of ['url', 'port', 'requests', 'setScenario', 'close']) assert.ok(k in mock, k);
  assert.match(mock.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(mock.port, Number(new URL(mock.url).port));
  const script = `import { startMockProviders } from ${JSON.stringify(new URL('./helpers/mock-providers.mjs', import.meta.url).href)};
const m = await startMockProviders({ port: 0 });
const r = await fetch(m.url + '/openai/v1/models', { headers: { authorization: 'Bearer test-key' } });
await r.text();
await m.close();`;
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.equal(out.stdout, '');
  assert.equal(out.stderr, '');
});

test('mock server answers CORS preflights the way the facts say, without recording them as requests', async () => {
  fresh();
  const asked = 'authorization,content-type,x-goog-api-key,anthropic-version,anthropic-dangerous-direct-browser-access,api-key,http-referer,x-title,x-oracle-client';
  const pre = await fetch(`${mock.url}/openai/v1/chat/completions`, { method: 'OPTIONS', headers: { origin: 'https://oracle.example', 'access-control-request-method': 'POST', 'access-control-request-headers': asked } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  assert.equal(pre.headers.get('access-control-allow-headers'), asked);
  assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  const plain = await fetch(`${mock.url}/gemini/v1beta/models`, { method: 'OPTIONS' });
  const allow = plain.headers.get('access-control-allow-headers');
  for (const h of ['authorization', 'content-type', 'x-goog-api-key', 'api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access', 'http-referer', 'x-title']) assert.ok(allow.includes(h), h);
  const refused = await fetch(`${mock.url}/anthropic/v1/messages`, { method: 'OPTIONS', headers: { 'access-control-request-headers': 'authorization,content-type' } });
  assert.equal(refused.status, 400);
  assert.equal(refused.headers.get('access-control-allow-origin'), null);
  const accepted = await fetch(`${mock.url}/anthropic/v1/messages`, { method: 'OPTIONS', headers: { 'access-control-request-headers': 'authorization,anthropic-version,anthropic-dangerous-direct-browser-access,content-type' } });
  assert.equal(accepted.status, 204);
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.preflights.length, 4);
  const pna = await fetch(`${mock.url}/openai/v1/models`, { method: 'OPTIONS', headers: { 'access-control-request-private-network': 'true', 'access-control-request-method': 'GET' } });
  assert.equal(pna.headers.get('access-control-allow-private-network'), 'true');
  const real = await fetch(`${mock.url}/openai/v1/models`, { headers: { authorization: `Bearer ${MOCK_KEY}` } });
  assert.match(real.headers.get('access-control-expose-headers'), /retry-after/);
  await real.text();
});

test('mock server checks what the facts say each vendor checks, and scenarios can be limited to some providers', async () => {
  fresh();
  const post = (p, payload, headers = {}) => fetch(`${mock.url}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${MOCK_KEY}`, ...headers }, body: JSON.stringify(payload) });
  const v = { 'anthropic-version': '2026-10-21' };
  const msg = { model: 'claude-mock', max_tokens: 5, stream: true, messages: [{ role: 'user', content: 'hi' }] };
  assert.equal((await post('/anthropic/v1/messages', { ...msg, temperature: 0 }, v)).status, 400, 'temperature is refused');
  assert.equal((await post('/anthropic/v1/messages', msg)).status, 400, 'the version header is required');
  assert.equal((await post('/anthropic/v1/messages', { ...msg, max_tokens: undefined }, v)).status, 400, 'max_tokens is required');
  assert.equal((await post('/anthropic/v1/messages', msg, { ...v, origin: 'https://x.example' })).status, 400, 'an Origin without the opt-in header');
  const ok = await post('/anthropic/v1/messages', msg, { ...v, origin: 'https://x.example', 'anthropic-dangerous-direct-browser-access': 'true' });
  assert.equal(ok.status, 200);
  await ok.text();
  assert.equal((await post('/anthropic/v1/messages', msg, { ...v, 'x-api-key': MOCK_KEY })).status, 400, 'both key headers at once');
  const chatBody = { model: 'gpt-mock', stream: true, messages: [{ role: 'user', content: 'hi' }] };
  assert.equal((await post('/openai/v1/chat/completions', { ...chatBody, max_tokens: 5 })).status, 400);
  assert.equal((await post('/compat/v1/chat/completions', { ...chatBody, max_completion_tokens: 5 })).status, 400);
  const gem = '/gemini/v1beta/models/gemini-mock:streamGenerateContent?alt=sse';
  assert.equal((await post(gem, { contents: [{ role: 'assistant', parts: [{ text: 'x' }] }] }, { 'x-goog-api-key': MOCK_KEY })).status, 400);
  assert.equal((await post(gem, { contents: [{ role: 'user', parts: [{ text: 'x' }] }] })).status, 401, 'Gemini wants x-goog-api-key');
  assert.throws(() => mock.setScenario('typo'), /Unknown mock scenario/);
  fresh('server-error', { only: 'anthropic' });
  assert.equal((await failure(ask(conn('anthropic')))).code, 'server');
  assert.equal((await ask(conn('openai'))).text, MOCK_REPLY);
  fresh('normal', { reply: 'สวัสดี' });
  assert.equal((await ask(conn('openai'))).text, 'สวัสดี');
});

test('mock server: a bare /v1 path is OpenAI, for the UI sandbox that advertises "OpenAI /v1"', async () => {
  fresh();
  const r = await P.chat({ type: 'openai', baseUrl: mock.url, model: 'gpt-mock', apiKey: MOCK_KEY }, turn(), {});
  assert.equal(r.text, MOCK_REPLY);
  assert.equal(lastRequest().path, '/v1/chat/completions');
  assert.equal((await P.listModels({ type: 'openai', baseUrl: `${mock.url}/v1`, apiKey: MOCK_KEY })).length, 2);
});

// ---------- loading in a page ----------
const PARTS = ['sse', 'providers-data', 'providers-errors', 'providers-explain', 'providers-wire', 'providers-read', 'providers'];

// A bare context with no `module` or `require`, like a page that loads classic <script> tags.
function loadAsClassicScripts(parts) {
  const page = { TextDecoder, TextEncoder, URL, AbortController, DOMException, Response, ReadableStream, setTimeout, clearTimeout, performance, fetch: (url, init) => fetch(url, init) };
  page.self = page;
  vm.createContext(page);
  for (const name of parts) vm.runInContext(fs.readFileSync(path.join(aiDir, `pgx-${name}.js`), 'utf8'), page, { filename: `pgx-${name}.js` });
  return page;
}

test('the parts load as classic scripts in the documented order and register PGX.*, and a missing part is reported clearly', async () => {
  const page = loadAsClassicScripts(PARTS);
  assert.deepEqual(Object.keys(page.PGX).sort(), ['providers', 'providers-data', 'providers-errors', 'providers-explain', 'providers-read', 'providers-wire', 'sse']);
  assert.deepEqual(Object.keys(page.PGX.providers).sort(), ['PRESETS', 'ProviderError', 'TYPES', 'buildRequest', 'chat', 'explainError', 'listModels', 'test']);
  fresh();
  assert.equal((await page.PGX.providers.chat(conn('anthropic'), turn(), {})).text, MOCK_REPLY);
  assert.equal((await page.PGX.providers.listModels(conn('gemini'))).length, 2);
  assert.throws(() => loadAsClassicScripts(['providers']), /PGX\.sse must be loaded before this module/);
  assert.throws(() => loadAsClassicScripts(['sse', 'providers-data', 'providers-errors', 'providers']), /PGX\.providers-explain must be loaded before this module/);
});

test('a stream that is mislabelled as JSON is still read as a stream', async () => {
  const frames = `data: ${JSON.stringify({ choices: [{ delta: { content: 'Xin chào' } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: { content: ' สวัสดี' }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`;
  const r = await P.chat(conn('openai'), turn(), { fetchImpl: async () => new Response(frames, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }) });
  assert.equal(r.text, 'Xin chào สวัสดี');
  assert.equal(r.finishReason, 'stop');
});

test('type names that exist on every object are not connection types', async () => {
  for (const type of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    let err = null;
    try { P.buildRequest({ type, model: 'm' }, req1); } catch (e) { err = e; }
    assert.equal(err && err.code, 'bad_request', type);
    assert.match(err.message, /type Oracle does not know/, type);
    assert.equal((await P.test({ type, model: 'm' })).ok, false, type);
  }
});
