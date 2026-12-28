// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/영어통역_v버전.html          : 파일 하나로 여는 판
//  · dist/web/talk/                    : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 앱 인식기·번역기의 실행기)
//  · dist/artifact/index.html, thumb.png : claude.ai 아티팩트로 올리는 판(번역·목소리·음성 입력을 Claude 기능으로, 키 없음)
//  · --pages 폴더                      : dist/web/talk/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/talk)
// 코드: src/core/*.js(글 다듬기·묻는 글·문장 은행·대화·요금) + src/js/*.js(화면)를 한 스크립트로
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const root = __dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages');
const pagesDir = pagesArg ? path.resolve(pagesArg) : null;
const appId = opt('--id') || '/apps/talk/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '상대가 영어로 말하면 영어 문장과 우리말 번역을 보여 주고, 상황에 맞는 답 보기 가운데 하나를 누르면 영어로 말해 주는 통역 앱. 받아 두면 인터넷이 없어도 돼요';
const THEME = '#0A4A4E';
const SHOTS = JSON.parse(fs.readFileSync(path.join(root, 'src', 'web', 'shots.json'), 'utf8'));

const read = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => `// ── ${dir}/${f}\n` + fs.readFileSync(path.join(root, dir, f), 'utf8'));
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const svg = fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8').trim(), qr = fs.readFileSync(path.join(root, 'src', 'web', 'qr.svg'), 'utf8').trim();
// 개인 설정 private/personal.json(공개 저장소에 올리지 않음, .gitignore): 있으면 아티팩트 판에만 넣는다 — 내 소개(intro)·용어(terms)
const privFile = path.join(root, 'private', 'personal.json');
const priv = fs.existsSync(privFile) ? JSON.parse(fs.readFileSync(privFile, 'utf8')) : null;
const js = s => JSON.stringify(s).replace(/</g, '\\u003c');
const privJs = priv ? `// ── 개인 설정(아티팩트 판에만)\nMY_ME = ${js(String(priv.intro || ''))};\nMY_TERMS = ${js(String(priv.terms || ''))};` : '';
// 앱 인식기·번역기(웹 판만): 일꾼 코드는 화면 코드에 글로 넣고, 실행기 파일은 asr/ 에 둔다(지문은 압축을 푼 것으로 견준다)
const asrDir = path.join(root, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'mt.mjs', 'mt.bin', 'vad.bin', 'news.mp3'], asrText = f => fs.readFileSync(path.join(asrDir, f), 'utf8');
const kit = { ear: asrText('ear-worker.js'), mt: asrText('mt-worker.js'), en: asrText('en-worker.js'), my: asrText('my-worker.js'), pcm: asrText('pcm-worklet.js'), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(asrDir, f)); return [f, { n: b.length, sha: crypto.createHash('sha256').update(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).digest('hex') }]; })) };
const mkCode = (extra, withKit) => {
  const c = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...read('src/core'), ...(extra ? [extra] : []), ...read('src/js')].join('\n;\n'))}\n})();`;
  for (const k of ['ICON', 'QR', 'KIT']) if (!c.includes(`'/*@${k}@*/'`)) throw new Error(`자리 없음 /*@${k}@*/`);
  return c.replace("'/*@ICON@*/'", () => js(svg.replace('<svg ', '<svg aria-hidden="true" '))).replace("'/*@QR@*/'", () => js(qr.replace('<svg ', '<svg aria-hidden="true" '))).replace("'/*@KIT@*/'", () => (withKit ? js(kit) : '{}'));
};
const code = mkCode(''), webCode = mkCode('', true), artCode = mkCode(privJs);
for (const c of [code, webCode, artCode]) try { new Function(c); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
const tpl = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!tpl.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
const favicon = 'data:image/svg+xml,' + encodeURIComponent(svg);
// 웹·파일 판: 이 스크립트만 돌고, 정해 둔 서버로만 나갈 수 있게 막는다(키를 지키려고)
//  웹 판은 앱 인식기 때문에 셋을 더 연다: 이 스크립트가 만든 일꾼(blob:)과 웹어셈블리, 모형을 받을 허깅페이스와 실행기의 둘째 주소(이 저장소). eval 은 열지 않는다
const CSP = (src, own) => ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(src).digest('base64')}'${own ? " blob: 'wasm-unsafe-eval'" : ''}`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'media-src blob: data:',
  `connect-src 'self' https://api.anthropic.com https://texttospeech.googleapis.com https://api.mymemory.translated.net${own ? ' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com/jwlee1209-pixel/apps/' : ''}`, "manifest-src 'self'", `worker-src 'self'${own ? ' blob:' : ''}`, "base-uri 'none'", "form-action 'none'"].join('; ');
function doc(c, extra, guard) {
  const page = tpl.replace('/*@CODE@*/', () => c), cut = page.indexOf('<div id="app">');
  const head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), m = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
  if (!m) throw new Error('스크립트 자리를 찾지 못함');
  return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', ...(guard ? [`<meta http-equiv="Content-Security-Policy" content="${CSP(m[1], guard === 'own')}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">'] : []),
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">',
    `<meta name="description" content="${DESC}">`, `<link rel="icon" href="${favicon}">`, ...extra, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');
}
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const name = `영어통역_v${ver}.html`, single = doc(code, [], true);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'talk');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(web, { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(webCode, ['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">'], 'own'));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: '영어 통역', short_name: '영어 통역', description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#F3F7F6', theme_color: THEME, categories: ['productivity', 'travel'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
  // 크롬 설치 창에 나오는 화면 사진(tools/shots.js 로 찍음), 이미 설치돼 있는지 알아보기(getInstalledRelatedApps)
  screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
fs.mkdirSync(path.join(web, 'asr'));
for (const f of [...asrFiles, 'NOTICE.txt']) fs.copyFileSync(path.join(asrDir, f), path.join(web, 'asr', f));

// 아티팩트 판: 검색용 설명(claude:search)은 제목 바로 뒤에, 카드 그림은 문서 앞 8KB 안에 알린다
const SEARCH = '영어 통역 앱. 상대가 영어로 말하면 음성 입력으로 받아 영어 문장과 우리말 번역을 크게 보여 주고, 연설이나 뉴스처럼 쉬지 않고 말해도 단추를 다시 누를 때까지 들리는 대로 바로 번역한다. Claude가 상황에 맞는 답 보기 서너 개를 영어와 우리말로 만들고, 하나를 누르면 영어로 소리 내어 말한다. 하고 싶은 말을 우리말로 말하거나 쓰면 짧게·공손하게·자세히 세 가지 영어로 바꿔 준다. 입국심사·공항·식당·호텔·병원·회의와 경마장·종마목장·생산목장·트레이닝센터·재활목장·경매장 같은 상황을 고르면 그 자리에서 쓸 예시 문구가 묶음별로 나오고, 연습 문장으로 혼자 연습할 수 있다. 자주 쓰는 한마디, 상대에게 크게 보여 주기, 지난 대화, 초기화, 휴대폰에 앱으로 설치하는 QR이 있다. 실시간 통역, 대화 번역, 영어 회화 도우미.';
if ([...SEARCH].length > 600) throw new Error('검색용 설명이 600자를 넘음');
const art = path.join(dist, 'artifact');
fs.rmSync(art, { recursive: true, force: true });
fs.mkdirSync(art, { recursive: true });
const thumb = path.join(root, 'src', 'thumb.png'), hasThumb = fs.existsSync(thumb);
const artDoc = doc(artCode, [], false).replace('</title>', () => `</title>\n<meta name="claude:search" content="${SEARCH}">${hasThumb ? '\n<link rel="artifact-thumbnail" href="thumb.png">' : ''}`);
if (hasThumb) {
  const at = Buffer.byteLength(artDoc.slice(0, artDoc.indexOf('rel="artifact-thumbnail"')));
  if (at > 7000) throw new Error(`카드 그림 알림이 문서 앞 8KB 를 넘음(${at}바이트)`);
  fs.copyFileSync(thumb, path.join(art, 'thumb.png'));
}
fs.writeFileSync(path.join(art, 'index.html'), artDoc);
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/talk (${fs.readdirSync(web).length}개 파일, 앱 id ${appId}), 아티팩트 판 dist/artifact/index.html${hasThumb ? ' + thumb.png' : ''}${priv ? ' (개인 설정 넣음)' : ''}`);
if (pagesDir) {
  fs.rmSync(pagesDir, { recursive: true, force: true });
  fs.mkdirSync(pagesDir, { recursive: true });
  fs.cpSync(web, pagesDir, { recursive: true });
  console.log('Pages 폴더로 복사:', pagesDir);
}
