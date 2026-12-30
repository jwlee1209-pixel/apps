// 앱 인식기 시험에 쓰는 작은 서버: /apps/maum/ 웹 판, /hf/a|b/지문 → 모형(두 주소, 토막으로 나누어 받기)
//  모형은 처음 한 번 받아 임시 폴더(maum-kit, 76MB)에 지문을 이름으로 둔다. 허깅페이스가 막히거나 붐비면 만든 곳의 깃허브 묶음(330MB)에서 꺼낸다. 시험 소리(사람 목소리, 받아쓴 글이 함께 있음)도 그 묶음의 것
//  느림·끊김·엉뚱한 내용·막힘을 흉내 낸다. 외국어 통역(../../interp/test/kit-server.js)의 것을 줄인 것
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), KITDIR = path.join(os.tmpdir(), 'maum-kit'), WEB = path.join(ROOT, 'dist', 'web', 'maum'), NAME = 'sherpa-onnx-zipformer-korean-2024-06-24', TAR = `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${NAME}.tar.bz2`;
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const models = require('../../kouyi/src/asr/models.js').my, WAVS = path.join(KITDIR, NAME, 'test_wavs');
const have = x => { const f = path.join(KITDIR, x.sha); return fs.existsSync(f) && fs.statSync(f).size === x.dl; };
function fetchModels() {
  fs.mkdirSync(KITDIR, { recursive: true });
  if (models.every(have) && fs.existsSync(WAVS)) return;
  const tar = path.join(KITDIR, 'ko.tar.bz2');
  if (!fs.existsSync(tar)) { console.log('모형과 시험 소리 받기 330MB'); execFileSync('curl', ['-fsSL', '--retry', '3', '-o', tar + '.part', TAR]); fs.renameSync(tar + '.part', tar); }
  execFileSync('tar', ['xjf', tar, '-C', KITDIR]);
  for (const x of models) { const f = path.join(KITDIR, NAME, x.at[0].split('/').pop()); if (crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') !== x.sha) throw new Error('지문이 다름 ' + f); fs.copyFileSync(f, path.join(KITDIR, x.sha)); }
}
async function serve() {
  const net = { log: [], bps: 0, bad: {} };   // bad['a'|'b'] 'fail' 503 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용, bps 초마다 보내는 양
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u), w = /^\/apps\/maum\/(.*)$/.exec(u);
    if (!m) {
      const f = w ? path.join(WEB, w[1] || 'index.html') : '';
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
// 화면 안에서: 모형과 실행기의 주소를 이 서버로 돌린다
const HOOK = base => { for (const f of window.__maum.EAR.files) f.at = /^https:\/\/huggingface/.test(f.at[0]) ? [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`] : [`${base}/apps/maum/asr/${f.at[1].split('/').pop()}`]; };
module.exports = { ROOT, KITDIR, WAVS, models, fetchModels, serve, HOOK };
