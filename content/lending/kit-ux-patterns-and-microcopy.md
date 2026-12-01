---
title: "UX patterns and microcopy for loan calculators, forms and trackers"
category: lending
slug: kit-ux-patterns-and-microcopy
order: 3
summary: "Patterns for money forms and calculators (defaults, ranges, not-eligible states, couples, formatting, consent, dark-pattern rules) and a bank of 40 example strings for eight key moments, with translation notes."
tags: [design kit, UX patterns, microcopy, forms, accessibility, consent, dark patterns, localisation, calculators]
countries: [ALL]
asOf: 2026-11
confidence: medium
---

## In one minute

- **A loan tool is a trust product before it is a calculation product.** The pattern is: show the number with its assumptions, show a range, explain the rule that said no, and ask for personal data only when the user gets something back.
- **Nine patterns cover most screens:** progressive disclosure, visible defaults, ranges, "why this number", constructive not-eligible states, couples and joint borrowers, mobile-first layout, accessibility and local formatting.
- **Formatting changes meaning.** In the observed locale data, Vietnamese and Indonesian use dots for thousands and commas for decimals, Thai dates use the Buddhist Era (3 November 2026 is "3 พฤศจิกายน 2569"), and Singapore dollars come out as a bare "$".[^1]
- **The microcopy bank has 40 example strings** for eight moments (rate disclosure, indicative labels, consent, stress test, not eligible, document requests, status updates, rate-reset alerts), each with a translation note. Every number in a string is Illustrative.
- **Anti-dark-pattern rules are product rules.** No "pre-approved" label without a lender, no login before a number, unticked and unbundled consent, one lender per consent, and paid placement always labelled.

## Nine patterns for financial forms and calculators

| # | Pattern | Rule | Evidence |
|---|---|---|---|
| 1 | Progressive disclosure | Ask for 4 things first (price, household income, monthly debts, tenure). Put the rest (bonus, rental income, existing loans, a joint borrower) behind "Add more detail" | Progressive disclosure postpones secondary options to a second level;[^2] persona deal-breakers include forms that ask for a phone number or ID before any number |
| 2 | One question per step on mobile | Group only fields that belong together; show a "check your answers" step before the result or the hand-off | GOV.UK question-pages and check-answers patterns[^3][^4] |
| 3 | Visible, editable defaults | Show rate, tenure and stress rate as chips the user can change, with their source and date | PropertyGuru's calculator exposes price, loan, rate and tenure but names no rate source ([website audit](/design/website-audit)); two Singapore pages name different stress rates, 3.5% (DBS) and 4.00% (SingSaver)[^5][^6] |
| 4 | Ranges, not false precision | Show "about S$3,900 to S$4,300 a month" with the rate band behind it; show fee ranges as ranges | The US consumer regulator's rate explorer shows ranges tied to scenarios[^7] |
| 5 | "Why this number" | Name the binding limit (loan-to-value, an income ratio, loan length or cash) and write the sum in words | [Calculator logic](/lending/kit-calculator-logic-explained) already returns the binding limit |
| 6 | Constructive not-eligible | Say which rule binds, by how much, what would change it and what to do next; never a dead end | Australia's ASIC tool says it does not guarantee eligibility;[^8] the UK MoneyHelper tool links to a "what to do if declined" guide[^9] |
| 7 | Couples and joint borrowers | One household, one card per borrower, a combined and an individual result | A Thai bank tool takes co-borrower income in the same field;[^10] Indonesian lenders accept spouses' joint income ([Indonesia rules](/lending/indonesia-lending-rules-and-ratios)) |
| 8 | Mobile-first and light | Numeric keypad, sticky result summary, no forced app install, share by link | Reviewers complain about forced app prompts and one-time codes that fail ([voice of the customer](/design/voice-of-customer)) |
| 9 | Accessible by construction | Visible labels, error text with a fix, 24 px targets, zoom allowed, results announced to screen readers | The audits found unlabelled fields on 6 of 9 pages and zoom blocked on 8 of 9 ([accessibility audit](/design/accessibility-audit)) |

> **Insight:** Two Singapore pages quote different affordability test rates for the same market. A tool that names one number, its source and its date on every result removes that doubt. See the DBS hub and SingSaver page.[^5][^6]

### The money input, specified

| Part | Rule |
|---|---|
| Label | Visible label above the field; never a placeholder as the only label[^12] |
| Currency | Fixed prefix inside the field ("S$", "RM", "฿", "Rp", "₫" after the number in Vietnam) |
| Hint | One line: "Gross monthly income before tax" (the definition changes by country) |
| Keyboard | Numeric or decimal keypad; accept pasted numbers with separators |
| Format | Add separators on blur, not while typing; keep what the user typed on error |
| Error | Say what is wrong and how to fix it, in text next to the field and in a summary[^13] |
| Autofill | Use input-purpose tokens for name, email and phone only;[^14] never for income |
| Pair | Where a slider is offered, pair it with a text field; sliders alone cannot hit exact amounts |

### The result card, state by state

| State | What the user sees |
|---|---|
| Empty | The 4 starter questions, no numbers |
| Partial | A provisional range with "add your debts to tighten this" |
| Result | Range, binding limit in words, cash needed, "Estimate, not an approval", rules date |
| Not eligible | The rule that binds, the gap, three things that could change it |
| Stale rules | A banner: "These rules were last checked on {date}. A newer rule may apply." |
| Service error | "We could not calculate this. Your answers are saved. Try again." |

Result changes must reach screen-reader users without moving focus; WCAG 2.2 calls these status messages.[^15]

### Couples and joint borrowers

Treat the household as the unit and the borrower as a card inside it. The user adds a partner with one tap; each card has age, income by type and monthly debts; the result shows the household total and says which borrower's age sets the longest loan, because the rule is country-specific. Do not ask a user to re-enter data already given in the same flow, which WCAG 2.2 calls redundant entry.[^16] Before a hand-off, the user confirms that the co-borrower knows their details are being shared (**Inference**). The Singapore HDB couple persona asks for one budget that already includes grants, retirement-account use and the mortgage servicing ratio ([personas and loans](/lending/personas-and-loans)).

## Number, currency and date formats by market

Observed with Node.js 22.16.0 (ICU 77.1, CLDR 47.0) on 3 November 2026, using the standard locale APIs.[^1][^17] CLDR is the Unicode locale database.[^18]

| Market | Money as CLDR renders it | Separators | Big numbers in words | Dates | Watch-outs |
|---|---|---|---|---|---|
| Singapore | "$1,200,000" (write "S$1,200,000") | comma, point | "S$1.2 million" | 3 November 2026 | CLDR drops the "S"; the short form 3/11/26 is ambiguous |
| Malaysia | "RM 1,200,000" (with a space) | comma, point | "RM1.2 juta" in Malay (observed "1.2 juta") | 3 November 2026 | Pick one spacing rule for "RM" and keep it |
| Thailand | "฿1,200,000" (Thai pages also write "บาท") | comma, point | "1.2 ล้านบาท" | 3 พฤศจิกายน 2569 (Buddhist Era) | Year is CE plus 543; the short compact form returned "1.2M", so write "ล้าน" yourself |
| Vietnam | "1.200.000 ₫" | point for thousands, comma for decimals | "1,2 tỷ" (billion), "triệu" (million) | 3 tháng 11, 2026 | "2,75%" not "2.75%"; a Vietnamese calculator's slider runs from "500 triệu" to "20 tỷ"[^19] |
| Indonesia | "Rp 1.200.000" | point for thousands, comma for decimals | "Rp1,2 miliar" ("1,2 miliar" observed) | 3 November 2026; short form 03/11/26 | Same separators as Vietnam, so "1.200" can mean one thousand two hundred |

Rules that follow (**Inference**): format by the page's market, not by the browser's language; show the currency code on first use for foreign buyers ("S$1,200,000 (SGD)"); write dates in words, never as 3/11/26; and keep the Thai Buddhist year for display while storing ISO dates.

## Consent and disclosure patterns

**Consent**

- **Layered:** three lines on the screen (what is shared, with whom, why), a "details" layer, then the full notice.
- **Just in time:** ask at the hand-off, not at sign-up. Saving a plan and sharing it with a lender are two separate choices.
- **Unbundled and unticked:** marketing is a separate switch, off by default. Vietnam bans pre-ticked or ambiguous consent, and Indonesia is reported to require explicit, unbundled consent ([cross-border data protection](/regulations/cross-border-data-protection-compared)).[^20]
- **One lender per consent,** none selected by default, with a visible list of the fields to be sent.
- **Receipt and withdrawal:** a confirmation with time and recipient; a one-tap withdrawal in the same place the user gave consent.

**Disclosure the screen should mirror.** Each lender must give its own rate disclosure. The portal's labels should use the same words so the number does not change when the user moves from portal to lender. The detail sits in each country's consumer-protection page.

| Market | What the lender discloses (from the country rule files) | What the portal screen mirrors |
|---|---|---|
| Singapore | Nominal and effective rate where different; the reference rate named; the basis for later changes;[^21] a loan fact sheet before the loan ([Singapore consumer protection](/lending/singapore-consumer-protection-and-complaints)) | Nominal and effective rate, "SORA" or "board rate" named, no "APR" label |
| Malaysia | A product disclosure sheet with financing amount, tenure, base rate, spread, effective rate (profit rate for Islamic financing), instalment, total payable and the effect of a 1% or 2% base-rate rise ([Malaysia consumer protection](/lending/malaysia-consumer-protection-and-complaints); an example sheet is Public Bank's[^22]) | The effective rate, never a "from" rate; a +1 and +2 point stress |
| Thailand | The rate for each year, a 3-year average and an effective rate on a stated example loan; floating years as MRR plus or minus a margin, with the date (lender pages, per the [Thai consumer protection page](/lending/thailand-consumer-protection-and-complaints)); the 2025 responsible-lending notification asks for minimum and maximum rates in multi-product ads[^23] | Per-year rate strip, 3-year average, the MRR date |
| Vietnam | Before signing: the lending rate, how an adjustable rate moves, the overdue rate, the calculation method and the fees[^24] | A "rate and fees before you sign" panel |
| Indonesia | A product summary (RIPLAY) before the decision and a personal one before signing ([Indonesia rules](/lending/indonesia-lending-rules-and-ratios)) | A "summary of this loan" panel in plain Indonesian |

> **Caution:** This table summarises the country rule files for design purposes. It is not legal advice and not a full list of duties. Confirm with counsel before launch.

## Trust signals that work on a money screen

1. **A date and a source beside every rule or rate,** with a link to the official page.
2. **The rule type:** law, regulator rule, government scheme or bank practice, as the engine already records.
3. **Who pays us,** in one plain sentence at the point of the offer. The Bank of Thailand's own comparison states that it only compiles lender data and shows fees including VAT.[^25]
4. **The complaint route** (lender, then the national dispute scheme) one tap away.
5. **"No credit check"** wherever a pre-check runs, and the named lender wherever data is sent.
6. **No reuse of "Verified".** Vietnamese reviewers dispute the meaning of "verified" on listings ([voice of the customer](/design/voice-of-customer)). Use "Estimate", "Indicative" and "Reported by lender" for loan states.

## Anti-dark-pattern rules

Deceptive patterns are interface choices that steer users against their interest.[^26][^27] In lending the harm is money. The rules below are testable.

| Do not | Do instead | Why it matters here |
|---|---|---|
| Show "pre-approved" or "approved" without a lender record | "Estimate" until a lender issues a decision | Persona deal-breaker; harm is a lost deposit |
| Ask for login, phone, MyKad or Singpass before a number | Show the result first, ask later | Same deal-breaker in the Singapore and Malaysia personas |
| Pre-tick consent or bundle marketing with sharing | Unticked, separate switches | Vietnam bans pre-ticked boxes |
| Add countdowns or "rates end today" | State a real expiry date and its source | Thailand's central bank polices taglines that push people to borrow more[^23] |
| Hide fees until the last step | Total cost first, fee ranges visible | "Hidden fees" is a stated deal-breaker |
| Put a paying lender first under "Recommended" | Neutral default sort; label paid placement | The audit already flags the opaque "Recommended" sort ([opportunities](/design/opportunities)) |
| Gate the tool with a usage quota | Free use; ask for sign-up only to save | One Indonesian portal tool shows a "10/10" simulation quota[^11] |
| Shame the user ("No, I like overpaying") | Neutral labels: "Not now" | Consent must be a free choice |
| Make withdrawal harder than consent | One tap, same screen | Reviewers report spam calls after sign-up, 19 of 23 of those in Vietnam |
| Show the teaser rate in the largest type | Show the rate after the promotion beside it | Teaser anchoring hides the later payment |

## Microcopy bank

Strings are Illustrative and use `{placeholders}` for values. Keep each string a whole sentence so a translator sees it in full. Numbers are examples only. Lender names are placeholders because the portal may not have a relationship with every lender.

### 1. Rate disclosure

| ID | String | Translation note |
|---|---|---|
| MC-01 | "2.60% a year, fixed for 2 years. Then {benchmark} + 0.55%. Rate as of {date}." | Keep the benchmark name (SORA, SBR, MRR) untranslated |
| MC-02 | "Effective rate: 3.18% a year. Use this figure to compare loans that charge interest in different ways." | Use the local official term for the effective rate; in Malaysia use the profit-rate term for Islamic products |
| MC-03 | "Your instalment starts at {currency}2,268. If the rate rises to 3.6% after year 2, it becomes about {currency}2,511." (Illustrative: 500,000 over 25 years.) | Re-use the engine's own worked example |
| MC-04 | "Lenders can change rates. Check the rate with the lender before you decide." | Avoid "may" if the language has no soft modal |
| MC-05 | "Promotional rate for the first {months} months. After that, your rate follows {benchmark}." | The word "promotional" differs from "introductory"; use the lender's own term |
| MC-06 | "Rates by year: 2.60%, 2.60%, 3.40%. Average over 3 years: 2.87%." (Illustrative) | Thai lenders show a 3-year average; keep it |

### 2. Indicative labels

| ID | String | Translation note |
|---|---|---|
| MC-07 | "Estimate, not an approval. Rules as of {date}." | Place above the number, not in a footer |
| MC-08 | "Indicative" (badge). Tooltip: "From the lender's public page on {date}. Your offer may differ." | Badge must stay short in every language |
| MC-09 | "How we worked this out" (link) | Opens the rules panel with source and rule type |
| MC-10 | "Paid placement: this lender pays us when you ask to be contacted." | Required wherever a lender pays for position or leads |
| MC-11 | "Rule type: government scheme. Source: {agency}, {date}." | Keep the four rule types consistent: law, regulator rule, scheme, bank practice |

### 3. Consent

| ID | String | Translation note |
|---|---|---|
| MC-12 | "Share your plan with {lenderName}?" | One lender per prompt |
| MC-13 | "We will send: price range, loan amount, tenure, income range and your contact details. We will not send your ID number or documents." | List fields exactly as sent |
| MC-14 | "{lenderName} will contact you once about this request, by phone or message." | State the channel the user chose |
| MC-15 | "I agree to share these details with {lenderName} so they can contact me about a home loan." (unticked) | Do not pre-tick; no bundled wording |
| MC-16 | "Also send me rate updates by email. You can stop at any time." (separate switch, off) | Marketing is its own choice |
| MC-17 | "Withdraw consent. We will tell {lenderName} to stop using your details." | Place on the receipt and in settings |
| MC-18 | "Sent to {lenderName} on {date} at {time}. Expect one contact within {days} working days." | Do not promise a time the lender has not agreed |

### 4. Stress-test explanation

| ID | String | Translation note |
|---|---|---|
| MC-19 | "Lenders check that you could still pay if rates rose. We test at {stressRate} a year. This is {ruleType}. Your instalment today would be lower." | Fill {ruleType} with "a regulator rule" or "the lender's usual practice" |
| MC-20 | "If rates rise by 1 point, you pay {currency}{x} more a month. By 2 points, {currency}{y} more." | Show for floating phases only |
| MC-21 | "Fixed rates stay the same during the fixed period. Floating rates move with {benchmark}." | Keep it two short sentences |

### 5. Not eligible

| ID | String | Translation note |
|---|---|---|
| MC-22 | "At these numbers you may be over the total debt limit. The limit allows about {currency}{a} a month for this loan. This plan needs {currency}{b}." | Name the actual rule for the country |
| MC-23 | "What could change this: a longer loan, a joint borrower, paying off a card or car loan, or a lower price. Try one." | Offer only levers that the rules allow |
| MC-24 | "This is an estimate, not a decision. A lender may see things differently. You can still talk to a lender, or see homes up to {currency}{z}." | Never imply the user is rejected |
| MC-25 | "Foreign buyers pay extra taxes at purchase, and some lenders limit loans to non-residents. See the full cash needed." | Show the cash view first for foreign buyers |
| MC-26 | "You may not need a loan. See how much cash you would have after selling." | For downsizers; ask about assets before salary |

### 6. Document requests

| ID | String | Translation note |
|---|---|---|
| MC-27 | "Payslips: the latest 3 months. Why: the lender checks your pay. Where: your employer's payroll portal." | Say why, what counts, how recent, where |
| MC-28 | "Tax assessment: the latest year. Where: {taxAuthority} website. We link to it." | Name the authority in the local language |
| MC-29 | "Bank statements must be from the last 3 months. Yours ends 4 months ago." | Show the age check as a hint, not an error |
| MC-30 | "{lenderName} asked for one more document: {docName}. Tick it when you have sent it." | Make the owner visible |

### 7. Status updates

| ID | String | Translation note |
|---|---|---|
| MC-31 | "Waiting on you: sign the loan papers. Due by {date}." | Pattern: owner first, then action, then date |
| MC-32 | "With the bank: checking your documents. Usually 3 to 10 working days (typical, not a promise)." | Always mark typical times as typical |
| MC-33 | "With your lawyer: stamp duty due by {date}." | Keep owner labels short: you, bank, lawyer, developer, land office |
| MC-34 | "This is taking longer than usual (day 14, typical 3 to 10). Ask {owner} for an update." | Offer a copyable message |
| MC-35 | "You marked this done on {date}." / "Reported by {lenderName} on {date}." | Always show who reported a status |

### 8. Rate-reset and refinance alerts

| ID | String | Translation note |
|---|---|---|
| MC-36 | Push title: "Your lock-in ends in 60 days." Body: "From {date} you can switch without a penalty. See if a new rate would save money." | No loan amount on the lock screen by default |
| MC-37 | Email subject: "Your home loan rate changes on {date}" | Plain, no urgency words |
| MC-38 | "From {date} your rate moves from 2.60% to {benchmark} + 0.55%. At today's benchmark that is about 3.60%." | Include the rate the user can check |
| MC-39 | "You get this because you saved your loan on {date}. Change or stop alerts." | Footer on every alert |
| MC-40 | "Remind me in 30 days" (snooze) | Offer snooze before unsubscribe |

## Translation guidance

- **Never build sentences by joining pieces.** Word order for money, dates and conditions differs, so send whole strings with placeholders.
- **Use the lender's and the regulator's own terms** for rate, fee and document names. The [local-language glossary](/lending/kit-local-language-glossary) lists verified terms.
- **Keep acronyms that locals use** (KPR, DSR, SORA, MRR, LTV) and gloss them once on first use.
- **Choose one register per market** and keep it: formal "Anda" in Malay and Indonesian UI, polite neutral wording in Thai, and one second-person form in Vietnamese. Islamic products use "financing" and "profit" wording in Malay and Indonesian, not "loan" and "interest".
- **Allow for length.** Thai has no spaces, so line breaks need a Thai-aware break rule; Vietnamese needs full diacritics in the font.
- **Test numbers in context.** "1.200" reads as 1,200 in Vietnam and Indonesia and as 1.2 in English.

## Pre-flight checklist for any loan screen

- [ ] Every input has a visible label, a unit and a hint.
- [ ] Every result shows a date, a source and "estimate, not an approval".
- [ ] A not-eligible result names the rule and offers a next step.
- [ ] No data is asked for before the first number, and no OTP or ID is needed.
- [ ] Consent is unticked, per lender, and listed field by field.
- [ ] Paid placement is labelled; the default sort is neutral.
- [ ] The text works at 200% zoom, with 24 px targets and a screen reader.
- [ ] Money, dates and percentages are formatted for the market.
- [ ] Every string is a whole sentence with placeholders.

## Recommendations

- **Inference:** Build the money input, result card and consent card as three shared Hive components before any country screen, so the audit fixes land once.
- **Inference:** Follow the existing design language, but use sentence case for money-screen labels because they are read as sentences; the current style is Title Case ([design language](/design/design-language)).
- **Inference:** Treat strings as data. Store each in a versioned file with its rule type and last-checked date, as the rules are stored.
- **Inference:** Test the not-eligible copy with real users before the calculator: it is the screen most likely to cause harm or churn.
- **Inference:** Add the 40 strings to the experiment backlog in [metrics and experiments](/lending/kit-metrics-and-experiments).

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Key facts

| Fact | Detail |
|---|---|
| Observed locale output | en-SG "$1,200,000"; ms-MY "RM 1,200,000"; th-TH "฿1,200,000"; vi-VN "1.200.000 ₫"; id-ID "Rp 1.200.000"[^1] |
| Thai year | 3 November 2026 renders as "3 พฤศจิกายน 2569" (CE plus 543)[^1] |
| Separators | Dots for thousands and commas for decimals in vi-VN and id-ID[^1] |
| Two stress rates, one market | DBS names 3.5%; SingSaver names 4.00%[^5][^6] |
| Audit baseline | Unlabelled fields on 6 of 9 pages; zoom blocked on 8 of 9 ([accessibility audit](/design/accessibility-audit)) |
| Microcopy bank | 40 strings, 8 moments |

## What most people miss

- **A "no" is a design surface.** The not-eligible state is where a tool either teaches or loses trust. Two government tools link out to decline guidance or state that eligibility is not guaranteed.[^8][^9]
- **The same number can be read two ways.** "1.200" differs between English and Vietnamese or Indonesian. Format by the market, and test with local readers.
- **Free tools raised the bar for explanation.** Rumah123 publishes its affordability formula in words, and Bank Mandiri puts a figure on costs the calculator leaves out (about 7% of the credit limit).[^29][^28]
- **Consent timing beats consent wording.** Asking at the hand-off, per lender, does more for trust than any legal sentence.
- **Singapore dollars are "S$", not "$".** The standard locale data drops the "S", so a default formatter is wrong for the market.[^1]

## Questions this page answers

- What UX patterns should a mortgage calculator follow?
- How should a loan tool show a number that might be wrong?
- What should a not-eligible result say?
- How should a loan form handle couples and joint borrowers?
- How are money and dates formatted in Singapore, Malaysia, Thailand, Vietnam and Indonesia?
- What does a good consent screen for sharing loan details with a lender look like?
- Which dark patterns should a loan tool avoid?
- What example copy can I use for rate disclosures, alerts and statuses?
- How should loan microcopy be translated?

[^1]: Observed output of Intl.NumberFormat and Intl.DateTimeFormat for the locales en-SG, ms-MY, th-TH, vi-VN and id-ID, run with Node.js 22.16.0, ICU 77.1, CLDR 47.0 (2026-11-03). https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat
[^2]: Nielsen Norman Group — Progressive Disclosure (accessed 2026-11-03). https://www.nngroup.com/articles/progressive-disclosure/
[^3]: GOV.UK Design System — Question pages pattern (accessed 2026-11-03). https://design-system.service.gov.uk/patterns/question-pages/
[^4]: GOV.UK Design System — Check answers pattern (accessed 2026-11-03). https://design-system.service.gov.uk/patterns/check-answers/
[^5]: DBS Bank — Home loan calculators hub (accessed 2026-11-03). https://www.dbs.com.sg/personal/landing/loans/homeloans/calculate-loans.html
[^6]: SingSaver — Home loan hub (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^7]: Consumer Financial Protection Bureau — Explore interest rates (accessed 2026-11-03). https://www.consumerfinance.gov/owning-a-home/explore-rates/
[^8]: ASIC MoneySmart — Mortgage calculator (updated 2026-10-27; accessed 2026-11-03). https://moneysmart.gov.au/home-loans/mortgage-calculator
[^9]: MoneyHelper (UK) — Mortgage affordability calculator, Wayback snapshot 2026-10-25. http://web.archive.org/web/20261025185133/https://www.moneyhelper.org.uk/en/homes/buying-a-home/mortgage-affordability-calculator
[^10]: Krungsri — Borrowing-power calculator (accessed 2026-11-03). https://www.krungsri.com/th/calculator/home-calculator
[^11]: Rumah123 — KPR eligibility calculator (accessed 2026-11-03). https://www.rumah123.com/kpr/kelayakan-kpr/
[^12]: Nielsen Norman Group — Placeholders in Form Fields Are Harmful (accessed 2026-11-03). https://www.nngroup.com/articles/form-design-placeholders/
[^13]: GOV.UK Design System — Error message component (accessed 2026-11-03). https://design-system.service.gov.uk/components/error-message/
[^14]: W3C — Understanding SC 1.3.5 Identify Input Purpose, WCAG 2.2 (accessed 2026-11-03). https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose.html
[^15]: W3C — Understanding SC 4.1.3 Status Messages, WCAG 2.2 (accessed 2026-11-03). https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
[^16]: W3C — Understanding SC 3.3.7 Redundant Entry, WCAG 2.2 (accessed 2026-11-03). https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html
[^17]: MDN Web Docs — Intl.DateTimeFormat. https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat
[^18]: Unicode Consortium — Common Locale Data Repository (CLDR) (accessed 2026-11-03). https://cldr.unicode.org/
[^19]: batdongsanindex.com — Loan calculator for property purchase (third-party site, not Batdongsan.com.vn; accessed 2026-11-03). https://batdongsanindex.com/cong-cu-tinh-vay-mua-nha-bat-dong-san/
[^20]: Tilleke & Gibbins — New Decree Provides Guidance for Vietnam's PDPL (2026-01-05). https://www.tilleke.com/insights/new-decree-provides-guidance-for-vietnams-personal-data-protection-law/
[^21]: Association of Banks in Singapore — Code of Consumer Banking Practice, effective October 2025. https://abs.org.sg/docs/library/code-of-consumer-banking-practices.pdf
[^22]: Public Bank (Malaysia) — Product Disclosure Sheet: HOME Plan (accessed 2026-11-03). https://www.pbebank.com/media/1wxbeeax/pds-home-en-bm.pdf
[^23]: Tilleke & Gibbins — Bank of Thailand implements new responsible lending regulations (2025-02-24). https://www.tilleke.com/insights/bank-of-thailand-implements-new-responsible-lending-regulations/
[^24]: LuatVietnam — Circular 39/2016/TT-NHNN on lending activities of credit institutions (mirror of the official text, 2016-12-30). https://luatvietnam.vn/tai-chinh/thong-tu-39-2016-tt-nhnn-ve-hoat-dong-cho-vay-cua-to-chuc-tin-dung-112177-d1.html
[^25]: Bank of Thailand, Financial Consumer Protection Center — Home-loan product comparison (accessed 2026-11-03). https://app.bot.or.th/1213/MCPD/ProductApp/HomeLoan
[^26]: Nielsen Norman Group — Deceptive Patterns in UX (accessed 2026-11-03). https://www.nngroup.com/articles/deceptive-patterns/
[^27]: Deceptive Design — Types of deceptive design (accessed 2026-11-03). https://www.deceptive.design/types
[^28]: Bank Mandiri — Kalkulator KPR (accessed 2026-11-03). https://www.bankmandiri.co.id/kalkulator-kpr
[^29]: Rumah123 — KPR affordability methodology page (accessed 2026-11-03). https://www.rumah123.com/kpr/kemampuan-kpr/
