// SSRF guard for server-side link fetching: classify addresses, refuse private DNS answers at connect time, vet URLs.
// The guarded lookup hands the socket the very addresses it validated, so DNS rebinding cannot swap them afterwards.
// Node skips `lookup` for IP literals, so assertSafeUrl must run on every URL (and every redirect hop) before connecting.
import dns from 'node:dns';
import net from 'node:net';

export class SsrfError extends Error {
  constructor(reason, message, extra) {
    super(message);
    this.name = 'SsrfError';
    this.code = 'ESSRF';
    this.reason = reason; // 'invalid' | 'scheme' | 'credentials' | 'host' | 'address'
    if (extra) Object.assign(this, extra);
  }
}

const MAX_URL_LENGTH = 8192;

const ip4 = (s) => {
  const p = s.split('.');
  return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0;
};
const cidr4 = (s, bits) => ({ net: ip4(s), mask: bits ? (0xffffffff << (32 - bits)) >>> 0 : 0 });
const inRange = (n, r) => ((n & r.mask) >>> 0) === r.net;

// Tier 1: private or internal, fetched only when allowPrivate is on.
const PRIVATE_V4 = [
  cidr4('0.0.0.0', 8), cidr4('10.0.0.0', 8), cidr4('100.64.0.0', 10), cidr4('127.0.0.0', 8), cidr4('172.16.0.0', 12),
  cidr4('192.0.0.0', 24), cidr4('192.0.2.0', 24), cidr4('192.168.0.0', 16), cidr4('198.18.0.0', 15),
  cidr4('198.51.100.0', 24), cidr4('203.0.113.0', 24),
];
// Tier 2: never fetched, not even with allowPrivate (cloud metadata, link-local, multicast, reserved, broadcast).
const NEVER_V4 = [
  cidr4('169.254.0.0', 16), cidr4('224.0.0.0', 4), cidr4('240.0.0.0', 4),
  cidr4('100.100.100.200', 32), cidr4('168.63.129.16', 32),
];

function tier4(n) {
  if (NEVER_V4.some((r) => inRange(n, r))) return 2;
  if (PRIVATE_V4.some((r) => inRange(n, r))) return 1;
  return 0;
}

// Returns 16 bytes, or null. The caller has already checked net.isIPv6, this only expands it.
function parseV6(text) {
  let s = text;
  if (s.includes('.')) {
    const cut = s.lastIndexOf(':') + 1;
    const q = s.slice(cut).split('.').map(Number);
    s = `${s.slice(0, cut)}${((q[0] << 8) | q[1]).toString(16)}:${((q[2] << 8) | q[3]).toString(16)}`;
  }
  const sides = s.split('::');
  if (sides.length > 2) return null;
  const head = sides[0] ? sides[0].split(':') : [];
  const tail = sides.length === 2 && sides[1] ? sides[1].split(':') : [];
  const fill = sides.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (sides.length === 2 && fill < 1)) return null;
  const groups = [...head, ...Array(fill).fill('0'), ...tail];
  if (groups.length !== 8) return null;
  const out = new Uint8Array(16);
  for (let i = 0; i < 8; i++) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(groups[i])) return null;
    const v = parseInt(groups[i], 16);
    out[i * 2] = v >> 8;
    out[i * 2 + 1] = v & 255;
  }
  return out;
}

const META_V6 = ['fd00:ec2::254', 'fd20:ce::254'].map(parseV6); // AWS and Google metadata over IPv6
const sameBytes = (a, b) => a.every((x, i) => x === b[i]);

function tier6(b) {
  const zero = (from, to) => {
    for (let i = from; i < to; i++) if (b[i] !== 0) return false;
    return true;
  };
  const embedded = (o) => tier4(((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
  if (zero(0, 10)) {
    if (b[10] === 0xff && b[11] === 0xff) return embedded(12); // ::ffff:a.b.c.d (IPv4-mapped)
    if (b[10] === 0 && b[11] === 0) return Math.max(1, embedded(12)); // ::, ::1 and deprecated IPv4-compatible
  }
  if (zero(0, 8) && b[8] === 0xff && b[9] === 0xff && b[10] === 0 && b[11] === 0) return embedded(12); // ::ffff:0:a.b.c.d (SIIT)
  if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) return zero(4, 12) ? embedded(12) : 1; // NAT64; local-use 64:ff9b:1::/48 is private
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return 2; // fe80::/10 link-local
  if (b[0] === 0xff) return 2; // multicast
  if (META_V6.some((m) => sameBytes(m, b))) return 2;
  if (b[0] === 0x20 && b[1] === 0x02) return embedded(2); // 6to4
  if ((b[0] & 0xe0) !== 0x20) return 1; // outside 2000::/3: ULA, site-local, unassigned
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] < 0x02) return 1; // 2001::/23: Teredo, benchmarking, ORCHID, protocol assignments
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return 1; // 2001:db8::/32 documentation
  if (b[0] === 0x3f && b[1] === 0xff && (b[2] & 0xf0) === 0) return 1; // 3fff::/20 documentation
  return 0;
}

// 0 = public, 1 = private/internal, 2 = never. Anything that is not a canonical IP literal is tier 2 (fail closed).
function addressTier(ip) {
  if (typeof ip !== 'string') return 2;
  let s = ip.trim();
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  const family = net.isIP(s);
  if (family === 4) return tier4(ip4(s));
  if (family === 6 && !s.includes('%')) {
    const bytes = parseV6(s);
    return bytes ? tier6(bytes) : 2;
  }
  return 2;
}

// IPv4 and IPv6 literals only: '127.1', '2130706433' or a host name are not addresses and count as blocked.
// With allowPrivate the loopback/private ranges are allowed, but link-local, cloud metadata, multicast and reserved ones never are.
export function isBlockedAddress(ip, { allowPrivate = false } = {}) {
  const t = addressTier(ip);
  return t === 2 || (t === 1 && allowPrivate !== true);
}

const PRIVATE_MESSAGE = 'This address points to a private or internal network, which Oracle does not fetch from a server. Ask an administrator if internal addresses should be allowed.';
const NEVER_MESSAGE = 'This address is reserved (for example a cloud metadata or link-local address), so Oracle never fetches it.';

// A drop-in `lookup` for http(s).request. Resolves every address and refuses the whole answer if any of them is blocked.
// `resolve` is dns.lookup-compatible and exists so tests can stub DNS.
export function createGuardedLookup({ allowPrivate = false, resolve = dns.lookup } = {}) {
  const allow = allowPrivate === true;
  return function guardedLookup(hostname, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    } else if (typeof options === 'number') {
      options = { family: options };
    }
    const opt = options || {};
    const family = opt.family === 6 || opt.family === 'IPv6' ? 6 : opt.family === 4 || opt.family === 'IPv4' ? 4 : 0;
    const wantAll = opt.all === true;
    let done = false;
    const reply = (err, list) => {
      if (done) return;
      done = true;
      if (err) return callback(err);
      if (wantAll) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    };
    const onAnswer = (err, answer, answerFamily) => {
      if (err) return reply(err);
      const raw = Array.isArray(answer) ? answer : answer ? [{ address: answer, family: answerFamily }] : [];
      const list = raw
        .filter((e) => e && typeof e.address === 'string')
        .map((e) => ({ address: e.address, family: net.isIPv6(e.address) ? 6 : 4 }));
      if (!list.length) return reply(Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: 'ENOTFOUND', hostname }));
      for (const e of list) {
        const t = addressTier(e.address);
        if (t === 2 || (t === 1 && !allow)) {
          const msg = t === 2 ? NEVER_MESSAGE : PRIVATE_MESSAGE;
          return reply(new SsrfError('address', `${hostname} ${t === 2 ? 'resolves to a reserved address' : 'resolves to a private or internal address'}, so Oracle did not connect to it. ${msg}`, { hostname, address: e.address }));
        }
      }
      return reply(null, list);
    };
    try {
      resolve(hostname, { all: true, verbatim: true, family, hints: opt.hints }, onAnswer);
    } catch (e) {
      reply(e);
    }
  };
}

const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa', '.lan', '.corp', '.home', '.intranet', '.private'];

function isPrivateName(name) {
  if (name === 'localhost' || !name.includes('.')) return true; // single-label names resolve through the server's search domains
  return PRIVATE_SUFFIXES.some((s) => name.endsWith(s));
}

// True for loopback and private-range addresses and for internal-looking names: the only places where plain http is tolerable.
export function isInternalHost(host) {
  const h = String(host ?? '').toLowerCase();
  if (h.startsWith('[') || net.isIP(h)) return addressTier(h) === 1;
  return isPrivateName(h.replace(/\.+$/, ''));
}

// Parses and vets a URL and returns the normalized URL object: use it (not the original text) for the request.
// http/https only, no credentials in the address, and no private targets unless allowPrivate.
// new URL turns '2130706433', '0x7f.1', '127.1' and '[::ffff:7f00:1]' into canonical hosts before the address check.
export function assertSafeUrl(input, { allowPrivate = false } = {}) {
  const allow = allowPrivate === true;
  const text = String(input ?? '').trim();
  if (!text || text.length > MAX_URL_LENGTH) throw new SsrfError('invalid', 'That link is empty or too long. Paste a full web address that starts with http:// or https://.');
  let u;
  try {
    u = new URL(text);
  } catch {
    throw new SsrfError('invalid', 'That does not look like a web address. Paste the full link, starting with http:// or https://.');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new SsrfError('scheme', `Oracle can only fetch links that start with http:// or https://, not ${u.protocol}`);
  }
  if (u.username || u.password) {
    throw new SsrfError('credentials', 'This link has a user name or password inside it. Remove them from the address and add credentials in the source settings instead.');
  }
  const host = u.hostname;
  if (!host) throw new SsrfError('invalid', 'That link has no host name. Paste the full web address.');
  if (host.startsWith('[') || net.isIPv4(host)) {
    const t = addressTier(host);
    if (t === 2) throw new SsrfError('address', NEVER_MESSAGE);
    if (t === 1 && !allow) throw new SsrfError('address', PRIVATE_MESSAGE);
    return u;
  }
  let end = host.length;
  while (end > 0 && host.charCodeAt(end - 1) === 46) end--; // 'localhost.' is still localhost
  if (!allow && isPrivateName(host.slice(0, end))) throw new SsrfError('host', PRIVATE_MESSAGE);
  return u;
}
