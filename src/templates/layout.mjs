// Shared page shell: head, header, sidebar nav, footer, relative-link helpers.
import path from 'node:path';
import { CATEGORIES, NAV_GROUPS, NAV_SUBGROUPS, SITE } from '../config.mjs';
import { icon, logoMark } from '../lib/icons.mjs';
import { escapeHtml } from '../lib/content.mjs';

export function relPath(fromRoute, toRoute) {
  const fromDir = path.posix.dirname(fromRoute);
  const r = path.posix.relative(fromDir === '.' ? '' : fromDir, toRoute);
  return r || path.posix.basename(toRoute);
}

export function rootPrefix(route) {
  const depth = route.split('/').length - 1;
  return depth === 0 ? '' : '../'.repeat(depth);
}

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23c20000'/%3E%3Cpath d='M7.5 15.5 16 8.5l8.5 7V23a1.2 1.2 0 0 1-1.2 1.2H8.7A1.2 1.2 0 0 1 7.5 23z' fill='none' stroke='%23fff' stroke-width='2' stroke-linejoin='round'/%3E%3Ccircle cx='16' cy='17.2' r='2.4' fill='%23fff'/%3E%3C/svg%3E";

function renderNav(ctx, route, currentCat) {
  const R = rootPrefix(route);
  const groups = NAV_GROUPS.map((g) => {
    const cats = g.ids
      .filter((id) => CATEGORIES[id])
      .map((id) => {
        const c = CATEGORIES[id];
        const items = ctx.navItems[id] || [];
        const open = id === currentCat ? ' open' : '';
        const href = R + (id === 'glossary' ? 'glossary/index.html' : id === 'sources' ? 'sources/index.html' : `${id}/index.html`);
        const li = (it) => `<li><a href="${R}${it.route}"${it.route === route ? ' aria-current="page"' : ''}>${escapeHtml(it.title)}</a></li>`;
        const subs = NAV_SUBGROUPS[id];
        let list = '';
        if (items.length && subs) {
          const slugOf = (it) => it.route.replace(/^[^/]+\//, '').replace(/\.html$/, '');
          const used = new Set();
          const blocks = subs
            .map((sg) => {
              const mine = items.filter((it) => !used.has(it) && sg.match(slugOf(it)));
              mine.forEach((it) => used.add(it));
              return mine.length ? `<li class="navsub"><span class="navsub__title">${escapeHtml(sg.title)}</span><ul class="navlist">${mine.map(li).join('')}</ul></li>` : '';
            })
            .join('');
          const rest = items.filter((it) => !used.has(it));
          list = `<ul class="navlist navlist--grouped">${blocks}${rest.length ? `<li class="navsub"><span class="navsub__title">More</span><ul class="navlist">${rest.map(li).join('')}</ul></li>` : ''}</ul>`;
        } else if (items.length) {
          list = `<ul class="navlist">${items.map(li).join('')}</ul>`;
        }
        if (!items.length) {
          return `<div class="navcat navcat--flat tone-${c.tone}"><a class="navcat__flat${id === currentCat ? ' is-current' : ''}" href="${href}"><span class="navcat__icon">${icon(c.icon, { size: 16 })}</span>${escapeHtml(c.title)}</a></div>`;
        }
        return `<details class="navcat tone-${c.tone}"${open}><summary class="${id === currentCat ? 'is-current' : ''}"><span class="navcat__icon">${icon(c.icon, { size: 16 })}</span><span class="navcat__name">${escapeHtml(c.title)}</span><span class="navcat__count">${items.length}</span><span class="chev">${icon('chevron-right', { size: 14 })}</span></summary><a class="navall${route === href.replace(R, '') ? ' is-current' : ''}" href="${href}"${route === href.replace(R, '') ? ' aria-current="page"' : ''}>Overview of ${escapeHtml(c.title)}</a>${list}</details>`;
      })
      .join('');
    return `<div class="sidebar__group"><p class="sidebar__title">${escapeHtml(g.title)}</p>${cats}</div>`;
  }).join('');
  const oracleLink = `<div class="sidebar__group"><p class="sidebar__title">Ask</p><div class="navcat navcat--flat tone-red"><a class="navcat__flat" href="${R}oracle/index.html"><span class="navcat__icon">${icon('sparkle', { size: 16 })}</span>Ask the Oracle</a></div></div>`;
  return oracleLink + groups;
}

export function renderLayout(ctx, opts) {
  const { route, title, description = '', main, currentCat = '', bodyClass = '', head = '', scriptsAfter = '' } = opts;
  const R = rootPrefix(route);
  const fullTitle = route === 'index.html' ? `${SITE.name} — ${SITE.tagline}` : `${title} · ${SITE.name}`;
  return `<!doctype html>
<html lang="en" data-root="${R}" data-local-ai="qwen2.5">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(description || SITE.tagline)}">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#c20000">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${R}assets/css/site.css">
${head}
</head>
<body class="${escapeHtml(bodyClass)}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <button class="nav-toggle icon-btn" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="sidebar">${icon('menu', { size: 22 })}</button>
  <a class="brand" href="${R}index.html" aria-label="${SITE.name} home">${logoMark(32)}<span class="brand__name">PropertyGuru <span class="brand__oracle">Oracle</span></span></a>
  <button class="search-trigger" type="button" data-open-oracle aria-label="Ask anything about PropertyGuru. Search or ask the Oracle">${icon('search', { size: 18 })}<span class="grow">Ask anything about PropertyGuru…</span><kbd>/</kbd></button>
  <button class="ai-trigger" type="button" data-pgx-open data-state="none" aria-haspopup="dialog" aria-label="Open the AI chat. Shortcut: Alt plus A">${icon('chat', { size: 18 })}<span class="ai-trigger__label">AI chat</span><span class="ai-dot" data-pgx-status aria-hidden="true"></span></button>
  <nav class="header-links" aria-label="Quick links">
    <a href="${R}radar/index.html">Radar</a>
    <a href="${R}lending/index.html">Loans</a>
    <a href="${R}acronyms/index.html">Acronyms</a>
    <a href="${R}infographics/index.html">Infographics</a>
    <a href="${R}sources/index.html">Sources</a>
  </nav>
</header>
<div class="shell">
  <nav class="sidebar" id="sidebar" aria-label="Site navigation">${renderNav(ctx, route, currentCat)}</nav>
  <main class="main" id="main" tabindex="-1">
${main}
  </main>
</div>
<footer class="site-footer"><div class="inner">
  <div><strong>${SITE.name}</strong> · knowledge as of ${SITE.asOf}.</div>
  <div>${escapeHtml(SITE.disclaimer)}</div>
  <div><a href="${R}start/methodology-and-limits.html">How this was built and where it is weak</a> · <a href="${R}sources/index.html">All sources</a> · <a href="${R}assets/knowledge-base.md" download>Download the full knowledge base (Markdown)</a></div>
</div></footer>
<script>window.PG_ROOT=${JSON.stringify(R)};</script>
<script src="${R}assets/js/site.js" defer></script>
<script src="${R}assets/js/oracle.js" defer></script>
<script src="${R}assets/js/ai/pgx-launcher.js" defer></script>
${scriptsAfter}
</body>
</html>
`;
}

export function crumbs(route, items) {
  const R = rootPrefix(route);
  const parts = [`<a href="${R}index.html">Home</a>`, ...items.map((it) => (it.href ? `<a href="${it.href}">${escapeHtml(it.label)}</a>` : `<span aria-current="page">${escapeHtml(it.label)}</span>`))];
  return `<nav class="crumbs" aria-label="Breadcrumb">${parts.join('<span class="sep" aria-hidden="true">/</span>')}</nav>`;
}
