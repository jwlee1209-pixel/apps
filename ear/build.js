// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/artifact/index.html, thumb.png : claude.ai 아티팩트로 올리는 판(문서 뼈대 없이, Claude 목소리·음성 입력·지문 만들기·Claude 저장소)
//  · dist/영어귀트기_v버전.html          : 파일 하나로 여는 판(기기 목소리, 기록은 그 브라우저, 기록 파일 저장·불러오기)
//  · dist/web/ear/                        : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘)
//  · --pages 폴더                         : dist/web/ear/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/ear)
//  · --id 경로                            : 앱 정체성(웹 주소의 경로와 같게, 기본 /apps/ear/)
// 세 판은 같은 src/page.html 에서 나온다. 페이지는 window.claude 가 있으면(아티팩트 안) Claude 기능을 켠다.
const fs = require('fs'), path = require('path');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const optIdx = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; optIdx.add(i); optIdx.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/ear/';
const ver = args.find((a, i) => !optIdx.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '하루 15분 소리 구별·받아쓰기·따라 말하기·조금 더 빠르게 듣기로 영어 듣기를 키우는 훈련';
const THEME = '#2638C9';

let page = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!page.includes('__VER__')) throw new Error('자리 없음 __VER__');
page = page.split('__VER__').join(ver);
const code = page.match(/<script>([\s\S]*)<\/script>/);
try { new Function(code[1]); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
const THUMB = '<!--@THUMB@-->';
if (!page.includes(THUMB)) throw new Error('자리 없음 ' + THUMB);
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });

// 1) 아티팩트 판: claude.ai 가 게시할 때 문서 뼈대로 감싼다. 갤러리 카드 그림(src/thumb.png, tools/thumb.js)을 붙인다
const art = path.join(dist, 'artifact');
fs.rmSync(art, { recursive: true, force: true });
fs.mkdirSync(art, { recursive: true });
fs.writeFileSync(path.join(art, 'index.html'), page.replace(THUMB, '<link rel="artifact-thumbnail" href="thumb.png">'));
const thumb = path.join(root, 'src', 'thumb.png');
if (fs.existsSync(thumb)) fs.copyFileSync(thumb, path.join(art, 'thumb.png'));

// 2) 온전한 HTML 문서: 앞부분(제목·글꼴·스타일)은 head 로, 화면·스크립트는 body 로.
//    아티팩트 뼈대가 하던 안전 영역(노치) 여백을 :root 에 똑같이 준다(.deck·.bar 의 음수 여백과 짝)
const frag = page.replace(THUMB + '\n', '').replace(THUMB, '');
const cut = frag.indexOf('<div id="app">');
if (cut < 0) throw new Error('자리 없음 <div id="app">');
const headPart = frag.slice(0, cut).replace(/<meta name="claude:viewport-fit-sides"[^>]*>\n?/, '').trim();
const bodyPart = frag.slice(cut).trim();
const favicon = 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8'));
const SAFE = '<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}</style>';
const doc = extra => ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  `<meta name="description" content="${DESC}">`, `<link rel="icon" href="${favicon}">`, ...extra, headPart, SAFE, '</head>', '<body>', bodyPart, '</body>', '</html>', ''].join('\n');
const name = `영어귀트기_v${ver}.html`;
const single = doc([]);
fs.writeFileSync(path.join(dist, name), single);

// 3) 웹 판: 설치형 앱(PWA). 같은 사이트의 /apps/chego/, /apps/ppt/ 와 나란히 두고 서로의 범위 안에 두지 않는다
const web = path.join(dist, 'web', 'ear');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId, name: '영어 귀 트기', short_name: '영어 귀 트기', description: DESC,
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone',
  background_color: '#FFFFFF', theme_color: THEME, categories: ['education'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
console.log(`빌드 v${ver}: 아티팩트 판 dist/artifact (${fs.readdirSync(art).join(', ')}), ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/ear (${fs.readdirSync(web).length}개 파일, 앱 id ${appId})`);

if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
