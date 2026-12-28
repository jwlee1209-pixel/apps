'use strict';
// 말 종합평가(마명 하나로): 추정 유전자형·마번 찾기·텔레그램 → 평가 자료 → Word 보고서
//   가짜 서버·자료는 fixtures/horse-site.js (말·사람 이름, 마번, 등급, 지수, 성적은 모두 지어낸 것)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { tempHome, CHROME } = require('./helpers');
const { until } = require('./fakes');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
require('../src/config').load();
const X = require('./fixtures/horse-site');
const horse = require('../src/tools/horse');
const knicks3 = require('../src/tools/knicks3');
const knicks = require('../src/tools/knicks');
const studbook = require('../src/tools/studbook');
const profile = require('../src/tools/profile');
const { setKey, setLogin, ID, PW, posts, clean, docxText, T0, Y, D, KEY, KN, K3_HEAD, SCALE, hits, looks, api } = X;


let tg, cl, site;
test.before(async () => { site = await X.start(); ({ tg, cl } = site); });
test.after(() => site.stop());

test('추정 유전자형 풀이: g+·ag+·a+, 부모로 구한 확률, 실측과 맞는지', () => {
  assert.equal(knicks3.geno('ag+').text, 'GG 25%·AG 50%·AA 25%');
  assert.equal(knicks3.geno('g+').text, 'GG 50%·AG 50%');
  assert.equal(knicks3.geno('A+').text, 'AG 50%·AA 50%');
  assert.equal(knicks3.geno('NA'), null);
  assert.equal(knicks3.geno(''), null);
  for (const [a, b, c] of [['GG', 'GG', 'GG'], ['GG', 'AA', 'AG'], ['AG', 'AG', 'ag+'], ['GG', 'AG', 'g+'], ['AA', 'GA', 'a+'], ['AA', 'AA', 'AA']]) assert.equal(knicks3.cross(a, b).code, c, `${a}×${b}`);
  assert.equal(knicks3.cross('AG', ''), null);
  assert.equal(knicks3.against('AA', knicks3.geno('ag+')).text, '추정 ag+에서 AA가 나올 확률 25%');
  assert.match(knicks3.against('AA', knicks3.geno('g+')).text, /AA가 나올 수 없음/);
  assert.equal(knicks3.against('', knicks3.geno('g+')), null);
  const h = knicks3.sireHead("가짜부마 (0088001) Sample'S Pride계\n체중 530 체고 163 평균우승거리(AWD) 1420 체고유전자형 AG 스피드유전자형 GG 육종가 131(0.91)");
  assert.deepEqual(h, { no: '0088001', line: "Sample's Pride", weight: 530, height: 163, awd: 1420, hgeno: 'AG', mstn: 'GG', bv: 131, acc: 0.91 });
  const e = knicks3.sireHead('빈말 (0088003) \n체중  체고  평균우승거리(AWD)  체고유전자형  스피드유전자형  육종가 ');
  assert.deepEqual([e.no, e.weight, e.awd, e.mstn, e.bv, e.acc], ['0088003', null, null, '', null, null]);
});

test('같은 이름 고르기·도시지 성향·위치 글·주별 조교', () => {
  const X = (hrNo, name, born) => ({ hrNo, name, born: String(born) });
  assert.equal(studbook.pickSame([X('1', '가나', 2020), X('2', '가나다', 2022)], '가나').pick.hrNo, '1');
  assert.equal(studbook.pickSame([X('1', '가나', 1995), X('2', '가나', 2022)], '가나').pick.hrNo, '2');
  assert.equal(studbook.pickSame([X('1', '가나', 2019), X('2', '가나', 2022)], '가나').candidates.length, 2);
  assert.equal(studbook.pickSame([X('1', '가나다', 2019)], '가나').none, true);
  assert.equal(studbook.pickSame([X('1', "Sample'S Pride", 2009)], "SAMPLE'S PRIDE").pick.hrNo, '1');
  assert.equal(horse.dosageLean(4.2, 1.1), '스피드 쪽');
  assert.equal(horse.dosageLean(1.75, 0.36), '스태미나 쪽');
  assert.match(horse.dosageLean(3, 1), /사이/);
  assert.equal(horse.dosageLean(null, null), '');
  assert.equal(horse.topText(7), '상위 7%');
  assert.equal(horse.topText(94), '하위 6%');
  const w = horse.weeks([{ date: T0, min: '20', rider: '관리사' }, { date: D(6), min: '10', rider: '수영' }, { date: D(7), min: '30', rider: '기수' }], [{ date: D(7), c: 2, g: 1, min: 25 }], T0);
  assert.equal(w.length, 4);
  assert.deepEqual([w[0].days, w[0].min, w[0].swim, w[1].days, w[1].min, w[1].c, w[1].g, w[1].gMin], [1, 20, 1, 1, 30, 2, 1, 25]);
});

test('자료끼리 맞춰 보기: 근교계수 6% 이상·도시지 점수가 적음·추정 등급은 낮지만 본마 평가는 높음', () => {
  const base = { stats: { n: 9 }, trn: null, herd: null, kn: null, rank: null, k3: null };
  assert.deepEqual(horse.notes({ ...base, ped: { coi: 7.03, dp: [3, 5, 12, 1, 1] } }), ['근교계수 7.03% — 말혈통정보가 자제하라고 한 6% 이상']);
  assert.match(horse.notes({ ...base, ped: { coi: 0.4, dp: [0, 1, 1, 0, 0] } })[0], /도시지 점수가 모두 더해 2점뿐/);
  const k3 = { foal: { grade: 'C-', n: 12, geno: knicks3.geno('g+') }, similar: [] }, kn = { mstn: 'AA', gebv: '유전체', bv_s: 161.2 };
  const L = horse.notes({ ...base, ped: null, k3, kn, rank: { pctCohort: 4 } });
  assert.match(L[0], /실측 MSTN AA\(장거리\) — 부모 유전자형으로는 AA가 나올 수 없음/);
  assert.match(L[1], /추정은 C-이지만 .*종합육종가 161\.2.*상위 4%/);
  assert.equal(L.length, 2);
});

test('K-NICKS III 1:1 화면 읽기: 값이 빈 칸·결과 없음', () => {
  const pg = (text, row) => ({ text, links: [], tables: row ? [[K3_HEAD.map(h => '\u0001' + h.replace(/<br>/g, '')), row]] : [] });
  const none = knicks3.parseMate(pg('조회 결과가 없습니다'), '88001', '88002');
  assert.equal(none.none, true);
  const k = knicks3.parseMate(pg(`빈말 (0088003) \n체중  체고  평균우승거리(AWD)  체고유전자형  스피드유전자형 GG 육종가 \n${SCALE}`, ['모', '', '', '', '', '', '', 'AG', ...Array(17).fill('')]), '88003', '88004');
  assert.equal(k.foal.mstn, '');
  assert.equal(k.foal.geno.code, 'g+', '화면에 추정값이 없으면 부모 유전자형으로 구함');
  assert.equal(k.foal.n, null);
  assert.equal(k.scale, SCALE);
  assert.equal(k.nickUrl, '');
});

test('마명으로 마번 찾기: 로그인 없는 말 검색 창(EUC-KR 주소) — 결과 표에 없는 말·같은 이름·비슷한 이름', { skip: !CHROME }, async () => {
  const r = await studbook.resolve({ name: '노을별' });
  assert.equal(r.hrNo, '0099002');
  assert.match(r.how, /말혈통정보 말 검색/);
  assert.deepEqual(looks.map(x => x.sex), ["('1')", "('2','3')"], '성별 값은 사이트가 스스로 보내는 두 가지 그대로');
  assert.ok(looks.every(x => x.q === '노을별' && x.one === '1'));
  const two = await studbook.resolve({ name: '쌍둥이별' });
  assert.deepEqual(two.candidates.map(x => x.hrNo), ['0099004', '0099003']);
  const old = await studbook.resolve({ name: '옛이름' });
  assert.equal(old.hrNo, '0099008');
  assert.match(old.how, new RegExp(`같은 이름 2두 가운데 ${Y - 3}년생`));
  const near = await studbook.resolve({ name: '노을' });
  assert.ok(!near.hrNo);
  assert.match(near.error, /이 마명이 없습니다: 노을\. 비슷한 이름: 노을별, 노을별빛\. 이름을 확인하거나 마번/);
  const no = await studbook.resolve({ name: '없는말' });
  assert.match(no.error, /이 마명이 없습니다: 없는말\. 이름을 확인하거나/);
});

test('텔레그램: 마명만 보내면 종합평가 → 말혈통정보·K-NICKS III·결과 표·공공데이터 조교를 모아 Word 보고서', { skip: !CHROME }, async () => {
  assert.equal(knicks.load(Buffer.from(KN.join('\n')), 'k.csv').n, 43);
  await setKey(KEY);
  await setLogin(ID, PW);   // 설정 ⑬에 저장해 둔 것처럼
  hits.length = 0;
  let ask = null, toolOut = '';
  cl.script.push(
    body => { ask = body; return cl.tool('horse_evaluate', { name: '가온마루' })(); },
    body => { const b = body.messages[body.messages.length - 1].content.find(x => x.type === 'tool_result'); toolOut = Array.isArray(b.content) ? b.content.map(x => x.text || '').join('') : String(b.content);
      return cl.tool('horse_report', { horse: '가온마루', summary: '1,600m 안팎에서 오르는 중인 말임\n최근 두 번 1·2착, 속도지수 최대 104', sections: [{ heading: '거리 적성', body: '- 실측 MSTN AA와 1,600m 성적이 같은 방향임' }] })(); },
    cl.reply('가온마루(AA) 종합평가를 보냈습니다.'));
  tg.msg(5551, '가온마루');
  const doc = await until(() => tg.sent.find(x => x.method === 'sendDocument' && /^종합평가_가온마루_\d{8}\.docx$/.test(x.document.name)), 80000, '보고서');
  await until(() => tg.sent.find(x => x.method === 'sendMessage' && /종합평가를 보냈습니다/.test(x.text)), 15000, '마지막 답');
  // 마명만 보냈다는 귀띔
  const said = ask.messages[ask.messages.length - 1].content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  assert.match(said, /‘가온마루’은 K-NICKS 결과 표에 있는 말 이름, 마번 0099001/);
  assert.ok(ask.tools.some(t => t.name === 'horse_evaluate') && ask.tools.some(t => t.name === 'horse_report'));
  // 비서에게 간 자료
  const want = [new RegExp(`\\[말 종합평가 자료\\] 가온마루\\(GAON MARU\\) · 마번 0099001 · 거\\(${Y - 1}-09-04 거세\\) 3세`), /소재 부산경마공원 · 소속 가조교\(부산3조\)/, /MSTN 실측: AA/, /부마 가짜부마\(AG\) × 모마 가짜모마\(AG\)/,
    /3대까지: 1대 가짜부마 \/ 가짜모마 \| 2대 BLINE 1\{C\}/, /도시지: B3 I5 C12 S1 P1 · DI 1\.75 · CD 0\.36 → 스태미나 쪽 · 근교계수 0\.39% · 근친 SAMPLE'S PRIDE 4S X 5D/,
    /종합등급 D · GCV A · 배합등급 B\+\(비슷한 혈통 3두, 유사도 62%\) · 추정 스피드유전자형 ag\+\(GG 25%·AG 50%·AA 25%\) · 자마 체고 16\.3H · 자마 체중 507kg/, /등급 비율\(화면 설명\): A\(상위 5%\)/,
    /부마 육종가 131\(정확도 0\.91\)·스피드 AG·체고형 AG·평균우승거리 1,420m·Sample's Pride계 \/ 모마 육종가 118\(정확도 0\.72\)/, /\[이 말\] 가온마루\(AA\)/, /하늘결\(GG\)/, /나래솔\(미확인\)/,
    /종합육종가 158\.4/, new RegExp(`말혈통정보 육종가\\(본마, ${Y}\\.10 평가\\): 수득상금 단거리 120\\.1\\(정확도 0\\.60\\)·중장거리 131\\.5\\(0\\.61\\)·전체 128\\.0\\(0\\.62\\) / 주파기록 단거리 -1\\.2초`), /1:41\.2/, /1,600m 2전 1-1-0, 평균 1\.5착\/10\.5두, 최고 1:41\.2/, new RegExp(`3세\\(${Y}\\) 2전 1승 RI 2\\.31·CPI 2\\.90·SPR 91·속도지수 평균 101/최대 104`), /착\/10두\(차 0\.3\)/,
    /공공데이터 조교 28일: 12일·360분·구보 24회·습보 4회/, /부경 41두 가운데값: 습보/, /조교검사: .*주행심사 합격 1:03\.0\(주행미합\(신\)\)/, /진료\(최근 1년\): \S+ 우전지 근육통\n/, /\(재입사\)/, /출주 예정: \S+ 부경 5경주 1800m/,
    /조상 성적\(프로필, 전적은 1·2·3위\): 부마 가짜부마 12전\(4\/2\/1\) 평균우승거리 1,550m \/ 모마 가짜모마 14전\(3\/2\/1\) 평균우승거리 1,200m \/ 조부 BLINE 1 20전\(6\/3\/3\)/, /외조부 BLINE 3 15전\(7\/2\/2\) 평균우승거리 1,800m \/ 외조모 누리빛 3전\(0\/0\/2\)/, /부계 1,520m\(5두\), 모계 1,507m\(5두\)/,
    /평균우승거리\(본마\): 1,600m/, /- 부마 가짜부마\(AG\) 미 2009: 외국 12전\(4\/2\/1\)/, /- 모마 가짜모마\(AG\) 한 2012: 국내 14전/, /뛴 형제자매: 별무리/, /거리별 기록\(프로필\): 부산 1,200m 1전 0-0 평균 1:14\.9.* \/ 부산 1,600m 2전 1-1 평균 1:41\.6·최고 1:41\.2·최근 1:41\.2·평균 S1F 14\.0·G3F 38\.5/, /주로상태별: 건조 3전 1-1-0\(승률 33%·복승률 67%·3위 안 67%\)/, /대상경주 등 주요성적: \S+ 가짜특별 1,600m 2착\/11두 1:42\.0/,
    /실측 MSTN AA\(장거리\) — 추정 ag\+에서 AA가 나올 확률 25%/, /부모 조합 추정은 D이지만 본마의 유전체 평가\(종합육종가 158\.4\)는 같은 해 태어난 말 가운데 상위/, /이 말 자신이 들어 있음/, /배합등급의 바탕이 3두뿐/, /출전이 3번뿐/, /\[평가 쓰는 법\]/];
  for (const re of want) assert.match(toolOut, re);
  clean(toolOut, '평가 자료');
  // Word 보고서
  const buf = fs.readFileSync(core.dataPath('reports', doc.document.name)), text = docxText(buf);
  for (const s of ['가온마루(AA) 종합평가', '1. 종합 평가', '오르는 중인 말임', '한눈에 보기', '자료끼리 맞춰 본 것', '5대 혈통표', "SAMPLE'S PRIDE", 'ELINE 32', '{IC}', '도시지·근친', 'B3 I5 C12 S1 P1', '3대 조상의 경주 성적', '외조모의 부', '98,700천원', '12전(4/2/1)', '부계 1,520m(5두) · 모계 1,507m(5두)', '말혈통정보 개별말정보(프로필 포함)', '4. 선대와 후대 성적', '선대의 자마 성적(후대 성적)', '가짜부마(AG)', '1,500전 195승', '형제자매(모마의 자마)', '별무리(미확인)', '외조모마·3대모마 계열의 주요 말', '5. K-NICKS III 교배프로그램(부마×모마)', '유전자조합등급(GCV)', 'GG 25%·AG 50%·AA 25%',
    '혈통이 비슷한 말들의 성적', '하늘결(GG)', '나래솔(미확인)', '6. 본마 유전 평가', 'K-NICKS 결과 표', '158.4(정확도 0.810)', '말혈통정보 육종가', '131.5(0.61)', '-2.5초(0.66)', '유전체육종가(BayesB)', '155.5', '7. 경주 성적', '1:41.2', '거리별 기록', '부경 1,600m', '38.5', '25.7', '주로상태·등급별', '건조', '700', '대상경주 등 주요성적', '가짜특별', '연령별 지수', '2.31', '8. 조교', '부경 경주마와 비교(28일)', '조교 일지(공공데이터', '관리사', '조교검사', '우전지 근육통', '소재 변동', '재입사', '분석 의견', '거리 적성', '같은 방향임'])
    assert.ok(text.includes(s), `보고서에 ‘${s}’ 없음`);
  assert.ok(!text.includes('구내염'), '1년 넘은 진료는 뺌');
  clean(text, '보고서');
  // 표는 마명 가나다순
  const names = ['가온마루(AA)', '나래솔(미확인)', '하늘결(GG)'].map(n => text.lastIndexOf(n));
  assert.ok(names[0] < names[1] && names[1] < names[2]);
  // 부경 말이라 부경(meet=3) 조교만 받음
  assert.ok(api.length >= 28 && api.every(a => a.meet === '3' && a.key === KEY));
  // 프로필은 통합 로그인 화면을 거쳐 저장된 아이디·비밀번호로 스스로 로그인해 읽음(한 번만), 마번을 이미 알므로 로그인 검색은 하지 않음
  assert.deepEqual(posts, [{ ok: true }]);
  assert.ok(hits.some(h => /s_hr_profile_all\.jsp\?mabun=0099001/.test(h)) && !hits.some(h => /s_hr_profile2|s_hr_profile\.jsp|stud_s_mapil/.test(h)));
  for (const t of [toolOut, text, JSON.stringify(ask)]) assert.ok(!t.includes(PW) && !t.includes(ID), '아이디·비밀번호가 새지 않음');
  assert.ok(hits.some(h => /s_sire_simul2\.jsp\?hr_type=1:1&hr_name=0088001&m_hr_name=0088002/.test(h)));
  assert.ok(hits.some(h => /s_sire_simul_nick\.jsp.*&linecount=100/.test(h)));
  assert.equal(horse.lastEvaluation('GAON MARU').horse.hrNo, '0099001');
  assert.equal(horse.lastEvaluation('0099001').horse.name, '가온마루');
  assert.equal(horse.lastEvaluation('다른말'), null);
});

test('프로필 표 읽기: 조상 전적 모양(국내 천원·미출전·상금이나 거리 없음), 3대 혈통표가 다른 모양이면 버림', () => {
  const a = t => { const x = profile.ancestor(t, '조부'); return [x.name, x.born, x.n, x.w, x.p2, x.p3, x.prize, x.awd]; };
  assert.deepEqual(a('가짜부마 (미) 2009 12전(4/2/1) 345,600 USD 1550m'), ['가짜부마', '2009', 12, 4, 2, 1, '345,600 USD', 1550]);
  assert.deepEqual(a('누리빛 (한) 2010 14전(3/2/1) 98,700천원 1200m'), ['누리빛', '2010', 14, 3, 2, 1, '98,700천원', 1200]);
  assert.deepEqual(a('SAMPLE (ARG) 1996 11전(3/2/1) 45,230 1458m'), ['SAMPLE', '1996', 11, 3, 2, 1, '45,230', 1458]);
  assert.deepEqual(a('SAMPLE (USA) 1995 5전(1/0/0) 1200m'), ['SAMPLE', '1995', 5, 1, 0, 0, '', 1200]);
  assert.deepEqual(a('SAMPLE () 1977 2전(0/0/0)'), ['SAMPLE', '1977', 2, 0, 0, 0, '', null]);
  assert.deepEqual(a('SAMPLE (USA) 1990 미출전'), ['SAMPLE', '1990', 0, null, null, null, '', null]);
  assert.equal(profile.ancestor('SAMPLE (USA) 1990 새 모양 5', '조부').rest, '새 모양 5');
  assert.equal(horse.recOf(profile.ancestor('SAMPLE (USA) 1990 새 모양 5', '조부')), '새 모양 5');
  assert.deepEqual([profile.secs('0:14.4'), profile.secs('1:17'), profile.secs('2:08.5'), profile.secs('')], [14.4, 77, 128.5, null]);
  assert.deepEqual([profile.clock(77), profile.clock(128.5), profile.clock(14.4), profile.clock(null)], ['1:17.0', '2:08.5', '14.4', '']);
  const help = { rowsOf: studbook.rowsOf, pairsOf: studbook.pairsOf, norm: s => String(s).replace(/^\u0001/, '').replace(/\s+/g, ''), val: s => String(s).replace(/^\u0001/, '').trim() };
  const p = profile.parseProfile({ tables: [[['\u00011대', '\u00012대', '\u00013대'], ['가 (미) 2000', '나 (미) 1990']], [['\u0001모르는 표'], ['1']]] }, help);
  assert.deepEqual([p.anc, p.home, p.abroad, p.foals], [null, null, null, null]);
  // 씨수말: 연도별 표의 ‘계’ 줄, 주요자마는 사이트가 고른 일부라 전체로 말하지 않음
  const T = (...rows) => rows.map((r, i) => (i ? r : r.map(x => '\u0001' + x)));
  const s = profile.parseProfile({ tables: [
    T(['연도', '생산두수', '출전두수', '우승두수', '출전', '1위', '2위', '우승거리', '대상우승', '수득상금'], ['2025', '9', '4', '1( 25%)', '20', '2( 10%)', '1( 15%)', '1200', '0', '1,000'], ['계', '30', '12', '6( 50%)', '110', '11( 10%)', '9( 18%)', '1350', '2', '9,000']),
    T(['마명(생년,성별,모마)', '경주성적', '수득상금', '군', '우승거리', '주요경력'], ['가짜자마(20,암,가짜모마)', '12전(3/2/1)', '5,000,000', '3', '1400', "20Sample'S Cup 우승"], ['뛰지않음(24,수,가짜모마)', '', '', '6', '', ''])] }, help).foals;
  assert.deepEqual([s.home.born, s.home.ran, s.home.won, s.home.wonPct, s.home.w, s.home.topPct, s.home.awd, s.home.big], [30, 12, 6, 50, 11, 18, 1350, '2']);
  assert.deepEqual([s.list.all, s.list.mate, s.list.total, s.list.ran, s.list.list[0].name, s.list.list[0].mate, s.list.list[0].best], [false, '모마', 2, 1, '가짜자마', '가짜모마', "20Sample's Cup 우승"]);
});

test('수상·주요 경주 고르기: 해마다 되풀이되는 상은 한 줄로, 넘치면 우승과 상을 먼저 남기고 2·3위를 줄임', () => {
  const x = (year, rank, park, what, cty = '한국') => ({ year, cty, rank, park, what });
  const all = [x('2019', 1, 'Sample Park', 'Sample S. [G1]', '미국'), x('2019', null, '', '챔피언 2세 수말', '미국'), x('2020', 2, 'Sample Park', 'Other S. [G3]', '미국'), x('2022', null, '', '리딩 사이어 2위'), x('2023', null, '', '리딩 사이어'), x('2023', null, '', '리딩 사이어 40위', '미국'), x('2024', null, '', '리딩 사이어 4위')];
  const s = profile.stakesOf(all);
  assert.equal(s.total, 5);
  assert.deepEqual(s.list.map(r => [r.year, r.cty, r.rank, r.what]), [['2019', '미국', 1, 'Sample S. [G1]'], ['2019', '미국', null, '챔피언 2세 수말'], ['2020', '미국', 2, 'Other S. [G3]'], ['2022~2024', '한국', null, '리딩 사이어: 2022 2위·2023·2024 4위'], ['2023', '미국', null, '리딩 사이어 40위']]);
  assert.ok(!profile.stakesOf(all, 4).list.some(r => r.rank === 2));
  assert.equal(all[3].what, '리딩 사이어 2위', '원래 자료는 그대로');
  assert.deepEqual(profile.stakesOf(null), { list: [], total: 0 });
});

test('마명만 보냈는지 알아보기: 결과 표에 똑같은 이름이 있을 때만', () => {
  assert.equal(horse.onlyName('가온마루').hrNo, '0099001');
  for (const s of ['가온마루 어때', '가온', '네', '없는말', '', null]) assert.equal(horse.onlyName(s), null);
});
