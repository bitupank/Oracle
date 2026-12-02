// Starts the real Oracle server on a random port with a temp data folder, for integration tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { uiDist } from './ui-dist.mjs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../server/lib/config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const UI_DIST = uiDist();
export const REAL_DIST = path.join(ROOT, 'dist');

const silent = { info() {}, warn() {}, error() {}, audit() {}, tail: () => [] };

export async function startOracle({ env = {}, dist = UI_DIST, logger } = {}) {
  const { createApp } = await import('../../server/app.mjs');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-test-'));
  const config = loadConfig({ root: ROOT, env: { ORACLE_DATA_DIR: dataDir, ORACLE_DIST: dist, ORACLE_PORT: '0', ORACLE_SCHEDULER: '0', ORACLE_LOCAL_ADMIN: '1', ORACLE_ENV_FILE: path.join(dataDir, 'none.env'), ...env }, argv: [] });
  const app = await createApp(config, { logger: logger || silent });
  const addr = await app.start();
  const base = `http://127.0.0.1:${addr.port}${config.basePath}`;
  return {
    app, config, dataDir, base, port: addr.port,
    async stop() {
      await app.stop();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

// fetch with the headers a same-origin page would send (custom header for changes)
export function client(base, { token, cookie, headers = {} } = {}) {
  return async function call(method, p, body, extra = {}) {
    const h = { 'x-oracle-client': '1', ...headers, ...extra.headers };
    if (token) h.authorization = `Bearer ${token}`;
    if (cookie) h.cookie = cookie;
    let payload;
    if (body !== undefined && body !== null) {
      if (Buffer.isBuffer(body) || body instanceof Uint8Array) payload = body;
      else { h['content-type'] = h['content-type'] || 'application/json'; payload = JSON.stringify(body); }
    }
    const res = await fetch(base + p, { method, headers: h, body: payload, redirect: 'manual' });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, headers: res.headers, text, json };
  };
}

// A tiny web server whose pages tests can change while it runs.
export async function startPages() {
  const pages = new Map();
  const hits = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    hits.push({ path: u.pathname, headers: req.headers });
    const p = pages.get(u.pathname);
    if (!p) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('missing'); }
    const spec = typeof p === 'function' ? p(req) : p;
    if (spec.requireAuth && req.headers.authorization !== spec.requireAuth) { res.writeHead(401, { 'content-type': 'text/plain' }); return res.end('login'); }
    const etag = spec.etag;
    if (etag && req.headers['if-none-match'] === etag) { res.writeHead(304, { etag }); return res.end(); }
    res.writeHead(spec.status || 200, { 'content-type': spec.type || 'text/html; charset=utf-8', ...(etag ? { etag } : {}) });
    res.end(spec.body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return { url: (p) => `http://127.0.0.1:${port}${p}`, set: (p, spec) => pages.set(p, spec), hits, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}

// A fake OpenAI-style server: checks the key, streams a short answer.
export async function startFakeOpenAI({ key = 'srv-key' } = {}) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString('utf8');
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });
    if (req.headers.authorization !== `Bearer ${key}`) { res.writeHead(401, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'Incorrect API key provided' } })); }
    if (req.url.startsWith('/v1/models')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'fake-model' }] })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const w of ['Hello', ' ', 'สวัสดี']) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`); await new Promise((r) => setTimeout(r, 5)); }
    res.end('data: [DONE]\n\n');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}
