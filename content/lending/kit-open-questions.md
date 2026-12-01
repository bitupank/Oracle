---
title: "Open questions and decision log for the loan tool: partner or build, licensing, country order, revenue and data"
category: lending
slug: kit-open-questions
order: 8
summary: "The product decision log: 14 open decisions (partner or build, licensing, country order, revenue, data sharing, agents, foreign buyers, localisation) with a recommended option and the evidence still needed."
tags: [design kit, decision log, open questions, strategy, licensing, revenue model, data sharing, localisation]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **Fourteen decisions are open.** Five block the build (partner or build, licensing stance, first countries, data sharing, revenue model). The rest can follow the first release.
- **Every recommendation here is an Inference.** It rests on the site's research, not on PropertyGuru's internal data. PropertyGuru has not published what its mortgage unit earned per loan, which banks it worked with or what its calculators convert to ([fintech and mortgages](/business/fintech-and-mortgages)). That internal evidence is the biggest gap.
- **The shortest summary:** partner rather than build; launch calculators, a tracker and a consented referral; start in Singapore and Malaysia; share data only per lender with explicit consent; do not pay agents for loan referrals at launch; and treat foreign buyers as a cash-first case.
- **Each row says what would change the answer.** A decision is only ready when the "evidence still needed" column is closed or accepted as a risk.
- **Reversibility differs.** Naming, copy and sorting are easy to change; licences, lender contracts and data-sharing terms are not.

## The log at a glance

| ID | Decision | Recommended option (Inference) | Reversible? | Needed by |
|---|---|---|---|---|
| D1 | Partner or build | Partner with licensed lenders; build only the tools | Partly | Before build |
| D2 | Licensing stance | No lending or broking licence at launch; counsel sign-off per country | Hard | Before build |
| D3 | Country order | Singapore and Malaysia, then Thailand and Vietnam; Indonesia later | Easy | Before build |
| D4 | Revenue model | Capped fee per consented, qualified lead; no loan-size commission | Partly | Before first lender deal |
| D5 | Data sharing with lenders | Per-lender consent, listed fields, one contact | Hard | Before first lender deal |
| D6 | Agents' role | Progress view only; no loan-referral rewards at launch | Easy | Before MVP |
| D7 | Developers' role | Payment-schedule planner for launches; show all lenders | Easy | Before wave 2 |
| D8 | Foreign buyers | Cash-first view; loan optional; ask residency early | Easy | Before MVP |
| D9 | Localisation | Local language first in Thailand and Vietnam; Malay and English in Malaysia | Partly | Before wave 2 |
| D10 | Islamic financing | Show conventional and Islamic products side by side, with their own terms | Easy | Before Malaysia launch |
| D11 | Rate data | Dated public data with an "Indicative" label; official feed where one exists | Easy | Before MVP |
| D12 | Identity and income checks | None in MVP; optional Singpass MyInfo later | Easy | Before wave 1 |
| D13 | Naming and brand | A neutral "home loans" name; do not revive "PropertyGuru Finance" | Easy | Before MVP |
| D14 | Human support | A small guidance team that explains the tool but does not advise | Partly | Before MVP |

## D1: Partner or build

**Options.** (a) Partner: referral and comparison first, embedded lender flows later. (b) Build an advisory team, as PropertyGuru Finance did. (c) Become a lender.

**Recommendation.** (a). PropertyGuru Finance arranged more than S$6 billion of Singapore mortgages by December 2023, yet its fintech and data line lost S$9.3 million in 2023 and the unit closed on 13 February 2025.[^1][^2] Others run the lighter models: SingSaver hands users to an advisory partner and says the banks pay the fee;[^3] Redfin says its lending products come from an affiliated lender;[^4] Rightmove says a lender partner pays it a fee based on a percentage of the loan.[^5] Singapore's portal-rules page reaches the same view: calculators, a tracker and link-outs, then a consented referral to one licensed partner ([Singapore portal rules](/lending/singapore-rules-for-a-lending-portal)).

**Evidence still needed.** Lender appetite and fee levels in each country; what PropertyGuru's Finance leads converted to funded loans and at what cost (**Not disclosed** publicly); the build-versus-buy cost of a rules engine.

## D2: Licensing stance

**Options.** (a) No licence; tools and consented referral only. (b) Register as a comparison or aggregator where a regime exists. (c) Obtain a broking licence. (d) Lender licence.

**Recommendation.** (a) at launch, with written counsel sign-off per country, and (b) where required. The country pages differ:

| Country | What the pages found | Open point |
|---|---|---|
| Singapore | Home loans sit outside the financial-advisers regime on the central bank's own reasoning; limits bind banks, not portals ([Singapore](/lending/singapore-rules-for-a-lending-portal)) | Insurance add-ons are different |
| Thailand | No loan-referral, comparison or broker licence found; own lending is tightly held ([Thailand](/lending/thailand-rules-for-a-lending-portal)) | Ask a Thai lawyer; absence of a rule is not proof |
| Indonesia | Showing loan information is lightly regulated; one comparison site says it is registered with the regulator as a product-information aggregator ([Indonesia](/lending/indonesia-rules-for-a-lending-portal)) | Whether a comparison tool must register is a **Check** |
| Malaysia, Vietnam | See [portal rules compared](/lending/kit-portal-rules-compared) | Pending counsel |

**Evidence still needed.** Counsel's written opinion for each entity (PropertyGuru's Singapore, Malaysian, Thai and Vietnamese companies); any regulator pre-consultation; the licensing position of mortgage-linked insurance referrals.

## D3: Country order

**Options.** All at once; one country; the recommended waves in the [design brief](/lending/kit-design-brief).

**Recommendation.** Wave 0 (better calculators) in all four live markets; Wave 1 Singapore; Wave 2 Malaysia; Wave 3 Thailand and Vietnam; Indonesia later. Reasons: Singapore's rules are national and numeric; Malaysia shows a reported rejection problem and has a keyless official rate feed;[^6] Thailand already has a free official comparison; Vietnam's rules and rates are bank-by-bank; PropertyGuru closed Rumah.com in 2023.

**Evidence still needed.** PropertyGuru's own calculator usage and enquiry-to-loan data by country; competitor depth in each market; lender readiness; the size of the home-purchase loan market in each country (see each country's [market page](/lending/singapore-mortgage-market-and-lenders)).

## D4: Revenue model

**Options.** (a) A fee per consented, qualified lead. (b) A fee per funded loan. (c) A lender subscription or advertising. (d) A share of lender revenue. (e) A fee paid by the borrower.

**Recommendation.** (a) with a cap, plus a small fixed listing fee for comparison, and no fee tied to loan size or interest margin. A loan-size commission rewards pushing bigger loans, which is a conduct risk ([risks](/lending/kit-risks-and-guardrails)).

**Evidence.** The whole PropertyGuru fintech line earned at most about 0.24% of arranged loan value over 2021 to 2023 (an upper bound from rounded figures, not a take rate).[^1] Outside Southeast Asia, two weakly sourced claims exist: UK lender-paid procuration fees of about 0.3% to 0.4% of the loan (a broker's blog),[^7] and Australian upfront commission of 0.55% to 0.65% plus a trail of 0.15% to 0.20% a year (a comparison site).[^8] Treat them as claims to test, not benchmarks.

**Evidence still needed.** Southeast Asian lender fee levels; a pilot with one lender in each of the first two markets; the cost per consented lead.

## D5: Data sharing with lenders

**Options.** (a) One lender per consent, fields listed. (b) A multi-lender request with one consent per lender. (c) Selling leads to several lenders at once.

**Recommendation.** (a), with (b) as an option the user builds one lender at a time. (c) is excluded: the persona deal-breakers include "several lenders calling after one enquiry", and data-protection rules in all five countries turn on consent ([UX patterns](/lending/kit-ux-patterns-and-microcopy), [data](/lending/kit-data-and-integrations)).

**Evidence still needed.** Who is the data controller in each lender contract; call-frequency commitments from lenders; whether lenders can accept banded rather than exact data; a legal view on withdrawal at the lender.

## D6: The role of agents

**Options.** (a) Agents see progress only, never money. (b) Agents get a lead feed of loan-ready buyers. (c) Agents earn referral rewards.

**Recommendation.** (a) at launch. An archived Malaysian agent-site page title shows PropertyGuru once ran "loan referral rewards";[^9] a reward paid per loan referral is a conflict unless disclosed. In the persona data, one mortgage-broker persona wants qualified, consented leads and worries about being seen as commission-biased ([personas](/lending/personas-and-loans)).

**Evidence still needed.** Whether the Malaysian rewards programme still runs; agent interviews on whether a shared plan helps them; each country's agent rules on referral income.

## D7: The role of developers

**Options.** Payment-schedule planner for new launches; developer-partner lenders as defaults; no developer involvement.

**Recommendation.** The planner, with every lender shown and the developer's partner lender labelled. The upgrader persona's pain is cash timing: the first 20% falls due within eight weeks of the option ([personas](/lending/personas-and-loans)).

**Evidence still needed.** Developer appetite and any exclusivity requests; how progress-payment schedules are published in each market.

## D8: Foreign buyers

**Options.** (a) Cash-first view with the loan optional. (b) Hide loans where banks rarely lend. (c) Treat foreigners as locals.

**Recommendation.** (a). The country rule files rate local bank borrowing by foreigners as available in Singapore, limited in Malaysia, Vietnam and Indonesia and rare in Thailand ([country comparison](/lending/country-comparison)). The Singapore overseas-buyer persona's money question is the tax and cash bill, not the loan.

**Evidence still needed.** Bank-by-bank non-resident policies; treatment of income earned abroad; currency exposure; a rule on showing taxes before listings.

## D9: Localisation

**Options.** Translate English screens; write local-language first; mixed.

**Recommendation.** Local-language first in Thailand and Vietnam, Malay and English in Malaysia, English first in Singapore. The store listings give English as the language for every PropertyGuru app although Thai and Vietnamese content appears ([mobile app audit](/design/mobile-app-audit)). Use verified terms from the [glossary](/lending/kit-local-language-glossary).

**Evidence still needed.** User tests per language; a translator with lending experience; messaging-app preferences (LINE and Zalo as loan-tracker channels were not found on lender pages).

## D10: Islamic financing

**Recommendation.** Show conventional and Islamic products side by side with their own terms (profit rate, not interest rate), as iMoney does in Malaysia.[^10] **Evidence still needed:** a Shariah-wording review and lender data for Islamic products in Malaysia and Indonesia.

## D11: Rate data

**Recommendation.** Show dated public data labelled "Indicative"; use Bank Negara's open API where it fits;[^6] never show a promotional rate as the market rate. **Evidence still needed:** each lender's permission to display its rates; a freshness rule; the meaning of Bank Negara's "indicative effective lending rate" (**Check**).

## D12: Identity and income checks

**Recommendation.** None in the MVP. Add Singpass MyInfo as an optional button in Singapore later: it requires a Singapore-registered entity, a field-by-field justification and a non-Singpass alternative.[^11] PropertyGuru Pte Ltd is the Singapore app developer of record ([mobile app audit](/design/mobile-app-audit)). **Evidence still needed:** the onboarding review outcome and which fields add enough value.

## D13: Naming and brand

**Recommendation.** Use a neutral name for home-loan tools and do not revive "PropertyGuru Finance", which closed in 2025. **Check:** the group careers page still links to a Singapore mortgage page ([fintech and mortgages](/business/fintech-and-mortgages)). **Evidence still needed:** brand research on trust in a portal-run loan tool.

## D14: Human support

**Options.** In-house guidance team; partner call centre; none.

**Recommendation.** A small team that explains how the tool works and escalates, without giving advice. **Evidence still needed:** expected volume; cost per contact; the regulatory line between explaining and advising in each country.

## Dependencies

- D2 gates D1, D4 and D5: no lender deal should be signed before counsel's position is known.
- D3 depends on internal funnel data.
- D5 and D12 both depend on the data-processing roles in lender contracts.
- D6 and D4 interact: a lead fee plus agent rewards could pay twice for the same user.

## Recommendations

- **Inference:** Hold a two-hour decision session on D1 to D5 once the internal funnel data is available; defer the rest.
- **Inference:** Ask counsel for one memo per country answering "what may we do with tools, comparison and referral", using the portal-rules pages as the starting brief.
- **Inference:** Set the metric baselines in [metrics and experiments](/lending/kit-metrics-and-experiments) before any lender is switched on.
- **Inference:** Log each decision with a date, owner and the evidence that was available.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| PropertyGuru Finance volume and result | More than S$6 billion arranged by Dec 2023; fintech and data Adjusted EBITDA loss of S$9.3 million in 2023[^1] |
| Closure | 13 February 2025[^2] |
| Upper bound on fintech revenue per loan value | About 0.24% (Estimate, 2021 to 2023) |
| UK procuration fee claim | About 0.3% to 0.4% of the loan (broker blog, low reliability)[^7] |
| Australian commission claim | 0.55% to 0.65% upfront and 0.15% to 0.20% a year trail (comparison site, low reliability)[^8] |
| Malaysia rate feed | Per-bank base rate and indicative effective lending rate, no key[^6] |

## What most people miss

- **The biggest unknown is internal.** The decisive numbers (leads, conversion, cost) sit inside PropertyGuru and nobody outside can supply them.
- **Licensing absence is not permission.** Several country pages say "none found", which means none in the sources read.
- **A fee design can create the conflict.** Paying by loan size is the same mechanism that makes brokers' advice look biased.
- **Foreign buyers need taxes before loans.** In several markets the cash bill, not the loan, is the question.
- **Names matter.** Reusing the closed brand risks inheriting its weaknesses.

## Questions this page answers

- Should PropertyGuru partner with lenders or build its own loan product?
- Does a property portal need a licence to show or refer home loans?
- Which countries should PropertyGuru launch loans in first?
- How should a loan tool earn revenue without conflicts of interest?
- How should a portal share borrower data with lenders?
- Should agents be paid for loan referrals?
- How should a loan tool treat foreign buyers?
- How should loan screens be localised in Thailand, Vietnam and Malaysia?
- What evidence is still missing before launching a loan feature?

[^1]: PropertyGuru Group (SEC) — Form 20-F for the year ended 31 Dec 2023 (filed 2024-03-22; Wayback copy). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: PropertyGuru Group — Refining Our Path Forward: A Message from Trevor Mather, Executive Chairman (2025-02-13). https://www.propertygurugroup.com/newsroom/refining-our-path-forward-a-message-from-trevor-mather-executive-chairman-of-the-board/
[^3]: SingSaver — Home loan hub (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^4]: Redfin — Mortgage calculator (accessed 2026-11-03). https://www.redfin.com/mortgage-calculator
[^5]: Rightmove — Mortgage in principle (accessed 2026-11-03). https://www.rightmove.co.uk/mortgages/mortgage-in-principle
[^6]: Bank Negara Malaysia — Open API, base-rate endpoint (queried 2026-11-03). https://api.bnm.gov.my/public/base-rate
[^7]: Bright Box FS — How mortgage brokers get paid (broker blog; accessed 2026-11-03). https://www.brightboxfs.co.uk/insights/how-mortgage-brokers-get-paid/
[^8]: Mozo — Mortgage broker fees guide (comparison site; accessed 2026-11-03). https://www.mozo.com.au/home-loans/resources/guides/mortgage-broker-fees
[^9]: PropertyGuru Group Malaysia agent site — index of product-update pages, including "Introducing loan referral rewards by PropertyGuru Finance" (Wayback CDX listing, accessed 2026-11-03). http://web.archive.org/cdx/search/cdx?url=myagentofferings.propertygurugroup.com/*&output=txt&fl=timestamp,original&collapse=urlkey
[^10]: iMoney — Home loan comparison, Malaysia (accessed 2026-11-03). https://www.imoney.my/home-loan
[^11]: Singapore Government Developer Portal — Prerequisites for onboarding to Singpass (accessed 2026-11-03). https://docs.developer.singpass.gov.sg/docs/getting-started/pre-requisites-for-onboarding
