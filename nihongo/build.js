// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/나란히일본어_v버전.html : 파일 하나로 여는 판(기록은 그 브라우저)
//  · dist/web/nihongo/            : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 실시간 자막의 앱 안 인식기·번역기 실행기)
//  · --pages 폴더                 : dist/web/nihongo/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/nihongo)
// 코드: src/core/*.js(가나·활용·내용·복습 일정) + src/js/*.js(화면)를 한 스크립트로. src/asr/ 의 일꾼 코드는 글로 넣는다
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/nihongo/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '우리말과 같은 어순을 살려 자주 쓰는 명사·중요 동사·조사를 하루 15분씩 익히는 일본어 학습 앱';
const THEME = '#2B4A8C';

const read = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => `// ── ${dir}/${f}\n` + fs.readFileSync(path.join(root, dir, f), 'utf8'));
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
// 앱 안 인식기·번역기: 일꾼 코드는 화면에 글로 넣고, 실행기 파일은 웹 판의 asr/ 에 둔다(지문은 푼 것으로 견준다)
const KIT = "'@KIT@'", asrDir = path.join(root, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin', 'news.mp3'], asrText = f => fs.readFileSync(path.join(asrDir, f), 'utf8');
const kit = { ear: asrText('ear-worker.js'), mt: asrText('mt-worker.js'), pcm: asrText('pcm-worklet.js'), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(asrDir, f)); return [f, { n: b.length, sha: crypto.createHash('sha256').update(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).digest('hex') }]; })) };
const code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...read('src/core'), ...read('src/js')].join('\n;\n'))}\n})();`.replace(KIT, () => JSON.stringify(kit).replace(/</g, '\\u003c'));
if (code.includes(KIT)) throw new Error('자리 없음 ' + KIT);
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
const name = `나란히일본어_v${ver}.html`;
const single = doc([]);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'nihongo');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
const manifest = {
  id: appId, name: '나란히 일본어', short_name: '나란히 일본어', description: DESC,
  lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#EDF0F5', theme_color: THEME, categories: ['education'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
};
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
fs.mkdirSync(path.join(web, 'asr'));
for (const f of [...asrFiles, 'NOTICE.txt']) fs.copyFileSync(path.join(asrDir, f), path.join(web, 'asr', f));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/nihongo (${fs.readdirSync(web).length}개 파일, 앱 id ${appId})`);
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  fs.cpSync(web, pagesDir, { recursive: true });
  console.log('Pages 폴더로 복사:', pagesDir);
}
