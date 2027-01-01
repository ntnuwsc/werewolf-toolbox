// 離線開啟：有網路時一律拿最新版，並留一份；沒網路或太慢時用留下來的那份
const CACHE = 'toolbox-v1';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  // 同網域還有手冊，只清工具箱自己的舊快取
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('toolbox-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const home = new URL('./', self.registration.scope).href;
  // 手冊和試算表不經過這裡
  if (e.request.method !== 'GET' || !url.href.startsWith(home) || url.href.startsWith(`${home}test/`)) return; // 測試版不存離線檔
  const key = e.request.mode === 'navigate' ? home : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const old = await cache.match(key);
    const fresh = fetch(e.request).then((r) => { if (r.ok) cache.put(key, r.clone()); return r; });
    if (!old) return fresh;
    const late = new Promise((ok) => setTimeout(() => ok(old), 4000));
    return Promise.race([fresh.then((r) => (r.ok ? r : old), () => old), late]);
  })());
});
