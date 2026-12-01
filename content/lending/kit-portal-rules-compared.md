---
title: "Portal rules compared: what a property portal may do with home loans, country by country"
category: lending
slug: kit-portal-rules-compared
order: 5.5
summary: "What a property portal may do with home loans in each country, model by model: licences, advertising, consent, fees, past attempts and the lightest first release. A research comparison, not legal advice."
tags: [design kit, portal rules, regulation, licensing, advertising, consent, referral, comparison, launch model, compliance]
countries: [ALL]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- **In every country the lender is the regulated party, not the portal.** The limits on how much a person may borrow, how a loan is priced and how the contract is signed bind banks and licensed lenders. A portal meets those rules through its contracts with lenders. Each country page reads the law the same way.
- **No licence written for showing, comparing or referring home loans was found in Singapore, Malaysia, Thailand or Vietnam.** Singapore's regulator says the financial advisers law targets products with an investment element, and loans have none.[^sg-faa] Malaysia's new consumer-credit law licenses other kinds of credit business but does not name comparison or referral.[^my-skp] Indonesia is the one place where comparing may need a registration: Cermati's operator says it is registered with the financial regulator as a "financial product information aggregator".[^id-cermati] Each page marks "none found" as a research gap, so local counsel must confirm.
- **Malaysia is the one country whose rules name the portal's role.** A portal that markets a bank's loans for that bank is the bank's "intermediary" (the page's inference from the definition), and the bank must make sure intermediaries use only bank-approved advertisements that carry the intermediary's registered name and the bank it represents.[^my-bnm-pd]
- **The rules that bite first are advertising, personal data and the lender's contract.** A rate table is advertising. A referral is a disclosure of personal data. A status feed back from the bank needs the customer's permission.
- **Lending itself is not a launch option anywhere.** Thailand's licensed peer-to-peer route needs at least 75% Thai voting shares.[^th-p2p] Vietnam's peer-to-peer rules are a sandbox that cannot carry a mortgage.[^vn-sandbox] Malaysia needs a bank or credit licence,[^my-skp] and the Singapore and Indonesia pages treat own lending as out of scope or not advised as a first step.
- **The group has been here before.** PropertyGuru Finance arranged more than S$6 billion of Singapore loans and still closed on 13 February 2025.[^pg-20f][^pg-memo] PropertyGuru Malaysia's bureau-linked pre-approval was redirected to a calculator page by January 2023,[^my-pg-redirect] Batdongsan's Vietnamese loan site Vaymuanha was still showing in October 2026,[^vn-vay-live] and Indonesia's Rumah.com closed in November 2023.[^id-pg-exit]
- **The lightest first release is the same in each country (Inference):** tools and a tracker built on dates the user types in, then a dated comparison or link-outs to lenders' own pages, then a consented referral to a licensed partner. Document handling, money, advice, insurance and own lending wait.

> **Caution:** This is a research comparison as of November 2026. It rests on country pages that each read sources the researchers could reach, and it is not legal advice. A row marked "none found" means the sources read named no licence, not that none exists. The lawyers who clear a launch should check every row.

## How to read this page

- Every row comes from the country's own portal-rules page, where each claim is footnoted and dated: [Singapore](/lending/singapore-rules-for-a-lending-portal), [Malaysia](/lending/malaysia-rules-for-a-lending-portal), [Thailand](/lending/thailand-rules-for-a-lending-portal), [Vietnam](/lending/vietnam-rules-for-a-lending-portal) and [Indonesia](/lending/indonesia-rules-for-a-lending-portal).
- A **launch model** is a bundle of things a portal does with a loan. The seven below run roughly from lightest to heaviest. A bureau-linked estimate, which only Malaysia's page treats as a model, is covered under credit data further down.
- **Inference** marks the researchers' own reading, which no regulator or lender has confirmed. Only the Singapore page weights each model (light, medium, heavy), so only Singapore rows carry a weight.
- For design guardrails see [risks and guardrails](/lending/kit-risks-and-guardrails), for consent and data flows see [data and integrations](/lending/kit-data-and-integrations), and for the borrower tracker see [tracker design](/lending/kit-tracker-design).

## The seven launch models, country by country

### 1. Calculators and guides

Nothing leaves the portal.

| Country | Licence found | What still applies |
|---|---|---|
| Singapore | None. Weight: light | Fair-trading law on claims,[^sg-fta] dated and sourced numbers, and the PDPA if inputs are saved |
| Malaysia | None | Accuracy, dates and a "not advice" label; the personal-data law if the tool stores anything |
| Thailand | None | Accuracy, dates and a "not advice" label; the PDPA if the tool stores data |
| Vietnam | None | The same, plus the PDPL if the tool stores data |
| Indonesia | None found for information alone | Accurate, dated numbers with conditions shown; a simulator also shows its assumptions and the rate after the promotion |

### 2. Comparing published rates and fees

| Country | Licence found | What bites, and what to show |
|---|---|---|
| Singapore | None found. Weight: light to medium | The MAS digital advertising guidelines, effective 25 March 2026, bind banks and the digital marketers they use.[^sg-ads] The ABS Code makes a bank's rate advertisement show the effective rate and relevant fees.[^sg-abs] The Police codes of August 2026 stop designated platforms carrying financial-service ads unless the advertiser is licensed or authorised by a licensed entity.[^sg-police] These reach a portal through its bank contracts and the platforms that carry its paid ads |
| Malaysia | None specific found | Banks publish a plain-language product disclosure sheet of at most two pages for each home loan, and BNM wants the disclosure "consistent and comparable", so a comparison site can use those figures.[^my-bnm-pd] The catch is currency and context: a sheet's illustration is priced for one example borrower on one date. Where a rate appears in promotional material the bank must disclose the effective rate, and loan promotions must show the total repayment.[^my-bnm-pd] BNM wrote aggregators into its insurance rules, but the loan section speaks of intermediaries, so the practical limits come through the bank's marketing agreement (Inference) |
| Thailand | None specific found | The Bank of Thailand already runs a free official comparison,[^th-bot-cmp] and CheckDi compares 429 home-loan products.[^th-checkdi] The BOT's responsible-lending notification of 31 January 2025 requires minimum and maximum rates when an advertisement covers several credit products; its scope for mortgages was not confirmed.[^th-rl] Label each rate with the lender, date, income tier and conditions (Inference) |
| Vietnam | None specific found | The amended Advertising Law, in force since 1 January 2026, makes anyone who recommends a product for profit answerable for the claims.[^vn-ads] The consumer law bars ranking traders' products without disclosing the criteria.[^vn-cpl] Print the lender, rate type, fixed months, rate after the promotion, fees, source and an "as of" date, and never show an undated rate (Inference) |
| Indonesia | May need an OJK registration as an "aggregator" (**Check**) | Cermati's operator says it registered in March 2025.[^id-cermati] Pinhome shows "from" rates of 1.45% to 5.75% across 13 partner banks,[^id-pinhome] while BCA's own floating rate after promotions is 11%.[^id-bca] That gap of nearly ten points is where misleading-advertising risk sits |

### 3. Consented referral

The portal passes the user's request and contact details to a lender or broker after the user agrees.

| Country | Licence found | What bites, and what it means for the fee |
|---|---|---|
| Singapore | None found. Weight: medium | PDPA consent that names the recipients; Do Not Call, which means checking the register within 21 days before a marketing message unless valid consent exists;[^sg-dnc] the bank's contract; and a plain statement of who pays whom. The CEA says commission must be paid to the agency, not the agent.[^sg-cea] No CEA or MAS rule on a lender's referral fee to an agent or portal was found (**Check**) |
| Malaysia | No portal licence found; the bank's intermediary rules apply | The bank must make sure its intermediaries use only bank-approved advertisements that carry the intermediary's registered name and the bank they represent (paragraph 13.2.1), and a bank needs the customer's prior written consent to pass customer information to third parties for marketing (12.1).[^my-bnm-pd] Expect a written marketing agreement and ad approval for every placement (Inference). No Malaysian rule on how a loan referral fee is calculated or disclosed was found, and the 3% estate-agent fee ceiling applies to property sales, not loan leads[^my-lpeph] |
| Thailand | None specific found | A broker's commission is owed only if the contract is concluded as a result (Civil and Commercial Code section 845), so a success-only fee fits.[^th-ccc] Ask for consent per lender and show the fee beside the offer (Inference) |
| Vietnam | None specific found; "money brokerage" is defined between credit institutions[^vn-lci] | A separate, optional, unticked consent that names the lenders, and no sale of data (Inference). No rule on paying or receiving a referral fee was found |
| Indonesia | None found | The lender that owns the product must still deliver and explain its own product summary, and the lender faces fines of up to Rp15 billion.[^id-pojk22] How the portals are paid is not disclosed in the pages read, so the rules on ranking and commission are unverified |

### 4. Advice or brokerage on a specific loan

The portal recommends, negotiates, collects documents or submits applications.

| Country | Licence found | What bites |
|---|---|---|
| Singapore | No separate mortgage-broking licence found. Weight: heavy | A bank's data coming back needs the customer's written permission under the Banking Act,[^sg-s47] MAS outsourcing rules bind the bank,[^sg-658] and it is open whether a portal discussing a bank's loan becomes the bank's "Representative" under Notice 632A (**Check**)[^sg-632a] |
| Malaysia | Unclear: an "approved financial adviser" status exists, but whether loan advice falls inside it was not established | BNM's complaints rules name approved financial advisers and approved insurance brokers as regulated intermediary categories.[^my-bnm-complaints] **Check** how the Financial Services Act 2013 defines financial advice, whose text the researchers could read only on a mirror site; take legal advice before recommending a loan |
| Thailand | No dedicated loan-broker licence found | The Civil and Commercial Code's brokerage rules and misleading-conduct risk apply;[^th-ccc] avoid it at first (Inference) |
| Vietnam | No dedicated retail loan-broker licence found; unsettled | Stay out until a lawyer clears it (Inference). Keep it apart from property brokerage, where an individual without a certificate faces fines of VND 40 to 60 million under a decree in force since 26 August 2026[^vn-339] |
| Indonesia | Not a separate model on the page | Rumah123 describes specialists who help with the papers up to the credit agreement;[^id-rumah123] whether that help is regulated was not researched |

### 5. A lender's application flow inside the portal

| Country | Licence found | What bites |
|---|---|---|
| Singapore | A licensed broker or bank runs the regulated steps in the portal's screens. Weight: medium | The contract splits the duties, and the portal still owns its ads, data and claims |
| Malaysia | The bank's licence; the portal acts for the bank | The bank's identity-check and data duties flow down by contract (Inference). BNM's e-KYC policy applies to licensed institutions and does not list intermediaries or portals,[^my-ekyc] so the bank or its approved vendor should capture the identity documents and the face match, not the portal (Inference) |
| Thailand | The lender's licence; the portal's status is not settled | The lender stays responsible for fair, complete and non-intrusive sales processes under the BOT's market-conduct notification,[^th-conduct] and its duties flow to the portal by contract (Inference). The BOT's outsourcing rules were not read |
| Vietnam | The lender's licence; the portal's status is not settled | The lender's disclosure, data and e-KYC duties flow down by contract (Inference). Identity checking is the bank's job and is tightening, so collecting ID images adds data risk without adding approval (Inference) |
| Indonesia | Not researched | The bank's outsourcing and data duties apply; treat it as out of scope until counsel has mapped them (Inference) |

### 6. Insurance sold with the loan

| Country | Licence found | What bites |
|---|---|---|
| Singapore | Arranging a life policy is licensed | There is an exemption for introducers who only introduce and make the prescribed disclosures. The page reads mortgage-reducing term assurance as life insurance (its own reading), so an "add MRTA" button needs a licensed partner[^sg-faa] |
| Malaysia | Insurance intermediary approval; not researched | BNM's guidance does not treat a bank that requires mortgage-reducing term assurance or fire insurance as unfairly tying products, but the borrower must be allowed to use a non-panel insurer or takaful operator.[^my-pbc] The bank must not buy a policy for the borrower without express written consent[^my-bnm-pd] |
| Thailand | The Office of Insurance Commission licenses insurers and brokers | CheckDi lists OIC-licensed advisors rather than selling cover itself.[^th-checkdi] Practitioner sources say a bank cannot make loan-protection insurance a condition of approval |
| Vietnam | Not researched | Insurance may not be tied to a banking product[^vn-lci] |
| Indonesia | Not researched | Insurance distribution licensing is unmapped (**Check**) |

### 7. Lending or peer-to-peer

| Country | Licence found | What bites |
|---|---|---|
| Singapore | A bank or finance-company licence. Weight: heaviest | Out of scope on the Singapore page |
| Malaysia | A bank or Islamic-bank licence, or a credit licence for non-banks | Non-bank consumer credit is moving under the Consumer Credit Act 2025 and a new regulator, the SKP; do not plan on lending your own money (Inference)[^my-skp] |
| Thailand | A financial-institution licence; peer-to-peer needs a licence after a BOT sandbox period | A licensed peer-to-peer platform must be Thai-incorporated with at least THB 5 million of paid-up capital and at least 75% Thai voting shares, so a foreign-owned portal cannot use that route[^th-p2p] |
| Vietnam | Only licensed credit institutions may lend | Finance companies are licensed credit institutions;[^vn-lci] peer-to-peer lending exists only in a State Bank sandbox with contract terms of at most two years, and it cannot carry a mortgage[^vn-sandbox] |
| Indonesia | A bank, finance-company or other OJK licence; not researched | Not advised as a first step |

## What bites first, whichever model you pick

### Advertising: how a rate should appear

| Country | The rule that reaches a portal | What it means for a rate table (Inference) |
|---|---|---|
| Singapore | Banks' ads must be fair and not misleading and show the effective rate and fees;[^sg-abs] the MAS digital advertising guidelines and the Police codes add to that;[^sg-ads][^sg-police] section 4 of the Fair Trading Act covers misleading claims about financial products[^sg-fta] | Show the date, the reference rate and spread, the effective rate where it differs, and the fees; label promotional or large-loan rates |
| Malaysia | BNM's disclosure policy of 2 December 2024: the effective rate and total repayment whenever a rate appears in an advertisement; for a floating-rate loan, when the rate may rise and that payments will exceed the schedule if it does; lock-in, early-settlement and late-payment charges; and warnings that the design of the advertisement may not hide[^my-bnm-pd] | Link a "from 3.9%" headline to the effective rate, the example borrower, the date, the lock-in and the bank's own sheet |
| Thailand | The BOT's responsible-lending notification;[^th-rl] a draft amendment to the Consumer Protection Act, consulted on until 10 October 2026, would extend criminal liability to media owners, including platforms hosting ads[^th-cpa] | Never show a headline rate alone: KBank's 1.99% needs a top income tier while its general rate is 4.99%[^th-kbank] |
| Vietnam | The amended Advertising Law and the consumer law's ranking rule[^vn-ads][^vn-cpl] | Show lender, rate type, fixed months, basis after the promotion, fees, source and date; avoid "lowest rate", "guaranteed approval" and "0%" without the terms |
| Indonesia | Advertisers may not mislead about price, guarantees or timing, and must not omit risk information;[^id-uupk17] no business may make untrue statements about price, benefits or guarantees;[^id-uupk10] the lender's product summary stays the lender's[^id-pojk22] | Show the rate after the promotion, the minimum tenor and the date beside every "from" rate, link the bank's own summary, and never write "sure to pass" |

### Personal data and consent

| Country | The rule | What it means for the consent screen (Inference) |
|---|---|---|
| Singapore | Sending a buyer's details to a bank is a disclosure of personal data, so PDPA consent, notification and protection duties apply (see [data protection and online rules](/regulations/singapore-data-protection-and-online-rules)); Do Not Call applies to marketing messages[^sg-dnc] | One consent for the referral, a separate one for marketing, each naming the recipient, and a log of both |
| Malaysia | A bank needs the customer's prior written consent to disclose customer information to third parties for marketing; from 1 June 2025 data controllers must appoint a data protection officer and notify both the Commissioner and affected individuals of breaches[^my-bnm-pd][^my-pdpa] | Ask for consent per bank, in English and Malay; keep loan data out of marketing audiences and state a retention period |
| Thailand | The PDPA is in full force; consent is the default basis; breach notice within 72 hours where feasible; every cross-border transfer needs a safeguard; fines run to THB 5 million and criminal liability to one year; processors have been fined directly, in one case six times the controller[^th-pdpa] | Explicit consent before passing loan details to a lender, per lender, in Thai and English |
| Vietnam | The PDPL has applied since 1 January 2026, with consent at its centre, a ban on selling personal data, and cross-border fines of up to 5% of prior-year revenue or VND 3 billion;[^vn-pdpl] the consumer law prohibits making consent to data use a condition of the contract[^vn-cpl] | A separate, optional, unticked referral consent that can be withdrawn; the calculators must work without it |
| Indonesia | The PDP Law's regulation, GR 33/2026, takes effect on 16 January 2027 with six lawful bases, 72-hour windows and fines of up to 2% of annual gross revenue, and its supervisory authority did not yet exist;[^id-gr33] a credit report (iDeb) is the debtor's own and confidential[^id-idebku] | Collect only what the bank needs to start; log consent per purpose; keep no uploaded credit report beyond the session unless the user opts in |

### Data coming back from lenders

A tracker that shows live bank status needs data to flow from the lender to the portal.

| Country | What the pages found | What it means for the tracker (Inference) |
|---|---|---|
| Singapore | A bank may disclose customer information to a person the customer permits in writing;[^sg-s47] MAS outsourcing requirements bind the bank;[^sg-658] SGFinDex contributors are banks, insurers and agencies, and no property portal was found among them[^sg-sgfindex] | Do not promise a live bank feed; build the tracker on dates the user types in and letters the user uploads |
| Malaysia | BNM issued the final open-finance policy document (BNM/RH/PD 028-145) on 17 November 2026, replacing its November 2025 exposure draft. It sets consent-driven sharing of customer information, mandated for the largest banks from 1 January 2028, and defines data consumers as licensed financial institutions[^my-open-finance] | Do not plan on an open-finance feed before 2028, and not without a licensed bank partner; start from what the user types in and the user's own credit record (Inference) |
| Thailand | The page does not cover a status feed. A portal that hosts a lender's form is a processor or joint controller under the PDPA[^th-pdpa] | Treat any hosted lender form as a data-processing arrangement from day one |
| Vietnam | A credit institution may not give client information to others without the client's consent or an authority's request[^vn-lci] | The consent must cover the lender-to-portal direction as well as the portal-to-lender one |
| Indonesia | No route was found for a portal to pull a user's credit report; the debtor requests it[^id-idebku] | If the user uploads an iDeb, treat it as sensitive, use it only for the request and delete it |

### Credit data and pre-approval estimates

A pre-approval estimate needs the borrower's credit record. Only Malaysia's page treats it as a launch model, because the group ran one there.

| Country | What the pages found | What it means (Inference) |
|---|---|---|
| Singapore | A business can onboard to Singpass Myinfo and, with consent, request items such as real-time CPF account balances, CPF contribution history and Notice of Assessment data. The researchers did not verify eligibility or fees for a property portal[^sg-myinfo] | An income and CPF pre-fill is possible in principle; confirm eligibility before designing around it |
| Malaysia | Three agencies are approved to provide CCRIS-linked reports (Credit Bureau Malaysia, CTOS and Experian), and the Treasury lists the agencies registered under the Credit Reporting Agencies Act 2010.[^my-cra] CCRIS shows the last 12 months of loan repayments, and borrowers can see it free through eCCRIS or an AKPK kiosk[^my-ccris] | An estimate based on a real credit report should come through one of these agencies, under their contract and consent rules, and be labelled "estimate, not an offer" |
| Thailand | A person may inspect and dispute their credit-bureau data under the Credit Information Business Act.[^th-cib] Whether a portal can obtain it with the user's consent, or must be a member, was not researched | Let the user obtain and read their own report |
| Vietnam | No route for a portal to read Credit Information Centre data was found, and individuals can check their own reports (see the [Vietnam page](/lending/vietnam-rules-for-a-lending-portal)) | Link out and do not store reports |
| Indonesia | No route for a portal to pull a user's SLIK report was found; the debtor requests it[^id-idebku] | Do not pull, store or resell credit reports; if the user uploads one, treat it as sensitive and delete it |

## What each page says to do first (Inference)

| Country | First | Next | Then | Avoid at first |
|---|---|---|---|---|
| Singapore | Affordability, cost and refinancing calculators, the journey explorer and a tracker; no personal data leaves the portal | Link-outs: HDB's Flat Portal for HDB flats, each bank's own approval page for private homes, rates dated[^sg-hdb] | A consented referral to one licensed partner, with the fee model disclosed | Document upload, bank status feeds, insurance add-ons, the portal's own brokerage |
| Malaysia | Calculators and rule tables, with dates and sources | A comparison of lenders' public data, each rate tagged with the example borrower, date, effective rate, lock-in and a link to the bank's sheet | A consented referral to a small set of banks under a written marketing agreement, with ad approval, a disclosed success-only fee and per-bank consent | Advice for a fee, insurance sales, own lending and the bureau-linked estimate, until a lawyer has cleared the bureau and consent route |
| Thailand | Calculators and rule tables, dated and sourced | A comparison of lenders' public product data, each rate tagged by income tier, insurance condition and date | A consented referral to a small set of banks, success-only fee, a processor agreement and a visible fee disclosure | Insurance sales, own lending, peer-to-peer, advice for a fee |
| Vietnam | Calculators and guides on dated, sourced data | A dated comparison of lenders' own published terms, with no paid ranking undisclosed | A consented referral to licensed banks, once a Vietnamese lawyer has cleared the fee model, the advertising reading and the data flows | Advice on a specific loan, handling money or documents, lending, peer-to-peer |
| Indonesia | Information plus a simulator showing post-promotion rates and minimum tenors; a checklist and tracker, which needs no licence beyond data protection | A referral to a bank that delivers its own disclosure, with the minimum personal data; counsel's view on aggregation registration before any comparison table | n/a | Money handling, credit scoring, ranking for payment, approval promises |

## What the group has already tried

| Country | What happened | What it suggests (Inference) |
|---|---|---|
| Singapore | PropertyGuru Finance launched in March 2020, arranged more than S$6 billion of loans by December 2023 and was discontinued on 13 February 2025.[^pg-20f][^pg-memo] The state's HDB Flat Portal already takes approval requests for five lenders.[^sg-hdb] | Volume did not make the unit profitable, and for HDB buyers the state is a free channel, so link out rather than rebuild |
| Malaysia | PropertyGuru Malaysia's help centre describes a Home Loan Pre-Approval, a credit check powered by Credit Bureau Malaysia with three banks and labelled a ballpark estimate, not a guarantee;[^my-pg-help] a 30 January 2023 capture shows its address redirecting to the group's mortgage calculator page.[^my-pg-redirect] Around it, iMoney lists 35 home loans, and MoneyHero sold CompareHero to RinggitPlus's operator in June 2024[^my-imoney][^my-moneyhero] | A bureau-backed pre-check was tried, and the live trace today is a calculator; comparison is already served by established sites |
| Thailand | DDproperty, the group's Thai portal, offered calculators only in a 27 February 2026 snapshot, with no lender comparison or application flow;[^th-dd] the BOT and CheckDi already compare products for free | Portals have offered calculators, not applications, so a loan product needs a clear reason to sit inside the marketplace |
| Vietnam | Batdongsan launched Vaymuanha on 15 August 2024: the user registers, advisers help, and the user then deals with the bank directly; its disclaimer names PropertyGuru Vietnam JSC.[^vn-vay] An October 2026 search snapshot still shows it, with 12-month promotional rates of 5.5% to 6.0%[^vn-vay-live] while BIDV's own page shows rates from 9.0%[^vn-bidv] | The question is not whether a portal may show loans, because the group already does. It is how to keep the data current and the referral consented |
| Indonesia | The group closed Rumah.com on 30 November 2023;[^id-pg-exit] Rumah123 and Pinhome offer bank comparison and application help, and Cermati is a registered aggregator[^id-rumah123][^id-pinhome][^id-cermati] | The market is served by others, so a re-entry would need a regional template and counsel first |

## Design rules that hold in every country (Inference)

Most rules below appear in several country pages. The property-brokerage rule comes from Vietnam's page, the insurer-choice rule from Malaysia's, and the "Check before launch" register from Singapore's.

1. **Say what the portal is on every loan screen.** "Information and referral; the bank decides and signs." Keep a "not advice" label beside every calculator result.
2. **Treat every rate as advertising.** Show lender, rate type, fixed period, rate after the promotion, fees, source and date, and refuse to show a rate that has no date.
3. **Make consent its own step.** Optional, unticked, per recipient, per purpose, logged and withdrawable. The calculators must work without it.
4. **Collect the minimum.** No ID images, one-time passwords or income documents at the start, no stored credit reports, and no loan data in general marketing audiences.
5. **Disclose the money and the order.** Show any referral fee beside the lender's offer, and say how lenders are ordered and whether a lender pays for position.
6. **Never promise approval.** Words such as "guaranteed" or "sure to pass" turn a bank's decision into the portal's claim, and any pre-approval-style result is labelled "estimate, not an offer" with what it assumed.
7. **Put a scam guard beside every loan call to action.** "Never pay a fee before approval", with links to the lender's official channels.
8. **Build the tracker on user-entered dates first.** A live bank feed needs written customer permission in the lender-to-portal direction and the lender's own contract.
9. **Keep property brokerage and loan referral apart** in the interface and in the contracts.
10. **Let the borrower choose their own insurer.** Never pre-select a panel policy for mortgage cover.
11. **Keep a "Check before launch" register** on the page itself, with the open legal questions below.

## Launch gates

A gate is a step that adds duties. Open one only when its items are in place.

| Gate | What the portal does | What it adds | Have in place before opening (Inference) |
|---|---|---|---|
| 0 | Calculators, guides, rule tables and a tracker on dates the user types in | Claims accuracy; data law only if inputs are saved | Dated, sourced numbers; a "not advice" label; a privacy notice; a fast way to correct a rule that changes |
| 1 | A dated comparison of published rates, or link-outs to lenders' own pages | Advertising law, ranking, and in Indonesia a possible aggregator registration | Every rate carries lender, type, period, post-promotion basis, fees, source and date; written disclosure of ordering and any paid placement; counsel's view on registration |
| 2 | A consented referral to licensed partners | Personal-data law, referral-fee questions, the lender contract | Per-recipient consent; fee disclosure; a partner contract that keeps the disclosure and approval duties with the lender; in Malaysia, bank-approved promotions that carry the portal's registered name; counsel's opinion on fees where none was found |
| 3 | Status feeds, document handling or a bureau-linked estimate | Customer permission from the lender side, outsourcing audits, security duties, and for an estimate an approved credit reporting agency | Consent in both directions; security and breach-notice terms; a retention rule; an "estimate, not an offer" label; see [tracker design](/lending/kit-tracker-design) |
| 4 | Advice, insurance, money handling or own lending | Licences | Not planned; a separate legal workstream |

## Questions to put to counsel, by country

- **Singapore.** Whether a portal that discusses the key features of a bank's loan with a borrower becomes a "Representative" under Notice 632A; whether paying agents directly for loan referrals is estate agency work and how to disclose it; the licensed partner behind an insurance add-on; and whether a property portal can onboard to Myinfo.
- **Malaysia.** Whether recommending a loan counts as financial advice under the Financial Services Act 2013, whose definition the researchers did not retrieve; whether the bank's intermediary rules make the portal an intermediary for each placement; the insurance intermediary approval for any mortgage-cover link; anti-money-laundering duties for portals, which were not researched; and whether BNM has finalised its open-finance draft.
- **Thailand.** Any rule on loan referral, comparison or brokerage, since none was found in the sources read; the BOT's outsourcing rules; whether anti-money-laundering reporting duties reach a referral portal; whether a portal can obtain credit data with the user's consent; and the scope of the responsible-lending notification for mortgages.
- **Vietnam.** A legal opinion on referral fees, on whether a "recommended lender" badge makes the portal an advertising conveyor, and on the data flows; whether a loan comparison page is an "intermediary digital platform" and how the E-Commerce Law applies; and whether loan products fall under the Advertising Law's provisions on special products.
- **Indonesia.** Whether a comparison of mortgage products from partner banks must register as an aggregator, and what it may show or charge; whether OJK Regulation 22/2023 binds an aggregator or referral partner directly; how portals may be paid and ranked; and payment-service and anti-money-laundering rules if the portal ever holds booking fees.

## Key facts

| Fact | Detail |
|---|---|
| Singapore, financial advisers law | Loans and mortgages have no investment element, so are outside it on MAS's reasoning[^sg-faa] |
| Singapore, advertising | MAS digital advertising guidelines effective 25 March 2026[^sg-ads] |
| Singapore, Do Not Call | Check the register within 21 days before a marketing message unless valid consent exists[^sg-dnc] |
| Singapore, bank data to a portal | The customer's written permission under the Banking Act[^sg-s47] |
| Malaysia, intermediary advertising | Bank-approved only; carries the intermediary's registered name and the bank it represents (paragraph 13.2.1)[^my-bnm-pd] |
| Malaysia, rates in promotions | The effective rate is disclosed, and loan promotions show the total repayment[^my-bnm-pd] |
| Malaysia, sharing data for marketing | The bank needs the customer's prior written consent (paragraph 12.1)[^my-bnm-pd] |
| Malaysia, data protection officer and breach notice | In force from 1 June 2025[^my-pdpa] |
| Malaysia, Consumer Credit Act 2025 | A new regulator, the SKP; comparison and referral are not named[^my-skp] |
| Thailand, broker commission | Owed only if the contract concludes (section 845)[^th-ccc] |
| Thailand, peer-to-peer | Thai-incorporated, THB 5 million paid-up, 75% Thai voting shares[^th-p2p] |
| Thailand, PDPA breach notice | 72 hours where feasible[^th-pdpa] |
| Vietnam, banking activity | Only licensed credit institutions[^vn-lci] |
| Vietnam, PDPL | In force 1 January 2026; consent central; sale banned[^vn-pdpl] |
| Vietnam, Advertising Law amendment | In force 1 January 2026; conveyors liable[^vn-ads] |
| Vietnam, broker fines | VND 40 to 60 million for an individual; decree in force 26 August 2026[^vn-339] |
| Vietnam, peer-to-peer sandbox | Contract term at most two years; not for mortgages[^vn-sandbox] |
| Indonesia, referral | The product-owning lender remains responsible for the summary[^id-pojk22] |
| Indonesia, aggregator registration example | Cermati's operator, OJK letter S-136/IK.01/2025, 14 March 2025[^id-cermati] |
| Indonesia, PDP regulation | GR 33/2026, effective 16 January 2027[^id-gr33] |
| Group history | PropertyGuru Finance closed 13 February 2025;[^pg-memo] Rumah.com closed 30 November 2023[^id-pg-exit] |

## What most people miss

1. **The perimeter follows who lends and who holds the data, not who shows the loan.** Vietnam's page puts it plainly: banking activity is taking deposits, granting credit or running account payments.[^vn-lci]
2. **The first gatekeeper is often the lender's compliance team, not a regulator.** The pages expect banks to push their advertising, data and complaint duties down into the partner contract. Malaysia's page is the clearest: the bank must make sure its intermediaries use only bank-approved advertisements.[^my-bnm-pd]
3. **Consent is not one thing.** A referral consent, a marketing consent and a lender's permission for data to come back are three separate acts.[^sg-dnc][^sg-s47][^vn-lci]
4. **Ordering is regulated in two places.** Vietnam bars ranking traders without disclosing the criteria,[^vn-cpl] and Indonesia's comparison tools may count as registered aggregators.[^id-cermati]
5. **The state already runs a free comparison in two countries.** HDB's Flat Portal in Singapore and the Bank of Thailand's product comparison.[^sg-hdb][^th-bot-cmp] The portal's value has to be elsewhere, such as context and tracking.
6. **Volume did not save PropertyGuru Finance.** More than S$6 billion arranged still ended in closure.[^pg-20f][^pg-memo]
7. **A credit-based estimate needs a registered credit reporting agency.** Malaysia's page found that three agencies are approved for CCRIS-linked reports,[^my-cra] and the one Malaysian attempt found, a pre-approval estimate, was redirected to a calculator by January 2023.[^my-pg-redirect]
8. **The rulebook is moving.** Vietnam's PDPL and Advertising Law changed on 1 January 2026, Malaysia's breach-notice and data-protection-officer duties on 1 June 2025, Singapore's advertising guidelines on 25 March 2026, Thailand has a draft consumer-law amendment, and Indonesia's data regulation starts in January 2027.[^vn-pdpl][^vn-ads][^my-pdpa][^sg-ads][^th-cpa][^id-gr33] Date every legal statement on a loan screen.
9. **A tracker may be the lightest useful first product.** The Indonesian page says so directly, and the Singapore page builds its first step around tools and a tracker.

## Questions this page answers

- Does a property portal need a licence to show home-loan rates, compare lenders or refer borrowers?
- Which loan-portal models are lightest and which are heaviest in each country?
- What do advertising rules mean for how a portal shows an interest rate?
- What consent does a portal need to pass a user's details to a bank, and to get status back?
- Can a portal be paid a referral fee, and how must it be disclosed?
- Can a portal lend or run peer-to-peer lending itself?
- Is a portal that markets a bank's loans an "intermediary" of that bank, and what does that require?
- Can a portal show a credit-based pre-approval estimate?
- What has PropertyGuru already tried with loans in each country?
- What should a loan tool launch with first, and what should wait?
- What should be put to local counsel before a launch?

[^sg-faa]: MAS — FAQs on the Financial Advisers Act, Financial Advisers Regulations, Notices and Guidelines (accessed 2026-11-03; entries updated to 2025-01-24). https://www.mas.gov.sg/-/media/mas/regulations-and-financial-stability/regulations-guidance-and-licensing/financial-advisers/faq/faqs-on-financial-advisers-act-financial-advisers-regulations-notices-and-guidelines.pdf
[^sg-fta]: CCCS — Consumer Protection (Fair Trading) Act Guidelines (page updated 2026-07-20; section 4 on misleading claims and the regulated financial products regulations, as summarised on the Oracle regulations page). https://www.ccs.gov.sg/consumer-protection/legislation-and-guidelines/consumer-protection--fair-trading--act-guidelines/
[^sg-ads]: MAS — Guidelines on Standards of Conduct for Digital Advertising Activities (2025-09-25; effective 2026-03-25; page text read through a search extract). https://www.mas.gov.sg/regulation/guidelines/guidelines-on-standards-of-conduct-for-digital-advertising-activities
[^sg-abs]: ABS — Code of Consumer Banking Practice, section 7 Marketing and Promotions (version effective October 2025; accessed 2026-11-03). https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^sg-police]: Singapore Police Force — Issuance of Codes of Practice under the Online Criminal Harms Act (2026-08-18; as summarised on the Oracle regulations page). https://www.police.gov.sg/media-hub/news/2026/08/20260818_issuance_of_codes_of_practice_under_the_online_criminal_harms_act
[^sg-dnc]: PDPC — Organisation's Guide to Singapore's Do Not Call (DNC) Provisions (published 2026-04-22; read through a search extract; accessed 2026-11-03). https://www.pdpc.gov.sg/about/do-not-call-registry/do-not-call-registry-for-organisations/organisations-guide-to-singapores-do-not-call-dnc-provisions
[^sg-cea]: CEA — Estate agents: buying or selling (commission is not fixed and must be paid to the agency; 2025-08-18). https://www.cea.gov.sg/consumers/engaging-a-property-agent/buying-or-selling/
[^sg-s47]: Banking Act 1970, Third Schedule (section 47: disclosure of customer information; Part 1 item 1, disclosure permitted in writing by the customer; reproduced on laws.sg; read through a search extract; accessed 2026-11-03). https://laws.sg/legislation/banking-act-1970/schedule-3
[^sg-658]: MAS — Third-Party Risk Management (Notice 658 for banks dated 2023-12-11, effective 2024-12-11; Guidelines on Outsourcing (Banks); page updated 2026-03-06; read through a search extract; accessed 2026-11-03). https://www.mas.gov.sg/regulation/third-party-risk-management
[^sg-632a]: MAS — Notice 632A Residential Property Loans – Fact Sheet (last revised 2022-12-14; read through search extracts; accessed 2026-11-03). https://www.mas.gov.sg/regulation/notices/notice-632a
[^sg-sgfindex]: SGFinDex — About us (data contributors and participating financial institutions; accessed 2026-11-03; read through a search extract). https://www.sgfindex.gov.sg/about-us
[^sg-myinfo]: Singpass Developer Docs — Myinfo FAQ and Data Display Guidelines (CPF balances, CPF contribution history, Notice of Assessment; pages dated 2026-02-09 and 2026-07-28; read through search extracts; accessed 2026-11-03). https://docs.developer.singpass.gov.sg/docs/products/singpass-myinfo/faq
[^my-bnm-pd]: Bank Negara Malaysia — Policy Document on Product Transparency and Disclosure, BNM/RH/PD 028-136 (2024-12-02). https://www.bnm.gov.my/documents/20124/938039/pd_product_transparency_and_disclosure_dec2024.pdf
[^my-ekyc]: Bank Negara Malaysia — Policy Document on Electronic Know-Your-Customer (e-KYC), BNM/RH/PD 030-16 (2024-04-15). https://www.bnm.gov.my/-/pd-ekyc-en
[^my-bnm-complaints]: Bank Negara Malaysia — Policy Document on Complaints Handling, BNM/RH/PD 028-137 (2025-03-28). https://www.bnm.gov.my/documents/20124/938039/PD_Complaints_Handling.pdf
[^my-skp]: Suruhanjaya Kredit Pengguna — Frequently asked questions on the Consumer Credit Act 2025 (updated 2026-09-24). https://www.skp.gov.my/en/reference/faqs
[^my-pdpa]: Data Protection Report (Norton Rose Fulbright) — New horizons in data protection: Malaysia's Personal Data Protection (Amendment) Act 2024 (2025-01-17). https://www.dataprotectionreport.com/2025/01/new-horizons-in-data-protection-malaysias-personal-data-protection-amendment-act-2024/
[^my-cra]: Ministry of Finance, Registrar of Credit Reporting Agencies — Registered credit reporting agencies (accessed 2026-11-03). https://ppapk.treasury.gov.my/index.php/en/registered-credit-reporting-agencies
[^my-ccris]: Bank Negara Malaysia — Central Credit Reference Information System (CCRIS) (accessed 2026-11-03). https://www.bnm.gov.my/ccris
[^my-pbc]: Bank Negara Malaysia — Policy Document on Prohibited Business Conduct, paragraph 11.1(b) and footnote 5 (2016-07-15). https://www.bnm.gov.my/documents/20124/938039/pd_prohibited+business+conduct_July2016.pdf
[^my-lpeph]: Board of Valuers, Appraisers, Estate Agents and Property Managers (LPEPH) — Fees: Seventh Schedule (accessed 2026-11-03). https://lpeph.gov.my/fees
[^my-open-finance]: Bank Negara Malaysia — Policy Document on Open Finance, BNM/RH/PD 028-145, in force on issue (2026-11-17); it replaces the exposure draft BNM/RH/ED 028-36 of 2025-11-18. https://www.bnm.gov.my/-/pd-openfinance
[^my-imoney]: iMoney — Home loan comparison page (accessed 2026-11-03). https://www.imoney.my/home-loan
[^my-moneyhero]: MoneyHero Group — MoneyHero announces strategic partnership with Jirnexu in the Malaysian market (2024-06-28). https://investors.moneyherogroup.com/news-releases/news-release-details/moneyhero-group-announces-strategic-partnership-jirnexu-pte-ltd
[^th-cib]: LawPlayer (Office of the Council of State text) — Credit Information Business Act B.E. 2545, chapter 4 (2002). https://lawplayer.com/th/act/ocs-%E0%B8%810112-1B-0001/section/chapter-4
[^sg-hdb]: HDB — Resale flat planning: mode of financing (HDB Flat Portal in-principle approval and letter of offer; five participating lenders; read via Wayback Machine, 2026; accessed 2026-11-03). https://www.hdb.gov.sg/buying-a-flat/resale-flats/process-for-buying-a-resale-flat/resale-flat-planning/mode-of-financing
[^pg-memo]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
[^pg-20f]: PropertyGuru Group Ltd (SEC) — Form 20-F for the year ended 31 Dec 2023 (filed 2024-03-22; Wayback copy). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^my-pg-help]: PropertyGuru Malaysia Help Centre — How does Home Loan Pre-Approval benefit agents? (accessed 2026-11-03). https://www.agentofferings.propertyguru.com.my/help-centre/how-does-home-loan-pre-approval-benefits-agents/
[^my-pg-redirect]: Internet Archive capture of propertyguru.com.my/home-loan-pre-approval (2023-01-30), showing a 301 redirect to the mortgage calculator. https://web.archive.org/web/20230130004512/https://www.propertyguru.com.my/home-loan-pre-approval
[^th-p2p]: Tilleke & Gibbins — Fintech insights: P2P lending in Thailand (2024-10-07). https://www.tilleke.com/insights/fintech-insights-p2p-lending-in-thailand/
[^th-ccc]: Nitidhammalai Institute (Civil and Commercial Code, Title 16 Brokerage, sections 845 to 849). https://www.drthawip.com/civilandcommercialcode/124
[^th-pdpa]: Louis Group Law — Thailand PDPA compliance guide 2026 (2026-11-02). https://www.louisgrouplaw.com/en/insight/thailand-pdpa-compliance-guide/
[^th-bot-cmp]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^th-checkdi]: CheckDi — Home-loan comparison page (search extract crawled 2026-10-24). https://checkdi.com/th/home-loan/main?lg=en
[^th-rl]: Tilleke & Gibbins — Bank of Thailand implements new responsible lending regulations (2025-02-24). https://www.tilleke.com/insights/bank-of-thailand-implements-new-responsible-lending-regulations/
[^th-cpa]: Tilleke & Gibbins — Thai consumer protection overhaul to address digital commerce and influencer marketing (2026-09-17). https://www.tilleke.com/insights/thai-consumer-protection-overhaul-to-address-digital-commerce-and-influencer-marketing/
[^th-kbank]: Kasikornbank — Home loan page, Wayback snapshot of 2026-10-20. https://web.archive.org/web/20261020151645/https://www.kasikornbank.com/th/personal/loan/homeloan/pages/home.aspx
[^th-conduct]: Bank of Thailand — Notification SorKorSor 1/2561 on market conduct (2018-01-30), text via LawPlayer. https://lawplayer.com/th/act/pythainlp_10405a53016fef99
[^th-dd]: DDproperty (PropertyGuru Group) — Thailand mortgage calculators and home loan tools, Wayback snapshot of 2026-02-27. https://web.archive.org/web/20260227030843/https://www.ddproperty.com/en/property-mortgages-calculator
[^vn-lci]: Government e-Gazette (Công báo) — Luật Các tổ chức tín dụng, consolidated text 158/VBHN-VPQH, Arts. 4, 8, 10(4), 13(3), 15 (2025-09). https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/9/158-vbhn-vpqh.pdf
[^vn-sandbox]: LuatVietnam — Decree 94/2025/NĐ-CP on the regulatory sandbox in the banking sector, English translation (2025-04-29). https://static3.luatvietnam.vn/uploaded/vietlawfile/2025/5/94_2025_nd_cp_incom_080525122838.pdf
[^vn-339]: Government Portal (Báo Chính phủ) — Phạt đến 60 triệu đồng đối với cá nhân môi giới bất động sản không có chứng chỉ hành nghề, on Decree 339/2026/NĐ-CP (2026-09-04). https://baochinhphu.vn/phat-den-60-trieu-dong-doi-voi-ca-nhan-moi-gioi-bat-dong-san-khong-co-chung-chi-hanh-nghe-102260904162752018.htm
[^vn-pdpl]: Tilleke & Gibbins — Vietnam's New Personal Data Protection Law: A Closer Look, on Law 91/2025/QH15 (2025-08-27). https://www.tilleke.com/insights/vietnams-new-personal-data-protection-law-a-closer-look/
[^vn-ads]: Tilleke & Gibbins — Vietnam Amends Key Aspects of Advertising Law, on Law 75/2025/QH15 (2025-07-09). https://www.tilleke.com/insights/vietnam-amends-key-aspects-of-advertising-law/
[^vn-cpl]: Tilleke & Gibbins — Significant Aspects of Vietnam's New Consumer Protection Law, on Law 19/2023/QH15, Arts. 8, 10(3), 25, 37, 39 (2023-11-03). https://www.tilleke.com/insights/significant-aspects-of-vietnams-new-consumer-protection-law/
[^vn-vay]: Batdongsan.com.vn Wiki — Ra mắt gói vay mua nhà ưu đãi chỉ có trên Batdongsan.com.vn, launch of Vaymuanha (2024-08-21). https://wiki.batdongsan.com.vn/wiki/vay-mua-nha-lai-suat-uu-dai-tren-batdongsancomvn-811502
[^vn-vay-live]: Search-index snapshot of vaymuanha.batdongsan.com.vn, Tổng hợp lãi suất vay ưu đãi nhất thị trường, crawled 2026-10-17; the live page blocked automated access and was not opened (2026-10-17). https://vaymuanha.batdongsan.com.vn/
[^vn-bidv]: BIDV — BIDV triển khai gói vay ưu đãi "ngôi nhà đầu tiên" dành cho khách hàng cá nhân, rates updated 2026-09-17 (2026-09-17). https://bidv.com.vn/bidv/ca-nhan/khuyen-mai/san-pham-vay/bidv-trien-khai-goi-vay-uu-dai-ngoi-nha-dau-tien-danh-cho-khach-hang-ca-nhan
[^id-rumah123]: Rumah123 — Panduan KPR rumah dan simulasi suku bunga bank terbaru 2026 (2026-11-03). https://www.rumah123.com/kpr/
[^id-pinhome]: Pinhome — KPR di Pinhome: simulasi, bank partner, dokumen (2026-11-03). https://www.pinhome.id/layanan/kpr/simulasi
[^id-cermati]: Cermati — Apa itu Cermati?, about-us page, read as a search extract (accessed 2026-11-03). https://www.cermati.com/pages/about-us
[^id-pojk22]: Pasal.id — Pasal 33 POJK Nomor 22 Tahun 2023 on consumer protection, product summary and referral model (2023-12-22). https://pasal.id/peraturan/pojk/peraturan-ojk-no-22-tahun-2023/pasal-33
[^id-uupk17]: Pasal.id — Pasal 17 UU Nomor 8 Tahun 1999 on consumer protection, advertising (1999). https://pasal.id/peraturan/uu/uu-no-8-tahun-1999/pasal-17
[^id-uupk10]: Pasal.id — Pasal 10 UU Nomor 8 Tahun 1999 on consumer protection, offers and statements (1999). https://pasal.id/peraturan/uu/uu-no-8-tahun-1999/pasal-10
[^id-idebku]: OJK — iDebku, application for debtor information (iDeb) of SLIK, read as a search extract because ojk.go.id was unreachable from the research environment (accessed 2026-11-03). https://idebku.ojk.go.id/Public/HomePage
[^id-gr33]: DFDL — Indonesia's Personal Data Protection Law: Government Regulation 33/2026 (2026-09-28). https://www.dfdl.com/insights/content-hub/articles/indonesia-personal-data-protection-law-gr-33-2026/
[^id-bca]: BCA (Rumahsaya) — Suku Bunga KPR, rates and fees valid to 30 Nov 2026 (2026-11-03). https://rumahsaya.bca.co.id/info-kpr/Sukubunga-kpr
[^id-pg-exit]: The Business Times — PropertyGuru to exit Indonesian market and cease FastKey service (2023-08-21). https://www.businesstimes.com.sg/companies-markets/propertyguru-exit-indonesian-market-and-cease-fastkey-service
