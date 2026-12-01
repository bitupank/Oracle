// Builds the Oracle server: wires modules together and returns a request handler plus start/stop.
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { HttpError, Router, externalOrigin, hostAllowed, readJson, rateLimiter, sameSiteOk, sendError, sendJson, sendRedirect } from './lib/http.mjs';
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
import { registerRoutes } from './routes.mjs';

const require = createRequire(import.meta.url);
const VERSION = '1.0.0';

export async function createApp(config, { logger } = {}) {
  const log = logger || createLogger({ dir: config.dataDir, quiet: config.quiet });
  const store = createStore(config.dataDir);
  const loadPgx = () => {
    const base = path.join(config.root, 'src/assets/js/ai');
    return { extract: require(path.join(base, 'pgx-extract.js')), chunk: require(path.join(base, 'pgx-chunk.js')), report: require(path.join(base, 'pgx-report.js')) };
  };
  const PGX = loadPgx();

  const secretBox = createSecretBox({ key: config.secretKey, keyFile: path.join(config.dataDir, 'secret.key') });
  const sessions = createSessions({ secretBox, ttlSec: config.sessionTtlSec, secure: config.secureCookies, cookieName: 'oracle_session', path: config.basePath || '/' });
  const tokens = createTokenStore({ store, secretBox });
  const oidc = config.oidc ? createOidc(config.oidc, { secretBox }) : { enabled: false };
  const auth = createAuth({ config, secretBox, sessions, oidc, tokens });

  const search = createOracleSearch({ distDir: config.distDir });
  const knowledge = createKnowledge({ store, secretBox, config, fetchResource, extract: PGX.extract, chunkLib: PGX.chunk, log });
  const providers = createProviders({ store, secretBox, config });
  const relayLimiter = rateLimiter({ windowMs: 60_000, max: config.limits.relayPerMinute });
  const relay = createRelay({ providers, config, limiter: relayLimiter, log, audit: log.audit });
  const pdf = createPdfMaker({ browserPath: config.pdfBrowser, noSandbox: /^(1|true|yes|on)$/i.test(String(config.env.ORACLE_PDF_NO_SANDBOX || '')) });

  let radar = null;
  try {
    const mod = await import('./lib/radar.mjs');
    radar = mod.createRadar({ store, fetchResource, config, log, root: config.root, extractText: PGX.extract });
  } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  }

  const mcp = createMcp({ search, knowledge, radar, config, version: VERSION, audit: log.audit });
  const scheduler = createScheduler({ knowledge, radar, config, log });
  const staticServe = createStatic({ distDir: config.distDir });

  const router = new Router();
  buildAuthRoutes(router, { auth, config, sessions, oidc, tokens, log });
  registerRoutes(router, {
    config, search, knowledge, providers, relay, radar, mcp, pdf, scheduler, log, store, version: VERSION, auth, loadPgx,
    providerTypes: Object.entries(PROVIDER_TYPES).map(([id, t]) => ({ id, label: t.label, base: t.base })),
  });

  const corsAllowed = (origin) => Boolean(origin) && config.allowedOrigins.includes(origin);

  async function handle(req, res) {
    try {
      if (!hostAllowed(req, config.allowedHosts)) throw new HttpError(421, 'This host name is not allowed for this server. An admin can add it to ORACLE_ALLOWED_HOSTS.', 'host_not_allowed');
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

      if (await staticServe(req, res, pathname, url.search)) return undefined;
      throw new HttpError(404, 'Not found.', 'not_found');
    } catch (e) {
      if (!(e instanceof HttpError)) log.error(`${req.method} ${req.url} failed: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
      if (res.headersSent) return res.destroy();
      // Browsers asking for a page get the site's own 404 page; API callers get JSON.
      return sendError(res, e instanceof HttpError ? e : e);
    }
  }

  const server = http.createServer((req, res) => { handle(req, res); });
  server.requestTimeout = 0; // streams (chat) can be long; handlers apply their own timeouts
  server.headersTimeout = 30_000;
  server.keepAliveTimeout = 15_000;

  return {
    server, handle, router, parts: { store, auth, sessions, tokens, knowledge, providers, radar, search, scheduler, pdf, secretBox },
    async start() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, resolve);
      });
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
