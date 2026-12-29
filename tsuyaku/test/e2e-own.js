// 앱 인식기·앱 번역기 시험(웹 판): node test/e2e-own.js [고를 글자]   먼저 node build.js. FAST=1 이면 1부만
//  1부 흉내 일꾼(own-mocks.js): 언제 무슨 글이 오는지 시험이 정해, 까다로운 때를 본다 — 듣기를 끊고 답하기, 도중에 고장, 받는 중에 옮겨 가기, 인터넷 끊김, 키가 있을 때와 없을 때
//  2부 진짜 모형·진짜 소리: 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(nihongo-kit, 약 310MB)에 두고 이 컴퓨터의 작은 서버로 나눠 준다(kit-server.js). 마이크는 크롬의 가짜 마이크에 소리 파일을 넣는다. ffmpeg 필요
//    소리: nihongo/src/asr/news.mp3(지어낸 뉴스 여덟 문장) · test/sale.mp3(지어낸 경매장 말, tools/say.py 와 같은 Open JTalk 목소리)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), { FAKE_EAR, FAKE_MT, OWN_PAGE, SPY } = require('./own-mocks'), S = require('./kit-server');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'), KEY = 'sk-ant-test-0000000000000000000000';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] || '';
let fails = 0, count = 0;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; const t0 = Date.now(); try { await fn(); console.log('  ok  ', name + (process.env.TIME ? ` (${((Date.now() - t0) / 1000).toFixed(1)}초)` : '')); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 8).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), text = (p, q) => p.$eval(q, e => e.textContent).catch(() => '');
let browser, srv;
// key Claude 키(기본 있음), fake 흉내 일꾼(false 면 진짜), ear·ko 흉내의 꼴, ctx 이어 쓸 창
async function open(o = {}) {
  const seed = { 'tsuyaku.v1': { settings: Object.assign({ auto: false, listen: 'flow', kit: 'no' }, o.set), sit: o.sit || 'daily', note: o.note || '', ...(o.store || {}) } };
  if (o.key !== false) seed['tsuyaku.key'] = { key: KEY, err: '' };
  const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, isMobile: !!o.ua, hasTouch: !!o.ua, permissions: ['microphone'] });
  if (!o.ctx) {
    await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(o.sr === false ? NO_SR : SR_MOCK); await ctx.addInitScript(API_MOCK); await ctx.addInitScript(SPY);
    await ctx.addInitScript(x => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); for (const k in x) localStorage.setItem(k, JSON.stringify(x[k])); }, seed);
    if (o.pre) await ctx.addInitScript(o.pre);
    await ctx.route('https://**', r => { (o.out || []).push(r.request().url()); return r.abort(); });      // 바깥으로 나가는 것은 모두 적어 두고 막는다
  }
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(srv.base + '/apps/tsuyaku/'); await page.waitForSelector('#talk'); await page.waitForFunction(() => window.__tsuyaku.KIT.ear.st);
  await page.evaluate(S.HOOK, srv.base); await page.evaluate(OWN_PAGE);
  await page.evaluate(() => Object.assign(window.__tsuyaku.PACE, { beat: 330, haste: 130, rest: 60, own: 40 }));      // 시험의 말은 빠르다 → 묻는 박자도 그만큼
  if (o.fake !== false) await fake(page, o.ear, o.ko);
  return { ctx, page, errors };
}
async function fake(p, ear, ko) {
  await p.evaluate(([e, k]) => { const { KIT, KIT_SRC } = window.__tsuyaku; KIT_SRC.ear = e; KIT_SRC.mt = k; for (const K of [KIT.ear, KIT.ko]) { K.files = []; K.st = ''; } }, [FAKE_EAR(ear), FAKE_MT(ko)]);
  await p.evaluate(() => window.__tsuyaku.kitCheck());
}
const T = (p, f, a) => p.evaluate(f, a), items = p => T(p, () => window.__tsuyaku.cur().items.map(x => [x.who, x.ja, x.ko]));
const count_ = (p, n) => p.waitForFunction(n => window.__tsuyaku.cur().items.length === n, n);
const heard = async p => { await p.waitForFunction(() => window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__tsuyaku.KIT.ear.st === 'ok'); };      // 소리가 일꾼에게 닿고 있는지
const listen = async p => { await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await T(p, () => { window.__tsuyaku.T.onAt = 0; }); await heard(p); };      // onAt: 시험의 말은 사람보다 빨라, 0.35초 안의 두 번째 누름(잇달아 눌린 것)으로 보이지 않게
const say = (p, s, end = true, ms = 40) => T(p, ([s, ms, end]) => window.__own.say(s, ms, end), [s, ms, end]), done = p => p.waitForFunction(() => window.__tsuyaku.T.st === '' && !window.__tsuyaku.T.busy);
const setting = async (p, id) => { await p.click('#btnMenu'); await p.click('#btnSet'); await p.click(`[data-set=${id}]`); };
const clean = o => { assert.deepStrictEqual(o.errors, []); return o.ctx.close(); };
const asked = p => T(p, () => window.__api.log.map(x => x.body.messages[0].content.split('PIECES TO TRANSLATE NOW:\n')[1]).filter(Boolean));

(async () => {
  const wavOf = (name, src, af) => { const f = path.join(os.tmpdir(), `tsuyaku-${name}.wav`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ar', '48000', '-ac', '1', '-af', af, f]); return f; };
  const launch = wav => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(wav ? [`--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] });
  srv = await S.serve();
  browser = await launch();
  console.log('1부. 흉내 일꾼');
  await t('Claude 키가 있을 때: 앱 인식기가 적고 Claude 가 옮긴다. 앱 번역기는 켜지 않고, 말하는 중인 글의 초벌도 Claude 에게 묻는다', async () => {
    const o = await open(), p = o.page;
    await listen(p); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '브라우저 인식기를 켜지 않는다'); assert(await p.$('#btnHear.on.lvl'));
    await say(p, '先週の 土曜日に 坂路で 三本', false, 250); assert.match(await text(p, '#bLive'), /先週の土曜日に坂路で3本/); await p.waitForFunction(() => /^뜻 先週の/.test((document.querySelector('#bLiveKo') || {}).textContent || ''));
    await say(p, '先週の 土曜日に 坂路で 三本 乗りました'); await say(p, 'この 馬の 値段は 三千二百万円ぐらい だと 思います'); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 2 && window.__tsuyaku.cur().items.every(x => /^뜻/.test(x.ko)));
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['先週の土曜日に坂路で3本乗りました。', 'この馬の値段は3200万円ぐらいだと思います。']); assert.deepStrictEqual(await p.$$eval('#lines .num', els => els.map(e => e.textContent)), ['3', '3,200만 엔']);
    const a = await asked(p); assert(a.some(x => /…$/.test(x)) && a.every(x => x.split('\n').slice(0, -1).every(y => !/…$/.test(y))), JSON.stringify(a)); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.KIT.ko.st, !!window.__tsuyaku.KIT.ko.w, window.__workers]), ['have', false, 1], '일꾼은 인식기 하나뿐');
    await p.click('#btnHear'); await done(p); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4); assert.strictEqual(await p.locator('.via, #lineFoot .why').count(), 0); await clean(o);
  });

  await t('키 없이: 앱 번역기가 초벌부터 마무리까지 하고 바깥으로 아무것도 보내지 않으며, 기계 번역이라고 알린다. 흔한 말은 정해 둔 우리말로', async () => {
    const out = [], o = await open({ key: false, out }), p = o.page; await p.waitForFunction(() => /지금은 앱 번역기로 옮겨요.*기계 번역이라 틀릴 수 있어요/.test((document.querySelector('#setup') || {}).textContent || '')); assert.strictEqual(await p.locator('#btnMt').count(), 0);
    await listen(p); await say(p, '大きな 荷車が 今日は 少し 遅れて いて', false, 120); await p.waitForFunction(() => /^앱뜻 大きな荷車が/.test((document.querySelector('#bLiveKo') || {}).textContent || '')); await say(p, '大きな 荷車が 今日は 少し 遅れて います'); await say(p, '少々 お待ちください'); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 2 && window.__tsuyaku.cur().items.every(x => x.ko));
    const s = await T(p, () => window.__tsuyaku.cur().items.map(x => [x.ko, x.src])); assert.match(s[0][0], /^앱뜻 大きな荷車が今日は少し遅れています 입니다/); assert.strictEqual(s[0][1], 'own'); assert.strictEqual(s[1][1], 'set'); assert.match(s[1][0], /기다려 주세요/); assert.match(await text(p, '#lineFoot'), /기계 번역이라 틀릴 수 있어요/);
    await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3, '기본 답 보기'); assert.deepStrictEqual([await T(p, () => window.__api.log.length), out.length], [0, 0], out.join());
    // 써 넣은 말도 앱 번역기로
    await T(p, () => window.__tsuyaku.partnerSaid('馬小屋は今日は閉まっています')); await p.waitForFunction(() => /^앱뜻 馬小屋は/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.match(await text(p, '#bVia'), /기계 번역이라 틀릴 수 있어요/);
    // 땅 이름: 번역기에는 그것이 아는 이름을 주고, 나온 말에 이름이 없으면 제 이름을 끝에 붙인다
    await T(p, () => window.__tsuyaku.partnerSaid('新大阪の馬小屋は今日は閉まっています')); await p.waitForFunction(() => /^앱뜻 東京の馬小屋は.*\(신오사카\)/.test((document.querySelector('#bKo') || {}).textContent || ''));
    // 깨진 글자가 섞여 와도 화면에는 나오지 않는다
    await T(p, () => window.__tsuyaku.partnerSaid('この文は文字が化けています')); await p.waitForFunction(() => /化けて/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.match(await text(p, '#bKo'), /^깨진 글자 この文は/); await clean(o);
    // 간이 번역을 켜 두었던 사람도: 앱 번역기가 준비되면 첫 화면의 알림이 그에 맞게 바뀐다
    const q = await open({ key: false, set: { mt: true } }); await q.page.waitForFunction(() => /지금은 앱 번역기로 옮겨요/.test((document.querySelector('#setup') || {}).textContent || '')); await clean(q);
  });

  await t('키 없이: 초벌은 제 번역이 올 때까지 그 줄에 흐리게 남았다가 바뀐다. 보이던 우리말이 사라지지 않는다', async () => {
    const o = await open({ key: false, ko: { ms: 350 } }), p = o.page; await T(p, () => window.__tsuyaku.kitLoad('ko')); await listen(p); await T(p, () => { window.__seq = []; setInterval(() => { const e = document.querySelector('#lines .ln .ko'); if (!e) return; const s = !e.textContent || e.querySelector('.dots,.none') ? '-' : e.classList.contains('soft') ? 's' : 'F'; if (window.__seq[window.__seq.length - 1] !== s) window.__seq.push(s); }, 10); });
    await say(p, '今夜は 牧場の 小さな 小屋に 泊まる ことが できますよ', true, 160); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 1 && window.__tsuyaku.cur().items[0].ko); await p.waitForFunction(() => window.__seq[window.__seq.length - 1] === 'F'); assert.match((await T(p, () => window.__seq)).join(''), /^-?sF$/); await clean(o);
  });

  await t('단추를 눌러 끝내면: 아직 적지 못한 마지막 소리까지 적은 뒤에 답 보기를 만든다', async () => {
    const o = await open({ ear: { tail: '歩く ところを 見ますか', late: 500 } }), p = o.page;
    await listen(p); await say(p, 'ちょうど いい 若い 馬が 一頭 います'); await p.click('#btnHear'); await p.waitForFunction(() => /마치는 중/.test(document.querySelector('#btnHear').textContent)); await done(p);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['ちょうどいい若い馬が1頭います。', '歩くところを見ますか？']); assert(await p.locator('#opts .opt[data-i]').count() === 4); await clean(o);
  });

  await t('듣다가 한마디 단추를 누르면: 바로 말하고, 마저 적은 끝말은 내 말 앞의 제자리에 들어가 번역된다', async () => {
    const o = await open({ ear: { tail: 'それで いかがですか', late: 700 }, set: { auto: true } }), p = o.page; await T(p, () => { window.__speechMs = 300; });
    await listen(p); await say(p, 'あと 二週間ぐらい 待ちたいと 思って います'); await count_(p, 1);
    await p.click('#chips button:has-text("감사합니다")'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual((await items(p)).filter(x => x[0] === 'you').length, 1, '끝말을 기다리지 않고 말한다');
    await p.waitForFunction(() => window.__tsuyaku.cur().items.filter(x => x.who === 'you').length === 2); assert.deepStrictEqual((await items(p)).map(x => [x[0], x[1]]), [['you', 'あと2週間ぐらい待ちたいと思っています。'], ['you', 'それでいかがですか？'], ['me', 'ありがとうございます。']]); await p.waitForFunction(() => window.__tsuyaku.cur().items.filter(x => x.who === 'you').every(x => x.ko));
    // 말한 뒤 저절로 다시 들을 때도 앞의 끝말이 새 말과 섞이지 않는다
    await p.waitForFunction(() => window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.open); await heard(p); await say(p, 'では また 後で 会いましょう'); await count_(p, 4); assert.strictEqual((await items(p))[3][1], 'ではまた後で会いましょう。'); await clean(o);
  });
  await t('듣기를 끊은 때 아직 한 문장도 없었어도: 끝말이 내 말 앞에 들어가고, 그것이 답할 말이 된다', async () => {
    const o = await open({ ear: { tail: 'ご予約は されていますか', late: 500 } }), p = o.page;
    await listen(p); await p.click('#starters .opt[data-i="0"] .say'); await count_(p, 2); assert.deepStrictEqual((await items(p)).map(x => [x[0], x[1]]), [['you', 'ご予約はされていますか？'], ['me', 'すみません、ちょっと聞いてもいいですか。']]);
    assert.strictEqual(await T(p, () => window.__tsuyaku.T.item.ja), 'ご予約はされていますか？'); assert.match(await T(p, () => window.__tsuyaku.T.item.ko), /예약/); assert(await p.locator('#board .ja').count() && await p.locator('.mine').count()); await clean(o);
  });
  await t('듣다가 새 대화를 열거나 글로 쓰기를 눌러도: 끝말은 그 대화에 남고, 쓰던 자리를 빼앗지 않는다', async () => {
    const o = await open({ ear: { tail: '牧場に います', late: 400 } }), p = o.page, ja = async () => (await items(p)).map(x => x[1]);
    await listen(p); await say(p, 'この 馬は とても おとなしいです'); await p.click('#btnType'); await p.fill('#mkText', '쓰는 중'); await wait(700); assert.strictEqual(await p.evaluate(() => document.activeElement.id + document.activeElement.value), 'mkText쓰는 중'); assert.deepStrictEqual(await ja(), ['この馬はとてもおとなしいです。', '牧場にいます。']);
    await p.click('#btnMkClose'); await listen(p); await say(p, 'あの 馬は 妹です'); await p.click('#btnNew'); await wait(800); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.cur().items.length, window.__tsuyaku.store.past[0].items.map(x => x.ja)]), [0, ['この馬はとてもおとなしいです。', '牧場にいます。', 'あの馬は妹です。', '牧場にいます。']]);
    // 지운 대화는 뒤늦게 적힌 말이 되살리지 않는다
    await listen(p); await say(p, 'もうすぐ 出発します'); await T(p, () => { window.__tsuyaku.KIT.ear.w.postMessage({ cfg: { late: 2500 } }); window.__tsuyaku.go('settings', true, 'log'); }); await p.click('#wipeBtn'); await p.click('#cfYes'); await wait(2800); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.store.past.length, window.__tsuyaku.cur().items.length]), [0, 0]); await clean(o);
  });
  await t('인식기가 켜지지 않으면 그 자리에서 브라우저 인식기로 듣고, 알린다', async () => {
    const o = await open({ ear: { fail: true } }), p = o.page; await T(p, () => { window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__tsuyaku.T.open); assert.match(await text(p, '#toast'), /브라우저 인식기로 들어요/); await T(p, () => window.__voice.say('今朝は 少し 靄が 出ていました')); await count_(p, 1);
    assert.match(await text(p, '#kitBar'), /앱 인식기를 받지 못했어요.*다시 받기/); await p.click('#btnHear'); await done(p); await clean(o);
  });

  await t('듣는 도중에 인식기가 죽으면: 적은 글은 남기고 브라우저 인식기로 이어 듣는다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__voice.on = true; }); await listen(p); await say(p, 'この 馬は せりから 来ました'); await say(p, '私たちは この 馬が 好き', false);
    await T(p, () => window.__tsuyaku.KIT.ear.w.postMessage({ die: 1 })); await p.waitForFunction(() => window.__srLog.length === 1); await wait(80); await T(p, () => window.__voice.say('とても いい 馬です')); await count_(p, 3);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['この馬はせりから来ました。', '私たちはこの馬が好き。', 'とてもいい馬です。']); assert.strictEqual(await T(p, () => new Set(window.__tsuyaku.cur().items.map(x => x.t)).size), 1, '한 묶음으로'); await clean(o);
  });

  await t('켜는 동안: 말을 이미 담고 있다고 알리고, 켜지면 보통 때의 글로 바뀐다', async () => {
    const o = await open({ ear: { boot: 900 } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await p.waitForFunction(() => /인식기를 켜는 중. 말은 이미 담고 있어요/.test(document.querySelector('#btnHear').textContent)); await p.waitForFunction(() => /누르면 답 보기$/.test(document.querySelector('#btnHear').textContent)); await clean(o);
  });

  await t('받는 동안은 브라우저 인식기로 듣다가, 다 되면 말이 쉴 때 앱 인식기로 옮긴다. 말이 빠지거나 겹치지 않는다', async () => {
    const o = await open({ pre: () => { const d = navigator.mediaDevices, g = d.getUserMedia.bind(d); window.__gum = []; d.getUserMedia = c => { window.__gum.push(window.__srLive); return g(c); }; } }), p = o.page; await T(p, () => { window.__tsuyaku.KIT.ear.st = 'need'; window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__tsuyaku.T.open); await T(p, () => window.__voice.say('馬を 三頭 用意して あります', 90)); await T(p, () => { window.__tsuyaku.KIT.ear.st = 'have'; window.__tsuyaku.kitLoad('ear'); });
    await p.waitForFunction(() => window.__own.gen() && window.__tsuyaku.T.mic.own); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 꺼졌다'); await heard(p); assert.deepStrictEqual(await T(p, () => window.__gum), [0], '브라우저 인식기가 마이크를 놓은 뒤에 잡는다'); await say(p, '今は 馬小屋に います'); await count_(p, 2);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['馬を3頭用意してあります。', '今は馬小屋にいます。']); assert.deepStrictEqual(await T(p, () => window.__voice.lost), []); await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count()); await clean(o);
  });

  await t('한마디씩: 말이 멈추면 저절로 끝내고 한 번에 번역한다. 말이 이어지면 기다린다', async () => {
    const o = await open({ set: { listen: 'turn' } }), p = o.page; await listen(p); await p.waitForFunction(() => /누르면 바로 번역해요/.test(document.querySelector('#btnHear').textContent)); await say(p, '今日は どの辺りを 回る 予定ですか'); await p.waitForFunction(() => window.__tsuyaku.T.item && window.__tsuyaku.T.opts.length === 4 && !window.__tsuyaku.T.busy); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual(await T(p, () => window.__srLog.length), 0);
    await listen(p); await say(p, 'お待たせしました'); await wait(500); await say(p, 'これは お客様の かばんですか', true, 60); await p.waitForFunction(() => window.__tsuyaku.T.st === '' && /かばん/.test(window.__tsuyaku.T.item.ja)); assert.strictEqual(await T(p, () => window.__tsuyaku.T.item.ja), 'お待たせしました。これはお客様のかばんですか？'); await clean(o);
  });

  await t('우리말로 말하기는 브라우저 인식기로. 앱 인식기가 마이크를 놓은 뒤에 켠다', async () => {
    const o = await open(), p = o.page; await listen(p); await say(p, '明日 もう 一度 来られますか'); await count_(p, 1); await T(p, () => { window.__sr.push({ say: ['내일은 안 돼요'] }); window.__at = Date.now(); }); await p.click('#btnKo');
    await p.waitForFunction(() => window.__srLog.length === 1); const g = await T(p, () => [window.__srLog[0].lang, window.__srLog[0].at - window.__at]); assert.strictEqual(g[0], 'ko-KR'); assert(g[1] >= 180, `마이크를 놓고 ${g[1]}ms 뒤`); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3); await clean(o);
  });

  // ── 마이크를 나눠 쓰기: 안드로이드는 크롬이 마이크를 쥐고 있으면(뒤에 열어 둔 다른 통역 앱이라도) 브라우저 인식기에 소리를 주지 않는다(크로미움 SpeechRecognitionImpl.java). 그 규칙을 흉내 낸다
  // __micHeld() 이 브라우저의 창들이 쥐고 있는 마이크 수, __deaf 그 때문에 브라우저 인식기가 듣지 못한 횟수, __gumMs 마이크가 열리는 데 걸리는 ms, __freed 마이크를 놓은 때
  const DROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
  const droid = () => {
    const d = navigator.mediaDevices, g = d.getUserMedia.bind(d), me = 'mic.' + Math.random().toString(36).slice(2), live = new Set(), tell = () => { if (live.size) localStorage.setItem(me, live.size); else { localStorage.removeItem(me); window.__freed = Date.now(); } };
    window.__micHeld = () => Object.keys(localStorage).filter(k => k.startsWith('mic.')).length; window.__deaf = 0; window.__srQuiet = 60;
    d.getUserMedia = async c => { if (window.__gumMs) await new Promise(r => setTimeout(r, window.__gumMs)); const s = await g(c); for (const t of s.getTracks()) { live.add(t); const stop = t.stop.bind(t); t.stop = () => { stop(); live.delete(t); tell(); }; } tell(); return s; };
    const P = window.SpeechRecognition.prototype, s0 = P.start; P.start = function () { if (window.__micHeld()) { window.__deaf++; window.__sr[0] = { say: [] }; } return s0.call(this); };
  };
  const hide = (p, on) => T(p, on => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  const speakKo = async (p, s = '화장실이 어디예요') => { await T(p, s => window.__sr.push({ say: [s] }), s); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); };
  const toastIs = (p, rx, ms = 15000) => p.waitForFunction(rx => new RegExp(rx).test((document.querySelector('#toast') || {}).textContent || ''), rx, { timeout: ms });
  await t('뒤에 열어 둔 통역 앱: 휴대폰에서 화면을 벗어나면 마이크를 놓아 다른 앱이 우리말을 들을 수 있고, 돌아오면 다시 듣는다. 컴퓨터는 그대로 듣는다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page;
    await listen(p); await say(p, 'お名前を 教えて ください'); await count_(p, 1); assert.strictEqual(await T(p, () => window.__micHeld()), 1); await say(p, '明日は 雨が 降ります', false); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0, null, { timeout: 1500 }); await count_(p, 2);      // 말하던 것도 문장으로 남는다
    const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '다른 앱의 브라우저 인식기가 우리말을 듣는다'); assert.deepStrictEqual(q.errors, []); await q.page.close(); assert.strictEqual(await T(p, () => !!window.__tsuyaku.T.flow), true, '뒤의 앱은 듣기를 잃지 않는다'); assert.doesNotMatch(await text(p, '#toast'), /다른 통역 앱/);
    // 서로 알리는 길이 없는 앱(이 고침이 없는 판, 다른 브라우저)이 켜도 마이크는 이미 놓여 있다
    const z = await open({ ctx: o.ctx, pre: () => { window.BroadcastChannel = undefined; } }); await speakKo(z.page); assert.strictEqual(await T(z.page, () => window.__deaf), 0); await z.page.close();
    await hide(p, false); await p.waitForFunction(() => window.__micHeld() === 1 && window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.open && !window.__tsuyaku.T.flow.lag); await heard(p); await say(p, '駅は あちら です'); await count_(p, 3); assert.strictEqual(await T(p, () => new Set(window.__tsuyaku.cur().items.map(x => x.t)).size), 1, '한 묶음으로 이어진다'); await p.click('#btnHear'); await done(p); await p.waitForFunction(() => window.__micHeld() === 0);
    // 벗어나 있는 동안 오래 지났으면 켜지 않는다
    await listen(p); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0); await T(p, () => { const n = Date.now; Date.now = () => n() + 700000; }); await hide(p, false); await p.waitForFunction(() => window.__tsuyaku.T.st === ''); assert.strictEqual(await T(p, () => window.__micHeld()), 0); await clean(o);
    const c = await open({ pre: droid }); await listen(c.page); await hide(c.page, true); await wait(400); assert.strictEqual(await T(c.page, () => window.__micHeld()), 1, '컴퓨터는 다른 탭을 봐도 듣는다'); await clean(c);
  });
  await t('화면을 나눠 두 통역 앱이 함께 보일 때: 나중에 듣기 시작한 앱이 마이크를 쓰고, 앞의 앱은 놓고 알린다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await listen(p); await say(p, 'お名前を 教えて ください'); await count_(p, 1); const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '앞의 앱이 놓은 뒤에 켠다'); assert.match(await text(p, '#toast'), /다른 통역 앱이 마이크를 써서/); assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.T.st, !!window.__tsuyaku.T.flow, window.__micHeld()]), ['', false, 0]); await count_(p, 1); await clean(o);
  });
  await t('상대 말 듣기를 막 누르고 곧바로 ‘우리말로 말하기’를 눌러도: 뒤늦게 열린 마이크까지 놓은 다음에 브라우저 인식기를 켠다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await T(p, () => { window.__gumMs = 600; }); await p.click('#btnHear'); await wait(120); await speakKo(p); const g = await T(p, () => [window.__deaf, window.__srLog.length, window.__srLog[0].at - window.__freed]); assert.deepStrictEqual(g.slice(0, 2), [0, 1]); assert(g[2] >= 200, `마이크를 놓고 ${g[2]}ms 뒤`); await clean(o);
  });
  await t('다른 앱이 마이크를 쥐고 있어 브라우저 인식기가 한 소리도 듣지 못하면 까닭을 알린다. 놓이면 다시 듣는다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await T(p, () => { localStorage.setItem('mic.other', '1'); }); await p.click('#btnKo'); await toastIs(p, '말소리가 전혀 들어오지 않았어요.*다른 통역 앱'); assert(await T(p, () => window.__deaf) >= 1); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), ''); await T(p, () => { localStorage.removeItem('mic.other'); window.__sr.length = 0; }); await speakKo(p); await clean(o);
  });
  await t('인식기가 아직 바쁘면(앞 듣기를 막 끝냄) 잠깐 뒤 다시 켜고, 스스로 그만두면 까닭을 알린다', async () => {
    const o = await open({ ua: DROID }), p = o.page; await T(p, () => window.__sr.push({ say: [], error: 'audio-capture' }, { say: ['화장실이 어디예요'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); assert.strictEqual(await T(p, () => window.__srLog.length), 2); await p.click('#btnMkClose');
    await T(p, () => window.__sr.push(...Array.from({ length: 5 }, () => ({ say: [], error: 'aborted' })))); await p.click('#btnKo'); await toastIs(p, '마이크를 다른 곳에서 쓰고 있어요'); await clean(o);
  });

  await t('자동 말하기: 앱 인식기로 듣다가 우리말로 말하면 바로 일본어로 말하고, 다시 앱 인식기로 이어 듣는다', async () => {
    const o = await open({ set: { auto: true, koAuto: true } }), p = o.page; await listen(p); await say(p, '明日 もう一度 来られますか'); await count_(p, 1); const n = await T(p, () => window.__own.gen()); await T(p, () => window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'], gap: 80 })); await p.click('#btnKo');
    await p.waitForFunction(() => window.__speech.length === 1 && window.__tsuyaku.T.st === 'hear' && window.__tsuyaku.T.open); assert.deepStrictEqual(await T(p, () => window.__speech.map(x => x.text)), ['明日は都合が悪いです。']); await p.waitForFunction(g => window.__own.gen() !== g, n); assert.strictEqual(await T(p, () => window.__srLog.length), 1); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 놓았다');
    await heard(p); await say(p, '金曜日は どうですか'); await count_(p, 3); assert.deepStrictEqual((await items(p)).map(x => x[0]), ['you', 'me', 'you']); assert.strictEqual(await T(p, () => window.__speech.length), 1); await clean(o);
  });
  await t('자동 말하기(키 없음): 앱 번역기를 받아 두었어도 내 말은 적어 둔 문장일 때만 저절로 말한다. 바깥으로 보내지 않는다', async () => {
    const out = [], o = await open({ key: false, out, set: { koAuto: true } }), p = o.page; await listen(p); await say(p, '少々 お待ちください'); await count_(p, 1); await T(p, () => window.__sr.push({ say: ['네 알겠습니다', '네 알겠습니다 감사합니다'], gap: 80 })); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1 && window.__tsuyaku.T.st === ''); assert.match(await T(p, () => window.__speech[0].text), /わかりました。ありがとうございます。$/);
    await T(p, () => window.__sr.push({ say: ['어제 산 우산을 버스에 두고 내린 것 같아요'] })); await p.click('#btnKo'); await p.waitForSelector('.notice'); await wait(300); assert.strictEqual(await T(p, () => window.__speech.length), 1); assert.match(await text(p, '.notice'), /Claude 키를 넣거나/); assert.deepStrictEqual([await T(p, () => window.__api.log.length), out.length], [0, 0], out.join()); await clean(o);
  });
  await t('인터넷이 끊겨 Claude 에 닿지 않아도: 받아 둔 앱 번역기가 있으면 그것으로 마무리하고 기계 번역이라고 알린다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.dead = true; }); await listen(p); await say(p, '荷車が もう 着いて います'); await say(p, '今すぐ 荷車を 乗せる ことが できます'); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 2 && window.__tsuyaku.cur().items.every(x => /^앱뜻/.test(x.ko)), null, { timeout: 15000 }); assert.strictEqual(await p.locator('#btnLines').count(), 0); assert.match(await text(p, '#lineFoot'), /기계 번역이라/); await clean(o);
  });

  await t('키 없이: 앱 번역기가 멎으면 다시 켜고, 세 번째면 그만 쓴다. 듣기는 그대로다', async () => {
    const o = await open({ key: false, ko: { die: 1 } }), p = o.page; await listen(p); for (const s of ['この 馬は もう 準備が できました', '牝馬も 準備が できて います', '私たちも みんな 準備が できました', 'さあ 一緒に 行って みましょう', '私の 後に ついて きて みて']) { await say(p, s); await wait(150); } await p.waitForFunction(() => window.__tsuyaku.KIT.ko.st === 'bad', null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__tsuyaku.KOWN.bad), 3); await count_(p, 5); assert.strictEqual(await T(p, () => window.__tsuyaku.KIT.ear.st), 'ok', '듣기는 그대로'); await clean(o);
  });

  await t('밀리거나 소리가 없으면 알린다: ○초 늦게 적는 중, 소리가 거의 들리지 않아요. 따라가지 못하는 기기는 다음부터 브라우저 인식기로', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open && window.__tsuyaku.KIT.ear.st === 'ok'); await T(p, () => window.__own.put({ text: 'こんにちは', lag: 6.2 })); await p.waitForFunction(() => /6초 늦게 적는 중/.test(document.querySelector('#btnHear').textContent)); await T(p, () => window.__own.put({ text: 'こんにちは', fin: true, rest: true, on: false })); await p.waitForFunction(() => /누르면 답 보기/.test(document.querySelector('#btnHear').textContent));
    await T(p, () => { window.__tsuyaku.T.flow.sound = Date.now() - 7200; }); await p.waitForFunction(() => /소리가 거의 들리지 않아요/.test(document.querySelector('#bLive').textContent)); await p.screenshot({ path: path.join(OUT, 'own-mute.png') });
    await T(p, () => window.__own.put({ w: [['あ', 24, 0]], fin: true, rest: true, on: false, lag: 12, rtf: 1.4 })); await p.waitForFunction(() => window.__tsuyaku.KIT.slow); assert.match(await text(p, '#toast'), /다음 듣기부터 브라우저 인식기/); await p.click('#btnHear'); await done(p); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await clean(o);
  });

  await t('말 용어: 말과 관련된 자리에서만 인식기에 알려 주고, 잘못 들은 것을 고친다. 메모의 이름과 내 용어는 어디서나', async () => {
    let o = await open({ sit: 'mare', note: '만날 사람: 山田さん', set: { terms: '納期(のうき)=납기' } }), p = o.page; await listen(p); await say(p, 'この 完食品は 三区が 二頭 います'); await say(p, '蒸し鶏に なった 馬です'); await count_(p, 2); assert.deepStrictEqual((await items(p)).map(x => x[1]), ['この繁殖牝馬は産駒が2頭います。', '主取りになった馬です。']); let w = await T(p, () => window.__opened[0]); assert(w.words.includes('山田') && w.words.includes('納期') && w.words.includes('産駒') && w.rate === 16000, JSON.stringify(w).slice(0, 200)); await clean(o);
    o = await open({ sit: 'hotel', note: '만날 사람: 山田さん' }); p = o.page; await listen(p); await say(p, '夕食は 蒸し鶏と 魚が あります'); await count_(p, 1); assert.strictEqual((await items(p))[0][1], '夕食は蒸し鶏と魚があります。'); w = await T(p, () => window.__opened[0]); assert.deepStrictEqual(w.words, ['山田']); await clean(o);
  });

  const cell = () => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', saveData: false, addEventListener() {} }, configurable: true }), UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
  await t('받기 권하는 띠: 키가 있으면 인식기만(160MB), 키 없이 쓰기로 했으면 번역기까지(316MB). ×로 닫으면 다시 권하지 않고, 휴대폰 데이터면 저절로 받지 않는다', async () => {
    let o = await open({ fake: false, set: { kit: '' }, pre: cell, ua: UA }), p = o.page; assert.match(await text(p, '#kitBar'), /빠르거나 먼 말도 더 잘 알아들어요.*앱 인식기 약 1[56]\dMB.*휴대폰 데이터/); await p.screenshot({ path: path.join(OUT, 'own-bar.png') }); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await wait(300); assert.strictEqual(await T(p, () => window.__tsuyaku.KIT.ear.st), 'need', '저절로 받지 않는다'); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await p.click('#btnHear'); await wait(200);
    await p.click('#kitNo'); assert(await p.$eval('#kitBar', e => e.hidden)); await p.reload(); await p.waitForFunction(() => window.__tsuyaku && window.__tsuyaku.KIT.ear.st === 'need'); assert(await p.$eval('#kitBar', e => e.hidden)); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert.match(await text(p, '#kitStat'), /아직 받지 않았어요.*와이파이/); await clean(o);
    // 키가 없으면 번역 준비부터 권하고(한 번에 하나만), 키 없이 쓰기로 한 뒤에 띠가 나온다
    o = await open({ fake: false, key: false, set: { kit: '' }, pre: cell, ua: UA }); p = o.page; assert(await p.$('#setup')); assert(await p.$eval('#kitBar', e => e.hidden)); await clean(o);
    o = await open({ fake: false, key: false, set: { kit: '', mt: true }, pre: cell, ua: UA }); p = o.page; assert.match(await text(p, '#kitBar'), /앱 인식기와 번역기 약 3[0-2]\dMB/); assert.strictEqual(await p.locator('#setup').count(), 0); await clean(o);
    // 와이파이면 ‘상대 말 듣기’를 누를 때 저절로. 받지 못하면 까닭과 ‘다시 받기’
    srv.net.bad = { a: 'fail', b: 'fail' }; o = await open({ fake: false, set: { kit: '' } }); p = o.page; await T(p, () => { window.__voice.on = true; const s = window.setTimeout; window.setTimeout = (f, ms, ...a) => s(f, ms > 300 && ms < 9000 ? 60 : ms, ...a); }); await p.click('#btnHear'); await p.waitForFunction(() => /앱 인식기를 받는 중/.test(document.querySelector('#kitBar').textContent)); await p.waitForFunction(() => /받지 못했어요/.test(document.querySelector('#kitBar').textContent), null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), 'hear', '듣기는 그대로'); await p.click('#btnHear'); srv.net.bad = {}; await clean(o);
  });
  await t('켜다가 화면이 통째로 죽은 기기: 다음에 열면 앱 인식기를 켜지 않고 까닭을 알리며, 원하면 다시 켠다', async () => {
    const o = await open({ store: { kitBoot: { ear: 1 } } }), p = o.page; assert.deepStrictEqual(await T(p, () => [window.__tsuyaku.store.kitDied, window.__tsuyaku.store.kitBoot]), [{ ear: 1 }, undefined]); await T(p, () => { window.__tsuyaku.store.settings.kit = ''; window.__tsuyaku.kitCheck(); }); await p.waitForFunction(() => /켜다가 화면이 꺼졌어요/.test(document.querySelector('#kitBar').textContent)); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); assert.strictEqual(await T(p, () => window.__workers), 0); await p.click('#btnHear'); await wait(300); await p.click('#kitGo'); await p.waitForFunction(() => window.__tsuyaku.KIT.ear.st === 'ok'); assert.strictEqual(await T(p, () => window.__tsuyaku.store.kitDied), undefined); await clean(o);
  });

  await t('음성 인식이 없는 브라우저(파이어폭스 등): 앱 인식기를 받으라고 알리고, 받은 뒤에는 그것으로 듣는다', async () => {
    const o = await open({ sr: false, key: false }), p = o.page; await T(p, () => { window.__tsuyaku.KIT.ear.st = 'need'; window.__tsuyaku.KIT.ko.st = 'need'; window.__tsuyaku.KIT.ko.miss = 1; }); await p.click('#btnHear'); await p.waitForSelector('#freeGo'); assert.match(await text(p, '#freeT'), /앱 인식기 받기/); assert.strictEqual(await p.locator('#freeMt').count(), 0); await p.click('#freeGo'); await p.waitForFunction(() => window.__tsuyaku.KIT.ko.st === 'ok'); await listen(p); await say(p, '今朝は 少し 靄が 出ていました'); await p.waitForFunction(() => window.__tsuyaku.cur().items.length === 1 && window.__tsuyaku.cur().items[0].ko); await clean(o);
  });

  await t('마이크를 막으면 까닭을 알리고, 인식기가 고장 난 것으로 보지 않는다', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => /마이크가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await T(p, () => window.__tsuyaku.T.st), ''); assert.notStrictEqual(await T(p, () => window.__tsuyaku.KIT.ear.st), 'bad'); await clean(o);
  });

  await t('오래 조용하면 끝내고, 그 뒤에 쓰지 않으면 기억 자리를 비운다. 키를 넣으면 앱 번역기도 비운다', async () => {
    const o = await open({ key: false }), p = o.page; await T(p, () => window.__tsuyaku.kitLoad('ko')); await T(p, () => { window.__tsuyaku.MIC.quiet = 900; }); await listen(p); await say(p, '今朝は 少し 靄が 出ていました'); await p.waitForFunction(() => window.__tsuyaku.T.st === '', null, { timeout: 6000 }); assert.match(await text(p, '#toast'), /오랫동안 말소리가 없어/); await T(p, () => window.__tsuyaku.kitRest(50)); await p.waitForFunction(() => !window.__tsuyaku.KIT.ear.w && !window.__tsuyaku.KIT.ko.w && window.__tsuyaku.KIT.ear.st === 'have'); await listen(p); await say(p, 'もう 一度 こんにちは と 言います'); await count_(p, 2);
    await p.click('#btnHear'); await done(p); await T(p, () => window.__tsuyaku.kitLoad('ko')); await setting(p, 'ai'); await p.fill('#aiKey', KEY); await p.click('#aiCheck'); await p.waitForFunction(() => window.__tsuyaku.AI.key); assert.deepStrictEqual(await T(p, () => [!!window.__tsuyaku.KIT.ko.w, window.__tsuyaku.KIT.ear.st]), [false, 'ok']); await clean(o);
  });

  await t('화면: 320px·어두움·눕힌 휴대폰·아주 큰 글자에서 띠와 설정이 넘치지 않는다', async () => {
    for (const [name, w, h, dark, size] of [['320', 320, 568, false, 'm'], ['dark', 390, 844, true, 'm'], ['land', 844, 390, false, 'm'], ['xl', 360, 740, false, 'xl'], ['pc', 1280, 800, false, 'm']]) {
      const o = await open({ w, h, dark, fake: false, set: { kit: '', size } }), p = o.page; const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(await over() <= 0, name); assert.strictEqual(await p.locator('#setup, #a2hsCard').count(), 0, '권하는 것은 하나만'); const b = await p.$eval('#kitBar', e => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]); assert(b[0] <= 0 && b[1] <= 1, name + ' ' + b); await p.screenshot({ path: path.join(OUT, `own-bar-${name}.png`) }); await setting(p, 'ai'); await p.click('#aiForget'); await p.click('#btnBack'); await p.click('#btnBack'); await p.waitForSelector('#setup'); assert(await p.$eval('#kitBar', e => e.hidden), '번역 준비가 먼저'); await p.click('#btnMt'); await p.waitForSelector('#freeGo'); await p.screenshot({ path: path.join(OUT, `own-free-${name}.png`) }); await p.click('#freeNo'); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert(await over() <= 0, name + ' 설정'); await p.$eval('#kitSet', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(OUT, `own-set-${name}.png`) }); await clean(o);
    }
  });
  await browser.close();
  if (!process.env.FAST) await real();
  srv.close();
  console.log(fails ? `\n${fails}개 실패 / ${count}개` : `\n모두 통과(${count}개)`);
  process.exit(fails ? 1 : 0);

  // ── 2부: 진짜 모형, 진짜 소리
  async function real() {
    console.log('2부. 진짜 모형·진짜 소리');
    S.fetchModels();
    const NEWS = ['こんばんは', '夜のニュースです', 'きょう北の海沿いの町で新しい橋が開通しました', '長さは1.2キロで完成までに6年かかりました', '式にはおよそ300人の住民が集まり橋の上を歩いて渡りました', '町は観光客が2割ほど増えると見込んでいます', '続いて天気です', 'あすは全国的に晴れますが夕方からは風が強まるでしょう'].join('');
    const norm = s => String(s).normalize('NFKC').replace(/[、。？！…\s]/g, '').replace(/km/gi, 'キロ').replace(/明日/g, 'あす').replace(/今日/g, 'きょう');
    const cer = (a, b) => { a = [...norm(a)]; b = [...norm(b)]; let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), p[j] + 1, q[j - 1] + 1); p = q; } return p[b.length] / a.length; };
    const said = async p => (await items(p)).filter(x => x[0] === 'you').map(x => x[1]).join(''), loaded = (p, ko) => p.waitForFunction(ko => window.__tsuyaku.KIT.ear.st === 'ok' && (!ko || window.__tsuyaku.KIT.ko.st === 'ok'), ko, { timeout: 120000 });
    const allOf = (p, re, ms = 90000) => p.waitForFunction(re => { const X = window.__tsuyaku.cur().items; return X.length && new RegExp(re).test(X[X.length - 1].ja) && !window.__tsuyaku.T.live; }, re, { timeout: ms });
    const NEWSMP3 = path.join(ROOT, '..', 'nihongo', 'src', 'asr', 'news.mp3');

    browser = await launch(wavOf('news', NEWSMP3, 'adelay=1200,apad=pad_dur=40'));
    await t('받기: 첫 주소가 막히면 둘째 주소에서, 도중에 끊기면 받은 데서 잇는다. 받은 뒤 뉴스를 들리는 대로 적고 앱 번역기로 옮긴다', async () => {
      srv.net.bad = { a: 'fail' }; srv.net.log.length = 0; const o = await open({ fake: false, key: false, set: { kit: '' }, h: 1000 }), p = o.page; assert(await p.$eval('#kitBar', e => e.hidden), '키가 없으면 번역 준비 카드에서 받는다'); await p.click('#btnMt'); await p.click('#freeGo'); await p.waitForFunction(() => /앱 (인식기|번역기)를 (받는 중 \d+%|켜는 중)/.test(document.querySelector('#kitBar').textContent)); await loaded(p, true); srv.net.bad = {}; assert(srv.net.log.some(x => /^b\//.test(x)), srv.net.log.slice(0, 5).join()); await p.waitForFunction(() => document.querySelector('#kitBar').hidden);
      await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.DR.ko && window.__tsuyaku.T.live, null, { timeout: 20000 }); await p.screenshot({ path: path.join(OUT, 'own-news.png') }); await allOf(p, '強まる'); const e = cer(NEWS, await said(p)); console.log(`        틀린 글자 ${(e * 100).toFixed(1)}%`); assert(e <= 0.05, await said(p));
      await p.waitForFunction(() => window.__tsuyaku.cur().items.every(x => /[가-힣]/.test(x.ko)), null, { timeout: 20000 }); const it = (await items(p)).map(x => x[2]).join(' | '); console.log('        ' + it); assert(/1\.2/.test(it) && /300/.test(it) && /6년/.test(it), it); await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3); assert.strictEqual(await T(p, () => window.__srLog.length), 0); await p.screenshot({ path: path.join(OUT, 'own-news-end.png') });
      // 다시 열면: 받지 않고 바로. 켜지는 동안 난 소리도 빠짐없이
      srv.net.log.length = 0; await p.reload(); await p.waitForSelector('#talk'); await p.evaluate(S.HOOK, srv.base); await p.click('#btnNew'); await p.click('#btnHear'); await allOf(p, '強まる'); assert(cer(NEWS, await said(p)) <= 0.05, await said(p)); assert.deepStrictEqual(srv.net.log, [], '다시 받지 않는다');
      // 말하는 도중에 단추를 누르면: 그때까지 난 소리는 다 적고, 그 뒤의 말은 적지 않는다
      await p.click('#btnHear'); await done(p); await p.click('#btnNew'); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.open); await wait(9000); await p.click('#btnHear'); await done(p); const g3 = norm(await said(p)); assert(g3.length > 25 && g3.length < 60 && cer(norm(NEWS).slice(0, g3.length), g3) < 0.12, g3);
      // 설정: 시험해 보기 → 지우기. 다른 앱이 넣어 둔 열쇠는 그대로
      const keys = () => p.evaluate(() => new Promise(ok => { const q = indexedDB.open('nihongo-asr'); q.onsuccess = () => { const r = q.result.transaction('f').objectStore('f').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; })); await p.evaluate(() => new Promise(ok => { const q = indexedDB.open('nihongo-asr'); q.onsuccess = () => { const x = q.result.transaction('f', 'readwrite'); x.objectStore('f').put(new Blob(['남의 것']), 'other-app-key'); x.oncomplete = () => { q.result.close(); ok(); }; }; }));
      await setting(p, 'hear'); await p.waitForSelector('#kitTry'); assert.match(await text(p, '#kitStat'), /받아 두었어요\(3[0-2]\dMB\)/); await p.click('#kitTry'); await p.waitForFunction(() => /배로 알아들어요/.test((document.querySelector('#trialSt') || {}).textContent || ''), null, { timeout: 90000 }); const tr = (await p.$$eval('#trialTx .ja', xs => xs.map(x => x.textContent))).join(''); console.log('        ' + await text(p, '#trialSt')); assert(cer(NEWS, tr) <= 0.05, tr); await p.waitForFunction(() => [...document.querySelectorAll('#trialTx > div')].every(r => !r.children[0].textContent || /[가-힣]/.test(r.children[1].textContent)), null, { timeout: 15000 }); await p.screenshot({ path: path.join(OUT, 'own-trial.png') });
      await p.click('#trialNo'); assert((await keys()).length > 20); await p.click('#kitDel'); await p.screenshot({ path: path.join(OUT, 'own-erase.png') }); await p.click('#delYes'); await p.waitForFunction(() => window.__tsuyaku.KIT.ear.st === 'need' && window.__tsuyaku.KIT.ko.st === 'need'); assert.deepStrictEqual(await keys(), ['other-app-key'], '이 앱이 쓰는 파일만 지운다'); await clean(o);
    });
    await t('창고 함께 쓰기: 나란히 일본어가 받아 둔 인식기로 바로 켜지고, 이 앱이 받은 것으로 나란히 일본어도 켜진다', async () => {
      const ctx = await browser.newContext({ viewport: { width: 900, height: 800 }, locale: 'ko-KR', permissions: ['microphone'] }), P = await ctx.newPage(); await P.goto(srv.base + '/apps/nihongo/'); await P.waitForFunction(() => window.__nihongo && window.__nihongo.KIT); await P.evaluate(S.HOOK_NI, srv.base); assert(await P.evaluate(() => window.__nihongo.kitLoad('ear')), '나란히 일본어에서 받기'); await P.close();
      await ctx.addInitScript(x => { localStorage.setItem('tsuyaku.key', JSON.stringify({ key: x, err: '' })); }, KEY); srv.net.log.length = 0; const p = await ctx.newPage(); await p.goto(srv.base + '/apps/tsuyaku/'); await p.waitForFunction(() => window.__tsuyaku && window.__tsuyaku.KIT.ear.st); await p.evaluate(S.HOOK, srv.base); await p.evaluate(() => window.__tsuyaku.kitLoad('ear')); await loaded(p); assert.deepStrictEqual(srv.net.log.filter(x => /^[ab]\//.test(x)), [], '모형을 다시 받지 않는다');
      await p.evaluate(() => window.__tsuyaku.kitLoad('ko')); await loaded(p, true); await p.close(); srv.net.log.length = 0; const Q = await ctx.newPage(); await Q.goto(srv.base + '/apps/nihongo/'); await Q.waitForFunction(() => window.__nihongo && window.__nihongo.KIT); await Q.evaluate(S.HOOK_NI, srv.base); assert(await Q.evaluate(async () => (await window.__nihongo.kitLoad('ear')) && await window.__nihongo.kitLoad('ko'))); assert.deepStrictEqual(srv.net.log.filter(x => /^[ab]\//.test(x)), []); await ctx.close();
    });
    await t('저절로 받기: 와이파이·컴퓨터에서 ‘상대 말 듣기’를 누르면 브라우저 인식기로 듣기 시작하고, 다 받으면 앱 인식기로 옮긴다. 키가 있으면 번역기는 받지 않는다', async () => {
      srv.net.log.length = 0; const o = await open({ fake: false, set: { kit: '' } }), p = o.page; await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await T(p, () => window.__voice.say('今から 準備を 始めます', 90)); await p.waitForFunction(() => window.__tsuyaku.T.mic && window.__tsuyaku.T.mic.own, null, { timeout: 90000 }); await allOf(p, '強まる'); const g = await said(p); assert(g.startsWith('今から準備を始めます。'), g); assert.strictEqual(await T(p, () => window.__tsuyaku.KIT.ko.st), 'need'); await clean(o);
    });
    await browser.close();

    browser = await launch(wavOf('quiet', NEWSMP3, 'volume=-34dB,adelay=1200,apad=pad_dur=40'));
    await t('작은 소리(-34dB, 멀리서 나는 말)도 첫 문장부터 다 적는다', async () => {
      const o = await open({ fake: false }), p = o.page; await T(p, () => window.__tsuyaku.kitLoad('ear')); await p.click('#btnHear'); await allOf(p, '強まる'); assert(cer(NEWS, await said(p)) <= 0.07, await said(p)); await clean(o);
    });
    await browser.close();

    browser = await launch(wavOf('sale', path.join(__dirname, 'sale.mp3'), 'adelay=900,apad=pad_dur=30'));
    await t('경매장: 말 용어에 귀 기울여 듣고, 수를 숫자로 적고, 틀이 정해진 말은 바로 옮긴다. 용어를 알려 주지 않는 자리보다 낫다', async () => {
      const want = ['上場番号', '125番', '種牡馬', '産駒', '歩様', '主取り', '3200万円'], hit = g => want.filter(x => g.includes(x)), got = {};
      for (const sit of ['sale', 'daily']) { const o = await open({ fake: false, key: false, sit }), p = o.page; await T(p, async () => { await window.__tsuyaku.kitLoad('ear'); await window.__tsuyaku.kitLoad('ko'); }); await p.click('#btnHear'); await allOf(p, '(?:落札|楽札|売れ)'); got[sit] = await said(p); console.log(`        ${sit} ${got[sit]}`); if (sit === 'sale') { await p.waitForFunction(() => window.__tsuyaku.cur().items.every(x => x.ko), null, { timeout: 20000 }); console.log('        ' + (await items(p)).map(x => x[2]).join(' ')); } await clean(o); }
      assert(hit(got.sale).length >= 6, hit(got.sale).join()); assert(hit(got.sale).length > hit(got.daily).length, hit(got.daily).join());
    });
    await t('한마디씩: 진짜 소리에서 말이 멈추면 저절로 끝난다', async () => {
      const o = await open({ fake: false, sit: 'sale', set: { listen: 'turn' } }), p = o.page; await T(p, () => window.__tsuyaku.kitLoad('ear')); const t0 = Date.now(); await p.click('#btnHear'); await p.waitForFunction(() => window.__tsuyaku.T.item && window.__tsuyaku.T.st === '', null, { timeout: 20000 }); const sec = (Date.now() - t0) / 1000; assert(sec < 9, `누른 뒤 ${sec.toFixed(1)}초`); assert.match(await said(p), /125番です。$/); await clean(o);
    });
    await browser.close();
  }
})();
