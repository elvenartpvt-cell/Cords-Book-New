// Keeps the app working without internet.
// Online: always takes the newest app from the site (so updates show at once, on Home Screen apps too).
// Offline: uses the saved copy.
const CACHE = 'chordbook-v33d';
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png', './favicon-32.png', './icon-maskable-512.png', './js-logo.png', './js-badge.png'];

self.addEventListener('install', e => {
  // 'reload' = skip the phone's browser cache, so a new version never saves an old copy
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('u') || url.pathname.endsWith('version.json')) return; // update checks always ask the site itself
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (isPage) {
    // network first (fresh, no browser cache), 9 s limit, then the saved copy
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 9000))
        ]);
        if (res.ok) { cache.put('./index.html', res.clone()); return res; }
        throw new Error('HTTP ' + res.status);
      } catch (err) {
        return (await cache.match('./index.html')) || (await cache.match(e.request, { ignoreSearch: true })) || fetch(e.request);
      }
    })());
    return;
  }
  // pictures and other files: saved copy first; a new ?v= number fetches the new picture
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }))));
});
