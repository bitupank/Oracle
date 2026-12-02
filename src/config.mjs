// Site taxonomy and shared constants for the PropertyGuru Oracle generator.

export const SITE = {
  name: 'PropertyGuru Oracle',
  tagline: 'Everything knowable about PropertyGuru, in plain language.',
  asOf: '2 December 2026',
  baselineAsOf: '3 November 2026',
  disclaimer:
    'Independent case study built from public sources. Not affiliated with, endorsed by or written by PropertyGuru. ' +
    'Trademarks belong to their owners. Regulation pages are information, not legal advice.',
};

// Navigation groups and categories. `id` is also the folder name under content/.
export const NAV_GROUPS = [
  { title: 'Orientation', ids: ['start'] },
  { title: 'The company', ids: ['company', 'business', 'countries'] },
  { title: 'How it runs', ids: ['operations', 'sales', 'marketing', 'finance'] },
  { title: 'The outside world', ids: ['regulations', 'competitors', 'users'] },
  { title: 'Loans & mortgages', ids: ['lending'] },
  { title: 'Product map', ids: ['ia'] },
  { title: 'AI & live', ids: ['ai', 'radar'] },
  { title: 'Craft', ids: ['design', 'engineering'] },
  { title: 'Explore', ids: ['acronyms', 'infographics', 'glossary', 'sources'] },
];

// Optional sub-headings inside a long category in the sidebar. First matching rule wins; unmatched pages go under "More".
export const NAV_SUBGROUPS = {
  lending: [
    { title: 'Start', match: (s) => /^(overview|how-mortgages-work|country-comparison)$/.test(s) },
    { title: 'Tools', match: (s) => /^(calculators|journeys|tracker|rates-and-benchmarks|fees-and-taxes-explorer|lenders-and-schemes|data-downloads)$/.test(s) },
    { title: 'Singapore', match: (s) => s.startsWith('singapore-') },
    { title: 'Malaysia', match: (s) => s.startsWith('malaysia-') },
    { title: 'Thailand', match: (s) => s.startsWith('thailand-') },
    { title: 'Vietnam', match: (s) => s.startsWith('vietnam-') },
    { title: 'Indonesia', match: (s) => s.startsWith('indonesia-') },
    { title: 'People', match: (s) => /^(personas-and-loans|persona-loan-matrix)$/.test(s) },
    { title: 'Design kit', match: (s) => s.startsWith('kit-') },
  ],
  ia: [
    { title: 'Start', match: (s) => /^(overview|how-the-prototypes-work|evidence-and-gaps)$/.test(s) },
    { title: 'Explore', match: (s) => /^(explorer|personas|prototypes|screens)$/.test(s) },
    { title: 'Maps', match: (s) => /^(mediums-and-navigation|consumer-site-map|owner-and-agent-site-map|country-differences|loans-in-the-architecture)$/.test(s) },
    { title: 'Findings', match: (s) => /^(findings|design-implications)$/.test(s) },
  ],
  ai: [
    { title: 'Use it', match: (s) => /^(chat|connect|knowledge|reports)$/.test(s) },
    { title: 'Plug in', match: (s) => /^(plug-in|plug-into-chatgpt-claude-copilot-cursor)$/.test(s) },
    { title: 'How it works', match: (s) => /^(how-it-works|connect-your-ai|knowledge-and-refresh|run-offline-or-host|privacy-and-security)$/.test(s) },
  ],
};

export const CATEGORIES = {
  start: {
    title: 'Start here',
    icon: 'compass',
    tone: 'red',
    blurb: 'The one-page summary, the top hidden insights, how to use the Oracle and how far to trust it.',
  },
  company: {
    title: 'Company',
    icon: 'building',
    tone: 'navy',
    blurb: 'History, owners, leaders, brands, deals and culture: who PropertyGuru is and how it got here.',
  },
  business: {
    title: 'Business & products',
    icon: 'layers',
    tone: 'red',
    blurb: 'How PropertyGuru makes money, what it sells to whom, and why it is hard to dislodge.',
  },
  countries: {
    title: 'Country playbooks',
    icon: 'map',
    tone: 'green',
    blurb: 'Singapore, Malaysia, Thailand, Vietnam and Indonesia: how each market really works.',
  },
  operations: {
    title: 'Operations',
    icon: 'cog',
    tone: 'orange',
    blurb: 'What happens behind the scenes: listings, quality, trust, support, data and partners.',
  },
  sales: {
    title: 'Sales',
    icon: 'handshake',
    tone: 'navy',
    blurb: 'Who buys PropertyGuru, how it is sold, pricing logic, retention and seasonality.',
  },
  marketing: {
    title: 'Marketing',
    icon: 'megaphone',
    tone: 'purple',
    blurb: 'Brand, campaigns, traffic, SEO, content and events.',
  },
  finance: {
    title: 'Finance',
    icon: 'coins',
    tone: 'green',
    blurb: 'Revenue, margins, KPIs, cash, deal economics and how money moves inside the company.',
  },
  regulations: {
    title: 'Regulations & law',
    icon: 'scales',
    tone: 'red',
    blurb: 'Property, agent, advertising, data, tax and lending rules in every country PropertyGuru touches.',
  },
  competitors: {
    title: 'Competitors',
    icon: 'chess',
    tone: 'orange',
    blurb: 'Who competes in each country, what they do better, and how the landscape is shifting.',
  },
  users: {
    title: 'Users & personas',
    icon: 'people',
    tone: 'purple',
    blurb: 'Home seekers, agents, developers and more: personas, jobs to be done and journeys.',
  },
  design: {
    title: 'Design audit',
    icon: 'pen',
    tone: 'red',
    blurb: 'A measured audit of the website, mobile web and mobile apps, plus design language and opportunities.',
  },
  engineering: {
    title: 'Engineering & data',
    icon: 'code',
    tone: 'navy',
    blurb: 'Tech stack signals, architecture, data and AI, security and privacy, hiring clues.',
  },
  infographics: {
    title: 'Infographics',
    icon: 'chart',
    tone: 'red',
    blurb: 'Timelines, charts, maps and diagrams you can download and reuse.',
  },
  lending: {
    title: 'Loans & mortgages',
    icon: 'calculator',
    tone: 'green',
    blurb: 'Country-by-country lending rules, costs, journeys and trackers, plus working calculators and a design kit for a loan tool.',
  },
  ia: {
    title: 'Information architecture',
    icon: 'map',
    tone: 'blue',
    blurb: 'The map of the PropertyGuru website and apps in every medium, seen through each persona, with a 1:1 prototype of every user journey on web, mobile web and app.',
  },
  ai: {
    title: 'AI & knowledge',
    icon: 'chat',
    tone: 'purple',
    blurb: 'Chat with the Oracle using your own AI, add your own documents and links, keep them fresh and download reports. Works offline and on your own domain. Login is only needed to power the AI.',
  },
  radar: {
    title: 'Radar',
    icon: 'radar',
    tone: 'orange',
    blurb: 'Live news, competitor moves, regulation and design signals about PropertyGuru and its markets, with sources, filters and AI briefs.',
  },
  acronyms: {
    title: 'Acronyms',
    icon: 'abc',
    tone: 'purple',
    blurb: 'Every abbreviation in property, lending, regulation, tech and design: what it stands for, what it means and where it is used.',
  },
  glossary: {
    title: 'Glossary',
    icon: 'book',
    tone: 'green',
    blurb: 'Every term of art, from ABSD to ARPA, in plain words.',
  },
  sources: {
    title: 'Sources & method',
    icon: 'link',
    tone: 'grey',
    blurb: 'Every source cited, grouped by type, plus how this knowledge base was built.',
  },
};

export const CONFIDENCE = {
  high: { label: 'High confidence', tone: 'green' },
  medium: { label: 'Medium confidence', tone: 'orange' },
  low: { label: 'Low confidence', tone: 'red' },
};

export const COUNTRY_NAMES = {
  SG: 'Singapore',
  MY: 'Malaysia',
  TH: 'Thailand',
  VN: 'Vietnam',
  ID: 'Indonesia',
  ALL: 'Regional',
};

// Special H2 titles in articles (matched case-insensitively).
export const SPECIAL_SECTIONS = {
  'in one minute': 'tldr',
  'key facts': 'facts',
  'what most people miss': 'insights',
  'questions this page answers': 'questions',
};

export const CALLOUT_LABELS = {
  insight: { tone: 'purple', label: 'Insight' },
  inference: { tone: 'blue', label: 'Inference' },
  estimate: { tone: 'orange', label: 'Estimate' },
  'not disclosed': { tone: 'grey', label: 'Not disclosed' },
  caution: { tone: 'red', label: 'Caution' },
  definition: { tone: 'green', label: 'Definition' },
  check: { tone: 'gold', label: 'To verify' },
  'why it matters': { tone: 'navy', label: 'Why it matters' },
  fact: { tone: 'green', label: 'Fact' },
  note: { tone: 'grey', label: 'Note' },
};
