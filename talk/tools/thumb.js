// Claude 아티팩트 갤러리 카드 그림: node tools/thumb.js → src/thumb.png (1200×630, tools/cover.html 에 앱 아이콘을 넣어 찍음)
// build.js 가 이 그림을 아티팩트 판(dist/artifact/thumb.png)에 넣고 index.html 제목 뒤에 알린다
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'thumb.png');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(fs.readFileSync(path.join(__dirname, 'cover.html'), 'utf8').replace('<!--ICON-->', fs.readFileSync(path.join(__dirname, '..', 'src', 'web', 'icon.svg'), 'utf8')));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  // 넘침 확인: 상대 말은 자막판 안에, 답 글은 칸 안에
  const fits = await page.evaluate(() => {
    const r = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
    return [...document.querySelectorAll('.opt')].every(o => [...o.querySelectorAll('b,span')].every(x => r(x).right <= o.getBoundingClientRect().right - 16)) && r(document.querySelector('.ko')).right <= 1160 && document.querySelector('.ko').getBoundingClientRect().bottom <= document.querySelector('.board').getBoundingClientRect().bottom - 8 && document.querySelector('.opts').getBoundingClientRect().top >= document.querySelector('.board').getBoundingClientRect().bottom + 20;
  });
  await page.screenshot({ path: OUT, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await browser.close();
  const kb = fs.statSync(OUT).size / 1024;
  console.log(`그림: ${OUT} ${kb.toFixed(0)}KB, 넘침 ${fits ? '없음' : '있음'}`);
  if (!fits || kb > 1000) process.exit(1);
})();
