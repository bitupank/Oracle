// A tiny JSON file store: atomic writes, one writer at a time per file, private permissions.
// Used for settings, sources, chunks, radar items and token records. Names look like "radar/items" and map to <dir>/radar/items.json.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const queues = new Map();

  function file(name) {
    const n = String(name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._/-]*$/.test(n) || n.includes('..') || n.includes('//')) throw new Error(`Invalid store name: ${n}`);
    return path.join(dir, n.endsWith('.json') ? n : `${n}.json`);
  }

  async function read(name, fallback = null) {
    try {
      return JSON.parse(await fsp.readFile(file(name), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return fallback;
      if (e instanceof SyntaxError) {
        const bad = file(name) + `.corrupt-${Date.now()}`;
        try { await fsp.rename(file(name), bad); } catch { /* ignore */ }
        return fallback;
      }
      throw e;
    }
  }

  async function writeNow(name, data) {
    const f = file(name);
    await fsp.mkdir(path.dirname(f), { recursive: true, mode: 0o700 });
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
    await fsp.rename(tmp, f);
  }

  function enqueue(name, job) {
    const key = file(name);
    const prev = queues.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(job);
    queues.set(key, next);
    next.finally(() => { if (queues.get(key) === next) queues.delete(key); }).catch(() => {});
    return next;
  }

  const write = (name, data) => enqueue(name, () => writeNow(name, data));

  // update(name, fn, fallback): fn receives the current value and returns the new value (or undefined to keep it).
  const update = (name, fn, fallback = null) =>
    enqueue(name, async () => {
      const cur = await read(name, fallback);
      const out = await fn(cur);
      if (out === undefined) return cur;
      await writeNow(name, out);
      return out;
    });

  async function remove(name) {
    return enqueue(name, async () => {
      try { await fsp.unlink(file(name)); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
    });
  }

  async function list(prefix = '') {
    const base = path.join(dir, prefix);
    const out = [];
    async function walk(d, rel) {
      let ents = [];
      try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        if (e.isDirectory()) await walk(path.join(d, e.name), `${rel}${e.name}/`);
        else if (e.name.endsWith('.json')) out.push(`${prefix ? prefix.replace(/\/?$/, '/') : ''}${rel}${e.name.slice(0, -5)}`);
      }
    }
    await walk(base, '');
    return out.sort();
  }

  return { dir, read, write, update, remove, list, file };
}
