// Console logging plus an append-only audit trail (sign-ins, token and provider changes, source changes). Never logs secrets or content.
import fs from 'node:fs';
import path from 'node:path';

export function createLogger({ dir, quiet = false } = {}) {
  let file = null;
  if (dir) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      file = path.join(dir, 'audit.log');
    } catch { file = null; }
  }
  const stamp = () => new Date().toISOString();
  const line = (lvl, msg) => { if (!quiet || lvl !== 'info') console[lvl === 'error' ? 'error' : lvl === 'warn' ? 'warn' : 'log'](`[${stamp()}] ${msg}`); };

  function rotate() {
    try {
      if (file && fs.statSync(file).size > 5 * 1024 * 1024) fs.renameSync(file, `${file}.1`);
    } catch { /* no file yet */ }
  }

  function audit(event, data = {}) {
    if (!file) return;
    const safe = {};
    for (const [k, v] of Object.entries(data)) {
      if (/token|secret|password|key|cookie|authorization/i.test(k)) continue;
      safe[k] = typeof v === 'string' ? v.slice(0, 200) : v;
    }
    rotate();
    fs.appendFile(file, `${JSON.stringify({ at: stamp(), event, ...safe })}\n`, { mode: 0o600 }, () => {});
  }

  function tail(n = 200) {
    try {
      const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
      return lines.slice(-n).map((l) => { try { return JSON.parse(l); } catch { return { raw: l }; } }).reverse();
    } catch { return []; }
  }

  return { info: (m) => line('info', m), warn: (m) => line('warn', m), error: (m) => line('error', m), audit, tail };
}
