// 바둑 배움터 화면 시험(Playwright, 파일 판·웹 판): node test/e2e.js
//  · 첫 화면 → 새 대국(9줄 초급) → 두기 → AI 응수, 둔 자리에 또 두기(알림), 무르기, 힌트(A·B·C), 형세
//  · 둘이 두기: 쉼·쉼 → 계가(죽은 돌 찾기) → 확정 → 결과 → AI 복기(그래프·분석 끝)
//  · 기권, 지난 대국 목록, 13줄 두 번 눌러 두기(손가락), 배우기(따내기·둘 수 없는 곳·두 집), 문제(틀림 → 응수·다시·정답·축 끝까지)
//  · 320px 넘침 없음, 어두운 화면, 웹 판(서비스 워커 → 인터넷 끊고 다시 열기)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `바둑배움터_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'baduk');
const BASE = 'https://jwlee1209-pixel.github.io/apps/baduk/';
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };

async function open(browser, { width = 390, height = 844, dark = false, touch = false, url = FILE } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', hasTouch: touch, isMobile: touch, locale: 'ko-KR' });
  if (url.startsWith('https:')) {
    await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/baduk\/.*/, r => {
      const f = new URL(r.request().url()).pathname.replace('/apps/baduk/', '') || 'index.html';
      const fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
      r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const B = p => p.evaluate(() => { const b = window.__baduk; return { moves: b.store.cur ? b.store.cur.moves.length : -1, result: b.store.cur && b.store.cur.result }; });
// 교차점 누르기(x, y 는 0부터 왼쪽·위)
async function tap(page, x, y, sel = '.board') {
  const box = await page.locator(sel).first().boundingBox();
  const n = await page.evaluate(s => { const v = document.querySelector(s).viewBox.baseVal; return v.width; }, sel);
  const lines = await page.evaluate(s => document.querySelectorAll(s + ' line').length, sel);
  const N = lines / 2, M = (n - (N - 1) * 40 - 26), k = box.width / n;
  await page.mouse.click(box.x + (M + x * 40) * k, box.y + (M + y * 40) * k);
}
async function tapName(page, name, sel = '.board') {
  const [x, y] = await page.evaluate(([nm, s]) => { const N = document.querySelectorAll(s + ' line').length / 2; const P = new window.__baduk.Pos(N); return P.xy(window.__baduk.nameToPt(P, nm)); }, [name, sel]);
  await tap(page, x, y, sel);
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

(async () => {
  const browser = await chromium.launch();
  // 1. 대국
  const a = await open(browser);
  const home = await a.page.evaluate(() => [document.querySelector('.home-hero h1').textContent, document.querySelectorAll('.tile').length]);
  t('첫 화면: 바둑 배움터, 칸 넷', () => assert.deepStrictEqual(home, ['바둑 배움터', 4]));
  await a.page.screenshot({ path: path.join(OUT, '1-home.png') });
  await a.page.click('.tile--main');
  await a.page.waitForSelector('#startGame');
  await a.page.screenshot({ path: path.join(OUT, '2-new.png') });
  await a.page.click('#startGame');
  await a.page.waitForSelector('#game');
  await tap(a.page, 4, 4);
  await a.page.waitForFunction(() => window.__baduk.store.cur.moves.length === 2 && !window.__baduk.GS.thinking, null, { timeout: 15000 });
  const g1 = await a.page.evaluate(() => ({ msg: document.querySelector('#gMsg').textContent, stones: document.querySelectorAll('.board g g circle').length, wr: !document.querySelector('#gWr').hidden }));
  t('두면 AI 가 응수(알림 줄에 AI 수), 승률 막대', () => { assert(/^AI: [A-J]\d/.test(g1.msg), g1.msg); assert.strictEqual(g1.wr, true); });
  await tap(a.page, 4, 4);
  await a.page.waitForTimeout(200);
  const toast1 = await a.page.textContent('.toast');
  t('돌이 있는 곳에 두면 알림', () => assert.strictEqual(toast1, '이미 돌이 있습니다.'));
  await a.page.screenshot({ path: path.join(OUT, '3-game.png') });
  await a.page.click('#gUndo');
  await a.page.waitForTimeout(150);
  t('무르기: AI 수와 내 수를 함께', async () => {});
  const u1 = await B(a.page);
  t('무르기 뒤 0수', () => assert.strictEqual(u1.moves, 0));
  await tap(a.page, 2, 2);
  await a.page.waitForFunction(() => window.__baduk.store.cur.moves.length === 2 && !window.__baduk.GS.thinking, null, { timeout: 15000 });
  await a.page.click('#gHint');
  await a.page.waitForFunction(() => window.__baduk.GS.hint, null, { timeout: 15000 });
  const h1 = await a.page.evaluate(() => ({ msg: document.querySelector('#gMsg').textContent, n: window.__baduk.GS.hint.top.length, pressed: document.querySelector('#gHint').getAttribute('aria-pressed') }));
  t('힌트: 추천 수 셋(A·B·C)과 승률', () => { assert.strictEqual(h1.n, 3); assert(/^추천 수 A [A-J]\d+ \d+% · B/.test(h1.msg), h1.msg); assert.strictEqual(h1.pressed, 'true'); });
  await a.page.screenshot({ path: path.join(OUT, '4-hint.png') });
  await a.page.click('#gEst');
  await a.page.waitForFunction(() => window.__baduk.GS.est, null, { timeout: 15000 });
  const e1 = await a.page.textContent('#gMsg');
  t('형세: 집 짐작', () => assert(/^형세: (흑|백) 약 \d+집 우세|^형세: 비슷합니다/.test(e1), e1));
  await a.page.screenshot({ path: path.join(OUT, '5-estimate.png') });
  // 기권
  await a.page.click('#gMore');
  await a.page.click('text=기권하기');
  await a.page.click('.sheet .btn--primary');
  await a.page.waitForTimeout(200);
  const r1 = await B(a.page);
  t('기권: 백 불계승', () => assert.deepStrictEqual([r1.result.by, r1.result.winner], ['resign', 2]));
  // 둘이 두기: 쉼·쉼 → 계가
  await a.page.click('#gActs button:nth-child(2)');      // 새 대국
  await a.page.click('.seg[aria-label="AI 수준"] button[data-v="0"]');
  await a.page.click('#startGame');
  await a.page.waitForSelector('#game');
  // 흑은 D줄, 백은 F줄을 위에서부터 차례로(가운데 E줄은 공배) → 흑 집 27, 백 집 27
  for (let y = 0; y < 9; y++) { await tap(a.page, 3, y); await tap(a.page, 5, y); }
  await a.page.click('#gPass'); await a.page.click('#gPass');
  await a.page.waitForSelector('#gScore', { timeout: 15000 });
  await a.page.waitForFunction(() => !document.querySelector('#gMsg .spin'), null, { timeout: 15000 });
  await a.page.screenshot({ path: path.join(OUT, '6-score.png') });
  const sc = await a.page.evaluate(() => [document.querySelector('#gScore h3').textContent, [...document.querySelectorAll('#gScore td.num')].map(x => x.textContent)]);
  t('둘 다 쉬면 계가 칸: 흑 집 27·백 집 27·덤 → 백 6.5집 승', () => { assert.strictEqual(sc[0], '지금 세면 백 6.5집 승'); assert.deepStrictEqual(sc[1].slice(0, 5), ['27', '0', '27', '0', '6.5']); });
  await a.page.click('#gConfirmScore');
  await a.page.waitForTimeout(150);
  const r2 = await B(a.page);
  t('계가 확정: 결과 저장', () => assert.strictEqual(r2.result.by, 'count'));
  await a.page.click('text=AI 복기');
  await a.page.waitForSelector('#review');
  await a.page.waitForFunction(() => { const g = window.__baduk.RV.g; return g.review && g.review.complete; }, null, { timeout: 30000 });
  await a.page.click('#rvNext');
  const rv = await a.page.evaluate(() => [document.querySelector('#rvNote').textContent, document.querySelectorAll('#rvGraph polyline').length]);
  t('복기: 수마다 승률·그래프', () => { assert(/^1수 흑 D9 — 흑 승률 \d+% → \d+%/.test(rv[0]), rv[0]); assert.strictEqual(rv[1], 2); });
  await a.page.screenshot({ path: path.join(OUT, '7-review.png') });
  await a.page.click('#review .top .iconbtn');
  await a.page.evaluate(() => window.__baduk.go('records'));
  const recs = await a.page.evaluate(() => document.querySelectorAll('#records .item').length);
  t('지난 대국: 두 판', () => assert.strictEqual(recs, 2));
  t('대국 오류 없음', () => assert.deepStrictEqual(a.errors, []));
  await a.ctx.close();

  // 2. 13줄 두 번 눌러 두기(손가락)
  const m = await open(browser, { touch: true });
  await m.page.evaluate(() => { window.__baduk.store.settings.level = 0; window.__baduk.startGame({ size: 13, color: 'B', level: 0, handicap: 0 }); });
  await m.page.waitForSelector('#game');
  await tap(m.page, 3, 3);
  const c1 = await m.page.evaluate(() => [window.__baduk.store.cur.moves.length, !document.querySelector('#gConfirm').hidden]);
  await m.page.click('#gPlace');
  const c2 = await B(m.page);
  t('13줄 손가락: 처음 누르면 미리 보기, ‘여기에 두기’로 놓임', () => { assert.deepStrictEqual(c1, [0, true]); assert.strictEqual(c2.moves, 1); });
  t('13줄 오류 없음', () => assert.deepStrictEqual(m.errors, []));
  await m.ctx.close();

  // 3. 배우기·문제
  const l = await open(browser);
  await l.page.evaluate(() => window.__baduk.openLesson(2));         // 따내기
  await tapName(l.page, 'E4');
  const lf = await l.page.evaluate(() => [document.querySelector('#lsFb').textContent, document.querySelector('#lsNext').disabled]);
  t('배우기 따내기: 틀린 곳은 다시', () => assert.strictEqual(lf[1], true));
  await l.page.waitForTimeout(800);
  await tapName(l.page, 'D3');
  const lf2 = await l.page.evaluate(() => [document.querySelector('#lsFb').className, document.querySelector('#lsNext').disabled]);
  t('배우기 따내기: 맞으면 다음', () => { assert(/feedback--ok/.test(lf2[0])); assert.strictEqual(lf2[1], false); });
  await l.page.screenshot({ path: path.join(OUT, '8-lesson.png') });
  await l.page.evaluate(() => window.__baduk.openLesson(5));         // 둘 수 없는 곳
  await tapName(l.page, 'A7');
  t('둘 수 없는 곳 누르기', async () => {});
  const il = await l.page.evaluate(() => document.querySelector('#lsFb').textContent);
  t('자충수 자리를 누르면 맞음', () => assert(/A7 에 흑을 놓으면/.test(il), il));
  await l.page.evaluate(() => window.__baduk.openLesson(8, 1));      // 두 집 살리기
  await tapName(l.page, 'B7');
  await l.page.waitForTimeout(100);
  const lv = await l.page.evaluate(() => document.querySelector('#lsFb').textContent);
  t('두 집 살리기(수읽기)', () => assert(/가운데에 두면/.test(lv), lv));
  // 문제: 틀림 → 다시 → 정답
  await l.page.evaluate(() => window.__baduk.openProblem(0));
  await tapName(l.page, 'A1');
  await l.page.waitForTimeout(600);
  const p1 = await l.page.evaluate(() => document.querySelector('#pbFb').textContent);
  t('문제: 틀리면 상대가 막음', () => assert(/^틀렸습니다/.test(p1), p1));
  await l.page.screenshot({ path: path.join(OUT, '9-problem-wrong.png') });
  await l.page.click('#pbRetry');
  await tapName(l.page, 'E3');
  await l.page.waitForTimeout(600);
  const p2 = await l.page.evaluate(() => [document.querySelector('#pbFb').textContent, window.__baduk.store.probs.p1]);
  t('문제: 정답 → 맞힘 저장', () => { assert(/^정답입니다/.test(p2[0]), p2[0]); assert.strictEqual(p2[1], 'solved'); });
  // 축: 끝까지
  await l.page.evaluate(() => window.__baduk.openProblem(6));
  for (let i = 0; i < 14; i++) {
    const st = await l.page.evaluate(() => window.__baduk.PS.sess.state);
    if (st !== 'play') break;
    const mv = await l.page.evaluate(() => { const b = window.__baduk, s = b.PS.sess; return b.ptName(s.pos, b.probWins(s.pos, s.spec, s.used).best); });
    await tapName(l.page, mv);
    await l.page.waitForTimeout(500);
  }
  const lad = await l.page.evaluate(() => [window.__baduk.PS.sess.state, document.querySelector('#pbFb').textContent]);
  t('축: 끝까지 몰아 잡음', () => { assert.strictEqual(lad[0], 'win'); assert(/^정답입니다/.test(lad[1]), lad[1]); });
  await l.page.screenshot({ path: path.join(OUT, '10-ladder.png') });
  await l.page.evaluate(() => window.__baduk.openProblem(12));       // 일렬 세 집 잡기
  await l.page.click('#pbAns');
  const ans = await l.page.textContent('#pbFb');
  t('정답 보기: B7', () => assert(/정답: B7/.test(ans), ans));
  await tapName(l.page, 'B7');
  await l.page.waitForTimeout(600);
  const kill = await l.page.textContent('#pbFb');
  t('사활 잡기: 급소', () => assert(/^정답입니다! 이제 백은 두 집을 낼 수 없습니다/.test(kill), kill));
  t('배우기·문제 오류 없음', () => assert.deepStrictEqual(l.errors, []));
  await l.ctx.close();

  // 4. 320px · 어두운 화면
  const n = await open(browser, { width: 320, height: 640, dark: true });
  const o1 = await noOverflow(n.page);
  await n.page.screenshot({ path: path.join(OUT, '11-home-320-dark.png') });
  await n.page.evaluate(() => window.__baduk.startGame({ size: 19, color: 'B', level: 0, handicap: 4 }));
  await n.page.waitForSelector('#game');
  const o2 = await noOverflow(n.page);
  const hc = await n.page.evaluate(() => [window.__baduk.store.cur.setup.length, window.__baduk.store.cur.komi, window.__baduk.gPos(window.__baduk.store.cur).toPlay]);
  await n.page.screenshot({ path: path.join(OUT, '12-19x19-320-dark.png') });
  await n.page.evaluate(() => window.__baduk.openProblem(7));
  const o3 = await noOverflow(n.page);
  await n.page.evaluate(() => window.__baduk.go('lessons'));
  const o4 = await noOverflow(n.page);
  t('320px: 넘침 없음(첫 화면·19줄 대국·문제·배우기)', () => assert.deepStrictEqual([o1, o2, o3, o4], [true, true, true, true]));
  t('19줄 4점 접바둑: 흑 4점, 덤 0.5, 백 먼저', () => assert.deepStrictEqual(hc, [4, 0.5, 2]));
  t('320px 오류 없음', () => assert.deepStrictEqual(n.errors, []));
  await n.ctx.close();

  // 5. 웹 판: 서비스 워커 → 인터넷 끊고 다시 열기
  const w = await open(browser, { url: BASE });
  await w.page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || false, null, { timeout: 10000 }).catch(() => {});
  await w.page.reload();
  await w.page.waitForSelector('#home');
  const ctl = await w.page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
  await w.ctx.setOffline(true);
  await w.page.reload();
  const off = await w.page.waitForSelector('#home', { timeout: 8000 }).then(() => true).catch(() => false);
  t('웹 판: 서비스 워커가 맡고, 인터넷이 끊겨도 열림', () => assert.deepStrictEqual([ctl, off], [true, true]));
  const man = await w.page.evaluate(() => document.querySelector('link[rel="manifest"]') && document.querySelector('link[rel="manifest"]').getAttribute('href'));
  t('웹 판: manifest', () => assert.strictEqual(man, 'manifest.json'));
  t('웹 판 오류 없음', () => assert.deepStrictEqual(w.errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)), []));
  await w.ctx.close();

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
