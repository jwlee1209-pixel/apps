// 앱 인식기 시험에 쓰는 작은 서버: /apps/tsuyaku/ 웹 판, /apps/nihongo/ 나란히 일본어(docs 에 올라가 있는 판 — 같은 창고를 쓰는지 보려고), /hf/a|b/지문 → 모형(두 주소, 토막 받기)
//  모형은 나란히 일본어의 시험과 같은 임시 폴더(nihongo-kit, 약 310MB)에 둔다. 느림·끊김·엉뚱한 내용·막힘을 흉내 낸다
const fs = require('fs'), path = require('path'), http = require('http');
const N = require('../../nihongo/test/kit-server.js');
const ROOT = path.join(__dirname, '..'), WEBS = { tsuyaku: path.join(ROOT, 'dist', 'web', 'tsuyaku'), nihongo: path.join(ROOT, '..', 'docs', 'nihongo') };
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg' };
async function serve() {
  const net = { log: [], bps: 0, bad: {} };   // bad['a'|'b'] 'fail' 503 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용, bps 초마다 보내는 양
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u), w = /^\/apps\/(tsuyaku|nihongo)\/(.*)$/.exec(u);
    if (!m) {
      const f = w ? path.join(WEBS[w[1]], w[2] || 'index.html') : '';
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, H); return r.end(); }
      if (/\/asr\//.test(u)) net.log.push(u);
      r.writeHead(200, { ...H, 'content-type': T[f.split('.').pop()] || 'application/octet-stream' });
      return r.end(fs.readFileSync(f));
    }
    const mode = net.bad[m[1]] || '', g = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), f = path.join(N.KITDIR, m[2]), size = fs.statSync(f).size, a = g ? +g[1] : 0, b = g ? Math.min(size - 1, +g[2]) : size - 1;
    net.log.push(`${m[1]}/${m[2].slice(0, 8)}${g ? ':' + a : ''}`);
    if (mode === 'fail') { r.writeHead(503, H); return r.end('busy'); }
    r.writeHead(g ? 206 : 200, { ...H, 'content-length': b - a + 1, ...(g ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) });
    const x = Buffer.alloc(b - a + 1), fd = fs.openSync(f, 'r'); fs.readSync(fd, x, 0, x.length, a); fs.closeSync(fd); if (mode === 'junk') x.fill(7);
    if (mode === 'cut') { r.write(x.subarray(0, x.length >> 1)); return setTimeout(() => r.destroy(), 20); }
    if (!net.bps) return r.end(x);
    const step = Math.ceil(net.bps / 20); let i = 0, on = true;
    r.on('close', () => { on = false; });
    const go = () => { if (!on) return; r.write(x.subarray(i, i + step)); i += step; if (i < x.length) setTimeout(go, 50); else r.end(); };
    return go();
  });
  await new Promise(ok => srv.listen(0, ok));
  return { net, base: `http://localhost:${srv.address().port}`, close: () => { srv.closeAllConnections(); srv.close(); } };
}
// 화면 안에서: 모형 주소를 이 서버로 돌린다
const HOOK = base => { const { ear, ko } = window.__tsuyaku.KIT; for (const K of [ear, ko]) for (const f of K.files) f.at = /^https:\/\/huggingface/.test(f.at[0]) ? [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`] : [`${base}/apps/tsuyaku/asr/${f.at[1].split('/').pop()}`]; };
module.exports = { ROOT, WEBS, KITDIR: N.KITDIR, fetchModels: N.fetchModels, serve, HOOK, HOOK_NI: N.HOOK };
