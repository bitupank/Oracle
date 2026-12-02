// Bounded stand-in for a queued file read. No parsing, busy loop or memory pressure.
import { parentPort, workerData } from 'node:worker_threads';

if (workerData.payload.opts?.mode === 'limit-notice') {
  throw Object.assign(new Error('Synthetic reader limit notice'), { code: 'ERR_WORKER_OUT_OF_MEMORY' });
}

setTimeout(() => parentPort.postMessage({ ok: true, value: { mode: 'sleep' } }), 100);
