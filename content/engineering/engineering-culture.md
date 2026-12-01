---
title: "PropertyGuru's engineering culture, practices and hubs"
category: engineering
slug: engineering-culture
order: 4
summary: "Public signals of how PropertyGuru's engineers work: blog themes, open-source footprint, delivery practices, the HIVE design system, hubs and team size, from the SPAC years to the post-EQT reset."
tags: [culture, engineering, design-system, open-source, hubs, leadership]
countries: [SG, MY, TH, VN]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- The engineering story has four phases: product-line teams before the 2022 listing, a hiring peak of 1,711 full-time employees in 2022, a squeeze through 2024–25 (79 and then 174 roles cut), and an AI-and-unification push in 2025–26 under a new Chief Product & Technology Officer.[^1][^5][^6][^12]
- Its public engineering voice is thin: one Medium tech blog and one long Vietnam AWS-migration story. The GitHub organisation has 44 public repositories, 38 of them forks and 25 archived.[^2][^3][^4]
- Practices visible in public sources: infrastructure as code, GitOps, written decision records, feature flags, Storybook and a design system called HIVE.[^2][^9][^17]
- Hubs: Singapore (headquarters), Vietnam, Malaysia, Thailand and India, where a technology centre of excellence was set up in 2021.[^1]
- Headcount fell from 1,526 (Dec 2023) to "1,200+" (Dec 2025). No engineering-only count is public.[^1][^8]

## The engineering story by phase

| Period | What the public record shows | Source |
|---|---|---|
| 2017–2020 | A chief technology officer from 2017; teams split by product line (finance, consumer, developer, agents) of about 10–15 people, a small systems team and about 13 in data science | [^1][^5] |
| 2021 | India centre of excellence for technology hiring; iProperty Malaysia, Brickz.my, thinkofliving.com and Prakard.com bought from REA Group (Aug); 1,410 full-time employees | [^1][^15] |
| 2022 | Listing on the NYSE (March); 1,711 employees at year end; Vietnam sets aside a cloud-migration budget | [^1][^2] |
| 2023 | Vietnam and the group's infrastructure leaders start weekly syncs (Apr); the new "Cloud Squad" meets AWS at an offsite in Hanoi (Oct); GuruPicks and Lead Management launch; 1,526 employees | [^1][^2] |
| 2024 | 79 roles cut in February; Vietnam's AWS cutover in late 2024; EQT's take-private completes and the shares are delisted on 13 December | [^6][^2][^19] |
| 2025 | 174 roles (12%) cut on 13 February; three units closed; technology teams reorganised, India centre kept; HIVE 2.0 and platform unification; AI principles | [^6][^7][^8] |
| 2026 | New Chief Product & Technology Officer (announced 9 Feb); predecessor leaves end of March; AIME and GuruGPT reported; iProperty Malaysia on the shared platform by October | [^12][^13][^16] |

The Chief Technology Officer since 2017 (also Managing Director Fintech from 2023) was Manav Kamboj. On 9 February 2026 the company named Yi-Wei Ang Chief Product & Technology Officer, reporting to the CEO, and said Kamboj would leave at the end of March 2026.[^1][^12]

When EQT's fund completed the take-private on 13 December 2024, the closing release said the investment aims to give PropertyGuru "resources and expertise to accelerate technology development".[^19] The public record that followed is a reorganisation (174 roles cut on 13 February 2025 and three units closed) and, about 14 months after closing, a new combined product-and-technology chief.[^6][^12] For the deal itself, see [going public and private](/company/going-public-and-private).

> **Inference:** putting product and technology under one officer, and closing Fintech in 2025, narrows the old CTO's remit into a single product-led role. The order of events (closing, cuts within two months, a combined chief about a year later) is consistent with a cost-and-focus reset. No source gives the reasons.

## Tech blog and public writing

The group website's footer links to a tech blog hosted on Medium on its own domain.[^3] The blog blocks automated access, so I could not list its posts. Two are known to me. One is the long Batdongsan-to-AWS migration story (December 2024), also reposted on its author's own site.[^2]

> **Check:** a search-engine excerpt of the blog's "Software Architecture" tag page lists a post titled "An In-Depth Look into PropertyGuru's Headless WordPress Architecture", dated 5 October 2022. I could not open it.

Themes in what is public: cloud migration, infrastructure as code, observability, and platform architecture. The migration story is written as a fairy tale with generated illustrations, which says something about the team's tone.[^2] Other public voices are interviews (2020 data science, 2026 AI) and vendor stories from AWS, Fivetran and Workato.[^5][^13]

## Open-source work

The public GitHub organisation shows use of open source more than contribution.[^4]

- **Counts:** 44 repositories; 6 original and 38 forks; 25 archived.
- **Languages (primary):** PHP 12, SaltStack 10, JavaScript 6. Most repositories were created between 2013 and 2021 and reflect the older PHP and server-configuration stack.
- **Recent activity:** only five repositories were created from 2022 onward: a Jenkins-driven performance-test repo (2022), a GitHub Action fork (2023), Terraform provider forks for GitHub and Cloudflare (2024) and a Braintree mobile-payments fork (2024). The last push to an original repository was in October 2025.

> **Inference:** the Terraform forks suggest GitHub and Cloudflare are managed as code. A TypeScript lint-rules repository (2020, archived 2024) dates the move to TypeScript to about 2020. Private repositories are not visible, so none of this measures real engineering output.

## Delivery practices visible in public sources

| Practice | Evidence | Source |
|---|---|---|
| Infrastructure as code | Terraform, Terragrunt and an Atlantis runner; shared module repositories with governance and templates; ten cloud engineers contributing (Vietnam) | [^2] |
| GitOps | Argo CD; "minimal" CI/CD changes when moving clouds | [^2] |
| Written decisions | Architecture decision records kept in Confluence | [^2] |
| Cloud governance | AWS Well-Architected review; multi-account set-up with Control Tower | [^2] |
| Build and deploy | Jenkins and GitHub Actions named in a 2026 job ad | [^11] |
| Experiments and flags | 25 feature flags on the Vietnam homepage; A/B testing skills required for a data analyst | [^17][^11] |
| Security in delivery | Threat modelling, code scanning and "code clinics" listed for an application-security role (an aim, not proof) | [^11] |
| Speed | The 20-F says shared platforms cut "time-to-deploy" for new features and experiments; a 12 November 2026 job ad says the Consumer team releases to web and app every week | [^1][^20] |
| Code layout | Web in TypeScript, React and Next.js "in a shared monorepo"; the app in React Native; managers are measured on a conversion metric and lead incidents | [^20] |

> **Insight:** the Consumer tribe's Engineering Manager ad (12 November 2026) answers two earlier gaps: the web code is a shared monorepo and the team releases to web and app weekly. It also says managers must "review anything risky before code is written" and own production alerts.[^20]

> **Not disclosed:** whether the monorepo covers Vietnam's Batdongsan code, how often individual services deploy, and any internal service-level targets.

## The HIVE design system

- **Official.** The 2025 Sustainability Report names the design system HIVE 2.0 and its design-system lead. It says accessibility is built into core components (colour contrast, typography; screen-reader support "in development") and that, as platforms were unified in 2025, HIVE 2.0 let teams "build once and reuse across geographies". It also says the team plans to use AI to check accessibility automatically.[^8]
- **Self-reported.** Two designers' portfolio case studies give numbers: adoption rose from 15% to 68% in six months; mock-up time fell 35%; custom CSS fell 30%; revision cycles fell 60%. The team warned leadership that old and new components would sit together on pages for about six months. A shared UI platform called Symbiosis had over 600 releases, and one component library was used by 36 teams. The old system was called "Guruland".[^9][^10]
- **Structure.** An illustration in one case study shows four team-specific Storybook trees (Consumer, Agent, Developer and "New"), each repeating the same old and new components. That is the duplication the rebuild set out to remove.[^9]
- **Reach.** An October 2026 job ad for a Vietnam product design manager says the role owns the design system, localises it for Vietnam and keeps Figma libraries in sync with front-end code.[^11]
- **Public documentation.** None found. The case study says documentation is on Confluence and Storybook; I found no public site.[^9]

> **Caution:** the percentages come from the people who ran the programme and are not independently checked. See also [design language](/design/design-language).

## Hubs, offices and team size

| Place | What the public record shows | Source |
|---|---|---|
| Singapore | Headquarters, about 25,963 sq ft leased (Dec 2023); product and technology leadership based here | [^1] |
| Vietnam | Hanoi (Cloud Squad offsite; data and sales roles); Ho Chi Minh City (product and design roles) | [^2][^11] |
| Malaysia | Kuala Lumpur and Penang (sales, finance, design roles); a 2025 data-engineer ad is for a "Data COE" in Kuala Lumpur | [^1][^11][^18] |
| Thailand | Leased office; Thailand roles on the careers board | [^1][^11] |
| India | Technology centre of excellence since 2021; Bengaluru roles for application security and AI transformation | [^1][^7][^11] |

- **Headcount:** 1,410 (2021), 1,711 (2022), 1,526 (2023), "1,200+" (Dec 2025). An undated careers page says "1,100+ Gurus".[^1][^8][^14]
- **Rounds of cuts:** 79 (February 2024) and 174 (February 2025).[^6]

> **Estimate:** from 1,526 to "1,200+" is a fall of about 21% if the 2025 figure is exactly 1,200, and about 15% if it is 1,299. The 2025 number is given only as a floor.

## Culture signals

- **Values:** own it and deliver it; respect and care for each other; push beyond good; have fun and celebrate success; create what's next; maximise customer impact.[^14]
- **Working style:** the 20-F describes a flat, low-hierarchy, agile environment with regular town halls. The careers page says hybrid working that focuses on outcomes over hours.[^1][^14]
- **Recruiting copy:** a 2025 Kuala Lumpur data-engineer ad invites candidates to join "a bottom-up engineering culture that values innovation, ownership, and learning" and says the work is "building, not just implementing". This is employer branding, so treat it as intent, not proof.[^18]
- **Security and learning:** an annual InfoSec Week with capture-the-flag challenges, Learning Fest 2025 with AI sessions, and a Management 201 programme.[^8]
- **Vietnam is different:** Vietnamese employees are covered by a collective bargaining agreement; other countries' employees are not.[^1]

## Key facts

| Fact | Detail |
|---|---|
| Technology chief change | Yi-Wei Ang named Chief Product & Technology Officer on 9 Feb 2026; predecessor left end of March 2026[^12] |
| Public GitHub | 44 repositories; 38 forks; 25 archived; six originals[^4] |
| India | Technology centre of excellence set up in 2021[^1] |
| Cuts | 79 roles (Feb 2024); 174 roles, 12% (Feb 2025)[^6] |
| Cloud practice | Vietnam's AWS programme introduced shared Terraform modules and written decision records[^2] |

## What most people miss

- **Practice flowed from Vietnam to the group.** The Vietnam team set out to build a modern AWS organisation and to help upgrade the AWS set-up for the whole marketplace; shared Terraform modules came out of it.[^2]
- **The design system is the unifier.** The company's own report calls HIVE 2.0 a central way to scale accessibility during the 2025 platform unification.[^8]
- **India stayed through the cuts.** The February 2025 reorganisation kept the India technology centre, and 2026 security and AI-transformation roles are in Bengaluru.[^7][^11]
- **Big changes shipped on a smaller team.** Between December 2023 and December 2025 headcount fell roughly 15–21% (estimate), while AI features, a shared-platform migration and the iProperty Malaysia move all went ahead.[^1][^8][^13][^16]
- **Open source is mostly legacy.** More than eight in ten public repositories (38 of 44) are forks, and the newest original is a Salt formula, not product code.[^4]

## Questions this page answers

- What is PropertyGuru's engineering culture like?
- Does PropertyGuru have an engineering blog?
- Does PropertyGuru contribute to open source?
- What is HIVE, PropertyGuru's design system?
- Where are PropertyGuru's engineering offices?
- Who is PropertyGuru's chief technology officer?
- How many people work at PropertyGuru?
- How did the EQT take-private change PropertyGuru's technology teams?
- What engineering practices does PropertyGuru use?

See also [people, culture and offices](/company/people-culture-and-offices), [hiring signals](/engineering/hiring-signals) and [tech stack](/engineering/tech-stack).

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Items 4, 6 and 16K (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: PropertyGuru Tech Blog (Medium) — Once Upon a Cloud: The Enchanted Migration of Batdongsan to AWS (2024-12-16). The original blocks automated reads, so the text was read from a public repost of the same article. https://propertyguru.tech/once-upon-a-cloud-the-enchanted-migration-of-batdongsan-to-aws-898875c128e7
[^3]: PropertyGuru Group — Group website footer, link labelled "Medium (Tech Blog)" (observed 2026-11-03). https://www.propertygurugroup.com/
[^4]: GitHub — PropertyGuru Ltd. organisation, public repositories via API (read 2026-11-03). https://api.github.com/orgs/propertyguru/repos?per_page=100
[^5]: Frontier Enterprise — The PropertyGuru platform, Part II: Data science, AI & AR (2020-06-12). https://www.frontier-enterprise.com/the-propertyguru-platform-part-ii-data-science-ai-ar/
[^6]: The Business Times — PropertyGuru axes 174 employees, shuts 3 business units (2025-02-17). https://www.businesstimes.com.sg/startups-tech/propertyguru-axes-174-employees-shuts-3-business-units
[^7]: People Matters — PropertyGuru cuts 12% of staff to strengthen core business (2025-02-17). https://sea.peoplemattersglobal.com/news/business/propertyguru-cuts-174-employees-to-strengthen-core-business-44410
[^8]: PropertyGuru Group — Sustainability Report 2025 (published 2026-06). https://www.propertygurugroup.com/wp-content/uploads/2026/06/PropertyGuru-2025-Sustainability-Report.pdf
[^9]: PropertyGuru design-system lead's public portfolio (author not named here) — HIVE: A Thoughtful Re-build, Brick By Brick (case study; self-reported). https://www.mayanksagar.com/stories/hive-a-thoughtful-rebuild/
[^10]: PropertyGuru UI designer's public portfolio (author not named here) — Optimizing a large Design System component for PropertyGuru's HIVE (case study, 2024; self-reported). https://www.hfern.com/work/design-system
[^11]: PropertyGuru Group — Public careers board on Workday; postings read 2026-11-03. https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/
[^12]: PropertyGuru Group — PropertyGuru Group Appoints Yi-Wei Ang as Chief Product & Technology Officer (press release, 2026-02-09). https://www.propertygurugroup.com/newsroom/propertyguru-group-appoints-yi-wei-ang-as-chief-product-technology-officer/
[^13]: Deeptech Times — AI enters the property hunt: How PropertyGuru is closing the information gap for homebuyers (2026-07-14). https://deeptechtimes.com/2026/07/14/ai-enters-the-property-hunt-how-propertyguru-is-closing-the-information-gap-for-homebuyers/
[^14]: PropertyGuru Group — Careers page (values, working style; observed 2026-11-03). https://www.propertygurugroup.com/careers/
[^15]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (press release, 2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^16]: Internet Archive — Archived homepage of iproperty.com.my (captured 2026-10-10). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
[^17]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^18]: Built In — Data Engineer, PropertyGuru Group, Kuala Lumpur (2025 job ad; text read 2026-11-03; removal date 2025-10-11 per a search excerpt of the page). https://builtin.com/job/data-engineer/7013752
[^19]: PropertyGuru Group Ltd (SEC) — Exhibit 99.1 to Form 6-K, "EQT Completes Acquisition of PropertyGuru" (2024-12-13; read via the Wayback Machine copy of 2025-12-13). https://www.sec.gov/Archives/edgar/data/1873331/000114036124049369/ef20039788_ex99-1.htm
[^20]: PropertyGuru Group — Engineering Manager (Consumer tribe), Bengaluru, Workday posting JR100973, posted 2026-11-12 (read 2026-11-24). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/Bengaluru/Engineering-Manager_JR100973
