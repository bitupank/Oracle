/* PGX.kb: the knowledge a person adds. Two scopes share one data shape:
   - browser: stored in this browser (IndexedDB), searched locally, no login needed
   - shared: stored on the Oracle server (needs server mode and a signed-in member)
   Requires PGX.core, PGX.store, PGX.chunk. PGX.extract is loaded on demand when adding content. */
(function (root) {
  'use strict';
  var PGX = root.PGX;
  var core = PGX.core;
  var store = PGX.store;
  var MIN_EVERY = 15;
  var index = null;
  var building = null;

  function ensureIndex() {
    if (index) return Promise.resolve(index);
    if (!building) building = store.all('chunks').then(function (all) { index = PGX.chunk.createIndex(all); return index; });
    return building;
  }
  function extractor() { return core.load('extract').then(function () { return PGX.extract; }); }
  function iso() { return new Date().toISOString(); }

  function newSource(p) {
    return Object.assign({
      id: core.uid('src'), scope: 'browser', bytes: 0, charCount: 0, chunkCount: 0, tags: [], status: 'pending',
      refresh: { mode: 'manual', everyMin: 1440 }, addedAt: iso(), history: [], authType: 'none',
    }, p);
  }
  function pushHistory(src, e) { src.history = [Object.assign({ at: iso() }, e)].concat(src.history || []).slice(0, 20); }
  function clampEvery(m) { m = Math.round(Number(m) || 1440); return Math.max(MIN_EVERY, m); }
  function scheduleNext(src) {
    if (src.kind !== 'link' || !src.refresh || src.refresh.mode !== 'auto') { delete src.nextDueAt; return; }
    src.nextDueAt = new Date(Date.now() + src.refresh.everyMin * 60000).toISOString();
  }

  function saveExtracted(src, ex) {
    return extractor().then(function (X) {
      var chunks = X.toChunks(src.id, ex);
      return Promise.all([X.hash(ex.text), ensureIndex(), store.delByIndex('chunks', 'sourceId', src.id)]).then(function (r) {
        r[1].removeSource(src.id);
        r[1].add(chunks);
        src.chunkCount = chunks.length;
        src.charCount = ex.text.length;
        src.contentHash = r[0];
        return store.putMany('chunks', chunks);
      });
    });
  }

  function friendlyFetchError(e, url) {
    if (e && e.name === 'AbortError') return 'The page took too long to answer.';
    if (/^http:/i.test(url) && root.location.protocol === 'https:') return 'This page is not secure (http) and the Oracle is. The browser blocks that. Use the https version of the link.';
    return 'This browser was not allowed to read that page. Most sites do not let other sites read them. You can: run the Oracle server (node server/index.mjs) and add the link there, use the clipper bookmarklet on the page, or upload the file or paste the text.';
  }

  var kb = {
    ready: ensureIndex,
    // Forget the in-memory search index so it is rebuilt from storage (call after importing a backup).
    reset: function () { index = null; building = null; },

    // ----- browser scope -----
    listLocal: function () {
      return store.all('sources').then(function (a) { return a.sort(function (x, y) { return String(y.addedAt).localeCompare(String(x.addedAt)); }); });
    },
    addFile: function (file, opts) {
      opts = opts || {};
      var src = newSource({ kind: 'file', title: opts.title || file.name, fileName: file.name, mime: file.type, bytes: file.size, tags: opts.tags || [] });
      return file.arrayBuffer().then(function (buf) {
        return extractor().then(function (X) { return X.fromBytes(new Uint8Array(buf), { name: file.name, mime: file.type }); });
      }).then(function (ex) {
        if (!ex.text || ex.text.trim().length < 5) throw new Error('No readable text was found in this file.');
        if (!opts.title && ex.title) src.title = ex.title.slice(0, 200);
        return saveExtracted(src, ex);
      }).then(function () {
        src.status = 'ok';
        src.lastFetchedAt = src.lastChangedAt = iso();
        pushHistory(src, { status: 'ok', changed: false, bytes: src.bytes, note: 'Added.' });
        store.persist();
        return store.put('sources', src);
      });
    },
    addText: function (o) {
      var text = String(o.text || '');
      if (text.trim().length < 5) return Promise.reject(new Error('There is no text to add.'));
      var src = newSource({ kind: o.kind === 'clip' ? 'clip' : 'text', title: String(o.title || 'Pasted text').slice(0, 200), url: o.url || undefined, bytes: text.length, tags: o.tags || [], notes: o.notes });
      return saveExtracted(src, { kind: 'txt', title: src.title, text: text, meta: {} }).then(function () {
        src.status = 'ok';
        src.lastFetchedAt = src.lastChangedAt = iso();
        pushHistory(src, { status: 'ok', changed: false, bytes: src.bytes, note: 'Added.' });
        return store.put('sources', src);
      });
    },
    addLink: function (o) {
      var url;
      try { url = new URL(String(o.url).trim()); } catch (e) { return Promise.reject(new Error('That does not look like a web address. Start it with https://')); }
      if (!/^https?:$/.test(url.protocol)) return Promise.reject(new Error('Only http and https links can be added.'));
      var src = newSource({ kind: 'link', url: url.toString(), title: o.title || url.hostname + url.pathname, titleEdited: Boolean(o.title && String(o.title).trim()), tags: o.tags || [], refresh: { mode: (o.refresh && o.refresh.mode) || 'auto', everyMin: clampEvery(o.refresh && o.refresh.everyMin) } });
      return kb.pull(src).then(function (r) {
        if (r.error) throw new Error(r.error);
        return store.put('sources', src);
      });
    },
    // Fetch a link from this browser. Fills src in place; resolves {changed} or {error}.
    pull: function (src) {
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 25000);
      return fetch(src.url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal }).then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw Object.assign(new Error(r.status === 401 || r.status === 403 ? 'This page needs you to sign in. Use the clipper bookmarklet while signed in, or add it on the server with credentials.' : 'The page answered with an error (' + r.status + ').'), { handled: true });
        return r.arrayBuffer().then(function (buf) { return { buf: buf, type: r.headers.get('content-type') || '' }; });
      }).then(function (res) {
        return extractor().then(function (X) { return X.fromBytes(new Uint8Array(res.buf), { name: src.url.split('/').pop() || 'page', mime: res.type, url: src.url }).then(function (ex) { return { ex: ex, size: res.buf.byteLength, type: res.type }; }); });
      }).then(function (r) {
        if (!r.ex.text || r.ex.text.trim().length < 20) throw Object.assign(new Error('No readable text was found. The page may load its content with JavaScript. Try the clipper bookmarklet.'), { handled: true });
        return extractor().then(function (X) {
          return X.hash(r.ex.text).then(function (hash) {
            var at = iso();
            src.lastFetchedAt = at;
            src.bytes = r.size;
            src.mime = r.type;
            if (hash === src.contentHash) {
              src.status = 'ok'; delete src.error;
              pushHistory(src, { status: 'unchanged', changed: false, bytes: r.size, note: 'Fetched again; the text is identical.' });
              scheduleNext(src);
              return { changed: false };
            }
            var changed = Boolean(src.contentHash);
            if (!src.titleEdited && r.ex.title) src.title = r.ex.title.slice(0, 200);
            return saveExtracted(src, r.ex).then(function () {
              src.status = 'ok'; delete src.error; src.lastChangedAt = at;
              pushHistory(src, { status: 'ok', changed: changed, bytes: r.size, note: changed ? 'New content found and re-indexed.' : 'Added.' });
              scheduleNext(src);
              return { changed: true };
            });
          });
        });
      }).catch(function (e) {
        clearTimeout(timer);
        var msg = e && e.handled ? e.message : friendlyFetchError(e, src.url);
        src.status = 'error';
        src.error = msg;
        src.lastFetchedAt = iso();
        pushHistory(src, { status: 'error', changed: false, note: msg });
        scheduleNext(src);
        return { error: msg };
      });
    },
    refresh: function (id) {
      return store.get('sources', id).then(function (src) {
        if (!src) throw new Error('That source was not found.');
        if (src.kind !== 'link') throw new Error('Uploaded files and pasted text cannot be refreshed. Add the new version instead.');
        return kb.pull(src).then(function (r) { return store.put('sources', src).then(function () { return Object.assign({ source: src }, r); }); });
      });
    },
    // Refresh links that are due. Call when the page opens and on a timer while it stays open.
    refreshDue: function () {
      return kb.listLocal().then(function (list) {
        var now = Date.now();
        var due = list.filter(function (s) { return s.kind === 'link' && s.refresh && s.refresh.mode === 'auto' && (!s.nextDueAt || Date.parse(s.nextDueAt) <= now); });
        var out = { checked: 0, changed: 0, failed: 0 };
        return due.reduce(function (p, s) {
          return p.then(function () { return kb.pull(s).then(function (r) { out.checked++; if (r.changed) out.changed++; if (r.error) out.failed++; return store.put('sources', s); }); });
        }, Promise.resolve()).then(function () { return out; });
      });
    },
    update: function (id, patch) {
      return store.get('sources', id).then(function (src) {
        if (!src) throw new Error('That source was not found.');
        if (typeof patch.title === 'string' && patch.title.trim()) { src.title = patch.title.trim().slice(0, 200); src.titleEdited = true; }
        if (Array.isArray(patch.tags)) src.tags = patch.tags.map(function (t) { return String(t).slice(0, 40); }).slice(0, 12);
        if (typeof patch.notes === 'string') src.notes = patch.notes.slice(0, 1000);
        if (patch.refresh && src.kind === 'link') { src.refresh = { mode: patch.refresh.mode === 'auto' ? 'auto' : 'manual', everyMin: clampEvery(patch.refresh.everyMin) }; scheduleNext(src); }
        return store.put('sources', src);
      });
    },
    remove: function (id) {
      return Promise.all([store.del('sources', id), store.delByIndex('chunks', 'sourceId', id), ensureIndex().then(function (i) { i.removeSource(id); })]);
    },
    chunksOf: function (id) { return store.byIndex('chunks', 'sourceId', id); },
    searchLocal: function (query, o) {
      o = o || {};
      return Promise.all([ensureIndex(), kb.listLocal()]).then(function (r) {
        var byId = {};
        r[1].forEach(function (s) { byId[s.id] = s; });
        return r[0].search(query, { k: o.k || 8, sourceIds: o.sourceIds }).map(function (h) {
          var s = byId[h.chunk.sourceId] || {};
          return { scope: 'browser', score: h.score, source: { id: s.id, title: s.title, url: s.url, kind: s.kind, fileName: s.fileName }, chunk: { id: h.chunk.id, text: h.chunk.text, heading: h.chunk.heading, page: h.chunk.page } };
        });
      });
    },

    // ----- shared scope (server) -----
    sharedAvailable: function () {
      return core.ready().then(function (c) { return Boolean(c.info) && (c.role === 'member' || c.role === 'admin' || (c.info.features && c.info.features.publicKnowledge)); });
    },
    canWriteShared: function () { return core.ready().then(function (c) { return Boolean(c.info) && (c.role === 'member' || c.role === 'admin'); }); },
    listShared: function () { return core.get('api/knowledge/sources').then(function (r) { return r.sources.map(function (s) { return Object.assign({ scope: 'shared' }, s); }); }); },
    searchShared: function (query, o) {
      return core.get('api/knowledge/search?q=' + encodeURIComponent(query) + '&k=' + ((o && o.k) || 8)).then(function (r) { return r.hits.map(function (h) { return Object.assign({ scope: 'shared' }, h); }); });
    },
    addSharedLink: function (o) { return core.post('api/knowledge/sources', Object.assign({ kind: 'link' }, o)).then(function (r) { return r.source; }); },
    addSharedText: function (o) { return core.post('api/knowledge/sources', { kind: o.kind === 'clip' ? 'clip' : 'text', title: o.title, text: o.text, url: o.url, tags: o.tags }).then(function (r) { return r.source; }); },
    addSharedFile: function (file, o) {
      o = o || {};
      return core.post('api/knowledge/sources', file, { headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name), 'x-title': o.title ? encodeURIComponent(o.title) : '', 'x-tags': (o.tags || []).join(',') } }).then(function (r) { return r.source; });
    },
    updateShared: function (id, patch) { return core.patch('api/knowledge/sources/' + encodeURIComponent(id), patch).then(function (r) { return r.source; }); },
    removeShared: function (id) { return core.del('api/knowledge/sources/' + encodeURIComponent(id)); },
    refreshShared: function (id, force) { return core.post('api/knowledge/sources/' + encodeURIComponent(id) + '/refresh', { force: Boolean(force) }); },
    refreshAllShared: function (force) { return core.post('api/knowledge/refresh-all', { force: Boolean(force) }); },

    // ----- clipper: a bookmarklet on any page opens the Oracle with the page text in window.name -----
    clipperHref: function () {
      var target = new URL(core.root + 'ai/knowledge.html', root.location.href).href;
      var code = "(function(){var t=(window.getSelection().toString()||document.body.innerText||'').slice(0,2000000);" +
        "window.open(" + JSON.stringify(target) + ",'pgx-clip:'+encodeURIComponent(JSON.stringify({u:location.href,t:document.title,x:t})));})()";
      return 'javascript:' + encodeURIComponent(code);
    },
    readClip: function () {
      var n = root.name || '';
      if (n.indexOf('pgx-clip:') !== 0) return null;
      root.name = '';
      try {
        var o = JSON.parse(decodeURIComponent(n.slice(9)));
        return o && typeof o.x === 'string' ? { url: String(o.u || ''), title: String(o.t || 'Clipped page'), text: o.x } : null;
      } catch (e) { return null; }
    },
  };
  PGX.kb = kb;
})(typeof window !== 'undefined' ? window : globalThis);
