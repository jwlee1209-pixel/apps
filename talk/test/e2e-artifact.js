// Claude 아티팩트 판 화면 시험(Playwright): node test/e2e-artifact.js
//  · claude.use 를 흉내 낸다: 묻기(sample)·목소리(tts)·음성 입력(dictation)·권한(permissions)
//  · 누르고 듣기 → 빠른 번역 → 나은 번역과 답 보기 → 누르면 Claude 목소리로. 저절로 다시 듣지 않는다(누른 자리에서만 켤 수 있다)
//  · 허락하지 않음·기능 없음(휴대폰 앱, 사파리)·한도에 닿음에도 쓸 수 있다. 바깥으로 나가는 요청이 없다
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
const { SPEECH_MOCK, CLAUDE_MOCK } = require('./mocks');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FILE = 'file://' + path.join(ROOT, 'dist', 'artifact', 'index.html');
const only = process.argv[2] || '';
let fails = 0, count = 0, browser;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 5).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
async function open({ w = 900, h = 760, off = [], dark = false, set = {}, flow = false, noSynth = false, ua } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: ua, isMobile: !!ua, hasTouch: !!ua });
  await ctx.addInitScript(SPEECH_MOCK);
  if (noSynth) await ctx.addInitScript(() => { delete window.SpeechSynthesisUtterance; });
  await ctx.addInitScript(x => { window.__capsOff = x; }, off);
  await ctx.addInitScript(CLAUDE_MOCK);
  await ctx.addInitScript(x => { if (location.protocol !== 'about:' && !localStorage.getItem('test.seeded')) { localStorage.setItem('test.seeded', '1'); localStorage.setItem('talk.v1', JSON.stringify({ settings: x })); } }, Object.assign({ listen: flow ? 'flow' : 'turn' }, set));
  const out = []; ctx.on('request', r => { if (!/^(file|data|blob|about):/.test(r.url())) out.push(r.url()); });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(FILE); await page.waitForSelector('#talk'); await page.waitForFunction(() => window.__talk.CL.sampleReady && window.__talk.CL.dictReady); await page.waitForTimeout(220);
  return { ctx, page, errors, out };
}
const T = (p, f, a) => p.evaluate(f, a), text = (p, q) => p.$eval(q, e => e.textContent), wait = ms => new Promise(r => setTimeout(r, ms));
const waitTurn = (p, raw) => p.waitForFunction(x => { const T = window.__talk.T; return T.item && (!x || T.item.raw === x) && !T.busy && !T.wait && !T.more && T.opts.length > 0; }, raw);
const STAY = ['how long', 'how long are you planning to stay'];
const heard = async (p, say) => { await T(p, s => window.__dictQ.push({ say: s }), say); await p.click('#btnHear'); await waitTurn(p, say[say.length - 1]); };
const clean = o => { assert.deepStrictEqual(o.errors, []); assert.deepStrictEqual(o.out, [], '바깥으로 나간 요청'); return o.ctx.close(); };

(async () => {
  browser = await chromium.launch();
  await t('첫 화면: 키 넣기 안내가 없고, 설정에도 키 칸이 없다', async () => {
    const o = await open(), p = o.page; assert.strictEqual(await p.locator('#setup, .setup').count(), 0); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); await p.click('#btnSet'); assert.strictEqual(await p.locator('#aiKey, #gcKey, #optMt, #optAuto').count(), 0); assert.match(await text(p, '#aiSet'), /내 Claude 계정으로/); assert.strictEqual(await p.locator('[aria-label="번역 방식"] .on').getAttribute('data-v'), 'best');
    const priv = path.join(ROOT, 'private', 'personal.json'); if (fs.existsSync(priv)) assert.strictEqual(await p.inputValue('#setMe'), JSON.parse(fs.readFileSync(priv, 'utf8')).intro); await p.click('#permBtn'); assert.strictEqual(await T(p, () => window.__claude.manage), 1); await clean(o);
  });
  await t('듣기 → 빠른 번역 → 나은 번역과 답 보기', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__claude.slow = 500; }); await T(p, s => window.__dictQ.push({ say: s }), STAY); await p.click('#btnHear'); await p.waitForFunction(() => /^\(빠른\) 얼마나/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.strictEqual(await p.locator('#opts .ghost').count(), 4); await waitTurn(p);
    assert.strictEqual(await text(p, '#bKo'), '얼마나 머무르실 예정인가요?'); assert.strictEqual(await p.locator('#opts .opt[data-i]').count(), 4); const g = await T(p, () => window.__claude); assert.strictEqual(g.dict.length, 1); assert.strictEqual(g.dict[0].lang, 'en-US'); assert.strictEqual(g.dict[0].gesture, true);
    assert.deepStrictEqual(g.sample.map(x => [x.tier, x.effort || '', x.cache]), [['quick', '', false], ['default', 'low', false]]); assert(g.sample.every(x => typeof x.input === 'string' && x.input.includes('PARTNER\'S LATEST WORDS: how long are you planning to stay'))); await p.screenshot({ path: path.join(OUT, 'art.png') }); await clean(o);
  });
  await t('답을 누르면 Claude 목소리로 말하고, 저절로 다시 듣지는 않는다', async () => {
    const o = await open(), p = o.page; await heard(p, STAY); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__claude.tts.length === 1); const s = await T(p, () => window.__claude.tts[0]); assert.deepStrictEqual([s.text, s.voice, s.rate, s.language, s.dict], ['For three days.', 'buttery', 1, 'en-US', 'idle']); await wait(700); assert.strictEqual(await T(p, () => window.__claude.dict.length), 1); assert.strictEqual(await T(p, () => window.__speech.length), 0); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); await clean(o);
  });
  await t('듣는 중에 답을 눌러도: 듣기를 먼저 끝내고 말한다', async () => { const o = await open(), p = o.page; await heard(p, STAY); await T(p, () => window.__dictQ.push({})); await p.click('#btnHear'); await p.waitForSelector('#btnHear.open'); await p.click('#opts .opt[data-i="1"] .say'); await p.waitForFunction(() => window.__claude.tts.length === 1); assert.strictEqual(await T(p, () => window.__claude.tts[0].dict), 'idle'); assert.strictEqual(await p.locator('#toast.on').count(), 0); await clean(o); });
  await t('우리말로 말해 영어로 바꾸기', async () => { const o = await open(), p = o.page; await T(p, () => window.__dictQ.push({ say: ['내일은', '내일은 시간이 안 돼요'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3 && !window.__talk.T.make.busy); assert.strictEqual(await T(p, () => window.__claude.dict[0].lang), 'ko-KR'); assert.strictEqual(await p.inputValue('#mkText'), '내일은 시간이 안 돼요'); await clean(o); });
  await t('Claude에게 묻기를 허락하지 않으면: 영어와 기본 답 보기는 나오고, 다시 묻지 않으며, 권한 메뉴로 안내한다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__claude.sampleFail = 'not_granted'; }); await heard(p, ['do you have a reservation']); assert.match(await text(p, '.notice'), /묻기가 꺼져 있어요/); assert.match(await text(p, '#opts'), /Yes, I have a reservation/); assert.strictEqual(await text(p, '#bEn'), 'Do you have a reservation?'); const n = await T(p, () => window.__claude.sample.length); await heard(p, ['are you okay']); assert.strictEqual(await T(p, () => window.__claude.sample.length), n);
    await T(p, () => { window.__claude.sampleFail = null; }); await p.click('.setup .btn'); await wait(300); await heard(p, STAY); assert.strictEqual(await text(p, '#bKo'), '얼마나 머무르실 예정인가요?'); await clean(o);
  });
  await t('사용량 한도에 닿으면 알리고 기본 답 보기로', async () => { const o = await open(), p = o.page; await T(p, () => { window.__claude.sampleFail = { code: 'rate_limited', reason: 'usage_limit' }; }); await heard(p, ['are you okay']); assert.match(await text(p, '.notice'), /사용량을 다 썼어요/); assert.match(await text(p, '#opts'), /I'm okay, thank you/); await T(p, () => { window.__claude.sampleFail = null; }); await p.click('.notice [data-act=retry]'); await p.waitForFunction(() => !window.__talk.T.err && !window.__talk.T.busy); assert.strictEqual(await p.locator('.notice').count(), 0); await clean(o); });
  await t('음성 입력이 없는 화면(휴대폰 앱·사파리): 상대 말을 써 넣어 쓴다', async () => { const o = await open({ off: ['dictation', 'tts'], w: 390, h: 700 }), p = o.page; assert.strictEqual(await text(p, '#btnHear b'), '상대 말 써 넣기'); assert(!await p.locator('#btnKo').isVisible()); assert.strictEqual(await p.getAttribute('.board.empty a', 'href'), 'https://jwlee1209-pixel.github.io/apps/talk/'); await p.click('#btnHear'); await p.fill('#mkText', 'How long are you planning to stay?'); await p.press('#mkText', 'Enter'); await waitTurn(p); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), 'For three days.'); await clean(o); });
  await t('모든 기능이 없어도 열리고, 웹 판을 알려 준다', async () => { const o = await open({ off: ['sample', 'dictation', 'tts', 'permissions'], noSynth: true }), p = o.page; assert.match(await text(p, '.setup'), /웹 판/); assert.strictEqual(await p.getAttribute('.setup a', 'href'), 'https://jwlee1209-pixel.github.io/apps/talk/'); await p.click('#btnHear'); await p.fill('#mkText', 'are you okay'); await p.click('#mkGo'); await waitTurn(p); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => /소리를 낼 수 없어요/.test((document.querySelector('#toast') || {}).textContent || '')); await clean(o); });
  await t('음성 입력을 허락하지 않으면 까닭을 알리고 글로 쓰게 한다', async () => { const o = await open(), p = o.page; await T(p, () => window.__dictQ.push({ error: 'not_granted' })); await p.click('#btnHear'); await p.waitForFunction(() => /음성 입력이 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 써 넣기'); await clean(o); });
  await t('Claude 목소리: 꺼 두었으면 다른 목소리로 대신 읽지 않고, 잠시 안 되면 기기 목소리로', async () => { const o = await open(), p = o.page; await T(p, () => { window.__claude.ttsFail = 'not_granted'; }); await p.click('#chips .chip:nth-child(2)'); await p.waitForFunction(() => /목소리가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await T(p, () => window.__speech.length), 0); await wait(500); await T(p, () => { window.__claude.ttsFail = 'rate_limited'; }); await p.click('#chips .chip:nth-child(3)'); await p.waitForFunction(() => window.__speech.length === 1); await clean(o); });
  await t('설정에서 빠르게로 바꾸면 한 번만 묻는다. 목소리를 고를 수 있다', async () => { const o = await open(), p = o.page; await p.click('#btnSet'); await p.click('[aria-label="번역 방식"] [data-v=fast]'); await p.selectOption('#clVoice', 'airy'); await p.waitForFunction(() => window.__claude.tts.length === 1); await p.click('#btnBack'); await heard(p, STAY); assert.deepStrictEqual(await T(p, () => window.__claude.sample.map(x => x.tier)), ['quick']); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__claude.tts.length === 2); assert.strictEqual(await T(p, () => window.__claude.tts[1].voice), 'airy'); await clean(o); });
  await t('새 판으로 바뀌어 다시 열릴 때 쓰던 글을 되돌린다', async () => { const o = await open(), p = o.page; assert.deepStrictEqual(await T(p, () => window.__snap()), {}); await p.click('#btnType'); await p.fill('#mkText', '내일은 시간이'); const s = await T(p, () => window.__snap()); assert.deepStrictEqual(s, { make: { kind: 'type', text: '내일은 시간이' } }); await p.addInitScript(x => { window.__hotData = x; }, s); await p.reload(); await p.waitForSelector('#mkText'); assert.strictEqual(await p.inputValue('#mkText'), '내일은 시간이'); await clean(o); });
  await t('크기: 좁은 칸·넓은 칸·어두운 화면에서 넘치지 않는다', async () => { for (const [w, h, dark] of [[340, 600, false], [700, 700, true], [1200, 800, false]]) { const o = await open({ w, h, dark }), p = o.page; await heard(p, STAY); const g = await p.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight })); assert(g.x <= 0 && g.y <= 0, `${w} ${JSON.stringify(g)}`); await p.screenshot({ path: path.join(OUT, `art${w}${dark ? 'd' : ''}.png`) }); await clean(o); } });
  await t('상황 고르기: 경마장을 고르면 그 자리의 상대와 낱말을 Claude에게 함께 알린다', async () => {
    const o = await open({ w: 430, h: 760 }), p = o.page; await p.click('#btnSit'); await p.click('[data-sit=track]'); await p.click('#sitOk'); assert.match(await text(p, '#starters'), /저희 말은 어느 마방에 있나요/); await heard(p, STAY); const xs = await T(p, () => window.__claude.sample.map(x => x.input)); assert.strictEqual(xs.length, 2); for (const x of xs) assert(x.includes('SITUATION: at a racetrack') && x.includes('paddock=예시장') && x.includes('post position=게이트 번호')); await clean(o);
  });
  const WEB = 'https://jwlee1209-pixel.github.io/apps/talk/', PHONE = 'Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';
  await t('휴대폰에 앱으로 설치(컴퓨터): 카드와 머리 아이콘에서 QR, 읽으면 설치 화면 주소. 숨겨도 설정에 남는다', async () => {
    const o = await open(), p = o.page; assert.match(await text(p, '#a2hsCard'), /휴대폰에 앱으로 설치.*QR 보기/); await p.click('#btnA2hs'); await p.waitForSelector('.inst[data-kind=qr] .qr svg'); assert(!await p.locator('#instHere').isVisible(), '틀 안에서는 이 기기에 설치할 수 없다'); await wait(60); const f = path.join(OUT, 'art-qr.png'); await p.screenshot({ path: f });
    const r = require('child_process').spawnSync('python3', ['-c', 'import sys,cv2;print(cv2.QRCodeDetector().detectAndDecode(cv2.imread(sys.argv[1]))[0])', f], { encoding: 'utf8' }); if (r.status === 0) assert.strictEqual(r.stdout.trim(), WEB + '?add=home'); else console.log('       (cv2 없음: QR 읽기는 건너뜀)');
    await p.click('#a2gClose'); await p.click('#btnA2hsX'); assert.strictEqual(await p.locator('#a2hsCard').count(), 0); await p.click('#btnPhone'); await p.waitForSelector('.inst[data-kind=qr]'); await p.keyboard.press('Escape'); await p.click('#btnSet'); assert.match(await text(p, '#a2hsSet'), /Claude 키를 따로/); await p.click('#setA2hs'); await p.waitForSelector('.inst[data-kind=qr]'); await clean(o);
  });
  await t('휴대폰에 앱으로 설치(Claude 휴대폰 앱): 웹 주소를 여는 고리(다른 앱 여는 주소는 틀이 막으므로 쓰지 않는다)', async () => {
    const o = await open({ w: 390, h: 760, off: ['dictation', 'tts'], ua: PHONE }), p = o.page; const a = p.locator('a#btnA2hs'); assert.deepStrictEqual([await a.getAttribute('href'), await a.getAttribute('target'), await a.getAttribute('rel')], [WEB + '?add=home', '_blank', 'noopener']); assert.strictEqual(await p.locator('#btnPhone').count(), 0); await p.click('#btnSet'); assert.strictEqual(await p.getAttribute('a#setA2hs', 'href'), WEB + '?add=home'); assert.strictEqual(await T(p, () => window.__lastExternal), undefined); await clean(o);
  });
  // ── 계속 듣기(Claude 음성 입력): 굳은 글이 문장 중간에서도 끊겨 온다
  const say = (p, ...a) => T(p, a => window.__voice.say(...a), a);
  const listen = async p => { await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.T.open); };
  const lines = p => p.$$eval('#lines .ln', els => els.map(e => [e.querySelector('.en').textContent, e.querySelector('.ko').textContent]));
  const done = (p, n) => p.waitForFunction(n => { const xs = window.__talk.cur().items.filter(x => x.who === 'you'); return xs.length >= n && xs.every(x => x.ko) && !window.__talk.T.live && [...document.querySelectorAll('#lines .ko')].every(e => e.textContent && !e.querySelector('.dots')); }, n, { timeout: 15000 });
  const ended = p => p.waitForFunction(() => { const T = window.__talk.T; return !T.st && !T.flow && !T.busy && T.opts.length > 0; });
  await t('계속 듣기: 문장 중간에 끊겨 오는 글을 문장으로 이어, 누를 때까지 하나씩 번역한다', async () => {
    const o = await open({ flow: true }), p = o.page; await listen(p); await say(p, 'Good morning, everyone. Your yearling is broke now, and he is jogging with Dr. Hill at 3:30 p.m. every day. His shins are a little sore.', 60); await p.waitForFunction(() => /^뜻 Good morning/.test((document.querySelector('#lines .ko') || {}).textContent || '')); assert(await T(p, () => window.__voice.at - Date.now()) > 500, '말하는 도중에 첫 번역');
    await done(p, 3); assert.deepStrictEqual((await lines(p)).map(x => x[0]), ['Good morning, everyone.', 'Your yearling is broke now, and he is jogging with Dr. Hill at 3:30 p.m. every day.', 'His shins are a little sore.']); assert.strictEqual(await T(p, () => window.__talk.T.st), 'hear'); await p.waitForFunction(() => [...document.querySelectorAll('#lines .ko')].every(x => /^\(꼼꼼\)/.test(x.textContent)));
    await say(p, 'so I want to back off for two weeks', 60, 1200); await done(p, 4); assert.strictEqual((await lines(p))[3][0], 'So I want to back off for two weeks.', '부호가 없으면 말이 멈춘 뒤에'); await p.click('#btnHear'); await ended(p); const g = await T(p, () => window.__claude); assert.deepStrictEqual([g.dict.length, g.dict[0].lang, g.dict[0].gesture], [1, 'en-US', true]); assert.strictEqual(g.sample[g.sample.length - 1].tier, 'default'); assert.deepStrictEqual(await T(p, () => window.__voice.lost), []); await p.screenshot({ path: path.join(OUT, 'art-flow.png') }); await clean(o);
  });
  await t('계속 듣기: 답을 누르면 듣기를 끝내고 Claude 목소리로 말한다. 다시 듣기는 직접 누른다', async () => {
    const o = await open({ flow: true }), p = o.page; await listen(p); await say(p, 'How long are you planning to stay?', 60); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4 && !window.__talk.T.busy); assert.strictEqual(await T(p, () => window.__talk.T.st), 'hear'); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__claude.tts.length === 1); assert.deepStrictEqual(await T(p, () => [window.__claude.tts[0].text, window.__claude.tts[0].dict]), ['For three days.', 'idle']); await wait(700); assert.strictEqual(await T(p, () => window.__claude.dict.length), 1); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); await clean(o);
  });
  await t('계속 듣기: 화면을 벗어나 끝나면 들은 것을 살리고 까닭을 알린다. 한 시간이 차도', async () => {
    const o = await open({ flow: true }), p = o.page; await listen(p); await say(p, 'Good morning, everyone. We also have a', 60); await p.waitForFunction(() => /We also have a/.test((document.querySelector('#bLive') || {}).textContent || '')); await T(p, () => window.__voice.end('hidden')); await p.waitForFunction(() => /화면을 벗어나 있는 동안/.test((document.querySelector('#toast') || {}).textContent || '')); await ended(p); assert.strictEqual((await lines(p)).length, 2); await done(p, 2);
    await listen(p); await say(p, 'See you tomorrow.', 60); await p.waitForFunction(() => window.__talk.cur().items.length === 3); await T(p, () => window.__voice.end('time_limit')); await p.waitForFunction(() => /너무 오래 들어서/.test(document.querySelector('#toast').textContent)); await ended(p); await clean(o);
  });
  await t('계속 듣기: Claude가 잠깐 막히면 쉬었다가 다시 묻고, 사용량이 다 차면 알리고 그만 묻는다', async () => {
    const o = await open({ flow: true, set: { mode: 'fast' } }), p = o.page; await T(p, () => { window.__claude.sampleFail = ['upstream_error', 'upstream_error']; }); await listen(p); await say(p, 'Good morning, everyone.', 60); await done(p, 1); assert.strictEqual(await T(p, () => window.__claude.sample.filter(x => /one object per sentence/.test(x.input)).length), 3);
    await T(p, () => { window.__claude.sampleFail = { code: 'rate_limited', reason: 'usage_limit' }; }); await say(p, 'We have a small guest house.', 60); await p.waitForSelector('#btnLines'); assert.match(await text(p, '#lineFoot'), /사용량을 다 썼어요/); const n = await T(p, () => window.__claude.sample.length); await wait(1500); assert(await T(p, () => window.__claude.sample.length) <= n + 1); await clean(o);
  });
  await browser.close();
  console.log(fails ? `\n${fails}개 실패 / ${count}개` : `\n모두 통과(${count}개)`);
  process.exit(fails ? 1 : 0);
})();
