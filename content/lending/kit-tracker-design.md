---
title: "Borrower tracker design: stage model, status owners, notifications and what works without lender integration"
category: lending
slug: kit-tracker-design
order: 4
summary: "How to design the borrower tracker: a status model on eight phases, who owns each status, what works with and without lender integration, notifications, document logic, post-loan alerts, privacy and the cold start."
tags: [design kit, tracker, status model, notifications, document checklist, post-loan, privacy, lender integration]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **A tracker shows three things:** where the loan and the purchase stand, who must act next, and which date matters. Its hard part is that the statuses belong to different parties: the borrower, the bank, a lawyer, a developer and several government offices.
- **The site's journey data gives the model.** It holds 39 journeys and 374 stages in Singapore, Thailand, Vietnam and Indonesia, with 384 tracked events, each on one of eight phases: prepare, apply, approve, legal, complete, after, refinance and exit ([journey explorer](/lending/journeys), [tracker](/lending/tracker)). The buyer appears on 283 stages, the bank on 172, a seller on 82 and a developer on 58.
- **Public lender trackers are thin.** Most show a reference number plus a second factor and few named stages. The richest public lists found are Thailand's SCB (four stages) and Indonesia's Tapera Mobile (five).[^1][^2]
- **Without lender integration a portal can still do a lot (Inference):** a stage template with typical durations, a date and cash calendar, deep links to official lookups, and reminders. Live statuses need a lender feed.
- **The tracker earns its keep after the loan starts.** The journey files list 43 to 50 after-completion items per country: instalments, rate resets, lock-in ends, insurance and tax dates.
- **Cold start is the main risk:** an empty tracker is useless. Seed it from the plan the user already built.

## The status model

Use two layers. The **display state** is small and the same everywhere. The **local status** is the real wording a lender or office uses.

| Phase | The user wants to know | Example local statuses (from the journey data) | Usual owners |
|---|---|---|---|
| Prepare | Can I borrow, and what do I need? | not started, requested, estimated, comparing | Borrower, bank, government scheme office |
| Apply | Did they get it, what is missing? | submitted, documents requested, received | Borrower, bank, agent |
| Approve | Yes or no, and on what terms? | pending, approved, approved for less, declined, issued | Bank, valuer |
| Legal | Who signs what and when is tax due? | scheduled, signed, notarised, filed, paid, overdue | Lawyer or notary, developer, land office |
| Complete | Are funds released, is the title mine? | registered, transferred, complete | Bank, land registry, developer |
| After | What is due next? | upcoming, due, paid, expired | Borrower, bank, tax office |
| Refinance | Does switching pay? | comparing, estimated, done | Borrower, new bank, old bank |
| Exit | How do I sell or settle? | requested, scheduled, refunded, complete | Borrower, bank, buyer's lawyer |

The status words that appear most often in the status lists of the 384 tracked events are "not started" (137), "signed" and "paid" (44 each), "declined" (39), "scheduled" (38), "requested" (36), "approved" (34), "filed" (29) and "submitted" (28).

**Map them to five display states:**

| Display state | Includes | Colour and icon rule |
|---|---|---|
| To do | not started, not requested, not filed | Neutral; never red |
| Waiting | requested, submitted, filed, scheduled, pending, in progress | Blue; shows the owner ("With the bank") |
| Done | approved, issued, signed, paid, registered, complete | Green plus a tick icon |
| Needs attention | declined, rejected, expired, overdue, approved for less | Amber or red plus a text label; never colour alone |
| Not applicable | rows that do not apply to this scenario | Greyed, collapsible |

**Typical stage length.** The figures below are medians of the stage ranges in the journey files, in days. They are Illustrative of the research data, are not end-to-end times and are not promises; some stages (construction, for example) run for years.

| Phase | Singapore | Thailand | Vietnam | Indonesia |
|---|---|---|---|---|
| Prepare | 3 to 14 | 2 to 14 | 3 to 14 | 3 to 14 |
| Apply | 7 to 14 | 3 to 14 | 10 to 21 | 7 to 21 |
| Approve | 14 to 42 | 3 to 14 | 7 to 25.5 | 7 to 21 |
| Legal | 7 to 28 | 1 to 10.5 | 2 to 6 | 3 to 10 |
| Complete | 1 to 14 | 1 to 1 | 10 to 35 | 7 to 30 |
| Refinance | 4 to 14 | 30 to 120 | 6.5 to 22 | 7 to 30 |
| Exit | 4 to 45 | 18.5 to 75 | 15.5 to 189.5 | 18.5 to 75 |

The "after" phase is recurring dates, not durations. Vietnam has 33 of its 99 stages in the legal phase and Singapore 19 of 88, so the legal tail is where a tracker earns trust.

### Tracker data fields

| Object | Key fields |
|---|---|
| Plan | `planId`, `country`, `scenario`, `propertyType`, `price`, `loanAmount`, `tenureYears`, `productId`, `rulesVersion` |
| Stage | `stageId`, `phase`, `title`, `ownerRole`, `localStatus`, `displayState`, `dueDate`, `typicalMinDays`, `typicalMaxDays`, `reportedBy`, `reportedAt`, `nextAction`, `legalRef`, `sourceUrl` |
| Event | `eventId`, `stageId`, `type` (status change, reminder, document, share), `actor`, `payload`, `consentId`, `createdAt` |
| Document item | `itemId`, `ruleId`, `status`, `issuedOn`, `maxAgeDays`, `expiresOn`, `owner` |
| Reminder | `reminderId`, `trigger` (date, status, stale), `fireAt`, `channel`, `templateId`, `sentAt`, `snoozedUntil` |
| Share | `shareId`, `recipientRole`, `recipientId`, `scope[]`, `expiresAt`, `revokedAt` |

**Every status carries `reportedBy`:** borrower, lender, government lookup or portal estimate. The screen shows it ("You marked this done", "Reported by the bank", "Estimated"). A tracker that mixes a bank's confirmed status with the user's own guess, unlabelled, will mislead.

## Who owns each status

| Owner | Examples in the journey data | How the portal learns the status | What it can show with no integration |
|---|---|---|---|
| Borrower | Gather payslips, sign, pay the deposit | The user ticks it | Checklist with typical dates |
| Bank or lender | Application received, valuation, offer, release of funds | Lender webhook or the user | Typical durations; deep link to the lender's tracker |
| Lawyer, notary or deed official | Sign loan papers, file the charge (a notary or PPAT in Vietnam and Indonesia) | Invited lawyer, or the user | Who-signs-what list and deadlines |
| Developer or seller | Progress-payment notices, handover | The user uploads a notice | Payment calendar built from the notice |
| Government | Eligibility letter (HDB), stamp duty, title or charge registration, tax | Public lookup, or the user | Link to the official lookup; deadline rules |
| Valuer | Valuation visit and report | The bank or the user | "Valuation booked" self-report |

Government registries differ in what they let a third party see. Singapore's tax authority lets anyone holding the document and certificate references check a stamp certificate, and says a lawyer or agent can do so.[^3] Malaysia's credit register gives a report only to the person it concerns.[^4] Malaysia's stamp-duty portal changed: the old portal closed at 6pm on 31 December 2025 and e-Duti Setem opened at 8am on 1 January 2026 through the MyTax login.[^5] A tracker that deep-links to official lookups needs a monitored link list.

## What works with and without a lender

| Level | What the portal does | Needs from the lender | Status types possible |
|---|---|---|---|
| L0 Template | Stage list, typical dates, manual ticks | Nothing | "Reported by you", "Estimated" |
| L1 Deep links | Link to the lender's and offices' own trackers; copy-ready reference numbers | Nothing | "Open the official tracker" |
| L2 Consented hand-off receipt | Confirmation that the lender received the plan | A lead webhook or email receipt | "Received by {lender}" |
| L3 Lender status feed | Stage changes pushed against a case reference | An API or webhook and a status map | "Reported by lender" |
| L4 Document exchange | Upload or re-request documents inside the portal | Write access to the lender's queue | Document states |

> **Inference:** Ship L0 and L1 first. They need no lender, and the cost of being wrong is low. Add L2 with the first referral partner. L3 and L4 are partner-by-partner builds and belong after the first lender wants them.

**Example of an L3 event (Illustrative):**

```json
{
  "caseRef": "L-2026-004512",
  "consentId": "c_91f3",
  "event": "status_changed",
  "stage": "approve.valuation",
  "localStatus": "scheduled",
  "reportedBy": "lender",
  "reportedAt": "2026-11-03T09:12:00+08:00",
  "nextOwner": "borrower",
  "nextAction": "Be available for the valuer on 12 Nov",
  "dueDate": "2026-11-12"
}
```

Each lender needs a status map from its own labels to the portal's stage list, versioned and tested. Signed payloads, an idempotency key and delivery receipts are standard.

## What public trackers show today

All rows were read on 3 November 2026; some pages were read through a Wayback snapshot, noted in the sources. Many bank pages load their labels with scripts, so a missing label means it was not visible in the page as fetched, not that none exists.

| Organisation | What the public page shows | How you find your case | Notification and limits |
|---|---|---|---|
| SCB, Thailand | Four stages: Application Received, Follow up document(s), In Process, Application Result[^1] | ID number in the SCB EASY app, or a push from SCB Connect | Push notice; app lookup only for applications up to 30 days old |
| Tapera Mobile, Indonesia (subsidised KPR) | Five stages: financing submission, follow-up, SP3K approval letter, occupancy feasibility check, contract signing[^2] | National ID number, selfie, liveness check, SMS code | Not stated; replaced the SiKasep app in 2026 |
| Standard Chartered, Singapore | Resume or check a mortgage application[^6] | Mobile number and one-time code | Saved application data expires after 14 days |
| Hong Leong, Malaysia | "Track My Application" for submitted applications[^7] | ID or passport number, mobile number, 6-digit code | Not stated |
| CIMB, Malaysia | A status checker; the page source has "Current Status" fields, values not visible[^8] | ID number and application reference | Not stated |
| Maybank, Malaysia | Pre-approved home-loan enquiry[^9] | Application reference and ID or passport | Service window stated, 4am to 9pm daily |
| BCA, Indonesia | "Status Pengajuan Kredit" (credit application status)[^10] | Reference number and date of birth | Protected by a bot check |
| Barclays, UK | "Track It" progress updates on a mortgage application[^11] | Case reference issued automatically | Opt-in text and email; available 24 hours; no account needed |
| HSBC UK | Saved applications; "accept the offer document" is a named step[^12] | Online banking login or an application username | Not stated |

> **Insight:** The dominant pattern is a reference number plus a second factor (ID number, date of birth or a one-time code), not a username and password alone. A portal tracker that stores the reference and links out can use the same pattern without holding the lender's login.

> **Not disclosed:** The Singapore bank pages (DBS, UOB, OCBC) show no list of named stages in the fetched text, and the HDB flat portal points applicants to a dashboard whose stage names were not visible.[^13] LINE and Zalo as loan-tracker notification channels were not found on any lender page read.

## Notification design

**Triggers.** Date-based (from the deadline rules), status-based (when a feed exists), nudges (waiting more than the usual time) and staleness ("you last confirmed this 30 days ago").

| Trigger | Example | Channel | Timing | String |
|---|---|---|---|---|
| Deadline | "Pay stamp duty by 17 Nov" | Push, email | 7, 3 and 1 days before | [MC-31 to MC-33](/lending/kit-ux-patterns-and-microcopy) |
| Status change | "With the bank: valuation scheduled" | Push | On receipt, in quiet hours batch | MC-32 |
| Late | "Taking longer than usual" | Email | When time passes 1.5 times the upper typical range | MC-34 |
| Stale | "Is this still waiting?" | Email | After 30 days without change | MC-35 |
| Post-loan | "Your lock-in ends in 60 days" | Push, email | 60, 30 and 7 days before | MC-36 to MC-38 |

**Rules.** One owner and one action per message. No loan amounts on the lock screen by default. A cap on messages per week, quiet hours and a digest option. Snooze offered before unsubscribe. Messaging apps only through the platform's official business interface and with opt-in; the baseline is email and push. Research on waiting suggests that showing progress makes waits more tolerable;[^14] long waits benefit from stating time remaining.[^15] For multi-day processes this is an analogy, so test it (**Inference**).

## Document checklist logic

A checklist is a rules table, not a static list. Each item has `appliesWhen` (country, scenario, employment type, residency, property type), `maxAgeDays`, `why`, `where` and `owner`.

```json
{
  "id": "payslip-3m",
  "appliesWhen": { "employment": ["salaried"] },
  "maxAgeDays": 90,
  "why": "The lender checks your pay and employer.",
  "where": "Your employer's payroll portal",
  "states": ["not started", "gathered", "sent", "accepted", "re-requested", "too old"]
}
```

The country files already describe what lenders ask for: in Thailand a salary certificate under 3 months old, the latest payslip and about 6 months of bank statements for salaried borrowers, with different papers for business owners; in Indonesia payslips and 3 months of bank statements, with some lenders adding spouses' joint income ([Thai rules](/lending/thailand-lending-rules-and-ratios), [Indonesia rules](/lending/indonesia-lending-rules-and-ratios)). Document ages and letter validity are tracked dates: for example the Singapore flat eligibility letter is valid for nine months from issue, a deadline held in the journey data. Mark an item "too old" when its age exceeds `maxAgeDays`, and re-open it.

## Post-loan tracking

The after-completion items in the journey files are the tracker's long life. The most frequent are the monthly instalment (22 entries: Singapore 9, Vietnam 7, Thailand 3, Indonesia 3), release of the charge at the end of the loan (7, all in Indonesia, where the step is called "roya"), rate reset at the end of the fixed period (5, Vietnam), a refinancing review before the fixed period ends (4, Vietnam), a yearly credit-report check (4: Vietnam 3, Thailand 1), the yearly land and building tax with a notice by February and payment by 30 April (4, Thailand), fire-insurance renewal (4, Thailand), the Singapore four-year Seller's Stamp Duty holding period (4) and the end of a lock-in (3, Singapore).

| Item | Cadence | Data held by | Trigger the tracker needs |
|---|---|---|---|
| Instalment | Monthly | Lender | Loan start date and amount from the user |
| Rate reset | End of the fixed period; every 1 or 3 months on Singapore SORA packages | Lender | Product phases and reset date |
| Lock-in end | Per package | Lender | Lock-in years from the offer |
| Insurance renewal | Yearly or per policy | Insurer | Policy date from the user |
| Property or land tax | Yearly | Tax office | Local rule and notice month |
| Credit report check | Yearly | Credit bureau | A reminder only; the user pulls their own report |
| Refinance window | Before the fixed period ends | Lender and market | Rate watch against the engine's break-even |
| Redemption | Once | Lender | Early-repayment estimate |

**Refinance watch (Inference):** alert when a published rate beats the user's rate by a set margin and the break-even is shorter than a set number of months, using the same break-even logic as the [calculators](/lending/kit-calculator-logic-explained).

## Multi-party visibility and privacy

| Party | Sees by default | Sees if the borrower shares | Never sees |
|---|---|---|---|
| Borrower | Everything in their plan | n/a | Other users' data |
| Co-borrower | Plan and tracker once invited | n/a | n/a |
| Agent | Stage, owner and next date | Budget band; checklist progress | Income, debts, bureau data, documents |
| Lender | Nothing | The consented fields for that lender | Other lenders' offers; activity elsewhere |
| Developer | Nothing | Payment-milestone status and dates | Loan terms and income |
| Lawyer or notary | Nothing | Legal-stage statuses, dates, documents needed | Financial detail beyond need |
| Portal staff | No personal data | Support view at the user's request, logged | n/a |

> **Inference:** The borrower owns the record. Every share is a consent with a scope and an expiry, visible in settings. An agent view that exposes income would be a conflict-of-interest risk, given that agents already earn from leads.

Keep an audit log of every view by a non-borrower. Delete shares when they expire. See [data and integrations](/lending/kit-data-and-integrations) and [risks and guardrails](/lending/kit-risks-and-guardrails).

## The cold-start problem

| Problem | Pattern |
|---|---|
| The tracker is empty on day one | Create it from the plan: price, loan, scenario and country fill the stage list |
| The user has no dates | A three-date wizard: option or booking date, offer date, expected completion; the calendar builds itself |
| No lender feed | Value first: cash calendar, checklist, "what happens next", deadline reminders |
| Lenders' own trackers expire | The portal record is long-lived: Standard Chartered's saved data lapses after 14 days and SCB's lookup covers applications up to 30 days old[^6][^1] |
| A lender will not build a feed | A one-click status confirmation link the lender officer can use (**Inference**), or the user confirms |

## Design implications

- **Inference:** Build the stage list and the five display states first; they carry every country.
- **Inference:** Always show who owns the next step. "Waiting on the bank" is calmer than a blank bar.
- **Inference:** Treat `reportedBy` as a required field in every API and every screen.
- **Inference:** Seed the tracker from the plan, and make the first reminder arrive within a week, so the tracker proves itself before any lender is connected.
- **Inference:** Keep a monitored list of official links; portals change (the Malaysian stamp-duty move is one example).
- **Inference:** Give agents a progress view, not a financial view.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| Journey data | 39 journeys, 374 stages, 384 tracked events across SG, TH, VN, ID |
| Owners in stage data | Buyer 283, bank 172, seller 82, developer 58 stage entries |
| SCB Thailand stages | Application Received, Follow up document(s), In Process, Application Result[^1] |
| Tapera Mobile stages | Five, ending in contract signing (akad)[^2] |
| Standard Chartered Singapore | Saved mortgage application expires after 14 days[^6] |
| Malaysian stamp-duty portal | Old portal closed 31 Dec 2025; e-Duti Setem from 1 Jan 2026[^5] |
| Singapore stamp certificate check | Open to a lawyer or agent holding the references[^3] |

## What most people miss

- **Lenders' own trackers are short-lived.** Two of them lapse after 14 or 30 days.[^6][^1] A portal tracker can be the long-lived record.
- **The reference number is the bridge.** Public trackers pair a reference with a second factor. A portal that stores the reference can link out without holding any login.
- **Stage names are mostly not public.** Beyond SCB and Tapera, the pages read showed few named stages, so any portal status model is the portal's own mapping.
- **Platforms change under you.** Two systems named in the research brief had already been replaced by November 2026: the Malaysian stamp-duty portal and the Indonesian SiKasep app.[^5][^2]
- **The after-loan tail is long.** Each country lists 43 to 50 after-completion items, which is where a refinance alert earns repeat visits.

## Questions this page answers

- How should a home-loan application tracker work?
- What statuses should a mortgage tracker show?
- Who owns each step of a home loan: the borrower, the bank or the lawyer?
- What can a property portal track without integrating with a bank?
- What do bank application trackers show today?
- How should a loan tracker send notifications and reminders?
- How should a document checklist handle expiry and old documents?
- What should an agent, lender or developer be allowed to see?
- How do you solve the empty-tracker problem?

[^1]: Siam Commercial Bank — Track application status (read via Wayback snapshot of 2026-04-13; accessed 2026-11-03). https://www.scb.co.th/en/personal-banking/loans/status-tracking
[^2]: Kompas.com — SiKasep resmi migrasi ke Tapera Mobile (2026-04-14). https://www.kompas.com/properti/read/2026/04/14/152907121/sikasep-resmi-migrasi-ke-tapera-mobile
[^3]: Inland Revenue Authority of Singapore — Verifying the authenticity of my stamp certificate (accessed 2026-11-03). https://www.iras.gov.sg/taxes/stamp-duty/for-shares/basics-of-stamp-duty-for-shares/verifying-the-authenticity-of-my-stamp-certificate
[^4]: Bank Negara Malaysia — FAQ on CCRIS (accessed 2026-11-03). https://www.bnm.gov.my/faq/ccris
[^5]: Lembaga Hasil Dalam Negeri Malaysia — STAMPS portal migration notice (accessed 2026-11-03). https://stamps.hasil.gov.my/stamps/index.php?login=BM
[^6]: Standard Chartered Singapore — Mortgage facility application, resume page (read via Wayback snapshot of 2025-12-31; accessed 2026-11-03). https://ob.sc.com/sg/ml/resume.html
[^7]: Hong Leong Bank Malaysia — Application tracker FAQ (accessed 2026-11-03). https://www.hlb.com.my/en/personal-banking/help-support/general-faq/application-tracker.html
[^8]: CIMB Malaysia — Status checker (accessed 2026-11-03). https://www.cimb.com.my/en/personal/forms-apply/general/status-checker.html
[^9]: Maybank Malaysia — Pre-approved home loan enquiry (read via Wayback snapshot of 2025-02-11; accessed 2026-11-03; Check: the live page timed out on the final link check, so use an archive copy). https://www.maybank2u.com.my/mbb/m2u/preapprove_loan/m2uLoanInquiryForm.do?s=1
[^10]: Bank Central Asia — Tracking KPR (accessed 2026-11-03). https://webform.bca.co.id/kpr/tracking-kpr
[^11]: Barclays UK — Track It (accessed 2026-11-03). https://www.barclays.co.uk/ways-to-bank/track-it/
[^12]: HSBC UK — Mortgage application in progress (accessed 2026-11-03). https://www.hsbc.co.uk/mortgages/application-in-progress/
[^13]: AskGov (HDB) — Where can I view the status of my resale application? (accessed 2026-11-03). https://ask.gov.sg/hdb/questions/clwe21ucf003nu9lxggjx72h5
[^14]: Nielsen Norman Group — Progress Indicators Make a Slow System Less Insufferable (2014-10-26). https://www.nngroup.com/articles/progress-indicators/
[^15]: Nielsen Norman Group — Designing for Long Waits and Interruptions (2021-09-05). https://www.nngroup.com/articles/designing-for-waits-and-interruptions/
