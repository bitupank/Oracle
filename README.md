# PropertyGuru Oracle

A static knowledge site that explains PropertyGuru in plain language: the company, business, money, markets, regulation, competitors, users, design audit, engineering, **loans and mortgages** (country by country, with working calculators), an **acronym explorer** and a **product map** (the structure of PropertyGuru's website and apps through each persona, with a clickable prototype of every user journey). Everything is searchable from one box (the "Oracle"), runs in the browser, and needs no server or AI service.

It is an independent case study built from public information. It is not written by PropertyGuru, and nothing on it is legal, tax or financial advice.

## Run it

```bash
npm install            # axe-core, marked, playwright-core
npm run build          # content + data -> dist/
npm run serve          # http://127.0.0.1:4173 (serves dist/)
```

**First build:** With dependencies installed, `npm run build` fetches the [pinned Qwen GGUF](assets/local-ai/NOTICE.txt) from Hugging Face only if the build cache is empty. It checks the byte length (397,808,192) and SHA-256 before keeping the file in `.cache/local-ai/qwen2.5-0.5b-q4_k_m-6eb923e7.gguf` (ignored by Git). A warm build rechecks that file without network access. To use an existing GGUF instead, run `ORACLE_GGUF_PATH=./model.gguf npm run build`; the file is read, not modified. A bad input stops the build. Replace it, or remove a bad cache file to fetch again. Only the built site contains the 19 ordered model parts, each at most 20 MiB; neither the GGUF nor its parts belongs in Git.

You can also open `dist/index.html` directly from disk for reading; use `npm run serve` for the full experience (search, calculators and the video need http).

| Command | What it does |
| --- | --- |
| `npm run build` | Generates every page, the search index, the glossary, the acronym pages, infographics and the lending data files into `dist/`. |
| `npm run check` | Validates front matter, links, footnotes and data files. Must report 0 errors. |
| `npm test` | Runs every unit and integration test: the calculator engine, the ZIP, document-extraction, markdown and report builders, AI provider adapters, fetcher, auth and the server (`tests/**/*.test.mjs`). |
| `npm run oracle` | Starts the full server (static site, AI relay, shared knowledge, radar, MCP) at http://127.0.0.1:4173. See "AI, knowledge, radar and hosting". |
| `npm run radar:refresh` | Collects the radar sources once and writes `data/radar/snapshot.json`, which the next build bakes into the plain files. |
| `npm run check:radar` | Re-checks every source in `data/radar-presets.json` against the live web. |
| `npm run package` | Makes `release/propertyguru-oracle-portable.zip` (built site, server, start scripts). Verifies and includes the built model parts; never fetches weights. Build first. |
| `npm run check:lending` | Validates `data/lending-params-*.json` and `data/lending-journeys-*.json` against the lending data contract. |
| `npm run check:acronyms` | Validates `data/acronyms-*.json` (slugs, cross-references, homonyms). |
| `npm run check:updates` | Validates the change logs in `data/updates/*.json` that feed the What's new page. |
| `npm run check:ia` | Validates the product-map research (`data/ia-evidence`, `data/ia-map`) and renders every prototype step in desktop web, mobile web and app (`tools/check-proto.mjs`, needs Microsoft Edge). |
| `npm run export:infographics` | Renders each infographic SVG to a 2x PNG in `assets/infographics/`. Build, export, then build again so the download buttons appear. |
| `npm run video` | Renders the narrated overview video into `assets/video/` (macOS `say`, ffmpeg and Microsoft Edge needed). |

`ORACLE_DEMO_LENDING=1 npm run build` builds with a fake Singapore-style demo dataset from `tests/fixtures/`, for developing the lending tools before real country data exists. Never publish that build.

## AI, knowledge, radar and hosting

**Built-in AI** is the default in a new browser profile. Open AI chat over localhost or HTTPS: Qwen2.5-0.5B-Instruct runs in a CPU WebAssembly worker on the reader's device. The first question loads 398 MB of verified Q4_K_M weights from this Oracle’s own `assets/local-ai/`, not from a model provider. The browser reassembles the parts for wllama and tries to cache the model in site storage. Later sessions can reuse that copy until the browser evicts it or you clear site data. No provider, GPU, API key, sign-in or separate installation is required; external connections remain optional. Reading pages never loads the model. For an offline cold start, serve the unzipped Oracle locally (`node server/index.mjs`); `file://` supports passage search instead. See [the chat guide](content/ai/how-it-works.md) and [model notices](assets/local-ai/NOTICE.txt).

**Live news** checks direct publisher feeds every 60 minutes by default, including on localhost with the browser closed. Keep the Oracle server running and the computer awake and online. App and page watches retain their schedules; Google News searches and GitHub release Atom feeds are manual only. Static files show a dated snapshot.

The AI features are optional and need no login to read the site. Login (single sign-on or an admin token) exists only to unlock the AI keys, shared knowledge and refresh that a server holds. The same code runs three ways:

| Way | Command | What works |
| --- | --- | --- |
| Plain files | Open `dist/index.html` | Everything that runs in the browser: reading, search, calculators, prototypes, AI chat with your own key, browser-only knowledge, reports, the radar snapshot. |
| Server on your computer | `node server/index.mjs --open --local-admin` | Adds link fetching (including pages behind a login), scheduled refresh, live radar, relays that avoid browser limits, local models, PDF export, MCP. Listens on 127.0.0.1 only. `--local-admin` makes whoever is at the computer the admin; leave it out (and set `ORACLE_ADMIN_TOKEN`) if a reverse proxy or tunnel on the computer forwards other people to the server, because to the server such a visit looks exactly like you. |
| Hosted | Docker (`Dockerfile`, `docker-compose.yml`) or Node behind https | Adds sign-in for a team, server-held AI keys, shared knowledge. Set `ORACLE_PUBLIC_URL`, `ORACLE_ALLOWED_HOSTS` and a sign-in method. |

The server has no npm dependencies and needs Node.js 20 or newer. `node server/index.mjs --help` lists the options; every setting is an environment variable or a line in `.env`. The full list, proxy examples and single sign-on recipes are in the site at **AI & knowledge > Run the Oracle offline or host it** (`content/ai/run-offline-or-host.md`).

```
server/                   index.mjs, app.mjs, routes.mjs and lib/: config, static files, auth (sessions, OIDC, tokens), AI relay,
                          knowledge manager, fetcher (SSRF guard, robots.txt), radar, MCP, PDF, scheduler
src/assets/js/ai/         pgx-*.js: modules shared by browser and server (zip, text/PDF/Office extraction, chunking and search,
                          markdown, reports, feeds, SSE and AI providers) and the browser UI (chat, connect, knowledge, reports, radar)
src/assets/css/ai/        styles for those screens; the build joins them into assets/css/ai.css
data/radar-presets.json   The 90 radar sources (verified 2 Dec 2026); data/radar/snapshot.json is written by npm run radar:refresh
content/ai, content/radar Articles: how the chat works, which AI logins really work, knowledge and refresh, hosting, privacy and security, plugging into ChatGPT, Claude, Copilot and Cursor, how the radar works
tests/ui/                 A sandbox (tests/ui/dist) and end-to-end scripts for the screens: node tests/ui/serve.mjs, node tests/ui/<name>.e2e.mjs
```

Plug-in points for other AI tools (server mode): `/mcp` (Model Context Protocol, both the 2026-07-28 and older revisions), `/openapi.json`, `/llms.txt`, `/assets/knowledge-base.md`.
### Cloudflare Pages

Use production branch `main`, framework preset **None**, and leave the root directory blank (repository root). Set the build command to `npm run build` and the output directory to `dist`. Leave `ORACLE_DEMO_LENDING`, `ORACLE_DATA_DIR` and `ORACLE_SRC` unset to build from the checked-in data and source.

The `/*` rule in `dist/_headers` sends `X-Robots-Tag: noindex, nofollow` for all static files, including non-HTML downloads. Every HTML page repeats the directive in a robots meta tag. Crawlers can fetch the files to read the directive, which asks them not to index the content or follow its links. This is not access control: direct links and the Oracle’s own search still work.

## What is where

```
content/<category>/*.md   Articles: front matter + plain-language Markdown with [^n] source footnotes
data/*.json               Datasets written by research: financials, personas, journeys, competitors, glossary,
                          cooling measures, tax rates, foreign ownership, app store, timeline, market stats,
                          lending params and journeys per country, persona lending, acronyms
src/config.mjs            Categories, navigation, section names, callout labels
src/templates/            Page renderers (layout, home, article, data pages, lending, acronyms, insights, video)
src/lib/                  Markdown parsing, search index, SVG charts, glossary linker, acronym merge, icons
src/infographics/         18 SVG infographic builders: 13 core and 5 lending (data in, SVG out)
src/assets/js/            Browser code: oracle.js (BM25 search), lending-engine.js (maths), lending-calc.js (calculators),
                          lending-journeys-ui.js (journeys + tracker), acronyms-ui.js, insights-ui.js, site.js
assets/                   Images, design-audit screenshots, infographic PNGs, video
tools/                    check, serve, screenshots, audit capture, lending/acronym validators, video renderer
tests/                    Engine tests and fixtures
```

### Page types

- **Articles** (`content/**`): each starts with a "In one minute" list, ends with "What most people miss" and "Questions this page answers", and carries numbered sources. Callouts use `> **Insight:**`, `**Inference:**`, `**Estimate:**`, `**Not disclosed:**`, `**Check:**` (shown as "To verify") and `**Caution:**` so you can see how strong a claim is.
- **Data pages**: personas, journeys, competitors, finance explorer, country explorer, regulation tables, app-store data. Generated from `data/*.json`.
- **Loans and mortgages** (`lending/*`): country pages written from research, plus generated tools (calculators, journey explorer, loan tracker, comparison, rates, fees and taxes, lenders and schemes, persona loan matrix) and the design kit pages.
- **Acronyms** (`acronyms/*`): one page per entry plus an explorer with search, filters and a text decoder. Acronyms and glossary terms are also underlined across the site with a hover definition.
- **Product map** (`ia/*`): an explorer of the information architecture (nodes by medium and product, with an evidence status on every cell), persona lenses, a prototype library and one viewer per user journey. The model is `data/ia-model.json` (seed) plus researcher mappings in `data/ia-map/*.json`, raw evidence in `data/ia-evidence/*.json`, persona roles in `data/ia-personas.json` and an optional `data/ia-merge.json`. The prototype screens are drawn by the engine in `src/proto/` from the journeys in `src/lib/proto-flows*.mjs`; every journey renders in desktop web, mobile web and app. `node tools/check-ia-evidence.mjs`, `check-ia-map.mjs` and `check-proto.mjs` validate the data and render every step in all three formats.
- **Start pages**: executive summary, how to use, the narrated video, and three pages generated from the articles so they never go stale: **top hidden insights** (every "What most people miss" point), **confidence ledger** (every To verify, Not disclosed, Estimate, Inference and Caution callout) and methodology and limits.
- **Infographics** (`infographics/*`): 18 SVG charts, each downloadable as SVG and PNG. Five lending charts are computed at build time from the rule files and the calculator engine, so they cannot disagree with the tools.

## How the loan calculators work

One engine (`src/assets/js/lending-engine.js`) serves every country. Country behaviour is data, not code: each `data/lending-params-XX.json` lists the repayment method, affordability ratios, loan-to-value tiers, tenure rules, rates and loan packages, upfront taxes and fees, refinancing costs, schemes, and who may buy what. Every rule carries a source and a label (law, regulator rule, government scheme or bank practice). The engine always names the binding limit and writes the sum out in words. See `content/lending/kit-calculator-logic-explained.md` and `tests/lending-engine.test.mjs` (26 tests) for worked examples.

The calculators are illustrative. They show how the rules combine, not what a lender will offer.

### The lending data contract (summary)

The full contract is enforced by `npm run check:lending`. The parts that change how the numbers behave:

| Field | Meaning |
| --- | --- |
| `appliesWhen` / `when` selectors | `propertyTypes` (tags of different kinds must all match, tags of one kind are alternatives: sector public or private; form apartment, landed or land; stage new, resale or offplan), `residency`, `loanCount`, `propertiesOwned`, `price`, `loanAmount`, `buyerAge`, `firstHome`, `purpose`, `lenderTypes`. The first matching tier, tenure rule or charge variant wins; every matching ratio rule applies. |
| `lenderTypes` | Array from `bank, state-bank, housing-finance, developer-financing, finance-company, digital-bank, islamic-bank`, matched against the chosen package's `lenderType`. Separates, for example, a state housing loan from a bank loan on the same home. |
| `rates.products[].appliesWhen` | Optional: only offer the package to buyers it suits. |
| `tenure.rules[].ageLimitEffect` | `hard` (default: lenders will not lend past the age) or `reduces-ltv` (the loan may run past the age but the lower LTV tier applies, as in Singapore). |
| `upfront.charges[].kind` | `deposit` charges are part of the price (listed, not added to fees). |
| `upfront.charges[].optional` | `true` = listed with its range but not added to the required cash. |
| `eligibility[]` | Who may buy what: `not-allowed` (red banner), `approval-needed`, `restricted`, `conditions`. Shown beside the results. |

## Adding or changing content

1. Edit or add a Markdown file in `content/<category>/` (front matter: `title`, `category`, `slug`, `order`, `summary`, `tags`, `countries`, `asOf`, `confidence`).
2. Source every factual claim with a `[^n]` footnote and a definition at the bottom: `Publisher — Title (date; accessed date). URL`.
3. Link other pages as `[text](/category/slug)`. The builder rewrites them to relative links.
4. Run `npm run build && npm run check`.

To add data, edit the JSON in `data/` and run the matching `check:*` command. Lending data follows the contract in `tools/check-lending.mjs`.

## Refreshing the Oracle (the update workflow)

The site is a snapshot with an "as of" date (`SITE.asOf` in `src/config.mjs`). To refresh it:

1. Re-check the volatile facts area by area: policy and loan rates, laws and tax rules, market data, PropertyGuru news, competitors. Edit the pages and data in place and add `updated: YYYY-MM-DD` to the front matter of every page you change. Pages with that key show an "Updated" tag.
2. Record each change in `data/updates/<date>-<name>.json` (type `new`, `update` or `correction`, a plain-language summary, why it matters, the pages touched and at least one source; also `unchanged` for facts re-checked and still right, and `notConfirmed` for leads you could not verify). `npm run check:updates` validates the files and warns about pages missing the `updated` key.
3. The build turns those files into the **What's new** page (`start/whats-new`), a home-page banner, search results and the knowledge export. Set `SITE.asOf` to the new date and keep the previous one in `SITE.baselineAsOf`.
4. Run `npm run build`, then `npm run check`, `npm run check:lending`, `npm run check:updates` and `npm test`. Re-export infographics (`npm run export:infographics`) when data behind a chart changed, then build again.

## Design audit evidence

PropertyGuru's consumer sites sit behind Cloudflare bot protection, which blocks automated and embedded browsers. The audit therefore uses archived pages (Wayback Machine), public CDN assets, store listings and reviews, and automated tests run on the archived copies. Nothing here bypasses the protection or talks to propertyguru.* servers. `tools/audit/capture.mjs` and `tools/audit/annotate.mjs` reproduce the captures; `tools/audit/psi.mjs` can add PageSpeed data with a free API key.

## Limits

- Public information only. Private-company numbers after June 2024 are management comments, not audited accounts.
- Thai, Vietnamese and Indonesian law is read from secondary sources (law-firm and agency pages) where statutes were not available.
- Personas are proto-personas built from public evidence, not interview findings.
- Prose was drafted with AI research assistants and then checked, but facts can still be wrong or out of date. Each page shows its "as of" date and a confidence label. Treat anything you plan to act on as a lead to verify.
