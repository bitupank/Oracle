/* PGX['providers-read']: how each provider's reply is read. Streamed events (Chat Completions, Responses, Anthropic
   Messages, Gemini generateContent), whole JSON answers from servers that ignore stream:true, and model lists.
   Handlers fill a state object and call ctx.emit(text) for every piece of answer text; ctx.streamError(obj) builds the
   ProviderError for an error event. Handlers return false to say the stream is finished. Used by PGX.providers. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['providers-read'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var wire = dep('providers-wire');
  var toText = wire.toText;

  var FINISH = {
    stop: 'stop', end_turn: 'stop', stop_sequence: 'stop', STOP: 'stop', completed: 'stop',
    length: 'length', max_tokens: 'length', max_output_tokens: 'length', MAX_TOKENS: 'length',
    content_filter: 'content_filter', refusal: 'content_filter', SAFETY: 'content_filter', RECITATION: 'content_filter',
    BLOCKLIST: 'content_filter', PROHIBITED_CONTENT: 'content_filter', SPII: 'content_filter', IMAGE_SAFETY: 'content_filter',
    tool_calls: 'tool_calls', function_call: 'tool_calls', tool_use: 'tool_calls'
  };
  // OpenAI's list has no capability field, so obviously non-chat families are left out of the picker.
  var NON_CHAT_OPENAI = /^(text-embedding|whisper|tts|dall-e|omni-moderation|text-moderation|gpt-image|sora|babbage|davinci)|(-transcribe|-tts|-realtime|-embedding)(-|$)/i;
  var NON_CHAT_TYPES = /^(image|embedding|embeddings|rerank|audio|moderation|transcribe|video|tts)$/i;

  function newState() {
    return { text: '', finish: '', usage: null, model: '', done: false, damaged: 0, events: 0 };
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
  }

  function addUsage(st, input, output) {
    if (input == null && output == null) return;
    st.usage = st.usage || { input: null, output: null };
    if (input != null) st.usage.input = input;
    if (output != null) st.usage.output = output;
  }

  // Chat Completions, Responses and Anthropic all report tokens in one of these two spellings.
  function readUsage(st, u) {
    if (!u || typeof u !== 'object') return;
    var input = num(u.prompt_tokens);
    if (input == null) {
      input = num(u.input_tokens);
      if (input != null) input += (num(u.cache_creation_input_tokens) || 0) + (num(u.cache_read_input_tokens) || 0);
    }
    var output = num(u.completion_tokens);
    if (output == null) output = num(u.output_tokens);
    addUsage(st, input, output);
  }

  function finalUsage(st) {
    return st.usage ? { input: st.usage.input || 0, output: st.usage.output || 0 } : null;
  }

  function normFinish(raw) {
    if (!raw) return null;
    return Object.prototype.hasOwnProperty.call(FINISH, raw) ? FINISH[raw] : String(raw);
  }

  // Only objects and arrays are data. Anything else ("ping", empty keep-alives) is ignored; a cut-off object counts as damaged.
  function parseData(data, st) {
    var s = String(data).trim();
    var c = s.charCodeAt(0);
    if (c !== 123 && c !== 91) return null;
    try { return JSON.parse(s); } catch (e) { st.damaged++; return null; }
  }

  function isDone(ev) {
    return String(ev.data).trim() === '[DONE]';
  }

  function setModel(st, m) {
    if (typeof m === 'string' && m && !st.model) st.model = m;
  }

  // ---------- Chat Completions (OpenAI, Azure, OpenRouter, compatible hosts, Ollama, LM Studio) ----------
  function chatChunk(j, st, ctx) {
    if (j.error) throw ctx.streamError(j.error);
    setModel(st, j.model);
    readUsage(st, j.usage);
    var c = Array.isArray(j.choices) ? j.choices[0] : null;
    if (!c) return;
    var d = c.delta || c.message || {};
    var piece = toText(d.content);
    if (!piece && typeof d.refusal === 'string') piece = d.refusal;
    if (piece) ctx.emit(piece);
    if (c.finish_reason) st.finish = c.finish_reason;
  }

  function chatHandler(ev, st, ctx) {
    if (isDone(ev)) { st.done = true; return false; }
    var j = parseData(ev.data, st);
    if (j) chatChunk(j, st, ctx);
    return undefined;
  }

  // ---------- Responses API ----------
  function finishResponse(r, st) {
    setModel(st, r.model);
    readUsage(st, r.usage);
    var reason = r.incomplete_details && r.incomplete_details.reason;
    if (reason === 'max_output_tokens') st.finish = 'length';
    else if (reason === 'content_filter') st.finish = 'content_filter';
    else if (!st.finish && r.status === 'completed') st.finish = 'stop';
  }

  function responsesChunk(j, st, ctx, name) {
    var type = j.type || name || '';
    switch (type) {
      case 'response.output_text.delta':
      case 'response.refusal.delta':
        if (typeof j.delta === 'string') ctx.emit(j.delta);
        return undefined;
      case 'response.created':
      case 'response.in_progress':
        if (j.response) setModel(st, j.response.model);
        return undefined;
      case 'response.completed':
      case 'response.incomplete':
        finishResponse(j.response || {}, st);
        if (type === 'response.incomplete' && !st.finish) st.finish = 'length';
        st.done = true;
        return false;
      case 'response.failed':
        throw ctx.streamError((j.response && j.response.error) || { message: 'The response failed.' });
      case 'error':
        throw ctx.streamError(j);
      default:
        return undefined;
    }
  }

  function responsesHandler(ev, st, ctx) {
    if (isDone(ev)) { st.done = true; return false; }
    var j = parseData(ev.data, st);
    return j ? responsesChunk(j, st, ctx, ev.event) : undefined;
  }

  function wholeResponse(j, st, ctx) {
    (Array.isArray(j.output) ? j.output : []).forEach(function (item) {
      if (!item || item.type !== 'message' || !Array.isArray(item.content)) return;
      item.content.forEach(function (p) {
        if (!p) return;
        if (p.type === 'output_text' && typeof p.text === 'string') ctx.emit(p.text);
        else if (typeof p.refusal === 'string') ctx.emit(p.refusal);
      });
    });
    finishResponse(j, st);
  }

  // ---------- Anthropic Messages ----------
  // Only text_delta is answer text. thinking_delta, signature_delta, tool input and the rest are skipped.
  function anthropicChunk(j, st, ctx, name) {
    var type = j.type || name || '';
    switch (type) {
      case 'message_start':
        if (j.message) { setModel(st, j.message.model); readUsage(st, j.message.usage); }
        return undefined;
      case 'content_block_delta':
        if (j.delta && j.delta.type === 'text_delta' && typeof j.delta.text === 'string') ctx.emit(j.delta.text);
        return undefined;
      case 'message_delta':
        if (j.delta && j.delta.stop_reason) st.finish = j.delta.stop_reason;
        readUsage(st, j.usage);
        return undefined;
      case 'message_stop':
        st.done = true;
        return false;
      case 'error':
        throw ctx.streamError(j);
      case 'message':
        setModel(st, j.model);
        (Array.isArray(j.content) ? j.content : []).forEach(function (b) {
          if (b && b.type === 'text' && typeof b.text === 'string') ctx.emit(b.text);
        });
        if (j.stop_reason) st.finish = j.stop_reason;
        readUsage(st, j.usage);
        return undefined;
      default:
        return undefined;
    }
  }

  // ---------- Gemini generateContent ----------
  function geminiChunk(j, st, ctx) {
    if (Array.isArray(j)) {
      j.slice(0, 50).forEach(function (x) { if (x && typeof x === 'object') geminiChunk(x, st, ctx); });
      return;
    }
    if (j.error) throw ctx.streamError(j.error);
    setModel(st, j.modelVersion);
    var u = j.usageMetadata;
    if (u && typeof u === 'object') addUsage(st, num(u.promptTokenCount), (num(u.candidatesTokenCount) || 0) + (num(u.thoughtsTokenCount) || 0));
    if (j.promptFeedback && j.promptFeedback.blockReason) st.finish = 'content_filter';
    var c = Array.isArray(j.candidates) ? j.candidates[0] : null;
    if (!c) return;
    var parts = c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
    parts.forEach(function (p) {
      if (p && typeof p.text === 'string' && p.text && !p.thought) ctx.emit(p.text);
    });
    if (c.finishReason && c.finishReason !== 'FINISH_REASON_UNSPECIFIED') {
      st.finish = c.finishReason;
      st.done = true;
    }
  }

  function geminiHandler(ev, st, ctx) {
    if (isDone(ev)) { st.done = true; return false; }
    var j = parseData(ev.data, st);
    if (j) geminiChunk(j, st, ctx);
    return undefined;
  }

  function anthropicHandler(ev, st, ctx) {
    var j = parseData(ev.data, st);
    return j ? anthropicChunk(j, st, ctx, ev.event) : undefined;
  }

  function handlerFor(conn) {
    if (conn.type === 'anthropic') return anthropicHandler;
    if (conn.type === 'gemini') return geminiHandler;
    return wire.apiFor(conn) === 'responses' ? responsesHandler : chatHandler;
  }

  // A complete JSON answer instead of a stream (some servers and gateways ignore stream:true).
  function whole(conn, j, st, ctx) {
    if (j && j.error) throw ctx.streamError(j.error);
    if (!j || typeof j !== 'object') { st.damaged++; return; }
    if (conn.type === 'anthropic') anthropicChunk(j, st, ctx, 'message');
    else if (conn.type === 'gemini') geminiChunk(j, st, ctx);
    else if (wire.apiFor(conn) === 'responses') wholeResponse(j, st, ctx);
    else chatChunk(j, st, ctx);
    st.done = true;
  }

  // ---------- model lists ----------
  function entry(id, label) {
    id = String(id == null ? '' : id).trim().slice(0, 200);
    if (!id) return null;
    var out = { id: id };
    if (typeof label === 'string' && label.trim() && label.trim() !== id) out.label = label.trim().slice(0, 200);
    return out;
  }

  function listFrom(j) {
    if (Array.isArray(j)) return j;
    if (j && typeof j === 'object') {
      var keys = ['data', 'models', 'result', 'items'];
      for (var i = 0; i < keys.length; i++) if (Array.isArray(j[keys[i]])) return j[keys[i]];
    }
    return [];
  }

  // -> { items: [{ id, label? }], next } where next is the cursor for another page ('' when there is none).
  function parseModels(conn, j) {
    var t = conn.type;
    var items = [];
    listFrom(j).slice(0, 5000).forEach(function (m) {
      var e = null;
      if (typeof m === 'string') {
        e = entry(m);
      } else if (m && typeof m === 'object') {
        if (t === 'gemini') {
          var methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (typeof m.name === 'string' && methods.indexOf('generateContent') >= 0) e = entry(m.name.replace(/^models\//, ''), m.displayName);
        } else if (t === 'openrouter') {
          var outs = m.architecture && Array.isArray(m.architecture.output_modalities) ? m.architecture.output_modalities : null;
          if (!outs || outs.indexOf('text') >= 0) e = entry(m.id, m.name);
        } else if (t === 'anthropic') {
          e = entry(m.id, m.display_name);
        } else if (!(typeof m.type === 'string' && NON_CHAT_TYPES.test(m.type))) {
          e = entry(m.id || m.name || m.model, m.display_name || m.displayName);
        }
      }
      if (e && !(t === 'openai' && NON_CHAT_OPENAI.test(e.id))) items.push(e);
    });
    var next = '';
    if (t === 'gemini' && j && typeof j.nextPageToken === 'string') next = j.nextPageToken;
    else if (t === 'anthropic' && j && j.has_more === true && typeof j.last_id === 'string') next = j.last_id;
    return { items: items, next: next };
  }

  function sortModels(items) {
    return items.sort(function (a, b) {
      var c = a.id.localeCompare(b.id, 'en', { numeric: true, sensitivity: 'base' });
      return c || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
  }

  return {
    newState: newState,
    handlerFor: handlerFor,
    whole: whole,
    normFinish: normFinish,
    finalUsage: finalUsage,
    parseModels: parseModels,
    sortModels: sortModels
  };
});
