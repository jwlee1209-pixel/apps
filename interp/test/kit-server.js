// 앱 인식기·앱 번역기 시험에 쓰는 작은 서버: /apps/<폴더>/ 웹 판, /hf/a|b/지문 → 모형(두 주소, 토막으로 나누어 받기)
//  모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(interp-kit, 말 하나에 420~505MB, 다섯 말이면 약 1.2GB)에 지문을 이름으로 둔다. 느림·끊김·엉뚱한 내용·막힘을 흉내 낸다
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), KITDIR = path.join(os.tmpdir(), 'interp-kit'), WEB = path.join(process.env.DIST || path.join(ROOT, 'dist'), 'web');
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg' };
const models = id => [...new Map(Object.values(require('../src/asr/models.js').modelsOf(id)).flat().map(f => [f.sha, f])).values()];
function fetchModels(id) {
  fs.mkdirSync(KITDIR, { recursive: true });
  for (const x of models(id)) {
    const f = path.join(KITDIR, x.sha);
    if (fs.existsSync(f) && fs.statSync(f).size === x.dl) continue;
    console.log('모형 받기', x.at[0].split('/').slice(-2).join('/'), Math.round(x.dl / 1e6) + 'MB');
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', f + '.part', x.at[0]]);
    if (crypto.createHash('sha256').update(fs.readFileSync(f + '.part')).digest('hex') !== x.sha) throw new Error('지문이 다름 ' + x.at[0]);
    fs.renameSync(f + '.part', f);
  }
}
async function serve() {
  const net = { log: [], bps: 0, bad: {} };   // bad['a'|'b'] 'fail' 503 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용, bps 초마다 보내는 양
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u), w = /^\/apps\/(\w+)\/(.*)$/.exec(u);
    if (!m) {
      const f = w ? path.join(WEB, w[1], w[2] || 'index.html') : '';
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, H); return r.end(); }
      if (/\/asr\//.test(u)) net.log.push(u);
      r.writeHead(200, { ...H, 'content-type': T[f.split('.').pop()] || 'application/octet-stream' });
      return r.end(fs.readFileSync(f));
    }
    const mode = net.bad[m[1]] || '', g = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), f = path.join(KITDIR, m[2]), size = fs.statSync(f).size, a = g ? +g[1] : 0, b = g ? Math.min(size - 1, +g[2]) : size - 1;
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
// 화면 안에서: 모형 주소를 이 서버로 돌린다. dir 앱 폴더
const HOOK = ([base, dir]) => { for (const K of Object.values(window.__interp.KIT).filter(k => k && k.files)) for (const f of K.files) f.at = /^https:\/\/huggingface/.test(f.at[0]) ? [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`] : [`${base}/apps/${dir}/asr/${f.at[1].split('/').pop().replace(/[?].*/, '')}`]; };
module.exports = { ROOT, KITDIR, models, fetchModels, serve, HOOK };
if (require.main === module) for (const id of process.argv[2] ? [process.argv[2]] : ['de', 'es', 'fr', 'it', 'id']) { fetchModels(id); console.log('모형', id, models(id).length, '개 준비됨', KITDIR); }
