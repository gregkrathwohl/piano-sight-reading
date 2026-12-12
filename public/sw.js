// Lets the game install as an app (Chrome on the Fire tablet wants a service worker
// for that) and open without a connection. Always tries the network first, so a new
// version shows up as soon as you're online; the cache is only the offline fallback.
// The deploy replaces ?v=dev with the commit, so each version gets a fresh cache.
const CACHE = 'sight-reading-?v=dev';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' })));
});
