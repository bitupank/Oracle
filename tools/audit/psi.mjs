// Optional: PageSpeed Insights (Lighthouse lab data + Chrome UX Report field data) for any URL.
//   PSI_API_KEY=... node tools/audit/psi.mjs https://www.propertyguru.com.sg/ [mobile|desktop]
// We could not run this for the audit: Google's unauthenticated quota was exhausted. A free API key fixes that:
// https://developers.google.com/speed/docs/insights/v5/get-started
const url = process.argv[2];
const strategy = process.argv[3] || 'mobile';
const key = process.env.PSI_API_KEY;
if (!url) {
  console.error('usage: PSI_API_KEY=... node tools/audit/psi.mjs <url> [mobile|desktop]');
  process.exit(1);
}
const cats = ['performance', 'accessibility', 'best-practices', 'seo'].map((c) => `category=${c}`).join('&');
const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&${cats}${key ? `&key=${key}` : ''}`;
const res = await fetch(api);
const j = await res.json();
if (j.error) {
  console.error('PSI error:', j.error.message);
  process.exit(2);
}
const lh = j.lighthouseResult;
const score = (id) => Math.round((lh.categories[id].score || 0) * 100);
const au = lh.audits;
const field = j.loadingExperience && j.loadingExperience.metrics ? j.loadingExperience.metrics : {};
console.log(JSON.stringify({
  url: lh.finalUrl,
  strategy,
  fetchTime: lh.fetchTime,
  scores: { performance: score('performance'), accessibility: score('accessibility'), bestPractices: score('best-practices'), seo: score('seo') },
  lab: { LCP: au['largest-contentful-paint'].displayValue, CLS: au['cumulative-layout-shift'].displayValue, TBT: au['total-blocking-time'].displayValue, FCP: au['first-contentful-paint'].displayValue, SI: au['speed-index'].displayValue, pageWeight: au['total-byte-weight'].displayValue },
  field: Object.fromEntries(Object.entries(field).map(([k, v]) => [k, `${v.percentile} (${v.category})`])),
}, null, 2));
