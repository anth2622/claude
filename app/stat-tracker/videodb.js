// Stores game videos on the device (IndexedDB), so film recorded in the app is still there later.

const DB = 'stat-tracker-video', STORE = 'videos';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Storage full?'));
  }));
}

export const saveVideo = (gameId, blob, name) => tx('readwrite', s => s.put({ blob, name, saved: Date.now() }, gameId));
export const loadVideo = gameId => tx('readonly', s => s.get(gameId));
export const deleteVideo = gameId => tx('readwrite', s => s.delete(gameId));
