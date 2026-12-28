// ───────────────────────── 스페인어 글 → 소리 조각 ─────────────────────────
// 스페인어는 적힌 대로 읽는다. 규칙만으로 거의 다 맞는다
const READ_OPT = { hard: true, wOpen: true };
const readJoin = s => s;
function soundOf(w) {
  const s = w.replace(/'/g, '').replace(/^ps/, 's').replace(/ck/g, 'k').replace(/^sh|sh$/g, 'ʃ'), out = [], v = 'aeiouáéíóúüy';
  for (let i = 0; i < s.length;) {
    const r = s.slice(i), c = r[0], n = r[1] || '', E = (k, u) => { out.push(u); i += k; }, V = x => x && v.includes(x);
    if (c === 'ʃ') { E(1, 'S'); continue; }
    if (r.startsWith('ch')) { E(2, 'H'); continue; }
    if (/^llu[eé]/.test(r)) { E(3, 'ju'); continue; }                                              // llueve 유에베
    if (r.startsWith('ll')) { if (V(r[2]) && r[2] !== 'i') E(2, 'j'); else E(2, r[2] ? '' : 'l'); continue; }
    if (r.startsWith('rr')) { E(2, 'r'); continue; }
    if (r.startsWith('qu')) { E(2, 'k'); continue; }
    if (/^gu[eiéí]/.test(r)) { E(2, 'g'); continue; }
    if (/^gü/.test(r)) { E(2, 'gw'); continue; }
    if (/^g[eiéí]/.test(r)) { E(1, 'h'); continue; }
    if (/^sc[eiéí]/.test(r)) { E(2, 's'); continue; }
    if (/^cc[eiéí]/.test(r)) { E(2, 'ks'); continue; }
    if (/^c[eiéí]/.test(r)) { E(1, 's'); continue; }
    if (/^h[iu][eaé]/.test(r)) { E(2, r[1] === 'i' ? 'j' : 'w'); continue; }
    if (c === 'h') { i++; continue; }
    if (c === 'y') { if (V(n) && n !== 'y') E(1, 'j'); else E(1, 'i'); continue; }
    if (/[iu]/.test(c) && V(n) && !/[iuíúy]/.test(n) && out.length) { E(1, c === 'i' ? 'j' : 'w'); continue; }
    if (/[aeiouáéíóúü]/.test(c)) { E(1, { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' }[c] || c); continue; }
    if (c === 'ñ') { E(1, 'J'); continue; }
    if (/^xc[eiéí]/.test(r)) { E(2, 'ks'); continue; }
    if (c === 'x' && /^m[eé]$/.test(s.slice(0, i))) { E(1, 'h'); continue; }
    if (c === 'x') { E(1, i === 0 ? 's' : 'ks'); continue; }
    if (c === 'j') { E(1, V(n) ? 'h' : ''); continue; }
    if (c === 'v' || c === 'w') { E(1, c === 'w' ? 'w' : 'b'); continue; }
    if (c === 'z') { E(1, 's'); continue; }
    if (c === 'c' || c === 'q') { E(1, 'k'); continue; }
    if (c === 'ç') { E(1, 's'); continue; }
    if ('bdfgklmnprst'.includes(c)) { E(r[1] === c && c !== 'n' ? 2 : 1, c === 'n' && /^n[gkcq](?![eiéíh])/.test(r) ? 'N' : c); if (/^ng$/.test(r)) i++; continue; }
    i++;
  }
  return out.join('');
}
const ES_W = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'], ES_TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'], ES_HUND = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
function numWord(v) {
  if (v < 30) return ES_W[v];
  if (v < 100) return ES_TENS[Math.floor(v / 10)] + (v % 10 ? ' y ' + ES_W[v % 10] : '');
  if (v < 1000) return v === 100 ? 'cien' : ES_HUND[Math.floor(v / 100)] + (v % 100 ? ' ' + numWord(v % 100) : '');
  if (v < 1e6) return (v < 2000 ? 'mil' : numWord(Math.floor(v / 1000)).replace(/uno$/, 'ún') + ' mil') + (v % 1000 ? ' ' + numWord(v % 1000) : '');
  return String(v);
}
const ES_ORDW = { 1: ['primer', 'primera'], 2: ['segundo', 'segunda'], 3: ['tercer', 'tercera'], 4: ['cuarto', 'cuarta'], 5: ['quinto', 'quinta'], 6: ['sexto', 'sexta'], 7: ['séptimo', 'séptima'], 8: ['octavo', 'octava'] };
const oneEs = s => s.replace(/\b(veinti|y )?uno (?=(?:euros?|kilos?|kilómetros?|pesos?|minutos?|días?|mil)\b)/g, (m, a) => (a === 'veinti' ? 'veintiún ' : (a || '') + 'un '));
const sayNums = s => oneEs(s.replace(/\b(las?) (\d{1,2}):(\d{2})/gi, (m, a, h, x) => `${a} ${+h === 1 ? 'una' : numWord(+h)}${+x === 30 ? ' y media' : +x === 15 ? ' y cuarto' : +x ? ' y ' + numWord(+x) : ''}`).replace(/\bla 1\b/g, 'la una').replace(/(\d+),(\d{2}) ?(?:euros|€)/g, (m, a, b) => `${numWord(+a)} euros${+b ? ' con ' + numWord(+b) : ''}`).replace(/€ ?(\d[\d.]*)|(\d[\d.]*) ?€/g, (m, a, b) => (a || b) + ' euros')
  .replace(/(\d{1,2})\.(ª|º|er)/g, (m, d, x) => (ES_ORDW[d] || [d, d])[x === 'ª' ? 1 : 0]).replace(/(\d) ?%/g, '$1 por ciento').replace(/\d{1,3}(?:\.\d{3})+|\d+/g, x => { const v = +x.replace(/\./g, ''); return x[0] === '0' && x.length > 1 ? [...x].map(d => ES_W[d]).join(' ') : v < 1e6 ? numWord(v) : x; }).replace(/(\p{L}+),(\p{L}+)(?=\s|$)/gu, '$1 coma $2'));
