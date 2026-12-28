// 빌드: node build.js [버전] [--only 말] [--pages 폴더]
//  소스 하나(src/core·src/js·src/page.html)에 말마다 다른 것(src/lang/<말>, src/data 의 그 말 칸)을 끼워 앱 다섯을 만든다
//  · dist/<이름> 통역_v버전.html  : 파일 하나로 여는 판(브라우저 인식기로 듣는다. 앱 인식기·번역기는 없다)
//  · dist/web/<폴더>/            : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘, asr/ 앱 인식기·번역기의 실행기)
//  · --pages 폴더                : dist/web/<폴더>/ 들을 그 폴더 아래로 복사(GitHub Pages: apps 저장소의 docs). 다른 폴더는 건드리지 않는다
//  화면 글과 자료의 ‘외국어’는 여기서 그 말의 이름(독일어·스페인어·불어·이탈리아어·인도네시아어)으로 바뀐다. 다섯 다 ‘어’로 끝나 조사가 같다
//  내 우리말 → 영어는 영어 통역(../talk/src/core)의 것을 koen.js 가 묶어 넣는다
//  소리 받는 일꾼·실행기·말소리 가리기는 나란히 일본어(../nihongo/src/asr), 우리말 인식기의 일꾼은 중국어 통역(../kouyi/src/asr)의 것을 그대로 읽는다 → 여기서 고치지 말 것
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const root = __dirname, NI = path.join(root, '..', 'nihongo', 'src', 'asr'), KO = path.join(root, '..', 'kouyi', 'src', 'asr');
const { APPS, cssOf, colorsOf } = require('./src/apps.js'), koen = require('./koen.js');
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, dir, f));
const name = f => path.basename(f), byName = (a, b) => (name(a) < name(b) ? -1 : 1);
const coreFiles = id => [...jsIn('src/core'), ...jsIn('src/lang/' + id)].sort(byName);
const codeOf = (id, withJs = true) => `${require('./data.js').dataCode(id)}\n;\n` + [...coreFiles(id), ...(withJs ? jsIn('src/js') : [])].map(f => `// ── ${path.relative(path.join(root, '..'), f)}\n` + fs.readFileSync(f, 'utf8')).join('\n;\n');
const named = (s, a) => s.replace(/외국어/g, a.name);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// 앱 인식기·번역기(웹 판만): 일꾼 코드는 화면 코드에 글로 넣고, 실행기 파일은 asr/ 에 둔다(지문은 압축을 푼 것으로 견준다)
const asrFiles = ['ort.mjs', 'ort.bin', 'vad.bin', 'try.mp3'], asrAt = (f, a) => (f === 'try.mp3' ? path.join(root, 'src', 'web', a.dir, f) : path.join(NI, f));
const workers = { ear: () => fs.readFileSync(path.join(root, 'src', 'asr', 'ear-worker.js'), 'utf8'), mt: () => fs.readFileSync(path.join(root, 'src', 'asr', 'mt-worker.js'), 'utf8'), my: () => fs.readFileSync(path.join(KO, 'ear-worker.js'), 'utf8'), pcm: () => fs.readFileSync(path.join(NI, 'pcm-worklet.js'), 'utf8') };
const kitOf = a => { const { ARCH, modelsOf } = require('./src/asr/models.js'); return { ear: workers.ear(), mt: workers.mt(), my: workers.my(), pcm: workers.pcm(), arch: ARCH[a.id], models: modelsOf(a.id), files: Object.fromEntries(asrFiles.map(f => { const b = fs.readFileSync(asrAt(f, a)); return [f, { n: b.length, sha: sha(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b) }]; })) }; };
module.exports = { root, APPS, coreFiles, jsIn, codeOf, named, workers, kitOf, NI, KO };
if (require.main !== module) return;

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), args = process.argv.slice(2), used = new Set();
const opt = n => { const i = args.indexOf(n); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, only = opt('--only');
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const dist = path.join(root, 'dist'), tpl = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8'), swTpl = fs.readFileSync(path.join(root, 'src', 'web', 'sw.js.tpl'), 'utf8');
for (const x of ['/*@CODE@*/', '/*@COLORS@*/']) if (tpl.split(x).length !== 2) throw new Error('자리가 하나가 아님 ' + x);
fs.mkdirSync(path.join(dist, 'web'), { recursive: true });
fs.writeFileSync(path.join(dist, 'apps.json'), JSON.stringify(APPS));

// 이 스크립트만 돌고, 정해 둔 서버로만 나갈 수 있게 막는다(키를 지키려고)
//  웹 판은 앱 인식기 때문에 셋을 더 연다: 이 스크립트가 만든 일꾼(blob:)과 웹어셈블리, 모형을 받을 허깅페이스와 실행기의 둘째 주소(이 저장소). eval 은 열지 않는다
const CSP = (src, own) => ["default-src 'none'", `script-src 'sha256-${crypto.createHash('sha256').update(src).digest('base64')}'${own ? " blob: 'wasm-unsafe-eval'" : ''}`, "style-src 'unsafe-inline'", "img-src 'self' data:", 'media-src blob: data:',
  `connect-src 'self' https://api.anthropic.com https://texttospeech.googleapis.com https://api.mymemory.translated.net${own ? ' https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com/jwlee1209-pixel/apps/' : ''}`, "manifest-src 'self'", `worker-src 'self'${own ? ' blob:' : ''}`, "base-uri 'none'", "form-action 'none'"].join('; ');

function make(a) {
  const W = path.join(root, 'src', 'web', a.dir), title = `${a.name} 통역`, desc = `상대가 ${a.name}로 말하면 그 문장과 우리말 번역을 보여 주고, 답 보기나 내 우리말을 ${a.name}로 말해 주는 통역 앱. 받아 두면 인터넷이 없어도 돼요`;
  const theme = colorsOf(a, 'light').board, svg = fs.readFileSync(path.join(W, 'icon.svg'), 'utf8').trim(), qr = fs.readFileSync(path.join(W, 'qr.svg'), 'utf8').trim(), appId = `/apps/${a.dir}/`;
  const shotFile = path.join(W, 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [];
  const src = koen() + '\n;\n' + named(codeOf(a.id), a), kit = kitOf(a);      // KOEN 은 영어 통역의 글이라 ‘외국어’를 바꾸지 않는다
  const mkCode = withKit => {
    let c = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)};\n${esc(src)}\n})();`;
    for (const [k, v] of [['ICON', js(svg.replace('<svg ', '<svg aria-hidden="true" '))], ['QR', js(qr.replace('<svg ', '<svg aria-hidden="true" '))], ['KIT', withKit ? js(kit) : '{}']]) { const at = `'/*@${k}@*/'`; if (c.split(at).length !== 2) throw new Error('자리가 하나가 아님 ' + at); c = c.replace(at, () => v); }
    try { new Function(c); } catch (e) { console.error('문법 오류:', a.id, e.message); process.exit(1); }
    return c;
  };
  const doc = (c, extra, own) => {
    const page = named(tpl, a).replace('/*@COLORS@*/', () => cssOf(a)).replace('/*@CODE@*/', () => c), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim(), m = /<script>([\s\S]*)<\/script>\s*$/.exec(body);
    if (!m) throw new Error('스크립트 자리를 찾지 못함');
    return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP(m[1], own)}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">',
      `<meta name="description" content="${desc}">`, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`, ...extra, head, '</head>', '<body>', body, '</body>', '</html>', ''].join('\n');
  };
  const file = `${a.name}통역_v${ver}.html`, single = doc(mkCode(false), [], false);
  fs.writeFileSync(path.join(dist, file), single);

  const web = path.join(dist, 'web', a.dir);
  fs.rmSync(web, { recursive: true, force: true });
  fs.mkdirSync(path.join(web, 'asr'), { recursive: true });
  const page = doc(mkCode(true), ['<link rel="manifest" href="manifest.json">', `<meta name="theme-color" content="${theme}">`, '<link rel="apple-touch-icon" href="apple-touch-icon.png">'], true);
  fs.writeFileSync(path.join(web, 'index.html'), page);
  const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
  fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({
    id: appId, name: title, short_name: title, description: desc, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any',
    background_color: colorsOf(a, 'light').bg, theme_color: theme, categories: ['productivity', 'travel'],
    icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
    // 크롬 설치 창에 나오는 화면 사진(tools/shots.js 로 찍음), 이미 설치돼 있는지 알아보기(getInstalledRelatedApps)
    screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
    related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }],
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(web, 'sw.js'), swTpl.replace(/__VER__/g, ver).replace(/__DIR__/g, a.dir).replace(/__NAME__/g, title));
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(W, f), path.join(web, f));
  for (const f of asrFiles) fs.copyFileSync(asrAt(f, a), path.join(web, 'asr', f));
  fs.writeFileSync(path.join(web, 'asr', 'NOTICE.txt'), named(fs.readFileSync(path.join(root, 'src', 'asr', 'NOTICE.txt'), 'utf8'), a));
  console.log(`빌드 v${ver}: ${file} ${(Buffer.byteLength(single) / 1024).toFixed(0)}KB, 웹 판 ${a.dir}/ ${(Buffer.byteLength(page) / 1024).toFixed(0)}KB`);
  if (pagesDir) { const to = path.join(pagesDir, a.dir); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(web, to, { recursive: true }); }
}
for (const a of APPS) if (!only || only.split(',').includes(a.id)) make(a);
if (pagesDir) console.log('Pages 폴더로 복사:', pagesDir);
