// IndexedDB wrapper + JSON import/export with schema versioning.
// Exposes window.DB.

(function () {
  'use strict';

  var DB_NAME = 'appavet';
  var DB_VERSION = 2;
  var SCHEMA_VERSION = 2; // bump when JSON shape changes; add a migration in migrate()

  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('orders')) {
          var s = db.createObjectStore('orders', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date', { unique: false });
          s.createIndex('customerId', 'customerId', { unique: false });
        }
        if (!db.objectStoreNames.contains('customers')) {
          var c = db.createObjectStore('customers', { keyPath: 'id', autoIncrement: true });
          c.createIndex('nameLower', 'nameLower', { unique: false });
        }
        if (!db.objectStoreNames.contains('products')) {
          var p = db.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
          p.createIndex('nameLower', 'nameLower', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('expenses')) {
          db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('funding')) {
          db.createObjectStore('funding', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror   = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function tx(stores, mode) {
    return open().then(function (db) {
      var t = db.transaction(stores, mode || 'readonly');
      return t;
    });
  }

  function reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror   = function () { reject(req.error); };
    });
  }

  function all(store) {
    return tx([store]).then(function (t) {
      return reqToPromise(t.objectStore(store).getAll());
    });
  }
  function get(store, id) {
    return tx([store]).then(function (t) {
      return reqToPromise(t.objectStore(store).get(id));
    });
  }
  function put(store, value) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).put(value));
    });
  }
  function add(store, value) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).add(value));
    });
  }
  function del(store, id) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).delete(id));
    });
  }
  function clear(store) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).clear());
    });
  }

  // ==== Customers ====
  function findCustomerByName(name) {
    var key = String(name || '').trim().toLowerCase();
    if (!key) return Promise.resolve(null);
    return all('customers').then(function (rows) {
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].nameLower === key && !rows[i].archived) return rows[i];
      }
      return null;
    });
  }
  function upsertCustomerFromOrder(o) {
    return findCustomerByName(o.customerName).then(function (existing) {
      if (existing) {
        var changed = false;
        if (o.phone1 && existing.phone1 !== o.phone1) { existing.phone1 = o.phone1; changed = true; }
        if (o.phone2 && existing.phone2 !== o.phone2) { existing.phone2 = o.phone2; changed = true; }
        if (o.email  && existing.email  !== o.email ) { existing.email  = o.email;  changed = true; }
        if (o.address && existing.address !== o.address) { existing.address = o.address; changed = true; }
        if (changed) return put('customers', existing).then(function () { return existing.id; });
        return existing.id;
      }
      var record = {
        name: String(o.customerName || '').trim(),
        nameLower: String(o.customerName || '').trim().toLowerCase(),
        phone1: o.phone1 || '',
        phone2: o.phone2 || '',
        email: o.email || '',
        address: o.address || '',
        createdAt: new Date().toISOString()
      };
      return add('customers', record);
    });
  }

  // ==== Products (auto-catalog) ====
  function findProductByName(name) {
    var key = String(name || '').trim().toLowerCase();
    if (!key) return Promise.resolve(null);
    return all('products').then(function (rows) {
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].nameLower === key && !rows[i].archived) return rows[i];
      }
      return null;
    });
  }
  function upsertProductFromLine(line) {
    return findProductByName(line.name).then(function (existing) {
      if (existing) {
        var changed = false;
        // Keep latest seen prices as defaults so the next order pre-fills the most recent values
        if (Number.isFinite(line.costPrice) && existing.defaultCost !== line.costPrice) {
          existing.defaultCost = line.costPrice; changed = true;
        }
        if (Number.isFinite(line.sellPrice) && existing.defaultSell !== line.sellPrice) {
          existing.defaultSell = line.sellPrice; changed = true;
        }
        if (changed) return put('products', existing).then(function () { return existing.id; });
        return existing.id;
      }
      var record = {
        name: String(line.name || '').trim(),
        nameLower: String(line.name || '').trim().toLowerCase(),
        defaultCost: Number.isFinite(line.costPrice) ? line.costPrice : 0,
        defaultSell: Number.isFinite(line.sellPrice) ? line.sellPrice : 0,
        stock: 0,
        createdAt: new Date().toISOString()
      };
      return add('products', record);
    });
  }

  // Apply stock changes for an edit/delete: restores qty from prevOrder, deducts qty from newOrder.
  function applyStockDelta(prevOrder, newOrder) {
    var deltas = {};
    if (prevOrder && Array.isArray(prevOrder.products)) {
      prevOrder.products.forEach(function (l) {
        if (l.productId != null) {
          deltas[l.productId] = (deltas[l.productId] || 0) + (Number(l.qty) || 0);
        }
      });
    }
    if (newOrder && Array.isArray(newOrder.products)) {
      newOrder.products.forEach(function (l) {
        if (l.productId != null) {
          deltas[l.productId] = (deltas[l.productId] || 0) - (Number(l.qty) || 0);
        }
      });
    }
    var ids = Object.keys(deltas);
    if (ids.length === 0) return Promise.resolve();
    return Promise.all(ids.map(function (pid) {
      return get('products', Number(pid)).then(function (p) {
        if (!p) return;
        p.stock = (Number(p.stock) || 0) + deltas[pid];
        return put('products', p);
      });
    }));
  }

  // ==== Orders ====
  function saveOrder(order) {
    // 0) snapshot the previous order (if editing) so we can roll its stock back
    var prevPromise = order.id != null ? get('orders', order.id) : Promise.resolve(null);
    return prevPromise.then(function (prev) {
      // 1) upsert customer + products
      return upsertCustomerFromOrder(order).then(function (customerId) {
        order.customerId = customerId;
        var pPromises = (order.products || []).map(function (line) {
          return upsertProductFromLine(line).then(function (pid) { line.productId = pid; });
        });
        return Promise.all(pPromises).then(function () {
          // 2) compute profit (excluding shipping)
          var profit = 0;
          (order.products || []).forEach(function (l) {
            profit += (Number(l.sellPrice) - Number(l.costPrice)) * Number(l.qty);
          });
          order.profit = profit - (Number(order.discount) || 0) - (Number(order.loss) || 0);
          order.updatedAt = new Date().toISOString();
          if (!order.createdAt) order.createdAt = order.updatedAt;
          // 3) put
          var savePromise;
          if (order.id == null) {
            delete order.id; // let autoIncrement assign
            savePromise = add('orders', order);
          } else {
            savePromise = put('orders', order).then(function () { return order.id; });
          }
          // 4) adjust inventory: restore prev qty's, deduct new qty's
          return savePromise.then(function (id) {
            return applyStockDelta(prev, order).then(function () { return id; });
          });
        });
      });
    });
  }

  function deleteOrder(id) {
    return get('orders', id).then(function (o) {
      if (!o) return;
      return applyStockDelta(o, null).then(function () {
        return del('orders', id);
      });
    });
  }

  // Archive an order: give its stock back (it's no longer active) and flag it.
  function archiveOrder(id) {
    return get('orders', id).then(function (o) {
      if (!o) return;
      return applyStockDelta(o, null).then(function () {
        o.archived = true; o.archivedAt = new Date().toISOString();
        return put('orders', o);
      });
    });
  }
  // Restore an archived order: re-consume its stock and clear the flag.
  function restoreOrder(id) {
    return get('orders', id).then(function (o) {
      if (!o) return;
      return applyStockDelta(null, o).then(function () {
        o.archived = false; delete o.archivedAt;
        return put('orders', o);
      });
    });
  }

  function getMeta(key) {
    return get('meta', key).then(function (r) { return r ? r.value : null; });
  }
  function setMeta(key, value) {
    return put('meta', { key: key, value: value });
  }

  // ==== Export / Import ====
  function exportAll() {
    return Promise.all([all('orders'), all('customers'), all('products'), all('expenses'), all('funding')])
      .then(function (rs) {
        return {
          appavet: true,
          schemaVersion: SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
          orders: rs[0],
          customers: rs[1],
          products: rs[2],
          expenses: rs[3],
          funding: rs[4]
        };
      });
  }

  function migrate(data) {
    if (!data || data.appavet !== true) throw new Error('Not an Appavet export file.');
    var v = Number(data.schemaVersion || 0);
    // Bumping example: if (v < 2) { data = migrateV1toV2(data); v = 2; }
    if (v > SCHEMA_VERSION) {
      throw new Error('Export was made by a newer version (' + v +
                      ') than this app supports (' + SCHEMA_VERSION + '). Please update the app first.');
    }
    return data;
  }

  // mode: 'replace' (clear and import) or 'merge' (add as new, ids reassigned)
  function importAll(data, mode) {
    data = migrate(data);
    var orders    = Array.isArray(data.orders)    ? data.orders    : [];
    var customers = Array.isArray(data.customers) ? data.customers : [];
    var products  = Array.isArray(data.products)  ? data.products  : [];
    var expenses  = Array.isArray(data.expenses)  ? data.expenses  : [];
    var funding   = Array.isArray(data.funding)   ? data.funding   : [];
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(['orders','customers','products','expenses','funding'], 'readwrite');
        t.oncomplete = function () { resolve(); };
        t.onerror = function () { reject(t.error); };
        var os = t.objectStore('orders');
        var cs = t.objectStore('customers');
        var ps = t.objectStore('products');
        var es = t.objectStore('expenses');
        var fs = t.objectStore('funding');
        if (mode === 'replace') {
          os.clear(); cs.clear(); ps.clear(); es.clear(); fs.clear();
        }
        if (mode === 'merge') {
          // strip ids so autoincrement assigns fresh ones
          customers.forEach(function (c) { delete c.id; cs.add(c); });
          products .forEach(function (p) { delete p.id; ps.add(p); });
          orders   .forEach(function (o) { delete o.id; delete o.customerId; os.add(o); });
          expenses .forEach(function (x) { delete x.id; es.add(x); });
          funding  .forEach(function (f) { delete f.id; fs.add(f); });
        } else {
          customers.forEach(function (c) { cs.put(c); });
          products .forEach(function (p) { ps.put(p); });
          orders   .forEach(function (o) { os.put(o); });
          expenses .forEach(function (x) { es.put(x); });
          funding  .forEach(function (f) { fs.put(f); });
        }
      });
    }).then(function () {
      return setMeta('lastBackup', new Date().toISOString());
    });
  }

  function wipeAll() {
    return Promise.all([clear('orders'), clear('customers'), clear('products'), clear('expenses'), clear('funding')]);
  }

  window.DB = {
    open: open,
    all: all,
    get: get,
    put: put,
    add: add,
    del: del,
    clear: clear,
    saveOrder: saveOrder,
    deleteOrder: deleteOrder,
    archiveOrder: archiveOrder,
    restoreOrder: restoreOrder,
    findCustomerByName: findCustomerByName,
    findProductByName: findProductByName,
    getMeta: getMeta,
    setMeta: setMeta,
    exportAll: exportAll,
    importAll: importAll,
    wipeAll: wipeAll,
    SCHEMA_VERSION: SCHEMA_VERSION
  };
})();
