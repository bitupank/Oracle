// Builds the client search index (assets/js/index.js) and the plain-text knowledge exports.
import { CATEGORIES } from '../config.mjs';

export class IndexBuilder {
  constructor() {
    this.docs = [];
    this.starters = [];
  }

  add(doc) {
    // t: type, u: url, p: page title, c: category, h: heading, x: text, k: keywords, b: bullets
    // Country codes would be dropped as stopwords ("MY") or confused with words ("ID"), so index full names.
    const names = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia', ALL: 'regional' };
    const k = (doc.k || '').replace(/\b(SG|MY|TH|VN|ID|ALL)\b/g, (m) => names[m]).trim();
    const d = { t: doc.t, u: doc.u, p: doc.p || '', c: doc.c || '', h: doc.h || '', x: (doc.x || '').replace(/\s+/g, ' ').trim().slice(0, 4000), k };
    if (doc.b && doc.b.length) d.b = doc.b;
    if (!d.x && !d.h) return;
    this.docs.push(d);
  }

  addArticle(a) {
    const tldr = a.sections.find((s) => s.kind === 'tldr');
    const kw = [...a.tags, ...a.countries].join(' ');
    for (const s of a.sections) {
      if (s.kind === 'questions') continue;
      this.add({ t: 's', u: `${a.route}#${s.id}`, p: a.title, c: a.cat, h: s.title, x: s.text, k: kw });
    }
    const bullets = tldr ? tldr.bullets : [];
    const qs = (a.sections.find((s) => s.kind === 'questions') || {}).questions || [];
    for (const q of qs) {
      this.add({ t: 'q', u: `${a.route}#${tldr ? tldr.id : ''}`, p: a.title, c: a.cat, h: q, x: bullets.join(' ') || a.summary, k: kw, b: bullets.length ? bullets : [a.summary].filter(Boolean) });
    }
    if (qs.length && a.cat !== 'start') this.starters.push({ q: qs[0], c: a.cat });
    // The page summary itself is an answer-like doc.
    if (a.summary) this.add({ t: 's', u: a.route, p: a.title, c: a.cat, h: a.title, x: a.summary + ' ' + (tldr ? tldr.text : ''), k: kw });
  }

  serialize(extraStarters = []) {
    const cats = {};
    for (const [id, c] of Object.entries(CATEGORIES)) cats[id] = c.title;
    // Spread starters across categories, then add curated ones first.
    const seen = new Set();
    const spread = [];
    for (const s of this.starters) {
      if (seen.has(s.c)) continue;
      seen.add(s.c);
      spread.push(s.q);
    }
    const starters = [...extraStarters, ...spread].filter((q, i, arr) => arr.indexOf(q) === i).slice(0, 16);
    return { v: 1, cats, starters, docs: this.docs };
  }
}
