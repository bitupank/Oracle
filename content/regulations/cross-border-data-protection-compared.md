---
title: "Cross-border data protection compared: Singapore, Malaysia, Thailand, Vietnam, Indonesia"
category: regulations
slug: cross-border-data-protection-compared
order: 15
summary: "Five personal-data regimes side by side: regulators, consent, breach deadlines, DPOs, transfer rules and maximum penalties, and what they mean for one shared cloud platform. As of November 2026."
tags: [data-protection, pdpa, breach-notification, cross-border-transfer, dpo, penalties, cloud]
countries: [SG, MY, TH, VN, ID]
asOf: 2026-11
confidence: medium
---

## In one minute
- All five countries set a breach clock of about 72 hours, but the start point differs. Malaysia says 72 hours from the breach, Thailand 72 hours where feasible, Vietnam 72 hours from detection, Indonesia 3 × 24 hours, and Singapore 3 calendar days after the organisation assesses the breach as notifiable.[^2][^3][^7][^9][^14][^16]
- No country offers a simple "approved country" shortcut for sending data abroad. Thailand has declared none adequate. Malaysia replaced its list with a test. Indonesia's top two transfer tiers wait for a regulator that does not exist yet.[^6][^9][^16]
- Maximum penalties follow two designs. Singapore, Vietnam and Indonesia link the top fine to revenue. Malaysia and Thailand use fixed sums.[^5][^7][^10][^13][^16]
- Vietnam's 5%-of-revenue ceiling applies only to cross-border transfer violations. Most other violations cap at VND 3 billion.[^13]
- For one shared cloud platform, the safest design is one incident process built to the shortest clock, plus a transfer file for each country.

> **Caution:** Research summary as of November 2026 from public sources read on 3 November 2026. Not legal advice. Most rule texts were read through law-firm summaries, not the statutes.

## The comparison
### Law, regulator, basis and DPO
| Country | Law and regulator | Lawful basis | Data protection officer |
|---|---|---|---|
| Singapore | PDPA 2012 as amended 2020; Personal Data Protection Commission | Consent, plus deemed consent and a legitimate-interests exception with documented assessment[^1][^3] | Mandatory for every organisation; contact must be public[^3] |
| Malaysia | PDPA 2010 as amended by Act A1727 (2025); PDP Commissioner | Consent-based; biometrics now sensitive[^6] | Mandatory for controllers and processors from 1 Jun 2025[^8] |
| Thailand | PDPA B.E. 2562 (full force 1 Jun 2022); Personal Data Protection Committee | Consent by default; no general legitimate-interests basis yet[^9] | Only for public bodies, large-scale monitoring or sensitive-data core activity[^9] |
| Vietnam | PDPL 91/2025 plus Decree 356/2025 (1 Jan 2026); Ministry of Public Security[^13][^14] | Consent-centred; pre-ticked or ambiguous consent banned[^14] | Department, person or outside provider; five-year grace for small and start-up firms[^14] |
| Indonesia | Law 27/2022 plus Government Regulation 33/2026 (effective 16 Jan 2027); regulator not yet created | Six bases including legitimate interests[^16] | Required for public-service, large-scale monitoring or large-scale sensitive data[^17] |

### Breach, transfers and penalties
| Country | Breach notice | Sending data abroad | Maximum penalty |
|---|---|---|---|
| Singapore | PDPC within 3 calendar days of assessing it as notifiable (significant harm or 500 or more people)[^2][^3] | Recipient must give comparable protection: contracts, certifications, laws or binding corporate rules[^4][^3] | The higher of S$1 million or 10% of annual Singapore turnover (where turnover exceeds S$10 million)[^5][^3] |
| Malaysia | Commissioner within 72 hours; individuals within 7 days after that[^7] | Destination needs a substantially similar law or equivalent protection[^6] | RM1 million and/or 3 years for breaching the principles; RM250,000 and/or 2 years for failing to notify[^6][^7] |
| Thailand | PDPC without delay, within 72 hours where feasible[^9] | "Adequate" country or an exception or safeguard; no country declared adequate[^9][^11] | Administrative up to THB 5 million; criminal up to 1 year and/or THB 1 million; punitive damages up to twice the loss[^9][^10] |
| Vietnam | Regulator within 72 hours of detection[^14] | Transfer impact assessment filed with the ministry[^15] | 5% of prior-year revenue (cross-border), or VND 3 billion if higher; other violations VND 3 billion[^13] |
| Indonesia | 3 × 24 hours[^16] | Three tiers: adequacy, binding safeguards, consent; the first two need the missing authority[^16] | Administrative up to 2% of annual revenue; criminal up to 6 years and IDR 6 billion[^16][^17] |

> **Check:** Singapore's data portability right was legislated in 2020 but, per one vendor summary, not brought into force.[^3] PropertyGuru's FY2023 annual report said the same as of March 2024.[^19] Confirm with the PDPC before relying on it either way.

## What stands out
- **Thailand's vendor risk.** In one 2025 case the system vendor's fine was six times the retailer's. Processors can be fined independently.[^12]
- **Indonesia's mismatch.** The law applied from 2022 and 2024, but the detailed rules were signed in July 2026 and the supervisory body does not exist.[^16]
- **Vietnam's localisation lever.** A foreign e-commerce operator can be told to store data locally and open an office if it ignores a ministry request after a cybersecurity-law violation.[^18]
- **Malaysia's wider trigger.** A breach counts as "significant" when it affects more than 1,000 people, even if the data is not sensitive.[^7]

## What it means for one shared cloud platform
*Inference, from the rules above.*
- **Incident response:** build to the shortest clock. Treat 72 hours from detection as the standard. Keep country templates for each regulator. Singapore's clock starts only after assessment, but waiting is risky.
- **Roles:** one group DPO is not enough in every country. Malaysia, Singapore and Vietnam expect a named function or contact.
- **Transfers:** keep a transfer file per country. Thailand recognises ASEAN and EU model clauses.[^11] Vietnam needs the impact-assessment dossier. Malaysia needs a "substantially similar" finding. Indonesia's tiers are unusable until the authority exists.
- **Vendors:** push breach-notice and security duties into every cloud, CRM and verification vendor contract. Malaysia and Thailand can fine processors directly.[^6][^12]
- **Consent screens:** Vietnam bans pre-ticked boxes. Indonesia is reported to require explicit, unbundled consent in Indonesian or with a translation.[^14][^17]
- **Data location:** a single regional data centre may be questioned if a Vietnamese authority demands local storage.[^18]

## Key facts
| Fact | Detail |
|---|---|
| Shortest breach clock | About 72 hours in all five; start points differ[^2][^7][^9][^14][^16] |
| Highest revenue-linked cap | Singapore 10% of local turnover[^5] |
| No adequacy list | Thailand[^9] |
| Newest rule in force | Vietnam, 1 Jan 2026[^14] |
| Newest rule pending | Indonesia, 16 Jan 2027[^16] |

## What most people miss
- A "5% of revenue" headline is not a general cap everywhere. In Vietnam it covers cross-border transfer breaches only.[^13]
- Thailand's lack of an adequacy list means even Singapore is not "adequate", so intra-group flows between Thai and Singapore teams always need a tool.[^9]
- Indonesia's data law is enforceable on paper, yet two of its three transfer routes cannot be used today.[^16]
- Malaysia's DPO duty also binds processors, which matters for outsourced support teams.[^8]

## Questions this page answers
- How do data protection laws differ across Singapore, Malaysia, Thailand, Vietnam and Indonesia?
- Which country has the strictest data breach deadline in Southeast Asia?
- Which countries require a data protection officer?
- Can personal data move freely between Singapore and Thailand?
- What are the maximum PDPA fines in each country?
- Does Vietnam require data localisation?
- How should a regional platform handle breach notification in several countries?
- Who regulates data protection in Indonesia?

[^1]: Jones Day — Singapore's Data Protection Regime Enhanced (2021-02). https://www.jonesday.com/en/insights/2021/02/singapores-personal-data-protection-regime-enhanced
[^2]: Personal Data Protection Commission — Report Your Organisation's Data Breach (2026). https://www.pdpc.gov.sg/organisations/e-services/report-your-organisations-data-breach
[^3]: BD Emerson — Singapore PDPA Guide: Obligations, Penalties, Enforcement (2026). https://scanner.bdemerson.com/privacy-services/singapore-pdpa-guide/
[^4]: Personal Data Protection Commission — Guide to Cross-Border Data Transfers (2026-04-14). https://www.pdpc.gov.sg/organisations/resources/guidance-by-topic/guide-to-cross-border-data-transfers
[^5]: Personal Data Protection Commission — Amendments to Enforcement under the Personal Data Protection Act in updated Advisory Guidelines and Guide (2022-09-30). https://www.pdpc.gov.sg/media-events/amendments-to-enforcement-under-the-personal-data-protection-act-in-updated-advisory-guidelines-and-guide
[^6]: Norton Rose Fulbright, Data Protection Report — New Horizons in Data Protection: Malaysia's Personal Data Protection Amendment Act 2024 (2025-01-18). https://www.dataprotectionreport.com/2025/01/new-horizons-in-data-protection-malaysias-personal-data-protection-amendment-act-2024/
[^7]: Donovan & Ho — Guideline on Data Breach Notification 2025 (2025). https://dev.dnh.com.my/guideline-on-data-breach-notification-2025-guideline/
[^8]: Conventus Law (Shearn Delamore) — Malaysia: Personal Data Protection Guidelines on Data Protection Officer and Data Breach Notification (2025-03-28). https://conventuslaw.com/report/malaysia-personal-data-protection-guidelines-appointment-of-data-protection-officer-data-breach-notification/
[^9]: Louis Group Law — Thailand PDPA Compliance Guide 2026 (2026-11-02). https://www.louisgrouplaw.com/en/insight/thailand-pdpa-compliance-guide/
[^10]: AIPDPA — PDPA penalties in Thailand (2026-10-03). https://aipdpa.com/en/guides/pdpa-penalties
[^11]: Tilleke & Gibbins — Thailand's Regulations for Cross-Border Personal Data Transfer Come into Force (2024-03-27). https://www.tilleke.com/insights/thailands-regulations-for-cross-border-personal-data-transfer-come-into-force/
[^12]: Enersys Insights — Thailand PDPA Enforcement 2026: Five Cases, THB 21.5M in Fines (2026-04-10). https://enersys.co.th/en/insights/thailand-pdpa-enforcement-2026-five-cases-lessons
[^13]: Tilleke & Gibbins — Vietnam's New Personal Data Protection Law: A Closer Look (2025-08-27). https://www.tilleke.com/insights/vietnams-new-personal-data-protection-law-a-closer-look/
[^14]: Tilleke & Gibbins — New Decree Provides Guidance for Vietnam's PDPL (2026-01-05). https://www.tilleke.com/insights/new-decree-provides-guidance-for-vietnams-personal-data-protection-law/
[^15]: FLAT Law Firm — Cross-Border Transfer of Personal Data: Impact Assessment under Decree 13/2023 (2026-10-21). https://flaw.vn/en/cross-border-transfer-of-personal-data-impact-assessment-under-decree-13-2023/
[^16]: DFDL — Indonesia's Personal Data Protection Law: Government Regulation 33/2026 (2026-09-28). https://www.dfdl.com/insights/content-hub/articles/indonesia-personal-data-protection-law-gr-33-2026/
[^17]: BD Emerson — Indonesia PDP Law: Compliance with Law No. 27 of 2022 (2022). https://scanner.bdemerson.com/privacy-services/indonesia-pdp-law/
[^18]: Allen & Gledhill — Data localisation requirement for specific data and entities in Vietnam effective 1 October 2022 (2022-10-19). https://www.allenandgledhill.com/vn/publication/articles/22528/data-localisation-requirement-for-specific-data-and-entities-in-effective-1-october-2022
[^19]: PropertyGuru Group Limited — Annual Report on Form 20-F for fiscal year 2023, Item 4.B Regulations, copy of the SEC filing hosted by last10k.com, accession 0000950170-24-035071 (2024-03-22). https://d18rn0p25nwr6d.cloudfront.net/CIK-0001873331/dba7e5df-f269-45a2-bb72-c8fa857f964f.pdf
