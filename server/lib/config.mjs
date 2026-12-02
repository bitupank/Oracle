// Reads settings from command-line flags, environment variables and an optional .env file.
// Everything has a safe default: the server binds to this computer only until you say otherwise.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const truthy = (v) => /^(1|true|yes|on)$/i.test(String(v ?? '').trim());
const falsy = (v) => /^(0|false|no|off)$/i.test(String(v ?? '').trim());
const list = (v) => String(v ?? '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
const num = (v, d, min = -Infinity, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) && String(v).trim() !== '' ? Math.min(max, Math.max(min, n)) : d;
};

export function parseDotEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).replace(/\\n/g, '\n');
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

export function parseArgs(argv) {
  const out = { flags: {}, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') out.help = true;
    else if (a.startsWith('--')) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      if (inline !== undefined) out.flags[k] = inline;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--') && !['open', 'no-scheduler', 'no-radar', 'quiet', 'local-admin'].includes(k)) out.flags[k] = argv[++i];
      else out.flags[k] = true;
    }
  }
  return out;
}

export function normalizeBasePath(p) {
  let s = String(p || '').trim();
  if (!s || s === '/') return '';
  if (!s.startsWith('/')) s = `/${s}`;
  return s.replace(/\/+$/, '');
}

export function isLoopbackBind(host) {
  return host === 'localhost' || host === '::1' || /^127\./.test(host);
}

export function loadConfig({ env = process.env, argv = [], root }) {
  const { flags, help } = parseArgs(argv);
  const envFile = flags.env || env.ORACLE_ENV_FILE || path.join(root, '.env');
  let fileEnv = {};
  try { fileEnv = parseDotEnv(fs.readFileSync(envFile, 'utf8')); } catch { /* no .env file */ }
  const E = { ...fileEnv, ...env };
  const g = (k, d = '') => (E[k] !== undefined && E[k] !== '' ? E[k] : d);

  const host = String(flags.host || g('ORACLE_HOST', '127.0.0.1'));
  const port = num(flags.port || g('ORACLE_PORT', g('PORT', '4173')), 4173, 0, 65535);
  const loopback = isLoopbackBind(host);
  const basePath = normalizeBasePath(flags.base ?? g('ORACLE_BASE_PATH'));
  const publicUrl = String(g('ORACLE_PUBLIC_URL')).replace(/\/+$/, '');
  const dataDir = path.resolve(root, String(flags.data || g('ORACLE_DATA_DIR', '.data')));
  const distDir = path.resolve(root, String(flags.dist || g('ORACLE_DIST', 'dist')));

  const adminToken = g('ORACLE_ADMIN_TOKEN');
  const oidcIssuer = g('ORACLE_OIDC_ISSUER');
  const isEntra = /login\.microsoftonline\.com|sts\.windows\.net/i.test(oidcIssuer);
  const oidc = oidcIssuer && g('ORACLE_OIDC_CLIENT_ID')
    ? {
        issuer: oidcIssuer,
        clientId: g('ORACLE_OIDC_CLIENT_ID'),
        clientSecret: g('ORACLE_OIDC_CLIENT_SECRET'),
        scopes: list(g('ORACLE_OIDC_SCOPES', 'openid profile email')),
        allowedDomains: list(g('ORACLE_OIDC_ALLOWED_DOMAINS')).map((d) => d.toLowerCase()),
        allowedEmails: list(g('ORACLE_OIDC_ALLOWED_EMAILS')).map((d) => d.toLowerCase()),
        allowedTenants: list(g('ORACLE_OIDC_ALLOWED_TENANTS')).map((d) => d.toLowerCase()),
        adminEmails: list(g('ORACLE_OIDC_ADMIN_EMAILS')).map((d) => d.toLowerCase()),
        adminSubs: list(g('ORACLE_OIDC_ADMIN_SUBS')),
        adminGroups: list(g('ORACLE_OIDC_ADMIN_GROUPS')),
        groupClaim: g('ORACLE_OIDC_GROUP_CLAIM', 'groups'),
        // Microsoft Entra does not send email_verified, and its email claim is not a safe identity. Everyone else must verify.
        requireEmailVerified: !falsy(g('ORACLE_OIDC_REQUIRE_EMAIL_VERIFIED', isEntra ? '0' : '1')),
        isEntra,
        label: g('ORACLE_OIDC_LABEL', 'Sign in with SSO'),
      }
    : null;
  const proxyAuth = truthy(g('ORACLE_PROXY_AUTH'))
    ? {
        userHeader: g('ORACLE_PROXY_USER_HEADER', 'x-forwarded-user').toLowerCase(),
        emailHeader: g('ORACLE_PROXY_EMAIL_HEADER', 'x-forwarded-email').toLowerCase(),
        groupsHeader: g('ORACLE_PROXY_GROUPS_HEADER').toLowerCase(),
        trustedIps: list(g('ORACLE_PROXY_TRUSTED_IPS')),
        adminEmails: list(g('ORACLE_PROXY_ADMIN_EMAILS')).map((d) => d.toLowerCase()),
        adminGroups: list(g('ORACLE_PROXY_ADMIN_GROUPS')),
      }
    : null;

  const allowedHosts = list(g('ORACLE_ALLOWED_HOSTS')).map((h) => h.toLowerCase());
  if (publicUrl) {
    try { allowedHosts.push(new URL(publicUrl).hostname.toLowerCase()); } catch { /* checked below */ }
  }
  // A public address, a proxy switch or a host name other than this computer means other people can reach the server through something on this machine.
  const LOCAL_NAMES = ['localhost', '127.0.0.1', '::1', '*.localhost'];
  const trustProxy = truthy(g('ORACLE_TRUST_PROXY'));
  const exposed = Boolean(publicUrl) || trustProxy || allowedHosts.some((h) => !LOCAL_NAMES.includes(h));
  if (loopback && !allowedHosts.length) allowedHosts.push(...LOCAL_NAMES);
  else if (loopback) allowedHosts.push('localhost', '127.0.0.1', '::1');

  const authConfigured = Boolean(adminToken || oidc || proxyAuth);
  // "The person at this computer is the admin" has to be asked for. A proxy or tunnel on the same computer reaches the server from
  // 127.0.0.1 as well, and nothing in a request tells it apart from a browser here, so it is never assumed.
  const localAdminWanted = truthy(g('ORACLE_LOCAL_ADMIN')) || Boolean(flags['local-admin']);
  const localAdminPossible = loopback && !authConfigured && !exposed;
  const cfg = {
    root,
    host,
    port,
    loopback,
    basePath,
    publicUrl,
    distDir,
    dataDir,
    trustProxy,
    exposed,
    allowedHosts: [...new Set(allowedHosts)],
    allowedOrigins: list(g('ORACLE_ALLOWED_ORIGINS')),
    secureCookies: publicUrl ? publicUrl.startsWith('https:') : truthy(g('ORACLE_SECURE_COOKIES')),
    secretKey: g('ORACLE_SECRET_KEY'),
    adminToken,
    oidc,
    proxyAuth,
    authConfigured,
    localAdmin: localAdminWanted && localAdminPossible,
    localAdminWanted,
    localAdminOffer: localAdminPossible && !localAdminWanted,
    sessionTtlSec: Math.round(num(g('ORACLE_SESSION_TTL_HOURS', '8'), 8, 0.25, 24 * 30) * 3600),
    allowPrivate: g('ORACLE_ALLOW_PRIVATE') ? truthy(g('ORACLE_ALLOW_PRIVATE')) : loopback && !exposed,
    publicKnowledge: truthy(g('ORACLE_PUBLIC_KNOWLEDGE')),
    limits: {
      uploadBytes: Math.round(num(g('ORACLE_MAX_UPLOAD_MB', '25'), 25, 1, 200) * 1024 * 1024),
      fetchBytes: Math.round(num(g('ORACLE_MAX_FETCH_MB', '25'), 25, 1, 200) * 1024 * 1024),
      relayPerMinute: num(g('ORACLE_RELAY_RPM', '30'), 30, 1, 10000),
      mcpPerMinute: num(g('ORACLE_MCP_RPM', '240'), 240, 10, 100000),
      sources: num(g('ORACLE_MAX_SOURCES', '500'), 500, 1, 100000),
      connections: Math.round(num(g('ORACLE_MAX_CONNECTIONS', '1024'), 1024, 16, 100000)),
      connectionsPerAddress: Math.round(num(g('ORACLE_MAX_CONNECTIONS_PER_IP', '200'), 200, 4, 100000)),
      // A file or pasted text is read in a separate thread; this is how long and how much memory one reading may use.
      extractSec: num(g('ORACLE_EXTRACT_TIMEOUT_SEC', '60'), 60, 5, 900),
      extractMemoryMB: Math.round(num(g('ORACLE_EXTRACT_MEMORY_MB', '768'), 768, 128, 16384)),
    },
    scheduler: {
      enabled: !flags['no-scheduler'] && !falsy(g('ORACLE_SCHEDULER', '1')),
      defaultIntervalMin: num(g('ORACLE_REFRESH_DEFAULT_MIN', '1440'), 1440, 15, 60 * 24 * 30),
      radarIntervalMin: num(g('ORACLE_RADAR_INTERVAL_MIN', '180'), 180, 15, 60 * 24),
      radar: !flags['no-radar'] && !falsy(g('ORACLE_RADAR', '1')),
    },
    pdfBrowser: g('ORACLE_PDF_BROWSER'),
    openBrowser: Boolean(flags.open),
    quiet: Boolean(flags.quiet),
    env: E,
    help,
  };
  cfg.warnings = validate(cfg);
  return cfg;
}

function validate(c) {
  const w = [];
  if (c.publicUrl) {
    try {
      const u = new URL(c.publicUrl);
      if (u.pathname !== '/' && u.pathname !== '' && !c.basePath) w.push('ORACLE_PUBLIC_URL has a path. Set ORACLE_BASE_PATH to the same path so links and sign-in redirects work.');
    } catch {
      w.push('ORACLE_PUBLIC_URL is not a valid URL, so it was ignored. Use a full address such as https://oracle.example.com');
      c.publicUrl = '';
    }
  }
  if (!c.loopback && !c.authConfigured) w.push('This server is reachable from other computers but has no sign-in set up. The site is read-only for visitors and the AI features that need a server account are switched off. Set ORACLE_ADMIN_TOKEN or ORACLE_OIDC_ISSUER and ORACLE_OIDC_CLIENT_ID to turn them on.');
  if (c.loopback && c.exposed && !c.authConfigured) w.push('This server has a public address or sits behind a proxy, so nobody can use the server-side AI features until sign-in is set up. Set ORACLE_ADMIN_TOKEN or SSO to turn them on.');
  if (c.localAdminWanted && !c.localAdmin) {
    const why = !c.loopback ? 'the server listens on a shared address' : c.authConfigured ? 'sign-in is set up, so people sign in instead' : 'a public address, a proxy setting or another host name is set, so other people can reach the server through this computer';
    w.push(`ORACLE_LOCAL_ADMIN (--local-admin) is ignored because ${why}.`);
  }
  if (!c.loopback && !c.allowedHosts.length) w.push('ORACLE_ALLOWED_HOSTS is not set. Any host name is accepted. Set it to your domain to block DNS-rebinding tricks.');
  if (!c.loopback && !c.publicUrl && c.oidc) w.push('SSO is configured but ORACLE_PUBLIC_URL is not. Sign-in redirects will be built from the Host header. Set ORACLE_PUBLIC_URL to your public address.');
  if (c.oidc && !/^https:\/\//.test(c.oidc.issuer) && !/^http:\/\/(localhost|127\.)/.test(c.oidc.issuer)) w.push('ORACLE_OIDC_ISSUER should start with https://.');
  if (c.oidc && c.oidc.isEntra && /\/(common|organizations|consumers)\//i.test(c.oidc.issuer) && !c.oidc.allowedTenants.length) w.push('SSO uses a multi-tenant Microsoft issuer without ORACLE_OIDC_ALLOWED_TENANTS, so people from any Microsoft organisation could sign in. Put your tenant ID in the issuer URL, or list allowed tenant IDs.');
  if (c.oidc && c.oidc.isEntra && (c.oidc.allowedDomains.length || c.oidc.allowedEmails.length || c.oidc.adminEmails.length)) w.push('Microsoft says the email claim in Entra tokens can be changed and must not be used to decide access. Prefer your tenant ID, ORACLE_OIDC_ADMIN_SUBS or ORACLE_OIDC_ADMIN_GROUPS.');
  if (c.adminToken && c.adminToken.length < 16) w.push('ORACLE_ADMIN_TOKEN is short. Use at least 16 random characters (for example: openssl rand -base64 32).');
  if (c.basePath && c.basePath.includes('..')) {
    w.push('ORACLE_BASE_PATH contains "..", so it was reset to the site root.');
    c.basePath = '';
  }
  if (c.proxyAuth && !c.proxyAuth.trustedIps.length && !c.trustProxy) w.push('ORACLE_PROXY_AUTH is on but neither ORACLE_PROXY_TRUSTED_IPS nor ORACLE_TRUST_PROXY is set, so identity headers will be ignored.');
  return w;
}

export function helpText() {
  return `PropertyGuru Oracle server

Usage: node server/index.mjs [options]

  --port <n>         Port to listen on (default 4173)
  --host <addr>      Address to bind (default 127.0.0.1, this computer only; use 0.0.0.0 to share)
  --dist <dir>       Built site folder (default ./dist)
  --data <dir>       Where shared knowledge, radar items and settings are kept (default ./.data)
  --base <path>      Serve under a sub-path such as /oracle
  --open             Open the site in your browser when ready
  --local-admin      Make whoever is at this computer the admin, with no sign-in. Only for a server that nothing else on this
                     computer (a reverse proxy, a tunnel) forwards other people's traffic to. Ignored when sign-in is set up.
  --no-scheduler     Do not refresh knowledge or the radar in the background
  --env <file>       Read settings from a .env file (default ./.env)

Settings can also be set with environment variables or a .env file. The most useful ones:

  ORACLE_PUBLIC_URL        Public address when hosted, e.g. https://oracle.example.com
  ORACLE_ADMIN_TOKEN       Long random secret that unlocks the server-side AI features
  ORACLE_LOCAL_ADMIN=1     Same as --local-admin
  ORACLE_OIDC_ISSUER, ORACLE_OIDC_CLIENT_ID, ORACLE_OIDC_CLIENT_SECRET    Single sign-on (any OpenID Connect provider)
  ORACLE_ALLOWED_HOSTS     Comma list of host names the server accepts
  OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY   AI keys held on the server (optional)

Full list: ai/run-offline-or-host.html in the site, or README.md.
`;
}

export function describe(c) {
  const where = c.publicUrl || `http://${c.host === '0.0.0.0' ? os.hostname() : c.host}:${c.port}${c.basePath}/`;
  return {
    address: where,
    bind: `${c.host}:${c.port}`,
    loopbackOnly: c.loopback,
    signIn: c.localAdmin ? 'This computer is the admin (no sign-in needed). Do not put a proxy or tunnel in front of this server.'
      : [c.oidc ? 'SSO' : '', c.adminToken ? 'admin token' : '', c.proxyAuth ? 'proxy headers' : ''].filter(Boolean).join(', ')
        || (c.localAdminOffer ? 'none. Reading and your own AI key work. To use the server\'s AI keys and shared knowledge from this computer, start it with --local-admin or set ORACLE_ADMIN_TOKEN' : 'none (read-only for visitors)'),
    dataDir: c.dataDir,
    distDir: c.distDir,
  };
}
