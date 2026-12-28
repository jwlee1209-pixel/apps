'use strict';
// 베팅 조합 분석: 셈(확률·기대 회수율·묶음 고르기), 배당 받기(공공데이터·배당판 숫자), 짧은 말 알아듣기, 두 예상 함께 쓰기,
// 텔레그램에서 바로 셈·사진 배당·관망·조건표(Word)·모의 장부, 설정 ⑧. 말·배당·확률은 모두 지어낸 것.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { tempHome, serve, CHROME } = require('./helpers');
const { fakeTelegram, fakeClaude, until } = require('./fakes');
const home = tempHome();
process.env.GILNAVI_BROWSER = CHROME;
process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox';
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const secrets = require('../src/secrets');
const M = require('../src/tools/bets-math');
const O = require('../src/tools/bets-odds');
const race = require('../src/tools/race');
const engine = require('../src/tools/race-engine');
const bets = require('../src/tools/bets');
const { Bot } = require('../src/bot');

const ME = 8100, DAY = 86400e3, KEY = 'TEST-DATA-KEY';
const day = n => core.kstDate(new Date(Date.now() + n * DAY)), TOM = day(1), YES = day(-1);
const WD = d => '일월화수목금토'[core.kst(new Date(`${d}T00:00:00+09:00`)).wd];
const H = ['시험가온', '시험나래', '시험다온', '시험라온', '시험마루', '시험바다', '시험사랑', '시험아람', '시험자두'];
const ETA = [1.1, 0.8, 0.5, 0.4, 0.1, -0.1, -0.3, -0.7, -0.9], NOS = H.map((_, i) => i + 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const soon = n => { bets._clock.now = n == null ? Date.now : () => Date.parse(`${TOM}T14:00:00+09:00`) - n * 60e3; };   // 내일 14시 경주의 출발 n분 전으로(없으면 진짜 시각)

// ── 지어낸 배당판: 우승 세기 l 로 모든 승식의 공평한 배당을 만들고, bias 로 어느 조합만 후하게(걸린 몫의 합은 그대로)
function board(nos, l, bias = {}) {
  const T = M.stage(l, l.map(x => x * 0.74), l.map(x => x * 0.61)), m = M.marginals(T, nos), out = {};
  for (const [p, d] of Object.entries(M.POOLS)) { out[p] = {}; const e = Object.entries(m[p]).map(([k, v]) => [k, v / ((bias[p] || {})[k] || 1)]), r = Object.values(m[p]).reduce((a, x) => a + x, 0) / e.reduce((a, x) => a + x[1], 0); for (const [k, v] of e) out[p][k] = Math.min(9999.9, Math.max(1, Math.round((1 - d.take) / (v * r) * 10) / 10)); }
  return out;
}
const rows = (odds, g) => Object.entries(odds).flatMap(([pool, m]) => Object.entries(m).map(([k, o]) => { const a = M.nosOf(k); return { rcDate: g.date.replace(/-/g, ''), rcNo: g.no, meet: g.venue, pool, chulNo: a[0], chulNo2: a[1] ?? 0, chulNo3: a[2] ?? 0, odds: o }; }));

// ── 가짜 출전마분석정보·배당 서버·예상기 두 개
const FIN = {};                      // 끝난 경주: '날짜|번호' → { 마번: 착순 }
const BOARD = {};                    // '날짜|번호' → 배당
let calls = [], per = 1000, winOnly = false, sheet = null;
const cardHtml = (d, no) => `<p>출전마 분석정보 내역</p><p>* 서울 ${d}(${WD(d)}) ${no}경주 일반 국6 1200m 별정A 14:00 출발</p><h4>경주성적</h4><table><tr><th>마명</th><th>연령</th></tr>${H.map((h, i) => `<tr><td>${i + 1}${h}</td><td>한,3,수</td></tr>`).join('')}</table><h4>최근 10회 성적</h4><table>${H.map((h, i) => `<tr><td>${i + 1}&nbsp;${h}&nbsp;(한,3,4월생,수)</td><td>${(FIN[`${d}|${no}`] || {})[i + 1] ? `착순${FIN[`${d}|${no}`][i + 1]}` : '-'}</td></tr>`).join('')}</table>`;
const S4 = `<!doctype html><meta charset=utf-8><title>출마표 예상 S4 v9.9</title><textarea id=src></textarea><button id=run>예상하기</button><section id=races></section><script>
const KRA = { MA: { beta: [2, 1.5, 1.2] }, analyzeText(text, opt) { // S4T
  const E = ${JSON.stringify(ETA)}, hs = [...text.matchAll(/^\\* (\\S+) (\\d{4}-\\d{2}-\\d{2})\\(.\\) (\\d+)경주.*?(\\d{4})m.*?(\\d{1,2}:\\d{2}) 출발/gm)];
  return hs.map((m, i) => { const seg = text.slice(m.index, i + 1 < hs.length ? hs[i + 1].index : text.length), ex = (opt.excludeMap || {})[m[1] + '_' + m[2] + '_' + m[3]] || [];
    const run = [...seg.matchAll(/^(\\d+)([가-힣]+)\\t/gm)].map(x => ({ no: +x[1], name: x[2], mstn: +x[1] % 2 ? 'AG' : 'GG', sex: '수', age: 3, eta: E[x[1] - 1], s1avg: 13.5 + x[1] / 10 })).filter(h => !ex.includes(h.no));
    for (const f of seg.matchAll(/^(\\d+)[\\s\\u00a0]+\\S+.*\\t착순(\\d+)/gm)) { const h = run.find(x => x.no === +f[1]); if (h) h.finish = +f[2]; }
    const S = run.reduce((a, h) => a + Math.exp(h.eta), 0); run.forEach(h => { h.p_win = Math.exp(h.eta) / S; h.p_top3 = Math.min(.9, 2.6 * h.p_win); });
    return { race: { meet: m[1], date: m[2], race_no: +m[3], dist: +m[4], cls: '국6', start: m[5] }, modelKey: 'S4T', modelLabel: 'S4+', cal: [1, 1, 1], run, order: run.map((_, i) => i), r1: { order: run.map((_, i) => i).reverse() }, horses: [], hasRes: run.some(h => h.finish), warn: [] }; });
} };
document.getElementById('run').onclick = () => { document.getElementById('races').innerHTML = KRA.analyzeText(document.getElementById('src').value, {}).map(r => '<section class=race><div class=rmeta><p>S4+ ' + r.race.meet + ' ' + r.race.date + '</p><h2>' + r.race.race_no + '경주</h2></div><div class=fc><p><span class=fc-l>축마</span>①시험가온(수 3세·AG) 우승 — 강점: 능검·경험(능검 속도지수 101(1위)) / 약점: 없음</p></div><div class=dark><div class=dk><b>⑦시험사랑</b> S4 7위</div></div></section>').join(''); };
</script>`;
const A = `<!doctype html><meta charset=utf-8><title>경주예측 v2.3.0 · 시험</title><textarea id=raceText></textarea><button>모형별로 분석</button><script>window.RACING_BUNDLE={};</script><script>
const P3 = [.35, .55, .42, .4, .3, .25, .22, .2, .1];
window.RacingEngine = { parseCards(text) { if (/\\u00a0/.test(text)) throw new Error('못 읽는 빈칸');
    return [...text.matchAll(/^\\* (\\S+) (\\d{4}-\\d{2}-\\d{2})\\(.\\) (\\d+)경주.*?(\\d{4})m.*?(\\d{1,2}:\\d{2}) 출발/gm)].map(m => ({ venue: m[1], date: m[2], raceNo: +m[3], distance: +m[4], classLabel: '국6', scheduledTime: m[5], runners: ${JSON.stringify(H)}.map((name, i) => ({ number: i + 1, name, history: [{}] })) })); },
  predictRace(r, o) { const l = r.runners.filter(h => !(o.excludedNumbers || []).includes(h.number)).map(h => ({ number: h.number, name: h.name, score: P3[h.number - 1] * 100, classifierScore: P3[h.number - 1], bv: 110 + h.number, cd: 0.5 })).sort((a, b) => b.score - a.score); return { runners: l, selectedNumbers: l.slice(0, 5).map(h => h.number) }; } };
window.KRAOutsider = { select: () => ({ rows: [{ number: 8, reasons: ['직전 실전 우승', '능검 1위'] }, { number: 4, reasons: [] }], watch: { six: [6], rule: [8], end: [] } }) };
</script>`;

let tg, cl, web, api, bot;
test.before(async () => {
  tg = await fakeTelegram(); cl = await fakeClaude();
  web = await serve((req, res) => {
    const u = new URL(req.url, 'http://x'), page = s => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset=utf-8><div>메뉴</div><div>${s}</div><div>개인정보처리방침</div>`); };
    if (u.pathname.endsWith('/result')) { const y = YES.replace(/-/g, ''), ok = sheet && u.searchParams.get('fn') === `chollian/seoul/jungbo/rcresult/${y}dacom11.rpt` && u.searchParams.get('meet') === '1'; res.writeHead(ok ? 200 : 404, { 'content-type': 'text/plain;charset=euc-kr' }); return res.end(ok ? EUC(sheet) : ''); }
    if (u.pathname.endsWith('s_rc_program_list.jsp')) return page([1, 2].map(n => `<a href="s_rc_program3.jsp?rc_ilja=${TOM}&amp;rc_race=${n}&amp;meet=1">${n}</a>`).join(''));
    const d = u.searchParams.get('rc_ilja'), no = +u.searchParams.get('rc_race');
    page(u.searchParams.get('meet') === '1' && [TOM, YES].includes(d) && no <= 2 ? cardHtml(d, no) : '<p>조회된 자료가 없습니다.</p>');
  });
  api = await serve((req, res) => {
    const u = new URL(req.url, 'http://x'), q = Object.fromEntries(u.searchParams), send = (t, b) => { res.writeHead(200, { 'content-type': t }); res.end(b); };
    calls.push(q);
    if (q.serviceKey !== KEY) return send('text/xml', '<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>');
    const d = q.rc_date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), b = q.meet === '1' && BOARD[`${d}|${q.rc_no}`];
    let l = b ? rows(b, { date: d, no: +q.rc_no, venue: '서울' }) : [];
    if (q.pool) l = l.filter(x => x.pool === q.pool); else if (winOnly) l = l.filter(x => x.pool === 'WIN');
    const n = Math.min(+q.numOfRows, per), p = +q.pageNo || 1;
    send('application/json', JSON.stringify(l.length ? { response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: { item: l.slice((p - 1) * n, p * n) }, numOfRows: n, pageNo: p, totalCount: l.length } } } : { response: { header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } } }));
  });
  config.update({ telegram: { ownerChatId: ME }, endpoints: { telegram: tg.url, anthropic: cl.url, studbook: web.url, studbookPaceMs: 5, kraOdds: `${api.url}/odds`, kraTraining: `${api.url}/none`, kraResult: `${web.url}/result` } });
  await secrets.load(); await secrets.set({ telegramToken: 'TESTTOKEN', anthropicKey: 'sk-test', dataGoKey: KEY });
  race.saveModel('출마표_예상_S4_v9.9_20991231.html', Buffer.from(S4));
  bot = new Bot(); await bot.start();
});
test.after(async () => { await bot.stop(); if (CHROME) await require('../src/tools/browser').shutdown(true); for (const s of [tg, cl, web, api]) { s.srv.closeAllConnections(); s.srv.close(); } });
const plain = x => String(x.text || '').replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const texts = () => tg.sent.filter(x => /sendMessage|editMessageText/.test(x.method)).map(plain);
const ask = async (t, re, ms = 40000) => { const n = tg.sent.length; tg.msg(ME, t); let hit; await until(() => (hit = tg.sent.slice(n).map(plain).find(x => re.test(x))), ms, t); return hit; };

test('셈: 공평한 배당이면 떼는 몫만큼 밑지고, 어긋난 승식만 기대가 높다', () => {
  const l = ETA.map(x => x * 1.1), fair = board(NOS, l), C = M.combine({ nos: NOS, model: { eta: l, cal: [1, 0.74, 0.61] }, odds: fair });
  for (const p of ['WIN', 'QNL', 'EXA', 'TLA', 'TRI']) assert.ok(Math.abs(Object.values(C.all[p]).reduce((a, b) => a + b, 0) - 1) < 1e-9, p);
  assert.ok(Math.abs(Object.values(C.all.PLC).reduce((a, b) => a + b, 0) - 3) < 1e-9, '연승은 세 마리');
  assert.ok(M.tickets(C, fair).filter(t => t.p >= 0.03).every(t => t.ev < 0.9), '공평하면 90% 넘는 것이 없음');
  const odd = board(NOS, l, { WIN: { 4: 1.6 } }), D = M.combine({ nos: NOS, model: { eta: l, cal: [1, 0.74, 0.61] }, odds: odd }), t = M.tickets(D, odd).sort((a, b) => b.ev - a.ev)[0];
  assert.equal(`${t.pool} ${t.k}`, 'WIN 4');
  assert.ok(t.ev > 1 && t.ev < 1.35);
  assert.ok(D.xwin[4] > 0.8 / odd.WIN[4] * 1.3, '다른 승식이 보는 우승 확률이 더 높음');
  assert.ok(M.tickets(D, odd, { left: 4 }).find(x => x.k === '4' && x.pool === 'WIN').ev < t.ev * 0.9, '마감 전이면 배당이 내려갈 몫을 뺌');
  // 복승 배당판에서 몇 칸을 못 읽어도(2할까지) 전체 배당으로 쓰고, 반만 읽었으면 쓰지 않음
  const some = f => ({ WIN: fair.WIN, QNL: Object.fromEntries(Object.entries(fair.QNL).filter((_, i) => i % 7 >= f)) }), E = f => M.combine({ nos: NOS, model: { eta: l, cal: [1, ...M.LAM] }, odds: some(f) });
  assert.deepEqual([E(1).used, E(4).used], [['WIN', 'QNL'], ['WIN']]);
  assert.ok(Math.abs(E(1).all.WIN[1] - E(0).all.WIN[1]) < 0.02);
  // 7두 이하면 연승은 2착까지
  const s = M.marginals(M.stage(l.slice(0, 7), l.slice(0, 7), l.slice(0, 7)), NOS.slice(0, 7));
  assert.ok(Math.abs(Object.values(s.PLC).reduce((a, b) => a + b, 0) - 2) < 1e-9);
});

test('셈: 마감 전에는 들어온 돈이 적을수록 후한 배당을 덜 믿고, ‘최소’ 배당은 그 셈을 거꾸로 푼 값', () => {
  assert.deepEqual([null, 0, -5].map(M.inflow), [1, 1, 1]);
  assert.ok(M.inflow(1) > 0.75 && M.inflow(3) === 0.5 && M.inflow(5) < 0.35 && M.inflow(30) < 0.04);
  const l = ETA.map(x => x * 1.1), odds = board(NOS, l, { WIN: { 4: 1.9, 9: 1.9 } }), C = M.combine({ nos: NOS, model: { eta: l, cal: [1, 0.74, 0.61] }, odds });
  const at = left => Object.fromEntries(M.tickets(C, odds, { left }).filter(t => t.pool === 'WIN').map(t => [t.k, t]));
  const a = at(0), b = at(1.5), c = at(5);
  assert.ok(a[4].ev > b[4].ev && b[4].ev > c[4].ev && c[4].ev > 0.744, '가까울수록 믿고, 떼는 몫 아래로는 내리지 않음');
  assert.ok(c[9].end / c[9].odds < c[4].end / c[4].odds, '적게 걸린 말일수록 더 크게 내려감');
  assert.equal(a[4].end, a[4].odds);
  assert.equal(at(5)[1].end, at(5)[1].odds, '후하지 않은 배당은 그대로');
  for (const t of [a[4], b[4], c[4], c[9]]) for (const T of [0.9, 1.05]) { const o = M.oddsFor(t, T), r = Object.fromEntries(M.tickets(C, { ...odds, WIN: { ...odds.WIN, [t.k]: o } }, { left: t.f === 1 ? 0 : t.f === M.inflow(1.5) ? 1.5 : 5 }).filter(x => x.pool === 'WIN').map(x => [x.k, x]))[t.k]; assert.ok(Math.abs(r.ev - T) < 0.03, `${t.k} ${T} ${o} ${r.ev}`); }
  // 단승만 봤을 때 다른 승식의 문턱: 그 배당이면 기대가 기준과 같음
  const D = M.combine({ nos: NOS, model: { eta: l, cal: [1, 0.74, 0.61] }, odds: { WIN: odds.WIN } });
  for (const [p, k] of [['QNL', '1-2'], ['TRI', '1>2>3'], ['QPL', '1-2']]) { const o = M.condOdds(D, p, k, 0.9, 3), t = M.tickets(D, { [p]: { [k]: o } }, { left: 3 })[0]; assert.ok(Math.abs(t.ev - 0.9) < 0.02, `${p} ${o} ${t.ev}`); }
});

test('셈: 3착 내 확률만 있는 예상 → 우승 세기, 두 예상을 섞으면 그 사이로', () => {
  const p3 = [.6, .5, .4, .35, .3, .25, .2, .1, .1], e = M.strength(p3), m = M.marginals(M.stage(e, e.map(x => x * 0.74), e.map(x => x * 0.61)), NOS), S = p3.reduce((a, b) => a + b, 0);
  assert.ok(S < 3);
  NOS.forEach((n, i) => assert.ok(Math.abs(m.PLC[n] - p3[i] * 3 / S) < 0.05, `${n}번 ${m.PLC[n]}`));
  const one = M.combine({ nos: NOS, model: { eta: ETA, cal: [1, ...M.LAM] } }).all.WIN, two = M.combine({ nos: NOS, model: { eta: ETA, cal: [1, ...M.LAM] }, also: [{ eta: ETA.slice().reverse(), w: 0.5 }] }).all.WIN;
  assert.ok(one[1] > 0.2 && Math.abs(two[1] - two[9]) < 1e-9 && two[1] < one[1]);
});

test('묶음 고르기: 단위·한도를 지키고 같은 조합을 겹쳐 적지 않음', () => {
  const l = ETA, odds = board(NOS, l, { WIN: { 3: 1.7, 5: 1.7 }, QNL: { '1-4': 1.6, '3-5': 1.7 }, TRI: { '1>2>3': 1.8 } }), C = M.combine({ nos: NOS, model: { eta: l, cal: [1, 0.74, 0.61] }, odds }), cand = M.tickets(C, odds).filter(t => t.ev >= 0.9 && t.p >= M.POOLS[t.pool].min);
  const b = M.choose(C, cand, { units: 10, maxTickets: 5 });
  assert.ok(b.units <= 10 && b.list.length >= 3 && b.list.length <= 5);
  assert.equal(b.list.reduce((a, t) => a + t.u, 0), b.units);
  assert.equal(new Set(b.list.map(t => t.pool + t.k)).size, b.list.length);
  assert.ok(b.list.every(t => t.u <= M.POOLS[t.pool].cap && t.ev >= 0.9));
  assert.ok(b.any > 0 && b.any < 1 && b.even <= b.any + 1e-9 && b.ev >= 0.9);
  assert.equal(M.choose(C, [], {}).units, 0);
  assert.ok(M.needOdds('WIN', 0.2) === 7 && M.needOdds('WIN', 0.2, 1) > 7);
});

test('배당 줄 읽기: 칸 이름이 달라도, 배당판에서 옮긴 글도', () => {
  assert.deepEqual(O.rowOf({ rcDate: 20990101, rcNo: 3, meet: '서울', pool: 'EXA', chulNo: 5, chulNo2: 2, chulNo3: 0, odds: '1,234.5' }), { pool: 'EXA', nos: [5, 2], odds: 1234.5, no: 3 });
  assert.deepEqual(O.rowOf({ RC_NO: '3', POOL_NM: '삼복승식', CHUL_NO1: '8', CHUL_NO2: '1', CHUL_NO3: '4', DIVIDEND: '40.2' }), { pool: 'TLA', nos: [8, 1, 4], odds: 40.2, no: 3 });
  assert.deepEqual(O.rowOf({ rcNo: 1, pool: '복승', comb: '3-7', oddsRate: '11.4' }), { pool: 'QNL', nos: [3, 7], odds: 11.4, no: 1 });
  assert.equal(O.rowOf({ pool: 'XLA', chulNo: 1, odds: 0 }), null);
  assert.throws(() => O.read([{ a: 1, b: 2 }], 1), /칸: a, b/);
  const c = O.parseCombos(['복승 3-5 11.4', '쌍승식 ⑤→③ 25.1배', '삼쌍승 3>5>8: 1,210.5', '복연승 8 3 4.2', '이건 아님']);
  assert.deepEqual(c.odds, { QNL: { '3-5': 11.4 }, EXA: { '5>3': 25.1 }, TRI: { '3>5>8': 1210.5 }, QPL: { '3-8': 4.2 } });
  assert.deepEqual(c.bad, ['이건 아님']);
});

test('배당 받기: 여러 쪽, 빠진 승식은 따로, 그대로면 알림, 하루 한도, 인증키 오류', async () => {
  BOARD[`${TOM}|2`] = board(NOS, ETA);
  const g = { date: TOM, venue: '서울', no: 2 }, full = r => Object.keys(M.POOLS).every(p => Object.keys(r.odds[p]).length === M.want(p, 9));
  per = 200; calls = [];
  const a = await O.fetchRace(g);
  assert.ok(full(a), '200줄씩 나눠 줘도 모두');
  assert.ok(calls.length >= 4 && calls.every(q => q.serviceKey === KEY && q.rc_no === '2' && q.meet === '1'));
  per = 1000; winOnly = true;
  assert.ok(full(await O.fetchRace(g)), '단승만 주면 승식마다 따로 받음');
  winOnly = false;
  const l = JSON.parse(fs.readFileSync(core.dataPath('bets', 'last.json'), 'utf8')); for (const k of Object.keys(l)) l[k].at -= 7 * 60e3; fs.writeFileSync(core.dataPath('bets', 'last.json'), JSON.stringify(l));
  assert.equal((await O.fetchRace(g)).same, 7, '7분 전과 똑같음');
  assert.equal(await O.fetchRace({ ...g, no: 9 }), null, '아직 없는 경주');
  assert.ok(fs.readdirSync(core.dataPath('bets', 'odds')).length >= 1, '받은 배당을 남김');
  assert.ok(O.callsToday() > 5);
  const f = core.dataPath('bets', 'calls.json'), keep = fs.readFileSync(f); fs.writeFileSync(f, JSON.stringify({ date: core.kstDate(), n: 2800 }));
  await assert.rejects(O.fetchRace(g), /한도 3,000번/);
  fs.writeFileSync(f, keep);
  await secrets.set({ dataGoKey: 'WRONG' });
  await assert.rejects(O.fetchRace(g), e => /인증키/.test(e.message) && !e.message.includes('WRONG'));
  await secrets.set({ dataGoKey: KEY });
});

test('짧은 말: 바로 셈할 말과 Claude 가 읽을 말', () => {
  const c = t => bets.isCall(t);
  assert.deepEqual([c('서울 5경주 베팅').what, c('서울 5경주 베팅').specs[0].nos], ['pick', [5]]);
  assert.deepEqual([c('내일 서울 2경주 베팅 조합 알려줘').specs[0].date, c('내일 서울 2경주 베팅 조합 알려줘').specs[0].nos], [TOM, [2]]);
  assert.equal(c('부산 3R 최적의 베팅조합 제시해 줘').specs[0].venue, '부경');
  assert.equal(c('오늘 서울 베팅 조합').what, 'sheet');
  assert.equal(c('베팅 조건표').what, 'sheet');
  assert.equal(c('베팅 성적').what, 'score');
  assert.equal(c('모의 장부 보여줘').what, 'score');
  for (const t of ['서울 5경주 예상', '베팅이 뭐야?', '서울 5경주 베팅 3번 제외하고', '서울 5경주에 만원 베팅해서 사 줘', '왜 이 베팅이야', '이번 달 경마 베팅 규정이 어떻게 바뀌었는지 조사해서 보고서로 정리해 줘']) assert.equal(c(t), null, t);
});

test('두 번째 예상 프로그램: 알아보고, 새 판만 쓰고, 경마 예상에도 나란히', { skip: !CHROME }, async () => {
  race.saveModel('경주예측_v2.2.0_옛판.html', Buffer.from(A.replace('v2.3.0', 'v2.2.0')));
  race.saveModel('경주예측_v2.3.0_시험.html', Buffer.from(A));
  assert.deepEqual(race.models().map(m => m.name), ['경주예측_v2.3.0_시험.html', '출마표_예상_S4_v9.9_20991231.html'], '이름 뒤가 달라도 새 판 하나만');
  assert.ok(engine.is(race.models()[0]) && !engine.is(race.models()[1]));
  const r = await race.forecast({ race: ['내일 서울 1경주'], from: TOM, to: TOM }), a = r.results.find(x => /경주예측/.test(x.model));
  assert.equal(a.title, '경주예측 v2.3.0');
  assert.equal(a.races.length, 1);
  assert.match(a.races[0].lines[1], /^A 5두 ②③④①⑤ · 추가 후보 ⑥\(A 6위\) ⑧\(하위권 신호\)/);
  assert.match(a.races[0].tables[0].map(x => x.join('|')).join('\n'), /1\|②시험나래\|55.0\|112\(0.50\)\|선발[\s\S]*8\|⑧시험아람\|20.0\|118\(0.50\)\|하위권 신호 · 직전 실전 우승 · 주행심사 1위/);
  assert.match(race.summaryText(r), /■ 경주예측 v2.3.0 — 1경주/);
  // 판 번호는 숫자로 견줌(10 다음이 11, 9 보다 10 이 새것)
  const v = n => ({ name: `경주예측_v${n}_시험.html`, mtime: 0 });
  assert.deepEqual([race.newer(v('1.11.0'), v('1.10.0')), race.newer(v('1.9.0'), v('1.10.0')), race.newer(v('2.0'), v('1.11.0'))], [true, false, true]);
});

test('텔레그램 “내일 서울 1경주 베팅”: Claude 없이 묶음·사유, 이어서 물으면 Claude 가 앎', { skip: !CHROME }, async () => {
  BOARD[`${TOM}|1`] = board(NOS, ETA.map(x => x * 1.1), { WIN: { 4: 1.9 }, QNL: { '1-6': 1.7, '1-2': 1.5 }, EXA: { '2>1': 1.6 } });
  // 하루 전: 배당이 있어도 묶음을 고르지 않고 조건만(지금 배당을 곁들임)
  const e = await ask('내일 서울 1경주 베팅', /아직 일러 조건만/);
  assert.match(e, /단승 ① [\d.]+배↑, 지금 [\d.]+배 \(예상 \d+%\)/);
  assert.match(e, /출발까지 \d+(시간|분) 남아 .*출발 3분 전쯤 “서울 1경주 베팅”이라고/);
  assert.ok(!fs.existsSync(core.dataPath('bets', 'log.json')), '조건만 준 것은 장부에 적지 않음');
  soon(3);
  const t = await ask('내일 서울 1경주 베팅', /묶음 \d+단위/);
  assert.equal(cl.calls.length, 0, 'Claude 를 부르지 않음');
  assert.match(t, /^서울 \d+\/\d+\(.\) 1경주 국6 · 1200m · 9두 · 14:00 출발\n배당 \d\d:\d\d\(공공데이터\) · 출발 3분 전/);
  assert.match(t, /축마 ①시험가온\(AG\) 우승 \d+% · 복병 /);
  assert.match(t, /5두 S4\+ ①②③④⑤ · A\(경주예측\) ②③④①⑤ · C ⑨⑧⑦⑥⑤ · 시장 ①②/);
  assert.match(t, /단승 ④ \d단위 — [\d.]+배\(최소 [\d.]+배\), 기대 \d+%\n\s+S4\+ \d+% > 시장 [\d.]+% · 다른 승식은 이 말의 우승을 \d+%로 봄/);
  assert.match(t, /하나라도 맞을 확률 \d+% · 본전 이상 [\d.]+%/);
  assert.match(t, /고른 말\n(• |- )?.*시험/);
  assert.match(e, /S4\+ 1위·A 4위·C 9위\. 주행심사·경험\(주행심사 속도지수 101\(1위\)\)/, '예상기의 ‘능검’은 ‘주행심사’로');
  assert.match(t, /100%가 본전입니다\. 마감 때 배당이 내려갈 몫은 미리 뺐습니다/);
  const [mine, rest] = t.split('90%에는 못 미치지만 다른 승식에서 가장 나은 것');
  for (const m of mine.matchAll(/기대 (\d+)%/g)) assert.ok(+m[1] >= 90, '90% 아래는 묶음에 없음');
  for (const m of rest.matchAll(/배, 기대 (\d+)%\([\d.,]+배면 90%\)/g)) assert.ok(+m[1] <= 90);
  const log = JSON.parse(fs.readFileSync(core.dataPath('bets', 'log.json'), 'utf8'));
  assert.equal(log.length, 1);
  assert.ok(log[0].k === `${TOM}|서울|1` && log[0].list.some(x => x.pool === 'WIN' && x.k === '4'));
  // 같은 경주를 다시: 예상기는 다시 돌리지 않고 배당만, 장부는 마지막 것 하나
  const t0 = Date.now(); await ask('/bet 내일 서울 1', /묶음 \d+단위/, 8000);
  assert.ok(Date.now() - t0 < 5000);
  assert.equal(JSON.parse(fs.readFileSync(core.dataPath('bets', 'log.json'), 'utf8')).length, 1);
  let seen; cl.script.push(b => { seen = b; return cl.reply('④번은 다른 승식이 더 높게 봤기 때문입니다.')(); });
  await ask('4번은 왜 골랐어?', /더 높게 봤기/);
  assert.match(JSON.stringify(seen.messages), /내일 서울 1경주 베팅[\s\S]*단승 ④/, '앞서 보낸 묶음이 대화에 남음');
  assert.match(seen.system[0].text, /race_bets/);
  assert.ok(seen.tools.some(x => x.name === 'race_bets'));
});

test('관망: 기대 90%를 넘는 조합이 없으면 가까운 것만', { skip: !CHROME }, async () => {
  BOARD[`${TOM}|1`] = board(NOS, ETA);
  const t = await ask('내일 서울 1경주 베팅', /관망/);
  assert.match(t, /관망 — 기대 90%를 넘는 조합이 없습니다/);
  assert.match(t, /승식별로 가장 나은 것\(90%에는 못 미침\)\n(• |- )/);
  assert.match(t, /배, 기대 \d+%\([\d.,]+배면 90%\)/);
  assert.doesNotMatch(t, /고른 말/);
});

test('배당판 사진: Claude 가 읽은 숫자로 셈하고, 없는 승식은 공공데이터로(비슷할 때만)', { skip: !CHROME }, async () => {
  const b = BOARD[`${TOM}|1`] = board(NOS, ETA.map(x => x * 1.1), { WIN: { 3: 1.8 } }), win = Object.fromEntries(Object.entries(b.WIN).map(([k, v]) => [k, v]));
  let back; cl.script.push(cl.tool('race_bets', { race: ['내일 서울 1경주'], win, combos: ['복승 1-2 5.5'], scratched: [] }), b2 => { back = b2; return cl.reply('보냈습니다.')(); });
  const n = tg.sent.length;
  tg.push({ message: { message_id: 1, chat: { id: ME, type: 'private' }, from: { id: ME }, photo: [{ file_id: 'BOARDPIC', file_size: 3 }], caption: '내일 서울 1경주 베팅' } }); tg.files['docs/BOARDPIC'] = Buffer.from('jpg');
  await until(() => tg.sent.slice(n).some(x => /보냈습니다/.test(x.text || '')), 40000, '사진 배당');
  const t = tg.sent.slice(n).map(plain).find(x => /묶음/.test(x));
  assert.match(t, /\(배당판, 없는 승식은 공공데이터\)/);
  assert.match(t, /단승 ③/);
  assert.match(JSON.stringify(back.messages.at(-1)), /이미 보냈습니다/);
  assert.match(t, /예상표\(S4\+\) — 우승 · 3착 내 · 단승\(인기\)\n1위 ①시험가온\(AG\) \d+% · \d+% · [\d.]+배\(1\)\n2위 ②/, '사진으로 물으면 예상표도 함께');
  assert.match(t, /사진에서 읽은 단승: ①[\d.]+ ②[\d.]+ .*⑨[\d.]+ — 다르면 알려 주세요/);
  // 잘못 읽은 숫자: 합이 안 맞으면 그 승식을 빼고, 한 칸만 엉뚱하면 그 조합을 뺌
  const say = { send: async x => { say.t = x; }, sendDocument: async () => {} };
  await bets.run({ race: ['내일 서울 1경주'], win: { ...win, 1: b.WIN[1] * 10 }, combos: Object.entries(b.QNL).map(([k, v]) => `복승 ${k} ${v}`) }, say);
  assert.match(say.t, /⚠ 단승 배당의 합이 맞지 않습니다/);
  assert.doesNotMatch(say.t, /\d\. \*\*단승/);
  await bets.run({ race: ['내일 서울 1경주'], win, combos: [...Object.entries(b.QNL).filter(([k]) => k !== '1-2' && k !== '8-9').map(([k, v]) => `복승 ${k} ${v}`), `복승 1-2 ${b.QNL['1-2'] * 10}`] }, say);
  assert.match(say.t, /⚠ 복승 ①② [\d.,]+배는 다른 승식과 너무 어긋나 잘못 읽은 것으로 보고 뺐습니다/);
  // 배당판과 공공데이터가 많이 다르면 섞지 않음 → 단승만으로
  const io = { send: async x => { io.t = x; }, sendDocument: async () => {} };
  await bets.run({ race: ['내일 서울 1경주'], win: Object.fromEntries(Object.entries(win).map(([k, v]) => [k, v * (k % 2 ? 1.6 : 0.6)])) }, io);
  assert.match(io.t, /배당 \d\d:\d\d\(배당판\)/);
  assert.match(io.t, /단승 배당과 예상만으로 셈했습니다/);
  assert.match(io.t, /배당을 못 본 승식은 조건만\(이 배당 이상이면 90%\)\n- 복승 [①-⑨]{2} [\d.]+배↑\n- 쌍승 [①-⑨]→[①-⑨] [\d.]+배↑\n- 복연승 .*\n- 삼복승 .*\n- 삼쌍승 .*/);
});

test('출전취소: 공공데이터에 단승이 없는 말은 빼고 다시 셈함', { skip: !CHROME }, async () => {
  const nos = NOS.filter(n => n !== 1), l = ETA.slice(1);
  BOARD[`${TOM}|1`] = board(nos, l, { WIN: { 3: 1.8 } });
  const t = await ask('내일 서울 1경주 베팅', /묶음|관망/);
  assert.match(t, /8두/);
  assert.match(t, /출전취소로 보고 뺀 말: ①/);
  assert.match(t, /5두 S4\+ ②③④⑤⑥/);
});

test('조건표: 하루 경주의 배당 문턱 Word', { skip: !CHROME }, async () => {
  const n = tg.sent.length, t = await ask('내일 서울 베팅 조합', /베팅 조건표/, 60000);
  assert.match(t, /1R .*단승 .*배↑ · 복승 .*배↑/);
  assert.match(t, /\n2R /);
  const doc = tg.sent.slice(n).find(x => x.method === 'sendDocument');
  assert.match(doc.document.name, /^베팅조건표_\d{8}_서울\.docx$/);
  const f = core.dataPath('reports', doc.document.name), txt = execFileSync('pandoc', ['-t', 'plain', '--wrap=none', f], { encoding: 'utf8' });
  assert.match(txt, /보는 법/);
  assert.match(txt, /1경주 — 국6 · 1200m · 9두 · 14:00 출발/);
  assert.match(txt, /5두 S4\+ ①②③④⑤ · A\(경주예측\) ②③④①⑤/);
  assert.match(txt, /삼쌍승/);
  assert.match(txt, /한국마사회법 제49조/);
  // 배당이 없을 때 한 경주를 물으면 그 경주의 문턱만
  delete BOARD[`${TOM}|2`];
  const one = await ask('내일 서울 2경주 베팅', /배당이 없어 조건만/);
  assert.match(one, /단승 .*배↑ \(예상 \d+%\)/);
  assert.match(one, /아직 올라오지 않았습니다/);
});

// 공식 성적표(EUC-KR 글)를 흉내 냄
const EUC = (() => { const d = new TextDecoder('euc-kr'), m = new Map(); for (let h = 0xA1; h < 0xFE; h++) for (let l = 0xA1; l < 0xFF; l++) { const c = d.decode(Uint8Array.of(h, l)); if (c.length === 1 && c !== '\ufffd') m.set(c, [h, l]); } return s => Buffer.from([...s].flatMap(c => (c.charCodeAt(0) < 128 ? [c.charCodeAt(0)] : m.get(c) || [63]))); })();
const LINE = '-'.repeat(97);
const RESULT = no => `\n\n제목 : 99년01월01일(금)  제 ${no}경주\n\n(서울) 제1일 1200M 국6등급    별정A       경주명 : 일반\n${LINE}\n순위 마번    마    명         산지   성별 연령 부담중량  기수명   조교사   마주명           레이팅\n${LINE}\n${[4, 1, 2, 3, 5, 6, 7, 8].map((n, i) => `${String(i + 1).padStart(3)}${String(n).padStart(5)}  ${H[n - 1]}             한     수     3    55.0   가나다   라마바`).join('\n')}\n       9  ${H[8]}             한     수     3    55.0   가나다   라마바\n${LINE}\n순위 마번    G-3F   S-1F  １코너  ２코너  ３코너  ４코너    G-1F  단승식 연승식\n${LINE}\n${[4, 1, 2, 3, 5, 6, 7, 8].map((n, i) => `${String(i + 1).padStart(3)}${String(n).padStart(5)}   38.2    0:13.9                  0:24.6  0:41.8   13.5     ${n === 4 ? ' 9.9' : '12.0'}    2.${n}`).join('\n')}\n       9\n${LINE}\n배당률 단: ④9.9        연: ④2.4 ①2.1 ②2.2          복: ④①20.0      4F:49.5\n                                                                         3F:38.2\n                        쌍: ④①1,067.2                                     주로:⑤\n     복연: ④①9.9 ④②7.7 ①②31.1\n     삼복: ④①②136.5\n     삼쌍: ④①②660.4\n${LINE}\n`;
const row = (d, no, l, more = {}) => ({ k: `${d}|서울|${no}`, date: d, venue: '서울', no, at: Date.now() - DAY, src: '공공데이터', n: 9, units: 5, ev: 1, any: 0.4, target: 0.9, list: l, ...more });
const LOGF = () => core.dataPath('bets', 'log.json');

test('모의 장부: 공식 경주성적표의 착순·확정 배당으로 채점', async () => {
  const r = O.parseResults(RESULT(1))[1];
  assert.deepEqual([r.fin[4], r.fin[1], r.n, r.out], [1, 2, 8, [9]]);
  assert.deepEqual(r.pay, { WIN: { 4: 9.9 }, PLC: { 4: 2.4, 1: 2.1, 2: 2.2 }, QNL: { '1-4': 20 }, EXA: { '4>1': 1067.2 }, QPL: { '1-4': 9.9, '2-4': 7.7, '1-2': 31.1 }, TLA: { '1-2-4': 136.5 }, TRI: { '4>1>2': 660.4 } });
  sheet = RESULT(1);
  fs.writeFileSync(LOGF(), JSON.stringify([row(YES, 1, [{ pool: 'WIN', k: '4', u: 2, odds: 12, p: 0.1, ev: 1.1 }, { pool: 'QNL', k: '1-4', u: 1, odds: 25, p: 0.05, ev: 1 }, { pool: 'PLC', k: '7', u: 2, odds: 3, p: 0.3, ev: 0.95 }, { pool: 'EXA', k: '4>9', u: 1, odds: 80, p: 0.01, ev: 0.95 }]), row(YES, 2, [{ pool: 'WIN', k: '1', u: 5, odds: 3, p: 0.3, ev: 0.95 }], { units: 0, list: [] }), row(TOM, 1, [{ pool: 'WIN', k: '1', u: 5, odds: 3, p: 0.3, ev: 0.95 }])]));
  const t = await ask('베팅 성적', /모의 장부 —/, 20000);
  assert.match(t, /1경주 5단위 → 39\.8단위\(실제 회수율 796%\)/, '단승 2×9.9 + 복승 1×20, 취소된 ⑨가 든 쌍승은 돌려받음');
  assert.match(t, /하나라도 맞은 경주 1\/1/);
  assert.match(t, /연승 2단위 → 0% \(1조합 중 0 적중\)/);
  assert.match(t, /④①②/);
  assert.match(t, /운의 몫이 큽니다/);
  assert.doesNotMatch(t, /쌍승|아직 채점하지 못한/);
  assert.ok(JSON.parse(fs.readFileSync(LOGF(), 'utf8'))[0].done, '한 번 채점한 것은 다시 하지 않음');
  // 맞음 판정: 7두 이하 연승은 2착까지
  assert.ok(bets._won({ pool: 'PLC', k: '2' }, r.fin, 8) && !bets._won({ pool: 'PLC', k: '2' }, r.fin, 7));
  assert.ok(bets._won({ pool: 'EXA', k: '4>1' }, r.fin, 8) && !bets._won({ pool: 'EXA', k: '1>4' }, r.fin, 8));
});

test('모의 장부: 성적표를 못 받으면 출전마분석정보의 결과와 공공데이터 배당으로, 오늘 것은 기다림', { skip: !CHROME }, async () => {
  sheet = null;
  FIN[`${YES}|1`] = { 4: 1, 1: 2, 2: 3, 3: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9 };
  const b = BOARD[`${YES}|1`] = board(NOS, ETA); b.WIN[4] = 9.9;
  const today = day(0);
  fs.writeFileSync(LOGF(), JSON.stringify([row(YES, 1, [{ pool: 'WIN', k: '4', u: 2, odds: 12, p: 0.1, ev: 1.1 }, { pool: 'PLC', k: '7', u: 2, odds: 3, p: 0.3, ev: 0.95 }]), row(YES, 2, [{ pool: 'WIN', k: '1', u: 5, odds: 3, p: 0.3, ev: 0.95 }]), row(today, 1, [{ pool: 'WIN', k: '1', u: 5, odds: 3, p: 0.3, ev: 0.95 }])]));
  const t = await ask('베팅 성적', /모의 장부 —/, 60000);
  assert.match(t, /1경주 4단위 → 19\.8단위\(실제 회수율 495%\)/);
  assert.match(t, /아직 채점하지 못한 경주 2개 — /);
});

test('과거 회수율 근거: 텔레그램·‘베팅’ 폴더로 넣고, 맞는 조합에 붙이고, 구매 기준과 견줌', { skip: !CHROME }, async () => {
  const R = { format: 'gilnavi-bet-rules', made: '2099-01-01', basis: '지어낸 100경주', policy: { label: '시험 기준', venue: ['서울'], pool: 'WIN', pos: [{ mr: [1, 4], pop: [4, 99] }], other: '' },
    rules: [{ pool: 'WIN', venue: ['서울'], pos: [{ mr: [1, 4], pop: [4, 99] }], roi: 123, lo: 90, hi: 150 }] }, buf = Buffer.from(JSON.stringify(R));
  tg.files['docs/RULES'] = buf;
  tg.push({ message: { message_id: 2, chat: { id: ME, type: 'private' }, from: { id: ME }, document: { file_id: 'RULES', file_name: '근거.json', mime_type: 'application/json', file_size: buf.length } } });
  await until(() => texts().some(x => /과거 회수율 근거를 저장했습니다\(2099-01-01 · 1줄\)/.test(x)), 8000, '근거 저장');
  BOARD[`${TOM}|1`] = board(NOS, ETA.map(x => x * 1.1), { WIN: { 4: 1.9 } });
  const t = await ask('내일 서울 1경주 베팅', /묶음/);
  assert.match(t, /단승 ④[^\n]*\n[^\n]*같은 모양 과거 123%\(90~150\)/);
  assert.match(t, /정해 두신 구매 기준\(시험 기준\): ④시험라온\(GG\)/);
  assert.match(t, /과거 회수율은 지어낸 100경주 기준/);
  // 프로그램 옆 ‘베팅’ 폴더: 옛 근거는 넣지 않고, 예상 프로그램은 한 번만
  const d = path.join(home, 'exe', '베팅'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, '베팅근거_옛것.json'), JSON.stringify({ ...R, made: '2098-01-01' }));
  const A2 = A.replace('v2.3.0', 'v2.4.0').replace('end: [] }', 'end: [8], match: 8 }'), put = (n, s) => fs.writeFileSync(path.join(d, n), s);
  put('경주예측_v2.4.0_새판.html', A2.slice(0, -200));   // 아직 복사 중
  put('메모.html', '<p>상관없는 파일</p></html>');
  assert.deepEqual(bets.importNear(path.join(home, 'exe')), []);
  assert.deepEqual(bets.importModels(path.join(home, 'exe')), []);
  put('경주예측_v2.4.0_새판.html', A2 + '</html>\n');
  assert.deepEqual(bets.importModels(path.join(home, 'exe')), ['경주예측_v2.4.0_새판.html']);
  assert.deepEqual(bets.importModels(path.join(home, 'exe')), []);
  assert.equal(race.models().find(engine.is).name, '경주예측_v2.4.0_새판.html');
  // 켤 때 폴더를 알려 두면(main.js), 그 뒤 새 판을 넣기만 해도 다음 베팅·예상에서 다시 켜지 않고 쓰인다. 두 규칙이 같은 말을 고르면 ‘일치마’
  assert.deepEqual(bets.pullNear(path.join(home, 'exe')), []);
  put('경주예측_v2.10.0_더새판.html', A2.replace('v2.4.0', 'v2.10.0') + '</html>');
  const n = tg.sent.length, two = await ask('내일 서울 1경주 베팅', /묶음/);
  assert.match(two, /복병 [^\n]*⑧[^ \n]*\([^)\n]*일치마\)/);
  assert.ok(tg.sent.slice(n).map(plain).some(x => /‘베팅’ 폴더에서 새 파일을 가져왔습니다: 경주예측_v2\.10\.0_더새판\.html/.test(x)));
  const f = (await race.forecast({ race: ['내일 서울 1경주'], from: TOM, to: TOM })).results.find(x => /경주예측/.test(x.model));
  assert.equal(f.title, '경주예측 v2.10.0');
  assert.match(f.races[0].lines[1], /추가 후보 ⑧\(일치마\) ⑥\(A 6위\)/);
  const [Q] = await bets._models(TOM, '서울', [1]);
  assert.deepEqual(Q.a.extra, [[8, '일치마'], [6, 'A 6위']]);
});

test('큰 예상 프로그램(20MB 넘음)은 넣는 방법을 알려 줌, 하던 일이 있으면 차례를 기다림', async () => {
  tg.push({ message: { message_id: 3, chat: { id: ME, type: 'private' }, from: { id: ME }, document: { file_id: 'BIG', file_name: '경주예측_v9.html', mime_type: 'text/html', file_size: 23e6 } } });
  await until(() => texts().some(x => /20MB\)를 넘어 받지 못했습니다\. 집 PC 설정 화면 ⑧/.test(x)), 8000, '큰 파일 안내');
  await until(() => !bot.agent.busy, 8000, '쉬는 중');
  bot.agent.submit({ said: '오래 걸리는 일', go: () => sleep(1500).then(() => '끝') }, { kind: 'direct' });
  tg.msg(ME, '베팅 성적');
  await until(() => texts().some(x => /하던 일이 끝나는 대로 셈하겠습니다/.test(x)), 4000, '기다림 안내');
  await until(() => !bot.agent.busy && !bot.agent.queue.length, 40000, '차례대로 끝남');
});

test('설정 ⑧: 기준·단위·금액 저장, 배당 자료 확인', async () => {
  const srv = require('../src/setup-server').create({ bot, onQuit: () => {} }); await srv.listen(0);
  const post = (p, b) => fetch(`http://127.0.0.1:${srv.port}${p}`, { method: 'POST', headers: { 'x-token': srv.token, 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  try {
    const r = await post('/api/save', { betTarget: '95', betUnits: '8', betWon: '500' });
    assert.ok(r.ok);
    assert.deepEqual(config.get().bets, { target: 95, units: 8, won: 500 });
    assert.ok(r.state.bets.engine && r.state.bets.key && !JSON.stringify(r.state).includes(KEY));
    assert.match((await post('/api/save', { betTarget: '300' })).message, /60~150/);
    assert.equal(config.get().bets.target, 95);
    for (let i = 0; i < 10; i++) BOARD[`${day(-i)}|1`] = board(NOS, ETA);
    const c = await post('/api/race/oddscheck', {});
    assert.ok(c.ok, c.message);
    assert.match(c.message, /서울 1경주 9두 배당을 받았습니다\.\n단승 9\/9 · 연승 9\/9 · 복승 36\/36 · 쌍승 72\/72 · 복연승 36\/36 · 삼복승 84\/84 · 삼쌍승 504\/504/);
  } finally { await srv.close(); }
});
