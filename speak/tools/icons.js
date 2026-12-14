// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 보라 바탕 + 흰 말풍선 + 강세 리듬 막대(약·강·약·강, 강한 막대는 ‘영어 귀 트기’와 같은 노랑)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const VIOLET = '#5B3FD9', AMBER = '#FFB547';
const bar = (x, hgt, color) => `<line x1="${x}" x2="${x}" y1="${236 - hgt / 2}" y2="${236 + hgt / 2}" stroke="${color}" stroke-width="30" stroke-linecap="round"/>`;
const inner = `
  <path d="M152 112h208a56 56 0 0 1 56 56v136a56 56 0 0 1-56 56H226l-74 62v-62a56 56 0 0 1-56-56V168a56 56 0 0 1 56-56z" fill="none" stroke="#fff" stroke-width="26" stroke-linejoin="round"/>
  ${bar(178, 44, '#fff')}${bar(230, 124, AMBER)}${bar(282, 44, '#fff')}${bar(334, 124, AMBER)}`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${VIOLET}"/>${inner}</svg>`;
const svgMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${VIOLET}"/><g transform="translate(51.2 51.2) scale(0.8)">${inner}</g></svg>`;
const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${VIOLET}"/><g transform="translate(25.6 25.6) scale(0.9)">${inner}</g></svg>`;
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
  console.log('아이콘:', fs.readdirSync(OUT).join(', '));
})();
