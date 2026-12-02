// The checkout contains only the three authored sandbox files. Assemble their runtime
// directory outside it, using this checkout's own source assets for HTTP and file: tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtures = fileURLToPath(new URL('../ui/dist/', import.meta.url));
const assets = fileURLToPath(new URL('../../src/assets/', import.meta.url));
let sandbox;

export function uiDist() {
  if (sandbox) return sandbox;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-ui-fixture-'));
  const cleanup = () => fs.rmSync(dir, { recursive: true, force: true });
  try {
    fs.mkdirSync(path.join(dir, 'assets'));
    for (const name of ['index.html', 'sandbox.html', 'assets/radar-snapshot.json']) {
      fs.copyFileSync(path.join(fixtures, name), path.join(dir, name));
    }
    for (const name of ['css', 'fonts', 'js']) {
      fs.symlinkSync(path.join(assets, name), path.join(dir, 'assets', name), process.platform === 'win32' ? 'junction' : 'dir');
    }
  } catch (error) {
    cleanup();
    throw error;
  }
  process.once('exit', cleanup);
  sandbox = dir;
  return sandbox;
}
