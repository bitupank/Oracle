// Dev harness: renders prototype screens in a real browser (shadow DOM, same as production) and screenshots them.
//   node tools/proto-shot.mjs <batch.json> <outDir> [--full]
// batch.json: [{ "name": "home-web", "fmt": "web", "spec": { "layout": "home", "brand": "pg-sg", "p": {}, "hot": "search" } }, ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { protoBundle } from '../src/lib/proto-bundle.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const [batchFile, outDir] = process.argv.slice(2);
const full = process.argv.includes('--full');
const batch = JSON.parse(fs.readFileSync(batchFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const { js, css } = protoBundle(src);
const fonts = fs.readFileSync(path.join(src, 'assets/css/fonts.css'), 'utf8').replace(/\.\.\/fonts\//g, `file://${src}/assets/fonts/`);
const html = `<!doctype html><meta charset="utf-8"><style>${fonts}html,body{margin:0;background:#888}</style><div id="h"></div><script>${js}</script>`;
const tmp = path.join(outDir, '_dev.html');
fs.writeFileSync(tmp, html);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const sizes = { web: [1440, 900], mweb: [390, 697], app: [390, 797] };
const page = await browser.newPage({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto('file://' + tmp);
for (const item of batch) {
  const [w, h] = sizes[item.fmt];
  await page.setViewportSize({ width: w + 20, height: h + 20 });
  const err = await page.evaluate(
    ({ spec, fmt, css, w, h }) => {
      const old = document.getElementById('h');
      const host = document.createElement('div');
      host.id = 'h';
      old.replaceWith(host);
      host.style.cssText = `position:absolute;left:10px;top:10px;width:${w}px;height:${h}px`;
      const root = host.attachShadow({ mode: 'open' });
      try {
        root.innerHTML = `<style>${css}</style>` + PGProto.render(spec, fmt);
      } catch (e) {
        return String(e.stack || e);
      }
      const hotEl = root.querySelector('[data-hot]');
      const sc = root.querySelector('.pf-scroll');
      if (hotEl && sc) {
        const r = hotEl.getBoundingClientRect(), v = sc.getBoundingClientRect();
        if (r.bottom > v.bottom - 8 || r.top < v.top + 8) hotEl.scrollIntoView({ block: 'center' });
      }
      return '';
    },
    { spec: item.spec, fmt: item.fmt, css, w, h },
  );
  if (err) logs.push(`[render ${item.name}] ${err}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const out = path.join(outDir, `${item.name}.png`);
  await page.screenshot({ path: out, clip: { x: 10, y: 10, width: w, height: h } });
  console.log('saved', out);
}
if (logs.length) console.log(logs.slice(0, 20).join('\n'));
await browser.close();
