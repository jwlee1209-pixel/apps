// 빌드: node build.js [버전] [--pages 폴더] [--id 경로]
//  · dist/한자눈트기_v버전.html : 파일 하나로 여는 판(자료와 글꼴까지 안에. 기록은 그 브라우저)
//  · dist/web/hanja/           : 웹 주소에 올리는 판(설치형 앱: manifest·서비스 워커·아이콘. 자료와 글꼴은 이름에 지문이 든 딴 파일)
//  · package.json 의 published   : 웹 주소에 올렸는지. false 면 파일 판에서 설치 안내(없는 주소로 가는 QR·단추)를 감춘다
//  · --pages 폴더              : dist/web/hanja/ 를 그 폴더로 복사(GitHub Pages: apps 저장소 docs/hanja)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = __dirname, text = f => fs.readFileSync(path.join(root, f), 'utf8'), bin = f => fs.readFileSync(path.join(root, f));
const jsIn = dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js')).sort().map(f => path.join(dir, f));
const pkg = JSON.parse(text('package.json')), args = process.argv.slice(2), used = new Set();
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; used.add(i); used.add(i + 1); return args[i + 1]; };
const pagesArg = opt('--pages'), pagesDir = pagesArg ? path.resolve(pagesArg) : null, appId = opt('--id') || '/apps/hanja/';
const ver = args.find((a, i) => !used.has(i) && !a.startsWith('--')) || pkg.appVersion;
const NAME = '한자 눈 트기', DESC = '한자능력검정시험 8급부터 1급까지. 아는 글자는 건너뛰고 모르는 글자만 잊을 만할 때 다시 물어 빠르게 외우는 한자 학습 앱. 손글씨 확인과 모의시험';
const js = s => JSON.stringify(s).replace(/</g, '\\u003c'), esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), sha = b => crypto.createHash('sha256').update(b).digest('hex'), tag = b => sha(b).slice(0, 10);
// 자료
const dataSrc = jsIn('src/data').map(text).join('\n'), names = [...dataSrc.matchAll(/^const (D_[A-Z]+)/gm)].map(m => m[1]);
const NOTE = '한자 눈 트기의 자료. 출처와 조건은 NOTICE.txt, 조건 전문은 LICENSES.txt. 획(D_STROKES)은 AnimCJK·Make Me a Hanzi 의 것을 2026-12-30 에 줄이고 바꾼 것(Arphic Public License)';
const data = `/* ${NOTE} */\nself.HANJA_DATA=(()=>{'use strict';\n${dataSrc.replace(/^\/\/.*\n/gm, '')}\nreturn {${names.join(',')}};})();\n`;
if (/<\/script/i.test(data)) throw new Error('자료에 </script 가 있음');
// 코드
const svg = text('src/web/icon.svg').trim(), qr = text('src/web/qr.svg').trim();
let code = `(() => {\n'use strict';\nconst APP_VER = ${JSON.stringify(ver)}, APP_WEB = ${!!pkg.published};\n${esc([...jsIn('src/core'), ...jsIn('src/js')].map(f => `// ── ${f}\n${text(f)}`).join('\n;\n'))}\n})();`;
for (const [k, v] of [["'/*@ICON@*/'", js(svg.replace('<svg ', '<svg aria-hidden="true" '))], ["'/*@QR@*/'", js(qr.replace('<svg ', '<svg aria-hidden="true" '))]]) { if (code.split(k).length !== 2) throw new Error('자리가 하나가 아님 ' + k); code = code.replace(k, () => v); }
for (const c of [data, code]) try { new Function(c); } catch (e) { console.error('문법 오류:', e.message); process.exit(1); }
// 글꼴
const F = JSON.parse(text('src/web/fonts.json')), fonts = [['hanja.woff2', 'Nun Hanja', 600, ''], ['hanja-jp.woff2', 'Nun Hanja', 600, F.jp], ['hanja-sc.woff2', 'Nun Hanja', 600, F.sc], ['myung.woff2', 'Nun Myung', 400, '']].map(([f, fam, w, range]) => { const b = bin('src/web/' + f); return { f: f.replace('.woff2', `-${tag(b)}.woff2`), fam, w, range, b }; });
const faces = src => fonts.map(x => `@font-face{font-family:"${x.fam}";font-weight:${x.w};font-display:swap;src:url(${src(x)}) format("woff2")${x.range ? `;unicode-range:${x.range}` : ''}}`).join('\n');
const tpl = text('src/page.html'); for (const k of ['/*@FONT@*/', '/*@CODE@*/']) if (!tpl.includes(k)) throw new Error('자리 없음 ' + k);
// 이 스크립트만 돌고 이 주소 밖으로는 아무것도 나가지 못하게 막는다
const hash = c => `'sha256-${crypto.createHash('sha256').update(c).digest('base64')}'`;
const CSP = (script, font, web) => ["default-src 'none'", `script-src ${script}`, "style-src 'unsafe-inline'", `font-src ${font}`, "img-src 'self' data:", web ? "connect-src 'self'; manifest-src 'self'; worker-src 'self'" : "connect-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
function doc(web) {
  const dataName = `data-${tag(data)}.js`, page = tpl.replace('/*@FONT@*/', () => faces(x => (web ? x.f : 'data:font/woff2;base64,' + x.b.toString('base64')))).replace('/*@CODE@*/', () => code), cut = page.indexOf('<div id="app">'), head = page.slice(0, cut).trim(), body = page.slice(cut).trim();
  const inner = /<script>([\s\S]*)<\/script>\s*$/.exec(body)[1], first = web ? `<script src="${dataName}"></script>` : `<script>${data}</script>`;
  return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP(web ? `'self' ${hash(inner)}` : `${hash(data)} ${hash(inner)}`, web ? "'self'" : 'data:', web)}">`, '<meta name="referrer" content="strict-origin-when-cross-origin">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">', `<meta name="description" content="${DESC}">`, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`,
    ...(web ? ['<link rel="manifest" href="manifest.json">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">', ...fonts.filter(x => !x.range).map(x => `<link rel="preload" href="${x.f}" as="font" type="font/woff2" crossorigin>`), `<link rel="preload" href="${dataName}" as="script">`] : []), head, '</head>', '<body>', body.replace('<script>', () => first + '\n<script>'), ...(web ? [] : [`<!--\n${text('src/web/NOTICE.txt')}\n${text('src/web/LICENSES.txt')}-->`]), '</body>', '</html>', ''].join('\n');
}
const dist = path.join(root, 'dist'), web = path.join(dist, 'web', 'hanja'); fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(web, { recursive: true });
const single = doc(false), index = doc(true), out = `한자눈트기_v${ver}.html`; fs.writeFileSync(path.join(dist, out), single); fs.writeFileSync(path.join(web, 'index.html'), index); fs.writeFileSync(path.join(web, `data-${tag(data)}.js`), data);
for (const x of fonts) fs.writeFileSync(path.join(web, x.f), x.b);
const shotFile = path.join(root, 'src', 'web', 'shots.json'), SHOTS = fs.existsSync(shotFile) ? JSON.parse(fs.readFileSync(shotFile, 'utf8')) : [];      // 크롬 설치 창에 나오는 화면 사진(tools/shots.js)
const icon = (s, sz, purpose) => ({ src: s, sizes: `${sz}x${sz}`, type: 'image/png', purpose });
fs.writeFileSync(path.join(web, 'manifest.json'), JSON.stringify({ id: appId, name: NAME, short_name: NAME, description: DESC, lang: 'ko', dir: 'ltr', start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#E9EBE6', theme_color: '#E9EBE6', categories: ['education'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')], screenshots: SHOTS.map(s => ({ src: s.file, sizes: s.size, type: 'image/jpeg', form_factor: s.wide ? 'wide' : 'narrow', label: s.label })),
  related_applications: [{ platform: 'webapp', url: `https://jwlee1209-pixel.github.io${appId}manifest.json` }] }, null, 2) + '\n');
fs.writeFileSync(path.join(web, 'sw.js'), text('src/web/sw.js.tpl').replace('__VER__', `${ver}-${tag(index)}`).replace('__SHELL__', JSON.stringify(['./', './manifest.json', `./data-${tag(data)}.js`, ...fonts.map(x => './' + x.f), './icon-192.png', './icon-512.png', './icon-maskable-512.png'])));
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'NOTICE.txt', 'LICENSES.txt', ...SHOTS.map(s => s.file)]) fs.copyFileSync(path.join(root, 'src', 'web', f), path.join(web, f));
const size = d => fs.readdirSync(d).reduce((n, f) => n + fs.statSync(path.join(d, f)).size, 0);
console.log(`빌드 v${ver}: ${out} ${(Buffer.byteLength(single) / 1e6).toFixed(1)}MB, 웹 판 dist/web/hanja ${(size(web) / 1e6).toFixed(1)}MB(화면 ${(Buffer.byteLength(index) / 1024).toFixed(0)}KB, 자료 ${(Buffer.byteLength(data) / 1024).toFixed(0)}KB, 앱 id ${appId})`);
if (pagesDir) { fs.rmSync(pagesDir, { recursive: true, force: true }); fs.mkdirSync(pagesDir, { recursive: true }); fs.cpSync(web, pagesDir, { recursive: true }); console.log('Pages 폴더로 복사:', pagesDir); }
