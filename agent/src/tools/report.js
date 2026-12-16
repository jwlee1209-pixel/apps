'use strict';
// 보고서(Word .docx) 만들기 — 맑은 고딕, A4. 본문은 문단·‘- ’ 목록·‘1. ’ 번호·‘|’ 표를 알아듣는다.
const fs = require('fs');
const path = require('path');
const docx = require('docx');
const { dataPath, kstDate, fmtKst, note } = require('../core');

const FONT = { ascii: 'Malgun Gothic', hAnsi: 'Malgun Gothic', eastAsia: '맑은 고딕', cs: 'Malgun Gothic' };
const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, LevelFormat, AlignmentType, ExternalHyperlink } = docx;

function runs(text, extra = {}) {
  const out = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0, m;
  const s = String(text);
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(new TextRun({ text: s.slice(last, m.index), font: FONT, ...extra }));
    if (m[1]) out.push(new TextRun({ text: m[1], bold: true, font: FONT, ...extra }));
    else out.push(new ExternalHyperlink({ link: m[3], children: [new TextRun({ text: m[2], style: 'Hyperlink', font: FONT })] }));
    last = re.lastIndex;
  }
  if (last < s.length) out.push(new TextRun({ text: s.slice(last), font: FONT, ...extra }));
  return out;
}

const W = 9026; // A4 본문 폭(DXA, 여백 2.54cm)
function table(rows) {
  const n = Math.max(...rows.map(r => r.length));
  const cw = Math.floor(W / n);
  const border = { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' };
  return new Table({
    width: { size: cw * n, type: WidthType.DXA }, columnWidths: Array(n).fill(cw),
    rows: rows.map((r, i) => new TableRow({ tableHeader: i === 0, children: Array.from({ length: n }, (_, j) => new TableCell({
      width: { size: cw, type: WidthType.DXA }, borders: { top: border, bottom: border, left: border, right: border },
      shading: i === 0 ? { type: ShadingType.CLEAR, fill: 'E5E7EB', color: 'auto' } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [new Paragraph({ children: runs(r[j] || '', i === 0 ? { bold: true } : {}) })] })) })),
  });
}

function bodyBlocks(text) {
  const out = [];
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let para = [], tbl = [];
  const flushP = () => { if (para.length) { out.push(new Paragraph({ spacing: { after: 120 }, children: runs(para.join(' ')) })); para = []; } };
  const flushT = () => {
    if (tbl.length) {
      const rows = tbl.filter(r => !r.every(c => /^:?-{2,}:?$/.test(c.trim())));
      out.push(table(rows), new Paragraph({ children: [] }));
      tbl = [];
    }
  };
  for (const raw of lines) {
    const l = raw.trim();
    if (/^\|.*\|$/.test(l)) { flushP(); tbl.push(l.slice(1, -1).split('|').map(c => c.trim())); continue; }
    flushT();
    if (!l) { flushP(); continue; }
    let m;
    if ((m = l.match(/^[-*•]\s+(.*)$/))) { flushP(); out.push(new Paragraph({ numbering: { reference: 'bul', level: 0 }, children: runs(m[1]) })); }
    else if ((m = l.match(/^(\d+)[.)]\s+(.*)$/))) { flushP(); out.push(new Paragraph({ indent: { left: 360, hanging: 360 }, spacing: { after: 60 }, children: runs(`${m[1]}. ${m[2]}`) })); }
    else if ((m = l.match(/^#{1,4}\s+(.*)$/))) { flushP(); out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs(m[1]) })); }
    else para.push(l);
  }
  flushP(); flushT();
  return out;
}

async function makeReport({ title, summary, sections = [], sources = [] } = {}) {
  if (!title) throw new Error('보고서 제목을 주세요');
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: String(title), font: FONT })] }),
    new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: `작성: 길잡이 비서 · ${fmtKst(new Date())}`, font: FONT, color: '6B7280', size: 18 })] }),
  ];
  if (summary) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: '요약', font: FONT })] }), ...bodyBlocks(summary));
  }
  for (const s of [].concat(sections || [])) {
    if (s.heading) children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: String(s.heading), font: FONT })] }));
    children.push(...bodyBlocks(s.body || s.text || ''));
  }
  const src = [].concat(sources || []).filter(x => x && (x.url || x.title));
  if (src.length) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: '출처', font: FONT })] }));
    for (const x of src) children.push(new Paragraph({ numbering: { reference: 'bul', level: 0 }, children: x.url ? [new ExternalHyperlink({ link: x.url, children: [new TextRun({ text: x.title || x.url, style: 'Hyperlink', font: FONT })] })] : runs(x.title) }));
  }
  const H = (size, before, after) => ({ run: { font: FONT, size, bold: true, color: '111827' }, paragraph: { spacing: { before, after }, keepNext: true } });
  const doc = new Document({
    creator: '길잡이 비서', title: String(title),
    styles: {
      default: { document: { run: { font: FONT, size: 22 }, paragraph: { spacing: { line: 300 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 40, bold: true }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(28, 300, 120), paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(24, 200, 80), paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } }, children }],
  });
  const buf = await Packer.toBuffer(doc);
  const safe = String(title).replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 60) || '보고서';
  let name = `${safe}_${kstDate().replace(/-/g, '')}.docx`;
  for (let i = 2; fs.existsSync(dataPath('reports', name)); i++) name = `${safe}_${kstDate().replace(/-/g, '')}_${i}.docx`;
  fs.writeFileSync(dataPath('reports', name), buf);
  note('보고서', name);
  return { name, path: dataPath('reports', name), buf };
}

module.exports = { makeReport, bodyBlocks, runs };
