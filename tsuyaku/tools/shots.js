// 크롬 설치 창에 나오는 화면 사진: node build.js && node tools/shots.js && node build.js → src/web/shot-*.jpg, shots.json
// 음성 인식·Claude 답은 시험용 흉내(test/mocks.js)이고 문장은 지어낸 것이다. 개인 정보가 들어가지 않는다
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { SPEECH_MOCK, SR_MOCK, API_MOCK } = require('../test/mocks');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src', 'web');
const FILE = 'file://' + path.join(ROOT, 'dist', `일본어통역_v${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion}.html`);
const ask = async (p, t) => { await p.evaluate(x => window.__tsuyaku.partnerSaid(x), t); await p.waitForFunction(() => !window.__tsuyaku.T.busy && window.__tsuyaku.T.opts.length >= 3); };
const at = async (p, id) => { await p.click('#btnSit'); if (!await p.$(`[data-sit=${id}]`)) await p.click('.sitseg [data-v]:not(.on)'); await p.click(`[data-sit=${id}]`); await p.click('#sitOk'); };
const LIST = [
  { file: 'shot-1.jpg', label: '상대 말을 우리말로 보고, 답을 골라 누르면 일본어로 말해요', run: p => ask(p, '今日はどの辺りを回る予定ですか') },
  { file: 'shot-2.jpg', label: '상황을 고르면 그 자리에서 쓸 말이 나와요', run: async p => { await p.click('#btnSit'); await p.click('[data-sit=hotel]'); await p.click('#sitOk'); } },
  { file: 'shot-3.jpg', label: '들린 금액과 시각은 노랗게 따로 보여 줘요', run: async p => { await at(p, 'sale'); await ask(p, 'お台は4500万円ですが、支払いは今日の午後3時半までにお願いします'); } },
  { file: 'shot-wide.jpg', wide: true, label: '넓은 화면에서는 왼쪽에 상대 말, 오른쪽에 내 답이 나와요', run: async p => { await ask(p, '今日はどの辺りを回る予定ですか'); await p.click('#opts .opt[data-i="0"] .say'); await p.waitForTimeout(400); await ask(p, '搭乗口は二十三番です。十時四十分までにお越しください。'); } },
];
(async () => {
  const browser = await chromium.launch(), out = [];
  for (const s of LIST) {
    const [w, h, k] = s.wide ? [1280, 800, 1] : [412, 824, 2];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: k, locale: 'ko-KR', colorScheme: 'light', ...(s.wide ? {} : { userAgent: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' }) });
    for (const m of [SPEECH_MOCK, SR_MOCK, API_MOCK]) await ctx.addInitScript(m);
    await ctx.addInitScript(() => { try { localStorage.setItem('tsuyaku.a2hs.v1', '9e15'); } catch (e) { /* 무시 */ } });   // 설치 창 사진에 설치 카드가 나오지 않게
    const p = await ctx.newPage();
    await p.goto(FILE); await p.waitForSelector('#talk');
    await p.evaluate(() => { window.__tsuyaku.AI.key = 'x'; window.__tsuyaku.store.settings.auto = false; });
    await s.run(p); await p.mouse.move(5, 5); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, s.file), type: 'jpeg', quality: 82 });
    out.push({ file: s.file, size: `${w * k}x${h * k}`, wide: !!s.wide, label: s.label });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(out.map(s => `${s.file} ${s.size} ${(fs.statSync(path.join(OUT, s.file)).size / 1024).toFixed(0)}KB`).join('\n'));
})();
