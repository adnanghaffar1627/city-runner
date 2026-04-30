/* ═══════════════════════════════════════════════════════
   City Runner — Service Worker
   Strategy : cache-first for all game assets.
              Network fallback caches fresh responses.
              Old cache versions are purged on activate.
   ═══════════════════════════════════════════════════════ */

// ── Version this string whenever you deploy new files ──
const CACHE_VERSION = 'v2';
const CACHE_NAME    = `city-runner-${CACHE_VERSION}`;

// Every file the game needs to run fully offline
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './game.js',
  './manifest.json',
  './service-worker.js',
  './assets/icon-192.png',
  './assets/icon-512.png',
];

// ── Install: pre-cache every core asset ──────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())   // activate immediately, don't wait for old SW to die
  );
});

// ── Activate: delete every cache that isn't current ──────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key.startsWith('city-runner-') && key !== CACHE_NAME)
            .map(key => {
              console.log('[SW] Removing old cache:', key);
              return caches.delete(key);
            })
        )
      )
      .then(() => self.clients.claim())  // take control of all open tabs right away
  );
});

// ── Fetch: cache-first, then network ─────────────────────
self.addEventListener('fetch', event => {
  // Ignore non-GET and cross-origin requests
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      // Serve from cache immediately if available
      if (cached) return cached;

      // Nothing cached — go to network
      return fetch(event.request)
        .then(response => {
          // Only cache valid same-origin responses
          if (
            response &&
            response.status === 200 &&
            response.type === 'basic'
          ) {
            const toCache = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, toCache));
          }
          return response;
        })
        .catch(() => {
          // Fully offline fallback — return the cached shell for page navigations
          if (event.request.destination === 'document') {
            return caches.match('./index.html');
          }
          // For other assets (images, etc.) just let it fail silently
        });
    })
  );
});
