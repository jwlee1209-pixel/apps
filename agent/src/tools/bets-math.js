'use strict';
// 베팅 조합 계산(모의·분석용, 구매 기능 없음)
//   ① 예상기 확률(모형)과 승식마다의 배당(시장)을 ‘1·2·3착이 이 순서로 들어올 확률’ 하나로 합친다
//   ② 그 확률로 모든 승식 조합의 기대 회수율(확률 × 배당)을 셈한다
//   ③ 기대 회수율이 기준 이상인 조합만으로, 자주 맞고 출렁임이 작은 묶음을 고른다
// 시장 쪽에 무게를 두고(모형 비중 0.1), 배당이 다 나온 모든 승식을 함께 본다.
// 비중은 실제 경주의 공식 배당·결과로 맞췄다: 기대 90% 이상이라고 한 단승·연승·복승 조합이 실제로도 그 언저리로 돌아오는 값.
// 쌍승·복연승·삼복승·삼쌍승은 만들 때 지난 경주의 전체 배당(공공데이터)을 받을 수 없어 모의 경주로만 맞췄다. 그 뒤는 모의 장부(bets.js)가 확인한다.

// take 떼는 몫 · min 이보다 드문 조합은 고르지 않음 · cap 한 조합에 놓을 최대 단위 · need 배당을 모를 때 ‘모형 확률 × 배당’이 이만큼은 돼야 기대 90%
const POOLS = {
  WIN: { name: '단승', n: 1, take: 0.20, min: 0.04, cap: 3, need: 1.4 },
  PLC: { name: '연승', n: 1, take: 0.20, min: 0.20, cap: 3, need: 1.3 },
  QNL: { name: '복승', n: 2, take: 0.27, min: 0.015, cap: 3, need: 1.6 },
  EXA: { name: '쌍승', n: 2, ord: true, take: 0.27, min: 0.01, cap: 2, need: 2.2 },
  QPL: { name: '복연승', n: 2, take: 0.27, min: 0.05, cap: 3, need: 2.2 },
  TLA: { name: '삼복승', n: 3, take: 0.27, min: 0.008, cap: 2, need: 2.2 },
  TRI: { name: '삼쌍승', n: 3, ord: true, take: 0.27, min: 0.003, cap: 1, need: 1.6 },
};
const BETA = 0.1;
// 모의 경주에서 ‘기대’가 ‘실제’보다 높게 나온 만큼 깎는 값: full 여러 승식의 배당이 다 있을 때, lite 단승 배당만 다 있을 때
const TRIM = { full: { WIN: 0.93, EXA: 0.93, QPL: 0.93, TLA: 0.95 }, lite: { PLC: 0.85, QPL: 0.8 } };
// 마감 전에 ‘후해 보이는’ 배당은 마감 때 대개 내려간다 — 들어온 돈이 적을 때일수록, 그 조합에 걸린 돈이 적을수록, 더 후해 보일수록 크게.
//   inflow 출발까지 left 분 남았을 때 들어와 있는 돈의 비율(실제 발매 화면에서 5분 전에 3할쯤 → 3분 전 절반, 1분 전 8할)
//   BETS 한 경주의 매출을 ‘한 번에 거는 돈’으로 나눈 수(공식 성적표의 승식별 매출로 어림), KEEP 마감까지 남는 어긋남의 크기(분산)
//   몫에 견주어 x 배 후한 조합은 마감 때 x ** slope 배가 된다고 본다. 공식 확정 배당을 그때까지 들어온 돈만큼 흔들어 보고 맞춘 값(쌍승·복연승·삼복승·삼쌍승은 만든 배당판으로)
const BETS = { WIN: 680, PLC: 1000, QNL: 27000, EXA: 8300, QPL: 3900, TLA: 32000, TRI: 18000 };
const KEEP = { WIN: 0.02, PLC: 0.03, QNL: 0.002, EXA: 0.001, QPL: 0.001, TLA: 0.0005, TRI: 0.004 };
const inflow = left => (left == null || left <= 0 ? 1 : 1 / (1 + (left / 3) ** 1.5));
const slope = (pool, o, f) => { const n = BETS[pool] * (1 - POOLS[pool].take) / o / (pool === 'PLC' || pool === 'QPL' ? 3 : 1); return (KEEP[pool] + 1 / n) / (KEEP[pool] + 1 / (f * n)); };
const CODE = Object.fromEntries(Object.entries(POOLS).map(([k, p]) => [p.name, k]));
const INFO = { WIN: 0.02, QNL: 0.2, EXA: 0.1, TLA: 0.15, TRI: 0.2 };   // 시장 쪽 무게(배당이 다 있는 승식끼리 다시 나눔)
const MK = { sharp: 1.06 };   // 인기 없는 조합일수록 실제보다 많이 팔리는 버릇을 바로잡는 지수(시장 몫에 거듭제곱)
const LAM = [0.74, 0.61];   // 2·3착 순서 확률에서 우승 세기를 누그러뜨리는 정도(예상기에 있으면 그 값을 씀)

// 조합 이름표: 순서 없는 승식은 작은 번호부터 3-5, 순서 있는 승식은 3>5
const key = (pool, nos) => (POOLS[pool].ord ? nos.join('>') : nos.slice().sort((a, b) => a - b).join('-'));
const nosOf = k => String(k).split(/[->]/).map(Number);

// 단계별 세기(로그) → P(i→j→k), 길이 n³
function stage(e1, e2, e3) {
  const n = e1.length, T = new Float64Array(n * n * n), ex = e => { const m = Math.max(...e); return e.map(x => Math.exp(x - m)); };
  const a = ex(e1), b = ex(e2), c = ex(e3), sum = v => v.reduce((s, x) => s + x, 0), A = sum(a), B = sum(b), C = sum(c);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (j === i) continue;
    const p = a[i] / A * b[j] / (B - b[i]);
    for (let k = 0; k < n; k++) if (k !== i && k !== j) T[(i * n + j) * n + k] = p * c[k] / (C - c[i] - c[j]);
  }
  return T;
}
const byLog = (l, lam) => stage(l, l.map(x => lam[0] * x), l.map(x => lam[1] * x)), byWin = (q, lam) => byLog(q.map(x => Math.log(Math.max(x, 1e-9))), lam);

// P(i→j→k) → 승식마다 조합 확률(번호는 자리 번호 0…n-1 이 아니라 마번). 연승은 7두 이하면 2착까지
function marginals(T, nos) {
  const n = nos.length, M = Object.fromEntries(Object.keys(POOLS).map(k => [k, {}])), two = n <= 7;
  const add = (o, k, p) => { o[k] = (o[k] || 0) + p; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (j === i) continue;
    for (let k = 0; k < n; k++) {
      const p = T[(i * n + j) * n + k];
      if (!p) continue;
      const a = nos[i], b = nos[j], c = nos[k];
      add(M.WIN, a, p);
      add(M.PLC, a, p); add(M.PLC, b, p); if (!two) add(M.PLC, c, p);
      add(M.QNL, key('QNL', [a, b]), p); add(M.EXA, `${a}>${b}`, p);
      add(M.QPL, key('QPL', [a, b]), p); add(M.QPL, key('QPL', [a, c]), p); add(M.QPL, key('QPL', [b, c]), p);
      add(M.TLA, key('TLA', [a, b, c]), p); add(M.TRI, `${a}>${b}>${c}`, p);
    }
  }
  return M;
}

const want = (pool, n) => ({ WIN: n, PLC: n, QNL: n * (n - 1) / 2, QPL: n * (n - 1) / 2, EXA: n * (n - 1), TLA: n * (n - 1) * (n - 2) / 6, TRI: n * (n - 1) * (n - 2) })[pool];
// 배당 → 그 승식에서 그 조합에 걸린 몫. 조합이 거의 다 있을 때만(일부만 있으면 null). 사진에서 몇 칸을 못 읽었으면(2할까지) 단승이 말하는 비율(guess)로,
// 단승이 한두 두 빠졌으면 남은 몫을 나눠 채운다
function shares(pool, odds, nos, guess) {
  if (!odds) return null;
  const inR = new Set(nos), l = Object.entries(odds).filter(([k, o]) => o >= 1 && nosOf(k).every(x => inR.has(x)));
  const all = want(pool, nos.length);
  const got = new Set(l.map(([k]) => k));
  if (pool === 'WIN' && l.length < all && l.length >= Math.max(3, all * 0.7)) {
    const miss = nos.filter(x => !got.has(String(x))), rest = Math.max(0.05, 1.25 - l.reduce((a, [, o]) => a + 1 / o, 0));
    for (const x of miss) l.push([String(x), miss.length / rest]);
  } else if (guess && l.length < all && l.length >= all * 0.8) {
    const e = guess(pool), r = l.reduce((a, [, o]) => a + 1 / o, 0) / l.reduce((a, [k]) => a + (e[k] || 0), 0);
    for (const [k, p] of Object.entries(e)) if (!got.has(k) && p > 0) l.push([k, 1 / (p * r)]);
  }
  if (l.length < all * 0.97) return null;
  const s = l.reduce((a, [, o]) => a + 1 / o, 0);
  return Object.fromEntries(l.map(([k, o]) => [k, 1 / o / s]));
}

// 승식의 몫이 뜻하는 우승 확률. 순서 있는 승식은 1착 자리 합, 없는 승식은 ‘든 확률’이 맞을 때까지 고쳐 감
function winOf(pool, sh, nos, lam) {
  const n = nos.length, at = Object.fromEntries(nos.map((x, i) => [x, i])), h = new Array(n).fill(0);
  if (POOLS[pool].ord || pool === 'WIN') { for (const [k, s] of Object.entries(sh)) h[at[nosOf(k)[0]]] += s; return h; }
  for (const [k, s] of Object.entries(sh)) for (const x of nosOf(k)) h[at[x]] += s;
  return fit(h, lam, pool === 'TLA');
}
// ‘1·2착에 든 확률’(deep 이면 1~3착)의 목록 h → 그 확률이 나오게 하는 우승 확률
function fit(h, lam, deep) {
  const n = h.length;
  let q = h.map(x => x ** 1.4), S = q.reduce((a, b) => a + b, 0);
  q = q.map(x => x / S);
  for (let it = 0; it < 25; it++) {
    const l = q.map(x => Math.log(Math.max(x, 1e-9))), T = stage(l, l.map(x => lam[0] * x), l.map(x => lam[1] * x)), t = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const p = T[(i * n + j) * n + k]; if (p) { t[i] += p; t[j] += p; if (deep) t[k] += p; } }
    q = q.map((x, i) => Math.max(1e-7, x * (Math.max(h[i], 1e-7) / Math.max(t[i], 1e-9)) ** (deep ? 1.5 : 1.2)));
    S = q.reduce((a, b) => a + b, 0); q = q.map(x => x / S);
  }
  return q;
}
// 3착 내 확률만 내는 예상(합이 3이 아닐 수 있음) → 우승 세기(로그). 합이 3이 되게 고루 옮긴 뒤 맞춘다
function strength(p3, lam = LAM) {
  const l = p3.map(p => Math.log(Math.min(0.985, Math.max(0.01, p)) / (1 - Math.min(0.985, Math.max(0.01, p))))), sum = c => l.reduce((a, x) => a + 1 / (1 + Math.exp(-x - c)), 0);
  let a = -8, b = 8;
  for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (sum(c) > 3) b = c; else a = c; }
  return fit(l.map(x => 1 / (1 + Math.exp(-x - a))), lam, true).map(x => Math.log(Math.max(x, 1e-7)));
}
// 승식의 몫을 순서 확률로 넓힌다: 같은 조합 안에서는 바탕(base) 비율대로 나눔
function spread(pool, sh, nos, base) {
  const n = nos.length, sum = {}, out = new Float64Array(n * n * n);
  const kOf = (i, j, k) => (pool === 'WIN' ? String(nos[i]) : key(pool, POOLS[pool].n === 2 ? [nos[i], nos[j]] : [nos[i], nos[j], nos[k]]));
  const each = f => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) for (let k = 0; k < n; k++) if (k !== i && k !== j) f(i, j, k, (i * n + j) * n + k); };
  each((i, j, k, x) => { const c = kOf(i, j, k); sum[c] = (sum[c] || 0) + base[x]; });
  each((i, j, k, x) => { const c = kOf(i, j, k); out[x] = (sh[c] || 1e-7) * base[x] / sum[c]; });
  return out;
}

// 한 경주 합치기. model: { eta:[…], cal:[1착,2착,3착 배율], lam? } (자리 순서는 nos 와 같음), also: 함께 볼 다른 예상의 우승 세기 [{ eta, w: 모형 몫에서 차지할 비중 }], odds: { WIN:{'3':5.2}, QNL:{'3-5':11.4}, EXA:{'3>5':…}, … }
// 돌려주는 것: T 순서 확률, all(합친 확률)·mdl(모형만)·mkt(시장만, 배당 없으면 null)의 승식별 조합 확률, xwin(단승을 뺀 다른 승식이 말하는 우승 확률), used(시장으로 쓴 승식)
function combine({ nos, model, also = [], odds = {}, beta = BETA }) {
  const n = nos.length, lam = model.lam && model.lam.every(x => x > 0.3 && x <= 1.2) ? model.lam : LAM;
  const S4 = stage(...[0, 1, 2].map(s => model.eta.map(x => (model.cal[s] || 1) * x)));
  const two = [[1 - also.reduce((a, m) => a + m.w, 0), S4], ...also.map(m => [m.w, byLog(m.eta, lam)])], lm = x => two.reduce((a, [w, D]) => a + w * Math.log(D[x] || 1e-12), 0);
  let g = null;
  const w0 = shares('WIN', odds.WIN, nos), guess = w0 && (p => (g = g || marginals(byWin(nos.map(x => w0[x]), lam), nos))[p]);
  const have = Object.keys(INFO).map(p => [p, p === 'WIN' ? w0 : shares(p, odds[p], nos, guess)]).filter(([, s]) => s);
  const mdl = marginals(S4, nos);
  if (!have.length) {
    if (!also.length) return { T: S4, all: mdl, mdl, mkt: null, xwin: null, used: [], nos };
    const T = new Float64Array(S4.length); let s = 0;
    for (let x = 0; x < T.length; x++) if (S4[x]) s += T[x] = Math.exp(lm(x));
    for (let x = 0; x < T.length; x++) T[x] /= s;
    return { T, all: marginals(T, nos), mdl, mkt: null, xwin: null, used: [], nos };
  }
  const W = have.reduce((a, [p]) => a + INFO[p], 0), wins = have.map(([p, s]) => [p, INFO[p] / W, winOf(p, s, nos, lam)]);
  const blendWin = l => { const g = nos.map((_, i) => Math.exp(l.reduce((a, [, w, q]) => a + w * Math.log(Math.max(q[i], 1e-7)), 0) / l.reduce((a, [, w]) => a + w, 0))), s = g.reduce((a, b) => a + b, 0); return g.map(x => x / s); };
  const base = byWin(blendWin(wins), lam);
  const parts = have.map(([p, s]) => [INFO[p] / W, spread(p, s, nos, base)]);
  const mix = (b, withModel) => {
    const out = new Float64Array(n * n * n);
    let s = 0;
    for (let x = 0; x < out.length; x++) {
      if (!base[x]) continue;
      let l = 0;
      for (const [w, D] of parts) l += (1 - b) * MK.sharp * w * Math.log(D[x] || 1e-12);
      if (withModel) l += b * lm(x);
      s += out[x] = Math.exp(l);
    }
    for (let x = 0; x < out.length; x++) out[x] /= s;
    return out;
  };
  const T = mix(beta, true), others = wins.filter(([p]) => p !== 'WIN');
  return { T, all: marginals(T, nos), mdl, mkt: marginals(mix(0, false), nos), xwin: others.length ? Object.fromEntries(blendWin(others).map((q, i) => [nos[i], q])) : null, used: have.map(([p]) => p), nos };
}

// 배당이 있는 모든 조합의 기대 회수율. 배당이 일부만 온 승식(배당판 사진 등)은 그 승식이 뭘 아는지 다 볼 수 없으므로
// 그 조합에 걸린 몫과 반씩 섞어 낮춰 본다(섞지 않으면 기대가 부풀려짐 — 모의 경주로 확인). left: 출발까지 남은 분(마감 때 배당이 내려갈 몫을 미리 뺌)
// p 맞을 확률 · end 마감 때의 배당 어림 · ev = p × end · raw 지금 배당 그대로 셈한 것
const isHalf = (C, pool) => !!(C.used.length && !C.used.includes(pool) && INFO[pool]);
function tickets(C, odds, { left = null } = {}) {
  const inR = new Set(C.nos), trim = TRIM[C.used.length > 1 ? 'full' : 'lite'], out = [], f = inflow(left);
  for (const pool of Object.keys(POOLS)) for (const [k, o] of Object.entries(odds[pool] || {})) {
    if (!(o >= 1)) continue;
    const nos = nosOf(k);
    if (nos.length !== POOLS[pool].n || !nos.every(x => inR.has(x))) continue;
    const q = C.all[pool][k] || 0, half = isHalf(C, pool);
    let p = half ? Math.sqrt(q * (1 - POOLS[pool].take) / o) : q;
    const x = p * o / (1 - POOLS[pool].take), end = f < 1 && x > 1 ? o * x ** (slope(pool, o, f) - 1) : o, tr = trim[pool] || 1;
    p *= tr;
    out.push({ pool, k, nos, odds: o, end, p, q, half, tr, f, pm: C.mdl[pool][k] || 0, pk: C.mkt ? C.mkt[pool][k] || 0 : null, ev: p * end, raw: p * o });
  }
  return out;
}

// 기대가 target 이 되는 지금 배당(이보다 내려가면 기준에 못 미침): tickets 의 셈을 거꾸로 푼 것
function oddsFor({ pool, q, half, tr = 1, f = 1 }, target) {
  const keep = 1 - POOLS[pool].take, need = target / tr / keep, at = b => { const x = need > 1 ? need ** (1 / b) : need; return (half ? x * x : x) * keep / Math.max(q, 1e-6); };
  let o = at(1);
  if (f < 1 && need > 1) for (let i = 0; i < 30; i++) o = at(slope(pool, o, f));
  return Math.ceil(o * 10 - 1e-9) / 10;
}
// 배당을 못 본 승식의 조합(단승 배당판만 받은 경우 등): 단승이 말하는 확률로 ‘지금 이 배당 이상이면’
const condOdds = (C, pool, k, target, left) => oddsFor({ pool, q: C.all[pool][k], half: isHalf(C, pool), tr: TRIM[C.used.length > 1 ? 'full' : 'lite'][pool], f: inflow(left) }, target);

// 배당을 모를 때: 이 배당 이상이면 기대 회수율이 기준을 넘는다고 본다(모형 확률만으로)
const needOdds = (pool, pm, target = 0.9) => Math.ceil(POOLS[pool].need * (target / 0.9) ** 4.5 / Math.max(pm, 1e-6) * 10 - 1e-9) / 10;

// 그 조합이 1·2·3착 순서(자리 번호 i, j, k)에 맞는지
function hits(t, a, i, j, k, two) {
  const has = (x, m) => x === i || (m > 1 && x === j) || (m > 2 && x === k);
  switch (t.pool) {
    case 'WIN': return a[0] === i;
    case 'PLC': return has(a[0], two ? 2 : 3);
    case 'QNL': return has(a[0], 2) && has(a[1], 2);
    case 'EXA': return a[0] === i && a[1] === j;
    case 'QPL': return has(a[0], 3) && has(a[1], 3);
    case 'TLA': return has(a[0], 3) && has(a[1], 3) && has(a[2], 3);
    default: return a[0] === i && a[1] === j && a[2] === k;
  }
}

// 묶음 고르기: 기준을 넘는 조합(cand)에 단위를 하나씩, E[√(돌려받는 돈)]이 가장 커지는 곳에 놓는다
// (√ 라서 드물게 크게 맞는 것보다 자주 맞는 묶음을 고름). limit(조합, 지금까지 고른 것) 이 false 면 그 조합에는 더 놓지 않음, bonus(조합) 은 우선할 정도
function choose(C, cand, { units = 10, maxTickets = 8, limit = () => true, bonus = () => 1 } = {}) {
  const n = C.nos.length, at = Object.fromEntries(C.nos.map((x, i) => [x, i])), two = n <= 7, P = [], cells = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const p = C.T[(i * n + j) * n + k]; if (p > 0) { cells.push(i, j, k); P.push(p); } }
  const m = P.length;
  // 후보가 많으면(삼쌍승) 승식마다 한 단위의 값어치(확률 × √배당)가 큰 25개만
  const few = Object.keys(POOLS).flatMap(p => cand.filter(t => t.pool === p).sort((x, y) => y.p * Math.sqrt(y.end) - x.p * Math.sqrt(x.end)).slice(0, 25));
  const L = few.map(t => { const a = t.nos.map(x => at[x]), h = new Uint8Array(m); for (let x = 0; x < m; x++) h[x] = hits(t, a, cells[3 * x], cells[3 * x + 1], cells[3 * x + 2], two) ? 1 : 0; return { t, h, u: 0 }; });
  const R = new Float64Array(m), gain = l => { let v = 0; for (let x = 0; x < m; x++) if (l.h[x]) v += P[x] * (Math.sqrt(R[x] + l.t.end) - Math.sqrt(R[x])); return v; };
  const picked = () => L.filter(l => l.u).map(l => ({ ...l.t, u: l.u }));
  let left = units;
  while (left > 0) {
    const now = picked();
    let best = null, bv = 0;
    for (const l of L) {
      if (l.u >= POOLS[l.t.pool].cap || (!l.u && now.length >= maxTickets) || !limit(l.t, now)) continue;
      const g = gain(l) * bonus(l.t, now);
      if (g > bv + 1e-12) { bv = g; best = l; }
    }
    if (!best) break;
    best.u++; left--;
    for (let x = 0; x < m; x++) if (best.h[x]) R[x] += best.t.end;
  }
  const S = units - left;
  if (!S) return { list: [], units: 0 };
  let any = 0, even = 0, mean = 0, top = 0;
  for (let x = 0; x < m; x++) { mean += P[x] * R[x]; if (R[x] > 0) any += P[x]; if (R[x] >= S - 1e-9) even += P[x]; if (R[x] > top) top = R[x]; }
  return { list: picked(), units: S, ev: picked().reduce((a, t) => a + t.u * t.ev, 0) / S, any, even, top };
}

module.exports = { POOLS, CODE, INFO, LAM, BETA, MK, inflow, slope, oddsFor, condOdds, key, nosOf, stage, marginals, shares, winOf, strength, combine, tickets, needOdds, hits, choose, want };
