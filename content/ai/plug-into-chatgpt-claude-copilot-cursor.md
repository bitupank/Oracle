---
title: "Plug the Oracle into ChatGPT, Claude, Copilot, Cursor and VS Code"
category: ai
slug: plug-into-chatgpt-claude-copilot-cursor
order: 20
summary: "Use the Oracle from inside other AI tools through MCP. Which tools can reach a server on your computer, which need a public address, which can send a token, and what the vendors document as of 2 December 2026."
tags: [mcp, model context protocol, chatgpt, claude, copilot, cursor, vs code, copilot studio, openapi, llms.txt]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: medium
---

## In one minute

- **MCP is a standard way for an AI tool to call tools on a server.** The Oracle runs an MCP endpoint, so a tool can search the Oracle and read its pages while you work in ChatGPT, Claude, GitHub Copilot, Cursor or VS Code.[^mcp-transport]
- **The public pages need no sign-in.** The tools `search`, `fetch`, `list_categories` and `radar_latest` work without a token. Tools that read your shared knowledge sources need a token.
- **Where the tool runs decides what works.** ChatGPT and Claude on the web connect from their own cloud, so the Oracle must be on a public https address or behind a tunnel. Claude Code, VS Code, GitHub Copilot CLI and Cursor run on your computer and can reach `localhost`.[^chatgpt-connect][^claude-connector]
- **ChatGPT cannot send a fixed token.** Its custom MCP servers use OAuth or no authentication, so connect the public pages with "No authentication".[^chatgpt-connect][^chatgpt-auth] Tools that can send a header (Claude Code, VS Code, Copilot CLI, Cursor, Copilot Studio) can use a token.
- **Custom GPT Actions are being retired on 11 December 2026,** so this page does not recommend building on them.[^gpts-retire]

## What the Oracle offers a tool

| Tool name | What it does | Needs a token? |
| --- | --- | --- |
| `search` | Searches the whole Oracle and returns ranked results with ids, titles, links and snippets. | No |
| `fetch` | Returns the full text of one page by id. | No |
| `list_categories` | Lists the knowledge categories and page counts. | No |
| `radar_latest` | Returns recent radar items: titles, links and short summaries. | No |
| `search_knowledge` | Searches documents and links your team added. | Yes, unless the server makes knowledge public |
| `list_knowledge_sources` | Lists what was added and when it last refreshed. | Yes, unless the server makes knowledge public |

`search` and `fetch` use the result shapes that ChatGPT documents for its search and deep-research features: an id, a title and a link for each result, and a text and link for each fetched page.[^chatgpt-mcp] All tools are marked read-only, which GitHub Copilot's code review needs.[^copilot-cloud] The tools that return text written by others (`radar_latest`, `search_knowledge` and `list_knowledge_sources`) are also marked "open world", so a client knows to treat what they return as untrusted, and addresses in shared sources are returned as the site and path only. Without a member token, `radar_latest` returns the built-in sources' items only. Each caller may make 240 requests a minute (`ORACLE_MCP_RPM`).

## Setting up each tool

The **Plug in** page of the AI section shows your real addresses and copy-paste snippets. The short version:

- **ChatGPT.** Open Plugins, choose the plus button, then "Add custom MCP server". Paste the MCP address (a public https address ending in `/mcp`), choose "No authentication", accept the notice and create it. OpenAI's help page lists custom MCP servers for Business and Enterprise or Edu plans on the web, with read-only access for Pro, and does not document Plus or Free.[^chatgpt-connect][^chatgpt-help]
- **Claude on the web and desktop.** Open Customize, then Connectors, then add a custom connector with the address. The request comes from Anthropic's cloud, so the server must be reachable on port 443. Optional request headers are in beta on some plans.[^claude-connector][^claude-unlisted]
- **Claude Code.** One command adds the server and an optional `Authorization` header.[^claude-code]
- **VS Code and GitHub Copilot Chat.** Add the server to `.vscode/mcp.json`; VS Code can ask for the token and keep it out of the file. In Business and Enterprise organisations an admin must enable the "MCP servers in Copilot" policy, which is off by default.[^vscode-mcp][^copilot-ide]
- **GitHub Copilot CLI and cloud agent.** The CLI has a command with a header. The cloud agent reads a repository setting; its secrets must be named `COPILOT_MCP_` followed by a name, it needs a list of allowed tools, and it does not support remote OAuth servers.[^copilot-cli][^copilot-cloud]
- **Cursor.** Add the server to `.cursor/mcp.json`. Cursor's documentation has moved, so check the current page.[^cursor]
- **Microsoft Copilot Studio.** Add a Model Context Protocol tool to the agent with the address, and choose no authentication or an API key sent in a header.[^copilot-studio]

## Making a server on your computer reachable

A tool that runs in a vendor's cloud cannot see `localhost`. You have three options.

1. **Host the Oracle** on a public https address (see the page on running it offline or hosting it).
2. **Use a tunnel.** OpenAI documents a secure tunnel for ChatGPT, and Anthropic documents MCP tunnels for Claude on Enterprise plans.[^chatgpt-connect][^claude-connector]
3. **Use a tool that runs on your computer,** such as Claude Code, VS Code or Cursor.

Exposing the Oracle exposes the public pages only. Settings, tokens, keys and shared knowledge stay behind sign-in.

## About protocol versions

The newest MCP revision, 2026-07-28, changed the transport: there is no start-up handshake, no sessions and no long-lived stream, and every request carries headers and metadata that must match.[^mcp-changes][^mcp-transport] Older revisions use a handshake and may use sessions.[^mcp-legacy] The Oracle answers both on the same address. The vendors do not publish which revision each of their tools uses, apart from Claude Code, so the Oracle does not guess.[^claude-code]

## Tokens and private knowledge

MCP's own authorization is optional. A server that protects data is expected to use OAuth 2.1 with PKCE, resource metadata and an audience check.[^mcp-auth] The Oracle does not act as an OAuth server. It uses a simple token that tools send in a header, which several tools support but ChatGPT does not.[^chatgpt-auth] If you need private knowledge inside ChatGPT, front the Oracle with your own OAuth service, or use a tool that can send a header.

## llms.txt and OpenAPI

The Oracle also publishes `llms.txt`, a short map for crawlers, and an OpenAPI description of its search API. The `llms.txt` idea is a community proposal, and the OpenAI and Claude pages checked for this article do not say their products read it.[^llms] OpenAI's Actions use an OpenAPI schema, but custom GPTs are being retired.[^actions][^gpts-retire]

## What most people miss

- **ChatGPT keeps a copy of a server's tool list.** After you change the Oracle's tools, an admin has to refresh the tool list.[^chatgpt-auth]
- **Claude connects only on port 443.** A server on another port is not reachable from the web app.[^claude-connector]
- **Vendor menus change often.** In this research OpenAI's connectors had been renamed to plugins, VS Code called the `servers` format deprecated, and Cursor's documentation had moved.[^chatgpt-connect][^vscode-mcp][^cursor]

## Questions this page answers

- How do I use the Oracle inside ChatGPT?
- Can Claude or ChatGPT reach an Oracle running on my laptop?
- Which AI tools can send a token to a private Oracle?
- How do I add the Oracle to Claude Code or VS Code?
- What does the Oracle's MCP server offer?
- Why can't ChatGPT use my private knowledge sources?
- Do I need to build a custom GPT?
- What is llms.txt and do ChatGPT and Claude read it?

[^mcp-transport]: Model Context Protocol — Streamable HTTP transport, revision 2026-07-28 (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md
[^mcp-changes]: Model Context Protocol — changelog for revision 2026-07-28 (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2026-07-28/changelog.md
[^mcp-legacy]: Model Context Protocol — transports, revision 2025-11-25 (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.md
[^mcp-auth]: Model Context Protocol — authorization, revision 2026-07-28 (read 2 Dec 2026). https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md
[^chatgpt-connect]: OpenAI — Connect a custom MCP server to ChatGPT (read 2 Dec 2026). https://developers.openai.com/plugins/deploy/connect-chatgpt
[^chatgpt-help]: OpenAI Help Center — Connecting custom MCP servers in ChatGPT (read 2 Dec 2026). https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt
[^chatgpt-auth]: OpenAI — Authentication for ChatGPT plugins and MCP servers (read 2 Dec 2026). https://developers.openai.com/plugins/build/auth.md
[^chatgpt-mcp]: OpenAI — Build an MCP server for ChatGPT: search and fetch tools (read 2 Dec 2026). https://developers.openai.com/plugins/build/mcp-server.md
[^claude-connector]: Anthropic — Get started with custom connectors using remote MCP (read 2 Dec 2026). https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
[^claude-unlisted]: Anthropic — Add an unlisted connector (read 2 Dec 2026). https://claude.com/docs/connectors/custom/add-unlisted
[^claude-code]: Anthropic — Claude Code: connect to tools with MCP (read 2 Dec 2026). https://code.claude.com/docs/en/mcp.md
[^vscode-mcp]: Microsoft — VS Code MCP configuration reference (read 2 Dec 2026). https://code.visualstudio.com/docs/agents/reference/mcp-configuration
[^copilot-ide]: GitHub — Extend Copilot Chat with MCP servers (read 2 Dec 2026). https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/customize-copilot/extend-copilot-with-tools-and-context/extend-copilot-chat-with-mcp
[^copilot-cloud]: GitHub — Configure MCP servers for the Copilot cloud agent (read 2 Dec 2026). https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/configure-mcp-servers
[^copilot-cli]: GitHub — Add MCP servers to Copilot CLI (read 2 Dec 2026). https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers
[^cursor]: Cursor — Model Context Protocol documentation, now hosted at docs.grok.com (read 2 Dec 2026). https://docs.grok.com/build/agents-window/mcp
[^copilot-studio]: Microsoft — Add an existing MCP server to a Copilot Studio agent (page dated 20 Nov 2026; read 2 Dec 2026). https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-add-existing-server-to-agent
[^gpts-retire]: OpenAI Help Center — Creating a GPT, including the retirement of custom GPTs on 11 Dec 2026 (read 2 Dec 2026). https://help.openai.com/en/articles/8554397-creating-a-gpt
[^actions]: OpenAI — GPT Actions introduction (OpenAPI schema) (read 2 Dec 2026). https://developers.openai.com/api/docs/actions/introduction
[^llms]: llmstxt.org — the llms.txt proposal (read 2 Dec 2026). https://llmstxt.org/
