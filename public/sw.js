// 圏外でも開けるようにし、新しい版が出たら画面から知らせるための Service Worker。
// 下の2つは `npm run build` のときに vite.config.ts が埋める。
const VERSION = '__VERSION__';
const BUILD_FILES = ['__BUILD_FILES__'];

const CACHE_NAME = `koji-shell-${VERSION}`;
const SHELL = ['/', '/manifest.json', '/theme.js', '/icon.svg', '/icon-192.png', '/icon-512.png', ...BUILD_FILES];
const LEGACY_CACHE = 'ongoing-projects-shell-v1'; // 新しい版が届かなくなる不具合のあった、最初の版

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
      // 入力中に勝手に切り替わらないよう、ふだんは「更新」が押されるまで待つ
      if ((await caches.keys()).includes(LEGACY_CACHE)) await self.skipWaiting();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'update-now') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const save = async (key, response) => {
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response.clone());
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // API の応答（個人情報や添付ファイル）は、ここには一切残さない
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // 画面(HTML)は必ず先にネットワークを見る。キャッシュ優先にすると新しい版が届かない
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((r) => save('/', r)).catch(() => caches.match('/')));
    return;
  }
  // /assets/ のファイル名には内容のハッシュが入るので、キャッシュ優先で問題ない
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((r) => save(request, r))));
    return;
  }
  event.respondWith(fetch(request).then((r) => save(request, r)).catch(() => caches.match(request)));
});
