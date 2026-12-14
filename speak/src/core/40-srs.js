// ───────────────────────── 날짜·복습 일정·연속 학습·약한 낱말·하루 학습 짜기 ─────────────────────────
// 날 번호: 이 기기 시각 기준 1970-01-01부터 며칠째
function dayNo(d = new Date()) { return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
const pad2 = n => String(n).padStart(2, '0');
function dateOfNo(n) { const d = new Date(n * 86400000); return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; }
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
const weekdayOfNo = n => WEEKDAY_KO[new Date(n * 86400000).getUTCDay()];

// 복습 상자: 맞히면 다음 상자(간격이 길어짐), 틀리면 처음 상자로
const BOX_DAYS = [1, 2, 4, 7, 15, 30, 60];
const PASS = 75;   // 우리말 보고 말하기 통과 점수
function newCard(score, today) {
  const b = score >= 85 ? 1 : 0;
  return { b, d: today + BOX_DAYS[b], n: 1, best: score, last: score, ok: score >= PASS ? 1 : 0 };
}
function gradeCard(c, pass, score, today) {
  c = c || { b: 0, d: today, n: 0, best: 0, last: 0, ok: 0 };
  c.n = (c.n || 0) + 1;
  c.last = score;
  c.best = Math.max(c.best || 0, score);
  if (pass) { c.b = Math.min((c.b || 0) + 1, BOX_DAYS.length - 1); c.ok = (c.ok || 0) + 1; } else c.b = 0;
  c.d = today + BOX_DAYS[c.b];
  return c;
}
// 오늘 복습할 문장(기한 지난 것 먼저, 같은 날이면 낮은 상자 먼저)
function dueIds(cards, today, max = 12, skipDay = 0) {
  return Object.keys(cards)
    .filter(id => cards[id] && cards[id].d <= today && sentOf(id) && (!skipDay || sentOf(id).d !== skipDay))
    .sort((a, b) => cards[a].d - cards[b].d || cards[a].b - cards[b].b || ALL_IDS.indexOf(a) - ALL_IDS.indexOf(b))
    .slice(0, Math.max(0, max));
}
// 다음에 배울 날(이번 바퀴에서 아직 안 한 가장 앞 날). 다 했으면 0. days[d].cy = 그 날을 마친 마지막 바퀴
function nextDayNum(st) {
  for (let d = 1; d <= DAYS.length; d++) if (((st.days[d] && st.days[d].cy) || 0) < st.cycle) return d;
  return 0;
}
function bumpStreak(s, today) {
  if (s.last === today) return s;
  s.n = s.last === today - 1 ? (s.n || 0) + 1 : 1;
  s.last = today;
  return s;
}
const streakNow = (s, today) => (s && s.last >= today - 1 ? s.n || 0 : 0);
// 약한 낱말 기록: 틀린 내용어는 늘리고, 맞히면 줄인다
function noteWeak(weak, toks, today) {
  for (const t of toks || []) {
    if (!t.w || FN_WORDS.has(t.w) || /^\d/.test(t.w)) continue;
    const e = weak[t.w];
    if (t.st === 'ok') { if (e) { e.ok = (e.ok || 0) + 1; e.l = today; } continue; }
    if (t.st === 'near' && !t.cat) continue;
    const x = e || (weak[t.w] = { n: 0, ok: 0 });
    x.n++; x.l = today;
    if (t.cat) x.c = t.cat;
    if (t.got) x.g = t.got;
  }
  return weak;
}
function weakList(weak, n = 8) {
  return Object.keys(weak)
    .map(w => ({ w, ...weak[w], k: (weak[w].n || 0) - 0.7 * (weak[w].ok || 0) }))
    .filter(x => x.k > 0.25)
    .sort((a, b) => b.k - a.k || (b.l || 0) - (a.l || 0))
    .slice(0, n);
}
function shuffled(a, rnd = Math.random) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = b[i]; b[i] = b[j]; b[j] = t; }
  return b;
}
// 발음 포인트 단계: 소개 → (짝 낱말이 있으면) 듣고 고르기 → 말해 보기, (따라 할 말이 있으면) 따라 하기
function focusSteps(fid, { quiz = 2, rnd = Math.random } = {}) {
  const f = FOCUS[fid], out = [{ t: 'fi', f: fid }];
  if (!f) return out;
  if (f.pairs && f.pairs.length) {
    const order = shuffled(f.pairs.map((_, i) => i), rnd);
    for (let k = 0; k < Math.min(quiz, order.length); k++) out.push({ t: 'fq', f: fid, p: order[k], say: rnd() < 0.5 ? 0 : 1 });
    out.push({ t: 'fs', f: fid, ps: order.slice(0, Math.min(2, order.length)) });
  }
  if (f.items && f.items.length) out.push({ t: 'fr', f: fid, items: f.items.slice(0, f.pairs ? 4 : 6).map((_, i) => i) });
  return out;
}
// 하루 학습: 발음 포인트 → 새 문장 10 따라 말하기 → 우리말 보고 말하기 10 → 복습
function planDay(d, { review = [], warm = true, rnd = Math.random } = {}) {
  const day = DAYS[d - 1];
  if (!day) return [];
  const ids = day.s.map((_, i) => `${d}-${i + 1}`);
  const steps = [];
  if (warm) steps.push(...focusSteps(day.f, { rnd }));
  for (const id of ids) steps.push({ t: 's', id });
  for (const id of shuffled(ids, rnd)) steps.push({ t: 'k', id });
  for (const id of review) steps.push({ t: 'r', id });
  steps.push({ t: 'done' });
  return steps;
}
