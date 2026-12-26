// 화면을 훑어 보는 도구(시험 아님): node test/shots.js [이름,이름] [dark] → test/out/*.png
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), M = require('./mocks.js'), { serve } = require('./serve.js'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const only = (process.argv[2] || '').split(',').filter(Boolean), dark = process.argv.includes('dark'), W = +(process.argv.find(a => /^w=/.test(a)) || 'w=390').slice(2);
(async () => {
  const { base, close } = await serve(), b = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', colorScheme: dark ? 'dark' : 'light' });
  for (const s of [M.FAKE_WORKER, M.FAKE_TTS, M.NO_SR]) await ctx.addInitScript(s);
  const P = await ctx.newPage(); P.on('pageerror', e => console.log('pageerror', e.message)); P.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) console.log('console', m.text()); });
  await P.goto(base + '/apps/hanasu/'); await P.waitForSelector('#home');
  const shot = async (n, full = false) => { if (only.length && !only.some(o => n.startsWith(o))) return; await P.waitForTimeout(150); await P.screenshot({ path: path.join(OUT, `s_${n}${dark ? '_dark' : ''}${W !== 390 ? '_' + W : ''}.png`), fullPage: full }); console.log(n); };
  const own = () => P.evaluate(async () => { const { KIT, kitCheck, kitLoad } = window.__hanasu; KIT.files.length = 0; await kitCheck(); await kitLoad(); }), say = async (...a) => { await P.evaluate(a => window.__ear.next.push(...a), a); };
  const run = (title, steps) => P.evaluate(([t, s]) => window.__hanasu.startRun('free', t, s), [title, steps]);
  await shot('home_need', true); await own(); await P.evaluate(() => window.__hanasu.showHome()); await shot('home', true);
  const S = 'スーパーで野菜や果物を買いました', S2 = '私は毎朝新聞を読みます';
  const have = await P.evaluate(l => l.map(x => window.__hanasu.SENT_BY.has(x)), [S, S2]); console.log('문장 있음', have);
  await run('따라 말하기', [{ t: 's', s: S }, { t: 's', s: S2 }]); await shot('follow');
  await say('jp:2:が'); await P.click('.mic'); await P.waitForTimeout(260); await shot('listening'); await P.waitForSelector('.result .r-h'); await shot('follow_jp', true);
  await run('따라 말하기', [{ t: 's', s: S }]); await say('ok'); await P.click('.mic'); await P.waitForSelector('.result .r-h'); await shot('follow_ok');
  await run('우리말 보고 말하기', [{ t: 'k', s: S }]); await shot('recall');
  await P.evaluate(() => { window.__ear.hold = true; }); await P.click('.mic'); await P.waitForTimeout(400); await shot('recall_on'); await P.evaluate(() => { window.__ear.hold = false; }); await P.click('.mic'); await P.waitForTimeout(700); await shot('recall_2');
  await run('명사 갈아 끼우기', [{ t: 'ni', id: 'kudasai' }, { t: 'n', id: 'kudasai', w: '水' }, { t: 'n', id: 'kudasai', w: 'お茶' }]); await shot('swap_intro', true); await P.click('#btnNext'); await shot('swap');
  await run('발음', [{ t: 'pi', p: 'longa' }, { t: 'pq', p: 'longa', k: 0, say: 1 }, { t: 'ps', p: 'longa', ks: [0, 1] }]); await shot('point_intro', true); await P.click('#btnNext'); await P.waitForTimeout(400); await shot('point_quiz'); await P.click('.pair .pw:first-child'); await shot('point_quiz_wrong'); await P.click('#btnNext'); await shot('point_say', true);
  for (const v of ['units', 'pats', 'points', 'hard', 'review', 'settings', 'rec']) { await P.evaluate(v => window.__hanasu.go(v), v); await shot(v, true); }
  await P.evaluate(() => window.__hanasu.go('unit', 7)); await shot('unit', true); await P.evaluate(() => window.__hanasu.go('pat', 'suki')); await shot('pat', true);
  await P.evaluate(() => window.__hanasu.go('settings')); await P.click('#btnVoices'); await P.waitForTimeout(200); await shot('voice');
  await b.close(); close();
})();
