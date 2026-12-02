// All HTTP routes. Handlers get ctx = { req, res, url, params, query, auth, base, config, json() } and return a JSON value,
// or write to res themselves and return undefined.
import os from 'node:os';
import { HttpError, peerKey, rateLimiter, readBody, readJson, sendBytes, sendText } from './lib/http.mjs';
import { openApiDocument, llmsTxt } from './lib/mcp.mjs';

const num = (v, d, lo, hi) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);

export function registerRoutes(router, d) {
  const { config, search, knowledge, providers, relay, radar, mcp, pdf, scheduler, log, store, version, loadPgx } = d;
  const startedAt = Date.now();
  const member = { role: 'member' };
  const admin = { role: 'admin' };
  const knowledgeRead = { role: 'read', publicIf: 'publicKnowledge' };
  // Refreshing makes this server call other sites, so each person gets a few refreshes a minute.
  const refreshLimiter = rateLimiter({ windowMs: 60_000, max: 12 });
  const slowDown = ({ req, auth }) => {
    if (!refreshLimiter(auth.user ? auth.user.id : peerKey(req, config.trustProxy))) throw new HttpError(429, 'Refreshing is limited to a few times a minute. Wait a moment and try again.', 'rate_limited');
  };
  let lastFullRefresh = 0;

  // ---------- public ----------
  router.get('/api/health', () => ({ ok: true, version, mode: 'server', uptimeSec: Math.round((Date.now() - startedAt) / 1000) }));

  router.get('/api/config', async ({ auth, base }) => {
    const hasProviders = await providers.hasAny();
    return {
      app: 'propertyguru-oracle',
      version,
      mode: 'server',
      basePath: config.basePath,
      auth: { role: auth.role, via: auth.via, user: auth.user ? { name: auth.user.name, email: auth.user.email } : null, methods: d.auth.methods(), localAdmin: config.localAdmin, canEnableLocalAdmin: config.localAdminOffer, canSignIn: config.authConfigured || config.localAdmin },
      features: {
        serverAI: hasProviders,
        sharedKnowledge: true,
        publicKnowledge: config.publicKnowledge,
        radar: Boolean(radar),
        mcp: true,
        pdf: pdf.available,
        scheduler: scheduler.status().enabled,
        radarAutoRefreshMin: radar && config.scheduler.enabled && config.scheduler.radar ? Math.max(60, config.scheduler.radarIntervalMin) : null,
        allowPrivateFetch: config.allowPrivate,
      },
      limits: { uploadBytes: config.limits.uploadBytes, relayPerMinute: config.limits.relayPerMinute },
      endpoints: { mcp: `${base}/mcp`, openapi: `${base}/openapi.json`, llms: `${base}/llms.txt`, knowledgeBase: `${base}/assets/knowledge-base.md` },
    };
  });

  router.get('/api/search', async ({ query, base }) => {
    const q = String(query.q || '').trim();
    if (!q) throw new HttpError(400, 'Add a question or keywords with ?q=');
    return search.search(q, { limit: num(query.limit, 8, 1, 20), category: String(query.category || '').slice(0, 40), base });
  });

  router.get('/api/page', async ({ query, base }) => {
    const p = await search.readPage(String(query.path || ''), { base });
    if (!p) throw new HttpError(404, 'No page with that path.', 'not_found');
    return p;
  });

  router.get('/api/categories', async () => ({ categories: await search.categories(), stats: await search.stats() }));

  // These documents contain the address people used to reach the server. Unless an operator fixed that address (ORACLE_PUBLIC_URL),
  // it comes from the request, so a shared cache must not keep a copy.
  const docCache = config.publicUrl ? 'public, max-age=300' : 'no-store';
  router.get('/openapi.json', ({ res, base, req }) => {
    const u = new URL(base);
    return sendBytes(res, 200, Buffer.from(JSON.stringify(openApiDocument({ origin: u.origin, basePath: config.basePath, version, config }), null, 2)), 'application/json; charset=utf-8', { 'cache-control': docCache });
  });

  router.get('/llms.txt', async ({ res, base }) => {
    const u = new URL(base);
    const body = llmsTxt({ origin: u.origin, basePath: config.basePath, categories: await search.categories(), stats: await search.stats() });
    return sendText(res, 200, body, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': docCache });
  });

  router.add('POST', '/mcp', mcp, { role: 'anonymous', mcp: true });
  router.add('GET', '/mcp', mcp, { role: 'anonymous', mcp: true });
  router.add('DELETE', '/mcp', mcp, { role: 'anonymous', mcp: true });

  // ---------- radar ----------
  if (radar) {
    router.get('/api/radar/status', () => radar.status());
    router.get('/api/radar/items', async ({ query, auth }) => ({ items: await radar.items({ tag: String(query.tag || ''), q: String(query.q || ''), sourceId: String(query.source || ''), group: String(query.group || ''), country: String(query.country || ''), limit: num(query.limit, 50, 1, 200), since: String(query.since || ''), presetOnly: !d.auth.hasRole(auth, 'member') }), status: radar.status() }));
    router.get('/api/radar/sources', async ({ auth }) => {
      // Sources a member added are for members to see. Everyone else gets the built-in list.
      const mine = d.auth.hasRole(auth, 'member');
      const [list, groups] = await Promise.all([radar.sources(), radar.groups()]);
      return { sources: mine ? list : list.filter((s) => s.preset), groups: mine ? groups : groups.filter((g) => list.some((s) => s.preset && s.group === g.id)), status: radar.status() };
    });
    router.post('/api/radar/sources', async ({ json, auth }) => {
      const src = await radar.upsertSource(await json());
      log.audit('radar.source.add', { user: auth.user && auth.user.id, id: src.id });
      return { source: src };
    }, member);
    router.patch('/api/radar/sources/:id', async ({ json, params }) => ({ source: await radar.upsertSource({ ...(await json()), id: params.id }) }), member);
    router.delete('/api/radar/sources/:id', async ({ params }) => ({ removed: await radar.removeSource(params.id) }), member);
    router.post('/api/radar/refresh', async (ctx) => {
      const { json, auth } = ctx;
      const body = await json();
      slowDown(ctx);
      // A forced refresh of every source calls dozens of other sites, so it can only be started once a minute, by anyone.
      if (body.force && !body.sourceId) {
        if (Date.now() - lastFullRefresh < 60_000) throw new HttpError(429, 'The radar was only just refreshed. Wait a minute before forcing another full refresh.', 'rate_limited');
        lastFullRefresh = Date.now();
      }
      log.audit('radar.refresh', { user: auth.user && auth.user.id, source: body.sourceId });
      return radar.refresh({ sourceId: body.sourceId ? String(body.sourceId) : '', force: Boolean(body.force) });
    }, member);
  }

  // ---------- shared knowledge ----------
  // Only people who can manage sources see how a source signs in and any secret kept in its address.
  const canManage = (auth) => d.auth.hasRole(auth, 'member');
  router.get('/api/knowledge/sources', async ({ auth }) => ({ sources: await knowledge.list({ redact: !canManage(auth) }), stats: await knowledge.stats() }), knowledgeRead);
  router.get('/api/knowledge/status', async ({ auth }) => ({ stats: await knowledge.stats(), scheduler: scheduler.status({ detail: canManage(auth) }) }), knowledgeRead);
  router.get('/api/knowledge/search', async ({ query, auth }) => {
    const q = String(query.q || '').trim();
    if (!q) throw new HttpError(400, 'Add a question or keywords with ?q=');
    return { hits: await knowledge.search(q, { k: num(query.k, 6, 1, 20), redact: !canManage(auth) }) };
  }, knowledgeRead);
  router.get('/api/knowledge/sources/:id/chunks', async ({ params }) => {
    const chunks = await knowledge.chunksOf(params.id);
    if (!chunks) throw new HttpError(404, 'That source was not found.', 'not_found');
    return { chunks: chunks.slice(0, 400) };
  }, knowledgeRead);

  router.post('/api/knowledge/sources', async ({ req, json, auth }) => {
    const ct = String(req.headers['content-type'] || '');
    let src;
    if (/^\s*application\/json\b/i.test(ct)) {
      const b = await json();
      if (b.kind === 'text') src = await knowledge.addContent({ kind: 'text', title: String(b.title || 'Pasted text'), text: String(b.text || '').slice(0, 5_000_000), tags: b.tags, url: b.url, notes: b.notes });
      else if (b.kind === 'clip') src = await knowledge.addContent({ kind: 'clip', title: String(b.title || 'Clipped page'), text: String(b.text || '').slice(0, 5_000_000), tags: b.tags, url: b.url, notes: b.notes });
      else src = await knowledge.addLink({ url: b.url, title: b.title, tags: b.tags, refresh: b.refresh, auth: b.auth, notes: b.notes });
    } else {
      // Browsers send these percent-encoded; a stray "%" from another client must not turn into a server error.
      const unescape = (v) => { try { return decodeURIComponent(String(v)); } catch { return String(v); } };
      const name = unescape(req.headers['x-file-name'] || 'upload').replace(/[\\/\0]/g, '_').slice(0, 200);
      const bytes = await readBody(req, { limit: config.limits.uploadBytes });
      if (!bytes.length) throw new HttpError(400, 'The file is empty.');
      src = await knowledge.addContent({ kind: 'file', name, mime: ct.split(';')[0], bytes, title: req.headers['x-title'] ? unescape(req.headers['x-title']) : '', tags: String(req.headers['x-tags'] || '').split(',').map((s) => s.trim()).filter(Boolean) });
    }
    log.audit('knowledge.add', { user: auth.user && auth.user.id, id: src.id, kind: src.kind });
    return { source: src };
  }, member);

  router.patch('/api/knowledge/sources/:id', async ({ params, json, auth }) => {
    const src = await knowledge.update(params.id, await json());
    log.audit('knowledge.update', { user: auth.user && auth.user.id, id: params.id });
    return { source: src };
  }, member);
  router.delete('/api/knowledge/sources/:id', async ({ params, auth }) => {
    const ok = await knowledge.remove(params.id);
    log.audit('knowledge.remove', { user: auth.user && auth.user.id, id: params.id });
    if (!ok) throw new HttpError(404, 'That source was not found.', 'not_found');
    return { removed: true };
  }, member);
  router.post('/api/knowledge/sources/:id/refresh', async (ctx) => { slowDown(ctx); return knowledge.refresh(ctx.params.id, { force: Boolean((await ctx.json()).force) }); }, member);
  router.post('/api/knowledge/refresh-all', async (ctx) => {
    slowDown(ctx);
    log.audit('knowledge.refresh-all', { user: ctx.auth.user && ctx.auth.user.id });
    return knowledge.refreshAll({ force: Boolean((await ctx.json()).force) });
  }, member);

  // ---------- AI ----------
  router.get('/api/ai/providers', async () => ({ providers: await providers.list() }), member);
  router.add('POST', '/api/ai/relay/:provider/*', relay, member);
  router.add('GET', '/api/ai/relay/:provider/*', relay, member);

  // ---------- reports ----------
  router.post('/api/report/pdf', async ({ req, res, json, auth }) => {
    const body = await json({ limit: 3 << 20 });
    const r = body.report;
    if (!r || typeof r.markdown !== 'string') throw new HttpError(400, 'Send { report: { title, markdown, sources } }.');
    const PGX = loadPgx();
    const built = await PGX.report.build('html', { title: String(r.title || 'Report').slice(0, 200), subtitle: r.subtitle ? String(r.subtitle).slice(0, 300) : undefined, createdAt: String(r.createdAt || new Date().toISOString()), author: r.author ? String(r.author).slice(0, 120) : undefined, markdown: r.markdown.slice(0, 1_500_000), sources: Array.isArray(r.sources) ? r.sources.slice(0, 200).map((s) => ({ n: Number(s.n) || 0, title: String(s.title || '').slice(0, 300), url: s.url ? String(s.url).slice(0, 1000) : undefined, kind: s.kind ? String(s.kind).slice(0, 30) : undefined })) : [], meta: r.meta && typeof r.meta === 'object' ? { model: String(r.meta.model || '').slice(0, 80), provider: String(r.meta.provider || '').slice(0, 80), mode: String(r.meta.mode || '').slice(0, 40), asOf: String(r.meta.asOf || '').slice(0, 40) } : {}, messages: Array.isArray(r.messages) ? r.messages.slice(0, 200).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content || '').slice(0, 20000), at: m.at ? String(m.at).slice(0, 40) : undefined })) : undefined, includeConversation: Boolean(r.includeConversation) });
    const bytes = await pdf.htmlToPdf(Buffer.from(built.bytes).toString('utf8'));
    log.audit('report.pdf', { user: auth.user && auth.user.id, bytes: bytes.length });
    const name = built.filename.replace(/\.html$/, '.pdf');
    return sendBytes(res, 200, bytes, 'application/pdf', { 'content-disposition': `attachment; filename="${name}"` });
  }, member);

  // ---------- admin ----------
  router.get('/api/admin/providers', async () => ({ providers: await providers.list(), types: d.providerTypes }), admin);
  router.put('/api/admin/providers/:id', async ({ params, json, auth }) => {
    const id = await providers.upsert({ ...(await json()), id: params.id });
    log.audit('provider.upsert', { user: auth.user && auth.user.id, id });
    return { id, providers: await providers.list() };
  }, admin);
  router.delete('/api/admin/providers/:id', async ({ params, auth }) => {
    const ok = await providers.remove(params.id);
    log.audit('provider.remove', { user: auth.user && auth.user.id, id: params.id });
    if (!ok) throw new HttpError(404, 'That provider was not found (or it comes from an environment variable).', 'not_found');
    return { removed: true };
  }, admin);
  router.get('/api/admin/audit', () => ({ events: log.tail(300) }), admin);
  router.get('/api/admin/status', async () => ({
    version, node: process.version, platform: `${os.platform()} ${os.arch()}`, uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    dataDir: config.dataDir, distDir: config.distDir, scheduler: scheduler.status({ detail: true }), knowledge: await knowledge.stats(), search: await search.stats().catch(() => ({ error: 'The search index was not found. Run "node build.mjs" first.' })),
    pdf: { available: pdf.available, browser: pdf.browser }, radar: radar ? radar.status() : null, warnings: config.warnings,
    memoryMB: Math.round(process.memoryUsage().rss / 1048576),
  }), admin);
  router.post('/api/admin/scheduler/run', async () => { scheduler.runNow(); return { started: true }; }, admin);
}
