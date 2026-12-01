---
title: "How the prototypes work: formats, evidence tags and the meaning of 1:1"
category: ia
slug: how-the-prototypes-work
order: 2
summary: "How every journey prototype was built, what 1:1 means here, how each step is tagged observed, reported, inferred, off-platform or proposed, and what the prototypes cannot show."
tags: [prototypes, methodology, evidence, journeys, desktop web, mobile web, app, fidelity]
countries: [SG, MY, TH, VN, ID]
asOf: 2026-12
updated: 2026-12-01
confidence: medium
---

## In one minute

- **There is one clickable prototype for every user journey: 58 in all.** Nine are persona journeys (a first-time buyer, an agent, a developer and so on) and 49 are the loan journeys from the lending section. Each one runs in desktop web, mobile web and the app.
- **"1:1" means two things.** Each prototype is one-to-one with a journey, so every stage has its own screens. And the screens run at the real size of the format, which you can see at true pixels with the "Actual size" switch.
- **The screens are reconstructions, not PropertyGuru files.** They are rebuilt from dated public evidence, with fictional listings, agents and prices, and Thai and Vietnamese journeys are shown in English.
- **Every step carries an evidence tag for the format you are viewing:** observed, reported, inferred, off-platform or proposed. A step can be observed on desktop and inferred in the app.[^1][^2]
- **The only thing you can click is the pulsing blue target.** Everything else on a screen is inert and says so.

## Formats and sizes

| Format | Viewport | What surrounds it |
| --- | --- | --- |
| Desktop web | 1440 × 900 | A browser window with a tab and an address bar |
| Mobile web | 390 × 697 | A phone with a status bar and a browser bar at the bottom |
| App | 390 × 797 | A phone with a status bar and a home indicator |

The surrounding frame is decoration. The sizes are those of a common laptop and a 390-point-wide phone. By default each frame is scaled to fit your window. Tick **Actual size (1:1)** and it is shown at true pixels inside a scrollable area, so you can check spacing and type sizes.

## How a screen is made

Each screen is a small description: a layout name, the product (PropertyGuru Singapore, iProperty, DDproperty, Batdongsan, AgentNet), a few parameters and the one element that moves the journey forward. About forty layouts draw them: home, suggestions, results, listing detail, calculators, chat threads, agent dashboards, loan stages and more. The same layout adapts to the three formats, so a results page becomes a two-column page on desktop and a stack on a phone. Pictures are drawn in code, so no PropertyGuru photograph or screenshot is stored.

The look follows the audited visual language: brand red `#c20000`, near-black `#1c1f22`, navy `#00113d`, Poppins headings, pill-shaped controls and rounded cards.[^3] Body text uses Inter, which stands in for the Roboto that the real product uses.

## How a step gets its evidence tag

Every step lists the nodes of the information architecture that it uses. The tag is worked out from the status of those nodes in the medium you are viewing, and the weakest evidence wins.

- **Observed:** every node was seen in a dated capture, page data or store frame.
- **Reported:** at least one node is described by a source, such as a help centre, but was not seen on screen.
- **Inferred:** at least one node is a reasoned guess.
- **Off-platform:** the step happens outside PropertyGuru, for example on the HDB portal, at a bank or in WhatsApp. The screen is a neutral illustration, marked as such.
- **Proposed:** the step belongs to the loan companion that this Oracle recommends. It does not exist today.

## How the journeys were scripted

The nine persona journeys were scripted by hand from the stages in the journey data: each stage becomes one or more screens, using the same pain points and opportunities. The 49 loan journeys were generated from the lending data. Each starts on a listing, moves through an affordability check, a lender comparison and a loan hub, then shows one screen per stage of that country's process, with the documents, costs, deadlines and legal points from the research. A last screen shows what continues after completion.

## What the prototypes cannot show

They cannot show logged-in pages that no public source reveals, such as My Activities or the agent lead-detail screen. They do not reproduce animation, real search results or real data. Where the evidence is thin the step is tagged inferred and carries a design note.

## Accessibility of the viewer

The viewer works from the keyboard: **Next** and **Previous** buttons move through the steps, and the arrow keys do too when the screen has focus. Each frame is a labelled region, step changes are announced, and the pulsing ring respects reduced-motion settings.

## Questions this page answers

- What does 1:1 mean for the prototypes?
- Are the prototypes real PropertyGuru screens?
- How do I read the observed, reported, inferred and proposed tags?
- What sizes are the desktop web, mobile web and app prototypes?
- How were the loan journey prototypes generated?
- Why is everything except one target not clickable?

[^1]: Internet Archive — PropertyGuru Singapore search results capture, 30 Sep 2026 (used to rebuild the results layout). https://web.archive.org/web/20260930195233/https://www.propertyguru.com.sg/property-for-sale
[^2]: Internet Archive — PropertyGuru Singapore new-launch project page, 8 Aug 2026 (used to rebuild the project page and its enquiry card). https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^3]: Internet Archive — PropertyGuru Singapore home page, 22 Oct 2026: the page whose stylesheets and markup the Oracle's design-language page measures for colour, type and shape. https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
