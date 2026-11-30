const { open, sleep } = require('./common');
(async () => {
  const { browser, page, errors } = await open({ viewport: { width: 320, height: 640 }, touch: true, mobile: true });
  const w = async n => { const sw = await page.evaluate(() => document.documentElement.scrollWidth); console.log(n, sw, sw <= 320 ? 'ok' : 'OVERFLOW'); };
  await w('home');
  await page.click('.go'); await page.waitForSelector('.choice'); await w('pairs');
  for (let i = 0; i < 12; i++) { await page.click('.choice >> nth=0'); await page.click(`button.btn.pri:has-text("${i === 11 ? '마치기' : '다음'}")`); }
  await page.waitForSelector('textarea'); await page.fill('textarea', 'xx'); await page.click('button:has-text("확인")'); await w('dict');
  console.log('touch hint:', await page.$eval('.ko, .muted.small', e => e.textContent).catch(() => ''));
  await page.click('.x'); await page.click('.mode:has-text("설정")'); await w('settings');
  await page.click('.x'); await page.click('.mode:has-text("기록")'); await w('stats');
  await page.click('.x'); await page.click('.mode:has-text("받아쓰기")'); await w('library');
  console.log(errors);
  await browser.close();
})();
