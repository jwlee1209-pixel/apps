// ───────────────────────── AI: 몬테카를로 트리 탐색(MCTS) ─────────────────────────
// 신경망 이전의 바둑 프로그램(MoGo·Pachi·michi)이 쓰던 방식. 지금 판에서 끝까지 빠르게 두어 보는 대국(플레이아웃)을
// 수천 번 하고, 이기는 쪽으로 많이 이어진 수를 고른다.
//  · 플레이아웃: 판 전체에서 단수인 돌 따내기·달아나기(90%), 마지막 수 곁의 3×3 모양(95%), 아니면 무작위(자기 눈은 메우지 않고,
//    큰 사슬을 단수로 모는 수는 피한다). 끝나면 면적(돌 + 한 색으로만 둘러싸인 빈 점)으로 센다.
//  · 나무: UCT-RAVE(같은 수를 나중에 둔 대국의 결과도 섞어 본다 — RAVE_EQUIV), 펼칠 때 수마다 앞선 지식(prior)을 준다:
//    따내기·달아나기, 3×3 모양, 마지막 수에서 가까움(사슬로 이은 거리), 빈 곳의 1·2선은 낮게·3선은 높게, 자충수는 낮게.
//  · 결과 값은 이김(0.7) + 집 차이(0.3 — 지금까지의 평균 집 차이보다 얼마나 더 버는지, tanh). 크게 이기거나 지고 있어도
//    집을 버리는 느슨한 수를 덜 둔다(배우는 사람이 보기에 이상한 수). 승률로 보여 줄 때는 이김만 센 값(x)을 쓴다.
//  · 판 전체의 ‘누구 집이 될지’(ownership)를 대국마다 모아 형세 판단·죽은 돌 찾기에 쓴다.
class Rng {
  constructor(seed = 0x9e3779b9) { this.s = (seed >>> 0) || 1; }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s; }
  int(n) { return this.next() % n; }
  float() { return this.next() / 4294967296; }
}
const MC = { RAVE_EQUIV: 3500, EXPAND: 8, PRIOR_EVEN: 10, PRIOR_SELFATARI: 10, PRIOR_CAP1: 15, PRIOR_CAPN: 30, PRIOR_PAT3: 10, PRIOR_CFG: [24, 22, 8], PRIOR_EMPTY: 10 };

// 단수 처리 후보: 상대 사슬이 단수면 따내는 자리, 우리 사슬이 단수면 달아나는 자리(활로에 이어 활로가 늘거나, 이웃 상대 단수를 따냄)
function atariMoves(pos, q, c, out) {
  const k = pos.col[q];
  if (k !== BLACK && k !== WHITE) return;
  const h = pos.head[q], a = pos.atariLib(h);
  if (!a) return;
  if (k !== c) { out.push(a, pos.size[h]); return; }
  const W = pos.W, col = pos.col;
  let s = h;
  do {
    for (let d = 0; d < 4; d++) {
      const r = d === 0 ? s + 1 : d === 1 ? s - 1 : d === 2 ? s + W : s - W;
      if (col[r] === 3 - c) { const b = pos.atariLib(pos.head[r]); if (b) out.push(b, pos.size[h]); }
    }
    s = pos.next[s];
  } while (s !== h);
  if (pos.legal(a, c) && pos.selfAtari(a, c) === 0) out.push(a, pos.size[h]);
}

class Playout {
  constructor(n, seed) {
    this.rng = new Rng(seed);
    this.buf = [];
    this.n = n;
  }
  // 플레이아웃 한 수
  move(pos) {
    const c = pos.toPlay, rng = this.rng, W = pos.W, col = pos.col, buf = this.buf;
    // 1) 단수 처리(판 전체의 단수 사슬 — 따내기·달아나기)
    if (rng.float() < 0.9) {
      buf.length = 0;
      const L = pos.ataris();
      for (let i = 0; i < L.length; i++) atariMoves(pos, L[i], c, buf);
      for (let k = buf.length >> 1; k > 0; k--) {
        const i = rng.int(k) * 2, p = buf[i];
        buf[i] = buf[(k - 1) * 2]; buf[i + 1] = buf[(k - 1) * 2 + 1];
        if (pos.legal(p, c) && !(rng.float() < 0.9 && pos.selfAtari(p, c) > 1)) return p;
      }
    }
    // 2) 3×3 모양(마지막 수 곁)
    const m = pos.last;
    if (m && rng.float() < 0.95) {
      buf.length = 0;
      for (let d = 0; d < 9; d++) { if (d === 4) continue; const q = m + (d % 3 - 1) + ((d / 3 | 0) - 1) * W; if (col[q] === EMPTY && PAT3[pat3Code(pos, q)]) buf.push(q); }
      for (let k = buf.length; k > 0; k--) {
        const i = rng.int(k), p = buf[i];
        buf[i] = buf[k - 1];
        if (pos.legal(p, c) && !pos.isEye(p, c) && !(rng.float() < 0.9 && pos.selfAtari(p, c) > 1)) return p;
      }
    }
    // 3) 무작위: 빈 점 목록을 아무 데서나 시작해 한 바퀴
    const ne = pos.ne;
    if (!ne) return PASS;
    const st = rng.int(ne);
    for (let i = 0; i < ne; i++) {
      const p = pos.empt[(st + i) % ne];
      if (pos.isEye(p, c) || !pos.legal(p, c)) continue;
      if (rng.float() < 0.5 && pos.selfAtari(p, c) > 1) continue;
      return p;
    }
    return PASS;
  }
  // 끝까지 두고 면적 차(흑 − 백). amaf: 점마다 처음 둔 색, owner: 끝난 판의 주인(0·1·2)
  run(pos, amaf, owner) {
    const max = pos.moves + pos.n * pos.n * 3;
    let passes = 0;
    while (passes < 2 && pos.moves < max) {
      const c = pos.toPlay, p = this.move(pos);
      if (p === PASS) { pos.pass(); passes++; continue; }
      if (amaf && !amaf[p]) amaf[p] = c;
      pos.play(p, c);
      passes = 0;
    }
    return pos.areaScore(owner);
  }
}

class Node {
  constructor(mv, c) { this.mv = mv; this.c = c; this.n = 0; this.w = 0; this.x = 0; this.pn = MC.PRIOR_EVEN; this.pw = MC.PRIOR_EVEN / 2; this.an = 0; this.aw = 0; this.kids = null; }
  // 고를 값: 결과(앞선 지식 포함)와 RAVE 를 섞는다
  urgency() {
    const v = this.n + this.pn, ex = (this.w + this.pw) / v;
    if (this.an === 0) return ex;
    const b = this.an / (this.an + v + v * this.an / MC.RAVE_EQUIV);
    return b * (this.aw / this.an) + (1 - b) * ex;
  }
}

// 마지막 수에서 사슬로 이은 거리(같은 사슬은 한 칸) — 3 까지
function cfgDist(pos, from) {
  const W = pos.W, S = pos.S, col = pos.col, dist = new Int8Array(S).fill(-1);
  if (!from || col[from] === EDGE) return dist;
  let cur = [];
  const visit = (p, d) => {
    if (dist[p] >= 0 || col[p] === EDGE) return;
    if (col[p] === EMPTY) { dist[p] = d; cur.push(p); return; }
    const h = pos.head[p];
    let s = h;
    do { dist[s] = d; cur.push(s); s = pos.next[s]; } while (s !== h);
  };
  visit(from, 0);
  for (let d = 1; d <= 3 && cur.length; d++) {
    const prev = cur; cur = [];
    for (const p of prev) for (let k = 0; k < 4; k++) visit(k === 0 ? p + 1 : k === 1 ? p - 1 : k === 2 ? p + W : p - W, d);
  }
  return dist;
}
// p 둘레(맨해튼 거리 3 안)에 돌이 하나도 없나
function emptyArea(pos, p, r = 3) {
  const [x, y] = pos.xy(p), n = pos.n;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r + Math.abs(dy); dx <= r - Math.abs(dy); dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
    const k = pos.col[pos.pt(xx, yy)];
    if (k === BLACK || k === WHITE) return false;
  }
  return true;
}
// p 가 q 의 8 이웃인가
const near8 = (p, q, W) => { const d = p - q; return d === 1 || d === -1 || d === W || d === -W || d === W + 1 || d === W - 1 || d === -W + 1 || d === -W - 1; };
// 선(가장자리에서 몇 번째 줄인지, 0부터)
const lineOf = (pos, p) => { const [x, y] = pos.xy(p), n = pos.n; return Math.min(x, y, n - 1 - x, n - 1 - y); };

class Search {
  constructor(pos, { komi = 6.5, seed = 1 } = {}) {
    this.root0 = pos.clone();
    this.komi = komi;
    this.po = new Playout(pos.n, seed);
    this.scratch = pos.clone();
    this.amaf = new Uint8Array(pos.S);
    this.own = new Uint8Array(pos.S);
    this.ownSum = new Float64Array(pos.S);    // 흑 +1, 백 −1 을 더한 것
    this.ownN = 0;
    this.scoreSum = 0;
    this.root = new Node(pos.last, 3 - pos.toPlay);
    this.playouts = 0;
    this.expand(this.root, this.root0);
  }
  // 펼치기: 둘 수 있는 모든 수(자기 눈 빼고)를 아이로, 앞선 지식으로 처음 값을 준다
  expand(node, pos) {
    const c = pos.toPlay, W = pos.W, kids = [], byPt = new Map();
    for (let i = 0; i < pos.ne; i++) {
      const p = pos.empt[i];
      if (pos.isEye(p, c) || !pos.legal(p, c)) continue;
      const k = new Node(p, c);
      kids.push(k); byPt.set(p, k);
    }
    // 단수 처리: 판 전체의 단수 사슬
    const buf = [], seen = new Set();
    for (let p = 0; p < pos.S; p++) {
      const k = pos.col[p];
      if ((k === BLACK || k === WHITE) && !seen.has(pos.head[p])) { seen.add(pos.head[p]); atariMoves(pos, p, c, buf); }
    }
    for (let i = 0; i < buf.length; i += 2) { const k = byPt.get(buf[i]); if (k) { const v = buf[i + 1] > 1 ? MC.PRIOR_CAPN : MC.PRIOR_CAP1; k.pn += v; k.pw += v; } }
    const cfg = pos.last ? cfgDist(pos, pos.last) : null;
    for (const k of kids) {
      const p = k.mv;
      if (pos.last && near8(p, pos.last, W) && pat3Match(pos, p)) { k.pn += MC.PRIOR_PAT3; k.pw += MC.PRIOR_PAT3; }
      if (cfg && cfg[p] >= 1 && cfg[p] <= 3) { const v = MC.PRIOR_CFG[cfg[p] - 1]; k.pn += v; k.pw += v; }
      const h = lineOf(pos, p);
      if (h <= 2 && pos.n >= 9 && emptyArea(pos, p)) { k.pn += MC.PRIOR_EMPTY; if (h === 2) k.pw += MC.PRIOR_EMPTY; }
      if (pos.selfAtari(p, c) > 0) k.pn += MC.PRIOR_SELFATARI;
    }
    if (!kids.length) kids.push(new Node(PASS, c));
    node.kids = kids;
  }
  // 고르기(같은 값이면 무작위)
  select(node) {
    const ks = node.kids, L = ks.length, st = this.po.rng.int(L);
    let best = null, bv = -1;
    for (let i = 0; i < L; i++) { const k = ks[(st + i) % L], v = k.urgency(); if (v > bv) { bv = v; best = k; } }
    return best;
  }
  // 플레이아웃 한 번
  step() {
    const pos = this.scratch.copyFrom(this.root0), amaf = this.amaf;
    amaf.fill(0);
    const path = [this.root];
    let node = this.root, passes = 0;
    while (node.kids && passes < 2) {
      const k = this.select(node);
      path.push(k);
      if (k.mv === PASS) { pos.pass(); passes++; }
      else { if (!amaf[k.mv]) amaf[k.mv] = k.c; pos.play(k.mv, k.c); passes = 0; }
      node = k;
      if (!node.kids && node.n >= MC.EXPAND && passes < 2) this.expand(node, pos);
    }
    const score = this.po.run(pos, amaf, this.own) - this.komi;
    const win = score > 0 ? BLACK : WHITE;
    const ref = this.ownN ? this.scoreSum / this.ownN : 0;
    const vB = (score > 0 ? 0.7 : 0) + 0.3 * (0.5 + 0.5 * Math.tanh((score - ref) / pos.n)), vW = 1 - vB;     // 흑에게 값
    for (let i = path.length - 1; i >= 0; i--) {
      const nd = path[i];
      nd.n++;
      nd.w += nd.c === BLACK ? vB : vW;
      if (nd.c === win) nd.x++;
      if (nd.kids) for (const k of nd.kids) if (k.mv !== PASS && amaf[k.mv] === k.c) { k.an++; k.aw += k.c === BLACK ? vB : vW; }
    }
    // 집 주인 모으기(판 전체)
    const own = this.own, sum = this.ownSum;
    for (let p = 0; p < own.length; p++) { const o = own[p]; if (o === 1) sum[p] += 1; else if (o === 2) sum[p] -= 1; }
    this.ownN++;
    this.scoreSum += score;
    this.playouts++;
  }
  // 플레이아웃 n 번(또는 시간 ms 까지, 또는 shouldStop() 이 참일 때까지)
  run(n, ms = 1e9, shouldStop = null) {
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      this.step();
      if ((i & 63) === 63) {
        if (Date.now() - t0 > ms) break;
        if (shouldStop && shouldStop(this, n - i - 1)) break;
      }
    }
    return this;
  }
  // 가장 많이 가 본 수(아이들을 많이 간 차례로)
  ranked() {
    return this.root.kids.slice().sort((a, b) => b.n - a.n || b.x / Math.max(1, b.n) - a.x / Math.max(1, a.n));
  }
  best() { const r = this.ranked(); return r.length ? r[0] : null; }
  // 둘 차례에서 본 승률(0~1)
  winrate(k = this.best()) { return k && k.n ? k.x / k.n : 0.5; }
  // 점마다 흑 집이 될 가능성(−1 백 ~ +1 흑)
  owner() { const o = new Float32Array(this.root0.S); if (this.ownN) for (let p = 0; p < o.length; p++) o[p] = this.ownSum[p] / this.ownN; return o; }
  // 평균 면적 차(흑 − 백 − 덤)
  meanScore() { return this.ownN ? this.scoreSum / this.ownN : 0; }
  // 더 해 봐도 1등이 바뀌지 않으면 그만(남은 횟수를 2등이 다 가져도 못 따라옴)
  static settled(s, left) {
    const r = s.root.kids;
    if (r.length < 2) return true;
    let a = 0, b = 0;
    for (const k of r) { if (k.n > a) { b = a; a = k.n; } else if (k.n > b) b = k.n; }
    return a - b > left;
  }
}
