// "Watch" page for the narrated overview video. It only exists when assets/video/video.json has been rendered
// (node tools/make-video.mjs), so a fresh checkout still builds.
import fs from 'node:fs';
import path from 'node:path';
import { icon } from '../lib/icons.mjs';
import { escapeHtml as E } from '../lib/content.mjs';
import { renderLayout, crumbs, rootPrefix } from './layout.mjs';

const ROUTE = 'start/video-overview.html';

// Where to read more about what each chapter shows.
const MORE = {
  marketplace: [['How PropertyGuru makes money', 'business/business-model.html']],
  markets: [['Five countries compared', 'countries/regional-overview.html']],
  money: [['Revenue breakdown', 'finance/revenue-breakdown.html'], ['Financial snapshot', 'finance/financial-snapshot.html']],
  story: [['Company timeline', 'company/history-timeline.html'], ['PropertyGuru at a glance', 'company/at-a-glance.html']],
  competition: [['The competitive map', 'competitors/landscape-overview.html']],
  design: [['Design audit summary', 'design/audit-summary.html'], ['Opportunities', 'design/opportunities.html']],
  people: [['Personas', 'users/personas/index.html']],
  loans: [['Loans and mortgages', 'lending/overview.html'], ['Calculators', 'lending/calculators.html']],
  close: [['Ask the Oracle', 'oracle/index.html'], ['Acronyms', 'acronyms/index.html']],
};

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function registerVideoPage(ctx, root) {
  const file = path.join(root, 'assets/video/video.json');
  if (!fs.existsSync(file)) return;
  const v = JSON.parse(fs.readFileSync(file, 'utf8'));
  ctx.video = v;

  ctx.generated.push({
    route: ROUTE,
    cat: 'start',
    title: `Watch: ${v.title}`,
    nav: true,
    order: 2,
    icon: 'play',
    summary: 'A narrated, captioned tour of the company, its money, its markets, the design audit and the loans plan.',
    render: () => {
      const R = rootPrefix(ROUTE);
      const base = `${R}assets/video/`;
      const chapters = v.chapters
        .map((c) => `<li><button type="button" class="vid-ch" data-t="${c.start}"><span class="t">${clock(c.start)}</span>${E(c.title)}</button></li>`)
        .join('');
      const transcript = v.chapters
        .map((c) => {
          const more = (MORE[c.id] || []).map(([label, href]) => `<a href="${R}${href}">${E(label)}</a>`).join(' · ');
          return `<section><h3>${E(c.title)} <span class="t">${clock(c.start)}</span></h3><p>${E(c.text)}</p>${more ? `<p class="vid-more">Read more: ${more}</p>` : ''}</section>`;
        })
        .join('');
      const inner = `<div class="cat-head tone-navy"><span class="icon-tile" style="width:64px;height:64px;border-radius:18px">${icon('play', { size: 30 })}</span><div><h1>${E(v.title)}</h1><p>A narrated tour of the whole case study, with captions built into the picture. ${clock(v.duration)} long, ${(v.bytes / 1e6).toFixed(1)} MB.</p></div></div>
<div class="vid-wrap">
<video id="ov-video" controls preload="metadata" poster="${base}${E(v.poster)}" width="1280" height="720"><source src="${base}${E(v.file)}" type="video/mp4"><p>Your browser cannot play this video. <a href="${base}${E(v.file)}">Download the MP4</a> or read the transcript below.</p></video>
<nav class="vid-chapters" aria-label="Chapters"><h2>Chapters</h2><ol>${chapters}</ol></nav>
</div>
<div class="callout callout--blue"><p><span class="callout__label">About this video</span> The narration is a computer voice reading the transcript below, and the picture is drawn from the figures on this site. Each figure is sourced on the page it links to. It is a case study built from public information, not legal or financial advice.</p></div>
<p><a class="btn btn--ghost" href="${base}${E(v.file)}" download>Download the MP4</a> <a class="btn btn--ghost" href="${base}${E(v.captions)}" download>Download captions (.vtt)</a></p>
<details class="vid-transcript" open><summary>Transcript by chapter</summary>${transcript}</details>`;
      return renderLayout(ctx, {
        route: ROUTE,
        title: `Watch: ${v.title}`,
        description: `A ${clock(v.duration)} narrated, captioned video covering PropertyGuru's business, markets, money, design audit and loans plan.`,
        main: `${crumbs(ROUTE, [{ label: 'Start here', href: `${R}start/index.html` }, { label: 'Watch the overview' }])}${inner}`,
        currentCat: 'start',
        scriptsAfter: `<script src="${R}assets/js/video-ui.js" defer></script>`,
      });
    },
  });

  ctx.index.add({
    t: 'p',
    u: ROUTE,
    p: `Watch: ${v.title}`,
    c: 'start',
    h: v.title,
    x: v.chapters.map((c) => `${c.title}. ${c.text}`).join(' '),
    k: 'video overview explainer watch tour summary',
  });
}
