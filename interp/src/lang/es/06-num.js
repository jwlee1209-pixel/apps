// ───────────────────────── 스페인어 수: 낱말 → 숫자, 수 칩 ─────────────────────────
// setenta y cinco mil → 75.000 · doce con cincuenta → 12,50 · las once y treinta y cinco → las 11:35 · quince de marzo → 15 de marzo
// un/una 는 ‘하나의’일 때가 많아 단위(euro·kilo…)나 번호 뒤에서만 1로 본다. 시각의 y media·menos cuarto 는 말한 그대로 두고 칩이 풀어 준다
const ES_1 = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const ES_10 = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const ES_100 = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
const ES_ORD = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, septimo: 7, septima: 7, octavo: 8, octava: 8, noveno: 9, novena: 9, decimo: 10, decima: 10 };
const ES_MONTH = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const ES_UNIT = /^(?:horas?|euros?|centimos?|pesos?|dolar|dolares|minutos?|segundos|dias?|noches?|semanas?|mes|meses|anos?|metros?|kilometros?|centimetros?|kilos?|gramos?|litros?|personas?|grados?|por|veces|yeguas?|caballos?|potros?|potrillos?|victorias?|carreras?|habitaciones|camas?|maletas?|billetes?|boletos?|entradas?|paradas?|estaciones|botellas?|porciento)$/;
const ES_NO = /^(?:numero|via|anden|linea|habitacion|puerta|terminal|vagon|coche|asiento|plaza|autobus|bus|ventanilla|mostrador|caja|sala|salida|box|lote|lot|hip|mesa|cajon|pagina|vuelo|tren|parada|planta|piso)$/;
const fmtEs = v => (Number.isInteger(v) ? String(v).replace(/\B(?=(\d{3})+$)/g, v >= 1000 ? '.' : '') : String(v).replace('.', ','));
const keyEs = s => deaccent(String(s || '').toLowerCase()).replace(/cientas$/, 'cientos').replace(/^quinientas$/, 'quinientos');
const ONE_BY_ONE = 'cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve';
function digitsFo(text) {
  const w = calledOut(squash(text), ONE_BY_ONE).split(' ').map(t => { const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}%€]*)$/u.exec(t); return { a: m[1], x: m[2], c: keyEs(m[2]), p: m[3] }; });
  const c = i => (w[i] ? w[i].c : ''), open = i => !!w[i] && !w[i].p, out = [], low = x => x in ES_1 ? ES_1[x] : x in ES_10 ? ES_10[x] : x in ES_100 ? ES_100[x] : null;
  // 백 아래: treinta y cinco
  const two = i => { const x = c(i); if (x in ES_10) return c(i + 1) === 'y' && open(i) && open(i + 1) && ES_1[c(i + 2)] > 0 && ES_1[c(i + 2)] < 10 ? { v: ES_10[x] + ES_1[c(i + 2)], j: i + 3 } : { v: ES_10[x], j: i + 1 }; return x in ES_1 ? { v: ES_1[x], j: i + 1 } : null; };
  // 천 아래: ciento veinte, doscientos cincuenta y dos
  const three = i => { if (!(c(i) in ES_100)) return two(i); const v = ES_100[c(i)], q = c(i) !== 'cien' && open(i) ? two(i + 1) : null; return q && q.v > 0 ? { v: v + q.v, j: q.j } : { v, j: i + 1 }; };
  const six = i => { if (c(i) === 'mil') { const q = open(i) ? three(i + 1) : null; return q ? { v: 1000 + q.v, j: q.j } : { v: 1000, j: i + 1 }; } const a = three(i); if (!a || a.v < 2 || !open(a.j - 1) || c(a.j) !== 'mil') return a; const q = open(a.j) ? three(a.j + 1) : null; return q && q.v > 0 ? { v: a.v * 1000 + q.v, j: q.j } : { v: a.v * 1000, j: a.j + 1 }; };
  const read = i => {
    if (/^\d+$/.test(c(i))) return { v: +c(i), j: i + 1, d: true };
    let r = six(i);
    if (!r) return null;
    if (open(r.j - 1) && c(r.j) === 'coma' && open(r.j)) { let s = '', k = r.j + 1; for (; w[k];) { const q = two(k); if (!q) break; s += q.v; k = q.j; if (!open(k - 1)) break; } if (s) r = { v: +(r.v + '.' + s), j: k, dec: true }; }
    if (open(r.j - 1) && /^millon(?:es)?$/.test(c(r.j))) { let v = Math.round(r.v * 1e6), j = r.j + 1, b1 = true; if (c(j) === 'y' && /^medio$/.test(c(j + 1)) && open(j - 1)) { v += 5e5; j += 2; } else { const q = open(j - 1) ? six(j) : null; if (q && q.v >= 1000) { v += q.v; j = q.j; b1 = false; } } r = { v, j, big: b1 }; }
    return r;
  };
  const put = (i, j, t) => { out.push(w[i].a + t + w[j - 1].p); return j; };
  for (let i = 0; i < w.length;) {
    const x = c(i), p = c(i - 1), n = c(i + 1), keep = () => { out.push(w[i].a + w[i].x + w[i].p); i++; };
    if (x in ES_ORD && open(i) && (/^(?:planta|piso|clase|carrera|calle|puerta|parada|fila)$/.test(n) || x === 'primero' && n === 'de' && c(i + 2) in ES_MONTH)) { out.push(w[i].a + (n === 'de' ? '1' : `${ES_ORD[x]}.${/a$/.test(x) ? 'ª' : /er$/.test(x) ? 'er' : 'º'}`)); i++; continue; }
    // 하나씩 부른 번호
    { let k = i, s = ''; while (w[k] && (ES_1[c(k)] ?? 10) < 10 && !/^una?$/.test(c(k))) { s += ES_1[c(k)]; k++; if (!open(k - 1)) break; } if (s.length >= 3 && !(open(k - 1) && (ES_UNIT.test(c(k)) || /^(?:mil|millon)/.test(c(k))))) { i = put(i, k, s); continue; } }
    if (x === 'mil' && /^(?:gracias|perdones|disculpas|veces)$/.test(n) || x === 'un' && n === 'millon' && c(i + 3) === 'gracias') { keep(); continue; }      // mil gracias 는 수가 아니다
    const r = read(i);
    if (!r) { keep(); continue; }
    const { v, j } = r, next = open(j - 1) ? c(j) : '', unit = ES_UNIT.test(next);
    // 시각: a las once y treinta y cinco → a las 11:35
    if (/^(?:las|la)$/.test(p) && v >= 1 && v <= 24 && Number.isInteger(v) && (p === 'las' || v === 1) && !(unit && next !== 'horas')) {
      if (next === 'y' && open(j)) { const q = two(j + 1), e = q ? q.j : 0, far = q && open(e - 1) ? c(e) : ''; if (q && q.v >= 5 && q.v < 60 && !ES_UNIT.test(far) || q && far === 'minutos') { i = put(i, far === 'minutos' ? e + 1 : e, `${v}:${String(q.v).padStart(2, '0')}`); continue; } }
      const q = open(j - 1) ? two(j) : null, far = q && open(q.j - 1) ? c(q.j) : '';
      if (q && q.v >= 10 && q.v < 60 && !ES_UNIT.test(far)) { i = put(i, q.j, `${v}:${q.v}`); continue; }                      // las ocho treinta
      if (next === 'menos' && open(j)) { const m = two(j + 1); if (m && m.v < 30) { out.push(w[i].a + v, 'menos', m.v + w[m.j - 1].p); i = m.j; continue; } }
      if (v !== 2 || /^(?:a|son|hasta|desde|sobre|hacia|entre|para|de|y)$/.test(c(i - 2)) || !next) { i = put(i, j, String(v)); continue; }
      keep(); continue;
    }
    // doce (euros) con cincuenta → 12,50
    { const e = /^euros?$/.test(next) && open(j) ? 1 : 0, k = j + e; if (open(k - 1) && (c(k) === 'con' || e && c(k) === 'y') && Number.isInteger(v) && v < 10000) { const q = open(k) ? two(k + 1) : null, far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 5 && q.v < 100 && (!ES_UNIT.test(far) || /^centimos?$|^euros?$/.test(far))) { i = put(i, /^centimos?$|^euros?$/.test(far) ? q.j + 1 : q.j, `${fmtEs(v)},${String(q.v).padStart(2, '0')} euros`); continue; } } }
    if (r.d) { keep(); continue; }
    if (r.v > 1 && r.v < 10 && j === i + 1 && !ES_UNIT.test(next) && (/^(?:ustedes|nosotr[oa]s|vosotr[oa]s|ell[oa]s|es[oa]s|est[oa]s)$/.test(p) || /^l[oa]s$/.test(p) && !next)) { keep(); continue; }      // ustedes dos·los dos 는 사람을 가리키는 말
    if (/^una?$/.test(x) && j === i + 1 && !/^(?:euro|kilo|kilometro|peso|dolar|por)$/.test(next)) { keep(); continue; }
    if (x === 'uno' && j === i + 1 && !ES_NO.test(p) && !(next === 'de' && c(j + 1) in ES_MONTH)) { keep(); continue; }
    if (next === 'por' && c(j + 1) === 'ciento' && open(j)) { i = put(i, j + 2, `${fmtEs(v)} %`); continue; }
    if (next === 'porciento') { i = put(i, j + 1, `${fmtEs(v)} %`); continue; }
    const year = v >= 1900 && v <= 2099 && !unit && !r.dec;
    i = put(i, j, r.big && v % 1e5 === 0 ? `${fmtEs(v / 1e6)} ${v === 1e6 ? 'millón' : 'millones'}` : year ? String(v) : fmtEs(v));
  }
  return out.join(' ');
}
const ES_PART = { madrugada: '새벽', mañana: '아침', mediodía: '낮', tarde: '오후', noche: '밤' }, ES_P = '(?:' + NS + '(?:de la|por la|del)' + NS + '(madrugada|mañana|mediodía|tarde|noche)|' + NS + '([ap])\\.?' + NS + '?m\\.?)?';
const ES_MON = Object.keys(ES_MONTH).join('|');
const DAY_ES = (p, ap) => (p ? ES_PART[p.toLowerCase()] : ap ? (/a/i.test(ap) ? '오전' : '오후') : '');
const cntKo = (n, u, half) => { const v = numVal(n), t = `${numKoOf(v)}${u}`; return { ko: half ? `${t} 반` : t, v: [Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
const HALF_ES = `(${NS}y${NS}medi[ao])?`;
const NUM_CHIPS = [
  [`(?:(\\d+)|un)${NS}minutos?(?:${NS}(?:y|con)|,)?${NS}(\\d{1,2}(?:[.,]\\d+)?)${NS}segundos?`, minSecKo],
  [`${N_FO}${NS}(millones|millón|mil)${NS}(?:de${NS})?(euros|€|pesos|dólares)`, (n, b, u) => { const v = Math.round(numVal(n) * (/^mill/i.test(b) ? 1e6 : 1e3)); return [moneyKo(v, { euros: '유로', '€': '유로', pesos: '페소' }[u.toLowerCase()] || '달러'), v]; }],
  [`€${NS}?${N_FO}|${N_FO}${NS}?(?:€|euros?)`, (a, b) => { const v = numVal(a || b); return [moneyKo(v, '유로'), v]; }],
  [`\\$${NS}?${N_FO}`, n => { const v = numVal(n); return [`$${comma(v)}(페소나 달러)`, v]; }],
  [`${N_FO}${NS}(céntimos?|pesos?|dólares|dólar|soles|centavos?)`, (n, u) => { const v = numVal(n); u = u.toLowerCase(); return [moneyKo(v, /^cént/.test(u) ? '센트' : /^peso/.test(u) ? '페소' : u === 'soles' ? '솔' : /^centavo/.test(u) ? '센타보' : '달러'), v]; }],
  [`${N_FO}${NS}?(?:%|por ciento)`, n => [`${numKoOf(numVal(n))}%`, numVal(n)]],
  [`(?:(?:a|son|es|hasta|desde|sobre|hacia|entre|para|de)${NS})?(?:las?)${NS}(\\d{1,2})${NS}(y|menos)${NS}(cuarto|media|\\d{1,2})(?:${NS}minutos)?${ES_P}`, (h, s, m, p, ap) => { const k = m.toLowerCase(), d = (k === 'cuarto' ? 15 : k === 'media' ? 30 : +m) * (/^m/i.test(s) ? -1 : 1), t = ((+h * 60 + d) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return clockKo(+h <= 12 && !hh ? 12 : hh, t % 60, DAY_ES(p, ap)); }],
  [`(?:(?:a|son|es|hasta|desde|sobre|hacia|entre|para|de)${NS})?(?:las?${NS})?(\\d{1,2})[:.](\\d{2})(?!\\d)(?:${NS}(?:horas|h))?${ES_P}`, (h, m, p, ap) => clockKo(h, m, DAY_ES(p, ap))],
  [`(?:a|son|es|hasta|desde|sobre|hacia|entre|para|de|y)${NS}las?${NS}(\\d{1,2})(?!\\.?(?:[ªº\\d]|er))(?:${NS}(?:en punto|horas))?${ES_P}`, (h, p, ap) => (+h >= 1 && +h <= 24 ? clockKo(h, 0, DAY_ES(p, ap)) : null)],
  [`de${NS}(\\d{1,2})${NS}a${NS}(\\d{1,2})(?:${NS}y${NS}(media|cuarto))?(?!${NS}?[%€]|${NS}(?:de|y|${LANG.units}|veces)(?![\\p{L}]))`, (a, b, m) => (+a > 24 || +b > 24 ? null : { ko: `${a}시~${b}시${m ? (/^m/i.test(m) ? ' 30분' : ' 15분') : ''}`, v: [+a, +b] })],
  [`(\\d{1,2})(?:º|°)?${NS}de${NS}(${ES_MON})(?:${NS}(?:de|del)${NS}(\\d{4}))?`, (d, m, y) => { const k = ES_MONTH[m.toLowerCase()]; return +d > 31 ? null : { ko: `${y ? y + '년 ' : ''}${k}월 ${+d}일`, v: [k, +d, ...(y ? [+y] : [])] }; }],
  [`(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, (d, m, y) => (+m > 12 || +d > 31 ? null : { ko: `${y ? (y.length === 2 ? '20' + y : y) + '년 ' : ''}${+m}월 ${+d}일`, v: [+m, +d] })],
  [`(\\d{1,2})\\.(?:ª|º|er)${NS}(?:planta|piso)`, n => floorKo(n)], ['planta baja', () => ({ ko: '지상층(우리나라식 1층)', v: [[0, 1]] })],
  [`(\\d{1,2})\\.(?:ª|º|er)${NS}(clase|carrera|parada|fila)`, (n, u) => [`${n}${{ clase: '등석', carrera: '번째 경주', parada: '번째 정류장', fila: '번째 줄' }[u.toLowerCase()]}`, +n]],
  [`(habitación|vía|andén|línea|puerta|terminal|vagón|coche|asiento|plaza|autobús|bus|ventanilla|mostrador|caja|sala|salida|box|cajón|lote|hip|mesa|número)${NS}(?:número${NS})?(\\d{1,5})(?!${NS}(?:noches?|personas?|días?|horas?|camas?|euros?|minutos?|pesos?))`, (k, n) => { k = k.toLowerCase(); return [k === 'habitación' ? `객실 ${n}호` : /^vía|^andén/.test(k) ? `${n}번 승강장` : /^vagón|^coche/.test(k) ? `${n}호차` : /^asiento|^plaza/.test(k) ? `좌석 ${n}번` : k === 'línea' ? `${n}호선` : /bus$|^autob/.test(k) ? `${n}번 버스` : k === 'puerta' ? `${n}번 문(탑승구)` : k === 'terminal' ? `${n}터미널` : /^venta|^mostr|^caja/.test(k) ? `${n}번 창구` : k === 'salida' ? `${n}번 출구` : k === 'sala' ? `${n}번 홀` : /^box|^cajón/.test(k) ? `${n}번 칸` : /^lote|^hip/.test(k) ? `경매 ${n}번` : `${n}번`, +n]; }],
  [`cuarto de hora`, () => ({ ko: '15분', v: [15] })], [`tres cuartos de hora`, () => ({ ko: '45분', v: [45] })], [`(?:una )?hora y media`, () => ({ ko: '1시간 반', v: [[1, 1.5, 30]] })], [`media hora`, () => ({ ko: '30분', v: [[30, 0.5]] })],
  [`${N_FO}${NS}(?:minutos?|min\\.?)`, n => cntKo(n, '분')], [`${N_FO}${NS}horas?${HALF_ES}`, (n, h) => cntKo(n, '시간', h)], [`${N_FO}${NS}segundos?`, n => cntKo(n, '초')],
  [`(\\d+)${NS}días?`, n => daysKo(n)], [`(\\d+)${NS}noches?`, n => [`${n}박`, +n]], [`${N_FO}${NS}semanas?${HALF_ES}`, (n, h) => cntKo(n, '주', h)], [`${N_FO}${NS}mes(?:es)?${HALF_ES}`, (n, h) => cntKo(n, '개월', h)],
  [`tiene${NS}(\\d+)${NS}años`, n => [`${n}살`, +n]], [`de${NS}(\\d+)${NS}años`, n => [`${n}살(${n}세)`, +n]], [`${N_FO}${NS}años?${HALF_ES}`, (n, h) => cntKo(n, '년', h)],
  [`${N_FO}${NS}?(?:kilómetros?|km)`, n => cntKo(n, 'km')], [`${N_FO}${NS}?(?:centímetros?|cm)`, n => cntKo(n, 'cm')], [`${N_FO}${NS}?(?:metros?|m)`, n => cntKo(n, 'm')], [`${N_FO}${NS}?(?:kilogramos?|kilos?|kg)`, n => cntKo(n, 'kg')], [`${N_FO}${NS}?(?:gramos?|g)`, n => cntKo(n, 'g')], [`${N_FO}${NS}?(?:litros?|l)`, n => cntKo(n, '리터')], [`${N_FO}${NS}?(?:grados?|°C?)`, n => cntKo(n, '도')],
  [`(\\d+)${NS}(?:personas|adultos|niños)`, n => [`${n}명`, +n]], [`(\\d+)${NS}(?:caballos?|yeguas?|potros?|potrillos?|potrancas?|sementales)`, n => [`${n}마리`, +n]], [`(\\d+)${NS}veces`, n => [`${n}번`, +n]], [`(\\d+)${NS}(?:maletas|entradas|billetes|boletos|bolsas)`, n => [`${n}개`, +n]],
  [`${N_FO}${NS}(?:millones|millón)`, n => { const v = Math.round(numVal(n) * 1e6); return [numKoOf(v), v]; }],
  [`(?:año${NS}|en${NS}|desde${NS}|de${NS})?(19\\d{2}|20\\d{2})`, y => [`${y}년`, +y]],
  ['(\\d{1,3}(?:\\.\\d{3})+)', n => [numKoOf(numVal(n)), numVal(n)]],
  [`(\\d{1,4},\\d{2})`, n => [moneyKo(numVal(n), ''), numVal(n)]],
  ['\\d{3}(?:[ ,-]+\\d{2,3}){2,}', w => ({ ko: w, v: [] })],
  ['0\\d{2,}(?:[ /,-]+\\d{2,})*', w => ({ ko: w, v: [] })],
];
