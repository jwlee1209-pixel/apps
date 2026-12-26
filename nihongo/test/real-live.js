// 진짜 크로미움으로 실시간 자막의 소리 길을 끝까지 돌려 본다: 앱 안에서 튼 (가짜) 유튜브의 소리 → 이 탭 공유 → 진짜 음성 인식 → 가짜 구글 서버 → 자막
// 흉내(mocks-live.js)로는 드러나지 않는 것(소리가 흘러야 인식이 켜짐, 다시 켜기, 다 말했다고 알리기)을 본다. 구글 서버는 크로미움 소스의 규칙대로 이 컴퓨터에 세운다
//   node test/real-live.js        (openssl·ffmpeg 와 채널 'chromium' 이 있어야 한다)
const { chromium } = require('playwright');
const http = require('http'), https = require('https'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const assert = require('assert'), ROOT = path.join(__dirname, '..'), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'nihongo-real-')), HTML = fs.readFileSync(path.join(ROOT, 'dist', `나란히일본어_v${pkg.appVersion}.html`));
const CLIP = /b64: '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/core/68-clip.js'), 'utf8'))[1];
let fails = 0, count = 0;
const t = async (name, fn) => { count++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', String(e.message).slice(0, 600)); } };

// ── 가짜 구글 음성 서버 ── 올라오는 소리(FLAC)는 그대로 모아 두고, 내려주는 답은 [길이 4바이트][SpeechRecognitionEvent]
const vint = n => { const a = []; while (n > 127) { a.push(n & 127 | 128); n >>>= 7; } a.push(n); return Buffer.from(a); };
const field = (no, buf) => Buffer.concat([vint(no << 3 | 2), vint(buf.length), buf]);
const answer = (text, fin) => { const alt = field(1, Buffer.concat([field(1, Buffer.from(text, 'utf8')), Buffer.from([0x15]), (b => { b.writeFloatLE(0.9); return b; })(Buffer.alloc(4))])), res = Buffer.concat([alt, Buffer.from([0x10, fin ? 1 : 0])]), ev = Buffer.concat([Buffer.from([0x08, 0]), field(2, res)]), len = Buffer.alloc(4); len.writeUInt32BE(ev.length); return Buffer.concat([len, ev]); };
const G = { mode: 'live', ups: [], downs: new Map(), script: [] };   // mode 'live' 말하는 대로 답함 · 'held' 다 보낸 뒤에야 답함(소리를 모아 두는 인터넷)
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(TMP, 'k.pem'), '-out', path.join(TMP, 'c.pem'), '-days', '2', '-subj', '/CN=www.google.com'], { stdio: 'ignore' });
const google = https.createServer({ key: fs.readFileSync(path.join(TMP, 'k.pem')), cert: fs.readFileSync(path.join(TMP, 'c.pem')) }, (q, r) => {
  const u = new URL(q.url, 'https://www.google.com'), pair = u.searchParams.get('pair');
  if (u.pathname.endsWith('/down')) { r.writeHead(200, { 'content-type': 'application/octet-stream' }); r.flushHeaders(); G.downs.set(pair, r); return; }
  if (!u.pathname.endsWith('/up')) { r.writeHead(404); r.end(); return; }
  const up = { pair, lang: u.searchParams.get('lang'), type: q.headers['content-type'], q: u.search, body: [], at: Date.now(), done: false, timers: [] }; G.ups.push(up);
  const say = (text, fin) => { const d = G.downs.get(pair); if (d && !d.destroyed) d.write(answer(text, fin)); };
  if (G.mode === 'live') for (const [ms, text, fin] of G.script) up.timers.push(setTimeout(() => say(text, fin), ms));
  q.on('data', b => up.body.push(b));
  q.on('end', () => { up.done = true; if (G.mode === 'held') for (const [, text, fin] of G.script) if (fin) say(text, true); r.writeHead(200); r.end(); const d = G.downs.get(pair); setTimeout(() => { if (d) d.end(); }, 200); });
  q.on('close', () => up.timers.forEach(clearTimeout));
});
// 받은 소리의 길이와 크기
const sound = up => { const f = path.join(TMP, `${up.pair}.flac`), w = f + '.pcm'; fs.writeFileSync(f, Buffer.concat(up.body)); execFileSync('ffmpeg', ['-v', 'quiet', '-y', '-i', f, '-f', 's16le', '-ac', '1', w]); const b = fs.readFileSync(w), n = b.length >> 1; let max = 0, sum = 0; for (let i = 0; i < n; i++) { const v = b.readInt16LE(i * 2) / 32768; max = Math.max(max, Math.abs(v)); sum += v * v; } return { sec: n / (+/rate=(\d+)/.exec(up.type)[1]), max, rms: Math.sqrt(sum / n), file: f }; };

(async () => {
  const app = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(HTML); });
  await new Promise(f => app.listen(0, f)); await new Promise(f => google.listen(0, '127.0.0.1', f));
  const b = await chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--mute-audio'], args: ['--auto-accept-this-tab-capture', '--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules=MAP www.google.com 127.0.0.1:${google.address().port}`] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 850 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { window.AudioWorkletNode = undefined; });      // 앱 안 인식기를 못 쓰는 브라우저로: 여기서는 브라우저 인식기의 소리 길을 본다(앱 안 인식기는 e2e-own.js)
  await ctx.addInitScript(() => { const m = navigator.mediaDevices, g = m && m.getDisplayMedia && m.getDisplayMedia.bind(m); if (g) m.getDisplayMedia = async o => { const s = await g(o); await new Promise(r => setTimeout(r, 2500)); return s; };      // 사람이 ‘허용’을 누르기까지 걸리는 때. 그 사이에 번역 자료 받기가 누름을 써 버려도 영상이 저절로 시작돼야 한다
    const T = self.Translator, c = T && T.create.bind(T); if (c) T.create = o => { window.__tube = document.querySelectorAll('iframe[src*="youtube.com/embed"]').length; return c(o); }; });      // 받기를 부를 때 유튜브 틀이 이미 열려 있었는지(순서가 틀려도 될 때가 있어, 영상이 도는지만 보면 운에 맡기게 된다)
  await ctx.route('https://www.youtube.com/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: `<body style="background:#123"><audio id=a loop src="data:audio/webm;base64,${CLIP}"></audio><script>if (/autoplay=1/.test(location.search)) document.getElementById('a').play()</script>` }));
  await ctx.route('https://api.mymemory.translated.net/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: '번역' } }) }));
  const P = await ctx.newPage(), errors = []; P.on('pageerror', e => errors.push(e.message));
  await P.goto(`http://localhost:${app.address().port}/`); await P.waitForSelector('#home'); await P.click('#tLive'); await P.waitForSelector('#btnTest');
  const JA = 'こちらは日本語のニュースです今日は東京で雪が降りました';

  G.script = [[1500, 'こちらは日本語の', false], [3200, 'こちらは日本語のニュースです今日は', false], [5200, JA, true]];
  await P.click('#btnTest'); await P.waitForFunction(() => /다시 시험/.test(document.querySelector('#lvTest').textContent), null, { timeout: 30000 });
  await t('알아듣기 시험: 진짜 인식기가 켜지고, 앱에 든 소리가 서버까지 가고, 돌아온 글을 보인다', async () => {
    const x = await P.textContent('#lvTest'); assert(/알아듣기는 잘 됩니다\(들은 글: こちらは/.test(x), x); assert.strictEqual(G.ups.length, 1); assert.strictEqual(G.ups[0].lang, 'ja-JP');
    const s = sound(G.ups[0]); console.log('        서버가 받은 소리', G.ups[0].type, s.sec.toFixed(1) + '초 최대', s.max.toFixed(2)); assert(s.sec > 4.5 && s.max > 0.1, JSON.stringify(s));
  });
  G.mode = 'held'; await P.click('#btnTest'); await P.waitForFunction(() => /다시 시험/.test(document.querySelector('#lvTest').textContent), null, { timeout: 30000 });
  await t('다 보낸 뒤에야 답이 오는 인터넷: 말을 마쳤다고 알려 글을 받고, 그렇게 알린다', async () => { const x = await P.textContent('#lvTest'); assert(/글이 말이 끝난 뒤에야 옵니다/.test(x), x); });

  G.mode = 'live'; G.ups.length = 0; const NEWS = ['今日午前東京都内の住宅で火事がありました', '消防によりますと火は3時間後に消し止められました'];
  G.script = [[1200, '今日午前東京都内の', false], [2400, NEWS[0], true], [3600, '消防によりますと', false], [4800, NEWS[1], true]];
  await P.click('#btnLive'); await P.waitForFunction(() => document.querySelectorAll('.ll').length >= 2, null, { timeout: 20000 });
  await t('유튜브: 이 탭에서 나는 소리가 서버까지 가고, 돌아온 글이 문장마다 자막으로 쌓인다', async () => {
    assert.deepStrictEqual(await P.$$eval('.ll', x => x.slice(0, 2).map(e => e.x.ja)), NEWS.map(s => s + '。')); assert.strictEqual(await P.$eval('#lvLev', e => e.hidden), false);
    const x = await P.evaluate(() => [__nihongo.TR.st, document.querySelectorAll('iframe').length, typeof self.Translator === 'undefined' ? 1 : window.__tube]); assert(x[0] !== 'need', '번역 자료 받기도 같은 누름에 시작한다: ' + x[0]); assert.strictEqual(x[1], 1, '먼저 열어 둔 틀은 걷는다'); assert(x[2] >= 1, '번역 자료 받기보다 유튜브 틀이 먼저');
  });
  await P.click('#btnStop'); await P.waitForSelector('#livelog'); await P.waitForTimeout(400);
  await t('멈추면 인식도 끝난다. 서버가 받은 것은 영상의 소리다. 화면 오류 없음', async () => {
    const s = sound(G.ups[0]); console.log('        서버가 받은 소리', s.sec.toFixed(1) + '초 최대', s.max.toFixed(2), '파일', process.env.KEEP ? s.file : '(지움)'); assert(s.sec > 3 && s.max > 0.1, JSON.stringify(s)); assert(G.ups.every(u => u.done || u.timers.length)); assert.deepStrictEqual(errors, []);
  });
  // 소리를 모아 두었다 보내는 인터넷에서 유튜브 듣기: 처음에는 stall, 그 뒤로는 held 마다 끊어 글을 받는다
  G.mode = 'held'; G.ups.length = 0; G.script = [[0, NEWS[0], true]]; await P.evaluate(() => { Object.assign(window.__nihongo.HEAR, { stall: 3000, held: 1500 }); });
  await P.goBack(); await P.waitForSelector('#home'); await P.click('#tLive'); await P.waitForSelector('#btnLive'); await P.click('#btnLive'); await P.waitForFunction(() => document.querySelectorAll('.ll').length >= 3, null, { timeout: 25000 });
  await t('답을 모아 보내는 인터넷에서도 끊어서 자막이 나온다', async () => { assert(G.ups.length >= 3); const s = sound(G.ups[0]), s2 = sound(G.ups[1]); console.log('        끊어 보낸 소리', s.sec.toFixed(1) + '초', s2.sec.toFixed(1) + '초'); assert(s.sec > 2 && s2.sec < s.sec); assert.deepStrictEqual(await P.$$eval('.ll', x => x.slice(0, 3).map(e => e.x.ja)), [NEWS[0] + '。', NEWS[0] + '。', NEWS[0] + '。']); assert.deepStrictEqual(errors, []); });
  await b.close(); app.close(); google.close(); google.closeAllConnections();
  if (!process.env.KEEP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? `\n${count}개 가운데 ${fails}개 실패` : `\n모두 통과 (${count}개)`);
  process.exit(fails ? 1 : 0);
})();
