/* PGX.chat: the Oracle's AI chat.
   One component, two homes: a drawer on every page (header button or Alt+A, see pgx-launcher.js) and the full page ai/chat.html.
   A question is searched in the Oracle pages, your knowledge, shared knowledge and the radar (PGX.rag.retrieve), the best passages become
   numbered sources, and the connected AI (PGX.ai.chat) answers from them. With no AI connected the best passages are shown instead.
   Chats are kept in PGX.store ("chats"). Needs PGX.core, PGX.store, PGX.md, PGX.rag, PGX.ai, PGX.kb. PGX.extract (attachments) and
   PGX.reportsUi (export dialog) are loaded only when used.
   Exports: PGX.chat = { openDrawer, closeDrawer, restoreDrawer, mount, chatToReport, renumberCitations } */
(function (root) {
  'use strict';
  const PGX = root.PGX;
  const core = PGX.core;
  const store = PGX.store;
  const h = core.h;
  const doc = root.document;
  PGX.pages = PGX.pages || {};

  const STARTERS = [
    "What is PropertyGuru's business model?",
    'How does a Singapore HDB loan differ from a bank loan?',
    'What should a foreign buyer in Thailand know about owning property?',
    'Which loan rules matter most for a mortgage tool in Malaysia?',
    'Which PropertyGuru screens would a loan tool touch first?',
    'What changed in the last week on the radar?',
  ];
  const KIND_FALLBACK = { oracle: 'Oracle page', mine: 'Your knowledge', shared: 'Shared knowledge', radar: 'Radar item' };
  const KIND_TONE = { oracle: 'info', mine: 'ok', shared: 'ai', radar: 'warn' };
  const SCOPES = [
    { key: 'oracle', label: 'Oracle', title: 'Search the Oracle pages' },
    { key: 'mine', label: 'My knowledge', title: 'Search the files, links and text you added in this browser' },
    { key: 'shared', label: 'Shared', title: 'Search the knowledge shared on the Oracle server' },
    { key: 'radar', label: 'Radar', title: 'Search recent radar items' },
  ];
  const SEARCHED = { oracle: 'Oracle pages', mine: 'your knowledge', shared: 'shared knowledge', radar: 'radar' };
  const AUDIENCE_LABEL = { general: 'Anyone', designer: 'Designers', pm: 'Product managers', engineer: 'Engineers', exec: 'Executives', newcomer: 'Newcomers to property finance' };
  const OPEN_KEY = 'pgx.chat.drawer'; // sessionStorage: '1' while the drawer is open in this tab
  const CHAT_KEY = 'pgx.chat.current'; // sessionStorage: the chat the drawer shows
  const MAX_FILES = 5;
  const MAX_FILE_BYTES = 20 * 1048576;
  const PAGE_CONTEXT_CHARS = 12000;
  const ACCEPT = '.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.html,.htm,.xml,.vtt,.srt';
  const PERSIST = ['id', 'role', 'content', 'at', 'sources', 'used', 'scopes', 'query', 'asOf', 'model', 'via', 'provider', 'connId', 'error', 'errorCode', 'stopped', 'cut', 'noAi', 'why', 'unanswered', 'attachments'];

  // ---------- small helpers ----------
  const isArr = Array.isArray;
  const now = () => new Date().toISOString();
  let seq = 0;
  const nextId = (p) => 'pgx-chat-' + p + '-' + (++seq);
  const snapshot = (o) => JSON.parse(JSON.stringify(o));
  const ss = {
    get(k) { try { return root.sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { root.sessionStorage.setItem(k, v); } catch (e) { /* private mode: the state is simply not remembered */ } },
  };
  function clip(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s;
  }
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const kindLabel = (k) => ((PGX.rag && PGX.rag.KIND_LABEL) || KIND_FALLBACK)[k] || KIND_FALLBACK[k] || 'Source';
  const srcLabel = (s) => String(s.title || 'Untitled') + (s.heading ? ' > ' + s.heading : '');
  // Oracle pages keep a path relative to the site root, which also works from files and under a base path.
  function hrefFor(s) {
    if (s.path) return core.root + s.path;
    return /^https?:\/\//i.test(String(s.url || '')) ? s.url : '';
  }
  function siteAsOf() {
    const el = doc.querySelector('.site-footer .inner > div');
    const m = el && /knowledge as of\s+([^.]+)/i.exec(el.textContent || '');
    return m ? m[1].trim() : '';
  }
  function starters() {
    const s = root.PG_INDEX && root.PG_INDEX.starters;
    const list = isArr(s) ? s.map((x) => (typeof x === 'string' ? x : x && x.q)).filter(Boolean).slice(0, 6) : [];
    return list.length ? list : STARTERS;
  }
  const blankChat = () => ({ id: core.uid('chat'), title: 'New chat', createdAt: now(), updatedAt: now(), messages: [], settings: {} });
  const titleFrom = (text) => clip(text, 60) || 'New chat';
  const plainMsg = (m) => { const o = {}; PERSIST.forEach((k) => { if (m[k] !== undefined) o[k] = m[k]; }); return o; };
  const live = (m) => Boolean(m._ui && (m._ui.phase === 'searching' || m._ui.phase === 'writing'));

  // ---------- icons: 24px stroke paths built with DOM calls (no HTML parsing) ----------
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    spark: ['M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'],
    plus: ['M12 5v14M5 12h14'],
    history: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4.5v4h4', 'M12 8v4.5l3 1.8'],
    external: ['M14 4.5h5.5V10', 'M19.5 4.5L11 13', 'M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10'],
    x: ['M6 6l12 12M18 6L6 18'],
    paperclip: ['M19.5 11.5l-7.8 7.8a4.6 4.6 0 0 1-6.5-6.5l8.2-8.2a3 3 0 0 1 4.2 4.2l-8 8a1.4 1.4 0 0 1-2-2l7.2-7.2'],
    send: ['M12 19V5', 'M6 11l6-6 6 6'],
    stop: ['M7.5 7.5h9v9h-9z'],
    copy: ['M9 9h10v10H9z', 'M15 9V5H5v10h4'],
    refresh: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'],
    report: ['M7 3.5h7l4 4v13H7z', 'M14 3.5v4h4', 'M10 12h5M10 16h5'],
    download: ['M12 4v10', 'M7.5 10L12 14.5 16.5 10', 'M5 19h14'],
    chevron: ['M6 9l6 6 6-6'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    trash: ['M5 7h14', 'M10 7V4.5h4V7', 'M7 7l.8 12.5h8.4L17 7', 'M10 11v5M14 11v5'],
    sliders: ['M4 8h8M16 8h4M12 6v4', 'M4 16h3M11 16h9M7 14v4'],
    file: ['M7 3.5h7l4 4v13H7z', 'M14 3.5v4h4'],
    down: ['M12 5v14', 'M6.5 13.5L12 19l5.5-5.5'],
    arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
    alert: ['M12 4.5l9 15.5H3z', 'M12 10v4.5M12 17.2v.3'],
  };
  function icon(name, size) {
    const s = doc.createElementNS(SVG_NS, 'svg');
    const set = (k, v) => s.setAttribute(k, v);
    set('viewBox', '0 0 24 24'); set('width', size || 18); set('height', size || 18); set('fill', 'none');
    set('stroke', 'currentColor'); set('stroke-width', '1.8'); set('stroke-linecap', 'round'); set('stroke-linejoin', 'round');
    set('aria-hidden', 'true'); set('focusable', 'false'); set('class', 'icon');
    (ICONS[name] || []).forEach((d) => {
      const p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      if (name === 'stop') p.setAttribute('fill', 'currentColor');
      s.appendChild(p);
    });
    return s;
  }
  const ibtn = (name, label, onclick, attrs) => h('button', Object.assign({ type: 'button', class: 'pgx-chat-ibtn', 'aria-label': label, title: label, onclick }, attrs), icon(name, 18));

  // ---------- citations ----------
  // [1], [1][2], [1,2] and [1, 2] outside code. A marker with a number we cannot match is dropped, not left dangling.
  const CITE_RE = /([ \t]*)\[(\d{1,3}(?:\s*[,;]\s*\d{1,3})*)\](?![(:])/g;
  const CODE_SPLIT = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;
  const citeNumbers = (list) => list.split(/\s*[,;]\s*/).map((x) => parseInt(x, 10)).filter((n) => n > 0);
  // map(n) returns the number to show, or a falsy value to drop that citation.
  function mapCites(text, map) {
    const parts = String(text == null ? '' : text).split(CODE_SPLIT);
    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i].replace(CITE_RE, (m, space, list) => {
        const keep = [];
        citeNumbers(list).forEach((n) => { const k = map(n); if (k && keep.indexOf(k) < 0) keep.push(k); });
        return keep.length ? space + keep.map((k) => '[' + k + ']').join('') : '';
      }).replace(/(\[\d+\])(?:\s*\1)+/g, '$1');
    }
    return parts.join('');
  }
  function citedNumbers(text) {
    const out = [];
    mapCites(text, (n) => { out.push(n); return n; });
    return out;
  }
  // The same page or passage seen in two answers is one source.
  function srcKey(s) {
    const docId = s.id && String(s.id).lastIndexOf(':') > 0 ? String(s.id).slice(0, String(s.id).lastIndexOf(':')) : '';
    return [s.kind || '', s.url || docId || s.title || '', s.heading || ''].join('\u0001');
  }
  const byNumber = (m) => {
    const o = {};
    (isArr(m.sources) ? m.sources : []).forEach((s) => { const n = Number(s.n); if (n > 0 && !o[n]) o[n] = s; });
    return o;
  };

  // messages: chat messages in order. Returns { messages, sources } where [n] in every assistant answer is rewritten to one
  // global numbering (first use first), a source cited in two answers keeps one number, and unknown numbers are removed.
  function renumberCitations(messages) {
    const list = [];
    const index = {};
    const entry = (s, cited) => {
      const k = srcKey(s);
      if (!index[k]) {
        index[k] = Object.assign({}, s, { n: list.length + 1 });
        delete index[k].score;
        list.push(index[k]);
      }
      if (cited) index[k].cited = true;
      return index[k];
    };
    const rows = (messages || []).map((m) => ({ m, srcs: m && m.role === 'assistant' ? byNumber(m) : {} }));
    rows.forEach((r) => citedNumbers(r.m.content).forEach((n) => { if (r.srcs[n]) entry(r.srcs[n], true); }));
    rows.forEach((r) => {
      const nums = Object.keys(r.srcs).map(Number).sort((a, b) => a - b);
      if (nums.length && !citedNumbers(r.m.content).some((n) => r.srcs[n])) nums.forEach((n) => entry(r.srcs[n], false)); // an answer with no citations still lists what it was based on
    });
    list.forEach((e) => {
      if (!e.cited) e.note = 'Searched for an answer but not cited in its text.';
      delete e.cited;
    });
    const out = rows.map((r) => {
      if (!r.m || r.m.role !== 'assistant') return Object.assign({}, r.m);
      const content = mapCites(r.m.content, (n) => (r.srcs[n] ? index[srcKey(r.srcs[n])].n : 0));
      const seen = {};
      const nums = citedNumbers(content).filter((n) => !seen[n] && (seen[n] = 1));
      const used = (nums.length ? nums : Object.keys(r.srcs).map((n) => index[srcKey(r.srcs[n])].n)).sort((a, b) => a - b);
      return Object.assign({}, r.m, { content, sources: used.map((n) => list[n - 1]) });
    });
    return { messages: out, sources: list };
  }

  function questionOf(all, msg) {
    for (let j = all.indexOf(msg) - 1; j >= 0; j--) if (all[j].role === 'user') return all[j];
    return null;
  }
  // chat: a chat record. opts: { messageIds?, includeConversation? }. The result goes to PGX.reportsUi.exportDialog.
  function chatToReport(chat, opts) {
    opts = opts || {};
    const all = (chat && chat.messages) || [];
    const wanted = isArr(opts.messageIds) && opts.messageIds.length ? opts.messageIds : null;
    const picked = all.filter((m) => m.role === 'assistant' && String(m.content || '').trim() && !m.error && (!wanted || wanted.indexOf(m.id) >= 0));
    const rn = renumberCitations(picked);
    const body = rn.messages.map((m, i) => {
      if (picked.length === 1) return m.content;
      const q = questionOf(all, picked[i]);
      return '## ' + clip(q ? q.content : 'Answer', 110) + '\n\n' + m.content;
    }).join('\n\n');
    const transcript = [];
    let lastQ = null;
    picked.forEach((p, i) => {
      const q = questionOf(all, p);
      if (q && q !== lastQ) transcript.push({ role: 'user', content: q.content, at: q.at });
      lastQ = q;
      transcript.push({ role: 'assistant', content: rn.messages[i].content, at: p.at });
    });
    const uniq = (k) => picked.map((m) => m[k]).filter((v, i, a) => v && a.indexOf(v) === i);
    const first = wanted && picked.length === 1 ? questionOf(all, picked[0]) : null;
    const report = {
      title: first ? clip(first.content, 80) : (chat && chat.title) || 'AI chat',
      createdAt: PGX.report && PGX.report.localIso ? PGX.report.localIso() : now(),
      markdown: body,
      sources: rn.sources.map((s) => ({ n: s.n, title: srcLabel(s), url: s.url || '', kind: kindLabel(s.kind), note: s.note })),
      meta: { model: uniq('model').join(', '), provider: uniq('provider').join(', ') || (picked.length && picked.every((m) => m.noAi) ? 'No AI connected' : ''), mode: 'chat', asOf: siteAsOf() },
      chatId: chat && chat.id,
    };
    if (opts.includeConversation !== false) { report.messages = transcript; report.includeConversation = opts.includeConversation === true; }
    return report;
  }

  // ---------- the chat component ----------
  function createChat(mode) {
    const drawer = mode === 'drawer';
    const ids = { log: nextId('log'), side: nextId('side'), pop: nextId('pop'), opts: nextId('opts'), ask: nextId('ask'), title: nextId('title') };
    const els = {};
    const refs = new Map(); // message id -> element references
    const selected = new Set(); // answers added to the report
    const cleanup = [];
    let chat = blankChat();
    let saved = [];
    let conns = [];
    let ai = { state: 'none', label: 'No AI connected' };
    let sharedOk = false;
    let busy = false;
    let ctl = null;
    let stopping = false;
    let stick = true;
    let files = [];
    let usePage = false;
    let destroyed = false;
    let loadedIndex = false;
    const pref = (k, d) => core.settings.get('chat.' + k, d);
    const scopeOn = (k) => pref(k, true) !== false;
    function unexpected() { core.toast('Something went wrong. Please try again.', 'error'); }
    // Wraps a handler so a thrown error or a rejected promise becomes a plain message, never an unhandled rejection.
    const guard = (fn) => function () {
      try {
        const r = fn.apply(this, arguments);
        if (r && typeof r.catch === 'function') r.catch(unexpected);
      } catch (e) { unexpected(e); }
    };
    function announce(text) {
      els.live.textContent = '';
      root.setTimeout(() => { els.live.textContent = text; }, 30);
    }
    const field = (label, control) => { const id = nextId('f'); control.id = id; return h('div', { class: 'pgx-field' }, h('label', { for: id }, label), control); };

    function build() {
      els.live = h('div', { class: 'pgx-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

      // header: title and tools, then the connection pill
      els.h2 = h('h2', { class: 'pgx-chat-h', id: ids.title }, drawer ? 'AI chat' : 'New chat');
      els.histBtn = ibtn('history', 'Chat history', guard(() => toggleSide()), { class: 'pgx-chat-ibtn pgx-chat-histbtn', 'aria-expanded': 'false', 'aria-controls': ids.side });
      els.newBtn = ibtn('plus', 'New chat', guard(() => newChat(true)), { class: 'pgx-chat-ibtn pgx-chat-newbtn' });
      els.full = h('a', { class: 'pgx-chat-ibtn', href: core.root + 'ai/chat.html', 'aria-label': 'Open full page', title: 'Open full page' }, icon('external', 18));
      els.close = ibtn('x', 'Close chat', () => PGX.chat.closeDrawer());
      els.head = h('div', { class: 'pgx-chat-head' },
        drawer ? h('span', { class: 'pgx-chat-mark', 'aria-hidden': 'true' }, icon('spark', 18)) : els.histBtn, els.h2,
        h('span', { class: 'pgx-grow' }), els.newBtn, drawer ? els.histBtn : null, drawer ? els.full : null, drawer ? els.close : null);

      els.pillDot = h('span', { class: 'ai-dot', 'aria-hidden': 'true' });
      els.pillLabel = h('span', { class: 'pgx-chat-pill__label' }, 'No AI connected');
      els.pillModel = h('span', { class: 'pgx-chat-pill__model' });
      els.pill = h('button', { type: 'button', class: 'pgx-chat-pill', 'aria-expanded': 'false', 'aria-controls': ids.pop, onclick: guard(() => togglePop()) },
        els.pillDot, h('span', { class: 'pgx-sr' }, 'AI connection: '), els.pillLabel, els.pillModel, icon('chevron', 14));
      els.pop = h('div', { class: 'pgx-chat-pop', id: ids.pop, role: 'group', 'aria-label': 'AI connection', hidden: true });
      els.pillwrap = h('div', { class: 'pgx-chat-pillwrap' }, els.pill, els.pop);
      els.exportAll = h('button', { type: 'button', class: 'pgx-chat-linkbtn', hidden: true, onclick: guard(() => exportMessages(null)) }, icon('download', 16), 'Export chat');
      els.strip = h('div', { class: 'pgx-chat-strip' }, els.pillwrap, els.exportAll);

      // chat history: a column on the full page, a panel over the conversation elsewhere
      els.sideTitle = h('h2', { class: 'pgx-chat-h', tabindex: -1 }, 'Chats');
      els.filter = h('input', { type: 'search', class: 'pgx-input pgx-chat-filter', placeholder: 'Search your chats', 'aria-label': 'Search your chats', hidden: true, oninput: core.debounce(guard(() => paintList()), 120) });
      els.list = h('ul', { class: 'pgx-chat-list' });
      els.listNote = h('p', { class: 'pgx-chat-note', hidden: true });
      els.side = h('div', { class: 'pgx-chat-side', id: ids.side },
        h('div', { class: 'pgx-chat-sidehead' }, els.sideTitle, ibtn('x', 'Close chat history', guard(() => toggleSide(false)), { class: 'pgx-chat-ibtn pgx-chat-sideclose' })),
        h('button', { type: 'button', class: 'btn btn--ghost pgx-chat-newbig', onclick: guard(() => newChat(true)) }, icon('plus', 16), 'New chat'),
        els.filter, els.list, els.listNote);

      // conversation
      els.jump = h('button', { type: 'button', class: 'pgx-chat-jump', hidden: true, onclick: () => scrollEnd(true) }, icon('down', 14), 'Jump to latest');
      els.log = h('div', { class: 'pgx-chat-log', id: ids.log, role: 'log', 'aria-live': 'off', 'aria-label': 'Conversation', tabindex: 0, onscroll: () => { stick = nearBottom(); els.jump.hidden = stick; }, onclick: guard((e) => onLogClick(e)) });
      els.body = h('div', { class: 'pgx-chat-body' }, els.log, els.jump);
      els.trayText = h('span', { class: 'pgx-chat-tray__t' });
      els.tray = h('div', { class: 'pgx-chat-tray', hidden: true }, icon('report', 16), els.trayText, h('span', { class: 'pgx-grow' }),
        h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: guard(() => exportMessages(Array.from(selected))) }, 'Export report'),
        h('button', { type: 'button', class: 'pgx-chat-linkbtn', onclick: () => { selected.clear(); repaintActions(); paintTray(); } }, 'Clear'));

      // composer
      els.attached = h('div', { class: 'pgx-chat-attached', hidden: true });
      els.scopes = h('div', { class: 'pgx-chat-scopes', role: 'group', 'aria-label': 'Where to search' });
      const aud = PGX.rag.AUDIENCES;
      els.audience = h('select', { class: 'pgx-select', onchange: (e) => core.settings.set('chat.audience', e.target.value) },
        Object.keys(aud).map((k) => h('option', { value: k }, AUDIENCE_LABEL[k] || k)));
      els.audience.value = aud[pref('audience', 'general')] !== undefined ? pref('audience', 'general') : 'general';
      const cty = PGX.rag.COUNTRIES;
      els.country = h('select', { class: 'pgx-select', onchange: (e) => core.settings.set('chat.country', e.target.value) },
        Object.keys(cty).map((k) => h('option', { value: k }, cty[k])));
      els.country.value = cty[pref('country', 'all')] !== undefined ? pref('country', 'all') : 'all';
      els.more = h('select', { class: 'pgx-select', onchange: (e) => core.settings.set('chat.maxSources', Number(e.target.value)) },
        [[6, '6 passages (faster)'], [10, '10 passages (default)'], [16, '16 passages (more thorough)']].map((o) => h('option', { value: o[0] }, o[1])));
      els.more.value = String([6, 10, 16].indexOf(Number(pref('maxSources', 10))) >= 0 ? Number(pref('maxSources', 10)) : 10);
      els.opts = h('div', { class: 'pgx-chat-opts', id: ids.opts, hidden: true },
        field('Write for', els.audience), field('Market focus', els.country), field('Sources to use', els.more));
      els.optBtn = h('button', { type: 'button', class: 'pgx-chat-optbtn', 'aria-expanded': 'false', 'aria-controls': ids.opts, onclick: () => toggleOpts() }, icon('sliders', 16), 'Options');
      els.file = h('input', { type: 'file', multiple: true, accept: ACCEPT, hidden: true, tabindex: -1, 'aria-hidden': 'true', onchange: (e) => { guard(addFiles)(e.target.files); e.target.value = ''; } });
      els.attach = ibtn('paperclip', 'Attach files', () => els.file.click(), { class: 'pgx-chat-ibtn pgx-chat-attachbtn', title: 'Attach files to use for this question only' });
      els.ta = h('textarea', { class: 'pgx-chat-ta', id: ids.ask, rows: 1, maxlength: 8000, placeholder: 'Ask about PropertyGuru or home loans', 'aria-label': 'Ask a question', enterkeyhint: 'send', autocomplete: 'off', oninput: () => { autosize(); paintSend(); }, onkeydown: guard((e) => onAskKey(e)), onfocus: () => prefetchIndex() });
      els.send = h('button', { type: 'submit', class: 'btn btn--primary pgx-chat-send' });
      els.box = h('div', { class: 'pgx-chat-box' }, els.ta, h('div', { class: 'pgx-chat-bar' }, els.attach, els.optBtn, h('span', { class: 'pgx-grow' }), els.send));
      els.hint = h('p', { class: 'pgx-chat-hint' }, h('span', { class: 'pgx-chat-hint__keys' }, 'Enter sends, Shift+Enter adds a line. '), 'AI can make mistakes.');
      els.composer = h('form', { class: 'pgx-chat-composer', onsubmit: (e) => { e.preventDefault(); guard(onSubmit)(); } }, els.attached, els.scopes, els.opts, els.box, els.hint, els.file);

      els.main = h('div', { class: 'pgx-chat-main' }, els.head, els.strip, els.body, els.tray, els.composer);
      els.drop = h('div', { class: 'pgx-chat-drop', hidden: true, 'aria-hidden': 'true' }, icon('paperclip', 26), h('p', null, 'Drop files to use them for this question'));
      els.root = h(drawer ? 'div' : 'section', { class: 'pgx-chat pgx-chat--' + mode, 'aria-labelledby': drawer ? null : ids.title }, els.side, els.main, els.drop, els.live);

      let depth = 0;
      const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0;
      els.root.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; els.drop.hidden = false; });
      els.root.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
      els.root.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) els.drop.hidden = true; });
      els.root.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; els.drop.hidden = true; guard(addFiles)(e.dataTransfer.files); });
      els.pillwrap.addEventListener('focusout', (e) => { if (e.relatedTarget && !els.pillwrap.contains(e.relatedTarget)) togglePop(false); });
      els.root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && escape()) e.preventDefault(); }); // Esc closes the innermost open menu or panel first
      els.root.addEventListener('click', (e) => { if (els.side.classList.contains('is-open') && sideIsOverlay() && !els.side.contains(e.target) && !els.histBtn.contains(e.target)) toggleSide(false); }); // a tap outside the history panel closes it
      paintScopes();
      paintSend();
    }

    // ---------- connection pill ----------
    function paintPill() {
      els.pillDot.className = 'ai-dot' + (ai.state === 'ready' ? ' pgx-dot--ready' : ai.state === 'locked' ? ' pgx-dot--warn' : '');
      els.pillLabel.textContent = ai.label;
      els.pillModel.textContent = ai.state === 'ready' && ai.conn && ai.conn.model ? ai.conn.model : '';
      els.pill.title = ai.state === 'ready' ? 'Connected: ' + ai.label + (ai.detail ? ' (' + ai.detail + ')' : '') : ai.state === 'locked' ? 'Your saved keys are locked' : 'No AI connected. The chat still shows the best passages.';
    }
    async function refreshStatus() {
      try {
        const r = await Promise.all([PGX.ai.status(), PGX.ai.list()]);
        ai = r[0];
        conns = r[1];
      } catch (e) { ai = { state: 'none', label: 'No AI connected' }; conns = []; }
      if (destroyed) return;
      paintPill();
      if (!els.pop.hidden) paintPop();
      if (els.empty && els.empty.isConnected && els.empty.dataset.state !== (ai.conn && ai.conn.id || ai.state)) {
        const had = els.empty.contains(doc.activeElement);
        els.empty.replaceWith(emptyState());
        if (had) els.ta.focus();
      }
    }
    function togglePop(open) {
      open = open === undefined ? els.pop.hidden : open;
      if (open) { paintPop(); refreshStatus(); }
      els.pop.hidden = !open;
      els.pill.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function paintPop() {
      const box = els.pop;
      const had = box.contains(doc.activeElement) && doc.activeElement.dataset ? doc.activeElement.dataset.k : ''; // keep the keyboard focus where it was
      box.textContent = '';
      box.appendChild(h('p', { class: 'pgx-chat-pop__t' }, 'AI connection'));
      const active = ai.conn && ai.conn.id;
      if (!conns.length) {
        box.appendChild(h('p', { class: 'pgx-chat-pop__p' }, 'No AI is connected yet. The chat still shows the best matching passages. Connect an AI to get written answers from the same sources.'));
      } else {
        const name = nextId('conn');
        box.appendChild(h('fieldset', { class: 'pgx-chat-radios' }, h('legend', { class: 'pgx-sr' }, 'Choose the AI to use'),
          conns.map((c) => h('label', { class: 'pgx-chat-radio' },
            h('input', { type: 'radio', name, checked: c.id === active, dataset: { k: 'r:' + c.id }, onchange: guard(() => PGX.ai.setActive(c)) }),
            h('span', { class: 'pgx-chat-radio__t' }, h('span', null, c.label || c.type), h('small', null, c.via === 'passages' ? 'Matching passages; no model loaded' : c.via === 'builtin' ? 'Qwen on this device; no API key' : (c.model || 'No model chosen') + ', ' + (c.via === 'server' ? 'through this server' : 'from this browser')))))));
        const cur = conns.filter((c) => c.id === active)[0];
        if (cur && isArr(cur.models) && cur.models.length > 1) {
          const sel = h('select', { class: 'pgx-select', dataset: { k: 'model' }, onchange: guard((e) => PGX.ai.setModel(cur, e.target.value).then(refreshStatus)) },
            cur.models.map((m) => h('option', { value: m.id || m }, m.label || m.id || m)));
          sel.value = cur.model;
          box.appendChild(field('Model', sel));
        }
      }
      if (ai.state === 'locked') {
        box.appendChild(h('p', { class: 'pgx-chat-pop__p' }, 'Your saved keys are locked. Enter your passphrase to use them. The passphrase never leaves this browser.'));
        box.appendChild(unlockForm(() => refreshStatus(), 'Unlock keys'));
      }
      box.appendChild(h('a', { class: 'btn btn--ghost btn--sm', href: core.root + 'ai/connect.html', dataset: { k: 'connect' } }, conns.length ? 'Manage connections' : 'Connect an AI'));
      const back = had && box.querySelector('[data-k="' + root.CSS.escape(had) + '"]');
      if (back) back.focus();
    }
    function unlockForm(done, cta) {
      const id = nextId('pw');
      const eid = nextId('pwerr');
      const input = h('input', { type: 'password', id, class: 'pgx-input', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': eid });
      const err = h('p', { class: 'pgx-error', id: eid, role: 'alert', hidden: true });
      const btn = h('button', { type: 'submit', class: 'btn btn--primary btn--sm' }, cta || 'Unlock');
      return h('form', {
        class: 'pgx-chat-unlock',
        onsubmit: guard(async (e) => {
          e.preventDefault();
          if (!input.value) { err.textContent = 'Enter your passphrase.'; err.hidden = false; input.focus(); return; }
          btn.disabled = true;
          err.hidden = true;
          try {
            await PGX.ai.unlock(input.value);
            input.value = '';
            await done();
          } catch (x) {
            err.textContent = (x && x.message) || 'That passphrase did not work.';
            err.hidden = false;
            input.focus();
          } finally { btn.disabled = false; }
        }),
      }, h('label', { for: id, class: 'pgx-label' }, 'Passphrase'), h('div', { class: 'pgx-chat-unlock__row' }, input, btn), err);
    }

    // ---------- conversation ----------
    function emptyState() {
      const connect = h('a', { class: 'btn btn--ghost btn--sm', href: core.root + 'ai/connect.html' }, 'Connect an AI');
      const where = ai.conn && ai.conn.via;
      const searchChoice = conns.find(c => c.via === 'passages');
      const banner = where === 'builtin'
        ? h('div', { class: 'callout callout--blue pgx-chat-banner' },
          h('p', null, h('strong', null, 'Runs on your device. '), 'Your first question loads the 398 MB model from this Oracle. No AI account, API key or GPU is needed.'),
          searchChoice ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: guard(() => PGX.ai.setActive(searchChoice)) }, 'Use search only') : null)
        : where === 'passages' ? h('p', { class: 'pgx-muted' }, 'Search only. ', ai.detail, ' Change modes in the AI menu above.')
        : ai.state === 'none'
        ? h('div', { class: 'callout callout--blue pgx-chat-banner' },
          h('p', null, h('strong', null, 'No AI is connected. '), 'You still get the best matching passages, with links. Connect an AI for written answers from the same sources.'), connect)
        : ai.state === 'locked'
          ? h('div', { class: 'callout callout--gold pgx-chat-banner' },
            h('p', null, h('strong', null, 'Your saved keys are locked. '), 'Enter your passphrase to get written answers. Until then you get the best passages.'),
            unlockForm(() => refreshStatus(), 'Unlock keys'))
          : null;
      els.empty = h('div', { class: 'pgx-chat-empty' },
        h('div', { class: 'pgx-chat-empty__head' }, h('span', { class: 'pgx-chat-hero', 'aria-hidden': 'true' }, icon('spark', 20)), h('h3', { class: 'pgx-chat-empty__t' }, 'Ask the Oracle')),
        h('p', { class: 'pgx-chat-empty__p' }, drawer
          ? 'Ask in your own words. Answers cite the Oracle pages and your own sources.'
          : 'Pick a question, or type your own below. Every answer lists its sources.'),
        banner,
        h('ul', { class: 'pgx-chat-starters', 'aria-label': 'Example questions' },
          starters().map((q) => h('li', null, h('button', { type: 'button', class: 'pgx-chat-starter', onclick: guard(() => ask(q)) }, h('span', null, q), icon('arrow', 16))))));
      els.empty.dataset.state = ai.conn && ai.conn.id || ai.state;
      return els.empty;
    }
    // The site search index is large, so it is loaded once the person shows interest, and only then replaces the default starters.
    function prefetchIndex() {
      if (loadedIndex || !root.PGOracle || !root.PGOracle.ready) return;
      loadedIndex = true;
      root.setTimeout(() => {
        try {
          root.PGOracle.ready(() => {
            if (!destroyed && els.empty && els.empty.isConnected && !els.empty.contains(doc.activeElement)) els.empty.replaceWith(emptyState());
          });
        } catch (e) { /* the site search is optional */ }
      }, 700);
    }

    function buildUser(m) {
      return h('article', { class: 'pgx-chat-msg pgx-chat-msg--user', dataset: { id: m.id } },
        h('h3', { class: 'pgx-sr' }, 'You said'),
        h('div', { class: 'pgx-chat-bubble' },
          h('p', { class: 'pgx-chat-utext' }, m.content),
          m.attachments && m.attachments.length ? h('ul', { class: 'pgx-chat-ufiles', 'aria-label': 'Attached for this question' }, m.attachments.map((a) => h('li', null, icon('file', 13), a.name))) : null));
    }
    const srcDomId = (m, n) => 'pgx-src-' + m.id + '-' + n;
    const assistantNo = (m) => chat.messages.filter((x) => x.role === 'assistant').indexOf(m) + 1;
    const isLast = (m) => chat.messages[chat.messages.length - 1] === m;

    function mountAssistant(m) {
      const r = {};
      r.label = h('h3', { class: 'pgx-sr' }, 'Oracle AI said');
      r.name = h('span', { class: 'pgx-chat-name' }, 'Oracle AI');
      r.badges = h('span', { class: 'pgx-chat-badges' });
      r.status = h('p', { class: 'pgx-chat-status', hidden: true });
      r.lead = h('div', { class: 'pgx-chat-lead' });
      r.body = h('div', { class: 'pgx-md pgx-chat-md', hidden: true });
      r.notes = h('div', { class: 'pgx-chat-notes' });
      r.src = h('details', { class: 'pgx-chat-sources', hidden: true });
      r.actions = h('div', { class: 'pgx-chat-actions', role: 'group', 'aria-label': 'Answer actions', hidden: true });
      r.el = h('article', { class: 'pgx-chat-msg pgx-chat-msg--assistant', dataset: { id: m.id } }, r.label,
        h('div', { class: 'pgx-chat-who' }, h('span', { class: 'pgx-chat-avatar', 'aria-hidden': 'true' }, icon('spark', 16)), r.name, r.badges),
        r.status, r.lead, r.body, r.notes, r.src, r.actions);
      refs.set(m.id, r);
      paintAssistant(m);
      return r.el;
    }
    function paintAssistant(m) {
      const r = refs.get(m.id);
      if (!r) return;
      const ph = m._ui && m._ui.phase;
      r.el.setAttribute('aria-busy', live(m) ? 'true' : 'false');
      r.label.textContent = m.why === 'search' ? 'Oracle search results' : m.noAi ? (m.why === 'locked' ? 'Oracle said, with the AI locked' : 'Oracle said, with no AI connected') : 'Oracle AI said';
      r.name.textContent = m.noAi ? 'Oracle' : 'Oracle AI';
      r.badges.textContent = '';
      const badge = (tone, text) => r.badges.appendChild(h('span', { class: 'pgx-badge pgx-badge--' + tone }, text));
      if (m.noAi) badge('warn', m.why === 'search' ? 'Search only' : m.why === 'locked' ? 'Keys locked' : 'No AI connected');
      else if (m.model) badge('info', m.model);
      if (m.stopped) badge('warn', 'Stopped');
      if (m.cut) badge('warn', 'Cut short');
      const text = ph === 'searching' ? 'Searching the Oracle\u2026' : ph === 'writing' && !m.content ? (m._ui.progress || 'Writing the answer\u2026') : '';
      r.status.hidden = !text;
      r.status.textContent = '';
      if (text) r.status.append(h('span', { class: 'pgx-chat-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), text);
      paintBody(m);
      paintNotes(m);
      paintSources(m);
      paintActions(m);
    }

    // Markdown arrives as text and is turned into HTML by PGX.md, which escapes everything. That is the only innerHTML in this file.
    function bodyText(m) {
      let t = String(m.content || '');
      if (m.noAi && /^\*\*No AI is connected/.test(t)) { const i = t.indexOf('\n\n'); if (i > 0) t = t.slice(i + 2); } // the call to action is drawn as a note instead
      return t;
    }
    function paintBody(m) {
      const r = refs.get(m.id);
      if (!r) return;
      const text = bodyText(m);
      r.body.hidden = !text.trim();
      if (r.body.hidden) { r.body.textContent = ''; return; }
      const by = byNumber(m);
      const clean = mapCites(text, (n) => (by[n] ? n : 0));
      if (!PGX.md) { r.body.textContent = clean; return; }
      r.body.innerHTML = PGX.md.render(clean, {
        linkTarget: '_blank',
        headingOffset: 3,
        cite: (n) => (by[n] ? { href: hrefFor(by[n]) || '#' + srcDomId(m, n), title: srcLabel(by[n]) } : null),
      });
      tidyMarkdown(r.body, m, by);
    }
    function tidyMarkdown(el, m, by) {
      let prev = 3; // the message label is an h3, so the first heading in an answer is h4 and none skips a level
      el.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((hd) => {
        const level = Number(hd.tagName[1]);
        const want = Math.min(level, prev + 1);
        prev = want;
        if (want === level) return;
        const fix = doc.createElement('h' + want);
        while (hd.firstChild) fix.appendChild(hd.firstChild);
        hd.replaceWith(fix);
      });
      const regions = Array.from(el.querySelectorAll('[role="region"][aria-label]'));
      const total = {};
      const seen = {};
      regions.forEach((x) => { const b = x.getAttribute('aria-label'); total[b] = (total[b] || 0) + 1; });
      regions.forEach((x) => {
        const b = x.getAttribute('aria-label');
        seen[b] = (seen[b] || 0) + 1;
        x.setAttribute('aria-label', b + (total[b] > 1 ? ' ' + seen[b] : '') + ', answer ' + assistantNo(m));
      });
      el.querySelectorAll('a.pg-cite').forEach((a) => {
        const s = by[a.getAttribute('data-n')];
        if (s) a.setAttribute('aria-label', 'Source ' + a.getAttribute('data-n') + ': ' + srcLabel(s) + (a.getAttribute('target') === '_blank' ? ' (opens in a new tab)' : ''));
      });
    }
    let renderTimer = 0;
    function scheduleBody(m) {
      if (renderTimer) return;
      renderTimer = root.setTimeout(() => {
        renderTimer = 0;
        const was = nearBottom();
        paintBody(m);
        if (was) scrollEnd(true);
      }, 80);
    }

    const callout = (tone, title, text, ...more) => h('div', { class: 'callout callout--' + tone + ' pgx-chat-callout' }, h('p', null, h('strong', null, title + ' '), text), more);
    function searchedText(m) {
      if (!m.used) return '';
      const done = [];
      const off = [];
      Object.keys(SEARCHED).forEach((k) => {
        const on = m.scopes ? m.scopes[k] : true;
        if (on == null) return;
        if (on === false) off.push(SEARCHED[k]);
        else done.push(SEARCHED[k] + ' (' + plural(m.used[k] || 0, 'hit') + ')');
      });
      let t = done.length ? 'Searched: ' + done.join(', ') + '.' : 'No sources were searched.';
      if (off.length) t += ' Not searched: ' + off.join(', ') + '.';
      if (m.query) t += ' Search words used: ' + clip(m.query, 120) + '.';
      return t;
    }
    function paintNotes(m) {
      const r = refs.get(m.id);
      r.lead.textContent = '';
      r.notes.textContent = '';
      const lead = (n) => r.lead.appendChild(n); // explains what the answer is, so it comes before the text
      const add = (n) => { if (n) r.notes.appendChild(n); };
      const ph = m._ui && m._ui.phase;
      const link = (label, hash) => h('a', { class: 'btn btn--ghost btn--sm', href: core.root + 'ai/connect.html' + (hash || '') }, label);
      if (m.noAi && m.why === 'locked') lead(callout('blue', 'Your saved keys are locked.', 'This is a list of the best matching passages, not a written answer. Unlock your keys on the Connect page or in the menu at the top, then ask again.'));
      else if (m.why === 'search') lead(callout('blue', 'Search only.', 'These are matching passages. No model was loaded or used for this answer.'));
      else if (m.noAi) lead(callout('blue', 'No AI connected.', 'This is a list of the best matching passages, not a written answer. Connect an AI to get a written answer from the same sources.', link('Connect an AI')));
      if (ph === 'unlock') {
        lead(callout('gold', 'Your saved keys are locked.', 'Enter your passphrase to get a written answer. It never leaves this browser.',
          unlockForm(async () => { await refreshStatus(); const u = userBefore(m); if (u) { els.ta.focus(); generate(m, u, true); } }, 'Unlock and continue'),
          h('button', { type: 'button', class: 'pgx-chat-linkbtn', onclick: guard(() => showPassages(m)) }, 'Show the best passages instead')));
      }
      if (m.error) {
        const fix = m.errorCode === 'missing_key' || m.errorCode === 'no_model' ? link('Fix it on the Connect page', '#saved') : m.errorCode === 'signin_required' ? link('Sign in again', '#oauth') : null;
        add(callout('red', m.content ? 'The answer stopped early.' : 'The answer could not be completed.', m.error,
          h('div', { class: 'pgx-chat-callout__row' }, isLast(m) && !busy ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: guard(() => regenerate()) }, icon('refresh', 14), 'Retry') : null, fix)));
      } else if (m.stopped) {
        add(callout('grey', 'Stopped.', m.content ? 'The answer above is incomplete.' : 'No text was written before you stopped it.'));
      }
      if (m.cut && !m.error) add(callout('gold', 'Cut short.', "The AI stopped because it reached its length limit. Ask it to continue, or ask a narrower question."));
      if (m.via === 'builtin' && !m.error && !m.stopped && !live(m) && m.sources?.length && !m.sources.some(s => m.content.includes('[' + s.n + ']'))) {
        add(h('p', { class: 'pgx-muted' }, 'The model did not cite a passage in this answer. Open Sources to check it.'));
      }
      if (!m.unanswered && !m.noAi && !m.error && !live(m) && ph !== 'unlock' && m.content && m.sources && !m.sources.length) {
        add(callout('gold', 'No sources matched.', "This answer comes from the AI's general knowledge, not from the Oracle. Check it before you rely on it."));
      }
      const searched = searchedText(m);
      if (searched && !live(m) && ph !== 'unlock' && !(m.sources && m.sources.length)) add(h('p', { class: 'pgx-chat-searched' }, searched));
    }
    function paintSources(m) {
      const r = refs.get(m.id);
      const list = (m.sources || []).slice().sort((a, b) => a.n - b.n);
      r.src.hidden = !list.length || live(m);
      r.src.textContent = '';
      if (r.src.hidden) return;
      if (!r.opened) { r.opened = true; if (m.error && !m.content) r.src.open = true; } // with no answer text, the passages are the useful part
      r.src.appendChild(h('summary', null, icon('chevron', 14), 'Sources (' + list.length + ')'));
      r.src.appendChild(h('ul', { class: 'pgx-chat-srclist' }, list.map((s) => {
        const href = hrefFor(s);
        const title = srcLabel(s);
        return h('li', { class: 'pgx-chat-src', id: srcDomId(m, s.n), tabindex: -1 },
          h('div', { class: 'pgx-chat-src__top' }, h('span', { class: 'pgx-chat-src__n' }, h('span', { class: 'pgx-sr' }, 'Source '), String(s.n)), h('span', { class: 'pgx-badge pgx-badge--' + (KIND_TONE[s.kind] || 'info') }, kindLabel(s.kind))),
          href ? h('a', { class: 'pgx-chat-src__title', href, target: '_blank', rel: 'noopener noreferrer' }, title, h('span', { class: 'pgx-sr' }, ' (opens in a new tab)')) : h('span', { class: 'pgx-chat-src__title' }, title),
          s.text ? h('p', { class: 'pgx-chat-src__text' }, clip(s.text, 320)) : null);
      })));
      const note = [searchedText(m), m.asOf && m.scopes && m.scopes.oracle ? 'Oracle pages are current as of ' + m.asOf + '.' : ''].filter(Boolean).join(' ');
      if (note) r.src.appendChild(h('p', { class: 'pgx-chat-searched' }, note));
    }
    function paintActions(m) {
      const r = refs.get(m.id);
      const idle = !live(m) && !(m._ui && m._ui.phase === 'unlock');
      const has = Boolean(String(m.content || '').trim());
      r.actions.textContent = '';
      r.actions.hidden = !idle || !has;
      if (r.actions.hidden) return;
      const mk = (name, label, fn, attrs) => h('button', Object.assign({ type: 'button', class: 'pgx-chat-act', onclick: guard(fn) }, attrs), icon(name, 15), h('span', null, label));
      const copyBtn = mk('copy', 'Copy', () => copyAnswer(m, copyBtn));
      r.actions.appendChild(copyBtn);
      if (isLast(m)) r.actions.appendChild(mk('refresh', 'Regenerate', () => regenerate(), { disabled: busy }));
      const inReport = selected.has(m.id);
      r.actions.appendChild(mk(inReport ? 'check' : 'report', inReport ? 'Added to report' : 'Add to report', () => toggleReport(m), { 'aria-pressed': inReport ? 'true' : 'false' }));
      r.actions.appendChild(mk('download', 'Export', () => exportMessages([m.id])));
    }
    function repaintActions() { chat.messages.forEach((m) => { if (m.role === 'assistant') paintActions(m); }); }
    async function copyAnswer(m, btn) {
      try { await core.copyText(m.content); } catch (e) { core.toast('Could not copy. Select the text and copy it yourself.', 'error'); return; }
      const t = btn.querySelector('span');
      const was = t.textContent;
      t.textContent = 'Copied';
      announce('Answer copied');
      root.setTimeout(() => { t.textContent = was; }, 1800);
    }
    function toggleReport(m) {
      if (selected.has(m.id)) selected.delete(m.id); else selected.add(m.id);
      paintActions(m);
      paintTray();
      announce(selected.has(m.id) ? 'Added to report. ' + plural(selected.size, 'answer') + ' selected.' : 'Removed from report.');
      const b = refs.get(m.id).actions.querySelector('[aria-pressed]');
      if (b) b.focus();
    }
    function paintTray() {
      els.tray.hidden = !selected.size;
      els.trayText.textContent = plural(selected.size, 'answer') + ' in your report';
    }
    const userBefore = (m) => { const i = chat.messages.indexOf(m); return i > 0 && chat.messages[i - 1].role === 'user' ? chat.messages[i - 1] : null; };

    function onLogClick(e) {
      const a = e.target.closest && e.target.closest('a.pg-cite');
      const href = a ? a.getAttribute('href') || '' : '';
      if (href.charAt(0) !== '#') return; // a source with a web address opens in a new tab by itself
      e.preventDefault();
      const target = els.log.querySelector('#' + root.CSS.escape(href.slice(1)));
      if (!target) return;
      const det = target.closest('details');
      if (det) det.open = true;
      els.log.scrollTop += target.getBoundingClientRect().top - els.log.getBoundingClientRect().top - 12;
      target.focus({ preventScroll: true });
      target.classList.add('is-hit');
      root.setTimeout(() => target.classList.remove('is-hit'), 1800);
    }
    const nearBottom = () => els.log.scrollHeight - els.log.scrollTop - els.log.clientHeight < 72;
    function scrollEnd(force) {
      if (!force && !stick) return;
      els.log.scrollTop = els.log.scrollHeight;
      stick = true;
      els.jump.hidden = true;
    }
    // An answer that arrives whole (best passages, an error, a lock prompt) is read from its start, not its end.
    function scrollToMsg(m) {
      const r = refs.get(m.id);
      if (!r) return;
      els.log.scrollTop += r.el.getBoundingClientRect().top - els.log.getBoundingClientRect().top - 12;
      stick = nearBottom();
      els.jump.hidden = stick;
    }
    function updateChrome() {
      const has = chat.messages.length > 0;
      if (!drawer) els.h2.textContent = has ? chat.title : 'New chat';
      els.exportAll.hidden = !chat.messages.some((m) => m.role === 'assistant' && String(m.content || '').trim() && !m.error);
      els.full.href = core.root + 'ai/chat.html' + (has ? '#chat=' + chat.id : '');
      paintTray();
    }
    function paintLog() {
      els.log.textContent = '';
      refs.clear();
      els.empty = null;
      if (!chat.messages.length) els.log.appendChild(emptyState());
      else chat.messages.forEach((m) => els.log.appendChild(m.role === 'user' ? buildUser(m) : mountAssistant(m)));
      updateChrome();
      if (chat.messages.length) scrollEnd(true); else els.log.scrollTop = 0;
    }
    function appendMessage(m) {
      if (els.empty && els.empty.isConnected) { els.log.textContent = ''; els.empty = null; }
      els.log.appendChild(m.role === 'user' ? buildUser(m) : mountAssistant(m));
    }

    // ---------- composer ----------
    function autosize() {
      const t = els.ta;
      if (!t.isConnected) return;
      t.style.height = 'auto';
      const cs = root.getComputedStyle(t);
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const line = parseFloat(cs.lineHeight) || 24;
      const max = line * 8 + pad;
      t.style.height = Math.max(line + pad, Math.min(t.scrollHeight, max)) + 'px';
      t.style.overflowY = t.scrollHeight > max + 1 ? 'auto' : 'hidden';
    }
    function paintSend() {
      const b = els.send;
      const want = busy ? 'stop' : 'send';
      if (b.getAttribute('data-mode') !== want) {
        b.setAttribute('data-mode', want);
        b.textContent = '';
        b.append(icon(busy ? 'stop' : 'send', busy ? 16 : 18), h('span', { class: 'pgx-chat-send__t' }, busy ? 'Stop' : 'Send'));
        b.classList.toggle('is-stop', busy);
      }
      b.disabled = !busy && (!els.ta.value.trim() || files.some((f) => f.status === 'reading'));
    }
    function onAskKey(e) {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return; // not while an input method is composing
      e.preventDefault();
      if (!busy) onSubmit();
    }
    function onSubmit() {
      if (busy) { stop(); return; }
      const text = els.ta.value.trim();
      if (!text) return;
      if (files.some((f) => f.status === 'reading')) { announce('Wait for the files to finish loading.'); return; }
      ask(text, { fromComposer: true });
    }
    function paintScopes() {
      els.scopes.textContent = '';
      const hint = h('p', { class: 'pgx-chat-nosrc', hidden: true }, 'No sources are searched. The AI will answer without citations.');
      const sync = () => { hint.hidden = SCOPES.some((s) => (s.key !== 'shared' || sharedOk) && scopeOn(s.key)); };
      const chip = (key, label, title, get, set, rest) => {
        const b = h('button', { type: 'button', class: 'pgx-chat-chip', 'aria-pressed': get() ? 'true' : 'false', title, dataset: { k: key }, onclick: () => { set(!get()); b.setAttribute('aria-pressed', get() ? 'true' : 'false'); sync(); } }, icon('check', 13), label, rest ? h('span', { class: 'pgx-sr' }, rest) : null);
        return b;
      };
      SCOPES.forEach((s) => {
        if (s.key === 'shared' && !sharedOk) return;
        els.scopes.appendChild(chip(s.key, s.label, s.title, () => scopeOn(s.key), (v) => core.settings.set('chat.' + s.key, v)));
      });
      if (pageAvailable()) els.scopes.appendChild(chip('page', 'Use this page', 'Send the text of this page along with your question', () => usePage, (v) => { usePage = v; }, ' as context'));
      els.scopes.appendChild(hint);
      sync();
    }
    function toggleOpts(open) {
      open = open === undefined ? els.opts.hidden : open;
      els.opts.hidden = !open;
      els.optBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function pageAvailable() {
      if (!drawer || doc.body.classList.contains('pgx-page')) return false;
      const main = doc.querySelector('main');
      return Boolean(main) && (main.textContent || '').trim().length > 200;
    }
    function pageContext() {
      const main = doc.querySelector('main') || doc.body;
      const body = String(main.innerText || main.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
      return { name: 'This page: ' + clip(doc.title || 'untitled', 80), text: ((doc.title || '') + '\n\n' + body).slice(0, PAGE_CONTEXT_CHARS) };
    }

    // ---------- attachments: read here, used for one question, optionally kept in My knowledge ----------
    let keepFiles = false;
    async function addFiles(list) {
      for (const f of Array.from(list || [])) {
        if (files.length >= MAX_FILES) { core.toast('You can attach up to ' + MAX_FILES + ' files to one question.', 'error'); break; }
        if (f.size > MAX_FILE_BYTES) { core.toast(f.name + ' is larger than ' + core.fmtBytes(MAX_FILE_BYTES) + ', so it was not attached.', 'error'); continue; }
        const a = { id: core.uid('att'), name: f.name, size: f.size, file: f, status: 'reading' };
        files.push(a);
        paintAttached();
        paintSend();
        try {
          await core.load(['extract']);
          const ex = await PGX.extract.fromBytes(new Uint8Array(await f.arrayBuffer()), { name: f.name, mime: f.type });
          if (!ex || !ex.text || ex.text.trim().length < 3) throw new Error('No readable text was found in this file.');
          a.text = ex.text;
          a.status = 'ready';
        } catch (e) {
          a.status = 'error';
          a.error = (e && e.message) || 'This file could not be read.';
          announce('Could not read ' + a.name + '. ' + a.error);
        }
        paintAttached();
        paintSend();
      }
    }
    function paintAttached() {
      els.attached.textContent = '';
      els.attached.hidden = !files.length;
      files.forEach((a) => {
        els.attached.appendChild(h('span', { class: 'pgx-chat-file' + (a.status === 'error' ? ' is-error' : '') },
          icon(a.status === 'error' ? 'alert' : 'file', 14),
          h('span', { class: 'pgx-chat-file__t' }, h('span', { class: 'pgx-chat-file__n' }, a.name), h('small', null, a.status === 'reading' ? 'Reading\u2026' : a.status === 'error' ? a.error : core.fmtBytes(a.size))),
          h('button', { type: 'button', class: 'pgx-chat-file__x', 'aria-label': 'Remove ' + a.name, onclick: () => { files = files.filter((x) => x !== a); paintAttached(); paintSend(); els.ta.focus(); } }, icon('x', 14))));
      });
      if (files.some((a) => a.status === 'ready')) {
        els.attached.appendChild(h('label', { class: 'pgx-check pgx-chat-keep' }, h('input', { type: 'checkbox', checked: keepFiles, onchange: (e) => { keepFiles = e.target.checked; } }), 'Also keep these files in My knowledge'));
      }
    }

    // ---------- asking ----------
    const abortError = () => Object.assign(new Error('Stopped'), { name: 'AbortError', code: 'aborted' });
    function searchQuery(user) {
      let q = user.content;
      const earlier = chat.messages.slice(0, chat.messages.indexOf(user)).filter((m) => m.role === 'user').pop();
      if (earlier && q.split(/\s+/).length <= 7) q = earlier.content.slice(0, 200) + ' ' + q; // a short follow-up is searched together with the question before it
      const c = pref('country', 'all');
      const name = PGX.rag.COUNTRIES[c];
      if (c !== 'all' && name && q.toLowerCase().indexOf(name.toLowerCase()) < 0) q += ' ' + name;
      return q;
    }
    async function retrieve(user) {
      const scopes = { oracle: scopeOn('oracle'), mine: scopeOn('mine'), shared: sharedOk ? scopeOn('shared') : null, radar: scopeOn('radar') };
      const max = [6, 10, 16].indexOf(Number(pref('maxSources', 10))) >= 0 ? Number(pref('maxSources', 10)) : 10;
      const q = searchQuery(user);
      const r = await PGX.rag.retrieve(q, { oracle: scopes.oracle, mine: scopes.mine, shared: Boolean(scopes.shared), radar: scopes.radar, maxSources: max, budgetChars: Math.max(18000, max * 1500) });
      return { sources: r.sources || [], used: r.used || {}, scopes, query: q === user.content ? '' : q };
    }
    function historyBefore(user) {
      return chat.messages.slice(0, chat.messages.indexOf(user))
        .filter((m) => String(m.content || '').trim() && !m.error && !m.noAi && (m.role === 'user' || m.role === 'assistant'))
        .map((m) => ({ role: m.role, content: m.role === 'assistant' ? mapCites(m.content, () => 0) : m.content })); // old [n] numbers mean nothing for the new sources
    }
    async function ask(text, o) {
      o = o || {};
      text = String(text || '').trim().slice(0, 8000);
      if (!text) return false;
      if (busy) {
        els.ta.value = text;
        autosize();
        paintSend();
        els.ta.focus();
        announce('Wait for the current answer, or press Stop. Your question is in the box.');
        return false;
      }
      const ready = files.filter((a) => a.status === 'ready');
      const extra = ready.map((a) => ({ name: a.name, text: String(a.text).slice(0, PAGE_CONTEXT_CHARS) }));
      if (usePage && pageAvailable()) extra.unshift(pageContext());
      const user = { id: core.uid('msg'), role: 'user', content: text, at: now() };
      if (extra.length) user.attachments = extra;
      const asst = { id: core.uid('msg'), role: 'assistant', content: '', at: now() };
      if (!chat.messages.length) chat.title = titleFrom(text);
      chat.messages.push(user, asst);
      if (o.fromComposer) { els.ta.value = ''; autosize(); }
      if (keepFiles) ready.forEach((a) => PGX.kb.addFile(a.file, {}).then(() => core.toast('Saved ' + a.name + ' in My knowledge.', 'ok'), (e) => core.toast('Could not keep ' + a.name + ': ' + ((e && e.message) || 'unknown problem'), 'error')));
      files = [];
      keepFiles = false;
      paintAttached();
      appendMessage(user);
      appendMessage(asst);
      updateChrome();
      scrollEnd(true);
      ss.set(CHAT_KEY, chat.id);
      if (!drawer) setHash(chat.id);
      await generate(asst, user);
      return true;
    }
    function stop() {
      if (!busy || !ctl) return;
      stopping = true;
      ctl.abort();
    }
    function failure(asst, e, conn) {
      const code = e && e.code;
      asst._ui = { phase: 'done' };
      if (stopping || (e && e.name === 'AbortError') || code === 'aborted') { asst.stopped = true; return; }
      if (code === 'locked') { asst._ui = { phase: 'unlock' }; return; }
      asst.errorCode = code || 'error';
      asst.error = code === 'missing_key' || code === 'no_model' || code === 'signin_required' || code === 'empty' ? String(e.message) : PGX.ai.explain(e, conn);
    }
    // again: the passages are already found (after unlocking), so only the AI call is repeated.
    async function generate(asst, user, again) {
      const owner = chat;
      busy = true;
      stopping = false;
      ctl = new AbortController();
      const signal = ctl.signal;
      asst._ui = { phase: again ? 'writing' : 'searching' };
      delete asst.error; delete asst.errorCode; delete asst.stopped; delete asst.cut;
      paintAssistant(asst);
      paintSend();
      repaintActions();
      saveChat(owner);
      let conn = null;
      try {
        if (!again) {
          const found = await retrieve(user);
          if (signal.aborted) throw abortError();
          Object.assign(asst, { sources: found.sources, used: found.used, scopes: found.scopes, query: found.query, asOf: siteAsOf() });
        }
        const st = await PGX.ai.status();
        if (signal.aborted) throw abortError();
        ai = st;
        paintPill();
        if (st.state === 'none') {
          asst.noAi = true;
          if (st.conn && st.conn.via === 'passages') asst.why = 'search';
          asst.content = PGX.rag.extractiveAnswer(user.content, asst.sources || []);
          asst._ui = { phase: 'done' };
          return;
        }
        if (st.state === 'locked') { asst._ui = { phase: 'unlock' }; return; }
        conn = st.conn;
        asst.noAi = false;
        asst.model = conn.model || '';
        asst._ui = { phase: 'writing' };
        paintAssistant(asst);
        const built = PGX.rag.buildMessages({ compact: conn.via === 'builtin', question: user.content, sources: asst.sources || [], history: historyBefore(user), audience: pref('audience', 'general'), country: pref('country', 'all'), attachments: user.attachments, asOf: asst.asOf });
        if (built.sources) {
          asst.sources = built.sources;
          if (!asst.sources.length) {
            asst.unanswered = true;
            asst.content = 'I could not find a passage to answer that. Try adding a country or an acronym to your question, or attach the page you want summarized.';
            asst._ui = { phase: 'done' };
            return;
          }
        }
        let text = '';
        const res = await PGX.ai.chat(conn, { system: built.system, messages: built.messages, signal }, {
          onProgress: (msg) => { if (!signal.aborted) { asst._ui.progress = msg; paintAssistant(asst); } },
          onToken: (t) => {
            text += t;
            const first = !asst.content;
            asst.content = text;
            if (first) paintAssistant(asst); else scheduleBody(asst);
          },
        });
        asst.content = text || (res && res.text) || '';
        Object.assign(asst, { model: (res && res.model) || conn.model || '', via: conn.via, provider: conn.label, connId: conn.id });
        asst.cut = /^(length|max_tokens|max_output_tokens)$/i.test(String((res && res.finishReason) || ''));
        if (!asst.content.trim()) throw Object.assign(new Error('The AI sent back an empty answer. Try again, or choose another model on the Connect page.'), { code: 'empty' });
        asst._ui = { phase: 'done' };
      } catch (e) {
        failure(asst, e, conn);
      } finally {
        if (renderTimer) { root.clearTimeout(renderTimer); renderTimer = 0; }
        busy = false;
        ctl = null;
        if (owner === chat) {
          paintAssistant(asst);
          updateChrome();
          paintSend();
          repaintActions();
          const ph = asst._ui && asst._ui.phase;
          if (asst.noAi || ph === 'unlock' || (asst.error && !asst.content)) scrollToMsg(asst); else scrollEnd(false);
          if (ph === 'unlock') announce('Your saved keys are locked. Enter your passphrase to continue.');
          else if (asst.stopped) announce('Stopped.');
          else if (asst.error) announce('The answer could not be completed. ' + asst.error);
          else if (asst.noAi) announce('Best matching passages ready.');
          else announce('Answer ready.' + (asst.sources && asst.sources.length ? ' ' + plural(asst.sources.length, 'source') + '.' : ''));
        }
        saveChat(owner);
      }
    }
    function regenerate() {
      if (busy) return null;
      const old = chat.messages[chat.messages.length - 1];
      const user = old && old.role === 'assistant' ? userBefore(old) : null;
      if (!user) return null;
      const fresh = { id: core.uid('msg'), role: 'assistant', content: '', at: now() };
      const prev = refs.get(old.id);
      selected.delete(old.id);
      refs.delete(old.id);
      chat.messages[chat.messages.length - 1] = fresh;
      const el = mountAssistant(fresh);
      el.tabIndex = -1;
      if (prev) prev.el.replaceWith(el); else els.log.appendChild(el);
      paintTray();
      scrollEnd(true);
      el.focus({ preventScroll: true });
      return generate(fresh, user);
    }
    function showPassages(m) {
      const u = userBefore(m);
      m.noAi = true;
      m.why = 'locked';
      m.content = PGX.rag.extractiveAnswer(u ? u.content : '', m.sources || []);
      m._ui = { phase: 'done' };
      paintAssistant(m);
      repaintActions();
      updateChrome();
      saveChat();
      announce('The best matching passages are shown.');
    }

    // ---------- history ----------
    const sideIsOverlay = () => root.getComputedStyle(els.side).position === 'absolute';
    const hashId = () => { const m = /(?:^|[#&])chat=([\w-]+)/.exec(root.location.hash); return m ? m[1] : ''; };
    function setHash(id) {
      try { root.history.replaceState(null, '', root.location.pathname + root.location.search + (id ? '#chat=' + id : '')); } catch (e) { /* the address is a convenience only */ }
    }
    async function loadList() {
      try { saved = (await store.all('chats')).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))); } catch (e) { saved = []; }
      if (destroyed) return;
      els.listNote.textContent = 'This browser blocks storage for the Oracle, so your chats are kept only until you close this tab.';
      els.listNote.hidden = store.persistent;
      paintList();
    }
    function paintList() {
      const q = els.filter.value.trim().toLowerCase();
      const items = saved.filter((c) => !q || String(c.title).toLowerCase().indexOf(q) >= 0);
      els.filter.hidden = saved.length < 8;
      els.list.textContent = '';
      if (!items.length) {
        els.list.appendChild(h('li', { class: 'pgx-chat-note' }, saved.length ? 'No chats match that search.' : 'No saved chats yet. Your questions are listed here.'));
        return;
      }
      items.slice(0, 100).forEach((c) => els.list.appendChild(listItem(c)));
    }
    function listItem(c) {
      const li = h('li', { class: 'pgx-chat-item' });
      const title = c.title || 'Untitled chat';
      const asked = (c.messages || []).filter((m) => m.role === 'user').length;
      const show = () => {
        li.textContent = '';
        li.append(
          h('button', { type: 'button', class: 'pgx-chat-item__open', 'aria-current': c.id === chat.id ? 'true' : null, onclick: guard(() => openChat(c.id, false, true)) },
            h('span', { class: 'pgx-chat-item__title' }, title), h('span', { class: 'pgx-chat-item__meta' }, plural(asked, 'question') + ' \u00b7 ' + core.timeAgo(c.updatedAt))),
          ibtn('trash', 'Delete chat: ' + title, () => confirm(), { class: 'pgx-chat-ibtn pgx-chat-item__del' }));
      };
      const confirm = () => {
        li.textContent = '';
        const keep = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => { show(); li.querySelector('.pgx-chat-item__del').focus(); } }, 'Keep');
        li.append(h('div', { class: 'pgx-chat-item__ask', role: 'group', 'aria-label': 'Delete ' + title }, h('span', null, 'Delete this chat?'),
          h('button', { type: 'button', class: 'btn btn--danger btn--sm', onclick: guard(() => removeChat(c)) }, 'Delete'), keep));
        keep.focus();
      };
      show();
      return li;
    }
    async function removeChat(c) {
      await store.del('chats', c.id);
      if (c.id === chat.id) newChat(false);
      await loadList();
      els.sideTitle.focus();
      announce('Chat deleted.');
    }
    function saveChat(c) {
      c = c || chat;
      if (!c.messages.length) return Promise.resolve();
      c.updatedAt = now();
      const msgs = c.messages.filter((m) => !(m.role === 'assistant' && (live(m) || (m._ui && m._ui.phase === 'unlock'))));
      const rec = snapshot({ id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, messages: msgs.map(plainMsg), settings: { audience: pref('audience', 'general'), country: pref('country', 'all'), maxSources: Number(pref('maxSources', 10)) } });
      return store.put('chats', rec).then(loadList).catch(() => { els.listNote.textContent = 'Your chats could not be saved in this browser.'; els.listNote.hidden = false; });
    }
    function toggleSide(open) {
      open = open === undefined ? !els.side.classList.contains('is-open') : open;
      els.side.classList.toggle('is-open', open);
      els.histBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      els.main.inert = Boolean(open && sideIsOverlay());
      if (open) { loadList(); els.sideTitle.focus(); } else if (els.side.contains(doc.activeElement)) els.histBtn.focus();
    }
    function newChat(focus) {
      if (busy) stop();
      chat = blankChat();
      selected.clear();
      ss.set(CHAT_KEY, '');
      if (!drawer) setHash('');
      paintLog();
      paintList();
      toggleSide(false);
      if (focus) els.ta.focus();
    }
    async function openChat(id, quiet, focus) {
      const rec = await store.get('chats', id);
      if (!rec) { if (!quiet) core.toast('That chat was not found. It may have been deleted.', 'error'); return false; }
      if (busy) stop();
      chat = { id: rec.id, title: rec.title, createdAt: rec.createdAt, updatedAt: rec.updatedAt, messages: isArr(rec.messages) ? rec.messages : [], settings: rec.settings || {} };
      const last = chat.messages[chat.messages.length - 1];
      if (last && last.role === 'user') chat.messages.push({ id: core.uid('msg'), role: 'assistant', content: '', at: now(), errorCode: 'interrupted', error: 'This question did not get an answer because the page closed first. Try again.' });
      selected.clear();
      ss.set(CHAT_KEY, chat.id);
      if (!drawer) setHash(chat.id);
      paintLog();
      paintList();
      toggleSide(false);
      if (focus) els.ta.focus();
      return true;
    }

    // ---------- export ----------
    async function exportMessages(ids) {
      const report = chatToReport(chat, { messageIds: ids, includeConversation: !ids });
      if (!String(report.markdown || '').trim()) { core.toast('There is no answer to export yet. Ask a question first.', 'error'); return; }
      const trigger = doc.activeElement;
      try {
        await core.load(['ui-reports']);
        if (!PGX.reportsUi || typeof PGX.reportsUi.exportDialog !== 'function') throw new Error('missing');
      } catch (e) { await downloadMarkdown(report); return; }
      PGX.reportsUi.exportDialog(report, { trigger });
    }
    // Used only when the export dialog cannot load: a Markdown file is still better than nothing.
    async function downloadMarkdown(report) {
      try {
        await core.load(['report']);
        const out = await PGX.report.build('md', report);
        core.download(out.bytes, out.filename, out.mime);
      } catch (e) {
        const lines = ['# ' + report.title, '', report.markdown, '', '## Sources'].concat(report.sources.map((s) => '- [' + s.n + '] ' + s.title + (s.url ? ' (' + s.url + ')' : '')));
        core.download(lines.join('\n'), (clip(report.title, 40).replace(/[^\w-]+/g, '-') || 'chat') + '.md', 'text/markdown;charset=utf-8');
      }
      core.toast('Saved as a Markdown file. The other export formats could not load.', 'ok');
    }

    // ---------- lifecycle ----------
    async function init(o) {
      o = o || {};
      try {
        const on = (target, ev, fn) => { target.addEventListener(ev, fn); cleanup.push(() => target.removeEventListener(ev, fn)); };
        on(doc, 'pgx:status', guard(() => refreshStatus()));
        on(doc, 'click', (e) => { if (!els.pop.hidden && !els.pillwrap.contains(e.target)) togglePop(false); });
        if (!drawer) on(root, 'hashchange', guard(() => { const id = hashId(); if (id && id !== chat.id) return openChat(id); }));
        if (!drawer) { // the page chat is as tall as the room below its top edge, so the composer is on screen
          const fit = () => {
            if (destroyed || !els.root.isConnected) return;
            const top = els.root.getBoundingClientRect().top + (root.pageYOffset || 0);
            els.root.style.setProperty('--pgx-chat-h', Math.round(Math.max(520, Math.min(900, root.innerHeight - top - 16))) + 'px');
          };
          on(root, 'resize', core.debounce(fit, 100));
          on(root, 'load', fit);
          if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
          fit();
        }
        paintLog();
        autosize();
        await core.ready();
        const r = await Promise.all([refreshStatus(), loadList(), PGX.kb.sharedAvailable().catch(() => false)]);
        sharedOk = Boolean(r[2]);
        paintScopes();
        const id = o.chatId || (drawer ? ss.get(CHAT_KEY) : hashId());
        if (id) await openChat(id, true);
        if (o.ask) await ask(o.ask);
      } catch (e) { unexpected(e); }
    }
    function onShow(o) {
      refreshStatus();
      loadList();
      paintScopes();
      autosize();
      if (chat.messages.length) scrollEnd(true); else els.log.scrollTop = 0;
      if (!(o && o.silent)) root.requestAnimationFrame(() => els.ta.focus({ preventScroll: true }));
    }
    function onHide() { togglePop(false); toggleSide(false); }
    // Esc closes the innermost open thing first. Returns true when it handled the key.
    function escape() {
      if (!els.pop.hidden) { togglePop(false); els.pill.focus(); return true; }
      if (els.side.classList.contains('is-open') && sideIsOverlay()) { toggleSide(false); return true; }
      if (!els.opts.hidden && els.opts.contains(doc.activeElement)) { toggleOpts(false); els.optBtn.focus(); return true; }
      return false;
    }
    function destroy() { destroyed = true; cleanup.forEach((fn) => fn()); }

    build();
    return {
      root: els.root,
      mode,
      init,
      onShow,
      onHide,
      escape,
      destroy,
      ask,
      newChat,
      openChat,
      focus: () => els.ta.focus(),
      askFromOutside: (text) => { if (chat.messages.length && !busy) newChat(false); return ask(text); },
      get chat() { return chat; },
      get busy() { return busy; },
    };
  }

  // ---------- the drawer ----------
  let drawerState = null;
  let pageChat = null;
  const phone = () => root.matchMedia('(max-width: 640px)').matches;
  const openers = () => Array.from(doc.querySelectorAll('[data-pgx-open]'));

  // On a phone the drawer follows the visible screen, so the composer stays above the on-screen keyboard.
  function followViewport(el) {
    const vv = root.visualViewport;
    if (!vv) return;
    const apply = () => {
      const s = el.style;
      if (phone()) { s.top = Math.round(vv.offsetTop) + 'px'; s.height = Math.round(vv.height) + 'px'; s.bottom = 'auto'; } else { s.top = ''; s.height = ''; s.bottom = ''; }
      el.classList.toggle('is-short', phone() && vv.height < 520); // most likely the on-screen keyboard is open
    };
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    root.addEventListener('resize', apply);
    apply();
  }
  // The drawer is shown only once the stylesheet has loaded, so it never flashes unstyled when the chat loads on demand.
  function cssReady() {
    const link = doc.querySelector('link[data-pgx-css]');
    if (!link || link.sheet) return Promise.resolve();
    return new Promise((resolve) => {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
      root.setTimeout(resolve, 3000);
    });
  }
  function ensureDrawer() {
    if (drawerState) return drawerState;
    const inst = createChat('drawer');
    const el = h('div', { class: 'pgx-chat-drawer', id: 'pgx-chat-drawer', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'AI chat' }, inst.root); // a div: axe rejects role="dialog" on <aside>
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return; // an open menu or panel already took it
      e.preventDefault();
      closeDrawer();
    });
    const ready = cssReady();
    el.style.display = 'none';
    ready.then(() => { el.style.display = ''; });
    doc.body.appendChild(el);
    followViewport(el);
    drawerState = { el, inst, open: false, trigger: null, ready };
    inst.init({});
    return drawerState;
  }
  // opts: { ask?: string, trigger?: Element (gets the focus back on close), silent?: true (do not move the focus) }
  function openDrawer(opts) {
    opts = opts || {};
    if (pageChat && doc.body.contains(pageChat.root)) { // the full page already is the chat
      if (opts.ask) pageChat.askFromOutside(opts.ask); else pageChat.focus();
      return pageChat;
    }
    const d = ensureDrawer();
    if (!d.open) {
      d.trigger = opts.trigger || (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null);
      d.open = true;
      d.el.classList.add('is-open');
      ss.set(OPEN_KEY, '1');
      openers().forEach((b) => { b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-controls', 'pgx-chat-drawer'); });
      doc.documentElement.classList.add('pgx-chat-lock');
      d.ready.then(() => { if (d.open) d.inst.onShow({ silent: opts.silent }); });
    }
    if (opts.ask) d.inst.askFromOutside(opts.ask);
    else if (!opts.silent) d.ready.then(() => { if (d.open) d.inst.focus(); });
    return d.inst;
  }
  function closeDrawer() {
    const d = drawerState;
    if (!d || !d.open) return;
    const inside = d.el.contains(doc.activeElement);
    d.open = false;
    d.el.classList.remove('is-open');
    ss.set(OPEN_KEY, '0');
    openers().forEach((b) => b.setAttribute('aria-expanded', 'false'));
    doc.documentElement.classList.remove('pgx-chat-lock');
    d.inst.onHide();
    const back = d.trigger && doc.contains(d.trigger) ? d.trigger : openers()[0];
    if (inside && back) back.focus();
    d.trigger = null;
  }
  // A page can call this on load to bring the drawer back when it was open on the previous page of this tab.
  function restoreDrawer() {
    if (ss.get(OPEN_KEY) === '1') openDrawer({ silent: true });
  }

  // el: where to put the chat. o: { mode: 'page' | 'drawer', chatId?, ask? }
  function mount(el, o) {
    o = o || {};
    const mode = o.mode === 'drawer' ? 'drawer' : 'page';
    const inst = createChat(mode);
    el.textContent = '';
    el.appendChild(inst.root);
    if (mode === 'page') {
      pageChat = inst;
      const sp = new URLSearchParams(root.location.search);
      const q = sp.get('q');
      if (q && !o.ask) {
        o = Object.assign({}, o, { ask: q }); // ai/chat.html?q=... asks once, then the question leaves the address
        sp.delete('q');
        try { root.history.replaceState(null, '', root.location.pathname + (sp.toString() ? '?' + sp.toString() : '') + root.location.hash); } catch (e) { /* not important */ }
      }
    }
    inst.init(o);
    return inst;
  }

  PGX.chat = { openDrawer, closeDrawer, restoreDrawer, mount, chatToReport, renumberCitations };
  PGX.pages.chat = { mount(el) { return PGX.chat.mount(el, { mode: 'page' }); } };
})(window);
