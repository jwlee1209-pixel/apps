// ───────────────────────── 기록 합치기(두 기기에서 따로 연습했을 때) · 연속 학습 일수 ─────────────────────────
// a·b: 같은 꼴의 기록. 더 나중에 바뀐 쪽을 바탕으로, 다른 쪽에만 있거나 더 많이 한 것을 더한다
function mergeStore(a, b) {
  const cp = x => JSON.parse(JSON.stringify(x || {}));
  const newer = (b && b.ts || 0) > (a && a.ts || 0) ? b : a, older = newer === a ? b : a;
  const o = cp(newer), old = cp(older);
  for (const k of ['days', 'cards', 'log', 'weak', 'focus', 'fol', 'pcards', 'qa']) { o[k] = o[k] || {}; old[k] = old[k] || {}; }
  o.mine = Array.isArray(o.mine) ? o.mine : [];
  o.pown = Array.isArray(o.pown) ? o.pown : [];
  o.cycle = Math.max(o.cycle || 1, old.cycle || 1);
  for (const [d, e] of Object.entries(old.days)) {
    const x = o.days[d];
    if (!x) o.days[d] = e;
    else if ((e.n || 0) > (x.n || 0)) o.days[d] = Object.assign({}, e, { cy: Math.max(e.cy || 0, x.cy || 0) });
    else x.cy = Math.max(x.cy || 0, e.cy || 0);
  }
  for (const [k, c] of Object.entries(old.cards)) { const x = o.cards[k]; if (!x || (c.n || 0) > (x.n || 0)) o.cards[k] = c; }
  for (const [k, l] of Object.entries(old.log)) {
    const x = o.log[k];
    o.log[k] = x ? mergeLog(x, l) : l;
  }
  for (const [w, e] of Object.entries(old.weak)) {
    const x = o.weak[w];
    o.weak[w] = x ? Object.assign({}, e, x, { n: Math.max(x.n || 0, e.n || 0), ok: Math.max(x.ok || 0, e.ok || 0), l: Math.max(x.l || 0, e.l || 0) }) : e;
  }
  for (const [f, e] of Object.entries(old.focus)) { const x = o.focus[f]; if (!x || (e.n || 0) > (x.n || 0)) o.focus[f] = e; }
  for (const [id, e] of Object.entries(old.fol)) { const x = o.fol[id]; if (!x || (e.n || 0) > (x.n || 0)) o.fol[id] = e; }
  const ids = new Set(o.mine.map(m => m && m.id));
  for (const m of old.mine || []) if (m && m.id && !ids.has(m.id)) o.mine.push(m);
  // 핵심 패턴: 카드는 더 많이 한 쪽, 내 문장은 합치고, 오늘의 패턴은 더 나중 날(같은 날이면 마친 쪽)
  for (const [k, c] of Object.entries(old.pcards)) { const x = o.pcards[k]; if (!x || (c.n || 0) > (x.n || 0)) o.pcards[k] = c; }
  const pids = new Set(o.pown.map(m => m && m.id));
  for (const m of Array.isArray(old.pown) ? old.pown : []) if (m && m.id && !pids.has(m.id)) o.pown.push(m);
  const d1 = o.pday, d2 = old.pday;
  if (d2 && (!d1 || d2.d > d1.d)) o.pday = d2;
  else if (d1 && d2 && d1.d === d2.d) o.pday = Object.assign({}, d1, { done: !!(d1.done || d2.done) });
  // 즉문즉답: 질문마다 더 많이 답한 쪽
  for (const [k, c] of Object.entries(old.qa)) { const x = o.qa[k]; if (!x || (c.n || 0) > (x.n || 0)) o.qa[k] = c; }
  const s1 = o.streak || {}, s2 = old.streak || {};
  if ((s2.last || 0) > (s1.last || 0)) o.streak = s2;
  o.ts = Math.max(a && a.ts || 0, b && b.ts || 0);
  return o;
}
// 하루 기록 합치기: 숫자(말한 수·시간·즉문즉답 qn·qok·qms)는 큰 쪽, 참·거짓(마침)은 어느 한쪽이라도
function mergeLog(x, l) {
  const o = Object.assign({}, l, x);
  for (const f of Object.keys(o)) {
    const a = x[f], b = l[f];
    if (typeof a === 'number' || typeof b === 'number') o[f] = Math.max(a || 0, b || 0);
    else if (typeof a === 'boolean' || typeof b === 'boolean') o[f] = !!(a || b);
  }
  return o;
}
// 연속 학습 일수: 날마다 남긴 기록(마친 날)에서 센다 — 오늘 안 했으면 어제까지
function streakFromLog(log, t) {
  let k = log && log[t] && log[t].done ? t : t - 1, n = 0;
  while (log && log[k] && log[k].done) { n++; k--; }
  return n;
}
