// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/영어입트기_v버전.html : 파일 하나로 여는 판(기록은 그 브라우저)
//  · dist/web/speak/               : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘)
//  · dist/artifact/index.html    : claude.ai 아티팩트로 올리는 판(Claude 목소리·Claude 음성 입력·Claude 저장소, 서비스 워커 없음)
//  · --pages 폴더                 : dist/web/speak/    를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/speak)
// 코드: src/core/*.js(문장 표기·채점·발음 원인·내용·복습 일정·억양) + src/js/*.js(화면)를 한 스크립트로
const fs = require('fs'), path = require('path');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/speak/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '자주 쓰는 영어 문장 10개를 하루 15분씩 듣고 따라 말하고 우리말 보고 말하며 강세·억양·발음을 바로잡고, 핵심 회화 패턴 100개를 덩어리로 입에 붙이고, 질문을 듣고 3초 안에 답을 시작하는 즉문즉답까지 하는 말하기 훈련 앱';
const THEME = '#5B3FD9';

const read = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => `// ── ${dir}/${f}\n` + fs.readFileSync(path.join(root, dir, f), 'utf8'));
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...read('src/core'), ...read('src/js')].join('\n;\n'))}\n})();`;
try { new Function(code); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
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
const name = `영어입트기_v${ver}.html`;
const single = doc([]);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'speak');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId, name: '영어 입 트기', short_name: '영어 입 트기', description: DESC,
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#F4F3F8', theme_color: THEME, categories: ['education'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
// 아티팩트 판: 같은 코드가 claude.ai 안에서는 Claude 기능을 쓴다. 검색용 설명(claude:search)은 제목 바로 뒤에
const SEARCH = '영어 말하기 연습 앱. 자주 쓰는 영어 문장을 하루 10개씩 듣고 따라 말하면 음성 입력으로 낱말마다 채점하고, 틀린 소리의 원인(r/l, th, f/p 등)과 고치는 법을 알려 준다. 강세는 굵은 보라색으로, 이어 말하기·쉬는 곳·끝 억양까지 표시한 문장으로 30일 과정과 복습 일정을 따라간다. 핵심 회화 패턴 100개(I was wondering if ~, I\'m concerned about ~ 등)는 앞부분을 덩어리로 익히고 뒷부분만 바꿔 말하며, 내가 만든 문장은 Claude가 다듬어 준다. 3초 즉문즉답은 질문을 듣고 3초 안에 입을 떼는 순발력 훈련으로, 답을 시작하기까지 걸린 시간을 재고 Well, let me think 같은 시간 버는 표현을 익힌다. 영어 스피킹·발음 교정·쉐도잉·패턴 영어·순발력 훈련 앱.';
const art = path.join(dist, 'artifact');
fs.rmSync(art, { recursive: true, force: true });
fs.mkdirSync(art, { recursive: true });
const artDoc = doc([]).replace('</title>', `</title>\n<meta name="claude:search" content="${SEARCH}">`);
if (!artDoc.includes('claude:search')) throw new Error('claude:search 자리 없음');
fs.writeFileSync(path.join(art, 'index.html'), artDoc);
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/speak (${fs.readdirSync(web).length}개 파일, 앱 id ${appId}), 아티팩트 판 dist/artifact/index.html`);
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
