// ───────────────────────── 실력 재기: 급수 사다리에서 지금 자리를 어림한다 ─────────────────────────
// 글자 하나를 알 확률을 실력 th(급수 눈금, 0=8급 … 12=1급)로 나타내고, 답마다 th 의 분포를 고친다(보기 넷에 ‘모르겠어요’가 있어 찍어서 맞을 확률은 0.12 로 본다)
const PLACE_MAX = 26, PLACE_MIN = 14;
const placeNew = () => ({ p: range(0, 65).map(() => 1 / 65), n: 0, asked: [], log: [] });
const placeTh = i => -2 + i * 0.25;
function placeStat(q) { const m = sum(q.p.map((p, i) => p * placeTh(i))), v = sum(q.p.map((p, i) => p * (placeTh(i) - m) ** 2)); return { th: m, sd: Math.sqrt(v) }; }
function placeNext(q, rnd = Math.random) {
  const { th } = placeStat(q), lv = q.n < 3 ? [3, 7, 10][q.n] : clamp(Math.round(th + (rnd() - 0.5) * 2.2), 0, TOP);
  const L = CBYLV[lv].filter(o => !q.asked.includes(o.c)); return L[Math.floor(rnd() * L.length)];
}
function placeAnswer(q, o, ok) {
  q.p = q.p.map((p, i) => { const k = knowAt(placeTh(i), o.lv), r = k * 0.96 + (1 - k) * 0.12; return p * (ok ? r : 1 - r); });
  const t = sum(q.p); q.p = q.p.map(p => p / t); q.n++; q.asked.push(o.c); q.log.push([o.c, ok ? 1 : 0]); return q;
}
const placeDone = q => q.n >= PLACE_MAX || (q.n >= PLACE_MIN && placeStat(q).sd < 0.62);
// 결과: 아는 글자 어림, 지금 합격할 만한 급수(그 급수 글자의 85%를 아는 가장 높은 급수), 알맞은 목표
function placeResult(q) {
  const { th, sd } = placeStat(q), know = LEVELS.map((_, lv) => knowAt(th, lv)), total = Math.round(sum(CBYLV.map((L, lv) => L.length * know[lv])));
  let now = -1; for (let lv = 0; lv <= TOP; lv++) if (sum(CBYLV.slice(0, lv + 1).map((L, i) => L.length * know[i])) / EXAM[lv].read >= 0.85) now = lv;
  return { th: r2(th), sd: r2(sd), total, now, goal: clamp(now + 1, 0, TOP), sure: Math.max(-1, Math.floor(th - 3)) };       // sure 이하 급수는 거의 다 아는 것으로 본다
}
