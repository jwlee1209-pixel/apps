// 설치형 앱 시험: apps 저장소의 docs 를 /apps/ 아래로 내주고(실제 주소와 같은 꼴)
//  · /apps/ 첫 화면은 앱이 아님(manifest·서비스 워커 없음) → 안의 앱이 각각 따로 설치됨
//  · /apps/chego/ 설치 가능(크롬 판정)·아이콘·서비스 워커 범위, 인터넷 끊겨도 열림·기록 유지
//  · /apps/ppt/ 와 서로 건드리지 않음(범위·캐시)
//  · 좁은 화면(360 px)에서 옆으로 넘치지 않음
// 먼저: node build.js --pages ../docs/chego, (pptedit) node build.js 1.3 --id /apps/ppt/ --pages <apps>/docs/ppt
const { chromium, devices } = require('playwright');
const path = require('path'), assert = require('assert'), fs = require('fs');
const { serve } = require('./lib');
const DOCS = path.join(__dirname, '..', '..', 'docs');
const OUT = path.join(__dirname, 'out');
const VER = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).appVersion;
fs.mkdirSync(OUT, { recursive: true });
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓', m); };

(async () => {
  if (!fs.existsSync(path.join(DOCS, 'chego', 'index.html'))) throw new Error('docs/chego 가 없습니다: node build.js --pages ../docs/chego');
  const srv = await serve(DOCS, '/apps/');
  const B = srv.url + '/apps/';
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);

  console.log('1. /apps/ 첫 화면');
  await page.goto(B);
  ok(await page.title() === '앱 모음', '제목: 앱 모음');
  ok(await page.$('link[rel=manifest]') === null, '첫 화면은 설치형 앱이 아님(manifest 없음)');
  const links = await page.$$eval('main a', as => as.map(a => a.getAttribute('href')));
  ok(links.join(' ') === 'chego/ ppt/ ../nav/', '앱 링크: ' + links.join(', '));
  for (const im of ['chego/icon-192.png', 'ppt/icon-192.png']) ok((await page.request.get(B + im)).ok(), '아이콘 있음: ' + im);

  console.log('2. 체고 측정기: 설치 가능·서비스 워커');
  await page.click('a[href="chego/"]');
  await page.waitForFunction(() => window.__chego);
  ok(await page.title() === '체고 측정기', '제목: 체고 측정기');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => window.__chego);
  const ctl = await page.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL);
  ok(ctl === B + 'chego/sw.js', '서비스 워커가 이 화면을 맡음: ' + ctl);
  const reg = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope);
  ok(reg === B + 'chego/', '서비스 워커 범위 = /apps/chego/');
  const man = await cdp.send('Page.getAppManifest');
  ok(man.errors.length === 0, 'manifest 오류 없음');
  const m = JSON.parse(man.data);
  ok(m.id === '/apps/chego/' && m.scope === './' && m.start_url === './' && m.display === 'standalone', 'manifest: id /apps/chego/, 범위 ./, 단독 창');
  const inst = await cdp.send('Page.getInstallabilityErrors');
  ok(inst.installabilityErrors.length === 0, '설치 가능(크롬 판정)' + (inst.installabilityErrors.length ? ': ' + inst.installabilityErrors.map(e => e.errorId).join(', ') : ''));
  for (const ic of m.icons) {
    const sz = await page.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); return im.naturalWidth + 'x' + im.naturalHeight; }, ic.src);
    ok(sz === ic.sizes, `아이콘 ${ic.src} ${sz} (${ic.purpose})`);
  }
  const caches1 = await page.evaluate(async () => caches.keys());
  ok(caches1.length === 1 && caches1[0] === 'chego-v' + VER, '캐시: ' + caches1.join(', '));

  console.log('3. 기록을 넣고 인터넷을 끊은 뒤 다시 열기');
  await page.click('#wManual');
  await page.fill('#svName', '라온');
  await page.fill('#svCm', '161.3');
  await page.click('#svOk');
  await page.waitForFunction(() => document.querySelector('#hName').textContent === '라온');
  srv.offline = true;
  await page.goto(B + 'chego/?from=home');   // 같은 주소로 가면 새로 고침처럼 보던 화면(말 화면)을 되살리므로 주소를 달리함
  await page.waitForFunction(() => window.__chego && document.querySelectorAll('#herd li').length === 1);
  ok(/라온/.test(await page.textContent('#herd')) && /161\.3/.test(await page.textContent('#herd')), '인터넷 없이 열리고 기록이 그대로');
  srv.offline = false;

  console.log('4. PPT 편집기(옆 앱)와 서로 건드리지 않음');
  await page.goto(B + 'ppt/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const ctl2 = await page.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL);
  ok(ctl2 === B + 'ppt/sw.js', 'PPT 편집기는 자기 서비스 워커: ' + ctl2);
  const man2 = JSON.parse((await cdp.send('Page.getAppManifest')).data);
  ok(man2.id === '/apps/ppt/', 'PPT 편집기 id /apps/ppt/');
  ok(man2.share_target.params.files[0].accept.every(a => /^[a-z]+\/[a-z0-9.+-]+$/i.test(a)), 'PPT 편집기 공유 받기 형식은 MIME 만');
  const inst2 = await cdp.send('Page.getInstallabilityErrors');
  ok(inst2.installabilityErrors.length === 0, 'PPT 편집기도 따로 설치 가능');
  const keys = await page.evaluate(async () => caches.keys());
  ok(keys.includes('chego-v' + VER) && keys.some(k => /^pptedit-v/.test(k)), '두 앱의 캐시가 함께 있음: ' + keys.join(', '));
  const regs = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope).sort());
  ok(regs.join(' ') === `${B}chego/ ${B}ppt/`, '서비스 워커 두 개, 범위가 겹치지 않음');
  await page.goto(B + 'chego/');
  await page.waitForFunction(() => window.__chego);
  ok((await page.evaluate(() => navigator.serviceWorker.controller.scriptURL)) === B + 'chego/sw.js', '다시 체고 측정기: 자기 서비스 워커');

  console.log('5. 좁은 화면(360 px)·가로 화면');
  const small = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p3 = await small.newPage();
  await p3.goto(B + 'chego/');
  await p3.waitForFunction(() => window.__chego);
  await p3.evaluate(async () => {
    const { DB } = window.__chego;
    const a = await DB.addHorse('아주아주긴이름을가진말이름열두자');
    for (const [d, c] of [['2026-03-01', 148.2], ['2026-06-01', 152.9], ['2026-09-01', 156.0]]) await DB.addRecord({ horseId: a.id, date: d, cm: c, method: 'ar', samples: [c - 0.2, c, c + 0.3], memo: '고무 매트 바닥, 편자 새로 신음 — 긴 메모가 줄바꿈되는지 확인' });
  });
  const over = async label => {
    const w = await p3.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(w <= 0, `${label}: 옆으로 넘치지 않음`);
  };
  for (const [label, act] of [
    ['첫 화면', async () => { await p3.reload(); await p3.waitForFunction(() => document.querySelectorAll('#herd li').length === 1); }],
    ['말 화면', async () => { await p3.click('.horse-row'); await p3.waitForFunction(() => !document.querySelector('#hChart').hidden); }],
    ['저장 창', async () => { await p3.click('#hManual'); await p3.waitForSelector('#dlgSave[open]'); }],
    ['사진 준비', async () => { await p3.click('#svCancel'); await p3.waitForFunction(() => !(history.state && history.state.dlg)); await p3.goBack(); await p3.click('#wPhoto'); }],
    ['도움말', async () => { await p3.goBack(); await p3.click('#bHelp'); }],
    ['설정', async () => { await p3.goBack(); await p3.click('#bSettings'); }],
  ]) { await act(); await p3.waitForTimeout(150); await over(label); await p3.screenshot({ path: path.join(OUT, `narrow-${label}.png`), fullPage: true }); }
  await p3.setViewportSize({ width: 740, height: 360 });
  await p3.goBack();
  await p3.waitForTimeout(200);
  await over('가로 화면');
  await small.close();

  ok(errs.length === 0, '오류 없음' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await browser.close();
  srv.close();
  console.log(`e2e-app: ${n}개 확인 통과`);
})().catch(e => { console.error(e); process.exit(1); });
