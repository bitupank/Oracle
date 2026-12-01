---
title: "The tech, data and design alphabet: how the acronym families fit together"
category: acronyms
slug: tech-and-design-alphabet
order: 7
summary: "How web, security, data, AI, UX and accessibility acronyms fit together, which ones matter when you design a property or loan tool, and the same-letter traps that cause costly mistakes."
tags: [acronyms, engineering, design, accessibility, security, data, ai, cheat-sheet]
countries: [ALL]
asOf: 2026-11
confidence: high
---

## In one minute

- The tech, data and design acronyms in this knowledge base fall into seven families: page delivery ([SSR](/acronyms/ssr), [CDN](/acronyms/cdn), [CWV](/acronyms/cwv)), identity and security ([OTP](/acronyms/otp-one-time-password), [SSO](/acronyms/sso), [DMARC](/acronyms/dmarc)), data pipelines ([ETL](/acronyms/etl), [CDC](/acronyms/cdc-change-data-capture)), AI ([LLM](/acronyms/llm), [RAG](/acronyms/rag), [AVM](/acronyms/avm)), UX measurement ([NPS](/acronyms/nps), [A/B](/acronyms/ab-test)), accessibility ([WCAG](/acronyms/wcag), [ARIA](/acronyms/aria)) and design systems ([HIVE](/acronyms/hive), tokens).
- For a loan tool, eight things decide the outcome: identity checks ([KYC](/acronyms/kyc)), document reading ([OCR](/acronyms/ocr-optical-character-recognition)), sign-in ([MFA](/acronyms/mfa), [passkeys](/acronyms/passkey)), partner [APIs](/acronyms/api), reliability ([SLA](/acronyms/sla-service-level-agreement), [SLO](/acronyms/slo-service-level-objective)), [WCAG](/acronyms/wcag) 2.2 AA, speed and local formats ([ISO 4217](/acronyms/iso-4217), [E.164](/acronyms/e164)).
- Many letters mean two things: OTP, SPA, SQL, PR, CV, EDA, POC, PSI, CSR, GTM, EAA and OCR. Spell out which meaning you use in a spec.
- PropertyGuru's public footprint shows server-rendered pages on AWS, a DMARC policy of quarantine, no DNSSEC or CAA records, and an automated accessibility scan that failed 20 rules across nine archived pages.
- Three numbers to memorise: LCP 2.5 seconds, INP 200 milliseconds and CLS 0.1 are the "good" Core Web Vitals thresholds.[^1]

## Seven families, one request

Follow one tap on a listing and you meet most families in order. The table shows each layer, its acronyms and the question a designer or product manager should ask.

| Layer | What happens | Acronyms to know | Question to ask |
|---|---|---|---|
| Names and edge | The browser finds the site and a nearby server answers | [DNS](/acronyms/dns), [CDN](/acronyms/cdn), [WAF](/acronyms/waf), [TLS](/acronyms/tls) | Who controls DNS, and is the page cached? |
| Page build | HTML is built on the server or in the browser | [SSR](/acronyms/ssr), [CSR](/acronyms/csr-client-side-rendering), [SPA](/acronyms/spa-single-page-application), [PWA](/acronyms/pwa) | What do search engines and slow phones see? |
| Data and partners | The page asks services and banks for data | [API](/acronyms/api), [REST](/acronyms/rest), [GraphQL](/acronyms/graphql), [OpenAPI](/acronyms/openapi) | Which fields exist, and what if the bank is down? |
| Identity | The user proves who they are | [OTP](/acronyms/otp-one-time-password), [MFA](/acronyms/mfa), [OIDC](/acronyms/oidc), [SAML](/acronyms/saml) | Which step loses people, and how do they recover? |
| Data platform | Events and records flow into reports | [CDC](/acronyms/cdc-change-data-capture), [ETL](/acronyms/etl), [dbt](/acronyms/dbt), [BI](/acronyms/bi-business-intelligence) | Which definition of "agent" does the dashboard use? |
| AI and models | Models read documents, rank listings or estimate values | [OCR](/acronyms/ocr-optical-character-recognition), [LLM](/acronyms/llm), [RAG](/acronyms/rag), [AVM](/acronyms/avm) | How accurate is it, how is it shown, who reviews? |
| Experience | Teams judge whether the product works | [CWV](/acronyms/cwv), [NPS](/acronyms/nps), [CES](/acronyms/ces), [WCAG](/acronyms/wcag) | Which number proves a change helped? |

> **Definition:** A numeronym shortens a long word to its first letter, a count and its last letter: [i18n](/acronyms/i18n) (internationalization), [l10n](/acronyms/l10n) (localization), [a11y](/acronyms/a11y) (accessibility) and [K8s](/acronyms/k8s) (Kubernetes). The Kubernetes documentation explains that the 8 counts the letters between the K and the s.[^2]

## What a loan tool needs from each family

- **Identity and compliance.** [KYC](/acronyms/kyc) and [eKYC](/acronyms/ekyc) checks are usually the longest part of a loan journey. They rest on the [FATF](/acronyms/fatf) Recommendations, which set 40 standards against money laundering and terrorist financing.[^3] Plan for [CDD](/acronyms/cdd), [EDD](/acronyms/edd) and [PEP](/acronyms/pep) screening, and for [DPIA](/acronyms/dpia) reviews when applicant data goes to several banks.
- **Getting data in.** [OCR](/acronyms/ocr-optical-character-recognition) and [IDP](/acronyms/idp-intelligent-document-processing) read payslips and IDs, so show the extracted values for the user to confirm. Agencies often send listings as [XML](/acronyms/xml) or [CSV](/acronyms/csv) files over [SFTP](/acronyms/sftp).
- **Estimates.** An [AVM](/acronyms/avm) should show a range, not a point. Ask for [MAPE](/acronyms/mape), [PPE10](/acronyms/ppe10) and [FSD](/acronyms/fsd) by property type. US regulators issued quality-control rules for mortgage AVMs in July 2024, a sign of the direction of oversight.[^4]
- **Reliability.** Banks write [SLA](/acronyms/sla-service-level-agreement), [RTO](/acronyms/rto) and [RPO](/acronyms/rpo) into contracts. Teams manage them with [SLI](/acronyms/sli-service-level-indicator) and [SLO](/acronyms/slo-service-level-objective) targets.
- **Local formats.** Store money with an [ISO 4217](/acronyms/iso-4217) code, phone numbers in [E.164](/acronyms/e164) form and dates in [ISO 8601](/acronyms/iso-8601).

For the maths behind a calculator, see [how mortgages work](/lending/how-mortgages-work) and the [calculator logic explained](/lending/kit-calculator-logic-explained).

## What the public evidence says about PropertyGuru

These points come from other pages of this knowledge base, which read public filings, page source and DNS records. Details and sources are on each page.

- **Stack.** Four consumer sites run on one server-rendered Next.js codebase, hosted mainly on AWS with some data products on Google Cloud and Cloudflare at the edge. Vietnam runs a separate platform. See the [tech stack](/engineering/tech-stack).
- **Email and DNS.** [DMARC](/acronyms/dmarc) is set to quarantine at 100% on the marketplace domains. [SPF](/acronyms/spf) is soft-fail on two domains and hard-fail on the others. No [DNSSEC](/acronyms/dnssec) or [CAA](/acronyms/caa) record exists on any of six domains checked. See [security, privacy and compliance](/engineering/security-privacy-compliance).
- **Speed.** The Singapore buy-search page is about 1.08 MB of uncompressed HTML, with 59% embedded data and 4,489 [DOM](/acronyms/dom) nodes for 20 listings. Real-user Core Web Vitals could not be measured. See [performance and SEO](/design/performance-and-seo).
- **Accessibility.** Automated tests failed 20 distinct rules across nine archived pages, and 115 to 250 touch targets per page were below WCAG 2.2's 24 px minimum. See the [accessibility audit](/design/accessibility-audit).
- **Design system.** [HIVE](/acronyms/hive) 2.0 is the named design system; its report says accessibility is built into core components while screen-reader support is "in development". See [engineering culture](/engineering/engineering-culture).

> **Inference:** Because Vietnam runs on a separate stack, a HIVE component change may reach Vietnam later than the other markets. The sources do not say how the two are kept in step.

> **Caution:** An automated scan finds only part of the accessibility problems. Keyboard and screen-reader testing are still needed, and the audit says so.

## Same letters, different meanings

The explorer lists every meaning. These pairs cause the most trouble when engineering, sales and property people share a thread.

| Letters | In tech and design | Elsewhere on this site |
|---|---|---|
| OTP | [One-time password](/acronyms/otp-one-time-password) | [Option to Purchase](/acronyms/otp-option-to-purchase) |
| SPA | [Single-page application](/acronyms/spa-single-page-application) | [Sale and purchase agreement](/acronyms/spa-sale-and-purchase-agreement) |
| SQL | [Database language](/acronyms/sql-structured-query-language) | [Sales qualified lead](/acronyms/sql-sales-qualified-lead) |
| OCR | [Optical character recognition](/acronyms/ocr-optical-character-recognition) | [Outside Central Region](/acronyms/ocr) |
| PR | [Pull request](/acronyms/pr-pull-request) | [Public relations](/acronyms/pr-public-relations), [permanent resident](/acronyms/pr-permanent-resident-sg) |
| EAA | [European Accessibility Act](/acronyms/eaa-european-accessibility-act) | [Estate Agents Act](/acronyms/eaa-estate-agents-act) |
| PSI | [PageSpeed Insights](/acronyms/psi-pagespeed-insights) | [Population stability index](/acronyms/psi-population-stability-index) |
| CV | [Computer vision](/acronyms/cv-computer-vision) | [Curriculum vitae](/acronyms/cv-curriculum-vitae) |
| CSR | [Client-side rendering](/acronyms/csr-client-side-rendering) | [Corporate social responsibility](/acronyms/csr-corporate-social-responsibility) |
| GTM | [Google Tag Manager](/acronyms/gtm-google-tag-manager) | [Go-to-market](/acronyms/gtm-go-to-market) |

## Key facts

| Fact | Detail |
|---|---|
| Core Web Vitals "good" targets | LCP 2.5 seconds or less, INP 200 milliseconds or less, CLS 0.1 or less, at the 75th percentile; a page passes only if all three do[^1] |
| WCAG 2.2 | Published 5 October 2023, updated 12 December 2024; it adds 9 success criteria to 2.1[^5] |
| WCAG levels | A, AA and AAA; W3C does not recommend requiring AAA for whole sites[^6] |
| Current TLS version | TLS 1.3, RFC 8446, August 2018[^7] |
| DORA metrics | Five: change lead time, deployment frequency, failed deployment recovery time, change fail rate, deployment rework rate[^8] |
| Largest 32-bit signed integer | 2,147,483,647, so a price of 3,000,000,000 dong does not fit |

## What most people miss

- **"SSL certificate" is a habit, not a fact.** SSL is the old name; current secure connections use TLS 1.3.[^7] Ask for current TLS versions when a bank sets minimums.
- **Vietnamese and Indonesian prices overflow 32-bit numbers.** A 3 billion dong flat exceeds the 32-bit limit of 2,147,483,647, so price fields need 64-bit integers or decimals. See [VND](/acronyms/vnd) and [ISO 4217](/acronyms/iso-4217).
- **AA is the practical target.** W3C notes that some AAA criteria cannot be met for all content, so apply AAA ideas selectively, such as plain language in disclosures.[^6]
- **DORA retired the "R" confusion.** [MTTR](/acronyms/mttr) can mean repair, recover, respond or resolve, so DORA now measures "failed deployment recovery time".[^8]
- **Even standards bodies rename things.** The Unicode site now words CLDR as "Common Locale Data & Rules", while older sources say "Repository".[^9]
- **A certificate's edition matters.** PropertyGuru's annual report cites [ISO/IEC 27001](/acronyms/iso-27001):2013, while the current edition is 2022.[^10]

## Questions this page answers

- What is the difference between SSR, CSR and SSG?
- Which accessibility standard should a loan calculator meet?
- What do LCP, INP and CLS mean, and what is a good score?
- What is the difference between OAuth, OIDC and SAML?
- Why do OTP, SPA and SQL have two meanings on this site?
- Which tech acronyms should a designer know before talking to a bank's engineers?
- Does PropertyGuru publish DMARC, DNSSEC and CAA records?
- What is the difference between an SLA, an SLO and an SLI?

[^1]: Google web.dev — Web Vitals (2024-10-31; accessed 2026-11-03). https://web.dev/articles/vitals
[^2]: Kubernetes — Overview (accessed 2026-11-03). https://kubernetes.io/docs/concepts/overview/
[^3]: Financial Action Task Force — The FATF Recommendations (accessed 2026-11-03). https://www.fatf-gafi.org/en/topics/fatf-recommendations.html
[^4]: Federal Reserve Board — Agencies issue final rule to help ensure credibility and integrity of automated valuation models (2024-07-17). https://www.federalreserve.gov/newsevents/pressreleases/bcreg20240717a.htm
[^5]: W3C Web Accessibility Initiative — WCAG 2 Overview (accessed 2026-11-03). https://www.w3.org/WAI/standards-guidelines/wcag/
[^6]: W3C Web Accessibility Initiative — Understanding Conformance (accessed 2026-11-03). https://www.w3.org/WAI/WCAG22/Understanding/conformance
[^7]: IETF — RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3 (2018-08). https://www.rfc-editor.org/rfc/rfc8446
[^8]: DORA — DORA's software delivery performance metrics (accessed 2026-11-03). https://dora.dev/guides/dora-metrics/
[^9]: Unicode Consortium — Unicode CLDR Project (CLDR 49 released 2026-10-22; accessed 2026-11-03). https://cldr.unicode.org/
[^10]: International Organization for Standardization — ISO/IEC 27001:2022, Information security management systems (2022-10). https://www.iso.org/standard/27001
