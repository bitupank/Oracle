---
title: "Benchmark of existing mortgage tools: how lender, broker and portal calculators and trackers work, and what to copy"
category: lending
slug: kit-benchmark-tools
order: 5
summary: "A benchmark of about 30 mortgage tools in Singapore, Malaysia, Thailand, Vietnam, Indonesia and four global markets: inputs, explanations, tracking, strengths, weaknesses, and what to borrow or avoid."
tags: [design kit, benchmark, calculators, mortgage tools, comparison, tracker, Zillow, Rightmove, iMoney, Rumah123]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **What was reviewed.** About 30 public mortgage tools: PropertyGuru's own, Singapore, Malaysian, Thai, Vietnamese and Indonesian lenders and portals, and US, UK and Australian leaders. Each row records what the tool does, what it asks, what it explains, whether it tracks anything and what to borrow.
- **Inputs are nearly universal.** Price or loan amount, tenure and rate appear in every working calculator. Affordability tools add monthly income and debts. Few ask about age, residency or existing loans, although those drive the rules.
- **Assumptions are the weak spot.** Few tools name the rate source and date. One Singapore bank page says it sizes loans at 3.5% and a broker page says 4.00% for the same market.[^1][^2] Hard eligibility floors can appear only after submission, as in one Thai bank tool.[^3]
- **Tracking is almost absent from calculators.** The nearest things are a persistent "BuyAbility" budget number at Zillow and PropertyGuru Finance's lock-in reminder.[^4][^5]
- **The best ideas are small and copyable:** a list of what the model does not do (Australia's regulator), scenario pairs with ranges (US regulator), the affordability formula in words (an Indonesian portal), a fee paragraph beside the button (Rightmove), and worked fee tables (Habito).
- **Evidence is limited by access.** Many portals block automated reads, and many bank tools load their content with scripts, so some rows rest on archived pages or titles only. Every row says so.

## How the benchmark was done, and its limits

Pages were read on 3 November 2026 from public sources only. Where a live page was blocked or returned an empty script shell, an Internet Archive snapshot was used and is named. Bot protection was not bypassed. **Not read:** HDB's loan and grant tools, SRX and 99.co mortgage pages, RinggitPlus, iProperty Malaysia's mortgage page and DDproperty Thailand's live calculator all blocked or failed to load. A research assistant read many of these pages; the author spot-checked the main URLs.

> **Caution:** A missing label or field in a row means it was not visible in the page as fetched. Script-rendered widgets (OCBC OneAdvisor, UOB's TDSR calculator, EdgeProp Malaysia, PropertyGuru Malaysia's calculator) showed titles and text only.

## The tools: what they do, ask, explain and track

### Singapore, Malaysia and PropertyGuru's own tools

| Tool | Market | What it does | Inputs it asks | What it explains | Tracking |
|---|---|---|---|---|---|
| PropertyGuru mortgage page ("PropertyGuru Finance" funnel), archived Jan 2024 | SG | Refinance-focused broker funnel with rate monitoring | Contact details (in the text read) | Refinancing versus repricing; says it monitors rates daily and is free[^5] | Reminder near the end of the lock-in period |
| PropertyGuru project-page calculator (archived Aug 2026) | SG | Repayment calculator | Price, loan, rate, tenure | Repayment, principal versus interest, down payment; names no lender or rate source[^6] | None |
| PropertyGuru Malaysia eligibility calculator | MY | Eligibility check based on debt service ratio | Not rendered; FAQ names DSR, income, credit history, commitments, LTV, tenure | Names the first-home scheme; lists extra costs; suggests remedies if ineligible[^7] | None seen |
| DBS home-loan calculators hub | SG | Hub of four calculators (planner, repayment, switch savings, renovation) | Age, income, commitments (text) | TDSR and MSR caps, age and tenure effects; uses 3.5% to size the loan[^1] | None seen |
| SingSaver home-loan hub | SG | Repayment, TDSR and MSR, refinance calculators; advisor hand-off | Price, down payment %, tenure, rate; income; outstanding loan, rates, lock-in end | Names rules and a 4.00% stress floor; lock-in exit cost; clawback warnings[^2] | None; advisor calls within one business day |
| MoneySmart home-loan hub | SG | Comparison, calculators, advisor | Widget not captured | A compact HDB-loan fact box with the cash and CPF split of the down payment[^8] | None |
| iMoney home-loan comparison | MY | Compares 35 conventional and Islamic products | None up front; results pre-loaded | Interest versus profit rate; rates written as "SBR plus a spread"; lock-in per product[^9] | A compare tray; no tracking confirmed |

### Thailand, Vietnam and Indonesia

| Tool | Market | What it does | Inputs it asks | What it explains | Tracking |
|---|---|---|---|---|---|
| Krungsri borrowing-power and refinance calculators | TH | Borrowing power; refinance savings | Monthly income including co-borrower, monthly debt, tenure; refinance: balance, instalment, rates, years left | Borrowable amount and instalment; minimum income and loan floors appear only after submission[^3] | None; phone hand-off |
| Bank of Thailand home-loan comparison | TH | Free official comparison built from lender-supplied data | Not read | The bank says it only compiles the data; fees include VAT[^10] | None |
| CheckDi | TH | Compares 429 home-loan products from public product data | Not read | Three-year average rate, loan limit, term[^11] | None |
| Batdongsan rate and loan tool (archived Nov 2023) | VN | Bank rate finder and instalment calculator | Currency, one of about 45 banks, term of 1 to 36 months, rate | Named-bank comparison; no ratio logic[^12] | None |
| Bank Mandiri KPR calculator | ID | Instalment and credit limit | Income, price, purpose, building area, collateral, down payment, other instalments, tenure to 20 years, rate | Age limit at payoff; costs excluded (notary, insurance, tax, about 7% of the limit)[^13] | None |
| Rumah123 KPR tools | ID | Affordability method page and eligibility calculator | Age, income, existing instalments, occupation, years in work (no rate field) | Formula in words: capacity is 30% of net pay less other instalments; fixed and floating instalments side by side; "estimate" disclaimer[^14][^15] | A simulation quota ("10/10") |

### Global leaders

| Tool | Market | What it does | Inputs it asks | What it explains | Tracking |
|---|---|---|---|---|---|
| US consumer regulator: rate explorer and loan-estimate explainer | US | Rate ranges by scenario; annotated disclosure form | Preset pairs: credit score, down payment, term, loan type | Ranges, for example "could range from 6.125% to 8.875%", with dollar costs over 5 and 30 years[^16] | None |
| ASIC MoneySmart mortgage calculator | AU | Repayment, borrowing capacity, repay-sooner | Amount, rate, term, frequency, extra payments | Rate source and date (RBA data, "Last updated 27 October 2026"); a list of what the model does not do[^17] | None |
| MoneyHelper affordability calculator (archived Oct 2026) | UK | Affordability estimate | Amount, period, rate; a documents checklist | "Usually capped at about four and a half times income"; computer-generated caveat; link to a declined-application guide[^18] | None |
| Zillow calculators and BuyAbility | US | Payment, affordability, a persistent budget number, lender directory | Price, ZIP, program, rate, PMI, tax, insurance, HOA; income, debts, down payment, DTI default 36% | Payment formula; daily rate table "Last updated 11/3/2026"[^4][^19] | The budget number updates as rates change |
| Rightmove calculator and mortgage in principle | UK | Borrowing estimate; soft-check in-principle decision with one lender | Deposit, income, term, rate; for the decision: age, address history, income, employment | Rate is "an average from the six largest UK lenders"; the result "isn't a mortgage offer"[^20][^21] | None |
| Bankrate | US | Payment calculator with amortisation tab; lender marketplace | Price, down payment, credit-score range, ZIP, term, rate source | Private mortgage insurance range (0.46% to 1.50% a year); what-if scenarios; a "how we get paid" table[^22][^23] | None found |
| NerdWallet | US | Calculator, best-lender lists, published rating formula | Price, ZIP, down payment (default 20%), term, rate | Rates sourced to a named provider with a timestamp; category weights published[^24][^25] | None found |
| Habito and Better (UK brokers) | UK | Fee-free broking; mortgage in principle | Not reached | Three fee models with worked pound amounts; regulator number shown[^27] | Better shows a staged path to ownership |
| Redfin, Domain Home Loans, Mortgage Choice, Rocket Mortgage | US, AU | Portal-linked or broker lending | Mostly not read | Affiliate and joint-venture disclosures; Rocket's three-step approval ladder (archived)[^28][^29][^30][^31] | Rocket describes an app |

## Strengths, weaknesses and what to borrow

| Tool | Strengths | Weaknesses | Borrow |
|---|---|---|---|
| PropertyGuru mortgage page | Proactive date-triggered refinance alert; no tool found elsewhere did this | Explainer copy only; no visible statement that banks pay | Tie a saved loan to a future notification |
| PropertyGuru calculator | Every assumption is an editable field | No rate source; no lender; starts at zero | Add the source, date and binding limit |
| DBS hub | Plain TDSR, MSR, age and tenure explanation before the calculator | Result page showed a 2016 footer; no stamp-duty or legal figures | Name the bank's own test rate on every result |
| SingSaver | Dated rule citations in the result text | Comparison is a lead form to one partner | Name the regulator, the date and the number |
| MoneySmart | Clear cash-versus-CPF down-payment split | Named advisors reduce a neutral feel | A compact fact box for a government loan |
| iMoney | Conventional and Islamic side by side | Numeric rates were blank in the fetch | Show both product types by default in Malaysia |
| Krungsri | Real debt logic and a refinance-only tool | Floors revealed after a failed submit; user types own rate | Show minimum income and loan hints up front |
| Bank of Thailand comparison and CheckDi | Official or compiled data; dated | No hand-off into a journey | Link to the official tool rather than rebuild it |
| Batdongsan tool | A very large named-bank list | Terms of 1 to 36 months look like deposit terms | A broad lender list as a coverage signal |
| Mandiri | The only tool to quantify what it leaves out | User supplies the rate | A one-line "not included" footnote |
| Rumah123 | Formula in words; side-by-side rates; closing-cost checklist | Quota; no rate field | Publish the affordability formula |
| US regulator | Ranges tied to scenarios and dollar consequences | No free input | Scenario pairs with the cost difference |
| ASIC | The best list of what the model does not do | Single output; no stress explanation | Put the limits beside the result |
| MoneyHelper | A documents list with a time estimate; a declined guide | Rate source not seen | A checklist before the calculator |
| Zillow | A persistent number that tracks rates | Every path leads to its own lender | A budget number that updates |
| Rightmove | A blunt fee paragraph beside the button | One lender only | Say who pays, in one sentence |
| Bankrate | A table contrasting "how we are paid" with "how they are paid" | Calculator blocked plain fetching | Make the commission model legible |
| NerdWallet | Published weights for its star ratings | Generic advertiser text | Publish ranking weights |
| Habito | Worked fee table by loan size | Calculator not reached | Turn "0.35%" into currency amounts |

## Patterns across the tools (Inference unless stated)

1. **The base inputs are price or loan, tenure and rate.** Affordability tools add income and debts. A rule-aware tool also needs age, residency, existing loans and employment type.
2. **Stress rates differ and are rarely named.** Name one, with its source and type.
3. **Floors should be hints, not errors.** Show minimums before submit.
4. **Total cost is a footnote almost everywhere.** Only Mandiri quantifies what is left out; no tool computed stamp duty and legal fees into the headline.
5. **Rate dating is inconsistent.** Zillow, NerdWallet, ASIC and (in an archived page) Mortgage Choice date their rates; most others do not.[^31]
6. **Disclosure comes in two registers:** precise and quantified (Rightmove, Habito) and vague (a "national marketplace of lenders").
7. **Government tools carry no ads and lead with limits** (CFPB, MoneyHelper, ASIC).
8. **Tracking sits in the lender's app, not the calculator.** Simulate and apply live on separate pages in the bank tools read.
9. **Portals tied to a lender push users further than a calculator.** Zillow, Redfin and Rightmove each lead to a lender offer; pure comparison sites stop at a click-through.
10. **Hand-off quotas and phone hand-offs are common friction.** A visible simulation quota and phone-number-first hand-offs appear in the tools read.

## Business models and the disclosure each shows

| Model | Example | Disclosure seen |
|---|---|---|
| Own lender | Zillow Home Loans | Licence number on page; no commission sentence |
| Introducer fee | Rightmove, with NatWest | "A fee... based on a percentage of the requested loan amount... no charge to you"[^21] |
| Fixed-fee marketplace | Bankrate | "We earn a fixed fee"; data shared only with the chosen lender[^23] |
| Partner compensation | NerdWallet | "Our partners compensate us"; partner list linked[^26] |
| Lender-paid broker | Habito, SingSaver | Lender pays; worked examples (Habito);[^27] "banks pay the advisory fee, not you"[^2] |
| Government | CFPB, MoneyHelper, ASIC | No ads or commission |

## What to copy and what to avoid

**Copy**

- [ ] A list of what the calculation does not do, beside the result.
- [ ] Ranges tied to scenarios, with the cash difference.
- [ ] The formula in words.
- [ ] A named rate source and date.
- [ ] One sentence on who pays, beside the button.
- [ ] A documents checklist before the calculator and a "if declined" guide after it.
- [ ] A budget number that persists and updates.
- [ ] A date-triggered refinance reminder.
- [ ] A "not included" cost line.
- [ ] Published ranking weights.

**Avoid**

- [ ] Floors that appear only after submit.
- [ ] A quota that blocks use.
- [ ] A stale footer or a result page with no date.
- [ ] "Compare" that is a single-partner lead form.
- [ ] One rate source that is the portal's own lender, shown as a market rate.
- [ ] Quantified fees hidden in a legal paragraph.
- [ ] Calculators that start at zero in the page source.
- [ ] Script-only pages that cannot be crawled or read by assistive technology.

## Design implications

- **Inference:** Treat the tool as a connected path (simulate, check, compare, share, track). In every tool read, the steps sat apart.
- **Inference:** Put the "what this does not do" list, the rate source and the date inside the result card ([UX patterns](/lending/kit-ux-patterns-and-microcopy)).
- **Inference:** Make PropertyGuru's own lock-in reminder the first tracker feature ([tracker design](/lending/kit-tracker-design)).
- **Inference:** Where an official comparison exists (Thailand), link to it and add what it lacks: the listing context and the next step.
- **Inference:** Render server-side so the tool can be read by search engines and screen readers. Many competitor tools could not be read at all.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| Stress rates in one market | 3.5% (DBS page) and 4.00% (SingSaver page)[^1][^2] |
| Zillow rate table date | "Last updated 11/3/2026"[^19] |
| ASIC calculator date | Last updated 27 October 2026[^17] |
| Bank of Thailand comparison | Compiles lender-supplied data; fees include VAT[^10] |
| CheckDi | 429 Thai home-loan products[^11] |
| iMoney Malaysia | 35 products, conventional and Islamic[^9] |
| Rumah123 quota | "10/10" simulations[^15] |

## What most people miss

- **Nobody connects the calculator to the application.** Across the bank and portal tools read, simulating, applying and tracking are different products.
- **The best disclosure is the plainest.** Rightmove's one-paragraph fee note and Habito's worked table beat long legal text.
- **Government tools show how to be honest.** They carry no ads and spend their words on limits.
- **PropertyGuru already had the rare feature.** Its archived page promised a reminder near the end of a lock-in period, which no other tool read did.[^5]
- **Access is a design flaw too.** Competitor pages that block assistive or automated reading are also hard for the people the tool is for.

## Questions this page answers

- How do existing mortgage calculators work?
- What inputs do home-loan calculators ask for?
- Which mortgage tools show their rate source and date?
- Do any mortgage calculators track an application?
- How do property portals disclose that lenders pay them?
- What should a PropertyGuru loan calculator copy from Zillow, Rightmove or the regulators' tools?
- What did PropertyGuru's earlier mortgage tools offer?
- What do Thai, Indonesian and Malaysian mortgage tools do differently?
- What should a mortgage tool avoid?

[^1]: DBS Bank — Home loan calculators hub (accessed 2026-11-03). https://www.dbs.com.sg/personal/landing/loans/homeloans/calculate-loans.html
[^2]: SingSaver — Home loan hub (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^3]: Krungsri — Borrowing-power calculator (accessed 2026-11-03). https://www.krungsri.com/th/calculator/home-calculator
[^4]: Zillow — BuyAbility (accessed 2026-11-03). https://www.zillow.com/homeloans/buyability/
[^5]: Internet Archive — PropertyGuru Singapore mortgage page, snapshot 12 Jan 2024. https://web.archive.org/web/20240112204606/https://www.propertyguru.com.sg/mortgage
[^6]: Internet Archive — PropertyGuru Singapore new-launch project page, snapshot 8 Aug 2026. https://web.archive.org/web/20260808034045/https://www.propertyguru.com.sg/listing/project/for-sale-zyon-grand-60228863
[^7]: PropertyGuru Malaysia — Home loan eligibility calculator FAQ (accessed 2026-11-03). https://www.propertyguru.com.my/mortgage/home-loan-eligibility-calculator
[^8]: MoneySmart — Home loan hub (accessed 2026-11-03). https://www.moneysmart.sg/home-loan
[^9]: iMoney — Home loan comparison, Malaysia (accessed 2026-11-03). https://www.imoney.my/home-loan
[^10]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (accessed 2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^11]: CheckDi — Home-loan comparison page (search extract crawled 2026-10-24). https://checkdi.com/th/home-loan/main?lg=en
[^12]: Internet Archive — Batdongsan.com.vn interest-rate and loan tool, snapshot 15 Nov 2023. https://web.archive.org/web/20231115061641/https://batdongsan.com.vn/ho-tro-tien-ich/ht-tinh-lai-suat
[^13]: Bank Mandiri — Kalkulator KPR (accessed 2026-11-03). https://www.bankmandiri.co.id/kalkulator-kpr
[^14]: Rumah123 — KPR affordability methodology page (accessed 2026-11-03). https://www.rumah123.com/kpr/kemampuan-kpr/
[^15]: Rumah123 — KPR eligibility calculator (accessed 2026-11-03). https://www.rumah123.com/kpr/kelayakan-kpr/
[^16]: Consumer Financial Protection Bureau — Explore interest rates (accessed 2026-11-03). https://www.consumerfinance.gov/owning-a-home/explore-rates/
[^17]: ASIC MoneySmart — Mortgage calculator (updated 2026-10-27; accessed 2026-11-03). https://moneysmart.gov.au/home-loans/mortgage-calculator
[^18]: MoneyHelper (UK) — Mortgage affordability calculator, Wayback snapshot 2026-10-25. http://web.archive.org/web/20261025185133/https://www.moneyhelper.org.uk/en/homes/buying-a-home/mortgage-affordability-calculator
[^19]: Zillow — Mortgage calculator and home loans (accessed 2026-11-03). https://www.zillow.com/homeloans/
[^20]: Rightmove — Mortgage calculator (accessed 2026-11-03). https://www.rightmove.co.uk/mortgages/calculators/mortgage-calculator
[^21]: Rightmove — Mortgage in principle (accessed 2026-11-03). https://www.rightmove.co.uk/mortgages/mortgage-in-principle
[^22]: Internet Archive — Bankrate mortgage calculator, snapshot 26 Oct 2026. https://web.archive.org/web/20261026175933/https://www.bankrate.com/mortgages/mortgage-calculator/
[^23]: Bankrate — How we get paid (accessed 2026-11-03). https://www.bankrate.com/how-we-get-paid/
[^24]: NerdWallet — Mortgage calculator (accessed 2026-11-03). https://www.nerdwallet.com/mortgages/mortgage-calculator
[^25]: NerdWallet — Mortgage lender ratings methodology (accessed 2026-11-03). https://www.nerdwallet.com/mortgages/methodology
[^26]: NerdWallet — Advertiser disclosure (accessed 2026-11-03). https://www.nerdwallet.com/advertiser-disclosure
[^27]: Habito — How much is a mortgage broker (accessed 2026-11-03). https://www.habito.com/mortgage-broker/how-much-is-a-mortgage-broker
[^28]: Redfin — Mortgage calculator (accessed 2026-11-03). https://www.redfin.com/mortgage-calculator
[^29]: Internet Archive — Domain Home Loans page, snapshot 27 Feb 2024. http://web.archive.org/web/20240227044806/https://www.domain.com.au/home-loans/
[^30]: Internet Archive — Rocket Mortgage calculator page, snapshot 17 Oct 2026. http://web.archive.org/web/20261017203627/https://www.rocketmortgage.com/calculators/mortgage-calculator
[^31]: Internet Archive — Mortgage Choice (Australia) home page, snapshot 29 Aug 2026. http://web.archive.org/web/20260829094216/https://www.mortgagechoice.com.au/
