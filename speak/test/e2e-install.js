// 영어 입 트기 v2.1 화면 시험(Playwright, 파일 판·웹 판): node test/e2e-install.js
//  · 메뉴 아이콘: 처음 화면 메뉴 11개(+복습만 하기), 문장 따라하기 화면의 메뉴, 어두운 화면·320px 넘침 없음
//  · 홈 화면에 추가: 웹 주소로 연 휴대폰에서만 카드 — 크롬 설치 창(가짜 beforeinstallprompt)·브라우저별 메뉴 안내(안드로이드 크롬·삼성 인터넷·아이폰)·
//    카카오톡에서 휴대폰 브라우저로 옮기기·?add=home·닫으면 60일 숨김·설정 칸·홈 화면 앱으로 열었을 때
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `영어입트기_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'speak');
const BASE = 'https://jwlee1209-pixel.github.io/apps/speak/';
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e && e.message || String(e)).split('\n').filter(Boolean).slice(0, 4).join(' | ')); } };
const { SPEECH_MOCK, SR_MOCK, NO_SR } = require('./mocks');
const UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
};
const A2HS_KEY = 'speak.a2hs.v1';

async function open(browser, { width = 390, height = 844, dark = false, url = FILE, sr = true, ua, pre } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: ua, hasTouch: !!ua, isMobile: !!ua });
  if (pre) await ctx.addInitScript(pre);
  await ctx.addInitScript(SPEECH_MOCK);
  await ctx.addInitScript(sr ? SR_MOCK : NO_SR);
  if (url.startsWith('https:')) {
    await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/speak\/.*/, r => {
      const f = new URL(r.request().url()).pathname.replace('/apps/speak/', '') || 'index.html';
      const fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
      r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
    });
  }
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  // 카카오톡 주소(kakaotalk://)는 시험 브라우저가 열 수 없다고 알리는 것뿐이라 뺀다
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::|Failed to launch/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#home');
  return { ctx, page, errors };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
const guide = page => page.evaluate(() => {
  const box = document.querySelector('#dialog'), d = box && !box.hidden ? box.querySelector('.dlgbox') : null;
  if (!d) return null;
  return { kind: d.dataset.kind, steps: [...d.querySelectorAll('.a2g-steps li')].map(li => li.textContent), note: d.querySelector('.a2g-note') ? d.querySelector('.a2g-note').textContent : '',
    url: d.querySelector('.a2g-url') ? d.querySelector('.a2g-url').textContent : '', btns: [...d.querySelectorAll('.dlgbtns button')].map(b => b.id + ':' + b.textContent), lead: d.querySelector('.a2g-lead').textContent,
    focus: document.activeElement === d, modal: d.getAttribute('role') === 'dialog' && d.getAttribute('aria-modal') === 'true' };
});
// 크롬이 주는 설치 창 흉내: prompt() 를 부르면 세고, 고른 결과를 돌려준다
const fakePrompt = (page, outcome) => page.evaluate(o => {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; return Promise.resolve(); };
  e.userChoice = Promise.resolve({ outcome: o });
  window.dispatchEvent(e);
  window.__promptPrevented = e.defaultPrevented;
}, outcome);
const hideUntil = page => page.evaluate(k => +localStorage.getItem(k) || 0, A2HS_KEY);
const DAY = 864e5;

(async () => {
  const browser = await chromium.launch();
  const A = await open(browser);
  const page = A.page;

  await t('메뉴 아이콘: 처음 화면 메뉴 11개 앞에 서로 다른 그림(제목·설명·화살표는 그대로)', async () => {
    const rows = await page.$$eval('#home .tools .tool', els => els.map(e => {
      const tic = e.querySelector('.tic'), svg = tic && tic.querySelector('svg'), kids = [...e.children].map(c => c.tagName + '.' + c.className);
      return { id: e.id, svg: svg ? svg.innerHTML : '', hidden: svg && svg.getAttribute('aria-hidden'), box: tic ? [Math.round(tic.getBoundingClientRect().width), Math.round(tic.getBoundingClientRect().height)] : null,
        kids, arrow: e.querySelector('.ic svg') ? e.querySelector('.ic svg').innerHTML : '', text: e.textContent };
    }));
    assert.deepStrictEqual(rows.map(r => r.id), ['assess', 'quick', 'pat', 'shadow', 'flu', 'role', 'mail', 'goal', 'follow', 'lab', 'mine'].map(x => 'tool-' + x));
    for (const r of rows) {
      assert.ok(r.svg.length > 30 && r.hidden === 'true', r.id + ' 그림');
      assert.deepStrictEqual(r.box, [42, 42], r.id + ' 그림 칸');
      assert.deepStrictEqual(r.kids, ['SPAN.tic', 'B.', 'SMALL.', 'SPAN.ic'], r.id + ' 차례');
      assert.notStrictEqual(r.svg, r.arrow, r.id + ': 그림이 정해지지 않으면 화살표가 나옴');
    }
    assert.strictEqual(new Set(rows.map(r => r.svg)).size, 11, '그림이 서로 다름');
    assert.ok(rows[0].text.startsWith('말하기 평가') && rows[10].text.startsWith('내 문장 연습'));
    // 그림 이름표: 메뉴마다 하나씩
    const map = await page.evaluate(() => window.__speak.TOOL_IC);
    for (const r of rows) assert.ok(map[r.id.replace('tool-', '')], r.id);
    assert.ok(await noOverflow(page));
    await shot(page, 'v21-home');
  });
  await t('메뉴 아이콘: 복습만 하기(복습할 문장이 있을 때)·문장 따라하기 화면(어려웠던 문장·오늘 문장)에도', async () => {
    await page.evaluate(() => { const S = window.__speak; S.store.cards['1-1'] = { b: 0, d: S.today() - 1, n: 1, best: 60, last: 60, ok: 0 }; S.store.fol['1-2'] = { b: 50, l: 50, g: false, n: 1 }; S.save(); S.go('home', false); });
    assert.ok(await page.$('#tool-review .tic svg'));
    assert.strictEqual(await page.$$eval('#home .tools .tool', els => new Set(els.map(e => e.querySelector('.tic svg').innerHTML)).size), 12);
    await page.click('#tool-follow');
    await page.waitForSelector('#follow');
    const ids = await page.$$eval('#follow .tools .tool', els => els.map(e => [e.id, !!e.querySelector('.tic svg'), e.querySelector('.tic svg').innerHTML !== e.querySelector('.ic svg').innerHTML]));
    assert.deepStrictEqual(ids, [['tool-hard', true, true], ['tool-today', true, true]]);
    // 단추는 여전히 눌림: 오늘 문장 → 따라하기 연습
    await page.click('#tool-today');
    await page.waitForSelector('#lesson');
    await page.evaluate(() => { const S = window.__speak; S.store.ses = null; S.SS.ses = null; S.store.cards = {}; S.store.fol = {}; S.save(); S.go('home', false); });
  });
  await t('메뉴 아이콘: 320px·어두운 화면에서 넘침 없음(그림 칸은 줄지 않음)', async () => {
    const N = await open(browser, { width: 320, height: 640, dark: true });
    assert.ok(await noOverflow(N.page));
    const b = await N.page.$$eval('#home .tools .tool', els => els.map(e => { const r = e.querySelector('.tic').getBoundingClientRect(), a = e.querySelector('.ic').getBoundingClientRect(), w = e.getBoundingClientRect(); return [Math.round(r.width), a.right <= w.right, getComputedStyle(e.querySelector('.tic')).backgroundColor]; }));
    for (const x of b) { assert.strictEqual(x[0], 42); assert.ok(x[1]); }
    assert.strictEqual(new Set(b.map(x => x[2])).size, 1);
    assert.notStrictEqual(b[0][2], 'rgb(236, 232, 253)', '어두운 화면에서는 어두운 바탕');
    await shot(N.page, 'v21-home-320-dark');
    await N.page.click('#tool-follow');
    assert.ok(await noOverflow(N.page));
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });

  await t('홈 화면에 추가: 파일 판·컴퓨터 웹 판에는 카드 없음, 설정 칸은 안내만', async () => {
    assert.ok(!(await page.$('#a2hsCard')), '파일 판');
    await page.click('.home-top .iconbtn');
    await page.waitForSelector('#a2hsSet');
    assert.strictEqual(await page.getAttribute('#a2hsSet a', 'href'), BASE);
    assert.ok((await page.textContent('#a2hsSet')).includes('안드로이드는 크롬, 아이폰은 Safari'));
    assert.ok(!(await page.textContent('#a2hsSet')).includes('기록은 따로'), '기록 따로 알림은 Claude 판에만');
    assert.ok(!(await page.$('#setA2hs')));
    await page.evaluate(() => window.__speak.go('home', false));
    const D = await open(browser, { url: BASE, width: 1100, height: 800 });
    assert.ok(!(await D.page.$('#a2hsCard')), '컴퓨터');
    await D.page.click('.home-top .iconbtn');
    assert.ok((await D.page.textContent('#a2hsSet')).includes('주소창 오른쪽의 설치 아이콘'));
    assert.ok(!(await D.page.$('#setA2hs')));
    assert.deepStrictEqual(D.errors, []);
    await D.ctx.close();
    // 컴퓨터에서 ?add=home 으로 열어도 휴대폰용 안내는 뜨지 않음
    const D2 = await open(browser, { url: BASE + '?add=home', width: 1100, height: 800 });
    await D2.page.waitForTimeout(900);
    assert.strictEqual(await guide(D2.page), null);
    assert.strictEqual(await D2.page.evaluate(() => location.search), '');
    await D2.ctx.close();
  });

  await t('홈 화면에 추가(안드로이드 크롬): 맨 위 카드 → 설치 창이 없으면 메뉴 순서 세 줄 → 닫기(단추·Esc·바깥)', async () => {
    const W = await open(browser, { url: BASE, ua: UA.chrome });
    const p = W.page;
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelector('#home').children].slice(0, 3).map(e => e.tagName + '#' + e.id + '.' + e.className.split(' ')[0])), ['HEADER#.top', 'DIV#a2hsCard.a2hs', 'SECTION#.today30']);
    assert.ok((await p.textContent('#btnA2hs')).includes('홈 화면에 추가') && (await p.textContent('#btnA2hs')).includes('앱처럼 바로 열어요'));
    assert.ok(await p.$('#btnA2hs .a2hs-mark svg'));
    assert.strictEqual(await p.getAttribute('#btnA2hsX', 'aria-label'), '홈 화면 추가 카드 닫기');
    assert.ok(await noOverflow(p));
    await shot(p, 'v21-a2hs-card');
    await p.click('#btnA2hs');
    let g = await guide(p);
    assert.strictEqual(g.kind, 'android');
    assert.strictEqual(g.steps.length, 3);
    assert.ok(g.steps[0].includes('⋮') && g.steps[1].includes('홈 화면에 추가 또는 앱 설치'), JSON.stringify(g.steps));
    assert.strictEqual(g.note, '', '음성 인식이 되는 브라우저에는 알림 없음');
    assert.deepStrictEqual(g.btns, ['a2gClose:닫기']);
    assert.ok(g.focus && g.modal, '창 안에서 시작');
    await shot(p, 'v21-a2hs-guide');
    // Tab 은 창 안의 단추에서만 돈다(뒤의 화면으로 나가지 않음)
    await p.keyboard.press('Tab');
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'a2gClose');
    await p.keyboard.press('Tab');
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'a2gClose');
    await p.click('#a2gClose');
    assert.strictEqual(await guide(p), null);
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'btnA2hs', '닫으면 누른 단추로 돌아감');
    await p.click('#btnA2hs');
    await p.keyboard.press('Escape');
    assert.strictEqual(await guide(p), null, 'Esc');
    await p.click('#btnA2hs');
    await p.mouse.click(8, 8);
    assert.strictEqual(await guide(p), null, '바깥을 누름');
    assert.ok(await p.$('#a2hsCard'), '카드는 그대로');
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });

  await t('홈 화면에 추가(안드로이드 크롬): 설치 창을 받으면 단추 하나로 → 수락하면 카드가 없어지고 다시 열어도 안 보임', async () => {
    const W = await open(browser, { url: BASE, ua: UA.chrome });
    const p = W.page;
    await fakePrompt(p, 'accepted');
    assert.strictEqual(await p.evaluate(() => window.__promptPrevented), true, '브라우저 자체 알림은 막음');
    assert.ok(await p.$('#a2hsCard'));
    await p.click('#btnA2hs');
    await p.waitForFunction(() => !document.querySelector('#a2hsCard'));
    assert.strictEqual(await p.evaluate(() => window.__prompted), 1);
    assert.strictEqual(await guide(p), null, '안내 창 없이 바로');
    assert.ok((await p.textContent('#toast')).includes('홈 화면에 추가하는 중'));
    assert.ok(await hideUntil(p) > Date.now() + 3000 * DAY);
    // 설치가 끝났다는 신호
    await p.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    assert.ok((await p.textContent('#toast')).includes('홈 화면에 추가했어요'));
    await p.click('.home-top .iconbtn');
    assert.ok((await p.textContent('#a2hsSet')).includes('홈 화면에 추가했어요'));
    assert.ok(!(await p.$('#setA2hs')));
    await p.reload();
    await p.waitForSelector('#home');
    assert.ok(!(await p.$('#a2hsCard')), '다시 열어도 카드 없음');
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });

  await t('홈 화면에 추가: 안내 창이 열린 뒤 설치 창이 오면 단추 하나로 바뀜, 거절하면 카드·안내는 그대로', async () => {
    const W = await open(browser, { url: BASE, ua: UA.chrome });
    const p = W.page;
    await p.click('#btnA2hs');
    assert.strictEqual((await guide(p)).steps.length, 3);
    await fakePrompt(p, 'dismissed');
    let g = await guide(p);
    assert.deepStrictEqual(g.btns, ['a2gInstall:홈 화면에 추가', 'a2gClose:나중에']);
    assert.strictEqual(g.steps.length, 0);
    assert.ok(g.lead.includes('바로 추가돼요'));
    await p.click('#a2gInstall');
    await p.waitForFunction(() => window.__prompted === 1);
    await p.waitForFunction(() => document.querySelectorAll('.a2g-steps li').length === 3);   // 설치 창은 한 번뿐 → 메뉴 순서로
    g = await guide(p);
    assert.deepStrictEqual(g.btns, ['a2gClose:닫기']);
    assert.ok(await p.$('#a2hsCard'));
    assert.strictEqual(await hideUntil(p), 0);
    await p.click('#a2gClose');
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });

  await t('홈 화면에 추가: × 로 닫으면 60일 숨김(다시 열어도 없음) → 설정 칸에서는 언제든 → 기한이 지나면 다시 보임', async () => {
    const W = await open(browser, { url: BASE, ua: UA.chrome });
    const p = W.page;
    await p.click('#btnA2hsX');
    assert.ok(!(await p.$('#a2hsCard')));
    assert.ok((await p.textContent('#toast')).includes('설정에서 언제든'));
    const until = await hideUntil(p);
    assert.ok(until > Date.now() + 59.9 * DAY && until < Date.now() + 60.1 * DAY);
    assert.ok(await p.$('#startToday'), '보던 화면은 그대로');
    await p.reload();
    await p.waitForSelector('#home');
    assert.ok(!(await p.$('#a2hsCard')));
    await p.click('.home-top .iconbtn');
    await p.click('#setA2hs');
    assert.strictEqual((await guide(p)).kind, 'android');
    // 다른 화면으로 가면 안내 창은 닫힘
    await p.evaluate(() => window.__speak.go('home', false));
    assert.strictEqual(await guide(p), null);
    await p.evaluate(k => localStorage.setItem(k, String(Date.now() - 1000)), A2HS_KEY);
    await p.reload();
    await p.waitForSelector('#home');
    assert.ok(await p.$('#a2hsCard'), '기한이 지나면 다시');
    // 연습 기록(store)에는 아무것도 남기지 않음
    assert.ok(!JSON.stringify(await p.evaluate(() => window.__speak.store)).includes('a2hs'));
    assert.deepStrictEqual(W.errors, []);
    await W.ctx.close();
  });

  await t('홈 화면에 추가(삼성 인터넷·아이폰): 그 브라우저의 메뉴 순서, 아이폰은 음성 인식 알림(기록이 있으면 기록 알림도)', async () => {
    const S = await open(browser, { url: BASE, ua: UA.samsung });
    await S.page.click('#btnA2hs');
    let g = await guide(S.page);
    assert.strictEqual(g.kind, 'samsung');
    assert.ok(g.steps[0].includes('≡') && g.steps[1].includes('현재 페이지 추가 → 홈 화면'), JSON.stringify(g.steps));
    assert.deepStrictEqual(S.errors, []);
    await S.ctx.close();
    const I = await open(browser, { url: BASE, ua: UA.iphone });
    const p = I.page;
    await p.click('#btnA2hs');
    g = await guide(p);
    assert.strictEqual(g.kind, 'ios');
    assert.ok(g.steps[1].includes('홈 화면에 추가') && g.steps[2].includes('오른쪽 위 추가'), JSON.stringify(g.steps));
    assert.ok(await p.$('.a2g-steps li:first-child .a2g-key[aria-label="공유"] svg'), '공유 그림');
    assert.ok(g.note.includes('음성 인식') && g.note.includes('Safari에서 열어') && !g.note.includes('기록을 따로'), g.note);
    await shot(p, 'v21-a2hs-ios');
    await p.click('#a2gClose');
    await p.evaluate(() => { const S = window.__speak; S.store.log[S.today()] = { said: 3, sec: 60, done: false }; S.save(); });
    await p.click('#btnA2hs');
    assert.ok((await guide(p)).note.includes('기록을 따로'));
    assert.deepStrictEqual(I.errors, []);
    await I.ctx.close();
  });

  await t('홈 화면에 추가: 음성 인식이 없는 안드로이드 브라우저에서는 크롬에서 추가하라고 알림', async () => {
    const F = await open(browser, { url: BASE, ua: UA.firefox, sr: false });
    await F.page.click('#btnA2hs');
    const g = await guide(F.page);
    assert.strictEqual(g.kind, 'android');
    assert.ok(g.note.includes('음성 인식') && g.note.includes('크롬에서'), g.note);
    assert.deepStrictEqual(F.errors, []);
    await F.ctx.close();
  });

  await t('홈 화면에 추가(카카오톡): 휴대폰 브라우저로 옮기는 주소 → 못 옮기면 2초 뒤 메뉴 안내·주소·주소 복사', async () => {
    const K = await open(browser, { url: BASE, ua: UA.kakao });
    const p = K.page;
    assert.ok((await p.textContent('#btnA2hs')).includes('카카오톡에서는 휴대폰 브라우저로 옮겨서'));
    await p.click('#btnA2hs');
    assert.strictEqual(await p.evaluate(() => window.__lastExternal), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(BASE + '?add=home'));
    assert.strictEqual(await guide(p), null, '바로 안내를 띄우지는 않음');
    await p.waitForSelector('.dlgbox', { timeout: 4000 });
    const g = await guide(p);
    assert.strictEqual(g.kind, 'inapp');
    assert.ok(g.lead.includes('카카오톡 안 화면에서는') && g.steps[1].includes('다른 브라우저로 열기'), JSON.stringify(g));
    assert.strictEqual(g.url, BASE);
    assert.deepStrictEqual(g.btns, ['a2gCopy:주소 복사', 'a2gClose:닫기']);
    await p.click('#a2gCopy');
    await p.waitForFunction(() => document.querySelector('#toast') && document.querySelector('#toast').classList.contains('on'));
    const toast = await p.textContent('#toast');
    assert.ok(toast.includes('주소를 복사했어요') || toast === BASE, toast);
    await shot(p, 'v21-a2hs-kakao');
    assert.deepStrictEqual(K.errors, []);
    await K.ctx.close();
  });

  await t('홈 화면에 추가: 다른 앱에서 옮겨 오면(?add=home) 바로 안내, 주소에서는 빠짐', async () => {
    const I = await open(browser, { url: BASE + '?add=home&openExternalBrowser=1', ua: UA.iphone });
    await I.page.waitForSelector('.dlgbox', { timeout: 3000 });
    assert.strictEqual((await guide(I.page)).kind, 'ios');
    assert.strictEqual(await I.page.evaluate(() => location.search), '');
    assert.strictEqual(await I.page.evaluate(() => location.href), BASE);
    assert.deepStrictEqual(I.errors, []);
    await I.ctx.close();
    // 설치 창을 주는 크롬이면 단추 하나로
    const C = await open(browser, { url: BASE + '?add=home', ua: UA.chrome });
    await fakePrompt(C.page, 'accepted');
    await C.page.waitForSelector('.dlgbox', { timeout: 3000 });
    assert.deepStrictEqual((await guide(C.page)).btns, ['a2gInstall:홈 화면에 추가', 'a2gClose:나중에']);
    await C.page.click('#a2gInstall');
    await C.page.waitForFunction(() => !document.querySelector('#a2hsCard'));
    assert.strictEqual(await guide(C.page), null);
    await C.ctx.close();
  });

  await t('홈 화면에 추가: 홈 화면 앱으로 열었으면 카드 없음, 설정 칸은 열려 있다고 알림', async () => {
    const H = await open(browser, { url: BASE, ua: UA.chrome, pre: "Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });" });
    assert.ok(!(await H.page.$('#a2hsCard')));
    await H.page.click('.home-top .iconbtn');
    assert.ok((await H.page.textContent('#a2hsSet')).includes('지금 홈 화면 앱으로 열려 있어요'));
    assert.ok(!(await H.page.$('#setA2hs')));
    assert.deepStrictEqual(H.errors, []);
    await H.ctx.close();
  });

  await t('홈 화면에 추가: 320px 넘침 없음(카드·안내 창·설정 칸), 어두운 화면', async () => {
    const N = await open(browser, { url: BASE, ua: UA.iphone, width: 320, height: 640, dark: true });
    const p = N.page;
    assert.ok(await noOverflow(p));
    await p.click('#btnA2hs');
    assert.ok(await noOverflow(p));
    const box = await p.evaluate(() => { const r = document.querySelector('.dlgbox').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= innerHeight]; });
    assert.deepStrictEqual(box, [true, true, true, true]);
    await shot(p, 'v21-a2hs-320-dark');
    await p.click('#a2gClose');
    await p.click('.home-top .iconbtn');
    assert.ok(await noOverflow(p));
    assert.deepStrictEqual(N.errors, []);
    await N.ctx.close();
  });

  await t('쪽 오류 없음(파일 판)', async () => { assert.deepStrictEqual(A.errors, []); });
  await A.ctx.close();
  await browser.close();
  console.log(fails ? `\n${fails} 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
