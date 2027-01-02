/* Keeps the app working without internet after the first visit. Bump VERSION when files change. */
const VERSION = 'amk-qp-v10';
const FILES = ['./', 'index.html', 'css/pad.css', 'css/app.css', 'js/data.js', 'js/packs.js', 'js/app.js', 'js/config.js', 'manifest.json',
  'assets/lime.jpg', 'assets/epoxy.jpg', 'assets/water.jpg', 'assets/logo-white.png', 'assets/icon.png', 'assets/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Network first, so updates show at once; the saved copy is used when there is no internet.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && (new URL(e.request.url).origin === location.origin || e.request.url.includes('cdnjs') || e.request.url.includes('fonts.g'))) {
      const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request)));
});
