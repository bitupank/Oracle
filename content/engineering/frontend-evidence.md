---
title: "Front-end evidence: what PropertyGuru's own pages reveal about its stack"
category: engineering
slug: frontend-evidence
order: 8
summary: "Framework, routes, design-system names, feature flags, live experiments and third-party services visible in the public HTML of PropertyGuru's Singapore and Malaysia pages, with what each implies."
tags: [front end, next.js, feature flags, experiments, hive, architecture, multi-brand]
countries: [SG, MY]
asOf: 2026-10
updated: 2026-12-01
confidence: medium
---

## In one minute

- The consumer web app is **Next.js** with server-side rendering, deployed under a "consumer web" unit with a separate "search" module. Route patterns in the page data (a locale segment, then `consumer/home` and `consumer/srp`) show one code base serving several markets and languages.[^1]
- The same front end carries **more than one brand**: page data holds separate base-layout settings for PropertyGuru and for iProperty, which PropertyGuru acquired in 2021. See [brands and markets](/company/brands-and-markets).[^1]
- The component library is called **Hive**. Almost every element has a stable test hook (`da-id`), and key behaviour is gated by **feature flags** that differ by market.[^1][^2]
- Two **live experiments** are visible on the home pages: a new search flow, and a phone-login experiment named with "waotp" (most likely WhatsApp one-time password) for each market.[^1]
- This is configuration visible in public HTML, not source code. Treat flag names as clues to intent, not as product announcements.

## What the framework data shows

| Signal | What we saw | What it implies |
| --- | --- | --- |
| Framework | `__NEXT_DATA__` block, `_next/static` assets, a Next.js page router | Server-rendered React with client hydration |
| Routes | A locale segment, then `consumer/home` for the home page and `consumer/srp/[[...slug]]` for search results | An optional catch-all route: one template serves every filter and landing-page URL, which suits programmatic SEO |
| Parameters | `marketplace` (pg), `region` (sg, my), `locale` (en, ms) | A multi-market, multi-language platform driven by parameters |
| Build unit | A build identifier of the form "consumerweb-search-" plus a hash | A monorepo or multi-app set-up with separately deployed modules |
| Static hosting | JS, CSS and images served from a CDN domain whose name (pgimgs) points to PropertyGuru, under a versioned `marketplace-web` path | Immutable, cacheable assets; one asset pipeline for all markets |
| Page shell components | `home-root`, `base-page-layout-root`, `search-section-root`, `masthead-video-section-root` | The hero is a video masthead component; search is a reusable section |
| Layout data | `pgBasePageLayoutData` (mega menu, login modal, notification panel, mobile OTP modal, footer) next to `ippBasePageLayoutData` | Shared global layout with a second brand slot for iProperty |
| Deploy metadata | Branch name, commit identifier, design-system version and a tracing link are present in the page data | Useful to anyone mapping releases; low-risk but unnecessary in production |

## Feature flags seen in page data

Flags are booleans in the server-provided page data. Values are from archived snapshots (home pages, 22 Oct 2026; Singapore results page, 19 Apr 2026).

| Flag (as named) | Singapore home | Malaysia home | Singapore results | Plain reading (inference) |
| --- | --- | --- | --- | --- |
| `isAiSearchEnabled` | off | off | not present | AI search exists in code and is not on the home page |
| `isNewSearchFlowEnabled` | off | off | not present | A redesigned search flow is being tested (see experiments) |
| `isPppEnabled` | off | **on** | not present | A product switched on in Malaysia first |
| `isDataEngineeringPoiEnabled` | off | **on** | off | Points-of-interest data features, live in Malaysia |
| `isMarketWatchEnabled` | on | on | on | A market-data feature present in both markets |
| `isPgToCgHomepageLinkEnabled` | **on** | off | not present | The link to CommercialGuru is shown in Singapore only |
| `unifiedMrtCodeName` | on | off | on | Singapore uses unified MRT station naming |
| `isEnquiryV2Enabled` / `isEnquiryV3Enabled` | not present | not present | on / on | Two generations of the enquiry flow run together |
| `isAgentHighlightEnabled` | not present | not present | on | Agent highlighting on result cards |
| `isMobileMapToggleEnabled` | not present | not present | on | Map toggle on mobile results |
| `isRentARoomEnabled` | not present | not present | on | Room rental is a supported flow |
| `isProjectSchemaMarkupEnabled` | not present | not present | on | Structured data for projects |
| `isVerifiedAgentIppEnabled` | not present | not present | off | A verified-agent badge for the second brand slot, not yet on |
| `isDeveloperOfficialBadgesEnabled` | not present | not present | off | A developer-official badge, not yet on |
| `isProjectOverviewCardEnabled` | not present | not present | off | A project overview card not yet on |

> **Inference:** Flags let PropertyGuru ship one code base and change behaviour by country. The Malaysian switches (PPP, POI) being on while Singapore's are off suggests Malaysia is used to launch some features first, or that those features are not relevant to Singapore.

## Experiments visible on the home pages

| Experiment key | Where | Reading |
| --- | --- | --- |
| `web_new_search_flow` | Singapore and Malaysia | A new web search flow in test. No treatment was assigned in the snapshot. |
| `plm-7680_pgsg_web_waotp_login` and `plm-7680_pgmy_web_waotp_login` | One per market | An experiment on phone-number login, probably by WhatsApp one-time password (inference). The "plm" prefix and number look like a product ticket reference. |

Login is not confirmed as phone-first. The layout data carries a mobile OTP verification modal, and the Singapore home data of 22 October shows a "Get code via WhatsApp" option in the enquiry gate. But on the Malaysian home the mobile-login flag `isMobileLoginEnabled` is false, the WhatsApp-code experiment has no treatment assigned, and the toggle behind it expires on 31 December 2026. In these snapshots a WhatsApp code is a lead-gating and enquiry path with phone verification, not a confirmed default login method. Phone verification still fits a market where trust in who you are talking to matters and where WhatsApp is the default channel.[^1][^4]

## Third-party and platform services configured

Names only, grouped by purpose (see [performance and SEO](/design/performance-and-seo) for the full table).

- **Analytics and replay:** Google Analytics 4, Comscore, Microsoft Clarity, Hotjar.
- **Advertising pixels:** Google Ads (with a separate "home sellers" campaign), Meta, TikTok, LinkedIn, Yahoo, Outbrain.
- **Engagement and attribution:** Braze, AppsFlyer.
- **Monitoring:** Datadog tracing.
- **Search APIs:** autocomplete, platform search and an AI search host.
- **Bot protection:** the main consumer domains sit behind Cloudflare's managed challenge. Non-browser requests receive an HTTP 403 and embedded browsers are stuck on the "verifying" page. This is why this knowledge base uses archived copies.[^3]

## What most people miss

- **One code base, many businesses.** The same templates serve PropertyGuru and iProperty and several markets. Brand and market differences are data and flags, not forks. That is efficient and also the reason the design debt (v2 and v3 components, `!important`) is shared across every market.
- **The AI-search plumbing is already there.** A host is configured and a flag exists; the switch was off on the snapshots we saw. See [data and AI](/engineering/data-and-ai).
- **The public HTML is a product roadmap in miniature.** Flags such as verified-agent and developer-official badges show features that are built but not switched on.
- **Test hooks make the site unusually testable and scrapable.** About 200 stable `da-id` attributes on the home page are an asset for QA and the reason automated tooling can target components so precisely.

## Questions this page answers

- What technology does PropertyGuru's website use?
- Is PropertyGuru's site built with Next.js?
- What is Hive at PropertyGuru?
- Does PropertyGuru use feature flags?
- What A/B tests is PropertyGuru running?
- Does PropertyGuru's website serve iProperty too?
- Does PropertyGuru use WhatsApp for login?
- Why do PropertyGuru's websites block automated tools?

[^1]: Internet Archive — PropertyGuru Singapore home page, snapshot 22 Oct 2026 (page data, layout configuration). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^2]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026 (results-page flags and test hooks). https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
[^3]: Cloudflare — Challenge pages and managed challenges (documentation). https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/
[^4]: Internet Archive — PropertyGuru Malaysia home page, snapshot 22 Oct 2026 (page data: mobile-login flag, WhatsApp-code toggle and experiment). https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
