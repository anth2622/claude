// Caches the app's own files. Slates, injuries and lines always come live from the network.
const CACHE = 'lineup-lab-v15';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'sources.js', 'salary-file.js', 'scoring.js', 'project.js', 'model.js', 'news.js', 'props.js', 'ceiling.js', 'past.js', 'changes.js', 'ownership.js', 'starters.js', 'record.js', 'solver.js', 'solver-worker.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('lineup-lab') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first; fall back to cache when offline. no-cache: always ask the server whether the file changed, or the
  // browser can keep serving the old one for a while after an update.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))),
  );
});
