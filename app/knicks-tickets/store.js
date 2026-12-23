// Keeps every price check on this device (IndexedDB): one record per game, holding its history.
const DB = 'knicks-tickets', STORE = 'history';

function tx(mode, fn) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, t = db.transaction(STORE, mode), r = fn(t.objectStore(STORE));
      t.oncomplete = () => { db.close(); resolve(r.result); };
      t.onerror = t.onabort = () => { db.close(); reject(t.error || new Error('Storage is full')); };
    };
  });
}

export async function loadAll() {
  const [keys, values] = await Promise.all([tx('readonly', s => s.getAllKeys()), tx('readonly', s => s.getAll())]);
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
}
export const saveHistory = (gameId, history) => tx('readwrite', s => s.put(history, gameId));
