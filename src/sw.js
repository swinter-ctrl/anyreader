// Template: vite.config.ts fills in the version and file list at build time.
const CACHE = 'anyreader-__VERSION__'
const FILES = __FILES__
const SHELL = __SHELL__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('anyreader-') && k !== CACHE).map((k) => caches.delete(k))),
    ),
  )
})

// The page asks for this once it is idle, so every viewer works offline.
self.addEventListener('message', (e) => {
  if (e.data !== 'cache-all') return
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      for (const f of FILES) if (!(await c.match(f))) await c.add(f).catch(() => {})
    }),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  // The page itself comes from the network when there is one. A cached page would ask for
  // files that a newer release has already replaced.
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(async () => (await (await caches.open(CACHE)).match('./', { ignoreVary: true })) ?? Response.error()))
    return
  }
  // Everything else is named after its content or fixed per release, so the cache is always right.
  // ignoreVary: some servers send "Vary: Origin", which would hide cached scripts from module loading.
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(e.request)))
})
