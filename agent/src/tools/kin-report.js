'use strict';
// 선대와 후대 성적(말혈통정보 프로필 ‘전체’ 화면) 표들 — 말 종합평가 보고서와 이퀴미터 조교 분석 보고서가 함께 쓴다.
// R: 보고서의 문단·표 만들기(equimetre-report 의 grid·H2·cap·bullet), mstn(이름, 생년, 관계) → 'AG' 또는 ''
const { FEW, KIN, raceOf, prizeOf, awdOf, blackOf, noteOf, siblings, notable, wonText, short, num } = require('./profile');

const ko = n => Number(n).toLocaleString('ko-KR');
const dash = v => (v == null || v === '' ? '-' : String(v));
const pc = v => (v == null ? '-' : `${v}%`);
const m1 = v => (v ? `${ko(v)}m` : '-');
const heads = v => (v == null ? '-' : `${ko(v)}두`);
const byName = (a, b) => a.name.localeCompare(b.name, 'ko') || String(a.born).localeCompare(String(b.born));
const money = k => (!k.prize || !num(k.prize) ? '-' : k.at === '국내' ? `${ko(Math.round(num(k.prize) / 1e4))}만원` : k.prize);

// races: 선대의 경주 성적 표도 넣을지(종합평가 보고서에는 ‘3대 조상의 경주 성적’ 표가 이미 있음)
function kinBlocks(R, kin, { mstn = () => '', anc = null, races = true } = {}) {
  const K = [], { grid, H2, cap, bullet } = R;
  if (!kin || !kin.length) return K;
  const tag = (n, b, r) => `${n || '-'}(${mstn(n, b, r) || '미확인'})`, of = role => kin.find(x => x.role === role);

  if (races) {
    K.push(H2('선대의 경주 성적'), grid([['관계', '마명(MSTN)', '생산국·생년', '전적(1·2·3위)', '상금', '블랙타입\n(1·2·3위)', '평균\n우승거리'],
      ...kin.map(x => [x.role, tag(x.name, x.born, x.role), [x.cty, x.born].filter(Boolean).join(' ') || '-', raceOf(x, anc).join('\n'), prizeOf(x) || '-', blackOf(x) || '-', m1(awdOf(x))])], { widths: [7, 14, 7, 12, 11, 7, 7], size: 15 }));
    K.push(cap('국내 경주마는 국내 성적, 외국 경주마는 외국 성적.'));
  }
  const best = kin.map(x => [x, noteOf(x)]).filter(([, L]) => L.length);
  if (best.length) K.push(H2('선대의 주요 경주·수상'), ...best.map(([x, L]) => bullet(`${x.role} ${tag(x.name, x.born, x.role)}: ${L.join(' / ')}`)));

  // 후대: 선대마다 국내·외국 한 줄씩
  const rows = [], add = (x, at, f) => rows.push([x.role, tag(x.name, x.born, x.role), at, heads(f.born), heads(f.ran), `${heads(f.won)}${f.wonPct != null && f.ran ? `(${f.wonPct}%)` : ''}`, f.n ? `${ko(f.n)}전 ${ko(f.w || 0)}승` : '-', f.n ? pc(f.wPct) : '-', f.n ? pc(f.topPct) : '-', m1(f.awd), f.big && num(f.big) ? f.big : '-']);
  for (const x of kin) {
    const F = x.foals || {};
    if (F.home) add(x, '국내', F.home);
    if (F.abroad) add(x, '외국', F.abroad);
    if (F.bms && x.role === '외조부마') add(x, '외손자마\n(외국)', F.bms);
  }
  if (rows.length) {
    const only = ['부마', '모마'].filter(r => { const x = of(r); return x && x.foals && x.foals.home && x.foals.home.born === 1; });
    K.push(H2('선대의 자마 성적(후대 성적)'), grid([['선대', '마명(MSTN)', '구분', '생산', '출전', '우승', '전적', '승률', '복승률', '평균\n우승거리', '대상경주\n우승'], ...rows], { widths: [7, 13, 6, 6, 6, 8, 10, 4, 5, 6, 7], size: 15 }));
    K.push(cap(`우승 두수 옆 비율은 출전 두수 대비, 승률·복승률은 자마들의 출전 횟수 대비.${only.length ? ` ${only.join('·')}의 국내 자마는 이 말뿐임.` : ''}`));
  }

  // 부마·외조부마 자마의 국내 성적: 거리·연령·주로별로 나란히
  const S = of('부마'), D = of('외조부마'), part = (x, k) => (x && x.foals && x.foals[k]) || [];
  const cell = r => (!r ? ['-', '-', '-'] : [`${ko(r.n)}${r.n < FEW ? '*' : ''}`, pc(r.wPct), pc(r.topPct)]), T = [];
  for (const [name, k] of [['거리', 'dist'], ['연령', 'age'], ['주로', 'track']]) {
    const a = part(S, k), b = part(D, k), keys = [...new Set([...a, ...b].map(r => r.k))];
    if (k === 'dist') keys.sort((x, y) => parseInt(x, 10) - parseInt(y, 10));
    for (const key of keys) {
      const p = a.find(r => r.k === key), q = b.find(r => r.k === key);
      if ((p && p.n >= 10) || (q && q.n >= 10)) T.push([name, /^\d+m$/.test(key) ? m1(parseInt(key, 10)) : key, ...cell(p), ...cell(q)]);   // 둘 다 10회도 안 되는 줄은 뺌
    }
  }
  if (T.length) {
    K.push(H2('부마·외조부마 자마의 국내 성적(거리·연령·주로별)'), grid([['구분', '항목', '부마 자마\n출전', '승률', '복승률', '외조부마 자마\n출전', '승률', '복승률'], ...T], { widths: [5, 8, 9, 6, 6, 10, 6, 6], size: 15 }));
    K.push(cap(`${T.some(r => /\*/.test(r[2] + r[5])) ? `* 출전 ${FEW}회 미만 — 경향으로 보지 않음. ` : ''}자마 전체의 평균이라, 이 말의 실제 기록과 실측 유전자형을 먼저 봄.`));
  }

  // 모마의 자마 가운데 뛴 말(형제자매)
  const M = of('모마'), sib = M ? siblings(M).sort(byName) : [];
  if (sib.length) {
    const col = sib.some(k => k.best) ? 8 : 7, top = sib.slice(0, 16);
    K.push(H2('형제자매(모마의 자마)'), grid([['마명(MSTN)', '생년·성', '부마', '전적(1·2·3위)', '상금', '등급', '평균\n우승거리', '주요 경력'].slice(0, col), ...top.map(k => [tag(k.name, k.born), `${k.born} ${k.sex}`, k.mate, wonText(k), money(k), k.cls ? `${k.cls}${/^\d$/.test(k.cls) ? '군' : ''}` : k.at === '외국' ? '외국' : '-', m1(k.awd), dash(short(k.best, 60))].slice(0, col))], { widths: [12, 6, 9, 10, 9, 5, 6, 17].slice(0, col), left: col === 8 ? [7] : [], size: 14 }));
    K.push(cap(`뛴 말만 마명 가나다순${sib.length > top.length ? `(${sib.length}두 가운데 ${top.length}두)` : ''}. 이 말은 뺌.`));
  }
  // 외조모마·3대모마 아래의 주요 말
  const far = ['외조모마', '3대모마'].flatMap(r => { const x = of(r); return x ? notable(x, 5).map(k => ({ ...k, from: `${r}의 ${KIN[k.depth] || '후손'}` })) : []; });
  if (far.length) {
    const col = far.some(k => k.best) ? 7 : 6;
    K.push(H2('외조모마·3대모마 계열의 주요 말'), grid([['마명(MSTN)', '관계', '생년·성', '부마', '전적(1·2·3위)', '평균\n우승거리', '주요 경력'].slice(0, col), ...far.sort(byName).map(k => [tag(k.name, k.born), k.from, `${k.born} ${k.sex}`, k.mate, wonText(k), m1(k.awd), dash(short(k.best, 70))].slice(0, col))], { widths: [12, 10, 6, 9, 9, 6, 20].slice(0, col), left: col === 7 ? [6] : [], size: 14 }));
    K.push(cap(`대상경주 입상이 있는 말을 먼저, 없으면 3승 이상인 말을 계열마다 5두까지. 마명 가나다순.`));
  }
  return K;
}

module.exports = { kinBlocks };
