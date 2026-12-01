// ───────────────────────── 계가·삶 판정 ─────────────────────────
// 계가(우리나라 규칙과 같은 집 세기): 죽은 돌을 들어낸 뒤 한 색으로만 둘러싸인 빈 곳이 그 색의 집.
// 집 + 잡은 돌(따낸 돌 + 죽은 돌) — 백은 덤을 더한다. 두 색이 함께 닿은 빈 곳(공배·빅)은 누구 집도 아니다.
function territoryScore(pos, dead, komi = 6.5) {
  const W = pos.W, S = pos.S, col = pos.col.slice();
  let deadB = 0, deadW = 0;
  for (const p of dead || []) { if (col[p] === BLACK) { deadB++; col[p] = EMPTY; } else if (col[p] === WHITE) { deadW++; col[p] = EMPTY; } }
  const terr = new Uint8Array(S), seen = new Uint8Array(S);
  let tb = 0, tw = 0;
  for (let p = 0; p < S; p++) {
    if (col[p] !== EMPTY || seen[p]) continue;
    const reg = [p];
    seen[p] = 1;
    let sb = 0, sw = 0;
    for (let i = 0; i < reg.length; i++) {
      const q = reg[i];
      for (let d = 0; d < 4; d++) {
        const r = d === 0 ? q + 1 : d === 1 ? q - 1 : d === 2 ? q + W : q - W;
        const k = col[r];
        if (k === EMPTY) { if (!seen[r]) { seen[r] = 1; reg.push(r); } }
        else if (k === BLACK) sb = 1; else if (k === WHITE) sw = 1;
      }
    }
    const o = sb && !sw ? BLACK : sw && !sb ? WHITE : 0;
    if (o) for (const q of reg) terr[q] = o;
    if (o === BLACK) tb += reg.length; else if (o === WHITE) tw += reg.length;
  }
  const capB = pos.cap[BLACK] + deadW, capW = pos.cap[WHITE] + deadB;
  const black = tb + capB, white = tw + capW + komi;
  return { tb, tw, capB, capW, deadB, deadW, black, white, diff: black - white, terr };
}
// 결과 글: ‘흑 3.5집 승’, ‘백 0.5집 승’
function resultText(diff) {
  if (diff === 0) return '비김';
  const v = Math.abs(diff);
  return `${diff > 0 ? '흑' : '백'} ${Number.isInteger(v) ? v : v.toFixed(1)}집 승`;
}

// 무조건 삶(Benson 1976): 색 c 의 사슬 가운데 상대가 몇 수를 두든(우리가 한 수도 안 두어도) 잡히지 않는 것들 → 대표점 Set.
// c 가 아닌 점(빈 점·상대 돌)이 이어진 곳(영역)마다, 그 빈 점이 모두 어떤 사슬의 활로면 그 사슬의 ‘살아 있는 영역’.
// 살아 있는 영역이 둘 미만인 사슬을 빼고, 빠진 사슬에 닿은 영역을 빼기를 더 바뀌지 않을 때까지
function bensonAlive(pos, c) {
  const W = pos.W, S = pos.S, col = pos.col;
  const regOf = new Int32Array(S).fill(-1), regs = [];
  for (let p = 0; p < S; p++) {
    if (col[p] === EDGE || col[p] === c || regOf[p] >= 0) continue;
    const id = regs.length, pts = [p], nb = new Set();
    regOf[p] = id;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      for (let d = 0; d < 4; d++) {
        const r = d === 0 ? q + 1 : d === 1 ? q - 1 : d === 2 ? q + W : q - W;
        const k = col[r];
        if (k === EDGE) continue;
        if (k === c) nb.add(pos.head[r]);
        else if (regOf[r] < 0) { regOf[r] = id; pts.push(r); }
      }
    }
    regs.push({ pts, empty: pts.filter(q => col[q] === EMPTY), nb, live: true });
  }
  const chains = new Set();
  for (let p = 0; p < S; p++) if (col[p] === c) chains.add(pos.head[p]);
  // 영역 r 이 사슬 h 에 살아 있는가: r 의 빈 점이 모두 h 에 맞닿음
  const touches = (h, q) => {
    for (let d = 0; d < 4; d++) { const r = d === 0 ? q + 1 : d === 1 ? q - 1 : d === 2 ? q + W : q - W; if (col[r] === c && pos.head[r] === h) return true; }
    return false;
  };
  const vitalTo = regs.map(r => new Set([...r.nb].filter(h => r.empty.every(q => touches(h, q)))));
  for (;;) {
    let changed = false;
    for (const h of [...chains]) {
      let v = 0;
      regs.forEach((r, i) => { if (r.live && vitalTo[i].has(h)) v++; });
      if (v < 2) { chains.delete(h); changed = true; }
    }
    regs.forEach(r => { if (r.live && [...r.nb].some(h => !chains.has(h))) { r.live = false; changed = true; } });
    if (!changed) break;
  }
  return chains;
}
