---
title: "Rules for a home loan tool on a Singapore property portal: what is regulated and what is not"
category: lending
slug: singapore-rules-for-a-lending-portal
order: 7
summary: "What a property portal may do with home loans in Singapore, model by model: calculator, comparison, referral, brokerage and data sharing, with lessons from PropertyGuru Finance and the lightest launch path."
tags: [singapore, portal-rules, mortgage-referral, PDPA, Banking-Act, Myinfo, SGFinDex, PropertyGuru-Finance, launch-model]
countries: [SG]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- **The lending limits bind banks, not portals.** MAS Notices 632, 632A and 645 and the ABS Code are addressed to banks. A portal meets them through its contracts with lenders, not through a licence of its own.[^1][^2]
- **Home loans sit outside the Financial Advisers Act** on MAS's own reasoning, so comparing loans and referring borrowers is not obviously a licensed activity. A life-insurance add-on such as mortgage-reducing cover is a different matter. See the [mortgage and fintech rules](/regulations/singapore-mortgage-and-fintech-rules) page for the analysis.[^3]
- **The rules that bite a portal are about conduct and data**: misleading-claims law, MAS's digital advertising guidelines (through banks), the Police codes for paid social ads, the PDPA and Do Not Call rules, and, once a bank's customer data flows to the portal, the Banking Act's written-permission route and MAS's outsourcing requirements.[^4][^5][^6]
- **For HDB flats the state already runs a free funnel.** The HDB Flat Portal takes in-principle approval requests for five lenders and converts them into letters of offer.[^7]
- **PropertyGuru Finance arranged more than S$6 billion of loans and still closed** on 13 February 2025. The models that remain in the market today are embedded ones, a broker's tools inside agents' apps and the banks' own sites (Inference from the players listed below).[^8][^9]
- **Inference:** the lightest launch is calculators, a tracker and link-outs, then a consented referral to one licensed partner, with no document handling and no money flow.

> **Caution:** Not legal advice. This is a research summary as of November 2026. The legal analysis of PropertyGuru's own position belongs to its lawyers.

## The perimeter, model by model

| Model | What the portal does | Rules that bite | Weight (Inference) |
|---|---|---|---|
| 1. Calculator and education | Runs affordability and cost tools; nothing leaves the portal | Fair-trading law on claims; dated, sourced numbers; PDPA if inputs are saved | Light |
| 2. Rate and package comparison | Shows lender packages and rates | As above, plus MAS digital advertising guidelines and ABS Code advertising rules if a bank supplies or pays for the content; Police codes for paid social ads | Light to medium |
| 3. Referral | Passes a borrower's contact details and context to a bank or broker after consent | PDPA consent that names the recipients; Do Not Call; the bank's contract; fee disclosure | Medium |
| 4. Brokerage | Collects documents, submits applications, tracks status | Banking Act permission route for data coming back; MAS outsourcing requirements on the bank; Notice 632A "Representative" question; PDPA protection duties | Heavy |
| 5. Embedded partner | A licensed broker or a bank runs the regulated steps inside the portal's screens | The contract splits duties; the portal still owns its ads, data and claims | Medium |
| 6. Own bank or finance-company licence | Lends | Out of scope for this page | Heaviest |

## What the rules say for a portal

### The Financial Advisers Act perimeter

MAS's FAQ explains that the Financial Advisers Act targets products with an investment element, and that loans and mortgages have none.[^3] On that reading, comparing home loans and referring borrowers to banks is not an FAA activity; that is my inference for a platform, and MAS does not rule on named companies. I found no separate Singapore licence for mortgage broking. Arranging a **life policy** is licensed, with an exemption for introducers who only introduce and make the prescribed disclosures.[^3] Mortgage-reducing term assurance is a life insurance product (my reading), so an "add MRTA" button needs a licensed partner behind it.

### The Fact Sheet and the word "Representative"

MAS Notice 632A makes a bank give and explain a Residential Property Loan Fact Sheet. Its trigger wording speaks of a discussion between the borrower and "the bank or its Representative".[^2] I did not read the definition of Representative.

> **Check:** If a portal discusses the key features of a bank's loan with a borrower on that bank's behalf, whether it becomes a "Representative" for Notice 632A. Ask the lender, and design the screens so that the Fact Sheet comes from the bank.

### Advertising and rate content

Banks must make their ads fair and not misleading and, where an ad quotes an interest rate, include the effective interest rate (if different) and relevant fees (ABS Code).[^10] MAS's digital advertising guidelines, effective 25 March 2026, bind financial institutions and the digital marketers they use; the Police codes of 17 August 2026 stop designated platforms carrying financial-service ads unless the advertiser is licensed or authorised by a licensed entity. Both are summarised on the [regulations page](/regulations/singapore-mortgage-and-fintech-rules).[^5][^11] Section 4 of the Consumer Protection (Fair Trading) Act, which covers misleading claims about financial products, applies to a portal directly.[^12]

> **Inference:** A rate table on a portal should carry the date, the reference rate and spread, the effective rate where it differs, and the fees, and should label promotional or large-loan rates as such. That puts the portal where a bank's own advertising rule would put the bank.

### Personal data, consent and Do Not Call

Sending a buyer's details to a bank is a disclosure of personal data, so PDPA consent, notification and protection duties apply; see [data protection and online rules](/regulations/singapore-data-protection-and-online-rules). The Do Not Call provisions require an organisation to check the register before sending marketing calls, texts or faxes to a Singapore number unless it has valid consent, within 21 days before sending.[^6]

### Bank data coming back to the portal

Three rules decide how far a tracker can be connected to a bank.

- **Banking Act, section 47.** A bank may disclose customer information to a person the customer permits in writing (Third Schedule, Part 1, item 1). A status feed from a bank to a portal therefore needs the borrower's written permission, captured to the bank's standard.[^13]
- **MAS outsourcing requirements.** MAS Notice 658 (dated 11 December 2023, effective 11 December 2024) sets requirements for banks' outsourced relevant services, including those that involve disclosing customer information to service providers. MAS consulted in March 2026 on new third-party risk management guidelines that would replace its outsourcing guidelines, while the bank notices stay in force.[^14][^15] Whether a referral or tracking arrangement is an outsourcing is for the bank to decide, but a portal that handles a bank's customer data should expect audit, security and exit clauses.
- **Singpass Myinfo and SGFinDex.** A business can onboard to Myinfo through the Singpass Developer Portal and can request, with consent, items such as real-time CPF account balances, employment-related CPF contribution history and detailed Notice of Assessment data. The consent page is all-or-nothing for the data items a transaction needs, and Singpass promises a reply to an app request within two weeks. I did not verify the eligibility criteria or fees for a property portal.[^16] SGFinDex is different: its data contributors are banks, insurers, SGX CDP and three agencies, and the planning apps are run by participating financial institutions. I found no property portal among them.[^17]

### Agents and referral rewards

The Council for Estate Agencies says commission must be paid to the agency, not to the agent personally.[^18] I found no CEA or MAS rule that caps or regulates a lender's referral fee to an agent or portal.

> **Check:** A reward scheme that pays agents directly for loan referrals. Whether it counts as estate agency work, and how it should be disclosed to the buyer, needs advice before launch.

## Lessons from PropertyGuru Finance and the others

| Player | Model | What happened or is claimed | Lesson (Inference) |
|---|---|---|---|
| PropertyGuru Finance | Digital brokerage plus advisers; bank commissions and ad fees | Launched March 2020; more than S$6 billion arranged by December 2023; fintech and data revenue S$6.1 million and Adjusted EBITDA of minus S$9.3 million in 2023; discontinued 13 February 2025[^8][^9][^19] | Volume did not produce a profitable unit; the closure memo gives no financial reason |
| HDB Flat Portal | State funnel for HDB flats | In-principle approval from five lenders, then a letter of offer[^7] | For HDB buyers, link out rather than rebuild |
| DBS | Bank's own site and tracker | "My mortgage application status" tracker; a research agent reported that its "property marketplace" address leads to its own loan page[^20] | Banks own the application journey |
| Redbrick | Broker, bank-paid | Says it is free to borrowers because banks pay, claims 16 banks and over S$30 billion (self-reported)[^21] | The broker role is occupied and well documented |
| OrangeTee with Redbrick | Broker tools in the agent app | Memorandum of understanding on 30 April 2026[^22] | Embedding a specialist works |
| MoneySmart, SingSaver | Comparison or broker brands | MoneySmart calls itself a licensed mortgage broker (own page)[^23]. SingSaver launched a home loans comparison on 29 Sep 2026 as an affiliate partner of Redbrick, which runs the bank panel and the application[^24] | An affiliate partner keeps the portal out of the regulated steps (Inference) |
| 99.co | Calculators | No loan referral found on its site[^23] | Calculators alone are cheap but earn nothing |

> **Estimate:** Fintech and data revenue for 2021 to 2023 adds up to S$14.5 million, at most about 0.24% of more than S$6 billion arranged. That is a ceiling, not a take rate, because the revenue includes data and home-services income. See [fintech and mortgages](/business/fintech-and-mortgages).

## Which launch model is lightest

> **Inference:** The lightest sequence is as follows. I label it Inference throughout because no regulator or lender has confirmed it.

1. **Tools first.** Affordability, cost and refinancing calculators, the journey explorer and the tracker, built on the [rules](/lending/singapore-lending-rules-and-ratios), [costs](/lending/singapore-costs-taxes-and-fees) and [journey](/lending/singapore-home-loan-journeys) pages. No personal data leaves the portal. This is model 1.
2. **Link-outs next.** For HDB flats, link to HDB's Flat Portal; for private homes, link to each bank's own in-principle approval page, with dated rates and the Fact Sheet left to the bank. This is model 2 without a paid placement.
3. **A consented referral to one licensed partner.** The borrower ticks a consent that names the partner, the fee model is disclosed ("the bank pays the partner and the partner pays us"), and the partner runs the application. This is model 3 or 5.
4. **Not at launch.** Document upload, status feeds from banks, insurance add-ons and the portal's own brokerage. Each adds a regime: the permission route and outsourcing for bank data, the FAA for life cover, and the Representative question.

## Design implications

- **Inference:** Put the regulated steps behind a link-out or a partner's screen, and keep the portal's own screens to tools, education and tracking from user-entered dates.
- **Inference:** Treat every rate as advertising: date, reference rate, spread, effective rate and fees, with promotional tiers labelled.
- **Inference:** Build consent as a separate, granular step for each recipient and for marketing, and log it, because the PDPA, Do Not Call and the Banking Act permission route all turn on consent.
- **Inference:** Do not promise a live bank status feed; design the tracker for manual dates and uploaded letters first, because SGFinDex is not open to a portal on the evidence found.
- **Inference:** Keep a "Check before launch" register of the open questions in this page: Representative, referral fees, insurance, Myinfo eligibility.

## Key facts

| Fact | Detail |
|---|---|
| FAA scope | Loans and mortgages have no investment element, so are outside it per MAS's FAQ[^3] |
| MAS digital advertising guidelines | Effective 25 March 2026[^5] |
| Police codes on financial-service ads | Issued 17 August 2026[^11] |
| Do Not Call | Check the register within 21 days before a marketing message unless valid consent exists[^6] |
| Banking Act s47 | Customer information may be disclosed as the customer permits in writing[^13] |
| MAS Notice 658 | Dated 11 December 2023, effective 11 December 2024; outsourced relevant services of banks[^14] |
| HDB Flat Portal lenders | DBS, Hong Leong Finance, Maybank, OCBC, UOB[^7] |
| PropertyGuru Finance | March 2020 to 13 February 2025; more than S$6 billion arranged by December 2023[^8][^19] |

## What most people miss

- **A portal can be heavily exposed to rules that were written for banks.** Advertising and outsourcing rules reach it through contracts, so a bank's compliance team, not a regulator, is the first gatekeeper.[^5][^14]
- **Consent is not one thing.** One consent for the referral, a separate one for marketing, and a bank-grade written permission for data coming back.[^6][^13]
- **The state is a competitor and a channel.** HDB's portal is free, and HDB buyers can use it without any portal.[^7]
- **Volume did not save PropertyGuru Finance.** More than S$6 billion arranged still left the fintech segment loss-making.[^8][^19]
- **The surviving models share the regulated step.** Brokers embed in agents' apps; banks run their own sites.[^20][^22]

## Questions this page answers

- Do I need a licence to compare home loans on a property portal in Singapore?
- Can a Singapore property portal refer buyers to banks for a fee?
- Does the Financial Advisers Act cover mortgage referral?
- What are the advertising rules for showing mortgage rates in Singapore?
- Can a portal read a user's CPF balance or income through Singpass?
- Can a portal connect to a bank to show loan status?
- Why did PropertyGuru Finance close?
- What is the lightest way to add home loans to a property portal?

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

[^1]: MAS — MAS Notice 632 (Amendment) 2025, Residential Property Loans and Notice 645 (Amendment) 2025, Computation of Total Debt Servicing Ratio (both 2025-08-21; as summarised on the Oracle regulations page; accessed 2026-11-03). https://www.mas.gov.sg/-/media/mas-media-library/regulation/notices/ppd/notice-632/21082025_notice-632_rpl---amendment-notice-2025.pdf
[^2]: MAS — Notice 632A Residential Property Loans – Fact Sheet (last revised 2022-12-14; read through search extracts; accessed 2026-11-03). https://www.mas.gov.sg/regulation/notices/notice-632a
[^3]: MAS — FAQs on the Financial Advisers Act, Financial Advisers Regulations, Notices and Guidelines (accessed 2026-11-03; entries updated to 2025-01-24). https://www.mas.gov.sg/-/media/mas/regulations-and-financial-stability/regulations-guidance-and-licensing/financial-advisers/faq/faqs-on-financial-advisers-act-financial-advisers-regulations-notices-and-guidelines.pdf
[^4]: Singapore Police Force — Online Criminal Harms Act 2023 Code of Practice for e-Commerce Services, effective 17 August 2026 (2026-08-17). https://www.police.gov.sg/-/media/SPF/Knowledge-Hub/Legislation/COP-for-e-Commerce-Services---2026.pdf
[^5]: MAS — Guidelines on Standards of Conduct for Digital Advertising Activities (2025-09-25; effective 2026-03-25; page text read through a search extract). https://www.mas.gov.sg/regulation/guidelines/guidelines-on-standards-of-conduct-for-digital-advertising-activities
[^6]: PDPC — Organisation's Guide to Singapore's Do Not Call (DNC) Provisions (published 2026-04-22; read through a search extract; accessed 2026-11-03). https://www.pdpc.gov.sg/about/do-not-call-registry/do-not-call-registry-for-organisations/organisations-guide-to-singapores-do-not-call-dnc-provisions
[^7]: HDB — Resale flat planning: mode of financing (HDB Flat Portal in-principle approval and letter of offer; five participating lenders; read via Wayback Machine, 2026; accessed 2026-11-03). https://www.hdb.gov.sg/buying-a-flat/resale-flats/process-for-buying-a-resale-flat/resale-flat-planning/mode-of-financing
[^8]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
[^9]: The Straits Times — PropertyGuru lays off 174 employees, closes 3 units (2025-02-17). https://www.straitstimes.com/business/propertyguru-lays-off-12-of-staff-closes-3-units
[^10]: ABS — Code of Consumer Banking Practice, section 7 Marketing and Promotions (version effective October 2025; accessed 2026-11-03). https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^11]: Singapore Police Force — Issuance of Codes of Practice under the Online Criminal Harms Act (2026-08-18; as summarised on the Oracle regulations page). https://www.police.gov.sg/media-hub/news/2026/08/20260818_issuance_of_codes_of_practice_under_the_online_criminal_harms_act
[^12]: CCCS — Consumer Protection (Fair Trading) Act Guidelines (page updated 2026-07-20; section 4 on misleading claims and the regulated financial products regulations, as summarised on the Oracle regulations page). https://www.ccs.gov.sg/consumer-protection/legislation-and-guidelines/consumer-protection--fair-trading--act-guidelines/
[^13]: Banking Act 1970, Third Schedule (section 47: disclosure of customer information; Part 1 item 1, disclosure permitted in writing by the customer; reproduced on laws.sg; read through a search extract; accessed 2026-11-03). https://laws.sg/legislation/banking-act-1970/schedule-3
[^14]: MAS — Third-Party Risk Management (Notice 658 for banks dated 2023-12-11, effective 2024-12-11; Guidelines on Outsourcing (Banks); page updated 2026-03-06; read through a search extract; accessed 2026-11-03). https://www.mas.gov.sg/regulation/third-party-risk-management
[^15]: CMS Holborn Law — MAS consultations on third-party risk management and updated operational risk management guidelines (2026-03-26; read through a search extract). https://cms.law/en/sgp/legal-updates/mas-consultations-on-third-party-risk-management-updated-operational-risk-management-guidelines
[^16]: Singpass Developer Docs — Myinfo FAQ and Data Display Guidelines (CPF balances, CPF contribution history, Notice of Assessment; pages dated 2026-02-09 and 2026-07-28; read through search extracts; accessed 2026-11-03). https://docs.developer.singpass.gov.sg/docs/products/singpass-myinfo/faq
[^17]: SGFinDex — About us (data contributors and participating financial institutions; accessed 2026-11-03; read through a search extract). https://www.sgfindex.gov.sg/about-us
[^18]: CEA — Estate agents: buying or selling (commission is not fixed and must be paid to the agency; 2025-08-18). https://www.cea.gov.sg/consumers/engaging-a-property-agent/buying-or-selling/
[^19]: PropertyGuru Group Ltd (SEC) — Form 20-F for the year ended 31 Dec 2023 (filed 2024-03-22; Wayback copy). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^20]: DBS — Home loans (My mortgage application status; accessed 2026-11-03). https://www.dbs.com.sg/personal/loans/home-loans/default.page
[^21]: Redbrick Mortgage Advisory — home page (self-reported volumes; read by a research agent; accessed 2026-11-03). https://www.redbrick.sg/
[^22]: EdgeProp — OrangeTee agents access real-time mortgage rates and home loan comparison tools through Redbrick tie-up (2026-05-01; read by a research agent). https://www.edgeprop.sg/property-news/orangetee-agents-access-real-time-mortgage-rates-home-loan-comparison-tools-redbrick-tie
[^23]: MoneySmart — Mortgage brokers versus banks (self-description; read by a research agent; accessed 2026-11-03); 99.co's statement is from its own pages as read by a research agent. https://www.moneysmart.sg/home-loan/mortgage-brokers-vs-bank-ms
[^24]: MoneyHero Group and SingSaver — SingSaver, Singapore's Leading Personal Finance Platform, Launches Home Loans Segment (company announcement, 2026-09-29). https://markets.ft.com/data/announce/detail?dockey=1330-9835993en-7CROR4IBSGG5JH297277J52RUB
