// 시험용 코골이 소리를 셈으로 만든다(실제 사람의 녹음이 아니다)
//  목젖이 떨리는 박동(1초에 50번쯤)이 목·입의 울림(공명)을 치고, 그 위에 바람 소리가 얹힌다. 값은 YAMNet 이 ‘코골이’로 듣도록 찾아 정했다
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const P = { rise: 0.6, fall: 0.38, f0: 52, glide: -0.08, jit: 0.07, shim: 0.54, w: 0.0009, dec: 0.006, pg: 1.1, n0: 0.066, n1: 1.24, lp: 0.17, F: [[110, 138, 0.38], [546, 98, 0.9], [836, 130, 0.07], [2160, 245, 0.45], [5060, 727, 0.57]] };
function snore(rate, sec = 1.2, seed = 9) {
  const r = rng(seed), n = Math.round(rate * sec), y = new Float32Array(n), F = P.F.map(([f, bw, g]) => { const R = Math.exp(-Math.PI * bw / rate); return { a: 2 * R * Math.cos(2 * Math.PI * f / rate), b: -R * R, g: g * (1 - R), p: 0, q: 0 }; });
  let next = 0, k = 1e9, amp = 0, w = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, env = Math.pow(Math.min(1, u / P.rise), 1.5) * Math.pow(Math.min(1, (1 - u) / P.fall), 1.2); w = P.lp * w + (1 - P.lp) * (r() * 2 - 1);
    if (i >= next) { k = 0; amp = 1 - P.shim * r(); next = i + rate / (P.f0 * (1 + P.glide * (u - 0.5)) * (1 - P.jit / 2 + r() * P.jit)); }
    const t = k++ / rate, x = (t < P.w ? amp * Math.sin(Math.PI * t / P.w) : 0) * P.pg + w * (P.n0 + P.n1 * amp * Math.exp(-t / P.dec));
    let s = 0; for (const f of F) { const v = x + f.a * f.p + f.b * f.q; f.q = f.p; f.p = v; s += v * f.g; }
    y[i] = s * env;
  }
  let e = 0; for (const v of y) e += v * v; e = Math.sqrt(e / n); for (let i = 0; i < n; i++) y[i] /= e;      // 세기 1(RMS)
  return y;
}
// 조용한 방: 분홍 잡음
function room(n, db, seed = 3) { const r = rng(seed), y = new Float32Array(n); let a = 0, b = 0, c = 0, e = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.0990460; b = 0.96300 * b + w * 0.2965164; c = 0.57000 * c + w * 1.0526913; y[i] = a + b + c + w * 0.1848; e += y[i] * y[i]; } const g = Math.pow(10, db / 20) / Math.sqrt(e / n); for (let i = 0; i < n; i++) y[i] *= g; return y; }
// 대본대로 섞기. plan: [[시작 초, dB]…]
function night(rate, sec, plan, { floor = -62, seed = 5 } = {}) {
  const y = room(Math.round(rate * sec), floor, seed + 1);
  plan.forEach(([t, db], i) => { const s = snore(rate, 1.1 + i % 3 * 0.15, seed + i % 7 * 101), g = Math.pow(10, db / 20), o = Math.round(t * rate); for (let k = 0; k < s.length && o + k < y.length; k++) y[o + k] += s[k] * g; });
  return y;
}
// 고르게 골기: from 초부터 to 초까지 step 초마다
const steady = (from, to, step = 4, db = -35) => { const L = []; for (let t = from; t < to; t += step) L.push([t, db]); return L; };
function wav(y, rate) { const b = Buffer.alloc(44 + y.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + y.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(y.length * 2, 40); for (let i = 0; i < y.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(y[i] * 32767))), 44 + i * 2); return b; }
module.exports = { snore, room, night, steady, wav };
