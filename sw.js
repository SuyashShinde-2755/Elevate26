const CACHE_NAME = 'elevate26-v1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './idb.js',
  './scanner.js',
  './manifest.json',
  'https://unpkg.com/html5-qrcode'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((response) => response || fetch(e.request))
  );
});
