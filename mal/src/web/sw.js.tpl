// Mal 편집기 service worker.
//  · 화면(index.html)은 인터넷이 되면 새 것, 안 되면 저장해 둔 것(network-first)
//  · 아이콘·글꼴·manifest 는 저장해 둔 것 먼저(cache-first)
//  · 파이썬 엔진(Pyodide, cdn.jsdelivr.net/pyodide/v__PYO__/)은 판 번호가 박힌 주소라 한 번 받으면 다시 받지 않음
// 같은 사이트의 다른 앱(/apps/filefind/ 따위)은 건드리지 않는다. 사용자 파일·프로그램은 여기에 넣지 않는다.
const CACHE = 'mal-v__VER__';
const PYO = 'mal-pyodide-__PYO__';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './mal-font.otf'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => (k.indexOf('mal-v') === 0 && k !== CACHE) || (k.indexOf('mal-pyodide-') === 0 && k !== PYO)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.indexOf('/pyodide/v__PYO__/') === 0) {
    e.respondWith(caches.open(PYO).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest.indexOf('/') >= 0) return;
  const isPage = rest === '' || rest === 'index.html';
  if (!isPage && req.mode === 'navigate') return;
  if (isPage) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return res; }
      return caches.match('./').then(hit => hit || res);
    }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
