// Builds the Oracle server: wires modules together and returns a request handler plus start/stop.
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { HttpError, Router, connectionGuard, externalOrigin, hostAllowed, readJson, rateLimiter, sameSiteOk, sendError, sendJson, sendRedirect } from './lib/http.mjs';
import { createStore } from './lib/store.mjs';
import { createLogger } from './lib/log.mjs';
import { createStatic, securityHeaders } from './lib/static.mjs';
import { createOracleSearch } from './lib/search.mjs';
import { createKnowledge } from './lib/knowledge.mjs';
import { createProviders, createRelay, PROVIDER_TYPES } from './lib/relay.mjs';
import { createMcp } from './lib/mcp.mjs';
import { createScheduler } from './lib/scheduler.mjs';
import { createPdfMaker } from './lib/pdf.mjs';
import { createSecretBox } from './lib/secrets.mjs';
import { createSessions } from './lib/session.mjs';
import { createOidc } from './lib/oidc.mjs';
import { createTokenStore } from './lib/tokens.mjs';
import { createAuth, buildAuthRoutes } from './lib/auth.mjs';
import { fetchResource } from './lib/fetcher.mjs';
import { createSafeExtract } from './lib/extract-safe.mjs';
import { registerRoutes } from './routes.mjs';

const require = createRequire(import.meta.url);
const VERSION = '1.0.0';

const isLoopbackAddress = (a) => { const s = String(a || '').replace(/^::ffff:/, ''); return s === '::1' || s.startsWith('127.'); };
// The container health probe runs on this computer and names no particular host or base path, so it is answered before those checks.
const isLocalProbe = (req) => req.method === 'GET' && /^\/api\/health\/?(\?.*)?$/.test(req.url || '') && isLoopbackAddress(req.socket && req.socket.remoteAddress) && req.headers['x-forwarded-for'] === undefined;

export async function createApp(config, { logger } = {}) {
  const log = logger || createLogger({ dir: config.dataDir, quiet: config.quiet });
  const store = createStore(config.dataDir);
  const loadPgx = () => {
    const base = path.join(config.root, 'src/assets/js/ai');
    return { extract: require(path.join(base, 'pgx-extract.js')), chunk: require(path.join(base, 'pgx-chunk.js')), report: require(path.join(base, 'pgx-report.js')), text: require(path.join(base, 'pgx-text.js')) };
  };
  const PGX = loadPgx();

  const secretBox = createSecretBox({ key: config.secretKey, keyFile: path.join(config.dataDir, 'secret.key') });
  const sessions = createSessions({ secretBox, ttlSec: config.sessionTtlSec, secure: config.secureCookies, cookieName: 'oracle_session', path: config.basePath || '/' });
  const tokens = createTokenStore({ store, secretBox });
  const oidc = config.oidc ? createOidc(config.oidc, { secretBox }) : { enabled: false };
  const auth = createAuth({ config, secretBox, sessions, oidc, tokens });

  const search = createOracleSearch({ distDir: config.distDir });
  // Files, linked pages and watched web pages are read in a worker thread with a time and memory limit, so one hostile file cannot freeze the server.
  const extractor = createSafeExtract({ root: config.root, extract: PGX.extract, timeoutSec: config.limits.extractSec, memoryMB: config.limits.extractMemoryMB, log });
  const knowledge = createKnowledge({ store, secretBox, config, fetchResource, extract: extractor, chunkLib: PGX.chunk, log });
  const providers = createProviders({ store, secretBox, config });
  const relayLimiter = rateLimiter({ windowMs: 60_000, max: config.limits.relayPerMinute });
  const relay = createRelay({ providers, config, limiter: relayLimiter, log, audit: log.audit });
  const pdf = createPdfMaker({ browserPath: config.pdfBrowser, noSandbox: /^(1|true|yes|on)$/i.test(String(config.env.ORACLE_PDF_NO_SANDBOX || '')) });

  let radar = null;
  try {
    const mod = await import('./lib/radar.mjs');
    // A watched page or feed that points back at this server is refused, like a link is. The port is only known once the server listens.
    const radarFetch = (url, opts) => fetchResource(url, { ...opts, selfPort: config.listenPort });
    radar = mod.createRadar({ store, fetchResource: radarFetch, config, log, root: config.root, extractText: { htmlToText: (html, opts) => extractor.htmlToText(html, opts), decodeBytes: PGX.text.decodeBytes } });
  } catch (e) {
    // The radar is optional. A problem in it must never stop the rest of the Oracle from starting.
    if (e.code !== 'ERR_MODULE_NOT_FOUND') log.warn(`The radar could not start and is switched off: ${e && e.message ? e.message : e}`);
  }

  const mcp = createMcp({ search, knowledge, radar, config, version: VERSION, audit: log.audit });
  const scheduler = createScheduler({ knowledge, radar, config, log });
  const staticServe = createStatic({ distDir: config.distDir, basePath: config.basePath });

  const router = new Router();
  buildAuthRoutes(router, { auth, config, sessions, oidc, tokens, log });
  registerRoutes(router, {
    config, search, knowledge, providers, relay, radar, mcp, pdf, scheduler, log, store, version: VERSION, auth, loadPgx,
    providerTypes: Object.entries(PROVIDER_TYPES).map(([id, t]) => ({ id, label: t.label, base: t.base })),
  });

  const corsAllowed = (origin) => Boolean(origin) && config.allowedOrigins.includes(origin);

  async function handle(req, res) {
    try {
      if (isLocalProbe(req)) req.url = `${config.basePath}/api/health`;
      else if (!hostAllowed(req, config.allowedHosts)) throw new HttpError(421, 'This host name is not allowed for this server. An admin can add it to ORACLE_ALLOWED_HOSTS.', 'host_not_allowed');
      // Only a plain path is served. "//host/x" or "/\host/x" would be read as another host with the path "/x", so a rule in front of
      // this server that matches the raw path (for example "deny /api/admin") would not see what this server routes.
      if (!/^\/(?![/\\])/.test(req.url || '')) throw new HttpError(400, 'That address is not valid.', 'bad_request');
      const url = new URL(req.url, 'http://localhost');
      let pathname = url.pathname;
      if (config.basePath) {
        if (pathname === config.basePath || pathname === '/') return sendRedirect(res, `${config.basePath}/${url.search}`, 302);
        if (!pathname.startsWith(`${config.basePath}/`)) throw new HttpError(404, 'Not found.', 'not_found');
        pathname = pathname.slice(config.basePath.length);
      }
      const origin = externalOrigin(req, config);
      const base = origin + config.basePath;
      const m = router.match(req.method === 'OPTIONS' ? 'GET' : req.method, pathname);

      if (m && (m.handler || m.methodNotAllowed)) {
        const reqOrigin = req.headers.origin;
        if (reqOrigin && reqOrigin !== origin && corsAllowed(reqOrigin)) {
          res.setHeader('access-control-allow-origin', reqOrigin);
          res.setHeader('vary', 'Origin');
          res.setHeader('access-control-expose-headers', 'mcp-session-id');
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(corsAllowed(reqOrigin) ? 204 : 403, { 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-allow-headers': 'authorization, content-type, x-oracle-client, mcp-protocol-version, mcp-session-id, accept', 'access-control-max-age': '600', ...securityHeaders({ csp: false }) });
          return res.end();
        }
        if (m.methodNotAllowed) {
          res.writeHead(405, { allow: m.methodNotAllowed.join(', '), 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: { code: 'method_not_allowed', message: 'That method is not supported here.' } }));
        }
        if (reqOrigin && reqOrigin !== origin && !corsAllowed(reqOrigin) && m.meta.mcp) throw new HttpError(403, 'This origin is not allowed. Add it to ORACLE_ALLOWED_ORIGINS.', 'origin_not_allowed');
        if (!sameSiteOk(req, config)) throw new HttpError(403, 'This request came from another site and was blocked.', 'cross_site');
        const a = await auth.authenticate(req);
        const safe = req.method === 'GET' || req.method === 'HEAD';
        if (!safe && a.via !== 'bearer' && a.via !== 'none' && !m.meta.mcp && req.headers['x-oracle-client'] !== '1') throw new HttpError(403, 'Missing the x-oracle-client header.', 'csrf');
        const needs = m.meta.role || 'anonymous';
        const publicOk = m.meta.publicIf && config[m.meta.publicIf];
        if (needs !== 'anonymous' && !publicOk) auth.requireRole(a, needs);
        const ctx = { req, res, url, params: m.params, query: Object.fromEntries(url.searchParams), auth: a, base, config, json: (o) => readJson(req, o) };
        for (const [k, v] of Object.entries(securityHeaders({ csp: false }))) res.setHeader(k, v);
        const out = await m.handler(ctx);
        if (out !== undefined && !res.headersSent) sendJson(res, 200, out);
        return undefined;
      }

      if (await staticServe(req, res, pathname, url.search, { 'server-timing': 'oracle;desc="1"' })) return undefined;
      throw new HttpError(404, 'Not found.', 'not_found');
    } catch (e) {
      // Errors thrown on purpose with an HTTP status (for example "already added" or "no browser for PDFs") are shown to the user as they are.
      const known = e instanceof HttpError ? e : e && Number.isInteger(e.status) && e.status >= 400 && e.status < 600 && typeof e.message === 'string' ? new HttpError(e.status, e.message, e.code || (e.status >= 500 ? 'server_error' : 'bad_request'), e.existingId ? { existingId: e.existingId } : undefined) : null;
      if (!known) log.error(`${req.method} ${req.url} failed: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
      if (res.headersSent) return res.destroy();
      return sendError(res, known || e);
    }
  }

  const server = http.createServer((req, res) => { handle(req, res); });
  // A whole request has to arrive within this time. It follows the upload limit (a slow line still gets through at about 50 KB a second)
  // and is never shorter than the default five minutes. Bodies also have their own idle limit (readBody). Chat replies stream out
  // after the request is complete, so they are not affected.
  server.requestTimeout = Math.min(30 * 60_000, Math.max(5 * 60_000, Math.ceil(config.limits.uploadBytes / 51_200) * 1000));
  server.headersTimeout = 30_000;
  server.keepAliveTimeout = 15_000;
  server.maxConnections = config.limits.connections || 1024;
  // One address cannot hold every connection. Connections from this computer are not counted (a reverse proxy on it is the usual
  // case), and neither are those behind a trusted proxy, where every connection comes from the proxy.
  const accept = connectionGuard({ perAddress: config.limits.connectionsPerAddress || 200, exempt: (ip) => config.trustProxy || isLoopbackAddress(ip) });
  server.on('connection', (socket) => { if (!accept(socket)) socket.destroy(); });

  return {
    server, handle, router, parts: { store, auth, sessions, tokens, knowledge, providers, radar, search, scheduler, pdf, secretBox },
    async start() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, resolve);
      });
      config.listenPort = server.address().port; // the fetcher refuses links that lead back to this port
      await knowledge.load();
      scheduler.start();
      return server.address();
    },
    async stop() {
      scheduler.stop();
      await new Promise((resolve) => { server.close(resolve); server.closeAllConnections && server.closeAllConnections(); });
    },
  };
}
