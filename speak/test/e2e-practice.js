// 영어 입 트기 v1.5 연습 화면 시험(Playwright, 파일 판): node test/e2e-practice.js
//  · 처음 화면 ‘오늘의 30분’(요일 주제·다섯 칸) → 칸마다 이어지는 연습, 마친 칸 표시
//  · 쉐도잉 5단계(글 없이 듣기 → 글 확인 → 다섯 번 → 보지 않고 → 바꿔 말하기·내 문장에 넣기) → 마침·듣기 이해력 기록
//  · 상황 대화(대본): 상대 말 듣기(글 가림·글 보기) → 우리말 보고 말하기 → 남은 상대 말 → 마침(해결한 업무 상황), 코치 지시문
//  · 4-3-2: 라운드 시간·길게 듣기(3초 멈춤 재기·인식기가 스스로 끊기면 다시 켬)·세 라운드 비교·기록, 1분 말하기 평가, 내 주제
//  · 이메일로 말하기(웹 판: 1분 말하기 → 내 답 → 내일 다시 말하기에 넣기) → 교정 및 반복(힌트만 보고 고쳐 말하기)
//  · 로드맵·성과지표(값·달 기록·평가 단추), 설정, 320px 넘침 없음, 쪽 오류 없음
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `영어입트기_v${pkg.appVersion}.html`);
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 4).join(' | ')); } };
const { SPEECH_MOCK, SR_MOCK } = require('./mocks');

async function open(browser, { width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'ko-KR' });
  await ctx.addInitScript(SPEECH_MOCK);
  await ctx.addInitScript(SR_MOCK);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(FILE);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const step = page => page.evaluate(() => { const s = window.__speak.SS.ses; return s ? Object.assign({ i: s.i, len: s.steps.length, kind: s.kind, blk: s.blk || '' }, s.steps[s.i]) : null; });
const heard = (page, ...alts) => page.evaluate(a => window.__heard.push(a), alts);
const store = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__speak.store)));
const toastText = page => page.evaluate(() => { const e = document.getElementById('toast'); return e ? e.textContent : ''; });
async function next(page) { await page.click('#sNext'); await page.waitForTimeout(60); }
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
async function sayInto(page, sel, ...alts) { await heard(page, ...alts); await page.click(sel); await page.waitForTimeout(200); }
const BIG_MIC = '.step > .micwrap .mic';
const home = page => page.evaluate(() => { const S = window.__speak; S.SS.ses = null; S.store.ses = null; S.save(); S.go('home', false); });
const long = (page, ...scripts) => page.evaluate(s => { window.__srLongs = s; }, scripts);
const lastSpoken = page => page.evaluate(() => (window.__speech[window.__speech.length - 1] || {}).text);

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const A = await open(browser);
  const { page } = A;

  await t('처음 화면: 오늘의 30분(요일 주제·다섯 칸·로드맵 단추) + 새 도구(쉐도잉·4-3-2·상황 대화·이메일·로드맵)', async () => {
    assert.ok(await page.$('.today30'));
    assert.strictEqual(await page.$$eval('.t30row', els => els.length), 5);
    assert.deepStrictEqual(await page.$$eval('.t30row', els => els.map(e => e.dataset.blk)), ['rev', 'shd', 'pat', 'talk', 'fix']);
    const want = await page.evaluate(() => { const S = window.__speak, d = S.weekdayOf(S.today()); return `${['일', '월', '화', '수', '목', '금', '토'][d]}요일 · ${S.WEEKDAY[d].t}`; });
    assert.ok((await page.textContent('.today30 .t30head')).includes(want), want);
    assert.ok((await page.textContent('.t30foot')).includes('마친 칸 0/5'));
    const roles = await page.evaluate(() => { const S = window.__speak; return S.WEEKDAY[S.weekdayOf(S.today())].roles.length; });
    assert.strictEqual(!!(await page.$('.t30x [data-b=role]')), roles > 0);
    for (const id of ['shadow', 'flu', 'role', 'mail', 'goal']) assert.ok(await page.$('#tool-' + id), id);
    assert.ok(await noOverflow(page));
    await shot(page, 'p-home');
  });
  await t('오늘의 30분: 복습 칸 — 복습할 것이 없으면 안내, 실전 회화 칸 — 오늘 요일 묶음의 즉문즉답(칸 이름 붙음)', async () => {
    await page.click('.t30row[data-blk=rev]');
    await page.waitForTimeout(80);
    assert.ok((await toastText(page)).includes('복습할 것이 아직 없어요'));
    await page.click('.t30row[data-blk=talk]');
    await page.waitForSelector('#lesson');
    const s = await step(page);
    assert.strictEqual(s.kind, 'quick');
    assert.strictEqual(s.blk, 'talk');
    await home(page);
  });

  await t('쉐도잉 ①: 글 없이 듣기 — 저절로 들려주고 글은 안 보임 → 들린 대로 따라 말하면 들린 낱말·가린 낱말 → 듣기 이해력 기록', async () => {
    await page.click('.t30row[data-blk=shd]');
    await page.waitForSelector('#lesson');
    const s = await step(page);
    assert.deepStrictEqual([s.t, s.h, s.kind, s.blk, s.len], ['sh1', 'h1', 'shadow', 'shd', 16]);
    assert.ok((await page.textContent('.top .ttl')).includes('① 글 없이 듣기 · 1/3'));
    await page.waitForTimeout(650);
    assert.strictEqual(await lastSpoken(page), 'What do you think we should do?');
    assert.ok(!(await page.textContent('#lesson')).includes('think we should'), '글이 보이면 안 됨');
    await sayInto(page, BIG_MIC, 'what do you think we should');
    assert.ok((await page.textContent('.shout .grade')).includes('들린 낱말 6/7 (86%)'));
    assert.strictEqual(await page.$$eval('.shmask .miss', els => els.length), 1);
    assert.strictEqual(await page.textContent('.shmask .miss'), 'd·?');
    const st = await store(page);
    assert.strictEqual(st.shd.h1.cap, 86);
    // 두 번째로 말해도 처음 기록은 그대로
    await sayInto(page, BIG_MIC, 'what do you think we should do');
    assert.strictEqual((await store(page)).shd.h1.cap, 86);
    assert.ok((await page.textContent('.shout .grade')).includes('처음 들린 낱말 6/7 (86%) · 이번 7/7'));
    assert.strictEqual(await page.$$eval('.shmask .miss', els => els.length), 0, '이번엔 다 들림');
  });
  await t('쉐도잉 ②: 글 확인 — 안 들린 낱말 표시·이어 말하는 곳·처음 들린 비율', async () => {
    await next(page);
    assert.strictEqual((await step(page)).t, 'sh2');
    assert.ok(await page.$('.scorebox .w.m-ok'));
    assert.ok(await page.$('.scorebox .w.m-miss'));
    const note = await page.textContent('.step .note');
    assert.ok(note.includes('do‿you'), note);
    assert.ok((await page.textContent('.step')).includes('처음 들었을 때 들린 낱말 86%'));
  });
  await t('쉐도잉 ③: 리듬 따라 다섯 번(점 다섯) → ④ 보지 않고(우리말만 보고) 말하기 통과', async () => {
    await next(page);
    assert.strictEqual((await step(page)).t, 'sh3');
    assert.strictEqual(await page.$$eval('.dots i', els => els.length), 5);
    for (let k = 0; k < 5; k++) await sayInto(page, BIG_MIC, 'what do you think we should do');
    assert.ok((await page.textContent('.dots')).includes('다섯 번 잘 말했어요!'));
    await next(page);
    assert.strictEqual((await step(page)).t, 'sh4');
    assert.strictEqual(await page.textContent('.koq'), '우리가 어떻게 해야 한다고 생각하세요?');
    assert.ok(!(await page.textContent('#lesson')).includes('think we should'));
    await sayInto(page, BIG_MIC, 'what do you think we should do');
    assert.ok((await page.textContent('.grade')).includes('통과 — 보지 않고 말했어요.'));
  });
  await t('쉐도잉 ⑤: 바꿔 말하기 — 말해서 넣기(틀 살림 → 내 문장에 넣기), 써서 넣기(같은 문장이면 안내), 예시 다섯, 웹 판엔 Claude 없음', async () => {
    await next(page);
    assert.strictEqual((await step(page)).t, 'sh5');
    assert.strictEqual(await page.$$eval('.qex li', els => els.length), 5);
    await sayInto(page, BIG_MIC, 'what do you think we should eat');
    assert.strictEqual(await page.textContent('.madecard .qa'), 'What do you think we should eat?');
    assert.ok((await page.textContent('.madecard .mchecks')).includes('틀을 살려 잘 바꿨어요.'));
    assert.ok(!(await page.$('.madecard .fixbtn')), '웹 판엔 Claude 다듬기 없음');
    await page.click('.madecard .btn:has-text("내 문장에 넣기")');
    assert.ok((await store(page)).mine.some(m => m.en === 'What do you think we should eat?'));
    assert.ok(await page.$('.madecard .savedline'));
    await page.click('.typein summary');
    await page.fill('#shType', 'What do you think we should do');
    await page.press('#shType', 'Enter');
    assert.ok((await page.textContent('.made .madecard >> nth=0')).includes('원래 문장과 같아요'));
    // 예시 따라 말하기
    await sayInto(page, '.qex li >> nth=0 >> .mic', 'what do you think we should buy');
    assert.ok((await page.textContent('.qex li >> nth=0 >> .sayres')).includes('점'));
    assert.strictEqual(await page.textContent('#sNext span'), '다음 문장');
  });
  await t('쉐도잉 마침: 들린 낱말·다섯 번·보지 않고·바꾼 문장 → 오늘 쉐도잉 칸 마침, 다음엔 새 문장', async () => {
    await page.evaluate(() => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.length - 1; S.go('lesson', false); });
    await page.waitForSelector('#done');
    assert.strictEqual(await page.getAttribute('#done', 'data-kind'), 'shadow');
    await shot(page, 'p-shadow-done');
    const st = await store(page);
    assert.strictEqual(st.log[await page.evaluate(() => window.__speak.today())].blk.shd, true);
    await home(page);
    assert.ok(await page.$('.t30 li.done .t30row[data-blk=shd]'));
    assert.ok((await page.textContent('.t30foot')).includes('마친 칸 1/5'));
  });

  await t('상황 대화 목록: 10가지·오늘 요일 주제·대본 단추(웹 판엔 Claude 없음)·코치 지시문(일반 소개·12가지 원칙·고쳐 쓰기·복사)', async () => {
    await page.click('#tool-role');
    await page.waitForSelector('#role');
    assert.strictEqual(await page.$$eval('.rolelist li', els => els.length), 10);
    assert.strictEqual(await page.$$eval('.rolelist [data-role]', els => els.length), 10);
    assert.ok(!(await page.$('.talkbtn')));
    const intro = await page.inputValue('#coachIntro');
    assert.ok(intro.includes('말산업 분야에서 일하며'), '공개 판은 일반 소개');
    const pf = path.join(__dirname, '..', 'private', 'personal.json');
    if (fs.existsSync(pf)) assert.notStrictEqual(intro, JSON.parse(fs.readFileSync(pf, 'utf8')).intro, '개인 소개는 아티팩트 판에만');
    const pre = await page.textContent('.coachtxt');
    assert.ok(pre.startsWith('당신은 나의 미국 영어 전문 회화 코치입니다.'));
    assert.ok(pre.includes('1. 기본적으로 영어로만 대화합니다.') && pre.includes('12. 매주 유창성, 문법, 어휘, 이해력, 의사소통 능력을 평가합니다.'));
    await page.fill('#coachIntro', '나는 말 연구자입니다.');
    assert.ok((await page.textContent('.coachtxt')).includes('나는 말 연구자입니다.'));
    assert.strictEqual((await store(page)).settings.coachIntro, '나는 말 연구자입니다.');
    await page.click('#coachCopy');
    await page.waitForTimeout(150);
    assert.ok(/복사했어요|골라 두었어요/.test(await toastText(page)));
    assert.ok(await noOverflow(page));
    await shot(page, 'p-role-hub');
  });
  await t('상황 대화 대본(조교사 통화): 내가 먼저 묻기 → 상대 말(글 가림 → 글 보기) → 남은 상대 말 → 마침(해결한 업무 상황 1/10)', async () => {
    await page.click('[data-role=r7]');
    await page.waitForSelector('#lesson');
    let s = await step(page);
    assert.deepStrictEqual([s.t, s.k, s.kind], ['rp', 0, 'role']);
    assert.ok((await page.textContent('.top .ttl')).includes('내 차례 1/3'));
    assert.strictEqual(await page.textContent('.myturn .koq'), '토요일 빠른 조교를 마친 후 말 상태는 어땠나요?');
    assert.strictEqual(await page.$$eval('.step .chat .bub', els => els.length), 0);
    await sayInto(page, BIG_MIC, "how did the colt come out of saturday's breeze");
    assert.ok((await page.textContent('.ans .grade')).includes('잘 이어 갔어요'));
    await next(page);
    s = await step(page);
    assert.strictEqual(s.k, 1);
    assert.strictEqual(await page.textContent('#sNext span'), '다음 차례');
    // 지난 차례(보임) + 이번 상대 말(가림)
    assert.ok(await page.$('.step .chat .bub.me'));
    assert.ok(await page.$('.step .chat .btxt.veil'));
    await page.waitForTimeout(350);
    assert.ok((await lastSpoken(page)).includes('a little stiff the next morning'));
    await page.click('.step .chat .btn:has-text("글 보기")');
    assert.ok(!(await page.$('.step .chat .btxt.veil')));
    await sayInto(page, BIG_MIC, 'I missed that last part. Did you say he was a little stiff on Sunday?');
    await next(page);
    await sayInto(page, BIG_MIC, 'that makes sense when would you breeze him again');
    // 남은 상대 말
    assert.ok((await page.textContent('.ans')).includes('Probably next Saturday, if he keeps moving well.'));
    assert.strictEqual(await page.textContent('#sNext span'), '마치기');
    await next(page);
    await page.waitForSelector('#done');
    const txt = await page.textContent('#done');
    assert.ok(txt.includes('‘미국 조교사와 통화’ 상황을 영어로 해결했어요!'), txt);
    assert.ok(txt.includes('1 / 10'));
    assert.ok(!(await page.$('#roleTalk')));
    const st = await store(page);
    assert.strictEqual(st.roles.r7.best, 100);
    assert.strictEqual(st.log[await page.evaluate(() => window.__speak.today())].blk.talk, true);
    await page.click('#roleList');
    await page.waitForSelector('#role');
    assert.ok((await page.textContent('.rolelist li.done')).includes('미국 조교사와 통화'));
    await home(page);
  });
  await t('상황 대화: 정답 보기 → 60점까지, 이어서 하기 이름', async () => {
    await page.evaluate(() => window.__speak.startRole('r3'));
    await page.waitForSelector('#lesson');
    await page.click('.step .btn:has-text("정답 보기")');
    assert.ok(await page.$('.ans .bub'));
    await page.evaluate(() => window.__speak.go('home'));
    assert.ok((await page.textContent('.resume')).includes('상황 대화 · 입국심사'));
    await home(page);
  });

  await t('4-3-2 목록: 라운드 시간(2:00 → 1:30 → 1:00, 길게 4·3·2분)·주제 12·오늘 요일 주제', async () => {
    await page.click('#tool-flu');
    await page.waitForSelector('#flu');
    assert.strictEqual(await page.$$eval('.flulist [data-flu]', els => els.length), 12);
    assert.ok((await page.textContent('#flu .qhead')).includes('2:00 → 1:30 → 1:00'));
    await page.click('#flu .seg [data-v=long]');
    assert.ok((await page.textContent('#flu .qhead')).includes('4:00 → 3:00 → 2:00'));
    await page.click('#flu .seg [data-v=short]');
    assert.strictEqual((await store(page)).settings.fluLen, 'short');
    const wd = await page.evaluate(() => { const S = window.__speak; return S.WEEKDAY[S.weekdayOf(S.today())].flu; });
    if (wd != null) assert.strictEqual(await page.textContent(`[data-flu=b${wd}] .dnum`), '오늘');
    await shot(page, 'p-flu-hub');
  });
  await t('4-3-2 말하기: 1차(멈춤 1번·가장 긴 멈춤) → 2차(인식기가 끊겨도 다시 켜서 이어 들음) → 3차 → 세 라운드 비교·기록', async () => {
    await long(page,
      [{ at: 400, text: 'well let me think' }, { at: 4600, text: 'a good racehorse has a strong body' }],
      [{ at: 200, text: 'a good racehorse needs' }, { at: 500, end: true }, { at: 900, text: 'a strong heart' }],
      [{ at: 300, text: 'it needs a strong heart and good legs' }]);
    await page.evaluate(() => window.__speak.go('flur', true, 'b0:5,2,2'));
    await page.waitForSelector('#flur');
    assert.strictEqual(await page.textContent('.flut'), 'What makes a good racehorse');
    assert.ok((await page.textContent('.flulbl')).includes('1차 · 0:05'));
    await page.click('#fluGo');
    await page.waitForTimeout(4000);
    assert.ok((await page.textContent('.flupause')).includes('1번'), '멈춤 세는 중');
    assert.ok((await page.textContent('.flulive')).includes('well let me think'));
    await page.waitForSelector('#fluNext', { timeout: 4000 });
    const r1 = await page.textContent('.flustats');
    assert.ok(r1.includes('0:05') && r1.includes('1번'), r1);
    assert.ok((await page.textContent('.flustage')).includes('다음은 2차 · 0:02'));
    await page.click('#fluNext');
    await page.waitForSelector('#fluNext', { timeout: 4000 });
    assert.ok((await page.textContent('.flustage details')).length > 0);
    await page.click('.flustage details summary');
    assert.strictEqual(await page.textContent('.flustage .flutext'), 'a good racehorse needs a strong heart');
    await page.click('#fluNext');
    await page.waitForSelector('#fluList', { timeout: 4000 });
    assert.ok(await page.$('#flur .cheer'));
    assert.strictEqual(await page.$$eval('.flustats thead th', els => els.length), 4);
    assert.ok((await page.textContent('#flur')).includes('1분당 3초 넘게 멈춤'));
    assert.ok(!(await page.$('#fluFix')), '교정 단추 대신 자동 평가');
    await page.waitForSelector('#flur .asbox .asscore', { timeout: 4000 });
    assert.strictEqual(await page.$$eval('#flur .asbars li', els => els.length), 3);
    assert.ok(!(await page.$('#flur .asbox .astable')), '4-3-2 안에서는 유창성 표 대신 라운드 표');
    const st = await store(page);
    assert.strictEqual(st.evals.length, 1);
    assert.deepStrictEqual([st.evals[0].task, st.evals[0].src, st.evals[0].topic], ['flu', 'rule', 'What makes a good racehorse']);
    assert.strictEqual(st.flu.length, 1);
    assert.deepStrictEqual(st.flu[0].rounds.map(r => r.pauses), [1, 0, 0]);
    assert.strictEqual(st.flu[0].rounds[0].sec, 5);
    assert.strictEqual(st.flu[0].topic, 'What makes a good racehorse');
    const starts = await page.evaluate(() => window.__srLog.filter(x => x.cont).length);
    assert.strictEqual(starts, 4, '2차에서 한 번 다시 켬');
    await shot(page, 'p-flu-done');
    await page.click('#fluList');
    await page.waitForSelector('#flu');
    assert.ok((await page.textContent('#flu .flurow')).includes('What makes a good racehorse'));
  });
  await t('1분 말하기 평가: 로드맵 단추 → 말하기 평가(주제·1분), 4-3-2 한 라운드(:초)도 그대로 — 마치면 1분당 멈춤·다시 재기', async () => {
    await page.evaluate(() => window.__speak.go('goal'));
    await page.click('#evalTalk');
    await page.waitForSelector('#assr');
    assert.ok(/^t:b\d+:60$/.test(await page.evaluate(() => history.state.a)));
    assert.strictEqual(await page.textContent('#assr .top .ttl'), '주제로 말하기');
    assert.ok((await page.textContent('#assr .flulbl >> nth=1')).includes('말할 시간 1:00'));
    assert.ok(await page.$('#asGo'));
    await long(page, [{ at: 300, text: 'the horse is very fast' }]);
    await page.evaluate(() => window.__speak.go('flur', true, 'b2:2'));
    await page.click('#fluGo');
    await page.waitForSelector('#fluList', { timeout: 5000 });
    assert.ok((await page.textContent('#flur')).includes('1분당 3초 넘게 멈춤'));
    assert.ok(await page.$('#flur .btn:has-text("다시 재기")'));
    assert.strictEqual((await store(page)).flu.length, 2);
    assert.strictEqual((await store(page)).flu[1].rounds.length, 1);
    await page.waitForSelector('#flur .asbox .asscore', { timeout: 4000 });
  });
  await t('4-3-2 내 주제: 넣기(★·내가 넣은 주제) → 그 주제로 시작 → 지우기', async () => {
    await page.evaluate(() => window.__speak.go('flu'));
    await page.click('#fluAdd');
    assert.ok((await toastText(page)).includes('영어로'));
    await page.fill('#fluNew', 'How I train my horse');
    await page.fill('#fluNewKo', '내 말 훈련법');
    await page.click('#fluAdd');
    const st = await store(page);
    assert.strictEqual(st.ftopics.length, 1);
    const id = st.ftopics[0].id;
    assert.ok((await page.textContent('#flu .flulist')).includes('내가 넣은 주제'));
    await page.click(`[data-flu=${id}]`);
    await page.waitForSelector('#flur');
    assert.strictEqual(await page.textContent('.flut'), 'How I train my horse');
    await page.goBack();
    await page.waitForSelector('#flu');
    await page.click('#flu .iconbtn[aria-label="지우기"]');
    assert.strictEqual((await store(page)).ftopics.length, 0);
    await home(page);
  });

  await t('이메일로 말하기(웹 판): 붙여 넣기 → 1분 말하기(길게 듣기) → 내 답 → 내일 다시 말하기에 넣기(교정 문장)', async () => {
    await page.click('#tool-mail');
    await page.waitForSelector('#mail');
    assert.ok(!(await page.$('#mailSum')), '웹 판엔 Claude 정리 없음');
    await page.fill('#mailText', 'Hi, could you send me the updated report by Friday? Thanks, Sam');
    await long(page, [{ at: 200, text: 'thank you for your email' }, { at: 500, text: 'I will send the report by Friday' }]);
    await page.click('#mailSpeak');
    await page.waitForTimeout(900);
    assert.ok((await page.textContent('#mail .flulive')).includes('send the report'));
    await page.click('#mailStop');
    await page.waitForSelector('#mailSave');
    assert.ok((await page.textContent('#mail .heard')).includes('Thank you for your email I will send the report by Friday.'));
    await page.click('#mailSave');
    const st = await store(page);
    assert.strictEqual(st.fixes.length, 1);
    assert.strictEqual(st.fixes[0].src, 'mail');
    assert.strictEqual(st.fixes[0].en, 'Thank you for your email I will send the report by Friday.');
    assert.ok(!JSON.stringify(st).includes('updated report'), '이메일 글은 저장하지 않음');
    assert.ok(await noOverflow(page));
    await shot(page, 'p-mail');
    await home(page);
  });
  await t('교정 및 반복 칸: 모인 교정 문장 3개 — 그때 한 말·힌트만 보고 고쳐 말하기 → 통과면 다시 안 나옴 → 마침', async () => {
    await page.evaluate(() => {
      const S = window.__speak;
      S.addFix({ said: 'I want check the horse', better: 'I want to check on the horse.', hint: 'want 뒤에는 to', why: 'want to + 동사', ko: '말 상태를 보고 싶어요.' }, 'talk');
      S.addFix({ said: 'He run very fast', better: 'He runs very fast.', hint: '3인칭 단수', why: '주어가 he면 runs' }, 'flu');
      S.save();
    });
    await page.click('.t30row[data-blk=fix]');
    await page.waitForSelector('#lesson');
    for (let k = 0; k < 3; k++) {
      const s = await step(page);
      assert.strictEqual(s.t, 'fx');
      const f = await page.evaluate(id => window.__speak.store.fixes.find(x => x.id === id), s.f), en = f.en;
      assert.ok(!(await page.textContent('.step')).includes(en), '고친 문장(다시 말할 답)은 처음에 안 보임');
      if (f.src === 'mail') {
        assert.ok(!(await page.$('.said.big')), '고칠 것 없는 답이면 그때 한 말을 보여 주지 않음');
        assert.strictEqual(await page.textContent('.step .ask'), '보지 않고 다시 말해 보세요');
        assert.ok((await page.textContent('.step .fhint')).includes('어제 이메일에 했던 답'));
      } else {
        assert.ok((await page.textContent('.said.big')).includes(f.said));
        assert.strictEqual(await page.textContent('.step .ask'), '고쳐서 다시 말해 보세요');
      }
      await sayInto(page, BIG_MIC, en.replace(/[.]$/, ''));
      assert.ok((await page.textContent('.ans .grade')).includes(f.src === 'mail' ? '통과 — 보지 않고 다시 말했어요.' : '통과 — 스스로 고쳐 말했어요.'));
      await next(page);
    }
    await page.waitForSelector('#done');
    assert.ok((await page.textContent('#done')).includes('3 / 3'));
    const st = await store(page);
    assert.ok(st.fixes.every(f => f.ok && f.n === 1));
    await page.click('#doneHome');
    assert.ok(await page.$('.t30 li.done .t30row[data-blk=fix]'));
    await page.click('.t30row[data-blk=fix]');
    await page.waitForTimeout(80);
    assert.ok(!(await page.$('#lesson')), '다시 말할 교정이 없으면 어려웠던 문장이나 안내');
  });

  await t('로드맵·성과지표: 6개월(이번 달)·지표 6(듣기 이해력 86%·실무 1/10·대화는 Claude 판 안내)·달마다 기록·하루 30분·요일', async () => {
    await home(page);
    await page.click('#goalBtn');
    await page.waitForSelector('#goal');
    assert.strictEqual(await page.$$eval('.roadmap li', els => els.length), 6);
    assert.ok((await page.textContent('.roadmap li.cur')).includes('기본 패턴 자동화'));
    assert.strictEqual(await page.$$eval('.kpi', els => els.length), 6);
    assert.strictEqual(await page.textContent('.kpi[data-kpi=listen] .kv'), '86%');
    assert.strictEqual(await page.textContent('.kpi[data-kpi=task] .kv'), '1 / 10');
    assert.strictEqual(await page.textContent('.kpi[data-kpi=pat] .kv'), '0개');
    assert.strictEqual(await page.textContent('.kpi[data-kpi=resp] .kv'), '–');
    assert.ok((await page.textContent('.kpi[data-kpi=talk]')).includes('Claude 판'));
    assert.ok((await page.textContent('.kpi[data-kpi=listen].met .kg')).includes('✓'));
    assert.ok(await page.$('.kpihist'));
    const st = await store(page);
    const mk = Object.keys(st.kpi);
    assert.strictEqual(mk.length, 1);
    assert.strictEqual(st.kpi[mk[0]].listen, 86);
    assert.ok((await page.textContent('#goal')).includes('25~30분 교정 및 반복'));
    assert.ok(await page.$('#goal .qnotes li.today'));
    assert.ok(await noOverflow(page));
    await shot(page, 'p-goal');
  });
  await t('설정: 쉐도잉 한 번에 문장 수(2~5) → 쉐도잉 짜기, 상황 대화 상대 말 글 먼저 보기', async () => {
    await page.evaluate(() => window.__speak.go('settings'));
    await page.$eval('#shn', el => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.strictEqual((await store(page)).settings.shn, 2);
    await page.check('#optTalkText');
    assert.strictEqual((await store(page)).settings.talkText, true);
    await page.evaluate(() => window.__speak.startShadow());
    const s = await step(page);
    assert.strictEqual(s.len, 11);
    assert.strictEqual(s.h, 'h2', '한 문장 했으면 다음 새 문장');
    await home(page);
    await page.evaluate(() => window.__speak.startRole('r1'));
    await page.waitForSelector('.step .chat .bub.them');
    assert.ok(!(await page.$('.step .chat .btxt.veil')), '글 먼저 보기');
    assert.ok((await page.textContent('.step .chat')).includes('주문하시겠어요?'));
    await home(page);
  });
  await t('말하기 평가 목록: 과제 넷(질문·주제·읽기·자유)·말할 시간(30초·1분·2분)·웹 판 안내(규칙 검사)', async () => {
    await home(page);
    await page.click('#tool-assess');
    await page.waitForSelector('#assess');
    assert.deepStrictEqual(await page.$$eval('.aslist [data-as]', els => els.map(e => e.dataset.as)), ['q', 't', 'r', 'f']);
    assert.ok((await page.textContent('#assess .qhead')).includes('규칙으로 찾아요'));
    await page.click('#assess .seg [data-v="30"]');
    assert.strictEqual((await store(page)).settings.asLen, 30);
    await page.click('#assess .seg [data-v="60"]');
    assert.ok(/^“.+” — /.test(await page.textContent('[data-as=q] small')));
    assert.ok(await noOverflow(page));
  });
  await t('말하기 평가(웹): 질문 → 길게 듣기(확신도·다른 후보) → 글·멈춤 표시 → 규칙 문법(고친 문장 차이·스스로 고치기) → 명료도·의심 낱말 → 고친 문장 읽기로 발음 점수 → 기록·교정 문장', async () => {
    await long(page, [
      { at: 300, interim: 'yesterday I' },
      { at: 600, text: 'yesterday I go to the farm', conf: 0.92, alts: ['yesterday I go to the farm', 'yesterday I go to the form'] },
      { at: 2400, text: 'and he have a fast horse', conf: 0.8, alts: ['and he have a fast horse', 'and he have a fast hoarse'] },
    ]);
    await page.evaluate(() => window.__speak.go('assr', true, 'q:q1:30'));
    await page.waitForSelector('#asGo');
    assert.strictEqual(await page.textContent('#assr .flut'), 'How was your weekend?');
    await page.click('#asGo');
    await page.waitForTimeout(2800);
    assert.ok((await page.textContent('#assr .flulive')).includes('fast horse'));
    await page.click('#asStop');
    await page.waitForSelector('#assr .asres', { timeout: 5000 });
    await shot(page, 'p-assess-web');
    // 글·멈춤
    const tx = await page.textContent('#assr .astext');
    assert.ok(tx.includes('yesterday I go to the farm') && tx.includes('and he have a fast horse'), tx);
    assert.ok(/1\.[5-9]초/.test(await page.textContent('#assr .astext .aspause')), '두 구간 사이 1.8초쯤 멈춤');
    assert.ok(await page.$('#assr .astext .assus'), '다른 후보와 갈린 낱말');
    // 문법(규칙)
    assert.strictEqual(await page.$$eval('#assr .assec[data-k=g] .fixitem', els => els.length), 2);
    const ins = await page.$$eval('#assr .asdiff ins', els => els.map(e => e.textContent));
    assert.deepStrictEqual(ins, ['went', 'has']);
    assert.ok((await page.textContent('#assr .assec[data-k=g]')).includes('2개를 ‘교정 및 반복’에 넣었어요'));
    // 발음: 확신도(낱말 수 가중) 0.86 → 92점
    assert.ok((await page.textContent('#assr .asbars li[data-k=p] .abline')).includes('인식 명료도 92'));
    assert.strictEqual(await page.textContent('#assr .asbars li[data-k=p] .abv'), '92');
    assert.strictEqual(await page.$$eval('#assr .asread li', els => els.length), 1);
    await sayInto(page, '#assr .asread li >> nth=0 >> .mic', 'yesterday I went to the farm and he has a fast horse');
    assert.strictEqual(await page.textContent('#assr .asbars li[data-k=p] .abv'), '97', '명료도 40 + 읽기 60');
    assert.ok((await page.textContent('#assr .asbars li[data-k=p] .abline')).includes('읽기 100'));
    // 유창성 표
    assert.strictEqual(await page.$$eval('#assr .astable tbody tr', els => els.length), 6);
    const st = await store(page);
    const e = st.evals[st.evals.length - 1];
    assert.deepStrictEqual([e.task, e.src, e.topic, e.e, e.p], ['q', 'rule', 'How was your weekend?', 2, 97]);
    assert.ok(e.x.includes('fast horse') && e.g < 100 && e.f >= 0);
    assert.ok(st.fixes.some(f => f.src === 'eval' && f.en === 'I went'));
    assert.ok(await noOverflow(page));
  });
  await t('말하기 평가(웹): 소리 내어 읽기 — 정해진 글과 낱말마다 맞춰 발음 점수, 문법은 보지 않음 / 들린 말이 없으면 다시', async () => {
    await long(page, [{ at: 300, text: 'nice to meet you' }, { at: 900, text: 'how are you doing' }, { at: 1500, text: "I'm doing well thanks" }]);
    await page.evaluate(() => window.__speak.go('assr', true, 'r:1-1.1-2.1-4'));
    await page.waitForSelector('#asGo');
    assert.ok((await page.textContent('#asGo')).includes('읽기 시작'));
    await page.click('#asGo');
    await page.waitForTimeout(1800);
    assert.strictEqual(await page.textContent('#asStop'), '다 읽었어요');
    await page.click('#asStop');
    await page.waitForSelector('#assr .asres', { timeout: 5000 });
    assert.strictEqual(await page.textContent('#assr .asbars li[data-k=g] .abv'), '–');
    assert.strictEqual(await page.textContent('#assr .asbars li[data-k=p] .abv'), '100');
    assert.ok(!(await page.$('#assr .assec[data-k=g]')));
    assert.ok(await page.$('#assr .assec[data-k=p] .scorebox .w.m-ok'));
    const e = (await store(page)).evals.slice(-1)[0];
    assert.deepStrictEqual([e.task, e.src, e.g, e.p], ['r', 'read', null, 100]);
    // 들린 말이 없으면
    await long(page, []);
    await page.evaluate(() => window.__speak.go('assr', true, 'f::30'));
    await page.click('#asGo');
    await page.waitForTimeout(300);
    await page.click('#asStop');
    await page.waitForSelector('#assr .note.warn');
    assert.ok((await page.textContent('#assr .note.warn')).includes('들린 말이 없어요'));
  });
  await t('말하기 평가 기록: 점수 변화 그래프(세 선·끝 이름표·숫자로 보기)·최근 평가(말한 글), 로드맵의 말하기 평가 점수·달 기록', async () => {
    await page.evaluate(() => window.__speak.go('assess'));
    await page.waitForSelector('#assess .achart');
    assert.strictEqual(await page.$$eval('#assess .achart .ac-line', els => els.length), 3);
    assert.ok((await page.$$eval('#assess .achart .ac-lab', els => els.map(e => e.textContent))).some(x => x.startsWith('유창성')));
    assert.strictEqual(await page.$$eval('#assess .achart .qtable tbody tr', els => els.length), 4);
    assert.strictEqual(await page.$$eval('#assess .aslog li', els => els.length), 4);
    await page.click('#assess .aslog li >> nth=0 >> summary');
    assert.ok((await page.textContent('#assess .aslog li >> nth=0')).includes('nice to meet you'), '새것이 위');
    await page.evaluate(() => window.__speak.go('goal'));
    await page.waitForSelector('#goalEval .achart');
    assert.ok((await page.textContent('#goalEval')).includes('최근 30일 4번 평균'));
    const st = await store(page);
    const mk = Object.keys(st.kpi).sort().pop();
    assert.strictEqual(st.kpi[mk].ev.n, 4);
    assert.ok((await page.textContent('.kpihist')).includes('말하기 평가'));
    assert.ok(await noOverflow(page));
    await shot(page, 'p-assess-goal');
  });
  await t('쪽 오류 없음(연습 화면 흐름)', async () => { assert.deepStrictEqual(A.errors, []); });
  await A.ctx.close();

  await t('320px: 넘침 없음(오늘의 30분·쉐도잉 ①⑤·4-3-2·상황 대화·이메일·로드맵)', async () => {
    const N = await open(browser, { width: 320, height: 640 });
    const p = N.page;
    const check = async name => { assert.ok(await noOverflow(p), name); };
    await check('처음 화면');
    await p.evaluate(() => window.__speak.startShadow());
    await check('쉐도잉 ①');
    await p.evaluate(() => { const S = window.__speak; S.SS.ses.i = 4; S.go('lesson', false); });
    await check('쉐도잉 ⑤');
    await home(p);
    await p.evaluate(() => window.__speak.go('flu'));
    await check('4-3-2 목록');
    await p.evaluate(() => window.__speak.go('flur', true, 'b1'));
    await check('4-3-2 준비');
    await p.evaluate(() => window.__speak.go('role'));
    await check('상황 대화 목록');
    await p.evaluate(() => window.__speak.startRole('r7'));
    await check('상황 대화 대본');
    await home(p);
    await p.evaluate(() => window.__speak.go('mail'));
    await check('이메일');
    await p.evaluate(() => window.__speak.go('goal'));
    await check('로드맵');
    await p.evaluate(() => window.__speak.go('assess'));
    await check('말하기 평가 목록');
    await p.evaluate(() => window.__speak.go('assr', true, 'r:2-1.2-2'));
    await check('읽기 준비');
    await shot(p, 'p-goal-320');
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });
  await browser.close();
  console.log(fails ? `\n${fails} 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
