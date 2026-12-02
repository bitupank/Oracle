// Console logging plus an append-only audit trail (sign-ins, token and provider changes, source changes). Never logs secrets or content.
import fs from 'node:fs';
import path from 'node:path';

export function createLogger({ dir, quiet = false, maxBytes = 5 * 1024 * 1024 } = {}) {
  let file = null;
  if (dir) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      file = path.join(dir, 'audit.log');
    } catch { file = null; }
  }
  const stamp = () => new Date().toISOString();
  const line = (lvl, msg) => { if (!quiet || lvl !== 'info') console[lvl === 'error' ? 'error' : lvl === 'warn' ? 'warn' : 'log'](`[${stamp()}] ${msg}`); };

  // Keeps a few older files so a burst of events cannot push the earlier ones out of the admin's view.
  const KEEP = 3;
  function rotate() {
    try {
      if (!file || fs.statSync(file).size <= maxBytes) return;
      for (let i = KEEP - 1; i >= 1; i--) {
        try { fs.renameSync(`${file}.${i}`, `${file}.${i + 1}`); } catch { /* that backup does not exist yet */ }
      }
      fs.renameSync(file, `${file}.1`);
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
    // One short synchronous write keeps the events in order, so rotation can never split or reorder them.
    try { fs.appendFileSync(file, `${JSON.stringify({ at: stamp(), event, ...safe })}\n`, { mode: 0o600 }); } catch { /* auditing must never break a request */ }
  }

  function tail(n = 200) {
    const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean); } catch { return []; } };
    let lines = read(file);
    for (let i = 1; i <= KEEP && lines.length < n; i++) lines = [...read(`${file}.${i}`), ...lines];
    return lines.slice(-n).map((l) => { try { return JSON.parse(l); } catch { return { raw: l }; } }).reverse();
  }

  return { info: (m) => line('info', m), warn: (m) => line('warn', m), error: (m) => line('error', m), audit, tail };
}
