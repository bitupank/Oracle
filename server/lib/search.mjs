// Runs the site's own search engine (assets/js/oracle.js + assets/js/index.js) inside a vm sandbox,
// so the API, the MCP tools and the browser all rank pages the same way. Reloads itself when dist/ is rebuilt.
import fsp from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const stubDocument = () => ({
  addEventListener() {}, removeEventListener() {}, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
  head: { appendChild() {} }, body: { classList: { contains: () => false, add() {} }, style: {}, appendChild() {} },
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null,
});

const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

export function createOracleSearch({ distDir }) {
  let state = null;
  let checkedAt = 0;
  let loading = null;
  const files = {
    index: path.join(distDir, 'assets/js/index.js'),
    engine: path.join(distDir, 'assets/js/oracle.js'),
    kb: path.join(distDir, 'assets/knowledge.json'),
  };

  async function stamp() {
    const [a, b, c] = await Promise.all(Object.values(files).map((f) => fsp.stat(f)));
    return `${a.mtimeMs}:${a.size}:${b.mtimeMs}:${c.mtimeMs}:${c.size}`;
  }

  async function load() {
    const key = await stamp();
    const [indexSrc, engineSrc, kbRaw] = await Promise.all([files.index, files.engine, files.kb].map((f) => fsp.readFile(f, 'utf8')));
    const sandbox = { console: { log() {}, warn() {}, error() {} }, document: stubDocument(), setTimeout, clearTimeout, Float32Array, Uint8Array, Uint16Array, Uint32Array };
    sandbox.window = sandbox;
    sandbox.PG_ROOT = '';
    vm.createContext(sandbox);
    vm.runInContext(indexSrc, sandbox, { filename: 'index.js' });
    vm.runInContext(engineSrc, sandbox, { filename: 'oracle.js' });
    const engine = sandbox.PGOracle;
    if (!engine || !sandbox.PG_INDEX) throw new Error('The search index in dist/ could not be loaded. Run "node build.mjs" first.');
    await new Promise((resolve) => engine.ready(resolve));
    const kb = JSON.parse(kbRaw);
    const pages = new Map();
    for (const d of kb.docs) {
      const url = String(d.url).split('#')[0];
      let p = pages.get(url);
      if (!p) pages.set(url, (p = { url, title: d.page, category: d.category, sections: [] }));
      p.sections.push({ heading: d.heading, text: d.text, anchor: String(d.url).split('#')[1] || '' });
    }
    state = { key, engine, kb, pages, categories: sandbox.PG_INDEX.cats || {}, loadedAt: Date.now() };
    return state;
  }

  async function ensure() {
    const now = Date.now();
    if (state && now - checkedAt < 5000) return state;
    if (loading) return loading;
    loading = (async () => {
      try {
        if (state) {
          checkedAt = Date.now();
          try { if ((await stamp()) === state.key) return state; } catch { return state; }
        }
        const s = await load();
        checkedAt = Date.now();
        return s;
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  const abs = (u, base = '') => (base ? `${base.replace(/\/$/, '')}/${String(u).replace(/^\//, '')}` : String(u));

  async function search(query, { limit = 8, category = '', base = '' } = {}) {
    const s = await ensure();
    const res = s.engine.search(String(query || '').slice(0, 400), {});
    const out = [];
    for (const h of res.hits || []) {
      const d = h.d;
      if (!d) continue;
      if (category && d.c !== category) continue;
      out.push({ title: d.p, heading: d.h, url: abs(d.u, base), path: d.u, category: d.c, type: d.t, score: Math.round(h.s * 100) / 100, snippet: clip(d.b && d.b.length ? d.b.join(' ') : d.x, 420), text: clip(d.x, 1400) });
      if (out.length >= limit) break;
    }
    return { query: String(query || ''), total: res.total || out.length, results: out };
  }

  async function readPage(p, { base = '' } = {}) {
    const s = await ensure();
    let u = String(p || '').split('#')[0].split('?')[0].replace(/^\/+/, '').replace(/^https?:\/\/[^/]+\/?/, '');
    if (!u || u.endsWith('/')) u += 'index.html';
    let page = s.pages.get(u) || s.pages.get(`${u.replace(/\/?$/, '')}/index.html`) || s.pages.get(u.replace(/(\/index\.html)?$/, '/index.html'));
    if (!page) return null;
    const text = page.sections.map((x) => (x.heading ? `## ${x.heading}\n${x.text}` : x.text)).join('\n\n');
    return { title: page.title, category: page.category, path: page.url, url: abs(page.url, base), text, sections: page.sections.length };
  }

  async function categories() {
    const s = await ensure();
    const counts = {};
    for (const p of s.pages.values()) counts[p.category] = (counts[p.category] || 0) + 1;
    const names = s.categories || {};
    return Object.entries(counts)
      .map(([id, pages]) => ({ id, title: (names[id] && (names[id].title || names[id])) || id, pages }))
      .sort((a, b) => b.pages - a.pages);
  }

  async function stats() {
    const s = await ensure();
    return { pages: s.pages.size, sections: s.kb.docs.length, asOf: s.kb.asOf || '', site: s.kb.site || '' };
  }

  return { search, readPage, categories, stats, ensure };
}
