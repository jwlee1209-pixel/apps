// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/일본어통역_v버전.html : 파일 하나로 여는 판(브라우저 인식기로 듣는다)
//  · dist/web/tsuyaku/         : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 앱 인식기·번역기의 실행기)
//  · --pages 폴더              : dist/web/tsuyaku/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/tsuyaku)
// 일본어를 다루는 코드와 앱 인식기는 나란히 일본어(../nihongo)의 것을 빌드할 때 그대로 읽는다 → 그쪽 파일 한 곳만 고치면 된다(여기서 고치지 말 것)
//  · NIHONGO_CORE 의 파일을 앞에, 이 앱의 src/core·src/js 를 뒤에 이어 한 스크립트로. 이름이 겹치면 빌드가 멈춘다
//  · 일꾼 = nihongo/src/asr/ear-worker.js + src/asr/ear-bias.js(귀 기울이기)
//  · 모형 파일의 주소·지문은 nihongo/src/js/53-kit.js 에서 뽑는다(세 앱이 같은 창고 nihongo-asr 를 쓰므로 늘 같아야 한다)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const root = __dirname, NI = path.join(root, '..', 'nihongo');
const NIHONGO_CORE = ['00-kana.js', '02-hangul.js', '04-furi.js', '12-voice.js', '60-live.js', '70-own.js'];
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f));
const coreFiles = () => [...NIHONGO_CORE.map(f => path.join(NI, 'src', 'core', f)), ...jsIn('src/core')];
// 나란히 일본어의 받기 목록에서 모형 파일들 { ear: [{ id, dl, sha, at: [주소…] }…], ko: […] }
function modelFiles() {
  const s = fs.readFileSync(path.join(NI, 'src', 'js', '53-kit.js'), 'utf8'), hf = (/HF = '([^']+)'/.exec(s) || [])[1], base = {};
  for (const m of s.matchAll(/const (\w+At) = f => \[([^\]]+)\]/g)) base[m[1]] = [...m[2].matchAll(/HF \+ '([^']+)' \+ f/g)].map(x => hf + x[1]);
  const a = s.indexOf('  ear: {'), b = s.indexOf('  ko: {'), pick = t => [...t.matchAll(/id: '(\w+)', dl: (\d+), sha: '([0-9a-f]{64})', at: (\w+At)\('([^']+)'\)/g)].map(m => ({ id: m[1], dl: +m[2], sha: m[3], at: base[m[4]].map(x => x + m[5]) }));
  const out = { ear: pick(s.slice(a, b)), ko: pick(s.slice(b, s.indexOf('\n};', b))) };
  if (out.ear.map(x => x.id).join() !== 'enc,dec,join,tok' || out.ko.map(x => x.id).join() !== 'je,jd,js,jw,jt,ke,kd,ks,kw,kt' || [...out.ear, ...out.ko].some(x => !x.at.length)) throw new Error('나란히 일본어의 모형 목록(53-kit.js)을 읽지 못함: 꼴이 바뀌었는지 볼 것');
  return out;
}
const earWorker = () => fs.readFileSync(path.join(NI, 'src', 'asr', 'ear-worker.js'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src', 'asr', 'ear-bias.js'), 'utf8');
module.exports = { root, NI, NIHONGO_CORE, coreFiles, modelFiles, earWorker };
if (require.main !== module) return;

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), args = process.argv.slice(2), used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, appId = opt('--id') || '/apps/tsuyaku/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const DESC = '상대가 일본어로 말하면 일본어 문장과 우리말 번역을 보여 주고, 상황에 맞는 답 보기 가운데 하나를 누르면 일본어로 말해 주는 통역 앱';
const THEME = '#3A2463';
const shotFile = path.join(root, 'src', 'web', 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [];
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8');
const svg = fs.readFileSync(path.join(root, 'src', 'web', 'icon.svg'), 'utf8').trim(), qr = fs.readFileSync(path.join(root, 'src', 'web', 'qr.svg'), 'utf8').trim();
// 앱 인식기·번역기(웹 판만): 일꾼 코드는 화면 코드에 글로 넣고, 실행기 파일은 asr/ 에 둔다(지문은 압축을 푼 것으로 견준다)
const asrDir = path.join(NI, 'src', 'asr'), asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin', 'news.mp3'], asrText = f => fs.readFileSync(path.join(asrDir, f), 'utf8');
const kit = { ear: earWorker(), mt: asrText('mt-worker.js'), pcm: asrText('pcm-worklet.js'), models: modelFiles(), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(path.join(asrDir, f)); return [f, { n: b.length, sha: sha(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b) }]; })) };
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
const name = `일본어통역_v${ver}.html`, single = doc(code, [], false);
fs.writeFileSync(path.join(dist, name), single);

const web = path.join(dist, 'web', 'tsuyaku');
fs.rmSync(path.join(dist, 'web'), { recursive: true, force: true });
fs.mkdirSync(path.join(web, 'asr'), { recursive: true });
const page = doc(webCode, ['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${THEME}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">'], true);
fs.writeFileSync(path.join(web, 'index.html'), page);
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
  id: appId, name: '일본어 통역', short_name: '일본어 통역', description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#F6F4F8', theme_color: THEME, categories: ['productivity', 'travel'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
  // 크롬 설치 창에 나오는 화면 사진(tools/shots.js 로 찍음), 이미 설치돼 있는지 알아보기(getInstalledRelatedApps)
  screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8').replace('__VER__', ver));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
for (const f of asrFiles) fs.copyFileSync(path.join(asrDir, f), path.join(web, 'asr', f));
fs.copyFileSync(path.join(root, 'src', 'asr', 'NOTICE.txt'), path.join(web, 'asr', 'NOTICE.txt'));
console.log(`빌드 v${ver}: ${name} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 dist/web/tsuyaku ${(Buffer.byteLength(page) / 1024).toFixed(0)}KB (${fs.readdirSync(web).length}개, 앱 id ${appId})`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
