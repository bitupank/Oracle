// Infographic builders. Each returns { slug, title, blurb, svg, caption, sources, table? } or null when data is missing.
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, COUNTRY_NAMES } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix, relPath } from '../templates/layout.mjs';
import { C, SERIES, FONT_HEAD, makePoster, SHADOW_DEFS, stackedBars, groupedBars, hbars, donut, pill, card, arrow, wrap, textLines, esc, fmtNum } from '../lib/svg.mjs';
import { classifySource, SOURCE_TYPE_LABELS } from '../lib/sources.mjs';
import { loanTermTradeOff, paymentSplit, upfrontCostsByCountry, lendingLimits, journeyLength } from './lending.mjs';

const arr = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const yearOf = (d) => Number(String(d).slice(0, 4));
const fracYear = (d) => {
  const s = String(d);
  const y = Number(s.slice(0, 4));
  const m = s.length >= 7 ? Number(s.slice(5, 7)) : 6;
  const dd = s.length >= 10 ? Number(s.slice(8, 10)) : 15;
  return y + (m - 1) / 12 + (dd - 1) / 365;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d) => {
  const s = String(d);
  if (s.length >= 7) return `${MONTHS[Number(s.slice(5, 7)) - 1] || ''} ${s.slice(0, 4)}`.trim();
  return s;
};
const TYPE_COLOR = { founding: C.red, funding: C.green, acquisition: C.navy, divestiture: C.muted2, launch: C.purple, listing: C.red, leadership: C.orange, restructuring: C.muted2, market: C.blue, regulation: C.gold, other: C.muted2 };

// ---------- 1. Company timeline ----------
function companyTimeline(ctx) {
  const evs = arr(ctx.data.timeline).filter((e) => e && e.date && e.title);
  if (evs.length < 6) return null;
  const sorted = [...evs].sort((a, b) => fracYear(a.date) - fracYear(b.date));
  let use = sorted.filter((e) => Number(e.importance) === 3);
  if (use.length < 8) use = sorted.filter((e) => Number(e.importance) >= 2);
  if (use.length < 8) use = sorted;
  use = use.slice(0, 18);
  const W = 1800;
  const x0 = 90;
  const x1 = W - 90;
  const yMin = Math.floor(fracYear(use[0].date));
  const yMax = Math.ceil(fracYear(use[use.length - 1].date));
  const X = (d) => x0 + ((fracYear(d) - yMin) / Math.max(1, yMax - yMin)) * (x1 - x0);
  const cardW = 188;
  // Events that sit close together on the axis share one card, so dense stretches (the 2024-25 take-private) stay readable.
  const groups = [];
  for (const e of use) {
    const it = { e, x: X(e.date) };
    const g = groups[groups.length - 1];
    if (g && it.x - g.items[g.items.length - 1].x < 64) g.items.push(it);
    else groups.push({ items: [it] });
  }
  for (const g of groups) {
    g.mx = g.items.reduce((a, b) => a + b.x, 0) / g.items.length;
    g.multi = g.items.length > 1;
    g.w = g.multi ? 252 : cardW;
    g.px = Math.max(x0 + g.w / 2 - 40, Math.min(x1 - g.w / 2 + 40, g.mx));
    g.blocks = g.items.map((it) => ({ it, lines: wrap(it.e.title, g.w - 28, 13.5).slice(0, 3) }));
    g.h = g.multi ? 20 + g.blocks.reduce((a, bl) => a + 24 + bl.lines.length * 18, 0) : 46 + g.blocks[0].lines.length * 18;
  }
  // Six rows: three levels above the axis (0 to 2) and three below (3 to 5). Cards never overlap, and a stem never crosses a nearer card.
  const rows = [[], [], [], [], [], []];
  const place = (g) => {
    for (const r of [0, 3, 1, 4, 2, 5]) {
      if (!rows[r].every((c) => Math.abs(c.px - g.px) > (c.w + g.w) / 2 + 10)) continue;
      const base = r < 3 ? 0 : 3;
      const level = r - base;
      let bad = false;
      for (let k = 0; k < 3; k++) {
        if (k < level && rows[base + k].some((c) => Math.abs(c.px - g.mx) < c.w / 2 + 10)) bad = true;
        if (k > level && rows[base + k].some((c) => Math.abs(c.mx - g.px) < g.w / 2 + 10)) bad = true;
      }
      if (!bad) return r;
    }
    return 5;
  };
  for (const g of groups) {
    g.row = place(g);
    rows[g.row].push(g);
  }
  // Vertical layout from what was actually placed.
  const GAP = 26;
  const offsets = [0, 1].map((side) => {
    const out = [];
    let acc = 36;
    for (let l = 0; l < 3; l++) {
      const hs = rows[side * 3 + l].map((c) => c.h);
      const lh = hs.length ? Math.max(...hs) : 0;
      out.push({ off: acc, h: lh });
      if (lh) acc += lh + GAP;
    }
    return { levels: out, extent: acc - (acc > 36 ? GAP : 0) };
  });
  const axisY = 124 + offsets[0].extent;
  const H = axisY + offsets[1].extent + 128;
  let body = SHADOW_DEFS + `<line x1="${x0 - 30}" y1="${axisY}" x2="${x1 + 30}" y2="${axisY}" stroke="${C.ink2}" stroke-width="3" stroke-linecap="round"/>`;
  for (let y = yMin; y <= yMax; y++) {
    const xx = x0 + ((y - yMin) / Math.max(1, yMax - yMin)) * (x1 - x0);
    body += `<line x1="${xx}" y1="${axisY - 6}" x2="${xx}" y2="${axisY + 6}" stroke="${C.ink2}"/>` + ((y - yMin) % 2 === 0 ? `<text x="${xx}" y="${axisY + 24}" font-size="12" fill="${C.muted}" text-anchor="middle">${y}</text>` : '');
  }
  for (const g of groups) {
    const up = g.row < 3;
    const level = g.row % 3;
    const side = offsets[up ? 0 : 1].levels[level];
    const cy = up ? axisY - side.off - g.h : axisY + side.off;
    const stemY1 = up ? cy + g.h : cy;
    const col = TYPE_COLOR[g.items[0].e.type] || C.muted2;
    const left = g.px - g.w / 2;
    if (g.multi) body += `<line x1="${g.items[0].x}" y1="${axisY}" x2="${g.items[g.items.length - 1].x}" y2="${axisY}" stroke="${col}" stroke-width="6" stroke-linecap="round" opacity=".55"/>`;
    body += `<line x1="${g.mx}" y1="${axisY}" x2="${g.mx}" y2="${stemY1}" stroke="${col}" stroke-width="2" stroke-dasharray="${level ? '4 3' : ''}"/>`;
    for (const it of g.items) body += `<circle cx="${it.x}" cy="${axisY}" r="7" fill="${TYPE_COLOR[it.e.type] || C.muted2}" stroke="#fff" stroke-width="3"/>`;
    body += card(left, cy, g.w, g.h, { stroke: C.line }) + `<rect x="${left}" y="${cy}" width="5" height="${g.h}" rx="2.5" fill="${col}"/>`;
    let ty = cy + 24;
    g.blocks.forEach((bl, bi) => {
      const c2 = TYPE_COLOR[bl.it.e.type] || C.muted2;
      if (g.multi && bi > 0) body += `<line x1="${left + 16}" x2="${left + g.w - 14}" y1="${ty - 14}" y2="${ty - 14}" stroke="${C.line}"/>`;
      body += `<text x="${left + 16}" y="${ty}" font-size="13" font-weight="700" fill="${c2}" font-family="${FONT_HEAD}">${esc(fmtDate(bl.it.e.date))}</text>`;
      body += textLines(bl.lines, left + 16, ty + 20, { size: 13.5, lh: 1.33, fill: C.ink });
      ty += 24 + bl.lines.length * 18;
    });
  }
  // legend
  const types = [...new Set(use.map((e) => e.type))];
  let lx = 48;
  types.forEach((t) => {
    body += `<circle cx="${lx + 6}" cy="${H - 62}" r="6" fill="${TYPE_COLOR[t] || C.muted2}"/><text x="${lx + 18}" y="${H - 57}" font-size="12.5" fill="${C.ink2}">${esc(t)}</text>`;
    lx += 40 + t.length * 8;
  });
  const svg = makePoster({ id: 'company-timeline', w: W, h: H, title: 'PropertyGuru, 2007 to today: the milestones that shaped it', subtitle: 'Founding, funding, acquisitions, the NYSE listing and the EQT take-private. Full list on the timeline page.', source: 'Sources: PropertyGuru filings, press releases and reputable media; see the dated list below for each event.', asOf: 'Nov 2026' }, () => body);
  const srcs = [];
  for (const e of use) for (const s of arr(e.sources)) if (s && s.url && !srcs.some((x) => x.url === s.url)) srcs.push(s);
  const table = `<div class="timeline">${sorted.map((e, i) => `<div class="tl-item${Number(e.importance) === 3 ? ' major' : ''}" id="evt-${i}" data-type="${E(e.type)}"><div class="tl-date">${E(fmtDate(e.date))}${e.country && e.country !== 'ALL' ? ` · ${E(e.country)}` : ''}</div><h3>${E(e.title)}</h3><p>${E(e.detail)}</p>${arr(e.sources).length ? `<p class="src-meta">${arr(e.sources).slice(0, 2).map((s) => `<a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(s.publisher || s.title || 'source')}</a>`).join(' · ')}</p>` : ''}</div>`).join('')}</div>`;
  for (const [i, e] of sorted.entries()) ctx.index.add({ t: 'e', u: `infographics/company-timeline.html#evt-${i}`, p: 'Company timeline', c: 'company', h: `${fmtDate(e.date)}: ${e.title}`, x: `${fmtDate(e.date)} — ${e.title}. ${e.detail || ''}`, k: `history timeline ${e.type || ''} ${e.country || ''}` });
  ctx.exportMd.push(`# Company timeline\n\n${sorted.map((e) => `- ${e.date}: ${e.title} — ${e.detail || ''}`).join('\n')}`);
  return { slug: 'company-timeline', title: 'Company timeline', blurb: `${sorted.length} dated events from 2007, with the milestones on a poster.`, svg, caption: 'Milestones only. The full dated list with sources is below the poster.', sources: srcs.slice(0, 8), table, tableTitle: `All ${sorted.length} events` };
}

// ---------- 2. Revenue and profit ----------
function seriesByPrefix(fin, prefix) {
  return arr(fin.series).filter((s) => String(s.id).startsWith(prefix));
}
function valueAt(s, period) {
  const p = arr(s && s.points).find((x) => x.period === period);
  return p ? num(p.value) : null;
}
function annualPeriods(fin) {
  const set = new Set();
  for (const s of arr(fin.series)) for (const p of arr(s.points)) if (/^FY\s?\d{4}$/.test(String(p.period))) set.add(String(p.period));
  return [...set].sort();
}
function revenueProfit(ctx) {
  const fin = ctx.data.financials;
  if (!fin || fin.__invalid || !arr(fin.series).length) return null;
  const find = (id) => fin.series.find((s) => s.id === id);
  const total = find('revenue_total');
  const periods = annualPeriods(fin).filter((p) => valueAt(total, p) !== null);
  if (periods.length < 2) return null;
  // The four geographic segments plus fintech and data add up to total revenue. The "marketplaces" line is their subtotal, so it is not stacked again.
  const SEG = [['revenue_seg_singapore', 'Singapore', C.red], ['revenue_seg_malaysia', 'Malaysia', C.navy], ['revenue_seg_vietnam', 'Vietnam', C.orange], ['revenue_seg_other_asia', 'Other Asia (Thailand, Indonesia)', C.green], ['revenue_seg_fintech_data', 'Fintech and data', C.purple]];
  const segSeries = SEG.map(([id, name, color]) => ({ name, color, values: periods.map((p) => valueAt(find(id), p)) })).filter((s) => s.values.some((v) => v !== null));
  const segSum = (i) => segSeries.reduce((a, s) => a + (s.values[i] || 0), 0);
  const unsplit = { name: 'Total (not split by segment)', color: C.muted2, values: periods.map((p, i) => (segSum(i) === 0 ? valueAt(total, p) : null)) };
  const series = segSeries.length >= 3 ? [...segSeries, ...(unsplit.values.some((v) => v) ? [unsplit] : [])] : [{ name: 'Total revenue', color: C.red, values: periods.map((p) => valueAt(total, p)) }];
  const ebitda = find('adjusted_ebitda');
  const net = find('net_loss_or_profit');
  const profit = [ebitda && { name: 'Adjusted EBITDA', color: C.navy, values: periods.map((p) => valueAt(ebitda, p)) }, net && { name: 'Net profit or loss', color: C.red, values: periods.map((p) => valueAt(net, p)) }].filter((s) => s && s.values.some((v) => v !== null));
  const unit = (total && total.unit) || 'SGD m';
  const orig = valueAt(find('adjusted_ebitda_original_definition'), 'FY2022');
  const e22 = valueAt(ebitda, 'FY2022');
  const note = orig !== null && e22 !== null ? `FY2022 adjusted EBITDA is shown on the restated basis (S$${e22.toFixed(1)}m). As first reported it was S$${orig.toFixed(1)}m, before the company stopped adding back listed-company costs from 2023.` : '';
  const W = 1300;
  const H = 770;
  const svg = makePoster({ id: 'revenue-profit', w: W, h: H, title: 'Revenue, adjusted EBITDA and net result, by year', subtitle: `${unit}, years ending 31 December. Adjusted EBITDA is the company’s own non-IFRS profit measure. It adds back items such as share-based pay, so it can sit far above the net result.`, source: 'Sources: PropertyGuru Form 20-F and 6-K earnings releases (see the data explorer for each figure).', asOf: fmtDate((fin.meta && fin.meta.asOf) || '2026-11') }, (top) => {
    let b = SHADOW_DEFS;
    b += `<text x="48" y="${top + 6}" font-size="15" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Revenue by segment</text>`;
    b += stackedBars({ x: 40, y: top + 14, w: 700, h: 470, categories: periods, series, unit });
    if (profit.length) {
      b += `<text x="790" y="${top + 6}" font-size="15" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Two ways to measure profit</text>`;
      b += groupedBars({ x: 780, y: top + 14, w: 480, h: 470, categories: periods, series: profit, unit });
    }
    if (note) b += textLines(wrap(note, W - 96, 13), 48, top + 520, { size: 13, fill: C.ink2, lh: 1.35 });
    return b;
  });
  const srcs = [];
  for (const s of arr(fin.series)) for (const p of arr(s.points)) if (p.source && p.source.url && !srcs.some((x) => x.url === p.source.url)) srcs.push(p.source);
  const ids = ['revenue_total', 'adjusted_ebitda', 'net_loss_or_profit'];
  const rows = ids.map((id) => fin.series.find((s) => s.id === id)).filter(Boolean);
  const table = rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Metric</th>${periods.map((p) => `<th>${E(p)}</th>`).join('')}</tr></thead><tbody>${rows.map((s) => `<tr><th scope="row">${E(s.label)} (${E(s.unit || '')})</th>${periods.map((p) => `<td>${valueAt(s, p) === null ? '–' : E(valueAt(s, p).toLocaleString('en-US'))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  return { slug: 'revenue-profit', title: 'Revenue and profit measures', blurb: 'Annual revenue by segment, with adjusted EBITDA next to the net result.', svg, caption: 'Annual figures as reported by PropertyGuru before it went private in Dec 2024. Grey bars are years where the data has no segment split.', sources: srcs.slice(0, 6), table, tableTitle: 'The numbers behind the chart' };
}
function revenueByCountry(ctx) {
  const fin = ctx.data.financials;
  if (!fin || fin.__invalid) return null;
  const cs = seriesByPrefix(fin, 'revenue_cty_').filter((s) => arr(s.points).some((p) => num(p.value) !== null));
  const periods = annualPeriods(fin);
  if (cs.length < 2 || periods.length < 1) return null;
  const last = [...periods].reverse().find((p) => cs.some((s) => valueAt(s, p) !== null));
  const items = cs.map((s, i) => ({ label: s.id.replace('revenue_cty_', '').toUpperCase(), value: valueAt(s, last) || 0, color: SERIES[i % SERIES.length] })).filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const tot = items.reduce((a, b) => a + b.value, 0);
  const group = valueAt(fin.series.find((s) => s.id === 'revenue_total'), last);
  const fin2 = valueAt(fin.series.find((s) => s.id === 'revenue_seg_fintech_data'), last);
  const extra = group !== null && fin2 !== null ? ` The group total of S$${group.toFixed(0)}m also includes S$${fin2.toFixed(0)}m of fintech and data, which is reported as its own segment.` : '';
  const svg = makePoster({ id: 'revenue-by-country', w: 1100, h: 620, title: `Where the revenue comes from, ${last}`, subtitle: `Marketplace revenue by country (S$${tot.toFixed(0)}m).${extra} Singapore concentration is the number to watch.`, source: 'Source: PropertyGuru Form 20-F segment and geographic disclosures.', asOf: fmtDate((fin.meta && fin.meta.asOf) || '2026-11') }, (top) => donut({ cx: 300, cy: top + 220, r: 170, items: items.map((i) => ({ ...i, label: COUNTRY_NAMES[i.label] || i.label })), centerTop: fmtNum(tot, 0), centerBottom: `${cs[0].unit || 'SGD m'}, marketplaces` }) + items.map((it, i) => `<rect x="620" y="${top + 60 + i * 44}" width="16" height="16" rx="4" fill="${it.color}"/><text x="646" y="${top + 73 + i * 44}" font-size="16" fill="${C.ink}">${esc(COUNTRY_NAMES[it.label] || it.label)}</text><text x="900" y="${top + 73 + i * 44}" font-size="16" font-weight="700" fill="${C.ink}" text-anchor="end" font-family="${FONT_HEAD}">${fmtNum(it.value, 1)}</text><text x="1000" y="${top + 73 + i * 44}" font-size="14" fill="${C.muted}" text-anchor="end">${((it.value / tot) * 100).toFixed(0)}%</text>`).join(''));
  return { slug: 'revenue-by-country', title: 'Revenue by country', blurb: `Share of marketplace revenue by market in ${last}.`, svg, caption: 'Shares computed from the reported country revenue lines, which cover the marketplaces only.', sources: [] };
}

// ---------- 3. Conceptual diagrams ----------
function flywheel() {
  const nodes = [
    ['More agents list', 'Agents pay to list because buyers are here.'],
    ['More listings', 'Choice and freshness make search worth using.'],
    ['More home seekers', 'People return, search and share the app and site.'],
    ['More leads', 'Seekers contact agents and developers.'],
    ['Better agent results', 'Leads close; agents renew and buy more.'],
  ];
  const W = 1100;
  const H = 760;
  const cx = 550;
  const cy = 420;
  const R = 230;
  const svg = makePoster({ id: 'flywheel', w: W, h: H, title: 'The marketplace flywheel', subtitle: 'Why a property portal gets stronger as it grows, and why a new rival finds it hard to catch up.', source: 'Conceptual model (Inference) based on the two-sided marketplace logic described in PropertyGuru’s public filings. Not company data.', asOf: 'Nov 2026' }, () => {
    let b = SHADOW_DEFS + `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${C.redLight}" stroke-width="3" stroke-dasharray="6 8"/>`;
    b += `<circle cx="${cx}" cy="${cy}" r="86" fill="${C.redLightest}" stroke="${C.redLight}"/><text x="${cx}" y="${cy - 6}" font-size="17" font-weight="600" text-anchor="middle" fill="${C.redDark}" font-family="${FONT_HEAD}">Network</text><text x="${cx}" y="${cy + 16}" font-size="17" font-weight="600" text-anchor="middle" fill="${C.redDark}" font-family="${FONT_HEAD}">effects</text>`;
    nodes.forEach((n, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length;
      const nx = cx + Math.cos(a) * R;
      const ny = cy + Math.sin(a) * R;
      const w = 250;
      const h = 92;
      const bx = nx - w / 2;
      const by = ny - h / 2;
      const na = -Math.PI / 2 + (((i + 1) % nodes.length) * 2 * Math.PI) / nodes.length;
      const mx = cx + Math.cos((a + (i === nodes.length - 1 ? na + 2 * Math.PI : na)) / 2) * (R + 8);
      const my = cy + Math.sin((a + (i === nodes.length - 1 ? na + 2 * Math.PI : na)) / 2) * (R + 8);
      b += card(bx, by, w, h, { stroke: C.line });
      b += `<circle cx="${bx + 26}" cy="${by + 26}" r="14" fill="${C.red}"/><text x="${bx + 26}" y="${by + 31}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT_HEAD}">${i + 1}</text>`;
      b += `<text x="${bx + 50}" y="${by + 31}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(n[0])}</text>`;
      b += textLines(wrap(n[1], w - 36, 13), bx + 18, by + 56, { size: 13, fill: C.ink2, lh: 1.3 });
      b += arrow(mx - 4, my - 4, mx + 4, my + 4, { color: C.red, width: 3, head: 11 });
    });
    return b;
  });
  return { slug: 'flywheel', title: 'The marketplace flywheel', blurb: 'Why scale compounds in a property portal.', svg, caption: 'Conceptual diagram (Inference). It explains the logic described in the business pages; it is not a measurement.', sources: [] };
}
function ecosystemMap() {
  const W = 1200;
  const H = 780;
  const hub = [600, 420];
  const spokes = [
    { n: 'Home seekers', d: 'Search free. Give attention, data and demand.', a: -90, c: C.red },
    { n: 'Agents', d: 'Pay subscriptions. Supply listings. Want leads.', a: -30, c: C.navy },
    { n: 'Developers', d: 'Pay for campaigns. Supply new-launch projects.', a: 30, c: C.orange },
    { n: 'Banks & lenders', d: 'Paid loan commissions and ad fees until Feb 2025.', a: 90, c: C.green },
    { n: 'Agencies', d: 'Own the agent relationship. Pressure on pricing.', a: 150, c: C.purple },
    { n: 'Regulators', d: 'Set rules on agents, ads, data and tax.', a: 210, c: C.gold },
  ];
  const R = 270;
  const svg = makePoster({ id: 'ecosystem-map', w: W, h: H, title: 'Who gives what to whom', subtitle: 'The PropertyGuru ecosystem: money, leads, listings, data and rules flow between six groups.', source: 'Conceptual map (Inference) assembled from the business, sales and regulation pages. Not company data.', asOf: 'Nov 2026' }, () => {
    let b = SHADOW_DEFS;
    spokes.forEach((s) => {
      const rad = (s.a * Math.PI) / 180;
      const sx = hub[0] + Math.cos(rad) * R * 1.25;
      const sy = hub[1] + Math.sin(rad) * R * 0.82;
      b += arrow(hub[0] + Math.cos(rad) * 88, hub[1] + Math.sin(rad) * 70, sx - Math.cos(rad) * 70, sy - Math.sin(rad) * 38, { color: s.c, width: 2.5, head: 9 });
      const w = 230;
      const h = 96;
      b += card(sx - w / 2, sy - h / 2, w, h) + `<rect x="${sx - w / 2}" y="${sy - h / 2}" width="${w}" height="8" rx="4" fill="${s.c}"/>`;
      b += `<text x="${sx - w / 2 + 16}" y="${sy - h / 2 + 34}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(s.n)}</text>` + textLines(wrap(s.d, w - 32, 13), sx - w / 2 + 16, sy - h / 2 + 56, { size: 13, fill: C.ink2, lh: 1.3 });
    });
    b += `<ellipse cx="${hub[0]}" cy="${hub[1]}" rx="106" ry="76" fill="${C.red}"/><text x="${hub[0]}" y="${hub[1] - 4}" font-size="19" font-weight="600" fill="#fff" text-anchor="middle" font-family="${FONT_HEAD}">PropertyGuru</text><text x="${hub[0]}" y="${hub[1] + 20}" font-size="13" fill="#ffd9d6" text-anchor="middle">property marketplaces</text>`;
    return b;
  });
  return { slug: 'ecosystem-map', title: 'Ecosystem map', blurb: 'Six groups, and what flows between them.', svg, caption: 'Conceptual diagram (Inference). See the users and business sections for the evidence.', sources: [] };
}

// ---------- 4. Regulation visuals ----------
// Short cell text for the matrix. Each figure comes from data/foreign-ownership.json; the full
// wording and exceptions stay on the regulation pages. Re-check these when that file changes.
const FOREIGN_HEADLINES = {
  SG: { regulator: 'LDAU for landed; HDB for flats', price: 'No price floor found', cap: 'No cap on condos; landed homes need approval', tenure: 'The title governs: freehold or leasehold', extra: '60% Additional Buyer’s Stamp Duty' },
  MY: { regulator: 'State Authority, for each purchase', price: 'RM1M baseline; states roughly RM500k to RM3M', cap: 'No national quota; state consent needed', tenure: 'The title governs; Perak bars foreign freehold', extra: '8% stamp duty from 1 Jan 2026 (was 4%)' },
  TH: { regulator: 'Land Department land offices', price: 'No price floor found', cap: '49% of a condo building’s floor area', tenure: 'Condo: freehold. Land lease: 30 years at most', extra: '2% transfer fee; the 0.01% rate is for Thai buyers only' },
  VN: { regulator: 'Provincial authorities', price: 'No price floor found', cap: '30% of flats per building; 250 landed homes per ward-sized area', tenure: 'Up to 50 years, extendable once', extra: 'No foreigner surcharge found' },
  ID: { regulator: 'ATR/BPN and PPAT deed officials', price: 'IDR 1B to 5B by province and type', cap: 'No quota; deals under the floor are void', tenure: 'Right of use (hak pakai), not freehold', extra: 'No foreigner surcharge found' },
};
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
};
function foreignBuyerMatrix(ctx) {
  const fo = ctx.data['foreign-ownership'];
  if (!fo || fo.__invalid || arr(fo.countries).length < 3) return null;
  const rows = arr(fo.countries);
  const W = 1500;
  const rowH = 106;
  const H = 280 + rows.length * rowH;
  const cols = [
    ['Country', 44, 190],
    ['Apartment', 240, 130],
    ['Landed home', 384, 130],
    ['Price floor', 534, 200],
    ['Cap or quota', 752, 250],
    ['Maximum tenure', 1020, 210],
    ['Extra cost for foreigners', 1248, 210],
  ];
  const tone = { yes: [C.greenLight, C.greenDark, 'Yes'], conditional: [C.goldLight, '#7a4d00', 'Conditional'], no: [C.redLightest, C.redDark, 'No'] };
  const vn = rows.find((r) => r.code === 'VN');
  const draftAt = vn ? String(vn.summary || '').search(/A draft|The amended Housing Law/) : -1;
  const draftNote = draftAt >= 0 ? `Vietnam: ${vn.summary.slice(draftAt).replace(/^[AT]/, (m) => m.toLowerCase())}` : '';
  const asOf = fmtDate(fo.asOf || '2026-11');
  const svg = makePoster({ id: 'foreign-buyer-matrix', w: W, h: H, title: 'Can a foreigner buy a home? Five countries, five answers', subtitle: `Rules as of ${asOf}. Always confirm with the official source and a local lawyer.`, source: 'Sources: official regulator and statute pages listed on the Regulation data tables page. Not legal advice.', asOf }, (top) => {
    let b = SHADOW_DEFS;
    cols.forEach(([t, x]) => (b += `<text x="${x}" y="${top + 10}" font-size="13" font-weight="700" fill="${C.muted}" letter-spacing=".06em">${esc(t.toUpperCase())}</text>`));
    rows.forEach((c, i) => {
      const y = top + 26 + i * rowH;
      const h = FOREIGN_HEADLINES[c.code] || {
        regulator: clip(arr(c.approvalBodies)[0], 40),
        price: c.minimumPrice && c.minimumPrice.value ? `From ${c.minimumPrice.currency || ''} ${fmtNum(Number(c.minimumPrice.value))}` : 'No price floor found',
        cap: clip(c.quotaOrCap, 80),
        tenure: clip(c.maxTenure, 70),
        extra: clip(arr(c.extraTaxes)[0] && `${arr(c.extraTaxes)[0].rate} ${arr(c.extraTaxes)[0].name}`, 60) || 'None found',
      };
      b += card(28, y, W - 56, rowH - 12, { stroke: C.line });
      b += `<text x="${cols[0][1]}" y="${y + 38}" font-size="22" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(c.name)}</text>`;
      b += textLines(wrap(h.regulator, cols[0][2] - 6, 12.5).slice(0, 2), cols[0][1], y + 60, { size: 12.5, fill: C.muted, lh: 1.3 });
      [['apartment', 1], ['landed', 2]].forEach(([k, ci]) => {
        const t = tone[c[k]] || [C.grey, C.muted, c[k] || 'n/a'];
        b += pill(cols[ci][1], y + 24, t[2], { fill: t[0], color: t[1], size: 14, h: 32, padX: 14 }).svg;
      });
      [['price', 3], ['cap', 4], ['tenure', 5], ['extra', 6]].forEach(([k, ci]) => {
        b += textLines(wrap(h[k], cols[ci][2] - 12, 14).slice(0, 4), cols[ci][1], y + 34, { size: 14, fill: C.ink, lh: 1.32 });
      });
    });
    const ly = top + 26 + rows.length * rowH + 6;
    b += pill(44, ly, 'Yes', { fill: C.greenLight, color: C.greenDark, size: 13, h: 28, padX: 14 }).svg + `<text x="106" y="${ly + 19}" font-size="13" fill="${C.ink2}">open to foreigners</text>`;
    b += pill(270, ly, 'Conditional', { fill: C.goldLight, color: '#7a4d00', size: 13, h: 28, padX: 14 }).svg + `<text x="394" y="${ly + 19}" font-size="13" fill="${C.ink2}">allowed with approval, a quota, a price floor or another condition</text>`;
    b += pill(900, ly, 'No', { fill: C.redLightest, color: C.redDark, size: 13, h: 28, padX: 14 }).svg + `<text x="958" y="${ly + 19}" font-size="13" fill="${C.ink2}">not allowed (Thailand: no freehold land)</text>`;
    if (draftNote) b += textLines(wrap(draftNote, W - 96, 13).slice(0, 2), 44, ly + 54, { size: 13, fill: C.ink2, lh: 1.35 });
    return b;
  });
  const srcs = [];
  for (const c of rows) for (const s of arr(c.sources)) if (s && s.url && !srcs.some((x) => x.url === s.url)) srcs.push(s);
  return { slug: 'foreign-buyer-matrix', title: 'Foreign buyer rules compared', blurb: 'Apartment, landed, minimum price, quota and tenure in five countries.', svg, caption: 'Summary of the cited rules. Details and exceptions are on the regulation pages.', sources: srcs.slice(0, 8) };
}
function coolingTimeline(ctx) {
  const cm = ctx.data['cooling-measures'];
  if (!cm || cm.__invalid || arr(cm.measures).length < 6) return null;
  const ms = arr(cm.measures).filter((m) => m && m.date && m.measure).sort((a, b) => fracYear(a.date) - fracYear(b.date));
  const tight = (m) => m.direction === 'tighten';
  const y0 = yearOf(ms[0].date);
  const y1 = yearOf(ms[ms.length - 1].date);
  const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
  const by = Object.fromEntries(years.map((y) => [y, { t: [], l: [] }]));
  ms.forEach((m) => by[yearOf(m.date)][tight(m) ? 't' : 'l'].push(m));
  const maxT = Math.max(...years.map((y) => by[y].t.length));
  const maxL = Math.max(...years.map((y) => by[y].l.length));
  // Busiest three-year stretch of tightening, found from the data.
  let best = { start: y0, n: -1 };
  for (let s = y0; s <= y1 - 2; s++) {
    const n = [s, s + 1, s + 2].reduce((a, y) => a + by[y].t.length, 0);
    if (n >= best.n) best = { start: s, n };
  }
  const W = 1100;
  const unit = 21;
  const px0 = 64;
  const px1 = W - 40;
  const colW = (px1 - px0) / years.length;
  const barW = Math.min(30, colW - 8);
  const cx = (y) => px0 + (years.indexOf(y) + 0.5) * colW;
  const CAT = { ABSD: 'ABSD', SSD: 'SSD', BSD: 'BSD', LTV: 'LTV', TDSR: 'TDSR', MSR: 'MSR', HDB: 'HDB', supply: 'Supply', other: 'Other' };
  const colA = 48;
  const colB = 572;
  const textW = 470;
  const rowOf = (m) => {
    const ls = wrap(m.measure, textW - 22, 13.5);
    return { m, ls, h: 24 + ls.length * 18 + 12 };
  };
  const rows = ms.map(rowOf);
  const total = rows.reduce((s, r) => s + r.h, 0);
  let acc = 0;
  const split = rows.findIndex((r) => (acc += r.h) >= total / 2);
  const left = rows.slice(0, split + 1);
  const right = rows.slice(split + 1);
  const listH = Math.max(left.reduce((s, r) => s + r.h, 0), right.reduce((s, r) => s + r.h, 0));
  const chartH = 64 + maxT * unit + maxL * unit + 44;
  const H = 120 + chartH + 70 + listH + 134;
  const svg = makePoster({ id: 'cooling-timeline', w: W, h: H, title: 'Singapore’s property cooling measures, 2009 to today', subtitle: 'Each tightening step (red) changes what buyers can borrow or pay in tax. Relief steps are green. Portals feel these as sudden shifts in enquiries.', source: 'Sources: IRAS, MAS, HDB and MND announcements (the Regulation data tables page lists every dated source).', asOf: fmtDate(cm.asOf || '2026-11') }, (top) => {
    let b = '';
    const base = top + 64 + maxT * unit;
    // Highlight band behind the busiest stretch.
    const bx = px0 + (best.start - y0) * colW;
    b += `<rect x="${bx.toFixed(1)}" y="${top + 6}" width="${(colW * 3).toFixed(1)}" height="${chartH - 14}" rx="12" fill="${C.redLightest}"/>`;
    b += `<text x="${(bx + colW * 1.5).toFixed(1)}" y="${top + 28}" font-size="12.5" font-weight="700" fill="${C.redDark}" text-anchor="middle">${best.start} to ${best.start + 2}: ${best.n} tightening steps</text>`;
    b += `<text x="${(bx + colW * 1.5).toFixed(1)}" y="${top + 44}" font-size="11.5" fill="${C.redDark}" text-anchor="middle">the busiest stretch</text>`;
    b += `<line x1="${px0 - 8}" y1="${base}" x2="${px1 + 8}" y2="${base}" stroke="${C.ink2}" stroke-width="2"/>`;
    years.forEach((y) => {
      by[y].t.forEach((m, k) => {
        b += `<rect x="${(cx(y) - barW / 2).toFixed(1)}" y="${base - (k + 1) * unit + 1.5}" width="${barW}" height="${unit - 3}" rx="4" fill="${C.red}"><title>${esc(fmtDate(m.date))} ${esc(CAT[m.category] || m.category)}: ${esc(m.measure)}</title></rect>`;
      });
      by[y].l.forEach((m, k) => {
        b += `<rect x="${(cx(y) - barW / 2).toFixed(1)}" y="${base + 3 + k * unit + 1.5}" width="${barW}" height="${unit - 3}" rx="4" fill="${C.green}"><title>${esc(fmtDate(m.date))} ${esc(CAT[m.category] || m.category)}: ${esc(m.measure)}</title></rect>`;
      });
      b += `<text x="${cx(y).toFixed(1)}" y="${base + maxL * unit + 24}" font-size="11.5" fill="${C.muted}" text-anchor="middle">${y}</text>`;
    });
    b += `<text x="${px0 - 12}" y="${base - 6}" font-size="11.5" fill="${C.muted}" text-anchor="end">Tighter</text><text x="${px0 - 12}" y="${base + 16}" font-size="11.5" fill="${C.muted}" text-anchor="end">Easier</text>`;
    // Ordered list of every step.
    const ly = top + chartH + 30;
    b += `<text x="${colA}" y="${ly}" font-size="19" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Every step, in order</text><text x="${W - 48}" y="${ly}" font-size="13" fill="${C.muted}" text-anchor="end">${ms.length} measures</text>`;
    const drawCol = (list, x) => {
      let y = ly + 24;
      list.forEach(({ m, ls, h }) => {
        const col = tight(m) ? C.red : C.green;
        b += `<circle cx="${x + 6}" cy="${y + 8}" r="6" fill="${col}"/><text x="${x + 22}" y="${y + 13}" font-size="13" font-weight="700" fill="${col === C.red ? C.redDark : C.greenDark}">${esc(fmtDate(m.date))}</text><text x="${x + 22 + 84}" y="${y + 13}" font-size="12" font-weight="600" fill="${C.muted}" letter-spacing=".04em">${esc((CAT[m.category] || m.category).toUpperCase())}</text>`;
        b += textLines(ls, x + 22, y + 33, { size: 13.5, lh: 1.33, fill: C.ink });
        y += h;
      });
    };
    drawCol(left, colA);
    drawCol(right, colB);
    const gy = ly + 24 + listH + 14;
    b += textLines(wrap('ABSD = Additional Buyer’s Stamp Duty (extra tax on buying another home or as a foreigner). SSD = Seller’s Stamp Duty (tax on quick resales). BSD = Buyer’s Stamp Duty. LTV = loan-to-value limit. TDSR = total debt servicing ratio (cap on all debt payments against income). MSR = mortgage servicing ratio (HDB loans). HDB = public housing.', W - 96, 12.5, 0.55), colA, gy, { size: 12.5, fill: C.ink2, lh: 1.35 });
    return b;
  });
  const srcs = [];
  for (const m of ms) if (m.source && m.source.url && !srcs.some((x) => x.url === m.source.url)) srcs.push(m.source);
  return { slug: 'cooling-timeline', title: 'Singapore cooling measures timeline', blurb: `${ms.length} measures since ${y0}: tightening steps above the line, relief steps below.`, svg, caption: 'One block per measure; hover a block for its detail. The full dated table is on the Regulation data tables page.', sources: srcs.slice(0, 8) };
}

// ---------- 5. Market, competitors, personas ----------
function marketSnapshot(ctx) {
  const ms = ctx.data['market-stats'];
  if (!ms || ms.__invalid || arr(ms.stats).length < 10) return null;
  const countries = ['SG', 'MY', 'TH', 'VN', 'ID'];
  const wanted = [['population_million', 'Population (million)'], ['gdp_per_capita_usd', 'GDP per person (US$)'], ['homeownership_pct', 'Home-ownership rate (%)'], ['internet_penetration_pct', 'Internet users (%)'], ['smartphone_penetration_pct', 'Smartphone penetration (%)'], ['avg_mortgage_rate_pct', 'Indicative mortgage rate (%), not like-for-like']];
  const panels = wanted.map(([m, label]) => ({ label, items: countries.map((c, i) => { const s = arr(ms.stats).find((x) => x.country === c && x.metric === m); return { label: c, value: s ? num(s.value) : null, color: SERIES[i % SERIES.length], period: s && s.period }; }) })).filter((p) => p.items.filter((i) => i.value !== null).length >= 3);
  if (panels.length < 3) return null;
  const W = 1500;
  const H = 880;
  const svg = makePoster({ id: 'market-snapshot', w: W, h: H, title: 'Five markets side by side', subtitle: 'Same metrics, same colours: the scale of the opportunity and the digital readiness differ sharply by country.', source: 'Sources: national statistics offices, central banks, World Bank and DataReportal (see the Country data explorer for each value and period).', asOf: 'Nov 2026' }, (top) => {
    let b = '';
    panels.slice(0, 6).forEach((p, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 40 + col * 480;
      const y = top + 10 + row * 330;
      b += `<text x="${x + 6}" y="${y + 6}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(p.label)}</text>` + hbars({ x, y: y + 22, w: 450, items: p.items, rowH: 44, labelW: 44, digits: 1 });
    });
    if (panels.some((p) => /mortgage/i.test(p.label))) b += textLines(wrap('Mortgage rates are not like-for-like. Each is the indicative figure described on the Country data explorer: a lowest advertised package, a bank offer, a promotional rate or the low end of a common range. Do not compare them as averages.', W - 96, 12.5), 48, top + 10 + 330 + 300, { size: 12.5, fill: C.ink2, lh: 1.35 });
    return b;
  });
  return { slug: 'market-snapshot', title: 'Five markets side by side', blurb: 'Population, income, ownership, connectivity and mortgage rates.', svg, caption: 'Latest available period per country; periods differ slightly. See the data explorer for exact values.', sources: [] };
}
function competitorLandscape(ctx) {
  const comps = arr(ctx.competitors).filter((c) => !/^pg-/.test(c.id));
  if (comps.length < 8) return null;
  const cols = ['SG', 'MY', 'TH', 'VN', 'ID'];
  const tcolor = { portal: C.navy, classifieds: C.orange, 'agency-portal': C.purple, government: C.green, social: C.blue, ai: C.red, aggregator: C.gold, 'developer-direct': C.muted2, 'global-benchmark': C.muted2 };
  const W = 1600;
  const colW = 290;
  const pgn = { SG: 'PropertyGuru', MY: 'PropertyGuru and iProperty', TH: 'DDproperty', VN: 'Batdongsan', ID: 'exited in 2023' };
  // "Name (owner or note)" becomes a bold name with the note underneath.
  const parts = (n) => {
    const m = String(n).match(/^(.*?)\s*\((.*)\)\s*$/);
    return m ? { main: m[1], sub: m[2] } : { main: String(n), sub: '' };
  };
  const chip = (cp) => {
    const { main, sub } = parts(cp.name);
    const ls = wrap(main, colW - 28 - 58, 13.5);
    const subTxt = sub ? (sub.length > 36 ? `${sub.slice(0, 35)}…` : sub) : '';
    return { cp, ls, subTxt, h: 14 + ls.length * 17 + (subTxt ? 15 : 0) };
  };
  const lists = cols.map((c) => comps.filter((x) => arr(x.countries).includes(c)).map(chip));
  const colH = lists.map((l) => l.reduce((s, ch) => s + ch.h + 8, 0));
  const panelH = 92 + Math.max(...colH, 120) + 12;
  const H = 150 + panelH + 110;
  const svg = makePoster({ id: 'competitor-landscape', w: W, h: H, title: 'Who PropertyGuru competes with, by country', subtitle: 'Portals, classifieds, agency sites, government platforms and social channels. Colour shows the type of rival.', source: 'Sources: see the Competitors section and the directory for each profile and its evidence.', asOf: 'Nov 2026' }, (top) => {
    let b = '';
    cols.forEach((c, ci) => {
      const x = 50 + ci * (colW + 10);
      b += `<rect x="${x}" y="${top}" width="${colW}" height="${panelH}" rx="16" fill="${C.grey2}" stroke="${C.line}"/><text x="${x + 18}" y="${top + 32}" font-size="20" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(COUNTRY_NAMES[c])}</text>`;
      b += `<rect x="${x + 14}" y="${top + 46}" width="${colW - 28}" height="28" rx="14" fill="${c === 'ID' ? C.muted2 : C.red}"/><text x="${x + colW / 2}" y="${top + 65}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${esc(pgn[c])}</text>`;
      let y = top + 88;
      if (!lists[ci].length) b += textLines(wrap('No separate rival profiles in the dataset yet. See the Competitors section for this market.', colW - 40, 12.5), x + 20, y + 16, { size: 12.5, fill: C.muted, lh: 1.35 });
      lists[ci].forEach(({ cp, ls, subTxt, h }) => {
        const col = tcolor[cp.type] || C.muted2;
        const tl = String(cp.threatToPropertyGuru || '').toLowerCase();
        b += `<rect x="${x + 14}" y="${y}" width="${colW - 28}" height="${h}" rx="${Math.min(16, h / 2)}" fill="#fff" stroke="${col}" stroke-width="1.5"/><circle cx="${x + 32}" cy="${y + h / 2}" r="6" fill="${col}"/>`;
        b += textLines(ls, x + 48, y + 7 + 13, { size: 13.5, fill: C.ink, lh: 1.26, weight: 600 });
        if (subTxt) b += `<text x="${x + 48}" y="${y + 7 + ls.length * 17 + 9}" font-size="11" fill="${C.muted}">${esc(subTxt)}</text>`;
        if (tl === 'high') b += `<circle cx="${x + colW - 32}" cy="${y + h / 2}" r="5" fill="${C.red}"><title>High threat</title></circle>`;
        y += h + 8;
      });
    });
    const ly = top + panelH + 30;
    let lx = 50;
    Object.entries(tcolor).filter(([t]) => comps.some((c) => c.type === t)).forEach(([t, col]) => {
      b += `<circle cx="${lx + 6}" cy="${ly}" r="6" fill="${col}"/><text x="${lx + 18}" y="${ly + 5}" font-size="12.5" fill="${C.ink2}">${esc(t)}</text>`;
      lx += 40 + t.length * 8;
    });
    b += `<circle cx="${lx + 14}" cy="${ly}" r="5" fill="${C.red}"/><text x="${lx + 26}" y="${ly + 5}" font-size="12.5" fill="${C.ink2}">red dot = high threat</text>`;
    return b;
  });
  return { slug: 'competitor-landscape', title: 'Competitor landscape by country', blurb: 'Rivals in each market, coloured by type.', svg, caption: 'A rival can appear in more than one country. Threat level is the research team’s judgement with stated reasons in the directory.', sources: [] };
}
function personaMap(ctx) {
  const ps = ctx.personas;
  if (!ps || ps.length < 8) return null;
  const groups = { 'home-seeker': ['Home seekers', C.red], owner: ['Owners & landlords', C.purple], agent: ['Agents', C.navy], developer: ['Developers', C.orange], finance: ['Lenders & brokers', C.green], internal: ['Inside PropertyGuru', C.muted2], stakeholder: ['Regulators', C.gold] };
  // Three columns of whole groups, ordered so the column heights stay close.
  const layout = [['home-seeker'], ['agent', 'developer', 'finance'], ['internal', 'owner', 'stakeholder']];
  const W = 1200;
  const colW = 372;
  const gap = 18;
  const x0 = 36;
  const of = (g) => ps.filter((p) => p.group === g);
  const lines = (p) => wrap(String(p.archetype || p.name || ''), colW - 82, 13);
  const chipH = (p) => 16 + lines(p).length * 17;
  const groupH = (g) => 56 + of(g).reduce((s, p) => s + chipH(p) + 8, 0) + 6;
  const colH = layout.map((gs) => gs.filter((g) => of(g).length).reduce((s, g) => s + groupH(g) + 14, 0));
  const H = 150 + Math.max(...colH) + 66;
  const svg = makePoster({ id: 'persona-map', w: W, h: H, title: `${ps.length} personas, seven groups`, subtitle: 'Who uses PropertyGuru or shapes how it works. Each chip is a proto-persona built from public evidence.', source: 'Proto-personas built from regulator statistics, published research and public job descriptions. Not interview data.', asOf: 'Nov 2026' }, (top) => {
    let b = '';
    layout.forEach((gs, ci) => {
      const x = x0 + ci * (colW + gap);
      let y = top;
      gs.filter((g) => of(g).length).forEach((g) => {
        const [label, col] = groups[g];
        const gh = groupH(g);
        b += `<rect x="${x}" y="${y}" width="${colW}" height="${gh}" rx="16" fill="${C.grey2}" stroke="${C.line}"/><rect x="${x}" y="${y}" width="${colW}" height="8" rx="4" fill="${col}"/><text x="${x + 16}" y="${y + 36}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(label)}</text><text x="${x + colW - 16}" y="${y + 36}" font-size="13" fill="${C.muted}" text-anchor="end">${of(g).length}</text>`;
        let cy = y + 52;
        of(g).forEach((p) => {
          const h = chipH(p);
          const ls = lines(p);
          b += `<rect x="${x + 10}" y="${cy}" width="${colW - 20}" height="${h}" rx="${Math.min(18, h / 2)}" fill="#fff" stroke="${col}"/><circle cx="${x + 32}" cy="${cy + h / 2}" r="13" fill="${col}"/><text x="${x + 32}" y="${cy + h / 2 + 4}" font-size="10.5" font-weight="700" fill="#fff" text-anchor="middle">${esc(arr(p.countries)[0] || '')}</text>`;
          b += textLines(ls, x + 56, cy + h / 2 - ((ls.length - 1) * 17) / 2 + 4.6, { size: 13, lh: 1.3, fill: C.ink });
          cy += h + 8;
        });
        y += gh + 14;
      });
    });
    return b;
  });
  return { slug: 'persona-map', title: 'Persona map', blurb: 'All personas grouped by role.', svg, caption: 'Circle shows the primary country. Open the Personas page for the full detail of each.', sources: [] };
}
function appRatings(ctx) {
  const ad = ctx.data['app-store'];
  if (!ad || ad.__invalid || arr(ad.apps).length < 2) return null;
  const apps = arr(ad.apps).filter((a) => num(a.rating) !== null);
  const themes = arr(ad.reviewAnalysis && ad.reviewAnalysis.themes).filter((t) => num(t.count) !== null).sort((a, b) => b.count - a.count).slice(0, 10);
  const W = 1400;
  const H = 720;
  const svg = makePoster({ id: 'app-ratings', w: W, h: H, title: 'What app-store reviewers say about PropertyGuru apps', subtitle: `Store ratings (out of 5) and the themes found in ${ad.reviewAnalysis && ad.reviewAnalysis.sampleSize ? ad.reviewAnalysis.sampleSize : 'a sample of'} recent reviews.`, source: 'Sources: Apple App Store and Google Play public listings and Apple’s public review feeds. Self-selected samples; read with care.', asOf: 'Nov 2026' }, (top) => `<text x="48" y="${top + 10}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Store rating</text>` + hbars({ x: 40, y: top + 24, w: 620, items: apps.slice(0, 10).map((a, i) => ({ label: `${a.name.replace(/PropertyGuru\s*/i, 'PG ').slice(0, 22)} ${a.platform === 'ios' ? '· iOS' : '· Android'}`, value: num(a.rating), color: a.platform === 'ios' ? C.navy : C.green })), rowH: 40, labelW: 220, max: 5 }) + (themes.length ? `<text x="740" y="${top + 10}" font-size="16" font-weight="600" fill="${C.ink}" font-family="${FONT_HEAD}">Review themes (count of reviews)</text>` + hbars({ x: 730, y: top + 24, w: 640, items: themes.map((t) => ({ label: t.theme.length > 26 ? t.theme.slice(0, 25) + '…' : t.theme, value: num(t.count), color: t.sentiment === 'positive' ? C.green : t.sentiment === 'negative' ? C.red : C.gold })), rowH: 40, labelW: 230 }) : ''));
  return { slug: 'app-ratings', title: 'App ratings and review themes', blurb: 'Store ratings and what reviewers talk about.', svg, caption: 'Green = positive theme, red = negative, gold = mixed.', sources: [] };
}
function sourceMix(ctx) {
  const all = ctx.allSources || [];
  if (all.length < 20) return null;
  const by = {};
  for (const s of all) by[s.type] = (by[s.type] || 0) + 1;
  const items = Object.entries(SOURCE_TYPE_LABELS).filter(([t]) => by[t]).map(([t, l], i) => ({ label: l, value: by[t], color: SERIES[i % SERIES.length] }));
  const svg = makePoster({ id: 'source-mix', w: 1100, h: 620, title: 'What this knowledge base is built on', subtitle: `${all.length} unique sources. Filings, regulators and company documents are first-hand; the rest are reputable secondary sources.`, source: 'Computed from the citations on every page.', asOf: 'Nov 2026' }, (top) => donut({ cx: 280, cy: top + 215, r: 165, items, centerTop: String(all.length), centerBottom: 'sources' }) + items.map((it, i) => `<rect x="560" y="${top + 50 + i * 40}" width="16" height="16" rx="4" fill="${it.color}"/><text x="586" y="${top + 63 + i * 40}" font-size="15" fill="${C.ink}">${esc(it.label)}</text><text x="1000" y="${top + 63 + i * 40}" font-size="15" font-weight="700" fill="${C.ink}" text-anchor="end">${it.value}</text>`).join(''));
  return { slug: 'source-mix', title: 'Source mix', blurb: 'How many sources of each type back this site.', svg, caption: 'Types are assigned automatically from each URL; a few may be mis-labelled.', sources: [] };
}
function auditScorecard(ctx) {
  const da = ctx.data['design-audit'];
  if (!da || da.__invalid || arr(da.dimensions).length < 4) return null;
  const dims = arr(da.dimensions);
  const W = 1300;
  const H = 760;
  const cx = 360;
  const cy = 440;
  const R = 220;
  const n = dims.length;
  const P = (i, r) => [cx + Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / n) * r, cy + Math.sin(-Math.PI / 2 + (i * 2 * Math.PI) / n) * r];
  const svg = makePoster({ id: 'audit-scorecard', w: W, h: H, title: da.title || 'Design audit scorecard', subtitle: da.subtitle || 'Each dimension is scored 1 (weak) to 5 (strong) from evidence on the audit pages.', source: da.source || 'Scores are the auditor’s judgement from the evidence listed on each audit page.', asOf: 'Nov 2026' }, () => {
    let b = '';
    [1, 2, 3, 4, 5].forEach((lv) => (b += `<polygon points="${dims.map((_, i) => P(i, (R * lv) / 5).join(',')).join(' ')}" fill="none" stroke="${lv === 5 ? C.line : '#eceef2'}"/>`));
    dims.forEach((d, i) => {
      const [x, y] = P(i, R + 26);
      b += `<line x1="${cx}" y1="${cy}" x2="${P(i, R)[0]}" y2="${P(i, R)[1]}" stroke="#eceef2"/><text x="${x}" y="${y + 4}" font-size="13" font-weight="600" fill="${C.ink}" text-anchor="${Math.abs(x - cx) < 12 ? 'middle' : x > cx ? 'start' : 'end'}">${esc(d.label)}</text>`;
    });
    b += `<polygon points="${dims.map((d, i) => P(i, (R * (num(d.score) || 0)) / 5).join(',')).join(' ')}" fill="${C.red}" fill-opacity=".16" stroke="${C.red}" stroke-width="3"/>`;
    dims.forEach((d, i) => { const [x, y] = P(i, (R * (num(d.score) || 0)) / 5); b += `<circle cx="${x}" cy="${y}" r="6" fill="${C.red}" stroke="#fff" stroke-width="2"><title>${esc(d.label)}: ${d.score}/5</title></circle>`; });
    dims.forEach((d, i) => {
      const y = 190 + i * 62;
      b += `<rect x="780" y="${y}" width="470" height="52" rx="12" fill="${C.grey2}" stroke="${C.line}"/><text x="800" y="${y + 24}" font-size="14" font-weight="600" fill="${C.ink}">${esc(d.label)}</text><text x="1228" y="${y + 24}" font-size="16" font-weight="700" fill="${C.red}" text-anchor="end" font-family="${FONT_HEAD}">${d.score}/5</text>${textLines(wrap(d.note || '', 430, 12).slice(0, 1), 800, y + 42, { size: 12, fill: C.muted })}`;
    });
    return b;
  });
  return { slug: 'audit-scorecard', title: 'Design audit scorecard', blurb: 'Eight dimensions scored from the evidence.', svg, caption: 'Scores are judgements, not measurements. Each one is justified on the audit pages.', sources: [] };
}

// ---------- Page building ----------
function figureHtml(ctx, ig, route) {
  const R = rootPrefix(route);
  const pngExists = ctx.igPng.has(ig.slug);
  const srcs = arr(ig.sources).slice(0, 5).map((s) => (s.url ? `<a href="${E(s.url)}" target="_blank" rel="noopener noreferrer">${E(s.publisher || s.title || 'source')}</a>` : E(s.title || ''))).join(' · ');
  return `<figure class="figure" id="fig-${ig.slug}"><div class="figure__body">${ig.svg}</div><figcaption><span class="src">${E(ig.caption)}${srcs ? ` Sources: ${srcs}.` : ''}</span><span class="actions"><a class="btn btn--ghost btn--sm" href="${R}assets/infographics/${ig.slug}.svg" download>${icon('download', { size: 14 })} SVG</a>${pngExists ? `<a class="btn btn--ghost btn--sm" href="${R}assets/infographics/${ig.slug}.png" download>${icon('download', { size: 14 })} PNG</a>` : ''}</span></figcaption></figure>`;
}

export function registerInfographics(ctx, { head }) {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
  ctx.igPng = new Set();
  const pdir = path.join(root, 'assets/infographics');
  if (fs.existsSync(pdir)) for (const f of fs.readdirSync(pdir)) if (/\.png$/.test(f)) ctx.igPng.add(f.replace(/\.png$/, ''));
  const builders = [companyTimeline, revenueProfit, revenueByCountry, flywheel, ecosystemMap, foreignBuyerMatrix, coolingTimeline, marketSnapshot, competitorLandscape, personaMap, appRatings, auditScorecard, sourceMix, loanTermTradeOff, paymentSplit, upfrontCostsByCountry, lendingLimits, journeyLength];
  const igs = [];
  for (const b of builders) {
    try {
      const r = b(ctx);
      if (r) igs.push(r);
    } catch (e) {
      ctx.warnings.push(`infographic ${b.name} failed: ${e.message}`);
    }
  }
  ctx.igList = igs;
  ctx.igMap = new Map(igs.map((g) => [g.slug, g]));
  ctx.infographicCount = igs.length;
  ctx.infographics = igs.map((g) => ({ route: `infographics/${g.slug}.html`, title: g.title, blurb: g.blurb, thumb: g.svg.replace(/ width="\d+" height="\d+"/, '') }));
  if (!igs.length) return;

  ctx.generated.push({
    route: 'infographics/index.html', cat: 'infographics', title: 'Gallery',
    render: (c) => {
      const route = 'infographics/index.html';
      const cards = igs.map((g) => `<a class="card" href="${g.slug}.html"><div class="thumb">${g.svg.replace(/ width="\d+" height="\d+"/, '')}</div><div class="body"><h2 class="card-title" style="margin:0 0 4px">${E(g.title)}</h2><p>${E(g.blurb)}</p></div></a>`).join('');
      const main = `${crumbs(route, [{ label: 'Infographics' }])}${head('infographics', 'Infographics', 'Charts, timelines, maps and diagrams. Download each one as SVG (editable, scales to any size) or PNG.', 'chart')}<div class="gallery">${cards}</div>`;
      return renderLayout(c, { route, title: 'Infographics', description: 'Downloadable infographics about PropertyGuru.', main, currentCat: 'infographics' });
    },
  });
  igs.forEach((g, i) => {
    const route = `infographics/${g.slug}.html`;
    ctx.generated.push({
      route, cat: 'infographics', title: g.title, nav: true, order: i + 1,
      render: (c) => {
        const used = Object.entries(c.embedMap || {}).filter(([, slugs]) => slugs.includes(g.slug)).map(([r]) => c.articles.find((a) => a.route === r)).filter(Boolean);
        const main = `${crumbs(route, [{ label: 'Infographics', href: 'index.html' }, { label: g.title }])}<h1 style="font-size:clamp(28px,3.6vw,38px);margin:0 0 8px">${E(g.title)}</h1><p class="lede">${E(g.blurb)}</p>${figureHtml(c, g, route)}${g.table ? `<h2 style="margin:28px 0 12px;font-size:22px">${E(g.tableTitle || 'Data')}</h2>${g.table}` : ''}${used.length ? `<p style="margin-top:24px">Used on: ${used.map((a) => `<a href="${relPath(route, a.route)}">${E(a.title)}</a>`).join(' · ')}</p>` : ''}`;
        return renderLayout(c, { route, title: g.title, description: g.blurb, main, currentCat: 'infographics' });
      },
    });
    ctx.index.add({ t: 'i', u: route, p: 'Infographics', c: 'infographics', h: g.title, x: `${g.title}. ${g.blurb} ${g.caption}`, k: 'infographic chart diagram visual' });
  });

  // Where each infographic is embedded in an article (after its "In one minute" box).
  const embedMap = {
    'company/history-timeline': ['company-timeline'],
    'finance/financial-snapshot': ['revenue-profit'],
    'finance/revenue-breakdown': ['revenue-profit', 'revenue-by-country'],
    'business/moats-and-flywheel': ['flywheel'],
    'business/business-model': ['flywheel'],
    'users/ecosystem-and-value-exchange': ['ecosystem-map'],
    'users/overview-and-segmentation': ['persona-map'],
    'regulations/foreign-buyer-rules-compared': ['foreign-buyer-matrix'],
    'regulations/singapore-cooling-measures-timeline': ['cooling-timeline'],
    'countries/regional-overview': ['market-snapshot'],
    'competitors/landscape-overview': ['competitor-landscape'],
    'design/audit-summary': ['audit-scorecard'],
    'design/mobile-app-audit': ['app-ratings'],
    'start/methodology-and-limits': ['source-mix'],
  };
  ctx.embedMap = {};
  for (const [page, slugs] of Object.entries(embedMap)) {
    const keep = slugs.filter((s) => ctx.igMap.has(s));
    if (keep.length) ctx.embedMap[`${page}.html`] = keep;
  }
  ctx.embedHtml = (articleRoute) => {
    const slugs = ctx.embedMap[articleRoute];
    if (!slugs) return '';
    return slugs.map((s) => `<div class="embed-fig">${figureHtml(ctx, ctx.igMap.get(s), articleRoute)}</div>`).join('');
  };
  ctx.writeInfographicFiles = (writeFn, fontCss) => {
    for (const g of igs) {
      const svg = g.svg.replace('<svg ', '<svg ').replace(/>/, `><style>${fontCss}</style>`);
      writeFn(`assets/infographics/${g.slug}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}`);
    }
  };
}
