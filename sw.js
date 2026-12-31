const CACHE_NAME = 'home-finance-v10';
const ASSETS = [
  './',
  './index.html',
  './voice-test.html',
  './manifest.webmanifest',
  './icon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './styles.css?v=10',
  './accounting.js',
  './parser.js',
  './supabaseClient.js',
  './app.js?v=10'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Ніколи не кешуємо запити до Supabase API
  if (event.request.method !== 'GET' || url.hostname.includes('supabase.co')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match(event.request).then((r) => r || caches.match('./index.html'));
        }
        return caches.match(event.request);
      })
  );
});
