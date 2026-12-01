// Produces anonymised, annotated screenshots for the design audit.
//   node tools/audit/annotate.mjs <srcDir> <outDir>
// People (agent names, avatars, licence numbers) and listing photos are blurred. Pin positions come from real element boxes.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright-core';
import { prepare, anonymise } from './lib.mjs';

const SRC = process.argv[2] || '/tmp/pgaudit';
const OUT = process.argv[3] || '/tmp/pgaudit/annotated';
fs.mkdirSync(OUT, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));



const SHOTS = [
  { id: 'sg-home-desktop', page: 'sg-home', vp: 'desktop', clip: { x: 0, y: 0, w: 1440, h: 900 }, pins: [
    { sel: '[da-id="mega-menu-navbar-desktop-container"]', at: 'l', label: 'Mega menu', note: 'Six top-level items; the DOM holds 6 level-1, 12 level-2 and 28 level-3 links. Wayfinding is rich but the labels (Buy / Rent / Sell / New Launch / Find Agent / Guides) mix intents and tools.' },
    { sel: '[da-id="install-app-button"]', at: 'c', label: 'Install app', note: 'A persistent app-install call to action in the web header. App-install nudge configuration (QR code, attribution links) ships with every page.' },
    { sel: '[da-id="mega-menu-navbar-login-button"]', at: 'c', label: 'Login', note: 'The only filled red button in the header, so login is the primary header action. Login unlocks shortlist, saved searches and notifications.' },
    { sel: '[da-id="video-container"]', at: 'c', label: 'Hero masthead', note: 'The hero is a video masthead. It is blank in this render because scripts are blocked; treat the grey band as a placeholder, not a design flaw.' },
    { sel: '[da-id="home-search-filter-widget-buy-lnk"]', at: 'l', label: 'Intent tabs', note: 'Four intents in one card: Buy, Rent, Sell, Home Value. "Home Value" feeds the seller funnel that agents and the data business care about.' },
    { sel: '[da-id="search-box-input"]', at: 'l', label: 'Search field', note: 'Localised placeholder ("HDB Estates like Ang Mo Kio"). Automated testing found no programmatic label on this input, which is a screen-reader gap.' },
    { sel: '[da-id="search-button"]', at: 'c', label: 'Search button', note: 'Primary red pill with icon and label. Strong affordance and a good hit area.' },
    { sel: '[da-id="quick-filter-property-type-search-root"]', at: 'l', label: 'Quick filters', note: 'Property type, Price and Bedroom as outlined pills. Grey placeholder-style text on white fails the contrast check on all three.' },
    { sel: '[da-id="home-search-segment-commercial-guru-link"]', at: 'c', label: 'Cross-brand link', note: 'A text link hands commercial seekers to CommercialGuru, a separate group brand. A small link carries a large strategic split.' },
  ] },
  { id: 'sg-srp-desktop', page: 'sg-search-sale', vp: 'desktop', clip: { x: 0, y: 0, w: 1440, h: 900 }, pins: [
    { sel: '[da-id="search-box-input"]', at: 'l', label: 'Location search', note: 'Single search field plus a "Save Search" button on the same row. Saving is a retention hook that needs login.' },
    { sel: '[da-id="more-filter-button"]', at: 'c', label: 'Filters + badge', note: 'The Filters button shows a count badge for active filters, a good state indicator.' },
    { sel: '[da-id="quick-filter-price-search-root"]', at: 'c', label: 'Quick filters', note: 'Price and Bedroom quick filters repeat the home-page pattern, so the mental model carries across pages.' },
    { sel: '[da-id="search-page-tabs-root"]', at: 'l', label: 'Result tabs', note: 'All / New Projects / Eligible Properties. "Eligible" is a Singapore-specific filter that bridges grants and buyer eligibility.' },
    { sel: '[da-id="map-search"]', at: 'c', label: 'Map toggle', note: 'Map is off by default and sits behind a toggle. Map-first rivals put geography on screen from the start.' },
    { sel: '[da-id="sort-by-search"]', at: 'c', label: 'Sort', note: '"Recommended" is the default sort. How it is ranked is not explained to the user or the agent.' },
    { sel: '[da-id="parent-listing-card-v2-regular"]', at: 'tl', label: 'Listing card', note: 'The first card leads with a coloured agent header (photo, name, agency, Contact). People come before property, which suits agent-led markets and also fuels the agents-as-customers business.' },
    { sel: '[da-id="links-block-0"]', at: 'tl', label: 'SEO link rail', note: 'A right-hand block of "Properties by bedroom / ownership / price" links. It serves search engines first and users second.' },
  ] },
  { id: 'sg-srp-card', page: 'sg-search-sale', vp: 'desktop', clipSel: '[da-id="parent-listing-card-v2-regular"]', pad: 14, pins: [
    { sel: '[da-id="listing-card-v2-contact-cta"]', at: 'c', label: 'Contact', note: 'Two contact CTAs per card (header and footer); 40 per page of 20 cards.' },
    { sel: '[da-id="listing-card-v2-gallery"]', at: 'tl', label: 'Photo gallery', note: 'Photo carousel with left/right buttons and indicators. Each card loads many images.' },
    { sel: '[da-id="listing-card-v2-shortlist-cta"]', at: 'c', label: 'Shortlist', note: 'Heart icon to shortlist. Icon-only; relies on a tooltip or accessible name.' },
    { sel: '[da-id="listing-card-v2-hide-cta"]', at: 'c', label: 'Hide', note: 'A "hide listing" control sits beside Shortlist: a rare feature that gives seekers control over noise.' },
    { sel: '[da-id="listing-card-v2-images-info-btn"]', at: 'c', label: 'Media badges', note: 'Photo count, plus floor plan, video and virtual-tour badges where available.' },
    { sel: '[da-id="listing-card-v2-price"]', at: 'l', label: 'Price', note: 'Price is the largest text and is followed by price per square foot (PSF), the metric Singapore buyers compare.' },
    { sel: '[da-id="listing-card-v2-title"]', at: 'l', label: 'Title', note: 'Project name and unit type as the headline.' },
    { sel: '[da-id="listing-card-v2-mrt"]', at: 'l', label: 'MRT distance', note: 'Walking distance to the nearest MRT station, a core Singapore decision factor.' },
    { sel: '[da-id="listing-card-v2-recency"]', at: 'l', label: 'Recency', note: 'Listing age. Freshness signals help buyers distrust stale listings.' },
    { sel: '[da-id="listing-card-v2-profile-cta"]', at: 'c', label: 'Agent profile', note: 'Link from the card to the agent profile, which shows the CEA registration and agency licence numbers.' },
  ] },
  { id: 'sg-project-desktop', page: 'sg-listing-project', vp: 'desktop', clip: { x: 0, y: 0, w: 1440, h: 900 }, pins: [
    { sel: '[da-id="overview-property-title-txt"]', at: 'l', label: 'Project title', note: 'Clear H1-level project name with address underneath.' },
    { sel: '[da-id="property-overview-amount"]', at: 'l', label: 'Price', note: 'Price range or starting price for the project.' },
    { sel: '[da-id="enquiry-widget"]', at: 'tl', label: 'Enquiry widget', note: 'A sticky enquiry card is the conversion engine: message, contact and WhatsApp options.' },
    { sel: '[da-id="shortlist-action-lnk"]', at: 'c', label: 'Shortlist', note: 'Shortlist, share, report and hide actions are grouped as text links.' },
    { sel: '[da-id="mrt-distance"]', at: 'l', label: 'MRT distance', note: 'Transit proximity is shown on the project overview too.' },
    { sel: '[da-id="metatable-item"]', at: 'l', label: 'Key facts table', note: 'A compact facts table (tenure, units, developer, completion) with a See more control.' },
  ] },
  { id: 'sg-mortgage-calculator', page: 'sg-listing-project', vp: 'desktop', clipSel: '[da-id="mortgage-calculator-section"]', pad: 16, pins: [
    { sel: '[da-id="mortgage-calculator-property-price-input"]', at: 'l', label: 'Property price', note: 'Price field. The archived render shows S$ 0 until scripts run, so whether it pre-fills from the listing was not tested.' },
    { sel: '[da-id="mortgage-calculator-loan-amount-input"]', at: 'l', label: 'Loan amount', note: 'Loan amount sits beside a loan-to-value (LTV) percentage, which ties the tool to Singapore’s lending limits.' },
    { sel: '[da-id="mortgage-calculator-interest-rate-input"]', at: 'l', label: 'Interest rate', note: 'Editable rate. The calculator does not say which bank rate it assumes.' },
    { sel: '[da-id="mortgage-calculator-loan-tenure-input"]', at: 'l', label: 'Tenure', note: 'Tenure in years; Singapore rules cap tenure for some loans.' },
    { sel: '[da-id="mortgage-calculator-calculate-btn"]', at: 'c', label: 'Calculate', note: 'Outputs monthly repayment, the principal and interest split and the upfront down-payment. No lender hand-off is visible in the static HTML; PropertyGuru closed its own mortgage arm in Feb 2025.' },
  ] },
  { id: 'sg-home-mobile', page: 'sg-home', vp: 'mobile', clip: { x: 0, y: 0, w: 390, h: 844 }, pins: [
    { sel: '[da-id="mega-menu-navbar-hamburger-menu-button"]', at: 'c', label: 'Menu', note: 'On mobile web the 46-link mega menu collapses into a hamburger.' },
    { sel: '[da-id="install-app-button"]', at: 'c', label: 'Get app', note: 'The header shows "Get app" instead of "Install app", and the Login button moves out of sight.' },
    { sel: '[da-id="home-search-filter-widget-buy-lnk"]', at: 'l', label: 'Intent tabs', note: 'Buy / Rent / Sell / Home Value remain, but the text is small (about 14 px).' },
    { sel: '[da-id="search-box-input"]', at: 'l', label: 'Search field', note: 'Single-line search with a red circular search button.' },
    { sel: '[da-id="quick-filter-property-type-search-root"]', at: 'l', label: 'Quick filters', note: 'Filters scroll sideways and are cut at the screen edge, which hides Bedroom. Discoverability depends on the partial chip.' },
  ] },
  { id: 'sg-srp-mobile', page: 'sg-search-sale', vp: 'mobile', clip: { x: 0, y: 0, w: 390, h: 844 }, pins: [
    { sel: '[da-id="search-box-input"]', at: 'l', label: 'Search', note: 'Search sits under a breadcrumb and a three-row header stack. Vertical space is tight.' },
    { sel: '[da-id="more-filter-button"]', at: 'c', label: 'Filters', note: 'Filters with count badge and horizontally scrolling quick filters.' },
    { sel: '[da-id="search-page-tabs-root"]', at: 'l', label: 'Tabs', note: 'All / New Projects / Eligible Properties tabs remain.' },
    { sel: '[da-id="parent-listing-card-v2-regular"]', at: 'tl', label: 'Listing card', note: 'One card per screen: large photo, agent header on top. Good scannability, long scroll.' },
  ] },
  { id: 'sg-project-mobile', page: 'sg-listing-project', vp: 'mobile', clip: { x: 0, y: 0, w: 390, h: 844 }, pins: [
    { sel: '[da-id="overview-property-title-txt"]', at: 'l', label: 'Title', note: 'Project title and address appear below the media area.' },
    { sel: '[da-id="whatsapp-widget-msg-btn"]', at: 'c', label: 'WhatsApp', note: 'A WhatsApp message button is built into the project page, matching local contact habits.' },
    { sel: '[da-id="enquiry-widget-contact-btn"]', at: 'c', label: 'Contact', note: 'Primary contact action; on mobile it should stay reachable while scrolling.' },
  ] },
];

const pagesHtml = new Map();
for (const s of SHOTS) if (!pagesHtml.has(s.page)) pagesHtml.set(s.page, prepare(fs.readFileSync(path.join(SRC, `${s.page}.html`), 'utf8'), manifest[s.page].origin));
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/p\//, '').replace(/\.html$/, '');
  if (!pagesHtml.has(name)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(pagesHtml.get(name));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const VP = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' },
};
const BLOCK_HOST = /(google-analytics|googletagmanager|doubleclick|facebook|hotjar|segment|clarity|tiktok|linkedin|twitter|criteo|outbrain|appsflyer|braze|sentry|datadog|onetrust|cloudflare|bing|yahoo|demdex)/i;
const ALLOW_HOST = /(\.|^)(pgimgs\.com|gstatic\.com|googleapis\.com|cloudfront\.net)$/i;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const index = {};
for (const s of SHOTS) {
  const ctx = await browser.newContext({ ...VP[s.vp], bypassCSP: true });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    const type = route.request().resourceType();
    if (u.hostname === '127.0.0.1') return route.continue();
    if (['script', 'xhr', 'fetch', 'websocket', 'ping', 'other'].includes(type) || BLOCK_HOST.test(u.hostname) || /propertyguru|ddproperty|batdongsan/i.test(u.hostname)) return route.abort();
    return ALLOW_HOST.test(u.hostname) ? route.continue() : route.abort();
  });
  const page = await ctx.newPage();
  try {
    await page.goto(`http://127.0.0.1:${port}/p/${s.page}.html`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForLoadState('load', { timeout: 25000 }).catch(() => {});
  } catch (e) {
    console.log('goto failed', s.id, e.message.split('\n')[0]);
    await ctx.close();
    continue;
  }
  await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(1500);
  await anonymise(page);
  let clip = s.clip ? { x: s.clip.x, y: s.clip.y, width: s.clip.w, height: s.clip.h } : null;
  if (s.clipSel) {
    const bb = await page.locator(s.clipSel).first().boundingBox();
    if (!bb) { console.log('skip (no box)', s.id); await ctx.close(); continue; }
    const pad = s.pad || 10;
    const sy = await page.evaluate(() => window.scrollY);
    clip = { x: Math.max(0, bb.x - pad), y: Math.max(0, bb.y + sy - pad), width: bb.width + pad * 2, height: bb.height + pad * 2 };
  }
  const pins = [];
  for (const p of s.pins) {
    const loc = page.locator(p.sel);
    const n = await loc.count();
    let placed = false;
    for (let i = 0; i < Math.min(n, 6) && !placed; i++) {
      const bb = await loc.nth(i).boundingBox();
      const sy = await page.evaluate(() => window.scrollY);
      if (!bb || bb.width < 4 || bb.height < 4) continue;
      const absY = bb.y + sy;
      if (absY < clip.y - 2 || absY > clip.y + clip.height || bb.x + 4 < clip.x || bb.x > clip.x + clip.width) continue;
      const pt = { c: [bb.x + bb.width / 2, absY + bb.height / 2], l: [bb.x + 14, absY + bb.height / 2], tl: [bb.x + 16, absY + 16] }[p.at || 'c'];
      pins.push({ n: pins.length + 1, x: +(((pt[0] - clip.x) / clip.width) * 100).toFixed(2), y: +(((pt[1] - clip.y) / clip.height) * 100).toFixed(2), label: p.label, note: p.note });
      placed = true;
    }
    if (!placed) console.log(`  pin not placed: ${s.id} ${p.sel}`);
  }
  await page.screenshot({ path: path.join(OUT, `${s.id}.jpg`), type: 'jpeg', quality: 82, fullPage: true, clip });
  index[s.id] = { page: s.page, snapshot: manifest[s.page].snapshot, label: manifest[s.page].label, viewport: s.vp, width: Math.round(clip.width), height: Math.round(clip.height), pins };
  console.log(`ok ${s.id}: ${pins.length}/${s.pins.length} pins, ${Math.round(clip.width)}x${Math.round(clip.height)}`);
  await ctx.close();
}
fs.writeFileSync(path.join(OUT, 'annotations.json'), JSON.stringify(index, null, 1));
await browser.close();
server.close();
