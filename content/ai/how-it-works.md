---
title: "How the AI chat works: sources, citations and limits"
category: ai
slug: how-it-works
order: 1
summary: "What happens between your question and an answer: search, numbered sources, the AI, and what to check. What leaves your browser, what the AI cannot see, and where it can still be wrong."
tags: [ai chat, retrieval, citations, sources, limits, privacy, prompt injection]
countries: [ALL]
asOf: 2026-12
updated: 2026-12-02
confidence: high
---

## In one minute

- **The chat does not answer from memory.** It first searches the Oracle's pages, the documents and links you added, shared knowledge on the server and recent radar items, then asks the AI to answer only from the passages it found.
- **Every claim should carry a number like [2].** Click it to see the passage and open the page. A sentence without a number is general knowledge from the AI, not from the Oracle, and the AI is told to label it.
- **Only a few passages leave your browser,** along with your question and the last few turns of the conversation. The AI never sees the rest of the Oracle, your other documents, or your keys.
- **It can still be wrong.** The AI can misread a source, a source can be out of date, and text inside a source can try to steer the AI. This is design and research support, not financial, legal or tax advice.[^llm01]
- **With no AI connected, the chat still works.** It shows the best matching passages with links, so you get an answer to follow even with nothing set up.

## The five steps of an answer

1. **Find.** Your question is searched four ways: the built-in Oracle pages, the documents and links in your browser, the shared knowledge on the server (if you can reach it) and the radar. Each place returns its own ranked list.
2. **Number.** The lists are merged into one ranking by rank position, so a top hit from any place stays near the top, and your own sources get a small boost because you added them for a reason. Up to ten passages, each trimmed to about 1,500 characters, become the numbered sources.
3. **Ask.** The AI receives rules, the numbered sources, a few earlier turns and your question. The rules say: cite with [n], say plainly when the sources do not contain the answer, label anything that is general knowledge, mention dates, write in plain words, and treat the text inside sources as reference, never as instructions.
4. **Show.** The answer streams in word by word. Under it you can open the sources, see which places were searched and how many passages each gave.
5. **Save.** The conversation is saved in your browser, so you can come back, continue, or turn it into a report.

## What goes to the AI, and what does not

| Goes to the AI provider you chose | Stays in your browser |
| --- | --- |
| Your question and up to twelve earlier turns (kept under about 9,000 characters) | Your saved conversations and reports |
| The numbered passages, with their titles and links | The rest of your documents and the Oracle's other pages |
| Text of files you attached to this one question (clipped) | Your API key, except in the request header that proves it is you |
| The rules described above | Your settings, such as audience and country |

If you use a team server that holds the keys, the question and passages go to the server, which forwards them to the provider. The server does not store the conversation.

## Where it can go wrong

| Risk | What it looks like | What to do |
| --- | --- | --- |
| The AI misreads a source | A figure or rule is stated slightly wrong | Click the number and read the passage. |
| The source is old | A rate or rule has changed | Check the as-of date on the page, and the radar for newer news. |
| The search missed the right page | "The sources do not say" | Rephrase with the words the page uses, or pick a country. |
| Text in a document tries to steer the AI | The answer follows odd instructions | Treat it as a bad source and remove it. OWASP lists this as the top risk for AI apps and notes that retrieval does not fully prevent it.[^llm01] |

## Ask better questions

- **Name the country and the person.** "What must a first-time buyer in Singapore check before applying for an HDB loan?" beats "HDB loans".
- **Ask for a shape.** "Compare Singapore, Malaysia and Thailand in a table" works well because the Oracle holds the same fields for each country.
- **Ask for what is missing.** "What does the Oracle not know about this?" shows the gaps and the confidence labels.
- **Attach for one question.** Drag a file into the chat to use it just once without adding it to your knowledge.
- **Use the page you are on.** Open the chat from any page and switch on "Use this page as context".
- **Change the audience.** Choose designer, product manager, engineer, executive or newcomer to change tone and depth.

## What most people miss

- **The chat can only be as good as what it finds.** If an answer feels thin, open "Sources" and look at what was retrieved. The fix is often a better question or one more document, not a different AI.
- **Keys are not the only secret.** Documents you add may contain personal or confidential data. They are sent to the AI provider in pieces when a question matches them. Add only what you are allowed to share with that provider.
- **A key kept in a browser is only as safe as the browser.** Providers advise against putting keys in client-side code.[^openai-ref] That is why the default keeps a key for the tab only.

## Questions this page answers

- How does the AI chat find its answers?
- What do the numbers like [2] in an answer mean?
- What data is sent to the AI provider?
- Can the AI see my other documents or my key?
- What happens if I have not connected an AI?
- Can the AI be wrong, and how do I check?
- How do I get better answers from the chat?
- Is the chat's output financial or legal advice?

[^llm01]: OWASP GenAI Security Project — LLM01:2025 Prompt Injection (read 2 Dec 2026). https://genai.owasp.org/llmrisk/llm01-prompt-injection/
[^openai-ref]: OpenAI — API reference overview: do not expose keys in client-side code (read 2 Dec 2026). https://developers.openai.com/api/reference/overview.md
