---
title: "The portal metrics alphabet: ARPA, ARPL, EMS and the unit economics of a listing portal"
category: acronyms
slug: portal-metrics-alphabet
order: 6
summary: "The metrics a property portal reports, how they connect, and how PropertyGuru's own filings define them, from ARPA and renewal rate to Adjusted EBITDA, with the traps in comparing portals."
tags: [metrics, kpi, arpa, arpl, ebitda, unit-economics, cheat-sheet]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: high
---

## In one minute

- A listing portal earns from agents and developers, not from the millions who browse, so its useful KPIs are agent-side: [ARPA](/acronyms/arpa-average-revenue-per-agent), the [renewal rate](/acronyms/renewal-rate), agents, listings and, in Vietnam, [ARPL](/acronyms/arpl).
- Singapore ARPA was S$4,977 in FY2023, up 22%, while the renewal rate was 81% for the year and 75% in Q4.[^1] Average agents rose only 6.5% to 16,148, so price drove the growth ([details](/finance/kpis-and-unit-economics)).
- "Property seekers" are visits counted by Google Analytics, not people. [Engagement Market Share](/acronyms/ems) is a share of a peer basket measured by SimilarWeb.[^1]
- [Adjusted EBITDA](/acronyms/adjusted-ebitda) was S$18.9 million in FY2023, a 12.6% margin on S$150.1 million of revenue, on a definition that changed in 2023.[^1]
- PropertyGuru does not report leads, [CAC](/acronyms/cac-customer-acquisition-cost), [LTV](/acronyms/ltv-customer-lifetime-value), [NRR](/acronyms/nrr), [MRR](/acronyms/mrr) or [GMV](/acronyms/gmv). This page shows how to build proxies and label them as estimates.

## The metric families

| Family | Metrics | Does PropertyGuru report it? | Where defined |
|---|---|---|---|
| Reach | [MAU](/acronyms/mau), [DAU](/acronyms/dau), [WAU](/acronyms/wau), property seekers, [EMS](/acronyms/ems) | Visits and EMS only; no unique-user counts | Results release[^1] |
| Supply | Agents, listings | Yes, with company-specific counting rules | Results release[^1] |
| Monetisation | ARPA, ARPL, [ARPU](/acronyms/arpu), [ARPPU](/acronyms/arppu) | ARPA (Singapore) and ARPL (Vietnam) | Results release[^1] |
| Retention | Renewal rate, [churn](/acronyms/churn), NRR, [GRR](/acronyms/grr) | Renewal rate (Singapore) only | Results release[^1] |
| Recurring revenue | MRR, [ARR](/acronyms/arr-annual-recurring-revenue) | No; agent subscription revenue was 44.2% of FY2023 revenue | [Revenue breakdown](/finance/revenue-breakdown) |
| Acquisition | CAC, [CPL](/acronyms/cpl), [CPC](/acronyms/cpc), [CPA](/acronyms/cpa-cost-per-acquisition), [ROAS](/acronyms/roas), LTV | No | [Marketing metrics](/marketing/marketing-metrics) |
| Profit and cash | [EBITDA](/acronyms/ebitda), Adjusted EBITDA, [FCF](/acronyms/fcf) | Adjusted EBITDA and its margin; FCF is derived by this site | Results release[^1] |
| Experience | [NPS](/acronyms/nps), [CSAT](/acronyms/csat), [CES](/acronyms/ces) | Not disclosed | Research methods[^2][^3] |

## How PropertyGuru defines its terms

The company's results release sets out the definitions in its own words. In plain language:[^1]

- **Agents.** The average, over the period, of agents with a valid 12-month subscription at each month end. In Vietnam it counts agents who credit money to their account. An agent on several of the group's portals in one market counts once.
- **Listings.** Vietnam counts listings created in the month; other markets count the average monthly listings available. The Vietnam KPI sums listings created in the period and excludes promotional accounts.
- **ARPA.** Agent revenue divided by the average number of agents in the period.
- **ARPL.** Revenue divided by listings in the period. It fits Vietnam, where agents pay per listing.
- **Renewal rate.** Agents who renew an annual package divided by agents whose package came up for renewal.
- **Engagement Market Share.** The average monthly engagement of PropertyGuru's websites against a peer basket, where engagement is visits multiplied by time spent, from SimilarWeb.
- **Adjusted EBITDA.** A non-IFRS measure that starts from net profit or loss and adds back fair-value changes, finance costs, depreciation and amortisation, tax, one-off impairments, share-based pay, currency effects, acquisition costs and the cost of listing.

> **Definition:** "Property seekers" means the number of total visits to PropertyGuru's websites, based on Google Analytics data. The release footnote ties its 34 million figure to July to December 2023.[^1]

## How the metrics connect

The metrics are linked by simple arithmetic. These chains use FY2023 Singapore and Vietnam figures from [KPIs and unit economics](/finance/kpis-and-unit-economics).

| Step | Calculation | Result |
|---|---|---|
| Singapore agent revenue | S$4,977 ARPA x 16,148 average agents | About S$80.4 million |
| Expected agent lifetime | 1 / (1 - 0.81 renewal rate) | About 5.3 years |
| Revenue lifetime value | S$4,977 x 5.3 years | About S$26,200 before costs |
| Vietnam agent revenue | S$3.39 ARPL x 4.8 million listings | About S$16.3 million |

> **Estimate:** These chains are the author's arithmetic. The lifetime figure assumes the 81% renewal rate holds every year and ignores discounting and cost to serve, so treat it as an order of magnitude, not a company statistic.

## Reading portal metrics without being fooled

1. **Two agent counts.** The 2023 Singapore average was 16,148, the year-end figure in the results release was 16,424, and the annual report text gives 16,481. Use the table average for ARPA.[^1]
2. **Visits are not people.** A visit total cannot be compared with unique-user numbers from other companies.
3. **Percent versus percentage points.** A renewal rate that moves from 82% to 81% fell one [percentage point](/acronyms/pp-percentage-points), not 1%.
4. **Restated definitions.** From 2023 the company stopped adding back the ongoing cost of being listed, so FY2022 Adjusted EBITDA fell from S$14.5 million as first reported to S$3.3 million on the new basis ([profitability](/finance/profitability-and-cost-structure)).
5. **Seasonal quarters.** Q4 2023 ARPA was S$1,312. Multiplying a quarter by four overstates or understates the year, so compare [year over year](/acronyms/yoy).
6. **Different ARPAs.** SaaS companies often report [ARPA per account](/acronyms/arpa-average-revenue-per-account), which is not comparable with revenue per agent.
7. **Currency and units.** Results are in Singapore dollars while deal values are in US dollars, and tables may be in [thousands](/acronyms/thousands-000).

## What the numbers mean for a product or design team

| If you change | Watch | Why |
|---|---|---|
| Listing quality tools | Renewal rate, ARPA, enquiries per listing | Agents renew when listings perform |
| Agent dashboards and credits | Discretionary spend, which was S$55.6 million or 37.0% of FY2023 revenue | Credits and featured listings are the flexible part of revenue |
| Consumer search and filters | Visits, enquiries per visit | Visits are the reach figure, enquiries the value to agents |
| A mortgage tool | CPL, approved loans per lead, CAC | Funded loan value is the GMV analogue and is not reported |

## Key facts

| Fact | Detail |
|---|---|
| Singapore ARPA, FY2023 | S$4,977, up 22%; Q4 2023 S$1,312, also up 22%[^1] |
| Singapore agents at end of 2023 | 16,424[^1] |
| Singapore renewal rate | 81% for FY2023; 75% in Q4 2023[^1] |
| Revenue, FY2023 | S$150 million, up 11%[^1] |
| Adjusted EBITDA, FY2023 | About S$19 million, a margin of about 13% (12.6% on unrounded figures)[^1] |
| FY2024 guidance | Revenue S$165 million to S$180 million; Adjusted EBITDA S$22 million to S$26 million[^1] |
| Reach statement for July to December 2023 | Over 34 million property seekers, over 55,000 agents, more than 2.8 million listings[^1] |
| Revenue recognition | IFRS 15 recognises revenue as services are delivered, so annual subscriptions are spread over the term[^4] |

## What most people miss

- **The headline audience number counts visits.** "Over 34 million property seekers" reads like a headcount, but the definition is total visits for a stated window, so it cannot be used as a market of buyers.[^1]
- **Price carries the revenue.** Singapore agent numbers grew about 6.5% in 2023 while ARPA grew 22%, so the product's pricing power, not its audience, drove the year ([KPI details](/finance/kpis-and-unit-economics)).
- **Pay-per-listing markets carry volume risk.** Vietnam's ARPL rose 14% in 2023, but listings fell 37% and agent revenue fell 28.6% ([KPIs](/finance/kpis-and-unit-economics)).
- **The most useful numbers are not disclosed.** Leads per agent, acquisition cost, lifetime value and renewal by customer size are all missing, so any such figure on a slide is an estimate.
- **Experience metrics need method notes.** NPS correlates with perceived usability but is a weak diagnostic on its own, and Customer Effort Score grew out of research on service effort.[^2][^3]

## Questions this page answers

- What is ARPA and how does PropertyGuru calculate it?
- What is the difference between ARPA, ARPL and ARPU?
- Does "property seekers" mean unique people?
- What does Engagement Market Share measure?
- What is PropertyGuru's renewal rate, and is it the same as revenue retention?
- How did the Adjusted EBITDA definition change?
- Which portal metrics does PropertyGuru not report?
- How do I estimate customer lifetime value for an agent product?

[^1]: PropertyGuru Group — PropertyGuru Reports Fourth Quarter and Full Year 2023 Results (2024-03-01). https://www.propertygurugroup.com/newsroom/propertyguru-reports-fourth-quarter-and-full-year-2023-results/
[^2]: Nielsen Norman Group — Net Promoter Score (NPS) and the UX perspective (accessed 2026-11-03). https://www.nngroup.com/articles/nps-ux/
[^3]: Harvard Business Review — Stop Trying to Delight Your Customers (2010-07). https://hbr.org/2010/07/stop-trying-to-delight-your-customers
[^4]: IFRS Foundation — IFRS 15 Revenue from Contracts with Customers (accessed 2026-11-03). https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/
