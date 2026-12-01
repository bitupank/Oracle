// Concatenates the prototype renderer sources (src/proto) into one browser script and one stylesheet.
// Shared by build.mjs (writes assets/js/proto-render.js and assets/css/proto.css) and the dev/QA tools.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const PROTO_JS = ['core.js', 'demo.js', 'consumer.js', 'consumer2.js', 'supply.js', 'loan.js'];
export const PROTO_CSS = ['base.css', 'consumer.css', 'supply.css'];

export function protoBundle(srcDir) {
  const dir = path.join(srcDir, 'proto');
  const rd = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '');
  return { js: PROTO_JS.map(rd).join('\n'), css: PROTO_CSS.map(rd).join('\n') };
}

// Loads the renderer in a Node vm sandbox so the same code can be smoke-tested and used at build time.
export function loadProto(srcDir) {
  const { js } = protoBundle(srcDir);
  const sandbox = { console };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox, { filename: 'proto-render.js' });
  return sandbox.PGProto;
}
