// 웹·파일 판 화면 시험(Playwright): node test/e2e.js [고를 글자]
//  · 키 넣기 → 상대 말 듣기 → 일본어·우리말·답 보기 → 고르면 일본어로 말하기 → 저절로 다시 듣기
//  · 오류(끊김·키·크레딧·몰림·거절), 이어 말하기, 꼼꼼하게, 키 없이 쓰기, 내 말로 답하기, 고치기, 상황, 지난 대화, 설정, 크게 보기, 크기·어두운 화면, 보안(CSP)·글자로만 넣기
//  · 앱으로 설치: 크롬(준비됨·기다림·안 옴·취소·이미 설치), 크롬으로 옮기기, 카카오톡, 아이폰, 컴퓨터의 QR(화면 사진에서 읽어 봄)
// 음성 인식·목소리·Claude 답은 모두 흉내다(test/mocks.js). 진짜 휴대폰·진짜 답은 따로 확인해야 한다
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion;
const FILE = 'file://' + path.join(ROOT, 'dist', `일본어통역_v${VER}.html`), WEB = path.join(ROOT, 'dist', 'web', 'tsuyaku'), BASE = 'https://jwlee1209-pixel.github.io/apps/tsuyaku/';
const only = process.argv[2] || '';
let fails = 0, count = 0;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; const t0 = Date.now(); try { await fn(); console.log('  ok  ', name + (process.env.TIME ? ` (${((Date.now() - t0) / 1000).toFixed(1)}초)` : '')); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 5).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const KEY = 'sk-ant-test-0000000000000000000000';
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  android158: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36',   // 157부터 연속 인식이 된다
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
};
// 크롬이 주는 설치 창 흉내: 띄우면 window.__prompted 가 늘고, 고른 답(accepted·dismissed)을 돌려준다
const offer = (page, outcome = 'accepted') => page.evaluate(x => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; window.__promptGesture = navigator.userActivation.isActive; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: x }); window.dispatchEvent(e); }, outcome);
const COPY = () => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } }, configurable: true }); };
// 화면 사진 속 QR 읽기(OpenCV). 파이썬 cv2 가 없으면 null
const readQR = file => { const r = require('child_process').spawnSync('python3', ['-c', 'import sys,cv2;print(cv2.QRCodeDetector().detectAndDecode(cv2.imread(sys.argv[1]))[0])', file], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
let browser;
async function open({ w = 390, h = 844, dark = false, key = true, url = FILE, ua, sr = true, api = true, pre, ls = {}, auto = false, flow = false, ask = false, pace = true, route, inst = false } = {}) {
  const seed = Object.assign({ 'tsuyaku.v1': { settings: { auto } } }, key ? { 'tsuyaku.key': { key: KEY, err: '' } } : {}, ls), S = (seed['tsuyaku.v1'] || {}).settings;
  if (S && !S.listen) S.listen = flow ? 'flow' : 'turn';   // 처음 값은 계속 듣기(flow). 한마디씩의 시험은 turn 으로
  if (S && ask) S.flowAsk = true;
  if (S && S.kit === undefined) S.kit = 'no';               // 앱 인식기는 test/e2e-own.js 에서 본다. 여기서는 받지 않는다
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: ua, isMobile: !!ua, hasTouch: !!ua });
  await ctx.addInitScript(SPEECH_MOCK);
  await ctx.addInitScript(sr ? SR_MOCK : NO_SR);
  if (api) await ctx.addInitScript(API_MOCK);
  if (!inst) await ctx.addInitScript(() => { try { delete Navigator.prototype.install; } catch (e) { /* 없음 */ } });   // 휴대폰 크롬에는 아직 없다(컴퓨터 158부터)
  // 저장해 둔 것은 처음 열 때 한 번만 넣는다(다시 열기 시험에서 덮어쓰지 않게)
  await ctx.addInitScript(o => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); }, seed);
  if (pre) await ctx.addInitScript(pre);
  await ctx.route('https://huggingface.co/**', r => r.abort());
  if (url.startsWith('https:')) await ctx.route(BASE + '**', r => {
    const f = new URL(r.request().url()).pathname.replace('/apps/tsuyaku/', '') || 'index.html', fp = path.join(WEB, f);
    if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, headers: { 'content-type': { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png', jpg: 'image/jpeg' }[f.split('.').pop()] || 'application/octet-stream' }, body: fs.readFileSync(fp) });
  });
  if (route) await route(ctx);
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::|Failed to launch/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#talk');
  if (flow && pace) await page.evaluate(() => Object.assign(window.__tsuyaku.PACE, { beat: 330, haste: 130, rest: 60 }));   // 시험의 말은 다섯 배쯤 빠르다 → 묻는 박자도 그만큼
  return { ctx, page, errors };
}
const T = (page, f, a) => page.evaluate(f, a);
const waitTurn = (page, raw) => page.waitForFunction(x => { const T = window.__tsuyaku.T; return T.item && (!x || T.item.raw === x) && !T.busy && !T.wait && !T.more && T.opts.length > 0; }, raw);
const hear = async (page, say, more = {}) => { await T(page, o => window.__sr.push(o), Object.assign({ say }, more)); await page.click('#btnHear'); };
const heard = async (page, say, more) => { await hear(page, say, more); await waitTurn(page, say[say.length - 1]); };
const STAY = ['今日は', '今日はどの辺りを', '今日はどの辺りを回る予定ですか'], STAY_S = '今日は どの辺りを 回る 予定ですか';   // 뒤엣것은 말하는 사람 흉내에 넣는 꼴(말마디마다 빈칸)
const rows = page => page.$$eval('#opts .opt[data-i]', els => els.map(e => ({ tag: e.querySelector('.tag') ? e.querySelector('.tag').textContent : '', ko: e.querySelector('.ko').textContent, ja: e.querySelector('.ja').textContent })));
const text = (page, q) => page.$eval(q, e => e.textContent);
const wait = ms => new Promise(r => setTimeout(r, ms));
const store = page => page.evaluate(() => JSON.parse(localStorage.getItem('tsuyaku.v1') || 'null'));
const clean = o => { assert.deepStrictEqual(o.errors, []); return o.ctx.close(); };
// 메뉴 안의 것 · 설정의 한 칸 · 상대 문장의 ‘…’ 안의 것 누르기, 본 화면으로 돌아오기
const menu = async (p, id) => { await p.click('#btnMenu'); await p.click(id); };
const setting = async (p, id) => { await menu(p, '#btnSet'); await p.click(`[data-set=${id}]`); };
const leave = async p => { for (let i = 0; i < 4 && !await p.locator('#talk').count(); i++) { await p.click('#btnBack'); await wait(60); } await p.waitForSelector('#talk'); };
const more = async (p, id) => { await p.click('#bMore'); await p.click(id); };
const pickSit = async (p, id) => { if (!await p.$(`[data-sit=${id}]`)) await p.click('.sitseg [data-v]:not(.on)'); await p.click(`[data-sit=${id}]`); };      // 상황은 두 묶음 가운데 하나만 보인다
const group = (p, name) => p.click(`#grps button:text-is("${name}")`);
const hushed = page => page.waitForFunction(() => window.__tsuyaku.T.st === '' && window.__speech.length > 0);
// 소리 없는 0.05초 WAV(구글 목소리 흉내)
const WAV = (() => { const n = 400, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b.toString('base64'); })();
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

(async () => {
  browser = await chromium.launch();
  await t('첫 화면(키 없음): 안내·키 넣기·예시 문구, 권하는 것은 하나만, 넘침 없음', async () => {
    const o = await open({ key: false }), p = o.page;
    assert.match(await text(p, '#board .ko'), /여기에 우리말로 나와요/); assert.strictEqual(await p.locator('#starters .opt[data-i]').count(), 6); assert.match(await text(p, '#btnIntro'), /통역 앱을 쓴다고 알리기/); assert.strictEqual(await text(p, '#exHead'), '일상 예시 문구'); assert.strictEqual(await p.locator('#grps button').count(), 6);
    assert.deepStrictEqual(await p.$$eval('#btnNew, #btnMenu, #chips, #kitBar, #a2hsCard, #setup', els => els.map(e => [e.id, !!e.offsetParent])), [['btnNew', false], ['btnMenu', true], ['setup', true], ['kitBar', false], ['chips', false]], '비울 것이 없으면 새 대화도 없고, 한마디 넷은 상대와 말할 때만'); assert.match(await text(p, '#starters .opt[data-i="1"] .read'), /^[가-힣 ,.?-]+$/, '먼저 거는 말에도 한글 발음');
    assert.match(await text(p, '#setup'), /Claude 키를 넣으면 통역을 시작할 수 있어요/); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); assert(await overflow(p) <= 0);
    await p.click('#btnKey'); await p.waitForSelector('#aiKey'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'aiKey');
    await clean(o);
  });
  await t('키 넣기: 잘못된 키는 까닭을 알리고, 맞으면 이 브라우저에만 저장하고 바로 쓴다', async () => {
    const o = await open({ key: false }), p = o.page;
    await p.click('#btnKey');
    const tryKey = async (k, re) => { await p.fill('#aiKey', k); await p.click('#aiCheck'); await p.waitForFunction(r => new RegExp(r).test(document.querySelector('#aiStat').textContent), re); };
    await tryKey('AIzaSyFAKEFAKEFAKEFAKE', '구글 키예요'); await tryKey('sk-ant-admin01-xxxxxxxxxxxxxxxxxxxxxxxx', '관리자용'); await tryKey('hello', 'sk-ant-로 시작');
    assert.strictEqual(await T(p, () => window.__api.log.length), 0, '모양이 틀린 키는 보내지 않는다');
    await T(p, () => { window.__api.fail = { status: 401, type: 'authentication_error', message: 'invalid x-api-key' }; }); await tryKey(KEY, '올바르지 않아요');
    await T(p, () => { window.__api.fail = { status: 400, type: 'invalid_request_error', message: 'Your credit balance is too low to access the Claude API.' }; }); await tryKey(KEY, '크레딧이 없어요');
    await T(p, () => { window.__api.fail = { status: 400, type: 'invalid_request_error', message: 'This key requires a workspace: set anthropic-workspace-id' }; }); await tryKey(KEY, '워크스페이스 하나');
    assert.strictEqual(await T(p, () => localStorage.getItem('tsuyaku.key')), null);
    await T(p, () => { window.__api.fail = null; }); await p.fill('#aiKey', '  ' + KEY + ' '); await p.click('#aiCheck'); await p.waitForFunction(() => /연결됨/.test(document.querySelector('#aiStat').textContent));
    const r = await T(p, () => ({ k: JSON.parse(localStorage.getItem('tsuyaku.key')), main: localStorage.getItem('tsuyaku.v1'), last: window.__api.log[window.__api.log.length - 1] }));
    assert.strictEqual(r.k.key, KEY); assert(!r.main.includes(KEY), '설정·대화 저장에는 키가 없다');
    assert.strictEqual(r.last.headers['x-api-key'], KEY); assert.strictEqual(r.last.headers['anthropic-version'], '2023-06-01'); assert.strictEqual(r.last.headers['anthropic-dangerous-direct-browser-access'], 'true');
    assert.strictEqual(r.last.body.model, 'claude-haiku-5-5'); assert.deepStrictEqual(r.last.body.thinking, { type: 'disabled' }); assert(!('temperature' in r.last.body)); assert.strictEqual(r.last.body.stream, true); assert(r.last.body.max_tokens <= 16);
    await p.click('#btnBack'); await p.waitForSelector('#talk'); assert.strictEqual(await p.locator('#setup').count(), 0);
    await setting(p, 'ai'); await p.click('#aiForget'); assert.strictEqual(await T(p, () => localStorage.getItem('tsuyaku.key')), null);
    await clean(o);
  });
  await t('듣기 → 일본어와 우리말 → 답 보기 네 개: 말이 멈추면 저절로 번역하고 대화에 남긴다', async () => {
    const o = await open(), p = o.page;
    await hear(p, STAY); await p.waitForSelector('#bLive'); assert.match(await text(p, '#btnHear b'), /듣는 중/); assert(await p.locator('#btnHear.on').count());
    await p.waitForFunction(() => document.querySelector('#bLive') && document.querySelector('#bLive').textContent === '今日はどの辺りを回る予定ですか');
    await waitTurn(p, STAY[2]);
    assert.strictEqual(await text(p, '#bJa'), '今日はどの辺りを回る予定ですか？'); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?');
    assert.deepStrictEqual(await rows(p), [{ tag: '시내', ko: '시내를 돌아볼 예정이에요.', ja: '市内を回る予定です。' }, { tag: '목장', ko: '목장에 갈 예정이에요.', ja: '牧場に行く予定です。' }, { tag: '미정', ko: '아직 정하지 않았어요.', ja: 'まだ決めていません。' }, { tag: '되묻기', ko: '재미있는 곳을 알려 주시겠어요?', ja: 'どこか面白い場所を教えていただけますか。' }]);
    assert.strictEqual(await p.locator('.ghost').count(), 0); assert.strictEqual(await p.locator('#board .heard').count(), 0, '부호만 다르면 들린 글을 따로 보이지 않는다');
    const s = await store(p); assert.strictEqual(s.cur.items.length, 1); assert.strictEqual(s.cur.items[0].ko, '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual(s.use[Object.keys(s.use)[0]].n, 1);
    const g = await T(p, () => ({ sr: window.__srLog, api: window.__api.log.map(x => ({ m: x.body.model, sys: x.body.system, u: x.body.messages[0].content, n: x.body.messages.length })) }));
    assert.strictEqual(g.sr.length, 1); assert.strictEqual(g.sr[0].lang, 'ja-JP'); assert.strictEqual(g.sr[0].cont, true); assert.strictEqual(g.api.length, 1); assert.strictEqual(g.api[0].m, 'claude-haiku-5-5'); assert(g.api[0].u.includes("PARTNER'S LATEST WORDS: 今日はどの辺りを回る予定ですか"));
    await clean(o);
  });

  await t('답이 흘러오는 동안: 번역이 먼저 보이고, 답 보기는 하나씩 붙으며, 먼저 나온 줄은 그대로다', async () => {
    const o = await open(), p = o.page;
    await T(p, () => { window.__api.gap = 60; window.__api.size = 9; });
    await hear(p, STAY); await p.waitForFunction(() => { const k = document.querySelector('#bKo'); return k && /^오늘은/.test(k.textContent) && document.querySelectorAll('#opts .opt[data-i]').length === 0; });
    assert.strictEqual(await p.locator('#opts .ghost').count(), 4); assert.strictEqual(await p.locator('#btnBasic').count(), 1);
    await p.waitForSelector('#opts .opt[data-i="0"]'); assert.strictEqual(await p.locator('#opts .ghost').count(), 3); assert.strictEqual(await p.locator('#btnBasic').count(), 0);
    await T(p, () => { window.__row0 = document.querySelector('#opts .opt[data-i="0"] .say'); });
    // 오는 도중에 첫 줄을 누르고 있다가 떼어도 눌린다
    const bx = await p.locator('#opts .opt[data-i="0"] .say').boundingBox(); await p.mouse.move(bx.x + 40, bx.y + 20); await p.mouse.down(); await p.waitForSelector('#opts .opt[data-i="1"]'); await p.mouse.up();
    await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '市内を回る予定です。');
    await waitTurn(p); assert(await T(p, () => window.__row0 === document.querySelector('#opts .opt[data-i="0"] .say')), '첫 줄이 새로 만들어지지 않았다'); assert.strictEqual((await rows(p)).length, 4);
    await clean(o);
  });

  await t('답을 누르면: 그 일본어를 소리 내고, 내가 한 말로 보이고 남으며, 답 보기는 그대로 둔다', async () => {
    const o = await open(), p = o.page;
    await T(p, () => { window.__speechMs = 500; });
    await heard(p, STAY); await p.click('#opts .opt[data-i="1"] .say');
    const s = await T(p, () => window.__speech[0]); assert.strictEqual(s.text, '牧場に行く予定です。'); assert.strictEqual(s.voice, 'Kyoko'); assert.strictEqual(s.lang, 'ja-JP'); assert.strictEqual(s.rate, 1); assert.strictEqual(s.gesture, true);
    assert(await p.locator('.mine.on').count()); assert.strictEqual(await text(p, '#btnHear b'), '말하는 중'); assert.strictEqual(await text(p, '.mine .ja'), '牧場に行く予定です。'); assert.strictEqual((await rows(p)).length, 4);
    await T(p, () => document.querySelector('#opts .opt[data-i="2"] .say').click()); assert.strictEqual(await T(p, () => window.__speech.length), 1, '바로 두 번 눌러도 한 번만');
    await p.waitForFunction(() => !document.querySelector('.mine.on')); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기');
    const it = (await store(p)).cur.items; assert.deepStrictEqual(it.map(x => [x.who, x.ja]), [['you', '今日はどの辺りを回る予定ですか？'], ['me', '牧場に行く予定です。']]);
    await p.click('.mine .again'); await p.waitForFunction(() => window.__speech.length === 2); assert.match(await text(p, '.mine .again'), /멈추기/); await p.click('.mine .again'); await p.waitForFunction(() => !document.querySelector('.mine.on')); assert.match(await text(p, '.mine .again'), /다시 말하기/);
    assert.strictEqual((await store(p)).cur.items.length, 2, '다시 말하기는 대화를 늘리지 않는다');
    await clean(o);
  });

  await t('말한 뒤 저절로 다시 듣기: 켰을 때만, 마이크를 한 번 허락한 뒤에만', async () => {
    const a = await open({ auto: true }), p = a.page;
    await p.click('#starters .opt[data-i="0"] .say'); await wait(700); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '아직 허락하기 전에는 저절로 켜지 않는다');
    await heard(p, STAY); await T(p, () => window.__sr.push({ say: ['この値段に', 'この値段についてはどうお考えですか'] })); await p.click('#opts .opt[data-i="0"] .say');
    await waitTurn(p, 'この値段についてはどうお考えですか'); assert.strictEqual(await T(p, () => window.__srLog.length), 2);
    const gap = await T(p, () => window.__srLog[1].at - window.__speech[1].at); assert(gap >= 350, `말이 끝난 뒤에 듣기 시작(${gap}ms)`);
    assert.match(await text(p, '.hist'), /오늘은 어느 쪽을 돌아보실 예정인가요/);
    await clean(a);
    const b = await open({ auto: false }); await heard(b.page, STAY); await b.page.click('#opts .opt[data-i="0"] .say'); await wait(700); assert.strictEqual(await T(b.page, () => window.__srLog.length), 1); await clean(b);
  });

  await t('다른 답 보기: 아래에 새 답을 더하고 겹치는 답은 빼며, 앞의 줄은 움직이지 않는다', async () => {
    const o = await open(), p = o.page; await heard(p, STAY); const before = await rows(p);
    await p.click('#btnMore'); await p.waitForFunction(() => !window.__tsuyaku.T.more && window.__tsuyaku.T.opts.length > 4);
    const after = await rows(p); assert.deepStrictEqual(after.slice(0, 4), before); assert.strictEqual(after.length, 8); assert.strictEqual(new Set(after.map(x => x.ja)).size, 8);
    assert(await T(p, () => /ALREADY SHOWN:\n- 市内を回る予定です。/.test(window.__api.log[1].body.messages[0].content)));
    await clean(o);
  });

  await t('알아들은 글을 Claude가 바로잡으면 들린 글도 함께 보인다. 직접 고쳐 다시 번역할 수 있다', async () => {
    const o = await open(), p = o.page; await heard(p, ['その決闘に興味がありますか']);
    assert.strictEqual(await text(p, '#bJa'), 'その血統に興味がありますか？'); assert.match(await text(p, '#board .heard'), /들린 글 その決闘に興味がありますか/);
    await more(p, '#bFix'); assert.strictEqual(await p.inputValue('#mkText'), 'その血統に興味がありますか？'); await p.fill('#mkText', '今日はどの辺りを回る予定ですか'); await p.press('#mkText', 'Enter');
    await waitTurn(p, STAY[2]); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual((await store(p)).cur.items.length, 1); assert.strictEqual((await rows(p))[0].tag, '시내');
    await clean(o);
  });
  await t('내 말로 답하기: 우리말을 쓰면 세 가지 일본어, 고르면 말한다. 일본어로 쓰면 그대로 말한다', async () => {
    const o = await open(), p = o.page; await heard(p, STAY); await p.click('#btnType'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'mkText'); assert(await p.locator('#mkGo').isDisabled());
    await p.fill('#mkText', '내일은 시간이 안 돼요'); assert.strictEqual(await text(p, '#mkGo'), '일본어로 바꾸기'); await p.click('#mkGo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3 && !window.__tsuyaku.T.make.busy);
    assert(await T(p, () => { const x = window.__api.log[1].body; return x.system.includes('exactly 3 lines') && x.messages[0].content.includes('WHAT ME WANTS TO SAY: 내일은 시간이 안 돼요') && x.messages[0].content.includes('PARTNER: 今日はどの辺りを回る予定ですか？'); }));
    await p.click('#mkOpts .opt[data-i="1"] .say'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '申し訳ありませんが、明日は難しいです。'); assert.match(await text(p, '.mine .read'), /무즈카시-데스/);
    assert.strictEqual(await p.locator('#mkText').count(), 0); assert.strictEqual((await rows(p)).length, 4, '답 보기로 돌아온다'); await wait(500);
    await p.click('#btnType'); await p.fill('#mkText', 'あとで電話します'); assert.strictEqual(await text(p, '#mkGo'), '이대로 말하기'); await p.press('#mkText', 'Enter'); await p.waitForFunction(() => window.__speech.length === 2); assert.strictEqual(await T(p, () => window.__speech[1].text), 'あとで電話します。'); assert.strictEqual(await T(p, () => window.__api.log.length), 2);
    await clean(o);
  });
  await t('내 말로 답하기: 우리말로 말하기(마이크)', async () => {
    const o = await open(), p = o.page; await T(p, () => window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'] })); await p.click('#btnKo'); await p.waitForSelector('#myLive'); assert.match(await text(p, '#btnKo'), /다 했어요/);
    await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3); assert.strictEqual(await T(p, () => window.__srLog[0].lang), 'ko-KR'); assert.strictEqual(await p.inputValue('#mkText'), '내일은 시간이 안 돼요');
    await p.click('#btnMkClose'); assert.strictEqual(await p.locator('#starters').count(), 1); await clean(o);
  });
  await t('답 보기 고쳐 말하기: 우리말로 고치거나 일본어를 바로 고친다', async () => {
    const o = await open(), p = o.page; await heard(p, STAY); await p.click('#opts .opt[data-i="0"] .edit'); assert.strictEqual(await p.inputValue('#mkText'), '시내를 돌아볼 예정이에요.');
    await p.click('#mkSwap'); assert.strictEqual(await p.inputValue('#mkText'), '市内を回る予定です。'); await p.fill('#mkText', '市内を少し回ります。'); await p.click('#mkGo'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '市内を少し回ります。');
    const last = (await store(p)).cur.items.pop(); assert.strictEqual(last.ja, '市内を少し回ります。'); assert.strictEqual(last.ko, '', '고친 일본어에 옛 우리말을 붙이지 않는다'); assert.strictEqual(last.yomi, '', '옛 발음도 붙이지 않는다'); await clean(o);
  });

  await t('인터넷이 끊기면: 까닭과 기본 답 보기, 다시 하기로 이어진다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.dead = true; }); await hear(p, ['昨日お電話でご予約された方ですか']); await p.waitForSelector('.notice'); assert.match(await text(p, '.notice'), /인터넷이 끊겼거나/); assert.match(await text(p, '#sFoot'), /기본 답 보기예요/); assert.strictEqual((await rows(p))[0].ja, 'はい、予約しています。'); assert.match(await text(p, '#bKo'), /번역하지 못했어요/);
    assert.strictEqual(await T(p, () => window.__api.log.length), 2, '한 번만 다시 묻는다'); await T(p, () => { window.__api.dead = false; }); await p.click('.notice [data-act=retry]'); await p.waitForFunction(() => !window.__tsuyaku.T.busy && !window.__tsuyaku.T.err); assert.strictEqual(await p.locator('.notice').count(), 0); assert.strictEqual(await text(p, '#sFoot'), ''); await clean(o);
  });
  await t('서버가 잠깐 바쁘면 스스로 한 번 더 묻는다. 몰림·거절은 알리고, 키·크레딧 문제는 설정으로', async () => {
    let o = await open(), p = o.page; await T(p, () => { window.__api.fail = [{ status: 529, type: 'overloaded_error' }]; }); await heard(p, STAY); assert.strictEqual(await T(p, () => window.__api.log.length), 2); assert.strictEqual(await p.locator('.notice').count(), 0);
    await T(p, () => { window.__api.fail = [{ status: 429, type: 'rate_limit_error', headers: { 'retry-after': '12' } }]; }); await heard(p, ['顔色が悪いですが具合はどうですか']); assert.match(await text(p, '.notice'), /12초 뒤/); assert.strictEqual((await rows(p))[0].ja, 'ここが痛いです。');
    await T(p, () => { window.__api.fail = null; window.__api.refusal = true; window.__api.reply = () => 'x'; }); await heard(p, ['お腹の具合はいかがですか']); assert.match(await text(p, '.notice'), /다루지 않겠다고/);
    await T(p, () => { window.__api.refusal = false; window.__api.reply = null; window.__api.fail = [{ status: 400, type: 'invalid_request_error', message: 'Your credit balance is too low' }]; }); await heard(p, ['さっきから具合が悪そうですね']); assert.match(await text(p, '.notice'), /크레딧이 없어요/); const n = await T(p, () => window.__api.log.length);
    await heard(p, ['昨日お電話でご予約された方ですか']); assert.strictEqual(await T(p, () => window.__api.log.length), n, '고칠 때까지 묻지 않는다'); assert.match(await text(p, '.notice'), /크레딧이 없어요/); await p.click('.notice .btn'); await p.waitForSelector('#aiKey'); assert.match(await text(p, '#aiStat'), /크레딧이 없어요/); await p.click('#aiCheck'); await p.waitForFunction(() => /연결됨/.test(document.querySelector('#aiStat').textContent));
    await clean(o);
  });
  await t('엉뚱한 답(빈 답·글자뿐)이 와도 화면이 멈추지 않는다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.reply = () => 'I cannot do that.'; }); await heard(p, STAY); assert.match(await text(p, '.notice'), /답 보기를 만들지 못했어요/); assert((await rows(p)).length >= 3);
    await T(p, () => { window.__api.reply = () => '   '; }); await heard(p, ['顔色が悪いですが具合はどうですか']); assert.match(await text(p, '.notice'), /빈 답/); await clean(o);
  });

  await t('번역이 끝나기 전에 상대가 이어 말하면: 앞말의 번역도 마저 나오고, 답 보기는 새 말에 맞춘다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.gap = 90; window.__api.size = 12; });
    await hear(p, STAY); await p.waitForFunction(() => window.__tsuyaku.T.busy); await T(p, () => { window.__tsuyaku.partnerSaid('その決闘に興味がありますか'); window.__api.gap = 5; });
    await waitTurn(p, 'その決闘に興味がありますか'); await p.waitForFunction(() => /오늘은 어느 쪽을 돌아보실 예정인가요/.test((document.querySelector('.hist') || {}).textContent || '')); assert.strictEqual((await rows(p))[0].ja, 'はい、興味があります。'); await wait(300);
    const s = (await store(p)).cur.items; assert.deepStrictEqual(s.map(x => x.ko), ['오늘은 어느 쪽을 돌아보실 예정인가요?', '그 혈통에 관심이 있으세요?']); await clean(o);
  });

  await t('꼼꼼하게: 빠른 번역을 먼저 보여 주고 Sonnet의 번역·답 보기로 바꾼다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false, mode: 'best' } } } }), p = o.page; await T(p, () => { window.__api.slow = 700; }); await hear(p, STAY); await p.waitForFunction(() => /^\(빠른\) 오늘은/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.strictEqual(await p.locator('#opts .ghost').count(), 4);
    await waitTurn(p); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); const g = await T(p, () => window.__api.log.map(x => x.body)); assert.deepStrictEqual(g.map(x => x.model), ['claude-haiku-5-5', 'claude-sonnet-5-6']); assert.deepStrictEqual(g[1].output_config, { effort: 'low' }); assert(!('thinking' in g[1])); assert(g[1].max_tokens >= 3000); assert(/minimal thinking/.test(g[1].system));
    const u = Object.values((await store(p)).use)[0]; assert(u.qi === 900 && u.di === 900 && u.n === 2); await clean(o);
  });
  await t('기다리지 않고 기본 답 보기: 바로 답하고, 번역은 뒤에 들어온다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false } } } }), p = o.page; await T(p, () => { window.__api.first = 900; }); await hear(p, ['昨日お電話でご予約された方ですか']); await p.click('#btnBasic'); assert.strictEqual((await rows(p))[0].ja, 'はい、予約しています。'); assert.match(await text(p, '#bKo'), /번역하는 중/);
    await p.waitForFunction(() => /\(번역\)/.test(document.querySelector('#bKo').textContent)); await wait(300); assert.strictEqual((await rows(p))[0].ja, 'はい、予約しています。', '고르던 답이 바뀌지 않는다'); await clean(o);
  });

  const mm = seen => ctx => ctx.route('https://api.mymemory.translated.net/**', r => { const u = new URL(r.request().url()), q = u.searchParams.get('q'); seen.push([u.searchParams.get('langpair'), q]); const f = seen.fail; r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(f ? { responseStatus: 429, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' } } : { responseStatus: 200, responseData: { translatedText: u.searchParams.get('langpair') === 'ja|ko' ? '간이: ' + q.length + '자' : '明日は忙しいです' } }) }); });
  await t('키 없이 쓰기: 무엇이 어디로 가는지 알리고, 켰을 때만 간이 번역으로 보낸다', async () => {
    const seen = [], o = await open({ key: false, route: mm(seen) }), p = o.page;
    await heard(p, ['今夜はどこのホテルに泊まる算段ですか']); assert.strictEqual(seen.length, 0); assert.match(await text(p, '#bKo'), /Claude 키를 넣으면/); assert.strictEqual((await rows(p))[0].ja, '市内のホテルです。');
    await p.click('#btnMt'); assert.match(await text(p, '#dialog'), /MyMemory라는 무료 번역 서버로 가요/); await p.click('#mtNo'); await heard(p, ['どこの国から来たんですか']); assert.strictEqual(seen.length, 0);
    await p.click('#btnMt'); await p.click('#mtYes'); await wait(250); await heard(p, ['お連れ様はどこの国から来たんですか']); assert.deepStrictEqual(seen, [['ja|ko', 'お連れ様はどこの国から来たんですか？']]); assert.match(await text(p, '#bKo'), /^간이:/); assert.match(await text(p, '#bVia'), /기계 번역이라 틀릴 수 있어요/); assert.strictEqual((await rows(p))[0].ja, '韓国から来ました。');
    await p.click('#btnType'); await p.fill('#mkText', '내일은 바빠요'); await p.click('#mkGo'); await p.waitForSelector('#mkOpts .opt[data-i="0"]'); assert.deepStrictEqual(seen.slice(1), [['ko|ja', '내일은 바빠요'], ['ja|ko', '明日は忙しいです。']]); assert.match(await text(p, '#mkOpts'), /明日は忙しいです。/);
    seen.fail = true; await p.click('#btnMkClose'); await heard(p, ['今朝は少し靄が出ていました']); assert.match(await text(p, '.notice'), /하루 무료 양을 다 썼어요/); assert.strictEqual(await T(p, () => window.__api.log.length), 0); await clean(o);
  });
  // ── 자동 말하기: 우리말로 말하면 고르지 않고 바로 일본어로 ──
  const KO1 = '내일은 시간이 안 돼요', JA1 = '明日は都合が悪いです。', JA2 = '明日は都合が悪いです。明後日はいかがですか？', HALF = '내일은 시간이 안 되는데', JAH = '明日は都合が悪いのですが。', KON = { 'tsuyaku.v1': { settings: { auto: false, koAuto: true } } };
  const speakKo = async (p, say, more = {}) => { await T(p, o => window.__sr.push(o), Object.assign({ say, gap: 60 }, more)); await T(p, () => { window.__tsuyaku.T.onAt = 0; }); await p.click('#btnKo'); };
  const lastWord = (p, w) => p.waitForFunction(x => { const e = document.querySelector('#myLive'); return e && e.textContent === x && Date.now(); }, w).then(h => h.jsonValue());   // 그 말이 화면에 다 나온 때
  const spoke = (p, n = 1) => p.waitForFunction(k => window.__speech.length >= k && window.__tsuyaku.T.st !== 'say', n);
  const says = p => T(p, () => window.__speech.map(x => x.text));
  await t('자동 말하기: 처음에는 꺼져 있고, ‘우리말로 말하기’에서 켜면 지금 하는 말부터 고르지 않고 일본어로 말한다', async () => {
    const o = await open(), p = o.page; assert.strictEqual(await p.locator('.autotag').count(), 0); await speakKo(p, ['내일은', KO1], { gap: 400 }); await p.waitForSelector('#koAutoNow'); assert.strictEqual(await p.isChecked('#koAutoNow'), false); assert.match(await text(p, '#koHint'), /말이 멈추면 일본어로 바꿔요/);
    await p.waitForFunction(() => document.querySelector('#myLive').textContent === '내일은'); await p.click('.autobox'); assert.strictEqual(await p.isChecked('#koAutoNow'), true); assert.match(await text(p, '#koHint'), /말이 멈추면 바로 일본어로 말해요/); assert.strictEqual(await text(p, '#myLive'), '내일은', '켜도 듣기가 끊기지 않는다');
    await spoke(p); assert.deepStrictEqual(await says(p), [JA1]); assert.strictEqual(await p.locator('#mkOpts, #mkText, #koHint').count(), 0, '고르는 칸 없이 끝난다'); const s = await store(p); assert.strictEqual(s.settings.koAuto, true); assert.deepStrictEqual(s.cur.items.map(x => [x.who, x.ja, x.ko, x.yomi]), [['me', JA1, KO1, 'あしたわ つごうが わるいです']]); assert.strictEqual(await text(p, '.mine .ja'), JA1); assert.strictEqual(await text(p, '.mine .ko'), KO1); assert.match(await text(p, '.mine .read'), /와루이데스/, '내가 한 말에는 한글 발음이 붙는다');
    const a = await T(p, () => window.__api.log.map(x => [x.body.model, /Nobody checks it first/.test(x.body.system), /WHAT ME JUST SAID: (.*)$/.exec(x.body.messages[0].content)[1]])); assert.deepStrictEqual(a[a.length - 1], ['claude-haiku-5-5', true, KO1]); assert.strictEqual(await text(p, '.autotag'), '자동'); assert.match(await p.getAttribute('#btnKo', 'aria-label'), /자동 말하기 켜짐/);
    await speakKo(p, [KO1]); await spoke(p, 2); assert.deepStrictEqual(await says(p), [JA1, JA1], '다음부터는 누르고 말하기만 하면 된다');
    // 칸이 답 보기로 바뀌는 순간에 눌린 답은 말하지 않는다(끄려던 손가락이 다른 말을 하게 하지 않는다)
    await T(p, () => { const w = new MutationObserver(() => { const b = document.querySelector('#starters .say'); if (b && window.__tsuyaku.T.st === 'say') { w.disconnect(); b.click(); window.__pressed = true; } }); w.observe(document.body, { childList: true, subtree: true }); }); await speakKo(p, [KO1]); await spoke(p, 3); await p.waitForFunction(() => window.__pressed); await wait(150); assert.strictEqual((await says(p)).length, 3); await T(p, () => { window.__speech.length = 2; });
    // 말하는 도중에 끄면 하던 대로 셋 가운데 고른다. 고르는 칸에서도 켤 수 있다
    await speakKo(p, ['내일은', KO1], { gap: 400 }); await p.waitForFunction(() => document.querySelector('#myLive') && document.querySelector('#myLive').textContent === '내일은'); await p.click('#koAutoNow'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3 && !window.__tsuyaku.T.make.busy); assert.strictEqual((await says(p)).length, 2); assert.strictEqual(await p.locator('.autotag').count(), 0);
    assert.strictEqual(await p.isChecked('#koAutoNow'), false); await p.click('#koAutoNow'); assert.strictEqual(await p.locator('.autotag').count(), 1); assert.strictEqual(await p.locator('#mkOpts .opt[data-i]').count(), 3); await p.click('#mkOpts .opt[data-i="1"] .say'); await spoke(p, 3); assert.match((await says(p))[2], /難しいです/); await clean(o);
  });
  await t('자동 말하기: 말이 멈추는 동안 미리 옮겨 두어 바로 소리가 나고, 말이 더 이어지면 앞의 것은 버린다', async () => {
    const o = await open({ ls: KON }), p = o.page; await T(p, () => { window.__api.first = 800; }); await speakKo(p, ['내일은', KO1]); const at = await lastWord(p, KO1); await spoke(p); const gap = await T(p, t => window.__speech[0].at - t, at); assert(gap > 1300 && gap < 2050, `말이 끝나고 ${gap}ms 뒤(미리 옮기지 않으면 2.3초 넘게 걸린다)`); assert.strictEqual(await T(p, () => window.__api.log.length), 1, '미리 옮긴 것을 그대로 쓴다');
    await speakKo(p, [KO1, KO1 + ' 모레 어때요'], { gap: 900 }); await spoke(p, 2); assert.strictEqual((await says(p))[1], JA2); await wait(900); assert.strictEqual((await says(p)).length, 2, '앞의 말이 따로 나가지 않는다'); assert.deepStrictEqual(await T(p, () => window.__api.log.slice(1).map(x => /SAID: (.*)$/.exec(x.body.messages[0].content)[1])), [KO1, KO1 + ' 모레 어때요']);
    // 굳은 글이 띄어쓰기만 달리 와도 다시 묻지 않고, 기다리는 시간도 처음부터 세지 않는다. 글이 자꾸 바뀌어도 미리 묻는 것은 여섯 번까지
    await speakKo(p, [KO1, '내일은 시간이 안돼요.'], { gap: 700 }); const b = await lastWord(p, KO1); await spoke(p, 3); assert(await T(p, t => window.__speech[2].at - t, b) < 2050); assert.strictEqual(await T(p, () => window.__api.log.length), 4);
    // 글이 다 굳었으면 인식기가 끝났다고 알리기를 기다리지 않는다. 아직 바뀌는 중인 글이면 기다렸다가 굳은 글로 말한다
    await speakKo(p, [KO1], { lateEnd: 1400 }); const c = await lastWord(p, KO1); await spoke(p, 4); assert(await T(p, t => window.__speech[3].at - t, c) < 2050); assert.strictEqual(await T(p, () => window.__srLive), 0); await speakKo(p, [KO1], { lateEnd: 1000, noFinal: true }); const d = await lastWord(p, KO1); await spoke(p, 5); assert(await T(p, t => window.__speech[4].at - t, d) > 2400); assert.deepStrictEqual((await says(p)).slice(3), [JA1, JA1]);
    await T(p, () => { window.__api.first = 20; window.__speech.length = 3; }); const n1 = await T(p, () => window.__api.log.length), many = Array.from({ length: 10 }, (_, i) => '가나다라마바사아자차카타'.slice(0, i + 2)); await speakKo(p, many, { gap: 520 }); await wait(4500); await spoke(p, 4); assert.strictEqual((await says(p))[3], 'はい、11文字です。'); assert(await T(p, () => window.__api.log.length) <= n1 + 7, '물은 횟수'); await clean(o);
  });
  await t('자동 말하기: 일본어 줄이 다 오면 읽는 소리를 기다리지 않고 말하고, 읽는 소리는 오는 대로 붙는다', async () => {
    const o = await open({ ls: KON }), p = o.page; await T(p, () => { window.__api.first = 900; window.__api.gap = 130; window.__api.size = 10; window.__speechMs = 1500; }); await speakKo(p, [KO1]); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await p.locator('.mine .read').count(), 0, '읽는 소리는 아직 안 왔다'); assert.strictEqual((await store(p)).cur.items[0].yomi, '');
    await p.waitForSelector('.mine .read'); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), 'say', '말하는 도중에 붙는다'); assert.match(await text(p, '.mine .read'), /와루이데스/); assert.strictEqual((await store(p)).cur.items[0].yomi, 'あしたわ つごうが わるいです'); await spoke(p); assert.deepStrictEqual(await says(p), [JA1]); assert.deepStrictEqual(await T(p, () => window.__spoken), [JA1], '소리가 끊기지 않는다'); assert.strictEqual(await p.locator('.mine .read').count(), 1);
    // 일본어 줄이 도중에 끊기면 그 말은 소리 내지 않는다
    await T(p, () => { Object.assign(window.__api, { first: 20, gap: 4, size: 26 }); window.__speechMs = 120; window.__api.reply = () => '{"ja":"明日は都合が'; }); await speakKo(p, [KO1]); await p.waitForSelector('.notice'); assert.strictEqual((await says(p)).length, 1); await clean(o);
  });
  await t('자동 말하기: 덜 끝난 말이면 더 기다린다. 휴대폰은 다시 켜서 이어 듣고, ‘다 했어요’를 누르면 바로', async () => {
    const o = await open({ ls: KON }), p = o.page; await speakKo(p, [HALF]); let at = await lastWord(p, HALF); await spoke(p); let gap = await T(p, t => window.__speech[0].at - t, at); assert(gap > 2800 && gap < 3700, `컴퓨터 ${gap}ms`); assert.strictEqual((await says(p))[0], JAH);
    await speakKo(p, [HALF]); at = await lastWord(p, HALF); await wait(420); await p.click('#btnKo'); await spoke(p, 2); gap = await T(p, t => window.__speech[1].at - t, at); assert(gap < 1300, `누르면 바로 ${gap}ms`); await clean(o);
    const q = await open({ ls: KON, ua: UA.android }), m = q.page; await T(m, () => window.__sr.push({ say: ['내일은 시간이 안 되는데'], gap: 60 }, { say: ['모레는', '모레는 어떠세요'], gap: 200 })); await m.click('#btnKo'); await spoke(m); assert.deepStrictEqual(await says(m), ['明日は都合が悪いのですが、明後日はいかがですか？']); assert.deepStrictEqual(await T(m, () => window.__srLog.map(x => x.lang + x.cont)), ['ko-KRfalse', 'ko-KRfalse']); assert.strictEqual((await store(m)).cur.items[0].ko, HALF + ' 모레는 어떠세요');
    // 더 말하지 않으면 한 번만 더 들어 보고 그대로 말한다. 끝난 말이면 다시 켜지 않는다. 자동 말하기가 꺼져 있으면 예전처럼 바로 끝낸다
    await T(m, () => { window.__srLog.length = 0; }); await speakKo(m, [HALF]); await spoke(m, 2); assert.strictEqual((await says(m))[1], JAH); assert.strictEqual(await T(m, () => window.__srLog.length), 2); await speakKo(m, [KO1]); await spoke(m, 3); assert.strictEqual(await T(m, () => window.__srLog.length), 3);
    await T(m, () => { window.__tsuyaku.store.settings.koAuto = false; window.__srLog.length = 0; }); await speakKo(m, [HALF]); await m.waitForSelector('#mkOpts .opt[data-i="2"]'); assert.strictEqual(await T(m, () => window.__srLog.length), 1); assert.strictEqual(await T(m, () => window.__srLive), 0); await clean(q);
    // 연속 인식이 되는 안드로이드 크롬(157부터): 문장 사이에 잠깐 쉬어도 끊지 않고 끝까지 듣고 한 번에 말한다. 자동 말하기가 꺼져 있으면 예전 그대로
    const r = await open({ ls: KON, ua: UA.android158 }), s = r.page; await speakKo(s, [KO1, KO1 + ' 모레 어때요'], { gap: 1000 }); await spoke(s); assert.deepStrictEqual(await says(s), [JA2]); assert.deepStrictEqual(await T(s, () => window.__srLog.map(x => x.cont)), [true]); await T(s, () => { window.__tsuyaku.store.settings.koAuto = false; }); await speakKo(s, [KO1]); await s.waitForSelector('#mkOpts .opt[data-i="2"]'); assert.deepStrictEqual(await T(s, () => window.__srLog.map(x => x.cont)), [true, false]); await clean(r);
  });
  await t('자동 말하기: 그만두면 말하지 않는다(닫기·Esc·상대 말 듣기·끄기·설정으로 나가기·화면을 벗어남)', async () => {
    const o = await open({ ls: KON }), p = o.page, going = async () => { await T(p, () => { window.__api.first = 1500; }); await speakKo(p, [KO1]); await p.waitForFunction(() => window.__tsuyaku.T.make && window.__tsuyaku.T.make.kind === 'auto'); assert.match(await text(p, '#koHint'), /일본어로 바꾸는 중/); assert.strictEqual(await text(p, '#myLive'), KO1); };
    await going(); await p.click('#btnMkClose'); await wait(1300); assert.strictEqual(await T(p, () => window.__tsuyaku.T.make), null); await going(); await p.keyboard.press('Escape'); await wait(1300); assert.strictEqual(await T(p, () => window.__tsuyaku.T.make), null);
    await going(); await T(p, () => window.__sr.push({ say: ['今日はどの辺りを回る予定ですか'], wait: 900 })); await p.click('#btnHear'); await waitTurn(p); assert.strictEqual((await store(p)).cur.items.length, 1); assert.strictEqual((await says(p)).length, 0);
    await going(); await T(p, () => { window.__api.first = 20; }); await p.click('#koAutoNow'); await p.waitForSelector('#mkOpts .opt[data-i="2"]'); await wait(1300); assert.strictEqual((await says(p)).length, 0); await p.click('#btnMkClose'); await T(p, () => { window.__tsuyaku.store.settings.koAuto = true; });
    // 그새 화면을 벗어났으면 소리 내지 않고, 돌아와서 눌러 말하게 남겨 둔다
    await going(); await menu(p, '#btnSet'); await wait(1400); assert.strictEqual((await says(p)).length, 0); await leave(p); assert.strictEqual(await text(p, '#mkOpts .ja'), JA1); assert.match(await text(p, '#mkOpts .read'), /와루이데스/); await p.click('#mkOpts .say'); await spoke(p); assert.deepStrictEqual(await says(p), [JA1]);
    await going(); await T(p, () => Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })); await p.waitForSelector('#mkOpts .opt[data-i="0"]'); await wait(200); assert.strictEqual((await says(p)).length, 1); await T(p, () => { delete document.visibilityState; }); assert.strictEqual((await store(p)).cur.items.filter(x => x.who === 'me').length, 1); await clean(o);
  });
  await t('자동 말하기: 옮기지 못했거나 말이 안 되는 소리면 소리 내지 않고 글과 까닭을 보여 준다', async () => {
    const o = await open({ ls: KON }), p = o.page, KOX = '그 짐수레는 언제 돌려드리면 될까요'; await T(p, () => { window.__api.dead = true; }); await speakKo(p, [KOX]); await p.waitForSelector('.notice'); assert.match(await text(p, '.notice'), /인터넷이 끊겼거나/); assert.strictEqual(await p.inputValue('#mkText'), KOX); assert.strictEqual((await says(p)).length, 0);
    await speakKo(p, ['화장실이 어디예요']); await spoke(p); assert.deepStrictEqual(await says(p), ['お手洗いはどこですか。'], 'Claude에 닿지 않아도 적어 둔 말은 바로 말한다'); await T(p, () => { window.__speech.length = 0; }); await speakKo(p, [KOX]); await p.waitForSelector('.notice'); await T(p, () => { window.__api.dead = false; }); await p.click('.notice [data-act=retry]'); await spoke(p); assert.deepStrictEqual(await says(p), ['はい、' + KOX.replace(/\s/g, '').length + '文字です。']);
    const n0 = await T(p, () => window.__api.log.length); await speakKo(p, ['으어어']); await p.waitForSelector('.notice'); assert.strictEqual(await T(p, () => window.__api.log.length), n0 + 1); assert.match(await text(p, '.notice'), /분명하지 않아 소리 내지 않았어요/); assert.strictEqual(await p.locator('.notice .btn').count(), 0); assert.strictEqual((await says(p)).length, 1); await p.fill('#mkText', KO1); await p.click('#mkGo'); await p.waitForSelector('#mkOpts .opt[data-i="2"]'); assert.strictEqual((await says(p)).length, 1, '고쳐 쓴 글은 고른 뒤에'); await p.click('#btnMkClose');
    for (const bad of ['내일은 안 됩니다.', '{"ja":"내일은 안 됩니다."}', 'I am not sure what you mean.']) { await T(p, b => { window.__api.reply = () => b; }, bad); await speakKo(p, [KOX]); await p.waitForSelector('.notice'); assert.strictEqual((await says(p)).length, 1, bad); await p.click('#btnMkClose'); }
    await T(p, () => { window.__api.reply = null; window.__api.fail = { status: 401, type: 'authentication_error' }; }); await speakKo(p, [KOX]); await p.waitForSelector('.notice'); assert.match(await text(p, '.notice'), /키가 올바르지 않아요/); assert.strictEqual(await p.locator('.notice .btn').count(), 1);
    await T(p, () => { window.__sr.push({}); window.__tsuyaku.T.onAt = 0; }); await p.click('#btnKo'); await wait(500); await p.click('#btnKo'); await p.waitForFunction(() => !window.__tsuyaku.T.make); assert.strictEqual((await says(p)).length, 1); await clean(o);
  });
  await t('자동 말하기: 상대 말을 듣다가 눌러도 되고, 말한 뒤에는 저절로 상대 말 듣기로 이어진다', async () => {
    const o = await open({ flow: true, auto: true, ls: { 'tsuyaku.v1': { settings: { auto: true, koAuto: true, listen: 'flow' } } } }), p = o.page; await T(p, s => window.__voice.say(s), STAY_S); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 1 && window.__tsuyaku.cur().items[0].ko);
    await T(p, () => { window.__srOld = true; }); await speakKo(p, [KO1]); await lastWord(p, KO1); await T(p, () => { window.__srOld = false; }); await spoke(p); await p.waitForFunction(() => window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.flow); assert.deepStrictEqual(await T(p, () => window.__srLog.map(x => x.lang)), ['ja-JP', 'ko-KR', 'ja-JP']); assert.strictEqual(await T(p, () => window.__tsuyaku.T.back), true, '듣던 중이었으니 조용해도 오래 기다린다');
    await T(p, () => window.__voice.say('その 決闘に 興味が ありますか')); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 3); assert.deepStrictEqual((await T(p, () => window.__tsuyaku.cur().items.map(x => x.who))), ['you', 'me', 'you']); assert.strictEqual((await says(p)).length, 1); const a = await T(p, () => window.__api.log.map(x => x.body.messages[0].content).find(x => /JUST SAID/.test(x))); assert(a.includes('PARTNER: 今日はどの辺りを回る予定ですか'), a); assert(!a.includes('ABOUT ME') && a.includes('SITUATION:')); await clean(o);
  });
  await t('자동 말하기(키 없음): 앱에 적어 둔 말이면 바로 말하고, 묻는 말인지 모르면 둘 다 보여 주며, 없는 말이면 까닭과 비슷한 문장을', async () => {
    const seen = [], o = await open({ key: false, route: mm(seen), ls: KON }), p = o.page; await speakKo(p, ['화장실이', '화장실이 어디예요']); await spoke(p); assert.deepStrictEqual(await says(p), ['お手洗いはどこですか。']); assert.strictEqual(await p.locator('#mkOpts').count(), 0); assert.deepStrictEqual((await store(p)).cur.items.map(x => [x.ja, x.ko, x.yomi]), [['お手洗いはどこですか。', '화장실이 어디인가요?', 'おてあらいわ どこですか']]); assert.match(await text(p, '.mine .read'), /도코데스카/);
    await speakKo(p, ['안녕하세요', '안녕하세요 저는 한국에서 왔어요']); await spoke(p, 2); assert.strictEqual((await says(p))[1], 'こんにちは。韓国から来ました。', '두 문장도');
    await speakKo(p, ['괜찮아요']); await p.waitForSelector('#mkOpts .opt[data-i="1"]'); await wait(400); assert.strictEqual((await says(p)).length, 2, '소리 내지 않는다'); assert.deepStrictEqual((await p.$$eval('#mkOpts .opt[data-i]', els => els.map(e => [e.querySelector('.tag').textContent, e.querySelector('.ja').textContent]))), [['하는 말', '大丈夫です。'], ['묻는 말', '大丈夫ですか。']]); assert.match(await text(p, '#side'), /둘 다 보여 드려요/); await p.click('#mkOpts .opt[data-i="1"] .say'); await spoke(p, 3); assert.strictEqual((await says(p))[2], '大丈夫ですか。');
    await speakKo(p, ['수건 세 장 더 주세요']); await p.waitForSelector('.notice'); assert.strictEqual((await says(p)).length, 3, '수가 다르면 같은 말이 아니다'); assert.match(await text(p, '.notice'), /Claude 키를 넣거나/); assert.strictEqual(await p.inputValue('#mkText'), '수건 세 장 더 주세요'); await p.click('#btnMkClose');
    await speakKo(p, ['와이파이 비밀번호 좀 적어 주세요']); await p.waitForSelector('.notice'); assert.match(await text(p, '.notice'), /비슷한 문장을 보여 드려요/); assert((await p.locator('#mkOpts .opt[data-i]').count()) > 0); assert.strictEqual((await says(p)).length, 3); assert.strictEqual(seen.length, 0, '켜지 않은 번역 서버로 보내지 않는다'); await clean(o);
    // 간이 번역이 만든 말은 켜 두었어도 고르게 한다. 하루 양이 정해져 있어 미리 보내지도 않는다. 적어 둔 말이면 보내지 않는다
    const s2 = [], q = await open({ key: false, route: mm(s2), ls: { 'tsuyaku.v1': { settings: { auto: false, koAuto: true, mt: true } } } }), n = q.page; await speakKo(n, ['내일은 바빠요']); await lastWord(n, '내일은 바빠요'); await wait(900); assert.strictEqual(s2.length, 0); await n.waitForSelector('#mkOpts .opt[data-i="0"]'); await wait(300); assert.strictEqual((await says(n)).length, 0); assert.match(await text(n, '#side'), /간이 번역이에요/); assert.deepStrictEqual(s2.map(x => x[0]), ['ko|ja', 'ja|ko']); await n.click('#mkOpts .say'); await spoke(n); assert.deepStrictEqual(await says(n), ['明日は忙しいです。']);
    await speakKo(n, ['감사합니다']); await spoke(n, 2); assert.strictEqual((await says(n))[1], 'ありがとうございます。'); assert.strictEqual(s2.length, 2); await clean(q);
  });
  await t('우리말로 말하기(키 없음, 자동 끔): 적어 둔 말이면 그 문장을 보여 주고, 누르면 말한다', async () => {
    const o = await open({ key: false }), p = o.page; await speakKo(p, ['택시 좀 불러 주세요']); await p.waitForSelector('#mkOpts .opt[data-i="0"]'); await wait(300); assert.strictEqual((await says(p)).length, 0); assert.strictEqual(await text(p, '#mkOpts .ja'), 'タクシーを呼んでいただけますか。'); assert.strictEqual(await p.locator('.notice').count(), 0); await p.click('#mkOpts .say'); await spoke(p); assert.deepStrictEqual(await says(p), ['タクシーを呼んでいただけますか。']); await clean(o);
  });
  await t('자동 말하기: 글로 쓴 말은 늘 고르고, 설정에서도 켜고 끄며, 처음 값으로 돌리면 꺼진다', async () => {
    const o = await open(), p = o.page; await menu(p, '#btnSet'); assert.strictEqual(await text(p, '[data-set=ko] small'), '자동 말하기 꺼짐'); await p.click('[data-set=ko]'); assert.strictEqual(await text(p, 'h1'), '우리말로 말하기'); assert(!/Claude 키가 없어/.test(await text(p, '#set-ko'))); await p.click('#optKoAuto'); assert.strictEqual((await store(p)).settings.koAuto, true); await p.click('#btnBack'); await p.waitForSelector('[data-set=ko]'); assert.strictEqual(await text(p, '[data-set=ko] small'), '자동 말하기 켜짐');
    await p.click('[data-set=ai]'); await p.click('[aria-label="번역 방식"] [data-v=best]'); assert.match(await text(p, '#aiSet'), /자동 말하기는 늘 빠르게 해요/); await leave(p); await p.click('#btnType'); assert.strictEqual(await p.locator('.autobox').count(), 0); await p.fill('#mkText', KO1); await p.press('#mkText', 'Enter'); await p.waitForSelector('#mkOpts .opt[data-i="2"]'); assert.strictEqual((await says(p)).length, 0); assert.strictEqual(await p.locator('.autobox').count(), 0); await p.click('#btnMkClose');
    await T(p, () => { window.__api.log.length = 0; }); await speakKo(p, [KO1]); await spoke(p); assert.deepStrictEqual(await T(p, () => window.__api.log.map(x => x.body.model)), ['claude-haiku-5-5'], '꼼꼼하게를 골랐어도 자동 말하기는 빠른 모델로'); await setting(p, 'reset'); await p.click('#rsSet'); assert.match(await text(p, '#dialog'), /돌아가는 것: 번역 방식, .*자동 말하기/); await p.click('#cfYes'); assert.strictEqual((await store(p)).settings.koAuto, false); await clean(o);
    for (const bad of ['yes', 1, null]) { const q = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false, koAuto: bad } } } }); assert.strictEqual(await T(q.page, () => window.__tsuyaku.store.settings.koAuto), false, '저장된 값이 이상하면 꺼진 것으로'); await clean(q); }
    const k = await open({ key: false }); await setting(k.page, 'ko'); assert.match(await text(k.page, '#set-ko'), /Claude 키가 없어, 앱에 적어 둔 문장과 같은 말일 때만/); await clean(k);
  });
  await t('자동 말하기: 아이폰은 누른 자리에서 소리 길을 한 번 열어 둔다', async () => {
    const o = await open({ ls: KON, ua: UA.iphone }), p = o.page; await speakKo(p, [KO1]); await spoke(p, 2); const x = await T(p, () => window.__speech.map(s => [s.text, s.volume, s.gesture])); assert.deepStrictEqual(x[0], [' ', 0, true]); assert.deepStrictEqual(x[1].slice(0, 2), [JA1, 1]); await speakKo(p, [KO1]); await spoke(p, 3); assert.deepStrictEqual(await says(p), [' ', JA1, JA1]); await clean(o);
    const q = await open({ ua: UA.iphone }), n = q.page; await speakKo(n, [KO1]); await n.waitForSelector('#mkOpts .opt[data-i="2"]'); assert.strictEqual((await says(n)).length, 0, '꺼 두었으면 아무 소리도 내지 않는다'); await clean(q);
  });
  await t('자동 말하기: 상대 말이 길어도, 작은 화면·큰 글자에서도 내 말과 켜고 끄는 칸이 다 보인다', async () => {
    for (const [w, h, size] of [[390, 844, 'm'], [390, 700, 'm'], [344, 740, 'm'], [320, 568, 'm'], [360, 640, 'xl'], [844, 390, 'm'], [1200, 760, 'm']]) {
      const o = await open({ w, h, ls: { 'tsuyaku.v1': { settings: { auto: false, koAuto: true, size } } } }), p = o.page; await T(p, () => { window.__speechMs = 900; }); await heard(p, ['昨日の夜に荷車で着いた繁殖牝馬が今朝は少し疲れているように見えたので今日は休ませて明日天気が良ければ小さい放牧地に出して来週は獣医さんに診てもらうつもりです']);
      const tag = await T(p, () => { const a = document.querySelector('.autotag').getBoundingClientRect(), i = document.querySelector('#btnKo svg').getBoundingClientRect(), r = document.querySelector('#btnHear').getBoundingClientRect(); return { icon: i.right - 7 - a.left, next: a.right - r.left, left: a.left }; }); assert(tag.icon <= 1 || tag.icon < 5 && w < 380, `${w} ${size} 표가 마이크 그림을 가림 ${JSON.stringify(tag)}`); assert(tag.next <= 0, `${w} 표가 옆 단추에 닿음`);
      await speakKo(p, [KO1, KO1 + ' ' + '그래서 다음 주 화요일이나 수요일에 다시 만나면 좋겠어요'], { gap: 300, wait: 500 }); await wait(250); assert.deepStrictEqual(await T(p, () => { const y = q => document.querySelector(q).getBoundingClientRect(); return [document.querySelector('#myLive').textContent, y('.autobox').bottom <= y('.dock').top + 1, y('#side .shead').top >= y('.top').bottom - 1]; }), ['듣는 중', true, true], `${w}x${h} ${size} 누르자마자 켜고 끄는 칸까지 다 보인다`); await p.waitForFunction(() => /좋겠어요/.test(document.querySelector('#myLive').textContent)); await wait(60); const g = await T(p, () => { const d = document.querySelector('.dock').getBoundingClientRect().top, top = document.querySelector('.top').getBoundingClientRect().bottom, box = q => document.querySelector(q).getBoundingClientRect(); return [box('#myLive').top >= top, box('#myLive').bottom <= d + 1, box('#side .shead').top >= top - 1, d - box('.autobox').bottom]; }); assert.deepStrictEqual(g.slice(0, 3), [true, true, true], `${w}x${h} ${size} ${JSON.stringify(g)}`); assert(await overflow(p) <= 0); await p.screenshot({ path: path.join(OUT, `auto${w}${size}.png`) });
      await p.waitForFunction(() => window.__tsuyaku.T.st === 'say'); const b = await T(p, () => { const B = document.querySelector('#btnHear').getBoundingClientRect(), R = document.createRange(); return [...document.querySelectorAll('#btnHear b, #btnHear small')].flatMap(e => { R.selectNodeContents(e); return [...R.getClientRects()].map(r => Math.min(r.top - B.top, B.bottom - r.bottom, r.left - B.left, B.right - r.right)); }); }); assert(Math.min(...b) >= 3, `${w}x${h} 말하는 동안 단추의 글이 넘침 ${b.map(Math.round)}`); await p.screenshot({ path: path.join(OUT, `autosay${w}${size}.png`) }); await clean(o);
    }
  });
  await t('긴 일본어는 나눠서 끝까지 읽고, 멈추면 남은 것도 읽지 않는다', async () => {
    const LONGJA = '九月のセリで一歳の牝馬を買いまして、翌朝には牧場に着きました。それからは小さい放牧地に出しています。火曜日に獣医さんが左の前脚を診て、問題ないと言っていました。二週間後ぐらいから鞍を置いて慣らしたいと思っています。それでよろしいですか？';
    const o = await open({ ls: KON }), p = o.page; await T(p, x => { window.__api.reply = () => JSON.stringify({ ja: x }); }, LONGJA); await speakKo(p, [KO1]); await spoke(p); const x = await says(p), want = await T(p, s => window.__tsuyaku.sayText(s), LONGJA); assert(x.length >= 2 && x.join('') === want, x.join(' | ')); assert(x.every(s => s.length <= 72)); assert.deepStrictEqual(await T(p, () => window.__spoken), x, '끝까지 읽은 뒤에 말하기가 끝난다'); assert.deepStrictEqual((await store(p)).cur.items.map(i => i.ja), [LONGJA]);
    await T(p, () => { window.__speechMs = 500; window.__spoken = []; }); await p.click('.again'); await wait(700); await p.click('#btnHear'); await wait(900); assert.strictEqual(await T(p, () => window.__spoken.length), 1); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), ''); await clean(o);
  });

  await t('혼자 연습하기: 키가 없어도 우리말과 답 보기가 나온다', async () => { const o = await open({ key: false }), p = o.page; await p.click('#btnDemo'); await waitTurn(p); assert.strictEqual(await text(p, '#bKo'), '일본은 처음이세요?'); assert.strictEqual((await rows(p))[0].tag, '처음'); assert.strictEqual(await T(p, () => window.__speech[0].text), '日本は初めてですか。'); await clean(o); });
  await t('상황 고르기: 두 묶음, 고른 것의 한 줄 설명, 작은 화면에서도 단추가 보이고, 첫 화면이 바뀐다', async () => {
    for (const [w, h, dark] of [[320, 568, false], [360, 600, true], [390, 844, false], [1280, 800, false]]) {
      const o = await open({ w, h, dark }), p = o.page; await p.click('#btnSit'); assert.deepStrictEqual(await p.$$eval('.sitseg button', els => els.map(e => [e.textContent, e.getAttribute('aria-checked')])), [['여행·생활', 'true'], ['경마·목장', 'false']]); assert.deepStrictEqual(await p.$$eval('.sits', els => els.map(e => e.children.length)), [14]); assert.match(await text(p, '#sitSub'), /^일상 /); assert.strictEqual(await p.locator('[data-sit][aria-checked=true]').count(), 1);
      for (const id of ['entry', 'rail', 'car', 'onsen', 'sight', 'help', 'track', 'stud', 'mare', 'train', 'rehab', 'sale', 'vet']) await pickSit(p, id); assert.deepStrictEqual(await p.$$eval('.sits', els => els.map(e => e.children.length)), [8]); await pickSit(p, 'train'); assert.strictEqual(await text(p, '#sitSub'), '트레이닝센터 육성목장과 트레센: 순치, 조교'); assert.strictEqual(await p.getAttribute('[data-sit=train]', 'aria-checked'), 'true'); assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.sit), 'train');
      const g = await T(p, () => { const d = document.querySelector('#dialog'), b = document.querySelector('#sitOk').getBoundingClientRect(), wide = [...d.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }).length; return { x: d.scrollWidth - d.clientWidth, ok: b.top >= 0 && b.bottom <= innerHeight, wide, top: document.elementFromPoint(b.left + 5, b.top + 20).id }; }); assert.deepStrictEqual(g, { x: 0, ok: true, wide: 0, top: 'sitOk' }, `${w}x${h}`);
      await p.screenshot({ path: path.join(OUT, `sit${w}${dark ? 'd' : ''}.png`) }); await p.click('#sitOk'); assert.strictEqual(await text(p, '#sitName'), '트레이닝센터'); assert.deepStrictEqual(await p.$$eval('#grps button', els => els.map(e => e.textContent)), ['1세마', '신마', '경주마', '보기', '비용', '기본']); assert.strictEqual(await text(p, '#exHead'), '트레이닝센터 예시 문구'); assert(await overflow(p) <= 0);
      await p.click('#btnSit'); assert.strictEqual(await p.getAttribute('[data-sit=train]', 'aria-checked'), 'true', '지금 상황이 든 묶음으로 열린다'); await pickSit(p, 'rail'); assert.match(await text(p, '#sitSub'), /^전철·버스 /); await p.screenshot({ path: path.join(OUT, `sitlife${w}${dark ? 'd' : ''}.png`) }); await p.click('#sitOk'); assert.deepStrictEqual(await p.$$eval('#grps button', els => els.map(e => e.textContent)), ['표', '신칸센', '전철', '버스', '문제', '기본']); await clean(o);
    }
    const o = await open(), p = o.page; await p.click('#btnSit'); await pickSit(p, 'entry'); await p.keyboard.press('Escape'); assert.match(await text(p, '#sitNoteLine'), /심사대 앞에서는 휴대폰을 못 쓸 수 있어요.*동물검역 카운터/); await group(p, '도움'); assert.match(await text(p, '#starters'), /한국어 통역을 부탁할 수 있을까요/); await group(p, '목적'); await p.click('#starters .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), 'パスポートです。どうぞ。'); await clean(o);
  });
  await t('여행 자리(키 없이): 정해 둔 말은 우리말과 그 말에 맞는 답이 바로 나오고, 낱말을 짜 맞춘 말에는 틀릴 수 있다고 알린다', async () => {
    const o = await open({ key: false }), p = o.page; await p.click('#btnSit'); await pickSit(p, 'rail'); await p.click('#sitOk'); const say = async ja => { await T(p, x => window.__tsuyaku.partnerSaid(x), ja); await waitTurn(p); };
    await say('反対側のホームです'); assert.strictEqual(await text(p, '#bKo'), '반대쪽 승강장입니다.'); assert.deepStrictEqual((await rows(p)).map(r => r.tag), ['어디', '몇 시', '이 표로', '알겠어요']); assert.strictEqual(await p.locator('.via').count(), 0);
    await say('銀座線に乗って、三つ目の駅で降りてください'); assert.strictEqual(await text(p, '#bKo'), '긴자선을 타고 세 번째 역에서 내리세요.'); assert.match(await text(p, '.via'), /틀릴 수 있어요/); assert((await rows(p)).length >= 3); assert.strictEqual((await store(p)).cur.items.slice(-1)[0].src, 'made');
    await p.click('#btnSit'); await pickSit(p, 'help'); await p.click('#sitOk'); await say('いつなくしましたか'); assert.strictEqual((await rows(p))[0].ko, '조금 전입니다.'); await say('地震です。落ち着いてください'); assert.match(await text(p, '#bKo'), /지진입니다\. 침착하세요\./); assert.match((await rows(p))[0].ko, /대피/); await clean(o);
    const o2 = await open(), q = o2.page; await q.click('#btnSit'); await pickSit(q, 'shop'); await q.click('#sitOk'); await T(q, () => window.__tsuyaku.partnerSaid('鏡はこちらです')); await waitTurn(q); assert.strictEqual(await T(q, () => window.__api.log.length), 1, '키가 있으면 짜 맞춘 말 대신 Claude 에게 묻는다'); await clean(o2);
  });
  await t('여행의 알림: 렌터카의 면허, 면세의 바뀐 절차, 보조 배터리, 급할 때 거는 번호(누르면 전화 앱)', async () => {
    const o = await open({ w: 360, h: 640 }), p = o.page, note = async id => { await p.click('#btnSit'); await pickSit(p, id); await p.click('#sitOk'); return p.locator('#sitNoteLine').count().then(n => (n ? text(p, '#sitNoteLine') : '')); };
    assert.match(await note('car'), /국제운전면허증과 여권/); assert.match(await note('shop'), /2026년 11월부터 면세가 바뀌었어요.*짐을 부치기 전에/); assert.match(await note('air'), /보조 배터리는 부칠 수 없어요.*2개까지/); assert.strictEqual(await note('food'), ''); assert.match(await note('help'), /110.*119.*050-3816-2787/);
    assert.deepStrictEqual(await p.$$eval('#sitNoteLine a.tel', els => els.map(e => [e.textContent, e.getAttribute('href'), e.getBoundingClientRect().height >= 24])), [['110', 'tel:110', true], ['119', 'tel:119', true], ['050-3816-2787', 'tel:05038162787', true]]); assert(await overflow(p) <= 0); await p.screenshot({ path: path.join(OUT, 'help360.png') }); await clean(o);
  });
  await t('예시 문구를 잇달아 누르면: 대화의 맨 아래(방금 한 말)가 보이고, 고르던 목록은 화면에서 밀리지 않는다', async () => {
    const look = p => T(p, () => { const sc = document.querySelector('#scroll'), wide = getComputedStyle(sc).display === 'grid', box = wide ? document.querySelector('#feed') : sc, B = box.getBoundingClientRect(), m = [...document.querySelectorAll('#feed .mine')].pop(), L = m.getBoundingClientRect(); return { wide, ja: m.querySelector('.ja').textContent, seen: L.top >= B.top - 1 && L.bottom <= B.bottom + 1, end: Math.abs(box.scrollHeight - box.clientHeight - box.scrollTop) <= 1, list: Math.round(document.querySelector('#starters').getBoundingClientRect().top - B.top), H: B.height, say: window.__tsuyaku.T.st }; });
    const still = p => p.waitForFunction(() => { const s = [...document.querySelectorAll('#scroll, #feed')].map(e => e.scrollTop).join(), same = s === window.__y; window.__y = s; return same && window.__tsuyaku.T.st !== 'say'; }, null, { polling: 120 });
    for (const [w, h, ua, size] of [[1200, 760, null, 'm'], [860, 720, null, 'm'], [390, 844, UA.android, 'm'], [360, 640, UA.android, 'xl'], [844, 390, UA.android, 'm']]) {
      const o = await open({ w, h, ua: ua || undefined, auto: true, ls: { 'tsuyaku.v1': { settings: { auto: true, size } } } }), p = o.page, name = `${w}x${h}`; await p.click('#btnSit'); await pickSit(p, 'train'); await p.click('#sitOk'); await T(p, () => { window.__tsuyaku.MIC.granted = true; }); let before = null;
      for (let i = 0; i < 9; i++) {
        await T(p, k => { window.__tsuyaku.T.pickAt = 0; document.querySelector(`#starters .opt[data-i="${k}"] .say`).click(); }, i % 6); await wait(30); await still(p); const g = await look(p); assert(g.seen, `${name} ${i + 1}번째: 방금 한 말이 안 보임 ${JSON.stringify(g)}`); assert.strictEqual(g.ja, (await p.$$eval('#starters .opt[data-i] .ja', els => els.map(e => e.textContent)))[i % 6]);
        if (g.wide) assert(g.end, `${name} ${i + 1}: 맨 아래가 아님`); else { assert(g.list < g.H - 40, `${name} ${i + 1}: 문장 목록이 화면 밖`); if (i > 5) assert(Math.abs(g.list - before) <= 4, `${name} ${i + 1}: 목록이 밀림 ${before} → ${g.list}`); } before = g.list;
      }
      await wait(500); assert((await look(p)).seen, name + ' 다시 듣기 시작한 뒤'); await p.screenshot({ path: path.join(OUT, `say${w}.png`) }); await clean(o);
    }
  });
  await t('답 보기를 누르면: 상대 말을 위에 두고, 여러 번 말해 화면을 넘치면 방금 한 말로', async () => {
    for (const [w, h, ua] of [[1200, 760, null], [390, 844, UA.android]]) {
      const o = await open({ w, h, ua: ua || undefined }), p = o.page; await heard(p, STAY); const see = () => T(p, () => { const sc = document.querySelector('#scroll'), box = getComputedStyle(sc).display === 'grid' ? document.querySelector('#feed') : sc, B = box.getBoundingClientRect(), b = document.querySelector('#board').getBoundingClientRect(), L = [...document.querySelectorAll('#feed .mine')].pop().getBoundingClientRect(); return { board: Math.round(b.top - B.top), seen: L.top >= B.top - 1 && L.bottom <= B.bottom + 1 }; });
      const pick = async i => { await T(p, k => { window.__tsuyaku.T.pickAt = 0; document.querySelector(`#opts .opt[data-i="${k}"] .say`).click(); }, i); await wait(700); }; await pick(0); assert.deepStrictEqual(await see(), { board: 0, seen: true }, `${w} 처음 답`); for (let i = 1; i <= 7; i++) { await pick(i % 4); assert((await see()).seen, `${w} ${i + 1}번째 답`); } await clean(o);
    }
  });
  await t('혼자 연습하기: 그 상황의 문장을 차례로 이어 가고, 마이크를 켜지 않는다', async () => {
    const o = await open({ key: false, auto: true }), p = o.page; await p.click('#btnSit'); await pickSit(p, 'entry'); await p.click('#sitOk'); await T(p, () => { window.__tsuyaku.MIC.granted = true; }); await p.click('#btnDemo'); await waitTurn(p);
    assert.strictEqual(await text(p, '#bKo'), '일본에 온 목적은 무엇인가요?'); assert.match(await text(p, '#sDrill'), /연습 1\/8다음 연습 문장/); await p.click('#opts .opt[data-i="0"] .say'); await hushed(p); await wait(700); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '연습 중에는 저절로 듣지 않는다');
    const seen = [await text(p, '#bKo')]; for (let i = 2; i <= 8; i++) { await p.click('#btnNext'); await p.waitForFunction(n => document.querySelector('#sDrill b').textContent === n && !window.__tsuyaku.T.busy, i + '/8'); seen.push(await text(p, '#bKo')); assert.strictEqual(await p.locator('.fine', { hasText: '갈래에 맞춘' }).count(), 0, '정해 둔 답이라 어긋날 수 있다는 말을 붙이지 않는다'); }
    assert.strictEqual(new Set(seen).size, 8); assert.strictEqual(seen[7], '현금을 100만 엔 넘게 가지고 계신가요?'); assert.strictEqual((await rows(p))[0].tag, '아니요'); assert.match(await text(p, '#btnNext'), /처음부터 다시/); await p.click('#btnNext'); await p.waitForFunction(() => document.querySelector('#sDrill b').textContent === '1/8');
    // 상황을 바꾸면 그 상황의 첫 문장부터, 진짜 상대 말이 오면 연습 줄이 사라진다
    await p.click('#btnSit'); await pickSit(p, 'vet'); await p.click('#sitOk'); await p.click('#btnNext'); await p.waitForFunction(() => /골편이 있습니다/.test(document.querySelector('#bKo').textContent)); assert.match(await text(p, '#sDrill'), /1\/5/); await T(p, () => window.__tsuyaku.partnerSaid('この治療を始めてもいいですか')); await waitTurn(p); assert.strictEqual(await p.locator('#btnNext').count(), 0); assert.strictEqual((await rows(p))[0].tag, '진행'); await clean(o);
  });
  await t('혼자 연습하기(키 있음): 답이 흘러오는 동안에도 다음 단추가 그대로라 누르던 손가락을 놓치지 않는다', async () => {
    const o = await open(), p = o.page; await p.click('#btnSit'); await pickSit(p, 'entry'); await p.click('#sitOk'); await T(p, () => { window.__api.gap = 60; }); await p.click('#btnDemo'); await p.waitForSelector('#btnNext'); const b = await p.$('#btnNext'); await waitTurn(p); assert(await b.evaluate(e => e.isConnected), '단추를 다시 만들지 않는다');
    await b.click(); await p.waitForFunction(() => document.querySelector('#sDrill b').textContent === '2/8'); await waitTurn(p); await clean(o);
  });
  await t('경매장에서 묻는 글: 그 자리의 용어를 읽는 소리와 함께 보내고, 내 예산을 말하지 않게 한다', async () => {
    const o = await open(), p = o.page; await p.click('#btnSit'); await pickSit(p, 'sale'); await p.click('#sitOk'); await heard(p, STAY); const u = await T(p, () => window.__api.log[0].body.messages[0].content); assert(u.includes('at a horse auction') && u.includes("Never state ME's budget") && u.includes('主取り(ぬしどり)=유찰') && u.includes('1歳馬(いっさいば)=1세마')); await clean(o);
  });
  await t('상황과 메모: 예시 문구가 바뀌고, 다음 물음에 함께 간다', async () => {
    const o = await open(), p = o.page; await p.click('#btnSit'); await pickSit(p, 'horse'); assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.sit), 'horse'); await p.fill('#sitNote', '두 살 말 두 마리를 봐요'); await p.click('#sitOk'); assert.strictEqual(await text(p, '#sitName'), '말·경주마'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'btnSit'); await group(p, '혈통'); assert.match(await text(p, '#starters'), /혈통을 알려 주시겠어요/);
    await heard(p, STAY); const u = await T(p, () => window.__api.log[0].body.messages[0].content); assert(u.includes('SITUATION: talking about racehorses') && u.includes('1歳馬(いっさいば)=1세마') && u.includes('NOTES FOR TODAY: 두 살 말 두 마리를 봐요')); const s = await store(p); assert.strictEqual(s.sit, 'horse'); assert.strictEqual(s.cur.sit, 'horse'); await clean(o);
  });
  await t('예시 문구: 모든 상황의 모든 묶음에서 줄의 오른쪽 끝까지 눌리고, 묶음 이름이 다 보인다(네 가지 화면)', async () => {
    const all = ['daily', 'air', 'entry', 'taxi', 'hotel', 'food', 'shop', 'health', 'work', 'stud', 'mare', 'sale', 'train', 'track', 'rehab', 'vet', 'horse'];
    for (const [w, h] of [[320, 568], [390, 844], [800, 360], [1280, 800]]) {
      const o = await open({ w, h }), p = o.page;
      for (const id of w === 390 ? all : ['daily', 'train', 'hotel']) {
        await p.click('#btnSit'); await pickSit(p, id); await p.click('#sitOk');
        const g = await T(p, () => { const miss = [], seen = [], bs = [...document.querySelectorAll('#grps button')], rows = new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size, out = bs.filter(b => { const r = b.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }).length;
          for (const b of bs) { b.click(); const es = [...document.querySelectorAll('#starters .opt')]; seen.push(es.length); es.forEach((e, i) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); for (const x of [r.left + 3, (r.left + r.right) / 2, r.right - 40, r.right - 3]) { const q = document.elementFromPoint(x, (r.top + r.bottom) / 2), k = q && q.closest('.say'); if (!k || !e.contains(k)) miss.push(`${b.textContent} ${i + 1}번째 줄, 오른쪽 끝에서 ${Math.round(r.right - x)}px`); } }); }
          return { miss, seen, rows, out, wide: document.documentElement.scrollWidth - innerWidth }; });
        assert.deepStrictEqual([g.miss, g.out, g.wide <= 0], [[], 0, true], `${w}x${h} ${id}`); assert.strictEqual(g.seen[0], 7, '첫 묶음에는 통역 앱을 쓴다고 알리는 줄이 더 있다'); assert(g.seen.slice(1, -1).every(n => n === 6)); assert.strictEqual(g.seen.pop(), 11); if (w === 390) assert.strictEqual(g.rows, 1, `${id}: 묶음 이름이 한 줄에`);
      }
      await p.click('#grps button:first-child'); const row = p.locator('#starters .opt').nth(4); await row.scrollIntoViewIfNeeded(); const b = await row.boundingBox(), en = await row.locator('.ja').textContent();
      await p.mouse.click(b.x + b.width - 6, b.y + b.height / 2); await p.waitForFunction(x => window.__speech.length === 1 && window.__speech[0].text === window.__tsuyaku.sayText(x), en); assert(await overflow(p) <= 0); await clean(o);
    }
  });
  await t('답 보기: Claude가 꼬리표를 빼고 줘도 연필이 문장 오른쪽에 그대로 있다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.reply = () => [{ ko: '예약하신 분인가요?' }, { ja: '昨日お電話でご予約された方ですか？' }, { ja: 'はい、そうです。', yomi: 'はい、 そうです', ko: '네, 맞아요.' }, { tag: '아니요', ja: 'いいえ、違います。', yomi: 'いいえ、 ちがいます', ko: '아니요.' }].map(x => JSON.stringify(x)).join('\n'); }); await heard(p, ['昨日お電話でご予約された方ですか']);
    const g = await p.$$eval('#opts .opt[data-i]', els => els.map(e => { const r = e.getBoundingClientRect(), a = e.querySelector('.say').getBoundingClientRect(), b = e.querySelector('.edit').getBoundingClientRect(); return { tag: !!e.querySelector('.tag'), side: b.left >= a.right - 1 && b.right <= r.right + 1, w: Math.round(a.width) }; }));
    assert.deepStrictEqual(g.map(x => [x.tag, x.side]), [[false, true], [true, true]]); assert.strictEqual(g[0].w, g[1].w); await clean(o);
  });
  await t('통역 앱을 쓴다고 알리기: 계속 듣기면 편하게, 한마디씩이면 한두 문장씩 말해 달라고 한다. 첫 묶음 맨 위와 ‘기본’에 있다', async () => {
    const o = await open({ flow: true }), p = o.page, said = i => T(p, k => window.__speech[k].text, i); await p.click('#btnIntro'); await p.waitForFunction(() => window.__speech.length === 1); assert.match(await said(0), /翻訳アプリ.*普段どおりに/); assert(!/短く/.test(await said(0))); assert.match(await text(p, '#feed .mine .ko'), /편하게 말씀하시고/); assert.strictEqual(await p.locator('#btnIntro').count(), 1, '목록이 밀리지 않게 그대로 둔다'); await hushed(p);
    await setting(p, 'hear'); await p.click('[aria-label="상대 말 듣기"] >> text=한마디씩'); await leave(p); await wait(500); await group(p, '기본'); await p.click('#starters .opt:first-child .say'); await p.waitForFunction(() => window.__speech.length === 2); assert.match(await said(1), /翻訳アプリ.*短く区切って/); await clean(o);
  });
  await t('기본 답 보기(키 없음): 동의를 묻는 말에는 네·아니요, 목장의 방목 이야기, 괜찮은지 묻는 말', async () => {
    const o = await open({ key: false, ls: { 'tsuyaku.v1': { settings: { auto: false }, sit: 'mare' } } }), p = o.page; assert.strictEqual(await text(p, '#sitName'), '생산목장'); const first = async s => { await heard(p, [s]); return (await rows(p)).map(r => r.tag); };
    assert.deepStrictEqual(await first('小さな放牧地で過ごしています'), ['얼마나', '다른 말과', '보기', '상태']); assert.deepStrictEqual(await first('それで問題ないですか'), ['네', '어려워요', '생각할 시간', '더 설명']); assert.deepStrictEqual((await first('本当に大丈夫ですか')).slice(0, 2), ['네', '안 좋아요']); await clean(o);
  });
  await t('기본 답 보기(키 없음): 물은 말에는 되묻지 않고 답한다(농장 인사·말의 계획·X-ray, 호텔의 방 안부)', async () => {
    const at = async (sit, xs) => { const o = await open({ key: false, ls: { 'tsuyaku.v1': { settings: { auto: false }, sit } } }), p = o.page; for (const [s, en] of xs) { await heard(p, [s]); const got = (await rows(p)).map(r => r.ja); assert(got.includes(en), `${s} → ${got.join(' / ')}`); assert(!got.includes('歩くところを見せていただけますか。'), s); } await clean(o); };
    await at('mare', [['うちの牧場へようこそ', 'お招きいただき、ありがとうございます。'], ['この牝馬はこれからどうする予定ですか', '繁殖に使う予定です。'], ['レントゲンの写真をご覧になりますか', 'はい、お願いします。'], ['これはあなたの馬ですか', 'はい、そうです。']]); await at('hotel', [['お部屋に何か問題はありませんか', 'はい、とても快適です。ありがとうございます。']]);
  });
  await t('한마디 넷: 상대와 말하는 동안에만 맨 아래에 있고, 답 보기를 건드리지 않고 말한다. 나머지 한마디는 예시 문구의 ‘기본’에', async () => {
    const o = await open(), p = o.page, quick = () => p.$$eval('#chips button', els => els.filter(e => e.offsetParent).map(e => e.textContent)); assert.deepStrictEqual(await quick(), []); await p.click('#starters .opt[data-i="1"] .say'); await hushed(p); assert.deepStrictEqual(await quick(), [], '내가 먼저 말을 걸기만 했을 때도 아직');
    await heard(p, STAY); assert.deepStrictEqual(await quick(), ['다시 한번', '천천히', '잠깐만요', '감사합니다']); await p.click('#chips button:has-text("잠깐만요")'); await p.waitForFunction(() => window.__speech.length === 2); assert.strictEqual(await T(p, () => window.__speech[1].text), '少々お待ちください。'); assert.strictEqual((await rows(p)).length, 4);
    await hushed(p); await p.click('#btnType'); assert.deepStrictEqual(await quick(), [], '글을 쓰는 동안에는 자리를 비워 준다'); await p.click('#btnMkClose'); await p.click('#tabEx'); await group(p, '기본'); assert.deepStrictEqual(await p.$$eval('#starters .ko', els => els.map(e => e.textContent)), ['통역 앱을 쓴다고 알리기', '다시 한번', '천천히', '잠깐만요', '네', '아니요', '감사합니다', '그렇게 해 주세요', '잘 모르겠어요', '적어 주세요', '필요 없어요']); await clean(o);
  });
  await t('새 대화·지난 대화: 보기·복사·이어서 하기·지우기', async () => {
    const o = await open({ pre: "Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{window.__clip=t;return Promise.resolve();}},configurable:true});" }), p = o.page; await heard(p, STAY); await p.click('#opts .opt[data-i="0"] .say'); await wait(200); await p.click('#btnNew'); assert.match(await text(p, '#toast'), /새 대화를 시작했어요/); assert.strictEqual(await p.locator('.board.empty').count(), 1);
    assert(!await p.locator('#btnNew').isVisible(), '비울 것이 없으면 새 대화 단추도 없다'); await menu(p, '#btnLog'); assert.strictEqual(await p.locator('.talkrow').count(), 1); assert.match(await text(p, '.talkrow'), /일상 2마디.*오늘은 어느 쪽을 돌아보실 예정인가요/); await p.click('.talkrow');
    await p.click('#logCopy'); await p.waitForFunction(() => window.__clip); assert.match(await T(p, () => window.__clip), /상대: 今日はどの辺りを回る予定ですか？\n {4}오늘은 어느 쪽을 돌아보실 예정인가요\?\n나: 市内を回る予定です。\n {4}시내를 돌아볼 예정이에요\./);
    await p.click('#logGo'); await p.waitForSelector('#talk'); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual(await text(p, '#sFoot #btnMore'), '답 보기 만들기'); assert.strictEqual(await p.locator('#btnMore').count(), 1); await p.click('#btnMore'); await waitTurn(p); assert((await rows(p)).length >= 3); assert.strictEqual(await text(p, '#sMore #btnMore'), '다른 답');
    await menu(p, '#btnLog'); await p.click('.talkrow'); await p.click('#logDel'); assert.match(await text(p, '#logDel'), /한 번 더/); await p.click('#logDel'); await p.waitForFunction(() => !document.querySelector('.talkrow')); assert.strictEqual((await store(p)).past.length, 0); await clean(o);
  });
  await t('다시 열기: 대화가 남아 있고, 여섯 시간이 지난 대화는 지난 대화로. 기록 남기기를 끄면 남기지 않는다', async () => {
    const o = await open({ url: BASE }), p = o.page; await heard(p, STAY); await p.reload();   // 파일 주소는 시험 브라우저가 저장한 것을 가끔 잃어 웹 주소로 본다
    await p.waitForSelector('#board'); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?');
    await T(p, () => { const s = JSON.parse(localStorage.getItem('tsuyaku.v1')); s.cur.items[0].at = s.cur.at = Date.now() - 7 * 3600e3; localStorage.setItem('tsuyaku.v1', JSON.stringify(s)); }); await p.reload(); await p.waitForSelector('.board.empty'); assert.strictEqual(await T(p, () => window.__tsuyaku.store.past.length), 1);
    await setting(p, 'log'); await p.click('#optKeep'); assert.match(await text(p, '#dialog'), /지난 대화 1개도 지워져요/); await p.click('#cfNo'); assert(await p.isChecked('#optKeep')); assert.strictEqual(await T(p, () => window.__tsuyaku.store.past.length), 1); await p.click('#optKeep'); await p.click('#cfYes'); assert(!await p.isChecked('#optKeep')); await leave(p); await heard(p, STAY); const s = await store(p); assert.strictEqual(s.cur, null); assert.deepStrictEqual(s.past, []); await clean(o);
  });
  await t('저장 공간이 꽉 차면 오래된 대화부터 버리고 다시 저장한다. ‘기록 남기기’를 껐으면 그때도 대화를 남기지 않는다', async () => {
    for (const keep of [true, false]) {
      const o = await open(), p = o.page; await heard(p, STAY);
      const d = await T(p, keep => { const S = window.__tsuyaku.store; S.settings.keep = keep; S.past = Array.from({ length: 8 }, (_, i) => ({ id: 'q' + i, at: 1e12 - i, sit: 'daily', items: [{ id: 'm' + i, who: 'me', ja: 'Line ' + i, ko: '줄 ' + i, at: 1e12 }] })); const set = Storage.prototype.setItem; let n = 0; Storage.prototype.setItem = function (k, v) { if (k === 'tsuyaku.v1' && !n++) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; window.__tsuyaku.save(); Storage.prototype.setItem = set; const x = JSON.parse(localStorage.getItem('tsuyaku.v1')); return [!!x.cur, x.past.map(c => c.id).join(' ')]; }, keep);
      assert.deepStrictEqual(d, keep ? [true, 'q0 q1 q2 q3'] : [false, '']); await clean(o);
    }
  });
  await t('이상한 저장 값이 있어도 열린다', async () => { for (const v of ['{"settings":5,"cur":{"items":[{"who":"x"}]},"past":"no","use":[]}', 'not json', '[]', '{"settings":{"size":"zz","nopt":99,"rate":"x","me":3},"sit":7}']) { const o = await open({ pre: `if(location.protocol!=='about:'&&!localStorage.getItem('test.x')){localStorage.setItem('test.x','1');localStorage.setItem('tsuyaku.v1',${JSON.stringify(v)});}` }); assert.strictEqual(await o.page.locator('#starters .opt[data-i]').count(), 6, v); assert.strictEqual(await T(o.page, () => window.__tsuyaku.store.settings.listen), 'flow'); await T(o.page, () => { window.__tsuyaku.store.settings.listen = 'turn'; }); await heard(o.page, STAY); await clean(o); } });
  await t('설정: 목록에는 이름과 지금 값, 누르면 그 칸만. 돌아가기는 한 단계씩. 답 보기 수·글자 크기·밝기·한글 발음·빠르기·계속 듣기', async () => {
    const o = await open(), p = o.page, now = () => p.$$eval('.setrow', els => Object.fromEntries(els.map(e => [e.dataset.set, e.querySelector('small').textContent]))), page = async (id, f) => { await p.click(`[data-set=${id}]`); await f(); await p.click('#btnBack'); await p.waitForSelector('.setrow'); }; await menu(p, '#btnSet');
    assert.deepStrictEqual(await p.$$eval('.setrow b', els => els.map(e => e.textContent)), ['번역과 답 보기', '듣기', '우리말로 말하기', '일본어 목소리', '내 소개와 용어', '화면', '대화 기록', '휴대폰에 앱으로 설치', '내 말이 어디로 가나요', '초기화']); assert.deepStrictEqual(await now(), { ai: 'Claude 연결됨 · 빠르게', hear: '한마디씩 · 브라우저 인식기', ko: '자동 말하기 꺼짐', voice: '기기 · 1.00배', me: '비어 있음', look: '글자 보통 · 발음 보임 · 밝기 자동', log: '남기기 · 0개', phone: '', where: '', reset: '' }); assert.strictEqual(await p.locator('#aiKey, #rate, #setMe').count(), 0, '칸의 내용은 목록에 없다');
    await page('me', async () => { assert.deepStrictEqual(await p.$$eval('#setMe, #setTerms', els => els.map(e => e.maxLength)), [700, 900], '적는 칸의 길이 = 묻는 글에 들어가는 길이'); await p.fill('#setMe', '말 이야기를 자주 해요'); }); await page('ai', async () => { await p.click('[aria-label="답 보기 수"] [data-v="3"]'); });
    await page('look', async () => { await p.click('[aria-label="글자 크기"] [data-v=xl]'); await p.click('[aria-label=밝기] [data-v=dark]'); await p.uncheck('#optRead'); }); assert.deepStrictEqual(await p.evaluate(() => [document.documentElement.dataset.size, document.documentElement.dataset.theme]), ['xl', 'dark']);
    await page('hear', async () => { await p.click('[aria-label="상대 말 듣기"] [data-v=flow]'); assert.strictEqual(await text(p, '.ttl'), '듣기', '고른 뒤에도 그 칸에 있다'); });
    await page('voice', async () => { await p.locator('#rate').evaluate(e => { e.value = 0.8; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }); }); assert.strictEqual(await T(p, () => window.__speech[0].voice), 'Kyoko'); assert.strictEqual(await T(p, () => window.__speech[0].rate), 0.8);
    const g = await now(); assert.deepStrictEqual([g.hear, g.voice, g.me, g.look], ['계속 듣기 · 브라우저 인식기', '기기 · 0.80배', '적어 둠', '글자 아주 크게 · 발음 끔 · 어둡게']);
    await p.click('#btnBack'); await p.waitForSelector('#talk'); await hear(p, STAY); await wait(2200); assert.strictEqual(await p.locator('#btnHear.on').count(), 1, '단추를 누를 때까지 듣는다'); await p.click('#btnHear'); await p.waitForFunction(() => !window.__tsuyaku.T.st && !window.__tsuyaku.T.busy); assert.strictEqual((await rows(p)).length, 3); assert.strictEqual(await p.locator('#opts .read').count(), 0, '한글 발음을 끄면 보이지 않는다'); assert.strictEqual(await T(p, () => window.__srLog[0].lang), 'ja-JP'); assert(await overflow(p) <= 0); await clean(o);
  });
  await t('메뉴: 가끔 쓰는 것이 모두 여기에. 바깥을 누르거나 Esc로 닫히고, 누른 단추로 돌아온다', async () => {
    for (const [w, h, ua] of [[320, 568, UA.android], [1280, 800, null]]) {
      const o = await open({ w, h, ua: ua || undefined, url: BASE }), p = o.page; await p.click('#btnMenu'); assert.deepStrictEqual(await p.$$eval('.mrow', els => els.map(e => e.id)), ['btnLog', 'btnSet', 'btnPhone', 'btnReset']); const g = await T(p, () => { const b = document.querySelector('.menu').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }); assert(g, `${w} 메뉴가 화면 안에`);
      await p.keyboard.press('Escape'); assert(!await p.locator('#dialog').isVisible()); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'btnMenu'); await p.click('#btnMenu'); await p.mouse.click(6, h - 6); assert(!await p.locator('#dialog').isVisible()); await menu(p, '#btnLog'); assert.strictEqual(await text(p, '.ttl'), '지난 대화'); await leave(p); await menu(p, '#btnReset'); assert.strictEqual(await text(p, '.ttl'), '초기화'); await p.click('#btnBack'); await p.waitForSelector('#talk'); await clean(o);
    }
  });
  const OLD = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, at: Date.now() - (i + 1) * 864e5, sit: 'food', items: [{ id: 'a' + i, who: 'you', ja: `こんにちは${i}。`, ko: '안녕하세요.', at: Date.now() - (i + 1) * 864e5 }] }));
  const CHANGED = { auto: false, listen: 'turn', kit: 'no', nopt: 3, size: 'xl', theme: 'dark', rate: 0.8, read: false, me: '내 소개 글', terms: '納期(のうき)=납기' };
  await t('초기화: 지금 대화만 비우면 하던 대화는 지난 대화에 남고, 듣던 것은 멈춘다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false }, past: OLD(2) } } }), p = o.page; await menu(p, '#btnReset'); assert(await p.locator('#rsTalk').isDisabled()); assert.match(await text(p, '#rsLogs'), /모두 2개/); await leave(p); await heard(p, STAY); await p.click('#btnType'); await p.fill('#mkText', '쓰다 만 글');
    await menu(p, '#btnReset'); await p.click('#rsTalk'); await p.waitForSelector('#talk'); assert.strictEqual(await p.locator('.board.empty').count(), 1); assert.strictEqual(await p.locator('#mkText').count(), 0); assert.match(await text(p, '#toast'), /새 대화를 시작했어요/); const s = await store(p); assert.deepStrictEqual([s.cur.items.length, s.past.length, s.past[0].items[0].ko], [0, 3, '오늘은 어느 쪽을 돌아보실 예정인가요?']); await clean(o);
    // 기록을 남기지 않으면 사라진다고 먼저 알린다
    const q = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false, keep: false } } } }); await heard(q.page, STAY); await menu(q.page, '#btnReset'); assert.match(await text(q.page, '#rsTalk'), /하던 대화는 사라져요/); await q.page.click('#rsTalk'); assert.match(await text(q.page, '#dialog'), /되돌릴 수 없어요/); await q.page.click('#cfNo'); assert.strictEqual(await T(q.page, () => window.__tsuyaku.cur().items.length), 1); await q.page.click('#rsTalk'); await q.page.click('#cfYes'); await q.page.waitForSelector('.board.empty'); assert.deepStrictEqual(await T(q.page, () => [window.__tsuyaku.cur().items.length, window.__tsuyaku.store.past.length]), [0, 0]); await clean(q);
  });
  await t('초기화: 대화 기록을 모두 지워도 설정과 키는 남는다. 묻는 창에서 그대로 두면 아무것도 바뀌지 않는다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: CHANGED, note: '오늘 메모', past: OLD(5) } } }), p = o.page; await heard(p, STAY); const before = await store(p); await menu(p, '#btnReset'); await p.click('#rsLogs'); assert.match(await text(p, '#dialog'), /모두 6개.*되돌릴 수 없어요/); await p.click('#cfNo'); assert.deepStrictEqual(await store(p), before);
    await p.click('#rsLogs'); await p.click('#cfYes'); assert.match(await text(p, '#toast'), /모두 지웠어요/); assert(await p.locator('#rsLogs').isDisabled()); const s = await store(p); assert.deepStrictEqual([s.cur.items.length, s.past.length, s.settings, s.note], [0, 0, before.settings, '오늘 메모']); assert.strictEqual(await T(p, () => JSON.parse(localStorage.getItem('tsuyaku.key')).key), KEY); await leave(p); assert.strictEqual(await p.locator('.board.empty').count(), 1); await clean(o);
  });
  await t('초기화: 설정만 처음 값으로. 무엇이 돌아가는지 알리고, 대화·내 소개·키는 남는다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: CHANGED, past: OLD(2) } } }), p = o.page; assert.strictEqual(await p.evaluate(() => document.documentElement.dataset.theme), 'dark'); await menu(p, '#btnReset'); await p.click('#rsSet'); assert.match(await text(p, '#dialog'), /돌아가는 것: 답 보기 수, 상대 말 듣기, 저절로 다시 듣기, 한글 발음, 말하는 빠르기, 글자 크기, 밝기/); await p.click('#cfYes');
    assert.deepStrictEqual(await p.evaluate(() => [document.documentElement.dataset.size, document.documentElement.dataset.theme]), ['m', '']); const s = await store(p), S = s.settings; assert.deepStrictEqual([S.nopt, S.listen, S.auto, S.read, S.rate, S.size, S.theme, S.kit, S.me, S.terms, s.past.length], [4, 'flow', true, true, 1, 'm', 'auto', '', '내 소개 글', '納期(のうき)=납기', 2]); assert.strictEqual(await T(p, () => JSON.parse(localStorage.getItem('tsuyaku.key')).key), KEY);
    await p.click('#rsSet'); assert.match(await text(p, '#toast'), /이미 모두 처음 값/); assert(!await p.locator('#dialog').isVisible()); await clean(o);
  });
  await t('초기화: 모두 지우고 처음부터. 키는 고를 때만 지우고, 다시 열어도 비어 있다', async () => {
    for (const keys of [false, true]) {
      const o = await open({ url: BASE, ls: { 'tsuyaku.v1': { settings: CHANGED, sit: 'train', note: '오늘 메모', past: OLD(3) }, 'tsuyaku.a2hs.v1': 1, 'tsuyaku.gc': { key: 'AIzaFAKEKEY000000000000000000000000000', voices: [{ id: 'ja-JP-Chirp3-HD-Aoede', label: 'Aoede', g: 'f' }], use: { '2026-12': 1234 } }, 'speak.v1': { mine: 1 } } }), p = o.page; await heard(p, STAY); await menu(p, '#btnReset'); await p.click('#rsAll'); assert.match(await text(p, '#dialog'), /대화 4개.*Claude·구글 키도 지우기/s); if (keys) await p.check('#cfKeys'); await p.click('#cfYes'); await p.waitForSelector('#talk');
      const look = async () => { const s = await store(p); assert.deepStrictEqual([await text(p, '#sitName'), await p.locator('.board.empty').count(), s.past.length, s.cur ? s.cur.items.length : 0, s.note, s.sit, s.settings.nopt, s.settings.me, s.settings.listen, s.settings.kit], ['일상', 1, 0, 0, '', 'daily', 4, '', 'flow', ''], `키 ${keys}`); assert.deepStrictEqual(await T(p, () => [!!localStorage.getItem('tsuyaku.key'), JSON.parse(localStorage.getItem('tsuyaku.gc')).key !== '', JSON.parse(localStorage.getItem('tsuyaku.gc')).use['2026-12'], localStorage.getItem('speak.v1')]), [!keys, !keys, 1234, '{"mine":1}'], '다른 앱의 것은 건드리지 않는다'); assert.strictEqual(Object.keys(s.use).length, keys ? 0 : 1); assert.strictEqual(await p.locator('#setup').count(), keys ? 1 : 0); };
      await look(); await p.reload(); await p.waitForSelector('#talk'); await look(); await clean(o);
    }
  });
  await t('돌아가기를 빠르게 두 번 눌러도 앱 밖으로 나가지 않는다', async () => {
    const o = await open({ url: BASE }), p = o.page, twice = () => T(p, () => { const b = document.querySelector('#btnBack'); b.click(); b.click(); }); await menu(p, '#btnSet'); await twice(); await wait(500); assert.strictEqual(p.url(), BASE); assert.strictEqual(await p.locator('#talk').count(), 1); await setting(p, 'hear'); await twice(); await p.waitForSelector('.setrow'); await wait(300); assert.strictEqual(await p.locator('.setrow').count(), 10, '한 단계만'); await p.click('#btnBack'); await p.waitForSelector('#talk'); await clean(o);
  });
  // 두 색의 대비(4.5 이상이면 읽힌다)
  const contrast = (p, q) => T(p, q => { const e = document.querySelector(q), c = getComputedStyle(e), f = x => x.match(/[\d.]+/g).slice(0, 3).map(v => { v /= /srgb/.test(x) ? 1 : 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0), a = f(c.color), b = f(c.backgroundColor); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }, q);
  await t('누른 뒤에도 단추의 글자가 보인다: ‘다 했어요’(손가락·마우스, 밝음·어두움)', async () => {
    for (const [ua, dark] of [[UA.android, false], [UA.android, true], [null, false], [null, true]]) { const o = await open({ ua: ua || undefined, dark }), p = o.page; await T(p, () => window.__sr.push({ say: ['내일은', '내일은 안 돼요'], gap: 900 })); if (ua) await p.tap('#btnKo'); else await p.click('#btnKo'); await p.waitForSelector('#btnKo.on'); await wait(120); const k = await contrast(p, '#btnKo'); assert(k >= 4.5, `${ua ? '휴대폰' : '컴퓨터'}${dark ? ' 어두움' : ''} 대비 ${k.toFixed(2)}`); assert.match(await text(p, '#btnKo'), /다 했어요/); await clean(o); }
  });
  await t('낮은 화면에서 여러 마디를 해도 문서가 화면보다 길어지지 않고, 지난 마디에는 단추를 되풀이하지 않는다', async () => {
    for (const [w, h] of [[320, 568], [360, 640], [844, 390]]) {
      const o = await open({ w, h, ua: UA.android, ls: { 'tsuyaku.v1': { sit: 'food', settings: { auto: false } } } }), p = o.page; await heard(p, STAY); await p.click('#tabEx'); for (let i = 0; i < 9; i++) { await T(p, i => { window.__tsuyaku.T.pickAt = 0; document.querySelector(`#starters .opt[data-i="${i % 6}"] .say`).click(); }, i); await wait(170); }
      await hushed(p); const g = await T(p, () => { const r = document.documentElement, over = r.scrollHeight - innerHeight; r.scrollTop = 9999; return [over <= 0, r.scrollTop, document.querySelectorAll('#feed .mine').length, document.querySelectorAll('#feed .mine .again').length]; }); assert.deepStrictEqual(g, [true, 0, 9, 1], `${w}x${h}`); await clean(o);
    }
  });
  await t('듣기 단추가 잇달아 두 번 눌리거나 빈칸을 오래 눌러도 곧바로 꺼지지 않는다. 다시 누르면 끝난다', async () => {
    const o = await open({ flow: true, w: 1280, h: 800 }), p = o.page; await T(p, () => { window.__voice.on = true; }); await p.dblclick('#btnHear'); await wait(500); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), 'hear'); await p.click('#btnHear'); await p.waitForFunction(() => !window.__tsuyaku.T.st); await T(p, () => document.activeElement.blur());
    for (let i = 0; i < 12; i++) await T(p, i => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: i > 0, bubbles: true, cancelable: true })), i).then(() => wait(45)); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), 'hear', '오래 누르는 동안 한 번만'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !window.__tsuyaku.T.st); assert(await T(p, () => window.__srLog.length) <= 3); await clean(o);
    const q = await open(); await T(q.page, () => window.__sr.push({ say: ['내일은', '내일은 안 돼요'], gap: 300 })); await q.page.dblclick('#btnKo'); await q.page.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3); assert.strictEqual(await q.page.inputValue('#mkText'), '내일은 안 돼요'); await clean(q);
  });
  await t('권하는 것은 한 번에 하나만: 아이폰은 설치가 먼저, 닫으면 번역 준비. 안드로이드는 번역 준비가 먼저', async () => {
    const shown = p => p.$$eval('#setup, #a2hsCard, #kitBar', els => els.filter(e => e.offsetParent).map(e => e.id)); let o = await open({ url: BASE, ua: UA.iphone, key: false }), p = o.page; assert.deepStrictEqual(await shown(p), ['a2hsCard']); await p.click('#btnA2hsX'); assert.deepStrictEqual(await shown(p), ['setup']); await clean(o);
    o = await open({ url: BASE, ua: UA.android, key: false, ls: { 'tsuyaku.v1': { settings: { auto: false, kit: '' } } } }); p = o.page; assert.deepStrictEqual(await shown(p), ['setup']); await T(p, k => { window.__tsuyaku.AI.key = k; window.__tsuyaku.AI.keep(); }, KEY); await p.reload(); await p.waitForSelector('#talk'); await p.waitForFunction(() => window.__tsuyaku.KIT.ear.st); await wait(300); const a = await shown(p); assert.strictEqual(a.length, 1, a.join()); if (a[0] === 'kitBar') { await p.click('#kitNo'); assert.deepStrictEqual(await shown(p), [], '닫자마자 다른 것을 권하지 않는다'); } await p.reload(); await p.waitForSelector('#talk'); await wait(300); assert.deepStrictEqual(await shown(p), ['a2hsCard']); await clean(o);
  });
  await t('구글 목소리: 다른 앱에 넣은 키를 그대로 쓰고, 미리 받아 두며, 안 되면 기기 목소리로', async () => {
    const seen = []; let bad = false;
    const o = await open({ ls: { 'speak.gc': { key: 'AIzaFAKEKEY000000000000000000000000000' } }, pre: "window.__plays=0;const op=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__plays++;return op.call(this);};", route: ctx => ctx.route('https://texttospeech.googleapis.com/**', r => { const u = r.request().url(); if (/voices\?/.test(u)) return r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ voices: [{ name: 'ja-JP-Chirp3-HD-Aoede', ssmlGender: 'FEMALE' }, { name: 'ja-JP-Neural2-C', ssmlGender: 'MALE' }, { name: 'ko-KR-Wavenet-A' }] }) }); seen.push(JSON.parse(r.request().postData()).input.text); if (bad) return r.fulfill({ status: 403, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'Requests from referer blocked. API_KEY_HTTP_REFERRER_BLOCKED' } }) }); r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ audioContent: WAV }) }); }) }), p = o.page;
    await setting(p, 'voice'); await p.click('#gcReuse'); await p.waitForSelector('#gcVoice', { state: 'attached' }); assert.strictEqual((await store(p)).settings.vSrc, 'gc'); await leave(p); await heard(p, STAY); await p.waitForFunction(() => true); await wait(200); assert.strictEqual(seen.length, 4, '답 보기 소리를 미리 받는다'); await p.click('#opts .opt[data-i="1"] .say'); await wait(250); assert.strictEqual(seen.length, 4); assert.strictEqual(await T(p, () => window.__speech.length), 0); assert(await T(p, () => window.__plays) >= 1);
    bad = true; await p.click('#btnType'); await p.fill('#mkText', 'また後で会いましょう'); await p.press('#mkText', 'Enter'); await p.waitForFunction(() => window.__speech.length === 1); assert.match(await text(p, '#toast'), /웹사이트 제한/); assert.strictEqual(await T(p, () => window.__tsuyaku.engine()), 'dev'); await clean(o);
  });
  await t('크게 보기: 내 말은 일본어를 가득, 뒤집기, Esc로 닫기. 상대 말은 우리말을', async () => {
    const o = await open(), p = o.page; await heard(p, STAY); await p.click('#opts .opt[data-i="3"] .say'); await p.click('.mine .show'); assert.strictEqual(await text(p, '.bigtx'), 'どこか面白い場所を教えていただけますか。'); const f = await p.$eval('.bigtx', e => ({ px: parseFloat(getComputedStyle(e).fontSize), w: e.scrollWidth <= e.clientWidth + 1, h: e.parentElement.scrollHeight <= e.parentElement.clientHeight + 1 })); assert(f.px > 40 && f.w && f.h, JSON.stringify(f));
    await p.click('#bigFlip'); assert.strictEqual(await p.getAttribute('#bigFlip', 'aria-pressed'), 'true'); await p.keyboard.press('Escape'); assert.strictEqual(await p.locator('#big').count(), 0); await more(p, '#bBig'); assert.strictEqual(await text(p, '.bigtx'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); await p.click('#bigClose'); assert.strictEqual(await p.locator('#big').count(), 0); await clean(o);
  });
  await t('키보드: 빈칸 듣기, 숫자로 답 고르기, K 우리말, Esc 멈추기', async () => {
    const o = await open({ w: 1280, h: 800 }), p = o.page; await T(p, s => window.__sr.push({ say: s }), STAY); await p.keyboard.press('Space'); await waitTurn(p); await p.keyboard.press('2'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '牧場に行く予定です。'); await wait(200);
    await p.keyboard.press('k'); await p.waitForSelector('#myLive'); await p.keyboard.press('Escape'); assert.strictEqual(await p.locator('#myLive').count(), 0); assert.strictEqual(await T(p, () => window.__srLive), 0); await p.keyboard.press('Space'); await p.waitForSelector('#btnHear.on'); await p.keyboard.press('Escape'); assert.strictEqual(await p.locator('#btnHear.on').count(), 0); await clean(o);
  });

  await t('휴대폰 음성 인식: 겹쳐 오는 글을 한 번만, 한 번씩 끊어 듣기', async () => { const o = await open({ ua: UA.android, w: 360, h: 660 }), p = o.page; await heard(p, STAY, { dup: true }); assert.strictEqual(await text(p, '#bJa'), '今日はどの辺りを回る予定ですか？'); assert.strictEqual(await T(p, () => window.__srLog[0].cont), false); await clean(o); });
  await t('끝났다는 신호가 없는 음성 인식(아이폰)도 말이 멈추면 끝낸다', async () => { const o = await open({ ua: UA.iphone, w: 390, h: 664 }), p = o.page; await heard(p, STAY, { noEnd: true, noFinal: true }); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); await clean(o); });
  await t('마이크 거절·조용함: 까닭을 알리고 원래 화면으로', async () => {
    const o = await open(), p = o.page; await hear(p, [], { error: 'not-allowed' }); await p.waitForFunction(() => /마이크가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); await clean(o);
    const q = await open({ ua: UA.android }); await T(q.page, () => { window.__srQuiet = 60; }); await q.page.click('#btnHear'); await q.page.waitForFunction(() => /말소리가 들리지 않았어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert(await T(q.page, () => window.__srLog.length) <= 4); await clean(q);
  });
  await t('마이크 거절(설치한 앱): 주소창이 없으므로 크롬에서 여는 방법을 알린다', async () => {
    const o = await open({ url: BASE, ua: UA.android, pre: () => { const m = window.matchMedia.bind(window); window.matchMedia = q => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : m(q)); } }), p = o.page; await hear(p, [], { error: 'not-allowed' }); await p.waitForFunction(() => /마이크가 꺼져 있어요\. 크롬에서 이 앱의 주소를 열고/.test((document.querySelector('#toast') || {}).textContent || '')); await clean(o);
  });
  await t('음성 인식이 없는 브라우저: 상대 말을 써 넣어 쓴다', async () => { const o = await open({ sr: false }), p = o.page; assert.strictEqual(await text(p, '#btnHear b'), '상대 말 써 넣기'); assert.match(await text(p, '.board.empty'), /크롬에서 열면/); assert(!await p.locator('#btnKo').isVisible()); await p.click('#btnHear'); await p.fill('#mkText', '今日はどの辺りを回る予定ですか？'); await p.click('#mkGo'); await waitTurn(p); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); await clean(o); });
  await t('듣는 중에 다른 화면으로 가면 듣기를 끝낸다', async () => { const o = await open(), p = o.page; await hear(p, ['今日は'], { gap: 100 }); await p.waitForSelector('#bLive'); await menu(p, '#btnSet'); assert.strictEqual(await T(p, () => window.__srLive), 0); await p.click('#btnBack'); await p.waitForSelector('#talk'); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); await clean(o); });
  await t('들린 말·번역·답에 태그가 있어도 글자로만 보인다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__hacked = 0; window.__api.reply = () => [{ ko: '<img src=x onerror=window.__hacked=1>안녕' }, { ja: '<b>こんにちは</b>' }, { tag: '<i>네</i>', ja: 'はい<script>window.__hacked=1</' + 'script>', yomi: 'はい', ko: '<svg onload=window.__hacked=1>네' }].map(x => JSON.stringify(x)).join('\n'); }); await heard(p, ['<img src=x onerror=window.__hacked=1>靄です']); await wait(100);
    assert.strictEqual(await T(p, () => window.__hacked), 0); assert.strictEqual(await p.locator('#feed img, #side img, #side svg[onload], #feed b').count(), 0); assert.match(await text(p, '#bKo'), /^<img src=x/); await clean(o);
  });
  await t('보안: 정해 둔 서버 말고는 나갈 수 없고, Claude로 가는 진짜 요청은 막히지 않는다', async () => {
    let leaked = 0; const got = [], sse = ['message_start', 'content_block_delta', 'message_delta'].map((x, i) => 'data: ' + JSON.stringify([{ type: x, message: { usage: { input_tokens: 5 } } }, { type: x, delta: { type: 'text_delta', text: JSON.stringify({ ko: '진짜 길' }) + '\n' + JSON.stringify({ ja: '本物の道です。' }) + '\n' + JSON.stringify({ tag: '네', ja: 'はい。', yomi: 'はい', ko: '네.' }) } }, { type: x, delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 7 } }][i])).join('\n\n') + '\n\n';
    const o = await open({ api: false, url: BASE, route: async ctx => { await ctx.route('https://elsewhere.test/**', r => { leaked++; r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'ok' }); }); await ctx.route('https://api.anthropic.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); got.push(r.request().headers()); r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: sse }); }); } }), p = o.page;
    await heard(p, ['これが本物の道です']); assert.strictEqual(await text(p, '#bKo'), '진짜 길'); assert.strictEqual(got[0]['x-api-key'], KEY); assert(!got[0].referer, '주소를 알리지 않는다');
    assert.strictEqual(await p.evaluate(() => fetch('https://elsewhere.test/').then(() => 'open', () => 'blocked')), 'blocked'); assert.strictEqual(leaked, 0); assert.strictEqual(await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inj=1'; document.body.append(s); return window.__inj || 0; }), 0); o.errors.length = 0; await clean(o);
  });

  await t('크기: 320·360·390·768·1280, 아주 큰 글자, 어두운 화면에서 가로로 넘치지 않고 마이크 단추가 늘 보인다', async () => {
    for (const [w, h, size, dark] of [[320, 568, 'm', false], [360, 640, 'm', true], [360, 640, 'xl', false], [390, 844, 'l', true], [844, 390, 'm', false], [768, 1024, 'm', false], [1280, 800, 'xl', true]]) {
      const o = await open({ w, h, dark, ls: { 'tsuyaku.v1': { settings: { auto: false, size } } } }), p = o.page; await heard(p, ['お台は4500万円ですが午後3時半までに2回に分けて払うこともできます']); await p.click('#opts .opt[data-i="1"] .say'); await wait(400);
      const g = await p.evaluate(() => { const b = document.querySelector('#btnHear').getBoundingClientRect(), wide = [...document.querySelectorAll('#talk *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('#chips') && getComputedStyle(e).position !== 'absolute'; }).map(e => e.className || e.id); return { over: document.documentElement.scrollWidth - innerWidth, vert: document.documentElement.scrollHeight - innerHeight, bottom: b.bottom <= innerHeight, wide: wide.slice(0, 3) }; });
      assert(g.over <= 0 && g.vert <= 0 && g.bottom && !g.wide.length, `${w}x${h} ${size} ${JSON.stringify(g)}`); await p.screenshot({ path: path.join(OUT, `${w}x${h}${size}${dark ? 'd' : ''}.png`) });
      await menu(p, '#btnLog'); await wait(60); assert(await overflow(p) <= 0, `${w} 지난 대화`); await leave(p); await menu(p, '#btnSet'); await p.screenshot({ path: path.join(OUT, `set${w}${size}${dark ? 'd' : ''}.png`), fullPage: true });
      for (const id of ['ai', 'hear', 'voice', 'me', 'look', 'log', 'phone', 'where', 'reset']) { assert(await overflow(p) <= 0, `${w} 설정`); await p.click(`[data-set=${id}]`); await wait(40); assert(await overflow(p) <= 0, `${w} 설정 ${id}`); await p.click('#btnBack'); await p.waitForSelector('.setrow'); }
      await clean(o);
    }
  });
  await t('웹 판: 홈 화면 앱 파일·인터넷이 끊겨도 열림', async () => {
    const http = require('http'), srv = http.createServer((q, r) => { const f = q.url.replace(/^\/apps\/tsuyaku\//, '').split('?')[0] || 'index.html', fp = path.join(WEB, f); if (!fs.existsSync(fp)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png', jpg: 'image/jpeg' }[f.split('.').pop()] }); r.end(fs.readFileSync(fp)); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${srv.address().port}/apps/tsuyaku/`, ctx = await browser.newContext(), p = await ctx.newPage(); await p.goto(url); const m = await p.evaluate(() => fetch('manifest.json').then(r => r.json())); assert.strictEqual(m.id, '/apps/tsuyaku/'); assert.strictEqual(m.name, '일본어 통역'); assert.strictEqual(m.icons.length, 3); for (const i of m.icons) assert.strictEqual(await p.evaluate(s => fetch(s).then(r => r.status), i.src), 200);
    await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p.waitForFunction(() => caches.keys().then(k => k.some(x => x.startsWith('tsuyaku-v')))); srv.closeAllConnections(); await new Promise(r => srv.close(r)); await p.reload(); await p.waitForSelector('#talk'); assert.strictEqual(await text(p, '.brand'), '일본어 통역'); await ctx.close();
  });
  await t('앱 설치(크롬): 설치 창이 준비돼 있으면 카드에서 한 번에, 설치되면 카드가 사라진다', async () => {
    const o = await open({ url: BASE, ua: UA.android }), p = o.page; assert.strictEqual(await p.locator('#a2hsCard').count(), 1); assert.strictEqual(await p.locator('#kitBar').evaluate(e => e.hidden), true, '설치를 권하는 동안 다른 것은 권하지 않는다'); await offer(p); await p.click('#btnA2hs');
    await p.waitForFunction(() => window.__prompted === 1 && /설치하는 중/.test(document.querySelector('#instGo').textContent)); assert.strictEqual(await T(p, () => window.__promptGesture), true); assert(await p.locator('#instGo').isDisabled()); assert.strictEqual(await p.locator('#a2hsCard').count(), 0);
    await T(p, () => window.dispatchEvent(new Event('appinstalled'))); assert.match(await text(p, '#instMsg'), /^설치했어요/); assert(!await p.locator('#instGo').isVisible() && !await p.locator('#instSteps').isVisible()); await p.click('#a2gClose'); assert(!await p.locator('#dialog').isVisible());
    await setting(p, 'phone'); assert.match(await text(p, '#a2hsSet'), /설치했어요/); await p.reload(); await p.waitForSelector('#talk'); assert.strictEqual(await p.locator('#a2hsCard').count(), 0); await clean(o);
  });
  await t('앱 설치(크롬): ‘설치됨’ 알림이 먼저 와도 설치한 것으로 남는다', async () => {
    const o = await open({ url: BASE, ua: UA.android }), p = o.page; await T(p, () => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => Promise.resolve(); e.userChoice = new Promise(r => { window.__choose = r; }); window.dispatchEvent(e); }); await p.click('#btnA2hs'); await wait(60);
    await T(p, () => { window.dispatchEvent(new Event('appinstalled')); window.__choose({ outcome: 'accepted' }); }); await wait(80); assert.match(await text(p, '#instMsg'), /^설치했어요/); await clean(o);
  });
  await t('앱 설치(크롬): QR로 온 주소에서 누르면 준비되는 대로 단추가 켜지고, 끝내 안 오면 메뉴 순서로', async () => {
    let o = await open({ url: BASE + '?add=home', ua: UA.android }), p = o.page; await p.waitForSelector('.inst[data-kind=chrome]'); assert(!p.url().includes('add=home')); assert.strictEqual(await text(p, '#instGo .lb'), '설치하기'); assert.match(await text(p, '#instSteps'), /메뉴로 바로 설치하기.*홈 화면에 추가.*설치/); assert.strictEqual(await T(p, () => window.__prompted), undefined, '저절로 띄우지 않는다');
    await p.click('#instGo'); assert.strictEqual(await text(p, '#instGo .lb'), '설치 준비 중'); assert(await p.locator('#instGo').isDisabled()); assert.match(await text(p, '#instMsg'), /(30|25)초쯤/); assert(await p.locator('#instSteps').isVisible()); const same = await p.$('#instGo'); await offer(p);
    assert.strictEqual(await text(p, '#instGo .lb'), '설치하기'); assert(await same.evaluate(e => e.isConnected && !e.disabled)); assert.match(await text(p, '#instMsg'), /준비됐어요/); assert(!await p.locator('#instSteps').isVisible()); await p.click('#instGo'); await p.waitForFunction(() => window.__prompted === 1 && /설치하는 중/.test(document.querySelector('#instGo').textContent)); await clean(o);
    o = await open({ url: BASE + '?add=home', ua: UA.android }); p = o.page; await p.click('#instGo'); await T(p, () => { window.__tsuyaku.INST.at -= 60e3; }); await p.waitForFunction(() => /설치 단추를 쓸 수 없어요/.test(document.querySelector('#instMsg').textContent)); assert(!await p.locator('#instGo').isVisible()); assert(await p.locator('#instSteps').isVisible());
    await offer(p); assert(await p.locator('#instGo').isVisible(), '늦게라도 오면 다시 켠다'); await p.click('#a2gClose'); assert.strictEqual(await T(p, () => window.__tsuyaku.INST.kind), ''); await clean(o);
    // 기다리다 닫으면 세던 것도 멈추고, 다시 열면 처음부터
    o = await open({ url: BASE, ua: UA.android }); p = o.page; await p.click('#btnA2hs'); await p.click('#instGo'); await p.keyboard.press('Escape'); assert.strictEqual(await T(p, () => window.__tsuyaku.INST.step), ''); assert.strictEqual(await T(p, () => document.activeElement.id), 'btnA2hs'); await p.click('#btnA2hs'); assert.strictEqual(await text(p, '#instGo .lb'), '설치하기'); await clean(o);
  });
  await t('앱 설치: 설치한 앱으로 열면 권하지 않는다', async () => {
    const o = await open({ url: BASE, ua: UA.android, pre: () => { const m = window.matchMedia.bind(window); window.matchMedia = q => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : m(q)); } }), p = o.page; assert.strictEqual(await p.locator('#a2hsCard').count(), 0); await p.click('#btnMenu'); assert.strictEqual(await p.locator('#btnPhone').count(), 0, '메뉴에도 없다'); await p.click('#btnSet'); await p.click('[data-set=phone]'); assert.match(await text(p, '#a2hsSet'), /설치한 앱으로 열려 있어요/); assert.strictEqual(await p.locator('#setA2hs').count(), 0); await p.goto(BASE + '?add=home'); await p.waitForSelector('#talk'); await wait(400); assert.strictEqual(await p.locator('.inst').count(), 0); await clean(o);
  });
  await t('앱 설치(크롬): 취소하면 메뉴 순서를 보여 주고 다시 할 수 있다. 이미 설치돼 있으면 알려 준다', async () => {
    let o = await open({ url: BASE, ua: UA.android }), p = o.page; await offer(p, 'dismissed'); await p.click('#btnA2hs'); await p.waitForFunction(() => /설치하지 않았어요/.test(document.querySelector('#instMsg').textContent)); assert(await p.locator('#instSteps').isVisible() && await p.locator('#instGo').isEnabled()); await offer(p); await p.click('#instGo'); await p.waitForFunction(() => window.__prompted === 2); await clean(o);
    o = await open({ url: BASE + '?add=home', ua: UA.android, pre: () => { navigator.getInstalledRelatedApps = () => Promise.resolve([{ platform: 'webapp', url: 'x' }]); } }); p = o.page; await p.waitForFunction(() => /이미 설치돼 있어요/.test((document.querySelector('#instMsg') || {}).textContent || '')); assert(!await p.locator('#instGo').isVisible()); await clean(o);
  });
  await t('앱 설치(삼성 인터넷): 누르면 크롬으로 옮기고, 안 열리면 주소를 준다', async () => {
    let o = await open({ url: BASE, ua: UA.samsung, pre: COPY }), p = o.page; await p.click('#btnA2hs'); await p.waitForSelector('.inst[data-kind=tochrome]'); assert.match(await T(p, () => window.__lastExternal), /^intent:\/\/jwlee1209-pixel\.github\.io\/apps\/tsuyaku\/\?add=home#Intent;scheme=https;package=com\.android\.chrome;/); assert(!await p.locator('#instSteps').isVisible());
    await p.waitForSelector('#instSteps:not([hidden])'); assert.match(await text(p, '#instSteps'), /저절로 안 열리면.*크롬 주소창/); await p.click('#instCopy'); assert.deepStrictEqual(await T(p, () => window.__copied), [BASE + '?add=home']); o.errors.length = 0; await o.ctx.close();
    o = await open({ url: BASE + '?add=home', ua: UA.samsung }); p = o.page; await p.waitForSelector('.inst[data-kind=tochrome]'); await wait(200); assert.strictEqual(await T(p, () => window.__lastExternal), undefined, '저절로 옮기지 않는다(누른 자리에서만 열림)'); await p.click('#instGo'); assert.match(await T(p, () => window.__lastExternal), /^intent:/); o.errors.length = 0; await o.ctx.close();
  });
  await t('앱 설치(카카오톡·아이폰): 휴대폰 브라우저로 옮기기, 홈 화면에 추가 순서, 카드 숨기기', async () => {
    let o = await open({ url: BASE, ua: UA.kakao, sr: false }), p = o.page; await p.click('#btnA2hs'); assert.strictEqual(await T(p, () => window.__lastExternal), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(BASE + '?add=home')); assert.match(await text(p, '#instLead'), /카카오톡 안에서는/); await p.waitForSelector('#instSteps:not([hidden])'); assert.match(await text(p, '#instSteps'), /다른 브라우저로 열기/); o.errors.length = 0; await o.ctx.close();
    o = await open({ url: BASE, ua: UA.iphone }); p = o.page; await p.click('#btnA2hs'); assert.match(await text(p, '.inst[data-kind=ios]'), /공유.*홈 화면에 추가.*추가.*Safari/s); assert.strictEqual(await p.locator('#instGo').count(), 0); await p.click('#a2gClose'); await p.click('#btnA2hsX'); assert.strictEqual(await p.locator('#a2hsCard').count(), 0); await p.reload(); await p.waitForSelector('#talk'); assert.strictEqual(await p.locator('#a2hsCard').count(), 0); await menu(p, '#btnPhone'); await p.waitForSelector('.inst[data-kind=ios]'); await p.click('#a2gClose'); await setting(p, 'phone'); await p.click('#setA2hs'); await p.waitForSelector('.inst[data-kind=ios]'); await clean(o);
  });
  await t('앱 설치(컴퓨터): 휴대폰으로 비출 QR, 읽으면 설치 화면 주소. 이 기기에도 설치', async () => {
    for (const dark of [false, true]) {
      const o = await open({ url: BASE, w: 1280, h: 800, dark, pre: COPY }), p = o.page; assert.strictEqual(await p.locator('#a2hsCard').count(), 0, '컴퓨터의 첫 화면에서는 권하지 않는다'); await menu(p, '#btnPhone'); await p.waitForSelector('.inst[data-kind=qr] .qr svg'); assert(!await p.locator('#instHere').isVisible()); await wait(60); const f = path.join(OUT, `qr${dark ? 'd' : ''}.png`); await p.screenshot({ path: f }); const q = readQR(f); if (q === null) console.log('       (cv2 없음: QR 읽기는 건너뜀)'); else assert.strictEqual(q, BASE + '?add=home');
      await p.click('#instCopy'); assert.deepStrictEqual(await T(p, () => window.__copied), [BASE + '?add=home']); await p.keyboard.press('Escape'); assert.strictEqual(await T(p, () => document.activeElement.id), 'btnMenu'); await clean(o);
    }
    let o = await open({ url: BASE + '?add=home', w: 1280, h: 800, inst: true, pre: () => { Navigator.prototype.install = function () { window.__inst = (window.__inst || 0) + 1; return window.__instFail ? Promise.reject(new DOMException('x', 'AbortError')) : Promise.resolve({}); }; } }), p = o.page; await p.waitForSelector('.inst[data-kind=qr]'); await p.click('#instHere'); await p.waitForFunction(() => window.__inst === 1 && /이 기기에 설치했어요/.test((document.querySelector('#toast') || {}).textContent || ''));
    await T(p, () => { window.__instFail = 1; }); await p.click('#instHere'); await p.waitForFunction(() => /설치하지 않았어요/.test(document.querySelector('#toast').textContent)); await p.click('#a2gClose'); await setting(p, 'phone'); assert.match(await text(p, '#a2hsSet'), /QR 보기/); await clean(o);
    o = await open(); p = o.page; await menu(p, '#btnPhone'); await p.waitForSelector('.inst[data-kind=qr]'); await clean(o);   // 파일 판(컴퓨터)
    o = await open({ ua: UA.android }); p = o.page; assert.strictEqual(await p.getAttribute('a#btnA2hs', 'href'), BASE + '?add=home'); await p.click('#btnMenu'); assert.deepStrictEqual([await p.getAttribute('a#btnPhone', 'href'), await p.getAttribute('a#btnPhone', 'target')], [BASE + '?add=home', '_blank']); await clean(o);   // 파일 판(휴대폰): 웹 주소로
  });
  await t('앱 설치 화면: 작은 화면·아주 큰 글자·어두운 화면에서 넘치지 않고 끝까지 볼 수 있다', async () => {
    for (const [w, h, ua, size, dark] of [[320, 568, 'android', 'm', false], [360, 560, 'android', 'xl', true], [360, 640, 'samsung', 'l', false], [320, 568, 'iphone', 'xl', false], [844, 390, 'android', 'm', true], [360, 640, 'kakao', 'xl', true]]) {
      const o = await open({ url: BASE + '?add=home', w, h, ua: UA[ua], dark, sr: ua !== 'kakao', ls: { 'tsuyaku.v1': { settings: { auto: false, size } } } }), p = o.page; await p.waitForSelector('.inst'); await wait(60); if (ua === 'android') await p.click('#instGo'); if (ua === 'kakao') { await p.click('#instGo'); await p.waitForSelector('#instSteps:not([hidden])'); }
      const g = await T(p, () => { const d = document.querySelector('#dialog'), b = d.querySelector('.dlgbox').getBoundingClientRect(); d.scrollTop = 1e5; const c = document.querySelector('#a2gClose').getBoundingClientRect(); const r = { x: d.scrollWidth - d.clientWidth, l: b.left >= 0 && b.right <= innerWidth, close: c.top >= 0 && c.bottom <= innerHeight }; d.scrollTop = 0; r.top = d.querySelector('.dlgbox').getBoundingClientRect().top >= 0; return r; });
      assert.deepStrictEqual(g, { x: 0, l: true, close: true, top: true }, `${w}x${h} ${ua} ${size} ${JSON.stringify(g)}`); await p.screenshot({ path: path.join(OUT, `inst-${ua}-${w}${size}.png`) }); o.errors.length = 0; await o.ctx.close();
    }
  });

  // ── 계속 듣기 ── 말하는 사람이 따로 있고(mocks 의 window.__voice), 인식기는 켜져 있는 동안 들린 낱말만 받는다
  const PH = UA.android.replace('Chrome/143', 'Chrome/159');   // 연속 듣기가 되는 안드로이드 크롬(157부터)
  const say = (p, text, gap = 60, pause = 420) => T(p, a => window.__voice.say(...a), [text, gap, pause]);
  const listen = async (p, set = {}) => { await T(p, x => { Object.assign(window.__voice, { on: true }, x); }, set); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await T(p, () => { window.__tsuyaku.T.onAt = 0; }); return p; };   // onAt: 시험의 말은 사람보다 빨라, 0.35초 안의 두 번째 누름(잇달아 눌린 것)으로 보이지 않게
  const lines = p => p.$$eval('#lines .ln', els => els.map(e => [e.querySelector('.ja').textContent, e.querySelector('.ko').textContent]));
  const done = (p, n) => p.waitForFunction(n => { const xs = window.__tsuyaku.cur().items.filter(x => x.who === 'you'); return xs.length >= n && xs.every(x => x.ko) && ![...window.__tsuyaku.LN.st.values()].includes('wait') && !window.__tsuyaku.T.live && [...document.querySelectorAll('#lines .ko')].every(e => e.textContent && !e.querySelector('.dots')); }, n, { timeout: 15000 });
  const flat = s => String(s).replace(/[、。？！…\s]/g, '');
  const paired = L => L.forEach(([en, ko]) => assert(flat(ko).includes(flat(en)), `짝이 안 맞음: ${en} ↔ ${ko}`));
  const ended = p => p.waitForFunction(() => { const T = window.__tsuyaku.T; return !T.st && !T.flow && !T.busy && T.opts.length > 0; });
  const TALK = ['今朝は 少し 靄が 出ていました', '1歳馬は ほかの 馬と 一緒に 駆けています', '先週の 土曜日に 坂路で 3本 乗りました', '前脚が 少し 疲れている ようです', 'なので 2週間ほど 軽めに します'], TK = TALK.map(flat);   // 흔한 말 사전에 없는 말들(Claude 에게 묻는 길을 보려고)
  const LIVE = x => /live Korean subtitles/.test(x.s) && x.u.includes('PIECES TO TRANSLATE NOW:'), calls = p => T(p, () => window.__api.log.map(x => ({ s: x.body.system, u: x.body.messages[0].content, m: x.body.model, at: x.at }))), asked = async p => (await calls(p)).filter(x => /ME could say next, \d in all, each different/.test(x.s)).length;
  const LONG = '先週の 土曜日に 坂路で 3本 乗りましたが とても いい 動きでした 前脚が 少し 疲れている ようなので 2週間ほど 軽めに します そのあと また 坂路を 始めて 順調に いけば 4月の 終わりに 最初の レースに 出られると 思います ただ まだ 成長している 途中なので あまり 急がせたく ありません';

  await t('예시 문구(상대 말이 있을 때): 이름을 누르면 바뀌고, 골라 말해도 그 자리에 있으며, 상대가 새로 말하면 답 보기로 돌아온다', async () => {
    for (const [w, h, flow] of [[390, 844, true], [360, 640, false], [1280, 800, true]]) {
      const o = await open({ w, h, flow, ls: { 'tsuyaku.v1': { sit: 'hotel', settings: { auto: false } } } }), p = o.page, name = `${w}x${h}`; if (flow) { await listen(p); await say(p, STAY_S); await done(p, 1); await p.click('#btnHear'); await ended(p); } else await heard(p, STAY);
      const top = () => T(p, () => Math.round(document.querySelector('#sHead').getBoundingClientRect().top)), y0 = await top(); assert.deepStrictEqual(await p.$$eval('#sHead [role=tab]', els => els.map(e => [e.textContent, e.getAttribute('aria-selected')])), [['답 보기', 'true'], ['예시 문구', 'false']]);
      await p.click('#tabEx'); await wait(500); assert.strictEqual(await p.locator('#opts').count(), 0); assert.strictEqual(await p.locator('#starters .opt[data-i]').count(), 6); assert.strictEqual(await p.locator('#btnIntro').count(), 0); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'tabEx'); const y1 = await top(); assert(y1 <= y0 + 1, `${name} 이름이 아래로 밀림 ${y0} → ${y1}`);
      const see = await T(p, () => { const B = document.querySelector('#scroll').getBoundingClientRect(); return [...document.querySelectorAll('#starters .opt')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= B.top && r.bottom <= B.bottom + 1; }).length; }); assert(see >= (h > 700 ? 3 : 2), `${name} 보이는 문장 ${see}개`);
      await group(p, '부탁'); assert.match(await text(p, '#starters'), /수건을 한 장 더 주시겠어요/); const at = []; for (const k of [0, 2, 4, 1, 3]) { await T(p, k => { window.__tsuyaku.T.pickAt = 0; document.querySelector(`#starters .opt[data-i="${k}"] .say`).click(); }, k); await hushed(p); await wait(450); const g = await T(p, () => { const sc = document.querySelector('#scroll'), box = getComputedStyle(sc).display === 'grid' ? document.querySelector('#feed') : sc, B = box.getBoundingClientRect(), L = [...document.querySelectorAll('#feed .mine')].pop().getBoundingClientRect(); return [L.top >= B.top - 1 && L.bottom <= B.bottom + 1, document.querySelector('#grps .on').textContent, document.querySelector('#starters').getBoundingClientRect().top < innerHeight - 120]; }); assert.deepStrictEqual(g, [true, '부탁', true], `${name} ${k}`); at.push(await T(p, () => Math.round(document.querySelector('#grps').getBoundingClientRect().top))); }
      assert(Math.abs(at[4] - at[3]) <= 3, `${name} 고르던 목록이 누를 때마다 밀림 ${at.join(' → ')}`);
      assert.deepStrictEqual(await T(p, () => window.__speech.map(x => x.text)), ['タオルをもう一枚いただけますか。', 'タクシーを呼んでいただけますか。', 'これを印刷していただけますか。', '枕をもう一ついただけますか。', '六時に起こしていただけますか。']);
      await p.click('#tabRe'); assert.strictEqual((await rows(p)).length, 4, '답 보기는 그대로 남아 있다'); await p.click('#tabEx'); assert.strictEqual(await text(p, '#grps .on'), '부탁', '보던 묶음을 기억한다');
      if (flow) { await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await say(p, 'その 日程で 都合は つきますか'); await done(p, 2); assert.strictEqual(await p.locator('#starters').count(), 1, '듣는 동안에는 고르던 목록을 치우지 않는다'); await p.click('#btnHear'); await ended(p); } else await heard(p, ['この値段についてはどうお考えですか']);
      assert.strictEqual(await p.locator('#starters').count(), 0); assert((await rows(p)).length === 4, name); assert(await overflow(p) <= 0); await p.click('#btnSit'); await pickSit(p, 'food'); await p.click('#sitOk'); assert.strictEqual((await rows(p)).length, 4); await p.click('#tabEx'); assert.strictEqual(await text(p, '#grps .on'), '자리', '상황을 바꾸면 첫 묶음부터'); await clean(o);
    }
  });
  await t('계속 듣기: 단추를 누를 때까지 들으며, 토막마다 일본어와 우리말이 바로 짝지어 나온다. 듣는 동안에는 답 보기를 만들지 않는다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); for (const s of TALK) await say(p, s);
    await p.waitForFunction(() => /뜻 今朝は/.test((document.querySelector('#lines .ko') || {}).textContent || '')); assert(await T(p, () => window.__voice.at - Date.now()) > 1500, '말이 끝나기 한참 전에 첫 번역이 나온다');
    assert.deepStrictEqual([await text(p, '#btnHear b'), await text(p, '#btnHear small')], ['듣는 중', '누르면 답 보기']); await p.waitForFunction(() => /一緒に/.test((document.querySelector('#bLive') || {}).textContent || ''));
    await done(p, 5); const L = await lines(p); assert.deepStrictEqual(L.map(x => flat(x[0])), TK); paired(L); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.T.st, window.__srLive, window.__srLog.length, window.__srLog[0].cont]), ['hear', 1, 1, true], '아직 듣고 있다');
    await say(p, 'その 日程で 都合は つきますか'); await done(p, 6); await wait(2200); assert.strictEqual(await p.locator('#opts').count(), 0); assert.strictEqual(await asked(p), 0, '물음을 듣고 쉬어도 듣는 동안에는 만들지 않는다'); assert.match(await text(p, '#side .hint'), /답하려면 ‘듣는 중’ 단추를 누르세요/);
    await p.click('#btnHear'); await ended(p); assert.strictEqual(await T(p, () => window.__srLive), 0); assert.strictEqual((await rows(p)).length, 4); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기');
    const g = await calls(p), r = g[g.length - 1]; assert(g.slice(0, -1).every(LIVE) && g.every(x => x.m.includes('haiku'))); assert(r.s.includes('has been talking for a while') && !r.s.includes('Line 1:')); assert(r.u.includes("PARTNER'S LATEST WORDS: 今朝は少し靄が出ていました。1歳馬はほかの馬と")); assert(g.some(x => /already translated\):\nPARTNER: 今朝は少し靄が出ていました。/.test(x.u)), '앞말도 함께 보낸다');
    const s = (await store(p)).cur.items; assert.strictEqual(s.length, 6); assert.strictEqual(new Set(s.map(x => x.t)).size, 1); assert(s.every(x => x.t === s[0].id && x.raw === '' && x.ko)); await clean(o);
  });
  await t('계속 듣기: 말하는 중인 글도 초벌로 번역해 흐리게 보이고, 토막이 끊기면 그 줄에서 제 번역으로 바뀐다. 보이던 우리말이 사라지지 않는다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await T(p, () => { window.__api.first = 260; window.__seq = {}; window.__liveKo = []; setInterval(() => { const k = document.querySelector('#bLiveKo'); if (k && k.textContent && window.__liveKo[window.__liveKo.length - 1] !== k.textContent) window.__liveKo.push(k.textContent); for (const e of document.querySelectorAll('#lines .ln')) { const ko = e.querySelector('.ko'), s = ko.querySelector('.dots, .none') || !ko.textContent ? '-' : ko.classList.contains('soft') ? 's' : 'F', a = window.__seq[e.dataset.id] = window.__seq[e.dataset.id] || ['']; if (a[a.length - 1] !== s) a.push(s); } }, 10); });
    await say(p, LONG, 90); await p.waitForFunction(() => window.__voice.at < Date.now() - 300, null, { timeout: 15000 }); await done(p, 3); const g = await T(p, () => ({ seq: Object.values(window.__seq).map(a => a.join('')), live: window.__liveKo })); assert(g.live.length >= 5 && g.live.every(x => /^뜻 /.test(x)), JSON.stringify(g.live.slice(0, 3)));
    assert(g.seq.every(x => /^-?s?F$/.test(x)), `줄마다 (기다림→)초벌→제 번역 차례로만: ${g.seq}`); assert(g.seq.filter(x => x.includes('s')).length >= 2, `초벌이 자리를 지킨 줄 ${g.seq}`); const c = (await calls(p)).filter(LIVE), n = x => x.u.split('NOW:\n')[1].split('\n'); assert(c.some(x => n(x).length > 1 && /…$/.test(n(x).pop())), '끊긴 토막과 말하는 중인 글을 한 번에 묻는다');
    assert(c.every(x => n(x).slice(0, -1).every(y => !/…$/.test(y))), '말하는 중인 글은 맨 끝에만'); paired(await lines(p)); assert.strictEqual(await text(p, '#bLiveKo'), ''); await p.click('#btnHear'); await ended(p); assert.strictEqual(await p.locator('.soft, #bLiveKo').count(), 0); await clean(o);
  });
  await t('계속 듣기: 뉴스 속도(1초에 8자쯤)로 쉬지 않고 말해도 따라가고, 분당 40번 넘게 묻지 않는다', async () => {
    const o = await open({ flow: true, pace: false }), p = await listen(o.page, { rest: 700 }), NEWS = '今日は 全国的に 晴れて 気温が 高く なりそうですが 夕方からは 北の 地方で 雨の 降る ところが ある でしょう 県の 道路公社に よりますと 山沿いの 高速道路では 今夜から 明日の 朝に かけて 雪の ため 通行止めに なる おそれが あると いうことです 車で 出かける 予定の ある 方は 新しい 情報を 確かめて 早めに 冬用の タイヤに 替えて ください'; await T(p, () => { window.__api.first = 700; }); const t0 = Date.now(); await say(p, NEWS, 440, 0);
    const n = flat(NEWS).length; await p.waitForFunction(() => window.__voice.at <= Date.now(), null, { timeout: 40000 }); const mins = (Date.now() - t0) / 60000;
    const k = await T(p, () => { const c = e => (/^뜻 (.*) 이에요[.?]$/.exec(e.textContent) || [])[1] || ''; return [...document.querySelectorAll('#lines .ko'), document.querySelector('#bLiveKo')].filter(Boolean).map(c).join(''); }); assert(flat(k).length >= n - 45, `말이 끝난 순간 우리말로 나온 글자 ${flat(k).length}/${n}(5초 안쪽)`); const c = (await calls(p)).length / mins; assert(c <= 40, `분당 ${c.toFixed(0)}번`);
    await done(p, 3); const L = await lines(p); assert.strictEqual(flat(L.map(x => x[0]).join('')), flat(NEWS)); assert(L.every(x => x[0].length <= 70), String(L.map(x => x[0].length))); paired(L); await clean(o);
  });
  await t('계속 듣기: 쉬지 않고 말해도 도중에 끊어 보여 주고, 낱말이 빠지거나 겹치지 않는다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await say(p, LONG, 130); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length >= 3); assert(await T(p, () => window.__voice.at - Date.now()) > 1000, '말하는 도중에 이미 세 토막'); assert.strictEqual(await T(p, () => window.__srLog.length), 1);
    await done(p, 3); const L = await lines(p); assert.strictEqual(flat(L.map(x => x[0]).join('')), flat(LONG)); assert(L.length >= 3 && L.length <= 9, String(L.length)); paired(L); await p.click('#btnHear'); await ended(p); await clean(o);
  });
  await t('계속 듣기: 번역이 늦게 와도 들은 차례대로다. 밀린 토막은 묶어서 묻는다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await T(p, () => { window.__api.first = 2600; }); const xs = [TALK[0], 'レースの あとは とても 元気でした', 'これから 2週間 待ちます', '今朝 獣医の 先生が 見ました', '先生も 喜んで いました', 'あとで 動画を 送ります', '短い 動画です']; for (const s of xs) await say(p, s, 50, 330); await done(p, 7);
    assert.deepStrictEqual((await lines(p)).map(x => flat(x[0])), xs.map(flat)); paired(await lines(p)); const it = (await T(p, () => window.__tsuyaku.cur().items.map(x => x.ja))).map(flat); assert.deepStrictEqual(it, xs.map(flat)); assert((await calls(p)).filter(LIVE).some(x => x.u.split('NOW:\n')[1].split('\n').filter(y => !/…$/.test(y)).length > 1), '밀린 토막은 한 번에'); await clean(o);
  });
  await t('계속 듣기: 단추를 누르는 순간 아직 묻지 않은 토막이 있으면, 답 보기가 다 되기를 기다리지 않고 곧바로 번역한다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await T(p, () => Object.assign(window.__tsuyaku.PACE, { beat: 6e4, haste: 6e4, rest: 6e4 })); for (const s of TALK) await say(p, s, 40, 330); await p.waitForFunction(() => window.__tsuyaku.LN.wait.length === 5 && !window.__tsuyaku.LN.busy && !window.__tsuyaku.T.live); const n = (await calls(p)).length;
    await T(p, () => { Object.defineProperty(window.__tsuyaku.PACE, 'rest', { get: () => (window.__tsuyaku.T.flow ? 6e4 : 0) }); window.__api.first = 1200; }); await p.click('#btnHear'); await p.waitForFunction(n => window.__api.log.length >= n + 2, n, { timeout: 900 }); const c = (await calls(p)).slice(n); assert.strictEqual(c.filter(LIVE).length, 1, '밀린 토막'); assert.strictEqual(c.filter(x => /ME could say next, \d in all, each different/.test(x.s)).length, 1, '답 보기'); await ended(p); await done(p, 5); paired(await lines(p)); await clean(o);
  });
  await t('계속 듣기: 인식기가 스스로 끊겨도 바로 다시 켜고, 들은 낱말을 잃지 않는다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page, { limit: 650, slip: false }); await say(p, LONG, 90); for (const s of TALK) await say(p, s, 80); await p.waitForFunction(() => window.__voice.at < Date.now(), null, { timeout: 20000 }); await wait(2600); await done(p, 8);
    const g = await T(p, () => ({ got: window.__voice.got, lost: window.__voice.lost.length, n: window.__srLog.length, st: window.__tsuyaku.T.st })); assert(g.n >= 8, `다시 켠 수 ${g.n}`); assert.strictEqual(flat((await lines(p)).map(x => x[0]).join('')), flat(g.got.join(''))); assert(g.lost <= g.n, `못 들은 낱말 ${g.lost}`); assert.strictEqual(g.st, 'hear'); await clean(o);
  });
  await t('계속 듣기(휴대폰): 크롬 157부터는 끊지 않고, 그 전 판은 한마디씩 이어 듣는다', async () => {
    for (const [ua, cont] of [[PH, true], [UA.android, false], [UA.iphone, false]]) {
      const o = await open({ flow: true, ua, w: 390, h: 844 }), p = await listen(o.page, { slip: false }); for (const s of TALK) await say(p, s, 60, 700); await done(p, 5); assert.deepStrictEqual((await lines(p)).map(x => flat(x[0])), TK, ua); const g = await T(p, () => window.__srLog.map(x => x.cont)); assert(g.every(x => x === cont)); assert(cont ? g.length === 1 : g.length >= 5, String(g.length)); await p.click('#btnHear'); await ended(p); assert(await overflow(p) <= 0); await clean(o);
    }
  });
  await t('계속 듣기: 인터넷이 끊기면 기다렸다가 이어 듣고, 끝내 안 되면 들은 것을 살리고 알린다', async () => {
    let o = await open({ flow: true }), p = await listen(o.page); await say(p, TALK[0]); await done(p, 1); await T(p, () => { window.__voice.err = ['network', 'network']; window.__voice.drop('network'); }); await p.waitForFunction(() => /인터넷을 기다리는 중/.test(document.querySelector('#btnHear small').textContent) && /인터넷을 기다리는 중/.test(document.querySelector('#bLive').textContent));
    await p.waitForFunction(() => window.__srLive === 1 && window.__voice.ear, null, { timeout: 9000 }); await say(p, TALK[3]); await done(p, 2); assert.strictEqual(await text(p, '#btnHear small'), '누르면 답 보기'); assert.deepStrictEqual((await lines(p)).map(x => flat(x[0])), [TK[0], TK[3]]); await clean(o);
    o = await open({ flow: true }); p = await listen(o.page); await say(p, TALK[0]); await done(p, 1); await T(p, () => { window.__voice.err = Array(20).fill('audio-capture'); window.__voice.drop('audio-capture'); }); await p.waitForFunction(() => /마이크를 찾지 못했어요/.test((document.querySelector('#toast') || {}).textContent || ''), null, { timeout: 15000 }); await ended(p); assert.match(await text(p, '#bKo'), /뜻 今朝は/); await clean(o);
    o = await open({ flow: true }); p = o.page; await T(p, () => { window.__voice.on = true; window.__voice.err = ['not-allowed']; }); await p.click('#btnHear'); await p.waitForFunction(() => /마이크가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await text(p, '#btnHear b'), '상대 말 듣기'); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await clean(o);
  });
  await t('계속 듣기: 번역이 막히면 스스로 다시 해 보고, 거절당한 문장은 ‘다시 하기’로', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await T(p, () => { window.__api.dead = true; }); for (const s of TALK.slice(0, 3)) await say(p, s); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 3 && window.__api.log.length >= 3); assert.match(await text(p, '#lines'), /번역하는 중/); await T(p, () => { window.__api.dead = false; });
    await done(p, 3); assert.strictEqual(await p.locator('#btnLines').count(), 0); paired(await lines(p)); assert(await T(p, () => window.__api.log.length) <= 16, '마구 묻지 않는다');
    await T(p, () => { window.__api.refusal = true; }); await say(p, TALK[3]); await p.waitForSelector('#btnLines'); assert.match(await text(p, '#lineFoot'), /다루지 않겠다고 했어요.*번역 안 된 문장 1개 다시 하기/); assert.match(await text(p, '#lines .ln:last-child .ko'), /번역하지 못했어요/); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), 'hear');
    await T(p, () => { window.__api.refusal = false; }); await p.click('#btnLines'); await done(p, 4); await p.waitForFunction(() => !document.querySelector('#btnLines') && !document.querySelector('#lineFoot .why')); paired(await lines(p));
    await T(p, () => { window.__api.fail = [{ status: 429, type: 'rate_limit_error', headers: { 'retry-after': '3' } }]; }); await say(p, TALK[4]); await p.waitForFunction(() => /요청이 몰려 3초쯤 뒤에 이어서 번역해요/.test((document.querySelector('#lineFoot .why') || {}).textContent || '')); assert.strictEqual(await p.locator('#btnLines').count(), 0); await done(p, 5); await p.waitForFunction(() => !document.querySelector('#lineFoot .why'));
    const k = (await calls(p)).length; assert(await T(p, () => window.__tsuyaku.LN.gap) >= 2500); await say(p, LONG, 60); await wait(3200); const c = (await calls(p)).slice(k); assert(c.length <= 2 && c.every(x => !/…$/.test(x.u)), `막힌 뒤에는 뜸하게 묻고 초벌은 쉰다 ${c.length}`); await clean(o);
  });
  await t('계속 듣기: 키·크레딧 문제는 알리고 더 묻지 않으며, 간이 번역을 켜 두었으면 그것으로 잇는다', async () => {
    const seen = [], o = await open({ flow: true, route: mm(seen) }), p = await listen(o.page); await T(p, () => { window.__api.fail = { status: 400, type: 'invalid_request_error', message: 'Your credit balance is too low' }; }); await say(p, TALK[0]); await p.waitForSelector('.notice'); assert.match(await text(p, '.notice'), /크레딧이 없어요/); const n = await T(p, () => window.__api.log.length); await say(p, TALK[1]); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 2); await wait(500); assert.strictEqual(await T(p, () => window.__api.log.length), n); assert.strictEqual(seen.length, 0); await clean(o);
    const o2 = await open({ flow: true, route: mm(seen), ls: { 'tsuyaku.v1': { settings: { auto: false, mt: true } } } }), q = await listen(o2.page); await T(q, () => { window.__api.fail = { status: 401, type: 'authentication_error', message: 'x' }; }); await say(q, TALK[0]); await say(q, TALK[1]); await done(q, 2); assert(seen.length >= 2 && (await lines(q)).every(x => /^간이:/.test(x[1]))); await clean(o2);
  });
  await t('계속 듣기: 단추를 누르면 답 보기가 나오고, 답을 누르면 말한 뒤 이어서 듣는다. 답을 만드는 중에 다시 들으면 그만 만든다', async () => {
    const o = await open({ flow: true, auto: true }), p = await listen(o.page); await say(p, TALK[0]); await say(p, STAY_S); await done(p, 2); await p.click('#btnHear'); await ended(p); assert.strictEqual((await rows(p))[0].tag, '시내'); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__speech.length === 1); await p.waitForFunction(() => window.__srLog.length === 2 && window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.open);
    await say(p, TALK[3]); await done(p, 3); await T(p, () => { window.__api.first = 900; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.busy); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.T.busy, window.__tsuyaku.T.opts.length]), [false, 0]); await say(p, TALK[4]); await wait(1100); assert.strictEqual(await p.locator('#opts .opt[data-i]').count(), 0); await done(p, 4); await clean(o);
  });
  await t('계속 듣기(듣는 중에도 답 보기를 켜면): 상대가 물으면 듣는 채로 답 보기를 내고, 답을 누르면 말한 뒤 이어서 듣는다', async () => {
    const o0 = await open({ flow: true }), p0 = o0.page; await setting(p0, 'hear'); assert(!await p0.isChecked('#optFlowAsk')); await p0.check('#optFlowAsk'); assert.strictEqual((await store(p0)).settings.flowAsk, true); await p0.click('[aria-label="상대 말 듣기"] [data-v=turn]'); assert.strictEqual(await p0.locator('#optFlowAsk').count(), 0, '한마디씩에서는 필요 없다'); await clean(o0);
    const o = await open({ flow: true, ask: true, auto: true }), p = await listen(o.page); await say(p, TALK[0]); await say(p, STAY_S); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4 && !window.__tsuyaku.T.busy); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.T.st, window.__srLive]), ['hear', 1]); assert.strictEqual((await rows(p))[0].tag, '시내');
    // 상대가 말을 잇는 도중에 답을 누른다: 말하던 글도 문장으로 남는다
    await say(p, 'そういえば ホテルは', 60); await p.waitForFunction(() => /そういえばホテルは/.test((document.querySelector('#bLive') || {}).textContent || '')); await p.click('#opts .opt[data-i="1"] .say'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '牧場に行く予定です。'); assert.strictEqual(await T(p, () => window.__srLive), 0, '말하는 동안에는 듣지 않는다');
    await p.waitForFunction(() => window.__srLog.length === 2 && window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.open); assert(await T(p, () => window.__srLog[1].at >= window.__speech[0].at + 120)); const xs = await T(p, () => window.__tsuyaku.cur().items.map(x => [x.who, x.ja])); assert.deepStrictEqual(xs, [['you', '今朝は少し靄が出ていました。'], ['you', '今日はどの辺りを回る予定ですか？'], ['you', 'そういえばホテルは、'], ['me', '牧場に行く予定です。']]);
    await say(p, TALK[3]); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 1 && /前脚/.test(document.querySelector('#lines').textContent)); assert.match(await text(p, '.hist'), /今日はどの辺りを回る予定ですか？.*牧場に行く予定です。/s); const s = (await store(p)).cur.items; assert.notStrictEqual(s[4].t, s[0].t, '내가 말한 뒤에는 새 묶음'); await clean(o);
  });
  await t('계속 듣기(듣는 중에도 답 보기): 맞장구에는 그대로 두고, 새 문장이 오면 치웠다가 다시 만든다. 길게 말하면 4초 쉴 때까지 기다린다', async () => {
    const o = await open({ flow: true, ask: true }), p = await listen(o.page); await say(p, STAY_S); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4 && !window.__tsuyaku.T.busy); await T(p, () => { window.__row0 = document.querySelector('#opts .opt[data-i="0"]'); });
    await say(p, 'そう なんですね'); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 2); assert(await T(p, () => window.__row0.isConnected && document.querySelectorAll('#opts .opt[data-i]').length === 4), '맞장구에는 그대로');
    await say(p, '牧場には 小さな ゲストハウスが あります'); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 3 && !document.querySelector('#opts')); assert.match(await text(p, '#side .hint'), /답 보기가 나와요/); await say(p, 'よかったら そこに 泊まれますよ'); await p.waitForFunction(() => window.__tsuyaku.T.flow.n === 4 && !window.__tsuyaku.T.live); const n = await T(p, () => window.__api.log.filter(x => /ME could say next, \d in all, each different/.test(x.body.system)).length);
    await wait(2300); assert.strictEqual(await p.locator('#opts').count(), 0, '네 문장째부터는 짧게 쉬어도 내지 않는다'); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4); assert.strictEqual(await T(p, () => window.__api.log.filter(x => /ME could say next, \d in all, each different/.test(x.body.system)).length), n + 1); await clean(o);
  });
  await t('계속 듣기: 새 문장을 따라 내려가고, 위로 올려 읽는 동안에는 그대로 두며 ‘새 문장’으로 돌아온다', async () => {
    const see = p => T(p, () => { const sc = document.querySelector('#scroll'), box = getComputedStyle(sc).display === 'grid' ? document.querySelector('#feed') : sc, B = box.getBoundingClientRect(), L = [...document.querySelectorAll('#lines .ln')].pop().getBoundingClientRect(), d = document.querySelector('#btnDown'); return { seen: L.bottom <= B.bottom + 1 && L.top >= B.top - 1, y: Math.round(box.scrollTop), pill: !!d && !d.hidden }; });
    await Promise.all([[1280, 800, null, 'm'], [390, 844, PH, 'm'], [844, 390, PH, 'm'], [360, 640, PH, 'xl'], [320, 568, PH, 'm']].map(async ([w, h, ua, size]) => {
      const o = await open({ flow: true, ask: true, w, h, ua: ua || undefined, ls: { 'tsuyaku.v1': { settings: { auto: false, size } } } }), p = await listen(o.page), name = `${w}x${h}${size}`;
      for (let i = 0; i < 9; i++) { await say(p, `これは 馬の 話の ${i + 1}番目の 少し 長い 文に なって います`, 25, 330); await done(p, i + 1); await wait(380); const g = await see(p); assert(g.seen && !g.pill, `${name} ${i + 1}번째 ${JSON.stringify(g)}`); }
      await T(p, () => { const sc = document.querySelector('#scroll'), box = getComputedStyle(sc).display === 'grid' ? document.querySelector('#feed') : sc; box.dispatchEvent(new Event('touchmove')); box.scrollTop -= 220; }); await wait(500); const a = await see(p); await say(p, '上を 読んで いる 間に 来た 新しい 文です', 25, 330); await done(p, 10); await wait(700); const b = await see(p); assert.strictEqual(b.y, a.y, `${name} 읽던 자리`); assert(b.pill, `${name} 새 문장 단추`); await p.screenshot({ path: path.join(OUT, `flow-up${w}.png`) });
      await p.click('#btnDown'); await wait(700); const c = await see(p); assert(c.seen && !c.pill, `${name} 돌아옴 ${JSON.stringify(c)}`); await say(p, STAY_S, 25, 330); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4 && !window.__tsuyaku.T.busy); await wait(700); assert((await see(p)).seen, `${name} 답 보기가 나온 뒤에도 마지막 문장`); assert(await overflow(p) <= 0);
      const vis = await T(p, () => { const B = document.querySelector('#scroll').getBoundingClientRect(); return [...document.querySelectorAll('#opts .opt[data-i]')].filter(e => e.getBoundingClientRect().top < B.bottom - 30).length; }); assert(vis >= (h < 600 || size === 'xl' ? 1 : 2), `${name} 보이는 답 ${vis}`); await p.screenshot({ path: path.join(OUT, `flow${w}.png`) }); await T(p, () => { const sc = document.querySelector('#scroll'), box = getComputedStyle(sc).display === 'grid' ? document.querySelector('#feed') : sc; box.dispatchEvent(new Event('touchmove')); box.scrollTop = 0; }); await wait(500); await p.click('#btnHear'); await ended(p); await wait(800); assert((await see(p)).seen, `${name} 올려 읽다가 끝내면 마지막 문장과 답 보기로`); await clean(o);
    }));
  });
  await t('계속 듣기: 답을 누르고 있는 동안에는 새 문장이 와도 그 줄이 움직이지 않는다', async () => {
    const o = await open({ flow: true, ask: true, w: 390, h: 844 }), p = await listen(o.page); await say(p, STAY_S); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4 && !window.__tsuyaku.T.busy); await wait(500); const row = p.locator('#opts .opt[data-i="1"] .say'), a = await row.boundingBox();
    await p.mouse.move(a.x + 60, a.y + 24); await p.mouse.down(); await say(p, '牧場には 小さな ゲストハウスが あります', 30, 100); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 2); await wait(120); const b = await row.boundingBox(); assert.deepStrictEqual(b, a); await p.mouse.up(); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), '牧場に行く予定です。'); await wait(300); assert.strictEqual(await p.locator('#lines .ln').count(), 2); await clean(o);
  });
  await t('계속 듣기(키 없음): 간이 번역이면 문장마다, 아니면 일본어만 이어 보여 주고 키 넣기를 알린다', async () => {
    const seen = [], o = await open({ flow: true, key: false, route: mm(seen) }), p = await listen(o.page); await say(p, TALK[0]); await say(p, TALK[3]); await p.waitForFunction(() => document.querySelectorAll('#lines .ln').length === 2); assert.strictEqual(seen.length, 0); assert.strictEqual(await p.locator('#lines .ko:not(:empty), #btnLines').count(), 0); assert.strictEqual(await p.locator('#setup').count(), 1); await p.click('#btnHear'); await ended(p); assert.match(await text(p, '#sFoot'), /기본 답 보기예요/); await clean(o);
    const o2 = await open({ flow: true, key: false, route: mm(seen), ls: { 'tsuyaku.v1': { settings: { auto: false, mt: true } } } }), q = await listen(o2.page); await say(q, '今朝は 少し 靄が 出ていましたが もう 晴れてきました 昼の 前に 馬を 3頭 見て いただく つもりです'); await say(q, '今夜は どこの ホテルに 泊まる 算段ですか'); await done(q, 3); const k = (await lines(q)).length; assert(seen.length === k && seen.every(x => x[0] === 'ja|ko'), '간이 번역은 하루 양이 정해져 있어 초벌을 묻지 않는다'); await q.click('#btnHear'); await ended(q); assert.strictEqual((await rows(q))[0].ja, '市内のホテルです。'); assert.strictEqual(await T(q, () => window.__api.log.length), 0); await clean(o2);
  });
  await t('계속 듣기(꼼꼼하게): 듣는 동안에는 빠른 모델에만 묻고, 끝낸 뒤의 답 보기만 Sonnet이 만든다', async () => {
    const o = await open({ flow: true, ls: { 'tsuyaku.v1': { settings: { auto: false, mode: 'best' } } } }), p = await listen(o.page); await T(p, () => { window.__api.slow = 500; }); for (const s of TALK) await say(p, s); await done(p, 5); paired(await lines(p)); await wait(1500); assert((await calls(p)).every(x => x.m.includes('haiku') && LIVE(x))); await p.click('#btnHear'); await ended(p); const g = await calls(p); assert.deepStrictEqual(g.filter(x => x.m.includes('sonnet')).map(LIVE), [false]); assert(/ME could say next, \d in all, each different/.test(g[g.length - 1].s)); await clean(o);
  });
  await t('계속 듣기: 휴대폰은 화면을 벗어나면 쉬었다가 돌아오면 이어 듣고, 컴퓨터는 다른 탭을 봐도 계속 듣는다', async () => {
    const hide = (p, on) => T(p, on => { Object.defineProperty(document, 'visibilityState', { value: on ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); if (on && /Android/.test(navigator.userAgent)) window.__voice.drop('aborted'); }, on);
    let o = await open({ flow: true, ua: PH }), p = await listen(o.page); await say(p, TALK[0]); await done(p, 1); await hide(p, true); await wait(700); assert.deepStrictEqual(await T(p, () => [window.__srLive, window.__tsuyaku.T.st]), [0, 'hear']); await hide(p, false); await p.waitForFunction(() => window.__voice.ear); await say(p, TALK[3]); await done(p, 2); assert.strictEqual(await p.locator('#toast.on').count(), 0); await clean(o);
    o = await open({ flow: true }); p = await listen(o.page); await say(p, TALK[0]); await done(p, 1); await hide(p, true); await say(p, TALK[3]); await done(p, 2); await hide(p, false); await wait(200); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await clean(o);
  });
  await t('계속 듣기: 도중에 설정으로 가거나 새 대화를 열어도 들은 말과 번역이 남는다. 다시 열면 번역 안 된 문장을 마저 할 수 있다', async () => {
    const o = await open({ flow: true, url: BASE }), p = await listen(o.page); await say(p, TALK[0]); await say(p, '母馬も 1頭'); await p.waitForFunction(() => /母馬も1頭/.test((document.querySelector('#bLive') || {}).textContent || '')); await menu(p, '#btnSet'); assert.strictEqual(await T(p, () => window.__srLive), 0); await p.click('#btnBack'); await done(p, 2); assert.deepStrictEqual((await lines(p)).map(x => x[0]), ['今朝は少し靄が出ていました。', '母馬も1頭。']); await p.click('#btnMore'); await ended(p);
    await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await T(p, () => { window.__api.first = 700; }); await say(p, TALK[3]); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 3); await p.click('#btnNew'); assert.strictEqual(await p.locator('.board.empty').count(), 1); await p.waitForFunction(() => /뜻 前脚が/.test(window.__tsuyaku.store.past[0].items[2].ko)); await wait(1700); assert.match((await store(p)).past[0].items[2].ko, /뜻 前脚が/); assert.strictEqual(await p.locator('.board.empty').count(), 1);
    await T(p, () => { window.__api.first = 20000; }); await listen(p); await say(p, TALK[0]); await say(p, TALK[4]); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 2); await p.reload(); await p.waitForSelector('#btnLines'); assert.match(await text(p, '#btnLines'), /문장 2개 다시 하기/); await p.click('#btnLines'); await done(p, 2); paired(await lines(p)); await clean(o);
  });
  await t('계속 듣기: 빈칸으로 시작하고 끝내며, Esc로 끝내도 들은 말을 살린다. 오래 조용하면 스스로 끝낸다', async () => {
    const o = await open({ flow: true, w: 1280, h: 800 }), p = o.page; await T(p, () => { window.__voice.on = true; }); await p.keyboard.press('Space'); await p.waitForFunction(() => window.__tsuyaku.T.open); await say(p, TALK[0]); await say(p, 'その 日程で 都合は つきますか'); await p.waitForFunction(() => /その日程/.test((document.querySelector('#bLive') || {}).textContent || '')); await p.keyboard.press('Escape'); await ended(p); const L = (await lines(p)).map(x => flat(x[0])); assert.strictEqual(L[0], TK[0]); assert.match(L[1], /^その日程/, '말하던 글도 살린다'); await p.keyboard.press('1'); await p.waitForFunction(() => window.__speech.length === 1); await wait(300);
    await T(p, () => { window.__tsuyaku.MIC.quiet = 1500; }); await p.keyboard.press('Space'); await p.waitForFunction(() => window.__tsuyaku.T.open); await say(p, TALK[3]); await p.waitForFunction(() => /오랫동안 말소리가 없어/.test((document.querySelector('#toast') || {}).textContent || '')); await ended(p); assert.strictEqual(await T(p, () => window.__srLive), 0); await clean(o);
  });
  await t('계속 듣기: 고치기는 마지막 문장을 다시 번역하고, 들린 말·번역의 태그는 글자로만 보인다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await say(p, TALK[0]); await say(p, 'その 決闘に 興味が ありますか'); await done(p, 2); assert.strictEqual((await lines(p))[1][0], 'その決闘に興味がありますか？'); await p.click('#btnHear'); await ended(p); assert.strictEqual((await rows(p)).length, 4);
    await more(p, '#bFix'); assert.strictEqual(await p.inputValue('#mkText'), 'その決闘に興味がありますか？'); await p.fill('#mkText', '今日はどの辺りを回る予定ですか'); await p.press('#mkText', 'Enter'); await done(p, 2); await ended(p); assert.deepStrictEqual((await lines(p)).map(x => x[0]), ['今朝は少し靄が出ていました。', '今日はどの辺りを回る予定ですか？']); assert.strictEqual((await rows(p))[0].tag, '시내');
    await T(p, () => { window.__hacked = 0; window.__api.reply = () => '1|<img src=x onerror=window.__hacked=1>안녕하세요'; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await say(p, TALK[0]); await p.waitForFunction(() => /안녕하세요/.test((document.querySelector('#lines .ko') || {}).textContent || '')); await wait(100); assert.strictEqual(await T(p, () => window.__hacked), 0); assert.strictEqual(await p.locator('#feed img, #feed b').count(), 0); assert.strictEqual(await text(p, '#lines .ko'), '<img src=x onerror=window.__hacked=1>안녕하세요'); await clean(o);
  });
  await t('계속 듣기: 다 들은 뒤 가운데 문장을 눌러도 소리로 듣기·고치기·크게 보기를 할 수 있다. 듣는 동안에는 눌러도 아무 일이 없다', async () => {
    const o = await open({ flow: true }), p = await listen(o.page); await say(p, TALK[0]); await say(p, 'その 決闘に 興味が ありますか'); await say(p, TALK[3]); await done(p, 3); await p.locator('#lines .ln').nth(1).click(); assert(!await p.locator('.menu').isVisible(), '듣는 동안'); assert.strictEqual(await p.locator('#bMore').count(), 0); await p.click('#btnHear'); await ended(p);
    await p.locator('#lines .ln').nth(1).click(); assert.strictEqual(await text(p, '.menuq'), 'その決闘に興味がありますか？'); await p.click('#bPlay'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].text), 'その決闘に興味がありますか？'); await hushed(p); await p.locator('#lines .ln').nth(0).click(); await p.click('#bBig'); assert.match(await text(p, '.bigtx'), /靄が出ていました/); await p.click('#bigClose');
    await p.locator('#lines .ln').nth(1).click(); await p.click('#bFix'); assert.strictEqual(await p.inputValue('#mkText'), 'その決闘に興味がありますか？'); await p.fill('#mkText', 'その血統に興味がありますか'); await p.press('#mkText', 'Enter'); await done(p, 3); await ended(p); assert.deepStrictEqual((await lines(p)).map(x => x[0]), ['今朝は少し靄が出ていました。', 'その血統に興味がありますか？', '前脚が少し疲れているようです。']); paired(await lines(p)); assert.strictEqual((await rows(p)).length, 4); await clean(o);
  });
  await t('한마디씩으로 바꾸면: 말이 멈출 때 저절로 끝난다. 우리말로 말하기도 저절로 끝난다', async () => {
    const o = await open({ flow: true }), p = o.page; await setting(p, 'hear'); assert.strictEqual(await p.getAttribute('[aria-label="상대 말 듣기"] [data-v=flow]', 'aria-checked'), 'true'); await p.click('[aria-label="상대 말 듣기"] [data-v=turn]'); await leave(p); await heard(p, STAY); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual((await store(p)).settings.listen, 'turn');
    await T(p, () => { window.__tsuyaku.store.settings.listen = 'flow'; window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'] }); }); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3); await clean(o);
  });
  // ── 일본어판에만 있는 것: 흔한 말 사전, 수 칩, 한글 발음, 다른 앱의 키 가져오기
  await t('흔한 말 사전: 틀이 정해진 말은 Claude 에게 묻지 않고 정해 둔 우리말과 답 보기를 바로 보인다. 다른 답은 눌렀을 때만 묻는다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false }, sit: 'food' } } }), p = o.page; await heard(p, ['ご注文は', 'ご注文はお決まりでしょうか']); assert.strictEqual(await text(p, '#bKo'), '주문하시겠어요?'); assert.strictEqual(await text(p, '#bJa'), 'ご注文はお決まりでしょうか？'); assert.strictEqual(await T(p, () => window.__api.log.length), 0); assert.strictEqual(await text(p, '#sHead [aria-selected=true]'), '답 보기'); assert.match(await text(p, '#side'), /정해 둔 답이에요/); assert.strictEqual(await p.locator('#bVia').isVisible(), false);
    const before = await rows(p); await p.click('#btnMore'); await p.waitForFunction(() => !window.__tsuyaku.T.more && window.__tsuyaku.T.opts.length > 4); assert.deepStrictEqual((await rows(p)).slice(0, before.length), before); const g = await T(p, () => window.__api.log.map(x => x.body.messages[0].content)); assert.strictEqual(g.length, 1); assert(g[0].includes('ALREADY SHOWN:\n- ' + before[0].ja)); assert(!/정해 둔 답이에요/.test(await text(p, '#side')));
    const s = (await store(p)).cur.items[0]; assert.strictEqual(s.src, 'set'); await clean(o);
  });
  await t('흔한 말 사전: 답이 사람마다 다른 물음은 우리말을 바로 보이고 답 보기만 Claude 에게 묻는다. 뜻이 갈리는 結構です 는 통째로 Claude 에게', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false }, sit: 'entry' } } }), p = o.page; await T(p, () => { window.__api.first = 700; }); await hear(p, ['日本に来た目的は何ですか']); await p.waitForFunction(() => /목적/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.strictEqual(await p.locator('#opts .ghost').count(), 4, '우리말은 답 보기보다 먼저'); await waitTurn(p); const g = await T(p, () => window.__api.log.map(x => x.body.system)); assert.strictEqual(g.length, 1); assert(!/Line 1:/.test(g[0]) && /The 4 replies:/.test(g[0]), '번역은 묻지 않는다'); assert.strictEqual(await text(p, '#bKo'), '일본에 온 목적은 무엇인가요?');
    await heard(p, ['結構です']); const u = await T(p, () => window.__api.log[1].body); assert(/Line 1:/.test(u.system) && /結構です/.test(u.messages[0].content)); await clean(o);
    const q = await open({ key: false }); await heard(q.page, ['結構です']); assert.match(await text(q.page, '#bKo'), /필요 없다는 뜻일 수 있어요/); await clean(q);
  });
  await t('수 칩: 들린 일본어의 수를 번역과 따로 보이고, 번역의 수와 다르면 노란 수를 믿으라고 알린다', async () => {
    const o = await open(), p = o.page, nums = () => p.$$eval('#bNum .num', els => els.map(e => [e.textContent, e.classList.contains('off')])); await heard(p, ['お台は四千五百万円ですが午後三時半までに二回に分けて払うこともできます'].map(x => x)).catch(() => {}); await p.waitForFunction(() => window.__tsuyaku.T.opts.length > 0 && !window.__tsuyaku.T.busy); assert.deepStrictEqual(await nums(), [['4,500만 엔', false], ['오후 3시 30분', false], ['2번', false]]); assert.match(await text(p, '#bJa'), /4500万円.*午後3時半/); assert.strictEqual(await p.locator('.numnote').count(), 0);
    await T(p, () => { window.__api.reply = () => [{ ko: '탑승구는 23번이고, 밤 10시까지 가시면 돼요.' }, { ja: '搭乗口は23番で、10時40分までに行ってください。' }, { tag: '네', ja: 'わかりました。', yomi: 'わかりました', ko: '알겠습니다.' }].map(x => JSON.stringify(x)).join('\n'); }); await heard(p, ['搭乗口は23番で10時40分までに行ってください']); assert.deepStrictEqual(await nums(), [['23번', false], ['10시 40분', true]]); assert.match(await text(p, '.numnote'), /번역과 달라요/); await p.screenshot({ path: path.join(OUT, 'num.png') }); await clean(o);
  });
  await t('한글 발음: 답 보기·한마디로 한 말·내 말에 붙고, 말 용어는 목소리에 읽는 소리로 보낸다', async () => {
    const o = await open({ ls: { 'tsuyaku.v1': { settings: { auto: false }, sit: 'sale' } } }), p = o.page; await heard(p, STAY); assert.strictEqual(await text(p, '#opts .opt[data-i="0"] .read'), '시나이오 마와루 요테-데스'); await p.click('#opts .opt[data-i="0"] .say'); assert.strictEqual(await text(p, '.mine .read'), '시나이오 마와루 요테-데스'); await hushed(p);
    await p.click('#btnType'); await p.fill('#mkText', 'この一歳馬は主取りですか'); await p.press('#mkText', 'Enter'); await p.waitForFunction(() => window.__speech.length === 2); assert.strictEqual(await T(p, () => window.__speech[1].text), 'このいっさいばはぬしどりですか？'); assert.strictEqual(await text(p, '#feed .mine:last-of-type .ja'), 'この一歳馬は主取りですか？', '화면의 글은 한자 그대로'); await clean(o);
  });
  await t('다른 앱에 넣은 Claude 키: 단추를 눌러야 가져오고, 그 앱의 저장은 건드리지 않는다. 앱 이름을 알려 준다', async () => {
    for (const [k, name] of [['talk.key', '영어 통역'], ['nihongo.ai', '나란히 일본어']]) {
      const o = await open({ key: false, ls: { [k]: { key: KEY, more: 1 } } }), p = o.page; assert.strictEqual(await T(p, () => window.__tsuyaku.AI.key), ''); await p.click('#btnKey'); assert.match(await text(p, '#aiReuse'), new RegExp(name)); assert.strictEqual(await T(p, () => localStorage.getItem('tsuyaku.key')), null); await p.click('#aiReuse'); await p.waitForFunction(() => /연결됨/.test((document.querySelector('#aiStat') || {}).textContent || ''));
      const g = await T(p, k => [JSON.parse(localStorage.getItem('tsuyaku.key')).key, JSON.parse(localStorage.getItem(k))], k); assert.deepStrictEqual(g, [KEY, { key: KEY, more: 1 }]); await clean(o);
    }
  });
  await t('영어 통역의 내 소개: 단추를 눌러야 가져온다. 용어는 영어 짝이라 가져오지 않는다', async () => {
    const o = await open({ ls: { 'talk.v1': { settings: { me: '한국에서 온 여행자', terms: 'lead time=납기' } } } }), p = o.page; await setting(p, 'me'); assert.strictEqual(await p.inputValue('#setMe'), ''); await p.click('#meReuse'); assert.strictEqual(await p.inputValue('#setMe'), '한국에서 온 여행자'); assert.strictEqual(await p.inputValue('#setTerms'), ''); assert.strictEqual((await store(p)).settings.me, '한국에서 온 여행자'); await clean(o);
  });
  await t('계속 듣기: 흔한 말은 묻지 않고 바로 우리말이 붙고, 모두 그런 말이면 끝낼 때 답 보기도 바로 나온다. 섞이면 나머지만 묻는다', async () => {
    const o = await open({ flow: true, ls: { 'tsuyaku.v1': { settings: { auto: false }, sit: 'hotel' } } }), p = await listen(o.page); await say(p, 'お待たせしました'); await say(p, 'お部屋は 八階の 八百十二号室です'); await done(p, 2); assert.deepStrictEqual(await lines(p), [['お待たせしました。', '오래 기다리셨습니다.'], ['お部屋は8階の812号室です。', '방은 8층 812호실입니다.']]); assert.deepStrictEqual(await p.$$eval('#lines .num', els => els.map(e => e.textContent)), ['8층', '812호실']); const sent = async () => (await calls(p)).flatMap(x => (x.u.split('NOW:\n')[1] || x.u).split('\n')).filter(x => !/…$/.test(x)); assert.deepStrictEqual(await sent(), [], '말하는 중인 글의 초벌 말고는 묻지 않는다');
    await p.click('#btnHear'); await ended(p); assert.deepStrictEqual(await sent(), [], '답 보기도 묻지 않는다'); assert.strictEqual((await rows(p))[0].tag, '감사'); await listen(p); await say(p, '少々お待ちください'); await say(p, TALK[0]); await done(p, 4); const c = await sent(); assert(c.length >= 1 && c.every(x => !/少々お待ちください/.test(x)), '아는 말은 보내지 않는다'); await clean(o);
  });
  await browser.close();
  console.log(fails ? `\n${fails}개 실패 / ${count}개` : `\n모두 통과(${count}개)`);
  process.exit(fails ? 1 : 0);
})();
