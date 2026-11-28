// AR 로 재기 시험: 가짜 WebXR(test/xr-mock.js)로 휴대폰 자세를 정해 놓고 실제 화면 단추로 잰다.
//  · 바닥 1.4 m 아래, 가까운 앞발굽 발끝 앞 바닥 F = (0, −1.4, −2.4), 기갑은 몸 중심선(12 cm 더 먼 곳) 위 158.4 cm
//  · 휴대폰 높이·각도를 바꿔 세 번 재고, 누르는 순간의 흔들림·바닥 기준점(anchor) 보정·위치 놓침·닫기·바닥 다시·
//    dom-overlay 없는 브라우저·AR 못 쓰는 휴대폰(안드로이드·아이폰)까지.   node test/e2e-ar.js
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('assert');
const { serve } = require('./lib');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const MOCK = fs.readFileSync(path.join(__dirname, 'xr-mock.js'), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓', m); };
const FLOOR = -1.4, F = [0, FLOOR, -2.4], W = [0.08, FLOOR + 1.584, -2.52];

(async () => {
  const srv = await serve(path.join(__dirname, '..', 'dist', 'web'), '/apps/');
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(MOCK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(srv.url + '/apps/chego/');
  await page.waitForFunction(() => window.__chego && document.querySelector('#wAr').classList.contains('primary'));
  ok(true, 'AR 가능: AR로 재기가 첫 단추');
  const xr = (fn, ...a) => page.evaluate(([f, a]) => new Function('M', 'a', f)(window.__xr, a), [fn, a]);
  const aim = (pos, target) => xr('M.aim(a[0], a[1])', pos, target);
  const val = async () => parseFloat(await page.textContent('#arVal'));
  const wait = ms => page.waitForTimeout(ms);

  // ① 바닥 찾기 → 앞발굽 앞 바닥 찍기
  await aim([0, 0, 0.2], F);
  await page.click('#wAr');
  await page.waitForFunction(() => !document.querySelector('#arOverlay').hidden && /흰 동그라미/.test(document.querySelector('#arStep').textContent));
  const opts = await xr('return M.lastOpts');
  ok(opts.requiredFeatures.includes('hit-test') && opts.optionalFeatures.includes('dom-overlay') && opts.optionalFeatures.includes('anchors'), 'AR 세션: hit-test 필수, dom-overlay·anchors 선택');
  ok(await page.evaluate(() => document.querySelector('#arCross').classList.contains('floor')), '바닥 단계: 가운데 점만');
  await wait(300);
  await page.screenshot({ path: path.join(OUT, 'ar-1-floor.png') });
  await page.click('#arShot');
  await page.waitForFunction(() => /기갑 꼭대기/.test(document.querySelector('#arStep').textContent));
  let st = await page.evaluate(() => { const s = window.__chego.AR.state; return { F: s.F, Fc: s.Fc }; });
  ok(Math.hypot(st.F[0] - F[0], st.F[1] - F[1], st.F[2] - F[2]) < 1e-3, '바닥 점 = 화면 가운데 시선이 닿은 바닥(가운데 어긋난 투영도 맞춤)');
  ok(Math.abs(st.Fc[2] - (F[2] - 0.12)) < 0.01 && Math.abs(st.Fc[0] - F[0]) < 0.01, '세로 막대는 휴대폰에서 12 cm 먼 몸 중심선 위');

  // ② 기갑 높이에서 수평으로
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  await wait(900);
  let v = await val();
  ok(Math.abs(v - 158.4) <= 0.1, `기갑 높이·수평: ${v} cm`);
  ok(/기울기 수평/.test(await page.textContent('#arTilt')) && (await page.getAttribute('#arTilt', 'class')).includes('ok'), '기울기 칩: 수평(초록)');
  ok(/휴대폰 높이 1\.58 m/.test(await page.textContent('#arCamH')), '휴대폰 높이 칩');
  ok(/거리 2\.6 m/.test(await page.textContent('#arDist')), '거리 칩');
  await page.screenshot({ path: path.join(OUT, 'ar-2-aim.png') });
  // 누르는 순간 휴대폰이 흔들려도(마지막 0.08초) 그 앞 0.6초의 중앙값을 쓴다
  await aim([0.3, FLOOR + 1.58, 0.1], [W[0], W[1] + 0.3, W[2]]);
  await wait(40);
  await page.click('#arShot');
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  let samples = await page.evaluate(() => window.__chego.AR.state.samples.slice());
  ok(samples.length === 1 && Math.abs(samples[0] - 158.4) <= 0.1, `누를 때 흔들림은 빼고 잼: ${samples[0]}`);

  // 휴대폰이 낮아 올려 볼 때·높아 내려 볼 때도 몸 중심선에서 읽으면 같은 값
  await aim([-0.25, FLOOR + 1.15, 0.35], W);
  await wait(800);
  v = await val();
  // 기갑이 바닥 점에서 옆으로 8 cm 떨어져 있어, 비스듬히 올려 보면 0.1~0.2 cm 차이가 난다(앱 계산은 맞음)
  ok(Math.abs(v - 158.4) <= 0.3, `휴대폰이 낮음(1.15 m): ${v} cm`);
  const tilt = await page.textContent('#arTilt');
  ok(/위로 \d+°/.test(tilt) && !(await page.getAttribute('#arTilt', 'class')).includes('ok'), '기울기 칩: ' + tilt);
  await page.click('#arShot');
  await aim([0.6, FLOOR + 1.85, -0.3], W);
  await wait(800);
  await page.click('#arShot');
  samples = await page.evaluate(() => window.__chego.AR.state.samples.slice());
  ok(samples.length === 3 && samples.every(x => Math.abs(x - 158.4) <= 0.3), '세 번: ' + samples.join(', '));
  ok(/다 잼|평균입니다/.test(await page.textContent('#arStep')), '정한 횟수를 채우면 안내');
  ok(/평균 158\.[2-4]/.test(await page.textContent('#arSamples')) && /평균 158\.[2-4] cm 저장/.test(await page.textContent('#arSave')), '평균과 저장 단추: ' + (await page.textContent('#arSave')));
  await page.screenshot({ path: path.join(OUT, 'ar-3-done.png') });

  // 바닥 기준점(anchor)이 2 cm 올라가 보정되면 체고도 2 cm 줄어든다(지도가 다듬어질 때 따라감)
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  await xr('M.drift = [0, 0.02, 0]');
  await wait(300);
  v = await val();
  ok(Math.abs(v - 156.4) <= 0.15, `바닥 기준점을 따라감: ${v}`);
  await xr('M.drift = [0, 0, 0]');
  // 위치를 놓치면 찍기 막음
  await xr('M.emulated = true');
  await wait(250);
  ok(/위치를 놓쳤습니다/.test(await page.textContent('#arStep')) && await page.isDisabled('#arShot'), '위치를 놓치면 안내·찍기 막음');
  await xr('M.emulated = false');
  await wait(250);
  ok(!(await page.isDisabled('#arShot')), '다시 잡히면 찍기 가능');
  ok((await xr('return M.glErrors.length')) === 0, 'WebGL 오류 없음');

  // 저장
  await page.click('#arSave');
  await page.waitForSelector('#dlgSave[open]');
  ok(await page.isHidden('#arOverlay'), '저장하면 AR 화면 닫힘');
  const avg = Math.round(samples.reduce((a, b) => a + b, 0) / 3 * 10) / 10;
  ok((await page.textContent('#svVal')).trim() === avg.toFixed(1) && new RegExp(`3번 잰 평균: ${samples.map(x => x.toFixed(1)).join(', ')} \\(차이 0\\.\\d cm\\)`).test(await page.textContent('#svSamples')), '저장 창: 평균·각 값 ' + (await page.textContent('#svSamples')));
  ok((await page.textContent('#svMethod')).trim() === 'AR', '저장 창: AR');
  await page.fill('#svName', '다온');
  await page.click('#svOk');
  await page.waitForFunction(() => !document.querySelector('#sHorse').hidden && document.querySelector('#hName').textContent === '다온');
  ok((await page.textContent('#hLatest')).trim() === avg.toFixed(1) && /3번 잼/.test(await page.textContent('#hRecs')), `말 화면: ${avg} cm, 3번 잼`);

  // 말 화면에서 다시 재고 ‘닫기’ → 저장할지 묻고 ‘버리기’
  await aim([0, 0, 0.2], F);
  await page.click('#hAr');
  await page.waitForFunction(() => /흰 동그라미/.test(document.querySelector('#arStep').textContent));
  await page.click('#arShot');
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  await wait(700);
  await page.click('#arShot');
  // 바닥 다시: 잰 값도 지움
  await page.click('#arRedo');
  st = await page.evaluate(() => { const s = window.__chego.AR.state; return { F: s.F, n: s.samples.length }; });
  ok(st.F === null && st.n === 0 && /흰 동그라미|바닥을 찾는/.test(await page.textContent('#arStep')), '바닥 다시: 바닥 점·잰 값 지움');
  await aim([0, 0, 0.2], F);
  await wait(200);
  await page.click('#arShot');
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  await wait(700);
  await page.click('#arShot');
  await page.click('#arClose');
  await page.waitForSelector('#dlgAsk[open]');
  ok(/158\.4 cm를 저장할까요/.test(await page.textContent('#askMsg')), '닫기: 잰 값을 저장할지 물음');
  await page.click('#askBtns button:has-text("버리기")');
  await wait(300);
  ok((await page.evaluate(async () => (await window.__chego.DB.records()).length)) === 1, '버리기: 저장 안 함');

  // dom-overlay 없는 브라우저: 화면 누르기(select)로 찍고, 횟수를 채우면 저장 창
  await xr('M.domOverlay = false');
  await aim([0, 0, 0.2], F);
  await page.click('#hAr');
  await page.waitForFunction(() => window.__chego.AR.state && window.__chego.AR.state.hit);
  await xr('M.session.select()');
  await aim([0.3, FLOOR + 1.58, 0.1], W);
  for (let i = 0; i < 3; i++) { await wait(700); await xr('M.session && M.session.select()'); }
  await page.waitForSelector('#dlgSave[open]');
  ok((await page.textContent('#svVal')).trim() === '158.4' && (await page.inputValue('#svName')) === '다온', '조작판 없이도: 세 번 누르면 저장 창(마명은 말 화면에서 이어받음)');
  await page.click('#svCancel');
  await xr('M.domOverlay = true');

  // 여는 동안: 조작판 대신 ‘여는 중’ 안내, 두 번 눌러도 요청은 한 번(실제 크롬은 두 번째 요청을 InvalidStateError 로 거절)
  await xr('M.requestDelay = 900');
  await aim([0, 0, 0.2], F);
  const before = await xr('return M.requestCount');
  await page.click('#hAr');
  ok(await page.isVisible('.ar-wait') && /AR을 여는 중입니다/.test(await page.textContent('#arWaitMsg')), '여는 동안: ‘여는 중’ 안내(권한 창 허용)');
  await page.evaluate(() => document.querySelector('#hAr').click());
  ok((await xr('return M.requestCount')) === before + 1 && /AR을 여는 중입니다/.test(await page.textContent('#toast')), '여는 중에 또 눌러도 요청은 한 번');
  await page.waitForFunction(() => /흰 동그라미|바닥을 찾는/.test(document.querySelector('#arStep').textContent) && !document.querySelector('#arOverlay').classList.contains('starting'));
  ok(await page.isHidden('.ar-wait'), '열리면 ‘여는 중’ 안내가 사라지고 조작판');
  await page.click('#arClose');
  await page.waitForFunction(() => document.querySelector('#arOverlay').hidden);
  await xr('M.requestDelay = 0');
  // 권한을 거절하면 허용 방법 안내
  await xr("M.failRequest = true; M.failName = 'NotAllowedError'");
  await page.click('#hAr');
  await page.waitForFunction(() => /허용해야/.test(document.querySelector('#toast').textContent));
  ok(true, '권한 거절: 허용 방법 안내');
  await xr("M.failName = 'NotSupportedError'");
  // 세션을 못 열면 알림
  await xr('M.failRequest = true');
  await page.click('#hAr');
  await page.waitForFunction(() => /Google Play 서비스 AR/.test(document.querySelector('#toast').textContent));
  ok(await page.isHidden('#arOverlay'), 'AR 시작 실패: 알림, 조작판 숨김');
  ok(errors.length === 0, '오류 없음' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();

  // 삼성 인터넷: AR 은 된다고 답하지만 멈추는 일이 많아 크롬을 권한다(크롬으로 열기 = intent 주소)
  {
    const SAMSUNG_UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36';
    const c3 = await browser.newContext({ ...devices['Pixel 7'], userAgent: SAMSUNG_UA });
    await c3.addInitScript(MOCK);
    const p3 = await c3.newPage();
    const errs3 = [];
    p3.on('pageerror', e => errs3.push(e.message));
    await p3.goto(srv.url + '/apps/chego/');
    await p3.waitForFunction(() => document.querySelector('#wAr').classList.contains('warn'));
    ok(/크롬을 권합니다/.test(await p3.textContent('#wArD')) && !(await p3.getAttribute('#wAr', 'class')).includes('primary'), '삼성 인터넷: AR 단추에 ‘크롬을 권합니다’(강조 안 함)');
    await p3.screenshot({ path: path.join(OUT, 'home-samsung.png') });
    const x3 = (fn) => p3.evaluate(f => new Function('M', f)(window.__xr), fn);
    await p3.click('#wAr');
    await p3.waitForSelector('#dlgAsk[open]');
    ok(/삼성 인터넷에서는 AR 화면이 멈추거나/.test(await p3.textContent('#askMsg')), '누르면 크롬으로 열지 묻기');
    await p3.click('#askBtns button:has-text("크롬으로 열기")');
    await p3.waitForTimeout(300);
    const ext = await p3.evaluate(() => window.__lastExternal || '');
    ok(ext.startsWith('intent://') && ext.includes('/apps/chego/#Intent;scheme=https;package=com.android.chrome;') && ext.includes('S.browser_fallback_url='), '크롬으로 열기: ' + ext.slice(0, 90) + '…');
    // ‘여기서 해 보기’ → 브라우저가 멈춤(요청이 끝나지 않음) → 8초 뒤 크롬 권함, 닫기, 다시 눌러도 두 번째 요청 없음
    await x3('M.requestHang = true');
    await p3.click('#wAr');
    await p3.waitForSelector('#dlgAsk[open]');
    await p3.click('#askBtns button:has-text("여기서 해 보기")');
    await p3.waitForFunction(() => document.querySelector('#arOverlay').classList.contains('starting'));
    await p3.waitForFunction(() => /크롬에서 여세요/.test(document.querySelector('#arWaitMsg').textContent), null, { timeout: 12000 });
    ok(await p3.isVisible('#arWaitChrome'), '멈추면 8초 뒤: ‘크롬으로 열기’ 단추');
    await p3.screenshot({ path: path.join(OUT, 'ar-wait-samsung.png') });
    await p3.click('#arWaitClose');
    ok(await p3.isHidden('#arOverlay'), '닫기: 안내 닫힘');
    const rc = await x3('return M.requestCount');
    await p3.click('#wAr');
    await p3.waitForFunction(() => /멈춘 것 같으면 크롬으로/.test(document.querySelector('#toast').textContent));
    ok((await x3('return M.requestCount')) === rc, '아직 여는 중이면 다시 요청하지 않음(“already an active XRSession” 막음)');
    await x3('M.release()');
    await p3.waitForTimeout(300);
    ok((await x3('return !M.session')) && await p3.isHidden('#arOverlay'), '늦게 열린 세션은 바로 닫음');
    ok(errs3.length === 0, '삼성 인터넷: 오류 없음' + (errs3.length ? ': ' + errs3.join(' | ') : ''));
    await c3.close();
  }

  // AR 못 쓰는 안드로이드·아이폰: 사진으로 재기가 먼저, 까닭 안내
  for (const [dev, re] of [['Pixel 7', /이 휴대폰에서는 쓸 수 없습니다/], ['iPhone 14', /아이폰에서는 쓸 수 없습니다/]]) {
    const c2 = await browser.newContext({ ...devices[dev] });
    await c2.addInitScript(MOCK + (dev === 'Pixel 7' ? ';window.__xr.unsupported = true;' : ';window.__xr.noXr = true;'));
    const p2 = await c2.newPage();
    await p2.goto(srv.url + '/apps/chego/');
    await p2.waitForFunction(() => document.querySelector('#wPhoto').classList.contains('primary'));
    ok(re.test(await p2.textContent('#wArD')), `${dev}: AR 단추에 까닭 ‘${(await p2.textContent('#wArD')).trim()}’`);
    const order = await p2.evaluate(() => getComputedStyle(document.querySelector('#wPhoto')).order);
    ok(order === '-1', `${dev}: 사진으로 재기가 맨 위`);
    await p2.click('#wAr');
    await p2.waitForFunction(() => document.querySelector('#toast').classList.contains('on'));
    ok(/사진으로/.test(await p2.textContent('#toast')), `${dev}: 누르면 자세한 안내`);
    if (dev === 'iPhone 14') await p2.screenshot({ path: path.join(OUT, 'home-iphone.png') });
    await c2.close();
  }
  await browser.close();
  srv.close();
  console.log(`e2e-ar: ${n}개 확인 통과`);
})().catch(e => { console.error(e); process.exit(1); });
