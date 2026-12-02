// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 먹빛 바탕에 연속 용지(초록 띠·가장자리 구멍) 한 장, 한 줄에 형광펜, 볼펜 파랑 돋보기
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const NAVY = '#1B2633', PAPER = '#FFFFFF', BAND = '#DCEEE1', INK = '#2A3644', HL = '#FFE63D', BLUE = '#5C8DFF';
const rows = [100, 128, 156, 184, 212, 240, 268, 296, 324, 352, 380];
const widths = [150, 118, 172, 92, 150, 160, 108, 150, 128, 96, 140];
const inner = `
  <rect x="96" y="64" width="272" height="360" rx="14" fill="${PAPER}"/>
  ${[0, 1, 2, 3].map(i => `<rect x="96" y="${92 + i * 84}" width="272" height="42" fill="${BAND}"/>`).join('')}
  ${Array.from({ length: 9 }, (_, j) => `<circle cx="113" cy="${84 + j * 40}" r="6.5" fill="${NAVY}"/><circle cx="351" cy="${84 + j * 40}" r="6.5" fill="${NAVY}"/>`).join('')}
  <rect x="130" y="196" width="196" height="32" rx="9" fill="${HL}" transform="rotate(-3 228 212)"/>
  ${rows.map((y, i) => `<rect x="140" y="${y - 5}" width="${widths[i]}" height="10" rx="5" fill="${INK}" opacity="${i === 4 ? 1 : 0.78}"/>`).join('')}
  <circle cx="336" cy="332" r="68" fill="rgba(255,255,255,.28)" stroke="${BLUE}" stroke-width="26"/>
  <path d="M386 384 L440 438" stroke="${BLUE}" stroke-width="34" stroke-linecap="round"/>`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${NAVY}"/><g transform="translate(0 4)">${inner}</g></svg>`;
const svgMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${NAVY}"/><g transform="translate(256 256) scale(0.74) translate(-268 -250)">${inner}</g></svg>`;
const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${NAVY}"/><g transform="translate(256 256) scale(0.9) translate(-268 -252)">${inner}</g></svg>`;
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
