// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 초록 바탕 + 흰 측정봉(눈금) + 빨간 가로대(수평계 기포)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
const GREEN = '#1F5240';
let ticks = '';
for (let i = 0; i <= 8; i++) {
  const y = 172 + i * 31, long = i % 2 === 0;
  ticks += `<rect x="214" y="${y - (long ? 6 : 4)}" width="${long ? 62 : 36}" height="${long ? 12 : 8}" rx="2" fill="#fff"/>`;
}
const inner = `
  <rect x="170" y="86" width="44" height="346" rx="6" fill="#fff"/>
  ${ticks}
  <rect x="214" y="104" width="196" height="44" rx="8" fill="#FF5A4F"/>
  <rect x="300" y="114" width="64" height="24" rx="12" fill="#FFD36B"/>
  <circle cx="340" cy="126" r="7" fill="#fff" opacity=".85"/>`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${GREEN}"/>${inner}</svg>`;
const svgMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${GREEN}"/><g transform="translate(51.2 51.2) scale(0.8)">${inner}</g></svg>`;
const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${GREEN}"/><g transform="translate(25.6 25.6) scale(0.9)">${inner}</g></svg>`;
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
