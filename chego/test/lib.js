// 시험 도구: 정적 파일 서버, 브라우저 띄우기
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
// root 폴더를 /prefix/ 아래로 내준다(예: docs → /apps/)
function serve(root, prefix = '/', port = 0) {
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!u.startsWith(prefix)) { res.writeHead(404); res.end('no'); return; }
    let f = path.join(root, u.slice(prefix.length));
    if (!f.startsWith(path.resolve(root))) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
      if (!u.endsWith('/')) { res.writeHead(301, { Location: u + '/' }); res.end(); return; }
      f = path.join(f, 'index.html');
    }
    if (srv.offline) { req.socket.destroy(); return; }      // 인터넷 끊김 흉내
    if (!fs.existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => { srv.url = `http://127.0.0.1:${srv.address().port}`; r(srv); }));
}
module.exports = { serve };
