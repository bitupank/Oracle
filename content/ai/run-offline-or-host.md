---
title: "Run the Oracle offline or host it on your own domain"
category: ai
slug: run-offline-or-host
order: 30
summary: "Three ways to run the Oracle (plain files, a server on your computer, a hosted server for a team), every setting, Docker, https behind a proxy, and how to add sign-in with your company account."
tags: [hosting, offline, docker, server, sso, oidc, entra, okta, auth0, keycloak, reverse proxy, environment variables]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: high
---

## In one minute

- **The Oracle runs without the internet.** Open `dist/index.html` from disk, or run `node server/index.mjs`. No packages to install. Node.js 20 or newer is the only requirement for the server.
- **Reading never needs a login.** Sign-in exists only to unlock the AI that the server holds keys for, shared knowledge and link refresh.
- **On your own computer nobody else can reach the server,** because it listens on `127.0.0.1` until you say otherwise. Start it with `--local-admin` (the double-click start scripts do) and you are its admin with no login. Without that flag the server is read-only for visitors, and you sign in with an admin token to use its AI keys and shared knowledge.
- **To host it for a team,** run the server behind https with a public address, set `ORACLE_PUBLIC_URL`, and add either an admin token or single sign-on with any OpenID Connect provider.[^oidc-core]
- **Static hosting works too** (GitHub Pages, Netlify, a storage bucket) for reading, search, calculators and prototypes. Chat with your own key and browser-only knowledge work there. Link fetching, scheduled refresh and live radar need the server.

## Run it on your computer

```bash
node build.mjs            # builds the site into dist/ (only if you changed content)
node server/index.mjs     # http://127.0.0.1:4173
node server/index.mjs --open --local-admin --port 5000
```

A portable package is available too: `npm run package` makes `release/propertyguru-oracle-portable.zip`. Unzip it anywhere and double-click `start.command` on macOS or `start.bat` on Windows.

**Offline AI.** Unzip the complete package, run `node server/index.mjs` and open **AI chat** at `http://127.0.0.1:4173/ai/chat.html`. Qwen2.5-0.5B-Instruct and its browser runtime are already included. No model installer, internet access, API key or admin flag is needed. Opening the HTML file directly works for reading and **Search only**, but browsers do not load the model from `file://`. Fetching new news or remote links still needs internet access.

## Static hosting

Copy `dist/` to any static host. All links are relative, so it also works under a sub-path. You get everything that runs in the browser. To keep the radar snapshot fresh on a static host, run `npm run radar:refresh` and `node build.mjs` on a schedule in your own build pipeline and publish the result.

For on-device AI, serve the whole `assets/local-ai/` directory from the build. It includes the 398 MB model as 19 files, each at most 20 MiB. Serve `.wasm` as `application/wasm`. If you set a content security policy, the model's `engine.html` alone needs `script-src 'self' 'wasm-unsafe-eval'`, `worker-src blob:` and `connect-src 'self'`; other pages do not need wider permissions. Readers can use **Search only** without transferring the model. For offline use from a cold start, keep the full portable copy locally; caching weights does not cache a whole hosted website.

## Run the server for a team

```bash
node build.mjs
docker build -t propertyguru-oracle .
docker compose up -d       # reads settings from .env
```

The container listens on port 4173 and keeps its data in the `/data` volume. Put a reverse proxy with https in front of it. Three points matter for the proxy:

1. **Do not buffer replies.** Chat answers stream. In nginx use `proxy_buffering off;` and a long `proxy_read_timeout`. The server already sends `X-Accel-Buffering: no`, the header the MCP specification recommends for streamed replies.[^mcp-sse]
2. **Pass the original address.** Send `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`, and set `ORACLE_TRUST_PROXY=1` so the server builds correct links and cookies.
3. **Serve one address.** Set `ORACLE_PUBLIC_URL=https://oracle.example.com` and `ORACLE_ALLOWED_HOSTS=oracle.example.com`. The host list stops DNS-rebinding tricks. A sub-path such as `/oracle` also needs `ORACLE_BASE_PATH=/oracle`.

## Settings

Settings come from the command line, environment variables or a `.env` file, in that order of strength.

| Setting | What it does | Default |
| --- | --- | --- |
| `ORACLE_HOST`, `ORACLE_PORT` | Where the server listens. `0.0.0.0` shares it on your network. | `127.0.0.1`, `4173` |
| `ORACLE_PUBLIC_URL` | The public address, used for sign-in redirects and links. | Built from the request |
| `ORACLE_BASE_PATH` | Serve under a sub-path. | Root |
| `ORACLE_ALLOWED_HOSTS` | Host names the server accepts (comma list). | Local names only when on loopback |
| `ORACLE_TRUST_PROXY` | Trust `X-Forwarded-*` headers from your proxy. | Off |
| `ORACLE_DATA_DIR`, `ORACLE_DIST` | Where data is kept and which built site to serve. | `.data`, `dist` |
| `ORACLE_ADMIN_TOKEN` | A long random secret that signs in an admin. | None |
| `ORACLE_LOCAL_ADMIN` (`--local-admin`) | Make whoever is at this computer the admin, with no sign-in. Only for a server that nothing else on the computer forwards other people to. Ignored when sign-in is set up, when a public address, proxy setting or other host name is set, or when the server listens on a shared address. | Off |
| `ORACLE_SECRET_KEY` | Key that encrypts saved secrets. Without it one is created in the data folder. | Auto |
| `ORACLE_OIDC_ISSUER`, `ORACLE_OIDC_CLIENT_ID`, `ORACLE_OIDC_CLIENT_SECRET` | Single sign-on with any OpenID Connect provider. | Off |
| `ORACLE_OIDC_ALLOWED_DOMAINS`, `_ALLOWED_EMAILS`, `_ALLOWED_TENANTS` | Who may sign in. | Everyone the provider lets in |
| `ORACLE_OIDC_ADMIN_EMAILS`, `_ADMIN_SUBS`, `_ADMIN_GROUPS`, `_GROUP_CLAIM` | Who becomes an admin. | Nobody |
| `ORACLE_PROXY_AUTH`, `ORACLE_PROXY_TRUSTED_IPS` and header names | Accept identity headers from a trusted proxy. | Off |
| `ORACLE_ALLOW_PRIVATE` | Let link fetching reach private network addresses. | On for a server only this computer can reach, off when shared or behind a proxy |
| `ORACLE_PUBLIC_KNOWLEDGE` | Let anyone read shared knowledge. | Off |
| `ORACLE_SCHEDULER`, `ORACLE_REFRESH_DEFAULT_MIN`, `ORACLE_RADAR_INTERVAL_MIN` | Background refresh switch, default wait for knowledge links, and minimum wait between automatic checks of a radar source (minutes). Direct news feeds default to hourly, including on localhost. | On, 1440, 60 |
| `ORACLE_MAX_UPLOAD_MB`, `ORACLE_MAX_FETCH_MB`, `ORACLE_RELAY_RPM` | Limits. | 25, 25, 30 per minute |
| `ORACLE_MCP_RPM`, `ORACLE_MAX_CONNECTIONS`, `ORACLE_MAX_CONNECTIONS_PER_IP` | Requests per minute to the MCP address for each caller, open connections, and open connections from one address (not counted for this computer or behind a trusted proxy). | 240, 1024, 200 |
| `ORACLE_EXTRACT_TIMEOUT_SEC`, `ORACLE_EXTRACT_MEMORY_MB` | Time, and memory growth, one uploaded file, linked page or watched web page may use while its text is read. | 60 seconds, 768 MB |
| `ORACLE_PDF_BROWSER`, `ORACLE_PDF_NO_SANDBOX` | Chrome, Edge or Chromium for server-made PDFs. | Found automatically |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `AZURE_OPENAI_*`, `OLLAMA_HOST` | AI providers held on the server. | None |

If the server listens on a shared address with no sign-in configured, it says so at start-up, keeps everything read-only for visitors and switches the server-side AI features off.

## Add sign-in

**Admin token.** Set `ORACLE_ADMIN_TOKEN` to a long random value. Someone who enters it on the Connect page becomes an admin. Good for a small private deployment.

**Single sign-on (OpenID Connect).** Register the Oracle with your identity provider as a web application using the authorization code flow, with the redirect address `https://<your host>/api/auth/callback` (add your base path if you use one). The server uses PKCE, a state and a nonce, checks the ID token's signature, issuer, audience and expiry, and keeps the session in an encrypted cookie. The standards are OpenID Connect Core and Discovery, and PKCE.[^oidc-core][^oidc-discovery][^pkce] Issuer addresses:

| Provider | Issuer to set | Notes |
| --- | --- | --- |
| Microsoft Entra | `https://login.microsoftonline.com/<tenant-id>/v2.0` | Use your tenant ID so only your organisation can sign in. Microsoft says the `email` claim can change and must not decide access, so prefer groups or `ORACLE_OIDC_ADMIN_SUBS`.[^entra-oidc] |
| Google | `https://accounts.google.com` | Identify people by `sub`, not email.[^google-oidc] |
| Okta | `https://<your-domain>` or `https://<your-domain>/oauth2/default` | The first is the org server, the second a custom authorization server.[^okta] |
| Auth0 | `https://<your-domain>/` | The issuer ends with a slash and must match exactly.[^auth0] |
| Keycloak | `https://<host>/realms/<realm>` | The issuer is the realm address.[^keycloak] |

**Identity headers from a proxy.** If a proxy already signs people in, the Oracle can trust its identity headers, but only from the proxy's own address. Azure's built-in authentication sets `X-MS-CLIENT-PRINCIPAL`, oauth2-proxy sets `X-Forwarded-User` and `X-Forwarded-Email`, Cloudflare Access sends a signed token and Google IAP sends signed headers.[^easyauth][^oauth2proxy][^cloudflare][^iap] These headers can be forged by anyone who can reach the Oracle without going through the proxy, which each vendor warns about, so keep the Oracle reachable only through the proxy and set `ORACLE_PROXY_TRUSTED_IPS`.

## Roles

- **Anonymous:** reads everything, searches, uses calculators and prototypes, chats with a key kept in their own browser, adds knowledge to their own browser.
- **Member:** also uses the AI keys the server holds, adds and refreshes shared knowledge, manages radar sources, makes server-side PDFs.
- **Admin:** also sets server AI providers, creates access tokens and sees the audit log.

With `--local-admin` (or `ORACLE_LOCAL_ADMIN=1`) on a server that only this computer can reach and that has no sign-in set up, the person at the computer is the admin. It has to be asked for because a reverse proxy or tunnel on the same computer reaches the server from `127.0.0.1` too, and nothing in the visit tells it apart from a browser here: with the flag on, anyone it forwards would be an admin. So it is ignored as soon as you set a public address (`ORACLE_PUBLIC_URL`), `ORACLE_TRUST_PROXY`, an allowed host name other than this computer, an admin token or single sign-on, or let the server listen on a shared address, and the server says so at start-up. Without the flag, set `ORACLE_ADMIN_TOKEN` and sign in on the Connect page.

Files, linked pages and watched web pages are read in a separate worker thread with a time limit and a memory limit, and only a few at a time wait their turn, so one huge or hostile file cannot slow the server down for everyone else. A file that goes over a limit, or has more than 10 million characters of text, is refused with a plain message and nothing is stored.

## When something goes wrong

| What you see | Likely cause and fix |
| --- | --- |
| "This host name is not allowed" | The address you typed is not in `ORACLE_ALLOWED_HOSTS`. Add it. The container health check is the one exception: it calls `/api/health` from inside the container and works whatever the host list or base path says. |
| Sign-in returns to the sign-in page | `ORACLE_PUBLIC_URL` is missing or not https, or the proxy does not pass `X-Forwarded-Proto` with `ORACLE_TRUST_PROXY=1`. |
| Answers stop after about a minute | The proxy times out or buffers streams. Raise its read timeout and turn buffering off. |
| The Connect page says "This server has no sign-in set up" on my own computer | Start the server with `--local-admin`, or set `ORACLE_ADMIN_TOKEN` and sign in with it. The start scripts for macOS and Windows already pass `--local-admin`. |
| A link will not fetch | It may point to a private address. Set `ORACLE_ALLOW_PRIVATE=1` only if you trust everyone who can sign in. A link that leads back to the Oracle server itself is always refused. |
| A link with a saved password or token is blocked | Saved sign-in details are only sent over `https://`. Use the https address. Plain `http://` is allowed only for internal hosts, and only when private addresses are allowed. |
| "Enter the key again" after editing a provider | A saved key is only used with the address it was saved for. If you change the address, type the key again. |
| "Took longer than 60 seconds to read" | The file is very large or complex. Split it, or raise `ORACLE_EXTRACT_TIMEOUT_SEC`. |
| "The server is busy reading other files" | Several large files are being read. Wait a minute and add it again. |
| PDF from the server fails | No Chrome, Edge or Chromium was found. Set `ORACLE_PDF_BROWSER`, or use the browser's Print option. |

## Questions this page answers

- Can I run the Oracle without the internet?
- How do I host the Oracle for my team?
- How do I add sign-in with Microsoft, Google or Okta?
- What are the environment variables?
- Why does chat stop streaming behind my proxy?
- Who can see my shared knowledge?
- How do I run the Oracle in Docker?
- What works on a plain static host?

[^oidc-core]: OpenID Foundation — OpenID Connect Core 1.0: authentication request, token request and ID token validation (read 2 Dec 2026). https://openid.net/specs/openid-connect-core-1_0.html
[^oidc-discovery]: OpenID Foundation — OpenID Connect Discovery 1.0 (read 2 Dec 2026). https://openid.net/specs/openid-connect-discovery-1_0.html
[^pkce]: IETF — RFC 7636, Proof Key for Code Exchange (read 2 Dec 2026). https://www.rfc-editor.org/rfc/rfc7636.txt
[^mcp-sse]: Model Context Protocol — Streamable HTTP: the X-Accel-Buffering header for streamed replies (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md
[^entra-oidc]: Microsoft — OpenID Connect on the Microsoft identity platform and the ID token claims reference (read 2 Dec 2026). https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc
[^google-oidc]: Google — OpenID Connect (read 2 Dec 2026). https://developers.google.com/identity/openid-connect/openid-connect
[^okta]: Okta — Authorization servers (read 2 Dec 2026). https://developer.okta.com/docs/concepts/auth-servers/
[^auth0]: Auth0 — Configure applications with OIDC discovery (read 2 Dec 2026). https://auth0.com/docs/get-started/applications/configure-applications-with-oidc-discovery
[^keycloak]: Keycloak — Securing apps: OpenID Connect layers (read 2 Dec 2026). https://www.keycloak.org/securing-apps/oidc-layers
[^easyauth]: Microsoft — App Service authentication: user identities and request headers (read 2 Dec 2026). https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-user-identities
[^oauth2proxy]: OAuth2 Proxy — Configuration overview (read 2 Dec 2026). https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview
[^cloudflare]: Cloudflare — Validate the JWT from Cloudflare Access (read 2 Dec 2026). https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
[^iap]: Google Cloud — Identity-Aware Proxy: signed headers (read 2 Dec 2026). https://cloud.google.com/iap/docs/signed-headers-howto
