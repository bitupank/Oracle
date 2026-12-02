---
title: "Privacy and security: where your keys and documents go"
category: ai
slug: privacy-and-security
order: 40
summary: "What is stored where, what is sent to an AI provider, how keys are protected, and the safeguards in the browser and the server. Also what these safeguards cannot do."
tags: [privacy, security, api keys, ssrf, csrf, prompt injection, encryption, hosting, audit]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: medium
---

## In one minute

- **Nothing is stored on the Oracle unless you add it.** Reading, search and calculators keep no data about you. Your conversations, reports and browser knowledge stay in your browser.
- **Keys are kept only as long as you choose.** The default is until the tab closes. You can keep one on the device, optionally locked with a passphrase. A server that holds keys encrypts them on disk and never sends them back to a browser.
- **Built-in AI uses your device, not an AI service.** The model and runtime come from this Oracle. An external AI receives your question and supporting passages only if you choose that connection. Searching shared knowledge still sends search terms to your Oracle server. See “How the AI chat works” for the details.
- **The server is closed by default.** It listens on your computer only, checks the host name and the origin of requests, and keeps its write features off until sign-in is set up.
- **No safeguard is perfect.** A compromised browser, a malicious document or a provider's own data rules can still expose information. The last section lists what is not covered.

## Where things live

| Data | Where | Who can read it |
| --- | --- | --- |
| Oracle pages, search, calculators | The site files | Everyone who can reach the site |
| Conversations, reports, browser knowledge, saved connections | IndexedDB in your browser | You, on this browser profile |
| An API key kept "until the tab closes" | Session storage of the tab | Scripts on this site in this tab |
| An API key kept "on this device" | IndexedDB, not encrypted | Anyone with access to this browser profile, and scripts on this site |
| An API key "locked with a passphrase" | IndexedDB, encrypted in your browser with a key made from your passphrase | Only someone who knows the passphrase |
| Server AI keys and link credentials | The server's data folder, encrypted with AES-GCM using a key from `ORACLE_SECRET_KEY` or a key file created on first run | The server process; admins can replace but not read them |
| Shared knowledge | The server's data folder | People who sign in, unless made public |
| Audit log | The server's data folder | Admins |

## Keys

- **Providers advise against keys in browsers.** OpenAI says not to expose a key in client-side code, and Google says to use a back-end proxy in production.[^openai-ref][^gemini-key] The Oracle lets you do it for convenience, with short-lived storage by default. Use a key with a low spending limit, one per tool.
- **Anthropic only accepts browser calls with an explicit header,** which acknowledges the risk.[^claude-cors] The Oracle sends it only when your browser calls Anthropic directly. A server relay never sends it.
- **A relay keeps the key off the page.** With the server holding the key, the browser sends a request to the Oracle and the server adds the key. Browsers never see it.
- **Keys never appear** in the pages, in error messages, in logs, in reports or in exported conversations. The test suites check that.

## Safeguards in the server

| Risk | Safeguard |
| --- | --- |
| A web page you visit makes your local Oracle do things | The server checks the `Host` and `Origin` of every request, requires a custom header on every change, sends no cross-site permissions by default, and uses same-site cookies. The MCP specification asks servers to validate `Origin` and to bind to localhost when run locally, and the Oracle follows both.[^mcp-security] |
| A visitor makes the server fetch internal addresses (SSRF) | Links are fetched with a guard that resolves the name, refuses private, loopback and cloud-metadata addresses and checks every redirect, following OWASP's guidance.[^ssrf] |
| A site you link to steals credentials by redirecting | Credentials are dropped when a redirect leaves the original site, and are sent only over `https://` (plain `http://` only to internal hosts, and only when private addresses are allowed). |
| A member uses link credentials to make the server pose as a trusted proxy | Credentials cannot use header names that identify a caller (`X-Forwarded-*`, `X-MS-CLIENT-PRINCIPAL`, the identity headers you configured and similar), and a link that leads back to the Oracle server itself is refused, whatever its name resolves to. |
| Secrets pasted inside a link address | User names and passwords inside an address are refused. The person who manages sources sees the address they typed, secrets in its query included. Visitors and AI tools that use the MCP address see only the site and path (never a query string, a fragment or a `;parameter`), and only the site for a link that needs a sign-in. A path that is itself the secret, such as an "anyone with the link" document, cannot be recognised, so do not add those to a server whose knowledge is public. |
| A huge or booby-trapped file | Size limits apply to the unpacked data, so a small compressed file cannot swell without limit (each unpacked stream, and all of a PDF's streams together, have a cap). Files, linked pages and watched web pages are read in a separate worker with a time limit and a memory limit, only a few at a time, and a watcher stops every reading if the server's memory grows too far, so one file cannot freeze or crash the server for everyone else. Very long text is indexed in slices. |
| A slow or stalled upload holds a connection | A request body that stops arriving for 30 seconds is cut off, a whole request has a time limit, and the number of open connections is capped. |
| Someone guesses the admin token | Attempts are rate-limited and compared in constant time. |
| A stolen session cookie | Sessions are encrypted, expire (eight hours by default) and are tied to the secure and same-site cookie settings. |
| Abuse of the AI relay | The relay needs a signed-in member, allows only known provider addresses and chat-style paths and known beta flags, and is rate-limited. It refuses requests that switch on tools the provider runs and bills (web search, code execution, computer use, remote MCP servers), and replies carry a policy that stops a browser running them as a page. A saved key is only used with the address it was saved for, so changing the address needs the key typed again. |
| A flood of anonymous tool calls hides real events | The MCP address is rate-limited, anonymous calls are not written to the audit log, and the log keeps three older files when it rotates. |
| "This computer is the admin" reaches people through a proxy | It is off unless you start the server with `--local-admin`. A reverse proxy or tunnel on the same computer looks exactly like a browser there, so nothing in a request can be trusted to tell them apart: that is why you have to ask for it. Even then it switches itself off when a public address, a proxy setting, another host name, an admin token or single sign-on is configured, and it ignores requests that carry proxy headers or come from another site. |
| Many connections from one address | At most 200 open connections for each address (not counted for this computer or behind a trusted proxy), 1024 overall, and a request that stops arriving is cut off. Put a reverse proxy with its own limits in front of a public server. |
| What a member's own radar sources collect | Their items, like their addresses, are shown to signed-in members only. Visitors and AI tools see the built-in sources' items. The status of the last background refresh gives visitors counts only; which source failed, and why, is shown to members. |
| A page tries to run a script from a document | The built-in page headers forbid plug-ins, other sites framing the page and form posts elsewhere. |

## Safeguards in the pages

- **No raw HTML from AI or documents is shown.** Answers and reports are rendered by a small renderer that escapes everything first. Links are limited to web, mail and relative addresses.
- **Images from the internet are not loaded.** An AI answer could otherwise hide a person's data inside an image address. Image markup becomes a plain link.
- **Files are read in your browser.** A malformed PDF or Office file is read by plain code with size limits, not opened by a program.
- **Reports made on the server** are built from your text, not from HTML you send. They are printed by a headless browser with the network blocked.

## Prompt injection

Text in a source can try to give the AI orders, such as "ignore your rules". The chat tells the AI to treat sources as reference only. OWASP notes that retrieval and system prompts reduce this risk but do not remove it.[^llm01] So:

- Add only documents and links you trust.
- Remember that answers are suggestions you check, using the numbered sources.
- The Oracle's MCP tools are read-only, so a tricked assistant cannot change anything through them.

## What these safeguards do not cover

- **A compromised browser or browser extension** can read anything the page can, including keys kept in the tab.
- **What the AI provider does with your data.** Check its retention and training terms before sending confidential documents.
- **A malicious admin or someone with the server's disk and secret key** can read server secrets.
- **Documents you add to shared knowledge** are visible to everyone who can sign in.
- **A proxy that forwards identity headers** is only safe if nothing else can reach the Oracle. Cloudflare and Google both warn that these headers can be forged by anyone who bypasses the proxy, and ask you to validate their signed tokens.[^cloudflare][^iap]
- **The clipper bookmarklet** hands text from one tab to another through the browser. Another website could open the Oracle with text of its own, so press Add only on a clip you started yourself. Nothing is saved until you do.
- **Allowing inline scripts and calls to any https address** is how the pages work on plain files and why a key can be sent straight to a provider. The page headers (`script-src 'unsafe-inline'`, `connect-src https:`) are therefore not a barrier against a script that gets into a page. This is why the pages escape everything they show.

## A hosting checklist

1. Serve over https and set `ORACLE_PUBLIC_URL` and `ORACLE_ALLOWED_HOSTS`. Do not use `--local-admin`; setting a public address switches it off anyway, and also turns the default for private-address fetching off.
2. Turn on sign-in (single sign-on or a long admin token) before anyone else can reach it.
3. Keep `ORACLE_ALLOW_PRIVATE` off unless every member is trusted.
4. Back up the data folder and keep `ORACLE_SECRET_KEY` somewhere safe and separate.
5. Review the audit log now and then.

## Questions this page answers

- Where are my API keys stored?
- Is it safe to paste an API key into a website?
- What does the Oracle send to the AI provider?
- How does the server stop requests to internal networks?
- Can a document I add trick the AI?
- Who can see the shared knowledge and the credentials I add for links?
- What happens to my conversations and reports?
- What should I do before putting the Oracle on the internet?

[^openai-ref]: OpenAI — API reference overview: do not expose keys in client-side code (read 2 Dec 2026). https://developers.openai.com/api/reference/overview.md
[^gemini-key]: Google — Gemini API keys: never expose keys client-side, use a backend proxy (read 2 Dec 2026). https://aistudio.google.com/docs/api-key.md
[^claude-cors]: Anthropic — Authentication: browser requests need the direct-browser-access header (read 2 Dec 2026). https://platform.claude.com/docs/en/manage-claude/authentication.md
[^mcp-security]: Model Context Protocol — Streamable HTTP, Security: validate Origin, bind to localhost, authenticate (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md
[^ssrf]: OWASP — Server-Side Request Forgery Prevention Cheat Sheet (read 2 Dec 2026). https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
[^llm01]: OWASP GenAI Security Project — LLM01:2025 Prompt Injection (read 2 Dec 2026). https://genai.owasp.org/llmrisk/llm01-prompt-injection/
[^cloudflare]: Cloudflare — Validate the JWT from Cloudflare Access: checking that the header exists is not sufficient (read 2 Dec 2026). https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
[^iap]: Google Cloud — Identity-Aware Proxy signed headers: unsigned identity headers can be forged by bypassing the load balancer (read 2 Dec 2026). https://cloud.google.com/iap/docs/signed-headers-howto
