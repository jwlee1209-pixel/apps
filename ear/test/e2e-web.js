// 웹 주소 판(설치형 앱)과 파일 판: /apps/ 아래 chego·ppt 와 나란히, manifest·서비스 워커·오프라인,
// Claude 기능 없이 동작, 기록 파일 저장·불러오기. 먼저 node build.js --pages ../docs/ear
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { routeFonts } = require('../tools/fonts');
const { ok, eq, sleep, done, ROOT, SHOTS, SPEECH_MOCK } = require('./common');

const DOCS = path.resolve(ROOT, '..', 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!p.startsWith('/apps/')) { rsp.writeHead(404); return rsp.end(); }
      p = p.slice('/apps'.length);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(DOCS, p);
      if (!file.startsWith(DOCS) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { rsp.writeHead(404); return rsp.end('없음'); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      rsp.end(fs.readFileSync(file));
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

(async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/apps/`;
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await routeFonts(ctx);
  await ctx.addInitScript(SPEECH_MOCK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push('console: ' + m.text()); });

  console.log('앱 모음 첫 화면');
  await page.goto(base);
  ok(await page.$('a[href="ear/"] img[src="ear/icon-192.png"]') != null, '영어 귀 트기 링크와 아이콘');
  ok(!(await page.$('link[rel="manifest"]')), '첫 화면은 설치형 앱이 아님');

  console.log('설치형 앱');
  await page.goto(base + 'ear/');
  await page.waitForSelector('.go');
  eq(await page.title(), '영어 귀 트기', '제목');
  eq(await page.$eval('link[rel="manifest"]', l => l.getAttribute('href')), 'manifest.json', 'manifest 연결');
  const man = await (await page.request.get(base + 'ear/manifest.json')).json();
  eq([man.id, man.start_url, man.scope, man.display, man.theme_color], ['/apps/ear/', './', './', 'standalone', '#2638C9'], 'manifest 내용');
  for (const ic of man.icons) eq((await page.request.get(base + 'ear/' + ic.src)).status(), 200, `아이콘 ${ic.src}`);
  const scope = await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.scope));
  eq(scope, base + 'ear/', '서비스 워커 범위는 ear/ 폴더만');
  await page.reload(); await page.waitForSelector('.go');
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), '서비스 워커가 화면을 맡음');
  ok((await page.textContent('.foot')).includes(`v${pkg.appVersion}`), `판 번호 v${pkg.appVersion}`);
  ok((await page.textContent('.foot')).includes('이 브라우저에 저장'), '기록은 이 브라우저');
  ok(!(await page.isVisible('.mode:has-text("새 지문 만들기")')), 'Claude 기능(새 지문 만들기)은 없음');
  const safe = await page.evaluate(() => getComputedStyle(document.documentElement).paddingTop);
  eq(safe, '0px', '노치 여백 규칙(노치 없는 화면은 0)');

  console.log('인터넷 없이');
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('.go');
  ok(true, '오프라인에서도 열림');
  await page.click('.mode:has-text("소리 구별")');
  await page.click('button:has-text("시작")');
  await page.waitForSelector('.choice');
  for (let i = 0; i < 16; i++) { await page.keyboard.press(i % 4 ? '1' : '2'); await page.keyboard.press('Enter'); await sleep(15); }
  await page.waitForSelector('.seg');
  ok(await page.evaluate(() => Object.values(window.__ear.S.pairs).reduce((a, x) => a + x.n, 0) === 16), '오프라인 연습 16문항 기록');
  await ctx.setOffline(false);
  await page.click('.x');

  console.log('기록 파일로 저장·불러오기');
  await page.click('.mode:has-text("설정")');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("기록 파일로 저장")')]);
  ok(/^영어귀트기_기록_\d{8}\.json$/.test(dl.suggestedFilename()), `파일 이름 ${dl.suggestedFilename()}`);
  const saved = path.join(SHOTS, 'records.json');
  await dl.saveAs(saved);
  const rec = JSON.parse(fs.readFileSync(saved, 'utf8'));
  eq(Object.values(rec.pairs).reduce((a, x) => a + x.n, 0), 16, '저장한 파일에 소리 구별 기록');
  await page.click('button:has-text("기록 모두 지우기")'); await page.click('button:has-text("정말")');
  eq(await page.evaluate(() => Object.keys(window.__ear.S.pairs).length), 0, '지움');
  const bad = path.join(SHOTS, 'not-records.json');
  fs.writeFileSync(bad, '{"hello":1}');
  await page.setInputFiles('input[type=file]', bad);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('기록 파일이 아닙니다'));
  ok(true, '다른 파일은 거절');
  await page.setInputFiles('input[type=file]', saved);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('합쳤습니다'));
  eq(await page.evaluate(() => Object.values(window.__ear.S.pairs).reduce((a, x) => a + x.n, 0)), 16, '불러와 합침');
  await page.screenshot({ path: path.join(SHOTS, 'web-settings.png'), fullPage: true });
  eq(errors, [], '페이지 오류 없음');
  await browser.close();
  srv.close();

  console.log('파일 판');
  const file = path.join(ROOT, 'dist', `영어귀트기_v${pkg.appVersion}.html`);
  const b2 = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const c2 = await b2.newContext({ viewport: { width: 1280, height: 860 } });
  await routeFonts(c2);
  await c2.addInitScript(SPEECH_MOCK);
  const p2 = await c2.newPage();
  const e2 = [];
  p2.on('pageerror', e => e2.push(e.message));
  await p2.goto('file://' + file);
  await p2.waitForSelector('.go');
  ok(!(await p2.$('link[rel="manifest"]')), '파일 판은 설치형 앱 장치 없음');
  await p2.click('.go');
  await p2.waitForSelector('.choice');
  ok(true, '파일 판으로 훈련 시작');
  eq(e2, [], '페이지 오류 없음');
  await b2.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
