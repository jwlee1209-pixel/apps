// 화면 시험(Playwright): node build.js && node test/e2e.js [이름의 일부]
//  · 처음 묻기 → 눕기 → 두 번 두드리기·화장실·잠이 안 와요 → 아침 기록 → 지난 밤들·자세히 → 진료용 Word, 도중에 닫힘·배터리·깨우기·뒤로, 인터넷 없이, 보안(CSP), 화면 폭, 설치
//  · 마이크는 크롬의 가짜 마이크에 test/snore.js 가 만든 코골이를 흘려 넣는다(진짜 시간으로 1분쯤). 긴 밤은 일꾼에 바로 먹여 본다
// 진짜 휴대폰에서 밤새 켜 두는 것, 실제 방의 마이크, 스피커로 듣는 크기는 여기서 알 수 없다
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert'), os = require('os');
const { made } = require('./fake'), S = require('./snore'), ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'), WEB = path.join(ROOT, 'dist', 'web', 'sleep'), BASE = 'https://jwlee1209-pixel.github.io/apps/sleep/';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] || '', eq = assert.deepStrictEqual, MIN = 60000, HOUR = 3600000;
let fails = 0, count = 0, browser;
const t = async (name, fn) => { if (only && !name.includes(only)) return; count++; const t0 = Date.now(); try { await fn(); console.log('  ok  ', name, `(${((Date.now() - t0) / 1000).toFixed(1)}초)`); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 6).join(' | ')); if (process.env.TRACE) console.log(e.stack); } };
const TYPE = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', mjs: 'application/javascript', png: 'image/png', woff2: 'font/woff2', webm: 'audio/webm', txt: 'text/plain; charset=utf-8' };
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const HAS = { snore: true, apnea: true, wc: true, tube: true };
// 화면 켜 두기·배터리 흉내
const MOCK = () => {
  window.__locks = 0; window.__held = 0; try { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__locks++; window.__held++; const l = new EventTarget(); l.release = async () => { window.__held--; l.dispatchEvent(new Event('release')); }; return l; } } }); } catch (e) { /* 무시 */ }
  const b = window.__bat = { charging: true, level: 0.8, onchargingchange: null, onlevelchange: null }; navigator.getBattery = async () => b;
};
async function open({ w = 390, h = 844, dark = false, set = {}, nights = null, now = null, mic = true, ready = true, b = browser, ua = UA, pre } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: !!ua, hasTouch: !!ua, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: mic ? ['microphone'] : [], userAgent: ua, acceptDownloads: true, serviceWorkers: 'block' }), errors = [], out = [];
  await ctx.addInitScript(MOCK); if (pre) await ctx.addInitScript(pre);
  await ctx.addInitScript(o => { if (location.protocol === 'about:' || localStorage.getItem('test.seeded')) return; localStorage.setItem('test.seeded', '1'); localStorage.setItem('danjam.v1', JSON.stringify(o)); }, { set: Object.assign({ ready, theme: dark ? 'dark' : 'light', ear: false, first: false }, set), tips: ready ? { bed: 1 } : {} });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (!r.request().url().startsWith(BASE)) { out.push(r.request().url()); return r.abort(); } const f = decodeURIComponent(u.pathname.replace('/apps/sleep/', '')) || 'index.html', p = path.join(WEB, f); if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, headers: { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }, body: fs.readFileSync(p) }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  if (now) await page.clock.install({ time: new Date(now) });
  await page.goto(BASE); await page.waitForFunction(() => window.__ready);
  if (nights) { await page.evaluate(async L => { for (const n of L) await __danjam.putNight(n); __danjam.go('home', false); }, nights); }
  return { ctx, page, errors, out };
}
const T = (page, f, a) => page.evaluate(f, a), D = 'window.__danjam';
const nightUp = async (page, h = 7) => { await T(page, h => { const N = __danjam.NT.n; N.bed -= h * 3600000; for (const e of N.ev) e.t -= h * 1800000; }, h); };
const kinds = page => T(page, () => __danjam.NT.n.ev.map(e => e.k));
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=user-gesture-required'] });

  await t('처음 묻기: 때 → 해당 사항 → 마이크를 켜면 가려내는 파일을 받아 간직하고, 첫 화면에 맞춘 할 일이 나온다', async () => {
    const { ctx, page, errors, out } = await open({ ready: false, set: { ear: true } });
    await page.click('[aria-label="눕는 때 10분 뒤로"]'); eq(await page.textContent('.ctext >> nth=0'), '밤 11시 40분'); await page.fill('#suUp', '06:30'); eq(await page.textContent('.ctext >> nth=1'), '아침 6시 30분');
    await page.click('#suNext'); for (const k of ['snore', 'wc']) await page.click(`.chip[data-k=${k}]`); await page.click('#suNext'); await page.click('#suEar');
    await page.waitForSelector('#home', { timeout: 60000 }); const s = await T(page, () => __danjam.store.set); eq([s.ready, s.bed, s.up, s.has, s.ear], [true, 1420, 390, { snore: true, wc: true }, true]);
    eq(await T(page, async () => (await (await caches.open('danjam-ear')).keys()).map(r => new URL(r.url).pathname.split('/').pop()).sort()), ['ort.bin', 'ort.mjs', 'yamnet.bin']);
    eq(await T(page, () => [__danjam.EAR.st, !!__danjam.EAR.mic, !!__danjam.EAR.w]), ['', false, false], '확인만 하고 마이크를 놓는다'); assert(await page.isVisible('#careStrip')); eq(await page.getAttribute('#goal', 'data-g'), 'water'); assert((await page.textContent('#prep')).includes('밤 10시 40분부터'));
    await page.reload(); await page.waitForSelector('#home'); eq(errors, []); eq(out, []); await ctx.close();
  });
  await t('마이크를 거절하면 까닭을 알려 주고, 듣기 없이도 시작할 수 있다', async () => {
    const { ctx, page } = await open({ ready: false, pre: () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; } });
    await page.click('#suNext'); await page.click('#suNext'); await page.click('#suEar'); await page.waitForFunction(() => /마이크가 꺼져/.test(document.querySelector('#suMic').textContent)); await page.click('#suNo'); await page.waitForSelector('#home'); eq(await T(page, () => __danjam.store.set.ear), false); await ctx.close();
  });
  await t('처음 자는 밤에는 휴대폰 두는 법을 한 번만 보여 준다', async () => {
    const { ctx, page } = await open(); await T(page, () => { __danjam.store.tips = {}; }); await page.click('#goNight'); await page.waitForSelector('#firstBed'); await page.click('#bedGo'); await page.waitForSelector('.v-lie');
    await nightUp(page); await page.click('#night'); await wait(700); await T(page, () => __danjam.nightEnd()); await page.waitForSelector('#morning'); await page.click('[data-q="4"]'); await page.click('#amSave'); await page.waitForSelector('#home'); await page.click('#goNight'); await page.waitForSelector('.v-lie'); eq(await page.isVisible('#firstBed'), false); await ctx.close();
  });
  await t('눕기: 누운 때를 적고, 화면을 켜 두고, 전체 화면으로, 소리가 나온다. 조금 뒤 까만 화면', async () => {
    const { ctx, page, errors } = await open({ set: { first: true } }); await page.click('#goNight'); await page.waitForSelector('.v-lie');
    await page.waitForFunction(() => __danjam.SND.el && __danjam.SND.el.currentTime > 0.4 && !__danjam.SND.el.paused, null, { timeout: 15000 }); await page.waitForFunction(() => __danjam.SND.nodes.length === 1, null, { timeout: 20000 });
    const s = await T(page, () => [__danjam.SND.kind, __danjam.SND.ctx.state, window.__locks > 0, !!document.fullscreenElement, Math.abs(__danjam.NT.n.bed - Date.now()) < 60000, __danjam.NT.n.ev[0].first, Math.round((__danjam.SND.end - __danjam.SND.from) / 60000)]); eq(s, ['story', 'running', true, true, true, 1, 20]);
    await page.waitForSelector('.v-black', { timeout: 20000 }); const px = await page.screenshot({ path: path.join(OUT, 'black.png') }); assert(px.length < 9000, '까만 화면에 무엇이 보임 ' + px.length); eq(errors, []); await ctx.close();
  });
  await t('까만 화면에서 두 번 두드리면 바로 소리, 한 번이면 단추 셋, 그대로 두면 다시 까매진다', async () => {
    const { ctx, page } = await open(); await page.click('#goNight'); await page.waitForSelector('.v-lie'); await T(page, () => __danjam.nightView('black'));
    for (const [x, y] of [[60, 90], [320, 420], [200, 620], [340, 760], [200, 830]]) { await T(page, () => { __danjam.sndStop(0); __danjam.NT.tap = 0; __danjam.nightView('black'); }); const n0 = (await kinds(page)).length; await page.touchscreen.tap(x, y); await wait(220); await page.touchscreen.tap(x, y); await page.waitForFunction(() => __danjam.SND.on && __danjam.NT.view === 'black'); eq((await kinds(page)).slice(n0), ['calm'], `(${x},${y}) 에서 두 번`); }
    await T(page, () => { __danjam.sndStop(0); }); await wait(700); await page.touchscreen.tap(200, 400); await page.waitForSelector('.v-pads'); assert(await page.isVisible('#nWc')); eq(await T(page, () => __danjam.SND.on), false); await page.waitForSelector('.v-black', { timeout: 17000 }); await ctx.close();
  });
  await t('화장실: 낮은 불빛 → 돌아와 누르면 소리. 잠이 안 와요: 낱말·몸·숨·소리·일어나 앉기', async () => {
    const { ctx, page, errors } = await open(); await page.click('#goNight'); await page.waitForSelector('.v-lie');
    const pads = async () => { await T(page, () => { __danjam.NT.tap = 0; __danjam.nightView('pads'); }); }; await pads(); await page.click('#nWc'); await page.waitForSelector('.v-wc'); eq(await T(page, () => __danjam.SND.on), false); await page.click('#nBack'); await page.waitForFunction(() => __danjam.SND.on && __danjam.SND.kind === 'story');
    await pads(); await page.click('#nOther'); await page.click('#nP_words'); await page.waitForFunction(() => __danjam.SND.word, null, { timeout: 45000 }); const a = await T(page, () => __danjam.SND.word); await page.waitForFunction(w => __danjam.SND.word !== w, a, { timeout: 12000 });
    await pads(); await page.click('#nStop'); await wait(1300); await pads(); await page.click('#nHard'); await page.click('#nP_breath'); await page.waitForFunction(() => __danjam.SND.kind === 'breath' && __danjam.SND.what === 'breath'); await pads(); await page.click('#nOther'); await page.click('#nP_noise'); await page.waitForFunction(() => __danjam.SND.kind === 'noise' && __danjam.SND.nodes.length === 1 && !__danjam.SND.miss, null, { timeout: 20000 });
    await pads(); await page.click('#nStop'); await wait(1300); await pads(); await page.click('#nHard'); await page.click('#nSit'); await page.waitForSelector('.v-sit'); await page.click('#nLie'); await page.waitForSelector('.v-black');
    eq(await kinds(page), ['wc', 'back', 'calm', 'hard', 'calm', 'calm', 'hard', 'sit', 'calm']); eq(errors, []); await ctx.close();
  });
  await t('소리는 정한 때에 천천히 작아져 꺼지고, 이야기가 끝나면 다음 이야기로 이어진다', async () => {
    const { ctx, page } = await open(); await page.click('#tab_listen'); await page.click('[data-play="n:fan"]'); await page.waitForFunction(() => __danjam.SND.on && __danjam.SND.nodes.length === 1, null, { timeout: 20000 });
    // 한순간만 재면 작아지기 시작하는 때와 겹쳐 됐다 안 됐다 하므로, 꺼질 때까지 0.1초마다 잰다
    const g = await T(page, () => new Promise(ok => { const s = __danjam.SND, L = [], t0 = Date.now(); __danjam.sndPlay({ kind: 'noise', noise: 'low', mins: 0.12 }); const i = setInterval(() => { if (s.on) L.push(s.out.gain.value); if (!s.on || Date.now() - t0 > 12000) { clearInterval(i); ok(L); } }, 100); })), top = Math.max(...g), down = g.slice(g.lastIndexOf(top)); assert(top > 0.8 && down.length >= 6 && down[down.length - 1] < top * 0.1 && down.every((v, i) => !i || v <= down[i - 1]), `천천히 작아지지 않음 ${down.map(v => v.toFixed(3))}`);
    await page.waitForFunction(() => !__danjam.SND.on, null, { timeout: 5000 }); await page.waitForFunction(() => __danjam.SND.nodes.length === 0);
    await T(page, () => { __danjam.sndPlay({ kind: 'story', mins: 30 }); }); await page.waitForFunction(() => __danjam.SND.el && __danjam.SND.el.duration > 60 && __danjam.SND.el.currentTime > 0.2, null, { timeout: 15000 }); const a = await T(page, () => { const s = __danjam.SND; s.el.currentTime = s.el.duration - 0.6; return s.what; }); await page.waitForFunction(a => __danjam.SND.what && __danjam.SND.what !== a, a, { timeout: 12000 }); await ctx.close();
  });
  await t('듣기 화면: 고른 것이 저장되고, 물소리는 화장실 이야기를 해 주고, 들어 보기·멈추기가 된다', async () => {
    const { ctx, page, errors } = await open({ set: { has: HAS } }); await page.click('#tab_listen'); await page.click('.mpick[data-m=words]'); await page.click('#mins [data-v="30"]'); await page.click('#voice [data-v=m]'); await page.click('.mpick[data-m=rain]'); assert(/화장실/.test(await page.textContent('#toast'))); eq(await T(page, () => { const s = __danjam.store.set; return [s.play, s.mins, s.voice, s.noise]; }), ['words', 30, 'm', 'rain']);
    await page.click('#tales [data-play]'); await page.waitForFunction(() => __danjam.SND.el && __danjam.SND.el.currentTime > 0.2, null, { timeout: 15000 }); assert(await page.isVisible('#nowBar')); await page.click('#nowStop'); await page.waitForFunction(() => !__danjam.SND.on); eq(await page.isVisible('#nowBar'), false);
    await page.click('[data-play="n:fan"]'); await page.waitForFunction(() => /선풍기/.test(document.querySelector('#nowBar').textContent)); await page.click('#tab_home'); await page.waitForFunction(() => !__danjam.SND.on); await page.click('#tab_listen');
    await page.fill('#vol', '30'); eq(await T(page, () => __danjam.store.set.vol), 0.3); eq(errors, []); await ctx.close();
  });
  await t('아침: 밤에 누른 대로 채워져 있고, 저장하면 첫 화면·지난 밤들에 나오고, 고치고 지울 수 있다', async () => {
    const { ctx, page, errors } = await open({ now: '2031-03-14T23:10:00+09:00', set: { has: HAS } }); await page.check('[data-p=side]'); await page.click('#goNight'); await page.waitForSelector('.v-lie');
    const pads = () => T(page, () => { __danjam.NT.tap = 0; __danjam.nightView('pads'); }); await page.clock.fastForward(90 * MIN); await pads(); await page.click('#nWc'); await page.clock.fastForward(4 * MIN); await page.click('#nBack'); await page.clock.fastForward(150 * MIN); await pads(); await page.click('#nCalm'); await page.clock.fastForward(226 * MIN);
    await pads(); assert(/곧 일어날 때|지났어요/.test(await page.textContent('.npnote'))); await T(page, () => { __danjam.NT.tap = 0; }); await page.click('#nUp'); await page.waitForSelector('#morning'); eq([await page.textContent('#amWake'), await page.textContent('#amWc')], ['2', '1']); assert(await page.locator('[data-t=side].on').count(), '저녁에 친 ‘옆으로’가 옮겨 오지 않음');
    await page.click('#amSave'); assert(/골라 주세요/.test(await page.textContent('#amMsg'))); await page.click('[data-q="4"]'); await page.click('[aria-label="깬 수 하나 늘리기"]'); await page.click('[data-t=alcohol]'); await page.click('#amSleepy [data-v="3"]'); await page.click('#amSave'); await page.waitForSelector('#home'); await page.clock.fastForward(1000); await page.waitForSelector('#dialog:not([hidden])'); assert(/운전/.test(await page.textContent('#dialog'))); await page.click('#warnCare'); await page.waitForSelector('#care'); await page.click('#tab_home');
    assert(/세 번 깼어요. 화장실은 한 번/.test(await page.textContent('#last')), await page.textContent('#last')); await page.click('#tab_log'); eq(await page.locator('.qrow').count(), 1); await page.click('.qrow'); assert(/괜찮아요, 옆으로 잠, 술/.test(await page.textContent('#dialog'))); await page.click('#editNight'); await page.waitForSelector('#morning'); await page.click('[data-q="2"]'); await page.click('#amSave');
    await page.waitForSelector('#home'); await page.reload(); await page.waitForSelector('#home'); await page.click('#tab_log'); await page.click('.qrow'); assert(/얕았어요/.test(await page.textContent('#dialog')), '다시 열어도 남아 있어야'); await page.click('#delNight'); await page.click('#dlgYes'); await page.waitForFunction(() => __danjam.NIGHTS.size === 0); eq(errors, []); await ctx.close();
  });
  await t('잠깐 켜 본 밤은 남기지 않고, 이미 적은 밤에 다시 누워도 덮어쓰지 않는다', async () => {
    const { ctx, page } = await open({ now: '2031-03-14T22:00:00+09:00' }); await page.click('#goNight'); await page.waitForSelector('.v-lie'); await page.clock.fastForward(5 * MIN); await T(page, () => __danjam.nightEnd()); await page.waitForSelector('#home'); await page.waitForFunction(() => __danjam.NIGHTS.size === 0);
    await page.click('#goNight'); await page.waitForSelector('.v-lie'); await page.clock.fastForward(8 * HOUR); await T(page, () => __danjam.nightEnd()); await page.waitForSelector('#morning'); await page.click('[data-q="3"]'); await page.click('#amSave'); await page.waitForSelector('#home'); const a = await T(page, () => JSON.stringify(__danjam.NIGHTS.get('2031-03-14').am));
    await page.click('#goNight'); await page.waitForSelector('.v-lie'); eq(await T(page, () => [__danjam.NT.n.id, __danjam.NT.n.nap]), ['2031-03-14~2', true]); eq(await T(page, () => JSON.stringify(__danjam.NIGHTS.get('2031-03-14').am)), a); await ctx.close();
  });
  await t('밤에 앱이 닫혔다 열리면 이어서 잘지 묻고, 이으면 같은 밤에 적는다', async () => {
    const { ctx, page } = await open(); await page.click('#goNight'); await page.waitForSelector('.v-lie'); await T(page, () => { __danjam.NT.tap = 0; __danjam.nightView('pads'); }); await page.click('#nCalm'); const id = await T(page, () => __danjam.NT.n.id); await page.reload(); await page.waitForSelector('#resume'); await page.click('#rGo'); await page.waitForSelector('.v-black'); eq(await T(page, () => [__danjam.NT.n.id, __danjam.NT.n.ev.filter(e => e.k === 'calm').length]), [id, 1]);
    await page.reload(); await page.waitForSelector('#rUp'); await page.click('#rUp'); await page.waitForSelector('#morning'); eq(await T(page, () => localStorage.getItem('danjam.on')), null); await ctx.close();
  });
  await t('휴대폰의 뒤로 단추: 밤에는 밤 화면에 머물고, 낮에는 앞 화면으로, 창이 열려 있으면 창만 닫힌다', async () => {
    const { ctx, page } = await open({ nights: made('2031-03-15', 3) }); await page.click('#tab_log'); await page.click('#tab_care'); await page.goBack(); await page.waitForSelector('#log'); await page.goBack(); await page.waitForSelector('#home'); await page.click('#btnGear'); await page.click('#btnBack'); await page.waitForSelector('#home');
    await page.click('#goNight'); await page.waitForSelector('.v-lie'); await T(page, () => { history.back(); }); await wait(300); eq(await T(page, () => [__danjam.NT.on, __danjam.NT.view, document.querySelector('#night').hidden]), [true, 'black', false]); await ctx.close();
  });
  await t('깨우기: 10분 앞부터 밝아지고, 때가 되면 종이 울리고, 9분 미루고, 일어나면 아침 기록으로', async () => {
    const { ctx, page, errors } = await open({ now: '2031-03-14T23:10:00+09:00', set: { alarm: true, up: 420 } }); await page.click('#goNight'); await page.waitForSelector('.v-lie'); await page.clock.fastForward(20000); await page.waitForSelector('.v-black'); await page.clock.fastForward(7 * HOUR + 46 * MIN); await page.waitForSelector('.v-dawn'); const c = await T(page, () => document.querySelector('#night').style.background); assert(/rgb/.test(c) && c !== 'rgb(0, 0, 0)', c);
    await page.clock.fastForward(5 * MIN); await page.waitForSelector('.v-ring'); await page.click('#nSnooze'); await page.waitForSelector('.v-black'); await page.clock.fastForward(8 * MIN); eq(await T(page, () => __danjam.NT.view), 'black'); await page.clock.fastForward(70000); await page.waitForSelector('.v-ring'); eq(await page.isVisible('#nSnooze'), false); await page.click('#nRise'); await page.waitForSelector('#morning'); eq(errors, []); await ctx.close();
  });
  await t('배터리가 15%보다 적어지면 마이크와 화면 켜 두기를 놓고, 충전기를 꽂으라고 한다', async () => {
    const { ctx, page } = await open({ pre: () => { window.__bat.charging = false; } }); await page.click('#goNight'); await page.waitForFunction(() => /충전기/.test(document.querySelector('#night').textContent)); eq(await T(page, () => window.__held), 1); await T(page, () => { window.__bat.level = 0.14; window.__bat.onlevelchange(); }); eq(await T(page, () => [window.__held, __danjam.EAR.mic, __danjam.NT.on]), [0, null, true]); await wait(5600); eq(await T(page, () => window.__held), 0, '놓은 뒤 다시 켜지 않는다'); await ctx.close();
  });
  await t('일꾼에 긴 밤을 먹여 보기: 코 곤 시간·끊긴 수와 길이가 대본과 맞고, 소리를 트는 동안은 세지 않는다', async () => {
    const { ctx, page, errors } = await open(); page.setDefaultTimeout(200000);
    // 12분: 1~5분 골기, 25초·45초 끊김, 6~8분 조용, 8~9분 골기(이때 앱이 소리를 냄), 10~11분 작게 골기
    const plan = [...S.steady(60, 120), ...S.steady(146, 200), ...S.steady(246, 300), ...S.steady(480, 540), ...S.steady(600, 660, 4, -45)], y = S.night(16000, 720, plan);
    fs.writeFileSync(path.join(OUT, 'night.f32'), Buffer.from(y.buffer)); await T(page, () => { const i = document.createElement('input'); i.type = 'file'; i.id = 'zz'; document.body.append(i); }); await page.setInputFiles('#zz', path.join(OUT, 'night.f32'));
    const r = await T(page, async () => {
      const buf = await document.querySelector('#zz').files[0].arrayBuffer(), y = new Float32Array(buf), t0 = performance.now(); await __danjam.earKit(); const ms = performance.now() - t0, w = __danjam.EAR.w, got = [], ch = new MessageChannel();
      const over = new Promise(ok => { w.onmessage = e => { got.push(e.data); if (e.data.over || e.data.fail) ok(); }; }); w.postMessage({ open: { rate: 16000, port: ch.port2, t: Date.now() } }, [ch.port2]); const t1 = performance.now();
      for (let i = 0; i < y.length; i += 16000) { if (i === 478 * 16000) { w.postMessage({ mask: true }); await new Promise(r => setTimeout(r, 400)); } if (i === 542 * 16000) { await new Promise(r => setTimeout(r, 400)); w.postMessage({ mask: false }); await new Promise(r => setTimeout(r, 50)); } ch.port1.postMessage(y.slice(i, i + 16000)); if (i % 160000 === 0) await new Promise(r => setTimeout(r, 60)); }
      await new Promise(r => setTimeout(r, 3000)); w.postMessage({ end: true }); await over; return { ms, run: performance.now() - t1, fail: got.filter(m => m.fail).map(m => m.fail), min: got.filter(m => m.min).map(m => m.min), gap: got.filter(m => m.gap).map(m => m.gap), clip: got.filter(m => m.clip).map(m => ({ kind: m.clip.kind, sec: m.clip.sec, n: m.clip.u8.length })) };
    });
    eq(r.fail, []); const sn = (a, b) => r.min.filter(m => m.i >= a && m.i < b).reduce((s, m) => s + m.sn, 0); console.log('       ', `켜는 데 ${Math.round(r.ms)}ms, 12분치 ${(r.run / 1000).toFixed(1)}초, 1~5분 ${sn(1, 5)}초, 8~9분 ${sn(8, 9)}초, 10~11분 ${sn(10, 11)}초, 끊김 ${r.gap.map(g => g.d).join('·')}`);
    assert(sn(1, 5) > 140 && sn(1, 5) < 190, '1~5분 ' + sn(1, 5)); assert(sn(8, 9) <= 4, '소리를 트는 동안 셈 ' + sn(8, 9)); assert(sn(10, 11) > 45, '작은 코골이 ' + sn(10, 11)); eq(r.gap.length, 2); assert(Math.abs(r.gap[0].d - 28) < 2.5 && Math.abs(r.gap[1].d - 48) < 2.5, JSON.stringify(r.gap)); assert(r.min.length === 12 || r.min.length === 13, "분 " + r.min.length); assert(r.clip.filter(c => c.kind === 'gap').length === 2 && r.clip.some(c => c.kind === 'snore') && r.clip.every(c => Math.abs(c.n / 16000 - c.sec) < 0.01)); eq(errors, []); await ctx.close();
  });
  await t('진료: 단계를 누르면 넘어가고, 사흘은 있어야 Word 를 만들고, 만든 파일이 열린다', async () => {
    const a = await open({ now: '2031-03-15T20:00:00+09:00', set: { has: HAS } }); await a.page.click('#careStrip'); eq(await a.page.isDisabled('#mkReport'), true); await a.page.click('.steps [data-k=book]'); eq(await T(a.page, () => __danjam.store.set.doc), 'book'); await a.page.click('.steps [data-k=care]'); eq(await T(a.page, () => [__danjam.store.set.doc, __danjam.store.set.pap]), ['care', 'no']); await a.page.click('#papSet [data-v=use]'); await a.page.click('#tab_home'); eq(await a.page.isVisible('#careStrip'), false); assert(/양압기/.test(await a.page.textContent('#prep'))); await a.ctx.close();
    const { ctx, page, errors } = await open({ now: '2031-03-15T20:00:00+09:00', nights: made('2031-03-15', 14), set: { has: HAS } }); await page.click('#tab_care'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#mkReport')]); eq(d.suggestedFilename(), '수면기록요약_2031-03-15.docx'); await d.saveAs(path.join(OUT, 'report.docx')); assert(fs.statSync(path.join(OUT, 'report.docx')).size > 12000); eq(errors, []); await ctx.close();
  });
  await t('기록을 파일로 저장했다가 다른 휴대폰에서 불러오고, 다른 파일은 받지 않고, 모두 지우기', async () => {
    const a = await open({ nights: made('2031-03-15', 5), set: { has: HAS } }); await a.page.click('#btnGear'); const [d] = await Promise.all([a.page.waitForEvent('download'), a.page.click('#setSave')]), f = path.join(OUT, 'save.json'); await d.saveAs(f); await a.ctx.close();
    const { ctx, page } = await open({ nights: made('2031-03-13', 1, 99) }); await page.click('#btnGear'); fs.writeFileSync(path.join(OUT, 'bad.json'), '{"app":"x"}'); await page.setInputFiles('#setFile', path.join(OUT, 'bad.json')); await page.waitForFunction(() => /기록 파일이 아니에요/.test((document.querySelector('#toast') || {}).textContent)); await page.setInputFiles('#setFile', f); await page.click('#dlgYes'); await page.waitForFunction(() => __danjam.NIGHTS.size === 5); await page.click('#setErase'); await page.click('#dlgYes'); await page.waitForFunction(() => __danjam.NIGHTS.size === 0); await page.reload(); await page.waitForSelector('#home'); eq(await T(page, () => [__danjam.NIGHTS.size, __danjam.store.set.ready]), [0, true]); await ctx.close();
  });
  await t('인터넷 없이: 받아 둔 이야기가 나오고, 하나도 없으면 소리만이라도 나온다. 화면은 저장본으로 열린다', async () => {
    // 서비스 워커는 흉내 낸 주소로는 켜지지 않아 이 컴퓨터의 작은 서버로 연다
    const http = require('http'), srv = http.createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname.replace('/apps/sleep/', '')) || 'index.html', p = path.join(WEB, f); if (!fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    const home = `http://localhost:${srv.address().port}/apps/sleep/`, ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await ctx.addInitScript(() => { if (!localStorage.getItem('danjam.v1')) localStorage.setItem('danjam.v1', JSON.stringify({ set: { ready: true, ear: false } })); }); const page = await ctx.newPage(); await page.goto(home); await page.waitForFunction(() => window.__ready); await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await T(page, async () => { for (let i = 0; i < 100 && ((await __danjam.audHave('f')) < 1 || __danjam.AUD.busy); i++) await new Promise(r => setTimeout(r, 300)); }); assert(await T(page, () => __danjam.audHave('f')) >= 1, '이야기를 받아 두지 않음');
    srv.closeAllConnections(); await new Promise(ok => srv.close(ok)); await page.reload(); await page.waitForSelector('#home', { timeout: 15000 }); await page.mouse.click(5, 300); await T(page, () => { __danjam.sndPlay({ kind: 'story' }); }); await page.waitForFunction(() => __danjam.SND.el && __danjam.SND.el.currentTime > 0.2, null, { timeout: 15000 });
    await T(page, async () => { __danjam.sndStop(0); await caches.delete('danjam-audio'); __danjam.AUD.got.clear(); }); await wait(300); await T(page, () => { __danjam.sndPlay({ kind: 'story' }); }); await page.waitForFunction(() => __danjam.SND.miss && __danjam.SND.kind === 'noise' && __danjam.SND.nodes.length > 0, null, { timeout: 20000 }); await ctx.close();
  });
  await t('보안: 이 주소 밖으로는 아무것도 나가지 못하고, 넣은 글이 코드로 돌지 않는다', async () => {
    const { ctx, page, out } = await open(); const r = await T(page, async () => { const bad = []; document.addEventListener('securitypolicyviolation', e => bad.push(e.effectiveDirective)); const a = await fetch('https://example.com/x').then(() => 'sent', () => 'blocked'); new Image().src = 'https://example.com/i.png'; const s = document.createElement('script'); s.textContent = 'window.__hacked = 1'; document.head.append(s); try { const w = new WebSocket('wss://example.com'); w.onerror = () => {}; } catch (e) { bad.push('ws'); } await new Promise(r => setTimeout(r, 300)); return [a, window.__hacked || 0, [...new Set(bad)].sort()]; }); eq(r[0], 'blocked'); eq(r[1], 0); assert(r[2].includes('connect-src') && r[2].includes('img-src') && r[2].includes('script-src-elem'), JSON.stringify(r[2])); eq(out, []); await ctx.close();
  });
  await t('화면 폭 320~412, 큰 글자, 어두운 화면: 옆으로 넘치지 않고, 누를 곳이 작지 않고, 글자가 또렷하다', async () => {
    const bad = [];
    for (const [w, size, dark] of [[320, 'l', false], [360, 'l', true], [390, 'm', false], [412, 'm', true]]) {
      const { ctx, page, errors } = await open({ w, h: 780, dark, set: { size, has: HAS }, nights: made('2031-03-15', 16), now: '2031-03-15T21:00:00+09:00' });
      for (const v of ['home', 'log', 'listen', 'care', 'settings', 'morning', 'n:lie', 'n:pads', 'n:hard', 'n:sit', 'n:wc', 'n:sure', 'n:ring', 'open']) {
        if (v === 'n:lie') { await T(page, () => __danjam.go('home')); await page.click('#goNight'); await page.waitForSelector('.v-lie'); }
        if (v.startsWith('n:')) await T(page, x => { __danjam.NT.tap = 0; __danjam.nightView(x); }, v.slice(2)); else if (v === 'open') { await T(page, () => __danjam.nightEnd()); await T(page, () => __danjam.go('log')); await page.click('.qrow'); } else await T(page, x => __danjam.go(x, true, x === 'morning' ? [...__danjam.NIGHTS.keys()].pop() : undefined), v);
        await T(page, () => { for (const d of document.querySelectorAll('details')) d.open = true; });
        const r = await T(page, () => {
          const L = c => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] == null ? 1 : m[3]]; }, lum = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }, out = [], W = document.documentElement.clientWidth, night = document.querySelector('#night'), at = !night.hidden, dlg = document.querySelector('#dialog'), root = at ? night : dlg && !dlg.hidden ? dlg : document.body;
          if (document.documentElement.scrollWidth > W + 1) out.push('넘침 ' + document.documentElement.scrollWidth);
          const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
          for (const e of root.querySelectorAll('button,a[href],select,summary,input:not([type=time]):not([type=file])')) { if (!seen(e)) continue; const r = e.getBoundingClientRect(), p = e.closest('label'), q = p ? p.getBoundingClientRect() : r, inline = getComputedStyle(e).display === 'inline'; const wide = () => { e.scrollIntoView({ block: 'center' }); const z = e.getBoundingClientRect(), y = z.top + z.height / 2; return [-20, 20].every(d => document.elementFromPoint(z.left + z.width / 2, y + d) === e); }; if (!inline && (q.height < 43.5 || q.width < 40) && !wide()) out.push(`작은 단추 ${e.id || e.className || e.tagName} ${Math.round(q.width)}×${Math.round(q.height)} ${e.textContent.slice(0, 12)}`); if (r.right > W + 1 || r.left < -1) out.push('밖으로 나감 ' + (e.id || e.textContent.slice(0, 12))); }
          const bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = L(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
          for (const e of root.querySelectorAll('*')) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !seen(e) || e.closest('svg,script,style,#toast') || e.disabled) continue; const s = getComputedStyle(e), a = lum(L(s.color)), b = lum(bgOf(e)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), px = parseFloat(s.fontSize), want = at ? 2.2 : px >= 24 || (px >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5; if (k < want) out.push(`흐린 글자 ${k.toFixed(1)} ${e.textContent.trim().slice(0, 14)}`); if (px < 13) out.push(`작은 글자 ${px} ${e.textContent.trim().slice(0, 14)}`); if (e.scrollWidth > e.clientWidth + 2 && s.overflowX !== 'visible' && s.display !== 'inline') out.push('잘린 글자 ' + e.textContent.trim().slice(0, 14)); }
          return [...new Set(out)];
        });
        if (r.length) bad.push(`${w}/${size}/${dark ? '어두움' : '밝음'} ${v}: ${r.slice(0, 5).join('; ')}`);
      }
      eq(errors, []); await ctx.close();
    }
    eq(bad, []);
  });
  await t('설치: 크롬이 준비되면 바로 설치 창을 띄우고, 카드를 닫으면 설정에 남는다', async () => {
    const { ctx, page } = await open(); await page.waitForSelector('#a2hsCard'); await T(page, () => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__asked = (window.__asked || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); }); await page.click('#a2hsCard .a2hs-main'); await page.waitForFunction(() => window.__asked === 1 || document.querySelector('#dialog .inst')); if (!(await T(page, () => window.__asked))) { await page.click('#dialog .btn.gold'); await page.waitForFunction(() => window.__asked === 1); } await ctx.close();
    const b = await open(); await b.page.waitForSelector('#a2hsCard'); await b.page.click('#a2hsCard .iconbtn'); eq(await b.page.isVisible('#a2hsCard'), false); await b.page.click('#btnGear'); assert(/설치하기/.test(await b.page.textContent('#settings'))); await b.ctx.close();
  });
  await browser.close();

  // 가짜 마이크로 실제 길을 그대로: 마이크 → 소리 조각 → 일꾼 → 기록 → 들어 보기
  const wavFile = path.join(os.tmpdir(), 'danjam-snore.wav'); fs.writeFileSync(wavFile, S.wav(S.night(48000, 100, [...S.steady(6, 34, 4, -30), ...S.steady(52, 78, 4, -30)]), 48000));
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavFile}%noloop`, '--autoplay-policy=no-user-gesture-required'] });
  await t('마이크로 들어온 코골이가 그 밤의 기록이 되고, 남겨 둔 소리를 듣고 파일로 저장할 수 있다', async () => {
    const { ctx, page, errors } = await open({ set: { ear: true, has: HAS } }); page.setDefaultTimeout(120000); await T(page, () => __danjam.earKit()); await page.click('#goNight'); await page.waitForFunction(() => __danjam.EAR.st === 'on'); await wait(88000); await T(page, () => { const n = __danjam.NT.n; n.bed -= 3 * 3600000; delete n.nap; /* 낮에 시험해도 밤으로 */ }); await T(page, () => __danjam.nightEnd()); await page.waitForSelector('#morning');
    const r = await page.waitForFunction(() => { const n = [...__danjam.NIGHTS.values()][0]; return n && n.ear && n.ear.min.length && __danjam.EAR.st === '' && { sec: n.ear.min.reduce((a, m) => a + m[1], 0), sn: n.ear.min.reduce((a, m) => a + m[4], 0), gap: n.ear.gap }; }).then(h => h.jsonValue()); console.log('       ', JSON.stringify(r)); assert(r.sec > 70 && r.sec < 100, '들은 초 ' + r.sec); assert(r.sn > 36 && r.sn < 66, '코 곤 초 ' + r.sn); eq(r.gap.length, 1); assert(Math.abs(r.gap[0][1] - 20) < 3, JSON.stringify(r.gap));
    const C = await T(page, async () => (await __danjam.clipsOf([...__danjam.NIGHTS.keys()][0])).map(c => [c.kind, Math.round(c.sec), c.u8.length > 100000])); assert(C.some(c => c[0] === 'gap') && C.some(c => c[0] === 'snore') && C.every(c => c[2]), JSON.stringify(C));
    await page.click('[data-q="3"]'); await page.click('#amSave'); await page.waitForSelector('#home'); await page.click('#last .ribbtn'); await page.waitForSelector('.cliplist li'); await page.click('.cliplist .cplay'); await page.waitForFunction(() => __danjam.HEAR.key); await page.click('.cliplist .cplay.on, .cliplist [aria-label="멈추기"]'); await page.waitForFunction(() => !__danjam.HEAR.key); const [d] = await Promise.all([page.waitForEvent('download'), page.click('.cliplist .iconbtn')]); await d.saveAs(path.join(OUT, 'clip.wav')); const w = fs.readFileSync(path.join(OUT, 'clip.wav')); eq(w.toString('latin1', 0, 4), 'RIFF'); let e = 0; for (let i = 44; i < w.length; i += 2) e = Math.max(e, Math.abs(w.readInt16LE(i))); assert(e > 15000, '소리가 너무 작음 ' + e); eq(errors, []); await ctx.close();
  });
  await t('설정의 ‘잘 들리는지 시험하기’: 코 고는 소리를 알아듣고, 설정을 나가면 마이크를 놓는다', async () => {
    const { ctx, page, errors } = await open({ set: { ear: true } }); page.setDefaultTimeout(60000); await page.click('#btnGear'); await page.click('#earTry'); await page.waitForFunction(() => /코골이로 잘 들려요/.test(document.querySelector('#earTest').textContent)); assert(parseFloat(await T(page, () => document.querySelector('.meter i').style.width)) >= 1); await page.click('#btnBack'); await page.waitForSelector('#home'); await page.waitForFunction(() => __danjam.EAR.st === '' && !__danjam.EAR.mic); eq(await T(page, () => __danjam.NIGHTS.size), 0); eq(errors, []); await ctx.close();
  });
  await t('도중에 마이크가 끊기면 다시 열어 같은 밤에 이어 적고, 이야기가 나오는 동안은 듣지 않은 것으로 적는다', async () => {
    const { ctx, page, errors } = await open({ set: { ear: true, first: true } }); page.setDefaultTimeout(60000); await T(page, () => __danjam.earKit()); await page.click('#goNight'); await page.waitForFunction(() => __danjam.EAR.st === 'on' && __danjam.EAR.masked); await wait(8000); await T(page, () => { __danjam.sndStop(0.2); }); await page.waitForFunction(() => !__danjam.EAR.masked); await wait(5000);
    await T(page, () => { const t = __danjam.EAR.mic.getAudioTracks()[0]; window.__old = t; t.dispatchEvent(new Event('ended')); }); eq(await T(page, () => __danjam.EAR.mic), null); await page.waitForFunction(() => __danjam.EAR.mic && __danjam.EAR.st === 'on' && __danjam.EAR.mic.getAudioTracks()[0] !== window.__old); await wait(6000);
    await T(page, () => { const n = __danjam.NT.n; n.bed -= 3600000; }); await T(page, () => __danjam.nightEnd()); const r = await page.waitForFunction(() => { const n = [...__danjam.NIGHTS.values()][0]; return n && n.ear && n.ear.min.length && __danjam.EAR.st === '' && n.ear.min; }).then(h => h.jsonValue()); const sum = k => r.reduce((a, m) => a + m[k], 0); console.log('       ', JSON.stringify(r)); assert(sum(2) >= 6 && sum(2) <= 14, '가린 초 ' + sum(2)); assert(sum(1) >= 8 && sum(1) <= 24, '들은 초 ' + sum(1)); eq(new Set(r.map(m => m[0])).size, r.length, '같은 분이 둘'); eq(errors, []); await ctx.close();
  });
  await t('통역 앱이 마이크를 달라고 하면 놓아 준다', async () => {
    const { ctx, page } = await open({ set: { ear: true } }); page.setDefaultTimeout(60000); await page.click('#goNight'); await page.waitForFunction(() => __danjam.EAR.st === 'on'); const g = await T(page, () => new Promise(ok => { const c = new BroadcastChannel('interp-mic'); c.onmessage = e => { if (e.data.gave) ok(e.data.gave); }; c.postMessage({ take: 'talk' }); })); eq(g, 'sleep'); eq(await T(page, () => [__danjam.EAR.mic, __danjam.EAR.st]), [null, 'load']); await ctx.close();
  });
  await browser.close();
  console.log(`\n${count - fails}/${count} 통과`); process.exit(fails ? 1 : 0);
})();
