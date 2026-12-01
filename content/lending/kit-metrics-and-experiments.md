---
title: "Metrics and experiments for a loan tool: funnel, guardrails, consented instrumentation, tests and public benchmarks"
category: lending
slug: kit-metrics-and-experiments
order: 6
summary: "The funnel from calculator use to drawdown, a north star and guardrail metrics, consented event design, twelve experiment ideas, fairness checks for tests and the few public benchmarks that exist, with gaps stated."
tags: [design kit, metrics, funnel, experiments, A/B testing, fairness, guardrails, benchmarks, instrumentation]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **The funnel has ten stages,** from first calculator input to a lender-reported drawdown. The first five are measured by the portal. The last five depend on lender data, which exists only after a partnership.
- **North star (Inference):** before lender data exists, "activated plans" (a saved plan plus one next step within seven days). Once a lender feed exists, "lender decisions per 100 consented hand-offs". Both count finished journeys, not raw leads.
- **Guardrails matter more than conversion.** Complaints, the gap between "likely eligible" and the lender's answer, time to first lender contact, unwanted contacts and data quality can each show harm that a rising conversion rate hides.
- **Public benchmarks are scarce.** No public figure was found for lead-to-application, calculator-to-lead, time to first response or online-form abandonment. The closest proxies are US closing rates (dated), developer-reported rejection rates in Malaysia and Thailand, and a few official counts.
- **Tests on financial products need fairness checks.** Segment outcomes by language, market and device (never protected attributes), pre-register guardrails, and never test removal of disclosures, pre-ticked consent or fake urgency.

## The funnel

| # | Stage | Event | Reported by | Notes |
|---|---|---|---|---|
| 1 | Tool viewed | `tool_viewed` | Portal | Entry point recorded: listing, search, guide, app |
| 2 | Calculator started | `calc_started` | Portal | First valid input |
| 3 | Result viewed | `calc_result_viewed` | Portal | Includes the binding limit and rules version |
| 4 | Plan saved | `plan_saved` | Portal | Needs an account; separate from sharing |
| 5 | Hand-off consented | `consent_given` | Portal | One lender per consent |
| 6 | Lender acknowledged | `lead_accepted` | Lender | Webhook receipt |
| 7 | Lender contacted the user | `lead_contacted` | Lender | Starts the response-time clock |
| 8 | Application submitted | `application_submitted` | Lender, or the user | Where no feed exists, ask the user |
| 9 | Decision | `decision_recorded` (approved, approved for less, declined) | Lender | Reason code where allowed |
| 10 | Drawdown | `loan_funded` | Lender | Needs a lender contract |

> **Caution:** Stages 6 to 10 cannot be measured without a lender partner. A user-reported proxy ("Did the lender contact you?") is useful for learning but must be labelled as self-reported and kept out of any fee calculation.

**Definitions to fix before launch**

- **Qualified lead:** a consented hand-off with a complete required-field set and a result of "likely eligible" or "possible with changes". It is a definition, not a promise.
- **Time to first contact:** the median and the 90th percentile of working hours between `consent_given` and `lead_contacted`.
- **Activated plan:** a saved plan plus at least one of: checklist item completed, hand-off consented, reminder set, within seven days of saving.
- **Complaint:** any user message to the portal or a lender-forwarded message that names a problem with an estimate, a contact or a disclosure.

## North star and guardrails

| Metric | Definition | Why it matters | Target |
|---|---|---|---|
| North star, interim | Activated plans per 100 plans saved | Counts users who move forward, not clicks | Set after baseline |
| North star, mature | Lender decisions (any outcome) within 30 days per 100 consented hand-offs | Rewards finished journeys, not approvals | Set after baseline |
| Complaints | Per 1,000 hand-offs, split by cause | The most direct harm signal | Must not rise when conversion rises |
| Calibration gap, optimistic | Share of "likely eligible" results later declined for a reason the estimate should have caught | Detects over-promising | Falling |
| Calibration gap, cautious | Share of "not eligible" results later approved | Detects over-conservatism and lost users | Falling |
| Time to first contact | Median and p90 | Slow contact loses the user and breaks trust | Agreed with each lender |
| Unwanted contacts | Contacts above the one agreed, or reports of calls after withdrawal | The "one enquiry, many calls" harm | Zero tolerance |
| Data quality | Share of results with complete inputs; share of rate rows within the freshness limit; estimate versus lender maximum loan, in absolute error | Wrong inputs make wrong numbers | Thresholds per country |
| Withdrawal rate | Consents withdrawn per 100 given | A falling rate with rising complaints is a warning | Monitor |
| Support load | Contacts per 1,000 plans | Shows confusing copy | Falling |
| Accessibility | Share of releases passing the WCAG 2.2 AA gate | Money forms must be usable | 100% |
| Stale-rules incidents | Count and time to fix | A wrong rule is a wrong number | Zero live beyond a day |

> **Insight:** The UK regulator's mortgage-and-open-finance work says success should be measured by whether consumers make informed decisions, find it easier to obtain a mortgage, receive appropriate support and can understand or challenge outcomes.[^1] That set of outcomes maps onto these guardrails better than any funnel rate does.

## Instrumentation under consent

**Rules (Inference)**

1. **No financial amounts in events.** Send bands (for example income in a range), flags and counts, never exact income, debt or price. Use a random user identifier, not an email or phone number.
2. **Consent tiers.** Strictly necessary operation; analytics (consent); marketing (separate consent). Where a country's rules require opt-in for analytics, default it off. Confirm each country with counsel ([cross-border data protection](/regulations/cross-border-data-protection-compared)).
3. **Keep third-party tools out of the loan funnel unless configured.** The group's web stack already sends events to customer-data and messaging tools ([architecture](/engineering/architecture-inferred)); the loan events need their own consent-aware pipeline.
4. **Separate the audit trail from analytics.** The consent ledger and calculation snapshots are records, not metrics ([data page](/lending/kit-data-and-integrations)).

**Event taxonomy**

| Event | When | Properties (no personal data) |
|---|---|---|
| `calc_result_viewed` | A result renders | `country`, `rulesVersion`, `limitedBy`, `rangeWidthBand` |
| `not_eligible_viewed` | A not-eligible state shows | `bindingRule`, `gapBand`, `leversShown[]` |
| `assumption_changed` | The user edits a default | `field`, `source` (default or user) |
| `consent_viewed` / `consent_given` | The consent card shows or is accepted | `lenderId`, `fieldsCount`, `noticeVersion` |
| `consent_withdrawn` | The user withdraws | `lenderId`, `daysSinceGiven` |
| `lead_sent` / `lead_accepted` / `lead_contacted` | Hand-off stages | `lenderId`, `elapsedBand` |
| `status_changed` | A tracker status moves | `stageId`, `reportedBy` |
| `checklist_item_completed` | An item is ticked | `ruleId` |
| `alert_sent` / `alert_opened` / `alert_snoozed` / `alert_unsubscribed` | Reminders | `templateId`, `channel` |
| `complaint_filed` | A user reports a problem | `category` |

## Experiment ideas

Each test needs a hypothesis, a primary metric and guardrails written before it runs. The persona presets below are input fillers, never inputs to what a lender sees.

| ID | Hypothesis | Variants | Primary metric | Guardrails |
|---|---|---|---|---|
| E1 | A rate band default beats one default rate | Band of three rates; single rate | Result views to plan saves | Calibration gap; complaints |
| E2 | A range is trusted more than a point estimate | Range; point | Plan saves; "why this number" opens | Support contacts |
| E3 | Persona presets help first-time users start | Blank form; presets (couple, upgrader, investor) | Calc started to result viewed | Fairness checks by market and language |
| E4 | Placement changes use | Listing-page card; sticky bar; after three listings viewed | Calc started per session | Page speed; complaints about nagging |
| E5 | An open "why this number" panel improves understanding | Closed; open | Time to first edit; support contacts | Drop-off |
| E6 | A lever list in not-eligible beats a generic message | Levers; generic | Return rate within seven days | Complaints; withdrawal |
| E7 | One lender per consent beats multi-select | Single; multi | Consent given | Unwanted contacts; withdrawal |
| E8 | "Who pays us" beside the button beats a footer | Beside; footer | Consent given | Complaints (must not rise) |
| E9 | Checklist before the result beats after | Before; after | Checklist items completed | Plan saves |
| E10 | A three-step reminder schedule beats two | 60, 30, 7 days; 30, 7 | Alert opened; unsubscribes | Unsubscribe rate |
| E11 | A neutral default sort by five-year cost changes choices | Lowest rate; lowest five-year cost | Consent given | Sponsored share; complaints |
| E12 | A three-date wizard fills the tracker | Wizard; empty state | Activated plans | Drop-off |

**Do not test:** removing a disclosure or the "estimate, not an approval" label; pre-ticked consent; fake urgency or countdowns; any wording implying approval; sponsored placement shown without a label. These are rules, not hypotheses ([UX patterns](/lending/kit-ux-patterns-and-microcopy)).

## Fairness checks for tests of financial products

**What the benchmarks say.** Singapore's central bank co-created four principles for data analytics and AI in financial decisions: fairness, ethics, accountability and transparency.[^2] The UK regulator expects firms to evidence outcomes, including for different customer groups.[^3] In the US, lenders must give specific reasons for a refusal.[^4] Outcome data in the US shows why monitoring matters: for conventional first-lien home-purchase loans in 2023, denial rates ranged from 5.8% for non-Hispanic White applicants to 16.6% for Black applicants, a context figure from another market and not a Southeast Asian benchmark.[^5]

**Checklist (Inference)**

- [ ] **Pre-register** the hypothesis, the primary metric, the guardrails, the stop rule and the run length.
- [ ] **Never use protected attributes** (race, religion, gender and similar) as test keys or inputs. Segment by market, language, device type and new versus returning users.
- [ ] **Check outcome shifts.** Does a variant change the share shown "not eligible", the range shown or the price level suggested, for any segment?
- [ ] **Check estimate errors by segment.** A variant that is accurate for one language or market and not another is a defect.
- [ ] **Hold back harm-prone tests.** No tests on consent defaults, sponsored order or approval wording.
- [ ] **Review any test that changes eligibility output** with compliance before it starts.
- [ ] **Allow rollback** within hours, and tell affected users if a variant misled them.
- [ ] **Log every test** with its decision, as the decision log does ([open questions](/lending/kit-open-questions)).
- [ ] **Keep small markets honest.** With little traffic, run longer, avoid peeking and report intervals.

## Public benchmarks and what they can and cannot tell you

All rows were read on 3 November 2026. Reliability: **A** regulator or statutory source; **B** industry body, research or reputable media quoting named data; **C** vendor claim. Definitions differ between sources, so none of these is a target.

| Metric | Value | Definition and period | Source | Reliability |
|---|---|---|---|---|
| US closing rate ("pull-through") | 75.3% all loans; 76.3% purchase; 74.6% refinance | Share of loan applications started 90 days earlier that closed; June 2021 report; the series was not found for later years | ICE Mortgage Technology via MortgageNewsDaily[^6] | B |
| US days to close | 49 days all loans; 51 purchase | Application to closing; June 2021 | Same[^6] | B |
| UK broker share of mortgage lending | 84% in 2022; forecasts of 89% (2024) and over 90% (2025) | Share of lending value through intermediaries; forecasts, not outturns | IMLA via trade press[^7] | B |
| Australia broker share | 76.0% in the December 2024 quarter (71.8% a year earlier) | Share of loans settled by leading aggregators against national housing finance | Mortgage and Finance Association of Australia[^8] | B |
| Malaysia loan rejection | 31% to 45% | Developers' reported rejection for homes priced RM500,001 to RM700,000, H2 2025; 72% of 166 developers cited financing issues; take-up fell to 21% from 38% | Malay Mail, quoting a developers' association[^9] | B |
| Malaysia household credit context | Median DSR 41% on newly approved loans against 33% outstanding; impairment 1.1% | First half of 2025 | Bank Negara Malaysia[^10] | A |
| Malaysia guaranteed first-time loans | 93,231 applications approved; RM22.14 billion | Cumulative since 2008 to 31 July 2025 | Minister's statement via media[^11] | B |
| Thailand loan rejection | 40% (Q4 2024), 45% (Q1 2025); 65% to 70% for homes under THB 3 million (Q4 2024) | Developers' association survey, average rejection | Bangkok Post and Nation Thailand[^12][^13] | B |
| Vietnam social-housing credit | 39% committed and 11.2% disbursed | Credit package, as of 31 July 2026 | State Bank report to the National Assembly, via a news portal[^14] | B |
| Indonesia mortgage share | 70.88% | KPR share of home-purchase financing in the primary market, Q4 2025 | Bank Indonesia[^15] | A |
| Indonesia subsidised mortgage disbursement | 270,985 units; Rp33.66 trillion | Government-backed scheme to 22 December 2025 | Antara[^16] | B |

> **Check:** The Malaysian and Thai rejection figures come from developer surveys that may not be representative, and a ratio computed from central-bank loan values by research houses was found only in snippets, so it is not used here.

**No public benchmark was found for:** lead to application; calculator to lead; time to first response to a lead; online mortgage-form abandonment (two sites quoted figures with no method and were excluded); lead-gen leads to funded loans; the share of loans through brokers in Singapore and Malaysia; mortgage-specific complaint counts from Singapore's FIDReC and Malaysia's financial ombudsman (the annual reports could not be read); any conversion disclosure from Zillow, Rocket, Better or LendingTree in the pages read.

**What the proxies are good for:** setting the first scenario (a quarter to a half of applicants may be rejected in some price bands), and for choosing the calibration metric. They are not conversion targets.

## Recommendations

- **Inference:** Fix definitions (qualified lead, activated plan, complaint) in one document before any dashboard is built.
- **Inference:** Start the baseline in Wave 0, before any lender is connected, using only portal-side stages 1 to 5.
- **Inference:** Put the calibration gap on the weekly dashboard next to conversion.
- **Inference:** Agree lender response-time commitments in the contract and measure them.
- **Inference:** Keep a single experiment log with fairness checks and owner sign-off.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| Funnel | 10 stages; 5 portal-measured, 5 lender-dependent |
| US closing rate (dated) | 75.3% for applications started 90 days earlier, June 2021[^6] |
| Malaysia reported rejection | 31% to 45% in one price band[^9] |
| Thailand reported rejection | 40% to 45% on average[^12] |
| Vietnam social-housing disbursed | 11.2% as of 31 Jul 2026[^14] |
| Indonesia KPR financing share | 70.88% of primary-market purchases[^15] |
| Public benchmark for calculator-to-lead | None found |

## What most people miss

- **A rising conversion rate can hide harm.** The calibration gap and complaints are the check.
- **The most-quoted funnel numbers are old or foreign.** The US closing rate is from 2021, and the Southeast Asian proxies are developer surveys.
- **Stage 6 to 10 data belongs to lenders.** Without contracts, the funnel stops at the hand-off.
- **Withdrawal is not failure.** A one-tap withdrawal that gets used shows consent works.
- **Small markets need patience.** Few leads mean longer tests and wider intervals.

## Questions this page answers

- What metrics should a mortgage tool on a property portal track?
- What is a good north-star metric for a loan feature?
- What guardrail metrics stop a loan funnel from causing harm?
- How should a loan tool collect analytics under consent?
- What A/B tests should a mortgage calculator run?
- How do you check fairness in A/B tests for financial products?
- What are typical mortgage lead-to-close rates?
- What mortgage rejection rates have been reported in Malaysia and Thailand?
- Which funnel metrics have no public benchmark?

[^1]: Financial Conduct Authority — Mortgages and open finance policy sprint (2026-09-03). https://www.fca.org.uk/publications/research/mortgages-open-finance-policy-sprint
[^2]: Monetary Authority of Singapore — Veritas initiative and the FEAT principles (accessed 2026-11-03). https://www.mas.gov.sg/schemes-and-initiatives/veritas
[^3]: Financial Conduct Authority — Price and value outcome: good and poor practice update (published 2024-09-16, updated 2026-07-10). https://www.fca.org.uk/publications/good-and-poor-practice/price-value-outcome-good-poor-practice-update
[^4]: Consumer Financial Protection Bureau — Regulation B, section 1002.9: notifications (US; benchmark only). https://www.consumerfinance.gov/rules-policy/regulations/1002/9/
[^5]: Consumer Financial Protection Bureau — Summary of 2023 data on mortgage lending (HMDA; US context only). https://www.consumerfinance.gov/data-research/hmda/summary-of-2023-data-on-mortgage-lending/
[^6]: MortgageNewsDaily — ICE Origination Insight Report coverage (2021-08-10). https://www.mortgagenewsdaily.com/news/08102021-ice-origination-report
[^7]: Financial Reporter — Intermediary market share to rise to 89% in 2024: IMLA. https://www.financialreporter.co.uk/intermediary-market-share-to-rise-to-89-in-2024-imla.html
[^8]: Mortgage and Finance Association of Australia — More Australians turn to mortgage brokers for expert home loan guidance. https://www.mfaa.com.au/news/more-australians-turn-to-mortgage-brokers-for-expert-home-loan-guidance
[^9]: Malay Mail — Financing hurdles bite hard as Malaysians face rising loan rejections, slowing property sales, Rehda warns (2026-03-13). https://www.malaymail.com/news/malaysia/2026/03/13/financing-hurdles-bite-hard-as-malaysians-face-rising-loan-rejections-slowing-property-sales-rehda-warns/212485
[^10]: Bank Negara Malaysia — Financial Stability Review, first half of 2025, press release. https://www.bnm.gov.my/-/fsr25h1-pr
[^11]: Asia Lifestyle Magazine — Over 93,000 homebuyers benefit from the housing credit guarantee scheme (2025). https://www.asialifestylemagazine.com/over-93000-homebuyers-benefit-from-housing-credit-guarantee-scheme/
[^12]: Bangkok Post — Mortgage rejection rates expected to remain high. https://www.bangkokpost.com/property/2999699/mortgage-rejection-rates-expected-to-remain-high
[^13]: The Nation Thailand — Property market commentary on mortgage rejection (accessed 2026-11-03). https://www.nationthailand.com/blogs/business/property/40060924
[^14]: Vietnam.vn — State Bank reports progress of the VND 120,000 billion social-housing credit package (2026). https://vietnam.vn/en/ngan-hang-nha-nuoc-bao-cao-tien-do-giai-ngan-goi-120-000-ti-cho-nha-o-xa-hoi
[^15]: Bank Indonesia — News release on the Residential Property Price Survey, Q4 2025. https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_283226.aspx
[^16]: ANTARA — BP Tapera: FLPP disbursement in 2025 the highest in history. https://www.antaranews.com/berita/5319397/bp-tapera-sebut-penyaluran-flpp-tahun-2025-tertinggi-sepanjang-sejarah
