// ───────────────────────── 따라하기 코치: 틀린 덩이 → 앞뒤 덩이를 붙여 늘리기 → 전체 ─────────────────────────
// r: 채점 결과(56-judge.js). 돌려줌 [{ a, b, kind 'one'·'grow'·'all' }]
function coachSteps(n, r) {
  const bad = r.chunks.map((c, i) => (c.st === 'ok' && !c.slips.length && !c.jp ? -1 : i)).filter(i => i >= 0), out = [], has = (a, b) => out.some(x => x.a === a && x.b === b);
  if (n < 2 || !bad.length) return [{ a: 0, b: n - 1, kind: 'all' }];
  const one = bad.slice(0, 2);
  for (const i of one) out.push({ a: i, b: i, kind: 'one' });
  const i = one[0], a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
  if (n > 2) { const [x, y] = i === n - 1 ? [a, i] : [i, b]; if (y - x < n - 1 && !has(x, y)) out.push({ a: x, b: y, kind: 'grow' }); if (b - a < n - 1 && b - a > 1 && !has(a, b)) out.push({ a, b, kind: 'grow' }); }
  out.push({ a: 0, b: n - 1, kind: 'all' });
  return out;
}
const COACH_KO = { one: '이 덩이만', grow: '붙여서', all: '문장 전체' };
// a~b 덩이만 떼어 낸 문장
const subSent = (s, a, b) => (a <= 0 && b >= s.chunks.length - 1 ? s : { src: '', chunks: s.chunks.slice(a, b + 1), note: '', of: s, a });
