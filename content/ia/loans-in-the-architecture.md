---
title: "Loans in the information architecture: what exists and where a loan tool would fit"
category: ia
slug: loans-in-the-architecture
order: 12
summary: "Where credit shows up in PropertyGuru's products today (calculators, affordability, loan pages, app tiles) in four countries, what is missing between them, and which existing screens a loan companion could attach to."
tags: [loans, mortgage, calculator, affordability, information architecture, finance, tracker, lender, hand-off]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: medium
---

## In one minute

- **Credit already appears in every market the map covers, but only as tools.** The common pieces are a repayment calculator, a rough affordability check and a loan page or banner. None of the captures shows an application, document upload or a loan status tracker.[^1][^4]
- **Singapore has the most, and part of it moved.** A pre-filled calculator sits on project pages, Finance-branded pages cover loans and calculators, and the Home Value page names Mortgage Tracking. The footer link to the finance pages was gone by 21 September 2026.[^1][^2][^3][^9]
- **Malaysia splits it across two brands.** PropertyGuru has four loan tools under More and a Mortgages tile in the app. iProperty showed an eligibility indicator that compares up to 17 banks in March, but its October header no longer lists it.[^4][^5][^6]
- **Thailand and Vietnam have calculators only.** The Thai tools hub still runs on an older page stack. The Vietnamese loan tool is a bank-rate calculator whose page title still says 2023.[^7][^8]
- **A loan companion would not need a new front door.** Each proposed loan screen can attach to a screen that already exists. The loan prototypes in this Oracle use those attachment points.

## What exists today, by country

| Country | What was seen | How we know |
| --- | --- | --- |
| Singapore | Calculator on listing and project pages, pre-filled on the project page seen, with an "Apply today's best rate" button. An affordability module asks year of birth, income, expenses, cash and CPF. Finance pages: the loans page and repayment calculator were opened; affordability, TDSR, MSR and stamp-duty calculators were listed as answering in 2026 but not opened. Home Value names Mortgage Tracking. | Observed in dated captures[^1][^2][^3][^9] |
| Malaysia (PropertyGuru) | More › Home Loan Tools with four cards: Home Loan Calculator, Affordability Calculator, Refinancing Calculator and Mortgage Comparison Tool. An estimate line on listings reads "Check loan affordability". The app home has a Mortgages tile. | Observed; the app tile is a store frame[^4][^6] |
| Malaysia (iProperty) | "LoanCare" eligibility indicator on project pages in March 2026. Not in the October English header. | Observed in March, absent in October[^5] |
| Thailand | A mortgage calculators and home loan tools page, and "Home Financing" as a guides topic. The old Android drawer lists a Home Loan Calculator. | Observed; the Android drawer is an older UI[^7][^10][^11] |
| Vietnam | A "Tính lãi suất" (interest) calculator covering about 40 banks and four repayment types, and a loan estimator on project pages. | Observed in July and February captures[^8][^12] |

Indonesia was not part of the structure research, so this map holds no evidence for it. The Indonesian loan prototypes use a concept brand and are marked as proposed.

## What is missing between the pieces

1. **No application step.** The Singapore loan cards end in an "Enquire Now" button, and what happens next was not seen. In Malaysia, no lender application appears in any capture.[^3][^4]
2. **No handover of the buyer's numbers.** The calculator is pre-filled from the listing, but nothing shows the result carrying into a lender comparison.
3. **No tracker for the loan itself.** The tracking that exists follows a home's value, not a loan's stages, documents or deadlines.
4. **No reminder path.** Offer expiry, stamp duty dates and the end of a promotional rate are not covered by any screen found.
5. **The status of the finance brand is unclear.** The Oracle's [fintech page](/business/fintech-and-mortgages) records the wind-down of PropertyGuru Finance. Finance-branded pages still answered in 2026 captures and a banner linked to them on 8 August 2026. The captures cannot say whether these are live products, partner pages or leftovers.[^1][^3]

## Where a loan companion would attach

This is a proposal, not an observation. Each row pairs a proposed loan node with the existing screen that already holds the buyer at that moment.

| Proposed node | Attach to this existing screen | Why it fits |
| --- | --- | --- |
| Affordability and eligibility | The "Can I afford this property?" card on listings | The buyer is already looking at a price |
| Compare lenders and packages | The Singapore loan pages and the Malaysian comparison tool | Both already list offers |
| Pre-qualification | The listing contact sheet, after the contact gate | Login and phone are already verified |
| Loan hub | The Mortgages tile in the Malaysian app, or a Finance item in the menu | A named place to return to |
| Loan journey tracker | My Activities in the app, and Home Value in Singapore | Both already track a user's items |
| Deadlines and reminders | Notifications, WhatsApp and LINE messages | The hand-off channels already carry enquiries |
| Lender and broker view | The agent leads inbox, as a model | Lenders need prepared leads, as agents do |

## How to use this page

Open the [explorer](/ia/explorer) and search for "mortgage" to see every loan-related node with its status by medium. The 49 loan journeys are in the [prototype library](/ia/prototypes). The rules, calculators and tracker logic behind them are in the [lending section](/lending/calculators) and the [tracker design kit](/lending/kit-tracker-design).

## Questions this page answers

- Where does PropertyGuru show loans or mortgages today?
- Does PropertyGuru let a buyer apply for a loan or track one?
- How do Singapore, Malaysia, Thailand and Vietnam differ on loan tools?
- Which existing screens could a loan companion attach to?
- What is unclear about PropertyGuru Finance today?
- Which parts of this map are observed and which are proposed?

[^1]: Internet Archive — PropertyGuru Singapore new-launch project page, 8 Aug 2026 (pre-filled calculator, affordability module, Finance banner). https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^2]: Internet Archive — PropertyGuru Singapore Home Value page, 12 Jan 2026 ("Insights on your home": Instant Property Valuation, Neighbourhood Insights, Mortgage Tracking). https://web.archive.org/web/20260112183109/https://www.propertyguru.com.sg/my-home
[^3]: Internet Archive — PropertyGuru Singapore private property home loans page, 4 May 2026 ("Enquire Now" on each offer). https://web.archive.org/web/20260504095559/https://www.propertyguru.com.sg/mortgage/home-loan/private-property-loan
[^4]: Internet Archive — PropertyGuru Malaysia home loan tools hub, 10 Mar 2026 (four tool cards). https://web.archive.org/web/20260310093319/https://www.propertyguru.com.my/resources/mortgage-calculator
[^5]: Internet Archive — iProperty Malaysia new-launch project page, 10 Mar 2026 (LoanCare eligibility indicator). https://web.archive.org/web/20260310105751/https://www.iproperty.com.my/new-property/property/ampang/melawati-park-one/new-6427/
[^6]: Apple — App Store: PropertyGuru Malaysia listing and six screenshots (read 1 Dec 2026; Mortgages tile on the home tab). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^7]: Internet Archive — DDproperty Thailand mortgage calculators and home loan tools, 27 Feb 2026. https://web.archive.org/web/20260227030843/https://www.ddproperty.com/en/property-mortgages-calculator
[^8]: Internet Archive — Batdongsan interest-rate calculator "Tính lãi suất", 11 Jul 2026. https://web.archive.org/web/20260711013324/https://batdongsan.com.vn/ho-tro-tien-ich/ht-tinh-lai-suat
[^9]: Internet Archive — CDX index of propertyguru.com.sg/mortgage pages answering in 2026 (read 1 Dec 2026). https://web.archive.org/cdx/search/cdx?url=propertyguru.com.sg/mortgage*&output=json&fl=timestamp,original,statuscode&from=2026&collapse=urlkey
[^10]: Internet Archive — DDproperty Thailand Property Guidebook, 20 Oct 2026 (topic "Home Financing"). https://web.archive.org/web/20261020175617/https://www.ddproperty.com/en/property-guides
[^11]: Google — Google Play: DDproperty Thailand listing and 17 screenshots (read 1 Dec 2026; old drawer lists Home Loan Calculator). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.th&hl=en&gl=th
[^12]: Internet Archive — Batdongsan project page, Vincom Center Long Bien, 28 Feb 2026 (loan estimator on the project page). https://web.archive.org/web/20260228163442/https://batdongsan.com.vn/du-an-trung-tam-thuong-mai-long-bien/vincom-center-long-bien-pj994
