// ───────────────────────── 불어 수: 낱말 → 숫자, 수 칩 ─────────────────────────
// soixante-quinze mille → 75 000 · quatre-vingt-dix-sept → 97 · douze euros cinquante → 12,50 euros · huit heures trente → 8h30
// un/une 는 ‘하나의’일 때가 많아 단위(euro·heure…)나 번호 뒤에서만 1로 본다. neuf 는 ‘새’라는 뜻도 있다
const FR_1 = { zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9 };
const FR_T = { dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16 };
const FR_10 = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, huitante: 80, octante: 80, nonante: 90 };
const FR_ORD = { premier: 1, première: 1, deuxième: 2, second: 2, seconde: 2, troisième: 3, quatrième: 4, cinquième: 5, sixième: 6, septième: 7, huitième: 8, neuvième: 9, dixième: 10, onzième: 11, douzième: 12 };
const FR_MONTH = { janvier: 1, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12 };
const FR_UNIT = /^(?:heures?|euros?|centimes?|francs?|dollars?|minutes?|secondes?|jours?|nuits?|semaines?|mois|ans?|années?|mètres?|kilomètres?|centimètres?|kilos?|grammes?|litres?|personnes?|degrés?|pour|pourcent|fois|juments?|chevaux|poulains?|pouliches?|victoires?|courses?|chambres?|lits?|valises?|billets?|places?|arrêts?|stations?|bouteilles?|étages?)$/;
const FR_NO = /^(?:numéro|voie|quai|ligne|chambre|porte|terminal|voiture|place|siège|bus|guichet|caisse|salle|sortie|box|lot|hip|table|stalle|page|vol|train|arrêt|étage|départ|stand)$/;
const fmtFr = v => (Number.isInteger(v) ? String(v).replace(/\B(?=(\d{3})+$)/g, v >= 1000 ? '\u202f' : '') : String(v).replace('.', ','));
const isFr = x => x in FR_1 || x in FR_T || x in FR_10 || /^(?:cents?|mille|millions?|milliards?)$/.test(x);
const ONE_BY_ONE = 'zéro|un|deux|trois|quatre|cinq|six|sept|huit|neuf';
function digitsFo(text) {
  // 붙임표로 이은 수는 낱말로 푼다(quatre-vingt-dix-sept). g 앞 낱말에 붙어 있었는지
  const w = [];
  for (const t of calledOut(squash(text), ONE_BY_ONE).split(' ')) {
    const m = /^((?:[^\p{L}\p{N}]|[dl]['’](?=(?:un|onze)\b))*)(.*?)([^\p{L}\p{N}%€]*)$/iu.exec(t), parts = m[2].split('-');
    if (parts.length > 1 && parts.every(x => isFr(x.toLowerCase()) || /^et$/i.test(x))) parts.forEach((x, i) => w.push({ a: i ? '' : m[1], x, c: x.toLowerCase(), p: i < parts.length - 1 ? '' : m[3], g: i > 0 }));
    else w.push({ a: m[1], x: m[2], c: m[2].toLowerCase().replace(/’/g, "'"), p: m[3], g: false });
  }
  const c = i => (w[i] ? w[i].c : ''), open = i => !!w[i] && !w[i].p, out = [];
  // 천 아래 → { v, j }
  const three = i => {
    let v = 0, k = i, last = '';
    for (; k < w.length; k++) {
      const x = c(k), r = v % 100;
      if (k > i && !open(k - 1)) break;
      if (x === 'et' && last === '10' && open(k) && (/^une?$/.test(c(k + 1)) && r < 80 || c(k + 1) === 'onze' && r === 60)) { v += c(k + 1) === 'onze' ? 11 : 1; k++; last = 'u'; continue; }
      if (/^vingts?$/.test(x) && last === 'u' && r === 4) { v += 76; last = '10'; continue; }
      if (x in FR_1 && FR_1[x] > 0 && (last === '' || last === 'h' || last === '10' || last === 'dix' && FR_1[x] > 6)) { v += FR_1[x]; last = last === 'dix' ? 't' : 'u'; continue; }
      if (x in FR_T && (last === '' || last === 'h' || last === '10' && (r === 60 || r === 80))) { v += FR_T[x]; last = x === 'dix' ? 'dix' : 't'; continue; }
      if (x in FR_10 && (last === '' || last === 'h')) { v += FR_10[x]; last = '10'; continue; }
      if (/^cents?$/.test(x) && (last === '' || last === 'u' && v < 10 && v > 1 || last === 't' && v < 20 || last === 'dix' && v === 10)) { v = (v || 1) * 100; last = 'h'; continue; }
      break;
    }
    return last || c(i) === 'zéro' ? { v, j: last ? k : i + 1 } : null;
  };
  const six = i => {
    if (c(i) === 'mille') { const q = open(i) ? three(i + 1) : null; return q && q.v ? { v: 1000 + q.v, j: q.j } : { v: 1000, j: i + 1 }; }
    const a = three(i);
    if (!a || !a.v || !open(a.j - 1) || c(a.j) !== 'mille') return a;
    const q = open(a.j) ? three(a.j + 1) : null;
    return q && q.v ? { v: a.v * 1000 + q.v, j: q.j } : { v: a.v * 1000, j: a.j + 1 };
  };
  const read = i => {
    if (/^\d+$/.test(c(i))) return { v: +c(i), j: i + 1, d: true };
    let r = six(i);
    if (!r) return null;
    if (open(r.j - 1) && c(r.j) === 'virgule' && open(r.j)) { let s = '', k = r.j + 1; for (; w[k];) { const q = three(k); if (!q) break; s += q.v; k = q.j; if (!open(k - 1)) break; } if (s) r = { v: +(r.v + '.' + s), j: k, dec: true }; }
    if (open(r.j - 1) && /^(?:millions?|milliards?)$/.test(c(r.j))) { const b = /^milliard/.test(c(r.j)) ? 1e9 : 1e6; let v = Math.round(r.v * b), j = r.j + 1, b1 = true; if (c(j) === 'et' && /^demi$/.test(c(j + 1)) && open(j - 1)) { v += b / 2; j += 2; } else { const q = open(j - 1) ? six(j) : null; if (q && q.v >= 1000) { v += q.v; j = q.j; b1 = false; } } r = { v, j, big: b1 }; }
    return r;
  };
  const put = (i, j, t) => { out.push(w[i].a + t + w[j - 1].p); return j; };
  for (let i = 0; i < w.length;) {
    const x = c(i), p = c(i - 1), n = c(i + 1), keep = () => { if (w[i].g && out.length) out[out.length - 1] += '-' + w[i].x + w[i].p; else out.push(w[i].a + w[i].x + w[i].p); i++; };
    if (x in FR_ORD && open(i) && (/^(?:étage|classe|course|rue|porte|arrêt|station|rang|sous-sol)$/.test(n) || x === 'premier' && n in FR_MONTH)) { out.push(w[i].a + (FR_ORD[x] === 1 ? (x === 'première' ? '1re' : '1er') : FR_ORD[x] + 'e')); i++; continue; }
    // midi trente → 12h30
    if (/^(?:midi|minuit)$/.test(x) && open(i)) { const q = three(i + 1), far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 5 && q.v < 60 && c(i + 1) !== 'un' && !FR_UNIT.test(far)) { i = put(i, q.j, `${x === 'midi' ? '12' : '0'}h${p2(q.v)}`); continue; } }
    // 하나씩 부른 번호 · 둘씩 묶어 부르는 전화번호: zéro six, douze, trente-quatre
    { let k = i, s = ''; while (w[k] && c(k) in FR_1 && c(k) !== 'une' && !(c(k) === 'quatre' && /^vingts?$/.test(c(k + 1))) && !/^(?:cents?|mille)$/.test(c(k + 1))) { s += FR_1[c(k)]; k++; if (!open(k - 1)) break; } if (x !== 'un' && (s.length >= 3 || s.length === 2 && x === 'zéro') && !(open(k - 1) && FR_UNIT.test(c(k)))) { i = put(i, k, s); continue; } }
    if (x === 'mille' && /^(?:mercis?|excuses|pardons|fois)$/.test(n)) { keep(); continue; }      // mille mercis 는 수가 아니다
    const r = read(i);
    if (!r) { keep(); continue; }
    const { v, j } = r, next = open(j - 1) ? c(j) : '', unit = FR_UNIT.test(next);
    // huit heures trente → 8h30
    if (/^heures?$/.test(next) && v <= 24 && Number.isInteger(v) && open(j)) { const q = c(j + 1) === 'et' ? null : three(j + 1), far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 1 && q.v < 60 && !/^une?$/.test(c(j + 1)) && !FR_UNIT.test(far)) { i = put(i, q.j, `${v}h${p2(q.v)}`); continue; } }
    // douze euros cinquante → 12,50 euros
    if (/^euros?$/.test(next) && open(j) && Number.isInteger(v)) { const k = c(j + 1) === 'et' ? j + 2 : j + 1, q = three(k), far = q && open(q.j - 1) ? c(q.j) : ''; if (q && q.v >= 1 && q.v < 100 && !/^une?$/.test(c(k)) && (/^centimes?$/.test(far) || k === j + 1 && !FR_UNIT.test(far))) { i = put(i, /^centimes?$/.test(far) ? q.j + 1 : q.j, `${fmtFr(v)},${p2(q.v)} euros`); continue; } }
    if (r.d) { keep(); continue; }
    if (/^une?$/.test(x) && j === i + 1 && !(/^(?:euro|heure|kilo|kilomètre|franc|pour)$/.test(next) || x === 'un' && FR_NO.test(p) && (!next || /^(?:et|à|de|du|pour|est|part|au|en|direction)$/.test(next)))) { keep(); continue; }
    if (x === 'deux' && j === i + 1 && !unit && (/^(?:les|tous|toutes|des|nos|vos|mes|ses|leurs)$/.test(p) || p === 'à' && !next)) { keep(); continue; }
    if (r.v > 1 && r.v < 10 && j === i + 1 && !unit && /^(?:vous|nous|eux|elles|ces)$/.test(p)) { keep(); continue; }      // vous deux 는 사람을 가리키는 말
    if (x === 'neuf' && j === i + 1 && !unit && /^(?:tout|de|est|presque)$/.test(p) && !next) { keep(); continue; }
    if (next === 'pour' && c(j + 1) === 'cent' && open(j)) { i = put(i, j + 2, `${fmtFr(v)}\u202f%`); continue; }
    if (next === 'pourcent') { i = put(i, j + 1, `${fmtFr(v)}\u202f%`); continue; }
    const year = v >= 1900 && v <= 2099 && !unit && !r.dec;
    i = put(i, j, r.big && v % 1e5 === 0 ? `${fmtFr(v / (v >= 1e9 ? 1e9 : 1e6))} ${v >= 1e9 ? 'milliard' : 'million'}${v >= 2e9 || v < 1e9 && v >= 2e6 ? 's' : ''}` : year ? String(v) : fmtFr(v));
  }
  return out.join(' ');
}
const FR_PART = { matin: '아침', 'après-midi': '오후', soir: '저녁' }, FR_P = '(?:' + NS + '(?:du|de l[\'’])' + NS + '?(matin|soir|après-midi))?';
const FR_MON = Object.keys(FR_MONTH).join('|'), DAY_FR = p => (p ? FR_PART[p.toLowerCase()] : '');
const cntKo = (n, u, half) => { const v = numVal(n), t = `${numKoOf(v)}${u}`; return { ko: half ? `${t} 반` : t, v: [Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
const timeFr = (h, d, p) => { const t = ((h * 60 + d) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return clockKo(h <= 12 && !hh && h ? 12 : hh, t % 60, DAY_FR(p)); };
const HALF_FR = `(${NS}et${NS}demie?)?`;
const NUM_CHIPS = [
  [`(?:(\\d+)|une)${NS}minutes?(?:${NS}et|,)?${NS}(\\d{1,2}(?:,\\d+)?)${NS}secondes?`, minSecKo],
  [`${N_FO}${NS}(millions?|milliards?|mille)${NS}(?:d[e'’]${NS}?)?(?:euros?|€)`, (n, b) => { const v = Math.round(numVal(n) * (/^millia/i.test(b) ? 1e9 : /^million/i.test(b) ? 1e6 : 1e3)); return [moneyKo(v, '유로'), v]; }],
  [`€${NS}?${N_FO}|${N_FO}${NS}?(?:€|euros?)`, (a, b) => { const v = numVal(a || b); return [moneyKo(v, '유로'), v]; }],
  [`${N_FO}${NS}(centimes?|francs?|dollars?)`, (n, u) => { const v = numVal(n); return [moneyKo(v, /^c/i.test(u) ? '센트' : /^f/i.test(u) ? '프랑' : '달러'), v]; }],
  [`${N_FO}${NS}?(?:%|pour cent|pourcent)`, n => [`${numKoOf(numVal(n))}%`, numVal(n)]],
  [`(\\d{1,2})${NS}?(?:heures?|h)${NS}(?:(et${NS}demie|et${NS}quart)|moins${NS}(le${NS}quart|\\d{1,2}))${FR_P}`, (h, a, b, p) => (+h > 24 ? null : timeFr(+h, a ? (/demie/i.test(a) ? 30 : 15) : /quart/i.test(b) ? -15 : -b, p))],
  [`(midi|minuit)${NS}(?:(et${NS}demie?|et${NS}quart)|moins${NS}(le${NS}quart|\\d{1,2}))`, (k, a, b) => timeFr(/midi/i.test(k) ? 12 : 0, a ? (/demi/i.test(a) ? 30 : 15) : /quart/i.test(b) ? -15 : -b, '')],
  [`(\\d{1,2})${NS}?(?:h|heures?|:)${NS}?(\\d{2})(?!\\d)${FR_P}`, (h, m, p) => clockKo(h, m, DAY_FR(p))],
  [`à${NS}partir${NS}de${NS}(\\d{1,2})${NS}heures?${FR_P}`, (h, p) => clockKo(h, 0, DAY_FR(p))],
  [`(dans|pendant|depuis|environ|de|en|pour|après|toutes${NS}les|il${NS}y${NS}a|encore|d['’]ici|moins${NS}de|plus${NS}de|au${NS}moins|au${NS}bout${NS}de)${NS}(\\d{1,2})${NS}heures?(?!${NS}(?:à|jusqu|et|du|de l))`, (p, n) => (/^pour$/i.test(p) && n >= 7 || /^après$/i.test(p) && n >= 4 ? clockKo(n) : cntKo(n, '시간'))], [`(\\d{1,2})${NS}heures?${NS}(?:de${NS}(?:route|vol|train|voiture|marche|trajet|repos|travail|retard|queue)|d['’]attente)`, n => cntKo(n, '시간')],
  [`(\\d{1,2})${NS}?(?:heures?|h)${FR_P}`, (h, p) => clockKo(h, 0, DAY_FR(p))],
  ['midi', () => ({ ko: '낮 12시', v: [[12, 0]] })], ['minuit', () => ({ ko: '밤 12시', v: [[12, 0, 24]] })],
  [`(1er|\\d{1,2})${NS}(${FR_MON})(?:${NS}(\\d{4}))?`, (d, m, y) => { const k = FR_MONTH[m.toLowerCase()]; d = parseInt(d, 10); return d > 31 ? null : { ko: `${y ? y + '년 ' : ''}${k}월 ${d}일`, v: [k, d, ...(y ? [+y] : [])] }; }],
  [`(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, (d, m, y) => (+m > 12 || +d > 31 ? null : { ko: `${y ? (y.length === 2 ? '20' + y : y) + '년 ' : ''}${+m}월 ${+d}일`, v: [+m, +d] })],
  [`(\\d{1,2})(?:er|e|ème)${NS}étage`, n => floorKo(n)], ['rez-de-chaussée', () => ({ ko: '지상층(우리나라식 1층)', v: [[0, 1]] })],
  [`(\\d{1,2})(?:re|er|e|ème)${NS}(classe|course|arrêt|rang)`, (n, u) => [`${n}${{ classe: '등석', course: '번째 경주', arrêt: '번째 정류장', rang: '번째 줄' }[u.toLowerCase()]}`, +n]],
  [`(chambre|voie|quai|ligne|porte|terminal|voiture|place|siège|bus|guichet|caisse|salle|sortie|box|stalle|lot|hip|table|numéro)${NS}(?:numéro${NS})?(\\d{1,5})(?!${NS}(?:nuits?|personnes?|jours?|heures?|lits?|euros?|minutes?))`, (k, n) => { k = k.toLowerCase(); return [k === 'chambre' ? `객실 ${n}호` : /^voie|^quai/.test(k) ? `${n}번 승강장` : k === 'voiture' ? `${n}호차` : /^place|^siège/.test(k) ? `좌석 ${n}번` : k === 'ligne' ? `${n}호선` : k === 'bus' ? `${n}번 버스` : k === 'porte' ? `${n}번 문(탑승구)` : k === 'terminal' ? `${n}터미널` : /^guich|^caisse/.test(k) ? `${n}번 창구` : k === 'sortie' ? `${n}번 출구` : k === 'salle' ? `${n}번 홀` : /^box|^stalle/.test(k) ? `${n}번 칸` : /^lot|^hip/.test(k) ? `경매 ${n}번` : `${n}번`, +n]; }],
  [`trois${NS}quarts?${NS}d['’]heure`, () => ({ ko: '45분', v: [45] })], [`(?:un${NS})?quart${NS}d['’]heure`, () => ({ ko: '15분', v: [15] })], [`(?:une${NS})?heure${NS}et${NS}demie`, () => ({ ko: '1시간 반', v: [[1, 1.5, 30]] })], [`demi[- ]heure`, () => ({ ko: '30분', v: [[30, 0.5]] })],
  [`${N_FO}${NS}(?:minutes?|min\\.?)`, n => cntKo(n, '분')], [`${N_FO}${NS}secondes?`, n => cntKo(n, '초')],
  [`(\\d+)${NS}jours?`, n => daysKo(n)], [`(\\d+)${NS}nuits?`, n => [`${n}박`, +n]], [`${N_FO}${NS}semaines?${HALF_FR}`, (n, h) => cntKo(n, '주', h)], [`${N_FO}${NS}mois${HALF_FR}`, (n, h) => cntKo(n, '개월', h)],
  [`(?:a|âgée?${NS}de|de)${NS}(\\d+)${NS}ans`, n => [`${n}살(${n}세)`, +n]], [`${N_FO}${NS}(?:ans?|années?)${HALF_FR}`, (n, h) => cntKo(n, '년', h)],
  [`${N_FO}${NS}?(?:kilomètres?|km)`, n => cntKo(n, 'km')], [`${N_FO}${NS}?(?:centimètres?|cm)`, n => cntKo(n, 'cm')], [`${N_FO}${NS}?(?:mètres?|m)`, n => cntKo(n, 'm')], [`${N_FO}${NS}?(?:kilogrammes?|kilos?|kg)`, n => cntKo(n, 'kg')], [`${N_FO}${NS}?(?:grammes?|g)`, n => cntKo(n, 'g')], [`${N_FO}${NS}?(?:litres?|l)`, n => cntKo(n, '리터')], [`${N_FO}${NS}?(?:degrés?|°C?)`, n => cntKo(n, '도')],
  [`(\\d+)${NS}(?:personnes|adultes|enfants)`, n => [`${n}명`, +n]], [`(\\d+)${NS}(?:chevaux|juments?|poulains?|pouliches?|étalons?|yearlings?)`, n => [`${n}마리`, +n]], [`(\\d+)${NS}fois`, n => [`${n}번`, +n]], [`(\\d+)${NS}(?:valises|billets|sacs|bagages)`, n => [`${n}개`, +n]],
  [`${N_FO}${NS}(millions?|milliards?)`, (n, b) => { const v = Math.round(numVal(n) * (/^millia/i.test(b) ? 1e9 : 1e6)); return [numKoOf(v), v]; }],
  [`(?:en${NS}|depuis${NS})?(19\\d{2}|20\\d{2})`, y => [`${y}년`, +y]],
  [`(\\d{2}(?:[ ,.-]+\\d{2}){3,4})`, w => ({ ko: w, v: [] })],
  ['(\\d{1,3}(?:[\\u202f\\u00a0 ]\\d{3})+)', n => [numKoOf(numVal(n)), numVal(n)]],
];
