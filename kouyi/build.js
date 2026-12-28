// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/중국어통역_v버전.html : 파일 하나로 여는 판(브라우저 인식기로 듣는다. 앱 인식기·번역기는 없다)
//  · dist/web/kouyi/           : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 앱 인식기·번역기의 실행기)
//  · --pages 폴더              : dist/web/kouyi/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/kouyi)
// 번역 일꾼(mt-worker.js)·소리 받는 일꾼(pcm-worklet.js)·실행기(ort.*)·말소리 가리기(vad.bin)는 나란히 일본어(../nihongo/src/asr)의 것을 빌드할 때 그대로 읽는다 → 여기서 고치지 말 것
// 모형 파일의 주소·지문은 src/asr/models.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const root = __dirname, NI = path.join(root, '..', 'nihongo');
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f));
const coreFiles = () => jsIn('src/core');
const modelFiles = () => require('./src/asr/models.js');
const earWorker = () => fs.readFileSync(path.join(root, 'src', 'asr', 'ear-worker.js'), 'utf8');
module.exports = { root, NI, coreFiles, modelFiles, earWorker };
if (require.main !== module) return;

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), args = process.argv.slice(2), used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, appId = opt('--id') || '/apps/kouyi/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '상대가 중국어로 말하면 중국어 문장과 우리말 번역을 보여 주고, 답 보기나 내 우리말을 중국어로 말해 주는 통역 앱. 받아 두면 인터넷이 없어도 돼요';
const THEME = '#8E1A20';
const shotFile = path.join(root, 'src', 'web', 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [];
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8');
const svg = fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8').trim(), qr = fs.readFileSync(path.join(root, 'src', 'web', 'qr.svg'), 'utf8').trim();
// 앱 인식기·번역기(웹 판만): 일꾼 코드는 화면 코드에 글로 넣고, 실행기 파일은 asr/ 에 둔다(지문은 압축을 푼 것으로 견준다)
const asrDir = path.join(NI, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin', 'try.mp3'], asrAt = f => (f === 'try.mp3' ? path.join(root, 'src', 'asr', f) : path.join(asrDir, f)), asrText = f => fs.readFileSync(asrAt(f), 'utf8');
const kit = { ear: earWorker(), mt: asrText('mt-worker.js'), pcm: asrText('pcm-worklet.js'), models: modelFiles(), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(asrAt(f)); return [f, { n: b.length, sha: sha(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b) }]; })) };
function mkCode(withKit) {
  let c = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...coreFiles(), ...jsIn('src/js')].map(read).join('\n;\n'))}\n})();`;
  for (const [k, v] of [['ICON', js(svg.replace('<svg ', '<svg aria-hidden="true" '))], ['QR', js(qr.replace('<svg ', '<svg aria-hidden="true" '))], ['KIT', withKit ? js(kit) : '{}']]) { const at = `'/*@${k}@*/'`; if (c.split(at).length !== 2) throw new Error('자리가 하나가 아님 ' + at); c = c.replace(at, () => v); }
  try { new Function(c); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
  return c;
}
const code = mkCode(false), webCode = mkCode(true);
const tpl = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!tpl.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
// 이 스크립트만 돌고, 정해 둔 서버로만 나갈 수 있게 막는다(키를 지키려고)
//  웹 판은 앱 인식기 때문에 셋을 더 연다: 이 스크립트가 만든 일꾼(blob:)과 웹어셈블리, 모형을 받을 허깅페이스와 실행기의 둘째 주소(이 저장소). eval 은 열지 않는다
const CSP = (src, own) => ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(src).digest('base64')}'${own ? " blob: 'wasm-unsafe-eval'" : ''}`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'media-src blob: data:',
  `connect-src 'self' https://api.anthropic.com https://texttospeech.googleapis.com https://api.mymemory.translated.net${own ? ' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com/jwlee1209-pixel/apps/' : ''}`, "manifest-src 'self'", `worker-src 'self'${own ? ' blob:' : ''}`, "base-uri 'none'", "form-action 'none'"].join('; ');
function doc(c, extra, own) {
  const page = tpl.replace('/*@CODE@*/', () => c), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), m = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
  if (!m) throw new Error('스크립트 자리를 찾지 못함');
  return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP(m[1], own)}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">',
    `<meta name="description" content="${DESC}">`, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`, ...extra, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');
}
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const name = `중국어통역_v${ver}.html`, single = doc(code, [], false);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'kouyi');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(path.join(web, 'asr'), { recursive: true });
const page = doc(webCode, ['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">'], true);
fs.writeFileSync(path.join(web, 'index.html'), page);
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: '중국어 통역', short_name: '중국어 통역', description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#F8F5F2', theme_color: THEME, categories: ['productivity', 'travel'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
  // 크롬 설치 창에 나오는 화면 사진(tools/shots.js 로 찍음), 이미 설치돼 있는지 알아보기(getInstalledRelatedApps)
  screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
for (const f of asrFiles) fs.copyFileSync(asrAt(f), path.join(web, 'asr', f));
fs.copyFileSync(path.join(root, 'src', 'asr', 'NOTICE.txt'), path.join(web, 'asr', 'NOTICE.txt'));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/kouyi ${(Buffer.byteLength(page) / 1024).toFixed(0)}KB (${fs.readdirSync(web).length}개, 앱 id ${appId})`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
