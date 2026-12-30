/**
 * Service Worker — Absensi QR Guru SMP Islam Nurussalam Al-Khoir
 * Memungkinkan aplikasi diinstal di Android (PWA) & dikemas ke .APK via PWABuilder.
 */
const CACHE_NAME = 'absensi-qr-nurussalam-v5';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './config.js',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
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
  const req = event.request;
  // Jangan cache request POST / Google Apps Script API
  if (req.method !== 'GET' || req.url.includes('script.google.com')) {
    return;
  }
  // Network-first: selalu ambil versi terbaru dari Vercel, fallback ke cache jika offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
