// 나란히 일본어 화면 시험(Playwright, 파일 판·웹 판): node test/e2e.js
//  · 첫 화면(나란히 문장·칸 일곱) → 오늘의 학습 끝까지(문법·새 낱말·확인·조사·가나) → 기록(단원·복습 상자·이어서 공부)
//  · 틀리면 끝에서 한 번 더, 숫자 키로 고르기, 중간에 그만두고 이어서 하기
//  · 단어장(찾기·풀이·활용표), 조사(に 공부·연습), 활용 연습, 문장 만들기 연습(헷갈리는 카드), 가나 표·문제
//  · 설정(한글 발음 끄기·어두운 화면), 기록 옮기기(내보내기 → 지우기 → 가져오기)
//  · 320px 넘침 없음, 어두운 화면, 웹 판(서비스 워커 → 인터넷 끊고 다시 열기)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `나란히일본어_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'nihongo');
const BASE = 'https://jwlee1209-pixel.github.io/apps/nihongo/';
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };

async function open(browser, { width = 390, height = 844, dark = false, url = FILE, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', hasTouch: touch, isMobile: touch, locale: 'ko-KR' });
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
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const stepOf = page => page.evaluate(() => { const s = window.__nihongo.SS.ses; return s ? { ...s.steps[s.i], i: s.i, len: s.steps.length } : null; });
// 지금 단계의 정답(또는 오답)을 고른다
async function answer(page, right = true) {
  const st = await stepOf(page);
  if (st.t === 'q') {
    if (right) await page.click(`.choice[data-k="${st.id}"]`);
    else await page.click(`.choice:not([data-k="${st.id}"]) >> nth=0`);
  } else if (st.t === 'part') {
    const ans = await page.evaluate(() => {
      const N = window.__nihongo, s = N.SS.ses, step = s.steps[s.i], S = step.s != null ? N.SENTS[step.s] : N.parseSent(step.src);
      const idx = [...document.querySelectorAll('#session .nr-c')].findIndex(c => c.querySelector('.p--blank'));
      return S.chunks[idx].jp;
    });
    if (right) await page.click(`.choice[data-k="${ans}"]`);
    else await page.click(`.choice:not([data-k="${ans}"]) >> nth=0`);
  } else if (st.t === 'build') {
    const keys = await page.evaluate(() => { const N = window.__nihongo, s = N.SS.ses, step = s.steps[s.i], S = step.s != null ? N.SENTS[step.s] : N.parseSent(step.src); return S.chunks.map(c => N.furiText(N.chunkJa(c))); });
    if (!right) { const wrong = await page.$(`.tilebtn:not([data-k="${keys[0]}"])`); if (wrong) await wrong.click(); }
    for (const k of keys) await page.click(`.tilebtn:not(.used)[data-k="${k}"] >> nth=0`);
  } else if (st.t === 'conj') {
    const r = await page.evaluate(() => { const N = window.__nihongo, s = N.SS.ses, step = s.steps[s.i]; return N.jaFormOf(N.WORD[step.id], step.f); });
    if (right) await page.click(`.choice[data-k="${r}"]`);
    else await page.click(`.choice:not([data-k="${r}"]) >> nth=0`);
  } else if (st.t === 'kq') {
    const r = await page.evaluate(k => window.__nihongo.kanaSound(k), st.k);
    if (right) await page.click(`.choice[data-k="${r}"]`);
    else await page.click(`.choice:not([data-k="${r}"]) >> nth=0`);
  }
  return st;
}
async function next(page) { await page.click('#sNext'); await page.waitForTimeout(30); }
// 끝까지 풀기(모두 맞힘). 찍을 단계 종류를 shots 에
async function runToEnd(page, { shots = {}, prefix = '', limit = 200 } = {}) {
  const seen = {};
  for (let n = 0; n < limit; n++) {
    const st = await stepOf(page);
    if (!st || st.t === 'done') return seen;
    seen[st.t] = (seen[st.t] || 0) + 1;
    if (shots[st.t] && seen[st.t] === 1) await page.screenshot({ path: path.join(OUT, `${prefix}${st.t}.png`), fullPage: true });
    if (!['tip', 'learn', 'klearn'].includes(st.t)) await answer(page, true);
    if (shots[st.t] && seen[st.t] === 1 && !['tip', 'learn', 'klearn'].includes(st.t)) await page.screenshot({ path: path.join(OUT, `${prefix}${st.t}-ans.png`), fullPage: true });
    await next(page);
  }
  throw new Error('끝나지 않음');
}

(async () => {
  const browser = await chromium.launch();
  // 1. 첫 화면 → 오늘의 학습(첫날)
  const a = await open(browser);
  const home = await a.page.evaluate(() => ({ h: document.querySelector('.hero h1').textContent, tiles: document.querySelectorAll('.tile').length, chunks: document.querySelectorAll('.hero .nr-c').length, p: document.querySelectorAll('.hero .nr .p').length, cta: document.querySelector('#btnStart').textContent }));
  await t('첫 화면: 이름·나란히 문장(조사 주홍)·칸 일곱(애니 자막·실시간 자막 포함)·오늘의 학습', () => { assert.strictEqual(home.h, '나란히 일본어'); assert.strictEqual(home.tiles, 7); assert(home.chunks >= 2 && home.p >= 2, JSON.stringify(home)); assert(/오늘의 학습/.test(home.cta) && /1\. 인사/.test(home.cta), home.cta); });
  await a.page.screenshot({ path: path.join(OUT, '01-home.png'), fullPage: true });
  await a.page.click('#btnStart');
  await a.page.waitForSelector('#session');
  const s0 = await stepOf(a.page);
  await t('첫 단계는 단원 문법 풀이', async () => { assert.strictEqual(s0.t, 'tip'); assert(/인사말/.test(await a.page.textContent('.gram'))); });
  await a.page.screenshot({ path: path.join(OUT, '02-tip.png'), fullPage: true });
  await next(a.page);
  const learn = await a.page.evaluate(() => ({ big: document.querySelector('.big-ja').textContent, mean: document.querySelector('.mean').textContent, yomi: document.querySelector('.yomi').textContent, ex: document.querySelectorAll('.ex .nr-c').length }));
  await t('새 낱말 카드: 일본어·한글 소리·뜻·예문', () => { assert.strictEqual(learn.big, 'おはようございます'); assert.strictEqual(learn.mean, '안녕하세요(아침)'); assert(/오하요-고자이마스/.test(learn.yomi)); assert(learn.ex >= 2); });
  await a.page.screenshot({ path: path.join(OUT, '03-learn.png'), fullPage: true });
  for (let i = 0; i < 3; i++) await next(a.page);
  await next(a.page);
  // 첫 확인 문제: 틀려 본다 → 끝에 한 번 더
  const q1 = await stepOf(a.page);
  await t('새 낱말 확인 문제(뜻 고르기)', () => { assert.strictEqual(q1.t, 'q'); assert.strictEqual(q1.m, 'ja2ko'); });
  await answer(a.page, false);
  const fb = await a.page.textContent('.feedback');
  const len2 = (await stepOf(a.page)).len;
  await t('틀리면 정답을 보여 주고 끝에 한 번 더(단계 +1)', () => { assert(/정답은/.test(fb), fb); assert.strictEqual(len2, q1.len + 1); });
  await a.page.screenshot({ path: path.join(OUT, '04-quiz-wrong.png'), fullPage: true });
  await next(a.page);
  // 숫자 키로 고르기
  const q2 = await stepOf(a.page);
  const keyIdx = await a.page.evaluate(id => [...document.querySelectorAll('.choice')].findIndex(b => b.dataset.k === id), q2.id);
  await a.page.keyboard.press(String(keyIdx + 1));
  await t('숫자 키로 보기 고르기 → 맞음', async () => assert(/맞았습니다/.test(await a.page.textContent('.feedback'))));
  await a.page.keyboard.press('Enter');
  await a.page.waitForTimeout(50);
  const seen1 = await runToEnd(a.page, { shots: { part: 1, klearn: 1, kq: 1, q: 1 }, prefix: '05-' });
  await t('첫날 단계: 새 낱말 8·조사·가나 묶음', () => { assert(seen1.kq >= 10 && seen1.klearn === 1, JSON.stringify(seen1)); });
  await a.page.screenshot({ path: path.join(OUT, '06-done.png'), fullPage: true });
  const st1 = await a.page.evaluate(() => { const s = window.__nihongo.store, d = window.__nihongo.dayNo(); return { next: s.next, cards: Object.keys(s.cards).length, kana: Object.keys(s.kana).length, kanaNext: s.kanaNext, streak: s.streak.n, done: s.days[d].done, unit0: s.units[0] === d, ses: s.ses, box: s.cards['こんにちは'] && s.cards['こんにちは'].b }; });
  await t('끝: 다음 단원·낱말 8개 복습 상자·가나 10자·이어서 1일', () => { assert.deepStrictEqual([st1.next, st1.cards, st1.kana, st1.kanaNext, st1.streak, st1.done, st1.unit0, st1.ses], [1, 8, 10, 1, 1, true, true, null]); });
  await t('끝 화면: 정답률·다음 단원 단추', async () => { assert(/오늘 학습 끝/.test(await a.page.textContent('.done-hero h2'))); assert(await a.page.$('#sMore')); });
  await a.page.click('#sHome');
  await a.page.waitForSelector('#home');
  const home2 = await a.page.evaluate(() => ({ cta: document.querySelector('#btnStart').textContent, more: !!document.querySelector('#btnMore') }));
  await t('마친 날 첫 화면: 마침 표시 + 다음 단원 단추', () => { assert(/마쳤습니다/.test(home2.cta), home2.cta); assert(home2.more); });
  // 2. 다음 단원 미리 배우기 → 중간에 그만두고 이어서
  await a.page.click('#btnMore');
  await a.page.waitForSelector('#session');
  for (let i = 0; i < 6; i++) { const st = await stepOf(a.page); if (!['tip', 'learn', 'klearn'].includes(st.t)) await answer(a.page, true); await next(a.page); }
  const midI = (await stepOf(a.page)).i;
  await a.page.click('#sQuit');
  await a.page.waitForSelector('.sheet');
  await a.page.click('.sheet .btn--primary');
  await a.page.waitForSelector('#home');
  const cont = await a.page.textContent('#btnStart');
  await t('그만두면 첫 화면에 ‘이어서 하기’', () => assert(/이어서/.test(cont), cont));
  await a.page.click('#btnStart');
  await a.page.waitForSelector('#session');
  await t('이어서 하면 그 단계부터', async () => assert.strictEqual((await stepOf(a.page)).i, midI));
  await runToEnd(a.page);
  await t('둘째 단원도 배움(next 2)', async () => assert.strictEqual(await a.page.evaluate(() => window.__nihongo.store.next), 2));
  await a.page.click('#sHome');
  await a.page.waitForSelector('#home');

  // 3. 여러 단원 배운 상태로 꾸미기 → 오늘의 학습(복습·조사·문장·활용)
  await a.page.evaluate(() => {
    const N = window.__nihongo, day = N.dayNo();
    for (let u = 0; u < 20; u++) { N.store.units[u] = day - 40 + u; for (const id of N.UNITS[u].words) N.store.cards[id] = { b: 2 + (u % 4), d: u % 2 ? day : day + 3, n: 2, w: u % 5 === 0 ? 1 : 0 }; }
    N.store.next = 20; N.store.days = {}; N.store.ses = null; N.store.streak = { last: day - 1, n: 4 }; N.store.kanaNext = 18;
    N.save(); N.go('home', false);
  });
  await a.page.click('#btnStart');
  await a.page.waitForSelector('#session');
  const seen2 = await runToEnd(a.page, { shots: { q: 1, part: 1, build: 1, conj: 1, tip: 1 }, prefix: '07-' });
  await t('배운 뒤 학습: 복습·조사 셋·문장 둘·활용 셋, 가나 없음', () => { assert(seen2.q >= 20, JSON.stringify(seen2)); assert.deepStrictEqual([seen2.part, seen2.build, seen2.conj, seen2.klearn || 0], [3, 2, 3, 0]); });
  const st3 = await a.page.evaluate(() => ({ streak: window.__nihongo.store.streak.n, next: window.__nihongo.store.next }));
  await t('이어서 공부 5일·다음 단원 21', () => assert.deepStrictEqual([st3.streak, st3.next], [5, 21]));
  await a.page.click('#sHome');
  await a.page.waitForSelector('#home');

  // 4. 단어장
  await a.page.click('#tWords');
  await a.page.waitForSelector('#words');
  await a.page.fill('.search', '電車');
  const rows = await a.page.$$eval('.wrow', x => x.length);
  await t('단어장 찾기: 電車 → 하나', () => assert.strictEqual(rows, 1));
  await a.page.click('.wrow');
  await a.page.waitForSelector('.sheet');
  const sh = await a.page.evaluate(() => ({ big: document.querySelector('.sheet .big-ja').textContent, bridge: document.querySelector('.sheet .bridge') && document.querySelector('.sheet .bridge').textContent, facts: document.querySelector('.sheet .facts').textContent }));
  await t('낱말 풀이: 한자어 다리(전차)·한자 훈음', () => { assert.strictEqual(sh.big, '電車'); assert(/전차/.test(sh.bridge)); assert(/번개 전/.test(sh.facts) && /수레 차/.test(sh.facts), sh.facts); });
  await a.page.keyboard.press('Escape');
  await a.page.fill('.search', 'たべる');
  await a.page.click('.wrow');
  await a.page.waitForSelector('.sheet .ctab');
  const ct = await a.page.$$eval('.sheet .crow', x => x.map(r => r.dataset.f + ':' + r.querySelector('.cj small').textContent));
  await t('동사 풀이에 활용표(11가지, 우리말 풀이)', () => { assert.strictEqual(ct.length, 11); assert(ct.includes('mashita:먹었습니다') && ct.includes('nai:먹지 않는다'), ct.join(',')); });
  await a.page.screenshot({ path: path.join(OUT, '08-word-sheet.png') });
  await a.page.keyboard.press('Escape');
  await a.page.fill('.search', '');
  await a.page.click('.seg button[data-v="weak"]');
  const weak = await a.page.$$eval('.wrow', x => x.length);
  await t('헷갈린 것만 보기', () => assert(weak > 0 && weak < 60, String(weak)));
  await a.page.screenshot({ path: path.join(OUT, '09-words.png') });
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#home');

  // 5. 조사: に 공부 → 연습
  await a.page.click('#tParticles');
  await a.page.waitForSelector('#particles');
  await t('조사 목록 15가지', async () => assert.strictEqual(await a.page.$$eval('.prow', x => x.length), 15));
  await a.page.click('.prow >> nth=3');
  await a.page.waitForSelector('#particle');
  const pts = await a.page.$$eval('.point', x => x.length);
  await t('に 공부: 풀이 다섯·예문 듣기·주의', async () => { assert.strictEqual(pts, 5); assert(await a.page.$('.note--shu')); });
  await a.page.screenshot({ path: path.join(OUT, '10-particle-ni.png'), fullPage: true });
  await a.page.click('#pPractice');
  await a.page.waitForSelector('#session');
  const pq = await stepOf(a.page);
  await t('に 연습은 조사 문제(정답 に)', async () => {
    assert.strictEqual(pq.t, 'part');
    const ans = await a.page.evaluate(() => { const N = window.__nihongo, s = N.SS.ses, step = s.steps[s.i], S = step.s != null ? N.SENTS[step.s] : N.parseSent(step.src); const idx = [...document.querySelectorAll('#session .nr-c')].findIndex(c => c.querySelector('.p--blank')); return S.chunks[idx].jp; });
    assert.strictEqual(ans, 'に');
  });
  await runToEnd(a.page);
  await t('연습 끝 화면', async () => assert(/연습 끝/.test(await a.page.textContent('.done-hero h2'))));
  await a.page.click('#sHome');
  await a.page.waitForSelector('#particle');
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#particles');
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#home');

  // 6. 활용 연습
  await a.page.click('#tConj');
  await a.page.waitForSelector('#conj');
  await t('활용 규칙: 동사 세 그룹과 형용사 두 가지, 예로 든 꼴이 활용표와 같다', async () => {
    const x = await a.page.evaluate(() => { const N = window.__nihongo, f = (id, k) => N.furiText(N.jaFormOf(N.WORD[id], k)); return { heads: [...document.querySelectorAll('#conj .h2')].map(e => e.textContent), v: document.querySelectorAll('#ruleV .prow').length, rows: [...document.querySelectorAll('#ruleA .prow')].map(e => e.textContent), i: ['desu', 'neg', 'past', 'te'].map(k => f('高い', k)).concat(['neg', 'past'].map(k => f('いい', k))), na: ['neg', 'past', 'te', 'mod'].map(k => f('静か', k)) }; });
    assert.deepStrictEqual(x.heads, ['동사 세 그룹', '형용사 두 가지', '활용표', '연습']); assert.strictEqual(x.v, 3); assert.strictEqual(x.rows.length, 2);
    for (const w of x.i) assert(x.rows[0].includes(w), w); for (const w of x.na) assert(x.rows[1].includes(w), w); assert(!/undefined|null/.test(x.rows.join('')));
  });
  await a.page.selectOption('#conj select', '来る');
  const kuru = await a.page.$$eval('#conj .crow', x => x.map(r => r.dataset.f + ':' + r.querySelector('.cj').textContent));
  await t('활용표: 来る 읽기 바뀜(きます·こない)', () => { assert(kuru.some(x => x.startsWith('masu:') && x.includes('き')), kuru.join(',')); assert(kuru.some(x => x.startsWith('nai:') && x.includes('こ')), kuru.join(',')); });
  await a.page.screenshot({ path: path.join(OUT, '11-conj.png'), fullPage: true });
  await a.page.click('#cPractice');
  await a.page.waitForSelector('#session');
  const c1 = await stepOf(a.page);
  await answer(a.page, false);
  const rule = await a.page.textContent('#session .note');
  await t('활용 연습: 틀리면 규칙 풀이', () => { assert.strictEqual(c1.t, 'conj'); assert(rule.length > 3, rule); });
  await a.page.screenshot({ path: path.join(OUT, '12-conj-wrong.png'), fullPage: true });
  await next(a.page);
  await runToEnd(a.page);
  await a.page.click('#sHome');
  await a.page.waitForSelector('#conj');
  await a.page.evaluate(() => window.__nihongo.startPractice('활용 연습', [{ t: 'conj', id: '元気', f: 'pastNeg' }]));
  await a.page.waitForSelector('#session');
  await answer(a.page, false);
  const naRule = await a.page.textContent('#session .note');
  await t('な형용사를 틀리면 규칙 문장과 い형용사 꼴 견주기(元気じゃなかったです)', () => assert.strictEqual(naRule, '낱말은 그대로 두고 뒤에 じゃなかったです를 붙입니다. くなかったです는 い형용사에 쓰는 꼴입니다.'));
  await a.page.screenshot({ path: path.join(OUT, '12b-conj-na.png'), fullPage: true });
  await next(a.page);
  await a.page.click('#sHome');
  await a.page.waitForSelector('#conj');
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#home');

  // 7. 문장 만들기 연습(헷갈리는 카드)
  await a.page.click('#tSents');
  await a.page.waitForSelector('#sents');
  await a.page.screenshot({ path: path.join(OUT, '13-sents.png') });
  await a.page.click('#stPractice');
  await a.page.waitForSelector('#session');
  await a.page.evaluate(() => { const N = window.__nihongo, i = N.SENTS.findIndex(s => /電車\[でんしゃ\]\|に\/전철\|을/.test(s.src) && s.chunks.length === 3); N.SS.ses.steps.splice(N.SS.ses.i, 1, { t: 'build', s: i }); N.go('session', false); });
  const tiles = await a.page.$$eval('.tilebtn', x => x.map(b => b.dataset.k));
  await t('문장 만들기: 덩이 + 헷갈리는 카드(電車を)', () => assert(tiles.includes('電車を') && tiles.includes('電車に'), tiles.join(',')));
  await a.page.click('.tilebtn[data-k="駅で"]');
  await a.page.click('.tilebtn[data-k="電車を"]');
  const hint = await a.page.textContent('#session .note');
  await t('헷갈리는 카드를 고르면 주의할 짝 풀이', () => assert(/電車に/.test(hint) && /に/.test(hint), hint));
  await a.page.screenshot({ path: path.join(OUT, '14-build-pitfall.png'), fullPage: true });
  await a.page.click('.tilebtn[data-k="電車に"]');
  await a.page.click('.tilebtn[data-k="乗ります"]');
  await t('다 놓으면 나란히 문장과 다음 단추', async () => { assert(await a.page.$('#sNext')); assert(/헷갈렸|완성/.test(await a.page.textContent('#session .feedback'))); });
  await a.page.click('#sQuit');
  await a.page.waitForSelector('#sents');
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#home');

  // 8. 가나
  await a.page.click('#tKana');
  await a.page.waitForSelector('#kana');
  const kcells = await a.page.$$eval('.kcell:not(.empty)', x => x.length);
  await a.page.click('.seg button[data-v="true"]');
  const kata = await a.page.textContent('.kcell b');
  await t('가나 표: 104자, 가타카나로 바꾸기', () => { assert.strictEqual(kcells, 104); assert.strictEqual(kata, 'ア'); });
  await a.page.click('#kPractice');
  await a.page.waitForSelector('#session');
  const kq = await stepOf(a.page);
  await t('가타카나 문제', () => assert(kq.t === 'kq' && /[゠-ヿ]/.test(kq.k), JSON.stringify(kq)));
  await runToEnd(a.page);
  await a.page.click('#sHome');
  await a.page.waitForSelector('#kana');
  await a.page.click('.top .iconbtn');
  await a.page.waitForSelector('#home');

  // 9. 설정: 한글 발음 끄기 → 나란히 줄에서 사라짐, 어두운 화면
  await a.page.click('#btnSettings');
  await a.page.waitForSelector('.sheet');
  await a.page.click('.sheet .switch >> nth=0');
  await a.page.click('.sheet .seg button[data-v="dark"]');
  await a.page.click('.sheet .btn--primary.btn--block');
  const set = await a.page.evaluate(() => ({ y: document.querySelectorAll('.hero .nr-y').length, theme: document.documentElement.dataset.theme, yomi: window.__nihongo.store.settings.yomi }));
  await t('설정: 한글 발음 끄기·어두운 화면', () => assert.deepStrictEqual(set, { y: 0, theme: 'dark', yomi: false }));
  await a.page.screenshot({ path: path.join(OUT, '15-home-dark-noyomi.png'), fullPage: true });
  // 10. 기록 옮기기: 내보내기 → 처음부터 → 가져오기
  await a.page.click('#btnSettings');
  await a.page.click('#btnExport');
  await a.page.waitForSelector('textarea.io');
  const data = await a.page.$eval('textarea.io', x => x.value);
  await a.page.click('.sheet .btn:has-text("닫기")');
  await a.page.evaluate(() => { const N = window.__nihongo; N.store.cards = {}; N.store.next = 0; N.save(); N.go('home', false); });
  await a.page.click('#btnSettings');
  await a.page.click('#btnExport');
  await a.page.fill('textarea.io >> nth=1', data);
  await a.page.click('.sheet .btn--primary:has-text("가져오기")');
  await a.page.click('.sheet-bg >> nth=-1 >> .btn--primary');
  await a.page.waitForSelector('#home');
  const back = await a.page.evaluate(() => ({ next: window.__nihongo.store.next, cards: Object.keys(window.__nihongo.store.cards).length }));
  await t('기록 가져오기로 되돌림', () => { assert.strictEqual(back.next, 21); assert(back.cards >= 160, String(back.cards)); });
  await t('파일 판: 오류 없음', () => assert.deepStrictEqual(a.errors, []));
  await a.ctx.close();

  // 11. 320px: 넘침 없음(첫 화면·학습 단계·목록)
  const n = await open(browser, { width: 320, height: 640, touch: true });
  await n.page.evaluate(() => { const N = window.__nihongo, day = N.dayNo(); for (let u = 0; u < 30; u++) for (const id of N.UNITS[u].words) N.store.cards[id] = { b: 3, d: day }; N.store.next = 30; N.save(); N.go('home', false); });
  const over = [];
  if (!(await noOverflow(n.page))) over.push('home');
  await n.page.click('#btnStart');
  await n.page.waitForSelector('#session');
  const kinds = new Set();
  for (let i = 0; i < 120; i++) {
    const st = await stepOf(n.page);
    if (!st || st.t === 'done') break;
    if (!kinds.has(st.t)) { kinds.add(st.t); if (!(await noOverflow(n.page))) over.push(st.t); await n.page.screenshot({ path: path.join(OUT, `16-320-${st.t}.png`), fullPage: true }); }
    if (!['tip', 'learn', 'klearn'].includes(st.t)) await answer(n.page, true);
    if (!(await noOverflow(n.page))) over.push(st.t + '-ans');
    await next(n.page);
  }
  for (const scr of ['words', 'particles', 'conj', 'sents', 'kana']) { await n.page.evaluate(s => window.__nihongo.go(s), scr); await n.page.waitForSelector('#' + scr); if (!(await noOverflow(n.page))) over.push(scr); }
  await n.page.evaluate(() => window.__nihongo.go('particle', 3)); await n.page.waitForSelector('#particle'); if (!(await noOverflow(n.page))) over.push('particle');
  await t('320px 넘침 없음(' + [...kinds].join('·') + ')', () => assert.deepStrictEqual(over, []));
  await t('320px: 오류 없음', () => assert.deepStrictEqual(n.errors, []));
  await n.ctx.close();

  // 12. 어두운 화면(기기 설정 따라)
  const d = await open(browser, { dark: true });
  const bg = await d.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await t('어두운 화면 바탕', () => assert.strictEqual(bg, 'rgb(16, 20, 28)'));
  await d.page.screenshot({ path: path.join(OUT, '17-home-dark.png'), fullPage: true });
  await d.page.click('#btnStart');
  await d.page.waitForSelector('#session');
  await next(d.page);
  await d.page.screenshot({ path: path.join(OUT, '18-learn-dark.png'), fullPage: true });
  await d.ctx.close();

  // 13. 웹 판: 서비스 워커 → 인터넷 끊고 다시 열기
  const w = await open(browser, { url: BASE });
  await w.page.evaluate(() => navigator.serviceWorker.ready);
  await w.page.reload();
  await w.page.waitForSelector('#home');
  const ctl = await w.page.evaluate(() => !!navigator.serviceWorker.controller);
  const man = await w.page.evaluate(() => fetch('manifest.json').then(r => r.json()));
  await w.ctx.setOffline(true);
  await w.page.reload();
  await w.page.waitForSelector('#home');
  const off = await w.page.textContent('.hero h1');
  await t('웹 판: 서비스 워커·설치 정보·인터넷 없이 열림', () => { assert(ctl); assert.strictEqual(man.name, '나란히 일본어'); assert.strictEqual(man.id, '/apps/nihongo/'); assert.strictEqual(off, '나란히 일본어'); });
  await t('웹 판: 오류 없음', () => assert.deepStrictEqual(w.errors, []));
  await w.ctx.close();

  await browser.close();
  console.log(fails ? `e2e: ${fails}개 실패` : 'e2e: 모두 통과');
  process.exit(fails ? 1 : 0);
})();
