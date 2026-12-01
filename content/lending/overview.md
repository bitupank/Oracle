---
title: "Loan support at a glance: why it matters and how to use this section"
category: lending
slug: overview
order: 1
summary: "Why a property portal wants to offer loan support, what PropertyGuru tried before, what this section contains for each country, and how designers, product managers, engineers and lawyers should use it."
tags: [loans, mortgages, PropertyGuru Finance, overview, design kit, lending]
countries: [SG, MY, TH, VN, ID]
asOf: 2026-11
confidence: medium
---

## In one minute

- **The plan.** PropertyGuru is planning to add loan support (this comes from the project brief and is not announced in the public sources used here). This section is the resource pack for designing and building it, country by country.
- **It has tried this before.** PropertyGuru Finance launched in Singapore in March 2020, matched buyers with bank mortgages for a commission, and had arranged loans "in excess of S$6 billion" by the end of 2023. The group closed it on 13 February 2025 with two other units.[^1][^2]
- **The money was thin.** In 2023 the whole "fintech and data" segment earned S$6.1 million of revenue and lost S$9.3 million at Adjusted EBITDA.[^1] A new attempt must say what is different.
- **What is here.** Plain-language basics, 35 country pages (five countries, seven topics each), working calculators that also tell a buyer who may buy what, a journey explorer with about 50 journeys, a loan tracker, rate, fee and lender tables, persona analysis, a design kit, five lending infographics and downloadable data.
- **How to start.** Read [how a home loan works](/lending/how-mortgages-work), compare countries in the [country comparison](/lending/country-comparison), then open the tool or the country page you need.

## Why loans matter to a property portal

A portal sees buyers at the moment they have a price in mind and no financing plan. Lenders want qualified buyers and pay for them, and buyers want to know early whether they can afford what they are looking at. **Inference:** that is the logic behind most portal-finance products.

PropertyGuru's own filings show how the money worked: banks paid a commission for each successful loan and also bought advertising, and the company planned to cross-sell insurance.[^1] The mortgage commission was never reported alone, so its size is **not disclosed**.[^1] The full story is on [PropertyGuru Finance and the mortgage business](/business/fintech-and-mortgages).

## What the section contains

| Part | What you get | Where |
|---|---|---|
| Basics | How a loan works, the maths in plain words | [How a home loan works](/lending/how-mortgages-work) |
| Compare | The five markets side by side | [Country comparison](/lending/country-comparison) |
| Country pages | Market and lenders, rules and ratios, costs and taxes, journeys, tracking, consumer protection, rules for a lending portal | One set per country, listed in the sidebar |
| Tools | Calculators, journey explorer, loan tracker | [Calculators](/lending/calculators), [Journeys](/lending/journeys), [Tracker](/lending/tracker) |
| Reference | Rates and benchmarks, fees and taxes, lenders and schemes | [Rates](/lending/rates-and-benchmarks), [Fees](/lending/fees-and-taxes-explorer), [Lenders](/lending/lenders-and-schemes) |
| People | How each persona would handle a loan offer | [Persona loan matrix](/lending/persona-loan-matrix) |
| Data | The rule files, journeys and persona scenarios as JSON, plus the calculation engine | [Data downloads](/lending/data-downloads) |
| Pictures | Loan length versus cost, where each payment goes, what it costs to buy, lending limits and journey length | [Infographics](/infographics/index) |
| Design kit | Brief, data and integrations, UX patterns, tracker design, benchmarks, [portal rules compared](/lending/kit-portal-rules-compared), metrics, risks, open questions, local language | Pages whose names start with "Kit" |

## Five markets, five different problems

- **Singapore** is PropertyGuru's home market and the one it has tried before. Public housing and private property follow different rules, and the regulator's income and loan-to-value limits are central to every offer.
- **Malaysia** has two PropertyGuru-group portals and a split between conventional and Islamic financing. Many "rules" are bank practice rather than law, so the distinction matters in the data.
- **Thailand** depends on macroprudential loan-to-value measures that have been tightened and relaxed, and on government banks.
- **Vietnam** mixes bank credit-room limits, off-plan purchases with staged payments, and new land, housing and real-estate laws.
- **Indonesia** is a market PropertyGuru exited in 2023, with an established mortgage ecosystem (KPR, subsidised and market loans) that rival portals already serve. It is useful as a comparison and a template.

> **Check:** These five summaries are orientation only. The country pages give the sourced detail and the effective dates, and may correct them.

Each country page set follows the same seven headings so the markets can be compared. Numbers carry an effective date and a label for whether they are law, a regulator's rule, a government scheme or bank practice.

## How to use it by role

- **Designers:** start with the [UX patterns and microcopy](/lending/kit-ux-patterns-and-microcopy), the [tracker design](/lending/kit-tracker-design) and the [journey explorer](/lending/journeys). Use the persona matrix to choose scenarios.
- **Product managers:** read the [design brief](/lending/kit-design-brief), the [open questions](/lending/kit-open-questions), [portal rules compared](/lending/kit-portal-rules-compared) and each country's "rules for a lending portal" page.
- **Engineers:** read [how the calculators work](/lending/kit-calculator-logic-explained) and the [data and integrations](/lending/kit-data-and-integrations) page. The rules are JSON files that you can reuse.
- **Lawyers and compliance:** go to [portal rules compared](/lending/kit-portal-rules-compared), each country's consumer-protection and "rules for a lending portal" pages, then the [risks and guardrails](/lending/kit-risks-and-guardrails).
- **Analysts:** use the comparison, rates and fee tables, and the acronym explorer to decode lender and regulator documents.

## What this section is not

> **Caution:** It is information, not legal or financial advice, and the calculators are illustrations, not approvals. Rules change and banks apply their own checks. Every rule shows its source and date so a reader can confirm it with the regulator or the lender.

> **Not disclosed:** PropertyGuru has not published its loan plans. Nothing here describes an actual product or partner. Where this section says how a tool could work, it is marked **Inference**.

## What most people miss

- **The last attempt was a business of many small parts.** Loan referrals, insurance referrals and lender advertising sat in one reporting line with data products, so the true economics of mortgages are unknown.[^1]
- **Rules are a moving target.** Singapore alone changed loan and duty rules many times between 2009 and 2026; see the [cooling-measures timeline](/regulations/singapore-cooling-measures-timeline). A loan tool is a rules-maintenance product as much as a design one.
- **"Law" and "bank practice" look alike on a rate sheet.** A Malaysian debt-service cap that a bank applies is not a regulation. A tool that shows the label is more trustworthy and easier to keep correct.
- **Closing Finance did not close the question.** The same group still owns the portals where buyers meet prices. The decision to return is a product and risk decision, not only a business one.

## Questions this page answers

- Is PropertyGuru planning to offer loans?
- What happened to PropertyGuru Finance?
- How much did PropertyGuru Finance earn?
- Why would a property portal offer mortgages?
- What does the Loans and mortgages section cover?
- Where do I start if I am designing a loan tool?
- Which countries does the lending section cover?

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for the year ended 31 Dec 2023 (filed 2024-03-22; Wayback copy). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
