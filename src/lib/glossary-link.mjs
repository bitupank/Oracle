// Wraps the first occurrence of each glossary term or acronym (per article) in an <abbr> that the client turns into a popover.
// Acronyms with several meanings (homonyms) are resolved per page with the same domain preference the acronym pages use.
import { scoreEntry } from './acronyms.mjs';

const BLOCK = new Set(['lead', 'credit', 'boost', 'agent', 'listing', 'marketplace', 'subscription', 'valuation', 'retention', 'yield', 'warrant']);

function esc(re) {
  return re.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildGlossaryMatcher(terms) {
  if (!terms || !terms.length) return null;
  const byName = new Map();
  for (const t of terms) {
    for (const name of [t.term, ...(t.aka || [])]) {
      if (!name || name.length < 3) continue;
      const key = t.isAcronym ? name : name.toLowerCase();
      if (BLOCK.has(key.toLowerCase())) continue;
      const entry = { name, slug: t.slug, acronym: t.isAcronym || /^[A-Z0-9&/.-]{3,}$/.test(name), domains: t.domains || [], countries: t.countries || [] };
      const list = byName.get(key) || [];
      list.push(entry);
      byName.set(key, list);
    }
  }
  // Plain glossary terms must be unambiguous; acronyms may have several meanings and are resolved per page.
  const groups = [];
  for (const list of byName.values()) {
    const acr = list.filter((e) => e.acronym);
    if (acr.length) groups.push(acr);
    else if (list.length === 1 && (list[0].name.length >= 5 || list[0].acronym)) groups.push(list);
  }
  groups.sort((a, b) => b[0].name.length - a[0].name.length);
  const byKey = new Map(groups.map((g) => [g[0].acronym ? g[0].name : g[0].name.toLowerCase(), g]));
  const acr = groups.filter((g) => g[0].acronym).map((g) => esc(g[0].name));
  const words = groups.filter((g) => !g[0].acronym).map((g) => esc(g[0].name));
  const reAcr = acr.length ? new RegExp(`(?<![A-Za-z0-9])(?:${acr.join('|')})(?![A-Za-z0-9])`, 'g') : null;
  const reWords = words.length ? new RegExp(`(?<![A-Za-z0-9])(?:${words.join('|')})(?![A-Za-z0-9])`, 'gi') : null;
  const usedSlugs = new Set();

  const SKIP = /^(a|h[1-6]|code|abbr|button|sup|th|summary|script|style|svg|aside|label)$/i;

  const linkify = function (html, used, prefer) {
    const chunks = html.split(/(<[^>]+>)/g);
    const stack = [];
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      if (c.startsWith('<')) {
        const m = c.match(/^<\/?\s*([a-zA-Z0-9]+)/);
        if (!m) continue;
        const tag = m[1];
        if (!SKIP.test(tag)) continue;
        if (c.startsWith('</')) {
          const idx = stack.lastIndexOf(tag.toLowerCase());
          if (idx >= 0) stack.splice(idx, 1);
        } else if (!c.endsWith('/>')) stack.push(tag.toLowerCase());
        continue;
      }
      if (stack.length || !c.trim()) continue;
      let text = c;
      const pick = (group, m) => {
        const name = group[0].name;
        if (used.has(name.toLowerCase())) return null;
        let best = group[0];
        if (group.length > 1) {
          let bs = -1;
          for (const e of group) {
            const sc = scoreEntry(e, prefer);
            if (sc > bs) {
              bs = sc;
              best = e;
            }
          }
        }
        used.add(name.toLowerCase());
        usedSlugs.add(best.slug);
        for (const e of group) usedSlugs.add(e.slug);
        return best;
      };
      if (reAcr) text = text.replace(reAcr, (m) => {
        const g = byKey.get(m);
        const e = g && pick(g, m);
        return e ? `<abbr class="gl" tabindex="0" data-term="${e.slug}">${m}</abbr>` : m;
      });
      if (reWords) {
        const segs = text.split(/(<abbr[\s\S]*?<\/abbr>)/g);
        text = segs
          .map((s2) =>
            s2.startsWith('<abbr')
              ? s2
              : s2.replace(reWords, (m) => {
                  const g = byKey.get(m.toLowerCase());
                  const e = g && pick(g, m);
                  return e ? `<abbr class="gl" tabindex="0" data-term="${e.slug}">${m}</abbr>` : m;
                }),
          )
          .join('');
      }
      chunks[i] = text;
    }
    return chunks.join('');
  };
  linkify.usedSlugs = usedSlugs;
  return linkify;
}
