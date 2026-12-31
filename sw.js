// ISHEMA Piano Beatz service worker — offline-first, cache-first for app shell.
// Bump CACHE_VERSION on every release so `sw.js` changes, which triggers the
// in-app "new version available" toast (see js/ui.js showUpdateToast).
const CACHE_VERSION = 'ishema-v2.8.0';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/ishema-ui.css',
  './css/ui-3d.css',
  './assets/fonts/outfit-latin-var.woff2',
  './assets/fonts/inter-latin-var.woff2',
  './assets/fonts/atkinson-latin-400.woff2',
  './assets/fonts/atkinson-latin-700.woff2',
  './assets/bg/person.jpg',
  './assets/avatar-default.svg',
  './js/config.js',
  './js/ui-config.js',
  './js/utils.js',
  './js/contrast.js',
  './js/tokens.js',
  './js/appearance.js',
  './js/storage.js',
  './js/i18n.js',
  './js/audio.js',
  './js/analyzer.js',
  './js/chart.js',
  './js/library.js',
  './js/validate.js',
  './js/particles.js',
  './js/render.js',
  './js/input.js',
  './js/neon-engine.js',
  './js/three-chance.js',
  './js/beat-sync.js',
  './js/game.js',
  './js/editor.js',
  './js/share.js',
  './js/artists.js',
  './js/progress.js',
  './js/score-sync.js',
  './js/purchase.js',
  './js/ads.js',
  './js/auth.js',
  './js/motion.js',
  './js/emotion.js',
  './js/mascot.js',
  './js/ui.js',
  './js/main.js',
  './songs/index.json',
  './songs/featured.json',
  './songs/credits.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './icons/favicon-64.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION && k !== RUNTIME_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch cross-origin

  // Navigation: network-first so updates land, fall back to cached shell offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Everything else: cache-first, then fill the runtime cache.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
