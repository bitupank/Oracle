---
title: "Which AI logins really work, and which do not"
category: ai
slug: connect-your-ai
order: 10
summary: "How each AI provider lets another website use it: API keys, a few real sign-in flows, and the consumer subscriptions that cannot be used. Checked against vendor documents on 2 December 2026."
tags: [ai, login, sso, oauth, api key, openai, anthropic, claude, gemini, azure openai, openrouter, ollama, cors]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: high
---

## In one minute

- **You do not need any of these logins to start.** Built-in AI is included with the Oracle and runs on your device. Open AI chat over localhost or HTTPS. The connections below are optional alternatives.
- **Most AI providers let a website use them with an API key you paste, billed to your account with that provider.** That is the way that works for OpenAI, Anthropic Claude, Google Gemini, Azure OpenAI, OpenRouter and most other hosts.[^openai-ref][^claude-auth][^gemini-key]
- **A ChatGPT, Claude or Gemini app subscription cannot be used as a login here.** OpenAI limits "Sign in with ChatGPT" to open-source tools that run on your own computer. Anthropic says other apps may not offer Claude.ai login or use Free, Pro, Max or Ultra plan credentials. Google documents API keys and a Google Cloud sign-in, but no way to use a Gemini app plan, and bars third-party use of its Gemini CLI sign-in.[^openai-siwc][^claude-legal][^gemini-cli]
- **Two sign-in flows do work in a browser.** OpenRouter can create a key for this site after one click. Microsoft Entra can sign you in to Azure OpenAI if your organisation registers this site as a single-page app.[^openrouter-oauth][^entra-spa]
- **Local models need no key.** Ollama, LM Studio and llama.cpp run on your computer, but the browser needs their permission to talk to this page.[^ollama-faq][^lmstudio][^llamacpp]
- **A team server can hold the keys for you.** Sign in to the Oracle (single sign-on or an admin token) and the server makes the AI calls, so nobody pastes a key.

## What "log in" can mean

People say "log in with ChatGPT" and mean one of four different things. They are worth separating, because only some are possible for a website like this one.

| What you want | Is it possible here? | Why |
| --- | --- | --- |
| Use my paid ChatGPT, Claude or Gemini app plan | No | The vendors do not offer other websites a way to use those plans (details below). |
| Use my own API account with the provider | Yes | You paste a key. Usage is billed to that account, which is separate from an app subscription. |
| Sign in once and let the site create a key | Yes, with OpenRouter | OpenRouter documents a browser sign-in that returns a key for the site. |
| Sign in with my company account to a company AI service | Yes, with Azure OpenAI | Microsoft documents a browser sign-in for single-page apps. It needs setup by your IT team. |

## The providers, one by one

### OpenAI

OpenAI's API is used with an API key sent in an `Authorization` header. OpenAI's own guidance is not to put a key "in any client-side code such as browsers or apps".[^openai-ref] That is why this site keeps a pasted key only until you close the tab by default, and why a team server can hold the key instead.

OpenAI's "Sign in with ChatGPT" does exist, but it is limited to open-source and local clients. It redirects to a loopback address on your own computer, and after sign-in it can call only one endpoint with strict settings. Hosted or paid apps need to apply for a limited trial.[^openai-siwc] A website cannot use it.

### Anthropic Claude

Claude's API uses a key from the Claude Console. A browser can call the API directly only when the request carries a special header that confirms you accept the risk of a key in a browser.[^claude-auth] Anthropic states that it does not permit third-party developers to offer Claude.ai login in their apps, or to route requests through Free, Pro, Max or Ultra plan credentials for their users.[^claude-legal] A separate beta, "Claude Platform OAuth", links an organisation to an app for billing and needs a back end and an identity provider.[^claude-oauth]

### Google Gemini

Gemini's API uses a key from Google AI Studio. Google's own page says never to expose keys on the client in production and to use a back-end proxy.[^gemini-key] OAuth exists for the Gemini API for stricter access control, with a Google Cloud project and extra headers.[^gemini-oauth] Google's Gemini CLI terms call third-party use of its own sign-in a violation of its terms.[^gemini-cli]

### Azure OpenAI (Microsoft Foundry)

Azure OpenAI accepts either an `api-key` header or a Microsoft Entra access token.[^azure-versions] A browser can get an Entra token with the authorization code flow and PKCE if the redirect address is registered as a "Single-page application", and such sign-ins refresh for up to 24 hours.[^entra-spa] Redirect addresses must be https, or http on localhost, so a page opened from a file cannot use it.[^entra-reply] The person also needs the "Cognitive Services OpenAI User" role, and the resource needs a custom subdomain.[^azure-subdomain]

**What this site does:** it implements that flow but the authors have not tested it against a live tenant, so treat it as a starting point and report problems.

### OpenRouter

OpenRouter documents a PKCE sign-in for apps: the site sends you to OpenRouter, you approve, and the site exchanges a one-time code for an API key. The return address must be https, or http on localhost.[^openrouter-oauth] OpenRouter then routes to many models with one key.

### Other hosts that copy OpenAI's format

Mistral, Groq, Together, Fireworks, DeepSeek, Cerebras and xAI publish OpenAI-compatible endpoints that use a key. Each has its own base address, shown as a quick pick on the connect screen. xAI says its older chat completions format is deprecated in favour of the newer responses format, so the quick pick for xAI uses the responses format.[^xai]

### Local models

Ollama, LM Studio and llama.cpp serve a model on your computer. No key is needed, but your browser must be allowed to call them:

- **Ollama** allows calls from `localhost`, `127.0.0.1` and `0.0.0.0` by default. A page on another web address needs that address in `OLLAMA_ORIGINS`.[^ollama-faq] A page opened from a file sends the origin `null`, so the setting must allow `null` or `*`.
- **LM Studio** keeps cross-origin calls off until you switch on "Enable CORS" (or start the server with `--cors`).[^lmstudio]
- **llama.cpp** has a `--cors-origins` option.[^llamacpp]
- **Safari** blocks calls from an https page to `http://localhost`, and recent Chrome versions ask permission before a public page may reach your local network.[^chrome-lna][^webkit-mixed] The simplest fix is to run the Oracle server on the same computer and open it at `http://localhost`.

## How to choose

1. **You only want to try it, for free or cheaply:** run a local model, or use OpenRouter.
2. **You already pay for an API account:** paste that key, and keep it for the tab only.
3. **Your company uses Azure:** ask IT to register the single-page app and use Microsoft sign-in, or have them set the keys on a team Oracle server.
4. **A whole team will use it:** host the Oracle server, put the keys on the server and let people sign in with the company account.

## What most people miss

- **A subscription and an API account are different products.** Paying for ChatGPT Plus or Claude Pro does not give you API credit, and the reverse is also true.
- **Pasting a key into any website is a risk.** Use a key with a low spending limit, one per tool, and revoke it when you stop. Keeping it only for the tab limits the damage.
- **Settings the provider changes can break a connection.** Providers change which settings a model accepts. The Oracle leaves optional settings out unless you set them, which avoids most errors.

## Questions this page answers

- Can I use my ChatGPT Plus subscription to power the Oracle?
- Can I sign in with my Claude account?
- Which AI providers can I connect with an API key?
- How do I use Azure OpenAI with my Microsoft work account?
- What does the OpenRouter sign-in do?
- How do I use a local model such as Ollama?
- Why does my browser block the connection to my local model?
- Which option is best for a whole team?

[^openai-ref]: OpenAI — API reference overview: authentication and key safety (read 2 Dec 2026). https://developers.openai.com/api/reference/overview.md
[^openai-siwc]: OpenAI — Sign in with ChatGPT: open-source token sharing, sign-in and preview limits (read 2 Dec 2026). https://developers.openai.com/siwc/token-sharing-open-source.md
[^claude-auth]: Anthropic — Authentication: browser (CORS) requests and the direct-browser-access header (read 2 Dec 2026). https://platform.claude.com/docs/en/manage-claude/authentication.md
[^claude-legal]: Anthropic — Claude Code legal and compliance: third-party use of consumer plan credentials (read 2 Dec 2026). https://code.claude.com/docs/en/legal-and-compliance.md
[^claude-oauth]: Anthropic — Claude Platform OAuth apps overview (beta) (read 2 Dec 2026). https://platform.claude.com/docs/en/manage-claude/oauth-apps/overview.md
[^gemini-key]: Google — Gemini API keys: never expose keys client-side (read 2 Dec 2026). https://aistudio.google.com/docs/api-key.md
[^gemini-oauth]: Google — Gemini API OAuth quickstart (read 2 Dec 2026). https://aistudio.google.com/docs/oauth.md
[^gemini-cli]: Google — Gemini CLI terms of service and privacy: third-party use of its OAuth (read 2 Dec 2026). https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/resources/tos-privacy.md
[^azure-versions]: Microsoft — Azure OpenAI v1 API and version lifecycle: routes and authentication (read 2 Dec 2026). https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle
[^entra-spa]: Microsoft — OAuth 2.0 authorization code flow with PKCE for single-page apps (read 2 Dec 2026). https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
[^entra-reply]: Microsoft — Redirect URI (reply URL) restrictions (read 2 Dec 2026). https://learn.microsoft.com/en-us/entra/identity-platform/reply-url
[^azure-subdomain]: Microsoft — Custom subdomain names for Azure AI services (read 2 Dec 2026). https://learn.microsoft.com/en-us/azure/ai-services/cognitive-services-custom-subdomains
[^openrouter-oauth]: OpenRouter — OAuth PKCE for apps (read 2 Dec 2026). https://openrouter.ai/docs/guides/overview/auth/oauth.md
[^xai]: xAI — Chat Completions (legacy) and the Responses API (read 2 Dec 2026). https://docs.grok.com/developers/model-capabilities/legacy/chat-completions.md
[^ollama-faq]: Ollama — FAQ: allowing cross-origin requests with OLLAMA_ORIGINS (read 2 Dec 2026). https://docs.ollama.com/faq
[^lmstudio]: LM Studio — Server settings: Enable CORS and authentication (read 2 Dec 2026). https://lmstudio.ai/docs/developer/core/server/settings
[^llamacpp]: llama.cpp — server README: --cors-origins and --api-key (read 2 Dec 2026). https://raw.githubusercontent.com/ggml-org/llama.cpp/master/tools/server/README.md
[^chrome-lna]: Chrome — Local Network Access permission for public pages (read 2 Dec 2026). https://developer.chrome.com/blog/local-network-access
[^webkit-mixed]: WebKit — bug 171934: mixed-content blocking of local http addresses from https pages (read 2 Dec 2026). https://bugs.webkit.org/show_bug.cgi?id=171934
