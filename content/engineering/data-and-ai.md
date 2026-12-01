---
title: "PropertyGuru's data platform and AI: what is public"
category: engineering
slug: data-and-ai
order: 3
summary: "What PropertyGuru has said about its data stack, machine learning and AI from 2020 to 2026: recommendations, image moderation, GuruGPT and AI search, who built them, and what the 2025 closures changed."
tags: [data, ai, machine-learning, generative-ai, moderation, recommendations, governance]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- Most of PropertyGuru's AI sits inside the marketplace: a recommendation feed (GuruPicks, 2023), AI image moderation (AIME), generative AI for listing text, an AI video tool for agents, a Singapore policy chat assistant (GuruGPT) and an "AI search" feature whose code shows in page data from May 2025, but whose switch was still off on all four consumer home pages in autumn 2026.[^1][^2][^16][^5][^6][^7][^8]
- AIME reviews more than 8 million listing images a month. The company says it correctly flags 98% of non-compliant images, and a human reviews every flagged image before action.[^2]
- The stand-alone data business (DataSense, ValueNet, ProxyPrice and the API products) sat in the "data and software solutions" unit, which was shut in February 2025. Thirty-four data and fintech staff were moved to other roles.[^3][^4][^1]
- The data stack, as far as it is public: Google BigQuery as the warehouse (since at least 2020), Redshift, Fivetran for data loading, Kafka on Amazon MSK, Segment and Braze for events and messages, and Looker (2020) and Tableau (named in a 2026 ad) for dashboards. A 2025 ad adds real-time pipelines and a move to Medallion layers.[^9][^11][^12][^5][^13][^19]
- **Not disclosed:** which AI model providers are used, how models are trained, and how valuation or fraud models perform.

## Timeline of data and AI products

| Date | Item | What it does | Source |
|---|---|---|---|
| Apr 2019 | Computer-vision photo checks | Blocks phone numbers, faces and call-to-action text on listing photos | 2020 interview[^9] |
| 2019 | PropertyGuru Lens | Camera-based search: point the app at a building | 2020 interview[^9] |
| Mar 2020 | PropertyGuru Finance | Digital mortgage service (closed Feb 2025) | Case study; news[^10][^3] |
| Dec 2020 | MyProperty Data bought | Malaysian data-analytics business | 20-F[^1] |
| Aug 2021 | Brickz.my bought with iProperty Malaysia | Malaysian transaction-price site; both are now PropertyGuru group assets | Press release; 20-F[^15][^1] |
| 2022 | Promoted Listings; Agent Ratings and Reviews | Paid reach products; star ratings for agents | 20-F[^1] |
| 2023 | GuruPicks; upgraded AI image moderation; Lead Management | Recommendation feed; photo checks; agent enquiry inbox | 20-F[^1] |
| 2024–25 | AI video tool for agents | Turns listing photos and text into videos; use per listing rose from 1.3 (2024) to 2.9 (2025) | Interview, 2026[^2] |
| 2025 | GuruGPT beta; AI principles | Chat assistant on Singapore housing policy; company-wide AI rules | Interview, 2026[^2][^14] |
| Feb 2025 | Data and software solutions closed | DataSense, ValueNet, ProxyPrice line ends as a business | News[^3][^4] |
| May 2025 | "AI search" wording in Singapore page data | A search-box label ("Describe what you are looking for"), example prompts and filter settings; none on 1 Jan 2025. Malaysia's Jun 2025 page has only empty placeholders | Archived pages[^20][^16][^21] |
| 2025 | Data-engineer ad, Kuala Lumpur | A "Data COE" moving to Medallion layers with real-time pipelines first | Job ad[^19] |
| Jul 2026 | AIME at scale | 8 million+ images a month; 98% stated accuracy | Interview[^2] |
| Sep–Oct 2026 | "AI search" API host and banner settings | Host setting on the Singapore, Malaysia, Thailand and iProperty Malaysia homepages; a Singapore banner promotes AI Search; the on/off flag is false on all four | Archived pages[^5][^6][^7][^8] |

## What each product does

### Recommendations
The 20-F says the company trains personalised recommendation models on session data from "millions of visitors" and listings. GuruPicks launched in 2023 as a recommendation-powered feed, and the Singapore app has a deep link for it.[^1][^17] In 2020 the data-science director described recommendations that adapt after two or three clicks on a property.[^9] The company told AWS that Kafka streams of listings and user actions feed recommendations and market analytics.[^12]

### Listing quality and image moderation (AIME)
AIME is an internal moderation engine that checks listing photos for edits that mislead, such as altered layouts. Its 98% figure means the share of non-compliant images it correctly identifies. The interview gives no false-alarm rate, so how often it wrongly flags good images is not public. Flagged images go to a human reviewer before action. The chief product and technology officer says AIME and GuruGPT both use established computer-vision and large-language-model capabilities, tuned on property data.[^2] The 20-F adds that the company upgraded its AI image moderation in 2023 and tightened listing rules (photos and precise location).[^1]

### Chat and AI search
GuruGPT is a chat assistant focused on Singapore housing rules: loans, eligibility, grants and loan-to-value limits. It launched in beta in 2025, had handled more than 12,000 queries by July 2026, and grew 35% month on month.[^2] Separately, AI search leaves a trail in the page data of the shared consumer platform. The Singapore homepage of 28 May 2025 already carried a search-box label ("Describe what you are looking for"), example prompts and filter settings for buy, rent and room. The 1 January 2025 copy did not, and Malaysia's June 2025 copy held only empty placeholders.[^16][^20][^21] By September–October 2026 all four consumer sites listed a dedicated AI-search API host, and Singapore's page carried banner text promoting "AI Search" with a link to an /ai-search path. Yet the AI-search switch (`isAiSearchEnabled`) is false in the home-page data of all four sites.[^5][^6][^7][^8] A Vietnam product-manager job ad lists "AI conversational search" as a feature to build.[^13]

> **Inference:** the strings were in place by 28 May 2025 and the home-page switch was still off about 16 months later, so this looks like a staged build or a limited test, not a finished launch. I cannot tell from page data whether AI search is live on other pages or for a share of users. It is separate from GuruGPT, which answers housing-policy questions in chat. The example prompts (such as "4-room HDB in Tampines under 800K") suggest it turns a typed description into search filters.

> **Check:** a PropertyGuru Malaysia guide page dated 14 July 2026 ("Meet Your AI Property Assistant", in English, Bahasa Malaysia and Mandarin) appeared in a search excerpt, but the page blocks automated access, so I could not read it. Confirm the product and its launch date.

### Valuation and market data
The 20-F describes ProxyPrice (a valuation-estimate tool with an API), a Risk API (flood and proximity data for insurers and banks in Malaysia and Singapore), ValueNet (valuer and bank workflow) and DataSense (market intelligence).[^1] The unit that ran them was closed in February 2025.[^3] The Singapore agent app's app-link file still lists a "market-watch" path, so some market-data features for agents may continue.[^17]

> **Not disclosed:** whether ProxyPrice, DataSense and ValueNet were shut, sold or folded into agent products. No source I read says.

### Fraud and trust
No source describes a fraud-detection model. What is public: account sign-up is required to enquire in Singapore and Malaysia, Vietnam requires phone verification, listing creation needs photos and a precise location, and users can report unavailable listings, unresponsive agents, false details or discrimination.[^1] In 2020 the company said it used AI to flag discriminatory wording in listings.[^9]

### Generative AI for agents and staff
The company uses generative AI to improve listing descriptions, moderate content and write social-media scripts, and uses it internally for code and productivity.[^1] Domain-verification records for OpenAI, Anthropic and Lovable on all five main domains fit with company accounts for such tools, but they do not show which tool powers a customer feature (see [tech stack](/engineering/tech-stack)).

## The data platform, as far as it is public

| Layer | What is known | Source |
|---|---|---|
| Warehouse | BigQuery with Cloud Storage (2020); BigQuery and AWS named in a 2025 data-engineer ad; BigQuery, Redshift and MySQL named in a 2026 job ad | [^9][^19][^13] |
| Loading | Fivetran replaced in-house open-source pipelines; hourly syncs; Salesforce data into BigQuery | [^11] |
| Streaming | Amazon MSK (Kafka); a 2025 ad also lists Debezium (change-data capture), Flink, Beam and Kinesis | [^12][^19] |
| Batch and layers | A 2025 ad names Airflow on Google Composer, Spark and AWS Glue, a Medallion architecture (data refined in stages, often called bronze, silver and gold), "shift-left" checks near the source, and a data-quality tool "Telm.ai or similar". It also lists data contracts, Iceberg or Delta Lake and dbt as things to introduce | [^19] |
| Dashboards | Looker (2020 and the Fivetran story); Tableau in the 2026 job ad | [^9][^11][^13] |
| Experiments | A/B testing skills required; Statsig, Mixpanel or similar named | [^13] |
| Cloud | AWS main; Google Cloud hosts "certain" data products; Kubernetes on Google Cloud for some models (2020) | [^1][^9] |
| Team (2020) | About 13 in data science; about 10–15 per product team; 5–6 in systems | [^9] |

> **Estimate:** none of these items gives a current headcount for data and AI. The company's total fell from 1,526 full-time employees (Dec 2023) to "1,200+" (Dec 2025).[^1][^14]

## Who built it, and with whom

- **In-house teams.** Data science, data engineering and platform engineering, with an India centre of excellence set up in 2021 for technology hiring.[^1] A 2025 Kuala Lumpur data-engineer ad places the role in a "Data COE" that serves both Data Platform and Solution teams, and describes "a bottom-up engineering culture".[^19]
- **Vendors and partners.** AWS (MSK optimisation support), Fivetran (data loading), Google (BigQuery, Looker), Workato (business integrations). Model providers behind GuruGPT and AIME are not named; the chief product and technology officer says they combine proprietary data with "external AI tools".[^12][^11][^2]
- **Leadership.** As of July 2026 the chief product and technology officer, Yi-Wei Ang, speaks for the AI programme.[^2]

> **Check:** public social-media posts by a PropertyGuru engineering leader and by an AWS track lead say PropertyGuru was due to present a customer session, "A Practitioner's Guide to Data for Agentic AI" (code ANT301), at AWS Summit Singapore on 6 May 2026. I could not open an AWS agenda page that lists it, so I cannot confirm the session, who presented or what it covered.

## Data governance and responsible AI

- A Generative AI Working Group was set up first; governance later moved into each function. In 2025 the company updated its AI guidelines and issued company-wide AI principles.[^14]
- Third-party AI tools go through the third-party risk-management programme. Annual mandatory security training now covers AI.[^14]
- Human review sits between AIME and any action on a listing.[^2]
- A monthly Security, Privacy and Risk Committee oversees risks; a planned Common Control Framework will draw on NIST privacy and cybersecurity frameworks. See [security, privacy and compliance](/engineering/security-privacy-compliance).[^14]

## Key facts

| Fact | Detail |
|---|---|
| AIME volume and accuracy | 8 million+ images a month; 98% of non-compliant images correctly identified (company-stated, July 2026)[^2] |
| GuruGPT | Beta in 2025; 12,000+ queries; 35% month-on-month growth (company-stated)[^2] |
| AI video tool | Average generations per listing 1.3 (2024) to 2.9 (2025)[^2] |
| Closed in Feb 2025 | Sendhelper, PropertyGuru Finance, data and software solutions; 174 roles cut (12% of staff)[^3] |
| Warehouse | BigQuery since at least 2020 and still named in a 2026 job ad[^9][^13] |
| AI search | Wording in Singapore page data by 28 May 2025; API host setting on four sites by Sep–Oct 2026; the home-page switch is off on all four[^16][^5][^6][^7][^8] |
| Data-platform direction (2025 ad) | Medallion layers, real-time first, Kafka and Flink named, in a "Data COE" in Kuala Lumpur[^19] |

## What most people miss

- **The data business was closed; the data platform was not.** The 2025 restructuring ended the unit that sold data and valuation products, yet a 2025 data-engineer ad describes a platform moving to Medallion layers with real-time pipelines first. The AI that remains protects trust (moderation) and conversion (assistants), not a separate revenue line.[^3][^19][^2]
- **"98% accuracy" has a narrow meaning.** It describes catching non-compliant images, not avoiding false alarms. Human review is what makes the system safe to run.[^2]
- **Usage is still small next to traffic.** 12,000 GuruGPT queries since the 2025 beta, against about 30 million property-seeker visits a month in 2025, is a tiny fraction of one month's traffic. The two numbers measure different things, so this is only a sense of scale.[^2][^14]
- **AI is a named business risk.** The FY2023 20-F lists the effect of AI on how property search works, and the company's ability to earn from it, as a factor that could hurt results.[^1]
- **AI search is built but not switched on, and Vietnam is separate.** The shared platform has carried AI-search code since May 2025, yet the home-page switch was still off in autumn 2026. A Vietnam product-manager role lists "AI conversational search" among features to build, and the Vietnam homepage of 3 October 2026 shows no AI-search marker. (Inference)[^16][^5][^13][^18]
- **The data layer is dual-cloud.** BigQuery (Google) sits beside Redshift and the main AWS estate, a split first visible in 2020 and still in a 2026 job ad.[^9][^13]

## Questions this page answers

- What AI products does PropertyGuru have?
- What is AIME at PropertyGuru?
- What is GuruGPT?
- Does PropertyGuru use AI to check listing photos?
- What happened to PropertyGuru's data and valuation products?
- What data warehouse does PropertyGuru use?
- Who builds PropertyGuru's AI?
- Does PropertyGuru have an AI search feature?
- How does PropertyGuru govern its use of AI?

See also [data and insights products](/business/data-and-insights-products), [trust, quality and fraud](/operations/trust-quality-and-fraud) and [AI and new entrants](/competitors/ai-and-new-entrants).

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Items 3, 4, 6 and 16K (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: Deeptech Times — AI enters the property hunt: How PropertyGuru is closing the information gap for homebuyers (2026-07-14). https://deeptechtimes.com/2026/07/14/ai-enters-the-property-hunt-how-propertyguru-is-closing-the-information-gap-for-homebuyers/
[^3]: The Business Times — PropertyGuru axes 174 employees, shuts 3 business units (2025-02-17). https://www.businesstimes.com.sg/startups-tech/propertyguru-axes-174-employees-shuts-3-business-units
[^4]: People Matters — PropertyGuru cuts 12% of staff to strengthen core business (2025-02-17). https://sea.peoplemattersglobal.com/news/business/propertyguru-cuts-174-employees-to-strengthen-core-business-44410
[^5]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2026-10-22). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^6]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2026-09-14). https://web.archive.org/web/20260914050522/https://www.propertyguru.com.my/
[^7]: Internet Archive — Archived homepage of ddproperty.com (captured 2026-10-24). https://web.archive.org/web/20261024011035/https://www.ddproperty.com/
[^8]: Internet Archive — Archived homepage of iproperty.com.my (captured 2026-10-10). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
[^9]: Frontier Enterprise — The PropertyGuru platform, Part II: Data science, AI & AR (2020-06-12). https://www.frontier-enterprise.com/the-propertyguru-platform-part-ii-data-science-ai-ar/
[^10]: Singapore Management University, Centre for Case Learning Excellence — PropertyGuru: Building the housing market with data and Artificial Intelligence (2020). https://ccx.smu.edu.sg/perspectives/articles/propertyguru-building-housing-market-data-and-artificial-intelligence
[^11]: Fivetran — PropertyGuru speeds time to integrate new sources from months to hours (customer story, undated). https://www.fivetran.com/case-studies/propertyguru-speeds-time-to-integrate-new-sources-from-months-to-hours
[^12]: Amazon Web Services — Amazon MSK customer stories, PropertyGuru (read 2026-11-03). https://aws.amazon.com/msk/customer-success/
[^13]: PropertyGuru Group — Public careers board on Workday; Lead Data Analyst, Lead AppSec Engineer and Principal Product Manager (Vietnam) postings (read 2026-11-03). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/
[^14]: PropertyGuru Group — Sustainability Report 2025 (published 2026-06). https://www.propertygurugroup.com/wp-content/uploads/2026/06/PropertyGuru-2025-Sustainability-Report.pdf
[^15]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (press release, 2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^16]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2025-05-28). https://web.archive.org/web/20250528165408/https://www.propertyguru.com.sg/
[^17]: PropertyGuru Singapore — apple-app-site-association file (read 2026-11-03). https://www.propertyguru.com.sg/.well-known/apple-app-site-association
[^18]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^19]: Built In — Data Engineer, PropertyGuru Group, Kuala Lumpur (2025 job ad; text read 2026-11-03; removal date 2025-10-11 per a search excerpt of the page). https://builtin.com/job/data-engineer/7013752
[^20]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2025-01-01). https://web.archive.org/web/20250101015527/https://www.propertyguru.com.sg/
[^21]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2025-06-05). https://web.archive.org/web/20250605165757/https://www.propertyguru.com.my/
