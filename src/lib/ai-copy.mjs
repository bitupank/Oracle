// Copy for the "AI & knowledge" and "Radar" pages. Plain language; statements here must match what the code does.
export const table = (label, head, rows) =>
  `<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table class="data"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
export const section = (id, title, body) => `<section aria-labelledby="${id}"><h2 id="${id}">${title}</h2>${body}</section>`;
export const callout = (tone, label, text) => `<div class="callout callout--${tone}" role="note"><p><span class="callout__label">${label}</span> ${text}</p></div>`;

const hubAfter = [
  section('h-modes', 'Three ways to run the Oracle', table('Ways to run the Oracle', ['Way', 'How', 'What works'], [
    ['Open the files', 'Double-click <code>index.html</code> in the built site folder. Nothing to install. Works offline.', 'Reading, search, calculators and prototypes. AI chat with your own key when your AI provider allows calls from a browser. Documents you upload or paste stay in this browser. The radar shows the snapshot taken at the last build.'],
    ['Run the server on your computer', 'Run <code>node server/index.mjs --local-admin</code>. Needs Node.js 20 or newer. No packages to install.', 'Everything above, plus: fetching links for you (even pages behind a login), refreshing them on a schedule, live radar, local models without browser limits, and PDF export. With <code>--local-admin</code> you are the admin and need no login. Nobody else can reach it unless you choose so.'],
    ['Host it on a domain', 'Static hosting works for reading and the built-in model. Use the server (Node or Docker) for shared features.', 'Visitors read and use the built-in AI without signing in. Each device runs the model.'],
  ])),
  section('h-login', 'Who needs to log in, and for what', table('Login rules', ['You want to', 'Login needed?'], [
    ['Read every page, search, use the calculators and prototypes', 'No.'],
    ['Ask the built-in AI to explain a passage or summarize a note', 'No. Load the Oracle on localhost or HTTPS. The model runs in your browser.'],
    ['Add documents or links to your own browser', 'No.'],
    ['Chat with an AI using your own key', 'Only the key from your AI provider. Nothing is created on the Oracle.'],
    ['Use AI keys, shared knowledge and link refresh held by your team’s Oracle server', 'Yes. Sign in with your company account (SSO) or an admin token.'],
    ['Plug the Oracle into ChatGPT, Claude, Copilot or Cursor', 'Not for the public pages. A token if you expose shared knowledge.'],
  ])),
].join('');

const chatAfter = [
  section('h-how', 'How an answer is made', `<ol class="steps"><li><strong>Find.</strong> Your question is searched in the built-in Oracle pages, in the documents and links you added, in shared knowledge (if the server has any) and in recent radar items.</li><li><strong>Number.</strong> The best passages become numbered sources.</li><li><strong>Ask.</strong> Your AI gets the question and only those sources, with a rule to cite them as [1], [2] and to say so when the sources do not contain the answer.</li><li><strong>Check.</strong> Click a number to see the passage and open the page. Anything the AI says without a number is general knowledge, not from the Oracle.</li></ol>`),
  callout('blue', 'Built-in AI or search only', 'The included Qwen model runs on your device. Your first question loads about 398 MB from this Oracle, not from an AI service. For matching passages without loading the model, choose Search only.'),
  callout('orange', 'Be careful', 'AI can still misread a source. Rules and figures change and carry an as-of date. This is design and research support, not financial, legal or tax advice.'),
].join('');

const connectAfter = [
  section('h-ways', 'The ways to connect, and what each one needs', table('Ways to connect an AI', ['Way', 'What you do', 'Works from'], [
    ['Built-in AI', 'Nothing to connect. Open AI chat and ask a short question. Your device runs the included Qwen model.', 'This Oracle on localhost or HTTPS. No AI account, API key, GPU or separate model app.'],
    ['API key', 'Paste a key from OpenAI, Anthropic, Google Gemini, Azure OpenAI, OpenRouter or any OpenAI-compatible host. Usage is billed to your account with that provider.', 'This browser, directly to the provider. Needs the provider to allow browser calls, or the Oracle server relays it.'],
    ['OpenRouter sign-in', 'Click once, approve, and a key is created for you.', 'This browser, when the Oracle is served over https or from localhost.'],
    ['Microsoft sign-in for Azure OpenAI', 'Enter your tenant, app and endpoint once, then sign in with your Microsoft work account.', 'This browser. Needs an app registration in your tenant.'],
    ['Local models', 'Run Ollama or LM Studio and point the Oracle at it. No key, nothing leaves your computer.', 'This browser or the Oracle server on the same machine.'],
    ['Oracle sign-in (SSO)', 'Sign in to a team Oracle server. The server holds the AI keys, so you never paste one.', 'The Oracle server.'],
  ])),
  callout('orange', 'What does not work', 'A ChatGPT or Claude consumer subscription cannot be used to sign in here. Those apps do not offer other websites a way to use your subscription. API access is a separate account with its own billing. The connect screen links to the right place for each provider.'),
  callout('grey', 'Where your key lives', 'By default a key is kept only until you close the tab. You can keep it on this device, or on this device encrypted with a passphrase only you know. Keys are never added to the pages, to reports or to chats you export.'),
].join('');

export const PAGES_A = [
  {
    route: 'ai/index.html', cat: 'ai', mount: 'hub', nav: false, order: 0, icon: 'chat', title: 'AI & knowledge',
    lede: 'Ask the built-in AI about an Oracle page or a document you add. It writes answers on your device, without an account or API key. Other AI connections are optional.',
    summary: 'Power the Oracle with ChatGPT, Claude, Gemini, Azure OpenAI or local models: chat with citations, your own knowledge sources with scheduled refresh, downloadable reports, MCP plug-in, offline and hosted modes.',
    keywords: 'ai chat chatgpt openai claude anthropic gemini azure openai openrouter ollama llm connect login sso api key knowledge upload link refresh report download mcp offline host',
    cards: [
      { href: 'ai/chat.html', icon: 'chat', title: 'AI chat', text: 'Ask anything. Answers cite Oracle pages and your own sources.', cta: 'Open the chat' },
      { href: 'ai/connect.html', icon: 'key', title: 'Connect an AI', text: 'API keys, OpenRouter, Microsoft sign-in, local models and team SSO.', cta: 'Connect' },
      { href: 'ai/knowledge.html', icon: 'database', title: 'Your knowledge', text: 'Upload documents, add links (even behind a login), refresh on a schedule.', cta: 'Add knowledge' },
      { href: 'ai/reports.html', icon: 'file', title: 'Reports', text: 'Turn any chat into a Word, PDF, HTML or Markdown report.', cta: 'Make a report' },
      { href: 'ai/plug-in.html', icon: 'plug', title: 'Plug into other AI tools', text: 'Use the Oracle inside ChatGPT, Claude, Copilot, Cursor and VS Code.', cta: 'See how' },
      { href: 'radar/index.html', icon: 'radar', tone: 'orange', title: 'Radar', text: 'Live news and competitor, regulation and design signals.', cta: 'Open the radar' },
    ],
    after: hubAfter, listArticles: true,
    questions: [
      { q: 'Do I need to log in to use the Oracle?', a: 'No. Reading, search, calculators and the built-in AI need no login. Signing in is for shared server features.' },
      { q: 'Can I run the Oracle offline?', a: 'Yes. Unzip the portable Oracle and run its local start script. The model and runtime are included. Double-clicking an HTML file gives you reading and passage search, not on-device generation.' },
      { q: 'Can I use my ChatGPT or Claude subscription to sign in?', a: 'No. Those consumer subscriptions cannot be used by other websites. Use an API key from the provider, OpenRouter sign-in, Azure OpenAI with Microsoft sign-in, a local model, or a team Oracle server that holds the keys.' },
    ],
  },
  {
    route: 'ai/chat.html', cat: 'ai', mount: 'chat', order: 1, icon: 'chat', title: 'AI chat',
    lede: 'Ask in your own words. Answers come from the Oracle’s pages and your own sources, with numbered citations you can click.',
    summary: 'Full-page AI chat with citations, history, attachments and one-click reports. Works without an AI connected by showing the best passages.',
    keywords: 'chat ai ask question citations sources conversation history attach file report',
    after: chatAfter,
  },
  {
    route: 'ai/connect.html', cat: 'ai', mount: 'connect', order: 2, icon: 'key', title: 'Connect an AI',
    lede: 'The built-in model needs no connection. Use this page to switch modes or add another AI if you prefer.',
    summary: 'Connect OpenAI, Anthropic Claude, Google Gemini, Azure OpenAI (Microsoft sign-in), OpenRouter (sign-in), local models or a team SSO server. Honest about what logins exist.',
    keywords: 'connect ai login sso oauth api key openai anthropic claude gemini azure entra openrouter ollama lm studio local model passphrase byok',
    after: connectAfter,
  },
];
