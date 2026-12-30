// 빌드: node build.js [버전] [--pages 폴더]
//  · dist/마음통역_v버전.html : 파일 하나로 여는 판(브라우저 인식기로 듣는다. 앱 인식기는 없다)
//  · dist/web/maum/          : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘·글꼴, asr/ 앱 인식기의 실행기)
//  · --pages 폴더            : dist/web/maum/ 을 그 폴더로 복사(GitHub Pages: apps 저장소 docs/maum)
// 우리말 인식기의 일꾼과 모형 목록은 중국어 통역(../kouyi/src/asr), 실행기·말소리 가리기·소리 받기는 나란히 일본어(../nihongo/src/asr)의 것을 그대로 읽는다 → 여기서 고치지 말 것
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const root = __dirname, NI = path.join(root, '..', 'nihongo', 'src', 'asr'), KO = path.join(root, '..', 'kouyi', 'src', 'asr');
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f));
const text = f => fs.readFileSync(path.join(root, f), 'utf8'), sha = b => crypto.createHash('sha256').update(b).digest('hex');
const codeOf = () => `${require('./data.js').dataCode()}\n;\n` + [...jsIn('src/core'), ...jsIn('src/js')].map(f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8')).join('\n;\n');
const asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin'];
const kitOf = () => ({ ear: fs.readFileSync(path.join(KO, 'ear-worker.js'), 'utf8'), pcm: fs.readFileSync(path.join(NI, 'pcm-worklet.js'), 'utf8'), models: require(path.join(KO, 'models.js')).my,
  files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(NI, f)); return [f, { n: b.length, sha: sha(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b) }]; })) });      // 지문은 압축을 푼 것으로 견준다
module.exports = { root, NI, KO, jsIn, codeOf, kitOf };
if (require.main !== module) return;

const pkg = JSON.parse(text('package.json')), args = process.argv.slice(2), used = new Set();
const opt = n => { const i = args.indexOf(n); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const NAME = '마음 통역', DESC = '말을 걸거나 답하기 어려울 때 곁에서 돕는 우리말 통역. 자리에 맞는 말 걸기, 상대 말의 뜻과 답 보기, 속마음을 건넬 말로 바꾸기, 대화 맺기와 연습까지', appId = '/apps/maum/', THEME = '#46374F';
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const dist = path.join(root, 'dist'), web = path.join(dist, 'web', 'maum'), W = path.join(root, 'src', 'web'), svg = text('src/web/icon.svg').trim(), qr = text('src/web/qr.svg').trim(), tpl = text('src/page.html');
for (const x of ['/*@CODE@*/', '/*@FONT@*/']) if (tpl.split(x).length !== 2) throw new Error('자리가 하나가 아님 ' + x);
const src = codeOf(), mkCode = kit => {
  let c = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc(src)}\n})();`;
  for (const [k, v] of [['ICON', js(svg.replace('<svg ', '<svg aria-hidden="true" '))], ['QR', js(qr.replace('<svg ', '<svg aria-hidden="true" '))], ['KIT', kit ? js(kit) : '{}']]) { const at = `'/*@${k}@*/'`; if (c.split(at).length !== 2) throw new Error('자리가 하나가 아님 ' + at); c = c.replace(at, () => v); }
  try { new Function(c); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
  return c;
};
// 이 스크립트만 돌고, 정해 둔 서버로만 나갈 수 있게 막는다(키와 상대의 말을 지키려고)
//  웹 판은 앱 인식기 때문에 셋을 더 연다: 이 스크립트가 만든 일꾼(blob:)과 웹어셈블리, 모형을 받을 허깅페이스와 실행기의 둘째 주소(이 저장소). eval 은 열지 않는다
const CSP = (c, own) => ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(c).digest('base64')}'${own ? " blob: 'wasm-unsafe-eval'" : ''}`, "style-src 'unsafe-inline'", `font-src ${own ? "'self'" : 'data:'}`, "img-src 'self' data:",
  `connect-src https://api.anthropic.com${own ? " 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com/jwlee1209-pixel/apps/" : ''}`, "manifest-src 'self'", `worker-src 'self'${own ? ' blob:' : ''}`, "base-uri 'none'", "form-action 'none'"].join('; ');
const doc = (c, font, extra, own) => {
  const page = tpl.replace('/*@FONT@*/', () => `@font-face{font-family:"Maum Say";src:url(${font}) format("woff2");font-weight:540;font-display:swap}`).replace('/*@CODE@*/', () => c), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), m = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
  if (!m) throw new Error('스크립트 자리를 찾지 못함');
  return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP(m[1], own)}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">', `<meta name="theme-color" content="${THEME}">`, `<meta name="description" content="${DESC}">`, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`, ...extra, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');
};
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(web, 'asr'), { recursive: true });
const woff = fs.readFileSync(path.join(W, 'say.woff2')), file = `마음통역_v${ver}.html`, single = doc(mkCode(null), 'data:font/woff2;base64,' + woff.toString('base64'), [], false);
fs.writeFileSync(path.join(dist, file), single);
const page = doc(mkCode(kitOf()), 'say.woff2', ['<link rel="manifest" href="manifest.json">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">', '<link rel="preload" href="say.woff2" as="font" type="font/woff2" crossorigin>'], true);
fs.writeFileSync(path.join(web, 'index.html'), page);
const shotFile = path.join(W, 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [], icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: NAME, short_name: NAME, description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#F3F3F6', theme_color: THEME, categories: ['lifestyle', 'productivity'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
  screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), text('src/web/sw.js.tpl').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'say.woff2', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(W, f), path.join(web, f));
fs.copyFileSync(path.join(W, 'FONT-LICENSE.txt'), path.join(web, 'FONT-LICENSE.txt'));
for (const f of asrFiles) fs.copyFileSync(path.join(NI, f), path.join(web, 'asr', f));
fs.copyFileSync(path.join(root, 'src', 'asr', 'NOTICE.txt'), path.join(web, 'asr', 'NOTICE.txt'));
console.log(`빌드 v${ver}: ${file} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 ${(Buffer.byteLength(page) / 1024).toFixed(0)}KB`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
