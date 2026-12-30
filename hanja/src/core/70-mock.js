// ───────────────────────── 모의시험 ─────────────────────────
// 실제 문항 수·시간·합격선 그대로(size 1) 또는 넷 가운데 하나만(size 0.25). how: 'pick' 보기에서 고르기 · 'write' 적기(독음·훈음은 한글로, 한자는 손으로)
const MOCK_ORDER = ['eum', 'hun', 'wri', 'opp', 'syn', 'idi', 'hom', 'mean', 'rad', 'yak', 'gil', 'ord'];
const WRITE_TYPES = ['eum', 'hun', 'wri', 'opp', 'syn', 'idi', 'yak'];
function mockCounts(lv, size) {
  const n = EXAM[lv].n; if (size >= 1) return Object.assign({}, n);
  return Object.fromEntries(MOCK_ORDER.map(t => [t, n[t] ? Math.max(1, Math.round(n[t] * size)) : 0]));
}
function makeMock(lv, size, how, now, rnd = Math.random) {
  const n = mockCounts(lv, size), used = new Set(), qs = [];
  for (const t of MOCK_ORDER) for (let i = 0; i < n[t]; i++) { let q = null; for (let k = 0; k < 8 && !q; k++) q = makeQuiz(t, lv, rnd, used); if (q) qs.push(slimQuiz(q)); }
  return { lv, size, how, at: now, sec: Math.round(EXAM[lv].min * 60 * (size >= 1 ? 1 : qs.length / EXAM[lv].total)), used: 0, qs, ans: qs.map(() => null), pos: 0 };
}
// 이어 풀 수 있게 저장하기: 문제는 열쇠와 보기만 남기고, 다시 펼 때 자료에서 되살린다
const slimQuiz = q => { const o = { k: q.key, o: q.opts, i: q.ai }; if (q.hole != null) o.h = q.hole; if (q.stroke != null) o.s = q.stroke; if (q.other) o.x = q.other.w; if (q.from) o.f = q.face; return o; };
function fullQuiz(s, lv) {
  let q = quizOfKey(s.k, lv, () => 0.5); if (!q) return null;
  if (s.f && q.from) q = wpairQuiz(q.type, { a: s.k.slice(1).split('-')[0], b: s.k.split('-')[1], lv: 0 }, lv, () => 0.5, s.f);
  q.opts = s.o; q.ai = s.i; q.a = s.o[s.i];
  if (s.h != null && s.h !== q.hole) { const c = q.face[s.h]; q.hole = s.h; q.target = c; if (q.pair) { const keep = q.face[1 - s.h]; q.why = `${keep}(${hunMain(CH.get(keep))}) ${q.type === 'opp' ? '↔' : '='} ${c}(${hunMain(CH.get(c))})`; } }
  if (s.s != null) { q.stroke = s.s; q.why = `${strokesOf(q.face).length}획 가운데 ${s.s + 1}번째`; }
  if (s.x) { q.other = WMAP.get(s.x) || q.other; q.face = s.x; }
  return q;
}
// 채점. ans[i] 는 고른 보기의 글이나 적은 글(손글씨는 'ok'/'no')
function gradeMock(m) {
  const by = {}, wrong = []; let ok = 0;
  m.qs.forEach((s, i) => { const t = KIND_TYPE[s.k[0]], b = by[t] || (by[t] = [0, 0]), a = m.ans[i], r = isRight(s, a, m.how); b[1]++; if (r) { b[0]++; ok++; } else wrong.push(i); });
  const total = m.qs.length, e = EXAM[m.lv], pass = m.size >= 1 && total === e.total ? e.pass : Math.ceil(total * e.pass / e.total);
  return { ok, total, pass, passed: ok >= pass, by, wrong };
}
function isRight(s, a, how) {
  if (a === null || a === undefined || a === '') return false;
  const t = KIND_TYPE[s.k[0]], x = s.k.slice(1);
  if (how === 'write' && WRITE_TYPES.includes(t) && !s.f) return t === 'eum' ? checkEum(x, a).ok : t === 'hun' ? checkHun(x, a).ok : a === 'ok';
  return a === s.o[s.i];
}
