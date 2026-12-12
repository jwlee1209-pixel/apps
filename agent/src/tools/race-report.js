'use strict';
// 경마 예상 보고서(Word): 예상기마다 요약(결과 복사 글·요약표)과 경주별 표를 그대로 옮긴다. A4 가로.
const fs = require('fs');
const path = require('path');
const docx = require('docx');
const { dataPath, fmtKst, kstDate } = require('../core');

const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, PageOrientation, AlignmentType } = docx;
const FONT = { ascii: 'Malgun Gothic', hAnsi: 'Malgun Gothic', eastAsia: '맑은 고딕', cs: 'Malgun Gothic' };
const W = 16838 - 2000; // A4 가로 본문 폭(좌우 여백 1000)
const B = { style: BorderStyle.SINGLE, size: 4, color: 'B8C2CC' };

const P = (t, o = {}) => new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: String(t), font: FONT, size: o.size || 18, bold: !!o.bold, color: o.color })] });
function table(rows) {
  const n = Math.min(14, Math.max(...rows.map(r => r.length)));
  const lens = Array.from({ length: n }, (_, j) => Math.min(40, Math.max(3, ...rows.map(r => String(r[j] || '').length))));
  const tot = lens.reduce((a, b) => a + b, 0);
  const widths = lens.map(l => Math.max(500, Math.floor((W * l) / tot)));
  const fix = W - widths.reduce((a, b) => a + b, 0);
  widths[widths.indexOf(Math.max(...widths))] += fix;
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.slice(0, 30).map((r, i) => new TableRow({ tableHeader: i === 0, children: widths.map((w, j) => new TableCell({
      width: { size: w, type: WidthType.DXA }, borders: { top: B, bottom: B, left: B, right: B },
      shading: i === 0 ? { type: ShadingType.CLEAR, fill: 'E3EEEC', color: 'auto' } : undefined,
      margins: { top: 30, bottom: 30, left: 60, right: 60 },
      children: [new Paragraph({ children: [new TextRun({ text: String(r[j] == null ? '' : r[j]).slice(0, 80), font: FONT, size: 16, bold: i === 0 })] })] })) })),
  });
}

async function build(res, { title } = {}) {
  const kids = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: title || '이번 주 경마 예상', font: FONT })] }),
    P(`만든 때: ${fmtKst(new Date())} · 자료: 말혈통정보 출전마분석정보(${res.files.map(f => `${f.date} ${f.venue} ${f.races.length}경주`).join(', ')}) · 계산: 주인의 출마표 예상기`, { color: '5B6675' }),
  ];
  if (res.trn) kids.push(P(res.trn, { color: '0F5E56' }));   // 조교: 최신 일별 조교를 넣었는지
  const head = kids.length;
  for (const r of res.results) {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: kids.length > head, children: [new TextRun({ text: r.title || r.model, font: FONT })] }));
    kids.push(P(`예상기 파일: ${r.model}`, { color: '5B6675' }));
    if (r.error) { kids.push(P('오류: ' + r.error, { color: 'C2410C' })); continue; }
    if (r.copy) {
      kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: '요약(예상기 ‘결과 복사’)', font: FONT })] }));
      for (const l of r.copy.split('\n').slice(0, 400)) kids.push(P(l || ' '));
    }
    if (r.overview && r.overview.length > 1) {
      kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: '경주별 요약표', font: FONT })] }));
      kids.push(table(r.overview), P(''));
    }
    for (const race of r.races) {
      kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: race.title || '경주', font: FONT })] }));
      if (race.tables.length) for (const t of race.tables.slice(0, 4)) kids.push(table(t), P(''));
      else for (const l of race.lines.slice(0, 40)) kids.push(P(l));
    }
  }
  const doc = new Document({
    creator: '길잡이 비서', title: title || '경마 예상',
    styles: {
      default: { document: { run: { font: FONT, size: 18 } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 36, bold: true }, paragraph: { spacing: { before: 0, after: 80 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 28, bold: true, color: '0E7C74' }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 21, bold: true }, paragraph: { spacing: { before: 200, after: 60 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 900, bottom: 900, left: 1000, right: 1000 } } }, children: kids }],
  });
  const buf = await Packer.toBuffer(doc);
  const venues = res.files.map(f => f.venue).filter((v, i, a) => a.indexOf(v) === i).join('·');
  const only = res.only && res.only.length ? res.only.join('·').replace(/\//g, '.').replace(/\s+/g, '') : '';
  const name = `경마예상_${kstDate().replace(/-/g, '')}_${only || venues}.docx`;
  fs.mkdirSync(dataPath('reports'), { recursive: true });
  fs.writeFileSync(path.join(dataPath('reports'), name), buf);
  return { name, buf };
}

module.exports = { build };
