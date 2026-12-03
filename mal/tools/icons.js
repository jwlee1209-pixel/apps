// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 볼펜 파랑 도장에 '말'(Noto Sans CJK KR Black 글리프를 선으로 바꾼 것), 아래에 빨간 펜 물결 한 줄
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const PEN = '#2347A8', PAPER = '#FFFFFF', RED = '#E5533F';
const GLYPH = 'M120.5 118.3V246.8H267.8V118.3ZM216.4 158.6V206.1H171.9V158.6ZM302 106V255.5H354V202.2H391.5V159.9H354V106ZM150.2 365.6V406H361.8V365.6H201.9V354H354V266.2H149.9V305.9H302.7V316.9H150.2Z';
const wave = 'M150 418 q 13.5 -16 27 0 t 27 0 t 27 0 t 27 0 t 27 0 t 27 0 t 27 0 t 27 0';
const inner = `<path d="${GLYPH}" fill="${PAPER}" transform="translate(0 -14)"/><path d="${wave}" fill="none" stroke="${RED}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>`;
const seal = (rx, s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${rx}" fill="${PEN}"/><g transform="translate(256 256) scale(${s}) rotate(-4) translate(-256 -256)">${inner}</g></svg>`;
const svgRound = seal(112, 1);
const svgMask = seal(0, 0.8);
const svgSquare = seal(0, 0.92);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (svg, size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(OUT, file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  await shot(svgRound, 192, 'icon-192.png');
  await shot(svgRound, 512, 'icon-512.png');
  await shot(svgMask, 512, 'icon-maskable-512.png');
  await shot(svgSquare, 180, 'apple-touch-icon.png');
  fs.writeFileSync(path.join(OUT, 'icon.svg'), svgRound);
  await browser.close();
  console.log('아이콘:', fs.readdirSync(OUT).filter(f => /icon/.test(f)).join(', '));
})();
