// 크롬 설치 창에 나오는 화면 사진: node build.js && node tools/shots.js && node build.js → src/web/shot-*.jpg, shots.json
// 기록은 지어낸 것이다(test/made.js). 개인 정보가 들어가지 않는다
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { made } = require('../test/made'), c = require('../test/load');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src', 'web'), VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion;
const LIST = [
  { file: 'shot-1.jpg', label: '오늘 할 몫과 예상 점수, 익힐수록 먹이 진해지는 글자판', run: async () => {} },
  { file: 'shot-2.jpg', label: '새 글자는 훈음과 짜임, 낱말로 익혀요', run: p => p.evaluate(() => { delete __hanja.store.cards['r淸']; __hanja.runQueue([{ t: 'meet', c: '淸', at: 1, of: 5 }]); }) },
  { file: 'shot-3.jpg', label: '손가락으로 쓰면 맞게 썼는지 확인해 줘요', run: async p => { await p.evaluate(() => { delete __hanja.store.cards['w學']; __hanja.runQueue([{ t: 'write', key: 'w學', c: '學' }]); }); const b = await p.locator('.pad').boundingBox(); for (const m of c.strokesOf('學')) { const P = ([x, y]) => [b.x + b.width * (0.1 + (x + 1) / 92 * 0.8), b.y + b.height * (0.1 + (y + 2) / 92 * 0.8)]; await p.mouse.move(...P(m[0])); await p.mouse.down(); for (const q of m.slice(1)) await p.mouse.move(...P(q), { steps: 8 }); await p.mouse.up(); } } },
  { file: 'shot-4.jpg', label: '열두 유형 문제와 실제 문항 수의 모의시험', run: p => p.evaluate(() => { const q = __hanja.quizOfKey('i一石二鳥', 8); __hanja.runQueue([{ t: 'quiz', q, key: q.key }]); }) },
];
(async () => {
  const browser = await chromium.launch(), out = [], store = made(8, { days: 40, known: 6, exam: c.ymd(new Date(Date.now() + 59 * 864e5)) }); store.place = { th: 6, sd: 0.5, at: 0, n: 22 };
  for (const s of LIST) {
    const w = 412, h = 824, k = 2, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: k, locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: 'light' }), p = await ctx.newPage();
    await ctx.addInitScript(x => { try { localStorage.setItem('hanja.a2hs.v1', '9e15'); localStorage.setItem('hanja.v1', x); } catch (e) { /* 무시 */ } }, JSON.stringify(store));
    await p.goto('file://' + path.join(ROOT, 'dist', `한자눈트기_v${VER}.html`)); await p.waitForFunction(() => window.__ready); await p.evaluate(() => document.fonts.ready); await s.run(p); await p.mouse.move(5, 5); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, s.file), type: 'jpeg', quality: 82 }); out.push({ file: s.file, size: `${w * k}x${h * k}`, wide: false, label: s.label }); await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(out, null, 1) + '\n'); console.log(out.map(s => `${s.file} ${(fs.statSync(path.join(OUT, s.file)).size / 1024).toFixed(0)}KB`).join(', ')); await browser.close();
})();
