/**
 * Keeping the Pastor's work safe on his phone.
 *
 * Everything he types and every photo he picks is saved on the phone as he goes (in the browser's
 * own storage, IndexedDB), so a phone call, a flat battery, the browser being closed, or a lost
 * signal never loses his announcement. He can carry on where he left off.
 *
 * Small settings (this phone's key, his name, the last list of announcements) are kept in
 * localStorage.
 */

const DB_NAME = 'goshen-editor';
const STORE = 'drafts';
const memory = new Map();          // used if the phone's browser won't let us save (very rare)
let dbPromise = null;
export let storageWorks = true;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      let req;
      try {
        if (!('indexedDB' in window)) { resolve(null); return; }
        req = indexedDB.open(DB_NAME, 1);
      } catch {
        resolve(null);
        return;
      }
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
      setTimeout(() => resolve(null), 4000);  // some private modes never answer
    });
  }
  return dbPromise;
}

function run(mode, fn) {
  return openDb().then((db) => {
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      let tx;
      try { tx = db.transaction(STORE, mode); } catch (err) { reject(err); return; }
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('aborted'));
    });
  });
}

/** The unfinished announcement in a slot ('main' or 'practice'), or null. */
export async function loadDraft(slot) {
  try {
    const d = await run('readonly', (s) => s.get(slot));
    if (d !== undefined) return d || null;
  } catch { /* fall back */ }
  return memory.get(slot) || null;
}

export async function saveDraft(slot, draft) {
  memory.set(slot, draft);
  try {
    const db = await openDb();
    if (!db) { storageWorks = false; return false; }
    await run('readwrite', (s) => s.put(draft, slot));
    storageWorks = true;
    return true;
  } catch {
    // Full storage: keep the words at least (photos can be picked again).
    try {
      await run('readwrite', (s) => s.put({ ...draft, photos: draft.photos.map((p) => ({ ...p, blob: null })) }, slot));
    } catch { /* nothing more we can do */ }
    storageWorks = false;
    return false;
  }
}

export async function deleteDraft(slot) {
  memory.delete(slot);
  try { await run('readwrite', (s) => s.delete(slot)); } catch { /* not important */ }
}

/* ───────────── Small settings ───────────── */

const PREFIX = 'goshen-editor:';
export const settings = {
  get(name, fallback = null) {
    try {
      const v = localStorage.getItem(PREFIX + name);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(name, value) {
    try { localStorage.setItem(PREFIX + name, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(name) {
    try { localStorage.removeItem(PREFIX + name); } catch { /* not important */ }
  },
};

/** Ask the browser not to clear our storage when the phone is short of space. */
export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* not important */ }
}
