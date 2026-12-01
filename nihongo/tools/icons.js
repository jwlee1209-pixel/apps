// 앱 아이콘: node tools/icons.js → src/web/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, icon.svg
// 쪽빛 바탕에 위 'あ', 아래 '아' — 가운데 주홍 줄로 짝을 맺은 ‘나란히’ 두 줄
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'src', 'web');
fs.mkdirSync(OUT, { recursive: true });
const AI = '#2B4A8C', AI2 = '#223C74', SHU = '#FF9A6E';
const inner = `
  <text x="256" y="238" text-anchor="middle" font-family="Noto Serif CJK JP" font-weight="700" font-size="196" fill="#FFFFFF">あ</text>
  <line x1="120" y1="292" x2="392" y2="292" stroke="${SHU}" stroke-width="14" stroke-linecap="round"/>
  <text x="256" y="438" text-anchor="middle" font-family="Noto Sans CJK KR" font-weight="900" font-size="132" fill="#DEE5F4">아</text>`;
const bg = `<linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${AI}"/><stop offset="1" stop-color="${AI2}"/></linearGradient>`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" rx="112" fill="url(#k)"/>${inner}</svg>`;
const svgMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" fill="url(#k)"/><g transform="translate(38 38) scale(0.85)">${inner}</g></svg>`;
const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${bg}</defs><rect width="512" height="512" fill="url(#k)"/>${inner}</svg>`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (svg, size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  await shot(svgRound, 192, 'icon-192.png');
  await shot(svgRound, 512, 'icon-512.png');
  await shot(svgMask, 512, 'icon-maskable-512.png');
  await shot(svgSquare, 180, 'apple-touch-icon.png');
  // 파비콘: 글꼴이 없는 기기에서도 같게 보이도록 그림(PNG)을 SVG 에 넣는다
  await shot(svgRound, 64, 'favicon-64.png');
  const b64 = fs.readFileSync(path.join(OUT, 'favicon-64.png')).toString('base64');
  fs.unlinkSync(path.join(OUT, 'favicon-64.png'));
  fs.writeFileSync(path.join(OUT, 'icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${b64}"/></svg>`);
  await browser.close();
  console.log('아이콘:', fs.readdirSync(OUT).join(', '));
})();
