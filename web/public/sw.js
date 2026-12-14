// FrameCast Studio service worker.
//
// Goal: the editor opens and works with no network. Everything the editor needs
// is bundled (fonts, MediaPipe segmentation model, transformers.js), so a plain
// precache of the build output is enough — there is no runtime API to mirror.
//
// Two deliberate choices:
//
// 1. Navigations are network-first, cache as a fallback. A returning user gets
//    the newest build when online, and the last good build offline. A
//    cache-first document would pin people to a stale app forever.
//
// 2. The media backend (/media/api) is never cached. It produces files on
//    demand and its capability report must reflect reality; a stale answer
//    there would tell the user a feature works when it no longer does.

const VERSION = 'framecast-v1';
const PRECACHE = `${VERSION}-precache`;
const RUNTIME = `${VERSION}-runtime`;

// Replaced at build time by scripts/build-sw-manifest.mjs with the real list of
// files that were built. The fallback keeps the worker usable if it is ever
// served without the injection step (for example during `vite dev`).
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];
const PRECACHE_LIST = CORE;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      // addAll rejects the whole batch if one URL 404s, which would leave the
      // app uninstallable. Add individually and tolerate misses.
      const urls = PRECACHE_LIST.length ? PRECACHE_LIST : CORE;
      await Promise.all(
        urls.map((url) =>
          // Store with an explicit Request whose mode is 'no-cors'-safe here:
          // same-origin, so a normal Request is fine, but we must store the
          // *response for the URL* rather than relying on string matching later.
          cache
            .add(new Request(url, { cache: 'reload' }))
            .catch(async () => {
              // One bad entry must not block the install, but fetch+put gives
              // us a second chance for files a strict add() rejects.
              try {
                const res = await fetch(url, { cache: 'reload' });
                if (res.ok) await cache.put(url, res);
              } catch {
                /* genuinely unavailable */
              }
            }),
        ),
      );
      // Take over as soon as possible so the first visit is covered too.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from older versions of this worker.
      const names = await caches.keys();
      await Promise.all(names.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
  if (event.data === 'clear-cache') {
    event.waitUntil(caches.keys().then((n) => Promise.all(n.map((k) => caches.delete(k)))));
  }
});

/** Assets that are immutable once built can be served from cache first. */
function isImmutable(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/mediapipe/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(woff2?|png|svg|wasm|tflite|binarypb)$/.test(url.pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The local media backend is live state, never cached.
  if (url.pathname.startsWith('/media/')) return;

  // Documents: network first so an update lands, offline falls back to cache.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(PRECACHE);
          cache.put('/index.html', fresh.clone());
          return fresh;
        } catch {
          const cached =
            (await caches.match('/index.html', { ignoreVary: true })) ||
            (await caches.match('/', { ignoreVary: true }));
          return (
            cached ||
            new Response('<h1>Offline</h1><p>FrameCast has not been cached yet. Open it once while online.</p>', {
              status: 503,
              headers: { 'content-type': 'text/html' },
            })
          );
        }
      })(),
    );
    return;
  }

  // Immutable build assets: cache first, fill the cache on first use.
  if (isImmutable(url)) {
    event.respondWith(
      (async () => {
        // ignoreVary: the preview server sends `Vary: Origin` on these files.
        // A request for a <script> carries no Origin header, so a normal match
        // fails and the asset is reported as uncached even though it is stored.
        // These URLs are content-hashed and immutable, so Vary is meaningless
        // here and safe to ignore.
        const cached = await caches.match(request, { ignoreVary: true });
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) {
          const cache = await caches.open(RUNTIME);
          cache.put(request, fresh.clone());
        }
        return fresh;
      })(),
    );
    return;
  }

  // Everything else: try network, fall back to any cached copy.
  event.respondWith(
    (async () => {
      try {
        return await fetch(request);
      } catch {
        const cached = await caches.match(request, { ignoreVary: true });
        if (cached) return cached;
        throw new Error('offline and not cached');
      }
    })(),
  );
});
