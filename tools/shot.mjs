// Screenshot helper using the installed Microsoft Edge via playwright-core.
//   node tools/shot.mjs <url> <out.png> [--w 1440] [--h 900] [--full] [--mobile] [--wait 600] [--click selector] [--eval "js"]
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const url = args[0];
const out = args[1];
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);
const w = Number(opt('w', 1440));
const h = Number(opt('h', 900));
const mobile = flag('mobile');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({
  viewport: { width: mobile ? 390 : w, height: mobile ? 844 : h },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  userAgent: mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' : undefined,
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()}`));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(Number(opt('wait', 600)));
const click = opt('click', '');
if (click) {
  await page.click(click);
  await page.waitForTimeout(500);
}
const ev = opt('eval', '');
if (ev) {
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const r = await page.evaluate(ev);
  if (r !== undefined) console.log('eval:', JSON.stringify(r));
  await page.waitForTimeout(400);
}
await page.screenshot({ path: out, fullPage: flag('full') });
if (logs.length) console.log(logs.slice(0, 15).join('\n'));
console.log('saved', out);
await browser.close();
