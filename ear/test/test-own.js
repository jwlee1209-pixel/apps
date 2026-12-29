// v1.15 실시간 자막의 앱 안 인식기·번역기 시험: 진짜 모형, 진짜 소리로 본다. 먼저 node build.js
//  · 모형은 처음 한 번 허깅페이스에서 받아 임시 폴더(gwi-teugi-kit, 약 110MB)에 두고, 이 컴퓨터의 작은 서버로 나눠 준다(느림·끊김·엉뚱한 내용·막힘을 흉내 냄)
//  · 소리는 src/asr/news.mp3(지어낸 뉴스 19초, 분당 216낱말). 마이크는 크롬의 가짜 마이크에 이 소리를 넣는다. ffmpeg 필요
//  · 글조각을 문장으로 · 시험해 보기 단추 · 받는 동안의 소리도 빠짐없이 · 마이크 · 탭 소리 · 멈춤 · 하던 말까지 저장 · 내려받기 고장 · 브라우저 인식기로 물러나기 · 휴대폰 데이터 · 지우기 · 번역은 틈날 때 · 파일 판
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), zlib = require('zlib'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { routeFonts } = require('../tools/fonts');
const { ok, eq, sleep, done, ROOT, SHOTS, SPEECH_MOCK, artifactHtml } = require('./common');
const M = require('./live-mocks');

const WEB = path.join(ROOT, 'dist', 'web', 'ear'), KITDIR = path.join(os.tmpdir(), 'gwi-teugi-kit'), VER = require('../package.json').appVersion;
const NEWS = ['Good evening.', 'The city council voted tonight to extend the riverside bus line by four kilometers.', 'Construction is expected to begin in March and finish before the summer.',
  'Residents say the change will cut their morning commute in half, but some shop owners worry about the noise during the work.', 'And now the weather.', 'Temperatures will drop to three degrees on Saturday night, so keep your coat close.'];
const wordsOf = s => String(s).toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim().split(' ').filter(Boolean), TRUTH = wordsOf(NEWS.join(' '));
// 틀린 낱말 비율(빠짐·끼어듦·바뀜)
const wer = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), p[j] + 1, q[j - 1] + 1); p = q; } return p[b.length] / a.length; };
const HIGH = fs.readFileSync(path.join(__dirname, 'high.txt'), 'utf8').split('\n').filter(Boolean).map(l => l.split('|')), polite = s => String(s).split(/(?<=[.?!…])["'”’)]*\s+/).every(x => /(?:니다|니까|요|죠|시오|시다)["'”’)]*[.?!…]*$/.test(x));      // 높임말: 진짜 번역기가 낸 글을 눈으로 읽고 고른 것(영어|번역기의 글|높임말)
const sha = b => crypto.createHash('sha256').update(b).digest('hex'), plain = b => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b);
const T = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', mp3: 'audio/mpeg' };
const all = [];

(async () => {
  // ── 작은 서버: /apps/ear/ 웹 판, /hf/a|b/지문 모형(두 주소)
  const net = { log: [], bps: 0, bad: {} };             // bad['a'|'b'] 'fail' 500 · 'cut' 도중에 끊김 · 'junk' 엉뚱한 내용 · 'hang' 대답 없음
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname, H = { 'access-control-allow-origin': '*' }, m = /^\/hf\/([ab])\/([0-9a-f]{64})$/.exec(u);
    if (!m) {
      const f = u.startsWith('/apps/ear/') ? path.join(WEB, u.slice(10) || 'index.html') : '';
      if (!f || !fs.existsSync(f)) { r.writeHead(404, H); return r.end(); }
      if (/\/asr\//.test(u)) net.log.push(u);
      r.writeHead(200, { ...H, 'content-type': T[f.split('.').pop()] || 'application/octet-stream' });
      return r.end(fs.readFileSync(f));
    }
    net.log.push(u);
    const mode = net.bad[m[1]] || '';
    if (mode === 'hang') return undefined;
    if (mode === 'fail') { r.writeHead(503, H); return r.end('busy'); }
    let b = fs.readFileSync(path.join(KITDIR, m[2]));
    if (m[1] === 'b') b = plain(b);
    if (mode === 'junk') b = Buffer.alloc(b.length, 7);
    r.writeHead(200, { ...H, 'content-length': b.length });
    if (mode === 'cut') { r.write(b.subarray(0, b.length >> 1)); setTimeout(() => r.destroy(), 30); return undefined; }
    if (!net.bps) return r.end(b);
    let i = 0; const step = Math.ceil(net.bps / 20), iv = setInterval(() => { if (r.destroyed || i >= b.length) { clearInterval(iv); r.end(); return; } r.write(b.subarray(i, i += step)); }, 50);
    return undefined;
  });
  await new Promise(go => srv.listen(0, go));
  const BASE = `http://localhost:${srv.address().port}`, URL0 = BASE + '/apps/ear/?go=live';

  // ── 시험용 소리: 앞에 1.2초, 뒤에 12초 조용함
  const wav = path.join(os.tmpdir(), 'gwi-news.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(ROOT, 'src/asr/news.mp3'), '-ar', '48000', '-ac', '1', '-af', 'adelay=1200,apad=pad_dur=12', wav]);
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`, '--autoplay-policy=no-user-gesture-required'] });
  const HOOK = base => { const { ear, ko } = window.__ear.KIT; for (const K of [ear, ko]) for (const f of K.files) if (/^https:\/\/huggingface/.test(f.at[0])) f.at = [`${base}/hf/a/${f.sha}`, `${base}/hf/b/${f.sha}`]; else f.at[1] = `${base}/apps/ear/asr/${f.at[1].split('/').pop()}?second`; };
  const open = async (o = {}) => {
    const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 420, height: o.h || 860 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, hasTouch: !!o.touch, isMobile: !!o.touch });
    if (!o.ctx) { await routeFonts(ctx); await ctx.addInitScript(SPEECH_MOCK); if (o.sr) await ctx.addInitScript(M.SR_LIVE); if (o.sr === false) await ctx.addInitScript('window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;'); if (o.pre) await ctx.addInitScript(o.pre); }
    const page = await ctx.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror', e => all.push((o.name || '') + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) all.push((o.name || '') + ' console: ' + m.text()); });
    await page.goto(o.url || URL0);
    await page.waitForSelector('#lvGo');
    await page.evaluate(HOOK, BASE);
    return { ctx, page };
  };
  const until = async (fn, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(60); } return false; };
  const shot = async (p, n, full) => { await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }); };
  const rows = p => p.evaluate(() => { const R = window.__ear.RUN, r = R ? R.rec : window.__ear.LV.list[0]; return r ? r.lines.map(c => [c[1], c[2], c[0]]) : []; });
  const heard = async p => wordsOf((await rows(p)).map(x => x[0]).join(' '));
  const stat = p => p.textContent('.lvstat').catch(() => ''), now = p => p.textContent('.cnow').catch(() => ''), how = p => p.evaluate(() => document.querySelector('.card').innerText);
  const toast = p => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const mic = async p => { if (await p.$('.seg[aria-label="소리"]')) await p.click('.seg[aria-label="소리"] button:has-text("마이크")'); };
  const kst = p => p.evaluate(() => [window.__ear.KIT.ear.st, window.__ear.KIT.ko.st]);

  // ── 모형 준비
  fs.mkdirSync(KITDIR, { recursive: true });
  const P0 = await browser.newPage(); await P0.goto(URL0);
  const files = await P0.evaluate(() => [window.__ear.KIT.ear, window.__ear.KIT.ko].flatMap(K => K.files.map(f => ({ id: f.id, sha: f.sha, dl: f.dl, at: f.at })))); await P0.close();
  for (const f of files.filter(x => /^https/.test(x.at[0]))) {
    const fp = path.join(KITDIR, f.sha);
    if (!fs.existsSync(fp)) { console.log('  모형 받기 ' + f.at[0].split('/').pop()); execFileSync('curl', ['-fsSL', '--retry', '3', '-o', fp + '.part', f.at[0]]); fs.renameSync(fp + '.part', fp); }
    const b = fs.readFileSync(fp); if (sha(plain(b)) !== f.sha || b.length !== f.dl) throw new Error('모형 파일이 적어 둔 것과 다름 ' + f.at[0]);
  }

  console.log('1. 글조각을 문장으로');
  {
    const { ctx, page: p } = await open({ name: '1' });
    const r = await p.evaluate(news => {
      const { flowCutter, koTidy, koClump } = window.__ear, res = {};
      // 글조각 = 낱말을 아무 데서나 쪼갠 것. 낱말 사이 0.3초, 1.28초 묶음으로 온다
      const play = (text, seed, gapAt = {}) => {
        let x = seed * 7919 >>> 0; const rnd = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5) >>> 0) / 4294967296), out = [], c = flowCutter((t, open, mid, at) => out.push([t, open, at, mid])), ps = [];
        let t = 0; text.split(' ').forEach((w, i) => { t += 0.3 + (gapAt[i] || 0); let a = 0; while (a < w.length) { const n = 1 + Math.floor(rnd() * w.length); ps.push([(a ? '' : '▁') + w.slice(a, a + n), Math.round(t * 100) / 100]); a += n; } });
        for (let till = 1.28, k = 0; k < ps.length || till < t + 6; till += 1.28) { const now = []; while (k < ps.length && ps[k][1] <= till) now.push(ps[k++]); c.add(now); c.till(till); }
        c.flush(); return out;
      };
      const text = news.join(' ');
      res.whole = []; for (let s = 1; s <= 60; s++) { const o = play(text, s); if (o.map(x => x[0]).join('|') !== news.join('|')) res.whole.push([s, o.map(x => x[0])]); }
      res.dots = play('Shares of the U.S. firm rose 3.5 percent, Mr. Lee said at 7 p.m. on Friday. Dr. Kim agreed. Is it true? Yes!', 3).map(x => x[0]);
      const V = 'the council said that they will not raise the price of water until next spring because many families are still paying for repairs and so what does this mean for you the minister called it a fair deal but critics say it came too late'.split(' ');
      res.bad = []; res.max = 0;
      for (let s = 1; s <= 300; s++) { let x = s * 104729 >>> 0; const rnd = () => ((x = (Math.imul(x ^ (x >>> 13), 1274126177) + 0x9E3779B9) >>> 0) / 4294967296), w = Array.from({ length: 120 }, () => V[Math.floor(rnd() * V.length)] + (rnd() < 0.05 ? '.' : rnd() < 0.05 ? ',' : '')), g = {}; for (let i = 0; i < 120; i++) if (rnd() < 0.04) g[i] = rnd() * 4; const o = play(w.join(' '), s, g); if (o.map(q => q[0]).join(' ') !== w.join(' ') || o.some((q, i) => i && q[2] < o[i - 1][2])) res.bad.push(s); res.max = Math.max(res.max, ...o.map(q => q[0].split(' ').length)); }
      res.rest = play('they said that the road is closed', 5).map(x => [x[0], x[1]]); res.pause = play('the road is closed tonight we will be back', 5, { 5: 2.5 }).map(x => x[0]);
      const fix = { '저는이 두 도시가 40 % 늘었다고 합니다.': '저는 이 두 도시가 40% 늘었다고 합니다.', '연준(Fed) 는 금리를 내렸습니다.': '연준(Fed)는 금리를 내렸습니다.', '보여주었습니다.이 슬라이드는 지난 25 년 동안의 변화를보기 위한': '보여주었습니다. 이 슬라이드는 지난 25년 동안의 변화를 보기 위한',
        '긍정적 인 대안이 취소 된 것이 었으며 탄소가있는 땅이 어느 때보 다 큽니다.': '긍정적인 대안이 취소된 것이었으며 탄소가 있는 땅이 어느 때보다 큽니다.', '녹고 있다고보고했습니다.': '녹고 있다고 보고했습니다.' };
      res.tidy = Object.entries(fix).filter(([a, b]) => koTidy(a) !== b).map(([a]) => koTidy(a));
      // 멀쩡한 글은 건드리지 않음
      res.keep = ['가을이 왔고 마을이 홍수로 잠겼습니다.', '젊은이 두 명이 재미있는 이야기를 들었습니다.', '북한이 미사일을 쐈습니다.', '2024 일본 여행은 오늘 할 일이 아닙니다.', '의사가 된 아들이 안 된다고 했습니다.', '모를 수도 있습니다. 이를테면 이렇습니다.', '추가됩니다. 평가됩니다. 도움이 될 수 있습니다.', '한국인 학생 열 명이 1.5배 빨리 뜁니다.'].filter(x => koTidy(x) !== x).map(koTidy);
      res.clump = [koClump('제가여러분에게처음으로보여주려고하는것은 근거입니다.'), koClump('시의회는 오늘 밤 강변 버스 노선을 4km 연장하기로 투표했습니다.'), koClump('좋은 저녁.')];
      return res;
    }, NEWS);
    eq(r.whole, [], '글조각이 어디서 쪼개져 와도 문장마다 그대로(60번)');
    eq(r.dots, ['Shares of the U.S. firm rose 3.5 percent, Mr. Lee said at 7 p.m. on Friday.', 'Dr. Kim agreed.', 'Is it true?', 'Yes!'], 'U.S.·3.5·Mr.·p.m. 에서는 끊지 않음');
    eq(r.bad, [], '마구 섞은 말 300번에서 낱말이 빠지거나 겹치지 않고 시각이 차례대로'); ok(r.max <= 48, `부호 없이 이어져도 한 줄이 끝없이 길어지지 않음(가장 긴 것 ${r.max}낱말)`);
    eq(r.rest, [['they said that the road is closed', false]], '부호가 없어도 말을 쉬면 내보냄'); eq(r.pause, ['the road is closed tonight', 'we will be back'], '쉬는 곳에서 나눔');
eq([r.tidy, r.keep], [[], []], '번역기가 자주 어긋나게 띄우는 곳만 고치고 멀쩡한 글은 그대로'); eq(r.clump, [true, false, false], '띄어쓰기가 통째로 빠진 번역을 알아봄');
    eq(await p.evaluate(H => H.filter(([en, raw, ko]) => window.__ear.koHigh(raw, en) !== ko).map(([en, raw, ko]) => [en, window.__ear.koHigh(raw, en), ko]), HIGH), [], `번역기의 반말투를 높임말로, 이미 높임말이면 그대로(${HIGH.length}문장)`);
    eq(await p.evaluate(() => [['시의회는 투표했다,', 'The city council voted,'], ['시의회는 오늘 밤 버스 노선을 …', 'the city council voted tonight to'], ['', 'Hello.'], ['뜻', '']].map(x => window.__ear.koHigh(...x))), ['시의회는 투표했습니다,', '시의회는 오늘 밤 버스 노선을 …', '안녕하세요.', '뜻'], '도중에 끊긴 토막에는 ‘요’를 붙이지 않음');

    console.log('2. 처음 쓸 때: 시험해 보기');
    const h0 = await how(p);
    ok(/앱이 소리를 직접 받아 이 기기 안에서 글로 바꿉니다/.test(h0) && /약 11[0-9]MB, 와이파이에서/.test(h0) && !/받아 둔 것 지우기/.test(h0), '처음 화면에 무엇을 얼마나 받는지 알림'); ok(!/undefined|null|NaN/.test(h0), '빈 글자가 찍히지 않음');
    await shot(p, 'own-1-setup', true);
    net.bps = 30e6; await p.click('button:has-text("지어낸 뉴스 20초로 시험해 보기")');
    ok(await until(async () => /인식기를 받는 중 [1-9]\d?%/.test(await now(p))), '받는 만큼 몇 퍼센트인지 보임'); await shot(p, 'own-2-load');
    ok(await until(async () => (await kst(p))[0] === 'ok', 30000), '받아서 켜짐');
    ok(await until(async () => /city council/i.test(await now(p)), 9000), `말하는 중인 글이 이어서 보임(${await now(p)})`); await shot(p, 'own-3-run');
    // 말하는 도중의 초벌: 문장이 끝나기 전에 우리말이 흐리게 나오고, 글이 늘면 고쳐진다
    const dr = await p.evaluate(() => new Promise(r => { const got = [], iv = setInterval(() => { const k = document.querySelector('.cnowko'), n = document.querySelector('.cnow'); if (!n || /시험이 끝났습니다/.test(n.textContent)) { clearInterval(iv); r(got); return; } if (k && !k.hidden && k.textContent && (!got.length || got[got.length - 1][1] !== k.textContent)) got.push([n.textContent, k.textContent]); }, 60); }));
    ok(dr.length >= 5 && dr.every(x => /[가-힣]/.test(x[1])), `말하는 도중에도 초벌 번역이 나오고 자람(${dr.length}번. 예: ${dr.slice(-3).map(x => x[1]).join(' → ')})`);
    ok(await until(async () => /시험이 끝났습니다/.test(await now(p)), 40000), '20초 뒤 저절로 끝남'); const end = await now(p), x = +(/빠르기의 ([\d.]+)배/.exec(end) || [])[1]; ok(x > 1.5, `이 기기가 얼마나 빠른지 알려 줌(${end})`);
    net.bps = 0; const w = await heard(p); ok(wer(TRUTH, w) <= 0.05, `빠른 뉴스를 받아 적음(틀린 낱말 ${(wer(TRUTH, w) * 100).toFixed(1)}%)`);
    ok(await until(async () => (await rows(p)).every(c => /[가-힣]/.test(c[1])), 30000), '문장마다 우리말이 붙음'); const R = await rows(p); for (const c of R) console.log(`      ${c[2]}초  ${c[0]}\n            ${c[1]}`); ok(R.filter(c => /[.?!]$/.test(c[0])).every(c => polite(c[1])), '우리말은 모두 높임말');
    ok(R.length >= 4 && R.length <= 6 && R.every(c => /[.?!,]$/.test(c[0])) && /^[A-Z]/.test(R[0][0]), `문장마다 한 줄, 문장 부호까지(${R.length}줄. 소리가 묶음의 어디서 시작하느냐에 따라 앞뒤 문장이 붙거나, 서른 낱말이 넘으면 마디에서 나뉨)`); ok(R.every((c, i) => !i || c[2] > R[i - 1][2]) && R[0][2] < 25, '들린 때를 차례대로 적음');
    ok(await p.evaluate(() => { const b = document.querySelector('.caps'); return b.scrollHeight - b.scrollTop - b.clientHeight < 3; }), '맨 아랫줄까지 보임'); await shot(p, 'own-4-end');
    await p.click('.bar .x'); await p.waitForSelector('#lvGo'); eq(await p.evaluate(() => window.__ear.LV.list.length), 0, '시험한 것은 저장하지 않음');
    const h1 = await how(p); ok(!/처음 한 번/.test(h1) && /받아 둔 것 지우기\(약 143MB\)/.test(h1), '받아 둔 뒤에는 안내가 바뀜');
    const got = await p.evaluate(() => new Promise(r => { const q = indexedDB.open('gwi-teugi-asr', 1); q.onsuccess = () => { const s = q.result.transaction('f').objectStore('f'), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => r([k.result.length, Math.round(v.result.reduce((a, b) => a + b.size, 0) / 1e6)]); }; })); eq(got, [12, 143], '이 브라우저에 파일 12개, 143MB를 둠');
    eq(new Set(net.log).size, 13, '파일 하나를 한 번씩만 받음(모형 8, 실행기 4, 시험 소리)');

    console.log('3. 다시 열어 마이크로');
    await p.close(); net.log = []; const { page: q } = await open({ ctx, name: '3' }); ok(await until(async () => (await kst(q)).join() === 'ok,ok', 20000), '받아 둔 것을 알아보고 화면을 열 때 미리 켜 둠'); ok(!/처음 한 번|내려받/.test(await how(q)), '다시 받으라고 하지 않음');
    await mic(q); await q.click('#lvGo'); await q.waitForSelector('.caps'); ok(await until(async () => /^듣는 중/.test(await now(q)), 1500), '누르면 바로 들음');
    ok(await until(async () => /앱 인식기 · 앱 번역기/.test(await stat(q)), 3000), '상태 줄'); ok(await until(async () => /temperatures will drop/i.test(await now(q)), 25000), '마지막 문장까지'); await sleep(1900);
    await q.click('.bar .x'); await q.waitForSelector('.plist', { timeout: 20000 }); const w3 = await heard(q); ok(wer(TRUTH.slice(0, w3.length), w3) <= 0.06 && w3.length > TRUTH.length - 14, `끝내기를 누른 때까지 들은 말이 다 남음(${w3.slice(-5).join(' ')})`);
    ok(await until(async () => (await rows(q)).every(c => c[1]), 15000), '끝낸 뒤에도 남은 번역을 마저 붙임'); eq(net.log, [], '다시 받은 것이 없음'); const rec = await q.evaluate(() => window.__ear.LV.list[0]); eq([rec.src, rec.lines.length >= 4], ['mic', true], '저장'); await shot(q, 'own-5-rec', true);
    ok(await until(async () => !(await q.evaluate(() => !!window.__ear.RUN))), '듣기가 꺼짐');
    // 받아 둔 것 지우기
    await q.click('.bar .x'); await q.waitForSelector('#lvGo'); await q.click('button:has-text("받아 둔 것 지우기")'); ok(await until(async () => (await kst(q)).join() === 'need,need'), '지우면 다시 받을 상태로'); ok(await q.evaluate(() => !window.__ear.KIT.ear.w && !window.__ear.KIT.ko.w), '켜 둔 것도 끔'); ok(await until(async () => /약 11[0-9]MB/.test(await how(q))), '안내도 처음처럼');
    await ctx.close();
  }

  console.log('4. 받는 동안 나는 소리, 다른 탭 소리, 잠깐 멈춤');
  // 탭 소리 흉내: 지어낸 뉴스를 트는 탭. __play() 로 틀고 __unshare() 로 공유를 끊는다
  const TAB = `(() => { navigator.mediaDevices.getDisplayMedia = async () => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.getContext('2d').fillRect(0, 0, 640, 360); const v = c.captureStream(5).getVideoTracks()[0], cx = new AudioContext(), d = cx.createMediaStreamDestination(), b = await cx.decodeAudioData(await (await fetch('/apps/ear/asr/news.mp3')).arrayBuffer()), out = new MediaStream([v, d.stream.getAudioTracks()[0]]);
    window.__play = () => { const s = cx.createBufferSource(); s.buffer = b; s.connect(d); s.start(); window.__t0 = Date.now(); return new Promise(r => { s.onended = r; }); }; window.__unshare = () => { for (const t of out.getTracks()) { t.stop(); t.dispatchEvent(new Event('ended')); } }; return out; }; })();`;
  await Promise.all([(async () => {
    const { ctx, page: p } = await open({ name: '4a' }); await mic(p); net.bps = 9e6;                                    // 약 9초 걸려 받는다 → 뉴스의 앞 절반은 받는 동안 나온다
    await p.click('#lvGo'); await p.waitForSelector('.caps'); await sleep(6000); eq([(await rows(p)).length, /인식기를 받는 중/.test(await now(p)), /인식기를 받는 중/.test(await stat(p))], [0, true, true], '받는 동안에는 받는 중이라고 알림'); const q0 = await p.evaluate(() => { const R = window.__ear.RUN, s = R.sound; R.sound = Date.now() - 20000; const t = window.__ear.lvPaint && (window.__ear.lvPaint(), document.querySelector('.cnow').textContent); R.sound = s; return t; }); ok(/인식기를 받는 중/.test(q0), '조용해도 받는 동안에는 얼마나 받았는지가 먼저');
    ok(await until(async () => (await rows(p)).length >= 2, 30000), '받고 나면 밀린 소리부터 적음'); net.bps = 0; ok(await until(async () => (await heard(p)).slice(-3).join(' ') === 'your coat close', 30000), '끝까지 따라잡음'); const w = await heard(p); ok(wer(TRUTH, w) <= 0.06, `받는 동안의 말도 빠짐없이(틀린 낱말 ${(wer(TRUTH, w) * 100).toFixed(1)}%)`);
    ok(await until(async () => (await rows(p)).every(c => c[1]), 30000), '번역기는 그다음에 받아 밀린 문장까지 번역'); ok(await until(async () => /소리가 거의 들리지 않습니다/.test(await now(p)), 14000), '조용해지면 알림'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p } = await open({ w: 1100, h: 800, pre: TAB, name: '4b' }); eq(await p.$$eval('.seg[aria-label="소리"] button', b => b.map(x => x.getAttribute('aria-pressed'))), ['true', 'false'], '컴퓨터에서는 다른 탭 소리가 처음 값');
    await p.click('#lvGo'); await p.waitForSelector('.capvid'); ok(await until(async () => (await kst(p))[0] === 'ok', 40000), '켜짐'); await sleep(300); const fin = p.evaluate(() => window.__play());
    ok(await until(async () => /Construction/i.test(await now(p)), 15000), '탭의 소리로 자막'); ok(await p.evaluate(() => parseInt(document.querySelector('.lvvol i').style.width, 10) > 15), '소리 크기 막대'); await shot(p, 'own-6-tab');
    ok(await until(async () => (await rows(p)).length >= 3, 12000), '세 문장'); await p.click('button:has-text("잠깐 멈춤")'); ok(await until(() => p.isVisible('button:has-text("이어서 듣기")')), '잠깐 멈춤'); const n = (await rows(p)).length, before = (await rows(p)).map(x => x[0]).join(' '); await sleep(2500); eq([(await rows(p)).length, await p.evaluate(() => window.__ear.RUN.au.readyState)], [n, 'live'], '멈춘 동안에는 적지 않고, 탭 공유는 그대로');
    await p.click('button:has-text("이어서 듣기")'); await fin; await sleep(2500); const after = (await rows(p)).slice(n).map(x => x[0]).join(' '); ok(/coat close/.test(after) && !/Residents say/.test(after), `이어서 들은 말만 붙음(… ${before.split(' ').slice(-3).join(' ')} ‖ ${after.slice(0, 60)}…)`);
    const tm = (await rows(p)).map(x => x[2]); ok(tm.every((t, i) => !i || t >= tm[i - 1]), '문장 시각이 차례대로'); await p.evaluate(() => window.__unshare()); await p.waitForSelector('.plist', { timeout: 15000 }); ok(/탭 공유가 끝나 자막을 저장했습니다/.test(await toast(p)), '공유를 끊으면 저장'); await ctx.close();
  })()]);

  console.log('5. 내려받기가 고장 났을 때');
  {
    const get = p => p.evaluate(() => window.__ear.kitLoad('ear').then(r => [r, window.__ear.KIT.ear.st, window.__ear.KIT.ear.err])), tries = () => net.log.filter(u => u.startsWith('/hf/')).map(u => u.split('/')[2]).join('');
    for (const [mode, name] of [['fail', '첫 주소가 막히면 둘째 주소에서'], ['cut', '받다가 끊기면 둘째 주소에서 다시'], ['junk', '엉뚱한 내용이 오면(지문이 다름) 버리고 둘째 주소에서']]) {
      const { ctx, page: p } = await open({ name: '5' + mode }); net.log = []; net.bad = { a: mode }; const r = await get(p); eq([r.slice(0, 2), tries()], [[true, 'ok'], 'abababab'], name); ok(await p.evaluate(() => window.__ear.KIT.ear.got === window.__ear.KIT.ear.all), '받은 양 셈이 어긋나지 않음'); await ctx.close();
    }
    { // 디스크를 쓰는 방법이 막힌 브라우저: Response.blob()·Blob 저장이 안 돼도 받아서 켜지고, 바이트 그대로 저장해 다음에 다시 씀
      const { ctx, page: p } = await open({ name: '5disk', pre: "Response.prototype.blob = () => Promise.reject(new TypeError('Failed to fetch')); { const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, k) { if (v instanceof Blob) throw new DOMException('no blobs', 'DataCloneError'); return o.call(this, v, k); }; }" }); net.bad = {}; net.log = [];
      const r = await get(p); eq(r.slice(0, 2), [true, 'ok'], '디스크를 쓰는 방법이 막혀 있어도 받아서 켜짐'); ok(await p.evaluate(() => window.__ear.kitLoad('ko')), '번역기도'); await p.reload(); await p.waitForSelector('.go'); await p.click('.mode:has-text("실시간 자막")'); net.log = []; ok(await until(async () => (await kst(p)).join() === 'ok,ok', 20000) && !net.log.length, '저장한 것으로 다시 켬(새로 받지 않음)'); await ctx.close();
    }
    { // 우리 주소의 실행기가 막히면 둘째 주소(저장소의 원본)에서
      const { ctx, page: p } = await open({ name: '5own' }); net.bad = {}; await p.evaluate(() => { for (const f of window.__ear.KIT.ear.files) if (f.id === 'ort' || f.id === 'wasm') f.at[0] = '/apps/ear/asr/nothing-here'; }); const r = await get(p); eq(r.slice(0, 2), [true, 'ok'], '실행기도 첫 주소가 막히면 둘째 주소에서'); await ctx.close();
    }
    net.bad = { a: 'fail', b: 'fail' };
    { const { ctx, page: p } = await open({ name: '5why' }); const r = await get(p); ok(r[0] === false && /^[0-9a-f]{64}: HTTP 503$/.test(r[2]), `어느 파일이 왜 안 됐는지 남김(${r[2].slice(0, 12)}…${r[2].slice(-10)})`); await ctx.close(); }
    const { ctx, page: p } = await open({ sr: true, name: '5x' }); await mic(p); await p.click('#lvGo'); await p.waitForSelector('.caps'); ok(await until(async () => /앱 인식기를 쓸 수 없어 브라우저 인식기로 듣습니다/.test(await toast(p)), 15000), '두 주소가 모두 막히면 브라우저 인식기로 이어 듣는다고 알림');
    await sleep(200); await p.evaluate(() => window.__voice.say('Construction is expected to begin in March.', 30, 400)); ok(await until(async () => (await rows(p)).length === 1), '브라우저 인식기로 자막이 나옴'); ok(/서버로 알아듣는 중/.test((await sleep(1100), await stat(p))), '상태 줄도 바뀜');
    await p.click('.bar .x'); await p.waitForSelector('.plist'); net.bad = {}; await p.click('.bar .x'); await p.waitForSelector('#lvGo'); ok(await until(async () => /앱이 소리를 직접 받아/.test(await how(p))), '다시 열면 앱 인식기로 다시 해 봄'); await ctx.close();
    net.bad = { a: 'fail', b: 'fail' }; const n = await open({ sr: false, name: '5y' }); await mic(n.page); await n.page.click('#lvGo'); ok(await until(async () => /앱 인식기를 받거나 켜지 못했습니다/.test(await n.page.textContent('#lvMsg').catch(() => '')), 15000), '브라우저 인식기도 없으면 까닭과 할 일을 알림'); ok(!(await n.page.evaluate(() => window.__ear.RUN)), '켜진 것이 없음'); await n.ctx.close(); net.bad = {};
  }

  console.log('6. 듣는 도중의 고장, 번역은 틈날 때');
  {
    const { ctx, page: p } = await open({ sr: true, pre: TAB, w: 1100, h: 800, name: '6' }); await p.click('#lvGo'); await p.waitForSelector('.capvid'); ok(await until(async () => (await kst(p)).join() === 'ok,ok', 60000), '인식기와 번역기가 켜짐');
    await p.evaluate(() => { const c = window.__ear.RUN.cap; window.__lag = 9; c.lag = () => window.__lag; window.__play(); }); ok(await until(async () => (await rows(p)).length >= 3, 20000), '밀려 있어도 영어는 나옴'); eq([(await rows(p)).map(c => c[1]).join(''), await p.textContent('.cnowko')], ['', ''], '영어가 밀려 있으면 번역도 초벌도 기다림'); ok(await until(async () => /9초 늦음/.test(await stat(p))), '늦은 만큼 상태 줄에');
    await p.evaluate(() => { window.__lag = 0; }); ok(await until(async () => (await rows(p)).slice(0, 3).every(c => c[1]), 6000), '틈이 나면 밀린 문장부터 번역');
    // 번역기가 멎음 → 다시 켜서 이어 감
    await p.evaluate(() => { window.__ear.KIT.ko.w.terminate(); window.__ear.KIT.ko.hear({ fail: 'dead' }); }); ok(await until(async () => (await rows(p)).length >= 5 && (await kst(p))[1] === 'ok' && (await rows(p)).every(c => c[1]), 25000), '번역기가 멎으면 다시 켜서 이어 감');
    const long = 'So in this case we have got three buckets here, and I can use them to pour color into that central one where they get mixed.', k = await p.evaluate(t => window.__ear.mtOwn(t), long); ok(k.split(' ').length > 10, `띄어쓰기가 빠진 채 나오면 한 번 더 시켜 바로잡음(${k})`);
    const SAY = ['He pleaded not guilty.', 'Mark, what are you seeing there right now?', "It's over. You lost.", 'So why does this matter?', 'Raise your hand if you have heard of this before.', 'My mother worked three jobs. She never complained.', "Let's finish the job.", 'You can find the full list on our website.', 'Thanks for having me.', 'No one knows for sure how it started.'], hi = []; for (const t of SAY) hi.push(await p.evaluate(t => window.__ear.mtOwn(t), t)); for (const [i, t] of SAY.entries()) console.log(`      ${t} → ${hi[i]}`); ok(hi.every(polite) && !hi.some(x => /(?:^|\s)(?:너|네|넌|널|나|내|난)(?:는|를|의|가|을|은|이|에게)?\s/.test(x)), '진짜 번역기의 우리말이 모두 높임말');
    const mid = await p.evaluate(() => window.__ear.mtOwn('the city council voted tonight to extend the riverside bus', true)); ok(/ …$/.test(mid) && !/요 …$/.test(mid), `말하는 도중의 초벌은 맺지 않음(${mid})`);
    // 인식기가 죽음 → 브라우저 인식기로
    await p.evaluate(() => window.__ear.KIT.ear.hear({ fail: 'out of memory' })); ok(await until(async () => /브라우저 인식기로 듣습니다/.test(await toast(p))), '인식기가 도중에 죽으면 브라우저 인식기로 이어 들음'); const n = (await rows(p)).length; ok(n >= 4, '그때까지의 자막은 그대로'); await sleep(300); await p.evaluate(() => window.__voice.say('That is all for tonight.', 30, 400)); ok(await until(async () => (await rows(p)).length === n + 1), '이어서 자막'); eq((await p.evaluate(() => window.__srLog.slice(-1)[0].track)), 'audio:live', '같은 탭의 소리로'); await ctx.close();
  }

  console.log('7. 휴대폰 데이터, 고르기, 좁은 화면, 아티팩트 판, 파일 판');
  {
    const UA = 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36', cell = "Object.defineProperty(navigator, 'connection', { value: { type: 'cellular', saveData: false }, configurable: true });";
    const { ctx, page: p } = await open({ w: 320, h: 640, ua: UA, touch: true, dark: true, sr: true, pre: cell, name: '7' }); net.log = []; const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(await until(async () => /약 11[0-9]MB/.test(await how(p))) && await wide() <= 0, '320px 준비 화면'); await shot(p, 'own-7-320', true); await p.click('#lvGo'); ok(await until(async () => /휴대폰 데이터로 이어져 있습니다\. 그래도 약 11[0-9]MB를 받을까요/.test(await p.textContent('#lvMsg'))), '휴대폰 데이터면 받기 전에 물음'); eq([net.log.length, await p.evaluate(() => !!window.__ear.RUN)], [0, false], '묻기 전에는 받지 않음'); ok(await wide() <= 0, '물음도 320px 안에'); await shot(p, 'own-8-cell');
    await p.click('button:has-text("이번만 브라우저 인식기로")'); await p.waitForSelector('.caps'); eq([await p.evaluate(() => window.__srLog.length), net.log.length], [1, 0], '브라우저 인식기로 바로 시작'); await p.click('.bar .x'); await p.waitForSelector('#lvGo');
    await p.click('#lvGo'); await p.click('button:has-text("받고 시작")'); await p.waitForSelector('.caps'); ok(await until(async () => (await kst(p))[0] === 'ok', 40000), '받고 시작'); ok(await until(async () => (await rows(p)).length >= 2, 20000) && await wide() <= 0, '320px 자막 화면'); await shot(p, 'own-9-320-run'); await p.click('.bar .x'); await p.waitForSelector('.plist', { timeout: 20000 }); await p.click('.bar .x');
    await p.waitForSelector('#lvGo'); await p.click('.seg[aria-label="인식기"] button:has-text("브라우저 인식기")'); ok(/자주 놓칩니다/.test(await how(p)) && (await p.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi.live')).set.eng)) === 'web', '브라우저 인식기를 고를 수 있고 기억함'); await ctx.close();
    // 아티팩트 판에는 들어가지 않음
    ok(!/registerProcessor|class Ear /.test(artifactHtml()) && /const KIT_SRC = \{\}/.test(artifactHtml()), '아티팩트 판에는 인식기 코드를 넣지 않음');
    // 파일 판: 실행기는 웹 주소에서
    const fctx = await browser.newContext({ viewport: { width: 420, height: 860 }, locale: 'ko-KR' }); await routeFonts(fctx); await fctx.addInitScript(SPEECH_MOCK); await fctx.route('https://jwlee1209-pixel.github.io/apps/ear/asr/**', r => { const f = path.join(WEB, 'asr', new URL(r.request().url()).pathname.split('/').pop()); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }); });
    const f = await fctx.newPage(); f.on('pageerror', e => all.push('file ' + e.message)); await f.goto('file://' + path.join(ROOT, 'dist', `영어귀트기_v${VER}.html`)); await f.click('.mode:has-text("실시간 자막")'); await f.waitForSelector('#lvGo'); await f.evaluate(HOOK, BASE); await f.click('button:has-text("지어낸 뉴스 20초로 시험해 보기")'); ok(await until(async () => (await rows(f)).length >= 2 && (await rows(f))[0][1], 45000), `파일 판에서도 됨(${JSON.stringify((await rows(f))[0] || [])})`); await fctx.close();
  }
  eq(all, [], '페이지 오류 없음');
  await browser.close(); srv.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
