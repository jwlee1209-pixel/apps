// 알아듣기 일꾼(앱 인식기): 소리(PCM)를 받아 중국어 글을 돌려준다. 따로 도는 일꾼이라 화면이 바쁘거나 가려져도 늦어지지 않는다
//  소리 → 16kHz 로 맞춤 → 말소리 구간 가리기(Silero VAD, 32ms 마다) → 구간마다 크기를 맞추고 kaldi 특징(fbank 80) → X-ASR Zipformer 변환기(중국어·영어, 문장 부호까지) → 글조각마다 들린 때
//  나란히 일본어의 nihongo/src/asr/ear-worker.js 와 일본어 통역의 tsuyaku/src/asr/ear-bias.js 를 한 파일로 옮겨 중국어 모형에 맞춘 것. 다른 점:
//   · 모형이 다르다: X-ASR-zh-en(Apache 2.0). 넣는 수의 꼴(int32), 글자가 아닌 번호(0 빈칸, 1 문장 끝), 글조각 앞의 ▁(한자에는 늘 붙는다), 문장 부호가 글조각으로 온다
//   · 같은 코드로 우리말 인식기(내 말)도 돌린다: kit.lang 이 ko 면 넣는 수의 꼴과 쉬는 소리의 글만 다르다
//   · 용어에 귀 기울이기가 처음부터 들어 있다: 말을 쉬어 굳힐 때만 후보 여덟을 견주고, 말하는 도중의 초벌은 후보 하나로 빨리 적는다
//  · 말하는 동안에는 구간의 처음부터 지금까지를 되풀이해 들어 초벌(고칠 수 있는 글)을 내고, 0.5초 쉬면 굳힌다. 굳힐 구간이 밀려 있으면 초벌은 쉰다 → 느린 기기에서도 굳은 글이 먼저다
//  · 떨어진 마이크는 소리가 아주 작게 들어온다 → 말소리의 크기를 늘 같게 맞춘다
//  받는 말  { kit: { lang zh|ko, ort, wasm, vad, enc, dec, join, tok } } 모형 싣기 · { open: { gen, rate, port, words 귀 기울일 말들 } } 듣기 시작(소리는 port 로) · { end: gen } 남은 소리까지 적고 끝 · { drop: gen } 바로 끝
//  보내는 말 { ready, ms } · { fail } · { gen, on } 말소리가 시작됨 · { gen, w: [[글조각, 초, 앞의 쉼(초)]…], fin 굳은 글인지, rest 쉬어서 굳었는지, on 말이 더 이어지는지, lag 밀린 초, rtf } · { gen, over }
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
// kaldi 처럼 소리 전체의 특징(25ms 창, 10ms 마다, 가운데 맞춤, 끝은 거울처럼 접는다) → { f, n 틀 수 }
function feats(x) {
  const N = x.length, n = Math.floor((N + HOP / 2) / HOP), f = new Float32Array(n * MEL), X = Fbank.x;
  for (let i = 0; i < n; i++) {
    const s = i * HOP - 120;
    if (s >= 0 && s + WIN <= N) X.set(x.subarray(s, s + WIN)); else for (let j = 0; j < WIN; j++) { const k = s + j; X[j] = x[k < 0 ? -k - 1 : k >= N ? 2 * N - 1 - k : k] || 0; }
    Fbank.frame(f, i * MEL);
  }
  return { f, n };
}
// 인식기 두 가지: zh 상대의 중국어(X-ASR-zh-en), ko 내 우리말(k2 Zipformer 한국어). type 넣는 번호의 꼴, first 글조각 번호가 여기서부터(그 앞은 빈칸·문장 끝·모르는 글자), hum 숨소리·부스럭거리는 소리에서 나오는 글(한두 글자와 부호)
const KIND = {
  zh: { type: 'int32', first: 2, ids: a => Int32Array.from(a), hum: /^(?:[▁\s]*[啊呃额唉哎哈呵嘶唔嗯哦噢]){0,2}[▁\s，。？！,.?!]*$/ },
  ko: { type: 'int64', first: 3, ids: a => BigInt64Array.from(a, BigInt), hum: /^(?:[▁\s]*[음으어아흠]){0,2}[▁\s,.?!]*$/ },
};
const VB = 512, VS = VB / RATE;      // 말소리를 가리는 한 칸(32ms)
// 끊는 기준(초). on·off 말소리로 보는 확률, sil 이만큼 쉬면 끊는다, soft 말이 길어지면 짧은 틈에서도 [이만큼 길면, 이만큼의 틈], hard 를 넘으면 뒤쪽 back 안에서 가장 조용한 곳에서, pre·post 앞뒤로 더 담는 소리, pad 앞뒤에 덧대는 조용한 소리
const CUT = { on: 0.5, off: 0.35, sil: 0.5, soft: [[9.5, 0.13], [7, 0.22], [3.5, 0.35]], hard: 12, back: 4, pre: 0.25, post: 0.2, pad: 0.3 };
const RMS_V = 0.08, RMS_A = 0.25, SPAN = 190;      // 말소리 크기(큰 쪽 5% 자리의 RMS)를 맞출 값: 가릴 때, 알아들을 때. SPAN 가릴 때 크기를 보는 칸 수(6초)
const vb = s => Math.round(s / VS);
function p95(r) { const s = Float32Array.from(r).sort(); return s.length ? s[Math.floor((s.length - 1) * 0.95)] : 0; }
function rmsOf(x, o = 0) { let s = 0; for (let i = 0; i < VB; i++) s += x[o + i] * x[o + i]; return Math.sqrt(s / VB); }

// 귀 기울이기: 인식기는 말(馬) 용어를 다른 말로 듣기도 한다(种公马 → 中公马). 그 자리의 용어를 알려 주면, 용어를 끝까지 따라가는 후보에 모두 all 점을 더하고(글자마다 low~top) 도중에 어긋나면 더했던 것을 도로 뺀다. top 을 6.5 로 올리면 여느 말까지 용어로 들으므로 올리지 말 것
const BIAS = { beam: 8, all: 10, low: 2.5, top: 5 };
function termTree(words, tok) {
  const id = new Map(tok.map((t, i) => [t.replace(/^▁/, ''), i])), node = d => ({ n: new Map(), d, s: 0, end: false, f: null }), root = node(0), q = [];
  for (const w of words) {
    const ks = [...w].map(c => id.get(c)), c = Math.min(BIAS.top, Math.max(BIAS.low, BIAS.all / ks.length));
    if (!ks.length || ks.includes(undefined)) continue;      // 인식기가 모르는 글자(骟·腱)가 든 말
    let t = root;
    for (const k of ks) { if (!t.n.has(k)) t.n.set(k, node(t.d + 1)); t = t.n.get(k); t.s = Math.max(t.s, c * t.d); }
    t.end = true;
  }
  for (const x of root.n.values()) { x.f = root; q.push(x); }
  while (q.length) { const x = q.shift(); for (const [k, y] of x.n) { let f = x.f; while (f && !f.n.has(k)) f = f.f; y.f = f ? f.n.get(k) : root; q.push(y); } }
  return root;
}
// 글자 k 를 더하면 점수가 얼마나 바뀌는지. 용어가 끝까지 나오면 굳히고, 어긋나면 더했던 것을 도로 뺀다
function lean(h, k, root) {
  const { node } = h, base = node.end ? node.s : h.base, go = node.n.get(k);
  if (go) return { d: go.s - node.s, node: go, base };
  let t = node.f;
  while (t && !t.n.has(k)) t = t.f;
  const to = t ? t.n.get(k) : root;
  return { d: to.s - (node.s - base), node: to, base: 0 };
}

class Ear {
  constructor(ort, S, tok, lang = 'zh') { Object.assign(this, { ort, S, tok, kind: KIND[lang], memo: new Map(), root: null, wide: false, keep: null, given: null }); this.reset(); }
  ints(a, dims) { return new this.ort.Tensor(this.kind.type, this.kind.ids(a), dims); }
  hum(w) { return this.kind.hum.test(w.join('')); }
  // 이번 듣기에서 귀 기울일 말들
  terms(words) { const t = words && words.length ? termTree(words, this.tok) : null; this.root = t && t.n.size ? t : null; }
  reset() {
    this.b = new Float32Array(RATE * 20); this.at = 0; this.n = 0;      // 아직 쓰는 소리, 첫 표본의 자리(늘 VB 의 배수), 담긴 표본 수
    this.p = []; this.p0 = 0; this.i = 0;                               // 칸마다 말소리일 확률, 그 첫 칸, 다음에 볼 칸
    this.r = []; this.gain = 1; this.tail = new Float32Array(64);       // 지난 칸들의 크기, 가릴 때 곱하는 값, 바로 앞 소리
    this.h = this.c = new this.ort.Tensor('float32', new Float32Array(128), [1, 1, 128]);
    this.st = -1; this.q = 0; this.voice = 0; this.last = 0;            // 지금 말소리 구간의 첫 칸(-1 말이 없음), 이어서 조용한 칸 수, 말소리가 난 마지막 칸의 끝, 앞 구간의 끝
    this.shut = []; this.seen = 0; this.draft = null; this.held = null;  // 닫힌 구간들, 초벌이 본 마지막 칸, 그 초벌, 초벌이 들은 소리와 인코더 값(굳힐 때 다시 쓴다)
  }
  push(x) {
    if (this.n + x.length > this.b.length) { const g = new Float32Array(Math.max(this.b.length * 2, this.n + x.length)); g.set(this.b.subarray(0, this.n)); this.b = g; }
    this.b.set(x, this.n); this.n += x.length;
  }
  end() { return Math.floor((this.at + this.n) / VB); }                  // 다 찬 칸의 수
  have() { return this.end() - (this.p0 + this.p.length); }              // 아직 가리지 않은 칸 수
  // 새 칸들을 가린다(한 번에 2초까지)
  async listen() {
    const from = this.p0 + this.p.length, n = Math.min(64, this.have()), W = 64 + VB, x = new Float32Array(n * W);
    for (let k = 0; k < n; k++) this.r.push(rmsOf(this.b, (from + k) * VB - this.at));
    if (this.r.length > SPAN) this.r.splice(0, this.r.length - SPAN);
    const g = Math.min(300, RMS_V / Math.max(p95(this.r), 1e-9));
    for (let k = 0; k < n; k++) {
      const o = (from + k) * VB - this.at;
      x.set(this.tail, k * W);
      for (let i = 0; i < VB; i++) x[k * W + 64 + i] = Math.max(-1, Math.min(1, this.b[o + i] * g));
      this.tail = x.slice(k * W + VB, k * W + W);
    }
    const o = await this.S.vad.run({ input: new this.ort.Tensor('float32', x, [n, W]), h: this.h, c: this.c });
    this.h = o.hn; this.c = o.cn; this.p.push(...o.speech_probs.data);
    this.scan();
  }
  // 확률을 보고 말소리 구간을 열고 닫는다
  scan() {
    const C = CUT;
    for (; this.i < this.p0 + this.p.length; this.i++) {
      const i = this.i, v = this.p[i - this.p0];
      if (this.st < 0) { if (v > C.on) this.begin(Math.max(this.last, i - vb(C.pre)), i + 1); continue; }
      this.q = v < C.off ? this.q + 1 : 0;
      if (!this.q) this.voice = i + 1;
      const len = (i - this.st) * VS, rest = this.q * VS >= C.sil;
      if (rest || C.soft.some(([l, s]) => len >= l && this.q * VS >= s)) { this.close(Math.min(i + 1, this.voice + vb(C.post)), rest); this.st = -1; } else if (len >= C.hard) {
        let k = i, low = 9;
        for (let j = this.st + vb(C.hard - C.back); j < i; j++) { const a = j - this.p0, m = this.p[a - 1] + this.p[a] + this.p[a + 1]; if (m < low) { low = m; k = j; } }
        const seen = this.voice;
        this.close(k, false); this.begin(k, seen);
      }
    }
    const keep = this.st >= 0 ? this.st : Math.max(this.last, this.i - vb(C.pre));      // 다 쓴 소리와 확률을 버린다(닫힌 구간의 소리는 떼어 두었다)
    if (keep - this.p0 > 200) { const k = keep * VB - this.at; this.b.copyWithin(0, k, this.n); this.n -= k; this.at += k; this.p.splice(0, keep - this.p0); this.p0 = keep; }
  }
  begin(a, voice) { this.st = a; this.q = 0; this.voice = voice; this.seen = a + vb(CUT.pre); this.draft = null; }
  close(e, rest) {
    const a = this.st, done = this.draft && this.seen >= Math.min(e, this.voice + vb(0.12)) && e >= this.voice;      // 마지막 초벌이 말끝까지 들었으면 그 글을(귀 기울일 말이 있으면 그 인코더 값을) 그대로 굳힌다
    this.shut.push({ a, e, rest, w: done ? this.draft : null, held: done && this.held && this.held.a === a ? this.held : null, x: done ? null : this.b.slice(a * VB - this.at, e * VB - this.at), p: this.p.slice(a - this.p0, e - this.p0) });
    this.last = e; this.draft = this.held = null;
  }
  // 지금까지의 말(초벌)을 한 번 더 들을 때인지. need 새 소리가 이만큼(초)은 와야
  due(need) {
    if (this.st < 0 || this.shut.length) return false;
    const e = this.p0 + this.p.length;
    return (e - this.seen) * VS >= need || this.q * VS >= 0.2 && this.seen < this.voice + vb(0.12) && e >= this.voice + vb(0.12);      // 말이 멎는 듯하면 바로
  }
  async sketch() {
    const a = this.st, e = this.p0 + this.p.length, x = this.b.slice(a * VB - this.at, e * VB - this.at), p = this.p.slice(a - this.p0, e - this.p0), held = this.root ? { a, x, p, e: null } : null;
    this.keep = held;
    const w = await this.read(x, p, a * VS);
    this.keep = null;
    if (this.st === a) { this.seen = e; this.draft = w; this.held = held; }
    return w;
  }
  // 닫힌 구간을 굳힌다. 귀 기울일 말이 있으면 후보 여덟로, 초벌이 말끝까지 들었으면 그 인코더 값으로(소리를 다시 듣지 않는다)
  async settle(s) {
    if (!this.root) return s.w || this.read(s.x, s.p, s.a * VS);
    this.wide = true;
    try {
      if (!s.w) return await this.read(s.x, s.p, s.a * VS);
      if (!s.held || !s.held.e) return s.w;
      this.given = s.held.e;
      return await this.read(s.held.x, s.held.p, s.a * VS);
    } finally { this.wide = false; this.given = null; }
  }
  // 말소리 한 구간 → [[글자, 초, 앞의 쉼]…]
  async read(x, p, t0) {
    const w = await this.mend(x, p, await this.hear(x), 0);
    const gaps = [];
    for (let i = 0, a = -1; i <= p.length; i++) if (i < p.length && p[i] < CUT.off) { if (a < 0) a = i; } else if (a >= 0) { if (a > 0 && i < p.length && (i - a) * VS >= 0.2) gaps.push([a * VS, i * VS]); a = -1; }
    let g = 0;                                                          // 쉰 뒤의 첫 글자는 쉼이 시작되는 무렵에 찍힌다(참 글의 부호 자리와 견주어 맞춘 값)
    return w.map(([k, t], j) => { let rest = 0; for (; j && g < gaps.length && t >= gaps[g][0] - 0.12; g++) rest = Math.max(rest, gaps[g][1] - gaps[g][0]); return [this.tok[k], Math.round((t0 + t) * 100) / 100, Math.round(rest * 100) / 100]; });
  }
  async hear(x) {
    const e = this.given || await this.encode(x);
    this.given = null;
    if (this.keep) { this.keep.e = e; this.keep = null; }      // 초벌의 첫 듣기(구간 전체)에서 인코더가 낸 값을 담아 둔다
    return this.wide && this.root ? this.beam(e, this.root) : this.greedy(e);
  }
  // 소리 → 인코더가 낸 값(40ms 틀마다)
  async encode(x) {
    const { ort, S } = this, pad = Math.round(CUT.pad * RATE), y = new Float32Array(x.length + pad * 2), r = [];
    for (let o = 0; o + VB <= x.length; o += VB) r.push(rmsOf(x, o));
    const g = Math.min(1000, RMS_A / Math.max(p95(r), 1e-9));
    for (let i = 0; i < x.length; i++) y[pad + i] = Math.max(-1, Math.min(1, x[i] * g));
    const { f, n } = feats(y), o = await S.enc.run({ x: new ort.Tensor('float32', f, [1, n, MEL]), x_lens: this.ints([n], [1]) });
    return { E: o.encoder_out.data, T: o.encoder_out.dims[1], D: o.encoder_out.dims[2] };
  }
  // 후보 하나로: 같은 앞말로 여러 틀을 한꺼번에 견주고, 글조각이 나오면 앞말을 바꿔 그다음 틀부터
  async greedy({ E, T, D }) {
    const { ort, S } = this, FIRST = this.kind.first, out = [];
    let ctx = [-1, 0], t = 0;
    while (t < T) {
      const m = Math.min(16, T - t), d = await this.pre(ctx), l = (await S.join.run({ encoder_out: new ort.Tensor('float32', E.slice(t * D, (t + m) * D), [m, D]), decoder_out: d.many(m) })).logit.data, V = l.length / m;
      let k = 0, b = 0;
      for (; k < m; k++) { b = 0; for (let i = 1, q = k * V; i < V; i++) if (l[q + i] > l[q + b]) b = i; if (b >= FIRST) break; }
      t += k;
      if (k === m) continue;
      out.push([b, Math.max(0, t * 0.04 - CUT.pad)]); ctx = [ctx[1], b];
      t++;
    }
    return out;
  }
  // 후보 여덟을 함께 견주며, 용어를 따라가는 후보에 점수를 더한다
  async beam({ E, T, D }, root) {
    const { ort, S } = this, FIRST = this.kind.first, seen = new Map(), id = h => h.a + ',' + h.b;
    let H = [{ a: -1, b: 0, p: 0, out: [], key: '', node: root, base: 0 }];
    for (let t = 0; t < T; t++) {
      const N = H.length, need = [...new Map(H.filter(h => !seen.has(id(h))).map(h => [id(h), h])).values()];
      if (need.length) { const d = (await S.dec.run({ y: this.ints(need.flatMap(h => [h.a, h.b]), [need.length, 2]) })).decoder_out.data, F = d.length / need.length; need.forEach((h, i) => seen.set(id(h), d.slice(i * F, i * F + F))); }
      const ds = H.map(h => seen.get(id(h))), F = ds[0].length, eo = new Float32Array(N * D), dd = new Float32Array(N * F), list = [], next = new Map();
      for (let i = 0; i < N; i++) { eo.set(E.subarray(t * D, t * D + D), i * D); dd.set(ds[i], i * F); }
      const L = (await S.join.run({ encoder_out: new ort.Tensor('float32', eo, [N, D]), decoder_out: new ort.Tensor('float32', dd, [N, F]) })).logit.data, V = L.length / N;
      H.forEach((h, i) => {
        let top = -Infinity, sum = 0;
        for (let v = i * V; v < i * V + V; v++) if (L[v] > top) top = L[v];
        for (let v = i * V; v < i * V + V; v++) sum += Math.exp(L[v] - top);
        const z = top + Math.log(sum);
        for (let v = 0; v < V; v++) {
          if (v && v < FIRST) continue;
          const p = L[i * V + v] - z;
          if (p < -9 && !(p > -13 && (h.node.n.has(v) || root.n.has(v)))) continue;
          if (!v) list.push({ h, k: 0, p: h.p + p }); else { const e = lean(h, v, root); list.push({ h, k: v, p: h.p + p + e.d, node: e.node, base: e.base }); }
        }
      });
      for (const c of list.sort((a, b) => b.p - a.p)) {
        const key = c.k ? c.h.key + ',' + c.k : c.h.key, had = next.get(key);
        if (had) had.p = Math.max(had.p, c.p) + Math.log1p(Math.exp(-Math.abs(had.p - c.p)));      // 같은 글이 된 후보는 합친다
        else if (next.size < BIAS.beam) next.set(key, c.k ? { a: c.h.b, b: c.k, p: c.p, out: [...c.h.out, [c.k, Math.max(0, t * 0.04 - CUT.pad)]], key, node: c.node, base: c.base } : { ...c.h, p: c.p });
      }
      H = [...next.values()].sort((a, b) => b.p - a.p);
    }
    for (const h of H) if (!h.node.end) h.p -= h.node.s - h.base;      // 덜 끝난 용어에 준 점수는 뺀다
    return H.sort((a, b) => b.p - a.p)[0].out;
  }
  // 앞 두 글자의 자리값(되풀이되므로 외워 둔다)
  async pre(ctx) {
    const key = ctx.join(), had = this.memo.get(key);
    if (had) return had;
    const v = (await this.S.dec.run({ y: this.ints(ctx, [1, 2]) })).decoder_out.data.slice(), made = {}, d = {
      many: n => made[n] || (made[n] = (() => { const a = new Float32Array(v.length * n); for (let i = 0; i < n; i++) a.set(v, i * v.length); return new this.ort.Tensor('float32', a, [n, v.length]); })()) };
    if (this.memo.size > 600) this.memo.clear();
    this.memo.set(key, d);
    return d;
  }
  // 모형이 건너뛴 말을 찾아 다시 듣는다. 두 문장이 한 구간에 들면 어느 한쪽을 통째로 빠뜨리기도 하기 때문이다
  //  ① 쉼으로 나뉜 말도막 가운데 글자가 거의 없는 것이 있으면 그 쉼에서 잘라 양쪽을 따로 듣는다(글자가 찍힌 때도 어긋나 있으므로 끼워 넣지 않는다)
  //  ② 쉼 없이 이어지는 말에서 1초 넘게 글자가 없으면 그 대목만 따로 듣는다. 첫 글자는 늘 맨 앞에 찍히므로 둘째 글자와의 사이도 본다
  async mend(x, p, w, deep) {
    if (deep > 2 || p.length * VS < 1) return w;
    const isl = [], again = async (from, to, i, j) => { const y = x.slice(from, to), q = p.slice(i, j); return (await this.mend(y, q, await this.hear(y), deep + 1)).map(([k, t]) => [k, t + from / RATE]); };
    for (let i = 0, still = 99; i < p.length; i++) { if (p[i] > 0.5) { if (still * VS >= 0.2) isl.push([i, i + 1, 0]); const L = isl[isl.length - 1]; L[1] = i + 1; L[2] += VS; still = 0; } else still++; }
    for (let k = 0; k < isl.length; k++) {
      const [a, b, talk] = isl[k], near = k ? [isl[k - 1][1], a] : isl.length > 1 ? [b, isl[1][0]] : null;
      if (!near || talk < 0.3 || w.filter(([, t]) => t >= a * VS - 0.3 && t < b * VS + 0.12).length >= Math.max(1, Math.floor(talk))) continue;
      const c = (near[0] + near[1]) >> 1, L = await again(0, c * VB, 0, c), R = await again(c * VB, x.length, c, p.length), hum = v => this.hum(v.map(([i]) => this.tok[i]));
      return [...(hum(L) ? [] : L), ...(hum(R) ? [] : R)];
    }
    const T = x.length / RATE, talk = (a, b) => { let n = 0; for (let i = Math.max(0, Math.floor(a / VS)); i < Math.min(p.length, Math.floor(b / VS)); i++) if (p[i] > 0.5) n++; return n * VS; }, holes = [];
    if (!w.length) { const h = p.length >> 1; return !deep && T > 2.5 && talk(0, T) > 1 ? [...await again(0, h * VB, 0, h), ...await again(h * VB, x.length, h, p.length)] : w; }
    if (w.length > 1 && talk(0.3, w[1][1]) > 1) holes.push([0, w[1][1], 1]);
    for (let i = 1; i < w.length - 1; i++) if (w[i + 1][1] - w[i][1] > 1 && talk(w[i][1] + 0.3, w[i + 1][1]) > 1) holes.push([w[i][1] + 0.15, w[i + 1][1], i + 1]);
    if (T - w[w.length - 1][1] > 1 && talk(w[w.length - 1][1] + 0.4, T) > 1) holes.push([w[w.length - 1][1] + 0.15, T, w.length]);
    for (const [a, b, i] of holes.reverse()) {
      const e = b < T ? b - 0.12 : T;
      if (e - a < 0.8) continue;
      const more = await again(Math.floor(a * RATE), Math.floor(e * RATE), Math.floor(a / VS), Math.floor(e / VS));
      w = a ? [...w.slice(0, i), ...more, ...w.slice(i)] : more.length > 1 ? [...more, ...w] : w;
    }
    return w;
  }
}

let ear = null, run = null, busy = false;
const later = () => new Promise(r => setTimeout(r));
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const S = {};
  for (const n of ['vad', 'dec', 'join', 'enc']) { S[n] = await ort.InferenceSession.create(new Uint8Array(k[n]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); k[n] = null; }
  ear = new Ear(ort, S, new TextDecoder().decode(k.tok).split('\n').filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))), k.lang);
  await ear.hear(new Float32Array(RATE));                                // 미리 한 번 돌려 두면 첫마디부터 제 빠르기로 듣는다
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function open(o) {
  const me = run = { gen: o.gen, words: o.words || [], q: [], off: 0, end: false, ms: 0, sec: 0, rtf: 0, at: 0, took: 0, re: resampler(o.rate), fresh: true };
  o.port.onmessage = e => {
    if (run !== me) { o.port.close(); return; }
    const d = e.data;
    me.q.push(d.skip ? d.skip / o.rate : me.re(d));                      // 소리가 아예 없던 만큼은 시각만 건너뛴다
    pump();
  };
}
const TAIL = 0.3;                    // 말하는 도중의 맨 끝 글자는 짐작이라 자주 바뀐다 → 끝에서 이만큼(초)은 초벌에 보이지 않는다
const MORE = 0.45, SLACK = 0.7;      // 초벌은 새 소리가 이만큼(초)은 왔을 때, 그리고 앞 초벌에 걸린 시간의 SLACK 배는 쉬고(늘 온 힘으로 돌면 휴대폰이 뜨거워진다)
const COST = 1.6;                    // 한 번 듣는 데 이만큼(초) 넘게 걸릴 만큼 긴 말의 초벌은 내지 않는다(느린 기기에서 굳은 글이 늦어진다). 말이 멎는 듯할 때 듣는 것은 그대로 굳은 글이 되므로 한다
async function pump() {
  if (busy || !ear) return;
  busy = true;
  try {
    while (run) {
      const me = run;
      if (me.fresh) { ear.terms(me.words); ear.reset(); me.fresh = false; }
      while (me.q.length && ear.have() < 64) {
        const x = me.q.shift();
        if (typeof x !== 'number') { ear.push(x); continue; }
        if (ear.have() > 0) { me.q.unshift(x); break; }                  // 앞의 소리부터 다 가리고
        if (ear.st < 0 && !ear.shut.length) { me.off += x; continue; }
        ear.push(new Float32Array(Math.round(Math.min(1, x) * RATE)));   // 하던 말이 있으면 조용한 소리 1초로 끊고 나머지는 시각만
        if (x > 1) me.q.unshift(x - 1);
      }
      if (ear.have() > 0) { await ear.listen(); if (run !== me) continue; if (ear.st >= 0 && ear.st !== me.talk) { me.talk = ear.st; postMessage({ gen: me.gen, on: true }); } if (me.q.length || ear.have() > 0) { await later(); if (!ear.shut.length) continue; } }
      const s = ear.shut[0], t = performance.now(), wait = () => { let n = 0; for (const x of me.q) n += typeof x === 'number' ? x * RATE : x.length; return n / RATE; };
      if (s) {
        const w = await ear.settle(s);
        ear.shut.shift();
        if (!s.w) spent(me, t, (s.e - s.a) * VS);
        if (run === me) say(me, w, true, s.rest, (ear.end() - s.e) * VS + wait() - 0.5);
        s.w = s.x = null;
      } else if (me.end && !me.q.length) {
        if (ear.st >= 0) { ear.close(ear.p0 + ear.p.length, true); ear.st = -1; continue; }      // 끝: 하던 말까지 적는다
        if (run === me) run = null; postMessage({ gen: me.gen, over: true }); setTimeout(openNext, 0);
      } else if (!me.end && ear.due(MORE)) {
        const rest = me.at + me.took * SLACK - t;
        if (rest > 15) { if (!me.nap) me.nap = setTimeout(() => { me.nap = 0; pump(); }, rest); break; }
        if (ear.q * VS < 0.2 && me.rtf * (ear.p0 + ear.p.length - ear.st) * VS > COST) break;
        const end = (ear.p0 + ear.p.length) * VS, w = await ear.sketch();
        spent(me, t, end - ear.st * VS); me.at = performance.now(); me.took = me.at - t;
        if (run === me) say(me, ear.q * VS >= 0.2 ? w : w.filter(x => x[1] <= end - TAIL), false, false, 0);
      } else break;
      await later();                                                    // 그사이 온 소리와 말을 받는다
    }
  } catch (e) { postMessage({ fail: String((e && e.message) || e) }); }
  busy = false;
}
function spent(me, t, sec) { me.ms += performance.now() - t; me.sec += sec; if (me.sec > 60) { me.ms /= 2; me.sec /= 2; } me.rtf = me.ms / 1000 / me.sec; }
function say(me, w, fin, rest, lag) { if (ear.hum(w.map(x => x[0]))) w = []; postMessage({ gen: me.gen, w: w.map(([c, at, r]) => [c, Math.round((at + me.off) * 100) / 100, r]), fin, rest, on: ear.st >= 0 || ear.shut.length > 0, lag: Math.max(0, lag), rtf: me.rtf }); }
// 듣기를 여는 차례: 앞 듣기가 끝난 뒤(end)에도 남은 소리를 적고 있으면 새 듣기는 그것이 끝날 때(over·drop) 연다(그동안의 소리는 port 에 쌓여 있다)
let closing = 0;
const line = [];
function openNext() { if (!line.length || run && run.gen === closing) return; const o = line.shift(); open(o); pump(); }
self.onmessage = e => {
  const m = e.data;
  if (m.kit) boot(m.kit).then(pump, x => postMessage({ fail: String((x && x.message) || x) }));
  if (m.open) { line.push(m.open); openNext(); }
  if (m.end) {
    closing = m.end;
    const k = line.findIndex(o => o.gen === m.end);
    if (k >= 0) { line.splice(k, 1)[0].port.close(); postMessage({ gen: m.end, over: true }); setTimeout(openNext, 0); }      // 열기도 전에 끝낸 것
    else if (run && run.gen === m.end) { const me = run; setTimeout(() => { me.end = true; pump(); }, 250); }                  // 다른 길(port)로 오는 마지막 소리까지 기다린다
  }
  if (m.drop) { const k = line.findIndex(o => o.gen === m.drop); if (k >= 0) line.splice(k, 1); if (run && run.gen === m.drop) run = null; openNext(); }
};
