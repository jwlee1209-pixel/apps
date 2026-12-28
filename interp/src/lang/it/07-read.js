// ───────────────────────── 이탈리아어 글 → 소리 조각 ─────────────────────────
// 적힌 대로 읽는다. ㄴ·ㅁ 이 겹치면 받침으로(anno 안노), 나머지 겹자음은 하나로 적는다
const READ_OPT = { hard: true, wOpen: true, pre: /^(dell|all|nell|sull|dall|coll|quell|bell|nessun|qualcun|un|dov|com|quest|cos|mezz|senz|tutt|sant|anch|quand|l|d|s|m|t|n|v|c|ch|gl|po)'/ };
const readJoin = s => s.replace(/[’`´]/g, "'");
function soundOf(w) {
  if (w === 'c') return 'H';
  if (w === 'gl') return 'l';
  const s = w.replace(/'/g, '').replace(/á|â|ä/g, 'à').replace(/ê|ë/g, 'è').replace(/î|ï/g, 'ì').replace(/ô|ö/g, 'ò').replace(/û|ü/g, 'ù').replace(/ck/g, 'k').replace(/sh/g, 'ʃ'), out = [], v = 'aeiouàèéìíòóùú', V = x => !!x && v.includes(x);
  for (let i = 0; i < s.length;) {
    const r = s.slice(i), c = r[0], n = r[1] || '', E = (k, u) => { out.push(u); i += k; };
    let m;
    if (c === 'ʃ') { E(1, 'S'); continue; }
    if (/^[cg]i[ae]$/.test(r) && /(?:log|erg|arg|bug|alg|teg|urg|^mag|^reg|farmac)$/.test(s.slice(0, i + 1))) { E(1, c === 'c' ? 'H' : 'z'); out.push('i'); i++; continue; }      // farmacia 파르마치아, allergia 알레르지아
    if ((m = /^gli(?=[aeouàèéòóù])/.exec(r))) { E(3, 'l' + 'j'); continue; }
    if (/^gli/.test(r) && !/^(?:glic|glif)/.test(r)) { E(2, 'l'); continue; }
    if (/^gn/.test(r)) { E(2, 'J'); if (s[i] === 'i' && V(s[i + 1])) i++; continue; }
    if ((m = /^sci(?=[aeouàòóù])/.exec(r))) { E(3, 'S'); continue; }
    if (/^sc[eiéèìí]/.test(r)) { E(2, 'S'); continue; }
    if ((m = /^(cc|c)h/.exec(r))) { E(m[0].length, 'k'); continue; }
    if ((m = /^(gg|g)h/.exec(r))) { E(m[0].length, 'g'); continue; }
    if ((m = /^(?:cc|c)i(?=[aouàòóùe])/.exec(r))) { E(m[0].length, 'H'); continue; }
    if ((m = /^(?:cc|c)(?=[eiéèìí])/.exec(r))) { E(m[0].length, 'H'); continue; }
    if ((m = /^(?:gg|g)i(?=[aouàòóùe])/.exec(r))) { E(m[0].length, 'z'); continue; }
    if ((m = /^(?:gg|g)(?=[eiéèìí])/.exec(r))) { E(m[0].length, 'z'); continue; }
    if (/^(?:cq|q)u/.test(r)) { E(r[0] === 'c' ? 3 : 2, 'kw'); continue; }
    if (/^zz?/.test(r)) { E(n === 'z' ? 2 : 1, 'T'); continue; }
    if (V(c)) {
      if (c === 'i' && V(n) && !/[iì]/.test(n) && (!i || V(s[i - 1]))) { E(1, i + 2 === s.length ? 'i' : 'j'); continue; }              // aiuto 아유또, ieri 예리
      if (/[iu]/.test(c) && V(n) && out.length && !/[iuìù]/.test(n) && !V(s[i - 1])) { E(1, c === 'i' ? 'j' : 'w'); continue; }
      E(1, { à: 'a', è: 'e', é: 'e', ì: 'i', í: 'i', ò: 'o', ó: 'o', ù: 'u', ú: 'u' }[c] || c); continue;
    }
    if (c === 'h') { i++; continue; }
    if (c === 'j') { E(1, V(n) ? 'z' : 'i'); continue; }
    if (c === 'y') { E(1, 'i'); continue; }
    if (c === 'x') { E(1, 'ks'); continue; }
    if (c === 'w') { E(1, 'w'); continue; }
    if (c === 'k') { E(1, 'k'); continue; }
    if (c === 'c') { E(n === 'c' ? 2 : 1, 'k'); continue; }
    if (/^n[cgq](?![eiéè])/.test(r) || /^n[cg]h/.test(r)) { E(1, 'N'); continue; }
    if ((c === 'n' || c === 'm') && n === c) { E(2, c + c); continue; }
    if ('bdfgklmnprstv'.includes(c)) { E(n === c ? 2 : 1, c); continue; }
    i++;
  }
  return out.join('');
}
const IT_W = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'], IT_TENS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
function numWord(v) {
  if (v < 20) return IT_W[v];
  if (v < 100) { const t = IT_TENS[Math.floor(v / 10)], u = v % 10; return !u ? t : (u === 1 || u === 8 ? t.slice(0, -1) : t) + (u === 3 ? 'tré' : IT_W[u]); }
  if (v < 1000) return (v < 200 ? '' : IT_W[Math.floor(v / 100)]) + 'cento' + (v % 100 ? numWord(v % 100) : '');
  if (v < 1e6) return (v < 2000 ? 'mille' : numWord(Math.floor(v / 1000)).replace(/uno$/, 'un') + 'mila') + (v % 1000 ? numWord(v % 1000) : '');
  return String(v);
}
const IT_ORDW = { 1: ['primo', 'prima'], 2: ['secondo', 'seconda'], 3: ['terzo', 'terza'], 4: ['quarto', 'quarta'], 5: ['quinto', 'quinta'], 6: ['sesto', 'sesta'] };
const sayNums = s => s.replace(/\b(\d{1,2}):(\d{2})\b/g, (m, h, x) => `${+h === 1 ? 'una' : numWord(+h)}${+x === 30 ? ' e mezza' : +x === 15 ? ' e un quarto' : +x ? ' e ' + numWord(+x) : ''}`).replace(/(\d+),(\d{2}) ?(?:euro|€)/g, (m, a, b) => `${numWord(+a)} euro${+b ? ' e ' + numWord(+b) : ''}`).replace(/€ ?(\d[\d.]*)|(\d[\d.]*) ?€/g, (m, a, b) => (a || b) + ' euro').replace(/\b1 (?=euro|chilo)/g, 'un ')
  .replace(/(\d{1,2})([ª°º])/g, (m, d, x) => (IT_ORDW[d] || [d, d])[x === 'ª' ? 1 : 0]).replace(/(\d) ?%/g, '$1 per cento').replace(/\d{1,3}(?:\.\d{3})+|\d+/g, x => { const v = +x.replace(/\./g, ''); return x[0] === '0' && x.length > 1 ? [...x].map(d => IT_W[d]).join(' ') : v < 1e6 ? numWord(v) : x; }).replace(/(\p{L}+),(\p{L}+)(?=\s|$)/gu, '$1 virgola $2');
