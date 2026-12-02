// Minimal static file server for ./dist (or any folder): node tools/serve.mjs [dir] [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
const port = Number(process.argv[3] || process.env.PORT || 4173);
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt; charset=utf-8', '.txt': 'text/plain' };

http
  .createServer((req, res) => {
    const fail = (status, text) => {
      if (!res.headersSent) res.writeHead(status, { 'content-type': 'text/plain' });
      res.end(text);
    };
    try {
      // Only a plain path is served: "//host/x" would be read as another host, and a bad "%" escape must not stop the server.
      if (!/^\/(?![/\\])/.test(req.url || '')) return fail(400, 'bad request');
      let p;
      try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return fail(400, 'bad request'); }
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(dir, p);
      const rel = path.relative(dir, f);
      if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return fail(404, 'not found');
      const size = fs.statSync(f).size;
      const type = path.extname(f) === '.wasm' ? 'application/wasm' : MIME[path.extname(f)] || 'application/octet-stream';
      const send = (start, end) => {
        const stream = fs.createReadStream(f, start === undefined ? {} : { start, end });
        stream.on('error', () => res.destroy());
        stream.pipe(res);
      };
      // Byte ranges let the browser seek inside the video.
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m && (m[1] || m[2])) {
        const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
        const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        if (start > end || start >= size) {
          res.writeHead(416, { 'content-range': `bytes */${size}` });
          return res.end();
        }
        res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1, 'cache-control': 'no-store' });
        return send(start, end);
      }
      res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size, 'cache-control': 'no-store' });
      return send();
    } catch {
      return fail(500, 'server error');
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`serving ${dir} at http://127.0.0.1:${port}/`));
