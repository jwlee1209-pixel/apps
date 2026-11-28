// 프로그램 아이콘(winres/icon.ico)을 web/icon.svg 에서 만든다: node tools/icon.js
// 크기마다 따로 그려(16·24·32·48·64·128·256) 작은 아이콘도 흐리지 않게 한 뒤 ICO 하나로 묶는다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(ROOT, 'web', 'icon.svg'), 'utf8');
const SIZES = [16, 24, 32, 48, 64, 128, 256];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytmp4-icon-'));
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const s of SIZES) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
    await p.screenshot({ path: path.join(tmp, `${s}.png`), omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } });
  }
  await b.close();
  fs.mkdirSync(path.join(ROOT, 'winres'), { recursive: true });
  execFileSync('python3', ['-c', `
import sys
from PIL import Image
d, out, sizes = sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3].split(',')]
ims = [Image.open(f'{d}/{s}.png').convert('RGBA') for s in sizes]
ims[-1].save(out, format='ICO', sizes=[(s, s) for s in sizes], append_images=ims[:-1])
`, tmp, path.join(ROOT, 'winres', 'icon.ico'), SIZES.join(',')]);
  fs.copyFileSync(path.join(tmp, '256.png'), path.join(ROOT, 'winres', 'icon-256.png'));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('아이콘', path.join(ROOT, 'winres', 'icon.ico'));
})();
