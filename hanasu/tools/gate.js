// 잰 숫자로 문장별 기준 만들기: node tools/gate.js 폴더 [--dry] → src/data/gate.js, 그리고 얼마나 잘 가리는지 적어 준다
//  폴더/raw/ 의 rightJ·rightK(맞는 말), slipJ·slipK(소리를 틀린 말), pairJ(짝) 를 읽고, partJ·partK·missJ·missK·subJ·subK 로는 지금 규칙(56-judge.js)이 잡아내는지 센다
//  GATE[글] = { w: { 덩이: [인식기가 그 소리를 적는 다른 표기] }, d: { 덩이: 너그럽게 볼 값 }, s: { 소리 열쇠: 기준 } } · PAIR_GATE[짝+쪽] = 기준
//  GATE1[덩이 글] = { 소리: 기준 } 덩이 하나만 말했을 때(oneJ·oneK·oneSlipJ·oneSlipK 로 잰다)
//   소리의 기준: 맞는 말들의 아래쪽(lo)과 틀린 말들의 가운데(hi) 사이. 둘이 가려지지 않는 소리는 살피지 않는다(헛알림보다 놓치는 편이 낫다)
const fs = require('fs'), path = require('path'), H = require('../test/load.js')(), root = process.argv[2], RAW = path.join(root, 'raw'), dry = process.argv.includes('--dry');
const rows = p => (fs.existsSync(RAW) ? fs.readdirSync(RAW).filter(f => f.startsWith(p + '_')).flatMap(f => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'))) : []), mean = a => a.reduce((x, y) => x + y, 0) / a.length, med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const kindOf = k => k.replace(/\d/g, ''), RJ = rows('rightJ').filter(x => H.SENT_BY.has(x.t)), RK = rows('rightK').filter(x => H.SENT_BY.has(x.t)), SJ = rows('slipJ'), SK = rows('slipK'), GATE = {}, at = t => (GATE[t] = GATE[t] || {});
const FRAC = { long: 0.5, soku: 0.5, za: 0.55, tsu: 0.55, n: 0.45, dak: 0.35 };      // lo 와 hi 사이의 어디에 둘지(높을수록 엄하다). 첫소리 탁음은 뜻을 가르는 일이 적어 너그럽게
const by = (L, f) => { const m = new Map(); for (const x of L) { const k = f(x); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
// ① 다른 표기 ② 너그럽게 볼 덩이
const word = (h, jp) => (jp && h.endsWith(jp) ? h.slice(0, -jp.length) : jp ? null : h); let nw = 0, nd = 0;
for (const [t, L] of by(RJ.filter(x => x.parts), x => x.t)) {
  const s = H.SENT_BY.get(t), voices = new Set(L.map(x => x.v)).size;
  s.chunks.forEach((c, i) => {
    const know = new Set(H.spellsOf(c)), wrong = new Set(H.sentSlips(s).filter(z => z.c === i).map(z => z.wrong)), seen = new Map(), d = [];
    for (const x of L) { const M = H.matchText(x.form, x.h)[i], p = x.parts[i]; if (!p) continue; d.push(M.same ? 0 : p[0]); if (M.same || p[0] > -2) continue; const w = word(M.heard, c.jp); if (w && !know.has(w) && !wrong.has(w)) seen.set(w, (seen.get(w) || new Set()).add(x.v)); }
    const more = [...seen].filter(([, v]) => v.size >= Math.max(2, voices * 0.25)).sort((a, b) => b[1].size - a[1].size).slice(0, 2).map(x => x[0]); if (more.length) { (at(t).w = at(t).w || {})[i] = more; nw++; }
    d.sort((a, b) => a - b); const q = d[d.length >= 6 ? 1 : 0]; if (!more.length && q < -6) { (at(t).d = at(t).d || {})[i] = Math.round(Math.max(-6, q + 6) * 10) / 10; nd++; }
  });
}
// ③ 소리
const vals = (L, lim) => { const m = new Map(); for (const x of L) if (x.slips && x.d > lim) for (const [k, v] of x.slips) { const id = x.t + '|' + k; if (!m.has(id)) m.set(id, []); m.get(id).push([x.v, v]); } return m; }, R = vals(RJ, -8), K = vals(RK, -9), W = new Map();
for (const x of [...SJ, ...SK]) { const z = (x.slips || []).find(q => q[0] === x.g); if (!z || !H.SENT_BY.has(x.t)) continue; const id = x.t + '|' + x.g; if (!W.has(id)) W.set(id, []); W.get(id).push([x.v + (SK.includes(x) ? 'K' : ''), z[1], x.parts[x.c][0]]); }
const spread = {}; for (const [id, r] of R) if (r.length >= 4) { const m = mean(r.map(x => x[1])); (spread[kindOf(id.split('|')[1])] = spread[kindOf(id.split('|')[1])] || []).push(Math.sqrt(r.reduce((a, x) => a + (x[1] - m) ** 2, 0) / (r.length - 1))); }
const SD = Object.fromEntries(Object.entries(spread).map(([k, a]) => [k, med(a)]));
function barOf(r, w, kind) { if (r.length < 2 || !w.length) return null; const n = r.length, m = mean(r), v = r.reduce((a, x) => a + (x - m) ** 2, 0) / n, sd = Math.sqrt((v * n + ((SD[kind] || 1) * 1.3) ** 2 * 3) / (n + 3)), lo = Math.min(m - 1.6 * sd, Math.min(...r) - 0.3), sep = w.filter(x => x < lo - 1); if (sep.length * 2 < w.length) return null; const hi = mean(sep); return Math.min(hi + (lo - hi) * FRAC[kind], lo - 0.3); }
let C = {}; const cnt = (k, f) => { C[k] = C[k] || { all: 0, see: 0, fa: 0, fn: 0, hit: 0, hn: 0, ka: 0, kn: 0 }; f(C[k]); };
// 맞는 말 R·한국 억양의 맞는 말 K·틀린 말 W 에서 소리마다 기준을 정한다 → keep(글, 소리, 기준)
const bars = (R, K, W, keep) => { C = {}; for (const [id, r] of R) {
  const [t, k] = id.split('|'), q = kindOf(k), w = W.get(id) || [], kr = q === 'long' ? (K.get(id) || []) : [], right = [...r, ...kr], b = barOf(right.map(x => x[1]), w.map(x => x[1]), q);      // 한국 억양의 긴소리는 길게 읽힌 것이라 맞는 말로 친다
  cnt(q, c => { c.all++; if (b != null) c.see++; }); if (b != null) keep(t, k, Math.round(b * 10) / 10);
  for (const [v, x] of K.get(id) || []) cnt(q, c => { c.kn++; if (b != null && x < b) c.ka++; });
  for (const [v, x] of r) { const z = barOf(right.filter(y => y[0] !== v).map(y => y[1]), w.filter(y => y[0] !== v).map(y => y[1]), q); cnt(q, c => { c.fn++; if (z != null && x < z) c.fa++; }); }      // 그 목소리를 빼고 정한 기준으로
  for (const [v, x, d] of w) { const z = barOf(right.filter(y => y[0] !== v).map(y => y[1]), w.filter(y => y[0] !== v).map(y => y[1]), q); cnt(q, c => { c.hn++; if ((z != null && x < z) || d < -7) c.hit++; }); }
} };
const told = () => { for (const k in C) { const c = C[k]; console.log(`${k.padEnd(5)} 살핌 ${c.see}/${c.all} · 헛알림 ${f2(c.fa, c.fn)} · 잡음 ${f2(c.hit, c.hn)} · 한국 억양에 알림 ${f2(c.ka, c.kn)}`); } }, f2 = (a, b) => `${a}/${b}=${(b ? a / b * 100 : 0).toFixed(1)}%`;
console.log(`문장 ${new Set(RJ.map(x => x.t)).size}개 · 다른 표기 ${nw}곳 · 너그러운 덩이 ${nd}곳`); bars(R, K, W, (t, k, b) => { (at(t).s = at(t).s || {})[k] = b; }); told();
// 덩이 하나만
const G1 = {}, ckOf = x => { const c = H.SENT_BY.get(x.t).chunks[x.a]; return H.furiText(c.ja).replace(/\+/g, '') + c.jp; }, one = (L, lim) => { const m = new Map(); for (const x of L) if (x.slips && x.d > lim && H.SENT_BY.has(x.t)) for (const [k, v] of x.slips) { const id = ckOf(x) + '|' + k.replace(/^\d+/, ''); if (!m.has(id)) m.set(id, []); m.get(id).push([x.v, v]); } return m; }, W1 = new Map();
for (const [set, s] of [['oneSlipJ', ''], ['oneSlipK', 'K']]) for (const x of rows(set)) { const z = (x.slips || []).find(q => q[0] === x.g); if (!z || !H.SENT_BY.has(x.t)) continue; const id = ckOf(x) + '|' + x.g.replace(/^\d+/, ''); if (!W1.has(id)) W1.set(id, []); W1.get(id).push([x.v + s, z[1], x.parts[0][0]]); }
bars(one(rows('oneJ'), -8), one(rows('oneK'), -9), W1, (t, k, b) => { (G1[t] = G1[t] || {})[k] = b; }); console.log(`덩이 하나 ${Object.keys(G1).length}개`); told();
// ④ 짝: 가운데를 0 쪽으로 반만 옮긴다(재지 않은 목소리에서도 맞게)
const PG = {}, PJ = rows('pairJ').filter(x => x.d != null), pct = (a, p) => { a = a.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; }; let pe = 0;
for (const [id, L] of by(PJ, x => x.pr)) { const a = L.filter(x => x.s === 'a').map(x => x.d), b = L.filter(x => x.s === 'b').map(x => x.d); if (!a.length || !b.length) continue; const g = Math.round(Math.max(-6, Math.min(6, (pct(a, 0.15) + pct(b, 0.85)) / 2)) * 5) / 10; PG[id + 'a'] = g; PG[id + 'b'] = -g; pe += a.filter(v => v < g).length + b.filter(v => v > g).length; }
console.log(`짝 ${Object.keys(PG).length / 2}개 · 틀림 ${f2(pe, PJ.length)}`);
if (!dry) { const G = Object.fromEntries(Object.entries(GATE).filter(([, g]) => g.w || g.d || g.s).sort()); fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'gate.js'), `// tools/gate.js 가 만든다(손으로 고치지 않는다). 문장별 기준: w 인식기가 그 소리를 적는 다른 표기, d 너그럽게 볼 값, s 자주 틀리는 소리의 기준(이보다 낮으면 틀린 소리)\nconst GATE = ${JSON.stringify(G)};\n// 덩이 하나만 말했을 때의 소리 기준: 덩이 글 → { 소리: 기준 }\nconst GATE1 = ${JSON.stringify(G1)};\n// 짝 낱말의 기준(짝 + 말한 쪽)\nconst PAIR_GATE = ${JSON.stringify(PG)};\n`); console.log('src/data/gate.js', Object.keys(G).length, '문장'); }
// ⑤ 새 기준으로 다시 채점해 본다(앱의 규칙 그대로)
const N = require('../test/load.js')(), back = (x, T) => ({ heard: x.h, d: x.d, form: x.form, parts: x.parts.map(p => ({ d: p[0], del: p[1], heard: p[2], gone: !!p[3] })), jps: x.jps.map(j => ({ c: j[0], m: j[1], by: j[2] })), slips: x.slips.map(([key, m]) => { for (let c = 0; c < T.meta.length; c++) { const k = T.meta[c].slips.findIndex(z => z.key === key); if (k >= 0) return { c, k, m }; } return null; }).filter(Boolean) });
const grade = (set, f, strict = 1) => { let n = 0, k = 0; for (const x of rows(set)) { const s = N.SENT_BY.get(x.t); if (!s) continue; const T = N.taskOf(s, x.a != null ? { a: x.a, b: x.a, all: true } : { all: true }), v = x.none || !x.parts ? null : N.judgeOf(T, back(x, T), strict); n++; if (v && f(v, x)) k++; } return n ? f2(k, n) : '-'; };
const core = v => v.chunks.every(c => c.st === 'ok');      // 소리 실수를 빼고 본 것
console.log(`맞는 말(일본어 목소리)   잘 말함 ${grade('rightJ', v => v.good)} · 통과(75점) ${grade('rightJ', v => v.score >= 75)}`);
console.log(`맞는 말(한국 억양)       잘 말함 ${grade('rightK', v => v.good)} · 덩이·조사는 모두 맞음 ${grade('rightK', core)} · 통과(75점) ${grade('rightK', v => v.score >= 75)}`);
for (const [k, name] of [['J', '일본어 목소리'], ['K', '한국 억양']]) console.log(`${name}: 조사를 바꿈 → 짚음 ${grade('part' + k, (v, x) => !!(v.chunks[x.c] && (v.chunks[x.c].jp || v.chunks[x.c].st !== 'ok')))} · 덩이를 뺌 → 빠짐 ${grade('miss' + k, (v, x) => v.chunks[x.c].st === 'miss')} · 다른 말 → 짚음 ${grade('sub' + k, (v, x) => v.chunks[x.c].st !== 'ok')} · 셋 가운데 통과해 버린 것 ${grade('part' + k, v => v.score >= 75)}, ${grade('miss' + k, v => v.score >= 75)}, ${grade('sub' + k, v => v.score >= 75)}`);
console.log(`덩이 하나만: 맞게 말함 → 덩이·조사가 맞음 일본어 목소리 ${grade('oneJ', core)}, 한국 억양 ${grade('oneK', core)} · 잘 말함 ${grade('oneJ', v => v.good)}, ${grade('oneK', v => v.good)}`);
