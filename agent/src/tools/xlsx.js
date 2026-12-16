'use strict';
// 표 읽기: 엑셀(.xlsx — zip 을 직접 풂)·옛 엑셀(.xls — xls.js)·CSV·HTML 표. 칸 글자만 꺼낸다(서식·수식 계산 없음, 수식은 저장된 결과값). 외부 라이브러리 없음.
const zlib = require('zlib');

function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const files = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const data = buf.slice(start, start + size);
    files[name] = () => (method === 0 ? data : method === 8 ? zlib.inflateRawSync(data) : Buffer.alloc(0)).toString('utf8');
    p += 46 + nl + xl + cl;
  }
  return files;
}

const ent = s => String(s).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, k) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[k.toLowerCase()] ||
  String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)));
const textOf = xml => [...String(xml).matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => ent(m[1])).join('');
const colIdx = ref => [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function sheetRows(xml, shared) {
  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = cm[1], inner = cm[2] || '';
      const ref = (at.match(/\br="([A-Z]+)\d+"/) || [])[1];
      const t = (at.match(/\bt="(\w+)"/) || [])[1];
      let v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      if (t === 's') v = shared[+v];
      else if (t === 'inlineStr') v = textOf(inner);
      else if (v != null) v = ent(v);
      row[ref ? colIdx(ref) : row.length] = v == null ? '' : String(v);
    }
    rows.push(Array.from(row, x => (x == null ? '' : x)));
  }
  return rows;
}

function readXlsx(buf) {
  const f = unzip(buf);
  if (!f['xl/workbook.xml']) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
  const shared = f['xl/sharedStrings.xml'] ? [...f['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textOf(m[1])) : [];
  const rels = {};
  if (f['xl/_rels/workbook.xml.rels']) for (const m of f['xl/_rels/workbook.xml.rels']().matchAll(/<Relationship\b[^>]*>/g)) {
    const id = (m[0].match(/\bId="([^"]+)"/) || [])[1], tg = (m[0].match(/\bTarget="([^"]+)"/) || [])[1];
    if (id && tg) rels[id] = tg.replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const sheets = [];
  for (const m of f['xl/workbook.xml']().matchAll(/<sheet\b[^>]*>/g)) {
    const name = ent((m[0].match(/\bname="([^"]*)"/) || [])[1] || '');
    const rid = (m[0].match(/\br:id="([^"]+)"/) || [])[1];
    const file = 'xl/' + (rels[rid] || `worksheets/sheet${sheets.length + 1}.xml`);
    if (f[file]) sheets.push({ name, rows: sheetRows(f[file](), shared) });
  }
  return sheets;
}

function decode(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.slice(3).toString('utf8');
  const u = buf.toString('utf8');
  if (!u.includes('�')) return u;
  try { return new TextDecoder('euc-kr').decode(buf); } catch { return u; }   // 한글 윈도 엑셀의 CSV(CP949)
}
function readCsv(buf) {
  const s = decode(buf), rows = [];
  let row = [], cell = '', q = false;
  const sep = (s.split('\n')[0].match(/\t/g) || []).length > (s.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return [{ name: 'csv', rows: rows.filter(r => r.some(c => String(c).trim())) }];
}

// 파일 이름으로 형식을 골라 [{ name, rows }] 를 돌려준다
function readTable(buf, fileName = '') {
  if (buf.length >= 8 && buf.readUInt32LE(0) === 0xe011cfd0) return require('./xls').readXls(buf);   // 옛 엑셀(.xls)
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) return readXlsx(buf);
  if (/<table|<html/i.test(buf.subarray(0, 2048).toString('latin1'))) return readHtml(buf);           // 웹에서 받은 ‘.xls’(HTML 표)
  return readCsv(buf);
}
// HTML 표로 된 엑셀 내보내기
function readHtml(buf) {
  const s = decode(buf);
  const ent = t => t.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
  const rows = [...s.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => [...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => ent(c[1])));
  return [{ name: 'html', rows: rows.filter(r => r.length) }];
}

module.exports = { readTable, readXlsx, readCsv, readHtml, unzip };
