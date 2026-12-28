// 영어 통역 service worker. The page is network-first (the newest version when online, the saved
// copy when offline or when the network does not answer within 3.5 s); icons and manifest are cache-first. Only files directly in this folder are
// handled, so sibling apps on the same site (/apps/chego/, /apps/ppt/ ...) are never touched.
// Conversations and keys live in the page's localStorage, never in this cache.
const CACHE = 'talk-v__VER__';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf('talk-') === 0 && k !== CACHE).map(k => caches.delete(k))))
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
    // 서버가 오류로 답해도(와이파이 로그인 화면 등) 저장해 둔 화면을 쓴다. 인터넷이 붙어만 있고 오지 않으면 3.5초 뒤 저장해 둔 화면으로
    e.respondWith(caches.match('./').then(old => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); return caches.open(CACHE).then(c => c.put('./', copy)).then(() => res, () => res); }
        return old || res;
      });
      e.waitUntil(net.catch(() => {}));                    // 늦게 온 새 판도 저장해 다음에 쓴다
      return old ? Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 3500, old))]) : net;
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
