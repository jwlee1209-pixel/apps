// ───────────────────────── 이탈리아어 수: 낱말 → 숫자, 수 칩 ─────────────────────────
// settantacinquemila → 75.000 · dodici euro e cinquanta → 12,50 euro · alle otto e trenta → alle 8:30 · il quindici marzo → il 15 marzo
// un/una 는 ‘하나의’일 때가 많아 단위(euro·chilo…)나 번호 뒤에서만 1로 본다. 시각의 e mezza·meno un quarto 는 말한 그대로 두고 칩이 풀어 준다
const IT_1 = { zero: 0, un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19 };
const IT_10 = { venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 };
const IT_ORD = { primo: 1, prima: 1, secondo: 2, seconda: 2, terzo: 3, terza: 3, quarto: 4, quarta: 4, quinto: 5, quinta: 5, sesto: 6, sesta: 6, settimo: 7, settima: 7, ottavo: 8, ottava: 8, nono: 9, nona: 9, decimo: 10, decima: 10 };
const IT_MONTH = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };
const keyIt = s => deaccent(String(s || '').toLowerCase()).replace(/’/g, "'");
// 한 낱말로 붙여 쓴 수의 값. 수가 아니면 null
function numIt(w) {
  w = keyIt(w);
  if (w in IT_1) return IT_1[w];
  if (w in IT_10) return IT_10[w];
  let m = /^(.*?)(mila|mille)(.*)$/.exec(w);
  if (m) { const a = m[1] ? (m[2] === 'mila' ? numIt(m[1]) : null) : m[2] === 'mille' ? 1 : null, b = m[3] ? numIt(m[3]) : 0; return a === null || b === null || a > 999 || b > 999 ? null : a * 1000 + b; }
  m = /^(.*?)cent(?:(otto|ottant.*)|o(.*))$/.exec(w);
  if (m) { const a = m[1] ? numIt(m[1]) : 1, r = m[2] || m[3] || '', b = r ? numIt(r) : 0; return a === null || b === null || a > 9 || b > 99 ? null : a * 100 + b; }
  for (const t in IT_10) { const s = t.slice(0, -1); if (w === s + 'uno' || w === s + 'un') return IT_10[t] + 1; if (w === s + 'otto') return IT_10[t] + 8; if (w.startsWith(t)) { const u = IT_1[w.slice(t.length)]; return u > 1 && u < 10 && u !== 8 ? IT_10[t] + u : null; } }
  return null;
}
const IT_UNIT = /^(?:ore|ora|euro|centesim[oi]|minut[oi]|secondi|giorn[oi]|nott[ei]|settiman[ae]|mes[ei]|ann[oi]|metr[oi]|chilometr[oi]|centimetr[oi]|chil[oi]|gramm[oi]|litr[oi]|ett[oi]|person[ae]|gradi|per|volt[ae]|cavall[aeio]|puledr[aeio]|vittori[ae]|cors[ae]|camer[ae]|lett[oi]|valigi[ae]|bigliett[oi]|fermat[ae]|bottigli[ae]|percento)$/;
const IT_NO = /^(?:numero|binario|linea|camera|gate|uscita|terminal|carrozza|posto|autobus|bus|sportello|cassa|sala|box|gabbia|lotto|hip|tavolo|pagina|volo|treno|fermata|piano|pompa)$/;
const fmtIt = v => (Number.isInteger(v) ? String(v).replace(/\B(?=(\d{3})+$)/g, v >= 1000 ? '.' : '') : String(v).replace('.', ','));
const ONE_BY_ONE = 'zero|uno|due|tre|quattro|cinque|sei|sette|otto|nove';
function digitsFo(text) {
  const w = calledOut(squash(text), ONE_BY_ONE).split(' ').map(t => { const m = /^((?:[^\p{L}\p{N}]|(?:l|all|dall|dell|nell|un)['’](?=(?:un|otto|undici|ora)\p{L}*))*)(.*?)([^\p{L}\p{N}%€]*)$/iu.exec(t); return { a: m[1], x: m[2], c: keyIt(m[2]), p: m[3] }; });
  const c = i => (w[i] ? w[i].c : ''), open = i => !!w[i] && !w[i].p, out = [];
  const one = i => { const s = c(i); if (/^\d+$/.test(s)) return { v: +s, j: i + 1, d: true }; let v = numIt(s), j = i + 1; if (v === null) return null; for (let k = j; k < i + 4 && w[k] && open(k - 1) && (/^(?:cento|mila|mille)/.test(c(k)) || /(?:cento|mila|mille)$/.test(c(k - 1))); k++) { const y = numIt(w.slice(i, k + 1).map(q => q.c).join('')); if (y === null) break; v = y; j = k + 1; } return { v, j }; };
  const read = i => {
    let r = one(i);
    if (!r) return null;
    if (open(r.j - 1) && c(r.j) === 'virgola' && open(r.j)) { let s = '', k = r.j + 1; for (; w[k];) { const q = numIt(c(k)); if (q === null) break; s += q; k++; if (!open(k - 1)) break; } if (s) r = { v: +(r.v + '.' + s), j: k, dec: true }; }
    if (open(r.j - 1) && /^milion[ei]$/.test(c(r.j))) { let v = Math.round(r.v * 1e6), j = r.j + 1, b1 = true; if (c(j) === 'e' && /^mezzo$/.test(c(j + 1)) && open(j - 1)) { v += 5e5; j += 2; } else { const q = open(j - 1) ? one(c(j) === 'e' ? j + 1 : j) : null; if (q && q.v >= 1000) { v += q.v; j = q.j; b1 = false; } } r = { v, j, big: b1 }; }
    return r;
  };
  const put = (i, j, t) => { out.push(w[i].a + t + w[j - 1].p); return j; };
  for (let i = 0; i < w.length;) {
    const x = c(i), p = c(i - 1), n = c(i + 1), keep = () => { out.push(w[i].a + w[i].x + w[i].p); i++; };
    if (x in IT_ORD && open(i) && (/^(?:piano|classe|corsa|strada|via|porta|fermata|fila|traversa)$/.test(n) || x === 'primo' && n in IT_MONTH)) { out.push(w[i].a + IT_ORD[x] + (/a$/.test(x) ? 'ª' : '°')); i++; continue; }
    // 하나씩 부른 번호
    { let k = i, s = ''; while (w[k] && (IT_1[c(k)] ?? 10) < 10 && !/^una?$/.test(c(k))) { s += IT_1[c(k)]; k++; if (!open(k - 1)) break; } if (s.length >= 3 && !(open(k - 1) && (IT_UNIT.test(c(k)) || /^(?:cento|mila|milion)/.test(c(k))))) { i = put(i, k, s); continue; } }
    if (x === 'mille' && (/^grazie$/.test(p) || /^(?:grazie|scuse|auguri|baci|volte)$/.test(n))) { keep(); continue; }      // grazie mille 는 수가 아니다
    const r = read(i);
    if (!r) { keep(); continue; }
    const { v, j } = r, next = open(j - 1) ? c(j) : '', unit = IT_UNIT.test(next), clock = /^(?:le|alle|dalle|sulle|delle|ore)$/.test(p) || /(?:l|all|dall)['’]$/i.test(w[i].a);
    // 시각: alle undici e trentacinque → alle 11:35
    if (clock && /^una$/.test(x) && !(open(j - 1) && (next === 'e' || next === 'meno'))) { keep(); continue; }      // all’una 는 그대로
    if (clock && v >= 1 && v <= 24 && Number.isInteger(v) && !unit) {
      if ((next === 'e' || next === 'meno') && open(j)) {
        const q = one(j + 1), far = q && open(q.j - 1) ? c(q.j) : '';
        if (q && !(c(j + 1) === 'un') && q.v < 60 && !IT_UNIT.test(far) || q && /^minuti$/.test(far)) { const e = /^minuti$/.test(far) ? q.j + 1 : q.j; if (next === 'e') { i = put(i, e, `${v}:${String(q.v).padStart(2, '0')}`); } else { out.push(w[i].a + v, 'meno', q.v + w[e - 1].p); i = e; } continue; }
      }
      const q = open(j - 1) ? one(j) : null, far = q && open(q.j - 1) ? c(q.j) : '';
      if (q && q.v >= 10 && q.v < 60 && !IT_UNIT.test(far)) { i = put(i, q.j, `${v}:${q.v}`); continue; }
      if (!r.d) { i = put(i, j, String(v)); continue; }
    }
    // dodici (euro) e cinquanta → 12,50 euro
    { const e = next === 'euro' && open(j) ? 1 : 0, k = j + e; if (open(k - 1) && c(k) === 'e' && Number.isInteger(v) && v < 10000 && !clock) { const q = open(k) ? one(k + 1) : null, far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 5 && q.v < 100 && (e || q.v % 5 === 0 && q.v >= 10) && (!IT_UNIT.test(far) || /^centesimi$|^euro$/.test(far))) { i = put(i, /^centesimi$|^euro$/.test(far) ? q.j + 1 : q.j, `${fmtIt(v)},${String(q.v).padStart(2, '0')} euro`); continue; } } }
    if (r.d) { keep(); continue; }
    if (v > 1 && v < 10 && j === i + 1 && !unit && (/^(?:voi|noi|loro|quei|quelle|questi|queste)$/.test(p) || p === 'e' && /^tutt[ie]$/.test(c(i - 2)))) { keep(); continue; }      // voi due·tutti e due 는 사람을 가리키는 말
    if (/^una?$/.test(x) && j === i + 1 && !/^(?:euro|chilo|chilometro|per)$/.test(next)) { keep(); continue; }
    if (x === 'uno' && j === i + 1 && !IT_NO.test(p)) { keep(); continue; }
    if (x === 'sei' && j === i + 1 && !unit && !IT_NO.test(p) && (!next || !/^(?:per|in|a|di|da|con|sono|siamo|circa|altri|altre|gli|le|i|ogni|ho|vorrei|prendo|e|ci)$/.test(p))) { keep(); continue; }      // sei 는 ‘너는 …이다’이기도 하다
    if (next === 'per' && c(j + 1) === 'cento' && open(j)) { i = put(i, j + 2, `${fmtIt(v)}%`); continue; }
    if (next === 'percento') { i = put(i, j + 1, `${fmtIt(v)}%`); continue; }
    const year = v >= 1900 && v <= 2099 && !unit && !r.dec;
    i = put(i, j, r.big && v % 1e5 === 0 ? `${fmtIt(v / 1e6)} ${v === 1e6 ? 'milione' : 'milioni'}` : year ? String(v) : fmtIt(v));
  }
  return out.join(' ');
}
const IT_PART = { mattina: '아침', mattino: '아침', pomeriggio: '오후', sera: '저녁', notte: '밤' }, IT_P = '(?:' + NS + '(?:di|del|della)' + NS + '(mattina|mattino|pomeriggio|sera|notte))?', IT_AT = `(?:(?:al|dal|sul|)le|(?<=(?:treno|volo|autobus|pullman|bus|corsa|messa|volta)${NS})delle|ore|all['’]|l['’]|dall['’])${NS}?`;
const IT_MON = Object.keys(IT_MONTH).join('|'), DAY_IT = p => (p ? IT_PART[p.toLowerCase()] : '');
const cntKo = (n, u, half) => { const v = numVal(n), t = `${numKoOf(v)}${u}`; return { ko: half ? `${t} 반` : t, v: [Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
const HALF_IT = `(${NS}e${NS}mezz[ao])?`;
const NUM_CHIPS = [
  [`(?:(\\d+)|un)${NS}minut[oi](?:${NS}e|,)?${NS}(\\d{1,2}(?:,\\d+)?)${NS}second[oi]`, minSecKo],
  [`${N_FO}${NS}(milioni|milione|mila)${NS}(?:di${NS})?(?:euro|€)`, (n, b) => { const v = Math.round(numVal(n) * (/^mili/i.test(b) ? 1e6 : 1e3)); return [moneyKo(v, '유로'), v]; }],
  [`€${NS}?${N_FO}|${N_FO}${NS}?(?:€|euro)`, (a, b) => { const v = numVal(a || b); return [moneyKo(v, '유로'), v]; }],
  [`${N_FO}${NS}(centesimi|centesimo|franchi|dollari)`, (n, u) => { const v = numVal(n); return [moneyKo(v, /^c/i.test(u) ? '센트' : /^f/i.test(u) ? '프랑' : '달러'), v]; }],
  [`${N_FO}${NS}?(?:%|per cento|percento)`, n => [`${numKoOf(numVal(n))}%`, numVal(n)]],
  [`${IT_AT}(\\d{1,2}|una)${NS}(e|meno)${NS}(un quarto|mezz[ao]|tre quarti|\\d{1,2})(?:${NS}minuti)?${IT_P}`, (h, s, m, p) => { h = /una/i.test(h) ? 1 : +h; const k = m.toLowerCase(), d = (/^un q/.test(k) ? 15 : /^mezz/.test(k) ? 30 : /^tre q/.test(k) ? 45 : +m) * (/^m/i.test(s) ? -1 : 1), t = ((h * 60 + d) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return h > 24 ? null : clockKo(h <= 12 && !hh ? 12 : hh, t % 60, DAY_IT(p)); }],
  [`(?:${IT_AT})?(\\d{1,2})[:.](\\d{2})(?!\\d)${IT_P}`, (h, m, p) => clockKo(h, m, DAY_IT(p))],
  [`${IT_AT}(\\d{1,2}|una)(?:${NS}in punto)?${IT_P}`, (h, p) => { h = /una/i.test(h) ? 1 : +h; return h >= 1 && h <= 24 ? clockKo(h, 0, DAY_IT(p)) : null; }],
  [`mezzogiorno${NS}e${NS}mezz[ao]`, () => clockKo(12, 30)], ['mezzogiorno', () => ({ ko: '낮 12시', v: [[12, 0]] })], ['mezzanotte', () => ({ ko: '밤 12시', v: [[12, 0, 24]] })],
  [`(\\d{1,2})[°º]?${NS}(${IT_MON})(?:${NS}(\\d{4}))?`, (d, m, y) => { const k = IT_MONTH[m.toLowerCase()]; return +d > 31 ? null : { ko: `${y ? y + '년 ' : ''}${k}월 ${+d}일`, v: [k, +d, ...(y ? [+y] : [])] }; }],
  [`(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, (d, m, y) => (+m > 12 || +d > 31 ? null : { ko: `${y ? (y.length === 2 ? '20' + y : y) + '년 ' : ''}${+m}월 ${+d}일`, v: [+m, +d] })],
  [`(\\d{1,2})[°º]${NS}piano`, n => floorKo(n)], ['piano terra|pianterreno', () => ({ ko: '지상층(우리나라식 1층)', v: [[0, 1]] })],
  [`(\\d{1,2})[ª°º]${NS}(classe|corsa|fermata|fila)`, (n, u) => [`${n}${{ classe: '등석', corsa: '번째 경주', fermata: '번째 정류장', fila: '번째 줄' }[u.toLowerCase()]}`, +n]],
  [`(camera|binario|linea|gate|uscita|terminal|carrozza|posto|autobus|bus|sportello|cassa|sala|box|gabbia|lotto|hip|tavolo|pompa|numero)${NS}(?:numero${NS})?(\\d{1,5})(?!${NS}(?:nott[ei]|person[ae]|giorn[oi]|or[ae]|lett[oi]|euro|minut[oi]))`, (k, n) => { k = k.toLowerCase(); return [k === 'camera' ? `객실 ${n}호` : k === 'binario' ? `${n}번 승강장` : k === 'carrozza' ? `${n}호차` : k === 'posto' ? `좌석 ${n}번` : k === 'linea' ? `${n}호선` : /bus$/.test(k) ? `${n}번 버스` : k === 'gate' ? `${n}번 탑승구` : k === 'terminal' ? `${n}터미널` : /^sport|^cassa/.test(k) ? `${n}번 창구` : k === 'uscita' ? `${n}번 출구` : k === 'sala' ? `${n}번 홀` : /^box|^gabbia/.test(k) ? `${n}번 칸` : /^lotto|^hip/.test(k) ? `경매 ${n}번` : `${n}번`, +n]; }],
  [`tre quarti d['’]ora`, () => ({ ko: '45분', v: [45] })], [`(?:un )?quarto d['’]ora`, () => ({ ko: '15분', v: [15] })], [`un['’]ora e mezza`, () => ({ ko: '1시간 반', v: [[1, 1.5, 30]] })], [`(?:una )?mezz['’]?${NS}?ora`, () => ({ ko: '30분', v: [[30, 0.5]] })],
  [`${N_FO}${NS}(?:minut[oi]|min\\.?)`, n => cntKo(n, '분')], [`${N_FO}${NS}or[ae]${HALF_IT}`, (n, h) => cntKo(n, '시간', h)], [`${N_FO}${NS}secondi`, n => cntKo(n, '초')],
  [`(\\d+)${NS}giorn[oi]`, n => daysKo(n)], [`(\\d+)${NS}nott[ei]`, n => [`${n}박`, +n]], [`${N_FO}${NS}settiman[ae]${HALF_IT}`, (n, h) => cntKo(n, '주', h)], [`${N_FO}${NS}mes[ei]${HALF_IT}`, (n, h) => cntKo(n, '개월', h)],
  [`(?:ha|di)${NS}(\\d+)${NS}anni`, n => [`${n}살(${n}세)`, +n]], [`${N_FO}${NS}ann[oi]${HALF_IT}`, (n, h) => cntKo(n, '년', h)],
  [`${N_FO}${NS}?(?:chilometr[oi]|km)`, n => cntKo(n, 'km')], [`${N_FO}${NS}?(?:centimetr[oi]|cm)`, n => cntKo(n, 'cm')], [`${N_FO}${NS}?(?:metr[oi]|m)`, n => cntKo(n, 'm')], [`${N_FO}${NS}?(?:chilogramm[oi]|chil[oi]|kg)`, n => cntKo(n, 'kg')], [`${N_FO}${NS}ett[oi]`, n => cntKo(String(numVal(n) * 100).replace('.', ','), 'g')], [`${N_FO}${NS}?(?:gramm[oi]|g)`, n => cntKo(n, 'g')], [`${N_FO}${NS}?(?:litr[oi]|l)`, n => cntKo(n, '리터')], [`${N_FO}${NS}?(?:grad[oi]|°C?)`, n => cntKo(n, '도')],
  [`(\\d+)${NS}(?:persone|adulti|bambini)`, n => [`${n}명`, +n]], [`(\\d+)${NS}(?:cavall[aeio]|fattrici|puledr[aeio]|stalloni)`, n => [`${n}마리`, +n]], [`(\\d+)${NS}(?:volt[ae]|cors[ae]|vittori[ae])`, n => [`${n}번`, +n]], [`(\\d+)${NS}(?:valigie|biglietti|bagagli|borse)`, n => [`${n}개`, +n]],
  [`${N_FO}${NS}(?:milioni|milione)`, n => { const v = Math.round(numVal(n) * 1e6); return [numKoOf(v), v]; }],
  [`(?:nel${NS}|dal${NS})?(19\\d{2}|20\\d{2})`, y => [`${y}년`, +y]],
  ['(\\d{1,3}(?:\\.\\d{3})+)', n => [numKoOf(numVal(n)), numVal(n)]],
  ['\\d{3}(?:[ ,-]+\\d{2,4}){1,}', w => ({ ko: w, v: [] })],
];
