// 나란히 일본어 목소리 시험(Playwright): node test/e2e-voice.js
//  · 가짜 기기 목소리(엣지처럼 여럿·안드로이드처럼 하나): 목소리 칸 순위·자동 차례, 여러 목소리 번갈아, 한 목소리, 직접 고르기
//  · 예시 대화: 두 사람 목소리(목소리가 하나면 높낮이를 바꿔), 줄을 어디서부터 들어도 같은 사람은 같은 목소리
//  · 가짜 구글 Cloud TTS: 틀린 키·맞는 키 → HD 목소리 목록 → 들어 보기 → 번갈아 → 저장한 소리 다시 쓰기(다시 열어도) → 사용량
//  · ‘영어 입 트기’(speak.gc)에 넣은 키 쓰기: 단추 → 목소리 목록, 이 앱 키가 막혔을 때, 틀린 키면 까닭
//  · 오류: API 꺼짐 → 기기 목소리로 대신·안내·다시 확인, 인터넷 끊김 → 잠시 기기 목소리, 저장한 소리 지우기·키 지우기
//  · 320px·어두운 화면, 웹 판(서비스 워커)에서도 구글 요청이 그대로
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `나란히일본어_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'nihongo');
const BASE = 'https://jwlee1209-pixel.github.io/apps/nihongo/';
const MP3 = path.join(OUT, 'tone.mp3');
if (!fs.existsSync(MP3)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=520:duration=0.35', '-ar', '24000', '-ac', '1', '-b:a', '32k', MP3]);
const MP3B64 = fs.readFileSync(MP3).toString('base64');
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };

const NANAMI = 'Microsoft Nanami Online (Natural) - Japanese (Japan)', KEITA = 'Microsoft Keita Online (Natural) - Japanese (Japan)', HARUKA = 'Microsoft Haruka - Japanese (Japan)';
const EDGE = [{ name: 'Microsoft Ayumi - Japanese (Japan)' }, { name: HARUKA }, { name: NANAMI, localService: false }, { name: KEITA, localService: false }, { name: 'Microsoft SunHi Online (Natural) - Korean (Korea)', lang: 'ko-KR', localService: false }];
const ONE = [{ name: '日本語 日本' }];
const WHO = ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'B', 'A', 'B', 'A'];
const TEST_LINE = 'こんにちは。今日も一緒に日本語を勉強しましょう。';
const GOOD = 'AIzaGOOD-test-key', BAD = 'AIzaBAD-test-key';
const HD = n => 'ja-JP-Chirp3-HD-' + n;
const GVOICES = { voices: ['Kore:FEMALE', 'Charon:MALE', 'Aoede:FEMALE', 'Puck:MALE', 'Leda:FEMALE', 'Fenrir:MALE'].map(s => ({ languageCodes: ['ja-JP'], name: HD(s.split(':')[0]), ssmlGender: s.split(':')[1], naturalSampleRateHertz: 24000 }))
  .concat([['ja-JP-Neural2-B', 'FEMALE'], ['ja-JP-Wavenet-C', 'MALE'], ['ja-JP-Standard-A', 'FEMALE']].map(([name, g]) => ({ languageCodes: ['ja-JP'], name, ssmlGender: g, naturalSampleRateHertz: 24000 }))) };

// 가짜 기기 목소리: 읽은 것을 window.__spoken 에 적고 60ms 뒤 끝난다. 오디오를 튼 것은 window.__played 에
function fakeSpeech(voices) {
  const vs = voices.map(v => Object.assign({ lang: 'ja-JP', localService: true, default: false }, v, { voiceURI: v.name }));
  window.__spoken = [];
  window.__played = [];
  class U { constructor(x) { this.text = x; this.lang = ''; this.voice = null; this.rate = 1; this.pitch = 1; this.onend = null; this.onerror = null; } }
  let cur = null, timer = 0;
  const ss = {
    speaking: false, pending: false, paused: false,
    getVoices: () => vs.slice(),
    speak(u) { window.__spoken.push({ text: u.text, voice: u.voice ? u.voice.name : '', pitch: u.pitch, rate: u.rate }); cur = u; timer = setTimeout(() => { if (cur === u) { cur = null; if (u.onend) u.onend({}); } }, 60); },
    cancel() { if (cur) { const u = cur; cur = null; clearTimeout(timer); setTimeout(() => { if (u.onerror) u.onerror({ error: 'canceled' }); }, 0); } },
    pause() {}, resume() {}, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
  window.SpeechSynthesisUtterance = U;
  const play0 = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { const p = play0.call(this); window.__played.push({ rate: this.playbackRate }); return p; };
}
// 가짜 구글 Cloud Text-to-Speech(키 확인·목소리 목록·합성). mode.m: '' 보통, 'off' API 꺼짐(403), 'net' 인터넷 끊김
function google(ctx, log, mode) {
  return ctx.route(/^https:\/\/texttospeech\.googleapis\.com\//, async r => {
    const req = r.request(), u = new URL(req.url()), key = u.searchParams.get('key');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json; charset=utf-8' };
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H, body: '' });
    if (u.pathname.endsWith('/text:synthesize')) log.calls++;
    if (mode.m === 'net') return r.abort('internetdisconnected');
    if (key !== GOOD) return r.fulfill({ status: 400, headers: H, body: JSON.stringify({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] } }) });
    if (u.pathname.endsWith('/voices')) { log.list++; return r.fulfill({ status: 200, headers: H, body: JSON.stringify(GVOICES) }); }
    if (u.pathname.endsWith('/text:synthesize')) {
      if (mode.m === 'off') return r.fulfill({ status: 403, headers: H, body: JSON.stringify({ error: { code: 403, message: 'Cloud Text-to-Speech API has not been used in project 123 before or it is disabled.', status: 'PERMISSION_DENIED', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED' }] } }) });
      const b = JSON.parse(req.postData() || '{}');
      log.syn.push({ name: b.voice && b.voice.name, lang: b.voice && b.voice.languageCode, text: b.input && b.input.text, enc: b.audioConfig && b.audioConfig.audioEncoding });
      return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ audioContent: MP3B64 }) });
    }
    return r.fulfill({ status: 404, headers: H, body: '{}' });
  });
}
async function open(browser, { voices = EDGE, url = FILE, width = 390, height = 844, dark = false, log, mode } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR' });
  await ctx.addInitScript(fakeSpeech, voices);
  if (log) await google(ctx, log, mode);
  if (url.startsWith('https:')) {
    await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/nihongo\/.*/, r => {
      const f = new URL(r.request().url()).pathname.replace('/apps/nihongo/', '') || 'index.html';
      const fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
      r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const spoken = (P, from = 0) => P.evaluate(n => window.__spoken.slice(n), from);
const nSpoken = P => P.evaluate(() => window.__spoken.length);
const rowsOf = (P, sel) => P.$$eval(sel + ' .vrow', rs => rs.map(r => ({ id: r.dataset.id, name: r.querySelector('.vname b').textContent, tags: r.querySelector('.vname small').textContent, num: r.querySelector('.vnum').textContent, on: r.querySelector('input').checked })));
async function voicesSheet(P) {
  await P.click('#btnSettings');
  await P.click('#btnVoices');
  await P.waitForSelector('#voiceBody');
}
const closeSheet = P => P.click('.sheet > .btn--primary.btn--block');   // ‘닫기’(칸 바로 아래 단추)
async function heroSay(P) { await P.click('.hero .say'); }
async function sampleSeg(P) {
  await P.click('#tSubs');
  await P.waitForSelector('#subs');
  await P.click('#btnSample');
  await P.waitForSelector('.seg-row');
  await P.click('.seg-row');
  await P.waitForSelector('#subseg');
}
const sheetFits = P => P.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollWidth <= s.clientWidth + 1; });

(async () => {
  const browser = await chromium.launch();

  // ── 1. 기기 목소리 여럿(엣지처럼) ──
  const a = await open(browser);
  const P = a.page;
  await P.click('#btnSettings');
  const now0 = await P.textContent('#voiceNow');
  await t('설정: 지금 목소리 = 기기 · Nanami 외 1', () => assert(/^기기 · Nanami Online \(Natural\) 외 1/.test(now0), now0));
  await P.screenshot({ path: path.join(OUT, 'v00-settings.png'), fullPage: true });
  await P.click('#btnVoices');
  await P.waitForSelector('#devPane .vrow');
  const r0 = await rowsOf(P, '#devPane');
  await t('목소리 칸: 일본어 목소리 4개(우리말 목소리 빼고), Natural 둘이 1·2번(자동), 맨 위는 추천', () => {
    assert.deepStrictEqual(r0.map(r => r.name), ['Nanami Online (Natural)', 'Keita Online (Natural)', 'Ayumi', 'Haruka']);
    assert.deepStrictEqual(r0.map(r => r.num), ['1', '2', '', '']);
    assert(/여 · 자연스러움 · 인터넷 · 추천/.test(r0[0].tags), r0[0].tags);
    assert(/^남/.test(r0[1].tags), r0[1].tags);
  });
  await P.screenshot({ path: path.join(OUT, 'v01-voices-device.png'), fullPage: true });
  let n = await nSpoken(P);
  await P.click(`#devPane .vrow[data-id="${HARUKA}"] .say`);
  await P.waitForFunction(k => window.__spoken.length > k, n);
  const tst = (await spoken(P, n))[0];
  await t('들어 보기: 그 목소리로 시험 문장', () => assert.deepStrictEqual([tst.voice, tst.text], [HARUKA, TEST_LINE]));
  await closeSheet(P);
  n = await nSpoken(P);
  for (let i = 0; i < 3; i++) { await heroSay(P); await P.waitForTimeout(120); }
  const mix = (await spoken(P, n)).map(x => x.voice);
  await t('여러 목소리로 듣기(기본): 들을 때마다 Nanami → Keita → Nanami', () => assert.deepStrictEqual(mix, [NANAMI, KEITA, NANAMI]));
  // 여러 목소리 끄기 → 한 목소리
  await voicesSheet(P);
  await P.click('#voiceBody .switch');
  await closeSheet(P);
  n = await nSpoken(P);
  for (let i = 0; i < 2; i++) { await heroSay(P); await P.waitForTimeout(120); }
  const one = (await spoken(P, n)).map(x => x.voice);
  await t('여러 목소리 끄면 1번(Nanami)만', () => assert.deepStrictEqual(one, [NANAMI, NANAMI]));
  // 직접 고르기: Haruka 더하고 Nanami 빼기 → Keita 1·Haruka 2
  await voicesSheet(P);
  await P.click('#voiceBody .switch');
  await P.click(`#devPane .vrow[data-id="${HARUKA}"] input`);
  await P.click(`#devPane .vrow[data-id="${NANAMI}"] input`);
  const r1 = await rowsOf(P, '#devPane');
  const pick1 = await P.evaluate(() => ({ vDev: window.__nihongo.store.settings.vDev, main: window.__nihongo.TTS.voice && window.__nihongo.TTS.voice.name, mix: window.__nihongo.store.settings.vMix }));
  await t('직접 고르기: 고른 차례대로 번호(Keita 1·Haruka 2), 기본 목소리 Keita', () => {
    assert.deepStrictEqual(r1.filter(r => r.num).map(r => [r.name, r.num]), [['Keita Online (Natural)', '1'], ['Haruka', '2']]);
    assert.deepStrictEqual(pick1, { vDev: [KEITA, HARUKA], main: KEITA, mix: true });
  });
  // 다 빼면 다시 자동
  await P.click(`#devPane .vrow[data-id="${KEITA}"] input`);
  await P.click(`#devPane .vrow[data-id="${HARUKA}"] input`);
  const r2 = await rowsOf(P, '#devPane');
  await t('다 빼면 다시 자동(Nanami 1·Keita 2)', () => assert.deepStrictEqual(r2.map(r => r.num), ['1', '2', '', '']));
  await closeSheet(P);
  // 예시 대화: A·B 두 사람(A=Nanami, B=Keita). 둘째 줄부터 들어도 B 는 Keita
  await sampleSeg(P);
  n = await nSpoken(P);
  await P.click('.srow >> nth=1 >> .say');
  await P.waitForFunction(k => window.__spoken.length > k, n);
  const first = (await spoken(P, n))[0];
  await t('예시 대화: 둘째 줄(B)부터 들어도 B 는 Keita', () => assert.strictEqual(first.voice, KEITA));
  await P.waitForTimeout(150);
  n = await nSpoken(P);
  await P.click('#btnAll');
  await P.waitForFunction(k => window.__spoken.length >= k + 12, n, { timeout: 20000 });
  const dlg = (await spoken(P, n)).slice(0, 12);
  await t('예시 대화 전체 듣기: A 줄은 Nanami, B 줄은 Keita', () => assert.deepStrictEqual(dlg.map(x => x.voice), WHO.map(w => (w === 'A' ? NANAMI : KEITA))));
  await P.waitForTimeout(150);
  n = await nSpoken(P);
  for (let i = 0; i < 3; i++) { await P.evaluate(k => window.__nihongo.TTS.speak('もしもし。', { n: k }), i); await P.waitForTimeout(120); }
  const byLine = (await spoken(P, n)).map(x => x.voice);
  await t('말하는 사람을 모르는 줄: 앞의 두 목소리를 줄마다 엇갈려', () => assert.deepStrictEqual(byLine, [NANAMI, KEITA, NANAMI]));
  const hint1 = await P.textContent('#subseg');
  await t('자막 화면 안내: 두 사람의 목소리', () => assert(/두 사람의 목소리/.test(hint1)));
  await t('기기 목소리 여럿: 오류 없음', () => assert.deepStrictEqual(a.errors, []));
  await a.ctx.close();

  // ── 2. 기기 목소리 하나(안드로이드처럼) ──
  const b = await open(browser, { voices: ONE });
  const B = b.page;
  n = await nSpoken(B);
  for (let i = 0; i < 2; i++) { await heroSay(B); await B.waitForTimeout(120); }
  const w1 = await spoken(B, n);
  await t('목소리 하나: 낱말·문장은 제 높이 그대로', () => assert.deepStrictEqual(w1.map(x => [x.voice, x.pitch]), [['日本語 日本', 1], ['日本語 日本', 1]]));
  await sampleSeg(B);
  n = await nSpoken(B);
  await B.click('#btnAll');
  await B.waitForFunction(k => window.__spoken.length >= k + 12, n, { timeout: 20000 });
  const d1 = (await spoken(B, n)).slice(0, 12);
  await t('목소리 하나: 대화는 B 를 낮게(0.8) 읽어 다른 사람처럼', () => assert.deepStrictEqual(d1.map(x => x.pitch), WHO.map(w => (w === 'A' ? 1 : 0.8))));
  await B.click('.top .iconbtn');
  await B.waitForSelector('#subs');
  await B.click('.top .iconbtn');
  await B.waitForSelector('#home');
  await voicesSheet(B);
  const note = await B.textContent('#devPane');
  await t('목소리 칸: 높낮이를 바꿔 읽는다는 안내·좋은 목소리 받는 법', () => { assert(/높낮이를 바꿔/.test(note), note); assert(/더 좋은 기기 목소리 받는 법/.test(note)); });
  await t('기기 목소리 하나: 오류 없음', () => assert.deepStrictEqual(b.errors, []));
  await b.ctx.close();

  // ── 3. 구글 클라우드 목소리(가짜 API) ──
  const log = { list: 0, calls: 0, syn: [] }, mode = { m: '' };
  const c = await open(browser, { log, mode });
  const C = c.page;
  await voicesSheet(C);
  await C.click('#voiceBody .seg button[data-v="gc"]');
  await C.waitForSelector('#gcPane');
  const help = await C.evaluate(() => { const d = document.querySelector('#gcPane details.help'); return { open: d.open, text: d.textContent }; });
  await t('구글 칸: 키 만드는 법(펼침)·요금 안내', () => { assert(help.open); assert(/Cloud Text-to-Speech API/.test(help.text) && /100만 자/.test(help.text), help.text); });
  await t('키 만드는 법: API 제한은 만들 때 고르고, 서비스 계정 칸은 비우고, 웹사이트 제한·체험 끝나기 전 업그레이드', () => {
    const at = ['API 키’를 고릅니다', '하나 이상 골라야 키가 만들어집니다', '비워 두세요', 'https://jwlee1209-pixel.github.io/*', '맨 아래 ‘만들기’', '‘업그레이드’'].map(x => help.text.indexOf(x));
    assert(at.every(i => i >= 0) && at.every((x, i) => !i || x > at[i - 1]), at.join(','));
  });
  await t('영어 입 트기에 키가 없으면 가져오기 단추도 없다', async () => assert.strictEqual(await C.$('#gcOther'), null));
  await C.screenshot({ path: path.join(OUT, 'v02-google-key.png'), fullPage: true });
  await C.fill('#gcKey', BAD);
  await C.click('#gcCheck');
  await C.waitForSelector('#gcMsg.bad');
  const bad = await C.textContent('#gcMsg');
  await t('틀린 키: 키가 올바르지 않다는 안내', () => assert(/키가 올바르지 않습니다/.test(bad), bad));
  await C.fill('#gcKey', GOOD);
  await C.click('#gcCheck');
  await C.waitForSelector('#gcPane .vrow');
  const g0 = await rowsOf(C, '#gcPane');
  const st0 = await C.evaluate(() => ({ src: window.__nihongo.store.settings.vSrc, key: window.__nihongo.GC.key, n: window.__nihongo.GC.voices.length, ls: JSON.parse(localStorage.getItem('nihongo.gc')).key, exp: JSON.stringify(window.__nihongo.store).includes('AIza') }));
  await t('맞는 키: 일본어 목소리 9개, HD 6 + 다른 목소리 3, 자동 차례 Kore·Charon·Aoede·Puck', () => {
    assert.strictEqual(g0.length, 9);
    assert.deepStrictEqual(g0.slice(0, 4).map(r => [r.name, r.num]), [['Kore', '1'], ['Charon', '2'], ['Aoede', '3'], ['Puck', '4']]);
    assert.deepStrictEqual(g0.map(r => r.tags), ['여', '남', '여', '남', '여', '남', '여 · Neural2', '남 · WaveNet', '여 · 표준']);
  });
  await t('키는 이 브라우저(nihongo.gc)에만, 기록(store)에는 없음', () => assert.deepStrictEqual(st0, { src: 'gc', key: GOOD, n: 9, ls: GOOD, exp: false }));
  await C.screenshot({ path: path.join(OUT, 'v03-google-voices.png'), fullPage: true });
  await C.click(`#gcPane .vrow[data-id="${HD('Charon')}"] .say`);
  await C.waitForFunction(() => window.__nihongo.TTS.last && window.__nihongo.TTS.last.src === 'gc');
  await t('들어 보기: Charon 으로 시험 문장 MP3 를 만들어 튼다', async () => {
    assert.deepStrictEqual(log.syn[0], { name: HD('Charon'), lang: 'ja-JP', text: TEST_LINE, enc: 'MP3' });
    assert((await C.evaluate(() => window.__played.length)) >= 1);
  });
  await closeSheet(C);
  for (let i = 0; i < 4; i++) {
    const k = log.syn.length;
    await heroSay(C);
    for (let w = 0; w < 50 && log.syn.length === k; w++) await C.waitForTimeout(40);
    await C.waitForTimeout(80);
  }
  const rot = log.syn.slice(1, 5);
  await t('여러 목소리: 들을 때마다 Kore → Charon → Aoede → Puck(같은 문장)', () => {
    assert.deepStrictEqual(rot.map(x => x.name), ['Kore', 'Charon', 'Aoede', 'Puck'].map(HD));
    assert(rot.every(x => x.text === rot[0].text) && /[ぁ-ん]/.test(rot[0].text), JSON.stringify(rot));
  });
  const k5 = log.calls;
  await heroSay(C);
  await C.waitForTimeout(500);
  const last5 = await C.evaluate(() => window.__nihongo.TTS.last);
  await t('다섯 번째는 Kore 로 돌아오고, 저장한 소리를 다시 쓴다(요청 없음)', () => { assert.strictEqual(log.calls, k5); assert.deepStrictEqual([last5.src, last5.name], ['gc', HD('Kore')]); });
  const kw = log.syn.length;
  await C.evaluate(() => { const N = window.__nihongo; N.sayWord(N.WORD['学校']); });
  for (let w = 0; w < 50 && log.syn.length === kw; w++) await C.waitForTimeout(40);
  await t('낱말: 두 글자 한자어는 한자로 보낸다(学校)', () => assert.strictEqual(log.syn[kw] && log.syn[kw].text, '学校'));
  const used = await C.evaluate(() => window.__nihongo.GC.used());
  await t('사용량: 보낸 글자 수를 이 기기에서 센다', () => assert.strictEqual(used, log.syn.reduce((s, x) => s + x.text.length, 0)));
  // 예시 대화를 구글 목소리로: A=Kore, B=Charon
  await C.waitForTimeout(600);
  await sampleSeg(C);
  const ks = log.syn.length;
  await C.click('#btnAll');
  await C.waitForFunction(() => document.querySelector('#btnAll').textContent.includes('멈추기'));
  await C.waitForFunction(() => document.querySelector('#btnAll').textContent.includes('전체 듣기'), null, { timeout: 30000 });
  const dl = log.syn.slice(ks);
  await t('예시 대화 전체 듣기(구글): 12줄, A 는 Kore·B 는 Charon', () => assert.deepStrictEqual(dl.map(x => x.name), WHO.map(w => HD(w === 'A' ? 'Kore' : 'Charon'))));
  const played = await C.evaluate(() => window.__played.slice(-3).map(x => x.rate));
  await t('구글 소리는 설정 빠르기(보통 0.9)로 튼다', () => assert.deepStrictEqual(played, [0.9, 0.9, 0.9]));
  // 다시 열기: 키·목소리 그대로, 저장한 소리(IndexedDB)를 다시 씀
  await C.click('.top .iconbtn');
  await C.waitForSelector('#subs');
  await C.click('.top .iconbtn');
  await C.waitForSelector('#home');
  await C.reload();
  await C.waitForSelector('#home');
  const k6 = log.calls;
  await heroSay(C);
  await C.waitForFunction(() => window.__nihongo.TTS.last && window.__nihongo.TTS.last.src === 'gc');
  await C.waitForTimeout(300);
  const foot = await C.textContent('.foot');
  await t('다시 열어도 구글 목소리, 저장한 소리를 다시 씀(요청 없음)', () => { assert.strictEqual(log.calls, k6); assert(/구글 클라우드 목소리/.test(foot), foot); });
  // API 꺼짐 → 기기 목소리로 대신, 안내, 그 뒤로는 묻지 않음 → 다시 확인하면 다시 구글
  mode.m = 'off';
  let ns = await nSpoken(C);
  await C.evaluate(() => window.__nihongo.TTS.speak('新しい文です。'));
  await C.waitForFunction(k => window.__spoken.length > k, ns);
  const fb = (await spoken(C, ns))[0];
  const off = await C.evaluate(() => ({ err: window.__nihongo.GC.err, toast: document.querySelector('.toast') ? document.querySelector('.toast').textContent : '' }));
  await t('API 꺼짐: 그 자리에서 기기 목소리로(Charon 자리 → 같은 차례의 Keita), 까닭 안내', () => { assert.deepStrictEqual([fb.text, fb.voice], ['新しい文です。', KEITA]); assert(/Cloud Text-to-Speech API/.test(off.err) && /기기 목소리/.test(off.toast), JSON.stringify(off)); });
  const k7 = log.calls;
  ns = await nSpoken(C);
  await C.evaluate(() => window.__nihongo.TTS.speak('もう一つの文です。'));
  await C.waitForFunction(k => window.__spoken.length > k, ns);
  await t('막힌 뒤로는 구글에 묻지 않고 기기 목소리', () => assert.strictEqual(log.calls, k7));
  await voicesSheet(C);
  await C.waitForSelector('#gcMsg.bad');
  await C.screenshot({ path: path.join(OUT, 'v04-google-error.png'), fullPage: true });
  mode.m = '';
  await C.click('#gcCheck');
  await C.waitForSelector('#gcPane .vrow');
  await closeSheet(C);
  const k8 = log.syn.length;
  await C.evaluate(() => window.__nihongo.TTS.speak('三つ目の文です。'));
  for (let w = 0; w < 50 && log.syn.length === k8; w++) await C.waitForTimeout(40);
  await t('다시 확인하면 다시 구글 목소리', async () => { assert.strictEqual(log.syn.length, k8 + 1); assert.strictEqual(await C.evaluate(() => window.__nihongo.GC.err), ''); });
  // 인터넷 끊김 → 잠시 기기 목소리(키는 그대로)
  await C.waitForTimeout(400);
  mode.m = 'net';
  ns = await nSpoken(C);
  await C.evaluate(() => window.__nihongo.TTS.speak('四つ目の文です。'));
  await C.waitForFunction(k => window.__spoken.length > k, ns);
  const net = await C.evaluate(() => ({ err: window.__nihongo.GC.err, hold: window.__nihongo.GC.hold > Date.now(), on: window.__nihongo.GC.on() }));
  await t('인터넷 끊김: 기기 목소리로 읽고 잠시 쉼(키·설정은 그대로)', () => assert.deepStrictEqual(net, { err: '', hold: true, on: true }));
  // 저장한 소리 개수 → 지우기 → 키 지우기
  mode.m = '';
  await voicesSheet(C);
  await C.waitForFunction(() => /저장한 소리 \d+개/.test(document.querySelector('.gcuse').textContent));
  const nClip = await C.evaluate(() => +document.querySelector('.gcuse').textContent.match(/저장한 소리 (\d+)개/)[1]);
  await t('저장한 소리 개수(목소리 × 문장)', () => assert(nClip >= 8, String(nClip)));
  await C.click('#gcClear');
  await C.waitForFunction(() => /저장한 소리 0개/.test(document.querySelector('.gcuse').textContent));
  await C.click('#gcForget');
  await C.click('.sheet-bg >> nth=-1 >> .btn--primary');
  await C.waitForSelector('#devPane');
  const gone = await C.evaluate(() => ({ src: window.__nihongo.store.settings.vSrc, key: window.__nihongo.GC.key, ls: JSON.parse(localStorage.getItem('nihongo.gc')).key }));
  await t('키 지우기 → 기기 목소리로', () => assert.deepStrictEqual(gone, { src: 'dev', key: '', ls: '' }));
  await t('구글 목소리: 오류 없음', () => assert.deepStrictEqual(c.errors, []));
  await c.ctx.close();

  // ── 4. 320px·어두운 화면 ──
  const log2 = { list: 0, calls: 0, syn: [] };
  const d = await open(browser, { width: 320, height: 640, dark: true, log: log2, mode: { m: '' } });
  const D = d.page;
  await voicesSheet(D);
  const fit1 = await sheetFits(D);
  await D.screenshot({ path: path.join(OUT, 'v05-voices-320-dark.png') });
  await D.evaluate(({ k, v }) => { localStorage.setItem('nihongo.gc', JSON.stringify({ key: k, voices: v, use: {}, err: '' })); const N = window.__nihongo; N.store.settings.vSrc = 'gc'; N.save(); }, { k: GOOD, v: GVOICES.voices.map(x => ({ name: x.name, ssmlGender: x.ssmlGender })) });
  await D.reload();
  await D.waitForSelector('#home');
  await voicesSheet(D);
  await D.waitForSelector('#gcPane .vrow');
  const fit2 = await sheetFits(D);
  await D.screenshot({ path: path.join(OUT, 'v06-google-320-dark.png') });
  await D.screenshot({ path: path.join(OUT, 'v06b-google-320-dark-full.png'), fullPage: true });
  await t('320px: 목소리 칸 넘침 없음(기기·구글)', () => { assert(fit1); assert(fit2); });
  await t('320px: 오류 없음', () => assert.deepStrictEqual(d.errors, []));
  await d.ctx.close();

  // ── ‘영어 입 트기’에 넣은 키 쓰기(같은 사이트라 speak.gc 를 읽을 수 있음, 웹 판) ──
  const log4 = { list: 0, calls: 0, syn: [] };
  const o = await open(browser, { log: log4, mode: { m: '' }, url: BASE });
  const O = o.page;
  const speakKey = k => O.evaluate(x => localStorage.setItem('speak.gc', JSON.stringify({ key: x, voices: [], use: {}, err: '' })), k);
  const gcTab = async () => { await voicesSheet(O); await O.click('#voiceBody .seg button[data-v="gc"]'); await O.waitForSelector('#gcPane'); };
  await speakKey(BAD);
  await O.click('#btnSettings');
  const setHint = await O.textContent('.sheet');
  await t('설정: 영어 입 트기에 넣은 구글 키를 쓸 수 있다고 알림', () => assert(/‘영어 입 트기’에 넣은 구글 키를 여기서도 쓸 수 있습니다/.test(setHint), setHint));
  await closeSheet(O);
  await gcTab();
  const oth = await O.evaluate(() => ({ btn: document.querySelector('#gcOther') && document.querySelector('#gcOther').textContent, open: document.querySelector('#gcPane details.help').open, msg: document.querySelector('#gcMsg').textContent }));
  await t('구글 칸: ‘영어 입 트기’에 넣은 키 쓰기 단추, 키 만드는 법은 접힘', () => { assert.strictEqual(oth.btn, '‘영어 입 트기’에 넣은 키 쓰기'); assert.strictEqual(oth.open, false); assert(/그대로 쓸 수 있습니다/.test(oth.msg), oth.msg); });
  await O.screenshot({ path: path.join(OUT, 'v07-other-key.png'), fullPage: true });
  await O.click('#gcOther');
  await O.waitForSelector('#gcMsg.bad');
  await t('그 키가 틀리면 까닭을 보이고 저장하지 않는다', async () => { assert(/키가 올바르지 않습니다/.test(await O.textContent('#gcMsg'))); assert.strictEqual(await O.evaluate(() => window.__nihongo.GC.key), ''); });
  await closeSheet(O);
  await speakKey(GOOD);
  await gcTab();
  await O.click('#gcOther');
  await O.waitForSelector('#gcPane .vrow');
  const got = await O.evaluate(() => ({ key: window.__nihongo.GC.key, on: window.__nihongo.GC.on(), btn: !!document.querySelector('#gcOther'), speak: JSON.parse(localStorage.getItem('speak.gc')).key }));
  await t('한 번 누르면 그 키로 구글 목소리가 켜지고 단추는 사라짐(영어 앱의 키는 그대로)', () => assert.deepStrictEqual(got, { key: GOOD, on: true, btn: false, speak: GOOD }));
  await closeSheet(O);
  await O.evaluate(k => { const G = window.__nihongo.GC; G.key = k; G.err = '키가 올바르지 않습니다.'; G.keep(); }, BAD);
  await voicesSheet(O);
  await O.waitForSelector('#gcPane');
  await t('이 앱의 키가 막혔고 영어 앱에 다른 키가 있으면 다시 권한다', async () => assert(await O.$('#gcOther')));
  await t('영어 입 트기 키 쓰기: 오류 없음', () => assert.deepStrictEqual(o.errors, []));
  await o.ctx.close();

  // ── 5. 웹 판(서비스 워커)에서도 구글 요청이 그대로 ──
  const log3 = { list: 0, calls: 0, syn: [] };
  const w = await open(browser, { url: BASE, log: log3, mode: { m: '' } });
  const W = w.page;
  await W.evaluate(() => navigator.serviceWorker.ready);
  await W.evaluate(({ k, v }) => { localStorage.setItem('nihongo.gc', JSON.stringify({ key: k, voices: v, use: {}, err: '' })); const N = window.__nihongo; N.store.settings.vSrc = 'gc'; N.save(); }, { k: GOOD, v: GVOICES.voices.map(x => ({ name: x.name, ssmlGender: x.ssmlGender })) });
  await W.reload();
  await W.waitForSelector('#home');
  const ctl = await W.evaluate(() => !!navigator.serviceWorker.controller);
  await heroSay(W);
  for (let i = 0; i < 50 && !log3.syn.length; i++) await W.waitForTimeout(40);
  await W.waitForFunction(() => window.__nihongo.TTS.last && window.__nihongo.TTS.last.src === 'gc');
  await t('웹 판: 서비스 워커가 있어도 구글 목소리(Kore)', () => { assert(ctl); assert.strictEqual(log3.syn[0] && log3.syn[0].name, HD('Kore')); });
  await t('웹 판: 오류 없음', () => assert.deepStrictEqual(w.errors, []));
  await w.ctx.close();

  await browser.close();
  console.log(fails ? `e2e-voice: ${fails}개 실패` : 'e2e-voice: 모두 통과');
  process.exit(fails ? 1 : 0);
})();
