'use strict';
// 말 종합평가 — 마명(또는 마번) 하나로
// ① 말혈통정보 개별말정보: 마적사항·경주성적·연령별성적·조교내역·조교검사·진료·소재·육종가·혈통표(5대·도시지·근친),
//    프로필(3대 조상 성적·거리별 기록·주로상태별·외국 성적·자마 성적 — 로그인이 필요해 설정 ⑬에 저장한 정보로 자동 로그인, 안 되면 빼고 까닭을 적음)
// ② 교배정보 > K-NICKS III 교배프로그램 1:1(부마×모마): 추정 스피드유전자형·종합등급·GCV·배합등급·도시지·자마 체고·체중, 혈통이 비슷한 말들의 성적
// ③ K-NICKS 결과 표(주인이 넣은 것)의 본마 평가, ④ 공공데이터 일별 조교(그 말의 경마장), ⑤ 이퀴미터 측정 모음에 있으면 그 측정
// 을 모아 비서(Claude)에게 넘기고, 비서가 쓴 평가 글로 Word 보고서(horse-report.js)를 만든다.
const fs = require('fs');
const path = require('path');
const studbook = require('./studbook');
const knicks = require('./knicks');
const knicks3 = require('./knicks3');
const training = require('./training');
const equimetre = require('./equimetre');
const profile = require('./profile');
const { readJson, writeJson, kstDate, log, note } = require('../core');

const KEYS = ['majuck', 'race', 'age', 'train', 'test', 'clinic', 'tame', 'place', 'bv', 'blood', 'entry', 'profile'];
const LAST = () => path.join(studbook.DIR(), 'eval.json');
const LAST_MAX = 12;
const TRAIN_DAYS = 28;
const MEET_NO = { 서울: 1, 제주: 2, 부경: 3 };
const RIDER = { 조: '조교사', 관: '관리사', 기: '기수', 생: '교육생', 트: '트랙라이더' };

const num = v => { const m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
const ko = n => Number(n).toLocaleString('ko-KR');
const dayNo = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 86400e3);
const gap = (a, b) => dayNo(b) - dayNo(a);
const plus = (s, n) => new Date((dayNo(s) + n) * 86400e3).toISOString().slice(0, 10);
const r1 = x => Math.round(x * 10) / 10;
const uniq = a => [...new Set(a)];
const topText = p => (p == null ? '' : p <= 50 ? `상위 ${p}%` : `하위 ${Math.max(1, 100 - p)}%`);

// ── 경주성적
const yy = s => (/^\d{2}-\d{2}-\d{2}$/.test(s || '') ? '20' + s : '');
function raceList(rows) {
  return (rows || []).filter(r => yy(r.date)).map(r => ({ date: yy(r.date), park: r.park || '', no: r.no || '', name: r.name || '', dist: num(r.dist), grade: r.grade || '',
    rank: /^\d+$/.test(String(r.rank || '').trim()) ? +r.rank : null, rankText: String(r.rank || '').trim(), runners: num(r.runners), margin: String(r.margin || '').replace(/^\./, '0.'), time: r.time || '', sec: equimetre.secs(r.time),
    s1f: r.s1f || '', g3f: r.g3f || '', g1f: r.g1f || '', track: r.track || '', wt: r.wt || '', body: num(r.body) })).sort((a, b) => b.date.localeCompare(a.date));
}
function raceStats(R) {
  const by = new Map();
  for (const r of R) if (r.dist) { if (!by.has(r.dist)) by.set(r.dist, []); by.get(r.dist).push(r); }
  const cnt = (v, k) => v.filter(r => r.rank === k).length;
  const dist = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([d, v]) => {
    const best = v.filter(r => r.sec).sort((a, b) => a.sec - b.sec)[0], f = v.filter(r => r.rank && r.runners);
    return { dist: d, n: v.length, w: cnt(v, 1), p2: cnt(v, 2), p3: cnt(v, 3), best: best ? best.time : '', bestDate: best ? best.date : '', avg: f.length ? r1(f.reduce((a, r) => a + r.rank, 0) / f.length) : null, field: f.length ? r1(f.reduce((a, r) => a + r.runners, 0) / f.length) : null };
  });
  const w = R.slice(0, 10).map(r => r.body).filter(Boolean);
  return { n: R.length, w: cnt(R, 1), p2: cnt(R, 2), p3: cnt(R, 3), dist, recent: R.slice(0, 5).map(r => (r.rank ? `${r.rank}착/${r.runners || '-'}두` : r.rankText || '-')),
    body: w.length ? { last: w[0], min: Math.min(...w), max: Math.max(...w) } : null, last: R.length ? R[0].date : '' };
}

// ── 조교: 말혈통정보(시간·기승자·수영)와 공공데이터(구보·습보)를 최근 4주로 나란히
function weeks(train, trnLog, at) {
  const out = [];
  for (let k = 0; k < TRAIN_DAYS / 7; k++) {
    const to = plus(at, -7 * k), from = plus(to, -6);
    const T = (train || []).filter(r => r.date >= from && r.date <= to), ride = T.filter(r => !/수영/.test(r.rider || ''));
    const G = (trnLog || []).filter(r => r.date >= from && r.date <= to);
    out.push({ from, to, days: uniq(ride.map(r => r.date)).length, min: ride.reduce((a, r) => a + (parseInt(r.min, 10) || 0), 0), swim: T.length - ride.length,
      gDays: uniq(G.map(r => r.date)).length, gMin: G.reduce((a, r) => a + r.min, 0), c: G.reduce((a, r) => a + r.c, 0), g: G.reduce((a, r) => a + r.g, 0) });
  }
  return out;
}
const ridersText = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${RIDER[k] || k} ${v}회`).join('·');

// ── 말혈통정보 육종가 탭(공개, 한 해 두 번 평가): 가장 새 기준년월 두 번치. 수득상금은 평균 100·표준편차 20(클수록), 주파기록은 집단 평균 대비 초(낮을수록 우수)
const EBV_KIND = ['수득상금', '주파기록'];
function ebvOf(rows) {
  const yms = uniq((rows || []).map(r => r.ym)).sort().reverse().slice(0, 2);
  return yms.map(ym => ({ ym, rows: EBV_KIND.map(k => rows.find(r => r.ym === ym && r.kind === k)).filter(Boolean) })).filter(x => x.rows.length);
}

// ── 도시지: 말혈통정보 K-NICKS 설명서의 국내 기준(DI 4.0·CD 1.0 이상이면 스피드 쪽)
function dosageLean(di, cd) {
  if (di == null && cd == null) return '';
  const a = di == null ? null : di >= 4, b = cd == null ? null : cd >= 1;
  if (a != null && b != null && a !== b) return '스피드·스태미나 사이(DI와 CD가 엇갈림)';
  return (a == null ? b : a) ? '스피드 쪽' : '스태미나 쪽';
}
const dpText = v => (v && v.length === 5 && v.every(x => x != null) ? ['B', 'I', 'C', 'S', 'P'].map((k, i) => `${k}${v[i]}`).join(' ') : '');

// 이름이 같은 다른 말을 붙이지 않게 생년까지 맞을 때만 MSTN 을 붙인다
const mstnOf = (name, born) => knicks.mstnFinder()(name, born);
// 선대 이름에 붙일 MSTN: K-NICKS 결과 표에 없으면 부마·모마는 K-NICKS III 화면의 값
function kinTag(A) {
  const f = knicks.mstnFinder(), k = A.k3 || {};
  return (name, born, role) => f(name, born) || (role === '부마' && k.sire && k.sire.mstn) || (role === '모마' && k.dam && k.dam.mstn) || '';
}

function meetOf(sb, kn, R, team = '') {
  const place = String((sb.data.majuck || {})['소재지'] || '');
  const of = s => (/서울/.test(s) ? '서울' : /부산|부경|경남|김해/.test(s) ? '부경' : /제주/.test(s) ? '제주' : '');
  return (/경마공원|경마장/.test(place) && of(place)) || of(team) || (/\(\s*\d+\s*조/.test(team) ? '서울' : '') || (kn && MEET_NO[kn.meet] ? kn.meet : '') || of((R[0] || {}).park || '') || '서울';
}

// ── 모으기
async function evaluate({ name, hr_no } = {}, { progress } = {}) {
  const say = async t => { if (progress) { try { await progress(t); } catch {} } };
  const who = await studbook.resolve({ name, hr_no }, knicks.table());
  if (who.candidates) {
    return { ask: true, text: '같은 이름의 말이 여럿입니다. 주인에게 어느 말인지 묻고, 고른 말의 마번(hr_no)으로 다시 부르세요.\n' +
      who.candidates.slice(0, 12).map(x => `- 마번 ${x.hrNo} · ${x.name} · ${x.born ? x.born + '년생' : '생년 모름'} ${x.sex || ''} · ${x.country || ''} · 부마 ${x.sire || '?'} · 모마 ${x.dam || '?'}`).join('\n') };
  }
  if (!who.hrNo) throw new Error(who.error || '마번을 찾지 못했습니다');
  await say(`${who.name || who.hrNo} 자료를 모으는 중입니다(말혈통정보·K-NICKS III·조교 자료, 1분 안팎).`);
  const at = kstDate();
  const sb = await studbook.collect(who.hrNo, KEYS);
  if (!sb.name) throw new Error(`마번 ${who.hrNo} 의 마적사항을 말혈통정보에서 읽지 못했습니다${sb.failed.length ? ` (${sb.failed.join(', ')})` : ''}.`);
  const M = sb.data.majuck || {}, born = String(M['출생일'] || '').slice(0, 10);
  const horse = { name: sb.name, en: sb.nameEn, hrNo: sb.hrNo, how: who.how || '' };
  const facts = studbook.facts(sb, at);
  facts.sex = String(facts.sex || '').replace(/\s*\((\d{4}-\d{2}-\d{2})\)\s*/, '($1 거세)');   // ‘거 (날짜)’
  const A = { at: Date.now(), day: at, horse, facts, ids: sb.ids, file: sb.file, login: sb.login, loginWhy: sb.loginWhy, failed: sb.failed, why: {} };
  // 5대 혈통표
  try {
    A.ped = sb.ids.ped5 ? await studbook.pedigree5(sb.ids.ped5) : null;
    if (!A.ped) A.why.ped = '5대 혈통표 화면을 찾지 못함';
    else if (!A.ped.gens && A.ped.di == null && A.ped.coi == null) { A.ped = null; A.why.ped = '5대 혈통표 화면이 비어 있음'; }
  } catch (e) { A.ped = null; A.why.ped = e.message; }
  // K-NICKS III 1:1
  try {
    if (!sb.ids.sire || !sb.ids.dam) A.why.k3 = '부마·모마 마번이 말혈통정보에 없음';
    else {
      const k = await knicks3.mate(sb.ids.sire, sb.ids.dam);
      if (k.none) A.why.k3 = 'K-NICKS III 에 이 부마×모마 조합 결과가 없음';
      else { k.sire.name = A.facts.sire; k.dam.name = A.facts.dam || k.dam.name; k.similar = k.nickUrl ? (await knicks3.similar(k.nickUrl, { name: horse.name, born })) : []; delete k.nickUrl; A.k3 = k; }
    }
  } catch (e) { A.why.k3 = e.message; }
  const mstnBy = knicks.mstnFinder();
  if (A.k3) for (const x of A.k3.similar) x.mstn = x.self ? '' : mstnBy(x.name, x.born);
  // K-NICKS 결과 표(본마)
  const kn = knicks.find({ hrNo: horse.hrNo, name: '' }) || (mstnOf(horse.name, born) ? knicks.find({ name: horse.name }) : null);
  A.kn = kn; A.rank = knicks.rankOf(kn);
  const by = knicks.birthYear(kn);
  A.q90 = isFinite(by) ? knicks.q90Of(by) : null;
  A.knTable = knicks.status() ? { n: knicks.status().n, asOf: knicks.status().asOf } : null;
  // 경주
  A.races = raceList(sb.data.race);
  A.stats = raceStats(A.races);
  A.ages = (sb.data.age || []).filter((x, i, a) => !(a.length === 2 && /계/.test(x.age)));   // 한 해뿐이면 ‘계’는 같은 줄
  // 조교
  const D = sb.data, tr = (D.train || []).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= at);
  A.meet = meetOf(sb, kn, A.races, A.facts.trainer);
  A.racing = !M['최종용도'] || /경주/.test(M['최종용도']);   // 번식용·승용이면 조교사는 ‘마지막 소속’
  const active = tr.some(r => gap(r.date, at) <= 45);
  A.trainRows = tr.filter(r => gap(r.date, at) < TRAIN_DAYS).map(r => ({ date: r.date, min: r.min, rider: /수영/.test(r.rider || '') ? '수영' : /관리사/.test(r.rider || '') ? '관리사' : /조교사/.test(r.rider || '') ? '조교사' : '기수', swim: r.swim || '' }));
  A.lastTrain = tr.map(r => r.date).sort().pop() || '';
  const meet = MEET_NO[A.meet] || 1;
  if (!active) A.why.trn = '최근 45일 조교 기록이 없음';
  else if (!training.hasKey()) A.why.trn = '공공데이터포털 인증키가 없음(설정 ⑧)';
  else {
    if (training.cachedDays(meet).filter(d => d > plus(at, -TRAIN_DAYS)).length < TRAIN_DAYS - 7) await say(`공공데이터 조교(${A.meet}) ${TRAIN_DAYS}일치를 받는 중입니다(처음에는 1~2분 더 걸립니다).`);
    try { await training.ensure(plus(at, -TRAIN_DAYS - 1), at, meet); } catch (e) { A.why.trn = e.message; log('종합평가: 조교 자료 받기 실패', e.message); }
  }
  if (active) {
    try {
      A.trn = training.horseSummary(horse.name, at, TRAIN_DAYS, meet);
      A.trnLog = training.horseLog(horse.name, at, TRAIN_DAYS, meet);
      A.herd = training.herd(horse.name, at, TRAIN_DAYS, meet);
      if (A.trn && !A.trn.sessions && !A.why.trn) A.why.trn = `공공데이터(${A.meet}) 최근 ${TRAIN_DAYS}일에 이 이름의 조교 기록이 없음`;
    } catch (e) { A.why.trn = e.message; }
  }
  A.weeks = weeks(A.trainRows, A.trnLog, at);
  // 건강·이력
  A.tests = D.test || [];
  A.clinic = (D.clinic || []).filter(c => c.date && gap(c.date, at) >= 0).map(c => ({ date: c.date, name: c.name }));
  const why = s => String(s || '').replace(/^[\s-]+/, '').trim();
  A.places = (D.place || []).map(p => ({ place: p.place, in: p.in, out: p.out, inWhy: why(p.inWhy), outWhy: why(p.outWhy) })).sort((a, b) => String(b.in).localeCompare(String(a.in)));
  A.entry = (D.entry || []).filter(e => e.date >= at);
  A.ebv = ebvOf(D.bv);
  // 프로필 탭(로그인). 못 읽었으면 까닭을 남긴다
  if (D.profile && (D.profile.anc || D.profile.home || D.profile.abroad || D.profile.foals)) {
    const { text, ...p } = D.profile, F = p.foals || {};
    A.prof = p;
    A.awd = profile.ancestorAwd(p.anc);
    for (const x of [...(p.anc || []), ...((F.list && F.list.list) || []), ...((F.listAbroad && F.listAbroad.list) || [])]) x.mstn = mstnBy(x.name, x.born);
    if (!facts.damSire && p.anc) facts.damSire = p.anc.find(a => a.pos === '외조부').name;   // 혈통표 탭이 비었을 때
  }
  else A.why.prof = sb.login.includes('프로필') ? sb.loginWhy || '로그인이 필요함' : (sb.failed.find(x => /^프로필/.test(x)) || '프로필 화면에서 표를 찾지 못함').replace(/^프로필\((.*)\)$/, '$1');
  A.major = { ...Object.fromEntries(['국제마번', '품종', '마명부여일', '경주마등록', '번식등록일', '최종용도', '소재지', '조교사', '외국경주', '외국경주/수득상금', '우승거리', '부마명/생산국', '모마명/생산국', '모마명/생산년도'].map(k => [k, M[k] || ''])), '부마명/생산년도': M['부마명/생산년도'] || M['생산년도'] || '' };
  A.abroad = A.major['외국경주'] || (A.prof && A.prof.abroad && A.prof.abroad.rec) || '';   // 외국에서 뛴 적이 있으면 전적
  // 이퀴미터 측정 모음에 이 말이 있으면
  A.equi = equimetre.db().sessions.filter(x => (x.hrNo && x.hrNo === horse.hrNo) || (!x.hrNo && x.name === horse.name)).sort((a, b) => b.datetime.localeCompare(a.datetime)).slice(0, 5)
    .map(s => ({ datetime: s.datetime, kind: s.kind, sum: s.sum, d: s.sect && s.sect.length ? equimetre.derive(s) : {} }));
  A.notes = notes(A);
  const prev = (readJson(LAST(), null) || {}).list || [];
  writeJson(LAST(), { at: Date.now(), list: [A, ...prev.filter(p => p.horse.hrNo !== horse.hrNo)].slice(0, LAST_MAX) });
  note('종합평가', `${horse.name} ${horse.hrNo} 자료 모음`);
  return { text: pack(A), A };
}

// ── 자료끼리 맞춰 본 것(프로그램이 규칙으로 찾음 — 비서와 보고서에 그대로 줌)
function notes(A) {
  const L = [], k = A.k3, kn = A.kn;
  const est = k && k.foal.geno, chk = kn && est ? knicks3.against(kn.mstn, est) : null;
  if (chk) L.push(`실측 MSTN ${kn.mstn}(${knicks3.RANGE[kn.mstn]}) — ${chk.text}`);
  if (k && kn && kn.gebv === '유전체' && A.rank && A.rank.pctCohort != null) {
    const p = A.rank.pctCohort, g = k.foal.grade;
    if (/^A/.test(g) && p > 60) L.push(`부모 조합 추정은 ${g}이지만 본마의 유전체 평가(종합육종가 ${r1(kn.bv_s)})는 같은 해 태어난 말 가운데 ${topText(p)} — 본마를 직접 평가한 값을 더 믿을 만함`);
    if (/^[CD]/.test(g) && p <= 25) L.push(`부모 조합 추정은 ${g}이지만 본마의 유전체 평가(종합육종가 ${r1(kn.bv_s)})는 같은 해 태어난 말 가운데 ${topText(p)} — 본마를 직접 평가한 값을 더 믿을 만함`);
  }
  if (k && k.similar.some(x => x.self)) L.push('배합등급은 혈통이 비슷한 말들의 실제 상금으로 낸 등급이고, 그 말들 가운데 이 말 자신이 들어 있음(자기 성적이 섞인 등급)');
  if (k && k.foal.n != null && k.foal.n < 5) L.push(`배합등급의 바탕이 ${k.foal.n}두뿐이라 참고로만 봄`);
  const coi = A.ped && A.ped.coi != null ? A.ped.coi : k ? k.foal.coi : null;
  const dp = (A.ped && A.ped.dp) || (k && k.foal.dp), pts = dp && dp.every(x => x != null) ? dp.reduce((a, b) => a + b, 0) : null;
  if (pts != null && pts < 6) L.push(`도시지 점수가 모두 더해 ${pts}점뿐이라(셰프드라스 조상이 적음) DI·CD로 거리 성향을 말하기 어려움`);
  if (coi != null && coi >= 6) L.push(`근교계수 ${coi}% — 말혈통정보가 자제하라고 한 6% 이상`);
  if (A.stats.n > 0 && A.stats.n <= 3) L.push(`출전이 ${A.stats.n}번뿐이라 경주능력 판단은 잠정임`);
  if (A.herd && A.trn && !A.herd.in) L.push(`최근 ${TRAIN_DAYS}일 조교가 ${A.trn.days}일로 적어 같은 경마장 말들과의 비교에서 뺌`);
  return L;
}

// ── 한눈에 보기: [영역, 지표, 값, 위치·뜻]
function board(A) {
  const L = [], k = A.k3, kn = A.kn, all = A.ages.find(x => /계/.test(x.age)) || A.ages[A.ages.length - 1];
  if (all && +num(all.n)) {
    if (num(all.ri) != null) L.push(['경주', 'RI(출전당 상금 지수)', all.ri, '1 = 같은 연도·산지·경마장·연령 평균']);
    if (num(all.spr) != null) L.push(['경주', 'SPR(상금 백분위)', all.spr, '0~100, 클수록 우수']);
    if (num(all.si) != null) L.push(['경주', '속도지수(평균·최대)', `${all.si} · ${all.siMax || '-'}`, '100 = 최근 3년 우승마 평균 기록']);
  } else L.push(['경주', '경주성적', A.stats.n ? `${A.stats.n}전` : '없음', [A.stats.n ? '연령별 지수 없음' : `국내 출전 없음${A.abroad ? '' : '(미출주)'}`, A.abroad ? `외국 ${A.abroad}` : ''].filter(Boolean).join(' · ')]);
  if (kn && typeof kn.bv_s === 'number') {
    const r = A.rank && A.rank.cohort;
    L.push(['유전(본마)', '종합육종가', String(r1(kn.bv_s)), r ? `${r.by}년생 ${r.genomic ? '유전체 분석마' : '말'} ${ko(r.n)}두 중 ${ko(r.rank)}위(${topText(A.rank.pctCohort)})` : A.rank && A.rank.all ? `결과 표 ${ko(A.rank.all.n)}두 중 ${ko(A.rank.all.rank)}위(${topText(A.rank.pctAll)})` : '']);
  }
  const E = A.ebv && A.ebv[0], won = E && E.rows.find(r => r.kind === '수득상금');
  if (won && num(won.all) != null) L.push(['유전(본마)', '말혈통정보 육종가(상금)', won.all, `평균 100·표준편차 20(${E.ym} 평가, 정확도 ${won.allAcc || '-'})`]);
  if (kn && kn.mstn) L.push(['유전(본마)', 'MSTN 실측', kn.mstn, `${knicks3.RANGE[kn.mstn] || ''}형`]);
  if (k) {
    const f = k.foal, row = (t, v, why) => L.push(['유전(부모 추정)', t, v || '-', v ? why : '자료 없음']);
    L.push(['유전(부모 추정)', '스피드유전자형', f.geno ? f.mstn || f.geno.code : '-', f.geno ? `${f.geno.text} · ${knicks3.rangeText(f.geno)}` : '부모 유전자 자료 없음']);
    row('K-NICKS III 종합등급', f.grade, '육종가·유전체육종가·우성효과를 종합한 추정');
    row('유전자조합등급(GCV)', f.gcv, '유전자조합으로 가능한 최대 등급');
    row('배합등급', f.mate, `혈통이 비슷한 말 ${f.n ?? '-'}두의 상금 지수(유사도 ${f.csi ?? '-'}%)`);
  }
  const di = A.ped && A.ped.di != null ? A.ped.di : k ? k.foal.di : null, cd = A.ped && A.ped.cd != null ? A.ped.cd : k ? k.foal.cd : null, coi = A.ped && A.ped.coi != null ? A.ped.coi : k ? k.foal.coi : null;
  if (di != null || cd != null) L.push(['혈통', '도시지 DI · CD', `${di ?? '-'} · ${cd ?? '-'}`, `${dosageLean(di, cd)}(참고 지표)`]);
  if (coi != null) L.push(['혈통', '근교계수', `${coi}%`, coi >= 6 ? '6% 이상 — 주의' : '6% 미만']);
  const F = A.prof && A.prof.foals;
  for (const [k, f] of [['국내', F && F.home], ['외국', F && F.abroad]]) if (f && f.ran) L.push([`자마(${k})`, '출전·우승 두수', `${f.ran}·${f.won ?? '-'}두`, `${f.n == null ? '-' : ko(f.n)}전 ${f.w == null ? '-' : ko(f.w)}승(승률 ${pc(f.wPct)})${f.awd ? ` · 평균우승거리 ${ko(f.awd)}m` : ''}`]);
  if (A.trn && A.trn.sessions) {
    const h = A.herd, m = f => (h ? `${A.meet} ${ko(h.n)}두 가운데값 ${ko(h.med[f])}${h.top[f] ? ` · 많은 순으로 ${topText(h.top[f])}` : ''}` : '');
    L.push(['조교(28일)', '습보', `${A.trn.gallops}회`, m('gallops')], ['조교(28일)', '구보', `${A.trn.canters}회`, m('canters')], ['조교(28일)', '조교 시간', `${A.trn.minutes}분(${A.trn.days}일)`, m('minutes')]);
  } else if (A.trainRows.length) L.push(['조교(28일)', '말혈통정보 조교', `${uniq(A.trainRows.filter(r => r.rider !== '수영').map(r => r.date)).length}일`, `마지막 조교 ${A.lastTrain}`]);
  return L;
}

// ── 프로필 탭을 글로(비서용)
const { clock } = profile;
const cutText = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
const pc = v => (v == null ? '-' : `${v}%`);
const recOf = a => (a.n === 0 ? '미출전' : a.n == null ? a.rest || '-' : `${a.n}전(${a.w}/${a.p2}/${a.p3})`);
const ancText = a => `${a.pos} ${a.name || '?'}${a.mstn ? `(${a.mstn})` : ''} ${recOf(a)}${a.awd ? ` 평균우승거리 ${ko(a.awd)}m` : ''}`;
const foalText = f => `생산 ${f.born ?? '-'}두·출전 ${f.ran ?? '-'}두·우승 ${f.won ?? '-'}두${f.wonPct != null ? `(${f.wonPct}%)` : ''} · ${f.n == null ? '-' : ko(f.n)}전 ${f.w == null ? '-' : ko(f.w)}승(승률 ${pc(f.wPct)}·복승률 ${pc(f.topPct)})${f.awd ? ` · 평균우승거리 ${ko(f.awd)}m` : ''}${f.big ? ` · 대상경주 우승 ${f.big}` : ''}`;
function profText(P, awd) {
  const L = [], H = P.home, B = P.abroad, F = P.foals;
  if (P.anc) L.push(`조상 성적(프로필, 전적은 1·2·3위): ${P.anc.slice(0, 6).map(ancText).join(' / ')}${awd && (awd.sire || awd.dam) ? ` · 3대 조상의 평균우승거리 평균: 부계 ${awd.sire ? `${ko(awd.sire.m)}m(${awd.sire.n}두)` : '-'}, 모계 ${awd.dam ? `${ko(awd.dam.m)}m(${awd.dam.n}두)` : '-'}` : ''}`);
  if (H) {
    if (H.awd) L.push(`평균우승거리(본마): ${ko(H.awd)}m`);
    if (H.dist.length) L.push('거리별 기록(프로필): ' + H.dist.map(d => `${d.park} ${ko(d.dist)}m ${d.n}전 ${d.w}-${d.p2} 평균 ${clock(d.avg)}·최고 ${clock(d.best)}·최근 ${clock(d.last)}·평균 S1F ${clock(d.s1f) || '-'}·G3F ${clock(d.g3f) || '-'}`).join(' / '));
    const g = L2 => L2.map(x => `${x.k} ${x.n}전 ${x.w}-${x.p2}-${x.p3}(승률 ${pc(x.winPct)}·복승률 ${pc(x.topPct)}·3위 안 ${pc(x.showPct)})`).join(' / ');
    if (H.track.length) L.push('주로상태별: ' + g(H.track));
    if (H.grade.length) L.push('등급별: ' + g(H.grade));
    if (H.stakes.length) L.push('대상경주 등 주요성적: ' + H.stakes.slice(0, 12).map(x => `${x.date} ${x.name} ${x.dist ? ko(x.dist) + 'm' : ''} ${x.rank ?? '-'}착/${x.runners ?? '-'}두 ${x.time || ''}`.replace(/\s+/g, ' ')).join(' / '));
  }
  if (B && B.rec) {
    L.push(`외국 성적: ${B.rec} · 상금 ${B.prize || '-'}${B.black ? ` · 블랙타입 ${B.black}` : ''}${B.awd ? ` · 평균우승거리 ${ko(B.awd)}m` : ''}`);
    if (B.dist.length) L.push('외국 거리별: ' + B.dist.filter(d => d.dist).map(d => `${ko(d.dist)}m ${d.n}전 ${d.w}-${d.p2}-${d.p3}`).join(' / '));
  }
  if (B && B.stakes.length) L.push('수상·주요 경주(프로필): ' + profile.stakesOf(B.stakes).list.map(x => `${x.year} ${x.cty} ${x.rank ? x.rank + '위 ' : ''}${cutText(x.what, 90)}`).join(' / '));
  if (F) {
    if (F.home) L.push(`자마 성적(국내): ${foalText(F.home)}`);
    if (F.dist.length) L.push('자마 거리별(국내): ' + F.dist.map(d => `${ko(parseInt(d.k, 10))}m ${ko(d.n)}전 ${ko(d.w)}승(${pc(d.wPct)})`).join(' / '));
    if (F.abroad) L.push(`자마 성적(외국): ${foalText(F.abroad)}`);
    for (const [k, v] of [['국내', F.list], ['외국', F.listAbroad]]) if (v && v.list.length) L.push(`주요 자마(${k}, ${v.all ? `뛴 ${v.ran}두 가운데` : '사이트의 주요자마 목록에서'} 상금순): ` + v.list.slice(0, 8).map(x => `${horseTag(x.name, x.mstn)} ${x.born}${x.sex} ${v.mate} ${x.mate} ${x.n}전 ${x.w}-${x.p2}-${x.p3}${x.best ? ` ${cutText(x.best, 60)}` : ''}`).join(' / '));
  }
  return L;
}

// ── 비서에게 넘길 글
const horseTag = (nm, g) => `${nm}(${g || '미확인'})`;
function pack(A) {
  const f = A.facts, k = A.k3, m = A.major, L = [];
  L.push(`[말 종합평가 자료] ${A.horse.name}${A.horse.en ? `(${A.horse.en})` : ''} · 마번 ${A.horse.hrNo} · ${f.sex} ${f.age != null ? f.age + '세' : ''}(${f.born}생) · ${f.color} · ${f.country}산 · 용도 ${m['최종용도'] || '-'} · 소재 ${m['소재지'] || f.place || '-'}${f.trainer ? ` · ${A.racing ? '소속' : '마지막 소속'} ${f.trainer}` : ''} (조회 ${A.day}, ${A.horse.how})`);
  L.push(`MSTN 실측: ${A.kn && A.kn.mstn ? A.kn.mstn : !A.knTable ? '모름(K-NICKS 결과 표를 아직 안 넣음)' : A.kn ? '없음(K-NICKS 결과 표에 이 말은 있으나 MSTN 칸이 비어 있음)' : '없음(이 말이 K-NICKS 결과 표에 없음)'}`);
  L.push(`혈통: 부마 ${horseTag(f.sire || '?', k && k.sire.mstn)} × 모마 ${horseTag(f.dam || '?', k && k.dam.mstn)}${f.damSire ? ` · 외조부 ${f.damSire}` : ''}`);
  if (A.ped) {
    const g = A.ped.gens;
    if (g) L.push(`3대까지: ${g.slice(0, 3).map((x, i) => `${i + 1}대 ${x.map(a => a.name + (a.mark ? `{${a.mark}}` : '')).join(' / ')}`).join(' | ')}`);
    L.push(`도시지: ${dpText(A.ped.dp) || '-'} · DI ${A.ped.di ?? '-'} · CD ${A.ped.cd ?? '-'} → ${dosageLean(A.ped.di, A.ped.cd) || '-'} · 근교계수 ${A.ped.coi ?? '-'}%${A.ped.cross.length ? ` · 근친 ${uniq(A.ped.cross.filter(c => c.used).map(c => c.text)).join(', ')}` : ''}`);
  } else L.push(`5대 혈통표: 못 읽음 — ${A.why.ped}${k && k.foal.di != null ? ` (K-NICKS III 화면의 도시지: ${dpText(k.foal.dp) || '-'} · DI ${k.foal.di} · CD ${k.foal.cd ?? '-'} → ${dosageLean(k.foal.di, k.foal.cd)} · 근교계수 ${k.foal.coi ?? '-'}%${k.foal.cross ? ` · 근친 ${k.foal.cross}` : ''})` : ''}`);
  if (k) {
    const F = k.foal;
    L.push(`K-NICKS III 1:1(부마×모마로 추정한 값, 이 말을 잰 값이 아님): 종합등급 ${F.grade || '-'} · GCV ${F.gcv || '-'} · 배합등급 ${F.mate || '-'}${F.n != null ? `(비슷한 혈통 ${F.n}두, 유사도 ${F.csi ?? '-'}%)` : ''} · 추정 스피드유전자형 ${F.geno ? `${F.mstn || F.geno.code}(${F.geno.text})` : '자료 없음'} · 자마 체고 ${F.height || '-'} · 자마 체중 ${F.weight != null ? `${F.weight}kg(3세 기준)` : '-'}`);
    if (k.scale) L.push(`등급 비율(화면 설명): ${k.scale}`);
    const pr = (n, x) => `${n} 육종가 ${x.bv ?? '-'}${x.acc != null ? `(정확도 ${x.acc})` : ''}·스피드 ${x.mstn || '-'}·체고형 ${x.hgeno || '-'}·평균우승거리 ${x.awd ? ko(x.awd) + 'm' : '-'}${x.line ? `·${x.line}계` : ''}`;
    L.push(`부모: ${pr('부마', k.sire)} / ${pr('모마', k.dam)} (육종가는 평균 100·표준편차 20)`);
    if (k.similar.length) L.push('혈통이 비슷한 말: ' + k.similar.slice(0, 10).map(x => `${x.self ? '[이 말] ' : ''}${horseTag(x.name, x.self ? A.kn && A.kn.mstn : x.mstn)} ${x.born || ''}${x.sex || ''} ${x.sire}×${x.dam} ${x.n ?? '-'}전 ${x.w ?? 0}승 RI ${x.ri ?? '-'}${x.awd ? ` 평균우승거리 ${ko(x.awd)}m` : ''} ${x.cls || ''} 유사도 ${x.csi ?? '-'}%`).join(' / '));
  } else L.push(`K-NICKS III: 못 붙임 — ${A.why.k3}`);
  if (A.kn) L.push(equimetre.knText(A.kn, A.rank, A.q90, A.knTable && A.knTable.asOf));
  else L.push(`K-NICKS 결과 표(본마 평가): ${A.knTable ? '이 말이 표에 없음' : '표를 아직 안 넣음(엑셀을 텔레그램으로 보내면 저장됨)'}`);
  if (A.ebv.length) { const u = r => (r.kind === '주파기록' ? '초' : ''), e = A.ebv[0]; L.push(`말혈통정보 육종가(본마, ${e.ym} 평가): ${e.rows.map(r => `${r.kind} 단거리 ${r.sp || '-'}${u(r)}(정확도 ${r.spAcc || '-'})·중장거리 ${r.lg || '-'}${u(r)}(${r.lgAcc || '-'})·전체 ${r.all || '-'}${u(r)}(${r.allAcc || '-'})`).join(' / ')} (수득상금은 평균 100·표준편차 20으로 클수록, 주파기록은 집단 평균 대비 초로 낮을수록 우수)`); }
  const S = A.stats;
  L.push(`경주: ${f.record || (S.n ? S.n + '전' : '국내 출전 없음')}${f.grade ? ` · ${f.grade}` : ''}${f.prize ? ` · 상금 ${f.prize}` : ''}${A.abroad ? ` · 외국 ${A.abroad}${m['외국경주/수득상금'] ? `(${m['외국경주/수득상금']})` : ''}` : ''}`);
  for (const r of A.races.slice(0, 10)) L.push(`  ${r.date} ${r.park} ${r.dist ? ko(r.dist) : '-'}m ${r.grade || '등급 표시 없음'} ${r.rank ? `${r.rank}착` : r.rankText}/${r.runners ?? '-'}두(차 ${r.margin || '-'}) ${r.time} · S1F ${r.s1f} · G3F ${r.g3f} · G1F ${r.g1f} · ${r.track} · 부담 ${r.wt || '-'} · 마체중 ${r.body ?? '-'}`);
  if (S.dist.length) L.push('거리별: ' + S.dist.map(d => `${ko(d.dist)}m ${d.n}전 ${d.w}-${d.p2}-${d.p3}${d.avg != null ? `, 평균 ${d.avg}착/${d.field}두` : ''}${d.best ? `, 최고 ${d.best}` : ''}`).join(' / '));
  if (A.ages.length) L.push('연령별 지수: ' + A.ages.map(x => `${x.age}${/^\d{4}$/.test(x.year) ? `(${x.year})` : ''} ${x.n}전 ${x.w}승 RI ${x.ri || '-'}·CPI ${x.cpi || '-'}·SPR ${x.spr || '-'}·속도지수 평균 ${x.si || '-'}/최대 ${x.siMax || '-'}`).join(' / '));
  if (A.prof) L.push(...profText(A.prof, A.awd), ...profile.kinText(A.prof, kinTag(A)));
  else L.push(`프로필 탭: 못 읽음 — ${A.why.prof}`);
  L.push(`조교 4주(새 주부터): ${A.weeks.map(w => `${w.from.slice(5)}~${w.to.slice(5)} 말혈통 ${w.days}일 ${w.min}분${w.swim ? ` 수영 ${w.swim}회` : ''}${A.trn ? ` · 공공데이터 ${w.gDays}일 ${w.gMin}분 구보 ${w.c}·습보 ${w.g}` : ''}`).join(' / ')}`);
  if (A.trn && A.trn.sessions) L.push(`공공데이터 조교 28일: ${A.trn.days}일·${A.trn.minutes}분·구보 ${A.trn.canters}회·습보 ${A.trn.gallops}회 · 기승 ${ridersText(A.trn.riders)} · 마지막 습보 ${A.trn.lastGallop || '없음'}${A.herd ? ` · ${A.meet} ${A.herd.n}두 가운데값: 습보 ${A.herd.med.gallops}·구보 ${A.herd.med.canters}·${A.herd.med.minutes}분` : ''}`);
  if (A.why.trn) L.push(`공공데이터 조교: ${A.why.trn}`);
  if (A.tests.length) L.push(`조교검사: ${A.tests.slice(-6).map(t => `${t.date} ${t.kind} ${t.pass}${t.time ? ` ${t.time}` : ''}${t.why ? `(${t.why})` : ''}`).join(' / ')}`);
  const cl = A.clinic.filter(c => gap(c.date, A.day) <= 365);
  L.push(`진료(최근 1년): ${cl.length ? cl.slice(0, 15).map(c => `${c.date} ${c.name}`).join(' / ') : '없음'}`);
  if (A.places.length) L.push(`소재: ${A.places.slice(0, 5).map(p => `${p.place} ${p.in}~${p.out || ''}${p.inWhy ? `(${p.inWhy})` : ''}`).join(' / ')}`);
  if (A.entry.length) L.push(`출주 예정: ${A.entry.map(e => `${e.date} ${e.park} ${e.no}경주 ${e.dist}m`).join(', ')}`);
  if (A.equi.length) L.push('이퀴미터 측정: ' + A.equi.map(s => `${s.datetime.slice(0, 10)} ${s.kind} 최고 ${s.sum.max_speed ?? '-'}km/h·600m ${s.sum.best_600 ?? '-'}초${s.d.v200 != null ? `·V200 ${s.d.v200}` : ''}`).join(' / '));
  if (A.notes.length) L.push('자료끼리 맞춰 본 것:\n' + A.notes.map(n => `- ${n}`).join('\n'));
  const lost = A.failed.filter(x => !/^프로필/.test(x));   // 프로필은 위에 까닭을 적었음
  if (lost.length) L.push(`(못 읽은 탭: ${lost.join(', ')})`);
  L.push(`→ 보고서: horse_report(horse='${A.horse.name}')`, GUIDE);
  return L.join('\n');
}
const GUIDE = `[평가 쓰는 법] 위 자료로 평가 글을 써서 horse_report 를 부르세요(보고서의 표와 숫자는 프로그램이 넣으니 글에는 근거 숫자만 짧게).
- 근거의 무게: 실제 경주(착순·기록·S1F·G3F·속도지수·RI) > 본마를 직접 평가한 값(실측 MSTN·종합육종가) > 부모 조합 추정(K-NICKS III 종합등급 → GCV → 배합등급 순서로 봄) > 도시지(정확도가 가장 낮은 참고 지표). 서로 어긋나면 어긋난다고 쓰고, 까닭을 단정하지 않음.
- 척도가 다른 육종가끼리 숫자를 바로 견주지 않음: K-NICKS 결과 표의 종합육종가(평균 110), 말혈통정보 육종가·K-NICKS III 화면의 부모 육종가(평균 100). 본마가 결과 표에 없으면 말혈통정보 육종가(본마)를 정확도와 함께 봄.
- K-NICKS III 등급·추정 유전자형·자마 체고·체중은 부모로 미루어 본 기대값임. ‘이 말의 유전자형’처럼 쓰지 말고, 실측 MSTN 이 있으면 실측을 앞세움.
- 경주능력: RI 1 = 평균, SPR 은 백분위(클수록 우수), 속도지수 100 = 최근 3년 우승마 평균 기록(0.2초에 1). 출전이 적으면 잠정. 미출주마는 조교검사·조교·유전·비슷한 혈통 말들의 성적으로만 보고 그렇다고 밝힘.
- 거리 적성: 실제 거리별 성적 → MSTN(GG 단거리, AG 중거리, AA 장거리) → 부모·비슷한 말들의 평균우승거리·K-NICKS 거리 지수 → 도시지(DI 4·CD 1 이상이면 스피드 쪽)가 같은 방향인지 봄.
- 조교: 습보·구보·시간의 흐름과 같은 경마장 가운데값. 조교 양이 곧 능력은 아님. 공백·수영 위주면 진료·소재와 함께 봄.
- 프로필 자료: 거리별 평균·최고 기록과 S1F·G3F, 주로상태별·등급별 성적도 근거로 씀(출전 5번 미만인 칸은 경향이라고 하지 않음). 조상의 평균우승거리는 거리 적성의 보조 근거(실제 성적·MSTN 다음). 번식마는 본마 성적과 자마 성적을 나누어 쓰고, 뛴 자마가 적으면 잠정이라고 밝힘. 프로필을 못 읽었으면 답에 까닭을 한 줄로 알림.
- 선대·후대 성적(프로필 ‘전체’): 부마·외조부마 자마의 국내 거리별·연령별·주로별 승률은 거리 적성·성숙 시기(2세와 4세 이후)·주로 적성의 보조 근거, 형제자매 성적과 외조모마·3대모마 계열의 대상경주 입상마는 모계의 힘을 보는 근거로 씀. 자마 전체의 평균이라 본마의 실제 기록·실측 MSTN 보다 앞세우지 않고, 출전 30회 미만은 경향이라고 하지 않음. 뛴 자마가 본마뿐이면 근거로 쓰지 않음.
- 건강·이력: 근골격 진료, 휴양, 조교검사 불합격·재검, 마체중 변화. 병을 진단하지 않음.
- 문체: 개조식 ‘~임·~함’. 마명 뒤에 MSTN 을 괄호로(실측이 없으면 ‘미확인’). 사람 이름은 조교사만(마주·생산자·기수 이름은 쓰지 않음). 마권 구매나 말 매매를 권하지 않음. 자료에 없는 숫자는 쓰지 않음.
- summary 는 첫 줄에 한 문장 결론, 이어 근거 3~5줄. sections 는 ‘경주능력’, ‘거리 적성’, ‘혈통·유전(K-NICKS III·도시지·선대와 후대 성적)’, ‘조교 상태’, ‘건강·이력’, ‘자마 성적’(번식마), ‘전망·확인할 점’ 순서(해당 없는 것은 빼도 됨).`;

function lastEvaluation(name) {
  const list = (readJson(LAST(), null) || {}).list || [];
  if (!name) return list[0] || null;
  const n = String(name).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ''), no = String(name).replace(/\D/g, '').padStart(7, '0');
  return list.find(a => a.horse.name === n || a.horse.hrNo === no || (a.horse.en && a.horse.en.replace(/\s+/g, '').toUpperCase() === n.toUpperCase())) || null;
}
// 주인이 마명만 보냈는지: K-NICKS 결과 표에 있는 이름과 똑같으면 그 말
function onlyName(text) {
  const t = String(text || '').trim();
  if (!/^[가-힣A-Za-z0-9]{2,12}$/.test(t)) return null;
  const k = knicks.find({ name: t });
  return k && k.name === t ? { name: k.name, hrNo: k.hrNo || '' } : null;
}

module.exports = { evaluate, kinTag, pack, board, notes, ebvOf, profText, recOf, raceList, raceStats, weeks, dosageLean, dpText, ridersText, lastEvaluation, onlyName, GUIDE, KEYS, RIDER, horseTag, topText };
