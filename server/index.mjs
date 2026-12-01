#!/usr/bin/env node
// PropertyGuru Oracle server. Zero dependencies. Run: node server/index.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { loadConfig, helpText, describe } from './lib/config.mjs';
import { createLogger } from './lib/log.mjs';
import { createApp } from './app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = loadConfig({ root, argv: process.argv.slice(2) });

if (config.help) {
  console.log(helpText());
  process.exit(0);
}
if (!fs.existsSync(path.join(config.distDir, 'index.html'))) {
  console.error(`The built site was not found in ${config.distDir}.\nBuild it first:  node build.mjs   (then run this again)`);
  process.exit(1);
}

const log = createLogger({ dir: config.dataDir, quiet: config.quiet });
let app;
try {
  app = await createApp(config, { logger: log });
  await app.start();
} catch (e) {
  if (e && e.code === 'EADDRINUSE') console.error(`Port ${config.port} is already in use. Try:  node server/index.mjs --port ${config.port + 1}`);
  else console.error(`The server could not start: ${e && e.message ? e.message : e}`);
  process.exit(1);
}

const info = describe(config);
console.log(`\nPropertyGuru Oracle is running\n  Open:      ${info.address}\n  Listening: ${info.bind}${info.loopbackOnly ? ' (this computer only)' : ''}\n  Sign-in:   ${info.signIn}\n  Data:      ${info.dataDir}\n`);
for (const w of config.warnings) console.warn(`  Note: ${w}`);
if (config.warnings.length) console.warn('');

if (config.openBrowser) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', info.address] : [info.address];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

let closing = false;
async function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`\n${sig} received, shutting down...`);
  const t = setTimeout(() => process.exit(0), 5000);
  t.unref();
  await app.stop();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => log.error(`Unhandled rejection: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`));
