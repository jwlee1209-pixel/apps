// ───────────────────────── 채점 일꾼 ─────────────────────────
// 위쪽(특징 뽑기·말소리 가리기·class Ear)은 나란히 일본어의 ear-worker.js 그대로다. 여기부터가 이 앱의 것
//  한마디를 듣고(말이 rest 초 쉴 때까지) → 가운데의 긴 쉼을 줄이고 크기를 맞춰 한 번에 인식기에 넣고 → ‘정해진 글이 그 소리에 얼마나 맞는지’를 로그 점수로 셈해 돌려준다
//  점수를 어떻게 볼지(맞음·다름·빠짐, 기준값)는 화면 쪽 src/core/56-judge.js 가 정한다. 일꾼은 숫자만 준다
//  받는 말  { kit } 모형 싣기 · { open: { gen, rate, port, task, wait, rest, max } } 듣기 시작 · { end: gen } 그만 말함 · { drop: gen } 버림
//    task { chunks: [{ w: [표기…], jp 조사, ps: [견줄 조사…], slips: [{ right, wrong, eat }] }] } 문장·덩이 · { pair: { a: [표기…], b: [표기…] } } 짝 낱말
//    after 앞 듣기의 번호: 그 듣기에 이어서(밀린 소리까지) · keep 다 들은 뒤에도 다음 듣기를 기다리며 소리를 모아 둠
//    more [task…] 한 덩이씩 말할 때, 뒤 덩이까지 이어 말한 꼴들(맞으면 결과에 alt 번호) · stale 앞서 쓰던 마이크라 첫 토막에 지난 소리가 섞여 있음
//  보내는 말 { ready, ms } · { fail } · { gen, lv 소리 크기(0~1), talk 말하는 중인지 } · { gen, busy } 셈하는 중 · { gen, tri 결과 } 잠깐 쉬었을 때의 결과(다 맞았으면 화면이 거기서 끝낸다) · { gen, done 결과 } · { gen, none } 말이 없었음
//  결과 { heard 들린 글, d 목표 - 들린 글, parts: [{ d, del, heard, gone 빠뜨렸는지 }], jps: [{ c, m, by }], slips: [{ c, k, m }], sec 말한 길이, ms, rtf } · 짝은 { heard, m 목표 - 짝, top }
const PAD = 0.9, GAP = 0.35, GAP_TO = 0.16;                 // 앞뒤에 덧대는 조용함(초), 이보다 긴 쉼은, 이만큼으로 줄인다(초보는 덩이마다 쉰다)
const EARLY = 0.42;                                         // 이만큼 쉬면 한 번 채점해 본다
const LEFT = -9;                                            // 덩이를 뺀 글이 이보다 잘 맞으면 그 덩이는 말하지 않은 것
const HUM = /^[あぁアうぅえぇおぉんっーはふ]{1,2}$/;         // 위쪽(나란히 일본어의 일꾼)이 쓰는 이름. 그쪽에서는 잘라 낸 뒤쪽에 있다
const NEG = -1e9, lse = (a, b) => { if (a < b) { const c = a; a = b; b = c; } return b < -1e8 || a - b > 40 ? a : a + Math.log1p(Math.exp(b - a)); };
class Say extends Ear {
  constructor(ort, S, tok) { super(ort, S, tok); this.id = new Map(tok.map((t, i) => [t, i])); this.pm = new Map(); }
  reset() { super.reset(); this.a = -1; this.z = 0; this.run = 0; }
  // 말소리가 난 첫 칸 a 와 마지막 칸의 끝 z 만 적는다(부스럭 한 번에 켜지지 않게 두 칸 이어질 때부터)
  scan() {
    for (; this.i < this.p0 + this.p.length; this.i++) {
      const v = this.p[this.i - this.p0];
      if (this.a < 0) { this.run = v > CUT.on ? this.run + 1 : 0; if (this.run >= 2) { this.a = this.i - 1; this.z = this.i + 1; } } else if (v > (this.i - this.z > 3 ? CUT.on : CUT.off)) this.z = this.i + 1;
    }
  }
  quiet() { return this.a < 0 ? 0 : (this.p0 + this.p.length - this.z) * VS; }
  // 말한 소리만 떼어 낸다(가운데의 긴 쉼은 줄여서)
  cut() {
    const a = Math.max(0, this.a - vb(0.25)), z = Math.min(this.end(), this.z + vb(0.2)), half = vb(GAP_TO) >> 1, keep = []; let q = a;
    for (let i = this.a, s = -1; i < this.z; i++) { if (this.p[i - this.p0] < CUT.off) { if (s < 0) s = i; } else { if (s >= 0 && (i - s) * VS > GAP) { keep.push([q, s + half]); q = i - half; } s = -1; } }
    keep.push([q, z]);
    const out = new Float32Array(keep.reduce((n, [u, v]) => n + (v - u) * VB, 0)); let o = 0;
    for (const [u, v] of keep) { out.set(this.b.subarray(u * VB - this.at, v * VB - this.at), o); o += (v - u) * VB; }
    return out;
  }
  async encode(x) {
    const { ort, S } = this, pad = Math.round(PAD * RATE), y = new Float32Array(x.length + pad * 2), r = [];
    for (let o = 0; o + VB <= x.length; o += VB) r.push(rmsOf(x, o));
    const g = Math.min(1000, RMS_A / Math.max(p95(r), 1e-9));
    for (let i = 0; i < x.length; i++) y[pad + i] = Math.max(-1, Math.min(1, x[i] * g));
    const { f, n } = feats(y), E = (await S.enc.run({ x: new ort.Tensor('float32', f, [1, n, MEL]), x_lens: new ort.Tensor('int64', BigInt64Array.of(BigInt(n)), [1]) })).encoder_out;
    return { E: E.data, T: E.dims[1], D: E.dims[2] };      // 첫 글자는 맨 앞의, 끝 글자는 맨 뒤의 조용한 틀에 찍히기도 하므로 덧댄 틀도 모두 셈한다
  }
  // 앞 두 글자의 자리값(외워 둔다)
  async ctx(list) {
    const { ort, S, pm } = this, need = [...new Map(list.map(([a, b]) => [a + ',' + b, [a, b]])).entries()].filter(([k]) => !pm.has(k));
    if (pm.size > 3000) { pm.clear(); return this.ctx(list); }
    for (let o = 0; o < need.length; o += 32) {
      const part = need.slice(o, o + 32), q = new BigInt64Array(part.length * 2); part.forEach(([, [a, b]], i) => { q[i * 2] = BigInt(a); q[i * 2 + 1] = BigInt(b); });
      const d = (await S.dec.run({ y: new ort.Tensor('int64', q, [part.length, 2]) })).decoder_out.data, W = d.length / part.length;
      part.forEach(([k], i) => pm.set(k, d.slice(i * W, (i + 1) * W)));
    }
  }
  // 줄(앞말이 정해진 자리)마다 틀 [t0, t1) 에서 빈칸과 want 글자들의 로그 확률. jobs [{ a, b, t0, t1, want }] → job.out Map(번호 → T 칸)
  async rows(e, jobs) {
    const { ort, S, pm } = this, D = e.D, live = jobs.filter(j => j.t1 > j.t0); let list = [], n = 0;
    await this.ctx(live.map(j => [j.a, j.b]));
    const flush = async () => {
      if (!n) return;
      const x = new Float32Array(n * D), d = new Float32Array(n * D); let o = 0;
      for (const [j, u, v] of list) { const c = pm.get(j.a + ',' + j.b); x.set(e.E.subarray(u * D, v * D), o * D); for (let t = u; t < v; t++) d.set(c, o++ * D); }
      const L = (await S.join.run({ encoder_out: new ort.Tensor('float32', x, [n, D]), decoder_out: new ort.Tensor('float32', d, [n, D]) })).logit.data, V = L.length / n; o = 0;
      for (const [j, u, v] of list) for (let t = u; t < v; t++, o += V) {
        let m = NEG, z = 0;
        for (let i = o; i < o + V; i++) if (L[i] > m) m = L[i];
        for (let i = o, lo = m - 14; i < o + V; i++) if (L[i] > lo) z += Math.exp(L[i] - m);
        const g = m + Math.log(z);
        for (const [k, arr] of j.out) arr[t] = L[o + k] - g;
      }
      list = []; n = 0;
    };
    for (const j of live) { j.out = new Map([0, ...j.want].map(k => [k, new Float32Array(e.T).fill(NEG)])); for (let t = j.t0; t < j.t1; t += 256) { const v = Math.min(j.t1, t + 256); if (n + v - t > 512) await flush(); list.push([j, t, v]); n += v - t; } }
    await flush();
  }
  ids(s) { const y = []; for (const c of s) { const k = this.id.get(c); if (k === undefined) return null; y.push(k); } return y; }
  // 들린 대로 적기 → { s 글, y 번호들, at 글자가 나온 틀, cum 틀마다 쌓인 로그 점수 }
  async write(e) {
    const { ort, S } = this, D = e.D, out = { s: '', y: [], at: [], cum: new Float64Array(e.T + 1) }; let a = -1, b = 0, t = 0;
    while (t < e.T) {
      await this.ctx([[a, b]]);
      const m = Math.min(16, e.T - t), c = this.pm.get(a + ',' + b), d = new Float32Array(m * D); for (let i = 0; i < m; i++) d.set(c, i * D);
      const L = (await S.join.run({ encoder_out: new ort.Tensor('float32', e.E.slice(t * D, (t + m) * D), [m, D]), decoder_out: new ort.Tensor('float32', d, [m, D]) })).logit.data, V = L.length / m;
      let k = 0, q = 0;
      for (; k < m; k++) {
        const o = k * V; q = 0; for (let i = 1; i < V - 2; i++) if (L[o + i] > L[o + q]) q = i;
        let z = 0; const top = L[o + q]; for (let i = o; i < o + V; i++) if (L[i] > top - 14) z += Math.exp(L[i] - top);
        out.cum[t + k + 1] = out.cum[t + k] - Math.log(z);
        if (q) break;
      }
      t += k; if (k === m) continue;
      out.s += this.tok[q]; out.y.push(q); out.at.push(t); a = b; b = q; t++;
    }
    return out;
  }
  // 정해진 글의 격자: A[u][t] 앞에서부터, B[u][t] 뒤에서부터(글자 u 개를 내고 틀 t 에 있을 로그 확률), total 글 전체의 점수
  //  more { 자리 u: [그 자리에서 함께 볼 글자들] }
  async lattice(e, y, more = {}) {
    const U = y.length, T = e.T, h = [-1, 0, ...y], J = []; for (let u = 0; u <= U; u++) J.push({ a: h[u], b: h[u + 1], t0: 0, t1: T, want: [...(u < U ? [y[u]] : []), ...(more[u] || [])] });
    await this.rows(e, J);
    const R = J.map(j => j.out), A = [], B = []; for (let u = 0; u <= U; u++) { A.push(new Float64Array(T + 1).fill(NEG)); B.push(new Float64Array(T + 1).fill(NEG)); } A[0][0] = 0; B[U][T] = 0;
    for (let u = 0; u <= U; u++) { const bl = R[u].get(0), c = A[u], p = u ? A[u - 1] : null, s = u ? R[u - 1].get(y[u - 1]) : null; for (let t = 0; t < T; t++) { let v = c[t] < -1e8 ? NEG : c[t] + bl[t]; if (p && p[t] > -1e8) v = lse(v, p[t] + s[t]); c[t + 1] = v; } }
    for (let u = U; u >= 0; u--) { const bl = R[u].get(0), c = B[u], x = u < U ? B[u + 1] : null, s = u < U ? R[u].get(y[u]) : null; for (let t = T - 1; t >= 0; t--) { let v = c[t + 1] < -1e8 ? NEG : c[t + 1] + bl[t]; if (x && x[t + 1] > -1e8) v = lse(v, x[t + 1] + s[t]); c[t] = v; } }
    return { y, U, T, h, R, A, B, total: A[U][T] };
  }
  // 글의 한 군데 y[p, q) 를 mid 로 바꾼 글들의 점수. 바뀐 줄만, 그 자리 앞뒤의 틀에서만 셈한다
  async swaps(e, G, vs) {
    const { y, U, T, h, R, A, B, total } = G, jobs = [], M = 10;
    const first = u => { for (let t = 0; t <= T; t++) if (A[u][t] + B[u][t] > total - 12) return t; return T; };
    const plan = vs.map(({ p, q, mid }) => {
      const end = Math.min(U, q + 2), seq = [...mid, ...y.slice(q, end)], open = q + 2 > U, t0 = Math.max(0, first(p) - M), t1 = open || end === U ? T : Math.min(T, first(end) + M + 6), rows = [];
      for (let k = 0, a = h[p], b = h[p + 1]; k <= seq.length; k++) { if (k === seq.length && !open) break; const want = k < seq.length ? [seq[k]] : []; if (!k && want.length && R[p].has(want[0])) rows.push({ out: R[p] }); else { const j = { a, b, t0, t1, want }; rows.push(j); jobs.push(j); } a = b; b = seq[k]; }
      return { p, seq, rows, t0, t1, end, open };
    });
    await this.rows(e, jobs);
    return plan.map(({ p, seq, rows, t0, t1, end, open }) => {
      let c = A[p];
      for (let k = 1; k < rows.length; k++) { const n = new Float64Array(T + 1).fill(NEG), s = rows[k - 1].out.get(seq[k - 1]), bl = rows[k].out.get(0); for (let t = t0; t < t1; t++) { let x = n[t] < -1e8 ? NEG : n[t] + bl[t]; if (c[t] > -1e8) x = lse(x, c[t] + s[t]); n[t + 1] = x; } c = n; }
      if (open) return c[T];
      const s = rows[seq.length - 1].out.get(seq[seq.length - 1]), N = B[end]; let z = NEG;
      for (let t = t0; t < t1; t++) if (c[t] > -1e8 && N[t + 1] > -1e8) z = lse(z, c[t] + s[t] + N[t + 1]);
      return z;
    });
  }
  // 견줄 조사 가운데 그럴듯한 셋: 그 자리에서 첫 글자를 다른 것으로 냈을 때를 어림한다(제대로 셈하는 것의 1/10 품)
  likely(G, p, q, list) {
    if (list.length < 4) return list;
    const { A, B, R, T } = G, u = Math.min(G.U, q), rate = c => { const s = R[p].get(this.id.get(c[0])); if (!s) return NEG; let z = NEG; for (let t = 0; t < T; t++) if (A[p][t] > -1e8 && B[u][t + 1] > -1e8) z = Math.max(z, A[p][t] + s[t] + B[u][t + 1]); return z; };
    return list.map(c => [c, rate(c)]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  }
  // 가장 그럴듯한 자리 맞춤: 글자마다 나온 틀 at, 틀마다 쌓인 점수 cum
  trace(G) {
    const { y, U, R, T } = G, K = []; let c = new Float64Array(U + 1).fill(NEG); c[0] = 0; const C = [c];
    for (let t = 0; t < T; t++) { const n = new Float64Array(U + 1).fill(NEG), k = new Uint8Array(U + 1); for (let u = 0; u <= U; u++) { if (c[u] > -1e8) n[u] = c[u] + R[u].get(0)[t]; if (u && c[u - 1] > -1e8) { const v = c[u - 1] + R[u - 1].get(y[u - 1])[t]; if (v > n[u]) { n[u] = v; k[u] = 1; } } } C.push(n); K.push(k); c = n; }
    const at = new Array(U), cum = new Float64Array(T + 1); for (let t = T, u = U; t > 0; t--) { cum[t] = C[t][u]; if (K[t - 1][u]) at[--u] = t - 1; }
    return { at, cum };
  }
  // 문장(덩이들) 채점. 덩이를 빠뜨렸는지는 ‘그 덩이를 뺀 글’이 소리와 잘 맞는지로 안다(맞으면 gone, 나머지 덩이는 그 글로 다시 본다. 둘까지)
  //  다른 말로 바꿔 말한 것도 그 덩이를 빼면 점수가 오르지만, 뺀 글이 소리와 맞지는 않는다(LEFT 아래)
  async sentence(e, W, chunks, deep = 0) {
    const r = await this.lines(e, W, chunks); let k = -1; r.left = r.d;
    if (deep < 2 && chunks.length > 1) r.parts.forEach((x, i) => { if (x.del > 2 && x.d < -6 && (k < 0 || x.del > r.parts[k].del)) k = i; });
    if (k < 0) return r;
    const q = await this.sentence(e, W, chunks.filter((_, i) => i !== k), deep + 1), back = c => (c >= k ? c + 1 : c);
    if (q.left < LEFT) return r;
    q.parts.splice(k, 0, { d: r.parts[k].d, del: r.parts[k].del, heard: '', gone: true }); q.form.splice(k, 0, r.form[k]);
    return Object.assign(q, { d: r.d, jps: q.jps.map(x => Object.assign(x, { c: back(x.c) })), slips: q.slips.map(x => Object.assign(x, { c: back(x.c) })) });
  }
  async lines(e, W, chunks) {
    // 표기 고르기: 같은 말도 인식기는 椅子·いす·イス 로 다르게 적는다 → 들린 글에 있는 표기를 먼저, 그래도 멀면 다른 표기를 하나씩 대 본다
    const pick = chunks.map(c => Math.max(0, c.w.findIndex(w => this.ids(w) && W.s.includes(w + c.jp)))), spell = () => chunks.map((c, i) => c.w[pick[i]] + c.jp), join = () => this.ids(spell().join(''));
    const pos = () => { let o = 0; return chunks.map((c, i) => { const a = o, n = [...c.w[pick[i]]].length; o += n + [...c.jp].length; return [a, a + n, o]; }); };
    const net = () => { const more = {}, P = pos(); chunks.forEach((c, i) => { if (c.ps && c.ps.length) more[P[i][1]] = c.ps.map(q => this.id.get(q[0])).filter(k => k !== undefined); }); return this.lattice(e, join(), more); };
    let G = await net(), tr = null, d = 0;
    const same = () => G.y.length === W.y.length && G.y.every((v, i) => v === W.y[i]), gap = () => { tr = this.trace(G); return same() ? 0 : tr.cum[e.T] - W.cum[e.T]; };
    d = gap();
    if (d < -1) {
      const P = pos(), vs = [], who = [];
      chunks.forEach((c, i) => c.w.forEach((w, k) => { const mid = k === pick[i] ? null : this.ids(w); if (mid) { vs.push({ p: P[i][0], q: P[i][1], mid }); who.push([i, k]); } }));
      if (vs.length) {
        const r = await this.swaps(e, G, vs), top = {}; r.forEach((v, j) => { const [i, k] = who[j], up = v - G.total; if (up > 0.3 && (!top[i] || up > top[i][1])) top[i] = [k, up]; });
        if (Object.keys(top).length) { const was = pick.slice(), G0 = G; for (const i in top) pick[i] = top[i][0]; G = await net(); if (G.total < G0.total) { G = G0; pick.splice(0, pick.length, ...was); } d = gap(); }
      }
    }
    const P = pos(), parts = chunks.map(() => ({ d: 0, del: 0, heard: '' })), vs = [], use = [];
    const put = (p, q, mid, f) => { if (mid) { vs.push({ p, q, mid }); use.push(f); } };
    if (!same()) {
      // 덩이마다: 목표 글의 길과 들린 글의 길이 그 시간 동안 얼마나 벌어지는지
      const edge = P.map(([a], i) => (i ? tr.at[a] : 0)); edge.push(e.T);
      parts.forEach((x, i) => { const a = edge[i], b = edge[i + 1]; x.d = tr.cum[b] - tr.cum[a] - (W.cum[b] - W.cum[a]); x.heard = W.y.filter((_, k) => W.at[k] >= a && W.at[k] < b).map(k => this.tok[k]).join(''); });
    } else parts.forEach((x, i) => { x.heard = spell()[i]; });
    if (chunks.length > 1) P.forEach(([a, , b], i) => put(a, b, [], v => { parts[i].del = v - G.total; }));                       // 그 덩이를 빼고 말했을 때
    const jps = [], slips = [];
    chunks.forEach((c, i) => {
      const [a, m, b] = P[i];
      if (c.ps && c.ps.length) { const x = { c: i, m: 99, by: '' }; jps.push(x); for (const q of this.likely(G, m, b, c.ps)) put(m, b, this.ids(q), v => { const g = G.total - v; if (g < x.m) { x.m = g; x.by = q; } }); }      // 조사를 바꿔 말했을 때
      const right = {};
      (c.slips || []).forEach((s, k) => {                                                        // 자주 틀리는 소리: 맞는 가나와 틀린 가나 가운데 어느 쪽에 가까운지
        const to = s.eat ? b : m, key = s.right + to, x = { c: i, k, m: 0 };
        if (!right[key]) { right[key] = { v: 0, u: [] }; put(a, to, this.ids(s.right + (s.eat ? c.jp : '')), v => { right[key].v = v; }); }
        put(a, to, this.ids(s.wrong), v => { x.w = v; }); slips.push([x, right[key]]);
      });
    });
    if (vs.length) (await this.swaps(e, G, vs)).forEach((v, k) => use[k](v));
    return { heard: W.s, d, form: spell(), parts, jps, slips: slips.map(([x, r]) => ({ c: x.c, k: x.k, m: r.v - x.w })) };
  }
  // 짝 낱말: 어느 쪽으로 들렸는지
  async pairs(e, W, { a, b }) {
    const sum = async L => { let z = NEG; for (const w of L) { const y = this.ids(w); if (y) z = lse(z, (await this.lattice(e, y)).total); } return z; }, A = await sum(a), B = await sum(b), H = W.cum[e.T];
    return { heard: W.s, m: A - B, top: Math.max(A, B) - H, a: A - H };
  }
  async judge(task) {
    const t = performance.now(), x = this.cut(), e = await this.encode(x), W = await this.write(e), sec = x.length / RATE;
    let r = !W.s ? { heard: '', d: -99, parts: [], jps: [], slips: [], m: 0, top: -99, a: -99 } : task.pair ? await this.pairs(e, W, task.pair) : await this.sentence(e, W, task.chunks);
    if (W.s && task.more && r.d < -8) for (let k = 0; k < task.more.length; k++) { const q = await this.sentence(e, W, task.more[k].chunks); if (q.d > r.d + 4) { r = q; r.alt = k + 1; } }      // 한 덩이를 물었는데 뒤까지 이어 말했을 때
    r.sec = Math.round(sec * 100) / 100; r.ms = Math.round(performance.now() - t); r.rtf = r.ms / 1000 / Math.max(0.3, sec + 1.8);
    return r;
  }
}

let mouth = null, turn = null, working = false;
const soon = () => new Promise(r => setTimeout(r));
async function bootSay(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url), S = {};
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  for (const n of ['vad', 'dec', 'join', 'enc']) { S[n] = await ort.InferenceSession.create(new Uint8Array(k[n]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); k[n] = null; }
  mouth = new Say(ort, S, new TextDecoder().decode(k.tok).split('\n').filter(Boolean).map(l => l.replace(/\s+\d+\s*$/, '')));
  await mouth.write(await mouth.encode(new Float32Array(RATE)));             // 미리 한 번 돌려 두면 첫마디부터 제 빠르기로 셈한다
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function openSay(o) {
  // after: 앞 듣기에 이어서(한 덩이씩 말하기). 그동안 채점하느라 밀린 소리를 물려받아, 쉬지 않고 다음 덩이를 말해도 첫소리가 잘리지 않는다
  const was = mouth && turn && o.after && turn.gen === o.after ? turn : null, me = turn = Object.assign({ q: was ? was.q : [], re: was ? was.re : resampler(o.rate), end: false, fresh: !was, last: null, seen: 0, told: 0, t0: 0 }, o);
  if (was) { me.stale = false; me.t0 = mouth.end(); mouth.a = -1; mouth.z = mouth.run = 0; if (was.seen) mouth.i = Math.max(mouth.p0, was.seen); mouth.scan(); }      // 채점한 말 바로 뒤부터 다시 살핀다
  o.port.onmessage = e => {
    const now = turn === me ? me : turn && turn.after === me.gen ? turn : null;
    if (!now) { o.port.close(); return; }
    if (me.stale) { me.stale = false; return; }
    const d = e.data, x = d.skip ? new Float32Array(Math.round(Math.min(2, d.skip / o.rate) * RATE)) : now.re(d);
    now.q.push(x); work();
  };
}
async function work() {
  if (working || !mouth) return;
  working = true;
  try {
    while (turn) {
      const me = turn, M = mouth, shut = () => { if (me.keep) me.over = true; else turn = null; };
      if (me.over) { if (me.q.length > 40) turn = null; break; }      // 다 듣고 다음 덩이를 기다리는 중: 소리만 모아 둔다(5초까지)
      if (me.fresh) { M.reset(); me.fresh = false; }
      while (me.q.length) M.push(me.q.shift());
      if (M.have() > 0) {
        await M.listen();
        if (turn !== me) continue;
        const now = M.r[M.r.length - 1] || 0;
        postMessage({ gen: me.gen, lv: Math.min(1, Math.max(0, (20 * Math.log10(now + 1e-6) + 62) / 42)), talk: M.a >= 0 && M.quiet() < 0.25 });
        if (M.have() > 0 || me.q.length) { await soon(); continue; }
      }
      const at = (M.end() - me.t0) * VS, still = M.quiet(), judge = async () => { if (me.seen === M.z) return me.last; postMessage({ gen: me.gen, busy: true }); const z = M.z, r = await M.judge(me.task); me.seen = z; me.last = r; return r; };
      if (M.a < 0) { if (me.end || at > me.wait) { postMessage({ gen: me.gen, none: true }); shut(); } break; }
      if (me.end || still >= me.rest || (M.end() - M.a) * VS > me.max) { const r = await judge(); if (turn === me) { postMessage({ gen: me.gen, done: r }); shut(); } break; }
      const tell = () => { me.told = M.z; postMessage({ gen: me.gen, tri: me.last }); };
      if (still >= EARLY && me.seen !== M.z) {
        await judge(); if (turn !== me) continue;
        if (me.keep) tell();                                                 // 이어 말하는 중이면 그새 다음 말을 시작했어도 바로 알린다
        await soon(); if (turn !== me || me.q.length) continue;              // 셈하는 동안 온 소리까지 살핀 다음에
      }
      if (M.a >= 0 && me.seen === M.z && me.told !== M.z) { tell(); await soon(); if (turn !== me || me.q.length) continue; }
      break;
    }
  } catch (e) { postMessage({ fail: String((e && e.message) || e) }); }
  working = false;
  if (turn && (turn.q.length || turn.again)) { turn.again = false; setTimeout(work); }
}
self.onmessage = e => {
  const m = e.data;
  if (m.kit) bootSay(m.kit).then(work, x => postMessage({ fail: String((x && x.message) || x) }));
  if (m.open) { openSay(m.open); work(); }
  if (m.end && turn && turn.gen === m.end) { const me = turn; setTimeout(() => { me.end = true; me.again = true; work(); }, 200); }      // 다른 길(port)로 오는 마지막 소리까지 기다린다
  if (m.drop && turn && turn.gen === m.drop) turn = null;
};
