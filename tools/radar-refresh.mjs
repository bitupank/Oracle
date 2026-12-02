#!/usr/bin/env node
// Runs the radar engine without the server and writes a snapshot the static site can show (data/radar/snapshot.json is copied to
// assets/radar-snapshot.json by build.mjs).
//
//   node tools/radar-refresh.mjs [--only id,id] [--group id] [--max-items 400] [--out data/radar/snapshot.json]
//                                [--store <dir>] [--offline] [--timeout ms] [--presets <file>] [--force] [--allow-private]
//
// Same engine as the server: sources are fetched politely (3 at a time, one request per host at a time, at least 1 s apart, 2.5 s
// for news.google.com), only sources that are due are fetched unless --force or --only is given.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../server/lib/store.mjs';
import { fetchResource } from '../server/lib/fetcher.mjs';
import { createRadar, LIMITS } from '../server/lib/radar.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => path.relative(process.cwd(), p) || '.';

const HELP = `Refresh the radar and write a snapshot.

Usage: node tools/radar-refresh.mjs [options]

  --only id,id       Refresh only these sources (they are refreshed even if not due)
  --group id         Refresh only the sources of one group
  --max-items N      Items kept in the snapshot, newest first (default 400, at most ${LIMITS.total})
  --out file         Where to write the snapshot (default data/radar/snapshot.json)
  --store dir        Folder that keeps ETags, page baselines and items between runs
                     (default .data/radar-cli, so a second run only fetches what is due)
  --offline          Do not use the network: rebuild the snapshot from what --store already holds
  --timeout ms       Time allowed for each request (default ${LIMITS.timeoutMs})
  --presets file     Use another sources file (default data/radar-presets.json)
  --force            Fetch every selected source even if it is not due yet
  --allow-private    Allow addresses on private networks (for local testing only)
  --help             Show this help

Prints how many sources were checked, how many worked and failed, and how many items are new.
Exit code: 0 unless every source that was checked failed (then 1); 2 when the options are wrong.`;

function fail(message, code = 2) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  const o = { only: [], group: '', maxItems: 400, out: path.join(ROOT, 'data/radar/snapshot.json'), store: path.join(ROOT, '.data/radar-cli'), offline: false, timeout: LIMITS.timeoutMs, presets: '', force: false, allowPrivate: false, help: false };
  const bool = new Set(['--offline', '--force', '--allow-private', '--help', '-h']);
  const text = new Set(['--only', '--group', '--max-items', '--out', '--store', '--timeout', '--presets']);
  for (let i = 0; i < argv.length; i++) {
    let [flag, inline] = argv[i].startsWith('--') ? argv[i].split(/=(.*)/s, 2) : [argv[i]];
    if (bool.has(flag)) {
      if (inline !== undefined) fail(`${flag} does not take a value. Run with --help to see the options.`);
      if (flag === '--offline') o.offline = true;
      else if (flag === '--force') o.force = true;
      else if (flag === '--allow-private') o.allowPrivate = true;
      else o.help = true;
    } else if (text.has(flag)) {
      let value = inline;
      if (value === undefined) {
        value = argv[++i];
        if (value === undefined || value.startsWith('--')) fail(`${flag} needs a value. Run with --help to see the options.`);
      }
      if (flag === '--only') o.only = value.split(',').map((s) => s.trim()).filter(Boolean);
      else if (flag === '--group') o.group = value.trim();
      else if (flag === '--max-items') {
        o.maxItems = /^\d+$/.test(value) ? Number(value) : NaN;
        if (!(o.maxItems >= 1 && o.maxItems <= LIMITS.total)) fail(`--max-items must be a whole number from 1 to ${LIMITS.total}.`);
      } else if (flag === '--timeout') {
        o.timeout = /^\d+$/.test(value) ? Number(value) : NaN;
        if (!(o.timeout >= 1000 && o.timeout <= 120_000)) fail('--timeout must be a number of milliseconds from 1000 to 120000.');
      } else if (flag === '--out') o.out = path.resolve(value);
      else if (flag === '--store') o.store = path.resolve(value);
      else o.presets = path.resolve(value);
    } else {
      fail(`Unknown option ${argv[i]}. Run with --help to see the options.`);
    }
  }
  return o;
}

// The snapshot is written next to its destination and renamed into place, so a reader never sees half a file.
function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) {
    console.log(HELP);
    return 0;
  }
  if (o.presets && !fs.existsSync(o.presets)) fail(`The sources file ${rel(o.presets)} was not found.`);

  const log = { info() {}, warn: (m) => console.error(m), error: (m) => console.error(m) };
  const offline = async () => { throw new Error('Offline mode does not use the network.'); };
  const radar = createRadar({
    store: createStore(o.store),
    fetchResource: o.offline ? offline : fetchResource,
    config: { allowPrivate: o.allowPrivate },
    log,
    root: ROOT,
    presetsPath: o.presets || undefined,
    timeoutMs: o.timeout,
  });

  let result = null;
  if (!o.offline) {
    console.log('Refreshing the radar. Requests are spaced out to be polite to publishers, so this can take a few minutes.');
    try {
      result = await radar.refresh({ sourceIds: o.only, group: o.group, force: o.force || o.only.length > 0 });
    } catch (e) {
      if (e && e.status >= 400 && e.status < 500) fail(e.message);
      throw e;
    }
  }

  const [items, sources, groups] = await Promise.all([radar.items({ limit: o.maxItems }), radar.sources(), radar.groups()]);
  const snapshot = {
    generatedAt: new Date().toISOString(),
    asOf: radar.presetsInfo().asOf,
    items,
    sources: sources.map((s) => ({
      id: s.id, name: s.name, kind: s.kind, group: s.group, tags: s.tags, region: s.region, status: s.status,
      ...(s.error ? { error: s.error } : {}), lastFetchedAt: s.lastFetchedAt, itemCount: s.itemCount, intervalMin: s.intervalMin, enabled: s.enabled, preset: s.preset,
    })),
    groups,
  };
  writeAtomic(o.out, `${JSON.stringify(snapshot, null, 1)}\n`);

  if (!result) {
    console.log(`Offline: rebuilt the snapshot from ${rel(o.store)}: ${items.length} items from ${sources.filter((s) => s.itemCount > 0).length} of ${sources.length} sources.`);
  } else {
    console.log(`Checked ${result.sources} source${result.sources === 1 ? '' : 's'}: ${result.ok} ok${result.notModified ? ` (${result.notModified} unchanged)` : ''}, ${result.failed} failed. ${result.added} new item${result.added === 1 ? '' : 's'}.`);
    if (!result.sources) console.log(`Nothing was due (${result.skipped} source${result.skipped === 1 ? '' : 's'} skipped). Use --force to fetch anyway.`);
    for (const e of result.errors.slice(0, 15)) console.log(`  failed: ${e.id}: ${e.error}`);
    if (result.errors.length > 15) console.log(`  ... and ${result.errors.length - 15} more.`);
  }
  console.log(`Snapshot: ${rel(o.out)} (${items.length} items, ${sources.length} sources)`);
  return result && result.sources > 0 && result.ok === 0 ? 1 : 0;
}

main().then((code) => { process.exitCode = code; }, (e) => {
  console.error(`The radar refresh stopped: ${e && e.message ? e.message : e}`);
  process.exitCode = 1;
});
