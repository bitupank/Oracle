/* PGX.sse: Server-Sent Events for browsers and Node 22, no dependencies.
     var p = PGX.sse.createParser(function (ev) { ... });   // ev = { event, data, id?, retry? }
     p.push(text); p.end();
     await PGX.sse.readStream(response, onEvent, { signal });
   readStream decodes UTF-8 with a streaming decoder, so a Thai or Vietnamese character split across two network chunks
   arrives whole. onEvent may return false to stop reading early. Rejects with an AbortError when the signal fires.
   Parsing follows the WHATWG EventSource rules: CRLF, CR and LF line ends (also when a CRLF is cut between chunks),
   multi-line data, event/id/retry fields and comment lines. "event" is "message" when the stream does not name it.
   One difference on purpose: an event still open when the stream ends is delivered, not dropped, because some servers
   leave out the final blank line. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX.sse = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  var MAX_EVENT = 8 * 1024 * 1024;

  function tooLarge() {
    var e = new Error('The reply contained one message that is far larger than any real answer, so reading was stopped.');
    e.code = 'sse_too_large';
    return e;
  }

  function abortError() {
    if (typeof DOMException === 'function') return new DOMException('The request was cancelled.', 'AbortError');
    var e = new Error('The request was cancelled.');
    e.name = 'AbortError';
    return e;
  }

  function quiet(p) {
    if (p && typeof p.catch === 'function') p.catch(function () {});
  }

  function createParser(onEvent, opts) {
    var maxEvent = (opts && opts.maxEvent) || MAX_EVENT;
    var buf = '';
    var sawCR = false;
    var started = false;
    var dataLines = [];
    var hasData = false;
    var size = 0;
    var evName = '';
    var evId;
    var evRetry;

    function reset() {
      dataLines = [];
      hasData = false;
      size = 0;
      evName = '';
      evId = undefined;
      evRetry = undefined;
    }

    function dispatch() {
      if (!hasData) { reset(); return; }
      var out = { event: evName || 'message', data: dataLines.join('\n') };
      if (evId !== undefined) out.id = evId;
      if (evRetry !== undefined) out.retry = evRetry;
      reset();
      onEvent(out);
    }

    function line(l) {
      if (l === '') { dispatch(); return; }
      if (l.charCodeAt(0) === 58) return;
      var k = l.indexOf(':');
      var field = k < 0 ? l : l.slice(0, k);
      var value = k < 0 ? '' : l.slice(k + 1);
      if (value.charCodeAt(0) === 32) value = value.slice(1);
      if (field === 'data') {
        size += value.length + 1;
        if (size > maxEvent) throw tooLarge();
        dataLines.push(value);
        hasData = true;
      } else if (field === 'event') {
        evName = value;
      } else if (field === 'id') {
        if (value.indexOf('\u0000') < 0) evId = value;
      } else if (field === 'retry') {
        if (value.length > 0 && value.length < 12 && /^[0-9]+$/.test(value)) evRetry = Number(value);
      }
    }

    function push(text) {
      if (typeof text !== 'string' || text === '') return;
      if (!started) {
        started = true;
        if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      }
      if (sawCR) {
        sawCR = false;
        if (text.charCodeAt(0) === 10) text = text.slice(1);
      }
      if (text === '') return;
      var from = buf.length;
      buf += text;
      var start = 0;
      try {
        // Only the new text is scanned: the old tail never holds a line end.
        for (var i = from; i < buf.length; i++) {
          var ch = buf.charCodeAt(i);
          if (ch !== 10 && ch !== 13) continue;
          line(buf.slice(start, i));
          if (ch === 13) {
            if (i + 1 < buf.length) { if (buf.charCodeAt(i + 1) === 10) i++; }
            else sawCR = true;
          }
          start = i + 1;
        }
      } finally {
        if (start) buf = buf.slice(start);
      }
      if (buf.length > maxEvent) throw tooLarge();
    }

    function end() {
      if (buf !== '') {
        var rest = buf;
        buf = '';
        line(rest);
      }
      sawCR = false;
      dispatch();
    }

    return { push: push, end: end };
  }

  async function readStream(response, onEvent, opts) {
    opts = opts || {};
    var signal = opts.signal;
    if (signal && signal.aborted) throw abortError();
    var stopped = false;
    var parser = createParser(function (ev) {
      if (stopped) return;
      if (onEvent(ev) === false) stopped = true;
    }, opts);
    var body = response && response.body;
    if (!body || typeof body.getReader !== 'function') {
      if (!response || typeof response.text !== 'function') throw new TypeError('PGX.sse.readStream needs a fetch Response.');
      parser.push(await response.text());
      if (signal && signal.aborted) throw abortError();
      parser.end();
      return;
    }
    var reader = body.getReader();
    var decoder = new TextDecoder('utf-8');
    var onAbort = function () { try { quiet(reader.cancel()); } catch (e) { /* already closed */ } };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      for (;;) {
        var step = await reader.read();
        if (step.done) break;
        var chunk = step.value;
        parser.push(typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }));
        if (stopped) break;
      }
      if (signal && signal.aborted) throw abortError();
      if (!stopped) {
        var tail = decoder.decode();
        if (tail) parser.push(tail);
        parser.end();
      }
    } catch (e) {
      if (signal && signal.aborted) throw abortError();
      throw e;
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
      try { quiet(reader.cancel()); } catch (e) { /* already closed */ }
    }
  }

  return { createParser: createParser, readStream: readStream };
});
