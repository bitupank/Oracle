// Design-audit capture: renders archived PropertyGuru pages locally (scripts and trackers blocked) and measures them.
//   node tools/audit/capture.mjs <srcDir> <outDir> [name ...]
// Why archived copies: propertyguru.* sits behind Cloudflare bot protection that blocks automated and embedded browsers.
// Nothing here talks to propertyguru.* servers: HTML comes from the Wayback Machine, CSS/fonts/images from the public CDN.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { prepare, anonymise } from './lib.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SRC = process.argv[2] || '/tmp/pgaudit';
const OUT = process.argv[3] || '/tmp/pgaudit/out';
const only = process.argv.slice(4);
fs.mkdirSync(OUT, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const names = (only.length ? only : Object.keys(manifest)).filter((n) => fs.existsSync(path.join(SRC, `${n}.html`)));

const BLOCK_HOST = /(google-analytics|googletagmanager|doubleclick|facebook|fbcdn|hotjar|segment|snowplow|clarity|tiktok|linkedin|twitter|criteo|taboola|outbrain|appsflyer|branch\.io|adjust|braze|amplitude|mixpanel|sentry|datadog|newrelic|onetrust|cookielaw|cloudflare|bing|yahoo|adobe|demdex|sc-static|pinterest|reddit|quantserv|tapad|adsrvr|adnxs)/i;
const ALLOW_HOST = /(\.|^)(pgimgs\.com|gstatic\.com|googleapis\.com|cloudfront\.net)$/i;

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' },
};

const pagesHtml = new Map();
for (const n of names) pagesHtml.set(n, prepare(fs.readFileSync(path.join(SRC, `${n}.html`), 'utf8'), manifest[n].origin));
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/p\//, '').replace(/\.html$/, '');
  if (!pagesHtml.has(name)) {
    res.writeHead(404);
    return res.end('nf');
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(pagesHtml.get(name));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function measure(page, vp, htmlBytes) {
  return page.evaluate(
    ({ vp, htmlBytes }) => {
      const q = (s) => [...document.querySelectorAll(s)];
      const vis = (el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
      };
      const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent || el.getAttribute('title') || (el.querySelector('img[alt]') && el.querySelector('img[alt]').getAttribute('alt')) || '').trim();
      const imgs = q('img');
      const links = q('a[href]');
      const buttons = q('button, [role="button"]');
      const inputs = q('input:not([type=hidden]), select, textarea');
      const labelled = (i) => i.getAttribute('aria-label') || i.getAttribute('aria-labelledby') || i.getAttribute('title') || (i.id && document.querySelector(`label[for="${CSS.escape(i.id)}"]`)) || i.closest('label');
      const interactive = q('a[href], button, input:not([type=hidden]), select, textarea, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])').filter(vis);
      const small = (min) => interactive.filter((e) => { const r = e.getBoundingClientRect(); return r.width < min || r.height < min; });
      const sizes = {};
      const fams = {};
      const weights = {};
      const colors = new Set();
      const bgs = new Set();
      for (const el of q('body *')) {
        if (!el.childNodes.length) continue;
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!hasText || !vis(el)) continue;
        const cs = getComputedStyle(el);
        sizes[cs.fontSize] = (sizes[cs.fontSize] || 0) + 1;
        const f = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        fams[f] = (fams[f] || 0) + 1;
        weights[cs.fontWeight] = (weights[cs.fontWeight] || 0) + 1;
        colors.add(cs.color);
        if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)') bgs.add(cs.backgroundColor);
      }
      let maxDepth = 0;
      const all = q('*');
      for (const e of all) { let d = 0; for (let p = e; p; p = p.parentElement) d++; if (d > maxDepth) maxDepth = d; }
      const heads = q('h1,h2,h3,h4,h5,h6').filter(vis).map((h) => [Number(h.tagName[1]), h.textContent.trim().replace(/\s+/g, ' ').slice(0, 70)]);
      let skips = 0;
      for (let i = 1; i < heads.length; i++) if (heads[i][0] - heads[i - 1][0] > 1) skips++;
      const meta = (n) => { const m = document.querySelector(`meta[name="${n}"]`); return m ? m.content : ''; };
      const og = (n) => { const m = document.querySelector(`meta[property="${n}"]`); return m ? m.content : ''; };
      const ld = q('script[type="application/ld+json"]').map((s) => { try { const j = JSON.parse(s.textContent); return (Array.isArray(j) ? j : [j]).map((x) => x['@type']).flat().join(','); } catch (e) { return 'invalid'; } });
      const nextData = document.getElementById('__NEXT_DATA__');
      const vm = document.querySelector('meta[name="viewport"]');
      const can = document.querySelector('link[rel="canonical"]');
      return {
        viewport: vp,
        title: document.title,
        titleLen: document.title.length,
        description: meta('description'),
        descriptionLen: meta('description').length,
        lang: document.documentElement.lang,
        viewportMeta: vm ? vm.content : '',
        canonical: can ? can.href : '',
        hreflang: q('link[rel="alternate"][hreflang]').map((l) => l.getAttribute('hreflang')),
        og: { title: og('og:title'), image: og('og:image') ? 'yes' : 'no', type: og('og:type') },
        jsonLd: ld,
        htmlBytes,
        nextDataBytes: nextData ? nextData.textContent.length : 0,
        domNodes: all.length,
        maxDomDepth: maxDepth,
        scripts: q('script').length,
        stylesheets: q('link[rel="stylesheet"]').length,
        inlineStyleAttrs: q('[style]').length,
        images: imgs.length,
        imagesNoAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
        imagesEmptyAlt: imgs.filter((i) => i.getAttribute('alt') === '').length,
        imagesLazy: imgs.filter((i) => i.loading === 'lazy').length,
        imagesNoDims: imgs.filter((i) => !i.getAttribute('width') && !i.getAttribute('height')).length,
        svgs: q('svg').length,
        links: links.length,
        linksNoName: links.filter((a) => !name(a)).length,
        buttons: buttons.length,
        buttonsNoName: buttons.filter((b) => !name(b)).length,
        inputs: inputs.length,
        inputsNoLabel: inputs.filter((i) => !labelled(i)).length,
        landmarks: { header: q('header,[role=banner]').length, nav: q('nav,[role=navigation]').length, main: q('main,[role=main]').length, footer: q('footer,[role=contentinfo]').length, search: q('[role=search]').length },
        headings: heads.slice(0, 40),
        h1Count: q('h1').length,
        headingSkips: skips,
        tabindexPositive: q('[tabindex]').filter((e) => Number(e.getAttribute('tabindex')) > 0).length,
        ariaAttrs: q('*').reduce((n, e) => n + [...e.attributes].filter((a) => a.name.startsWith('aria-')).length, 0),
        interactive: interactive.length,
        targetsUnder24: small(24).length,
        targetsUnder44: small(44).length,
        fontSizes: sizes,
        fontFamilies: fams,
        fontWeights: weights,
        uniqueTextColors: colors.size,
        uniqueBackgrounds: bgs.size,
        pageHeight: document.documentElement.scrollHeight,
        horizontalScroll: document.documentElement.scrollWidth > innerWidth + 1,
      };
    },
    { vp, htmlBytes },
  );
}

const results = {};
for (const name of names) {
  results[name] = {};
  const htmlBytes = fs.statSync(path.join(SRC, `${name}.html`)).size;
  for (const [vp, opts] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ ...opts, javaScriptEnabled: true, bypassCSP: true });
    const reqStats = { total: 0, byType: {}, blocked: 0 };
    await ctx.route('**/*', (route) => {
      const u = new URL(route.request().url());
      const type = route.request().resourceType();
      reqStats.total++;
      reqStats.byType[type] = (reqStats.byType[type] || 0) + 1;
      if (u.hostname === '127.0.0.1') return route.continue();
      if (['script', 'xhr', 'fetch', 'websocket', 'ping', 'other'].includes(type)) { reqStats.blocked++; return route.abort(); }
      if (BLOCK_HOST.test(u.hostname) || /propertyguru|ddproperty|batdongsan/i.test(u.hostname)) { reqStats.blocked++; return route.abort(); }
      if (ALLOW_HOST.test(u.hostname)) return route.continue();
      reqStats.blocked++;
      return route.abort();
    });
    const page = await ctx.newPage();
    try {
      await page.goto(`http://127.0.0.1:${port}/p/${name}.html`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1200);
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(1500);
      const m = await measure(page, vp, htmlBytes);
      await anonymise(page);
      await page.addScriptTag({ content: AXE });
      const axe = await page.evaluate(async () => {
        const r = await axe.run(document, { resultTypes: ['violations', 'incomplete'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
        const pick = (v) => ({ id: v.id, impact: v.impact, help: v.help, tags: v.tags.filter((t) => /wcag|best/.test(t)), count: v.nodes.length, samples: v.nodes.slice(0, 3).map((n) => ({ target: (n.target || []).join(' '), html: (n.html || '').slice(0, 160), summary: (n.failureSummary || '').split('\n').slice(0, 3).join(' | ') })) });
        return { violations: r.violations.map(pick), incomplete: r.incomplete.map(pick), passes: r.passes.length };
      });
      const cap = vp === 'desktop' ? 5200 : 6400;
      const fullH = m.pageHeight;
      await page.screenshot({ path: path.join(OUT, `${name}.${vp}.jpg`), type: 'jpeg', quality: 80, fullPage: true, clip: { x: 0, y: 0, width: opts.viewport.width, height: Math.min(fullH, cap) } });
      await page.screenshot({ path: path.join(OUT, `${name}.${vp}.fold.jpg`), type: 'jpeg', quality: 84 });
      results[name][vp] = { ...m, requests: reqStats, axe };
      console.log(`ok ${name} ${vp}: h=${fullH} imgs=${m.images} axe=${axe.violations.length} violations`);
    } catch (e) {
      console.log(`FAIL ${name} ${vp}: ${e.message.split('\n')[0]}`);
      results[name][vp] = { error: e.message.split('\n')[0] };
    }
    await ctx.close();
  }
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
await browser.close();
server.close();
console.log('saved', path.join(OUT, 'results.json'));
