// Reads uploaded files, fetched pages and pasted text in a worker thread with a time limit and a memory limit.
// A hostile or simply huge file can then only cost its own few seconds: the server keeps answering everybody else.
// Same shape as PGX.extract, so it can stand in for it: fromBytes(), toChunks(), hash(), nameFromUrl(), plus htmlToText().
//
// Three limits protect the server:
//   - a time limit for each reading (timeoutSec), after which the worker is stopped;
//   - a memory limit for the worker's JavaScript heap (memoryMB). Typed arrays live outside that heap and the main thread cannot
//     see a worker's buffers, so a second check watches how much the whole process has grown since the readings began and stops
//     every reading when the growth passes memoryMB for each reading in progress;
//   - at most `parallel` readings at once and `maxWaiting` waiting, so a flood of uploads cannot pile up in memory.
import { Worker } from 'node:worker_threads';

const DEFAULT_WORKER = new URL('./extract-worker.mjs', import.meta.url);

export class ExtractError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'ExtractError';
    this.code = code;
  }
}

const TOO_BIG = 'This file needs more memory than the server allows for reading one file. Split it into smaller files and add them one by one.';

export function createSafeExtract({ root, extract, timeoutSec = 60, memoryMB = 768, parallel = 2, maxWaiting = 12, log = null, workerFile = DEFAULT_WORKER, watchMs = 200 }) {
  let active = 0;
  const waiting = [];
  const jobs = new Set();
  let watch = null;
  let baseline = 0;
  const growthLimit = memoryMB * 1048576;
  // Only the kind of failure is logged, never a message: messages from the parsers can quote part of the file.
  const note = (text) => { try { if (log && typeof log.warn === 'function') log.warn(text); } catch { /* logging must never break reading */ } };

  const slot = () => new Promise((go, no) => {
    if (active < parallel) { active++; go(); return; }
    if (waiting.length >= maxWaiting) { no(new ExtractError('The server is busy reading other files. Try again in a minute.', 'busy')); return; }
    waiting.push(go);
  });
  const free = () => {
    const next = waiting.shift();
    if (next) next(); else active--;
  };

  function startWatch() {
    if (watch) return;
    baseline = process.memoryUsage.rss();
    watch = setInterval(() => {
      if (process.memoryUsage.rss() - baseline <= growthLimit * Math.max(1, jobs.size)) return;
      note('Reading files used too much memory, so every reading in progress was stopped.');
      for (const job of [...jobs]) job.stop(new ExtractError(TOO_BIG, 'too_big'));
    }, watchMs);
    watch.unref();
  }
  function stopWatch() {
    if (jobs.size || !watch) return;
    clearInterval(watch);
    watch = null;
  }

  function once(task, payload) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const worker = new Worker(workerFile, { workerData: { root, task, payload }, resourceLimits: { maxOldGenerationSizeMb: memoryMB } });
      const job = { stop: (err) => done(err) };
      const done = (err, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        jobs.delete(job);
        stopWatch();
        worker.terminate();
        if (err) reject(err); else resolve(value);
      };
      jobs.add(job);
      startWatch();
      timer = setTimeout(() => {
        note(`A reading was stopped after ${timeoutSec} seconds.`);
        done(new ExtractError(`This file took longer than ${timeoutSec} seconds to read, so Oracle stopped. Split it into smaller files, or remove very large tables, and add it again.`, 'too_slow'));
      }, timeoutSec * 1000);
      worker.once('message', (m) => (m && m.ok ? done(null, m.value) : done(Object.assign(new Error((m && m.message) || 'The file could not be read.'), { code: m && m.code }))));
      worker.once('error', (e) => {
        const oom = e && e.code === 'ERR_WORKER_OUT_OF_MEMORY';
        note(`A file reader stopped (${(e && (e.code || e.name)) || 'error'}).`);
        done(oom ? new ExtractError(TOO_BIG, 'too_big') : new ExtractError('This file could not be read.', 'unreadable'));
      });
      worker.once('exit', () => done(new ExtractError('This file could not be read.', 'unreadable')));
    });
  }

  async function run(task, payload) {
    await slot();
    try { return await once(task, payload); } finally { free(); }
  }

  return {
    fromBytes: (bytes, opts) => run('fromBytes', { bytes, opts }),
    toChunks: (id, extracted, opts) => run('toChunks', { id, extracted, opts }),
    htmlToText: (html, opts) => run('htmlToText', { html, opts }),
    hash: (text) => extract.hash(text),
    nameFromUrl: (url) => extract.nameFromUrl(url),
  };
}
