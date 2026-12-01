---
title: "PropertyGuru's technology stack, seen from the outside"
category: engineering
slug: tech-stack
order: 1
summary: "What can be verified about PropertyGuru's web, cloud, data, ad and business-software vendors, from filings, page source, DNS and engineering posts, with an evidence type and confidence rating for each item."
tags: [tech-stack, nextjs, aws, cloudflare, vendors, dns, tracking]
countries: [SG, MY, TH, VN]
asOf: 2026-11
updated: 2026-11-24
confidence: high
---

## In one minute

- In autumn 2026, four consumer sites (PropertyGuru Singapore, PropertyGuru Malaysia, DDproperty Thailand and iProperty Malaysia) ran on one shared Next.js (React) codebase. Vietnam's Batdongsan runs on its own, older stack.[^2][^4][^6][^7][^8]
- AWS is the main host. Google Cloud hosts some data products. Cloudflare handles DNS and the network edge for every main domain.[^1][^13]
- Business systems named in the 20-F are Salesforce, Oracle NetSuite, Cloudsense and Adyen. A vendor case study adds Workato as the glue between them.[^1][^19]
- The Singapore homepage configuration lists 11 advertising, analytics and engagement vendors. Segment and Braze are the core data and messaging tools.[^3]
- Some data processors are in US regions: Braze (US-03 cluster), PostHog (US cloud) and Datadog (US1).[^3][^8][^22]
- Anything below the web layer (databases, search, ML models) is mostly **not disclosed**; where it is known, it comes from the Vietnam migration story, a vendor page or a job ad.
- A company job ad of 12 November 2026 adds the first first-party description of the Consumer tribe's stack: TypeScript, React and Next.js in a shared monorepo for web, React Native for the app, a backend-for-frontend layer behind a Kong gateway, Elasticsearch for search, Redis for caching, Kubernetes with one deployment per market, and Datadog and Kibana for monitoring.[^44] A November cloud-security ad names AWS and GCP as the clouds to be secured and AWS Bedrock as an AI platform.[^45]

## How this evidence was gathered, and its limits

Cloudflare bot protection blocks automated access to the live consumer sites, and I did not try to get around it. So the evidence comes from five public places:

1. The group website (propertygurugroup.com), which is reachable: its HTTP headers and HTML.[^12]
2. Archived copies of consumer homepages in the Internet Archive's Wayback Machine. These keep the original HTML, so they show script names, settings and vendor tags.
3. Public DNS records (NS, MX and TXT) and certificate-transparency logs. A *TXT record* is a note a company publishes in DNS; many software vendors ask for one to prove the company owns a domain.
4. The public GitHub organisation, job ads, vendor customer stories and engineering blog posts.
5. The FY2023 annual report on Form 20-F (technology, suppliers and cybersecurity sections).[^1]

Three limits matter. A snapshot is one day, not a trend. A vendor key in a page's settings shows an integration is *configured*; it does not prove it loads for every visitor. A DNS verification record shows an account was set up, not how much it is used.

## What the 20-F says

The FY2023 Form 20-F (filed 22 March 2024) is the best primary source on the stack.[^1]

- **Hosting.** AWS is the "main hosting provider". In Vietnam, web hosting was in a shared, co-located data centre.
- **Data.** Google Cloud Platform hosts "certain" data products.
- **Platform design.** One "common multi-tenant" platform and a single source code serve the marketplaces, *except* Vietnam and the "Project Panama" entities. Those entities are the businesses PropertyGuru bought from REA Group in August 2021: iProperty Malaysia (iProperty.com.my and Brickz.my) and, in Thailand, thinkofliving.com and Prakard.com. They are PropertyGuru group brands, not rivals.[^28] Most core technology was built in-house on open-source code.
- **Suppliers.** Oracle NetSuite (finance), Salesforce (sales, CRM, promotions), Cloudsense (sales and order management for some products), Adyen (payments), Google and Meta (advertising).
- **Contract.** A pricing addendum signed on 19 December 2021 ran the AWS agreement to 31 December 2024.

> **Not disclosed:** whether and on what terms the AWS agreement was renewed after 31 December 2024. An EQT fund completed the take-private on 13 December 2024 and the shares were delisted that day;[^37] the company then filed a deregistration notice (Form 15-12G) on 23 December 2024.[^36] The latest 20-F on the SEC's list is the FY2023 report, so I found no newer filing-level description of the stack.[^36]

## Evidence tables

Confidence means how sure I am that the item is true, not how important it is. **High** = seen directly or stated by the company or the vendor. **Medium** = seen indirectly or from one source. **Low** = a hint.

### Front end and content

| Technology | Used for | Evidence type | Source | Confidence |
|---|---|---|---|---|
| Next.js (React), server-rendered pages | Consumer sites in SG, MY, TH and iProperty MY | Page source: Next.js data block and server-render flag | [^2][^4][^6][^7] | High |
| One shared app, asset path "marketplace-web" (earlier "project-symbiosis") | One codebase for four brands; market and language come from settings | Page source; 20-F text on a single source code | [^1][^5][^11] | High |
| Turbopack-named build files | 2026 build tooling | File names in page source | [^4][^6] | Medium |
| Legacy PHP session name in settings | Link to an older PHP back end | Page settings (2026); PHP/Symfony repos on GitHub | [^3][^16] | Medium |
| WordPress with a separate CMS image host and S3 media store | Editorial and news content | Hosts named in page source | [^2][^6] | Medium |
| Group site: WordPress, Elementor, WP Engine, Cloudflare | Corporate site | HTTP headers and HTML | [^12] | High |
| Vietnam site: jQuery-style pages, own static-file hosts | Batdongsan consumer site | Page source; 20-F says own platform | [^8][^1] | High |

### Cloud, hosting and operations

| Technology | Used for | Evidence type | Source | Confidence |
|---|---|---|---|---|
| AWS | Main hosting, storage, databases | 20-F; Vietnam migration post | [^1][^17] | High |
| Google Cloud, BigQuery | Some data products; warehouse | 20-F; 2020 interview; 2025 and 2026 job ads | [^1][^20][^35][^21] | High |
| Amazon MSK (managed Kafka) | Streams of listings and user events; cluster consolidation | AWS customer page (22% cost cut, company-quoted) | [^18] | High |
| Kubernetes (EKS in Vietnam) | Running services | Engineering post; 2020 interview | [^17][^20] | High |
| Terraform, Terragrunt, Atlantis, Argo CD, Istio | Infrastructure code, GitOps deploys, service mesh (Vietnam AWS programme) | Engineering post | [^17] | High for Vietnam |
| Jenkins, GitHub Actions | Build and deploy pipelines | 2026 job ad; GitHub repos | [^21][^16] | Medium |
| SaltStack | Older server configuration | Forked Salt formulas on GitHub | [^16] | Medium |
| Datadog | Monitoring in the other markets; browser logs on the Vietnam site | Engineering post; page source | [^17][^8] | High |
| Grafana, Zabbix | Vietnam monitoring before 2024 | Engineering post | [^17] | High (historic) |
| MySQL, Redis, Elasticsearch, MongoDB, MSSQL | Vietnam data stores; the first four moved to AWS-managed versions in late 2024, MSSQL stayed on-premises | Engineering post | [^17] | High |
| Cloudflare | DNS for the main domains; edge and bot protection; Tunnel link to Vietnam | DNS; HTTP headers; engineering post | [^13][^14][^12][^17] | High |

### Data, analytics and experimentation

| Technology | Used for | Evidence type | Source | Confidence |
|---|---|---|---|---|
| Segment | Collecting and routing user events | Script on all five homepages; Segment records in DNS | [^2][^8][^13] | High |
| Braze | Push, email and in-app messages; web SDK on US-03 cluster | Page settings; Braze docs | [^3][^22] | High |
| Google Analytics 4, Google Tag Manager | Web analytics; tag management (GTM on Vietnam site) | Page source | [^3][^8] | High |
| Hotjar, Microsoft Clarity | Session recordings and heatmaps | Page settings (2025 and 2026) | [^3][^4] | High (configured) |
| Comscore | Audience measurement | Page settings | [^3] | High |
| PostHog (US cloud), Datadog browser logs | Product analytics and front-end logging, Vietnam | Page source | [^8] | High |
| In-house feature flags (25 on the Vietnam homepage) | Switching features on and off, layout tests, a PostHog survey on search and filter | Flag list in page source | [^8] | Medium |
| Statsig, Mixpanel, Amplitude | A/B testing and product analytics, named as examples in an analyst job ad | Job ad ("or similar") | [^21] | Low |
| Tableau (2026 ad); Looker (2020, the Fivetran story and the 2025 ad); Power BI (2025 ad); Redshift, MySQL | Dashboards and analysis; the 2025 ad lists four BI tools as examples, so the standard tool is unclear (Inference) | 2026 and 2025 job ads; 2020 interview; vendor story | [^21][^35][^20][^34] | Medium |
| Fivetran | Moves data from sources such as Salesforce into BigQuery; replaced in-house open-source pipelines | Vendor customer story (undated; cites 2.8 million listings) and 2020 interview | [^34][^20] | High (vendor-reported) |
| Workato | Links Salesforce, NetSuite, Braze and in-house systems (42 apps, 100+ users) | Vendor case study (2025) | [^19] | High (vendor-reported) |
| Kafka with Debezium, Flink, Beam and Kinesis; Airflow on Google Composer, Spark, AWS Glue | Real-time and batch data pipelines in a "Data COE" (Kuala Lumpur) | 2025 data-engineer ad; tools listed as examples ("e.g.") | [^35] | Medium |
| Medallion architecture; data-quality tool "Telm.ai or similar"; PostgreSQL, Redis, MongoDB, Elasticsearch | Layered data model, automated data checks, and stores named as examples | 2025 data-engineer ad ("advancing toward") | [^35] | Medium |

### Advertising, search, maps, payments and business software

| Technology | Used for | Evidence type | Source | Confidence |
|---|---|---|---|---|
| Google Ads, Meta, TikTok, LinkedIn, Yahoo, Outbrain, Taboola | Ad measurement and audiences (set varies by site) | Page settings | [^3][^4][^7] | High (configured) |
| Google Ad Manager, AdSense | Display ads on Vietnam and iProperty MY | Page source | [^8][^7] | High |
| In-house search and autocomplete APIs; "AI search" settings (wording from May 2025, API host setting by autumn 2026, home-page switch off) | Property search | Setting names only | [^2][^3][^4] | Medium |
| Brickz.my (Malaysian price data), bought with iProperty Malaysia in 2021 | Transaction data on Malaysian sites | Page setting; 20-F; press release | [^4][^1][^28] | High |
| Grab Maps switch | Possible map provider, Singapore | One setting name, "on" | [^3] | Low |
| Adyen | Payment collection | 20-F | [^1] | High |
| Braintree | Card and wallet payments, possibly legacy | Email (SPF) record; GitHub fork of a Braintree mobile library | [^13][^16] | Medium |
| Salesforce, Oracle NetSuite, Cloudsense | CRM and sales; finance; order management | 20-F; Workato; SPF | [^1][^19][^13] | High |
| Microsoft 365 (Exchange Online) | Company email | MX records | [^13] | High |
| Mandrill, Mailgun, SendGrid, Intercom, Oracle Eloqua, Adobe Marketo | Transactional and marketing email, messaging | SPF includes (vary by domain) | [^13] | Medium |
| OMICRM LiveTalk | Live chat on the Vietnam site | Page source | [^8] | High |
| Kong (API gateway) | API gateway in front of a backend-for-frontend layer, Consumer tribe | Company job ad, 12 Nov 2026 (earlier hint: feature-flag names on Vietnam) | [^44][^8] | High (company statement) |
| OMICall (call integration) | Hint for Vietnam services | Names of feature flags only | [^8] | Low |
| React Native | Mobile app framework | Company job ad, 12 Nov 2026 | [^44] | High (company statement) |
| Next.js, TypeScript, React in a shared monorepo | Web front end | Company job ad (matches page source) | [^44][^2] | High |
| Kubernetes, one deployment per market; Datadog and Kibana; Elasticsearch; Redis | Hosting, monitoring, search and caching for the Consumer tribe | Company job ad, 12 Nov 2026 | [^44] | High (company statement) |
| AWS and GCP; AWS Bedrock; EKS and GKE; Terraform and CloudFormation | Cloud estates and AI platform that the security team protects | Company job ad (Cloud & AI Security Architect, 4 Nov 2026) | [^45] | High (company statement) |

> **Not disclosed:** I found no PropertyGuru customer story or job-ad reference for Algolia, Databricks, Snowflake or Zendesk. Datadog, Elasticsearch and MongoDB appear only as technologies: in the Vietnam migration post, in a 2025 data-engineer ad and, for Datadog, Kibana and Elasticsearch, in the November 2026 Consumer-tribe ad. None is a vendor customer story.[^17][^35][^44] An Elastic story about an unnamed "global real estate company" cannot be attributed to PropertyGuru and is not used here.

## One codebase, built in stages

The page source dates the shared front end better than any press release.

| Date | Site | What the archived page shows |
|---|---|---|
| Dec 2022 | Singapore, Malaysia | jQuery-era pages with a PHP session; Segment, Braze, Sentry and Tag Manager already present[^9][^29] |
| Dec 2022 | Thailand | Already Next.js, the first market to move[^10] |
| Jan 2024 | Thailand | Next.js with a shared asset path called "project-symbiosis"[^5] |
| Jun 2024 | Malaysia | Next.js on "project-symbiosis"; the move happened after Dec 2022[^30] |
| Jun 2024 and May 2025 | iProperty Malaysia | Still its own platform: no Next.js data block, no shared asset path[^32][^33] |
| Jan 2025 | Singapore | Next.js on the path now called "marketplace-web"[^11] |
| May–Jun 2025 | Singapore, Malaysia | "marketplace-web" with newer Next.js page markup. Singapore also carries AI-search wording (absent on 1 Jan 2025); Malaysia has empty placeholders[^2][^31][^11] |
| Sep–Oct 2026 | SG, MY, TH, iProperty MY | Turbopack-named files; an AI-search API host setting (home-page switch off); iProperty MY now on the same template[^3][^4][^6][^7] |
| Oct 2026 | Vietnam | Separate site, jQuery and Swiper, own static hosts[^8] |

> **Insight:** iProperty Malaysia is a PropertyGuru group brand. PropertyGuru bought it from REA Group on 3–4 August 2021, and the release said it would "continue to operate separately" at first.[^28] Its homepage was still on its own platform on 23 May 2025 and on the shared template by 10 October 2026. That puts the move between those dates, roughly four to five years after the purchase. I have no snapshot between them, so it could be earlier than October 2026.[^33][^7]

> **Inference:** the change from Next.js markup with a head-count tag (Jan 2025) to the newer data-next-head attribute (May 2025) looks like an upgrade to Next.js 15 or later. The pages do not state a version. "Symbiosis" is also the name a PropertyGuru UI designer gives the shared component platform in a portfolio case study, which supports reading it as the platform codename.[^27]

## What certificate logs show (category level only)

Certificate-transparency (CT) logs list every public HTTPS certificate. For the main corporate domain they show 2,159 certificate records, 1,341 unique certificates and about 185 distinct names as of 3 November 2026. I counted by category and do not list host names.[^15]

- **Issuers.** Let's Encrypt is about 51% of records (1,106). Sectigo/Comodo is about 17%, Google Trust Services about 14%, Amazon about 9%, Cloudflare about 5%. Cloudflare issues from several authorities, so the issuer alone does not prove where something is hosted.
- **Names by purpose.** About 39% of names (72 of 185) carry words such as staging, test or integration. Smaller groups are API gateways (18), content (11), sign-in and accounts (4), email (4), static assets (5), help (1) and agent or business portals (2).

> **Estimate:** the 39% figure comes from my keyword matching on name labels. It shows a large visible non-production footprint, not a count of live systems.

## Domain records: which vendors left fingerprints

TXT records on five domains (propertyguru.com, .com.sg, .com.my, ddproperty.com, batdongsan.com.vn) show software accounts the company has set up. I read them through Google's public DNS service.[^13][^14]

| Record prefix | Vendor | What it normally means | Seen on |
|---|---|---|---|
| openai-domain-verification | OpenAI | Domain proof for ChatGPT workspace identity and single sign-on[^23] | All five |
| anthropic-domain-verification | Anthropic | Domain proof for Claude Team, Enterprise or Console single sign-on[^24] | All five |
| lovable_verification | Lovable (AI app builder) | Verified domain for a workspace, used for SSO and provisioning[^25] | All five (one shared token) |
| confluent-verification | Confluent | Trusted domain in Confluent Cloud, a managed Kafka service[^26] | Vietnam only |
| atlassian, miro, canva, 1password | Atlassian, Miro, Canva, 1Password | Company workspaces, mostly for sign-in control (by naming convention) | All five |
| knowbe4, zscaler | KnowBe4, Zscaler | Security-awareness training; secure network access | Most domains |
| segment-site-verification | Segment | Domain proof for the data platform | SG, MY, TH |
| detectify-verification | Detectify | External web-security scanning | Vietnam only |
| facebook, pinterest, unbounce | Meta, Pinterest, Unbounce | Ad and landing-page accounts | SG, MY, TH (varies) |
| zalo, zoho, apple | Zalo, Zoho, Apple | Vietnam messaging, business suite and Apple sign-in or business accounts | Vietnam only |

Email (SPF) records add Salesforce, Braintree, Mandrill, Mailgun, Intercom, Oracle Eloqua, Adobe Marketo and KnowBe4 as approved senders, depending on the domain. The group site sends through SendGrid.[^13]

> **Caution:** the first four rows are confirmed in the vendors' own documents. The others rest on well-known naming conventions and are medium confidence.

## Key facts

| Fact | Detail |
|---|---|
| Main host | AWS, per the FY2023 20-F[^1] |
| Shared platform | One multi-tenant platform and source code, except Vietnam and the 2021 acquisitions (as of FY2023)[^1] |
| Observed change | iProperty Malaysia (a PropertyGuru brand since Aug 2021) moved onto the shared front-end template between May 2025 and October 2026[^33][^7] |
| Vietnam cloud move | On-premises to AWS in late 2024; EKS used about 70% of the CPU of the old cluster (company-reported)[^17] |
| Kafka | Cluster consolidation on Amazon MSK; 22% cost reduction (AWS page, company quote)[^18] |
| Business-software glue | Workato links 42 applications for 100+ users; 10,000+ hours a year saved (vendor-reported)[^19] |
| Public code | 44 public GitHub repositories; most are forks of infrastructure tools[^16] |

## What most people miss

- **Not one platform, three.** The group runs a shared Next.js platform, a separate Vietnamese platform, and legacy PHP pieces that still show in session settings in 2026.[^3][^8]
- **Integration is slow, then fast.** PropertyGuru Malaysia moved from jQuery-era pages (Dec 2022) to the shared Next.js app by June 2024, and Singapore did so by January 2025. But iProperty Malaysia, bought in August 2021, stayed on its own platform until at least May 2025.[^29][^30][^11][^33]
- **The AI-tool footprint is visible.** OpenAI, Anthropic and Lovable domain records sit on all five domains. This shows enterprise accounts were registered, not how widely they are used. Few insiders know DNS shows this.[^23][^24][^25]
- **Data leaves the region by design.** Braze's US-03 cluster, PostHog's US cloud and Datadog's US1 site are US-hosted. Compare this with [Singapore data-protection rules](/regulations/singapore-data-protection-and-online-rules).[^22][^8]
- **Dependence and tag sprawl.** One cloud (AWS), one edge provider (Cloudflare) for all main domains, and Salesforce plus NetSuite at the core of revenue operations. Separately, the Singapore settings name 11 third-party vendors (configured, not necessarily all loaded for every visitor). See [risks and weak spots](/business/risks-and-weak-spots).[^1][^13][^3]
- **Page weight grew.** The archived Thailand homepage HTML measured about 147,000 characters in January 2024 and about 1.3 million in October 2026. The cause (inlined page data) is not confirmed. See [performance and SEO](/design/performance-and-seo).[^5][^6]

> **Caution:** the page-weight numbers are character counts of archived raw HTML, not transfer sizes.

## Questions this page answers

- What technology does PropertyGuru use?
- Is PropertyGuru built on AWS or Google Cloud?
- Do PropertyGuru's websites share one codebase?
- Which analytics and advertising tools do PropertyGuru sites use?
- Does PropertyGuru use Segment, Braze or Salesforce?
- Which payment provider does PropertyGuru use?
- How is Batdongsan different from PropertyGuru's other sites?
- What do PropertyGuru's DNS records reveal about its software vendors?
- Which parts of the PropertyGuru stack are not public?

See also [architecture (inferred)](/engineering/architecture-inferred), [data and AI](/engineering/data-and-ai), [mobile engineering](/engineering/mobile-engineering) and [security, privacy and compliance](/engineering/security-privacy-compliance).

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Items 4, 3 and 16K (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2025-05-28). https://web.archive.org/web/20250528165408/https://www.propertyguru.com.sg/
[^3]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2026-10-22). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^4]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2026-09-14). https://web.archive.org/web/20260914050522/https://www.propertyguru.com.my/
[^5]: Internet Archive — Archived homepage of ddproperty.com (captured 2024-01-01). https://web.archive.org/web/20240101062447/https://www.ddproperty.com/
[^6]: Internet Archive — Archived homepage of ddproperty.com (captured 2026-10-24). https://web.archive.org/web/20261024011035/https://www.ddproperty.com/
[^7]: Internet Archive — Archived homepage of iproperty.com.my (captured 2026-10-10). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
[^8]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^9]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2022-12-31). https://web.archive.org/web/20221231033127/https://www.propertyguru.com.sg/
[^10]: Internet Archive — Archived homepage of ddproperty.com (captured 2022-12-31). https://web.archive.org/web/20221231165559/https://www.ddproperty.com/
[^11]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2025-01-01). https://web.archive.org/web/20250101015527/https://www.propertyguru.com.sg/
[^12]: PropertyGuru Group — Group website, HTTP headers and page source (observed 2026-11-03). https://www.propertygurugroup.com/
[^13]: Google Public DNS — TXT records for propertyguru.com, queried via DNS-over-HTTPS (2026-11-03; the same method was used for .com.sg, .com.my, ddproperty.com and propertygurugroup.com). https://dns.google/resolve?name=propertyguru.com&type=TXT
[^14]: Google Public DNS — TXT records for batdongsan.com.vn (2026-11-03). https://dns.google/resolve?name=batdongsan.com.vn&type=TXT
[^15]: Sectigo — crt.sh certificate-transparency search for propertyguru.com (queried 2026-11-03). https://crt.sh/?q=propertyguru.com
[^16]: GitHub — PropertyGuru Ltd. organisation, public repositories via API (read 2026-11-03). https://api.github.com/orgs/propertyguru/repos?per_page=100
[^17]: PropertyGuru Tech Blog (Medium) — Once Upon a Cloud: The Enchanted Migration of Batdongsan to AWS (2024-12-16). The original blocks automated reads, so the text was read from a public repost of the same article. https://propertyguru.tech/once-upon-a-cloud-the-enchanted-migration-of-batdongsan-to-aws-898875c128e7
[^18]: Amazon Web Services — Amazon MSK customer stories, PropertyGuru (read 2026-11-03). https://aws.amazon.com/msk/customer-success/
[^19]: Workato — $15K Saved, 10K Hours Gained: The Power of Orchestration at PropertyGuru (2025-09-16). https://www.workato.com/the-connector/propertyguru-orchestration/
[^20]: Frontier Enterprise — The PropertyGuru platform, Part II: Data science, AI & AR (2020-06-12). https://www.frontier-enterprise.com/the-propertyguru-platform-part-ii-data-science-ai-ar/
[^21]: PropertyGuru Group — Public careers board on Workday; Lead Data Analyst and Lead AppSec Engineer postings (read 2026-11-03). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/
[^22]: Braze — API and SDK endpoints (cluster list, US-03). https://www.braze.com/docs/user_guide/administer/personal/sdk_endpoints
[^23]: OpenAI Help Center — Verifying your domain for OpenAI identity. https://help.openai.com/en/articles/8871611-verifying-your-domain-for-openai-identity
[^24]: Anthropic — Claude Help Center: Set up single sign-on (SSO). https://support.claude.com/en/articles/13132885-set-up-single-sign-on-sso
[^25]: Lovable — Documentation: Verify a domain for your workspace. https://docs.lovable.dev/features/verified-domains
[^26]: Confluent — Documentation: Manage trusted domains on Confluent Cloud. https://docs.confluent.io/cloud/current/security/authenticate/user-identities/user-idps/sso/trusted-domains.html
[^27]: PropertyGuru UI designer's public portfolio (author not named here) — Optimizing a large Design System component for PropertyGuru's HIVE (case study, 2024; self-reported). https://www.hfern.com/work/design-system
[^28]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (press release, 2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^29]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2022-12-31). https://web.archive.org/web/20221231143926/https://www.propertyguru.com.my/
[^30]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2024-06-03). https://web.archive.org/web/20240603175348/https://www.propertyguru.com.my/
[^31]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2025-06-05). https://web.archive.org/web/20250605165757/https://www.propertyguru.com.my/
[^32]: Internet Archive — Archived homepage of iproperty.com.my (captured 2024-06-03). https://web.archive.org/web/20240603043503/https://www.iproperty.com.my/
[^33]: Internet Archive — Archived homepage of iproperty.com.my (captured 2025-05-23). https://web.archive.org/web/20250523185259/https://www.iproperty.com.my/
[^34]: Fivetran — PropertyGuru speeds time to integrate new sources from months to hours (customer story, undated). https://www.fivetran.com/case-studies/propertyguru-speeds-time-to-integrate-new-sources-from-months-to-hours
[^35]: Built In — Data Engineer, PropertyGuru Group, Kuala Lumpur (2025 job ad; text read 2026-11-03; removal date 2025-10-11 per a search excerpt of the page). https://builtin.com/job/data-engineer/7013752
[^36]: U.S. Securities and Exchange Commission — EDGAR submissions index for PropertyGuru Group Ltd, CIK 1873331 (Form 25-NSE 2024-12-13; Form 15-12G 2024-12-23; read 2026-11-03). https://data.sec.gov/submissions/CIK0001873331.json
[^37]: PropertyGuru Group Ltd (SEC) — Exhibit 99.1 to Form 6-K, "EQT Completes Acquisition of PropertyGuru" (2024-12-13; read via the Wayback Machine copy of 2025-12-13). https://www.sec.gov/Archives/edgar/data/1873331/000114036124049369/ef20039788_ex99-1.htm
[^44]: PropertyGuru Group — Engineering Manager (Consumer tribe), Bengaluru, Workday posting JR100973, posted 2026-11-12 (read 2026-11-24). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/Bengaluru/Engineering-Manager_JR100973
[^45]: PropertyGuru Group — Cloud & AI Security Architect, Bengaluru, Workday posting JR100919, posted 2026-11-04 (read 2026-11-24). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/Bengaluru/Cloud---AI-Security-Architect_JR100919
