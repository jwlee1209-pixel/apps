// 파일 찾기 화면 시험(Playwright): node test/e2e.js
//  A. 파일 판(file://): 폴더 올리기(<input webkitdirectory>)로 고른 폴더 → 확장자 칩·수, 찾기(대소문자·단어·정규식·문구/모두/하나라도·이름만),
//     인코딩(UTF-8 BOM·UTF-16·CP949), 바이너리·큰 파일·건너뛸 폴더, 고친 때, 앞뒤 줄, 파일 보기(이전·다음·F3·Esc·아주 긴 파일),
//     CSV, 실제 위치·경로, 정규식 오류, 폴더 빼기, 좁은 화면(전체 화면 보기·뒤로 가기)·어두운 화면, 작업자 없이(화면 쪽에서) 찾기
//  B. 웹 판(https, 서비스 워커): 진짜 폴더 손잡이(OPFS) → 한글 경로, 고친 파일·새 파일(다른 창 다녀오면 다시 읽기), 다시 열면 최근 폴더 저절로,
//     최근 폴더 목록에서 다시 열기, 경로 복사(클립보드), 인터넷 끊고 다시 열기
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const FX = require('./fixtures');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(__dirname, '..', 'dist', `파일찾기_v${pkg.appVersion}.html`);
const WEB = path.join(__dirname, '..', 'dist', 'web', 'filefind');
const BASE = 'https://jwlee1209-pixel.github.io/apps/filefind/';
const FIXDIR = FX.make(path.join(OUT, 'fixture', 'analysis'), { ascii: true });
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message.split('\n').slice(0, 6).join(' | ')); } };

// persist: 디스크에 프로필을 둔 브라우저(이 환경의 시크릿 창은 OPFS 손잡이를 IndexedDB 에 넣으면 멈춘다)
async function open(browser, { width = 1280, height = 860, dark = false, url = FILE, init = null, perms = [], persist = null } = {}) {
  const copt = { viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', acceptDownloads: true };
  let ctx;
  if (persist) { fs.rmSync(persist, { recursive: true, force: true }); ctx = await chromium.launchPersistentContext(persist, copt); }
  else ctx = await browser.newContext(copt);
  if (perms.length) await ctx.grantPermissions(perms, { origin: 'https://jwlee1209-pixel.github.io' });
  if (url.startsWith('https:')) {
    await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/filefind\/.*/, r => {
      if (ctx.__offline) return r.abort('internetdisconnected');
      const f = new URL(r.request().url()).pathname.replace('/apps/filefind/', '') || 'index.html';
      const fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      const type = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'application/javascript', png: 'image/png' }[f.split('.').pop()] || 'application/octet-stream';
      r.fulfill({ status: 200, headers: { 'content-type': type }, body: fs.readFileSync(fp) });
    });
  }
  if (init) await ctx.addInitScript(init);
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__ff);
  return { ctx, page, errors };
}
// 무엇을 한 뒤 새 찾기가 끝날 때까지
async function act(page, fn, timeout = 15000) {
  const g0 = await page.evaluate(() => window.__ff.S.gen);
  await fn();
  await page.waitForFunction(g => { const S = window.__ff.S; return S.gen > g && S.R && S.R.gen === S.gen && S.R.state === 'done'; }, g0, { timeout });
}
const search = (page, text) => act(page, () => page.fill('#q', text));
const hitList = page => page.evaluate(() => window.__ff.sortedHits().map(x => x.e.path));
const hitMap = page => page.evaluate(() => Object.fromEntries(window.__ff.sortedHits().map(x => [x.e.path, { n: x.count, enc: x.e.enc || '', rows: (x.rows || []).map(r => [r.n, !!r.r]) }])));
const status = page => page.textContent('#status');
const chip = (page, label) => page.locator('#chips .chip').filter({ has: page.locator(`span:text-is("${label}")`) });
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const sameSet = (a, b, msg) => assert.deepStrictEqual([...a].sort(), [...b].sort(), msg);

(async () => {
  const browser = await chromium.launch();

  console.log('A. 파일 판 — 폴더 올리기');
  {
    const { ctx, page, errors } = await open(browser);
    await t('첫 화면: 폴더 고르기·안내', async () => {
      assert.ok(await page.isVisible('text=찾을 폴더를 고르세요'));
      assert.ok(await page.isVisible('.empty >> text=폴더 고르기'));
      assert.ok(await page.isVisible('text=파일은 이 컴퓨터 안에서만 읽습니다'));
      assert.strictEqual(await page.evaluate(() => window.__ff.Pool.mode), 'worker');
      await page.screenshot({ path: path.join(OUT, 'a0-first.png') });
    });
    await t('폴더 고르기 → 확장자별 수, 건너뛸 폴더 빼고, 고른 확장자 목록', async () => {
      await act(page, () => page.setInputFiles('#dirInput', FIXDIR));
      assert.strictEqual(await page.textContent('.root .root__name'), 'analysis');
      const n = async l => (await chip(page, l).locator('.chip__n').textContent().catch(() => '0')).trim();
      assert.deepStrictEqual([await n('txt'), await n('sql'), await n('R'), await n('Rmd'), await n('py'), await n('log')], ['4', '3', '3', '1', '1', '1']);
      assert.match(await status(page), /고른 확장자 파일 11개/);
      const all = await hitList(page);
      assert.ok(!all.some(p => p.includes('node_modules') || p.includes('.git')), all.join(','));
    });
    await t('read_csv: 이름과 내용, 문구 그대로', async () => {
      await search(page, 'read_csv');
      const m = await hitMap(page);
      sameSet(Object.keys(m), ['notes.txt', 'old/archive.txt', 'R/load_data.R', 'R/model.r', 'R/report.Rmd', 'reports/2026_q2.txt']);
      assert.strictEqual(m['R/load_data.R'].n, 2);
      assert.deepStrictEqual(m['R/load_data.R'].rows, [[4, true], [7, true]]);
      assert.match(await status(page), /고른 확장자 파일 11개 중 6개에서 7곳/);
      const sk = await page.evaluate(() => window.__ff.S.R.skipped.map(s => s.e.path + ':' + s.why));
      assert.deepStrictEqual(sk, ['data.bin.txt:글자 파일이 아님']);
      // 형광펜: 결과의 mark, 찾을 문자열 칸 뒤 mark
      assert.strictEqual(await page.locator('.hits mark').first().textContent(), 'read_csv');
      assert.strictEqual(await page.textContent('.qmirror mark'), 'read_csv');
      await page.screenshot({ path: path.join(OUT, 'a1-results.png') });
    });
    await t('긴 줄은 찾은 곳 둘레만(앞뒤 …)', async () => {
      const r = await page.evaluate(() => window.__ff.S.R.hits.find(x => x.e.path === 'notes.txt').rows[0]);
      assert.ok(r.a && r.b && r.t.length === 240 && r.t.slice(r.r[0][0], r.r[0][1]) === 'read_csv', JSON.stringify(r).slice(0, 200));
    });
    await t('단어 단위: read_csv2 는 빠짐', async () => {
      await act(page, () => page.click('#optWord'));
      assert.ok(!(await hitList(page)).includes('R/model.r'));
      assert.strictEqual((await hitList(page)).length, 5);
      await act(page, () => page.click('#optWord'));
    });
    await t('대소문자 구분: READ_CSV 는 없음 → 도움말', async () => {
      await act(page, () => page.click('#optCase'));
      await search(page, 'READ_CSV');
      assert.strictEqual((await hitList(page)).length, 0);
      assert.ok(await page.isVisible('.none >> text=대소문자 구분(Aa)을 끄면'));
      await search(page, 'SELECT');
      sameSet(await hitList(page), ['sql/customers.sql', 'sql/orders.SQL', 'sql/legacy/join.sql']);
      await search(page, 'select');
      assert.strictEqual((await hitList(page)).length, 0);
      await act(page, () => page.click('#optCase'));
    });
    await t('정규식: read[._]csv → CP949 파일의 read.csv 도', async () => {
      await act(page, () => page.click('#optRe'));
      await search(page, 'read[._]csv');
      const m = await hitMap(page);
      assert.ok(m['R/old_script.R'] && m['R/old_script.R'].enc === 'EUC-KR', JSON.stringify(m['R/old_script.R']));
      await search(page, '^\\s+region');
      sameSet(await hitList(page), ['R/load_data.R']);
    });
    await t('정규식 오류는 칸 아래에', async () => {
      await page.fill('#q', 'read_csv(');
      await page.waitForSelector('#qerr:not([hidden])');
      assert.match(await page.textContent('#qerr'), /정규식이 올바르지 않습니다/);
      assert.ok(await page.$('.qbox.is-bad'));
      await act(page, () => page.click('#optRe'));   // 정규식 끄면 글자 그대로 read_csv( 를 찾는다
      assert.ok(await page.isHidden('#qerr'));
      sameSet(await hitList(page), ['R/load_data.R', 'R/report.Rmd']);
    });
    await t('한글: UTF-8·UTF-16(BOM)·CP949(확장 글자 똠)', async () => {
      await search(page, '고객');
      const m = await hitMap(page);
      sameSet(Object.keys(m), ['R/old_script.R', 'R/report.Rmd', 'sql/customers.sql']);
      assert.strictEqual(m['sql/customers.sql'].enc, 'UTF-16');
      assert.strictEqual(m['R/old_script.R'].enc, 'EUC-KR');
      assert.ok(await page.isVisible('.f__enc:text-is("EUC-KR")'));
      await search(page, '똠방각하');
      sameSet(await hitList(page), ['R/old_script.R']);
    });
    await t('이름만: load', async () => {
      await act(page, () => page.click('#segScope .seg__b:text-is("이름만")'));
      await search(page, 'load');
      sameSet(await hitList(page), ['R/load_data.R']);
      assert.strictEqual(await page.textContent('.f__file mark'), 'load');
      await act(page, () => page.click('#segScope .seg__b:text-is("이름과 내용")'));
    });
    await t('낱말 모두(빼기 -report)·낱말 하나라도', async () => {
      await act(page, () => page.click('#segMode .seg__b:text-is("낱말 모두")'));
      await search(page, 'sales -report');
      sameSet(await hitList(page), ['R/load_data.R', 'R/model.r', 'notes.txt']);
      assert.strictEqual(await page.locator('.qmirror .neg').textContent(), '-report');
      await act(page, () => page.click('#segMode .seg__b:text-is("낱말 하나라도")'));
      await search(page, 'phone orders');
      sameSet(await hitList(page), ['sql/customers.sql', 'sql/orders.SQL', 'sql/legacy/join.sql']);
      await search(page, '"LEFT JOIN" -orders');
      assert.strictEqual((await hitList(page)).length, 0);
      await act(page, () => page.click('#segMode .seg__b:text-is("문구 그대로")'));
    });
    await t('확장자 더하기: py·log(4만 줄 끝)', async () => {
      await search(page, 'read_csv');
      await act(page, () => chip(page, 'py').click());
      await act(page, () => chip(page, 'log').click());
      const m = await hitMap(page);
      assert.ok(m['script.py'], 'py');
      assert.deepStrictEqual(m['big.log'].rows, [[40001, true]]);
      assert.strictEqual(await chip(page, 'py').getAttribute('aria-pressed'), 'true');
    });
    await t('직접 넣은 확장자(쉼표로 여럿·바이너리는 안 됨)', async () => {
      await page.click('#chips .chip--act:has-text("직접")');
      await page.fill('.chipin', '.lst, png');
      await act(page, () => page.press('.chipin', 'Enter'));
      assert.ok(await chip(page, 'lst').count());
      assert.strictEqual(await chip(page, 'png').count(), 0);
      assert.match(await page.textContent('#toast'), /png: 그림·문서·압축/);
      await act(page, () => page.click('#chips .chipgrp .chip__x'));
      assert.strictEqual(await chip(page, 'lst').count(), 0);
    });
    await t('크기 한도(설정 1MB) → 큰 파일 건너뜀', async () => {
      await page.click('#btnSet');
      await page.selectOption('#setMax', '1');
      await act(page, () => page.click('.dlg__foot .btn--pri'));
      assert.ok(!(await hitList(page)).includes('big.log'));
      const sk = await page.evaluate(() => window.__ff.S.R.skipped.map(s => s.e.path + ':' + s.why));
      assert.ok(sk.includes('big.log:설정한 크기보다 큼'), sk.join(','));
      await page.click('.skipped summary');
      assert.ok(await page.isVisible('.skipped >> text=파일 크기 한도(1MB)'));
      await page.click('#btnSet');
      await page.selectOption('#setMax', '20');
      await act(page, () => page.click('.dlg__foot .btn--pri'));
      assert.ok((await hitList(page)).includes('big.log'));
    });
    await t('모든 파일: 그림은 건너뛰고 바이너리는 가려냄', async () => {
      await act(page, () => page.click('#chips .chip--all'));
      const m = await hitMap(page);
      assert.ok(m['script.py'] && m['big.log'] && !m['image.png']);
      assert.ok(await page.$('#chips .chip.is-muted'));
      await act(page, () => page.click('#chips .chip--all'));
      await act(page, () => chip(page, 'py').click());
      await act(page, () => chip(page, 'log').click());
    });
    await t('고친 때: 1년 안 → 오래된 파일 빠짐', async () => {
      const mt = await page.evaluate(() => window.__ff.S.R.hits.find(x => x.e.path === 'old/archive.txt').e.mtime);
      assert.ok(Date.now() - mt > 600 * 86400000, '파일 시각이 옛날이 아님: ' + new Date(mt).toISOString());
      await act(page, () => page.selectOption('#since', '365'));
      assert.ok(!(await hitList(page)).includes('old/archive.txt'));
      assert.match(await status(page), /1년 안에 고친 파일만/);
      await act(page, () => page.selectOption('#since', '0'));
    });
    await t('앞뒤 1줄', async () => {
      await act(page, () => page.selectOption('#ctx', '1'));
      const m = await hitMap(page);
      assert.deepStrictEqual(m['R/load_data.R'].rows, [[3, false], [4, true], [5, false], [6, false], [7, true], [8, false]]);
      assert.ok(await page.$('.row.is-ctx'));
      await act(page, () => page.selectOption('#ctx', '0'));
    });
    await t('파일 보기: 찾은 줄에서 열기 → 다음·이전(F3) → Esc', async () => {
      await page.click('.hits .f:has(.f__file:text-is("load_data.R")) .row >> nth=1');
      await page.waitForSelector('#viewer .code mark.is-cur');
      assert.strictEqual(await page.textContent('.vh__pos'), '2 / 2곳');
      assert.strictEqual(await page.getAttribute('#viewer .l.is-at', 'data-n'), '7');
      await page.keyboard.press('F3');
      assert.strictEqual(await page.textContent('.vh__pos'), '1 / 2곳');
      await page.keyboard.press('Shift+F3');
      assert.strictEqual(await page.textContent('.vh__pos'), '2 / 2곳');
      assert.ok(await page.$('.hits .f.is-viewing'));
      assert.match(await page.textContent('.vh__meta'), /UTF-8/);
      await page.screenshot({ path: path.join(OUT, 'a2-viewer.png') });
      await page.keyboard.press('Escape');
      assert.ok(await page.isHidden('#viewer'));
    });
    await t('아주 긴 파일(4만 줄)은 보이는 줄만 그리고 그 줄로', async () => {
      await act(page, () => chip(page, 'log').click());
      await page.click('.hits .f:has(.f__file:text-is("big.log")) .row');
      await page.waitForSelector('#viewer .l[data-n="40001"] mark.is-cur');
      const n = await page.locator('#viewer .l').count();
      assert.ok(n < 600, '그린 줄 ' + n);
      assert.ok(await page.isDisabled('.vh__wrap'));
      await page.click('.vh__close');
      await act(page, () => chip(page, 'log').click());
    });
    await t('CSV 저장: 저장 창(showSaveFilePicker)에 BOM·머리·줄', async () => {
      await page.evaluate(() => {
        window.showSaveFilePicker = async o => ({ name: o.suggestedName, createWritable: async () => ({ write: async b => { window.__saved = { name: o.suggestedName, bytes: [...new Uint8Array(await b.arrayBuffer())] }; }, close: async () => {} }) });
      });
      await page.click('.tools button:has-text("CSV 저장")');
      await page.waitForFunction(() => window.__saved);
      const { name, bytes } = await page.evaluate(() => window.__saved);
      assert.deepStrictEqual(bytes.slice(0, 3), [0xEF, 0xBB, 0xBF], 'BOM');
      const text = Buffer.from(bytes.slice(3)).toString('utf8');
      assert.ok(text.startsWith('폴더,경로,파일,줄,내용'), text.slice(0, 40));
      assert.ok(text.includes('analysis,R/,load_data.R,4,"sales <- read_csv(""data/sales.csv"")"'), text.split('\n').slice(0, 5).join(' / '));
      assert.match(name, /^파일찾기_결과_\d{12}\.csv$/);
      assert.match(await page.textContent('#toast'), /저장했습니다: 파일찾기_결과_/);
    });
    await t('폴더의 실제 위치 → 전체 경로', async () => {
      await page.click('.root .root__main');
      await page.fill('#realPath', 'D:\\자료\\analysis\\');
      await page.click('.dlg__foot .btn--pri');
      await page.waitForSelector('#dlg', { state: 'hidden' });
      const fp = await page.evaluate(() => window.__ff.fullPath(window.__ff.S.R.hits.find(x => x.e.path === 'R/load_data.R').e));
      assert.strictEqual(fp, 'D:\\자료\\analysis\\R\\load_data.R');
      assert.match(await page.getAttribute('.root .root__main', 'title'), /D:\\자료\\analysis/);
    });
    await t('찾을 문자열을 지우면 고른 확장자 파일 목록', async () => {
      await search(page, '');
      assert.match(await status(page), /^고른 확장자 파일 11개$/);
    });
    await t('어두운 화면·넘침 없음', async () => {
      await search(page, 'read_csv');
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.screenshot({ path: path.join(OUT, 'a3-dark.png') });
      assert.ok(await noOverflow(page));
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.strictEqual(bg, 'rgb(14, 18, 21)');
      await page.emulateMedia({ colorScheme: 'light' });
    });
    await t('폴더 빼기 → 첫 화면', async () => {
      await page.click('.root .root__x');
      assert.ok(await page.isVisible('text=찾을 폴더를 고르세요'));
    });
    await t('오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  console.log('A2. 좁은 화면·작업자 없이');
  {
    const { ctx, page, errors } = await open(browser, { width: 390, height: 844, init: () => { window.Worker = undefined; } });
    await t('작업자 없이도 찾기', async () => {
      assert.strictEqual(await page.evaluate(() => window.__ff.Pool.mode), 'inline');
      await act(page, () => page.setInputFiles('#dirInput', FIXDIR));
      await search(page, 'read_csv');
      assert.strictEqual((await hitList(page)).length, 6);
      assert.ok(await noOverflow(page));
      await page.screenshot({ path: path.join(OUT, 'a4-phone.png') });
    });
    await t('좁은 화면: 파일 보기는 전체 화면, 뒤로 가기로 닫기', async () => {
      await page.click('.hits .f .f__name >> nth=2');
      await page.waitForSelector('#viewer .code mark.is-cur');
      const box = await page.locator('#viewer').boundingBox();
      assert.ok(box.width === 390 && box.height === 844, JSON.stringify(box));
      await page.screenshot({ path: path.join(OUT, 'a5-phone-viewer.png') });
      await page.goBack();
      await page.waitForSelector('#viewer', { state: 'hidden' });
      assert.ok(await noOverflow(page));
    });
    await t('320px 넘침 없음', async () => {
      await page.setViewportSize({ width: 320, height: 700 });
      assert.ok(await noOverflow(page));
      await page.screenshot({ path: path.join(OUT, 'a6-320.png') });
    });
    await t('오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  console.log('A3. 한글 이름 폴더·파일(가짜 폴더 손잡이)');
  {
    const { ctx, page, errors } = await open(browser);
    await t('한글 폴더·파일 이름으로 찾고, 보고, 경로 복사', async () => {
      await page.evaluate(() => {
        const file = (name, text) => { const f = new File([text], name, { lastModified: Date.now() - 3600e3 }); return { kind: 'file', name, getFile: async () => f }; };
        const dir = (name, tree) => ({
          kind: 'directory', name,
          async *entries() { for (const [k, v] of Object.entries(tree)) yield [k, typeof v === 'string' ? file(k, v) : dir(k, v)]; },
          isSameEntry: async o => o && o.name === name,
        });
        window.showDirectoryPicker = async () => dir('자료', { '보고서': { '2026_분기.txt': '분기별 매출\nread_csv 로 정리\n' }, '메모.txt': 'read_csv 정리', 'R': { '분석.R': 'x <- read_csv("가.csv")\n' }, '.Rproj.user': { 'x.R': 'read_csv' } });
      });
      await act(page, () => page.click('.empty .btn--pri'));
      assert.strictEqual(await page.textContent('.root .root__name'), '자료');
      await search(page, 'read_csv');
      sameSet(await hitList(page), ['보고서/2026_분기.txt', '메모.txt', 'R/분석.R']);
      await page.click('.hits .f:has(.f__file:text-is("2026_분기.txt")) .row');
      await page.waitForSelector('#viewer .l[data-n="2"] mark.is-cur');
      assert.strictEqual(await page.evaluate(() => window.__ff.fullPath(window.__ff.S.V.e)), '자료/보고서/2026_분기.txt');
      await page.screenshot({ path: path.join(OUT, 'a7-korean.png') });
      await page.keyboard.press('Escape');
    });
    await t('파일 끌어다 놓기 → 폴더가 하나 더', async () => {
      await page.evaluate(() => {
        const dt = new DataTransfer();
        dt.items.add(new File(['x <- read_csv("dropped.csv")\n'], 'dropped.R'));
        window.__dt = dt;
        window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
      });
      assert.ok(await page.isVisible('.dropover'));
      await act(page, () => page.evaluate(() => window.dispatchEvent(new DragEvent('drop', { dataTransfer: window.__dt, bubbles: true, cancelable: true }))));
      assert.ok(await page.isHidden('.dropover'));
      assert.deepStrictEqual(await page.$$eval('.root .root__name', els => els.map(e => e.textContent)), ['자료', '끌어 놓은 파일 1개']);
      assert.ok((await hitList(page)).includes('dropped.R'));
      assert.ok(await page.isVisible('.f__dir:text-is("끌어 놓은 파일 1개/")'));
    });
    await t('오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  console.log('A4. 아주 느린 정규식');
  {
    const { ctx, page, errors } = await open(browser);
    await page.evaluate(() => {
      const file = (name, text) => { const f = new File([text], name); return { kind: 'file', name, getFile: async () => f }; };
      const tree = { 'slow.txt': 'a'.repeat(30) + 'b\n', 'ok.txt': 'hello abc\n' };
      for (let i = 0; i < 6; i++) tree[`more${i}.txt`] = 'hello ' + i + '\n';
      window.showDirectoryPicker = async () => ({ kind: 'directory', name: 'slow', async *entries() { for (const [k, v] of Object.entries(tree)) yield [k, file(k, v)]; }, isSameEntry: async () => false });
    });
    await act(page, () => page.click('.empty .btn--pri'));
    await t('멈춘 작업자는 새로 띄우고 새 찾기는 끝난다', async () => {
      await page.click('#optRe');
      await page.fill('#q', '(a+)+$');
      await page.waitForFunction(() => window.__ff.S.R && window.__ff.S.R.spec.text === '(a+)+$' && window.__ff.S.R.state === 'search');
      await page.waitForTimeout(400);
      const t0 = Date.now();
      await search(page, 'hello');
      const ms = Date.now() - t0;
      assert.strictEqual((await hitList(page)).length, 7);
      assert.ok(ms < 6000, ms + 'ms');
    });
    await t('‘그만’으로 느린 찾기 멈춤 → 다음 찾기 바로', async () => {
      await page.fill('#q', '(a+)+$');
      await page.waitForFunction(() => window.__ff.S.R && window.__ff.S.R.spec.text === '(a+)+$' && window.__ff.S.R.state === 'search');
      await page.click('#status button:has-text("그만")');
      assert.match(await status(page), /그만둠/);
      await page.waitForTimeout(1700);
      const t0 = Date.now();
      await search(page, 'abc');
      assert.deepStrictEqual(await hitList(page), ['ok.txt']);
      assert.ok(Date.now() - t0 < 3000);
    });
    await t('오류 없음', () => assert.deepStrictEqual(errors, []));
    await ctx.close();
  }

  console.log('B. 웹 판 — 폴더 손잡이(OPFS)');
  {
    const files = FX.list({ ascii: true });   // (이 시험 환경의 OPFS 는 한글 이름을 못 만든다 — 한글 이름은 A3 에서)
    const { ctx, page, errors } = await open(browser, { url: BASE, perms: ['clipboard-read', 'clipboard-write'], persist: path.join(OUT, 'profile') });
    const writeFile = (p, text) => page.evaluate(async ([p, text]) => {
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('fx', { create: true });
      d = await d.getDirectoryHandle('analysis', { create: true });
      const parts = p.split('/');
      for (const s of parts.slice(0, -1)) d = await d.getDirectoryHandle(s, { create: true });
      const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
      const w = await fh.createWritable();
      await w.write(text);
      await w.close();
    }, [p, text]);
    const visitOther = () => page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); });
    await t('OPFS 에 시험 폴더 → 폴더 고르기(showDirectoryPicker)', async () => {
      await page.evaluate(async list => {
        const root = await navigator.storage.getDirectory();
        try { await root.removeEntry('fx', { recursive: true }); } catch (e) { /* 처음 */ }
        let base = await (await root.getDirectoryHandle('fx', { create: true })).getDirectoryHandle('analysis', { create: true });
        for (const f of list) {
          const parts = f.path.split('/');
          let d = base;
          for (const s of parts.slice(0, -1)) d = await d.getDirectoryHandle(s, { create: true });
          const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
          const w = await fh.createWritable();
          await w.write(Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)));
          await w.close();
        }
        window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('fx').then(d => d.getDirectoryHandle('analysis'));
      }, files);
      await act(page, () => page.click('.empty .btn--pri'));
      assert.strictEqual(await page.textContent('.root .root__name'), 'analysis');
      assert.match(await status(page), /고른 확장자 파일 11개/);
    });
    await t('진짜 손잡이로 찾기', async () => {
      await search(page, 'read_csv');
      const l = await hitList(page);
      assert.ok(l.includes('reports/2026_q2.txt'), l.join(','));
      assert.strictEqual(l.length, 6);
    });
    await t('다른 창에서 고친 파일·새 파일 → 다시 읽어 찾음', async () => {
      await writeFile('R/model.r', 'a <- read_csv("one.csv")\nb <- read_csv("two.csv")\n');
      await writeFile('R/new_file.R', 'z <- read_csv("new.csv")\n');
      await visitOther();
      await search(page, 'read_csv ');
      await search(page, 'read_csv');
      const m = await hitMap(page);
      assert.strictEqual(m['R/model.r'].n, 2);
      assert.ok(m['R/new_file.R'], Object.keys(m).join(','));
      assert.strictEqual(await page.textContent('.root .root__n'), '15');
    });
    await t('‘다시 찾기’는 폴더를 다시 읽는다, Enter 는 찾은 문자열을 기억', async () => {
      await writeFile('R/enter.R', 'read_csv("enter")\n');
      await act(page, () => page.press('#q', 'Enter'));
      assert.ok(!(await hitList(page)).includes('R/enter.R'));      // 방금 읽었으니(30초 안) 그대로
      assert.deepStrictEqual(await page.evaluate(() => window.__ff.S.prefs.recentQ.slice(0, 1)), ['read_csv']);
      assert.strictEqual(await page.evaluate(() => document.querySelector('#qlist option').value), 'read_csv');
      await act(page, () => page.click('.tools button:has-text("다시 찾기")'));
      assert.ok((await hitList(page)).includes('R/enter.R'));
    });
    await t('경로 복사(클립보드)', async () => {
      await page.click('.hits .f:has(.f__file:text-is("load_data.R")) .f__name');
      await page.waitForSelector('#viewer .code mark.is-cur');
      await page.click('.vh__bar button:has-text("경로 복사")');
      assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), 'analysis/R/load_data.R');
      await page.click('.vh__close');
    });
    await t('다시 열면 지난 폴더·찾을 문자열이 저절로', async () => {
      await page.reload();
      await page.waitForFunction(() => window.__ff && window.__ff.S.R && window.__ff.S.R.state === 'done', null, { timeout: 15000 });
      assert.strictEqual(await page.inputValue('#q'), 'read_csv');
      assert.strictEqual(await page.textContent('.root .root__name'), 'analysis');
      assert.ok((await hitList(page)).includes('R/new_file.R'));
    });
    await t('폴더를 빼면 최근 폴더 목록 → 눌러 다시 열기', async () => {
      await page.click('.root .root__x');
      await page.waitForSelector('.recent');
      assert.strictEqual(await page.textContent('.recent li b'), 'analysis');
      await page.screenshot({ path: path.join(OUT, 'b1-recent.png') });
      await act(page, () => page.click('.recent__open'));
      assert.strictEqual(await page.textContent('.root .root__name'), 'analysis');
      await page.click('.addroot');
      assert.ok(await page.isVisible('.menu >> text=새 폴더 고르기'));
      await page.keyboard.press('Escape');
      assert.ok(!(await page.$('.menu')));
    });
    await t('인터넷 끊고 다시 열기(서비스 워커)', async () => {
      await page.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload();
      await page.waitForFunction(() => window.__ff);
      ctx.__offline = true;
      await ctx.setOffline(true);
      await page.reload();
      await page.waitForFunction(() => window.__ff, null, { timeout: 10000 });
      assert.strictEqual(await page.title(), '파일 찾기');
      await ctx.setOffline(false);
      ctx.__offline = false;
    });
    await t('오류 없음', () => assert.deepStrictEqual(errors.filter(e => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)), []));
    await ctx.close();
  }

  await browser.close();
  console.log(fails ? `실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
