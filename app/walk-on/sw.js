// Change the number in CACHE with every release: that is how installed apps notice an update.
// Caches the app so it plays offline.
const CACHE = 'walk-on-v5';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'logic.js', 'art.js', 'court.js', 'field.js', 'gl.js', 'photos/wood.jpg', 'photos/grass.jpg', 'models/body.js', 'vendor/three.module.min.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('walk-on') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first so updates show up; fall back to cache when offline.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // ask the server, never trust the phone's stored copy
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))),
  );
});
