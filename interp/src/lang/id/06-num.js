// ───────────────────────── 인도네시아어 수: 낱말 → 숫자, 수 칩 ─────────────────────────
// seratus lima puluh ribu rupiah → 150.000 rupiah · satu setengah juta → 1,5 juta · jam delapan tiga puluh → jam 8:30 · tanggal lima belas Maret → tanggal 15 Maret
// 가장 헷갈리는 것: jam setengah delapan 은 7시 30분이다. 돈은 rupiah 를 빼고 말하는 일이 많다(dua puluh lima ribu)
const ID_1 = { nol: 0, kosong: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
const ID_MONTH = { januari: 1, februari: 2, pebruari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, nopember: 11, desember: 12 };
const ID_WORD = /^(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|belas|puluh|ratus|ribu|juta|miliar|milyar)$/;
const ID_UNIT = /^(?:jam|menit|detik|hari|malam|minggu|bulan|tahun|rupiah|ribu|juta|euro|dolar|orang|buah|ekor|meter|kilometer|kilo|kilogram|gram|liter|derajat|persen|kali|lembar|botol|gelas|cangkir|porsi|kamar|kuda|halte|stasiun|lantai|perak)$/;
const fmtId = v => (Number.isInteger(v) ? String(v).replace(/\B(?=(\d{3})+$)/g, v >= 1000 ? '.' : '') : String(v).replace('.', ','));
const ONE_BY_ONE = 'nol|kosong|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan';
function digitsFo(text) {
  const w = calledOut(squash(text), ONE_BY_ONE).split(' ').map(t => { const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}%€]*)$/u.exec(t); return { a: m[1], x: m[2], c: m[2].toLowerCase(), p: m[3] }; });
  const c = i => (w[i] ? w[i].c : ''), open = i => !!w[i] && !w[i].p, out = [];
  // 백 아래: dua puluh lima, tiga belas
  const two = i => { const x = c(i); if (x === 'sepuluh') return { v: 10, j: i + 1 }; if (x === 'sebelas') return { v: 11, j: i + 1 }; if (!(x in ID_1)) return null; const n = open(i) ? c(i + 1) : ''; if (n === 'belas') return { v: 10 + ID_1[x], j: i + 2 }; if (n === 'puluh') { const u = open(i + 1) && ID_1[c(i + 2)] > 0 && !/^(?:puluh|belas|ratus|ribu|juta)$/.test(c(i + 3)) ? { v: ID_1[c(i + 2)], j: i + 3 } : open(i + 1) && ID_1[c(i + 2)] > 0 && /^(?:ribu|juta)$/.test(c(i + 3)) ? { v: ID_1[c(i + 2)], j: i + 3 } : null; return { v: ID_1[x] * 10 + (u ? u.v : 0), j: u ? u.j : i + 2 }; } return { v: ID_1[x], j: i + 1 }; };
  const three = i => { let h = null; if (c(i) === 'seratus') h = { v: 100, j: i + 1 }; else if (ID_1[c(i)] > 0 && open(i) && c(i + 1) === 'ratus') h = { v: ID_1[c(i)] * 100, j: i + 2 }; if (!h) return two(i); const q = open(h.j - 1) ? two(h.j) : null; return q && q.v > 0 && !(open(q.j - 1) && c(q.j) === 'ratus') ? { v: h.v + q.v, j: q.j } : h; };
  const BIG = { ribu: 1e3, juta: 1e6, miliar: 1e9, milyar: 1e9 };
  const read = i => {
    const x = c(i);
    let v = 0, j = i, any = false, r = null;
    if (/^\d+$/.test(x)) { if (!(open(i) && c(i + 1) in BIG)) return { v: +x, j: i + 1, d: true }; r = { v: +x, j: i + 1 }; } else if (/^\d+[.,]\d$/.test(x) && open(i) && c(i + 1) in BIG) r = { v: +x.replace(',', '.'), j: i + 1 };
    for (let top = 1e12; ;) {
      let q = r || (c(j) === 'seribu' ? { v: 1000, j: j + 1, done: true } : c(j) === 'sejuta' ? { v: 1e6, j: j + 1, done: true } : three(j)); r = null;
      if (!q) break;
      if (!q.done && open(q.j - 1) && c(q.j) === 'koma' && open(q.j)) { let s = '', k = q.j + 1; for (; w[k] && ID_1[c(k)] !== undefined; k++) { s += ID_1[c(k)]; if (!open(k)) { k++; break; } } if (s) q = { v: +(q.v + '.' + s), j: k, dec: true }; }
      if (!q.done && open(q.j - 1) && c(q.j) === 'setengah' && (c(q.j + 1) in BIG || ID_UNIT.test(c(q.j + 1)) && c(q.j + 1) !== 'jam' || c(q.j + 1) === 'jam')) q = { v: q.v + 0.5, j: q.j + 1, dec: true };
      if (!q.done && open(q.j - 1) && c(q.j) in BIG && BIG[c(q.j)] < top) { top = BIG[c(q.j)]; v += Math.round(q.v * top); j = q.j + 1; any = true; if (!open(j - 1)) break; continue; }
      if (any && (q.v >= top || q.dec)) break;
      v += q.v; j = q.j; any = true;
      if (q.done && open(j - 1) && q.v > 1) { top = q.v; continue; }
      return { v, j, dec: q.dec };
    }
    return any ? { v, j } : null;
  };
  const put = (i, j, t) => { out.push(w[i].a + t + w[j - 1].p); return j; };
  for (let i = 0; i < w.length;) {
    const x = c(i), p = c(i - 1), keep = () => { out.push(w[i].a + w[i].x + w[i].p); i++; };
    if (x === 'setengah' && open(i) && c(i + 1) === 'juta') { i = put(i, i + 2, '500.000'); continue; }
    // 하나씩 부른 번호: nol delapan satu dua → 0812
    { let k = i, s = ''; while (w[k] && c(k) in ID_1 && !(open(k) && /^(?:puluh|belas|ratus|ribu|juta)$/.test(c(k + 1)))) { s += ID_1[c(k)]; k++; if (!open(k - 1)) break; } if (s.length >= 3 && !(open(k - 1) && ID_UNIT.test(c(k)))) { i = put(i, k, s); continue; } }
    if (x === 'kosong') { keep(); continue; }      // 번호 속의 0 은 위에서 바꾸었다. 나머지는 ‘비어 있다’
    const r = read(i);
    if (!r) { keep(); continue; }
    const { v, j } = r, next = open(j - 1) ? c(j) : '';
    // jam delapan tiga puluh → jam 8:30
    if (/^(?:jam|pukul)$/.test(p) && v <= 24 && Number.isInteger(v)) { const q = open(j - 1) ? two(j) : null, far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 5 && q.v < 60 && !/^(?:menit|ribu|orang|hari)$/.test(far)) { i = put(i, q.j, `${v}:${String(q.v).padStart(2, '0')}`); continue; } }
    if (r.d) { keep(); continue; }
    if (x === 'satu' && j === i + 1 && (/^(?:salah|jadi|sama)$/.test(p) || /^(?:sama|lagi)$/.test(next))) { keep(); continue; }
    if (next === 'persen') { i = put(i, j + 1, `${fmtId(v)}%`); continue; }
    const year = v >= 1900 && v <= 2099 && /^(?:tahun|sejak)$/.test(p) || v >= 1900 && v <= 2099 && c(i - 1) in ID_MONTH;
    i = put(i, j, v >= 1e6 && v % 1e5 === 0 ? `${fmtId(v / (v >= 1e9 ? 1e9 : 1e6))} ${v >= 1e9 ? 'miliar' : 'juta'}` : year ? String(v) : fmtId(v));
  }
  return out.join(' ');
}
const ID_PART = { subuh: '새벽', dini: '새벽', pagi: '아침', siang: '낮', sore: '오후', malam: '밤' }, ID_P = '(?:' + NS + '(subuh|dini hari|pagi|siang|sore|malam))?', ID_AT = `(?:jam|pukul)${NS}`;
const ID_MON = Object.keys(ID_MONTH).join('|'), DAY_ID = (p, h) => { if (!p) return ''; const k = p.toLowerCase().split(' ')[0]; return k === 'malam' ? (+h >= 5 && +h <= 8 ? '저녁' : '밤') : k === 'siang' && +h < 12 && +h >= 10 ? '낮' : ID_PART[k]; };
const cntKo = (n, u) => { const v = numVal(n); return { ko: Number.isInteger(v) ? `${numKoOf(v)}${u}` : v % 1 === 0.5 && /시간|년|개월|일/.test(u) ? `${Math.floor(v) ? Math.floor(v) + u + ' ' : ''}반` : `${v}${u}`, v: [Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
const NUM_CHIPS = [
  [`(?:(\\d+)${NS}|se)menit(?:${NS}(?:dan|lewat)|,)?${NS}(\\d{1,2}(?:[.,]\\d+)?)${NS}detik`, minSecKo],
  [`(?:Rp\\.?|IDR)${NS}?${N_FO}(?:${NS}(ribu|juta|miliar))?`, (n, b) => { const v = Math.round(numVal(n) * ({ ribu: 1e3, juta: 1e6, miliar: 1e9 }[(b || '').toLowerCase()] || 1)); return [moneyKo(v, '루피아'), v]; }],
  [`${N_FO}${NS}(ribu|juta|miliar|milyar)(?:${NS}(rupiah|euro|dolar))?`, (n, b, u) => { const v = Math.round(numVal(n) * ({ ribu: 1e3, juta: 1e6 }[b.toLowerCase()] || 1e9)); return [u ? moneyKo(v, { rupiah: '루피아', euro: '유로', dolar: '달러' }[u.toLowerCase()]) : numKoOf(v), v]; }],
  [`${N_FO}${NS}(rupiah|euro|dolar|perak)`, (n, u) => { const v = numVal(n); return [moneyKo(v, { rupiah: '루피아', perak: '루피아', euro: '유로' }[u.toLowerCase()] || '달러'), v]; }],
  [`€${NS}?${N_FO}|${N_FO}${NS}?€`, (a, b) => { const v = numVal(a || b); return [moneyKo(v, '유로'), v]; }],
  [`${N_FO}${NS}?(?:%|persen)`, n => [`${numKoOf(numVal(n))}%`, numVal(n)]],
  [`(?:${ID_AT})?setengah${NS}(\\d{1,2})${ID_P}`, (h, p) => { h = +h; return h < 1 || h > 12 ? null : clockKo(h === 1 ? 12 : h - 1, 30, DAY_ID(p, h)); }],
  [`${ID_AT}(\\d{1,2})${NS}(lewat|lebih|kurang)${NS}(seperempat|\\d{1,2})(?:${NS}menit)?${ID_P}`, (h, s, m, p) => { const d = (/^s/i.test(m) ? 15 : +m) * (/^k/i.test(s) ? -1 : 1), t = ((+h * 60 + d) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return +h > 24 ? null : clockKo(+h <= 12 && !hh ? 12 : hh, t % 60, DAY_ID(p, h)); }],
  [`${ID_AT}(\\d{1,2})[:.](\\d{2})(?!\\d)${ID_P}`, (h, m, p) => clockKo(h, m, DAY_ID(p, h))], [`(\\d{1,2}):(\\d{2})${ID_P}`, (h, m, p) => clockKo(h, m, DAY_ID(p, h))],
  [`${ID_AT}(\\d{1,2})(?!${NS}?(?:\\d|orang))${ID_P}`, (h, p) => (+h <= 24 ? clockKo(h, 0, DAY_ID(p, h)) : null)],
  [`(?:tanggal${NS})?(\\d{1,2})${NS}(${ID_MON})(?:${NS}(\\d{4}))?`, (d, m, y) => { const k = ID_MONTH[m.toLowerCase()]; return +d > 31 ? null : { ko: `${y ? y + '년 ' : ''}${k}월 ${+d}일`, v: [k, +d, ...(y ? [+y] : [])] }; }], [`tanggal${NS}(\\d{1,2})`, d => (+d <= 31 ? [`${+d}일`, +d] : null)],
  [`(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, (d, m, y) => (+m > 12 || +d > 31 ? null : { ko: `${y ? (y.length === 2 ? '20' + y : y) + '년 ' : ''}${+m}월 ${+d}일`, v: [+m, +d] })],
  [`lantai${NS}(\\d{1,2})`, n => [`${n}층`, +n]], ['lantai dasar', () => ({ ko: '지상층(1층)', v: [[0, 1]] })],
  [`(?:kamar|nomor kamar)${NS}(?:nomor${NS})?(\\d{1,5})(?!${NS}(?:malam|hari|orang|jam|menit|bulan|minggu|tahun|kamar|ribu|juta|rupiah|kasur))`, n => [`객실 ${n}호`, +n]],
  [`(peron|jalur|gerbong|kursi|bus|pintu|gate|terminal|loket|kasir|kandang|kotak|lot|hip|meja|pompa|nomor|antrean|kelas|balapan)${NS}(?:nomor${NS}|ke-?)?(\\d{1,5})(?!${NS}(?:malam|hari|orang|jam|menit|bulan|minggu|tahun|kamar|ribu|juta|rupiah|kasur))`, (k, n) => { k = k.toLowerCase(); return [/^peron|^jalur/.test(k) ? `${n}번 승강장` : k === 'gerbong' ? `${n}호차` : k === 'kursi' ? `좌석 ${n}번` : k === 'bus' ? `${n}번 버스` : /^pintu|^gate/.test(k) ? `${n}번 문(탑승구)` : k === 'terminal' ? `${n}터미널` : /^loket|^kasir/.test(k) ? `${n}번 창구` : /^kandang|^kotak/.test(k) ? `${n}번 칸` : /^lot|^hip/.test(k) ? `경매 ${n}번` : k === 'kelas' ? `${n}등급` : k === 'balapan' ? `${n}번째 경주` : `${n}번`, +n]; }],
  [`setengah${NS}jam`, () => ({ ko: '30분', v: [[30, 0.5]] })], [`seperempat${NS}jam`, () => ({ ko: '15분', v: [15] })], [`(?:satu|1)${NS}setengah${NS}jam|sejam${NS}setengah`, () => ({ ko: '1시간 반', v: [[1, 1.5, 30]] })], ['sejam', () => ({ ko: '1시간', v: [1] })], [`setengah${NS}hari`, () => ({ ko: '반나절', v: [] })],
  [`${N_FO}${NS}menit`, n => cntKo(n, '분')], [`${N_FO}${NS}jam`, n => cntKo(n, '시간')], [`${N_FO}${NS}detik`, n => cntKo(n, '초')],
  [`(\\d+)${NS}hari`, n => [`${n}일`, +n]], [`(\\d+)${NS}malam`, n => [`${n}박`, +n]], [`${N_FO}${NS}minggu`, n => cntKo(n, '주')], ['seminggu', () => ({ ko: '일주일', v: [[1, 7]] })], [`${N_FO}${NS}bulan`, n => cntKo(n, '개월')], ['sebulan', () => ({ ko: '한 달', v: [1] })],
  [`(?:umur(?:nya)?|usia(?:nya)?)${NS}(\\d+)${NS}tahun`, n => [`${n}살(${n}세)`, +n]], [`${N_FO}${NS}tahun`, n => cntKo(n, '년')], [`tahun${NS}(19\\d{2}|20\\d{2})`, y => [`${y}년`, +y]],
  [`${N_FO}${NS}?(?:kilometer|km)`, n => cntKo(n, 'km')], [`${N_FO}${NS}?(?:sentimeter|senti|cm)`, n => cntKo(n, 'cm')], [`${N_FO}${NS}?(?:meter|m)`, n => cntKo(n, 'm')], [`${N_FO}${NS}?(?:kilogram|kilo|kg)`, n => cntKo(n, 'kg')], [`${N_FO}${NS}?(?:gram|g)`, n => cntKo(n, 'g')], [`${N_FO}${NS}?(?:liter|l)`, n => cntKo(n, '리터')], [`${N_FO}${NS}?(?:derajat|°C?)`, n => cntKo(n, '도')],
  [`(\\d+)${NS}(?:orang|dewasa|anak(?!${NS}kuda))`, n => [`${n}명`, +n]], [`(\\d+)${NS}(?:ekor|anak${NS}kuda|kuda|pejantan|induk)`, n => [`${n}마리`, +n]], [`(\\d+)${NS}kali`, n => [`${n}번`, +n]], [`(\\d+)${NS}(?:koper|tiket|tas|buah|bungkus)`, n => [`${n}개`, +n]],
  ['(\\d{1,3}(?:\\.\\d{3})+)', n => [numKoOf(numVal(n)), numVal(n)]],
  ['0\\d{2,}(?:[ ,-]+\\d{2,})*', w => ({ ko: w, v: [] })],
];
