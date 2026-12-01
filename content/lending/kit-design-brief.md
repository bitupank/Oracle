---
title: "Loan tool design brief: user problems, five product models, MVP scope and requirements"
category: lending
slug: kit-design-brief
order: 1
summary: "The product brief for adding home loans to PropertyGuru: user problems by journey stage, five product models compared, country sequencing, MVP scope, a requirements catalogue and lessons from PropertyGuru Finance."
tags: [design kit, product brief, requirements, mortgage, referral, comparison marketplace, PropertyGuru Finance, MVP]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **The job.** A loan tool on a property portal should answer three questions before any lender is involved: what can I borrow, what will it cost in cash and each month, and what happens next. Comparison, hand-off and tracking all hang on those three answers.
- **Five models, one recommendation.** The models run from a referral link to owning a lender. This brief recommends starting with better calculators, a dated comparison of lenders' public data and a consented referral, and not planning on lending (**Inference**).
- **What users say they want.** Of the 13 home-seeker personas in the site's lending data, 4 would use a portal loan offer, 6 maybe, 2 no and 1 (a renter) not at all. Their deal-breakers are data demands before any value, several lenders calling after one enquiry and a "pre-approved" label with no lender behind it.
- **Order of countries (Inference).** Singapore and Malaysia first, Thailand and Vietnam next, Indonesia later. Every country starts with tools and adds lender hand-off only after the tools earn trust.
- **PropertyGuru has been here.** PropertyGuru Finance arranged more than S$6 billion of Singapore mortgages by December 2023, lost money every year and closed on 13 February 2025.[^1][^2] The lesson is to keep the tools and not to carry the cost of a human advisory team until revenue pays for it.

## Who the tool is for, and who it is not for

The lending personas were written from the site's own research and rate each persona's readiness and appetite for a portal loan offer. A selection shows the spread.

| Persona | Readiness | Would use a portal loan offer? | What they need first |
|---|---|---|---|
| Singapore first-time HDB couple | Ready | Yes | A neutral budget and loan planner, with the HDB loan shown first and bank packages labelled Indicative |
| Singapore condo upgrader family | Ready | Maybe | Sell-and-buy planned as one scenario, with the cash due after the option |
| Malaysia first-time buyer, Klang Valley | Ready | Yes | Documents and credit record first; government schemes shown as prompts |
| Singapore investor with several loans | Hesitant | Maybe | Existing loans entered; rental income shown with its haircut |
| Singapore overseas buyer | Hesitant | Maybe | The all-in cash bill first, the loan as optional |
| Singapore retiree downsizer | Hesitant | No | An answer to "do we need a loan?" before any lender content |
| Singapore young single renter | Curious | Maybe | A planner with no sign-up and no pre-approval nudges |
| Singapore expat renter | Not applicable | Not applicable | No lender offers on rental searches |

Full detail is in [personas and loans](/lending/personas-and-loans) and the [persona loan matrix](/lending/persona-loan-matrix).

> **Inference:** The "yes" personas share one trait: the rules are heavy and a mistake is expensive (grant cut-offs, debt ratios, stamp duty, a loan rejected after a deposit). The "no" personas have little or no loan need. A portal should therefore sell clarity first and a lender second, and should stay silent where there is no loan need.

The trust triggers recur: figures that match official pages with an as-of date, a plain statement of how the portal earns money from lenders, and estimates that need no sign-up or credit check. The deal-breakers recur too: a phone number, MyKad or Singpass login demanded before any number, repeated lender calls, hidden fees and "pre-approved" badges that no lender issued.

## The problem at each stage

The journey files describe 39 home-loan journeys with 374 stages across Singapore, Thailand, Vietnam and Indonesia, each tagged with one of eight phases: prepare, apply, approve, legal, complete, after, refinance and exit. The legal phase is the biggest single block of steps in three of the four countries: 19 of 88 stages in Singapore, 22 of 96 in Thailand and 33 of 99 in Vietnam, against 21 of 91 in Indonesia (counts from the data behind the [journey explorer](/lending/journeys)). Each country also lists 43 to 50 after-completion items.

| Phase | The problem today | Who feels it | What the tool does first |
|---|---|---|---|
| Prepare | Rules sit on many official pages, change often and differ by home type, so people fall for a home before they know a budget | First-time buyers, upgraders | Budget planner with dated rules and the binding limit in words |
| Apply | Which documents, which lender, and fear of being chased by many lenders | Self-employed, foreigners, first-timers | Personalised document checklist; consented hand-off to a named lender |
| Approve | A silent wait, a rejection, or a valuation below the price | Buyers of lower-priced homes | Status model with owners; "what can change" notes; cash-gap warning |
| Legal | Many parties (lawyer, developer, government), dated deadlines and cash due at each step | Off-plan and upgrader buyers | Deadline and cash calendar; who-owes-what view |
| Complete | Funds release, key collection, charge registration | Everyone | Completion checklist with the next recurring dates |
| After | Instalments, rate resets, lock-in end, insurance renewals | Everyone | Alerts keyed to real dates |
| Refinance | Whether switching pays after penalties and fees | Owners near lock-in end | Break-even estimate and reminder |
| Exit | Selling with a mortgage; early repayment; redemption | Sellers, downsizers | Redemption and early-repayment estimate |

Two market facts shape the "approve" row. Malaysian developers reported loan rejection rates of 31% to 45% for homes priced RM500,001 to RM700,000 in the second half of 2025, as reported by Malay Mail.[^4] A Thai developers' survey put the average mortgage rejection rate at 40% in Q4 2024 and 45% in Q1 2025, as reported by the Bangkok Post.[^5] A pre-check that explains the likely reason before a deposit is paid is a direct answer.

> **Caution:** Both rejection figures come from developer associations quoted in news reports, not from a regulator. Treat them as signals of a problem, not as measured national rates.

## What PropertyGuru already has to build on

| Asset | What exists today | What to add |
|---|---|---|
| Calculator on project pages (Singapore) | Takes price, loan amount, interest rate and tenure; shows repayment, principal-versus-interest split and down payment; names no lender or rate source; every field reads S$0 in the archived render[^6] | Assumptions panel, rate date and source, binding limit, cash needed, save to plan |
| Mobile app surfaces | Singapore detail page has a Mortgage tab, an affordability check and a principal-versus-interest bar; Malaysia home has a Mortgages tile[^7][^8] | One connected plan behind all entry points |
| Malaysian eligibility calculator | FAQ refers to debt service ratio, income, credit history and the first-home scheme[^9] | Label bank practice versus law; version the rules |
| Thai calculators | DDproperty shows mortgage calculators and home-loan tools[^10] | Link to the Bank of Thailand's free comparison rather than rebuild it |
| "Eligible Properties" tab | Links search to buyer eligibility in Singapore | Power it with the pre-check |
| Consent, lead and event plumbing | Enquiry consent prompts, agent lead management, Segment and Braze events ([architecture](/engineering/architecture-inferred)) | A loan-specific consent ledger with revocation |
| Design language | Hive components, tokens, focus rings, reduced-motion rules ([design language](/design/design-language)) | Financial-form components: money input, range result, status chip |

> **Caution:** The audits found unlabelled form fields on 6 of 9 pages, pinch-zoom blocked on 8 of 9 and 115 to 250 small tap targets per desktop page ([website audit](/design/website-audit), [accessibility audit](/design/accessibility-audit)). Zoom and target size are WCAG 2.2 criteria.[^11] A money form must not ship on that base. Fix labels, zoom and targets in the shared components first.

## Lessons from PropertyGuru Finance

PropertyGuru Finance launched in Singapore in March 2020 and arranged mortgages worth "in excess of S$6 billion" by December 2023. It added SmartRefi (a tool that tracks a loan against market rates and signals when to refinance) in 2021, then eligibility checks and online signing in 2023 and 2024. Banks paid a commission per successful match and also bought advertising. Fintech and data revenue was S$6.1 million in 2023 against an Adjusted EBITDA loss of S$9.3 million.[^1] On 13 February 2025 the executive chairman said the unit did not fit the growth strategy, while "select capabilities" would stay.[^2] The competition regulator described it as "an end-to-end digital mortgage brokerage platform".[^12] See [fintech and mortgages](/business/fintech-and-mortgages) for the full account.

> **Estimate:** Adding the three rounded annual revenue figures (S$3.4 million, S$5.1 million and S$6.1 million for 2021 to 2023) gives about S$14.6 million. Against more than S$6 billion arranged, that is at most about 0.24% of loan value. It is a ceiling, not a take rate: the revenue also includes data and home-services income.

> **Not disclosed:** The commission rate per loan, the partner banks beyond "all major banks in Singapore" and the cost base of the mortgage team are not published.[^1]

**Lessons (Inference)**

1. **Commission on funded loans did not carry a people-heavy service.** Revenue stayed small while the loss grew each year, so a lighter first model is safer.
2. **One feature stood out.** The archived 2024 page promised daily rate monitoring and a reminder near the end of the lock-in period.[^13] A date-triggered refinance alert needs data and a scheduler, not advisers.
3. **Disclosure was thin.** The archived explainer text read for this brief had no sentence saying the banks pay PropertyGuru, unlike SingSaver, which says the banks pay the advisory fee, not the user.[^13][^14] Say who pays, in plain words, at the point of the offer.
4. **It never left Singapore.** No second country launched.[^1] Build the rules and consent engine once and keep country data in files so a second market is a data job.
5. **Agent incentives are a conflict risk.** An archived product-update page title shows a "loan referral rewards" programme on the Malaysian agent site.[^15] **Check:** whether it still runs. If agents are paid for loan referrals, the buyer needs to see that.

## Five product models compared

| Model | What the portal does | Licensing burden (Inference) | Revenue | Build effort | Main risks |
|---|---|---|---|---|---|
| 1. Referral or lead-gen | Passes a consented enquiry to one or a few lenders | Low; no dedicated referral licence found in the Thai rules, confirm per country | Fee per qualified lead or funded loan | Low | Spam calls, conflicts, consent errors |
| 2. Comparison marketplace | Lists lenders' published products with dates, fees and terms | Low to medium; advertising rules on how rates are shown | Lead fees or sponsored placement | Medium | Stale rates, paid placement that looks like advice |
| 3. Assisted application or broking | Advisers recommend and submit applications | Medium to high; conduct duties attach once you recommend | Lender commission or adviser fee | High | Mis-selling, staffing cost, complaints |
| 4. Embedded or white-label lender product | A lender's journey runs inside the portal | The lender's licence; the portal's own status is unsettled in the Thai rules | Revenue share or per-application fee | High | Lender dependence, liability, data flows |
| 5. Own lending | The group becomes a licensed lender | Very high; capital and a licence | Net interest margin and fees | Very high | Capital, credit losses, collections |

Country detail is in each country's portal-rules page: [Singapore](/lending/singapore-rules-for-a-lending-portal), [Malaysia](/lending/malaysia-rules-for-a-lending-portal), [Thailand](/lending/thailand-rules-for-a-lending-portal), [Vietnam](/lending/vietnam-rules-for-a-lending-portal) and [Indonesia](/lending/indonesia-rules-for-a-lending-portal), compared in [portal rules compared](/lending/kit-portal-rules-compared).

**How others run each model**

- **Referral and advice:** SingSaver's Singapore hub hands users to a mortgage advisory partner and says the banks pay the fee.[^14]
- **Comparison:** iMoney in Malaysia lists conventional and Islamic products side by side with rates quoted as the Standardised Base Rate plus a spread.[^16] The Bank of Thailand runs a free official comparison built from lender-supplied data, and CheckDi compares 429 Thai home-loan products.[^17][^18]
- **Embedded and joint ventures:** Redfin's calculator page says Redfin is an affiliated business of Rocket and that Rocket Mortgage provides the lending products.[^19] An archived 2024 page describes Domain Home Loans as a joint venture with Lendi.[^20] Rightmove's mortgage-in-principle page says the lender partner pays Rightmove a fee based on a percentage of the loan.[^21]
- **Own lending and broker subsidiaries:** Zillow reported Mortgages revenue of US$84 million in Q2 2026, with purchase loan origination volume of US$2.2 billion.[^22] REA Group reported Financial Services revenue of A$114 million for FY26, mainly broking commissions and data.[^23] The currencies differ and neither is a like-for-like benchmark for Southeast Asia.

> **Inference:** Models 1 and 2 can ship on one platform and share a rules engine and a consent ledger. Model 4 is a later option once a lender wants the integration. Model 5 is out of scope: a portal whose lighter mortgage unit lost money should not take on credit risk.

## Recommended sequencing

> **Inference:** The order below weighs rule clarity, existing assets, visible pain and competing tools. It is a recommendation for discussion, not a validated plan.

| Wave | Where | What ships | Why |
|---|---|---|---|
| 0 | Singapore, Malaysia, Thailand, Vietnam | Upgrade existing calculators: visible assumptions, dated rules, binding limit, cash needed, no sign-up | Calculators already run in these markets;[^6][^9][^10] lowest risk |
| 1 | Singapore | Rule-based pre-check, indicative rate table, consented referral to a few lenders, refinance alerts | Singapore's debt and loan-to-value rules are national and numeric ([rules compared](/regulations/mortgage-lending-rules-compared)); SmartRefi was the distinctive feature[^13] |
| 2 | Malaysia | Documents-and-credit-record pre-check, scheme prompts, conventional and Islamic products side by side | High reported rejection;[^4] iMoney shows both product types[^16] |
| 3 | Thailand | Pre-check by loan-to-value by contract number; link to the official comparison; referral | The comparison lane already has a free official tool and CheckDi;[^17][^18] rejection reported near 40%[^5] |
| 3 | Vietnam | Education, calculator using bank programme rates, referral to partner banks, social-housing explainer | Vietnamese law sets no loan-to-value or debt cap, and banks do not list standard rates ([country comparison](/lending/country-comparison)); Batdongsan's 2023 rate finder listed about 45 banks[^3] |
| Later | Indonesia | Calculator first | PropertyGuru closed Rumah.com in 2023; Rumah123 already integrates KPR applications ([Indonesia competitors](/competitors/indonesia-competitors)) |

## MVP scope

**In the MVP:** affordability calculator with visible assumptions; rule-based pre-check with constructive not-eligible states; cash-needed breakdown; dated, indicative rate table; personalised document checklist; consented "share my plan" hand-off; a manual loan tracker built on the stage model; date-based reminders; consent ledger, disclosure library and audit log.

**Not in the MVP:** credit bureau pulls, e-KYC, lender APIs for live application status, document vault, automated decisions, agent commission features, own lending.

### Screens and states

| Screen | Key states to design | Example data fields | Partner pattern |
|---|---|---|---|
| Budget planner | Empty; partial; range result; not eligible; stale-rules banner | `income[type]`, `debts[]`, `savings`, `ages[]`, `price`, `tenure`, `residency`, `firstHome` | None; rules from versioned files |
| Cash needed | Estimate; range for fees; foreigner surcharge | `price`, `loan`, `buyerType`, `feeScheduleVersion` | None |
| Compare lenders | Loading; fresh; stale (hidden); sponsored label; no match | `productId`, `structure`, `phases[]`, `lockInYears`, `penalty`, `asOf`, `sourceUrl` | Rate feed or public-page ingestion |
| Share my plan | Consent; sent; delivered; lender replied; withdrawn | `consentId`, `lenderId`, `fieldsShared[]`, `purpose`, `expiresAt` | Lead webhook or link-out |
| Loan tracker | Not started; in progress; waiting on owner; overdue; done | `stageId`, `phase`, `owner`, `status`, `dueDate`, `reportedBy` | Manual first; lender webhook later |
| After-loan alerts | Scheduled; sent; snoozed; opted out | `loanProductId`, `lockInEnd`, `resetDate`, `rate` | Scheduler; email or push |

**Copy that sets the tone (Illustrative):**

- Result: "Estimate only, not a loan approval. Rules as of November 2026."
- Not eligible: "At these numbers the total debt limit is the one that binds. Here is what would change it."
- Consent: "Share these 6 details with one lender only. They will contact you once. You can withdraw at any time."

### Partner and API patterns

| Pattern | How it works | Effort | Watch-outs |
|---|---|---|---|
| Link-out | Deep link to the lender's own page | Low | No data sent; no tracking of outcomes |
| Lead webhook | Signed JSON posted to the lender after consent; idempotency key; delivery receipt | Low to medium | Retries, consent proof, no duplicate calls |
| Rate or product feed | Pull a public feed or ingest published pages on a schedule; diff; human approval | Medium | Freshness, permissions, promotional rates |
| Lender status webhook | Lender posts stage changes against a case reference | High | Needs lender build; mapping to stage model |
| Embedded lender journey | Lender's widget or API runs inside the portal | High | Liability, branding, data flows |

## Requirements catalogue

Priority: **MVP** = first release, **Next** = after the first lender partner, **Later** = after scale. IDs ending F are functional; N are non-functional.

### Affordability calculator

| ID | Requirement | Priority |
|---|---|---|
| AC-F1 | Take income by type, debts, savings, ages, price and tenure with visible defaults | MVP |
| AC-F2 | Name the binding limit (loan-to-value, an income ratio, tenure or cash) and write the sum in words | MVP |
| AC-F3 | Show a range, not one number, using a rate band and a stress rate | MVP |
| AC-F4 | Support joint borrowers with per-person age and income | MVP |
| AC-F5 | Show cash due at each milestone from the cost data | MVP |
| AC-N1 | Stamp every output with rules version, as-of date and "estimate, not approval" | MVP |
| AC-N2 | Load rules from versioned files with source and law, regulator, scheme or bank-practice label; golden-case tests; a rules calendar for expiring reliefs | MVP |
| AC-N3 | Work with no login and no phone number; keep inputs on the device until consent | MVP |

### Eligibility pre-check

| ID | Requirement | Priority |
|---|---|---|
| EP-F1 | Use national rules where they exist; show bank-by-bank criteria where they do not | MVP |
| EP-F2 | Constructive not-eligible state: which rule binds, by how much, what would change it, what to do next | MVP |
| EP-F3 | Never show "pre-approved" or "approved" without a lender-issued record | MVP |
| EP-F4 | Prompt for documents and credit-record readiness; surface government schemes | Next |
| EP-N1 | State plainly that the pre-check is not a credit check and uses no ID number | MVP |

### Rate and offer comparison

| ID | Requirement | Priority |
|---|---|---|
| RC-F1 | List products with date, source URL and an "Indicative" label | MVP |
| RC-F2 | Show structure, benchmark, spread, lock-in, penalty and fees; cost over the first five years | Next |
| RC-F3 | Neutral default sort; label any paid placement | MVP |
| RC-F4 | Refinance break-even including penalty and fee clawback | Next |
| RC-N1 | Freshness limit: hide or flag rates older than a set number of days | MVP |
| RC-N2 | Never present a promotional rate as the market rate | MVP |

### Application hand-off

| ID | Requirement | Priority |
|---|---|---|
| AH-F1 | Consent screen listing exact fields, lender and purpose | MVP |
| AH-F2 | Structured hand-off payload by signed webhook | Next |
| AH-F3 | Confirmation says who will contact, how and by when | MVP |
| AH-F4 | Warm hand-off to an agent or broker the user chose | Next |
| AH-N1 | No lender sees data before consent; withdrawal supported | MVP |

### Document checklist

| ID | Requirement | Priority |
|---|---|---|
| DC-F1 | Checklist personalised by employment type, residency and scenario | MVP |
| DC-F2 | Each item says why it is needed, what counts, how recent and where to get it | MVP |
| DC-F3 | Per-item status: not started, gathered, sent, accepted, re-requested | Next |
| DC-N1 | Default to checklist only; store documents only when needed, with a retention rule | MVP |

### Tracker and notifications

| ID | Requirement | Priority |
|---|---|---|
| TR-F1 | Stage model on the eight phases, with typical durations | MVP |
| TR-F2 | Owner on every status: borrower, bank, lawyer, developer or government | MVP |
| TR-F3 | Post-loan dates: reset, lock-in end, insurance, refinance window | MVP |
| TR-F4 | Lender-fed statuses by webhook | Later |
| TR-N1 | Label each status "reported by you", "reported by lender" or "estimated" | MVP |
| NT-F1 | Date-triggered reminders with quiet hours, frequency caps and one-tap unsubscribe | MVP |
| NT-N1 | No amounts on lock screens by default; approved, versioned templates | Next |

### Agent and developer features

| ID | Requirement | Priority |
|---|---|---|
| AD-F1 | Agent can attach a calculator to a listing and invite a buyer to a shared plan | Next |
| AD-F2 | Agent sees only what the buyer shares; no income details by default | MVP |
| AD-F3 | Developer launch pack with a progress-payment cash calendar | Next |
| AD-F4 | Disclose any referral reward paid to an agent | MVP |

### Lender admin, rate feeds, compliance and audit

| ID | Requirement | Priority |
|---|---|---|
| LA-F1 | Lender console to maintain product sheets with approval and effective dates | Next |
| LA-F2 | Lead dashboard with time-to-first-response shown | Next |
| LA-N1 | Data-processing agreement and service levels per lender | MVP |
| CA-F1 | Consent ledger: who, what, when, version, withdrawal | MVP |
| CA-F2 | Store rules version and input hash so any number can be explained later | MVP |
| CA-F3 | Versioned disclosure library per country, including who pays the portal | MVP |
| CA-F4 | Complaint intake and routing to the lender and the country's dispute scheme | MVP |
| CA-N1 | Incident plan built to the shortest breach clock across countries | MVP |
| CA-N2 | WCAG 2.2 AA for every loan flow | MVP |

## Recommendations

- **Inference:** Ship Wave 0 as an upgrade of the calculators already live, because it needs no lender and fixes the accessibility base.
- **Inference:** Treat consent as a product, not a checkbox: one lender per consent, a visible list of fields and a visible withdrawal control.
- **Inference:** Keep country rules in files with a source and a rule type, as the [calculator logic](/lending/kit-calculator-logic-explained) does. A second country is then data work.
- **Inference:** Rebuild the one distinctive Finance feature first: date-based refinance and rate-reset alerts.
- **Inference:** Suppress lender content on rental searches and for personas with no loan need.
- **Inference:** Put "who pays us" beside every offer, not in a footer.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| PropertyGuru Finance launch and close | Launched March 2020 in Singapore; closed 13 February 2025[^1][^2] |
| Volume arranged | More than S$6 billion by December 2023[^1] |
| Fintech and data result, 2023 | Revenue S$6.1 million; Adjusted EBITDA loss S$9.3 million[^1] |
| Home-seeker personas | 13: 4 yes, 6 maybe, 2 no, 1 not applicable to a portal loan offer |
| Journey data | 39 journeys, 374 stages in four countries, eight phases |
| Malaysia reported rejection | 31% to 45% in the RM500,001 to RM700,000 band, H2 2025[^4] |
| Thailand reported rejection | 40% in Q4 2024 and 45% in Q1 2025[^5] |

## What most people miss

- **The calculator is the easy part.** Of the regional bank tools opened for the [benchmark](/lending/kit-benchmark-tools), the simulate and apply steps sat on separate pages. The hand-off and the tracking are the design problem (**Inference**).
- **The cheapest asset is a date.** A lock-in end, a rate reset or an option expiry drives action. PropertyGuru Finance's archived page sold exactly that.[^13]
- **Free official tools set the bar.** In Thailand the central bank already publishes a free home-loan comparison.[^17] A portal cannot win there on a rate table alone.
- **No-loan users are a design case.** Retirees and renters are in the persona set because the right answer for them is often "you do not need a loan".
- **The revenue ceiling is low.** At most about 0.24% of arranged loan value was earned by the whole fintech line, so the economics depend on cost, not just volume.

## Questions this page answers

- What should a PropertyGuru loan tool do first?
- Which product model is the lightest way to add home loans to a property portal?
- Should a property portal become a lender?
- Which country should PropertyGuru start with for loans?
- What is in a minimum viable loan feature?
- What did PropertyGuru Finance do and why did it close?
- What requirements does a mortgage calculator and tracker need?
- What does PropertyGuru already have that a loan tool can use?
- How should a portal hand a buyer to a lender?

[^1]: PropertyGuru Group (SEC) — Form 20-F for the year ended 31 Dec 2023 (filed 2024-03-22; Wayback copy). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
[^4]: Malay Mail — Financing hurdles bite hard as Malaysians face rising loan rejections, slowing property sales, Rehda warns (2026-03-13). https://www.malaymail.com/news/malaysia/2026/03/13/financing-hurdles-bite-hard-as-malaysians-face-rising-loan-rejections-slowing-property-sales-rehda-warns/212485
[^5]: Bangkok Post — Mortgage rejection rates expected to remain high. https://www.bangkokpost.com/property/2999699/mortgage-rejection-rates-expected-to-remain-high
[^6]: Internet Archive — PropertyGuru Singapore new-launch project page, snapshot 8 Aug 2026. https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^7]: Apple — App Store: PropertyGuru Singapore (2026-11-03). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^8]: Apple — App Store: PropertyGuru Malaysia (2026-11-03). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^9]: PropertyGuru Malaysia — Home loan eligibility calculator FAQ (accessed 2026-11-03). https://www.propertyguru.com.my/mortgage/home-loan-eligibility-calculator
[^10]: Internet Archive — DDproperty Thailand mortgage calculators page, snapshot 27 Feb 2026. https://web.archive.org/web/20260227030843/https://www.ddproperty.com/en/property-mortgages-calculator
[^11]: W3C — Web Content Accessibility Guidelines (WCAG) 2.2: SC 1.4.4 Resize Text and SC 2.5.8 Target Size (Minimum) (2023). https://www.w3.org/TR/WCAG22/
[^12]: Competition and Consumer Commission of Singapore — Grounds of Decision, proposed acquisition of PropertyGuru by Hedychium (2024-12-06). https://isomer-user-content.by.gov.sg/45/a673033f-b6ef-45a8-aad0-ad8b953564b6/PropertyGuru%20Grounds%20of%20Decision.pdf
[^13]: Internet Archive — PropertyGuru Singapore mortgage page, snapshot 12 Jan 2024. https://web.archive.org/web/20240112204606/https://www.propertyguru.com.sg/mortgage
[^14]: SingSaver — Home loan hub (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^15]: PropertyGuru Group Malaysia agent site — index of product-update pages, including "Introducing loan referral rewards by PropertyGuru Finance" (Wayback CDX listing, accessed 2026-11-03). http://web.archive.org/cdx/search/cdx?url=myagentofferings.propertygurugroup.com/*&output=txt&fl=timestamp,original&collapse=urlkey
[^16]: iMoney — Home loan comparison, Malaysia (accessed 2026-11-03). https://www.imoney.my/home-loan
[^17]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (accessed 2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^18]: CheckDi — Home-loan comparison page (search extract crawled 2026-10-24). https://checkdi.com/th/home-loan/main?lg=en
[^19]: Redfin — Mortgage calculator (accessed 2026-11-03). https://www.redfin.com/mortgage-calculator
[^20]: Internet Archive — Domain Home Loans page, snapshot 27 Feb 2024. http://web.archive.org/web/20240227044806/https://www.domain.com.au/home-loans/
[^21]: Rightmove — Mortgage in principle (accessed 2026-11-03). https://www.rightmove.co.uk/mortgages/mortgage-in-principle
[^22]: Zillow Group — Q2 2026 earnings release, Exhibit 99.1 to Form 8-K filed 2026-08-05 (third-party mirror of the filing; primary SEC index blocked). https://last10k.com/sec-filings/zg/0001617640-26-000052.htm
[^23]: REA Group — Annual Report to shareholders 2026 (2026-08). https://cdn.rea-group.com/wp-content/uploads/2026/08/06082106/Annual-Report-to-shareholders-2026.pdf
[^3]: Internet Archive — Batdongsan.com.vn interest-rate and loan tool, snapshot 15 Nov 2023. https://web.archive.org/web/20231115061641/https://batdongsan.com.vn/ho-tro-tien-ich/ht-tinh-lai-suat
