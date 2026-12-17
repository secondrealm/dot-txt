const cacheName = 'dot-txt-v45'
const assets = ['/', '/style.css', '/app.js', '/store.js', '/app.webmanifest',
  '/favicon.ico', '/48.png', '/152.png', '/167.png',
  '/favicon.svg', '/16.png', '/32.png', '/maskable-192.png', '/maskable-512.png',
  '/180.png', '/192.png', '/512.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(path => new Request(path, { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('dot-txt-') && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      !assets.includes(url.pathname)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(url.pathname)) || fetch(event.request)))
})
