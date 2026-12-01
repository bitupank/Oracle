---
title: "What a Thai property portal may do with home loans: licences, advertising and data"
category: lending
slug: thailand-rules-for-a-lending-portal
order: 7
summary: "Where the Thai perimeter sits for a portal that adds loans: comparison, referral, brokerage, embedded lenders, insurance and own lending; advertising, PDPA, KYC and liability duties; past attempts; the lightest launch model."
tags: [thailand, lending portal, referral, comparison, licence, PDPA, DDproperty, PropertyGuru Finance]
countries: [TH]
asOf: 2026-11
confidence: low
---

## In one minute

- **The lender is the regulated party, not the portal.** The Bank of Thailand's ([BOT](/acronyms/bot-bank-of-thailand)) housing-loan rules and conduct rules bind banks and other licensed lenders.[^1][^2] No Thai statute or BOT notification specific to loan referral, loan comparison or loan brokerage was found in the sources read. That is a research gap, not proof that none exists; ask a Thai lawyer before launch.
- **Lending itself is licensed and tightly held.** A licensed peer-to-peer platform, for example, must be Thai-incorporated with at least THB 5 million of paid-up capital and at least 75% Thai voting shares.[^3] A portal lending its own money would need a financial-institution licence. Do not plan on it.
- **Referral fees are lawful but conditional.** A broker's commission is owed only if the contract concludes as a result of the broker's work (Civil and Commercial Code section 845).[^4]
- **Personal data and advertising bite first.** Consent is the default basis under the Personal Data Protection Act ([PDPA](/acronyms/pdpa-th)); a breach must be reported within 72 hours where feasible; processors are fined directly.[^5] A draft amendment to the Consumer Protection Act would extend advertising liability to platforms hosting the ad.[^6]
- **Others have tried the lighter models.** The BOT runs a free official comparison, CheckDi compares 429 products, DDproperty offers calculators, and PropertyGuru Finance closed on 13 February 2025.[^7][^8][^9][^10]
- **Lightest first step (Inference):** calculators and a dated comparison of lenders' own public product data, with links out to lenders. Add consented referral later.

## The perimeter by launch model

| Model | What the portal does | Licence found | Main duties |
|---|---|---|---|
| Calculators and information | Tools, guides, rule tables | None | Accuracy, dates, "not advice"; PDPA if it stores data |
| Comparison of public product data | Lists lenders' published rates, fees and terms | None specific found | Source and date every figure; no misleading headline; PDPA |
| Consented referral (lead-gen) | Passes the user's request to a lender | None specific found | Consent, purpose limits, vendor terms, fee only on conclusion[^4] |
| Brokerage or advice for a fee | Negotiates or recommends terms | No dedicated loan-broker licence found | Civil and Commercial Code brokerage rules; misleading-conduct risk[^4] |
| Embedded lender flow | Hosts a lender's application on the portal | Lender's licence; portal's status not settled | Lender's conduct and data duties flow down by contract (Inference)[^2] |
| Insurance (MRTA, fire) | Sells or refers cover | Insurance regulator licence for brokers or agents | Use licensed advisors, as CheckDi does[^8] |
| Own lending, P2P | Lends or matches lenders and borrowers | Required | Capital, Thai ownership and sandbox rules[^3] |

> **Check:** The "none found" entries mean the sources read named no licence. A Thai law firm should confirm each one for PropertyGuru's Thai entities.

## What the law says, model by model

### Information and comparison

Nothing stops a portal from publishing rates, fees and rules from public sources. The BOT's own comparison tool shows how: it compiles lender-supplied data, states that the BOT is only the compiler, and shows fees including VAT.[^7] CheckDi says it compiles 429 home-loan products from BOT public product data and compares the three-year average rate, loan limit and term.[^8] Both date their data.

### Referral and brokerage

Under section 845 a person who agrees to pay a broker's commission is liable only if the contract is concluded as a result, and for a conditional contract not until the condition is met; expenses are repaid only if agreed.[^4] A success-only referral fee fits that rule. Whether a portal that is paid by lenders must disclose it, and how, was not found in any Thai rule; the BOT's market-conduct notification requires lenders to run clear, undistorted sales processes and to control incentives that drive inappropriate selling, so expect lenders to ask for disclosure by contract (Inference).[^2]

### Embedded flow and outsourcing

A lender that lets a third party present or collect applications remains the regulated party under the BOT's market-conduct notification, which requires fair, complete and non-intrusive sales processes.[^2] The BOT's outsourcing rules were not read.

### Insurance

The Office of Insurance Commission (OIC, คปภ.) regulates insurers and insurance brokers. CheckDi lists OIC-licensed insurance advisors rather than selling cover itself.[^8] A bank cannot, according to practitioner sources, make loan-protection insurance (MRTA) a condition of approval, so a portal should present it as optional.[^11]

### Own lending

The BOT's housing-loan notification applies to institutions licensed under the Financial Institution Business Act B.E. 2551.[^1] Peer-to-peer platforms need a licence after a BOT sandbox period, must be Thai-incorporated with at least THB 5 million in paid-up capital and at least 75% Thai voting shares, lend only to individuals and cap retail lenders at THB 500,000 a year.[^3] These conditions are not designed for a foreign-owned portal.

## Advertising and disclosure

- **Rates.** The BOT's Responsible Lending notification of 31 January 2025 addresses taglines that push people to borrow more and requires minimum and maximum rates when an ad covers several credit products; its scope for mortgages was not confirmed.[^12]
- **Headline rates.** KBank's 1.99% needs a top income tier and the general rate is 4.99%; show the tier. See [consumer protection](/lending/thailand-consumer-protection-and-complaints).[^13]
- **Reservations.** A reservation made through a digital platform acting as an agent or intermediary must also comply with electronic-transactions law under the Consumer Protection Board's condominium notification.[^14]
- **Platforms.** A draft Consumer Protection Act amendment (consultation to 10 October 2026) would extend criminal liability to media owners, including platforms hosting ads. See [Thailand data, tax and online rules](/regulations/thailand-data-tax-and-online-rules).[^6]

## Personal data and credit data

- **PDPA.** In full force since 1 June 2022; consent is the default basis; breach notice to the regulator without delay and, where feasible, within 72 hours; no "adequate country" list, so every cross-border transfer needs a safeguard; administrative fines up to THB 1 million, 3 million or 5 million and criminal liability up to one year in prison.[^5] Loan details are personal financial data: collect the minimum, ask for explicit consent before passing it to a lender, and record it.
- **Processors.** The PDPC has fined processors directly, in one case six times the controller.[^5] A portal that hosts a lender's form is a processor or joint controller.
- **Credit reports.** A person has rights to inspect and dispute their NCB data under the Credit Information Business Act.[^15] Whether a portal can obtain credit data by a user's consent or must be a member was not researched. A safer design is for the user to obtain and read their own report.
- **Regulator site.** The PDPC's website could not be opened, so these points rest on a law-firm guide.

## KYC and anti-money-laundering

The lender does customer due diligence on the borrower. A secondary guide says real-estate brokers and developers are reporting entities under the Anti-Money Laundering Act and that the Anti-Money Laundering Office audits brokers; whether it applies to a loan-referral portal was not verified.[^16] E-KYC rules were not researched. A portal that only refers leads does not onboard borrowers (Inference).

## Liability

Liability can arise from misleading advertising, data breaches, broken referral promises and the lender's conduct if the portal speaks for it. Keep a clear line: the portal informs and refers, the lender decides and contracts. This is not legal advice.

## Past attempts and today's landscape

| Player | What it offers | Notes |
|---|---|---|
| Bank of Thailand, Financial Consumer Protection Center | Official free comparison of home-loan products | Compiles lender-supplied data[^7] |
| CheckDi | Private comparison of 429 home-loan products; OIC-licensed advisors listed | Built on BOT public product data[^8] |
| DDproperty (PropertyGuru) | Affordability, refinance, interest-only and rate-sensitivity calculators | Snapshot of 27 February 2026 shows no lender comparison or application flow[^9] |
| GHB | Home loans and its own property sites | Offers an extra 0.25 point off the year-1 rate for purchases made through a GHB property site[^17] |
| Developer and bank tie-ups | Sansiri with SCB: no instalments for up to 48 months; ttb developer-linked loans | Financing sits inside the developer's sales funnel[^18][^19] |
| PropertyGuru Finance | Singapore-led digital mortgage brokerage | Discontinued 13 February 2025 to focus on the marketplaces[^10] |

> **Check:** One DDproperty sensitivity-calculator extract showed a "Loan Amount (S$)" label on the Thai site. It was seen only in a search extract and not opened directly.

**Lessons (Inference).** In Thailand the loan is arranged inside the developer's and bank's flow, and portals have so far offered calculators, not applications. PropertyGuru's closure of its finance arm means any new loan product needs a clear reason to be part of the marketplace. See the [Thailand competitors page](/competitors/thailand-competitors) and [fintech and mortgages](/business/fintech-and-mortgages).

## Which model first (Inference)

1. **Calculators and rule tables** from this Oracle's data, with dates and sources.
2. **A comparison of lenders' public product data,** with each rate tagged by income tier, insurance condition and date, and links to the lender's own page and the BOT's comparison.
3. **Consented referral** to a small set of banks, success-only fee, with PDPA consent, a processor agreement and a visible disclosure of the fee.
4. **Avoid at first:** insurance sales, own lending, peer-to-peer, advice for a fee.

## Design implications

- **Inference:** Label every rate with lender, date, income tier and conditions; never show a headline rate alone.
- **Inference:** Put a plain disclosure of any referral fee next to the lender's offer.
- **Inference:** Ask for consent per lender, in Thai and English, before sending any financial detail.
- **Inference:** Keep loan data out of general marketing audiences.
- **Inference:** Add a "never pay a fee before approval" notice on every loan page.

## Key facts

| Fact | Detail |
|---|---|
| Broker commission | Owed only if the contract concludes (CCC section 845)[^4] |
| P2P licence | Thai-incorporated; THB 5 million paid-up; 75% Thai voting shares[^3] |
| PDPA breach notice | 72 hours where feasible[^5] |
| PropertyGuru Finance | Closed 13 February 2025[^10] |
| DDproperty loan tools | Calculators only in February 2026[^9] |

## What most people miss

1. **Nobody found a loan-broker licence,** which is why the lender's rules, PDPA and advertising law set the real limits.
2. **The official comparison already exists** and is free.[^7]
3. **A foreign-owned portal cannot lend through the licensed peer-to-peer route** because of the 75% Thai voting rule.[^3]
4. **PDPA exposure reaches vendors,** so a loan form hosted for a lender carries liability.[^5]
5. **Developers own the financing moment** in new sales.[^18]

## Questions this page answers

- Do I need a licence to compare home loans on a website in Thailand?
- Can a property portal earn a referral fee from a Thai bank?
- What does the PDPA require when a portal shares a user's loan details with a bank?
- Can a portal sell MRTA or fire insurance with a home loan?
- What happened to PropertyGuru Finance?
- Does DDproperty offer home loans?
- Which launch model is lightest for a loan product in Thailand?

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

[^1]: Bank of Thailand — Notification No. FPG. 1/2563 on residential mortgage loans (2020-01-20), unofficial English translation. https://www.bot.or.th/content/dam/bot/fipcs/documents/FPG/2563/EngPDF/25630013.pdf
[^2]: Bank of Thailand — Notification SorKorSor 1/2561 on market conduct (2018-01-30), text via LawPlayer. https://lawplayer.com/th/act/pythainlp_10405a53016fef99
[^3]: Tilleke & Gibbins — Fintech insights: P2P lending in Thailand (2024-10-07). https://www.tilleke.com/insights/fintech-insights-p2p-lending-in-thailand/
[^4]: Nitidhammalai Institute (Civil and Commercial Code, Title 16 Brokerage, sections 845 to 849). https://www.drthawip.com/civilandcommercialcode/124
[^5]: Louis Group Law — Thailand PDPA compliance guide 2026 (2026-11-02). https://www.louisgrouplaw.com/en/insight/thailand-pdpa-compliance-guide/
[^6]: Tilleke & Gibbins — Thai consumer protection overhaul to address digital commerce and influencer marketing (2026-09-17). https://www.tilleke.com/insights/thai-consumer-protection-overhaul-to-address-digital-commerce-and-influencer-marketing/
[^7]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^8]: CheckDi — Home-loan comparison page (search extract crawled 2026-10-24). https://checkdi.com/th/home-loan/main?lg=en
[^9]: DDproperty (PropertyGuru Group) — Thailand mortgage calculators and home loan tools, Wayback snapshot of 2026-02-27. https://web.archive.org/web/20260227030843/https://www.ddproperty.com/en/property-mortgages-calculator
[^10]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
[^11]: newbaan (บ้านใหม่) — MRTA guide (2026-08-26), practitioner blog. https://newbaan.com/blog/mrta-guide-th/
[^12]: Tilleke & Gibbins — Bank of Thailand implements new responsible lending regulations (2025-02-24). https://www.tilleke.com/insights/bank-of-thailand-implements-new-responsible-lending-regulations/
[^13]: Kasikornbank — Home loan page, Wayback snapshot of 2026-10-20. https://web.archive.org/web/20261020151645/https://www.kasikornbank.com/th/personal/loan/homeloan/pages/home.aspx
[^14]: Tilleke & Gibbins — Thailand specifies form of reservation contract for sale of condo units (2024-10-15). https://www.tilleke.com/insights/thailand-specifies-form-of-reservation-contract-for-sale-of-condo-units/
[^15]: LawPlayer (Office of the Council of State text) — Credit Information Business Act B.E. 2545, chapter 4 (2002). https://lawplayer.com/th/act/ocs-%E0%B8%810112-1B-0001/section/chapter-4
[^16]: JusLaws — Anti-money laundering Thailand 2026 compliance guide (2026), secondary source. https://www.juslaws.com/articles/anti-money-laundering-thailand-2026-compliance-guide
[^17]: Government Housing Bank — Home loan 2026, Wayback snapshot of 2026-10-20. https://web.archive.org/web/20261020184234/https://www.ghbank.co.th/product-detail/home-loan-2569-q1
[^18]: The Nation Thailand — Promotion war heats up: Thai developers race to clear stock (2026-05-20). https://www.nationthailand.com/business/property/40066475
[^19]: TMBThanachart Bank (ttb) — New home and pre-owned home loan, search extract crawled 2026-10-26. https://www.ttbbank.com/en/personal/loans/home-loan/home-loan
