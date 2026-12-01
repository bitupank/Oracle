---
title: "Tracking a Singapore home loan: deadlines, rate resets and the first five years"
category: lending
slug: singapore-tracking-and-after-completion
order: 5
summary: "What a Singapore borrower has to track from approval to year five: deadlines, statuses, rate resets, lock-ins and refunds, who holds each record, where it is visible today and where a portal could help."
tags: [singapore, tracker, after-completion, SORA, HDB, CPF, refinancing, arrears]
countries: [SG]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- A Singapore borrower's records sit with **five bodies**: the bank (offer, rate, instalments), HDB (flat application and HDB loan), the CPF Board (housing use and refund), IRAS (stamp duty and property tax) and the Singapore Land Authority (title and mortgage). No single screen shows them together.[^1][^2][^3][^4]
- The clocks that cost money are short and unrelated: HFE letter **nine months**, HDB option **21 days**, HDB valuation request **next working day**, stamp duty **14 days**, redemption notice **two months**, property tax **31 January**.[^5][^6][^7][^8]
- Rates reset on a schedule borrowers rarely see. The HDB loan rate is reviewed **quarterly** (2.6% for October to December 2026), and the ABS Code commits banks to a revised instalment after every rate adjustment and at least 30 days' notice of changes to reference-rate loans.[^9][^10]
- The best window to cut interest is **three to four months before the lock-in ends**. At DBS, repricing costs about S$800 and takes four to five weeks; leaving for another bank costs S$3,000 and more, plus about 1.5% if you are still locked in.[^11]
- SGFinDex can retrieve CPF balances, the HDB loan balance and instalment, tax-assessed income and bank balances with a Singpass login, but only into the planning apps of participating financial institutions. I found no property portal among the participants.[^12]

## What a borrower has to track

Every journey in the [journey explorer](/lending/singapore-home-loan-journeys) ends in statuses a borrower can follow. These are the items that carry a date, a rate or a refund, who keeps the record, and where the borrower can see it today.

| Item | Clock or trigger | Who holds the record | Where the borrower sees it today |
|---|---|---|---|
| HFE letter | Valid nine months from issue | HDB | HDB Flat Portal[^5] |
| Bank letter of offer | Validity is written in the letter; no standard number of days appeared on the public pages read | Bank | The letter; HDB Flat Portal for HDB flats[^13] |
| HDB option | 21 calendar days; expires 4pm on day 21 | Buyer, seller, HDB | The option document[^6] |
| HDB valuation (Request for Value) | Request by the next working day after the option; value typically within 10 working days; valid three months once it appears | HDB | HDB's email, then My Flat Dashboard[^6][^31] |
| Resale application | Complete only when buyer and seller have both submitted their portions | HDB | My Flat Dashboard[^13] |
| Stamp duty (BSD, ABSD, mortgage duty) | 14 days after signing in Singapore; 30 days from receipt if signed overseas | IRAS, your solicitor | myTax Portal, stamp duty login[^7] |
| ABSD refund (upgraders) | Sell the first home within 6 months, then claim within 6 months | IRAS | No tracker found; you diarise the contract date[^14] |
| New-launch stage payment | 14 days after the developer's notice (secondary guides) | Developer, bank | Developer's notice; the bank's progressive disbursement letter[^15][^16] |
| First instalment | HDB: first day of the second month after disbursement; bank: per letter of offer | HDB or bank | MyHDB for HDB loans; bank app[^17][^9] |
| Rate reset | HDB loan: quarterly review; bank SORA packages: every one or three months, per package | HDB or bank | Bank notice and revised instalment; MyHDB statement[^9][^10][^17] |
| Lock-in end | Commonly two to three years | Bank | Inside the bank's app (DBS: the loan account in digibank)[^11] |
| Redemption or part-payment | Two months' notice; part-payment from S$10,000 in S$1,000 steps, effective one month later | Bank | Request in the bank's app[^18] |
| CPF housing use and accrued interest | Interest accrues until you sell; refund is principal plus accrued interest | CPF Board | Home ownership dashboard, "What Happens If" section[^3] |
| Property tax | Annual bill due 31 January; other notices one month; GIRO up to 12 interest-free instalments | IRAS | myTax Portal[^8] |
| Seller's Stamp Duty | Four years from the purchase date (purchases from 4 Jul 2025) | IRAS | No tracker found; you diarise the purchase date[^19] |
| Minimum occupation period, EC | Five years on older sites; ten where tenders closed on or after 8 May 2026 | HDB | HDB; the key-collection date starts it[^20] |

### Statuses a tracker should model

The journey data uses simple status lists, so the same words can run through the explorer, the tracker and reminders: in-principle approval (not requested, requested, approved, declined); Option to Purchase (not granted, granted, exercised, lapsed); HDB valuation (not requested, requested, received, expired three months after it appears); letter of offer (not requested, issued, accepted, expired); stamp duty (not due, due, paid); redemption notice (not served, served, statement received); minimum occupation period (running, completed).

## Where the records live today

The table shows the pattern: HDB has the Flat Portal, My Flat Dashboard and MyHDB; each bank has its own app (DBS, for example, offers a "My mortgage application status" tracker); CPF has the Home ownership dashboard; IRAS has myTax Portal. There is no view across them, and the clocks that matter most (ABSD refund, Seller's Stamp Duty) are yours to diarise.[^13][^17][^21][^3][^7]

The one cross-institution data pipe is **SGFinDex**. With a Singpass login it retrieves, through MyInfo, the latest CPF balances for citizens and PRs, the HDB outstanding loan balance and monthly instalment and the yearly assessable income on the IRAS Notice of Assessment. Participating banks add account balances, credit-card statement balances and secured and unsecured loan balances. Only the financial institution whose planning app you use can see the data.[^12]

> **Inference:** The gap is the join, not the data. Each date above is available somewhere, but nobody shows the lock-in end, today's rate against the best package, the CPF refund and the sale clocks on one page. A portal could do that with user-entered dates and a link-out to the official source, because SGFinDex is not open to it on the evidence I found.

## Rates and resets

### The HDB loan

HDB sets its concessionary rate 0.1 percentage point above the CPF Ordinary Account rate and reviews it every quarter. With the OA rate at 2.5% for October to December 2026, the HDB rate is 2.6% (derived).[^9][^22] When the rate is revised, the monthly instalment is adjusted.[^23]

> **Illustrative:** A S$450,000 HDB loan over 25 years at 2.6% costs S$2,041.51 a month. Each 0.1-point rise adds S$22.89. HDB tests the instalment at 3.0%, which would be S$2,133.95 a month (my arithmetic).

### Bank SORA packages

Most bank floating packages are priced as compounded SORA plus a spread. The 3-month compounded SORA was 1.3791% for 23 November 2026 (published 24 November) on a mirror of MAS data.[^24] UOB's promotional tranche for new direct customers is SORA plus 0.70 points in years one and two, plus 0.80 in year three and plus 1.00 after that, so about 2.08%, 2.18% and 2.38% today.[^25] Standard Chartered says its SORA packages reprice every three months, with a two-month lag before the new instalment applies.[^26]

The ABS Code of Consumer Banking Practice says banks give clear disclosure of the reference rate and the basis for changes, provide revised instalment amounts after every adjustment of the interest rate, and give at least 30 days' notice of a change to the rate on a reference-rate loan. For changes to fees and charges the notice is also at least 30 days.[^10]

> **Illustrative:** On a S$1,000,000 loan over 25 years, 2.00% costs S$4,238.54 a month and 3.00% costs S$4,742.11, a rise of S$503.57. At the 4% stress-test rate the figure is S$5,278.37 (my arithmetic).

## Lock-in, repricing and refinancing windows

Packages carry a lock-in. DBS's HDB package states three years and UOB's promotional SORA tranche two.[^27][^25] DBS lets you reprice up to four months before the commitment period ends and recommends starting three to four months ahead. Online repricing needs a balance of at least S$100,000 and more than five years left. Repricing with DBS costs about S$800 and takes four to five weeks. Refinancing to another bank costs S$3,000 and above in legal and valuation fees (stated as an estimate for HDB flats) and takes nine to thirteen weeks. DBS lists about 1.5% of the outstanding loan as the charge for exiting during the lock-in, for both routes.[^11]

> **Illustrative break-even:** A S$600,000 balance with 20 years left, moved from 3.0% to 2.3%, saves S$206.30 a month. Repricing at S$800 pays back in 3.9 months. Refinancing with S$3,000 in fees pays back in 14.5 months. If you still owed the 1.5% (S$9,000), the S$12,000 total would take about 58 months to recover, longer than most lock-ins, which is why the end date matters (my arithmetic).

Two rule points sit behind the arithmetic. Owner-occupied refinancing is outside TDSR; refinancing an investment property is tested unless the borrower commits to a debt-reduction plan.[^28] And you may refinance an HDB loan to a bank, but not back to HDB.[^17] Full redemption needs two months' notice or two months' interest in its place, and a partial repayment lowers the instalment while the tenure stays the same.[^18] For the full cost comparison see [costs, taxes and fees](/lending/singapore-costs-taxes-and-fees).

## After completion: the first five years

- **Weeks 0 to 8.** The first instalment falls due (for an HDB loan, the first day of the second month after disbursement).[^9] Check how it is paid: CPF Ordinary Account savings within CPF limits, with cash for the rest. Insurance on the mortgaged property is compulsory; you may choose the insurer, though a bank can charge a fee, with an explanation, if you use one outside its panel.[^10] HDB loans carry HDB Fire Insurance, and the Home Protection Scheme applies if CPF pays the instalments.[^9]
- **Months 1 to 12.** The first rate reset arrives. Property tax comes as an annual bill due by 31 January, plus any adjustment notices, each due one month from its date. If you live in the home but are taxed at non-owner-occupier rates, IRAS has a digital service to apply for the lower owner-occupier rates.[^8]
- **Years 2 to 3.** The lock-in ends. Start comparing three to four months earlier.[^11]
- **Year 4.** For a home bought on or after 4 July 2025, the Seller's Stamp Duty window closes four years after the purchase date.[^19]
- **Year 5 and beyond.** On an older-site EC the minimum occupation period ends at year five; on sites tendered from 8 May 2026 it is year ten. Until then the whole unit cannot be rented out.[^20]
- **At sale.** Serve the redemption notice, expect a CPF refund of principal plus accrued interest and plan the next purchase's clocks.[^18][^3]

## When payments go wrong

**Banks.** The ABS Code says a bank will contact you to discuss the matter and "do all it can to help", and asks you to contact the bank as soon as possible to work out a repayment plan. A bank may recover reasonable costs and offset the debt against your other balances with it, and it will not pursue referees, family or friends unless they signed as guarantors. Your repayment conduct is reflected in your credit bureau report.[^29]

**HDB.** HDB's Financial Assistance Measures let owners who struggle with an HDB loan pay arrears by instalments, reduce or defer instalments for a continuous six months, or, if unemployed and working with a career coach, join the Homeowner Job Support pilot, which reduces or defers instalments and temporarily suspends mortgage interest for 12 months. Interest keeps accruing under the other measures, and HDB can assess a longer repayment period up to the maximum allowed.[^30]

> **Caution:** Hardship steps change instalments or interest for a limited time. Show the effect on total interest and the end date before a borrower accepts one. I did not find public arrears statistics by lender in the pages read.

## Design implications

- **Inference:** Build a loan calendar from the journey stages. Every date in the table has an owner and a source, but only the borrower knows the bank's own dates, so use user-entered dates with reminders and a link-out to the official record.
- **Inference:** Put a lock-in countdown on the home screen of the tracker and fill the break-even calculator with the bank's own repricing and refinancing costs when known, starting four months before the end date.
- **Inference:** Show every floating-rate instalment at today's SORA, at SORA plus one point and at the stress rate, and the HDB loan at its 3.0% test rate, so a rate reset is not a surprise.
- **Inference:** Add a "what happens if I sell" panel that joins the redemption notice, the CPF refund, the Seller's Stamp Duty band and the ABSD refund windows, with a link to CPF's own tool.
- **Inference:** Do not rely on SGFinDex. Design for documents and manual entry, and add hardship content that points to the bank and to HDB early, in the neutral language of the ABS Code.

## Key facts

| Fact | Detail |
|---|---|
| HFE letter validity | Nine months[^5] |
| HDB option | 21 calendar days; valuation request by the next working day[^6] |
| Stamp duty | 14 days after signing[^7] |
| HDB loan rate, Oct to Dec 2026 | 2.6% (CPF OA 2.5% plus 0.1)[^9][^22] |
| DBS repricing | About S$800; four to five weeks[^11] |
| DBS refinancing elsewhere | S$3,000 and above; nine to thirteen weeks[^11] |
| Early exit in lock-in (DBS) | About 1.5% of the outstanding loan[^11] |
| Redemption | Two months' notice or interest in lieu; part-payment from S$10,000[^18] |
| Property tax | Annual bill due 31 January[^8] |
| HDB hardship options | Arrears by instalments; six-month reduction or deferral; 12-month job-support pilot[^30] |

## What most people miss

- **The date that saves the most money is not on any statement.** The lock-in end sits inside the bank's app, and banks advise acting three to four months before it, so a borrower who waits for the date is already late.[^11]
- **A rate cut only helps if you move, and moving early can cost years of savings.** In the break-even above, repricing pays back in months, while leaving during a lock-in can take about five years to recover (my arithmetic).
- **For an HDB loan the door to the bank is one-way.** You can refinance to a bank, not back to HDB, so a tracker should show it before the switch.[^17]
- **CPF keeps a running bill.** Every dollar of CPF used accrues interest until you sell, so the refund grows even in years when you pay nothing from CPF.[^3]
- **The tax clocks have no tracker.** The ABSD refund windows and the Seller's Stamp Duty band both run from contract dates that only the borrower and the solicitor hold.[^14][^19]

## Questions this page answers

- What deadlines do I need to track after I buy a home in Singapore?
- How long is an HFE letter valid?
- When can I reprice my home loan and how much does it cost?
- How early should I start looking at refinancing before my lock-in ends?
- How often does the HDB loan interest rate change?
- Where can I see how much CPF I would have to refund if I sold?
- What help does HDB give if I cannot pay my instalments?
- Can an app read my HDB loan balance and CPF balance through Singpass?

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

[^1]: ABS — Code of Consumer Banking Practice, housing loans (October 2025; accessed 2026-11-03). https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^2]: SLA — Fees for Property Registration Services (transfers, mortgages and caveats are registered by SLA; accessed 2026-11-03). https://www.sla.gov.sg/regulatory/property-ownership/fees-for-property-registration-services/
[^3]: CPF Board — CPF refund when selling or transferring property (Home ownership dashboard, "What Happens If"; accessed 2026-11-03). https://www.cpf.gov.sg/member/home-ownership/using-your-cpf-to-buy-a-home/cpf-refund-when-selling-or-transferring-property
[^4]: IRAS — Property Tax Rates and stamp duty pages (accessed 2026-11-03). https://www.iras.gov.sg/taxes/property-tax/property-owners/property-tax-rates
[^5]: CPF Board — HDB Flat Eligibility letter: what to know (valid nine months; 2026-05-15; read by a research agent; accessed 2026-11-03). https://www.cpf.gov.sg/member/infohub/educational-resources/hdb-flat-eligibility-letter-what-to-know
[^6]: HDB — Option to Purchase when selling a flat: important notes (PDF updated 2026-09; 21-day option, Request for Value by the next working day, value typically within 10 working days; read through a search extract; accessed 2026-11-03). https://www.hdb.gov.sg/-/media/managing-my-home/selling-a-flat/process-for-selling-a-flat/option-to-purchase/OTP-Important-Notes.pdf
[^7]: IRAS — When to Pay Stamp Duty (14 days; 30 days if signed overseas; stamping through myTax Portal; accessed 2026-11-03). https://www.iras.gov.sg/taxes/stamp-duty/for-property/paying-stamp-duty/when-to-pay-stamp-duty
[^8]: IRAS — Property tax payments and the 2026 property tax bill (due 31 January; other notices one month; GIRO instalments; owner-occupier rates; 2026-08; read through a search extract; accessed 2026-11-03). https://www.iras.gov.sg/taxes/property-tax/property-owners/payments
[^9]: HDB — Housing Loan from HDB (rate at CPF OA plus 0.1 point reviewed quarterly; first instalment; HDB Fire Insurance; Home Protection Scheme; read via Wayback Machine capture of 2026-04-10; accessed 2026-11-03). https://www.hdb.gov.sg/buying-a-flat/flat-grant-and-loan-eligibility/housing-loan/housing-loan-from-hdb
[^10]: ABS — Code of Consumer Banking Practice, sections 11(b), 12 and 13 (housing loans, interest, fees; October 2025; accessed 2026-11-03). https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^11]: DBS — Reprice your existing DBS home loan (lock-in, repricing window, fees; accessed 2026-11-03). https://www.dbs.com.sg/personal/loans/home-loans/repricing
[^12]: SGFinDex — About us (data retrieved through MyInfo and participating financial institutions; accessed 2026-11-03; read through a search extract). https://www.sgfindex.gov.sg/about-us
[^13]: HDB — Resale flat planning: mode of financing (HDB Flat Portal bank loans, My Flat Dashboard; read via Wayback Machine, 2026; accessed 2026-11-03). https://www.hdb.gov.sg/buying-a-flat/resale-flats/process-for-buying-a-resale-flat/resale-flat-planning/mode-of-financing
[^14]: IRAS — Additional Buyer's Stamp Duty (ABSD) (refund windows; accessed 2026-11-03). https://www.iras.gov.sg/taxes/stamp-duty/for-property/buying-or-acquiring-property/additional-buyer's-stamp-duty-(absd)
[^15]: Homejourney — Progressive payment scheme in Singapore (secondary guide, 2026-10-21; accessed 2026-11-03). https://www.homejourney.sg/guides/progressive-payment-scheme-singapore
[^16]: DBS — Home Loan Private Property (Building Under Construction) Checklist (progressive disbursement; accessed 2026-11-03). https://www.dbs.com.sg/personal/landing/loans/homeloans/pdf/checklist-building-under-construction.pdf
[^17]: HDB — Loan Matters (statement of account through MyHDB; refinancing to a financial institution but not back to HDB; page updated 2026-10-30; read through a search extract). https://www.hdb.gov.sg/managing-my-home/finances/loan-matters
[^18]: DBS — Manage your home loan (redemption notice, part-payment; accessed 2026-11-03). https://www.dbs.com.sg/personal/loans/home-loans/manage-mortgage
[^19]: IRAS — Seller's Stamp Duty (SSD) for Residential Property (accessed 2026-11-03). https://www.iras.gov.sg/taxes/stamp-duty/for-property/selling-or-disposing-property/seller's-stamp-duty-(ssd)-for-residential-property
[^20]: MND — Strengthening The Executive Condominium Housing Scheme and Supporting First-Time Home Buyers (press release, 2026-05-08; read through a search extract; accessed 2026-11-03). https://www.mnd.gov.sg/newsroom/press-releases/view/strengthening-the-executive-condominium-housing-scheme-and-supporting-first-time-home-buyers
[^21]: DBS — Home loans (My mortgage application status; accessed 2026-11-03). https://www.dbs.com.sg/personal/loans/home-loans/default.page
[^22]: CPF Board — CPF interest rates, 1 October to 31 December 2026 (OA 2.5%; accessed 2026-11-03). https://www.cpf.gov.sg/member/growing-your-savings/earning-higher-returns/earning-attractive-interest
[^23]: HDB — Financial Assistance Measures (the instalment is adjusted when the HDB rate is revised; read through a search extract; accessed 2026-11-03). https://www.hdb.gov.sg/managing-my-home/finances/loan-matters/financial-assistance-measures
[^24]: liddat.com — SORA today: SORA for 2026-11-23 and compounded SORA published by MAS on 2026-11-24 (mirror of MAS data; the same page series showed 1.3034% for 2026-11-02 on the lxcid.com mirror). https://liddat.com/sora/
[^25]: UOB — About SORA home loans (promotional tranche; accessed 2026-11-03 and 2026-11-24). https://www.uob.com.sg/personal/borrow/property-loans/about-sora.page
[^26]: Standard Chartered Bank (Singapore) — Mortgage help: repricing, refinancing and redemption (accessed 2026-11-03). https://www.sc.com/sg/help/mortgage/
[^27]: DBS — HDB Loan (3-Year CPF-OA package; accessed 2026-11-03). https://www.dbs.com.sg/personal/loans/home-loans/hdb-loan
[^28]: MAS — Who TDSR Applies To (owner-occupied refinancing exempt; investment property refinancing needs a debt-reduction plan; read via Wayback Machine capture of 2025-06-13; accessed 2026-11-03). https://www.mas.gov.sg/regulation/explainers/tdsr-for-property-loans/who-tdsr-applies-to
[^29]: ABS — Code of Consumer Banking Practice, section 15 Debt Recovery (October 2025; accessed 2026-11-03). https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^30]: HDB — Financial Assistance Measures (arrears by instalments, six-month reduction or deferral, Homeowner Job Support pilot; read through a search extract; accessed 2026-11-03). https://www.hdb.gov.sg/managing-my-home/finances/loan-matters/financial-assistance-measures
[^31]: HDB — Request for Value for a Resale Flat (21-day option period; request in My Flat Dashboard; S$120 including GST; outcome typically within 10 working days and valid for 3 months; read through a search extract; accessed 2026-11-03). https://www.hdb.gov.sg/buying-a-flat/resale-flats/process-for-buying-a-resale-flat/option-to-purchase/request-for-value
