---
title: "Mobile app audit (store-based)"
category: design
slug: mobile-app-audit
order: 4
summary: "What PropertyGuru's public iOS and Android apps look like from their store pages: facts, screenshots, release rhythm, privacy labels and trackers. This is not a hands-on test of the installed apps."
tags: [mobile apps, app store, google play, privacy labels, release cadence, screenshots, AgentNet]
countries: [SG, MY, TH, VN]
asOf: 2026-12
updated: 2026-12-01
confidence: medium
---

## In one minute

- PropertyGuru Group publishes ten public iPhone apps and nine Android apps: four consumer apps, three AgentNet agent apps, two iProperty apps and, on iOS only, a staff rewards app. No separate developer or enterprise app was found.[^1]
- On 3 November eight iOS apps carried the same version number, 2026.10.30, released within hours of each other, and the three PropertyGuru-branded consumer apps weighed the same 152.9 MB. By 1 December the three consumer apps carry one version again, 2026.11.25 (released 25 to 26 November, about 161.7 MB), while the agent apps and iProperty stay on 2026.11.11. **Inference:** one codebase with country skins. Batdongsan runs its own track (3.170.0 on 27 November, after 3.169.0 on 19 November and 3.165.0 on 31 October).[^2][^3][^4][^5][^44]
- **New since 3 November:** the 12 November releases of the Singapore, Malaysia and Thailand apps (and, in different words, iProperty Malaysia) say the app has "a new look": a home-screen banner with the latest from PropertyGuru, smoother search results, more accurate search suggestions and new icons. Singapore shipped the same notes again on 23 November, and all three consumer apps repeated them in the 26 November release.[^2][^3][^4][^44]
- Ratings depend on store and country. iOS on 1 December: 3.78 (Singapore), 4.18 (Malaysia), 4.12 (Thailand), 4.04 (Vietnam; 4.06 on 3 November). On Google Play the Singapore app shows 2.70 to viewers in Singapore (2.75 on 3 November) and 3.86 to viewers in the US.[^6][^7][^44][^45]
- Release notes said almost nothing until 12 November. In Singapore 23 of the last 25 notes are the same text; Vietnam and the AgentNet apps repeat one text 25 times. Singapore and Vietnam ship about weekly (median gap 7 days).
- Privacy labels disagree between stores and between sister apps. The agent apps declare the most tracking.
- All of this is store evidence. Screenshots are staged marketing frames and some are years old.

## What this audit is, and is not

The evidence is public: Apple's search and lookup interfaces and App Store pages, Google Play listing and Data safety pages, and Exodus Privacy reports. PropertyGuru's own consumer sites block automated access, so they were not used. I did not install or run any app.

> **Caution:** Anything about speed, crashes, accessibility, error states or real data is outside this evidence. See [voice of the customer](/design/voice-of-customer) for what users report, and [mobile web audit](/design/mobile-web-audit) for the mobile site.

## The app family

| App | Role | First released on iOS | Android package | iOS developer |
|---|---|---|---|---|
| PropertyGuru Singapore | Consumer | Dec 2011 | com.allproperty.android.consumer.sg | PropertyGuru Pte Ltd |
| PropertyGuru Malaysia | Consumer | Aug 2012 | …consumer.my | PropertyGuru Pte Ltd |
| DDproperty Thailand | Consumer | May 2012 | …consumer.th | PropertyGuru Pte Ltd |
| Batdongsan | Consumer and seller | Apr 2014 | vn.com.batdongsan | PropertyGuru Viet Nam JSC |
| AgentNet Singapore, Malaysia | Agent | 2010, 2011 | …agentnet, …agentnet.my | PropertyGuru Pte Ltd |
| DDproperty AgentNet | Agent | Mar 2012 | …agentnet.th | PropertyGuru Pte Ltd |
| iProperty Malaysia | Consumer | Apr 2010 | com.iproperty.android.search | iProperty.com Malaysia Sdn. Bhd. |
| iProperty PRO | Agent | May 2020 | asia.rea.android.apps.malaysia.pro | iProperty.com Malaysia Sdn. Bhd. |
| GuruStars | Staff rewards (iOS only) | Mar 2018 | none | PropertyGuru Pte Ltd |

Five things about this table:

- **iProperty Malaysia is a PropertyGuru group brand, not a rival.** PropertyGuru completed its purchase of REA Group's Malaysia and Thailand businesses (iProperty.com.my, Brickz.my, thinkofliving.com, Prakard.com) on 4 August 2021.[^8] Both iProperty Android listings show a mobile-platform contact mailbox on a propertyguru.com.sg address, the same one the PropertyGuru apps show.[^25][^30]
- **Batdongsan joined the group on 31 October 2018** after a strategic investment that began in 2016.[^9]
- **No "PropertyGuru Agent" app exists in Apple's search results.** AgentNet is the agent product, with a country version each. Developer content ("FastKey Projects") appears inside the Malaysian and Thai AgentNet menus in the store screenshots.
- **iProperty Singapore is not a group app.** Its iOS listing is published by 99 Pte. Ltd. and was last updated in July 2021.[^35]
- **GuruStars** describes points for schemes such as "Guru of the month" and "events in the organization". **Inference:** an internal staff app.[^15]

## Store listing facts (as of 1 December 2026)

On 1 December the iOS version, date, size and rating were re-read for all ten iOS apps, and the version, update date and (for Malaysia, Thailand and Vietnam) rating for the four consumer Android apps. Other Android figures are from 24 November.

### iOS (home storefront of each app)

| App | Version | Updated | Size | Rating (ratings) | In-app purchases |
|---|---|---|---|---|---|
| PropertyGuru Singapore[^2] | 2026.11.25 | 26 Nov 2026 | 161.7 MB | 3.78 (4,256) | No |
| PropertyGuru Malaysia[^3] | 2026.11.25 | 26 Nov 2026 | 161.7 MB | 4.18 (1,251) | No |
| DDproperty Thailand[^4] | 2026.11.25 | 26 Nov 2026 | 161.7 MB | 4.12 (1,455) | No |
| Batdongsan[^5] | 3.170.0 | 27 Nov 2026 | 170.4 MB | 4.04 (1,567) | Yes |
| AgentNet SG[^10] / MY[^11] / TH[^12] | 2026.11.11 | 16 Nov 2026 | 151.9 MB | 2.58 (132) / 2.48 (31) / 3.18 (17) | Yes |
| iProperty Malaysia[^13] | 2026.11.11 | 12 Nov 2026 | 153.2 MB | 4.49 (1,367) | No |
| iProperty PRO[^14] | 2026.11.11 | 16 Nov 2026 | 152.5 MB | 3.79 (14) | Yes |

On 3 November the same table read: version 2026.10.30 on eight apps (released 2 November), 152.9 MB for the three consumer apps, 146.2 MB for AgentNet, 157.3 MB for iProperty Malaysia and 146.8 MB for iProperty PRO; Batdongsan 3.165.0 (31 October, 163.6 MB, 4.06 from 1,547 ratings). Every app in the table grew by 6 to 9 MB between 3 and 24 November, except iProperty Malaysia, which shrank by about 4 MB.[^44]

All require iOS 16.4 or later (GuruStars: iOS 13). Apple's language field says "English" for every app except GuruStars, including Batdongsan, whose listing text is Vietnamese. The language field therefore says little about the real interface languages.

### Android (rating as shown to a viewer in the app's home country)

| App | Version | Installs | Rating (ratings) | Contains ads |
|---|---|---|---|---|
| PropertyGuru Singapore[^6] | 2026.11.25 | 1M+ | 2.70 (6,293) | Yes |
| PropertyGuru Malaysia[^16] | 2026.11.25 | 1M+ | 3.63 (5,992) | Yes |
| DDproperty Thailand[^17] | 2026.11.25 | 500K+ | 4.13 (7,370) | Yes |
| Batdongsan[^18] | 3.170.0 | 100K+ | 3.65 (1,155) | Yes |
| AgentNet SG[^19] / MY[^20] / TH[^21] | 2026.11.11 | 10K+ / 50K+ / 10K+ | 2.83 / 3.04 / 4.36 | Yes |
| iProperty Malaysia[^22] / PRO[^23] | 2026.11.11 | 500K+ / 10K+ | 4.34 (3,599) / 3.76 (139) | Yes / No |

On 3 November every Android app showed version 2026.10.30 (updated 30 October) and ratings of 2.75, 3.66, 4.14, 3.59, 2.83, 3.04, 4.34, 4.33 and 3.76 in the same order. Between 3 and 24 November the Android apps were updated on 11 to 19 November (Singapore 19 November, Batdongsan 19 November, the rest on 11 or 12 November).[^45] By 1 December the Singapore, Malaysia and Thailand apps had been updated again on 25 November (2026.11.25) and Batdongsan on 26 November (3.170.0). Size and minimum Android version were not shown in the pages as served, so they are recorded as not disclosed.

> **Insight:** Google Play shows a different average depending on the viewer's country. The Singapore app is 2.70 with a Singapore view (2.75 on 3 November), 3.86 with a US view, 4.12 with a Malaysian view and about 4.4 with a Thai view, while the headline count is 6,293 (6,292 on 3 November).[^6][^7][^37][^38][^45] A control app (Grab) moved only between 4.76 and 4.86.[^24] **Inference:** Google shows a regional summary, and the Singapore view is the most negative of the four views tested.

## What the stores promise

- **Singapore:** "verified listings", filters by price, location and MRT proximity, new-home alerts, contact by WhatsApp, message or call, and an "App Exclusive" interactive map for schools, amenities and transport.[^2]
- **Malaysia and Thailand:** free-text and current-location search, saved searches, an agent directory, one-click contact, new launches, news and a mortgage calculator.[^3][^4]
- **Vietnam (in Vietnamese):** "smart" filters, five-year price history, a property map, verified listings (address, price, legal status), verified brokers, saved-listing alerts and calling the poster in the app. Sellers get reports on listing performance and a professional-broker badge. The page cites Kantar and VARS Awards for its "number one" claim.[^5]
- **AgentNet:** create and manage listings, respond to enquiries, book a Featured Agent slot (Singapore; the store text still says so, although Singapore discontinued Featured Agent in 2025[^46]), create Promoted Listings (Singapore), cross-list with iProperty PRO (Malaysia) and use Turbo with Ad Credits (Thailand).[^10][^11][^12]

> **Caution:** Store copy is partly stale. The Malaysian description still mentions Google+, "more than 430,000 properties" and a 2006 founding year (the company's own December 2024 release says 2007); the Thai one names the NYSE ticker PGRU. All three AgentNet descriptions say the group serves "Singapore, Malaysia, Indonesia and Thailand" and cite the March 2022 NYSE listing, although the shares were delisted on 13 December 2024.[^3][^4][^10][^36]

## What the official screenshots show

All frames are marketing composites with sample data, not raw captures. I opened every iOS frame and the Android galleries for Singapore, Thailand and Vietnam.

> **Check:** these frames were first reviewed on 3 November, before the 12 November "new look" release, and the consumer sets were opened again on 1 December. They are marketing composites with sample data, so they show what a screen can look like, not how the installed app behaves today.

### Consumer apps

- **Singapore (7 frames).** Red chevron-house logo and a red splash screen. Listing cards carry a photo carousel with a save heart and a hide icon, a "Developer Listing" tag, price with price per square foot, a green verified tick and an agent header with star rating. Search offers MRT-station suggestions (the MRT is Singapore's metro), switches for "Verified Listings" and "Everyone Welcome", and a "What's nearby" strip (saved places, MRT/LRT, bus, school) over a map. The detail page has tabs (including Amenities, Mortgage and Price Insights), an affordability check, a principal-versus-interest bar and a sticky red "Contact Agent" button. Other frames show an estimated home value with range, a "Units sold" table, a Buy/Rent switch with rental chips (Rental type: Entire unit, Room only; No of rooms: Any, Studio, 1 to 5+), and a clustered map with price pins. Google Play lists the same seven frames, and none of the 14 shows a bottom tab bar.[^2]
- **Malaysia (6) and Thailand (5).** Same English captions ("We'll see you home", "Search. Shortlist. Decide.", "New & improved navigation"). A three-tab bottom bar: Home, My Activities, More. Home has a search field and a promotional banner; the Malaysian one adds shortcut tiles ("New", "Mortgages"). The Malaysian frames also show results with chips for saved search, Filter (n), Sort By and Property Type, a map icon, an "All | New Project" switch, a result count, and cards with a photo count, relative age ("17h", "1w", "3mon"), an agent strip and a full-width "Contact Agent" button. The five Thai iOS frames show the splash and home screens; none shows the "All | New Project" switch or a "Contact Agent" button (checked 1 December). The Thai splash reads "DDproperty by PropertyGuru". One Thai card shows a QR code on the photo.[^3][^4]
- **Vietnam (5).** Red background and the same white chevron mark. One frame explains the "Xác thực" (verified) badge with four callouts: correct photos, price within market range, correct address, has title deed or sales contract. Others show a five-year price chart with a min-max band, the claim of 7 million monthly seekers, and an AI-assisted listing form with a "0 uses left until DD/MM/YYYY" counter.[^5]
- **iProperty Malaysia (8).** Blue branding, a Home/Saved/Me bar, recent searches, a median-price snapshot with year-on-year change (June 2023 to May 2024 data), agent profiles with licence numbers, "Send enquiry" and "Call", "Contact developer" with WhatsApp, and sign-in with Apple, Google, Facebook or email.[^13]
- **Android galleries.** Singapore and Vietnam repeat the iOS frames. The DDproperty Android gallery (17 images) still shows a roughly 2016 interface: red toolbars, a hamburger drawer, a Call/SMS/Email footer, listing dates in January 2016, and a Thai listing priced in "SGD".[^17]

### Agent apps

- **AgentNet Singapore and Malaysia (5 each).** Dashboard with ad-credit balance and package expiry, listing rows with performance sparklines and "listing issue to fix" warnings, a Leads inbox with Hot and Unread filters, and Featured Agent slot booking per condo (seven slots, priced in credits; stale, because Singapore discontinued Featured Agent in 2025[^46]). The Singapore menu shows Rewards, Market Insights, "Ratings & Reviews (NEW)" and an item called "Developer Options". Malaysia adds a FastKey Projects card and a struck-through "6 Prime Credits" price.[^10][^11]
- **DDproperty AgentNet (6).** Thai interface with a four-icon top bar, a "Turbo" badge on listings, scheduled renewal and a member level named "Black".[^12]
- **iProperty PRO (5).** Listing tabs (Online, Draft, Offline, Expired) with counts, Readvertise and Upgrade buttons, a four-step creation form, and a performance report dated 8 June to 7 July 2020.[^14]

## Release rhythm and release notes

| App (iOS) | Versions listed | Span | Median gap | Identical notes |
|---|---|---|---|---|
| PropertyGuru Singapore | 25 | 4 May to 23 Nov 2026 | 7 days | 23 of 25 |
| PropertyGuru Malaysia | 25 | 12 Jan to 12 Nov 2026 | 11.5 days | 20 of 25 |
| DDproperty Thailand | 25 | 25 Jul 2025 to 12 Nov 2026 | 14 days | 24 of 25 |
| Batdongsan | 25 | 5 Jun to 19 Nov 2026 | 7 days | 25 of 25 |
| AgentNet SG / MY / TH | 25 each | 2025-26 | 13.5 / 11.5 / 14 days | 25 of 25 each |

Table as of 24 November 2026; on 1 December Singapore, Malaysia and Thailand had each added 2026.11.25 (26 November) and Batdongsan 3.170.0 (27 November), and the figures were not recomputed (on 3 November: Singapore 13 Apr to 2 Nov, 7 days, 24 of 25; Malaysia 11 days, 21 of 25; Thailand 13 days, 25 of 25; Batdongsan 6 days; AgentNet 13 / 9 / 13 days). Apple lists at most the latest 25 versions. The Singapore note said the app has "new features, bug fixes, and improved performance" until 12 November, when the notes first described the "new look". Batdongsan's note on all 25 versions is a "brand new version" launch text carried forward.[^2][^5][^44]

> **Insight:** Until November the notes told users nothing about what changed, yet users blame updates often (see [voice of the customer](/design/voice-of-customer)). The 12 November notes are the first to name changes. **Inference:** the release train is automated and the notes are mostly a template. A weekly cadence with little change log makes regressions look arbitrary.

## Privacy labels

Apple's label lists data "used to track you" (across other companies' apps), data linked to you and data not linked. Google's Data safety lists data shared and data collected, with no linked/unlinked split. The two are not the same test, so compare patterns, not totals.

| App | Apple: used to track | Google: shared |
|---|---|---|
| PropertyGuru Singapore | email, name, user ID, device ID | app activity, search history, other info (analytics)[^25] |
| PropertyGuru Malaysia | email, name | none declared[^26] |
| DDproperty Thailand | email, name | none declared[^27] |
| Batdongsan | device ID, advertising data | approximate location[^28] |
| AgentNet Singapore | location, email, name, phone, search history, IDs, interactions | device IDs for advertising, user IDs, crash logs, interactions[^29] |
| iProperty Malaysia | device ID | app interactions, search history, name, email[^30] |

Four surprises:

- **Sister apps, different answers.** The Malaysian and Thai consumer apps declare tracking of contact data on Apple but "no data shared" on Google, from what looks like one codebase.
- **Agent apps declare the most.** AgentNet Singapore lists five tracking categories on iOS. Google lists device IDs shared for advertising or marketing in all three AgentNet apps.
- **Batdongsan's iOS label looks thin.** It lists no contact data, yet the Android label declares email and phone number collected, and reviewers say sign-up uses a phone number.[^28] **Check:** whether the iOS label is incomplete.
- **All three AgentNet Android labels list only photos and videos as "collected"**, while listing four other data types as "shared". Shared types normally also appear as collected, so this is unusual. **Check.**

## Permissions and trackers

Exodus Privacy scans app packages for known tracker code. It has no report for AgentNet, Batdongsan or any 2026 build.

| Exodus report | Version | Created | Trackers | Permissions |
|---|---|---|---|---|
| Singapore[^32] | 2.160.1 | Nov 2018 | 7 | 29 |
| Singapore[^31] | 22.08.40 | Sep 2022 | 11 | 13 |
| Thailand[^33] | 22.12.30 | Jan 2023 | 11 | 15 |
| Malaysia[^34] | 2024.3.7 | Mar 2024 | 6 | 16 |

The 2022 Singapore and Thailand builds list Adjust, Braze, Facebook Analytics, Login and Share, Google AdMob, Analytics, Crashlytics, Firebase Analytics and Tag Manager, and Segment. The 2024 Malaysian build lists Facebook Analytics, Login and Share, AdMob, Firebase Analytics and Sentry. Permissions include approximate and precise location (foreground only), account access, network state, boot start and, in newer builds, the advertising ID and notifications. The package signer is "Allproperty Media Pte. Ltd."[^31]

> **Caution:** Exodus finds code signatures, not proof of use. The third-party code libraries (SDKs) in the current build are unknown. See [mobile engineering](/engineering/mobile-engineering) and [security and privacy](/engineering/security-privacy-compliance).

## Design assessment, limited to store evidence

**What the evidence supports**

- A coherent brand: the same chevron mark and red appear in Singapore, Malaysia, Thailand and Vietnam. DDproperty carries a "by PropertyGuru" lockup; iProperty stays blue.
- A shared card pattern in Singapore and Malaysia (the Thai frames do not show result cards): carousel, save and hide, price and specifications, age, agent strip, and a Contact Agent button in two places.
- Money tools shown early (affordability, repayment, mortgage tile) and trust cues (verified tick, agent ratings, a four-point verification in Vietnam).
- A map-first search story in Singapore.

**Where store evidence points to risk**

- Two Malaysian consumer apps from one group differ in brand, navigation (My Activities/More against Saved/Me) and visual style.
- Localisation is unclear: all store language fields say English, and the Thai and Malaysian frames are English.
- Stale or staged assets: a 2016-style Thai Android gallery, a 2020 report in iProperty PRO, 2024 package dates, a "Developer Options" menu item and a "DD/MM/YYYY" placeholder.
- Release notes that do not explain changes; privacy labels that disagree.

**What this audit cannot assess:** contrast, touch targets, text scaling, screen-reader support, performance, empty and error states, or whether any screenshot matches the live app. See [accessibility audit](/design/accessibility-audit) and [heuristic evaluation](/design/heuristic-evaluation).

## Key facts

| Fact | Detail |
|---|---|
| Public apps | 10 on iOS, 9 on Android, 3 developer names on iOS[^1] |
| Shared build | 3 Nov: 2026.10.30 on 8 iOS apps and 8 Android apps. 24 Nov: 2026.11.11 on 7 iOS apps and 7 Android apps, with Singapore on 2026.11.19 on both stores. 1 Dec: the three consumer apps on 2026.11.25 on both stores, the other apps still on 2026.11.11[^2][^6][^44][^45] |
| Same size | 3 Nov: 152.9 MB for Singapore, Malaysia, Thailand consumer apps. 1 Dec: 161.7 MB for all three[^2][^3][^4][^44] |
| "New look" notes | First shown on 12 Nov 2026 (Singapore, Malaysia, Thailand); repeated in the 26 Nov release[^44] |
| Release gap (median) | 7 days Singapore, 7 days Vietnam[^2][^5][^44] |
| Android Singapore rating | 2.70 (Singapore view; 2.75 on 3 Nov) against 3.86 (US view)[^6][^7][^45] |
| Trackers in Exodus reports | 11 (Singapore 2022), 6 (Malaysia 2024)[^31][^34] |
| Group ownership | iProperty Malaysia since 4 Aug 2021; Batdongsan since 31 Oct 2018[^8][^9] |

## What most people miss

- **One engine, many skins.** Same version number, same size, same screenshot captions in two countries. **Inference:** a defect or policy shipped once reaches every country.
- **The group runs two Malaysian consumer apps.** On iOS the iProperty app (4.49) outscores the PropertyGuru app (4.18); on Google Play the gap is 4.34 against 3.63.[^3][^13][^16][^22][^45]
- **Store galleries lag the product.** The Thai Android gallery is about ten years old in style, and an agent frame shows a developer menu.
- **The Singapore Android score (2.70 on 24 November; 2.75 on 3 November) is the lowest of any consumer app in the family**, on either store.[^6][^45]
- **Release notes were a template until November.** Weekly releases, one text; the 12 November "new look" notes are the first real change log.[^44]

## Questions this page answers

- How many mobile apps does PropertyGuru have?
- What are AgentNet and iProperty PRO?
- Is iProperty Malaysia part of PropertyGuru?
- How often does PropertyGuru update its apps?
- What are the app's ratings in Singapore, Malaysia, Thailand and Vietnam?
- Why does the Google Play rating change by country?
- What data do the PropertyGuru apps collect or share?
- Which trackers do the apps contain?
- What do the app store screenshots show?
- Has anyone tested the installed apps?

[^1]: Apple — iTunes Lookup API, apps by PropertyGuru Pte Ltd (developer 406066175) and related developers (2026-11-03). https://itunes.apple.com/lookup?id=406066175&entity=software&country=sg
[^2]: Apple — App Store: PropertyGuru Singapore (2026-11-03). https://apps.apple.com/sg/app/propertyguru-singapore/id482524585
[^3]: Apple — App Store: PropertyGuru Malaysia (2026-11-03). https://apps.apple.com/my/app/propertyguru-malaysia/id487538098
[^4]: Apple — App Store: DDproperty Thailand (2026-11-03). https://apps.apple.com/th/app/ddproperty-thailand/id487558434
[^5]: Apple — App Store: Batdongsan: Mua Bán & Cho Thuê (2026-11-03). https://apps.apple.com/vn/app/batdongsan-mua-b%C3%A1n-cho-thu%C3%AA/id866492094
[^6]: Google — Google Play: PropertyGuru Singapore, viewed with gl=sg (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=sg
[^7]: Google — Google Play: PropertyGuru Singapore, viewed with gl=us (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=us
[^8]: PropertyGuru Group — PropertyGuru completes acquisition of iProperty Malaysia and thinkofliving Thailand (2021-08-04). https://www.propertygurugroup.com/newsroom/propertyguru-completes-acquisition-of-iproperty-malaysia-and-thinkofliving-thailand/
[^9]: Báo Đầu tư — PropertyGuru Group mua lại trang rao vặt Batdongsan.com.vn (2018-10-31). https://baodautu.vn/propertyguru-group-mua-lai-trang-rao-vat-batdongsancomvn-d90276.html
[^10]: Apple — App Store: AgentNet Singapore (2026-11-03). https://apps.apple.com/sg/app/agentnet-singapore/id406066172
[^11]: Apple — App Store: AgentNet Malaysia (2026-11-03). https://apps.apple.com/my/app/agentnet-malaysia/id466992110
[^12]: Apple — App Store: DDproperty AgentNet (2026-11-03). https://apps.apple.com/th/app/ddproperty-agentnet/id512477567
[^13]: Apple — App Store: iProperty Malaysia (2026-11-03). https://apps.apple.com/my/app/iproperty-malaysia/id366785142
[^14]: Apple — App Store: iProperty PRO (2026-11-03). https://apps.apple.com/my/app/iproperty-pro/id1501664362
[^15]: Apple — App Store: GuruStars (2026-11-03). https://apps.apple.com/sg/app/gurustars/id1359012834
[^16]: Google — Google Play: PropertyGuru Malaysia, viewed with gl=my (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.my&hl=en&gl=my
[^17]: Google — Google Play: DDproperty Thailand, viewed with gl=th (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.th&hl=en&gl=th
[^18]: Google — Google Play: Batdongsan, viewed with gl=vn (2026-11-03). https://play.google.com/store/apps/details?id=vn.com.batdongsan&hl=en&gl=vn
[^19]: Google — Google Play: AgentNet Singapore, viewed with gl=sg (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.agentnet&hl=en&gl=sg
[^20]: Google — Google Play: AgentNet Malaysia, viewed with gl=my (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.agentnet.my&hl=en&gl=my
[^21]: Google — Google Play: DDproperty AgentNet, viewed with gl=th (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.agentnet.th&hl=en&gl=th
[^22]: Google — Google Play: iProperty Malaysia, viewed with gl=my (2026-11-03). https://play.google.com/store/apps/details?id=com.iproperty.android.search&hl=en&gl=my
[^23]: Google — Google Play: iProperty PRO, viewed with gl=my (2026-11-03). https://play.google.com/store/apps/details?id=asia.rea.android.apps.malaysia.pro&hl=en&gl=my
[^24]: Google — Google Play: Grab, control check of regional rating views, gl=sg, us, th (2026-11-03). https://play.google.com/store/apps/details?id=com.grabtaxi.passenger&hl=en&gl=sg
[^25]: Google — Data safety: PropertyGuru Singapore (2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.sg&hl=en
[^26]: Google — Data safety: PropertyGuru Malaysia (2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.my&hl=en
[^27]: Google — Data safety: DDproperty Thailand (2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.consumer.th&hl=en
[^28]: Google — Data safety: Batdongsan (2026-11-03). https://play.google.com/store/apps/datasafety?id=vn.com.batdongsan&hl=en
[^29]: Google — Data safety: AgentNet Singapore (2026-11-03). https://play.google.com/store/apps/datasafety?id=com.allproperty.android.agentnet&hl=en
[^30]: Google — Data safety: iProperty Malaysia (2026-11-03). https://play.google.com/store/apps/datasafety?id=com.iproperty.android.search&hl=en
[^31]: Exodus Privacy — Report 291942, PropertyGuru v22.08.40 (2022-09-07). https://reports.exodus-privacy.eu.org/en/reports/291942/
[^32]: Exodus Privacy — Report 40870, PropertyGuru Singapore v2.160.1 (2018-11-16). https://reports.exodus-privacy.eu.org/en/reports/40870/
[^33]: Exodus Privacy — Report 324582, DDproperty v22.12.30 (2023-01-14). https://reports.exodus-privacy.eu.org/en/reports/324582/
[^34]: Exodus Privacy — Report 422494, PropertyGuru v2024.3.7 (2024-03-22). https://reports.exodus-privacy.eu.org/en/reports/422494/
[^35]: Apple — iTunes Search API, term "iproperty", Singapore storefront (2026-11-03). https://itunes.apple.com/search?term=iproperty&entity=software&country=sg
[^36]: PropertyGuru Group — EQT Completes Acquisition of PropertyGuru (2024-12-13). https://www.propertygurugroup.com/newsroom/eqt-completes-acquisition-of-propertyguru/
[^37]: Google — Google Play: PropertyGuru Singapore, viewed with gl=my (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=my
[^38]: Google — Google Play: PropertyGuru Singapore, viewed with gl=th (2026-11-03). https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=th
[^44]: Apple — iTunes Search API lookups and App Store version histories for the group's iOS apps, read 2026-11-24 and re-read 2026-12-01 (for example https://itunes.apple.com/lookup?id=482524585&country=sg). https://apps.apple.com/sg/app/id482524585
[^45]: Google — Google Play listings for the group's Android apps, read 2026-11-24 (Singapore view); consumer apps re-read 2026-12-01. https://play.google.com/store/apps/details?id=com.allproperty.android.consumer.sg&hl=en&gl=sg
[^46]: Internet Archive — PropertyGuru Singapore agent help centre, "Discontinuation of Featured Agent" (snapshot 14 Oct 2025). https://web.archive.org/web/20251014172125id_/https://www.agentofferings.propertyguru.com.sg/help-centre/agent-packages/understand-your-package-entitlements/discontinuation-of-featured-agent/
