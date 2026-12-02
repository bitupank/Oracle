// Serves the built site. Safe path handling, ETag/Last-Modified, Range (for video), cached brotli/gzip, security headers.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.pdf': 'application/pdf', '.zip': 'application/zip',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest\+json)|image\/svg\+xml)/;

export function contentType(file) {
  return TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

export function securityHeaders({ csp = true } = {}) {
  const h = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'cross-origin-resource-policy': 'same-origin',
  };
  if (csp) {
    h['content-security-policy'] = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "font-src 'self' data:",
      "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
      "frame-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join('; ');
  }
  return h;
}

function resolveSafe(distDir, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  const segs = p.split('/').filter((s) => s !== '' && s !== '.');
  if (segs.some((s) => s === '..' || s.startsWith('.'))) return null;
  const full = path.join(distDir, ...segs);
  const rel = path.relative(distDir, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return { full, segs };
}

export function createStatic({ distDir, basePath = '', cacheBytes = 96 * 1024 * 1024 }) {
  const cache = new Map();
  const pending = new Map();
  let cacheSize = 0;

  // Keeps `out` when it is small enough, counting each entry's size exactly once and dropping the oldest entries over the limit.
  function remember(key, out) {
    if (out.length >= cacheBytes / 4) return;
    const old = cache.get(key);
    if (old) {
      cacheSize -= old.length;
      cache.delete(key);
    }
    cache.set(key, out);
    cacheSize += out.length;
    for (const [k, v] of cache) {
      if (cacheSize <= cacheBytes) break;
      cache.delete(k);
      cacheSize -= v.length;
    }
  }

  async function compressed(file, st, enc) {
    const key = `${file}|${st.mtimeMs}|${st.size}|${enc}`;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }
    // Requests that arrive while the same file is being compressed wait for that one job instead of starting their own.
    if (pending.has(key)) return pending.get(key);
    const job = (async () => {
      const raw = await fsp.readFile(file);
      const out = enc === 'br'
        ? await brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
        : await gzip(raw, { level: 6 });
      remember(key, out);
      return out;
    })().finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  }

  async function locate(pathname) {
    const at = resolveSafe(distDir, pathname);
    if (!at) return { bad: true };
    let st;
    try { st = await fsp.stat(at.full); } catch { return { missing: true }; }
    if (st.isDirectory()) {
      // Built from the cleaned-up segments, so a path such as "//ai" can never produce a protocol-relative Location.
      if (!pathname.endsWith('/')) {
        const rel = at.segs.map(encodeURIComponent).join('/');
        return { redirect: `${basePath}/${rel}${rel ? '/' : ''}` };
      }
      const idx = path.join(at.full, 'index.html');
      try { return { file: idx, st: await fsp.stat(idx) }; } catch { return { missing: true }; }
    }
    return st.isFile() ? { file: at.full, st } : { missing: true };
  }

  // Returns true when it answered the request.
  async function serve(req, res, pathname, search = '', extraHeaders = {}) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const found = await locate(pathname);
    const base = { ...securityHeaders(), ...extraHeaders };
    if (found.bad) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', ...base });
      res.end('Bad request');
      return true;
    }
    if (found.redirect) {
      res.writeHead(301, { location: found.redirect + search, ...base });
      res.end();
      return true;
    }
    if (found.missing) {
      const nf = path.join(distDir, '404.html');
      let body = 'Not found';
      let type = 'text/plain; charset=utf-8';
      try { body = await fsp.readFile(nf); type = 'text/html; charset=utf-8'; } catch { /* plain 404 */ }
      res.writeHead(404, { 'content-type': type, 'cache-control': 'no-store', ...base });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    }

    const { file, st } = found;
    // Only the inference frame needs a blob worker and WebAssembly. It cannot contact other origins.
    if (file === path.join(distDir, 'assets/local-ai/engine.html')) {
      base['content-security-policy'] = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
    }
    const type = contentType(file);
    const etag = `W/"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;
    const headers = {
      'content-type': type,
      etag,
      'last-modified': st.mtime.toUTCString(),
      'cache-control': /^(video|audio)\//.test(type) ? 'public, max-age=3600' : 'no-cache',
      'accept-ranges': 'bytes',
      vary: 'Accept-Encoding',
      ...base,
    };
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return true;
    }
    const ims = req.headers['if-modified-since'];
    if (!req.headers['if-none-match'] && ims && new Date(ims).getTime() >= Math.floor(st.mtimeMs / 1000) * 1000) {
      res.writeHead(304, headers);
      res.end();
      return true;
    }

    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : st.size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : st.size - 1;
      start = Math.max(0, start);
      end = Math.min(st.size - 1, end);
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'content-range': `bytes */${st.size}`, ...base });
        res.end();
        return true;
      }
      res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
      if (req.method === 'HEAD') return res.end(), true;
      await pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {});
      return true;
    }

    const ae = String(req.headers['accept-encoding'] || '');
    const enc = COMPRESSIBLE.test(type) && st.size >= 1024 ? (/\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : '') : '';
    if (enc) {
      const body = await compressed(file, st, enc);
      res.writeHead(200, { ...headers, 'content-encoding': enc, 'content-length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    }
    res.writeHead(200, { ...headers, 'content-length': st.size });
    if (req.method === 'HEAD') return res.end(), true;
    await pipeline(fs.createReadStream(file), res).catch(() => {});
    return true;
  }

  serve.stats = () => ({ entries: cache.size, bytes: cacheSize });
  return serve;
}
