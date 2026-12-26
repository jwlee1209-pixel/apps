// 실시간 자막의 앱 안 인식기·번역기 시험(v1.7): node test/e2e-own.js [묶음 번호] — 진짜 모형, 진짜 소리로 본다. 먼저 node build.js
//  · 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(nihongo-kit, 약 310MB)에 두고, 이 컴퓨터의 작은 서버로 나눠 준다(kit-server.js: 느림·끊김·엉뚱한 내용·막힘)
//  · 소리는 src/asr/news.mp3(지어낸 뉴스 여덟 문장). 마이크는 크롬의 가짜 마이크에 이 소리를 작게(-34dB) 잡음과 함께 넣는다 → 휴대폰으로 스피커 소리를 듣는 처지. ffmpeg 필요
//  1 시험해 보기 · 2 마이크(받는 동안의 소리도, 들은 때, 저장) · 3 받기(이어받기·고장·막힘) · 4 물러나기(못 받음·도중에 죽음·서버로 몰래 보내지 않음) · 5 번역 차례 · 6 컴퓨터 소리·유튜브 · 7 화면·데이터·지우기·죽은 적 있음 · 8 파일로 연 판
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const S = require('./kit-server'), M = require('./mocks-live.js');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const TRUTH = ['こんばんは', '夜のニュースです', 'きょう北の海沿いの町で新しい橋が開通しました', '長さは1.2キロで完成までに6年かかりました', '式にはおよそ300人の住民が集まり橋の上を歩いて渡りました', '町は観光客が2割ほど増えると見込んでいます', '続いて天気です', 'あすは全国的に晴れますが夕方からは風が強まるでしょう'];
let fails = 0, count = 0;
const want = n => !process.argv[2] || process.argv[2].split(',').includes(String(n));
const t = async (name, fn) => { count++; const at = Date.now(); try { await fn(); console.log('  ok  ', name, `(${((Date.now() - at) / 1000).toFixed(1)}초)`); } catch (e) { fails++; console.log('  FAIL', name, '-', String((e && e.message) || e).slice(0, 900)); } };
const norm = s => String(s).normalize('NFKC').replace(/[、。？！…\s]/g, '').replace(/km/gi, 'キロ').replace(/明日/g, 'あす').replace(/今日/g, 'きょう');
const cer = (a, b) => { a = [...norm(a)]; b = [...norm(b)]; let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), p[j] + 1, q[j - 1] + 1); p = q; } return p[b.length] / a.length; };
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';

(async () => {
  S.fetchModels();
  const { net, base, close } = await S.serve(), URL0 = base + '/apps/nihongo/', wav = path.join(os.tmpdir(), 'nihongo-mic.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(S.ROOT, 'src/asr/news.mp3'), '-f', 'lavfi', '-i', 'anoisesrc=d=60:c=pink:a=0.002:r=48000:seed=3', '-filter_complex', '[0:a]aresample=48000,volume=-34dB,adelay=1200,apad=pad_dur=14[a];[a][1:a]amix=inputs=2:duration=first:normalize=0', '-ac', '1', wav]);
  const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`, '--autoplay-policy=no-user-gesture-required'] });
  const junk = [];
  // o { ctx 이어 쓸 창, phone, w, dark, set 설정, store 저장된 것, sr 브라우저 인식기 흉내(false 면 없음), mm 'ok'·'dry', init, live }
  async function open(o = {}) {
    const ctx = o.ctx || await browser.newContext(Object.assign({ viewport: { width: o.w || (o.phone ? 412 : 1000), height: o.h || 860 }, locale: 'ko-KR', colorScheme: o.dark ? 'dark' : 'light' }, o.phone ? { userAgent: ANDROID, isMobile: true, hasTouch: true } : {}));
    const mm = o.ctx ? o.ctx.mm : ctx.mm = { log: [], mode: o.mm || 'ok' };
    if (!o.ctx) {
      await ctx.addInitScript(() => { try { delete self.Translator; } catch (e) { self.Translator = undefined; } });
      await ctx.addInitScript(() => Object.defineProperty(navigator, 'userAgentData', { value: { brands: [{ brand: 'Google Chrome', version: '159' }] }, configurable: true }));
      await ctx.addInitScript(o.sr === false ? M.NO_SR : M.SR_JA);
      if (o.set || o.store) await ctx.addInitScript(x => { if (!localStorage.getItem('nihongo.v1')) localStorage.setItem('nihongo.v1', JSON.stringify(x)); }, Object.assign({ settings: o.set || {} }, o.store));
      if (o.init) await ctx.addInitScript(o.init);
      await ctx.route(/^https:\/\/api\.mymemory\.translated\.net\/.*/, r => { const q = new URL(r.request().url()).searchParams.get('q'); mm.log.push(q); const send = (status, body) => r.fulfill({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); if (mm.mode === 'dry') send(429, { responseStatus: 429, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.' } }); else send(200, { responseStatus: 200, responseData: { translatedText: `번역(${q})` } }); });
      await ctx.route(/^https:\/\/www\.youtube\.com\/embed\/.*/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<body style="background:#234">' }));
    }
    const P = await ctx.newPage();
    P.on('pageerror', e => junk.push('pageerror: ' + e.message));
    P.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) junk.push('console: ' + m.text()); });
    await P.goto(URL0); await P.waitForSelector('#home'); await P.evaluate(S.HOOK, base);
    if (o.live !== false) { await P.click('#tLive'); await P.waitForSelector('#btnLive'); await P.waitForFunction(() => __nihongo.KIT.ear.st); }
    return { ctx, P, mm };
  }
  const ready = (P, k = 'ear', ms = 90000) => P.waitForFunction(k => __nihongo.KIT[k].st === 'ok', k, { timeout: ms });
  const lines = P => P.evaluate(() => { const T = __nihongo.LV.T || __nihongo.LOGS.load()[0]; return T ? T.lines.map(x => ({ ja: x.ja, ko: x.ko, by: x.by, s: x.s, e: x.e })) : []; });
  const said = P => P.evaluate(() => __nihongo.LV.T.lines.map(x => x.ja).join('') + __nihongo.LV.text);
  const heardAll = (P, ms = 70000) => P.waitForFunction(() => __nihongo.LV.T && /強まる/.test(__nihongo.LV.T.lines.map(x => x.ja).join('')), null, { timeout: ms });
  const clean = async P => { const x = await P.evaluate(() => [/null|undefined|NaN|\[object/.test(document.body.innerText), document.documentElement.scrollWidth <= innerWidth + 1]); assert(!x[0], '화면에 null·undefined'); assert(x[1], '옆으로 넘침'); };
  const back = async P => { await P.click('.top .iconbtn'); await P.waitForSelector('#home, #btnLive'); if (await P.$('#home')) await P.click('#tLive'); await P.waitForSelector('#btnLive'); };
  const all = L => cer(TRUTH.join(''), L.map(x => x.ja).join(''));

  let kept = null;      // 모형을 받아 둔 창(뒤의 묶음이 이어 쓴다)
  const warm = async o => { if (!kept) { const a = await open({ phone: true, ...o }); await a.P.evaluate(() => __nihongo.kitLoad('ear')); await a.P.evaluate(() => __nihongo.kitLoad('ko')); await ready(a.P); await ready(a.P, 'ko'); await a.P.close(); kept = a.ctx; } return kept; };

  if (want(1)) {
    console.log('1. 시험해 보기');
    const { P, ctx } = await open({ phone: true });
    await t('처음에는 앱 인식기로 듣고, 얼마를 받는지 미리 알린다(휴대폰은 번역기까지)', async () => {
      await P.waitForSelector('#btnDemo'); const x = await P.evaluate(() => [__nihongo.hearEng(), __nihongo.KIT.ear.st, document.querySelector('#kitNote').textContent, document.querySelector('#lvEng').textContent]);
      assert.strictEqual(x[0], 'own'); assert.strictEqual(x[1], 'need'); assert(/인식기와 번역기를 받습니다\(약 3\d\dMB, 와이파이/.test(x[2]), x[2]); assert(/앱 번역기/.test(x[3]), x[3]);
      assert(!(await P.$('#btnTest')), '브라우저 인식기의 시험 단추'); await clean(P);
    });
    await t('단추 하나로 받아서 켜고, 지어낸 뉴스를 틀어 여덟 문장을 모두 적고 모두 우리말로 옮긴다', async () => {
      await P.click('#btnDemo'); await P.waitForSelector('.lvrun');
      await P.waitForFunction(() => /인식기를 (?:받는|여는|켜는) 중/.test(document.querySelector('#lvNow').textContent), null, { timeout: 5000 });
      await ready(P); await P.waitForFunction(() => __nihongo.LV.text.length > 5, null, { timeout: 20000 });
      assert(/^앱 인식기 · /.test(await P.textContent('#lvStat')));
      await P.waitForFunction(() => __nihongo.LV.T && __nihongo.LV.T.lines.length >= 4, null, { timeout: 40000 });
      await P.screenshot({ path: path.join(OUT, 'own-run.png') }); await clean(P);
      await P.waitForSelector('#demoOut', { timeout: 60000 });
      await P.waitForFunction(() => [...document.querySelectorAll('.demolines li')].every(e => e.querySelector('small')), null, { timeout: 15000 });
      const x = await P.evaluate(() => [document.querySelector('#demoOut').textContent, [...document.querySelectorAll('.demolines li')].map(e => [e.children[0].textContent, e.children[1].textContent])]);
      const c = cer(TRUTH.join(''), x[1].map(v => v[0]).join('')); console.log('       틀린 글자', (c * 100).toFixed(1) + '%', x[0]);
      assert(c <= 0.05, JSON.stringify(x[1])); assert.strictEqual(x[1].length, TRUTH.length, JSON.stringify(x[1]));
      assert(/말하는 빠르기의 \d/.test(x[0])); assert(x[1].every(v => /[가-힣]/.test(v[1]) && !/번역\(/.test(v[1])), JSON.stringify(x[1]));
      assert(/20%/.test(x[1][5][1]), '2割 를 20%로: ' + x[1][5][1]);
      await P.screenshot({ path: path.join(OUT, 'own-demo.png') }); await clean(P);
    });
    await t('시험은 들은 말로 남기지 않고, 마이크도 브라우저 인식기도 쓰지 않는다', async () => {
      assert.strictEqual(await P.evaluate(() => (JSON.parse(localStorage.getItem('nihongo.live') || '[]')).length), 0);
      assert.strictEqual(await P.evaluate(() => window.__srLog.length), 0);
      await P.click('.sheet .btn--primary'); assert(await P.$('#btnLive')); assert(!(await P.$('#lvNote')));
    });
    await t('다시 열면 받아 둔 것으로 바로 켜 둔다(다시 받지 않는다)', async () => {
      await P.close(); const n = net.log.length, b = await open({ ctx });
      await ready(b.P); await ready(b.P, 'ko'); assert.strictEqual(net.log.length, n, net.log.slice(n).join()); await b.P.waitForFunction(() => /소리가 밖으로 나가지 않고/.test(document.querySelector('#kitNote').textContent));
      assert(!(await b.P.evaluate(() => __nihongo.store.kitBoot))); await b.P.close(); kept = ctx;
    });
  }

  if (want(2)) {
    console.log('2. 마이크');
    const { P, ctx } = await open({ phone: true });
    await t('작은 소리(최고점 1%쯤)와 잡음을 마이크로 들어도, 인식기를 받는 동안의 말까지 빠짐없이 적는다', async () => {
      net.bps = 22e6; await P.click('#btnLive'); await P.waitForSelector('.lvrun');
      await P.waitForFunction(() => __nihongo.LV.open); const o = await P.evaluate(() => __nihongo.LV.cap.track.getSettings());
      assert(o.echoCancellation === false && o.noiseSuppression === false && o.autoGainControl === false, JSON.stringify(o));
      await P.waitForFunction(() => /받는 중 \d+%/.test(document.querySelector('#lvNow').textContent)); assert(/담아 두었다가/.test(await P.textContent('#lvNow')));
      const t0 = Date.now(); await ready(P); const wait = await P.evaluate(() => (Date.now() - __nihongo.LV.open) / 1000); net.bps = 0;
      console.log('       인식기가 준비되기까지', wait.toFixed(1) + '초'); assert(wait > 5, '받는 데 걸리는 시간을 흉내 내지 못함 ' + (Date.now() - t0));
      await heardAll(P); const L = await lines(P), c = all(L); console.log('       틀린 글자', (c * 100).toFixed(1) + '%', L.length + '줄'); assert(c <= 0.08, JSON.stringify(L.map(x => x.ja)));
    });
    await t('줄마다 실제로 들린 때가 적힌다(몰아서 적은 것도)', async () => {
      const L = await lines(P), at = q => L.find(x => x.ja.includes(q)); const a = at('開通'), b = at('天気です'), z = at('強まる');
      for (const [x, s] of [[a, 3.8], [b, 23.9], [z, 26.2]]) assert(Math.abs(x.s - s) < 1.6, x.ja + ' ' + x.s + ' ≠ ' + s);
      for (let i = 1; i < L.length; i++) assert(L[i].s >= L[i - 1].s - 0.01 && L[i].e > L[i].s, JSON.stringify(L));
    });
    await t('소리 막대가 움직이고, 우리말은 앱 번역기가 켜질 때까지 무료 번역 서버로 붙는다', async () => {
      assert(await P.evaluate(() => __nihongo.LV.meter && __nihongo.LV.loud > 0));
      await P.waitForFunction(() => __nihongo.LV.T.lines.every(x => x.ko), null, { timeout: 60000 }); const L = await lines(P); assert(L.every(x => ['own', 'mymemory'].includes(x.by)), JSON.stringify(L.map(x => x.by)));
    });
    await t('멈추면 들은 말로 남고, 마이크를 놓아준다', async () => {
      const tr = await P.evaluateHandle(() => __nihongo.LV.cap.track); await P.click('#btnStop'); await P.waitForSelector('#livelog', { timeout: 15000 });
      assert.strictEqual(await tr.evaluate(x => x.readyState), 'ended'); assert((await P.$$('.ll')).length >= 7); assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).length), 1); await clean(P);
    });
    await t('이어서 들으면 하던 말이 끝나기 전에 멈춰도 그 말까지 적는다', async () => {
      await P.click('#btnMoreLive'); await P.waitForSelector('.lvrun'); const n = await P.evaluate(() => __nihongo.LV.T.lines.length);
      await P.waitForFunction(() => /新しい橋/.test(__nihongo.LV.text), null, { timeout: 30000 }); await P.click('#btnStop'); await P.waitForSelector('#livelog', { timeout: 15000 });
      const L = (await lines(P)).slice(n); assert(/新しい橋/.test(L.map(x => x.ja).join('')), JSON.stringify(L.map(x => x.ja))); assert(L.every(x => x.s > 20), '이어 들은 때 ' + JSON.stringify(L.map(x => x.s)));
    });
    await P.close(); kept = kept || ctx;
  }

  if (want(3)) {
    console.log('3. 받기');
    await t('받다가 앱을 닫아도 다음에 받은 데서 잇는다', async () => {
      const a = await open({ phone: true }), all0 = await a.P.evaluate(() => __nihongo.KIT.ear.miss); net.bps = 14e6; net.log.length = 0;
      await a.P.evaluate(() => { __nihongo.kitLoad('ear'); }); await a.P.waitForFunction(() => __nihongo.KIT.ear.got > 6e7, null, { timeout: 60000 }); await a.P.close(); net.bps = 0; const first = new Set(net.log); net.log.length = 0;
      const b = await open({ ctx: a.ctx }), miss = await b.P.evaluate(() => __nihongo.KIT.ear.miss); assert(miss < all0 - 3e7 && miss > 0, `남은 것 ${miss} / ${all0}`);
      await b.P.evaluate(() => { __nihongo.kitLoad('ear'); }); await ready(b.P); const again = net.log.filter(x => first.has(x)); assert(again.length <= 3, '다시 받은 토막 ' + again.length); const enc = net.log.filter(x => /:/.test(x)).length; assert(enc <= 19 - 4, '받은 토막 ' + enc); await a.ctx.close();
    });
    await t('첫 주소가 막히거나 도중에 끊기면 둘째 주소로, 토막으로 주지 않는 곳에서도 받는다', async () => {
      for (const mode of ['fail', 'cut', 'whole']) { const a = await open({ phone: true }); net.bad = { a: mode }; net.log.length = 0; await a.P.evaluate(() => { __nihongo.kitLoad('ear'); }); await ready(a.P); if (mode !== 'whole') assert(net.log.some(x => x.startsWith('b/')), mode); net.bad = {}; await a.ctx.close(); }
    });
    await t('엉뚱한 내용이 오면 쓰지도 남기지도 않는다', async () => {
      const a = await open({ phone: true }); net.bad = { a: 'junk', b: 'junk' }; const r = await a.P.evaluate(() => __nihongo.kitLoad('ear')); net.bad = {}; assert.strictEqual(r, false);
      const x = await a.P.evaluate(async () => { const K = __nihongo.KIT.ear, st = K.st, err = K.err; K.st = ''; await __nihongo.kitCheck(); return [st, err, K.miss]; }); assert.strictEqual(x[0], 'bad'); assert(/상했음/.test(x[1]), x[1]); assert(x[2] > 1.5e8, '상한 토막이 남음 ' + x[2]); await a.ctx.close();
    });
  }

  if (want(4)) {
    console.log('4. 물러나기');
    await t('받지 못하면 그 자리에서 브라우저 인식기로 이어 듣고 알린다', async () => {
      const a = await open({ phone: true }); net.bad = { a: 'fail', b: 'fail' }; await a.P.click('#btnLive'); await a.P.waitForSelector('.lvrun');
      await a.P.waitForFunction(() => window.__voice.ear, null, { timeout: 40000 }); net.bad = {}; assert(/브라우저 인식기로 이어 듣습니다/.test(await a.P.textContent('.toast'))); assert.strictEqual(await a.P.evaluate(() => window.__srLog[0].track), '', '휴대폰은 인식기가 마이크를 스스로 연다');
      await a.P.evaluate(() => window.__voice.say('今日は東京で雪が降りました')); await a.P.waitForFunction(() => __nihongo.LV.T.lines.length === 1); assert(/^브라우저 인식기/.test(await a.P.textContent('#lvStat')));
      await a.P.click('#btnStop'); await a.P.waitForSelector('#livelog'); await back(a.P); assert(/앱 인식기를 쓰지 못해/.test(await a.P.textContent('#kitWhy'))); await a.P.click('#btnOwn'); await a.P.waitForFunction(() => __nihongo.hearEng() === 'own'); await a.ctx.close();
    });
    const ctx = await warm();
    await t('듣는 도중에 인식기가 죽어도 브라우저 인식기로 잇고, 들은 말은 그대로다', async () => {
      const a = await open({ ctx }); await ready(a.P); await a.P.click('#btnLive'); await a.P.waitForFunction(() => __nihongo.LV.T && __nihongo.LV.T.lines.length >= 1 && __nihongo.LV.text.length >= 6, null, { timeout: 30000 });
      const [n, was] = await a.P.evaluate(() => { const x = [__nihongo.LV.T.lines.length, __nihongo.LV.text]; __nihongo.KIT.ear.hear({ fail: '시험' }); return x; });      // 말을 적던 도중에
      await a.P.waitForFunction(() => window.__voice.ear, null, { timeout: 8000 }); await a.P.evaluate(() => window.__voice.say('警察は原因を調べています')); await a.P.waitForFunction(() => __nihongo.LV.T.lines.some(x => /警察/.test(x.ja)), null, { timeout: 8000 });
      const L = await lines(a.P); assert(L.length > n && /警察/.test(L[L.length - 1].ja)); assert(L.slice(n, -1).map(x => x.ja).join('').includes(was.slice(0, 4)), `적던 말 ‘${was}’도 줄로 남는다: ${L.map(x => x.ja).join(' / ')}`); await a.P.close();
    });
    await t('‘이 컴퓨터 안에서 알아듣기’를 켜 둔 사람에게는 서버로 몰래 보내지 않고 멈춘다', async () => {
      const a = await open({ set: { lvLocal: true, lvPick: 'mic' } }); net.bad = { a: 'fail', b: 'fail' }; await a.P.click('#btnLive'); await a.P.waitForSelector('#lvNote', { timeout: 40000 }); net.bad = {};
      assert(/서버로 보내지 않고 멈췄습니다/.test(await a.P.textContent('#lvNote'))); assert.strictEqual(await a.P.evaluate(() => window.__srLog.length), 0); await a.ctx.close();
    });
    await t('앱 인식기를 쓸 수 없는 브라우저는 예전처럼 브라우저 인식기로', async () => {
      const a = await open({ phone: true, live: false, init: () => { window.AudioWorkletNode = undefined; } }); await a.P.click('#tLive'); await a.P.waitForSelector('#btnLive'); await a.P.waitForTimeout(300);
      assert.strictEqual(await a.P.evaluate(() => __nihongo.hearEng()), 'sr'); assert.strictEqual((await a.P.textContent('#lvKit')).trim(), ''); assert(await a.P.$('#btnTest')); await a.ctx.close();
    });
  }

  if (want(5)) {
    console.log('5. 번역 차례');
    const ctx = await warm();
    await t('앱 번역기는 무료 번역 서버에 묻지 않고, 말하는 도중에도 초벌을 보인다', async () => {
      const a = await open({ ctx }); await ready(a.P); await ready(a.P, 'ko'); a.mm.log.length = 0; let draft = '';
      await a.P.evaluate(() => { window.__df = []; setInterval(() => { const N = __nihongo; if (N.DF.ko && N.LV.text) window.__df.push(N.DF.ko); }, 100); });
      await a.P.click('#btnLive'); await heardAll(a.P); await a.P.waitForFunction(() => __nihongo.LV.T.lines.every(x => x.ko)); const L = await lines(a.P); draft = await a.P.evaluate(() => [...new Set(window.__df)]);
      assert(L.every(x => x.by === 'own'), JSON.stringify(L.map(x => x.by))); assert.strictEqual(a.mm.log.length, 0); console.log('       초벌', draft.length + '가지:', draft.slice(0, 3).join(' | ')); assert(draft.length >= 3); assert(/앱 번역기$/.test(await a.P.textContent('#lvStat')));
      await a.P.click('#btnStop'); await a.P.waitForSelector('#livelog'); await a.P.close();
    });
    await t('무료 번역을 다 쓴 날에도 앱 번역기가 켜지면 밀린 줄까지 옮긴다', async () => {
      const a = await open({ phone: true, mm: 'dry' }); net.bps = 60e6; await a.P.click('#btnLive'); await ready(a.P); net.bps = 9e6; await a.P.waitForFunction(() => __nihongo.LV.T.lines.length >= 2, null, { timeout: 30000 }); assert((await lines(a.P)).every(x => !x.ko || x.by === 'own')); net.bps = 0;
      await ready(a.P, 'ko'); await heardAll(a.P); await a.P.waitForFunction(() => __nihongo.LV.T.lines.every(x => x.ko && x.by === 'own'), null, { timeout: 30000 }); assert(!(await a.P.$('#btnKoAgain'))); await a.ctx.close();
    });
    await t('앱 번역기를 끄면 무료 번역 서버로, 브라우저 번역이 있으면 앱 번역기를 받지 않는다', async () => {
      const a = await open({ phone: true, set: { lvKoOwn: false } }); await a.P.waitForSelector('#btnDemo'); assert(/인식기를 받습니다\(약 16\dMB/.test(await a.P.textContent('#kitNote')), await a.P.textContent('#kitNote')); await a.P.evaluate(() => __nihongo.kitLoad('ear')); assert.strictEqual(await a.P.evaluate(() => __nihongo.koEngine()), 'mymemory'); await a.ctx.close();
      const b = await open({ init: () => { self.Translator = { availability: async () => 'available', create: async () => ({ translate: async x => '크롬(' + x + ')' }) }; }, set: { lvPick: 'mic' } }); await b.P.waitForFunction(() => __nihongo.koEngine() === 'browser'); await b.P.click('#btnLive'); await ready(b.P); await b.P.waitForFunction(() => __nihongo.LV.T.lines.length && __nihongo.LV.T.lines[0].ko, null, { timeout: 30000 }); assert.strictEqual((await lines(b.P))[0].by, 'browser'); assert.strictEqual(await b.P.evaluate(() => __nihongo.KIT.ko.st), 'need'); await b.ctx.close();
    });
    await t('번역기가 생긴 휴대폰(크롬 161부터)에서도 번역 자료를 받기 전까지는 앱 번역기로 옮긴다', async () => {
      const a = await open({ phone: true, init: () => { window.__made = 0; self.Translator = { availability: async () => 'downloadable', create: () => { window.__made++; return new Promise(() => {}); } }; } }); await a.P.waitForSelector('#btnDemo'); await a.P.waitForFunction(() => __nihongo.TR.st === 'need'); assert(/인식기와 번역기를 받습니다/.test(await a.P.textContent('#kitNote')), await a.P.textContent('#kitNote'));
      const card = await a.P.textContent('#koCard'); assert(/번역 자료 내려받기/.test(card) && /앱 번역기 쓰기/.test(card), card); await a.P.click('#btnLive'); await ready(a.P); await ready(a.P, 'ko'); await a.P.waitForFunction(() => __nihongo.LV.T.lines.length >= 2 && __nihongo.LV.T.lines.some(x => x.by === 'own'), null, { timeout: 40000 }); assert.strictEqual(await a.P.evaluate(() => window.__made), 0, '휴대폰에서 몰래 받지 않는다'); await a.ctx.close();
    });
    await t('컴퓨터: 브라우저 번역 자료를 받는 동안은 무료 번역, 그것을 다 쓰면 앱 번역기를 받아 밀린 줄까지', async () => {
      const init = () => { self.Translator = { availability: async () => 'downloadable', create: () => new Promise(() => {}) }; }, b = await open({ init, set: { lvPick: 'mic' } }); await b.P.waitForSelector('#btnDemo'); await b.P.waitForFunction(() => __nihongo.TR.st === 'need'); assert(/인식기를 받습니다\(약 16\dMB/.test(await b.P.textContent('#kitNote'))); assert(/무료 번역을 다 쓴 날에/.test(await b.P.textContent('#koCard')));
      await b.P.click('#btnLive'); await b.P.waitForFunction(() => __nihongo.LV.T && __nihongo.LV.T.lines.some(x => x.by === 'mymemory'), null, { timeout: 40000 }); assert.strictEqual(await b.P.evaluate(() => __nihongo.TR.st + __nihongo.KIT.ko.st), 'loadneed'); b.mm.mode = 'dry'; await ready(b.P, 'ko'); await heardAll(b.P); await b.P.waitForFunction(() => __nihongo.LV.T.lines.every(x => x.ko) && __nihongo.LV.T.lines.some(x => x.by === 'own'), null, { timeout: 40000 }); assert(/앱 번역기/.test(await b.P.textContent('#lvStat'))); await clean(b.P); await b.ctx.close();
    });
    await t('번역 일꾼이 죽으면 다시 켜서 잇는다', async () => {
      const a = await open({ ctx }); await ready(a.P); await ready(a.P, 'ko'); await a.P.click('#btnLive'); await a.P.waitForFunction(() => __nihongo.LV.T && __nihongo.LV.T.lines.length >= 2, null, { timeout: 30000 }); await a.P.evaluate(() => __nihongo.KIT.ko.hear({ fail: '시험' }));
      await a.P.waitForFunction(() => __nihongo.KIT.ko.st === 'ok', null, { timeout: 30000 }); await heardAll(a.P); await a.P.waitForFunction(() => { const L = __nihongo.LV.T.lines; return L.every(x => x.ko) && L[L.length - 1].by === 'own'; }, null, { timeout: 40000 }); await a.P.click('#btnStop'); await a.P.waitForSelector('#livelog'); await a.P.close();
    });
    await t('대답 없이 멎은 번역 일꾼도 세 번까지만 다시 켠다', async () => {
      const a = await open({ ctx }); await ready(a.P); await ready(a.P, 'ko'); const st = await a.P.evaluate(async () => { const out = []; for (let i = 0; i < 3; i++) { __nihongo.mtOwn('今日は雪が降りました').catch(() => {}); __nihongo.KIT.ko.hear({ fail: '시험' }); out.push(__nihongo.KIT.ko.st); if (__nihongo.KIT.ko.p) await __nihongo.KIT.ko.p; } return out; });
      assert.deepStrictEqual(st, ['load', 'load', 'bad']); assert.strictEqual(await a.P.evaluate(() => __nihongo.koEngine()), 'mymemory'); await a.P.close();
    });
  }

  if (want(6)) {
    console.log('6. 컴퓨터 소리·유튜브');
    // 화면 공유 흉내: 지어낸 뉴스가 실제로 흐르는 소리
    const CAP = () => { navigator.mediaDevices.getDisplayMedia = async o => { window.__got = (window.__got || []); window.__got.push({ cur: !!o.preferCurrentTab, ec: o.audio.echoCancellation }); const ac = new AudioContext(), d = ac.createMediaStreamDestination(), b = await ac.decodeAudioData(await (await fetch('asr/news.mp3')).arrayBuffer()), s = ac.createBufferSource(); s.buffer = b; s.connect(d); s.start(ac.currentTime + 1); const v = document.createElement('canvas').captureStream(1); window.__trk = d.stream.getAudioTracks()[0]; return new MediaStream([window.__trk, ...v.getVideoTracks()]); }; };
    const a = await open({ init: CAP, set: { lvKoOwn: false } });
    await t('유튜브: 이 탭의 소리를 받아 앱 인식기로 적는다', async () => {
      assert(await a.P.$('#btnLive')); await a.P.click('#btnLive'); await a.P.waitForSelector('#lvTube iframe'); await ready(a.P); await heardAll(a.P); const c = all(await lines(a.P)); console.log('       틀린 글자', (c * 100).toFixed(1) + '%'); assert(c <= 0.05); assert.deepStrictEqual(await a.P.evaluate(() => window.__got[0]), { cur: true, ec: false }); assert.strictEqual(await a.P.evaluate(() => window.__srLog.length), 0);
      await a.P.click('#btnStop'); await a.P.waitForSelector('#livelog');
    });
    await t('컴퓨터 소리: 공유를 끊으면 받아 둔 말까지 적고 끝난다', async () => {
      await back(a.P); await a.P.click('.seg button[data-v="tab"]'); await a.P.click('#btnLive'); await a.P.waitForFunction(() => /新しい橋/.test(__nihongo.LV.text), null, { timeout: 30000 });
      await a.P.evaluate(() => window.__trk.stop()); await a.P.waitForSelector('#livelog', { timeout: 15000 }); assert(/新しい橋/.test((await lines(a.P)).map(x => x.ja).join(''))); assert(/소리 공유가 끝나/.test(await a.P.textContent('.toast')));
    });
    await a.ctx.close();
  }

  if (want(7)) {
    console.log('7. 화면·데이터·지우기');
    await t('휴대폰 데이터면 먼저 묻고, 받지 않겠다면 브라우저 인식기로 듣는다', async () => {
      const a = await open({ phone: true, init: () => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', addEventListener() {} }, configurable: true }) }); net.log.length = 0;
      await a.P.click('#btnLive'); await a.P.waitForSelector('#cellGo'); assert(/약 16\dMB/.test(await a.P.textContent('.sheet'))); assert.strictEqual(net.log.length, 0); await a.P.screenshot({ path: path.join(OUT, 'own-cell.png') });
      await a.P.click('#cellWeb'); await a.P.waitForFunction(() => window.__voice.ear, null, { timeout: 8000 }); assert.strictEqual(net.log.filter(x => /^[ab]\//.test(x)).length, 0); await a.P.click('#btnStop'); await a.P.waitForSelector('#btnLive');
      await a.P.click('#btnOwn'); await a.P.click('#btnLive'); await a.P.click('#cellGo'); await ready(a.P); await a.P.waitForFunction(() => __nihongo.LV.T.lines.length && __nihongo.LV.T.lines[0].ko, null, { timeout: 30000 }); assert.strictEqual(await a.P.evaluate(() => __nihongo.KIT.ko.st), 'need', '번역기까지 받지는 않는다'); assert.strictEqual((await lines(a.P))[0].by, 'mymemory'); await a.ctx.close();
    });
    const ctx = await warm();
    await t('브라우저 인식기로 바꿨다가 되돌릴 수 있고, 고른 것은 기억한다', async () => {
      const a = await open({ ctx }); await a.P.click('#btnWeb').catch(async () => { await ready(a.P); await ready(a.P, 'ko'); await a.P.click('#btnWeb'); }); assert.strictEqual(await a.P.evaluate(() => __nihongo.hearEng()), 'sr'); assert(await a.P.$('#btnTest')); await clean(a.P); await a.P.close();
      const b = await open({ ctx }); assert.strictEqual(await b.P.evaluate(() => __nihongo.hearEng()), 'sr'); assert(/골라 두었습니다/.test(await b.P.textContent('#kitWhy'))); await b.P.click('#btnOwn'); assert.strictEqual(await b.P.evaluate(() => __nihongo.hearEng()), 'own'); await b.P.close();
    });
    await t('켜다가 화면이 죽은 적이 있으면 저절로 다시 켜지 않는다', async () => {
      const a = await open({ ctx, live: false }); await a.P.evaluate(() => { const d = JSON.parse(localStorage.getItem('nihongo.v1')); d.kitBoot = 'ear'; localStorage.setItem('nihongo.v1', JSON.stringify(d)); });      // 스스로 화면을 벗어날 때는 표시를 지우므로, 갑자기 죽은 것처럼 저장된 것만 바꾼다
       await a.P.reload(); await a.P.waitForSelector('#home'); await a.P.click('#tLive'); await a.P.waitForSelector('#kitWhy');
      assert(/화면이 멎었습니다/.test(await a.P.textContent('#kitWhy'))); assert.strictEqual(await a.P.evaluate(() => __nihongo.hearEng()), 'sr'); await a.P.click('#btnOwn'); await ready(a.P); await a.P.close();
    });
    await t('받아 둔 것 지우기', async () => {
      const a = await open({ ctx }); await ready(a.P); await ready(a.P, 'ko'); await a.P.waitForSelector('#btnErase'); await a.P.click('#btnErase'); await a.P.click('.sheet .btn--primary'); await a.P.waitForFunction(() => __nihongo.KIT.ear.st === 'need' && __nihongo.KIT.ko.st === 'need'); assert(await a.P.evaluate(() => __nihongo.KIT.ear.miss > 1.6e8 && __nihongo.KIT.ko.miss > 1.5e8 && !__nihongo.KIT.ear.w)); kept = null; await a.ctx.close();
    });
    await t('좁은 화면(320px)·어두운 화면에서도 넘치지 않는다', async () => {
      const a = await open({ phone: true, w: 320, h: 640, dark: true }); await clean(a.P); await a.P.screenshot({ path: path.join(OUT, 'own-320.png'), fullPage: true }); await a.P.click('#btnDemo'); await ready(a.P); await a.P.waitForFunction(() => __nihongo.LV.T.lines.length >= 3, null, { timeout: 40000 }); await clean(a.P); await a.P.screenshot({ path: path.join(OUT, 'own-320-run.png') });
      await a.P.click('#btnStop'); await a.P.waitForSelector('#demoOut'); await clean(a.P); await a.ctx.close();
    });
  }

  if (want(8)) {
    console.log('8. 파일로 연 판');
    await t('파일로 열어도 앱 인식기로 듣는다(실행기는 웹 주소에서)', async () => {
      const ver = require('../package.json').appVersion, ctx = await browser.newContext({ viewport: { width: 1000, height: 860 }, locale: 'ko-KR' }), own = [];
      await ctx.addInitScript(() => { try { delete self.Translator; } catch (e) { self.Translator = undefined; } }); await ctx.addInitScript(M.NO_SR); await ctx.route(/mymemory/, r => r.abort());
      await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/nihongo\/asr\//, r => { const f = path.basename(new URL(r.request().url()).pathname); own.push(f); r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }, body: fs.readFileSync(path.join(S.WEB, 'asr', f)) }); });
      const P = await ctx.newPage(); P.on('pageerror', e => junk.push('파일 판 pageerror: ' + e.message)); await P.goto('file://' + path.join(S.ROOT, 'dist', `나란히일본어_v${ver}.html`)); await P.waitForSelector('#home');
      await P.evaluate(b => { for (const K of Object.values(__nihongo.KIT)) for (const f of K.files) if (/^https:\/\/huggingface/.test(f.at[0])) f.at = [`${b}/hf/a/${f.sha}`]; }, base);
      await P.click('#tLive'); await P.waitForSelector('#btnLive'); assert.strictEqual(await P.evaluate(() => __nihongo.hearEng()), 'own'); await P.click('.seg button[data-v="mic"]').catch(() => {}); await P.click('#btnLive'); await ready(P); await P.waitForFunction(() => __nihongo.LV.T && /新しい橋/.test(__nihongo.LV.T.lines.map(x => x.ja).join('') + __nihongo.LV.text), null, { timeout: 40000 });
      for (const f of ['vad.bin', 'ort.mjs', 'ort.bin']) assert(own.includes(f), own.join()); await P.click('#btnStop'); await P.waitForSelector('#livelog'); await ctx.close();
    });
  }

  await t('화면 오류가 없다', async () => assert.deepStrictEqual(junk, []));
  await browser.close(); close();
  console.log(`${count}개 가운데 ${fails ? fails + '개 실패' : '모두 통과'}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
