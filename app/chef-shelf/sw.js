// Caches the whole cookbook so it opens offline in the kitchen.
const CACHE = 'chef-shelf-v4';
const PHOTOS = 'chef-shelf-photos-2'; // kept when the app updates; raise the number if a photo is replaced
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'kitchen.js', 'recipes.js', 'art.js', 'library.js', 'improvise.js', 'cuisines.js', 'photos.js', 'plan.js',
  ...['west-europe', 'north-europe', 'east-asia', 'south-asia', 'americas', 'middle-east-africa', 'italian-home', 'american-home', 'seafood-soups-salads', 'breakfast-sides-sweets', 'world-classics', 'far-and-wide'].map(f => `library/${f}.js`),
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('chef-shelf') && k !== CACHE && k !== PHOTOS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Use the saved copy. They're saved as you see them.
  if (url.pathname.includes('/photos/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(PHOTOS).then(c => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Network first so updates show up; fall back to cache when offline.
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))),
  );
});
