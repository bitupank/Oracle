import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { MODEL_FILE, MODEL_BYTES, MODEL_SHA256, MODEL_PARTS } from '../assets/local-ai/model.js';

// Build input only. Redirect URLs may be signed; never forward network errors to the log.
const SOURCE = 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf';
const runtime = [
  { file: 'wllama-2.3.7.js', sha256: '29e4320f49c2d7a5b55233146d80f32a0b92443d8594fa88f06efa72f18238fa' },
  { file: 'wllama-2.3.7.wasm', sha256: '529c780d43cb57cb9ac7ef4c42e16463afb0b2dec4ecaae9a6df8179c435fd71' },
];

async function verifyFile(file, sha256, bytes) {
  const invalid = () => new Error('Invalid size or SHA-256 for ' + path.basename(file) + '; restore the pinned file and retry.');
  const info = await stat(file);
  if (!info.isFile() || (bytes !== undefined && info.size !== bytes)) throw invalid();
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== sha256) throw invalid();
}

export async function acquireModel(cacheDir, localFile) {
  const file = localFile || path.join(cacheDir, MODEL_FILE);
  try {
    await verifyFile(file, MODEL_SHA256, MODEL_BYTES);
    return file;
  } catch (e) {
    // Never overwrite or silently replace a bad cache or an explicit offline input.
    if (localFile || e.code !== 'ENOENT') throw e;
  }

  await mkdir(cacheDir, { recursive: true });
  const temp = await mkdtemp(path.join(cacheDir, 'download-'));
  const partial = path.join(temp, MODEL_FILE);
  try {
    console.log('Fetching the pinned Qwen GGUF for this build (398 MB)…');
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(15 * 60 * 1000) });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw new Error('No complete response');
    }
    let received = 0;
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        received += chunk.byteLength;
        if (received > MODEL_BYTES) throw new Error('Oversized response');
        yield chunk;
      }
    }, createWriteStream(partial, { flags: 'wx' }));
    await verifyFile(partial, MODEL_SHA256, MODEL_BYTES);
    await rename(partial, file); // same filesystem; only a verified file becomes a cache hit
  } catch {
    throw new Error('Could not download and verify the pinned Qwen GGUF. Retry the build or set ORACLE_GGUF_PATH to a complete local copy.');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  return file;
}

export async function writeModelParts(file, dir) {
  let start = 0;
  for (const part of MODEL_PARTS) {
    await pipeline(createReadStream(file, { start, end: start + part.bytes - 1 }), createWriteStream(path.join(dir, part.file), { flags: 'wx' }));
    start += part.bytes;
  }
}

// Verify the actual dist files, both after splitting and before writing the portable ZIP.
export async function verifyLocalAi(dir) {
  const expected = new Set(MODEL_PARTS.map(p => p.file));
  for (const name of await readdir(dir)) {
    if (/\.gguf(?:\.|$)/i.test(name) && !expected.has(name)) throw new Error('Unexpected model asset in build: ' + name);
  }
  for (const { file, sha256, bytes } of [...runtime, ...MODEL_PARTS]) {
    await verifyFile(path.join(dir, file), sha256, bytes);
  }
}
