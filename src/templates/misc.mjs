// Oracle page, Sources page and 404.
import { CATEGORIES, SITE } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml } from '../lib/content.mjs';
import { classifySource, SOURCE_TYPE_LABELS, hostOf } from '../lib/sources.mjs';
import { renderLayout, crumbs, rootPrefix, relPath } from './layout.mjs';

export function renderOraclePage(ctx) {
  const route = 'oracle/index.html';
  const R = rootPrefix(route);
  const main = `${crumbs(route, [{ label: 'Ask the Oracle' }])}
<div class="oracle-page-head">
  <div>
    <span class="eyebrow tone-red">${icon('sparkle', { size: 16 })} Search and answers</span>
    <h1 style="font-size:clamp(30px,4vw,40px);margin:10px 0 10px">Ask the Oracle</h1>
    <p class="lede" style="margin:0">Ask a question in plain English. The Oracle finds the best-matching passages across ${ctx.articles.length} articles, ${ctx.glossaryCount || 0} glossary terms, ${ctx.personas ? ctx.personas.length : 0} personas and every data table, and shows where each answer comes from.</p>
    <p class="oracle-hint" style="margin-top:12px">Shortcuts: press <kbd>/</kbd> or <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> on any page · <kbd>↑</kbd> <kbd>↓</kbd> to move · <kbd>Enter</kbd> to open.</p>
  </div>
  <img src="${R}assets/images/oracle-orb-sm.jpg" alt="" width="200" height="200">
</div>
<div id="oracle-root"><noscript><p class="callout callout--orange" style="padding:14px 16px">The Oracle search needs JavaScript. You can still browse every topic from the menu, or download the whole knowledge base as one <a href="${R}assets/knowledge-base.md" download>Markdown file</a> and ask your own AI assistant about it.</p></noscript></div>
<div class="section-head"><div><h2>Use this knowledge base with your own AI assistant</h2><p>Prefer a chat? Download the full content and paste or attach it to Copilot, ChatGPT or Claude. Every passage carries its source.</p></div></div>
<div class="grid grid--2">
  <a class="card" href="${R}assets/knowledge-base.md" download><span class="icon-tile tone-red">${icon('download', { size: 22 })}</span><h3>knowledge-base.md</h3><p>All articles, personas, glossary, competitor profiles and data tables as one Markdown document.</p></a>
  <a class="card" href="${R}assets/knowledge.json" download><span class="icon-tile tone-navy">${icon('database', { size: 22 })}</span><h3>knowledge.json</h3><p>The same knowledge as structured passages (type, URL, heading, text) for your own retrieval pipeline.</p></a>
</div>`;
  return renderLayout(ctx, { route, title: 'Ask the Oracle', description: 'Search and ask questions across the whole PropertyGuru knowledge base.', main, currentCat: '' });
}

export function collectSources(ctx) {
  const map = new Map();
  for (const a of ctx.articles) {
    for (const s of a.sources) {
      const key = (s.url || s.title || s.raw || '').toLowerCase().replace(/[#?].*$/, '').replace(/\/+$/, '');
      if (!key) continue;
      if (!map.has(key)) map.set(key, { ...s, type: classifySource(s.url, s.publisher), pages: [] });
      const e = map.get(key);
      if (!e.pages.some((p) => p.route === a.route)) e.pages.push({ route: a.route, title: a.title, n: s.n });
      if (!e.date && s.date) e.date = s.date;
    }
  }
  return [...map.values()];
}

export function renderSourcesPage(ctx) {
  const route = 'sources/index.html';
  const R = rootPrefix(route);
  const all = ctx.allSources;
  const byType = {};
  for (const s of all) byType[s.type] = (byType[s.type] || 0) + 1;
  const primary = ['filing', 'regulator', 'company'].reduce((n, t) => n + (byType[t] || 0), 0);
  const hosts = {};
  for (const s of all) {
    const h = hostOf(s.url);
    if (h) hosts[h] = (hosts[h] || 0) + 1;
  }
  const topHosts = Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const maxType = Math.max(1, ...Object.values(byType));
  const bars = Object.entries(SOURCE_TYPE_LABELS)
    .filter(([t]) => byType[t])
    .map(([t, label]) => `<div style="display:grid;grid-template-columns:230px 1fr 48px;gap:12px;align-items:center;margin:6px 0;font-size:14px"><span>${escapeHtml(label)}</span><span style="background:var(--grey);border-radius:99px;height:12px;overflow:hidden"><span style="display:block;height:100%;width:${Math.round((byType[t] / maxType) * 100)}%;background:var(--red)"></span></span><b style="text-align:right">${byType[t]}</b></div>`)
    .join('');
  const rows = [...all]
    .sort((a, b) => (a.publisher || hostOf(a.url)).localeCompare(b.publisher || hostOf(b.url)) || a.title.localeCompare(b.title))
    .map((s) => {
      const pages = s.pages.slice(0, 4).map((p) => `<a href="${relPath(route, p.route)}#src-${p.n}">${escapeHtml(p.title)}</a>`).join(', ') + (s.pages.length > 4 ? ` +${s.pages.length - 4}` : '');
      const label = s.title || s.raw || s.url;
      const link = s.url ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>` : escapeHtml(label);
      return `<tr data-type="${s.type}" data-text="${escapeHtml(((s.publisher || '') + ' ' + label + ' ' + hostOf(s.url)).toLowerCase())}"><td>${escapeHtml(s.publisher || hostOf(s.url) || '—')}</td><td>${link}</td><td>${escapeHtml(s.date || '')}</td><td><span class="chip tone-grey">${SOURCE_TYPE_LABELS[s.type]}</span></td><td style="font-size:13px">${pages}</td></tr>`;
    })
    .join('');
  const chips = Object.entries(SOURCE_TYPE_LABELS)
    .filter(([t]) => byType[t])
    .map(([t, l]) => `<button class="filter-chip" type="button" data-filter="type" data-value="${t}" aria-pressed="false">${escapeHtml(l)} · ${byType[t]}</button>`)
    .join('');
  const main = `${crumbs(route, [{ label: 'Sources & method' }])}
<div class="cat-head tone-grey"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('link', { size: 30 })}</span><div><h1>Sources &amp; method</h1><p>Every source cited anywhere in this knowledge base, deduplicated and grouped by type.</p></div></div>
<div class="stat-row" style="margin:0 0 24px"><div class="stat"><b>${all.length}</b><span>Unique sources cited</span></div><div class="stat"><b>${primary}</b><span>Primary-type sources</span><small>Filings, regulators, company</small></div><div class="stat"><b>${ctx.articles.length}</b><span>Articles</span></div><div class="stat"><b>${hosts ? Object.keys(hosts).length : 0}</b><span>Distinct websites</span></div></div>
<div class="card" style="margin-bottom:24px"><h2 class="card-title" style="margin-top:0">Sources by type</h2>${bars}<p style="margin-top:14px;font-size:14px;color:var(--muted)">How to read this: filings, regulators and company sources are first-hand. News and research are second-hand. Archive copies are used where PropertyGuru and its rivals block automated access. See <a href="${R}start/methodology-and-limits.html">methodology and limits</a>.</p></div>
<div class="card" style="margin-bottom:24px"><h2 class="card-title" style="margin-top:0">Most-cited websites</h2><div class="q-chips">${topHosts.map(([h, n]) => `<span class="chip tone-grey">${escapeHtml(h)} · ${n}</span>`).join('')}</div></div>
<div class="toolbar"><input type="search" id="src-q" placeholder="Filter sources by publisher, title or website" aria-label="Filter sources"><span id="src-count" class="chip tone-grey"></span></div>
<div class="filter-row">${chips}</div>
<div class="table-wrap" tabindex="0" role="region" aria-label="All sources"><table class="data"><thead><tr><th>Publisher</th><th>Title</th><th>Date</th><th>Type</th><th>Cited on</th></tr></thead><tbody id="src-body">${rows}</tbody></table></div>
<script>window.addEventListener('DOMContentLoaded',function(){PGFilter({input:'#src-q',items:'#src-body tr',chips:'.filter-chip',counter:'#src-count'})});</script>`;
  return renderLayout(ctx, { route, title: 'Sources & method', description: 'Every source cited in the PropertyGuru Oracle.', main, currentCat: 'sources' });
}

export function render404(ctx) {
  const route = '404.html';
  const main = `<div style="max-width:640px;margin:48px auto;text-align:center"><h1>Page not found</h1><p class="lede">That page is not part of the Oracle. Try asking instead.</p><p><a class="btn btn--primary" href="oracle/index.html">Ask the Oracle</a> <a class="btn btn--ghost" href="index.html">Home</a></p></div>`;
  return renderLayout(ctx, { route, title: 'Not found', main });
}
