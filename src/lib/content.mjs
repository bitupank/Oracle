// Markdown + front-matter + footnote + callout pipeline for article pages.
import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { CALLOUT_LABELS, SPECIAL_SECTIONS } from '../config.mjs';

export function slugify(s) {
  return String(s)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function plural(n, word, pl) {
  return `${n} ${n === 1 ? word : pl || word + 's'}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-11-24" -> "24 Nov 2026"; anything else is returned unchanged.
export function fmtDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}` : String(iso || '');
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
export function stripTags(html) {
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(?:strong|em|b|i|a|code|span|abbr|sup|sub|mark|u|small)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

function unquote(s) {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"');
  }
  return s;
}

export function parseFrontMatter(raw) {
  const text = raw.replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!mm) continue;
    const key = mm[1];
    const v = mm[2].trim();
    if (v.startsWith('[') && v.endsWith(']')) {
      meta[key] = v
        .slice(1, -1)
        .split(',')
        .map((x) => unquote(x))
        .filter(Boolean);
    } else {
      meta[key] = unquote(v);
    }
  }
  return { meta, body: m[2] };
}

export function parseSource(raw) {
  const urlm = raw.match(/https?:\/\/[^\s<>)\]]+/);
  const url = urlm ? urlm[0].replace(/[.,;:]+$/, '') : '';
  let label = raw.replace(urlm ? urlm[0] : '', '').replace(/\s{2,}/g, ' ').trim().replace(/[\s.]+$/, '');
  let date = '';
  const dm = label.match(/\(([^()]*\d{4}[^()]*)\)\s*$/);
  if (dm) {
    date = dm[1].replace(/^accessed\s*/i, '').trim();
    label = label.slice(0, dm.index).trim();
  }
  let publisher = '';
  let title = label;
  const parts = label.split(/\s+[—–]\s+/);
  if (parts.length >= 2) {
    publisher = parts[0].trim();
    title = parts.slice(1).join(' — ').trim();
  }
  return { publisher, title, date, url, raw };
}

export function extractFootnotes(body) {
  const defs = {};
  const kept = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
    if (m) defs[m[1]] = parseSource(m[2]);
    else kept.push(line);
  }
  return { body: kept.join('\n'), defs };
}

// One shared Marked instance. Heading ids are pre-assigned on tokens by renderSection().
const md = new Marked({ gfm: true, breaks: false });
md.use({
  renderer: {
    heading(token) {
      const inner = this.parser.parseInline(token.tokens);
      const id = token.id || slugify(stripTags(inner));
      const anchor = token.depth >= 2 ? `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>` : '';
      return `<h${token.depth} id="${id}">${inner}${anchor}</h${token.depth}>\n`;
    },
    link(token) {
      const inner = this.parser.parseInline(token.tokens);
      const href = token.href || '';
      const external = /^https?:\/\//i.test(href);
      const title = token.title ? ` title="${escapeHtml(token.title)}"` : '';
      const ext = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeHtml(href)}"${title}${ext}>${inner}</a>`;
    },
    // Checklist boxes in the content are static markers, not form controls, so give them a text alternative instead of an unlabeled input.
    checkbox({ checked }) {
      return `<span class="task-box${checked ? ' is-done' : ''}" role="img" aria-label="${checked ? 'Done' : 'To do'}"></span> `;
    },
    // Code samples scroll sideways on small screens, so the block must be focusable and carry a name.
    code({ text, lang }) {
      const l = ((lang || '').match(/^\S*/) || [''])[0];
      const cls = l ? ` class="language-${escapeHtml(l)}"` : '';
      const name = l ? `Code example @@code@@ (${escapeHtml(l)})` : 'Code example @@code@@';
      return `<pre class="code" tabindex="0" role="region" aria-label="${name}"><code${cls}>${escapeHtml(text)}\n</code></pre>\n`;
    },
  },
});

function renderTokens(tokens, links) {
  const t = tokens.slice();
  t.links = links || {};
  return md.parser(t);
}

export function transformCallouts(html) {
  return html.replace(/<blockquote>([\s\S]*?)<\/blockquote>/g, (m, inner) => {
    const mm = inner.match(/^\s*<p><strong>([^<]+?)<\/strong>\s*:?\s*/i);
    if (!mm) return `<blockquote class="quote">${inner}</blockquote>`;
    const key = mm[1].replace(/:$/, '').trim().toLowerCase();
    const def = CALLOUT_LABELS[key];
    if (!def) return `<blockquote class="quote">${inner}</blockquote>`;
    const rest = inner.slice(mm[0].length);
    return `<aside class="callout callout--${def.tone}"><p><span class="callout__label">${def.label}</span> ${rest}</aside>`;
  });
}

// Each scrollable region (table or code sample) needs its own accessible name, so number them across the article.
function wrapTables(html, state) {
  state.c = state.c || 0;
  return html
    .replace(/<table>/g, () => `<div class="table-wrap" tabindex="0" role="region" aria-label="Table ${++state.n}"><table>`)
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<th(\s[^>]*)?>\s*<\/th>/g, '<th$1><span class="visually-hidden">Item</span></th>')
    .replace(/@@code@@/g, () => String(++state.c));
}

export function citeHtml(html, citeMap) {
  return html.replace(/@@cite(\d+)@@/g, (m, n) => {
    const entry = citeMap.get(Number(n));
    const title = entry ? escapeHtml(entry.title || entry.raw || '') : '';
    return `<sup class="cite"><a href="#src-${n}" title="${title}" aria-label="Source ${n}">${n}</a></sup>`;
  });
}

function sectionKind(title) {
  return SPECIAL_SECTIONS[title.trim().toLowerCase()] || null;
}

export function parseArticle(file, categoryId) {
  const raw = fs.readFileSync(file, 'utf8');
  const { meta, body: body0 } = parseFrontMatter(raw);
  const { body: body1, defs } = extractFootnotes(body0);

  // Number citations by first appearance.
  const order = [];
  const idToN = new Map();
  const body = body1.replace(/\[\^([^\]\s]+)\]/g, (m, id) => {
    if (!idToN.has(id)) {
      idToN.set(id, order.length + 1);
      order.push(id);
    }
    return `@@cite${idToN.get(id)}@@`;
  });
  const sources = order.map((id, i) => ({ n: i + 1, id, defined: Boolean(defs[id]), ...(defs[id] || { raw: '', title: `Missing source ${id}`, url: '', publisher: '', date: '' }) }));
  // Sources defined but never referenced are still listed after.
  for (const id of Object.keys(defs)) {
    if (!idToN.has(id)) {
      const n = sources.length + 1;
      idToN.set(id, n);
      sources.push({ n, id, defined: true, unreferenced: true, ...defs[id] });
    }
  }
  const citeMap = new Map(sources.map((s) => [s.n, s]));

  const tokens = md.lexer(body);
  const links = tokens.links || {};
  const used = new Set();
  const uniqueId = (base) => {
    let id = base || 'section';
    let i = 2;
    while (used.has(id)) id = `${base}-${i++}`;
    used.add(id);
    return id;
  };

  // Split into H2 sections.
  const rawSections = [];
  let cur = { title: '', tokens: [], depth: 0 };
  for (const tok of tokens) {
    if (tok.type === 'heading' && tok.depth === 2) {
      if (cur.title || cur.tokens.some((t) => t.type !== 'space')) rawSections.push(cur);
      cur = { title: stripTags(tok.text), tokens: [], depth: 2 };
    } else {
      cur.tokens.push(tok);
    }
  }
  if (cur.title || cur.tokens.some((t) => t.type !== 'space')) rawSections.push(cur);

  const sections = [];
  const tableState = { n: 0 };
  for (const s of rawSections) {
    const kind = sectionKind(s.title);
    const id = s.title ? uniqueId(slugify(s.title)) : 'intro';
    for (const t of s.tokens) if (t.type === 'heading') t.id = uniqueId(slugify(stripTags(t.text)));
    let html = renderTokens(s.tokens, links);
    html = wrapTables(transformCallouts(html), tableState);
    const text = stripTags(html.replace(/@@cite\d+@@/g, ''));
    let questions = [];
    let bullets = [];
    const list = s.tokens.find((t) => t.type === 'list');
    const inlinePlain = (t) => stripTags(md.parseInline(t.replace(/@@cite\d+@@/g, ''))).replace(/^["“]|["”]$/g, '').trim();
    if (kind === 'questions' && list) questions = list.items.map((it) => inlinePlain(it.text));
    if (kind === 'tldr' && list) bullets = list.items.map((it) => inlinePlain(it.text));
    if (kind === 'insights' && list) bullets = list.items.map((it) => inlinePlain(it.text));
    const h3 = s.tokens.filter((t) => t.type === 'heading' && t.depth === 3).map((t) => ({ id: t.id, title: stripTags(t.text) }));
    sections.push({ id, title: s.title, kind, html: citeHtml(html, citeMap), text, questions, bullets, h3 });
  }

  const words = sections.reduce((n, s) => n + (s.text.match(/\S+/g) || []).length, 0);
  const slug = meta.slug || path.basename(file, '.md');
  const cat = meta.category || categoryId;
  return {
    kind: 'article',
    cat,
    slug,
    route: `${cat}/${slug}.html`,
    title: meta.title || slug,
    summary: meta.summary || '',
    order: Number(meta.order) || 50,
    tags: Array.isArray(meta.tags) ? meta.tags : meta.tags ? [meta.tags] : [],
    countries: Array.isArray(meta.countries) ? meta.countries : meta.countries ? [meta.countries] : [],
    asOf: meta.asOf || '',
    updated: /^\d{4}-\d{2}-\d{2}$/.test(String(meta.updated || '')) ? String(meta.updated) : '',
    confidence: (meta.confidence || '').toLowerCase(),
    sections,
    sources,
    words,
    readMins: Math.max(1, Math.round(words / 210)),
    raw: body0,
    file,
  };
}

export function loadArticles(contentDir) {
  const articles = [];
  if (!fs.existsSync(contentDir)) return articles;
  for (const cat of fs.readdirSync(contentDir)) {
    const dir = path.join(contentDir, cat);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.md') || f.startsWith('_')) continue;
      try {
        articles.push(parseArticle(path.join(dir, f), cat));
      } catch (e) {
        console.warn(`! could not parse ${cat}/${f}: ${e.message}`);
      }
    }
  }
  articles.sort((a, b) => a.cat.localeCompare(b.cat) || a.order - b.order || a.title.localeCompare(b.title));
  return articles;
}

// Renders a markdown snippet (used for hand-authored blocks in generated pages).
export function renderMarkdown(src) {
  const tokens = md.lexer(src);
  return wrapTables(transformCallouts(renderTokens(tokens, tokens.links)), { n: 0 });
}
