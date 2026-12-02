import { Wllama } from './wllama-2.3.7.js';
import { MODEL_FILE, MODEL_BYTES, MODEL_PARTS } from './model.js';

const WINDOW = 2048;
const OUTPUT = 192;
const logger = { log() {}, debug() {}, warn() {}, error() { console.warn('Oracle: the local inference worker reported an error.'); } };
let model;

async function validPart(blob, part, signal) {
  signal?.throwIfAborted();
  if (blob.size !== part.bytes) return false;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  signal?.throwIfAborted();
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') === part.sha256;
}

async function weights(progress, signal) {
  let dir;
  try {
    if (navigator.storage?.getDirectory) {
      const root = await navigator.storage.getDirectory();
      dir = await root.getDirectoryHandle('oracle-public-models', { create: true });
      const blob = await (await dir.getFileHandle(MODEL_FILE)).getFile();
      if (blob.size === MODEL_BYTES) {
        progress('Checking the model saved on this device…');
        let offset = 0;
        for (const part of MODEL_PARTS) {
          if (!await validPart(blob.slice(offset, offset + part.bytes), part, signal)) break;
          offset += part.bytes;
        }
        if (offset === MODEL_BYTES) return blob;
      }
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e.name !== 'NotFoundError') console.warn('Oracle: model storage is unavailable; using the packaged parts for this tab.');
  }

  progress('Loading the model from this Oracle (398 MB)…');
  let received = 0, last = -1;
  const parts = [];
  for (const part of MODEL_PARTS) {
    signal?.throwIfAborted();
    const res = await fetch(new URL(part.file, import.meta.url), { mode: 'same-origin', redirect: 'error', signal });
    if (res.status !== 200 || !res.body) {
      await res.body?.cancel();
      throw new Error('A model part could not be opened. Check that the full Oracle package is present.');
    }
    let size = 0;
    const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > part.bytes) throw new Error('A model part is larger than expected. Restore the complete Oracle package.');
      received += chunk.byteLength;
      const step = Math.floor(received * 10 / MODEL_BYTES);
      if (step > last) { last = step; progress('Loading the model from this Oracle: ' + step * 10 + '%.'); }
      controller.enqueue(chunk);
    } }));
    const piece = await new Response(counted).blob();
    if (!await validPart(piece, part, signal)) throw new Error('A model part is incomplete or changed. Restore the complete Oracle package.');
    parts.push(piece);
  }
  // These are byte ranges, not llama.cpp model splits. wllama must see a single GGUF.
  const blob = new Blob(parts);
  if (dir) {
    let handle;
    try {
      handle = await dir.getFileHandle(MODEL_FILE, { create: true });
      await blob.stream().pipeTo(await handle.createWritable(), { signal });
    } catch (e) {
      // createWritable commits on close. A failed first save can leave an empty directory entry.
      try { if (handle && !(await handle.getFile()).size) await dir.removeEntry(MODEL_FILE); } catch { /* in use or already gone */ }
      if (signal?.aborted) throw e;
      console.warn('Oracle: the model works for this tab, but the browser could not save a copy.');
    }
  }
  signal?.throwIfAborted();
  return blob;
}

// Keep the end of long requests: the question comes after the sources. Measure with the actual tokenizer.
function fit(text, limit) {
  return text.length <= limit ? text : text.slice(0, Math.floor(limit * .6)) + '\n[…]\n' + text.slice(-Math.floor(limit * .4));
}
const clean = (text) => String(text || '').replace(/<\|/g, '< |');
async function promptFor(req) {
  const system = fit(clean(req.system || 'Answer briefly and accurately.'), 2400);
  const messages = req.messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(-3)
    .map(m => ({ role: m.role, content: fit(clean(m.content), 10000) }));
  if (!messages.length || messages.at(-1).role !== 'user') throw new Error('Type a question for the model.');
  let limit = messages.at(-1).content.length;
  const last = messages.at(-1).content;
  for (;;) {
    const prompt = await model.formatChat([{ role: 'system', content: system }, ...messages], true);
    if ((await model.tokenize(prompt, true)).length + OUTPUT + 2 <= WINDOW) return prompt;
    if (messages.length > 1) { messages.splice(0, messages.length - 1); continue; }
    if (limit < 100) throw new Error('This request will not fit the small model. Try a shorter question.');
    limit = Math.floor(limit * .66);
    messages[0].content = fit(last, limit);
  }
}

window.runOracleModel = async (req, token, progress) => {
  if (!model) {
    const blob = await weights(progress, req.signal);
    progress('Starting Qwen on this device…');
    model = new Wllama({ 'single-thread/wllama.wasm': new URL('./wllama-2.3.7.wasm', import.meta.url).href }, { logger, suppressNativeLog: true });
    await model.loadModel([blob], { n_ctx: WINDOW, n_batch: 64, n_threads: 1, seed: 42 });
  }
  progress('Reading the passages and writing on this device…');
  const prompt = await promptFor(req);
  let generated = 0;
  const decoder = new TextDecoder();
  const text = await model.createCompletion(prompt, {
    nPredict: OUTPUT, sampling: { temp: 0 }, abortSignal: req.signal,
    onNewToken(_id, piece) { generated++; const delta = decoder.decode(piece, { stream: true }); if (delta) token(delta); },
  });
  const tail = decoder.decode();
  if (tail) token(tail);
  return { text, model: 'Qwen2.5-0.5B-Instruct', finishReason: generated >= OUTPUT ? 'length' : 'stop' };
};
