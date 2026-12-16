'use strict';
// 시험용 가짜 K-NICKS 결과 표(말 이름·값 모두 지어낸 것). knicks-fake.xls 는 이 표를 CSV 로 쓴 뒤
// LibreOffice 로 ‘Excel 97-2003(.xls)’로 바꾼 것(글자가 많아 SST 가 CONTINUE 로 나뉨).
const HEAD = ['HR_NO', 'BV_S', 'CD_S', 'BV_SP', 'BV_L', 'BV_L2', 'S1F', 'G3F', 'PRECOCITY', 'DURABILITY', 'BV_TIME', 'MSTN', 'GEBV_CHK', 'BV_BB', 'BREEZE_BB', 'WG_BB', 'BIEC2.852016', 'SYS_DATE', 'HR_NM', 'PART', 'MGR_NM', 'F_IN_MEET'];
const TRAINERS = ['가조교', '나조교', '다조교', '라조교', '마조교', '바조교'];
const v3 = x => (Math.round(x * 1000) / 1000).toFixed(3);
function rows(n = 600) {
  const S1 = '가나다라마바사아자차카타파하', S2 = '람온솔빛별결숲샘', S3 = '이아호루';
  const out = [HEAD];
  for (let i = 0; i < n; i++) {
    let name = S1[i % 14] + S2[Math.floor(i / 14) % 8] + S3[Math.floor(i / 112) % 4] + (i >= 448 ? String.fromCharCode(0xAC00 + i) : '');
    let no = String(90000 + i).padStart(7, '0'), mstn = ['AG', 'GG', 'AA', ''][i % 4], bv = 80 + ((i * 7919) % 90000) / 1000;
    if (i === 5) { name = '가온마루'; no = '0099001'; mstn = 'AG'; bv = 151.25; }
    const rest = i % 7 === 0 && i !== 5;
    const bb = i % 3 === 0 || i === 5;
    out.push([no, v3(bv), v3(0.5 + (i % 40) / 100), v3(bv - 3), v3(bv + 2), v3(bv + 1), v3(100 + (i % 50)), v3(110 + (i % 45)), v3(95 + (i % 60)), v3(90 + (i % 55)), v3(bv + 0.5),
      mstn, i % 3 ? '1' : '', bb ? v3(bv - 6) : '', bb ? v3(90 + (i % 30)) : '', bb ? (480 + (i % 40)).toFixed(1) : '', ['AA', 'AG', 'GG'][i % 3],
      i % 50 === 0 ? '46327' : '46310', name, rest ? '999' : String((i % 30) + 1), rest ? '휴양마' : TRAINERS[i % 6], i % 2 ? '서울경마공원' : '부산경마공원']);
  }
  return out;
}
module.exports = { rows, HEAD };
