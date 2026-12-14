// 영어 입 트기 화면 시험(Playwright, 파일 판·웹 판): node test/e2e.js
//  · 처음 화면(소리 악보·오늘 연습·달력·30일 목록), 320px 넘침 없음
//  · 하루 학습 끝까지: 발음 포인트 → 따라 말하기(맞음·틀림·원인 풀이) → 우리말 보고 말하기(힌트·정답 보기) → 마침 → 기록(복습 상자·연속 학습)
//  · 복습, 이어서 하기, 날 보기, 발음 연습실(듣고 고르기·낱말 말하기), 내 문장, 설정(억양·밝기·기록 옮기기·지우기)
//  · 녹음해서 억양 비교(가짜 마이크), 음성 인식이 없는 브라우저, 웹 판(서비스 워커 → 인터넷 끊고 다시 열기)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `영어입트기_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'speak');
const BASE = 'https://jwlee1209-pixel.github.io/apps/speak/';
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 4).join(' | ')); } };
const { SPEECH_MOCK, SR_MOCK, NO_SR } = require('./mocks');

async function open(browser, { width = 390, height = 844, dark = false, url = FILE, sr = true, ctx: oldCtx } = {}) {
  const ctx = oldCtx || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', acceptDownloads: true, permissions: url.startsWith('https:') ? ['microphone'] : [] });
  if (!oldCtx) {
    await ctx.addInitScript(SPEECH_MOCK);
    await ctx.addInitScript(sr ? SR_MOCK : NO_SR);
    if (url.startsWith('https:')) {
      await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/speak\/.*/, r => {
        const f = new URL(r.request().url()).pathname.replace('/apps/speak/', '') || 'index.html';
        const fp = path.join(WEB, f);
        if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
        const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
        r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
      });
    }
  }
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const step = page => page.evaluate(() => { const s = window.__speak.SS.ses; return s ? Object.assign({ i: s.i, len: s.steps.length }, s.steps[s.i]) : null; });
const heard = (page, ...alts) => page.evaluate(a => window.__heard.push(a), alts);
const heardErr = (page, error) => page.evaluate(e => window.__heard.push({ error: e }), error);
const textOf = (page, id) => page.evaluate(i => window.__speak.parseMarkup(window.__speak.sentOf(i).src).text, id);
const spoken = page => page.evaluate(() => window.__speech.map(x => x.text));
const store = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__speak.store)));
async function next(page) { await page.click('#sNext'); await page.waitForTimeout(40); }
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
async function sayInto(page, sel, ...alts) { await heard(page, ...alts); await page.click(sel); await page.waitForTimeout(160); }

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  let A = await open(browser);
  let { page } = A;

  await t('처음 화면: 오늘의 문장(소리 악보)·오늘 연습·달력·30일 목록', async () => {
    assert.ok(await page.$('#startToday'));
    assert.strictEqual(await page.textContent('.daypill'), 'Day 1');
    assert.ok(await page.$$eval('.hero .score .s', els => els.length) >= 2, '강세 음절');
    assert.ok(await page.$('.hero .score .lk'), '이어 말하기 호');
    assert.strictEqual(await page.$$eval('.course li', els => els.length), 30);
    assert.strictEqual(await page.$$eval('.cal i', els => els.length), 35);
    assert.ok(await page.$('.course li.cur'));
    assert.ok(await noOverflow(page));
    await shot(page, 'home');
  });
  await t('들어 보기: 기기 목소리(장난감 목소리·한국어 목소리 빼고)로 첫 문장', async () => {
    await page.click('.hero .herofoot .btn');
    await page.waitForTimeout(120);
    const s = await page.evaluate(() => window.__speech[window.__speech.length - 1]);
    assert.strictEqual(s.text, 'Nice to meet you.');
    assert.strictEqual(s.voice, 'Samantha');
  });

  await t('하루 학습: 발음 포인트 소개 → 따라 하기(낱말)', async () => {
    await page.click('#startToday');
    await page.waitForSelector('#lesson');
    let s = await step(page);
    assert.strictEqual(s.t, 'fi');
    assert.ok((await page.textContent('.ftitle')).includes('강세'));
    assert.ok(await page.$$eval('.items .item', els => els.length) >= 6);
    await shot(page, 'focus-intro');
    await next(page);
    s = await step(page);
    assert.strictEqual(s.t, 'fr');
    const first = await page.evaluate(() => window.__speak.parseMarkup(window.__speak.FOCUS.stress.items[0]).text);
    await sayInto(page, '.sayrow >> nth=0 >> .mic', first);
    assert.ok((await page.textContent('.sayrow >> nth=0 >> .sayres')).includes('100점'));
    await sayInto(page, '.sayrow >> nth=1 >> .mic', 'hostel');
    assert.ok(!(await page.textContent('.sayrow >> nth=1 >> .sayres')).includes('100점'));
    await next(page);
  });
  await t('따라 말하기: 그대로 말하면 100점·초록 밑줄, 저절로 먼저 들려줌', async () => {
    const s = await step(page);
    assert.strictEqual(s.t, 's'); assert.strictEqual(s.id, '1-1');
    await page.waitForTimeout(500);
    assert.ok((await spoken(page)).includes('Nice to meet you.'), '자동 듣기');
    assert.ok((await page.textContent('.step .ko')).includes('만나서'));
    assert.ok(await page.$('.step .note'));
    await sayInto(page, '.step > .micwrap .mic', 'nice to meet you');
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
    assert.strictEqual(await page.$$eval('.scorebox .w.m-ok', els => els.length), 4);
    assert.strictEqual(await page.$$eval('.dots i.on', els => els.length), 1);
    await shot(page, 'learn-100');
    await next(page);
  });
  await t('따라 말하기: 틀린 낱말 빨간 밑줄 + 원인 풀이(들린 말 보여 줌)', async () => {
    const s = await step(page);
    assert.strictEqual(s.id, '1-2');
    await sayInto(page, '.step > .micwrap .mic', 'how are you going');
    const sc = +(await page.textContent('.result .rnum'));
    assert.ok(sc < 100 && sc >= 50, String(sc));
    assert.ok(await page.$('.scorebox .w.m-near, .scorebox .w.m-sub'));
    assert.ok((await page.textContent('.result .heard')).includes('how are you going'));
    assert.ok((await page.textContent('.out')).includes('doing'));
    await shot(page, 'learn-wrong');
    // 천천히 듣기
    await page.click('.listen .btn >> nth=1');
    await page.waitForTimeout(80);
    const last = await page.evaluate(() => window.__speech[window.__speech.length - 1]);
    assert.ok(last.rate < 0.8, String(last.rate));
    // 다시 말하면 점수 바뀜
    await sayInto(page, '.step > .micwrap .mic', 'how are you doing');
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
  });
  await t('따라 말하기: 원인 풀이(th)·소리 못 들음 안내', async () => {
    await next(page);
    await next(page);
    let s = await step(page);
    assert.strictEqual(s.id, '1-4', JSON.stringify(s));
    await sayInto(page, '.step > .micwrap .mic', "I'm doing well sanks");
    assert.ok((await page.textContent('.coachtips')).includes('th'), await page.textContent('.coachtips'));
    assert.ok(!(await page.$('.result .tips')), '코치가 있으면 결과 칸에는 요령을 되풀이하지 않음');
    await heardErr(page, 'no-speech');
    await page.click('.step > .micwrap .mic');
    await page.waitForTimeout(160);
    assert.ok((await page.textContent('#toast')).includes('소리가 들리지'));
    for (let k = 0; k < 7; k++) await next(page);
    s = await step(page);
    assert.strictEqual(s.t, 'k');
  });
  await t('우리말 보고 말하기: 맞음 → 통과, 힌트·정답 보기, 틀림', async () => {
    let s = await step(page);
    let txt = await textOf(page, s.id);
    assert.ok(await page.$('.koq'));
    await sayInto(page, '.step > .micwrap .mic', txt);
    assert.ok(await page.$('.ans .scorebox .score'));
    assert.ok((await page.textContent('.grade')).includes('통과'));
    await shot(page, 'recall');
    await next(page);
    s = await step(page);
    await page.click('.hintbox .btn');
    assert.ok(await page.$('.hintline'));
    await page.click('.hintbox .btn');
    assert.ok(await page.$('.ans .scorebox'), '정답 보기');
    txt = await textOf(page, s.id);
    await sayInto(page, '.step > .micwrap .mic', txt);
    assert.ok((await page.textContent('.grade')).includes('내일 다시'));
    await next(page);
    s = await step(page);
    await sayInto(page, '.step > .micwrap .mic', 'banana');
    assert.ok((await page.textContent('.grade')).includes('조금 더'));
    await next(page);
    for (let k = 0; k < 7; k++) { s = await step(page); if (s.t !== 'k') break; await sayInto(page, '.step > .micwrap .mic', await textOf(page, s.id)); await next(page); }
    s = await step(page);
    assert.ok(!s || s.t === 'done', JSON.stringify(s));
  });
  await t('마침: 평균·통과 수·연속 학습, 기록(날·복습 상자·오늘 마침)', async () => {
    await page.waitForSelector('#done');
    const stats = await page.textContent('.stats');
    assert.ok(stats.includes('8 / 10 통과'), stats);
    assert.ok(stats.includes('연속 학습') && stats.includes('1일'), stats);
    assert.ok((await page.textContent('#redoBtn')).includes('건너뛴 7문장'), await page.textContent('#redoBtn'));
    assert.ok((await page.textContent('.tomorrow')).includes('Day 2'));
    await shot(page, 'done');
    const st = await store(page);
    assert.strictEqual(st.days[1].cy, 1);
    assert.strictEqual(st.days[1].rc, 8);
    assert.strictEqual(Object.keys(st.cards).filter(k => k.startsWith('1-')).length, 10);
    const t0 = await page.evaluate(() => window.__speak.today());
    assert.ok(st.log[t0].done && st.log[t0].said >= 15, JSON.stringify(st.log[t0]));
    assert.strictEqual(st.streak.n, 1);
    assert.strictEqual(st.ses, null);
    assert.ok(st.weak.going || st.weak.sanks === undefined, '약한 낱말');
    const passed = Object.values(st.cards).filter(c => c.b >= 1).length;
    assert.ok(passed >= 5, String(passed));
  });
  await t('처음 화면: 오늘 마침·Day 2 미리 하기·달력 오늘 칸·Day 1 완료', async () => {
    await page.click('#doneHome');
    await page.waitForSelector('#home');
    assert.ok(await page.$('.donebadge'));
    assert.ok((await page.textContent('#aheadBtn')).includes('Day 2'));
    assert.ok(await page.$('.cal i.now.done'));
    assert.ok(await page.$('.course li.done'));
    assert.ok(await page.$('.weak .chip'), '자주 틀리는 낱말');
  });
  await t('이어서 하기: 중간에 나갔다가 같은 단계로', async () => {
    await page.click('#aheadBtn');
    await next(page); await next(page);
    const before = await step(page);
    await page.click('.top .iconbtn');
    await page.waitForSelector('#home');
    assert.ok(await page.$('#resumeBtn'));
    await page.reload();
    await page.waitForSelector('#resumeBtn');
    await page.click('#resumeBtn');
    await page.waitForSelector('#lesson');
    const after = await step(page);
    assert.strictEqual(after.i, before.i);
    assert.strictEqual(after.t, before.t);
    await page.click('.top .iconbtn');
    await page.click('.resume .btn.ghost');
    assert.ok(!(await page.$('#resumeBtn')));
  });
  await t('복습: 기한 된 문장 → 통과하면 상자 올라감', async () => {
    await page.evaluate(() => { const s = window.__speak.store, t = window.__speak.today(); for (const k of ['1-1', '1-2', '1-3']) s.cards[k].d = t; window.__speak.save(); });
    await page.reload();
    await page.waitForSelector('#tool-review');
    const b0 = (await store(page)).cards['1-1'].b;
    await page.click('#tool-review');
    let s = await step(page);
    assert.strictEqual(s.t, 'r');
    assert.ok(await page.$('.from'));
    for (let k = 0; k < 3; k++) { s = await step(page); await sayInto(page, '.step > .micwrap .mic', await textOf(page, s.id)); await next(page); }
    await page.waitForSelector('#done');
    const st = await store(page);
    assert.strictEqual(st.cards['1-1'].b, Math.min(b0 + 1, 6));
    assert.ok(st.cards['1-1'].d > await page.evaluate(() => window.__speak.today()));
    await page.click('#doneHome');
  });
  await t('따라하기 코치: 80점 안 되면 요령과 단계 → 낱말 → 전체 성공하면 닫힘', async () => {
    await page.evaluate(() => window.__speak.startFollow(['5-5'], '시험'));
    await page.waitForSelector('#lesson');
    assert.ok(!(await page.$('.coach')), '처음엔 코치 없음');
    await sayInto(page, '.step > .micwrap .mic', "it's on your light");
    assert.ok(await page.$('.coach'));
    const tips = await page.textContent('.coachtips');
    assert.ok(tips.includes('right') && tips.includes('light') && tips.includes('r은'), tips);
    assert.deepStrictEqual(await page.$$eval('.cstep', els => els.map(e => e.dataset.kind)), ['word', 'all']);
    assert.ok(await page.$('.cstep.cur[data-kind="word"]'));
    await shot(page, 'coach');
    await page.click('.cstep[data-kind="word"] .btn');
    await page.waitForTimeout(80);
    const last = await page.evaluate(() => window.__speech[window.__speech.length - 1]);
    assert.strictEqual(last.text, 'right.');
    assert.ok(last.rate < 0.8, '천천히');
    await sayInto(page, '.cstep[data-kind="word"] .mic', 'light');
    assert.ok((await page.textContent('.cstep[data-kind="word"] .cres')).includes('light'));
    await sayInto(page, '.cstep[data-kind="word"] .mic', 'right');
    assert.ok((await page.textContent('.cstep[data-kind="word"] .cres')).includes('좋아요'));
    assert.ok(await page.$('.cstep.done[data-kind="word"]'));
    assert.ok(await page.$('.cstep.cur[data-kind="all"]'));
    await sayInto(page, '.cstep[data-kind="all"] .mic', "it's on your right");
    assert.ok(!(await page.$('.coach')), '성공하면 닫힘');
    assert.ok(await page.$('.coachok'));
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
    const fol = (await store(page)).fol['5-5'];
    assert.deepStrictEqual([fol.l, fol.b, fol.n, fol.g], [100, 100, 2, true]);
  });
  await t('따라하기 코치: 긴 문장을 끝까지 못 하면 뒤에서부터 늘려 가기', async () => {
    await page.evaluate(() => window.__speak.startFollow(['30-3'], '시험'));
    await page.waitForSelector('#lesson');
    await sayInto(page, '.step > .micwrap .mic', "I'm looking forward to");
    const kinds = await page.$$eval('.cstep', els => els.map(e => e.dataset.kind));
    assert.ok(kinds.includes('build') && kinds[kinds.length - 1] === 'all', kinds.join(','));
    assert.ok((await page.textContent('.coachtips')).includes('한 호흡'));
    const first = await page.$eval('.cstep[data-kind="build"] .score', e => e.textContent);
    assert.strictEqual(first, 'at the sale next month.');
    assert.ok(await noOverflow(page));
    await shot(page, 'coach-long');
  });
  await t('문장 따라하기: 처음 화면 → 어려웠던 문장·오늘 문장·날 고르기 → 마침', async () => {
    await page.click('.top .iconbtn');
    await page.waitForSelector('#home');
    await page.click('#tool-follow');
    await page.waitForSelector('#follow');
    const hard = await page.evaluate(() => window.__speak.hardIds(10));
    assert.ok(hard.includes('30-3') && !hard.includes('5-5'), hard.join(','));
    assert.ok((await page.textContent('#tool-hard')).includes(`어려웠던 문장 ${hard.length}개`));
    assert.strictEqual(await page.$$eval('#follow .course li', els => els.length), 30);
    await shot(page, 'follow');
    await page.click('#tool-hard');
    await page.waitForSelector('#lesson');
    let s = await step(page);
    assert.deepStrictEqual([s.t, s.id, s.len], ['s', hard[0], hard.length + 1]);
    await page.click('.top .iconbtn');
    await page.click('.resume .btn.ghost');
    await page.click('#tool-follow');
    await page.click('.dayrow[data-fd="7"]');
    await page.waitForSelector('#lesson');
    s = await step(page);
    assert.deepStrictEqual([s.t, s.id, s.len], ['s', '7-1', 11]);
    assert.ok((await page.textContent('.top .ttl')).includes('따라 말하기 1/10'));
    await page.evaluate(() => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.length - 1; S.go('lesson', false); });
    await page.waitForSelector('#done');
    assert.ok((await page.textContent('.top .ttl')).includes('문장 따라하기 마침'));
    assert.ok((await page.textContent('#redoBtn')).includes('건너뛴 10문장'));
    await page.click('#doneHome');
  });
  await t('날 보기: 따라하기만', async () => {
    await page.click('.dayrow[data-d="3"]');
    await page.waitForSelector('#day');
    await page.click('#dayFollow');
    await page.waitForSelector('#lesson');
    const s = await step(page);
    assert.deepStrictEqual([s.t, s.id], ['s', '3-1']);
    assert.strictEqual(await page.evaluate(() => window.__speak.SS.ses.kind), 'follow');
    await page.click('.top .iconbtn');
    await page.click('.resume .btn.ghost');
  });
  await t('날 보기: 열 문장 듣기 → 이 날 연습하기', async () => {
    await page.click('.dayrow[data-d="5"]');
    await page.waitForSelector('#day');
    assert.strictEqual(await page.$$eval('.sents li', els => els.length), 10);
    await page.click('.sents li >> nth=4 >> .btn');
    await page.waitForTimeout(100);
    assert.strictEqual((await spoken(page)).pop(), await textOf(page, '5-5'));
    await shot(page, 'day');
    await page.goBack();
    await page.waitForSelector('#home');
  });
  await t('발음 연습실: 듣고 고르기(맞음·틀림)·낱말 말하기(짝 낱말로 들림)', async () => {
    await page.click('#tool-lab');
    await page.waitForSelector('#lab');
    await page.click('.dayrow[data-f="rl"]');
    await page.waitForSelector('#lesson');
    await next(page);
    let s = await step(page);
    assert.strictEqual(s.t, 'fq');
    await page.waitForTimeout(500);
    const pair = await page.evaluate(st => window.__speak.FOCUS.rl.pairs[st.p], s);
    const target = pair[s.say];
    assert.strictEqual((await spoken(page)).pop(), target, '들려준 낱말');
    await page.click(`.choice[data-k="${target}"]`);
    assert.ok(await page.$('.choice.right'));
    assert.ok((await page.textContent('.qfb')).includes('맞아요'));
    await shot(page, 'quiz');
    await next(page);
    s = await step(page);
    const p2 = await page.evaluate(st => window.__speak.FOCUS.rl.pairs[st.p], s);
    await page.click(`.choice[data-k="${p2[1 - s.say]}"]`);
    assert.ok(await page.$('.choice.wrong'));
    await next(page); await next(page);
    s = await step(page);
    assert.strictEqual(s.t, 'fs');
    const [a, b] = await page.evaluate(st => window.__speak.FOCUS.rl.pairs[st.ps[0]], s);
    await sayInto(page, '.sayrow >> nth=0 >> .mic', b);
    assert.ok((await page.textContent('.sayrow >> nth=0 >> .sayres')).includes(`‘${b}’처럼`));
    await sayInto(page, '.sayrow >> nth=1 >> .mic', b);
    assert.ok((await page.textContent('.sayrow >> nth=1 >> .sayres')).includes('잘 들렸어요'));
    await sayInto(page, '.sayrow >> nth=0 >> .mic', a);
    assert.ok((await page.textContent('.sayrow >> nth=0 >> .sayres')).includes('잘 들렸어요'));
    await shot(page, 'say-words');
    await next(page);
    await page.waitForSelector('#done');
    assert.strictEqual((await store(page)).focus.rl.n, 1);
    await page.click('#doneHome');
  });
  await t('내 문장: 넣기 → 연습(점수) → 지우기', async () => {
    await page.click('#tool-mine');
    await page.waitForSelector('#mine');
    await page.fill('#mineEn', 'Could you send me the details by Friday?');
    await page.fill('#mineKo', '금요일까지 자세히 보내 주세요');
    await page.click('#mineAdd');
    assert.strictEqual(await page.$$eval('.sents.mine li', els => els.length), 1);
    await page.click('.minetxt');
    await page.waitForSelector('#lesson');
    await sayInto(page, '.step > .micwrap .mic', 'could you send me the details by friday');
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
    await next(page);
    await page.waitForSelector('#done');
    await page.click('#doneHome');
    await page.click('#tool-mine');
    await page.click('.sents.mine .iconbtn');
    assert.strictEqual(await page.$$eval('.sents.mine li', els => els.length), 0);
    await page.goBack();
  });
  await t('설정: 영국 억양 → 인식 en-GB·영국 목소리, 어두운 화면', async () => {
    await page.click('.home-top .iconbtn');
    await page.waitForSelector('#settings');
    await page.click('.seg[aria-label="억양"] button[data-v="gb"]');
    const vs = await page.$$eval('#devVoice option', os => os.map(o => o.textContent));
    assert.ok(vs[1].includes('Daniel'), vs.join('/'));
    await heard(page, 'nice to meet you');
    await page.click('.set .micwrap .mic');
    await page.waitForTimeout(160);
    assert.strictEqual(await page.evaluate(() => window.__srLog[window.__srLog.length - 1].lang), 'en-GB');
    assert.strictEqual(await page.textContent('.set .result .rnum'), '100');
    await page.click('.seg[aria-label="밝기"] button[data-v="dark"]');
    assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await shot(page, 'settings-dark');
    await page.click('.seg[aria-label="밝기"] button[data-v="auto"]');
    await page.click('.seg[aria-label="억양"] button[data-v="us"]');
  });
  await t('기록 옮기기: 내보내기 → 모두 지우기(두 번 눌러야) → 가져오기', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
    const fp = path.join(OUT, 'backup.json');
    await dl.saveAs(fp);
    const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
    assert.strictEqual(j.app, 'speak');
    assert.ok(j.store.days[1]);
    await page.click('#wipeBtn');
    assert.ok((await page.textContent('#wipeBtn')).includes('한 번 더'));
    assert.ok((await store(page)).days[1], '한 번만 누르면 그대로');
    await page.click('#wipeBtn');
    await page.waitForSelector('#home');
    assert.ok(!(await store(page)).days[1]);
    await page.click('.home-top .iconbtn');
    await page.setInputFiles('#importFile', fp);
    await page.waitForSelector('#home');
    assert.ok((await store(page)).days[1].cy === 1);
  });
  await t('320px·어두운 화면: 넘침 없음(처음·연습·마침)', async () => {
    const B = await open(browser, { width: 320, height: 640, dark: true });
    assert.ok(await noOverflow(B.page), 'home');
    await shot(B.page, 'home-320-dark');
    await B.page.click('#startToday');
    await next(B.page); await next(B.page);
    assert.ok(await noOverflow(B.page), 'learn');
    await sayInto(B.page, '.step > .micwrap .mic', 'nice to see you');
    assert.ok(await noOverflow(B.page), 'learn result');
    await shot(B.page, 'learn-320-dark');
    // 300문장 모두: 연습 화면 크기(320px 화면의 본문 폭)에서 가로로 넘치지 않음
    const wide = await B.page.evaluate(() => {
      const S = window.__speak, box = document.createElement('div');
      box.style.cssText = 'position:absolute;left:0;top:0;width:284px;visibility:hidden';
      document.body.append(box);
      const bad = [];
      for (let d = 1; d <= 30; d++) for (let i = 1; i <= 10; i++) {
        const el = S.scoreEl(S.parseMarkup(S.sentOf(`${d}-${i}`).src), { size: 'lg' });
        box.innerHTML = ''; box.append(el);
        if (el.scrollWidth > 285) bad.push(`${d}-${i}:${el.scrollWidth}`);
      }
      for (const f of Object.values(S.FOCUS)) for (const src of f.items || []) {
        const el = S.scoreEl(S.parseMarkup(src), { size: 'sm' });
        box.innerHTML = ''; box.style.width = '180px'; box.append(el);
        if (el.scrollWidth > 181) bad.push(`${src}:${el.scrollWidth}`);
        box.style.width = '284px';
      }
      box.remove();
      return bad;
    });
    assert.deepStrictEqual(wide, []);
    for (const id of ['1-1', '1-5', '17-1', '30-9', '28-4']) {
      await B.page.evaluate(i => { const S = window.__speak; S.SS.ses.steps[S.SS.ses.i] = { t: 's', id: i }; S.go('lesson', false); }, id);
      assert.ok(await noOverflow(B.page), id);
    }
    assert.deepStrictEqual(B.errors, []);
    await B.ctx.close();
  });
  await t('녹음해서 억양 비교(가짜 마이크): 곡선·풀이·내 소리 듣기', async () => {
    const W = await open(browser, { url: BASE });
    await W.page.click('#startToday');
    await W.page.evaluate(() => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.findIndex(x => x.t === 's'); S.go('lesson', false); });
    await W.page.click('.into summary');
    await W.page.click('.intoctl .mic');
    await W.page.waitForTimeout(1600);
    await W.page.click('.intoctl .mic');
    await W.page.waitForSelector('.pitchbox svg', { timeout: 8000 });
    assert.ok(await W.page.$('.pitch .pu'));
    assert.ok(await W.page.$$eval('.intofb li', els => els.length) >= 1);
    await shot(W.page, 'intonation');
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });
  await t('음성 인식 없는 브라우저: 안내·정답 보기·스스로 평가로 복습 상자', async () => {
    const N = await open(browser, { sr: false });
    assert.ok((await N.page.textContent('.cta .warn')).includes('음성 인식'));
    await N.page.click('#startToday');
    await next(N.page); await next(N.page);
    assert.ok(await N.page.$('.step .warn'));
    assert.ok(!(await N.page.$('.step > .micwrap')));
    await N.page.evaluate(() => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.findIndex(x => x.t === 'k'); S.go('lesson', false); });
    const s = await step(N.page);
    await N.page.click('.step .center .btn');
    await N.page.click('.ans .selfgrade .btn >> nth=0');
    assert.ok((await N.page.textContent('.grade')).includes('통과'));
    await next(N.page);
    assert.strictEqual((await store(N.page)).cards[s.id].b, 1);
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });
  await t('웹 판: 설치 정보·서비스 워커 → 인터넷 끊고 다시 열기', async () => {
    const W = await open(browser, { url: BASE });
    const man = await W.page.evaluate(() => fetch('manifest.json').then(r => r.json()));
    assert.strictEqual(man.name, '영어 입 트기');
    assert.strictEqual(man.id, '/apps/speak/');
    await W.page.evaluate(() => navigator.serviceWorker.ready);
    await W.page.reload();
    await W.page.waitForSelector('#home');
    await W.ctx.setOffline(true);
    await W.page.reload();
    await W.page.waitForSelector('#home');
    assert.ok(await W.page.$('#startToday'));
    await W.ctx.setOffline(false);
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });
  await t('쪽 오류 없음(파일 판 전체 흐름)', async () => { assert.deepStrictEqual(A.errors, []); });
  await A.ctx.close();
  await browser.close();
  console.log(fails ? `\n${fails} 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
