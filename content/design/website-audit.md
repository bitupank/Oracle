---
title: "Website audit: home, search, listing and project pages"
category: design
slug: website-audit
order: 2
summary: "A pinned, measured walk through PropertyGuru's desktop website: what works, what fails, and why it matters, with evidence from nine archived pages."
tags: [design audit, website, search results, listing card, accessibility, ux]
countries: [SG, MY]
asOf: 2026-10
updated: 2026-12-01
confidence: medium
---

## In one minute

- The desktop site is a polished, consistent product. Its intent tabs (Buy, Rent, Sell, Home Value), filter pills and listing cards use one visual language and show the numbers Singapore buyers compare: price, price per square foot (PSF), MRT distance, tenure and listing age.[^1][^2]
- The problems are mostly structural and invisible to sighted users. Eight of nine audited pages have no main landmark, both home pages have no H1, the search box has no programmatic label, and about 115 to 250 interactive elements per page are smaller than the 24 px WCAG 2.2 minimum.[^3]
- The search results page is heavy: about 1.08 MB of HTML for 20 listings, of which about 636 KB (59%) is data embedded for hydration, 4,489 DOM nodes and 108 images.[^2]
- Cards lead with the **agent**, not the property: a coloured header with photo, agency and a Contact button sits above the photos. That is a deliberate choice for an agent-funded business.
- This audit uses archived copies of the live pages (Wayback Machine, 2026 snapshots) because PropertyGuru's sites block automated browsers. Hero videos and carousels do not play in these renders.

## What we audited

| Page | Market | Snapshot used | What it shows |
| --- | --- | --- | --- |
| Home | Singapore, Malaysia | 22 Oct 2026 | Hero search, intent tabs, awards, new projects, community Q&A |
| Search results (buy) | Singapore | 19 Apr 2026 | Filters, tabs, map toggle, 20 listing cards, SEO link rail |
| Search results (rent) | Singapore | 7 Mar 2026 | Same template, rental data |
| New-launch project page | Singapore | 8 Aug 2026 | Overview, enquiry widget, facilities, mortgage calculator |
| Agent profile | Singapore | 14 Jun 2026 | Structure only (a named individual, so no screenshot) |
| Guides hub | Singapore | 13 Apr 2026 | Editorial content hub |
| Listing and new-launch pages | Malaysia | 15–16 Jul 2026 | Same platform in another market |

Every screenshot is rendered locally from the archived HTML with scripts and trackers blocked, so nothing was sent to PropertyGuru's application servers. Static CSS, fonts and images were fetched from its public CDN. People (agent names, photos, licence numbers) and listing photos are blurred.[^1][^2][^4]

## Home page

{{shot:sg-home-desktop}}

**What works.** The search card is the clear hero: four intents in one card, a localised placeholder, a high-contrast red Search button and three quick filters. The header keeps a single filled red button (Login) so the primary action is unambiguous. Cross-brand traffic is handled with a small text link to CommercialGuru.

**What to fix.** The search input has no accessible label, the quick-filter text is grey on white and fails the contrast check (pin 8), the page has no H1 and no main landmark, and the grey masthead is a video that depends on scripts. The page also carries 59 script tags and 32 stylesheets.[^1][^3]

## Search results page

{{shot:sg-srp-desktop}}

The results page is where the product earns its money, because every card carries a Contact action for a paying agent. It combines a location search, a **Save Search** button, a Filters button with a count badge, quick filters, tabs (All and New Projects, with Eligible Properties on some searches), a map toggle and a sort menu.

Design observations:

1. **Map is optional.** Geography sits behind a toggle that is off by default. For a market where "which MRT, which district" is the first filter, a visible map or split view is a common pattern on rival portals and worth testing.
2. **Sorting is opaque.** "Recommended" is the default, with no explanation. Because agents pay for visibility, users deserve to know whether Recommended means relevance, freshness or paid placement.
3. **The SEO rail is prominent.** The right-hand "Explore PropertyGuru" block (properties by bedroom, ownership, price) exists to feed search engines and internal linking. It competes with the user's task for attention on wide screens.
4. **"Eligible Properties" is a smart local touch.** It links search to buyer eligibility, a real pain point in Singapore's housing rules. It shows on some searches only: the 19 April 2026 apartment and condo search had the tab, the unfiltered 30 September results page did not.[^2][^7]

## The listing card

{{shot:sg-srp-card}}

A single card holds an unusual amount of decision data in about 650 by 780 px:

- **Agent header first.** Photo, agency and a Contact button, then the property. This mirrors how Singapore property is sold: through a named, licensed salesperson.
- **Singapore decision numbers.** Price, PSF, bedrooms, bathrooms, area, property type, tenure, completion year, walking distance to the nearest MRT station and listing age are all on the card.
- **Control, not just content.** Shortlist (heart) and Hide (eye-off) sit side by side. Letting seekers hide listings is rare and useful.
- **Media badges.** Photo count plus floor plan, virtual tour and video badges signal richness.
- **Two Contact buttons per card.** The page holds 40 contact buttons for 20 cards. That is strong for conversion and noisy for keyboard and screen-reader users.

## Project (new-launch) page

{{shot:sg-project-desktop}}

The project page is built as a conversion funnel for developers: an enquiry widget stays in view, key facts sit in a compact table, and the page ends with brochures, unit types and prices, facilities, location and a mortgage calculator. The same data feeds structured markup (the page carries Product, FAQPage, Organization and BreadcrumbList schema).[^5]

{{shot:sg-mortgage-calculator}}

The embedded calculator takes a property price, loan amount, interest rate and tenure, and shows the monthly repayment, the principal and interest split and the upfront down-payment. In the archived render every field reads S$ 0 until scripts run, but the page data holds pre-filled values (for one project page: price 1,450,000, loan 1,087,500 at 75% loan-to-value, rate 2.60%, tenure 30 years) and an "Apply today's best rate" helper button. The affordability module next to it asks for year of birth, income, expenses, cash and CPF, and the calculator carries a "PropertyGuru Finance" banner that links to /mortgage.[^5] No lender hand-off is visible. PropertyGuru announced the closure of its mortgage arm, PropertyGuru Finance, in February 2025, yet Finance-branded pages were still answering in 2026 (see [fintech and mortgages](/business/fintech-and-mortgages)), so what happens after "Calculate" is a question for the product team. The archived page does not say which bank's rate the helper applies.

## The agent profile (structure only)

The profile page is organised around the fields that Singapore's estate-agent rules require to be visible, plus trust signals: name, job title, the agent's regulator registration number, the agency licence number, ratings, years with PropertyGuru and a contact card. See [Singapore estate agents and advertising](/regulations/singapore-estate-agents-and-advertising) for why those fields exist. We did not capture a screenshot because it would identify a private individual.

## The guides hub is a different stack

The property-guides hub renders with 5 stylesheets and 36 scripts (against 32 to 53 stylesheets on the marketplace pages), has a main landmark and an H1, but no `lang` attribute. It looks like an editorial system attached to the marketplace rather than part of the same front end.[^6]

## Findings, ranked

| ID | Finding | Evidence | Severity |
| --- | --- | --- | --- |
| W1 | Search and other form inputs have no accessible label | axe rule `label` on 6 of 9 pages | <span class="sev sev--critical">Critical</span> |
| W2 | Icons, buttons and images without text alternatives | `image-alt` on 9 of 9 pages, `button-name` on 7 of 9 | <span class="sev sev--critical">Critical</span> |
| W3 | No main landmark on 8 of 9 pages; no H1 on both home pages | DOM measurement | <span class="sev sev--major">Major</span> |
| W4 | Pinch-zoom blocked on 8 of 9 pages (`maximum-scale=1`, or 1.5 on one) | Viewport meta tag | <span class="sev sev--major">Major</span> |
| W5 | Tiny touch and click targets (115–250 per page on desktop, 167–304 on mobile) | Our DOM count; axe `target-size` on all 9 pages | <span class="sev sev--major">Major</span> |
| W6 | Low-contrast filter and placeholder text; links distinguished by colour only in SEO blocks | axe `color-contrast` (5 pages), `link-in-text-block` (2 pages) | <span class="sev sev--major">Major</span> |
| W7 | Search results page weighs about 1.08 MB of HTML, 59% of it hydration data | Payload measurement | <span class="sev sev--major">Major</span> |
| W8 | Map hidden behind a toggle; sort order not explained | Visual inspection | <span class="sev sev--moderate">Moderate</span> |
| W9 | Three font families on one page, none matching the documented body font | CSS and DOM measurement | <span class="sev sev--moderate">Moderate</span> |
| W10 | Heading levels skip on every page; list markup errors on 4 pages | axe `heading-order`, `list` | <span class="sev sev--moderate">Moderate</span> |
| W11 | Home mega menu holds 46 links; labels mix intents and tools | DOM count | <span class="sev sev--minor">Minor</span> |
| W12 | Home title tags are 80 to 86 characters, longer than search results usually show | Title measurement | <span class="sev sev--minor">Minor</span> |
| G1 | Listing card gives the right Singapore decision data, plus Hide and Shortlist | Visual inspection | <span class="sev sev--good">Strength</span> |
| G2 | Filter pattern repeats across home and results; badge shows active filters | Visual inspection | <span class="sev sev--good">Strength</span> |
| G3 | Rich schema.org markup on results, project and agent pages | JSON-LD measurement | <span class="sev sev--good">Strength</span> |

> **Caution:** These are measurements on server-rendered HTML with scripts blocked. Some issues (for example a label added by script) might be fixed after hydration, and the opposite can also be true. Confirm each finding in the live product before filing it as a bug.

## What most people miss

- **The page is mostly data, not markup.** On the results page, 636 KB of the 1,078 KB HTML is a JSON block embedded for the framework to hydrate. Users download it on every visit, and the same data is then rendered as HTML.[^2]
- **The design system has a name.** Components are called Hive in the markup (`hive-button`, `hive-card`, `hui-*` classes), and the platform serves more than one brand: the page data contains separate layout configurations for PropertyGuru and iProperty. See [front-end evidence](/engineering/frontend-evidence).
- **Test hooks cover almost everything.** The home page carries about 200 `da-id` test-hook attributes (51 distinct) and the results page 99 distinct hooks, so automated tests and analytics can target nearly any component.
- **Malaysia is mostly the same product with different switches, but not entirely.** The Malaysian home page is built from the same templates with different feature flags, and adds Malay (`ms`) alternates.[^1] Yet one site runs two header generations at once (a five-item menu on newer pages, an eight-item top bar on older ones such as the agent directory), the home search card offers only Buy and Rent, and iProperty Malaysia keeps its own six-item header.[^4][^8][^9]

## Questions this page answers

- What does PropertyGuru's website do well and badly?
- What is on a PropertyGuru listing card?
- Does PropertyGuru's website have accessibility problems?
- Why does the PropertyGuru search results page feel heavy?
- How is the Singapore search results page laid out?
- What is the "Eligible Properties" tab?
- How was this website audit done without access to the live site?

[^1]: Internet Archive — PropertyGuru Singapore home page, snapshot 22 Oct 2026. https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^2]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026. https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
[^3]: Deque Systems — axe-core 4.14 accessibility rules reference. https://dequeuniversity.com/rules/axe/4.10
[^4]: Internet Archive — PropertyGuru Malaysia home page, snapshot 22 Oct 2026. https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
[^5]: Internet Archive — PropertyGuru Singapore new-launch project page, snapshot 8 Aug 2026. https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^6]: Internet Archive — PropertyGuru Singapore property guides hub, snapshot 13 Apr 2026. https://web.archive.org/web/20260413235403/https://www.propertyguru.com.sg/property-guides/your-home-journeys
[^7]: Internet Archive — PropertyGuru Singapore unfiltered search results, snapshot 30 Sep 2026 (tabs All and New Projects only). https://web.archive.org/web/20260930195233/https://www.propertyguru.com.sg/property-for-sale
[^8]: Internet Archive — PropertyGuru Malaysia agent directory, snapshot 4 Jan 2026 (older eight-item header). https://web.archive.org/web/20260104041016/https://www.propertyguru.com.my/property-agents
[^9]: Internet Archive — iProperty Malaysia home page, snapshot 10 Oct 2026 (own six-item header). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
