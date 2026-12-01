---
title: "Mobile web audit: how the site behaves on a phone"
category: design
slug: mobile-web-audit
order: 3
summary: "Home, search and project pages rendered at 390 px wide: layout, touch targets, zoom, content weight and where the experience breaks down."
tags: [design audit, mobile web, touch targets, accessibility, responsive]
countries: [SG, MY]
asOf: 2026-10
confidence: medium
---

## In one minute

- The mobile web site is a faithful, single-column adaptation of the desktop design. It keeps the same intent tabs, filters and card anatomy, so users who move between devices do not have to relearn anything.[^1]
- It is tap-hostile in places: the pages contain 167 to 304 interactive elements smaller than 24 px, and the standard viewport tag blocks pinch-zoom, so people cannot enlarge small text or links.[^2]
- The home header swaps "Install app" for "Get app" and pushes Login out of sight. The strategic intent is clear: on mobile web, PropertyGuru wants the **app**, not the browser session.
- Result pages are very long: about 17,600 px for 20 listings, which is roughly one listing per screen and a half.
- All findings here come from archived, script-blocked renders. They show the server-rendered layout, not live behaviour such as sticky bars or gestures.

## The mobile home page

{{shot:sg-home-mobile}}

Search is the whole fold: a compact card with Buy, Rent, Sell and Home Value tabs, one search field with a red circular button, and horizontally scrolling quick filters. The filters are cut at the right edge, so Bedroom is only partly visible. That clipped chip is the only cue that the row scrolls.

Two small inconsistencies are worth noting for a design system team: the placeholder example is "Condos like Rivergate" on mobile and "HDB Estates like Ang Mo Kio" on desktop, and the header button reads "Get app" on mobile and "Install app" on desktop.

{{page:sg-home.mobile|Singapore home page on mobile web, full length (archived 22 Oct 2026)}}

## Mobile search results

{{shot:sg-srp-mobile}}

The results header stacks a breadcrumb, a search field, a filter row and tabs before the first listing appears. Cards then run one per screen with a large photo and an agent header. This is easy to scan but long: the full page is about 17,600 px high.

{{page:sg-search-sale.mobile|Singapore search results on mobile web (first 6,400 px, archived 19 Apr 2026)}}

## Mobile project page

{{shot:sg-project-mobile}}

A WhatsApp button is built into the project page next to the standard contact action. For Southeast Asian buyers, who often prefer to start a conversation in a messaging app, this is the right instinct. The page flag list also includes mobile-specific features such as a mobile map toggle.[^3]

## Measured mobile issues

| Check | Result | Why it matters |
| --- | --- | --- |
| Pinch-zoom | Blocked by the viewport tag on 8 of 9 pages | People with low vision cannot enlarge text. WCAG 2.2 asks for zoom to 200%. |
| Target size | 167 to 304 interactive elements under 24 px per page; 4 flagged by axe on the Singapore home page | Fat fingers hit the wrong link. WCAG 2.2 SC 2.5.8 sets 24 px as the floor. |
| Text size | 14 px and 12 px make up about 79% of text elements on the nine pages (about 1,930 of 2,450) | Small text plus blocked zoom is a risky combination. |
| Page length | Home about 5,200 px; results about 17,600 px | Long pages hide footer help and make "back to filters" costly. |
| Horizontal scroll | None found on the nine pages | Good: layouts reflow to 390 px. |
| Media weight | 108 images on one results page, 45 of them lazy-loaded | Mobile data cost; lazy-loading is good, but half the images still load eagerly. |

> **Inference:** Most of the tiny targets are footer SEO links and card micro-actions. Fixing the footer link lists with larger spacing, and giving card icons a 44 px hit area, would remove the bulk of them.

## What most people miss

- **Mobile web is a funnel to the app.** The header button, the app-install nudge configuration and the QR code configuration all ship in the page data. The web experience is a shop window for the app, which fits the importance of app engagement for repeat usage.
- **The mobile experience differs by market through flags, not code.** A mobile map toggle flag exists on the results page, and market flags (such as the Malaysian POI and PPP switches) change what is shown.[^3]
- **Zoom is blocked everywhere except the editorial hub.** The guides hub, which sits on a separate stack, is the one page that does not block zoom.

## Questions this page answers

- What does PropertyGuru's mobile website look like?
- Is PropertyGuru's mobile site accessible?
- Why can't I pinch-zoom on PropertyGuru's mobile website?
- How long is the mobile search results page?
- Does the PropertyGuru mobile site push people to download the app?
- Is there a WhatsApp button on PropertyGuru's mobile project page?

[^1]: Internet Archive — PropertyGuru Singapore home page, snapshot 22 Oct 2026. https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^2]: W3C — Web Content Accessibility Guidelines (WCAG) 2.2: SC 1.4.4 Resize Text and SC 2.5.8 Target Size (Minimum) (2023). https://www.w3.org/TR/WCAG22/
[^3]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026. https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
