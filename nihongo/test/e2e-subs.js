// 애니 자막 화면 시험(Playwright): node test/e2e-subs.js
//  · 예시 자막(사전 없이 후리가나 표기) → 읽기 사전 내려받기(jsDelivr 주소를 node_modules/kuromoji 로 대신) → 덩이·한글 소리·배운 낱말 뜻
//  · Shift_JIS 자막 + 기계 번역(MyMemory 흉내) → EUC-KR 우리말 자막 더하기 → 영상(ffmpeg 로 만든 WebM) 장면 듣기·자막 시간·영상 가리기
//  · 일본어 가리기, 한 줄씩 공부(들린 조사 고르기·들은 대사 고르기) → 구간 기록, ☆ 모으기 → 문장 화면, 그만두고 이어서 공부하기
//  · 자막을 바꿔 열면 앞 회차의 영상이 떨어짐(그대로 쓰기·먼저 고른 다음 회차 영상·같은 회차의 다른 자막은 이어짐)
//  · 첫 화면의 ① 자막 ② 영상 차례, 영상을 먼저 골라도 이어짐, 구간 화면에서 영상 열기, 못 여는 영상
//  · 320px 넘침 없음, 웹 판: 사전을 서비스 워커가 보관 → 인터넷 끊고 다시 열어도 사전이 열림
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `나란히일본어_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'nihongo');
const BASE = 'https://jwlee1209-pixel.github.io/apps/nihongo/';
const FX = f => path.join(__dirname, 'fixtures', f);
let KURO;
try { KURO = path.join(path.dirname(require.resolve('kuromoji')), '..'); } catch (e) { console.log('kuromoji 가 없습니다: npm install --no-save kuromoji@0.1.2'); process.exit(1); }
const VIDEO = path.join(OUT, 'test.webm');
if (!fs.existsSync(VIDEO)) cp.execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000', '-t', '30', '-c:v', 'libvpx', '-b:v', '200k', '-c:a', 'libopus', '-shortest', VIDEO]);
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const stats = { dict: 0, mm: 0 };

async function open(browser, { width = 390, height = 844, url = FILE } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { delete self.Translator; } catch (e) { self.Translator = undefined; } });
  await ctx.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/kuromoji@0\.1\.2\/.*/, r => {
    const rel = new URL(r.request().url()).pathname.replace('/npm/kuromoji@0.1.2/', ''), fp = path.join(KURO, rel);
    stats.dict++;
    if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, headers: { 'content-type': rel.endsWith('.js') ? 'application/javascript' : 'application/gzip', 'access-control-allow-origin': '*' }, body: fs.readFileSync(fp) });
  });
  await ctx.route(/^https:\/\/api\.mymemory\.translated\.net\/.*/, r => {
    stats.mm++;
    const q = new URL(r.request().url()).searchParams.get('q');
    r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: `(번역) ${q.length}글자` } }) });
  });
  if (url.startsWith('https:')) {
    await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/nihongo\/.*/, r => {
      const f = new URL(r.request().url()).pathname.replace('/apps/nihongo/', '') || 'index.html', fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
      r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
async function pickFile(page, btn, file) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(btn)]);
  await fc.setFiles(file);
}
// 한 줄씩 공부 단계의 정답
async function answerSub(page, right = true) {
  const r = await page.evaluate(() => {
    const N = window.__nihongo, s = N.SS.ses, step = s.steps[s.i], c = N.SUB.cues[step.i];
    const blank = [...document.querySelectorAll('#session .nr-c')].findIndex(x => x.querySelector('.p--blank'));
    if (blank >= 0) return { kind: 'p', key: N.lineModel(c).chunks[blank].jp };
    return { kind: 'line', key: c.ja };
  });
  const k = r.key.replace(/"/g, '\\"');
  await page.click(right ? `#session .choice[data-k="${k}"]` : `#session .choice:not([data-k="${k}"]) >> nth=0`);
  return r;
}

(async () => {
  const browser = await chromium.launch();
  const a = await open(browser);
  const P = a.page;
  // 1. 빈 화면 → 예시 자막(사전 없이)
  await P.click('#tSubs');
  await P.waitForSelector('#subs');
  await t('자막 화면: 자막 열기·예시 자막·읽기 사전 안내', async () => { assert(await P.$('#btnSubOpen')); assert(await P.$('#btnSample')); assert(await P.$('#btnDict')); });
  const steps = await P.$$eval('#subSteps .step', x => x.map(s => [s.querySelector('.no').textContent, s.querySelector('b').textContent, s.querySelector('button').textContent]));
  await t('처음부터 ① 자막 ② 영상 차례와 단추가 보인다', () => assert.deepStrictEqual(steps, [['1', '일본어 자막', '일본어 자막 열기'], ['2', '영상·소리(있으면)', '영상·소리 열기']]));
  await t('빈 화면에 null 같은 글자가 새어 나오지 않는다', async () => assert(!/null|undefined|NaN/.test(await P.evaluate(() => document.querySelector('#subs').innerText))));
  await P.screenshot({ path: path.join(OUT, 's01-subs-empty.png') });
  await P.click('#btnSample');
  await P.waitForSelector('.seg-row');
  await P.click('.seg-row');
  await P.waitForSelector('#subseg');
  const pv0 = await P.evaluate(() => ({ rows: document.querySelectorAll('.srow').length, rt: document.querySelectorAll('.srow rt').length, ko: [...document.querySelectorAll('.srow .sko')].filter(x => !x.classList.contains('none')).length, chips: document.querySelectorAll('.srow .chip').length }));
  await t('예시 자막에는 영상 열기 단추가 없다', async () => assert.strictEqual(await P.$('#btnSegMedia'), null));
  await t('예시 자막 미리 보기(사전 없이): 12줄·후리가나·우리말·배운 낱말', () => { assert.strictEqual(pv0.rows, 12); assert(pv0.rt > 10, JSON.stringify(pv0)); assert.strictEqual(pv0.ko, 12); assert(pv0.chips > 10); });
  // 2. 읽기 사전 내려받기
  await P.click('.top .iconbtn');
  await P.waitForSelector('#subs');
  await P.click('#btnDict');
  await P.waitForFunction(() => window.__nihongo.KURO.st === 'ready', null, { timeout: 60000 });
  const kuro1 = await P.evaluate(() => ({ kuro: window.__nihongo.store.kuro, card: document.querySelector('#dictCard') ? document.querySelector('#dictCard').textContent : '' }));
  await t('읽기 사전 내려받음(기억함)', () => { assert.strictEqual(kuro1.kuro, true); assert(stats.dict >= 10, String(stats.dict)); });
  await P.click('.seg-row');
  await P.waitForSelector('#subseg');
  const pv1 = await P.evaluate(() => { const r = document.querySelectorAll('.srow')[1]; return { chunks: r.querySelectorAll('.nr-c').length, yomi: [...r.querySelectorAll('.nr-y')].map(x => x.textContent).join(' '), gl: [...r.querySelectorAll('.nr-k--gl')].map(x => x.textContent).filter(Boolean), p: [...r.querySelectorAll('.nr .p')].map(x => x.textContent) }; });
  await t('사전으로 덩이: 学校で·試験が 조사 색, 한글 소리, 배운 낱말 뜻', () => { assert(pv1.chunks >= 3, JSON.stringify(pv1)); assert(pv1.p.includes('で') && pv1.p.includes('が'), JSON.stringify(pv1)); assert(/각코-데/.test(pv1.yomi), pv1.yomi); assert(pv1.gl.includes('학교') && pv1.gl.includes('시험'), JSON.stringify(pv1.gl)); });
  await P.screenshot({ path: path.join(OUT, 's02-seg-sample.png') });
  // 예시 자막 한 줄씩(목소리)
  await P.click('#btnSubStudy');
  await P.waitForSelector('#session');
  let seenP = 0, seenL = 0;
  for (let i = 0; i < 20; i++) {
    const st = await P.evaluate(() => { const s = window.__nihongo.SS.ses; return s ? s.steps[s.i].t : null; });
    if (st === 'done') break;
    if (i === 0) await P.screenshot({ path: path.join(OUT, 's03-sub-step.png'), fullPage: true });
    const r = await answerSub(P, true);
    if (r.kind === 'p') seenP++; else seenL++;
    if (i === 0) await P.screenshot({ path: path.join(OUT, 's04-sub-step-ans.png'), fullPage: true });
    await P.click('#sNext');
  }
  await t('예시 자막 한 줄씩: 12줄 모두(조사 고르기 + 대사 고르기), 연습 끝', async () => { assert.strictEqual(seenP + seenL, 12); assert(seenP >= 6, `조사 ${seenP}`); assert(/연습 끝/.test(await P.textContent('.done-hero h2'))); });
  const rec0 = await P.evaluate(() => { const N = window.__nihongo; return Object.keys(N.store.subs[N.SUB.key].mk).length; });
  await t('구간 기록: 12줄 들음', () => assert.strictEqual(rec0, 12));
  await P.click('#sHome');
  await P.waitForSelector('#subseg');
  await P.click('.top .iconbtn');
  await P.waitForSelector('#subs');
  // 3. Shift_JIS 자막(우리말 없음) → 기계 번역
  await pickFile(P, '#btnSubOther', FX('ja-sjis.srt'));
  await P.waitForFunction(() => window.__nihongo.SUB.name === 'ja-sjis');
  const s3 = await P.evaluate(() => ({ n: window.__nihongo.SUB.cues.length, sub: document.querySelector('.subhead').textContent }));
  await t('Shift_JIS 자막 열기: 8줄, 공부할 줄 6', () => { assert.strictEqual(s3.n, 8); assert(/공부할 줄 6/.test(s3.sub), s3.sub); });
  await P.click('.seg-row');
  await P.waitForSelector('#subseg');
  await P.waitForFunction(() => [...document.querySelectorAll('.srow .sko')].every(x => !x.classList.contains('none')), null, { timeout: 15000 });
  const mt = await P.evaluate(() => document.querySelector('.srow .sko').textContent);
  await t('우리말 자막이 없으면 번역(MyMemory, 출처 표시)', () => { assert(/\(번역\)/.test(mt) && /MyMemory/.test(mt), mt); assert(stats.mm >= 6, String(stats.mm)); });
  // 4. 우리말 자막(EUC-KR) 더하기 + 영상
  await P.click('.top .iconbtn');
  await P.waitForSelector('#subs');
  await pickFile(P, '#btnKo', FX('ko-euckr.srt'));
  await P.waitForFunction(() => window.__nihongo.SUB.cues.filter(c => c.ko).length === 8);
  await pickFile(P, '#btnMedia', VIDEO);
  await P.waitForFunction(() => !!window.__nihongo.SUB.media);
  await P.screenshot({ path: path.join(OUT, 's05-subs-loaded.png'), fullPage: true });
  await P.click('.seg-row');
  await P.waitForSelector('#subseg video');
  const ko2 = await P.evaluate(() => document.querySelectorAll('.srow .sko')[1].textContent);
  await t('우리말 자막(EUC-KR)이 해석으로', () => assert.strictEqual(ko2, '응, 학교에서 시험이 있거든.'));
  await P.click('.srow >> nth=1 >> .say');
  await P.waitForFunction(() => { const v = document.querySelector('video'); return v && v.currentTime > 4.1; }, null, { timeout: 10000 });
  await P.waitForFunction(() => document.querySelector('video').paused, null, { timeout: 10000 });
  const vt = await P.evaluate(() => document.querySelector('video').currentTime);
  await t('▶ 그 장면만 재생(4.0~6.5초 + 여유)', () => assert(vt > 6.4 && vt < 7.6, String(vt)));
  await P.click('#btnHideJa');
  const hid = await P.evaluate(() => document.querySelector('.plist').classList.contains('hide-ja'));
  await P.click('.srow >> nth=0 >> .pja');
  const peek = await P.evaluate(() => document.querySelector('.srow').classList.contains('peek'));
  await t('일본어 가리기(누르면 그 줄만 보임)', () => { assert(hid); assert(peek); });
  await P.click('#btnHideJa');
  await P.screenshot({ path: path.join(OUT, 's06-seg-video.png') });
  // 5. 한 줄씩(영상): 둘째 줄 ☆ 모으기, 셋째 줄에서 그만두기 → 이어서 공부하기
  await P.click('#btnSubStudy');
  await P.waitForSelector('#session video');
  await answerSub(P, false);
  const fb = await P.textContent('#session .feedback');
  await t('틀리면 정답을 보여 줌', () => assert(/정답/.test(fb), fb));
  await P.click('#sNext');
  await answerSub(P, true);
  await P.click('#session .star');
  await P.screenshot({ path: path.join(OUT, 's07-sub-video-ans.png'), fullPage: true });
  await P.click('#sNext');
  await P.click('#sQuit');
  await P.waitForSelector('#subseg');
  const rec1 = await P.evaluate(() => { const N = window.__nihongo, r = N.store.subs[N.SUB.key]; return { mk: r.mk, saved: N.store.saved.length }; });
  await t('기록: 첫 줄 다시(2)·둘째 줄 들음(1), 모은 문장 1', () => { assert.deepStrictEqual(Object.values(rec1.mk).sort(), [1, 2]); assert.strictEqual(rec1.saved, 1); });
  await P.click('.top .iconbtn');
  await P.waitForSelector('#subs');
  const cont = await P.textContent('#btnSubCont');
  await t('이어서 공부하기(3번째 줄부터)', () => assert(/3번째 줄부터/.test(cont), cont));
  // 6. 문장 화면의 모은 문장
  await P.click('#btnSaved');
  await P.waitForSelector('#savedBox');
  const sv = await P.evaluate(() => ({ items: document.querySelectorAll('#savedBox .sent-item').length, ko: document.querySelector('#savedBox .sko').textContent, chunks: document.querySelectorAll('#savedBox .nr-c').length }));
  await t('문장 화면: 애니에서 모은 문장(나란히 덩이·우리말)', () => { assert.strictEqual(sv.items, 1); assert(sv.chunks >= 2); assert(/[가-힣]/.test(sv.ko)); });
  await P.screenshot({ path: path.join(OUT, 's08-saved.png') });
  await P.click('#savedBox .iconbtn');
  await t('모은 문장 지우기', async () => assert.strictEqual(await P.evaluate(() => window.__nihongo.store.saved.length), 0));
  // 7. 두 언어 SAMI
  await P.evaluate(() => window.__nihongo.go('subs'));
  await P.waitForSelector('#subs');
  await pickFile(P, '#btnSubOther', FX('dual.smi'));
  await P.waitForFunction(() => window.__nihongo.SUB.name === 'dual');
  await t('두 언어 SAMI(UTF-16): 일본어 8줄·우리말 8줄', async () => assert(/우리말 8줄/.test(await P.textContent('.subhead'))));
  await t('파일 판: 오류 없음', () => assert.deepStrictEqual(a.errors, []));
  await a.ctx.close();

  // 영상을 먼저 고르고 자막을 열기
  const m = await open(browser);
  const M = m.page;
  await M.click('#tSubs');
  await M.waitForSelector('#subs');
  await pickFile(M, '#btnMedia', VIDEO);
  await M.waitForSelector('#subSteps .step.done');
  const mv = await M.evaluate(() => { const s = document.querySelectorAll('#subSteps .step')[1]; return { sub: s.querySelector('small').textContent, btn: s.querySelector('button').textContent, tick: !!s.querySelector('.no svg') }; });
  await t('영상을 먼저 고르면 ②에 ✓와 이름, 이제 자막을 열라는 안내', () => { assert(/test\.webm/.test(mv.sub) && /이제 일본어 자막을 여세요/.test(mv.sub), mv.sub); assert.strictEqual(mv.btn, '영상 바꾸기'); assert(mv.tick); });
  await M.screenshot({ path: path.join(OUT, 's10-video-first.png'), fullPage: true });
  await pickFile(M, '#btnSubOpen', FX('ja.srt'));
  await M.waitForSelector('.seg-row');
  await t('이어서 자막을 열면 영상이 그대로 붙는다', async () => { assert(/영상: test\.webm/.test(await M.textContent('.subhead'))); assert.strictEqual(await M.$('#mediaHint'), null); });
  await M.click('.seg-row');
  await M.waitForSelector('#subseg video');
  await M.click('.srow >> nth=0 >> .say');
  await M.waitForFunction(() => { const v = document.querySelector('video'); return v && v.currentTime > 0.9; }, null, { timeout: 10000 });
  await t('그 영상으로 장면 듣기', async () => assert(await M.evaluate(() => document.querySelector('video').currentTime > 0.9)));
  await t('영상 먼저: 오류 없음', () => assert.deepStrictEqual(m.errors, []));
  await m.ctx.close();
  // 자막을 바꿔 열기: 앞 회차의 영상이 남아 엉뚱한 장면이 나오지 않게
  const r = await open(browser, { width: 360, height: 740 }), R = r.page;
  const SRT = fs.readFileSync(FX('ja.srt')), WEBM = fs.readFileSync(VIDEO), sub = n => ({ name: n, mimeType: 'text/plain', buffer: SRT }), vid = n => ({ name: n, mimeType: 'video/webm', buffer: WEBM });
  const openSub = async n => { await pickFile(R, '#btnSubOther', sub(n)); await R.waitForFunction(x => window.__nihongo.SUB.name === x, n.replace(/\.srt$/, '')); };
  const now = () => R.evaluate(() => { const S = window.__nihongo.SUB, o = document.querySelector('#mediaOld'); return { media: S.media ? S.mediaName : '', btn: document.querySelector('#btnMedia').textContent, old: o ? o.firstChild.textContent : '', hint: !!document.querySelector('#mediaHint') }; });
  const playFirst = async () => { await R.click('.seg-row'); await R.waitForSelector('#subseg video'); await R.evaluate(() => { document.querySelector('video').currentTime = 0; }); await R.click('.srow >> nth=1 >> .say'); await R.waitForFunction(() => document.querySelector('video').currentTime > 4, null, { timeout: 10000 }); await R.click('.top .iconbtn'); await R.waitForSelector('.seg-row'); };
  await R.click('#tSubs'); await R.waitForSelector('#subs');
  await pickFile(R, '#btnSubOpen', sub('Sora no Uta 02.srt')); await R.waitForSelector('.seg-row');
  await pickFile(R, '#btnMedia', vid('[Raws] Sora no Uta - 02 (1080p) [A1B2C3D4].webm')); await R.waitForFunction(() => !!window.__nihongo.SUB.media);
  await playFirst(); await openSub('Sora no Uta 03.srt');
  await t('다음 회차 자막을 열면 앞 회차의 영상이 떨어지고, 이 자막의 영상을 열라고 알린다', async () => {
    const x = await now(); assert.strictEqual(x.media, ''); assert.strictEqual(x.btn, '영상·소리 열기'); assert(/^앞 자막과 쓰던 파일\(\[Raws\] Sora no Uta - 02 .*\)은 떼었습니다/.test(x.old), x.old); assert.strictEqual(x.hint, false); assert(await noOverflow(R));
    await R.screenshot({ path: path.join(OUT, 's13-other-sub.png') });
    await R.click('.seg-row'); await R.waitForSelector('#subseg'); assert.strictEqual((await R.$$('#subseg video')).length, 0); assert.strictEqual((await R.$$('#btnSegMedia')).length, 1); await R.click('.top .iconbtn'); await R.waitForSelector('.seg-row');
  });
  await R.click('#btnOldMedia');
  await t('‘그대로 쓰기’를 누르면 그 영상이 다시 붙어 틀어진다', async () => { const x = await now(); assert(/- 02 /.test(x.media), x.media); assert.strictEqual(x.old, ''); await playFirst(); });
  await openSub('Sora no Uta 04.srt'); await openSub('Sora no Uta 02.srt');
  await t('떼었던 영상의 자막으로 돌아오면 그 영상이 다시 붙는다', async () => { const x = await now(); assert(/- 02 /.test(x.media), x.media); assert.strictEqual(x.btn, '영상 바꾸기'); });
  await pickFile(R, '#btnMedia', vid('Sora no Uta - 03.webm')); await R.waitForFunction(() => /- 03/.test(window.__nihongo.SUB.mediaName)); await openSub('Sora no Uta 03.srt');
  await t('다음 회차 영상을 먼저 고르고 자막을 열면 그대로 이어진다', async () => { const x = await now(); assert.strictEqual(x.media, 'Sora no Uta - 03.webm'); assert.strictEqual(x.old, ''); });
  await playFirst(); await openSub('Sora no Uta 03 (수정).srt');
  await t('같은 회차의 다른 자막을 열면 틀어 본 영상도 그대로', async () => assert.strictEqual((await now()).media, 'Sora no Uta - 03.webm'));
  await pickFile(R, '#btnMedia', vid('1000012345.webm')); await R.waitForFunction(() => /^1000/.test(window.__nihongo.SUB.mediaName)); await openSub('aaa.srt'); const un1 = await now(); await playFirst(); await openSub('bbb.srt'); const un2 = await now();
  await t('이름으로 모르면: 아직 안 튼 영상은 이어지고, 틀어 본 영상은 떨어진다', () => { assert.strictEqual(un1.media, '1000012345.webm'); assert.strictEqual(un2.media, ''); assert(/1000012345/.test(un2.old), un2.old); });
  await R.evaluate(() => window.__nihongo.openSample());
  await t('예시 자막에는 영상도 되돌리기도 남지 않는다. 오류 없음', async () => { assert.deepStrictEqual(await R.evaluate(() => { const S = window.__nihongo.SUB; return [!!S.media, !!S.old, document.querySelectorAll('#mediaOld').length]; }), [false, false, 0]); assert.deepStrictEqual(r.errors, []); });
  await r.ctx.close();
  // 구간 화면에서 영상 열기(자막만 연 뒤), 못 여는 파일
  const g = await open(browser);
  const G = g.page;
  await G.click('#tSubs');
  await G.waitForSelector('#subs');
  await pickFile(G, '#btnSubOpen', FX('ja.srt'));
  await G.waitForSelector('.seg-row');
  await t('자막만 열었으면 영상을 열라는 안내(다시 열면 다시 고름)', async () => assert(/영상은 다시 골라야 합니다/.test(await G.textContent('#mediaHint'))));
  await G.click('.seg-row');
  await G.waitForSelector('#btnSegMedia');
  await G.screenshot({ path: path.join(OUT, 's11-seg-open-video.png') });
  const BROKEN = path.join(OUT, 'broken.mp4');
  fs.writeFileSync(BROKEN, 'not a video');
  await pickFile(G, '#btnSegMedia', BROKEN);
  await G.waitForSelector('#subseg .novideo .note');
  await t('못 여는 영상이면 구간 화면에서 까닭을 보이고 다시 고를 수 있다', async () => { assert(/재생할 수 없습니다/.test(await G.textContent('#subseg .novideo .note'))); assert(await G.$('#btnSegMedia')); });
  await pickFile(G, '#btnSegMedia', VIDEO);
  await G.waitForSelector('#subseg video');
  const gs = await G.evaluate(() => ({ rows: document.querySelectorAll('.srow').length, btn: !!document.querySelector('#btnSegMedia'), title: document.querySelector('.top h1').textContent }));
  await t('구간 화면에서 바로 영상 열기(같은 구간에 그대로)', () => { assert.strictEqual(gs.rows, 6); assert.strictEqual(gs.btn, false); assert.strictEqual(gs.title, '1–6줄'); });
  await t('구간 화면 영상 열기: 오류 없음', () => assert.deepStrictEqual(g.errors, []));
  await g.ctx.close();

  // 8. 320px
  const n = await open(browser, { width: 320, height: 640 });
  const over = [];
  await n.page.click('#tSubs'); await n.page.waitForSelector('#subs'); if (!(await noOverflow(n.page))) over.push('subs-empty');
  await n.page.screenshot({ path: path.join(OUT, 's12-320-empty.png'), fullPage: true });
  await n.page.click('#btnDict'); await n.page.waitForFunction(() => window.__nihongo.KURO.st === 'ready', null, { timeout: 60000 });
  await pickFile(n.page, '#btnSubOpen', FX('ja.srt'));
  await n.page.waitForSelector('.seg-row'); if (!(await noOverflow(n.page))) over.push('subs');
  await pickFile(n.page, '#btnMedia', VIDEO); await n.page.waitForFunction(() => !!window.__nihongo.SUB.media);
  await n.page.click('.seg-row'); await n.page.waitForSelector('#subseg'); if (!(await noOverflow(n.page))) over.push('subseg');
  await n.page.click('#btnSubStudy'); await n.page.waitForSelector('#session'); if (!(await noOverflow(n.page))) over.push('sub');
  await answerSub(n.page, true); if (!(await noOverflow(n.page))) over.push('sub-ans');
  await n.page.screenshot({ path: path.join(OUT, 's09-320-sub.png'), fullPage: true });
  await t('320px 넘침 없음(자막 화면·미리 보기·한 줄씩)', () => assert.deepStrictEqual(over, []));
  await t('320px: 오류 없음', () => assert.deepStrictEqual(n.errors, []));
  await n.ctx.close();

  // 9. 웹 판: 사전을 서비스 워커가 보관 → 인터넷 끊고 다시 열어도 사전이 열림
  const w = await open(browser, { url: BASE });
  await w.page.evaluate(() => navigator.serviceWorker.ready);
  await w.page.reload();
  await w.page.waitForSelector('#home');
  await w.page.click('#tSubs');
  await w.page.click('#btnDict');
  await w.page.waitForFunction(() => window.__nihongo.KURO.st === 'ready', null, { timeout: 60000 });
  const cached = await w.page.evaluate(async () => { const c = await caches.open('nihongo-dict-kuromoji-0.1.2'); return (await c.keys()).length; });
  await w.ctx.setOffline(true);
  await w.page.reload();
  await w.page.waitForSelector('#home');
  await w.page.click('#tSubs');
  await w.page.waitForFunction(() => window.__nihongo.KURO.st === 'ready' || window.__nihongo.KURO.st === 'error', null, { timeout: 60000 });
  const off = await w.page.evaluate(() => window.__nihongo.KURO.st);
  await t('웹 판: 사전 파일 보관(13개) → 인터넷 없이 사전 열림', () => { assert(cached >= 13, String(cached)); assert.strictEqual(off, 'ready'); });
  await t('웹 판: 오류 없음', () => assert.deepStrictEqual(w.errors, []));
  await w.ctx.close();

  await browser.close();
  console.log(fails ? `e2e-subs: ${fails}개 실패` : 'e2e-subs: 모두 통과');
  process.exit(fails ? 1 : 0);
})();
