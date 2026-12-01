// Renders the overview video: macOS `say` narration + deterministic frame capture of tools/video/scene.html + ffmpeg.
//   node tools/make-video.mjs               full render -> assets/video/
//   node tools/make-video.mjs --stills 4,20 write PNG stills at those seconds to /tmp/shots (no encode)
// Needs macOS (say), ffmpeg/ffprobe on PATH, and Microsoft Edge (via playwright-core).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets/video');
const WORK = path.join(os.tmpdir(), 'pg-video');
const FPS = 30;
const LEAD = 0.5;
const GAP = 0.22;
const TAIL = 0.8;
const stillsArg = process.argv.indexOf('--stills');
const stillsVal = stillsArg > 0 ? process.argv[stillsArg + 1] : null;
const stills = stillsVal && stillsVal !== 'scenes' ? stillsVal.split(',').map(Number) : null;
const stillsScenes = stillsVal === 'scenes';

fs.mkdirSync(WORK, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const script = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/video/script.json'), 'utf8'));

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
};
const duration = (file) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));

// 1. Narration, one clip per sentence (cached by content).
let n = 0;
for (const sc of script.scenes) {
  for (const s of sc.sentences) {
    const say = s.say || s.text;
    const key = crypto.createHash('sha1').update(`${script.voice}|${script.rate}|${say}`).digest('hex').slice(0, 12);
    const wav = path.join(WORK, `${key}.wav`);
    if (!fs.existsSync(wav)) {
      const aiff = path.join(WORK, `${key}.aiff`);
      run('say', ['-v', script.voice, '-r', String(script.rate), '-o', aiff, '--', say]);
      run('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '44100', '-ac', '1', wav]);
    }
    s.wav = wav;
    s.dur = duration(wav);
    n++;
  }
}

// 2. Timeline.
let clock = 0;
const timeline = { scenes: [], total: 0 };
script.scenes.forEach((sc, i) => {
  let t = LEAD;
  const sents = sc.sentences.map((s) => {
    const x = { t, dur: s.dur, text: s.text, wav: s.wav };
    t += s.dur + GAP;
    return x;
  });
  const tail = i === 0 ? 1.2 : i === script.scenes.length - 1 ? 2.0 : TAIL;
  const dur = t - GAP + tail;
  timeline.scenes.push({ id: sc.id, chapter: sc.chapter, start: clock, dur, sents });
  clock += dur;
});
timeline.total = clock;
console.log(`${n} sentences, ${timeline.scenes.length} scenes, ${timeline.total.toFixed(1)} s`);

// 3. Audio: every sentence placed at its absolute time, then limited so peaks never clip.
const inputs = [];
const filters = [];
let k = 0;
for (const s of timeline.scenes) {
  const st = s.start;
  for (const x of s.sents) {
    inputs.push('-i', x.wav);
    filters.push(`[${k}:a]adelay=${Math.round((st + x.t) * 1000)}:all=1[a${k}]`);
    k++;
  }
}
const total = timeline.total.toFixed(3);
const mix = `${filters.join(';')};${Array.from({ length: k }, (_, i) => `[a${i}]`).join('')}amix=inputs=${k}:normalize=0:duration=longest,apad=whole_dur=${total},atrim=0:${total},volume=1.25,alimiter=limit=0.9:level=disabled[out]`;
const narration = path.join(WORK, 'narration.wav');
run('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', mix, '-map', '[out]', narration]);

const mp4 = path.join(OUT, 'propertyguru-overview.mp4');
const ts = (x) => {
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
};
function writeSidecars() {
  const vtt = ['WEBVTT', ''];
  let c = 1;
  for (const s of timeline.scenes) {
    for (const x of s.sents) {
      const a = s.start + x.t;
      vtt.push(String(c++), `${ts(a)} --> ${ts(a + x.dur + 0.1)}`, x.text, '');
    }
  }
  fs.writeFileSync(path.join(OUT, 'propertyguru-overview.vtt'), vtt.join('\n'));
  fs.writeFileSync(
    path.join(OUT, 'video.json'),
    JSON.stringify(
      {
        title: script.title,
        file: 'propertyguru-overview.mp4',
        captions: 'propertyguru-overview.vtt',
        poster: 'poster.jpg',
        duration: Math.round(timeline.total),
        bytes: fs.statSync(mp4).size,
        chapters: timeline.scenes.map((s) => ({ id: s.id, title: s.chapter, start: Math.round(s.start * 10) / 10, text: s.sents.map((x) => x.text).join(' ') })),
      },
      null,
      1
    )
  );
}

// --audio-only: keep the rendered picture, replace the soundtrack (fast; use after tuning the mix, not the script timing).
if (process.argv.includes('--audio-only')) {
  const tmp = path.join(WORK, 'remux.mp4');
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-i', narration, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', tmp]);
  fs.copyFileSync(tmp, mp4);
  writeSidecars();
  console.log(`audio replaced: ${mp4}`);
  process.exit(0);
}

// 4. Page.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()));
await page.goto(`http://127.0.0.1:${port}/tools/video/scene.html`);
const personas = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/personas.json'), 'utf8')).personas.map((p) => ({ id: p.id, group: p.group }));
await page.evaluate(([tl, data]) => window.setup(tl, data), [timeline, { personas }]);
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
});

if (stills || stillsScenes) {
  fs.mkdirSync('/tmp/shots', { recursive: true });
  const times = stills || timeline.scenes.map((s) => s.start + s.sents[s.sents.length - 1].t + Math.min(2.4, s.sents[s.sents.length - 1].dur));
  const tag = Date.now() % 100000;
  for (const [i, t] of times.entries()) {
    await page.evaluate((x) => window.seek(x), t);
    await page.screenshot({ path: `/tmp/shots/vid-${stillsScenes ? timeline.scenes[i].id : String(t).replace('.', '_')}-${tag}.png` });
  }
  await browser.close();
  server.close();
  console.log(`stills written to /tmp/shots with tag ${tag}; scene starts:`, timeline.scenes.map((s) => `${s.id}@${s.start.toFixed(1)}`).join(' '));
  process.exit(0);
}

// 5. Frames straight into ffmpeg.
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', narration, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
const frames = Math.round(timeline.total * FPS);
const t0 = Date.now();
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.seek(t), i / FPS);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  if (i % 300 === 0) console.log(`frame ${i}/${frames} (${Math.round((Date.now() - t0) / 1000)} s)`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));

// 6. Poster, captions, manifest.
const posterAt = timeline.scenes.find((s) => s.id === 'money');
await page.evaluate((t) => window.seek(t), posterAt.start + posterAt.sents[2].t + 1.8);
await page.screenshot({ path: path.join(OUT, 'poster.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
server.close();

writeSidecars();
console.log(`done: ${mp4} (${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB, ${timeline.total.toFixed(1)} s)`);
