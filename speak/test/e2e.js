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
  // ── 핵심 패턴 100 ──
  const P = await open(browser);
  const pp = P.page;
  const exOf = (id, e) => pp.evaluate(([i, k]) => window.__speak.patOf(i).ex[k], [id, e]);
  const wordsIn = sel => pp.$eval(sel, el => [...el.querySelectorAll('.w')].map(w => w.textContent).join(' '));   // 이어 말하는 낱말 사이엔 빈칸이 없어서
  await t('핵심 패턴: 처음 화면 도구 → 목록(오늘의 패턴 3·묶음 11·100개)', async () => {
    assert.ok((await pp.textContent('#tool-pat')).includes('입에 붙음 0/100'));
    await pp.click('#tool-pat');
    await pp.waitForSelector('#pat');
    assert.strictEqual(await pp.$$eval('.pattoday .prow', els => els.length), 3);
    assert.strictEqual(await wordsIn('.pattoday .prow .score'), 'I was wondering if');
    assert.strictEqual(await pp.$$eval('.pattoday .ptg', els => els.length), 3, '덩어리 띠');
    assert.strictEqual(await pp.$$eval('.plist100 li', els => els.length), 100);
    assert.strictEqual(await pp.$$eval('#pat .coursebox', els => els.length), 11);
    assert.ok(await noOverflow(pp));
    await shot(pp, 'pat-hub');
  });
  await t('핵심 패턴: 소개(덩어리 띠·뜻·요령·예문 5, 먼저 들려줌) → 덩어리 익히기(세 번)', async () => {
    await pp.click('#patStart');
    await pp.waitForSelector('#lesson');
    let s = await step(pp);
    assert.deepStrictEqual([s.t, s.p], ['pi', 'p1']);
    assert.strictEqual(await pp.textContent('.top .ttl'), '핵심 패턴');
    assert.ok((await pp.textContent('.pattag')).includes('패턴 1/3'));
    assert.ok(await pp.$('.scorebox .ptg'));
    assert.strictEqual(await pp.$$eval('.sents.pex li', els => els.length), 5);
    assert.strictEqual(await pp.$$eval('.sents.pex .ptg', els => els.length), 5, '예문마다 띠');
    await pp.waitForTimeout(500);
    assert.ok((await spoken(pp)).includes('I was wondering if'), '덩어리 먼저 들려줌');
    assert.ok(!(await pp.textContent('.step')).includes('null'));
    await shot(pp, 'pat-intro');
    assert.ok((await pp.textContent('#sNext')).includes('덩어리 익히기'));
    await next(pp);
    s = await step(pp);
    assert.strictEqual(s.t, 'pc');
    assert.strictEqual(await pp.textContent('.top .ttl'), '덩어리 익히기');
    assert.ok(await pp.$('.patlead'));
    assert.ok(!(await pp.$('.into')), '덩어리에서는 억양 비교 없음');
    for (let k = 0; k < 3; k++) await sayInto(pp, '.step > .micwrap .mic', 'I was wondering if');
    assert.strictEqual(await pp.textContent('.result .rnum'), '100');
    assert.strictEqual(await pp.$$eval('.dots i.on', els => els.length), 3);
  });
  await t('핵심 패턴: 바꿔 말하기 — 예문 다섯을 줄마다 따라 말하기(점수·잘 말한 수)', async () => {
    await next(pp);
    assert.strictEqual((await step(pp)).t, 'ps');
    assert.strictEqual(await pp.$$eval('.saylist .sayrow', els => els.length), 5);
    const [en0] = await exOf('p1', 0), [en1] = await exOf('p1', 1);
    await sayInto(pp, '.saylist .sayrow:nth-child(1) .mic', en0);
    assert.ok((await pp.textContent('.saylist .sayrow:nth-child(1) .sayres')).includes('100점'));
    await sayInto(pp, '.saylist .sayrow:nth-child(2) .mic', en1.replace('meet tomorrow', 'eat'));
    assert.ok(!(await pp.textContent('.saylist .sayrow:nth-child(2) .sayres')).includes('100점'));
    assert.ok(await pp.$('.saylist .sayrow:nth-child(2) .w.m-sub, .saylist .sayrow:nth-child(2) .w.m-near'), '틀린 낱말 표시');
    assert.ok((await pp.textContent('.step > .dots')).includes('1/5'));
    await shot(pp, 'pat-list');
  });
  await t('핵심 패턴: 우리말 보고 패턴으로 말하기 5 — 패턴 보여 줌, 힌트(뒷부분 첫 글자), 통과·틀림', async () => {
    await next(pp);
    for (let k = 0; k < 5; k++) {
      const s = await step(pp);
      assert.strictEqual(s.t, 'pk');
      assert.strictEqual(await pp.textContent('.top .ttl'), `우리말 보고 말하기 ${k + 1}/5`);
      const [en, ko] = await exOf('p1', s.e);
      assert.strictEqual(await pp.textContent('.koq'), ko);
      assert.ok(await pp.$('.step > .patcue .ptg'));
      if (k === 0) {
        await pp.click('.hintbox .btn');
        const hint = await pp.textContent('.hintline');
        assert.ok(hint.startsWith('I was wondering if ') && hint.includes('·'), hint);
        await sayInto(pp, '.step > .micwrap .mic', en);
        assert.ok((await pp.textContent('.grade')).includes('조금 더'), '힌트를 보면 통과 아님');
      } else if (k === 1) {
        await sayInto(pp, '.step > .micwrap .mic', 'I was wondering if');
        assert.ok((await pp.textContent('.grade')).includes('조금 더'));
      } else {
        await sayInto(pp, '.step > .micwrap .mic', en);
        assert.ok((await pp.textContent('.grade')).includes('통과'));
        assert.ok(await pp.$('.ans .scorebox .ptg'));
      }
      if (k === 2) await shot(pp, 'pat-recall');
      await next(pp);
    }
  });
  await t('핵심 패턴: 내 문장 만들기 — 말하기(패턴 확인·뒷부분)·써서 넣기·저장, 웹 판엔 Claude 다듬기 없음', async () => {
    assert.strictEqual((await step(pp)).t, 'pm');
    assert.ok((await pp.textContent('.step .tails')).includes('·'));
    await sayInto(pp, '.step > .micwrap .mic', 'i was wondering if you could join us for dinner');
    assert.strictEqual(await pp.$$eval('.madecard', els => els.length), 1);
    assert.ok(await pp.$('.madecard .mchecks li.good'));
    assert.strictEqual(await wordsIn('.madecard .score'), 'I was wondering if you could join us for dinner.');
    assert.ok(await pp.$('.madecard .ptg'));
    assert.ok(!(await pp.$('.fixbtn')), '웹 판에는 Claude 다듬기 없음');
    await sayInto(pp, '.step > .micwrap .mic', 'I think we should go');
    assert.ok(await pp.$('.madecard .mchecks li.bad'), '패턴으로 시작 안 함');
    await sayInto(pp, '.step > .micwrap .mic', 'I was wondering if');
    assert.ok((await pp.textContent('.madecard')).includes('두 낱말 이상'));
    await pp.click('.typein summary');
    await pp.fill('#patType', 'I was wondering if we can talk later');
    await pp.click('#patTypeAdd');
    assert.strictEqual(await pp.$$eval('.madecard', els => els.length), 4);
    assert.ok((await pp.textContent('.madecard >> nth=0')).includes('써서 넣은'));
    assert.ok(await pp.$('.madecard >> nth=0 >> button:has-text("저장")'), '써서 넣은 패턴 문장은 저장 가능');
    assert.ok(!(await pp.$('.madecard >> nth=1 >> button:has-text("저장")')), '덩어리만 말한 문장은 저장 없음');
    assert.ok(!(await pp.$('.madecard >> nth=2 >> button:has-text("저장")')), '패턴이 아닌 문장은 저장 없음');
    assert.ok(!(await pp.textContent('.step')).includes('null'));
    // 맨 아래(처음 말한 문장) 저장
    await pp.click('.madecard >> nth=3 >> button:has-text("저장")');
    const st = await store(pp);
    assert.strictEqual(st.pown.length, 1);
    assert.deepStrictEqual([st.pown[0].p, st.pown[0].en], ['p1', 'I was wondering if you could join us for dinner.']);
    assert.ok((await pp.textContent('.madecard >> nth=3')).includes('저장했어요'));
    assert.ok((await pp.textContent('.madecount')).includes('저장한 문장 1'));
    assert.ok(await noOverflow(pp));
    await shot(pp, 'pat-make');
    assert.strictEqual(await pp.textContent('#sNext span'), '다음 패턴');
  });
  await t('핵심 패턴: 나머지 두 패턴 → 마침(새 패턴 3·통과 수·입에 붙은 패턴) → 카드·오늘 마침·연속 학습', async () => {
    for (let guard = 0; guard < 40 && (await step(pp)).t !== 'done'; guard++) await next(pp);
    await pp.waitForSelector('#done[data-kind="pattern"]');
    const txt = await pp.textContent('#done');
    assert.ok(txt.includes('새 패턴') && txt.includes('3개'), txt);
    assert.ok(txt.includes('우리말 보고 말하기') && txt.includes('3 / 15 통과'), txt);
    assert.ok(txt.includes('0 / 100'));
    assert.ok(txt.includes('내일 새 패턴'));
    assert.ok((await pp.textContent('#redoBtn')).includes('덜 익힌 12문장'));
    await shot(pp, 'pat-done');
    const st = await store(pp), T = await pp.evaluate(() => window.__speak.today());
    assert.deepStrictEqual(Object.keys(st.pcards).sort(), ['p1', 'p2', 'p3']);
    assert.strictEqual(st.pcards.p1.d, T + 1, '내일 복습');
    assert.deepStrictEqual([st.pday.d, st.pday.done, st.pday.ids.join()], [T, true, 'p1,p2,p3']);
    assert.ok(st.log[T].done);
    assert.strictEqual(st.ses, null);
    await pp.click('#patListBtn');
    await pp.waitForSelector('#pat');
    assert.ok((await pp.textContent('.pattoday h2')).includes('마침'));
    assert.ok((await pp.textContent('#patAhead')).includes('다음 3개'));
    assert.ok(!(await pp.$('#patReview')), '오늘 복습할 패턴 없음');
    assert.ok((await pp.textContent('.plist100 li:nth-child(1) .dsc')).includes('복습'));
  });
  await t('핵심 패턴: 다음 날 복습 — 우리말만 보고 패턴 떠올리기(힌트=패턴), 통과하면 상자 올라감', async () => {
    // 다음 날처럼: 오늘의 패턴은 어제 것, p1·p2 복습 기한이 오늘
    await pp.evaluate(() => { const S = window.__speak, T = S.today(); for (const id of ['p1', 'p2']) S.store.pcards[id].d = T; S.store.pday.d = T - 1; S.save(); S.go('pat'); });
    assert.ok(await pp.$('#patStart'), '오늘의 새 패턴(p4~)');
    assert.ok((await pp.textContent('#patReview')).includes('(2)'));
    await pp.click('#patReview');
    let s = await step(pp);
    assert.strictEqual(s.t, 'pr');
    assert.strictEqual(await pp.textContent('.top .ttl'), '패턴 복습 1/2');
    assert.ok(!(await pp.$('.step > .patcue')), '패턴은 숨김');
    const before = (await store(pp)).pcards[s.p];
    await pp.click('.hintbox .btn');
    assert.ok(await pp.$('.hintbox .patcue .ptg'), '힌트는 패턴');
    await next(pp);
    s = await step(pp);
    const [en] = await exOf(s.p, s.e);
    const b0 = (await store(pp)).pcards[s.p].b;
    await sayInto(pp, '.step > .micwrap .mic', en);
    assert.ok((await pp.textContent('.grade')).includes('복습 통과'));
    await next(pp);
    await pp.waitForSelector('#done[data-kind="pattern"]');
    const st = await store(pp);
    assert.strictEqual(st.pcards[s.p].b, b0 + 1);
    assert.ok(st.pcards[s.p].d > (await pp.evaluate(() => window.__speak.today())));
    const other = Object.keys(st.pcards).find(k => k !== s.p && ['p1', 'p2'].includes(k));
    assert.strictEqual(st.pcards[other].n, before.n, '건너뛴 복습은 채점 안 함');
    assert.ok((await pp.textContent('#done .top .ttl')).includes('패턴 복습 마침'));
  });
  await t('핵심 패턴: 패턴 보기(예문·내 문장·지우기) → 이 패턴 연습하기, 이어서 하기 이름', async () => {
    await pp.evaluate(() => window.__speak.go('pat'));
    await pp.click('.plist100 li:nth-child(1) .dayrow');
    await pp.waitForSelector('#patd');
    assert.strictEqual(await pp.textContent('.top .ttl'), '패턴 1');
    assert.strictEqual(await pp.$$eval('#patd .sents.pex li', els => els.length), 5);
    assert.strictEqual(await pp.$$eval('#patd .sents.mine li', els => els.length), 1);
    assert.ok(await noOverflow(pp));
    await shot(pp, 'pat-detail');
    await pp.click('#patd .sents.mine .iconbtn');
    assert.strictEqual((await store(pp)).pown.length, 0);
    await pp.click('#patPractice');
    const s = await step(pp);
    assert.deepStrictEqual([s.t, s.p], ['pi', 'p1']);
    assert.ok((await pp.textContent('.pattag')).includes('패턴 1'));
    await next(pp);
    await pp.evaluate(() => window.__speak.go('home'));
    assert.ok((await pp.textContent('.resume')).includes('핵심 패턴 · 패턴 1'));
    await pp.click('#resumeBtn');
    assert.strictEqual((await step(pp)).t, 'pc');
  });
  await t('핵심 패턴: 설정 ‘하루 새 패턴’ 5개 → 오늘의 패턴 다섯·복습 함께, 미리 하기', async () => {
    await pp.evaluate(() => window.__speak.go('settings'));
    await pp.$eval('#pnew', el => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.strictEqual((await store(pp)).settings.pnew, 5);
    await pp.evaluate(() => window.__speak.go('pat'));
    assert.strictEqual(await pp.$$eval('.pattoday .prow', els => els.length), 5);
    assert.ok((await pp.textContent('.pattoday')).includes('새 패턴 5'));
    await pp.click('#patStart');
    const st = await store(pp);
    assert.deepStrictEqual([...new Set(st.ses.steps.filter(x => x.p && x.t !== 'pr').map(x => x.p))], ['p4', 'p5', 'p6', 'p7', 'p8']);
    assert.deepStrictEqual([st.pday.ids.join(), st.pday.done], ['p4,p5,p6,p7,p8', false]);
    assert.strictEqual(st.ses.steps.filter(x => x.t === 'pr').length, 1, '어제 건너뛴 복습 하나');
    // 미리 하기는 오늘의 패턴을 바꾸지 않음
    await pp.evaluate(() => { const S = window.__speak; S.store.pday.done = true; S.save(); S.go('pat'); });
    assert.ok((await pp.textContent('#patAhead')).includes('다음 5개'));
    await pp.click('#patAhead');
    const st2 = await store(pp);
    assert.deepStrictEqual([...new Set(st2.ses.steps.filter(x => x.p && x.t !== 'pr').map(x => x.p))], ['p4', 'p5', 'p6', 'p7', 'p8'], '카드가 아직 없으니 같은 다섯');
    assert.strictEqual(st2.pday.ids.join(), 'p4,p5,p6,p7,p8');
  });
  await t('핵심 패턴: 320px 넘침 없음(목록·소개·바꿔 말하기·내 문장·마침)', async () => {
    const N = await open(browser, { width: 320, height: 640 });
    await N.page.click('#tool-pat');
    assert.ok(await noOverflow(N.page), 'hub');
    await N.page.click('#patStart');
    for (const ty of ['pi', 'pc', 'ps', 'pk', 'pm']) {
      await N.page.evaluate(x => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.findIndex(y => y.t === x && y.p === 'p15'); if (S.SS.ses.i < 0) { S.SS.ses.steps.splice(1, 0, { t: x, p: 'p15', e: 0 }); S.SS.ses.i = 1; } S.go('lesson', false); }, ty);
      assert.ok(await noOverflow(N.page), ty);
    }
    await shot(N.page, 'pat-320');
    await sayInto(N.page, '.step > .micwrap .mic', "I'd appreciate it if you could call me back tomorrow");
    assert.ok(await noOverflow(N.page), 'made card');
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });
  await t('핵심 패턴: 쪽 오류 없음', async () => { assert.deepStrictEqual(P.errors, []); });
  await P.ctx.close();
  // ── 3초 즉문즉답 ──
  const Q = await open(browser);
  const qp = Q.page;
  const qStep = () => qp.evaluate(() => { const s = window.__speak.SS.ses; return s ? s.steps[s.i] : null; });
  const heardNext = (alts, delay) => qp.evaluate(([a, d]) => window.__heard.push({ alts: a, delay: d }), [alts, delay]);
  const qText = id => qp.evaluate(i => window.__speak.qOf(i), id);
  // 질문을 듣고 저절로 열린 마이크에 답하기(답이 끝나 결과가 나올 때까지)
  const answer = async (alts, delay) => { await heardNext(alts, delay); await qp.waitForSelector('.qres .qverdict', { timeout: 9000 }); };
  await t('즉문즉답: 처음 화면 도구 → 즉문즉답 화면(기록 없음·시간 버는 표현 12·질문 묶음 10)', async () => {
    assert.ok((await qp.textContent('#tool-quick')).includes('3초 안에 답 시작'));
    await qp.click('#tool-quick');
    await qp.waitForSelector('#quick');
    assert.ok(await qp.$('.qempty'));
    assert.ok(!(await qp.$('.qchart')), '기록이 없으면 그래프 없음');
    assert.strictEqual(await qp.textContent('#quickStart'), '즉문즉답 10문장 시작');
    assert.ok((await qp.textContent('.qstart')).includes('새 질문 10'));
    assert.ok((await qp.textContent('.qstart')).includes('마이크가 저절로'));
    assert.strictEqual(await qp.$$eval('.flist li', els => els.length), 12);
    assert.strictEqual(await qp.$$eval('.flist li.core', els => els.length), 5);
    assert.strictEqual(await qp.$$eval('.qgroups li', els => els.length), 10);
    assert.ok(await noOverflow(qp));
    await shot(qp, 'quick-hub-empty');
  });
  await t('즉문즉답: 준비 운동(받은 시간 버는 표현 다섯) → 질문 듣기 → 마이크가 저절로 → 3초 안 답(시간·들린 답·질문·예시 답 둘)', async () => {
    await qp.click('#quickStart');
    let s = await qStep();
    assert.strictEqual(s.t, 'qw');
    assert.strictEqual(await qp.textContent('.top .ttl'), '시간 버는 표현');
    assert.strictEqual(await qp.$$eval('.saylist .sayrow', els => els.length), 5);
    await sayInto(qp, '.saylist .sayrow:nth-child(1) .mic', 'Well, let me think.');
    assert.ok((await qp.textContent('.saylist .sayrow:nth-child(1) .sayres')).includes('100점'));
    assert.ok((await qp.textContent('#sNext')).includes('즉문즉답'));
    const st = await store(qp);
    const first = st.ses.steps[1];
    const q = await qText(first.q);
    await heardNext([q.a[0][0]], 700);
    await next(qp);
    s = await qStep();
    assert.strictEqual(s.t, 'qa');
    assert.strictEqual(await qp.textContent('.top .ttl'), '즉문즉답 1/10');
    assert.ok(!(await qp.$('.qtext .qq')), '질문 글은 숨김');
    await qp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok((await spoken(qp)).includes(q.q), '질문을 들려줌');
    const v = await qp.textContent('.qverdict');
    assert.ok(v.includes('목표 3초 안'), v);
    const sec = parseFloat(await qp.textContent('.qnum b'));
    assert.ok(sec >= 0.6 && sec <= 1.6, `답 시작 ${sec}초`);
    assert.strictEqual(await qp.$eval('.qring', el => el.dataset.st), 'good');
    assert.ok((await qp.textContent('.qres .heard')).includes(q.a[0][0].replace(/[.]$/, '')));
    assert.strictEqual(await qp.textContent('.qreveal .qq'), q.q);
    assert.strictEqual(await qp.$$eval('.qex li', els => els.length), 2);
    assert.ok(!(await qp.$('.fixbtn')), '웹 판에는 Claude에게 묻기 없음');
    const st2 = await store(qp), T = await qp.evaluate(() => window.__speak.today());
    assert.deepStrictEqual([st2.qa[q.id].n, st2.qa[q.id].ok, st2.log[T].qn, st2.log[T].qok], [1, 1, 1, 1]);
    await shot(qp, 'quick-result');
    // 예시 답 따라 말하기
    await sayInto(qp, '.qex li:nth-child(1) .mic', q.a[0][0]);
    assert.ok((await qp.textContent('.qex li:nth-child(1) .sayres')).includes('100점'));
  });
  await t('즉문즉답: 다시 답하기 → 가장 빠른 답, 시간 버는 표현으로 시작하면 알려 줌', async () => {
    await qp.click('#qAgain');
    await answer(['well let me think it was really good'], 400);
    const notes = await qp.textContent('.qnotes');
    assert.ok(notes.includes('시간 버는 표현으로 시작') && notes.includes('Well, let me think'), notes);
    assert.ok(notes.includes('2번 답함') && notes.includes('가장 빠른 답'), notes);
    const st = await store(qp), id = (await qStep()).q, T = await qp.evaluate(() => window.__speak.today());
    assert.strictEqual(st.qa[id].n, 2);
    assert.strictEqual(st.log[T].qn, 1, '하루 평균에는 처음 답만');
  });
  await t('즉문즉답: 늦게 답하면(목표 2초로 바꿔서) 몇 초 늦었는지·막히면 시간 버는 표현으로', async () => {
    await qp.evaluate(() => { window.__speak.store.settings.qsec = 2; });
    await heardNext(['it was okay'], 2500);
    await next(qp);
    await qp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    const v = await qp.textContent('.qverdict');
    assert.ok(v.includes('목표보다') && v.includes('늦었어요'), v);
    assert.strictEqual(await qp.$eval('.qring', el => el.dataset.st), 'slow');
    assert.ok((await qp.textContent('.qnotes')).includes('Well, let me think.'));
    await shot(qp, 'quick-slow');
    await qp.evaluate(() => { window.__speak.store.settings.qsec = 3; });
  });
  await t('즉문즉답: 말을 안 하면 ‘답이 들리지 않았어요’, 말하기 전에 멈추면 기록하지 않고 처음으로', async () => {
    await qp.evaluate(() => window.__heard.push({ error: 'no-speech' }));
    await next(qp);
    await qp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok((await qp.textContent('.qverdict')).includes('답이 들리지 않았어요'));
    const id = (await qStep()).q;
    assert.strictEqual((await store(qp)).qa[id].last, null);
    // 다음 질문: 마이크가 열리면 바로 멈춤
    await heardNext(['too late'], 4000);
    await next(qp);
    await qp.waitForSelector('#qAct.on', { timeout: 5000 });
    await qp.waitForTimeout(200);
    await shot(qp, 'quick-listen');
    await qp.click('#qAct');
    await qp.waitForSelector('#qAct[aria-label="질문 듣기"]', { timeout: 3000 });
    assert.ok(!(await qp.evaluate(() => (document.getElementById('toast') || {}).textContent || '')).includes('소리가 들리지'), '일부러 멈추면 안내 없음');
    assert.ok(!(await qp.$('.qres .qverdict')));
    assert.ok(!(await store(qp)).qa[(await qStep()).q], '기록 안 함');
  });
  await t('즉문즉답: 글 보기(답하는 중) → 질문 글·뜻, 결과에 ‘글을 보고 답했어요’', async () => {
    await heardNext(['yes I think so'], 1500);
    await qp.click('#qAct');                 // 질문 듣기
    await qp.waitForSelector('.qpeek', { timeout: 5000 });
    await qp.click('.qpeek');
    assert.ok(await qp.$('.qtext .qq'));
    await qp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok((await qp.textContent('.qnotes')).includes('질문 글을 보고'));
  });
  await t('즉문즉답: 나머지 → 마침(답한 질문·평균·3초 안·막대·느렸던 문장 다시) → 기록·연속 학습', async () => {
    for (let guard = 0; guard < 20 && (await qStep()).t !== 'done'; guard++) await next(qp);
    await qp.waitForSelector('#done[data-kind="quick"]');
    const txt = await qp.textContent('#done');
    assert.ok(txt.includes('답한 질문') && txt.includes('4 / 10'), txt);
    assert.ok(txt.includes('처음 답 평균') && txt.includes('3초 안에 시작'), txt);
    assert.strictEqual(await qp.$$eval('.qbars li', els => els.length), 10);
    assert.ok((await qp.textContent('.qbars')).includes('건너뜀') && (await qp.textContent('.qbars')).includes('답 없음'));
    assert.ok((await qp.textContent('#redoBtn')).includes('느렸던 1문장'), '답 없음 하나(2.6초는 지금 목표 3초 안)');
    assert.ok(await noOverflow(qp));
    await shot(qp, 'quick-done');
    const st = await store(qp), T = await qp.evaluate(() => window.__speak.today());
    assert.strictEqual(st.ses, null);
    assert.ok(st.log[T].done);
    assert.strictEqual(st.log[T].qn, 4);
    await qp.click('#quickListBtn');
    await qp.waitForSelector('#quick');
    assert.ok((await qp.textContent('.qsum')).includes('최근 7일 평균'));
    assert.ok(await qp.$('.qchart .qc-bar'), '오늘 막대');
    assert.strictEqual(await qp.$$eval('.qtable tbody tr', els => els.length), 1);
    assert.ok((await qp.textContent('.qstart')).includes('다시 해 볼 질문') === false, '느렸던 질문은 다음 날부터');
    await shot(qp, 'quick-hub');
  });
  await t('즉문즉답: 느렸던 문장 다시(준비 운동 없이), 질문 묶음 연습, 이어서 하기 이름', async () => {
    await qp.evaluate(() => window.__speak.go('quick'));
    await qp.click('.qgroups li:nth-child(4) .dayrow');
    let st = await store(qp);
    const qs = st.ses.steps.filter(x => x.t === 'qa');
    assert.strictEqual(qs.length, 10);
    assert.ok((await Promise.all(qs.map(x => qText(x.q)))).every(q => q.g === 3), '경매장에서');
    assert.strictEqual(st.ses.steps[0].t, 'qw');
    await qp.evaluate(() => window.__speak.go('home'));
    assert.ok((await qp.textContent('.resume')).includes('3초 즉문즉답 · 경매장에서'));
    await qp.evaluate(() => window.__speak.startQuick({ ids: ['q2', 'q3'], warm: false, label: '다시 하기' }));
    st = await store(qp);
    assert.deepStrictEqual([...st.ses.steps.map(x => x.t)], ['qa', 'qa', 'done']);
  });
  await t('즉문즉답: 설정(질문 수 5·목표 시간·질문 글 먼저 보기·준비 운동 끄기)', async () => {
    await qp.evaluate(() => window.__speak.go('settings'));
    await qp.$eval('#qn', el => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await qp.$eval('#qsec', el => { el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await qp.click('label[for=optQtext]');
    await qp.click('label[for=optQwarm]');
    const S = (await store(qp)).settings;
    assert.deepStrictEqual([S.qn, S.qsec, S.qtext, S.qwarm], [5, 4, true, false]);
    await qp.evaluate(() => window.__speak.go('quick'));
    assert.strictEqual(await qp.textContent('#quickStart'), '즉문즉답 5문장 시작');
    assert.ok((await qp.textContent('.qhead')).includes('4초 안에'));
    await heardNext(['fine thanks'], 300);
    await qp.click('#quickStart');
    assert.strictEqual((await qStep()).t, 'qa', '준비 운동 없이');
    assert.ok(await qp.$('.qtext .qq'), '질문 글 먼저');
    await qp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok((await qp.textContent('.qverdict')).includes('목표 4초 안'));
    await qp.evaluate(() => { const S = window.__speak.store.settings; Object.assign(S, { qn: 10, qsec: 3, qtext: false, qwarm: true }); window.__speak.save(); });
  });
  await t('즉문즉답: 320px 넘침 없음(화면·기다림·결과·마침)', async () => {
    const N = await open(browser, { width: 320, height: 640 });
    await N.page.click('#tool-quick');
    assert.ok(await noOverflow(N.page), 'hub');
    await N.page.evaluate(() => window.__heard.push({ alts: ["Well, let me think. I'd say it's attracting young fans to the sport."], delay: 600 }));
    await N.page.evaluate(() => window.__speak.startQuick({ ids: ['q91', 'q92'], warm: false }));
    await N.page.waitForSelector('#qAct.on', { timeout: 5000 });
    assert.ok(await noOverflow(N.page), 'listen');
    await N.page.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok(await noOverflow(N.page), 'result');
    await shot(N.page, 'quick-320');
    await N.page.evaluate(() => { const S = window.__speak; S.SS.ses.i = 2; S.go('lesson', false); });
    await N.page.waitForSelector('#done');
    assert.ok(await noOverflow(N.page), 'done');
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });
  await t('즉문즉답: 쪽 오류 없음', async () => { assert.deepStrictEqual(Q.errors, []); });
  await Q.ctx.close();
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
