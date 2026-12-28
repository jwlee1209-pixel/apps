// ───────────────────────── 인도네시아어 글 → 소리 조각 ─────────────────────────
// e 는 글만으로 ‘으’(terima)인지 ‘에’(enak)인지 알 수 없다 → 앞가지(me-·be-·ke-·se-·te-·pe-·de-)와 닫힌 첫 음절은 ‘으’로 보고, 나머지는 표(07-read-x.js)가 맡는다
const READ_OPT = { hard: true, stop: true, jo: 6 };
const readJoin = s => s;
function soundOf(w) {
  // 표에 있는 말에 덧붙은 것(sepeda|nya, di|jemput): 표의 e 소리를 그대로 쓴다
  const known = k => (READ_X[k] && !hasHangul(READ_X[k]) ? READ_X[k] : ''), tail = /^(.{3,}?)(nya|lah|kah|pun|ku|mu)$/.exec(w), head = /^(di|ku|se|ke|ber|ter)(.{3,})$/.exec(w);
  if (tail && known(tail[1])) return known(tail[1]) + soundOf(tail[2]);
  if (head && known(head[2])) return { di: 'di', ku: 'ku', se: 's@', ke: 'k@', ber: 'b@r', ter: 't@r' }[head[1]] + known(head[2]);
  const s = w.replace(/'/g, ''), out = [], v = 'aeiouéè', V = x => !!x && v.includes(x);
  for (let i = 0; i < s.length;) {
    const r = s.slice(i), c = r[0], n = r[1] || '', E = (k, u) => { out.push(u); i += k; };
    if (/^nny/.test(r)) { E(1, 'n'); continue; }                                                    // teman|nya
    if (/^ngg/.test(r)) { E(3, 'Ng'); continue; }
    if (/^ng/.test(r)) { E(2, 'N'); continue; }
    if (/^nk/.test(r)) { E(1, 'N'); continue; }
    if (/^ny/.test(r)) { E(2, 'J'); continue; }
    if (/^sy/.test(r)) { E(2, 'S'); continue; }
    if (/^kh/.test(r)) { E(2, 'h'); continue; }
    if (/^ai$/.test(r) || /^ai(?=[^aeiou]|$)/.test(r)) { E(2, 'ai'); continue; }
    if (c === 'e') { E(1, i === 0 && /^e[mn][aeiou]/.test(r) || /^e[^aeiou]?$/.test(r) || !/[aiou]/.test(s.slice(i + 1)) && /^e[^aeiou]e/.test(r) ? 'e' : i <= 2 && /^[bcdfgjklmnprstw]{0,3}e/.test(s) && /[aiou]/.test(s.slice(i + 1)) ? '@' : 'e'); continue; }
    if (V(c)) { E(1, { é: 'e', è: 'e' }[c] || c); continue; }
    if (c === 'c') { E(1, 'H'); continue; }
    if (c === 'j') { E(1, 'z'); continue; }
    if (c === 'z') { E(1, 'z'); continue; }
    if (c === 'y') { E(1, 'j'); continue; }
    if (c === 'w') { E(1, 'w'); continue; }
    if (c === 'h') { E(1, V(n) && i ? (V(s[i - 1]) && s[i - 1] !== n ? 'h' : 'h') : i ? '' : 'h'); continue; }
    if (c === 'v') { E(1, 'f'); continue; }
    if (c === 'q') { E(1, 'k'); continue; }
    if (c === 'x') { E(1, 'ks'); continue; }
    if ('bdfgklmnprst'.includes(c)) { E(n === c ? 2 : 1, c); continue; }
    i++;
  }
  return out.join('');
}
const ID_W = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function numWord(v) {
  if (v < 12) return ID_W[v];
  if (v < 20) return ID_W[v - 10] + ' belas';
  if (v < 100) return ID_W[Math.floor(v / 10)] + ' puluh' + (v % 10 ? ' ' + ID_W[v % 10] : '');
  if (v < 1000) return (v < 200 ? 'seratus' : ID_W[Math.floor(v / 100)] + ' ratus') + (v % 100 ? ' ' + numWord(v % 100) : '');
  if (v < 1e6) return (v < 2000 ? 'seribu' : numWord(Math.floor(v / 1000)) + ' ribu') + (v % 1000 ? ' ' + numWord(v % 1000) : '');
  if (v < 1e9) return numWord(Math.floor(v / 1e6)) + ' juta' + (v % 1e6 ? ' ' + numWord(v % 1e6) : '');
  return String(v);
}
const sayNums = s => s.replace(/\b(\d{1,2})[:.](\d{2})\b(?!\d|\.)/g, (m, h, x, i, all) => (/(?:jam|pukul) $/i.test(all.slice(0, i)) ? `${numWord(+h)}${+x ? ' ' + numWord(+x) : ''}` : m)).replace(/Rp\.? ?(\d[\d.]*)/g, '$1 rupiah').replace(/€ ?(\d[\d.]*)|(\d[\d.]*) ?€/g, (m, a, b) => (a || b) + ' euro').replace(/(\d) ?%/g, '$1 persen').replace(/\d{1,3}(?:\.\d{3})+|\d+/g, x => { const v = +x.replace(/\./g, ''); return x[0] === '0' && x.length > 1 ? [...x].map(d => ID_W[d]).join(' ') : v < 1e9 ? numWord(v) : x; }).replace(/(\p{L}+),(\p{L}+)(?=\s|$)/gu, '$1 koma $2');
