// v1.11 메뉴 아이콘·홈 화면에 추가 시험(웹 판·파일 판·아티팩트 판). 먼저 node build.js
//  · 메뉴 아이콘: 메뉴마다 다른 그림을 같은 크기 칸에, 제목 줄 맞음, 휴대폰은 화살표, 어두운 화면·320px
//  · 홈 화면에 추가: 웹 주소로 연 휴대폰에서만 카드 — 크롬 설치 창(가짜 beforeinstallprompt), 브라우저별 메뉴 순서(안드로이드 크롬·삼성 인터넷·아이폰·아이패드),
//    카카오톡에서 휴대폰 브라우저로 옮기기(안드로이드는 목소리도 없음), ?add=home, × 로 60일 숨김, 설정 칸, 홈 화면 앱으로 연 때, 옛 브라우저
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { routeFonts } = require('../tools/fonts');
const { artifactHtml, ok, eq, sleep, done, ROOT, SHOTS, SPEECH_MOCK } = require('./common');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(ROOT, 'dist', `영어귀트기_v${pkg.appVersion}.html`), WEB = path.join(ROOT, 'dist', 'web', 'ear');
const BASE = 'https://jwlee1209-pixel.github.io/apps/ear/', ART = 'https://ear.test/';
const HIDE = 'gwi-teugi.a2hs', DAY = 864e5;
const UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  kakaoIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.9.2',
  naver: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.3)',
};
// 안드로이드 웹뷰에는 speechSynthesis 가 없다
const NO_SYNTH = `Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); window.SpeechSynthesisUtterance = undefined;`;
const RECORDS = `if (!localStorage.getItem('gwi-teugi.v1')) localStorage.setItem('gwi-teugi.v1', JSON.stringify({ v: 1, ts: 1, set: {}, days: { '2026-12-01': { n: 3, acc: 0.9, pairs: 0, pairsOk: 0, min: 5 } } }));`;
// Claude 안인 척(기능은 모두 없음): 아티팩트 판의 설정 칸만 본다
const IN_CLAUDE = `window.claude = { use: () => Promise.resolve(null) };`;
const all = [];

(async () => {
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, isMobile: !!o.ua, hasTouch: !!o.ua });
    await routeFonts(ctx);
    await ctx.addInitScript(o.mute ? NO_SYNTH : SPEECH_MOCK);
    if (o.pre) await ctx.addInitScript(o.pre);
    await ctx.route(BASE + '**', r => {
      const f = new URL(r.request().url()).pathname.slice('/apps/ear/'.length) || 'index.html', fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      return r.fulfill({ status: 200, contentType: { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', png: 'image/png' }[f.split('.').pop()], body: fs.readFileSync(fp) });
    });
    await ctx.route(ART + '**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: artifactHtml() }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    // 카카오톡 주소(kakaotalk://)를 시험 브라우저가 열 수 없다고 알리는 것은 뺀다
    page.on('pageerror', e => all.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::|Failed to launch/.test(m.text())) all.push('console: ' + m.text()); });
    await page.goto(o.url || BASE);
    await page.waitForSelector('.go');
    return { ctx, page };
  };
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const shot = async (p, n, full = true) => { await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const guide = p => p.evaluate(() => {
    const d = document.querySelector('.a2g[open]');
    if (!d) return null;
    const t = q => (d.querySelector(q) ? d.querySelector(q).textContent : '');
    return { kind: d.dataset.kind, lead: t('.a2g-head p'), steps: [...d.querySelectorAll('.a2g-steps li')].map(li => li.textContent), note: t('.a2g-note'), url: t('.a2g-url'), btns: [...d.querySelectorAll('.a2g-btns button')].map(b => b.textContent) };
  });
  const fakePrompt = (p, outcome) => p.evaluate(o => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: o });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  }, outcome);
  const hideUntil = p => p.evaluate(k => +localStorage.getItem(k) || 0, HIDE);
  const card = p => p.$('#a2hsCard');
  const field = p => p.textContent('#a2hsSet');
  const settings = p => p.click('.mode:has-text("설정")');

  console.log('메뉴 아이콘');
  {
    const { ctx, page } = await open({ url: FILE });
    const rows = () => page.$$eval('.mode:not([hidden])', els => els.map(e => {
      const tic = e.querySelector('.tic'), r = tic.getBoundingClientRect(), b = e.querySelector('b');
      return { t: b.textContent, svg: tic.innerHTML, box: [Math.round(r.width), Math.round(r.height)], hid: tic.querySelector('svg').getAttribute('aria-hidden'), x: Math.round(b.getBoundingClientRect().left - e.getBoundingClientRect().left), go: getComputedStyle(e.querySelector('.mgo')).display !== 'none', inside: e.querySelector('.mgo').getBoundingClientRect().right <= e.getBoundingClientRect().right, bg: getComputedStyle(tic).backgroundColor };
    }));
    let r = await rows();
    eq(r.map(x => x.t), ['받아쓰기', '소리 구별', '연음', '통으로 듣기', '실시간 자막', '자막으로 연습', '복습', '기록', '설정'], '메뉴 차례(v1.13부터 ‘실시간 자막’)');
    ok(r.every(x => /<(path|circle|rect)/.test(x.svg) && x.hid === 'true'), '메뉴마다 그림(화면 낭독기는 건너뜀)');
    eq(new Set(r.map(x => x.svg)).size, 9, '그림이 모두 다름');
    ok(r.every(x => x.box[0] === 42 && x.box[1] === 42), '그림 칸은 모두 42×42');
    eq(new Set(r.map(x => x.x)).size, 1, '제목이 시작하는 자리가 모두 같음');
    ok(r.every(x => x.go && x.inside), '휴대폰 너비에서는 오른쪽에 화살표');
    const light = r[0].bg;
    await page.setViewportSize({ width: 1200, height: 800 });
    r = await rows();
    ok(r.every(x => !x.go && x.box[0] === 42) && new Set(r.map(x => x.x)).size === 1, '두 줄로 놓이는 컴퓨터 화면에서는 화살표 없이, 제목 자리는 같음');
    await shot(page, 'home-icons-1200');
    await ctx.close();
    const n = await open({ url: FILE, w: 320, h: 640, dark: true });
    const d = await n.page.$$eval('.mode:not([hidden]) .tic', els => els.map(e => [Math.round(e.getBoundingClientRect().width), getComputedStyle(e).backgroundColor]));
    ok(d.every(x => x[0] === 42) && await wide(n.page) <= 0, '320px 에서도 그림 칸은 줄지 않고 넘침 없음');
    ok(d[0][1] !== light, '어두운 화면은 어두운 칸');
    await shot(n.page, 'home-icons-320-dark');
    await n.ctx.close();
  }

  console.log('카드가 없는 곳: 파일 판·컴퓨터·Claude 아티팩트');
  {
    const f = await open({ url: FILE });
    ok(!(await card(f.page)), '파일 판');
    await settings(f.page);
    eq(await f.page.getAttribute('#a2hsSet a', 'href'), BASE, '파일 판 설정: 웹 주소 판 링크');
    ok((await field(f.page)).includes('웹 주소 판의 기록은 따로 저장됩니다') && !(await f.page.$('#a2hsSet button')), '파일 판 설정: 안내만');
    await f.ctx.close();
    const d = await open({ w: 1200, h: 800 });
    ok(!(await card(d.page)), '컴퓨터');
    await settings(d.page);
    ok((await field(d.page)).includes('주소창 오른쪽의 설치 아이콘') && !(await d.page.$('#a2hsSet button')), '컴퓨터 설정: 안내만');
    await d.page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    ok((await field(d.page)).includes('앱으로 설치했습니다'), '컴퓨터에서 설치하면 ‘앱으로 설치했습니다’');
    await d.ctx.close();
    const d2 = await open({ w: 1200, h: 800, url: BASE + '?add=home' });
    await sleep(900);
    eq([await guide(d2.page), await d2.page.evaluate(() => location.search)], [null, ''], '컴퓨터에서 ?add=home 으로 열어도 휴대폰 안내는 없음(주소에서는 뺌)');
    await d2.ctx.close();
    const c = await open({ url: ART, ua: UA.chrome, pre: IN_CLAUDE });
    ok(!(await card(c.page)), 'Claude 아티팩트 판(휴대폰)');
    await settings(c.page);
    ok((await field(c.page)).includes('기기 목소리나 구글 클라우드 목소리로 들려 드리고, 기록도 따로') && !(await c.page.$('#a2hsSet button')), 'Claude 판 설정: 웹 주소 판은 기기 목소리·기록 따로');
    await c.ctx.close();
  }

  console.log('안드로이드 크롬: 메뉴 순서');
  {
    const { ctx, page } = await open({ ua: UA.chrome });
    eq(await page.$eval('main .wrap', w => w.firstElementChild.id), 'a2hsCard', '카드는 파란 판 바로 아래');
    ok(await page.$eval('#a2hsCard', c => c.getBoundingClientRect().bottom < innerHeight), '첫 화면에서 스크롤 없이 보임');
    ok(await page.$('#a2hsCard .a2hs-mark svg'), '앱 아이콘 그림');
    await shot(page, 'a2hs-card-390');
    await page.click('.a2hs-main');
    let g = await guide(page);
    eq([g.kind, g.steps.length, g.note, g.btns], ['android', 3, '', ['닫기']], '설치 창이 없으면 메뉴 순서 세 줄');
    ok(g.steps[0].includes('⋮') && g.steps[1].includes('홈 화면에 추가 또는 앱 설치'), g.steps.join(' / '));
    ok(await page.evaluate(() => document.querySelector('.a2g').contains(document.activeElement) && document.querySelector('.a2g').matches(':modal')), '뒤 화면은 막고 창 안에서 시작');
    await shot(page, 'a2hs-guide-390', false);
    await page.click('.a2g-btns button');
    eq(await guide(page), null, '닫기 단추');
    ok(await page.evaluate(() => document.activeElement.classList.contains('a2hs-main')), '닫으면 누른 단추로 돌아감');
    await page.click('.a2hs-main'); await page.keyboard.press('Escape');
    eq(await guide(page), null, 'Esc');
    await page.click('.a2hs-main'); await page.mouse.click(8, 8);
    eq(await guide(page), null, '바깥을 누름');
    await page.click('.a2hs-main'); await page.click('.a2g-head');
    ok(await guide(page), '창 안을 누르면 닫히지 않음');
    await page.keyboard.press('Escape');
    ok(await card(page), '카드는 그대로');
    await ctx.close();
  }

  console.log('안드로이드 크롬: 설치 창');
  {
    const { ctx, page } = await open({ ua: UA.chrome });
    ok(await fakePrompt(page, 'accepted'), '브라우저 자체 알림은 막음');
    await page.click('.a2hs-main');
    await page.waitForFunction(() => !document.querySelector('#a2hsCard'));
    eq([await page.evaluate(() => window.__prompted), await guide(page)], [1, null], '안내 없이 설치 창 한 번');
    ok((await page.textContent('#toast')).includes('추가하는 중입니다'), '추가하는 중 알림');
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    ok((await page.textContent('#toast')).includes('홈 화면에 추가했습니다'), '다 되면 알림');
    ok(await hideUntil(page) > Date.now() + 3000 * DAY, '다시 보이지 않게');
    await settings(page);
    ok((await field(page)).includes('홈 화면에 추가했습니다') && !(await page.$('#a2hsSet button')), '설정 칸도 바뀜');
    await page.reload(); await page.waitForSelector('.go');
    ok(!(await card(page)), '다시 열어도 카드 없음');
    await ctx.close();

    const w = await open({ ua: UA.chrome });
    await w.page.click('.a2hs-main');
    await fakePrompt(w.page, 'dismissed');
    let g = await guide(w.page);
    eq([g.btns, g.steps.length], [['홈 화면에 추가', '나중에'], 0], '안내가 열린 뒤 설치 창이 오면 단추 하나로 바뀜');
    ok(await w.page.evaluate(() => document.querySelector('.a2g').contains(document.activeElement)), '바뀌어도 창 안에 머묾');
    await w.page.click('.a2g-btns .pri');
    await w.page.waitForFunction(() => document.querySelectorAll('.a2g[open] .a2g-steps li').length === 3);
    ok(await card(w.page) && await hideUntil(w.page) === 0, '설치 창에서 취소하면 메뉴 순서로 돌아가고 카드는 그대로');
    await w.ctx.close();
  }

  console.log('× 로 닫기, 설정에서 다시');
  {
    const { ctx, page } = await open({ ua: UA.chrome });
    await page.click('.a2hs-x');
    ok(!(await card(page)) && (await page.textContent('#toast')).includes('설정에서 언제든'), '카드가 없어지고 설정에 있다고 알림');
    const until = await hideUntil(page);
    ok(until > Date.now() + 59.9 * DAY && until < Date.now() + 60.1 * DAY, '60일');
    await page.reload(); await page.waitForSelector('.go');
    ok(!(await card(page)), '다시 열어도 없음');
    await settings(page);
    await shot(page, 'a2hs-settings-390');
    await page.click('#a2hsSet button');
    eq((await guide(page)).kind, 'android', '설정에서는 언제든');
    await page.keyboard.press('Escape');
    await page.click('button:has-text("기록 모두 지우기")'); await page.click('button:has-text("정말")');
    ok(await hideUntil(page) === until, '기록을 지워도 숨김은 그대로');
    ok(!(await page.evaluate(() => JSON.stringify(window.__ear.S))).includes('a2hs'), '연습 기록에는 남기지 않음');
    await page.evaluate(k => localStorage.setItem(k, String(Date.now() - 1000)), HIDE);
    await page.reload(); await page.waitForSelector('.go');
    ok(await card(page), '60일이 지나면 다시 보임');
    await ctx.close();
  }

  console.log('삼성 인터넷·아이폰·아이패드·목소리 없는 브라우저');
  {
    const s = await open({ ua: UA.samsung });
    await s.page.click('.a2hs-main');
    let g = await guide(s.page);
    ok(g.kind === 'samsung' && g.steps[0].includes('≡') && g.steps[1].includes('현재 페이지 추가 → 홈 화면'), '삼성 인터넷: ' + g.steps.join(' / '));
    await s.ctx.close();
    const i = await open({ ua: UA.iphone });
    await i.page.click('.a2hs-main');
    g = await guide(i.page);
    ok(g.kind === 'ios' && g.steps[1].includes('홈 화면에 추가') && g.steps[2].includes('오른쪽 위 추가'), '아이폰: ' + g.steps.join(' / '));
    ok(await i.page.$('.a2g-steps li:first-child .a2g-key[aria-label="공유"] svg'), '공유 그림');
    eq(g.note, '', '기록이 없으면 알림 없음');
    await i.ctx.close();
    const j = await open({ ua: UA.iphone, pre: RECORDS });
    await j.page.click('.a2hs-main');
    ok((await guide(j.page)).note.includes('Safari와 기록을 따로 저장'), '기록이 있으면 홈 화면 앱은 기록이 따로라고 알림');
    await shot(j.page, 'a2hs-ios-390', false);
    await j.ctx.close();
    const t = await open({ ua: UA.mac, w: 1180, h: 820, pre: `Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true });` });
    ok(await card(t.page) && await t.page.evaluate(() => { const c = document.querySelector('#a2hsCard').getBoundingClientRect(), h2 = document.querySelector('main h2').getBoundingClientRect(); return c.left === h2.left && c.bottom < h2.top; }), '아이패드(맥이라고 알려 옴): 카드가 달력 위에');
    await t.page.click('.a2hs-main');
    eq((await guide(t.page)).kind, 'ios', '아이패드도 Safari 순서');
    await t.ctx.close();
    const f = await open({ ua: UA.chrome, mute: true });
    await f.page.click('.a2hs-main');
    ok((await guide(f.page)).note.includes('크롬에서 이 주소를 열어'), '목소리가 없는 브라우저는 크롬에서 추가하라고 알림');
    await f.ctx.close();
  }

  console.log('카카오톡 등 앱 안 화면');
  {
    const k = await open({ ua: UA.kakao, mute: true, pre: `Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } }, configurable: true });` });
    const p = k.page;
    ok((await p.textContent('.a2hs-main')).includes('카카오톡 안에서는 목소리가 나지 않습니다'), '안드로이드 카카오톡: 목소리가 나지 않는다고 알림');
    await shot(p, 'a2hs-kakao-card-390', false);
    await p.click('.a2hs-main');
    eq(await p.evaluate(() => window.__ear.a2hsWent), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(BASE + '?add=home'), '휴대폰 브라우저로 옮기는 주소');
    eq(await guide(p), null, '바로 안내를 띄우지는 않음');
    await p.waitForSelector('.a2g[open]', { timeout: 4000 });
    const g = await guide(p);
    ok(g.kind === 'inapp' && g.lead.includes('목소리가 나지 않고 홈 화면에 추가할 수도 없습니다') && g.steps[1].includes('다른 브라우저로 열기'), '못 옮기면 2초 뒤 메뉴 순서: ' + g.steps.join(' / '));
    eq([g.url, g.btns], [BASE, ['주소 복사', '닫기']], '주소와 복사 단추');
    await p.click('.a2g-btns button');
    await p.waitForFunction(() => document.querySelector('.a2g-btns button').textContent === '복사했습니다');
    eq(await p.evaluate(() => window.__copied), BASE, '주소를 복사하고 단추에 알림');
    await shot(p, 'a2hs-kakao-guide-390', false);
    await k.ctx.close();
    const i = await open({ ua: UA.kakaoIos, pre: RECORDS + `Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('막힘'); } }, configurable: true });` });
    ok((await i.page.textContent('.a2hs-main')).includes('휴대폰 브라우저로 옮겨서 추가합니다'), '아이폰 카카오톡: 목소리는 남');
    await i.page.click('.a2hs-main');
    await i.page.waitForSelector('.a2g[open]', { timeout: 4000 });
    const h = await guide(i.page);
    ok(h.lead.includes('카카오톡 안 화면에서는 홈 화면에 추가할 수 없습니다') && h.steps[1].includes('Safari') && h.note.includes('기록은 브라우저로 옮겨지지 않습니다'), h.steps.join(' / ') + ' · ' + h.note);
    await i.page.click('.a2g-btns button');
    await i.page.waitForFunction(() => document.querySelector('.a2g-btns button').textContent.includes('길게 눌러'));
    eq(await i.page.evaluate(() => getSelection().toString().trim()), BASE, '복사를 막는 화면: 주소를 골라 두고 길게 누르라고 알림');
    await i.ctx.close();
    const n = await open({ ua: UA.naver, mute: true });
    await n.page.click('.a2hs-main');
    ok((await guide(n.page)).steps[1].includes('Chrome으로 열기'), '여는 방법을 모르는 앱은 바로 메뉴 순서');
    await n.ctx.close();
  }

  console.log('다른 앱에서 옮겨 온 때(?add=home)·홈 화면 앱으로 연 때·옛 브라우저');
  {
    const i = await open({ ua: UA.iphone, url: BASE + '?add=home&openExternalBrowser=1' });
    await i.page.waitForSelector('.a2g[open]', { timeout: 3000 });
    eq([(await guide(i.page)).kind, await i.page.evaluate(() => location.href)], ['ios', BASE], '바로 안내, 주소에서는 뺌');
    await i.ctx.close();
    const c = await open({ ua: UA.chrome, url: BASE + '?add=home' });
    await fakePrompt(c.page, 'accepted');
    await c.page.waitForSelector('.a2g[open]', { timeout: 3000 });
    await c.page.click('.a2g-btns .pri');
    await c.page.waitForFunction(() => !document.querySelector('#a2hsCard') && !document.querySelector('.a2g[open]'));
    ok(true, '크롬이면 단추 하나로 추가하고 창이 닫힘');
    await c.ctx.close();
    const s = await open({ ua: UA.chrome, pre: `Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });` });
    ok(!(await card(s.page)), '홈 화면 앱: 카드 없음');
    await settings(s.page);
    ok((await field(s.page)).includes('지금 홈 화면 앱으로 열려 있습니다') && !(await s.page.$('#a2hsSet button')), '홈 화면 앱: 설정 칸은 알림만');
    await s.ctx.close();
    const o = await open({ ua: UA.iphone, pre: `delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close;` });
    await o.page.click('.a2hs-main');
    ok(await guide(o.page) && await o.page.isVisible('.a2g-steps'), '<dialog> 를 모르는 옛 브라우저에서도 열림');
    await o.page.click('.a2g-btns button');
    ok(!(await o.page.isVisible('.a2g')), '닫힘');
    await o.ctx.close();
  }

  console.log('320px·어두운 화면·가로 화면');
  {
    const { ctx, page } = await open({ ua: UA.kakaoIos, w: 320, h: 568, dark: true, pre: RECORDS });
    ok(await wide(page) <= 0, '카드: 넘침 없음');
    await page.click('.a2hs-main');
    await page.waitForSelector('.a2g[open]', { timeout: 4000 });
    ok(await wide(page) <= 0 && await page.evaluate(() => { const r = document.querySelector('.a2g').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), '안내 창(가장 긴 것): 화면 안');
    ok(await page.evaluate(() => { const d = document.querySelector('.a2g'), r = d.querySelector('h2').getBoundingClientRect(); return d.scrollHeight > d.clientHeight && d.scrollTop === 0 && r.top >= d.getBoundingClientRect().top; }), '창보다 길어도 제목부터 보임(아래로 넘어간 채 열리지 않음)');
    await shot(page, 'a2hs-320-dark', false);
    await page.keyboard.press('Tab');
    eq(await page.evaluate(() => document.activeElement.textContent), '주소 복사', 'Tab 을 누르면 첫 단추로');
    await page.keyboard.press('Escape');
    await settings(page);
    ok(await wide(page) <= 0, '설정 칸: 넘침 없음');
    await ctx.close();
    const l = await open({ ua: UA.iphone, w: 740, h: 340, pre: RECORDS });
    await l.page.click('.a2hs-main');
    ok(await l.page.evaluate(() => { const d = document.querySelector('.a2g'), r = d.getBoundingClientRect(); d.scrollTop = 9999; const b = d.querySelector('.a2g-btns').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && b.bottom <= innerHeight; }), '가로로 눕힌 화면: 창 안에서 끝까지 넘겨 볼 수 있음');
    await l.ctx.close();
  }

  eq(all, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
