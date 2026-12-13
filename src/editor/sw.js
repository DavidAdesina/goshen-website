/*
 * Keeps a copy of the announcements editor on the Pastor's phone, so it opens even with no signal
 * (he can write, and it is saved on the phone until he has signal to put it on the website).
 *
 * Careful by design:
 *   - the editor page itself always comes fresh from the website when there is a connection;
 *     the saved copy is only used when there isn't;
 *   - only the editor's own files are kept, all named with this version, and older copies are
 *     deleted when a new version arrives;
 *   - nothing to do with the server (/api/), the live check or the rest of the website is touched.
 */
const VERSION = '__VERSION__';
const CACHE = `goshen-editor-${VERSION}`;
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res.ok) await cache.put(url, res);
      } catch { /* the next visit tries again */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('goshen-editor-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (req.mode === 'navigate' && (path === '/editor' || path === '/editor.html')) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/editor.html', copy)).catch(() => {});
        }
        return res;
      } catch {
        const saved = await caches.match('/editor.html');
        return saved || Response.error();
      }
    })());
    return;
  }
  const key = path + url.search;
  if (!FILES.includes(key)) return;
  event.respondWith((async () => {
    const saved = await caches.match(key);
    if (saved) return saved;
    return fetch(req);
  })());
});
