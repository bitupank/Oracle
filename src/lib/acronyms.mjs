// Acronym data helpers: merge the agent-written sets, choose the right meaning for homonyms, find where each acronym is used.
const arr = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);

export const DOMAIN_LABELS = {
  property: 'Property',
  lending: 'Lending',
  regulation: 'Regulation',
  tax: 'Tax',
  legal: 'Legal',
  finance: 'Finance',
  markets: 'Markets',
  company: 'Company',
  'portal-business': 'Portal business',
  'product-tech': 'Product & tech',
  'design-ux': 'Design & UX',
  'data-ai': 'Data & AI',
  general: 'General',
};
export const KIND_LABELS = { acronym: 'Acronym', initialism: 'Initialism', abbreviation: 'Abbreviation', shorthand: 'Industry shorthand', 'local-term': 'Local term', brand: 'Brand', ticker: 'Ticker' };

// Domain preference by the kind of page an acronym appears on (earlier = preferred).
const CAT_DOMAINS = {
  lending: ['lending', 'property', 'regulation', 'tax', 'legal'],
  regulations: ['regulation', 'tax', 'legal', 'property', 'lending'],
  countries: ['property', 'lending', 'regulation', 'tax'],
  users: ['property', 'lending', 'design-ux'],
  finance: ['finance', 'markets', 'company', 'portal-business'],
  company: ['company', 'markets', 'finance'],
  business: ['portal-business', 'finance', 'lending'],
  sales: ['portal-business'],
  marketing: ['portal-business', 'product-tech'],
  operations: ['portal-business', 'product-tech', 'property'],
  competitors: ['portal-business', 'company', 'markets'],
  design: ['design-ux', 'product-tech', 'data-ai'],
  engineering: ['product-tech', 'data-ai', 'design-ux'],
  start: ['property', 'lending', 'portal-business', 'finance'],
  acronyms: [],
};
export const preferFor = (cat, countries) => ({ domains: CAT_DOMAINS[cat] || [], countries: arr(countries) });

export function scoreEntry(e, prefer) {
  let s = 0;
  const doms = (prefer && prefer.domains) || [];
  for (const d of arr(e.domains)) {
    const i = doms.indexOf(d);
    if (i >= 0) s = Math.max(s, (doms.length - i) * 2);
  }
  for (const c of arr(e.countries)) if (prefer && arr(prefer.countries).includes(c)) s += 1;
  return s;
}

export function mergeAcronyms(sets) {
  const bySlug = new Map();
  for (const set of arr(sets))
    for (const e of arr(set && set.entries)) {
      if (!e || !e.slug || !e.acronym || !e.expansion) continue;
      if (!bySlug.has(e.slug)) bySlug.set(e.slug, { ...e, set: set.set || '' });
    }
  const list = [...bySlug.values()];
  list.sort((a, b) => a.acronym.localeCompare(b.acronym, 'en', { sensitivity: 'base', numeric: true }) || a.expansion.localeCompare(b.expansion));
  return list;
}

export function groupByLetters(list) {
  const m = new Map();
  for (const e of list) {
    const k = e.acronym.toLowerCase();
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(e);
  }
  return m;
}

// Entry shape used by the glossary linker and popovers.
export function toGlossaryTerm(e, homonyms) {
  const alts = (homonyms.get(e.acronym.toLowerCase()) || []).filter((x) => x.slug !== e.slug);
  return {
    term: e.acronym,
    slug: `a:${e.slug}`,
    aka: [],
    definition: `${e.expansion}. ${e.plain}`,
    whyItMatters: e.whyItMatters,
    domains: arr(e.domains),
    countries: arr(e.countries),
    url: `acronyms/${e.slug}.html`,
    label: 'Open acronym page →',
    alts: alts.map((x) => ({ t: x.expansion, u: `acronyms/${x.slug}.html` })),
    isAcronym: true,
  };
}

const stripTags = (h) =>
  String(h || '')
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ');

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Where each acronym appears on the site: { slug: [{ route, title, snippet, cat }] } (max 8 pages each), plus counts.
export function buildUsage(articles, list) {
  const groups = groupByLetters(list);
  const names = [...groups.keys()].map((k) => groups.get(k)[0].acronym).filter((n) => n.length >= 2);
  const usage = new Map(list.map((e) => [e.slug, []]));
  if (!names.length) return usage;
  names.sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![A-Za-z0-9])(?:${names.map(escRe).join('|')})(?![A-Za-z0-9])`, 'g');
  for (const a of articles) {
    if (a.cat === 'acronyms') continue;
    const prefer = preferFor(a.cat, a.countries);
    const seen = new Set();
    for (const s of a.sections || []) {
      const text = stripTags(s.html);
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        const key = m[0].toLowerCase();
        if (seen.has(key)) continue;
        const cands = groups.get(key);
        if (!cands) continue;
        seen.add(key);
        let best = cands[0];
        let bs = -1;
        for (const c of cands) {
          const sc = scoreEntry(c, prefer);
          if (sc > bs) {
            bs = sc;
            best = c;
          }
        }
        const from = Math.max(0, text.lastIndexOf('. ', m.index) + 2 || 0);
        const toIdx = text.indexOf('. ', m.index + m[0].length);
        let snippet = text.slice(from, toIdx < 0 ? from + 220 : toIdx + 1).trim();
        if (snippet.length > 240) snippet = `${snippet.slice(Math.max(0, m.index - from - 100), m.index - from + 140).trim()}…`;
        usage.get(best.slug).push({ route: a.route, title: a.title, cat: a.cat, snippet });
      }
    }
  }
  return usage;
}
