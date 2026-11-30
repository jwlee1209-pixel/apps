// Claude 기능(목소리·음성 입력·지문 만들기·저장소)을 흉내 낸 시험
const { open, ok, eq, speech, sleep, shot, done } = require('./common');

const STUB = `(() => {
  const tlog = []; window.__tts = tlog; window.__ttsFail = null;
  const lineH = new Set();
  const tts = Object.freeze({
    speak: (what, opts) => new Promise((res, rej) => {
      const lines = typeof what === 'string' ? [{ text: what }] : what;
      tlog.push({ lines: lines.map(l => ({ text: l.text, voice: l.voice, id: l.id })), opts });
      if (window.__ttsFail) { const c = window.__ttsFail; setTimeout(() => rej({ code: c, message: c }), 5); return; }
      let i = 0;
      const step = () => { if (i >= lines.length) { res({ playedMs: 20 * lines.length }); return; } for (const h of lineH) h({ line: i, id: lines[i].id }); i++; setTimeout(step, 20); };
      step();
    }),
    add: async () => ({ playedMs: 0 }), stop: async () => {}, pause: async () => {}, resume: async () => {}, setRate: async () => {},
    active: () => false, voices: async () => ['buttery', 'airy', 'glassy', 'rounded'], languages: async () => ['en'],
    onState: () => () => {}, onLine: h => { lineH.add(h); return () => lineH.delete(h); }, onPosition: () => () => {},
  });
  const dl = { partial: new Set(), final: new Set(), state: new Set() }; let dOn = false;
  window.__dictText = '';
  const dictation = Object.freeze({
    start: opts => { window.__dictStart = opts; dOn = true; for (const h of dl.state) h({ state: 'starting' });
      setTimeout(() => { for (const h of dl.state) h({ state: 'listening' }); for (const h of dl.partial) h({ text: 'the gray' }); }, 10);
      setTimeout(() => { for (const h of dl.final) h({ text: window.__dictText }); dOn = false; for (const h of dl.state) h({ state: 'idle', reason: 'stopped' }); }, 40);
      return Promise.resolve(); },
    stop: async () => {}, active: () => dOn,
    onPartial: h => { dl.partial.add(h); return () => dl.partial.delete(h); },
    onFinal: h => { dl.final.add(h); return () => dl.final.delete(h); },
    onState: h => { dl.state.add(h); return () => dl.state.delete(h); },
  });
  window.__prompts = [];
  const sample = async (prompt, opts) => { window.__prompts.push({ prompt, opts, kind: 'text' }); await new Promise(r => setTimeout(r, 30));
    if (window.__sampleErr) throw { code: window.__sampleErr, message: 'x' };
    return { text: '뜻: 연습용 문장입니다.\\n소리: 디스 이즈가 이어집니다.' }; };
  sample.json = async (prompt, opts) => { window.__prompts.push({ prompt, opts }); await new Promise(r => setTimeout(r, 50));
    if (window.__sampleErr) throw { code: window.__sampleErr, message: 'x' };
    const k = prompt.indexOf('SENTENCES:');
    if (k >= 0) return JSON.parse(prompt.slice(k + 10)).map(x => '[Claude] ' + x);
    return window.__sampleReply; };
  sample.limits = async () => ({});
  window.__sampleReply = { title: '조교사와 출전 계획', lines: [['A', 'The colt worked well this morning.', '수말이 오늘 아침 조교를 잘했어요.'], ['B', 'Great, how did he cool out?', '좋네요, 회복은 어땠어요?'], ['A', 'He ate everything and looks bright.', '사료를 다 먹었고 생기 있어 보여요.'], ['B', "Then let's enter him next week.", '그럼 다음 주에 출전시키죠.']], q: [['When will they enter the colt?', ['Next week', 'Tomorrow', 'Next month'], 0]], n: [["let's enter him", '‘렛첸터림’처럼 이어져요']] };
  const DBK = '__fakedb';
  const dbAll = () => JSON.parse(localStorage.getItem(DBK) || '{}');
  window.__dbWrites = 0;
  const db = Object.freeze({ collection: path => ({ doc: id => ({
    get: async () => { const v = dbAll()[path + '/' + id]; return { exists: !!v, data: () => v }; },
    set: async data => { window.__dbWrites++; const a = dbAll(); a[path + '/' + id] = JSON.parse(JSON.stringify(data)); localStorage.setItem(DBK, JSON.stringify(a)); },
  }) }) });
  const user = Object.freeze({ id: async () => 'viewer-1' });
  const permissions = Object.freeze({ manage: async () => { window.__permOpened = true; }, state: async () => 'granted', request: async () => ({}) });
  const caps = { tts, dictation, sample, db, user, permissions };
  window.claude = { use: n => new Promise(r => setTimeout(() => r(caps[n] || null), 30)) };
})();`;

const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); })();
const remoteState = { v: 1, ts: 5000, set: { engine: 'device', mix: true, dvoice: '', cvoice: 'airy', speed: 1.1, auto: true, level: 1, topics: ['race'], ko: true, blocks: true },
  days: { [yesterday]: { n: 6, acc: 0.8, pairs: 12, pairsOk: 10, min: 15 } }, sessions: [{ d: yesterday, p: 'r1', acc: 0.8, n: 6, speed: 1.1, pairs: 0.83, q: 1, min: 15 }], pairs: { rl: { n: 12, ok: 10 } }, review: [], done: { r1: 1 }, gen: [] };
const seedDb = st => `if (!localStorage.getItem('__fakedb')) localStorage.setItem('__fakedb', ${JSON.stringify(JSON.stringify({ 'data/users/viewer-1/state': { state: JSON.stringify(st), ts: st.ts } }))});`;

(async () => {
  console.log('Claude 저장소에서 기록 불러오기');
  const { browser, page, errors } = await open({ init: seedDb(remoteState) + STUB });
  await page.waitForFunction(() => document.querySelector('.ladder__num').textContent === '1.10×', null, { timeout: 5000 }).catch(() => {});
  eq(await page.textContent('.ladder__num'), '1.10×', '다른 기기 기록(빠르기 1.10×)을 가져옴');
  ok((await page.textContent('.stats')).includes('1일'), '어제 훈련이 이어짐');
  ok((await page.textContent('.foot')).includes('Claude 계정에 저장'), '기록은 Claude 계정에');
  ok(await page.isVisible('.mode:has-text("새 지문 만들기")'), '새 지문 만들기 보임');
  ok((await page.textContent('.foot')).includes('Claude 목소리로 들려 드립니다'), '아티팩트에서는 설정하지 않아도 처음부터 Claude 목소리(연음이 자연스럽게)');
  await shot(page, 'claude-home-390');

  console.log('설정: Claude 목소리');
  await page.click('.mode:has-text("설정")');
  await page.click('.seg button:has-text("Claude 목소리")');
  eq(await page.$$eval('select option', os => os.map(o => o.value)), ['airy', 'rounded', 'glassy', 'buttery'], 'Claude 목소리 넷');
  await page.click('button:has-text("목소리 들어 보기")');
  await sleep(50);
  let t = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
  eq([t.lines[0].text, t.lines[0].voice, t.opts.language, t.opts.rate], ['This is how I sound at your current speed.', 'airy', 'en', 1.1], 'speak(줄, {language: en, rate})');
  await page.click('button:has-text("권한 보기")');
  ok(await page.evaluate(() => window.__permOpened === true), '권한 창 열기');
  ok(!(await page.$('button:has-text("기록 파일로 저장")')) && !!(await page.$('button:has-text("기록 불러오기")')), '아티팩트 판: 저장은 Claude 계정에, 웹 주소 판 기록은 불러오기로');
  {
    const fs = require('fs'), f = require('path').join(require('./common').SHOTS, 'web-records.json');
    fs.writeFileSync(f, JSON.stringify({ v: 1, ts: 1, set: { speed: 1 }, days: { '2026-11-20': { n: 7, acc: 0.8, pairs: 0, pairsOk: 0, min: 12 } }, sessions: [], pairs: {}, review: [], done: {}, gen: [], subs: {}, links: { cv: { n: 4, acc: 0.75 } } }));
    await page.setInputFiles('input[aria-label="기록 파일"]', f);
    await page.waitForFunction(() => /기록을 불러와/.test(document.querySelector('#toast').textContent));
    ok(await page.evaluate(() => window.__ear.S.days['2026-11-20'] && window.__ear.S.days['2026-11-20'].n === 7 && window.__ear.S.links.cv.n === 4), '웹 주소 판 기록 파일을 불러와 합침(날짜·연음 기록)');
  }
  await shot(page, 'claude-settings-390');
  await page.click('.x');

  console.log('오늘의 훈련(Claude 목소리)');
  const n0 = (await speech(page)).length;
  await page.click('.go');
  await page.waitForSelector('.choice');
  for (let i = 0; i < 12; i++) {
    await sleep(10);
    const last = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
    const word = last.lines[0].text;
    if (i === 0) ok(['airy', 'rounded', 'glassy', 'buttery'].includes(last.lines[0].voice), 'Claude 목소리로 낱말을 들려줌');
    await page.click(`.choice:text-is("${word}")`);
    if (i === 0) {
      await page.click('button:has-text("두 낱말 비교")');
      await sleep(30);
      const cmp = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
      eq(cmp.lines.length, 2, '두 낱말 비교는 한 번에 두 줄');
    }
    await page.click(`button.btn.pri:has-text("${i === 11 ? '마치기' : '다음'}")`);
  }
  await page.waitForSelector('textarea');
  ok((await page.textContent('.kicker')).startsWith('2단계 연음'), '2단계 연음');
  for (let i = 0; i < 4; i++) {
    await sleep(10);
    const last = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
    await page.fill('textarea', last.lines[0].text);
    await page.press('textarea', 'Enter');
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(() => /3단계 받아쓰기/.test(document.querySelector('.kicker').textContent));
  for (let i = 0; i < 6; i++) {
    await sleep(10);
    const last = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
    await page.fill('textarea', last.lines[0].text);
    await page.press('textarea', 'Enter');
    await page.keyboard.press('Enter');
  }
  console.log('따라 말하기(음성 입력)');
  await page.waitForSelector('button:has-text("따라 말하기")');
  const sent = await page.textContent('.card p.en');
  await page.evaluate(s => { window.__dictText = s; }, sent);
  await page.click('button:has-text("따라 말하기")');
  await page.waitForSelector('.score');
  eq(await page.textContent('.score'), '100%', '말한 문장을 채점');
  eq(await page.evaluate(() => window.__dictStart), { language: 'en' }, '영어로 받아 적기');
  await shot(page, 'claude-shadow-390');
  await page.click('button.btn.pri:has-text("다음 문장")');
  await page.evaluate(() => { window.__dictText = 'something else entirely'; });
  await page.click('button:has-text("따라 말하기")');
  await page.waitForSelector('.score');
  ok(+(await page.textContent('.score')).replace('%', '') < 30, '다르게 말하면 낮은 점수');
  await page.click('button.btn.pri:has-text("다음 문장")');
  for (let i = 2; i < 6; i++) { await page.click('button:has-text("따라 했어요")'); await page.click(`button.btn.pri:has-text("${i === 5 ? '마치기' : '다음 문장'}")`); }
  console.log('통으로 듣기(Claude 목소리, 한 번에)');
  await page.waitForSelector('.opt');
  await sleep(200);
  t = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
  eq(t.lines.map(l => l.id), ['0', '1', '2', '3', '4', '5'], '여섯 줄을 한 번의 speak로');
  ok(t.lines[0].voice !== t.lines[1].voice && t.lines[0].voice === t.lines[2].voice, `A·B 목소리 번갈아(${t.lines.map(l => l.voice).join(',')})`);
  eq(t.opts.rate, 1.2, '0.1 빠르게(1.20)');
  eq((await speech(page)).length, n0, '기기 목소리는 쓰지 않음');
  await page.click('.opt:has-text("She ate well and looks happy")');
  await page.click('.opt:has-text("Jog one mile and walk")');
  await page.click('button.btn.pri:has-text("마치기")');
  await page.waitForSelector('.big');
  eq(await page.textContent('.big'), '100%', '받아쓰기 100%');
  ok((await page.textContent('.card')).includes('1.15×'), '1.15×로 빨라짐');
  await page.click('button:has-text("처음 화면으로")');

  console.log('Claude 목소리를 못 쓸 때');
  await page.click('.mode:has-text("받아쓰기")');
  await page.click('.item:has-text("마방의 아침")');
  await page.waitForSelector('textarea');
  await sleep(50);
  const d0 = (await speech(page)).length;
  await page.evaluate(() => { window.__ttsFail = 'rate_limited'; });
  await page.click('.btn.play');
  await sleep(80);
  eq((await speech(page)).length, d0 + 1, '횟수 제한이면 이번만 기기 목소리로');
  ok((await page.textContent('#toast')).includes('기기 목소리'), '알림: 기기 목소리로 들려 드립니다');
  await page.evaluate(() => { window.__ttsFail = 'not_granted'; document.querySelector('#toast').hidden = true; });
  await page.click('.btn.play');
  await sleep(80);
  eq((await speech(page)).length, d0 + 1, '꺼 두었으면 다른 목소리로 대신 말하지 않음');
  ok((await page.textContent('#toast')).includes('Claude 목소리가 꺼져'), '알림: 꺼져 있음, 설정 안내');
  await page.evaluate(() => { window.__ttsFail = null; });
  await page.click('.x'); await page.click('.x');

  console.log('저절로 고른 Claude 목소리를 허락하지 않으면');
  {
    const b3 = await open({ init: STUB });
    const p3 = b3.page;
    await p3.waitForFunction(() => window.__ear.A.tts, null, { timeout: 5000 });
    await p3.evaluate(() => { window.__ttsFail = 'not_granted'; });
    await p3.click('.mode:has-text("연음")');
    await p3.click('.item:has-text("t·d·s + you")');
    await p3.waitForSelector('.lex');
    const s3 = (await speech(p3)).length;
    await p3.click('button[aria-label="did you 이어서 듣기"]');
    await sleep(150);
    eq((await speech(p3)).slice(s3).map(x => x.text), ['did you'], '말없이 기기 목소리로 대신 들려줌');
    await p3.evaluate(() => { window.__ttsFail = null; });
    const t3 = (await p3.evaluate(() => window.__tts.length));
    await p3.click('button[aria-label="did you 이어서 듣기"]');
    await sleep(150);
    eq(await p3.evaluate(n => window.__tts.length - n, t3), 0, '그 뒤로는 기기 목소리(설정에서 Claude 목소리를 고르면 다시)');
    eq(b3.errors, [], '페이지 오류 없음');
    await b3.browser.close();
  }

  console.log('새 지문 만들기');
  await page.click('.mode:has-text("새 지문 만들기")');
  await page.click('.seg button:has-text("직접 적기")');
  await page.fill('#gen-topic', '조교사와 출전 계획 통화');
  await page.click('button:has-text("만들기")');
  await page.waitForSelector('button:has-text("이 지문으로 오늘의 훈련")');
  const pr = await page.evaluate(() => window.__prompts[window.__prompts.length - 1]);
  ok(pr.prompt.includes('조교사와 출전 계획 통화') && pr.prompt.includes('Reply with only JSON'), '주제와 JSON 모양을 담아 부탁');
  eq(pr.opts.modelTier, 'default', '보통 모델');
  ok((await page.textContent('main')).includes('조교사와 출전 계획(기초, 4문장)'), '만든 지문 요약');
  await shot(page, 'claude-gen-390');
  await page.click('button:has-text("받아쓰기만")');
  await page.waitForSelector('textarea');
  await sleep(30);
  t = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
  eq(t.lines[0].text, 'The colt worked well this morning.', '만든 지문의 첫 문장');
  await page.click('.x');
  await page.evaluate(() => { window.__sampleErr = 'rate_limited'; });
  await page.click('button:has-text("만들기")');
  await page.waitForSelector('main p[style*="miss"]');
  ok((await page.textContent('main')).includes('잠시 뒤에 다시'), '횟수 제한 안내');
  await page.evaluate(() => { window.__sampleErr = null; window.__sampleReply = 'not json'; });
  await page.click('button:has-text("만들기")');
  await page.waitForFunction(() => document.querySelector('main').textContent.includes('알맞은 모양'));
  ok(true, '모양이 틀린 답 안내');
  await page.click('.x');
  await page.click('.mode:has-text("받아쓰기")');
  ok(await page.isVisible('.tag:has-text("내가 만든 지문")'), '지문 목록에 내가 만든 지문');
  await page.click('.x');

  console.log('자막 풀이(Claude)');
  const srtPath = require('path').join(require('./common').SHOTS, 'small.srt');
  require('fs').writeFileSync(srtPath, '1\n00:00:01,000 --> 00:00:02,500\nWe should get going before it rains.\n\n2\n00:00:03,000 --> 00:00:04,500\nGrab your umbrella just in case.\n');
  await page.click('.mode:has-text("자막으로 연습")');
  await page.setInputFiles('input[type=file] >> nth=0', srtPath);
  await page.click('button:has-text("처음부터 시작")');
  await page.waitForSelector('.plist');
  await page.waitForFunction(() => [...document.querySelectorAll('.prow .pko')].every(p => p.textContent.startsWith('[Claude]')), null, { timeout: 5000 });
  eq(await page.textContent('.pstat'), '해석: Claude 번역 2문장', '구간 미리 보기: 두 문장의 자막과 Claude 번역을 한눈에');
  await shot(page, 'claude-subs-preview-390');
  await page.click('button:has-text("받아쓰기 시작")');
  await page.waitForSelector('textarea');
  await sleep(30);
  t = await page.evaluate(() => window.__tts[window.__tts.length - 1]);
  eq(t.lines[0].text, 'We should get going before it rains.', '영상 없이 Claude 목소리로 자막 읽기');
  await page.fill('textarea', 'we should get going before it rains');
  await page.press('textarea', 'Enter');
  await page.waitForFunction(() => document.querySelector('.ko') && document.querySelector('.ko').textContent.includes('[Claude] We should get going before it rains.'));
  eq(await page.textContent('.ko .mtsrc'), 'Claude 번역', '우리말 자막이 없으면 Claude 가 번역(출처 표시)');
  const tp = await page.evaluate(() => window.__prompts.filter(x => x.prompt.includes('SENTENCES:')).pop());
  ok(tp && JSON.parse(tp.prompt.slice(tp.prompt.indexOf('SENTENCES:') + 10)).length === 2, '구간의 두 문장을 한 번에 번역 부탁');
  await page.click('button:has-text("Claude 풀이")');
  await page.waitForSelector('.note:has-text("뜻:")');
  const ep = await page.evaluate(() => window.__prompts.filter(x => x.kind === 'text').pop());
  ok(ep.prompt.includes('Line: "We should get going before it rains."') && ep.prompt.includes('Next line: "Grab your umbrella just in case."'), '풀이 부탁에 그 줄과 다음 줄');
  ok((await page.textContent('.note')).includes('소리:'), '풀이를 보여 줌');
  await shot(page, 'claude-subs-explain-390');
  await page.click('.x'); await page.click('.x');

  console.log('저장소에 쓰기');
  await sleep(1600);
  const stored = await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('__fakedb'))['data/users/viewer-1/state'].state));
  eq(stored.sessions.length, 2, '어제 + 오늘 훈련 기록');
  eq(stored.gen.length, 1, '만든 지문도 저장');
  ok(await page.evaluate(() => window.__dbWrites >= 1), `쓰기 ${await page.evaluate(() => window.__dbWrites)}번`);
  eq(errors, [], '페이지 오류 없음');
  await browser.close();

  console.log('두 기기 기록 합치기');
  const local = { ...remoteState, ts: Date.now() - 1000, set: { ...remoteState.set, speed: 0.9 }, days: { [dayStr()]: { n: 3, acc: 1, pairs: 0, pairsOk: 0, min: 5 } }, sessions: [{ d: dayStr(), p: 'r2', acc: 1, n: 3, speed: 0.9, pairs: null, q: null, min: 5 }], pairs: {}, done: { r2: 1 }, review: [{ key: 'r2#1', box: 1, due: '2099-01-01' }] };
  const initLocal = `if (!localStorage.getItem('gwi-teugi.v1')) localStorage.setItem('gwi-teugi.v1', ${JSON.stringify(JSON.stringify(local))});`;
  const b2 = await open({ init: seedDb(remoteState) + initLocal + STUB });
  await b2.page.waitForFunction(() => window.__ear.S.sessions.length === 2, null, { timeout: 5000 }).catch(() => {});
  const S2 = await b2.page.evaluate(() => window.__ear.S);
  eq(Object.keys(S2.days).sort(), [yesterday, dayStr()].sort(), '양쪽 날짜를 모두 살림');
  eq(S2.set.speed, 0.9, '설정은 더 최근 기기 것');
  eq(S2.pairs.rl, { n: 12, ok: 10 }, '소리 쌍 기록 합침');
  eq(Object.entries(S2.done).sort(), [['r1', 1], ['r2', 1]], '들은 지문 합침');
  eq(S2.review.length, 1, '복습 합침');
  await sleep(1600);
  const st2 = await b2.page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('__fakedb'))['data/users/viewer-1/state'].state));
  eq(st2.sessions.length, 2, '합친 기록을 저장소에 다시 씀');
  eq(b2.errors, [], '페이지 오류 없음');
  await b2.browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
