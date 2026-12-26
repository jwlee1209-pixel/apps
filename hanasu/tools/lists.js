// 기준값을 잴 때 읽힐 글 목록 만들기: node tools/lists.js 폴더 → 폴더/list/<묶음>.json  [{ id, text, m: { t 문장, c 바꾼 덩이, g 소리 열쇠, p·by 바꾼 말, pr·s 짝 } }]
//  one 덩이 하나만 맞게 · oneSlip 덩이 하나만 소리를 틀리게(소리 실수를 살필 덩이마다) · right 맞는 말 · slip 자주 틀리는 소리로 바꾼 말 · part 조사를 바꾼 말 · miss 덩이를 뺀 말 · sub 다른 말로 바꾼 말 · pair 짝 낱말.  끝의 J 는 일본어로, K 는 한글로 적어 한국말 발음으로 읽힐 것(한국 억양 흉내)
const fs = require('fs'), path = require('path'), H = require('../test/load.js')(), { sents, pairs } = require('./export.js');
const dir = path.join(process.argv[2] || '.', 'list'); fs.mkdirSync(dir, { recursive: true });
const VOW = { a: '아', i: '이', u: '우', e: '에', o: '오' }, lng = s => { let out = ''; for (const c of s) { if (c === '-') out += VOW[H.koVowel(out.slice(-1))] || ''; else out += c; } return out; };      // ‘코-히-’ → ‘코오히이’
const koOf = (w, jp) => lng(H.kanaHangul(w + (jp ? '+' + jp.replace(/は/g, 'わ').replace(/へ/g, 'え') : ''))), q = t => /か$/.test(t), ja = (x, a) => a.join('') + (q(x.text) ? '？' : '。'), ko = (x, a) => a.join(' ') + (q(x.text) ? '?' : '.');
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = a => a[Math.floor(rnd() * a.length)], L = { rightJ: [], rightK: [], slipJ: [], slipK: [], partJ: [], partK: [], missJ: [], missK: [], subJ: [], subK: [], pairJ: [], pairK: [], oneJ: [], oneK: [], oneSlipJ: [], oneSlipK: [] }, ones = new Map();
const put = (k, id, x, a, b, m) => { L[k + 'J'].push({ id, text: ja(x, a), m: { t: x.text, ...m } }); if (b) L[k + 'K'].push({ id, text: ko(x, b), m: { t: x.text, ...m } }); }, JP = ['は', 'が', 'を', 'に', 'で', 'の', 'と', 'も'];
for (const x of sents) {
  if (x.i >= H.SENT_BY.size) continue; const id = String(x.i), A = x.ch.map(c => c.sp), B = x.ch.map(c => lng(c.yomi)), n = x.ch.length, swap = (a, i, v) => a.map((t, k) => (k === i ? v : t));
  put('right', id, x, A, B, {});
  for (const g of x.slips) put('slip', `${id}_${g.key}`, x, swap(A, g.c, g.wrong + (g.eat ? '' : x.ch[g.c].jp)), g.kind === 'long' || g.kind === 'soku' ? swap(B, g.c, koOf(g.wrong, x.ch[g.c].jp)) : null, { g: g.key, c: g.c });
  for (const g of x.slips) {
    if (n < 2) continue; const c = x.ch[g.c], w = c.t, k = g.key.replace(/^\d+/, ''); if (!ones.has(w)) { ones.set(w, new Set()); const e = ones.size - 1, m = { t: x.text, a: g.c }; L.oneJ.push({ id: `${e}`, text: c.sp + '。', m }); L.oneK.push({ id: `${e}`, text: B[g.c] + '.', m }); ones.get(w).e = e; }
    if (ones.get(w).has(k)) continue; ones.get(w).add(k); const m = { t: x.text, a: g.c, g: g.key, c: 0 }, id = `${ones.get(w).e}_${k}`; L.oneSlipJ.push({ id, text: g.wrong + (g.eat ? '' : c.jp) + '。', m }); if (g.kind === 'long' || g.kind === 'soku') L.oneSlipK.push({ id, text: koOf(g.wrong, c.jp) + '.', m });
  }
  if (!x.from.startsWith('unit')) continue;
  const at = x.ch.map((c, i) => (JP.includes(c.jp) ? i : -1)).filter(i => i >= 0);
  if (at.length) { const i = pick(at), c = x.ch[i], p = pick(JP.filter(k => k !== c.jp)); put('part', id, x, swap(A, i, c.sp.slice(0, -1) + p), swap(B, i, koOf(c.wk, p)), { c: i, p }); }
  if (n > 2) { const i = Math.floor(rnd() * (n - 1)), f = a => a.filter((_, k) => k !== i); put('miss', id, x, f(A), f(B), { c: i }); }
  if (n > 1) { const i = Math.floor(rnd() * n), last = i === n - 1; let o; do { const y = pick(sents); o = last ? y.ch[y.ch.length - 1] : pick(y.ch.slice(0, -1).length ? y.ch.slice(0, -1) : y.ch); } while (!o || o.w === x.ch[i].w || (!last && o.jp !== x.ch[i].jp)); put('sub', id, x, swap(A, i, o.sp), swap(B, i, lng(o.yomi)), { c: i, by: o.t }); }
}
for (const p of pairs) if (p.kind !== 'pitch') for (const s of ['a', 'b']) { L.pairJ.push({ id: p.id + s, text: p[s].text + '。', m: { pr: p.id, s } }, { id: p.id + s + 'k', text: p[s].kana + '。', m: { pr: p.id, s } }); L.pairK.push({ id: p.id + s, text: koOf(p[s].kana) + '.', m: { pr: p.id, s } }); }
for (const k in L) fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(L[k])); console.log(Object.entries(L).map(([k, a]) => `${k} ${a.length}`).join(' · '));
