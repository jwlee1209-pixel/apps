// 앱 인식기 시험(웹 판): node build.js 뒤에 node test/e2e-own.js [고를 글자]. FAST=1 이면 1부만, REAL=1 이면 2부만
//  1부 흉내 일꾼: 언제 무슨 글이 오는지 시험이 정해, 까다로운 때를 본다. 마이크 소리는 진짜 길(가짜 마이크 → AudioWorklet → 일꾼)로 들어온다
//  2부 진짜 모형·진짜 소리: 모형과 사람 목소리는 만든 곳의 것을 받아 쓴다(kit-server.js). ffmpeg 필요
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK } = require('./mocks'), S = require('./kit-server'), C = require('./load')();
const OUT = path.join(__dirname, 'out'), only = process.argv[2] || '';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0, count = 0, part = 1, browser, srv;
const t = async (name, fn) => { if (only && !name.includes(only) || process.env.REAL && part < 2) return; count++; if (srv) Object.assign(srv.net, { bps: 0, bad: {} }); try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 6).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), T = (p, f, a) => p.evaluate(f, a), text = (p, q) => p.$eval(q, e => e.textContent).catch(() => '');
// 일꾼과 주고받는 말은 kouyi/src/asr/ear-worker.js 의 것과 같다
const FAKE = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false }, cfg))}, runs = [], glyphs = text => [...('▁' + text.replace(/ /g, '▁'))].map((c, i) => [c, i * 0.12, 0]);
self.onmessage = e => { const m = e.data;
  if (m.kit) { postMessage({ kitLang: m.kit.lang }); setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot); }
  if (m.open) { const r = { gen: m.open.gen, n: 0 }; runs.push(r); m.open.port.onmessage = x => { if (!r.n) postMessage({ sound: r.gen, rate: m.open.rate }); r.n += x.data.length || 0; }; }
  if (m.end) setTimeout(() => postMessage({ gen: m.end, over: true }), 80);
  if (m.fake) { if (m.fake.text !== undefined) { m.fake.w = glyphs(m.fake.text); delete m.fake.text; } postMessage(m.fake); } };`;
const SPY = () => { const W = window.Worker; window.__sound = []; window.__lang = ''; window.__workers = 0; window.Worker = class extends W { constructor(u) { super(u); window.__workers++; this.addEventListener('message', e => { const m = e.data || {}; if (m.sound) window.__sound.push(m.sound); if (m.kitLang) window.__lang = m.kitLang; }); } };
  window.__own = { gen: () => [...window.__maum.OWN.keys()].pop(), put(x) { window.__maum.EAR.w.postMessage({ fake: Object.assign({ gen: this.gen(), lag: 0, rtf: 0.1 }, x) }); }, say(text) { this.put({ on: true }); this.put({ text, fin: false, on: true }); this.put({ text, fin: true, rest: true, on: false }); } }; };
async function open(o = {}) {
  const ctx = o.ctx || await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: o.ua, isMobile: !!o.ua, hasTouch: !!o.ua, permissions: o.deny ? [] : ['microphone'], serviceWorkers: 'block' }), out = [];
  if (!o.ctx) {
    await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(o.sr === false ? NO_SR : SR_MOCK); await ctx.addInitScript(API_MOCK); await ctx.addInitScript(SPY);
    await ctx.addInitScript(x => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); localStorage.setItem('maum.v1', JSON.stringify(x)); }, Object.assign({ seen: o.fresh ? {} : { hear: 1, pick: 1 } }, o.st));
    if (o.pre) await ctx.addInitScript(o.pre);
    await ctx.route(/^https:/, r => { out.push(r.request().url()); return r.abort(); });      // 바깥으로 나가는 것은 모두 적어 두고 막는다
  }
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(srv.base + '/apps/maum/'); await page.waitForSelector('#talk'); await page.waitForFunction(() => window.__maum.EAR.st);
  await page.evaluate(S.HOOK, srv.base);
  if (o.fake !== false) { await page.evaluate(code => { const { KIT_SRC, EAR } = window.__maum; KIT_SRC.ear = code; EAR.files = []; EAR.st = ''; }, FAKE(o.fake)); await page.evaluate(() => window.__maum.kitCheck()); }
  return { ctx, page, errors, out };
}
const clean = async o => { assert.deepStrictEqual(o.errors, []); await o.ctx.close(); };
const ready = p => p.waitForFunction(() => window.__own.gen() && window.__sound.includes(window.__own.gen()) && window.__maum.EAR.st === 'ok');      // 소리가 일꾼에게 닿고 있는지

(async () => {
  const launch = wav => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(wav ? [`--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] });
  srv = await S.serve(); browser = await launch();
  console.log('1부. 흉내 일꾼');
  await t('받아 둔 인식기로 한마디 듣기: 브라우저 인식기를 켜지 않고, 말을 쉬면 저절로 끝나 답 보기가 나온다. 바깥으로 아무것도 나가지 않는다', async () => {
    const o = await open(), p = o.page; assert.strictEqual(await T(p, () => __maum.micKind()), 'own'); await p.click('#btnHear'); await ready(p); assert.strictEqual(await T(p, () => window.__lang), 'ko');
    await T(p, () => { __own.put({ on: true }); __own.put({ text: '주말에 뭐', fin: false, on: true }); }); await p.waitForFunction(() => /주말에 뭐/.test(document.querySelector('#live').textContent)); await T(p, () => __own.put({ text: '주말에 뭐 하세요?', fin: true, rest: true, on: false })); await p.waitForFunction(() => __maum.T.heard); assert.strictEqual(await text(p, '.heard'), '주말에 뭐 하세요?');
    assert.strictEqual(await T(p, () => __srLog.length), 0); assert.strictEqual(await T(p, () => __maum.MIC.held.size), 0, '마이크를 놓는다'); assert.deepStrictEqual(o.out, []); await clean(o);
  });
  await t('들어오는 소리의 크기로 창턱의 빛이 움직이고, 다시 누르면 그때까지 적은 것으로 답한다', async () => {
    const o = await open(), p = o.page; await p.click('#btnHear'); await ready(p); await p.waitForFunction(() => document.querySelector('#sill').classList.contains('vol')); await T(p, () => __own.put({ text: '많이 바쁘시죠', fin: false, on: true })); await p.waitForFunction(() => /바쁘/.test(__maum.T.live)); await p.click('#btnHear'); await p.waitForFunction(() => __maum.T.heard); assert.strictEqual(await text(p, '.heard'), '많이 바쁘시죠'); await clean(o);
  });
  await t('이어 듣기: 차례마다 답을 바꾸고, 내가 고른 말은 내 말로 친다. 말이 이어지는 동안에는 끊지 않는다', async () => {
    const o = await open({ st: { settings: { flow: true } } }), p = o.page; await p.click('#btnHear'); await ready(p); await T(p, () => __own.say('식사는 하셨어요?')); await p.waitForFunction(() => __maum.T.heard); await p.click('.ln >> nth=0'); const mine = await text(p, '#bigsay'); await T(p, s => __own.say(s), mine); await p.waitForFunction(() => __maum.T.pick && __maum.T.pick.said);
    await T(p, () => { __own.put({ text: '저는 요즘', fin: true, rest: false, on: true }); }); await wait(1600); assert.strictEqual(await T(p, () => __maum.T.items.length), 2, '말이 이어지는 중이면 기다린다'); await T(p, () => __own.put({ text: '목공을 배워요', fin: true, rest: true, on: false })); await p.waitForFunction(() => __maum.T.items.length === 3); assert.strictEqual(await text(p, '.heard, #live') !== '', true); assert.strictEqual(await T(p, () => __maum.T.heard.t), '저는 요즘 목공을 배워요'); await p.click('#btnHear'); await p.waitForFunction(() => !__maum.T.mic); await clean(o);
  });
  await t('인식기가 켜지지 않으면 소리를 말없이 브라우저로 넘기지 않고 다시 묻는다. 브라우저를 고르면 바로 듣는다', async () => {
    const o = await open({ fake: { fail: true } }), p = o.page; await p.click('#btnHear'); await p.waitForSelector('#hearWebWay'); assert.match(await text(p, '#dialog'), /켜지 못했어요/); assert.strictEqual(await T(p, () => __srLog.length), 0, '묻기 전에는 브라우저 인식기를 켜지 않는다'); await T(p, () => window.__sr.push({ say: ['오늘 날씨가 춥죠'], wait: 200 })); await p.click('#hearWebWay'); await p.waitForFunction(() => __maum.T.heard); assert.strictEqual(await text(p, '.heard'), '오늘 날씨가 춥죠'); await clean(o);
  });
  await t('브라우저 인식기를 고른 사람이 인터넷이 끊기면 받아 둔 인식기로 바꿔 듣는다(소리가 밖으로 나가지 않는 쪽)', async () => {
    const o = await open({ st: { settings: { eng: 'web' } } }), p = o.page; await T(p, () => window.__sr.push({ error: 'network' })); await p.click('#btnHear'); await ready(p); assert.match(await text(p, '#toast'), /이 기기 안의 인식기로 들어요/); await T(p, () => __own.say('잘 지내셨어요?')); await p.waitForFunction(() => __maum.T.heard); await clean(o);
  });
  await t('마이크를 허락하지 않으면 까닭을 알리고 다시 누를 수 있다', async () => {
    const o = await open({ pre: () => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }; } }), p = o.page; await p.click('#btnHear'); await p.waitForFunction(() => /마이크가 꺼져/.test((document.querySelector('#toast') || {}).textContent || '')); assert.match(await text(p, '#btnHear'), /상대 말 듣기/); await clean(o);
  });
  await t('휴대폰에서 이어 듣다가 화면을 벗어나면 마이크를 놓고, 돌아오면 다시 듣는다', async () => {
    const o = await open({ ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Mobile Safari/537.36', st: { settings: { flow: true } } }), p = o.page; await p.click('#btnHear'); await ready(p); const vis = v => T(p, v2 => { Object.defineProperty(document, 'visibilityState', { value: v2, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v); await vis('hidden'); await p.waitForFunction(() => __maum.MIC.held.size === 0); assert.strictEqual(await T(p, () => __maum.T.st), 'hear'); await vis('visible'); await ready(p); await T(p, () => __own.say('잘 지내셨어요?')); await p.waitForFunction(() => __maum.T.heard); await p.click('#btnHear'); await p.waitForFunction(() => !__maum.T.mic); await clean(o);
  });
  await t('다른 통역 앱이 마이크를 쓰겠다고 하면 놓고 알려 준다(함께 쓰는 약속)', async () => {
    const o = await open({ ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Mobile Safari/537.36' }), p = o.page, q = await o.ctx.newPage(); await q.goto(srv.base + '/apps/maum/manifest.json'); await q.evaluate(() => { window.__m = []; const c = window.__c = new BroadcastChannel('interp-mic'); c.onmessage = e => window.__m.push(e.data); }); await p.bringToFront(); await p.click('#btnHear'); await ready(p); assert.deepStrictEqual(await q.evaluate(() => window.__m), [{ take: 'maum' }]); await q.evaluate(() => window.__c.postMessage({ take: 'talk' })); await p.waitForFunction(() => __maum.MIC.held.size === 0 && !__maum.T.mic); assert.match(await text(p, '#toast'), /다른 통역 앱이/); await q.waitForFunction(() => window.__m.some(x => x.gave === 'maum')); await clean(o);
  });
  await t('브라우저 인식기를 고르면 앱 인식기를 쓰지 않는다. 설정에서 바꿀 수 있다', async () => {
    const o = await open(), p = o.page; await T(p, () => __maum.go('settings', true, 'hear')); await p.click('[data-v=web]'); assert.strictEqual(await T(p, () => __maum.micKind()), 'sr'); await p.click('[data-v=own]'); assert.strictEqual(await T(p, () => __maum.micKind()), 'own'); assert.match(await text(p, '#kitSet'), /받아 두었어요/); await clean(o);
  });
  await t('지난번에 켜다가 앱이 꺼졌으면 까닭을 알리고 다시 고르게 한다. 설정에서 다시 켜 볼 수 있다', async () => {
    const o = await open({ st: { earBoot: 1, settings: { eng: 'own' } } }), p = o.page; assert.strictEqual(await T(p, () => __maum.micKind()), ''); await p.click('#btnHear'); assert.match(await text(p, '#dialog'), /켜다가 앱이 꺼졌어요/); await p.click('#dlgNo'); await T(p, () => __maum.go('settings', true, 'hear')); assert.match(await text(p, '#kitSet'), /앱이 꺼졌어요/); await p.click('#kitGo'); await p.waitForFunction(() => __maum.EAR.st === 'ok'); assert.strictEqual(await T(p, () => __maum.micKind()), 'own'); await clean(o);
  });
  await t('연습에서도 앱 인식기로 내 말을 듣는다', async () => { const o = await open(), p = o.page; await T(p, () => __maum.go('practice')); await p.click('#pMic'); await ready(p); await T(p, () => __own.say('안녕하세요. 몇 층 눌러 드릴까요?')); await p.waitForFunction(() => __maum.P.turns.length === 2); assert.strictEqual(await T(p, () => __maum.P.turns[0].t), '안녕하세요. 몇 층 눌러 드릴까요?'); await clean(o); });

  part = 2;
  if (!process.env.FAST) {
    S.fetchModels();
    const wavOf = (name, files) => { const f = path.join(os.tmpdir(), `maum-${name}.wav`), n = files.length; execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(x => ['-i', x]), '-filter_complex', files.map((x, i) => `[${i}]aresample=48000,aformat=channel_layouts=mono,adelay=${i ? 200 : 1500},apad=pad_dur=2.6[a${i}]`).join(';') + ';' + files.map((x, i) => `[a${i}]`).join('') + `concat=n=${n}:v=0:a=1`, f]); return f; };
    const said = fs.readFileSync(path.join(S.WAVS, 'trans.txt'), 'utf8').trim().split('\n').map(l => l.replace(/^\S+\s+/, '').trim()), w = i => path.join(S.WAVS, i + '.wav'), bare = s => s.replace(/[^가-힣]/g, '');
    await browser.close(); console.log('2부. 진짜 모형·사람 목소리');
    browser = await launch(wavOf('one', [w(3)]));
    await t('처음 고를 때: 이 기기 안에서 듣기를 고르면 받는 동안 띠가 보이고, 다 받으면 켜진다. 사람 목소리를 그대로 적는다', async () => {
      const o = await open({ fake: false, fresh: true }), p = o.page; assert.strictEqual(await T(p, () => __maum.EAR.st), 'need'); srv.net.bps = 26e6; await p.click('#btnHear'); assert.match(await text(p, '#hearOwnWay'), /81MB/); await p.click('#hearOwnWay'); await p.waitForFunction(() => /받는 중 \d+%/.test(document.querySelector('#kitBar').textContent)); await p.click('#btnHear'); assert.match(await text(p, '#toast'), /받는 중/); assert.strictEqual(await T(p, () => __srLog.length), 0, '받는 동안에도 브라우저 인식기로 새지 않는다'); await p.screenshot({ path: path.join(OUT, 'getting.png') }); await p.waitForFunction(() => __maum.EAR.st === 'ok', null, { timeout: 90000 }); srv.net.bps = 0; assert(await p.isHidden('#kitBar')); assert.match(await text(p, '#toast'), /이 기기 안에서 들어요/);
      await p.click('#btnHear'); await p.waitForFunction(() => __maum.T.heard, null, { timeout: 30000 }); const h = await text(p, '.heard'); console.log('       들은 글:', h, '/ 켜는 데', await T(p, () => __maum.EAR.ms), 'ms'); assert.strictEqual(bare(h), bare(said[3])); assert((await p.$$('#lines .ln')).length >= 3); assert.deepStrictEqual(o.out, []);
      const n = srv.net.log.length, p2 = await o.ctx.newPage(); await p2.goto(srv.base + '/apps/maum/'); await p2.waitForFunction(() => __maum.EAR.st === 'have'); assert.strictEqual(srv.net.log.length, n, '다시 열면 받지 않는다'); await clean(o);
    });
    await t('받다가 끊기면 알리고, 이어 받으면 받은 데서 잇는다. 상한 것은 쓰지 않는다', async () => {
      const o = await open({ fake: false, pre: () => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, [400, 1500, 4000, 8000].includes(ms) ? 5 : ms, ...a); } }), p = o.page; srv.net.log.length = 0; srv.net.bad = { a: 'fail', b: 'cut' }; await T(p, () => { __maum.kitGet(); }); await p.waitForFunction(() => __maum.EAR.st === 'bad' && /받다가 끊겼어요/.test(document.querySelector('#kitBar').textContent), null, { timeout: 20000 }); srv.net.bad = { a: 'junk' }; await p.click('#kitBar button'); await p.waitForFunction(() => __maum.EAR.st === 'bad' && /상했음/.test(__maum.EAR.err), null, { timeout: 40000 }); srv.net.bad = {}; await p.click('#kitBar button'); await p.waitForFunction(() => __maum.EAR.st === 'ok', null, { timeout: 60000 }); await clean(o);
    });
    await t('다른 통역 앱이 받아 둔 것이 있으면 받지 않고 읽어 쓴다. 그 창고는 건드리지 않는다', async () => {
      const o = await open({ fake: false }), p = o.page; await T(p, () => __maum.kitGet()); await p.waitForFunction(() => __maum.EAR.st === 'ok', null, { timeout: 60000 });
      const move = () => new Promise((ok, no) => { const a = indexedDB.open('maum-asr'); a.onsuccess = () => { const b = indexedDB.open('interp-asr', 1); b.onupgradeneeded = () => b.result.createObjectStore('f'); b.onsuccess = () => { const s = a.result.transaction('f', 'readonly').objectStore('f'), ks = s.getAllKeys(), vs = s.getAll(); vs.onsuccess = () => { const t = b.result.transaction('f', 'readwrite'); ks.result.forEach((k, i) => t.objectStore('f').put(vs.result[i], k)); t.oncomplete = () => { a.result.close(); b.result.close(); const d = indexedDB.deleteDatabase('maum-asr'); d.onsuccess = d.onblocked = () => ok(ks.result.length); }; t.onerror = no; }; }; }; });
      const n = await T(p, move); await p.close(); srv.net.log.length = 0; const p2 = await o.ctx.newPage(); await p2.goto(srv.base + '/apps/maum/'); await p2.waitForFunction(() => __maum.EAR.st === 'have'); await p2.evaluate(S.HOOK, srv.base); assert.strictEqual(await T(p2, () => __maum.kitLoad()), true); assert.deepStrictEqual(srv.net.log, []); await T(p2, () => __maum.kitErase()); const left = await T(p2, () => new Promise(ok => { const a = indexedDB.open('interp-asr'); a.onsuccess = () => { const q = a.result.transaction('f', 'readonly').objectStore('f').getAllKeys(); q.onsuccess = () => ok(q.result.length); }; })); assert.strictEqual(left, n); await clean(o);
    });
    await browser.close(); browser = await launch(wavOf('two', [w(0), w(1), w(2)]));
    await t('이어 듣기로 사람 목소리 셋을 차례로 적는다', async () => {
      const o = await open({ fake: false, st: { settings: { flow: true } } }), p = o.page; await T(p, () => __maum.kitGet()); await p.waitForFunction(() => __maum.EAR.st === 'ok', null, { timeout: 60000 }); await p.click('#btnHear'); await p.waitForFunction(() => __maum.T.items.length >= 3, null, { timeout: 60000 }); const got = await T(p, () => __maum.T.items.map(x => x.t)); console.log('       들은 글:', got.join(' / ')); for (let i = 0; i < 3; i++) { const k = C.likeness(got[i], said[i]); assert(k > 0.8, `${k.toFixed(2)} ${got[i]}`); } await p.click('#btnHear'); await p.waitForFunction(() => !__maum.T.mic, null, { timeout: 20000 }); await clean(o);
    });
  }
  await browser.close(); srv.close();
  console.log(fails ? `\n${count} 가운데 ${fails} 실패` : `\n${count}개 모두 통과`);
  process.exit(fails ? 1 : 0);
})();
