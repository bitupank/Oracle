// Runs inside a worker thread (started by extract-safe.mjs): turns one file into text, one text into search chunks,
// or one web page into plain text.
import { parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ai = (name) => require(path.join(workerData.root, `src/assets/js/ai/pgx-${name}.js`));

try {
  const { task, payload } = workerData;
  let value;
  if (task === 'fromBytes') value = await ai('extract').fromBytes(payload.bytes, payload.opts);
  else if (task === 'toChunks') value = ai('extract').toChunks(payload.id, payload.extracted, payload.opts);
  else if (task === 'htmlToText') value = ai('text').htmlToText(payload.html, payload.opts);
  else throw new Error(`Unknown task: ${task}`);
  parentPort.postMessage({ ok: true, value });
} catch (e) {
  parentPort.postMessage({ ok: false, message: String((e && e.message) || e), code: e && e.code });
}
