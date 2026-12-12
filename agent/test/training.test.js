'use strict';
// 최신 조교 반영: 가짜 공공데이터(소속조훈련정보) 서버 + 예상기 조교표를 따로 계산해(R 도구 대신) 맞춰 본다
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tempHome, serve, CHROME } = require('./helpers');
tempHome();
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const secrets = require('../src/secrets');
const training = require('../src/tools/training');

const KEY = 'abc+def/ghi==';                 // ‘일반 인증키’ 모양(+ / = 가 들어 있음)
const { _dnum: dnum, _dstr: dstr } = training;
const F = core.kstDate(), FD = dnum(F);      // 예상할 경주일 = 오늘(전날 = 어제까지 자료)
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const r4 = x => Math.round(x * 1e4) / 1e4;

// ── 가짜 조교 원자료(400일): 말 24두, 하루 0~2번 조교
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const H = ['가람별', '나래빛', '다온', '라온힘', '바다빛', '사랑해', '아라', '자람', '차오름', '타오름', '파도', '하늘', '가온', '나린', '다솜', '라희', '마음', '바람', '새벽', '아침', '저녁', '초롱', '마루', '카이'];
const API_NAME = { 파도: '파도(외)' };       // 공공데이터 쪽 이름 끝 표시
const CARD_NAME = { 카이: '[외]카이' };      // 출마표 쪽 이름 앞 표시
const DATA = {}, REC = new Map();
{
  const R = rng(7);
  const pick = a => a[Math.floor(R() * a.length)];
  for (let d = FD - 400; d <= FD - 1; d++) {
    const ds = dstr(d), rows = [];
    H.forEach((h, i) => {
      if (h === '마루' && d >= FD - 40) return;       // 휴양: 최근 40일 조교 없음
      if (R() > 0.8) return;
      const n = R() < 0.18 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const c = pick([0, 1, 1, 1, 2, 2, 3]), g = R() < 0.07 ? (R() < 0.2 ? 2 : 1) : 0;
        const sec = R() < 0.3 ? 30 * (10 + Math.floor(R() * 30)) : 300 + Math.floor(R() * 900);
        const pr = pick(['관', '관', '관', '기', '트', '조', '생']);
        const st = 300 + Math.floor(R() * 300), sp = st + Math.round(sec / 60);
        const hm = x => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
        rows.push({ meetNm: '서울', trDate: ds.replace(/-/g, ''), part: String(1 + (i % 9)), partNo: String(i + 1), hrNo: String(40000 + i), hrNm: API_NAME[h] || h,
          prGubun: pr, prNm: '기승자', run1Cnt: c, run2Cnt: g, stTime: hm(st), spTime: hm(sp), trTerm: sec, chulGubun: '' });
        if (!REC.has(h)) REC.set(h, []);
        REC.get(h).push({ d, c, g, sec, pr, st: hm(st), sp: hm(sp) });
      }
    });
    DATA[ds] = rows;
  }
}
// ── 경주 일정: 예상기 표(경주일 E) · 표 밖 지난 경주 · 첫 출전
const E = [FD - 14, FD - 13, FD - 7, FD - 6];
const SCHED = {};
H.forEach((h, i) => {
  const s = new Set();
  if (i < 16 || h === '카이') {
    const e = h === '카이' ? E[3] : E[i % 4];
    s.add(e);
    for (let k = 1; k <= 2 + (i % 7); k++) s.add(e - k * (21 + (i % 3) * 7));
    if (i === 0) s.add(E[2]);                // 표에 두 번
    if (i === 4) s.add(E[3]);
    if (i === 1 || i === 5) s.add(FD - 3);   // 표 다음, 표 밖 경주(주중)
  } else if (i < 20 || h === '마루') {
    for (let k = 0; k < 4; k++) s.add(FD - (h === '마루' ? 45 : 50) - k * 28);
  }                                          // 저녁·초롱(20·21): 오늘 첫 출전
  SCHED[h] = [...s].sort((a, b) => a - b);
});

// ── R 도구(trn_page.R)를 대신하는 따로 짠 계산
const halfEven = x => { const f = Math.floor(x); return Math.abs(x - f - 0.5) < 1e-9 ? (f % 2 === 0 ? f : f + 1) : Math.round(x); };
const DEF = { g: 'sum', c: 'sum', tm: 'round', td: 'any', j: '기' };
function refBase(h, D, f = DEF) {
  const recs = (REC.get(h) || []).filter(r => r.d < D && r.d >= D - 60);
  const win = k => recs.filter(r => r.d >= D - k);
  if (!win(28).length) return null;
  const cnt = (w, key, how) => how === 'sum' ? w.reduce((s, r) => s + r[key], 0) : how === 'rows' ? w.filter(r => r[key] > 0).length : new Set(w.filter(r => r[key] > 0).map(r => r.d)).size;
  const secs = win(14).reduce((s, r) => s + r.sec, 0);
  const tm = f.tm === 'round' ? halfEven(secs / 60) : f.tm === 'floor' ? Math.floor(secs / 60) : NaN;
  const days = new Set((f.td === 'any' ? win(14) : win(14).filter(r => r.c + r.g > 0)).map(r => r.d)).size;
  const gal = recs.filter(r => r.g > 0).map(r => r.d);
  return [cnt(win(7), 'g', f.g), cnt(win(14), 'g', f.g), cnt(win(28), 'g', f.g), cnt(win(7), 'c', f.c), cnt(win(28), 'c', f.c), tm, days,
    gal.length ? Math.min(60, D - Math.max(...gal)) : 60, cnt(win(28).filter(r => f.j.includes(r.pr)), 'g', f.g)];
}
function refRow(h, D, f = DEF) {
  const b = refBase(h, D, f);
  if (!b) return null;
  const xs = SCHED[h].filter(d => d < D).map(d => refBase(h, d, f) || [0, 0, 0, 0, 0]);
  const mg = xs.length ? xs.reduce((s, x) => s + x[2], 0) / xs.length : null, mc = xs.length ? xs.reduce((s, x) => s + x[4], 0) / xs.length : null;
  return [...b, mg == null ? 0 : r4(b[2] - mg), mc == null ? 0 : r4(b[4] - mc), 0];
}
function table(f = DEF) {
  const d = {};
  for (const e of E) { const t = {}; for (const h of H) if (SCHED[h].includes(e)) { const r = refRow(h, e, f); if (r) t[h] = r; } d[dstr(e)] = t; }
  return { made: `${dstr(FD - 7)} 11:07`, last: dstr(FD - 7), feats: training.FEATS, d };
}

// ── 가짜 예상기: 조교표(TRN) + 엔진(KRA) + 화면
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const wd = ds => WD[new Date(dnum(ds) * 86400000).getUTCDay()];
function modelHtml(T) {
  return `<!doctype html><meta charset=utf-8><title>출마표 예상 S4 v9.9</title>
<textarea id=src></textarea><button id=run>예상하기</button><section id=overview></section><section id=races></section>
<script>
const KRA = (function () {
  const TRN = /*TRN*/${JSON.stringify(T)}/*TRN*/, trnNm = s => String(s || '').replace(/^\\[[^\\]]*\\]\\s*/, '').replace(/\\s+/g, '');
  function analyzeText(text, opt) {
    const hs = [], re = /^\\* (\\S+) (\\d{4}-\\d{2}-\\d{2})\\((.)\\) (\\d+)경주/gm; let m;
    while ((m = re.exec(text))) hs.push({ meet: m[1], date: m[2], no: +m[4], at: m.index });
    return hs.map((h, i) => {
      const seg = text.slice(h.at, i + 1 < hs.length ? hs[i + 1].at : text.length);
      const run = [...seg.matchAll(/^(\\d+) (\\S+) \\(([^)]*,[^)]*)\\)/gm)].map(x => ({ no: +x[1], name: x[2], runs: [{ day: ${FD - 6} }] }));
      const t = TRN.d[h.date];
      return { race: { meet: h.meet, date: h.date, race_no: h.no }, run, modelLabel: t ? 'S4+ 서울 계수 · 조교 반영' : 'S4+ 서울 계수', s4tSet: t ? 'seoul_t' : 'seoul',
        tr: run.map(x => (t && t[trnNm(x.name)]) ? 'T' : '-').join('') };
    });
  }
  return { analyzeText, TRN };
})();
if (typeof module !== 'undefined') module.exports = KRA;
document.getElementById('run').onclick = () => {
  const r = KRA.analyzeText(document.getElementById('src').value, {});
  document.getElementById('races').innerHTML = r.map(x => '<section class=race><div class=rmeta>' + x.race.meet + ' ' + x.race.date + ' ' + x.race.race_no + 'R · ' + x.modelLabel + ' · ' + x.tr + '</div></section>').join('');
};
</script>`;
}
const T0 = table();
const MODEL = { name: '출마표_예상_S4_v9.9_20991231.html', path: core.dataPath('models', '출마표_예상_S4_v9.9_20991231.html') };
fs.mkdirSync(path.dirname(MODEL.path), { recursive: true });
fs.writeFileSync(MODEL.path, modelHtml(T0));
// 출마표 글(출전마분석정보 모양: 머리말 + 최근 10회 성적의 말 줄)
const CARD = `==================== ${F} (${wd(F)}) 서울 1경주 ====================\n출전마 분석정보 내역\n* 서울 ${F}(${wd(F)}) 1경주 국6 1200m 별정A\n경주성적\n번호\t마명\n최근 10회 성적\n` +
  H.map((h, i) => `${i + 1} ${CARD_NAME[h] || h} (한, 4, 5월생, 수)`).join('\n') + '\n';
const LIST = [{ date: F, run: H.map((h, i) => ({ name: CARD_NAME[h] || h, no: i + 1, runs: SCHED[h].filter(d => d < FD) })) }];

let srv, calls = [], keysSeen = new Set();
test.before(async () => {
  srv = await serve((req, res) => {
    const u = new URL(req.url, 'http://x');
    calls.push(u.searchParams.get('tr_date'));
    keysSeen.add(u.searchParams.get('serviceKey'));
    if (u.pathname !== '/B551015/API49/dalyTrngDtlInfo') { res.writeHead(404); return res.end('API not found'); }
    if (u.searchParams.get('serviceKey') !== KEY) {
      res.writeHead(200, { 'content-type': 'text/xml' });
      return res.end('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>');
    }
    const t = u.searchParams.get('tr_date'), ds = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
    const all = DATA[ds] || [], per = Math.min(+u.searchParams.get('numOfRows'), 10), pg = +u.searchParams.get('pageNo');   // 서버가 한 쪽을 10건으로 줄여 보내도 끝까지
    const items = all.slice((pg - 1) * per, pg * per);
    const body = !all.length ? { response: { header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } } }
      : { response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: items.length === 1 ? { item: items[0] } : items.length ? { item: items } : '', numOfRows: per, pageNo: pg, totalCount: all.length } } };
    res.writeHead(200, { 'content-type': 'application/json;charset=UTF-8' });
    res.end(JSON.stringify(body));
  });
  config.update({ endpoints: { kraTraining: `${srv.url}/B551015/API49/dalyTrngDtlInfo`, kraTrainingPaceMs: 0 } });
  await secrets.load();
});
test.after(async () => { if (CHROME) await require('../src/tools/browser').shutdown(true); srv.srv.closeAllConnections(); srv.srv.close(); });

test('응답 읽기: 한 건(객체)·없음(빈 글자·03)·XML 오류', () => {
  assert.equal(training.parse(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: { item: { hrNm: '가' } }, totalCount: 1 } } }), 200).items.length, 1);
  assert.deepEqual(training.parse(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: '', totalCount: 0 } } }), 200).items, []);
  assert.deepEqual(training.parse(JSON.stringify({ response: { header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } } }), 200).items, []);
  assert.throws(() => training.parse('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>', 200), e => e.fatal && /인증키/.test(e.message));
  assert.throws(() => training.parse('Unauthorized', 401), e => e.fatal && /활용신청/.test(e.message));
  assert.throws(() => training.parse('{"response":{"header":{"resultCode":"22","resultMsg":"LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR"}}}', 200), /한도/);
  const x = training.parse('<response><header><resultCode>00</resultCode></header><body><items><item><hrNm>나</hrNm><run2Cnt>1</run2Cnt></item></items><totalCount>1</totalCount></body></response>', 200);
  assert.equal(x.items[0].hrNm, '나');
  assert.equal(training.denom(-0.4615, 2.2308), 13);
  assert.equal(training.denom(0, 0), 0);
});

test('출마표 글에서 서울 출전마 이름 읽기(엔진 없을 때)', () => {
  const m = training.seoulRunners(null, CARD + `* 부경 ${F}(${wd(F)}) 2경주 국6 1200m\n최근 10회 성적\n1 부경말 (한, 3, 2월생, 암)\n`);
  assert.deepEqual([...m.keys()], [F]);
  assert.equal(m.get(F).size, 24);
  assert.ok(m.get(F).has('카이'), '[외] 표시는 빼고');
});

test('인증키가 없으면 조교 없이 계산하고 알림', async () => {
  const r = await training.prepare(CARD, [MODEL], { runners: async () => LIST });
  assert.deepEqual(r.paths, {});
  assert.match(r.note, new RegExp(`예상기 조교표가 ${md(T0.last)}까지라 서울 ${md(F)} 경주는 조교 없이 계산했습니다 — 설정 ⑧에 공공데이터포털 인증키`));
  assert.equal(calls.length, 0);
});

test('잘못된 인증키는 바로 멈춤(여러 날 계속 부르지 않음)', async () => {
  await secrets.set({ dataGoKey: 'wrong-key' });
  await assert.rejects(training.check([MODEL]), /인증키가 맞지 않거나/);
  assert.equal(calls.length, 1);
  calls = [];
});

test('조교 자료 확인: 예상기 조교표를 다시 계산해 모두 맞고 기본 셈을 고름', async () => {
  await secrets.set({ dataGoKey: encodeURIComponent(KEY) });   // Encoding 키를 넣어도 한 번만 풀어 씀
  const r = await training.check([MODEL]);
  assert.ok(r.pass, r.text);
  assert.deepEqual(r.dates, [dstr(FD - 13), dstr(FD - 7)], '표를 만든 날 오전 자료로 만든 표(전날 = 만든 날)는 빼고 견줌');
  assert.deepEqual(r.defs, DEF);
  assert.ok(r.rates.every(x => x === 1), r.text);
  assert.equal(r.found, r.total);
  assert.ok(Array.isArray(r.rErr) && r.rErr.length === 3, '평소 대비(근사) 오차도 보고');
  assert.match(r.text, /일치율: 습보 7일 100%/);
  assert.match(r.text, /→ 맞음/);
  assert.deepEqual([...keysSeen].filter(k => k !== 'wrong-key'), [KEY]);
  const days = new Set(calls).size;
  assert.equal(days, 66, '마지막 습보(60일)를 세려고 견줄 날 60일 전부터');
  assert.ok(calls.length > days * 2, '한 쪽 10건씩 끝까지 받음');
  const n = calls.length;
  const again = await training.check([MODEL]);
  assert.ok(again.pass);
  assert.equal(calls.length, n, '받아 둔 날은 다시 받지 않음');
  const st = training.status();
  assert.equal(st.key, true); assert.equal(st.check.pass, true); assert.ok(st.calls >= n);
});

test('다른 셈 방식(조교 수·버림·구보 한 날·기수+트랙라이더)도 골라냄', () => {
  const V = { g: 'rows', c: 'days', tm: 'floor', td: 'run', j: '기트' };
  const T = table(V);
  const dates = [dstr(FD - 13), dstr(FD - 7)];
  const idx = training.index(dstr(FD - 73), dstr(FD - 8));
  const ev = training.evaluate(T, dates, idx);
  assert.deepEqual(ev.defs, V);
  assert.ok(ev.rates.every(x => x === 1), JSON.stringify(ev.rates));
});

test('예상 전: 예상기 조교표에 없는 오늘 경주를 채운 사본', async () => {
  const n0 = calls.length;
  const r = await training.prepare(CARD, [MODEL], { runners: async () => LIST });
  const file = r.paths[MODEL.name];
  assert.ok(file && fs.existsSync(file), r.note);
  assert.notEqual(file, MODEL.path, '주인 예상기 파일은 그대로');
  assert.equal(fs.readFileSync(MODEL.path, 'utf8'), modelHtml(T0));
  const T = training.trnOf(fs.readFileSync(file, 'utf8'));
  for (const e of E) assert.deepEqual(T.d[dstr(e)], T0.d[dstr(e)], '예상기 표는 그대로');
  assert.equal(T.last, dstr(FD - 1));
  const got = T.d[F];
  assert.ok(got);
  for (const h of H) {
    const want = refRow(h, FD);
    if (!want) { assert.ok(!got[h], h); continue; }
    assert.deepEqual(got[h].slice(0, 9), want.slice(0, 9), `${h} 9항목`);
    if (h === '저녁' || h === '초롱') assert.deepEqual(got[h].slice(9), [0, 0, 0], `${h} 첫 출전 → 평소 대비 0`);
    else if (['마음', '바람', '새벽', '아침'].includes(h)) assert.deepEqual(got[h].slice(9, 11), [0, 0], `${h} 표에도 없고 지난 경주 조교도 못 받음 → 0(근사)`);
    else {
      assert.ok(Math.abs(got[h][9] - want[9]) < 0.002 && Math.abs(got[h][10] - want[10]) < 0.002, `${h} 평소 대비 ${got[h].slice(9)} vs ${want.slice(9)}`);
    }
  }
  assert.ok(got['카이'] && got['파도'], '[외]·(외) 표시가 달라도 같은 말');
  assert.ok(!got['마루']);
  assert.match(r.note, new RegExp(`조교: 서울 ${md(F)} 24두 중 23두에 전날까지의 일별 조교\\(공공데이터\\)를 넣어 ‘조교 반영’ 계수로 계산했습니다`));
  assert.match(r.note, /최근 28일 조교 기록이 없는 1두\(\(23\)마루\)는 ‘조교 기록 없음’으로 계산됐습니다/);
  assert.equal(new Set(calls.slice(n0)).size, 7, '견줄 때 받은 날은 다시 받지 않고 그 뒤 7일만');
  // 다시 해도 받지 않음
  const n1 = calls.length;
  const r2 = await training.prepare(CARD, [MODEL], { runners: async () => LIST });
  assert.equal(calls.length, n1);
  assert.equal(r2.paths[MODEL.name], file);
});

test('조교표가 든 예상기가 둘이면 둘 다 채움(받아 둔 자료로)', async () => {
  const C = { name: '출마표_예상_C_v9.9.html', path: core.dataPath('models', '출마표_예상_C_v9.9.html') };
  fs.writeFileSync(C.path, modelHtml(T0).replace('S4 v9.9', 'C v9.9'));
  const n = calls.length;
  const r = await training.prepare(CARD, [C, MODEL], { runners: async () => LIST });
  assert.ok(r.paths[C.name] && r.paths[MODEL.name]);
  assert.notEqual(r.paths[C.name], r.paths[MODEL.name]);
  assert.match(r.note, /^조교: \(출마표_예상_C\) 서울 .+ \/ \(출마표_예상_S4\) 서울 /);
  assert.equal(calls.length, n);
  fs.unlinkSync(C.path);
});

test('전날 조교 자료가 아직 없으면 그날은 조교 없이', async () => {
  const T2 = dstr(FD + 1);
  const card = CARD.replaceAll(F, T2).replaceAll(`(${wd(F)})`, `(${wd(T2)})`);
  const r = await training.prepare(card, [MODEL], { runners: async () => [{ date: T2, run: LIST[0].run }] });
  assert.deepEqual(r.paths, {});
  assert.match(r.note, new RegExp(`조교: 서울 ${md(T2)}\\(전날\\(${md(F)}\\) 조교(가 아직 끝나지 않아| 자료가 아직 올라오지 않아)\\) 조교 없이 계산했습니다`));
});

test('하루 호출 한도에 닿으면 멈춤', async () => {
  config.update({ endpoints: { kraTrainingLimit: training.status().calls } });
  await assert.rejects(training.fetchDay(dstr(FD - 300)), /멈췄습니다/);
  config.update({ endpoints: { kraTrainingLimit: 0 } });
});

test('브라우저: 예상기 엔진으로 출전마를 읽고, 조교 넣은 사본으로 계산', { skip: !CHROME }, async () => {
  const race = require('../src/tools/race');
  const list = await race._readRunners(MODEL, CARD);
  assert.equal(list.length, 1);
  assert.equal(list[0].date, F);
  assert.equal(list[0].run.length, 24);
  assert.deepEqual(list[0].run[23], { name: '[외]카이', no: 24, runs: [FD - 6] });
  const r = await training.prepare(CARD, [MODEL], { runners: m => race._readRunners(m, CARD) });
  const on = await race._runModel({ name: MODEL.name, path: r.paths[MODEL.name] }, CARD);
  assert.match(on.races[0].title, /조교 반영 · T{22}-T/, '마루만 조교표에 없음');
  const off = await race._runModel(MODEL, CARD);
  assert.match(off.races[0].title, /S4\+ 서울 계수 · -{24}/);
});
