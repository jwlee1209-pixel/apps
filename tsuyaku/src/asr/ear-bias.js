// ───────────────────────── 귀 기울이기: 나란히 일본어의 알아듣기 일꾼(nihongo/src/asr/ear-worker.js) 뒤에 붙인다 ─────────────────────────
// 인식기는 방송 말로 배운 것이라 말 용어를 다른 말로 듣는다(産駒 → 三区, 主取り → 蒸し鶏). 그 자리의 용어를 알려 주면 그쪽에 점수를 더해 듣는다
//  · 말하는 도중의 초벌은 전처럼 후보 하나로 빨리 적고, 말을 쉬어 굳힐 때만 후보 여덟을 함께 견준다. 마지막 초벌이 말끝까지 들었으면 인코더가 낸 값을 그대로 써서 소리를 다시 듣지 않는다
//  · 용어를 끝까지 따라가면 모두 ALL 점을 더하고(글자마다 LOW~TOP), 도중에 어긋나면 더했던 것을 도로 뺀다. TOP 을 6.5 로 올리면 여느 말까지 용어로 들으므로 올리지 말 것
//  · 시험(지어낸 목소리, tools/hear.js): 말 이야기에서 꼭 들어야 할 말을 맞게 들은 몫이 열에 여섯 → 여덟, 여느 말은 그대로
//  받는 말에 { open: { …, words 귀 기울일 말들 } } 이 더해진다. 앞 듣기의 남은 소리를 다 적기 전에 새 듣기를 열면 차례를 기다린다(소리는 port 에 쌓여 있다)
const BIAS = { beam: 8, all: 10, low: 2.5, top: 5 };
let WORDS = [], WORDS_NO = 0;
function termTree(words, tok) {
  const id = new Map(tok.map((t, i) => [t, i])), node = d => ({ n: new Map(), d, s: 0, end: false, f: null }), root = node(0), q = [];
  for (const w of words) {
    const ks = [...w].map(c => id.get(c)), c = Math.min(BIAS.top, Math.max(BIAS.low, BIAS.all / ks.length));
    if (!ks.length || ks.includes(undefined)) continue;      // 인식기가 모르는 글자(疝)가 든 말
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
Ear.prototype.leanOn = function () {      // 지금 귀 기울일 말의 나무(없으면 null)
  if (this.rootNo !== WORDS_NO) { this.rootNo = WORDS_NO; this.root = WORDS.length ? termTree(WORDS, this.tok) : null; if (this.root && !this.root.n.size) this.root = null; }
  return this.root;
};
// 소리 → 인코더가 낸 값(40ms 틀마다)
Ear.prototype.encode = async function (x) {
  const { ort, S } = this, pad = Math.round(CUT.pad * RATE), y = new Float32Array(x.length + pad * 2), r = [];
  for (let o = 0; o + VB <= x.length; o += VB) r.push(rmsOf(x, o));
  const g = Math.min(1000, RMS_A / Math.max(p95(r), 1e-9));
  for (let i = 0; i < x.length; i++) y[pad + i] = Math.max(-1, Math.min(1, x[i] * g));
  const { f, n } = feats(y), o = await S.enc.run({ x: new ort.Tensor('float32', f, [1, n, MEL]), x_lens: new ort.Tensor('int64', new BigInt64Array([BigInt(n)]), [1]) });
  return { E: o.encoder_out.data, T: o.encoder_out.dims[1], D: o.encoder_out.dims[2] };
};
// 후보 하나로(나란히 일본어의 hear 와 같은 셈)
Ear.prototype.greedy = async function ({ E, T, D }) {
  const { ort, S } = this, out = [];
  let ctx = [-1, 0], t = 0;
  while (t < T) {
    const m = Math.min(16, T - t), d = await this.pre(ctx), l = (await S.join.run({ encoder_out: new ort.Tensor('float32', E.slice(t * D, (t + m) * D), [m, D]), decoder_out: d.many(m) })).logit.data, V = l.length / m;
    let k = 0, b = 0;
    for (; k < m; k++) { b = 0; for (let i = 1, q = k * V; i < V; i++) if (l[q + i] > l[q + b]) b = i; if (b) break; }
    t += k;
    if (k === m) continue;
    if (b < V - 2) { out.push([b, Math.max(0, t * 0.04 - CUT.pad)]); ctx = [ctx[1], b]; }
    t++;
  }
  return out;
};
// 후보 여덟을 함께 견주며, 용어를 따라가는 후보에 점수를 더한다
Ear.prototype.beam = async function ({ E, T, D }, root) {
  const { ort, S } = this, seen = new Map(), id = h => h.a + ',' + h.b;
  let H = [{ a: -1, b: 0, p: 0, out: [], key: '', node: root, base: 0 }];
  for (let t = 0; t < T; t++) {
    const N = H.length, need = [...new Map(H.filter(h => !seen.has(id(h))).map(h => [id(h), h])).values()];
    if (need.length) { const d = (await S.dec.run({ y: new ort.Tensor('int64', BigInt64Array.from(need.flatMap(h => [BigInt(h.a), BigInt(h.b)])), [need.length, 2]) })).decoder_out.data, F = d.length / need.length; need.forEach((h, i) => seen.set(id(h), d.slice(i * F, i * F + F))); }
    const ds = H.map(h => seen.get(id(h))), F = ds[0].length, eo = new Float32Array(N * D), dd = new Float32Array(N * F), list = [], next = new Map();
    for (let i = 0; i < N; i++) { eo.set(E.subarray(t * D, t * D + D), i * D); dd.set(ds[i], i * F); }
    const L = (await S.join.run({ encoder_out: new ort.Tensor('float32', eo, [N, D]), decoder_out: new ort.Tensor('float32', dd, [N, F]) })).logit.data, V = L.length / N;
    H.forEach((h, i) => {
      let top = -Infinity, sum = 0;
      for (let v = i * V; v < i * V + V; v++) if (L[v] > top) top = L[v];
      for (let v = i * V; v < i * V + V; v++) sum += Math.exp(L[v] - top);
      const z = top + Math.log(sum);
      for (let v = 0; v < V - 2; v++) {                    // 맨 끝 둘은 글자가 아니다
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
};
Ear.prototype.hear = async function (x) {
  const root = this.wide ? this.leanOn() : null, e = this.given || await this.encode(x);
  this.given = null;
  if (this.keep) { this.keep.e = e; this.keep = null; }      // 초벌의 첫 듣기(구간 전체)에서 인코더가 낸 값을 담아 둔다
  return root ? this.beam(e, root) : this.greedy(e);
};
// 초벌: 나란히 일본어의 것과 같되, 들은 소리와 인코더 값을 굳힐 때까지 들고 있는다
Ear.prototype.sketch = async function () {
  const a = this.st, e = this.p0 + this.p.length, x = this.b.slice(a * VB - this.at, e * VB - this.at), p = this.p.slice(a - this.p0, e - this.p0), held = this.leanOn() ? { a, x, p, e: null } : null;
  this.keep = held;
  const w = await this.read(x, p, a * VS);
  this.keep = null;
  if (this.st === a) { this.seen = e; this.draft = w; this.held = held; }
  return w;
};
const close0 = Ear.prototype.close;
Ear.prototype.close = function (e, rest) { close0.call(this, e, rest); const s = this.shut[this.shut.length - 1]; if (s.w && this.held && this.held.a === s.a) s.held = this.held; this.held = null; };
Ear.prototype.settle = async function (s) {
  if (!this.leanOn()) return s.w || this.read(s.x, s.p, s.a * VS);
  this.wide = true;
  try {
    if (!s.w) return await this.read(s.x, s.p, s.a * VS);
    if (!s.held || !s.held.e) return s.w;
    this.given = s.held.e;
    return await this.read(s.held.x, s.held.p, s.a * VS);
  } finally { this.wide = false; this.given = null; s.held = null; }
};
// ── 듣기를 여는 차례 ── 앞 듣기가 끝난 뒤(end)에도 남은 소리를 적고 있으면 새 듣기는 그것이 끝날 때(over·drop) 연다
let closing = 0;
const line = [], say0 = self.postMessage.bind(self), take0 = self.onmessage;
function openNext() { if (!line.length || run && run.gen === closing) return; const o = line.shift(); WORDS = o.words || []; WORDS_NO++; take0({ data: { open: o } }); }
self.postMessage = m => { say0(m); if (m && m.over) setTimeout(openNext, 0); };
self.onmessage = e => {
  const m = e.data;
  if (m.open) { line.push(m.open); openNext(); return; }
  if (m.end) { closing = m.end; const k = line.findIndex(o => o.gen === m.end); if (k >= 0) { const o = line.splice(k, 1)[0]; o.port.close(); self.postMessage({ gen: m.end, over: true }); return; } }      // 열기도 전에 끝낸 것
  if (m.drop) { const k = line.findIndex(o => o.gen === m.drop); if (k >= 0) line.splice(k, 1); }
  take0(e);
  if (m.drop) openNext();
};
