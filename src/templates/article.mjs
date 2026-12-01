// Article page template.
import { CATEGORIES, CONFIDENCE, COUNTRY_NAMES, SITE } from '../config.mjs';
import { icon } from '../lib/icons.mjs';
import { escapeHtml, fmtDate } from '../lib/content.mjs';
import { classifySource, SOURCE_TYPE_LABELS, hostOf } from '../lib/sources.mjs';
import { preferFor } from '../lib/acronyms.mjs';
import { renderLayout, crumbs, relPath, rootPrefix } from './layout.mjs';

export function renderSourceList(sources, withHeading = true) {
  if (!sources.length) return '';
  const items = sources
    .map((s) => {
      const type = classifySource(s.url, s.publisher);
      const label = s.title || s.raw || 'Untitled source';
      const link = s.url ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>` : escapeHtml(label);
      const pub = s.publisher ? `${escapeHtml(s.publisher)} — ` : '';
      const date = s.date ? ` <span class="src-meta">(${escapeHtml(s.date)})</span>` : '';
      const host = s.url ? ` <span class="src-meta">${escapeHtml(hostOf(s.url))}</span>` : '';
      const miss = s.defined === false ? ` <span class="missing">[source text missing in file]</span>` : '';
      return `<li id="src-${s.n}">${pub}${link}${date}${host}<span class="src-type">${SOURCE_TYPE_LABELS[type]}</span>${miss}</li>`;
    })
    .join('');
  return `<section class="sources" id="sources">${withHeading ? '<h2>Sources</h2>' : ''}<ol>${items}</ol></section>`;
}

function chip(label, tone = 'grey', extra = '') {
  return `<span class="chip tone-${tone}" ${extra}>${label}</span>`;
}

export function renderArticle(ctx, a) {
  const route = a.route;
  const R = rootPrefix(route);
  const cat = CATEGORIES[a.cat] || { title: a.cat, icon: 'file', tone: 'grey', blurb: '' };
  const conf = CONFIDENCE[a.confidence];
  const used = new Set();
  const prefer = preferFor(a.cat, a.countries);

  const sectionHtml = (s) => {
    const body = ctx.glossaryLink ? ctx.glossaryLink(s.html, used, prefer) : s.html;
    const h2 = `<h2 id="${s.id}">${escapeHtml(s.title)}<a class="anchor" href="#${s.id}" aria-label="Link to this section">#</a></h2>`;
    if (s.kind === 'tldr') {
      return `<section class="tldr" id="${s.id}"><h2>${icon('sparkle', { size: 16 })} In one minute</h2>${body}</section>`;
    }
    if (s.kind === 'facts') {
      return `<section class="facts" id="${s.id}"><h2>Key facts</h2>${body}</section>`;
    }
    if (s.kind === 'insights') {
      return `<section class="insights" id="${s.id}"><h2>${icon('lightbulb', { size: 22 })} What most people miss</h2><p class="sub">Non-obvious points, each backed by a source or labelled as inference.</p>${body}</section>`;
    }
    if (s.kind === 'questions') return '';
    return `<section id="${s.id}">${h2}${body}</section>`;
  };

  const questions = (a.sections.find((s) => s.kind === 'questions') || {}).questions || [];
  const bodyParts = a.sections.map((s) => sectionHtml(s) + (s.kind === 'tldr' && ctx.embedHtml ? ctx.embedHtml(route) : '')).join('\n');
  const askBlock = questions.length
    ? `<section class="ask-this" id="ask"><h2>${icon('sparkle', { size: 16 })} Ask the Oracle about this page</h2><p>Click a question to see the answer and related passages from the whole knowledge base.</p><ul class="q-chips">${questions
        .slice(0, 10)
        .map((q) => `<li><a class="q-chip" href="${R}oracle/index.html?q=${encodeURIComponent(q)}" data-ask="${escapeHtml(q)}">${icon('search', { size: 14 })}${escapeHtml(q)}</a></li>`)
        .join('')}</ul></section>`
    : '';

  // Pager within category
  const siblings = ctx.navItems[a.cat] || [];
  const idx = siblings.findIndex((x) => x.route === route);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  const pager =
    prev || next
      ? `<nav class="pager" aria-label="More in ${escapeHtml(cat.title)}">${prev ? `<a class="prev" href="${relPath(route, prev.route)}"><small>← Previous</small>${escapeHtml(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="${relPath(route, next.route)}"><small>Next →</small>${escapeHtml(next.title)}</a>` : '<span></span>'}</nav>`
      : '';

  // Related by tag overlap
  const related = ctx.articles
    .filter((o) => o.route !== route && o.tags.some((t) => a.tags.includes(t)))
    .map((o) => ({ o, score: o.tags.filter((t) => a.tags.includes(t)).length + (o.cat === a.cat ? 0.5 : 0) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, 3)
    .map((x) => x.o);
  const relatedHtml = related.length
    ? `<section class="related"><h2>Related reading</h2><div class="grid grid--3">${related
        .map((o) => {
          const c = CATEGORIES[o.cat] || { title: o.cat, tone: 'grey' };
          return `<a class="card tone-${c.tone}" href="${relPath(route, o.route)}"><span class="chip">${escapeHtml(c.title)}</span><h3>${escapeHtml(o.title)}</h3><p>${escapeHtml(o.summary)}</p></a>`;
        })
        .join('')}</div></section>`
    : '';

  const tocItems = a.sections.filter((s) => s.kind !== 'questions' && s.title);
  const toc = `<aside class="toc" aria-label="On this page"><h2>On this page</h2><ol>${tocItems
    .map((s) => `<li><a href="#${s.id}">${escapeHtml(s.title)}</a></li>`)
    .join('')}${a.sources.length ? '<li><a href="#sources">Sources</a></li>' : ''}</ol><div class="toc__ask"><p>Have a question about this topic?</p><a class="btn btn--primary btn--sm" href="${R}oracle/index.html" data-open-oracle>${icon('sparkle', { size: 14 })} Ask the Oracle</a></div></aside>`;

  const countryChips = a.countries
    .filter((c) => COUNTRY_NAMES[c])
    .map((c) => chip(escapeHtml(COUNTRY_NAMES[c]), 'grey'))
    .join('');
  const regNote =
    a.cat === 'regulations'
      ? `<aside class="callout callout--red"><p><span class="callout__label">Not legal advice</span> This page summarises public rules for orientation. Laws change; check the cited official source and ask a qualified lawyer before acting${a.asOf ? ` (information as of ${escapeHtml(a.asOf)})` : ''}.</p></aside>`
      : '';
  const auditNote =
    a.cat === 'design' && ['website-audit', 'mobile-web-audit', 'audit-summary', 'accessibility-audit', 'performance-and-seo'].includes(a.slug)
      ? `<aside class="callout callout--blue"><p><span class="callout__label">Evidence note</span> PropertyGuru's consumer sites sit behind bot protection that blocks automated and embedded browsers. This audit therefore uses archived snapshots of the live Singapore and Malaysian sites (2026), the production stylesheets served from PropertyGuru's public CDN, store listings and public documents. It is not a hands-on session in the live product. Read <a href="${R}start/methodology-and-limits.html">methodology and limits</a>.</p></aside>`
      : '';

  const main = `${crumbs(route, [{ label: cat.title, href: `${R}${a.cat}/index.html` }, { label: a.title }])}
<div class="article-layout">
<article class="article tone-${cat.tone}">
  <header class="article__head">
    <span class="eyebrow">${icon(cat.icon, { size: 16 })} ${escapeHtml(cat.title)}</span>
    <h1>${escapeHtml(a.title)}</h1>
    ${a.summary ? `<p class="lede">${escapeHtml(a.summary)}</p>` : ''}
    <div class="meta-row">
      ${conf ? chip(`${icon('shield', { size: 13 })} ${conf.label}`, conf.tone) : ''}
      ${a.asOf ? chip(`${icon('calendar', { size: 13 })} As of ${escapeHtml(a.asOf)}`, 'grey') : ''}
      ${a.updated ? `<a class="chip tone-green" href="${R}start/whats-new.html" title="See everything that changed in this update">${icon('sparkle', { size: 13 })} Updated ${escapeHtml(fmtDate(a.updated))}</a>` : ''}
      ${chip(`${icon('clock', { size: 13 })} ${a.readMins} min read`, 'grey')}
      ${a.sources.length ? `<a class="chip tone-grey" href="#sources">${icon('link', { size: 13 })} ${a.sources.length} sources</a>` : ''}
      ${countryChips}
    </div>
  </header>
  ${regNote}${auditNote}
  <div class="prose">
${bodyParts}
  </div>
  ${askBlock}
  ${renderSourceList(a.sources)}
  ${pager}
  ${relatedHtml}
</article>
${toc}
</div>`;

  return renderLayout(ctx, { route, title: a.title, description: a.summary, main, currentCat: a.cat });
}
