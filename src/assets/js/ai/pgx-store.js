/* PGX.store: IndexedDB persistence for knowledge sources, chunks, chats, reports and small key/value data.
   Falls back to memory (this tab only) when the browser blocks IndexedDB, and says so via PGX.store.persistent. */
(function (root) {
  'use strict';
  var PGX = (root.PGX = root.PGX || {});
  var DB_NAME = 'pgx-oracle';
  var DB_VERSION = 1;
  var STORES = {
    kv: { keyPath: 'k' },
    sources: { keyPath: 'id' },
    chunks: { keyPath: 'id', indexes: { sourceId: 'sourceId' } },
    chats: { keyPath: 'id', indexes: { updatedAt: 'updatedAt' } },
    reports: { keyPath: 'id', indexes: { createdAt: 'createdAt' } },
    radar: { keyPath: 'k' },
  };

  var dbPromise = null;
  var memory = {};
  var persistent = false;
  Object.keys(STORES).forEach(function (s) { memory[s] = new Map(); });

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!root.indexedDB) return resolve(null);
      var req;
      try { req = root.indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        var db = req.result;
        Object.keys(STORES).forEach(function (name) {
          if (db.objectStoreNames.contains(name)) return;
          var os = db.createObjectStore(name, { keyPath: STORES[name].keyPath });
          var ix = STORES[name].indexes || {};
          Object.keys(ix).forEach(function (i) { os.createIndex(i, ix[i]); });
        });
      };
      req.onsuccess = function () {
        persistent = true;
        req.result.onversionchange = function () { req.result.close(); dbPromise = null; };
        resolve(req.result);
      };
      req.onerror = req.onblocked = function () { resolve(null); };
    });
    return dbPromise;
  }

  function run(store, mode, fn) {
    return open().then(function (db) {
      if (!db) return fn(null, memory[store]);
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction(store, mode); } catch (e) { return reject(e); }
        var os = tx.objectStore(store);
        var result;
        Promise.resolve(fn(os, null)).then(function (r) { result = r; }, reject);
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('Storage failed')); };
      });
    });
  }

  function wrap(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function keyOf(store, v) { return v[STORES[store].keyPath]; }

  var api = {
    open: open,
    get persistent() { return persistent; },
    get: function (store, key) {
      return run(store, 'readonly', function (os, m) { return m ? m.get(key) : wrap(os.get(key)); });
    },
    put: function (store, value) {
      return run(store, 'readwrite', function (os, m) { if (m) { m.set(keyOf(store, value), value); return value; } return wrap(os.put(value)).then(function () { return value; }); });
    },
    putMany: function (store, values) {
      if (!values.length) return Promise.resolve([]);
      return run(store, 'readwrite', function (os, m) {
        if (m) { values.forEach(function (v) { m.set(keyOf(store, v), v); }); return values; }
        values.forEach(function (v) { os.put(v); });
        return values;
      });
    },
    del: function (store, key) {
      return run(store, 'readwrite', function (os, m) { if (m) { m.delete(key); return; } os.delete(key); });
    },
    all: function (store) {
      return run(store, 'readonly', function (os, m) { return m ? Array.from(m.values()) : wrap(os.getAll()); });
    },
    count: function (store) {
      return run(store, 'readonly', function (os, m) { return m ? m.size : wrap(os.count()); });
    },
    byIndex: function (store, index, value) {
      return run(store, 'readonly', function (os, m) {
        if (m) return Array.from(m.values()).filter(function (v) { return v[index] === value; });
        return wrap(os.index(index).getAll(IDBKeyRange.only(value)));
      });
    },
    delByIndex: function (store, index, value) {
      return run(store, 'readwrite', function (os, m) {
        if (m) { Array.from(m.entries()).forEach(function (e) { if (e[1][index] === value) m.delete(e[0]); }); return; }
        return new Promise(function (resolve, reject) {
          var cur = os.index(index).openKeyCursor(IDBKeyRange.only(value));
          cur.onsuccess = function () {
            var c = cur.result;
            if (!c) return resolve();
            os.delete(c.primaryKey);
            c.continue();
          };
          cur.onerror = function () { reject(cur.error); };
        });
      });
    },
    clear: function (store) {
      return run(store, 'readwrite', function (os, m) { if (m) { m.clear(); return; } os.clear(); });
    },
    kv: {
      get: function (k, d) { return api.get('kv', k).then(function (r) { return r === undefined ? d : r.v; }); },
      set: function (k, v) { return api.put('kv', { k: k, v: v }); },
      del: function (k) { return api.del('kv', k); },
    },
    // Ask the browser not to evict our data when disk space is low (best effort, may need a user gesture).
    persist: function () {
      return root.navigator.storage && root.navigator.storage.persist ? root.navigator.storage.persist().catch(function () { return false; }) : Promise.resolve(false);
    },
    estimate: function () {
      return root.navigator.storage && root.navigator.storage.estimate ? root.navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null);
    },
    exportAll: function () {
      return Promise.all(['sources', 'chunks', 'chats', 'reports'].map(function (s) { return api.all(s); })).then(function (r) {
        return { format: 'pgx-backup', version: 1, exportedAt: new Date().toISOString(), sources: r[0], chunks: r[1], chats: r[2], reports: r[3] };
      });
    },
    importAll: function (data) {
      if (!data || data.format !== 'pgx-backup') return Promise.reject(new Error('This file is not an Oracle backup.'));
      return Promise.all(['sources', 'chunks', 'chats', 'reports'].map(function (s) { return api.putMany(s, Array.isArray(data[s]) ? data[s] : []); })).then(function () {
        return { sources: (data.sources || []).length, chats: (data.chats || []).length, reports: (data.reports || []).length };
      });
    },
    wipe: function () {
      return Promise.all(Object.keys(STORES).map(function (s) { return api.clear(s); }));
    },
  };
  PGX.store = api;
})(typeof window !== 'undefined' ? window : globalThis);
