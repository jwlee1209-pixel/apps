// 한자 눈 트기 service worker. 화면은 인터넷이 되면 새 판을, 안 되거나 느리면(3초) 저장해 둔 화면을 쓴다
// 자료와 글꼴은 이름에 지문이 들어 있어(바뀌면 이름도 바뀐다) 저장본이 먼저. 이 폴더 바로 아래 파일만 다룬다(/apps/ 의 다른 앱은 건드리지 않는다)
// 공부 기록은 화면의 저장소(localStorage hanja.v1)에만 있고 여기에는 없다
const CACHE = 'hanja-v1.1-8a129b288c';
const SHELL = ["./","./manifest.json","./data-38feab66ba.js","./hanja-45f8ccdd4c.woff2","./hanja-jp-4e9c0cdb0f.woff2","./hanja-sc-09012c1778.woff2","./myung-01fa583b72.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('hanja-v') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest.indexOf('/') >= 0) return;
  const isPage = rest === '' || rest === 'index.html';
  if (!isPage && req.mode === 'navigate') return;
  if (isPage) {
    e.respondWith(caches.match('./').then(old => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return res; }
        return old || res;
      });
      return old ? Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 3000, old))]) : net;
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
