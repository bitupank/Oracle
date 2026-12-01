---
title: "Methodology and limits: how this was built and where it is weak"
category: start
slug: methodology-and-limits
order: 4
summary: "How the Oracle was researched, what counts as evidence, what was blocked or impossible, how to verify anything that matters, and the known weak spots."
tags: [methodology, limits, evidence, sources, ethics, privacy]
countries: [ALL]
asOf: 2026-11
confidence: high
---

## In one minute

- This is an **independent case study** assembled from public sources on 3 November 2026. It is not written, reviewed or endorsed by PropertyGuru, and it contains no internal data.
- Research was done by a team of parallel research agents, each given a topic, an evidence standard and a file format. Every page was then checked for structure, citations and broken internal links. **A language model drafted the prose, so a person should verify any fact before it is used in a decision.**
- Every number, date, name and rule carries a numbered source. Anything we could not source is marked **Not disclosed**, and our own reasoning is labelled **Inference** or **Estimate**.
- PropertyGuru's consumer websites and most rivals' sites **block automated browsers** with Cloudflare. We did not try to bypass that. Instead we used archived page copies, public stylesheets, regulators, filings, store listings and the press. Pages that depend on this say so.
- Biggest gaps: no hands-on walk-through of the live product or native apps, no real-user speed data, no interviews, no internal data, and thin primary evidence for Thai, Vietnamese and Indonesian law.

## What counts as evidence here

| Label | Meaning | How to treat it |
| --- | --- | --- |
| **Fact** (sourced, unlabelled prose with a numbered source) | A statement from a filing, regulator, company release, official statistic or reputable publication | Reliable to the extent of the source. Check the source date. |
| **Estimate** | A third-party figure, or our arithmetic with the method shown | Directional. Do not quote without the method. |
| **Inference** | Our reasoning that goes beyond what the sources say | A hypothesis to test, not a finding. |
| **Not disclosed** | The information is not public | We do not guess. Ask the company. |
| **Check** | A lead worth confirming | Treat as unverified. |

Each page also shows an overall **confidence** rating (high, medium or low) and an **As of** date. Source types are grouped on the [Sources page](/sources). Primary sources (filings, regulators, company documents) are preferred; media and law-firm summaries are used where nothing better is public and are flagged as secondary.

## How the research was done

1. **Scoping.** We defined 16 categories and more than 110 planned pages, with fixed page names so the whole site could be written in parallel.
2. **Parallel research.** Specialist agents each owned one area (company, finance, business and sales, operations and marketing, Singapore law, regional law, competitors, countries, personas, app and customer voice, engineering, glossary, then lending for each of the five countries, a loan-tool design kit and the acronym sets). Each was instructed to open every source it cited, to paraphrase rather than copy, to write in plain language and to flag any source it could only read as a search excerpt or cached copy.
3. **Measurement.** The design, accessibility, performance and front-end pages rest on our own measurements of archived pages, described below.
4. **Integration checks.** `npm run check` parses every page for front matter, required sections, citation numbering, leftover placeholders and internal links, and validates every data file. A search index is built from the pages, and the Oracle is tested with real questions.
5. **Corrections.** Where a research agent found that our own brief was wrong (for example, that iProperty Malaysia is a PropertyGuru brand, not a rival), the correction was propagated to every affected page.

## How updates are made

The first full research pass was on 3 November 2026. On 24 November 2026 the facts that move fastest were checked again, area by area: policy and loan rates, laws and tax rules, market data, PropertyGuru's own news and its competitors.

- **A delta, not a rewrite.** Researchers read the existing pages, looked only for what had changed or become wrong, opened every source and edited the pages in place. A page that changed shows an "Updated" tag next to its date.
- **A change log.** Every change is recorded with its date, a plain-language summary, why it matters, the pages it touched and its sources. The log feeds the [What's new](/start/whats-new) page, the search index and the downloadable knowledge base.
- **Honest "no change".** Facts that were checked again and are still right are listed as such. Leads that could not be confirmed are listed separately and are not used as facts anywhere.
- **What a refresh does not do.** It is not a new audit. The design audit still rests on archived snapshots, the personas are unchanged, and the calculator engine is unchanged: only its rule files change when a rule or a rate does.

## What was blocked, and what we did instead

| Blocked or unavailable | What happened | Substitute used |
| --- | --- | --- |
| PropertyGuru consumer sites and most rivals | A Cloudflare managed challenge returns HTTP 403 to scripts and an endless "verifying" page to embedded browsers | Internet Archive snapshots (2026), public CDN stylesheets, regulators, filings, store listings. **No bypass attempts.** |
| SEC EDGAR for automated tools | HTTP 403 | Archived copies and company-published releases |
| Similarweb and similar traffic panels | Blocked or paywalled | Chrome UX Report rank buckets where available; otherwise "Not disclosed" |
| Google PageSpeed Insights | Daily quota exhausted | A script is included so anyone with a free API key can run it |
| PropertyGuru help centre and policy pages | Blocked | Archived copies and search excerpts, flagged on each page |
| Native iOS and Android apps | Cannot be installed or run here | Store listings, screenshots, release notes and public reviews; no hands-on claims |

## How the design audit was done

- **Pages:** nine archived pages (Singapore and Malaysia home, search results, rental results, a new-launch project page, an agent profile, a guides hub, a listing and a new-launch search), each captured at desktop (1,440 px) and mobile (390 px) widths, 18 runs in total.
- **Rendering:** archived HTML was rendered locally with scripts and trackers blocked. Static CSS, fonts and images came from PropertyGuru's public CDN.
- **Measurement:** axe-core 4.14 for accessibility, DOM counts for structure and touch targets, the 31 production stylesheets for tokens, and the page's own embedded data for feature flags and component names.
- **Privacy:** agent names, photos and licence numbers, and listing photos, are blurred in every published screenshot. No named individual is profiled.
- **Reproducibility:** the capture, anonymise and annotate scripts live in `tools/audit` in the project. They run on any page the Internet Archive has captured.

## How the lending section and the acronyms were built

- **Rules as data.** For each country, the lending rules (income ratios, loan-to-value tiers, tenure and age limits, rates, taxes and fees, schemes, lenders, credit bureaus, complaints bodies) are held in a JSON file with a source and an "as of" date on every item. The calculators, rate tables and fee tables are generated from those files, so a number can only appear in a tool if it is also in the data.
- **Law versus practice.** Each rule is labelled **law**, **regulator rule**, **government scheme** or **bank practice**. Many limits people quote (for example some debt-service caps) are lender practice, not regulation.
- **Journeys.** The step-by-step journeys list typical durations and deadlines relative to the stage start. They show the usual path, not a promise, and each stage cites the rule behind it.
- **Checks.** A validator rejects rule files with missing sources, impossible ratios, unknown benchmark references or malformed bands. The calculation engine has automated tests for amortisation, rule matching, tenure and age limits, duty bands and refinancing.
- **Indicative rates.** Lender rates are read from public lender or regulator pages and dated. They are examples, not offers, and are never presented as "the market rate".
- **Local-language terms.** Local terms are given in their own script with a plain gloss and were checked against an official or lender page where one could be read.
- **Acronyms.** Each entry has an expansion, a plain meaning, a usage sentence and a "why it matters" line; regulators, laws, taxes and rules cite an official source. Letters with several meanings are separate entries, linked as "same letters, other meanings". The page for an acronym lists where this site uses it, found by scanning the pages.
- **Persona scenarios.** Calculator scenarios for personas are **illustrative**, anchored in public statistics, and labelled as such.

## Double-check list from the lending research

The researchers who built each country's lending pages listed what they could only read indirectly, what they could not find, and what to confirm first. These are the main items as of 3 November 2026. Each one is also marked on the page where it applies.

### Singapore
- **Read indirectly:** MAS and HDB pages blocked automated access, so they were read through the Internet Archive and search extracts. SORA comes from a mirror, and only the DBS and UOB rate pages were read directly.
- **Not found:** mortgage-reducing and fire insurance premiums, how long a letter of offer stays valid, credit-bureau fees and Islamic finance. Legal fees, valuation fees and deposits are estimates.
- **Check first:** MAS Notices 632 and 645 of August 2025, which were not fully read.

### Malaysia
- **Not found:** the text of the responsible-financing policy document, Maybank and Bank Islam product disclosure sheets, quit rent, land-office and state-consent fees, the primary terms for civil-servant loans (LPPSA), NAPIC 2025 figures and the status of the Real Property Development Bill.
- **Open legal questions:** whether recommending a loan counts as financial advice under the Financial Services Act, whether Bank Negara has finalised its open-finance rules, and the anti-money-laundering duties of portals.
- **Check first:** the debt-service caps, which are bank practice and not law; the foreigner margin (Bank Rakyat, 80% plus 5%); the legal-fee scale for sales under the Housing Development Act; and the Budget 2027 first-home stamp-duty exemption, which was a proposal and not law on 3 November.

### Thailand
- **Read indirectly:** the SCB, Krungsri, Bangkok Bank and Krungthai product pages were blocked, and KBank and ttb were read through Wayback and search extracts.
- **Not found:** any loan-broker or comparison-site licence (a gap, not proof there is none), a published stress rate, and the maximum term for the Government Savings Bank. The only debt-service source is one LH Bank explainer.
- **Check first:** the loan-to-value relaxation window (1 July 2026 to 30 June 2027), the conditions for the 0.01% transfer and mortgage fees, the mortgage-insurance rules and premiums (practitioner sources only), the foreign-lender terms and the USD 50,000 foreign-exchange threshold, and the KBank, GHB and ttb rate tables.

### Vietnam
- **Read indirectly:** Circular 39 Article 8(5) to (6) on refinancing, from poor text recognition of image-only PDFs; the VBSP 5.4% rate, from a secondary source; and the Penal Code Article 201 penalties, from law-firm blogs.
- **Not found:** the 2% transfer-tax floor in Decree 253/2026 was not read, no rule on loan-referral fees was found, and commercial-bank loan-to-value and tenor for social housing were not found.
- **Check first:** the refinancing rules for home loans, where the researcher's own inference is labelled.

### Indonesia
- **Read indirectly:** ojk.go.id and the land agency's sites were unreachable, so those items rest on search extracts.
- **Not researched:** sharia margins, insurance premiums, the stepped FLPP rate, local BPHTB waivers, portal commission and e-KYC rules, whether the consumer dispute body accepts bank-loan disputes, and auction challenges.
- **Check first:** BCA's 11% floating rate, the FLPP stepped-rate scheme, whether the Kepmen 1241 price floors are still current, how the BPHTB waiver is applied, and whether a mortgage-only comparison tool must register as an aggregator.

### Design kit and glossary
- **Not found:** Singapore's credit-bureau fee, the MAS Notice 626 reliance point, Bank Negara's outsourcing rule, NDID and Dukcapil onboarding for a portal, and Vietnam's 2025 sensitive-data list. No public lead-to-close benchmark for Southeast Asia exists, and the kit says so.
- **Check first:** local-language terms marked with a dagger (†) need a native-speaker review before any screen uses them; whether Bank Negara's indicative lending rate means a standard housing loan; the Zillow Q2 2026 figures, which come from a third-party mirror; and the UK and Australia commission claims, which rest on weak sources.

## Personas, quotes and illustrations

- Personas are **proto-personas** built from regulator statistics, published research and public job descriptions. They are not interview findings. Names are fictional and every quote is labelled "Illustrative composite".
- Portraits are AI-generated illustrations of fictional people. They are not photographs and do not depict real individuals.
- Internal-team personas are inferred from public job descriptions and say so.

## Known weak spots

- **Archived snapshots are not the live product.** Layouts, flags and prices change often. The snapshot dates are on the pages.
- **Secondary sources for law.** For Thailand, Vietnam and Indonesia, several rules rest on law-firm summaries rather than statute text. Each such page says so. Always confirm with the official source and a local lawyer.
- **Third-party and self-reported numbers.** Competitor figures (for example a rival's self-reported revenue) and traffic buckets are indicative.
- **Language-model drafting.** Prose was drafted by models and checked structurally, not line by line by a human. Treat surprising claims as leads until you open the cited source.
- **Lending rules move.** Loan limits, duties and rates change often and differ by property type and buyer. The calculators and tables are illustrations as of their stated dates, not approvals, offers or advice. Several Thai, Vietnamese and Indonesian points rest on law-firm and lender summaries.
- **Counts of changing things.** Agent registers, app ratings and rankings move daily.
- **Judgement scores.** The design scorecard and threat levels are the authors' judgements with reasons shown, not measurements.

Every one of these caveats is also marked on the page where it applies, with a coloured label (To verify, Not disclosed, Estimate, Inference, Caution). The [confidence ledger](/start/confidence-ledger) gathers all of them in one searchable list, so you can see the weakest claims on the whole site at a glance and check the ones that matter to you.

## How to check or correct a fact

1. Open the numbered source under the claim and check the date and wording.
2. If the claim is labelled Inference or Estimate, ask which inputs it depends on and whether you hold better ones.
3. For laws and taxes, open the official page named in the source.
4. If you find an error, fix the Markdown page in `content/` (or the JSON in `data/`) and run `npm run build`. Everything else, including the search index, regenerates.

## What most people miss

- **The blocking is itself a finding.** Large portals protect listings from scraping aggressively, which shapes what researchers, competitors and AI tools can know about them. See [front-end evidence](/engineering/frontend-evidence).
- **Most of the knowledge here is public but scattered.** The value is in joining filings, regulator data, archived pages and measurements, not in any single secret source.
- **The honest answer is often "Not disclosed".** Pricing, churn, cohort retention, NPS and traffic by channel are not public. Finance and sales pages list the questions to ask the company.

## Questions this page answers

- How was this knowledge base built?
- How reliable is this information?
- Why does the design audit use archived pages?
- Did you scrape PropertyGuru's website?
- Are the personas based on real interviews?
- Are the portrait images photographs of real people?
- What are the limits of this case study?
- How do I verify or correct a claim?
