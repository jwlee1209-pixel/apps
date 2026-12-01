// ───────────────────────── 학습 진행: 오늘의 학습·연습 ─────────────────────────
// ses = { day, unit, steps, i, n, ok, practice, title, kanaGroup }
// 오늘의 학습은 한 단계마다 저장해 두었다가(store.ses) 닫았다 열어도 이어서 한다. 연습은 저장하지 않는다.
const SS = { ses: null, keys: null, timer: 0 };
const todayUnitDone = () => { const d = dayNo(); return Object.keys(store.units).some(k => store.units[k] === d); };
const resumable = () => store.ses && store.ses.day === dayNo() && store.ses.i < store.ses.steps.length - 1 && store.ses.i > 0;
function startSession({ unit, reviewOnly = false } = {}) {
  const day = dayNo();
  if (unit == null && !reviewOnly && resumable()) { SS.ses = store.ses; go('session'); return; }
  const u = reviewOnly ? false : unit != null ? unit : todayUnitDone() ? false : undefined;
  const kana = store.settings.kana && store.kanaNext < KANA_GROUPS.length && !(reviewOnly || (unit == null && todayUnitDone()));
  const plan = planSession(store, day, { unit: u, kana });
  if (plan.steps.length <= 1) { toast('오늘은 복습할 낱말이 없습니다.'); return; }
  SS.ses = { day, unit: plan.unit, steps: plan.steps, i: 0, n: 0, ok: 0, practice: false, title: '오늘의 학습' };
  store.ses = SS.ses;
  save();
  go('session');
}
// 연습: steps 를 바로 받는다(기록·복습 일정은 건드리지 않음)
function startPractice(title, steps) {
  if (!steps.length) { toast('연습할 문제가 없습니다.'); return; }
  SS.ses = { day: dayNo(), unit: null, steps: [...steps, { t: 'done' }], i: 0, n: 0, ok: 0, practice: true, title };
  go('session');
}
function quitSession() {
  const s = SS.ses;
  hush();
  if (!s || s.practice || s.i >= s.steps.length - 1 || s.n === 0) { SS.ses = null; history.length > 1 ? goBack() : go('home'); return; }
  ask('여기서 그만할까요? 지금까지 한 것은 저장되고, 오늘 안에 이어서 할 수 있습니다.', { ok: '그만하기', cancel: '계속하기' }).then(y => { if (y) { save(); SS.ses = null; go('home'); } });
}
function persist() { if (SS.ses && !SS.ses.practice) { store.ses = SS.ses; save(); } }
function nextStep() {
  clearTimeout(SS.timer);
  hush();
  const s = SS.ses;
  if (!s) return;
  s.i = Math.min(s.i + 1, s.steps.length - 1);
  persist();
  renderSession();
}
// 맞힘·틀림 기록(연습이 아니면 오늘 기록·복습 일정에)
function record(ok, { id, kana, again } = {}) {
  const s = SS.ses;
  s.n++; if (ok) s.ok++;
  if (!s.practice) {
    const day = dayNo(), d = store.days[day] || (store.days[day] = { n: 0, ok: 0 });
    d.n++; if (ok) d.ok++;
    const grade = (bag, key) => {
      if (again && ok) { bag[key] = Object.assign(bag[key] || {}, { b: 1, d: day + 1, l: day }); bag[key].n = (bag[key].n || 0) + 1; }
      else bag[key] = srsGrade(bag[key], ok, day);
    };
    if (id) grade(store.cards, id);
    if (kana) grade(store.kana, kana);
  }
  persist();
}
// 틀린 것은 끝에서 한 번 더
function requeue(step) {
  const s = SS.ses;
  if (step.again) return;
  const key = step.id || step.k;
  if (s.steps.some((x, j) => j > s.i && x.again && (x.id || x.k) === key)) return;
  s.steps.splice(s.steps.length - 1, 0, { ...step, m: step.t === 'q' ? 'ja2ko' : step.m, again: true, fresh: false });
}
function setKeys(map) { SS.keys = map; }
document.addEventListener('keydown', e => {
  if (!SS.keys || !$('#session') || $('.sheet-bg') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const fn = SS.keys[e.key];
  if (fn) { e.preventDefault(); fn(); }
});

function renderSession() {
  const s = SS.ses;
  if (!s) { go('home', false); return; }
  const step = s.steps[s.i], total = s.steps.length - 1;
  setKeys(null);
  const app = $('#app');
  app.textContent = '';
  const body = h('div', { class: 'body' });
  app.append(h('section', { class: 'screen', id: 'session', dataset: { step: step.t } },
    h('header', { class: 'top' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '그만하기', id: 'sQuit', html: ic('close'), onclick: quitSession }),
      h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': s.i }, h('i', { style: `width:${total ? Math.round((s.i / total) * 100) : 100}%` })),
      h('span', { class: 'count num', text: step.t === 'done' ? '' : `${s.i + 1}/${total}` })),
    body));
  window.scrollTo(0, 0);
  const fn = { tip: stepTip, learn: stepLearn, q: stepQuiz, part: stepParticle, build: stepBuild, conj: stepConj, klearn: stepKanaLearn, kq: stepKanaQuiz, sub: stepSub, done: stepDone }[step.t];
  fn(step, body);
}
// 아래 ‘다음’ 단추
function nextBar(body, label = '다음', fn = nextStep) {
  const b = h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'sNext', onclick: fn }, label, h('span', { html: ic('next', 20) }));
  body.append(h('div', { class: 'nextbar' }, b));
  setKeys(Object.assign({}, SS.keys || {}, { Enter: fn, ' ': fn }));
  return b;
}
function kicker(...parts) { return h('p', { class: 'kicker' }, ...parts); }
// 보기 단추 묶음: onPick(i) → 맞으면 true
function choiceList(items, render, onPick, { cls = '', grid2 = false } = {}) {
  const box = h('div', { class: 'choices' + (grid2 ? ' choices--2' : '') });
  const btns = items.map((it, i) => {
    const b = h('button', { class: 'choice ' + cls, type: 'button', dataset: { i, k: String(it) } }, grid2 ? null : h('span', { class: 'no', text: String(i + 1) }), render(it, i));
    b.addEventListener('click', () => pick(i));
    return b;
  });
  let done = false;
  function pick(i) {
    if (done) return;
    done = true;
    const right = onPick(i);
    btns.forEach(b => { b.disabled = true; });
    btns[i].classList.add(right === i ? 'is-right' : 'is-wrong');
    if (right !== i) btns[right].classList.add('is-right');
  }
  box.append(...btns);
  const keys = {};
  items.forEach((_, i) => { keys[String(i + 1)] = () => pick(i); });
  setKeys(keys);
  return box;
}
function feedback(body, ok, text) {
  body.append(h('p', { class: 'feedback feedback--' + (ok ? 'ok' : 'no'), role: 'status', text: text || (ok ? '맞았습니다.' : '아쉬워요.') }));
}
const autoNext = (ms = 1100) => { clearTimeout(SS.timer); SS.timer = setTimeout(() => { if ($('#sNext')) nextStep(); }, ms); };

// ── 단계: 문법 풀이 ──
function stepTip(step, body) {
  const U = UNITS[step.u];
  body.append(kicker(h('span', { class: 'tag', text: `${U.no}단원` }), U.title),
    h('div', { class: 'card' }, mixEl(U.gram, 'p', { class: 'gram' }), mixEl(U.tip, 'p', { class: 'tiptext' }),
      U.sents[0] ? h('div', { class: 'ex' }, h('div', { class: 'ex-head' }, h('span', { text: '이렇게 씁니다' }), sayBtn(() => saySent(U.sents[0]), { label: '예문 듣기' })), nrEl(U.sents[0])) : null));
  body.append(h('p', { class: 'hint', text: `새 낱말 ${U.words.length}개를 익히고 바로 확인합니다.` }));
  nextBar(body, '새 낱말 익히기');
}
// ── 단계: 새 낱말 ──
function stepLearn(step, body) {
  const w = WORD[step.id], U = UNITS[w.unit], k = U.words.indexOf(w.id) + 1;
  body.append(kicker(h('span', { class: 'tag', text: '새 낱말' }), `${k}/${U.words.length} · ${U.no}단원 ${U.title}`), wordCard(w));
  if (store.settings.auto) setTimeout(() => { if ($('#session') && SS.ses && SS.ses.steps[SS.ses.i] === step) sayWord(w); }, 250);
  nextBar(body);
}
// ── 단계: 낱말 문제(뜻 고르기·듣고 고르기·일본어 고르기) ──
function stepQuiz(step, body) {
  const w = WORD[step.id];
  let m = step.m || 'ja2ko';
  if (m === 'listen' && !TTS.ok) m = 'ja2ko';
  const upto = Math.max(w.unit, (store.next || 0) - 1);
  const ids = wordChoices(w.id, wordPool(upto));
  const right = ids.indexOf(w.id);
  const label = step.again ? '다시 한 번' : step.fresh ? '확인' : '복습';
  body.append(kicker(h('span', { class: 'tag' + (step.again ? ' tag--shu' : ''), text: label }), m === 'ko2ja' ? '일본어로는?' : m === 'listen' ? '듣고 뜻 고르기' : '뜻 고르기'));
  const card = h('div', { class: 'card' });
  if (m === 'ja2ko') card.append(h('div', { class: 'word' }, h('div', null, h('div', { class: 'big-ja' + bigCls(furiText(w.ja)) }, jaEl(w.ja)), store.settings.yomi && !store.settings.furi ? yomiEl(w, { kana: false }) : null), sayBtn(() => sayWord(w), { big: true })));
  else if (m === 'listen') { card.append(h('div', { style: 'display:flex;justify-content:center;padding:10px 0' }, sayBtn(() => sayWord(w), { big: true, label: '다시 듣기' }))); setTimeout(() => { if (SS.ses && SS.ses.steps[SS.ses.i] === step) sayWord(w); }, 300); }
  else card.append(h('div', { class: 'promptko', text: w.mean }));
  body.append(card, h('p', { class: 'ask', text: m === 'ko2ja' ? '알맞은 일본어를 고르세요' : '뜻을 고르세요' }));
  const after = h('div');
  body.append(choiceList(ids, id => (m === 'ko2ja' ? h('span', { class: 'ja' }, jaEl(WORD[id].ja)) : h('span', { text: WORD[id].mean })), i => {
    const ok = i === right;
    record(ok, { id: w.id, again: step.again });
    if (!ok) requeue(step);
    feedback(after, ok, ok ? '맞았습니다.' : `정답은 ‘${m === 'ko2ja' ? furiText(w.ja) : w.mean}’`);
    if (m !== 'ja2ko' || !ok) after.append(h('div', { class: 'note' }, h('b', { lang: 'ja', text: furiText(w.ja) }), ' ', h('span', { lang: 'ja', text: hasKanji(w.ja) ? w.kana : '' }), ' ', store.settings.yomi ? w.yomi : '', ' — ', w.mean));
    sayWord(w);
    nextBar(after);
    if (ok) autoNext(1200);
    return right;
  }), after);
}
// ── 단계: 조사 고르기 ──
function stepParticle(step, body) {
  const S = step.s != null ? SENTS[step.s] : parseSent(step.src);
  const q = particleQ(S, Math.random, step.want);
  if (!q) { nextStep(); return; }
  const c = S.chunks[q.ci];
  body.append(kicker(h('span', { class: 'tag tag--shu', text: '조사' }), '빈칸에 들어갈 조사는?'));
  const stage = h('div', { class: 'card' }, nrEl(S, { blank: q.ci }));
  body.append(stage, h('p', { class: 'ask' }, `우리말 ‘${c.kp.replace(/[()]/g, '')}’ 자리입니다`));
  const after = h('div');
  body.append(choiceList(q.choices, p => h('span', { lang: 'ja', text: p }), i => {
    const right = q.choices.indexOf(q.ans), ok = i === right;
    record(ok);
    stage.replaceChildren(h('div', { class: 'ex-head', style: 'margin:0 0 8px' }, h('span', { text: sentKo(S) }), sayBtn(() => saySent(S))), nrEl(S, { blank: q.ci, reveal: true }));
    feedback(after, ok, ok ? '맞았습니다.' : `정답은 ${q.ans}`);
    const P = PARTICLES.find(x => x.p === q.ans);
    const lines = [];
    if (q.pitfall) lines.push(S.note || pitfallNote(c));
    else {
      lines.push(`${c.ko}${c.kp.replace(/[()]/g, '')} = ${furiText(c.ja)}${c.jp}` + (P ? ` · ${q.ans}: ${P.sum}` : ''));
      if (S.note) lines.push(S.note);
    }
    after.append(...lines.map(t => mixEl(t, 'div', { class: 'note' + (q.pitfall ? ' note--shu' : '') })));
    saySent(S);
    nextBar(after);
    return right;
  }, { cls: 'choice--p', grid2: true }), after);
}
// ── 단계: 문장 만들기 ──
function stepBuild(step, body) {
  const S = step.s != null ? SENTS[step.s] : parseSent(step.src);
  const tiles = buildTiles(S);
  body.append(kicker(h('span', { class: 'tag', text: '문장' }), '우리말 차례대로 일본어 덩이를 놓으세요'));
  const slots = S.chunks.map(() => h('div', { class: 'nr-j' }, h('span', { class: 'slot' })));
  const stage = h('div', { class: 'card' }, nrEl(S, { slots }));
  const hint = h('div', { 'aria-live': 'polite' });
  const bank = h('div', { class: 'bank' });
  let pos = 0, miss = 0, slotMiss = 0;
  const mark = () => slots.forEach((sl, i) => { const sp = sl.querySelector('.slot'); if (sp) sp.classList.toggle('next', i === pos); });
  mark();
  const finish = () => {
    const ok = miss === 0;
    record(ok);
    stage.replaceChildren(h('div', { class: 'ex-head', style: 'margin:0 0 8px' }, h('span', { text: ok ? '한 번에 맞혔습니다' : `${miss}번 헷갈렸습니다` }), sayBtn(() => saySent(S))), nrEl(S));
    bank.remove();
    hint.textContent = '';
    feedback(hint, ok, ok ? '잘했습니다.' : '완성했습니다.');
    if (S.note) hint.append(mixEl(S.note, 'div', { class: 'note' }));
    saySent(S);
    nextBar(hint);
  };
  const btns = tiles.map(t => {
    const b = h('button', { class: 'tilebtn', type: 'button', dataset: { k: furiText(t.ja) } }, chunkEl(t.ja));
    b.addEventListener('click', () => {
      if (b.classList.contains('used')) return;
      const want = S.chunks[pos];
      if (furiText(t.ja) === furiText(chunkJa(want))) {
        slots[pos].replaceChildren(h('span', { class: 'fill' }, chunkEl(t.ja)));
        b.classList.add('used');
        pos++; slotMiss = 0;
        hint.textContent = '';
        mark();
        if (pos >= S.chunks.length) finish();
      } else {
        miss++; slotMiss++;
        b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
        const pit = t.i < 0 && isPitfall(want) && furiText(t.ja) === furiText(want.ja + koImplied(want));
        hint.replaceChildren(mixEl(pit ? `${furiText(t.ja)}가 아니라 ${furiText(chunkJa(want))} — ${S.note || pitfallNote(want)}` : `우리말 ‘${want.ko}${want.kp && want.kp[0] !== '(' ? want.kp : ''}’에 맞는 덩이가 아닙니다.`, 'div', { class: 'note' + (pit ? ' note--shu' : '') }));
        if (slotMiss >= 3) btns.forEach((x, j) => { if (!x.classList.contains('used') && furiText(tiles[j].ja) === furiText(chunkJa(want))) x.style.borderColor = 'var(--ai)'; });
      }
    });
    return b;
  });
  bank.append(...btns);
  body.append(stage, bank, hint);
}
// ── 단계: 활용 ──
const JA_SUF_NAME = { masu: 'ます', masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした', tai: 'たい', mashou: 'ましょう' };
function conjRule(w, form) {
  if (w.kind === 'v') {
    const end = w.kana.slice(-1);
    if (w.g === 3) return w.ja.endsWith('する') ? 'する는 し로 바뀝니다: します·して·しない.' : '来る는 来(き)ます·来(き)て·来(こ)ない처럼 읽기가 바뀝니다.';
    if (JA_SUF_NAME[form]) return w.g === 2 ? `2그룹: る를 떼고 ${JA_SUF_NAME[form]}` : `1그룹: 끝소리 ${end} → ${G1_I[end]}, 그다음 ${JA_SUF_NAME[form]}`;
    if (form === 'te' || form === 'ta' || form === 'teiru') {
      const tail = form === 'ta' ? ' (た형은 て형의 て를 た로)' : form === 'teiru' ? ' + います' : '';
      if (w.g === 2) return `2그룹: る → て${tail}`;
      return (w.ja.startsWith('行') ? '行く는 예외로 行って' : `1그룹 て형: ${end} → ${G1_TE[end]}`) + tail;
    }
    if (form === 'nai' || form === 'nakatta') {
      const tail = form === 'nakatta' ? ' (과거는 ない → なかった)' : '';
      if (w.ja === 'ある') return 'ある의 부정은 ない(없다)' + tail;
      return (w.g === 2 ? '2그룹: る를 떼고 ない' : `1그룹: 끝소리 ${end} → ${G1_A[end]}${end === 'う' ? '(う는 わ)' : ''}, 그다음 ない`) + tail;
    }
    return '';
  }
  if (w.kind === 'i') return ({ desu: '그대로 です', neg: 'い → くないです', past: 'い → かったです', pastNeg: 'い → くなかったです', te: 'い → くて', mod: '명사 앞에는 그대로' }[form] || '') + (w.ja === 'いい' ? ' (いい는 よ로 바뀝니다: よくない·よかった)' : '');
  return ({ desu: 'です', neg: 'じゃないです', past: 'でした', pastNeg: 'じゃなかったです', te: 'で', mod: '명사 앞에는 な' }[form] || '') + (/い$/.test(furiText(w.ja)) ? ' — い로 끝나도 な형용사입니다' : '');
}
function stepConj(step, body) {
  const w = WORD[step.id], q = conjQ(w, step.f);
  const fname = (w.kind === 'v' ? VERB_FORMS : ADJ_FORMS).find(f => f[0] === step.f)[1];
  body.append(kicker(h('span', { class: 'tag', text: '활용' }), groupName(w)));
  body.append(h('div', { class: 'card' },
    h('div', { class: 'conj-head' }, h('span', { class: 'big-ja long', lang: 'ja' }, jaEl(w.ja, true)), sayBtn(() => sayWord(w)), h('span', { class: 'hint', style: 'margin:0', text: w.mean })),
    h('div', { class: 'target' }, mixEl(`${fname}`, 'small'), q.ko)));
  body.append(h('p', { class: 'ask', text: '알맞은 꼴을 고르세요' }));
  const after = h('div');
  body.append(choiceList(q.choices, x => h('span', { class: 'ja' }, jaEl(x, true)), i => {
    const right = q.choices.indexOf(q.right), ok = i === right;
    record(ok);
    feedback(after, ok, ok ? '맞았습니다.' : `정답은 ${furiText(q.right)}`);
    after.append(mixEl(conjRule(w, step.f), 'div', { class: 'note' }));
    sayJa(q.right);
    nextBar(after);
    return right;
  }), after);
}
// ── 단계: 가나 익히기·문제 ──
function stepKanaLearn(step, body) {
  const g = KANA_GROUPS[step.g];
  body.append(kicker(h('span', { class: 'tag', text: '가나' }), g.name),
    h('p', { class: 'lead2', text: '글자를 눌러 소리를 들어 보세요. 다 보고 나면 바로 문제로 확인합니다.' }));
  const grid = h('div', { class: 'kgrid' + (g.ks[0].length > 1 ? ' kgrid--3' : '') });
  for (const k of g.ks) grid.append(h('button', { class: 'kcell', type: 'button', onclick: () => TTS.speak(k) }, h('b', { lang: 'ja', text: k }), h('span', { text: kanaSound(k) })));
  body.append(grid);
  nextBar(body, '문제 풀기');
}
function stepKanaQuiz(step, body) {
  const q = kanaChoices(step.k), right = q.choices.indexOf(q.right);
  body.append(kicker(h('span', { class: 'tag' + (step.again ? ' tag--shu' : ''), text: step.again ? '다시 한 번' : '가나' }), '어떻게 읽을까요?'),
    h('div', { class: 'card' }, h('div', { class: 'bigkana', lang: 'ja', text: step.k })));
  const after = h('div');
  body.append(h('p', { class: 'ask', text: '소리를 고르세요' }), choiceList(q.choices, x => h('span', { text: x }), i => {
    const ok = i === right;
    record(ok, { kana: step.k, again: step.again });
    if (!ok) requeue(step);
    feedback(after, ok, ok ? '맞았습니다.' : `${step.k} = ${q.right}`);
    TTS.speak(step.k);
    nextBar(after);
    if (ok) autoNext(900);
    return right;
  }, { grid2: true }), after);
}
// ── 끝 ──
function stepDone(step, body) {
  const s = SS.ses, day = dayNo();
  let news = 0;
  if (!s.practice && !s.closed) {
    s.closed = true;
    if (s.unit != null) { if (store.units[s.unit] == null) store.units[s.unit] = day; store.next = Math.max(store.next, s.unit + 1); news = UNITS[s.unit].words.length; }
    if (s.steps.some(x => x.t === 'klearn')) store.kanaNext = Math.max(store.kanaNext, (s.steps.find(x => x.t === 'klearn').g || 0) + 1);
    const d = store.days[day] || (store.days[day] = { n: 0, ok: 0 });
    d.done = true;
    if (store.streak.last !== day) { store.streak.n = store.streak.last === day - 1 ? store.streak.n + 1 : 1; store.streak.last = day; }
    store.ses = null;
    save();
  } else if (!s.practice && s.unit != null) news = UNITS[s.unit].words.length;
  body.append(h('div', { class: 'done-hero' }, h('h2', { text: s.practice ? '연습 끝' : '오늘 학습 끝' }),
    h('p', { text: s.practice ? s.title : s.unit != null ? `${UNITS[s.unit].no}단원 ‘${UNITS[s.unit].title}’을 익혔습니다.` : '복습을 마쳤습니다.' })));
  const stats = h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('b', { class: 'num', text: String(s.n) }), h('span', { text: '푼 문제' })),
    h('div', { class: 'stat' }, h('b', { class: 'num', text: pct(s.ok, s.n) }), h('span', { text: '정답률' })),
    s.practice ? h('div', { class: 'stat' }, h('b', { class: 'num', text: String(s.ok) }), h('span', { text: '맞힌 문제' }))
      : h('div', { class: 'stat' }, h('b', { class: 'num', text: `${store.streak.n}일` }), h('span', { text: '이어서 공부' })));
  body.append(stats);
  if (!s.practice) {
    const dueTomorrow = Object.values(store.cards).filter(c => c.d <= day + 1).length;
    body.append(h('p', { class: 'lead2', text: `${news ? `새 낱말 ${news}개를 더했습니다. ` : ''}내일 복습할 낱말은 ${dueTomorrow}개입니다. 잊어버릴 때쯤 다시 묻습니다.` }));
  }
  const row = h('div', { class: 'row' });
  if (!s.practice && store.next < UNITS.length) row.append(h('button', { class: 'btn', type: 'button', id: 'sMore', text: '다음 단원도 배우기', onclick: () => startSession({ unit: store.next }) }));
  row.append(h('button', { class: 'btn btn--primary', type: 'button', id: 'sHome', text: s.practice ? '돌아가기' : '첫 화면으로', onclick: () => { SS.ses = null; if (s.practice) goBack(); else go('home'); } }));
  body.append(row);
  setKeys({ Enter: () => $('#sHome').click() });
}
