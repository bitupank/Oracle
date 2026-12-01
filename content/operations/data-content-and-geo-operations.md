---
title: "Data, content and geo operations: how property data is built"
category: operations
slug: data-content-and-geo-operations
order: 5
summary: "How PropertyGuru builds and cleans property data (transactions, maps, risk and valuation tools), how its page families and editorial content are produced, and what is not disclosed about data partners."
tags: [data, geo, transactions, Brickz, DataSense, ProxyPrice, content, maps]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- PropertyGuru runs two data engines. One is the live marketplace (listings, searches, enquiries). The other is "enterprise" data products built on transaction records, listings data and location data: DataSense, ProxyPrice, ValueNet, Risk API and Brickz.[^1][^2]
- In Malaysia the Brickz tool is rebuilt from official sub-sale records where stamp duty has been paid. The data lags the real sale by one to twelve months, and a pattern-recognition step drops records that look wrong.[^2]
- Geo features include distance to urgent care, fire stations and police stations, flood and weather risk for insurers, a Green Score in Singapore and a Liveability Index in Kuala Lumpur.[^1]
- Content is produced at scale. Singapore's public sitemap index lists 42 sitemap files, including transaction pages, area guides, project reviews, news and AskGuru pages.[^3]
- Named government or vendor data agreements are not disclosed.

## What data PropertyGuru builds

### Marketplace data

Every listing, search, saved search and enquiry is first-party data. The FY2023 annual report says session data trains the GuruPicks recommendation feed, and that portal demand and supply data feeds DataSense.[^1] It also says brand strength, first-party data and strong organic search positions support attractive customer-acquisition costs.[^1]

### Enterprise data products

| Product | What it does | Who uses it |
| --- | --- | --- |
| DataSense | Market intelligence built from proprietary and third-party datasets: transaction databases, portal demand and supply, new developments, auctions and mobility data | Agencies, developers, banks, government agencies, investors[^1] |
| ProxyPrice | Property price estimate model, also sold as an API that returns a valuation for an address | Agencies, insurers, banks (Malaysia, Singapore)[^1] |
| ValueNet | Cloud tool that routes bank valuation requests to valuers and supplies comparable transactions | Banks and valuers[^1] |
| Risk API | Property risk data such as weather impact, flood risk and distance to emergency services | Insurance underwriting and similar uses[^1] |
| Brickz (Malaysia) | Historical transaction lookups, included in All-Access agent packages at no extra credit cost | Agents[^2] |

## How transaction data is made: the Brickz example

Malaysia's help article is the most detailed public description of a PropertyGuru data pipeline.[^2]

1. **Source.** It shows only "official sub-sale" transactions, meaning the name on the title has changed and stamp duty has been paid to the tax authority. New-project sales are not shown.
2. **Timing.** A transaction counts when stamp duty is paid, not when the sale agreement is signed. It can take one to twelve months, sometimes longer, to appear. The latest months are therefore always incomplete.
3. **Coverage.** The company started compiling the data in January 2015.
4. **Cleaning.** A pattern-recognition system drops records with missing or inconsistent size or price, bulk buys of ten or more units in one project by one person in one month, and multi-owner records whose shares do not add up.
5. **Edits.** It does not change address, unit price, lot size or transaction date. It does standardise town, land use and building type labels.
6. **Revisions.** Analytics can change as late data arrives.

> **Insight:** Brickz tells agents that "missing" transactions are a feature of the legal process, not a bug. For analysis, treat the last few months of any Brickz-style series as provisional.

## Geo, maps and location pages

The annual report names flood risk, weather impact and distance to points of interest as inputs to the Risk API, and "geo-analytics" and "mobility data" as parts of DataSense.[^1] Sustainability work in 2023 added a Green Score for Singapore homes and a Liveability Index for Kuala Lumpur.[^1]

On the public site, an archived robots.txt from January 2023 tells crawlers not to fetch interactive map search or project-map paths.[^4] Singapore's sitemap index also includes an MRT-lines file and a projects file.[^3]

## Content operations

| Stream | Evidence |
| --- | --- |
| Property guides and news (Singapore) | Separate sitemap for guides, plus a news sitemap[^3][^4] |
| Area and project content | "Area insider" article and area files, project reviews, new-homes pages and condo pages[^3] |
| Transaction pages | Files named condostransaction and hdb[^3] |
| AskGuru | Three sitemap files. The Malaysia help centre groups AskGuru with agent branding tools[^3][^9] |
| Thai editorial | Guides credited to a "DDproperty Editorial Team"[^5] |
| Magazine | Property Report by PropertyGuru, issue 193 for December 2025 to January 2026, which matches a two-month, six-issues-a-year rhythm[^6] |
| Agent content (Malaysia) | Agent News with Insights and Tips, Industry News, Product Updates[^7] |

## Key facts

| Fact | Detail |
| --- | --- |
| Acquired data assets | MyProperty Data (December 2020); Brickz.my (August 2021, with iProperty); thinkofliving.com reviews site in Thailand[^1] |
| Brickz history | Transactions compiled since January 2015; lag of one to twelve months[^2] |
| Singapore sitemap | 42 sitemap files in an archived index dated 2 April 2026[^3] |
| Data APIs | ProxyPrice and Risk API in Malaysia and Singapore[^1] |
| Singapore advertising data rule | CEA: floor level and unit address of transacted properties must not appear in adverts. Data bought from URA REALIS or other portals is for personal research, not marketing[^8] |

## What most people miss

- **Part of PropertyGuru's data is a tax-system by-product.** Malaysia's transaction feed depends on stamp duty being paid, so its coverage and delay come from the legal process.[^2]
- **Brickz excludes new launches.** Developer sales are not in the data, which limits its use for new-project pricing.[^2]
- **Singapore has a layered SEO content system, not one blog.** Guides, news, area pages, projects and Q&A are separate sitemaps. See [traffic and SEO](/marketing/traffic-and-seo).[^3]
- **Transaction data comes with reuse limits.** In Singapore, CEA says data bought from URA REALIS or other portals is for personal research, not commercial or marketing use. That shapes how agents can quote it.[^8]

> **Not disclosed:** The names of government agencies, data vendors or exclusive data deals behind DataSense, ProxyPrice and the Singapore, Thai and Vietnamese transaction data are not public in the sources I could open.

> **Inference:** Because the filing lists "transaction databases" as a third-party input but the Brickz article describes its own compiled database, PropertyGuru probably mixes licensed and self-compiled sources by market. The robots.txt rules on map paths probably keep heavy interactive tools away from search bots, but the file does not state the reason.

## Questions this page answers

- Where does PropertyGuru's property transaction data come from?
- Why is some Brickz data missing or delayed?
- What are DataSense, ProxyPrice and ValueNet?
- Does PropertyGuru sell data through APIs?
- What is the PropertyGuru Liveability Index?
- How does PropertyGuru produce guides and news?
- Does PropertyGuru publish a magazine?
- Which data deals does PropertyGuru have with governments?

[^1]: PropertyGuru Group Ltd — Annual report on Form 20-F for FY2023 (2024-03-22). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm (read via Internet Archive copy https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm)
[^2]: PropertyGuru Group Malaysia agent help centre — All About Brickz (updated 2026-09-25). https://myagentofferings.propertygurugroup.com/help-centre/welcome-to-agentnet/tools-to-help-you-win/all-about-brickz/
[^3]: PropertyGuru Singapore — sitemap index (Internet Archive capture of 2026-04-02). https://web.archive.org/web/20260402182348id_/https://www.propertyguru.com.sg/sf2-sitemap/index.xml
[^4]: PropertyGuru Singapore — robots.txt (Internet Archive capture of 2023-01-01). https://web.archive.org/web/20230101111637id_/https://www.propertyguru.com.sg/robots.txt
[^5]: DDproperty — "ตรงปก ตรงใจ เลือก Verified Agents" by DDproperty Editorial Team (updated 2023-11-13; read as a search-engine excerpt). https://www.ddproperty.com/%E0%B8%84%E0%B8%B9%E0%B9%88%E0%B8%A1%E0%B8%B7%E0%B8%AD%E0%B8%8B%E0%B8%B7%E0%B9%89%E0%B8%AD%E0%B8%82%E0%B8%B2%E0%B8%A2/verified-agents-72112
[^6]: Issuu — PropertyGuru Property Report No.193, December 2025 – January 2026 (published 2025-12-01). https://issuu.com/propertygurupropertyreport/docs/propertyguru_property_report_no.193_december_2025
[^7]: PropertyGuru Malaysia agent site — Help Centre collection "Welcome to AgentNet", Agent News navigation (accessed 2026-11-03). https://www.agentofferings.propertyguru.com.my/help-centre/collection/welcome-to-agentnet
[^8]: Council for Estate Agencies (Singapore) — Practice Guidelines on Ethical Advertising, PG 02-11, section 6 (issued 2011-06-29; Version 2.0, 2020-12-10). https://isomer-user-content.by.gov.sg/71/ce9b4894-fcd6-4061-a5b9-c1b3254b00ae/PG%2002-11%20Practice%20Guidelines%20on%20Ethical%20Advertising.pdf
[^9]: PropertyGuru Malaysia agent site — Help centre topic list, "Build brand and network" via AskGuru, Wanted Leads and MyWeb (accessed 2026-11-03). https://www.agentofferings.propertyguru.com.my/help-centre/
