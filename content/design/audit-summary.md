---
title: "Design audit summary: scorecard, strengths and the first fixes"
category: design
slug: audit-summary
order: 1
summary: "The one-page answer to 'how good is PropertyGuru's design?': a scored view of eight dimensions, the ten findings that matter most, and where to read the evidence."
tags: [design audit, scorecard, summary, ux, accessibility, performance]
countries: [SG, MY]
asOf: 2026-10
updated: 2026-12-01
confidence: medium
---

## In one minute

- **PropertyGuru's design is strong in identity, search and listing cards, and weak in the plumbing underneath.** Our scorecard gives visual identity 4.5 out of 5, search and listing cards 4, navigation 4, SEO structure 3.5, mobile web 3, and accessibility and page payload 2 each.
- The visible product feels consistent and local: red-on-white identity, Poppins headings, pill filters, and listing cards that show price, price per square foot, MRT distance, tenure and age.
- The invisible product has gaps that are cheap to fix: an unlabelled search box, no main landmark or H1 on the home pages, blocked pinch-zoom, tiny tap targets and a results page that is more than half hydration data.
- The audit rests on **nine archived pages** (Singapore and Malaysia, 2026), **31 production stylesheets**, **18 automated test runs**, **public store listings** and **1,148 coded store reviews**, because PropertyGuru's sites block automated and embedded browsers.[^1][^2][^3][^4]
- Start with [opportunities](/design/opportunities): eight quick wins can ship in weeks.

## How to read the scorecard

Scores run from 1 (weak) to 5 (strong) and are the auditor's judgement, justified on the linked pages. They are not a PropertyGuru metric and not a certification.

| Dimension | Score | Why | Read more |
| --- | --- | --- | --- |
| Visual identity | 4.5 | One recognisable system: brand red, ink and navy, Poppins, rounded pills and cards | [Design language](/design/design-language) |
| Navigation and IA | 4 | Intent tabs, breadcrumbs, mega menu; but 46 links and mixed labels | [Website audit](/design/website-audit) |
| Search and filters | 4 | Quick filters, badge, saved search, Eligible tab; map hidden | [Website audit](/design/website-audit) |
| Listing card and detail | 4 | Rich Singapore data, Hide and Shortlist; two contact buttons | [Website audit](/design/website-audit) |
| Mobile web | 3 | Faithful adaptation, but small targets and blocked zoom | [Mobile web audit](/design/mobile-web-audit) |
| Accessibility | 2 | 20 axe rules failed; structure missing | [Accessibility audit](/design/accessibility-audit) |
| Performance (payload) | 2 | Up to 1.08 MB HTML; 57 to 63% is hydration data | [Performance and SEO](/design/performance-and-seo) |
| SEO structure | 3.5 | Rich schema and programmatic pages; weak home page | [Performance and SEO](/design/performance-and-seo) |

## The ten findings that matter most

1. **Search is the product, and the search field has no label.** Fix first.
2. **No main landmark on 8 of 9 pages; no H1 on both home pages.** Cheap, wide effect.
3. **Pinch-zoom blocked on 8 of 9 pages.** A one-line change.
4. **115 to 250 touch targets per page are below the 24 px WCAG 2.2 floor (167 to 304 on mobile).** Mostly footer links and card icons.
5. **The results page is about 1.08 MB of HTML; 59% is embedded data.** Weight is a design problem, too.
6. **Agent-first cards fit the business, but the "Recommended" sort is unexplained.** Trust and transparency opportunity.
7. **Map is optional, not default.** A deliberate trade-off; test it.
8. **Three font families are used together.** Tokens say Roboto and Poppins; Inter creeps in.
9. **Design tokens are tidy; the code is not.** 283 colours, 71 radii, 2,095 `!important`.
10. **Strong foundations exist: reduced-motion and focus rules, schema.org markup, hreflang, a named component library (Hive).** The system can be repaired without a redesign.

## What the apps and the users add

The website audit above is about pages. Two sister pages cover the native apps and what customers say, using store evidence only (no hands-on app session).

- **A family of apps built like one.** PropertyGuru Group lists ten iPhone apps and nine Android apps. On 3 November eight of the iOS apps carried the same version number, 2026.10.30; on 1 December the three consumer apps carry 2026.11.25 and the agent apps 2026.11.11, so **Inference:** one codebase with country skins. The 12 November releases announced "a new look" for the consumer apps. See the [mobile app audit](/design/mobile-app-audit).[^4][^6]
- **Ratings differ by country.** iOS ratings are 3.79 in Singapore, 4.18 in Malaysia, 4.12 in Thailand and 4.05 in Vietnam (4.06 on 3 November).[^4][^6]
- **Written reviews are harsher than star ratings.** In the Singapore iOS feed, 84% of the reviews I could read are 1 or 2 stars, against 21% of that app's star ratings. Stability is the top complaint, in 37% of the 693 reviews rated 1 to 3 stars.[^5]
- **Release notes said almost nothing until 12 November.** In Singapore, 23 of the last 25 notes carry the same text, while users often blame updates for new problems. See [voice of the customer](/design/voice-of-customer).[^4][^5]
- **Support shows up unevenly.** PropertyGuru replies to nearly every Google Play review in Singapore and Vietnam, and to none of the 400 Thai reviews retrieved.[^5]

> **Estimate:** Review counts are the author's keyword coding of public reviews, with about 91% tag accuracy in a spot check. They are not company data. Method and limits are on the voice-of-customer page.

## Where the evidence came from, and its limits

| Source | Used for | Limit |
| --- | --- | --- |
| Wayback Machine snapshots of nine pages[^1] | Layout, DOM structure, metrics | Hero video and carousels need scripts; the snapshots are 2026 but not all on the same day |
| Production stylesheets from PropertyGuru's public CDN[^2] | Tokens, type, radii, motion | Shows source, not what each page uses |
| axe-core 4.14 on 18 runs[^3] | Accessibility failures | Automated tests find only part of real barriers |
| Page data embedded in the HTML | Feature flags, brand layout, component names | A snapshot of configuration, not behaviour |
| App-store listings and reviews | Mobile app evidence | Not a hands-on app session; see [mobile app audit](/design/mobile-app-audit) |

**Not done:** live Core Web Vitals, screen-reader sessions, usability tests with real users, hands-on sessions with the installed native apps, and capture of rival sites. [Methodology and limits](/start/methodology-and-limits) lists these in full.

## What most people miss

- **The most valuable fixes are invisible.** None of the top four changes alters what a sighted desktop user sees.
- **PropertyGuru has already built what it needs for good behaviour** (focus rings, reduced motion, structured data). The gaps are in how components are assembled, so component-level fixes carry through the whole site.
- **The audit method is reusable.** The capture, anonymise, annotate and measure pipeline in the project's `tools/audit` folder can be re-run on any page that the Internet Archive has captured.

## Questions this page answers

- How good is PropertyGuru's design?
- What is PropertyGuru's design audit score?
- What are the biggest problems with PropertyGuru's website UX?
- What does PropertyGuru do best in design?
- What evidence was the design audit based on?
- What should PropertyGuru fix first?

[^1]: Internet Archive — PropertyGuru Singapore home page, snapshot 22 Oct 2026 (one of nine archived pages audited; see the website audit page for the full list). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^2]: PropertyGuru (public CDN) — Production stylesheets of the Malaysian home page, 31 files (2026-10). https://cdn.pgimgs.com/marketplace-web/_next/static/chunks/2xf6xgw3uihua.css
[^3]: Deque Systems — axe-core accessibility rules, version 4.14. https://dequeuniversity.com/rules/axe/4.10
[^4]: Apple — App Store: PropertyGuru Singapore, listing and version history (2026-11-03). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^5]: Apple — App Store public customer-review feed for PropertyGuru Singapore, retrieved 3 Nov 2026 and coded by the author; see the voice-of-customer page for method and limits. https://apps.apple.com/sg/app/propertyguru-singapore/id482524585?see-all=reviews
[^6]: Apple — iTunes Search API lookups and App Store version histories for the group's iOS apps, read 2026-11-24 (for example https://itunes.apple.com/lookup?id=482524585&country=sg). https://apps.apple.com/sg/app/id482524585
