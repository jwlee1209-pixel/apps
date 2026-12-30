// ───────────────────────── 손글씨 맞추어 보기 ─────────────────────────
// 획의 차례와 이어 쓴 것을 너그럽게 본다. 본보기는 24-strokes 의 중심선
const HN = 9;                                                          // 획 하나를 점 9개로
function resample(p, n = HN) {
  const d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = d[d.length - 1], out = []; if (L < 1e-6) return range(0, n).map(() => [p[0][0], p[0][1]]);
  for (let i = 0, j = 0; i < n; i++) { const t = L * i / (n - 1); while (j < d.length - 2 && d[j + 1] < t) j++; const k = (t - d[j]) / (d[j + 1] - d[j] || 1); out.push([p[j][0] + (p[j + 1][0] - p[j][0]) * k, p[j][1] + (p[j + 1][1] - p[j][1]) * k]); }
  return out;
}
// 글자 전체를 1×1 칸에 맞춘다. 一·丨 처럼 납작한 글자는 억지로 늘이지 않는다
function fitBox(ms) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const m of ms) for (const [x, y] of m) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0, h = y1 - y0, big = Math.max(w, h, 1e-6), sx = Math.max(w, big * 0.45), sy = Math.max(h, big * 0.45), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return ms.map(m => m.map(([x, y]) => [(x - cx) / sx + 0.5, (y - cy) / sy + 0.5]));
}
// 두 획의 다름: 자리(점마다 거리) + 방향. 거꾸로 그은 것은 조금만 벌준다
function strokeCost(a, b) {
  let f = 0, r = 0; const n = a.length; for (let i = 0; i < n; i++) { f += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]); r += Math.hypot(a[i][0] - b[n - 1 - i][0], a[i][1] - b[n - 1 - i][1]); }
  const va = [a[n - 1][0] - a[0][0], a[n - 1][1] - a[0][1]], vb = [b[n - 1][0] - b[0][0], b[n - 1][1] - b[0][1]], dv = Math.hypot(va[0] - vb[0], va[1] - vb[1]), dr = Math.hypot(va[0] + vb[0], va[1] + vb[1]);
  return Math.min(f / n + dv * 0.3, r / n + dr * 0.3 + 0.05);
}
// 가장 싸게 짝짓기(헝가리안). 행이 열보다 많지 않게 부른다
function assign(C) {
  const n = C.length, m = C[0].length, u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), way = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
    do { used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= m; j++) if (!used[j]) { const cur = C[i0 - 1][j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < d) { d = minv[j]; j1 = j; } } for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d; j0 = j1; } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = Array(n).fill(-1); for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1; return out;
}
// 내가 쓴 획들 ink 와 본보기 ref 의 다름(획마다의 평균). 차례대로 견주며 이어 쓴 것(본보기 2~4획을 한 번에)과 끊어 쓴 것(2획을 하나로)을 허락하고, 차례가 다르면 짝짓기로 본다
function inkCost(ink, ref) {
  const A = ink.map(p => resample(p)), B = ref.map(p => resample(p)), n = A.length, m = B.length, wt = p => 0.35 + Math.min(1, sum(p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]))));
  const WB = B.map(wt), W = sum(WB), joinB = {}, joinA = {};
  const refJ = (j, k) => joinB[j * 8 + k] || (joinB[j * 8 + k] = resample([].concat(...ref.slice(j, j + k)))), inkJ = (i, k) => joinA[i * 8 + k] || (joinA[i * 8 + k] = resample([].concat(...ink.slice(i, i + k))));
  const T = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity)); T[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = T[i][j]; if (t === Infinity) continue; const put = (a, b, c) => { if (a <= n && b <= m && t + c < T[a][b]) T[a][b] = t + c; };
    if (i < n && j < m) put(i + 1, j + 1, strokeCost(A[i], B[j]) * WB[j]);
    for (let k = 2; k <= 4; k++) if (i < n && j + k <= m) { const w = sum(WB.slice(j, j + k)); put(i + 1, j + k, (strokeCost(A[i], refJ(j, k)) + 0.03 * (k - 1)) * w); }
    if (i + 2 <= n && j < m) put(i + 2, j + 1, (strokeCost(inkJ(i, 2), B[j]) + 0.04) * WB[j]);
    if (j < m) put(i, j + 1, (0.3 + 0.12 * WB[j]) * WB[j]);              // 빠뜨린 획
    if (i < n) put(i + 1, j, 0.3 * wt(A[i]));                             // 군더더기 획
  }
  let best = T[n][m] / W;
  if (Math.abs(n - m) <= 2) {                                             // 차례를 안 본 견줌
    const flip = n > m, X = flip ? B : A, Y = flip ? A : B, C = X.map(a => Y.map(b => strokeCost(a, b))), at = assign(C); let c = 0, w = 0;
    at.forEach((j, i) => { const k = flip ? WB[i] : WB[j]; c += C[i][j] * k; w += k; });
    c = c / w + Math.abs(n - m) * 0.45 / Math.max(n, m) + 0.012; best = Math.min(best, c);
  }
  return best;
}
const REFBOX = new Map(), refBox = c => { let r = REFBOX.get(c); if (!r) { const s = strokesOf(c); if (!s) return null; r = fitBox(s); if (REFBOX.size > 5000) REFBOX.clear(); REFBOX.set(c, r); } return r; };
// 어떤 글자인지 찾기: 거친 특징(4×4 칸마다 네 방향의 획 길이)으로 추린 뒤 꼼꼼히 견준다
function inkFeat(ms) {
  const f = new Float32Array(64); let t = 0;
  for (const m of ms) { const p = resample(m, 13); for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dy); if (L < 1e-6) continue; const x = clamp((p[i][0] + p[i - 1][0]) / 2, 0, 0.999) * 4 - 0.5, y = clamp((p[i][1] + p[i - 1][1]) / 2, 0, 0.999) * 4 - 0.5, a = ((Math.atan2(dy, dx) + Math.PI) % Math.PI) / Math.PI * 4;
    const x0 = Math.floor(x), y0 = Math.floor(y), a0 = Math.floor(a) % 4, fa = a - Math.floor(a); t += L;
    for (const [gx, wx] of [[x0, 1 - (x - x0)], [x0 + 1, x - x0]]) for (const [gy, wy] of [[y0, 1 - (y - y0)], [y0 + 1, y - y0]]) { const cx = clamp(gx, 0, 3), cy = clamp(gy, 0, 3), k = (cy * 4 + cx) * 4; f[k + a0] += L * wx * wy * (1 - fa); f[k + (a0 + 1) % 4] += L * wx * wy * fa; } } }
  let s = 0; for (let i = 0; i < 64; i++) { f[i] = Math.sqrt(f[i] / (t || 1)); s += f[i] * f[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < 64; i++) f[i] /= s; return f;
}
// 특징은 한 번만 셈한다. 처음에 멈칫하지 않게 화면이 한가할 때 조금씩 미리 해 둔다(featsWarm: 남았으면 true)
const FEATS = []; let featKeys = null;
function featsWarm(n) { featKeys = featKeys || [...STROKE_RAW.keys()]; for (const c of featKeys.slice(FEATS.length, FEATS.length + n)) FEATS.push({ c, n: strokesOf(c).length, f: inkFeat(refBox(c)) }); return FEATS.length < featKeys.length; }
function featsAll() { while (featsWarm(500)); return FEATS; }
function findByInk(strokes, max = 8, pool = 70) {
  const ink = fitBox(strokes.filter(s => s.length)), n = ink.length; if (!n) return [];
  const f = inkFeat(ink), L = [];
  for (const x of featsAll()) { if (x.n < n - 2 || x.n > n * 2.2 + 2) continue; let d = 0; for (let i = 0; i < 64; i++) d += f[i] * x.f[i]; L.push([1 - d + Math.abs(x.n - n) * 0.012, x.c]); }
  return L.sort((a, b) => a[0] - b[0]).slice(0, pool).map(([, c]) => [inkCost(ink, refBox(c)), c]).sort((a, b) => a[0] - b[0]).slice(0, max).map(([v, c]) => ({ c, v }));
}
// 정한 글자를 맞게 썼는지: { ok, v 다름, other 더 닮은 다른 글자, few 획이 모자람 }
const HAND_OK = 0.135, HAND_NEAR = 0.185;
function checkInk(strokes, c) {
  const ref = refBox(c), S = strokes.filter(s => s.length); if (!ref || !S.length) return { ok: false, v: 1, other: null };
  const ink = fitBox(S), alt = YAK.get(c), v0 = inkCost(ink, ref), v = alt && refBox(alt) ? Math.min(v0, inkCost(ink, refBox(alt))) : v0, close = findByInk(S, 3), top = close[0];
  const other = top && top.c !== c && top.c !== alt && top.v < v - 0.02 ? top.c : null, twin = alikeOf(c).filter(x => refBox(x)).map(x => [inkCost(ink, refBox(x)), x]).sort((a, b) => a[0] - b[0])[0], mix = other || (twin && twin[0] < v - 0.008 ? twin[1] : null);
  return { ok: !mix && v < HAND_NEAR, sure: v < HAND_OK, v, other: mix, yak: !!alt && v < v0, few: ref.length - S.length };
}
