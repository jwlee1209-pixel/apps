// 크롬 설치 창에 나오는 화면 사진: node build.js && node tools/shots.js && node build.js → src/web/shot-*.jpg, shots.json
// 음성 인식·Claude 답은 시험용 흉내(test/mocks.js)이고 문장은 앱에 든 것이다. 개인 정보가 들어가지 않는다
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src', 'web'), VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion, { SPEECH_MOCK, SR_MOCK, API_MOCK } = require('../test/mocks');
const said = (p, t) => p.evaluate(x => window.__maum.partnerSaid(x), t);
const LIST = [
  { file: 'shot-1.jpg', label: '자리와 상대를 고르면 먼저 건넬 말이 나와요', run: async () => {} },
  { file: 'shot-2.jpg', label: '하나를 누르면 상대가 답한 뒤에 이어 할 말까지 보여요', run: p => p.click('#room .ln >> nth=1') },
  { file: 'shot-3.jpg', label: '상대 말을 들으면 어떤 뜻인지와 답 보기를 알려 줘요', run: p => said(p, '말씀이 없으시네요') },
  { file: 'shot-4.jpg', label: '속마음을 적으면 건넬 말로 바꿔 줘요', run: p => p.evaluate(() => window.__maum.mindSaid('이제 그만 일어나고 싶어요')) },
  { file: 'shot-wide.jpg', wide: true, label: '넓은 화면에서는 왼쪽에 상대, 오른쪽에 내가 할 말이 나와요', run: p => said(p, '주말에 뭐 하세요?') },
];
(async () => {
  const browser = await chromium.launch(), out = [];
  for (const s of LIST) {
    const [w, h, k] = s.wide ? [1280, 800, 1] : [412, 824, 2];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: k, locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: 'light' }), p = await ctx.newPage();
    for (const m of [SPEECH_MOCK, SR_MOCK, API_MOCK]) await ctx.addInitScript(m);
    await ctx.addInitScript(() => { const D = Date, off = new D('2026-04-15T10:30:00+09:00').getTime() - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; try { localStorage.setItem('maum.a2hs.v1', '9e15'); localStorage.setItem('maum.v1', JSON.stringify({ seen: { hear: 1, pick: 1 }, at: { p: 'elev', w: 'next' } })); } catch (e) { /* 무시 */ } });      // 봄날 아침. 설치 창 사진에 설치 카드가 나오지 않게
    await p.goto('file://' + path.join(ROOT, 'dist', `마음통역_v${VER}.html`)); await p.waitForSelector('#talk'); await p.evaluate(() => document.fonts.ready);
    await s.run(p); await p.mouse.move(5, 5); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, s.file), type: 'jpeg', quality: 82 });
    out.push({ file: s.file, size: `${w * k}x${h * k}`, wide: !!s.wide, label: s.label });
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(out.map(s => `${s.file} ${(fs.statSync(path.join(OUT, s.file)).size / 1024).toFixed(0)}KB`).join(', '));
  await browser.close();
})();
