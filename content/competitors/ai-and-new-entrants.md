---
title: "AI, assistants and new entrants: how defensible is PropertyGuru?"
category: competitors
slug: ai-and-new-entrants
order: 11
summary: "What PropertyGuru and its rivals have shipped in AI, who the new entrants are, and how exposed PropertyGuru is if property searches start inside AI assistants instead of search engines."
tags: [ai, assistants, new-entrants, robots-txt, defensibility, zillow, chatgpt]
countries: [SG, MY, ID]
asOf: 2026-11
updated: 2026-11-24
confidence: medium
---

## In one minute

- PropertyGuru uses AI in three places: listing quality (AIME image checks), personalisation (GuruPicks, 2023) and conversation (a live AI Property Assistant in Malaysia from July 2026; GuruGPT still in testing for Singapore).[^1][^2][^3]
- Some small rivals also have assistants live: EdgeProp's Buddy in Singapore and Malaysia, and Ohmyhome's HomerAI (Ohmyhome's property business has been private since June 2026).[^4][^5][^31]
- The bigger risk is **where search starts**. About 90% of PropertyGuru's Singapore traffic is organic, and its filing names AI as a risk to how property search works.[^1]
- PropertyGuru's robots.txt file, as archived in May 2026, names no AI crawlers. REA's realestate.com.au and Rightmove restrict them. EdgeProp Malaysia blocks 11.[^6][^7][^8][^9]
- New entrants so far are small, and agent-replacement models have struggled in Singapore. Banks, agencies and free government data are quieter pressures.
- **Leaders abroad are now inside chatbots, yet chatbots send little traffic so far.** REA (ChatGPT, 11 Feb 2026), Rightmove (ChatGPT, Mar 2026) and Zillow (ChatGPT, Oct 2025; Gemini, Jul 2026; Claude, Oct 2026) have apps inside assistants. Rightmove says under 1% of its consumer traffic comes from large language models (6 Nov 2026). I found no Southeast Asian portal with an equivalent app.[^27][^28][^29][^32][^33]

## What PropertyGuru has shipped

| Item | What it does | Evidence |
|---|---|---|
| GuruPicks (2023) | A recommendation feed of listings built from user behaviour | 20-F[^1] |
| Generative AI for text and moderation | Improves listing descriptions, moderates images and content, drafts social scripts | 20-F[^1] |
| AIME | Checks over 8 million listing images a month at 98% accuracy; flagged images go to a human | Deeptech Times, Jul 2026[^2] |
| GuruGPT | Chat assistant on housing policy, property comparison and personal scenarios; "testing" in Jul 2026 | Deeptech Times[^2] |
| AI Property Assistant (Malaysia) | Answers in English, Bahasa Malaysia and Mandarin; links to PropertyGuru listings | PropertyGuru Malaysia, Jul 2026[^3] |

The chief product and technology officer said neither AIME nor GuruGPT is a new AI architecture. Both use established computer-vision and language-model methods, tuned on property data.[^2]

## What rivals have shipped

| Rival | Product | Evidence |
|---|---|---|
| EdgeProp (SG, MY) | EdgeProp Buddy, a 24/7 assistant that also powers search; AI-powered search added in the Malaysia app (Apr 2026) | App Store text[^4] |
| Ohmyhome (SG; property business private since Jun 2026) | HomerAI, a valuation tool and property Q&A assistant | App Store text[^5] |
| 99.co Indonesia | Everyday-language "smart search" (its examples include "masuk mobil", meaning car access, and "depan jalan utama", meaning facing the main road) | App Store text[^10] |
| Carousell Group | "List with AI" lets sellers create a listing in about three seconds | Group release, Jul 2026[^11] |
| Mudah.my | "Mudah Intelligence" AI highlight tool, described for car listings | App Store text[^12] |

> **Inference:** Small rivals may move faster on assistants because they have less legacy search to protect. PropertyGuru's advantage is the volume of listings and agent data an assistant can draw on.

## The bigger question: where does search start?

PropertyGuru's 20-F lists three exposures that AI could sharpen:

- It depends on search engines and Facebook for traffic, and says these suppliers "can often exert significant market power".[^1]
- It names "the impact of artificial intelligence on the way property search works" and its ability to monetise it as a risk.[^1]
- It warns that global search engines or social media sites may enter property advertising.[^1]

### One leader has chosen to go inside ChatGPT

In October 2025 Zillow launched an app inside ChatGPT for US users. A query that starts with "Zillow" returns real listings, photos and prices. Booking a tour, contacting an agent or exploring financing still happens on Zillow. Zillow quotes more than 800 million weekly ChatGPT users.[^13]

It was not alone for long. REA Group launched a realestate.com.au app inside ChatGPT on 11 February 2026. Logged-in users can search homes for sale across Australia in plain language and see a map, photos, prices and agent details.[^27] On 9 July 2026 Zillow Rentals also became a connected app inside Google Gemini. Renters search there and see tour times, and one click takes them to Zillow to confirm the booking.[^28] By 21 October 2026 Zillow also had a connector inside Anthropic's Claude.[^33] Rightmove launched its own app in ChatGPT in March 2026, the first UK portal to do so. It shows a carousel of listings and sends users to Rightmove for full details and agent contact.[^32] I found no Southeast Asian portal announcing an equivalent app in the sources I read (searched again on 24 Nov 2026).

> **Insight:** chatbots are still a small traffic source for the biggest portals. Rightmove said on 6 Nov 2026 that over 85% of its consumer traffic is direct or organic and under 1% comes from large language models. People who use its own AI tools send over three times as many leads as those who do not, though that group is self-selected (my reading).[^29] Scout24 said on 4 Nov 2026 that adoption of AI-powered search on ImmoScout24 is growing rapidly.[^30]

### How portals treat AI crawlers

`robots.txt` is a public file that asks crawlers to stay away from parts of a site. It is a request, not a lock.

| Site | What its robots.txt says about AI crawlers |
|---|---|
| PropertyGuru Singapore and Malaysia | Name no AI crawlers (archived copies of 1 May and 10 May 2026); general rules apply[^6][^7] |
| EdgeProp Malaysia | Blocks 11 AI crawlers, including GPTBot, ClaudeBot and Google-Extended[^8] |
| Rumah123 | Names 15 AI-related crawlers in a group that carries only Allow rules[^9] |
| Carousell Singapore | Names 12 AI-related crawlers and lets them crawl everything ("Allow: /")[^14] |
| realestate.com.au (REA) | Disallows six AI crawlers, including GPTBot and ClaudeBot[^15] |
| Rightmove (UK) | Disallows GPTBot except for mortgage pages[^16] |

> **Caution:** PropertyGuru's live robots.txt returned HTTP 403 to my script, so the table uses Wayback copies. A missing rule may mean "undecided" rather than "open on purpose". Robots.txt also says nothing about licensing deals.

> **Check:** An Australian marketing agency reported in May 2026 that 50.9% of property searches there showed a Google AI Overview, and 77.6% of informational ones, but only 18.5% of navigational ones.[^17] The study is Australian, and I did not verify its method. If similar patterns hold in Southeast Asia, explainer content is more exposed than brand and login searches.

## New entrants and substitutes

- **Digital agencies.** PropertyGuru's own filing predicted that digital agencies would test the model, yet still rely on its marketplaces for leads.[^1] Ohmyhome's brokerage revenue fell in 2025, and its filing shows it bought PropertyGuru advertising.[^18] In June 2026 its listed parent sold the whole property business, for US$1, to a company controlled by the two executives who run it.[^31]
- **Owner-direct models.** Stacked Homes began as an agent-free platform in 2017 and abandoned it.[^19]
- **Banks.** DBS describes a marketplace page that lets customers browse property listings alongside car and utilities offers.[^20] PropertyGuru Finance has referral arrangements with all major Singapore banks, so banks are both partners and possible rivals.[^1]
- **Agencies.** PropNex and ERA already publish agent-side apps. Five agencies hold about 88% of Singapore's registered agents.[^21][^22]
- **Free data.** HDB resale data and URA's transaction search are free, so a start-up can build an AI valuation tool without buying data (my inference).[^23][^24]
- **iBuyers.** The 20-F flags firms that use data to buy homes and resell them. I found no evidence of one in the sources I read.[^1]

## How defensible is PropertyGuru?

| Asset | Why it helps | How AI or entrants could erode it |
|---|---|---|
| Subscribing agents | 16,148 in Singapore (2023 average); average S$4,977 each[^1] | Agents can list on several sites. An assistant that reads feeds from many sources would not need one portal (inference) |
| Brand and organic traffic | 90% of Singapore traffic is organic[^1] | Fewer clicks if assistants answer first |
| First-party behaviour data | Powers GuruPicks and lead tools | Weaker if users start elsewhere |
| Trust tools | Agent reviews, AIME; police report heavy Facebook scam exposure[^2][^25] | Rivals can copy photo checks |
| Mortgage workflow | PropertyGuru Finance since 2020[^1] | Banks can go direct; Rumah123 integrates KPR[^26] |

> **Inference:** The supply side (agents, listings, trust) looks sturdy. The discovery layer, where a search begins, is where AI could shift power. A Carousell executive put the counter-argument this way: "someone still has to make every transaction safe."[^11]

## Key facts

| Fact | Detail |
|---|---|
| AIME scale | Over 8 million images a month at 98% accuracy[^2] |
| Singapore organic traffic share | 90%, July to December 2023[^1] |
| Zillow app in ChatGPT | Launched 6 Oct 2025, US only[^13] |
| REA app in ChatGPT | Launched 11 Feb 2026, Australia[^27] |
| Rightmove app in ChatGPT | Launched March 2026, UK[^32] |
| Rightmove traffic from AI chatbots | Under 1% of consumer traffic (6 Nov 2026)[^29] |
| EdgeProp Malaysia AI crawler rules | 11 crawlers disallowed[^8] |

## What most people miss

- **PropertyGuru is more open to AI crawlers than the Australian and UK leaders.** REA blocks six named AI crawlers and Rightmove restricts GPTBot. PropertyGuru's archived robots.txt does not mention any.[^6][^15][^16]
- **Even a rival with its own AI blocks outside AI.** EdgeProp Malaysia ships Buddy while disallowing 11 AI crawlers.[^4][^8]
- **PropertyGuru's AI is uneven by country.** Malaysia has a live assistant. Singapore's was in testing in July 2026.[^2][^3]
- **The first big portal-in-ChatGPT deal kept lead capture with the portal.** Zillow still takes the booking and agent contact.[^13]
- **Chatbot referrals are still tiny at the UK leader.** Rightmove says under 1% of its consumer traffic comes from large language models.[^29]

## Questions this page answers

- Does PropertyGuru use AI?
- What is GuruGPT?
- Does EdgeProp have an AI assistant?
- Can ChatGPT search PropertyGuru listings?
- Does PropertyGuru block AI crawlers?
- Is AI a threat to PropertyGuru's traffic?
- Who are the new entrants in Southeast Asian property?
- How defensible is PropertyGuru against AI?
- Do other property portals have apps inside ChatGPT or Gemini?
- How much traffic do AI chatbots send to property portals?

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal year 2023, Wayback copy of the filing made 2024-03-22 (accessed 2026-11-03). https://web.archive.org/web/20240328151338/https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: Deeptech Times — AI enters the property hunt: How PropertyGuru is closing the information gap for homebuyers (2026-07-14). https://deeptechtimes.com/2026/07/14/ai-enters-the-property-hunt-how-propertyguru-is-closing-the-information-gap-for-homebuyers/
[^3]: PropertyGuru Malaysia — Meet Your AI Property Assistant (updated 2026-07-14). https://www.propertyguru.com.my/property-guides/ai-property-assistant-80462
[^4]: Apple — iTunes Lookup API records for EdgePropSG with Buddy and EdgeProp Malaysia (accessed 2026-11-03). https://itunes.apple.com/lookup?id=1069299307&country=sg
[^5]: Apple — iTunes Lookup API record for HomerAI by Ohmyhome (accessed 2026-11-03). https://itunes.apple.com/lookup?id=6463768612&country=sg
[^6]: PropertyGuru Singapore — robots.txt, Wayback capture of 2026-05-01 (live file returned HTTP 403). https://web.archive.org/web/20260501044811id_/https://www.propertyguru.com.sg/robots.txt
[^7]: PropertyGuru Malaysia — robots.txt, Wayback capture of 2026-05-10 (live file returned HTTP 403). https://web.archive.org/web/20260510074253id_/https://www.propertyguru.com.my/robots.txt
[^8]: EdgeProp Malaysia — robots.txt (read 2026-11-03). https://www.edgeprop.my/robots.txt
[^9]: Rumah123 — robots.txt (read 2026-11-03). https://www.rumah123.com/robots.txt
[^10]: Apple — iTunes Lookup API record for 99.co Indonesia (accessed 2026-11-03). https://itunes.apple.com/lookup?id=787339517&country=id
[^11]: Carousell Group — Carousell Group Reaches EBITDA Profitability Milestone as Recommerce Scales, Sets AI Priorities for FY26 (2026-07-07). https://press.carousell.com/2026/07/07/carousell-group-reaches-ebitda-profitability-milestone-as-recommerce-scales-sets-ai-priorities-for-fy26/
[^12]: Apple — iTunes Lookup API record for Mudah.my (accessed 2026-11-03). https://itunes.apple.com/lookup?id=1122343023&country=my
[^13]: Zillow — Zillow becomes the only real estate app in ChatGPT (2025-10-06). https://www.zillow.com/news/zillow-becomes-first-real-estate-app-in-chatgpt/
[^14]: Carousell Singapore — robots.txt (read 2026-11-03). https://www.carousell.sg/robots.txt
[^15]: realestate.com.au — robots.txt (read 2026-11-03). https://www.realestate.com.au/robots.txt
[^16]: Rightmove — robots.txt (read 2026-11-03). https://www.rightmove.co.uk/robots.txt
[^17]: Digital Nomads HQ — AI Overviews in Real Estate (AU, 2026), DNHQ Research (May 2026; marketing-agency study, method not verified). https://digitalnomadshq.com.au/state-of-ai-search/real-estate/
[^18]: Ohmyhome Ltd (SEC) — Form 20-F for fiscal year 2025, Wayback copy of the filing made 2026-04-28. https://web.archive.org/web/20260428205844/https://www.sec.gov/Archives/edgar/data/1944902/000121390026048586/ea0286457-20f_ohmyhome.htm
[^19]: The Straits Times — Stacked Homes: They tried to cut out property agents, but created one of S'pore's top blogs instead (2025-05-02). https://www.straitstimes.com/life/home-design/stacked-homes-they-tried-to-cut-out-property-agents-but-created-one-of-spores-top-blogs-instead
[^20]: DBS Bank — Explore Online Marketplace by DBS, page description (accessed 2026-11-03). https://www.dbs.com.sg/personal/marketplace/property/index.html
[^21]: Council for Estate Agencies — Industry statistics, last updated 2026-01-16 (accessed 2026-11-03). https://www.cea.gov.sg/about-cea/newsroom-publications/industry-statistics/
[^22]: Apple — iTunes Lookup API records for PropNex Leads Engagement Suite and SALES+ by ERA (accessed 2026-11-03). https://itunes.apple.com/lookup?id=1452759619&country=sg
[^23]: data.gov.sg — Resale Flat Prices collection metadata, Housing & Development Board (accessed 2026-11-03). https://api-production.data.gov.sg/v2/public/api/collections/189/metadata
[^24]: Urban Redevelopment Authority — Private Residential Property Transactions e-service (accessed 2026-11-03). https://eservice.ura.gov.sg/property-market-information/pmiResidentialTransactionSearch
[^25]: Singapore Police Force — Police Advisory On Rental Scams Involving The Impersonation Of Property Agents (2024-02-02). https://www.police.gov.sg/media-hub/news/2024/20240202_police_advisory_on_rental_scams_involving_the_impersonation_of_property_agents
[^26]: Rumah123.com — Products and services page (accessed 2026-11-03). https://www.rumah123.com/produk/
[^27]: REA Group — realestate.com.au launches its first real estate app for ChatGPT (2026-02-11). https://www.rea-group.com/about-us/news-and-insights/media-releases/realestate-com-au-launches-its-first-real-estate-app-for-chatgpt/
[^28]: Zillow — Google Gemini now connects renters to Zillow tour booking (2026-07-09). https://www.zillow.com/news/google-gemini-now-connects-renters-to-zillow-tour-booking/
[^29]: Rightmove plc — Trading update, four months to 31 October 2026 (2026-11-06). https://plc.rightmove.co.uk/content/uploads/2026/11/261106-Trading-update.pdf
[^30]: Scout24 SE — IR News: Financial Results Q3/9M 2026 (2026-11-04). https://www.scout24.com/media/scout24/Investor_Relations/Berichte_und_Praesentationen/2026/261104_Scout24_IR_News_Q39M_2026_EN.pdf
[^31]: The Straits Times — Ohmyhome sells real estate business for US$1 as debt, losses mount (2026-06-26). https://www.straitstimes.com/business/spore-property-portal-ohmyhome-sells-real-estate-business-for-us1-on-mounting-debt-losses
[^32]: Rightmove — Rightmove becomes first UK property portal to launch in ChatGPT (page last updated 2026-03-13). https://www.rightmove.co.uk/press-centre/rightmove-becomes-first-uk-property-portal-to-launch-in-chatgpt/
[^33]: Zillow — When people ask AI about housing, ChatGPT, Gemini and Claude all connect to Zillow (2026-10-21). https://www.zillow.com/news/when-people-ask-ai-about-housing-chatgpt-gemini-and-claude-all-connect-to-zillow/
