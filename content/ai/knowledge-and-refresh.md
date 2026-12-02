---
title: "Your knowledge sources: what you can add and how refresh works"
category: ai
slug: knowledge-and-refresh
order: 2
summary: "Add documents, links (including pages behind a login) and pasted text. How they are read, chunked and searched, how scheduled refresh detects changes, and the difference between browser-only and shared knowledge."
tags: [knowledge, upload, pdf, docx, link, refresh, schedule, credentials, sharepoint, google docs, clipper, bookmarklet]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: high
---

## In one minute

- **You can add files, links and pasted text.** Files: PDF, Word, PowerPoint, Excel, CSV, JSON, XML, Markdown, HTML, text and subtitle files. Links: web pages, documents and feeds. They are searched together with the built-in Oracle pages and cited in answers.
- **There are two places to keep them.** In **this browser** needs no login and no server. **Shared on the server** needs the Oracle server and a signed-in member, and everyone who signs in can use it.
- **Links can refresh on a schedule,** as often as every 15 minutes. The Oracle asks the site whether anything changed, re-reads only when it did, and keeps a history of the last twenty checks.
- **Pages behind a login are possible on the server.** Give a link a token, a user name and password, a header, a cookie or app credentials, and the server fetches it for you. A browser alone cannot, because most sites do not let other sites read them.
- **A scanned PDF cannot be read.** The Oracle reads text that is in the file. A scan is a picture of text, so run OCR on it first.

## What you can add

| Kind | Examples | What to know |
| --- | --- | --- |
| Files | PDF, `.docx`, `.pptx`, `.xlsx`, CSV, JSON, XML, Markdown, HTML, text, `.vtt`, `.srt` | The text is read on your computer (or on the server for shared knowledge). Encrypted PDFs and scans are refused with a clear message. |
| Public links | News, documentation, a PDF at a web address | Fetched by the server. A browser alone can read a link only if the site allows other sites to. |
| Share links | Google Docs, Sheets (first sheet only) and Slides, GitHub files, Dropbox links | The server turns the share link into a download of the text or CSV. Google exports a Sheet as CSV for its first sheet only.[^google-export] |
| Links behind a login | Intranet pages, SharePoint and OneDrive files, private APIs | Needs the server and credentials (see below). |
| Pasted text and clips | Meeting notes, a page you were signed in to | The clipper bookmarklet sends the page you are looking at, so it works for anything you can open yourself. |

## How a source becomes searchable

1. **Read.** The file or page is turned into plain text. Headings, lists and tables keep their shape as simple text, and web page menus, footers and scripts are dropped.
2. **Split.** The text is cut into pieces of about 900 characters with a little overlap, at paragraph and sentence boundaries. Thai, Vietnamese and other languages are split at word boundaries, so a word is never cut in half.
3. **Index.** Each piece goes into a search index that ignores accents (so "tiếng việt" is found by "tieng viet") and matches word starts as you type.
4. **Cite.** When a question matches a piece, it can become a numbered source in the answer, with the title, heading and page where known.

## How refresh works

For each link you choose manual refresh, or every hour, six hours, day or week (never less than 15 minutes and never more than 30 days). When a refresh runs:

- The Oracle sends the site the version it already has, using the standard conditional request headers. If the site answers "not modified", nothing is downloaded again.[^http-semantics]
- If the page changed, the text is read again. If the text is identical (many pages change ads or timestamps only), the Oracle records "fetched again; the text is identical" and keeps the old index.
- If it really changed, the new text replaces the old and the history says "New content found and re-indexed".
- If the link fails, the last good copy stays. The Oracle tries again after a longer wait each time, up to a day, and shows the plain-language reason on the source.

**In the browser,** refresh happens when you open the Knowledge page and every few minutes while it stays open. **On the server,** a background scheduler refreshes links and the radar even when nobody has a page open.

## Links that need a login

On the server, each link can carry its own sign-in. The server keeps the secret encrypted on its disk and never sends it back to the browser.

| Type | Use it for |
| --- | --- |
| Bearer token | Most APIs and many internal tools |
| User name and password | Sites that use basic authentication |
| Custom header | A key in a header such as `X-Api-Key` |
| Cookie | A site that accepts a session cookie you copy from your browser |
| Query parameter | A key in the address |
| App credentials (client credentials) | Services that issue tokens to apps; the server fetches and renews the token itself |
| SharePoint or OneDrive share link with a Graph token | The server converts the sharing link to the form Microsoft Graph accepts and reads the file with your token[^graph-shares] |

If a site refuses because it needs a login, the source shows "blocked" with advice: add credentials, use the clipper while signed in, or upload the file.

**Safety rules the server follows.** It does not send your credentials to another site if a link redirects there, and it sends them only over `https://` (plain `http://` only to internal hosts, and only when the admin allows private addresses). It refuses addresses on private networks unless the admin allows it, so a shared server cannot be used to probe an internal network, and it refuses a link that leads back to the Oracle server itself.[^ssrf] A custom header cannot use a name that servers read to identify a caller, such as `X-Forwarded-User`. An address that contains a user name or password is refused: use the sign-in options instead. The person who manages sources sees the address they typed, but read-only visitors and AI tools see only the site and path of a link (never its query string or fragment), and only the site for a link that needs a sign-in. For feeds and watched pages the server also reads the site's `robots.txt` and follows it.[^rfc9309]

Each file or page is read in a separate worker with a time limit (60 seconds by default) and a memory limit, only a few at a time, so one huge file cannot slow the server for everyone. A file that goes over a limit, or holds more than 10 million characters of text (several thousand pages), is refused with a plain message and nothing is stored; if the server is busy reading other files it asks you to try again in a minute.

## The clipper: any page you can open

Drag the "Add to Oracle" bookmarklet to your bookmarks bar. On a page you are signed in to, click it. The page's text (or your selection) opens in the Oracle's Knowledge page, where you confirm and add it. Nothing is sent anywhere else. It needs the Oracle to be served over http or https, not opened as a file.

## Where it is stored

| Place | Stored in | Who can use it |
| --- | --- | --- |
| This browser | The browser's own database (IndexedDB) | Only you, on this browser profile |
| Shared on the server | The server's data folder, with credentials encrypted | People who sign in, unless the admin makes it public |

## What most people miss

- **A refresh schedule is a promise to a website.** Do not point hundreds of sources at one small site at a short interval.
- **"Identical text" is normal.** Many pages refresh daily without any real change. The history shows the difference between a fetch and a change.
- **Browser storage can be cleared.** Browsers may delete site data when disk space is low. Use "Export backup" on the Knowledge page for anything you cannot re-add.
- **Share the findings, not the secrets.** Shared sources are visible to everyone who can sign in. Put sensitive documents in your own browser instead.

## Questions this page answers

- What file types can I add to the Oracle?
- Can the Oracle read pages that need a login?
- How often can a link refresh, and how does it know something changed?
- What is the difference between browser knowledge and shared knowledge?
- Why can't it read my scanned PDF?
- How do I add a page I can only see when signed in?
- Are my passwords for linked sites safe?
- Does the Oracle respect robots.txt?

[^google-export]: Google — Export MIME types for Google Workspace documents: text, CSV (first sheet only) and more (read 2 Dec 2026). https://developers.google.com/workspace/drive/api/guides/ref-export-formats
[^http-semantics]: IETF — RFC 9110, HTTP Semantics: conditional requests (read 2 Dec 2026). https://www.rfc-editor.org/rfc/rfc9110.html
[^graph-shares]: Microsoft — Access shared items with Microsoft Graph: transforming a sharing URL into a sharing token (read 2 Dec 2026). https://learn.microsoft.com/en-us/graph/api/shares-get?view=graph-rest-1.0
[^ssrf]: OWASP — Server-Side Request Forgery Prevention Cheat Sheet (read 2 Dec 2026). https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
[^rfc9309]: IETF — RFC 9309, Robots Exclusion Protocol (read 2 Dec 2026). https://www.rfc-editor.org/rfc/rfc9309
