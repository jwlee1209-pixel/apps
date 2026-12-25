// 알아듣기 일꾼(앱 안 인식기): 소리(PCM)를 받아 글조각을 돌려준다. 따로 도는 일꾼이라 화면이 바쁘거나 가려져도 늦어지지 않는다
//  소리 → 16kHz 로 맞춤 → kaldi 특징(fbank 80) → 스트리밍 Zipformer 변환기(Kroko, 1.28초 단위) → 글조각(뒤에서 고치지 않는다)
//  받는 말  { kit: { ort, wasm, enc, dec, join, tok } } 모형 싣기 · { open: { gen, rate, port } } 듣기 시작(소리는 port 로) · { end: gen } 남은 소리까지 적고 끝
//  보내는 말 { ready, ms } · { fail } · { gen, w: [[글조각, 초]…], till 어디까지 들었나(초), lag 밀린 초, rtf } · { gen, v 소리 크기 } · { gen, over }
const RATE = 16000, WIN = 400, HOP = 160, NFFT = 512, MEL = 80;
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
// 모형의 짜임(encoder.onnx 에 적힌 값): 한 번에 특징 141틀을 보고 128틀(1.28초)씩 나아간다
const KROKO = { T: 141, shift: 128, layers: [2, 2, 3, 4, 3, 2], dims: [192, 256, 384, 512, 384, 256], cnn: [31, 31, 15, 15, 15, 31], left: [256, 128, 64, 32, 64, 128], q: [32, 32, 32, 32, 32, 32], v: [12, 12, 12, 12, 12, 12], heads: [4, 4, 4, 8, 4, 4] };
class Ear {
  constructor(ort, enc, dec, join, tok, M = KROKO) { Object.assign(this, { ort, enc, dec, join, tok, M }); this.reset(); }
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
    this.pcm = new Float32Array(0); this.pos = 0;                              // 아직 쓰는 소리와 그 첫 자리
    this.ctx = [-1n, 0n]; this.dout = null;
  }
  push(x) {
    const n = new Float32Array(this.pcm.length + x.length);
    n.set(this.pcm); n.set(x, this.pcm.length); this.pcm = n;
    const end = this.pos + n.length;
    for (;;) {
      const s = this.nf * HOP - 120;                                           // 틀 하나는 25ms, 10ms 마다(가운데 맞춤, 맨 앞은 거울처럼 접는다)
      if (s + WIN > end) break;
      const X = Fbank.x;
      for (let i = 0; i < WIN; i++) { const k = s + i; X[i] = n[(k < 0 ? -k - 1 : k) - this.pos]; }
      const o = (this.nf - this.done) * MEL;
      if (o + MEL > this.feat.length) { const g = new Float32Array(this.feat.length * 2); g.set(this.feat); this.feat = g; }
      Fbank.frame(this.feat, o); this.nf++;
    }
    const keep = Math.max(0, this.nf * HOP - 120);
    if (keep > this.pos) { this.pcm = this.pcm.slice(keep - this.pos); this.pos = keep; }
  }
  ready() { return this.nf - this.done > this.M.T; }
  async step() {
    const { ort, M } = this, base = this.done, x = new ort.Tensor('float32', this.feat.slice(0, M.T * MEL), [1, M.T, MEL]), o = await this.enc.run({ x, ...this.st }), st = {};
    for (const k in this.st) st[k] = o['new_' + k];
    this.st = st;
    this.feat.copyWithin(0, M.shift * MEL, (this.nf - this.done) * MEL); this.done += M.shift;
    const E = o.encoder_out.data, [, n, D] = o.encoder_out.dims, out = [];
    for (let t = 0; t < n; t++) {
      if (!this.dout) this.dout = (await this.dec.run({ y: new ort.Tensor('int64', BigInt64Array.from(this.ctx), [1, 2]) })).decoder_out;
      const l = (await this.join.run({ encoder_out: new ort.Tensor('float32', E.slice(t * D, t * D + D), [1, D]), decoder_out: this.dout })).logit.data;
      let b = 0;
      for (let i = 1; i < l.length; i++) if (l[i] > l[b]) b = i;
      if (b !== 0 && b !== 2) { this.ctx = [this.ctx[1], BigInt(b)]; this.dout = null; out.push([this.tok[b], (base + t * 4) / 100]); }
    }
    return out;
  }
}

let ear = null, run = null, busy = false;
const later = () => new Promise(r => setTimeout(r));
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const mk = b => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const enc = await mk(k.enc), dec = await mk(k.dec), join = await mk(k.join);
  ear = new Ear(ort, enc, dec, join, new TextDecoder().decode(k.tok).split('\n').filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))));
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function open(o) {
  const me = run = { gen: o.gen, q: [], got: 0, off: 0, end: false, real: 0, ms: 0, heard: 0, vt: 0, v: 0, re: resampler(o.rate), fresh: true };
  o.port.onmessage = e => {
    if (run !== me) { o.port.close(); return; }
    const d = e.data;
    if (d.skip) { me.q.push(d.skip / o.rate); pump(); return; }                  // 탭이 조용했던 만큼 시각만 건너뛴다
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
    while (run) {
      const me = run;
      if (me.fresh) { ear.reset(); me.fresh = false; }
      while (me.q.length && !ear.ready()) { const x = me.q.shift(); if (typeof x === 'number') me.off += x; else ear.push(x); }
      if (!ear.ready()) {
        if (!me.end) break;
        if (!me.real) me.real = ear.nf;                                          // 끝: 마지막 소리까지 다 보도록 뒤에 조용한 소리를 붙인다
        if (ear.done >= me.real) { postMessage({ gen: me.gen, over: true }); if (run === me) run = null; break; }
        ear.push(new Float32Array(RATE * 1.5));
        continue;
      }
      const t = performance.now(), w = await ear.step(), ms = performance.now() - t;
      me.ms += ms; me.heard += 1.28;
      const till = ear.done / 100;
      if (run === me) postMessage({ gen: me.gen, w: w.map(([p, at]) => [p, Math.round((at + me.off) * 100) / 100]), till: till + me.off, lag: Math.max(0, me.got / RATE - till - 1.41), rtf: me.ms / 1000 / me.heard });
      await later();                                                            // 그사이 온 소리와 말을 받는다
    }
  } catch (e) { postMessage({ fail: String((e && e.message) || e) }); }
  busy = false;
}
self.onmessage = e => {
  const m = e.data;
  if (m.kit) boot(m.kit).then(pump, x => postMessage({ fail: String((x && x.message) || x) }));
  if (m.open) { open(m.open); pump(); }
  if (m.end && run && run.gen === m.end) { run.end = true; pump(); }
  if (m.drop && run && run.gen === m.drop) run = null;
};
