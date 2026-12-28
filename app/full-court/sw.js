// Change the number in CACHE with every release: that is how installed apps notice an update.
// Caches the app so it opens offline. Videos need a connection. The camera coach (vendor/) is big, so it's kept after its first use.
const CACHE = 'full-court-v4';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'game.js', 'moves.js', 'drills.js', 'figure.js', 'coach.js', 'coach-drills.js', 'camera.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('full-court') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // The camera coach's files never change between releases, so the saved copy is always right.
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Network first so updates show up; fall back to cache when offline.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // ask the server, never trust the phone's stored copy
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))),
  );
});
