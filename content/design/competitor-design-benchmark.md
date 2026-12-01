---
title: "Competitor design benchmark: a method and a task list"
category: design
slug: competitor-design-benchmark
order: 10
summary: "How to compare PropertyGuru's design with rival portals task by task, the patterns that matter in this category, and what PropertyGuru does today for each. Rival evidence lives in the competitor pages."
tags: [benchmark, design patterns, competitors, usability, method]
countries: [ALL]
asOf: 2026-11
confidence: low
---

## In one minute

- Rival portals (99.co, EdgeProp, Mudah, Chotot and others) block automated tools just as PropertyGuru does, so **we did not capture their interfaces** and do not claim hands-on findings about them. Rival feature evidence is in the [feature matrix](/competitors/feature-matrix) and [competitor directory](/competitors/directory).
- This page gives you the **method**: six tasks to run on every portal, a scoring rubric and the design patterns that separate portals in this category.
- The "PropertyGuru today" column is measured from archived pages. The rival columns are left for you to fill in during a hands-on session.
- Compare on **the same task with current evidence**, not on marketing descriptions. A feature that exists but takes seven taps to reach should not score the same as one that is a single tap away.

## The six benchmark tasks

| # | Task (give the same wording to every portal) | What it tests |
| --- | --- | --- |
| T1 | Find a three-bedroom condo for sale near a named MRT or train station, under a stated budget | Search entry, filters, map, result quality |
| T2 | Save that search and get an alert | Retention hooks and login friction |
| T3 | Compare two listings side by side | Decision support and comparison tools |
| T4 | Contact the agent through a messaging app | Contact flow and local fit |
| T5 | Decide whether a listing is genuine and current | Trust signals, verification, freshness |
| T6 | Estimate what you can afford and what the monthly payment would be | Finance tools and hand-off to lenders |

## Patterns that separate portals

| Pattern | PropertyGuru today (measured) | What to look for on rivals | Rubric |
| --- | --- | --- | --- |
| **Map role** | A toggle, off by default; no draw-on-map seen in the captured pages | Map-first or split view by default; draw a boundary; commute-time search | 0 hidden · 1 optional · 2 default or integrated |
| **Card focus** | Agent header first, then photos and the numbers locals compare (price, PSF, MRT, tenure, age) | Property-first cards; where the agent appears; price context | Judge fit to local buying habits |
| **Trust signals** | Listing age; agent licence and agency fields on profiles; verification differs by country | Verified badges, duplicate controls, "last updated" | 0 none · 1 partial · 2 clear and consistent |
| **Contact** | Two Contact buttons per card; WhatsApp on project pages | One-tap messaging; response-time promises | Count taps from card to message |
| **Saved search and alerts** | Save Search on results; notifications after login | Alert frequency control; email and app push | 0–2 |
| **Finance tools** | Embedded calculator on project pages; no lender hand-off visible in the static HTML; own mortgage arm closed Feb 2025 | Affordability first; lender comparison; eligibility checks | 0–2 |
| **Market data** | Market Watch flag present; price context on project pages | Transaction history, price trends, valuation tools | 0–2 |
| **AI assistance** | AI-search configured, flag off on home snapshots | Natural-language search; chat assistants; image search | 0 none · 1 beta · 2 live |
| **Accessibility baseline** | 20 axe rules failed on nine pages ([audit](/design/accessibility-audit))[^1] | Run the same automated pass on rival pages you can reach | Count of failing rules |
| **Weight and speed** | Up to 1.08 MB HTML; 59–73 script tags ([performance](/design/performance-and-seo))[^2] | PageSpeed Insights with an API key, same device profile[^3] | LCP, INP, CLS |

## Scoring sheet (copy and fill in)

For each portal and task, record: taps to complete, time to complete, blockers (login walls, popups, app-install interstitials), and a 0 to 2 score for each pattern above. Add screenshots with dates. Re-run quarterly: rival interfaces change fast.

## Where to find rival evidence in this knowledge base

- Per-country rivals: [Singapore](/competitors/singapore-competitors), [Malaysia](/competitors/malaysia-competitors), [Thailand](/competitors/thailand-competitors), [Vietnam](/competitors/vietnam-competitors).
- Global leaders and what they teach: [global benchmark](/competitors/global-benchmark).
- Where rivals win: [where competitors win](/competitors/where-competitors-win).

> **Check:** Any claim about a rival's interface should carry a date and a screenshot from a hands-on session. Interfaces are redesigned often, and archived copies can be months old.

## What most people miss

- **The benchmark is mostly about trust and contact, not looks.** On visual polish PropertyGuru is competitive; the differences that move leads are verification, response time and messaging.
- **Weight is a competitive feature.** In markets with mid-range Android phones and patchy connections, a lighter results page can beat a richer one.
- **Rivals' blocks are a signal too.** Most large portals in the region use bot protection; the practical way to compare is human-run sessions, not scripts.

## Questions this page answers

- How can PropertyGuru's design be benchmarked against competitors?
- What tasks should be used to compare property portals?
- Which design patterns differ between property portals?
- Why doesn't this audit include screenshots of competitors' sites?
- Does PropertyGuru's search put the map first?

[^1]: Deque Systems — axe-core accessibility rules, version 4.14. https://dequeuniversity.com/rules/axe/4.10
[^2]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026. https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
[^3]: Google — PageSpeed Insights API v5 getting-started guide (API keys and quotas). https://developers.google.com/speed/docs/insights/v5/get-started
