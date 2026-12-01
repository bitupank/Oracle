---
title: "Security, privacy and compliance at PropertyGuru: what is verifiable"
category: engineering
slug: security-privacy-compliance
order: 5
summary: "What PropertyGuru's filings, privacy policy, consent screens, DNS and job ads show about security and privacy, which certifications could not be verified, and what regulators and media have (not) reported."
tags: [security, privacy, pdpa, iso27001, cookies, third-parties, incidents]
countries: [SG, MY, TH, VN]
asOf: 2026-11
confidence: medium
---

## In one minute

- The FY2023 annual report (Item 16K, March 2024) says the security programme follows the NIST Cybersecurity Framework, the company was certified to ISO/IEC 27001:2013, and no material cyber incident had been identified.[^1]
- The 2025 Sustainability Report (June 2026) does not mention ISO 27001. It says the company is moving "from certification-driven compliance" to a risk-based Common Control Framework.[^2] I could not find a public certificate, so current ISO status is **not verified**.[^3]
- Singapore and Malaysia share one group privacy-policy template, last updated 1 December 2025. It names few vendors and gives no retention periods.[^4][^5] The Singapore site configuration lists 11 advertising and analytics vendors.[^8]
- Consent screens differ: Singapore uses "continue browsing means you consent" with an Accept button; Vietnam added a Decline/Agree popup tied to its new data-protection law.[^8][^9]
- I found no regulator decision naming PropertyGuru, no confirmed breach, no `security.txt` file and no bug-bounty programme. One unverified dark-web claim from April 2026 exists.[^14][^15][^12]

> **Caution:** this page describes public evidence as of November 2026. It is not legal advice. Absence of evidence is not proof of absence.

## What the 20-F says (Item 16K)

The FY2023 Form 20-F is the only formal cybersecurity disclosure.[^1]

- **Framework.** The programme is designed and assessed against the NIST Cybersecurity Framework, which the company says is a guide and does not mean it meets any particular standard. It also says it was certified under ISO/IEC 27001:2013.
- **Controls.** A security team covers risk assessment, security controls, incident response, product and infrastructure security, governance and business continuity, and data protection. It also names outside testers, staff training, an incident response plan and a third-party risk process.
- **Governance.** The board's audit and risk committee oversees cyber risk and hears reports at least quarterly. The Chief Technology Officer and a Group Head of Security brief the board.
- **Incidents.** No known threat or prior incident had materially affected, or was likely to affect, the business.
- **Risk factors.** The company relies on third-party cloud and co-located data centres, and names fines, licence suspension and costs if data-protection laws (Singapore, Malaysia, Thailand, India, Vietnam) are breached.

## What changed by 2025–26

- A monthly Security, Privacy and Risk Committee brings together security, privacy, legal, risk, engineering, technology and product staff.[^2]
- A planned Common Control Framework will draw on three US NIST frameworks (cybersecurity, privacy, risk management).[^2]
- A security architecture framework for self-built software is being introduced, with secure-by-design practices from 2026.[^2]
- Every October the company runs an InfoSec Week with capture-the-flag challenges. Security training is mandatory each year and now covers AI. Role-based data-protection training is planned for 2026.[^2]
- A Bengaluru "Lead AppSec Engineer" job ad (September 2026) lists threat modelling, code and container scanning, supply-chain controls, mobile testing and "AI red teaming" of language-model and agent features, including data leaks through vector stores.[^16]

> **Check:** whether ISO 27001 is still held. Certificates to the 2013 edition had to be moved to the 2022 edition by 31 October 2025.[^3] Neither the 2025 report nor any registry I could reach confirms a 2022-edition certificate. No SOC 2 report is mentioned in any source I read.

## The privacy policy, in plain words

The Singapore policy (last updated 1 December 2025) covers "PropertyGuru Group Limited and our related companies" and all sites and apps. The Malaysian page carries the same text and date, in English and Bahasa Malaysia.[^4][^5] Each country also has its own policy link and operating entity.[^7]

| Topic | What the policy says |
|---|---|
| Data collected | Name, contact details, payment or financial details, property interests; account sign-ups, including through Facebook, LinkedIn, Google or Apple; enquiries to agents; surveys, loan requests, rental background-check applications; job applications |
| Collected automatically | Cookies, pixels, IP address, browser, device identifiers and browsing behaviour; device location if enabled, used for "location-based information and advertising" |
| Vendors named | Google Analytics (as an example processor); social and sign-in providers; advertising networks and business partners, with opt-out links to two US industry sites |
| Sharing | With affiliates, service providers and professional advisers; with the agent or developer you enquire about; in a business sale. Not to third parties for direct marketing without express consent |
| Retention | Kept "only so long as" needed, then destroyed, deleted or anonymised. No periods are given |
| Transfers | May be stored and processed in any country where the group or its providers operate; use of the service counts as consent |
| Your rights | Withdraw consent through account settings or customer service; access, correction and deletion requests go to a Data Protection Officer mailbox |
| Security promise | "Reasonable technical and organisational precautions"; no guarantee of security |

> **Not disclosed:** retention periods, a full vendor list, and where each processor stores data. The policy also still refers to Google+ and to US ad-industry opt-outs, which suggests older text was carried forward.[^4]

### What the Acceptable Use Policy adds

The Singapore Acceptable Use Policy (updated 17 July 2025) bans automation software designed to "access, crawl or collect" from the service, reverse engineering and unreasonable load on the infrastructure. I found no safe-harbour wording for good-faith security researchers.[^6] That matches the bot protection in front of the live sites.

## Cookie and consent behaviour as documented

- **Singapore.** The site configuration holds a banner that says continuing to browse means consenting to the updated privacy policy, with a single "Accept" button. A date value in the banner settings converts to 23 January 2024, which I read as the version date of the banner text, so it predates the December 2025 policy update.[^8]
- **Enquiry consent.** A separate "contact consent" setting for the find-agent flow is on, with a 60-day re-prompt, and account menus link to "Enquiry Preferences".[^8]
- **Vietnam.** A 2026 pop-up says the privacy policy was updated under Vietnam's personal-data-protection law, including cookies, and offers "Decline" and "Agree" buttons.[^9] See [Vietnam data, tax and online rules](/regulations/vietnam-data-tax-and-online-rules).
- **EU visitors.** Customer-service pages contain an alert saying that "To comply with GDPR we will not store any personally identifiable information from you", and that sign-in and sign-up are disabled. I could not tell who sees it; visitors in GDPR regions is my inference.[^4]

## Third parties that receive data (as configured)

| Recipient | What is observed | Where |
|---|---|---|
| Braze | Web messaging SDK pointed at Braze's US-03 cluster | Singapore homepage; other group homepages carry the same setting (see [tech stack](/engineering/tech-stack))[^8][^10] |
| PostHog | Events sent to PostHog's US cloud | Vietnam[^9] |
| Datadog | Browser logs sent to the US1 site | Vietnam[^9] |
| Ad and measurement tags | Google, Meta, TikTok, LinkedIn, Yahoo, Outbrain, Taboola, Comscore, Hotjar, Microsoft Clarity | SG and MY most; TH fewer[^8] |
| Live-chat vendor | Page code copies a signed-in user's name, phone number and email into the chat widget's form | Vietnam[^9] |

> **Inference:** the chat hand-off is probably there so agents can see who is chatting. It still means a third-party vendor receives contact details. Whether these transfers meet each country's rules is a legal question I have not assessed; see [cross-border data protection compared](/regulations/cross-border-data-protection-compared).

## Email, DNS and web hardening (public records)

| Control | Observed (November 2026) |
|---|---|
| DMARC (email spoofing policy) | "Quarantine" at 100% on propertyguru.com, .com.sg, .com.my, ddproperty.com and batdongsan.com.vn; monitoring-only on the group site[^11] |
| SPF (approved senders) | Soft-fail on propertyguru.com and .com.sg; hard-fail on the others[^11] |
| CAA and DNSSEC | None published on any of the six domains[^11] |
| Group-site headers | HTTPS enforced with preload, a content-security policy, and referrer and permissions policies[^12] |
| `security.txt` | Group site returns "not found"; consumer sites return a bot-check page[^12] |
| Test and staging names | About 39% of certificate-log names look non-production (my keyword estimate)[^13] |
| Security vendors in DNS | KnowBe4 (training), Zscaler (secure access), 1Password; Detectify (web scanning) on the Vietnam domain[^17][^18] |

## Regulators and incidents

- **PDPC (Singapore).** No decision naming PropertyGuru appears among the 377 PDPC enforcement decisions in a third-party index. The index may be incomplete, so check the PDPC site.[^14]
- **Malaysia, Thailand, Vietnam.** I found no published regulator action.
- **Media.** On 30 April 2026 a dark-web seller claimed 10 million Singapore records (names, phone numbers, sex), pointing to the Singapore site as the source. TorWire reported it as unverified and said it could be old or compiled data; a second outlet's search excerpt said the same, but I did not open it. I found no confirmation from PropertyGuru or any regulator.[^15]
- **Company statement.** The FY2023 report says no material incident had been identified.[^1]

## Key facts

| Fact | Detail |
|---|---|
| Security framework | NIST CSF as a guide; ISO/IEC 27001:2013 certified (per FY2023 20-F)[^1] |
| Governance | Board audit and risk committee, quarterly reports; monthly management committee from 2025[^1][^2] |
| Privacy policy | Group template, last updated 1 Dec 2025 (SG and MY)[^4][^5] |
| Consent | SG: implied by browsing; VN 2026: decline or agree[^8][^9] |
| Email security | DMARC quarantine at 100% on marketplace domains[^11] |
| Vulnerability reporting | No `security.txt` or bug bounty found[^12] |

## What most people miss

- **ISO 27001 faded from the story.** The 2024 filing claims it; the 2025 report omits it and moves to a framework approach. The 2013 edition expired in October 2025, and I could not confirm a 2022 certificate.[^1][^2][^3]
- **The privacy page runs trackers.** The Singapore privacy-policy page (May 2026 capture) loads tag-manager, Google Analytics, Hotjar, LinkedIn, ad-server, Comscore, error-tracking, Segment and Braze scripts, from an older non-Next.js template.[^4]
- **The policy is generic; the configuration is specific.** The policy names Google Analytics and social logins, while the Singapore settings list 11 vendors. App-store declarations differ by country (see [mobile engineering](/engineering/mobile-engineering)).[^4][^8]
- **Vietnam is ahead on consent design.** A Decline/Agree pop-up appeared there in 2026 while Singapore still shows an accept-only notice from January 2024.[^8][^9]
- **Customer contact details reach a chat vendor.** The Vietnam page code passes name, phone and email to a third-party chat widget.[^9]
- **There is no outside door.** The Acceptable Use Policy bans reverse engineering, no disclosure channel was found, and the company is hiring a lead application-security engineer for AI red teaming.[^6][^12][^16]

## Questions this page answers

- Is PropertyGuru ISO 27001 certified?
- Has PropertyGuru had a data breach?
- What does PropertyGuru's privacy policy say about my data?
- Does PropertyGuru share my data with advertisers?
- Does PropertyGuru have a bug bounty or security.txt?
- Has the PDPC fined PropertyGuru?
- How does PropertyGuru ask for cookie consent?
- Where is PropertyGuru user data processed?
- What did PropertyGuru say about cybersecurity in its annual report?

See also [Singapore data protection and online rules](/regulations/singapore-data-protection-and-online-rules), [trust, quality and fraud](/operations/trust-quality-and-fraud) and [tech stack](/engineering/tech-stack).

[^1]: PropertyGuru Group Ltd (SEC) — Form 20-F for fiscal 2023, Items 3, 6 and 16K (filed 2024-03-22; read via the Wayback Machine copy of 2024-03-28). https://www.sec.gov/Archives/edgar/data/1873331/000095017024035071/pgru-20231231.htm
[^2]: PropertyGuru Group — Sustainability Report 2025, Responsible Business section (published 2026-06). https://www.propertygurugroup.com/wp-content/uploads/2026/06/PropertyGuru-2025-Sustainability-Report.pdf
[^3]: TÜV SÜD — Transition from ISO/IEC 27001:2013 to 27001:2022, update your certification by October 2025 (2025-05-08). https://www.tuvsud.com/en-gb/resource-centre/blogs/uk/auditing-and-systems-certification-blog/iso-27001-2013-2022-certification-transition
[^4]: PropertyGuru Singapore — Privacy Policy, last updated 2025-12-01 (archived 2026-05-04). https://web.archive.org/web/20260504095531/https://www.propertyguru.com.sg/customer-service/privacy
[^5]: PropertyGuru Malaysia — Privacy Policy, last updated 2025-12-01 (archived 2026-05-10). https://web.archive.org/web/20260510074244/https://www.propertyguru.com.my/privacy
[^6]: PropertyGuru Singapore — Acceptable Use Policy, updated 2025-07-17 (archived 2026-07-10). https://web.archive.org/web/20260710133607/https://www.propertyguru.com.sg/customer-service/acceptable-use
[^7]: PropertyGuru Group — Legal & Privacy page (operating entities and per-country policy links). https://www.propertygurugroup.com/legal-privacy/
[^8]: Internet Archive — Archived homepage of propertyguru.com.sg (captured 2026-10-22). https://web.archive.org/web/20261022071224/https://www.propertyguru.com.sg/
[^9]: Internet Archive — Archived homepage of batdongsan.com.vn (captured 2026-10-03). https://web.archive.org/web/20261003100334/https://batdongsan.com.vn/
[^10]: Braze — API and SDK endpoints (cluster list, US-03). https://www.braze.com/docs/user_guide/administer/personal/sdk_endpoints
[^11]: Google Public DNS — DMARC record for propertyguru.com, queried via DNS-over-HTTPS on 2026-11-03 (the same method covered the other domains, CAA and DS records). https://dns.google/resolve?name=_dmarc.propertyguru.com&type=TXT
[^12]: PropertyGuru Group — Group website HTTP headers and /.well-known/security.txt (HTTP 404), observed 2026-11-03. https://www.propertygurugroup.com/.well-known/security.txt
[^13]: Sectigo — crt.sh certificate-transparency search for propertyguru.com (queried 2026-11-03). https://crt.sh/?q=propertyguru.com
[^14]: Zeeker — PDPC Enforcement Decisions dataset (377 decisions; searched for "propertyguru", 2026-11-03). https://data.zeeker.sg/pdpc
[^15]: TorWire — Threat Actor Claims Leak of 10 Million Singapore Citizen Records (2026-04-30). https://torwire.com/news/deep-web/threat-actor-claims-10-million-singapore-records-leak/
[^16]: PropertyGuru Group — Public careers board on Workday; Lead AppSec Engineer posting (read 2026-11-03). https://propertyguru.wd105.myworkdayjobs.com/en-US/PropertyGuru/
[^17]: Google Public DNS — TXT records for propertyguru.com (2026-11-03). https://dns.google/resolve?name=propertyguru.com&type=TXT
[^18]: Google Public DNS — TXT records for batdongsan.com.vn (2026-11-03). https://dns.google/resolve?name=batdongsan.com.vn&type=TXT
