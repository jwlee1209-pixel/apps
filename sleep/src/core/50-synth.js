// ───────────────────────── 이 기기 안에서 만드는 소리(받을 것이 없다) ─────────────────────────
// 휴대폰 스피커는 400Hz 아래를 거의 내지 못한다 → 아주 낮은 소리는 빼고 그 위에 힘을 둔다(그래야 작은 크기에서도 들린다)
// 되풀이해도 이은 자리가 들리지 않게, 끝을 처음과 겹쳐 녹인다. 느린 흔들림의 주기는 모두 길이의 약수라 이어진다
//  low 낮은 소리 · wind 바람 · fan 선풍기 · fire 모닥불 · rain 비 · sea 파도. 물소리는 화장실 생각이 날 수 있어 먼저 권하지 않는다
const NOISES = [
  { id: 'low', name: '낮은 소리', sub: '멀리서 나는 비행기 안 같은 소리', sec: 24, gain: 1 },
  { id: 'wind', name: '바람', sub: '커졌다 작아지는 들바람', sec: 48, gain: 0.95 },
  { id: 'fan', name: '선풍기', sub: '고르게 도는 소리', sec: 20, gain: 0.9 },
  { id: 'fire', name: '모닥불', sub: '이따금 타닥거리는 불', sec: 40, gain: 1 },
  { id: 'rain', name: '비', sub: '지붕에 내리는 비', sec: 30, gain: 0.85, water: true },
  { id: 'sea', name: '파도', sub: '천천히 드나드는 바다', sec: 48, gain: 0.95, water: true },
];
const noiseOf = id => NOISES.find(n => n.id === id) || NOISES[0];
const rng = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
// 한 번 걸러 내는 문(2차): 낮은 쪽만·높은 쪽만·띠만
function biquad(type, f, q, rate) {
  const w = 2 * Math.PI * Math.min(f, rate * 0.45) / rate, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a, b = type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
  const B = b.map(v => v / a0), A1 = -2 * c / a0, A2 = (1 - a) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = B[0] * x + B[1] * x1 + B[2] * x2 - A1 * y1 - A2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
function pinkOf(r) { let a = 0, b = 0, c = 0; return () => { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; return (a + b + c + w * 0.1848) * 0.2; }; }
function brownOf(r) { let v = 0; return () => { v = v * 0.9965 + (r() * 2 - 1) * 0.05; return v * 2.2; }; }
// 한 귀의 소리 한 바퀴
function noiseSide(id, rate, sec, seed) {
  const r = rng(seed), N = Math.round(rate * sec), X = Math.round(rate * 1.5), M = N + X, y = new Float32Array(M), tau = 2 * Math.PI, pink = pinkOf(r), brown = brownOf(r);
  // 길이의 약수로 흔들리는 느린 물결(0~1)
  const sway = (parts, ph) => t => { let s = 0, g = 0; parts.forEach(([k, a], i) => { s += a * Math.sin(tau * k * t / sec + ph + i * 1.7); g += a; }); return 0.5 + 0.5 * s / g; };
  if (id === 'low') { const a = biquad('lp', 620, 0.55, rate), b = biquad('hp', 170, 0.6, rate); for (let i = 0; i < M; i++) y[i] = b(a(pink())); }
  if (id === 'fan') {
    const a = biquad('lp', 1100, 0.55, rate), b = biquad('hp', 190, 0.6, rate), c = biquad('bp', 1700, 0.7, rate), f = Math.round(118 * sec) / sec, m = Math.round(7.5 * sec) / sec;
    for (let i = 0; i < M; i++) { const t = i / rate; y[i] = b(a(pink())) * (1 + 0.12 * Math.sin(tau * m * t)) + 0.25 * c(pink()) + 0.006 * Math.sin(tau * 2 * f * t) + 0.004 * Math.sin(tau * 3 * f * t); }
  }
  if (id === 'wind') {
    const s = sway([[1, 1], [3, 0.6], [5, 0.35]], seed * 0.13), a = [biquad('lp', 380, 0.7, rate), biquad('bp', 520, 0.9, rate), biquad('bp', 900, 1.2, rate)], h = biquad('hp', 150, 0.6, rate);
    for (let i = 0; i < M; i++) { const v = s(i / rate), p = pink(); y[i] = h(a[0](p) * (0.45 + 0.55 * v) + a[1](p) * 0.9 * v * v + a[2](p) * 0.5 * v * v * v); }
  }
  if (id === 'fire') {
    const a = biquad('lp', 520, 0.55, rate), h = biquad('hp', 160, 0.6, rate), hiss = biquad('bp', 2600, 0.6, rate), s = sway([[2, 1], [5, 0.7], [9, 0.4]], seed * 0.21);
    for (let i = 0; i < M; i++) y[i] = h(a(pink())) * (0.55 + 0.45 * s(i / rate)) + 0.12 * hiss(pink());
    // 타닥: 한꺼번에 몇 알씩, 드물게
    for (let t = 0.8; t < sec; t += 0.5 + 2.6 * r() * r() + (r() < 0.3 ? 2.5 : 0)) for (let k = 0, n = 1 + Math.floor(r() * 3), u = t; k < n; k++, u += 0.03 + 0.12 * r()) {
      const f = 700 + 2200 * r(), q = biquad('bp', f, 3, rate), g = 0.22 * (0.35 + 0.65 * r()), L = Math.round(rate * 0.05), o = Math.round(u * rate);
      for (let i = 0; i < L && o + i < N; i++) y[o + i] += q(i < rate * 0.0015 ? (r() * 2 - 1) * 3 : 0) * g * Math.exp(-i / (rate * 0.012));
    }
  }
  if (id === 'rain') {
    const a = biquad('hp', 420, 0.6, rate), b = biquad('lp', 5200, 0.6, rate), c = biquad('bp', 420, 0.6, rate), s = sway([[1, 1], [2, 0.5]], seed * 0.3);
    for (let i = 0; i < M; i++) y[i] = b(a(pink())) * (0.62 + 0.14 * s(i / rate)) + 0.35 * c(brown());
    for (let t = 0.2; t < sec; t += 0.02 + 0.1 * r()) { const f = 900 + 2600 * r(), g = 0.05 * r() * r(), L = Math.round(rate * 0.018), o = Math.round(t * rate); for (let i = 0; i < L && o + i < N; i++) y[o + i] += g * Math.sin(tau * f * i / rate) * Math.exp(-i / (rate * 0.004)); }
  }
  if (id === 'sea') {
    const lo = biquad('lp', 300, 0.7, rate), mid = biquad('bp', 700, 0.5, rate), hi = biquad('bp', 2600, 0.5, rate), h = biquad('hp', 150, 0.6, rate);
    // 한 바퀴에 물결 다섯. 밀려올 때는 빠르게, 물러날 때는 천천히
    for (let i = 0; i < M; i++) { const u = mod(i / rate / sec * 5 + (seed % 7) * 0.012, 1), v = u < 0.32 ? Math.pow(Math.sin(Math.PI / 2 * u / 0.32), 2) : Math.pow(Math.cos(Math.PI / 2 * (u - 0.32) / 0.68), 1.6), p = pink(); y[i] = h(lo(p) * (0.5 + 0.5 * v) + mid(p) * 0.9 * v + hi(p) * 0.55 * v * v); }
  }
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) { if (i < X) { const u = i / X; out[i] = y[i] * Math.sqrt(u) + y[N + i] * Math.sqrt(1 - u); } else out[i] = y[i]; }
  return out;
}
// 두 귀. 크기는 모두 같은 힘(RMS 0.08)으로 맞추고, 튀는 끝은 부드럽게 누른다
function noiseOfKind(id, rate) {
  const K = noiseOf(id), L = noiseSide(K.id, rate, K.sec, 11), R = noiseSide(K.id, rate, K.sec, 29); let s = 0;
  for (let i = 0; i < L.length; i++) { const m = (L[i] + R[i]) / 2; L[i] = m * 0.55 + L[i] * 0.45; R[i] = m * 0.55 + R[i] * 0.45; s += L[i] * L[i] + R[i] * R[i]; }
  const g = 0.08 * K.gain / Math.sqrt(s / (2 * L.length));
  for (const c of [L, R]) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * g * 1.6) / 1.6;
  return [L, R];
}
// 숨 고르기: 4초 동안 커지고(들숨) 6초 동안 작아지는(날숨) 바람. 숨을 참는 자리는 두지 않는다
const BREATH = { inn: 4, out: 6 };
function breathOf(rate) {
  const sec = BREATH.inn + BREATH.out, N = Math.round(rate * sec), r = rng(5), p = pinkOf(r), a = biquad('lp', 520, 0.7, rate), b = biquad('bp', 950, 0.8, rate), h = biquad('hp', 170, 0.6, rate), y = new Float32Array(N);
  const X = Math.round(rate * 0.3), z = new Float32Array(N + X);
  for (let i = -rate; i < N + X; i++) {
    const t = mod(i / rate, sec), v = t < BREATH.inn ? Math.sin(Math.PI / 2 * t / BREATH.inn) : Math.pow(Math.cos(Math.PI / 2 * (t - BREATH.inn) / BREATH.out), 1.3), x = p(), o = h(a(x) * (0.12 + 0.88 * v) + b(x) * 0.7 * v * v);
    if (i >= 0) z[i] = o;
  }
  for (let i = 0; i < N; i++) { if (i < X) { const u = i / X; y[i] = z[i] * Math.sqrt(u) + z[N + i] * Math.sqrt(1 - u); } else y[i] = z[i]; }
  let s = 0; for (const v of y) s += v * v;
  const g = 0.075 / Math.sqrt(s / N); for (let i = 0; i < N; i++) y[i] = Math.tanh(y[i] * g * 1.6) / 1.6;
  return y;
}
// 아침 종: 둥근 소리 셋이 천천히
function chimeOf(rate) {
  const N = Math.round(rate * 6), y = new Float32Array(N), tau = 2 * Math.PI;
  [[0, 392], [0.9, 493.9], [1.8, 587.3]].forEach(([at, f]) => { for (let i = Math.round(at * rate); i < N; i++) { const t = i / rate - at; for (const [k, g, d] of [[1, 0.5, 1.5], [2.01, 0.18, 0.8], [3.02, 0.07, 0.4]]) y[i] += g * Math.sin(tau * f * k * t) * Math.exp(-t / d) * Math.min(1, t / 0.02); } });
  for (let i = 0; i < N; i++) y[i] = y[i] * 0.42 * Math.min(1, (N - i) / (rate * 0.5));
  return y;
}
// ── 무엇을 들려줄지 ──
const PLAYS = [
  { id: 'story', name: '이야기', sub: '아무 일도 일어나지 않는 느린 이야기', for: '유튜브처럼 말소리가 있어야 편할 때' },
  { id: 'words', name: '낱말 그림', sub: '서로 이어지지 않는 낱말을 하나씩', for: '머릿속에서 생각이 멈추지 않을 때' },
  { id: 'body', name: '몸 힘 빼기', sub: '이마부터 발끝까지 차례로', for: '몸이 뻣뻣하고 뒤척일 때' },
  { id: 'breath', name: '숨 고르기', sub: '바람 소리에 맞춰 길게 내쉬기', for: '가슴이 두근거릴 때' },
  { id: 'noise', name: '소리만', sub: '말 없이 고른 소리만', for: '말소리가 거슬릴 때' },
];
const playOf = id => PLAYS.find(p => p.id === id) || PLAYS[0];
// 그 밤에 아직 안 들은 이야기부터, 다 들었으면 가장 오래전에 들은 것
function nextStory(ids, heard, seen = {}) {
  const fresh = ids.filter(i => !heard.includes(i)), pool = fresh.length ? fresh : ids.filter(i => i !== heard[heard.length - 1]);
  return pool.slice().sort((a, b) => (seen[a] || 0) - (seen[b] || 0) || ids.indexOf(a) - ids.indexOf(b))[0] || ids[0];
}
// 낱말 차례: 섞되 같은 첫 글자가 잇달아 나오지 않게
function wordOrder(words, r) {
  const a = words.map((w, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 1; i < a.length; i++) if (words[a[i]][0] === words[a[i - 1]][0]) { const j = a.findIndex((x, k) => k > i && words[x][0] !== words[a[i - 1]][0]); if (j > 0) [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const wordGap = min => 6.5 + Math.min(5, min * 0.35);      // 갈수록 드물게(초)
