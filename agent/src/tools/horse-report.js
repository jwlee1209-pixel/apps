'use strict';
// 말 종합평가 보고서(Word, A4 세로) — 표·숫자는 모은 자료(horse.js)에서 넣고, 평가 글(종합 평가·분석 의견)은 비서가 쓴 것을 싣는다.
// 사람 이름은 조교사만(마주·생산자·기수 이름은 싣지 않음).
const fs = require('fs');
const path = require('path');
const docx = require('docx');
const horse = require('./horse');
const knicks3 = require('./knicks3');
const equimetre = require('./equimetre');
const { clock, stakesOf, kinMissing } = require('./profile');
const R = require('./equimetre-report');
const { kinBlocks } = require('./kin-report');
const { knBlocks, wordOf, prose, P, run, H1, H2, cap, bullet, dash, W, FONT } = R;
const { dataPath, fmtKst, note } = require('../core');

const { Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, AlignmentType, VerticalAlign, VerticalMergeType, LineRuleType } = docx;
const ko = n => Number(n).toLocaleString('ko-KR');
const md = s => String(s || '').slice(5).replace('-', '/');
const ymd = s => String(s || '').slice(2).replace(/-/g, '.');
const m1 = v => (v ? `${ko(v)}m` : '-');
// 작은 표는 쪽 사이에서 갈라지지 않게, 바로 뒤의 풀이 글(또는 빈 줄)과도 붙여 둔다
const grid = (rows, o = {}) => R.grid(rows, { keep: rows.length <= 16 ? 'all' : false, ...o });
const kv = (pairs, o = {}) => R.kv(pairs, { keep: 'all', ...o });
const gap = () => new Paragraph({ spacing: { before: 0, after: 0, line: 160, lineRule: LineRuleType.EXACT }, children: [] });   // 표 뒤의 좁은 빈 줄
const small = (t, keepNext = false) => new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 20 }, keepNext, keepLines: true, children: [run(t, { size: 17, color: '5B6675' })] });

// 5대 혈통표: 위쪽 절반이 부계, 아래쪽이 모계. 셰프드라스 표시는 이름 뒤 { }, 근친 공통선조는 굵게
const LINE = { style: BorderStyle.SINGLE, size: 4, color: 'B8C2CC' };
function pedigree(gens) {
  const cw = [1560, 1780, 1960, 2080]; cw.push(W - cw.reduce((a, b) => a + b, 0));
  const size = [18, 16, 15, 14, 14], edge = { top: LINE, bottom: LINE, left: LINE, right: LINE }, exact = line => ({ before: 0, after: 0, line, lineRule: LineRuleType.EXACT });
  // 줄마다 칸을 모두 적고(이어지는 칸은 빈 문단) ‘다음과 함께’를 걸어 표가 두 쪽으로 갈라지지 않게 한다
  const cell = (g, r) => {
    const span = 32 / gens[g].length, i = Math.floor(r / span), top = r % span === 0, x = gens[g][i], male = i % 2 === 0;
    return new TableCell({ width: { size: cw[g], type: WidthType.DXA }, verticalMerge: span > 1 ? (top ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE) : undefined, borders: edge, verticalAlign: VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill: male ? 'EDF4FA' : 'FCF3F0', color: 'auto' }, margins: { top: 0, bottom: 0, left: 60, right: 40 },
      children: [new Paragraph({ keepNext: true, spacing: exact(top && g < 2 ? 260 : 215), children: top ? [new TextRun({ text: x.name || '-', font: FONT, size: size[g], bold: x.inbred || g === 0, color: x.inbred ? '0B5CAD' : undefined }), ...(x.mark ? [new TextRun({ text: ` {${x.mark}}`, font: FONT, size: size[g], color: '0E7C74' })] : [])] : [] })] });
  };
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: ['1대', '2대', '3대', '4대', '5대'].map((t, g) => new TableCell({ width: { size: cw[g], type: WidthType.DXA }, borders: edge, shading: { type: ShadingType.CLEAR, fill: 'E3EEEC', color: 'auto' },
    children: [new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: exact(240), children: [new TextRun({ text: t, font: FONT, size: 16, bold: true })] })] })) });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows: [head, ...Array.from({ length: 32 }, (_, r) => new TableRow({ cantSplit: true, children: [0, 1, 2, 3, 4].map(g => cell(g, r)) }))] });
}

// ── 프로필 탭(로그인)에서 온 표들
const pc = v => (v == null ? '-' : `${v}%`);
const man = v => (v == null || v === '' ? '-' : ko(Math.round(Number(String(v).replace(/[^\d.]/g, '')) / 1e4)));   // 원 → 만원
const parkOf = t => (/서울/.test(t) ? '서울' : /제주/.test(t) ? '제주' : /부산|부경|영천/.test(t) ? '부경' : t);
function ancestorBlocks(A) {
  const P = A.prof, k = A.k3, w = A.awd || {};
  if (!P || !P.anc) return [];
  const parent = { 부마: (k && k.sire.mstn) || '미확인', 모마: (k && k.dam.mstn) || '미확인' };
  const nm = a => { const g = a.mstn || parent[a.pos]; return `${a.name || '-'}${g ? `(${g})` : ''}`; };
  const side = (t, x) => (x ? `${t} ${ko(x.m)}m(${x.n}두)` : `${t} 자료 없음`);
  return [H2('3대 조상의 경주 성적'), grid([['관계', '마명', '생산국·생년', '전적(1·2·3위)', '상금', '평균\n우승거리'], ...P.anc.map(a => [a.pos, nm(a), [a.cty, a.born].filter(Boolean).join(' ') || '-', horse.recOf(a), a.prize || '-', m1(a.awd)])], { widths: [8, 14, 8, 10, 11, 7], size: 15, mark: [1, 2] }),
    cap(`평균우승거리가 있는 조상의 단순 평균: ${side('부계', w.sire)} · ${side('모계', w.dam)}. 외국 경주마는 외국 성적 기준임.`)];
}
function distBlocks(A) {
  const D = A.prof && A.prof.home && A.prof.home.dist, S = A.stats;
  if (!D || !D.length) return S.dist.length ? [H2('거리별'), grid([['거리', '출전', '1착', '2착', '3착', '평균 착순', '최고 기록'], ...S.dist.map(d => [m1(d.dist), d.n, d.w, d.p2, d.p3, d.avg != null ? `${d.avg}/${d.field}두` : '-', d.best ? `${d.best}(${ymd(d.bestDate)})` : '-'])], { widths: [6, 5, 4, 4, 4, 8, 12], size: 16 }), gap()] : [];
  const tails = [...new Set(D.map(d => (d.tail == null ? '' : d.tail < 20 ? 'G1F' : 'G2F')).filter(Boolean))].sort();
  const rows = D.map(d => {   // 3착·평균 착순은 경주성적 탭에서(출전 횟수가 맞을 때만)
    const R = A.races.filter(r => r.dist === d.dist && parkOf(r.park) === parkOf(d.park)), f = R.filter(r => r.rank), ok = R.length === d.n;
    return [`${parkOf(d.park)} ${m1(d.dist)}`, dash(d.n), `${d.w ?? '-'}·${d.p2 ?? '-'}·${ok ? R.filter(r => r.rank === 3).length : '-'}`, ok && f.length ? (f.reduce((a, r) => a + r.rank, 0) / f.length).toFixed(1) : '-', clock(d.avg), clock(d.best), clock(d.last), clock(d.s1f), clock(d.g3f), clock(d.tail)].map(dash);
  });
  return [H2('거리별 기록'), grid([['경마장·거리', '출전', '1·2·3착', '평균\n착순', '평균\n기록', '최고\n기록', '최근\n기록', '평균\nS1F', '평균\nG3F', `평균\n${tails.join('·') || 'G1F'}`], ...rows], { widths: [10, 4, 7, 5, 6, 6, 6, 5, 5, 6], size: 15 }),
    cap(`프로필 탭의 값(기록은 분:초, 구간은 초).${tails.length > 1 ? ' 맨 끝 칸은 20초보다 짧으면 G1F, 길면 G2F.' : ''}${D.some(d => /부산/.test(d.park)) ? ' 부경에는 영천 경주도 들어 있음.' : ''}`)];
}
function homeBlocks(A) {
  const Hm = A.prof && A.prof.home, K = [];
  if (!Hm) return K;
  const L = [...Hm.track.map(x => ['주로', x]), ...Hm.grade.map(x => ['등급', x])];
  if (L.length) K.push(H2('주로상태·등급별'), grid([['구분', '항목', '출전', '1착', '2착', '3착', '승률', '복승률', '3위 안', '평균\n우승거리', '출전당 상금\n(만원)'], ...L.map(([t, x]) => [t, x.k, x.n, x.w, x.p2, x.p3, pc(x.winPct), pc(x.topPct), pc(x.showPct), m1(x.awd), man(x.per)].map(dash))], { widths: [5, 9, 5, 4, 4, 4, 5, 6, 6, 7, 8], size: 15 }), cap('프로필 탭의 값. 출전이 적은 칸은 경향으로 보지 않음.'));
  if (Hm.stakes.length) K.push(H2(`대상경주 등 주요성적${Hm.stakes.length > 12 ? '(최근 12번)' : ''}`), grid([['경주일', '경주명', '거리', '등급', '착순', '기록', '상금\n(만원)', '부담', '마체중'], ...Hm.stakes.slice(0, 12).map(x => [ymd(x.date), x.name, m1(x.dist), x.grade, `${x.rank ?? '-'}/${x.runners ?? '-'}`, x.time, man(x.prize), x.wt, x.body].map(dash))], { widths: [7, 16, 6, 7, 5, 6, 7, 4, 5], left: [1], size: 15 }), gap());
  return K;
}
function abroadBlocks(A) {
  const B = A.prof && A.prof.abroad, K = [];
  if (!B) return K;
  if (B.rec) {
    K.push(H2('외국 경주 성적'), kv([['전적', B.rec], ['상금', B.prize || '-'], ['블랙타입', B.black ? `${String(B.black).replace(/[()]/g, '')}(1·2·3위)` : '-'], ['평균우승거리', m1(B.awd)]]), gap());
    const Y = B.age.filter(x => !/계/.test(x.year));
    const cur = (String(B.prize).match(/[A-Z]{3}/) || [])[0], odd = [...new Set(Y.map(x => x.cur).filter(c => c && cur && c !== cur))];   // 사이트가 합계와 연도별 통화를 다르게 적은 경우
    if (Y.length) K.push(grid([['연도', '연령', '출전', '1위', '2위', '3위', '평균우승거리', '상금'], ...Y.map(x => [x.year, x.age ? `${x.age}세` : '', x.n, x.w, x.p2, x.p3, m1(x.awd), x.prize ? `${x.prize} ${x.cur || ''}`.trim() : ''].map(dash))], { size: 16 }), odd.length ? cap(`상금 통화가 말혈통정보 안에서 다르게 적혀 있음(합계 ${cur}, 연도별 ${odd.join('·')}).`) : gap());
  }
  if (B.stakes.length) {
    const s = stakesOf(B.stakes, 14);
    K.push(H2(`수상·주요 경주${s.total > s.list.length ? `(${s.total}건 가운데 ${s.list.length}건)` : ''}`), grid([['연도', '나라', '순위', '경마장', '내용'], ...s.list.map(x => [x.year, x.cty, x.rank ? `${x.rank}위` : '', x.park, x.what].map(dash))], { widths: [6, 4, 4, 9, 24], left: [3, 4], size: 15 }), gap());
  }
  return K;
}
function foalBlocks(A) {
  const F = A.prof && A.prof.foals, K = [];
  if (!F) return K;
  const L = [['국내', F.home], ['외국', F.abroad]].filter(x => x[1]);
  if (L.length) K.push(grid([['구분', '생산', '출전', '우승', '전적', '승률', '복승률', '평균\n우승거리', '대상경주\n우승'], ...L.map(([t, f]) => [t, `${dash(f.born)}두`, `${dash(f.ran)}두`, `${dash(f.won)}두${f.wonPct != null ? `(${f.wonPct}%)` : ''}`, f.n != null ? `${ko(f.n)}전 ${dash(f.w)}승` : '-', pc(f.wPct), pc(f.topPct), m1(f.awd), dash(f.big)])], { widths: [5, 6, 6, 8, 11, 5, 6, 7, 8], size: 16 }), cap('우승 두수 옆 비율은 출전 두수 대비. 승률·복승률은 자마들의 출전 횟수 대비.'));
  if (F.dist.length) K.push(H2('자마 거리별 성적(국내)'), grid([['거리', '출전 두수', '우승 두수', '출전', '1착', '승률', '복승률', '출전당 상금\n(만원)'], ...F.dist.map(d => [ko(parseInt(d.k, 10)) + 'm', d.ran, d.won, d.n == null ? '' : ko(d.n), d.w == null ? '' : ko(d.w), pc(d.wPct), pc(d.topPct), man(d.per)].map(dash))], { size: 16 }), gap());
  const best = [...((F.list && F.list.list) || []).slice(0, 10).map(x => ['국내', x]), ...((F.listAbroad && F.listAbroad.list) || []).slice(0, 6).map(x => ['외국', x])];
  if (best.length) {
    const cut = (t, n) => (String(t || '').length > n ? String(t).slice(0, n - 1) + '…' : String(t || ''));
    const col = best.some(x => x[1].best) ? 8 : 7;   // 주요 경력이 모두 비면 그 칸은 뺌
    K.push(H2('주요 자마'), grid([['구분', '마명(MSTN)', '생년·성', (F.list || F.listAbroad).mate, '전적', '상금', '평균\n우승거리', '주요 경력'].slice(0, col), ...best.sort((a, b) => a[0].localeCompare(b[0], 'ko') || a[1].name.localeCompare(b[1].name, 'ko')).map(([t, x]) => [t, `${x.name}(${x.mstn || '미확인'})`, `${x.born} ${x.sex}`, x.mate, horse.recOf(x), t === '국내' && x.prize ? `${man(x.prize)}만원` : x.prize, m1(x.awd), cut(x.best, 60)].slice(0, col).map(dash))], { widths: [3, 11, 5, 8, 8, 9, 5, 21].slice(0, col), left: [7], size: 14 }));
    const v = F.list || F.listAbroad, gapN = F.list && F.list.all && F.home && F.home.ran != null && F.list.ran !== F.home.ran;
    K.push(cap(`${v.all ? '' : '말혈통정보 ‘주요자마’ 목록에서 '}상금이 많은 자마(국내 10두·외국 6두까지)를 마명 가나다순으로 실음.${gapN ? ` 자마 목록의 뛴 자마는 국내 ${F.list.ran}두로 위 합계(${F.home.ran}두)와 다름 — 말혈통정보의 두 표가 서로 다름.` : ''}`));
  }
  return K;
}

async function build(A, { summary = '', sections = [], title } = {}) {
  if (!A || !A.horse) throw new Error('평가 자료가 없습니다(먼저 horse_evaluate)');
  const h = A.horse, f = A.facts || {}, m = A.major || {}, k = A.k3, kn = A.kn, S = A.stats, K = [];
  const mstn = kn && kn.mstn ? kn.mstn : '';
  const nm = `${h.name}(${mstn || 'MSTN 미확인'})`;
  const org = equimetre.crit().org;
  K.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [run(title || `${nm} 종합평가`, { size: 34, bold: true })] }));
  K.push(P(`마번 ${h.hrNo} · ${f.sex} ${f.age != null ? f.age + '세' : ''} · ${f.country}산${m['최종용도'] ? ` · ${m['최종용도']}` : ''}${m['소재지'] ? ` · ${m['소재지']}` : ''}`, { size: 18, color: '374151' }));
  K.push(P(`작성 ${org ? `${org} · ` : ''}길잡이 비서 · 조회 ${fmtKst(new Date(A.at))}`, { size: 18, color: '374151' }));
  const src = [`말혈통정보 개별말정보${A.prof ? '(프로필 포함)' : ''}`, k && 'K-NICKS III 교배프로그램(1:1)', kn && 'K-NICKS 결과 표', A.trn && A.trn.sessions && '공공데이터포털 소속조훈련정보', A.equi.length && '이퀴미터 측정 모음'].filter(Boolean);
  K.push(P(`자료: ${src.join(' · ')}`, { size: 18, color: '5B6675', after: 160 }));

  let n = 1;
  K.push(H1(`${n++}. 종합 평가`));
  const sum = prose(summary);
  K.push(...(sum.length ? sum : [P('(평가 글 없음)')]));
  K.push(H2('한눈에 보기'));
  K.push(grid([['구분', '지표', '값', '위치·뜻'], ...horse.board(A)], { widths: [8, 11, 7, 25], left: [3] }), gap());
  if (A.notes.length) K.push(H2('자료끼리 맞춰 본 것'), ...A.notes.map(bullet));

  K.push(H1(`${n++}. 말 정보`));
  const par = (a, c, y) => [a, [c, y].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  K.push(kv([
    ['마명', `${h.name}${h.en ? `(${h.en})` : ''}`], ['마번 · 국제마번', [h.hrNo, m['국제마번']].filter(Boolean).join(' · ')],
    ['성별·연령', [f.sex, f.age != null ? `${f.age}세` : ''].filter(Boolean).join(' ')], ['생년월일', f.born],
    ['모색 · 품종', [f.color, m['품종']].filter(Boolean).join(' · ')], ['생산국', f.country],
    ['부마', par(f.sire, m['부마명/생산국'], m['부마명/생산년도'])], ['모마', par(f.dam, m['모마명/생산국'], m['모마명/생산년도'])],
    ['외조부', f.damSire], [A.racing === false ? '마지막 소속' : '소속', f.trainer ? `${f.trainer} · ${A.meet}` : ''],
    ['소재지', m['소재지'] || f.place], ['용도', m['최종용도']],
    ['경주성적', [f.record, f.grade, A.prof && A.prof.home && A.prof.home.awd ? `평균우승거리 ${m1(A.prof.home.awd)}` : ''].filter(Boolean).join(' · ')], ['수득상금', f.prize],
    ...(m['외국경주'] ? [['외국 경주', m['외국경주']], ['외국 상금', m['외국경주/수득상금']]] : []),
    ['경주마 등록', /\d/.test(m['경주마등록'] || '') ? m['경주마등록'] : '-'], ['마명 부여일', m['마명부여일']],
  ]), gap());

  // 혈통
  K.push(H1(`${n++}. 혈통`));
  const ped = A.ped;
  if (ped && ped.gens) {
    K.push(H2('5대 혈통표'), pedigree(ped.gens));
    K.push(cap('위쪽이 부계, 아래쪽이 모계. { }는 말혈통정보의 셰프드라스 표시 — B·I·C·S·P(왼쪽일수록 스피드, 오른쪽일수록 스태미나), Q는 우성유전력이 있는 씨수말, R은 우수 씨암말(5대 칸에는 표시가 없음). 파란 굵은 글씨는 근친 공통선조.'));
  } else K.push(P(`5대 혈통표를 읽지 못했음${A.why.ped ? `: ${A.why.ped}` : ''}`));
  const di = ped && ped.di != null ? ped.di : k ? k.foal.di : null, cd = ped && ped.cd != null ? ped.cd : k ? k.foal.cd : null, coi = ped && ped.coi != null ? ped.coi : k ? k.foal.coi : null, dp = (ped && ped.dp) || (k && k.foal.dp);
  const crossed = ped ? [...new Set(ped.cross.map(c => `${c.used ? '*' : ''}${c.text}`))].join(', ') : k ? k.foal.cross : '';
  K.push(H2('도시지·근친'));
  K.push(kv([['도시지 프로필', horse.dpText(dp) || '-'], ['성향', horse.dosageLean(di, cd) || '-'], ['도시지 지수(DI)', di ?? '-'], ['분포 중심(CD)', cd ?? '-'], ['근교계수(5대)', coi != null ? `${coi}%` : '-'], ['근친교배', crossed || (coi != null ? '없음' : '-')]]));
  K.push(cap('DI는 4.0, CD는 1.0 이상이면 스피드, 미만이면 스태미나 쪽으로 기운 것으로 봄(말혈통정보 K-NICKS 설명서). 도시지는 유전자형·부모의 평균우승거리보다 정확도가 낮은 참고 지표임. 근교계수는 6% 이상이면 주의. *는 근교계수 계산에 쓴 공통선조.'));

  K.push(...ancestorBlocks(A));

  // 선대와 후대 성적(프로필 ‘전체’ 화면): 부마·외조부마·모마·외조모마·3대모마
  const kin = kinBlocks({ ...R, grid }, A.prof && A.prof.kin, { mstn: horse.kinTag(A), anc: A.prof && A.prof.anc, races: false });
  if (kin.length) K.push(H1(`${n++}. 선대와 후대 성적`), ...kin);

  // K-NICKS III
  K.push(H1(`${n++}. K-NICKS III 교배프로그램(부마×모마)`));
  if (k) {
    const F = k.foal, g = F.geno, chk = mstn && g ? knicks3.against(mstn, g) : null;
    K.push(P(`${f.sire || '부마'}(${k.sire.mstn || '미확인'}) × ${f.dam || '모마'}(${k.dam.mstn || '미확인'}) 조합을 1:1로 조회한 값. 부모로 미루어 본 추정이며 이 말을 직접 잰 값이 아님.`, { size: 19, keepNext: true }));
    K.push(kv([
      ['종합등급', F.grade || '-'], ['유전자조합등급(GCV)', F.gcv || '-'],
      ['배합등급', `${F.mate || '-'}${F.n != null ? `(비슷한 혈통 ${F.n}두 · 유사도 ${F.csi ?? '-'}%)` : ''}`], ['추정 스피드유전자형', g ? `${F.mstn || g.code}\n${g.text}` : '자료 없음'],
      ['추정 거리 성향', g ? knicks3.rangeText(g) : '자료 없음'], ['실측 MSTN', mstn ? `${mstn}(${knicks3.RANGE[mstn] || '-'})${chk ? `\n${chk.text}` : ''}` : '미확인'],
      ['자마 체고(추정)', F.height || '-'], ['자마 체중(추정)', F.weight ? `${ko(F.weight)}kg(3세 기준)` : '-'],
    ]));
    K.push(cap(`${k.scale ? `등급 비율: ${k.scale}. ` : ''}GCV는 유전자조합으로 가능한 최대 등급, 배합등급은 혈통이 비슷한 경주마의 상금 지수(RI) 평균으로 낸 등급(유전자 정보 미포함).`));
    const pr = (t, name, x) => [t, `${name || '-'}(${x.mstn || '미확인'})`, x.line ? `${x.line}계` : '-', x.bv != null ? `${x.bv}${x.acc != null ? `(${x.acc})` : ''}` : '-', x.mstn || '-', x.hgeno || '-', m1(x.awd), dash(x.weight), dash(x.height)];
    K.push(H2('부모'), grid([['구분', '마명', '부계열', '육종가\n(정확도)', '스피드\n유전자형', '체고\n유전자형', '평균\n우승거리', '체중', '체고'], pr('부마', f.sire, k.sire), pr('모마', f.dam, k.dam)], { widths: [4, 11, 9, 7, 6, 6, 7, 5, 5], size: 16 }), cap('육종가는 평균 100·표준편차 20 척도(본마의 종합육종가와 척도가 다름).'));
    if (k.similar.length) {
      const top = k.similar.slice().sort((a, b) => (b.csi || 0) - (a.csi || 0)).slice(0, 12);
      if (!top.some(x => x.self)) { const me = k.similar.find(x => x.self); if (me) top.push(me); }
      top.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      K.push(H2('혈통이 비슷한 말들의 성적(배합등급의 바탕)'));
      K.push(grid([['마명(MSTN)', '생년·성', '부마 × 모마', '출전', '1·2위', 'RI', '평균\n우승거리', '클래스', '유사도'],
        ...top.map(x => [`${x.name}(${(x.self ? mstn : x.mstn) || '미확인'})`, `${x.born || '-'} ${x.sex || ''}`, `${x.sire} × ${x.dam}`, dash(x.n), `${x.w ?? 0}·${x.p2 ?? 0}`, dash(x.ri), m1(x.awd), dash(x.cls), x.csi != null ? `${x.csi}%` : '-'])],
      { widths: [11, 6, 17, 4, 5, 5, 7, 6, 5], mark: top.map((x, i) => (x.self ? i + 1 : -1)).filter(i => i > 0), size: 15 }));
      K.push(cap(`마명 가나다순${k.similar.length > top.length ? `(${k.similar.length}두 가운데 유사도 높은 ${top.length}두)` : ''}. 색칠한 줄은 이 말. RI는 출전당 상금 지수(평균 1), 유사도는 전형제 100%·반형제 50%. 클래스 SW·SP는 대상경주 우승·입상, W는 우승, np는 입상 없음.`));
    }
  } else K.push(P(`조회하지 못했음: ${A.why.k3 || '-'}`), gap());

  // 본마 유전 평가
  const ebv = A.ebv || [];
  if (kn || ebv.length) K.push(H1(`${n++}. 본마 유전 평가`));
  if (kn) K.push(H2('K-NICKS 결과 표'), ...knBlocks(kn, A.rank, A.q90, { pct: horse.topText, keep: 'all' }));
  if (ebv.length) {
    const v = (x, a, r) => (x ? `${x}${r.kind === '주파기록' ? '초' : ''}${a ? `(${a})` : ''}` : '-');
    K.push(H2('말혈통정보 육종가'), grid([['평가 기준', '구분', '단거리\n(1,400m 이하)', '중장거리\n(1,400m 초과)', '전체 거리'], ...ebv.flatMap(e => e.rows.map(r => [e.ym, r.kind, v(r.sp, r.spAcc, r), v(r.lg, r.lgAcc, r), v(r.all, r.allAcc, r)]))], { widths: [7, 8, 9, 9, 9], size: 16 }));
    K.push(cap('괄호는 정확도(최대 1). 수득상금 육종가는 평균 100·표준편차 20으로 클수록, 주파기록 육종가는 집단 평균 대비 초로 낮을수록 우수함(말혈통정보, 한 해 두 번 평가). K-NICKS 결과 표의 종합육종가와는 척도가 다름.'));
  }

  // 경주
  K.push(H1(`${n++}. 경주 성적`));
  if (A.races.length) {
    K.push(grid([['경주일', '경마장', '거리', '등급', '착순', '차', '기록', 'S1F', 'G3F', 'G1F', '주로', '부담', '마체중'],
      ...A.races.slice(0, 12).map(r => [ymd(r.date), dash(r.park), m1(r.dist), dash(r.grade), `${r.rank || r.rankText || '-'}/${dash(r.runners)}`, dash(r.margin), dash(r.time), dash(r.s1f), dash(r.g3f), dash(r.g1f), dash(r.track), dash(r.wt), dash(r.body)])], { size: 15 }));
    if (A.races.length > 12) K.push(cap(`최근 12번만 실음(읽은 경주 ${A.races.length}번).`)); else K.push(gap());
    K.push(...distBlocks(A), ...homeBlocks(A));
  } else K.push(P(!A.abroad ? '경주 성적 없음(미출주)' : A.prof && A.prof.abroad && A.prof.abroad.rec ? '국내 경주 성적 없음(외국 성적은 아래)' : `국내 경주 성적 없음 · 외국 ${A.abroad}`));
  if (A.ages.length) {
    K.push(H2('연령별 지수'), grid([['연령', '연도', '출전', '1위', '2위', '대상\n우승', '평균\n우승거리', 'RI', 'CPI', 'SPR', '속도지수\n평균', '속도지수\n최대'], ...A.ages.map(x => [x.age, x.year, x.n, x.w, x.p2, x.big, x.awd ? m1(+x.awd) : '-', x.ri, x.cpi, x.spr, x.si, x.siMax].map(dash))], { size: 16 }));
    K.push(cap('RI: 같은 연도·산지·경마장·연령의 출전당 상금 평균이 1. CPI: 한 해 상금 ÷ 경주마 평균 상금. SPR: CPI의 백분위(클수록 우수). 속도지수: 최근 3년 우승마 평균 기록이 100, 0.2초마다 1.'));
  }

  K.push(...abroadBlocks(A));
  // 자마(번식마)
  const foals = foalBlocks(A);
  if (foals.length) K.push(H1(`${n++}. 자마 성적`), ...foals);

  // 조교
  K.push(H1(`${n++}. 조교`));
  const pub = !!(A.trn && A.trn.sessions);
  const wk = A.weeks || [];
  if (wk.some(w => w.days || w.gDays || w.swim)) {
    K.push(H2('최근 4주'), grid(pub ? [['주', '조교 일수', '시간(분)', '수영', '조교 일수\n(공공)', '시간(분)\n(공공)', '구보\n(공공)', '습보\n(공공)'], ...wk.map(w => [`${md(w.from)}~${md(w.to)}`, w.days, w.min, w.swim, w.gDays, w.gMin, w.c, w.g])]
      : [['주', '조교 일수', '시간(분)', '수영'], ...wk.map(w => [`${md(w.from)}~${md(w.to)}`, w.days, w.min, w.swim])], { size: 16 }));
    K.push(cap(`${pub ? `앞쪽은 말혈통정보 훈련내역, ‘공공’은 공공데이터포털 「한국마사회_소속조훈련정보」(${A.meet})` : '말혈통정보 훈련내역'}. 마지막 조교 ${A.lastTrain || '-'}${pub ? ` · 마지막 습보 ${A.trn.lastGallop || '없음'}` : ''}.`));
  } else K.push(P(`최근 4주 조교 기록 없음${A.lastTrain ? `(마지막 조교 ${A.lastTrain})` : ''}`));
  if (pub && A.herd) {
    const H = A.herd, me = { gallops: A.trn.gallops, canters: A.trn.canters, minutes: A.trn.minutes, days: A.trn.days };
    K.push(H2(`${A.meet} 경주마와 비교(28일)`), grid([['지표', '이 말', `${ko(H.n)}두 가운데값`, '많은 순 자리'], ...[['습보', 'gallops', '회'], ['구보', 'canters', '회'], ['조교 시간', 'minutes', '분'], ['조교 일수', 'days', '일']].map(([t, x, u]) => [t, `${ko(me[x])}${u}`, `${ko(H.med[x])}${u}`, H.top[x] ? horse.topText(H.top[x]) : '비교 안 함'])], { widths: [8, 8, 10, 10], size: 16 }));
    K.push(cap(`같은 기간 조교 ${H.minDays}일 이상인 말들. 조교 양은 상태·출전 간격에 따라 달라 능력의 높낮이를 뜻하지 않음.`));
  }
  if (pub && A.trnLog.length) {
    K.push(H2('조교 일지(공공데이터, 최근 것부터)'), grid([['날짜', '시각', '구보', '습보', '시간(분)', '기승자'], ...A.trnLog.slice(0, 14).map(r => [md(r.date), [r.st, r.sp].filter(Boolean).join('~') || '-', r.c, r.g, r.min, horse.RIDER[r.pr] || dash(r.pr)])], { widths: [6, 11, 5, 5, 7, 8], size: 16 }));
    K.push(cap(`기승자 구분별 28일 횟수: ${horse.ridersText(A.trn.riders) || '-'}.`));
  }
  if (A.why.trn) K.push(P(`공공데이터 조교를 넣지 못했음: ${A.why.trn}`, { size: 18, color: '5B6675' }));
  if (A.tests.length) K.push(H2('조교검사'), grid([['검사일', '구분', '결과', '기록', '사유'], ...A.tests.slice(-6).map(t => [t.date, t.kind, t.pass, t.time, t.why].map(dash))], { widths: [8, 7, 8, 7, 12], size: 16 }), gap());

  // 건강·이력
  K.push(H1(`${n++}. 건강·이력`));
  const day = s => Date.parse(s + 'T00:00:00Z') / 86400e3, cl = A.clinic.filter(c => day(A.day) - day(c.date) <= 365);
  if (cl.length) K.push(H2(`진료(최근 1년 ${cl.length}건)`), grid([['진료일', '내용', '진료일', '내용'], ...Array.from({ length: Math.ceil(Math.min(cl.length, 24) / 2) }, (_, i) => [cl[2 * i], cl[2 * i + 1]].flatMap(c => (c ? [c.date, c.name] : ['', ''])))], { widths: [6, 14, 6, 14], left: [1, 3], size: 16 }), gap());
  else K.push(bullet('진료(최근 1년): 없음'));
  if (A.places.length) K.push(H2('소재 변동(최근 것부터)'), grid([['소재', '들어온 날', '나간 날', '들어온 까닭'], ...A.places.slice(0, 8).map(p => [p.place, p.in, p.out || '지금', p.inWhy].map(dash))], { widths: [12, 8, 8, 12], size: 16 }), gap());
  if (A.entry.length) K.push(bullet(`출주 예정: ${A.entry.map(e => `${e.date} ${e.park} ${e.no}경주 ${e.dist}m`).join(', ')}`));
  if (S.body) K.push(bullet(`마체중(최근 10전): 마지막 ${S.body.last}kg · ${S.body.min}~${S.body.max}kg`));

  // 이퀴미터
  if (A.equi.length) {
    const { mmss, t2 } = equimetre;
    K.push(H1(`${n++}. 이퀴미터 측정`), grid([['측정일', '종류', '최고속도\n(km/h)', '베스트\n600m(초)', '55%\n회복', 'V200\n(km/h)', '보폭\n(m)', '보빈도'], ...A.equi.map(s => [ymd(s.datetime.slice(0, 10)), s.kind, s.sum.max_speed, s.sum.best_600 != null ? t2(s.sum.best_600) : null, s.sum.rec55 != null ? mmss(s.sum.rec55) : null, s.d.v200, s.sum.sl_vmax, s.sum.sf_vmax].map(dash))], { size: 16 }), cap('측정 모음에 쌓인 최근 5번. 자세한 분석은 이퀴미터 조교 분석 보고서로 봄.'));
  }

  const secs = [].concat(sections || []).filter(s => s && (s.body || s.text));
  if (secs.length) {
    K.push(H1(`${n++}. 분석 의견`));
    for (const s of secs) { if (s.heading) K.push(H2(String(s.heading))); K.push(...prose(s.body || s.text)); }
  }

  K.push(H1('참고'));
  const lost = A.failed.filter(x => !/^프로필/.test(x));   // 프로필은 까닭을 따로 적음
  const refs = [
    '스피드유전자형(MSTN): GG 단거리, AG 중거리, AA 장거리 성향. 소문자에 +가 붙은 추정형은 g+가 GG·AG 반반, ag+가 GG 25%·AG 50%·AA 25%, a+가 AA·AG 반반.',
    '근거의 무게: 실제 경주 > 본마를 직접 평가한 값(실측 MSTN·종합육종가) > 부모 조합 추정(K-NICKS III) > 도시지.',
    `말혈통정보 원문은 집 PC의 horses 폴더(${path.basename(A.file || '')})에 저장됨.`,
    A.prof ? '' : `프로필 탭(3대 조상·선대와 후대 성적·거리별 기록·주로상태별·자마 성적)은 읽지 못해 빠졌음: ${A.why.prof || '-'}`,
    A.prof ? kinMissing(A.prof) : '',
    lost.length ? `읽지 못한 탭: ${lost.join(', ')}` : '',
    '이 평가는 공개 자료와 통계로 본 참고 의견이며 수의학적 진단이나 마권·매매 권유가 아님.',
  ].filter(Boolean);
  K.push(...refs.map((t, i) => small(t, i < refs.length - 1)));   // 한 줄만 다음 쪽으로 넘어가지 않게 묶음

  const buf = await wordOf(K, `${h.name} 종합평가`);
  const safe = String(h.name || '말').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 30) || '말', d = A.day.replace(/-/g, '');
  fs.mkdirSync(dataPath('reports'), { recursive: true });
  let name = `종합평가_${safe}_${d}.docx`;
  for (let i = 2; fs.existsSync(dataPath('reports', name)); i++) name = `종합평가_${safe}_${d}_${i}.docx`;
  fs.writeFileSync(dataPath('reports', name), buf);
  note('보고서', name);
  return { name, buf };
}

module.exports = { build, pedigree };
