// 시험용 작은 서버: /apps/hanasu/·/apps/nihongo/ 웹 판(같은 주소라 창고 nihongo-asr 를 함께 쓴다)과 모형 나눠 주기(/hf/a|b/지문)
//  느림·끊김·엉뚱한 내용·막힘을 흉내 낸다(net.bad, net.bps). 모형은 나란히 일본어의 시험 도구로 한 번 받아 임시 폴더에 둔다
const fs = require('fs'), path = require('path'), http = require('http');
const K = require('../../nihongo/test/kit-server.js'), ROOT = path.join(__dirname, '..'), WEB = { hanasu: path.join(ROOT, 'dist', 'web', 'hanasu'), nihongo: path.join(ROOT, '..', 'nihongo', 'dist', 'web', 'nihongo') };
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', mp3: 'audio/mpeg' };
async function serve() {
  const net = { log: [], bps: 0, bad: {}, bytes: 0, off: false };      // bad['a'|'b'] 'fail' 503 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용 · 'whole' 토막으로 주지 않음
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u), w = /^\/apps\/(hanasu|nihongo)\/(.*)$/.exec(u);
    if (net.off) { q.socket.destroy(); return; }
    if (!m) {
      const f = w ? path.join(WEB[w[1]], w[2] || 'index.html') : '';
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, H); r.end(); return; }
      if (/\/asr\//.test(u)) net.log.push(u);
      r.writeHead(200, { ...H, 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); return;
    }
    const mode = net.bad[m[1]] || '', g = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), f = path.join(K.KITDIR, m[2]), size = fs.statSync(f).size, part = g && mode !== 'whole', a = part ? +g[1] : 0, b = part ? Math.min(size - 1, +g[2]) : size - 1;
    net.log.push(`${m[1]}/${m[2].slice(0, 8)}${g ? ':' + a : ''}`);
    if (mode === 'fail') { r.writeHead(503, H); r.end('busy'); return; }
    r.writeHead(part ? 206 : 200, { ...H, 'content-length': b - a + 1, ...(part ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) });
    const fd = fs.openSync(f, 'r'), step = net.bps ? Math.ceil(net.bps / 20) : 1 << 20, send = x => { net.bytes += x.length; return r.write(mode === 'junk' ? Buffer.alloc(x.length, 7) : x); }; let i = a;
    r.on('close', () => { try { fs.closeSync(fd); } catch (e) { /* 이미 닫힘 */ } i = Infinity; });
    const go = () => { while (i <= b) { const x = Buffer.alloc(Math.min(step, b - i + 1)); fs.readSync(fd, x, 0, x.length, i); i += x.length; if (mode === 'cut' && i > a + (b - a) / 2) { r.destroy(); return; } const ok = send(x); if (net.bps) { setTimeout(go, 50); return; } if (!ok) { r.once('drain', go); return; } } if (i !== Infinity) r.end(); };
    go();
  });
  await new Promise(ok => srv.listen(0, ok));
  return { net, base: `http://localhost:${srv.address().port}`, close: () => srv.close() };
}
// 화면 안에서: 모형 주소를 이 서버로 돌린다(두 앱 모두)
const HOOK = base => { const A = window.__hanasu, B = window.__nihongo, files = A ? A.KIT.files : [...B.KIT.ear.files, ...B.KIT.ko.files], app = A ? 'hanasu' : 'nihongo'; for (const f of files) f.at = /^https:\/\/huggingface/.test(f.at[0]) ? [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`] : [`${base}/apps/${app}/asr/${f.at[1].split('/').pop()}`]; };
module.exports = { ROOT, WEB, serve, HOOK, fetchModels: K.fetchModels, KITDIR: K.KITDIR };
