// ───────────────────────── 연습 진행: 단계를 하나씩 보이고, 하던 데를 기억한다 ─────────────────────────
// 하던 연습 store.ses = { kind 'day' 오늘의 15분 · 'free' 골라서, title, steps, i, res [단계마다 { sc, good }], d 날 }
const STEP = {};                                        // 단계 종류 → 그리기 함수(ctx). 42~48 파일이 채운다
let STEP_T = 0;                                         // 이 단계를 연 때(연습 시간 셈)
function startRun(kind, title, steps) {
  if (!steps.length) { toast('할 것이 없어요.'); return; }
  store.ses = { kind, title, steps, i: 0, res: [], d: today() }; save();
  go('run');
}
function countTime() { if (!STEP_T) return; const s = clamp(Math.round((Date.now() - STEP_T) / 1000), 0, 150); STEP_T = 0; logToday().sec += s; save(); }
function showRun() {
  const S = store.ses;
  if (!S || S.i >= S.steps.length) { if (S && S.steps.length) { showDone(); return; } go('home', null, { replace: true }); return; }
  const st = S.steps[S.i], body = h('div', { class: 'step' }), foot = h('div', { class: 'foot2' }), bar = h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(S.steps.length), 'aria-valuenow': String(S.i), 'aria-label': '진행' });
  S.steps.forEach((x, k) => { if (k && x.b !== S.steps[k - 1].b) bar.append(h('i', { class: 'gap' })); bar.append(h('i', { class: k < S.i ? 'past' : k === S.i ? 'now' : '' })); });
  const name = S.kind === 'day' ? (BLOCKS.find(b => b.id === st.b) || {}).name || S.title : S.title;
  screen('run', topBar(name, { right: h('span', { class: 'muted num', text: `${S.i + 1} / ${S.steps.length}` }) }), bar, body, foot);
  $('#run').dataset.step = st.t;
  STEP_T = Date.now(); keepAwake(true);
  const next = h('button', { class: 'btn', type: 'button', id: 'btnNext', onclick: () => ctx.next() }, h('span', null, S.i === S.steps.length - 1 ? '마치기' : '다음'));
  // 단계 함수가 쓰는 것: 결과 적기 score(점수, 잘 말함), 다음으로 next(), 다음 단추를 두드러지게 ready()
  const ctx = {
    st, body, foot, next: () => { countTime(); finishStep(); }, nextBtn: next, live: () => body.isConnected,
    score: (sc, good) => { S.res[S.i] = { sc, good: !!good }; save(); },
    ready: (text) => { next.classList.add('primary'); if (text) next.firstChild.textContent = text; },
  };
  foot.append(next);
  (STEP[st.t] || (() => ctx.next()))(ctx);
}
// 단계를 마치고 다음으로. 칸(b)의 마지막이면 그 칸에 ✓
function finishStep() {
  const S = store.ses; if (!S) return;
  const st = S.steps[S.i], last = S.i + 1 >= S.steps.length || S.steps[S.i + 1].b !== st.b;
  S.i++;
  if (S.kind === 'day' && last) blockDone(st.b, S);
  save();
  if (S.i >= S.steps.length) showDone(); else showRun();
}
const avgOf = (S, f) => { const v = S.steps.map((x, i) => (f(x) && S.res[i] ? S.res[i].sc : null)).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
function blockDone(b, S) {
  const P = store.day, L = logToday(); if (!P) return;
  P.blk[b] = true; L.blk[b] = true; L.done = true;
  if (b === 'sound') markPoint(P.pt, S);
  if (b === 'recall') { const o = obj(store.units[P.u]); store.units[P.u] = { d: today(), n: (o.n || 0) + 1, sc: avgOf(S, x => x.b === 'recall') || 0 }; }
  if (b === 'swap') markPat(P.pat, S);
}
function markPoint(id, S) { const o = obj(store.pts[id]), q = S.steps.map((x, i) => (x.t === 'pq' && x.p === id ? S.res[i] : null)).filter(Boolean); store.pts[id] = { n: (o.n || 0) + 1, l: today(), ok: (o.ok || 0) + q.filter(r => r.good).length, of: (o.of || 0) + q.length }; }
function markPat(id, S) {
  const o = obj(store.pats[id]), w = obj(o.w), sc = avgOf(S, x => x.t === 'n' && x.id === id);
  for (const x of S.steps) if (x.t === 'n' && x.id === id) w[x.w] = (w[x.w] || 0) + 1;
  store.pats[id] = { n: (o.n || 0) + 1, l: today(), w }; if (sc != null && !store.cards['p:' + id]) store.cards['p:' + id] = newCard(sc, today());
}
// 말한 결과를 기록에: 채점 기록(최근 300), 따라 말하기 점수
function keepRec(text, v, x, T) {
  const r = { t: Date.now(), s: text, h: v.heard || '', sc: v.unsure ? null : v.score, n: x.r ? rawOf(x.r.alt ? null : T, x.r.alt ? null : x.r) : null, e: x.r ? 'own' : 'web' };
  store.rec.push(r); save(); return r;
}
function keepFollow(text, v) { const o = obj(store.fol[text]); store.fol[text] = { b: Math.max(o.b || 0, v.score), l: today(), g: !!v.good, n: (o.n || 0) + 1 }; save(); }

// ── 마침 ──
function showDone() {
  const S = store.ses, day = S && S.kind === 'day', L = logToday(), P = store.day, left = day && P ? planLeft(P) : [], n = streakOf(store.log, today());
  keepAwake(false); countTime();
  if (!S) { go('home', null, { replace: true }); return; }
  if (!day) freeDone(S);
  const said = S.res.filter(Boolean), good = said.filter(r => r.good).length, hard = S.steps.map((x, i) => (S.res[i] && !S.res[i].good && (x.t === 's' || x.t === 'k' || x.t === 'n' || x.t === 'r') ? stepSent(x) : null)).filter(Boolean), seen = new Set(), list = hard.filter(s => !seen.has(sentText(s)) && seen.add(sentText(s))).slice(0, 5);
  store.ses = null; save();
  const el = screen('done', topBar(day ? '오늘의 15분' : S.title, { icon: 'close', label: '닫기', }),
    h('h2', { class: 'cheer', text: day ? (left.length ? '여기까지 했어요' : n > 1 ? `오늘 연습을 마쳤어요. ${n}일째 이어서 하고 있어요` : '오늘 연습을 마쳤어요') : '연습을 마쳤어요' }),
    h('dl', { class: 'stats' }, [['잘 말한 것', `${good} / ${said.length}`], ['오늘 소리 내어 말한 횟수', `${fmtN(L.said)}번`], ['오늘 연습한 시간', `${Math.max(1, Math.round(L.sec / 60))}분`], ['이어서 한 날', `${n}일`]].map(([a, b]) => h('div', null, h('dt', { text: a }), h('dd', { text: b })))));
  if (list.length) el.append(h('h3', { class: 'sec', text: '한 번 더 볼 문장' }), h('div', null, list.map(s => sentRow(s))));
  el.append(h('div', { class: 'foot2' },
    list.length ? h('button', { class: 'btn', type: 'button', id: 'btnHard', onclick: () => startRun('free', '한 번 더', list.map(s => ({ t: 's', s: sentKey(s) }))) }, h('span', null, '이 문장만 다시')) : null,
    day && left.length ? h('button', { class: 'btn primary', type: 'button', onclick: startDay }, h('span', null, '이어서 하기'))
      : h('button', { class: 'btn primary', type: 'button', id: 'btnHome', onclick: () => goBack() }, h('span', null, day ? '처음 화면으로' : '마치기'))));
}
function freeDone(S) {
  const L = logToday(); L.done = true;
  for (const id of new Set(S.steps.filter(x => x.t === 'pq' || x.t === 'pr').map(x => x.p))) markPoint(id, S);
  for (const id of new Set(S.steps.filter(x => x.t === 'n').map(x => x.id))) markPat(id, S);
  if (S.unit != null) { const o = obj(store.units[S.unit]); store.units[S.unit] = { d: today(), n: (o.n || 0) + 1, sc: avgOf(S, x => x.t === 'k') || o.sc || 0 }; }
}
// 단계가 다루는 문장
const stepSent = x => (x.id ? patItem(x.id, x.w).s : SENT_BY.get(x.s));
// 문장 한 줄: 듣기 + 덩이
const sentRow = (s, meta) => h('div', { class: 'srow' }, playBtn(sayKey(s), () => saySent(s)), h('div', null, sentEl(s, { size: 'sm', beat: false }), meta ? h('p', { class: 'meta', text: meta }) : null));

// 오늘의 15분을 시작하거나 잇는다
function todayPlan() {
  const d = today();
  if (!store.day || store.day.d !== d) { store.day = planDay(store, d, learnedUnits()); save(); }
  return store.day;
}
const usedWords = id => Object.keys(obj((store.pats[id] || {}).w));
function startDay(only) {
  const P = todayPlan(), S = store.ses;
  if (S && S.kind === 'day' && S.d === today() && S.i < S.steps.length && typeof only !== 'string') { go('run'); return; }
  const steps = (typeof only === 'string' ? BLOCKS.filter(b => b.id === only) : planLeft(P)).flatMap(b => blockSteps(P, b.id, Math.random, usedWords));
  startRun('day', '오늘의 15분', steps);
}
