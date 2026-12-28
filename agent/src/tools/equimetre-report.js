'use strict';
// 이퀴미터 조교 분석 보고서(Word, A4 세로) — 표·숫자는 분석 자료에서 넣고, 판정 글(종합 판정·분석 의견)은 비서가 쓴 것을 싣는다.
// 사람 이름은 조교사만(마주·생산자·기수 이름은 싣지 않음).
const fs = require('fs');
const path = require('path');
const docx = require('docx');
const eq = require('./equimetre');
const knicks = require('./knicks');
const { bodyBlocks } = require('./report');
const { kinBlocks } = require('./kin-report');
const { kinMissing } = require('./profile');
const { dataPath, fmtKst, note } = require('../core');

const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, LevelFormat, AlignmentType, VerticalAlign } = docx;
const FONT = { ascii: 'Malgun Gothic', hAnsi: 'Malgun Gothic', eastAsia: '맑은 고딕', cs: 'Malgun Gothic' };
const M = 1134;                    // 여백 2cm
const W = 11906 - 2 * M;           // 본문 폭(DXA)
const B = { style: BorderStyle.SINGLE, size: 4, color: 'B8C2CC' };
const HEAD = 'E3EEEC', LAB = 'F3F4F6', MINE = 'FFF4D6';
const { mmss, t2, r1 } = eq;
const dash = v => (v == null || v === '' ? '-' : String(v));
const n1 = v => (v == null || v === '' || !isFinite(v) ? '-' : Number(v).toFixed(1));   // 속도·시간
const n2 = v => (v == null || v === '' || !isFinite(v) ? '-' : Number(v).toFixed(2));   // 보폭·보빈도
const wlen = s => [...String(s || '')].reduce((a, ch) => a + (/[ᄀ-￿]/.test(ch) ? 2 : 1), 0);

const run = (t, o = {}) => new TextRun({ text: String(t), font: FONT, size: o.size || 20, bold: !!o.bold, color: o.color });
const P = (t, o = {}) => new Paragraph({ keepNext: !!o.keepNext, spacing: { after: o.after ?? 60 }, alignment: o.center ? AlignmentType.CENTER : undefined, children: [run(t, o)] });
const H1 = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [run(t, { size: 26, bold: true })] });
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t, { size: 22, bold: true })] });
const cap = t => new Paragraph({ spacing: { before: 40, after: 140 }, children: [run(t, { size: 16, color: '5B6675' })] });
const bullet = t => new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 40 }, children: [run(t)] });

// 칸 안의 글: 줄바꿈(\n)은 줄로
function cellKids(text, { size = 17, bold = false, center = true, keepNext = false } = {}) {
  const lines = String(text == null ? '' : text).split('\n');
  return [new Paragraph({ keepNext, alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT, children: lines.map((l, i) => new TextRun({ text: l, font: FONT, size, bold, break: i ? 1 : 0 })) })];
}
// 표: rows[0]이 머리. widths 를 안 주면 글자 길이로 나눈다. mark: 강조할 줄 번호들, left: 왼쪽 정렬 열들, keep: 한 쪽에 모아 둠(작은 표, 'all' 이면 바로 뒤 문단까지)
function grid(rows, { widths, mark = [], left = [], size = 17, head = true, keep = false } = {}) {
  const n = Math.max(...rows.map(r => r.length));
  let ws = widths;
  if (!ws) {
    const lens = Array.from({ length: n }, (_, j) => Math.min(28, Math.max(4, ...rows.map(r => Math.max(...String(r[j] ?? '').split('\n').map(wlen))))));
    ws = lens;
  }
  const tot = ws.reduce((a, b) => a + b, 0);
  const cw = ws.map(x => Math.max(420, Math.floor(W * x / tot)));
  cw[cw.indexOf(Math.max(...cw))] += W - cw.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: cw,
    rows: rows.map((r, i) => new TableRow({ tableHeader: head && i === 0, cantSplit: true, children: cw.map((w, j) => new TableCell({
      width: { size: w, type: WidthType.DXA }, borders: { top: B, bottom: B, left: B, right: B }, verticalAlign: VerticalAlign.CENTER,
      shading: head && i === 0 ? { type: ShadingType.CLEAR, fill: HEAD, color: 'auto' } : mark.includes(i) ? { type: ShadingType.CLEAR, fill: MINE, color: 'auto' } : undefined,
      margins: { top: 25, bottom: 25, left: 50, right: 50 },
      children: cellKids(r[j] ?? '', { size, bold: (head && i === 0) || mark.includes(i), center: !left.includes(j), keepNext: keep === 'all' || (keep && i < rows.length - 1) }),
    })) })),
  });
}
// 항목·값 짝 표(한 줄에 두 짝)
function kv(pairs, { size = 18, keep = false } = {}) {
  const rows = [];
  for (let i = 0; i < pairs.length; i += 2) rows.push([pairs[i], pairs[i + 1] || ['', '']]);
  const cw = [Math.round(W * 0.17), Math.round(W * 0.33), Math.round(W * 0.17)];
  cw.push(W - cw[0] - cw[1] - cw[2]);
  const cell = (t, j, i) => new TableCell({ width: { size: cw[j], type: WidthType.DXA }, borders: { top: B, bottom: B, left: B, right: B }, verticalAlign: VerticalAlign.CENTER,
    shading: j % 2 === 0 ? { type: ShadingType.CLEAR, fill: LAB, color: 'auto' } : undefined, margins: { top: 30, bottom: 30, left: 80, right: 80 },
    children: cellKids(t, { size, bold: j % 2 === 0, center: false, keepNext: keep === 'all' || (keep && i < rows.length - 1) }) });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw,
    rows: rows.map(([a, b], i) => new TableRow({ cantSplit: true, children: [cell(a[0], 0, i), cell(dash(a[1]), 1, i), cell(b[0], 2, i), cell(b[0] ? dash(b[1]) : '', 3, i)] })) });
}
const gap = () => new Paragraph({ spacing: { after: 60 }, children: [] });

// 비서가 쓴 글: 줄마다 개조식 항목으로(이미 ‘- ’·번호·표가 있으면 그대로)
function prose(text) {
  const t = String(text || '').trim();
  if (!t) return [];
  const lines = t.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.some(l => /^([-*•]|\d+[.)]|\|)/.test(l))) return bodyBlocks(t);
  return lines.map(bullet);
}

const kmh = (dist, s) => (s ? r1(dist / s * 3.6) : null);
const sexAge = f => [f.sex, f.age != null ? `${f.age}세` : ''].filter(Boolean).join(' ');

function sectRows(me) {
  const sect = (me.sect || []).filter(x => x.speed != null || x.time != null);
  if (!sect.length) return null;
  const full = sect.filter(x => !x.after && x.dist >= 150).length;
  let k = 0, a = 0;
  const heads = sect.map(x => (x.after ? `뒤${++a}` : x.dist < 150 ? `(${x.dist}m)` : String((full - k++) * 200)));
  let fast = -1;
  sect.forEach((x, i) => { if (!x.after && x.dist >= 150 && x.speed != null && (fast < 0 || x.speed > sect[fast].speed)) fast = i; });
  const row = (lab, f) => [lab, ...sect.map(f)];
  return { fast, rows: [['구간', ...heads], row('시간(초)', x => n1(x.time)), row('속도(km/h)', x => n1(x.speed)), row('심박(bpm)', x => dash(x.hr)), row('보폭(m)', x => n2(x.sl)), row('보빈도(회/초)', x => n2(x.sf))] };
}

// K-NICKS 결과 표(본마 평가) 표와 순위 글
function knBlocks(kn, rank, q90, { pct = p => `상위 약 ${p}%`, keep = false } = {}) {
  const out = [], mstn = kn.mstn || '';
  const v = k => (typeof kn[k] === 'number' ? String(r1(kn[k])) : '없음');
  out.push(kv([
    ['종합육종가', `${v('bv_s')}(정확도 ${typeof kn.cd_s === 'number' ? kn.cd_s.toFixed(3) : '-'})`], ['MSTN', mstn || '미확인'],
    ['단거리', v('bv_sp')], ['중장거리(1,400m+)', v('bv_l')],
    ['투턴(1,500m+)', v('bv_l2')], ['주파기록', v('bv_time')],
    ['초반 200m(S1F)', v('s1f')], ['종반 600m(G3F)', v('g3f')],
    ['조숙성', v('precocity')], ['내구성', v('durability')],
    ['유전체육종가(BayesB)', v('bv_bb')], ['브리즈(BayesB)', v('breeze_bb')],
    ['예측 체중(BayesB)', typeof kn.wg_bb === 'number' ? `${r1(kn.wg_bb)}kg` : '없음'], ['평가 방식', kn.gebv === '유전체' ? '유전체 분석' : kn.gebv === '혈통' ? '혈통 기반(유전체 분석 전)' : '-'],
  ], { size: 17, keep }));
  const where = rank ? `순위: ${rank.cohort ? `${rank.cohort.age}세(${rank.cohort.by}년생) ${rank.cohort.genomic ? '유전체 분석마' : '말'} ${rank.cohort.n.toLocaleString('ko-KR')}두 가운데 ${rank.cohort.rank}위(${pct(rank.pctCohort)}), ` : ''}결과 표 ${rank.all.n.toLocaleString('ko-KR')}두 가운데 ${rank.all.rank}위(${pct(rank.pctAll)})${rank.park ? `, ${rank.meet} ${rank.park.n.toLocaleString('ko-KR')}두 가운데 ${rank.park.rank}위(${pct(rank.pctPark)})` : ''}. ` : '';
  const st = knicks.status();
  out.push(cap(`${where}종합육종가는 평균 110·표준편차 20 척도. 기준일 ${kn.date || (st && st.asOf) || '-'}.${q90 ? ` ${q90.by}년생 ${q90.genomic ? '유전체 분석마' : '말'} ${q90.n}두의 상위 10% 경계는 ${q90.q90}.` : ''}`));
  return out;
}

// 본문 조각들 → Word 파일(A4 세로)
function wordOf(children, title) {
  return Packer.toBuffer(new Document({
    creator: '길잡이 비서', title,
    styles: {
      default: { document: { run: { font: FONT, size: 20 }, paragraph: { spacing: { line: 276 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 34, bold: true }, paragraph: { spacing: { before: 0, after: 100 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: '0E7C74' }, paragraph: { spacing: { before: 260, after: 100 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 22, bold: true }, paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: M, bottom: M, left: M, right: M } } }, children }],
  }));
}

async function build(A, { summary = '', sections = [], title } = {}) {
  if (!A || !A.me) throw new Error('분석 자료가 없습니다(먼저 equimetre_analyze)');
  const h = A.horse, kn = A.kn, me = A.me, d = A.d || {}, c = A.crit || {}, u = me.sum || {};
  const f = (A.sb && A.sb.facts) || {};
  const mstn = (kn && kn.mstn) || '';
  const nm = `${h.name}${mstn ? `(${mstn})` : ''}`;
  const day = me.datetime.slice(0, 10);
  const K = [];
  // 머리
  K.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [run(title || `${nm} 이퀴미터 조교 분석`, { size: 34, bold: true })] }));
  K.push(P(`측정 ${me.datetime} · ${d.kind || '-'}${me.track ? ` · ${me.track}` : ''} · 리포트 ${A.files.length}개`, { size: 18, color: '374151' }));
  K.push(P(`작성 ${c.org ? `${c.org} · ` : ''}길잡이 비서 · ${fmtKst(new Date())}`, { size: 18, color: '374151' }));
  const src = ['이퀴미터(Arioneo) 리포트', A.sb && '말혈통정보(studbook.kra.co.kr)', kn && 'K-NICKS 결과 표', A.trn && '공공데이터포털 소속조훈련정보'].filter(Boolean);
  K.push(P(`자료: ${src.join(' · ')}`, { size: 18, color: '5B6675', after: 160 }));

  // 1. 종합 판정
  K.push(H1('1. 종합 판정'));
  const sum = prose(summary);
  K.push(...(sum.length ? sum : [P('(판정 글 없음)')]));

  // 2. 말 정보
  K.push(H1('2. 말 정보'));
  const trainer = [f.trainer || (kn && kn.trainer && `${kn.trainer}${kn.part ? `(${kn.part}조)` : ''}`) || '', A.meet ? A.meet : ''].filter(Boolean).join(' · ');
  K.push(kv([
    ['마명', `${h.name}${h.en ? `(${h.en})` : ''}`], ['마번', h.hrNo || '모름'],
    ['성별·연령', sexAge(f)], ['생년월일', f.born || (kn && kn.birth) || ''],
    ['모색', f.color], ['생산국', f.country || (kn && kn.country) || ''],
    ['부마', f.sire], ['모마', f.dam],
    ['외조부', f.damSire], ['소속', trainer || (kn && kn.rest ? '휴양마(K-NICKS 표)' : '')],
    ['지금 소재지', f.place ? `${f.place}${f.placeSince ? `(${f.placeSince}~)` : ''}` : ''], ['경주성적', [f.record, f.grade].filter(Boolean).join(' · ')],
    ['MSTN', mstn || '미확인'], ['종합육종가', kn && typeof kn.bv_s === 'number' ? `${r1(kn.bv_s)}(정확도 ${typeof kn.cd_s === 'number' ? kn.cd_s.toFixed(3) : '-'})` : ''],
  ]));
  if (!A.sb) K.push(cap(`말혈통정보를 모으지 못했음: ${A.sbErr || '마번을 모름'}`));
  else if (A.sb.login && A.sb.login.length) K.push(cap(`로그인이 필요해 못 읽은 탭: ${A.sb.login.join(', ')}`));
  else K.push(gap());

  // 3. 이번 측정
  K.push(H1('3. 이번 측정'));
  K.push(H2('가. 측정 요약'));
  K.push(kv([
    ['작업 거리', u.work_dist != null ? `${Number(u.work_dist).toLocaleString('ko-KR')}m` : ''], ['작업 시간', u.work_dur != null ? mmss(u.work_dur) : ''],
    ['작업 속도', u.work_spd != null ? `${n1(u.work_spd)}km/h` : ''], ['작업 심박', u.work_hr != null ? `${u.work_hr}bpm${d.workHrPct ? `(최고의 ${d.workHrPct}%)` : ''}` : ''],
    ['최고속도', u.max_speed != null ? `${n1(u.max_speed)}km/h` : ''], ['최고 심박', u.max_hr != null ? `${u.max_hr}bpm${me.maxHrNote ? ` · ${me.maxHrNote}` : ''}` : ''],
    ['베스트 200m', u.best_200 != null ? `${t2(u.best_200)}초(${kmh(200, u.best_200)}km/h)` : ''], ['베스트 600m', u.best_600 != null ? `${t2(u.best_600)}초(${kmh(600, u.best_600)}km/h)` : ''],
    ['55% 회복', u.rec55 != null ? mmss(u.rec55) : '미기록'], ['15분 후 심박', u.hr15_pct != null ? `${u.hr15_pct}%(${dash(u.hr15_bpm)}bpm)` : '미기록'],
    ['최고속도 시 보폭', u.sl_vmax != null ? `${n2(u.sl_vmax)}m` : ''], ['최고속도 시 보빈도', u.sf_vmax != null ? `${n2(u.sf_vmax)}회/초` : ''],
  ]));
  K.push(gap());
  const sr = sectRows(me);
  if (sr) {
    K.push(H2('나. 200m 구간'));
    K.push(grid(sr.rows, { widths: [7, ...sr.rows[0].slice(1).map(() => 3)], size: 15 }));
    K.push(cap(`열 머리: 운동 끝(End of Effort)까지 남은 거리(m). ‘뒤’는 운동 뒤 200m 구간, 괄호는 첫 짧은 구간.${sr.fast >= 0 ? ` 가장 빠른 구간은 ${sr.rows[0][sr.fast + 1]}m 구간(${n1(me.sect[sr.fast].speed)}km/h).` : ''}`));
  }
  K.push(H2(sr ? '다. 계산 지표' : '나. 계산 지표'));
  const ind = [['지표', '값', '방법·근거']];
  if (d.fast) ind.push(['가장 빠른 200m 구간', `${n1(d.fast.speed)}km/h`, `심박 ${dash(d.fast.hr)}bpm · 보폭 ${n2(d.fast.sl)}m · 보빈도 ${n2(d.fast.sf)}회/초`]);
  if (d.sf45 != null) ind.push(['45km/h 보빈도', `${t2(d.sf45)}회/초`, d.sf45How + (d.sf45down != null ? ` · 속도를 낮출 때 ${t2(d.sf45down)}` : '')]);
  if (d.sf60 != null) ind.push(['60km/h 환산 보빈도', `${t2(d.sf60)}회/초\n(보폭 약 ${d.sl60}m)`, [d.sf60reg != null ? `회귀식 ${t2(d.sf60reg)}` : '', d.sf60ext != null ? `${d.sf60extHow} 늘려 잡음 ${t2(d.sf60ext)}` : ''].filter(Boolean).join(' · ')]);
  if (d.type) ind.push(['매뉴얼 보행 유형', d.type, `60km/h 보빈도 ${c.sprint ?? 2.43} 초과 스프린터 · ${c.miler ?? 2.40} 미만 마일러 · ${c.stayer ?? 2.35} 미만 스테이어`]);
  if (d.v200 != null || d.v200How) ind.push(['V200', d.v200 != null ? `${n1(d.v200)}km/h` : '산출 못 함', `심박 200bpm 때 속도 · ${d.v200How || ''}`]);
  const same = [d.hr45 != null ? `45km/h ${d.hr45}bpm` : '', d.hr50 != null ? `50km/h ${d.hr50}bpm` : ''].filter(Boolean).join(' · ');
  if (same) ind.push(['같은 속도의 심박', same, '가속 구간 200m 값 보간(측정끼리 견줄 때)']);
  if (d.sl50 != null) ind.push(['50km/h 보폭', `${t2(d.sl50)}m`, '가속 구간 200m 값 보간']);
  if (ind.length === 1) ind.push(['-', '-', '구간표가 없어 계산하지 못함']);
  K.push(grid(ind, { widths: [10, 9, 26], left: [2] }));
  K.push(gap());

  // 4. 기준 대비
  let sec = 4;
  if (A.judge && A.judge.length) {
    K.push(H1(`${sec++}. 기준 대비`));
    K.push(grid([['영역', '항목', '기준', '이번 값', '판정'], ...A.judge.map(j => [j.area, j.item, j.crit, j.value, j.res])], { widths: [5, 11, 16, 10, 10] }));
    K.push(cap('기준값은 주인 설정(PC에만 저장). 스피드·회복 기준은 브리즈(최고속도 55km/h 이상)일 때만 판정함.'));
  }

  // 5. 측정 모음과 비교
  const cmp = A.cmp || { n: 0 };
  if (cmp.n >= 2) {
    K.push(H1(`${sec++}. 측정 모음과 비교`));
    const rk = Object.entries(cmp.rank || {}).filter(([, v]) => v).map(([a, v]) => `${a} ${v}`).join(' · ');
    if (rk) K.push(P(`같은 종류(${cmp.kind}) ${cmp.n}회 · ${cmp.horses}두 가운데 이번 측정: ${rk}`, { size: 19 }));
    const top = cmp.rows.slice(0, 12);
    if (!top.some(r => r.me)) { const m = cmp.rows.find(r => r.me); if (m) top.push(m); }
    const rows = [['순', '마명', '측정일', '최고속도\n(km/h)', '베스트\n200m', '베스트\n600m', '55%\n회복', '15분 후\n심박', '보폭\n(m)', '보빈도']];
    for (const r of top) rows.push([String(cmp.rows.indexOf(r) + 1), `${r.name}${r.mstn ? `(${r.mstn})` : ''}`, r.datetime.slice(2, 10).replace(/-/g, '.'), n1(r.sum.max_speed),
      r.sum.best_200 != null ? t2(r.sum.best_200) : '-', r.sum.best_600 != null ? t2(r.sum.best_600) : '-', r.sum.rec55 != null ? mmss(r.sum.rec55) : '-',
      r.sum.hr15_pct != null ? `${r.sum.hr15_pct}%` : '-', n2(r.sum.sl_vmax), n2(r.sum.sf_vmax)]);
    K.push(grid(rows, { widths: [2, 9, 6, 5, 5, 5, 4, 5, 4, 4], mark: top.map((r, i) => (r.me ? i + 1 : -1)).filter(i => i > 0), size: 16 }));
    K.push(cap(`최고속도 순. 색칠한 줄이 이번 측정. 측정 모음: 예전 리포트와 지난 측정 표(리포트 아래 표)에서 모은 값.`));
  }

  // 6. 같은 말 측정 추이
  const mine = A.mine || [];
  if (mine.length > 1) {
    K.push(H1(`${sec++}. ${h.name} 측정 추이`));
    const rows = [['측정일', '종류', '최고속도\n(km/h)', '베스트\n600m', '작업\n심박', '55%\n회복', '보폭\n(m)', '보빈도', '45km/h\n심박', '50km/h\n보폭', '60km/h\n보빈도']];
    for (const s of mine) {
      const x = s.sect && s.sect.length ? eq.derive(s, c) : {};
      rows.push([s.datetime.slice(2, 10).replace(/-/g, '.'), s.kind || '-', n1(s.sum.max_speed), s.sum.best_600 != null ? t2(s.sum.best_600) : '-', dash(s.sum.work_hr),
        s.sum.rec55 != null ? mmss(s.sum.rec55) : '-', n2(s.sum.sl_vmax), n2(s.sum.sf_vmax), dash(x.hr45), n2(x.sl50), n2(x.sf60)]);
    }
    K.push(grid(rows, { mark: mine.map((s, i) => (s.id === me.id ? i + 1 : -1)).filter(i => i > 0), size: 16 }));
    K.push(cap('45·50km/h 값과 60km/h 보빈도는 200m 구간표가 있는 측정만 계산됨.'));
  }

  // 7. K-NICKS
  if (kn) K.push(H1(`${sec++}. K-NICKS 유전 평가`), ...knBlocks(kn, A.rank, A.q90));

  // 8. 선대와 후대 성적(말혈통정보 프로필 ‘전체’ 화면)
  const prof = (A.sb && A.sb.data && A.sb.data.profile) || {}, kinRows = kinBlocks({ grid: (r, o) => grid(r, { keep: r.length <= 16 ? 'all' : false, ...o }), H2, cap, bullet }, prof.kin, { mstn: knicks.mstnFinder(), anc: prof.anc });
  if (kinRows.length) K.push(H1(`${sec++}. 선대와 후대 성적`), ...kinRows);

  // 9. 경주·조교·진료 이력
  if (A.sb) {
    const D = A.sb.data || {};
    K.push(H1(`${sec++}. 경주·조교·진료 이력`));
    const races = (D.race || []).filter(r => /^\d{2}-\d{2}-\d{2}$/.test(r.date)).slice(0, 10);
    if (races.length) {
      K.push(H2('경주 성적'));
      K.push(grid([['경주일', '경마장', '거리', '등급', '착순', '기록', 'S1F', 'G3F', 'G1F', '주로', '마체중'],
        ...races.map(r => [`20${r.date}`.slice(2).replace(/-/g, '.'), dash(r.park), dash(r.dist), dash(r.grade), `${dash(r.rank)}/${dash(r.runners)}`, dash(r.time), dash(r.s1f), dash(r.g3f), dash(r.g1f), dash(r.track), dash(r.body)])], { size: 16 }));
      K.push(gap());
    } else K.push(P(`경주 성적: ${f.record || '없음(미출주)'}`));
    const tr = (D.train || []).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date));
    const recent = tr.filter(r => r.date <= day && r.date >= new Date(Date.parse(day) - 30 * 86400e3).toISOString().slice(0, 10));
    const L = [];
    if (tr.length) {
      const ride = recent.filter(r => !/수영/.test(r.rider));
      L.push(`말혈통정보 조교(측정일 전 30일): ${new Set(ride.map(r => r.date)).size}일·${ride.reduce((a, r) => a + (parseInt(r.min, 10) || 0), 0)}분 · 수영 ${recent.filter(r => /수영/.test(r.rider)).length}회 · 마지막 조교 ${tr[0].date}`);
    }
    if (A.trn) L.push(`공공데이터 조교(${A.trn.from}~${A.trn.to}): ${A.trn.days}일·${A.trn.minutes}분 · 습보 ${A.trn.gallops}회 · 구보 ${A.trn.canters}회 · 마지막 습보 ${A.trn.lastGallop || '없음'}`);
    const tests = D.test || [];
    if (tests.length) L.push(`조교검사: ${tests.slice(-5).map(t => `${t.date} ${t.kind} ${t.pass}${t.time ? ` ${t.time}` : ''}`).join(' / ')}`);
    const cl = (D.clinic || []).filter(x => x.date && Date.parse(day) - Date.parse(x.date) <= 365 * 86400e3);
    if (D.clinic) L.push(cl.length ? `진료(최근 1년): ${cl.map(x => `${x.date} ${x.name}`).join(' / ')}` : '진료(최근 1년): 없음');
    const places = (D.place || []).slice().sort((x, y) => String(y.in).localeCompare(String(x.in))).slice(0, 4);
    if (places.length) L.push(`소재 변동: ${places.map(p => `${p.place} ${p.in}~${p.out || ''}${p.inWhy ? `(${p.inWhy})` : ''}`).join(' / ')}`);
    const ent = (D.entry || []).filter(e => e.date >= day);
    if (ent.length) L.push(`출주 예정: ${ent.map(e => `${e.date} ${e.park} ${e.no}경주 ${e.dist}m`).join(', ')}`);
    if (L.length) { K.push(H2('조교·진료·소재')); K.push(...L.map(bullet)); }
  } else if (A.trn) {
    K.push(H1(`${sec++}. 조교 이력`));
    K.push(bullet(`공공데이터 조교(${A.trn.from}~${A.trn.to}): ${A.trn.days}일·${A.trn.minutes}분 · 습보 ${A.trn.gallops}회 · 구보 ${A.trn.canters}회 · 마지막 습보 ${A.trn.lastGallop || '없음'}`));
  }

  // 10. 분석 의견
  const secs = [].concat(sections || []).filter(s => s && (s.body || s.text));
  if (secs.length) {
    K.push(H1(`${sec++}. 분석 의견`));
    for (const s of secs) { if (s.heading) K.push(H2(String(s.heading))); K.push(...prose(s.body || s.text)); }
  }

  // 참고
  K.push(H1('참고'));
  for (const t of [
    '이퀴미터 리포트의 값(200m 구간표 포함)은 리포트에 적힌 그대로 옮겼음.',
    'V200: 200m 구간의 심박·속도에서 심박 200bpm 때의 속도(구간 사이 보간, 범위 밖이면 10bpm 안에서만 직선으로 늘려 잡음).',
    '60km/h 환산 보빈도: ① 45km/h 보빈도로 회귀식 ② 가장 빠른 구간(52km/h 넘을 때) 값에서 속도 차이만큼 늘려 잡음 — ②를 우선함. 계수는 주인 설정값.',
    '클래스(경주능력)는 브리즈(최대노력) 측정의 스피드로만 판정하며, 한 번의 측정은 잠정 판단임.',
    kinMissing(prof),
    A.sb ? `말혈통정보 원문은 집 PC의 horses 폴더(${path.basename(A.sb.file || '')})에 저장됨.` : '',
  ].filter(Boolean)) K.push(bullet(t));

  const buf = await wordOf(K, `${h.name} 이퀴미터 조교 분석`);
  const safe = String(h.name || '말').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 30) || '말';
  fs.mkdirSync(dataPath('reports'), { recursive: true });
  let name = `이퀴미터분석_${safe}_${day.replace(/-/g, '')}.docx`;
  for (let i = 2; fs.existsSync(dataPath('reports', name)); i++) name = `이퀴미터분석_${safe}_${day.replace(/-/g, '')}_${i}.docx`;
  fs.writeFileSync(dataPath('reports', name), buf);
  note('보고서', name);
  return { name, buf };
}

module.exports = { build, grid, kv, sectRows, knBlocks, wordOf, prose, run, P, H1, H2, cap, bullet, gap, dash, W, FONT };
