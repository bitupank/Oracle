---
title: "Risks and guardrails for a portal loan tool: conduct, calculation, data, fairness, scams and a launch checklist"
category: lending
slug: kit-risks-and-guardrails
order: 7
summary: "The risk register for loan support: conduct and conflicts, rule-change and calculation risk, data and security, fairness, scams, incident response, records, human hand-off, regulator mapping and a pre-launch checklist."
tags: [design kit, risk, conduct, fairness, scams, incident response, compliance, checklist, guardrails]
countries: [ALL]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- **The five risks that matter most (Inference):** a wrong or stale number that costs someone a deposit; steering caused by paid placement or referral fees; data used for more than the user agreed (the "one enquiry, many calls" problem); scams that borrow the portal's name; and unfair outcomes hidden inside experiments or defaults.
- **The rules to honour are many and move.** The lending personas record 93 distinct rule flags (law, regulator rule, government scheme and bank practice) that a tool has to respect ([personas and loans](/lending/personas-and-loans)). Rules change on dates: Singapore's flat income ceiling rose to S$16,000 for applications from 24 August 2026.
- **The lender is usually the regulated party, not the portal.** A portal's duties come from advertising, data protection, consumer protection, its lender contracts and any broking it does. Each country's [rules-for-a-lending-portal page](/lending/kit-portal-rules-compared) holds the detail; this page keeps to design guardrails and high-level mapping.
- **Guardrails are product requirements, not policy documents:** versioned rules with a calendar, golden-case tests, a consent ledger, labelled sponsorship, a visible human hand-off, and an incident process built to the shortest breach clock.
- **A 26-item pre-launch checklist** closes the page. Nothing here is legal advice.

## Risk register

Ratings are the author's judgement (Inference) on likelihood (L) and impact (I): H high, M medium, L low.

| ID | Risk | L / I | Early signal | Guardrail | Owner |
|---|---|---|---|---|---|
| R1 | A stale rule gives a wrong number | M / H | A regulator notice not yet in the rules file | Rules calendar, change watch, "rules last checked" banner, kill switch | Product and compliance |
| R2 | A calculation bug | L / H | A test fails; support tickets cite wrong instalments | Golden cases, property tests, two-person review of any formula change | Engineering |
| R3 | Overstated certainty ("you qualify", "pre-approved") | M / H | Copy that drops the word "estimate" | Copy lint, label rules, lender-issued status only | Design and compliance |
| R4 | Steering by paid placement | M / H | A paying lender always first | Neutral default sort, labelled sponsorship, ranking audit | Product |
| R5 | Referral-fee conflicts, including agents | M / M | Rewards tied to loan size or a single lender | Disclosure, flat or neutral fees, agent-reward review | Partnerships |
| R6 | Selling a loan to someone who does not need one | M / M | Lender content on rental or downsizer journeys | Need check first; suppress offers where no loan need | Design |
| R7 | Over-collection and misuse of data | H / H | Contact data asked before value; repeated lender calls | Data minimisation, one lender per consent, call caps | Privacy |
| R8 | Breach of income, debt or document data | L / H | Unusual access to saved plans | Field encryption, access logs, no documents in MVP | Security |
| R9 | Cross-border transfer non-compliance | M / M | One shared store for five countries | Transfer file per country; localisation review | Privacy |
| R10 | A lender or vendor misuses data | M / H | A vendor without breach-notice terms | Data-processing agreements, audits, deletion on withdrawal | Legal |
| R11 | Unfair outcomes in defaults or experiments | M / H | Different results by group with no rule reason | No protected attributes; outcome checks; review board | Data and ethics |
| R12 | Scams and impersonation | M / H | Fake offers using the portal's name | Sender authentication, in-app inbox, takedown route | Security |
| R13 | Dark patterns | M / M | Complaints about calls, fees or consent | Anti-dark-pattern tests ([UX patterns](/lending/kit-ux-patterns-and-microcopy)) | Design |
| R14 | Inaccessible money forms | H / M | Unlabelled fields, blocked zoom | WCAG 2.2 AA gate in release | Design and engineering |
| R15 | Slow incident response | L / H | No on-call for the data team | Runbook, drills, regulator templates | Security |
| R16 | Missing records | M / M | No rules version on a number | Calculation snapshot and consent ledger | Compliance |
| R17 | Over-reliance on one lender | M / M | One partner supplies most leads | At least three lenders per market before any ranking claim | Partnerships |

## Conduct risk: steering, mis-selling and conflicts of interest

**What the site's own evidence shows.** PropertyGuru's results pages default to a "Recommended" sort with no explanation, and agents pay for visibility ([website audit](/design/website-audit)). The audit already proposes explaining paid placement.[^1] PropertyGuru Finance earned a commission per matched loan and also sold lender advertising, and the archived 2024 page text read for this work had no sentence saying so ([design brief](/lending/kit-design-brief)). An archived Malaysian agent-site page title shows a loan-referral rewards programme, which is a conflict if agents are paid for loan referrals.

**Benchmarks for disclosure.** SingSaver says the banks pay the advisory fee, not the user.[^2] Habito, a UK broker, explains three fee models, shows worked amounts and states its regulator registration.[^3] A UK regulator's fair-value guidance says a product gives fair value where what is paid is reasonable relative to the benefits and expects firms to monitor that, including for different customer groups.[^4]

**Conflict map**

| Who pays the portal | For what | Conflict | Guardrail |
|---|---|---|---|
| Lender | A lead or a funded loan | Pushes the paying lender | Neutral sort; at least three lenders; labelled sponsorship |
| Lender | Advertising | Looks like advice | "Sponsored" label on every ad unit |
| Agent | A subscription | Wants buyers sent to their listing | Separate the loan tool from listing ranking |
| Developer | New-launch placement | Wants a house lender or fast sign-up | Show all lenders, not only the developer's partner |
| Agent, if rewarded for loan referrals | A referral reward | Steers to the paying lender | Disclose, or do not pay |

**Rules (Inference)**

1. Say who pays, where the user looks, in one sentence.
2. Sort by a neutral measure by default (for example total cost over five years) and name it.
3. Never show a "best rate" claim without the method and the date.
4. Do not tie any reward to loan size.
5. Keep the loan tool out of the listing-ranking system.
6. Offer the "talk to a person" route even where the portal earns nothing from it.

## Calculation and rule-change risk

A calculator is a rules database with a user interface. Its risk is that a rule is wrong, late or misapplied.

| Control | Spec | Example |
|---|---|---|
| Versioned rules | Each country's rules file has a version, an as-of date and a source per rule | `SG-2026-11-02` stamped on every result |
| Rules calendar | Every rule with an end date gets an alert 90, 30 and 7 days before it ends | Thailand's loan-to-value relief runs to 30 June 2027 and Indonesia's to 31 December 2027, after Bank Indonesia's extension on 21 October 2026 ([rules compared](/regulations/mortgage-lending-rules-compared)) |
| Change watch | Owner per regulator; weekly check; link to the [regulatory watchlist](/regulations/regulatory-watchlist) | A new notice opens a ticket within 2 working days |
| Golden cases | At least 5 worked cases per country that a lawyer or lender has reviewed | First home, second home, couple with one earner, self-employed, foreigner |
| Property tests | The engine's own tests: loans repay to zero; formulas invert; extra payments shorten the loan | See [calculator logic](/lending/kit-calculator-logic-explained) |
| Two-person change | Any change to a number needs a second reviewer and a changelog line | Rules file diff reviewed before release |
| Stale banner | Show "These rules were last checked on {date}" when older than a set number of days | See the state in the UX page |
| Kill switch | Turn off a country's eligibility output within an hour | Calculator falls back to "estimate only, rules under review" |
| Disagreement log | When a lender's decision differs from the estimate, record the reason | Feeds rule fixes and the "decline reasons" list |

> **Insight:** Two Singapore pages quote different stress rates for the same market, 3.5% on a bank's page and 4.00% on a broker's.[^5][^6] The gap is not necessarily an error: one is a lender's practice and one a floor. It shows why every result must name its test rate, its source and its type.

**Rollback.** Keep the last three rules versions deployable. If a defect is found, roll back first, then fix. Tell users whose saved plans used the faulty version.

## Data and security risk

The [data page](/lending/kit-data-and-integrations) sets the model and the retention principles. The risk view adds three points.

- **Contact misuse is the most visible harm.** Reviewers of the portal apps complain of spam calls and data exposure, 23 of 693 complaint reviews, 19 of them in Vietnam ([voice of the customer](/design/voice-of-customer)). In the loan tool, one consent must mean one lender and one contact.
- **Processors can be fined directly** in Malaysia and Thailand; in one Thai case the system vendor's fine was six times the retailer's ([cross-border data protection](/regulations/cross-border-data-protection-compared)). Every vendor contract needs breach-notice and deletion duties.
- **Financial data classes differ.** Indonesia names personal financial data a "specific" category with heightened duties;[^7] Vietnam's new law defers its sensitive list to a decree. Treat income, debt and documents as the most sensitive fields everywhere.

**Controls:** field-level encryption; no sensitive fields in analytics events, URLs or support tickets; role-based access; an access log; short retention for drafts; no document storage in the MVP; secrets in a vault; dependency and bot protection; penetration tests before launch.

## Fairness and explainability

**What good looks like in the benchmarks.** Singapore's central bank co-created four principles for the use of data analytics and AI in financial decisions: fairness, ethics, accountability and transparency, with a follow-on toolkit.[^8] The US rule on adverse action requires a statement of specific reasons for a refusal and says that "failed to achieve a qualifying score" alone is not enough; this is a US rule, used here as a benchmark for explainable declines.[^9] The UK regulator expects firms to evidence outcomes, including for different groups.[^4]

**Design rules (Inference)**

1. **No protected attributes** (race, religion, gender and similar) as inputs, defaults or segmentation keys. Residency or nationality appears only where a rule uses it, and then the rule is named.
2. **Every refusal has reasons in plain words** and a "what could change this" list ([microcopy MC-22 to MC-24](/lending/kit-ux-patterns-and-microcopy)).
3. **Defaults are tested for outcomes.** If a preset (for example a default tenure) changes the share of users shown "not eligible" by group, review it.
4. **Persona presets are labels, not scores.** A preset fills inputs; it never changes what a lender is shown.
5. **A human review route exists** for any user who disputes a result.
6. **Experiments follow a fairness checklist** ([metrics and experiments](/lending/kit-metrics-and-experiments)).
7. **Foreign-buyer rules are shown as rules.** Extra taxes and lender limits for non-residents are facts of the market; never infer them from a name or an IP address.

## Scams and impersonation

> **Inference:** Loan scams usually follow a few patterns: a fake "pre-approval" message, a request for an advance fee, a fake lender or agent, and a move to a private chat. The site's evidence on fake or misleading content is about listings, but the same trust gap applies.

The voice-of-customer work found fake or misleading listings in 9% of complaint reviews, "fake agents" in 13% of Malaysian complaints and a Singapore regulator action on 324 complaint cases about misleading advertisements in 2023 to 2025 ([voice of the customer](/design/voice-of-customer)). Thailand's regulators list an informal-finance reporting line, and Thai complaint bodies are in the [Thai consumer-protection page](/lending/thailand-consumer-protection-and-complaints).

| Control | Spec |
|---|---|
| One trusted inbox | All loan messages appear in the app and are signed; emails say "check the app" |
| Sender authentication | SPF, DKIM and DMARC on every sending domain; a stable sender name |
| Never ask for money | A line in every message: "We never ask you to pay a fee to get a loan" |
| Lender identity | Show the lender's licence or registration with a link to the regulator's register; avoid the word "verified" |
| Report button | "Report this message" on every lender or agent contact; triage within one working day |
| Takedown | A route to ask a messaging platform or registrar to remove copies of the portal's name |
| Account security | Passkeys or one-time codes that can be pasted; alerts on new devices |

## Incident response, records and human hand-off

**Incident response.** Build one runbook to the shortest clock across the five countries. The comparison page sets out the clocks: about 72 hours in all five, with different start points, and the strictest start at detection ([cross-border data protection](/regulations/cross-border-data-protection-compared)).

| Severity | Example | First response | Who is told |
|---|---|---|---|
| 1 | Income or document data exposed | Within 1 hour | Security lead, DPO, legal; regulators and users per country |
| 2 | Wrong rules version live | Within 4 hours | Product, compliance; roll back; notify affected users |
| 3 | Spam or scam campaign using the name | Within 1 working day | Security, support; takedown |
| 4 | Defect with no harm | Next sprint | Product |

**Records.** Keep: the consent ledger, the calculation snapshot (inputs, rules version, outputs), the disclosure version shown, hand-off logs (who got what, when), complaint logs and rules changelogs. Retention periods are set per country with counsel and per lender contract (**Not disclosed** here).

**Human hand-off.** Offer "Talk to a person" on every loan screen. Escalate on these triggers: the user says they cannot pay or are in arrears; a complaint; a suspected scam; a user who appears vulnerable (for example a retiree who may not need a loan); a lender decision that differs sharply from the estimate. The person needs the calculation snapshot and consent record, not the user's documents.

> **Copy (Illustrative):** "Not sure about this number? Talk to a person. We will not ask you to pay anything or to share documents."

## Regulator expectations at a high level

This is a map for design, not legal advice. Detail sits in each country's consumer-protection and portal-rules pages.

| Country | Lender regulator and conduct regime | Complaint route | What the portal should assume |
|---|---|---|---|
| Singapore | Central bank loan rules; banks' consumer code and fact-sheet duty; estate-agent regulator for agents; privacy commission | Bank, then the financial disputes centre | Lender-side duties flow to contracts; agent advertising rules apply; consent for personal data ([Singapore rules](/lending/singapore-lending-rules-and-ratios)) |
| Malaysia | Central bank disclosure policy and product disclosure sheets; consumer credit commission; housing ministry | Lender, then the central bank's contact centre and the financial ombudsman; a debt-counselling agency; a homebuyer tribunal for developer claims | Quote effective rates; separate Islamic terms; document that DSR limits are bank practice |
| Thailand | Central bank responsible-lending notification (2025) and market-conduct rules; consumer protection board | Central bank consumer centre; consumer board | Show minimum and maximum rates in multi-product ads; avoid taglines pushing borrowing ([Thai consumer protection](/lending/thailand-consumer-protection-and-complaints)) |
| Vietnam | State Bank lending circular; consumer protection law handled by the trade ministry | Bank unit; State Bank; courts or arbitration | Lender gives rate and fee disclosures before signing; no pre-ticked consent. No national debt-relief scheme was found for November 2026 and restructuring is the lender's decision, so hardship prompts in a tracker should point to the lender. Whether Decree 248/2026 under the E-Commerce Law reaches portals was not confirmed |
| Indonesia | OJK consumer protection and product summary duty; Bank Indonesia | Bank unit; OJK contact centre 157; alternative dispute scheme | Product summary before decision and signing; unbundled consent; the regulator's own site is unreliable to check |

## Pre-launch checklist

**Numbers and rules**
- [ ] Every rule has a source, a date and a type (law, regulator rule, scheme, bank practice).
- [ ] Golden cases pass for every country live.
- [ ] A rules calendar is running and has an owner.
- [ ] The kill switch has been tested.
- [ ] Every result shows the rules version, date and "estimate, not an approval".

**Conduct**
- [ ] "Who pays us" appears beside every offer.
- [ ] The default sort is neutral and described.
- [ ] Sponsored units are labelled.
- [ ] No "pre-approved" or "approved" text exists without a lender record.
- [ ] Agent loan-referral rewards are disclosed or removed.

**Data**
- [ ] Consent is unticked, per lender and field by field.
- [ ] Withdrawal works end to end, including at the lender.
- [ ] Vendor contracts carry breach-notice and deletion duties.
- [ ] A transfer file exists for each country.
- [ ] No sensitive field appears in analytics, URLs or tickets.

**Fairness and access**
- [ ] No protected attributes are used.
- [ ] Declines show reasons and next steps.
- [ ] Experiments have a fairness check and guardrails.
- [ ] WCAG 2.2 AA tests pass at 200% zoom with a screen reader.

**Safety and operations**
- [ ] Sender authentication is live.
- [ ] A report button and takedown route exist.
- [ ] The incident runbook is drilled to the shortest breach clock.
- [ ] A "talk to a person" route is staffed.
- [ ] Complaint intake routes to the lender and the country's dispute scheme.
- [ ] Records retention is set per country.
- [ ] Legal sign-off for each country exists in writing.

Information only, as of November 2026. Not legal or financial advice. Confirm with the lender, the regulator and a licensed professional.

## Recommendations

- **Inference:** Make the calculation snapshot and the consent ledger launch blockers. Without them, no other control can be proved.
- **Inference:** Fund a rules owner per country before launch; a rule-change process with no owner is the likeliest cause of a wrong number.
- **Inference:** Decide the agent-reward question early ([open questions](/lending/kit-open-questions)); it affects disclosure design and data flows.
- **Inference:** Treat the word "verified" as reserved for listings. Use "licensed lender", "estimate" and "indicative" for loans.
- **Inference:** Run a tabletop incident drill with a fake data exposure in the first month after launch.

## Key facts

| Fact | Detail |
|---|---|
| Rule flags in the persona data | 93 distinct flags across 33 personas ([personas and loans](/lending/personas-and-loans)) |
| Singapore flat income ceiling | S$16,000 for applications from 24 August 2026 (persona data) |
| Stress rates quoted for Singapore | 3.5% (a bank page) and 4.00% (a broker page)[^5][^6] |
| Spam-call complaints | 23 of 693 complaint reviews; 19 in Vietnam |
| Breach clocks | About 72 hours in all five countries; start points differ |
| Singapore fairness principles | Fairness, ethics, accountability, transparency[^8] |

## What most people miss

- **Disagreement between sources is itself a risk.** A tool that shows one stress rate with no name invites doubt when a user sees another number elsewhere.
- **The deposit is the real stake.** The personas' harm lists are mostly about money paid before a loan decision: an option fee, a launch deposit or a booking fee.
- **Referral rewards for agents are a conflict hiding in plain sight.** One archived agent-site page title shows such a programme existed.
- **A rules calendar beats a rules database.** Relief schemes end on dates; a correct number can become wrong overnight.
- **Declines need reasons.** Even a rule written for another country (the US adverse-action rule) shows the standard: reasons must be specific.[^9]

## Questions this page answers

- What are the main risks of adding loans to a property portal?
- How should a loan tool avoid steering users to paying lenders?
- How can a mortgage calculator stay correct when rules change?
- What should a portal do if its loan data is breached?
- How should a loan tool handle fairness and explainability?
- How can a portal protect users from loan scams using its name?
- When should a loan tool hand a user to a person?
- What do regulators expect of a loan comparison tool in each country?
- What should be checked before launching a loan feature?

[^1]: Internet Archive — PropertyGuru Singapore apartment and condo search results, snapshot 19 Apr 2026 (the page the design audit used to describe the "Recommended" sort). https://web.archive.org/web/20260419044139/https://www.propertyguru.com.sg/property-for-sale?propertyTypeCode=APT&propertyTypeCode=WALK&propertyTypeGroup=N
[^2]: SingSaver — Home loan hub (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^3]: Habito — How much is a mortgage broker (accessed 2026-11-03). https://www.habito.com/mortgage-broker/how-much-is-a-mortgage-broker
[^4]: Financial Conduct Authority — Price and value outcome: good and poor practice update (published 2024-09-16, updated 2026-07-10). https://www.fca.org.uk/publications/good-and-poor-practice/price-value-outcome-good-poor-practice-update
[^5]: DBS Bank — Home loan calculators hub (accessed 2026-11-03). https://www.dbs.com.sg/personal/landing/loans/homeloans/calculate-loans.html
[^6]: SingSaver — Home loan hub, stress-test wording (accessed 2026-11-03). https://www.singsaver.com.sg/page/home-loan
[^7]: BD Emerson — Indonesia PDP Law: compliance with Law No. 27 of 2022 (accessed 2026-11-03). https://scanner.bdemerson.com/privacy-services/indonesia-pdp-law/
[^8]: Monetary Authority of Singapore — Veritas initiative and the FEAT principles (accessed 2026-11-03). https://www.mas.gov.sg/schemes-and-initiatives/veritas
[^9]: Consumer Financial Protection Bureau — Regulation B, section 1002.9: notifications (US; read 2026-11-03 by a research assistant, benchmark only). https://www.consumerfinance.gov/rules-policy/regulations/1002/9/
