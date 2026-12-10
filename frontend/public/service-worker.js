const CACHE_NAME = 'resonant-v2'
const urlsToCache = [
  './',
  'index.html',
  'manifest.json',
  'App.css',
  'index.css'
]

// Keep cache writes in the fetch event's promise chain, but still serve the
// network response if storage is unavailable.
async function cacheResponse(key, response) {
  try {
    const clonedResponse = response.clone()
    const cache = await caches.open(CACHE_NAME)
    await cache.put(key, clonedResponse)
  } catch (err) {
    console.warn('Cache update error:', err)
  }
  return response
}

// Install event
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(urlsToCache).catch(err => {
        console.warn('Cache addAll error:', err)
      })
    }).then(() => self.skipWaiting())
  )
})

// Fetch event
self.addEventListener('fetch', event => {
  // Only cache GET requests
  if (event.request.method !== 'GET') {
    return
  }

  // API requests: network only, don't cache
  if (event.request.url.includes('/api/')) {
    event.respondWith(fetch(event.request))
  } else {
    // Navigation requests (HTML): Network First, fall back to cache
    if (event.request.mode === 'navigate') {
      event.respondWith(
        fetch(event.request)
          .then(response => cacheResponse('index.html', response))
          .catch(() => caches.match('index.html'))
      )
      return
    }

    // Static assets: cache first, fallback to network
    event.respondWith(
      caches.match(event.request).then(response => {
        if (response) {
          return response
        }
        return fetch(event.request).then(response => cacheResponse(event.request, response))
      })
    )
  }
})

// Activate event
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName)
          }
        })
      ).then(() => self.clients.claim())
    })
  )
})
