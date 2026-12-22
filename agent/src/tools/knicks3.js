'use strict';
// 말혈통정보 교배정보 > K-NICKS III 교배프로그램 ‘1:1’ 조회 — 부마·모마 마번으로 그 조합의 자마 추정값을 읽는다(로그인 필요 없음).
// 화면: 씨말별 혈통예측 내역(s_sire_simul2.jsp) → 추정 스피드유전자형·종합등급·유전자조합등급(GCV)·배합등급·도시지·근교계수·자마 체고·체중,
//       배합두수의 링크(s_sire_simul_nick.jsp) → 혈통이 비슷한 경주마들의 성적.
// 등급 비율 같은 기준 글은 코드에 두지 않고 그때그때 화면에서 읽는다.
const studbook = require('./studbook');
const { sleep } = require('../core');

const { rowsOf, padNo } = studbook;
const DIR = '/html/cross/blood_predict/';
const urlOf = (sire, dam) => `${studbook.base()}${DIR}s_sire_simul2.jsp?hr_type=1:1&hr_name=${padNo(sire)}&m_hr_name=${padNo(dam)}`;

// ── 유전자형: 부모에게서 하나씩 받는다. g+ = GG·AG 반반, ag+ = GG·AG·AA 1:2:1, a+ = AA·AG 반반
const DIST = { GG: { GG: 1 }, AG: { AG: 1 }, AA: { AA: 1 }, 'g+': { GG: 0.5, AG: 0.5 }, 'ag+': { GG: 0.25, AG: 0.5, AA: 0.25 }, 'a+': { AA: 0.5, AG: 0.5 } };
const codeOf = v => {
  const t = String(v || '').replace(/\s+/g, '');
  if (/^(g|a|ag|ga)\+$/i.test(t)) return t.toLowerCase().replace('ga+', 'ag+');
  if (/^(GG|AA|AG|GA)$/i.test(t)) return t.toUpperCase().replace('GA', 'AG');
  return '';
};
// 추정 유전자형 풀이 → { code, dist, text } (모르면 null)
function geno(v) {
  const code = codeOf(v), dist = DIST[code];
  if (!dist) return null;
  return { code, dist, text: ['GG', 'AG', 'AA'].filter(g => dist[g]).map(g => `${g} ${Math.round(dist[g] * 100)}%`).join('·') };
}
// 부모 유전자형(실측 표기 AA·AG·GG)으로 직접 구한 자마 확률 — 화면 값이 없을 때·맞춰 볼 때
function cross(a, b) {
  const p = [a, b].map(codeOf);
  if (p.some(x => !/^(AA|AG|GG)$/.test(x))) return null;
  const g = p.map(x => (x === 'GG' ? 1 : x === 'AG' ? 0.5 : 0));
  const d = { GG: g[0] * g[1], AA: (1 - g[0]) * (1 - g[1]) };
  d.AG = 1 - d.GG - d.AA;
  const code = Object.keys(DIST).find(k => ['GG', 'AG', 'AA'].every(x => Math.abs((DIST[k][x] || 0) - d[x]) < 1e-9)) || '';
  return geno(code);
}
const RANGE = { GG: '단거리', AG: '중거리', AA: '장거리' };
const rangeText = g => (!g ? '' : g.code in RANGE ? RANGE[g.code] : { 'g+': '단거리~중거리', 'ag+': '중거리 중심(단·장거리도 가능)', 'a+': '중거리~장거리' }[g.code] || '');
// 실측 유전자형이 추정과 맞는지: { p: 확률, ok, text }
function against(actual, est) {
  const a = codeOf(actual);
  if (!est || !/^(AA|AG|GG)$/.test(a)) return null;
  const p = est.dist[a] || 0;
  return { p, ok: p > 0, text: p > 0 ? `추정 ${est.code}에서 ${a}가 나올 확률 ${Math.round(p * 100)}%` : `부모 유전자형으로는 ${a}가 나올 수 없음 — 혈통·유전자 자료 확인 필요` };
}

// 화면이 ‘Sample'S Pride’처럼 소유격 S 를 대문자로 적은 것을 바로잡는다
const pretty = s => String(s || '').replace(/(['′’])S\b/g, '$1s').trim();
const num = v => { const m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
// 머리글: ‘가짜부마 (0012345) ○○계 / 체중 574 체고 161 평균우승거리(AWD) 1580 체고유전자형 AA 스피드유전자형 AG 육종가 150(0.98)’ — 없는 값은 비어 있음
function sireHead(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const a = t.match(/([^\s()]+(?: [^\s()]+)*) \((\d{4,7})\)\s*(.{0,40}?)\s*체중\s*([\d.]*)\s*체고\s*([\d.]*)\s*평균우승거리\(AWD\)\s*([\d.,]*)\s*체고유전자형\s*([A-Za-z+-]*)\s*스피드유전자형\s*([A-Za-z+-]*)\s*육종가\s*(-?[\d.]*)\s*(?:\(\s*([\d.]+)\s*\))?/);
  if (!a) return null;
  return { no: padNo(a[2]), line: pretty(a[3].replace(/계$/, '')), weight: num(a[4]), height: num(a[5]), awd: num(a[6]), hgeno: codeOf(a[7]), mstn: codeOf(a[8]), bv: num(a[9]), acc: num(a[10]) };
}
function parseMate(pg, sireNo, damNo) {
  const row = rowsOf(pg.tables, ['씨말', '배합등급', '종합등급'])[0];
  const scale = (String(pg.text || '').match(/A\s*\+?\s*\(\s*상위[^\n]*순/) || [])[0] || '';
  const sire = sireHead(pg.text);
  if (!row) return { none: true, sire, scale };
  const bv = String(row['육종가(정확도)'] || row['육종가'] || '');
  const link = (pg.links || []).find(a => /s_sire_simul_nick\.jsp/i.test(a.h));
  const v = k => String(row[k] || '').trim();
  const est = geno(v('자마스피드형'));
  const dam = { no: padNo(damNo), name: v('씨말'), line: pretty(v('부계열')), weight: num(v('체중')), height: num(v('체고')), hgeno: codeOf(v('체고유전자형')), awd: num(v('AWD')), bv: num(bv), acc: num((bv.match(/\(([^)]*)\)/) || [])[1]), mstn: codeOf(v('스피드형')) };
  return {
    sire: { ...(sire || {}), no: padNo(sireNo) }, dam, scale,
    foal: { grade: v('종합등급'), gcv: v('GCV'), mate: v('배합등급'), csi: num(v('혈통유사도')), n: num(v('배합두수')), mstn: v('자마스피드형'), geno: est || cross(sire && sire.mstn, dam.mstn),
      height: v('자마체고'), weight: num(v('자마체중')), dp: ['B', 'I', 'C', 'S', 'P'].map(k => num(v(k))), di: num(v('DI')), cd: num(v('CD')), coi: num(v('근교계수(%)')), cross: v('근친교배') },
    nickUrl: link ? link.h : '',
  };
}
async function mate(sireNo, damNo) {
  const pg = await studbook.readPage(urlOf(sireNo, damNo));
  if (pg.login) throw new Error(pg.why || '말혈통정보가 로그인을 요구했습니다');
  return parseMate(pg, sireNo, damNo);
}
// 혈통이 비슷한 경주마(배합등급을 낼 때 쓴 말들). self: 이 말 자신이 들어 있는지
function parseSimilar(pg, { name = '', born = '' } = {}) {
  const nm = s => String(s || '').replace(/\(.*$/, '').replace(/\s+/g, '');
  return rowsOf(pg.tables, ['마명', 'RI', 'CSI']).filter(r => r['마명']).map(r => ({ name: nm(r['마명']), born: r['생년'], sex: r['성별'], sire: pretty(r['부마']), dam: pretty(r['모마']), n: num(r['출전']), w: num(r['1위']), p2: num(r['2위']),
    prize: r['수득상금'], ri: num(r['RI']), awd: num(r['AWD']), cls: r['클래스'], csi: num(r['CSI']), self: !!name && nm(r['마명']) === nm(name) && (!born || !r['생년'] || String(r['생년']).slice(0, 4) === String(born).slice(0, 4)) }));
}
// 화면은 15두씩 끊어 보여 주므로 사이트의 ‘검색수’ 칸(linecount)으로 한 번에 읽는다. 주소의 한글은 EUC-KR 이라 다시 만들지 않고 뒤에 붙인다
const wide = url => (/[?&]linecount=/.test(url) ? url : `${url}&linecount=100`);
async function similar(url, me) {
  await sleep(studbook.PACE());
  const pg = await studbook.readPage(wide(url));
  return pg.login ? [] : parseSimilar(pg, me);
}

module.exports = { mate, similar, parseMate, parseSimilar, sireHead, geno, cross, against, rangeText, codeOf, urlOf, RANGE };
