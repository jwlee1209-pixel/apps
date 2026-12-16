'use strict';
// 옛 엑셀(.xls, BIFF8) 읽기 — 복합 문서(CFB)에서 Workbook 흐름을 꺼내 칸 값(글자·숫자)만 읽는다. 서식·수식 계산은 하지 않음(수식은 저장된 결과값).
// DB 도구의 ‘워크시트 익스포트’(K-NICKS 결과 등)를 그대로 읽으려고 둔다.

function cfbStream(buf, want = ['Workbook', 'Book']) {
  if (buf.readUInt32LE(0) !== 0xe011cfd0 || buf.readUInt32LE(4) !== 0xe11ab1a1) throw new Error('옛 엑셀(.xls) 파일이 아닙니다');
  const ss = 1 << buf.readUInt16LE(0x1e), mss = 1 << buf.readUInt16LE(0x20);
  const sec = n => (n + 1) * ss;
  // DIFAT → FAT
  const difat = [];
  for (let i = 0; i < 109; i++) difat.push(buf.readUInt32LE(0x4c + i * 4));
  let dsec = buf.readUInt32LE(0x44), dn = buf.readUInt32LE(0x48);
  for (let k = 0; k < dn && dsec < 0xfffffffa; k++) {
    const o = sec(dsec);
    for (let i = 0; i < ss / 4 - 1; i++) difat.push(buf.readUInt32LE(o + i * 4));
    dsec = buf.readUInt32LE(o + ss - 4);
  }
  const fat = [];
  for (const s of difat.slice(0, buf.readUInt32LE(0x2c))) {
    if (s >= 0xfffffffa) continue;
    const o = sec(s);
    for (let i = 0; i < ss / 4; i++) fat.push(buf.readUInt32LE(o + i * 4));
  }
  const chain = (start, table, size, unit, at) => {
    const parts = [];
    for (let s = start, guard = 0; s < 0xfffffffa && guard < 1e6; s = table[s], guard++) parts.push(at(s, unit));
    return Buffer.concat(parts).subarray(0, size);
  };
  const big = (start, size) => chain(start, fat, size, ss, s => buf.subarray(sec(s), sec(s) + ss));
  // 디렉터리
  const dir = big(buf.readUInt32LE(0x30), Infinity);
  const ents = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nl = dir.readUInt16LE(o + 0x40);
    ents.push({ name: dir.toString('utf16le', o, o + Math.max(0, nl - 2)), type: dir[o + 0x42], start: dir.readUInt32LE(o + 0x74), size: dir.readUInt32LE(o + 0x78) });
  }
  const root = ents.find(e => e.type === 5);
  const ent = ents.find(e => e.type === 2 && want.includes(e.name));
  if (!ent) throw new Error('엑셀 안에 통합 문서(Workbook)가 없습니다');
  if (ent.size >= buf.readUInt32LE(0x38) || !root) return big(ent.start, ent.size);
  // 작은 흐름(미니 섹터)
  const mini = big(root.start, root.size);
  const mfat = [];
  const mf = big(buf.readUInt32LE(0x3c), buf.readUInt32LE(0x40) * ss);
  for (let i = 0; i + 4 <= mf.length; i += 4) mfat.push(mf.readUInt32LE(i));
  return chain(ent.start, mfat, ent.size, mss, s => mini.subarray(s * mss, s * mss + mss));
}

function rk(v) {
  let x;
  if (v & 2) x = (v | 0) >> 2;
  else { const b = Buffer.alloc(8); b.writeUInt32LE(v & 0xfffffffc, 4); x = b.readDoubleLE(0); }
  return v & 1 ? x / 100 : x;
}
const numStr = n => (Number.isInteger(n) ? String(n) : String(+n.toPrecision(15)));

// SST: CONTINUE 로 쪼개진 글자는 새 레코드 첫 바이트가 다시 ‘한 글자 2바이트?’ 표시
function readSST(buf, bounds) {
  const total = buf.readUInt32LE(4), out = [];
  const at = new Set(bounds);
  let p = 8;
  for (let i = 0; i < total && p + 3 <= buf.length; i++) {
    const cch = buf.readUInt16LE(p);
    let fl = buf[p + 2];
    p += 3;
    let runs = 0, ext = 0;
    if (fl & 8) { runs = buf.readUInt16LE(p); p += 2; }
    if (fl & 4) { ext = buf.readUInt32LE(p); p += 4; }
    let s = '', left = cch;
    while (left > 0 && p < buf.length) {
      if (at.has(p)) { fl = buf[p]; p++; }
      let next = buf.length;
      for (const b of bounds) if (b > p) { next = Math.min(next, b); break; }
      const w = fl & 1 ? 2 : 1;
      const take = Math.min(left, Math.floor((next - p) / w));
      s += w === 2 ? buf.toString('utf16le', p, p + take * 2) : buf.toString('latin1', p, p + take);
      p += take * w; left -= take;
      if (take === 0 && !at.has(p)) break;
    }
    p += runs * 4 + ext;
    out.push(s);
  }
  return out;
}
const xlStr = (b, p, lenBytes = 2) => {   // XLUnicodeString(글자 수 2바이트) / ShortXLUnicodeString(1바이트)
  const cch = lenBytes === 2 ? b.readUInt16LE(p) : b[p];
  const fl = b[p + lenBytes], q = p + lenBytes + 1;
  return fl & 1 ? b.toString('utf16le', q, q + cch * 2) : b.toString('latin1', q, q + cch);
};

function readXls(buf) {
  const wb = cfbStream(buf);
  const recs = [];
  for (let p = 0; p + 4 <= wb.length;) {
    const type = wb.readUInt16LE(p), len = wb.readUInt16LE(p + 2);
    recs.push({ type, pos: p, data: wb.subarray(p + 4, p + 4 + len) });
    p += 4 + len;
  }
  const sheets = [];
  let sst = [], cur = null, pendingStr = null;
  for (let i = 0; i < recs.length; i++) {
    const { type, data: d } = recs[i];
    if (type === 0x0809) {   // BOF
      const kind = d.readUInt16LE(2);
      cur = kind === 0x0010 ? { name: '', rows: [] } : null;
      if (cur) { cur.name = (sheets.names || [])[sheets.length] || `sheet${sheets.length + 1}`; sheets.push(cur); }
      continue;
    }
    if (type === 0x0085) { (sheets.names = sheets.names || []).push(xlStr(d, 6, 1)); continue; }   // BOUNDSHEET
    if (type === 0x00fc) {   // SST + CONTINUE 들
      const parts = [d], bounds = [];
      let off = d.length;
      while (i + 1 < recs.length && recs[i + 1].type === 0x003c) { i++; bounds.push(off); parts.push(recs[i].data); off += recs[i].data.length; }
      sst = readSST(Buffer.concat(parts), bounds);
      continue;
    }
    if (!cur) continue;
    const put = (r, c, v) => { const row = cur.rows[r] || (cur.rows[r] = []); row[c] = v; };
    switch (type) {
      case 0x00fd: put(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)] ?? ''); break;   // LABELSST
      case 0x0204: put(d.readUInt16LE(0), d.readUInt16LE(2), xlStr(d, 6)); break;                      // LABEL
      case 0x0203: put(d.readUInt16LE(0), d.readUInt16LE(2), numStr(d.readDoubleLE(6))); break;        // NUMBER
      case 0x027e: put(d.readUInt16LE(0), d.readUInt16LE(2), numStr(rk(d.readUInt32LE(6)))); break;    // RK
      case 0x00bd: {                                                                                    // MULRK
        const r = d.readUInt16LE(0), c0 = d.readUInt16LE(2), n = (d.length - 6) / 6;
        for (let k = 0; k < n; k++) put(r, c0 + k, numStr(rk(d.readUInt32LE(4 + k * 6 + 2))));
        break;
      }
      case 0x0205: put(d.readUInt16LE(0), d.readUInt16LE(2), d[7] ? '' : d[6] ? 'TRUE' : 'FALSE'); break;   // BOOLERR
      case 0x0006: {                                                                                    // FORMULA(저장된 결과)
        const r = d.readUInt16LE(0), c = d.readUInt16LE(2);
        if (d.readUInt16LE(12) === 0xffff) {
          if (d[6] === 0) pendingStr = { r, c }; else if (d[6] === 1) put(r, c, d[8] ? 'TRUE' : 'FALSE'); else put(r, c, '');
        } else put(r, c, numStr(d.readDoubleLE(6)));
        break;
      }
      case 0x0207: if (pendingStr) { put(pendingStr.r, pendingStr.c, xlStr(d, 0)); pendingStr = null; } break;   // STRING
      default: break;
    }
  }
  return sheets.map(s => ({ name: s.name, rows: Array.from(s.rows, r => Array.from(r || [], x => (x == null ? '' : x))) }));
}

module.exports = { readXls, cfbStream, rk, readSST };
