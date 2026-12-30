// ───────────────────────── 하루 할 일: 다시 볼 것 → 새 글자 → 시험 유형 ─────────────────────────
// 열쇠가 목표 급수 안의 것인지
function inScope(key, lv) {
  const k = key[0], x = key.slice(1).replace('-', '');
  if (k === 'w') return writeIn(x, lv);
  if (k === 'y') return lvOf(x[0]) <= lv && EXAM[lv].n.yak > 0;
  return lvOf(x) <= lv && EXAM[lv].n[KIND_TYPE[k]] > 0;
}
// 오늘(다음 새벽 4시 전)까지 다시 볼 것. 잊었을 가능성이 큰 것부터
function dueKeys(st, now) {
  const end = addDays(dayStart(now), 1), out = [], lv = st.set.goal;
  for (const k in st.cards) { const c = st.cards[k]; if (c[3] < end && (k[0] !== 'w' || st.set.hand) && inScope(k, lv)) out.push([recallOf(c[0], (now - c[2]) / DAY), k]); }
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const newChars = st => { const w = new Set(st.want), L = CLIST.filter(o => o.lv <= st.set.goal && !st.cards['r' + o.c]); return [...L.filter(o => w.has(o.c)), ...L.filter(o => !w.has(o.c))]; };
const newWrites = st => (st.set.hand ? CLIST.filter(o => writeIn(o.c, st.set.goal) && !st.cards['w' + o.c]) : []);
// 이미 아는 글자가 얼마나 될지(급수마다): 가려내기 결과가 있으면 그것, 없으면 실력 재기, 둘 다 없으면 0
const knowAt = (th, lv) => 1 / (1 + Math.exp((lv - th) * 1.15));
function guessKnown(st, lv) {
  const a = st.sift[lv] || [0, 0], base = st.place ? knowAt(st.place.th, lv) : 0, w = st.place ? 6 : 1;
  return (a[1] + base * w) / (a[0] + w);
}
// 새로 볼 사자성어: 목표 급수 안에서, 글자를 다 배운 것 먼저
const IDI_DAY = 2;
function newIdioms(st, n) {
  const lv = st.set.goal; if (!EXAM[lv].n.idi || lv < 3) return []; const L = IDIOMS.filter(x => x.lv <= lv && !st.cards['i' + x.w]), seen = x => [...x.w].every(c => st.cards['r' + c]);
  return [...L.filter(seen), ...L.filter(x => !seen(x))].slice(0, n);
}
// 시험일까지 마치려면 하루에 몇 자: 마지막 열흘(짧으면 남은 날의 1/5)은 되짚는 데 쓴다
function paceOf(st, now) {
  const left = daysLeft(st, now), L = newChars(st), wr = newWrites(st), want = new Set(st.want), known = LEVELS.map((_, lv) => guessKnown(st, lv)), expect = Math.round(sum(L.map(o => 1 - (want.has(o.c) ? 0 : known[o.lv]))));
  if (left === null) return { left, chars: L.length, learn: expect, writes: wr.length, per: st.set.per, perW: st.set.perW, days: st.set.per ? Math.ceil(expect / st.set.per) : 0 };
  const days = Math.max(1, left - Math.min(10, Math.round(left / 5)));
  return { left, chars: L.length, learn: expect, writes: wr.length, per: Math.max(L.length ? 1 : 0, Math.ceil(expect / days)), perW: Math.ceil(wr.length / days), days };
}
const PACE_MAX = 40, PACE_WMAX = 20;
function planOf(st, now) {
  const due = dueKeys(st, now), d = st.days[dayKey(now)] || [0, 0, 0, 0, 0], pace = paceOf(st, now), exam = pace.left !== null;
  const per = Math.min(PACE_MAX, exam ? pace.per : st.set.per), perW = Math.min(PACE_WMAX, exam ? pace.perW : st.set.perW);
  const fresh = Math.max(0, Math.min(pace.chars + d[0], per) - d[0]), wfresh = Math.max(0, Math.min(pace.writes + (d[4] || 0), perW) - (d[4] || 0));
  const review = due.slice(0, st.set.limit), nType = 10, idi = Math.max(0, IDI_DAY - (d[5] || 0)), idioms = newIdioms(st, idi);
  const sec = sum(review.map(k => (k[0] === 'w' ? 16 : k[0] === 'r' ? 6 : 9))) + fresh * 42 + wfresh * 30 + idioms.length * 20 + nType * 9;
  return { due: review, over: due.length - review.length, fresh, wfresh, idioms, types: nType, min: Math.max(1, Math.round(sec / 60)), pace, tight: pace.left !== null && pace.per > PACE_MAX, done: d };
}
// 시험 유형 문제를 배점과 약한 정도에 맞추어 고른다: 글자·낱말 읽기는 복습에서 많이 하므로 줄인다
function typeAcc(st, id) { const s = st.types[id] || '', n = s.length, ok = [...s].filter(x => x === '1').length; return { n, ok, p: n ? ok / n : null }; }
function pickTypes(st, n, rnd = Math.random) {
  const lv = st.set.goal, L = typesOf(lv).map(t => { const a = typeAcc(st, t.id), p = (a.ok + 2) / (a.n + 4); return [t.id, EXAM[lv].n[t.id] * (0.25 + (1 - p)) * (t.id === 'hun' ? 0.25 : t.id === 'eum' ? 0.6 : 1) + 0.6]; });
  const out = []; for (let i = 0; i < n; i++) { let x = rnd() * sum(L.map(a => a[1])), j = 0; while (j < L.length - 1 && (x -= L[j][1]) > 0) j++; out.push(L[j][0]); L[j][1] *= 0.6; }
  return out;
}
