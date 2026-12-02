// These refusal paths need neither network access nor a copy of the model.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acquireModel, verifyLocalAi } from '../tools/verify-local-ai.mjs';
import { MODEL_FILE, MODEL_PARTS } from '../assets/local-ai/model.js';

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-model-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('cold build requests the immutable GGUF; a short body or failed transfer never becomes a cache hit', async t => {
  const dir = scratch(t);
  const logs = t.mock.method(console, 'log', () => {});
  const download = t.mock.method(globalThis, 'fetch', async () => new Response('GGUF'));
  await assert.rejects(acquireModel(dir), /download and verify/);
  assert.equal(download.mock.calls[0].arguments[0], 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf');
  assert.deepEqual(fs.readdirSync(dir), []);
  download.mock.mockImplementation(async () => { throw new Error('transfer failed at a redirect with test-query-value'); });
  await assert.rejects(acquireModel(dir), e => /download and verify/.test(e.message) && !e.stack.includes('test-query-value') && !e.cause);
  assert.doesNotMatch(JSON.stringify(logs.mock.calls.map(c => c.arguments)), /test-query-value/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('bad cache or missing explicit offline input fails without refetching or overwriting anything', async t => {
  const dir = scratch(t);
  const file = path.join(dir, MODEL_FILE);
  const download = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected download'));
  fs.writeFileSync(file, 'GGUF');
  await assert.rejects(acquireModel(dir), /Invalid size or SHA-256/);
  await assert.rejects(acquireModel(dir, path.join(dir, 'missing.gguf')), { code: 'ENOENT' });
  assert.equal(download.mock.callCount(), 0);
  assert.equal(fs.readFileSync(file, 'utf8'), 'GGUF');
});

test('dist verification refuses missing or same-length changed parts and a stray monolithic file', async t => {
  const dir = scratch(t);
  for (const file of ['wllama-2.3.7.js', 'wllama-2.3.7.wasm']) {
    fs.copyFileSync(new URL('../assets/local-ai/' + file, import.meta.url), path.join(dir, file));
  }
  await assert.rejects(verifyLocalAi(dir), { code: 'ENOENT' });
  const part = MODEL_PARTS[0];
  const file = path.join(dir, part.file);
  fs.writeFileSync(file, 'GGUF');
  fs.truncateSync(file, part.bytes);
  await assert.rejects(verifyLocalAi(dir), /Invalid size or SHA-256.*part-01/);
  fs.writeFileSync(path.join(dir, MODEL_FILE), 'GGUF');
  await assert.rejects(verifyLocalAi(dir), /Unexpected model asset/);
});
