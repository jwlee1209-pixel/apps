// ───────────────────────── 독일어 수: 낱말 → 숫자, 수 칩 ─────────────────────────
// fünfundsiebzigtausend → 75.000 · zwölf Euro fünfzig → 12,50 Euro · acht Uhr dreißig → 8:30 Uhr · am fünfzehnten März → am 15. März
// ein/eine 는 ‘하나의’일 때가 많아 단위(Uhr·Euro·Prozent…)나 번호 앞뒤에서만 1로 본다
const DE_1 = { null: 0, ein: 1, eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const DE_10 = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
const DE_BIG = { million: 1e6, millionen: 1e6, mio: 1e6, milliarde: 1e9, milliarden: 1e9 };
const DE_MONTH = { januar: 1, jänner: 1, februar: 2, feber: 2, märz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
// 한 낱말로 붙여 쓴 수의 값. 수가 아니면 null
function numDe(w) {
  w = String(w || '').toLowerCase().replace(/(\p{L})-(?=\p{L})/gu, '$1');
  if (w in DE_1) return DE_1[w];
  if (w in DE_10) return DE_10[w];
  if (/^(?:eineinhalb|anderthalb)$/.test(w)) return 1.5;
  let m = /^(.+)einhalb$/.exec(w);
  if (m) { const a = numDe(m[1]); return a === null ? null : a + 0.5; }
  if ((m = /^(.*?)tausend(?:und)?(.*)$/.exec(w))) { const a = m[1] ? numDe(m[1]) : 1, b = m[2] ? numDe(m[2]) : 0; return a === null || b === null || a > 999 || a < 1 || b > 999 ? null : a * 1000 + b; }
  if ((m = /^(.*?)hundert(?:und)?(.*)$/.exec(w))) { const a = m[1] ? numDe(m[1]) : 1, b = m[2] ? numDe(m[2]) : 0; return a === null || b === null || a > 99 || a < 1 || b > 99 ? null : a * 100 + b; }
  if ((m = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(.+)$/.exec(w)) && m[2] in DE_10) return DE_10[m[2]] + DE_1[m[1]];
  return null;
}
// 차례를 나타내는 낱말(fünfzehnten → 15)
function ordDe(w) {
  w = String(w || '').toLowerCase();
  const m = /^(.+?)(?:st|t)(?:e|en|er|es|em)$/.exec(w);
  if (!m) return null;
  const s = m[1], v = s === 'er' ? 1 : s === 'drit' || s === 'drittt' ? 3 : s === 'sieb' ? 7 : /^ach$/.test(s) ? 8 : numDe(s);
  return v === null || v < 1 || !Number.isInteger(v) || (s === 'ein' || s === 'eins') ? null : v;
}
const DE_UNIT = /^(?:uhr|euro|cent|franken|dollar|prozent|kilo|kilogramm|gramm|kilometer|meter|zentimeter|liter|grad|minuten?|stunden?|tagen?|nächten?|wochen?|monaten?|jahren?|personen|stück|mal|pferden?|stuten|fohlen|jährlinge|starts?|siegen?|rennen|zimmer|betten|koffer|plätzen?|tickets|karten|flaschen|stationen|haltestellen)$/;
const DE_NO = /^(?:nummer|gleis|linie|zimmer|zimmernummer|tor|gate|halle|wagen|platz|sitzplatz|bus|terminal|schalter|kasse|box|startbox|ausgang|kabine|katalognummer|lot|los|hip|losnummer|bahnsteig|seite|reihe|tisch|station|position|kategorie|klasse|flug)$/;
const DE_ORD = /^(?:stock|stockwerk|etage|obergeschoss|untergeschoss|klasse|rennen|reihe|platz|straße|querstraße|tür|kreuzung|ampel|haltestelle|station|mai|kategorie|abteilung)$/;
const fmtDe = v => (Number.isInteger(v) ? String(v).replace(/\B(?=(\d{3})+$)/g, v >= 1000 ? '.' : '') : String(v).replace('.', ','));
const ONE_BY_ONE = 'null|eins|zwei|zwo|drei|vier|fünf|sechs|sieben|acht|neun';
function digitsFo(text) {
  const w = calledOut(squash(text), ONE_BY_ONE).split(' ').map(t => { const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}%€]*)$/u.exec(t); return { a: m[1], x: m[2], c: m[2].toLowerCase(), p: m[3] }; });
  const c = i => (w[i] ? w[i].c : ''), open = i => !!w[i] && !w[i].p, out = [];
  // i 에서 시작하는 수 → { v, j }. 띄어 적은 것(fünfundsiebzig tausend, zwei Millionen dreihunderttausend)도 붙여 본다
  const one = i => { const s = c(i); if (/^\d+$/.test(s)) return { v: +s, j: i + 1 }; let v = numDe(s), j = i + 1; if (v === null) return null; for (let k = j; k < i + 3 && w[k] && open(k - 1) && (/^(?:hundert|tausend)/.test(c(k)) || /(?:hundert|tausend)$/.test(c(k - 1))); k++) { const y = numDe(w.slice(i, k + 1).map(q => q.c).join('')); if (y === null) break; v = y; j = k + 1; } return { v, j }; };
  const read = i => {
    let r = /^eine?$/.test(c(i)) && c(i + 1) in DE_BIG && open(i) ? { v: 1, j: i + 1 } : one(i);
    if (!r) return null;
    if (open(r.j - 1) && c(r.j) === 'komma' && open(r.j)) { let s = '', k = r.j + 1; for (; w[k] && (numDe(c(k)) ?? 100) < 100; k++) { s += numDe(c(k)); if (!open(k)) { k++; break; } } if (s) r = { v: +(r.v + '.' + s), j: k, dec: true }; }
    if (open(r.j - 1) && c(r.j) in DE_BIG) { const b = DE_BIG[c(r.j)]; let v = Math.round(r.v * b), j = r.j + 1, b1 = true; const q = open(j - 1) ? one(j) : null; if (q && q.v >= 1000 && q.v < b) { v += q.v; j = q.j; b1 = false; } r = { v, j, big: b1 }; }
    return r;
  };
  const put = (i, j, t) => { out.push(w[i].a + t + w[j - 1].p); return j; };
  for (let i = 0; i < w.length;) {
    const x = c(i), p = c(i - 1), n = c(i + 1), keep = () => { out.push(w[i].a + w[i].x + w[i].p); i++; };
    let m;
    if (x === 'tausend' && n === 'dank' || x === 'tausendmal' && !/^\d/.test(n)) { keep(); continue; }      // tausend Dank 는 수가 아니다
    if ((m = /^(.+)jährig(e[rnsm]?)?$/.exec(x)) && numDe(m[1]) > 0) { i = put(i, i + 1, `${numDe(m[1])}-jährig${m[2] || ''}`); continue; }
    if ((m = /^(.+)mal$/.exec(x)) && numDe(m[1]) > 1) { i = put(i, i + 1, `${numDe(m[1])}-mal`); continue; }
    // 날짜·층·등급: am fünfzehnten März → am 15. März, der dritte zehnte → 3.10.
    const o = ordDe(x);
    if (o !== null && open(i)) {
      const o2 = ordDe(n);
      if (n in DE_MONTH || DE_ORD.test(n)) { out.push(w[i].a + o + '.'); i++; continue; }
      if (o2 !== null && o <= 31 && o2 <= 12 && /^(?:am|der|den|dem|vom|zum|ab|bis)$/.test(p)) { i = put(i, i + 2, `${o}.${o2}.`); continue; }
    }
    if (/^drei$/.test(x) && n === 'viertel' && open(i) && one(i + 2)) { out.push(w[i].a + 'dreiviertel'); i += 2; continue; }
    // 하나씩 부른 번호: null eins sieben sechs → 0176
    { let k = i, s = ''; while (w[k] && (DE_1[c(k)] ?? 10) < 10 && c(k) !== 'ein') { s += DE_1[c(k)]; k++; if (!open(k - 1)) break; } if (s.length >= 3 && !(open(k - 1) && (DE_UNIT.test(c(k)) || /^(?:hundert|tausend|million)/.test(c(k))))) { i = put(i, k, s); continue; } }
    const r = read(i);
    if (!r || /^\d+$/.test(x) && r.j === i + 1 && !(open(i) && /^(?:uhr|euro)$/.test(n))) { keep(); continue; }
    const { v, j } = r, next = open(j - 1) ? c(j) : '', unit = DE_UNIT.test(next);
    if (v > 1 && v < 10 && j === i + 1 && !unit && /^(?:ihr|wir|euch|uns|alle)$/.test(p)) { keep(); continue; }      // ihr zwei·alle drei 는 사람을 가리키는 말
    if (x === 'ein' && r.j === i + 1 && !/^(?:uhr|euro|prozent|cent|kilometer|kilo)$/.test(next)) { keep(); continue; }
    if (x === 'eins' && r.j === i + 1 && !/^(?:um|gegen|ab|bis|nach|vor|halb|viertel)$/.test(p) && !DE_NO.test(p) && !/^(?:uhr|zu|plus)$/.test(next)) { keep(); continue; }
    // acht Uhr dreißig → 8:30 Uhr, zwölf Euro fünfzig → 12,50 Euro
    if (next === 'uhr' && v <= 24 && open(j)) { const q = one(j + 1), far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v < 60 && Number.isInteger(q.v) && c(j + 1) !== 'ein' && !DE_UNIT.test(far)) { i = put(i, q.j, `${v}:${String(q.v).padStart(2, '0')} Uhr`); continue; } }
    if (next === 'euro' && open(j) && Number.isInteger(v)) { const k = c(j + 1) === 'und' ? j + 2 : j + 1, q = one(k), far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v < 100 && c(k) !== 'ein' && (far === 'cent' || k === j + 1 && !DE_UNIT.test(far))) { const e = far === 'cent' ? q.j + 1 : q.j; i = put(i, e, `${fmtDe(v)},${String(q.v).padStart(2, '0')} Euro`); continue; } }
    const year = v >= 1900 && v <= 2099 && !unit && !r.dec;
    i = put(i, j, r.big && v % 1e5 === 0 ? `${fmtDe(v / (v >= 1e9 ? 1e9 : 1e6))} ${v >= 1e9 ? (v === 1e9 ? 'Milliarde' : 'Milliarden') : v === 1e6 ? 'Million' : 'Millionen'}` : year ? String(v) : fmtDe(v));
  }
  return out.join(' ').replace(/(\d) Prozent\b/g, '$1 %');
}
const DE_PART = { morgens: '아침', früh: '아침', vormittags: '오전', mittags: '낮', nachmittags: '오후', abends: '저녁', nachts: '밤' }, DE_P = '(?:' + NS + '(morgens|früh|vormittags|mittags|nachmittags|abends|nachts))?';
const DE_MON = Object.keys(DE_MONTH).join('|'), DE_WD = { montag: '월', dienstag: '화', mittwoch: '수', donnerstag: '목', freitag: '금', samstag: '토', sonnabend: '토', sonntag: '일' };
const upH = (h, d) => { h = +h - d; return h < 1 ? h + 12 : h; };            // halb 1 = 12시 30분
const cntKo = (n, u) => { const v = numVal(n); return { ko: Number.isInteger(v * 2) && !Number.isInteger(v) && /시간|년|개월/.test(u) ? `${Math.floor(v) ? Math.floor(v) + u + ' ' : ''}반` : `${numKoOf(v)}${u}`, v: [Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
const DAY_DE = p => (p ? DE_PART[p.toLowerCase()] : '');
const NUM_CHIPS = [
  [`(?:(\\d+)|eine[rnm]?)${NS}(?:Minuten?|Min\\.?)(?:${NS}und|,)?${NS}(\\d{1,2}(?:,\\d+)?)${NS}(?:Sekunden?|Sek\\.?)`, minSecKo],
  [`${N_FO}${NS}?(Millionen|Million|Mio\\.?|Milliarden|Milliarde|Tausend)${NS}(?:Euro|€|EUR)`, (n, b) => { const v = Math.round(numVal(n) * (/^mio|^million/i.test(b) ? 1e6 : /^milliarde/i.test(b) ? 1e9 : 1e3)); return [moneyKo(v, '유로'), v]; }],
  [`(?:€|EUR)${NS}?${N_FO}|${N_FO}${NS}?(?:€|Euro|EUR)`, (a, b) => { const v = numVal(a || b); return [moneyKo(v, '유로'), v]; }],
  [`${N_FO}${NS}?(Cent|Franken|CHF|Dollar)`, (n, u) => { const v = numVal(n); return [moneyKo(v, { cent: '센트', dollar: '달러' }[u.toLowerCase()] || '프랑'), v]; }],
  [`${N_FO}${NS}?(?:%|Prozent)`, n => [`${numKoOf(numVal(n))}%`, numVal(n)]],
  [`(?:(\\d{1,2})(?:${NS}Minuten)?|Viertel)${NS}(nach|vor)${NS}(halb${NS})?(\\d{1,2})(?:${NS}Uhr)?${DE_P}`, (m, side, half, h, p) => { const d = (m ? +m : 15) * (side.toLowerCase() === 'vor' ? -1 : 1) + (half ? -30 : 0); if (+h > 24) return null; const t = ((+h * 60 + d) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return clockKo(+h <= 12 && !hh ? 12 : hh, t % 60, DAY_DE(p)); }],
  [`halb${NS}(\\d{1,2})(?:${NS}Uhr)?${DE_P}`, (h, p) => (+h >= 1 && +h <= 12 ? clockKo(upH(h, 1), 30, DAY_DE(p)) : null)],
  [`dreiviertel${NS}(\\d{1,2})(?:${NS}Uhr)?${DE_P}`, (h, p) => (+h >= 1 && +h <= 12 ? clockKo(upH(h, 1), 45, DAY_DE(p)) : null)],
  [`(\\d{1,2})[:.](\\d{2})${NS}?(?:Uhr|h)${DE_P}|(\\d{1,2}):(\\d{2})${DE_P}`, (a, b, p, c, d, q) => clockKo(a || c, b || d, DAY_DE(p || q))],
  [`(\\d{1,2})${NS}Uhr${DE_P}`, (h, p) => clockKo(h, 0, DAY_DE(p))],
  [`(?:um|gegen|ab|bis)${NS}(\\d{1,2})(?:${NS}(morgens|früh|vormittags|mittags|nachmittags|abends|nachts)|(?!${NS}?[%€\\d:]|\\.\\d|${NS}(?:zu|bis|oder|${LANG.units}|Kinder|Leute|Gäste|Pferde|Stuten|Fohlen|Plätze|Zimmer|Betten|Mal|Starts|Siege)(?![\\p{L}])))`, (h, p) => (+h >= 1 ? clockKo(h, 0, DAY_DE(p)) : null)],
  [`(\\d{1,2})\\.${NS}?(${DE_MON})(?:${NS}(\\d{4}))?`, (d, m, y) => { const k = DE_MONTH[m.toLowerCase()]; return { ko: `${y ? y + '년 ' : ''}${k}월 ${+d}일`, v: [k, +d, ...(y ? [+y] : [])] }; }],
  [`(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?`, (d, m, y) => (+m > 12 || +d > 31 ? null : { ko: `${y ? (y.length === 2 ? '20' + y : y) + '년 ' : ''}${+m}월 ${+d}일`, v: [+m, +d] })],
  [`(\\d{1,2})\\.${NS}(?:Stock(?:werk)?|Etage|Obergeschoss|OG)`, n => floorKo(n)],
  ['Erdgeschoss|EG', () => ({ ko: '지상층(우리나라식 1층)', v: [[0, 1]] })],
  [`(\\d{1,2})\\.${NS}(Klasse|Rennen|Reihe)`, (n, u) => [`${n}${{ klasse: '등석', rennen: '번째 경주', reihe: '번째 줄' }[u.toLowerCase()]}`, +n]],
  [`(?:am|den|vom|zum)${NS}(\\d{1,2})\\.(?!${NS}?(?:${DE_MON}|\\d))`, d => (+d <= 31 ? [`${+d}일`, +d] : null)],
  [`(Zimmer(?:nummer)?|Gleis|Bahnsteig|Wagen|Platz|Sitzplatz|Linie|Bus|Tor|Gate|Terminal|Schalter|Kasse|Halle|Ausgang|Kabine|Box|Startbox|Katalognummer|Losnummer|Los|Lot|Hip|Nummer|Tisch|Station)${NS}(\\d{1,5})(?!${NS}(?:Nächte?|Nacht|Personen|Tage?|Stunden?|Uhr|Minuten?|Euro|Betten))`, (k, n) => { k = k.toLowerCase(); return [/^zimmer/.test(k) ? `객실 ${n}호` : /^gleis|^bahnsteig/.test(k) ? `${n}번 승강장` : k === 'wagen' ? `${n}호차` : /platz$/.test(k) ? `좌석 ${n}번` : /^linie|^bus/.test(k) ? `${n}번 ${k === 'bus' ? '버스' : '노선'}` : /^tor$|^gate/.test(k) ? `${n}번 탑승구` : k === 'terminal' ? `${n}터미널` : /^schalter|^kasse/.test(k) ? `${n}번 창구` : k === 'halle' ? `${n}번 홀` : k === 'ausgang' ? `${n}번 출구` : /box$/.test(k) ? `${n}번 칸` : /^kat|^los|^lot|^hip/.test(k) ? `경매 ${n}번` : `${n}번`, +n]; }],
  [`halbe${NS}Stunde|halben${NS}Stunde`, () => ({ ko: '30분', v: [[30, 0.5]] })], ['Viertelstunde', () => ({ ko: '15분', v: [15] })], ['Dreiviertelstunde', () => ({ ko: '45분', v: [45] })],
  [`${N_FO}${NS}(?:Minuten?|Min\\.?)`, n => cntKo(n, '분')], [`${N_FO}${NS}(?:Stunden?|Std\\.?)`, n => cntKo(n, '시간')], [`${N_FO}${NS}Sekunden?`, n => cntKo(n, '초')],
  [`(\\d+)${NS}Tagen?|(\\d+)${NS}Tage`, (a, b) => daysKo(a || b)], [`(\\d+)${NS}(?:Nächten?)`, n => [`${n}박`, +n]], [`${N_FO}${NS}Wochen?`, n => cntKo(n, '주')], [`${N_FO}${NS}Monaten?`, n => cntKo(n, '개월')],
  [`(\\d+)-jährig(?:e[rnsm]?)?`, n => [`${n}세`, +n]], [`(\\d+)${NS}Jahre?${NS}alt`, n => [`${n}살`, +n]], [`${N_FO}${NS}Jahren?`, n => cntKo(n, '년')],
  [`${N_FO}${NS}?(Kilometern?|km)`, n => cntKo(n, 'km')], [`${N_FO}${NS}?(?:Zentimetern?|cm)`, n => cntKo(n, 'cm')], [`${N_FO}${NS}?(?:Metern?|m)`, n => cntKo(n, 'm')], [`${N_FO}${NS}?(?:Kilogramm|Kilos?|kg)`, n => cntKo(n, 'kg')], [`${N_FO}${NS}?(?:Gramm|g)`, n => cntKo(n, 'g')], [`${N_FO}${NS}?(?:Litern?|l)`, n => cntKo(n, '리터')], [`${N_FO}${NS}?(?:Grad|°C?)`, n => cntKo(n, '도')],
  [`(\\d+)${NS}(?:Personen|Leute|Erwachsenen?|Kindern?|Gäste)`, n => [`${n}명`, +n]], [`(\\d+)${NS}(?:Pferden?|Stuten|Hengsten?|Fohlen|Jährlingen?|Wallachen?)`, n => [`${n}마리`, +n]], [`(\\d+)-mal`, n => [`${n}번`, +n]], [`(\\d+)${NS}(?:Stück|Koffer|Tickets?|Karten|Taschen)`, n => [`${n}개`, +n]],
  [`(?:${N_FO})${NS}(Millionen|Million|Milliarden|Milliarde)`, (n, b) => { const v = Math.round(numVal(n) * (/^million/i.test(b) ? 1e6 : 1e9)); return [numKoOf(v), v]; }],
  [`(?:im${NS}Jahre?${NS}|seit${NS}|Jahrgang${NS}|Baujahr${NS})?(19\\d{2}|20\\d{2})`, y => [`${y}년`, +y]],
  ['(\\d{1,3}(?:\\.\\d{3})+)', n => [numKoOf(numVal(n)), numVal(n)]],
  ['0\\d{2,}(?:[ /,-]+\\d{2,})*', w => ({ ko: w, v: [] })],
];
