---
title: "Data model and integrations for a loan tool: entities, bureaus, digital ID, rate feeds and price data"
category: lending
slug: kit-data-and-integrations
order: 2
summary: "The 12-entity data model, what each country's credit bureaus, digital IDs, rate feeds and price data can and cannot give a non-lender, e-KYC limits, API patterns, security and retention principles, and the gaps."
tags: [design kit, data model, credit bureau, digital identity, rate feed, API, e-KYC, data protection, integrations]
countries: [ALL]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- **Twelve entities carry the whole tool:** borrower, household, income, debt, property, loan, offer, application, document, milestone, event and consent. A signed calculation snapshot (inputs, rules version, outputs) is the unit of record.
- **A portal cannot pull credit data in any of the five markets.** Bureau access belongs to lenders and the individual. The portal's route is "consumer pulls, consumer shares", and in Malaysia the credit register says a person cannot authorise someone else to get their report.[^1][^2]
- **Digital ID proves who someone is, not what they earn.** Only Singapore's MyInfo supplies income proxies (a tax assessment and pension contribution history). No scheme in any market supplies current salary, bonus, cash flow or debts.
- **Rate data is best in Malaysia.** Bank Negara's open API returned a per-bank base rate, base lending rate and indicative effective lending rate on 3 November 2026, with no key.[^3] Vietnam has no standard published mortgage rate table.
- **Price data is uneven.** Singapore publishes HDB resale prices free and sells private-market data; Vietnam has no central transaction registry in the sources read; statutory land values in Thailand and Vietnam are tax references, not market prices.
- **Keep e-KYC out of the first release.** Lender e-KYC rules sit on the lender, and no source read says a portal may verify identity on a lender's behalf.

## The data model

| Entity | What it holds | Key fields | Created by | Sensitivity |
|---|---|---|---|---|
| Borrower | A person's profile for lending | `borrowerId`, `ageBand` or `dob`, `residency`, `employmentType`, `locale`, `contactChannel` | User | High |
| Household | Borrowers who buy together | `householdId`, `borrowerIds[]`, `dependants` | User | High |
| Income | One income stream | `incomeId`, `borrowerId`, `type` (fixed, variable, rental, self-employed), `monthlyAmount`, `currency`, `evidence` (declared, document, verified), `asOf` | User, later a verified source | Very high |
| Debt | One monthly commitment | `debtId`, `type`, `monthlyPayment`, `balance`, `lender`, `source` | User | Very high |
| Property | The home | `propertyId`, `listingId`, `country`, `type`, `tenure`, `price`, `valuation`, `completionDate` | Listing data | Medium |
| Loan | A planned or actual loan | `loanId`, `amount`, `tenureYears`, `purpose`, `scenario`, `structure`, `productId` | User, calculator | High |
| Offer | A product or quote | `offerId`, `lenderId`, `productId`, `phases[]`, `lockInYears`, `fees[]`, `indicative`, `asOf`, `sourceUrl`, `validUntil` | Feed or lender | Medium |
| Application | A submission to a lender | `applicationId`, `lenderId`, `caseRef`, `status`, `submittedAt`, `consentId` | Portal, lender | High |
| Document | One evidence item | `docId`, `type`, `status`, `issuedOn`, `expiresOn`, `storage` (none, device, vault), `hash` | User | Very high |
| Milestone | A stage with an owner | `stageId`, `phase`, `ownerRole`, `status`, `dueDate`, `reportedBy` ([tracker design](/lending/kit-tracker-design)) | Portal, lender | Medium |
| Event | Append-only log | `eventId`, `entity`, `type`, `actor`, `payload`, `rulesVersion`, `createdAt` | System | Medium |
| Consent | A grant of data use | `consentId`, `purpose`, `recipient`, `fields[]`, `noticeVersion`, `grantedAt`, `expiresAt`, `withdrawnAt` | User | High |

**Relationships.** A household has one or more borrowers. A borrower has incomes and debts. A household has loan plans; a loan plan has offers; an offer becomes an application only through a consent; an application has milestones and documents. Every change writes an event, and every disclosure to a third party points at a consent.

**The calculation snapshot.** Store `inputs`, `rulesVersion`, `outputs`, `limitedBy` and a hash. This lets support explain "why this number" later and is the main audit control ([requirements CA-F2](/lending/kit-design-brief)).

## Credit bureaus: who can see what

| Country | Bureau and law | Can a non-lender query it? | How a consumer gets their report | Evidence |
|---|---|---|---|---|
| Singapore | Credit Bureau (Singapore) Pte Ltd, licensed under the Credit Bureau Act 2016 | No. Full access is for "approved members" such as banks and finance companies; disclosure to others needs the person's written consent | Through the bureau's website with Singpass; fee reported by secondary sources, not verified | Statute title and MAS directory by search snippet; bureau site blocks automated access |
| Malaysia | CCRIS, run by Bank Negara, plus 10 licensed credit reporting agencies under the Credit Reporting Agencies Act 2010; three may query CCRIS | Not directly. Agencies query CCRIS with the borrower's consent and BNM approval; a person cannot authorise a third party to fetch their CCRIS report[^1][^2][^4] | eCCRIS online (free) or a kiosk at an AKPK office | Opened (BNM, Ministry of Finance) |
| Thailand | National Credit Bureau, sole bureau, under the Credit Information Business Act B.E. 2545 | Members are financial institutions; non-bank lenders can join; general non-lenders are not shown as recipients | A free summary through the government "ทางรัฐ" app; a full report at a counter or by post, or by app for THB 150 (THB 200 with a score in the GSB MyMo app). Two free checks a year were approved by the Credit Information Protection Committee and disclosed by the Bank of Thailand governor on 29 Oct 2026, with rules due in December 2026 and none in force on 24 Nov[^5][^38][^39] | NCB pages via Wayback |
| Vietnam | CIC (State Bank) and PCB (private); Circular 15/2023/TT-NHNN and Decree 58/2021/ND-CP | The decree lists participating organisations, the borrower and other credit-information companies as recipients; non-lenders are not listed | CIC website or app, free online check; PCB has its own app[^6] | Moderate; CIC pages blocked |
| Indonesia | SLIK (OJK) with the iDebku service; private bureaus PEFINDO Biro Kredit (IDScore) and Credit Bureau Indonesia | The debtor service is for the individual. IDScore describes its products as usable by "non-financial institutions" (a vendor claim) | iDebku, free, with a KTP photo and a selfie | Weak to moderate; OJK site unreachable to automated checks |

> **Insight:** Indonesia is the only market where a private bureau says non-financial institutions can use its products. That claim is worth a conversation, but it is a vendor statement, not a regulator's.

> **Check:** Fees and turnaround for consumer reports in Singapore, Malaysia (private agencies), Thailand and Vietnam were not verified from official pages. See each country's market page: [Singapore](/lending/singapore-mortgage-market-and-lenders), [Thailand](/lending/thailand-mortgage-market-and-lenders), [Indonesia](/lending/indonesia-mortgage-market-and-lenders).

**Design stance (Inference):** do not pull. Explain what the bureau holds, link to the consumer's own report channel, and, where the user has the report, let them read it into a pre-check without storing the file. The lender will pull its own copy. A pre-check must say "not a credit check".

## Digital identity and income verification

| Country | Scheme | Can supply | Cannot supply | Who can integrate | Evidence |
|---|---|---|---|---|---|
| Singapore | Singpass MyInfo | Identity particulars; income-tax Notice of Assessment; pension (CPF) balances and about 15 months of contributions; a private-property ownership flag[^7] | Current salary, bonus, cash flow, debts | A Singapore-registered, Corppass-linked entity that justifies each field and offers a non-Singpass alternative[^8] | Opened |
| Singapore | SGFinDex | Bank balances, cards and loans from participating banks, insurers' data, CPF and HDB loan data | Anything outside connected institutions | Government, banks and insurers; a general non-bank route was not confirmed | Official site is script-rendered; detail from research notes[^35] |
| Malaysia | MyDigital ID | Real-time identity check against the national registry; face match | Any income or financial data | Government utility; banks and e-wallets integrate by agreement[^9] | Core opened |
| Malaysia | EPF statement; tax records | Contribution history; employer pay summary (EA form); filed returns as downloads for the individual[^10] | A real-time feed to third parties | Individual self-service only; no public non-lender API found | Opened |
| Thailand | ThaID (DOPA) | Identity and face match against the population database; a login for government e-services[^11] | Income or financial data | Mainly government services; private onboarding criteria not found | Opened |
| Thailand | NDID platform | A rail that relays identity proofing and, with consent, data held by members, such as bank statements[^12] | Data it does not hold; it stores none | Regulated members; how a non-financial relying party such as a portal could join is not published | Architecture opened; gap on onboarding |
| Vietnam | VNeID | Identity data; level 2 adds more and can relay social-insurance contribution history; used for banks' biometric checks | Salary, payroll, cash flow | Run by the Ministry of Public Security; wider private access is not documented | Secondary sources |
| Vietnam | VssID and tax code | Social-insurance contribution timeline and employer name for the individual[^13] | Actual salary | Individual self-service | Opened (Wayback) |
| Indonesia | Dukcapil NIK and face match; IKD digital ID | Real-time check of the national ID number and face against the population database | Income or financial data | Institutions with a cooperation agreement: banks and rural banks signed such agreements in March 2025;[^14] whether a portal could is not disclosed | Opened; scope not disclosed |
| Indonesia | Tax (Coretax) and employment insurance | Individual tax-return login; contribution history in the BPJS app | Third-party data sharing | Individual self-service only | Partly snippet |

> **Not disclosed:** The eligibility process for a non-financial company to join NDID in Thailand, to sign a Dukcapil agreement in Indonesia, or to connect to VNeID in Vietnam is not published in the pages read.

**What this means for income evidence (Inference):** in MVP, income is declared. For a verified path, use Singpass MyInfo in Singapore; elsewhere use document upload or a lender-run check. Never claim "verified income" from a digital ID alone.

## Rate feeds and lender APIs

| Country | Official benchmark data | Lender rate data | API or portal | Home-loan offer or status API found? |
|---|---|---|---|---|
| Singapore | SORA, published daily by the central bank[^15] | No official comparison found | The central bank's API catalogue lists a domestic interest-rate API; specifications need a login | DBS's developer site lists a mortgage-loan API dated October 2017; its current status is unconfirmed[^16] |
| Malaysia | OPR and, per bank, the base rate, base lending rate and indicative effective lending rate[^3][^17] | Product disclosure sheets by lender | Bank Negara Open API, no key; requires an `Accept` header | None found |
| Thailand | Policy rate; bank-by-bank prime rates by day (read by search extract); a free official home-loan comparison[^18] | Lender pages | Central bank API portal, registration needed; it lists a financial-product comparison category[^19] | None found at the three banks checked |
| Vietnam | State Bank policy rates (portal not opened) | Promotional programme rates on bank sites; standard rates not listed[^20] | None found | None found |
| Indonesia | BI-Rate, live table[^21]; banks must publish a prime lending rate under OJK Regulation 13/2024 (read by search extract) | Bank pages | Central bank data API unreachable in checks | An unresolved sign of a "loan application" API tile at one bank |

**Malaysia's feed in practice.** A GET on the base-rate endpoint returned one row per bank with `base_rate`, `base_lending_rate` and `indicative_eff_lending_rate`, and the OPR endpoint returned 2.75% effective 3 September 2026.[^3][^22] Queried again on 24 November 2026, the OPR endpoint still returned that 3 September record, although Bank Negara had held the rate again on 5 November.[^22][^36] A feed can lag the decision, so a tool should show the date it last read the feed. A third-party wrapper describes the effective rate as the indicative rate for a standard housing loan.

> **Check:** Confirm with Bank Negara what the indicative effective lending rate represents before showing it as "your rate". It is a bank-level reference, not an offer.

**Rate product sheet (Illustrative).** Whatever the source, normalise to one shape, as the calculators' data files do:

```json
{
  "productId": "sg-bank-fixed-2y",
  "lenderId": "lender-123",
  "structure": "hybrid",
  "phases": [
    { "years": 2, "rateType": "fixed", "rate": 0.026 },
    { "years": null, "rateType": "floating", "benchmark": "sora-3m", "spread": 0.0055 }
  ],
  "lockInYears": 2,
  "fees": ["legal subsidy"],
  "indicative": true,
  "asOf": "2026-11-03",
  "sourceUrl": "https://example-lender.test/home-loan",
  "approvedBy": "reviewer-7",
  "expiresAt": "2026-11-10"
}
```

**Ingestion pipeline:** fetch or receive, parse, validate (ratios between 0 and 1, benchmark exists, date present), diff against the last version, human approval for any change above a threshold, publish, then hide when `expiresAt` passes.

## Property valuation and price data

| Country | Source | What it is | Access terms | Caveat |
|---|---|---|---|---|
| Singapore | HDB resale flat prices on data.gov.sg[^23] | Free open transaction dataset by town, flat type and block | Open data licence; free use | Public housing only |
| Singapore | URA REALIS[^24] | Private and commercial transactions, supply and indices | Paid subscription | Not free for bulk use |
| Singapore | SRX and 99.co valuation tool | A model-based estimate for HDB, condo and landed homes | Commercial | Excludes unit condition |
| Malaysia | NAPIC, run by the valuation department[^25] | Open sales data, time series, price indices and an affordability calculator | Public site | Licence terms for reuse not confirmed |
| Malaysia | Brickz.my | A PropertyGuru group transaction-price site | Not researched | Not disclosed here |
| Thailand | REIC, run by the Government Housing Bank[^26] | Market indices and reports | Public site | Reuse terms not reviewed |
| Thailand | Treasury appraisal price[^27] | A statutory land and building value, looked up by title number | Public lookup | A tax basis, lower than market price |
| Vietnam | Land price tables (bảng giá đất) | A statutory reference set by provinces | Public | Not transaction prices; no central transaction registry found |
| Indonesia | Bank Indonesia residential property survey[^28] | Quarterly primary-market price survey with data series | Free | Primary market only |
| Indonesia | BPN land value zones | Land-parcel maps and value zones | Public platform | Blocked to automated checks |

> **Caution:** A valuation lowers or caps a loan, and an appraised value can come in below the price in Thailand. A pre-check that uses list price should say that the lender's valuation decides. Statutory land values are not valuations.

## Government housing data and schemes

| Country | What exists | Machine-readable? | Note |
|---|---|---|---|
| Singapore | HDB and CPF housing datasets on data.gov.sg (read by search extract) | Yes | Grant counts, not eligibility logic |
| Malaysia | Housing credit guarantee scheme page for first-time buyers, including people without payslips[^29]; affordable-home scheme pages | No | Show as a prompt, link out |
| Thailand | State housing bank policy loans | No | Category-level confirmation only |
| Vietnam | Social-housing credit package ([Vietnam lenders](/lending/vietnam-mortgage-market-and-lenders)) | No | Press reports describe slow take-up; confirm before showing it as live financing |
| Indonesia | Subsidised KPR now runs through the Tapera Mobile app; the SiKasep app was retired in April 2026[^30] | App only | Reference the new app name |

## e-KYC and data-protection limits

| Country | e-KYC instrument for lenders | May a lender rely on a third party? | Is financial data a special category? |
|---|---|---|---|
| Singapore | Central bank AML/CFT notice for banks (last revised 30 June 2025) with a "reliance on third parties" paragraph; text not read | Provided for, with the bank liable (**Inference**; paragraph not read) | No special category in the privacy law; bank-customer information is protected by the Banking Act[^31] |
| Malaysia | Bank Negara e-KYC policy document, in force from 15 April 2024[^32] | Likely under the outsourcing policy (**Inference**; not opened) | Not named as sensitive in the privacy act (secondary source) |
| Thailand | Central bank KYC notification plus the digital-ID framework centred on NDID | Structured through licensed digital-ID intermediaries | Not on the sensitive list (secondary source) |
| Vietnam | State Bank Circular 17/2024/TT-NHNN on biometric checks for accounts | Government channel; portal reliance not addressed | The 2025 personal data law defers its sensitive list to a decree; whether loan data stays listed is unconfirmed |
| Indonesia | OJK rules allow non-face-to-face verification with Dukcapil data (instrument not verified) | Not disclosed | Yes: personal financial data is named a "specific" category, with heightened duties[^33] |

Vietnam's data law took effect on 1 January 2026 and replaced the earlier decree; see the [cross-border comparison](/regulations/cross-border-data-protection-compared) and the Vietnamese decree guidance.[^34] No country was found with a rule that expressly allows or bars a lender relying on a property portal for identity checks.

> **Caution:** This table is a research summary for design, not legal advice. Several rows rest on secondary sources or pages that could not be opened. Confirm each with counsel.

## Lender hand-off: API and payload patterns

| Endpoint or event | Purpose | Notes |
|---|---|---|
| `POST /v1/leads` | Send a consented lead | Signed body, `idempotencyKey`, `consentId`, `noticeVersion` |
| `POST /v1/leads/{id}/withdraw` | Pass on a withdrawal | Lender must stop use and confirm |
| Webhook `lead.accepted` | Lender confirms receipt | Updates the receipt on screen |
| Webhook `lead.contacted` | First contact made | Feeds time-to-first-response |
| Webhook `application.status_changed` | Stage change | Mapped to the stage list |
| `GET /v1/leads/{id}/status` | Pull a status | For lenders without webhooks |

**Lead payload (Illustrative).** It carries only the fields the user consented to, bands instead of exact figures where possible, and no documents:

```json
{
  "leadId": "ld_7c21",
  "consentId": "c_91f3",
  "noticeVersion": "2026-11-v3",
  "lenderId": "lender-123",
  "borrower": {
    "ageBand": "30-34",
    "residency": "citizen",
    "employmentType": "salaried",
    "contact": { "name": "{given by user}", "phone": "{given by user}", "preferredChannel": "phone" }
  },
  "household": { "borrowers": 2, "monthlyIncomeBand": "8000-10000" },
  "loan": { "price": 800000, "amount": 600000, "tenureYears": 25, "scenario": "first-time-buyer" },
  "result": { "limitedBy": "loan-to-value", "rulesVersion": "SG-2026-11-02", "snapshotHash": "sha256:{hash}" },
  "createdAt": "2026-11-03T09:12:00+08:00"
}
```

Security for the channel: message signing with a shared secret, retries with back-off, replay protection, an allow-list of lender IP ranges where agreed, and no personal data in URLs or logs.

## Security and retention principles

1. **Minimise.** Collect the fewest fields that give a useful number. Use ranges and bands in analytics and hand-offs.
2. **Compute on the device first.** Send inputs to the server only for a saved plan or a consented hand-off.
3. **Separate identity from calculation.** Store the person's contact details apart from calculation snapshots; link by a random identifier.
4. **Encrypt income, debt and document fields** at rest with field-level keys; never put them in analytics events or support tickets.
5. **Consent-bound sharing.** Every disclosure carries a `consentId`; deletion of a consent triggers deletion or a request to the recipient.
6. **Retention.** Delete abandoned drafts after a stated period, keep calculation snapshots for the audit period required by the lender contract, and expire shares. The periods are a policy decision to confirm per country.
7. **Documents.** Default to no storage. If a vault is built later, treat it as the highest-risk system in the product.
8. **Vendors.** Put breach-notice and security duties in every vendor contract; build the incident process to the shortest breach clock across the five countries ([cross-border data protection](/regulations/cross-border-data-protection-compared)).
9. **Data location.** Keep a transfer file per country; a single regional store may be challenged in Vietnam.
10. **Access.** Role-based access with a log of every non-borrower view ([tracker visibility](/lending/kit-tracker-design)).

## Gaps stated plainly

- **Bureaus:** no portal access route was found in any market; consumer fees and turnaround are unverified except where stated.
- **Offers:** no public home-loan quote, pre-approval or status API was found for any market; DBS's 2017 listing is unconfirmed.
- **Singapore:** the text of the central bank's reliance paragraph was not read; bank valuation panels were not researched.
- **Malaysia:** the outsourcing policy was not opened; Brickz.my was not researched.
- **Thailand:** the NDID route for a non-financial party and the valuers' associations are not documented.
- **Vietnam:** no standard rate table; no central price registry found; the sensitive-data list under the new law is unconfirmed.
- **Indonesia:** the regulator's site was unreachable to automated checks, so the prime-lending-rate mandate rests on a search extract; the regulator of appraisal firms is unverified.

## Recommendations

- **Inference:** Ship the data model with `consent`, `event` and `calculationSnapshot` first; they are the audit spine.
- **Inference:** Use Bank Negara's open API as the first live rate feed in Malaysia, labelled Indicative, and ingest lender pages elsewhere with a human approval step.
- **Inference:** Treat Singpass MyInfo as the only verified-income route in the MVP, behind an optional button.
- **Inference:** Do not build bureau or e-KYC integrations until a lender partner defines the contract and the data flow.
- **Inference:** Keep an official-links register (stamp-duty portals, scheme apps) with an owner and a review date.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| Malaysia open API | Per-bank base rate, base lending rate and indicative effective lending rate; OPR 2.75%, but the endpoint still showed its 3 Sep 2026 record on 24 Nov, after the 5 Nov hold[^3][^22][^36] |
| Malaysian credit register | Report only to the person it concerns; a third party cannot be authorised[^2] |
| Singpass MyInfo | Notice of Assessment and pension contributions; no current salary[^7] |
| Thai bureau | National Credit Bureau, free summary via a government app; two free full-report checks a year approved (disclosed 29 Oct 2026) but not yet in force[^5][^39] |
| Indonesia personal financial data | A "specific" category under the PDP Law[^33] |
| Indonesia BI-Rate | 6.00% since 18 November 2026 (5.75% from 18 June)[^21][^37] |
| Indonesian subsidised KPR app | Tapera Mobile replaced SiKasep in April 2026[^30] |

## What most people miss

- **No market gives a portal a direct credit-data route.** The workable pattern is user-pulled and user-shared.
- **A live, keyless rate feed already exists in Malaysia.** It is per bank and indicative, which suits an "Indicative" table.
- **Malaysia's open-finance rule is final, but late.** Bank Negara's policy document of 17 November 2026 makes the largest banks share customer data on request only from 1 January 2028, and the data consumers it names are licensed financial institutions, so a portal would need a bank partner.[^40]
- **Digital ID is not income proof.** Even Singpass supplies tax assessment and pension history, not current pay.
- **Statutory land values are not prices.** Thai appraisal prices and Vietnamese land tables are tax tools, and an appraisal can come in below the price.
- **Platforms move.** Malaysia's stamp-duty portal, Indonesia's subsidy app and Vietnam's data law all changed between 2025 and 2026.

## Questions this page answers

- What data does a mortgage tool need to store?
- Can a property portal access credit bureau data in Singapore, Malaysia, Thailand, Vietnam or Indonesia?
- How can a borrower get their own credit report in each country?
- What can Singpass MyInfo, MyDigital ID, ThaID, VNeID and Dukcapil supply for income verification?
- Where can a loan tool get mortgage rate data?
- Is there a mortgage rate API in Malaysia?
- Where can a portal get property valuation and transaction price data?
- Can a portal do e-KYC for a lender?
- How should a portal send a lead to a lender securely?
- How long should loan data be kept?

[^1]: Bank Negara Malaysia — CCRIS report page (accessed 2026-11-03). https://www.bnm.gov.my/ccris
[^2]: Bank Negara Malaysia — FAQ on CCRIS (accessed 2026-11-03). https://www.bnm.gov.my/faq/ccris
[^3]: Bank Negara Malaysia — Open API, base-rate endpoint (queried 2026-11-03 with the header Accept: application/vnd.BNM.API.v1+json). https://api.bnm.gov.my/public/base-rate
[^4]: Ministry of Finance Malaysia — Registered credit reporting agencies (accessed 2026-11-03). https://ppapk.treasury.gov.my/index.php/en/registered-credit-reporting-agencies
[^5]: National Credit Bureau Thailand — Free summary credit-bureau check through the "ทางรัฐ" app (Wayback snapshot 2024-12-05). https://web.archive.org/web/20241205001006/https://www.ncb.co.th/check-your-credit-bureau/_menu_credit_free_summery/
[^6]: PCB Vietnam — About PCB (accessed 2026-11-03). https://www.pcb.vn/en/about-pcb/
[^7]: Singapore Government Developer Portal — Singpass MyInfo (accessed 2026-11-03). https://docs.developer.singpass.gov.sg/docs/products/singpass-myinfo
[^8]: Singapore Government Developer Portal — Prerequisites for onboarding (accessed 2026-11-03). https://docs.developer.singpass.gov.sg/docs/getting-started/pre-requisites-for-onboarding
[^9]: MyDigital ID — National digital identity (accessed 2026-11-03). https://www.digital-id.my/
[^10]: Inland Revenue Board of Malaysia — Reporting income, individuals (updated 2026-05-25; accessed 2026-11-03). https://www.hasil.gov.my/en/individu/lapor-pendapatan/
[^11]: Department of Provincial Administration (Thailand) — ThaID application (accessed 2026-11-03). https://bora.dopa.go.th/app-thaid/
[^12]: NDID — Platform introduction (accessed 2026-11-03). https://ndidplatform.github.io/docs/introduction
[^13]: Vietnam Social Security — Home page (Wayback snapshot 2026-10-07). https://web.archive.org/web/20261007162353/https://baohiemxahoi.gov.vn/Pages/default.aspx
[^14]: ANTARA — Dukcapil: Pemanfaatan IKD faktor penting dukung layanan perbankan (2025-03-08). https://www.antaranews.com/berita/4697201/dukcapil-pemanfaatan-ikd-faktor-penting-dukung-layanan-perbankan
[^15]: Monetary Authority of Singapore — Domestic interest rates (SORA) statistics (accessed 2026-11-03). https://eservices.mas.gov.sg/statistics/dir/
[^16]: DBS Bank — DBS Developers (accessed 2026-11-03; the mortgage-loan API listing was read through a search extract, not rendered). https://www.dbs.com/dbsdevelopers/index.html
[^17]: Bank Negara Malaysia — Open API developer portal (Wayback snapshot 2026-07-15). https://apikijangportal.bnm.gov.my/
[^18]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (accessed 2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^19]: Bank of Thailand — API portal (accessed 2026-11-03). https://portal.api.bot.or.th/
[^20]: Vietcombank — Nhà Mới An Cư home-loan programme (2026-10-15). https://www.vietcombank.com.vn/vi-VN/KHCN/Truy-cap-nhanh/Tin-noi-bat/Articles/2026/10/15/Nha-moi-an-cu
[^21]: Bank Indonesia — BI-Rate (accessed 2026-11-03). https://www.bi.go.id/id/statistik/indikator/bi-rate.aspx
[^22]: Bank Negara Malaysia — Open API, OPR endpoint (queried 2026-11-03 and again 2026-11-24). https://api.bnm.gov.my/public/opr
[^23]: data.gov.sg — HDB resale flat prices (accessed 2026-11-03). https://data.gov.sg/datasets/d_8b84c4ee58e3cfc0ece0d773c8ca6abc/view
[^24]: Urban Redevelopment Authority — Property data and REALIS (accessed 2026-11-03). https://www.ura.gov.sg/property-data/
[^25]: NAPIC, Valuation and Property Services Department Malaysia (accessed 2026-11-03). https://napic.jpph.gov.my/
[^26]: Real Estate Information Center, Thailand (accessed 2026-11-03). https://www.reic.or.th/
[^27]: Treasury Department of Thailand — Official appraisal price lookup (accessed 2026-11-03). https://assessprice.treasury.go.th/
[^28]: Bank Indonesia — Residential Property Price Survey, Q2 2026 (accessed 2026-11-03). https://www.bi.go.id/en/publikasi/laporan/Pages/SHPR_Tw_II_2026.aspx
[^29]: Ministry of Finance Malaysia — Skim Jaminan Kredit Perumahan (SJKP) (updated 2026-10-11; accessed 2026-11-03). https://manfaat.mof.gov.my/bantuan/SJKP-001
[^30]: Kompas.com — SiKasep resmi migrasi ke Tapera Mobile (2026-04-14). https://www.kompas.com/properti/read/2026/04/14/152907121/sikasep-resmi-migrasi-ke-tapera-mobile
[^31]: Singapore Statutes Online (via laws.sg) — Banking Act 1970, section 47: Privacy of customer information (accessed 2026-11-03). https://laws.sg/legislation/banking-act-1970/section-47
[^32]: Bank Negara Malaysia — Policy document on electronic know-your-customer (e-KYC) (accessed 2026-11-03). https://www.bnm.gov.my/-/pd-ekyc-en
[^33]: BD Emerson — Indonesia PDP Law: compliance with Law No. 27 of 2022 (accessed 2026-11-03). https://scanner.bdemerson.com/privacy-services/indonesia-pdp-law/
[^34]: Tilleke & Gibbins — New Decree Provides Guidance for Vietnam's PDPL (2026-01-05). https://www.tilleke.com/insights/new-decree-provides-guidance-for-vietnams-personal-data-protection-law/
[^35]: SGFinDex — Singapore Financial Data Exchange, official site (script-rendered; accessed 2026-11-03). https://www.sgfindex.gov.sg/
[^36]: Bank Negara Malaysia — Monetary Policy Statement, 5 November 2026 (2026-11-05). https://www.bnm.gov.my/-/monetary-policy-statement-05112026
[^37]: Bank Indonesia — BI-Rate Raised 25 bps to 6.00% Strengthening Stability, Supporting Economic Growth, press release 28/254/DKom (2026-11-18). https://www.bi.go.id/en/publikasi/ruang-media/news-release/Pages/sp_2825426.aspx
[^38]: Government Savings Bank (Thailand) — Credit-report and credit-score checking service, MyMo app, THB 150 and THB 200 (read 2026-11-24). https://www.gsb.or.th/online_service/ncb/
[^39]: Money & Banking Magazine — The Bank of Thailand offers free NCB credit checks twice a year, reducing the burden on retail borrowers (2026-10-29). https://en.moneyandbanking.co.th/2026/282822/
[^40]: Bank Negara Malaysia — Policy Document on Open Finance, BNM/RH/PD 028-145 (2026-11-17). https://www.bnm.gov.my/-/pd-openfinance
