---
title: "Heuristic evaluation: PropertyGuru against Nielsen's ten usability rules"
category: design
slug: heuristic-evaluation
order: 7
summary: "A structured expert review of the website and mobile web against the ten classic usability heuristics, with evidence, severity and what could not be judged from archived pages."
tags: [heuristics, usability, nielsen, expert review, design audit]
countries: [SG, MY]
asOf: 2026-10
confidence: medium
---

## In one minute

- Against Jakob Nielsen's ten usability heuristics, PropertyGuru scores best on **match with the real world** (local terms, local decision metrics), **consistency** of the visual language and **user control** on lists (shortlist, hide, saved search).[^1]
- It scores weakest on **visibility of system status** for sorting and ranking, **accessibility-related error prevention** (no labels, blocked zoom), and **aesthetic and minimalist design** where SEO blocks, repeated calls to action and a 46-link menu add noise.
- Two heuristics (**error recovery** and **help and documentation in context**) cannot be judged from static archived pages and are marked as such.
- Ratings use Nielsen's 0 to 4 severity scale: 1 cosmetic, 2 minor, 3 major. "Good" means a strength worth protecting.

## The review

| # | Heuristic | Evidence on PropertyGuru | Rating |
| --- | --- | --- | --- |
| 1 | **Visibility of system status** | A count badge shows active filters; listing age is stated ("Listed on … (31m ago)"); the map toggle shows on or off. But the default sort ("Recommended") gives no reason, and a paying agent's placement is not labelled in the grid. | <span class="sev sev--moderate">2–3</span> |
| 2 | **Match between system and the real world** | Singapore-specific language and metrics appear where people expect them: HDB, MRT distance, PSF, tenure ("99-year leasehold"), "Eligible Properties", "Home Value". Placeholders teach local examples. | <span class="sev sev--good">Good</span> |
| 3 | **User control and freedom** | Shortlist and Hide sit side by side on every card; Save Search is one tap; filters can be cleared. There is no visible "undo" for hide in the static render. | <span class="sev sev--good">Good</span> |
| 4 | **Consistency and standards** | One visual language across pages and markets. But placeholder examples and button labels change between desktop and mobile; three font families run at once; some components have v2 and v3 variants side by side. | <span class="sev sev--minor">2</span> |
| 5 | **Error prevention** | The mortgage calculator exposes every assumption as an editable field (price, loan, rate, tenure), though it starts at S$ 0 in the static render and pre-fill was not tested. Form inputs lack labels, and zoom is blocked, which causes avoidable input errors for some users. | <span class="sev sev--moderate">3</span> |
| 6 | **Recognition rather than recall** | Filter pills show the current choice; tabs make result types visible. Icon-only actions (heart, eye-off, photo-count badges) rely on tooltips or familiarity, and the map is hidden behind a toggle. | <span class="sev sev--minor">2</span> |
| 7 | **Flexibility and efficiency of use** | Quick filters for casual users, a full filter panel for experts, saved searches, notifications after login, a WhatsApp button on project pages. No visible keyboard shortcuts or comparison mode on the pages reviewed. | <span class="sev sev--good">Good</span> |
| 8 | **Aesthetic and minimalist design** | Cards are clean and scannable. But two Contact buttons per card (40 per page), a 46-link menu, a right-hand SEO link rail and five ad slots compete with the task. | <span class="sev sev--moderate">2–3</span> |
| 9 | **Help users recognise, diagnose and recover from errors** | Not judged. Error states, empty states and failed searches are not visible in archived server-rendered pages. | Not testable |
| 10 | **Help and documentation** | A community Q&A module (AskGuru), a guides hub and calculators provide help in context. A first-time buyer path is signposted by "Eligible Properties" and project reviews. Contextual help inside filters was not visible. | <span class="sev sev--good">Good</span> |

## Reading the ratings

- **Where "moderate" is a design choice.** Hiding the map and defaulting to "Recommended" are commercial and product decisions, not mistakes. The heuristic points out the trade-off: they cost users some trust and control in exchange for monetisable placement and cleaner pages.
- **Where "moderate" is a bug.** Missing labels, blocked zoom and tiny targets are defects. See [accessibility audit](/design/accessibility-audit) for evidence and fixes.
- **Where PropertyGuru is ahead of the market.** Hide listing and "Eligible Properties" are rare, user-centred features worth defending in any redesign.

## What most people miss

- **Agent-first cards are both a strength and a tension.** They match how Singapore property is sold and they serve the paying customer, but they put an advert-like header above the thing the seeker came for. A/B testing card order is the obvious experiment.
- **The best heuristics wins are local.** The details that signal "this site understands Singapore" (MRT time, PSF, HDB search placeholder) are cheap to copy across the other markets with local equivalents. See [country playbooks](/countries/regional-overview).
- **Two heuristics need real-user evidence.** Error recovery and in-context help require live sessions or session replay, which only PropertyGuru's own teams can run.

## Questions this page answers

- How does PropertyGuru score on usability heuristics?
- What are the biggest usability problems on PropertyGuru's website?
- What does PropertyGuru do well in UX?
- Can users hide listings on PropertyGuru?
- Is PropertyGuru's default sort transparent?
- Which usability heuristics could not be evaluated?

[^1]: Nielsen Norman Group — 10 Usability Heuristics for User Interface Design (Jakob Nielsen, 1994; updated 2020). https://www.nngroup.com/articles/ten-usability-heuristics/
