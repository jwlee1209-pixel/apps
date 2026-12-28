'use strict';
// K-NICKS 결과 표 — 주인이 한 번 보낸 엑셀(.xls·.xlsx)·CSV 를 읽어 PC 데이터 폴더에만 둔다(저장소·코드에는 없음).
// 마번(또는 마명)으로 MSTN 유전자형·종합육종가·BayesB 지수 등을 찾아 이퀴미터 보고서에 넣는다.
// 치사 후보 SNP 열 등 보고서에 쓰지 않는 열은 저장하지 않는다.
const fs = require('fs');
const path = require('path');
const { readTable } = require('./xlsx');
const { dataPath, readJson, writeJson, kstDate, note } = require('../core');

const FILE = () => { fs.mkdirSync(dataPath('knicks'), { recursive: true }); return path.join(dataPath('knicks'), 'knicks.json'); };
// 표준 이름 ← 열 이름 후보(대소문자·빈칸·밑줄 무시하고 맞춤)
const COLS = {
  hrNo: ['HR_NO', 'HRNO', '마번', 'MABUN', 'HORSE_NO'], name: ['HR_NM', 'HRNM', '마명', 'HORSE_NM', 'HORSE_NAME', 'KOR_NM', 'NAME'],
  sex: ['SEX', 'SEX_NM', '성별'], birth: ['BIRTH_DT', 'BIRTH', 'FOAL_DT', 'BIRTH_DATE', '출생일', '생년월일'], year: ['BIRTH_YEAR', 'BIRTH_YR', 'FOAL_YEAR', '생년', '출생년도'],
  age: ['AGE', '연령', '나이'], sire: ['SIRE_NM', 'SIRE', 'FHR_NM', '부마', '부마명'], date: ['SYS_DATE', 'ANAL_DT', 'EVAL_DT', 'ANALYSIS_DATE', '분석일', '평가일', '기준일'],
  mstn: ['MSTN', 'MSTN_GT', 'MSTN_TYPE', 'MSTN유전자형', 'MSTN형'], gebv: ['GEBV_CHK', 'GENOMIC', '유전체분석'],
  part: ['PART', '소속조'], trainer: ['MGR_NM', 'TRAINER', 'TRAINER_NM', '조교사', '조교사명'], meet: ['F_IN_MEET', 'MEET', 'MEET_NM', '경마공원', '소속경마공원'],
  country: ['PRD_CTY', 'PRD_CTY_NM', 'COUNTRY', '생산국'],
  bv_s: ['BV_S', '종합육종가'], cd_s: ['CD_S', 'ACC_S', 'REL_S', '종합정확도', '정확도'],
  bv_sp: ['BV_SP', '단거리육종가', '단거리'], bv_l: ['BV_L', '중장거리육종가', '중장거리'], bv_l2: ['BV_L2', '투턴육종가', '투턴'],
  s1f: ['S1F', 'BV_S1F'], g3f: ['G3F', 'BV_G3F'], precocity: ['PRECOCITY', '조숙성'], durability: ['DURABILITY', '내구성'],
  bv_time: ['BV_TIME', '주파기록육종가'], bv_bb: ['BV_BB'], breeze_bb: ['BREEZE_BB'], wg_bb: ['WG_BB'],
};
// 보고서에 싣는 지수(유전체육종가·브리즈·체중은 정확도가 높은 BayesB 값만 — DEBV·BBV·BREEZE·WG_RR 은 쓰지 않음)
const LABEL = { bv_s: '종합육종가', cd_s: '정확도', bv_sp: '단거리', bv_l: '중장거리(1,400m+)', bv_l2: '투턴(1,500m+)', s1f: '초반 200m(S1F)', g3f: '종반 600m(G3F)',
  precocity: '조숙성', durability: '내구성', bv_time: '주파기록', bv_bb: '유전체육종가(BayesB)', breeze_bb: '브리즈(BayesB)', wg_bb: '예측 체중(BayesB)' };
const TEXT = ['hrNo', 'name', 'mstn', 'sex', 'sire', 'birth', 'date', 'gebv', 'trainer', 'meet', 'country'];
const key = s => String(s || '').toUpperCase().replace(/[\s_\-()]/g, '');
const bare = s => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, '').replace(/^\[[^\]]*\]/, '');
const padNo = s => (String(s || '').replace(/\D/g, '') ? String(s).replace(/\D/g, '').padStart(7, '0') : '');
const numOr = s => { const t = String(s ?? '').trim(); return t !== '' && isFinite(+t) ? +t : t; };
// 엑셀 날짜 일련번호(46310 = 2026-10-17)·20261017·2026.10.17 → YYYY-MM-DD
function dateOf(v) {
  const t = String(v ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(t) && +t > 20000 && +t < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400e3).toISOString().slice(0, 10);
  const m = t.match(/^(\d{4})[-./]?(\d{2})[-./]?(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : t;
}
const meetOf = s => (/서울/.test(s) ? '서울' : /부산|부경|경남/.test(s) ? '부경' : /제주/.test(s) ? '제주' : String(s || '').trim());
function mstnOf(v) {
  const t = String(v || '').toUpperCase().replace(/[^ACGT]/g, '');
  return /^[ACGT]{2}$/.test(t) ? t : String(v || '').trim();
}

// 표에서 머리 줄 찾기: 마번 또는 마명 열 + 종합육종가·MSTN 중 하나
function headerOf(rows) {
  for (let i = 0; i < Math.min(15, rows.length); i++) {
    const ks = rows[i].map(key);
    const has = std => COLS[std].some(c => ks.includes(key(c)));
    if ((has('hrNo') || has('name')) && (has('bv_s') || has('mstn'))) {
      const map = {};
      for (const [std, cands] of Object.entries(COLS)) {
        // 짧은 후보(‘정확도’ 등)가 여러 열에 걸릴 수 있어 정확히 같은 열 이름만
        const j = ks.findIndex(k => cands.some(c => key(c) === k));
        if (j >= 0) map[std] = j;
      }
      return { i, map, cols: rows[i].map(String) };
    }
  }
  return null;
}

function load(buf, fileName) {
  const sheets = readTable(buf, fileName);
  let best = null;
  for (const sh of sheets) { const h = headerOf(sh.rows); if (h && (!best || sh.rows.length > best.sh.rows.length)) best = { sh, h }; }
  if (!best) throw new Error('K-NICKS 결과 표에서 머리 줄(마번 또는 마명 열과 BV_S·MSTN 열)을 찾지 못했습니다. 첫 줄 열 이름을 확인해 주세요.');
  const { sh, h } = best;
  const rows = [];
  for (const r of sh.rows.slice(h.i + 1)) {
    const o = {};
    for (const [std, j] of Object.entries(h.map)) o[std] = String(r[j] ?? '').trim();
    if (!o.hrNo && !o.name) continue;
    o.hrNo = padNo(o.hrNo);
    o.name = bare(o.name);
    if (o.mstn) o.mstn = mstnOf(o.mstn);
    if (o.date) o.date = dateOf(o.date);
    if (o.birth) o.birth = dateOf(o.birth);
    if (o.meet) o.meet = meetOf(o.meet);
    if (o.gebv !== undefined) o.gebv = /^(1|Y|예|TRUE)$/i.test(o.gebv) ? '유전체' : '혈통';
    if (o.trainer && /휴양/.test(o.trainer)) { o.rest = true; o.trainer = ''; }
    for (const k of Object.keys(o)) if (!TEXT.includes(k) && k !== 'rest') o[k] = numOr(o[k]);
    if (o.part === 999) { o.rest = true; o.part = ''; }
    for (const k of Object.keys(o)) if (o[k] === '') delete o[k];
    rows.push(o);
  }
  if (!rows.length) throw new Error('K-NICKS 결과 표에 말 자료 줄이 없습니다');
  const dates = rows.map(r => r.date).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const t = { file: fileName, at: Date.now(), sheet: sh.name, cols: Object.keys(h.map), n: rows.length, asOf: dates.length ? dates[dates.length - 1] : '', rows };
  writeJson(FILE(), t);
  note('K-NICKS', `결과 표 ${fileName} ${rows.length}두`);
  return t;
}

// 엑셀·CSV 가 K-NICKS 결과 표처럼 생겼는지(머리 줄에 마번·마명 + 종합육종가·MSTN)
function looksLike(buf, fileName) {
  try { return readTable(buf, fileName).some(sh => !!headerOf(sh.rows)); } catch { return false; }
}

let cache = null, cacheAt = 0;
function data() {
  try { const st = fs.statSync(FILE()); if (!cache || st.mtimeMs !== cacheAt) { cache = readJson(FILE(), null); cacheAt = st.mtimeMs; } } catch { cache = null; }
  return cache;
}
function table() {
  const t = data();
  if (!t || !t.rows) return null;
  const byNo = new Map(), byName = new Map();
  for (const r of t.rows) { if (r.hrNo) byNo.set(r.hrNo, r); if (r.name && !byName.has(r.name)) byName.set(r.name, r); }
  return { ...t, findByNo: no => byNo.get(padNo(no)) || null, findByName: nm => byName.get(bare(nm)) || null };
}
function find({ hrNo, name } = {}) {
  const t = table();
  if (!t) return null;
  return (hrNo && t.findByNo(hrNo)) || (name && t.findByName(name)) || null;
}
// 출생연도: 생년월일·출생연도·나이 열 가운데 있는 것으로(나이는 그 해 기준)
const thisYear = () => +kstDate().slice(0, 4);
function birthYear(r, year = thisYear()) {
  if (!r) return NaN;
  if (r.year) return +String(r.year).slice(0, 4);
  if (r.birth) return +String(r.birth).replace(/\D/g, '').slice(0, 4);
  return r.age !== '' && r.age != null ? year - +r.age : NaN;
}
// 마명으로 MSTN 을 찾는 함수를 돌려준다(여러 마리를 볼 때 표를 한 번만 펼침). 이름이 같은 다른 말을 붙이지 않게 생년까지 맞을 때만
function mstnFinder() {
  const t = table();
  return (name, born) => {
    const k = t && name ? t.findByName(name) : null;
    if (!k || !k.mstn) return '';
    const by = birthYear(k), b = +String(born || '').slice(0, 4);
    return !b || !isFinite(by) || by === b ? k.mstn : '';
  };
}
// 같은 해 태어난 ‘분석마’ 무리: 표에 유전체 분석 여부(GEBV_CHK) 열이 있으면 유전체 분석마만
function cohort(by, t = data()) {
  if (!t || !t.rows || !isFinite(by)) return null;
  const genomic = (t.cols || []).includes('gebv');
  const rows = t.rows.filter(r => birthYear(r) === by && typeof r.bv_s === 'number' && (!genomic || r.gebv === '유전체'));
  return { rows, genomic, by, age: thisYear() - by };
}
// 종합육종가 상위 10% 경계(R 기본 분위수와 같은 선형 보간) — by 년생 분석마(기본: 올해 2세)
function q90Of(by = thisYear() - 2) {
  const c = cohort(by);
  if (!c || c.rows.length < 10) return null;
  const v = c.rows.map(r => r.bv_s).sort((a, b) => a - b);
  const p = 0.9 * (v.length - 1), lo = Math.floor(p);
  return { q90: Math.round((v[lo] + (v[Math.min(lo + 1, v.length - 1)] - v[lo]) * (p - lo)) * 10) / 10, n: v.length, by, year: by, age: c.age, genomic: c.genomic };
}
const q90TwoYear = (year = thisYear()) => q90Of(year - 2);
// 종합육종가 순위: 표 전체와 같은 경마공원 안에서(높을수록 앞)
function rankOf(r) {
  const t = data();
  if (!t || !r || typeof r.bv_s !== 'number') return null;
  const one = list => { const v = list.filter(x => typeof x.bv_s === 'number'); return v.length ? { rank: v.filter(x => x.bv_s > r.bv_s).length + 1, n: v.length } : null; };
  const all = one(t.rows), park = r.meet ? one(t.rows.filter(x => x.meet === r.meet)) : null;
  const pct = x => (x ? Math.max(1, Math.round(x.rank / x.n * 100)) : null);
  const co = cohort(birthYear(r), t);
  const age = co && co.rows.length >= 10 ? { ...one(co.rows), by: co.by, age: co.age, genomic: co.genomic } : null;
  return { all, park, meet: r.meet || '', pctAll: pct(all), pctPark: pct(park), cohort: age, pctCohort: pct(age) };
}
function status() {
  const t = data();
  return t ? { file: t.file, at: t.at, n: t.n, cols: t.cols, asOf: t.asOf || '' } : null;
}

function loadText(t) {
  const m = { 서울: 0, 부경: 0, 제주: 0 };
  for (const r of t.rows) if (r.meet in m) m[r.meet]++;
  const g = { AA: 0, AG: 0, GG: 0 };
  for (const r of t.rows) if (r.mstn in g) g[r.mstn]++;
  const q = q90Of();
  const two = q ? `\n올해 2세(${q.by}년생) ${q.genomic ? '유전체 분석마' : '말'} ${q.n}두의 종합육종가 상위 10% 경계: ${q.q90}` : (t.cols || []).includes('birth') || (t.cols || []).includes('year') || (t.cols || []).includes('age') ? '' : '\n(생년월일 열이 없어 2세 상위 10% 경계는 계산하지 않음)';
  return `K-NICKS 결과 표를 저장했습니다: ${t.file} · ${t.n.toLocaleString('ko-KR')}두${t.asOf ? ` (기준 ${t.asOf})` : ''}\n` +
    `경마공원: ${Object.entries(m).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'} · MSTN: AA ${g.AA} · AG ${g.AG} · GG ${g.GG} · 미확인 ${t.n - g.AA - g.AG - g.GG}${two}\n` +
    `이퀴미터 분석 때 마번·마명으로 MSTN·종합육종가·BayesB 지수를 찾아 씁니다(이 표는 집 PC에만 저장).`;
}

module.exports = { looksLike, loadText, load, table, find, mstnFinder, q90TwoYear, q90Of, birthYear, rankOf, status, LABEL, COLS, headerOf, mstnOf, dateOf, meetOf };
