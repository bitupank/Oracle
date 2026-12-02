/* The model frame has its own same-origin-only network policy. Removing it also stops its CPU worker. */
(function (root) {
  'use strict';
  const PGX = root.PGX;
  let frame, running = false, idle;
  function release() { clearTimeout(idle); if (frame) frame.remove(); frame = null; }
  function start() {
    if (frame && frame.contentWindow.runOracleModel) return Promise.resolve(frame.contentWindow.runOracleModel);
    return new Promise((resolve, reject) => {
      const f = document.createElement('iframe');
      f.hidden = true;
      f.title = 'On-device language model';
      f.src = PGX.core.root + 'assets/local-ai/engine.html';
      f.onload = () => {
        const run = f.contentWindow && f.contentWindow.runOracleModel;
        if (typeof run === 'function') resolve(run);
        else reject(new Error('The local model runtime could not open. Use the complete package in a current browser via localhost or HTTPS.'));
      };
      f.onerror = () => reject(new Error('The browser could not load the bundled model runtime.'));
      frame = f;
      document.body.appendChild(f);
    });
  }
  async function chat(req, hooks) {
    if (running) throw new Error('The on-device model is answering another request in this tab. Wait or stop it first.');
    const aborted = () => new DOMException('Stopped', 'AbortError');
    if (req.signal && req.signal.aborted) throw aborted();
    running = true;
    clearTimeout(idle);
    let stop, timer, rejectJob, finished = false;
    const interrupted = new Promise((_, reject) => { rejectJob = reject; });
    stop = () => rejectJob(aborted());
    const alive = () => {
      if (finished) return;
      clearTimeout(timer);
      timer = setTimeout(() => rejectJob(new Error('The local model stopped responding. Try a shorter question, close other tabs, or choose Search only.')), 180000);
    };
    const status = (msg) => { alive(); if (hooks.onProgress) hooks.onProgress(msg); };
    try {
      if (req.signal) req.signal.addEventListener('abort', stop, { once: true });
      status('Opening the built-in model…');
      const run = await Promise.race([start(), interrupted]);
      return await Promise.race([run(req, (t) => { if (!finished) { alive(); if (hooks.onToken) hooks.onToken(t); } }, status), interrupted]);
    } catch (e) {
      release();
      if (e && e.name === 'AbortError') throw e;
      throw new Error('Built-in AI: ' + ((e && e.message) || 'The model could not run on this device.') + ' Search only is still available; no external AI was used.');
    } finally {
      finished = true;
      running = false;
      clearTimeout(timer);
      if (req.signal) req.signal.removeEventListener('abort', stop);
      if (frame) idle = setTimeout(release, 120000);
    }
  }
  PGX.builtin = { chat };
})(window);
