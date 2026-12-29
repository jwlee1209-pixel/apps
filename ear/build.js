// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/artifact/index.html, thumb.png : claude.ai 아티팩트로 올리는 판(v1.11부터 온전한 문서, Claude 목소리·음성 입력·지문 만들기·Claude 저장소)
//  · dist/영어귀트기_v버전.html          : 파일 하나로 여는 판(기기 목소리, 기록은 그 브라우저, 기록 파일 저장·불러오기)
//  · dist/web/ear/                        : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 실시간 자막의 앱 안 인식기·번역기 실행기)
//  · --pages 폴더                         : dist/web/ear/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/ear)
//  · --id 경로                            : 앱 정체성(웹 주소의 경로와 같게, 기본 /apps/ear/)
// 세 판은 같은 src/page.html 에서 나온다. 페이지는 window.claude 가 있으면(아티팩트 안) Claude 기능을 켠다.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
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
// 실시간 자막의 앱 안 인식기·번역기: 일꾼 코드는 화면에 글로 넣고, 실행기 파일은 웹 판의 asr/ 에 둔다(지문은 푼 것으로 견준다). 아티팩트 판에서는 쓸 수 없어 넣지 않는다
const KIT = "'@KIT@'", asrDir = path.join(root, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'mt.mjs', 'mt.bin', 'news.mp3'];
if (page.split(KIT).length !== 2) throw new Error('자리 없음 ' + KIT);
const asrText = f => fs.readFileSync(path.join(asrDir, f), 'utf8');
const kit = { ear: asrText('ear-worker.js'), mt: asrText('mt-worker.js'), pcm: asrText('pcm-worklet.js'), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(asrDir, f)); return [f, { n: b.length, sha: crypto.createHash('sha256').update(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).digest('hex') }]; })) };
// 앱 안 번역기·크롬 번역기·무료 번역기가 낸 우리말을 높임말로: 규칙은 영어 통역과 한 파일(talk/src/core/57-high.js)을 함께 쓴다. Claude 번역만 쓰는 아티팩트 판에는 넣지 않는다
const HIGH = "'@HIGH@'", high = fs.readFileSync(path.join(root, '..', 'talk', 'src', 'core', '57-high.js'), 'utf8').trim();
if (page.split(HIGH).length !== 2 || !/^function koHigh\(ko, en, sit, mine\)/m.test(high)) throw new Error('자리 없음 ' + HIGH);
const artPage = page.replace(KIT, () => '{}').replace(HIGH, () => 'ko => ko');
page = page.replace(KIT, () => JSON.stringify(kit).replace(/</g, '\\u003c')).replace(HIGH, () => `(() => {\nconst squash = s => LINES.squash(s);\n${high}\nreturn (ko, en) => koHigh(ko, en, 'live');\n})()`);
const code = page.match(/<script>([\s\S]*)<\/script>/);
try { new Function(code[1]); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
const THUMB = '<!--@THUMB@-->';
if (!page.includes(THUMB)) throw new Error('자리 없음 ' + THUMB);
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });

// 온전한 HTML 문서: 앞부분(제목·글꼴·스타일)은 head 로, 화면·스크립트는 body 로.
// 안전 영역(노치) 여백은 :root 에 준다(.deck·.bar 의 음수 여백과 짝)
const parts = src => {
  const frag = src.replace(THUMB + '\n', '').replace(THUMB, ''), cut = frag.indexOf('<div id="app">');
  if (cut < 0) throw new Error('자리 없음 <div id="app">');
  return [frag.slice(0, cut).replace(/<meta name="claude:viewport-fit-sides"[^>]*>\n?/, '').trim(), frag.slice(cut).trim()];
};
const favicon = 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8'));
const SAFE = '<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}</style>';
const doc = (extra, src = page) => { const [headPart, bodyPart] = parts(src); return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  `<meta name="description" content="${DESC}">`, `<link rel="icon" href="${favicon}">`, ...extra, headPart, SAFE, '</head>', '<body>', bodyPart, '</body>', '</html>', ''].join('\n'); };
const name = `영어귀트기_v${ver}.html`;
const single = doc([]);

// 1) 아티팩트 판: 같은 문서에 갤러리 카드 그림(src/thumb.png, tools/thumb.js)과 검색용 설명(claude:search)을 제목 바로 뒤에 넣는다.
//    v1.10까지는 claude.ai 가 문서 뼈대를 씌웠지만, 파일로 올리는 도구(publish_files)는 온전한 문서를 받는다
const SEARCH = '영어 듣기 훈련 앱. 하루 15분 동안 헷갈리는 소리(r/l, f/p, ee/i 등)를 가려 듣고, 이어지며 바뀌는 소리(연음 8가지)를 익히고, 들리는 대로 받아쓰고, 따라 말한 뒤, 조금 더 빠르게 통으로 듣는다. 받아쓰기는 낱말마다 채점하고, 잘 들리면 듣는 빠르기가 0.75배에서 1.5배까지 저절로 오른다. 영화·드라마 영어 자막 파일로 한 문장씩 받아쓰며 우리말 해석을 볼 수 있고, 놓친 문장은 1·3·7·14일 뒤에 다시 나온다. 영어 뉴스·강의를 틀어 두면 들리는 대로 영어와 우리말 실시간 자막을 보여 주고, 그 문장으로 받아쓰기를 잇는다. 파란 판에 지금 빠르기와 지난 4주 달력이 보인다. 영어 리스닝·딕테이션·쉐도잉·라이브 캡션.';
if (/["<>&]/.test(SEARCH) || SEARCH.length > 600) throw new Error('검색용 설명: 따옴표·꺾쇠가 있거나 600자를 넘음');
const thumb = path.join(root, 'src', 'thumb.png'), hasThumb = fs.existsSync(thumb);
const art = path.join(dist, 'artifact');
fs.rmSync(art, { recursive: true, force: true });
fs.mkdirSync(art, { recursive: true });
const artDoc = doc([], artPage).replace('</title>', `</title>${hasThumb ? '\n<link rel="artifact-thumbnail" href="thumb.png">' : ''}\n<meta name="claude:search" content="${SEARCH}">\n<meta name="claude:viewport-fit-sides" content="cover">`);
if (!artDoc.includes('claude:search')) throw new Error('자리 없음 </title>');
if (hasThumb) {
  const at = Buffer.byteLength(artDoc.slice(0, artDoc.indexOf('rel="artifact-thumbnail"')));
  if (at > 7000) throw new Error(`카드 그림 알림이 문서 앞 8KB 를 넘음(${at}바이트)`);
  fs.copyFileSync(thumb, path.join(art, 'thumb.png'));
}
fs.writeFileSync(path.join(art, 'index.html'), artDoc);

// 2) 파일 판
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
fs.mkdirSync(path.join(web, 'asr'));
for (const f of [...asrFiles, 'NOTICE.txt']) fs.copyFileSync(path.join(asrDir, f), path.join(web, 'asr', f));
console.log(`빌드 v${ver}: 아티팩트 판 dist/artifact (${fs.readdirSync(art).join(', ')}), ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/ear (${fs.readdirSync(web).length}개 파일, 앱 id ${appId})`);

if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  fs.cpSync(web, pagesDir, { recursive: true });
  console.log('Pages 폴더로 복사:', pagesDir);
}
