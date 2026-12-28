// 한글 발음 표(07-read-x.js) 만들기: 규칙(07-read.js)과 espeak-ng 의 소리가 한글로 다르게 적히는 낱말만 담는다
//   node read.js de 소리표.tsv [보이기만]  → src/lang/de/07-read-x.js
const fs = require('fs'), path = require('path');
const [, , id, tsv, show] = process.argv, S = path.join(__dirname, '../src');
const code = [`${S}/core/09-hangul.js`, `${S}/lang/${id}/07-read.js`].map(f => fs.readFileSync(f, 'utf8')).join('\n');
const HAN = s => /[가-힣]/.test(s || '');
const L = new Function('READ_X', 'squash', 'hasHangul', code + '\nreturn { toHangul: (u, o) => (hasHangul(u) ? u : toHangul(u, o)), soundOf, READ_OPT };')({}, s => s, HAN);
const MAP = {
  de: [['tʃ', 'H'], ['ts', 'T'], ['aɪ', 'ai'], ['aʊ', 'au'], ['ɔø', 'oi'], ['ɔʏ', 'oi'], ['ɔɪ', 'oi'], ['ɪ', 'i'], ['ʏ', 'y'], ['ʊ', 'u'], ['ɛ', 'e'], ['ə', 'e'], ['œ', 'O'], ['ø', 'O'], ['ɔ', 'o'], ['ɑ̃', 'aN'], ['ɔ̃', 'oN'], ['ɛ̃', 'eN'], ['œ̃', 'ON'], ['ɑ', 'a'], ['ɐ', 'R'], ['ɜ', 'R'], ['ç', 'C'], ['x', 'X'], ['ŋ', 'N'], ['ɾ', 'r'], ['ʁ', 'r'], ['ʃ', 'S'], ['ʒ', 'Z'], ['ɡ', 'g'], ['æ', 'e'], ['ʌ', 'a'], ['θ', 's'], ['ð', 'd']],
  es: [['ɟʝ', 'j'], ['tʃ', 'H'], ['ʎ', 'j'], ['ʝ', 'j'], ['ʲ', 'j'], ['ɟ', 'j'], ['ɲ', 'J'], ['β', 'b'], ['ð', 'd'], ['ɣ', 'g'], ['ɡ', 'g'], ['θ', 's'], ['x', 'h'], ['χ', 'h'], ['ɾ', 'r'], ['ŋ', 'N'], ['ʃ', 'S'], ['ɛ', 'e'], ['ɔ', 'o'], ['ɪ', 'i'], ['ʊ', 'u'], ['z', 's'], ['v', 'b'], ['ɑ', 'a'], ['ə', 'e']],
  fr: [['ɛ̃', 'E'], ['œ̃', 'E'], ['ɑ̃', 'A'], ['ɔ̃', 'W'], ['ø', 'O'], ['œ', 'O'], ['ə', '@'], ['ɛ', 'e'], ['ɔ', 'o'], ['ɑ', 'a'], ['ɥ', 'Y'], ['ʁ', 'r'], ['ʃ', 'S'], ['ʒ', 'Z'], ['ɲ', 'J'], ['nʲ', 'J'], ['ŋ', 'N'], ['ɡ', 'g'], ['ɪ', 'i'], ['ʊ', 'u'], ['θ', 's'], ['ð', 'z'], ['x', 'k']],
  it: [['tʃ', 'H'], ['ts', 'T'], ['dz', 'T'], ['z', 's'], ['dʒ', 'z'], ['ʎ', 'lj'], ['ɲ', 'J'], ['ŋ', 'N'], ['ʃ', 'S'], ['ʒ', 'z'], ['ɡ', 'g'], ['ɛ', 'e'], ['ɔ', 'o'], ['ɪ', 'i'], ['ʊ', 'u'], ['ə', '@'], ['ɑ', 'a'], ['ɐ', 'a'], ['æ', 'e'], ['ʌ', 'a'], ['ɾ', 'r'], ['θ', 't'], ['ð', 'd'], ['ø', 'O'], ['œ', 'O'], ['x', 'h']],
  id: [],
}[id];
const units = p => { let s = p.normalize('NFC').replace(/[ˈˌː‿ʔ͡]/g, '').replace(/-/g, ''); s = s.normalize('NFD').normalize('NFC'); for (const [a, b] of MAP) s = s.split(a).join(b); s = s.replace(/[\u0300-\u036f]/g, ''); if (id === 'fr') s = s.replace(/yi/g, 'Yi').replace(/nj$/, 'J'); if (id === 'de') s = s.replace(/([aeiouyO])R/g, '$1r').replace(/pf/g, 'f').replace(/nk/g, 'Nk').replace(/(ai|au|oi)r(?=[tn])/g, '$1R'); return id === 'es' ? s.replace(/([^aeiou])\1/g, '$1').replace(/n(?=[gk])/g, 'N') : s; };
const out = {}, odd = new Set();
let n = 0;
for (const row of fs.readFileSync(tsv, 'utf8').split('\n')) {
  const [w0, p] = row.split('\t'), w = (w0 || '').toLowerCase().normalize('NFC').replace(/’/g, "'");
  if (!p || /\s/.test(p) && !/-/.test(w) || !w) continue;
  if (id === 'id') {                                                                              // 규칙의 e 자리마다 사전의 e·ə 를 넣는다
    const s = L.soundOf(w), e = [...p].map(x => (x === 'ə' ? '@' : 'e')), m = s.match(/[e@]/g) || []; n++;
    if (m.length !== e.length) { odd.add(w); continue; }
    if (/e$/.test(w)) e[e.length - 1] = 'e';                                                        // 말끝의 e 는 늘 ‘에’(sore, tante, -isme)
    let k = 0; const v = s.replace(/[e@]/g, () => e[k++]);
    if (v !== s) out[w] = v;
    continue;
  }
  const u = units(p.replace(/\s/g, '')); n++;
  if (/[^aeiouyO@AEWRjwYpbtdkgfvszSZCXhmnNJlrTHq]/.test(u)) { odd.add(u.replace(/[aeiouyO@AEWRjwYpbtdkgfvszSZCXhmnNJlrTHq]/g, '')); continue; }
  let v = u;
  if (id === 'fr' && /gn/.test(w)) v = v.replace(/nj(?=[aeioOAEW@y])|nj?$/, 'J');
  if (id === 'es') { if (/n[vf]/.test(w)) v = v.replace(/m(?=[bf])/g, 'n'); if (/ij?[aeo]/.test(v) && /i[aeo]/.test(w)) v = v.replace(/ij(?=[aeo])/g, 'j'); }
  if (id === 'de' && /^(?:ein|an|un|hin)k/.test(w)) v = v.replace('Nk', 'nk');
  if (id === 'de' && (/^entsch/.test(w) || /tschaft/.test(w))) v = v.replace('H', 'tS');
  if (id === 'it' && /nn|mm/.test(w)) for (const m of w.matchAll(/([aeiou])(nn|mm)([aeiou])/g)) v = v.replace(m[1] + m[2][0] + m[3], m[1] + m[2] + m[3]);      // 겹친 ㄴ·ㅁ 은 받침으로
  if (id === 'it') { v = v.replace(/([^aeiounm])\1/g, '$1').replace(/(?<=[^aeiou])JJ/g, 'J').replace(/ii$/, 'i'); if (/[^aeiou]i[aeou]/.test(w) && /ij[aeou]/.test(v)) v = v.replace(/ij(?=[aeou])/g, 'j'); if (/^[^x]*n[cgq]/.test(w)) v = v.replace(/n(?=[gk])/g, 'N'); }
  const a = L.toHangul(L.soundOf(w), L.READ_OPT), b = L.toHangul(v, L.READ_OPT);
  if (a !== b) out[w] = v;
}
const AUTO = id === 'fr' || id === 'id';                                                        // 규칙이 소리표보다 나은 말(독일어·스페인어·이탈리아어)은 사람이 고친 것만 담는다. ‘앞’으로 견줘 보기만
const FIX = fs.existsSync(`${__dirname}/read-fix.json`) ? JSON.parse(fs.readFileSync(`${__dirname}/read-fix.json`, 'utf8'))[id] || {} : {};      // 사람이 고친 것이 먼저
if (!AUTO && !show) for (const k in out) delete out[k];
Object.assign(out, FIX);
for (const k in out) if (out[k] === "") delete out[k];                                          // "" 규칙대로
if (show === '앞') { for (const k of Object.keys(out).slice(0, 3000)) process.stdout.write(`${k} ${L.toHangul(L.soundOf(k), L.READ_OPT)}→${L.toHangul(out[k], L.READ_OPT)} | `); console.log(); }
const ks = Object.keys(out).sort();
console.log(`${id}: 낱말 ${n}, 표에 담는 것 ${ks.length} (${(ks.length / n * 100).toFixed(1)}%)`, odd.size ? '모르는 소리 ' + [...odd].join(' ') : '');
if (show) { const st = Math.max(1, Math.floor(ks.length / +show)); for (let i = 0; i < ks.length; i += st) console.log(ks[i], L.toHangul(L.soundOf(ks[i]), L.READ_OPT), '→', L.toHangul(out[ks[i]], L.READ_OPT)); }
else { const s = '// tools/read.js 가 만든 표: 규칙으로 읽으면 틀리는 낱말의 소리 조각. 손으로 고치지 말고 tools/read-fix.json 에 적은 뒤 다시 만든다\nconst READ_X = Object.fromEntries(`' + ks.map(k => k + ' ' + out[k]).join(',') + '`.split(\',\').map(x => x.split(\' \')));\n'; fs.writeFileSync(`${S}/lang/${id}/07-read-x.js`, s); console.log('  적음', s.length, '글자'); }
