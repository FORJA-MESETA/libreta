/* Forja Meseta v26 — Service Worker offline real (GitHub Pages /libreta/, scope ./) */
'use strict';

const CACHE_VERSION = 'forja-shell-v26';
const RUNTIME_CACHE = 'forja-runtime-v26';

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=26',
  './temple.css?v=26',
  './sanctuary.css?v=26',
  './hoy.css?v=26',
  './gimnasio.css?v=26',
  './sync-core.js?v=26',
  './series.js?v=26',
  './musculos.js?v=26',
  './ejercicios.js?v=26',
  './progreso.js?v=26',
  './app.js?v=26',
  './cloud.js?v=26',
  './fx.js?v=26',
  './temple.js?v=26',
  './lava.js?v=26',
  './logo-showcase.js?v=26',
  './manifest.json?v=26',
  './icon.svg?v=26',
  './assets/forja-crest.png?v=26',
  './assets/icon-192.png?v=26',
  './assets/icon-512.png?v=26',
  './assets/apple-touch-icon.png?v=26',
  './assets/door-surround.webp?v=26',
  './assets/iron-gate.webp?v=26',
  './assets/iron-chain.webp?v=26',
  './assets/gym-hall.webp?v=26',
  './assets/showcase-lava-bg.jpg?v=26',
];

const SHELL_HERO_ASSETS = new Set([
  'assets/door-surround.webp',
  'assets/iron-gate.webp',
  'assets/iron-chain.webp',
  'assets/gym-hall.webp',
  'assets/showcase-lava-bg.jpg',
]);

const SHELL_EXTRA_FILES = new Set([
  'manifest.json',
  'icon.svg',
  'styles.css',
  'temple.css',
  'sanctuary.css',
  'hoy.css',
  'gimnasio.css',
  'sync-core.js',
  'series.js',
  'musculos.js',
  'ejercicios.js',
  'progreso.js',
  'app.js',
  'cloud.js',
  'fx.js',
  'temple.js',
  'lava.js',
  'logo-showcase.js',
]);

function isExcludedHost(hostname) {
  const host = hostname.toLowerCase();
  return host === 'supabase.co' || host.endsWith('.supabase.co');
}

function isGoogleFonts(hostname) {
  const host = hostname.toLowerCase();
  return host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
}

function isAllowedCdn(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  if (host === 'cdn.sheetjs.com') {
    return path.includes('xlsx');
  }
  if (
    host === 'cdn.jsdelivr.net' ||
    host === 'unpkg.com' ||
    host === 'cdnjs.cloudflare.com'
  ) {
    return (
      path.includes('@supabase/') ||
      path.includes('supabase-js') ||
      path.includes('xlsx') ||
      path.includes('sheetjs')
    );
  }
  return false;
}

function isCacheableResponse(response) {
  if (!response) return false;
  if (response.type === 'opaque') return true;
  return response.ok && response.status === 200;
}

function getRelativeScopePath(url) {
  if (url.origin !== self.location.origin) return null;
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return null;
  return url.pathname.slice(scopePath.length);
}

async function precacheShell() {
  const cache = await caches.open(CACHE_VERSION);
  const requests = SHELL_ASSETS.map(
    (asset) => new Request(asset, { cache: 'reload' })
  );
  try {
    await cache.addAll(requests);
  } catch (_err) {
    await Promise.allSettled(requests.map((req) => cache.addAll([req])));
  }
}

async function cleanupOldCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter(
        (key) =>
          key.startsWith('forja-') &&
          key !== CACHE_VERSION &&
          key !== RUNTIME_CACHE
      )
      .map((key) => caches.delete(key))
  );
}

async function networkFirstNavigate(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (
      response &&
      response.ok &&
      response.status === 200 &&
      response.type === 'basic' &&
      !response.redirected
    ) {
      cache.put('./index.html', response.clone()).catch(() => {});
    }
    return response;
  } catch (_err) {
    return (
      (await cache.match('./index.html')) ||
      (await cache.match('./')) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      new Response(
        'Forja Meseta está sin conexión. Recarga cuando vuelvas a tener red.',
        {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }
      )
    );
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (isCacheableResponse(response) && response.type === 'basic') {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_err) {
    const fallback = await cache.match(request, { ignoreSearch: true });
    return fallback || Response.error();
  }
}

function staleWhileRevalidate(request, cacheName, options) {
  const useIgnoreSearchFallback = Boolean(
    options && options.ignoreSearchFallback
  );
  const networkPromise = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) {
        const copy = response.clone();
        return caches
          .open(cacheName)
          .then((cache) => cache.put(request, copy))
          .catch(() => {})
          .then(() => response);
      }
      return response;
    })
    .catch(() => null);

  const responsePromise = caches.open(cacheName).then((cache) =>
    cache.match(request).then((cached) => {
      if (cached) return cached;
      return networkPromise.then((response) => {
        if (response) return response;
        if (useIgnoreSearchFallback) {
          return cache
            .match(request, { ignoreSearch: true })
            .then((fallback) => fallback || Response.error());
        }
        return Response.error();
      });
    })
  );

  return { responsePromise, networkPromise };
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanupOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
    return;
  }

  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/event-stream')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_err) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Nunca cachear Supabase (Auth, REST, Realtime, Storage ni Functions).
  if (isExcludedHost(url.hostname)) return;

  const relPath = getRelativeScopePath(url);

  // Nunca interceptar el propio Service Worker para no bloquear actualizaciones.
  if (relPath === 'sw.js') return;

  // Navegación HTML: network-first con fallback a ./index.html cacheado.
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigate(request));
    return;
  }

  // Fondos de la puerta y del templo precacheados en CACHE_VERSION: SWR instantáneo y offline desde el primer arranque.
  if (relPath !== null && SHELL_HERO_ASSETS.has(relPath)) {
    const { responsePromise, networkPromise } = staleWhileRevalidate(
      request,
      CACHE_VERSION,
      { ignoreSearchFallback: true }
    );
    event.respondWith(responsePromise);
    event.waitUntil(networkPromise);
    return;
  }

  // Assets propios (./assets/*.jpg, etc.), Google Fonts y CDN supabase-js/xlsx:
  // stale-while-revalidate en RUNTIME_CACHE.
  const isOwnAsset =
    relPath !== null &&
    relPath.startsWith('assets/') &&
    /\.(jpg|jpeg|png|webp|svg|woff2?)$/i.test(relPath);

  if (isOwnAsset || isGoogleFonts(url.hostname) || isAllowedCdn(url)) {
    const { responsePromise, networkPromise } = staleWhileRevalidate(
      request,
      RUNTIME_CACHE
    );
    event.respondWith(responsePromise);
    event.waitUntil(networkPromise);
    return;
  }

  // Shell versionado (JS y CSS con el ?v= de CACHE_VERSION): cache-first con fallback de red.
  if (
    relPath !== null &&
    CACHE_VERSION.endsWith(`-v${url.searchParams.get('v')}`) &&
    /\.(css|js)$/i.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request, CACHE_VERSION));
    return;
  }

  // Resto del shell local (manifest, icon, CSS/JS sin query): stale-while-revalidate.
  if (relPath !== null && SHELL_EXTRA_FILES.has(relPath)) {
    const { responsePromise, networkPromise } = staleWhileRevalidate(
      request,
      CACHE_VERSION,
      { ignoreSearchFallback: true }
    );
    event.respondWith(responsePromise);
    event.waitUntil(networkPromise);
  }
});
