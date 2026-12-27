// 앱 인식기·앱 번역기 시험(웹 판): node test/e2e-own.js [고를 글자]   먼저 node build.js
//  1부 흉내 일꾼(own-mocks.js): 언제 무슨 글이 오는지 시험이 정해, 까다로운 때를 본다 — 듣기를 끊고 답하기, 도중에 고장, 받는 중에 옮겨 가기, 인터넷 끊김
//  2부 진짜 모형·진짜 소리: 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(gwi-teugi-kit, 약 110MB, 영어 귀 트기 시험과 함께 씀)에 둔다. 마이크는 크롬의 가짜 마이크에 소리 파일을 넣는다. ffmpeg 필요
//    소리: src/asr/news.mp3(지어낸 뉴스 19초, 분당 216낱말) · test/horse.mp3(지어낸 말 이야기, Kokoro TTS 로 합성)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), zlib = require('zlib'), crypto = require('crypto'), assert = require('assert'), { execFileSync } = require('child_process');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), { FAKE_EAR, FAKE_MT, OWN_PAGE, SPY } = require('./own-mocks');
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
  const seed = { 'talk.v1': { settings: Object.assign({ auto: false, listen: 'flow', kit: 'no' }, o.set), sit: o.sit || 'daily', note: o.note || '' } };
  if (o.key !== false) seed['talk.key'] = { key: KEY, err: '' };
  const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, isMobile: !!o.ua, hasTouch: !!o.ua, permissions: o.deny ? [] : ['microphone'] });
  if (!o.ctx) {
    await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(o.sr === false ? NO_SR : SR_MOCK); await ctx.addInitScript(API_MOCK); await ctx.addInitScript(SPY);
    await ctx.addInitScript(x => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); for (const k in x) localStorage.setItem(k, JSON.stringify(x[k])); }, seed);
    if (o.pre) await ctx.addInitScript(o.pre);
    await ctx.route(BASE + '**', r => { const f = new URL(r.request().url()).pathname.replace('/apps/talk/', '') || 'index.html', fp = path.join(WEB, f); if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' }); if (o.log && /^asr/.test(f)) o.log.push(f); return r.fulfill({ status: 200, headers: { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }, body: fs.readFileSync(fp) }); });
    const N = o.net || { bad: 'fail' };
    await ctx.route('https://huggingface.co/**', async r => {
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
  if (o.fake !== false) await fake(page, o.ear, o.ko);
  return { ctx, page, errors };
}
async function fake(p, ear, ko, st) {
  await p.evaluate(([e, k, s]) => { const { KIT, KIT_SRC } = window.__talk; KIT_SRC.ear = e; KIT_SRC.mt = k; for (const K of [KIT.ear, KIT.ko]) { K.files = []; K.st = ''; } window.__fakeSt = s; }, [FAKE_EAR(ear), FAKE_MT(ko), st || '']);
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
    await say(p, 'Come in.'); await p.waitForFunction(() => { const x = document.querySelectorAll('.ln .ko')[1]; return x && x.classList.contains('soft') && x.textContent === '앱뜻 Come in.'; }, null, { timeout: 1300 }); await p.waitForFunction(() => window.__talk.cur().items.every(x => /^뜻/.test(x.ko))); await clean(o);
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

  await t('자동 말하기: 앱 인식기로 듣다가 우리말로 말하면 바로 영어로 말하고, 다시 앱 인식기로 이어 듣는다', async () => {
    const o = await open({ set: { auto: true, koAuto: true } }), p = o.page; await listen(p); await say(p, 'Can you come tomorrow?'); await p.waitForFunction(() => window.__talk.cur().items.length === 1); const n = await T(p, () => window.__own.gen()); await T(p, () => window.__sr.push({ say: ['내일은', '내일은 시간이 안 돼요'], gap: 80 })); await p.click('#btnKo');
    await p.waitForFunction(() => window.__speech.length === 1 && window.__talk.T.st === 'hear' && window.__talk.T.open); assert.deepStrictEqual(await T(p, () => window.__speech.map(x => x.text)), ["I can't make it tomorrow."]); await p.waitForFunction(g => window.__own.gen() !== g, n); assert.strictEqual(await T(p, () => window.__srLog.length), 1); assert.strictEqual(await T(p, () => window.__srLive), 0, '브라우저 인식기는 놓았다');
    await heard(p); await say(p, 'How about Friday?'); await p.waitForFunction(() => window.__talk.cur().items.length === 3); assert.deepStrictEqual((await items(p)).map(x => x[0]), ['you', 'me', 'you']); assert.strictEqual(await T(p, () => window.__speech.length), 1); await clean(o);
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
    const z = await open({ fake: false }), files = await z.page.evaluate(() => [window.__talk.KIT.ear, window.__talk.KIT.ko].flatMap(K => K.files.map(f => ({ sha: f.sha, dl: f.dl, at: f.at })))); await z.ctx.close();
    const map = {}; fs.mkdirSync(KITDIR, { recursive: true });
    for (const f of files.filter(x => /^https/.test(x.at[0]))) {
      const fp = path.join(KITDIR, f.sha); map[f.at[0].split('/').pop().replace(/\.gz$/, '')] = f.sha;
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
  }
})();
