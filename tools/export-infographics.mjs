// Render each built infographic SVG to a 2x PNG so the gallery can offer a PNG download.
//   npm run build && node tools/export-infographics.mjs [slug ...] && npm run build
// Reads dist/assets/infographics/*.svg, writes assets/infographics/*.png (committed inputs for the next build).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'dist/assets/infographics');
const OUT = path.join(ROOT, 'assets/infographics');
const only = process.argv.slice(2);

if (!fs.existsSync(SRC)) {
  console.error('dist/assets/infographics not found. Run `npm run build` first.');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.svg') && (!only.length || only.includes(f.replace(/\.svg$/, ''))));
const browser = await chromium.launch({ channel: 'msedge', headless: true });
let n = 0;
for (const f of files) {
  const svg = fs.readFileSync(path.join(SRC, f), 'utf8');
  const m = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  if (!m) {
    console.warn(`skip ${f}: no viewBox`);
    continue;
  }
  const w = Math.ceil(Number(m[1]));
  const h = Math.ceil(Number(m[2]));
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(path.join(SRC, f)).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(250);
  const out = path.join(OUT, f.replace(/\.svg$/, '.png'));
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: w, height: h } });
  await ctx.close();
  n++;
  console.log(`${f} -> ${path.relative(ROOT, out)} (${w}x${h} @2x)`);
}
await browser.close();
console.log(`Exported ${n} PNG file(s).`);
