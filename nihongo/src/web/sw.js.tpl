// 나란히 일본어 service worker. The page is network-first (the newest version when online, the saved
// copy when offline); icons and manifest are cache-first. Only files directly in this folder are
// handled, so sibling apps on the same site (/apps/chego/, /apps/baduk/ ...) are never touched.
// The optional reading dictionary for anime subtitles (kuromoji 0.1.2 from jsDelivr, ~18 MB) is kept in
// its own cache once downloaded, so subtitle readings keep working offline; app updates never delete it.
// Study records and subtitles live in the page's localStorage, never in this cache.
const CACHE = 'nihongo-v__VER__';
const DICT = 'nihongo-dict-kuromoji-0.1.2';
const DICT_URL = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf('nihongo-v') === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.indexOf(DICT_URL) === 0) {
    // 읽기 사전: 한 번 받으면 그대로 쓴다(버전이 고정된 주소)
    e.respondWith(caches.open(DICT).then(c => c.match(req.url).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req.url, res.clone());
      return res;
    }))));
    return;
  }
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest.indexOf('/') >= 0) return;
  const isPage = rest === '' || rest === 'index.html';
  if (!isPage && req.mode === 'navigate') return;
  if (isPage) {
    // 서버가 오류로 답해도(와이파이 로그인 화면 등) 저장해 둔 화면을 쓴다
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return res; }
      return caches.match('./').then(hit => hit || res);
    }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
