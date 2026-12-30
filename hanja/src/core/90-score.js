// ───────────────────────── 예상 점수(어림) ─────────────────────────
// 글자마다 지금 기억할 확률(복습 기록이 있으면 그것, 없으면 실력 재기·가려내기 어림)로 유형별 맞을 확률을 셈한다

function scoreOf(st, now) {
  const lv = st.set.goal; if (lv < 0) return null;
  const want = new Set(st.want), guess = LEVELS.map((_, i) => guessKnown(st, i) * 0.95), readP = o => { const r = recallNow(st, 'r' + o.c, now); return r === null ? (want.has(o.c) ? 0 : guess[o.lv]) : r; }, writeP = o => { const r = recallNow(st, 'w' + o.c, now); return r === null ? readP(o) * 0.3 : r; };
  const mean = (L, f) => (L.length ? sum(L.map(f)) / L.length : 0), lvp = CBYLV.map((L, i) => (i <= lv ? mean(L, readP) : 0)), wt = range(0, lv + 1).map(i => (i === lv ? 0.55 : i === lv - 1 ? 0.25 : 0.2 / Math.max(1, lv - 1))), W = sum(wt);
  const one = sum(wt.map((w, i) => w * lvp[i])) / W, wl = WRITESET(lv), wp = wl.length ? mean(wl.slice(-Math.max(60, wl.length >> 1)), writeP) : 0;
  // 낱말은 글자를 모두 알아야 읽는다: 한 글자는 새 글자, 다른 글자는 쉬운 글자일 때가 많다
  const word = one * (0.35 + 0.65 * Math.max(one, mean(READSET(Math.max(0, lv - 1)), readP)));
  const base = { eum: word, hun: one, wri: wp * wp ** 0.5, opp: word * 0.8, syn: word * 0.7, idi: word * 0.6, hom: word * 0.6, mean: word * 0.85, rad: 0.25 + one * 0.4, yak: one * 0.35, gil: 0.4, ord: 0.35 + one * 0.4 };
  const by = {}; let s = 0;
  for (const t of typesOf(lv)) { const a = typeAcc(st, t.id), p = (base[t.id] * 10 + a.ok) / (10 + a.n); by[t.id] = p; s += p * EXAM[lv].n[t.id]; }
  const seen = CLIST.filter(o => o.lv <= lv && st.cards['r' + o.c]).length, sure = clamp((seen / EXAM[lv].read) * 1.4 + (st.place ? 0.35 : 0) + Math.min(0.3, sum(Object.values(st.types).map(x => x.length)) / 400), 0, 1);
  return { score: Math.round(s), total: EXAM[lv].total, pass: EXAM[lv].pass, by, sure, seen };
}
