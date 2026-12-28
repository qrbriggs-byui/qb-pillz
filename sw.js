const CACHE_PREFIX = 'pill-tracker-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const APP_ASSETS = [
  './',
  './index.html',
  './history.html',
  './privacy.html',
  './terms.html',
  './styles.css',
  './db.js',
  './notification-utils.js',
  './notification-scheduler.js',
  './home.js',
  './history.js',
  './pwa.js',
  './manifest.webmanifest',
  './icons/pill.svg',
  './favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const scopeUrl = new URL(self.registration.scope);
    await Promise.all(APP_ASSETS.map((asset) => cache.add(new URL(asset, scopeUrl))));
    await self.skipWaiting();
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const homeUrl = new URL('./index.html', self.registration.scope);
  const targetUrl = event.notification.data?.url || homeUrl.href;

  event.waitUntil((async () => {
    const appClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const scopeUrl = new URL(self.registration.scope);
    const existingApp = appClients.find((client) => {
      const clientUrl = new URL(client.url);
      return clientUrl.origin === scopeUrl.origin && clientUrl.pathname.startsWith(scopeUrl.pathname);
    });

    if (existingApp) {
      await existingApp.navigate(targetUrl);
      await existingApp.focus();
      return;
    }

    await self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // Revalidate navigations with the server so HTML updates are not hidden
        // by the browser's HTTP cache. Keep the cached copy as an offline fallback.
        const response = await fetch(new Request(event.request, { cache: 'no-cache' }));
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        const cachedPage = await cache.match(event.request, { ignoreSearch: true });
        if (cachedPage) return cachedPage;
        return cache.match(new URL('./index.html', self.registration.scope));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cachedAsset = await cache.match(event.request);
    if (cachedAsset) return cachedAsset;
    const response = await fetch(event.request);
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  })());
});
