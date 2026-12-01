// ───────────────────────── 수읽기(문제·배우기용) ─────────────────────────
// 1) 잡기(capSearch): 공격하는 쪽(A)이 목표 사슬을 따낼 수 있나. 공격은 목표의 활로와 그 둘레(장문·축), 막는 쪽은 활로로
//    늘기·목표에 붙은 공격 돌 가운데 단수인 것 따내기. 활로가 넷이 되면 달아난 것으로 본다. 축·장문·환격·촉촉수를 읽는다.
// 2) 사활(ldSearch): 정한 영역(region) 안에서만 두며(+ 한 수 쉼), 목표 사슬이 따내지면 죽음, 무조건 삶(Benson)이면 삶,
//    둘 다 쉬면 남은 것은 삶(빅 포함). 같은 판은 다시 읽지 않는다(그 판 + 둘 차례 + 쉰 수로 기억). 읽는 길에 같은 판이
//    다시 나오는 수(패의 되풀이)는 두지 않는다. 문제는 패 없이 만든다.
// 둘 다 node 예산(budget)을 넘으면 SolverLimit 를 던진다 — 시험에서 문제가 너무 크지 않은지 본다.
class SolverLimit extends Error {}
const NB4 = (p, W) => [p + 1, p - 1, p + W, p - W];

// 잡기 ── pos.toPlay 가 둘 차례. A 가 이기면(목표를 따냄) true. am: 공격이 둘 수 있는 남은 수(문제의 ‘몇 수 안에’)
function capSearch(pos, t, A, ctx, am) {
  if (pos.col[t] !== 3 - A) return true;
  if (--ctx.budget < 0) throw new SolverLimit('capture');
  const D = 3 - A, h = pos.head[t], L = pos.libCount(h, ctx.esc);
  if (L >= ctx.esc) return false;
  const toA = pos.toPlay === A;
  if (toA && am <= 0) return false;
  const key = posKey(pos, 0) + '|' + am;
  const hit = ctx.tt.get(key);
  if (hit !== undefined) return hit;
  const moves = toA ? capAttacks(pos, h, A, ctx.net) : capDefends(pos, h, D);
  let res;
  if (!moves.length) {
    if (toA) res = false;
    else { const c = pos.clone(); c.pass(); res = capSearch(c, t, A, ctx, am); if (ctx.top === pos) ctx.best = PASS; }
  } else {
    res = !toA;
    for (const m of moves) {
      const c = pos.clone(); c.play(m, pos.toPlay);
      const r = capSearch(c, t, A, ctx, toA ? am - 1 : am);
      if (toA && r) { res = true; if (ctx.top === pos) ctx.best = m; break; }
      if (!toA && !r) { res = false; if (ctx.top === pos) ctx.best = m; break; }
    }
    if (ctx.top === pos && ctx.best === PASS) ctx.best = moves[0];
  }
  ctx.tt.set(key, res);
  return res;
}
// 공격 후보: 목표에 붙은 우리 사슬이 단수면 살리기, 목표 활로(두어서 자충이 아닌 것 먼저),
// net 이면 활로가 둘일 때 그 활로의 이웃·대각선 빈 점(장문)
function capAttacks(pos, h, A, net) {
  const W = pos.W, libs = pos.libList(h), out = [], seen = new Set();
  const add = p => { if (!seen.has(p) && pos.legal(p, A)) { seen.add(p); out.push(p); } };
  const own = new Set();
  for (const s of pos.stones(h)) for (const q of NB4(s, W)) if (pos.col[q] === A) own.add(pos.head[q]);
  for (const g of own) if (pos.atariLib(g)) { const buf = []; atariMoves(pos, g, A, buf); for (let i = 0; i < buf.length; i += 2) add(buf[i]); }
  const scored = libs.map(p => ({ p, sa: pos.selfAtari(p, A) })).sort((a, b) => (a.sa > 0) - (b.sa > 0));
  for (const x of scored) add(x.p);
  if (net && libs.length === 2) {
    for (const l of libs) for (const q of [l + 1, l - 1, l + W, l - W, l + W + 1, l + W - 1, l - W + 1, l - W - 1]) if (pos.col[q] === EMPTY) add(q);
  }
  return out;
}
// 막기 후보: 목표에 붙은 공격 사슬 중 단수인 것 따내기, 활로로 늘기(늘어서 활로가 많아지는 차례, 둘 이상일 때만)
function capDefends(pos, h, D) {
  const W = pos.W, out = [], seen = new Set();
  const add = p => { if (!seen.has(p) && pos.legal(p, D)) { seen.add(p); out.push(p); } };
  const opp = new Set();
  for (const s of pos.stones(h)) for (const q of NB4(s, W)) if (pos.col[q] === 3 - D) opp.add(pos.head[q]);
  for (const g of opp) { const a = pos.atariLib(g); if (a) add(a); }
  const libs = pos.libList(h).map(p => {
    if (!pos.legal(p, D)) return { p, n: 0 };
    const c = pos.clone(); c.play(p, D);
    return { p, n: c.col[p] === D ? c.libCount(c.head[p], 6) : 0 };
  }).sort((a, b) => b.n - a.n);
  for (const x of libs) if (x.n >= 2) add(x.p);
  return out;
}
// 잡기 문제 풀기: { aWins(공격이 n 수 안에 따냄), best(둘 차례의 수) }. esc: 활로가 이만큼이면 달아난 것, n: 공격 수, net: 장문 수도 읽기
function solveCapture(pos, t, A, { budget = 200000, esc = 3, n = 8, net = false } = {}) {
  const ctx = { budget, esc, net, tt: new Map(), best: PASS, top: pos };
  const aWins = capSearch(pos, t, A, ctx, n);
  return { aWins, best: ctx.best, nodes: budget - ctx.budget };
}

// 사활 ── 판 열쇠(돌 + 둘 차례 + 패 + 쉰 수)
function posKey(pos, passes) {
  let s = '';
  const n = pos.n, W = pos.W;
  for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) s += pos.col[y * W + x];
  return s + '|' + pos.toPlay + '|' + pos.ko + '|' + passes;
}
function ldAlive(pos, t, D) {
  if (pos.col[t] !== D) return false;
  return bensonAlive(pos, D).has(pos.head[t]);
}
// A(죽이는 쪽)가 이기면 true
function ldSearch(pos, ctx, passes, path) {
  const { t, A, region } = ctx, D = 3 - A;
  if (pos.col[t] !== D) return true;
  if (ldAlive(pos, t, D)) return false;
  if (passes >= 2) return false;
  const key = posKey(pos, passes);
  const hit = ctx.tt.get(key);
  if (hit !== undefined) return hit;
  if (--ctx.budget < 0) throw new SolverLimit('life');
  const toA = pos.toPlay === A, c0 = pos.toPlay;
  const moves = ldMoves(pos, ctx);
  let res = !toA;      // 공격 차례면 이기는 수가 없을 때 짐(false), 막는 차례면 살릴 수가 없을 때 공격이 이김(true)
  const bare = posKey(pos, 0).replace(/\|\d+$/, '');
  path.add(bare);
  for (const m of moves) {
    const c = pos.clone();
    if (m === PASS) c.pass(); else c.play(m, c0);
    if (m !== PASS && path.has(posKey(c, 0).replace(/\|\d+$/, ''))) continue;      // 같은 판 되풀이
    const r = ldSearch(c, ctx, m === PASS ? passes + 1 : 0, path);
    if (toA && r) { res = true; if (ctx.top === pos) ctx.best = m; break; }
    if (!toA && !r) { res = false; if (ctx.top === pos) ctx.best = m; break; }
  }
  path.delete(bare);
  ctx.tt.set(key, res);
  return res;
}
// 영역 안의 둘 수 있는 수(따내기·단수 먼저, 그다음 영역 안 빈 이웃이 많은 곳 — 눈 모양의 급소), 마지막에 한 수 쉼
function ldMoves(pos, ctx) {
  const c = pos.toPlay, W = pos.W, out = [];
  for (const p of ctx.region) {
    if (pos.col[p] !== EMPTY || !pos.legal(p, c)) continue;
    let sc = 0;
    for (const q of NB4(p, W)) {
      const k = pos.col[q];
      if (k === EMPTY && ctx.inRegion[q]) sc += 1;
      else if (k === 3 - c) { const a = pos.atariLib(pos.head[q]); if (a === p) sc += 10; }
      else if (k === c) { if (pos.atariLib(pos.head[q]) === p) sc += 6; }
    }
    if (pos.selfAtari(p, c) > 1) sc -= 5;
    out.push({ p, sc });
  }
  out.sort((a, b) => b.sc - a.sc);
  const r = out.map(x => x.p);
  r.push(PASS);
  return r;
}
// 사활 문제 풀기: A(죽이는 쪽)가 이기나, 둘 차례의 가장 좋은 수
function solveLife(pos, t, A, region, { budget = 400000 } = {}) {
  const inRegion = new Uint8Array(pos.S);
  for (const p of region) inRegion[p] = 1;
  const ctx = { t, A, region, inRegion, tt: new Map(), budget, best: PASS, top: pos };
  const aWins = ldSearch(pos, ctx, pos.passes > 0 ? 1 : 0, new Set());
  return { aWins, best: ctx.best, nodes: budget - ctx.budget };
}
// 둘 차례에서 이기는 수 모두(문제 검사·다른 정답 인정용). kind: 'cap' | 'life'
function winningMoves(pos, prob) {
  const me = pos.toPlay, out = [];
  const meWins = r => (me === prob.A ? r.aWins : !r.aWins);
  const cand = prob.kind === 'life' ? prob.region.filter(p => pos.col[p] === EMPTY) : allEmpty(pos);
  for (const m of cand) {
    if (!pos.legal(m, me)) continue;
    const c = pos.clone(); c.play(m, me);
    const r = prob.kind === 'life' ? solveLife(c, prob.t, prob.A, prob.region) : solveCapture(c, prob.t, prob.A, capOpts(prob, me === prob.A ? 1 : 0));
    if (meWins(r)) out.push(m);
  }
  return out;
}
// 문제의 잡기 설정. used: 공격이 이미 둔 수
function capOpts(prob, used = 0) { return { esc: prob.esc || 3, n: (prob.n || 8) - used, net: !!prob.net }; }
function allEmpty(pos) { const out = []; for (let i = 0; i < pos.ne; i++) out.push(pos.empt[i]); return out.sort((a, b) => a - b); }
