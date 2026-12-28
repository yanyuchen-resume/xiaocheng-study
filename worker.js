const prefix = 'xc-study:' + self.registration.scope + ':';
const cacheName = prefix + VERSION;
const assets = FILES.map((x) => new URL(x, self.registration.scope).href);
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !assets.includes(r.url) || r.headers.has('Authorization')) return;
  e.respondWith(
    caches.open(cacheName).then(async (c) => (await c.match(r, { ignoreVary: true })) || fetch(r)),
  );
});
