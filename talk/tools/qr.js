// ‘휴대폰에 설치’ QR: node tools/qr.js → src/web/qr.svg (컴퓨터 화면에 띄우고 휴대폰 카메라로 비추면 설치 화면이 열린다)
// 주소가 늘 같아 앱 안에서 만들지 않고 그림으로 넣어 둔다. 만들 때만 npm 의 qrcode 가 필요하다(QR_LIB 에 그 폴더를 적어도 된다)
const fs = require('fs'), path = require('path');
const Q = require(process.env.QR_LIB || 'qrcode');
const URL_ = 'https://jwlee1209-pixel.github.io/apps/talk/?add=home';
const m = Q.create(URL_, { errorCorrectionLevel: 'M' }).modules, n = m.size, quiet = 4;
let d = '';
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
  if (!m.get(y, x) || (x && m.get(y, x - 1))) continue;
  let w = 1;
  while (x + w < n && m.get(y, x + w)) w++;
  d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`;
}
const size = n + quiet * 2, out = path.join(__dirname, '..', 'src', 'web', 'qr.svg');
fs.writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#0A2E30" d="${d}"/></svg>`);
console.log(`QR: ${out} ${n}칸, ${(fs.statSync(out).size / 1024).toFixed(1)}KB, ${URL_}`);
