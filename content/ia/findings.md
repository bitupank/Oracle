---
title: "Information architecture findings: what the map shows designers"
category: ia
slug: findings
order: 20
summary: "Twelve findings from rebuilding PropertyGuru's structure: menus that change on dates, hand-offs to chat, gated features, unconfirmed app navigation, a disconnected loan path and uneven doors for owners and developers."
tags: [findings, information architecture, ux, navigation, contact, login gating, mortgage, agents, developers, corrections]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: medium
---

## In one minute

- **The architecture is a federation.** Several page families are built and shipped separately behind one shared header and footer, so structure changes land everywhere on one date and some pages lag on older stacks.[^1]
- **The product's real edge is a hand-off.** A buyer taps WhatsApp (or LINE, or Zalo) and the conversation leaves the product. Viewings are arranged in chat because no scheduler was found.
- **Many features are gated:** by login (shortlist, hide, report, save search, enquire) and by medium (the mobile Map view opens a "Try it on our app" prompt).
- **The loan path is not joined up.** A calculator, an affordability card, finance pages and a Mortgage Tracking tool exist, but no journey links them.
- **The research corrected the Oracle in several places,** for example the menu label change, the discontinued Featured Agent product and the missing Singapore tab bar. The [what's new page](/start/whats-new) lists every edit.[^2][^9]

## Twelve findings

1. **Shared shell, separate stacks.** Search, new launches, project directories, agents, home-owner tools, finance and guides are different front-end modules with one common menu and footer. A menu change appears everywhere at once, and some Malaysian pages still show an older eight-item header.[^1][^10]
2. **Labels drift on dates, not by page.** "New Projects" became "New Launch" between 30 September and 10 October 2026, on every page type. The footer's "Mortgages" column became "Directories" between mid-August and late September.[^1]
3. **Contact differs by medium.** Desktop leads with WhatsApp Web and an "Other ways to enquire" menu. Phones use a sticky Contact Agent sheet. Project pages use WhatsApp and Enquire Now.[^4]
4. **Chat is the destination, not a feature.** WhatsApp, LINE and Zalo carry the conversation. Design effort belongs on the hand-off: what is pre-filled, what is verified, what comes back.
5. **Login gates are many and specific.** Hide, report, shortlist, save search and enquire each have their own gate copy. The enquire gate offers a WhatsApp code, then a two-step mobile OTP. In Malaysia the gate text says WhatsApp while the OTP step says SMS.[^3]
6. **Some features live only in the app.** On mobile web the Map item and "See all transactions" open a prompt to use the app. The result is a split map experience across media.[^5]
7. **The search card mixes two ideas.** Buy and Rent search. Sell and Home Value, in the same tab group, ask for an address and start a different flow. Malaysia shows only Buy and Rent.
8. **Mortgage tools are scattered.** The listing calculator is pre-filled from the listing and offers "Apply today's best rate", an affordability module asks for year of birth, income, expenses, cash and CPF, Finance-branded pages hold loan comparisons and calculators, and Home Value names Mortgage Tracking. Nothing joins them, and the footer entry to the finance pages was removed by September.[^6][^7]
9. **App navigation is uneven and partly unknown.** Malaysia and Thailand confirm a Home, My Activities and More bar. iProperty has Home, Saved and Me. Singapore and Vietnam show none in any store frame.[^2][^8][^11][^12]
10. **Agent products do not share a layout.** Singapore and Malaysia use five tabs, Thailand uses a top bar without Leads, iProperty PRO has its own bar. Store screenshots still show Featured Agent, which Singapore help says was discontinued in 2025.[^9]
11. **Owners enter by different doors.** A Sell menu in Singapore, "Post a listing" and Pay Per Post in Malaysia and Thailand, and a mode switch in the Batdongsan app.
12. **Developers have no public self-serve tool.** Their surfaces are project pages, ad products and FastKey Projects, which faces agents.

## What these imply for design

- **Treat hand-offs as designed flows,** with a viewing request, a shared shortlist and a way back from chat.
- **Join the loan path:** one affordability result should flow into a comparison, an application checklist and a tracker. The [loans page](/ia/loans-in-the-architecture) shows where.
- **Keep a dated navigation changelog,** because the shared shell makes silent changes cheap.
- **Make gating consistent,** including the OTP channel and what happens to the action after login.
- **Document app navigation** for Singapore and Vietnam, since it could not be confirmed from public sources.

## Questions this page answers

- What are the main findings about PropertyGuru's information architecture?
- Why does PropertyGuru's navigation change across pages and dates?
- Why does PropertyGuru push contact into WhatsApp?
- Which PropertyGuru features need a login or the app?
- Is PropertyGuru's mortgage experience joined up?
- What did the information-architecture research correct in the Oracle?

[^1]: Internet Archive — PropertyGuru Singapore home page, 22 Oct 2026 (shared mega menu and footer; Next.js module names read from build ids). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^2]: Apple — App Store: PropertyGuru Singapore, listing and seven screenshots (read 1 Dec 2026; none shows a bottom tab bar). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^3]: Internet Archive — PropertyGuru Malaysia home page, 22 Oct 2026 (header variants, login gate and OTP text). https://web.archive.org/web/20261022085318/https://www.propertyguru.com.my/
[^4]: Internet Archive — PropertyGuru Singapore resale listing page, 15 Aug 2026 (contact options). https://web.archive.org/web/20260815063006/https://www.propertyguru.com.sg/listing/for-sale-%E4%B8%9C%E9%83%A8%E6%9C%80%E5%A5%BD-siglap-resort-inspired-home-500182529
[^5]: Internet Archive — PropertyGuru Singapore search results, 30 Sep 2026 (view switcher and app-gated map). https://web.archive.org/web/20260930195233/https://www.propertyguru.com.sg/property-for-sale
[^6]: Internet Archive — PropertyGuru Singapore new-launch project page, 8 Aug 2026 (pre-filled calculator and Finance banner). https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^7]: Internet Archive — PropertyGuru Singapore Home Value page, 12 Jan 2026 (Mortgage Tracking). https://web.archive.org/web/20260112183109/https://www.propertyguru.com.sg/my-home
[^8]: Apple — App Store: DDproperty Thailand listing and screenshots (read 1 Dec 2026). https://apps.apple.com/th/app/ddproperty-thailand/id487558434
[^9]: Internet Archive — Singapore agent help centre, "Discontinuation of Featured Agent" (snapshot 14 Oct 2025). https://web.archive.org/web/20251014172125id_/https://www.agentofferings.propertyguru.com.sg/help-centre/agent-packages/understand-your-package-entitlements/discontinuation-of-featured-agent/
[^10]: Internet Archive — PropertyGuru Malaysia agent directory, 4 Jan 2026 (older eight-item header). https://web.archive.org/web/20260104041016/https://www.propertyguru.com.my/property-agents
[^11]: Apple — App Store: PropertyGuru Malaysia listing and six screenshots (read 1 Dec 2026; Home, My Activities and More). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^12]: Apple — App Store: iProperty Malaysia listing and eight screenshots (read 1 Dec 2026; Home, Saved and Me). https://apps.apple.com/my/app/iproperty-malaysia/id366785142
