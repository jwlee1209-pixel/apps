// ───────────────────────── 하루 15분 짜기·복습 상자·연속 일수 ─────────────────────────
const dayNo = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
const dateOf = n => { const d = new Date(n * 86400000); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
const weekdayOf = n => new Date(n * 86400000).getUTCDay();      // 0 일요일
const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
// 복습 상자(영어 입 트기·나란히 일본어와 같은 간격): 통과하면 다음 상자, 아니면 처음으로
const BOX_DAYS = [1, 2, 4, 7, 15, 30, 60], PASS = 75;
function newCard(score, day) { const b = score >= 85 ? 1 : 0; return { b, d: day + BOX_DAYS[b], n: 1, best: score, last: score, ok: score >= PASS ? 1 : 0 }; }
function gradeCard(c, pass, score, day) {
  c = c || { b: 0, d: day, n: 0, best: 0, last: 0, ok: 0 };
  c.n = (c.n || 0) + 1; c.last = score; c.best = Math.max(c.best || 0, score);
  if (pass) { c.b = Math.min((c.b || 0) + 1, BOX_DAYS.length - 1); c.ok = (c.ok || 0) + 1; } else c.b = 0;
  c.d = day + BOX_DAYS[c.b];
  return c;
}
// 카드 열쇠: 's:문장' 문장, 'p:문형' 문형(복습할 때마다 다른 명사로)
const cardOk = k => (k.startsWith('s:') ? SENT_BY.has(k.slice(2)) : k.startsWith('p:') && !!PAT[k.slice(2)]);
const dueCards = (cards, day, max = 99) => Object.keys(cards).filter(k => cardOk(k) && cards[k].d <= day).sort((a, b) => cards[a].d - cards[b].d || cards[a].b - cards[b].b || (a < b ? -1 : 1)).slice(0, Math.max(0, max));
function shuffled(a, rnd = Math.random) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// ── 단원 ── learned: 나란히 일본어에서 배운 단원 수(다음에 배울 단원의 번호, 0부터)
// 아직 말해 보지 않은 첫 단원(from 부터 찾고, 없으면 앞에서), 끝까지 했으면 가장 오래전에 한 단원
function nextUnit(units, from = 0) {
  for (let k = 0; k < UNITS.length; k++) { const u = (from + k) % UNITS.length; if (!units[u]) return u; }
  return UNITS.map((_, u) => u).sort((a, b) => (units[a].d || 0) - (units[b].d || 0))[0];
}
// 단원의 문장: 연습 문장 먼저, 그다음 낱말 예문(같은 글은 한 번만)
function unitSents(u) {
  const seen = new Set(), own = SENTS.filter(s => s.unit === u && s.from === 'unit'), ex = SENTS.filter(s => s.unit === u && s.from !== 'unit');
  return [...own, ...ex].filter(s => { const k = sentKey(s); if (seen.has(k)) return false; seen.add(k); return true; });
}
// 오늘 할 다섯 문장: 연습 문장이 다섯이 안 되면 덩이가 둘 넘는 예문으로 채운다
function daySents(u, n = 5) {
  const all = unitSents(u), own = all.filter(s => s.from === 'unit'), rest = all.filter(s => s.from !== 'unit').sort((a, b) => (b.chunks.length > 1) - (a.chunks.length > 1));
  return [...own, ...rest].slice(0, n).map(sentKey);
}
// ── 발음 포인트·문형 차례 ── 안 해 본 것을 차례로, 다 했으면 가장 오래전에 한 것
const nextOf = (list, log) => list.find(x => !log[x.id]) || list.slice().sort((a, b) => (log[a.id].l || 0) - (log[b.id].l || 0))[0];
// 문형에 끼울 낱말 다섯: 배운 것(단원 < upto) 가운데 이 문형으로 덜 말해 본 것 먼저. 모자라면 가까운 단원의 새 낱말로 채운다
function patWords(id, upto, used = {}, n = 5) {
  const all = patItems(id), known = all.filter(x => WORD[x.w].unit < upto), rest = all.filter(x => WORD[x.w].unit >= upto).sort((a, b) => WORD[a.w].unit - WORD[b.w].unit);
  const pick = known.map((x, i) => [x, used[x.w] || 0, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]).slice(0, n);
  return [...pick, ...rest.slice(0, n - pick.length)].map(x => x.w);
}
const patItem = (id, w) => patItems(id).find(x => x.w === w) || patItems(id)[0];

// ── 오늘의 15분 ──
const BLOCKS = [
  { id: 'sound', name: '소리 하나', min: 2 }, { id: 'follow', name: '따라 말하기', min: 4 }, { id: 'recall', name: '우리말 보고 말하기', min: 4 },
  { id: 'swap', name: '명사 갈아 끼우기', min: 3 }, { id: 'review', name: '복습', min: 2 },
];
// 오늘 할 것을 정한다(그날 처음 열 때 한 번. unit 을 주면 그 단원으로). st: { units, pts, pats, cards, settings }
function planDay(st, day, learned, unit) {
  const u = unit != null ? unit : nextUnit(st.units, st.settings.unit | 0), sents = daySents(u), pt = nextOf(POINTS, st.pts).id, pat = nextOf(PATS, st.pats).id;
  return { d: day, u, sents, pt, pat, words: patWords(pat, Math.max(learned, u + 1), (st.pats[pat] || {}).w), due: dueCards(st.cards, day, st.settings.rev), blk: {} };
}
// 발음 포인트 하나의 단계
function pointSteps(id, rnd = Math.random, quiz = 3) {
  const p = POINT[id], out = [{ t: 'pi', p: id }];
  if (p.pairs) {
    const ks = shuffled(p.pairs.map((_, i) => i), rnd);
    for (const k of ks.slice(0, quiz)) out.push({ t: 'pq', p: id, k, say: rnd() < 0.5 ? 0 : 1 });
    if (p.kind !== 'pitch') out.push({ t: 'ps', p: id, ks: ks.slice(0, 2) });
  }
  (p.items || []).forEach((_, k) => out.push({ t: 'pr', p: id, k }));
  return out;
}
// used(문형) 말해 본 낱말들: 문형 복습은 그 가운데서 고른다
function blockSteps(plan, id, rnd = Math.random, used = () => []) {
  const tag = list => list.map(x => Object.assign(x, { b: id }));
  if (id === 'sound') return tag(pointSteps(plan.pt, rnd));
  if (id === 'follow') return tag(plan.sents.map(s => ({ t: 's', s })));
  if (id === 'recall') return tag(shuffled(plan.sents, rnd).map(s => ({ t: 'k', s })));
  if (id === 'swap') return tag([{ t: 'ni', id: plan.pat }, ...plan.words.map(w => ({ t: 'n', id: plan.pat, w }))]);
  return tag(plan.due.filter(cardOk).map(k => reviewStep(k, rnd, used(k.slice(2)))));
}
// 복습 카드 하나 → 단계. 문형 카드는 그 문형의 낱말 가운데 하나를 골라
function reviewStep(k, rnd = Math.random, words) {
  if (k.startsWith('s:')) return { t: 'r', s: k.slice(2), card: k };
  const id = k.slice(2), all = words && words.length ? words : patItems(id).map(x => x.w);
  return { t: 'r', id, w: all[Math.floor(rnd() * all.length)], card: k };
}
const blockEmpty = (plan, id) => id === 'review' && !plan.due.filter(cardOk).length;
const planLeft = plan => BLOCKS.filter(b => !plan.blk[b.id] && !blockEmpty(plan, b.id));
// 연속 일수: 한 칸이라도 마친 날을 이어서 센다(오늘 아직이면 어제까지)
function streakOf(log, day) { let n = 0, d = log[day] && log[day].done ? day : day - 1; while (log[d] && log[d].done) { n++; d--; } return n; }
