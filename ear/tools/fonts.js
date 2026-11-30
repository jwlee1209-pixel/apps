// 시험·그림용: 페이지가 부르는 구글 글꼴(IBM Plex Sans KR, Atkinson Hyperlegible)을
// npm 의 @fontsource 글꼴로 대신 답한다. 글꼴 꾸러미가 없으면 구글 글꼴 요청을 막아 기본 글꼴로 그린다.
//   npm install --no-save @fontsource/ibm-plex-sans-kr @fontsource/atkinson-hyperlegible
const fs = require('fs'), path = require('path');
const PKGS = [['@fontsource/ibm-plex-sans-kr', [400, 600, 700]], ['@fontsource/atkinson-hyperlegible', [400, 700]]];
const dirOf = pkg => { try { return path.dirname(require.resolve(pkg + '/package.json', { paths: [path.join(__dirname, '..')] })); } catch (e) { return null; } };
function localCss() {
  let css = '';
  for (const [pkg, weights] of PKGS) {
    const dir = dirOf(pkg);
    if (!dir) return null;
    for (const w of weights) css += fs.readFileSync(path.join(dir, `${w}.css`), 'utf8')
      .replace(/url\(\.\/files\/([^)]+)\)/g, (_, f) => `url(https://fonts.gstatic.com/__local/${encodeURIComponent(pkg)}/${f})`);
  }
  return css;
}
async function routeFonts(ctx) {
  const css = localCss();
  if (!css) { await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); return false; }
  await ctx.route(/fonts\.googleapis\.com\/css2/, r => r.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: css, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/fonts\.gstatic\.com\//, r => {
    const m = r.request().url().match(/__local\/([^/]+)\/([^?#]+)/);
    const dir = m && dirOf(decodeURIComponent(m[1]));
    if (!dir) return r.abort();
    const file = path.join(dir, 'files', path.basename(m[2]));
    if (!fs.existsSync(file)) return r.abort();
    return r.fulfill({ status: 200, contentType: file.endsWith('.woff2') ? 'font/woff2' : 'font/woff', body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*' } });
  });
  return true;
}
module.exports = { routeFonts };
