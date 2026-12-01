---
title: "PropertyGuru's mobile engineering: apps, SDKs, releases and deep links"
category: engineering
slug: mobile-engineering
order: 6
summary: "What public store data, app-link files and tracker reports show about PropertyGuru's apps: one release train across group and iProperty apps, a separate Vietnam app, SDK history, deep links and privacy labels."
tags: [mobile, ios, android, sdk, deep-linking, release-cadence, privacy-labels]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: high
---

## In one minute

- On 3 November eight group iOS apps (three consumer apps, three agent apps, iProperty Malaysia and iProperty PRO) all carried the same version, 2026.10.30, released on 2 November 2026 within 1 hour 48 minutes.[^1][^2][^3][^4] By 24 November the batch had split in time: seven apps were on 2026.11.11 (consumer apps on 12 November, agent apps on 16 November) and the Singapore app was on 2026.11.19 (23 November).[^40] By 1 December the three consumer apps were on 2026.11.25 (26 November; 25 November on Google Play) while the agent apps and iProperty stayed on 2026.11.11.[^40][^42]
- On 3 November the three country consumer apps differed in size by exactly 4,096 bytes each. That pointed to one code base with small per-market settings (my inference).[^1][^2][^3] On the shared 2026.11.11 build the Malaysia and Thailand apps differ by 8,192 bytes, the same two-block pattern.[^40]
- Version names are build dates. Five archived App Store pages from December 2023 to January 2026 each showed a version only 1 to 8 days old, which suggests a new build every one to two weeks (rough estimate).[^14][^21][^22][^23][^24]
- Vietnam's Batdongsan app is separate: version 3.169.0 on 24 November and 3.170.0 on 27 November (3.165.0 on 3 November; five releases in 27 days), its own seller name and different privacy labels.[^5][^15][^40]
- Public tracker reports show 11 tracker signatures in 2022–23 builds and 6 in a March 2024 build.[^17][^18][^19] The framework is no longer a guess: a company job ad of 12 November 2026 lists "App: React Native" and says the Consumer team ships to web and app every week.[^43]
- Privacy declarations differ by country even though the apps share code. Singapore's Google Play entry declares data sharing for analytics; Malaysia's and Thailand's say no data is shared.[^10][^11][^12]

## The app family

Data from Apple's public lookup API and Google Play. The table shows 24 November 2026 values. On 1 December the Singapore, Malaysia and Thailand apps were on 2026.11.25 (released 26 November, 161.7 MB) and Batdongsan on 3.170.0 (27 November, 170.4 MB); the other apps were unchanged. The 3 November values (all 2026.10.30, released 2 November) are in the text.[^40][^41]

| App | Role | Version | Reached App Store (UTC) | iOS size | iOS rating (count) | Seller name |
|---|---|---|---|---|---|---|
| PropertyGuru Singapore | Consumer | 2026.11.19 | 23 Nov, 02:27 | 161.30 MB | 3.79 (4,253) | PropertyGuru Pte Ltd |
| PropertyGuru Malaysia | Consumer | 2026.11.11 | 12 Nov, 03:11 | 161.74 MB | 4.18 (1,251) | PropertyGuru Pte Ltd |
| DDproperty Thailand | Consumer | 2026.11.11 | 12 Nov, 03:11 | 161.75 MB | 4.12 (1,455) | PropertyGuru Pte Ltd |
| iProperty Malaysia | Consumer | 2026.11.11 | 12 Nov, 02:58 | 153.15 MB | 4.49 (1,364) | iProperty.com Malaysia Sdn. Bhd. |
| AgentNet SG, MY and TH | Agent | 2026.11.11 | 16 Nov, 07:42–07:43 | 151.9 MB | 2.56 / 2.48 / 3.18 | PropertyGuru Pte Ltd |
| iProperty PRO | Agent | 2026.11.11 | 16 Nov, 07:45 | 152.45 MB | 3.79 (14) | iProperty.com Malaysia Sdn. Bhd. |
| Batdongsan | Consumer (VN) | 3.169.0 | 19 Nov, 23:37 | 170.83 MB | 4.05 (1,565) | PropertyGuru Viet Nam JSC |

> **Insight:** iProperty Malaysia is a PropertyGuru group brand, bought from REA Group in August 2021. It keeps its own store listings under its older company name, but its apps now ship on the same version and date as the group's apps.[^20][^4] With the 12 November release its iOS app shrank from 157.34 MB to 153.15 MB, while the PropertyGuru and DDproperty apps grew by about 9 MB and the agent apps by about 6 MB.[^40]

Android (Google Play, 24 November 2026): Singapore 2.7 stars (6.29K reviews, 1M+ downloads, version 2026.11.19, updated 19 November); Malaysia 3.6 stars (5.99K, 1M+, 2026.11.11, updated 11 November); Thailand 4.1 stars (7.37K, 500K+, 2026.11.11); iProperty Malaysia 4.3 stars (3.6K, 500K+, 2026.11.11). On 3 November the four showed 2.7, 3.7, 4.1 and 4.3 stars, version 2026.10.30 and an update date of 30 October 2026. Play averages move with the viewer's country and over time, so a 0.05 shift is not a firm change.[^6][^7][^8][^9][^42]

## One release train, probably one code base

- **Facts.** On 3 November the same date-based version appeared on eight iOS apps. The three consumer apps were 152,890,368, 152,894,464 and 152,898,560 bytes. The agent apps in Malaysia and Thailand were identical in size (146,245,632 bytes) and Singapore's was 4,096 bytes larger. Android package names follow one pattern per market.[^1][^2][^3][^6] On 24 November the Malaysia and Thailand consumer apps (2026.11.11) were 161,738,752 and 161,746,944 bytes, and the AgentNet apps in Malaysia and Thailand were again identical (151,890,944 bytes) with Singapore's 4,096 bytes larger.[^40]
- **Order of release.** On 2 November the agent apps reached the store about 1 hour 43 minutes before the consumer apps and the Android pages showed the same "updated" date.[^1][^2][^3][^6] The 2026.11.11 build went out in two steps: iProperty and the consumer apps on 12 November, then AgentNet and iProperty PRO on 16 November. The matching Android updates are dated 11 and 12 November, a day or more earlier.[^40][^42]
- **Inference.** Each family (consumer, agent) is built from one code base, with a per-market configuration, and released by one automated process. iProperty joined that process at the release level while keeping separate store pages.
- **Version names over time.** 2.160.1 (2018)[^16], 22.08.40 (2022)[^17] and 22.12.30 (late 2022)[^18], then calendar versions: 2023.12.12 in December 2023[^14] and 2024.3.7 in March 2024[^19]. Vietnam uses ordinary numbering (3.165.0 on 3 November, 3.169.0 on 24 November).[^5][^40]

| Archive date | Newest version listed | Days between version date and archive |
|---|---|---|
| 14 Dec 2023 | 2023.12.12 | 2[^14] |
| 19 Jul 2024 | 2024.7.16 | 3[^21] |
| 16 Jan 2025 | 2025.1.8 | 8[^22] |
| 25 Jul 2025 | 2025.7.24 | 1[^23] |
| 28 Jan 2026 | 2026.1.20 | 8[^24] |

> **Estimate:** the average gap is 4.4 days, which implies about one build every 9 days if builds are evenly spaced. Five samples is a small base, so read this as "weekly to fortnightly", not a precise figure. In January 2026 and November 2026 the store release came three days after the version date. The Singapore app's four releases from 26 October to 23 November are 7, 10 and 11 days apart.[^40] A company job ad says the Consumer team releases to web and app every week.[^43]

## Native or cross-platform?

> **Insight:** a company job ad for an Engineering Manager in the Consumer tribe (posted 12 November 2026) lists "App: React Native" and "Web: TypeScript, React and Next.js in a shared monorepo". That is the company's own statement of the app framework, and the clues below fit it.[^43]

Earlier clues, all indirect:

- **Older native and hybrid code.** The public GitHub organisation holds forks of an iOS chat-UI kit (2017), an iOS test tool (2014) and a Cordova file-transfer plugin (2021), and a Swift debug tool (2018).[^25]
- **A 2024 React Native fork.** A fork of a React Native Braintree payment component was created in January 2024 and later archived.[^25]
- **A rebuild-like change.** Public tracker reports for 2022–23 builds show 11 tracker signatures; the March 2024 Malaysian build shows 6, without Braze, Segment, Adjust, Crashlytics or Tag Manager.[^17][^18][^19]

> **Inference:** a version-name change in 2023, a smaller SDK set in March 2024 and a React Native payments fork fit an app rebuilt on a cross-platform framework. The November 2026 job ad confirms React Native for the current app. When the rebuild happened, and whether every market's app and the Batdongsan app share it, is not disclosed. The 20-F only says the company invested in platforms "for both web and native applications".[^26][^43]

## SDKs and trackers

Exodus Privacy publishes static scans of Google Play builds. They list code signatures, which is not proof an SDK was active.

| Build | Report date | Trackers found |
|---|---|---|
| Singapore 2.160.1 | Nov 2018 | 7: Adjust, AdMob, Google Analytics, Crashlytics, Firebase Analytics, Tag Manager, OneSignal[^16] |
| Singapore 22.08.40 | Sep 2022 | 11: adds Braze, Segment, Facebook Analytics, Login and Share; drops OneSignal[^17] |
| Thailand 22.12.30 | Jan 2023 | Same 11 as Singapore[^18] |
| Malaysia 2024.3.7 | Mar 2024 | 6: Facebook Analytics, Login and Share, AdMob, Firebase Analytics, Sentry[^19] |

- **Attribution.** Older builds carried Adjust. By 2026 the websites use onelink.me install links in Singapore, Malaysia, Thailand and Vietnam, and the Malaysian settings name AppsFlyer as the provider, so the attribution partner appears to have changed. Whether the 2026 apps embed an AppsFlyer SDK is not disclosed.[^27][^28][^38][^39]
- **Permissions (Malaysia, 2024).** 16, including approximate and precise location while the app is open, notifications and the advertising ID.[^19]
- **Signing.** Android builds in the reports were signed under the older company name "Allproperty Media Pte. Ltd.", a trace of the group's history.[^17]
- **Newest data.** The latest Exodus report I found for these packages is from March 2024, so the current SDK list is not public.

## Privacy declarations by country

| Item | Singapore | Malaysia | Thailand | Vietnam |
|---|---|---|---|---|
| Apple: data used to track you | Contact info; identifiers | Contact info | Contact info | Identifiers; usage data |
| Apple: data linked to you | Location, contact info, search history, identifiers, usage data | Same | Same | Identifiers |
| Apple: not linked | Diagnostics | Diagnostics | Diagnostics | Usage data |
| Google Play: shared with others | App activity and other info, for analytics | No data shared | No data shared | Not checked |
| Google Play: collected | Personal info, location (approximate and precise), app activity, device IDs, crash logs | Similar | Similar | Not checked |

Sources: Apple labels[^29][^30][^31][^15]; Google Play Data safety[^10][^11][^12].

> **Caution:** Google excludes transfers to service providers acting for the developer from "sharing", so the Malaysia and Thailand entries are not necessarily wrong. They do show one code base declared differently by country. See [security, privacy and compliance](/engineering/security-privacy-compliance).

## Deep links and app links

Apple and Google must be able to read these association files, so they load for scripts even where the sites challenge bots.[^32][^33]

- **Consumer apps open** listings, sale and rent searches, new-launch pages, enquiries, "guru-picks" (the GuruPicks feed), "home-sellers" and "my-home" pages in Singapore, and Thai-language paths in Thailand.[^32][^34][^35]
- **Agent apps open** lead management, agent feedback, listing management, market watch, mortgage and notifications.[^32][^34]
- **Structure.** Four distinct Apple team IDs appear across the files, and each Android package also lists an "internal" test build.[^32][^33][^36][^37]
- **Small slip.** One Singapore path pattern contains a typographic quote mark, so it likely cannot match the plain URL.[^32]
- **Custom schemes and banners.** Page settings define app schemes for Singapore, Malaysia and Thailand and use install links with different tags for the mobile-web install button and the desktop QR code. The iProperty Malaysia homepage points its app banners at the PropertyGuru Malaysia app while still linking its own older Android app.[^27][^38][^39][^13]

## Mobile web versus app

- The 20-F says about 71% of traffic came from mobile in July–December 2023, and that mobile web and apps are the main drivers of engagement.[^26]
- Mobile web appears to use the same Next.js site as desktop (no separate mobile site host appears in the page source). The apps are separate products with their own code, ad SDKs and release train. (Inference)[^27]
- The sites push installs with a header button, smart banners and a desktop QR code, each tagged for attribution.[^27][^28]
- **Store signals.** On 24 November group consumer binaries were about 161 to 162 MB (153 MB for iProperty Malaysia), agent apps about 152 MB and Vietnam's 171 MB (3 November: 153, 146 and 164 MB). All require iOS 16.4 or later. Singapore's Android rating (2.7) is well below its iOS rating (3.79).[^1][^5][^6][^40]

## Key facts

| Fact | Detail |
|---|---|
| Shared release | 3 Nov: eight iOS apps on 2026.10.30 (2 Nov 2026, 06:14–08:02 UTC)[^1][^2][^3][^4]. 24 Nov: seven on 2026.11.11 (12 and 16 Nov) and Singapore on 2026.11.19 (23 Nov)[^40] |
| Size match | 3 Nov: consumer apps differ by 4,096 bytes each[^1][^2][^3]. 24 Nov: Malaysia and Thailand differ by 8,192 bytes[^40] |
| App framework | React Native (company job ad, 12 Nov 2026)[^43] |
| Vietnam | Separate app, version 3.169.0 (3.165.0 on 3 Nov), own labels[^5][^15][^40] |
| Tracker history | 7 (2018), 11 (2022–23), 6 (2024) signatures[^16][^17][^18][^19] |
| Downloads | Google Play: 1M+ (SG, MY), 500K+ (TH, iProperty MY)[^6][^7][^8][^9] |

## What most people miss

- **One batch, then two speeds.** On 2 November consumer, agent and iProperty apps shipped as one batch and the country apps were near-identical binaries.[^1][^2][^3][^4] By 24 November the consumer apps had a "new look" release on 12 November, the agent apps followed four days later, and Singapore shipped again on 23 November.[^40]
- **iProperty keeps its identity but not its schedule.** Its seller name and store pages are legacy, yet its version and release date match the group's.[^4][^9]
- **Same code, different privacy answers.** Singapore declares data sharing on Google Play; Malaysia and Thailand do not.[^10][^11][^12]
- **Public files map the product.** App-link files list agent features and test builds without anyone publishing a roadmap.[^32][^33]
- **Vietnam is a separate mobile estate.** Its own version line, store category (Business) and privacy labels mark a distinct team.[^5][^15]
- **Android in Singapore lags.** Its Play rating trails the iOS rating by about 1.1 stars (2.7 versus 3.79), against about 0.6 in Malaysia (3.6 versus 4.18) and none in Thailand (4.1 versus 4.12).[^6][^7][^8][^1][^2][^3][^42]

## Questions this page answers

- What mobile apps does PropertyGuru have?
- Are PropertyGuru's apps native or React Native?
- How often does PropertyGuru release app updates?
- Does PropertyGuru's app use trackers or SDKs?
- Is the Batdongsan app the same as the PropertyGuru app?
- What privacy labels do PropertyGuru's apps show?
- Does iProperty have a separate app from PropertyGuru?
- How do PropertyGuru's websites link into the app?
- How popular are PropertyGuru's apps?

See also [mobile app audit](/design/mobile-app-audit), [mobile web audit](/design/mobile-web-audit) and [tech stack](/engineering/tech-stack).

[^1]: Apple — iTunes Search API lookup, Singapore storefront: PropertyGuru Singapore and AgentNet Singapore (2026-11-03). https://itunes.apple.com/lookup?id=482524585,406066172&country=sg
[^2]: Apple — iTunes Search API lookup, Malaysia storefront: PropertyGuru Malaysia, AgentNet Malaysia, iProperty Malaysia, iProperty PRO (2026-11-03). https://itunes.apple.com/lookup?id=487538098,466992110,366785142,1501664362&country=my
[^3]: Apple — iTunes Search API lookup, Thailand storefront: DDproperty Thailand and DDproperty AgentNet (2026-11-03). https://itunes.apple.com/lookup?id=487558434,512477567&country=th
[^4]: Apple — iTunes Search API lookup, Malaysia storefront, iProperty Malaysia app (2026-11-03). https://itunes.apple.com/lookup?id=366785142&country=my
[^5]: Apple — iTunes Search API lookup, Vietnam storefront: Batdongsan (2026-11-03). https://itunes.apple.com/lookup?id=866492094&country=vn
[^6]: Google Play — PropertyGuru Singapore listing (read 2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg
[^7]: Google Play — PropertyGuru Malaysia listing (read 2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.my
[^8]: Google Play — DDproperty Thailand listing (read 2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.th
[^9]: Google Play — iProperty Malaysia listing (read 2026-11-03). https://play.google.com/store/apps/details?id=com.iproperty.android.search
[^10]: Google Play — Data safety, PropertyGuru Singapore (read 2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.sg
[^11]: Google Play — Data safety, PropertyGuru Malaysia (read 2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.my
[^12]: Google Play — Data safety, DDproperty Thailand (read 2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.th
[^13]: Internet Archive — Archived homepage of iproperty.com.my (captured 2026-10-10). https://web.archive.org/web/20261010044128/https://www.iproperty.com.my/
[^14]: Internet Archive — App Store page, PropertyGuru Singapore (captured 2023-12-14). https://web.archive.org/web/20231214190010/https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^15]: Apple — App Store page for the Batdongsan app, privacy labels (read 2026-11-03). https://apps.apple.com/vn/app/batdongsan-mua-b%C3%A1n-cho-thu%C3%AA/id866492094
[^16]: Exodus Privacy — Report for com.allproperty.android.consumer.sg, version 2.160.1 (created 2018-11-16). https://reports.exodus-privacy.eu.org/en/reports/40870/
[^17]: Exodus Privacy — Report for com.allproperty.android.consumer.sg, version 22.08.40 (created 2022-09-07). https://reports.exodus-privacy.eu.org/en/reports/291942/
[^18]: Exodus Privacy — Report for com.allproperty.android.consumer.th, version 22.12.30 (created 2023-01-14). https://reports.exodus-privacy.eu.org/en/reports/324582/
[^19]: Exodus Privacy — Report for com.allproperty.android.consumer.my, version 2024.3.7 (created 2024-03-22). https://reports.exodus-privacy.eu.org/en/reports/422494/
[^20]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (press release, 2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^21]: Internet Archive — App Store page, PropertyGuru Singapore (captured 2024-07-19). https://web.archive.org/web/20240719124656/https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^22]: Internet Archive — App Store page, PropertyGuru Singapore (captured 2025-01-16). https://web.archive.org/web/20250116025127/https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^23]: Internet Archive — App Store page, PropertyGuru Singapore (captured 2025-07-25). https://web.archive.org/web/20250725114348/https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^24]: Internet Archive — App Store page, PropertyGuru Singapore (captured 2026-01-28). https://web.archive.org/web/20260128102728/https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^25]: GitHub — PropertyGuru Ltd. organisation, public repositories via API (read 2026-11-03). https://api.github.com/orgs/propertyguru/repos?per_page=100
[^26]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Item 4 (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^27]: Internet Archive — Archived homepage of propertyguru.com.my (captured 2026-09-14). https://web.archive.org/web/20260914050522/https://www.propertyguru.com.my/
[^28]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^29]: Apple — App Store page for PropertyGuru Singapore, privacy labels (read 2026-11-03). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^30]: Apple — App Store page for PropertyGuru Malaysia, privacy labels (read 2026-11-03). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^31]: Apple — App Store page for DDproperty Thailand, privacy labels (read 2026-11-03). https://apps.apple.com/th/app/ddproperty-thailand/id487558434
[^32]: PropertyGuru Singapore — apple-app-site-association file (read 2026-11-03). https://www.propertyguru.com.sg/.well-known/apple-app-site-association
[^33]: PropertyGuru Singapore — assetlinks.json (read 2026-11-03). https://www.propertyguru.com.sg/.well-known/assetlinks.json
[^34]: PropertyGuru Malaysia — apple-app-site-association file (read 2026-11-03). https://www.propertyguru.com.my/.well-known/apple-app-site-association
[^35]: DDproperty — apple-app-site-association file (read 2026-11-03). https://www.ddproperty.com/.well-known/apple-app-site-association
[^36]: PropertyGuru Malaysia — assetlinks.json (read 2026-11-03). https://www.propertyguru.com.my/.well-known/assetlinks.json
[^37]: DDproperty — assetlinks.json (read 2026-11-03). https://www.ddproperty.com/.well-known/assetlinks.json
[^38]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2026-10-22). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^39]: Internet Archive — Archived homepage of ddproperty.com (captured 2026-10-24). https://web.archive.org/web/20261024011035/https://www.ddproperty.com/
[^40]: Apple — iTunes Search API lookups and App Store version histories for the ten group iOS apps (for example https://itunes.apple.com/lookup?id=482524585&country=sg), read 2026-11-24. https://apps.apple.com/sg/app/id482524585
[^41]: Apple — iTunes Search API lookup, Malaysia and Thailand storefronts (2026-11-24). https://itunes.apple.com/lookup?id=487538098&country=my and https://itunes.apple.com/lookup?id=487558434&country=th
[^42]: Google Play — PropertyGuru group listings: Singapore, Malaysia, Thailand, iProperty Malaysia and Batdongsan (read 2026-11-24). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=sg
[^43]: PropertyGuru Group — Engineering Manager (Consumer tribe), Bengaluru, Workday posting JR100973, posted 2026-11-12 (read 2026-11-24). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/job/Bengaluru/Engineering-Manager_JR100973
