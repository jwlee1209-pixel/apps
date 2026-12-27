'use strict';
// 베팅 조건표(Word, A4 세로): 경주마다 ‘이 배당 이상이면 기대 기준을 넘는’ 승식별 조합과 사유. 계산은 bets.js
const fs = require('fs');
const path = require('path');
const { Document, Packer, Paragraph, HeadingLevel, LevelFormat, AlignmentType } = require('docx');
const { grid, run, P, H1, cap, bullet, FONT } = require('./equimetre-report');
const { POOLS } = require('./bets-math');
const { dataPath, kst, WD, fmtKst } = require('../core');

const M = 1134;   // 여백 2cm
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const five = l => l.slice(0, 5).map(n => CIRC[n - 1] || n).join('');
const day = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${WD[kst(new Date(`${d}T00:00:00+09:00`)).wd]})`;

async function build(plans, { target, reason, comboText, nameOf, pct, odd }) {
  const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t, { size: 22, bold: true })] });
  const days = [...new Set(plans.map(p => `${p.R.date}|${p.R.venue}`))].map(k => k.split('|'));
  const title = `베팅 조건표 — ${days.map(([d, v]) => `${v} ${day(d)}`).join(', ')}`;
  const K = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [run(title, { size: 34, bold: true })] }),
    P(`작성 길잡이 비서 · ${fmtKst(new Date())} · ${plans.length}경주 · 예상 ${plans[0].R.engine || ''}${plans[0].R.a ? `, 경주예측 A ${plans[0].R.a.ver}` : ''}`, { size: 18, color: '374151', after: 140 }),
    H1('보는 법'),
    bullet(`‘이 배당 이상’은 기대 회수율이 ${target}%를 넘기 시작하는 배당입니다. 발매 배당이 그보다 낮으면 기대에 못 미칩니다.`),
    bullet('모형과 시장이 크게 다를 때는 시장이 맞은 적이 많아, 모형 확률만으로 셈한 배당보다 넉넉히 높게 잡았습니다. 배당 없이 정한 어림값이라 실제 배당으로 하는 셈보다 정확도가 낮습니다.'),
    bullet('출발 3분 전쯤 텔레그램으로 “서울 5경주 베팅”처럼 보내면 그때 배당으로 조합 묶음을 골라 드립니다.'),
    bullet(`기대 회수율은 계산값입니다. ${target < 100 ? `${target}%는 오래 되풀이하면 100원에 ${target}원쯤 돌아온다는 뜻이고 100%가 본전입니다.` : '100%가 본전이고, 맞는다는 보장은 없습니다.'}`),
  ];
  let last = '';
  for (const p of plans) {
    const { R, X } = p, k = `${R.date}|${R.venue}`;
    if (k !== last) { K.push(H1(`${R.venue} ${day(R.date)}`)); last = k; }
    const a = X.mix[0], hd = [R.cls, R.dist ? `${R.dist}m` : '', `${X.nos.length}두`, R.start ? `${R.start} 출발` : ''].filter(Boolean).join(' · ');
    K.push(H2(`${R.no}경주 — ${hd}`));
    const m = R.valid ? 'S4+' : 'S4';
    K.push(P(`축마 ${nameOf(X, a)} 우승 ${pct(X.C.all.WIN[a])}(${m} ${X.mr[a]}위${X.ar[a] ? `·A ${X.ar[a]}위` : ''})${X.dark.length ? ` · 복병 ${X.dark.map(n => `${nameOf(X, n)}(${X.from[n]})`).join(', ')}` : ''}`, { size: 18, keepNext: true, after: 20 }));
    K.push(P(`5두 ${m} ${five(R.order)}${R.a ? ` · A(경주예측) ${five(R.a.order)}` : ''}${R.c ? ` · C ${five(R.c)}` : ''}${R.valid ? '' : ' · 예상기의 검증 범위 밖이라 참고만'}`, { size: 18, keepNext: true, after: 60 }));
    K.push(grid([['승식', '조합', '예상 확률', '이 배당 이상', '사유'], ...p.rows.map(t => [POOLS[t.pool].name, t.nos.length === 1 ? nameOf(X, t.nos[0]) : comboText(t), pct(t.pm), `${odd(t.need)}배`, reason(t, p)])],
      { widths: [10, 24, 11, 14, 41], left: [1, 4], mark: p.rows.map((t, i) => (t.dk.length ? i + 1 : 0)).filter(Boolean), keep: true }));
    K.push(cap(p.rows.some(t => t.dk.length) ? '노란 줄은 복병이 든 조합' : ' '));
  }
  K.push(cap('자료: 말혈통정보 출전마분석정보 · 계산: 출마표 예상기와 길잡이 비서. 마권을 사는 기능은 없으며, 한국마사회법 제49조에 따라 마사회 임직원·조교사·기수·말관리사·미성년자 등은 마권을 살 수 없습니다.'));
  const buf = await Packer.toBuffer(new Document({
    creator: '길잡이 비서', title,
    styles: {
      default: { document: { run: { font: FONT, size: 20 }, paragraph: { spacing: { line: 264 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 34, bold: true }, paragraph: { spacing: { before: 0, after: 100 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: '0E7C74' }, paragraph: { spacing: { before: 220, after: 80 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 22, bold: true }, paragraph: { spacing: { before: 140, after: 40 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: M, bottom: M, left: M, right: M } } }, children: K }],
  }));
  const name = `베팅조건표_${days[0][0].replace(/-/g, '')}_${[...new Set(days.map(([, v]) => v))].join('.')}${plans.length === 1 ? `_${plans[0].R.no}R` : ''}.docx`;
  fs.mkdirSync(dataPath('reports'), { recursive: true });
  fs.writeFileSync(path.join(dataPath('reports'), name), buf);
  return { name, buf };
}

module.exports = { build };
