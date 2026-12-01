---
title: "Traffic and SEO: what '31 million property seekers' counts and how pages are built"
category: marketing
slug: traffic-and-seo
order: 3
summary: "What PropertyGuru's traffic claims measure, how they trended from 34 million to over 30 million, how much traffic is organic, and what its sitemaps show about programmatic SEO page families."
tags: [traffic, SEO, organic, programmatic-SEO, sitemap, SimilarWeb, mobile]
countries: [SG, MY, TH, VN]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- The "property seekers" figure counts **visits**, not people. The FY2023 annual report defines it as total visits to PropertyGuru websites in a period, measured with Google Analytics.[^1]
- The claim has drifted down: more than 34 million a month (July–December 2023), over 31 million (2024 wording), and over 30 million (January–December 2025).[^1][^2][^3]
- Traffic is mostly free. Organic traffic was 87% of group traffic in July–December 2023: Singapore 90%, Vietnam 87%, Malaysia 85%, Thailand 78%.[^1]
- About 71% of traffic came from mobile (web and apps together).[^1]
- Singapore's public sitemap index shows 42 sitemap files, from listing pages to MRT-line pages, which is the footprint of a programmatic SEO system.[^4]
- Third-party estimates are now available but noisy. Semrush's public pages put October 2026 web visits at about 4.4 million for propertyguru.com.sg, 2.7 million for the Malaysian site, 1.1 million for ddproperty.com and 6 million for batdongsan.com.vn, roughly 14 million together (my sum).[^8][^9][^10][^11]
- A November 2026 job ad asks for "Generative Engine Optimization", so the company now names AI answer tools such as ChatGPT as an organic-traffic target.[^12]

## What the traffic claims mean

> **Definition:** "Property seekers" is the number of total visits to PropertyGuru's websites over a period, based on Google Analytics data. "Engagement Market Share" is visits multiplied by time per visit, from SimilarWeb, compared with a basket of peers.[^1]

| Period covered | Claim | Where it appears |
| --- | --- | --- |
| Jul–Dec 2023 | More than 34 million property seekers a month | FY2023 annual report[^1] |
| Wording used in 2024 | Over 31 million, with over 50,000 agents and 2.1 million listings | YouTube channel description (it says "17 years" since launch)[^3] |
| Jan–Dec 2025 | Over 30 million, 1.9 million listings | Company press release, June 2026[^2] |
| Same 2025 data, restated 13 Nov 2026 | Over 30 million seekers a month, close to 2 million listings | Awards press release boilerplate[^13] |
| Older wording in job ads, Nov 2026 | Over 32 million seekers, 50,000 agents, more than 2.1 million listings, "18 years" | Workday job postings (stale text)[^12] |

> **Estimate:** Going from 34 million to 31 million is about 9% lower, and to 30 million about 12% lower. Each figure is a floor ("more than", "over") covering a different window, so the real change could be smaller or larger. This is my arithmetic.

Why the figure might fall is not explained. Possible factors include the closure of the Indonesian site on 30 November 2023, a weaker Vietnam market, different time windows or search-engine changes. The sources do not say which applies.[^1]

> **Estimate:** Semrush's public traffic pages (updated 11 November 2026) estimate October 2026 visits at 4.44 million for propertyguru.com.sg, 2.73 million for propertyguru.com.my, 1.13 million for ddproperty.com and 6 million for batdongsan.com.vn. Those four add to about 14.3 million web visits, under half of the company's "over 30 million" a month. The gap may come from other domains (for example iProperty Malaysia), app traffic and the tools' different ways of counting a visit (Inference). Semrush also shows month-on-month jumps of +75% (Singapore) and +252% (Batdongsan), and its list page shows 3.9 million for Singapore, so the model is unstable. Use these only as an order of magnitude.[^8][^9][^10][^11]

## Where traffic comes from

| Market | Organic share of traffic, Jul–Dec 2023 | Engagement Market Share, 2023 (2022) |
| --- | --- | --- |
| Singapore | 90% | 82% (81%) |
| Vietnam | 87% | 80% (75%) |
| Malaysia | 85% | 92% (93%) |
| Thailand | 78% | 54% (58%) |
| Group | 87% | Not given |

Source for the table: the FY2023 annual report.[^1] The company says Singapore keeps its position through search-engine optimisation rather than paid advertising, and that its marketing priorities are SEO, content marketing and branding, backed by paid online ads for the short term. Its stated unit-economics goal is a low cost per property enquiry.[^1]

Marketing expenses were S$15.4 million in 2023 and S$16.8 million in 2022, which is 10.3% and 12.3% of revenue (my arithmetic from the filing).[^1]

> **Estimate:** S$15.446 million of marketing expense divided by about 408 million visits a year (34 million times 12) is roughly S$0.04 per visit. It mixes all marketing and uses a floor for visits, so treat it as an order of magnitude only.[^1]

## App versus web

The company reports one mobile figure, about 71%, for web and app combined. It does not split mobile web from app or give downloads.[^1] Public app-store pages show ratings, not installs. For example, on 24 November 2026 the Singapore store listed 4,253 ratings at 3.8 stars for PropertyGuru, and Vietnam's store listed 1,565 ratings at 4.1 for Batdongsan (4,251 and 1,547 on 3 November). See [marketing metrics](/marketing/marketing-metrics).[^5][^7]

## How programmatic SEO works for property portals

> **Inference:** This section explains the general method and then matches it to what the public files show. It is not a company statement.

1. **Start with inventory and a taxonomy.** Listings, projects, agents, areas, MRT lines, bedrooms and price bands.
2. **Make a page for each useful combination**, such as "2-bedroom condos near a given station". Each page shows live inventory plus data that is unique to it.
3. **Publish sitemaps by page type** so search engines find and re-crawl them, and keep low-value or private URLs out with robots.txt.
4. **Add editorial hubs** (guides, news, reviews) that link into the pages.

What the files show for Singapore:

| Sitemap file names (index of 2 April 2026) | Likely page type (my reading) |
| --- | --- |
| listing-1, listing-2 | Individual listing pages |
| agents-1 | Agent profile pages |
| condos-1, condos-srp-1, srp-projects-1, newhomes-1 | Condo, project and new-launch pages |
| condostransaction-1, hdb-1 | Transaction and estate pages |
| srp-prop-list-* and srp-gene-list-* (suffixes: area, bedr, bath, size, pric, fur, owns, tran) | Two families of search-result pages that combine a property type or generic list with one filter. My reading of the suffixes: area, bedrooms, bathrooms, size, price, furnishing, ownership, transport |
| srp-mrt-lines-1 | MRT-line pages |
| area-insider-area-1, area-insider-article-1, project-review-1 | Area guides, articles and project reviews |
| askguru-1 to askguru-3, news-1, pg-finance-1, seo-catalog-region-1 | AskGuru, news, mortgage and regional SEO pages |

The index lists 42 files in total.[^4] An archived robots.txt from January 2023 points to two sitemap indexes (listings and a separate "property-guides" index). It also tells crawlers to skip print and PDF versions, embeds, map search, project-map paths, internal search and login pages.[^6]

### AI search as a stated SEO target (November 2026)
A Ho Chi Minh City SEO Specialist ad posted on 12 November 2026 asks the hire to run "SEO & Generative Engine Optimization (GEO)" to drive organic traffic "across search engines and AI discovery platforms (ChatGPT, Google AI mode, etc.)". It also lists A/B tests, technical SEO work with Product and Tech, and the tools GA4, Search Console, SimilarWeb, Ahrefs and Screaming Frog.[^12] **Inference:** one ad is thin evidence, but it shows the team treats AI answer engines as a channel to win, not only a threat. Compare [AI and new entrants](/competitors/ai-and-new-entrants).

## Key facts

| Fact | Detail |
| --- | --- |
| Monthly "property seekers" | More than 34 million (Jul–Dec 2023)[^1]; over 30 million (Jan–Dec 2025)[^2] |
| Organic share | 87% of group traffic, Jul–Dec 2023[^1] |
| Mobile share | About 71%, Jul–Dec 2023[^1] |
| Leadership claim | "Southeast Asia's leading PropTech company", citing SimilarWeb data for Jan–Dec 2025[^2] |
| Singapore sitemap files | 42 in an index captured 2 April 2026[^4] |
| Semrush estimate, Oct 2026 | 4.44M (SG), 2.73M (MY), 1.13M (ddproperty.com), 6M (batdongsan.com.vn) web visits; unstable model[^8][^9][^10][^11] |
| GEO in job ads | SEO Specialist ad, 12 Nov 2026, names ChatGPT and Google AI mode[^12] |

## What most people miss

- **The headline is a count of visits.** A person who returns three times counts three times.[^1]
- **Claims use rolling windows of different lengths.** Six months of 2023 versus twelve months of 2025 are not a clean comparison, especially with seasonality around Chinese New Year and Tet.[^1][^2]
- **Thailand is the least "free" market.** It has the lowest organic share (78%) and the lowest engagement share (54%), which suggests more reliance on paid acquisition there. This is an inference.[^1]
- **SEO is organised by content type, not as one blog.** Guides sit in a separate sitemap index from listings, which points to a separate publishing system (inference).[^4][^6]
- **The company measures its market share with a tool it does not control.** Engagement share uses SimilarWeb's algorithm on the date of first filing and a peer basket chosen by PropertyGuru.[^1]

> **Not disclosed:** Unique users, app downloads, search-engine versus direct versus social splits, and branded versus non-branded search share.

## Questions this page answers

- How many people visit PropertyGuru each month?
- What does "31 million property seekers" mean?
- How much of PropertyGuru's traffic is organic?
- What share of PropertyGuru traffic comes from mobile?
- How does programmatic SEO work for property portals?
- What page types does PropertyGuru Singapore have in its sitemap?
- Why did PropertyGuru's traffic claim fall from 34 million?
- How many visits does PropertyGuru get according to Semrush?
- Does PropertyGuru optimise for AI search such as ChatGPT?
- Does PropertyGuru rely on paid advertising?

[^1]: PropertyGuru Group Ltd — Annual report on Form 20-F for FY2023 (2024-03-22). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm (read via Internet Archive copy https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm)
[^2]: PropertyGuru Group — "PropertyGuru Reaffirms What It Means to Be a Guru as It Enters Its Next Phase of Growth" (2026-06-10), About section and footnotes. https://www.propertygurugroup.com/newsroom/propertyguru-reaffirms-what-it-means-to-be-a-guru-as-it-enters-its-next-phase-of-growth/
[^3]: YouTube — PropertyGuru Group channel About page (read 2026-11-03). https://www.youtube.com/user/propertygurugroup/about
[^4]: PropertyGuru Singapore — sitemap index (Internet Archive capture of 2026-04-02). https://web.archive.org/web/20260402182348id_/https://www.propertyguru.com.sg/sf2-sitemap/index.xml
[^5]: Apple iTunes Search API — PropertyGuru Singapore app listing and ratings (queried 2026-11-03). https://itunes.apple.com/search?term=propertyguru&entity=software&country=sg&limit=6
[^6]: PropertyGuru Singapore — robots.txt (Internet Archive capture of 2023-01-01). https://web.archive.org/web/20230101111637id_/https://www.propertyguru.com.sg/robots.txt
[^7]: Apple iTunes Search API — Batdongsan app listing and ratings, Vietnam storefront (queried 2026-11-03). https://itunes.apple.com/search?term=batdongsan&entity=software&country=vn&limit=5
[^8]: Semrush — propertyguru.com.sg overview, October 2026 traffic stats (page last updated 2026-11-11; read 2026-11-24). https://www.semrush.com/website/propertyguru.com.sg/overview/
[^9]: Semrush — propertyguru.com.my overview, October 2026 traffic stats (page last updated 2026-11-11; read 2026-11-24). https://www.semrush.com/website/propertyguru.com.my/overview/
[^10]: Semrush — ddproperty.com overview, October 2026 traffic stats (page last updated 2026-11-11; read 2026-11-24). https://www.semrush.com/website/ddproperty.com/overview/
[^11]: Semrush — batdongsan.com.vn overview, October 2026 traffic stats (page last updated 2026-11-11; read 2026-11-24). https://www.semrush.com/website/batdongsan.com.vn/overview/
[^12]: PropertyGuru Group — SEO Specialist, Ho Chi Minh City, Workday posting JR101001, posted 2026-11-12 (read 2026-11-24; the same page carries the older company blurb with 32 million seekers). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/HCM/SEO-Specialist_JR101001
[^13]: PropertyGuru Group — The 12th PropertyGuru Indonesia Property Awards reveals the islands' most excellent developers and projects, "About PropertyGuru Group" (2026-11-13). https://www.propertygurugroup.com/newsroom/the-12th-propertyguru-indonesia-property-awards-reveals-the-islands-most-excellent-developers-and-projects/
