// 빠른 말을 얼마나 따라가는지 재기: node test/bench.js [web|art|all] [분당 단어 수] [견줄 다른 판의 폴더(web.html·art.html)]
//  · 지어낸 뉴스 원고를 정해진 빠르기로 말하는 사람, 조금 늦게 듣고 끝말을 가끔 고치는 인식기, 실제와 비슷하게 걸리는 Claude 를 흉내 낸다
//  · 낱말이 입에서 나온 때부터 그 말의 우리말이 화면에 나온 때까지를 잰다(초). 첫 우리말은 말하는 중에 흐리게 나오는 초벌까지, 제 번역은 토막이 끊긴 뒤의 것. 시험이 아니라 손볼 때 견주는 도구다
// 걸리는 시간의 어림: 웹 판은 빠른 모델 첫 글자 0.6~0.9초, 아티팩트 판은 0.9~1.6초(한꺼번에 둘까지, 나머지는 줄을 섬). 나은 모델은 웹 2~4초, 아티팩트 5~9초
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SPEECH_MOCK, API_MOCK, CLAUDE_MOCK } = require('./mocks');
const ROOT = path.join(__dirname, '..'), VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).appVersion;
const [, , what = 'all', wpm = '190', other] = process.argv;
const NEWS = `Good evening and thanks for joining us. A powerful winter storm is moving across the northern plains tonight, bringing heavy snow and wind gusts of up to 60 miles an hour. Forecasters say some towns could see more than two feet of snow by Friday morning, and highway officials are urging people to stay off the roads unless they absolutely have to travel. More than 1,100 flights have already been canceled, and airlines are warning that the delays could spread to airports on the east coast by tomorrow afternoon. In other news, the central bank left interest rates unchanged on Wednesday, but its chair said that policymakers are watching the job market closely and could act as early as March if hiring continues to slow. Stocks closed slightly higher after the announcement, with technology companies leading the gains. Meanwhile, a jury in Ohio has ordered a chemical company to pay $75 million to a group of farmers who said the firm's products had poisoned their wells for nearly a decade. The company says it will appeal the verdict, calling the damages excessive and not supported by the evidence. And finally, a story that has people talking. A ten year old dog from Vermont found her way home after walking almost 90 miles through the mountains. Her owners say she was thin and tired when she got back but otherwise in good health, and they are planning a big party for her this weekend. We will be right back after this.`;
// GAPS=1 이면 앵커가 묻고 2초쯤 쉬는 곳을 넣는다(듣는 중에 답 보기를 만드는 판이라면 그때 끼어든다)
const TEXT = process.env.GAPS ? NEWS.replace('More than 1,100', 'So what should travelers do? | More than 1,100').replace('Stocks closed', 'What does that mean for you? | Stocks closed').replace('And finally,', 'What happens next? | And finally,') : NEWS;
// 말하는 사람: 낱말마다 길이에 맞춰, 쉼표에서 0.12초·문장 끝에서 0.35초 쉰다(뉴스는 거의 쉬지 않는다)
const SPEAK = `(() => { const N = window.__news = { text: ${JSON.stringify(TEXT)}, wpm: +'${wpm}', at: [], t0: 0, words: [], heard: [], out: [], ears: [] };
  N.words = N.text.replace(/ \\| /g, '| ').split(' '); N.gap = N.words.map(w => /\\|$/.test(w)); N.words = N.words.map(w => w.replace('|', ''));
  N.start = () => { const base = 60000 / N.wpm, L = N.words.map(w => 0.6 + 0.1 * Math.min(9, w.length)), avg = L.reduce((a, b) => a + b, 0) / L.length; let t = N.t0 = Date.now(); N.words.forEach((w, i) => { t += base * 0.92 * L[i] / avg; N.at[i] = t; setTimeout(() => N.ears.forEach(f => f(w, i)), t - Date.now()); t += N.gap[i] ? 2100 : /[.?!]$/.test(w) ? 350 : /,$/.test(w) ? 120 : 0; }); N.end = t; };
  const flat = s => String(s).toLowerCase().replace(/[^a-z0-9$ ]/g, ' ').split(/\\s+/).filter(Boolean);
  const all = N.words.map((w, i) => flat(w).map(x => [x, i])).flat();   // 1,100 처럼 갈라지는 낱말도 맞춘다
  N.done = {}; N.soon = {}; N.seen = 0; N.seen2 = 0;
  const said = t => { const m = /^뜻 (.*?) 이에요[.?]$/.exec(t); return m ? flat(m[1]).length : 0; };
  setInterval(() => { if (!N.t0) return; let k = 0, k2 = 0, whole = true; for (const e of document.querySelectorAll('#lines .ln')) { const ko = e.querySelector('.ko'), n = flat(e.querySelector('.en').textContent).length, ok = said(ko.textContent); if (whole && ok && !ko.classList.contains('soft')) k += n; else whole = false; if (!ok) { k2 += 0; break; } k2 += Math.min(n, ok); if (ok < n) break; }
    const L = document.querySelector('#bLiveKo'); if (L && k2 >= [...document.querySelectorAll('#lines .en')].reduce((a, e) => a + flat(e.textContent).length, 0)) k2 += said(L.textContent);
    const now = Date.now(), mark = (o, from, to) => { for (let i = from; i < Math.min(to, all.length); i++) { const w = all[i][1]; if (!(w in o)) o[w] = now; } return Math.max(from, Math.min(to, all.length)); };
    N.seen = mark(N.done, N.seen, k); N.seen2 = mark(N.soon, N.seen2, Math.max(k, k2));
    N.out.push([now - N.t0, document.querySelectorAll('#lines .ln').length, k]); }, 50);
})();`;
// 크롬 비슷한 인식기: 0.6초 늦게, 0.25초마다 글을 늘려 주고(끝말은 가끔 틀림), 0.8초 쉬면 굳힌다. 문장 부호·대문자 없음. 1분마다 스스로 끝난다
const EAR_WEB = `(() => { const N = window.__news; window.__srLog = [];
  class SR { constructor() { this.continuous = false; this.interimResults = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start() { window.__srLog.push(Date.now()); this.on = true; this.fin = []; this.utt = []; this.last = 0; this.f = (w, i) => setTimeout(() => { if (!this.on) return; this.utt.push(w.replace(/[.,?!]$/, '').toLowerCase()); this.last = Date.now(); this.new = true; }, 600); N.ears.push(this.f); setTimeout(() => this.on && this.onstart && this.onstart({}), 20);
      this.iv = setInterval(() => { if (this.new) { this.new = false; const u = this.utt.slice(); if (Math.random() < .25 && u.length > 2) u[u.length - 1] = 'uh'; this.emit(u); } else if (this.utt.length && Date.now() - this.last > 800) { this.fin.push(this.utt.join(' ')); this.utt = []; this.emit(null); } }, 250); this.end60 = setTimeout(() => this.finish(), 60000); }
    emit(u) { const mk = (t, f) => Object.assign([{ transcript: t, confidence: .9 }], { isFinal: f }), r = this.fin.map(t => mk(t, true)); if (u) r.push(mk(u.join(' '), false)); this.onresult && this.onresult({ resultIndex: 0, results: r }); }
    finish() { if (!this.on) return; this.on = false; clearInterval(this.iv); clearTimeout(this.end60); N.ears = N.ears.filter(f => f !== this.f); this.onend && this.onend(); }
    stop() { if (this.utt && this.utt.length) { this.fin.push(this.utt.join(' ')); this.utt = []; this.emit(null); } setTimeout(() => this.finish(), 30); } abort() { this.finish(); } }
  window.SpeechRecognition = window.webkitSpeechRecognition = SR; })();`;
// Claude 음성 입력 비슷한 인식기: 0.7초 늦게, 0.4초마다 지금 구절을 주고, 열두 낱말·문장 끝·0.5초 쉬면 굳힌다(문장 부호 있음)
const EAR_CL = `(() => { const N = window.__news, use = window.claude.use, H = { p: [], f: [], s: [] }, em = (h, e) => h.forEach(f => f(e)); let on = false, seg = [], last = 0, any = false, fresh = false, iv = 0, st = 'idle';
  const settle = () => { if (!seg.length) return; const t = seg.join(' '); seg = []; em(H.p, { text: '' }); em(H.f, { text: (any ? ' ' : '') + t }); any = true; };
  const set = (s, r) => { st = s; em(H.s, r ? { state: s, reason: r } : { state: s }); };
  N.ears.push(w => setTimeout(() => { if (!on) return; seg.push(w); last = Date.now(); fresh = true; if (seg.length >= 12 || /[.?!]$/.test(w)) setTimeout(settle, 250); }, 700));
  const d = { start() { set('starting'); return new Promise(r => setTimeout(() => { on = true; set('listening'); r(); iv = setInterval(() => { if (fresh && seg.length) { fresh = false; em(H.p, { text: seg.join(' ') }); } else if (seg.length && Date.now() - last > 500) settle(); }, 400); }, 100)); }, stop() { settle(); on = false; clearInterval(iv); set('finishing'); return new Promise(r => setTimeout(() => { set('idle', 'stopped'); r(); }, 60)); }, active: () => on, onPartial(f) { H.p.push(f); return () => { H.p = H.p.filter(x => x !== f); }; }, onFinal(f) { H.f.push(f); return () => { H.f = H.f.filter(x => x !== f); }; }, onState(f) { H.s.push(f); return () => { H.s = H.s.filter(x => x !== f); }; } };
  // 묻기: 한꺼번에 둘, 넷까지 줄을 서고, 더 몰리면 거절
  let run = 0; const q = [], R = (a, b) => a + Math.random() * (b - a), free = () => { while (run < 2 && q.length) { run++; q.shift()(); } }; window.__calls = [];
  const slow = real => (input, opts = {}) => new Promise((res, rej) => { const call = { tier: opts.modelTier, at: Date.now(), go: 0, first: 0, end: 0 }; window.__calls.push(call); if (q.length >= 4) { call.no = true; setTimeout(() => rej({ code: 'rate_limited', message: 'flood' }), 20); return; }
    let dead = false; const bye = () => { if (!dead) { dead = true; if (call.go) { run--; free(); } call.end = Date.now(); rej({ code: 'cancelled', message: '' }); } }; if (opts.signal) { if (opts.signal.aborted) { rej({ code: 'cancelled' }); return; } opts.signal.addEventListener('abort', bye); }
    q.push(() => { if (dead) { run--; return; } call.go = Date.now(); const def = opts.modelTier === 'default', text = window.__brain(String(input), def), cps = def ? 160 : 380, t0 = def ? R(5000, 9000) : R(900, 1600); let i = 0; setTimeout(() => { call.first = Date.now(); const iv = setInterval(() => { if (dead) { clearInterval(iv); return; } i += cps * 0.3; const t = text.slice(0, i); opts.onText && opts.onText({ text: t, delta: '' }); if (i >= text.length) { clearInterval(iv); dead = true; run--; call.end = Date.now(); res({ text, truncated: false, modelTierApplied: opts.modelTier }); free(); } }, 300); }, t0); }); free(); });
  window.claude = Object.freeze({ hot: window.claude.hot, use: n => (n === 'dictation' ? Promise.resolve(d) : n === 'sample' ? Promise.resolve(slow()) : use(n)) }); })();`;
const SLOW_API = `(() => { const api = window.__api, R = (a, b) => a + Math.random() * (b - a); window.__calls = []; const f = window.fetch; window.fetch = (u, o) => { if (String(u).indexOf('api.anthropic.com') > 0) { const s = JSON.parse(o.body).model.includes('sonnet'); api.first = R(600, 900); api.slow = R(1400, 3100); api.size = 60; api.gap = s ? 280 : 130; window.__calls.push({ tier: s ? 'default' : 'quick', at: Date.now() }); } return f(u, o); }; })();`;
const med = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : NaN; }, sec = x => (x / 1000).toFixed(1);
async function run(browser, kind, file, name, set = {}) {
  const ctx = await browser.newContext({ viewport: kind === 'web' ? { width: 390, height: 844 } : { width: 900, height: 760 }, locale: 'ko-KR' }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  await ctx.addInitScript(SPEECH_MOCK); await ctx.addInitScript(SPEAK);
  if (kind === 'web') { await ctx.addInitScript(API_MOCK); await ctx.addInitScript(SLOW_API); await ctx.addInitScript(EAR_WEB); } else { await ctx.addInitScript(CLAUDE_MOCK.replace('const log = window.__claude', 'window.__brain = brain; const log = window.__claude')); await ctx.addInitScript(EAR_CL); }
  await ctx.addInitScript(x => { if (location.protocol === 'about:' || localStorage.getItem('b')) return; localStorage.setItem('b', '1'); localStorage.setItem('talk.v1', JSON.stringify({ settings: Object.assign({ auto: false, listen: 'flow' }, x) })); localStorage.setItem('talk.key', JSON.stringify({ key: 'sk-ant-test-0000000000000000000000', err: '' })); }, set);
  await p.goto('file://' + file); await p.waitForSelector('#talk'); if (kind === 'art') await p.waitForFunction(() => window.__talk.CL.sampleReady && window.__talk.CL.dictReady);
  await p.waitForTimeout(300); await p.click('#btnHear'); await p.waitForFunction(() => window.__talk.T.open); await p.evaluate(() => window.__news.start());
  const total = await p.evaluate(() => window.__news.end - Date.now()); await p.waitForTimeout(Math.max(0, total) + 12000);
  const r = await p.evaluate(() => { const N = window.__news; return { lag: N.words.map((w, i) => (i in N.done ? N.done[i] - N.at[i] : null)), soon: N.words.map((w, i) => (i in N.soon ? N.soon[i] - N.at[i] : null)).filter(x => x !== null), pieces: [...document.querySelectorAll('#lines .ln')].map(e => e.querySelector('.en').textContent), calls: window.__calls, mins: (N.end - N.t0) / 60000 }; });
  await ctx.close();
  const ok = r.lag.filter(x => x !== null), miss = r.lag.length - ok.length, tier = t => r.calls.filter(c => c.tier === t).length;
  console.log(`${name.padEnd(26)} 말 → 첫 우리말: 가운뎃값 ${sec(med(r.soon, .5))}초 · 느린 열에 하나 ${sec(med(r.soon, .9))}초 | 제 번역까지: ${sec(med(ok, .5))}초 · ${sec(med(ok, .9))}초 · 가장 늦을 때 ${sec(Math.max(...ok))}초 | 못 나온 낱말 ${miss} | 줄 ${r.pieces.length}개(평균 ${(r.pieces.reduce((n, x) => n + x.split(' ').length, 0) / r.pieces.length).toFixed(1)}낱말) | 물음 분당 ${(r.calls.length / r.mins).toFixed(0)}번(빠른 ${tier('quick')}, 나은 ${tier('default')})${bad.length ? ' | 오류 ' + bad[0] : ''}`);
  return r;
}
(async () => {
  const b = await chromium.launch(), jobs = [];
  const add = (dir, tag) => { const web = dir ? path.join(dir, 'web.html') : path.join(ROOT, 'dist', `영어통역_v${VER}.html`), art = dir ? path.join(dir, 'art.html') : path.join(ROOT, 'dist', 'artifact', 'index.html'); if (what !== 'art') jobs.push(() => run(b, 'web', web, `${tag} 웹 판(내 키)`)); if (what !== 'web') jobs.push(() => run(b, 'art', art, `${tag} Claude 판`)); };
  if (other) add(path.resolve(other), '견줄 판'); add('', 'v' + VER);
  const rs = await Promise.all(jobs.map(j => j()));
  if (process.env.SHOW) rs[rs.length - 1].pieces.forEach(x => console.log('   ', x));
  await b.close();
})();
