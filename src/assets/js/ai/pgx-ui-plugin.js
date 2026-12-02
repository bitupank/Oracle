/* PGX.pages.plug-in: endpoints, access tokens and copy-paste setup for plugging the Oracle into other AI tools.
   Vendor steps below were checked against vendor documentation on 2 December 2026. Menus change; the docs link on each card is the authority. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var h = core.h;
  PGX.pages = PGX.pages || {};

  var TOOLS = [
    {
      id: 'chatgpt', name: 'ChatGPT', cloud: true, token: false,
      summary: 'Public pages only. ChatGPT cannot send a static token, so connect with “No authentication”.',
      steps: ['Open ChatGPT, go to Plugins, choose + and then “Add custom MCP server”.', 'Name it “PropertyGuru Oracle”. For Connection, paste the MCP address below (it must be a public https address and include /mcp).', 'For Authentication choose “No authentication”, accept the risk notice and create it.', 'Install it, then mention it with @ in a chat.'],
      note: 'Custom MCP servers are listed for Business and Enterprise/Edu plans on the web; Pro gets read-only access. Other plans are not documented. The Oracle exposes search and fetch tools in the format ChatGPT expects.',
      docs: 'https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt',
    },
    {
      id: 'claude-web', name: 'Claude (web and desktop apps)', cloud: true, token: 'beta',
      summary: 'Add a custom connector. The server must be reachable on public https port 443.',
      steps: ['Open Customize, then Connectors, then + Add, then “Add custom connector”.', 'Enter a name and the MCP address below.', 'Leave authentication on “No sign-in” for the public pages. (Request headers, up to four, are in beta on some plans if you need to send a token, typed as Bearer followed by the token.)', 'Add it, then enable it in a chat.'],
      note: 'Claude connects from Anthropic’s cloud, so localhost addresses cannot work. Team and Enterprise owners add custom connectors under Organization settings, Connectors.',
      docs: 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp',
    },
    {
      id: 'claude-code', name: 'Claude Code', cloud: false, token: true,
      summary: 'One command. Works with localhost and with a token.',
      code: [
        { label: 'Command', lang: 'bash', text: 'claude mcp add --transport http oracle <MCP_URL> --header "Authorization: Bearer <TOKEN>"' },
        { label: '.mcp.json (project file)', lang: 'json', text: '{\n  "mcpServers": {\n    "oracle": {\n      "type": "http",\n      "url": "<MCP_URL>",\n      "headers": { "Authorization": "Bearer ${ORACLE_TOKEN}" }\n    }\n  }\n}' },
      ],
      note: 'Leave out the --header part for the public pages.',
      docs: 'https://code.claude.com/docs/en/mcp',
    },
    {
      id: 'vscode', name: 'VS Code and GitHub Copilot Chat', cloud: false, token: true,
      summary: 'Add the server to .vscode/mcp.json. VS Code asks for the token once and keeps it out of the file.',
      code: [{ label: '.vscode/mcp.json', lang: 'json', text: '{\n  "inputs": [\n    { "type": "promptString", "id": "oracle-token", "description": "Oracle access token", "password": true }\n  ],\n  "servers": {\n    "oracle": {\n      "type": "http",\n      "url": "<MCP_URL>",\n      "headers": { "Authorization": "Bearer ${input:oracle-token}" }\n    }\n  }\n}' }],
      note: 'For GitHub Copilot in Business and Enterprise organisations, the “MCP servers in Copilot” policy must be enabled by an admin; it is off by default. Leave out inputs and headers for the public pages.',
      docs: 'https://code.visualstudio.com/docs/agents/reference/mcp-configuration',
    },
    {
      id: 'copilot-cli', name: 'GitHub Copilot CLI', cloud: false, token: true,
      summary: 'One command.',
      code: [{ label: 'Command', lang: 'bash', text: 'copilot mcp add --transport http --header "Authorization: Bearer <TOKEN>" oracle <MCP_URL>' }],
      docs: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers',
    },
    {
      id: 'copilot-cloud', name: 'GitHub Copilot cloud agent', cloud: true, token: true,
      summary: 'Repository settings, Copilot, MCP servers. Secrets must be named COPILOT_MCP_something.',
      code: [{ label: 'MCP configuration', lang: 'json', text: '{\n  "mcpServers": {\n    "oracle": {\n      "type": "http",\n      "url": "<MCP_URL>",\n      "headers": { "Authorization": "Bearer $COPILOT_MCP_ORACLE_TOKEN" },\n      "tools": ["search", "fetch"]\n    }\n  }\n}' }],
      note: 'Only tools are supported and remote OAuth servers are not. The tools list is required. The Oracle marks its tools read-only, which Copilot code review needs.',
      docs: 'https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/configure-mcp-servers',
    },
    {
      id: 'cursor', name: 'Cursor', cloud: false, token: true,
      summary: 'Add to .cursor/mcp.json (project) or ~/.cursor/mcp.json (all projects).',
      code: [{ label: 'mcp.json', lang: 'json', text: '{\n  "mcpServers": {\n    "oracle": {\n      "url": "<MCP_URL>",\n      "headers": { "Authorization": "Bearer ${env:ORACLE_TOKEN}" }\n    }\n  }\n}' }],
      note: 'Cursor’s documentation has moved; check the current page if the file location changed. Plan requirements are not documented.',
      docs: 'https://docs.grok.com/build/agents-window/mcp',
    },
    {
      id: 'copilot-studio', name: 'Microsoft Copilot Studio', cloud: true, token: true,
      summary: 'Add it as a tool in the agent. Streamable transport only.',
      steps: ['Open your agent, go to Tools, choose Add a tool, then New tool, then Model Context Protocol.', 'Enter a name, a description and the MCP address below.', 'For authentication choose None, or API key and send the token in a header named Authorization with the value Bearer followed by the token.', 'Create the connection and add the tool to the agent.'],
      docs: 'https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-add-existing-server-to-agent',
    },
    {
      id: 'claude-desktop', name: 'Claude Desktop through mcp-remote (third-party helper)', cloud: false, token: true,
      summary: 'For desktop apps that only start local programs. mcp-remote is a community tool, not made by Anthropic.',
      code: [{ label: 'claude_desktop_config.json', lang: 'json', text: '{\n  "mcpServers": {\n    "oracle": {\n      "command": "npx",\n      "args": ["mcp-remote", "<MCP_URL>", "--header", "Authorization:${AUTH}"],\n      "env": { "AUTH": "Bearer <TOKEN>" }\n    }\n  }\n}' }],
      docs: 'https://github.com/geelen/mcp-remote',
    },
  ];

  function isLocalHost(u) { try { var x = new URL(u).hostname; return x === 'localhost' || x === '127.0.0.1' || x === '[::1]' || x === '::1' || /\.localhost$/.test(x); } catch (e) { return false; } }

  function snippet(label, text) {
    var btn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: function () { core.copyText(text).then(function () { core.toast('Copied', 'ok'); }, function () { core.toast('Copy failed. Select the text and copy it.', 'error'); }); } }, 'Copy');
    return h('figure', { class: 'pgx-snippet' }, h('figcaption', null, h('span', null, label), btn), h('pre', { tabindex: '0' }, h('code', null, text)));
  }

  function endpoints(info) {
    var base = info && info.endpoints ? info.endpoints.mcp.replace(/\/mcp$/, '') : core.siteBase();
    return {
      base: base, mcp: base + '/mcp', openapi: base + '/openapi.json', llms: base + '/llms.txt', pack: base + '/assets/knowledge-base.md', search: base + '/api/search?q=',
    };
  }

  function endpointRow(label, url, help) {
    return h('li', { class: 'pgx-endpoint' }, h('div', { class: 'pgx-grow' }, h('strong', null, label), h('div', { class: 'pgx-mono pgx-endpoint__url' }, url), help ? h('div', { class: 'pgx-help' }, help) : null),
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Copy ' + label, onclick: function () { core.copyText(url).then(function () { core.toast('Copied', 'ok'); }, function () { core.toast('Copy failed', 'error'); }); } }, 'Copy'));
  }

  function tokenPanel(state, rerender) {
    var box = h('section', { class: 'pgx-card', 'aria-labelledby': 'pgx-tok-h' }, h('h2', { id: 'pgx-tok-h' }, 'Access tokens'));
    var info = state.info;
    if (!info) { box.appendChild(h('p', { class: 'pgx-muted' }, 'Tokens need the Oracle server. The public pages need none.')); return box; }
    if (info.auth.role !== 'admin') {
      box.appendChild(h('p', { class: 'pgx-muted' }, 'The public pages need no token. A token gives AI tools access to the shared knowledge sources. Only an admin can create tokens' + (info.auth.role === 'anonymous' ? '; sign in on the Connect page.' : '.')));
      return box;
    }
    box.appendChild(h('p', { class: 'pgx-muted' }, 'A token lets a tool read the shared knowledge sources. It is read-only: it cannot add, change or delete anything. It is shown once. Treat it like a password and revoke it if it leaks.'));
    var name = h('input', { class: 'pgx-input', id: 'pgx-tok-name', type: 'text', placeholder: 'For example: Claude Code on Priya’s laptop', maxlength: '80' });
    var days = h('select', { class: 'pgx-select', id: 'pgx-tok-exp' }, [['30', '30 days'], ['90', '90 days'], ['365', '1 year'], ['0', 'No expiry']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
    var out = h('div', { 'aria-live': 'polite' });
    var list = h('ul', { class: 'pgx-tokens' });
    function load() {
      return core.get('api/admin/tokens').then(function (r) {
        var items = r.tokens || r.items || [];
        list.textContent = '';
        if (!items.length) list.appendChild(h('li', { class: 'pgx-muted' }, 'No tokens yet.'));
        items.forEach(function (t) {
          list.appendChild(h('li', { class: 'pgx-token' }, h('div', { class: 'pgx-grow' }, h('strong', null, t.name || 'Token'), h('span', { class: 'pgx-muted pgx-small' }, ' ' + (t.role || 'member') + (t.expiresAt ? ', expires ' + core.fmtDateTime(t.expiresAt) : ', no expiry') + (t.lastUsedAt ? ', last used ' + core.timeAgo(t.lastUsedAt) : ', never used'))),
            h('button', { type: 'button', class: 'btn btn--danger btn--sm', onclick: function () { core.del('api/admin/tokens/' + encodeURIComponent(t.id)).then(load, function (e) { core.toast(e.message, 'error'); }); } }, 'Revoke')));
        });
      }).catch(function (e) { list.textContent = ''; list.appendChild(h('li', { class: 'pgx-error' }, e.message)); });
    }
    var create = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () {
      var d = Number(days.value);
      core.post('api/admin/tokens', { name: name.value.trim() || 'Token', role: 'read', expiresAt: d ? new Date(Date.now() + d * 86400000).toISOString() : undefined }).then(function (r) {
        var tok = r.token || (r.created && r.created.token);
        state.token = tok;
        out.textContent = '';
        out.appendChild(h('div', { class: 'callout callout--green' }, h('p', null, h('span', { class: 'callout__label' }, 'Copy it now'), ' This is the only time the token is shown.'), h('p', { class: 'pgx-mono pgx-token__value' }, tok)));
        name.value = '';
        load();
        rerender();
      }, function (e) { core.toast(e.message, 'error'); });
    } }, 'Create token');
    box.appendChild(h('div', { class: 'pgx-row' }, h('div', { class: 'pgx-field pgx-grow' }, h('label', { for: 'pgx-tok-name' }, 'Name'), name), h('div', { class: 'pgx-field' }, h('label', { for: 'pgx-tok-exp' }, 'Expires'), days), create));
    box.appendChild(out);
    box.appendChild(list);
    load();
    return box;
  }

  function toolCard(t, ep, state) {
    var url = ep.mcp;
    var tok = state.token || 'YOUR_TOKEN';
    var fill = function (s) { return s.replace(/<MCP_URL>/g, url).replace(/<TOKEN>/g, tok); };
    var card = h('article', { class: 'pgx-card pgx-tool' }, h('h3', null, t.name), h('p', { class: 'pgx-muted' }, t.summary));
    if (t.cloud && isLocalHost(url)) card.appendChild(h('p', { class: 'callout callout--orange' }, h('span', { class: 'callout__label' }, 'Not reachable'), ' ' + t.name + ' connects from the internet, so it cannot reach ' + new URL(url).hostname + '. Host the Oracle on a public https address or use a tunnel.'));
    if (t.steps) card.appendChild(h('ol', null, t.steps.map(function (s) { return h('li', null, fill(s)); })));
    (t.code || []).forEach(function (c) { card.appendChild(snippet(c.label, fill(c.text))); });
    if (t.steps) card.appendChild(snippet('Address to paste', url));
    if (t.note) card.appendChild(h('p', { class: 'pgx-help' }, t.note));
    card.appendChild(h('p', { class: 'pgx-help' }, 'Vendor steps checked 2 December 2026. ', h('a', { href: t.docs, target: '_blank', rel: 'noopener noreferrer' }, 'Vendor documentation')));
    return card;
  }

  function testPanel(ep) {
    var out = h('pre', { class: 'pgx-test__out', 'aria-live': 'polite', tabindex: '0' }, 'Not tested yet.');
    var btn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
      out.textContent = 'Testing…';
      var body = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } };
      fetch(ep.mcp, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, json: j }; }); })
        .then(function (r) {
          var tools = r.json && r.json.result && r.json.result.tools;
          out.textContent = tools ? 'Works. HTTP ' + r.status + '. Tools offered: ' + tools.map(function (t) { return t.name; }).join(', ') : 'Answered HTTP ' + r.status + ': ' + JSON.stringify(r.json).slice(0, 400);
        })
        .catch(function (e) { out.textContent = 'Could not reach the endpoint: ' + e.message; });
    } }, 'Test the MCP endpoint from this browser');
    return h('div', { class: 'pgx-stack' }, btn, out);
  }

  PGX.pages['plug-in'] = {
    mount: function (el) {
      el.textContent = '';
      return core.ready().then(function (c) {
        var state = { info: c.info, token: '' };
        var ep = endpoints(c.info);
        var toolsHost = h('div', { class: 'pgx-stack pgx-stack--lg' });
        function renderTools() {
          toolsHost.textContent = '';
          TOOLS.forEach(function (t) { toolsHost.appendChild(toolCard(t, ep, state)); });
        }
        if (!c.info) el.appendChild(h('div', { class: 'callout callout--blue' }, h('p', null, h('span', { class: 'callout__label' }, 'Server needed'), ' The MCP endpoint and HTTP API need the Oracle server. You are viewing the plain files, which still offer the text index and the full knowledge pack below. Run ', h('code', null, 'node server/index.mjs'), ' to turn the rest on.')));
        var list = h('ul', { class: 'pgx-endpoints' });
        if (c.info) { list.appendChild(endpointRow('MCP endpoint', ep.mcp, 'Streamable HTTP. Serves the 2026-07-28 revision and older clients. Public tools need no sign-in.')); list.appendChild(endpointRow('HTTP API description (OpenAPI)', ep.openapi)); list.appendChild(endpointRow('Search API', ep.search + 'your question')); }
        list.appendChild(endpointRow('llms.txt', ep.llms, 'A short map of the site for AI crawlers. A community convention; ChatGPT and Claude are not documented to read it.'));
        list.appendChild(endpointRow('Full knowledge pack (Markdown)', ep.pack, 'Every page in one file. Download it and attach it to any AI chat that accepts files.'));
        el.appendChild(h('section', { class: 'pgx-card', 'aria-labelledby': 'pgx-ep-h' }, h('h2', { id: 'pgx-ep-h' }, 'Your addresses'), list));
        if (c.info) el.appendChild(h('section', { class: 'pgx-card', 'aria-labelledby': 'pgx-test-h' }, h('h2', { id: 'pgx-test-h' }, 'Check the endpoint'), testPanel(ep)));
        el.appendChild(tokenPanel(state, renderTools));
        el.appendChild(h('h2', { id: 'pgx-tools-h' }, 'Set it up in your tool'));
        el.appendChild(toolsHost);
        renderTools();
      });
    },
  };
})(window);
