// ───────────────────────── 인도네시아어: 낱말, 세기, 때 ─────────────────────────
// 관사도 여럿 꼴도 없다. 세는 말만 붙인다: dua botol air, tiga ekor kuda
const nounOf = s => ({ w: s.replace(/[~+]$/, '').trim(), mass: /~$/.test(s) });
const npOf = (n, f = 'd') => (/[my]/.test(f) ? `${n.w} saya` : f === 't' ? `ke ${n.w}` : f === 'w' ? `di dalam ${n.w}` : n.w);
const ID_CNT = { 병: 'botol', 잔: 'gelas', 컵: 'cangkir', 캔: 'kaleng', 봉지: 'bungkus', 조각: 'potong', 인분: 'porsi', 접시: 'piring', 장: 'lembar', 명: 'orang', 분: 'orang', 마리: 'ekor', 켤레: 'pasang', 대: 'buah', 박: 'malam', 그릇: 'mangkuk', 개: '' };
const cntOf = (n, v, u) => squash(`${numWord(v)} ${u in ID_CNT ? ID_CNT[u] : ''} ${n.w}`);
const ID_WD = { 월: 'Senin', 화: 'Selasa', 수: 'Rabu', 목: 'Kamis', 금: 'Jumat', 토: 'Sabtu', 일: 'Minggu' }, ID_MON_N = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function whenOut(w) {
  const out = [], P = { 아침: 'pagi', 새벽: 'dini hari', 오전: 'pagi', 점심: 'siang', 낮: 'siang', 정오: 'siang', 오후: 'sore', 저녁: 'malam', 밤: 'malam' }[w.part];
  if (w.day) out.push({ 오늘: 'hari ini', 내일: 'besok', 모레: 'lusa', 글피: 'tiga hari lagi', 어제: 'kemarin', 그저께: 'kemarin dulu' }[w.day]);
  if (w.wd) out.push(`hari ${ID_WD[w.wd]}${w.wk === '다음주' ? ' depan' : ''}`);
  if (w.span) out.push({ 다음주: 'minggu depan', 이번주말: 'akhir pekan ini', 주말: 'akhir pekan', 다음달: 'bulan depan' }[w.span]);
  if (w.d) out.push(`tanggal ${w.d}${w.mo ? ' ' + ID_MON_N[w.mo] : ''}`);
  if (w.h === null) { if (P) out.push(P); } else { const h = w.h % 12 || 12, q = P || (w.h >= 18 ? 'malam' : w.h >= 15 ? 'sore' : w.h >= 13 ? 'siang' : ''); out.push(squash(`jam ${P || w.h > 12 ? h : w.h}${w.m ? ':' + p2(w.m) : ''} ${q}`)); }
  return out.join(' ').replace(/^hari ini malam$/, 'nanti malam').replace(/^hari ini sore$/, 'nanti sore').replace(/^hari ini pagi$/, 'pagi ini').replace(/^hari ini siang$/, 'siang ini');
}
const moneyOut = (v, u) => `${fmtId(v)} ${{ 유로: 'euro', 원: 'won', 달러: 'dolar', 페소: 'peso', 루피아: 'rupiah' }[u]}`;
const numOf = () => ({ many: false, f: false });
const placeTo = p => 'ke ' + placeName(p);
const placeName = p => (p.kind === 'station' ? `stasiun ${p.fo}` : p.kind === 'airport' ? `bandara ${p.fo}` : p.kind === 'centre' ? `pusat kota ${p.fo}` : p.fo);
Object.assign(LANG, { and: 'dan', sorry: 'Maaf, ', sorryRe: /^(?:Maaf|Permisi|Mohon maaf)[,.!]?\s*/i, keepCap: /^(?:Anda|Bapak|Ibu|Korea|Indonesia|Jakarta|Bali|Seoul)\b/u, glue: s => s.replace(/(\p{Ll}{2,})-nya\b/gu, (m, a) => (/nya$/.test(a) ? a : a + 'nya')) });
