---
title: "How the radar works: what it watches and how far to trust it"
category: radar
slug: how-the-radar-works
order: 1
summary: "The radar collects headlines, release notes and page changes from 90 sources across competitors, regulators, markets, design and AI. What it stores, how often it checks, how items are tagged, live versus snapshot, and its limits."
tags: [radar, news, competitors, regulation, design, rss, atom, app store, google news, robots.txt, polling]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: medium
---

## In one minute

- **The radar watches 90 sources to start with,** in six groups: competitors, property markets and rules, design and accessibility, app and product signals, PropertyGuru and its group, and AI and design tooling. You can switch any of them off and add your own.
- **It stores titles, short summaries, dates and links, never full articles.** Every item names its source and links to it. Treat an item as a lead, then open the source.
- **Direct news feeds refresh every 60 minutes by default, including on localhost.** The Oracle server does the work; you can close the browser. The computer must be awake and online to collect new headlines. After sleep or a restart the server checks overdue sources. A visible Radar tab picks up new results without a page reload.
- **Each source says when it was last checked and whether it failed.** A failing source keeps its old items, retries with growing gaps and turns itself off after two weeks of errors.
- **Checks are polite.** One request at a time per website, spaced out, at the interval stated for the source, with a plain user agent, and a page watcher obeys `robots.txt`.

## What it watches

| Group | Sources | Examples |
| --- | --- | --- |
| Competitors and rivals | 21 | 99.co and SRX, EdgeProp, Ohmyhome, Carousell, PropNex and ERA, Mudah, Propwall |
| Property markets and rules | 23 | Singapore cooling measures and TDSR, Malaysia's overnight policy rate and housing news, Thailand's loan-to-value rules, regulator releases |
| Design, UX and accessibility | 13 | Nielsen Norman Group, Smashing Magazine, A List Apart, web.dev, Figma, the W3C accessibility news, Fluent UI releases |
| Apps and product signals | 19 | App Store release notes for PropertyGuru, DDproperty, iProperty, Batdongsan, 99.co, Carousell, Rumah123, Zillow, Rightmove and more |
| PropertyGuru and its group | 6 | News about PropertyGuru and its brands, the group's newsroom, the owner's portfolio page |
| AI and design tooling | 8 | OpenAI, Anthropic and Google DeepMind news, GitHub changelog, Figma release notes |

The list was verified on 2 December 2026: each source was fetched and checked for a recent item, and page sources were checked against the site's `robots.txt`.

## The four kinds of source

- **Feeds (RSS and Atom, and JSON Feed).** The usual way publishers offer headlines.[^rss][^jsonfeed]
- **News searches.** Google News searches, such as "99.co OR SRX property Singapore", are not part of the automatic checks. Use **Refresh this source** in the Watchlist. The same manual-only rule applies to GitHub release Atom feeds.
- **App Store lookups.** For each app, the radar asks Apple's public lookup service for the current version and release notes and records an item when a new version appears.[^itunes]
- **Watched pages.** For sites with no feed, such as regulator news pages, the radar reads the page text and records an item when the text really changes. It checks `robots.txt` before every fetch and skips the page if the site says no.[^rfc9309]

## How an item is tagged

Each item gets tags from its source and from the words in its title and summary:

- **Competitor, regulation, market, design** from lists of keywords, such as "TDSR", "cooling measures", "design system" or "accessibility". Thai and Vietnamese keywords are matched too.
- **Product, company and AI** from the kind of source.

The tags drive the filters on the Radar page. They are a convenience, not a classification you should rely on: a headline can match a keyword without being about it.

## Live or snapshot

| | Live | Snapshot |
| --- | --- | --- |
| When | The Oracle server is running | You opened the plain files |
| Freshness | Direct news feeds hourly. Slower Watchlist choices, page and app schedules, and publisher retry delays are respected. | The moment `npm run radar:refresh` and the build last ran |
| Your own sources | Yes. Only signed-in members see them, and what they collect; visitors see the built-in list and its items | No |
| Refresh now | Yes, for signed-in members (a few times a minute at most; a forced refresh of every source once a minute) | No. Run the refresh command and rebuild |

## What the radar does not do

- **It does not read paywalled or login-only pages.**
- **It does not judge importance.** Newest first is not most important first.
- **It can miss things.** A publisher may change its feed, a site may block automated reads, and a news search may stop working. The Watchlist page shows each source's last check and error.
- **It does not quote articles.** Summaries are short and come from the publisher's own feed.

## What most people miss

- **App Store release notes are a design signal.** A new version often announces a navigation change or a new feature weeks before a press release.
- **A page change is not always news.** Cookie banners and date stamps change pages. The item shows what text was added so you can tell.
- **Add your own sources.** A competitor's help-centre feed, a regulator's mailing page or a design system's changelog can be added in a minute on the Watchlist page when the server is running.

## Questions this page answers

- What does the radar watch?
- Does the Oracle show live news?
- How often does the radar check each source?
- Why does an item only show a title and a short summary?
- How are items tagged as competitor, regulation, market or design?
- How do I add my own source to the radar?
- What happens when a source fails?
- Does the radar respect robots.txt?

[^rss]: RSS Advisory Board — RSS 2.0 specification, version 2.0.11 (read 2 Dec 2026). https://www.rssboard.org/rss-specification
[^jsonfeed]: Brent Simmons and Manton Reece — JSON Feed version 1.1 (read 2 Dec 2026). https://www.jsonfeed.org/version/1.1/
[^itunes]: Apple — iTunes Search API, including the ID-based lookup (read 2 Dec 2026). https://performance-partners.apple.com/search-api
[^rfc9309]: IETF — RFC 9309, Robots Exclusion Protocol (read 2 Dec 2026). https://www.rfc-editor.org/rfc/rfc9309
