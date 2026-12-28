// 중국어 통역 service worker. The page is network-first (the newest version when online, the saved
// copy when offline or when the network is too slow); icons and manifest are cache-first. Only files directly in this folder are
// handled, so sibling apps on the same site (/apps/chego/, /apps/ppt/ ...) are never touched.
// Conversations and keys live in the page's localStorage, never in this cache.
const CACHE = 'kouyi-v__VER__';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf('kouyi-') === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest.indexOf('/') >= 0) return;
  const isPage = rest === '' || rest === 'index.html';
  if (!isPage && req.mode === 'navigate') return;
  if (isPage) {
    // 새 판이 먼저. 인터넷이 없거나, 3.5초가 지나도 답이 없거나(중국에서는 이 주소가 아주 느릴 수 있다), 서버가 오류로 답하면(와이파이 로그인 화면 등) 저장해 둔 화면을 쓴다
    e.respondWith(caches.match('./').then(old => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return res; }
        return old || res;
      });
      return old ? Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 3500, old))]) : net;
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
