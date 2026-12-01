---
title: "Performance and SEO: payload, hydration data, tags and search structure"
category: design
slug: performance-and-seo
order: 9
summary: "How heavy PropertyGuru's pages are, what is embedded in the HTML, which third-party tags are configured, and how the site is built to win search traffic."
tags: [performance, seo, structured data, hydration, third-party tags, programmatic seo]
countries: [SG, MY]
asOf: 2026-10
confidence: medium
---

## In one minute

- Real-user performance figures (Core Web Vitals) could not be obtained: Google's PageSpeed Insights quota was exhausted and PropertyGuru blocks automated browsers. This page therefore reports **payload and structure** measured on archived HTML, not speed. A ready-to-run script is included for anyone with an API key (see the end).
- The search results page is the heaviest: about **1.08 MB of uncompressed HTML**, of which about **636 KB (59%) is JSON embedded for hydration**, 4,489 DOM nodes and 108 images for 20 listings. The home page is about 385 KB, with 228 KB (59%) of it hydration data.[^1][^2]
- Page data names 12 or more third-party services (analytics, ads, session replay, push and attribution), plus five ad-manager slots on a results page. That is a cost for speed and for privacy review.[^3]
- On the search side, the site is a programmatic SEO machine: structured data on results, project and agent pages; filter and place pages that are indexable; partner-campaign URLs; and bilingual (`en`/`ms`) alternates in Malaysia. The home pages are the weak spot (no H1, no schema, 80 to 86-character titles).[^1][^4]

## Payload by page

Sizes are **uncompressed** HTML from archived server-rendered pages. Over the network the HTML is compressed, so real transfer is smaller, but the browser still has to parse all of it.

| Page | HTML | Embedded data (share) | DOM nodes | Script tags | Stylesheets | Images (lazy) |
| --- | --- | --- | --- | --- | --- | --- |
| Singapore home | 385 KB | 228 KB (59%) | 1,410 | 59 | 32 | 24 (9) |
| Singapore search (buy) | 1,078 KB | 636 KB (59%) | 4,489 | 65 | 46 | 108 (45) |
| Singapore search (rent) | 991 KB | 626 KB (63%) | 3,136 | 73 | 49 | 107 (44) |
| Singapore project page | 309 KB | 137 KB (44%) | 1,573 | 72 | 53 | 25 (8) |
| Singapore agent profile | 232 KB | 100 KB (43%) | 1,192 | 50 | 18 | 16 (8) |
| Singapore guides hub | 138 KB | 18 KB (13%) | 1,086 | 36 | 5 | 13 (8) |
| Malaysia home | 453 KB | 257 KB (57%) | 1,849 | 59 | 32 | 23 (8) |
| Malaysia listing | 405 KB | 181 KB (45%) | 2,058 | 60 | 44 | 57 (21) |
| Malaysia new launches | 284 KB | 133 KB (47%) | 1,517 | 46 | 28 | 10 (7) |

**What "embedded data" means.** The framework (Next.js) puts the page's data inside the HTML as a JSON block so the page can "wake up" in the browser. When the same information is also rendered as visible HTML, it travels twice. On the results page that block alone is bigger than most whole web pages.[^1]

The stylesheet side is similar: the Malaysian home page links **32 stylesheets (about 1.13 MB uncompressed in total)**, one of them about 846 KB. Compression helps, but unused rules still cost parse time.[^5]

## Third-party tags configured in the page data

Names only; identifiers are deliberately not reproduced.

| Purpose | Services named in page configuration |
| --- | --- |
| Analytics and measurement | Google Analytics 4, Comscore, Microsoft Clarity, Hotjar |
| Advertising pixels | Google Ads (plus a separate ID for the "home sellers" campaign), Meta, TikTok, LinkedIn, Yahoo, Outbrain |
| Customer engagement | Braze (SDK and endpoint) |
| App attribution | AppsFlyer (in the app-install nudge) |
| Monitoring | Datadog tracing |
| Ads on page | Google Ad Manager slots (five on a results page) |
| Search | Autocomplete, platform search and an **AI search** API host are configured |

The configuration list is not proof that every service loads on every page, but it shows the stack the front end is prepared to call. The dedicated "home sellers" ads ID is a small clue that the **seller funnel** is measured on its own.[^3]

> **Inference:** A dozen third-party services on a consumer page is typical for a marketplace funded by advertising and subscriptions, but it makes performance budgets and privacy reviews harder. Consent behaviour and data sharing are covered in [security, privacy and compliance](/engineering/security-privacy-compliance).

## Search structure

| Signal | Home | Results | Project | Agent | Guides hub |
| --- | --- | --- | --- | --- | --- |
| H1 present | No | Yes | Yes | Yes | Yes |
| Structured data | None | BreadcrumbList, RealEstateListing, ProfessionalService | WebPage, Organization, BreadcrumbList, FAQPage, Product | RealEstateAgent | BreadcrumbList, Organization |
| Title length | 80 characters (SG), 86 (MY) | 39–41 | 49 | 76 | 67 |
| Meta description | 134–160 | 136–140 | 192 | 217 | 72 |
| Alternate languages | None (SG), en and ms (MY) | `en` | None | None | None |

Most search engines display roughly the first 50 to 60 characters of a title, so the 80 to 86-character home titles are likely to be cut off.

## How the site feeds search engines

- **Programmatic landing pages.** Archived URL lists show page types that combine a property type, a transaction and a place or point of interest (for example terraced houses for sale near a particular station, bus terminal or school in Malaysia). The Malaysian page data carries a "data-engineering POI" flag that is on in Malaysia and off in Singapore, which is consistent with (but not proof of) point-of-interest pages being a Malaysian SEO tactic.[^4][^6]
- **Indexable filters.** Singapore results URLs such as `property-for-sale?propertyTypeCode=…` (apartments, landed, shophouses and more) appear in the Internet Archive's 2026 capture index, which shows they are crawlable entry points.
- **Rich entities.** Project pages, agent pages and listing pages are marked up as products, agents and listings, which supports rich results.
- **Reviews and guides.** Project review pages and a large guides library extend topical coverage.
- **Campaign and partner links.** Archived URLs carry tags for branded in-site banners such as "first home" and "ready to buy" (Feb 2026), and for partner media (rental features with AsiaOne and Honeycombers; a 2020 renovation advertorial with Qanvast).[^6]

## Not measured, and how to measure it

- **Core Web Vitals (LCP, INP, CLS) from real users.** Needed to turn payload into a performance verdict.
- **Time to interactive** after hydration on mid-range Android phones on 4G.
- **Image weight in bytes**, not only image counts.
- **Compressed transfer sizes.**

Run `PSI_API_KEY=… node tools/audit/psi.mjs https://www.propertyguru.com.sg/ mobile` from the project folder. It prints Lighthouse lab scores and Chrome UX Report field data. A free key from Google removes the quota problem we hit.

## What most people miss

- **Most of the HTML is not HTML.** More than half of the bytes on the busiest pages are a data block, which is why "just compress the images" will not fix the weight problem.
- **Home is the least SEO-ready page.** The deeper pages carry rich schema and H1s; the home page, which carries the most links, does not. Fixing it is cheap.
- **The AI-search plumbing exists.** An AI search API host is configured in the page data even though the AI search flag was off on the home snapshots. See [data and AI](/engineering/data-and-ai).
- **Malaysia declares two languages.** Alternates for English and Malay are declared in the page head.[^1]

## Questions this page answers

- How heavy is PropertyGuru's website?
- Why is PropertyGuru's search results page so large?
- What third-party trackers does PropertyGuru use?
- How does PropertyGuru do SEO?
- Does PropertyGuru use structured data?
- Does PropertyGuru's home page have an H1?
- Is PropertyGuru's site available in Malay?
- Could we not measure PropertyGuru's Core Web Vitals?

[^1]: Internet Archive — PropertyGuru Malaysia home page, snapshot 22 Oct 2026 (HTML size, hydration data, hreflang). https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
[^2]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026. https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
[^3]: Internet Archive — PropertyGuru Singapore home page, snapshot 22 Oct 2026 (page configuration, ad slots). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^4]: Internet Archive — Capture index for propertyguru.com.sg/property-for-sale (2024–2026). https://web.archive.org/web/*/https://www.propertyguru.com.sg/property-for-sale*
[^5]: PropertyGuru (public CDN) — Production stylesheets (31 files) linked from the Malaysian home page (2026-10). https://cdn.pgimgs.com/marketplace-web/_next/static/chunks/2xf6xgw3uihua.css
[^6]: Internet Archive — Capture index for propertyguru.com.my (2025–2026 landing-page and campaign URLs). https://web.archive.org/web/*/https://www.propertyguru.com.my/*
