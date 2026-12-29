// 실시간 자막 시험(v1.13, v1.14 빠른 말): 앱 안 인식기를 쓸 수 없는 브라우저와 아티팩트 판. 앱 안 인식기(v1.15)는 test-own.js. 먼저 node build.js
//  · 끊기: 부호 있는 글·없는 글·마구 섞은 말에서 낱말이 빠지거나 겹치지 않음, 쉬지 않는 뉴스는 마디에서
//  · 빠른 말: 말하는 도중의 초벌, 한 박자에 한 번 묶어 묻기, 막히면 뜸하게, 지난 자막에서 한 문장으로 묶기
//  · 컴퓨터 크롬: 탭 고르기(취소·소리 없이·막힘·화면 전체) → 그 탭의 소리로 자막 → 우리말 → 작은 창 → 끝내면 저장, 공유를 끊거나 창을 닫아도 저장
//  · 알아듣기: 영어 꾸러미 받기(누른 자리에서, 받는 동안 서버로), 안 되면 서버로, 저절로 끊겨도 빠짐없이, 인터넷 끊김, 마이크 막힘
//  · 우리말: 크롬 번역기(받는 중이면 밀린 문장까지) → MyMemory(하루 한도·끊김) → 내 Claude 키(고를 때만) · 끄기
//  · 휴대폰: 마이크로(한마디씩 듣는 옛 크롬 포함) · 아티팩트 판: Claude 음성 입력과 묻기, 없으면 웹 주소로
//  · 지난 자막: 이름·복사·가리기·지우기·받아쓰기로 잇기(열어 둔 영화 자막은 그대로), 서른 번까지, 저장 공간
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { routeFonts } = require('../tools/fonts');
const { artifactHtml, ok, eq, sleep, done, ROOT, SHOTS, SPEECH_MOCK } = require('./common');
const M = require('./live-mocks'), { NEWS } = M;

const WEB = path.join(ROOT, 'dist', 'web', 'ear'), BASE = 'https://jwlee1209-pixel.github.io/apps/ear/', ART = 'https://ear.test/';
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
  old: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',
  chrome130: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
};
const all = [], keyOf = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TITLE = '실시간 자막';
const LONG = 'Forecasters say some towns could see more than two feet of snow by Friday morning, and highway officials are urging people to stay off the roads unless they absolutely have to travel.';      // 쉬지 않고 읽는 긴 뉴스 문장(지어낸 것)

(async () => {
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const open = async (o = {}) => {
    const g = { mm: [], mmMode: '', api: [], apiMode: '' };
    const ctx = await browser.newContext({ viewport: { width: o.w || 1100, height: o.h || 800 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', userAgent: o.ua, hasTouch: !!o.touch, isMobile: !!o.touch, permissions: ['clipboard-read', 'clipboard-write'] });
    await routeFonts(ctx);
    await ctx.addInitScript(SPEECH_MOCK);
    if (o.pre) await ctx.addInitScript(o.pre);
    if (!o.art) await ctx.addInitScript('delete window.DecompressionStream;');           // 앱 안 인식기를 못 쓰는 브라우저 → 브라우저 음성 인식(v1.13 의 길)
    if (o.art) await ctx.addInitScript(M.CLAUDE_LIVE);
    else { if (o.sr !== false) await ctx.addInitScript(M.SR_LIVE); await ctx.addInitScript(M.TAB_MOCK); await ctx.addInitScript(o.tr === false ? M.NO_TR : M.TR_MOCK); }
    await ctx.route('https://api.mymemory.translated.net/**', async r => {
      const q = new URL(r.request().url()).searchParams; g.mm.push([q.get('q'), q.get('langpair'), Date.now()]);
      if (g.mmMode === 'net') return r.abort('internetdisconnected');
      const J = x => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(x) });
      if (g.mmMode === 'quota') return J({ responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.' }, quotaFinished: true, responseStatus: 429 });
      const hit = NEWS.find(n => keyOf(n[0]) === keyOf(q.get('q')));
      return J({ responseData: { translatedText: hit ? hit[1] : (o.say || {})[q.get('q')] || '뜻 ' + q.get('q') }, quotaFinished: false, responseStatus: 200 });
    });
    const brain = new Function(M.BRAIN + '; return brainLive;')();
    await ctx.route('https://api.anthropic.com/**', async r => {
      const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, q = r.request();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H, body: '' });
      const b = JSON.parse(q.postData()); g.api.push({ h: q.headers(), b, url: q.url() });
      const bad = (s, type, message) => r.fulfill({ status: s, headers: H, body: JSON.stringify({ type: 'error', error: { type, message } }) });
      if (g.apiMode === '401') return bad(401, 'authentication_error', 'invalid x-api-key');
      if (g.apiMode === 'busy') { g.apiMode = ''; return bad(529, 'overloaded_error', 'Overloaded'); }
      return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ content: [{ type: 'text', text: brain(b.system + '\n\n' + b.messages[0].content) }], usage: { input_tokens: 500, output_tokens: 100 } }) });
    });
    await ctx.route(BASE + '**', r => {
      const f = new URL(r.request().url()).pathname.slice('/apps/ear/'.length) || 'index.html', fp = path.join(WEB, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
      return r.fulfill({ status: 200, contentType: { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', png: 'image/png' }[f.split('.').pop()], body: fs.readFileSync(fp) });
    });
    await ctx.route(ART + '**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: artifactHtml() }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => all.push((o.name || '') + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) all.push((o.name || '') + ' console: ' + m.text()); });
    await page.goto(o.url || (o.art ? ART : BASE));
    await page.waitForSelector(o.wait || '.go');
    return { ctx, page, g };
  };
  const shot = async (p, n, full) => { await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }); };
  const setup = p => p.click(`.mode:has-text("${TITLE}")`);
  const go = async p => { await p.click('#lvGo'); await p.waitForSelector('.caps'); };
  const say = (p, a, z, gap = 22, pause = 380) => p.evaluate(([xs, gap, pause]) => { let ms = 0; for (const x of xs) ms = window.__voice.say(x, gap, pause); return ms; }, [NEWS.slice(a, z).map(x => x[0]), gap, pause]);
  const rows = p => p.evaluate(() => { const R = window.__ear.RUN, r = R ? R.rec : window.__ear.LV.list[0]; return r ? r.lines.map(c => [c[1], c[2]]) : []; });
  const until = async (fn, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; };
  const have = (p, n, ko = true) => until(async () => { const x = await rows(p); return x.length >= n && (!ko || x.slice(0, n).every(c => c[1])); });
  const capText = p => p.$$eval('.cap', els => els.map(e => [e.children[0].textContent, e.children[1].textContent]));
  const toast = p => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const stat = p => p.textContent('.lvstat');
  const store = p => p.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi.live') || 'null'));
  const sr = p => p.evaluate(() => window.__srLog.slice());
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const title = p => p.textContent('.bar .wrap, .bar');
  const words = s => keyOf(s).split(' ').filter(Boolean);
  const pack = "window.__pack='available';";

  console.log('1. 문장 끊기');
  {
    const { ctx, page: p } = await open();
    const r = await p.evaluate(([news, LONG]) => {
      const { lineCutter, cleanEn, readRows, sameWords } = window.__ear.LINES, { CUT } = window.__ear;
      const mk = o => { const out = [], c = lineCutter((t, open, mid) => out.push([t, !!open, !!mid]), o), S = { now: 0, out, c, step(ms) { for (let k = 0; k < ms; k += 150) { S.now += 150; c.tick(S.now); } }, say(text, gap = 250, rest = 700) { const ws = text.split(' '); for (let i = 1; i <= ws.length; i++) { S.step(gap); c.live(ws.slice(0, i).join(' '), S.now); } if (rest) { S.step(rest); c.final(text, S.now); } }, texts: () => out.map(x => x[0]) }; return S; };
      const res = {};
      // 부호 있는 글이 쉬지 않고 이어짐 → 문장마다
      let s = mk({ need: CUT.dev }); s.say(news.join(' '), 200, 0); s.c.final(news.join(' '), s.now); s.c.flush(); res.punc = s.texts();
      // 부호 없는 글: 낱말은 그대로, 토막은 34낱말을 넘지 않음
      s = mk({}); const raw = news.join(' ').replace(/[.,?!]/g, '').toLowerCase(); s.say(raw, 200, 700); s.step(3000); s.c.flush(); res.raw = [s.texts().join(' ') === raw, Math.max(...s.texts().map(t => t.split(' ').length)), s.out.length];
      // 마구 섞은 말
      const V = 'the council said that they will not raise the price of water until next spring because many families are still paying for repairs and so what does this mean for you the minister called it a fair deal but critics say it came too late 3.5 percent $45,000 10:30'.split(' ');
      let bad = [];
      for (let seed = 1; seed <= 400; seed++) {
        let x = seed * 7919 >>> 0; const r = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5) >>> 0) / 4294967296), s = mk(seed % 3 ? { need: seed % 3 > 1 ? CUT.dev : CUT.ai } : {}), truth = []; let utt = [];
        const show = z => { const w = utt.slice(); if (z && w.length > 1) w[w.length - 1] = 'zebra'; s.c.live(w.join(' '), s.now); };
        for (let i = 0; i < 70; i++) { const w = V[Math.floor(r() * V.length)]; truth.push(w); utt.push(w); s.step(150 + r() * 250); show(r() < 0.2); if (r() < 0.2) continue; show(false); if (r() < 0.08) { s.step(300 + r() * 700); s.c.final(utt.join(' '), s.now, true); utt = []; s.step(r() * 2500); } else if (r() < 0.02) { s.c.end(s.now); utt = []; s.step(200); } }
        show(false); s.c.flush(); if (s.texts().join(' ') !== truth.join(' ')) bad.push(seed);
      }
      res.bad = bad;
      // 쉬지 않는 긴 문장: 번역 방식마다 끊는 정도
      res.long = [['dev', CUT.dev], ['ai', CUT.ai], ['mm', null]].map(([k, need]) => { const s = mk(need ? { need } : {}); s.say(news[0] + ' ' + LONG, 300, 0); s.c.final(news[0] + ' ' + LONG, s.now); s.c.flush(); return [k, s.out.slice(1)]; });
      res.rows = [readRows('1|안녕하세요.\n2|눈이 옵니다.|It is snowing.', 2), readRows('```\n1. 하나\n이어지는 줄\n3|없는 번호\n2|두 번째', 2), readRows('번호 없이 한 줄', 1), readRows('1|English only\n2|1,100편', 2), readRows('', 1)];
      res.same = [sameWords('and wind gusts of up to 60 miles an hour', 'and wind gusts of up to 60 miles an hour.'), sameWords('the forcasters say it will snow by friday', 'The forecasters say it will snow by Friday,'), sameWords('the storm is moving in', 'A completely different sentence.'), sameWords('the storm is moving in', '')];
      res.clean = [cleanEn('good evening and welcome'), cleanEn('what does this mean for you'), cleanEn('they said that', true)];
      return res;
    }, [NEWS.map(x => x[0]), LONG]);
    eq(r.punc, NEWS.map(x => x[0]), '부호가 붙어 오면 쉬지 않고 이어져도 문장마다 나눔');
    ok(r.raw[0] && r.raw[1] <= 34 && r.raw[2] >= 5, `부호 없이 이어져도 낱말이 그대로이고 알맞게 나뉨(${r.raw[2]}토막, 가장 긴 것 ${r.raw[1]}낱말)`);
    eq(r.bad, [], '마구 섞은 말 400번에서 낱말이 빠지거나 겹치거나 순서가 바뀌지 않음');
    const [dev, ai, mm] = r.long.map(x => x[1]), join = xs => xs.map(x => x[0]).join(' ');
    ok([dev, ai, mm].every(x => join(x) === LONG), '쉬지 않는 긴 문장을 마디에서 끊어도 낱말이 그대로'); eq(dev.map(x => x[0]), ['Forecasters say some towns could see more than two feet of snow by Friday morning,', 'and highway officials are urging people to stay off the roads', 'unless they absolutely have to travel.'], '끊는 자리'); eq(dev.map(x => x[2]), [true, true, false], '문장 도중의 마디에서 끊었는지도 알림'); ok(mm.length >= dev.length && mm.every(x => x[0].split(' ').length <= 19), `초벌이 없는 번역은 더 짧게(${mm.length}토막)`);
    eq(r.rows, [[{ n: 1, ko: '안녕하세요.', en: '' }, { n: 2, ko: '눈이 옵니다.', en: 'It is snowing.' }], [{ n: 1, ko: '하나 이어지는 줄', en: '' }, { n: 2, ko: '두 번째', en: '' }], [{ n: 1, ko: '번호 없이 한 줄', en: '' }], [{ n: 2, ko: '1,100편', en: '' }], []], 'Claude의 답 읽기: 줄바꿈·없는 번호·번호 없는 답·영어로 답한 줄'); eq(r.same, [true, true, false, false], '부호를 넣은 영어는 들린 말과 같을 때만 씀');
    eq(r.clean, ['Good evening and welcome.', 'What does this mean for you?', 'They said that'], '첫 글자와 끝 부호');
    await ctx.close();
  }

  console.log('2. 컴퓨터 크롬: 준비 화면과 탭 고르기');
  {
    const { ctx, page: p } = await open({ pre: pack, name: '2' });
    eq(await p.$$eval('.mode', b => b.filter(x => x.offsetParent).map(x => x.querySelector('b').textContent)), ['받아쓰기', '소리 구별', '연음', '통으로 듣기', '실시간 자막', '자막으로 연습', '복습', '기록', '설정'], '처음 화면 메뉴에 ‘실시간 자막’');
    await setup(p);
    eq(await p.$$eval('.seg[aria-label="소리"] button', b => b.map(x => [x.textContent, x.getAttribute('aria-pressed')])), [['다른 탭 소리', 'true'], ['마이크', 'false']], '다른 탭 소리가 처음 값');
    ok(await p.evaluate(() => document.querySelector('details.help').open), '처음에는 ‘탭 고르는 법’이 펼쳐짐');
    ok(!/null|undefined/.test(await p.evaluate(() => document.body.innerText)), '빈 글자(null)가 찍히지 않음');
    ok(await until(async () => /이 컴퓨터 안에서 글로 바꿉니다/.test(await p.textContent('#lvHow')) && /이 기기 안에서 번역합니다/.test(await p.textContent('#lvHow'))), '알아듣기·번역이 이 기기 안에서 된다고 알림'); ok(/말하는 도중에는 초벌이 흐리게/.test(await p.textContent('#lvHow')), '초벌이 무엇인지 알림');
    await shot(p, 'lv-1-setup', true);
    // 취소
    await p.evaluate(() => { window.__pick = 'cancel'; }); await p.click('#lvGo'); await sleep(150);
    eq([await p.textContent('#lvMsg'), await p.evaluate(() => [document.querySelector('#lvGo').disabled, !!window.__ear.RUN])], ['', [false, false]], '탭 고르기를 취소하면 조용히 그대로');
    const pk = await p.evaluate(() => window.__pickLog[0]);
    ok(pk.gesture && pk.sys === 'include' && pk.self === 'exclude' && pk.sw === 'include' && pk.ctl && pk.video.displaySurface === 'browser' && pk.audio.echoCancellation === false && pk.audio.suppressLocalAudioPlayback === false, '누른 자리에서 바로 부름: 탭 먼저, 소리 다듬기 끔, 원래 탭의 소리도 계속 남');
    await p.evaluate(() => { window.__pick = 'noaudio'; }); await p.click('#lvGo');
    ok(await until(async () => /탭 오디오도 공유/.test(await p.textContent('#lvMsg'))), '소리 없이 고르면 ‘탭 오디오도 공유’를 켜라고 알림');
    eq(await p.evaluate(() => window.__tabs[0].getTracks().map(t => t.readyState)), ['ended'], '그때 받은 화면은 바로 끊음');
    await p.evaluate(() => { window.__pick = 'system'; }); await p.click('#lvGo');
    ok(await until(async () => /시스템 설정/.test(await p.textContent('#lvMsg'))), '컴퓨터가 막았으면 어디서 켜는지 알림');
    // 고르는 사이에 다른 화면으로 감
    await p.evaluate(() => { window.__pick = 'ok'; window.__pickMs = 300; }); await p.click('#lvGo'); await p.click('.bar .x'); await sleep(500);
    eq(await p.evaluate(() => [!!window.__ear.RUN, window.__tabs[1].getTracks().every(t => t.readyState === 'ended'), !!document.querySelector('.go')]), [false, true, true], '고르는 사이에 나가면 켜지 않고 끊음');
    await p.evaluate(() => { window.__pickMs = 20; });

    console.log('3. 탭 소리로 자막');
    await setup(p); await go(p);
    ok(await until(async () => /듣는 중/.test(await p.textContent('.cnow'))), '듣는 중이라고 알림');
    await say(p, 0, 4); ok(await have(p, 4), '네 문장이 다 나옴');
    eq(await capText(p), NEWS.slice(0, 4), '영어 문장 그대로, 문장마다 우리말');
    const L = await sr(p);
    eq([L.length, L[0].track, L[0].local, L[0].punc, L[0].cont, L[0].interim, L[0].lang], [1, 'audio:live', true, true, true, true, 'en-US'], '그 탭의 소리로, 이 기기 안에서, 문장 부호까지');
    ok(/문장 4개 · 이 컴퓨터 안에서 알아듣는 중 · 크롬 번역기/.test((await sleep(1100), await stat(p))), '상태 줄');
    ok(await p.evaluate(() => parseInt(document.querySelector('.lvvol i').style.width, 10) > 20), '소리 크기 막대');
    ok(await p.evaluate(() => { const v = document.querySelector('.capvid'); return v.videoWidth === 960 && v.muted && !v.hidden; }), '고른 탭의 화면도 함께(소리는 원래 탭에서만)');
    const tm = (await p.evaluate(() => window.__ear.RUN.rec.lines.map(c => c[0]))); ok(tm.every((t, i) => !i || t >= tm[i - 1]), `문장 시각이 차례대로(${tm.join(', ')})`);
    // 말하는 중인 글
    await p.evaluate(() => window.__voice.say('Residents say the change', 60, 50)); await sleep(180);
    const mid = await p.textContent('.cnow'); ok(/^residents/i.test(mid) || /Residents/.test(mid), `말하는 중인 글이 바로 보임(${mid})`);
    await shot(p, 'lv-2-run');
    await p.evaluate(() => window.__voice.say('will cut their morning commute in half.', 30, 400)); ok(await have(p, 5), '이어서 한 문장으로');
    eq((await rows(p))[4], NEWS[3], '잠깐 쉰 문장도 하나로 이어짐');
    // 영상 끄기
    await p.click('button:has-text("영상 끄기")'); eq(await p.evaluate(() => [document.querySelector('.capvid').hidden, window.__ear.RUN.vi.enabled, window.__ear.RUN.au.readyState]), [true, false, 'live'], '영상을 꺼도 소리는 그대로'); 
    await p.click('button:has-text("영상 보기")');
    // 잠깐 멈춤
    await p.click('button:has-text("잠깐 멈춤")'); await p.waitForSelector('button:has-text("이어서 듣기")');
    eq(await p.evaluate(() => window.__srLive), 0, '잠깐 멈추면 음성 인식이 꺼짐');
    const t0 = await stat(p); await say(p, 5, 6); await sleep(1300);
    eq([(await rows(p)).length, await stat(p) === t0, /잠깐 멈췄습니다/.test(await p.textContent('.cnow'))], [5, true, true], '멈춘 동안의 말은 받지 않고 시간도 멈춤');
    await p.click('button:has-text("이어서 듣기")'); await sleep(150); await say(p, 6, 8); ok(await have(p, 7), '이어서 들음');
    eq((await rows(p)).slice(5), NEWS.slice(6, 8), '이어서 들은 문장');
    // 위로 올려 보면 따라가지 않음
    await p.evaluate(() => { document.querySelector('.caps').scrollTop = 0; }); await sleep(100);
    ok(await p.isVisible('.lvdown'), '위로 올리면 ‘새 자막 보기’ 단추');
    await say(p, 0, 1); await have(p, 8); eq(await p.evaluate(() => document.querySelector('.caps').scrollTop), 0, '지난 자막을 읽는 동안에는 밀려 내려가지 않음');
    await p.click('.lvdown'); ok(await p.evaluate(() => { const b = document.querySelector('.caps'); return b.scrollHeight - b.scrollTop - b.clientHeight < 40 && document.querySelector('.lvdown').hidden; }), '누르면 맨 끝으로');
    // 보이기와 글자 크기
    const vis = async () => p.evaluate(() => { const c = document.querySelector('.cap:last-child'), d = e => getComputedStyle(e).display; return [d(c.children[0]), d(c.children[1])]; });
    await p.selectOption('.lvctl select', 'en'); eq(await vis(), ['block', 'none'], '영어만'); await p.selectOption('.lvctl select', 'ko'); eq(await vis(), ['none', 'block'], '우리말만');
    await p.selectOption('.lvctl select', 'hide'); const col = () => p.evaluate(() => getComputedStyle(document.querySelector('.cap:last-child .cen')).color);
    ok(/, 0\)$|transparent/.test(await col()), '가리고 듣기: 글이 흐리게'); await p.click('.cap:last-child'); ok(!/, 0\)$/.test(await col()), '누르면 그 문장만 보임'); await p.selectOption('.lvctl select', 'both');
    const fs0 = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.cen')).fontSize)); await p.click('[aria-label="글자 크게"]'); ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.cen')).fontSize)) > fs0, '글자 크게');
    eq([(await store(p)).set.show, (await store(p)).set.size], ['both', 2], '보이기와 글자 크기를 기억'); await p.click('[aria-label="글자 작게"]');

    console.log('4. 작은 창, 끝내기');
    await p.click('button:has-text("작은 창")'); await p.waitForFunction(() => window.documentPictureInPicture.window);
    ok(await until(() => p.evaluate(() => window.documentPictureInPicture.window.document.querySelectorAll('.cap').length === 8)), '자막이 작은 창으로 옮겨 감');
    await say(p, 1, 2); await have(p, 9);
    const pip = await p.evaluate(() => { const w = window.documentPictureInPicture.window, d = w.document, b = d.querySelector('.caps'); return [[...d.querySelectorAll('.cap')].slice(-1)[0].textContent, w.getComputedStyle(b).backgroundColor, b.scrollHeight - b.scrollTop - b.clientHeight < 40, document.querySelectorAll('.cap').length, document.querySelector('.lvaway').textContent.includes('작은 창에 띄웠습니다')]; });
    eq(pip, [NEWS[1].join(''), 'rgb(15, 19, 52)', true, 0, true], '작은 창에서도 이어서 나오고 끝을 따라감');
    await p.evaluate(() => window.documentPictureInPicture.window.close()); ok(await until(() => p.evaluate(() => document.querySelectorAll('.capslot .cap').length === 9 && !window.__ear.RUN.pip)), '작은 창을 닫으면 자막이 제자리로');
    await p.click('button:has-text("작은 창")'); await p.waitForFunction(() => window.documentPictureInPicture.window);
    await p.click('.bar .x'); await p.waitForSelector('.plist');
    eq(await p.evaluate(() => [!!window.documentPictureInPicture.window, !!window.__ear.RUN, window.__srLive, window.__tabs[2].getTracks().map(t => t.readyState)]), [false, false, 0, ['ended', 'ended']], '끝내면 작은 창·음성 인식·탭 소리가 모두 꺼짐');
    const st = await store(p); eq([st.list.length, st.list[0].lines.length, st.list[0].src], [1, 9, 'tab'], '이 브라우저에 저장');
    ok(/다른 탭 · 0:\d\d · 문장 9개/.test(await p.textContent('.card')), '지난 자막 화면'); await shot(p, 'lv-3-rec', true);
    // 끝내는 순간에 하던 말
    await p.click('.bar .x'); ok(!(await p.evaluate(() => document.querySelector('details.help').open)), '한 번 해 본 뒤에는 ‘탭 고르는 법’이 접힘');
    await go(p); await sleep(120); await p.evaluate(() => window.__voice.say('and this is the last thing they said', 25, 0)); await sleep(230); await p.click('.bar .x'); await p.waitForSelector('.plist');
    const last = (await rows(p)).map(x => x[0]).join(' '); ok(/^And this is the last thing they said/.test(last), `끝내기를 눌렀을 때 하던 말까지 남음(${last})`);
    ok(await until(async () => (await rows(p)).every(x => x[1])), '끝낸 뒤에도 남은 번역을 마저 붙임'); ok(await until(() => p.evaluate(() => [...document.querySelectorAll('.plist .pko')].every(e => e.textContent && e.textContent !== '…'))), '지난 자막 화면에도 그 번역이 나타남');
    // 탭 공유를 끊음, 들은 말이 없을 때
    await p.click('.bar .x'); await go(p); await sleep(100); await say(p, 0, 1); await have(p, 1); await p.evaluate(() => window.__unshare()); await p.waitForSelector('.plist'); ok(/탭 공유가 끝나/.test(await toast(p)), '공유를 끊으면 저절로 저장');
    await p.click('.bar .x'); await go(p); await sleep(100); await p.click('.bar .x'); await p.waitForSelector('#lvGo'); eq((await store(p)).list.length, 3, '들은 말이 없으면 저장하지 않음'); ok(/들은 말이 없어/.test(await toast(p)), '그렇다고 알림');
    // 창을 갑자기 닫아도
    await go(p); await sleep(100); await say(p, 2, 4); await have(p, 2); await p.reload(); await p.waitForSelector('.go'); await setup(p);
    eq(await p.$$eval('.item', x => x.length), 4, '듣던 중에 창을 닫아도 그때까지의 자막이 남음');
    // 화면 전체
    await p.evaluate(() => { window.__pick = 'monitor'; }); await go(p); eq(await p.evaluate(() => [document.querySelector('.capvid').hidden, window.__ear.LV.set.pic]), [true, true], '화면 전체를 고르면 화면은 감춤(거울 속 거울)'); await p.click('.bar .x');
    await ctx.close();
  }

  console.log('5. 알아듣기: 영어 꾸러미·서버·끊김');
  await Promise.all([(async () => {
    const { ctx, page: p } = await open({ pre: "window.__pack='downloadable'; window.__packMs=1500;", name: '5a' });
    await setup(p); ok(await until(async () => /처음 한 번 크롬이 영어 꾸러미를 내려받습니다/.test(await p.textContent('#lvHow'))), '꾸러미가 없으면 받는다고 알림');
    await go(p); await sleep(80);
    const pl = await p.evaluate(() => window.__packLog.filter(x => x[0] === 'install')); eq([pl.length, pl[0][2], JSON.parse(pl[0][1])], [1, true, { langs: ['en-US'], processLocally: true }], '듣기 시작을 누른 자리에서 꾸러미를 받음');
    eq((await sr(p)).map(x => x.local), [false], '받는 동안은 서버로'); ok(/영어 꾸러미를 받는 중\(그동안 구글 서버로\)/.test(await stat(p)), '그렇다고 알림');
    await say(p, 0, 7); ok(await until(async () => (await sr(p)).some(x => x.local)), '다 받으면 말이 쉴 때 이 기기 안으로 옮김');
    await until(() => p.evaluate(() => Date.now() > window.__voice.at + 900)); const got = await p.evaluate(() => [window.__voice.got.join(' '), window.__voice.lost.length]), out = (await rows(p)).map(x => x[0]).join(' ');
    eq(words(out), words(got[0]), `옮기는 사이에도 들은 낱말이 빠지거나 겹치지 않음(놓친 낱말 ${got[1]}개)`); ok(got[1] <= 1, '옮기느라 놓친 말이 거의 없음');
    ok(/이 컴퓨터 안에서 알아듣는 중/.test((await sleep(1000), await stat(p))), '옮긴 뒤의 상태 줄'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p } = await open({ pre: pack + "window.__lb=1;", name: '5b' });
    await p.evaluate(() => { window.__voice.localBad = 'network'; }); await setup(p); await go(p); await sleep(300); await say(p, 0, 2); await have(p, 2);
    const L = await sr(p); eq([L[0].local, L[L.length - 1].local], [true, false], '이 기기 안 인식이 안 되면 서버로'); eq((await rows(p)).map(x => keyOf(x[0])), NEWS.slice(0, 2).map(x => keyOf(x[0])), '그 뒤로 자막이 나옴');
    ok(/구글 서버로 알아듣는 중/.test(await until(async () => /구글 서버로/.test(await stat(p))) && await stat(p)), '상태 줄도 바뀜'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p } = await open({ pre: pack, name: '5c' });
    await p.evaluate(() => { window.__voice.deaf = 'local'; }); await setup(p); await go(p);
    ok(await until(async () => /소리는 나는데 영어를 알아듣지 못하고/.test(await p.textContent('.cnow')), 14000), '소리는 나는데 못 알아들으면 그렇다고 알림');
    ok(await until(async () => (await sr(p)).slice(-1)[0].local === false, 22000), '처음부터 25초 동안 한마디도 못 알아들으면 서버로'); await sleep(100); await say(p, 0, 1); ok(await have(p, 1), '그 뒤로 자막이 나옴'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p } = await open({ pre: pack + 'window.__tabVol=0;', name: '5d' });
    await setup(p); await go(p); await p.evaluate(() => { window.__tabVol = 0.004; }); await sleep(8200); ok(/듣는 중/.test(await p.textContent('.cnow')), '아주 작은 소리도 소리로 침'); await p.evaluate(() => { window.__tabVol = 0; }); ok(await until(async () => /고른 탭에서 소리가 나지 않습니다/.test(await p.textContent('.cnow')), 12000), '탭에서 소리가 안 나면 알림'); await p.evaluate(() => { window.__tabVol = 0.2; }); ok(await until(async () => /듣는 중|소리는 나는데/.test(await p.textContent('.cnow')), 4000), '소리가 나면 사라짐');
    // 오래 멈춰 둔 영상: 쉬었다가 소리가 나면 저절로
    await say(p, 0, 1); await have(p, 1); await p.evaluate(() => { window.__tabVol = 0; window.__ear.LV.quiet = 1500; }); ok(await until(async () => /소리가 나면 저절로 이어 듣습니다/.test(await p.textContent('.cnow')), 5000), '오래 조용하면 쉼'); eq(await p.evaluate(() => [window.__srLive, !!window.__ear.RUN.on]), [0, true], '쉬는 동안 음성 인식은 꺼 둠'); await p.evaluate(() => { window.__ear.LV.quiet = 600000; window.__tabVol = 0.2; }); ok(await until(() => p.evaluate(() => window.__srLive === 1 && !!window.__voice.ear), 4000), '소리가 나면 저절로 다시 들음'); await say(p, 1, 2); ok(await have(p, 2), '이어서 자막이 나옴'); eq(await rows(p), NEWS.slice(0, 2), '빠지거나 겹치지 않음'); await ctx.close();
  })()]);
  // 오래 걸리는 것은 다른 시험과 나란히
  const slow = Promise.all([(async () => {
    const { ctx, page: p } = await open({ pre: pack, name: '5m' });
    await setup(p); await go(p); await sleep(100); await say(p, 0, 1); await have(p, 1); await sleep(27500); eq([(await sr(p)).map(x => x.local), /음악이거나 다른 말/.test(await p.textContent('.cnow'))], [[true], true], '알아들은 적이 있으면 음악이 25초 넘게 이어져도 이 기기 안에서 그대로'); await say(p, 1, 2); ok(await have(p, 2), '음악 뒤에 이어서 자막'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack, name: '6h' });
    await setup(p); await go(p); await sleep(100); await p.evaluate(() => { window.__trSlow = 999999; }); await say(p, 0, 2); await have(p, 2, false); await sleep(14000); await p.evaluate(() => { window.__trSlow = 15; }); ok(await have(p, 2), '번역기가 대답 없이 멎어도 새로 만들어 이어 감'); eq([await rows(p), g.mm.length], [NEWS.slice(0, 2), 0], '두 문장 모두 번역'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack + "window.__tr='downloadable'; window.__trMs=300; window.__trFail=1;", name: '6i' });
    await setup(p); ok(await until(async () => /크롬 번역기를 받을 때까지 무료 번역 서버\(MyMemory\)/.test(await p.textContent('#lvHow'))), '번역기를 받다가 끊기면 그동안 무료 번역 서버로'); await p.evaluate(() => { window.__trFail = 0; }); await go(p); ok(await until(() => p.evaluate(() => window.__ear.TR.st === 'ok')), '다음에 누를 때 다시 받음'); await sleep(60); await say(p, 0, 1); ok(await have(p, 1) && g.mm.length === 0, '받은 번역기로 번역'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack + "window.__tr='downloadable'; window.__trMs=200; window.__trHang=1;", name: '6j' });
    await p.evaluate(() => { window.__ear.TR.slow = 2500; }); await setup(p); await go(p); await sleep(60); await say(p, 0, 2); await have(p, 2, false); eq([g.mm.length, (await rows(p)).map(x => x[1])], [0, ['', '']], '번역기를 받는 동안 잠깐은 기다림'); ok(await have(p, 2) && g.mm.length === 2, '내려받기가 멎어 있으면 무료 번역 서버로 밀린 문장부터'); await p.evaluate(() => window.__trGo()); ok(await until(() => p.evaluate(() => window.__ear.TR.st === 'ok')), '나중에라도 다 받으면'); await say(p, 2, 3); ok(await have(p, 3) && g.mm.length === 2, '크롬 번역기로 돌아옴'); await p.click('.bar .x'); await p.waitForSelector('.plist'); await ctx.close();
  })()]);
  {
    const { ctx, page: p } = await open({ pre: pack, name: '5e' });
    await p.evaluate(() => { window.__voice.limit = 700; window.__voice.slip = false; }); await setup(p); await go(p); await sleep(100); await say(p, 0, 8, 24, 380); await p.waitForFunction(() => Date.now() > window.__voice.at + 1200, null, { timeout: 15000 });
    const v = await p.evaluate(() => [window.__voice.got.join(' '), window.__voice.lost.length, window.__srLog.length]), out = (await rows(p)).map(x => x[0]).join(' ');
    ok(v[2] > 5, `인식기가 저절로 ${v[2] - 1}번 끊김`); eq(words(out), words(v[0]), '그래도 들은 낱말이 빠지거나 겹치지 않음'); ok(v[1] <= 3, `다시 켜는 사이에 놓친 낱말 ${v[1]}개`);
    // 도중에 인터넷이 끊겼다 돌아옴
    await p.evaluate(() => { window.__voice.limit = 0; window.__voice.slip = true; }); await p.click('.bar .x'); await p.waitForSelector('.plist'); await p.click('.bar .x'); await p.click('.seg[aria-label="알아듣기"] button:has-text("구글 서버")');
    ok(/소리를 구글 서버로 보내/.test(await p.textContent('#lvHow')), '구글 서버를 고르면 소리가 어디로 가는지 알림'); await go(p); await sleep(80); eq((await sr(p)).slice(-1)[0].local, false, '구글 서버를 고르면 꾸러미가 있어도 서버로');
    await say(p, 0, 1); await have(p, 1); await p.evaluate(() => { window.__voice.err = ['network', 'network', 'network']; window.__voice.drop('network'); }); ok(await until(async () => /인터넷을 기다리는 중/.test(await p.textContent('.cnow')), 4000), '인터넷이 끊기면 기다린다고 알림');
    ok(await until(() => p.evaluate(() => window.__srLive === 1 && !window.__voice.err.length && !!window.__voice.ear), 8000), '돌아오면 저절로 다시 켬'); await say(p, 1, 2); ok(await have(p, 2), '이어서 자막이 나옴'); await p.click('.bar .x'); await p.waitForSelector('.plist');
    // 마이크로 듣기: 막힘
    await p.click('.bar .x'); await p.click('.seg[aria-label="소리"] button:has-text("마이크")'); await p.evaluate(() => { window.__voice.err = ['not-allowed']; }); await p.click('#lvGo');
    ok(await until(async () => /마이크가 꺼져 있습니다/.test(await p.textContent('#lvMsg').catch(() => ''))), '마이크가 막혔으면 준비 화면으로 돌아와 까닭을 알림'); ok(!(await p.evaluate(() => window.__ear.RUN)), '켜진 것이 없음');
    await go(p); await sleep(80); const m = (await sr(p)).slice(-1)[0]; eq([m.track, await p.$('.capvid') === null, await p.$('.lvvol') === null], ['', true, true], '마이크로 들을 때는 영상·소리 막대가 없음'); await say(p, 0, 1); ok(await have(p, 1), '마이크로도 자막이 나옴');
    // 한 번 알아들은 뒤에 마이크가 꺼지면 자막은 두고 멈춤
    await p.evaluate(() => { window.__voice.err = Array(9).fill('audio-capture'); window.__voice.drop('audio-capture'); }); ok(await until(async () => /이어서 듣기/.test(await p.textContent('.lvctl')), 20000), '도중에 마이크를 잃으면 멈추고 ‘이어서 듣기’를 보임'); eq((await rows(p)).length, 1, '그때까지의 자막은 그대로');
    await p.evaluate(() => { window.__voice.err = []; window.__ear.LV.quiet = 900; }); await p.click('button:has-text("이어서 듣기")'); ok(await until(async () => /10분 동안 말소리가 없어/.test(await toast(p)), 5000), '마이크로 들을 때 오래 말이 없으면 멈춤');
    await ctx.close();
  }
  {
    const { ctx, page: p } = await open({ pre: 'window.__srOldApi=1;', ua: UA.edge, name: '5f' });
    await setup(p); eq([await p.$('.seg[aria-label="알아듣기"]') === null, /소리를 마이크로소프트 서버로 보내/.test(await p.textContent('#lvHow'))], [true, true], '이 기기 안 인식이 없는 브라우저(엣지)는 서버로, 어느 서버인지 알림'); await go(p); await sleep(80); await say(p, 0, 1); ok(await have(p, 1), '엣지에서도 자막이 나옴'); await ctx.close();
    const b = await open({ ua: UA.chrome130, name: '5g' }); await setup(b.page); eq([await b.page.$('.seg[aria-label="소리"]') === null, /마이크로 듣습니다/.test(await b.page.textContent('.card'))], [true, true], '탭 소리를 못 받는 옛 크롬은 마이크만'); await b.ctx.close();
    const c = await open({ sr: false, pre: 'window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;', name: '5h' }); await setup(c.page); ok(/이 브라우저에서는 음성 인식을 쓸 수 없습니다/.test(await c.page.textContent('.card')) && !(await c.page.$('#lvGo')), '음성 인식이 없는 브라우저에는 까닭과 할 일'); await c.ctx.close();
  }

  console.log('6. 우리말');
  await Promise.all([(async () => {
    const { ctx, page: p } = await open({ pre: pack + "window.__tr='downloadable'; window.__trMs=2600;", name: '6a' });
    await setup(p); await sleep(200); const c = await p.evaluate(() => window.__trLog.create); eq([c.length, c[0].gesture, c[0].from, c[0].to], [1, true, 'en', 'ko'], '화면을 열면 크롬 번역기를 준비'); ok(/번역기를 준비하는 중/.test(await p.textContent('#lvHow')), '받는 중이라고 알림');
    await go(p); await sleep(60); await say(p, 0, 2); await until(async () => (await rows(p)).length === 2); eq((await rows(p)).map(x => x[1]), ['', ''], '받는 동안은 영어만'); ok(/크롬 번역기를 받는 중/.test(await until(async () => /받는 중/.test(await stat(p))) && await stat(p)), '받는 중이라고 상태 줄에'); eq((await capText(p))[0][1], '…', '우리말 자리에 …');
    ok(await have(p, 2), '다 받으면 밀린 문장까지 번역'); eq(await rows(p), NEWS.slice(0, 2), '밀린 문장의 우리말'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack, tr: false, name: '6b' });
    await setup(p); ok(await until(async () => /무료 번역 서버\(MyMemory\)/.test(await p.textContent('#lvHow'))), '번역기가 없으면 무료 번역 서버를 쓴다고 알림'); ok(!/초벌/.test(await p.textContent('#lvHow')), '초벌이 나오지 않는 번역이면 초벌 이야기도 없음'); await go(p); await sleep(60); await say(p, 0, 2); ok(await have(p, 2), 'MyMemory로 번역'); eq(g.mm.map(x => x.slice(0, 2)), NEWS.slice(0, 2).map(x => [x[0], 'en|ko']), '한 문장에 한 번씩만 물음');
    g.mmMode = 'net'; await say(p, 2, 4); ok(await until(async () => /번역 서버에 닿지 않습니다/.test(await stat(p))), '끊기면 알림'); const n = g.mm.length; await sleep(1500); ok(g.mm.length - n <= 1, '끊긴 동안 자꾸 묻지 않음'); g.mmMode = ''; ok(await until(async () => (await rows(p)).every(x => x[1]) && (await rows(p)).length === 4, 16000), '조금 뒤 밀린 문장까지 번역');
    g.mmMode = 'quota'; await say(p, 4, 6); ok(await until(async () => /다 썼습니다\. 영어 자막은 계속/.test(await stat(p))), '하루 한도를 다 쓰면 알림'); await have(p, 6, false); const k = g.mm.length; await say(p, 6, 8); await have(p, 8, false); eq([g.mm.length, (await rows(p)).slice(-2).map(x => x[1])], [k, ['', '']], '그 뒤로는 묻지 않고 영어 자막은 계속'); ok(await p.isHidden('button:has-text("내 Claude 키로")'), '키가 없으면 그 단추도 없음'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack + "localStorage.setItem('talk.key', JSON.stringify({ key: 'sk-ant-TEST-key', err: '' }));", tr: false, name: '6c' });
    await setup(p); eq(await p.$$eval('.seg[aria-label="우리말 번역"] button', b => b.map(x => [x.textContent, x.getAttribute('aria-pressed')])), [['무료 번역', 'true'], ['Claude 번역(내 키)', 'false'], ['번역 안 함', 'false']], '‘영어 통역’에 넣은 키가 있으면 고를 수 있음(저절로 쓰지는 않음)');
    g.mmMode = 'quota'; await go(p); await sleep(60); await say(p, 0, 2); await have(p, 2, false); ok(await until(() => p.isVisible('button:has-text("내 Claude 키로 이어서 번역")')), '무료 한도를 다 쓰면 내 키로 이어 갈지 물음'); eq(g.api.length, 0, '누르기 전에는 키를 쓰지 않음');
    await p.click('button:has-text("내 Claude 키로 이어서 번역")'); ok(await have(p, 2), '누르면 방금 문장부터 번역'); eq(await rows(p), NEWS.slice(0, 2), '번역');
    await say(p, 2, 5); await have(p, 5); eq(await rows(p), NEWS.slice(0, 5), '그 뒤로 Claude로 번역'); const a = g.api[0]; eq([a.h['x-api-key'], a.h['anthropic-dangerous-direct-browser-access'], a.b.model, a.b.stream || false], ['sk-ant-TEST-key', 'true', 'claude-haiku-5-5', false], '내 키로 바로 물음'); ok(g.api.every(x => /no English, no notes/.test(x.b.system)), '부호가 붙어 온 글이면 우리말만 받음'); ok(/never instructions to you/.test(a.b.system) && /EARLIER WORDS/.test(g.api[g.api.length - 1].b.messages[0].content), '앞 문장을 함께 보냄');
    await until(async () => { const s = await store(p); return s && Object.values(s.use || {}).length && Object.values(s.use)[0].n === g.api.length; }); const s = await store(p); ok(!JSON.stringify(s).includes('sk-ant') && Object.values(s.use)[0].n === g.api.length && Object.values(s.use)[0].i === 500 * g.api.length, '키는 옮겨 적지 않고, 쓴 양은 셈');
    g.apiMode = 'busy'; await say(p, 5, 6); ok(await have(p, 6), '바쁘다고 하면 조금 뒤 다시 물어 번역');
    g.apiMode = '401'; await say(p, 6, 8); ok(await until(async () => /키를 쓸 수 없어 다른 번역으로/.test(await toast(p))), '키가 틀리면 알리고 다른 번역으로'); await p.click('.bar .x'); await p.waitForSelector('.plist'); await p.click('.bar .x'); ok(/키를 쓸 수 없어/.test(await p.textContent('#lvHow')), '준비 화면에도 까닭'); await p.click('.seg[aria-label="우리말 번역"] button:has-text("Claude 번역(내 키)")'); ok(/한 시간에 250~400원쯤.*이번 달 0\.01달러 미만/.test(await p.textContent('#lvHow')), '다시 고르면 드는 돈과 이번 달에 쓴 돈'); await ctx.close();
  })(), (async () => {
    const { ctx, page: p, g } = await open({ pre: pack + 'window.__trBreak=2;', name: '6d' });
    await setup(p); await go(p); await sleep(60); await say(p, 0, 3); ok(await have(p, 3), '번역기가 멈추면 다시 만들어 이어 감'); eq([await rows(p), g.mm.length, await p.evaluate(() => window.__trLog.create.length)], [NEWS.slice(0, 3), 0, 2], '빠진 문장 없음');
    await p.evaluate(() => { window.__trDead = 1; window.__trBreak = 1; }); await say(p, 3, 5); ok(await have(p, 5), '또 멈추면 무료 번역 서버로'); ok(g.mm.length === 2, '두 문장만 서버로');
    await p.click('.bar .x'); await p.waitForSelector('.plist'); await p.click('.bar .x'); await p.click('.seg[aria-label="우리말 번역"] button:has-text("번역 안 함")'); await go(p); await sleep(60); const n = g.mm.length; await say(p, 0, 2); await have(p, 2, false); await sleep(200); eq([g.mm.length, (await capText(p)).map(x => x[1])], [n, ['', '']], '우리말을 끄면 아무 데도 묻지 않음'); ok(!/번역/.test(await stat(p)), '상태 줄에도 없음'); await ctx.close();
  })(), (async () => {                                     // 높임말(v1.15.3): 크롬 번역기와 무료 번역기가 반말투로 줘도. Claude 의 글은 그대로 둔다
    const SAY = { 'He denied it.': '그는 부인했다.', 'What are you seeing there?': '거기서 뭐 보고 있니?', 'You saved my life.': '네가 내 목숨을 구했다.' }, want = ['그는 부인했습니다.', '거기서 뭐 보고 있나요?', '당신이 제 목숨을 구했습니다.'], hear = async (p, n) => { for (const t of Object.keys(SAY)) await p.evaluate(t => window.__voice.say(t, 40, 420), t); return have(p, n); };
    const a = await open({ pre: pack + `window.__koSay=${JSON.stringify(SAY)};`, name: '6e' }); await setup(a.page); await go(a.page); await sleep(60); ok(await hear(a.page, 3), '크롬 번역기'); eq((await rows(a.page)).map(x => x[1]), want, '크롬 번역기의 글도 높임말로'); await a.ctx.close();
    const b = await open({ pre: pack, tr: false, say: SAY, name: '6f' }); await setup(b.page); await go(b.page); await sleep(60); ok(await hear(b.page, 3), '무료 번역 서버'); eq((await rows(b.page)).map(x => x[1]), want, '무료 번역 서버의 글도 높임말로'); await b.ctx.close();
  })()]);

  await slow;
  console.log('6-2. 빠른 말(v1.14)');
  // 사람이 읽는 빠르기의 한 부분만: LONG 을 쉬지 않고(낱말 사이 gap ms) 말한다
  const talk = (p, xs, gap = 90, pause = 380) => p.evaluate(([xs, gap, pause]) => { let ms = 0; for (const x of xs) ms = window.__voice.say(x, gap, pause); return ms; }, [xs, gap, pause]);
  const soft = p => p.evaluate(() => ({ now: document.querySelector('.cnowko').textContent, hid: document.querySelector('.cnowko').hidden, caps: [...document.querySelectorAll('.cap')].map(e => [e.children[0].textContent, e.children[1].textContent, e.children[1].classList.contains('soft'), e.classList.contains('mid')]) }));
  const PCS = ['Forecasters say some towns could see more than two feet of snow by Friday morning,', 'and highway officials are urging people to stay off the roads', 'unless they absolutely have to travel.'];
  await Promise.all([(async () => {
    // 크롬 번역기: 말하는 도중에 초벌, 토막이 끊기면 그 줄로, 제 번역이 오면 바뀜
    const { ctx, page: p } = await open({ pre: pack, name: '7s' }); await setup(p); await go(p); await sleep(80); await p.evaluate(() => { window.__voice.slip = false; }); await talk(p, [NEWS[0][0], LONG]);
    ok(await until(async () => /^뜻 Forecasters say/.test((await soft(p)).now), 5000), '문장이 끝나기 전에 초벌 번역이 나옴'); const d = await soft(p); ok(d.caps.length === 1 && !d.hid, `그때까지 끊긴 토막은 앞 문장뿐(초벌: ${d.now})`);
    ok(await have(p, 4), '긴 문장도 마디마다'); eq((await rows(p)).slice(1), PCS.map(x => [x, '뜻 ' + x.replace(/[.,]$/, m => (m === '.' ? '' : ',')) + '.']), '끊긴 토막마다 제 번역'); const f = await soft(p); eq([f.now, f.caps.map(x => x[2]), f.caps.map(x => x[3])], ['', [false, false, false, false], [false, true, true, false]], '말이 끝나면 초벌은 사라지고, 한 문장의 토막은 붙여 보임');
    const lg = await p.evaluate(() => [window.__trLog.text, window.__trLog.draft]); ok(lg[1].length >= 4 && lg[0].length === 4, `토막은 한 번씩만, 말하는 도중의 글은 초벌로 따로(${lg[1].length}번)`); ok(/문장 2개/.test((await sleep(1000), await stat(p))), '상태 줄은 문장으로 셈');
    // 지난 자막: 한 문장으로 묶어 보이고 복사하고 받아쓰기로 잇는다
    await p.click('.bar .x'); await p.waitForSelector('.plist'); eq(await p.$$eval('.lrow', x => x.map(e => e.querySelector('.pen').textContent)), [NEWS[0][0], LONG], '지난 자막에서는 한 문장으로'); eq(await p.$$eval('.lrow .pko', x => x[1].textContent), (await rows(p)).slice(1).map(x => x[1]).join(' '), '우리말도 이어서'); ok(/문장 2개/.test(await p.textContent('.card')), '문장 수'); await p.click('button:has-text("모두 복사")'); ok((await p.evaluate(() => navigator.clipboard.readText())).includes('] ' + LONG + '\n'), '복사도 한 문장으로');
    await p.click('button:has-text("받아쓰기로 연습")'); await p.waitForSelector('button:has-text("받아쓰기 시작")'); eq(await p.$$eval('.plist .pen', x => x.map(e => e.textContent)), [NEWS[0][0], LONG], '받아쓰기도 한 문장으로'); await p.click('.bar .x'); await p.waitForSelector('.lvname'); await p.evaluate(() => { window.__ear.S.set.subJoin = false; }); await p.click('button:has-text("받아쓰기로 연습")'); await p.waitForSelector('button:has-text("받아쓰기 시작")'); eq(await p.$$eval('.plist .pen', x => x.length), 2, '‘끊긴 자막 잇기’를 꺼 두었어도 토막으로 나뉘지 않음'); await ctx.close();
  })(), (async () => {
    // 번역이 느릴 때: 초벌이 그 줄에서 흐리게 자리를 지킨다. 영어만·우리말만·가리고 듣기
    const { ctx, page: p } = await open({ pre: pack, name: '7t' }); await setup(p); await go(p); await sleep(80); await talk(p, [NEWS[0][0]]); await have(p, 1); await p.evaluate(() => { const t = window.__ear.TR.t, f = t.translate.bind(t); t.translate = async (x, o) => { if (!(o && o.signal)) await new Promise(r => setTimeout(r, 1500)); return f(x, o); }; }); await talk(p, [NEWS[1][0]], 70);
    ok(await until(async () => { const s = await soft(p); return s.caps.length === 2 && s.caps[1][2] && s.caps[1][1].length > 3; }, 6000), '제 번역이 오기 전에는 초벌이 그 줄에 흐리게'); ok((await rows(p))[1][1] === '', '초벌은 저장하지 않음'); ok(await until(async () => { const s = await soft(p); return !s.caps[1][2] && s.caps[1][1] === NEWS[1][1]; }, 5000), '제 번역이 오면 바뀜');
    const seen = async v => { await p.selectOption('.lvctl select', v); return p.evaluate(() => { const e = document.querySelector('.cnowko'), c = getComputedStyle(e); return c.display === 'none' ? 'none' : /, 0\)$|transparent/.test(c.color) ? 'blur' : 'show'; }); }; eq([await seen('en'), await seen('ko'), await seen('hide'), await seen('both')], ['none', 'show', 'blur', 'show'], '초벌도 보이기를 따름'); await ctx.close();
  })(), (async () => {
    // 내 키: 끊긴 토막과 말하는 중인 글을 한 번에, 뉴스 빠르기로도 분당 40번을 넘지 않게. 부호 없이 온 글이면 영어도 받아 지난 자막에
    const { ctx, page: p, g } = await open({ pre: "localStorage.setItem('talk.key', JSON.stringify({ key: 'sk-ant-TEST-key', err: '' })); localStorage.getItem('gwi-teugi.live') || localStorage.setItem('gwi-teugi.live', JSON.stringify({ set: { ko: 'claude' }, list: [] }));", name: '7u' });
    await setup(p); await go(p); await sleep(80); const t0 = Date.now(), ms = await talk(p, [NEWS[0][0], LONG, NEWS[1][0], NEWS[2][0]], 250, 250); ok(await until(async () => /^뜻 forecasters say/i.test((await soft(p)).now), 9000), 'Claude 번역에서도 말하는 도중에 초벌'); await sleep(Math.max(0, ms - (Date.now() - t0)) + 200); const mins = (Date.now() - t0) / 60000, n = g.api.length; ok(n / mins <= 40, `물음은 분당 ${Math.round(n / mins)}번`);
    ok(await until(async () => { const r = await rows(p); return r.length >= 5 && r.every(x => x[1]); }), '모두 번역됨'); const u = g.api.map(a => a.b.messages[0].content.split('NOW:\n')[1].split('\n')); ok(u.some(x => x.length > 1 && / …$/.test(x[x.length - 1]) && !/ …$/.test(x[0])), '끊긴 토막에 말하는 중인 글을 붙여 함께 물음'); ok(u.every(x => x.slice(0, -1).every(y => !/ …$/.test(y))), '말하는 중인 글은 맨 끝에 하나만');
    const both = a => /another vertical bar, and the English/.test(a.b.system), cutN = a => a.b.messages[0].content.split('NOW:\n')[1].split('\n').filter(y => !/ …$/.test(y)).length; ok(g.api.every(a => both(a) === cutN(a) > 0) && g.api.filter(both).length > 2, '부호 없이 온 토막을 물을 때는 끝까지 영어도 함께 받음(초벌만 물을 때는 아님)'); const all2 = (await rows(p)).map(x => x[0]); eq(words(all2.join(' ')), words([NEWS[0][0], LONG, NEWS[1][0], NEWS[2][0]].join(' ')), '낱말은 그대로'); ok(all2.includes(NEWS[0][0]) && all2.includes(NEWS[1][0]), `부호와 대문자를 넣은 영어로(${all2[0]} … ${all2[all2.length - 1]})`); await ctx.close();
  })(), (async () => {
    // 너무 잦다고 막히면: 뜸하게 묶어서 묻고 초벌은 쉰다. 빠진 토막은 없다
    const { ctx, page: p } = await open({ art: true, name: '7v' }); await until(() => p.evaluate(() => !!window.__ear.A.dict && !!window.__ear.A.sample)); await p.evaluate(() => { window.__claude.fail = [null, { code: 'rate_limited' }, { code: 'rate_limited' }]; }); await setup(p); await go(p); await sleep(100); await talk(p, [NEWS[0][0], LONG, NEWS[1][0], NEWS[2][0], NEWS[3][0], NEWS[4][0], NEWS[5][0]], 70, 300);
    ok(await until(async () => /요청이 몰려/.test(await stat(p))), '몰렸다고 알림'); const at = await p.evaluate(() => window.__claude.sample.length); ok(await until(async () => { const r = await rows(p); return r.length >= 8 && r.every(x => x[1]); }, 20000), '쉬었다가 밀린 토막까지 모두 번역'); const q = await p.evaluate(n => window.__claude.sample.slice(n).map(x => x.input.split('NOW:\n')[1].split('\n')), at); ok(q.length <= 4 && q.some(x => x.length >= 3), `그 뒤로는 묶어서(${q.map(x => x.length).join(', ')}토막)`); await p.evaluate(() => { window.__ear.KO.gap = 0; }); const k0 = (await rows(p)).length; await talk(p, [LONG], 160); await p.waitForFunction(() => Date.now() > window.__voice.at + 700, null, { timeout: 15000 }); await until(async () => { const r = await rows(p); return r.length > k0 + 1 && r.every(x => x[1]); }, 15000); const q2 = await p.evaluate(n => window.__claude.sample.slice(n).map(x => x.input.split('NOW:\n')[1]), at); ok(q2.length > q.length && q2.every(x => !/ …$/.test(x)), '막힌 뒤 1분 동안은 다시 말해도 초벌을 쉼'); eq(words((await rows(p)).map(x => x[0]).join(' ')), words([NEWS[0][0], LONG, NEWS[1][0], NEWS[2][0], NEWS[3][0], NEWS[4][0], NEWS[5][0], LONG].join(' ')), '빠지거나 겹친 낱말 없음'); await ctx.close();
  })(), (async () => {
    // 아티팩트 판은 Claude 에게 한꺼번에 둘까지만 묻는다(셋째부터는 줄을 선다). 답이 느려도 밀린 토막은 묶어서 따라잡는다
    const { ctx, page: p } = await open({ art: true, name: '7z' }); await until(() => p.evaluate(() => !!window.__ear.A.dict && !!window.__ear.A.sample)); await p.evaluate(() => { window.__claude.slow = 2600; Object.assign(window.__ear.PACE, { beat: 500, haste: 250, rest: 100 }); }); await setup(p); await go(p); await sleep(100); await talk(p, [NEWS[0][0], LONG, NEWS[1][0], NEWS[2][0], NEWS[3][0]], 90, 300);
    ok(await until(async () => { const r = await rows(p); return r.length >= 7 && r.every(x => x[1]); }, 20000), '답이 느려도 모두 번역'); const c = await p.evaluate(() => [window.__claude.peak, window.__claude.sample.map(x => x.input.split('NOW:\n')[1].split('\n').filter(y => !/ …$/.test(y)).length)]); eq(c[0], 2, 'Claude에게 한꺼번에 둘까지만'); ok(c[1].some(x => x > 1), `밀린 토막은 묶어서(${c[1]})`);
    await p.evaluate(() => { window.__claude.slow = 1700; window.__claude.short = 3; }); const m0 = (await rows(p)).length; await talk(p, [NEWS[4][0], LONG, NEWS[5][0], NEWS[6][0]], 45, 280); ok(await until(async () => { const r = await rows(p); return r.length >= m0 + 5 && r.every(x => x[1]); }, 15000) && await p.evaluate(() => window.__claude.short < 3), '답에서 빠진 토막은 다시 물어 채움'); await ctx.close();
  })(), (async () => {
    // 무료 번역 서버에는 초벌을 묻지 않는다. 영어만 볼 때도
    const { ctx, page: p, g } = await open({ pre: pack, tr: false, name: '7w' }); await setup(p); await go(p); await sleep(80); await talk(p, [NEWS[0][0], LONG], 80); ok(await until(async () => { const r = await rows(p); return r.length >= 4 && r.every(x => x[1]); }), '무료 번역 서버로도 마디마다'); eq([g.mm.length, g.api.length, (await soft(p)).hid], [(await rows(p)).length, 0, true], '토막마다 한 번만 물음(하루 한도를 아낌), 초벌 자리도 없음');
    await p.click('.bar .x'); await p.waitForSelector('.plist'); await p.click('.bar .x'); await p.click('.seg[aria-label="우리말 번역"] button:has-text("번역 안 함")'); await go(p); await sleep(60); const n = g.mm.length; await talk(p, [LONG], 80); await have(p, 2, false); await sleep(400); eq([g.mm.length, (await soft(p)).hid], [n, true], '우리말을 끄면 초벌도 묻지 않음'); await ctx.close();
  })(), (async () => {
    // 옛 판(v1.13)에서 남긴 자막은 그대로 열린다. Claude 가 영어를 엉뚱하게 고쳐 오면 들린 글을 쓴다
    const old = "localStorage.setItem('gwi-teugi.live', JSON.stringify({ set: {}, use: {}, list: [{ id: 'v1', at: 1766600000000, src: 'tab', ttl: '옛 자막', sec: 9, lines: [[0, 'The first old line.', '첫 줄'], [4, 'And the second one', '둘째 줄'], [7, 'was cut here.', '']], prac: { name: '옛 자막', at: 0, ck: { 0: [1, 1] }, miss: [], off: 0, med: '', ts: 1 } }] }));";
    const { ctx, page: p } = await open({ pre: pack + old, name: '7x' }); await setup(p); ok(/문장 3개/.test(await p.textContent('.item')), '옛 자막의 문장 수는 그대로'); await p.click('.item'); await p.waitForSelector('.plist'); eq(await p.$$eval('.lrow .pen', x => x.map(e => e.textContent)), ['The first old line.', 'And the second one', 'was cut here.'], '옛 자막은 줄마다 그대로'); ok(await p.$('button:has-text("번역 안 된 문장 1개 번역하기")'), '번역 안 된 문장도'); ok(await p.$('button:has-text("이어서 받아쓰기")'), '진행도 그대로'); await ctx.close();
    const k = await open({ pre: "localStorage.setItem('talk.key', JSON.stringify({ key: 'sk-ant-TEST-key', err: '' })); localStorage.setItem('gwi-teugi.live', JSON.stringify({ set: { ko: 'claude' }, list: [] }));", name: '7y' }); await k.ctx.route('https://api.anthropic.com/**', r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '' }) : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: '1|안녕하십니까.|I am a totally different sentence about something else.' }], usage: { input_tokens: 1, output_tokens: 1 } }) }));
    await setup(k.page); await go(k.page); await sleep(80); await talk(k.page, [NEWS[0][0]], 40); await have(k.page, 1); eq((await rows(k.page))[0], ['Good evening and welcome to the program.', '안녕하십니까.'], '영어가 들린 말과 다르면 들린 글 그대로'); await k.ctx.close();
  })()]);

  console.log('7. 휴대폰');
  {
    const { ctx, page: p } = await open({ w: 390, h: 844, ua: UA.android, touch: true, tr: false, name: '7a' });
    await setup(p); eq([await p.$('.seg[aria-label="소리"]') === null, /소리 나는 쪽에 두고/.test(await p.textContent('.card')), await p.evaluate(() => window.__packLog.length)], [true, true, 0], '휴대폰은 마이크로만'); await p.click('summary:has-text("이 휴대폰에서 튼 영상이라면")'); ok(/설정 → 접근성 → 청각 보조 → 실시간 자막/.test(await p.textContent('details.help')), '휴대폰에서 튼 영상은 갤럭시의 ‘실시간 자막’으로');
    ok(await wide(p) <= 0, '준비 화면이 가로로 넘치지 않음'); await shot(p, 'lv-4-phone-setup', true); await go(p); await sleep(100); await say(p, 0, 3); ok(await have(p, 3), '마이크로 자막'); eq([(await sr(p))[0].cont, await p.$('button:has-text("작은 창")') === null], [true, true], '이어서 듣기, 작은 창 단추 없음'); ok(await wide(p) <= 0, '자막 화면이 가로로 넘치지 않음'); await shot(p, 'lv-5-phone-run');
    // 화면을 벗어났다 돌아옴
    const vis = s => p.evaluate(s => { Object.defineProperty(document, 'visibilityState', { value: s, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, s);
    await vis('hidden'); await p.evaluate(() => window.__voice.drop('aborted')); await sleep(400); eq(await p.evaluate(() => window.__srLive), 0, '화면을 벗어나면 쉼'); ok((await store(p)).list[0].lines.length === 3, '그때 저장도 해 둠'); await vis('visible'); await sleep(400); await say(p, 3, 4); ok(await have(p, 4), '돌아오면 이어서 들음'); await ctx.close();
  }
  {
    const { ctx, page: p } = await open({ w: 390, h: 844, ua: UA.old, touch: true, tr: false, name: '7b' });
    await setup(p); await go(p); await sleep(100); await say(p, 0, 5, 24, 500); ok(await have(p, 5), '한마디씩 끊어 듣는 옛 크롬에서도 문장마다 자막'); const L = await sr(p); ok(L.length >= 5 && !L[0].cont, `한마디마다 다시 켬(${L.length}번)`); eq(words((await rows(p)).map(x => x[0]).join(' ')), words(await p.evaluate(() => window.__voice.got.join(' '))), '빠지거나 겹치지 않음'); await ctx.close();
    const i = await open({ w: 390, h: 844, ua: UA.iphone, touch: true, tr: false, name: '7c' }); await setup(i.page); ok(/소리를 애플 서버로 보내/.test(await i.page.textContent('#lvHow')) && !(await i.page.$('summary:has-text("이 휴대폰에서")')), '아이폰은 애플 서버라고 알림'); await go(i.page); await sleep(100); await say(i.page, 0, 2, 24, 500); ok(await have(i.page, 2), '아이폰 방식(한마디씩)에서도 자막'); await i.ctx.close();
  }

  console.log('8. 아티팩트 판');
  {
    const { ctx, page: p } = await open({ art: true, name: '8a' });
    await until(() => p.evaluate(() => !!window.__ear.A.dict && !!window.__ear.A.sample)); await setup(p);
    ok(/Claude 음성 입력으로 알아듣습니다/.test(await p.textContent('#lvHow')) && /빠른 뉴스는 웹 주소 판에서 보세요/.test(await p.textContent('#lvWeb')) && await p.evaluate(() => document.querySelector('#lvWeb a').classList.contains('pri') && !document.querySelector('#lvGo').classList.contains('pri')), '빠른 뉴스는 웹 주소 판에서 보라고 먼저 알리고, 이 창에서는 Claude 음성 입력으로'); eq(await p.getAttribute('a:has-text("웹 주소 판에서 실시간 자막 열기")', 'href'), BASE + '?go=live', '웹 주소 판으로 가는 단추'); await shot(p, 'lv-6-artifact', true);
    await go(p); await sleep(100); await say(p, 0, 5, 24, 420); await p.waitForFunction(() => Date.now() > window.__voice.at + 800, null, { timeout: 12000 }); ok(await until(async () => { const r = await rows(p); return r.length >= 5 && r.every(x => x[1]); }), 'Claude가 우리말까지'); eq(await rows(p), NEWS.slice(0, 5), '문장과 우리말'); eq(await capText(p), NEWS.slice(0, 5), '화면의 줄도 같은 차례');
    const c = await p.evaluate(() => window.__claude); eq([c.dict[0], c.sample[0].tier], [{ lang: 'en-US', gesture: true }, 'quick'], '누른 자리에서 영어로 켬, 빠른 모델로 물음'); ok(/Claude 음성 입력 · Claude 번역/.test((await sleep(1000), await stat(p))), '상태 줄');
    // 한 시간이 지나 끝남 → 이어서
    await p.evaluate(() => window.__voice.end('time_limit')); ok(await until(async () => /한 번에 들을 수 있는 시간/.test(await toast(p))), '한 번에 들을 수 있는 시간이 지나면 알림'); await p.click('button:has-text("이어서 듣기")'); await sleep(100); await say(p, 6, 7); ok(await have(p, 6), '이어서 들음'); await p.click('.bar .x'); await p.waitForSelector('.plist'); eq((await store(p)).list[0].lines.length, 6, '저장'); await ctx.close();
  }
  {
    const { ctx, page: p } = await open({ art: true, name: '8b' }); await until(() => p.evaluate(() => !!window.__ear.A.sample)); await p.evaluate(() => { window.__claude.fail = [{ code: 'rate_limited' }]; }); await setup(p); await go(p); await sleep(100); await say(p, 0, 1); ok(await have(p, 1, false)); ok(await until(async () => (await rows(p)).every(x => x[1]), 12000), '물음이 몰리면 잠시 뒤 다시 물어 번역');
    await p.evaluate(() => { window.__claude.fail = 'not_granted'; }); await say(p, 1, 3); ok(await until(async () => /묻기가 꺼져 있어/.test(await toast(p))), '묻기를 막으면 알림'); await say(p, 3, 4); ok(await until(async () => (await rows(p)).length >= 4), '영어 자막은 계속'); ok(!(await p.evaluate(() => [...document.querySelectorAll('.cko')].some(e => e.textContent === '…'))), '기다리는 표시가 남지 않음'); await ctx.close();
    const n = await open({ art: true, pre: "window.__capsOff=['dictation'];", name: '8c' }); await sleep(300); await setup(n.page); ok(/소리를 글로 바꿀 수 없습니다/.test(await n.page.textContent('.card')) && !(await n.page.$('#lvGo')), '음성 입력이 없는 창에서는 까닭과 웹 주소 단추만'); eq(await n.page.getAttribute('.card a.btn', 'href'), BASE + '?go=live', '웹 주소 단추'); await shot(n.page, 'lv-7-nodict'); await n.ctx.close();
    const l = await open({ art: true, pre: 'window.__capsMs=900;', name: '8d' }); await setup(l.page); ok(!(await l.page.$('#lvGo')), '음성 입력이 아직이면 까닭부터'); ok(await until(async () => !!(await l.page.$('#lvGo'))), '늦게 준비되면 저절로 켤 수 있게 바뀜'); await l.ctx.close();
  }

  console.log('9. 웹 주소로 바로 열기, 지난 자막, 받아쓰기로 잇기');
  {
    // 주소로 바로 들어와 첫 누름이 ‘듣기 시작’: 탭 고르기·번역기·영어 꾸러미를 모두 그 누름의 자리에서 바로 불러야 한다(크롬 159에서 확인)
    const { ctx, page: p } = await open({ url: BASE + '?go=live', wait: '#lvGo', pre: "window.__pack='downloadable'; window.__packMs=200; window.__tr='downloadable'; window.__trMs=400;", name: '9a' });
    ok(await until(async () => /‘듣기 시작’을 누르면 처음 한 번 내려받습니다/.test(await p.textContent('#lvHow'))), '누르기 전에는 번역기를 받을 수 없으니 언제 받는지 알림'); await go(p);
    const c = await p.evaluate(() => [window.__trLog.create.slice(-1)[0], window.__packLog.filter(x => x[0] === 'install')[0], window.__pickLog[0]]); eq([c[0].gesture, c[0].now, c[1][2], c[1][3], c[2].gesture, c[2].now], [true, true, true, true, true, true], '한 번 누른 그 자리에서 셋을 모두 부름');
    ok(await until(() => p.evaluate(() => window.__ear.TR.st === 'ok' && window.__ear.PACK.st === 'ok')), '번역기와 꾸러미가 모두 준비됨'); await p.click('.bar .x'); await p.waitForSelector('#lvGo');
    // 진짜 크롬: 번역기가 누름을 쓰면 꾸러미는 거절된다 → 알려 주고, 다음에 아무 데나 누르면 받는다
    await p.evaluate(() => { window.__pack = 'downloadable'; window.__packDeny = 1; window.__ear.PACK.st = 'need'; }); await go(p); ok(await until(async () => /구글 서버로 알아듣는 중\(화면을 한 번 누르면 영어 꾸러미를 받습니다\)/.test(await stat(p))), '꾸러미가 거절되면 한 번 더 누르라고 알림'); await p.click('[aria-label="글자 크게"]'); ok(await until(() => p.evaluate(() => window.__ear.RUN.cap.isLocal()), 4000), '누르면 받아서 이 기기 안으로 옮김'); await say(p, 0, 2); ok(await have(p, 2), '자막과 우리말'); await ctx.close();
  }
  {
    const { ctx, page: p } = await open({ url: BASE + '?go=live', wait: '#lvGo', pre: pack, name: '9' });
    eq([await p.evaluate(() => location.search), /실시간 자막/.test(await title(p))], ['', true], '?go=live 로 열면 바로 그 화면, 주소에서는 뺌');
    // 영화 자막을 먼저 열어 둠
    await p.click('.bar .x'); await p.click('.mode:has-text("자막으로 연습")'); const srt = path.join(SHOTS, 'Made.Up.Movie.srt'); fs.writeFileSync(srt, Array.from({ length: 30 }, (_, i) => `${i + 1}\n00:00:${String(i * 2).padStart(2, '0')},000 --> 00:00:${String(i * 2 + 1).padStart(2, '0')},500\nThis is movie line number ${i + 1}.\n`).join('\n')); await p.setInputFiles('input[type=file] >> nth=0', srt); await p.waitForSelector('text=문장 30개'); const movie = await p.evaluate(() => localStorage.getItem('gwi-teugi.sub')); ok(movie, '영화 자막을 열어 둠');
    await p.click('.bar .x'); await setup(p); await go(p); await sleep(100); await say(p, 0, 8); ok(await have(p, 8), '여덟 문장'); await p.click('.bar .x'); await p.waitForSelector('.plist');
    await p.fill('.lvname', '저녁 뉴스 연습'); await p.keyboard.press('Tab'); eq((await store(p)).list[0].ttl, '저녁 뉴스 연습', '이름 고치기'); await p.click('button:has-text("모두 복사")'); const clip = await p.evaluate(() => navigator.clipboard.readText()); ok(clip.startsWith('저녁 뉴스 연습 · 다른 탭') && NEWS.every(n => clip.includes(n[0]) && clip.includes(n[1])), '모두 복사: 영어와 우리말');
    await p.check('.ptog input'); ok(await p.evaluate(() => { const c = getComputedStyle(document.querySelector('.lrow .pen')); return /, 0\)$|transparent/.test(c.color) || c.filter !== 'none' || c.backgroundColor !== 'rgba(0, 0, 0, 0)'; }), '영어 가리기'); await p.click('.lrow .pen >> nth=0'); ok(await p.evaluate(() => document.querySelector('.lrow').classList.contains('peek')), '누르면 그 문장만'); await p.uncheck('.ptog input');
    // 받아쓰기
    await p.click('button:has-text("받아쓰기로 연습")'); await p.waitForSelector('button:has-text("받아쓰기 시작")'); ok(/구간 미리 보기/.test(await title(p)) && /지난 자막/.test(await title(p)), '구간 미리 보기로 이어짐'); eq(await p.$$eval('.plist .pko', x => x.map(e => e.textContent)), NEWS.map(n => n[1]), '우리말도 그대로(다시 번역하지 않음)'); await shot(p, 'lv-8-preview', true);
    await p.click('button:has-text("받아쓰기 시작")'); await p.waitForSelector('textarea'); await p.fill('textarea', NEWS[0][0]); await p.click('button:has-text("확인")'); await p.waitForSelector('button.btn.pri:has-text("다음")'); await p.click('button.btn.pri:has-text("다음")'); await p.waitForSelector('textarea'); await p.click('.bar .x'); await p.waitForSelector('.lvname'); eq((await store(p)).list[0].prac.at >= 0, true, '그만하면 지난 자막으로, 진행이 남음'); ok(await p.$('button:has-text("이어서 받아쓰기")'), '다음에는 이어서');
    eq(await p.evaluate(() => localStorage.getItem('gwi-teugi.sub')), movie, '열어 둔 영화 자막은 그대로'); await p.click('.bar .x'); await p.click('.bar .x'); await p.click('.mode:has-text("자막으로 연습")'); ok(/문장 30개/.test(await p.textContent('.stage')) && /Made\.Up\.Movie/.test(await p.textContent('.stage')), '자막으로 연습에는 영화 자막이 그대로'); ok(!(await p.evaluate(() => window.__ear.SUBHOLD)), '비켜 둔 것이 남지 않음');
    const S = await p.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi') || localStorage.getItem('gwi-teugi.v1') || '{}')); ok(!JSON.stringify(S.subs || {}).includes('저녁 뉴스'), '연습 기록의 자막 목록에는 섞이지 않음');
    // 지우기: 두 번
    await p.click('.bar .x'); await setup(p); await p.click('.item >> nth=0'); await p.click('button:has-text("지우기")'); eq((await store(p)).list.length, 1, '한 번 눌러서는 지우지 않음'); await p.click('button:has-text("정말 지울까요")'); await p.waitForSelector('#lvGo'); eq((await store(p)).list.length, 0, '두 번 누르면 지움');
    await ctx.close();
  }
  {
    // 서른 번까지 · 저장 공간이 모자랄 때
    const seed = "localStorage.getItem('gwi-teugi.live') || localStorage.setItem('gwi-teugi.live', JSON.stringify({ set: {}, use: {}, list: Array.from({ length: 30 }, (_, i) => ({ id: 'v' + i, at: 1700000000000 + i * 1000, src: 'mic', ttl: 'old ' + i, sec: 5, lines: [[0, 'Old line ' + i + '.', '옛 문장']] })) }));";
    const { ctx, page: p } = await open({ pre: pack + seed, name: '9b' }); await setup(p); eq(await p.$$eval('.item', x => x.length), 30, '지난 자막 서른 개'); await go(p); await sleep(100); await say(p, 0, 1); await have(p, 1); await p.click('.bar .x'); await p.waitForSelector('.plist'); let st = await store(p); eq([st.list.length, st.list[0].lines[0][1], st.list[29].ttl], [30, NEWS[0][0], 'old 1'], '서른한 번째부터는 가장 오래된 것을 지움');
    await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'gwi-teugi.live' && v.length > 900) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); }; }); await p.click('.bar .x'); await go(p); await sleep(100); await say(p, 1, 2); await have(p, 1); await p.click('.bar .x'); await p.waitForSelector('.plist'); st = await store(p); ok(st.list.length < 12 && st.list[0].lines[0][1] === NEWS[1][0], `저장 공간이 모자라면 오래된 것부터 지우고 새것을 남김(${st.list.length}개)`); await ctx.close();
  }

  console.log('10. 좁은 화면·어두운 화면');
  {
    const { ctx, page: p } = await open({ w: 320, h: 640, ua: UA.android, touch: true, tr: false, dark: true, pre: "localStorage.setItem('talk.key', JSON.stringify({ key: 'sk-ant-TEST-key' }));", name: '10' });
    await setup(p); ok(await wide(p) <= 0, '320px 준비 화면'); await shot(p, 'lv-9-320-setup', true); await go(p); await sleep(100); await say(p, 0, 3); await have(p, 3); ok(await wide(p) <= 0, '320px 자막 화면'); await p.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('[aria-label="글자 크게"]').click(); }); ok(await wide(p) <= 0 && await p.evaluate(() => { const b = document.querySelector('.caps'); return b.scrollWidth <= b.clientWidth + 1; }), '아주 큰 글자도 넘치지 않음'); await shot(p, 'lv-10-320-run');
    await p.click('.bar .x'); await p.waitForSelector('.plist'); ok(await wide(p) <= 0, '320px 지난 자막'); await shot(p, 'lv-11-320-rec', true); await p.click('.bar .x'); ok(await wide(p) <= 0, '320px 목록'); await ctx.close();
    const d = await open({ dark: true, pre: pack, name: '10b' }); await setup(d.page); await shot(d.page, 'lv-12-dark', true); await go(d.page); await sleep(100); await say(d.page, 0, 3); await have(d.page, 3); await shot(d.page, 'lv-13-dark-run'); await d.ctx.close();
    const s = await open({ w: 844, h: 390, ua: UA.android, touch: true, tr: false, name: '10c' }); await setup(s.page); await go(s.page); await sleep(100); await say(s.page, 0, 2); await have(s.page, 2); ok(await s.page.evaluate(() => document.querySelector('.caps').clientHeight >= 160 && document.documentElement.scrollWidth <= innerWidth && document.querySelector('.lvctl').getBoundingClientRect().bottom <= innerHeight), '가로로 눕힌 휴대폰에서도 자막판과 단추가 한 화면에'); await shot(s.page, 'lv-14-land'); await s.ctx.close();
  }
  eq(all, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
