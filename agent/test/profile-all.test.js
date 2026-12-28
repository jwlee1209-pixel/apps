'use strict';
// 말혈통정보 프로필 ‘전체’ 화면: 본마 아래로 이어지는 부마·외조부마·모마·외조모마·3대모마의 성적과 후대 성적
//   읽기(손자마 들여쓰기 포함) → 글(이퀴미터 분석·말 정보·종합평가) → Word 보고서, ‘전체’ 화면이 바뀌거나 없을 때
//   가짜 서버·자료는 fixtures/horse-site.js·profile-all.js (말 이름과 숫자는 모두 지어낸 것)
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
require('../src/config').load();
const X = require('./fixtures/horse-site');
const fs = require('fs');
const studbook = require('../src/tools/studbook');
const profile = require('../src/tools/profile');
const horse = require('../src/tools/horse');
const horseReport = require('../src/tools/horse-report');
const equimetre = require('../src/tools/equimetre');
const equimetreReport = require('../src/tools/equimetre-report');
const knicks = require('../src/tools/knicks');
const { setKey, setLogin, ID, PW, KEY, KN, clean, docxText, hits, mode, D, Y } = X;

let site;
test.before(async () => { if (!CHROME) return; site = await X.start(); knicks.load(Buffer.from(KN.join('\n')), 'k.csv'); await setKey(KEY); await setLogin(ID, PW); });
test.after(() => site && site.stop());
const only = async (keys, fn) => { const all = [...horse.KEYS]; horse.KEYS.splice(0, all.length, ...keys); try { return await fn(); } finally { horse.KEYS.splice(0, horse.KEYS.length, ...all); } };

const H = '\u0001', T = (...rows) => ({ rows: rows.map((r, i) => (i ? r : r.map(x => H + x))) }), kv = (...p) => ({ rows: [p.map((x, i) => (i % 2 ? x : H + x))] });
const help = { rowsOf: studbook.rowsOf, pairsOf: studbook.pairsOf, norm: s => String(s).replace(/^\u0001/, '').replace(/\s+/g, ''), val: s => String(s).replace(/^\u0001/, '').trim() };
const kinOf = secs => profile.parseProfile({ secs: [{ title: '', tables: [] }, ...secs] }, help).kin;

test('선대 표 읽기: 주요성적 글·수상·손자마 깊이·‘위와 같음’·‘생산 2두 미출전’', () => {
  const [a] = kinOf([{ title: '부 마 : SAMPLE () 2001', tables: [T(['경주성적', '특이사항'],
    ["Gaon S. [G1] ($2,000,000 G)·Gaon S. [G1] ($2,000,000 G)·Byeol S. [L] 100,000 우승 Haneul H. (Div 1) (9,000--9,988--1,997)·Nara S. [Lr] ($80,000 A) 2위 Baram S. [G2] 175,000 3위", '한국 리딩 사이어 2회·한국 리딩 사이어(2세마) 3위 2회·미국 리딩 사이어 41 위 1회·미국 리딩 사이어(Aei) 5위 1.03 1회·미국 챔피언 2세 수말 1회'])] }]);
  assert.deepEqual([a.role, a.dam, a.name, a.cty, a.born], ['부마', false, 'SAMPLE', '', '2001']);
  assert.deepEqual(a.note.races, [{ rank: 1, list: ['Gaon S. [G1](2번)', 'Byeol S. [L]'] }, { rank: 2, list: ['Haneul H. (Div 1)', 'Nara S. [Lr]'] }, { rank: 3, list: ['Baram S. [G2]'] }]);
  assert.deepEqual(a.note.awards.map(x => [x.what, x.rank, x.times]), [['한국 리딩 사이어', null, 2], ['미국 챔피언 2세 수말', null, 1], ['한국 리딩 사이어(2세마)', 3, 2], ['미국 리딩 사이어(Aei)', 5, 1]], '5위 밖은 뺌');
  // 모마의 자마: 손자마는 형제자매가 아니고, 본마(위와 같음)와 뛰지 않은 말은 뺌
  const [m, g] = kinOf([{ title: '모 마 : 가모 (한) 2010', tables: [{ ...T(['마 명(생년,성별,부마)', '경주성적', '수득상금', '군', '우승거리', '주요경력'], ['가말(20,수,나부)', '9전(2/1/0)', '50,000,000', '4', '1200', ''], ['나말(22,암,나부)', '5전(1/0/0)', '9,000,000', '6', '1000', ''], ['본마(21,수,다부)', '위와 같음', '', '', '', ''], ['다말(23,암,다부)', '', '', '', '', '']), depth: [0, 0, 1, 0, 0] }] },
    { title: '외조모마 : 나모 (한) 2001', tables: [{ rows: [[H + '생산', '2두', '미출전']] }] }]);
  assert.deepEqual(profile.siblings(m).map(k => [k.name, k.born, k.n, k.w, k.at]), [['가말', '2020', 9, 2, '국내']]);
  assert.deepEqual([m.kids.home.length, m.foals.list.total, m.foals.list.ran], [2, 3, 1]);
  assert.deepEqual([m.dam, g.role, g.foals], [true, '외조모마', null]);
  // 주요 말: 대상경주 입상이 먼저, 없으면 3승 이상
  const L = (...r) => [{ title: '3대모마 : 다모 () 1990', tables: [{ ...T(['마명(생년,성별,부마)', '경주성적', '우승거리', '주요성적'], ...r), depth: [0, 0, 1, 2] }] }];
  assert.deepEqual(profile.notable(kinOf(L(['A (05,암,Z)', '20전(9/1/1) 1,000USD', '1200', ''], ['B (06,수,Z)', '9전(1/1/0) 2,000USD', '1400', 'X S. [G3] (T) Usa (200,000--200,000--9,000) 2위'], ['C (07,수,Z)', '4전(1/0/0) 0NZD', '1000', 'Y S. (30,000--32,000--19,000) 우승']))[0]).map(k => [k.name, k.depth, k.prize, k.best]),
    [['C', 2, '', 'Y S. 우승'], ['B', 1, '2,000 USD', 'X S. [G3] (T) Usa 2위']]);
  assert.deepEqual(profile.notable(kinOf(L(['A (05,암,Z)', '20전(3/1/1) 1,000USD', '1200', ''], ['B (06,수,Z)', '9전(2/1/0) 2,000USD', '1400', '']))[0]).map(k => k.name), ['A']);
});

test('선대 글: 출전이 적은 칸은 빼고, 자마가 본마뿐이면 밝히고, 자료가 없으면 줄이 없음', () => {
  const line = (k, n, w, p) => [k, '9', '3(33%)', String(n), `5(${w}%)`, `5(${p}%)`, '1,000', '1,000', '1,000'], head = ['거리', '출전두수', '우승두수', '출 전', '1위', '2위', '수득상금', '자마당 상금', '출전당 상금'];
  const years = (b, r) => T(['연도', '생산두수', '출전두수', '우승두수', '출 전', '1위', '2위', '군 별', '대상우승', '우승거리', '수득상금'], ['계', String(b), String(r), '1(100%)', '28', '1(4%)', '2(11%)', '', '0', '1400', '1,000']);
  const kin = kinOf([{ title: '부 마 : 가부 (호) 2012', tables: [years(1, 1), T(head, line('1200', 30, 10, 20), line('1400', 29, 40, 60))] }, { title: '외조부마 : 나부 () 1990', tables: [years(1, 1)] }, { title: '모 마 : 가모 () 2008', tables: [kv('경주성적', '', '수득상금', '', '블랙타입', '', '평균우승거리', '')] }]);
  const t = profile.kinLines(kin, { mstn: (n, b, role) => (role === '부마' ? 'AA' : ''), anc: [{ pos: '모마', n: 0 }, { pos: '외조부', n: 7, w: 1, p2: 2, p3: 0 }] }).join('\n');
  assert.match(t, /- 부마 가부\(AA\) 호 2012: 경주 기록 없음\n {2}국내 자마\(본마뿐\): 생산 1·출전 1·우승 1두\(100%\), 28전 1승\(4·11%\), 평균우승거리 1,400m\n {2}국내 자마 나눠 보기: 거리별 1,200m 10·20%\(30전\)\n/);
  assert.match(t, /- 외조부마 나부 1990: 7전\(1\/2\/0\)\n {2}국내 자마: 생산 1/, '외조부의 한 마리는 본마가 아님');
  assert.match(t, /- 모마 가모 2008: 미출전$/);
  assert.ok(!/1,400m 40/.test(t) && !/undefined|NaN|null/.test(t), t);
  assert.deepEqual([profile.kinLines([]), profile.kinLines(null)], [[], []]);
});

test('‘전체’ 화면을 열어 선대 다섯을 읽고, 이퀴미터 분석·말 정보 요약과 두 보고서에 넣음', { skip: !CHROME }, async () => {
  const h = await studbook.collect('0099001', ['majuck', 'blood', 'profile']), P = h.data.profile;
  assert.ok(hits.some(u => /s_hr_profile_all\.jsp\?mabun=0099001/.test(u)) && !hits.some(u => /s_hr_profile\.jsp/.test(u)), '‘전체’ 화면 하나만 엶');
  assert.deepEqual(P.kin.map(k => `${k.role} ${k.name}`), ['부마 가짜부마', '외조부마 BLINE 3', '모마 가짜모마', '외조모마 누리빛', '3대모마 CLINE 8']);
  assert.deepEqual([P.home.rec, P.anc.length, P.foals, P.part], ['3전(1/1/0/0/0)', 14, null, undefined], '본마 부분은 그대로');
  const [s, bs, d, gd, g3] = P.kin, f = s.foals;
  assert.deepEqual([f.home.born, f.home.ran, f.home.won, f.home.n, f.home.wPct, f.home.topPct, f.home.awd], [90, 60, 36, 700, 12, 23, 1350]);
  assert.deepEqual(f.dist.map(x => [x.k, x.n, x.wPct, x.topPct]), [['1200m', 300, 10, 21], ['1600m', 260, 16, 29], ['1800m', 100, 10, 19], ['2000m', 6, 33, 50]]);
  assert.deepEqual([f.age.map(x => x.k), f.track.map(x => x.k), f.grade[0].ran, f.abroad.ran, bs.foals.bms.big], [['2세', '3세', '4세', '5세이상'], ['건조', '다습'], 4, 160, '3두(4회)']);
  assert.deepEqual(profile.siblings(d).map(k => k.name), ['하늘결', '별무리'], '손자마(잔별)와 본마는 형제자매가 아님');
  assert.deepEqual([gd.kids.home.map(k => k.name), g3.kids.abroad.map(k => [k.name, k.depth, k.prize])], [['두루미', '한들'], [['Alpha Sample', 0, '41,000 USD'], ['Beta Sample', 1, '250,000 USD'], ['Gamma Sample', 2, '']]]);
  // 원문 파일에는 선대까지
  const raw = fs.readFileSync(h.file, 'utf8');
  assert.match(raw, /프로필 \(http:\S+s_hr_profile_all\.jsp\?mabun=0099001\)[\s\S]*3대모마 : CLINE 8[\s\S]*Beta Sample/);
  // 비서에게 가는 글(말 정보·이퀴미터 분석)
  const b = studbook.brief(h);
  for (const re of [/- 부마 가짜부마 미 2009: 외국 12전\(4\/2\/1\) · 상금 345,600 USD · 블랙타입 2\/1\/0 · 평균우승거리 1,550m · 모래 10전\(3\/2\/1\) 잔디 2전\(1\/0\/0\) · 우승 Sample's Pride S\. \[G2\], Gaon Derby \[L\]\(2번\), Byeol S\. · 2위 Other S\. \[G1\]/,
    /국내 자마: 생산 90·출전 60·우승 36두\(60%\), 700전 84승\(12·23%\), 평균우승거리 1,350m, 대상경주 우승 2, 1군에서 뛴 자마 4두/, /나눠 보기: 거리별 1,200m 10·21%\(300전\) 1,600m 16·29%\(260전\) 1,800m 10·19%\(100전\) \/ 연령별 2세 16·29%\(80전\)/,
    /외조부로서\(외손자마, 외국\): 생산 88·출전 60/, /- 모마 가짜모마 한 2012: 국내 14전\(3\/2\/1\/2\/0\) · 상금 98,700,000원 · 평균우승거리 1,200m/, new RegExp(`뛴 형제자매: 별무리 ${Y - 6}암 부마 다른부마 12전\\(1/2/1\\) 22,000,000원 5군 평균우승거리 1,000m / 하늘결\\(GG\\) ${Y - 5}수`),
    /주요 말: 두루미 2016수\[자마\] .* 16가짜배\(GⅢ\) 우승/, /주요 말: Beta Sample 2008암\[손자마\] 부마 Other Line 9전\(2\/0\/1\) 250,000 USD 평균우승거리 1,700m Sample's Cup \[G3\] \(T\) Usa 우승/]) assert.match(b, re);
  assert.ok(!/2,000m 33|잔별|undefined|NaN/.test(b), b);
  clean(b, '요약');
  // 이퀴미터 보고서
  const A = { at: Date.now(), horse: { name: '가온마루', hrNo: '0099001', en: 'GAON MARU' }, meet: '부경', me: { id: 'x', datetime: `${D(1)} 06:20`, kind: '브리즈', sum: { max_speed: 61.2 }, sect: [] }, d: {}, crit: {}, kn: null, rank: null, q90: null, trn: null, cmp: { n: 0 }, mine: [], judge: [], files: ['a.pdf'], notes: [],
    sb: { data: h.data, file: h.file, login: [], loginWhy: '', failed: [], facts: studbook.facts(h) } };
  const pack = equimetre.packText(A);
  assert.match(pack, /선대·후대 성적\(프로필 ‘전체’ 화면[\s\S]*3대모마 CLINE 8/);
  assert.match(equimetre.GUIDE, /선대·후대 성적\(프로필 ‘전체’\)/);
  const t = docxText((await equimetreReport.build(A, { summary: '잠정 판정임' })).buf);
  for (const w of ['4. 선대와 후대 성적', '선대의 경주 성적', '외국 12전(4/2/1)', '국내 14전(3/2/1/2/0)', '선대의 주요 경주·수상', '선대의 자마 성적(후대 성적)', '1,500전 195승', '부마·외조부마 자마의 국내 성적(거리·연령·주로별)', '12*', '* 출전 30회 미만', '형제자매(모마의 자마)', '하늘결(GG)', '별무리(미확인)', '9,900만원', '외조모마·3대모마 계열의 주요 말', '3대모마의 손자마', '5. 경주·조교·진료 이력']) assert.ok(t.includes(w), `이퀴미터 보고서에 ‘${w}’ 없음`);
  assert.ok(!t.includes('잔별') && !/undefined|NaN/.test(t));
  assert.ok(t.lastIndexOf('별무리(미확인)') < t.lastIndexOf('하늘결(GG)'), '마명 가나다순');
  clean(pack, '분석 자료'); clean(t, '이퀴미터 보고서');
});

test('‘전체’ 화면의 이름이 바뀌면 단추를 찾아 들어가고, 없어졌으면 본마 부분만 쓰고 그렇다고 알림', { skip: !CHROME }, () => only(['majuck', 'profile'], async () => {
  mode.all = 's_hr_profile_total';
  const n = hits.length, a = await studbook.collect('0099001', ['majuck', 'profile']);
  assert.deepEqual([a.data.profile.kin.length, a.data.profile.part], [5, undefined]);
  const seen = hits.slice(n).map(u => (u.match(/^\/html\/info\/ind\/(s_hr_\w+)\.jsp/) || [])[1]).filter(Boolean);   // 로그인을 거치면 같은 화면을 다시 엶
  assert.deepEqual(seen.filter((x, i) => x !== seen[i - 1]), ['s_hr_profile_all', 's_hr_profile', 's_hr_profile_total']);
  mode.all = '';
  const r = await horse.evaluate({ hr_no: '0099001' }), P = r.A.prof;
  assert.deepEqual([P.kin.length, P.part, P.home.rec], [0, true, '3전(1/1/0/0/0)']);
  assert.match(r.text, /거리별 기록\(프로필\)[\s\S]*\(프로필 ‘전체’ 화면이 열리지 않아 선대와 후대 성적은 빠졌음\.\)/);
  const t = docxText((await horseReport.build(r.A, { summary: '잠정임' })).buf);
  assert.ok(t.includes('프로필 ‘전체’ 화면이 열리지 않아 선대와 후대 성적은 빠졌음') && !t.includes('선대의 자마 성적'));
  mode.all = 's_hr_profile_all';
  // ‘전체’ 화면은 열렸는데 선대가 하나도 없으면 그렇다고 적음(옛 판이 모아 둔 자료처럼 칸 자체가 없으면 말하지 않음)
  assert.deepEqual([profile.kinText({ kin: [] }), profile.kinText({ home: {} }), profile.kinMissing({ kin: [{}] })], [['(프로필 ‘전체’ 화면에 선대 자료가 없었음.)'], [], '']);
}));
