/* ═══════════════════════════════════════════════════════════
   City Runner — Service Worker  (cache-first, fully offline)
   Hosted at: https://adnanghaffar1627.github.io/city-runner/
   ═══════════════════════════════════════════════════════════ */

const CACHE_NAME = 'city-runner-v3';

/* ALL files the game needs — every path is absolute from origin.
   Bump CACHE_NAME to 'city-runner-v4' whenever you add new files. */
const CACHE_URLS = [
  '/city-runner/',
  '/city-runner/index.html',
  '/city-runner/style.css',
  '/city-runner/game.js',
  '/city-runner/manifest.json',
  '/city-runner/service-worker.js',
  '/city-runner/icon-192.png',
  '/city-runner/icon-512.png',
  '/city-runner/screenshot1.png',
  '/city-runner/screenshot2.png',
  '/city-runner/screenshot_wide.png',
];

/* ── INSTALL — pre-cache every file listed above ─────────── */
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        return cache.addAll(CACHE_URLS);
      })
      .then(function() {
        return self.skipWaiting();
      })
  );
});

/* ── ACTIVATE — delete every old city-runner-* cache ──────── */
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(
          keys
            .filter(function(key) {
              return key.startsWith('city-runner-') && key !== CACHE_NAME;
            })
            .map(function(key) {
              return caches.delete(key);
            })
        );
      })
      .then(function() {
        return self.clients.claim();
      })
  );
});

/* ── FETCH — cache-first strategy ─────────────────────────── */
self.addEventListener('fetch', function(event) {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true })
      .then(function(cachedResponse) {

        /* ① Serve from cache — works fully offline */
        if (cachedResponse) {
          return cachedResponse;
        }

        /* ② Not in cache — try the network */
        return fetch(event.request)
          .then(function(networkResponse) {
            /* Cache the new response for next time */
            if (networkResponse && networkResponse.status === 200) {
              var clone = networkResponse.clone();
              caches.open(CACHE_NAME).then(function(cache) {
                cache.put(event.request, clone);
              });
            }
            return networkResponse;
          })
          .catch(function() {
            /* ③ Offline + not cached — return the app shell */
            return caches.match('/city-runner/index.html');
          });
      })
  );
});
