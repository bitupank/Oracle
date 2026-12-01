---
title: "Research gaps and validation plan: from proto-personas to evidence"
category: users
slug: research-gaps-and-validation-plan
order: 5
summary: "What is still unknown about each segment, how to validate each persona with real research (methods, sample sizes, questions) and the riskiest assumptions. The personas rest on public evidence, not interviews."
tags: [research, validation, personas, assumptions, methods, sample-size]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- Every persona in the Oracle is a **proto-persona**: built from regulator data, PropertyGuru's published studies, news, law-firm commentary and public job postings. No interviews were done. Of the 33 personas, 17 are rated medium confidence and 16 low (the author's own rating); none is high.
- Public data can already answer "how many" and "how active". It cannot answer **why** people choose, what they do inside the product, or what they would pay. Those need research.
- Eight assumptions carry the most risk, led by "registered agents are active customers", "chat apps carry the real conversation" and "loan approval is the main drop-off in Malaysia and Thailand".
- The plan has five steps: use existing analytics, run interviews (about 8 to 12 per persona group), run country surveys (about 385 per country for a ±5% margin), usability-test key journeys, then replace proto-personas with validated ones.
- Sample size matters. PropertyGuru itself warns that results for sub-groups under 30 respondents are only indicative.[^1]

## What counts as evidence here

| Evidence type | Examples used | Good for | Limits |
| --- | --- | --- | --- |
| Official statistics | CEA, DOS, HDB, MOM, DOSM, NAPIC[^2][^3] | Counts, rules, trends | No motives or in-product behaviour |
| Company studies | PropertyGuru Singapore (2,000 online respondents)[^1]; Malaysia H1 2026[^4]; Batdongsan.com.vn Q2 2026 (1,000+)[^5] | Stated intent and priorities | Company-run; panel and method details are thin |
| Trade surveys | Rehda, 166 developers[^6]; a Thai developers' association[^7] | Developer-side sentiment | Self-reported; small panels |
| Law-firm commentary | Thai, Malaysian and Vietnamese ownership and broker rules | Plain-language rule summaries | Must be checked against statutes |
| Job postings | PropertyGuru Workday postings[^8] | Role scope | Not actual practice |
| Author's aggregation of CEA open data | Agent activity and concentration[^9] | Who transacts and how often | No hours, income or portal spend |

> **Caution:** PropertyGuru's Singapore study covers citizens and permanent residents only.[^1] Expats and foreign buyers are outside the sample, so those personas rest on other sources.

## What is unknown, by segment

| Segment | What public evidence gives | What is still unknown |
| --- | --- | --- |
| First-time buyers (SG, MY, TH, VN) | Intent, savings behaviour, loan gates | How they use the portal step by step; who else joins the decision and when |
| Upgraders and investors | Intent, tax and loan limits | Segment size; investor behaviour beyond rules |
| Downsizers | 73% of people 55+ do not plan to move[^1] | Whether older users or their children search; accessibility needs |
| Young and expat renters | Age mix, quotas, 204,300 passes[^10] | Rental search journey; room-rental volume off portals |
| Foreign buyers | Legal limits by country | True demand, drop-off at eligibility, nationality mix |
| Team leaders | Concentration of sales[^9] | Spend, lead sources, team size, attribution needs |
| New and part-time agents | Tenure and activity[^9] | Hours worked, reasons for low activity, willingness to pay |
| Agency owners | 997 agencies; 924 with 10 or fewer agents[^11] | Who pays portal fees; recruiting and retention drivers |
| Malaysian, Thai and Vietnamese brokers | Registration rules, Vietnam's roughly 300,000 brokers[^12] | Counts in Malaysia and Thailand; working practice |
| Developers | Offline-heavy spend[^13] | Budgets, decision makers, data needs |
| Lenders and brokers | Rules and rejection rates | Why applications fail; broker economics |
| Regulators | Mandate and open data[^14] | Priorities and pain points with platforms |
| PropertyGuru staff | Role scope in postings | Real workflows, tools and constraints |

> **Not disclosed:** No public data was found on PropertyGuru's product usage, conversion, retention by agent type, or pricing. No Malaysian or Thai agent headcount was found either.

## The eight riskiest assumptions

1. **"Registered agents are active customers."** At least 37% of Singapore's registered agents recorded no residential transaction in 2025.[^9] *Test:* with consent, match agents' registration numbers to CEA records and portal activity. *Decision rule (proposed):* if fewer than half of paying agents transact, redesign tiers for low-volume agents.
2. **"Chat apps carry the real conversation."** LINE reaches 78.2% of Thais and Zalo 77.0% of Vietnamese.[^15][^16] *Test:* compare click-to-chat with in-app message volume, then interview agents about where leads go cold.
3. **"Family co-decision shapes search."** 64.5% of younger married HDB residents live with or near parents.[^17] *Test:* prototype a share-shortlist link and count shares per session.
4. **"Loan approval is the main drop-off in Malaysia and Thailand."** Developers report 31%-45% rejection in a Malaysian price band and nearly 40% in Thailand under THB3 million.[^6][^18] *Test:* follow-up survey of enquirers three months later; interview developers and bank staff.
5. **"Foreign buyers drop off when eligibility is unclear."** *Test:* A/B test an eligibility badge and explainer, and measure completion of the enquiry.
6. **"Developers want cross-channel attribution."** PropertyGuru says developers still spend heavily offline.[^13] *Test:* 6 to 8 developer interviews on how they judge channels.
7. **"Part-time agents are a distinct segment."** Low activity may reflect non-residential work or retirement from the trade. *Test:* an agent survey on hours and income sources.
8. **"Internal personas reflect real roles."** They come from postings only. *Test:* 4 interviews per role, with permission.

## The validation plan

| Step | Method | Sample (proposal) | Answers |
| --- | --- | --- | --- |
| 1 | Existing analytics and CRM review | All available data | Behaviour, funnels, agent activity; tests assumptions 1, 2 and 5 |
| 2 | Semi-structured interviews | Seekers 8 to 10 per persona and country; agents 12 per country (4 top, 4 mid, 4 low volume); developers 6 to 8; lenders 5 to 6; regulators and associations 2 to 3; staff 4 per role | Why, context, language, family role |
| 3 | Online surveys | About 385 per country for ±5%; about 150 per segment for ±8% | Size and prevalence |
| 4 | Usability tests of key [journeys](/users/journeys) | 5 to 6 participants per round and persona | Task success, friction |
| 5 | Two-week diary study with agents | About 10 agents | Real lead handling, WhatsApp use |

> **Estimate:** Sample sizes are the author's arithmetic for a simple random sample at 95% confidence: n = 1.96² × 0.25 ÷ margin². That gives about 385 for ±5%, about 1,070 for ±3% and about 150 for ±8%. A sample of 2,000 would have about ±2.2%, but a sub-group of 30 has about ±18%, which is why PropertyGuru's own note about n below 30 matters.[^1] Online panels add bias that these formulas ignore. Compare HDB's household survey, which reports a ±6.0% margin per town from 7,023 households and 1,661 single occupiers.[^3]

> **Inference:** The interview counts follow common qualitative practice of stopping when new interviews add little. They are proposals, not rules.

> **Inference:** Priority order (proposal): first the agent personas in Singapore, where public data already exists and revenue depends on them; then first-time buyers in Malaysia and Thailand, where the loan gate is steepest; then foreign buyers; then developers; then the remaining personas.

## Question bank

- **First-time buyers:** "Tell me about the last time you searched for a home online. What did you do next?" "Who else was involved, and when did you bring them in?" "When did you learn what loan you could get?" "What made you stop?"
- **Upgraders and investors:** "How did you decide the order: sell first or buy first?" "Which numbers did you check before you viewed anything?"
- **Renters and expats:** "How did you decide a listing was real?" "What did you not understand in the lease?"
- **Foreign buyers:** "At what point did you learn about the ownership limits?" "What would have saved you a trip?"
- **Agents:** "Walk me through your last closed deal from first message." "What do you do when a WhatsApp message arrives at 10 pm?" "What made you renew or not renew?"
- **Part-time agents:** "How many hours a week do you spend, and what else do you do?"
- **Developers:** "How do you decide the marketing mix for a launch?" "What would you need to trust a portal's lead numbers?"
- **Lenders and brokers:** "Which documents most often cause rejection?"
- **Regulators and associations:** "What do you see in listings that harms consumers?"
- **Staff:** "What question do you ask of data that you cannot answer today?"

## Ethics and practicalities

- Get consent, record in the participant's language, and anonymise outputs. Never publish names or usernames.
- Do not infer population-level conclusions from small studies. Report each result with its sample size and date.
- Public registers can identify individual agents. **Check:** Singapore's data-protection rules and the open-data licence terms before contacting anyone found through a register.
- Recruit across languages: English, Mandarin, Malay and Tamil in Singapore; Bahasa Malaysia; Thai; Vietnamese.

## What most people miss

- **Public data should come first.** CEA data already shows concentration and churn, so interviews should spend time on "why", not "how many".[^9]
- **The studies we lean on skip whole segments.** The Singapore study excludes non-residents, and PropertyGuru flags sub-groups under 30 as indicative.[^1] Claims about narrow groups, such as higher-income singles aged 35 to 39, are fragile.
- **Names make proto-personas feel real.** Once a name and a quote appear on a slide, people treat them as people. Keep the "Illustrative composite" label and plan the replacement.
- **The thinnest evidence is where product decisions are biggest:** family co-decision in Thailand and Vietnam, developer needs, and in-product behaviour.
- **Counting agents differs by source.** PropertyGuru's own KPI counts subscribed agents, and in Vietnam agents who top up their accounts, so any agent figure it quotes is not a regulator headcount.[^13]

## Questions this page answers

- Are PropertyGuru's personas based on real interviews?
- What do we not yet know about PropertyGuru's users?
- How should PropertyGuru validate its personas?
- How many people should we interview or survey for each segment?
- What are the riskiest assumptions about agents and home seekers?
- What questions should researchers ask first-time buyers, agents and developers?
- Why does a sample under 30 people give unreliable results?
- Which user segments have the weakest public evidence?

[^1]: PropertyGuru Group — PropertyGuru Study Finds Singapore Homebuyers Turning More Pragmatic as Housing Priorities Shift (2026-04-20). https://www.propertygurugroup.com/newsroom/propertyguru-study-finds-singapore-homebuyers-turning-more-pragmatic-as-housing-priorities-shift/
[^2]: Singapore Department of Statistics — Report on the General Household Survey 2025, press release (2026-06-30). https://www.singstat.gov.sg/files/f3a96353-4932-462c-bd5e-bad2ca7377bd.pdf
[^3]: Housing & Development Board (HDB) — Sample Household Survey 2023/24 Monograph 1 (2025). https://www.hdb.gov.sg/-/media/hdb-pulse/publications/hdb-publications/Sample-Household-Survey-2023-24-Monograph-1.pdf
[^4]: PropertyGuru Group — Sustainability, Climate Risk, and Liveability Now Shape How Malaysians Think About Home (2026-09-08). https://www.propertygurugroup.com/newsroom/propertyguru-sustainability-climate-risk-and-liveability-now-shape-how-malaysians-think-about-home/
[^5]: Nhân Dân — Người mua bất động sản chuyển từ kỳ vọng tăng giá sang ưu tiên giá trị thực, reporting the Batdongsan.com.vn Q2/2026 survey (2026-08-20). https://nhandan.vn/nguoi-mua-bat-dong-san-chuyen-tu-ky-vong-tang-gia-sang-uu-tien-gia-tri-thuc-post983119.html
[^6]: Malay Mail — Financing hurdles bite hard as Malaysians face rising loan rejections, slowing property sales, Rehda warns (2026-03-13). https://www.malaymail.com/news/malaysia/2026/03/13/financing-hurdles-bite-hard-as-malaysians-face-rising-loan-rejections-slowing-property-sales-rehda-warns/212485
[^7]: Bangkok Post — Mortgage rejection rates expected to remain high (2025-04-10). https://www.bangkokpost.com/property/2999699/mortgage-rejection-rates-expected-to-remain-high
[^8]: PropertyGuru (Workday careers site) — Product Design Manager, Ho Chi Minh City (2026-10-22). https://propertyguru.wd105.myworkdayjobs.com/PropertyGuru/job/HCM/Product-Design-Manager_JR100905-1
[^9]: Council for Estate Agencies via data.gov.sg — CEA Salespersons’ Property Transaction Records (residential), open dataset, updated 2026-10-16; author's aggregation. https://data.gov.sg/datasets/d_ee7e46d3c57f7865790704632b0aef71/view
[^10]: Ministry of Manpower (Singapore) — Foreign workforce numbers (June 2026). https://www.mom.gov.sg/foreign-workforce-numbers
[^11]: Council for Estate Agencies (CEA) — Industry statistics (updated 2026-01-16). https://www.cea.gov.sg/about-cea/newsroom-publications/industry-statistics/
[^12]: CafeF — Chỉ 10% môi giới bất động sản có chứng chỉ hành nghề (2026-03-29). https://cafef.vn/chi-10-moi-gioi-bat-dong-san-co-chung-chi-hanh-nghe-188260329091606181.chn
[^13]: PropertyGuru Group Ltd (SEC EDGAR) — Annual Report on Form 20-F for FY2023 (2024-03-22). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^14]: Council for Estate Agencies (CEA) — Vision and mission (2025-08-14). https://www.cea.gov.sg/about-cea/who-we-are/vision-and-mission/
[^15]: DataReportal (Kepios) — Digital 2026: Thailand (2025-11). https://datareportal.com/reports/digital-2026-thailand
[^16]: DataReportal (Kepios) — Digital 2026: Vietnam (2025-11). https://datareportal.com/reports/digital-2026-vietnam
[^17]: Housing & Development Board (HDB) — Sample Household Survey 2023/24: Family Bonds Remained Strong, With More Living Nearer to Each Other (2025-11-26). https://www.hdb.gov.sg/hdb-pulse/news/2025/sample-household-survey-2023-24
[^18]: The Nation Thailand — Homes and condos under THB3 million slump as banks reject nearly 40% of loans (2026-01-08). https://www.nationthailand.com/blogs/business/property/40060924
