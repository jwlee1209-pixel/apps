// ───────────────────────── AI 두기·힌트·형세·죽은 돌·복기 ─────────────────────────
// 판 상태 { n, setup:[[점, 색]…](접바둑 돌·문제), moves:[점…](PASS=0) } 에서 판을 다시 만들어 찾는다.
// 찾기는 조금씩(BATCH 번) 나누어 하고 사이마다 yieldFn 을 기다린다 — 작업자(worker)에서는 ‘그만’ 메시지를 받고,
// 화면에서 직접 돌릴 때는 화면이 멈추지 않게.
const AI_LEVELS = {
  1: { name: '입문', po: { 9: 150, 13: 120, 19: 100 }, ms: 1500, pick: true, resign: false },
  2: { name: '초급', po: { 9: 1000, 13: 800, 19: 700 }, ms: 3000, pick: false, resign: false },
  3: { name: '중급', po: { 9: 5000, 13: 3500, 19: 3000 }, ms: 6000, pick: false, resign: true },
  4: { name: '상급', po: { 9: 30000, 13: 20000, 19: 15000 }, ms: 10000, pick: false, resign: true },
};
const BATCH = 256;

function buildPos(st) {
  const pos = new Pos(st.n);
  for (const [p, c] of st.setup || []) pos.put(p, c);
  pos.toPlay = st.first || BLACK;
  for (const m of st.moves || []) { if (m === PASS) pos.pass(); else pos.play(m, pos.toPlay); }
  return pos;
}
// 정해진 횟수·시간까지 나누어 찾기
async function runSearch(s, playouts, ms, { onProgress, shouldStop, yieldFn } = {}) {
  const t0 = Date.now();
  let lastP = t0;
  while (s.playouts < playouts && Date.now() - t0 < ms) {
    s.run(Math.min(BATCH, playouts - s.playouts));
    if (shouldStop && shouldStop()) break;
    if (Search.settled(s, playouts - s.playouts) && s.playouts > playouts * 0.3) break;     // 1등이 굳었다
    if (onProgress && Date.now() - lastP > 250) { lastP = Date.now(); onProgress(s); }
    if (yieldFn) await yieldFn();
  }
  return s;
}
// 위에서부터 k 수: [{ mv, n, wr(둘 차례 승률) }]
function topMoves(s, k = 3) {
  return s.ranked().filter(x => x.n > 0).slice(0, k).map(x => ({ mv: x.mv, n: x.n, wr: x.x / x.n }));
}
// 아직 누구 집인지 정해지지 않은 빈 점 수(눈 빼고, 주인 쪽으로 th 미만 기운 곳)
function unsettled(pos, owner, th = 0.85) {
  let k = 0;
  for (let i = 0; i < pos.ne; i++) {
    const p = pos.empt[i];
    if (pos.isEye(p, BLACK) || pos.isEye(p, WHITE)) continue;
    if (Math.abs(owner[p]) < th) k++;
  }
  return k;
}
const settledBoard = (pos, owner) => unsettled(pos, owner) === 0;
// 죽은 돌: 사슬마다 돌 자리의 주인 평균이 상대 쪽으로 0.5 넘게 기울면
function deadFromOwner(pos, owner, th = 0.5) {
  const dead = new Set(), seen = new Set();
  for (let p = 0; p < pos.S; p++) {
    const k = pos.col[p];
    if (k !== BLACK && k !== WHITE) continue;
    const h = pos.head[p];
    if (seen.has(h)) continue;
    seen.add(h);
    const st = pos.stones(h);
    const m = st.reduce((a, q) => a + owner[q], 0) / st.length * (k === BLACK ? 1 : -1);
    if (m < -th) st.forEach(q => dead.add(q));
  }
  return dead;
}
// AI 한 수: { move, wr, top, owner, playouts, resign, pass, why }
async function aiMove(st, opt = {}, hooks = {}) {
  const pos = buildPos(st), lv = AI_LEVELS[opt.level || 2], n = pos.n;
  const komi = st.komi != null ? st.komi : 6.5;
  const s = new Search(pos, { komi, seed: opt.seed || (Date.now() & 0x7fffffff) });
  const po = opt.playouts || lv.po[n] || lv.po[19];
  await runSearch(s, po, opt.ms || lv.ms, hooks);
  const me = pos.toPlay, owner = s.owner(), top = topMoves(s, 5);
  const best = s.best();
  const res = { move: best ? best.mv : PASS, wr: s.winrate(best), top: top.slice(0, 3), owner: Array.from(owner), playouts: s.playouts, resign: false, pass: false, why: '' };
  // 상대가 쉬었고 지금 세어 이기면 쉰다
  if (pos.last === PASS && pos.moves > 0) {
    const dead = deadFromOwner(pos, owner);
    const sc = territoryScore(pos, dead, komi);
    if ((sc.diff > 0) === (me === BLACK)) { res.move = PASS; res.pass = true; res.why = 'win-count'; return res; }
  }
  // 더 둘 곳이 없으면(남은 곳이 다 정해짐) 쉰다 — 자기 집을 메우면 집이 준다(우리나라 계가)
  const loose = pos.moves > n * 2 ? unsettled(pos, owner) : 99;
  if (loose === 0) { res.move = PASS; res.pass = true; res.why = 'settled'; return res; }
  // 끝내기 막바지(정해지지 않은 곳이 둘 이하)에 가장 좋은 수가 이미 굳은 집 안(자기 집 메우기·상대 집에 죽을 돌)이면 쉰다
  if (best && best.mv !== PASS && loose <= 2 && Math.abs(owner[best.mv]) > 0.9 && !pos.ataris().length) {
    res.move = PASS; res.pass = true; res.why = 'territory'; return res;
  }
  if (lv.resign && pos.moves > n * n / 3 && res.wr < 0.04 && s.playouts >= po * 0.5) { res.resign = true; res.why = 'hopeless'; return res; }
  // 입문: 위 몇 수 가운데 가 본 횟수에 비례해 고른다(가끔 덜 좋은 수)
  if (lv.pick && top.length > 1) {
    const cand = top.filter(x => x.n >= 3), tot = cand.reduce((a, x) => a + x.n, 0);
    let r = (opt.rand != null ? opt.rand : Math.random()) * tot;
    for (const x of cand) { r -= x.n; if (r <= 0) { res.move = x.mv; res.wr = x.wr; break; } }
  }
  return res;
}
// 힌트: 위 세 수와 승률(둘 차례), 형세
async function aiHint(st, opt = {}, hooks = {}) {
  const pos = buildPos(st), komi = st.komi != null ? st.komi : 6.5;
  const s = new Search(pos, { komi, seed: opt.seed || 7 });
  await runSearch(s, opt.playouts || { 9: 4000, 13: 3000, 19: 2500 }[pos.n] || 2500, opt.ms || 5000, hooks);
  return { top: topMoves(s, 3), wr: s.winrate(), owner: Array.from(s.owner()), score: s.meanScore(), playouts: s.playouts };
}
// 형세 판단: 점마다 주인, 죽은 돌, 그것으로 센 집(흑 − 백)
async function aiEstimate(st, opt = {}, hooks = {}) {
  const pos = buildPos(st), komi = st.komi != null ? st.komi : 6.5;
  const s = new Search(pos, { komi, seed: opt.seed || 11 });
  await runSearch(s, opt.playouts || { 9: 2500, 13: 2000, 19: 1500 }[pos.n] || 1500, opt.ms || 4000, hooks);
  const owner = s.owner(), dead = deadFromOwner(pos, owner);
  const sc = territoryScore(pos, dead, komi);
  // 아직 정해지지 않은 빈 곳은 주인 쪽으로 기운 만큼(0.5 넘으면) 그 집으로 친다
  let tb = 0, tw = 0;
  for (let p = 0; p < pos.S; p++) {
    if (pos.col[p] === EDGE) continue;
    const empty = pos.col[p] === EMPTY || dead.has(p);
    if (!empty) continue;
    if (owner[p] > 0.5) tb++; else if (owner[p] < -0.5) tw++;
  }
  const diff = tb + sc.capB - (tw + sc.capW + komi);
  return { owner: Array.from(owner), dead: [...dead], diff, wr: s.winrate(), playouts: s.playouts };
}
// 끝난 판의 죽은 돌 짐작
async function aiDead(st, opt = {}, hooks = {}) {
  const pos = buildPos(st), komi = st.komi != null ? st.komi : 6.5;
  const s = new Search(pos, { komi, seed: opt.seed || 13 });
  await runSearch(s, opt.playouts || { 9: 3000, 13: 2500, 19: 2000 }[pos.n] || 2000, opt.ms || 5000, hooks);
  const owner = s.owner();
  return { dead: [...deadFromOwner(pos, owner)], owner: Array.from(owner) };
}
// 복기: 수마다 그 수를 두기 전 판을 찾아 둔 사람 쪽 승률이 얼마나 떨어졌나·더 좋은 수.
// onItem(i, { before(흑 승률), best, bestWr }) 로 하나씩 알린다
async function aiReview(st, opt = {}, hooks = {}) {
  const moves = st.moves || [], out = [];
  const po = opt.playouts || { 9: 1500, 13: 1000, 19: 700 }[st.n] || 700;
  for (let i = 0; i <= moves.length; i++) {
    if (hooks.shouldStop && hooks.shouldStop()) break;
    const sub = { ...st, moves: moves.slice(0, i) };
    const pos = buildPos(sub);
    if (pos.passes >= 2) break;
    const s = new Search(pos, { komi: st.komi != null ? st.komi : 6.5, seed: 100 + i });
    await runSearch(s, po, opt.ms || 4000, { yieldFn: hooks.yieldFn, shouldStop: hooks.shouldStop });
    const b = s.best(), wr = s.winrate(b);
    const item = { i, toPlay: pos.toPlay, black: pos.toPlay === BLACK ? wr : 1 - wr, best: b ? b.mv : PASS, bestWr: wr, top: topMoves(s, 3) };
    out.push(item);
    if (hooks.onItem) hooks.onItem(item);
  }
  return out;
}
