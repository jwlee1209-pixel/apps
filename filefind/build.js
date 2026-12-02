// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/파일찾기_v버전.html : 파일 하나로 여는 판(크롬·엣지에서 더블클릭)
//  · dist/web/filefind/      : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘)
//  · --pages 폴더            : dist/web/filefind/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/filefind)
// 코드: src/core/*.js(찾기 엔진, 작업자와 함께 씀) + src/js/*.js(화면)를 한 스크립트로.
// 작업자(Web Worker)는 같은 엔진 소스 + 90-worker.js 를 문자열(WORKER_SRC)로 넣어 Blob 으로 띄운다.
const fs = require('fs'), path = require('path');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/filefind/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '고른 폴더 안의 글자 파일(txt·sql·R·Rmd 따위)을 확장자를 골라 이름과 내용에서 찾습니다. 파일은 이 컴퓨터 안에서만 읽습니다';
const THEME = '#1B2633';

const read = (dir, filter = () => true) => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js') && filter(f)).sort().map(f => `// ── ${dir}/${f}\n` + fs.readFileSync(path.join(root, dir, f), 'utf8'));
const core = read('src/core', f => !f.startsWith('90-'));
const workerSrc = '"use strict";\n' + [...core, ...read('src/core', f => f.startsWith('90-'))].join('\n;\n');
const ui = read('src/js');
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\nconst WORKER_SRC = ${esc(JSON.stringify(workerSrc))};\n${esc([...core, ...ui].join('\n;\n'))}\n})();`;
try { new Function(code); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
try { new Function(workerSrc); } catch (e) { console.error('작업자 문법 오류:', e.message); process.exit(1); }
let page = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!page.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
page = page.replace('/*@CODE@*/', () => code);
const cut = page.indexOf('<div id="app">');
const headPart = page.slice(0, cut).trim(), bodyPart = page.slice(cut).trim();
const favicon = 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8'));
const SAFE = '<style>:root{padding-top:env(safe-area-inset-top,0px)}</style>';
const doc = extra => ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  `<meta name="description" content="${DESC}">`, `<link rel="icon" href="${favicon}">`, ...extra, headPart, SAFE, '</head>', '<body>', bodyPart, '</body>', '</html>', ''].join('\n');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const name = `파일찾기_v${ver}.html`;
const single = doc([]);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'filefind');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId, name: '파일 찾기', short_name: '파일 찾기', description: DESC,
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#F1F4F2', theme_color: THEME, categories: ['utilities', 'productivity'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/filefind (${fs.readdirSync(web).length}개 파일, 앱 id ${appId})`);
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
