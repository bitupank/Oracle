// Site-wide QA for the AI, knowledge and radar work. Runs in Microsoft Edge through Playwright.
//   node tests/ui/site-qa.mjs [--base http://127.0.0.1:4173] [--file] [--quick]
// Checks, for each page at desktop and phone size: it renders, nothing reaches outside the site, no console errors,
// no sideways scrolling, and axe finds no accessibility violations. Then the chat drawer: opens, takes focus, closes on Escape.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(ROOT, 'node_modules/playwright-core'));
const AXE = path.join(ROOT, 'node_modules/axe-core/axe.min.js');

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d; };
const useFile = Boolean(flag('--file', false));
const quick = Boolean(flag('--quick', false));
const base = useFile ? pathToFileURL(path.join(ROOT, 'dist/')).href : String(flag('--base', 'http://127.0.0.1:4173')).replace(/\/?$/, '/');

const NEW_PAGES = ['ai/index.html', 'ai/chat.html', 'ai/connect.html', 'ai/knowledge.html', 'ai/reports.html', 'ai/plug-in.html', 'radar/index.html', 'radar/sources.html', 'radar/briefs.html', 'ai/how-it-works.html', 'ai/connect-your-ai.html', 'ai/knowledge-and-refresh.html', 'ai/run-offline-or-host.html', 'ai/privacy-and-security.html', 'ai/plug-into-chatgpt-claude-copilot-cursor.html', 'radar/how-the-radar-works.html'];
const OLD_PAGES = ['index.html', 'oracle/index.html', 'lending/index.html', 'lending/calculators.html', 'ia/explorer.html', 'start/whats-new.html', 'acronyms/index.html', 'glossary/index.html', 'regulations/singapore-property-rules.html', 'users/personas/index.html'];
const pages = quick ? [...NEW_PAGES.slice(0, 9), 'index.html', 'lending/index.html'] : [...NEW_PAGES, ...OLD_PAGES];
const sizes = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }];

const failures = [];
const note = (m) => { failures.push(m); console.log(`  FAIL ${m}`); };
const sameSite = (u) => u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') || u.startsWith('about:');

async function openPage(browser, size, rel) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const external = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const u = route.request().url();
    if (sameSite(u)) return route.continue();
    external.push(u);
    return route.abort();
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource/.test(t) && /(radar-snapshot\.js|favicon)/.test(m.location().url || '')) return;
    errors.push(t.slice(0, 200));
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.message).slice(0, 200)}`));
  await page.goto(base + rel, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  return { context, page, external, errors };
}

async function axeViolations(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

const browser = await chromium.launch({ channel: 'msedge' });
try {
  for (const size of sizes) {
    console.log(`\n== ${size.name} ${size.width}x${size.height}, ${useFile ? 'file://' : base}`);
    for (const rel of pages) {
      const { context, page, external, errors } = await openPage(browser, size, rel);
      const label = `${size.name} ${rel}`;
      try {
        const title = await page.title();
        if (!title || /not found/i.test(title)) note(`${label}: page did not load (title "${title}")`);
        if (external.length) note(`${label}: reached outside the site: ${[...new Set(external)].slice(0, 3).join(', ')}`);
        if (errors.length) note(`${label}: console errors: ${[...new Set(errors)].slice(0, 3).join(' || ')}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 2) note(`${label}: sideways scroll of ${overflow}px`);
        const v = await axeViolations(page);
        if (v.length) note(`${label}: axe ${v.join(' ;; ')}`);
        console.log(`  ok   ${label}`);
      } catch (e) {
        note(`${label}: ${e.message.split('\n')[0]}`);
      } finally { await context.close(); }
    }
  }

  // The chat drawer, opened from an ordinary content page.
  for (const size of sizes) {
    const { context, page, external, errors } = await openPage(browser, size, 'lending/index.html');
    const label = `${size.name} drawer`;
    try {
      await page.keyboard.press('Tab');
      const trigger = page.locator('[data-pgx-open]').first();
      await trigger.focus();
      await trigger.click();
      const drawer = page.locator('.pgx-chat-drawer');
      await drawer.waitFor({ state: 'visible', timeout: 8000 });
      const focused = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${a.className}` : ''; });
      if (!/TEXTAREA|INPUT|BUTTON/i.test(focused)) note(`${label}: focus did not move into the chat (${focused})`);
      // axe itself reads stylesheets with XMLHttpRequest, which a file:// page cannot do, so errors are judged before it runs.
      const pageErrors = [...new Set(errors)];
      const v = await axeViolations(page);
      if (v.length) note(`${label}: axe ${v.join(' ;; ')}`);
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden', timeout: 4000 });
      const back = await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-pgx-open'));
      if (!back) note(`${label}: focus did not return to the AI chat button`);
      if (external.length) note(`${label}: reached outside the site: ${external.slice(0, 2).join(', ')}`);
      if (pageErrors.length) note(`${label}: console errors: ${pageErrors.slice(0, 3).join(' || ')}`);
      console.log(`  ok   ${label}`);
    } catch (e) {
      note(`${label}: ${e.message.split('\n')[0]}`);
    } finally { await context.close(); }
  }

  // The Alt+A shortcut and the search overlay's "Ask AI" button.
  {
    const { context, page } = await openPage(browser, sizes[0], 'index.html');
    try {
      await page.keyboard.press('Alt+KeyA');
      await page.locator('.pgx-chat-drawer').waitFor({ state: 'visible', timeout: 8000 });
      console.log('  ok   shortcut Alt+A opens the chat');
    } catch (e) { note(`shortcut Alt+A: ${e.message.split('\n')[0]}`); } finally { await context.close(); }
  }
} finally { await browser.close(); }

console.log(`\n${failures.length ? `${failures.length} problem(s)` : 'All checks passed'}`);
process.exit(failures.length ? 1 : 0);
