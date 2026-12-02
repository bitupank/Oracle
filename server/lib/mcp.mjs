// Model Context Protocol endpoint over Streamable HTTP, so AI tools can use the Oracle as a tool.
// One URL serves two eras (the MCP spec calls this "dual-era"):
//   - 2026-07-28: stateless, no handshake. Every POST carries MCP-Protocol-Version, Mcp-Method (and Mcp-Name) headers
//     that must match the body, plus _meta in params. Methods: server/discover, tools/list, tools/call.
//   - 2025-11-25 and older: initialize handshake, ping, optional sessions (we never mint one).
// Public tools need no sign-in. Tools that read shared knowledge need a member token, unless the server makes knowledge public.
import { HttpError, peerKey, rateLimiter, readBody } from './http.mjs';

export const MODERN = '2026-07-28';
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SUPPORTED_ALL = [MODERN, ...LEGACY];
const TTL_MS = 300_000;
const META_VERSION = 'io.modelcontextprotocol/protocolVersion';

const clamp = (n, lo, hi, d) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : d);
const str = (v, max = 400) => String(v ?? '').slice(0, max);
const TAGS = ['competitor', 'regulation', 'market', 'design'];

export const TOOLS = [
  {
    name: 'search',
    title: 'Search the PropertyGuru Oracle',
    description: 'Search the PropertyGuru knowledge base: company, markets, personas, design audit, product map, loans and mortgages by country, regulations and an acronym dictionary. Returns ranked results with ids you can pass to fetch.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What to look for, in plain words.' }, limit: { type: 'integer', minimum: 1, maximum: 20, default: 8 }, category: { type: 'string', description: 'Optional category id, for example lending, regulations, acronyms, ia, users, competitors.' } }, required: ['query'], additionalProperties: false },
    public: true,
  },
  {
    name: 'fetch',
    title: 'Read an Oracle page',
    description: 'Return the full text of one Oracle page. The id is the path returned by search, for example lending/singapore-lending-rules-and-ratios.html',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Page path (the id from a search result).' } }, required: ['id'], additionalProperties: false },
    public: true,
  },
  {
    name: 'list_categories',
    title: 'List Oracle categories',
    description: 'List the knowledge categories and how many pages each has.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    public: true,
  },
  {
    name: 'radar_latest',
    title: 'Latest radar items',
    description: 'Recent news, competitor, regulation, market and design items collected by the Oracle radar. Titles, links and short summaries only.',
    inputSchema: { type: 'object', properties: { tag: { type: 'string', enum: TAGS }, query: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 30, default: 10 } }, additionalProperties: false },
    public: true,
    open: true,
  },
  {
    name: 'search_knowledge',
    title: 'Search shared knowledge sources',
    description: 'Search documents and links the team added to this Oracle. Needs an access token on private servers.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 20, default: 6 } }, required: ['query'], additionalProperties: false },
    public: false,
    open: true,
  },
  {
    name: 'list_knowledge_sources',
    title: 'List shared knowledge sources',
    description: 'List the documents and links added to this Oracle, with last refresh time and status.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    public: false,
    open: true,
  },
];
export const MCP_TOOL_NAMES = TOOLS.map((t) => t.name);

const INSTRUCTIONS = 'The PropertyGuru Oracle is a plain-language knowledge base about PropertyGuru and the property and mortgage markets it serves (Singapore, Malaysia, Thailand, Vietnam, Indonesia). Call search first, then fetch for the full page. Cite page URLs. Figures carry an as-of date; say so.';

// Header values that are not plain ASCII arrive as =?base64?...?=
function decodeHeaderValue(v) {
  const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(String(v));
  if (!m) return String(v);
  try { return Buffer.from(m[1], 'base64').toString('utf8'); } catch { return null; }
}

export function createMcp({ search, knowledge, radar, config, version = '1.0.0', audit = () => {}, limiter }) {
  // Anonymous callers are counted per address, signed-in ones per account.
  const allow = limiter || rateLimiter({ windowMs: 60_000, max: (config.limits && config.limits.mcpPerMinute) || 240 });
  // Members, admins and any valid API token (including read-only ones) may read shared knowledge.
  const canReadKnowledge = (auth) => auth.role === 'member' || auth.role === 'admin' || Boolean(auth.token) || config.publicKnowledge;
  // Radar items and shared knowledge hold text written by third parties, so those tools are "open world": treat what they return as untrusted.
  const visibleTools = (auth) => TOOLS.filter((t) => t.public || canReadKnowledge(auth)).map(({ public: _p, open, ...t }) => ({ ...t, annotations: { readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: Boolean(open) } }));

  const text = (s, structured) => ({ content: [{ type: 'text', text: s }], ...(structured ? { structuredContent: structured } : {}) });
  const fail = (s) => ({ content: [{ type: 'text', text: s }], isError: true });

  async function callTool(name, args, auth, base) {
    const t = TOOLS.find((x) => x.name === name);
    if (!t) throw Object.assign(new Error(`Unknown tool: ${str(name, 60)}`), { rpc: -32602 });
    if (!t.public && !canReadKnowledge(auth)) return fail('This tool needs an access token. Ask an admin to create one on the Oracle "Plug in AI tools" page and send it as an "Authorization: Bearer ..." header.');
    switch (name) {
      case 'search': {
        const query = str(args.query);
        if (!query.trim()) return fail('Give a question or keywords in "query".');
        const r = await search.search(query, { limit: clamp(args.limit, 1, 20, 8), category: str(args.category, 40), base });
        const results = r.results.map((x) => ({ id: x.path.split('#')[0], title: x.heading && x.heading !== x.title ? `${x.title}: ${x.heading}` : x.title, url: x.url, snippet: x.snippet, category: x.category }));
        // ChatGPT reads the JSON in content[0].text, other clients read the structured copy.
        return { content: [{ type: 'text', text: JSON.stringify({ results }) }], structuredContent: { results } };
      }
      case 'fetch': {
        const p = await search.readPage(str(args.id || args.path, 300), { base });
        if (!p) return fail('No page with that id. Use an id from search results.');
        const body = p.text.length > 60000 ? `${p.text.slice(0, 60000)}\n\n[Truncated]` : p.text;
        const doc = { id: p.path, title: p.title, text: body, url: p.url, metadata: { category: p.category } };
        return { content: [{ type: 'text', text: JSON.stringify(doc) }], structuredContent: doc };
      }
      case 'list_categories': {
        const c = await search.categories();
        return text(c.map((x) => `${x.id}: ${x.title} (${x.pages} pages)`).join('\n'), { categories: c });
      }
      case 'radar_latest': {
        if (!radar) return fail('The radar is not enabled on this server.');
        const items = await radar.items({ tag: TAGS.includes(args.tag) ? args.tag : '', q: str(args.query), limit: clamp(args.limit, 1, 30, 10), presetOnly: !(auth.role === 'member' || auth.role === 'admin') });
        const lines = items.map((x, i) => `${i + 1}. [${(x.tags || []).join(', ')}] ${x.title}\n   ${x.source && x.source.name ? `${x.source.name}, ` : ''}${x.publishedAt || ''}\n   ${x.url}${x.summary ? `\n   ${x.summary}` : ''}`);
        return text(lines.length ? lines.join('\n\n') : 'No radar items match.', { items });
      }
      case 'search_knowledge': {
        const hits = await knowledge.search(str(args.query), { k: clamp(args.limit, 1, 20, 6), redact: true });
        return text(hits.length ? hits.map((h, i) => `${i + 1}. ${h.source.title}${h.chunk.heading ? ` > ${h.chunk.heading}` : ''}${h.source.url ? `\n   ${h.source.url}` : ''}\n   ${h.chunk.text.slice(0, 700)}`).join('\n\n') : 'No matches in shared knowledge.', { hits: hits.map((h) => ({ source: h.source, heading: h.chunk.heading, text: h.chunk.text })) });
      }
      case 'list_knowledge_sources': {
        const list = await knowledge.list({ redact: true });
        return text(list.length ? list.map((s) => `${s.title} [${s.status}] ${s.url || s.fileName || ''} refreshed ${s.lastFetchedAt || 'never'}`).join('\n') : 'No shared sources yet.', { sources: list.map((s) => ({ id: s.id, title: s.title, url: s.url, status: s.status, lastFetchedAt: s.lastFetchedAt })) });
      }
      default: return fail('Unknown tool.');
    }
  }

  // ----- JSON-RPC helpers -----
  const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });

  async function dispatch(msg, auth, base, era) {
    const id = msg.id;
    const ok = (result) => ({ jsonrpc: '2.0', id, result: era === 'modern' ? { resultType: 'complete', ...result } : result });
    const scope = auth.role === 'anonymous' && !config.publicKnowledge ? 'public' : 'private';
    try {
      switch (msg.method) {
        case 'server/discover':
          if (era !== 'modern') break;
          return ok({ supportedVersions: SUPPORTED_ALL, capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'propertyguru-oracle', title: 'PropertyGuru Oracle', version } }, instructions: INSTRUCTIONS, ttlMs: TTL_MS, cacheScope: 'public' });
        case 'initialize': {
          if (era === 'modern') break;
          const asked = msg.params && msg.params.protocolVersion;
          return ok({ protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'propertyguru-oracle', title: 'PropertyGuru Oracle', version }, instructions: INSTRUCTIONS });
        }
        case 'ping':
          if (era === 'modern') break;
          return ok({});
        case 'tools/list':
          return ok({ tools: visibleTools(auth), ...(era === 'modern' ? { ttlMs: TTL_MS, cacheScope: scope } : {}) });
        case 'tools/call': {
          const p = msg.params || {};
          // Only signed-in calls to real tools reach the audit trail, so anonymous traffic cannot push real events out of it.
          if ((auth.role !== 'anonymous' || auth.token) && TOOLS.some((x) => x.name === p.name)) audit('mcp.tool', { tool: p.name, role: auth.token ? 'token' : auth.role, era });
          return ok(await callTool(p.name, p.arguments && typeof p.arguments === 'object' && !Array.isArray(p.arguments) ? p.arguments : {}, auth, base));
        }
        default:
      }
      return { notFound: true, body: rpcError(id, -32601, `Method not found: ${str(msg.method, 80)}`) };
    } catch (e) {
      if (e.rpc) return rpcError(id, e.rpc, e.message);
      return rpcError(id, -32603, 'The tool failed. Try again.');
    }
  }

  function send(res, status, body, extra = {}) {
    const payload = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(payload), 'cache-control': 'no-store', ...extra });
    res.end(payload);
  }

  return async function handler(ctx) {
    const { req, res, auth, base } = ctx;
    if (req.method === 'GET' || req.method === 'DELETE') {
      return send(res, 405, { error: { code: 'method_not_allowed', message: 'This MCP server answers POST requests only (Streamable HTTP with JSON replies).' } }, { allow: 'POST' });
    }
    if (!/^\s*application\/json\b/i.test(String(req.headers['content-type'] || ''))) throw new HttpError(415, 'Send JSON-RPC with Content-Type: application/json.', 'unsupported_media');
    if (!allow(auth.user ? auth.user.id : peerKey(req, config.trustProxy))) throw new HttpError(429, 'Too many requests. Wait a minute and try again.', 'rate_limited');

    let body;
    try { body = JSON.parse((await readBody(req, { limit: 1 << 20 })).toString('utf8')); } catch (e) {
      if (e instanceof HttpError) throw e;
      return send(res, 400, rpcError(null, -32700, 'Parse error'));
    }

    const hv = req.headers['mcp-protocol-version'] ? String(req.headers['mcp-protocol-version']).trim() : '';
    if (hv && !SUPPORTED_ALL.includes(hv)) {
      return send(res, 400, rpcError(body && !Array.isArray(body) ? body.id : null, -32022, 'Unsupported protocol version', { supported: SUPPORTED_ALL, requested: hv.slice(0, 40) }));
    }
    const era = hv === MODERN ? 'modern' : 'legacy';
    const isMsg = (m) => m && typeof m === 'object' && !Array.isArray(m) && m.jsonrpc === '2.0' && typeof m.method === 'string';

    if (era === 'modern') {
      if (!isMsg(body)) return send(res, 400, rpcError(null, -32600, 'Send one JSON-RPC request or notification per POST.'));
      const meth = req.headers['mcp-method'];
      if (!meth || String(meth) !== body.method) return send(res, 400, rpcError(body.id, -32020, 'Header mismatch: Mcp-Method is missing or does not match the request body.'));
      const needsName = body.method === 'tools/call';
      if (needsName) {
        const hn = req.headers['mcp-name'] === undefined ? null : decodeHeaderValue(req.headers['mcp-name']);
        if (hn === null || hn !== String((body.params && body.params.name) ?? '')) return send(res, 400, rpcError(body.id, -32020, 'Header mismatch: Mcp-Name is missing or does not match the tool name in the body.'));
      }
      const metaV = body.params && body.params._meta && body.params._meta[META_VERSION];
      if (body.id !== undefined && metaV !== MODERN) return send(res, 400, rpcError(body.id, -32020, 'Header mismatch: params._meta protocolVersion is missing or does not match MCP-Protocol-Version.'));
      if (body.id === undefined) { res.writeHead(202, { 'cache-control': 'no-store' }); return res.end(); }
      const out = await dispatch(body, auth, base, era);
      if (out && out.notFound) return send(res, 404, out.body);
      return send(res, 200, out);
    }

    // Legacy era: single message or a batch (batches were removed after 2025-03-26 but are harmless to accept).
    const batch = Array.isArray(body);
    const msgs = batch ? body : [body];
    if (msgs.length > 20) throw new HttpError(400, 'Too many messages in one request.');
    const outs = [];
    for (const m of msgs) {
      if (!isMsg(m)) { outs.push(rpcError(m && m.id, -32600, 'Invalid request')); continue; }
      if (m.id === undefined) continue; // notifications such as notifications/initialized
      const r = await dispatch(m, auth, base, era);
      outs.push(r && r.notFound ? r.body : r);
    }
    if (!outs.length) { res.writeHead(202, { 'cache-control': 'no-store' }); return res.end(); }
    return send(res, 200, batch ? outs : outs[0]);
  };
}

// ---------- OpenAPI description for generic HTTP clients ----------
export function openApiDocument({ origin, basePath, version = '1.0.0', config }) {
  const jsonResp = (desc, schema) => ({ description: desc, content: { 'application/json': { schema } } });
  const needsToken = !config.publicKnowledge;
  return {
    openapi: '3.1.0',
    info: { title: 'PropertyGuru Oracle API', version, description: 'Read-only access to the Oracle knowledge base and radar, and (with a token) to shared knowledge sources.' },
    servers: [{ url: `${origin}${basePath}` }],
    paths: {
      '/api/search': { get: { operationId: 'searchOracle', summary: 'Search the Oracle', parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 8, maximum: 20 } }, { name: 'category', in: 'query', schema: { type: 'string' } }], responses: { 200: jsonResp('Ranked passages', { type: 'object', properties: { total: { type: 'integer' }, results: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, heading: { type: 'string' }, url: { type: 'string' }, snippet: { type: 'string' }, category: { type: 'string' } } } } } }) } } },
      '/api/page': { get: { operationId: 'readOraclePage', summary: 'Read one page as text', parameters: [{ name: 'path', in: 'query', required: true, schema: { type: 'string' } }], responses: { 200: jsonResp('Page text', { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' }, text: { type: 'string' } } }) } } },
      '/api/radar/items': { get: { operationId: 'radarItems', summary: 'Latest radar items', parameters: [{ name: 'tag', in: 'query', schema: { type: 'string', enum: TAGS } }, { name: 'q', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } }], responses: { 200: jsonResp('Items', { type: 'object', properties: { items: { type: 'array', items: { type: 'object' } } } }) } } },
      '/api/knowledge/search': { get: { operationId: 'searchKnowledge', summary: 'Search shared knowledge sources', ...(needsToken ? { security: [{ bearerAuth: [] }] } : {}), parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }, { name: 'k', in: 'query', schema: { type: 'integer', default: 6, maximum: 20 } }], responses: { 200: jsonResp('Passages', { type: 'object', properties: { hits: { type: 'array', items: { type: 'object' } } } }) } } },
    },
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: 'An access token created on the Oracle "Plug in AI tools" page.' } } },
  };
}

// ---------- llms.txt: a short map of the site for AI crawlers and assistants (a community convention, not a standard) ----------
export function llmsTxt({ origin, basePath, categories, stats }) {
  const base = `${origin}${basePath}`;
  const cats = categories.slice(0, 20).map((c) => `- [${c.title}](${base}/${c.id}/index.html): ${c.pages} pages`).join('\n');
  return `# PropertyGuru Oracle

> A plain-language knowledge base about PropertyGuru and the property and mortgage markets it serves in Singapore, Malaysia, Thailand, Vietnam and Indonesia: business, operations, regulation, competitors, personas, design audit, product map, loans and mortgages by country, and an acronym dictionary. ${stats.pages} pages, as of ${stats.asOf}.

## Ways to use it
- [Full text in one file](${base}/assets/knowledge-base.md): every page as Markdown, best for loading into a model.
- [HTTP API description](${base}/openapi.json): OpenAPI for /api/search and /api/page.
- MCP server (Streamable HTTP): ${base}/mcp

## Categories
${cats}

## Notes
- Figures carry an "as of" date and a confidence label. Prefer the page's own date over general knowledge.
- Radar items are headlines and links only; follow the link for the source.
`;
}
