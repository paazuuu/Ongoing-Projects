// 圏外でも開けるようにするための最小限のキャッシュ。
// 画面(HTML)は必ず先にネットワークを見る。以前の「キャッシュ優先」だと、
// 一度開いた端末に新しい版が届かなくなるため。
const CACHE_NAME = 'koji-shell-v2';
const APP_SHELL = ['/', '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const save = async (request, response) => {
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => save('/', response))
        .catch(() => caches.match('/'))
    );
    return;
  }

  // /assets/ のファイル名には内容のハッシュが入るので、キャッシュ優先で問題ない
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((r) => save(request, r))));
    return;
  }

  event.respondWith(fetch(request).then((r) => save(request, r)).catch(() => caches.match(request)));
});
