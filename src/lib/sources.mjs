// Classifies a cited URL into a source type and a friendly domain.
const TYPE_RULES = [
  ['filing', /(^|\.)sec\.gov$|(^|\.)edgar|(^|\.)sgx\.com$|(^|\.)bursa/],
  ['company', /propertygurugroup\.com|propertyguru\.com|ddproperty\.com|batdongsan\.com\.vn|eqtgroup\.com|99\.co|iproperty\.com|reagroup\.com|rightmove|zillow|scout24|infoedge|carousell|ohmyhome|domain\.com\.au|costar|propertyfinder|edgeprop\.sg$/],
  ['regulator', /\.gov(\.[a-z]{2})?$|(^|\.)gov\.[a-z]{2}$|\.go\.th$|\.gov\.vn$|\.mil$|(^|\.)cea\.gov\.sg|(^|\.)iras\.gov\.sg|(^|\.)mas\.gov\.sg|(^|\.)hdb\.gov\.sg|(^|\.)ura\.gov\.sg|(^|\.)pdpc|\.go\.id$|(^|\.)bnm\.gov|(^|\.)bot\.or\.th|(^|\.)sso\.agc|(^|\.)singstat|(^|\.)data\.gov|(^|\.)worldbank\.org|(^|\.)imf\.org|(^|\.)oecd\.org/],
  ['archive', /(^|\.)archive\.org$|(^|\.)archive\.today|(^|\.)web-static\.archive/],
  ['news', /straitstimes|businesstimes|theedgesingapore|theedgemalaysia|edgeprop|channelnewsasia|cna\.asia|reuters|bloomberg|nikkei|techinasia|dealstreetasia|techcrunch|bangkokpost|nationthailand|vnexpress|tuoitre|vietnamnet|vir\.com\.vn|thestar\.com|nst\.com|malaymail|jakartapost|kontan|bisnis\.com|e27|businesswire|prnewswire|globenewswire|marketing-interactive|campaignasia|forbes|wsj\.com|ft\.com|cnbc|yahoo\.com|mothership|theedge|straitstimes|todayonline|zaobao|investing\.com|marketscreener|stocktitan|seekingalpha|morningstar/],
  ['research', /(^|\.)statista|(^|\.)similarweb|(^|\.)datareportal|(^|\.)wearesocial|(^|\.)google\.com\/economy|(^|\.)bain\.com|(^|\.)temasek|(^|\.)mckinsey|(^|\.)deloitte|(^|\.)pwc|(^|\.)kpmg|(^|\.)ey\.com|(^|\.)knightfrank|(^|\.)colliers|(^|\.)cbre|(^|\.)jll|(^|\.)savills|(^|\.)ceicdata|(^|\.)tradingeconomics|(^|\.)numbeo|(^|\.)sensortower|(^|\.)appbrain|(^|\.)exodus-privacy|(^|\.)builtwith|(^|\.)wappalyzer|(^|\.)crt\.sh|(^|\.)glassdoor/],
  ['legal', /bakermckenzie|lexology|allenandgledhill|rajahtann|tilleke|lexology|dentons|linklaters|cliffordchance|herbertsmithfreehills|kpmg|whitecase|dlapiper|mayerbrown|shardan|stamford|rhtlaw|duanemorris|globalcompliancenews|iclg|chambers/],
  ['encyclopedia', /wikipedia\.org|investopedia|britannica|wikidata|crunchbase|pitchbook|linkedin\.com\/company/],
  ['social', /github\.com|medium\.com|reddit\.com|hardwarezone|lowyat|pantip|voz\.vn|youtube\.com|youtu\.be|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|linkedin\.com|apps\.apple\.com|play\.google\.com|itunes\.apple\.com/],
];

export const SOURCE_TYPE_LABELS = {
  filing: 'Regulatory filings',
  company: 'Company & brand sources',
  regulator: 'Government & regulators',
  archive: 'Web archive',
  news: 'News & trade media',
  research: 'Research & data',
  legal: 'Law-firm & compliance notes',
  encyclopedia: 'Reference sites',
  social: 'Community, code & app stores',
  other: 'Other',
};

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export function classifySource(url, publisher = '') {
  const host = hostOf(url);
  const hay = host + ' ' + (url || '').toLowerCase().replace(/^https?:\/\//, '');
  for (const [type, re] of TYPE_RULES) {
    if (re.test(host) || re.test(hay)) return type;
  }
  const p = publisher.toLowerCase();
  if (/sec|edgar|annual report|form 20|6-k/.test(p)) return 'filing';
  if (/ministry|authority|agency|commission|government|department|bank/.test(p)) return 'regulator';
  return 'other';
}
