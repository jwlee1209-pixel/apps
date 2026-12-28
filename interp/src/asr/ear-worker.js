// 알아듣기 일꾼(앱 인식기): 소리(PCM)를 받아 글조각을 돌려준다. 따로 도는 일꾼이라 화면이 바쁘거나 가려져도 늦어지지 않는다
//  소리 → 16kHz 로 맞춤 → kaldi 특징(fbank 80) → 크기 맞춤 → 스트리밍 Zipformer 변환기(Kroko 1.28초 단위, 인도네시아어만 다른 모형 0.64초 단위) → 글조각(뒤에서 고치지 않는다)
//  영어 통역 v2.2 의 talk/src/asr/ear-worker.js 를 옮겨, 모형의 짜임(arch)을 밖에서 받게 했다. 그 일꾼의 특징 셋:
//   · 크기 맞춤: 듣기를 막 시작했을 때 말소리가 작으면 첫 낱말들을 놓친다 → 묶음마다 큰 소리의 크기를 보고 고르게 키운다
//   · 용어에 귀 기울이기: 글조각을 하나씩 정하지 않고 후보 넷을 함께 견주며, 그 자리의 용어(words) 쪽에 점수를 더한다(mare 를 mayor 로 듣지 않게)
//   · 듣기를 잇달아 켜도 앞의 것을 마저 적고 다음 것으로 넘어간다(답을 눌러 듣기를 끊어도 끝말이 빠지지 않게)
//  받는 말  { kit: { ort, wasm, enc, dec, join, tok, arch } } 모형 싣기 · { open: { gen, rate, port, words } } 듣기 시작(소리는 port 로) · { end: gen } 남은 소리까지 적고 끝 · { drop: gen } 버림
//  보내는 말 { ready, ms } · { fail } · { gen, w: [[글조각, 초]…], till 어디까지 들었나(초), lag 밀린 초, rtf, up 키운 정도(dB) } · { gen, v 소리 크기 } · { gen, over }
const RATE = 16000, WIN = 400, HOP = 160, NFFT = 512, MEL = 80;
// 크기 맞춤: 특징은 1000배로 키워 뽑아 두고(작은 소리가 바닥에 묻히지 않게), 알아듣기 직전에 이만큼 줄이거나 덜 줄인다
const PRE = 1000, PRE_LOG = Math.log(PRE * PRE), FLOOR = Math.log(1.1920929e-7), LOUD = -20, UP_MAX = 40, SPEECH = 6;   // LOUD 말소리를 맞출 크기(dB), UP_MAX 많아야 이만큼 키움, SPEECH 큰 틀과 작은 틀이 이만큼은 달라야 말로 본다(고른 잡음은 키우지 않는다)
const Fbank = (() => {
  const win = new Float32Array(WIN), cos = new Float32Array(NFFT / 2), sin = new Float32Array(NFFT / 2), rev = new Uint16Array(NFFT);
  for (let i = 0; i < WIN; i++) win[i] = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)), 0.85);
  for (let i = 0; i < NFFT / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / NFFT); sin[i] = Math.sin(2 * Math.PI * i / NFFT); }
  for (let i = 0, b = Math.log2(NFFT); i < NFFT; i++) { let r = 0; for (let k = 0; k < b; k++) r |= ((i >> k) & 1) << (b - 1 - k); rev[i] = r; }
  const mel = f => 1127 * Math.log(1 + f / 700), lo = mel(20), hi = mel(RATE / 2 - 400), d = (hi - lo) / (MEL + 1), banks = [];
  for (let b = 0; b < MEL; b++) {
    const l = lo + b * d, c = l + d, r = c + d, w = []; let first = -1;
    for (let i = 0; i < NFFT / 2; i++) { const m = mel(RATE / NFFT * i); if (m > l && m < r) { if (first < 0) first = i; w.push(m <= c ? (m - l) / (c - l) : (r - m) / (r - c)); } }
    banks.push([first, Float32Array.from(w)]);
  }
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT), x = new Float32Array(WIN), pw = new Float32Array(NFFT / 2);
  // x 에 담은 소리 400개 → out[o] 부터 80개
  function frame(out, o) {
    let m = 0;
    for (let i = 0; i < WIN; i++) m += x[i];
    m /= WIN;
    for (let i = 0; i < WIN; i++) x[i] -= m;
    for (let i = WIN - 1; i > 0; i--) x[i] -= 0.97 * x[i - 1];
    x[0] -= 0.97 * x[0];
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) re[rev[i]] = x[i] * win[i];
    for (let n = 2; n <= NFFT; n <<= 1) {
      const h = n >> 1, st = NFFT / n;
      for (let i = 0; i < NFFT; i += n) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i < NFFT / 2; i++) pw[i] = re[i] * re[i] + im[i] * im[i];
    for (let b = 0; b < MEL; b++) { const [f, w] = banks[b]; let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * pw[f + i]; out[o + b] = Math.log(Math.max(s, 1.1920929e-7)); }
  }
  return { x, frame };
})();
// 다른 표본율(44.1·48kHz)로 온 소리를 16kHz 로: 창을 씌운 sinc 로 낮은 소리만 남기며 솎는다
function resampler(from) {
  if (from === RATE) return x => x;
  const step = from / RATE, cutf = Math.min(1, 1 / step) * 0.94, half = Math.ceil(16 * Math.max(1, step));
  let buf = new Float32Array(half), pos = half;                // buf 안에서 다음에 뽑을 자리
  return x => {
    const b = new Float32Array(buf.length + x.length); b.set(buf); b.set(x, buf.length);
    const out = [];
    for (; pos + half < b.length; pos += step) {
      const c = Math.floor(pos), f = pos - c; let s = 0, g = 0;
      for (let k = -half + 1; k <= half; k++) { const t = k - f, a = Math.PI * t * cutf, w = 0.5 + 0.5 * Math.cos(Math.PI * t / half), h = Math.abs(t) >= half ? 0 : (a ? Math.sin(a) / a : 1) * w; s += h * b[c + k]; g += h; }
      out.push(s / g);
    }
    const cutAt = Math.max(0, Math.floor(pos) - half); buf = b.slice(cutAt); pos -= cutAt;
    return Float32Array.from(out);
  };
}
// 모형의 짜임(encoder.onnx 에 적힌 값): 한 번에 특징 141틀을 보고 128틀(1.28초)씩 나아간다. 말마다 다른 곳은 arch 로 받는다(models.js). low: 큰 글자로만 적는 모형이라 작은 글자로 바꿔 준다
const KROKO = { T: 141, shift: 128, layers: [2, 2, 3, 4, 3, 2], dims: [192, 256, 384, 512, 384, 256], cnn: [31, 31, 15, 15, 15, 31], left: [256, 128, 64, 32, 64, 128], q: [32, 32, 32, 32, 32, 32], v: [12, 12, 12, 12, 12, 12], heads: [4, 4, 4, 8, 4, 4] };
// 용어를 이 모형의 글조각으로 쪼개 나무로 엮는다. 글조각 목록은 잦은 차례라, 그 차례를 점수로 보고 가장 그럴듯하게 쪼갠다(모형이 내는 것과 173낱말 가운데 172개 같음)
//  마디 { n 다음 글조각 → 마디, d 깊이, end 여기서 용어가 끝나는지, f 어긋났을 때 옮겨 갈 마디(뒷부분이 다른 용어의 앞부분일 때) }
function termTree(words, tok) {
  const id = new Map(), node = d => ({ n: new Map(), d, end: false, f: null }), root = node(0);
  let max = 1;
  tok.forEach((t, i) => { if (i > 2 && !/^#\d$/.test(t)) { id.set(t, i); max = Math.max(max, t.length); } });
  const cost = i => Math.log(i + 2) + 3.2, split = word => {
    const s = '▁' + word, best = [[0, 0, 0]];
    for (let e = 1; e <= s.length; e++) { best[e] = [Infinity, 0, 0]; for (let b = Math.max(0, e - max); b < e; b++) { const k = id.get(s.slice(b, e)); if (k !== undefined && best[b][0] + cost(k) < best[e][0]) best[e] = [best[b][0] + cost(k), b, k]; } }
    const out = [];
    if (best[s.length][0] < Infinity) for (let e = s.length; e > 0; e = best[e][1]) out.unshift(best[e][2]);
    return out;
  };
  const big = !tok.some(t => /\p{Ll}/u.test(t) && t[0] !== '<');                  // 큰 글자만 내는 모형
  for (const w of words || []) for (const x of big ? [w.toUpperCase()] : /^\p{Ll}/u.test(w) ? [w, w[0].toUpperCase() + w.slice(1)] : [w]) {      // 문장 첫머리에서는 대문자로 나온다
    const ps = x.split(' ').map(split);
    if (ps.some(q => !q.length)) continue;
    let t = root;
    for (const k of ps.flat()) { if (!t.n.has(k)) t.n.set(k, node(t.d + 1)); t = t.n.get(k); }
    if (t !== root) t.end = true;
  }
  const q = [...root.n.values()];
  for (const x of q) x.f = root;
  while (q.length) { const x = q.shift(); for (const [k, y] of x.n) { let f = x.f; while (f && !f.n.has(k)) f = f.f; y.f = f ? f.n.get(k) : root; q.push(y); } }
  return root;
}
const BEAM = 4, PLUS = 2;                                                     // 함께 견줄 후보 수, 용어의 글조각 하나에 더할 점수(1 이면 용어를 덜 잡고, 2.5 부터는 다른 말도 용어로 듣는다)
class Ear {
  constructor(ort, enc, dec, join, tok, M = KROKO) {
    Object.assign(this, { ort, enc, dec, join, tok, M });
    this.head = tok.map(t => t[0] === '▁' || /^[,.?!:;]$/.test(t));            // 이 글조각이 오면 앞 낱말이 끝난 것
    this.root = termTree([], tok); this.seen = new Map(); this.reset();
  }
  // 이번 듣기에서 귀 기울일 용어
  terms(words) { const k = (words || []).join('|'); if (k !== this.tkey) { this.tkey = k; this.root = termTree(words, this.tok); } }
  reset() {
    const { ort, M } = this, z = d => new ort.Tensor('float32', new Float32Array(d.reduce((a, b) => a * b, 1)), d);
    this.st = {};
    for (let i = 0, k = 0; i < M.layers.length; i++) for (let j = 0; j < M.layers[i]; j++, k++) {
      const L = M.left[i], e = M.dims[i], h = M.heads[i];
      Object.assign(this.st, { ['cached_key_' + k]: z([L, 1, M.q[i] * h]), ['cached_nonlin_attn_' + k]: z([1, 1, L, e * 3 / 4]), ['cached_val1_' + k]: z([L, 1, M.v[i] * h]), ['cached_val2_' + k]: z([L, 1, M.v[i] * h]),
        ['cached_conv1_' + k]: z([1, e, M.cnn[i] >> 1]), ['cached_conv2_' + k]: z([1, e, M.cnn[i] >> 1]) });
    }
    this.st.embed_states = z([1, 128, 3, 19]); this.st.processed_lens = new ort.Tensor('int64', new BigInt64Array(1), [1]);
    this.feat = new Float32Array(MEL * 512); this.nf = 0; this.done = 0;       // 만든 특징 틀 수, 알아듣기를 마친 틀 수
    this.db = new Float32Array(512); this.loud = []; this.up = 0;              // 틀마다 크기(dB), 앞 묶음들의 큰 소리, 지금 키우는 정도
    this.pcm = new Float32Array(0); this.pos = 0;                              // 아직 쓰는 소리와 그 첫 자리
    this.hyps = [{ a: -1, b: 0, p: 0, out: [], key: '', node: this.root, base: 0 }];      // 후보: a·b 앞의 두 글조각, p 점수, out 이 묶음에서 고른 글조각, node·base 용어 나무의 자리와 점수를 굳힌 깊이
  }
  push(x) {
    const n = new Float32Array(this.pcm.length + x.length);
    n.set(this.pcm); n.set(x, this.pcm.length); this.pcm = n;
    const end = this.pos + n.length;
    for (;;) {
      const s = this.nf * HOP - 120;                                           // 틀 하나는 25ms, 10ms 마다(가운데 맞춤, 맨 앞은 거울처럼 접는다)
      if (s + WIN > end) break;
      const X = Fbank.x;
      let sum = 0, sq = 0;
      for (let i = 0; i < WIN; i++) { const k = s + i, v = n[(k < 0 ? -k - 1 : k) - this.pos]; X[i] = v * PRE; sum += v; sq += v * v; }
      const j = this.nf - this.done, o = j * MEL;
      if (o + MEL > this.feat.length) { const g = new Float32Array(this.feat.length * 2); g.set(this.feat); this.feat = g; }
      if (j >= this.db.length) { const g = new Float32Array(this.db.length * 2); g.set(this.db); this.db = g; }
      this.db[j] = 10 * Math.log10(Math.max(sq / WIN - (sum / WIN) * (sum / WIN), 1e-12));
      Fbank.frame(this.feat, o); this.nf++;
    }
    const keep = Math.max(0, this.nf * HOP - 120);
    if (keep > this.pos) { this.pcm = this.pcm.slice(keep - this.pos); this.pos = keep; }
  }
  ready() { return this.nf - this.done > this.M.T; }
  // 이 묶음을 얼마나 키울지: 말이 들었으면 가장 큰 축의 틀(위 10%)을 LOUD 에 맞춘다. 앞의 두 묶음도 함께 보아 낱말마다 출렁이지 않게
  level() {
    const T = this.M.T, a = Float32Array.from(this.db.subarray(0, T)).sort(), hi = a[Math.floor(T * 0.9)];
    if (hi - a[Math.floor(T * 0.1)] >= SPEECH) { this.loud.push(hi); if (this.loud.length > 3) this.loud.shift(); this.up = Math.max(0, Math.min(UP_MAX, LOUD - Math.max(...this.loud))); }
    return this.up;
  }
  async step() {
    const { ort, M } = this, base = this.done, f = this.feat.slice(0, M.T * MEL), g = this.level() * Math.LN10 / 10 - PRE_LOG;
    for (let i = 0; i < f.length; i++) f[i] = Math.max(f[i] + g, FLOOR);
    const x = new ort.Tensor('float32', f, [1, M.T, MEL]), o = await this.enc.run({ x, ...this.st }), st = {};
    for (const k in this.st) st[k] = o['new_' + k];
    this.st = st;
    this.feat.copyWithin(0, M.shift * MEL, (this.nf - this.done) * MEL); this.db.copyWithin(0, M.shift, this.nf - this.done); this.done += M.shift;
    return this.pick(o.encoder_out.data, o.encoder_out.dims[1], o.encoder_out.dims[2], base);
  }
  // 앞의 두 글조각(a, b) 뒤에 무엇이 올 법한지(디코더). 같은 것을 거듭 묻지 않게 담아 둔다
  async after(hyps) {
    const { ort, seen } = this, id = h => h.a * 4096 + h.b, need = [];
    if (seen.size > 600) seen.clear();
    for (const h of hyps) if (!seen.has(id(h)) && !need.some(x => id(x) === id(h))) need.push(h);
    if (need.length) {
      const r = (await this.dec.run({ y: new ort.Tensor('int64', BigInt64Array.from(need.flatMap(h => [BigInt(h.a), BigInt(h.b)])), [need.length, 2]) })).decoder_out.data, D = r.length / need.length;
      need.forEach((h, i) => seen.set(id(h), r.slice(i * D, i * D + D)));
    }
    return hyps.map(h => seen.get(id(h)));
  }
  // 용어 점수: 글조각 k 를 더하면 점수가 얼마나 바뀌는지와 다음 자리. 용어를 따라가는 동안 더한 점수는, 낱말이 용어로 온전히 끝나면 굳히고 어긋나면 도로 뺀다
  lean(h, k) {
    const { node } = h, base = node.end && this.head[k] ? node.d : h.base, go = node.n.get(k);
    if (go) return { d: PLUS, node: go, base };
    let t = node.f;
    while (t && !t.n.has(k)) t = t.f;
    const to = t ? t.n.get(k) : this.root;
    return { d: (to.d - (node.d - base)) * PLUS, node: to, base: 0 };
  }
  async pick(E, n, D, base) {
    const { ort, root } = this;
    for (let t = 0; t < n; t++) {
      const H = this.hyps, N = H.length, ds = await this.after(H), F = ds[0].length, eo = new Float32Array(N * D), dd = new Float32Array(N * F), list = [];
      for (let i = 0; i < N; i++) { eo.set(E.subarray(t * D, t * D + D), i * D); dd.set(ds[i], i * F); }
      const L = (await this.join.run({ encoder_out: new ort.Tensor('float32', eo, [N, D]), decoder_out: new ort.Tensor('float32', dd, [N, F]) })).logit.data, V = L.length / N;
      H.forEach((h, i) => {
        const o = i * V;
        let top = -Infinity, sum = 0;
        for (let v = 0; v < V; v++) if (L[o + v] > top) top = L[o + v];
        for (let v = 0; v < V; v++) sum += Math.exp(L[o + v] - top);
        const z = top + Math.log(sum);
        for (let v = 0; v < V; v++) {
          const p = L[o + v] - z;
          if (p < -9 && !(p > -12 && (h.node.n.has(v) || root.n.has(v)))) continue;      // 가망 없는 것은 보지 않는다
          if (v === 0 || v === 2) list.push({ h, k: -1, p: h.p + p }); else { const x = this.lean(h, v); list.push({ h, k: v, p: h.p + p + x.d, node: x.node, base: x.base }); }
        }
      });
      list.sort((x, y) => y.p - x.p);
      const next = new Map();
      for (const c of list) {
        const key = c.k < 0 ? c.h.key : c.h.key + ',' + c.k, had = next.get(key);
        if (had) { had.p = Math.max(had.p, c.p) + Math.log1p(Math.exp(-Math.abs(had.p - c.p))); continue; }      // 같은 글이 된 후보는 합친다
        if (next.size < BEAM) next.set(key, c.k < 0 ? { ...c.h, p: c.p } : { a: c.h.b, b: c.k, p: c.p, out: [...c.h.out, [c.k, (base + t * 4) / 100]], key, node: c.node, base: c.base });
      }
      this.hyps = [...next.values()].sort((x, y) => y.p - x.p);
    }
    const b = this.hyps[0], out = b.out;                                        // 묶음마다 가장 나은 것으로 정한다(한 번 준 글은 고치지 않는다)
    this.hyps = [{ ...b, p: 0, out: [], key: '' }];
    return out.map(([k, at]) => [this.M.low ? this.tok[k].toLowerCase() : this.tok[k], at]);
  }
}

let ear = null, busy = false;
const runs = [];                                                              // 듣는 차례: 맨 앞이 지금 적는 것
const later = () => new Promise(r => setTimeout(r));
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const mk = b => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const enc = await mk(k.enc), dec = await mk(k.dec), join = await mk(k.join);
  ear = new Ear(ort, enc, dec, join, new TextDecoder().decode(k.tok).split('\n').filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))), { ...KROKO, ...k.arch });
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function open(o) {
  const me = { gen: o.gen, port: o.port, words: o.words || [], q: [], got: 0, off: 0, end: false, dead: false, real: 0, ms: 0, heard: 0, vt: 0, v: 0, re: resampler(o.rate), fresh: true };
  runs.push(me);
  o.port.onmessage = e => {
    if (me.dead) { o.port.close(); return; }
    const d = e.data;
    if (d.skip) { me.q.push(d.skip / o.rate); pump(); return; }                  // 아주 조용했던 만큼 시각만 건너뛴다
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
    me.v = Math.max(me.v, Math.sqrt(s / (d.length / 4)));
    if (Date.now() - me.vt > 180) { me.vt = Date.now(); postMessage({ gen: me.gen, v: me.v }); me.v = 0; }
    const x = me.re(d);
    me.got += x.length; me.q.push(x); pump();
  };
}
async function pump() {
  if (busy || !ear) return;
  busy = true;
  try {
    while (runs.length) {
      const me = runs[0];
      if (me.dead) { runs.shift(); continue; }
      if (me.fresh) { ear.terms(me.words); ear.reset(); me.fresh = false; }
      while (me.q.length && !ear.ready()) { const x = me.q.shift(); if (typeof x === 'number') me.off += x; else ear.push(x); }
      if (!ear.ready()) {
        if (!me.end) break;
        if (!me.real) me.real = ear.nf;                                          // 끝: 마지막 소리까지 다 보도록 뒤에 조용한 소리를 붙인다
        if (ear.done >= me.real) { postMessage({ gen: me.gen, over: true }); me.dead = true; me.port.close(); continue; }
        ear.push(new Float32Array(RATE * 1.5));
        continue;
      }
      const t = performance.now(), w = await ear.step(), ms = performance.now() - t;
      me.ms += ms; me.heard += ear.M.shift / 100;
      const till = ear.done / 100;
      if (!me.dead) postMessage({ gen: me.gen, w: w.map(([p, at]) => [p, Math.round((at + me.off) * 100) / 100]), till: till + me.off, lag: Math.max(0, me.got / RATE - till - ear.M.T / 100), rtf: me.ms / 1000 / me.heard, up: Math.round(ear.up) });
      await later();                                                            // 그사이 온 소리와 말을 받는다
    }
  } catch (e) { postMessage({ fail: String((e && e.message) || e) }); }
  busy = false;
}
const runOf = gen => runs.find(r => r.gen === gen);
self.onmessage = e => {
  const m = e.data;
  if (m.kit) boot(m.kit).then(pump, x => postMessage({ fail: String((x && x.message) || x) }));
  if (m.open) { open(m.open); pump(); }
  if (m.end && runOf(m.end)) { runOf(m.end).end = true; pump(); }
  if (m.drop && runOf(m.drop)) { runOf(m.drop).dead = true; pump(); }
};
