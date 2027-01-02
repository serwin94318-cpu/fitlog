// 自行架站時使用：把 index.html 快取起來，離線也能開啟
const C = 'fitlog-__BUILD__';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith('meds-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // 只管自己的檔案與字型；影片縮圖、版本檢查直接走網路
  if (e.request.method !== 'GET' || u.pathname.endsWith('/version.json') || (u.origin !== location.origin && !u.hostname.startsWith('fonts.'))) return;
  // 開啟頁面時略過瀏覽器快取，才拿得到剛更新的版本
  e.respondWith((e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-store' }) : fetch(e.request)).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
