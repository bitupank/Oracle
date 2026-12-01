---
title: "Evidence and gaps: what the structure map could not confirm"
category: ia
slug: evidence-and-gaps
order: 3
summary: "How much of the information-architecture map is seen, reported, inferred or unknown, the main things that could not be confirmed (logged-in areas, app tabs, sign-in methods, lender flows), and where sources disagree."
tags: [evidence, gaps, confidence, not confirmed, conflicts, methodology, information architecture, wayback, app store]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: high
---

## In one minute

- **The map is rebuilt from outside.** PropertyGuru does not publish its structure, and its sites refuse automated browsing. The evidence is dated archive captures, the data embedded in each page, app-store text and screenshots, and help centres.
- **Every cell says how we know.** Observed means seen in a dated capture. Reported means named in a store or help text but not seen. Inferred is our reading. Absent means we checked and it was not there. Unknown means we could not check. Proposed is a design idea, not a fact.
- **The biggest gaps are behind a login and inside the apps.** Logged-in pages, app tabs, contact sheets, sign-in methods and any lender hand-off could not be seen.
- **Sources disagree in about a dozen places.** Some are resolved by dates. A few stay open, and the map shows them as open.

## How the evidence was gathered

Archive captures give the page as it was on a given date, so each fact carries a date and can go stale. The sites are built with Next.js, which embeds the menus, login text and many settings in each page, so the menu trees could be read exactly. Page data is not the same as what a visitor sees, so a feature switched on in the data but not rendered is recorded with that caveat.

App evidence comes from store listings and screenshots. Those screenshots are marketing frames with sample data, so they show what a screen can look like, not how the current build behaves. Mobile web has no separate markup; it is the same page rendered responsively, so mobile differences are recorded only where a source shows them.

## What could not be confirmed

**Apps.**
- Whether the Singapore app has a bottom tab bar. None of the 14 store frames shows one.[^1]
- What the My Activities and More tabs contain in the Malaysian apps, and where the New and Mortgages tiles lead.[^2]
- Which interface the current Thai Android app uses. The Play gallery shows only an older drawer design.[^3]
- The Batdongsan app's navigation and what happens after a contact tap.

**Logged-in and gated areas.**
- My Activities, Watchlists, Track Home, saved searches, notification lists and account pages on the web.
- Which sign-in methods are live in each country. The login text names a WhatsApp code, but the code step says SMS in Malaysia.[^4]

**Contact and hand-off.**
- What happens after Contact Agent in the apps, and whether chat apps receive a pre-filled message.
- Any lender application or hand-off, in any country.

**Money and finance.**
- Whether the Finance pages in Singapore are live today. Finance-branded pages answered in 2026 captures, but the Oracle's earlier research recorded a wind-down in 2025.[^5]
- Current status of iProperty's LoanCare eligibility indicator.

**Supply side and others.**
- In-app listing creation, lead detail screens, and the contents of several agent menus.
- Whether Featured Agent exists in Malaysia and Thailand today. It was discontinued in Singapore.
- Legal page contents, consumer help centres and Indonesia, which was not mapped.

## Where sources disagree

| Topic | What the sources say | Status |
| --- | --- | --- |
| Singapore menu label | "New Projects" on the 30 September results page, "New Launch" on the 22 October home page. Earlier working notes read this as a home versus results difference, but 14 captures show one label that changed between 30 September and 10 October.[^6][^7] | Resolved: it changed on a date |
| Finance pages | Live-looking pages and a banner in 2026, against a recorded 2025 wind-down.[^5] | Open |
| Sign-in code channel | Malaysia's gate says WhatsApp, the code step says SMS.[^4] | Open |
| Thai app results cards | The Oracle described an All and New Project switch and a Contact Agent button. The five Thai iOS frames show neither.[^12] | Resolved: claim removed |
| Hidden listings | Two routes, one under listings (account menu) and one under My Activities (hide dialog).[^4][^11] | Open |
| FastKey | Recorded as decommissioned in 2023, but a FastKey Projects page for agents is live.[^8] | Resolved: live, agent-facing |
| Thai agent prices | Recorded as not disclosed, but prices are published.[^9] | Resolved |
| Pay Per Post in Thailand | In the menu, but switched off in the page data.[^10] | Open |

## How to use the gaps

Treat an unknown cell as a research task, not as an empty place. In the [explorer](/ia/explorer), filter to "Unknown" to see every cell waiting for evidence. Anyone with access to the live apps or to logged-in accounts can close most of them quickly. The [findings](/ia/findings) page lists what the confirmed evidence means for design.

## Questions this page answers

- How was the PropertyGuru information architecture researched?
- What does observed, reported, inferred, absent or unknown mean?
- What could not be confirmed about PropertyGuru's apps and logged-in pages?
- Where do the sources about PropertyGuru's structure disagree?
- Why is the Singapore app tab bar marked unconfirmed?
- How should gaps in the map be treated?

[^1]: Apple — App Store: PropertyGuru Singapore listing and seven screenshots (read 1 Dec 2026). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^2]: Apple — App Store: PropertyGuru Malaysia listing and six screenshots (read 1 Dec 2026). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^3]: Google — Google Play: DDproperty Thailand listing and 17 screenshots (read 1 Dec 2026). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.th&hl=en&gl=th
[^4]: Internet Archive — PropertyGuru Malaysia home page, 22 Oct 2026 (login gate and OTP text). https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
[^5]: Internet Archive — PropertyGuru Singapore new-launch project page, 8 Aug 2026 (Finance banner linking to /mortgage). https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^6]: Internet Archive — PropertyGuru Singapore search results, 30 Sep 2026. https://web.archive.org/web/20260930195233/https://www.propertyguru.com.sg/property-for-sale
[^7]: Internet Archive — PropertyGuru Singapore home page, 22 Oct 2026. https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^8]: PropertyGuru — FastKey Asia Projects page on the Thailand agent site (read 1 Dec 2026). https://www.agentofferings.ddproperty.com/fastkeyprojects/?lang=en
[^9]: PropertyGuru — Thailand agent packages "Upsell" page (read 1 Dec 2026). https://www.agentofferings.ddproperty.com/upsell/
[^10]: Internet Archive — DDproperty Thailand home page, 24 Oct 2026 (menu and page data). https://web.archive.org/web/20261024011321/https://www.ddproperty.com/en
[^11]: Internet Archive — PropertyGuru Malaysia project page, 11 Aug 2026 (hide dialog). https://web.archive.org/web/20260811232220/https://www.propertyguru.com.my/property-listing/project/aethera-residences-for-sale-by-uoa-group-501086795
[^12]: Apple — App Store: DDproperty Thailand listing and five screenshots (read 1 Dec 2026). https://apps.apple.com/th/app/ddproperty-thailand/id487558434
