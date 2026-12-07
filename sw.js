// Service worker: يخلي التطبيق يشتغل بدون إنترنت.
// عند أي تعديل في ملفات التطبيق: زوّد رقم الإصدار هنا عشان الموبايل ياخد النسخة الجديدة.
const CACHE = 'daftar-v1';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Stale-while-revalidate: يفتح فوراً من الكاش، ويحدّث الكاش في الخلفية لو فيه إنترنت.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const hit = await cache.match(req) || (req.mode === 'navigate' ? await cache.match('./') : undefined);
      const net = fetch(req)
        .then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => hit);
      return hit || net;
    })
  );
});
