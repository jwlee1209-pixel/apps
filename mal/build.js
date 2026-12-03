// 빌드: node build.js [버전] [--pages 폴더] [--id 경로] [--out 폴더] [--pyodide 주소]
//  · dist/Mal_v버전.html : 파일 하나로 여는 판(크롬·엣지에서 더블클릭. 파이썬 엔진은 인터넷에서 받음)
//  · dist/web/mal/       : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘·그림용 한글 글꼴)
//  · dist/Mal_v버전_PC.zip : PC 파이썬으로 돌리는 판(mal.py·예제·설명서)
//  · --pages 폴더        : dist/web/mal/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/mal)
// 화면 코드: src/js/*.js 를 한 스크립트로. 작업자(Web Worker)는 lang/mal.py·src/py/malweb.py 글자 + src/worker/worker.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/mal/';
const outArg = opt('--out');
const pyoArg = opt('--pyodide');
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const PYO_VER = pkg.pyodideVersion;
const PYO_URL = pyoArg || `https://cdn.jsdelivr.net/pyodide/v${PYO_VER}/full/`;
const DESC = 'Mal(말): 쉬운 영어 낱말로 쓰고 파이썬의 힘으로 실행하는 프로그래밍 언어. 표 분석·그림·머신러닝·업무 자동화·AI 를 브라우저에서 바로';
const THEME = '#2347A8';

const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const malPy = rd('lang/mal.py');
const malVer = (malPy.match(/^MAL_VERSION = "([^"]+)"/m) || [])[1];
if (malVer !== ver) { console.error(`mal.py 판(${malVer})과 빌드 판(${ver})이 다릅니다`); process.exit(1); }
const aiVer = (malPy.match(/^AI_VERSION = '([^']+)'/m) || [])[1];
const docs = JSON.parse(execFileSync('python3', [path.join(root, 'tools', 'docs.py')], { encoding: 'utf8', maxBuffer: 1 << 26 }));

// 예제
const EX_META = {
  '01_첫걸음.mal': '보여 주기·값·조건·반복',
  '02_함수와_목록.mal': '함수·목록·묶음·글자·오류 받기·클래스',
  '03_표_분석.mal': '엑셀·CSV 표 고르기·정렬·묶어 요약하기',
  '04_그림.mal': '막대·점·꺾은선·히스토그램·원그림',
  '05_머신러닝.mal': '배우기(learn)·예측(predict)·무리 짓기',
  '06_파일_자동화.mal': '파일 만들기·합치기·이름 한꺼번에 바꾸기',
  '07_AI_활용.mal': 'Claude 에게 묻기 (API 열쇠 필요)',
  '08_숫자_맞히기.mal': 'ask 로 묻고 답하는 놀이',
};
const exDir = path.join(root, 'examples');
const examples = fs.readdirSync(exDir).filter(f => f.endsWith('.mal')).sort().map(f => ({
  file: f, title: f.replace(/^\d+_/, '').replace(/\.mal$/, '').replace(/_/g, ' '), desc: EX_META[f] || '',
  code: fs.readFileSync(path.join(exDir, f), 'utf8').replace(/\r\n/g, '\n'),
}));
const horses = fs.readFileSync(path.join(exDir, 'horses.csv'), 'utf8').replace(/^﻿/, '');

const esc = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const J = v => JSON.stringify(v);
const workerSrc = `const MAL_PY = ${J(malPy)};\nconst MALWEB_PY = ${J(rd('src/py/malweb.py'))};\n` + rd('src/worker/worker.js');
const ui = fs.readdirSync(path.join(root, 'src', 'js')).filter(f => f.endsWith('.js')).sort().map(f => `// ── src/js/${f}\n` + rd('src/js/' + f));
const code = `(() => {\n'use strict';\nconst APP_VER = ${J(ver)};\nconst PYODIDE_VER = ${J(PYO_VER)};\nconst PYODIDE_URL = ${J(PYO_URL)};\nconst AI_VERSION = ${J(aiVer)};\n` +
  `const DOCS = ${J(docs)};\nconst EXAMPLES = ${J(examples)};\nconst HORSES_CSV = ${J(horses)};\nconst WORKER_SRC = ${J(workerSrc)};\n` + ui.join('\n;\n') + '\n})();';
try { new Function(code); } catch (e) { console.error('화면 코드 문법 오류:', e.message); process.exit(1); }
try { new Function(workerSrc); } catch (e) { console.error('작업자 문법 오류:', e.message); process.exit(1); }

let page = rd('src/page.html');
if (!page.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
page = page.replace('/*@CODE@*/', () => esc(code));
const cut = page.indexOf('<div id="app">');
const headPart = page.slice(0, cut).trim(), bodyPart = page.slice(cut).trim();
const favicon = 'data:image/svg+xml,' + encodeURIComponent(rd('src/web/icon.svg'));
const SAFE = '<style>:root{padding-top:env(safe-area-inset-top,0px)}</style>';
const doc = extra => ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  `<meta name="description" content="${DESC}">`, `<link rel="icon" href="${favicon}">`, ...extra, headPart, SAFE, '</head>', '<body>', bodyPart, '</body>', '</html>', ''].join('\n');

const dist = outArg ? path.resolve(outArg) : path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const name = `Mal_v${ver}.html`;
const single = doc([]);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'mal');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId, name: 'Mal — 쉬운 프로그래밍', short_name: 'Mal', description: DESC,
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#E8EDF2', theme_color: THEME, categories: ['education', 'developer', 'productivity'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), rd('src/web/sw.js.tpl').replace(/__VER__/g, ver).replace(/__PYO__/g, PYO_VER));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'mal-font.otf', 'mal-font-OFL.txt'])
  fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 ${path.relative(root, web)} (${fs.readdirSync(web).length}개 파일, 앱 id ${appId}), 엔진 ${PYO_URL}`);

// PC 판 zip
if (!outArg) {
  const zipName = `Mal_v${ver}_PC.zip`;
  execFileSync('python3', [path.join(root, 'tools', 'pczip.py'), ver, path.join(dist, zipName)], { stdio: 'inherit' });
}
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
