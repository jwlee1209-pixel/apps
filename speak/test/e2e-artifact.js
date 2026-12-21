// 영어 입 트기 Claude 아티팩트 판 시험(Playwright): node test/e2e-artifact.js
//  · claude.use 를 흉내 낸다: Claude 목소리(tts)·Claude 음성 입력(dictation)·Claude 저장소(db, user)·권한·다운로드
//  · 아티팩트 틀처럼 마이크를 막는다(document.featurePolicy): 녹음(억양 곡선)은 웹 판 안내로
//  · Claude 목소리로 자동 듣기 → Claude 음성 입력으로 채점(말이 멈추면 저절로 끝) → 기록이 Claude 저장소에 → 다른 기기에서 이어짐·합침
//  · Claude 목소리가 쉬어야 하면 기기 목소리로, 꺼 두었으면 대신 읽지 않음 · 음성 입력 거절 → 스스로 확인 · Claude 기능이 없는 화면(휴대폰 앱)
//  · 핵심 패턴: 내 문장을 Claude에게 다듬기(sample) → 고친 문장 저장 → Claude 저장소, 허락하지 않으면 단추 숨김
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const { SPEECH_MOCK } = require('./mocks');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FILE = 'file://' + path.join(__dirname, '..', 'dist', 'artifact', 'index.html');
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 4).join(' | ')); } };
const CLAUDE_MOCK = `(() => {
  const log = { tts: [], dictStarts: [], db: [], dl: null };
  window.__claudeLog = log;
  window.__dictQueue = [];
  window.__dbDocs = window.__dbDocs || {};
  const tts = Object.freeze({
    speak(what, opts) {
      const lines = typeof what === 'string' ? [{ text: what }] : what;
      log.tts.push({ text: lines.map(l => l.text).join(' '), voice: lines[0] && lines[0].voice, opts: opts || {} });
      if (window.__ttsFail) return Promise.reject({ code: window.__ttsFail, message: 'mock' });
      return new Promise(res => setTimeout(() => res({ playedMs: 1500 }), 30));
    },
    add() { return Promise.resolve({ playedMs: 0 }); }, stop() { return Promise.resolve(); }, pause() { return Promise.resolve(); }, resume() { return Promise.resolve(); },
    setRate() { return Promise.resolve(); }, active() { return false; }, voices() { return Promise.resolve(['buttery', 'airy', 'glassy', 'rounded']); },
    onState() { return () => {}; }, onLine() { return () => {}; }, onPosition() { return () => {}; },
  });
  const H = { p: new Set(), f: new Set(), s: new Set() };
  let state = 'idle', cur = null;
  const emit = (set, e) => { for (const h of [...set]) h(e); };
  const setState = (s, reason) => { state = s; emit(H.s, reason ? { state: s, reason } : { state: s }); };
  const dict = Object.freeze({
    start(opts) {
      log.dictStarts.push(opts || {});
      const item = window.__dictQueue.shift() || { partials: [], final: '' };
      setState('starting');
      if (item.error) { setTimeout(() => setState('idle', item.error), 5); return Promise.reject({ code: item.error, message: 'mock' }); }
      return new Promise(res => setTimeout(() => {
        setState('listening'); res(); cur = item;
        let t = 20 + (item.delay || 0);   // delay: 말을 시작하기까지(즉문즉답 시간 재기)
        for (const p of item.partials || []) { setTimeout(() => { if (cur === item) emit(H.p, { text: p }); }, t); t += 40; }
        // 길게 듣기: finals(정해진 때에 굳은 말), idleAt(그때 음성 입력이 스스로 멈춤 → 앱이 ‘다시 켜기’)
        for (const f of item.finals || []) setTimeout(() => { if (cur === item) { emit(H.p, { text: '' }); emit(H.f, { text: f.text }); } }, 20 + f.at);
        if (item.idleAt) setTimeout(() => { if (cur === item) { cur = null; setState('idle', item.idleReason || 'silence'); } }, 20 + item.idleAt);
      }, 10));
    },
    stop() {
      if (state === 'idle') return Promise.resolve();
      setState('finishing');
      return new Promise(res => setTimeout(() => {
        const it = cur; cur = null;
        if (it && it.final) { emit(H.p, { text: '' }); emit(H.f, { text: it.final }); }
        setState('idle', 'stopped'); res();
      }, 20));
    },
    active() { return state !== 'idle'; },
    onPartial(h) { H.p.add(h); return () => H.p.delete(h); },
    onFinal(h) { H.f.add(h); return () => H.f.delete(h); },
    onState(h) { H.s.add(h); if (state !== 'idle') setTimeout(() => h({ state }), 0); return () => H.s.delete(h); },
  });
  const docs = window.__dbDocs;
  const mkDoc = p => Object.freeze({
    id: p.split('/').pop(), path: p,
    get() { log.db.push(['get', p]); const d = docs[p]; return Promise.resolve(Object.freeze({ id: p.split('/').pop(), exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } })); },
    set(data) { log.db.push(['set', p]); docs[p] = JSON.parse(JSON.stringify(data)); return Promise.resolve(); },
    update(data) { Object.assign(docs[p], data); return Promise.resolve(); },
    delete() { delete docs[p]; return Promise.resolve(); },
    onSnapshot() { return () => {}; },
  });
  const db = Object.freeze({
    doc: p => mkDoc(p),
    collection: c => { if (c.split('/').length % 2 === 0) throw new TypeError('collection path parity'); return Object.freeze({ path: c, doc: id => mkDoc(c + '/' + id) }); },
  });
  const user = Object.freeze({ id: () => Promise.resolve('u1'), me: () => Promise.resolve({ id: 'u1' }), isOwner: () => Promise.resolve(true), canEdit: () => Promise.resolve(true), can: () => Promise.resolve(true) });
  const permissions = Object.freeze({ state: () => Promise.resolve('granted'), request: () => Promise.resolve({}), manage: () => Promise.resolve() });
  const downloads = Object.freeze({ save: r => { log.dl = { filename: r.filename, data: String(r.data) }; return Promise.resolve({ status: 'saved' }); } });
  // Claude에게 묻기(sample): 내 문장 다듬기. ‘can talk’ 이 들어 있으면 고쳐 주고, 아니면 그대로 좋다고
  log.sample = [];
  log.sampleText = [];
  // 상황 대화: 주고받은 차례(assistant 수)에 따라 상대 말
  const LINES = ['Hi! Thanks for calling. How can I help you today?', 'I see. Could you tell me a little more about that?', 'That sounds good. Is there anything else?', 'Great. Talk to you soon!'];
  const sample = function (input, opts) {
    log.sampleText.push({ input: JSON.parse(JSON.stringify(input)), opts: opts || {} });
    if (window.__sampleFail) return Promise.reject({ code: window.__sampleFail, message: 'mock' });
    const n = Array.isArray(input) ? input.filter(m => m.role === 'assistant').length : 0;
    return new Promise(res => setTimeout(() => res({ text: LINES[n % LINES.length], truncated: false, modelTierApplied: 'quick' }), 40));
  };
  const later = v => new Promise(res => setTimeout(() => res(v), 60));
  sample.json = (input, opts) => {
    log.sample.push({ input: String(input), opts: opts || {} });
    if (window.__sampleFail) return Promise.reject({ code: window.__sampleFail, message: 'mock' });
    const s = String(input);
    if (s.includes('expert English speaking examiner')) {
      const mt = /Transcript: "([^"]*)"/.exec(s), tx = mt ? mt[1] : '';
      const said = (tx.charAt(0).toUpperCase() + tx.slice(1)).replace(/\\blace\\b/g, 'race') + '.';
      const errors = [];
      if (/need strong heart/.test(tx)) errors.push({ said: 'need strong heart', better: 'needs a strong heart', type: '주어-동사 일치', hint: '주어가 하나일 때 동사 모양은?', why: '주어가 하나면 needs, 셀 수 있는 명사 앞엔 a', major: true });
      if (/I go to the farm yesterday/i.test(tx)) errors.push({ said: 'I go', better: 'I went', type: '시제', hint: '언제 일인지 보세요.', why: '어제 일은 과거형으로 말해요.', major: true });
      const corrected = said.replace('need strong heart', 'needs a strong heart').replace('I go to the farm yesterday', 'I went to the farm yesterday');
      return later({ said, misheard: /\\blace\\b/.test(tx) ? [{ heard: 'lace', meant: 'race' }] : [], corrected, errors, good: '하고 싶은 말을 끝까지 했어요.', tip: '지난 일은 과거형으로 말해 봐요.', level: 'B1' });
    }
    if (s.includes('spoken role-play conversation')) return later({ task: true, good: '질문을 잘 이어 갔어요.', fixes: [{ said: 'I want check the colt', hint: 'want 뒤에 무엇이 와야 할까요?', better: 'I want to check on the colt.', why: 'want 뒤에는 to와 동사가 와요.' }], next: 'Could you keep me posted? — 계속 알려 주시겠어요?' });
    if (s.includes('4-3-2 speaking exercise')) return later({ good: '주제를 끝까지 설명했어요.', fixes: [{ said: 'a good racehorse need strong heart', hint: '주어가 하나일 때 동사 모양은?', better: 'A good racehorse needs a strong heart.', why: '주어가 하나면 needs, 셀 수 있는 명사 앞엔 a' }], model: 'A good racehorse needs a strong heart, good legs and a calm mind.' });
    if (s.includes('practice speaking a reply to this work email')) return later({ summary: ['금요일까지 자료를 요청'], points: ['금요일까지 보낸다고 답하기'], phrases: [{ en: 'I will get it to you by Friday.', ko: '금요일까지 보내 드릴게요.' }] });
    if (s.includes('practiced replying to a work email out loud')) return later({ fixes: [{ said: 'I will send report Friday', hint: '관사와 전치사', better: 'I will send the report by Friday.', why: 'the report, by Friday' }], better: 'Thanks for your email. I will send the numbers by Friday.', ko: '메일 고마워요. 금요일까지 보내 드릴게요.' });
    if (s.includes('write 5 follow-up questions')) return later([{ q: 'Can you send it earlier?', ko: '더 일찍 보낼 수 있나요?' }, { q: 'Who else should get a copy?', ko: '누가 더 받아야 하나요?' }, { q: 'Will it include the new data?', ko: '새 자료도 들어가나요?' }, { q: 'Do you need anything from me?', ko: '저한테 필요한 게 있나요?' }, { q: 'Shall we meet next week?', ko: '다음 주에 만날까요?' }]);
    const sv = /The learner's new sentence \\([^)]*\\): "([^"]*)"/.exec(s);
    if (sv) return later(/eat/i.test(sv[1]) ? { ok: true, fixed: 'What do you think we should eat?', why: '틀을 살려 자연스러워요.', ko: '우리가 뭘 먹어야 한다고 생각하세요?' } : { ok: false, fixed: 'What do you think we should buy?', why: '고쳤어요.', ko: '뭘 사야 할까요?' });
    const qa = /The learner's spoken answer \\([^)]*\\): "([^"]*)"/.exec(String(input));
    if (qa) return new Promise(res => setTimeout(() => res(/horse research/i.test(qa[1])
      ? { ok: false, better: 'I work in horse industry research.', why: 'work in 뒤에 분야 이름을 쓰면 자연스러워요.', ko: '말산업 연구 분야에서 일해요.' }
      : { ok: true, better: qa[1], why: '자연스러운 답이에요.', ko: '좋은 답' }), 60));
    const m = /The learner's sentence \\([^)]*\\): "([^"]*)"/.exec(String(input)), said = m ? m[1] : '';
    return new Promise(res => setTimeout(() => res(/can talk/i.test(said)
      ? { ok: false, fixed: 'I was wondering if we could talk later.', why: 'was wondering if 뒤에는 could가 자연스러워요.', ko: '나중에 이야기할 수 있을까 해서요.' }
      : { ok: true, fixed: said.replace(/^i /, 'I '), why: '자연스러운 문장이에요.', ko: '좋은 문장' }), 60));
  };
  sample.limits = () => Promise.resolve({ maxPromptBytes: 262144 });
  const caps = { tts, dictation: dict, db, user, permissions, downloads, sample: Object.freeze(sample) };
  window.claude = Object.freeze({ use: n => new Promise(res => setTimeout(() => res((window.__capsOff || []).includes(n) ? null : caps[n] || null), 40)) });
  // 아티팩트 틀처럼 마이크 막기
  try { Object.defineProperty(document, 'featurePolicy', { configurable: true, value: { allowsFeature: f => f !== 'microphone' } }); } catch (e) {}
  try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {}
})();`;
async function open(browser, { pre = '', width = 390, height = 844, ctx: oldCtx } = {}) {
  const ctx = oldCtx || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'ko-KR' });
  if (!oldCtx) {
    if (pre) await ctx.addInitScript(pre);
    await ctx.addInitScript(SPEECH_MOCK);
    await ctx.addInitScript(CLAUDE_MOCK);
  }
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(FILE);
  await page.waitForSelector('#home');
  await page.waitForFunction(() => window.__speak.CL.dictReady && window.__speak.CL.ttsReady && window.__speak.DB.state !== 'wait');
  await page.waitForTimeout(250);
  return { ctx, page, errors };
}
const step = page => page.evaluate(() => { const s = window.__speak.SS.ses; return s ? Object.assign({ i: s.i, len: s.steps.length }, s.steps[s.i]) : null; });
const jumpTo = (page, type) => page.evaluate(ty => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.findIndex(x => x.t === ty); S.go('lesson', false); }, type);
const lastTts = page => page.evaluate(() => window.__claudeLog.tts[window.__claudeLog.tts.length - 1]);
const store = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__speak.store)));
const remote = page => page.evaluate(() => { const d = window.__dbDocs['data/users/u1/state']; return d ? { ts: d.ts, state: JSON.parse(d.state) } : null; });
async function dictate(page, sel, final, partials) {
  await page.evaluate(([f, p]) => window.__dictQueue.push({ partials: p || [f.toLowerCase()], final: f }), [final, partials]);
  await page.click(sel);
  await page.waitForFunction(() => !window.__speak.MIC.on, null, { timeout: 8000 });
  await page.waitForTimeout(80);
}

(async () => {
  const browser = await chromium.launch();
  const A = await open(browser);
  const { page } = A;
  let docsAfter = null;

  await t('아티팩트: Claude 기능이 켜지고 기록은 Claude 저장소로', async () => {
    const foot = await page.textContent('.foot');
    assert.ok(foot.includes('Claude 판') && foot.includes('Claude 저장소'), foot);
    assert.ok(!(await page.$('.cta .warn')), '음성 입력 안내가 뜨지 않아야 함');
    assert.strictEqual(await page.evaluate(() => window.__speak.DB.state), 'on');
    assert.strictEqual(await page.evaluate(() => window.__speak.engine()), 'claude');
  });
  await t('들어 보기: Claude 목소리(기본 목소리·영어)로, 기기 목소리는 쓰지 않음', async () => {
    await page.click('.hero .herofoot .btn');
    await page.waitForTimeout(120);
    const x = await lastTts(page);
    assert.strictEqual(x.text, 'Nice to meet you.');
    assert.strictEqual(x.voice, 'buttery');
    assert.strictEqual(x.opts.language, 'en-US');
    assert.strictEqual(x.opts.rate, 1);
    assert.strictEqual(await page.evaluate(() => window.__speech.length), 0);
  });
  await t('따라 말하기: Claude 목소리로 먼저 들려주고, Claude 음성 입력으로 채점(말이 멈추면 저절로 끝)', async () => {
    await page.click('#startToday');
    await jumpTo(page, 's');
    await page.waitForTimeout(550);
    assert.strictEqual((await lastTts(page)).text, 'Nice to meet you.', '자동 듣기');
    const t0 = Date.now();
    await dictate(page, '.step > .micwrap .mic', 'Nice to meet you.', ['nice to', 'nice to meet you']);
    const took = Date.now() - t0;
    assert.ok(took > 1200 && took < 4000, `저절로 멈춤 ${took}ms`);
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
    assert.strictEqual(await page.$$eval('.scorebox .w.m-ok', els => els.length), 4);
    const st = await page.evaluate(() => window.__claudeLog.dictStarts[window.__claudeLog.dictStarts.length - 1]);
    assert.strictEqual(st.language, 'en-US');
    await page.screenshot({ path: path.join(OUT, 'art-learn.png'), fullPage: true });
  });
  await t('틀린 낱말·원인 풀이도 그대로', async () => {
    await page.click('#sNext');
    await page.waitForTimeout(60);
    await dictate(page, '.step > .micwrap .mic', 'How are you going?');
    assert.ok(+(await page.textContent('.result .rnum')) < 100);
    assert.ok((await page.textContent('.result')).includes('doing') || (await page.textContent('.out')).includes('doing'));
  });
  await t('따라하기 코치(Claude 음성 입력): 소리 실수 → 요령 → 낱말 단계 → 전체', async () => {
    await page.evaluate(() => window.__speak.startFollow(['5-5'], '시험'));
    await page.waitForSelector('#lesson');
    await dictate(page, '.step > .micwrap .mic', "It's on your light.");
    assert.ok((await page.textContent('.coachtips')).includes('light'));
    await page.click('.cstep[data-kind="word"] .btn');
    await page.waitForTimeout(100);
    const x = await lastTts(page);
    assert.strictEqual(x.text, 'right.');
    assert.strictEqual(x.opts.rate, 0.7, '천천히는 Claude 목소리 0.7배');
    await dictate(page, '.cstep[data-kind="word"] .mic', 'Right.');
    assert.ok(await page.$('.cstep.done[data-kind="word"]'));
    await dictate(page, '.cstep[data-kind="all"] .mic', "It's on your right.");
    assert.ok(!(await page.$('.coach')));
    assert.strictEqual(await page.textContent('.result .rnum'), '100');
    await page.click('.top .iconbtn');
    await page.click('.resume .btn.ghost');
  });
  await t('녹음해서 억양 비교: 아티팩트에서는 웹 판 안내(마이크 막힘)', async () => {
    await page.evaluate(() => window.__speak.startFollow(['1-1'], '시험'));
    await page.waitForSelector('#lesson');
    await page.click('.into summary');
    const txt = await page.textContent('.into');
    assert.ok(txt.includes('웹 판'), txt);
    assert.strictEqual(await page.$eval('.into a', a => a.href), 'https://jwlee1209-pixel.github.io/apps/speak/');
    assert.ok(!(await page.$('.intoctl .mic')));
  });
  await t('기록이 Claude 저장소에 저장됨(하루 마침)', async () => {
    await page.evaluate(() => window.__speak.startDay(1));
    await page.waitForSelector('#lesson');
    await jumpTo(page, 'k');
    const s = await step(page);
    const txt = await page.evaluate(id => window.__speak.parseMarkup(window.__speak.sentOf(id).src).text, s.id);
    await dictate(page, '.step > .micwrap .mic', txt);
    assert.ok((await page.textContent('.grade')).includes('통과'));
    await page.evaluate(() => { const S = window.__speak; S.SS.ses.i = S.SS.ses.steps.length - 1; S.go('lesson', false); });
    await page.waitForSelector('#done');
    await page.waitForFunction(() => { const d = window.__dbDocs['data/users/u1/state']; return d && JSON.parse(d.state).days[1]; }, null, { timeout: 8000 });
    const r = await remote(page);
    assert.strictEqual(r.state.days[1].cy, 1);
    assert.ok(Object.keys(r.state.cards).length >= 10);
    assert.strictEqual(r.ts, (await store(page)).syncTs);
    docsAfter = await page.evaluate(() => JSON.parse(JSON.stringify(window.__dbDocs)));
    await page.click('#doneHome');
  });
  await t('설정: Claude 목소리 고르기 → 기기 목소리로 바꾸기 → 다시 Claude', async () => {
    await page.click('.home-top .iconbtn');
    await page.waitForSelector('#settings');
    assert.strictEqual(await page.$$eval('#clVoices .vchip', els => els.length), 4);
    assert.ok(!(await page.$('#gcSet')), '구글 목소리는 숨김');
    assert.ok(await page.$('#permBtn'));
    await page.click('#clVoices .vchip[data-v="airy"]');
    await page.waitForTimeout(120);
    assert.strictEqual((await lastTts(page)).voice, 'airy');
    assert.strictEqual((await store(page)).settings.cvoice, 'airy');
    await page.click('.seg[aria-label="읽는 목소리"] button[data-v="dev"]');
    assert.strictEqual(await page.evaluate(() => window.__speak.engine()), 'dev');
    await page.evaluate(() => window.__speak.speak('Testing device voice.'));
    await page.waitForTimeout(100);
    assert.ok((await page.evaluate(() => window.__speech.map(x => x.text))).includes('Testing device voice.'));
    await page.click('.seg[aria-label="읽는 목소리"] button[data-v="claude"]');
    assert.strictEqual(await page.evaluate(() => window.__speak.engine()), 'claude');
    await page.screenshot({ path: path.join(OUT, 'art-settings.png'), fullPage: true });
  });
  await t('Claude 목소리가 쉬어야 하면 기기 목소리로, 꺼 두었으면 대신 읽지 않음', async () => {
    await page.evaluate(() => { window.__ttsFail = 'rate_limited'; });
    const n0 = await page.evaluate(() => window.__speech.length);
    await page.evaluate(() => window.__speak.speak('Rate limited line.'));
    await page.waitForTimeout(120);
    assert.ok((await page.evaluate(() => window.__speech.map(x => x.text))).includes('Rate limited line.'));
    assert.ok((await page.textContent('#toast')).includes('기기 목소리'));
    await page.evaluate(() => { window.__ttsFail = 'not_granted'; });
    const n1 = await page.evaluate(() => window.__speech.length);
    await page.evaluate(() => window.__speak.speak('Not granted line.'));
    await page.waitForTimeout(120);
    assert.strictEqual(await page.evaluate(() => window.__speech.length), n1, '대신 읽지 않음');
    assert.ok((await page.textContent('#toast')).includes('꺼져'));
    assert.ok(n1 > n0);
    await page.evaluate(() => { window.__ttsFail = ''; });
  });
  await t('내보내기: Claude 다운로드 기능으로 기록 파일', async () => {
    await page.click('#exportBtn');
    await page.waitForTimeout(100);
    const dl = await page.evaluate(() => window.__claudeLog.dl);
    assert.ok(dl && /\.json$/.test(dl.filename), JSON.stringify(dl));
    const j = JSON.parse(dl.data);
    assert.strictEqual(j.app, 'speak');
    assert.ok(j.store.days[1]);
  });
  await t('다른 기기(빈 브라우저): Claude 저장소의 기록으로 이어짐', async () => {
    await page.waitForFunction(() => { const d = window.__dbDocs['data/users/u1/state']; return d && JSON.parse(d.state).settings.cvoice === 'airy' && !window.__speak.DB.pending && !window.__speak.DB.busy; }, null, { timeout: 8000 });
    docsAfter = await page.evaluate(() => JSON.parse(JSON.stringify(window.__dbDocs)));
    const B = await open(browser, { pre: `window.__dbDocs = ${JSON.stringify(docsAfter)};` });
    assert.strictEqual(await B.page.textContent('.daypill'), 'Day 2');
    assert.ok(await B.page.$('.course li.done'));
    assert.ok(await B.page.$('.donebadge'), '오늘 마침도 이어짐');
    assert.strictEqual((await store(B.page)).settings.cvoice, 'airy', '설정도');
    assert.deepStrictEqual(B.errors, []);
    await B.ctx.close();
  });
  await t('다른 기기에서 따로 바꾼 것은 합침(내 문장 + 하루 기록)', async () => {
    const local = { ts: 5, syncTs: 0, mine: [{ id: 'mX', en: 'Could you send me the details?' }], settings: { vSet: false } };
    const C = await open(browser, { pre: `window.__dbDocs = ${JSON.stringify(docsAfter)}; try { localStorage.setItem('speak.v1', ${JSON.stringify(JSON.stringify(local))}); } catch (e) {}` });
    await C.page.waitForFunction(() => { const d = window.__dbDocs['data/users/u1/state']; return d && JSON.parse(d.state).mine.length === 1; }, null, { timeout: 8000 });
    const st = await store(C.page);
    assert.ok(st.days[1] && st.mine.length === 1, JSON.stringify({ days: Object.keys(st.days), mine: st.mine.length }));
    const r = await remote(C.page);
    assert.ok(r.state.days[1] && r.state.mine[0].id === 'mX');
    assert.deepStrictEqual(C.errors, []);
    await C.ctx.close();
  });
  await t('음성 입력을 거절하면: 안내 → 마이크 대신 스스로 확인', async () => {
    const D = await open(browser);
    await D.page.click('#startToday');
    await jumpTo(D.page, 'k');
    await D.page.evaluate(() => window.__dictQueue.push({ error: 'not_granted' }));
    await D.page.click('.step > .micwrap .mic');
    await D.page.waitForTimeout(400);
    assert.ok((await D.page.textContent('#toast')).includes('꺼져'));
    assert.ok(!(await D.page.$('.step > .micwrap')), '마이크 숨김');
    await D.page.click('.step .center .btn');
    assert.ok(await D.page.$('.ans .selfgrade'));
    assert.deepStrictEqual(D.errors, []);
    await D.ctx.close();
  });
  await t('Claude 기능이 없는 화면(휴대폰 앱 등): 기기 목소리·안내·이 브라우저에 저장', async () => {
    const E = await open(browser, { pre: `window.__capsOff = ['tts', 'dictation', 'db', 'user', 'downloads', 'permissions'];` });
    const warn = await E.page.textContent('.cta .warn');
    assert.ok(warn.includes('Claude 휴대폰 앱'), warn);
    assert.strictEqual(await E.page.evaluate(() => window.__speak.engine()), 'dev');
    await E.page.click('.hero .herofoot .btn');
    await E.page.waitForTimeout(120);
    assert.ok((await E.page.evaluate(() => window.__speech.map(x => x.text))).includes('Nice to meet you.'));
    assert.ok((await E.page.textContent('.foot')).includes('이 브라우저에만'));
    await E.page.click('.home-top .iconbtn');
    assert.ok(!(await E.page.$('#exportBtn')), '다운로드 기능이 없으면 내보내기 숨김');
    await E.page.screenshot({ path: path.join(OUT, 'art-nocaps.png'), fullPage: true });
    assert.deepStrictEqual(E.errors, []);
    await E.ctx.close();
  });
  await t('핵심 패턴(아티팩트): 내 문장 → Claude에게 다듬기 → 고친 문장·까닭·뜻 → 고친 문장 저장(Claude 저장소)', async () => {
    const G = await open(browser);
    const gp = G.page;
    await gp.click('#tool-pat');
    await gp.click('#patStart');
    await jumpTo(gp, 'pm');
    assert.ok(await gp.evaluate(() => typeof window.__speak.CL.sample === 'function'));
    await dictate(gp, '.step > .micwrap .mic', 'I was wondering if we can talk later.');
    assert.ok(await gp.$('.madecard .mchecks li.good'));
    await gp.click('.fixbtn');
    await gp.waitForSelector('.fixbox');
    const fx = await gp.textContent('.fixbox');
    assert.ok(fx.includes('Claude가 고친 문장') && fx.includes('could') && fx.includes('나중에 이야기할 수 있을까'), fx);
    assert.ok(await gp.$('.fixbox .ptg'), '고친 문장에도 패턴 띠');
    assert.ok(!(await gp.$('.fixbtn')), '다듬은 뒤에는 단추 없음');
    assert.ok(!(await gp.$('.madecard > .row >> button:has-text("저장")')), '고칠 문장은 그대로 저장 안 함');
    const call = await gp.evaluate(() => window.__claudeLog.sample[0]);
    assert.strictEqual(call.opts.modelTier, 'quick');
    assert.ok(call.input.includes('Pattern being practiced: "I was wondering if ~"') && call.input.includes('speech recognition'), call.input);
    // 고친 문장 따라 말하기
    await dictate(gp, '.fixbox .mic', 'I was wondering if we could talk later.');
    assert.ok((await gp.textContent('.fixbox .sayres')).includes('100점'));
    await gp.click('.fixbox button:has-text("고친 문장 저장")');
    let st = await store(gp);
    assert.deepStrictEqual([st.pown[0].en, st.pown[0].ko], ['I was wondering if we could talk later.', '나중에 이야기할 수 있을까 해서요.']);
    await gp.waitForTimeout(1600);
    const rm = await remote(gp);
    assert.strictEqual(rm.state.pown[0].en, 'I was wondering if we could talk later.', 'Claude 저장소에도');
    // 고칠 것 없는 문장(써서 넣기)
    await gp.click('.typein summary');
    await gp.fill('#patType', 'I was wondering if you could join us');
    await gp.click('#patTypeAdd');
    await gp.click('.madecard >> nth=0 >> .fixbtn');
    await gp.waitForSelector('.madecard >> nth=0 >> .fixbox');
    assert.ok((await gp.textContent('.madecard >> nth=0 >> .fixbox')).includes('자연스러운 문장'));
    assert.ok((await gp.evaluate(() => window.__claudeLog.sample[1].input)).includes('typed by the learner'));
    await gp.click('.madecard >> nth=0 >> button:has-text("저장")');
    st = await store(gp);
    assert.strictEqual(st.pown[0].en, 'I was wondering if you could join us.');
    await gp.screenshot({ path: path.join(OUT, 'art-pat-fix.png'), fullPage: true });
    // 허락하지 않으면: 안내하고 단추를 숨김, 연습은 계속
    await gp.evaluate(() => { window.__sampleFail = 'not_granted'; });
    await dictate(gp, '.step > .micwrap .mic', 'I was wondering if the van is ready.');
    await gp.click('.madecard >> nth=0 >> .fixbtn');
    await gp.waitForTimeout(300);
    assert.ok((await gp.textContent('#toast')).includes('Claude 기능 권한'));
    assert.strictEqual(await gp.$$eval('.fixbtn', els => els.length), 0);
    assert.ok(await gp.$('.madecard >> nth=0 >> button:has-text("저장")'), '저장은 그대로');
    assert.deepStrictEqual(G.errors, []);
    await G.ctx.close();
  });
  await t('핵심 패턴(아티팩트): Claude에게 묻기가 없는 화면이면 다듬기 단추 없이 연습', async () => {
    const H = await open(browser, { pre: `window.__capsOff = ['sample'];` });
    await H.page.click('#tool-pat');
    await H.page.click('#patStart');
    await jumpTo(H.page, 'pm');
    await dictate(H.page, '.step > .micwrap .mic', 'I was wondering if we can talk later.');
    assert.ok(await H.page.$('.madecard'));
    assert.ok(!(await H.page.$('.fixbtn')));
    assert.deepStrictEqual(H.errors, []);
    await H.ctx.close();
  });
  await t('즉문즉답(아티팩트): 질문은 Claude 목소리로 → 끝나면 마이크 누르기(스페이스바) → Claude 음성 입력으로 시간 재기', async () => {
    const K = await open(browser);
    const kp = K.page;
    await kp.click('#tool-quick');
    await kp.waitForSelector('#quick');
    assert.ok((await kp.textContent('.qstart')).includes('스페이스바'));
    await kp.evaluate(() => window.__speak.startQuick({ ids: ['q11', 'q1', 'q91'], warm: false }));
    await kp.waitForSelector('#qAct.ready', { timeout: 6000 });
    assert.ok((await kp.evaluate(() => window.__claudeLog.tts.map(x => x.text || (x[0] && x[0].text) || JSON.stringify(x)).join('|'))).includes('What do you do for a living?'), 'Claude 목소리로 질문');
    assert.ok((await kp.textContent('.qstatus')).includes('스페이스바'));
    assert.strictEqual(await kp.getAttribute('#qAct', 'aria-label'), '누르고 답하기');
    await kp.waitForTimeout(300);
    await kp.evaluate(() => window.__dictQueue.push({ partials: ['I am working', 'I am working horse research'], final: 'I am working horse research', delay: 400 }));
    const starts0 = await kp.evaluate(() => window.__claudeLog.dictStarts.length);
    await kp.click('#qAct');
    await kp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.strictEqual(await kp.evaluate(() => window.__claudeLog.dictStarts.length), starts0 + 1);
    const sec = parseFloat(await kp.textContent('.qnum b'));
    assert.ok(sec >= 0.25 && sec <= 1.2, `누른 때까지 포함 ${sec}초`);
    assert.ok((await kp.textContent('.qverdict')).includes('목표 3초 안'));
    // Claude에게 답 봐 달라기
    await kp.click('.qres .fixbtn');
    await kp.waitForSelector('.qres .fixbox');
    const fx = await kp.textContent('.qres .fixbox');
    assert.ok(fx.includes('더 자연스러워요') && fx.includes('I work in horse industry research.') && fx.includes('말산업 연구'), fx);
    const call = await kp.evaluate(() => window.__claudeLog.sample[window.__claudeLog.sample.length - 1]);
    assert.ok(call.input.includes('Question the learner heard: "What do you do for a living?"') && call.opts.modelTier === 'quick', call.input);
    await kp.screenshot({ path: path.join(OUT, 'art-quick.png'), fullPage: true });
    // 다음 질문은 스페이스바로 답 시작
    await kp.click('#sNext');
    await kp.waitForSelector('#qAct.ready', { timeout: 6000 });
    await kp.evaluate(() => window.__dictQueue.push({ partials: ['well let me think'], final: 'Well, let me think. It was quiet.', delay: 200 }));
    await kp.keyboard.press('Space');
    await kp.waitForSelector('.qres .qverdict', { timeout: 9000 });
    assert.ok((await kp.textContent('.qnotes')).includes('시간 버는 표현으로 시작'));
    const st = await store(kp);
    assert.deepStrictEqual([st.qa.q11.n, st.qa.q1.n], [1, 1]);
    await kp.waitForTimeout(1600);
    const rm = await remote(kp);
    assert.ok(rm.state.qa && rm.state.qa.q11, '즉문즉답 기록도 Claude 저장소에');
    assert.deepStrictEqual(K.errors, []);
    await K.ctx.close();
  });
  await t('즉문즉답(아티팩트): 음성 입력을 거절하면 — 입을 떼는 순간 눌러서 시간 재기', async () => {
    const M = await open(browser, { pre: `window.__capsOff = ['dictation'];` });
    await M.page.click('#tool-quick');
    assert.ok((await M.page.textContent('.qstart')).includes('입을 떼는 순간'));
    await M.page.evaluate(() => window.__speak.startQuick({ ids: ['q21'], warm: false }));
    await M.page.waitForSelector('#qAct.ready', { timeout: 6000 });
    await M.page.waitForTimeout(500);
    await M.page.click('#qAct');
    await M.page.waitForSelector('.qres .qverdict');
    const sec = parseFloat(await M.page.textContent('.qnum b'));
    assert.ok(sec >= 0.4 && sec <= 1.6, `${sec}초`);
    assert.ok((await M.page.textContent('.qnotes')).includes('누른 때로 쟀어요'));
    assert.ok(!(await M.page.$('.qres .heard')));
    assert.deepStrictEqual(M.errors, []);
    await M.ctx.close();
  });
  // ───────── v1.5: 쉐도잉·상황 대화·4-3-2·이메일(Claude 판) ─────────
  const PRIV = fs.existsSync(path.join(__dirname, '..', 'private', 'personal.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'private', 'personal.json'), 'utf8')) : null;
  const BIG = '.step > .micwrap .mic';
  await t('공개 판엔 개인 주제·소개가 없고 아티팩트 판에만(개인 설정 파일이 있을 때)', async () => {
    const web = fs.readFileSync(path.join(__dirname, '..', 'dist', 'web', 'speak', 'index.html'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    const file = fs.readFileSync(path.join(__dirname, '..', 'dist', `영어입트기_v${pkg.appVersion}.html`), 'utf8');
    const art = fs.readFileSync(path.join(__dirname, '..', 'dist', 'artifact', 'index.html'), 'utf8');
    const words = PRIV ? [...PRIV.topics.map(x => x.t), PRIV.intro] : [];
    for (const w of words) { assert.ok(!web.includes(w) && !file.includes(w), '공개 판에 개인 설정 글'); assert.ok(art.includes(w), '아티팩트 판에 개인 설정 글이 없음'); }
  });
  await t('쉐도잉(아티팩트): Claude 목소리로 글 없이 듣기 → Claude 음성 입력으로 들린 낱말 → ⑤ 바꾼 문장을 Claude에게 다듬기', async () => {
    const S = await open(browser);
    const sp = S.page;
    await sp.click('#tool-shadow');
    await sp.waitForSelector('#lesson');
    await sp.waitForTimeout(700);
    assert.strictEqual((await lastTts(sp)).text, 'What do you think we should do?');
    await dictate(sp, BIG, 'What do you think we should');
    assert.ok((await sp.textContent('.shout .grade')).includes('6/7'));
    await jumpTo(sp, 'sh5');
    await dictate(sp, BIG, 'What do you think we should eat');
    await sp.click('.madecard .fixbtn');
    await sp.waitForSelector('.madecard .fixbox');
    assert.ok((await sp.textContent('.madecard .fixbox')).includes('틀을 살려 자연스러워요.'));
    const call = await sp.evaluate(() => window.__claudeLog.sample[window.__claudeLog.sample.length - 1]);
    assert.ok(call.input.includes('Model sentence: "What do you think we should do?"') && call.input.includes('The learner\'s new sentence (from speech recognition'), call.input);
    await sp.click('.madecard .btn:has-text("내 문장에 넣기")');
    assert.strictEqual((await store(sp)).mine[0].ko, '우리가 뭘 먹어야 한다고 생각하세요?', 'Claude가 준 뜻도 함께');
    assert.deepStrictEqual(S.errors, []);
    await S.ctx.close();
  });
  await t('상황 대화(아티팩트): Claude 단추 → Claude가 먼저 말 걸기(Claude 목소리·글 가림) → 내 차례(음성 입력) → 대화 마치기 → 교정(스스로 고쳐 보기)·목표 달성·기록', async () => {
    const R = await open(browser);
    const rp = R.page;
    await rp.click('#tool-role');
    await rp.waitForSelector('#role');
    assert.strictEqual(await rp.$$eval('.talkbtn', els => els.length), 10);
    if (PRIV) assert.strictEqual(await rp.inputValue('#coachIntro'), PRIV.intro, '아티팩트 판은 내 소개가 기본');
    await rp.click('[data-talk=r7]');
    await rp.waitForSelector('#talk .talkchat .bub.them');
    assert.ok(await rp.$('#talk .talkchat .btxt.veil'), '상대 말은 귀로 먼저');
    await rp.waitForSelector('#talkMic.ready', { timeout: 5000 });
    assert.strictEqual((await lastTts(rp)).text, 'Hi! Thanks for calling. How can I help you today?');
    let call = await rp.evaluate(() => window.__claudeLog.sampleText[0]);
    assert.ok(Array.isArray(call.input) && call.input.length === 1 && call.input[0].role === 'user', '처음엔 규칙만');
    assert.ok(call.input[0].content.includes('Stay in character as') && call.input[0].content.includes('one question at a time'));
    assert.deepStrictEqual([call.opts.modelTier, call.opts.cache], ['quick', false]);
    await rp.evaluate(() => window.__dictQueue.push({ partials: ['I want check'], final: 'I want check the colt' }));
    await rp.click('#talkMic');
    await rp.waitForFunction(() => document.querySelectorAll('#talk .talkchat .bub.them').length === 2, null, { timeout: 8000 });
    call = await rp.evaluate(() => window.__claudeLog.sampleText[1]);
    assert.deepStrictEqual(call.input.slice(1).map(m => [m.role, m.content]), [['assistant', 'Hi! Thanks for calling. How can I help you today?'], ['user', 'I want check the colt.']]);
    await rp.waitForSelector('#talkMic.ready', { timeout: 5000 });
    await rp.click('#talkEnd');
    await rp.waitForSelector('.talkfb .fixlist', { timeout: 6000 });
    assert.ok((await rp.textContent('.talkfb .grade')).includes('목표를 이뤘어요'));
    assert.ok(!/null|undefined/.test(await rp.textContent('.talkfb')), '빈 칸이 글자로 보이면 안 됨');
    assert.ok((await rp.textContent('.talkfb .fixitem')).includes('I want check the colt'));
    assert.ok(await rp.$('.talkfb .fixans[hidden]'), '고친 문장은 먼저 가림');
    await rp.click('.talkfb .fixshow');
    assert.ok((await rp.textContent('.talkfb .fixans')).includes('I want to check on the colt.'));
    const fb = await rp.evaluate(() => window.__claudeLog.sample[window.__claudeLog.sample.length - 1].input);
    assert.ok(fb.includes('Learner: I want check the colt.') && fb.includes('Partner: Hi! Thanks for calling.'), fb);
    await rp.screenshot({ path: path.join(OUT, 'art-talk.png'), fullPage: true });
    const st = await store(rp);
    assert.strictEqual(st.talks.length, 1);
    assert.deepStrictEqual([st.talks[0].r, st.talks[0].turns, st.talks[0].task], ['r7', 1, true]);
    assert.strictEqual(st.roles.r7.free, true);
    assert.strictEqual(st.fixes[0].src, 'talk');
    await rp.evaluate(() => window.__speak.go('goal'));
    assert.strictEqual(await rp.textContent('.kpi[data-kpi=task] .kv'), '1 / 10');
    assert.ok(/분$/.test(await rp.textContent('.kpi[data-kpi=talk] .kv')));
    assert.deepStrictEqual(R.errors, []);
    await R.ctx.close();
  });
  await t('4-3-2(아티팩트): 내 주제(★) → Claude 음성 입력으로 길게 듣기(스스로 멈추면 ‘마이크 다시 켜기’) → 세 라운드 → 마지막 라운드 자동 평가(Claude 문법·고친 문장·스스로 고쳐 보기)', async () => {
    const F = await open(browser);
    const fp = F.page;
    await fp.evaluate(() => window.__speak.go('flu'));
    if (PRIV) {
      const list = await fp.textContent('.flulist');
      for (const x of PRIV.topics) assert.ok(list.includes(x.t), x.t);
      assert.strictEqual(await fp.textContent('.flulist li >> nth=0 >> .dnum'), '★', '내 주제가 먼저');
      assert.strictEqual(await fp.$$eval('.flulist [data-flu]', els => els.length), 12 + PRIV.topics.length);
    }
    await fp.evaluate(() => {
      window.__dictQueue.push({ partials: ['a good racehorse'], finals: [{ at: 100, text: 'a good racehorse need strong heart' }], idleAt: 500, final: '' });
      window.__dictQueue.push({ partials: [], finals: [{ at: 60, text: 'and good legs' }], final: '' });
      window.__dictQueue.push({ partials: [], finals: [{ at: 100, text: 'a good racehorse needs a strong heart' }], final: '' });
      window.__dictQueue.push({ partials: [], finals: [{ at: 100, text: 'a good racehorse need strong heart and good legs' }], final: '' });
    });
    await fp.evaluate(() => window.__speak.go('flur', true, 'b0:3,2,2'));
    await fp.click('#fluGo');
    await fp.waitForSelector('#fluResume:not([hidden])', { timeout: 3000 });
    await fp.click('#fluResume');
    await fp.waitForSelector('#fluNext', { timeout: 5000 });
    await fp.click('.flustage details summary');
    assert.strictEqual(await fp.textContent('.flustage .flutext'), 'a good racehorse need strong heart and good legs');
    await fp.click('#fluNext');
    await fp.waitForSelector('#fluNext', { timeout: 5000 });
    await fp.click('#fluNext');
    await fp.waitForSelector('#flur .asbox .asres', { timeout: 6000 });
    assert.ok(!(await fp.$('#fluFix')));
    assert.strictEqual(await fp.evaluate(() => window.__claudeLog.dictStarts.length), 4);
    const call = await fp.evaluate(() => window.__claudeLog.sample[window.__claudeLog.sample.length - 1]);
    assert.ok(call.input.includes('Transcript: "a good racehorse need strong heart and good legs"') && call.input.includes('last round of a 4-3-2'), call.input);
    assert.strictEqual(call.opts.modelTier, 'default');
    assert.deepStrictEqual(await fp.$$eval('#flur .asdiff ins', els => els.map(e => e.textContent)), ['needs', 'a']);
    assert.strictEqual(await fp.$$eval('#flur .assec[data-k=g] .fixitem', els => els.length), 1);
    assert.ok((await fp.textContent('#flur .asbars li[data-k=g] .abline')).includes('고칠 곳 1개'));
    assert.ok((await fp.textContent('#flur .asres')).includes('하고 싶은 말을 끝까지 했어요.'));
    assert.ok(!/null|undefined/.test(await fp.textContent('#flur')));
    const st = await store(fp);
    assert.deepStrictEqual([st.fixes[0].src, st.fixes[0].en], ['flu', 'needs a strong heart']);
    assert.deepStrictEqual([st.evals.length, st.evals[0].src, st.evals[0].task, st.evals[0].lv], [1, 'claude', 'flu', 'B1']);
    assert.strictEqual(st.flu.length, 1);
    await fp.screenshot({ path: path.join(OUT, 'art-flu.png'), fullPage: true });
    assert.deepStrictEqual(F.errors, []);
    await F.ctx.close();
  });
  await t('말하기 평가(아티팩트): 질문 → Claude 음성 입력 → Claude 문법(실제로 한 말·고친 문장·오류) → 잘못 들린 낱말(r/l) 명료도 → 고친 문장 읽기 → 기록', async () => {
    const A2 = await open(browser);
    const ap = A2.page;
    await ap.evaluate(() => window.__speak.go('assess'));
    await ap.waitForSelector('#assess .aslist');
    assert.ok((await ap.textContent('#assess .qhead')).includes('Claude가 평가해요'));
    await ap.evaluate(() => window.__speak.go('assr', true, 'q:q1:30'));
    await ap.waitForSelector('#asGo');
    await ap.evaluate(() => window.__dictQueue.push({ partials: ['I go'], finals: [{ at: 100, text: 'I go to the farm yesterday' }, { at: 1700, text: 'and I raced the horse at the lace track' }], final: '' }));
    await ap.click('#asGo');
    await ap.waitForTimeout(2300);
    await ap.click('#asStop');
    await ap.waitForSelector('#assr .asres', { timeout: 8000 });
    const call = await ap.evaluate(() => window.__claudeLog.sample[window.__claudeLog.sample.length - 1]);
    assert.ok(call.input.includes('Transcript: "I go to the farm yesterday and I raced the horse at the lace track"') && call.input.includes('How was your weekend?'), call.input);
    assert.strictEqual(call.opts.modelTier, 'default');
    // 실제로 한 말(lace → race)과 인식 글을 맞춰 명료도: 15낱말 중 1개 → 100 × (1 − 2.5/15) = 83
    assert.strictEqual(await ap.textContent('#assr .asbars li[data-k=p] .abv'), '83');
    assert.ok((await ap.textContent('#assr .assec[data-k=p]')).includes('r / l'));
    assert.ok(await ap.$('#assr .astext .assus'));
    assert.strictEqual(await ap.textContent('#assr .astext .assus'), 'lace');
    assert.ok(/1\.[4-9]초/.test(await ap.textContent('#assr .astext .aspause')), '두 구간 사이 멈춤');
    assert.deepStrictEqual(await ap.$$eval('#assr .asdiff ins', els => els.map(e => e.textContent)), ['went']);
    assert.ok((await ap.textContent('#assr .aslv')).startsWith('B1'));
    assert.ok((await ap.textContent('#assr .asbars li[data-k=g] .abline')).includes('오류 없는 문장 0%'));
    // 고친 문장 읽기
    assert.strictEqual(await ap.$$eval('#assr .asread li', els => els.length), 1);
    await ap.evaluate(() => window.__dictQueue.push({ partials: ['I went to the farm'], final: 'I went to the farm yesterday and I raced the horse at the race track' }));
    await ap.click('#assr .asread li >> nth=0 >> .mic');
    await ap.waitForFunction(() => document.querySelector('#assr .asbars li[data-k=p] .abv').textContent === '93', null, { timeout: 6000 });
    const st = await store(ap);
    const e = st.evals[st.evals.length - 1];
    assert.deepStrictEqual([e.task, e.src, e.p, e.lv, e.e], ['q', 'claude', 93, 'B1', 1]);
    assert.ok(st.fixes.some(f => f.src === 'eval' && f.en === 'I went'));
    await ap.screenshot({ path: path.join(OUT, 'art-assess.png'), fullPage: true });
    // Claude가 답하지 못하면 규칙 검사로
    await ap.evaluate(() => { window.__sampleFail = 'rate_limited'; window.__dictQueue.push({ partials: [], finals: [{ at: 50, text: 'he have two horses and I want check them' }], final: '' }); });
    await ap.evaluate(() => window.__speak.go('assr', true, 'f::30'));
    await ap.click('#asGo');
    await ap.waitForTimeout(400);
    await ap.click('#asStop');
    await ap.waitForSelector('#assr .asres', { timeout: 6000 });
    assert.ok((await ap.textContent('#assr .asres .note.warn')).includes('규칙 검사로 평가했어요'));
    assert.strictEqual(await ap.$$eval('#assr .assec[data-k=g] .fixitem', els => els.length), 2);
    await ap.evaluate(() => { window.__sampleFail = ''; });
    assert.deepStrictEqual(A2.errors, []);
    await A2.ctx.close();
  });
  await t('이메일로 말하기(아티팩트): Claude 핵심 정리 → 1분 말하기 → Claude 교정·자연스러운 답 → 질문 5개(답하기 → 답 봐 주기) → 내일 다시 말하기, 이메일 글은 어디에도 저장 안 함', async () => {
    const E = await open(browser);
    const ep = E.page;
    await ep.evaluate(() => window.__speak.go('mail'));
    await ep.fill('#mailText', 'Hi, could you send me the quarterly breeding numbers by Friday? Thanks, Sam');
    await ep.click('#mailSum');
    await ep.waitForSelector('.mailsum .qnotes');
    assert.ok((await ep.textContent('.mailsum')).includes('금요일까지 자료를 요청'));
    assert.ok((await ep.textContent('.mailsum')).includes('I will get it to you by Friday.'));
    await ep.evaluate(() => window.__dictQueue.push({ partials: ['I will send'], finals: [{ at: 80, text: 'I will send report Friday' }], final: '' }));
    await ep.click('#mailSpeak');
    await ep.waitForTimeout(500);
    await ep.click('#mailStop');
    await ep.waitForSelector('#mailFix');
    assert.ok((await ep.textContent('#mail .heard')).includes('I will send report Friday.'));
    await ep.click('#mailFix');
    await ep.waitForSelector('#mail .fixlist');
    assert.ok((await ep.textContent('#mail')).includes('Thanks for your email. I will send the numbers by Friday.'));
    await ep.click('#mailQs');
    await ep.waitForSelector('.mailqs li >> nth=4');
    await ep.evaluate(() => window.__dictQueue.push({ partials: ['yes I can'], final: 'Yes, I can send it on Thursday.' }));
    await ep.click('.mailqs li >> nth=0 >> .mic');
    await ep.waitForSelector('.mailqs li >> nth=0 >> .fixbox', { timeout: 6000 });
    await ep.click('#mailSave');
    assert.ok(!/null|undefined/.test(await ep.textContent('#mail')));
    const st = await store(ep);
    const f = st.fixes.find(x => x.en === 'Thanks for your email. I will send the numbers by Friday.');
    assert.ok(f && f.src === 'mail' && f.hint.includes('이메일 핵심: 금요일까지 자료를 요청'), JSON.stringify(st.fixes));
    await ep.waitForTimeout(1600);
    const all = JSON.stringify(st) + JSON.stringify(await ep.evaluate(() => window.__dbDocs));
    assert.ok(!all.includes('quarterly breeding'), '이메일 글은 기록·저장소 어디에도 없음');
    await ep.screenshot({ path: path.join(OUT, 'art-mail.png'), fullPage: true });
    assert.deepStrictEqual(E.errors, []);
    await E.ctx.close();
  });
  await t('320px: 넘침 없음', async () => {
    const F = await open(browser, { width: 320, height: 640 });
    assert.ok(await F.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await F.page.click('.home-top .iconbtn');
    assert.ok(await F.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'settings');
    await F.ctx.close();
  });
  await t('v2.1(아티팩트): 갤러리 카드 그림을 제목 바로 뒤에 알리고 파일을 함께 둠(웹 판·파일 판에는 없음)', async () => {
    const dist = path.join(__dirname, '..', 'dist'), dir = path.join(dist, 'artifact');
    const html = fs.readFileSync(path.join(dir, 'index.html'));
    const tag = '<link rel="artifact-thumbnail" href="thumb.png">';
    const at = html.indexOf(tag);
    assert.ok(at > 0 && at + tag.length < 8192, `카드 그림 알림은 문서 앞 8KB 안(${at})`);
    assert.strictEqual(html.indexOf('</title>') + '</title>\n'.length, at, '제목 바로 뒤');
    assert.ok(at < html.indexOf('<meta name="claude:search"'));
    assert.strictEqual(html.toString().split(tag).length, 2, '한 번만');
    const png = fs.readFileSync(path.join(dir, 'thumb.png'));
    assert.strictEqual(png.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG');
    assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.ok(png.length > 10000 && png.length < 1024 * 1024, `1MB 아래(${png.length})`);
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['index.html', 'thumb.png']);
    assert.ok(png.equals(fs.readFileSync(path.join(__dirname, '..', 'src', 'thumb.png'))));
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    for (const f of [path.join(dist, 'web', 'speak', 'index.html'), path.join(dist, `영어입트기_v${pkg.appVersion}.html`)]) assert.ok(!fs.readFileSync(f, 'utf8').includes('artifact-thumbnail'), f);
    assert.ok(!fs.existsSync(path.join(dist, 'web', 'speak', 'thumb.png')));
  });
  await t('v2.1(아티팩트): 메뉴 아이콘은 똑같이, 홈 화면 추가 카드는 휴대폰에서도 없고 설정 칸은 웹 판 안내', async () => {
    await A.page.evaluate(() => window.__speak.go('home', false));
    assert.strictEqual(await A.page.$$eval('#home .tools .tool .tic svg', els => new Set(els.map(e => e.innerHTML)).size), 11);
    // 휴대폰 크롬으로 claude.ai 에서 연 것처럼
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ko-KR', hasTouch: true, isMobile: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.addInitScript(SPEECH_MOCK);
    await ctx.addInitScript(CLAUDE_MOCK);
    const M = await open(browser, { ctx });
    assert.strictEqual(await M.page.evaluate(() => window.__speak.A2ENV.mobile), true);
    assert.ok(!(await M.page.$('#a2hsCard')));
    // 설치 창 신호가 와도 카드는 생기지 않음
    await M.page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => Promise.resolve(); e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
    assert.ok(!(await M.page.$('#a2hsCard')));
    assert.strictEqual(await M.page.$$eval('#home .tools .tool .tic svg', els => els.length), 11);
    await M.page.click('.home-top .iconbtn');
    await M.page.waitForSelector('#a2hsSet');
    assert.strictEqual(await M.page.getAttribute('#a2hsSet a', 'href'), 'https://jwlee1209-pixel.github.io/apps/speak/');
    assert.strictEqual(await M.page.getAttribute('#a2hsSet a', 'target'), '_blank');
    const txt = await M.page.textContent('#a2hsSet');
    assert.ok(txt.includes('웹 판을 휴대폰 브라우저') && txt.includes('웹 판의 기록은 따로예요'), txt);
    assert.ok(!(await M.page.$('#setA2hs')));
    assert.ok(await M.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await M.page.screenshot({ path: path.join(OUT, 'art-v21-settings.png'), fullPage: true });
    assert.deepStrictEqual(M.errors, []);
    await ctx.close();
  });
  await t('쪽 오류 없음', async () => { assert.deepStrictEqual(A.errors, []); });
  await A.ctx.close();
  await browser.close();
  console.log(fails ? `\n${fails} 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
