---
title: "How the platform runs, end to end"
category: operations
slug: how-the-platform-runs
order: 1
summary: "A plain-words tour of how listings, enquiries, billing, support and data flow through PropertyGuru's four marketplaces, with the real numbers and rules behind each step."
tags: [operations, marketplace, listings, leads, billing, platform]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- PropertyGuru is a two-sided marketplace. Agents, developers and owners put property listings on it, and property seekers search for free. The money comes mostly from agents and developers, not from seekers.[^1]
- At the last full annual report (FY2023) the platform carried more than 2.8 million listings and more than 55,000 agents, and the company reported more than 34 million "property seekers" a month. For 2025 its own boilerplate says more than 1.9 million listings and "over 30 million" seekers.[^1][^2]
- A "lead" is an enquiry: a call, WhatsApp, SMS, form or phone-number reveal. In Singapore and Malaysia a seeker must have an account to send one, and in Vietnam the phone number must be verified.[^1][^3]
- Quality checks sit at many steps: listing rules, AI image moderation, human moderators, user reports and optional "Verified" programmes.[^1][^4][^5]
- One shared codebase runs Singapore, Malaysia and Thailand. Vietnam runs on its own platform and a pay-as-you-go model.[^1]

## The two sides in plain words

### Supply side: who puts listings on the platform

The main paying customers are real estate agents and property developers. Agents advertise homes for sale or rent. Developers advertise new projects and buy digital marketing, awards and events.[^1] Owners mostly appear through agents. For example, Singapore's "Verified Listing" check is about proving the owner really wants to sell or rent.[^6]

### Demand side: who searches

Seekers use desktop web, mobile web and apps. About 71% of traffic came from mobile in July–December 2023.[^1] Most traffic is organic, meaning unpaid: 87% of group traffic in the same period.[^1] Their clicks and searches also train a personalised feed called GuruPicks, launched in 2023.[^1]

## What happens behind the scenes

1. **Sign up and pay.** In Singapore, Malaysia and Thailand agents buy tiered annual subscription packages, plus extra credits for "depth products" (paid boosts). In Vietnam agents pay per listing, because many agents there are casual or part-time.[^1]
2. **Create the listing.** The agent uses the AgentNet tools on web or app. In Malaysia's February 2026 layout a listing starts in a Draft tab, then moves to Active, Past (expired or offline) or Suspended (policy reasons).[^4]
3. **Automatic and human checks.** The company says it tightened listing creation rules (photos and precise location are now required) and upgraded AI image moderation that flags photos breaching its guidelines.[^1] Vietnamese rules state that every listing is moderated before it goes live.[^5]
4. **Publish and rank.** Live listings appear in search. Agents can pay for prominence, such as Promoted Listings, launched in Singapore in 2022.[^1] Verified listings can rank higher (see [trust, quality and fraud](/operations/trust-quality-and-fraud)).
5. **Seeker finds and enquires.** In Malaysia, since February 2023, an anonymous visitor must sign in with an email code before a call, WhatsApp, SMS, form or phone reveal is allowed.[^3]
6. **Lead reaches the agent.** "Lead Management" (2023, Singapore, Malaysia, Vietnam) is an inbox that gathers enquiries from email, WhatsApp, Zalo, phone and SMS and adds behaviour insights.[^1]
7. **Billing.** Credits are deducted when a listing is upgraded or reposted.[^4] The company collects payments through the Adyen gateway.[^1] Vietnam's help centre also has pages on wallet top-ups and paying through the iOS App Store.[^7]
8. **Support.** Agents get a self-service help centre and weekday phone, email and form support (see [support and customer success](/operations/support-and-customer-success)).
9. **Data loop.** Listings, searches and enquiries feed data products such as DataSense and ProxyPrice (see [data, content and geo operations](/operations/data-content-and-geo-operations)).

## Key facts

| Fact | Detail |
| --- | --- |
| Listings carried | More than 2.8 million (July–December 2023)[^1]; more than 1.9 million (January–December 2025)[^2] |
| Agents | More than 55,000 (FY2023)[^1] |
| Monthly "property seekers" | More than 34 million (July–December 2023)[^1]; "over 30 million" (January–December 2025)[^2] |
| Mobile share of traffic | About 71% (July–December 2023, Google Analytics)[^1] |
| Hosting | Amazon Web Services for most needs; Google Cloud for some data products[^1] |
| Business systems | Salesforce (sales and CRM), Oracle NetSuite (finance), CloudSense (order management), Adyen (payments), Google and Meta (advertising)[^1] |
| Platform | One multi-tenant codebase, except Vietnam and the iProperty/thinkofliving businesses acquired in 2021[^1] |

## What most people miss

> **Definition:** In the FY2023 filing, "property seekers" means the number of total *visits* to PropertyGuru websites in a period, measured with Google Analytics. It is not a count of unique people.[^1]

- The "listings" figure is not like-for-like across countries. In Vietnam it is the average number of listings *created* each month. In other markets it is the average number of listings *available* each month.[^1]
- "Number of agents" means paying agents. Outside Vietnam it counts agents with a valid 12-month subscription at each month-end. In Vietnam it counts agents who put money into their account in the period.[^1]
- Malaysia still runs two agent tools. The February 2026 listing screen refresh exists to give agents of both iProperty PRO and AgentNet one consistent layout.[^4]
- PropertyGuru told the SEC it is not regulated by Singapore's Council for Estate Agencies (CEA) as a listing publisher, but follows CEA advertising guidelines as best practice.[^1]

> **Inference:** The shared codebase explains how a small group can run four countries. The exceptions (Vietnam, iProperty, thinkofliving) are the places where extra cost and slower launches are most likely. The filing does not say whether they have since been merged.

## Questions this page answers

- How does PropertyGuru work behind the scenes?
- Who pays PropertyGuru, agents or property seekers?
- What happens after I send an enquiry on PropertyGuru?
- How many listings and agents does PropertyGuru have?
- Does PropertyGuru use one platform in every country?
- What does "31 million property seekers" actually count?
- Which systems and cloud providers does PropertyGuru use?
- Why does Vietnam work differently from Singapore?

[^1]: PropertyGuru Group Ltd — Annual report on Form 20-F for FY2023 (2024-03-22). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm (read via Internet Archive copy https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm)
[^2]: PropertyGuru Group — "PropertyGuru Reaffirms What It Means to Be a Guru as It Enters Its Next Phase of Growth" (2026-06-10). https://www.propertygurugroup.com/newsroom/propertyguru-reaffirms-what-it-means-to-be-a-guru-as-it-enters-its-next-phase-of-growth/
[^3]: PropertyGuru Malaysia agent help centre — What is Gating of Enquiries? (web launch 9 Feb 2023). https://www.agentofferings.propertyguru.com.my/help-centre/what-is-gating-of-enquiries/
[^4]: PropertyGuru Malaysia agent help centre — How to Navigate Listing Management: The Basics (2026). https://www.agentofferings.propertyguru.com.my/help-centre/how-to-navigate-listing-management-the-basics/
[^5]: Batdongsan.com.vn help centre — Quy định đăng tin / Posting rules (updated 2026-07-17). https://trogiup.batdongsan.com.vn/docs/quy-dinh-dang-tin-bat-dong-san
[^6]: PropertyGuru Singapore — Verified Listings for Agents (2025; read as a search-engine excerpt because the page is script-rendered). https://www.agentofferings.propertyguru.com.sg/tools/verified-listings/
[^7]: Batdongsan.com.vn help centre — documentation index, llms.txt (accessed 2026-11-03). https://trogiup.batdongsan.com.vn/llms.txt
