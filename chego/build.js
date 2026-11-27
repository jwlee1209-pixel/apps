// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/체고측정기_v버전.html : 파일 하나로 여는 판(사진 측정·기록은 인터넷 없이 동작, AR 은 https 주소에서만)
//  · dist/web/chego/            : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘)
//  · --pages 폴더               : dist/web/chego/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/chego)
//  · --id 경로                  : 앱 정체성(웹 주소의 경로와 같게, 기본 /apps/chego/)
const fs = require('fs'), path = require('path');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const optIdx = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; optIdx.add(i); optIdx.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/chego/';
const ver = args.find((a, i) => !optIdx.has(i) && !a.startsWith('--')) || pkg.appVersion;

const src = p => fs.readFileSync(path.join(root, 'src', p), 'utf8');
const jsDir = path.join(root, 'src', 'js');
const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const appCode = `(function(){'use strict';\nconst APP_VERSION=${JSON.stringify(ver)};\n` + files.map(f => `// ── ${f} ──\n` + fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n') + '\n})();';
try { new Function(appCode); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }

let css = src('app.css');
const font = fs.readFileSync(path.join(root, 'src', 'fonts', 'barlow-condensed-600.woff2')).toString('base64');
if (!css.includes('/*@FONT@*/')) throw new Error('자리 없음 /*@FONT@*/');
css = css.replace('/*@FONT@*/', 'data:font/woff2;base64,' + font);

let html = src('index.html');
const put = (mark, text) => { const i = html.indexOf(mark); if (i < 0) throw new Error('자리 없음 ' + mark); html = html.slice(0, i) + text.replace(/<\/script/gi, '<\\/script') + html.slice(i + mark.length); };
put('/*@FAVICON@*/', 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8')));
const horse = JSON.parse(fs.readFileSync(path.join(root, 'src', 'web', 'horse.json'), 'utf8'));   // tools/horse.py
put('@@HORSE_BODY@@', horse.body); put('@@HORSE_FF@@', horse.farFront); put('@@HORSE_FH@@', horse.farHind);
put('/*@CSS@*/', css);
put('/*@APP@*/', appCode);
const WEBHEAD = '<!--@WEBHEAD@-->';
if (!html.includes(WEBHEAD)) throw new Error('자리 없음 ' + WEBHEAD);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const single = html.replace(WEBHEAD, '');
const name = `체고측정기_v${ver}.html`;
fs.writeFileSync(path.join(root, 'dist', name), single);
fs.writeFileSync(path.join(root, 'dist', 'index.html'), single);

// 웹 판: 설치형 앱(PWA). 다른 앱의 범위 안에 두지 않는다(같은 사이트의 /apps/ppt/ 와 나란히, /apps/ 첫 화면은 앱이 아님).
const web = path.join(root, 'dist', 'web', 'chego');
fs.rmSync(path.join(root, 'dist', 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
const webHead = ['<link rel="manifest" href="manifest.json">', '<meta name="theme-color" content="#1F5240">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">'];
fs.writeFileSync(path.join(web, 'index.html'), html.replace(WEBHEAD, webHead.join('\n')));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId,
  name: '체고 측정기', short_name: '체고 측정기',
  description: '휴대폰으로 말의 체고(기갑 높이)를 AR 또는 기준 막대 사진으로 재고 말별로 기록·CSV 내보내기',
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone',
  background_color: '#EDF0EC', theme_color: '#1F5240',
  categories: ['utilities', 'productivity'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), src('web/sw.js.tpl').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
console.log(`빌드: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/chego (${fs.readdirSync(web).length}개 파일, 앱 id ${appId}), 모듈 ${files.length}개`);

if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
