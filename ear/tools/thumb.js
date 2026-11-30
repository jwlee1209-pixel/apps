// 아티팩트 갤러리 카드 그림: node tools/thumb.js → src/thumb.png (1200×630, tools/cover.html 을 그대로 찍음)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { routeFonts } = require('./fonts');
const OUT = path.join(__dirname, '..', 'src', 'thumb.png');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const real = await routeFonts(ctx);
  const page = await ctx.newPage();
  await page.goto('file://' + path.join(__dirname, 'cover.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const fits = await page.evaluate(() => { const s = document.querySelector('.strip'), sh = document.querySelector('.sheet'); return s.getBoundingClientRect().right <= sh.getBoundingClientRect().right - 30 && document.querySelector('h1').scrollWidth <= document.querySelector('h1').clientWidth + 1; });
  await page.screenshot({ path: OUT, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await browser.close();
  console.log(`그림: ${OUT} ${(fs.statSync(OUT).size / 1024).toFixed(0)}KB, 글꼴 ${real ? '실제' : '기본(글꼴 꾸러미 없음)'}, 넘침 ${fits ? '없음' : '있음'}`);
})();
