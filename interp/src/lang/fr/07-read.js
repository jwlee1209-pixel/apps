// ───────────────────────── 불어 글 → 소리 조각 ─────────────────────────
// 소리 나지 않는 글자가 많아 규칙은 어림이다. 자주 쓰는 낱말은 07-read-x.js 의 표가 먼저다
const READ_OPT = { hard: true, wOpen: true, pre: /^(j|l|d|qu|c|n|s|m|t|z|lorsqu|jusqu|puisqu|quelqu)'/ };
// 이어 읽기: les enfants → les z'enfants, un instant → un n'instant. h 로 시작해도 이어 읽지 않는 말(haras·huit·haut…)은 뺀다
const FR_HARD_H = /^(?:haras|huit|huitième|haut|haute|hauts|hauteur|hors|hockey|handicap|handicapé|héros|halle|halles|haie|haies|hanche|harnais|haricot|haricots|hasard|hausse|hongre|hongres|homard|honte|hall|hamburger|hollande|hongrie|onze|onzième|oui|yaourt|yearling|yearlings)$/i;
const vowelHead = w => /^[aeiouyàâéèêëîïôöùûüœh]/i.test(w) && !FR_HARD_H.test(w.replace(/['’].*$/, ''));
const readJoin = s => s.replace(/’/g, "'").replace(/(?<![\p{L}-])(si|di)x(?=\s*(?:[.,;:!?)]|$))/giu, '$1sse').replace(/(?<![\p{L}'-])(les|des|mes|tes|ses|ces|nos|vos|leurs|aux|nous|vous|ils|elles|deux|trois|six|dix|très|chez|dans|sans|sous|plusieurs|quelques|grands|petits|bons|quatre-vingts)(?= )(?= ([\p{L}]+))|(?<![\p{L}'-])(un|mon|ton|son|en|on|bien|aucun)(?= )(?= ([\p{L}]+))|(?<![\p{L}-])(c'est|est|quand|tout|grand|petit|sont|cent|vingt)(?= )(?= (un|une|à|au|en|il|elle|on|aux|homme|heures|euros)(?![\p{L}]))/giu,
  (m, z, wz, n, wn, t) => (z ? (vowelHead(wz) ? z + '‿z' : z) : n ? (vowelHead(wn) ? n + '‿n' : n) : t + '‿t')).replace(/‿([znt]) /g, " $1'");
function soundOf(w) {
  const v = 'aeiouyàâéèêëîïôöùûüœæ', out = [];
  let s = w.replace(/'/g, '');
  if (s.length === 1) return { j: 'Z@', l: 'l@', d: 'd@', c: 's@', n: 'n@', s: 's@', m: 'm@', t: 't@', z: 'z', y: 'i', à: 'a', a: 'a', ô: 'o' }[s] || s;
  if (/^(?:les|des|mes|tes|ses|ces)$/.test(s)) return { l: 'le', d: 'de', m: 'me', t: 'te', s: 'se', c: 'se' }[s[0]];
  if (/^(?:le|de|me|te|se|ce|ne|que|je)$/.test(s)) return { l: 'l@', d: 'd@', m: 'm@', t: 't@', s: 's@', c: 's@', n: 'n@', q: 'k@', j: 'Z@' }[s[0]];
  // 말끝의 소리 나지 않는 글자
  const mono = (s.match(/[aeiouyàâéèêëîïôöùûüœ]+/g) || []).length < 2;
  if (/aient$/.test(s)) s = s.replace(/aient$/, 'ai');
  if (/(?:er|ez)$/.test(s) && !mono) s = s.replace(/(?:er|ez)$/, 'é');
  else if (/ers$/.test(s) && !mono) s = s.replace(/ers$/, 'é');
  else if (/(?:[^aeiouéèêëàâîïôûù])ent$/.test(s) && /(?:ss|rt|iv|uv|ul|nn|oiv|ût|ll|rr|tt)ent$/.test(s)) s = s.replace(/ent$/, 'e');
  s = s.replace(/([aeiouyéèêàâîôûùn rlmf])(?:ts|ds|ps|s|t|d|p|x|z|g)$/, '$1').replace(/(?<=[aeiouyéèêàâîôûùnr])(?:ds|ts|d|t|ps|p|g|gs)$/, '');
  if (/et$/.test(w) && !/[aeiou]et$/.test(w)) s = w.replace(/et$/, 'ê');
  const cut = s.replace(/(?<=[^aeiouyéèêàâ]|[aeiouyéèêàâ][iu]?)es?$/, m => ''), endE = /e$|es$/.test(s) && cut.length ? true : false;
  if (endE && cut.length > 0) s = cut + '\u0001';                                // 소리 없는 e 가 있던 자리(앞 자음은 소리 난다)
  for (let i = 0; i < s.length;) {
    const r = s.slice(i), c = r[0], p = s[i - 1] || '', E = (k, u) => { out.push(u); i += k; }, V = x => !!x && v.includes(x), nas = k => { const x = r[k]; return !x || !(V(x) || x === 'n' || x === 'm' || x === 'h' || x === '\u0001'); };
    let m;
    if (c === '\u0001') { i++; continue; }
    if (/^stion/.test(r)) { E(5, 'stjW'); continue; }
    if (/^tion/.test(r) && i) { if (nas(4)) E(4, 'sjW'); else E(3, 'sjo'); continue; }
    if (/^ti(?=el|eux|enc|ent|al|a[bt])/.test(r) && i && p !== 's' && !/(?:^|con|main|sou|ob|re|dé|appar|entre|abs|chré)tie/.test(w)) { E(2, 'sj'); continue; }
    if (/^œu|^eu|^œ/.test(r)) { E(/^œu|^eu/.test(r) ? 2 : 1, 'O'); if (/^il(?:l|$|\u0001)/.test(s.slice(i))) { i += /^ill/.test(s.slice(i)) ? 3 : 2; out.push('j'); } continue; }
    if (/^eau/.test(r)) { E(3, 'o'); continue; }
    if (/^au/.test(r)) { E(2, 'o'); continue; }
    if (/^o[uùû]/.test(r)) { if (V(r[2]) && r[2] !== '\u0001') { E(2, 'w'); continue; } E(2, 'u'); if (/^il(?:l|$)/.test(s.slice(i))) { i += /^ill/.test(s.slice(i)) ? 3 : 2; out.push('j'); } continue; }
    if (/^oin/.test(r) && nas(3)) { E(3, 'wE'); continue; }
    if (/^oy/.test(r) && V(r[2])) { E(2, 'waj'); continue; }
    if (/^o[iîy]/.test(r)) { E(2, 'wa'); continue; }
    if (/^ay/.test(r) && V(r[2])) { E(2, 'ej'); continue; }
    if (/^(?:ail|eil)(?:l|$|\u0001)/.test(r)) { E(/^.ill/.test(r) ? 4 : 3, (c === 'a' ? 'a' : 'e') + 'j'); continue; }
    if (/^(?:ain|ein|aim)/.test(r) && nas(3)) { E(3, 'E'); continue; }
    if (/^a[iîy]|^e[iy]/.test(r)) { E(2, 'e'); continue; }
    if (/^i[eé]n/.test(r) && nas(3)) { E(3, 'jE'); continue; }
    if (/^(?:an|am|en|em)/.test(r) && nas(2)) { E(2, 'A'); continue; }
    if (/^(?:in|im|yn|ym|în)/.test(r) && nas(2)) { E(2, 'E'); continue; }
    if (/^(?:on|om)/.test(r) && nas(2)) { E(2, 'W'); continue; }
    if (/^(?:un|um)/.test(r) && nas(2)) { E(2, 'E'); continue; }
    if (/^ill/.test(r) && i) { if (/(?:v|^m|tranqu)$/.test(s.slice(0, i))) E(3, 'il'); else E(3, 'ij'); continue; }
    if (/^u[iî]/.test(r)) { E(2, 'Yi'); continue; }
    if (c === 'i' && V(r[1]) && r[1] !== '\u0001') { E(1, 'j'); continue; }
    if (c === 'y' && V(r[1]) && r[1] !== '\u0001') { E(1, 'j'); continue; }
    if (V(c)) {
      if (c === 'e') { const a = r[1] || '', b = r[2] || ''; if (!a) { E(1, i ? '' : '@'); continue; } E(1, !V(a) && (!b || b === '\u0001' || !V(b) && !/^[bcdfgptv][rl]/.test(a + b) && !/^(?:ch|ph|th|gn|qu)/.test(a + b)) ? 'e' : V(a) ? '' : '@'); continue; }
      E(1, { a: 'a', à: 'a', â: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', i: 'i', î: 'i', ï: 'i', y: 'i', o: 'o', ô: 'o', ö: 'o', u: 'y', ù: 'y', û: 'y', ü: 'y', æ: 'e' }[c] || ''); continue;
    }
    if ((m = /^(?:sch|ch|sh)/.exec(r))) { E(m[0].length, /^ch[rl]/.test(r) ? 'k' : 'S'); continue; }
    if (/^ph/.test(r)) { E(2, 'f'); continue; }
    if (/^th/.test(r)) { E(2, 't'); continue; }
    if (/^gn/.test(r)) { E(2, 'J'); continue; }
    if (/^qu/.test(r)) { E(2, 'k'); continue; }
    if (/^gu[eiéèêî\u0001]/.test(r)) { E(2, 'g'); continue; }
    if (/^ge[aoâ]/.test(r)) { E(2, 'Z'); continue; }
    if (/^g[eiyéèêî\u0001]/.test(r)) { E(1, 'Z'); continue; }
    if (/^sc[eiyéè]/.test(r)) { E(2, 's'); continue; }
    if (/^cc[eiéè]/.test(r)) { E(2, 'ks'); continue; }
    if (/^c[eiyéèê\u0001]/.test(r)) { E(1, 's'); continue; }
    if (c === 'ç') { E(1, 's'); continue; }
    if (c === 'c' || c === 'q') { E(r[1] === c ? 2 : 1, 'k'); continue; }
    if (/^xc[eiyéè]/.test(r)) { E(2, 'ks'); continue; }
    if (c === 'x') { E(1, /^ex$/.test(s.slice(0, i + 1)) && V(r[1]) ? 'gz' : 'ks'); continue; }
    if (c === 's') { E(r[1] === 's' ? 2 : 1, r[1] !== 's' && V(p) && (V(r[1]) || r[1] === '\u0001') ? 'z' : 's'); continue; }
    if (c === 'h') { i++; continue; }
    if (c === 'j') { E(1, 'Z'); continue; }
    if (c === 'w') { E(1, 'w'); continue; }
    if ('bdfgklmnprtvz'.includes(c)) { E(r[1] === c ? 2 : 1, c); continue; }
    i++;
  }
  return out.join('');
}
const FR_W = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'], FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
function numWord(v) {
  if (v < 20) return FR_W[v];
  if (v < 100) { const t = Math.floor(v / 10), r = v % 10 + (t === 7 || t === 9 ? 10 : 0); return v === 80 ? 'quatre-vingts' : FR_TENS[t] + (!r ? '' : (r === 1 || r === 11) && t < 8 ? ' et ' + FR_W[r] : '-' + FR_W[r]); }
  if (v < 1000) { const h = Math.floor(v / 100), r = v % 100; return (h > 1 ? FR_W[h] + ' ' : '') + 'cent' + (r ? ' ' + numWord(r) : h > 1 ? 's' : ''); }
  if (v < 1e6) return (v < 2000 ? 'mille' : numWord(Math.floor(v / 1000)).replace(/(vingt|cent)s$/, '$1') + ' mille') + (v % 1000 ? ' ' + numWord(v % 1000) : '');
  return String(v);
}
const FR_ORDW = { 1: 'premier', 2: 'deuxième', 3: 'troisième', 4: 'quatrième', 5: 'cinquième', 6: 'sixième', 7: 'septième', 8: 'huitième', 9: 'neuvième', 10: 'dixième' };
const sayNums = s => s.replace(/(\d{1,2}) ?h ?(\d{2})\b/g, (m, h, x) => `${numWord(+h).replace(/un$/, 'une')} heures${+x ? ' ' + numWord(+x) : ''}`).replace(/(\d{1,2}) h\b/g, (m, h) => `${numWord(+h).replace(/un$/, 'une')} heures`).replace(/(\d[\d ]*),(\d{2}) ?(?:euros|€)/g, (m, a, b) => `${numWord(+a.replace(/ /g, ''))} euros${+b ? ' ' + numWord(+b) : ''}`).replace(/€ ?(\d[\d ]*\d|\d)|(\d[\d ]*\d|\d) ?€/g, (m, a, b) => (a || b) + ' euros')
  .replace(/\b(\d{1,2})(?:er|re|e|ème)(?![\p{L}])/gu, (m, d) => (/re$/.test(m) && +d === 1 ? 'première' : FR_ORDW[d] || d)).replace(/(\d) ?%/g, '$1 pour cent').replace(/\b1 (?=heures?\b)/g, 'une ').replace(/\d{1,3}(?: \d{3})+(?!\d)|\d+/g, x => { const v = +x.replace(/ /g, ''); return x[0] === '0' && x.length > 1 ? 'zéro ' + [...x.slice(1)].map(d => FR_W[d]).join(' ') : v < 1e6 ? numWord(v) : x; }).replace(/(\p{L}+),(\p{L}+)(?=\s|$)/gu, '$1 virgule $2');
