// 표(src/data/*.txt: 우리말 | 독일어 | 스페인어 | 불어 | 이탈리아어 | 인도네시아어)에서 한 말의 칸만 뽑아 const D_…= `…` 글로. build.js 와 시험·도구가 함께 쓴다
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, 'src/data'), COL = { de: 1, es: 2, fr: 3, it: 4, id: 5 }, N = 6;
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('//'));
const cells = (l, f, n) => { const c = l.split('|').map(x => x.trim()); if (c.length !== n) throw new Error(`${f}: 칸이 ${c.length}개(${n}개여야 함): ${l.slice(0, 120)}`); return c; };
const esc = s => '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
// 우리말 칸의 {1,800유로/1,500만 루피아}: 앞은 유럽 말, 뒤는 인도네시아어. 그 말의 칸이 빈 줄은 빼고, 문장이 하나도 안 남은 묶음도 뺀다
const byLand = (ko, id) => ko.replace(/\{([^{}\/]*)\/([^{}\/]*)\}/g, (m, a, b) => (id === 'id' ? b : a));
function table(id) {
  const k = COL[id], out = {}, head = l => /^[#[]/.test(l), pick = f => read(f).map(l => (head(l) ? l.trim() : (c => (c[k] ? `${byLand(c[0], id)}|${c[k]}` : ''))(cells(l, f, N)))).filter(Boolean);
  const plain = (f, name) => { out[name] = pick(f).filter((l, i, all) => l[0] !== '#' || (all[i + 1] && !head(all[i + 1]))).join('\n'); };
  plain('lines.txt', 'D_LINES'); plain('drills.txt', 'D_DRILLS'); plain('more.txt', 'D_MORE'); plain('terms.txt', 'D_TERMS'); plain('nouns.txt', 'D_NOUNS'); plain('places.txt', 'D_PLACES');
  // 틀: 우리말 틀 => 되옮긴 말 | de | es | fr | it | id
  out.D_FORMS = read('forms.txt').map(l => { const i = l.lastIndexOf(' ||| '), head = l.slice(0, i), c = l.slice(i + 5).split('|').map(x => x.trim()); if (i < 0 || c.length !== N - 1) throw new Error('forms.txt: ' + l.slice(0, 120)); return c[k - 1] ? `${head} ||| ${c[k - 1]}` : ''; }).filter(Boolean).join('\n');
  out.D_HEARD = heard(id);
  // 은행: [갈래] 조건 / ? de || es || fr || it || id || en / 꼬리표 | 우리말 | de | es | fr | it | id
  out.D_BANK = read('bank.txt').map(l => { if (l[0] === '[') return l.trim(); if (l[0] === '?') { const c = l.slice(1).split('||').map(x => x.trim()); if (c.length !== N) throw new Error('bank.txt: 정규식 칸이 ' + c.length + '개: ' + l.slice(0, 120)); return `? || ${c[k - 1]} || ${c[N - 1]}`; } const c = cells(l, 'bank.txt', N + 1); return `${c[0]}|${c[1]}|${c[k + 1]}`; }).join('\n');
  return out;
}
// ── 흔한 말 사전(heard.txt) ── 꼴을 모두 펼쳐 한 꼴(keyOf·keyEn)로 고친 뒤, 겹치는 것을 뺀 열쇠만 앱에 넣는다. 펼치기와 다듬기를 여기서 해 두면 휴대폰은 찾기만 하면 된다
//  꼴: [a|b]·(a|b) 골라 하나, (a)·(…)? 있어도 없어도, s? 글자 하나가 있어도 없어도, {T} 빈칸. 맨 끝의 ? 는 묻는 말. .* 가 든 것은 버린다
//  묻는 말의 꼴이 ‘…(이것|저것)?’로 끝나면 그 ? 는 물음표다(없어도 되는 것이 아니다). 없어도 되는 것이면 ‘…(이것|저것)??’나 빈칸으로 시작하는 ‘( 덧말)?’로 적는다
const lastOpen = s => { let d = 0; for (let k = s.length - 1; k >= 0; k--) { if (s[k] === ')') d++; else if (s[k] === '(' && !--d) return k; } return -1; };
function spread(src, ask) {
  let s = src.replace(/\\\?/g, '').replace(/\s\?$/, '?'), q = false, i = 0;
  if (/\?$/.test(s) && !/[)\]]\?$/.test(s)) { q = true; s = s.slice(0, -1); } else if (/\?\?$/.test(s)) { q = true; s = s.slice(0, -1); } else if (ask && /\)\?$/.test(s)) { q = true; if (s[lastOpen(s.slice(0, -1)) + 1] !== ' ') s = s.slice(0, -1); }
  const cross = (A, B) => { const o = []; for (const a of A) for (const b of B) o.push(a + b); if (o.length > 60000) throw new Error('너무 많이 펼쳐짐: ' + src.slice(0, 160)); return o; }, uniq = a => [...new Set(a)];
  const opt = xs => { if (s[i] === '?') { i++; return uniq(['', ...xs]); } return xs; };
  function alts(end) { const all = [seq(end)]; while (s[i] === '|') { i++; all.push(seq(end)); } if (s[i] !== end) throw new Error('괄호가 맞지 않음: ' + src.slice(0, 160)); i++; return all; }
  function seq(end) {
    let out = [''];
    while (i < s.length && s[i] !== '|' && s[i] !== end) {
      const c = s[i];
      if (c === '(') { i++; const a = alts(')'), xs = uniq(a.flat()); out = cross(out, a.length === 1 && s[i] !== '?' ? uniq(['', ...xs]) : opt(xs)); continue; }
      if (c === '[') { const m = /^\[([^\]|]+)\]/.exec(s.slice(i)); if (m) { i += m[0].length; out = cross(out, opt([...m[1]])); continue; } i++; out = cross(out, opt(uniq(alts(']').flat()))); continue; }
      if (c === '{') { const j = s.indexOf('}', i); out = cross(out, [s.slice(i, j + 1)]); i = j + 1; continue; }
      i++; out = cross(out, opt([c]));
    }
    return out;
  }
  const xs = seq('');
  if (i < s.length) throw new Error('괄호가 맞지 않음: ' + src.slice(0, 160));
  return { q, xs: uniq(xs.map(x => x.replace(/\s+/g, ' ').trim())).filter(x => !/\.\*/.test(x)) };
}
const heardRows = () => read('heard.txt').map(l => { const c = l.split('|||').map(x => x.trim()); if (c.length !== N + 1) throw new Error('heard.txt: 칸이 ' + c.length + '개: ' + l.slice(0, 120)); return c; });
const variants = t => t.split(/ \/ /).map(x => x.trim()).filter(Boolean);
// 우리말 머리: ‘우리말 #갈래 @상황 ai soft’
let kits = {};
function kit(id) {                                          // 이 말의 다듬는 함수들(앱의 소스 그대로)
  if (kits[id]) return kits[id];
  const S = path.join(__dirname, 'src'), fs2 = ['core', 'lang/' + id].flatMap(d => fs.readdirSync(path.join(S, d)).filter(f => f.endsWith('.js')).map(f => path.join(S, d, f))).filter(f => path.basename(f) < '35').sort((a, b) => (path.basename(a) < path.basename(b) ? -1 : 1));
  const none = ['LINES', 'MORE', 'NOUNS', 'FORMS', 'HEARD'].map(n => `const D_${n} = '';`).join('\n'), some = `const D_PLACES = ${esc(plainOf('places.txt', COL[id]))}, D_BANK = '[quick] type\\n다시 한번|다시|x\\n[intro] type\\na|가|x\\nb|나|y', D_TERMS = '', D_DRILLS = '[daily]\\n가|a';`;
  return (kits[id] = new Function(`'use strict';\n${none}\n${some}\n${fs2.map(f => fs.readFileSync(f, 'utf8')).join('\n')}\nreturn { keyOf, keyEn, patKey, allFo, digitsFo, cleanFo };`)());
}
const plainOf = (f, k) => read(f).map(l => (c => `${c[0]}|${c[k]}`)(cells(l, f, N))).join('\n');
// 버릴 열쇠: 말마다 Set(‘열쇠’나 ‘열쇠@우리말’)
const dropOf = id => new Set(read('heard-drop.txt').filter(l => l.startsWith(id + ' |')).flatMap(l => l.slice(l.indexOf('|') + 1).split(';')).map(x => x.trim()).filter(Boolean));
// → 줄마다 ‘머리<TAB>물음인지<TAB>열쇠;열쇠…<TAB>영어 열쇠;…’
function heard(id) {
  const K = kit(id), k = COL[id], auto = fs.existsSync(path.join(DIR, 'heard-en.txt')) ? Object.fromEntries(read('heard-en.txt').map(l => l.split('|||').map(x => x.trim()))) : {}, seen = new Map(), out = [], drop = dropOf(id), dropEn = dropOf('en');
  for (const c of heardRows()) {
    const at = (/@([\w,]+)/.exec(c[0]) || ['', ''])[1], ask = /\?/.test(c[0]), ko = c[0].replace(/\s[#@][\w,]+|\s(?:ai|soft)(?=\s|$)/g, '').trim(), keys = { f: new Set(), e: new Set() };
    for (const v of variants(c[k])) { const { xs } = spread(v, ask); for (const x of xs) for (const y of K.allFo(x)) { const key = K.patKey(y); if (key && !drop.has(key) && !drop.has(key + '@' + ko)) keys.f.add(key); } }
    for (const v of [...variants(c[N]), ...variants(auto[c[0]] || '')]) { const { xs } = spread(v, ask); for (const x of xs) { const key = K.patKey(x, true); if (key && !dropEn.has(key) && !dropEn.has(key + '@' + ko)) keys.e.add(key); } }
    // 먼저 적힌 줄이 이긴다(같은 자리에서 겹치는 열쇠)
    for (const w of ['f', 'e']) for (const x of [...keys[w]]) { const id2 = `${w}|${at}|${ask}|${x}`; if (seen.has(id2)) keys[w].delete(x); else seen.set(id2, 1); }
    if (keys.f.size || keys.e.size) out.push(`${c[0]}\t${ask ? 1 : 0}\t${[...keys.f].join(';')}\t${[...keys.e].join(';')}`);
  }
  return out.join('\n');
}
const dataCode = id => Object.entries(table(id)).map(([n, t]) => `const ${n} = ${esc(t)};`).join('\n');
module.exports = { COL, byLand, dropOf, table, dataCode, spread, heardRows, variants, kit };
