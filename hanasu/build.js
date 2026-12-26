// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/일본어입트기_v버전.html : 파일 하나로 여는 판(기록은 그 브라우저)
//  · dist/web/hanasu/             : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 앱 안 인식기의 실행기)
//  · --pages 폴더                 : dist/web/hanasu/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/hanasu)
// 내용(단원·낱말·문장·가나·활용)과 앱 안 인식기는 나란히 일본어(../nihongo)의 것을 빌드할 때 그대로 읽는다 → 그쪽 파일 한 곳만 고치면 된다
//  · NIHONGO_CORE 의 파일을 앞에, 이 앱의 src/data·src/core·src/js 를 뒤에 이어 한 스크립트로
//  · 일꾼 = nihongo/src/asr/ear-worker.js(소리 다루기·말소리 가리기) + src/asr/say-worker.js(채점)
//  · 모형 파일의 주소·지문은 nihongo/src/js/53-kit.js 에서 뽑는다(두 앱이 같은 창고 nihongo-asr 를 쓰므로 늘 같아야 한다)
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const root = __dirname, NI = path.join(root, '..', 'nihongo');
const NIHONGO_CORE = ['00-kana.js', '02-hangul.js', '04-furi.js', '06-ko.js', '08-ja.js', '10-sent.js', '12-voice.js', '20-words.js', '22-particles.js', '30-data.js'];
const jsIn = dir => (fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f)) : []);
const coreFiles = () => [...NIHONGO_CORE.map(f => path.join(NI, 'src', 'core', f)), ...jsIn('src/data'), ...jsIn('src/core')];
// 나란히 일본어의 받기 목록에서 인식기 파일들 { id, dl, sha, at: [주소…] }
function earFiles() {
  const s = fs.readFileSync(path.join(NI, 'src', 'js', '53-kit.js'), 'utf8'), hf = (/HF = '([^']+)'/.exec(s) || [])[1], base = {};
  for (const m of s.matchAll(/const (\w+At) = f => \[([^\]]+)\]/g)) base[m[1]] = [...m[2].matchAll(/HF \+ '([^']+)' \+ f/g)].map(x => hf + x[1]);
  const ear = s.slice(s.indexOf('  ear: {'), s.indexOf('  ko: {'));
  const out = [...ear.matchAll(/id: '(\w+)', dl: (\d+), sha: '([0-9a-f]{64})', at: (\w+At)\('([^']+)'\)/g)].map(m => ({ id: m[1], dl: +m[2], sha: m[3], at: base[m[4]].map(b => b + m[5]) }));
  if (out.map(x => x.id).join() !== 'enc,dec,join,tok' || out.some(x => x.at.length < 2)) throw new Error('나란히 일본어의 인식기 목록(53-kit.js)을 읽지 못함: 꼴이 바뀌었는지 볼 것');
  return out;
}
const EAR_CUT = '\nlet ear = null, run = null';      // 이 뒤는 실시간 자막의 진행이라 쓰지 않는다
function workerCode() {
  const base = fs.readFileSync(path.join(NI, 'src', 'asr', 'ear-worker.js'), 'utf8'), k = base.indexOf(EAR_CUT);
  if (k < 0) throw new Error('ear-worker.js 에서 자를 자리를 찾지 못함: 나란히 일본어의 일꾼이 바뀌었는지 볼 것');
  return base.slice(0, k) + '\n' + fs.readFileSync(path.join(root, 'src', 'asr', 'say-worker.js'), 'utf8');
}
module.exports = { root, NI, NIHONGO_CORE, coreFiles, earFiles, workerCode };
if (require.main !== module) return;

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), args = process.argv.slice(2), used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, appId = opt('--id') || '/apps/hanasu/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '우리말과 같은 어순을 살려 덩이째 소리 내어 말하는 하루 15분 일본어 말하기 훈련 — 따라 말하기, 우리말 보고 말하기, 명사 갈아 끼우기, 긴소리·っ 같은 발음 채점';
const THEME = '#17614B';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const read = f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8');
// 앱 안 인식기: 일꾼 코드는 화면에 글로 넣고, 실행기 파일은 웹 판의 asr/ 에 둔다(지문은 압축을 푼 것으로 견준다)
const asrDir = path.join(NI, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin'];
const kit = { say: workerCode(), pcm: fs.readFileSync(path.join(asrDir, 'pcm-worklet.js'), 'utf8'), models: earFiles(), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(asrDir, f)); return [f, { n: b.length, sha: sha(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b) }]; })) };
const svg = fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8').trim();
let code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc([...coreFiles(), ...jsIn('src/js')].map(read).join('\n;\n'))}\n})();`;
for (const [k, v] of [["'@KIT@'", js(kit)], ["'@ICON@'", js(svg.replace('<svg ', '<svg aria-hidden="true" '))]]) { if (code.split(k).length !== 2) throw new Error('자리가 하나가 아님 ' + k); code = code.replace(k, () => v); }
try { new Function(code); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
const tpl = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
if (!tpl.includes('/*@CODE@*/')) throw new Error('자리 없음 /*@CODE@*/');
const page = tpl.replace('/*@CODE@*/', () => code), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), script = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
if (!script) throw new Error('스크립트 자리를 찾지 못함');
// 이 스크립트만 돌고, 정해 둔 서버로만 나갈 수 있다(구글 키를 지키려고). 일꾼(blob:)과 웹어셈블리는 앱 안 인식기 때문에 연다. eval 은 막힌 채
const CSP = ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(script[1]).digest('base64')}' blob: data: 'wasm-unsafe-eval'`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'media-src blob: data:',
  "connect-src 'self' https://jwlee1209-pixel.github.io https://texttospeech.googleapis.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com/jwlee1209-pixel/apps/", "manifest-src 'self'", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'none'"].join('; ');
const doc = extra => ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">', `<meta name="description" content="${DESC}">`,
  `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`, ...extra, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const name = `일본어입트기_v${ver}.html`, single = doc([]);
fs.writeFileSync(path.join(dist, name), single);
const web = path.join(dist, 'web', 'hanasu');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(path.join(web, 'asr'), { recursive: true });
fs.writeFileSync(path.join(web, 'index.html'), doc(['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">']));
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: '일본어 입 트기', short_name: '일본어 입 트기', description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#EFF3EF', theme_color: THEME, categories: ['education'], icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
for (const f of asrFiles) fs.copyFileSync(path.join(asrDir, f), path.join(web, 'asr', f));
fs.copyFileSync(path.join(root, 'src', 'asr', 'NOTICE.txt'), path.join(web, 'asr', 'NOTICE.txt'));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/hanasu (${fs.readdirSync(web).length}개, 앱 id ${appId})`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
