// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 짙은 청록 바탕 + 흰 말풍선 ‘A’(상대) + 살구색 말풍선 ‘가’(나). 글자는 글꼴 없이 선으로 그린다
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const TEAL = '#0A4A4E', PEACH = '#FF9C75', INK = '#2A1006';
const bubble = (x, y, w, h, r, tail, fill, gap) => `<path d="M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}${tail === 'r' ? `h-14l2 50 -58 -50h-${w - 2 * r - 72}` : `h-${w - 2 * r - 72}l-58 50 2 -50h-16`}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z" fill="${fill}"${gap ? ` stroke="${gap}" stroke-width="22" stroke-linejoin="round" paint-order="stroke"` : ''}/>`;
const inner = `${bubble(72, 84, 232, 176, 44, 'l', '#fff')}<path d="M128 208 174 114l46 94M147 176h54" fill="none" stroke="${TEAL}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>${bubble(214, 226, 230, 176, 44, 'r', PEACH, TEAL)}<path d="M264 272h60c0 42-22 74-60 92M368 262v106M368 312h30" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>`;
const wrap = (rx, k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"${rx ? ` rx="${rx}"` : ''} fill="${TEAL}"/>${k === 1 ? inner : `<g transform="translate(${256 * (1 - k)} ${256 * (1 - k)}) scale(${k})">${inner}</g>`}</svg>`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (svg, size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(OUT, file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  const round = wrap(112, 1);
  await shot(round, 192, 'icon-192.png');
  await shot(round, 512, 'icon-512.png');
  await shot(wrap(0, 0.8), 512, 'icon-maskable-512.png');
  await shot(wrap(0, 0.92), 180, 'apple-touch-icon.png');
  fs.writeFileSync(path.join(OUT, 'icon.svg'), round);
  await browser.close();
  console.log('아이콘:', fs.readdirSync(OUT).join(', '));
})();
