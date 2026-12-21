// Claude 아티팩트 갤러리 카드 그림: node tools/thumb.js → src/thumb.png (1200×630, tools/cover.html 을 그대로 찍음)
// build.js 가 이 그림을 아티팩트 판(dist/artifact/thumb.png)에 넣고 index.html 제목 뒤에 알린다
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'thumb.png');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'cover.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  // 넘침 확인: 제목·설명이 왼쪽 칸 안에, 악보 줄과 점수가 흰 종이 안에
  const fits = await page.evaluate(() => {
    const r = q => document.querySelector(q).getBoundingClientRect();
    const panel = r('.panel'), sheet = r('.sheet');
    return r('h1').right <= panel.left - 16 && r('.sub').right <= panel.left - 16 && r('.score .grp').right <= r('.num').left - 16 && r('.num').right <= sheet.right - 30;
  });
  await page.screenshot({ path: OUT, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await browser.close();
  const kb = fs.statSync(OUT).size / 1024;
  console.log(`그림: ${OUT} ${kb.toFixed(0)}KB, 넘침 ${fits ? '없음' : '있음'}`);
  if (!fits || kb > 1000) process.exit(1);
})();
