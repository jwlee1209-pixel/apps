// 앱 안 인식기 시험에 쓰는 작은 서버: /apps/nihongo/ 웹 판, /hf/a|b/지문 → 모형(두 주소, 토막 받기). 느림·끊김·엉뚱한 내용·막힘을 흉내 낸다
//  모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(nihongo-kit, 약 310MB)에 둔다
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), WEB = path.join(ROOT, 'dist', 'web', 'nihongo'), KITDIR = path.join(os.tmpdir(), 'nihongo-kit');
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', mp3: 'audio/mpeg' };
// 소스에 적힌 모형들 { sha, dl, url }
function models() {
  const s = fs.readFileSync(path.join(ROOT, 'src', 'js', '53-kit.js'), 'utf8'), base = {};
  for (const m of s.matchAll(/const (\w+At) = f => \[HF \+ '([^']+)' \+ f/g)) base[m[1]] = 'https://huggingface.co/' + m[2];
  return [...s.matchAll(/dl: (\d+), sha: '([0-9a-f]{64})', at: (\w+At)\('([^']+)'\)/g)].map(m => ({ dl: +m[1], sha: m[2], url: base[m[3]] + m[4] }));
}
function fetchModels() {
  fs.mkdirSync(KITDIR, { recursive: true });
  for (const x of models()) {
    const f = path.join(KITDIR, x.sha);
    if (fs.existsSync(f) && fs.statSync(f).size === x.dl) continue;
    console.log('모형 받기', x.url.split('/').slice(-2).join('/'), Math.round(x.dl / 1e6) + 'MB');
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', f + '.part', x.url]);
    if (crypto.createHash('sha256').update(fs.readFileSync(f + '.part')).digest('hex') !== x.sha) throw new Error('지문이 다름 ' + x.url);
    fs.renameSync(f + '.part', f);
  }
}
async function serve() {
  const net = { log: [], bps: 0, bad: {}, bytes: 0 };   // bad['a'|'b'] 'fail' 500 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용 · 'whole' 토막으로 주지 않음, bps 초마다 보내는 양
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u);
    if (!m) {
      const f = u.startsWith('/apps/nihongo/') ? path.join(WEB, u.slice(14) || 'index.html') : '';
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, H); return r.end(); }
      if (/\/asr\//.test(u)) net.log.push(u);
      r.writeHead(200, { ...H, 'content-type': T[f.split('.').pop()] || 'application/octet-stream' });
      return r.end(fs.readFileSync(f));
    }
    const mode = net.bad[m[1]] || '', g = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), f = path.join(KITDIR, m[2]), size = fs.statSync(f).size, part = g && mode !== 'whole', a = part ? +g[1] : 0, b = part ? Math.min(size - 1, +g[2]) : size - 1;
    net.log.push(`${m[1]}/${m[2].slice(0, 8)}${g ? ':' + a : ''}`);
    if (mode === 'fail') { r.writeHead(503, H); return r.end('busy'); }
    r.writeHead(part ? 206 : 200, { ...H, 'content-length': b - a + 1, ...(part ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) });
    const send = x => { net.bytes += x.length; return r.write(mode === 'junk' ? Buffer.alloc(x.length, 7) : x); }, fd = fs.openSync(f, 'r'), step = net.bps ? Math.ceil(net.bps / 20) : 1 << 20;
    let i = a;
    r.on('close', () => { try { fs.closeSync(fd); } catch (e) { /* 이미 닫힘 */ } i = Infinity; });
    const go = () => {
      while (i <= b) {
        const x = Buffer.alloc(Math.min(step, b - i + 1)); fs.readSync(fd, x, 0, x.length, i); i += x.length;
        if (mode === 'cut' && i > a + (b - a) / 2) { r.destroy(); return; }
        const ok = send(x);
        if (net.bps) { setTimeout(go, 50); return; }
        if (!ok) { r.once('drain', go); return; }
      }
      if (i !== Infinity) r.end();
    };
    go();
    return undefined;
  });
  await new Promise(ok => srv.listen(0, ok));
  return { net, base: `http://localhost:${srv.address().port}`, close: () => srv.close() };
}
// 화면 안에서: 모형 주소를 이 서버로 돌린다
const HOOK = base => { const { ear, ko } = window.__nihongo.KIT; for (const K of [ear, ko]) for (const f of K.files) f.at = /^https:\/\/huggingface/.test(f.at[0]) ? [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`] : [`${base}/apps/nihongo/asr/${f.at[1].split('/').pop()}`]; };
module.exports = { ROOT, WEB, KITDIR, models, fetchModels, serve, HOOK };
if (require.main === module) { fetchModels(); console.log('모형', models().length, '개 준비됨', KITDIR); }
