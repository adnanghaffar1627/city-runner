/* ═══════════════════════════════════════════════════════════
   City Runner — Service Worker
   Hosted at: https://adnanghaffar1627.github.io/city-runner/

   Strategy: cache-first for every game file.
             On install, ALL assets are pre-cached so the app
             works fully offline after the first load.
   ═══════════════════════════════════════════════════════════ */

const CACHE_VERSION = 'v3';
const CACHE_NAME    = 'city-runner-' + CACHE_VERSION;

// ── Base path MUST match the GitHub Pages sub-folder ─────────
const BASE = '/city-runner';

// ── Every file the game needs — absolute paths from origin ───
// Update this list if you add new files and bump CACHE_VERSION.
const CORE_ASSETS = [
  BASE + '/',
  BASE + '/index.html',
  BASE + '/style.css',
  BASE + '/game.js',
  BASE + '/manifest.json',
  BASE + '/service-worker.js',
  BASE + '/assets/icon-192.png',
  BASE + '/assets/icon-512.png',
  BASE + '/screenshot1.png',
  BASE + '/screenshot2.png',
  BASE + '/screenshot_wide.png',
];

// ── INSTALL — fetch and cache every asset ────────────────────
self.addEventListener('install', function(event) {
  console.log('[SW] Installing cache:', CACHE_NAME);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        console.log('[SW] Pre-caching', CORE_ASSETS.length, 'files');
        return cache.addAll(CORE_ASSETS);
      })
      .then(function() {
        console.log('[SW] All files cached — activating immediately');
        return self.skipWaiting();
      })
      .catch(function(err) {
        console.error('[SW] Pre-cache failed:', err);
      })
  );
});

// ── ACTIVATE — delete every old city-runner-* cache ──────────
self.addEventListener('activate', function(event) {
  console.log('[SW] Activating:', CACHE_NAME);
  event.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(
          keys
            .filter(function(key) {
              return key.startsWith('city-runner-') && key !== CACHE_NAME;
            })
            .map(function(key) {
              console.log('[SW] Deleting old cache:', key);
              return caches.delete(key);
            })
        );
      })
      .then(function() {
        console.log('[SW] Claiming all clients');
        return self.clients.claim();
      })
  );
});

// ── FETCH — cache-first, network fallback ────────────────────
self.addEventListener('fetch', function(event) {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true })
      .then(function(cached) {

        // ① Serve from cache immediately (offline-capable)
        if (cached) {
          return cached;
        }

        // ② Not in cache — try the network
        return fetch(event.request)
          .then(function(response) {
            // Cache any new valid same-origin response for future offline use
            if (response && response.status === 200 && response.type === 'basic') {
              var toCache = response.clone();
              caches.open(CACHE_NAME).then(function(cache) {
                cache.put(event.request, toCache);
              });
            }
            return response;
          })
          .catch(function() {
            // ③ Offline and not cached — return the app shell for navigations
            if (event.request.destination === 'document' ||
                event.request.mode === 'navigate') {
              return caches.match(BASE + '/index.html');
            }
            // For other assets, return a minimal offline response
            return new Response('Offline', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: { 'Content-Type': 'text/plain' }
            });
          });
      })
  );
});
