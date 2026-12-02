import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const zip = require(path.join(here, '../src/assets/js/ai/pgx-zip.js'));
const hasZip = spawnSync('zip', ['-v']).status === 0 && spawnSync('unzip', ['-v']).status === 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgx-zip-'));

test('crc32 matches the standard check value', () => {
  assert.equal(zip.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('write then read round-trips text, binary and unicode names', async () => {
  const big = 'The quick brown fox jumps over the lazy dog. '.repeat(400);
  const bin = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) & 255);
  const out = await zip.write([
    { name: '[Content_Types].xml', data: '<Types/>' },
    { name: 'docs/big.txt', data: big },
    { name: 'docs/ภาษาไทย-tiếng-việt.txt', data: 'สวัสดี xin chào' },
    { name: 'bin/data.bin', data: bin, compress: false },
  ]);
  const files = await zip.read(out);
  assert.deepEqual([...files.keys()], ['[Content_Types].xml', 'docs/big.txt', 'docs/ภาษาไทย-tiếng-việt.txt', 'bin/data.bin']);
  assert.equal(new TextDecoder().decode(files.get('docs/big.txt')), big);
  assert.equal(new TextDecoder().decode(files.get('docs/ภาษาไทย-tiếng-việt.txt')), 'สวัสดี xin chào');
  assert.deepEqual([...files.get('bin/data.bin')], [...bin]);
  const info = zip.list(out);
  assert.equal(info.find((e) => e.name === 'docs/big.txt').method, 8);
  assert.ok(info.find((e) => e.name === 'docs/big.txt').compressedSize < big.length / 5);
  assert.equal(info.find((e) => e.name === 'bin/data.bin').method, 0);
});

test('only() reads just the entries asked for', async () => {
  const out = await zip.write([{ name: 'a.txt', data: 'A' }, { name: 'b.txt', data: 'B' }, { name: 'c/d.txt', data: 'D' }]);
  const files = await zip.read(out, { only: (n) => n.startsWith('c/') });
  assert.deepEqual([...files.keys()], ['c/d.txt']);
});

test('archives written here pass unzip -t', { skip: !hasZip }, async () => {
  const out = await zip.write([{ name: 'one.txt', data: 'hello '.repeat(200) }, { name: 'two/three.txt', data: 'x' }]);
  const f = path.join(tmp, 'mine.zip');
  fs.writeFileSync(f, out);
  const res = spawnSync('unzip', ['-t', f], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /No errors detected/);
});

test('archives made by the zip tool can be read', { skip: !hasZip }, async () => {
  const dir = path.join(tmp, 'src');
  fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'a.txt'), 'alpha '.repeat(500));
  fs.writeFileSync(path.join(dir, 'sub', 'b.txt'), 'beta');
  const f = path.join(tmp, 'tool.zip');
  execFileSync('zip', ['-r', '-q', f, '.'], { cwd: dir });
  const files = await zip.read(fs.readFileSync(f));
  assert.equal(new TextDecoder().decode(files.get('a.txt')), 'alpha '.repeat(500));
  assert.equal(new TextDecoder().decode(files.get('sub/b.txt')), 'beta');
});

test('bad input fails with a clear message', async () => {
  await assert.rejects(() => zip.read(new Uint8Array(100)), /not a ZIP archive/);
  await assert.rejects(() => zip.read(new Uint8Array(5)), /too small/);
  const good = await zip.write([{ name: 'a.txt', data: 'hello world '.repeat(50) }]);
  await assert.rejects(() => zip.read(good.subarray(0, good.length - 30)), /ZIP|zip/);
});

test('ZIP reader enforces entry, total and entry-count caps on two small text files', async () => {
  const bytes = await zip.write([{ name: 'a.txt', data: 'alpha' }, { name: 'b.txt', data: 'beta' }]);
  assert.equal((await zip.read(bytes, { maxEntry: 5, maxTotal: 9, maxEntries: 2 })).size, 2);
  await assert.rejects(() => zip.read(bytes, { maxEntry: 4 }), /allowed size/);
  await assert.rejects(() => zip.read(bytes, { maxTotal: 8 }), /allowed size/);
  await assert.rejects(() => zip.read(bytes, { maxEntries: 1 }), /too many entries/);
});

test('entries can carry Unix file modes that unzip honours', { skip: !hasZip }, async () => {
  const out = await zip.write([{ name: 'start.sh', data: '#!/bin/sh\necho hi\n', mode: 0o755 }, { name: 'plain.txt', data: 'x' }]);
  const f = path.join(tmp, 'modes.zip');
  fs.writeFileSync(f, out);
  const dir = path.join(tmp, 'modes');
  execFileSync('unzip', ['-q', f, '-d', dir]);
  assert.equal(fs.statSync(path.join(dir, 'start.sh')).mode & 0o777, 0o755);
  assert.notEqual(fs.statSync(path.join(dir, 'plain.txt')).mode & 0o111, 0o111);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
