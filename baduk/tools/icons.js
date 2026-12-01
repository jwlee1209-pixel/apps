// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 나무 바둑판 귀퉁이(줄 넷) 위에 흑돌·백돌 하나씩
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const WOOD = '#DCB06A', WOOD2 = '#C99749', INK = '#2B1D0E';
const grid = [0, 1, 2, 3].map(i => { const v = 126 + i * 87; return `<line x1="126" y1="${v}" x2="512" y2="${v}"/><line x1="${v}" y1="126" x2="${v}" y2="512"/>`; }).join('');
const inner = `
  <defs>
    <radialGradient id="b" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#707070"/><stop offset=".45" stop-color="#252525"/><stop offset="1" stop-color="#050505"/></radialGradient>
    <radialGradient id="w" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#efede6"/><stop offset="1" stop-color="#c6c1b4"/></radialGradient>
  </defs>
  <g stroke="${INK}" stroke-width="11" stroke-linecap="square">${grid}</g>
  <circle cx="213" cy="213" r="13" fill="${INK}"/>
  <circle cx="306" cy="309" r="80" fill="rgba(40,25,5,.35)"/><circle cx="300" cy="300" r="80" fill="url(#b)"/>
  <circle cx="393" cy="222" r="80" fill="rgba(40,25,5,.35)"/><circle cx="387" cy="213" r="80" fill="url(#w)" stroke="rgba(0,0,0,.25)" stroke-width="3"/>`;
const bg = `<linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${WOOD}"/><stop offset="1" stop-color="${WOOD2}"/></linearGradient>`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" rx="112" fill="url(#k)"/><g transform="translate(-40 -40)">${inner}</g></svg>`;
const svgMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" fill="url(#k)"/><g transform="translate(25 25) scale(0.86) translate(-40 -40)">${inner}</g></svg>`;
const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" fill="url(#k)"/><g transform="translate(-40 -40)">${inner}</g></svg>`;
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
