// 실시간 자막 화면 시험(Playwright): node test/e2e-live.js — 음성 인식·화면 공유·Claude API 는 흉내(mocks-live.js)
// 여기서는 앱 안 인식기를 쓸 수 없는 브라우저로 꾸며(AudioWorklet 없음) 브라우저 인식기로 듣는 길을 본다. 앱 안 인식기는 e2e-own.js
//  · 준비 화면(듣는 곳·링크·번역 고르기), 소리 고르기(취소·소리 없음·성공), 문장마다 쌓이고 우리말이 붙음, 인식기가 저절로 끊겨도 이어짐
//  · 보기(둘 다·일본어만·우리말만·크기), 위로 올려 읽기, 줄 펴 보기, 영상 위에 띄우는 창, 멈추기 → 들은 말(저장·이름·복사·자막 파일·모으기·한 줄씩 공부·이어서 듣기·지우기), 듣다가 뒤로 가기
//  · Claude: 누르기 전에는 묻지 않음, ‘영어 통역’에 넣은 키로 켜기, 잘못 들은 말 고침·두 문장 나눔, 키 틀림 → 무료 번역, 요청 몰림·도중 끊김 → 다시, 쓴 값, 기록 옮기기에 키가 없음
//  · 말하는 중인 글의 초벌 번역(브라우저 번역·Claude), 이 컴퓨터 안에서 알아듣기(꾸러미 받기·안 되면 알림)
//  · 앱 안에서 트는 유튜브(이 탭의 소리·주소 읽기·끄면 까닭), 소리 막대와 안 들리는 까닭, 마이크에서 바꾸기, 멎은 인식기 다시 켜기, 알아듣기 시험, 엣지 안내, 휴대폰 크롬 159·160
//  · 무료 번역을 다 씀, 브라우저 번역 내려받기, 휴대폰(안드로이드 새 판·옛 판·아이폰), 마이크 막힘, 음성 인식 없는 브라우저, 오래 듣기, 320px·어두운 화면
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
const M = require('./mocks-live.js');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `나란히일본어_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'nihongo'), BASE = 'https://jwlee1209-pixel.github.io/apps/nihongo/';
let KURO;
try { KURO = path.join(path.dirname(require.resolve('kuromoji')), '..'); } catch (e) { console.log('kuromoji 가 없습니다: npm install --no-save kuromoji@0.1.2'); process.exit(1); }
let fails = 0, count = 0;
const want = n => !process.argv[2] || process.argv[2].split(',').includes(String(n));   // node test/e2e-live.js 5 → 5번 묶음만
const t = async (name, fn) => { count++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', String(e.message).slice(0, 700)); } };
const UA = v => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Mobile Safari/537.36`;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const KEY = 'sk-ant-api03-' + 'x'.repeat(40);

async function open(browser, { width = 1000, height = 800, url = FILE, ua, mobile = false, sr = true, cap = true, dict = false, init, scheme, brand = 'Google Chrome' } = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ko-KR', isMobile: mobile, hasTouch: mobile, colorScheme: scheme || 'light', acceptDownloads: true }, ua ? { userAgent: ua } : {}));
  const mm = { log: [], mode: 'ok' };
  await ctx.addInitScript(() => { try { delete self.Translator; } catch (e) { self.Translator = undefined; } });
  await ctx.addInitScript(b => Object.defineProperty(navigator, 'userAgentData', { value: { brands: [{ brand: b, version: '160' }] }, configurable: true }), brand);
  await ctx.addInitScript(() => { try { delete window.AudioWorkletNode; } catch (e) { /* 무시 */ } if (window.AudioWorkletNode) window.AudioWorkletNode = undefined; });
  await ctx.addInitScript(sr ? M.SR_JA : M.NO_SR);
  if (cap) await ctx.addInitScript(M.CAP_MOCK);
  await ctx.addInitScript(M.CLAUDE_JA);
  if (init) await ctx.addInitScript(init);
  await ctx.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/kuromoji@0\.1\.2\/.*/, r => {
    const rel = new URL(r.request().url()).pathname.replace('/npm/kuromoji@0.1.2/', '');
    r.fulfill({ status: 200, headers: { 'content-type': rel.endsWith('.js') ? 'application/javascript' : 'application/gzip', 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(KURO, rel)) });
  });
  await ctx.route(/^https:\/\/api\.mymemory\.translated\.net\/.*/, r => {
    const q = new URL(r.request().url()).searchParams.get('q'); mm.log.push(q);
    const send = (status, body) => r.fulfill({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (mm.mode === 'dry') send(429, { responseStatus: 429, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.' } });
    else if (mm.mode === 'down') r.abort(); else send(200, { responseStatus: 200, responseData: { translatedText: `번역(${q})` } });
  });
  if (url.startsWith('https:')) await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/nihongo\/.*/, r => {
    const f = new URL(r.request().url()).pathname.replace('/apps/nihongo/', '') || 'index.html', fp = path.join(WEB, f);
    if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, headers: { 'content-type': { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] }, body: fs.readFileSync(fp) });
  });
  const tube = [];   // 앱 안에서 튼 유튜브(흉내)
  await ctx.route(/^https:\/\/www\.youtube\.com\/embed\/.*/, r => { tube.push(r.request().url()); r.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: '<body style="margin:0;background:#234;color:#fff;font:700 28px sans-serif;display:grid;place-items:center;height:100vh">지어낸 뉴스 영상' }); });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url); await page.waitForSelector('#home');
  if (dict) { await page.evaluate(() => window.__nihongo.loadKuro()); await page.waitForFunction(() => window.__nihongo.KURO.st === 'ready', null, { timeout: 60000 }); }
  return { ctx, page, errors, mm, tube };
}
const say = (P, text, o) => P.evaluate(([x, y]) => window.__voice.say(x, y), [text, o || {}]);
const rows = P => P.$$eval('.ll', x => x.map(e => ({ ja: e.x.ja, ko: e.querySelector('.ll-ko').textContent, by: e.x.by })));
const settled = P => P.waitForFunction(() => { const N = window.__nihongo; return N.LV.text === '' && !N.KQ.busy && !N.KQ.wait.length && !N.KQ.timer && Date.now() > window.__voice.at + 700; }, null, { timeout: 30000, polling: 50 });
const bare = s => s.replace(/[、。？…\s]/g, '');
const fits = P => P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.lvboard, .sheet, .lvdock')].every(e => e.scrollWidth <= e.clientWidth + 1));
const noJunk = P => P.evaluate(() => !/null|undefined|NaN|\[object/.test(document.querySelector('#app').innerText));
const goLive = async P => { await P.click('#tLive'); await P.waitForSelector('#btnLive'); };
const begin = async P => { await P.click('#btnLive'); await P.waitForSelector('.lvrun'); await P.waitForFunction(() => window.__voice.ear); };
const stop = async P => { await P.click('#btnStop'); await P.waitForSelector('#livelog'); };
const NEWS = ['今日午前東京都内の住宅で火事がありました', '消防によりますと火は3時間後に消し止められました', 'この火事で2人がけがをしました', '警察は原因を詳しく調べています'];

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], env: Object.assign({}, process.env, { LC_ALL: 'C.UTF-8' }) });   // 한글 파일 이름을 보려면 UTF-8 이어야 한다

  // ── 1. 컴퓨터: 탭 소리로 듣기 ──
  if (want(1)) {
    const { ctx, page: P, errors, mm } = await open(browser, { dict: true });
    await goLive(P);
    await t('준비 화면: 컴퓨터 소리가 먼저, 순서 안내와 링크 여섯 곳(새 창·뒤를 못 봄), 이상한 글자 없음', async () => {
      assert.strictEqual(await P.$eval('.lvstart .seg button[aria-pressed="true"]', e => e.textContent), '컴퓨터 소리');
      assert(/탭 오디오도 공유/.test(await P.textContent('#lvHow')));
      const a = await P.$$eval('a.lrow', x => x.map(e => [e.target, e.rel, e.href.startsWith('https://')])); assert.strictEqual(a.length, 6); assert(a.every(x => x[0] === '_blank' && /noopener/.test(x[1]) && x[2]));
      assert(await noJunk(P)); assert(/지금: 무료 번역/.test(await P.textContent('#koNow')));
    });
    await P.evaluate(() => { window.__cap.mode = 'cancel'; }); await P.click('#btnLive'); await P.waitForSelector('#lvNote');
    await t('소리 고르기를 취소하면 준비 화면에 알린다', async () => { assert(/그만두었습니다/.test(await P.textContent('#lvNote'))); assert.strictEqual(await P.evaluate(() => window.__srLog.length), 0); });
    await P.evaluate(() => { window.__cap.mode = 'nosound'; }); await P.click('#btnLive'); await P.waitForFunction(() => /소리가 함께/.test((document.querySelector('#lvNote') || {}).textContent || ''));
    await t('소리 없이 고르면 까닭을 알리고, 받은 영상을 놓고, 마이크로 몰래 듣지 않는다', async () => { assert.deepStrictEqual(await P.evaluate(() => [window.__cap.tracks.map(x => x.readyState), window.__srLog.length, window.__nihongo.LV.on]), [['ended'], 0, false]); });
    await P.evaluate(() => { window.__cap.mode = 'ok'; }); await begin(P);
    await t('고른 탭의 소리 트랙을 일본어 연속 인식에 넣는다(초점은 이 화면에 둠)', async () => {
      const x = await P.evaluate(() => [window.__srLog[0], window.__cap.log[2], window.__cap.focus]);
      assert.strictEqual(x[0].track, 'audio:live'); assert.strictEqual(x[0].lang, 'ja-JP'); assert(x[0].cont && x[0].interim); assert(x[1].audio && x[1].systemAudio === 'include' && x[1].self === 'exclude' && x[1].ctl); assert(x[2].every(f => f === 'no-focus-change'));
    });
    await say(P, NEWS[0], { gap: 30 }); await P.waitForTimeout(330);
    await t('말하는 동안 아래 줄에 바로 보인다', async () => { const x = await P.$eval('#lvNow', e => [e.textContent, e.lang, e.classList.contains('idle')]); assert(x[0].startsWith('今日午前') && x[1] === 'ja' && !x[2], JSON.stringify(x)); });
    for (const s of NEWS.slice(1)) await say(P, s);
    await settled(P);
    await t('문장마다 한 줄씩 쌓이고 우리말이 붙는다', async () => { const r = await rows(P); assert.deepStrictEqual(r.map(x => x.ja), NEWS.map(s => s + '。')); assert(r.every(x => x.ko === `번역(${x.ja})` && x.by === 'mymemory'), JSON.stringify(r)); });
    await t('읽기 사전이 있으면 후리가나와 조사 색', async () => { const x = await P.$eval('.ll', e => [e.querySelectorAll('rt').length, [...e.querySelectorAll('.p')].map(p => p.textContent)]); assert(x[0] >= 4 && x[1].includes('で') && x[1].includes('が'), JSON.stringify(x)); });
    await t('무료 번역 서버에는 일본어 줄만 한 번씩 보낸다', () => assert.deepStrictEqual(mm.log, NEWS.map(s => s + '。')));
    await P.screenshot({ path: path.join(OUT, 'l01-run.png') });

    // 저절로 끊기는 인식기
    await P.evaluate(() => { window.__voice.limit = 900; window.__voice.drop(); });
    const more = ['続いて天気予報です', '明日は全国的に晴れるでしょう', '気温は平年より高くなりますので水分をしっかりとってください', '沖縄では午後から雨が降りやすくなります', '傘をお持ちください'];
    for (const s of more) await say(P, s, { gap: 25, pause: 300 });
    await settled(P);
    await t('인식기가 저절로 끊겨도 바로 이어 듣고, 들은 글자는 빠뜨리거나 되풀이하지 않는다', async () => {
      const x = await P.evaluate(() => [window.__srLog.length, window.__voice.lost.join(''), window.__srLive]), got = (await rows(P)).slice(4).map(r => bare(r.ja)).join('');
      assert(x[0] >= 4, '다시 켠 수 ' + x[0]); assert.strictEqual(x[2], 1); assert(x[1].length <= 4, '못 들은 글자 ' + x[1]); assert.strictEqual(got.length, bare(more.join('')).length - x[1].length, got);
      assert(await P.evaluate(() => window.__srLog.every(l => l.track === 'audio:live')));   // 다시 켤 때도 같은 소리
    });
    await P.evaluate(() => { window.__voice.limit = 0; window.__voice.drop(); }); await P.waitForFunction(() => window.__voice.ear);   // 끊기로 되어 있던 인식기를 새것으로

    // 영상 위에 띄우는 창
    const [W] = await Promise.all([ctx.waitForEvent('page'), P.click('#btnPip')]);
    await W.setViewportSize({ width: 860, height: 230 }); await W.waitForSelector('.k');
    await say(P, '昨日の試合は3対2で終わりました'); await say(P, '次の話題は', { pause: 0 }); await W.waitForFunction(() => /試合[\s\S]*次の話題は$/.test([...document.querySelectorAll('.k, .now')].map(e => e.textContent).join('\n')), null, { polling: 50 });   // 이 화면이 가려져 있을 수 있어 rAF 로 기다리지 않는다
    await t('영상 위에 띄운 창에도 마지막 문장과 우리말, 지금 하는 말이 보인다', async () => { const x = await W.evaluate(() => document.body.innerText); assert(/번역\(昨日の試合は3対2で終わりました。\)/.test(x) && /次の話題は/.test(x), x); assert.strictEqual(await P.textContent('#btnPip'), '자막 창 닫기'); });
    await W.screenshot({ path: path.join(OUT, 'l02-pip.png') });
    await P.click('#btnPip'); await P.waitForFunction(() => document.querySelector('#btnPip').textContent === '영상 위에 띄우기');
    await settled(P);

    // 보기
    await P.click('#btnView'); await P.click('.sheet .seg button[data-v="ja"]'); await P.click('.sheet .seg button[data-v="1.25"]'); await P.click('.sheet > .btn--primary');
    const n0 = mm.log.length; await say(P, 'これは日本語だけの文です'); await settled(P);
    await t('‘일본어만’이면 우리말을 감추고 번역 서버에 묻지 않는다, 글자 크기', async () => { assert.strictEqual(mm.log.length, n0); const x = await P.evaluate(() => { const e = [...document.querySelectorAll('.ll')].pop(); return [getComputedStyle(e.querySelector('.ll-ko')).display, getComputedStyle(e.querySelector('.ll-ja')).fontSize]; }); assert.deepStrictEqual(x, ['none', '25px']); });
    await P.click('#btnView'); await P.click('.sheet .seg button[data-v="ko"]'); await P.click('.sheet .seg button[data-v="1"]'); await P.click('.sheet > .btn--primary');
    await t('‘우리말만’: 옮긴 줄은 우리말만, 아직 없는 줄은 일본어를 보이고 옮기는 단추를 낸다', async () => {
      const x = await P.$$eval('.ll', a => a.map(e => [getComputedStyle(e.querySelector('.ll-ja')).display, !!e.x.ko])); assert(x.every(([d, ko]) => (ko ? d === 'none' : d === 'block')), JSON.stringify(x));
      assert.strictEqual(await P.textContent('#btnKoAgain'), '번역 없는 문장 1개 옮기기'); await P.click('#btnKoAgain'); await settled(P); assert((await rows(P)).every(r => r.ko)); assert(!(await P.$('#btnKoAgain')), '#btnKoAgain');
    });
    await P.click('#btnView'); await P.click('.sheet .seg button[data-v="both"]'); await P.click('.sheet > .btn--primary');

    // 위로 올려 읽기·줄 펴기
    await P.waitForTimeout(900); await P.hover('#lvBoard'); await P.mouse.wheel(0, -4000); await P.waitForTimeout(150);
    const top0 = await P.$eval('#lvBoard', e => e.scrollTop);
    await say(P, '新しい駅が開業しました'); await settled(P); await P.waitForTimeout(300);
    await t('위로 올려 읽는 동안에는 화면을 옮기지 않고 ‘새 문장 보기’를 낸다', async () => { assert.strictEqual(await P.$eval('#lvBoard', e => e.scrollTop), top0); assert(await P.isVisible('#lvDown')); });
    await P.click('#lvDown'); await P.waitForTimeout(900);
    await t('누르면 맨 아래로 가고 다시 따라간다', async () => { const x = await P.$eval('#lvBoard', e => e.scrollHeight - e.clientHeight - e.scrollTop); assert(x < 3, '남은 ' + x); assert(!(await P.isVisible('#lvDown'))); });
    await P.click('.ll:last-child .ll-b');
    await t('줄을 누르면 나란히 덩이가 펴진다. 듣는 중에는 소리 단추가 없다(마이크로 되돌아 들어가지 않게)', async () => { const x = await P.$eval('.ll:last-child', e => [e.querySelectorAll('.ll-more .nr-c').length, !!e.querySelector('.ll-more .say'), !!e.querySelector('.ll-more .star'), e.querySelector('.ll-b').getAttribute('aria-expanded')]); assert(x[0] >= 2 && !x[1] && x[2] && x[3] === 'true', JSON.stringify(x)); });

    // 뒤로 가기
    await P.goBack(); await P.waitForSelector('.sheet');
    await t('듣다가 뒤로 가면 묻는다. 계속 듣기를 고르면 이어진다', async () => { assert(/마칠까요/.test(await P.textContent('.sheet'))); await P.click('.sheet .btn:not(.btn--primary)'); assert(await P.evaluate(() => window.__nihongo.LV.on)); await say(P, '話はまだ続きます'); await settled(P); assert.strictEqual((await rows(P)).pop().ja, '話はまだ続きます。'); });

    // 멈추기 → 들은 말
    const all = await rows(P); await stop(P);
    await t('멈추면 하던 말까지 받아 ‘들은 말’로 보여 주고, 소리 받기와 인식기를 끈다', async () => { assert.deepStrictEqual((await rows(P)).map(r => [r.ja, r.ko]), all.map(r => [r.ja, r.ko])); assert.deepStrictEqual(await P.evaluate(() => [window.__srLive, window.__cap.tracks.map(x => x.readyState), window.__nihongo.LV.on]), [0, ['ended', 'ended'], false]); assert(new RegExp(`^${all.length}문장 · .* · 컴퓨터 소리$`).test(await P.textContent('#logName + .hint'))); });
    await t('이 브라우저에 저장된다(문장·우리말·옮긴 곳)', async () => { const x = await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live'))); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].l.length, all.length); assert.deepStrictEqual(x[0].l[0].slice(2), [NEWS[0] + '。', `번역(${NEWS[0]}。)`, 'mymemory']); assert(x[0].l.every((a, i, L) => a[1] > a[0] && (!i || a[0] >= L[i - 1][0])), '시각 차례'); });
    await P.click('.ll-b >> nth=0'); await P.click('.ll-more .star');
    await t('☆ 모으기: ‘문장’ 화면에 들은 말의 이름과 우리말까지', async () => { const x = await P.evaluate(() => window.__nihongo.store.saved[0]); assert.strictEqual(x.ja, NEWS[0] + '。'); assert(/에 들은 말$/.test(x.from) && x.ko.startsWith('번역(') && x.ch.length > 3); assert(await P.$('.ll-more .say')); });
    await P.click('#btnName'); await P.fill('#logNameIn', '저녁 뉴스'); await P.click('#logNameOk');
    await t('이름 바꾸기', async () => { assert.strictEqual(await P.textContent('#logName'), '저녁 뉴스'); assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live'))[0].name), '저녁 뉴스'); });
    const [dl] = await Promise.all([P.waitForEvent('download'), P.click('#btnSrt')]);
    await t('자막 파일(.srt)', async () => { assert.strictEqual(dl.suggestedFilename(), '저녁 뉴스.srt'); const s = fs.readFileSync(await dl.path(), 'utf8'); assert(/^\ufeff1\n00:00:0\d,\d{3} --> 00:00:\d\d,\d{3}\n今日午前/.test(s), s.slice(0, 80)); });
    await t('글 복사', async () => { await P.evaluate(() => { navigator.clipboard.writeText = x => { window.__copied = x; return Promise.resolve(); }; }); await P.click('#btnCopy'); assert(/^저녁 뉴스\n\n\[0:0\d\] 今日午前.*\n번역\(/.test(await P.evaluate(() => window.__copied))); });
    await P.screenshot({ path: path.join(OUT, 'l03-log.png'), fullPage: true });

    // 이어서 듣기
    await P.click('#btnMoreLive'); await P.waitForSelector('.lvrun'); await P.waitForFunction(() => window.__voice.ear);
    await say(P, '以上でニュースを終わります'); await settled(P); await stop(P);
    await t('이어서 듣기: 같은 묶음 뒤에 붙고 시각도 이어진다', async () => { const x = await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live'))); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].l.length, all.length + 1); const L = x[0].l; assert(L[L.length - 1][0] >= L[L.length - 2][0]); assert.strictEqual(L[L.length - 1][2], '以上でニュースを終わります。'); assert.strictEqual(x[0].name, '저녁 뉴스'); });

    // 한 줄씩 공부
    await P.click('#btnStudy'); await P.waitForSelector('#subs');
    await t('한 줄씩 공부: 자막 화면으로 넘어가고 우리말이 붙어 있다(영상 열기 단추는 없음)', async () => { assert.strictEqual(await P.textContent('.top h1'), '들은 말 공부'); assert(!(await P.$('#btnMedia')), '#btnMedia'); await P.click('.seg-row >> nth=0'); await P.waitForSelector('#subseg'); const x = await P.$$eval('.srow', a => a.map(e => e.querySelector('.sko').textContent)); assert(x.length > 5 && x.every(k => k.startsWith('번역(')), JSON.stringify(x.slice(0, 3))); assert(/들은 말을 목소리로/.test(await P.textContent('.novideo'))); await P.click('#btnSubStudy'); await P.waitForSelector('#session .choice'); assert.strictEqual(await P.textContent('.kicker .tag'), '들은 말'); });
    // 지우기
    await P.evaluate(() => window.__nihongo.go('live')); await P.click('#lvPast .lrow'); await P.waitForSelector('#livelog'); await P.click('#btnDrop'); await P.click('.sheet .btn--primary'); await P.waitForSelector('#live');
    await t('지우기: 묻고 지운다', async () => { assert.strictEqual(await P.evaluate(() => localStorage.getItem('nihongo.live')), '[]'); assert(!(await P.$('#lvPast')), '#lvPast'); });
    // 듣다가 나가기
    await begin(P); await say(P, '途中で終わります'); await settled(P); await P.click('.lvrun .top .iconbtn'); await P.click('.sheet .btn--primary'); await P.waitForSelector('#home');
    await t('듣다가 나가도 들은 말은 남는다', async () => { assert.deepStrictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).map(x => x.l.map(a => a[2]))), [['途中で終わります。']]); });
    // 공유가 끝남
    await goLive(P); await begin(P); await say(P, '共有を止めます'); await settled(P); await P.evaluate(() => window.__cap.tracks.forEach(x => x.stop())); await P.waitForSelector('#livelog');
    await t('브라우저에서 공유를 끄면 듣기를 마치고 알린다', async () => assert(/공유가 끝나/.test(await P.textContent('.toast'))));
    await t('화면 오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  // ── 2. Claude 번역(웹 판, ‘영어 통역’에 넣은 키) ──
  if (want(2)) {
    const { ctx, page: P, errors, mm } = await open(browser, { url: BASE, init: `if (!localStorage.getItem('t')) { localStorage.setItem('t', '1'); localStorage.setItem('talk.key', JSON.stringify({ key: '${KEY}', err: '' })); }` });
    await goLive(P); await P.click('#claudeBox summary');
    await t('키가 있어도 누르기 전에는 Claude 에 묻지 않는다. 값이 든다고 알린다', async () => { assert(await P.isVisible('#aiOther')); assert(/쓴 만큼 돈이 듭니다/.test(await P.textContent('#claudeBox'))); assert.deepStrictEqual(await P.evaluate(() => [window.__api.log.length, localStorage.getItem('nihongo.ai')]), [0, null]); });
    await P.fill('#aiKey', 'AIzaSyFake'); await P.click('#aiCheck');
    await t('다른 회사 키를 넣으면 보내지 않고 알려 준다', async () => { assert(/구글 키입니다/.test(await P.textContent('#aiMsg'))); assert.strictEqual(await P.evaluate(() => window.__api.log.length), 0); });
    await P.click('#aiOther'); await P.waitForFunction(() => /Claude 번역\(내 키\)/.test(document.querySelector('#koNow').textContent));
    await t('단추 하나로 확인하고 켠다. 키는 이 앱 칸에 따로 둔다', async () => { const x = await P.evaluate(() => [window.__api.log.length, window.__api.log[0].headers['x-api-key'], JSON.parse(localStorage.getItem('nihongo.ai')), JSON.parse(localStorage.getItem('talk.key')).key]); assert.strictEqual(x[0], 1); assert.strictEqual(x[1], KEY); assert(x[2].on && x[2].key === KEY); assert.strictEqual(x[3], KEY); });
    await P.fill('#lvTopic', '記者会見 스포츠'); await P.press('#lvTopic', 'Tab');
    await P.screenshot({ path: path.join(OUT, 'l04-claude.png'), fullPage: true });
    await begin(P);
    await say(P, '気者会見が開かれました'); await say(P, 'こちらが会場です'); await settled(P);
    await t('잘못 들은 말을 고친 일본어와 우리말', async () => { const r = await rows(P); assert.deepStrictEqual(r.map(x => [x.ja, x.ko, x.by]), [['記者会見が開かれました。', '뜻(記者会見が開かれました)입니다.', 'claude'], ['こちらが会場です。', '뜻(こちらが会場です)입니다.', 'claude']]); assert.strictEqual(mm.log.length, 0); });
    await t('묻는 글: 모델·주제·앞말, 생각하기 끔', async () => { const b = await P.evaluate(() => window.__api.log.slice(1).map(x => x.body)); assert(b.every(x => x.model === 'claude-haiku-5-5' && x.stream && x.thinking.type === 'disabled')); assert(/記者会見 스포츠/.test(b[0].messages[0].content)); assert(/JUST BEFORE[\s\S]*記者会見が開かれました。 → 뜻/.test(b[b.length - 1].messages[0].content), b[b.length - 1].messages[0].content); });
    await P.evaluate(() => { window.__api.first = 1500; }); for (const s of ['一つ目の話題です', '二つ目の話題です', '三つ目の話題です', '四つ目の話題です', '五つ目の話題です']) await say(P, s, { gap: 8, pause: 340 });
    const k0 = await P.evaluate(() => window.__api.log.length); await settled(P); await P.evaluate(() => { window.__api.first = 15; });
    await t('답이 늦으면 묶어서 묻고, 줄마다 제 번역이 붙는다', async () => { const r = (await rows(P)).slice(2); assert.strictEqual(r.length, 5); assert(r.every(x => x.ko === `뜻(${bare(x.ja)})입니다.`), JSON.stringify(r)); const n = await P.evaluate(() => window.__api.log.length); assert(n - k0 <= 4, '물은 수 ' + (n - k0)); });
    await say(P, '新しい研究の結果が今日', { gap: 110, pause: 0 }); await P.waitForFunction(() => /^초벌\(新しい/.test(document.querySelector('#lvNowKo').textContent), null, { polling: 30 });
    await say(P, '発表されました', { gap: 60 }); await settled(P);
    await t('Claude 로도 말하는 중인 글의 초벌을 보이고(짧게 묻는다), 끊긴 뒤 제 번역으로 바꾼다', async () => { const x = await P.evaluate(() => { const d = window.__api.log.map(l => l.body).filter(b => /TEXT: /.test(b.messages[0].content)); return [d.length, d.length && d[0].system.length, d.length && d[0].max_tokens]; }); assert(x[0] >= 1 && x[1] < 700 && x[2] <= 400, JSON.stringify(x)); const r = (await rows(P)).pop(); assert.deepStrictEqual([r.ja, r.ko], ['新しい研究の結果が今日発表されました。', '뜻(新しい研究の結果が今日発表されました)입니다.']); });
    // 한 토막에 두 문장
    await P.evaluate(() => { window.__api.reply = b => '{"n":1,"ja":"以上が結論で、","ko":"이상이 결론이고,"}\n{"n":1,"ja":"質問を受けます。","ko":"질문을 받겠습니다."}'; }); await say(P, '以上が結論で質問を受けます'); await settled(P); await P.evaluate(() => { window.__api.reply = null; });
    await t('Claude 가 두 문장으로 나누면 두 줄로', async () => { const r = (await rows(P)).slice(-2); assert.deepStrictEqual(r.map(x => [x.ja, x.ko]), [['以上が結論で、', '이상이 결론이고,'], ['質問を受けます。', '질문을 받겠습니다.']]); });
    // 도중에 끊김·몰림
    await P.evaluate(() => { window.__api.cut = 4; }); await say(P, '電波が途切れました'); await settled(P);
    await t('답이 도중에 끊기면 다시 물어 온전한 번역으로', async () => { const r = (await rows(P)).pop(); assert.strictEqual(r.ko, '뜻(電波が途切れました)입니다.'); });
    await P.evaluate(() => { const two = '{"n":1,"ja":"雨がやんで、","ko":"비가 그치고,"}\n{"n":1,"ja":"空が明るくなりました。","ko":"하늘이 밝아졌습니다."}'; window.__api.reply = () => two; window.__api.cut = 2 + Math.ceil(two.indexOf('\n') / window.__api.size) + 1; }); await say(P, '雨がやんで空が明るくなりました'); await settled(P); await P.evaluate(() => { window.__api.reply = null; });
    await t('두 문장 가운데 첫 문장만 오고 끊겨도 둘 다 옮긴다', async () => { const r = (await rows(P)).slice(-2); assert.deepStrictEqual(r.map(x => [x.ja, x.ko]), [['雨がやんで、', '비가 그치고,'], ['空が明るくなりました。', '하늘이 밝아졌습니다.']]); assert(!(await P.$('#btnKoAgain')), '#btnKoAgain'); });
    await P.evaluate(() => { window.__api.fail = [{ status: 429, type: 'rate_limit_error', headers: { 'retry-after': '1' } }, { status: 529, type: 'overloaded_error' }]; }); await say(P, '混み合っています'); await settled(P);
    await t('요청이 몰리면(429·529) 쉬었다가 스스로 다시', async () => assert.strictEqual((await rows(P)).pop().ko, '뜻(混み合っています)입니다.'));
    const use = await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem('nihongo.ai')).use)[0]);
    await t('쓴 양을 달마다 센다', () => assert(use.n >= 8 && use.i >= 8 * 800 && use.o >= 8 * 120, JSON.stringify(use)));
    // 키가 막힘 → 무료 번역
    await P.evaluate(() => { window.__api.fail = { status: 401, type: 'authentication_error' }; }); await say(P, '鍵が変わりました'); await settled(P);
    await t('키가 막히면 알리고 무료 번역으로 잇는다(그 뒤로는 묻지 않음)', async () => { const r = (await rows(P)).pop(); assert.deepStrictEqual([r.ko, r.by], ['번역(鍵が変わりました。)', 'mymemory']); assert(/키가 올바르지/.test(await P.textContent('.toast'))); const n = await P.evaluate(() => window.__api.log.length); await say(P, '次へ進みます'); await settled(P); assert.strictEqual(await P.evaluate(() => window.__api.log.length), n); });
    await stop(P); await P.goBack(); await P.waitForSelector('#home');
    await P.click('#btnSettings'); await P.click('#btnExport');
    await t('기록 옮기기에 키가 들어가지 않는다', async () => { const x = await P.$eval('textarea.io', e => e.value); assert(!/sk-ant/.test(x) && x.length > 50); });
    await t('화면 오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  // ── 3. 무료 번역을 다 씀 → 일본어는 계속, 나중에 Claude 로 옮기기 ──
  if (want(3)) {
    const { ctx, page: P, errors, mm } = await open(browser, { init: `localStorage.setItem('nihongo.ai', JSON.stringify({ key: '${KEY}', on: false, err: '', use: {} }))` });
    mm.mode = 'dry'; await goLive(P); await begin(P); for (const s of NEWS) await say(P, s); await settled(P);
    await t('무료 번역을 다 쓰면 한 번만 묻고, 일본어 자막은 계속 나오고, 까닭을 알린다', async () => { const r = await rows(P); assert.deepStrictEqual(r.map(x => x.ja), NEWS.map(s => s + '。')); assert(r.every(x => !x.ko)); assert(mm.log.length <= 2, String(mm.log.length)); assert(/무료 번역을 다 썼습니다/.test(await P.textContent('#lvFoot'))); assert.strictEqual(await P.evaluate(() => window.__api.log.length), 0); });
    await stop(P); await P.click('#btnKoSet'); await P.waitForSelector('.sheet #koCard'); await P.click('.sheet #claudeBox summary'); await P.click('.sheet #claudeBox .switch input'); await P.click('.sheet > .btn--primary');
    await P.click('#btnKoAgain'); await P.waitForFunction(() => [...document.querySelectorAll('.ll')].every(e => e.x.by));
    await t('멈춘 뒤 Claude 를 켜면 남은 문장을 묶어 옮긴다', async () => { assert((await rows(P)).every(x => x.by === 'claude')); assert.strictEqual(await P.evaluate(() => window.__api.log.length), 1); assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live'))[0].l.length), 4); });
    await t('화면 오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }
  // 인터넷이 잠깐 끊겨도 스스로 다시
  if (want(3)) {
    const { ctx, page: P, mm } = await open(browser); mm.mode = 'down'; await goLive(P); await begin(P); await say(P, NEWS[0]); await P.waitForFunction(() => window.__nihongo.KQ.timer); mm.mode = 'ok'; await settled(P);
    await t('무료 번역 서버에 잠깐 닿지 않아도 스스로 다시', async () => assert.strictEqual((await rows(P))[0].ko, `번역(${NEWS[0]}。)`));
    await ctx.close();
  }

  // ── 4. 브라우저 번역 ──
  if (want(4)) {
    const { ctx, page: P, mm } = await open(browser, { init: `window.__tr = { made: 0 }; self.Translator = { availability: async () => 'downloadable', create: async o => { window.__tr.made++; o.monitor && o.monitor({ addEventListener: (k, f) => { f({ loaded: 0.5 }); } }); await new Promise(r => setTimeout(r, 120)); return { translate: async x => { await new Promise(r => setTimeout(r, window.__tr.ms || 0)); return '기기(' + x + ')'; } }; } };` });
    await goLive(P); await P.waitForSelector('#btnTr');
    await t('브라우저 번역 자료는 누르기 전에는 내려받지 않는다', async () => assert.strictEqual(await P.evaluate(() => window.__tr.made), 0));
    await P.click('#btnTr'); await P.waitForFunction(() => /브라우저 번역/.test(document.querySelector('#koNow').textContent)); await begin(P); await say(P, NEWS[0]); await settled(P);
    await t('내려받은 뒤에는 기기 안에서 옮기고 번역 서버를 쓰지 않는다', async () => { assert.deepStrictEqual((await rows(P)).map(r => [r.ko, r.by]), [[`기기(${NEWS[0]}。)`, 'browser']]); assert.strictEqual(mm.log.length, 0); });
    await say(P, '政府は新しい制度を来年から', { gap: 90, pause: 0 }); await P.waitForFunction(() => /^기기\(政府は/.test(document.querySelector('#lvNowKo').textContent), null, { polling: 30 });
    await t('말하는 동안에도 초벌 우리말이 아래 줄에 흐리게 나온다', async () => { const x = await P.evaluate(() => [document.querySelector('#lvNow').textContent, document.querySelector('#lvNowKo').textContent]); assert(x[0].startsWith('政府は新し') && bare(x[0]).startsWith(x[1].slice(3, 9)), JSON.stringify(x)); });
    await P.evaluate(() => { window.__tr.ms = 900; }); await say(P, '始める方針です', { gap: 60 }); await P.waitForFunction(() => document.querySelectorAll('.ll').length > 1 && document.querySelector('.ll:last-child').classList.contains('hint'), null, { polling: 30 });
    await t('줄이 끊기면 제 번역이 올 때까지 초벌이 그 줄에 남아 있다가 바뀐다', async () => { const h0 = await P.$eval('.ll:last-child .ll-ko', e => e.textContent); assert(/^기기\(政府は新しい制度/.test(h0), h0); assert.strictEqual(await P.textContent('#lvNowKo'), ''); await settled(P); const r = (await rows(P)).pop(); assert.deepStrictEqual([r.ja, r.ko], ['政府は新しい制度を来年から始める方針です。', '기기(政府は新しい制度を来年から始める方針です。)']); assert(!(await P.$('.ll.hint'))); });
    await stop(P); await t('초벌은 저장하지 않는다', async () => assert(!/hint/.test(await P.evaluate(() => localStorage.getItem('nihongo.live')))));
    await ctx.close();
    // 듣기 시작을 누르면 번역 자료도 함께 받는다
    const q = await open(browser, { init: `window.__tr = { made: 0 }; self.Translator = { availability: async () => 'downloadable', create: () => { window.__tr.made++; return new Promise(() => {}); } };` });
    await goLive(q.page); await q.page.waitForSelector('#btnTr'); await begin(q.page); await say(q.page, NEWS[0]); await settled(q.page);
    await t('컴퓨터에서는 듣기 시작과 함께 번역 자료를 받고, 받는 동안(끝내 안 와도) 무료 번역으로 옮긴다', async () => { assert.strictEqual(await q.page.evaluate(() => window.__tr.made), 1); assert.strictEqual((await rows(q.page))[0].by, 'mymemory'); });
    await q.ctx.close();
  }

  // ── 5. 휴대폰 ──
  if (want(5)) for (const [name, ua, cont] of [['안드로이드 크롬 160', UA(160), true], ['안드로이드 크롬 150(한마디씩)', UA(150), false], ['아이폰 사파리', IPHONE, false]]) {
    const { ctx, page: P, errors } = await open(browser, { width: 390, height: 844, ua, mobile: true });
    await goLive(P);
    await t(`${name}: 마이크만 내놓고, 컴퓨터에서 여는 법을 알린다`, async () => { assert(!(await P.$('.lvstart .seg')), '.lvstart .seg'); assert(/컴퓨터 크롬에서 이 앱을 열면/.test(await P.textContent('.lvstart'))); assert.strictEqual((await P.$$('#lvTest')).length, /안드로이드/.test(name) ? 1 : 0); assert(await fits(P)); });
    await begin(P); for (const s of NEWS) await say(P, s, { gap: 16, pause: 700 }); await settled(P);
    await t(`${name}: 문장마다 쌓이고 빠진 글자가 없다`, async () => { const x = await P.evaluate(() => [window.__srLog[0].cont, window.__srLog[0].track, window.__voice.lost.join(''), window.__srLog.length]); assert.strictEqual(x[0], cont); assert.strictEqual(x[1], ''); assert.strictEqual(x[2], ''); assert.deepStrictEqual((await rows(P)).map(r => r.ja), NEWS.map(s => s + '。')); assert(!(await P.$('#btnPip')), '#btnPip'); assert(await fits(P)); });
    if (cont) {
      await P.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.__voice.drop('aborted'); }); await P.waitForTimeout(400);
      const off = await P.evaluate(() => window.__srLive); await P.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await P.waitForFunction(() => window.__voice.ear); await say(P, '戻ってきました'); await settled(P);
      await t(`${name}: 다른 앱을 보고 돌아오면 이어 듣는다`, async () => { assert.strictEqual(off, 0); assert.strictEqual((await rows(P)).pop().ja, '戻ってきました。'); });
      await P.screenshot({ path: path.join(OUT, 'l05-phone.png') });
    }
    await stop(P);
    await t(`${name}: 들은 말 화면이 폭에 맞고 오류가 없다`, async () => { assert(await fits(P)); assert(await noJunk(P)); assert.deepStrictEqual(errors, []); });
    await ctx.close();
  }

  // ── 6. 막힌 때 ──
  if (want(6)) {
    const { ctx, page: P } = await open(browser); await goLive(P); await P.click('.lvstart .seg button[data-v="mic"]'); await P.evaluate(() => { window.__mic.mode = 'deny'; }); await P.click('#btnLive'); await P.waitForSelector('#lvNote');
    await t('마이크를 막아 두었으면 푸는 법을 알리고 빈 기록은 남기지 않는다', async () => { assert(/‘허용’으로/.test(await P.textContent('#lvNote'))); assert.strictEqual(await P.evaluate(() => (JSON.parse(localStorage.getItem('nihongo.live') || '[]')).length), 0); });
    await P.evaluate(() => { window.__mic.mode = 'ok'; window.__voice.err = ['network', 'network']; }); await begin(P); await say(P, NEWS[1]); await settled(P);
    await t('인식 서버에 잠깐 닿지 않아도 다시 켜서 듣는다', async () => { assert.strictEqual((await rows(P))[0].ja, NEWS[1] + '。'); });
    await t('컴퓨터의 마이크는 메아리·잡음 없애기를 끈 소리를 넣고(제 스피커의 뉴스를 지우지 않게), 다시 켜도 같은 소리를 쓴다', async () => { const x = await P.evaluate(() => [window.__mic.log[1], window.__mic.tracks.length, window.__srLog.map(l => l.track), window.__cap.log.length]); assert.deepStrictEqual(x[0], { echoCancellation: false, noiseSuppression: false, autoGainControl: true }); assert.strictEqual(x[1], 1); assert(x[2].length >= 3 && x[2].every(k => k === 'audio:live')); assert.strictEqual(x[3], 0); });
    await P.evaluate(() => { window.__nihongo.HEAR.quiet = 500; }); await P.waitForSelector('#livelog');
    await t('오래 조용하면 저절로 마친다', async () => assert(/말소리가 없어/.test(await P.textContent('.toast'))));
    await ctx.close();
    const PACKED = ok => `(() => { const S = window.SpeechRecognition; window.__pack = { st: 'downloadable', got: 0 }; S.available = async o => (window.__pack.q = o, window.__pack.st); S.install = async () => { window.__pack.got++; await new Promise(r => setTimeout(r, 150)); window.__pack.st = 'available'; return true; }; Object.defineProperty(S.prototype, 'processLocally', { value: false, writable: true }); Object.defineProperty(navigator, 'userAgentData', { value: { brands: [{ brand: 'Google Chrome', version: '160' }] }, configurable: true }); ${ok ? '' : "const st = S.prototype.start; S.prototype.start = function (x) { if (this.processLocally) { window.__srLog.push({ local: true }); setTimeout(() => { this.onerror({ error: 'language-not-supported' }); this.onend(); }, 20); } else st.call(this, x); };"} })();`;
    const p1 = await open(browser, { init: PACKED(true) }), Q = p1.page; await goLive(Q); await Q.waitForSelector('#lvLocal input');
    await t('이 컴퓨터 안에서 알아듣기: 처음에는 꺼져 있고, 켤 때만 일본어 꾸러미를 받는다', async () => { assert.deepStrictEqual(await Q.evaluate(() => [window.__pack.q, window.__pack.got, document.querySelector('#lvLocal input').checked]), [{ langs: ['ja-JP'], processLocally: true }, 0, false]); await Q.click('#lvLocal input'); await Q.waitForFunction(() => window.__nihongo.PACK.st === 'ok'); assert.strictEqual(await Q.evaluate(() => window.__pack.got), 1); });
    await begin(Q); await say(Q, NEWS[0]); await settled(Q);
    await t('켜면 이 컴퓨터 안에서 알아듣는다', async () => { assert(await Q.evaluate(() => window.__srLog.every(x => x.local))); assert.strictEqual((await rows(Q))[0].ja, NEWS[0] + '。'); });
    await p1.ctx.close();
    const HANG = PACKED(true).replace("await new Promise(r => setTimeout(r, 150)); window.__pack.st = 'available'; return true;", 'await new Promise(() => {});'); assert(HANG !== PACKED(true));
    const p5 = await open(browser, { init: HANG }), H = p5.page, here = () => H.evaluate(() => { const i = document.querySelector('#lvLocal input'); return [i.checked, document.activeElement === i, document.querySelector('#lvLocal').textContent]; }); await goLive(H); await H.waitForSelector('#lvLocal input');
    await t('꾸러미 내려받기가 멎어도 빠져나온다: 켜 둔 동안은 듣지 않고 알리고, 끄면 글이 바뀌고 서버로 듣는다', async () => {
      await H.focus('#lvLocal input'); await H.keyboard.press('Space'); await H.waitForFunction(() => window.__nihongo.PACK.st === 'load');
      let [on, at, text] = await here(); assert(on && at, '켜짐·자리'); assert(/다 받으면 켜집니다/.test(text), text);
      await H.click('#btnLive'); await H.waitForFunction(() => /받는 중입니다/.test((document.querySelector('.toast') || {}).textContent || '')); assert.strictEqual(await H.evaluate(() => window.__srLog.length), 0);
      await H.focus('#lvLocal input'); await H.keyboard.press('Space');
      [on, at, text] = await here(); assert(!on && at, '꺼짐·자리'); assert(/지금은 꺼 두어서 서버로/.test(text) && !/켜집니다/.test(text), text);
      await begin(H); assert.strictEqual(await H.evaluate(() => window.__srLog[0].local), false); assert.deepStrictEqual(p5.errors, []);
    });
    await p5.ctx.close();
    const p2 = await open(browser, { init: PACKED(false) }); await goLive(p2.page); await p2.page.click('#lvLocal input'); await p2.page.waitForFunction(() => window.__nihongo.PACK.st === 'ok'); await p2.page.click('#btnLive'); await p2.page.waitForSelector('#lvNote');
    await t('이 컴퓨터 안에서 안 되면 서버로 몰래 보내지 않고 알린다', async () => { assert(/이 컴퓨터 안에서는 알아듣지 못했습니다/.test(await p2.page.textContent('#lvNote'))); assert(await p2.page.evaluate(() => window.__srLog.every(x => x.local))); });
    await p2.ctx.close();
    const p3 = await open(browser, { init: `localStorage.setItem('nihongo.v1', JSON.stringify({ settings: { lvLocal: true } }))` }); await goLive(p3.page); await p3.page.click('#btnLive'); await p3.page.waitForSelector('#lvNote');
    await t('켜 두었는데 이 브라우저에 그 기능이 없으면 듣지 않고 알린다. 끄면 서버로 듣는다', async () => { const R = p3.page; assert.strictEqual(await R.evaluate(() => window.__srLog.length), 0); assert(/이 브라우저에서는 쓸 수 없습니다/.test(await R.textContent('#lvLocal'))); await R.click('#lvLocal input'); await begin(R); assert.strictEqual(await R.evaluate(() => window.__srLog[0].local), false); });
    await p3.ctx.close();
    const n = await open(browser, { sr: false }); await goLive(n.page);
    await t('음성 인식이 없는 브라우저: 단추를 막고 어디서 열지 알린다', async () => { assert(await n.page.isDisabled('#btnLive')); assert(/크롬으로/.test(await n.page.textContent('#lvNoSr'))); });
    await n.ctx.close();
  }

  // ── 7. 오래 듣기·좁은 화면·어두운 화면 ──
  if (want(7)) {
    const many = Array.from({ length: 420 }, (_, i) => [i * 5, i * 5 + 4, `${i + 1}番目の文です。`, `${i + 1}번째 문장입니다.`, 'claude']);
    const { ctx, page: P, errors } = await open(browser, { width: 320, height: 640, ua: UA(160), mobile: true, scheme: 'dark', init: `if (!localStorage.getItem('nihongo.live')) localStorage.setItem('nihongo.live', ${JSON.stringify(JSON.stringify([{ id: 'tlong', t: Date.now() - 86400000, sec: 2100, src: 'mic', name: '긴 발표', l: many }]))})` });
    await goLive(P); await t('320px·어두운 화면: 준비 화면이 폭에 맞는다', async () => { assert(await fits(P)); assert(/420문장 · 35분 · 마이크/.test(await P.textContent('#lvPast'))); });
    await P.screenshot({ path: path.join(OUT, 'l06-320.png'), fullPage: true });
    await P.click('#lvPast .lrow'); await P.waitForSelector('#livelog');
    await t('긴 기록은 나눠서 보인다', async () => { assert.strictEqual((await P.$$('.ll')).length, 60); assert.strictEqual(await P.textContent('#btnMoreLines'), '아래 문장 더 보기 (360)'); await P.click('#btnMoreLines'); assert.strictEqual((await P.$$('.ll')).length, 160); assert(await fits(P)); });
    await P.click('#btnMoreLive'); await P.waitForSelector('.lvrun');
    await P.evaluate(() => { const N = window.__nihongo, T = N.LV.T; for (let i = 0; i < 260; i++) T.lines.push({ id: 'z' + i, s: 2100 + i, e: 2101 + i, ja: `追加${i}です。`, ko: '추가', by: 'claude', st: '' }); }); await P.waitForFunction(() => window.__voice.ear); await say(P, '最後の文です'); await settled(P);
    await t('오래 들어도 화면에는 뒤의 줄만 두고(자료는 모두 남음) 맨 아래를 보인다', async () => { const x = await P.evaluate(() => [document.querySelectorAll('.ll').length, window.__nihongo.LV.T.lines.length, [...document.querySelectorAll('.ll')].pop().x.ja]); assert(x[0] <= 201 && x[0] >= 150, String(x[0])); assert.strictEqual(x[1], 420 + 260 + 1); assert.strictEqual(x[2], '最後の文です。'); assert(await fits(P)); await P.waitForTimeout(900); assert(await P.$eval('#lvBoard', e => e.scrollHeight - e.clientHeight - e.scrollTop < 3)); });
    await P.screenshot({ path: path.join(OUT, 'l07-320-run.png') });
    await stop(P); await t('화면 오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }
  // ── 8. 앱 안에서 트는 유튜브·안 들릴 때 ──
  if (want(8)) {
    const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0';
    const { ctx, page: P, errors, tube } = await open(browser, { url: BASE }); await goLive(P);
    await t('웹 주소 판: 유튜브가 먼저이고 24시간 뉴스 두 곳과 주소 칸이 있다. 아래 링크에서는 바로 틀 수 있는 것을 뺀다', async () => {
      assert.deepStrictEqual(await P.$$eval('.lvstart .seg button', x => x.map(b => [b.textContent, b.getAttribute('aria-pressed')])), [['유튜브', 'true'], ['컴퓨터 소리', 'false'], ['마이크', 'false']]);
      assert.deepStrictEqual(await P.$$eval('.lvpick', x => x.map(e => [e.querySelector('b').textContent, e.querySelector('input').checked])), [['テレ朝NEWS24', true], ['日テレNEWS', false], ['다른 유튜브 영상', false]]);
      assert(/탭 오디오도 허용/.test(await P.textContent('#lvHow'))); assert.strictEqual((await P.$$('a.lrow')).length, 5); assert(!(await P.$('#lvOther')), '#lvOther'); assert(await noJunk(P)); assert(await fits(P));
    });
    await P.screenshot({ path: path.join(OUT, 'l08-tube.png') });
    await P.evaluate(() => { window.__cap.mode = 'cancel'; }); await P.click('#btnLive'); await P.waitForSelector('#lvNote'); await t('‘허용’을 누르지 않으면 틀지 않고 다시 하는 법을 알린다', async () => { assert(/^‘허용’을 누르지 않아 틀지 않았습니다/.test(await P.textContent('#lvNote'))); assert.strictEqual(tube.length, 0); });
    await P.evaluate(() => { window.__cap.mode = 'nosound'; }); await P.click('#btnLive'); await P.waitForFunction(() => /탭 오디오도 허용/.test(document.querySelector('#lvNote').textContent));
    await t('‘탭 오디오도 허용’을 껐으면 그 까닭을 알리고, 영상도 마이크도 켜지 않는다', async () => { assert(/‘탭 오디오도 허용’이 꺼져/.test(await P.textContent('#lvNote'))); assert.deepStrictEqual([tube.length, await P.evaluate(() => window.__srLog.length + window.__mic.log.length)], [0, 0]); });
    await P.evaluate(() => { window.__cap.mode = 'ok'; }); await begin(P); await P.waitForSelector('#lvTube iframe');
    await t('한 번의 누름으로 이 탭의 소리를 받고 영상을 튼다', async () => {
      const x = await P.evaluate(() => [window.__cap.log.at(-1), window.__srLog[0].track, document.querySelector('#lvTube iframe').getAttribute('allow'), document.querySelector('#lvTube iframe').getAttribute('referrerpolicy')]);
      assert(x[0].cur && x[0].self === 'include' && x[0].audio && !x[0].systemAudio && !x[0].ctl && x[0].act, JSON.stringify(x[0])); assert.strictEqual(x[1], 'audio:live'); assert(/autoplay/.test(x[2])); assert.strictEqual(x[3], 'strict-origin-when-cross-origin');
      assert.deepStrictEqual(tube, ['https://www.youtube.com/embed/coYw-eVU0Ks?autoplay=1&playsinline=1&rel=0&hl=ko']);
    });
    for (const s of NEWS) await say(P, s); await settled(P);
    await t('영상 아래로 자막이 쌓이고, 들어오는 소리가 막대로 보인다', async () => {
      assert.deepStrictEqual((await rows(P)).map(r => r.ja), NEWS.map(s => s + '。')); assert(await P.$$eval('#lvLev i.on', x => x.length) >= 3);
      const x = await P.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return [r('#lvTube').bottom <= r('#lvBoard').top + 1, r('#lvBoard').height > 180, r('.lvdock').bottom <= innerHeight + 1, r('#lvTube iframe').width / r('#lvTube iframe').height]; }); assert(x[0] && x[1] && x[2] && Math.abs(x[3] - 16 / 9) < 0.02, JSON.stringify(x)); assert(await fits(P));
    });
    await P.screenshot({ path: path.join(OUT, 'l09-tube-run.png') });
    await P.evaluate(() => window.__cap.gain(0)); await P.waitForFunction(() => /영상 소리가 들어오지 않습니다/.test(document.querySelector('#lvNow').textContent), null, { timeout: 14000 });
    await t('소리가 끊기면 막대가 비고 까닭을 알린다. 소리가 돌아오면 안내가 걷힌다', async () => { assert.strictEqual(await P.$$eval('#lvLev i.on', x => x.length), 0); assert.strictEqual((await P.$$('#lvFix button')).length, 0); await P.evaluate(() => window.__cap.gain(0.2)); await P.waitForFunction(() => document.querySelector('#lvNow').textContent === '듣는 중입니다…'); });
    await stop(P);
    await t('멈추면 영상도 꺼지고 받은 소리를 놓는다. 들은 말에는 유튜브라고 남는다', async () => { assert(!(await P.$('iframe')), 'iframe'); assert(await P.evaluate(() => window.__cap.tracks.every(x => x.readyState === 'ended'))); assert(/4문장 · .* · 유튜브/.test(await P.textContent('#livelog'))); assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live'))[0].src), 'tube'); });
    await P.goBack(); await P.waitForSelector('#home'); await goLive(P);
    await P.fill('#lvUrl', 'https://example.com/watch?v=coYw-eVU0Ks'); const n0 = await P.evaluate(() => window.__cap.log.length); await P.click('#btnLive');
    await t('유튜브 주소가 아니면 창을 띄우지 않고 알린다', async () => { assert(await P.isVisible('#lvUrlBad')); assert.strictEqual(await P.evaluate(() => window.__cap.log.length), n0); assert(await P.isChecked('.lvpick input[value="url"]')); });
    await P.fill('#lvUrl', 'https://youtu.be/abcDEF_-123?t=1m5s'); await t('고쳐 넣으면 안내가 걷힌다', async () => assert(!(await P.isVisible('#lvUrlBad')))); await begin(P); await P.waitForSelector('#lvTube iframe');
    await t('붙여 넣은 영상을 그 시각부터 튼다', () => assert.strictEqual(tube.pop(), 'https://www.youtube.com/embed/abcDEF_-123?autoplay=1&playsinline=1&rel=0&hl=ko&start=65'));
    await P.click('#btnStop'); await P.waitForSelector('#btnLive'); await P.reload(); await P.waitForSelector('#home'); await goLive(P);
    await t('다시 열어도 고른 영상이 남아 있다', async () => { assert.strictEqual(await P.inputValue('#lvUrl'), 'https://youtu.be/abcDEF_-123?t=1m5s'); assert(await P.isChecked('.lvpick input[value="url"]')); });

    // 마이크로 듣는데 안 들릴 때 → 바꾸기
    await P.click('.lvstart .seg button[data-v="mic"]'); await t('컴퓨터의 마이크: 이 컴퓨터에서 튼 영상은 다르게 들으라고 먼저 알린다', async () => { assert(/‘유튜브’나 ‘컴퓨터 소리’로 들어야/.test(await P.textContent('#lvHow'))); assert.strictEqual((await P.$$('a.lrow')).length, 6); });
    await P.evaluate(() => window.__cap.gain(0)); await begin(P); await P.waitForSelector('#lvFix button', { timeout: 14000 });
    await t('마이크로 소리가 안 들어오면 까닭과 바꾸는 단추 둘을 낸다', async () => { assert(/^마이크로 소리가 들어오지 않습니다/.test(await P.textContent('#lvNow'))); assert.deepStrictEqual(await P.$$eval('#lvFix button', x => x.map(b => b.textContent)), ['유튜브를 앱 안에서 틀기', '컴퓨터 소리로 바꾸기']); });
    await P.screenshot({ path: path.join(OUT, 'l10-deaf.png') });
    const kept = await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).length); await P.click('#lvFix button[data-to="tab"]'); await P.waitForSelector('#btnLive');
    await t('누르면 준비 화면이 ‘컴퓨터 소리’로 바뀌고, 빈 기록은 남기지 않고, 마이크를 놓는다', async () => { assert.strictEqual(await P.$eval('.lvstart .seg button[aria-pressed="true"]', e => e.textContent), '컴퓨터 소리'); assert(/‘컴퓨터 소리’로 바꿨습니다/.test(await P.textContent('#lvNote'))); assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).length), kept); assert(await P.evaluate(() => window.__mic.tracks.every(x => x.readyState === 'ended'))); });

    // 멎은 인식기
    await P.evaluate(() => { window.__cap.gain(0.2); window.__nihongo.HEAR.stall = 900; window.__voice.numb = true; }); await begin(P); const s0 = await P.evaluate(() => window.__srLog.length); await P.waitForFunction(n => window.__srLog.length > n && window.__voice.ear, s0, { timeout: 8000 }); await P.evaluate(() => { window.__nihongo.HEAR.stall = 15000; }); await say(P, NEWS[2]); await settled(P);
    await t('소리는 나는데 글이 오지 않으면 인식기를 새로 켜서 이어 듣는다', async () => { assert.deepStrictEqual((await rows(P)).map(r => r.ja), [NEWS[2] + '。']); assert.strictEqual(await P.evaluate(() => window.__srLive), 1); });
    await P.evaluate(x => { Object.assign(window.__nihongo.HEAR, { stall: 900, held: 400 }); window.__voice.held = x; }, NEWS[3]); await P.waitForFunction(() => document.querySelectorAll('.ll').length >= 4, null, { timeout: 15000 }); await P.evaluate(() => { window.__voice.held = ''; Object.assign(window.__nihongo.HEAR, { stall: 15000, held: 6000 }); });
    await t('다 말했다고 알려야 글이 오는 인터넷에서도 끊어서 자막이 나온다', async () => { const x = (await rows(P)).map(r => r.ja); assert.deepStrictEqual(x.slice(0, 4), [NEWS[2], NEWS[3], NEWS[3], NEWS[3]].map(s => s + '。')); });
    await stop(P); await P.goBack(); await P.waitForSelector('#home'); await goLive(P);

    // 알아듣기 시험
    await P.evaluate(() => { window.__voice.auto = 'こちらは日本語のニュースです今日は東京で雪が降りました'; window.__cap.log = []; }); const before = await P.evaluate(() => window.__srLog.length); await P.click('#btnTest'); await P.waitForFunction(() => /알아듣기는 잘 됩니다/.test(document.querySelector('#lvTest').textContent), null, { timeout: 12000 });
    await t('알아듣기 시험: 앱에 든 소리를 넣어 보고 들은 글을 보여 준다. 마이크도 공유 창도 쓰지 않는다', async () => { const x = await P.evaluate(n => [window.__srLog.slice(n), window.__cap.log.length, window.__srLive, document.querySelector('#lvTest').textContent], before); assert.strictEqual(x[0].length, 1); assert.strictEqual(x[0][0].track, 'audio:live'); assert.strictEqual(x[0][0].lang, 'ja-JP'); assert.strictEqual(x[1], 0); assert.strictEqual(x[2], 0); assert(/東京/.test(x[3]) && /다시 시험/.test(x[3]) && /‘유튜브’로 들어/.test(x[3]), x[3]); });
    await P.evaluate(() => { window.__voice.auto = ''; window.__voice.held = 'こちらは日本語のニュースです今日は東京で雪が降りました'; }); await P.click('#btnTest'); await P.waitForFunction(() => /글이 말이 끝난 뒤에야 옵니다\(들은 글: こちらは.*다른 인터넷으로/.test(document.querySelector('#lvTest').textContent), null, { timeout: 14000 });
    await t('다 말했다고 알려야 글이 오는 인터넷이면 그렇게 알린다. 인식기는 놓는다', async () => { assert.strictEqual(await P.evaluate(() => window.__srLive), 0); });
    await P.evaluate(() => { window.__voice.held = ''; window.__voice.err = ['network']; }); await P.click('#btnTest'); await P.waitForFunction(() => /\(network\)/.test(document.querySelector('#lvTest').textContent));
    await t('안 되면 까닭을 보여 준다. 화면 오류 없음', async () => { assert(/음성 인식 서버에 닿지 않습니다/.test(await P.textContent('#lvTest'))); assert.deepStrictEqual(errors, []); });
    await ctx.close();

    // 엣지
    const e = await open(browser, { url: BASE, ua: EDGE, brand: 'Microsoft Edge' }), E = e.page; await goLive(E);
    await t('엣지: 안 될 수 있으니 크롬으로 열라고 먼저 알린다', async () => { assert(/^엣지에서는 음성 인식이 안 될 수 있습니다/.test(await E.textContent('#lvOther'))); assert(await fits(E)); });
    await E.evaluate(() => { window.__voice.err = Array(20).fill('network'); }); await E.click('#btnLive'); await E.waitForSelector('#lvNote', { timeout: 20000 });
    await t('엣지에서 인식 서버에 닿지 못하면 크롬으로 열라고 한다', async () => assert(/엣지에서는 음성 인식 서버에 닿지 못합니다\. 크롬으로/.test(await E.textContent('#lvNote'))));
    await e.ctx.close();

    // 휴대폰 크롬 159·160
    const a = await open(browser, { url: BASE, width: 390, height: 844, ua: UA(159), mobile: true }), A = a.page; await goLive(A);
    await t('안드로이드 크롬 159: 유튜브를 내놓지 않고, 이 휴대폰에서 튼 영상은 들을 수 없다고 알린다', async () => { assert(!(await A.$('.lvstart .seg')), '.lvstart .seg'); assert(/이 휴대폰에서 튼 영상은 들을 수 없습니다.*크롬 160판부터는/.test(await A.textContent('#lvHow'))); assert(await fits(A)); });
    await begin(A); await A.waitForSelector('#lvFix button', { timeout: 20000 });
    await t('안드로이드: 12초쯤 조용하면 같은 휴대폰에서는 안 된다는 것과 일본어 자료를 알린다. 소리 막대는 없다', async () => { const x = await A.textContent('#lvNow'); assert(/이 휴대폰에서 튼 영상은 들을 수 없으니.*휴대폰에 일본어 자료가 없는 것일 수 있습니다/.test(x), x); assert.deepStrictEqual(await A.$$eval('#lvFix button', q => q.map(e => e.textContent)), ['일본어 자료가 있는지 보기']); assert(await A.$eval('#lvLev', q => q.hidden)); assert.strictEqual(await A.evaluate(() => window.__mic.log.length), 0); assert(await fits(A)); });
    await say(A, NEWS[0]); await settled(A); await t('말이 들리면 안내와 단추가 걷힌다', async () => { assert.strictEqual((await A.$$('#lvFix button')).length, 0); assert.strictEqual((await rows(A))[0].ja, NEWS[0] + '。'); });
    await stop(A); await A.goBack(); await A.waitForSelector('#home'); await goLive(A);
    // 휴대폰에 일본어 자료가 없음(크롬 159까지: 켰다는 신호 뒤로 아무 신호도 없음)
    assert(!(await A.$('#lvOther'))); await A.evaluate(() => { window.__voice.dead = 'ja-JP'; window.__voice.auto = { 'ko-KR': '안녕하세요', 'ja-JP': 'ありがとうございます' }; window.__nihongo.EAR_WAIT.ms = 700; }); const kept1 = await A.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).length);
    await A.click('#btnLive'); await A.waitForSelector('#lvFix button', { timeout: 20000 });
    await t('인식기가 아무 신호도 주지 않으면 소리 크기가 아니라 일본어 자료 때문이라고 알린다', async () => { const x = await A.textContent('#lvNow'); assert(/소리 크기 탓이 아니라 휴대폰에 일본어 자료가 없는 것 같습니다/.test(x), x); assert(await fits(A)); });
    await A.screenshot({ path: path.join(OUT, 'l13-phone-dead.png') });
    await A.click('#lvFix button'); await A.waitForSelector('#earOut');
    await t('단추를 누르면 듣기를 마치고 알아듣기 시험과 자료 넣는 법이 열린다. 빈 기록은 남기지 않는다', async () => { assert.strictEqual(await A.evaluate(() => JSON.parse(localStorage.getItem('nihongo.live')).length), kept1); assert(/Google 음성 입력.*오프라인 음성 인식.*일본어를 내려받습니다/.test(await A.textContent('.sheet'))); assert.strictEqual(await A.evaluate(() => window.__srLive), 0); assert(await fits(A)); assert(await noJunk(A)); });
    await A.click('.eartry [data-k="ko"]'); await A.waitForFunction(() => /우리말은 알아듣습니다\(들은 글: 안녕하세요\)/.test(document.querySelector('#earOut').textContent));
    await A.click('.eartry [data-k="ja"]'); await A.waitForFunction(() => /우리말은 되는데 일본어에는 답이 없습니다/.test(document.querySelector('#earOut').textContent)); await A.screenshot({ path: path.join(OUT, 'l14-ears.png') });
    await t('우리말은 되고 일본어만 답이 없으면 자료가 없는 것이라고 한다. 시험이 끝나면 인식기를 놓는다', async () => { assert.strictEqual(await A.evaluate(() => window.__srLive), 0); assert.deepStrictEqual(await A.evaluate(() => window.__srLog.slice(-2).map(x => [x.lang, x.cont])), [['ko-KR', false], ['ja-JP', false]]); });
    await A.evaluate(() => { window.__voice.dead = ''; }); await A.click('.eartry [data-k="ja"]'); await A.waitForFunction(() => /일본어도 알아듣습니다\(들은 글: ありがとう/.test(document.querySelector('#earOut').textContent));
    await A.evaluate(() => { window.__voice.dead = 'ja-JP'; window.__nihongo.EAR_WAIT.ms = 60000; }); await A.click('.eartry [data-k="ja"]'); await A.click('.sheet > .btn--primary'); await A.waitForTimeout(60);
    await t('자료를 넣은 뒤에는 된다고 알린다. 시험하다 닫으면 인식기를 놓는다', async () => { assert.strictEqual(await A.evaluate(() => window.__srLive), 0); assert(!(await A.$('.sheet')), '.sheet'); });
    // 말을 알아듣지 못했을 뿐이면 한 번 더 해 보라고만 한다(자료가 없다고 못 박지 않는다)
    await A.evaluate(() => { window.__voice.dead = ''; window.__voice.auto = { 'ko-KR': '안녕하세요' }; window.__nihongo.EAR_WAIT.ms = 500; }); await A.click('#btnTest'); await A.waitForSelector('#earOut'); await A.click('.eartry [data-k="ja"]'); await A.waitForFunction(() => /일본어를 알아듣지 못했습니다\. ‘우리말로 시험’도/.test(document.querySelector('#earOut').textContent)); await A.click('.eartry [data-k="ko"]');
    await A.waitForFunction(() => /한 번 더 또렷하게 말해 보고/.test(document.querySelector('#earOut').textContent)); await A.evaluate(() => { window.__voice.err = ['not-allowed']; }); await A.click('.eartry [data-k="ja"]');
    await t('못 알아들었을 뿐이면 한 번 더, 마이크가 막혀 있으면 휴대폰에서 켜는 곳을 알린다', async () => { await A.waitForFunction(() => /마이크가 꺼져 있습니다.*앱 정보 → 권한/.test(document.querySelector('#earOut').textContent)); });
    await A.evaluate(() => { window.__voice.dead = 'ko-KR'; }); await A.click('.eartry [data-k="ko"]'); await A.waitForFunction(() => /우리말에도 답하지 않습니다.*업데이트/.test(document.querySelector('#earOut').textContent)); await t('우리말에도 답이 없으면 일본어 자료 탓으로 돌리지 않는다. 화면 오류 없음', async () => assert.deepStrictEqual(a.errors, []));
    await a.ctx.close();
    const b = await open(browser, { url: BASE, width: 360, height: 740, ua: UA(160), mobile: true }), B = b.page; await goLive(B);
    await t('안드로이드 크롬 160: 마이크가 먼저, 유튜브도 고를 수 있다', async () => { assert.deepStrictEqual(await B.$$eval('.lvstart .seg button', x => x.map(q => [q.textContent, q.getAttribute('aria-pressed')])), [['마이크', 'true'], ['유튜브', 'false']]); assert(await fits(B)); });
    await B.click('.lvstart .seg button[data-v="tube"]'); await B.screenshot({ path: path.join(OUT, 'l11-phone-tube.png'), fullPage: true }); await begin(B); await B.waitForSelector('#lvTube iframe'); for (const s of NEWS) await say(B, s, { gap: 16, pause: 700 }); await settled(B);
    await t('안드로이드 크롬 160: 앱 안에서 틀고 휴대폰 마이크로 듣는다(공유 창 없이)', async () => { assert.deepStrictEqual((await rows(B)).map(r => r.ja), NEWS.map(s => s + '。')); assert.deepStrictEqual(await B.evaluate(() => [window.__cap.log.length, window.__mic.log.length, window.__srLog[0].track]), [0, 0, '']); assert(await fits(B)); assert.deepStrictEqual(b.errors, []); });
    await B.screenshot({ path: path.join(OUT, 'l12-phone-tube-run.png') });
    await stop(B); await B.goBack(); await B.waitForSelector('#home'); await goLive(B); await B.click('.lvstart .seg button[data-v="mic"]'); await B.evaluate(() => { window.__voice.err = ['language-not-supported']; }); await B.click('#btnLive'); await B.waitForSelector('#lvNote');
    await t('안드로이드 크롬 160: 일본어 자료가 없다는 오류가 오면 바로 알리고 넣는 법으로 잇는다', async () => { assert(/^휴대폰에 일본어 음성 인식 자료가 없습니다\. ‘알아듣기 시험’을/.test(await B.textContent('#lvNote'))); await B.click('#btnTest'); await B.waitForSelector('#earOut'); assert.deepStrictEqual(b.errors, []); });
    await b.ctx.close();
    // 삼성 인터넷으로 설치한 앱
    const d = await open(browser, { url: BASE, width: 360, height: 740, ua: UA(143).replace('Chrome/', 'SamsungBrowser/30.0 Chrome/'), brand: 'Samsung Internet', mobile: true }), D = d.page; await goLive(D);
    await t('삼성 인터넷: 크롬이 아니라고 알리고 크롬에서 여는 단추를 낸다', async () => { assert(/크롬이 아닌 브라우저\(삼성 인터넷\)로 열려 있습니다.*‘옮기기’로/.test(await D.textContent('#lvOther'))); assert(/^intent:\/\/jwlee1209-pixel\.github\.io\/apps\/nihongo\/#Intent;scheme=https;package=com\.android\.chrome;/.test(await D.getAttribute('#lvOther a', 'href'))); assert(await fits(D)); assert(await noJunk(D)); });
    await D.screenshot({ path: path.join(OUT, 'l15-samsung.png'), fullPage: true }); await D.evaluate(() => { window.__voice.err = Array(20).fill('network'); }); await D.click('#btnLive'); await D.waitForSelector('#lvNote', { timeout: 20000 });
    await t('휴대폰에서 인식 서버에 닿지 못하면 브라우저 탓이 아니라 인터넷을 보라고 한다. 시험 창에도 크롬 단추', async () => { assert(/인터넷 연결을 확인해/.test(await D.textContent('#lvNote'))); await D.click('#btnTest'); await D.waitForSelector('#earOut'); assert(/자료를 넣어도 안 되면 크롬에서 여세요/.test(await D.textContent('.sheet'))); assert(await fits(D)); assert.deepStrictEqual(d.errors, []); });
    await d.ctx.close();
    const c = await open(browser, { url: BASE, width: 320, height: 640, ua: UA(160), mobile: true, scheme: 'dark' }); await goLive(c.page); await c.page.click('.lvstart .seg button[data-v="tube"]'); await t('320px·어두운 화면: 유튜브 고르기가 폭에 맞는다', async () => { assert(await fits(c.page)); assert(await noJunk(c.page)); }); await c.ctx.close();
  }
  await browser.close();
  console.log(fails ? `\n${count}개 가운데 ${fails}개 실패` : `\n모두 통과 (${count}개)`);
  process.exit(fails ? 1 : 0);
})();
