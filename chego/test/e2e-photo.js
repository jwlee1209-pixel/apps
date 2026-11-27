// 사진으로 재기 시험: 합성 사진(test/make_photo.py, 휴대폰을 7° 숙이고 1.5° 기울여 찍음)에 손가락으로 점을 찍어
// 체고를 읽고, 저장·말 화면·CSV·백업/복원까지 확인한다.  node test/e2e-photo.js
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('assert');
const { serve } = require('./lib');
const FX = path.join(__dirname, 'fixtures');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const truth = JSON.parse(fs.readFileSync(path.join(FX, 'side.json'), 'utf8'));
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓', m); };

(async () => {
  const srv = await serve(path.join(__dirname, '..', 'dist', 'web'), '/apps/');
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });   // 한글 파일 이름(리눅스는 로캘이 UTF-8 이어야 함)
  const ctx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(srv.url + '/apps/chego/');
  await page.waitForFunction(() => window.__chego);

  // 막대 120 cm, 가운데 표시 60 cm
  await page.click('#wPhoto');
  await page.fill('#pStick', '120'); await page.dispatchEvent('#pStick', 'change');
  await page.fill('#pMidIn', '60'); await page.dispatchEvent('#pMidIn', 'change');
  ok(await page.evaluate(() => window.__chego.SET.stickCm === 120 && window.__chego.SET.midCm === 60), '막대 길이·가운데 표시 높이 설정');
  await page.setInputFiles('#filePick', path.join(FX, 'side.jpg'));
  await page.waitForFunction(() => !document.querySelector('#pMark').hidden && window.__chego.Photo.view.k < 0.5);
  ok(/막대 아래 끝/.test(await page.textContent('#pPrompt')), '첫 안내: 막대 아래 끝');
  await page.screenshot({ path: path.join(OUT, 'photo-mark-0.png') });

  // 점을 화면 가운데(정수 위치)로 크게(1.5배) 당겨 놓고 손가락으로 누른다
  const box = await page.locator('#pCanvas').boundingBox();
  const cx = Math.round(box.width / 2), cy = Math.round(box.height / 2);
  async function tapAt(pt, k = 1.5) {
    await page.evaluate(([p, k, cx, cy]) => { const v = window.__chego.Photo.view; v.k = k; v.x = cx - p[0] * k; v.y = cy - p[1] * k; }, [pt, k, cx, cy]);
    await page.touchscreen.tap(box.x + cx, box.y + cy);
    await page.waitForTimeout(60);
  }
  await tapAt(truth.A);
  ok(/막대 위 끝/.test(await page.textContent('#pPrompt')), '둘째 안내: 막대 위 끝');
  await tapAt(truth.B);
  ok(/기갑 꼭대기/.test(await page.textContent('#pPrompt')), '셋째 안내: 기갑 꼭대기');
  await tapAt(truth.W);
  const lin = parseFloat(await page.textContent('#pVal'));
  console.log('    비례(보정 전):', lin, '참값', truth.trueCm.toFixed(1));
  ok(Math.abs(lin - truth.trueCm) > 0.5 && Math.abs(lin - truth.trueCm) < 6, `보정 전 값은 기울기 때문에 조금 틀림 (${lin})`);
  ok(/가운데 표시를 찍으면/.test(await page.textContent('#pNote')), '가운데 표시 안내');
  ok(!(await page.isDisabled('#pSave')), '세 점이면 저장 가능');
  // 막대에서 먼 곳을 누르면 가운데 표시로 받지 않는다
  await tapAt([truth.W[0] + 300, truth.W[1] + 400]);
  ok(await page.evaluate(() => !window.__chego.Photo.points.M), '막대 밖을 누르면 가운데 표시로 안 받음');
  await tapAt(truth.M);
  const cor = parseFloat(await page.textContent('#pVal'));
  console.log('    가운데 표시로 보정:', cor);
  ok(Math.abs(cor - truth.trueCm) <= 0.2, `보정하면 참값과 0.2 cm 안 (${cor} / ${truth.trueCm.toFixed(1)})`);
  ok(/기울기 보정/.test(await page.textContent('#pNote')), '보정 안내');

  // 기갑 점을 손가락으로 20 px 아래로 끌면 값이 줄고, 되돌리면 돌아온다
  await page.evaluate(([p, k, cx, cy]) => { const v = window.__chego.Photo.view; v.k = k; v.x = cx - p[0] * k; v.y = cy - p[1] * k; }, [truth.W, 1.5, cx, cy]);
  const cdp = await ctx.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + x, y: box.y + y }] });
  await touch('touchStart', cx + 6, cy + 6);
  for (let i = 1; i <= 10; i++) await touch('touchMove', cx + 6, cy + 6 + i * 2);
  await page.waitForTimeout(50);
  await page.screenshot({ path: path.join(OUT, 'photo-mark-drag.png') });
  await touch('touchEnd');
  const moved = parseFloat(await page.textContent('#pVal'));
  ok(moved < cor - 1.5, `기갑을 아래로 끌면 값이 줆 (${moved})`);
  await touch('touchStart', cx + 6, cy + 26);
  for (let i = 1; i <= 10; i++) await touch('touchMove', cx + 6, cy + 26 - i * 2);
  await touch('touchEnd');
  ok(Math.abs(parseFloat(await page.textContent('#pVal')) - cor) <= 0.11, '되돌리면 값이 돌아옴');
  // 두 손가락 벌리기 = 확대
  const k0 = await page.evaluate(() => window.__chego.Photo.view.k);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + cx - 40, y: box.y + cy, id: 1 }, { x: box.x + cx + 40, y: box.y + cy, id: 2 }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + cx - 40 - i * 8, y: box.y + cy, id: 1 }, { x: box.x + cx + 40 + i * 8, y: box.y + cy, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const k1 = await page.evaluate(() => window.__chego.Photo.view.k);
  ok(k1 > k0 * 1.5, `두 손가락으로 벌리면 커짐 (${k0.toFixed(2)} → ${k1.toFixed(2)})`);
  ok(Math.abs(parseFloat(await page.textContent('#pVal')) - cor) <= 0.11, '확대해도 점은 그대로');
  await page.click('#pFit');
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(OUT, 'photo-mark-done.png') });
  // 한 점 지우기 → 가운데 표시가 빠짐
  await page.click('#pUndo');
  ok(await page.evaluate(() => !window.__chego.Photo.points.M), '한 점 지우기: 가운데 표시부터');
  await tapAt(truth.M);

  // 저장
  await page.click('#pSave');
  await page.waitForSelector('#dlgSave[open]');
  ok((await page.textContent('#svVal')).trim() === truth.trueCm.toFixed(1), `저장 창에 ${truth.trueCm.toFixed(1)} cm`);
  ok(/막대 120.0 cm 기준, 휴대폰 기울기 보정함/.test(await page.textContent('#svSamples')), '저장 창 설명: 막대·기울기 보정');
  await page.fill('#svName', '나래');
  await page.fill('#svMemo', '=시험 메모, "따옴표"');
  await page.click('#svOk');
  await page.waitForFunction(() => !document.querySelector('#sHorse').hidden && document.querySelector('#hName').textContent === '나래');
  ok((await page.textContent('#hLatest')).trim() === truth.trueCm.toFixed(1), '말 화면에 최근 체고');
  ok(await page.isVisible('#hRecs .rthumb img'), '기록에 표시한 사진');
  ok(/막대 120.0 cm, 기울기 보정/.test(await page.textContent('#hRecs .rs')), '기록에 막대·보정 표시');
  await page.click('#hRecs .rthumb');
  await page.waitForSelector('#dlgPhoto[open]');
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'photo-saved-view.png') });
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('#dlgPhoto').open);
  ok(await page.isVisible('#sHorse'), '사진 보기에서 뒤로 → 말 화면');
  await page.screenshot({ path: path.join(OUT, 'horse-photo.png'), fullPage: true });
  // 뒤로 → 첫 화면(사진 화면은 기록에서 빠짐)
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('#sHome').hidden);
  ok(/나래/.test(await page.textContent('#herd')), '첫 화면 말 목록에 나래');

  // CSV
  await page.evaluate(async () => { const { DB } = window.__chego; const a = await DB.addHorse('가람'); await DB.addRecord({ horseId: a.id, date: '2026-11-01', cm: 155.0, method: 'manual', samples: [155], memo: '' }); await window.__chego.UI.renderHome(); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bCsv')]);
  const csvPath = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(csvPath);
  const csv = fs.readFileSync(csvPath, 'utf8');
  ok(csv.charCodeAt(0) === 0xFEFF, 'CSV: UTF-8 BOM(엑셀 한글)');
  const lines = csv.slice(1).trim().split('\r\n');
  ok(lines[0] === '마명,측정일,체고(cm),측정 방법,측정 횟수,각 측정값(cm),메모,저장 시각', 'CSV: 머리줄');
  ok(lines[1].startsWith('가람,2026-11-01,155.0,측정봉') && lines[2].startsWith('나래,'), 'CSV: 마명 가나다순');
  ok(lines[2].includes(`,${truth.trueCm.toFixed(1)},사진,1,`) && lines[2].includes(`"'=시험 메모, ""따옴표"""`), 'CSV: 값·수식 막기·따옴표');
  ok(/^체고기록_\d{8}\.csv$/.test(dl.suggestedFilename()), 'CSV 파일 이름: ' + dl.suggestedFilename());

  // 백업 → 지우기 → 불러오기
  const [bk] = await Promise.all([page.waitForEvent('download'), page.click('#bBackup')]);
  const bkPath = path.join(OUT, bk.suggestedFilename());
  await bk.saveAs(bkPath);
  const data = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
  ok(data.format === 'chego-backup' && data.horses.length === 2 && data.records.length === 2, '백업: 말 2마리·기록 2건');
  ok(data.records.some(r => typeof r.photo === 'string' && r.photo.startsWith('data:image/jpeg')), '백업에 사진 포함');
  await page.evaluate(async () => { const { DB } = window.__chego; for (const hz of await DB.horses()) await DB.deleteHorse(hz.id); await window.__chego.UI.renderHome(); });
  ok(await page.isVisible('#herdEmpty'), '모두 지우면 빈 목록 안내');
  await page.setInputFiles('#fileBackup', bkPath);
  await page.waitForFunction(() => document.querySelectorAll('#herd li').length === 2);
  ok(/말 2마리, 기록 2건/.test(await page.textContent('#toast')), '백업 불러오기 알림');
  const restored = await page.evaluate(async () => { const { DB } = window.__chego; const r = await DB.records(); return r.map(x => ({ cm: x.cm, photo: x.photo instanceof Blob ? x.photo.size : 0 })); });
  ok(restored.some(r => r.photo > 10000), '불러온 기록에 사진(Blob)');
  await page.setInputFiles('#fileBackup', bkPath);
  await page.waitForTimeout(400);
  ok((await page.evaluate(async () => (await window.__chego.DB.records()).length)) === 2, '같은 백업을 두 번 불러와도 겹치지 않음');

  ok(errors.length === 0, '오류 없음' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  srv.close();
  console.log(`e2e-photo: ${n}개 확인 통과`);
})().catch(e => { console.error(e); process.exit(1); });
