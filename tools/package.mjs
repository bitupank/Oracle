// Builds a portable package: release/propertyguru-oracle-portable.zip
// Unzip it anywhere and double-click start.command (macOS), start.bat (Windows) or run start.sh (Linux).
// It holds the built site, the zero-dependency server, the radar sources and a short guide. Node.js 20+ is the only requirement.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { verifyLocalAi } from './verify-local-ai.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const zip = require(path.join(ROOT, 'src/assets/js/ai/pgx-zip.js'));
const PREFIX = 'propertyguru-oracle/';
const STORED = /\.(mp4|webm|mp3|png|jpe?g|webp|avif|gif|woff2?|zip|docx|pdf|gguf\.part-\d+)$/i;

if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) {
  console.error('The built site was not found. Run "node build.mjs" first.');
  process.exit(1);
}

const entries = [];
const date = new Date();
function addFile(abs, rel, mode) {
  entries.push({ name: PREFIX + rel.split(path.sep).join('/'), data: fs.readFileSync(abs), compress: !STORED.test(rel), mode, date });
}
function addDir(absDir, relDir, filter = () => true) {
  for (const e of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const abs = path.join(absDir, e.name);
    const rel = path.join(relDir, e.name);
    if (e.isDirectory()) addDir(abs, rel, filter);
    else if (filter(rel)) addFile(abs, rel);
  }
}
const text = (rel, body, mode) => entries.push({ name: PREFIX + rel, data: body, mode, date });

await verifyLocalAi(path.join(ROOT, 'dist/assets/local-ai'));
addDir(path.join(ROOT, 'dist'), 'dist');
addDir(path.join(ROOT, 'server'), 'server', (r) => r.endsWith('.mjs'));
addDir(path.join(ROOT, 'src/assets/js/ai'), 'src/assets/js/ai', (r) => r.endsWith('.js') || r.endsWith('package.json'));
for (const f of ['data/radar-presets.json', 'data/radar/snapshot.json', 'tools/serve.mjs', 'Dockerfile', 'docker-compose.yml']) {
  const abs = path.join(ROOT, f);
  if (fs.existsSync(abs)) addFile(abs, f);
}
text('package.json', JSON.stringify({ name: 'propertyguru-oracle-portable', private: true, version: '1.0.0', scripts: { start: 'node server/index.mjs', static: 'node tools/serve.mjs dist 4173' } }, null, 2));

text('start.command', '#!/bin/sh\ncd "$(dirname "$0")"\nif ! command -v node >/dev/null 2>&1; then\n  echo "Node.js 20 or newer is needed. Get it from https://nodejs.org, then run this again."\n  read -r _\n  exit 1\nfi\nnode server/index.mjs --open --local-admin\n', 0o755)
text('start.sh', '#!/bin/sh\ncd "$(dirname "$0")"\nnode server/index.mjs "$@"\n', 0o755);
text('start.bat', '@echo off\r\ncd /d "%~dp0"\r\nwhere node >nul 2>nul || (echo Node.js 20 or newer is needed. Get it from https://nodejs.org & pause & exit /b 1)\r\nnode server\\index.mjs --open --local-admin\r\npause\r\n');
text('START-HERE.txt', `PropertyGuru Oracle, portable package
=====================================

Run it
  macOS    double-click start.command  (or: sh start.command)
  Windows  double-click start.bat
  Linux    sh start.sh --open --local-admin
  Any      node server/index.mjs --open --local-admin

It opens at http://127.0.0.1:4173/ and works offline. Nothing is installed. Node.js 20 or newer is the only requirement.

Open AI chat and ask a question. Qwen2.5-0.5B-Instruct runs in your browser, without an account, paid API, GPU or separate AI app. The 398 MB model is included as verified parts in dist/assets/local-ai, alongside its CPU runtime and licenses. Nothing downloads from an AI provider. The browser loads the model on the first question and may cache it on this device. Choose Search only to leave the model unloaded.

Just reading? You can also open dist/index.html directly. Search, calculators and prototypes work. Browsers block the built-in model from file://; use the local start command above for offline AI. No admin rights or sign-in are needed for this model.

Live news: keep the server running and the computer awake and online. Direct publisher feeds are checked every 60 minutes by default, including with your browser closed. The Radar page shows the time of the last collection. Plain files show a snapshot.

Signing in: --local-admin makes whoever is at this computer the admin, so you can use the server's AI keys and the shared knowledge without a login. Use it only on your own computer. If a reverse proxy or a tunnel on this computer passes other people's visits to the server, leave --local-admin out and set ORACLE_ADMIN_TOKEN (a long random secret) instead: to the server, such a visit looks exactly like you.

Your data (knowledge you share, settings, saved keys) is kept in the .data folder next to this file. Delete it to start fresh.

Hosting it for a team (a domain, sign-in with your company account, Docker) is explained in the site: AI & knowledge > Run offline or host it.
Useful settings: ORACLE_PORT, ORACLE_PUBLIC_URL, ORACLE_ADMIN_TOKEN, ORACLE_OIDC_ISSUER, ORACLE_OIDC_CLIENT_ID, OPENAI_API_KEY and more. Run: node server/index.mjs --help
`);

const out = await zip.write(entries);
fs.mkdirSync(path.join(ROOT, 'release'), { recursive: true });
const file = path.join(ROOT, 'release/propertyguru-oracle-portable.zip');
fs.writeFileSync(file, out);
console.log(`Wrote ${path.relative(process.cwd(), file)}: ${entries.length} files, ${(out.length / 1048576).toFixed(1)} MB`);
