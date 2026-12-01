// ───────────────────────── 문제 판 읽기 ─────────────────────────
// 그림(X 흑·O 백·x o 영역 안 돌·‘,’ 영역 안 빈 점·그 밖 빈 점) → { pos, region(영역 점 목록) }
function parseBoard(rows, size) {
  const g = rows.map(r => r.replace(/\s+/g, ''));
  const n = size || g.length, pos = new Pos(n), region = [];
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) {
    const ch = g[y][x], p = pos.pt(x, y);
    if (ch === 'X' || ch === 'x') pos.put(p, BLACK);
    else if (ch === 'O' || ch === 'o') pos.put(p, WHITE);
    if (ch === ',' || ch === 'x' || ch === 'o') region.push(p);
  }
  return { pos, region };
}
const colorOf = s => (s === 'W' ? WHITE : BLACK);
// 문제(또는 배우기의 solve 단계) → 풀이에 쓸 것: { pos, kind, A(잡는 쪽), t(목표 돌), region, me(둘 차례) }
function probSpec(item) {
  const { pos, region } = parseBoard(item.board, item.size);
  pos.toPlay = colorOf(item.toPlay);
  const t = nameToPt(pos, item.target), me = pos.toPlay;
  let A;
  if (item.kind === 'life') A = item.want === 'live' ? 3 - me : me;
  else A = item.defend ? 3 - me : me;
  return { pos, kind: item.kind, A, t, region, me, esc: item.esc, n: item.n, net: item.net };
}
// 이 판에서 둘 차례가 목표를 이루나. used: 공격이 이미 둔 수(잡기 문제의 ‘몇 수 안에’)
function probWins(pos, spec, used = 0) {
  const r = spec.kind === 'life' ? solveLife(pos, spec.t, spec.A, spec.region) : solveCapture(pos, spec.t, spec.A, capOpts(spec, used));
  return { meWins: pos.toPlay === spec.A ? r.aWins : !r.aWins, best: r.best, aWins: r.aWins };
}
// 목표를 이미 이루었나: 잡기는 목표가 따내짐, 사활은 따내짐(잡기) 또는 무조건 삶(살기)
function probDone(pos, spec) {
  const D = 3 - spec.A;
  if (pos.col[spec.t] !== D) return spec.A;               // 잡는 쪽이 이김
  if (spec.kind === 'life' && bensonAlive(pos, D).has(pos.head[spec.t])) return D;
  if (spec.kind === 'cap' && pos.libCount(pos.head[spec.t], 6) >= (spec.esc || 3)) return D;
  return 0;
}
