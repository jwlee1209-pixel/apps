// 앱 인식기·앱 번역기 시험(웹 판): node test/e2e-own.js [고를 글자]   먼저 node build.js
//  1부 흉내 일꾼(own-mocks.js): 언제 무슨 글이 오는지 시험이 정해, 까다로운 때를 본다 — 듣기를 끊고 답하기, 도중에 고장, 받는 중에 옮겨 가기, 인터넷 끊김
//  2부 진짜 모형·진짜 소리: 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(gwi-teugi-kit, 약 110MB, 영어 귀 트기 시험과 함께 씀)에 둔다. 마이크는 크롬의 가짜 마이크에 소리 파일을 넣는다. ffmpeg 필요
//    소리: src/asr/news.mp3(지어낸 뉴스 19초, 분당 216낱말) · test/horse.mp3(지어낸 말 이야기, Kokoro TTS 로 합성) · test/ko.mp3(지어낸 우리말 두 마디, Supertonic 3 으로 합성)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), zlib = require('zlib'), crypto = require('crypto'), assert = require('assert'), { execFileSync } = require('child_process');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), { FAKE_EAR, FAKE_MT, FAKE_EN, FAKE_MY, OWN_PAGE, SPY } = require('./own-mocks');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'), WEB = path.join(ROOT, 'dist', 'web', 'talk'), BASE = 'https://jwlee1209-pixel.github.io/apps/talk/', KITDIR = path.join(os.tmpdir(), 'gwi-teugi-kit'), KEY = 'sk-ant-test-0000000000000000000000';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] || '';
let fails = 0, count = 0;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; const t0 = Date.now(); try { await fn(); console.log('  ok  ', name + (process.env.TIME ? ` (${((Date.now() - t0) / 1000).toFixed(1)}초)` : '')); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 6).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), text = (p, q) => p.$eval(q, e => e.textContent).catch(() => ''), plain = b => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b);
const TYPE = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', mjs: 'application/javascript', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg' };
let browser;
// key Claude 키, fake 흉내 일꾼(false 면 진짜), net 모형을 나눠 주는 흉내 서버의 상태
async function open(o = {}) {
  const seed = { 'talk.v1': { settings: Object.assign({ auto: false, listen: 'flow', kit: 'no', pack: 'no' }, o.set), sit: o.sit || 'daily', note: o.note || '' } };
  if (o.store) Object.assign(seed['talk.v1'], o.store);
  if (o.key !== false) seed['talk.key'] = { key: KEY, err: '' };
  const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, isMobile: !!o.ua, hasTouch: !!o.ua, permissions: o.deny ? [] : ['microphone'] });
  if (!o.ctx) {
    await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(o.sr === false ? NO_SR : SR_MOCK); await ctx.addInitScript(API_MOCK); await ctx.addInitScript(SPY);
    await ctx.addInitScript(x => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); for (const k in x) localStorage.setItem(k, JSON.stringify(x[k])); }, seed);
    if (o.pre) await ctx.addInitScript(o.pre);
    await ctx.route(BASE + '**', r => { const f = new URL(r.request().url()).pathname.replace('/apps/talk/', '') || 'index.html', fp = path.join(WEB, f); if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' }); if (o.log && /^asr/.test(f)) o.log.push(f); return r.fulfill({ status: 200, headers: { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }, body: fs.readFileSync(fp) }); });
    const N = o.net || { bad: 'fail' };
    await ctx.route('https://huggingface.co/**', async r => {
      const big = N.big && N.big[r.request().url()];       // 인터넷 없이 쓸 큰 파일: 토막(Range)으로 준다. cut 이만큼 준 뒤로는 끊긴다
      if (big) {
        const g = /bytes=(\d+)-(\d+)/.exec(r.request().headers().range || ''), H = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' };
        if (N.cut !== undefined && N.sent >= N.cut) return r.abort('connectionreset').catch(() => {});
        N.sent = (N.sent || 0) + 1; (N.parts = N.parts || []).push(big.name + (g ? '@' + g[1] : ''));
        if (N.lag) await wait(N.lag);
        const b = big.data || (big.data = fs.readFileSync(big.file)); return r.fulfill(g ? { status: 206, headers: H, body: b.subarray(+g[1], +g[2] + 1) } : { status: 200, headers: H, body: b }).catch(() => {});
      }
      const u = r.request().url(), n = new URL(u).pathname.split('/').pop().replace(/\.gz$/, ''), H = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }, first = /csukuangfj|mukowaty/.test(u), mode = N.bad === 'first' ? (first ? 'fail' : '') : N.bad === 'junk' ? (first ? 'junk' : '') : N.bad;
      if (o.log) o.log.push(n + (first ? '' : '(둘째)'));
      if (N.slow) await wait(N.slow);
      if (mode === 'fail') return r.fulfill({ status: 503, headers: H, body: 'busy' }).catch(() => {});
      const b = fs.readFileSync(path.join(KITDIR, N.map[n])); return r.fulfill({ status: 200, headers: H, body: mode === 'junk' ? Buffer.alloc(b.length, 7) : first ? b : plain(b) }).catch(() => {});
    });
    await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ status: 404, body: 'nf' }));
    await ctx.route('https://api.mymemory.translated.net/**', r => { (o.mm || []).push(r.request().url()); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: '서버뜻' } }) }); });
  }
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(BASE); await page.waitForSelector('#talk'); await page.waitForFunction(() => window.__talk.KIT.ear.st);
  await page.evaluate(OWN_PAGE);
  await page.evaluate(() => Object.assign(window.__talk.PACE, { beat: 330, haste: 130, rest: 60, own: 40 }));      // 시험의 말은 빠르다 → 묻는 박자도 그만큼
  if (o.fake !== false) await fake(page, o.ear, o.ko, '', o.en, o.my);
  if (o.off) { await ctx.setOffline(true); await page.waitForFunction(() => window.__talk.netOff()); }
  return { ctx, page, errors };
}
// en·my 를 주면 인터넷 없이 쓰는 둘도 받아 둔 것으로 본다. ear 를 false 로 주면 앱 인식기도 받지 않은 것
async function fake(p, ear, ko, st, en, my) {
  await p.evaluate(([e, k, s, n, m]) => { const { KIT, KIT_SRC } = window.__talk; KIT_SRC.ear = e; KIT_SRC.mt = k; if (n) KIT_SRC.en = n; if (m) KIT_SRC.my = m; for (const K of [KIT.ear, KIT.ko, ...(n ? [KIT.en] : []), ...(m ? [KIT.my] : [])]) { K.files = []; K.st = ''; } window.__fakeSt = s; }, [FAKE_EAR(ear), FAKE_MT(ko), st || '', en ? FAKE_EN(en) : '', my ? FAKE_MY(my) : '']);
  await p.evaluate(async () => { await window.__talk.kitCheck(); const { KIT } = window.__talk; if (window.__fakeSt === 'no-ko') { KIT.ko.st = 'need'; KIT.ko.miss = 4e7; } });
}
const T = (p, f, a) => p.evaluate(f, a), items = p => T(p, () => window.__talk.cur().items.map(x => [x.who, x.en, x.ko]));
const heard = async p => { await p.waitForFunction(() => window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__talk.KIT.ear.st === 'ok'); await T(p, () => { window.__own.till = 0; }); };      // 소리가 일꾼에게 닿고 있는지
const listen = async p => { await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.T.open); await T(p, () => { window.__talk.T.onAt = 0; }); await heard(p); };   // onAt: 시험의 말은 사람보다 빨라, 0.35초 안의 두 번째 누름(잇달아 눌린 것)으로 보이지 않게
const say = (p, s, rest = true) => T(p, async ([s, rest]) => { await window.__own.say(s); if (rest) window.__own.rest(); }, [s, rest]), done = p => p.waitForFunction(() => window.__talk.T.st === '' && !window.__talk.T.busy);
const setting = async (p, id) => { await p.click('#btnMenu'); await p.click('#btnSet'); await p.click(`[data-set=${id}]`); };
const clean = o => { assert.deepStrictEqual(o.errors, []); return o.ctx.close(); };

(async () => {
  const wavOf = (name, src, af) => { const f = path.join(os.tmpdir(), `talk-${name}.wav`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ar', '48000', '-ac', '1', '-af', af, f]); return f; };
  const launch = wav => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(wav ? [`--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] });
  browser = await launch();
  console.log('1부. 흉내 일꾼');

  await t('Claude 키가 있을 때: 앱 인식기가 적고, 앱 번역기의 초벌이 먼저, Claude 의 번역이 마무리한다. 말하는 도중의 글은 Claude 에게 묻지 않는다', async () => {
    const o = await open(), p = o.page;
    await listen(p); assert.strictEqual(await T(p, () => window.__srLog.length), 0, '브라우저 인식기를 켜지 않는다'); assert(await p.$('#btnHear.on.lvl'));
    await T(p, () => window.__own.say('We breezed him last Saturday and he came out of it in good shape', 0.3, 160)); await p.waitForFunction(() => /^앱뜻 We breezed him/.test(document.querySelector('#bLiveKo').textContent)); assert.match(await text(p, '#bLive'), /We breezed him last Saturday/);
    await say(p, 'today. The reserve is seventy-five thousand dollars.'); await p.waitForFunction(() => window.__talk.cur().items.length === 2 && window.__talk.cur().items.every(x => /^뜻/.test(x.ko)));
    const it = await items(p); assert.deepStrictEqual(it.map(x => x[1]), ['We breezed him last Saturday and he came out of it in good shape today.', 'The reserve is $75,000.']); assert(it[1][2].startsWith('뜻 The reserve is $75,000'));
    const asked = await T(p, () => window.__api.log.map(x => x.body.messages[0].content.split('PIECES TO TRANSLATE NOW:\n')[1])); assert(asked.length >= 1 && asked.every(x => !/…/.test(x)), '말하는 중인 글은 묻지 않는다 ' + JSON.stringify(asked));
    await p.click('#btnHear'); await done(p); await p.waitForFunction(() => document.querySelectorAll('#opts .opt[data-i]').length === 4); await clean(o);
  });

  await t('초벌은 제 번역이 올 때까지 그 줄에 흐리게 남았다가 바뀐다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.first = 1500; });
    await listen(p); await say(p, 'You can stay in the guest house tonight.'); await p.waitForSelector('.ln .ko.soft'); assert.match(await text(p, '.ln .ko.soft'), /^앱뜻 You can stay in the guest house tonight\.$/); assert.strictEqual((await items(p))[0][2], '', '초벌은 저장하지 않는다');
    await p.waitForFunction(() => /^뜻/.test(document.querySelector('.ln .ko').textContent) && !document.querySelector('.ln .ko.soft'));
    // 초벌을 만들 새도 없이 한꺼번에 온 짧은 말도
    await say(p, 'Come in.'); await p.waitForFunction(() => { const x = document.querySelectorAll('.ln .ko')[1]; return x && x.classList.contains('soft') && x.textContent === '들어오세요.'; }, null, { timeout: 1300 }); await p.waitForFunction(() => window.__talk.cur().items.every(x => /^뜻/.test(x.ko))); await clean(o);
  });

  await t('키 없이: 앱 번역기가 마무리까지 하고, 바깥으로 아무것도 보내지 않는다. ‘키 없이 쓰기’ 안내도 바뀐다', async () => {
    const mm = [], o = await open({ key: false, mm }), p = o.page; await p.waitForFunction(() => /지금은 앱 번역기로 옮겨요/.test((document.querySelector('#setup') || {}).textContent || '')); assert.strictEqual(await p.locator('#btnMt').count(), 0);
    await listen(p); await say(p, 'The big truck is late today. How long are you planning to stay?'); await p.waitForFunction(() => window.__talk.cur().items.length === 2 && window.__talk.cur().items.every(x => x.ko)); assert.deepStrictEqual((await items(p)).map(x => x[2]), ['앱뜻 The big truck is late today.', '얼마나 머무르실 예정인가요?'], '앱이 아는 문장은 적어 둔 우리말로');
    await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3, '기본 답 보기'); assert.deepStrictEqual([await T(p, () => window.__api.log.length), mm.length], [0, 0]);
    // 써 넣은 말도 앱 번역기로
    await T(p, () => window.__talk.partnerSaid('The barn is closed today')); await p.waitForFunction(() => /^앱뜻 The barn/.test((document.querySelector('#bKo') || {}).textContent || ''));
    // 깨진 글자가 섞여 오면 한 번 더 옮긴다
    await T(p, () => window.__talk.partnerSaid('We need the garbled one')); await p.waitForFunction(() => /앱뜻 .*garbled/.test((document.querySelector('#bKo') || {}).textContent || '')); assert(!/\ufffd|깨진/.test(await text(p, '#bKo'))); await clean(o);
    // 간이 번역을 켜 두었던 사람도: 앱 번역기가 준비되면 첫 화면의 알림이 그에 맞게 바뀐다
    const q = await open({ key: false, set: { mt: true } }); await q.page.waitForFunction(() => /지금은 앱 번역기로 옮겨요/.test((document.querySelector('#setup') || {}).textContent || '')); await clean(q);
  });

  await t('단추를 눌러 끝내면: 아직 적지 못한 마지막 소리까지 적은 뒤에 답 보기를 만든다', async () => {
    const o = await open({ ear: { tail: 'to see him walk?', late: 500 } }), p = o.page;
    await listen(p); await say(p, 'We have a colt for you. Would you like', false); await p.click('#btnHear'); await p.waitForFunction(() => /마치는 중/.test(document.querySelector('#btnHear').textContent)); await done(p);
    const it = await items(p); assert.deepStrictEqual(it.map(x => x[1]), ['We have a colt for you.', 'Would you like to see him walk?']); assert(await p.locator('#opts .opt[data-i]').count() === 4); await clean(o);
  });

  await t('듣다가 한마디 단추를 누르면: 바로 말하고, 마저 적은 끝말은 내 말 앞의 제자리에 들어가 번역된다', async () => {
    const o = await open({ ear: { tail: 'okay with that?', late: 700 }, set: { auto: true } }), p = o.page; await T(p, () => { window.__speechMs = 300; });
    await listen(p); await say(p, 'I want to wait two weeks. Are you', false); await p.waitForFunction(() => window.__talk.cur().items.length === 1);
    await p.click('#chips button:has-text("감사합니다")'); await p.waitForFunction(() => window.__speech.length === 1); assert.strictEqual((await items(p)).filter(x => x[0] === 'you').length, 1, '끝말을 기다리지 않고 말한다');
    await p.waitForFunction(() => window.__talk.cur().items.filter(x => x.who === 'you').length === 2); const it = await items(p); assert.deepStrictEqual(it.map(x => [x[0], x[1]]).slice(0, 2).concat([[it[2][0], '']]), [['you', 'I want to wait 2 weeks.'], ['you', 'Are you okay with that?'], ['me', '']]);
    await p.waitForFunction(() => window.__talk.cur().items.filter(x => x.who === 'you').every(x => /^뜻/.test(x.ko)));
    // 말한 뒤 저절로 다시 들을 때도 앞의 끝말이 새 말과 섞이지 않는다
    await p.waitForFunction(() => window.__talk.T.st === 'hear' && window.__talk.T.open); await heard(p); await say(p, 'Good. See you then.'); await p.waitForFunction(() => window.__talk.cur().items.length === 5); assert.deepStrictEqual((await items(p)).map(x => x[1]).slice(3), ['Good.', 'See you then.']); await clean(o);
  });

  await t('듣기를 끊은 때 아직 한 문장도 없었어도: 끝말이 내 말 앞에 들어가고, 그것이 답할 말이 된다', async () => {
    const o = await open({ ear: { tail: 'Do you have a reservation?', late: 500 } }), p = o.page;
    await listen(p); await p.click('#starters .opt[data-i="0"] .say'); await p.waitForFunction(() => window.__talk.cur().items.length === 2); assert.deepStrictEqual((await items(p)).map(x => [x[0], x[1]]), [['you', 'Do you have a reservation?'], ['me', 'Excuse me, may I ask you something?']]);
    assert.strictEqual(await T(p, () => window.__talk.T.item.en), 'Do you have a reservation?'); await p.waitForFunction(() => /^뜻/.test(window.__talk.T.item.ko)); assert(await p.locator('#board .en').count() && await p.locator('.mine').count()); await clean(o);
  });

  await t('듣다가 새 대화를 열거나 글로 쓰기를 눌러도: 끝말은 그 대화에 남고, 쓰던 자리를 빼앗지 않는다', async () => {
    const o = await open({ ear: { tail: 'on the farm.', late: 400 } }), p = o.page;
    await listen(p); await say(p, 'He is quiet. He lives', false); await p.click('#btnType'); await p.fill('#mkText', '쓰는 중'); await wait(700); assert.strictEqual(await p.evaluate(() => document.activeElement.id + document.activeElement.value), 'mkText쓰는 중'); assert.deepStrictEqual((await items(p)).map(x => x[1]), ['He is quiet.', 'He lives on the farm.']);
    await p.click('#btnMkClose'); await listen(p); await say(p, 'She is his sister. She was born', false); await p.click('#btnNew'); await wait(800); const s = await T(p, () => [window.__talk.cur().items.length, window.__talk.store.past[0].items.map(x => x.en)]); assert.deepStrictEqual(s, [0, ['He is quiet.', 'He lives on the farm.', 'She is his sister.', 'She was born on the farm.']]);
    // 지운 대화는 뒤늦게 적힌 말이 되살리지 않는다
    await listen(p); await say(p, 'We are leaving soon. I will', false); await T(p, () => { window.__talk.KIT.ear.w.postMessage({ cfg: { late: 2500 } }); window.__talk.go('settings', true, 'log'); }); await p.click('#wipeBtn'); await p.click('#cfYes'); await wait(2800); assert.deepStrictEqual(await T(p, () => [window.__talk.store.past.length, window.__talk.cur().items.length]), [0, 0]); await clean(o);
  });

  await t('인식기가 켜지지 않으면 그 자리에서 브라우저 인식기로 듣고, 알린다', async () => {
    const o = await open({ ear: { fail: true } }), p = o.page; await T(p, () => { window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__talk.T.open); assert.match(await text(p, '#toast'), /브라우저 인식기로 들어요/); await T(p, () => window.__voice.say('good morning everyone')); await p.waitForFunction(() => window.__talk.cur().items.length === 1);
    assert.match(await text(p, '#kitBar'), /앱 인식기를 받지 못했어요.*다시 받기/); await p.click('#btnHear'); await done(p); await clean(o);
  });

  await t('듣는 도중에 인식기가 죽으면: 적은 글은 남기고 브라우저 인식기로 이어 듣는다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__voice.on = true; }); await listen(p); await say(p, 'He came from the sale. We like him', false);
    await T(p, () => window.__talk.KIT.ear.w.postMessage({ die: 1 })); await p.waitForFunction(() => window.__srLog.length === 1); await wait(80); await T(p, () => window.__voice.say('he is a nice horse')); await p.waitForFunction(() => window.__talk.cur().items.length === 3);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['He came from the sale.', 'We like him.', 'He is a nice horse.']); assert.strictEqual(await T(p, () => new Set(window.__talk.cur().items.map(x => x.t)).size), 1, '한 묶음으로'); await clean(o);
  });

  await t('받는 동안은 브라우저 인식기로 듣다가, 다 되면 말이 쉴 때 앱 인식기로 옮긴다. 낱말이 빠지거나 겹치지 않는다', async () => {
    const o = await open({ pre: () => { const d = navigator.mediaDevices, g = d.getUserMedia.bind(d); window.__gum = []; d.getUserMedia = c => { window.__gum.push(window.__srLive); return g(c); }; } }), p = o.page; await T(p, () => { window.__talk.KIT.ear.st = 'need'; window.__voice.on = true; });
    await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1 && window.__talk.T.open); await T(p, () => window.__voice.say('we have three horses for you', 90)); await T(p, () => { window.__talk.KIT.ear.st = 'have'; window.__talk.kitLoad('ear'); });
    await p.waitForFunction(() => window.__own.gen() && window.__talk.T.mic.own); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 꺼졌다'); await heard(p); assert.deepStrictEqual(await T(p, () => window.__gum), [0], '브라우저 인식기가 마이크를 놓은 뒤에 잡는다'); await say(p, 'They are in the barn.'); await p.waitForFunction(() => window.__talk.cur().items.length === 2);
    assert.deepStrictEqual((await items(p)).map(x => x[1]), ['We have three horses for you.', 'They are in the barn.']); assert.deepStrictEqual(await T(p, () => window.__voice.lost), []); await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count()); await clean(o);
  });

  await t('한마디씩: 말이 멈추면 저절로 끝내고 한 번에 번역한다. 소리가 없으면 알린다', async () => {
    const o = await open({ set: { listen: 'turn' } }), p = o.page; await listen(p); assert.match(await text(p, '#btnHear'), /누르면 바로 번역해요/); await T(p, () => window.__own.say('How long are you planning to stay?')); await p.waitForFunction(() => /How long are you planning/.test((document.querySelector('#bLive') || {}).textContent || ''));
    await T(p, () => window.__talk.KIT.ear.w.postMessage({ cfg: { v: 0.0001 } })); await p.waitForFunction(() => window.__talk.T.item && window.__talk.T.opts.length === 4 && !window.__talk.T.busy); assert.strictEqual(await text(p, '#bKo'), '얼마나 머무르실 예정인가요?'); assert.strictEqual(await T(p, () => window.__srLog.length), 0);
    // 시끄러워 소리 크기로는 모를 때: 글조각이 들린 때로
    await T(p, () => window.__talk.KIT.ear.w.postMessage({ cfg: { v: 0.05 } })); await listen(p); await T(p, async () => { await window.__own.say('Is this your bag?'); window.__own.rest(4); }); await p.waitForFunction(() => window.__talk.T.st === '' && window.__talk.T.item.raw === 'Is this your bag?'); await clean(o);
  });

  await t('우리말로 말하기는 브라우저 인식기로. 앱 인식기가 마이크를 놓은 뒤에 켠다', async () => {
    const o = await open(), p = o.page; await listen(p); await say(p, 'Can you come tomorrow?'); await p.waitForFunction(() => window.__talk.cur().items.length === 1); await T(p, () => { window.__sr.push({ say: ['내일은 안 돼요'] }); window.__at = Date.now(); }); await p.click('#btnKo');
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
    await listen(p); await say(p, 'Good morning.'); await p.waitForFunction(n => window.__talk.cur().items.length === n, 1); assert.strictEqual(await T(p, () => window.__micHeld()), 1); await say(p, 'How long will you stay', false); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0, null, { timeout: 1500 }); await p.waitForFunction(n => window.__talk.cur().items.length === n, 2);      // 말하던 것도 문장으로 남는다
    const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '다른 앱의 브라우저 인식기가 우리말을 듣는다'); assert.deepStrictEqual(q.errors, []); await q.page.close(); assert.strictEqual(await T(p, () => !!window.__talk.T.flow), true, '뒤의 앱은 듣기를 잃지 않는다'); assert.doesNotMatch(await text(p, '#toast'), /다른 통역 앱/);
    // 서로 알리는 길이 없는 앱(이 고침이 없는 판, 다른 브라우저)이 켜도 마이크는 이미 놓여 있다
    const z = await open({ ctx: o.ctx, pre: () => { window.BroadcastChannel = undefined; } }); await speakKo(z.page); assert.strictEqual(await T(z.page, () => window.__deaf), 0); await z.page.close();
    await hide(p, false); await p.waitForFunction(() => window.__micHeld() === 1 && window.__talk.T.st === 'hear' && window.__talk.T.open && !window.__talk.T.flow.lag); await heard(p); await say(p, 'The barn opens at six.'); await p.waitForFunction(n => window.__talk.cur().items.length === n, 3); assert.strictEqual(await T(p, () => new Set(window.__talk.cur().items.map(x => x.t)).size), 1, '한 묶음으로 이어진다'); await p.click('#btnHear'); await done(p); await p.waitForFunction(() => window.__micHeld() === 0);
    // 벗어나 있는 동안 오래 지났으면 켜지 않는다
    await listen(p); await hide(p, true); await p.waitForFunction(() => window.__micHeld() === 0); await T(p, () => { const n = Date.now; Date.now = () => n() + 700000; }); await hide(p, false); await p.waitForFunction(() => window.__talk.T.st === ''); assert.strictEqual(await T(p, () => window.__micHeld()), 0); await clean(o);
    const c = await open({ pre: droid }); await listen(c.page); await hide(c.page, true); await wait(400); assert.strictEqual(await T(c.page, () => window.__micHeld()), 1, '컴퓨터는 다른 탭을 봐도 듣는다'); await clean(c);
  });
  await t('화면을 나눠 두 통역 앱이 함께 보일 때: 나중에 듣기 시작한 앱이 마이크를 쓰고, 앞의 앱은 놓고 알린다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await listen(p); await say(p, 'Good morning.'); await p.waitForFunction(n => window.__talk.cur().items.length === n, 1); const q = await open({ ctx: o.ctx }); await speakKo(q.page); assert.strictEqual(await T(q.page, () => window.__deaf), 0, '앞의 앱이 놓은 뒤에 켠다'); assert.match(await text(p, '#toast'), /다른 통역 앱이 마이크를 써서/); assert.deepStrictEqual(await T(p, () => [window.__talk.T.st, !!window.__talk.T.flow, window.__micHeld()]), ['', false, 0]); await p.waitForFunction(n => window.__talk.cur().items.length === n, 1); await clean(o);
  });
  await t('상대 말 듣기를 막 누르고 곧바로 ‘우리말로 말하기’를 눌러도: 뒤늦게 열린 마이크까지 놓은 다음에 브라우저 인식기를 켠다', async () => {
    const o = await open({ ua: DROID, pre: droid }), p = o.page; await T(p, () => { window.__gumMs = 600; }); await p.click('#btnHear'); await wait(120); await speakKo(p); const g = await T(p, () => [window.__deaf, window.__srLog.length, window.__srLog[0].at - window.__freed]); assert.deepStrictEqual(g.slice(0, 2), [0, 1]); assert(g[2] >= 200, `마이크를 놓고 ${g[2]}ms 뒤`); await clean(o);
  });
  await t('다른 앱이 마이크를 쥐고 있어 브라우저 인식기가 한 소리도 듣지 못하면: 받아 둔 앱 인식기로 바꿔 듣고 다시 말해 달라고 알린다. 받지 않았으면 까닭을 알린다', async () => {
    let o = await open({ ua: DROID, pre: droid, my: {}, }), p = o.page; await T(p, () => { localStorage.setItem('mic.other', '1'); });
    const press = async n => { await p.click('#btnKo'); await p.waitForFunction(() => window.__talk.T.st === 'ko' && window.__my.gen() && window.__sound.includes(window.__my.gen()) && window.__talk.KIT.my.st === 'ok'); assert.strictEqual(await T(p, () => window.__srLog.length), n); await toastIs(p, '앱 인식기로 바꿨어요\\. 처음부터 다시 말해 주세요'); await T(p, () => window.__my.say('화장실이 어디예요')); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); await p.click('#btnMkClose'); await p.waitForFunction(() => window.__micHeld() === 1); await T(p, () => { window.__sr.length = 0; }); };
    await press(1); await press(2);
    // 잇달아 두 번 듣지 못했으면 10분 동안은 헛걸음 없이 처음부터 앱 인식기로. 그 뒤에는 다시 브라우저 인식기로
    await p.click('#btnKo'); await p.waitForFunction(() => window.__talk.T.st === 'ko' && window.__talk.T.mic && window.__talk.T.mic.own); assert.strictEqual(await T(p, () => window.__srLog.length), 2); await p.click('#btnMkClose'); await p.waitForFunction(() => window.__talk.T.st === ''); await T(p, () => { localStorage.removeItem('mic.other'); window.__talk.MIC.muteAt -= 600001; }); await p.waitForFunction(() => window.__micHeld() === 0); await speakKo(p); assert.deepStrictEqual(await T(p, () => [window.__srLog.length, window.__talk.MIC.mute]), [3, 0]); await clean(o);
    o = await open({ ua: DROID, pre: droid }); p = o.page; await T(p, () => { localStorage.setItem('mic.other', '1'); window.__talk.KIT.my.st = 'need'; }); await p.click('#btnKo'); await toastIs(p, '말소리가 전혀 들어오지 않았어요.*다른 통역 앱'); assert(await T(p, () => window.__deaf) >= 1); assert.strictEqual(await T(p, () => window.__talk.T.st), ''); await clean(o);
  });
  await t('인식기가 아직 바쁘면(앞 듣기를 막 끝냄) 잠깐 뒤 다시 켜고, 스스로 그만두면 까닭을 알린다', async () => {
    const o = await open({ ua: DROID }), p = o.page; await T(p, () => window.__sr.push({ say: [], error: 'audio-capture' }, { say: ['화장실이 어디예요'] })); await p.click('#btnKo'); await p.waitForFunction(() => document.querySelectorAll('#mkOpts .opt[data-i]').length > 0); assert.strictEqual(await T(p, () => window.__srLog.length), 2); await p.click('#btnMkClose');
    await T(p, () => window.__sr.push(...Array.from({ length: 5 }, () => ({ say: [], error: 'aborted' })))); await p.click('#btnKo'); await toastIs(p, '마이크를 다른 곳에서 쓰고 있어요'); await clean(o);
  });

  await t('자동 말하기: 앱 인식기로 듣다가 우리말로 말하면 바로 영어로 말하고, 다시 앱 인식기로 이어 듣는다', async () => {
    const o = await open({ set: { auto: true, koAuto: true } }), p = o.page; await listen(p); await say(p, 'Can you come tomorrow?'); await p.waitForFunction(() => window.__talk.cur().items.length === 1); const n = await T(p, () => window.__own.gen()); await T(p, () => window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'], gap: 80 })); await p.click('#btnKo');
    await p.waitForFunction(() => window.__speech.length === 1 && window.__talk.T.st === 'hear' && window.__talk.T.open); assert.deepStrictEqual(await T(p, () => window.__speech.map(x => x.text)), ["I can't make it tomorrow."]); await p.waitForFunction(g => window.__own.gen() !== g, n); assert.strictEqual(await T(p, () => window.__srLog.length), 1); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 놓았다');
    await heard(p); await say(p, 'How about Friday?'); await p.waitForFunction(() => window.__talk.cur().items.length === 3); assert.deepStrictEqual((await items(p)).map(x => x[0]), ['you', 'me', 'you']); assert.strictEqual(await T(p, () => window.__speech.length), 1); await clean(o);
  });

  // ── 인터넷이 없을 때: 우리말 → 영어
  const MED = { say: [['허리가 아파|back', 'My back hurts.'], ['약을|medicine', "I'm taking medicine."], ['우산 있어요\\?', 'Do you have an umbrella?'], ['(?:우산|umbrella) 있어요\\.', 'I have an umbrella.'], ['시간 있어요\\.', 'I have time.'], ['세 시|3시', 'I will come at four.'], ['Seoul', 'I lived in Seoul.']] }, BACK = { say: [['taking medicine', '허리가 아파서 약을 먹고 있습니다.'], ['Do you have an umbrella', '우산이 있나요?'], ['I have an umbrella', '우산이 있습니다.'], ['I have time', '시간이 있습니다.'], ['at four', '네 시에 오겠습니다.']] };
  const talkKo = async (p, s) => { await T(p, s => { window.__sr.push({ say: [s] }); }, s); await p.click('#btnKo'); }, spoke = p => T(p, () => window.__speech.map(x => x.text)), calls = p => T(p, () => window.__api.log.length), said = (p, n) => p.waitForFunction(n => window.__speech.length === n && window.__talk.T.st !== 'say', n), txt = (p, q) => p.$eval(q, e => e.innerText.replace(/\s+/g, ' ').trim());

  await t('비행기 모드 + 자동 말하기: 우리말로 말하면 이 기기 안에서 옮겨 바로 영어로 말한다. 정해 둔 문장은 그대로, 옮긴 것은 뜻을 보여 준다', async () => {
    const o = await open({ set: { koAuto: true }, sit: 'entry', en: MED, my: {}, ko: BACK, off: true }), p = o.page; assert.match(await txt(p, '#setup'), /인터넷이 없어 이 기기 안에서 통역해요.*틀릴 수 있어요/); assert(await p.$eval('#kitBar', e => e.hidden));
    await talkKo(p, '회의에 참석하러 왔습니다'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ["I'm here to attend a meeting."]); assert.strictEqual(await p.locator('#said').count(), 0, '정해 둔 문장에는 되옮긴 뜻을 붙이지 않는다'); assert.strictEqual(await T(p, () => (window.__asked || []).length), 0);
    await talkKo(p, '감사합니다 내게'); await said(p, 2); assert.strictEqual((await spoke(p))[1], 'Thank you.');
    await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await said(p, 3); assert.strictEqual((await spoke(p))[2], "My back hurts. I'm taking medicine."); assert.match(await txt(p, '#said'), /영어의 뜻 허리가 아파서 약을 먹고 있습니다\./); assert.deepStrictEqual((await items(p)).pop(), ['me', "My back hurts. I'm taking medicine.", '허리가 아파서 약을 먹고 있어요']);
    assert.strictEqual(await calls(p), 0, '바깥에 묻지 않는다'); assert.strictEqual(await p.locator('#setup').count(), 0, '대화를 시작한 뒤에는 알림이 자리를 차지하지 않는다'); await clean(o);
  });

  await t('앱 번역기의 우리말은 높임말로: 써 넣은 말도, 듣는 중의 초벌도, 끊긴 문장도. 흔한 한마디는 정해 둔 말로. 호텔에서는 손님, 내 영어의 뜻에서는 선생님', async () => {
    const BAN = { say: [['What can I do', '내가 너를 위해 무엇을 할 수 있니?'], ["can't stop", '너는 여기서 멈출 수 없다.'], ['truck', '큰 트럭이 늦었다.'], ['your umbrella', '나는 당신의 우산을 가지고 있다.']] };
    const o = await open({ key: false, sit: 'hotel', ko: BAN }), p = o.page, typed = async (s, ko) => { await T(p, s => window.__talk.partnerSaid(s), s); await p.waitForFunction(k => ((document.querySelector('#bKo') || {}).textContent || '').trim() === k, ko); };
    await typed('Hello. What can I do for you?', '안녕하세요. 무엇을 도와드릴까요?'); await typed("You can't stop here.", '손님은 여기서 멈출 수 없습니다.'); assert.strictEqual((await items(p)).pop()[2], '손님은 여기서 멈출 수 없습니다.', '대화 기록에도 높임말로');
    await p.click('#btnNew'); await listen(p); await T(p, () => window.__own.say('The big truck is late today and', 0.3, 160)); await p.waitForFunction(() => document.querySelector('#bLiveKo').textContent === '큰 트럭이 늦었습니다.'); await say(p, 'tomorrow.'); await p.waitForFunction(() => window.__talk.cur().items.length === 1 && window.__talk.cur().items[0].ko === '큰 트럭이 늦었습니다.'); await clean(o);
    const u = await open({ set: { koAuto: true }, sit: 'hotel', en: { say: [['.', 'I have your umbrella.']] }, my: {}, ko: BAN, off: true }); await talkKo(u.page, '선생님 우산은 저한테 있어요'); await said(u.page, 1); await u.page.waitForFunction(() => /저는 선생님의 우산을 가지고 있습니다\./.test((document.querySelector('#said') || {}).textContent || '')); await clean(u);
  });

  await t('묻는 말인지 알 수 없는 말: 자동이면 먼저 말하고 단추 하나로 바꿔 말한다. 자동이 아니면 둘을 나란히 보여 준다', async () => {
    let o = await open({ set: { koAuto: true }, en: MED, my: {}, ko: BACK, off: true }), p = o.page; await talkKo(p, '우산 있어요'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ['Do you have an umbrella?']); assert.strictEqual(await text(p, '#btnFlip'), '하는 말로 다시 말하기');
    await p.click('#btnFlip'); await said(p, 2); assert.strictEqual((await spoke(p))[1], 'I have an umbrella.'); assert.strictEqual(await p.locator('#btnFlip').count(), 0, '한 번 바꾼 것은 확실한 말이다'); assert.strictEqual((await items(p)).pop()[2], '우산 있어요');
    // 앱에 든 문장도: 짝이 앱에 있으면 그것으로, 없으면 번역기로
    await talkKo(p, '시간 있어요'); await said(p, 3); await p.click('#btnFlip'); await said(p, 4); assert.deepStrictEqual((await spoke(p)).slice(2), ['Do you have a minute?', 'I have time.']); await talkKo(p, '비싸요'); await said(p, 5); await p.click('#btnFlip'); await said(p, 6); assert.deepStrictEqual((await spoke(p)).slice(4), ["It's expensive.", 'Is it expensive?']); await clean(o);
    o = await open({ en: MED, my: {}, ko: BACK, off: true }); p = o.page; await talkKo(p, '우산 있어요'); await p.waitForSelector('#side .opt[data-i="1"]'); assert.deepStrictEqual(await p.$$eval('#side .opt[data-i] .tag', a => a.map(e => e.textContent)), ['묻는 말', '하는 말']); assert.deepStrictEqual(await spoke(p), []);
    assert.match(await text(p, '#mkHint'), /인터넷이 없어 이 기기 안에서 옮긴 기계 번역/); await p.click('#side .opt[data-i="1"] .say'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ['I have an umbrella.']); await clean(o);
  });

  await t('어긋나 보이는 번역은 자동이어도 소리 내지 않고, 까닭과 함께 보여 주고 고르게 한다', async () => {
    const o = await open({ set: { koAuto: true }, en: MED, my: {}, ko: BACK, off: true }), p = o.page; await talkKo(p, '저는 세 시에 올게요'); await p.waitForSelector('#mkWhy'); assert.match(await text(p, '#mkWhy'), /숫자 ‘3’이 달라졌을 수 있어요/); assert.deepStrictEqual(await spoke(p), []); assert.strictEqual(await p.$eval('#mkText', e => e.value), '저는 세 시에 올게요');
    await p.click('#side .opt[data-i="0"] .say'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ['I will come at four.']); await clean(o);
    // 되옮긴 뜻에 내 낱말이 없어도
    const u = await open({ set: { koAuto: true }, sit: 'hotel', en: { say: [['.', 'The handle is big.']] }, my: {}, ko: { say: [['handle', '손잡이가 커요.']] }, off: true }); await talkKo(u.page, '손잡이가 헐거워요'); await u.page.waitForSelector('#mkWhy'); assert.match(await text(u.page, '#mkWhy'), /‘헐거워요’의 뜻이 달라졌을 수/); assert.deepStrictEqual(await spoke(u.page), []); await clean(u);
    // 소리가 비슷한 정해 둔 문장이 있으면 되묻는다
    const q = await open({ set: { koAuto: true }, sit: 'air', en: { say: [['.', 'Please change to participant.']] }, my: {}, off: true }); await talkKo(q.page, '참가자리로 바꿔주세요'); await q.page.waitForSelector('#mkWhy'); assert.match(await text(q.page, '#mkWhy'), /‘창가 자리로 바꿔 주세요’라고 하셨나요/); assert.match(await txt(q.page, '#side'), /비슷한 말 창가 자리로 바꿔 주세요/); await clean(q);
  });

  await t('글로 쓴 우리말도 인터넷 없이. 내 용어를 쓰고, 영어로 쓴 것은 그대로 말한다', async () => {
    const o = await open({ set: { terms: 'Blue Farm=푸른목장' }, en: { say: [['Blue Farm', 'I am going to Blue Farm.']] }, my: {}, ko: { say: [['Blue Farm', '푸른목장에 가요.']] }, off: true }), p = o.page; await p.click('#btnType'); await p.fill('#mkText', '푸른목장에 가요'); await p.click('#mkGo'); await p.waitForSelector('#side .opt[data-i="0"]'); assert(await T(p, () => window.__asked.some(x => /Blue Farm에 가요/.test(x))));
    await p.click('#side .opt[data-i="0"] .say'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ['I am going to Blue Farm.']); await p.click('#btnType'); await p.fill('#mkText', 'see you at noon'); await p.click('#mkGo'); await said(p, 2); assert.strictEqual((await spoke(p))[1], 'See you at noon.'); assert.strictEqual(await calls(p), 0); await clean(o);
  });

  await t('받아 두지 않았으면: 앱에 든 문장은 그대로 말하고, 다른 말은 까닭과 받는 곳을 알린다. 받으라는 띠는 인터넷이 있을 때만', async () => {
    const o = await open({ set: { koAuto: true, pack: '' }, sit: 'entry' }), p = o.page; await p.waitForFunction(() => /인터넷이 없어도 우리말을 영어로.*약 1[67]\dMB/.test(document.querySelector('#kitBar').textContent)); await o.ctx.setOffline(true); await p.waitForFunction(() => document.querySelector('#kitBar').hidden && /받아 두지 않아/.test((document.querySelector('#setup') || {}).textContent || ''));
    await talkKo(p, '감사합니다'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ['Thank you.']); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await p.waitForSelector('#side .notice'); assert.match(await txt(p, '#side .notice'), /인터넷이 없어요.*‘인터넷 없이 쓰기’에서 받아 두면.*설정 열기/); assert.strictEqual(await calls(p), 0);
    await p.click('#side .notice .btn'); await p.waitForSelector('#offSet .packs li'); assert.deepStrictEqual(await p.$$eval('#offSet .packs li', a => a.map(e => e.dataset.st)), ['have', 'have', 'need', 'need']); assert.match(await text(p, '#offGo'), /모두 받아 두기\(약 1[67]\dMB\)/); await clean(o);
    // 아무것도 받지 않았을 때
    const z = await open({ key: false, set: { pack: '' }, off: true }); assert(await z.page.$eval('#kitBar', e => e.hidden), '키가 없어도 인터넷이 없으면 권하지 않는다'); await clean(z);
    const q = await open({ fake: false, sit: 'entry', off: true }); await q.page.waitForFunction(() => /인터넷이 없어요.*앱에 든 문장만/.test((document.querySelector('#setup') || {}).textContent || '')); await clean(q);
  });

  await t('인터넷이 붙어만 있고 Claude 에 닿지 않으면: 이 기기 안에서 옮겨 말하고, 2분 동안은 묻지 않는다. 다시 이어지면 Claude 로', async () => {
    const o = await open({ set: { koAuto: true }, en: MED, my: {}, ko: BACK }), p = o.page; await T(p, () => { window.__api.dead = true; window.__talk.partnerSaid('The barn is closed today'); }); await p.waitForFunction(() => /^앱뜻 The barn/.test((document.querySelector('#bKo') || {}).textContent || '') && !window.__talk.T.busy); assert.strictEqual(await p.locator('#sNote .notice').count(), 0, '앱 번역기가 이어받았으면 틀렸다는 칸은 없다'); assert(await p.locator('#opts .opt[data-i]').count() >= 3); await T(p, () => { window.__talk.AI.nap = 0; }); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await said(p, 1); assert.deepStrictEqual(await spoke(p), ["My back hurts. I'm taking medicine."]); assert.match(await text(p, '#toast'), /Claude에 닿지 않아 2분 동안/); const n = await calls(p); assert(n >= 1);
    await talkKo(p, '우산 있어요'); await said(p, 2); assert.strictEqual(await calls(p), n, '쉬는 동안에는 묻지 않는다'); assert.strictEqual(await T(p, () => window.__talk.aiOn()), false);
    await T(p, () => { window.__api.dead = false; window.dispatchEvent(new Event('online')); }); assert.strictEqual(await T(p, () => window.__talk.aiOn()), true); await talkKo(p, '내일은 시간이 안 돼요'); await said(p, 3); assert.strictEqual((await spoke(p))[2], "I can't make it tomorrow."); assert(await calls(p) > n); await clean(o);
  });

  await t('인터넷이 아주 느리면 7초만 기다리고 이 기기 안에서 옮긴다', async () => {
    const o = await open({ set: { koAuto: true }, en: MED, my: {}, ko: BACK }), p = o.page; await T(p, () => { window.__api.first = 60000; }); const t0 = Date.now(); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 15000 }); const ms = Date.now() - t0; assert(ms > 6000 && ms < 12000, ms + 'ms'); await clean(o);
  });

  await t('우리말 알아듣기: 브라우저 인식기가 서버에 닿지 못하면 그 자리에서 앱의 우리말 인식기로 듣고, 다음부터는 바로 그것으로', async () => {
    const o = await open({ set: { koAuto: true }, sit: 'entry', en: MED, my: {}, ko: BACK, off: true }), p = o.page; await T(p, () => { window.__sr.push({ error: 'network' }); }); await p.click('#btnKo'); await p.waitForFunction(() => window.__my.gen() && window.__sound.includes(window.__my.gen()) && window.__talk.T.open); await T(p, () => window.__my.say('회의에 참석하러 왔습니다.')); await said(p, 1); assert.deepStrictEqual(await spoke(p), ["I'm here to attend a meeting."]);
    const n = await T(p, () => window.__srLog.length); await wait(300); await p.click('#btnKo'); await p.waitForFunction(() => window.__my.gen() && window.__talk.T.open); assert.strictEqual(await T(p, () => window.__srLog.length), n, '30분은 처음부터 앱의 인식기로'); await T(p, () => window.__my.say('허리가 아파서 약을 먹고 있어요')); await said(p, 2);
    // 상대 말 듣기는 그대로 영어 인식기로
    await listen(p); await say(p, 'How long will you stay?'); await p.waitForFunction(() => window.__talk.cur().items.some(x => x.who === 'you' && x.ko === '얼마나 계실 예정이세요?')); await p.click('#btnHear'); await done(p); await clean(o);
    // 받아 두지 않았으면 까닭을 알린다
    const q = await open({ off: true }); await T(q.page, () => { window.__sr.push({ error: 'network' }); }); await q.page.click('#btnKo'); await q.page.waitForFunction(() => /인터넷/.test(document.querySelector('#side').textContent) && /받아 두/.test(document.querySelector('#side').textContent + document.querySelector('#toast').textContent)); await clean(q);
  });

  await t('우리말 알아듣기를 ‘앱 인식기’로 고르면 인터넷이 있어도 소리를 밖으로 보내지 않는다. 아무 말 없으면 끝낸다', async () => {
    const o = await open({ en: MED, my: {}, ko: BACK }), p = o.page; await setting(p, 'ko'); await p.click('.seg button:has-text("앱 인식기")'); assert.strictEqual(await T(p, () => window.__talk.store.settings.mine), 'own'); await p.click('#btnBack'); await p.click('#btnBack'); await p.waitForSelector('#talk'); await p.click('#btnKo'); await p.waitForFunction(() => window.__my.gen() && window.__talk.T.open); assert.strictEqual(await T(p, () => window.__srLog.length), 0);
    await T(p, () => window.__my.say('내일은 시간이 안 돼요')); await p.waitForSelector('#side .opt[data-i="2"]'); assert.strictEqual(await calls(p), 1, '번역은 Claude 가'); await clean(o);
    const q = await open({ set: { mine: 'own' }, my: {} }); await T(q.page, () => { window.__talk.KIT.my.st = 'have'; }); await q.page.click('#btnKo'); await q.page.waitForFunction(() => window.__my.gen() && window.__talk.T.open && window.__talk.KIT.my.w); await T(q.page, () => window.__talk.KIT.my.w.postMessage({ die: 1 })); await q.page.waitForFunction(() => window.__talk.T.st === ''); assert.deepStrictEqual(await spoke(q.page), []); await clean(q);
  });

  await t('우리말→영어 번역기가 멎으면 다시 켜고, 세 번 잇달아면 그만 쓴다. 정해 둔 문장은 그대로 된다', async () => {
    const o = await open({ set: { koAuto: true }, sit: 'entry', en: Object.assign({ die: 2 }, MED), my: {}, ko: BACK, off: true }), p = o.page; await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await said(p, 1); await talkKo(p, '배가 아파서 약을 먹었어요'); await p.waitForSelector('#side .notice'); assert.match(await txt(p, '#side .notice'), /번역기가 멈췄어요.*다시/); assert.strictEqual(await T(p, () => window.__talk.KIT.en.st), 'have');
    await p.click('#btnMkClose'); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await said(p, 2);
    const q = await open({ set: { koAuto: true }, sit: 'entry', en: { fail: true }, my: {}, off: true }), b = q.page; await talkKo(b, '허리가 아파서 약을 먹고 있어요'); await b.waitForSelector('#side .notice'); assert.strictEqual(await T(b, () => window.__talk.KIT.en.st), 'bad'); await b.click('#btnMkClose'); await talkKo(b, '감사합니다'); await said(b, 1); await clean(q); await clean(o);
    const r = await open({ set: { koAuto: true }, sit: 'entry', en: { die: 0.5 }, my: {}, off: true }), d = r.page; for (const st of ['have', 'have', 'bad']) { await talkKo(d, '허리가 아파서 약을 먹고 있어요'); await d.waitForSelector('#side .notice'); assert.strictEqual(await T(d, () => window.__talk.KIT.en.st), st); await d.click('#btnMkClose'); } await talkKo(d, '허리가 아파서 약을 먹고 있어요'); await d.waitForSelector('#side .notice'); assert.match(await txt(d, '#side .notice'), /인터넷 없이 쓰기/); await clean(r);
  });

  await t('켜다가 화면이 통째로 꺼진 적이 있으면 그 번역기는 쓰지 않고 알리며, ‘다시 해 보기’로 푼다. 스스로 닫은 것은 치지 않는다', async () => {
    const o = await open({ set: { koAuto: true }, sit: 'entry', store: { kitBoot: { en: 1 } }, en: MED, my: {}, ko: BACK, off: true }), p = o.page; assert.deepStrictEqual(await T(p, () => [window.__talk.store.kitDied, window.__talk.store.kitBoot]), [{ en: 1 }, null].map(x => x || undefined)); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await p.waitForSelector('#side .notice'); await p.click('#btnMkClose');
    await setting(p, 'off'); assert.match(await text(p, '#offStat'), /기억 자리가 모자랄 수/); await p.click('#offGo'); await p.waitForFunction(() => !window.__talk.store.kitDied || !window.__talk.store.kitDied.en); await p.waitForFunction(() => /모두 받아 두었어요/.test(document.querySelector('#offStat').textContent)); await p.click('#btnBack'); await p.click('#btnBack'); await talkKo(p, '허리가 아파서 약을 먹고 있어요'); await said(p, 1); assert.strictEqual(await T(p, () => window.__talk.store.kitBoot), undefined); await clean(o);
  });

  await t('저장 공간이 모자라면 받기 전에 알리고, 받지 않는다', async () => {
    const net = {}, o = await open({ net, log: [], pre: () => { navigator.storage.estimate = () => Promise.resolve({ quota: 2e8, usage: 1.2e8 }); } }), p = o.page; await setting(p, 'off'); await p.click('#offGo'); await p.waitForFunction(() => /저장 공간이 모자라요. 1[67]\dMB쯤/.test((document.querySelector('#toast') || {}).textContent || '')); assert.deepStrictEqual(await T(p, () => [window.__talk.JOB.on, window.__talk.KIT.en.st]), [false, 'need']); await clean(o);
  });

  await t('인터넷이 없으면 서버 목소리 대신 기기에 든 목소리로 말하고, 구글 클라우드 목소리에는 묻지 않는다', async () => {
    const o = await open({ set: { koAuto: true, dvoice: 'net' }, my: {}, en: {} }), p = o.page; await T(p, () => { const [a] = window.__talk.VOX.list; window.__talk.VOX.list = [Object.assign(Object.create(a), { name: 'Cloud Voice', voiceURI: 'net', localService: false }), Object.assign(Object.create(a), { name: 'Inside Voice', voiceURI: 'in', localService: true })]; Object.defineProperty(speechSynthesis, 'getVoices', { value: () => window.__talk.VOX.list, configurable: true }); });
    await T(p, () => window.__talk.say({ en: 'Thank you.', ko: '감사합니다' })); await said(p, 1); await o.ctx.setOffline(true); await p.waitForFunction(() => window.__talk.netOff()); await talkKo(p, '감사합니다'); await said(p, 2); assert.deepStrictEqual(await T(p, () => window.__speech.map(x => x.voice)), ['Cloud Voice', 'Inside Voice']);
    await T(p, () => { const { GC } = window.__talk; Object.assign(GC, { key: 'AIzaTest', voices: [{ name: 'en-US-Neural2-F' }], err: '', hold: 0 }); window.__talk.store.settings.vSrc = 'gc'; }); assert.strictEqual(await T(p, () => window.__talk.GC.on()), false); await clean(o);
  });

  await t('켜는 동안에는 표시를 남겨, 그새 화면이 꺼지면 다음에 알 수 있게 한다. 화면을 벗어난 것은 치지 않는다', async () => {
    const o = await open({ en: { boot: 700 }, my: {}, off: true }), p = o.page; await T(p, () => { window.__talk.kitDrop('en'); window.__p = window.__talk.kitLoad('en'); }); await p.waitForFunction(() => window.__talk.KIT.en.st === 'boot'); assert.deepStrictEqual(await T(p, () => JSON.parse(JSON.stringify(window.__talk.store.kitBoot || null))), { en: 1 }); await T(p, () => window.__p); assert.strictEqual(await T(p, () => window.__talk.store.kitBoot), undefined);
    await T(p, () => { window.__talk.kitDrop('en'); window.__p = window.__talk.kitLoad('en'); }); await p.waitForFunction(() => !!window.__talk.store.kitBoot); await T(p, () => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); assert.strictEqual(await T(p, () => window.__talk.store.kitBoot), undefined); await clean(o);
  });

  await t('기억 자리가 적은 기기: 넷을 함께 켜지 않고, 쓸 것을 그때그때 켠다. 듣기와 말하기를 번갈아 해도 이어진다', async () => {
    const o = await open({ set: { koAuto: true, mine: 'own' }, sit: 'entry', en: MED, my: {}, ko: BACK, off: true, pre: () => Object.defineProperty(navigator, 'deviceMemory', { value: 4, configurable: true }) }), p = o.page, on = () => T(p, () => { const { KIT, HEAP, KITS, ROOM } = window.__talk; return KITS.filter(k => KIT[k].st === 'ok' || KIT[k].st === 'boot').reduce((a, k) => a + HEAP[k], 0) <= ROOM.cap; });
    for (let i = 0; i < 2; i++) { await listen(p); await say(p, `How long will you stay, part ${i + 1}?`); await p.waitForFunction(n => window.__talk.cur().items.filter(x => x.who === 'you' && /^앱뜻/.test(x.ko)).length === n, i + 1); await p.click('#btnHear'); await done(p); assert(await on(), '듣고 난 뒤'); await wait(300); await p.click('#btnKo'); await p.waitForFunction(() => window.__my.gen() && window.__talk.T.open && window.__talk.KIT.my.st === 'ok'); assert(await on(), '내 말을 듣는 중'); await T(p, () => window.__my.say('허리가 아파서 약을 먹고 있어요')); await said(p, i + 1); assert(await on(), '말한 뒤'); }
    assert(await T(p, () => window.__talk.ROOM.cap) <= 1100); await clean(o);
  });

  await t('받아 두라는 띠: ×로 닫으면 다시 권하지 않는다. 설정에서는 언제든 받을 수 있고, 지우면 넷이 모두 지워진다. 휴대폰 데이터면 알린다', async () => {
    const o = await open({ set: { pack: '' }, pre: () => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', saveData: false, addEventListener() {} }, configurable: true }) }), p = o.page; await p.waitForFunction(() => /인터넷이 없어도 우리말을 영어로.*휴대폰 데이터예요/.test(document.querySelector('#kitBar').textContent)); await p.click('#kitNo'); assert(await p.$eval('#kitBar', e => e.hidden)); assert.strictEqual(await T(p, () => window.__talk.store.settings.pack), 'no');
    await setting(p, 'off'); assert.match(await txt(p, '#offSet'), /지금은 휴대폰 데이터로 이어져/); assert.deepStrictEqual(await p.$$eval('#offSet .packs li', a => a.map(e => e.dataset.st)), ['have', 'have', 'need', 'need']); assert.match(await txt(p, '#side, .page, main'), /떠나기 전에 해 볼 것/); await p.click('#offDel'); await p.click('#delYes'); await p.waitForFunction(() => window.__talk.KIT.en.st === 'need' || window.__talk.KIT.ear.st === 'have'); await clean(o);
    // 듣는 중이거나 대화를 시작한 뒤에는 권하지 않는다
    const q = await open({ set: { pack: '' }, store: { talks: [] } }); await q.page.waitForFunction(() => !document.querySelector('#kitBar').hidden); await listen(q.page); await say(q.page, 'Can you come tomorrow?'); await q.page.waitForFunction(() => window.__talk.cur().items.length === 1); await q.page.click('#btnHear'); await done(q.page); assert(await q.page.$eval('#kitBar', e => e.hidden)); await clean(q);
  });

  await t('인터넷이 끊겨 Claude 에 닿지 않아도: 앱 번역기의 번역으로 마무리해 통역이 이어진다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__api.dead = true; }); await listen(p); await say(p, 'The truck is here. We can load him now.'); await p.waitForFunction(() => window.__talk.cur().items.length === 2 && window.__talk.cur().items.every(x => /^앱뜻/.test(x.ko)), null, { timeout: 12000 }); assert.strictEqual(await p.locator('#btnLines').count(), 0); assert.strictEqual(await p.locator('.ln .ko.soft').count(), 0); await clean(o);
  });

  await t('앱 번역기가 멎으면 다시 켜고, 세 번째면 그만 쓴다. Claude 의 번역은 그대로 온다', async () => {
    const o = await open({ ko: { die: 1 } }), p = o.page; await listen(p); for (const s of ['He is ready.', 'She is ready too.', 'We are all ready.', 'Let us go now.', 'Come with me.', 'This is the barn.', 'That is my horse.']) { await say(p, s); await wait(120); } await p.waitForFunction(() => window.__talk.cur().items.length === 7 && window.__talk.cur().items.every(x => /^뜻/.test(x.ko)), null, { timeout: 12000 }); await p.waitForFunction(() => window.__talk.KIT.ko.st === 'bad' && window.__talk.KOWN.bad === 3); assert.strictEqual(await T(p, () => window.__talk.KIT.ear.st), 'ok', '듣기는 그대로'); await clean(o);
  });

  await t('밀리거나 소리가 없으면 알린다: ○초 늦게 적는 중, 소리가 거의 들리지 않아요. 따라가지 못하는 기기는 다음부터 브라우저 인식기로', async () => {
    const o = await open(), p = o.page; await listen(p); await T(p, () => { window.__own.put([['▁Hello', 1]], 1.28, { lag: 6.2 }); }); await p.waitForFunction(() => /6초 늦게 적는 중/.test(document.querySelector('#btnHear').textContent)); await T(p, () => { window.__own.put([['▁there.', 1.4]], 2.56, { lag: 0 }); }); await p.waitForFunction(() => /누르면 답 보기/.test(document.querySelector('#btnHear').textContent));
    await T(p, () => { window.__talk.KIT.ear.w.postMessage({ cfg: { v: 0.00001 } }); window.__talk.T.flow.sound = Date.now() - 7200; window.__own.rest(); }); await p.waitForFunction(() => /소리가 거의 들리지 않아요/.test(document.querySelector('#bLive').textContent)); await p.screenshot({ path: path.join(OUT, 'own-mute.png') });
    await T(p, () => { for (let i = 3; i < 22; i++) window.__own.put([], i * 1.28, { lag: 12, rtf: 1.4 }); }); await p.waitForFunction(() => window.__talk.KIT.slow); assert.match(await text(p, '#toast'), /다음 듣기부터 브라우저 인식기/); await p.click('#btnHear'); await done(p); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await clean(o);
  });

  await t('말 용어: 말과 관련된 자리에서만 인식기에 알려 주고, 잘못 들은 것을 고친다. 메모의 이름은 어디서나', async () => {
    let o = await open({ sit: 'mare', note: '만날 사람: Dana Reed' }), p = o.page; await listen(p); await say(p, 'The mayor is in full to a nice horse. This Philly is two.'); await p.waitForFunction(() => window.__talk.cur().items.length === 2); assert.deepStrictEqual((await items(p)).map(x => x[1]), ['The mare is in foal to a nice horse.', 'This filly is two.']); let w = await T(p, () => window.__opened[0]); assert(w.words.includes('Dana Reed') && w.words.includes('mare') && w.rate === 16000); await clean(o);
    o = await open({ sit: 'hotel', note: '만날 사람: Dana Reed' }); p = o.page; await listen(p); await say(p, 'The mayor is here.'); await p.waitForFunction(() => window.__talk.cur().items.length === 1); assert.strictEqual((await items(p))[0][1], 'The mayor is here.'); w = await T(p, () => window.__opened[0]); assert.deepStrictEqual(w.words, ['Dana Reed']); await clean(o);
  });

  await t('받기 권하는 띠: ×로 닫으면 다시 권하지 않고, 설정에서 받을 수 있다. 휴대폰 데이터면 저절로 받지 않는다', async () => {
    const cell = () => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', saveData: false, addEventListener() {} }, configurable: true }), UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
    let o = await open({ fake: false, set: { kit: '' }, pre: cell, ua: UA }), p = o.page; assert.match(await text(p, '#kitBar'), /빠르거나 먼 말도 더 잘 알아들어요.*약 11[0-9]MB.*휴대폰 데이터/); await p.screenshot({ path: path.join(OUT, 'own-bar.png') }); await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await wait(300); assert.strictEqual(await T(p, () => window.__talk.KIT.ear.st), 'need', '저절로 받지 않는다'); assert.strictEqual(await T(p, () => window.__srLog.length), 1); await p.click('#btnHear'); await wait(200);
    await p.click('#kitNo'); assert(await p.$eval('#kitBar', e => e.hidden)); await p.reload(); await p.waitForFunction(() => window.__talk && window.__talk.KIT.ear.st === 'need'); assert(await p.$eval('#kitBar', e => e.hidden)); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert.match(await text(p, '#kitStat'), /아직 받지 않았어요.*와이파이/); await clean(o);
    // 와이파이면 ‘상대 말 듣기’를 누를 때 저절로. 받지 못하면 까닭과 ‘다시 받기’
    o = await open({ fake: false, set: { kit: '' }, net: { bad: 'fail', slow: 60 } }); p = o.page; await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => /앱 인식기를 받는 중/.test(document.querySelector('#kitBar').textContent)); await p.waitForFunction(() => /받지 못했어요/.test(document.querySelector('#kitBar').textContent), null, { timeout: 15000 }); assert.strictEqual(await T(p, () => window.__talk.T.st), 'hear', '듣기는 그대로'); await p.click('#btnHear'); await clean(o);
  });

  await t('음성 인식이 없는 브라우저(파이어폭스 등): 앱 인식기를 받으라고 알리고, 받은 뒤에는 그것으로 듣는다', async () => {
    const o = await open({ sr: false, key: false }), p = o.page; await T(p, () => { window.__talk.KIT.ear.st = 'need'; }); await p.click('#btnHear'); await p.waitForSelector('#freeGo'); assert.match(await text(p, '#freeT'), /앱 인식기 받기/); assert.strictEqual(await p.locator('#freeMt').count(), 0); await p.click('#freeGo'); await p.waitForFunction(() => window.__talk.KIT.ko.st === 'ok'); await listen(p); await say(p, 'Nice to meet you.'); await p.waitForFunction(() => window.__talk.cur().items.length === 1 && window.__talk.cur().items[0].ko); await clean(o);
  });

  await t('마이크를 막으면 까닭을 알리고, 인식기가 고장 난 것으로 보지 않는다', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => /마이크가 꺼져 있어요/.test((document.querySelector('#toast') || {}).textContent || '')); assert.strictEqual(await T(p, () => window.__talk.T.st), ''); assert.notStrictEqual(await T(p, () => window.__talk.KIT.ear.st), 'bad'); await clean(o);
  });

  await t('오래 조용하면 끝내고, 그 뒤에 쓰지 않으면 기억 자리를 비운다', async () => {
    const o = await open(), p = o.page; await T(p, () => { window.__talk.MIC.quiet = 900; }); await listen(p); await say(p, 'Thank you.'); await p.waitForFunction(() => window.__talk.T.st === '', null, { timeout: 6000 }); assert.match(await text(p, '#toast'), /오랫동안 말소리가 없어/); await T(p, () => window.__talk.kitRest(50)); await p.waitForFunction(() => !window.__talk.KIT.ear.w && !window.__talk.KIT.ko.w && window.__talk.KIT.ear.st === 'have'); await listen(p); await say(p, 'Hello again.'); await p.waitForFunction(() => window.__talk.cur().items.length === 2); await clean(o);
  });

  await t('화면: 320px·어두움·눕힌 휴대폰·아주 큰 글자에서 띠와 설정이 넘치지 않는다', async () => {
    for (const [name, w, h, dark, size] of [['320', 320, 568, false, 'm'], ['dark', 390, 844, true, 'm'], ['land', 844, 390, false, 'm'], ['xl', 360, 740, false, 'xl'], ['pc', 1280, 800, false, 'm']]) {
      const o = await open({ w, h, dark, fake: false, set: { kit: '', size } }), p = o.page; const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(await over() <= 0, name); assert.strictEqual(await p.locator('#setup, #a2hsCard').count(), 0, '권하는 것은 하나만'); const b = await p.$eval('#kitBar', e => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]); assert(b[0] <= 0 && b[1] <= 1, name + ' ' + b); await p.screenshot({ path: path.join(OUT, `own-bar-${name}.png`) }); await setting(p, 'ai'); await p.click('#aiForget'); await p.click('#btnBack'); await p.click('#btnBack'); await p.waitForSelector('#setup'); assert(await p.$eval('#kitBar', e => e.hidden), '번역 준비가 먼저'); await p.click('#btnMt'); await p.waitForSelector('#freeGo'); await p.screenshot({ path: path.join(OUT, `own-free-${name}.png`) }); await p.click('#freeNo'); await setting(p, 'hear'); await p.waitForSelector('#kitGo2'); assert(await over() <= 0, name + ' 설정'); await p.$eval('#kitSet', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(OUT, `own-set-${name}.png`) }); await clean(o);
    }
  });
  await browser.close();
  if (process.env.FAST) return finish();
  await real();
  finish();

  function finish() { console.log(fails ? `\n${fails}개 실패 / ${count}개` : `\n모두 통과(${count}개)`); process.exit(fails ? 1 : 0); }
  // ── 2부: 진짜 모형, 진짜 소리
  async function real() {
    console.log('2부. 진짜 모형·진짜 소리');
    const NEWS = ['Good evening.', 'The city council voted tonight to extend the riverside bus line by four kilometers.', 'Construction is expected to begin in March and finish before the summer.', 'Residents say the change will cut their morning commute in half, but some shop owners worry about the noise during the work.', 'And now the weather.', 'Temperatures will drop to three degrees on Saturday night, so keep your coat close.'];
    const words = x => String(x).toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim().split(' ').filter(Boolean), TRUTH = words(NEWS.join(' ')).map(w => ({ three: '3', four: '4' }[w] || w));
    const wer = (a, b) => { let d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), d[j] + 1, q[j - 1] + 1); d = q; } return d[b.length] / a.length; };
    const said = async p => (await items(p)).filter(x => x[0] === 'you').map(x => x[1]), num = x => words(x.join(' ')).map(w => ({ three: '3', four: '4' }[w] || w)), loaded = p => p.waitForFunction(() => window.__talk.KIT.ear.st === 'ok' && window.__talk.KIT.ko.st === 'ok', null, { timeout: 60000 });
    const quietEnd = p => p.waitForFunction(() => { const F = window.__talk.T.flow; return F && F.n >= 4 && !window.__talk.T.live && Date.now() - F.heard > 3500; }, null, { timeout: 60000 });
    // 모형 준비: 앱에 적힌 주소와 지문으로
    browser = await launch();
    const z = await open({ fake: false }), files = await z.page.evaluate(() => window.__talk.KITS.flatMap(k => window.__talk.KIT[k].files.map(f => ({ sha: f.sha, dl: f.dl, at: f.at, big: !!f.big })))); await z.ctx.close();
    const map = {}, big = {}, KIT2 = path.join(os.tmpdir(), 'kouyi-kit'); fs.mkdirSync(KITDIR, { recursive: true });      // 큰 파일은 중국어 통역 시험이 받아 둔 것이 있으면 그것을 쓴다
    for (const f of files.filter(x => /^https/.test(x.at[0]))) {
      const fp = f.big && fs.existsSync(path.join(KIT2, f.sha)) ? path.join(KIT2, f.sha) : path.join(KITDIR, f.sha); if (f.big) big[f.at[0]] = { name: f.at[0].split('/').pop(), file: fp }; else map[f.at[0].split('/').pop().replace(/\.gz$/, '')] = f.sha;
      if (!fs.existsSync(fp)) { console.log('  모형 받기 ' + f.at[0].split('/').pop()); execFileSync('curl', ['-fsSL', '--retry', '3', '-o', fp + '.part', f.at[0]]); fs.renameSync(fp + '.part', fp); }
      const b = fs.readFileSync(fp); assert.strictEqual(crypto.createHash('sha256').update(plain(b)).digest('hex'), f.sha, '모형 파일이 적어 둔 것과 다름 ' + f.at[0]); assert.strictEqual(b.length, f.dl);
    }
    await browser.close();

    browser = await launch(wavOf('news', path.join(ROOT, 'src/asr/news.mp3'), 'adelay=1200,apad=pad_dur=30'));
    const NET = bad => ({ map, bad });
    await t('받기: 첫 주소가 막히거나 엉뚱한 것을 주면 둘째 주소에서. 받은 뒤 분당 216낱말 뉴스를 들리는 대로 적고 앱 번역기로 옮긴다', async () => {
      for (const bad of ['first', 'junk']) {
        const log = [], o = await open({ fake: false, key: false, set: { kit: '' }, net: NET(bad), log, h: 1000 }), p = o.page; assert(await p.$eval('#kitBar', e => e.hidden), '키가 없으면 번역 준비 카드에서 받는다'); await p.click('#btnMt'); await p.click('#freeGo'); await p.waitForFunction(() => /앱 (인식기|번역기)를 (받는 중 \d+%|켜는 중)/.test(document.querySelector('#kitBar').textContent)); await loaded(p); assert(log.some(x => /encoder.*둘째/.test(x)) && log.filter(x => /^encoder/.test(x)).length === 2, log.join()); await p.waitForFunction(() => document.querySelector('#kitBar').hidden);
        if (bad === 'junk') { await clean(o); continue; }
        await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.DR.ko && window.__talk.T.live, null, { timeout: 15000 }); await p.screenshot({ path: path.join(OUT, 'own-news.png') }); await quietEnd(p); const got = await said(p), e = wer(TRUTH, num(got)); assert(e <= 0.03, `틀린 낱말 ${(e * 100).toFixed(1)}% ${got.join(' | ')}`); assert(got.length >= 5 && got.length <= 6, got.join(' | '));
        await p.waitForFunction(() => window.__talk.cur().items.every(x => /[가-힣]/.test(x.ko)), null, { timeout: 15000 }); const it = (await items(p)).map(x => x[2]).join(' | '); console.log('        ' + it); assert(/4\s*(km|킬로)/i.test(it) && /3월/.test(it) && /3도/.test(it), it);
        await p.click('#btnHear'); await done(p); assert(await p.locator('#opts .opt[data-i]').count() >= 3); assert.strictEqual(await T(p, () => window.__srLog.length), 0); await p.screenshot({ path: path.join(OUT, 'own-news-end.png') });
        // 다시 열면: 받지 않고 바로. 켜지는 동안 난 소리도 빠짐없이
        log.length = 0; await p.reload(); await p.waitForSelector('#talk'); await p.click('#btnNew'); await p.click('#btnHear'); await quietEnd(p); const g2 = await said(p); assert(wer(TRUTH, num(g2)) <= 0.03, g2.join(' | ')); assert.deepStrictEqual(log, [], '다시 받지 않는다');
        // 말하는 도중에 단추를 누르면: 그때까지 난 소리는 다 적고, 그 뒤의 말은 적지 않는다
        await p.click('#btnHear'); await done(p); await p.click('#btnNew'); await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.T.open); await wait(7000); await p.click('#btnHear'); await done(p); const g3 = num(await said(p)), want = (7 - 1.45) * 3.6; assert(g3.length >= want - 4 && g3.length <= want + 3, `${g3.length}낱말, 어림 ${want.toFixed(0)}`); assert.deepStrictEqual(g3.slice(0, -1), TRUTH.slice(0, g3.length - 1));
        // 설정: 시험해 보기 → 지우기
        await setting(p, 'hear'); await p.waitForSelector('#kitTry'); assert.match(await text(p, '#kitStat'), /받아 두었어요\(143MB\)/); await p.click('#kitTry'); await p.waitForFunction(() => /배로 알아들어요/.test((document.querySelector('#trialSt') || {}).textContent || ''), null, { timeout: 60000 }); const tr = await p.$$eval('#trialTx .en', xs => xs.map(x => x.textContent).filter(Boolean)); assert(wer(TRUTH, num(tr)) <= 0.03, tr.join(' | ')); await p.waitForFunction(() => [...document.querySelectorAll('#trialTx > div')].every(r => !r.children[0].textContent || /[가-힣]/.test(r.children[1].textContent))); await p.screenshot({ path: path.join(OUT, 'own-trial.png') });
        await p.click('#trialNo'); await p.click('#kitDel'); await p.screenshot({ path: path.join(OUT, 'own-erase.png') }); await p.click('#delYes'); await p.waitForFunction(() => window.__talk.KIT.ear.st === 'need' && window.__talk.KIT.ko.st === 'need'); assert.strictEqual(await p.evaluate(() => new Promise(ok => { const q = indexedDB.open('gwi-teugi-asr'); q.onsuccess = () => { const r = q.result.transaction('f').objectStore('f').count(); r.onsuccess = () => ok(r.result); }; })), 0); await clean(o);
      }
    });
    await t('진짜 앱 번역기: 상대의 말을 모두 높임말로 옮긴다(반말투로 맺던 것들). 듣는 중에 끊긴 토막에는 ‘요’를 붙이지 않는다', async () => {
      const o = await open({ fake: false, key: false, net: NET('') }), p = o.page; await T(p, () => window.__talk.kitLoad('ko'));
      const to = (sit, en, draft) => T(p, ([en, sit, draft]) => window.__talk.mtOwn(en, sit, draft), [en, sit, draft]);
      for (const [sit, en, re] of [['entry', 'What can I do for you?', /^무엇을 도와드릴까요\?$/], ['taxi', "I can't stop here.", /멈출 수 없습니다\.$/], ['hotel', 'The pool closes at ten.', /10시에 닫습니다\.$/], ['food', "It's really hot. Be careful.", /조심하세요\.$/], ['health', 'You broke your wrist.', /^선생님은 손목을 .*니다\.$/], ['health', 'Tell me where it hurts.', /(?:세요|시오)\.$/], ['train', 'He kicked me yesterday.', /저를 .*니다\.$/], ['mare', 'Is this your mare?', /선생님의 .*(?:니까|요)\?$/], ['work', "I'm proud of you.", /^저는 선생님이 자랑스럽습니다\.$/], ['daily', "It's raining. Do you want to borrow my umbrella?", /니다\. 제 우산을 .*\?$/], ['track', 'Which horse do you like?', /(?:니까|요)\?$/]]) { const ko = await to(sit, en); console.log(`        ${en} → ${ko}`); assert.match(ko, re, en); assert(!/(?:^|\s)(?:너|네|당신|나|내)(?:는|를|의|가|을|은|이|에게)?\s/.test(ko), ko); }
      const mid = await to('train', 'the swelling in the left front', true); console.log('        ' + mid); assert(!/요 …$/.test(mid), mid); await clean(o);
    });
    await t('저절로 받기: 와이파이·컴퓨터에서 ‘상대 말 듣기’를 누르면 브라우저 인식기로 듣기 시작하고, 다 받으면 앱 인식기로 옮긴다', async () => {
      const o = await open({ fake: false, set: { kit: '' }, net: NET('') }), p = o.page; await T(p, () => { window.__voice.on = true; }); await p.click('#btnHear'); await p.waitForFunction(() => window.__srLog.length === 1); await T(p, () => window.__voice.say('we are getting ready', 90)); await p.waitForFunction(() => window.__talk.T.mic && window.__talk.T.mic.own, null, { timeout: 60000 }); await quietEnd(p); const g = await said(p); assert.strictEqual(g[0], 'We are getting ready.'); assert(wer(TRUTH, num(g.slice(1))) <= 0.03, g.join(' | ')); await clean(o);
    });
    await browser.close();

    browser = await launch(wavOf('quiet', path.join(ROOT, 'src/asr/news.mp3'), 'volume=-34dB,adelay=1200,apad=pad_dur=30'));
    await t('작은 소리(-34dB, 멀리서 나는 말)도 첫 문장부터 다 적는다', async () => {
      const o = await open({ fake: false, key: false, net: NET('') }), p = o.page; await T(p, () => window.__talk.kitLoad('ear')); await p.click('#btnHear'); await quietEnd(p); const g = await said(p); assert(wer(TRUTH, num(g)) <= 0.03, g.join(' | ')); await clean(o);
    });
    await browser.close();

    browser = await launch(wavOf('horse', path.join(__dirname, 'horse.mp3'), 'adelay=900,apad=pad_dur=30'));
    await t('말 이야기: 생산목장 상황에서는 말 용어를 알아듣고 수를 숫자로 적는다', async () => {
      const o = await open({ fake: false, key: false, sit: 'mare', net: NET('') }), p = o.page; await T(p, async () => { await window.__talk.kitLoad('ear'); await window.__talk.kitLoad('ko'); }); await p.click('#btnHear'); await quietEnd(p); const g = (await said(p)).join(' '); console.log('        ' + g); for (const x of ['in foal to Not This Time', 'February', 'filly', 'by Tapit', 'stakes-winning mare', 'hocks', 'fetlock', 'hip 412', '220,000', 'mare is barren']) assert(g.toLowerCase().includes(x.toLowerCase()), `‘${x}’ 이 없음: ${g}`);
      await p.waitForFunction(() => window.__talk.cur().items.every(x => x.ko), null, { timeout: 15000 }); console.log('        ' + (await items(p)).map(x => x[2]).join(' ')); await clean(o);
    });
    await browser.close();
    browser = await launch(wavOf('one', path.join(__dirname, 'horse.mp3'), 'atrim=0:4.2,adelay=900,apad=pad_dur=30'));
    await t('한마디씩: 진짜 소리에서 말이 멈추면 저절로 끝난다', async () => {
      const o = await open({ fake: false, key: false, sit: 'mare', set: { listen: 'turn' }, net: NET('') }), p = o.page; await T(p, async () => { await window.__talk.kitLoad('ear'); await window.__talk.kitLoad('ko'); }); const t0 = Date.now(); await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.T.item && window.__talk.T.st === '', null, { timeout: 15000 }); const sec = (Date.now() - t0) / 1000; assert(sec < 9.5, `누른 뒤 ${sec.toFixed(1)}초(말은 5초에 끝남)`); assert.match((await said(p)).join(' '), /in foal to Not This Time,? with a February cover date\.$/); await clean(o);
    });
    await browser.close();

    // ── 인터넷 없이: 우리말 소리 → 우리말 인식기 → 우리말→영어 번역기 → 영어로 말하기
    const KO = path.join(__dirname, 'ko.mp3'), ALL = () => ({ map, big, bad: '' }), off = async o => { await o.ctx.setOffline(true); await o.page.waitForFunction(() => window.__talk.netOff()); };
    browser = await launch(wavOf('ko1', KO, 'atrim=0:2.6,adelay=1200,apad=pad_dur=30'));
    await t('인터넷 없이 쓸 것 받기: 토막으로 받고, 도중에 끊기면 받은 데서 이어 받는다. 다시 열어 비행기 모드로 두고 우리말로 말하면 영어로 말한다', async () => {
      const net = Object.assign(ALL(), { cut: 9 }), o = await open({ fake: false, set: { pack: '', kit: '', koAuto: true }, sit: 'entry', net, h: 1000 }), p = o.page;
      // 중국어 통역이 받아 둔 같은 토막이 있으면 거기서 읽는다(그 창고는 그대로 둔다)
      const join = files.find(f => /joiner-epoch/.test(f.at[0])), bin = fs.readFileSync(big[join.at[0]].file).toString('base64'); await T(p, async ([key, b64]) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await new Promise((ok, no) => { const q = indexedDB.open('kouyi-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => no(q.error); q.onsuccess = () => { const t = q.result.transaction('f', 'readwrite'); t.objectStore('f').put(new Blob([u]), key); t.oncomplete = () => { q.result.close(); ok(); }; }; }); }, [join.sha + ':0', bin]); await p.reload(); await p.waitForSelector('#talk'); await p.waitForFunction(() => window.__talk.KIT.my.st === 'need');
      await setting(p, 'off'); assert.match(await text(p, '#offGo'), /약 2[89]\dMB/); await p.click('#offGo'); await p.waitForFunction(() => /받는 중/.test(document.querySelector('#offSet').textContent)); await p.waitForFunction(() => (document.querySelector('#offSet li[data-k=en]') || { dataset: {} }).dataset.st === 'bad', null, { timeout: 90000 });
      assert.deepStrictEqual(await p.$$eval('#offSet .packs li', a => a.map(e => e.dataset.st)), ['have', 'have', 'bad', 'need']); const had = new Set(net.parts); assert.strictEqual(had.size, 9); net.parts = []; const left = await text(p, '#offGo'); assert.match(left, /다시|약 \d+MB/);
      // 눌러서 이어 받다가 또 끊겨도, 인터넷이 이어지면 저절로 잇는다
      net.cut = 13; await p.click('#offGo'); await p.waitForFunction(() => document.querySelector('#offSet li[data-k=en]').dataset.st === 'load'); await p.waitForFunction(() => !window.__talk.JOB.on, null, { timeout: 90000 }); assert.strictEqual(net.parts.length, 4, net.parts.join()); net.cut = undefined; await T(p, () => window.dispatchEvent(new Event('online'))); await p.waitForFunction(() => window.__talk.KITS.every(window.__talk.kitGot) && !window.__talk.JOB.on, null, { timeout: 120000 }); assert(net.parts.every(x => !had.has(x)), '받은 토막은 다시 받지 않는다 ' + net.parts.filter(x => had.has(x)).join()); assert(net.parts.some(x => /^encoder-epoch/.test(x)) && !net.parts.some(x => /^joiner-epoch/.test(x)), net.parts.join()); await p.waitForFunction(() => /모두 받아 두었어요\(3\d\dMB\)/.test(document.querySelector('#offStat').textContent)); await p.screenshot({ path: path.join(OUT, 'off-set.png') });
      net.parts = []; await p.reload(); await p.waitForSelector('#talk'); await p.waitForFunction(() => window.__talk.KITS.every(window.__talk.kitGot)); await off(o); await T(p, () => { window.__sr.push({ error: 'network' }); }); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 60000 }); assert.deepStrictEqual(await spoke(p), ['I lost my passport.']); assert.match((await items(p))[0][2], /여권을 잃어버렸어요/); assert.deepStrictEqual(net.parts, []); await p.screenshot({ path: path.join(OUT, 'off-said.png') }); await clean(o);
    });
    await browser.close();
    browser = await launch(wavOf('ko2', KO, 'atrim=6:11.4,asetpts=PTS-STARTPTS,adelay=1200,apad=pad_dur=30'));
    await t('진짜 우리말→영어 번역기: 말로 한 것도 글로 쓴 것도 수·사람·때·말 용어가 맞고, 모두 1.5초 안에 옮긴다', async () => {
      const o = await open({ fake: false, set: { koAuto: true, mine: 'own' }, sit: 'daily', net: ALL() }), p = o.page; await T(p, () => window.__talk.kitPack()); await p.waitForFunction(() => window.__talk.KITS.every(window.__talk.kitGot), null, { timeout: 90000 }); await off(o); await p.click('#btnKo'); await p.waitForFunction(() => window.__speech.length === 1, null, { timeout: 60000 }); const one = (await spoke(p))[0]; console.log('        ' + one); assert(/tomorrow/i.test(one) && /\b(?:9|nine)/i.test(one) && /\b(?:3|three)\b/i.test(one), one); assert.match(await text(p, '#said'), /영어의 뜻/);
      const CASES = [['daily', '저는 서울에서 오래 살았습니다', /lived in Seoul/], ['daily', '제 가방이 파란색이고 바퀴가 네 개 달렸어요', /blue.*(?:4|four) wheels/i], ['hotel', '옷을 다려야 하는데 어디서 할 수 있어요', /iron.*where.*\?/i], ['health', '어제부터 배가 아프고 열이 나요', /(?:stomach|belly).*fever|fever.*(?:stomach|belly)/i], ['taxi', '공항까지 사십 분 안에 갈 수 있을까요', /airport.*(?:40|forty) minutes.*\?|(?:40|forty) minutes.*airport.*\?/i], ['work', '계약서는 다음 주 화요일까지 보내 드리겠습니다', /contract.*Tuesday/i], ['food', '이 소스는 따로 담아 주세요', /sauce/i], ['shop', '이 신발 이백칠십 있어요', /270/],
        ['stud', '교배료가 칠만 오천 달러예요', /\$75,000/], ['mare', '이 암말은 작년에 암망아지를 낳았어요', /mare.*filly.*last year|last year.*filly/i], ['train', '왼쪽 앞다리 발목이 부었어요', /swelling in the left front ankle/i], ['track', '우리 말은 다섯 번째 경주에 나와요', /(?:5th|fifth) race|race 5/i], ['entry', '이 말은 작년에 무릎 수술을 받았나요', /horse.*knee surgery last year\?/i],
        // 두 마디로 이어진 긴 말: 앞마디를 빠뜨리지 않는다(v1.8.1)
        ['train', '왼쪽 앞다리 발목이 부어서 이 주 정도 쉬게 하고 싶어요', /swelling in the left front ankle\. .*rest.*(?:2|two) weeks/i], ['air', '비행기가 늦게 도착해서 연결편을 놓쳤어요', /(?:plane|flight) arrived late\. I missed/i], ['food', '고기를 못 먹어서 그런데 빼 주실 수 있어요', /can't eat meat\. /i], ['train', '더트 경주에 내보내고 싶어요', /run the horse in (?:the|a) dirt race/i]];
      const slow = []; for (const [sit, ko, re] of CASES) { const [ms, r] = await T(p, async ([sit, ko]) => { window.__talk.cur().sit = sit; const t0 = performance.now(), r = await window.__talk.ownSay(ko, () => true, true); return [performance.now() - t0, r]; }, [sit, ko]); assert(r && r.opts.length && re.test(r.opts[0].en), `${ko} → ${r && r.opts.length ? r.opts[0].en : '없음'}`); slow.push(ms); }
      slow.sort((a, b) => a - b); console.log(`        ${CASES.length}문장, 가운뎃값 ${Math.round(slow[slow.length >> 1])}ms, 가장 긴 것 ${Math.round(slow[slow.length - 1])}ms`); assert(slow[slow.length >> 1] < 1500, slow.map(Math.round).join()); await clean(o);
    });
    await browser.close();
  }
})();
