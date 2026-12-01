// ───────────────────────── 복습 일정·오늘의 학습 짜기·문제 만들기 ─────────────────────────
// 복습은 라이트너 상자: 맞히면 다음 상자(1·2·4·7·15·30·60일 뒤), 틀리면 1번 상자로(오늘 한 번 더, 내일 다시).
const SRS_DAYS = [0, 1, 2, 4, 7, 15, 30, 60];
const dayNo = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
function srsGrade(card, ok, day) {
  const c = card || { b: 0, d: day, n: 0, w: 0 };
  if (ok) { c.b = Math.min(7, (c.b || 0) + 1); c.d = day + SRS_DAYS[c.b]; }
  else { c.b = 1; c.d = day; c.w = (c.w || 0) + 1; }
  c.n = (c.n || 0) + 1;
  c.l = day;
  return c;
}
// 오늘 복습할 것(밀린 것부터)
const srsDue = (cards, day, known = WORD) => Object.keys(cards).filter(id => known[id] && cards[id].d <= day)
  .sort((a, b) => cards[a].d - cards[b].d || cards[a].b - cards[b].b);
// 상자가 오를수록 어려운 문제: 뜻 고르기 → 듣고 고르기 → 우리말 보고 일본어 고르기
function quizModeFor(card, rand = Math.random) {
  const b = card ? card.b || 0 : 0;
  if (b <= 1) return 'ja2ko';
  if (b === 2) return 'listen';
  if (b === 3) return 'ko2ja';
  return ['ja2ko', 'listen', 'ko2ja'][Math.floor(rand() * 3)];
}
function shuffle(a, rand = Math.random) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
// 보기 낱말 셋 + 정답(뜻이 겹치는 낱말은 빼고, 같은 갈래를 먼저)
function wordChoices(id, pool, rand = Math.random) {
  const w = WORD[id];
  const ok = x => x.id !== id && x.mean !== w.mean && !x.alts.some(a => w.alts.includes(a)) && furiText(x.ja) !== furiText(w.ja);
  const cand = shuffle(pool.filter(ok), rand);
  const picks = [...cand.filter(x => x.cat === w.cat), ...cand.filter(x => x.cat !== w.cat)].slice(0, 3);
  return shuffle([w, ...picks], rand).map(x => x.id);
}
// 보기 후보: 배운 단원까지의 낱말(처음에는 첫 단원들)
const wordPool = upto => WORDS.filter(x => x.unit <= Math.max(upto, 1));

// ── 조사 고르기 ──
const DRILL_P = ['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'から', 'まで', 'より', 'や'];
const P_EQUIV = { に: ['へ'], へ: ['に'], と: ['や'], や: ['と'] };          // 서로 바꿔도 맞는 짝은 보기에 넣지 않는다
const KO2JA = { 은: 'は', 는: 'は', 이: 'が', 가: 'が', 을: 'を', 를: 'を', 에: 'に', 에게: 'に', 께: 'に', 에서: 'で', 로: 'で', 으로: 'で', 와: 'と', 과: 'と', 하고: 'と', 도: 'も', 의: 'の', 부터: 'から', 까지: 'まで', 보다: 'より' };
const drillable = c => DRILL_P.includes(c.jp) && !!c.kp;
// 우리말 조사로 짐작하기 쉬운(그러나 틀린) 일본어 조사
const koImplied = c => KO2JA[c.kp.replace(/[()]/g, '')] || '';
function particleQ(sent, rand = Math.random, want) {
  const idx = sent.chunks.map((c, i) => (drillable(c) && (!want || c.jp === want) ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return null;
  const pit = idx.filter(i => isPitfall(sent.chunks[i]));
  const ci = pit.length && rand() < 0.7 ? pit[Math.floor(rand() * pit.length)] : idx[Math.floor(rand() * idx.length)];
  const c = sent.chunks[ci], ans = c.jp, bad = new Set([ans, ...(P_EQUIV[ans] || [])]);
  const opts = [ans];
  const imp = koImplied(c);
  if (imp && !bad.has(imp)) { opts.push(imp); bad.add(imp); }
  for (const p of shuffle(['は', 'が', 'を', 'に', 'で', 'の', 'も', 'と', 'から', 'まで'], rand)) {
    if (opts.length >= 4) break;
    if (!bad.has(p)) { opts.push(p); bad.add(p); }
  }
  return { ci, ans, choices: shuffle(opts, rand), pitfall: isPitfall(c) };
}
const sentsWithParticle = (p, upto = UNITS.length) => [...SENTS.filter(s => s.unit <= upto), ...PARTICLES.flatMap(P => P.sents)].filter(s => s.chunks.some(c => c.jp === p && drillable(c)));

// ── 문장 만들기: 일본어 덩이 카드(+ 헷갈리게 하는 카드 하나) ──
const chunkJa = c => c.ja + c.jp;
function buildTiles(sent, rand = Math.random, others = SENTS) {
  const tiles = sent.chunks.map((c, i) => ({ ja: chunkJa(c), i }));
  const texts = new Set(tiles.map(t => furiText(t.ja)));
  let extra = null;
  const pit = sent.chunks.find(c => isPitfall(c) && koImplied(c) && koImplied(c) !== c.jp);
  if (pit) extra = pit.ja + koImplied(pit);                                   // 電車を(맞는 것은 電車に)
  if (!extra) {
    const pool = shuffle(others.filter(s => s !== sent), rand);
    for (const s of pool) {
      const c = s.chunks.find(x => x.jp && !texts.has(furiText(chunkJa(x))));
      if (c) { extra = chunkJa(c); break; }
    }
  }
  if (extra && !texts.has(furiText(extra))) tiles.push({ ja: extra, i: -1 });
  return shuffle(tiles, rand);
}

// ── 활용 ──
// 단원을 마칠 때마다 풀리는 활용(단원 번호 = no)
const CONJ_UNLOCK = { masu: 7, masen: 7, mashita: 10, masendeshita: 10, tai: 19, te: 21, mashou: 23, teiru: 24, ta: 30, nai: 37, nakatta: 37, desu: 13, neg: 13, past: 18, pastNeg: 18, mod: 27 };
const ADJ_TE_UNLOCK = 36;
function conjForms(w, doneNo = 99) {
  if (w.kind === 'v') {
    return VERB_FORMS.map(f => f[0]).filter(f => f !== 'dict' && doneNo >= CONJ_UNLOCK[f]
      && !(w.nonvol && (f === 'tai' || f === 'mashou'))
      && !((w.ja === 'ある' || w.ja === 'いる') && f === 'teiru'));
  }
  if (w.kind === 'i' || w.kind === 'na') return ADJ_FORMS.map(f => f[0]).filter(f => (f === 'te' ? doneNo >= ADJ_TE_UNLOCK : doneNo >= CONJ_UNLOCK[f]));
  return [];
}
// 활용의 우리말 풀이(그 꼴만 가리키게)
function conjKo(w, form) {
  if (w.kind === 'v') {
    const k = koForms(w.ko, 'v'), key = VERB_FORMS.find(f => f[0] === form)[3];
    return form === 'te' ? `${k.te} · ${k.teSo}` : k[key];
  }
  const k = koForms(w.ko, 'a'), key = ADJ_FORMS.find(f => f[0] === form)[3];
  return form === 'te' ? `${k.te} · ${k.teSo}` : form === 'mod' ? `${k.mod} …` : k[key];
}
function conjQ(w, form, rand = Math.random) {
  const right = jaFormOf(w, form), kana = new Set([furiKana(right)]);
  const opts = [right];
  const add = x => { if (opts.length < 4 && x && !kana.has(furiKana(x))) { opts.push(x); kana.add(furiKana(x)); } };
  shuffle(jaWrong(w, form), rand).slice(0, 2).forEach(add);
  const forms = (w.kind === 'v' ? VERB_FORMS : ADJ_FORMS).map(f => f[0]).filter(f => f !== form && f !== 'dict' && f !== 'teiru');
  for (const f of shuffle(forms, rand)) add(jaFormOf(w, f));
  return { right, ko: conjKo(w, form), choices: shuffle(opts, rand) };
}
const conjWords = cards => WORDS.filter(w => cards[w.id] && (w.kind === 'v' || w.kind === 'i' || w.kind === 'na'));

// ── 오늘의 학습 짜기 ──
// st: { cards, next(다음 단원), kana, kanaNext }. unit: 새로 배울 단원(없으면 st.next, false 면 새 단원 없음)
// 단계: tip(문법)·learn(새 낱말)·q(낱말 문제)·part(조사)·build(문장 만들기)·conj(활용)·klearn/kq(가나)·done
function planSession(st, day, { rand = Math.random, unit, kana = true, reviewMax = 30 } = {}) {
  const steps = [];
  const due = srsDue(st.cards || {}, day).slice(0, reviewMax);
  for (const id of due) steps.push({ t: 'q', id, m: quizModeFor(st.cards[id], rand) });
  const u = unit === false ? null : unit != null ? unit : st.next < UNITS.length ? st.next : null;
  const upto = u != null ? u : Math.max(0, (st.next || 0) - 1);
  if (u != null) {
    const U = UNITS[u];
    steps.push({ t: 'tip', u });
    for (let i = 0; i < U.words.length; i += 4) {
      const grp = U.words.slice(i, i + 4);
      grp.forEach(id => steps.push({ t: 'learn', id }));
      shuffle(grp, rand).forEach(id => steps.push({ t: 'q', id, m: 'ja2ko', fresh: true }));
    }
  }
  // 조사·문장은 새 단원 문장을 먼저, 그다음 지난 단원에서
  const learned = SENTS.filter(s => s.unit <= upto);
  const newest = shuffle(learned.filter(s => s.unit === upto), rand), older = shuffle(learned.filter(s => s.unit < upto), rand);
  const pick = (list, n, okf) => { const out = []; for (const s of list) { if (out.length >= n) break; if (okf(s) && !out.includes(s)) out.push(s); } return out; };
  const hasP = s => s.chunks.some(drillable);
  const parts = [...pick(newest, 2, hasP), ...pick(older, 3, hasP)].slice(0, 3);
  if (parts.length < 3) parts.push(...pick(newest, 3 - parts.length, s => hasP(s) && !parts.includes(s)));
  parts.forEach(s => steps.push({ t: 'part', s: s.i }));
  const canBuild = s => s.chunks.length >= 3 && s.chunks.length <= 6 && !parts.includes(s);
  const builds = [...pick(newest.filter(s => s.from === 'unit'), 2, canBuild), ...pick(newest, 2, canBuild), ...pick(older, 2, canBuild)];
  [...new Set(builds)].slice(0, 2).forEach(s => steps.push({ t: 'build', s: s.i }));
  // 활용: 배운 동사·형용사에서 셋
  const doneNo = UNITS[upto] ? UNITS[upto].no : 0;
  const cw = shuffle(WORDS.filter(w => w.unit <= upto && conjForms(w, doneNo).length), rand).slice(0, 3);
  for (const w of cw) { const fs = conjForms(w, doneNo); steps.push({ t: 'conj', id: w.id, f: fs[Math.floor(rand() * fs.length)] }); }
  // 가나: 하루 한 묶음 + 복습
  if (kana) {
    const kc = st.kana || {};
    const kdue = Object.keys(kc).filter(k => kc[k].d <= day).sort((a, b) => kc[a].d - kc[b].d).slice(0, 8);
    const g = KANA_GROUPS[st.kanaNext || 0];
    if (g) { steps.push({ t: 'klearn', g: st.kanaNext || 0 }); shuffle(g.ks, rand).forEach(k => steps.push({ t: 'kq', k, fresh: true })); }
    kdue.filter(k => !g || !g.ks.includes(k)).forEach(k => steps.push({ t: 'kq', k }));
  }
  steps.push({ t: 'done' });
  return { day, unit: u, steps };
}
// 가나 문제 보기(같은 묶음·비슷한 소리에서)
function kanaChoices(k, rand = Math.random) {
  const right = kanaSound(k), kata = isKata(k[0]);
  const g = KANA_GROUPS.find(x => x.ks.includes(k));
  const same = g ? shuffle(g.ks.map(kanaSound), rand) : [];
  const set = (KANA_LIST.find(y => y.k === toHira(k)) || {}).set;
  const rest = shuffle(KANA_LIST.filter(x => x.set === set).map(x => x.ko), rand);
  const out = [right];
  for (const x of [...same, ...rest]) { if (out.length >= 4) break; if (!out.includes(x)) out.push(x); }
  return { right, kata, choices: shuffle(out, rand) };
}
