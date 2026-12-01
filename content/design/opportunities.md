---
title: "Opportunities: prioritised fixes and bets for PropertyGuru's design"
category: design
slug: opportunities
order: 11
summary: "Twenty evidence-linked opportunities grouped as quick wins, foundations and bigger bets, each with impact, effort and the metric that would show it worked."
tags: [recommendations, roadmap, quick wins, design opportunities, prioritisation]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- Fix the **cheap, high-certainty structural issues first**: label the search field, add a main landmark and H1, allow zoom, name icon-only buttons, enlarge tap targets. They are template-level changes with broad effect and low risk.
- Next, **reduce page weight**, starting with the hydration data on search results, and make ranking and placement more transparent.
- Bigger bets follow the evidence about how people search in Southeast Asia: **messaging-first contact, map-first browsing, verified-listing trust signals and AI-assisted search**.
- Every item links to evidence on other pages and names a metric, so the list can become a backlog.[^1][^2][^3]
- Impact and effort are the auditor's estimates from public evidence, not validated by PropertyGuru's own data. Use them to start a conversation.

## Quick wins (days to a few weeks)

| # | Opportunity | Evidence | Impact | Effort | Metric to watch |
| --- | --- | --- | --- | --- | --- |
| Q1 | Add an accessible label to the search field and all inputs | axe `label` on 6 of 9 pages ([accessibility](/design/accessibility-audit))[^2] | High | Low | Screen-reader task success; search-start rate |
| Q2 | Add `<main>` and one H1 on home pages; fix heading order | No main landmark on 8 of 9 pages; no H1 on both home pages | Medium | Low | Accessibility score; organic CTR |
| Q3 | Remove `maximum-scale` from the viewport tag | Zoom blocked on 8 of 9 pages (WCAG 1.4.4)[^1] | High for low-vision users | Low | Zoom usage; complaints |
| Q4 | Name icon-only buttons and links; give card images useful alt text | `button-name`, `link-name`, `image-alt` | Medium | Low | Automated failures per page |
| Q5 | Raise tap targets to 24 px minimum (44 px for primary actions); space footer links | 115–250 desktop and 167–304 mobile small targets per page (WCAG 2.5.8)[^1] | High on mobile | Low to medium | Mis-tap rate; mobile bounce |
| Q6 | Fix contrast for filter text, tag labels and hover colour; underline links in text | Contrast failures on 5 pages; hover red 3.94 : 1 | Medium | Low | Automated failures |
| Q7 | Shorten home title tags to about 60 characters | 80 and 86-character titles | Low to medium | Low | Impressions; CTR |
| Q8 | Align placeholders and button labels across breakpoints | "Install app" vs "Get app"; different search examples | Low | Low | Consistency audit |

## Foundations (one to three months)

| # | Opportunity | Evidence | Impact | Effort | Metric to watch |
| --- | --- | --- | --- | --- | --- |
| F1 | Trim hydration data on search results | 636 KB of 1,078 KB HTML is embedded data ([performance](/design/performance-and-seo))[^3] | High | Medium | HTML bytes; LCP; INP |
| F2 | Set an image budget per results page; load below-the-fold photos on demand | 108 images, only 45 lazy | Medium | Medium | Bytes per result page |
| F3 | Label paid placement and explain "Recommended" | Opaque default sort; agent-first cards | High (trust) | Medium | Trust score; agent satisfaction |
| F4 | One contact action per card with a clear secondary path | 40 Contact buttons per 20 cards | Medium | Low to medium | Enquiry rate; accessibility noise |
| F5 | Consolidate type to the documented roles (headings, body, emphasis) | Three families in use | Low to medium | Medium | Font bytes; consistency |
| F6 | Prune and document tokens; reduce `!important` | 283 colours, 71 radii, 2,095 `!important` ([design language](/design/design-language)) | Medium over time | Medium to high | CSS size; regressions |
| F7 | Make sideways-scrolling strips keyboard accessible | `scrollable-region-focusable` | Medium | Low | Keyboard task success |
| F8 | Bring the guides hub onto the main shell and add `lang` | Separate stack, no language attribute | Low to medium | Medium | Unified navigation use |

## Bigger bets (a quarter or more)

| # | Opportunity | Why | Impact | Effort | Metric to watch |
| --- | --- | --- | --- | --- | --- |
| B1 | **Messaging-first enquiry** across all markets (WhatsApp in SG/MY, LINE in TH, Zalo in VN) with a structured lead hand-off to the agent | WhatsApp button already on project pages; messaging apps dominate local behaviour ([country playbooks](/countries/regional-overview)) | High | Medium to high | Enquiry-to-viewing rate; response time |
| B2 | **Map-first or split view** as a default option, including commute and MRT or BTS isochrones | Map is behind a toggle; geography is the first decision filter | High | High | Search depth; saved searches |
| B3 | **Verified-listing trust signals** visible on every card, unified across countries | "Verified" means different things per country ([operations](/operations/trust-quality-and-fraud)) | High | Medium | Reported scam rate; contact rate |
| B4 | **AI-assisted search** that turns a sentence into filters and explains why each result fits | AI-search API configured, flag off on home snapshots ([data and AI](/engineering/data-and-ai)) | High | High | Search success; query reformulation |
| B5 | **Affordability and eligibility first**: show what a buyer can afford and which grants or loans apply before browsing | "Eligible Properties" tab and embedded calculator show the seed; PropertyGuru's own mortgage arm closed in Feb 2025, so a lender partnership model is needed ([fintech and mortgages](/business/fintech-and-mortgages)) | High | High | Qualified-lead rate for partner lenders; time to shortlist |
| B6 | **Agent workspace redesign**: unify lead inbox, listing quality and spend insight | Agents are the paying customers ([personas](/users/personas)) | High | High | Agent retention; ARPA |
| B7 | **Design-system governance**: contribution model, versioning policy, accessibility gates in CI | v2/v3 components, Hive naming, 31 stylesheets | Medium to high | Medium | Defects per release |
| B8 | **Multi-language and local-script quality** (Malay, Thai, Vietnamese) in search and filters | Malay alternates exist; Thai and Vietnamese need audits | Medium | Medium | Language-specific conversion |

## How to sequence

1. **Week 1 to 4:** Q1 to Q8 as one accessibility and consistency release.
2. **Month 2 to 3:** F1, F2 and F3 together, because lighter pages and clearer ranking reinforce each other.
3. **Quarter 2:** B1 and B3 (trust and contact) before B2 and B4 (discovery), because they raise conversion on traffic that already exists.
4. **Run in parallel:** B7 (governance) so new work does not recreate the debt.

## What most people miss

- **The fastest wins need no new design.** They are code-level fixes to shared components; the visual language is already good.
- **Trust, not discovery, is the bottleneck for agents.** Most bets here raise trust signals or make contact easier, because agents pay for leads that convert, not for pageviews.
- **Every opportunity has a number.** If PropertyGuru's own analytics show a metric moving, a fix has paid for itself; if they do not, the metric choice is wrong.

## Questions this page answers

- What should PropertyGuru fix first in its design?
- What are the quick wins for PropertyGuru's website?
- What big design bets could PropertyGuru make?
- How would you prioritise a PropertyGuru redesign?
- What metrics would show a PropertyGuru design change worked?
- Is AI search a good idea for PropertyGuru?

[^1]: W3C — Web Content Accessibility Guidelines (WCAG) 2.2: SC 1.4.4 Resize Text and SC 2.5.8 Target Size (Minimum) (2023). https://www.w3.org/TR/WCAG22/
[^2]: Deque Systems — axe-core accessibility rules, version 4.14. https://dequeuniversity.com/rules/axe/4.10
[^3]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026 (HTML and embedded data size measured). https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
