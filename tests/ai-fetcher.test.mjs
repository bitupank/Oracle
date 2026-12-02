// Tests for the safe link-fetching layer: server/lib/ssrf.mjs, robots.mjs and fetcher.mjs.
// Only loopback mock servers are used (allowPrivate:true for the happy paths) and DNS answers are stubbed through the `lookup` option.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { isBlockedAddress, createGuardedLookup, assertSafeUrl } from '../server/lib/ssrf.mjs';
import { createRobotsChecker, parseRobots, robotsAllows } from '../server/lib/robots.mjs';
import { fetchResource, FetchError, graphShareUrl, clearTokenCache } from '../server/lib/fetcher.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- helpers ----------
// A loopback mock server. Every request is logged ({method, url, headers, body}) before the handler runs.
async function serve(t, handler, { tls } = {}) {
  const log = [];
  const sockets = new Set();
  const onRequest = (req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const entry = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') };
      log.push(entry);
      handler(req, res, entry);
    });
  };
  const server = tls ? https.createServer(tls, onRequest) : http.createServer(onRequest);
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  t.after(async () => {
    for (const s of sockets) s.destroy();
    await new Promise((resolve) => server.close(resolve));
  });
  return { log, port, sockets, origin: `${tls ? 'https' : 'http'}://127.0.0.1:${port}` };
}

const send = (res, status, body = '', headers = {}) => {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers });
  res.end(body);
};
const sendJson = (res, status, obj, headers = {}) => send(res, status, JSON.stringify(obj), { 'content-type': 'application/json', ...headers });
const redirect = (res, location, status = 302) => send(res, status, '', { location });

async function failure(promise) {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof FetchError, `expected a FetchError but got: ${e && e.stack}`);
    return e;
  }
  return assert.fail('expected the fetch to fail');
}

// A dns.lookup stand-in: answers[hostname] is a list of address strings. Honours options.family like the real resolver.
const stubDns = (answers, calls = []) => (host, opts, cb) => {
  calls.push({ host, all: opts && opts.all, family: opts && opts.family });
  const list = answers[host];
  if (!list) return cb(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' }));
  const want = opts && opts.family;
  const out = list.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })).filter((e) => !want || e.family === want);
  return opts && opts.all ? cb(null, out) : cb(null, out[0] && out[0].address, out[0] && out[0].family);
};

const callLookup = (lookup, ...args) => new Promise((resolve) => lookup(...args, (...result) => resolve(result)));

// ---------- ssrf: addresses ----------
test('canonical private and loopback addresses are blocked', () => {
  for (const ip of ['10.0.0.1', '127.0.0.1', '::1']) assert.equal(isBlockedAddress(ip), true);
});

test('isBlockedAddress lets public IPv4 neighbours of those ranges through', () => {
  const open = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '126.255.255.255', '128.0.0.1',
    '169.253.255.255', '169.255.0.0', '172.15.255.255', '172.32.0.0', '192.0.1.1', '192.167.255.255', '192.169.0.0', '198.17.255.255', '198.20.0.0', '223.255.255.255'];
  for (const ip of open) assert.equal(isBlockedAddress(ip), false, ip);
});

test('a canonical public IPv6 address is allowed', () => {
  assert.equal(isBlockedAddress('2606:4700:4700::1111'), false);
});

test('isBlockedAddress fails closed for anything that is not a canonical IP literal', () => {
  const junk = ['', 'not an address', '300.1.1.1'];
  for (const ip of junk) assert.equal(isBlockedAddress(ip), true, String(ip));
  assert.equal(isBlockedAddress('[::1]'), true);
  assert.equal(isBlockedAddress('[2606:4700:4700::1111]'), false);
});

// ---------- ssrf: URLs ----------
test('assertSafeUrl accepts public http(s) URLs and returns the normalized URL', () => {
  assert.equal(assertSafeUrl('HTTP://Example.COM:80/a b?x=1#frag').href, 'http://example.com/a%20b?x=1#frag');
  assert.equal(assertSafeUrl('  https://example.com:8443/doc.pdf  ').port, '8443');
  assert.equal(assertSafeUrl('https://bücher.example/').hostname, 'xn--bcher-kva.example');
  assert.equal(assertSafeUrl('https://example.com./x').hostname, 'example.com.');
  assert.equal(assertSafeUrl('http://[2606:4700:4700::1111]/').hostname, '[2606:4700:4700::1111]');
  assert.equal(assertSafeUrl('http://8.8.8.8/').hostname, '8.8.8.8');
});

test('assertSafeUrl rejects local-looking names, bad schemes, credentials and junk', () => {
  for (const url of ['http://localhost/', 'http://LOCALHOST:3000/', 'http://localhost./', 'http://app.localhost/', 'http://printer.local/', 'http://db.internal/',
    'http://intranet/', 'http://wiki/', 'http://router.lan/', 'http://nas.home.arpa/', 'http://host.localdomain/']) {
    assert.throws(() => assertSafeUrl(url), (e) => e.code === 'ESSRF' && e.reason === 'host', url);
  }
  for (const url of ['ftp://example.test/guide', 'urn:fixture:guide']) {
    assert.throws(() => assertSafeUrl(url), (e) => e.code === 'ESSRF' && e.reason === 'scheme', url);
  }
  for (const url of ['https://user:pw@example.com/', 'https://user@example.com/']) {
    assert.throws(() => assertSafeUrl(url), (e) => e.reason === 'credentials' && /source settings/.test(e.message), url);
  }
  for (const url of ['', '   ', 'not a url', 'http://', 'http://[::1', 'http://exa mple.com/', `https://example.com/${'a'.repeat(9000)}`, null, undefined]) {
    assert.throws(() => assertSafeUrl(url), (e) => e.code === 'ESSRF' && e.reason === 'invalid', String(url).slice(0, 40));
  }
});

// ---------- ssrf: guarded lookup ----------
test('a private DNS answer is rejected by the guarded resolver', async () => {
  const lookup = createGuardedLookup({ resolve: stubDns({ 'fixture.example.test': ['10.0.0.1'] }) });
  const [err] = await callLookup(lookup, 'fixture.example.test', { all: true });
  assert.equal(err?.code, 'ESSRF');
});

test('guarded lookup passes a public answer through in every callback shape and always resolves all addresses', async () => {
  const calls = [];
  const lookup = createGuardedLookup({ resolve: stubDns({ 'site.example.test': ['93.184.216.34', '2606:4700:4700::1111'] }, calls) });
  assert.deepEqual(await callLookup(lookup, 'site.example.test', { all: true }), [null, [{ address: '93.184.216.34', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }]]);
  assert.deepEqual(await callLookup(lookup, 'site.example.test', {}), [null, '93.184.216.34', 4]);
  assert.deepEqual(await callLookup(lookup, 'site.example.test'), [null, '93.184.216.34', 4]);
  assert.deepEqual(await callLookup(lookup, 'site.example.test', 6), [null, '2606:4700:4700::1111', 6]);
  assert.deepEqual(await callLookup(lookup, 'site.example.test', { family: 'IPv4', all: true }), [null, [{ address: '93.184.216.34', family: 4 }]]);
  assert.ok(calls.length >= 5 && calls.every((c) => c.all === true), 'the resolver is always asked for every address');
});

test('guarded lookup passes DNS failures through and treats an empty answer as not found', async () => {
  const lookup = createGuardedLookup({ resolve: stubDns({ 'empty.example.test': [] }) });
  const [missing] = await callLookup(lookup, 'nothere.example.test', { all: true });
  assert.equal(missing.code, 'ENOTFOUND');
  const [empty] = await callLookup(lookup, 'empty.example.test', { all: true });
  assert.equal(empty.code, 'ENOTFOUND');
  const thrower = createGuardedLookup({ resolve: () => { throw new Error('resolver crashed'); } });
  const [crashed] = await callLookup(thrower, 'x.example.test', { all: true });
  assert.match(crashed.message, /resolver crashed/);
});

// ---------- fetcher: basics ----------
test('fetchResource returns body, validators and headers, and sends a polite request', async (t) => {
  const srv = await serve(t, (req, res) => send(res, 200, 'hello world', {
    'content-type': 'text/html; charset=utf-8', etag: '"abc"', 'last-modified': 'Wed, 21 Oct 2026 07:28:00 GMT', 'set-cookie': 'sid=1; HttpOnly', 'x-custom': 'yes',
  }));
  const r = await fetchResource(`${srv.origin}/page?x=1#frag`, { allowPrivate: true, headers: { 'accept-language': 'th' } });
  assert.equal(r.status, 200);
  assert.equal(r.notModified, false);
  assert.ok(Buffer.isBuffer(r.bytes));
  assert.equal(r.bytes.toString(), 'hello world');
  assert.equal(r.contentType, 'text/html; charset=utf-8');
  assert.equal(r.etag, '"abc"');
  assert.equal(r.lastModified, 'Wed, 21 Oct 2026 07:28:00 GMT');
  assert.equal(r.finalUrl, `${srv.origin}/page?x=1`);
  assert.equal(r.redirected, false);
  assert.equal(r.truncated, false);
  assert.equal(r.headers['x-custom'], 'yes');
  assert.equal(r.headers['set-cookie'], undefined, 'cookies set by other sites are not handed to callers');
  const seen = srv.log[0];
  assert.equal(seen.method, 'GET');
  assert.equal(seen.url, '/page?x=1');
  assert.equal(seen.headers['user-agent'], 'PropertyGuruOracle/1 (+knowledge-refresh)');
  assert.equal(seen.headers['accept-encoding'], 'gzip, deflate, br');
  assert.equal(seen.headers['accept-language'], 'th');
  assert.equal(seen.headers.host, `127.0.0.1:${srv.port}`);
  assert.equal(seen.headers.authorization, undefined);
  assert.equal(seen.headers.cookie, undefined);
  await fetchResource(srv.origin, { allowPrivate: true, userAgent: 'TestBot/9' });
  assert.equal(srv.log[1].headers['user-agent'], 'TestBot/9');
  assert.equal(srv.log[1].url, '/');
});

test('a missing content-type is an empty string and missing validators are null', async (t) => {
  const srv = await serve(t, (req, res) => { res.writeHead(200); res.end('x'); });
  const r = await fetchResource(srv.origin, { allowPrivate: true });
  assert.equal(r.contentType, '');
  assert.equal(r.etag, null);
  assert.equal(r.lastModified, null);
});

test('conditional GET sends the validators and reports 304 as notModified', async (t) => {
  const srv = await serve(t, (req, res) => {
    if (req.url === '/lm') return req.headers['if-modified-since'] ? send(res, 304) : send(res, 200, 'body');
    if (req.url === '/always304') return send(res, 304);
    return req.headers['if-none-match'] === '"v1"' ? send(res, 304, '', { etag: '"v1"' }) : send(res, 200, 'fresh', { etag: '"v2"', 'last-modified': 'Thu, 01 Jan 2026 00:00:00 GMT' });
  });
  const same = await fetchResource(`${srv.origin}/doc`, { allowPrivate: true, etag: '"v1"', lastModified: 'Wed, 01 Jan 2025 00:00:00 GMT' });
  assert.equal(same.status, 304);
  assert.equal(same.notModified, true);
  assert.equal(same.bytes.length, 0);
  assert.equal(same.etag, '"v1"');
  assert.equal(same.lastModified, 'Wed, 01 Jan 2025 00:00:00 GMT', 'the validator that was sent is kept when the 304 omits it');
  assert.equal(srv.log[0].headers['if-none-match'], '"v1"');
  assert.equal(srv.log[0].headers['if-modified-since'], 'Wed, 01 Jan 2025 00:00:00 GMT');
  const changed = await fetchResource(`${srv.origin}/doc`, { allowPrivate: true, etag: '"old"' });
  assert.equal(changed.notModified, false);
  assert.equal(changed.status, 200);
  assert.equal(changed.etag, '"v2"');
  assert.equal(changed.bytes.toString(), 'fresh');
  const lm = await fetchResource(`${srv.origin}/lm`, { allowPrivate: true, lastModified: 'Wed, 01 Jan 2025 00:00:00 GMT' });
  assert.equal(lm.notModified, true);
  const e = await failure(fetchResource(`${srv.origin}/always304`, { allowPrivate: true }));
  assert.equal(e.code, 'status');
  assert.match(e.message, /not modified/i);
});

test('HTTP errors become plain-language FetchErrors with retry hints', async (t) => {
  const srv = await serve(t, (req, res) => {
    const code = Number(req.url.slice(1));
    const headers = code === 429 ? { 'retry-after': '120' } : code === 503 ? { 'retry-after': 'Wed, 21 Oct 2099 07:28:00 GMT' } : {};
    send(res, code, 'nope', headers);
  });
  const get = (code) => failure(fetchResource(`${srv.origin}/${code}`, { allowPrivate: true }));
  let e = await get(404);
  assert.equal(e.code, 'status');
  assert.equal(e.status, 404);
  assert.match(e.message, /not found/);
  assert.equal((await get(410)).status, 410);
  e = await get(429);
  assert.equal(e.code, 'status');
  assert.equal(e.retryAfterMs, 120_000);
  assert.match(e.message, /try again later/i);
  e = await get(503);
  assert.ok(e.retryAfterMs > 1000 * 60 * 60, 'an HTTP-date Retry-After is converted to milliseconds');
  e = await get(500);
  assert.match(e.message, /try again later/i);
  assert.match((await get(418)).message, /refused/);
  e = await get(300);
  assert.equal(e.code, 'status');
  assert.match(e.message, /redirect/);
});

test('401 and 403 are login_required and tell the member what to do next', async (t) => {
  const srv = await serve(t, (req, res) => send(res, Number(req.url.slice(1)), 'private'));
  for (const code of [401, 403]) {
    const e = await failure(fetchResource(`${srv.origin}/${code}`, { allowPrivate: true }));
    assert.equal(e.code, 'login_required');
    assert.equal(e.status, code);
    assert.match(e.message, /source settings/);
    assert.match(e.message, /clipper bookmarklet/);
    assert.match(e.message, /upload/);
    assert.doesNotMatch(e.message, /\bat\s+\S+:\d+|stack|ESSRF/);
  }
  const e = await failure(fetchResource(`${srv.origin}/401`, { allowPrivate: true, auth: { type: 'bearer', token: 'tok-123-secret' } }));
  assert.equal(e.code, 'login_required');
  assert.match(e.message, /not accepted/);
  assert.match(e.message, /clipper/);
  assert.doesNotMatch(e.message, /tok-123-secret/, 'secrets never appear in error text');
});

// ---------- fetcher: SSRF ----------
test('fetching a local-only URL is refused before opening a socket', async (t) => {
  const srv = await serve(t, (_req, res) => res.end('unused'));
  assert.equal((await failure(fetchResource(srv.origin))).code, 'blocked');
  assert.equal(srv.log.length, 0);
});

test('the socket connects to the address the guarded lookup validated, resolved once per connection', async (t) => {
  const srv = await serve(t, (req, res) => send(res, 200, `host=${req.headers.host}`));
  const calls = [];
  const lookup = stubDns({ 'files.example.test': ['127.0.0.1'] }, calls);
  const r = await fetchResource(`http://files.example.test:${srv.port}/a`, { allowPrivate: true, lookup });
  assert.equal(r.bytes.toString(), `host=files.example.test:${srv.port}`, 'the name is not resolvable anywhere else, so the stub answer was the connection target');
  assert.deepEqual(calls.map((c) => [c.host, c.all]), [['files.example.test', true]]);
  const before = srv.log.length;
  const e = await failure(fetchResource(`http://files.example.test:${srv.port}/a`, { lookup }));
  assert.equal(e.code, 'blocked');
  assert.equal(srv.log.length, before, 'refused answers never turn into a connection');
});

test('public to private redirects are refused under the default policy (transport stub, no sockets)', async () => {
  const targets = ['http://localhost/'];
  for (const target of targets) {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      return { status: 302, headers: { location: target } };
    };
    const e = await failure(fetchResource('http://public.example.test/start', { fetchImpl }));
    assert.equal(e.code, 'blocked', target);
    assert.deepEqual(calls, ['http://public.example.test/start'], target);
  }
});

// ---------- fetcher: redirects and credentials ----------
test('redirects are followed with relative locations resolved and fragments dropped', async (t) => {
  const srv = await serve(t, (req, res) => {
    if (req.url === '/a') return redirect(res, '/b#frag', 301);
    if (req.url === '/b') return redirect(res, 'c/d', 307);
    if (req.url === '/c/d') return send(res, 200, 'arrived');
    return send(res, 404);
  });
  const r = await fetchResource(`${srv.origin}/a`, { allowPrivate: true });
  assert.equal(r.bytes.toString(), 'arrived');
  assert.equal(r.redirected, true);
  assert.equal(r.finalUrl, `${srv.origin}/c/d`);
  assert.deepEqual(srv.log.map((l) => l.url), ['/a', '/b', '/c/d']);
});

test('redirect chains and loops are capped by maxRedirects', async (t) => {
  const srv = await serve(t, (req, res) => {
    if (req.url === '/nolocation') return send(res, 302);
    if (req.url === '/badlocation') return redirect(res, 'http://[broken');
    return redirect(res, `/hop${Number(/(\d+)$/.exec(req.url)[1]) + 1}`);
  });
  let e = await failure(fetchResource(`${srv.origin}/hop0`, { allowPrivate: true, maxRedirects: 3 }));
  assert.equal(e.code, 'status');
  assert.match(e.message, /more than 3 redirects/);
  assert.match(e.message, /sign-in loop/);
  assert.equal(srv.log.length, 4, 'the first request plus three followed redirects');
  srv.log.length = 0;
  e = await failure(fetchResource(`${srv.origin}/hop0`, { allowPrivate: true }));
  assert.equal(srv.log.length, 6, 'five redirects are followed by default');
  srv.log.length = 0;
  e = await failure(fetchResource(`${srv.origin}/hop0`, { allowPrivate: true, maxRedirects: 0 }));
  assert.equal(e.code, 'status');
  assert.equal(srv.log.length, 1);
  assert.equal((await failure(fetchResource(`${srv.origin}/nolocation`, { allowPrivate: true }))).code, 'status');
  e = await failure(fetchResource(`${srv.origin}/badlocation`, { allowPrivate: true }));
  assert.equal(e.code, 'status');
  assert.match(e.message, /redirect/);
});

const echo = (req, res) => sendJson(res, 200, {
  authorization: req.headers.authorization, cookie: req.headers.cookie, apiKey: req.headers['x-api-key'], team: req.headers['x-team-token'],
  lang: req.headers['accept-language'], ua: req.headers['user-agent'],
});

test('credentials stay on their own origin: same-origin redirects keep them, cross-origin redirects drop them', async (t) => {
  const b = await serve(t, echo);
  const a = await serve(t, (req, res) => {
    if (req.url === '/same') return redirect(res, '/landing');
    if (req.url === '/cross') return redirect(res, `${b.origin}/landing`);
    if (req.url === '/proto-relative') return redirect(res, `//127.0.0.1:${b.port}/landing`);
    return echo(req, res);
  });
  const cases = [
    [{ type: 'bearer', token: 'tok-secret' }, 'authorization', 'Bearer tok-secret'],
    [{ type: 'basic', username: 'ann', password: 'pw:1' }, 'authorization', `Basic ${Buffer.from('ann:pw:1').toString('base64')}`],
    [{ type: 'header', name: 'X-Api-Key', value: 'k-123' }, 'apiKey', 'k-123'],
    [{ type: 'cookie', value: 'sid=abc' }, 'cookie', 'sid=abc'],
  ];
  for (const [auth, field, expected] of cases) {
    const kept = JSON.parse((await fetchResource(`${a.origin}/same`, { allowPrivate: true, auth })).bytes);
    assert.equal(kept[field], expected, `${auth.type} survives a same-origin redirect`);
    for (const path of ['/cross', '/proto-relative']) {
      const r = await fetchResource(`${a.origin}${path}`, { allowPrivate: true, auth });
      const got = JSON.parse(r.bytes);
      assert.equal(r.status, 200);
      assert.equal(r.redirected, true);
      assert.equal(got[field], undefined, `${auth.type} must not follow ${path} to another origin`);
      assert.equal(got.ua, 'PropertyGuruOracle/1 (+knowledge-refresh)');
    }
  }
  for (const entry of b.log) {
    for (const name of ['authorization', 'cookie', 'x-api-key']) assert.equal(entry.headers[name], undefined, `${name} reached the other origin`);
  }
});

test('custom caller headers are treated as credentials unless they are plainly harmless', async (t) => {
  const b = await serve(t, echo);
  const a = await serve(t, (req, res) => (req.url === '/cross' ? redirect(res, `${b.origin}/x`) : req.url === '/same' ? redirect(res, '/x') : echo(req, res)));
  const opts = { allowPrivate: true, headers: { 'X-Team-Token': 'team-1', 'Accept-Language': 'th', Authorization: 'Token custom' } };
  const same = JSON.parse((await fetchResource(`${a.origin}/same`, opts)).bytes);
  assert.deepEqual([same.team, same.lang, same.authorization], ['team-1', 'th', 'Token custom']);
  const cross = JSON.parse((await fetchResource(`${a.origin}/cross`, opts)).bytes);
  assert.deepEqual([cross.team, cross.lang, cross.authorization], [undefined, 'th', undefined]);
});

test('query-string credentials are re-applied on same-origin redirects only and never appear in finalUrl', async (t) => {
  const b = await serve(t, (req, res) => send(res, 200, req.url));
  const a = await serve(t, (req, res) => {
    if (req.url.startsWith('/same')) return redirect(res, '/landing?x=1');
    if (req.url.startsWith('/cross')) return redirect(res, `${b.origin}/landing?x=1`);
    return send(res, 200, req.url);
  });
  const auth = { type: 'query', name: 'key', value: 's3cr3t value' };
  const direct = await fetchResource(`${a.origin}/doc?a=1&b=%20x`, { allowPrivate: true, auth });
  assert.equal(direct.bytes.toString(), '/doc?a=1&b=%20x&key=s3cr3t%20value', 'the existing query is kept byte for byte');
  assert.equal(direct.finalUrl, `${a.origin}/doc?a=1&b=%20x`);
  const same = await fetchResource(`${a.origin}/same`, { allowPrivate: true, auth });
  assert.equal(same.bytes.toString(), '/landing?x=1&key=s3cr3t%20value');
  assert.doesNotMatch(same.finalUrl, /s3cr3t/);
  const cross = await fetchResource(`${a.origin}/cross`, { allowPrivate: true, auth });
  assert.equal(cross.bytes.toString(), '/landing?x=1');
  assert.doesNotMatch(cross.finalUrl, /s3cr3t/);
  const dup = await fetchResource(`${a.origin}/doc?key=old&a=1`, { allowPrivate: true, auth });
  assert.equal(dup.bytes.toString(), '/doc?a=1&key=s3cr3t%20value', 'the saved credential replaces a parameter with the same name');
});

test('a login wall behind a cross-origin redirect explains that credentials were not forwarded', async (t) => {
  const b = await serve(t, (req, res) => send(res, 401, 'sign in'));
  const a = await serve(t, (req, res) => redirect(res, `${b.origin}/login`));
  const e = await failure(fetchResource(`${a.origin}/doc`, { allowPrivate: true, auth: { type: 'bearer', token: 'tok-secret' } }));
  assert.equal(e.code, 'login_required');
  assert.match(e.message, /different address/);
  assert.match(e.message, /never sent to another site/);
  assert.match(e.message, /clipper/);
  assert.doesNotMatch(e.message, /tok-secret/);
});

test('https to http redirects are refused; saved credentials never travel over plain http; http to https upgrades are followed', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, authorization: init.headers.authorization });
    if (url === 'https://secure.example.test/a') return { status: 302, headers: { location: 'http://secure.example.test/b' } };
    if (url === 'http://plain.example.test/a') return { status: 301, headers: { location: 'https://plain.example.test/a' } };
    if (url === 'https://plain.example.test/a') return { status: 200, headers: { 'content-type': 'text/plain' }, bytes: 'upgraded' };
    return { status: 404, headers: {} };
  };
  const auth = { type: 'bearer', token: 't-1' };
  const e = await failure(fetchResource('https://secure.example.test/a', { fetchImpl, auth }));
  assert.equal(e.code, 'blocked');
  assert.match(e.message, /secure/);
  assert.equal(seen.length, 1, 'the insecure hop was never requested');
  const plain = await failure(fetchResource('http://plain.example.test/a', { fetchImpl, auth }));
  assert.equal(plain.code, 'blocked');
  assert.match(plain.message, /plain http:\/\//);
  assert.doesNotMatch(plain.message, /t-1/);
  assert.equal(seen.length, 1, 'nothing was sent over plain http with the credentials');
  const r = await fetchResource('http://plain.example.test/a', { fetchImpl });
  assert.equal(r.bytes.toString(), 'upgraded');
  assert.equal(r.finalUrl, 'https://plain.example.test/a');
  assert.deepEqual(seen.slice(1).map((s) => s.authorization), [undefined, undefined]);
});

test('credentials over plain http are only allowed to internal hosts, and only when private addresses are allowed', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push({ url, authorization: init.headers.authorization }); return { status: 200, headers: { 'content-type': 'text/plain' }, bytes: 'ok' }; };
  const auth = { type: 'bearer', token: 't-2' };
  assert.equal((await failure(fetchResource('http://intranet.local/doc', { fetchImpl, auth }))).code, 'blocked', 'private hosts stay blocked unless the operator allows them');
  assert.equal((await failure(fetchResource('http://api.example.test/doc', { fetchImpl, auth, allowPrivate: true }))).code, 'blocked', 'a public host is never sent credentials over http');
  assert.equal(seen.length, 0);
  const r = await fetchResource('http://intranet.local/doc', { fetchImpl, auth, allowPrivate: true });
  assert.equal(r.bytes.toString(), 'ok');
  assert.equal(seen[0].authorization, 'Bearer t-2');
  const q = await failure(fetchResource('http://api.example.test/doc', { fetchImpl, auth: { type: 'query', name: 'key', value: 'k' }, allowPrivate: true }));
  assert.equal(q.code, 'blocked', 'query credentials are credentials too');
});

test('reserved header names cannot be used as credentials, so a link cannot pose as a proxy', async () => {
  const fetchImpl = async () => ({ status: 200, headers: { 'content-type': 'text/plain' }, bytes: 'ok' });
  for (const name of ['X-Forwarded-User', 'x-forwarded-for', 'Forwarded', 'X-Real-IP', 'X-MS-CLIENT-PRINCIPAL', 'x-ms-client-principal-name', 'X-Auth-Request-Email', 'Sec-Fetch-Site', 'Origin', 'cf-connecting-ip', 'x-oracle-client']) {
    const e = await failure(fetchResource('https://example.test/a', { fetchImpl, auth: { type: 'header', name, value: 'admin@example.com' } }));
    assert.equal(e.code, 'unsupported', name);
    assert.match(e.message, /reserved/, name);
  }
  const caller = await failure(fetchResource('https://example.test/a', { fetchImpl, headers: { 'x-forwarded-email': 'admin@example.com' } }));
  assert.equal(caller.code, 'unsupported', 'the same rule covers headers passed by code');
  const fine = await fetchResource('https://example.test/a', { fetchImpl, auth: { type: 'header', name: 'X-Api-Key', value: 'k' } });
  assert.equal(fine.bytes.toString(), 'ok');
});

test('the identity headers an operator told the server to trust are reserved at fetch time too, not only when a source is saved', async () => {
  const seen = [];
  const fetchImpl = async (_url, init) => { seen.push(init.headers); return { status: 200, headers: { 'content-type': 'text/plain' }, bytes: 'ok' }; };
  const reservedHeaders = ['X-Corp-User', 'x_corp_mail'];
  for (const name of ['x-corp-user', 'X_CORP_USER', 'X-Corp-Mail']) {
    const e = await failure(fetchResource('https://example.test/a', { fetchImpl, reservedHeaders, auth: { type: 'header', name, value: 'admin' } }));
    assert.equal(e.code, 'unsupported', name);
  }
  const viaHeaders = await failure(fetchResource('https://example.test/a', { fetchImpl, reservedHeaders, headers: { 'X-Corp-User': 'admin' } }));
  assert.equal(viaHeaders.code, 'unsupported');
  assert.equal(seen.length, 0, 'nothing was sent');
  assert.equal((await fetchResource('https://example.test/a', { fetchImpl, reservedHeaders, auth: { type: 'header', name: 'X-Api-Key', value: 'k' } })).bytes.toString(), 'ok');
});

test('the OAuth client secret is never sent over plain http to a public host, whichever way it is sent', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push({ url, body: init.body, authorization: init.headers.authorization }); return { status: 200, headers: { 'content-type': 'application/json' }, bytes: JSON.stringify({ access_token: 'tok', token_type: 'bearer', expires_in: 3600 }) }; };
  clearTokenCache();
  for (const clientAuth of ['post', 'basic', undefined]) {
    const e = await failure(fetchResource('https://api.example.com/x', { fetchImpl, allowPrivate: true, auth: { type: 'oauth_client_credentials', tokenUrl: 'http://login.example.com/token', clientId: 'c', clientSecret: 'TOP-SECRET-123', clientAuth } }));
    assert.equal(e.code, 'blocked', String(clientAuth));
    assert.match(e.message, /https/);
    assert.ok(!e.message.includes('TOP-SECRET-123'));
  }
  assert.equal(seen.length, 0, 'no request was made, so the secret never left');
  // an internal sign-in service over http is still fine when private addresses are allowed, and is refused when they are not
  clearTokenCache();
  const ok = await fetchResource('https://api.example.com/x', { fetchImpl, allowPrivate: true, auth: { type: 'oauth_client_credentials', tokenUrl: 'http://127.0.0.1:9/token', clientId: 'c', clientSecret: 's' } }).then(() => null, (e) => e);
  assert.ok(seen.some((r) => r.url === 'http://127.0.0.1:9/token'), ok && ok.message);
  const off = await failure(fetchResource('https://api.example.com/x', { fetchImpl, auth: { type: 'oauth_client_credentials', tokenUrl: 'http://127.0.0.1:9/token', clientId: 'c', clientSecret: 's2' } }));
  assert.equal(off.code, 'blocked');
});

test('fetchImpl accepts a fetch-style Response and still enforces the size cap', async () => {
  const fetchImpl = async () => new Response('hi there', { status: 200, headers: { 'content-type': 'text/plain', etag: '"r1"' } });
  const r = await fetchResource('http://api.example.test/x', { fetchImpl });
  assert.equal(r.bytes.toString(), 'hi there');
  assert.equal(r.contentType, 'text/plain');
  assert.equal(r.etag, '"r1"');
  const e = await failure(fetchResource('http://api.example.test/x', { fetchImpl, maxBytes: 4 }));
  assert.equal(e.code, 'too_large');
});

// ---------- fetcher: body limits and cancellation ----------
const closedPromise = () => {
  let mark;
  const closed = new Promise((resolve) => { mark = resolve; });
  return { mark, settled: () => Promise.race([closed.then(() => 'closed'), sleep(3000).then(() => 'still open')]) };
};

test('short compressed text is subject to the same decoded byte cap as plain text', async (t) => {
  const sample = 'A small sample for checking the decoded byte limit. '.repeat(3);
  const bytes = zlib.gzipSync(sample);
  const srv = await serve(t, (_req, res) => send(res, 200, bytes, { 'content-encoding': 'gzip' }));
  assert.ok(bytes.length < Buffer.byteLength(sample) - 1);
  const read = (maxBytes) => fetchResource(srv.origin, { allowPrivate: true, maxBytes });
  assert.equal((await read(Buffer.byteLength(sample))).bytes.toString(), sample);
  assert.equal((await failure(read(Buffer.byteLength(sample) - 1))).code, 'too_large');
});

test('a declared Content-Length over the cap is refused before the body is read', async (t) => {
  const hangup = closedPromise();
  const srv = await serve(t, (req, res) => {
    res.writeHead(200, { 'content-length': '32' });
    res.write('partial');
    res.on('close', hangup.mark);
  });
  const e = await failure(fetchResource(srv.origin, { allowPrivate: true, maxBytes: 8 }));
  assert.equal(e.code, 'too_large');
  assert.equal(await hangup.settled(), 'closed');
});

test('the cap is exact for declared and chunked bodies', async (t) => {
  const srv = await serve(t, (req, res) => {
    const n = req.url.endsWith('/1001') ? 1001 : 1000;
    if (req.url.startsWith('/chunked/')) {
      res.writeHead(200);
      res.write('x'.repeat(600));
      return res.end('x'.repeat(n - 600));
    }
    return send(res, 200, 'x'.repeat(n));
  });
  for (const kind of ['plain', 'chunked']) {
    assert.equal((await fetchResource(`${srv.origin}/${kind}/1000`, { allowPrivate: true, maxBytes: 1000 })).bytes.length, 1000, kind);
    assert.equal((await failure(fetchResource(`${srv.origin}/${kind}/1001`, { allowPrivate: true, maxBytes: 1000 }))).code, 'too_large', kind);
  }
});

test('gzip, deflate, br, stacked and identity encodings decode; odd or damaged ones fail clearly', async (t) => {
  const text = 'layered content '.repeat(200);
  const bodies = {
    '/gzip': [zlib.gzipSync(text), 'gzip'],
    '/xgzip': [zlib.gzipSync(text), 'x-gzip'],
    '/deflate': [zlib.deflateSync(text), 'deflate'],
    '/br': [zlib.brotliCompressSync(text), 'br'],
    '/stacked': [zlib.gzipSync(zlib.deflateSync(text)), 'deflate, gzip'],
    '/identity': [Buffer.from(text), 'identity'],
    '/zstd': [Buffer.from('x'), 'zstd'],
    '/many': [Buffer.from('x'), 'gzip, gzip, gzip, gzip'],
    '/corrupt': [Buffer.from('definitely not gzip data'), 'gzip'],
    '/truncated': [zlib.gzipSync(text).subarray(0, 40), 'gzip'],
  };
  const srv = await serve(t, (req, res) => send(res, 200, bodies[req.url][0], { 'content-encoding': bodies[req.url][1] }));
  const get = (p) => fetchResource(`${srv.origin}${p}`, { allowPrivate: true });
  for (const p of ['/gzip', '/xgzip', '/deflate', '/br', '/stacked', '/identity']) assert.equal((await get(p)).bytes.toString(), text, p);
  let e = await failure(get('/zstd'));
  assert.equal(e.code, 'unsupported');
  assert.match(e.message, /zstd/);
  assert.equal((await failure(get('/many'))).code, 'unsupported');
  for (const p of ['/corrupt', '/truncated']) {
    e = await failure(get(p));
    assert.equal(e.code, 'network', p);
    assert.match(e.message, /could not unpack/, p);
  }
});

test('a body cut short by the server is an error, never a partial result', async (t) => {
  const srv = await serve(t, (req, res) => {
    res.writeHead(200, { 'content-length': '100', 'content-type': 'text/plain' });
    res.write('only ten b');
    setTimeout(() => res.destroy(), 20);
  });
  const e = await failure(fetchResource(srv.origin, { allowPrivate: true }));
  assert.equal(e.code, 'network');
  assert.match(e.message, /cut off/);
});

// ---------- fetcher: timeouts and cancellation ----------
test('idle timeout: a server that goes quiet is dropped after idleTimeoutMs although the total budget is large', async (t) => {
  for (const phase of ['after headers', 'before headers']) {
    const hangup = closedPromise();
    const srv = await serve(t, (req, res) => {
      if (phase === 'after headers') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.write('partial');
      }
      res.on('close', hangup.mark);
    });
    const started = Date.now();
    const e = await failure(fetchResource(srv.origin, { allowPrivate: true, timeoutMs: 30_000, idleTimeoutMs: 200 }));
    assert.equal(e.code, 'timeout', phase);
    assert.match(e.message, /stopped responding/);
    assert.ok(Date.now() - started < 3000, phase);
    assert.equal(await hangup.settled(), 'closed', phase);
  }
});

test('a total deadline can end a request before the idle timeout', async (t) => {
  const srv = await serve(t, (_req, res) => {
    res.writeHead(200);
    res.write('a');
    const timer = setTimeout(() => res.end('b'), 1000);
    res.once('close', () => clearTimeout(timer));
  });
  const e = await failure(fetchResource(srv.origin, { allowPrivate: true, timeoutMs: 200, idleTimeoutMs: 800 }));
  assert.equal(e.code, 'timeout');
  assert.match(e.message, /too slow/);
});

test('a DNS lookup that never answers hits the idle timeout', async () => {
  const e = await failure(fetchResource('http://slow-dns.example.test/', { lookup: () => {}, allowPrivate: true, timeoutMs: 5000, idleTimeoutMs: 150 }));
  assert.equal(e.code, 'timeout');
});

test('an AbortSignal cancels the download and destroys the socket', async (t) => {
  const hangup = closedPromise();
  const srv = await serve(t, (req, res) => {
    res.writeHead(200);
    res.write('partial');
    res.on('close', hangup.mark);
  });
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 100);
  let e = await failure(fetchResource(srv.origin, { allowPrivate: true, signal: ac.signal }));
  assert.equal(e.code, 'network');
  assert.match(e.message, /cancelled/);
  assert.equal(await hangup.settled(), 'closed');
  e = await failure(fetchResource(srv.origin, { allowPrivate: true, signal: AbortSignal.timeout(100) }));
  assert.equal(e.code, 'timeout');
  const before = srv.log.length;
  await failure(fetchResource(srv.origin, { allowPrivate: true, signal: AbortSignal.abort() }));
  assert.equal(srv.log.length, before, 'an already-aborted signal never connects');
});

// ---------- fetcher: network and TLS errors ----------
test('connection problems map to plain-language errors', async () => {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  let e = await failure(fetchResource(`http://127.0.0.1:${port}/`, { allowPrivate: true }));
  assert.equal(e.code, 'network');
  assert.match(e.message, /refused the connection/);
  e = await failure(fetchResource('http://nowhere.example.test/', { lookup: stubDns({}), allowPrivate: true }));
  assert.equal(e.code, 'network');
  assert.match(e.message, /could not find nowhere\.example\.test/);
  assert.doesNotMatch(e.message, /ENOTFOUND|getaddrinfo/);
});

function makeCert() {
  const r = spawnSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', '/dev/stdout', '-out', '/dev/stdout',
    '-subj', '/CN=files.example.test', '-days', '3650', '-addext', 'subjectAltName=DNS:files.example.test'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return null;
  const key = /-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/.exec(r.stdout);
  const cert = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/.exec(r.stdout);
  return key && cert ? { key: key[0], cert: cert[0] } : null;
}
const pki = makeCert(); // a throwaway self-signed certificate for the TLS tests, never written to disk
const needsTls = { skip: pki ? false : 'openssl is not available to make a throwaway test certificate' };

test('speaking https to a plain http port is reported as a secure-connection problem', async (t) => {
  const srv = await serve(t, (req, res) => send(res, 200, 'plain'));
  const e = await failure(fetchResource(`https://127.0.0.1:${srv.port}/`, { allowPrivate: true }));
  assert.equal(e.code, 'tls');
  assert.match(e.message, /secure connection/);
});

test('https works end to end: guarded lookup, certificate check and host name match', needsTls, async (t) => {
  const srv = await serve(t, (req, res) => send(res, 200, 'secure hello'), { tls: pki });
  const calls = [];
  const lookup = stubDns({ 'files.example.test': ['127.0.0.1'], 'other.example.test': ['127.0.0.1'] }, calls);
  const url = (host) => `https://${host}:${srv.port}/doc`;
  const r = await fetchResource(url('files.example.test'), { allowPrivate: true, lookup, ca: pki.cert });
  assert.equal(r.bytes.toString(), 'secure hello');
  assert.deepEqual(calls.map((c) => c.host), ['files.example.test']);
  let e = await failure(fetchResource(url('files.example.test'), { allowPrivate: true, lookup }));
  assert.equal(e.code, 'tls', 'a certificate nobody vouches for is refused');
  e = await failure(fetchResource(url('other.example.test'), { allowPrivate: true, lookup, ca: pki.cert }));
  assert.equal(e.code, 'tls', 'a certificate for another host name is refused');
});

test('a real https server cannot redirect Oracle down to http', needsTls, async (t) => {
  const plain = await serve(t, (req, res) => send(res, 200, 'plain'));
  const srv = await serve(t, (req, res) => redirect(res, `${plain.origin}/x`), { tls: pki });
  const lookup = stubDns({ 'files.example.test': ['127.0.0.1'] });
  const e = await failure(fetchResource(`https://files.example.test:${srv.port}/`, { allowPrivate: true, lookup, ca: pki.cert }));
  assert.equal(e.code, 'blocked');
  assert.match(e.message, /secure/);
  assert.equal(plain.log.length, 0);
});

// ---------- fetcher: credential settings ----------
test('each auth type puts its credential where the contract says; none adds nothing', async (t) => {
  const srv = await serve(t, echo);
  const get = async (auth) => JSON.parse((await fetchResource(srv.origin, { allowPrivate: true, auth })).bytes);
  assert.equal((await get({ type: 'bearer', token: 'abc.def' })).authorization, 'Bearer abc.def');
  assert.equal((await get({ type: 'basic', username: 'josé', password: 'pässword' })).authorization, `Basic ${Buffer.from('josé:pässword', 'utf8').toString('base64')}`);
  assert.equal((await get({ type: 'header', name: 'X-Api-Key', value: 'k' })).apiKey, 'k');
  assert.equal((await get({ type: 'cookie', value: 'a=1; b=2' })).cookie, 'a=1; b=2');
  for (const auth of [undefined, null, { type: 'none' }]) {
    const seen = await get(auth);
    assert.deepEqual([seen.authorization, seen.cookie, seen.apiKey], [undefined, undefined, undefined]);
  }
});

test('bad credential or header settings are refused before anything is sent', async (t) => {
  const srv = await serve(t, echo);
  const badAuth = [
    [{ type: 'header', name: 'Host', value: 'evil.example' }, /managed by Oracle/],
    [{ type: 'header', name: 'Content-Length', value: '0' }, /managed by Oracle/],
    [{ type: 'header', name: 'Transfer-Encoding', value: 'chunked' }, /managed by Oracle/],
    [{ type: 'header', name: 'Connection', value: 'upgrade' }, /managed by Oracle/],
    [{ type: 'header', name: 'X-Sample', value: 'sample\ntext' }, /cannot be sent/],
    [{ type: 'header', name: 'X Key', value: 'v' }, /not a valid header name/],

    [{ type: 'bearer', token: 'a\nb' }, /cannot be sent/],
    [{ type: 'bearer' }, /missing/],
    [{ type: 'basic', username: 'a:b', password: 'x' }, /colon/],
    [{ type: 'basic', password: 'x' }, /missing/],
    [{ type: 'cookie', value: '' }, /missing/],
    [{ type: 'query', name: '', value: 'v' }, /missing/],
    [{ type: 'oauth_client_credentials', tokenUrl: 'https://x.example/token' }, /missing/],
    [{ type: 'ldap' }, /does not know the sign-in method/],
    ['bearer', /not valid/],
  ];
  for (const [auth, re] of badAuth) {
    const e = await failure(fetchResource(srv.origin, { allowPrivate: true, auth }));
    assert.equal(e.code, 'unsupported', JSON.stringify(auth));
    assert.match(e.message, re, JSON.stringify(auth));
  }
  for (const headers of [{ Host: 'sample.example.test' }, { 'Accept-Encoding': 'identity' }, { 'Bad Name': 'sample' }]) {
    assert.equal((await failure(fetchResource(srv.origin, { allowPrivate: true, headers }))).code, 'unsupported', JSON.stringify(headers));
  }

  assert.equal(srv.log.length, 0);
});

// ---------- fetcher: Microsoft Graph share links ----------
test('graphShareUrl follows the documented u!<base64url> encoding', () => {
  const content = (id) => `https://graph.microsoft.com/v1.0/shares/u!${id}/driveItem/content`;
  // expected values come from an independent implementation (Python base64, then strip "=", "/" -> "_", "+" -> "-")
  assert.equal(graphShareUrl('https://onedrive.live.com/redir?resid=1231244193912!12&authKey=1243123123'),
    content('aHR0cHM6Ly9vbmVkcml2ZS5saXZlLmNvbS9yZWRpcj9yZXNpZD0xMjMxMjQ0MTkzOTEyITEyJmF1dGhLZXk9MTI0MzEyMzEyMw'));
  // standard base64 of this link has "+", "/" and "==" padding
  assert.equal(graphShareUrl('https://contoso-my.sharepoint.com/:w:/g/personal/ann_contoso_com/EQ>>>?e=???~'),
    content('aHR0cHM6Ly9jb250b3NvLW15LnNoYXJlcG9pbnQuY29tLzp3Oi9nL3BlcnNvbmFsL2Fubl9jb250b3NvX2NvbS9FUT4-Pj9lPT8_P34'));
  assert.equal(graphShareUrl('  https://1drv.ms/w/s!AqX_9Pz?e=Z#section '), content('aHR0cHM6Ly8xZHJ2Lm1zL3cvcyFBcVhfOVB6P2U9Wg'), 'whitespace and the fragment are dropped');
  for (const bad of ['', 'not a url', 'http://contoso.sharepoint.com/x', 'ftp://x.example/f', null, undefined, `https://x.example/${'a'.repeat(9000)}`]) {
    assert.throws(() => graphShareUrl(bad), (e) => e instanceof FetchError && e.code === 'unsupported', String(bad).slice(0, 30));
  }
});

test('graph_share asks Graph with the bearer token and withholds it from the pre-signed download link', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, authorization: init.headers.authorization });
    if (url.startsWith('https://graph.microsoft.com/')) return { status: 302, headers: { location: 'https://contoso.sharepoint.com/_layouts/15/download.aspx?tempauth=presigned' } };
    return { status: 200, headers: { 'content-type': 'application/pdf' }, bytes: 'PDF bytes' };
  };
  const share = 'https://contoso.sharepoint.com/:b:/s/team/EbCdEf?e=xyz';
  const r = await fetchResource(share, { fetchImpl, auth: { type: 'graph_share', token: 'graph-token' } });
  assert.equal(r.bytes.toString(), 'PDF bytes');
  assert.deepEqual(seen.map((s) => [s.url, s.authorization]), [[graphShareUrl(share), 'Bearer graph-token'], ['https://contoso.sharepoint.com/_layouts/15/download.aspx?tempauth=presigned', undefined]]);
  assert.equal(r.finalUrl, 'https://contoso.sharepoint.com/_layouts/15/download.aspx', 'a pre-signed query string is not reported back');
  assert.equal(r.redirected, true);
  seen.length = 0;
  const direct = 'https://graph.microsoft.com/v1.0/shares/u!abc/driveItem/content';
  await fetchResource(direct, { fetchImpl, auth: { type: 'graph_share', token: 'graph-token' } });
  assert.equal(seen[0].url, direct, 'a Graph URL is used as given');
  for (const [url, auth] of [[share, { type: 'graph_share' }], ['http://contoso.sharepoint.com/x', { type: 'graph_share', token: 't' }], ['not a url', { type: 'graph_share', token: 't' }]]) {
    assert.equal((await failure(fetchResource(url, { fetchImpl, auth }))).code, 'unsupported');
  }
});

// ---------- fetcher: OAuth client credentials ----------
const SECRET = 's3cret/+~ !';
const authFor = (o, extra = {}) => ({ type: 'oauth_client_credentials', tokenUrl: `${o.origin}/token`, clientId: 'client-1', clientSecret: SECRET, ...extra });
const formDecode = (v) => new URLSearchParams(`v=${v}`).get('v');

// Token endpoint plus a protected /data resource on one server. Tokens are tok-1, tok-2, ...
async function oauthServer(t, opts = {}) {
  const state = { issued: [], valid: new Set(), requests: [], rejectAll: false };
  const srv = await serve(t, (req, res, entry) => {
    if (req.url === '/token') {
      const form = new URLSearchParams(entry.body);
      const basic = /^Basic (.+)$/.exec(req.headers.authorization || '');
      let creds = { via: 'post', id: form.get('client_id'), secret: form.get('client_secret') };
      if (basic) {
        const text = Buffer.from(basic[1], 'base64').toString('utf8');
        const i = text.indexOf(':');
        creds = { via: 'basic', id: formDecode(text.slice(0, i)), secret: formDecode(text.slice(i + 1)), raw: text };
      }
      state.requests.push({ via: creds.via, raw: creds.raw, form: Object.fromEntries(form), contentType: req.headers['content-type'] });
      if (opts.tokenReply) return opts.tokenReply(res);
      if ((opts.mode && opts.mode !== creds.via) || creds.id !== 'client-1' || creds.secret !== SECRET) return sendJson(res, 401, { error: 'invalid_client' });
      const token = `tok-${state.issued.length + 1}`;
      state.issued.push(token);
      state.valid.add(token);
      return sendJson(res, 200, { access_token: token, token_type: 'Bearer', expires_in: opts.expiresIn ?? 3600 });
    }
    if (req.url === '/redir') return redirect(res, opts.redirectTo);
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    return !state.rejectAll && m && state.valid.has(m[1]) ? send(res, 200, `ok:${m[1]}`) : send(res, 401, 'expired');
  });
  return { ...srv, state, data: () => srv.log.filter((l) => l.url === '/data') };
}

test('oauth: one token request serves many fetches and nothing secret leaks into the result', async (t) => {
  clearTokenCache();
  const o = await oauthServer(t);
  const auth = authFor(o, { scope: 'api://res/.default', resource: 'https://res.example/' });
  for (let i = 0; i < 3; i++) {
    const r = await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth });
    assert.equal(r.bytes.toString(), 'ok:tok-1');
    assert.equal(r.finalUrl, `${o.origin}/data`);
    assert.equal(JSON.stringify(r.headers).includes(SECRET), false);
  }
  assert.equal(o.state.requests.length, 1);
  assert.equal(o.state.requests[0].via, 'post');
  assert.equal(o.state.requests[0].contentType, 'application/x-www-form-urlencoded');
  assert.deepEqual(o.state.requests[0].form, { grant_type: 'client_credentials', scope: 'api://res/.default', resource: 'https://res.example/', client_id: 'client-1', client_secret: SECRET });
  const other = await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth: authFor(o, { scope: 'other' }) });
  assert.equal(other.bytes.toString(), 'ok:tok-2', 'another scope is another cache entry');
  assert.equal((await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth })).bytes.toString(), 'ok:tok-1');
  clearTokenCache();
  assert.equal((await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth })).bytes.toString(), 'ok:tok-3');
});

test('oauth tokens are cached until expires_in minus 60 seconds; shorter-lived tokens are never cached', async (t) => {
  clearTokenCache();
  const short = await oauthServer(t, { expiresIn: 61 });
  const get = (o) => fetchResource(`${o.origin}/data`, { allowPrivate: true, auth: authFor(o) }).then((r) => r.bytes.toString());
  assert.equal(await get(short), 'ok:tok-1');
  assert.equal(await get(short), 'ok:tok-1');
  await sleep(1250);
  assert.equal(await get(short), 'ok:tok-2');
  assert.equal(short.state.requests.length, 2);
  const tiny = await oauthServer(t, { expiresIn: 30 });
  await get(tiny);
  await get(tiny);
  assert.equal(tiny.state.requests.length, 2);
});

test('a 401 makes Oracle fetch a fresh token and retry exactly once', async (t) => {
  clearTokenCache();
  const o = await oauthServer(t);
  const auth = authFor(o);
  assert.equal((await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth })).bytes.toString(), 'ok:tok-1');
  o.state.valid.delete('tok-1'); // revoked before it expired
  assert.equal((await fetchResource(`${o.origin}/data`, { allowPrivate: true, auth })).bytes.toString(), 'ok:tok-2');
  assert.equal(o.state.requests.length, 2);
  assert.deepEqual(o.data().map((l) => l.headers.authorization), ['Bearer tok-1', 'Bearer tok-1', 'Bearer tok-2']);
  o.state.rejectAll = true; // even a fresh token is refused: give up after one retry
  const before = o.data().length;
  const e = await failure(fetchResource(`${o.origin}/data`, { allowPrivate: true, auth }));
  assert.equal(e.code, 'login_required');
  assert.match(e.message, /not accepted/);
  assert.equal(o.data().length - before, 2);
  assert.equal(o.state.requests.length, 3);
});

test('oauth: bad secrets, Basic fallback and pinned client authentication', async (t) => {
  clearTokenCache();
  const o = await oauthServer(t);
  let e = await failure(fetchResource(`${o.origin}/data`, { allowPrivate: true, auth: authFor(o, { clientSecret: 'wrong-secret' }) }));
  assert.equal(e.code, 'login_required');
  assert.match(e.message, /invalid_client/);
  assert.match(e.message, /client ID/);
  assert.match(e.message, /source settings/);
  assert.doesNotMatch(e.message, /wrong-secret/);
  assert.deepEqual(o.state.requests.map((r) => r.via), ['post', 'basic'], 'both client authentication styles were tried');
  const b = await oauthServer(t, { mode: 'basic' });
  const r = await fetchResource(`${b.origin}/data`, { allowPrivate: true, auth: authFor(b) });
  assert.equal(r.bytes.toString(), 'ok:tok-1');
  assert.deepEqual(b.state.requests.map((q) => q.via), ['post', 'basic']);
  assert.equal(b.state.requests[1].raw, `client-1:${new URLSearchParams({ v: SECRET }).toString().slice(2)}`, 'RFC 6749 form-encodes id and secret inside Basic');
  await fetchResource(`${b.origin}/data`, { allowPrivate: true, auth: authFor(b) });
  assert.equal(b.state.requests.length, 2, 'the token was cached');
  const pinned = await oauthServer(t, { mode: 'basic' });
  e = await failure(fetchResource(`${pinned.origin}/data`, { allowPrivate: true, auth: authFor(pinned, { clientAuth: 'post' }) }));
  assert.equal(e.code, 'login_required');
  assert.equal(pinned.state.requests.length, 1, 'a pinned style never falls back');
  assert.equal((await fetchResource(`${pinned.origin}/data`, { allowPrivate: true, auth: authFor(pinned, { clientAuth: 'basic' }) })).status, 200);
});

test('other token endpoint failures: server errors, unusable answers and redirects', async (t) => {
  clearTokenCache();
  const cases = [
    [(res) => send(res, 503, 'down'), 'status', /did not give Oracle a token \(HTTP 503\)/],
    [(res) => sendJson(res, 200, { token_type: 'Bearer' }), 'status', /did not return a usable access token/],
    [(res) => send(res, 200, 'not json'), 'status', /usable access token/],
    [(res) => sendJson(res, 200, { access_token: 'a\r\nb', token_type: 'Bearer' }), 'status', /usable access token/],
    [(res) => sendJson(res, 200, { access_token: 'abc', token_type: 'mac' }), 'unsupported', /bearer/],
    [(res) => redirect(res, '/elsewhere'), 'status', /HTTP 302/],
  ];
  for (const [tokenReply, code, re] of cases) {
    const o = await oauthServer(t, { tokenReply });
    const e = await failure(fetchResource(`${o.origin}/data`, { allowPrivate: true, auth: authFor(o) }));
    assert.equal(e.code, code, String(re));
    assert.match(e.message, re);
    assert.equal(o.state.requests.length, 1, 'only 400/401 answers trigger the second client authentication style');
    assert.equal(o.log.filter((l) => l.url !== '/token').length, 0, 'neither the resource nor the redirect target was requested');
  }
});

test('oauth token addresses must be https and public unless private addresses are allowed', async () => {
  const fetchImpl = async () => assert.fail('the transport must not be used');
  const attempt = (tokenUrl) => failure(fetchResource('https://data.example.test/x', { fetchImpl, auth: { type: 'oauth_client_credentials', tokenUrl, clientId: 'c', clientSecret: 's' } }));
  let e = await attempt('http://login.example.test/token');
  assert.equal(e.code, 'blocked');
  assert.match(e.message, /https/);
  assert.equal((await attempt('https://10.0.0.5/token')).code, 'blocked');

  assert.equal((await attempt('ftp://login.example.test/token')).code, 'unsupported');
});

test('parallel fetches on a cold token cache share one token request', async (t) => {
  clearTokenCache();
  const o = await oauthServer(t);
  const results = await Promise.all(Array.from({ length: 6 }, () => fetchResource(`${o.origin}/data`, { allowPrivate: true, auth: authFor(o) })));
  assert.ok(results.every((r) => r.bytes.toString() === 'ok:tok-1'));
  assert.equal(o.state.requests.length, 1);
});

test('the oauth token never follows a redirect to another origin, and a 401 there does not refresh it', async (t) => {
  clearTokenCache();
  const other = await serve(t, (req, res) => send(res, 401, 'who are you'));
  const o = await oauthServer(t, { redirectTo: `${other.origin}/x` });
  const e = await failure(fetchResource(`${o.origin}/redir`, { allowPrivate: true, auth: authFor(o) }));
  assert.equal(e.code, 'login_required');
  assert.match(e.message, /different address/);
  assert.equal(other.log.length, 1);
  assert.equal(other.log[0].headers.authorization, undefined);
  assert.equal(o.state.requests.length, 1);
});

// ---------- robots.txt ----------
const UA = 'PropertyGuruOracle/1 (+knowledge-refresh)';
const allows = (robots, path, ua = UA) => robotsAllows(parseRobots(robots), ua, path);

const RFC_SAMPLE = `User-Agent: *
Disallow: *.gif$
Disallow: /example/
Allow: /publications/

User-Agent: foobot
Disallow:/
Allow:/example/page.html
Allow:/example/allowed.gif

User-Agent: barbot
User-Agent: bazbot
Disallow: /example/page.html

User-Agent: quxbot
`;

test('robots groups: the specific user-agent group wins, shared groups apply to every name, names are case-insensitive', () => {
  const parsed = parseRobots(RFC_SAMPLE);
  const ok = (ua, path) => robotsAllows(parsed, ua, path);
  assert.equal(ok(UA, '/'), true);
  assert.equal(ok(UA, '/pic.gif'), false);
  assert.equal(ok(UA, '/pic.gif?x=1'), true, '$ anchors the end of path plus query');
  assert.equal(ok(UA, '/example/x.html'), false);
  assert.equal(ok(UA, '/publications/a.gif'), true, 'the longer Allow beats the shorter Disallow');
  assert.equal(ok('foobot', '/anything'), false);
  assert.equal(ok('FooBot/2.1', '/example/page.html'), true);
  assert.equal(ok('foobot', '/example/allowed.gif'), true);
  assert.equal(ok('foobot', '/example/other.html'), false);
  for (const ua of ['barbot', 'BAZBOT']) {
    assert.equal(ok(ua, '/example/page.html'), false);
    assert.equal(ok(ua, '/example/other.html'), true, 'the * rules do not apply once a specific group matched');
    assert.equal(ok(ua, '/pic.gif'), true);
  }
  assert.equal(ok('quxbot', '/example/page.html'), true, 'an empty group blocks nothing');
});

test('robots matching: longest match, Allow wins ties, wildcards, end anchors and query strings', () => {
  assert.equal(allows('User-agent: *\nAllow: /p\nDisallow: /', '/page'), true);
  assert.equal(allows('User-agent: *\nAllow: /p\nDisallow: /', '/other'), false);
  assert.equal(allows('User-agent: *\nDisallow: /a\nAllow: /a', '/a/x'), true, 'equal length: Allow wins');
  assert.equal(allows('User-agent: *\nAllow: /a\nDisallow: /a', '/a/x'), true);
  assert.equal(allows('User-agent: *\nDisallow: /a/b\nAllow: /a', '/a/b/c'), false);
  assert.equal(allows('User-agent: *\nDisallow: /a/b\nAllow: /a', '/a/x'), true);
  assert.equal(allows('User-agent: *\nDisallow: /*.pdf$\nAllow: /public*.pdf$', '/public/x.pdf'), true, 'the longer pattern wins');
  const star = 'User-agent: *\nDisallow: /*/private';
  assert.equal(allows(star, '/x/private/y'), false);
  assert.equal(allows(star, '/private'), true);
  const pdf = 'User-agent: *\nDisallow: /*.pdf$';
  for (const [path, want] of [['/a/b.pdf', false], ['/a/b.pdf?x=1', true], ['/a/b.pdfx', true], ['/a.pdf/', true]]) assert.equal(allows(pdf, path), want, path);
  for (const [path, want] of [['/fish', false], ['/fish/', true], ['/fishing', true]]) assert.equal(allows('User-agent: *\nDisallow: /fish$', path), want, path);
  for (const path of ['/fish', '/fish/', '/fishing']) assert.equal(allows('User-agent: *\nDisallow: /fish', path), false, path);
  const query = 'User-agent: *\nDisallow: /search?q=';
  assert.equal(allows(query, '/search?q=cats'), false);
  assert.equal(allows(query, '/search?x=1'), true);
  assert.equal(allows('User-agent: *\nDisallow: /', '/robots.txt'), true, 'robots.txt itself is always fetchable');
  const merged = 'User-agent: *\nDisallow: /a\n\nUser-agent: *\nDisallow: /b';
  assert.deepEqual(['/a', '/b', '/c'].map((p) => allows(merged, p)), [false, false, true], 'groups for the same agent are combined');
});

test('robots paths are compared after percent-encoding normalization (RFC 9309 section 2.2.2)', () => {
  const rule = (p) => `User-agent: *\nDisallow: ${p}`;
  assert.equal(allows(rule('/foo/bar/ツ'), '/foo/bar/%E3%83%84'), false);
  assert.equal(allows(rule('/foo/bar/ツ'), '/foo/bar/ツ'), false);
  assert.equal(allows(rule('/foo/bar/%E3%83%84'), '/foo/bar/ツ'), false);
  assert.equal(allows(rule('/foo/bar/%e3%83%84'), '/foo/bar/%E3%83%84'), false);
  assert.equal(allows(rule('/foo/bar/%62%61%7A'), '/foo/bar/baz'), false, 'escaped unreserved characters are decoded');
  assert.equal(allows(rule('/a%2Fb'), '/a/b'), true, 'an escaped reserved character stays distinct from the plain one');
  assert.equal(allows(rule('/a/b'), '/a%2Fb'), true);
  assert.equal(allows(rule('/a%2Fb'), '/a%2fb'), false);
});

test('robots parsing tolerates BOM, comments, spacing and line endings, and unknown lines do not split a group', () => {
  const text = '\uFEFF# comment\r\nSitemap: https://x.example/sitemap.xml\r\nDisallow: /orphan\r\nUSER-AGENT : a # first\r\nCrawl-delay: 10\r\nUser-agent:b\r\n   DISALLOW:   /x   # no\r\nAllow:\r\n\rUser-agent: c\rDisallow: /c\r';
  for (const ua of ['a', 'b']) assert.equal(allows(text, '/x', ua), false, ua);
  assert.equal(allows(text, '/orphan', 'a'), true, 'rules outside any group are ignored');
  assert.equal(allows(text, '/c', 'c'), false, 'a bare CR ends a line');
  assert.equal(allows(text, '/c', 'a'), true);
  assert.equal(allows(text, '/x', 'zzz'), true, 'no matching group and no * group: allowed');
});

test('an empty Disallow in our own group beats a blocking * group', () => {
  const text = 'User-agent: *\nDisallow: /\n\nUser-agent: PropertyGuruOracle\nDisallow:\n';
  assert.equal(allows(text, '/anything'), true);
  assert.equal(allows(text, '/anything', 'otherbot'), false);
});

// ---------- robots.txt: the checker ----------
const fakeFetch = (script) => {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    return script(url, opts, calls.length);
  };
  fn.calls = calls;
  return fn;
};
const robotsOk = (text) => ({ status: 200, bytes: Buffer.from(text), headers: {}, contentType: 'text/plain' });
const httpFail = (status, code = 'status') => new FetchError(code, `HTTP ${status}`, { status });
const clock = () => {
  const c = { t: 1_000_000, now: () => c.t, tick: (ms) => { c.t += ms; } };
  return c;
};

test('the checker caches robots.txt per origin for ttlMs and forwards only transport options', async () => {
  const clk = clock();
  const fetcher = fakeFetch(() => robotsOk('User-agent: *\nDisallow: /private/'));
  const robots = createRobotsChecker({
    fetchResource: fetcher, now: clk.now, fetchOptions: { allowPrivate: true, auth: { type: 'bearer', token: 'x' }, headers: { cookie: 'c' }, etag: '"e"' },
  });
  assert.equal(await robots.allowed('https://a.example/public/x'), true);
  assert.equal(await robots.allowed('https://a.example/private/x?q=1'), false);
  assert.equal(await robots.allowed('https://a.example:8443/private/x'), false);
  assert.equal(await robots.allowed('https://b.example/private/x'), false);
  assert.deepEqual(fetcher.calls.map((c) => c.url), ['https://a.example/robots.txt', 'https://a.example:8443/robots.txt', 'https://b.example/robots.txt']);
  const opts = fetcher.calls[0].opts;
  assert.equal(opts.userAgent, UA);
  assert.equal(opts.allowPrivate, true);
  assert.equal(opts.maxRedirects, 5);
  assert.equal(opts.maxBytes, 1 << 20);
  assert.deepEqual([opts.auth, opts.etag, opts.headers.cookie], [undefined, undefined, undefined], 'credentials are never sent to robots.txt');
  clk.tick(3_600_000 - 1);
  await robots.allowed('https://a.example/x');
  assert.equal(fetcher.calls.length, 3, 'still cached just before the one hour TTL');
  clk.tick(2);
  await robots.allowed('https://a.example/x');
  assert.equal(fetcher.calls.length, 4, 'fetched again after the TTL');
});

test('a missing robots.txt (any 4xx) allows everything and is cached like a real file', async () => {
  for (const status of [404, 410, 401, 403]) {
    const clk = clock();
    const fetcher = fakeFetch(() => { throw httpFail(status, status === 401 || status === 403 ? 'login_required' : 'status'); });
    const robots = createRobotsChecker({ fetchResource: fetcher, now: clk.now });
    assert.equal(await robots.allowed('https://a.example/anything'), true, String(status));
    assert.equal(await robots.allowed('https://a.example/other'), true);
    assert.equal(fetcher.calls.length, 1, String(status));
    clk.tick(3_600_001);
    await robots.allowed('https://a.example/anything');
    assert.equal(fetcher.calls.length, 2, String(status));
  }
});

test('server errors, 429 and network failures allow fetching for a minute, then robots.txt is tried again', async () => {
  const failures = [httpFail(500), httpFail(503), httpFail(429), new FetchError('network', 'down'), new FetchError('timeout', 'slow'), new TypeError('boom')];
  for (const error of failures) {
    const clk = clock();
    let broken = true;
    const fetcher = fakeFetch(() => {
      if (broken) throw error;
      return robotsOk('User-agent: *\nDisallow: /');
    });
    const robots = createRobotsChecker({ fetchResource: fetcher, now: clk.now });
    assert.equal(await robots.allowed('https://a.example/x'), true, error.message);
    clk.tick(59_000);
    assert.equal(await robots.allowed('https://a.example/x'), true);
    assert.equal(fetcher.calls.length, 1, 'the failure is remembered for a minute');
    broken = false;
    clk.tick(2_000);
    assert.equal(await robots.allowed('https://a.example/x'), false, 'the file is read again and now applies');
    assert.equal(fetcher.calls.length, 2);
  }
  const strict = createRobotsChecker({ fetchResource: fakeFetch(() => { throw httpFail(503); }), whenUnreachable: 'disallow' });
  assert.equal(await strict.allowed('https://a.example/x'), false, 'the strict RFC 9309 reading is available');
});

test('concurrent checks share one request; bad URLs are refused; the factory needs a fetcher', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const fetcher = fakeFetch(async () => {
    await gate;
    return robotsOk('User-agent: *\nDisallow: /');
  });
  const robots = createRobotsChecker({ fetchResource: fetcher });
  const pending = [robots.allowed('https://a.example/1'), robots.allowed('https://a.example/2'), robots.allowed('https://a.example/robots.txt')];
  release();
  assert.deepEqual(await Promise.all(pending), [false, false, true]);
  assert.equal(fetcher.calls.length, 1);
  for (const bad of ['not a url', 'ftp://a.example/x', '', null]) assert.equal(await robots.allowed(bad), false, String(bad));
  assert.throws(() => createRobotsChecker({}), TypeError);
});

test('with the real fetcher: 404 and 403 mean allowed, 503 means allowed for now', async (t) => {
  for (const status of [404, 403, 503]) {
    const srv = await serve(t, (req, res) => send(res, status, 'nope'));
    const robots = createRobotsChecker({ fetchResource, fetchOptions: { allowPrivate: true } });
    assert.equal(await robots.allowed(`${srv.origin}/a`), true, String(status));
    assert.equal(await robots.allowed(`${srv.origin}/b`), true);
    assert.equal(srv.log.length, 1, `${status} is cached`);
  }
});

test('fetchResource({ robots }) skips disallowed pages and redirect hops without requesting them; manual links are not checked', async (t) => {
  const srv = await serve(t, (req, res) => {
    if (req.url === '/robots.txt') return send(res, 200, 'User-agent: PropertyGuruOracle\nDisallow: /private/\n\nUser-agent: *\nDisallow: /\n');
    if (req.url === '/public/go') return redirect(res, '/private/x');
    return send(res, 200, `page ${req.url}`);
  });
  const robots = createRobotsChecker({ fetchResource, fetchOptions: { allowPrivate: true } });
  assert.equal(await robots.allowed(`${srv.origin}/public/a`), true);
  assert.equal(await robots.allowed(`${srv.origin}/private/a`), false);
  const asked = srv.log.filter((l) => l.url === '/robots.txt');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].headers['user-agent'], UA);
  let e = await failure(fetchResource(`${srv.origin}/private/doc`, { allowPrivate: true, robots }));
  assert.equal(e.code, 'robots');
  assert.match(e.message, /robots\.txt/);
  assert.match(e.message, /clipper/);
  e = await failure(fetchResource(`${srv.origin}/public/go`, { allowPrivate: true, robots }));
  assert.equal(e.code, 'robots');
  assert.equal(srv.log.filter((l) => l.url.startsWith('/private/')).length, 0, 'blocked pages were never requested');
  assert.equal((await fetchResource(`${srv.origin}/public/doc`, { allowPrivate: true, robots })).bytes.toString(), 'page /public/doc');
  assert.equal((await fetchResource(`${srv.origin}/private/doc`, { allowPrivate: true })).bytes.toString(), 'page /private/doc');
});
