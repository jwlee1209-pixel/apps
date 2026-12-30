// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/web/sleep/ : 웹 주소에 올리는 판(설치형 앱). 마이크·화면 켜 두기·설치가 https 주소에서만 되므로 파일 하나로 여는 판은 만들지 않는다
//  · --pages 폴더    : dist/web/sleep/ 을 그 폴더로 복사(GitHub Pages: apps 저장소 docs/sleep)
// 실행기(ort.mjs·ort.bin)는 나란히 일본어(../nihongo/src/asr)의 것을 빌드할 때 그대로 읽는다 → 여기서 고치지 말 것
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = __dirname, NI = path.join(root, '..', 'nihongo', 'src', 'asr');
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f));
const coreFiles = () => jsIn('src/core'), text = f => fs.readFileSync(path.join(root, f), 'utf8');
module.exports = { root, NI, coreFiles };
if (require.main !== module) return;

const pkg = JSON.parse(text('package.json')), args = process.argv.slice(2), used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, appId = opt('--id') || '/apps/sleep/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '자다 깼을 때 화면을 두 번 두드리면 느린 이야기가 나오고 저절로 꺼지는 잠 도우미. 코골이를 듣고, 저녁에 할 일과 아침 기록, 진료용 요약까지';
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8');
const svg = text('src/web/icon.svg').trim(), qr = text('src/web/qr.svg').trim();
// 코골이 듣기: 일꾼 코드는 화면 코드에 글로 넣고, 큰 파일은 ear/ 에 둔다(지문이 맞아야 쓴다)
const earAt = f => (f === 'yamnet.bin' ? path.join(root, 'src', 'ear', f) : path.join(NI, f)), earFiles = ['ort.mjs', 'ort.bin', 'yamnet.bin'];
const kit = { ear: text('src/ear/ear-worker.js'), files: Object.fromEntries(earFiles.map(f => { const b = fs.readFileSync(earAt(f)); return [f, { n: b.length, sha: sha(b) }]; })) };
const synth = `const mod = (a, n) => ((a % n) + n) % n;\n${text('src/core/50-synth.js')}\nonmessage = e => { const m = e.data, ch = noiseOfKind(m.id, m.rate); postMessage({ n: m.n, ch }, ch.map(c => c.buffer)); };`;
// 이야기 목소리: tools/voice.py 가 만든 것. 파일이 색인의 지문과 맞는지 보고 담는다
const audio = JSON.parse(text('src/audio/index.json')), clips = [];
for (const s of audio.stories) for (const v in s.file) { const f = path.join(root, 'src', 'audio', v, s.id + '.webm'), b = fs.readFileSync(f); if (sha(b).slice(0, 16) !== s.file[v].sha) throw new Error('색인과 다른 소리 파일: ' + f); clips.push([f, `${v}-${s.id}.webm`]); }
for (const s of audio.stories) if (!s.file.f || !s.file.m) console.warn('목소리가 하나뿐인 이야기:', s.id);

let code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...coreFiles(), ...jsIn('src/js')].map(read).join('\n;\n'))}\n})();`;
for (const [k, v] of [["'/*@ICON@*/'", js(svg.replace('<svg ', '<svg aria-hidden="true" '))], ["'/*@QR@*/'", js(qr.replace('<svg ', '<svg aria-hidden="true" '))], ["'@KIT@'", js(kit)], ["'@SYNTH@'", js(synth)], ["'@AUDIO@'", js(audio)]]) { if (code.split(k).length !== 2) throw new Error('자리가 하나가 아님 ' + k); code = code.replace(k, () => v); }
try { new Function(code); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
// 글꼴 주소에 지문을 붙인다. 붙이지 않으면 새 판을 처음 열 때 옛 판이 간직한 글꼴이 나와, 새로 담은 글자만 다른 모양으로 보인다
const FONT = `batang.woff2?${sha(fs.readFileSync(path.join(root, 'src', 'web', 'batang.woff2'))).slice(0, 8)}`;
const tpl = text('src/page.html').replace('/*@FONT@*/', `@font-face{font-family:"Danjam Batang";src:url(${FONT}) format("woff2");font-weight:700;font-display:swap}`);
if (!tpl.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
// 이 스크립트만 돌고 이 주소 밖으로는 아무것도 나가지 못하게 막는다: 코골이 소리와 기록이 새어 나갈 길이 없다
//  blob: 는 스스로 만든 일꾼과 소리, wasm-unsafe-eval 은 코골이를 가려내는 실행기 때문
const CSP = c => ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(c).digest('base64')}' blob: 'wasm-unsafe-eval'`, "style-src 'unsafe-inline'", "font-src 'self'", "img-src 'self' data:", 'media-src blob:', "connect-src 'self'", "manifest-src 'self'", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'none'"].join('; ');
const page = tpl.replace('/*@CODE@*/', () => code), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), m = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
const html = ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP(m[1])}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">', `<meta name="description" content="${DESC}">`,
  `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`, '<link rel="manifest" href="manifest.json">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">', `<link rel="preload" href="${FONT}" as="font" type="font/woff2" crossorigin>`, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');

const web = path.join(root, 'dist', 'web', 'sleep');
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.mkdirSync(path.join(web, 'ear'), { recursive: true }); fs.mkdirSync(path.join(web, 'audio'));
fs.writeFileSync(path.join(web, 'index.html'), html);
const shotFile = path.join(root, 'src', 'web', 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [];
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: '단잠 길잡이', short_name: '단잠 길잡이', description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#0E1328', theme_color: '#0E1328', categories: ['health', 'lifestyle'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
  screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), text('src/web/sw.js.tpl').replace('__VER__', ver).replace('__FONT__', FONT));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'batang.woff2', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
for (const f of earFiles) fs.copyFileSync(earAt(f), path.join(web, 'ear', f));
for (const f of ['NOTICE.txt', 'LICENSE-APACHE-2.0.txt']) fs.copyFileSync(path.join(root, 'src', 'ear', f), path.join(web, 'ear', f));
for (const [f, to] of clips) fs.copyFileSync(f, path.join(web, 'audio', to));
const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`빌드 v${ver}: dist/web/sleep ${(size(web) / 1e6).toFixed(1)}MB (화면 ${(Buffer.byteLength(html) / 1024).toFixed(0)}KB, 소리 파일 ${clips.length}개, 앱 id ${appId})`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
