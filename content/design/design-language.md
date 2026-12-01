---
title: "Design language: the tokens, type, shapes and components behind PropertyGuru"
category: design
slug: design-language
order: 6
summary: "PropertyGuru's visual language, read from its production stylesheets: colours, type, radii, elevation, focus rings, the Hive component library and where the system is inconsistent."
tags: [design system, tokens, typography, colour, components, hive]
countries: [ALL]
asOf: 2026-10
confidence: high
---

## In one minute

- PropertyGuru's web design system is built on **Bootstrap 5** with its own **`--pg-*` token layer** on top and a component library the markup calls **Hive**. The stylesheets, served from PropertyGuru's public CDN, declare 881 custom properties: 453 `--bs-*` from Bootstrap and 249 `--pg-*` from PropertyGuru.[^1]
- The look is **brand red `#c20000` on near-black `#1c1f22` and white**, with navy `#00113d` as the supporting colour, Poppins headings, 8/16/24 px corners, pill-shaped controls and soft shadows.[^1]
- Tokens exist for colour, type, radius, elevation and focus rings, but **the source is much looser than the tokens**: 283 distinct hex colours, 71 distinct border-radius values, 30 distinct font sizes, 22 z-index values and 2,095 `!important` declarations in about 1.13 MB of CSS.[^1]
- On screen the discipline is better than in source: a typical page renders with only 8 distinct text colours. But three font families are in use at once (Roboto, Poppins and Inter), although the body-font token says Roboto.[^2]
- There is no dark mode (no `prefers-color-scheme` rules), but there is good motion and focus hygiene: 34 `prefers-reduced-motion` rules and 76 `:focus-visible` rules.[^1]

## Colour

{{palette}}

How the colours are used: red is for the single primary action, links, key icons and brand moments. Navy appears on award and campaign cards. Green, orange and purple carry status and category meaning (for example, labels and badges). Greys carry structure: `#eff1f5` for panels, `#5a6067` for secondary text.

**Contrast, computed from the token values (WCAG 2.x ratio):**

| Pair | Ratio | Verdict for normal text |
| --- | --- | --- |
| Brand red `#c20000` on white (links, red buttons with white text) | 6.38 : 1 | Passes AA |
| Ink `#1c1f22` on white | 16.56 : 1 | Passes AAA |
| Secondary grey `#5a6067` on white | 6.36 : 1 | Passes AA |
| Link-hover red `#ff0f0f` on white | 3.94 : 1 | Fails AA (needs 4.5) |
| Muted grey `#737d87` on white (found in filter button text) | 4.18 : 1 (axe) | Fails AA |
| Grey `#5a6067` on tag grey `#c1c9d2` (project labels) | 3.79 : 1 | Fails AA |
| Link red `#c20000` against ink `#1c1f22` body text | 2.59 : 1 | Fails the 3 : 1 rule for links that are not underlined |

The last three rows come from real automated failures on the audited pages.[^2][^3]

## Typography

| Level | Desktop | Mobile | Family and weight |
| --- | --- | --- | --- |
| Heading 1 | 40 px | 30 px | Poppins 500 |
| Heading 2 | 30 px | 24 px | Poppins 500 |
| Heading 3 | 24 px | 18 px | Poppins 500 |
| Heading 4 | 18 px | 16 px | Poppins 500 |
| Heading 5 | 14 px | 14 px | Poppins 500 |
| Body | 14 px (16 px "big") | 14 px | Roboto 400; bold is "Inter Medium" 500 |
| Caption and chips | 12 px | 12 px | Roboto |
| Button | 14 px | 14 px | Roboto (the body font) |

Measured on nine rendered pages: **14 px (about 49% of text elements), 12 px (about 30%) and 16 px (about 17%)** carry nearly all text. Three families appear together: Roboto (907 text elements), Poppins (803) and Inter (473). The token set names Roboto for body and Poppins for headings; Inter is used for emphasis and is not documented as a role.[^1][^2]

## Shape, depth and focus

- **Radius tokens:** 4 px (xsmall), 8 px (small: buttons), 12 px, 16 px (medium: cards), 24 px (large: panels), 100 px (full: pills) and 50% (circles). The most frequent values in the CSS are 16 px and 8 px (53 uses each), followed by 100 px pills (28) and circles (18).[^1]
- **Elevation tokens:** soft shadows (`0 2px 4px`, `0 4px 8px`, `0 8px 16px` in a 12%-opacity dark grey) and "elevation" shadows that add a white inset highlight on top.
- **Focus rings:** a 4 px translucent ring in five colours (blue, grey, green, orange, red), each at 25% opacity. Visible and consistent, though the opacity can be too faint on some backgrounds.
- **Motion:** transitions are short: 0.15 s (23 uses) and 0.3 s (20 uses).[^1]

## The component library: Hive

The markup names the library: components carry `hive-` identifiers (`hive-button`, `hive-buttonlink`, `hive-card`, `hive-carousel`, `hive-divider`, `hive-image`, `hive-list-item`, `hive-select`, `hive-tab`, `hive-textinput`, `hive-typography`, `hive-badge`, `hive-avatar`) and `hui-` classes. The home page uses 36 distinct `hui-` classes. The page data also records a Hive core version.[^2]

Product components sit on top, with version numbers in their names: `listing-card-v2`, `callout-card-v2`, `project-card`, `quick-filter`, `mega-menu-navbar`, `search-with-filter-section`, `masthead-video-section`, `ticker-text`, `install-app-button`, `ask-guru-widget`, `enquiry-widget` and `mortgage-calculator-section`. Feature flags in the same data mention enquiry versions 2 and 3, so several generations of some components run side by side.[^2]

> **Insight:** The `v2` and `v3` suffixes show a design system that is mid-migration. That is normal for a product that has absorbed other brands, but it is also where visual drift creeps in.

## Where the system is inconsistent

| Issue | Evidence |
| --- | --- |
| A token named `--pg-grey-light` holds teal `#007c80` | Token declaration in the stylesheet |
| The grey scale is not monotonic: `--pg-grey-500` is `#505050` while `--pg-grey-600` is `#eff1f5` | Token declarations |
| Duplicate tokens: blue light and lighter are both `#e5ecff`; green light and lighter are both `#e5fff4`; orange light and lightest are both `#ffeee5` | Token declarations |
| Body-font token says Roboto, but Poppins and Inter carry more of the visible text on some pages | DOM measurement |
| 283 hex colours, 71 radius values, 30 font sizes in source, versus 8 colours on screen | CSS analysis |
| 2,095 `!important` declarations | CSS analysis; a sign of specificity wars with the Bootstrap base |
| Placeholder example and button label differ between breakpoints ("Install app" vs "Get app") | Home page captures |

## Voice and content design

- **Title Case for UI labels:** "Find Agent", "Save Search", "New Launch", "Home Value", "Learn More", "Ask a Question". Most modern product style guides prefer sentence case; PropertyGuru's pattern is consistent and recognisable.
- **The "Guru" naming family:** PropertyGuru, CommercialGuru, AskGuru. The suffix makes a brand system out of a name.
- **Local language in placeholders:** "HDB Estates like Ang Mo Kio", "Condos like Rivergate". It teaches the interface and signals local fluency.
- **Plain, descriptive footer SEO copy** with underlined red links, written for search engines first.

## Imagery and iconography

- Photography and renders for listings and projects; flat illustration (two friendly characters and a red speech bubble) for the AskGuru community module; line icons in red for the four value propositions near the bottom of the home page.
- The icon set is delivered as an icon font (`pgicons`) and as inline SVG (`hui-svgicon`) with named variants (for example `chevron-down-small-o`, `search-2-o`), so more than one delivery method is in use.[^1][^2]

## What most people miss

- **The design system is a Bootstrap theme.** That explains the 881 custom properties, the five standard breakpoints (576, 768, 992, 1200 and 1400 px, plus one custom 360 px) and the large `!important` count.[^1]
- **The tokens are PropertyGuru's best design asset and its least enforced one.** They describe a tidy system that the code base only partly follows.
- **PropertyGuru already ships focus and reduced-motion support.** The accessibility gaps found elsewhere (labels, landmarks, zoom, target size) are structural, not visual-style problems, so they are cheaper to fix than a redesign.
- **Our own site copies these tokens on purpose.** This Oracle uses the same red, ink and navy, the same 8/16/24 px radii and Poppins headings so that readers feel the PropertyGuru language while reading about it.

## Questions this page answers

- What colours does PropertyGuru use?
- What fonts does PropertyGuru use?
- What is PropertyGuru's design system called?
- What is Hive, PropertyGuru's component library?
- Does PropertyGuru have a dark mode?
- What is PropertyGuru's brand red hex code?
- Where is PropertyGuru's design system inconsistent?
- What corner radius does PropertyGuru use for cards and buttons?

[^1]: PropertyGuru (public CDN) — Production stylesheets of the Malaysian home page, 31 files (2026-10). https://cdn.pgimgs.com/marketplace-web/_next/static/chunks/2xf6xgw3uihua.css
[^2]: Internet Archive — PropertyGuru Malaysia home page, snapshot 22 Oct 2026 (HTML, page data and class names). https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
[^3]: Deque Systems — axe-core 4.14 rules: color-contrast and link-in-text-block. https://dequeuniversity.com/rules/axe/4.10
