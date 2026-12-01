---
title: "Accessibility audit: what automated testing found on nine pages"
category: design
slug: accessibility-audit
order: 8
summary: "Twenty axe-core rules failed across PropertyGuru's home, search, listing, agent and guide pages. Here is each one in plain language, mapped to WCAG 2.2, with what to fix first."
tags: [accessibility, wcag, axe, screen reader, keyboard, design audit]
countries: [SG, MY]
asOf: 2026-10
confidence: medium
---

## In one minute

- Automated testing (axe-core 4.14) found failures on all nine archived pages: **20 distinct rules failed**, including three rated *critical* (images without text alternatives, buttons without names, form fields without labels).[^1]
- The most widespread problems are structural: no main landmark on 8 of 9 pages, no H1 on both home pages, heading levels that skip, and 115 to 250 touch targets per page below the 24 px WCAG 2.2 minimum.
- Zoom is blocked on 8 of 9 pages by the viewport tag, and link text in SEO blocks is distinguished from body text by colour alone.
- Good signs exist in the stylesheets: 76 `:focus-visible` rules, a documented 4 px focus ring and 34 `prefers-reduced-motion` rules.[^2]
- This is automated testing on archived, server-rendered HTML. It does not replace screen-reader, keyboard-only or low-vision testing, which we could not do on the live product.

## Results by rule

"Pages" counts the nine audited pages where the rule failed. "Hits" is the number of failing elements summed over the desktop and mobile runs (18 runs), so it shows scale, not a precise count of unique defects.

| Rule (axe id) | Impact | Pages | Hits | What it means in plain words | WCAG 2.2 |
| --- | --- | --- | --- | --- | --- |
| `region` | Moderate | 9 | 639 | Content sits outside any landmark, so screen-reader users cannot jump by region | Best practice (1.3.1) |
| `target-size` | Serious | 9 | 537 | Tap and click targets are smaller than 24 px with too little spacing | 2.5.8 AA |
| `link-name` | Serious | 9 | 114 | Links with no readable text (icon-only external links) | 2.4.4 A, 4.1.2 A |
| `heading-order` | Moderate | 9 | 26 | Heading levels jump (for example H2 to H4) | Best practice (1.3.1) |
| `image-alt` | **Critical** | 9 | 24 | Images and icons with no text alternative | 1.1.1 A |
| `landmark-one-main` | Moderate | 8 | 16 | No `<main>` region | Best practice |
| `meta-viewport` | Moderate | 8 | 16 | Pinch-zoom is disabled or capped | 1.4.4 AA |
| `button-name` | **Critical** | 7 | 37 | Buttons with no accessible name (icon-only buttons) | 4.1.2 A |
| `label` | **Critical** | 6 | 22 | Form fields (including the search box) without a label | 1.3.1 A, 3.3.2 A, 4.1.2 A |
| `color-contrast` | Serious | 5 | 29 | Text colour too close to its background | 1.4.3 AA |
| `list` | Serious | 4 | 84 | Lists that contain non-list children | 1.3.1 A |
| `link-in-text-block` | Serious | 2 | 53 | Links look like body text apart from colour | 1.4.1 A |
| `aria-progressbar-name` | Serious | 2 | 16 | Progress bars with no name | 4.1.2 A |
| `page-has-heading-one` | Moderate | 2 | 4 | No H1 on the page | Best practice |
| `landmark-unique` | Moderate | 2 | 4 | Repeated landmarks with no distinguishing name | Best practice |
| `nested-interactive` | Serious | 2 | 2 | A control contains another focusable control | 4.1.2 A |
| `label-content-name-mismatch` | Serious | 1 | 10 | Visible text is not part of the control's accessible name | 2.5.3 A |
| `scrollable-region-focusable` | Serious | 1 | 10 | A scrolling region cannot be reached by keyboard | 2.1.1 A |
| `frame-title` | Serious | 1 | 2 | An iframe has no title | 4.1.2 A |
| `html-has-lang` | Serious | 1 | 2 | The page has no language attribute (guides hub) | 3.1.1 A |

## Examples worth knowing

- **The search box has no label.** On both home pages and the results page, the main search input has neither a wrapped nor an explicit label. A screen-reader user hears "edit text" with no purpose. This is the single most valuable fix because search is the product.[^1]
- **Icon-only buttons on rental cards.** The rental results page has 13 buttons in the card footer with neither visible text nor an `aria-label`.
- **A horizontal widget that keyboards cannot reach.** The "sell with me" promotion strip on the results page scrolls sideways but is not focusable.
- **Links that rely on colour.** In the home page's SEO cards, red links (`#c20000`) differ from the dark body text (`#1c1f22`) by only 2.59 : 1, below the 3 : 1 needed when links are not underlined.
- **Graph bars with no names.** The progress-style bars on the project page (a graph of data points) have no accessible name.
- **Zoom is blocked.** The viewport tag is `maximum-scale=1` on seven pages and `1.5` on one. The editorial guides hub is the only page that leaves zoom alone.[^3]

## Keyboard and focus: what the CSS says

| Signal | Count in 1.13 MB of stylesheets |
| --- | --- |
| `:focus-visible` rules | 76 |
| `:focus` rules | 212 |
| `outline: none` or `outline: 0` declarations | 46 |
| `prefers-reduced-motion` rules | 34 |
| `prefers-color-scheme` (dark mode) rules | 0 |
| Focus-ring tokens (4 px translucent ring in 5 colours) | 5 |

The `outline: none` declarations are not a defect on their own if a replacement focus style is applied; they are the first place to look in a real keyboard test.[^2]

## What we did not test

- Screen readers (VoiceOver, NVDA, JAWS, TalkBack) on the live pages.
- Keyboard-only walkthroughs, including the mega menu, filter panel, date and price controls, and modal dialogs.
- Zoom and reflow at 200% and 400%, forced-colours mode and text-spacing overrides.
- The native iOS and Android apps (see [mobile app audit](/design/mobile-app-audit)).
- Content-level accessibility such as reading level, error messages and form instructions.
- Legal obligations. We did not research accessibility law for each market; use WCAG 2.2 AA as the practical benchmark.

> **Caution:** Automated tools catch only part of real-world barriers. Treat this page as a prioritised starting list, not a certification or a statement of compliance.

## What to fix first

1. **Label the search field** and every other input. Hours of work, very high value.
2. **Add `<main>` and a visible H1** to the home pages; fix heading levels.
3. **Remove `maximum-scale`** from the viewport tag so people can zoom.
4. **Name icon-only buttons and links** (`aria-label`), and give images in cards meaningful or empty alt text.
5. **Raise tap targets** to at least 24 px (and ideally 44 px for primary actions); add spacing in footer link lists.
6. **Fix contrast** for filter text, tag labels and link hover colour, and underline links inside text.
7. Make the sideways-scrolling strips keyboard accessible.

## What most people miss

- **Most failures are repeated template defects.** Because 9 of 9 pages share the same header, footer and cards, a handful of component fixes (the header, the search card, the listing card, the footer link lists) would remove most of the 1,600-plus failing-element hits.
- **The brand red passes; the secondary colours do not.** The primary red has a 6.38 : 1 contrast on white. The failures come from greys and tag colours used around it.
- **The design system already supports good focus and motion behaviour.** The accessibility debt is in markup and content structure, not in the visual language.

## Questions this page answers

- Is PropertyGuru's website accessible?
- What accessibility problems does PropertyGuru's website have?
- Does PropertyGuru's search box have a label for screen readers?
- Can you zoom on PropertyGuru's mobile website?
- Does PropertyGuru meet WCAG 2.2 AA?
- What should PropertyGuru fix first for accessibility?
- How was the accessibility audit done?

[^1]: Deque Systems — axe-core accessibility rules, version 4.14 (rule descriptions and WCAG mappings). https://dequeuniversity.com/rules/axe/4.10
[^2]: PropertyGuru (public CDN) — Production stylesheets (31 files, 1.13 MB) analysed for focus, motion and colour-scheme rules (2026-10). https://cdn.pgimgs.com/marketplace-web/_next/static/chunks/2xf6xgw3uihua.css
[^3]: W3C — Web Content Accessibility Guidelines (WCAG) 2.2 (2023). https://www.w3.org/TR/WCAG22/
