// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/영어입트기_v버전.html : 파일 하나로 여는 판(기록은 그 브라우저)
//  · dist/web/speak/               : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘)
//  · dist/artifact/index.html, thumb.png : claude.ai 아티팩트로 올리는 판(Claude 목소리·Claude 음성 입력·Claude 저장소, 서비스 워커 없음)
//                                   thumb.png 는 갤러리 카드 그림(src/thumb.png, tools/thumb.js 로 만듦)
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
const DESC = '말한 영어를 글로 바꿔 문법·발음·유창성을 자동 평가하고, 하루 30분(복습·쉐도잉·패턴·실전 회화·교정) 중 20분 넘게 직접 영어로 말하는 훈련 앱 — 따라 말하기와 발음 교정, 핵심 회화 패턴 100, 3초 즉문즉답, 쉐도잉 5단계, 4-3-2 반복 말하기, 업무 상황 대화, 이메일로 말하기, 6개월 로드맵과 성과지표';
const THEME = '#5B3FD9';

const read = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => `// ── ${dir}/${f}\n` + fs.readFileSync(path.join(root, dir, f), 'utf8'));
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
// 개인 설정 private/personal.json(공개 저장소에 올리지 않음, .gitignore): 있으면 아티팩트 판에만 넣는다 — 4-3-2 내 주제, 코치 지시문 내 소개
const privFile = path.join(root, 'private', 'personal.json');
const priv = fs.existsSync(privFile) ? JSON.parse(fs.readFileSync(privFile, 'utf8')) : null;
const privJs = priv ? `// ── 개인 설정(아티팩트 판에만)\nconst PRIVATE = ${JSON.stringify(priv).replace(/</g, '\\u003c')};\nif (Array.isArray(PRIVATE.topics)) FLU_TOPICS.push(...PRIVATE.topics.map(t => Object.assign({ mine: true }, t)));\nif (PRIVATE.intro) COACH_INTRO_DEFAULT = PRIVATE.intro;` : '';
const mkCode = extra => `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...read('src/core'), ...(extra ? [extra] : []), ...read('src/js')].join('\n;\n'))}\n})();`;
const code = mkCode(''), artCode = mkCode(privJs);
for (const c of [code, artCode]) try { new Function(c); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
const tpl = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!tpl.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
const parts = c => { const page = tpl.replace('/*@CODE@*/', () => c), cut = page.indexOf('<div id="app">'); return [page.slice(0, cut).trim(), page.slice(cut).trim()]; };
let [headPart, bodyPart] = parts(code);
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
const SEARCH = '영어 말하기 연습·평가 앱. 말하기 평가(v2.0)는 질문에 답하기·주제로 말하기·소리 내어 읽기·자유롭게 말하기 중 하나를 고르고 말하면 음성 인식으로 글로 바꿔 보여 주고, 문법(Claude 평가 또는 자주 틀리는 유형 규칙 검사)·발음(인식 명료도와 고친 문장 읽기 점수)·유창성(1분에 낱말, 1~3초·3초 넘는 멈춤, 평균 연속 낱말, 되풀이·군말)을 점수와 고칠 점으로 자동 평가하고 점수 변화를 그래프로 남긴다. 자주 쓰는 영어 문장을 하루 10개씩 듣고 따라 말하면 음성 입력으로 낱말마다 채점하고, 틀린 소리의 원인(r/l, th, f/p 등)과 고치는 법을 알려 준다. 강세는 굵은 보라색으로, 이어 말하기·쉬는 곳·끝 억양까지 표시한 문장으로 30일 과정과 복습 일정을 따라간다. 핵심 회화 패턴 100개(I was wondering if ~, I\'m concerned about ~ 등)는 앞부분을 덩어리로 익히고 뒷부분만 바꿔 말하며, 내가 만든 문장은 Claude가 다듬어 준다. 3초 즉문즉답은 질문을 듣고 3초 안에 입을 떼는 순발력 훈련으로, 답을 시작하기까지 걸린 시간을 재고 Well, let me think 같은 시간 버는 표현을 익힌다. 쉐도잉 5단계(글 없이 듣기 → 글 확인 → 리듬 따라 5번 → 보지 않고 → 바꿔 말하기), 같은 주제를 4·3·2분으로 줄여 세 번 말하며 3초 넘는 멈춤을 재는 4-3-2 말하기, 조교사 통화·경매장·입국심사 같은 업무 상황 대화(Claude와 자유 대화 후 틀린 표현을 스스로 고쳐 보기), 받은 업무 이메일로 말하기, 하루 30분 프로그램과 요일별 주제, 6개월 로드맵과 응답 순발력·듣기·유창성 성과지표. 영어 스피킹·발음 교정·쉐도잉·패턴 영어·순발력·영어 회화 훈련 앱.';
const art = path.join(dist, 'artifact');
fs.rmSync(art, { recursive: true, force: true });
fs.mkdirSync(art, { recursive: true });
[headPart, bodyPart] = parts(artCode);
// 갤러리 카드 그림(v2.1): 제목 바로 뒤에 알리고(문서 앞 8KB 안이어야 읽힌다) 그림 파일을 함께 올린다
const thumb = path.join(root, 'src', 'thumb.png');
const hasThumb = fs.existsSync(thumb);
const artDoc = doc([]).replace('</title>', `</title>${hasThumb ? '\n<link rel="artifact-thumbnail" href="thumb.png">' : ''}\n<meta name="claude:search" content="${SEARCH}">`);
if (!artDoc.includes('claude:search')) throw new Error('claude:search 자리 없음');
if (hasThumb) {
  const at = Buffer.byteLength(artDoc.slice(0, artDoc.indexOf('rel="artifact-thumbnail"')));
  if (at > 7000) throw new Error(`카드 그림 알림이 문서 앞 8KB 를 넘음(${at}바이트)`);
  fs.copyFileSync(thumb, path.join(art, 'thumb.png'));
}
fs.writeFileSync(path.join(art, 'index.html'), artDoc);
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/speak (${fs.readdirSync(web).length}개 파일, 앱 id ${appId}), 아티팩트 판 dist/artifact/index.html${hasThumb ? ' + thumb.png' : ''}`);
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const f of fs.readdirSync(web)) fs.copyFileSync(path.join(web, f), path.join(pagesDir, f));
  console.log('Pages 폴더로 복사:', pagesDir);
}
