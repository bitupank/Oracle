// Loads the browser calculation engine in Node so build-time charts use exactly the same maths as the calculators.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let engine = null;

export function loadLendingEngine() {
  if (engine) return engine;
  const sandbox = { self: {} };
  vm.runInNewContext(fs.readFileSync(path.join(here, '../assets/js/lending-engine.js'), 'utf8'), sandbox);
  engine = sandbox.self.PGLending;
  return engine;
}
