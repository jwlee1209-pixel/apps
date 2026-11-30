// 320px 휴대폰 화면: 어느 화면에서도 가로로 넘치지 않음(자막 연습의 긴 파일 이름·구간 미리 보기 포함)
const fs = require('fs'), path = require('path');
const { open, ok, eq, done, SHOTS } = require('./common');
(async () => {
  const { browser, page, errors } = await open({ viewport: { width: 320, height: 640 }, touch: true, mobile: true });
  const w = async n => { const sw = await page.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 320, `${n}: 너비 ${sw}px`); };
  await w('처음 화면');
  await page.click('.go'); await page.waitForSelector('.choice'); await w('소리 구별');
  for (let i = 0; i < 12; i++) { await page.click('.choice >> nth=0'); await page.click(`button.btn.pri:has-text("${i === 11 ? '마치기' : '다음'}")`); }
  await page.waitForSelector('textarea'); await page.fill('textarea', 'xx'); await page.click('button:has-text("확인")'); await w('받아쓰기');
  ok(!(await page.textContent('.card')).includes('Ctrl'), '터치 화면에는 키보드 안내 없음');
  await page.click('.x'); await page.click('.mode:has-text("설정")'); await w('설정');
  await page.click('.x'); await page.click('.mode:has-text("기록")'); await w('기록');
  await page.click('.x'); await page.click('.mode:has-text("받아쓰기")'); await w('지문 목록');
  await page.click('.x'); await page.click('.mode:has-text("연음")'); await page.waitForSelector('.list .item'); await w('연음 목록');
  await page.click('.item:has-text("t·d·s + you")'); await page.waitForSelector('.lex'); await w('연음 배우기');
  await page.click('button:has-text("받아쓰기 연습")'); await page.waitForSelector('textarea'); await w('연음 받아쓰기');
  await page.click('.x'); await page.waitForSelector('.lex'); await page.click('.x'); await page.waitForSelector('.list .item');
  await page.click('.x'); await page.click('.mode:has-text("자막으로 연습")'); await w('자막 고르기');
  const long = path.join(SHOTS, 'A.Very.Long.Movie.Title.With.Many.Dots.2026.1080p.WEB-DL.DDP5.1.Atmos.H.264-GROUP.en.srt');
  fs.writeFileSync(long, '1\n00:00:01,000 --> 00:00:02,500\nThis line is long enough to test how a narrow phone screen wraps the preview text in the list.\n');
  await page.setInputFiles('input[type=file] >> nth=0', long);
  await page.waitForSelector('text=자막 1줄 → 문장 1개');
  await w('자막 연습(긴 파일 이름)');
  await page.click('button:has-text("처음부터 시작")'); await page.waitForSelector('.plist'); await w('구간 미리 보기');
  await page.check('.ptog input'); await w('구간 미리 보기(영어 가리기)');
  await page.click('button:has-text("받아쓰기 시작")'); await page.waitForSelector('textarea'); await w('자막 받아쓰기');
  eq(errors, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
