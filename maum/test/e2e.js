// 화면 시험(Playwright): node build.js 뒤에 node test/e2e.js [고를 글자]
//  음성 인식·목소리·Claude 답은 모두 흉내다(test/mocks.js). 진짜 휴대폰·진짜 답은 따로 확인해야 한다. 상대의 말과 이름은 모두 지어낸 것
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), C = require('./load')();
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'), VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion;
const FILE = 'file://' + path.join(ROOT, 'dist', `마음통역_v${VER}.html`), WEB = path.join(ROOT, 'dist', 'web', 'maum'), BASE = 'https://jwlee1209-pixel.github.io/apps/maum/', KEY = 'sk-ant-test-0000000000000000000000';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] || '';
let fails = 0, count = 0, browser;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 6).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Mobile Safari/537.36', old: 'Mozilla/5.0 (Linux; Android 13; SM-A536N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
};
const NOW = '2026-04-15T10:30:00+09:00';      // 명절도 주말도 아닌 수요일 아침
// 다시 열어 보는 시험은 웹 주소(BASE)로: 파일 주소는 시험 브라우저가 저장한 것을 가끔 잃는다(시험용 스크립트가 먼저 돌 때만. 보통의 크롬에서는 남는다)
async function open({ w = 390, h = 844, dark = false, key = false, url = FILE, ua, sr = true, api = true, pre, st = {}, ls = {}, at = NOW, seen = true } = {}) {
  const seed = Object.assign({ 'maum.v1': Object.assign(seen ? { seen: { hear: 1, pick: 1 } } : {}, st, { settings: Object.assign({ eng: 'web' }, st.settings) }) }, key ? { 'maum.key': { key: KEY, err: '' } } : {}, ls);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: ua, isMobile: !!ua, hasTouch: !!ua, serviceWorkers: 'block' });
  await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(sr ? SR_MOCK : NO_SR); if (api) await ctx.addInitScript(API_MOCK);
  await ctx.addInitScript(() => { try { delete Navigator.prototype.install; } catch (e) { /* 없음 */ } window.__buzz = 0; navigator.vibrate = () => { window.__buzz++; return true; }; });
  if (at) await ctx.addInitScript(iso => { const D = Date, off = new D(iso).getTime() - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, at);
  await ctx.addInitScript(o => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); }, seed);
  if (pre) await ctx.addInitScript(pre);
  const out = [];
  await ctx.route(/^https:/, r => {
    const u = r.request().url();
    if (!u.startsWith(BASE)) { out.push(u); return r.abort(); }
    const f = new URL(u).pathname.replace('/apps/maum/', '') || 'index.html', fp = path.join(WEB, f);
    if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
    return r.fulfill({ status: 200, headers: { 'content-type': { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' }[f.split('.').pop()] || 'application/octet-stream' }, body: fs.readFileSync(fp) });
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url); await page.waitForSelector('#talk');
  return { ctx, page, errors, out };
}
const T = (p, f, a) => p.evaluate(f, a), text = (p, q) => p.$eval(q, e => e.textContent), texts = (p, q) => p.$$eval(q, els => els.map(e => e.textContent)), wait = ms => new Promise(r => setTimeout(r, ms));
const lines = p => p.$$eval('#lines .ln', els => els.map(e => ({ tag: e.querySelector('small') ? e.querySelector('small').textContent : '', s: e.querySelector('.sayt').textContent }))), store = p => T(p, () => JSON.parse(localStorage.getItem('maum.v1') || 'null'));
const clean = async o => { const body = await T(o.page, () => document.body.innerText); assert(!/undefined|\[object|NaN/.test(body) && !/(^|\s)null(\s|$)/.test(body), '화면에 깨진 글: ' + body.slice(0, 200)); assert.deepStrictEqual(o.errors, []); await o.ctx.close(); };
const hear = async (p, say, more = {}) => { await T(p, o => window.__sr.push(o), Object.assign({ say }, more)); await p.click('#btnHear'); };
const choose = async (p, sheet, name) => { await p.click(sheet === 'heard' ? '#btnSaid' : '#btnMind'); const g = (sheet === 'heard' ? C.HEARD : C.MINDS).find(e => e.name === name).g; await p.click(`#${sheet}Sheet [role=tab]:text-is("${g}")`); await p.click(`#${sheet}Sheet .rowbtn:has-text("${name}")`); };
const write = async (p, sheet, s) => { await p.click(sheet === 'heard' ? '#btnSaid' : '#btnMind'); await p.fill(`#${sheet}Text`, s); await p.click(`#${sheet}TextGo`); };
const offer = (page, outcome = 'accepted') => page.evaluate(x => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: x }); window.dispatchEvent(e); }, outcome);
const noSide = p => T(p, () => { const r = document.scrollingElement, bad = [...document.querySelectorAll('#app *,#dialog *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1) && !e.closest('.who,.chips.scroll,.offs') && getComputedStyle(e).position !== 'fixed'; }).map(e => e.className || e.tagName); return { over: r.scrollWidth > innerWidth + 1, bad: bad.slice(0, 4) }; });

(async () => {
  browser = await chromium.launch();
  console.log('말 걸기');
  await t('처음 화면: 자리·상대·요령·여는 말·안내가 보이고 바깥으로 아무것도 나가지 않는다', async () => {
    const o = await open({ seen: false }), p = o.page;
    assert.match(await text(p, '#placeName'), /엘리베이터/); assert.deepStrictEqual(await texts(p, '#who button'), ['이웃', '동료', '윗사람']); assert(await text(p, '.hint'));
    assert.deepStrictEqual((await lines(p)).map(x => x.s), C.linesOf(C.PLACES[0], C.PLACES[0].who[0], 'open', { d: new Date(NOW) }).map(x => x.s)); assert.match(await text(p, '.tip.first'), /하나 누르면/);
    assert(await p.isHidden('#btnEnd')); assert.deepStrictEqual(o.out, []); await clean(o);
  });
  await t('여는 말을 누르면 크게 보이고, 짧게 답할 때와 이야기를 해 줄 때 이어 할 말이 나온다. 돌아가면 건넨 말로 치지 않는다', async () => {
    const o = await open(), p = o.page, x = C.PLACES[0].who[0].open[0];
    await p.click(`.ln:has-text("${x.s}")`); assert.strictEqual(await text(p, '#bigsay'), x.s); assert.strictEqual(await text(p, '.why'), x.why); assert.deepStrictEqual(await texts(p, '.br .sayt'), [x.a[1], x.b[1]]);
    await p.click('#btnBack'); assert.strictEqual(await T(p, () => __maum.T.n), 0);
    await p.click(`.ln:has-text("${x.s}")`); await p.click('.br .ln >> nth=1'); assert.strictEqual(await text(p, '#bigsay'), x.b[1]); assert.deepStrictEqual(await T(p, () => [__maum.T.n, __maum.T.items.map(i => i.who)]), [1, ['me', 'you']]);
    assert(await p.isVisible('#btnEnd')); assert(await p.isHidden('#who')); assert.match(await text(p, '#placeName'), /이웃/); await clean(o);
  });
  await t('등불: 잇기와 맺기. 맺는 말을 고르면 대화를 마치고, 이어 갈 이야기를 적어 두면 다음에 첫마디가 된다', async () => {
    const o = await open({ st: { at: { p: 'elev', w: 'mate' } } }), p = o.page, w = C.PLACES[0].who[1];
    await p.click('.ln >> nth=0'); await p.click('#lamp-more'); assert.deepStrictEqual((await lines(p)).map(x => [x.tag, x.s]), w.more.map(x => [x.tag, x.s])); assert.strictEqual(await p.getAttribute('#lamp-more', 'aria-selected'), 'true');
    await p.click('#lamp-end'); assert.deepStrictEqual((await lines(p)).map(x => x.s), w.end.map(x => x.s)); await p.click('.ln >> nth=0'); await p.click('#btnDone');
    assert.match(await text(p, '#dialog'), /두 마디예요. 이번 달 첫 번째 대화/); await p.click('#noteYes'); assert(await p.isVisible('#noteWhat'), '빈칸이면 닫히지 않는다'); await p.fill('#noteWho', '옆 팀 동료'); await p.fill('#noteWhat', '목공 수업'); await p.click('#noteYes');
    const s = await store(p); assert.strictEqual(s.notes[0].what, '목공 수업'); assert.deepStrictEqual([s.log.length, s.log[0].n, s.log[0].p, s.log[0].w], [1, 2, 'elev', 'mate']); assert.strictEqual(await T(p, () => __maum.T.items.length), 0);
    await p.click('#btnNotes'); await p.click('#notePick .ln >> nth=0'); assert.strictEqual(await text(p, '#bigsay'), '지난번에 말씀하신 목공 수업은 어떻게 되셨어요?'); await clean(o);
  });
  await t('자리와 상대를 바꾸면 말이 바뀌고 다시 열어도 그대로다. 문상 자리에는 철에 맞는 말이 끼지 않는다', async () => {
    const o = await open({ url: BASE, at: '2026-12-30T10:00:00+09:00' }), p = o.page;
    assert.strictEqual((await lines(p))[0].tag, '오늘 어울리는 말'); await p.click('#who [data-w=boss]'); assert(/습니다|습니까|십시오/.test((await lines(p))[0].s)); await p.click('#btnPlace'); await p.click('#placeSheet .rowbtn:has-text("결혼식·장례식")'); await p.click('#who [data-w=mourn]');
    assert((await lines(p)).every(x => x.tag === '')); await p.reload(); await p.waitForSelector('#talk'); assert.match(await text(p, '#placeName'), /결혼식·장례식/); assert.strictEqual(await text(p, '#who .on'), '장례식'); await clean(o);
  });
  await t('다른 말 더 보기: 누를 때마다 셋씩 아래에 붙고, 다 나오면 단추가 사라진다. 상대를 바꾸면 처음으로. 문상 자리에는 없다', async () => {
    const o = await open({ st: { at: { p: 'elev', w: 'mate' } } }), p = o.page, n = (await lines(p)).length, all = C.TALK.know.open.length; await p.click('#btnRest'); let ls = await lines(p); assert.strictEqual(ls.length, n + 3); assert.deepStrictEqual(ls.slice(n).map(x => x.tag), Array(3).fill('어느 자리에서나')); while (await p.$('#btnRest')) await p.click('#btnRest'); ls = await lines(p); assert.strictEqual(ls.length, n + all); assert.strictEqual(new Set(ls.map(x => x.s)).size, ls.length);
    await p.click('.ln >> nth=' + (n + 1)); assert.strictEqual((await texts(p, '.br .sayt')).length, 2); await p.click('#btnBack'); assert.strictEqual((await lines(p)).length, n + all, '돌아와도 더 보인 말이 그대로'); await p.click('#lamp-more'); await p.click('#btnRest'); assert.strictEqual((await lines(p)).length, C.PLACES[0].who[1].more.length + 3); await p.click('#who [data-w=next]'); await p.click('#lamp-open'); assert((await lines(p)).length <= 5); await T(p, () => { __maum.setPlace('cere'); __maum.setWho('mourn'); }); assert.strictEqual(await p.$('#btnRest'), null); await clean(o);
  });
  await t('간직하기와 내 말투로 고치기: 이 자리의 맨 위로 오고, 고친 말에도 이어 할 말이 따라온다. 빼면 원래대로', async () => {
    const o = await open(), p = o.page, x = C.PLACES[0].who[0].open;
    await p.click(`.ln:has-text("${x[2].s}")`); await p.click('#btnKeep'); await p.click('#btnBack'); assert.deepStrictEqual((await lines(p))[0], { tag: '간직한 말', s: x[2].s });
    await p.click(`.ln:has-text("${x[1].s}")`); await p.click('#btnEdit'); await p.fill('#editText', '오늘 엘리베이터가 좀 늦네요.'); await p.click('#editTextGo'); assert.strictEqual(await text(p, '#bigsay'), '오늘 엘리베이터가 좀 늦네요.'); await p.click('#btnBack');
    const ls = await lines(p); assert.strictEqual(ls[0].s, '오늘 엘리베이터가 좀 늦네요.'); assert(!ls.some(y => y.s === x[1].s), '고치기 전의 말은 숨는다'); await p.click('.ln >> nth=0'); assert.deepStrictEqual(await texts(p, '.br .sayt'), [x[1].a[1], x[1].b[1]]);
    await p.click('#btnKeep'); await p.click('#btnBack'); assert((await lines(p)).some(y => y.s === x[1].s)); await p.click('#btnMenu'); await p.click('#mKept'); assert.deepStrictEqual(await texts(p, '.krow .sayt'), [x[2].s]); await p.click('.krow .iconbtn'); await p.click('#dlgYes'); assert.match(await text(p, '.empty'), /별을 누르면/); await clean(o);
  });

  console.log('상대 말 → 답');
  await t('상대 말 고르기: 뜻과 답 보기가 나오고, 등불의 첫 이름이 답하기로 바뀐다. 상대의 말은 저장하지 않는다', async () => {
    const o = await open(), p = o.page, e = C.HEARD.find(x => x.name === '주말에 뭐 하세요?');
    await choose(p, 'heard', e.name); assert.strictEqual(await text(p, '.heard'), e.name); assert.strictEqual(await text(p, '.mean'), e.m); assert.deepStrictEqual((await lines(p)).map(x => [x.tag, x.s]), e.r.map(x => [x.tag, x.s])); assert.strictEqual(await text(p, '#lamp-open span'), '답하기');
    assert.strictEqual(await T(p, () => window.__buzz), 1); await p.click('.ln >> nth=1'); await p.click('#lamp-end'); assert.deepStrictEqual(await T(p, () => __maum.T.items.map(i => i.who)), ['you', 'me']);
    assert(!JSON.stringify(await store(p)).includes('주말에 뭐')); assert.strictEqual(await T(p, () => __speech.length), 0, '대화 화면에서는 소리가 나지 않는다'); await clean(o);
  });
  await t('처음 듣는 말도 갈래에 맞는 답이 나오고, 상대가 쓴 낱말로 되묻는다. 글로만 넣는다(꾸밈 글자를 풀지 않는다)', async () => {
    const o = await open(), p = o.page;
    await write(p, 'heard', '저 요즘 목공을 배우러 다녀요'); assert((await lines(p)).some(x => /목공이요\?/.test(x.s))); await write(p, 'heard', '<img src=x onerror="window.__xss=1"><b>안녕</b>'); assert.match(await text(p, '.heard'), /<img src=x/); assert.strictEqual(await T(p, () => window.__xss), undefined); assert.strictEqual(await p.$('.heard img'), null); await clean(o);
  });
  await t('가볍게 넘기면 안 되는 말: 109·119 전화 단추와 곁에 있는 말. Claude 가 있어도 보내지 않는다', async () => {
    const o = await open({ key: true }), p = o.page;
    await write(p, 'heard', '요즘은 그냥 다 끝내고 싶어요'); assert.deepStrictEqual(await p.$$eval('.tels a', els => els.map(e => e.getAttribute('href'))), ['tel:109', 'tel:119']); assert.strictEqual((await lines(p)).length, 4); assert.strictEqual(await T(p, () => __api.log.length), 0); assert.strictEqual(await p.$('#btnMoreReply'), null); await clean(o);
  });
  await t('상대가 먼저 간다고 하면 답을 고른 자리에서 바로 대화를 마칠 수 있다', async () => { const o = await open(), p = o.page; await write(p, 'heard', '저는 이만 들어가 볼게요'); await p.click('.ln >> nth=1'); await p.click('#btnDone'); assert.match(await text(p, '#dialog'), /한 마디예요/); await p.click('#noteNo'); assert.strictEqual(await T(p, () => __maum.T.items.length), 0); assert.strictEqual((await store(p)).log.length, 1); await clean(o); });
  await t('잘못 들은 상대 말 고치기: 답을 다시 보이고 앞의 것은 대화에서 빠진다', async () => {
    const o = await open(), p = o.page;
    await write(p, 'heard', '식사 하셨어야'); await p.click('#btnFix'); await p.fill('#fixText', '식사하셨어요?'); await p.click('#fixTextGo'); assert.strictEqual(await text(p, '.heard'), '식사하셨어요?'); assert.deepStrictEqual(await T(p, () => __maum.T.items.map(x => x.t)), ['식사하셨어요?']); await clean(o);
  });

  console.log('듣기(브라우저 인식기)');
  await t('처음 누르면 어떻게 듣는지 알리고 고르게 한다. 고르면 바로 듣고, 말이 멈추면 답 보기가 나온다', async () => {
    const o = await open({ seen: false }), p = o.page;
    await p.click('#btnHear'); const d = await text(p, '#dialog'); assert.match(d, /내가 함께하는 대화에서만/); assert.match(d, /구글 서버/); assert.match(d, /저장하지 않아요/); assert.strictEqual(await T(p, () => __srLog.length), 0); assert.strictEqual(await p.$('#hearOwnWay'), null, '파일 판에는 앱 인식기가 없다');
    await T(p, () => window.__sr.push({ say: ['주말 잘', '주말 잘 보내셨어요'], wait: 300, gap: 120 })); await p.click('#hearWebWay'); await p.waitForSelector('#live'); assert.match(await text(p, '#btnHear'), /다 들었어요/); await p.waitForFunction(() => /주말 잘/.test(document.querySelector('#live').textContent));
    await p.waitForSelector('.mean, #lines'); await p.waitForFunction(() => __maum.T.heard); assert.strictEqual(await text(p, '.heard'), '주말 잘 보내셨어요'); assert.match(await text(p, '#btnHear'), /상대 말 듣기/); assert.strictEqual((await store(p)).settings.eng, 'web'); assert.deepStrictEqual(await T(p, () => [__srLog[0].lang, __srLive]), ['ko-KR', 0]); await clean(o);
  });
  await t('덜 끝난 말이면 더 기다렸다가 이어진 말까지 묶는다(휴대폰의 옛 크롬)', async () => {
    const o = await open({ ua: UA.old }), p = o.page;
    await hear(p, ['제가 어제 산에 갔는데'], { gap: 60 }); await T(p, () => window.__sr.push({ say: ['비가 와서 다 젖었어요'], wait: 300, gap: 60 })); await p.waitForFunction(() => __maum.T.heard, null, { timeout: 9000 }); assert.strictEqual(await text(p, '.heard'), '제가 어제 산에 갔는데 비가 와서 다 젖었어요'); await clean(o);
  });
  await t('듣기가 안 될 때: 허락 안 함·아무 말 없음·서버에 닿지 않음마다 까닭과 할 일을 알리고 다시 누를 수 있다', async () => {
    const o = await open({ ua: UA.old }), p = o.page;
    for (const [error, re] of [['not-allowed', /마이크가 꺼져/], ['network', /서버에 닿지 않아요/], ['service-not-allowed', /쓸 수 없어요/]]) { await T(p, e => window.__sr.push({ error: e }), error); await p.click('#btnHear'); await p.waitForFunction(re2 => new RegExp(re2).test((document.querySelector('#toast') || {}).textContent || ''), re.source); assert.match(await text(p, '#btnHear'), /상대 말 듣기/); }
    await T(p, () => { window.__srQuiet = 10; }); await p.click('#btnHear'); await p.waitForFunction(() => /말소리가 들리지/.test(document.querySelector('#toast').textContent), null, { timeout: 9000 }); await clean(o);
  });
  await t('듣는 중에 다시 누르면 그때까지 들은 것으로 답하고, 상대 말 고르기를 누르면 듣기를 그만둔다', async () => {
    const o = await open(), p = o.page;
    await hear(p, ['오늘 날씨가 춥죠'], { noFinal: true, gap: 50 }); await p.waitForFunction(() => /춥죠/.test(__maum.T.live)); await p.click('#btnHear'); await p.waitForFunction(() => __maum.T.heard); assert.strictEqual(await text(p, '.heard'), '오늘 날씨가 춥죠');
    await hear(p, ['이건 듣지 않을 말'], { wait: 1500 }); await p.waitForSelector('#live'); await p.click('#btnSaid'); await p.click('#sheetX'); await wait(1700); assert.strictEqual(await text(p, '.heard'), '오늘 날씨가 춥죠'); assert.strictEqual(await T(p, () => __srLive), 0); await clean(o);
  });
  await t('이어 듣기: 차례마다 답을 바꾸고, 내가 고른 말을 말하면 내 말로 친다. 다시 누르면 멈춘다', async () => {
    const o = await open({ st: { settings: { flow: true } } }), p = o.page;
    await T(p, () => { __voice.on = true; __voice.slip = false; }); await p.click('#btnHear'); await p.waitForFunction(() => __voice.ear); await T(p, () => __voice.say('주말에 뭐 하세요')); await p.waitForFunction(() => __maum.T.heard && /주말에/.test(__maum.T.heard.t), null, { timeout: 8000 });
    assert.match(await text(p, '#btnHear'), /그만 듣기/); await p.click('.ln:has-text("집에서 쉬려고요")'); const mine = await text(p, '#bigsay'); await T(p, s => __voice.say(s.replace(/[.,]/g, '')), mine); await p.waitForFunction(() => __maum.T.pick && __maum.T.pick.said, null, { timeout: 8000 }); assert.strictEqual(await text(p, '#bigsay'), mine, '내 말이면 화면이 바뀌지 않는다');
    await T(p, () => __voice.say('저는 등산 가려고요')); await p.waitForFunction(() => /등산/.test(__maum.T.heard.t), null, { timeout: 8000 }); assert.deepStrictEqual(await T(p, () => __maum.T.items.map(x => x.who)), ['you', 'me', 'you']); await p.click('#btnHear'); await p.waitForFunction(() => !__maum.T.mic); assert.strictEqual(await T(p, () => __srLive), 0); await clean(o);
  });
  await t('이어 듣기에서 내 말을 상대의 말로 본 것은 단추 하나로 되돌린다', async () => {
    const o = await open({ st: { settings: { flow: true } } }), p = o.page;
    await T(p, () => { __voice.on = true; __voice.slip = false; }); await p.click('#btnHear'); await p.waitForFunction(() => __voice.ear); await T(p, () => __voice.say('요즘 많이 바쁘시죠')); await p.waitForFunction(() => __maum.T.heard, null, { timeout: 8000 }); const before = await lines(p);
    await T(p, () => __voice.say('그게 사실은 말이죠 좀 정신이 없었습니다')); await p.waitForFunction(() => /정신/.test(__maum.T.heard.t), null, { timeout: 8000 }); await p.click('#btnHear'); await p.waitForSelector('#btnMineSaid'); await p.click('#btnMineSaid'); assert.deepStrictEqual(await lines(p), before); assert.deepStrictEqual(await T(p, () => [__maum.T.items.map(x => x.who), __maum.T.n]), [['you', 'me'], 1]); await clean(o);
  });
  await t('음성 인식이 없는 브라우저: 듣기 단추는 까닭과 다른 길을 알리고, 나머지는 그대로 쓴다', async () => {
    const o = await open({ sr: false, st: { settings: { eng: '' } } }), p = o.page; await p.click('#btnHear'); assert.match(await text(p, '#dialog'), /들을 수 없어요/); await p.click('#dlgNo'); await choose(p, 'heard', '안녕하세요'); assert((await lines(p)).length >= 3); await clean(o);
  });

  console.log('Claude 를 연결했을 때');
  await t('답 보기: 앱에 든 말이 바로 나오고 그 아래에 Claude 의 답이 이어 붙는다. 먼저 나온 줄은 움직이지 않는다. 보내는 것도 확인', async () => {
    const o = await open({ key: true, st: { settings: { me: '도서관에서 일한다' } } }), p = o.page;
    await p.click('.ln >> nth=0'); const said = await text(p, '#bigsay'); await T(p, () => { __api.first = 400; }); await write(p, 'heard', '저 요즘 목공 배우러 다녀요'); let ls = await lines(p); assert.deepStrictEqual([ls.length, ls[0].tag], [1, '우선']); assert.match(await text(p, '.wait'), /맞춘 답을 만들고/); const y = await p.$eval('#lines .ln', e => e.getBoundingClientRect().top);
    await p.waitForSelector('#btnMoreReply'); ls = await lines(p); assert.deepStrictEqual(ls.map(x => x.tag), ['우선', '맞장구', '되묻기', '궁금해하기', '맺기']); assert.strictEqual(await text(p, '.mean'), '자랑하고 싶은 마음일 수 있어요.'); assert(await p.$eval('#lines .ln', e => e.isConnected)); assert(y > 0);
    const q = await T(p, () => __api.log[0]); assert.strictEqual(q.body.model, 'claude-haiku-5-5'); assert.deepStrictEqual(q.body.thinking, { type: 'disabled' }); assert.strictEqual(q.headers['x-api-key'], KEY); const u = q.body.messages[0].content; assert(u.includes('자리: 엘리베이터') && u.includes('상대: 이웃') && u.includes('나에 대해: 도서관에서 일한다') && u.includes('나: ' + said) && u.endsWith('상대의 말: 저 요즘 목공 배우러 다녀요'), u); assert.strictEqual(u.split('목공').length, 2, '방금 한 말을 두 번 보내지 않는다');
    await p.click('#btnMoreReply'); await p.waitForFunction(() => __api.log.length === 2 && !__maum.T.heard.st); ls = await lines(p); assert.strictEqual(new Set(ls.map(x => x.s)).size, ls.length, '같은 답이 두 번 나오지 않는다'); assert.strictEqual(ls.length, 7); const s = await store(p); assert(Object.values(s.use)[0].n === 2); assert(!JSON.stringify(s).includes('목공')); await clean(o);
  });
  await t('표에 있는 말이면 앱의 답 둘을 먼저 보이고, 겹치지 않게 Claude 의 답을 잇는다', async () => {
    const o = await open({ key: true }), p = o.page, e = C.HEARD.find(x => x.name === '주말에 뭐 하세요?'); await choose(p, 'heard', e.name); await p.waitForSelector('#btnMoreReply'); const ls = await lines(p); assert.deepStrictEqual(ls.slice(0, 2).map(x => x.s), e.r.slice(0, 2).map(x => x.s)); assert(ls.length >= 5); assert.strictEqual(await text(p, '.mean'), e.m, '표의 뜻을 지킨다'); assert((await T(p, () => __api.log[0].body.messages[0].content)).includes('이미 본 답')); await clean(o);
  });
  await t('Claude 가 안 될 때: 끊김·붐빔·거절·틀린 키마다 앱에 든 답으로 채우고 까닭을 알린다', async () => {
    for (const [set, re, more] of [[{ dead: true }, /닿지 않아요/], [{ fail: { status: 529, type: 'overloaded_error' } }, /잠시 답하지/], [{ fail: { status: 429, type: 'rate_limit_error', headers: { 'retry-after': '12' } } }, /12초 뒤/], [{ refusal: true }, /다루지 않겠다/], [{ fail: { status: 401, type: 'authentication_error' } }, /키가 올바르지/, 'key'], [{ fail: { status: 403, type: 'forbidden', message: 'Request not allowed' } }, /지금 있는 곳/]]) {
      const o = await open({ key: true }), p = o.page; await T(p, s => Object.assign(__api, s), set); await write(p, 'heard', '저 요즘 목공을 배워요'); await p.waitForSelector('.fail', { timeout: 6000 }); assert.match(await text(p, '.fail'), re); assert((await lines(p)).length >= 4, '앱에 든 답이 있어야 한다'); if (more) assert.match(await text(p, '.fail button'), /설정 열기/); await clean(o);
    }
  });
  await t('닿지 않은 뒤 1분 동안은 기다리게 하지 않고 바로 앱에 든 답을 보인다', async () => {
    const o = await open({ key: true }), p = o.page; await T(p, () => { __api.dead = true; }); await write(p, 'heard', '저 요즘 목공을 배워요'); await p.waitForSelector('.fail'); const n = await T(p, () => __api.log.length); await write(p, 'heard', '의자를 하나 만들었어요'); assert.strictEqual(await p.$('.wait'), null); assert((await lines(p)).length >= 4); assert.strictEqual(await T(p, () => __api.log.length), n); await clean(o);
  });
  await t('답을 기다리는 사이에 다른 말을 넣으면 앞의 물음은 끊고, 늦게 온 답이 섞이지 않는다', async () => {
    const o = await open({ key: true }), p = o.page; await T(p, () => { __api.first = 500; }); await write(p, 'heard', '저는 빵을 구워요'); await write(p, 'heard', '저 요즘 목공을 배워요'); await wait(1500); assert.strictEqual(await text(p, '.heard'), '저 요즘 목공을 배워요'); const ls = await lines(p); assert.strictEqual(ls.filter(x => x.tag === '우선').length, 1); assert.strictEqual(new Set(ls.map(x => x.s)).size, ls.length); await clean(o);
  });
  await t('답을 기다리는 사이에 속마음을 적어도, 돌아오면 상대 말의 답이 비어 있지 않다', async () => { const o = await open({ key: true }), p = o.page; await T(p, () => { __api.first = 700; }); await write(p, 'heard', '저 요즘 목공을 배워요'); await write(p, 'mind', '이제 그만 쉬고 싶다'); await p.waitForFunction(() => __maum.T.mind && !__maum.T.mind.st); await p.click('#btnMindX'); assert((await lines(p)).length >= 4); assert.strictEqual(await p.$('.wait'), null); await clean(o); });
  await t('이어 듣기: 누가 한 말인지 Claude 가 먼저 가리고, 내 말이면 앞의 답 보기를 그대로 둔다', async () => {
    const o = await open({ key: true, st: { settings: { flow: true } } }), p = o.page; await T(p, () => { __voice.on = true; __voice.slip = false; }); await p.click('#btnHear'); await p.waitForFunction(() => __voice.ear);
    await T(p, () => __voice.say('요즘 도자기 만드는 재미에 푹 빠졌어요')); await p.waitForFunction(() => __maum.T.heard && __maum.T.heard.who === 'you' && !__maum.T.heard.st, null, { timeout: 8000 }); const before = await lines(p); await T(p, () => __voice.say('저는 그런 걸 해 본 적이 없네요 부럽습니다')); await p.waitForFunction(() => __api.log.length === 2 && __maum.T.items.length === 2 && __maum.T.items[1].who === 'me', null, { timeout: 8000 }); assert.deepStrictEqual(await lines(p), before); assert.match(await text(p, '.heard'), /도자기/); assert.match(await text(p, '#live.mini'), /듣고 있어요/); await p.click('#btnHear'); await p.waitForFunction(() => !__maum.T.mic); assert.match(await text(p, '.heard'), /도자기/); assert.strictEqual(await p.$('#live'), null); await clean(o);
  });
  await t('꼼꼼하게: Sonnet 에 짧게 생각하라고 묻는다', async () => { const o = await open({ key: true, st: { settings: { mode: 'best', nopt: 3 } } }), p = o.page; await write(p, 'heard', '저 요즘 목공을 배워요'); await p.waitForSelector('#btnMoreReply'); const b = await T(p, () => __api.log[0].body); assert.strictEqual(b.model, 'claude-sonnet-5-6'); assert.deepStrictEqual(b.output_config, { effort: 'low' }); assert(!b.thinking && /3개/.test(b.system)); assert.strictEqual((await lines(p)).length, 4); await clean(o); });
  await t('지금 상황에 맞춰 더 만들기: 적은 것을 보내 여는 말을 이어 붙이고, 고르면 이어 할 말도 나온다', async () => {
    const o = await open({ key: true }), p = o.page, n = (await lines(p)).length; await p.click('#btnMoreOpen'); await p.fill('#nowText', '상대가 등산화를 신고 있다'); await p.click('#nowGo'); await p.waitForFunction(k => document.querySelectorAll('#lines .ln').length === k + 2 && !document.querySelector('.wait'), n); assert((await T(p, () => __api.log[0].body.messages[0].content)).includes('등산화를 신고 있다'));
    await p.click('.ln:has-text("등산화를 신으셨네요")'); assert.strictEqual((await texts(p, '.br .sayt')).length, 2); assert(!JSON.stringify(await store(p)).includes('등산화를 신고')); await clean(o);
  });
  await t('다른 자리 적기: Claude 가 말 묶음을 지어 두고, 다시 열면 인터넷 없이도 쓴다. 지울 수 있다', async () => {
    const o = await open({ url: BASE, key: true }), p = o.page; await p.click('#btnPlace'); await p.click('#btnNewPlace'); await p.fill('#newPlace', '미용실에서 미용사와'); await p.click('#newPlaceGo'); await p.waitForFunction(() => /미용실/.test(document.querySelector('#placeName').textContent)); assert.strictEqual((await lines(p)).length, 2); assert(await p.isHidden('#who')); await p.reload(); await p.waitForSelector('#talk'); assert.match(await text(p, '#placeName'), /미용실/); await p.click('#lamp-end'); assert.strictEqual((await lines(p)).length, 2);
    await p.click('#btnPlace'); await p.click('#btnDelPlace'); await p.click('#delPlace .rowbtn'); await p.click('#dlgYes'); assert.match(await text(p, '#placeName'), /엘리베이터/); assert.strictEqual((await store(p)).own.length, 0); await clean(o);
  });
  await t('키가 없으면 다른 자리 적기는 연결하는 길을 알려 준다', async () => { const o = await open(), p = o.page; await p.click('#btnPlace'); await p.click('#btnNewPlace'); assert.match(await text(p, '#dialog'), /먼저 Claude를 연결/); await p.click('#dlgKey'); await p.waitForSelector('#aiKey'); assert.strictEqual(await T(p, () => document.activeElement.id), 'aiKey'); await clean(o); });

  console.log('속마음 → 건넬 말');
  await t('고르기와 적기: 표에서 찾고, 자리를 뜨는 말이면 대화 마치기가 붙는다. 없으면 비슷한 마음을 보여 준다', async () => {
    const o = await open(), p = o.page, e = C.MINDS.find(x => x.id === 'leave'); await choose(p, 'mind', e.name); assert.match(await text(p, '.mindhead'), /이제 그만 일어나고/); assert.deepStrictEqual((await lines(p)).map(x => x.s), e.r.map(x => x.s)); assert.strictEqual(await text(p, '.tip'), e.tip); await p.click('.ln >> nth=0'); assert(await p.$('#btnDone')); await p.click('#btnBack'); await p.click('#btnMindX'); assert.strictEqual(await p.$('.mindhead'), null);
    await write(p, 'mind', '아 2차 가기 싫다'); assert((await lines(p)).length >= 3); await write(p, 'mind', '구름이 참 하얗다'); assert(await p.$('.near')); await clean(o);
  });
  await t('Claude 가 적은 그대로 바꿔 주고, 안 되면 표의 말로 보인다', async () => {
    const o = await open({ key: true }), p = o.page; await write(p, 'mind', '2차까지 끌려가면 내일 죽는다'); await p.waitForFunction(() => __maum.T.mind && !__maum.T.mind.st); assert.deepStrictEqual((await lines(p)).map(x => x.tag), ['짧게', '부드럽게', '분명하게']); assert.match(await text(p, '.tip'), /고맙다는 말/); await T(p, () => { __api.dead = true; }); await write(p, 'mind', '이제 진짜 집에 가고 싶다'); await p.waitForSelector('.fail'); assert((await lines(p)).length >= 3); await clean(o);
  });
  await t('힘든 마음을 적으면: 도움받을 곳을 먼저 보이고, 저장하지도 보내지도 않는다. Claude 가 멈춤이라 해도 같다', async () => {
    const o = await open({ key: true }), p = o.page; await write(p, 'mind', '그냥 죽고 싶다'); assert.match(await text(p, '#dialog'), /109는 밤낮없이/); assert.deepStrictEqual(await p.$$eval('#dialog .tels a', els => els.map(e => e.getAttribute('href'))), ['tel:109', 'tel:119']); assert.strictEqual(await T(p, () => __api.log.length), 0); assert(!JSON.stringify(await T(p, () => Object.assign({}, localStorage))).includes('죽고')); await p.click('#dialog .ln >> nth=0'); assert(await p.$('#big')); await p.click('#big'); await p.click('#dlgNo');
    await T(p, () => { __api.reply = () => '멈춤|-'; }); await write(p, 'mind', '이제 다 놓아 버리고만 싶은 밤이다'); await p.waitForFunction(() => /109는/.test((document.querySelector('#dialog') || {}).textContent || '')); await clean(o);
  });

  console.log('연습과 준비');
  await t('정해진 대로 연습: 인터넷도 키도 없이 여는 말부터 맺는 말까지 한 바퀴. 상대의 말만 소리로 난다', async () => {
    const o = await open(), p = o.page; await p.click('#btnMenu'); await p.click('#mPractice'); assert.match(await text(p, '#pNow'), /말을 걸어 보세요/); await p.click('#pSaid'); await p.waitForFunction(() => __maum.P.turns.length === 2 && !__maum.P.busy); assert.match(await text(p, '#pNow'), /이어서/); await p.click('#pSaid'); await p.waitForFunction(() => __maum.P.turns.length === 4 && !__maum.P.busy); assert.match(await text(p, '#pNow'), /맺어 보세요/);
    await T(p, () => window.__sr.push({ say: ['좋은 하루 보내세요'], gap: 60 })); await p.click('#pMic'); await p.waitForFunction(() => __maum.P.end, null, { timeout: 8000 }); assert.match(await text(p, '#pNow'), /한 바퀴를 마쳤어요/); await p.waitForFunction(() => __speech.length === 3); const sp = await T(p, () => __speech.map(x => x.text)), you = await T(p, () => __maum.P.turns.filter(x => x.who === 'you').map(x => x.t)); assert.deepStrictEqual(sp, you); assert.strictEqual(await T(p, () => __speech[0].voice), 'Google 한국의'); await p.click('#pAgain'); assert.strictEqual(await T(p, () => __maum.P.turns.length), 0); await clean(o);
  });
  await t('고른 말로 먼저 연습하기: 그 말로 시작한다. 소리를 끄면 다음에도 꺼져 있다', async () => {
    const o = await open(), p = o.page; await p.click('.ln >> nth=1'); const s = await text(p, '#bigsay'); await p.click('#btnTry'); assert.strictEqual(await text(p, '#pNow .bigsay'), s); await p.click('#pSound'); await p.click('#pSaid'); await p.waitForFunction(() => __maum.P.turns.length === 2); assert.strictEqual(await T(p, () => __speech.length), 0); assert.strictEqual((await store(p)).settings.psound, false); await p.click('#btnPageBack'); await p.waitForSelector('#talk'); await clean(o);
  });
  await t('자유롭게 연습: Claude 가 상대가 되고, 막히면 답 보기, 여섯 차례 뒤 저절로 마치고 돌아본다', async () => {
    const o = await open({ key: true }), p = o.page; await p.click('#btnMenu'); await p.click('#mPractice'); await p.click('[data-v=true]'); await p.click('#pSaid'); await p.waitForFunction(() => __maum.P.turns.length === 2 && !__maum.P.busy); await p.click('#pHint'); assert((await p.$$('#pNow .ln')).length >= 3); await p.click('#pNow .ln >> nth=0');
    for (let i = 2; i < 6; i++) { await p.waitForFunction(k => __maum.P.turns.length === k * 2 && !__maum.P.busy, i); await p.fill('#pText', '그렇군요 ' + i); await p.click('#pSend'); }
    await p.waitForFunction(() => __maum.P.end && Array.isArray(__maum.P.coach), null, { timeout: 8000 }); assert.deepStrictEqual(await texts(p, '.coach b'), ['잘한 점', '다음에는', '이렇게도']); const log = await T(p, () => __api.log.map(x => x.body.messages.map(m => m.role).join(''))); assert.strictEqual(log[0], 'user'); assert.strictEqual(log[5], 'userassistant'.repeat(5) + 'user'); await clean(o);
  });
  await t('연습하다가 나가면 소리도 물음도 멈춘다', async () => { const o = await open({ key: true }), p = o.page; await p.click('#btnMenu'); await p.click('#mPractice'); await p.click('[data-v=true]'); await T(p, () => { __api.first = 600; }); await p.click('#pSaid'); await p.click('#btnPageBack'); await p.waitForSelector('#talk'); await wait(900); assert.strictEqual(await T(p, () => __speech.length), 0); assert.strictEqual(await T(p, () => __maum.view), 'talk'); await clean(o); });
  await t('내 소개 준비: 적은 칸만으로 세 길이를 짓고, 다시 열어도 남아 있다', async () => { const o = await open({ url: BASE }), p = o.page; await p.click('#btnMenu'); await p.click('#mIntro'); await p.fill('#in-name', '김하늘'); await p.fill('#in-work', '도서관에서 책 고르는 일'); assert.match((await lines2(p))[0], /김하늘입니다. 도서관에서 책 고르는 일을 합니다/); await p.click('#introOut .ln >> nth=0'); assert.match(await text(p, '#big'), /김하늘/); await p.click('#big'); await p.reload(); await p.waitForSelector('#app *'); await T(p, () => __maum.go('intro')); assert.strictEqual(await p.inputValue('#in-name'), '김하늘'); await clean(o); });
  await t('이어 갈 이야기·근거 화면', async () => { const o = await open(), p = o.page; await T(p, () => __maum.go('notes')); await p.fill('#nWhat', '제주 여행'); await p.press('#nWhat', 'Enter'); assert.match(await text(p, '.group .ln'), /제주 여행은 어떻게/); await p.click('.group .iconbtn'); await p.click('#dlgYes'); assert(await p.$('.empty')); await T(p, () => __maum.go('facts')); assert.strictEqual((await p.$$('.fact a[href^="https://"][rel=noopener]')).length, C.FACTS.length); await clean(o); });

  console.log('설정·화면');
  await t('키 넣기: 모양이 틀린 것·맞지 않는 키는 넣지 않고, 맞으면 연결된다. 지우면 사라진다', async () => {
    const o = await open(), p = o.page; await T(p, () => __maum.go('settings', true, 'ai')); await p.fill('#aiKey', 'AIzaFAKE000000000000000000000000000000'); await p.click('#aiCheck'); assert.match(await text(p, '#aiStat'), /구글 키/); await T(p, () => { __api.fail = [{ status: 401, type: 'authentication_error' }]; }); await p.fill('#aiKey', KEY); await p.click('#aiCheck'); await p.waitForFunction(() => /올바르지/.test(document.querySelector('#aiStat').textContent)); assert.strictEqual(await T(p, () => localStorage.getItem('maum.key')), null);
    await p.fill('#aiKey', KEY); await p.click('#aiCheck'); await p.waitForSelector('#aiForget'); assert.match(await text(p, '#aiStat'), /연결됐어요/); assert.strictEqual(await p.inputValue('#aiKey'), '', '넣은 키를 화면에 되비치지 않는다'); assert.strictEqual(await T(p, () => JSON.parse(localStorage.getItem('maum.key')).key), KEY); await p.click('#aiForget'); assert.strictEqual(await T(p, () => localStorage.getItem('maum.key')), null); await clean(o);
  });
  await t('다른 통역 앱에 넣어 둔 키: 처음 화면에서 한 번 권하고, 가져오면 바로 쓴다. 그 앱의 것은 그대로 둔다', async () => {
    const ls = { 'talk.key': { key: KEY, err: '', away: 0 } }, o = await open({ ls }), p = o.page; assert.match(await text(p, '#offerKey'), /‘영어 통역’에 넣어 둔/); await p.click('#offerYes'); await p.waitForFunction(() => __maum.aiOn()); assert.strictEqual(await p.$('#offerKey'), null); assert.strictEqual(await T(p, () => localStorage.getItem('talk.key')), JSON.stringify(ls['talk.key'])); await clean(o);
    const o2 = await open({ url: BASE, ls }), q = o2.page; await q.click('#offerNo'); await q.reload(); await q.waitForSelector('#talk'); assert.strictEqual(await q.$('#offerKey'), null); await clean(o2);
  });
  await t('조용한 화면: 검은 바탕에 흐린 글자, 등불이 사라지고 화면이 꺼지지 않는다. 다시 열어도 그대로', async () => {
    const o = await open({ url: BASE, pre: () => { window.__lock = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__lock++; return { addEventListener() {}, release: async () => { window.__lock--; } }; } } }); } }), p = o.page; await p.click('#btnQuiet'); assert.strictEqual(await T(p, () => document.documentElement.dataset.theme), 'quiet'); assert.strictEqual(await T(p, () => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)'); assert(await p.isHidden('.lamp i')); assert.strictEqual(await T(p, () => window.__lock), 1); await p.reload(); await p.waitForSelector('#talk'); assert.strictEqual(await p.getAttribute('#btnQuiet', 'aria-pressed'), 'true'); await p.screenshot({ path: path.join(OUT, 'quiet.png') }); await p.click('#btnQuiet'); assert.strictEqual(await T(p, () => document.documentElement.dataset.theme), 'light'); await clean(o);
  });
  await t('설정: 말투·수·크기·밝기·떨림이 남고, 지우기는 한 번 더 묻는다. 모두 지우면 처음으로', async () => {
    const o = await open({ key: true, st: { notes: [{ id: 'a', who: '', what: '여행', at: 1 }], mine: [{ id: 'b', s: '안녕하세요', k: 'open', p: 'elev', w: 'next', at: 1 }] } }), p = o.page; await p.click('#btnMenu'); await p.click('#mSettings'); assert.strictEqual((await p.$$('.setrow')).length, 8); await p.click('[data-set=me]'); await p.click('[data-v=ni]'); await p.fill('#meText', '산책을 좋아한다'); await p.click('#btnPageBack'); await p.click('[data-set=look]'); await p.click('[data-v=xl]'); await p.click('[data-v=dark]'); assert.deepStrictEqual(await T(p, () => [document.documentElement.dataset.size, document.documentElement.dataset.theme]), ['xl', 'dark']); await p.click('#btnPageBack'); await p.click('[data-set=hear]'); await p.click('#optFlow'); const s = await store(p); assert.deepStrictEqual([s.settings.tone, s.settings.me, s.settings.size, s.settings.theme, s.settings.flow], ['ni', '산책을 좋아한다', 'xl', 'dark', true]);
    await p.click('#btnPageBack'); await p.click('[data-set=reset]'); await p.click('#rsMine'); await p.click('#dlgNo'); assert.strictEqual((await store(p)).mine.length, 1); await p.click('#rsMine'); await p.click('#dlgYes'); assert.strictEqual((await store(p)).mine.length, 0); assert.strictEqual((await store(p)).notes.length, 1); await p.click('#rsAll'); await p.click('#dlgYes'); const z = await store(p); assert.deepStrictEqual([z.notes.length, z.settings.size, z.settings.me], [0, 'm', '']); assert.strictEqual(await T(p, () => localStorage.getItem('maum.key')), null); await clean(o);
  });
  await t('모든 설정 칸과 곁의 화면에 깨진 글이 없고 가로로 넘치지 않는다(작은 화면, 아주 큰 글자)', async () => {
    const o = await open({ w: 340, h: 600, key: true, st: { settings: { size: 'xl' }, notes: [{ id: 'a', who: '아주 긴 이름을 가진 옆 팀의 동료', what: '작년부터 배우기 시작했다던 도자기 물레 수업', at: 1 }] } }), p = o.page;
    for (const [v, a] of [['settings'], ['settings', 'ai'], ['settings', 'hear'], ['settings', 'me'], ['settings', 'look'], ['settings', 'voice'], ['settings', 'where'], ['settings', 'phone'], ['settings', 'reset'], ['notes'], ['kept'], ['intro'], ['facts'], ['practice']]) { await T(p, ([v, a]) => __maum.go(v, true, a), [v, a]); const body = await T(p, () => document.body.innerText); assert(!/undefined|\bnull\b|NaN|\[object/.test(body), v + a); assert.deepStrictEqual(await noSide(p), { over: false, bad: [] }, v + '/' + a); }
    await clean(o);
  });
  await t('모든 자리·상대·등불에서 말이 화면 안에 들고 아래 단추가 가려지지 않는다', async () => {
    const o = await open({ w: 340, h: 600, st: { settings: { size: 'xl' } } }), p = o.page;
    for (const pl of C.PLACES) for (const w of pl.who) { await T(p, ([a, b]) => { __maum.setPlace(a); __maum.setWho(b); }, [pl.id, w.id]); for (const k of ['open', 'more', 'end']) { await p.click('#lamp-' + k); const r = await noSide(p); assert.deepStrictEqual(r, { over: false, bad: [] }, pl.id + '/' + w.id + '/' + k); const g = await T(p, () => { const d = document.querySelector('.dock').getBoundingClientRect(), m = document.querySelector('#room').getBoundingClientRect(); return [d.bottom <= innerHeight + 1, m.height]; }); assert(g[0] && g[1] > 120, `${pl.id}/${w.id} 말 자리가 좁다 ${g[1]}`); } }
    await clean(o);
  });
  await t('글자와 바탕의 대비가 4.5를 넘는다(밝게·어둡게·조용히)', async () => {
    for (const [dark, quiet] of [[false, false], [true, false], [false, true]]) {
      const o = await open({ dark, st: { quiet } }), p = o.page, check = (q, bg) => T(p, ([q, bg]) => { const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, hex = n => { const e = document.createElement('i'); e.style.color = `var(${n})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }; const el = document.querySelector(q); if (!el) return `${q} 없음`; const a = lum(getComputedStyle(el).color), b = lum(hex(bg)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); return r >= 4.5 ? '' : `${q} ${r.toFixed(2)}`; }, [q, bg]);
      const bad = []; for (const x of [['.hint', '--win3'], ['.place', '--win1'], ['.lamp span', '--win3'], ['.ln .sayt', '--bg'], ['.key.mind', '--me-soft'], ['.key.hear', '--you'], ['.key.said', '--surface'], ['.who .on', quiet ? '--rule' : '--wink']]) bad.push(await check(...x)); await choose(p, 'heard', '주말에 뭐 하세요?'); for (const x of [['.heard', '--win2'], ['.mean', '--win2'], ['.act', '--win3'], ['.ln small', '--bg']]) bad.push(await check(...x)); await p.click('.ln >> nth=0'); for (const x of [['.tip', '--bg'], ['.textbtn', '--bg']]) bad.push(await check(...x)); await T(p, () => __maum.go('settings')); bad.push(await check('.setrow small', '--surface')); assert.deepStrictEqual(bad.filter(Boolean), [], `dark ${dark} quiet ${quiet}`); await clean(o);
    }
  });
  await t('뒤로 가기와 자판: 화면을 하나씩 거슬러 오고, 숫자로 고르고 Esc 로 돌아간다', async () => {
    const o = await open(), p = o.page; await p.keyboard.press('2'); assert(await p.$('#bigsay')); await p.keyboard.press('Escape'); assert.strictEqual(await p.$('#bigsay'), null); await p.click('#btnMenu'); await p.keyboard.press('Escape'); assert(await p.isHidden('#dialog')); await p.click('#btnMenu'); await p.click('#mSettings'); await p.click('[data-set=look]'); await p.goBack(); await p.waitForSelector('.setlist'); await p.goBack(); await p.waitForSelector('#talk'); await T(p, () => window.__sr.push({ say: ['식사하셨어요'], gap: 40 })); await T(p, () => document.activeElement.blur()); await p.keyboard.press(' '); await p.waitForFunction(() => __maum.T.heard); await clean(o);
  });
  await t('저장할 수 없는 창(비공개 등)에서도 쓸 수 있고 알려 준다', async () => { const o = await open({ pre: () => { Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); }; } }), p = o.page; await p.click('.ln >> nth=0'); await p.click('#btnKeep'); assert.match(await text(p, '#toast'), /저장하지 못했어요|간직했어요/); await clean(o); });
  await t('망가진 저장 글이 있어도 열린다', async () => { for (const bad of ['"글자"', '[1,2]', '{"settings":5,"mine":[null,{"s":3}],"own":[{}],"notes":"x","at":{"p":"없는자리","w":7}}']) { const o = await open({ pre: `localStorage.setItem('test.seeded','1');localStorage.setItem('maum.v1', ${JSON.stringify(bad)});` }), p = o.page; assert.match(await text(p, '#placeName'), /엘리베이터/); assert((await lines(p)).length > 2); await clean(o); } });
  await t('컴퓨터 화면: 창과 방이 나란하고 창은 가운데에 뜬다', async () => { const o = await open({ w: 1280, h: 800 }), p = o.page; const g = await T(p, () => { const a = document.querySelector('.win').getBoundingClientRect(), b = document.querySelector('#room').getBoundingClientRect(); return [a.right <= b.left + 1, a.height > 780]; }); assert.deepStrictEqual(g, [true, true]); await p.screenshot({ path: path.join(OUT, 'desktop.png') }); await p.click('#btnMenu'); assert(await p.isVisible('#mSettings')); await clean(o); });

  console.log('웹 판·설치');
  await t('웹 판: 글꼴·아이콘·설명서·서비스 워커가 있고, 정해 둔 곳이 아니면 나가지 못한다', async () => {
    const o = await open({ url: BASE }), p = o.page; await T(p, () => document.fonts.load('540 21px "Maum Say"')); assert(await T(p, () => [...document.fonts].some(f => /Maum Say/.test(f.family) && f.status === 'loaded'))); const m = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.json'), 'utf8')); assert.deepStrictEqual([m.name, m.id, m.start_url, m.display], ['마음 통역', '/apps/maum/', './', 'standalone']); for (const i of m.icons) assert(fs.existsSync(path.join(WEB, i.src))); const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8'); assert(sw.includes(`maum-v${VER}`)); for (const f of [.../SHELL = \[(.*?)\]/.exec(sw)[1].matchAll(/'\.\/([^']+)'/g)].map(x => x[1])) assert(fs.existsSync(path.join(WEB, f)), f);
    const r = await T(p, async () => { const out = []; for (const u of ['https://example.com/x', 'https://api.openai.com/']) try { await fetch(u); out.push('나감'); } catch (e) { out.push('막힘'); } await new Promise(r => setTimeout(() => { try { (0, eval)('1'); out.push('eval'); } catch (e) { out.push('막힘'); } r(); }, 0)); return out; }); assert.deepStrictEqual(r, ['막힘', '막힘', '막힘']); assert.deepStrictEqual(o.out, []); o.errors.length = 0; await clean(o);
  });
  await t('설치: 크롬은 단추 하나로, 카드를 닫으면 다시 권하지 않는다', async () => {
    const o = await open({ url: BASE, ua: UA.android }), p = o.page; await offer(p); assert(await p.$('#a2hsCard')); await p.click('#btnA2hs'); await p.waitForFunction(() => window.__prompted === 1); assert.match(await text(p, '#instMsg'), /잠시 뒤|설치했어요/); await clean(o);
    const o2 = await open({ url: BASE, ua: UA.android }), q = o2.page; await q.click('#btnA2hsX'); assert.strictEqual(await q.$('#a2hsCard'), null); await q.reload(); await q.waitForSelector('#talk'); assert.strictEqual(await q.$('#a2hsCard'), null); await q.click('#btnMenu'); assert(await q.$('#mInstall')); await clean(o2);
  });
  await t('설치: ?add=home 이면 바로 뜬다. 아이폰은 순서, 카카오톡은 옮겨 가기, 컴퓨터는 QR', async () => {
    let o = await open({ url: BASE + '?add=home', ua: UA.iphone }), p = o.page; await p.waitForSelector('#dialog .a2g-steps'); assert.match(await text(p, '#dialog'), /홈 화면에 추가/); assert(!(await T(p, () => location.href)).includes('add=home')); await clean(o);
    o = await open({ url: BASE, ua: UA.kakao, pre: () => { window.addEventListener('click', () => {}, true); } }); p = o.page; await p.click('#btnMenu'); await p.click('#mInstall'); assert.match(await T(p, () => window.__lastExternal), /^kakaotalk:\/\/web\/openExternal\?url=/); await clean(o);
    o = await open({ url: BASE, w: 1100, h: 800 }); p = o.page; await p.click('#btnMenu'); await p.click('#mInstall'); await p.waitForSelector('.qr svg'); await p.locator('.qr').screenshot({ path: path.join(OUT, 'qr.png') }); const r = require('child_process').spawnSync('python3', ['-c', 'import sys,cv2;i=cv2.imread(sys.argv[1]);i=cv2.resize(i,None,fx=3,fy=3,interpolation=cv2.INTER_NEAREST);print(cv2.QRCodeDetector().detectAndDecode(i)[0])', path.join(OUT, 'qr.png')], { encoding: 'utf8' }); if (r.status === 0) assert.strictEqual(r.stdout.trim(), BASE + '?add=home'); else console.log('       (cv2 가 없어 QR 은 읽어 보지 못함)'); await clean(o);
  });

  await browser.close();
  console.log(fails ? `\n${count} 가운데 ${fails} 실패` : `\n${count}개 모두 통과`);
  process.exit(fails ? 1 : 0);
})();
const lines2 = p => p.$$eval('#introOut .sayt', els => els.map(e => e.textContent));
