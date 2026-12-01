---
title: "How PropertyGuru's systems probably fit together (inferred architecture)"
category: engineering
slug: architecture-inferred
order: 2
summary: "A labelled inference of PropertyGuru's architecture: web, apps, search, listings, leads, billing, data and AI. Each box is marked Fact or Inference, with a numbered list you can turn into a diagram."
tags: [architecture, inference, platform, kafka, data-platform, multi-tenant]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: medium
---

## In one minute

- This page is a reasoned picture, not a diagram PropertyGuru published. Every box is marked **Fact** (has a source) or **Inference** (my reasoning from clues).
- The shape: one shared web platform for Singapore, Malaysia and Thailand (iProperty Malaysia joined it by October 2026), a separate Vietnam platform, native mobile apps, a separate family of agent-side apps, and a shared data and messaging layer.[^1][^2][^3][^4]
- The connective tissue is events. Kafka streams, Segment and Braze link what users do to what the company measures and sends.[^7][^2]
- The revenue back office (Salesforce, NetSuite, Cloudsense, Workato, Adyen) is mostly bought software, not custom code.[^1][^8]
- Two seams decide how fast the company can change: Vietnam versus the rest, and older PHP pieces versus the Next.js front end.[^4][^6]

## How to read the labels

- **Fact** means a primary or vendor source says it, or I saw it in public page source, DNS or an app-store listing. The source is in the footnote.
- **Inference** means the box is likely but not shown. I name the clue so you can judge it.
- Boxes are in plain words. A *service* here means a program that does one job and talks to others through an interface.

## A listing's journey, in plain words

All steps are Inference unless a footnote is shown. Numbers point to the component list below.

1. An agent creates or edits a listing in the agent portal or agent app (4). The company says the agent platform supports listing management, credits and online payment.[^1]
2. The listing is saved by a listing service (7). Photos go to a media pipeline (8), where an AI moderation engine checks them; flagged images go to a human reviewer.[^9]
3. Search indexes are updated so the listing appears on the website and apps (6, 1, 3).
4. A property seeker searches. The web app calls separate search and autocomplete APIs; by October 2026 its settings also list an "AI search" API host, although the AI-search switch is off in the home-page data.[^2][^5]
5. The seeker views a listing and sends an enquiry. A lead service (9) passes it to the agent. Agents in Singapore, Malaysia and Vietnam got "Lead Management" in 2023.[^1]
6. Clicks and enquiries become events (13) that feed Segment and Braze (14), the warehouse (15) and recommendation models (16).[^7]
7. Agents buy credits and products. Payments run through Adyen (11) and order data is synced to Salesforce and NetSuite (12).[^1][^8]

## Component list for a diagram

| # | Component | In plain words | Label | Clue or source |
|---|---|---|---|---|
| 1 | Consumer web app (shared) | The site people use in SG, MY, TH and iProperty MY (a PropertyGuru group brand since Aug 2021) | Fact | One Next.js app; market and language come from settings; iProperty MY on it by Oct 2026[^2][^3][^5][^24] |
| 2 | Vietnam consumer site | Batdongsan, on its own platform | Fact | 20-F and page source show a separate stack[^1][^4] |
| 3 | Consumer mobile apps | Apps for SG, MY, TH, plus a separate Vietnam app. A November 2026 job ad says the app is built in React Native | Fact / Inference | Same version string on the group apps (3 Nov: 2026.10.30; 24 Nov: 2026.11.11, Singapore 2026.11.19; 1 Dec: 2026.11.25 on the three consumer apps); one code base is my inference; framework from the company's job ad[^14][^15][^16][^27] |
| 4 | Agent portal and apps | AgentNet web and apps for lead management, listing management and market watch; SellerNet in Vietnam | Fact | Public product names; app-link paths for agent features[^12][^13][^20] |
| 5 | Edge and asset layer | DNS, content delivery, bot protection, images and static files | Fact | Cloudflare name servers on all main domains; shared asset host[^22][^2] |
| 6 | Search and autocomplete services | Find and rank listings; suggest places as you type; AI search (code present, switched off on 2026 home pages) | Fact (names) / Fact (engine, Consumer tribe) | Setting names in page source. The Consumer-tribe job ad of 12 November 2026 names "Elasticsearch for search" and "Redis for caching" behind a backend-for-frontend layer and a Kong gateway; Vietnam also moved from one search engine to another[^2][^6][^26][^27] |
| 7 | Listing service | Stores listings, rules, boosts and status | Inference | Agent portal features in the 20-F imply it[^1] |
| 8 | Media and moderation pipeline | Stores photos and checks them with AI | Fact / Inference | Image volume and human review are public; the pipeline design is not[^9] |
| 9 | Lead and enquiry service | Routes enquiries to agents; consent prompts | Fact (feature) / Inference (service) | Contact-consent settings and an "Enquiry Preferences" page; Lead Management launch[^2][^1] |
| 10 | Accounts and sessions | Sign-in, saved searches, shortlists | Inference | A legacy PHP session name still in settings suggests a bridge to older code[^2] |
| 11 | Billing and payments | Credits, product purchases, card payments | Fact | Adyen named in the 20-F; online payment for credits[^1] |
| 12 | Revenue operations | CRM, orders, finance, workflow glue | Fact | Salesforce, NetSuite, Cloudsense, Workato (42 apps)[^1][^8] |
| 13 | Event streaming | Real-time streams of listings and user actions | Fact | Amazon MSK (Kafka); Vietnam ran its own Kafka before 2024[^7][^6] |
| 14 | Customer data and messaging | Collect events; send push, email and in-app messages | Fact | Segment and Braze on every homepage[^2][^4] |
| 15 | Data platform | Warehouse, dashboards, data science | Fact (parts) / Inference | BigQuery and Redshift named in a 2026 job ad; Google Cloud for data products; a 2025 ad describes real-time pipelines (Kafka, Debezium, Flink) and a move to Medallion layers[^17][^1][^26] |
| 16 | AI and ML services | Recommendations, image moderation, chat assistant, video tool | Fact (names) / Inference (hosting) | Named by the chief product and technology officer[^9] |
| 17 | Content and CMS | Guides, news, research pages | Inference | WordPress media and CMS image hosts in page source[^2] |
| 18 | Feeds and integrations | Agent and developer listing feeds, partner data | Not disclosed | Typical for portals; no PropertyGuru source |
| 19 | Delivery and monitoring | Build, deploy and watch systems | Fact (parts) | Terraform, Argo CD, Datadog; GitHub Actions and Jenkins; Kubernetes with one deployment per market, Datadog and Kibana, weekly web and app releases (Consumer-tribe job ad)[^6][^17][^27] |

> **Not disclosed:** component 18 (data feeds and partner integrations) and the databases behind 7, 9 and 10. No public source describes them. The Consumer-tribe job ad names the search engine (Elasticsearch) and cache (Redis) but not the primary databases, and it covers the Consumer tribe, not Vietnam.[^27]

## Shared platform versus country stacks

- **Shared (Fact):** the web app, the design system and, by my reading, the mobile code base. The 20-F describes a "common multi-tenant" platform with a single source code, and the Next.js asset path "marketplace-web" fits that.[^1][^2]
- **Country-specific (Fact):** language, currency and some features. Malaysian pages carry a setting for Brickz.my, the Malaysian transaction-data site PropertyGuru bought with iProperty Malaysia in 2021; Thai app-link paths are in Thai script.[^5][^24][^21]
- **Vietnam (Fact):** own web platform, own app (version 3.170.0 on 27 November 2026, 3.169.0 on 19 November, 3.165.0 on 31 October), own AWS organisation linked to the marketplace one by Transit Gateway peering.[^4][^23][^6][^28]
- **Unification under way (Fact):** the 2025 Sustainability Report says platforms began to be unified across key markets in 2025.[^11]

> **Insight:** iProperty Malaysia (with Brickz.my) and, in Thailand, thinkofliving.com and Prakard.com are PropertyGuru group brands, bought from REA Group on 3–4 August 2021. The release said they would "continue to operate separately" at first.[^24] iProperty Malaysia's homepage was still on its own platform on 23 May 2025 and was on the shared template by 10 October 2026.[^25][^3]

> **Inference:** that move is the first visible step of the platform unification the 2025 Sustainability Report describes.[^11] Vietnam is the open question.

## Where the seams are

- **Legacy PHP bridge.** The 2026 page settings still name a legacy PHP session. Newer code probably depends on older services for sign-in. (Inference)[^2]
- **Vietnam's data stores.** After the late-2024 AWS move, MSSQL stayed on-premises, and a legacy sales admin tool depended on MongoDB. (Fact)[^6]
- **Two AWS organisations.** Marketplace and Batdongsan workloads are separate accounts joined by peering. (Fact)[^6]
- **Many vendors.** Workato exists because Salesforce, NetSuite and in-house systems did not connect cleanly. (Fact, vendor-reported)[^8]
- **Closed data units.** The data and software solutions unit was shut in February 2025, so the DataSense, ValueNet and ProxyPrice line described in the 20-F is probably not part of today's architecture. (Fact: unit closure; Inference: product fate)[^10][^1]

## What this implies for speed of change

> **Inference:** a shared front end and a shared mobile release process let the company ship to three markets at once. The three group iOS apps were released within 53 seconds of each other on 2 November 2026.[^14][^15][^16] A design-system case study reports over 600 releases of the shared component platform (self-reported).[^19] The cost is that Vietnam, on a different stack, moves on its own timeline.

## Key facts

| Fact | Detail |
|---|---|
| Shared platform | "Common multi-tenant" platform with a single source code, except Vietnam and the 2021 acquisitions (FY2023)[^1] |
| Observed change | iProperty Malaysia (a PropertyGuru brand since Aug 2021) moved onto the shared template between May 2025 and October 2026[^25][^3] |
| Streaming | Amazon MSK; 22% cost reduction after consolidating clusters (company quote on an AWS page)[^7] |
| Back-office glue | 42 applications linked by Workato[^8] |
| Vietnam link | Transit Gateway peering between two AWS organisations (late 2024)[^6] |
| Closed in Feb 2025 | Sendhelper, PropertyGuru Finance, data and software solutions[^10] |

## What most people miss

- **There are two app families, not one.** Consumer apps and AgentNet agent apps have different app-link paths (listing management, lead management, market watch) and separate Android packages.[^12][^13]
- **"The marketplace" is an internal term.** Engineers describe the group's AWS organisation as "the marketplace", separate from Batdongsan's. This is how the company itself splits the architecture.[^6]
- **Events are the backbone.** Both the group and Vietnam run Kafka. The day after Vietnam's late-2024 cutover, a surge in Kafka consumer lag from the consumer site's pods forced an urgent fix (a circuit breaker in the service mesh). (Fact)[^6]
- **Team shape matches system shape.** In 2020 the company said it organised engineering by product line (finance, consumer, developer, agents), with a separate data science team and a small systems team.[^18]
- **Much of the AI is a feature of the marketplace, not a separate product.** The standalone data business was closed; AI work now sits in moderation, search and assistants. (Inference)[^10][^9]

## Questions this page answers

- What is PropertyGuru's system architecture?
- How do PropertyGuru's websites and apps share code?
- Is Batdongsan part of the same platform as PropertyGuru Singapore?
- What does PropertyGuru use Kafka for?
- How does a listing get from an agent to a property seeker?
- Which parts of PropertyGuru's architecture are not public?
- Does PropertyGuru have a separate agent app?

See [tech stack](/engineering/tech-stack) for the evidence behind each box, [data and AI](/engineering/data-and-ai) for the AI components, and [how the platform runs](/operations/how-the-platform-runs) for the operating view.

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Items 4 and 16K (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2026-10-22). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^3]: Internet Archive — Archived homepage of iproperty.com.my (captured 2026-10-10). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
[^4]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^5]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2026-09-14). https://web.archive.org/web/20260914050522/https://www.propertyguru.com.my/
[^6]: PropertyGuru Tech Blog (Medium) — Once Upon a Cloud: The Enchanted Migration of Batdongsan to AWS (2024-12-16). The original blocks automated reads, so the text was read from a public repost of the same article. https://propertyguru.tech/once-upon-a-cloud-the-enchanted-migration-of-batdongsan-to-aws-898875c128e7
[^7]: Amazon Web Services — Amazon MSK customer stories, PropertyGuru (read 2026-11-03). https://aws.amazon.com/msk/customer-success/
[^8]: Workato — $15K Saved, 10K Hours Gained: The Power of Orchestration at PropertyGuru (2025-09-16). https://www.workato.com/the-connector/propertyguru-orchestration/
[^9]: Deeptech Times — AI enters the property hunt: How PropertyGuru is closing the information gap for homebuyers (2026-07-14). https://deeptechtimes.com/2026/07/14/ai-enters-the-property-hunt-how-propertyguru-is-closing-the-information-gap-for-homebuyers/
[^10]: The Business Times — PropertyGuru axes 174 employees, shuts 3 business units (2025-02-17). https://www.businesstimes.com.sg/startups-tech/propertyguru-axes-174-employees-shuts-3-business-units
[^11]: PropertyGuru Group — Sustainability Report 2025 (published 2026-06). https://www.propertygurugroup.com/wp-content/uploads/2026/06/PropertyGuru-2025-Sustainability-Report.pdf
[^12]: PropertyGuru Singapore — apple-app-site-association file (read 2026-11-03). https://www.propertyguru.com.sg/.well-known/apple-app-site-association
[^13]: PropertyGuru Singapore — assetlinks.json (read 2026-11-03). https://www.propertyguru.com.sg/.well-known/assetlinks.json
[^14]: Apple — iTunes Search API lookup, PropertyGuru Singapore app (2026-11-03). https://itunes.apple.com/lookup?id=482524585&country=sg
[^15]: Apple — iTunes Search API lookup, PropertyGuru Malaysia app (2026-11-03). https://itunes.apple.com/lookup?id=487538098&country=my
[^16]: Apple — iTunes Search API lookup, DDproperty Thailand app (2026-11-03). https://itunes.apple.com/lookup?id=487558434&country=th
[^17]: PropertyGuru Group — Public careers board on Workday; Lead Data Analyst and Lead AppSec Engineer postings (read 2026-11-03). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/
[^18]: Frontier Enterprise — The PropertyGuru platform, Part II: Data science, AI & AR (2020-06-12). https://www.frontier-enterprise.com/the-propertyguru-platform-part-ii-data-science-ai-ar/
[^19]: PropertyGuru UI designer's public portfolio (author not named here) — Optimizing a large Design System component for PropertyGuru's HIVE (case study, 2024; self-reported). https://www.hfern.com/work/design-system
[^20]: PropertyGuru Group — Legal & Privacy page (product and country list, including SellerNet Batdongsan). https://www.propertygurugroup.com/legal-privacy/
[^21]: DDproperty — apple-app-site-association file (read 2026-11-03). https://www.ddproperty.com/.well-known/apple-app-site-association
[^22]: Google Public DNS — NS records for propertyguru.com.sg (queried 2026-11-03; the same Cloudflare name servers appear for propertyguru.com, .com.my and ddproperty.com; batdongsan.com.vn uses a second Cloudflare pair). https://dns.google/resolve?name=propertyguru.com.sg&type=NS
[^23]: Apple — iTunes Search API lookup, Batdongsan app (2026-11-03). https://itunes.apple.com/lookup?id=866492094&country=vn
[^24]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (press release, 2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^25]: Internet Archive — Archived homepage of iproperty.com.my (captured 2025-05-23). https://web.archive.org/web/20250523185259/https://www.iproperty.com.my/
[^26]: Built In — Data Engineer, PropertyGuru Group, Kuala Lumpur (2025 job ad; text read 2026-11-03; removal date 2025-10-11 per a search excerpt of the page). https://builtin.com/job/data-engineer/7013752
[^27]: PropertyGuru Group — Engineering Manager (Consumer tribe), Bengaluru, Workday posting JR100973, posted 2026-11-12 (read 2026-11-24). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/Bengaluru/Engineering-Manager_JR100973
[^28]: Apple — iTunes Search API lookup, Batdongsan app, Vietnam storefront (2026-11-24). https://itunes.apple.com/lookup?id=866492094&country=vn
