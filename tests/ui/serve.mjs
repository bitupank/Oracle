import { uiDist } from '../helpers/ui-dist.mjs';
// UI sandbox for developing and testing the AI, knowledge and radar screens without rebuilding the whole site.
//   node tests/ui/serve.mjs            full server mode on http://127.0.0.1:4190/sandbox.html (this computer is admin)
//   node tests/ui/serve.mjs --static   static mode (no /api) on http://127.0.0.1:4192/sandbox.html
// If tests/helpers/mock-providers.mjs exists, a fake OpenAI/Anthropic/Gemini server also starts on http://127.0.0.1:4191
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../server/lib/config.mjs';
import { createStatic } from '../../server/lib/static.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const dist = uiDist();
const isStatic = process.argv.includes('--static');
const port = Number((process.argv.find((a) => a.startsWith('--port=')) || '').slice(7)) || (isStatic ? 4192 : 4190);

try {
  const mod = await import('../helpers/mock-providers.mjs');
  if (mod.startMockProviders) {
    const m = await mod.startMockProviders({ port: 4191 });
    console.log(`Mock AI providers: ${m.url}  (OpenAI /v1, Anthropic /anthropic, Gemini /gemini; key "test-key")`);
  }
} catch (e) {
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
}

if (isStatic) {
  const serve = createStatic({ distDir: dist });
  http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!(await serve(req, res, u.pathname, u.search))) { res.writeHead(404); res.end('Not found'); }
  }).listen(port, '127.0.0.1', () => console.log(`Static sandbox: http://127.0.0.1:${port}/sandbox.html?page=connect`));
} else {
  const { createApp } = await import('../../server/app.mjs');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-ui-'));
  const config = loadConfig({ root, env: { ORACLE_ENV_FILE: path.join(dataDir, 'no-test.env'), ORACLE_DATA_DIR: dataDir, ORACLE_DIST: dist, ORACLE_PORT: String(port), ORACLE_SCHEDULER: '0', ORACLE_LOCAL_ADMIN: '1' }, argv: [] });
  const app = await createApp(config);
  await app.start();
  console.log(`Server sandbox: http://127.0.0.1:${port}/sandbox.html?page=connect   data: ${dataDir}`);
  process.on('SIGINT', async () => { await app.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); process.exit(0); });
}
