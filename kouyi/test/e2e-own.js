// 앱 인식기·앱 번역기 시험(웹 판): node test/e2e-own.js [고를 글자]   먼저 node build.js. FAST=1 이면 1부만, REAL=1 이면 2부만
//  1부 흉내 일꾼(own-mocks.js): 언제 무슨 글이 오는지 시험이 정해, 까다로운 때를 본다 — 듣기를 끊고 답하기, 도중에 고장, 받는 중에 옮겨 가기, 인터넷 끊김, 키가 있을 때와 없을 때
//  2부 진짜 모형·진짜 소리: 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(kouyi-kit, 약 570MB)에 두고 이 컴퓨터의 작은 서버로 나눠 준다(kit-server.js). 마이크는 크롬의 가짜 마이크에 소리 파일을 넣는다. ffmpeg 필요
//    소리: src/asr/try.mp3(지어낸 열차 안내, Kokoro 목소리). 우리말은 인식기를 만든 곳의 시험 소리를 받아 쓴다
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), { FAKE_EAR, FAKE_MT, OWN_PAGE, SPY } = require('./own-mocks'), S = require('./kit-server');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'), KEY = 'sk-ant-test-0000000000000000000000';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] || '';
let fails = 0, count = 0, part = 1;      // REAL=1 이면 2부만
const t = async (name, fn) => { if (only && !name.includes(only) || process.env.REAL && part < 2) return; count++; const t0 = Date.now(); try { await fn(); console.log('  ok  ', name + (process.env.TIME ? ` (${((Date.now() - t0) / 1000).toFixed(1)}초)` : '')); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 8).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), text = (p, q) => p.$eval(q, e => e.textContent).catch(() => '');
let browser, srv;
// key Claude 키(기본 있음), fake 흉내 일꾼(false 면 진짜. 흉내는 네 가지를 모두 받아 둔 것으로 본다), ear·ko 흉내의 꼴, ctx 이어 쓸 창
async function open(o = {}) {
  const seed = { 'kouyi.v1': { settings: Object.assign({ auto: false, listen: 'flow', kit: 'no' }, o.set), sit: o.sit || 'daily', note: o.note || '', ...(o.store || {}) } };
  if (o.key !== false) seed['kouyi.key'] = { key: KEY, err: '' };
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
  await page.goto(srv.base + '/apps/kouyi/'); await page.waitForSelector('#talk'); await page.waitForFunction(() => window.__kouyi.KIT.ear.st);
  await page.evaluate(S.HOOK, srv.base); await page.evaluate(OWN_PAGE);
  await page.evaluate(() => Object.assign(window.__kouyi.PACE, { beat: 330, haste: 130, rest: 60, own: 40 }));      // 시험의 말은 빠르다 → 묻는 박자도 그만큼
  if (o.fake !== false) await fake(page, o.ear, o.ko);
  return { ctx, page, errors };
}
async function fake(p, ear, ko) {
  await p.evaluate(([e, k]) => { const { KIT, KIT_SRC, KITS } = window.__kouyi; KIT_SRC.ear = e; KIT_SRC.mt = k; for (const K of KITS.map(x => KIT[x])) { K.files = []; K.st = ''; } }, [FAKE_EAR(ear), FAKE_MT(ko)]);
  await p.evaluate(() => window.__kouyi.kitCheck());
}
const T = (p, f, a) => p.evaluate(f, a), items = p => T(p, () => window.__kouyi.cur().items.map(x => [x.who, x.zh, x.ko]));
const count_ = (p, n) => p.waitForFunction(n => window.__kouyi.cur().items.length === n, n);
const heard = async p => { await p.waitForFunction(() => window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__kouyi.KIT.ear.st === 'ok'); };      // 소리가 일꾼에게 닿고 있는지
const listen = async p => { await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.T.open); await T(p, () => { window.__kouyi.T.onAt = 0; }); await heard(p); };      // onAt: 시험의 말은 사람보다 빨라, 0.35초 안의 두 번째 누름(잇달아 눌린 것)으로 보이지 않게
const say = (p, s, end = true, ms = 40) => T(p, ([s, ms, end]) => window.__own.say(s, ms, end), [s, ms, end]), done = p => p.waitForFunction(() => window.__kouyi.T.st === '' && !window.__kouyi.T.busy);
const setting = async (p, id) => { await p.click('#btnMenu'); await p.click('#btnSet'); await p.click(`[data-set=${id}]`); };
const clean = o => { assert.deepStrictEqual(o.errors, []); return o.ctx.close(); };
const asked = p => T(p, () => window.__api.log.map(x => x.body.messages[0].content.split('PIECES TO TRANSLATE NOW:\n')[1]).filter(Boolean));

(async () => {
  const wavOf = (name, src, af) => { const f = path.join(os.tmpdir(), `kouyi-${name}.wav`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ar', '48000', '-ac', '1', '-af', af, f]); return f; };
  const launch = wav => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(wav ? [`--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] });
  srv = await S.serve();
  browser = await launch();
  console.log('1부. 흉내 일꾼');
  await t('Claude 키가 있을 때: 앱 인식기가 적고 Claude 가 옮긴다. 앱 번역기는 켜지 않고, 말하는 중인 글의 초벌도 Claude 에게 묻는다', async () => {
    const o = await open(), p = o.page;
    await listen(p); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '브라우저 인식기를 켜지 않는다'); assert(await p.$('#btnHear.on.lvl'));
    await say(p, '上个 星期六 在坡道上 骑了 三趟', false, 250); assert.match(await text(p, '#bLive'), /上个星期六在坡道上骑了3趟/); await p.waitForFunction(() => /^뜻 上个星期六/.test((document.querySelector('#bLiveKo') || {}).textContent || ''));
    await say(p, '上个 星期六 在坡道上 骑了 三趟 动作 很轻快'); await say(p, '我觉得 这匹马的 价钱 差不多是 三百二十万 左右'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items.every(x => /^뜻/.test(x.ko)));
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['上个星期六在坡道上骑了3趟动作很轻快。', '我觉得这匹马的价钱差不多是320万左右。']); assert.deepStrictEqual(await p.$$eval('#lines .num', els => els.map(e => e.textContent)), ['3번', '320만']);
    const a = await asked(p); assert(a.some(x => /…$/.test(x)) && a.every(x => x.split('\n').slice(0, -1).every(y => !/…$/.test(y))), JSON.stringify(a)); assert.deepStrictEqual(await T(p, () => [window.__kouyi.KIT.ko.st, !!window.__kouyi.KIT.ko.w, window.__workers]), ['have', false, 1], '일꾼은 인식기 하나뿐');
    await p.click('#btnHear'); await done(p); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4); assert.strictEqual(await p.locator('.via, #lineFoot .why').count(), 0); await clean(o);
  });

  await t('키 없이: 앱 번역기가 초벌부터 마무리까지 하고 바깥으로 아무것도 보내지 않으며, 기계 번역이라고 알린다. 흔한 말은 정해 둔 우리말로', async () => {
    const out = [], o = await open({ key: false, out }), p = o.page; await p.waitForFunction(() => /지금은 앱 번역기로 옮겨요.*기계 번역이라 틀릴 수 있어요/.test((document.querySelector('#setup') || {}).textContent || '')); assert.strictEqual(await p.locator('#btnMt').count(), 0);
    await listen(p); await say(p, '那辆 大货车 今天 好像 还要 晚一些', false, 120); await p.waitForFunction(() => /^앱뜻 那辆大货车/.test((document.querySelector('#bLiveKo') || {}).textContent || '')); await say(p, '那辆 大货车 今天 好像 还要 晚一些 才来'); await say(p, '请 稍等 一下'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items.every(x => x.ko));
    const s = await T(p, () => window.__kouyi.cur().items.map(x => [x.ko, x.src])); assert.match(s[0][0], /^앱뜻 那辆大货车今天好像还要晚一些才来 입니다/); assert.strictEqual(s[0][1], 'own'); assert.strictEqual(s[1][1], 'set'); assert.match(s[1][0], /기다려 주세요/); assert.match(await text(p, '#lineFoot'), /기계 번역이라 틀릴 수 있어요/);
    await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3, '기본 답 보기'); assert.deepStrictEqual([await T(p, () => window.__api.log.length), out.length], [0, 0], out.join());
    // 써 넣은 말도 앱 번역기로
    await T(p, () => window.__kouyi.partnerSaid('那个小仓库今天锁着呢')); await p.waitForFunction(() => /^앱뜻 那个小仓库/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.match(await text(p, '#bVia'), /기계 번역이라 틀릴 수 있어요/);
    // 땅 이름: 번역기에는 그것이 아는 이름을 주고, 나온 말에 이름이 없으면 제 이름을 끝에 붙인다
    await T(p, () => window.__kouyi.partnerSaid('张家口的小仓库今天锁着呢')); await p.waitForFunction(() => /장자커우/.test((document.querySelector('#bKo') || {}).textContent || ''));
    // 깨진 글자가 섞여 와도 화면에는 나오지 않는다
    await T(p, () => window.__kouyi.partnerSaid('这句话是乱码来着')); await p.waitForFunction(() => /乱码/.test((document.querySelector('#bKo') || {}).textContent || '')); assert.match(await text(p, '#bKo'), /^깨진 글자/); await clean(o);
    // 간이 번역을 켜 두었던 사람도: 앱 번역기가 준비되면 첫 화면의 알림이 그에 맞게 바뀐다
    const q = await open({ key: false, set: { mt: true } }); await q.page.waitForFunction(() => /지금은 앱 번역기로 옮겨요/.test((document.querySelector('#setup') || {}).textContent || '')); await clean(q);
  });

  await t('키 없이: 초벌은 제 번역이 올 때까지 그 줄에 흐리게 남았다가 바뀐다. 보이던 우리말이 사라지지 않는다', async () => {
    const o = await open({ key: false, ko: { ms: 350 } }), p = o.page; await T(p, () => window.__kouyi.kitLoad('ko')); await listen(p); await T(p, () => { window.__seq = []; setInterval(() => { const e = document.querySelector('#lines .ln .ko'); if (!e) return; const s = !e.textContent || e.querySelector('.dots,.none') ? '-' : e.classList.contains('soft') ? 's' : 'F'; if (window.__seq[window.__seq.length - 1] !== s) window.__seq.push(s); }, 10); });
    await say(p, '今天晚上 可以 睡在 牧场里 那间 小木屋', true, 160); await p.waitForFunction(() => window.__kouyi.cur().items.length === 1 && window.__kouyi.cur().items[0].ko); await p.waitForFunction(() => window.__seq[window.__seq.length - 1] === 'F'); assert.match((await T(p, () => window.__seq)).join(''), /^-?sF$/); await clean(o);
  });

  await t('단추를 눌러 끝내면: 아직 적지 못한 마지막 소리까지 적은 뒤에 답 보기를 만든다', async () => {
    const o = await open({ ear: { tail: '想看它走两步吗', late: 500 } }), p = o.page;
    await listen(p); await say(p, '正好 有一匹 年轻的 马 在后面'); await p.click('#btnHear'); await p.waitForFunction(() => /마치는 중/.test(document.querySelector('#btnHear').textContent)); await done(p);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['正好有一匹年轻的马在后面。', '想看它走两步吗？']); assert(await p.locator('#opts .opt[data-i]').count() === 4); await clean(o);
  });

  await t('듣다가 한마디 단추를 누르면: 바로 말하고, 마저 적은 끝말은 내 말 앞의 제자리에 들어가 번역된다', async () => {
    const o = await open({ ear: { tail: '您觉得怎么样', late: 700 }, set: { auto: true } }), p = o.page; await T(p, () => { window.__speechMs = 300; });
    await listen(p); await say(p, '我们 打算 再等 两个星期 看看'); await count_(p, 1);
    await p.click('#chips button:has-text("감사합니다")'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual((await items(p)).filter(x => x[0] === 'you').length, 1, '끝말을 기다리지 않고 말한다');
    await p.waitForFunction(() => window.__kouyi.cur().items.filter(x => x.who === 'you').length === 2); assert.deepStrictEqual((await items(p)).map(x => [x[0], x[1]]), [['you', '我们打算再等2个星期看看。'], ['you', '您觉得怎么样？'], ['me', '谢谢您。']]); await p.waitForFunction(() => window.__kouyi.cur().items.filter(x => x.who === 'you').every(x => x.ko));
    // 말한 뒤 저절로 다시 들을 때도 앞의 끝말이 새 말과 섞이지 않는다
    await p.waitForFunction(() => window.__kouyi.T.st === 'hear' && window.__kouyi.T.open); await heard(p); await say(p, '那我们 晚一点 再联系 您吧'); await count_(p, 4); assert.strictEqual((await items(p))[3][1], '那我们晚一点再联系您吧。'); await clean(o);
  });
  await t('듣기를 끊은 때 아직 한 문장도 없었어도: 끝말이 내 말 앞에 들어가고, 그것이 답할 말이 된다', async () => {
    const o = await open({ ear: { tail: '您有预约吗', late: 500 } }), p = o.page;
    await listen(p); await p.click('#starters .opt[data-i="0"] .say'); await count_(p, 2); assert.deepStrictEqual((await items(p)).map(x => [x[0], x[1]]), [['you', '您有预约吗？'], ['me', '您好，我想问一下。']]);
    assert.strictEqual(await T(p, () => window.__kouyi.T.item.zh), '您有预约吗？'); assert.match(await T(p, () => window.__kouyi.T.item.ko), /예약/); assert(await p.locator('#board .zh').count() && await p.locator('.mine').count()); await clean(o);
  });
  await t('듣다가 새 대화를 열거나 글로 쓰기를 눌러도: 끝말은 그 대화에 남고, 쓰던 자리를 빼앗지 않는다', async () => {
    const o = await open({ ear: { tail: '它在牧场里呢', late: 400 } }), p = o.page, zh = async () => (await items(p)).map(x => x[1]);
    await listen(p); await say(p, '这匹马 平时 非常 听话'); await p.click('#btnType'); await p.fill('#mkText', '쓰는 중'); await wait(700); assert.strictEqual(await p.evaluate(() => document.activeElement.id + document.activeElement.value), 'mkText쓰는 중'); assert.deepStrictEqual(await zh(), ['这匹马平时非常听话。', '它在牧场里呢。']);
    await p.click('#btnMkClose'); await listen(p); await say(p, '那边 那匹 是它的 妹妹'); await p.click('#btnNew'); await wait(800); assert.deepStrictEqual(await T(p, () => [window.__kouyi.cur().items.length, window.__kouyi.store.past[0].items.map(x => x.zh)]), [0, ['这匹马平时非常听话。', '它在牧场里呢。', '那边那匹是它的妹妹。', '它在牧场里呢。']]);
    // 지운 대화는 뒤늦게 적힌 말이 되살리지 않는다
    await listen(p); await say(p, '我们 过一会儿 就要 出发了'); await T(p, () => { window.__kouyi.KIT.ear.w.postMessage({ cfg: { late: 2500 } }); window.__kouyi.go('settings', true, 'log'); }); await p.click('#wipeBtn'); await p.click('#cfYes'); await wait(2800); assert.deepStrictEqual(await T(p, () => [window.__kouyi.store.past.length, window.__kouyi.cur().items.length]), [0, 0]); await clean(o);
  });
  await t('인식기가 켜지지 않으면 그 자리에서 브라우저 인식기로 듣고, 알린다', async () => {
    const o = await open({ ear: { fail: true } }), p = o.page; await T(p, () => { window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__kouyi.T.open); assert.match(await text(p, '#toast'), /브라우저 인식기로 들어요/); await T(p, () => window.__voice.say('今天早上 起了 一点 薄雾')); await count_(p, 1);
    assert.match(await text(p, '#kitBar'), /중국어 인식기를 받지 못했어요.*다시 받기/); await p.click('#btnHear'); await done(p); await clean(o);
  });

  await t('듣는 도중에 인식기가 죽으면: 적은 글은 남기고 브라우저 인식기로 이어 듣는다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__voice.on = true; }); await listen(p); await say(p, '这匹马 是从 拍卖会上 买来的'); await say(p, '我们 都特别 喜欢 它', false);
    await T(p, () => window.__kouyi.KIT.ear.w.postMessage({ die: 1 })); await p.waitForFunction(() => window.__srLog.length === 1); await wait(80); await T(p, () => window.__voice.say('真是 一匹 特别 听话的 好马')); await count_(p, 3);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['这匹马是从拍卖会上买来的。', '我们都特别喜欢它，', '真是一匹特别听话的好马。']); assert.strictEqual(await T(p, () => new Set(window.__kouyi.cur().items.map(x => x.t)).size), 1, '한 묶음으로'); await clean(o);
  });

  await t('켜는 동안: 말을 이미 담고 있다고 알리고, 켜지면 보통 때의 글로 바뀐다', async () => {
    const o = await open({ ear: { boot: 900 } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.T.open); await p.waitForFunction(() => /인식기를 켜는 중. 말은 이미 담고 있어요/.test(document.querySelector('#btnHear').textContent)); await p.waitForFunction(() => /누르면 답 보기$/.test(document.querySelector('#btnHear').textContent)); await clean(o);
  });

  await t('받는 동안은 브라우저 인식기로 듣다가, 다 되면 말이 쉴 때 앱 인식기로 옮긴다. 말이 빠지거나 겹치지 않는다', async () => {
    const o = await open({ pre: () => { const d = navigator.mediaDevices, g = d.getUserMedia.bind(d); window.__gum = []; d.getUserMedia = c => { window.__gum.push(window.__srLive); return g(c); }; } }), p = o.page; await T(p, () => { window.__kouyi.KIT.ear.st = 'need'; window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__kouyi.T.open); await T(p, () => window.__voice.say('我们 给您 准备了 三匹 马', 90)); await T(p, () => { window.__kouyi.KIT.ear.st = 'have'; window.__kouyi.kitLoad('ear'); });
    await p.waitForFunction(() => window.__own.gen() && window.__kouyi.T.mic.own); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 꺼졌다'); await heard(p); assert.deepStrictEqual(await T(p, () => window.__gum), [0], '브라우저 인식기가 마이크를 놓은 뒤에 잡는다'); await say(p, '它们 现在 都在 后面的 马房里'); await count_(p, 2);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['我们给您准备了3匹马。', '它们现在都在后面的马房里。']); assert.deepStrictEqual(await T(p, () => window.__voice.lost), []); await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count()); await clean(o);
  });

  await t('한마디씩: 말이 멈추면 저절로 끝내고 한 번에 번역한다. 말이 이어지면 기다린다', async () => {
    const o = await open({ set: { listen: 'turn' } }), p = o.page; await listen(p); await p.waitForFunction(() => /누르면 바로 번역해요/.test(document.querySelector('#btnHear').textContent)); await say(p, '您今天 打算 去哪些 地方 转转'); await p.waitForFunction(() => window.__kouyi.T.item && window.__kouyi.T.opts.length === 4 && !window.__kouyi.T.busy); assert.strictEqual(await text(p, '#bKo'), '오늘은 어느 쪽을 돌아보실 예정인가요?'); assert.strictEqual(await T(p, () => window.__srLog.length), 0);
    await listen(p); await say(p, '让您 久等了'); await wait(500); await say(p, '这是 您的 包吗', true, 60); await p.waitForFunction(() => window.__kouyi.T.st === '' && /包/.test(window.__kouyi.T.item.zh)); assert.strictEqual(await T(p, () => window.__kouyi.T.item.zh), '让您久等了。这是您的包吗？'); await clean(o);
  });

  await t('우리말로 말하기는 브라우저 인식기로. 앱 인식기가 마이크를 놓은 뒤에 켠다', async () => {
    const o = await open(), p = o.page; await listen(p); await say(p, '您明天 能不能 再来 一趟'); await count_(p, 1); await T(p, () => { window.__sr.push({ say: ['내일은 안 돼요'] }); window.__at = Date.now(); }); await p.click('#btnKo');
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
    await listen(p); await say(p, '您明天 能不能 再来 一趟'); await count_(p, 1); assert.strictEqual(await T(p, () => window.__micHeld()), 1); await say(p, '今天 下午 三点 开会', false); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0, null, { timeout: 1500 }); await count_(p, 2);      // 말하던 것도 문장으로 남는다
    const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '다른 앱의 브라우저 인식기가 우리말을 듣는다'); assert.deepStrictEqual(q.errors, []); await q.page.close(); assert.strictEqual(await T(p, () => !!window.__kouyi.T.flow), true, '뒤의 앱은 듣기를 잃지 않는다'); assert.doesNotMatch(await text(p, '#toast'), /다른 통역 앱/);
    // 서로 알리는 길이 없는 앱(이 고침이 없는 판, 다른 브라우저)이 켜도 마이크는 이미 놓여 있다
    const z = await open({ ctx: o.ctx, pre: () => { window.BroadcastChannel = undefined; } }); await speakKo(z.page); assert.strictEqual(await T(z.page, () => window.__deaf), 0); await z.page.close();
    await hide(p, false); await p.waitForFunction(() => window.__micHeld() === 1 && window.__kouyi.T.st === 'hear' && window.__kouyi.T.open && !window.__kouyi.T.flow.lag); await heard(p); await say(p, '车站 就在 前面'); await count_(p, 3); assert.strictEqual(await T(p, () => new Set(window.__kouyi.cur().items.map(x => x.t)).size), 1, '한 묶음으로 이어진다'); await p.click('#btnHear'); await done(p); await p.waitForFunction(() => window.__micHeld() === 0);
    // 벗어나 있는 동안 오래 지났으면 켜지 않는다
    await listen(p); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0); await T(p, () => { const n = Date.now; Date.now = () => n() + 700000; }); await hide(p, false); await p.waitForFunction(() => window.__kouyi.T.st === ''); assert.strictEqual(await T(p, () => window.__micHeld()), 0); await clean(o);
    const c = await open({ pre: droid }); await listen(c.page); await hide(c.page, true); await wait(400); assert.strictEqual(await T(c.page, () => window.__micHeld()), 1, '컴퓨터는 다른 탭을 봐도 듣는다'); await clean(c);
  });
  await t('화면을 나눠 두 통역 앱이 함께 보일 때: 나중에 듣기 시작한 앱이 마이크를 쓰고, 앞의 앱은 놓고 알린다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await listen(p); await say(p, '您明天 能不能 再来 一趟'); await count_(p, 1); const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '앞의 앱이 놓은 뒤에 켠다'); assert.match(await text(p, '#toast'), /다른 통역 앱이 마이크를 써서/); assert.deepStrictEqual(await T(p, () => [window.__kouyi.T.st, !!window.__kouyi.T.flow, window.__micHeld()]), ['', false, 0]); await count_(p, 1); await clean(o);
  });
  await t('상대 말 듣기를 막 누르고 곧바로 ‘우리말로 말하기’를 눌러도: 뒤늦게 열린 마이크까지 놓은 다음에 브라우저 인식기를 켠다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await T(p, () => { window.__gumMs = 600; }); await p.click('#btnHear'); await wait(120); await speakKo(p); const g = await T(p, () => [window.__deaf, window.__srLog.length, window.__srLog[0].at - window.__freed]); assert.deepStrictEqual(g.slice(0, 2), [0, 1]); assert(g[2] >= 200, `마이크를 놓고 ${g[2]}ms 뒤`); await clean(o);
  });
  await t('다른 앱이 마이크를 쥐고 있어 브라우저 인식기가 한 소리도 듣지 못하면: 받아 둔 앱 인식기로 바꿔 듣고 다시 말해 달라고 알린다. 받지 않았으면 까닭을 알린다', async () => {
    let o = await open({ ua: DROID, pre: droid, }), p = o.page; await T(p, () => { localStorage.setItem('mic.other', '1'); });
    const press = async n => { await p.click('#btnKo'); await p.waitForFunction(() => window.__kouyi.T.st === 'ko' && window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__kouyi.KIT.my.st === 'ok'); assert.strictEqual(await T(p, () => window.__srLog.length), n); await toastIs(p, '앱 인식기로 바꿨어요\\. 처음부터 다시 말해 주세요'); await T(p, () => window.__own.put({ text: '화장실이 어디예요', fin: true, rest: true, on: false }, 'my')); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); await p.click('#btnMkClose'); await p.waitForFunction(() => window.__micHeld() === 1); await T(p, () => { window.__sr.length = 0; }); };
    await press(1); await press(2);
    // 잇달아 두 번 듣지 못했으면 10분 동안은 헛걸음 없이 처음부터 앱 인식기로. 그 뒤에는 다시 브라우저 인식기로
    await p.click('#btnKo'); await p.waitForFunction(() => window.__kouyi.T.st === 'ko' && window.__kouyi.T.mic && window.__kouyi.T.mic.own); assert.strictEqual(await T(p, () => window.__srLog.length), 2); await p.click('#btnMkClose'); await p.waitForFunction(() => window.__kouyi.T.st === ''); await T(p, () => { localStorage.removeItem('mic.other'); window.__kouyi.MIC.muteAt -= 600001; }); await p.waitForFunction(() => window.__micHeld() === 0); await speakKo(p); assert.deepStrictEqual(await T(p, () => [window.__srLog.length, window.__kouyi.MIC.mute]), [3, 0]); await clean(o);
    o = await open({ ua: DROID, pre: droid }); p = o.page; await T(p, () => { localStorage.setItem('mic.other', '1'); window.__kouyi.KIT.my.st = 'need'; }); await p.click('#btnKo'); await toastIs(p, '말소리가 전혀 들어오지 않았어요.*다른 통역 앱'); assert(await T(p, () => window.__deaf) >= 1); assert.strictEqual(await T(p, () => window.__kouyi.T.st), ''); await clean(o);
  });
  await t('인식기가 아직 바쁘면(앞 듣기를 막 끝냄) 잠깐 뒤 다시 켜고, 스스로 그만두면 까닭을 알린다', async () => {
    const o = await open({ ua: DROID }), p = o.page; await T(p, () => window.__sr.push({ say: [], error: 'audio-capture' }, { say: ['화장실이 어디예요'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); assert.strictEqual(await T(p, () => window.__srLog.length), 2); await p.click('#btnMkClose');
    await T(p, () => window.__sr.push(...Array.from({ length: 5 }, () => ({ say: [], error: 'aborted' })))); await p.click('#btnKo'); await toastIs(p, '마이크를 다른 곳에서 쓰고 있어요'); await clean(o);
  });

  await t('인터넷이 끊겨 Claude 에 닿지 않아도: 받아 둔 앱 번역기가 있으면 그것으로 마무리하고 기계 번역이라고 알린다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.dead = true; }); await listen(p); await say(p, '那辆 大货车 已经 停在 门口了'); await say(p, '现在 就可以 把箱子 搬上 车去'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items.every(x => /^앱뜻/.test(x.ko)), null, { timeout: 15000 }); assert.strictEqual(await p.locator('#btnLines').count(), 0); assert.match(await text(p, '#lineFoot'), /기계 번역이라/); await clean(o);
  });

  await t('키 없이: 앱 번역기가 멎으면 다시 켜고, 세 번째면 그만 쓴다. 듣기는 그대로다', async () => {
    const o = await open({ key: false, ko: { die: 1 } }), p = o.page; await listen(p); for (const s of ['这匹马 已经 可以 牵走了 呢', '那匹 母马 也都 收拾 好了', '我们 几个 也都 收拾 好了', '那就 一起 过去 瞧瞧 吧', '你们 从我 后面 慢慢 走过来']) { await say(p, s); await wait(150); } await p.waitForFunction(() => window.__kouyi.KIT.ko.st === 'bad', null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__kouyi.KOWN.bad), 3); await count_(p, 5); assert.strictEqual(await T(p, () => window.__kouyi.KIT.ear.st), 'ok', '듣기는 그대로'); await clean(o);
  });

  await t('밀리거나 소리가 없으면 알린다: ○초 늦게 적는 중, 소리가 거의 들리지 않아요. 따라가지 못하는 기기는 다음부터 브라우저 인식기로', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.T.open && window.__kouyi.KIT.ear.st === 'ok'); await T(p, () => window.__own.put({ text: '您好您好', lag: 6.2 })); await p.waitForFunction(() => /6초 늦게 적는 중/.test(document.querySelector('#btnHear').textContent)); await T(p, () => window.__own.put({ text: '您好您好', fin: true, rest: true, on: false })); await p.waitForFunction(() => /누르면 답 보기/.test(document.querySelector('#btnHear').textContent));
    await T(p, () => { window.__kouyi.T.flow.sound = Date.now() - 7200; }); await p.waitForFunction(() => /소리가 거의 들리지 않아요/.test(document.querySelector('#bLive').textContent)); await p.screenshot({ path: path.join(OUT, 'own-mute.png') });
    await T(p, () => window.__own.put({ w: [['好', 24, 0]], fin: true, rest: true, on: false, lag: 12, rtf: 1.4 })); await p.waitForFunction(() => window.__kouyi.KIT.slow); assert.match(await text(p, '#toast'), /다음 듣기부터 브라우저 인식기/); await p.click('#btnHear'); await done(p); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await clean(o);
  });

  await t('말 용어: 말과 관련된 자리에서만 인식기에 알려 주고, 잘못 들은 것을 고친다. 메모의 이름과 내 용어는 어디서나', async () => {
    let o = await open({ sit: 'mare', note: '만날 사람: 陈师傅', set: { terms: '交货期=납기' } }), p = o.page; await listen(p); await say(p, '那边 那匹 中公马 是 去年 买来的'); await say(p, '昨天 是炸 的时候 它 有点 紧张'); await count_(p, 2); assert.deepStrictEqual((await items(p)).map(x => x[1]), ['那边那匹种公马是去年买来的。', '昨天试闸的时候它有点紧张。']); let w = await T(p, () => window.__opened[0]); assert(w.words.includes('陈师傅') && w.words.includes('交货期') && w.words.includes('种公马') && w.rate === 16000, JSON.stringify(w).slice(0, 200)); assert(!w.words.some(x => /[疝骟腱跛槌缰]/.test(x)), '인식기에 없는 글자는 소리가 같은 글자로'); await clean(o);
    o = await open({ sit: 'hotel', note: '만날 사람: 陈师傅' }); p = o.page; await listen(p); await say(p, '那边 那匹 中公马 是 去年 买来的'); await count_(p, 1); assert.strictEqual((await items(p))[0][1], '那边那匹中公马是去年买来的。', '말 자리가 아니면 고치지 않는다'); w = await T(p, () => window.__opened[0]); assert(w.words.includes('陈师傅') && w.words.includes('退房') && !w.words.includes('种公马'), w.words.join()); await clean(o);
  });

  const cell = () => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', saveData: false, addEventListener() {} }, configurable: true }), UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
  await t('받기 권하는 띠: 네 가지(570MB)를 한 번에 권하고, 키가 없으면 번역 준비 카드가 먼저다. ×로 닫으면 다시 권하지 않고, 휴대폰 데이터면 저절로 받지 않는다', async () => {
    let o = await open({ fake: false, set: { kit: '' }, pre: cell, ua: UA }), p = o.page; assert.match(await text(p, '#kitBar'), /중국에 가기 전에 받아 두세요.*약 5[67]\dMB.*휴대폰 데이터/); await p.screenshot({ path: path.join(OUT, 'own-bar.png') }); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await wait(300); assert.strictEqual(await T(p, () => window.__kouyi.KIT.ear.st), 'need', '저절로 받지 않는다'); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await p.click('#btnHear'); await wait(200);
    await p.click('#kitNo'); assert(await p.$eval('#kitBar', e => e.hidden)); await p.reload(); await p.waitForFunction(() => window.__kouyi && window.__kouyi.KIT.ear.st === 'need'); assert(await p.$eval('#kitBar', e => e.hidden)); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert.match(await text(p, '#kitStat'), /받/); await clean(o);
    // 키가 없으면 번역 준비부터 권하고(한 번에 하나만), 키 없이 쓰기로 한 뒤에 띠가 나온다
    o = await open({ fake: false, key: false, set: { kit: '' }, pre: cell, ua: UA }); p = o.page; assert.match(await text(p, '#setup'), /앱 번역기를 받으면 통역을 시작할 수 있어요.*중국 본토에서는.*떠나기 전에/); assert(await p.$eval('#kitBar', e => e.hidden)); await clean(o);
    o = await open({ fake: false, key: false, set: { kit: '', mt: true }, pre: cell, ua: UA }); p = o.page; assert.match(await text(p, '#kitBar'), /약 5[67]\dMB/); assert.strictEqual(await p.locator('#setup').count(), 0); await clean(o);
    // 와이파이면 ‘상대 말 듣기’를 누를 때 저절로(듣고 옮기는 둘만). 받지 못하면 까닭과 ‘다시 받기’
    srv.net.bad = { a: 'fail', b: 'fail' }; o = await open({ fake: false, set: { kit: '' } }); p = o.page; await T(p, () => { window.__voice.on = true; const s = window.setTimeout; window.setTimeout = (f, ms, ...a) => s(f, ms > 300 && ms < 9000 ? 60 : ms, ...a); }); await p.click('#btnHear'); await p.waitForFunction(() => /받아 두는 중|받는 중/.test(document.querySelector('#kitBar').textContent)); assert.deepStrictEqual(await T(p, () => window.__kouyi.JOB.list), ['ear', 'ko']); await p.waitForFunction(() => /받지 못했어요/.test(document.querySelector('#kitBar').textContent), null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__kouyi.T.st), 'hear', '듣기는 그대로'); await p.click('#btnHear'); srv.net.bad = {}; await clean(o);
  });
  // 진짜 창고에 담는 길을 작은 파일(소리 가려듣기 vad.bin)로 본다
  const tiny = (p, ks) => T(p, ks => { const { KIT } = window.__kouyi, v = KIT.ear.files.find(f => f.id === 'vad'); for (const k of ks) { KIT[k].files = [v]; KIT[k].st = ''; } return window.__kouyi.kitCheck(); }, ks);
  await t('받아 두기 창: 네 가지를 고르고 양을 바로 보여 주며, 우리말 쪽 둘은 받아 두기만 하고 켜지 않는다. 다시 열면 받아 둔 것은 고칠 수 없다', async () => {
    const o = await open({ fake: false, key: false, set: { kit: '' } }), p = o.page; await p.click('#btnMt'); await p.waitForSelector('#freeGo'); assert.deepStrictEqual(await p.$$eval('#dialog input[type=checkbox]', els => els.map(e => [e.id, e.checked, e.disabled])), [['kit-ear', true, false], ['kit-ko', true, false], ['kit-zh', true, false], ['kit-my', true, false]]);
    assert.match(await text(p, '#kitSum'), /모두 약 5[67]\dMB/); await p.click('#kit-zh'); await p.click('#kit-my'); await p.waitForFunction(() => /모두 약 3[34]\dMB/.test(document.querySelector('#kitSum').textContent)); await p.click('#kit-ear'); await p.click('#kit-ko'); await p.waitForFunction(() => /받을 것을 고르세요/.test(document.querySelector('#kitSum').textContent)); assert(await p.locator('#freeGo').isDisabled()); await p.click('#freeNo');
    await tiny(p, ['ear', 'ko', 'zh', 'my']); assert.deepStrictEqual(await T(p, () => window.__kouyi.KITS.map(k => window.__kouyi.KIT[k].st)), ['need', 'need', 'need', 'need']);
    const n0 = await T(p, () => window.__workers); assert.strictEqual(await T(p, () => window.__kouyi.kitSave('zh')), 'saved'); assert.deepStrictEqual(await T(p, () => [window.__kouyi.KIT.zh.st, !!window.__kouyi.KIT.zh.w, window.__workers]), ['have', false, n0], '받아 두기만 한다'); await T(p, () => window.__kouyi.kitCheck()); assert.strictEqual(await T(p, () => window.__kouyi.KIT.my.st), 'have', '같은 조각을 쓰는 것은 함께 갖춰진다');
    const keys = await T(p, () => new Promise(ok => { const q = indexedDB.open('kouyi-asr'); q.onsuccess = () => { const r = q.result.transaction('f').objectStore('f').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; })); assert.strictEqual(keys.length, 1); assert.match(keys[0], /^[0-9a-f]{64}:0$/);
    assert.strictEqual(await T(p, async () => (await indexedDB.databases()).some(d => d.name === 'nihongo-asr')), false, '나란히 일본어의 창고를 만들지 않는다'); await clean(o);
  });
  await t('나란히 일본어가 받아 둔 조각이 있으면 거기서 읽어 다시 받지 않고, 그 창고에는 쓰지도 지우지도 않는다', async () => {
    const o = await open({ fake: false, set: { kit: 'no' } }), p = o.page;
    await T(p, async () => { const v = window.__kouyi.KIT.ear.files.find(f => f.id === 'vad'), b = await (await fetch(v.at[0])).blob(); await new Promise(ok => { const q = indexedDB.open('nihongo-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => { const x = q.result.transaction('f', 'readwrite'); x.objectStore('f').put(b, v.sha + ':0'); x.objectStore('f').put(new Blob(['남의 것']), 'other'); x.oncomplete = () => { q.result.close(); ok(); }; }; }); });
    await p.reload(); await p.waitForFunction(() => window.__kouyi && window.__kouyi.KIT.ear.st); await T(p, S.HOOK, srv.base); await tiny(p, ['zh']); assert.strictEqual(await T(p, () => window.__kouyi.KIT.zh.st), 'have', '이미 있는 것으로 본다'); srv.net.log.length = 0;
    await T(p, () => { window.__kouyi.KIT_SRC.mt = "self.onmessage = e => { if (e.data.kit) postMessage({ ready: true, ms: 1 }); };"; return window.__kouyi.kitLoad('zh'); }); assert.strictEqual(await T(p, () => window.__kouyi.KIT.zh.st), 'ok'); assert(!srv.net.log.some(x => /vad\.bin/.test(x)), srv.net.log.join());
    await T(p, () => window.__kouyi.kitErase()); const left = await T(p, () => new Promise(ok => { const q = indexedDB.open('nihongo-asr'); q.onsuccess = () => { const r = q.result.transaction('f').objectStore('f').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result.length); }; }; })); assert.strictEqual(left, 2, '그 앱의 것은 그대로'); await clean(o);
  });
  await t('저장 공간이 모자라면 받기 전에 알리고, 담지 못하면 까닭을 띠에 보인다', async () => {
    const o = await open({ fake: false, key: false, set: { kit: '' }, pre: () => { navigator.storage.estimate = () => Promise.resolve({ quota: 1.2e8, usage: 1e7 }); } }), p = o.page; await p.click('#btnMt'); await p.waitForFunction(() => /저장 공간이 모자라요\. 5[67]\dMB가 드는데 110MB만/.test((document.querySelector('#kitSum') || {}).textContent || '')); await p.click('#freeNo');
    await tiny(p, ['zh']); await T(p, () => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; return window.__kouyi.kitSave('zh'); }); assert.strictEqual(await T(p, () => window.__kouyi.KIT.zh.st), 'bad'); await p.waitForFunction(() => /저장 공간이 모자라요/.test(document.querySelector('#kitBar').textContent)); await clean(o);
  });
  await t('켜다가 화면이 통째로 죽은 기기: 다음에 열면 앱 인식기를 켜지 않고 까닭을 알리며, 원하면 다시 켠다', async () => {
    const o = await open({ store: { kitBoot: { ear: 1 } } }), p = o.page; assert.deepStrictEqual(await T(p, () => [window.__kouyi.store.kitDied, window.__kouyi.store.kitBoot]), [{ ear: 1 }, undefined]); await T(p, () => { window.__kouyi.store.settings.kit = ''; window.__kouyi.kitCheck(); }); await p.waitForFunction(() => /켜다가 화면이 꺼졌어요/.test(document.querySelector('#kitBar').textContent)); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); assert.strictEqual(await T(p, () => window.__workers), 0); await p.click('#btnHear'); await wait(300); await p.click('#kitGo'); await p.waitForFunction(() => window.__kouyi.KIT.ear.st === 'ok'); assert.deepStrictEqual(await T(p, () => Object.keys(window.__kouyi.store.kitDied || {})), []); await clean(o);
  });

  await t('음성 인식이 없는 브라우저(파이어폭스 등): 받아 두기 창을 열고, 받은 뒤에는 앱 인식기로 듣는다', async () => {
    const o = await open({ sr: false, key: false }), p = o.page; await T(p, () => { for (const k of ['ear', 'ko']) { window.__kouyi.KIT[k].st = 'need'; window.__kouyi.KIT[k].miss = 1; } }); await p.click('#btnHear'); await p.waitForSelector('#freeGo'); assert.match(await text(p, '#freeT'), /이 기기에 받아 두기/); assert.strictEqual(await p.locator('#freeMt').count(), 0); assert.deepStrictEqual(await p.$$eval('#dialog input[type=checkbox]', els => els.map(e => e.disabled)), [false, false, true, true], '받아 둔 것은 고를 것이 없다'); await T(p, () => window.__kouyi.closeDialog()); await T(p, () => window.__kouyi.kitGet(['ear', 'ko'])); await p.waitForFunction(() => window.__kouyi.KIT.ko.st === 'ok'); await listen(p); await say(p, '今天早上 起了 一点 薄雾'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 1 && window.__kouyi.cur().items[0].ko); await clean(o);
  });

  await t('마이크를 막으면 까닭을 알리고, 인식기가 고장 난 것으로 보지 않는다', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => /마이크가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await T(p, () => window.__kouyi.T.st), ''); assert.notStrictEqual(await T(p, () => window.__kouyi.KIT.ear.st), 'bad'); await clean(o);
  });

  await t('오래 조용하면 끝내고, 그 뒤에 쓰지 않으면 기억 자리를 비운다. 키를 넣으면 앱 번역기도 비운다', async () => {
    const o = await open({ key: false }), p = o.page; await T(p, () => window.__kouyi.kitLoad('ko')); await T(p, () => { window.__kouyi.MIC.quiet = 900; }); await listen(p); await say(p, '今天早上 起了 一点 薄雾'); await p.waitForFunction(() => window.__kouyi.T.st === '', null, { timeout: 6000 }); assert.match(await text(p, '#toast'), /오랫동안 말소리가 없어/); await T(p, () => window.__kouyi.kitRest(50)); await p.waitForFunction(() => !window.__kouyi.KIT.ear.w && !window.__kouyi.KIT.ko.w && window.__kouyi.KIT.ear.st === 'have'); await listen(p); await say(p, '那我就 再跟您 打一次 招呼'); await count_(p, 2);
    await p.click('#btnHear'); await done(p); await T(p, () => window.__kouyi.kitLoad('ko')); await setting(p, 'ai'); await p.fill('#aiKey', KEY); await p.click('#aiCheck'); await p.waitForFunction(() => window.__kouyi.AI.key); assert.deepStrictEqual(await T(p, () => [!!window.__kouyi.KIT.ko.w, window.__kouyi.KIT.ear.st]), [false, 'ok']); await clean(o);
  });

  await t('화면: 320px·어두움·눕힌 휴대폰·아주 큰 글자에서 띠와 설정이 넘치지 않는다', async () => {
    for (const [name, w, h, dark, size] of [['320', 320, 568, false, 'm'], ['dark', 390, 844, true, 'm'], ['land', 844, 390, false, 'm'], ['xl', 360, 740, false, 'xl'], ['pc', 1280, 800, false, 'm']]) {
      const o = await open({ w, h, dark, fake: false, set: { kit: '', size } }), p = o.page; const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(await over() <= 0, name); assert.strictEqual(await p.locator('#setup, #a2hsCard').count(), 0, '권하는 것은 하나만'); const b = await p.$eval('#kitBar', e => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]); assert(b[0] <= 0 && b[1] <= 1, name + ' ' + b); await p.screenshot({ path: path.join(OUT, `own-bar-${name}.png`) }); await setting(p, 'ai'); await p.click('#aiForget'); await p.click('#btnBack'); await p.click('#btnBack'); await p.waitForSelector('#setup'); assert(await p.$eval('#kitBar', e => e.hidden), '번역 준비가 먼저'); await p.click('#btnMt'); await p.waitForSelector('#freeGo'); await p.screenshot({ path: path.join(OUT, `own-free-${name}.png`) }); await p.click('#freeNo'); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert(await over() <= 0, name + ' 설정'); await p.$eval('#kitSet', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(OUT, `own-set-${name}.png`) }); await clean(o);
    }
  });

  // ── 중국 본토를 흉내 낸다: Claude 는 그 지역에서 거절하고, 구글은 닿지 않는다
  const region = p => T(p, () => { window.__api.fail = { status: 403, type: 'forbidden', message: 'Request not allowed' }; });
  await t('Claude 가 되지 않는 곳(403): 그 자리에서 앱 번역기로 옮기고 세 시간 동안 묻지 않으며, 설정에서 다시 써 볼 수 있다', async () => {
    const o = await open(), p = o.page; await region(p); await listen(p); await say(p, '那辆 大货车 已经 停在 门口了'); await p.waitForFunction(() => { const x = window.__kouyi.cur().items; return x.length === 1 && /^앱뜻/.test(x[0].ko); }, null, { timeout: 15000 }); await p.waitForFunction(() => window.__kouyi.aiAway()); const n = await T(p, () => window.__api.log.length);
    await say(p, '现在 就可以 把箱子 搬上 车去'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items.every(x => /^앱뜻/.test(x.ko))); await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3, '기본 답 보기'); assert.strictEqual(await T(p, () => window.__api.log.length), n, '더 묻지 않는다'); assert.strictEqual(await T(p, () => window.__kouyi.AI.err), '', '키가 잘못된 것으로 보지 않는다');
    assert(await T(p, () => window.__kouyi.AI.away - Date.now()) > 2.9 * 3600e3); await p.reload(); await p.waitForFunction(() => window.__kouyi && window.__kouyi.KIT.ear.st); assert(await T(p, () => window.__kouyi.aiAway()), '다시 열어도'); await setting(p, 'ai'); await p.waitForSelector('#aiBack'); await T(p, () => { window.__api.fail = null; }); await p.click('#aiBack'); assert(!await T(p, () => window.__kouyi.aiAway())); await clean(o);
  });
  await t('인터넷이 끊긴 채로 쓰기(키 있음): 듣기·번역·답 보기·우리말→중국어가 모두 이 기기 안에서 되고, 밖으로 아무것도 보내지 않는다', async () => {
    const out = [], o = await open({ out, sit: 'food' }), p = o.page; await o.ctx.setOffline(true); await T(p, () => { window.__api.dead = true; }); await listen(p); await say(p, '请问 可以 点菜了吗'); await say(p, '那辆 大货车 已经 停在 门口了'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items.every(x => x.ko), null, { timeout: 15000 }); await p.click('#btnHear'); await done(p);
    const it = await items(p); assert.strictEqual(it[0][2], '주문하시겠어요?'); assert.match(it[1][2], /^앱뜻/); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '브라우저(구글) 인식기를 켜지 않는다');
    await p.click('#btnKo'); await p.waitForFunction(() => window.__kouyi.T.st === 'ko' && window.__own.gen() && window.__sound.includes(window.__own.gen())); assert.strictEqual(await T(p, () => window.__kouyi.micKind('ko')), 'own'); await T(p, () => window.__own.put({ text: '물 좀 주세요', fin: true, rest: true, on: false }, 'my')); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); assert.match(await text(p, '#mkOpts .opt[data-i="0"] .zh'), /水/); await p.click('#mkOpts .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].voice), '婷婷', '인터넷이 없으면 기기 안의 목소리로'); assert.deepStrictEqual(out, []); o.errors.length = 0; await clean(o);
  });
  await t('우리말로 말하기: 브라우저 인식기가 구글에 닿지 않으면 그 자리에서 앱 인식기로 이어 듣고, 그 뒤 30분은 처음부터 앱 인식기로', async () => {
    const o = await open({ key: false }), p = o.page; await T(p, () => window.__sr.push({ say: [], error: 'network' })); await p.click('#btnKo'); await p.waitForFunction(() => window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__kouyi.KIT.my.st === 'ok'); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await T(p, () => window.__own.put({ text: '화장실이 어디예요', fin: true, rest: true, on: false }, 'my')); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); assert.match(await text(p, '#mkOpts .opt[data-i="0"] .zh'), /洗手间/); assert.strictEqual(await p.inputValue('#mkText'), '화장실이 어디예요'); await p.click('#btnMkClose');
    await p.click('#btnKo'); await p.waitForFunction(() => window.__kouyi.T.st === 'ko' && window.__own.gen()); assert.strictEqual(await T(p, () => window.__srLog.length), 1, '브라우저 인식기를 다시 켜지 않는다'); assert(await T(p, () => window.__kouyi.MIC.koOwn - Date.now()) > 29 * 60e3); await clean(o);
    // 받아 두지 않았으면 까닭을 알린다
    const q = await open({ key: false }); await T(q.page, () => { window.__kouyi.KIT.my.st = 'need'; window.__sr.push({ say: [], error: 'network' }); }); await q.page.click('#btnKo'); await q.page.waitForFunction(() => /구글\)에 닿지 않아요.*받아 두어야 해요/.test(document.body.textContent)); await clean(q);
  });
  await t('우리말 → 중국어(키 없음): 아는 말은 정해 둔 문장으로, 모르는 말은 기계 번역과 되옮긴 뜻을 함께 보이고 틀릴 수 있다고 알린다', async () => {
    const o = await open({ key: false, sit: 'hotel' }), p = o.page, make = async s => { await p.click('#btnType'); await p.fill('#mkText', s); await p.click('#mkGo'); await p.waitForFunction(() => window.__kouyi.T.make && !window.__kouyi.T.make.busy && document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); const r = await p.$$eval('#mkOpts .opt[data-i]', els => els.map(e => [e.querySelector('.zh').textContent, e.querySelector('.ko') ? e.querySelector('.ko').textContent : ''])), src = await T(p, () => window.__kouyi.T.make.src), all = await text(p, '#side'); await p.click('#btnMkClose'); return { r, src, all }; };
    let g = await make('수건 한 장 더 주세요'); assert.strictEqual(g.src, 'set'); assert.match(g.r[0][0], /毛巾/); assert(!/기계 번역/.test(g.all));
    g = await make('어제 산 우산을 버스에 두고 내린 것 같은데 어떻게 찾죠'); assert.strictEqual(g.src, 'own'); assert(g.r.some(x => /^机器翻译/.test(x[0]))); assert(g.r.some(x => /^앱뜻/.test(x[1])), '되옮긴 뜻'); assert.match(g.all, /기계 번역/); assert.strictEqual(await T(p, () => window.__api.log.length), 0); await clean(o);
  });

  // ── 자동 말하기
  await t('자동 말하기(Claude): 말이 멈추면 고르지 않고 바로 중국어로 말하고, 듣던 중이었으면 이어서 듣는다', async () => {
    const o = await open({ set: { koAuto: true, auto: true } }), p = o.page; assert(await p.$('#btnKo .autotag, #btnKo.auto, #btnKo [class*=auto]'), '단추에 자동 표'); await listen(p); await say(p, '您明天 能不能 再来 一趟'); await count_(p, 1); await T(p, () => window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'] })); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 12000 }); const s = await T(p, () => window.__speech[0].text); assert(/[\u4e00-\u9fff]/.test(s), s); assert.strictEqual(await p.locator('#mkOpts .opt[data-i]').count(), 0, '고르는 단계가 없다'); const it = await items(p); assert.deepStrictEqual([it[it.length - 1][0], it[it.length - 1][2]], ['me', '내일은 시간이 안 돼요']); await p.waitForFunction(() => window.__kouyi.T.st === 'hear' && window.__kouyi.T.open, null, { timeout: 8000 }); await clean(o);
  });
  await t('자동 말하기(키 없음): 정해 둔 문장이면 바로 말하고, 기계 번역이 만든 말은 켜 두었어도 고르게 한다', async () => {
    const o = await open({ key: false, set: { koAuto: true } }), p = o.page; await T(p, () => window.__sr.push({ say: ['화장실이', '화장실이 어디예요'] })); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 12000 }); assert.match(await T(p, () => window.__speech[0].text), /洗手间/); await p.waitForFunction(() => window.__kouyi.T.st === '');
    await T(p, () => window.__sr.push({ say: ['어제 산 우산을', '어제 산 우산을 버스에 두고 내린 것 같은데 어떻게 찾죠'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0, null, { timeout: 12000 }); await wait(400); assert.strictEqual(await T(p, () => window.__speech.length), 1, '기계 번역은 소리 내지 않는다'); assert.match(await text(p, '#side'), /기계 번역/); await clean(o);
  });
  await t('자동 말하기: 묻는 말인지 글로는 알 수 없으면 소리 내지 않고 둘 다 보여 준다. 누르면 그것을 말한다', async () => {
    const o = await open({ key: false, set: { koAuto: true } }), p = o.page; await T(p, () => window.__sr.push({ say: ['괜찮아요'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 1, null, { timeout: 12000 }); await wait(500);
    assert.strictEqual(await T(p, () => window.__speech.length), 0); const r = await p.$$eval('#mkOpts .opt[data-i]', els => els.slice(0, 2).map(e => e.textContent)); assert.match(r[0], /하는 말.*没关系/); assert.match(r[1], /묻는 말.*可以吗/); assert.match(await text(p, '#side'), /둘 다 보여 드려요/);
    await p.click('#mkOpts .opt[data-i="1"]'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 8000 }); assert.match(await T(p, () => window.__speech[0].text), /可以吗/); await clean(o);
  });
  await t('자동 말하기: 덜 끝난 말이면 더 기다리고, 말이 안 되는 소리면 소리 내지 않고 까닭을 알린다. 글로 쓴 말은 켜 두었어도 고른다', async () => {
    const o = await open({ set: { koAuto: true } }), p = o.page; const t0 = Date.now(); await T(p, () => window.__sr.push({ say: ['내일은 비가 와서'] })); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1 || window.__kouyi.T.st === '' && window.__kouyi.T.make && !window.__kouyi.T.make.busy, null, { timeout: 15000 }); assert(Date.now() - t0 > 2500, '덜 끝난 말은 더 기다린다');
    await T(p, () => { window.__speech.length = 0; window.__api.reply = () => 'UNCLEAR'; window.__sr.push({ say: ['으음 저기 그'] }); }); await p.waitForFunction(() => window.__kouyi.T.st === ''); await p.click('#btnKo'); await p.waitForFunction(() => /소리 내지 않았어요|분명하지 않아/.test(document.querySelector('#side').textContent), null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__speech.length), 0); await T(p, () => { window.__api.reply = null; }); if (await p.$('#btnMkClose')) await p.click('#btnMkClose');
    await p.click('#btnType'); await p.fill('#mkText', '내일은 시간이 안 돼요'); await p.click('#mkGo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3); await wait(300); assert.strictEqual(await T(p, () => window.__speech.length), 0); await clean(o);
  });
  await t('자동 말하기 켜고 끄기: ‘우리말로 말하기’ 칸의 네모와 설정이 같은 것이고, 처음에는 꺼져 있다. 옮기는 중에 끄면 말하지 않고 고르게 한다', async () => {
    const o = await open(), p = o.page; assert.strictEqual(await T(p, () => window.__kouyi.store.settings.koAuto), false); await setting(p, 'ko'); assert(!await p.isChecked('#optKoAuto')); await p.check('#optKoAuto'); assert.strictEqual(await T(p, () => window.__kouyi.store.settings.koAuto), true); await p.click('#btnBack'); assert.match(await text(p, '[data-set=ko] small'), /켜짐/); await p.click('#btnBack'); await p.waitForSelector('#talk');
    await T(p, () => { window.__api.first = 1500; window.__sr.push({ say: ['내일은 시간이 안 돼요'] }); }); await p.click('#btnKo'); await p.waitForSelector('#koAutoNow'); assert(await p.isChecked('#koAutoNow')); await p.waitForFunction(() => window.__kouyi.T.make && window.__kouyi.T.make.kind === 'auto', null, { timeout: 9000 }); await p.uncheck('#koAutoNow'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length === 3, null, { timeout: 12000 }); assert.strictEqual(await T(p, () => window.__speech.length), 0); await clean(o);
  });

  await t('기억 자리: 휴대폰에서는 네 가지를 한꺼번에 켜 두지 않는다. 듣다가 우리말로 말하고 다시 들어도 된다', async () => {
    const o = await open({ key: false, set: { mine: 'own' } }), p = o.page; await T(p, () => { const X = window.__kouyi; X.ROOM.cap = 1100; window.__peak = 0; window.__used = new Set(); setInterval(() => { const on = X.KITS.filter(k => X.KIT[k].st === 'ok'); on.forEach(k => window.__used.add(k)); window.__peak = Math.max(window.__peak, on.reduce((a, k) => a + X.ROOM.heap[k], 0)); }, 5); });
    await listen(p); await say(p, '那辆 大货车 今天 好像 还要 晚一些 才来'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 1 && window.__kouyi.cur().items[0].ko);
    await p.click('#btnKo'); await p.waitForFunction(() => window.__kouyi.KIT.my.st === 'ok' && window.__sound.includes(window.__own.gen())); await T(p, () => window.__own.put({ text: '한국에 돌아가면 이 사진들을 보내 드릴게요', fin: true, rest: true, on: false }, 'my')); await p.waitForFunction(() => /机器翻译的第/.test((document.querySelector('#mkOpts') || {}).textContent || '') && /앱뜻/.test(document.querySelector('#mkOpts').textContent)); await p.click('#btnMkClose');
    await listen(p); await say(p, '那个 小仓库 今天 还 锁着呢'); await p.waitForFunction(() => window.__kouyi.cur().items.length === 2 && window.__kouyi.cur().items[1].ko); const g = await T(p, () => [[...window.__used].sort().join(), window.__peak]); assert.strictEqual(g[0], 'ear,ko,my,zh'); assert(g[1] < 1500, `한때 ${g[1]}MB`); await p.waitForFunction(() => { const X = window.__kouyi, on = X.KITS.filter(k => X.KIT[k].st === 'ok'); return on.reduce((a, k) => a + X.ROOM.heap[k], 0) <= 1100 && on.includes('ear'); }); await clean(o);
  });

  await t('중국에 가기 전에: 세 가지를 차례로 알려 주고, 받아 두면 표시가 바뀐다', async () => {
    let o = await open({ fake: false }), p = o.page; await setting(p, 'china'); assert.strictEqual(await p.locator('#steps .step').count(), 3); assert.strictEqual(await p.locator('#steps .step.ok').count(), 1, '목소리는 이 기기 안에 있다'); assert.match(await text(p, '#steps'), /네 가지 가운데 4가지가 남았어요\. 약 5[67]\dMB/); await p.click('#chinaGo'); await p.waitForSelector('#freeGo'); await p.click('#freeNo'); await p.screenshot({ path: path.join(OUT, 'china.png'), fullPage: true }); await clean(o);
    o = await open(); p = o.page; await setting(p, 'china'); assert.strictEqual(await p.locator('#steps .step.ok').count(), 2); assert.match(await text(p, '#steps'), /모두 받아 두었어요/); await p.click('#chinaTry'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual(await T(p, () => window.__speech[0].voice), '婷婷', '받아 둔 목소리로 들려준다'); await clean(o);
  });
  await browser.close();
  if (!process.env.FAST) await real();
  srv.close();
  console.log(fails ? `\n${fails}개 실패 / ${count}개` : `\n모두 통과(${count}개)`);
  process.exit(fails ? 1 : 0);

  // ── 2부: 진짜 모형, 진짜 소리
  async function real() {
    part = 2; console.log('2부. 진짜 모형·진짜 소리');
    S.fetchModels();
    const TRY = '各位旅客您好，欢迎乘坐本次列车。前方到站是东湖站，下车的旅客请提前准备好行李，从左边车门下车。因为下雨，站台有点滑，请慢慢走。餐车在5号车厢，供应盒饭、面条和热水。请不要在车厢里吸烟，祝您旅途愉快。';
    const norm = s => String(s).normalize('NFKC').replace(/[，。？！、…,.?!\s]/g, ''), cer = (a, b) => { a = [...norm(a)]; b = [...norm(b)]; let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), p[j] + 1, q[j - 1] + 1); p = q; } return p[b.length] / a.length; };
    const said = async p => (await items(p)).filter(x => x[0] === 'you').map(x => x[1]).join(''), have = (p, ks, st = ['ok', 'have']) => p.waitForFunction(([ks, st]) => ks.every(k => st.includes(window.__kouyi.KIT[k].st)), [ks, st], { timeout: 240000 });
    const allOf = (p, re, ms = 90000) => p.waitForFunction(re => { const X = window.__kouyi.cur().items; return X.length && new RegExp(re).test(X[X.length - 1].zh) && !window.__kouyi.T.live; }, re, { timeout: ms }), kos = async p => { await p.waitForFunction(() => window.__kouyi.cur().items.every(x => /[가-힣]/.test(x.ko)), null, { timeout: 30000 }); return (await items(p)).map(x => x[2]).join(' | '); };
    const keysOf = (p, db) => T(p, db => new Promise(ok => { const q = indexedDB.open(db); q.onsuccess = () => { const r = q.result.transaction('f').objectStore('f').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; }), db);
    const ram = () => { try { return Math.max(...execFileSync('ps', ['-eo', 'rss,args'], { encoding: 'utf8' }).split('\n').filter(l => /--type=renderer/.test(l)).map(l => parseInt(l, 10) / 1024)); } catch (e) { return 0; } };
    const TRYMP3 = path.join(ROOT, 'src', 'asr', 'try.mp3');

    browser = await launch(wavOf('try', TRYMP3, 'adelay=1200,apad=pad_dur=40'));
    await t('받기: 첫 주소가 막히면 둘째 주소에서 네 가지를 모두 받는다. 받은 뒤 열차 안내를 들리는 대로 적고 앱 번역기로 옮긴다. 인터넷을 끊어도, 다시 켜도 된다', async () => {
      srv.net.bad = { a: 'fail' }; srv.net.log.length = 0; const out = [], o = await open({ fake: false, key: false, set: { kit: '' }, h: 1000, out }), p = o.page; await p.click('#btnMt'); await p.click('#freeGo'); await p.waitForFunction(() => /받아 두는 중|받는 중|켜는 중/.test(document.querySelector('#kitBar').textContent)); await have(p, ['ear', 'ko', 'zh', 'my']); srv.net.bad = {}; assert(srv.net.log.some(x => /^b\//.test(x)), srv.net.log.slice(0, 5).join()); await p.waitForFunction(() => document.querySelector('#kitBar').hidden); assert.deepStrictEqual(await T(p, () => window.__kouyi.KITS.map(k => !!window.__kouyi.KIT[k].w).slice(2)), [false, false], '우리말 쪽은 받아 두기만');
      await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.DR.ko && window.__kouyi.T.live, null, { timeout: 30000 }); await p.screenshot({ path: path.join(OUT, 'own-try.png') }); await allOf(p, '愉快'); const e = cer(TRY, await said(p)); console.log(`        틀린 글자 ${(e * 100).toFixed(1)}%  ${await said(p)}`); assert(e <= 0.05, await said(p)); const it = await kos(p); console.log('        ' + it); assert(/5호/.test(it), it);
      await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3); assert.strictEqual(await T(p, () => window.__srLog.length), 0); await p.screenshot({ path: path.join(OUT, 'own-try-end.png') }); console.log(`        화면 하나가 쓰는 메모리 ${Math.round(ram())}MB(인식기와 번역기 하나씩 켠 채)`);
      // 인터넷을 끊고, 켜 둔 것을 모두 내린 뒤 다시: 창고에 받아 둔 것만으로
      await o.ctx.setOffline(true); await T(p, () => { for (const k of window.__kouyi.KITS) window.__kouyi.kitDrop(k); return window.__kouyi.kitCheck(); }); await p.click('#btnNew'); await p.click('#btnHear'); await allOf(p, '愉快'); assert(cer(TRY, await said(p)) <= 0.05, await said(p)); await kos(p); await p.click('#btnHear'); await done(p); await o.ctx.setOffline(false); assert.deepStrictEqual(out.filter(x => !/google|gstatic/.test(x)), [], '바깥으로 보낸 것이 없다');
      // 다시 열면: 받지 않고 바로. 켜지는 동안 난 소리도 빠짐없이
      srv.net.log.length = 0; await p.reload(); await p.waitForSelector('#talk'); await p.evaluate(S.HOOK, srv.base); await p.click('#btnNew'); await p.click('#btnHear'); await allOf(p, '愉快'); assert(cer(TRY, await said(p)) <= 0.05, await said(p)); assert.deepStrictEqual(srv.net.log, [], '다시 받지 않는다');
      // 말하는 도중에 단추를 누르면: 그때까지 난 소리는 다 적고, 그 뒤의 말은 적지 않는다
      await p.click('#btnHear'); await done(p); await p.click('#btnNew'); await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.T.open); await wait(8000); await p.click('#btnHear'); await done(p); const g = norm(await said(p)); assert(g.length > 15 && g.length < 62 && cer(norm(TRY).slice(0, g.length), g) < 0.12, g);
      // 설정: 시험해 보기 → 지우기. 다른 앱이 넣어 둔 열쇠는 그대로
      await T(p, () => new Promise(ok => { const q = indexedDB.open('kouyi-asr'); q.onsuccess = () => { const x = q.result.transaction('f', 'readwrite'); x.objectStore('f').put(new Blob(['모르는 것']), 'other-key'); x.oncomplete = () => { q.result.close(); ok(); }; }; })); await setting(p, 'hear'); await p.waitForSelector('#kitTry'); await p.click('#kitTry'); await p.waitForFunction(() => /배로 알아들어요/.test((document.querySelector('#trialSt') || {}).textContent || ''), null, { timeout: 90000 }); const tr = (await p.$$eval('#trialTx .zh', xs => xs.map(x => x.textContent))).join(''); console.log('        ' + await text(p, '#trialSt')); assert(cer(TRY, tr) <= 0.05, tr); await p.waitForFunction(() => [...document.querySelectorAll('#trialTx > div')].every(r => !r.children[0].textContent || /[가-힣]/.test(r.textContent)), null, { timeout: 30000 }); await p.screenshot({ path: path.join(OUT, 'own-trial.png') });
      await p.click('#trialNo'); assert((await keysOf(p, 'kouyi-asr')).length > 40); await p.click('#kitDel'); await p.click('#delYes'); await have(p, ['ear', 'ko', 'zh', 'my'], ['need']); assert.deepStrictEqual(await keysOf(p, 'kouyi-asr'), ['other-key'], '이 앱이 쓰는 파일만 지운다'); await clean(o);
    });
    await t('저절로 받기: 와이파이·컴퓨터에서 ‘상대 말 듣기’를 누르면 브라우저 인식기로 듣기 시작하고, 다 받으면 앱 인식기로 옮긴다', async () => {
      srv.net.log.length = 0; const o = await open({ fake: false, set: { kit: '' } }), p = o.page; await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await T(p, () => window.__voice.say('现在 我们 开始 准备 东西', 90)); await p.waitForFunction(() => window.__kouyi.T.mic && window.__kouyi.T.mic.own, null, { timeout: 120000 }); await allOf(p, '愉快'); const g = await said(p); assert(g.startsWith('现在我们开始准备东西。'), g); await clean(o);
    });
    await t('네 가지를 모두 켠 채로도 된다(우리말 말하기까지). 쓰는 메모리를 잰다', async () => {
      const o = await open({ fake: false, key: false }), p = o.page, r = [Math.round(ram())]; for (const k of ['ear', 'ko', 'zh', 'my']) { assert(await T(p, k => window.__kouyi.kitLoad(k), k), k); await wait(600); r.push(`${k} ${Math.round(ram())}`); } await have(p, ['ear', 'ko', 'zh', 'my'], ['ok']); console.log(`        화면 하나가 쓰는 메모리(MB): ${r.join(' → ')}`);
      const g = await T(p, () => window.__kouyi.ownSay('한국에 돌아가면 이 사진들을 보내 드릴게요', 'daily')); console.log('        ' + JSON.stringify(g)); assert(/照片/.test(JSON.stringify(g)), JSON.stringify(g)); await clean(o);
    });
    await browser.close();

    browser = await launch(wavOf('quiet', TRYMP3, 'volume=-34dB,adelay=1200,apad=pad_dur=40'));
    await t('작은 소리(-34dB, 멀리서 나는 말)도 첫 문장부터 다 적는다', async () => { const o = await open({ fake: false }), p = o.page; await T(p, () => window.__kouyi.kitLoad('ear')); await p.click('#btnHear'); await allOf(p, '愉快'); assert(cer(TRY, await said(p)) <= 0.07, await said(p)); await clean(o); });
    await t('한마디씩: 진짜 소리에서 말이 멈추면 저절로 끝난다', async () => { const o = await open({ fake: false, set: { listen: 'turn' } }), p = o.page; await T(p, () => window.__kouyi.kitLoad('ear')); const t0 = Date.now(); await p.click('#btnHear'); await p.waitForFunction(() => window.__kouyi.T.item && window.__kouyi.T.st === '', null, { timeout: 40000 }); console.log(`        누른 뒤 ${((Date.now() - t0) / 1000).toFixed(1)}초: ${await said(p)}`); assert(norm(TRY).startsWith(norm(await said(p)).slice(0, 8)), await said(p)); await clean(o); });
    await browser.close();

    // 우리말 인식기: 그 인식기를 만든 곳의 시험 소리(“주민등록증을 보여 주시겠어요?”)
    const ko = path.join(S.KITDIR, 'ko3.wav'); try { if (!fs.existsSync(ko)) execFileSync('curl', ['-fsSL', '--retry', '2', '-o', ko, require('../src/asr/models.js').my[0].at[0].replace(/[^/]+$/, 'test_wavs/3.wav')]); } catch (e) { console.log('  우리말 시험 소리를 받지 못해 건너뜀'); return; }
    browser = await launch(wavOf('ko', ko, 'adelay=1500,apad=pad_dur=30'));
    await t('내 우리말도 이 기기에서: 인터넷이 끊긴 채로 우리말을 듣고 중국어로 옮겨 세 가지가 아니라 하나를 보인다. 뜻을 되읽어 준다', async () => {
      const o = await open({ fake: false, key: false, h: 1000 }), p = o.page; for (const k of ['zh', 'my']) assert(/saved|have/.test(await T(p, k => window.__kouyi.kitSave(k), k)), k); await o.ctx.setOffline(true); await p.click('#btnKo'); await p.waitForFunction(() => /주민등록증/.test(((document.querySelector('#mkText') || {}).value || '') + ((document.querySelector('#make') || {}).textContent || '')), null, { timeout: 60000 }); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length >= 1, null, { timeout: 60000 }); const x = await text(p, '#mkOpts'); console.log('        ' + x); assert(/身份证/.test(x), x); assert.strictEqual(await T(p, () => window.__srLog.length), 0); await p.screenshot({ path: path.join(OUT, 'own-ko.png') }); await clean(o);
    });
    await browser.close();
  }
})();
