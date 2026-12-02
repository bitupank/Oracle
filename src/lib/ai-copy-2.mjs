// Copy for the knowledge, reports, plug-in and radar pages.
import { table, section, callout } from './ai-copy.mjs';

const knowledgeAfter = [
  section('h-kinds', 'What you can add', table('Kinds of source, with examples and notes', ['Kind', 'Examples', 'Notes'], [
    ['Files', 'PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), CSV, JSON, XML, Markdown, HTML, text, subtitles (.vtt, .srt)', 'Text is read in your browser or on the server. A scanned PDF with no selectable text cannot be read. Run OCR first.'],
    ['Links', 'Web pages, documents, feeds, Google Docs and Sheets shared by link, GitHub files', 'Public links work from the server. In a browser alone, the site must allow other sites to read it, which most do not.'],
    ['Links behind a login', 'Intranet pages, SharePoint and OneDrive, private APIs', 'On the Oracle server, add a token, user name and password, a header, a cookie or app credentials. Without a server, use the clipper or upload the file.'],
    ['Pasted text and clips', 'Notes, meeting minutes, a page you were signed in to', 'The clipper bookmarklet sends the page you are looking at to the Oracle, so it works for anything you can open yourself.'],
  ])),
  section('h-refresh', 'How refresh works', `<p>Each link can refresh by hand or on a schedule (at most every 15 minutes). The Oracle asks the site whether anything changed, reads it again only if so, and keeps a short history of what changed and when. A link that fails keeps its last good copy and is retried with growing gaps.</p><ul><li><strong>In the browser:</strong> links refresh when you open this page and every few minutes while it stays open.</li><li><strong>On the server:</strong> a background scheduler refreshes links and the radar even when nobody has the page open.</li></ul>`),
  callout('grey', 'Where it is stored', 'Browser knowledge lives in this browser only (IndexedDB). Shared knowledge lives on the Oracle server and is visible to people who sign in. Nothing is sent to an AI until you ask a question, and then only the few passages that match it.'),
].join('');

const reportsAfter = [
  section('h-formats', 'Formats', table('Report formats', ['Format', 'Good for', 'Notes'], [
    ['Word (.docx)', 'Editing and sharing with colleagues', 'Headings, lists, tables, links and sources are kept.'],
    ['PDF', 'Reading and printing', 'Made by your browser’s print dialog from the HTML report. The server can also make one when it has Chrome, Edge or Chromium.'],
    ['HTML', 'Sending as one file', 'Self-contained. No external requests.'],
    ['Markdown and text', 'Notes tools and version control', 'Plain files.'],
    ['JSON', 'Other tools', 'The conversation, the sources and the settings used.'],
  ])),
  callout('orange', 'Check before you share', 'Reports say they were written with AI and list their sources. Check anything that matters against the cited page, because figures and rules change.'),
].join('');

const pluginAfter = [
  section('h-what', 'What “plug in” means here', `<p>The Oracle can be used <em>from inside</em> other AI tools. It offers a standard MCP endpoint (the Model Context Protocol), a plain HTTP API and a text index, so a tool can search the Oracle and read its pages while you work in ChatGPT, Claude, Copilot, Cursor or VS Code.</p>`),
  callout('orange', 'Know the limits', 'ChatGPT and Claude.ai call from their own cloud, so the Oracle must be reachable on a public https address, or through a tunnel. ChatGPT custom connectors cannot send a static token; they accept no sign-in or OAuth. Tools that can send a header (Claude Code, VS Code, GitHub Copilot CLI, Cursor, Copilot Studio) can use a token to reach private shared knowledge.'),
].join('');

const radarAfter = [
  section('h-radar', 'What the radar is, and is not', `<p>The radar collects headlines from sources you can see and change: company and competitor news, regulators, property and mortgage press, app store release notes and design-system updates. It stores titles, links, dates and short summaries, never full articles. Each item says where it came from.</p><ul><li><strong>Live</strong> when the Oracle server runs: it checks sources on a schedule.</li><li><strong>Snapshot</strong> when you open the plain files: it shows what was collected at build time and says when.</li></ul>`),
  callout('blue', 'Fact-oriented by design', 'Use “Ask AI about this” to get a short explanation with the Oracle’s own pages beside it, or “Save to knowledge” to keep an item for later. Treat a headline as a lead, then open the source.'),
].join('');

export const PAGES_B = [
  {
    route: 'ai/knowledge.html', cat: 'ai', mount: 'knowledge', order: 3, icon: 'database', title: 'Your knowledge sources',
    lede: 'Add documents and links the Oracle should know about. They are searched together with the built-in pages and cited in answers.',
    summary: 'Upload files or add links (public or behind a login), keep them fresh on a schedule, and see exactly what changed. Stored in your browser or shared on the server.',
    keywords: 'knowledge sources upload pdf docx pptx xlsx link url refresh schedule login credentials sharepoint clipper bookmarklet',
    after: knowledgeAfter,
  },
  {
    route: 'ai/reports.html', cat: 'ai', mount: 'reports', order: 4, icon: 'file', title: 'Reports',
    lede: 'Generate a report from a template or from any chat, edit it, and download it as Word, PDF, HTML, Markdown, text or JSON.',
    summary: 'Downloadable reports from chats and templates: competitor brief, loan tool design brief, country comparison, persona brief, regulation digest, radar digest.',
    keywords: 'report download docx word pdf html markdown json export chat template brief digest',
    after: reportsAfter,
  },
  {
    route: 'ai/plug-in.html', cat: 'ai', mount: 'plug-in', order: 5, icon: 'plug', title: 'Plug the Oracle into other AI tools',
    lede: 'Use the Oracle from ChatGPT, Claude, GitHub Copilot, Cursor, VS Code and more, through MCP, a plain HTTP API or a text index.',
    summary: 'MCP endpoint, OpenAPI description, llms.txt and a full-text knowledge pack, with copy-paste setup for ChatGPT, Claude, Claude Code, VS Code, Copilot and Cursor.',
    keywords: 'mcp model context protocol plug in chatgpt claude copilot cursor vscode openapi llms.txt connector token endpoint',
    after: pluginAfter,
  },
  {
    route: 'radar/index.html', cat: 'radar', mount: 'radar', nav: false, order: 0, icon: 'radar', title: 'Radar',
    lede: 'News, competitor moves, regulation changes and design signals that matter to PropertyGuru and its markets, with the source on every item.',
    summary: 'Live feed of competitor, regulation, market and design signals with filters, save-to-knowledge, ask-AI and AI briefs.',
    keywords: 'radar news live competitor updates regulation market design feed watchlist rss alerts latest',
    after: radarAfter,
    questions: [
      { q: 'Does the Oracle show live news?', a: 'When the Oracle server runs, the radar checks its sources on a schedule and shows the latest headlines with links. When you open the plain files it shows the snapshot taken at the last build and says when.' },
    ],
  },
  {
    route: 'radar/sources.html', cat: 'radar', mount: 'radar-sources', order: 1, icon: 'link', title: 'Radar watchlist',
    lede: 'See what the radar watches. Switch sources on or off, or add your own feed, news search, app or web page.',
    summary: 'Preset and custom radar sources: RSS and Atom feeds, Google News searches, app store release notes and page watchers.',
    keywords: 'radar sources watchlist rss atom google news app store release notes page watch add source',
  },
  {
    route: 'radar/briefs.html', cat: 'radar', mount: 'radar-briefs', order: 2, icon: 'newspaper', title: 'Radar briefs',
    lede: 'AI summaries of what changed, saved as reports you can download.',
    summary: 'Generate and keep weekly or on-demand briefs from radar items, with sources.',
    keywords: 'radar brief digest weekly summary ai report',
  },
];
