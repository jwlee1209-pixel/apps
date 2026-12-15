// ───────────────────────── 연습 진행: 발음 포인트 → 따라 말하기 → 우리말 보고 말하기 → 복습 → 마침 ─────────────────────────
const SS = { ses: null, tick: 0 };
const STAGE = { fi: '발음 포인트', fq: '발음 포인트', fs: '발음 포인트', fr: '발음 포인트', s: '따라 말하기', k: '우리말 보고 말하기', r: '복습',
  pi: '핵심 패턴', pc: '덩어리 익히기', ps: '바꿔 말하기', pk: '우리말 보고 말하기', pm: '내 문장 만들기', pr: '패턴 복습',
  qw: '시간 버는 표현', qa: '즉문즉답', sh1: '① 글 없이 듣기', sh2: '② 글 확인', sh3: '③ 리듬 따라 5번', sh4: '④ 보지 않고 말하기', sh5: '⑤ 바꿔 말하기', rp: '내 차례', fx: '교정 및 반복', done: '마침' };
const GOOD = 80;    // 따라 말하기 ‘잘 말함’ 점수(소리 실수 없이)
const isGood = j => (j.good != null ? j.good : j.score >= GOOD);
function sentP(step) {
  if (step.h) { const sh = shOf(step.h); return sh ? parseMarkup(sh.m) : plainSent(''); }
  if (step.p) {
    const pat = patOf(step.p);
    if (!pat) return plainSent('');
    if (step.t === 'pc') { const C = parseMarkup(pat.m); C.words.forEach(w => { w.pat = true; }); return C; }
    return patSent(pat, pat.ex[step.e || 0][0]);
  }
  if (step.mine) { const m = store.mine.find(x => x.id === step.mine); return m ? plainSent(m.en) : plainSent(''); }
  const s = sentOf(step.id);
  return s ? parseMarkup(s.src) : plainSent('');
}
function sentInfo(step) {
  if (step.h) { const sh = shOf(step.h); return { ko: sh ? sh.ko : '', note: '', d: 0 }; }
  if (step.p) {
    const pat = patOf(step.p);
    if (!pat) return { ko: '', note: '', d: 0 };
    return step.t === 'pc' ? { ko: pat.ko, note: pat.tip, d: 0 } : { ko: pat.ex[step.e || 0][1], note: '', d: 0 };
  }
  if (step.mine) { const m = store.mine.find(x => x.id === step.mine) || {}; return { ko: m.ko || '', note: '', d: 0 }; }
  return sentOf(step.id) || { ko: '', note: '', d: 0 };
}
function newSession(kind, steps, extra = {}) {
  if (NEXT_BLK && !extra.blk) extra = Object.assign({}, extra, { blk: NEXT_BLK });   // 하루 30분 칸에서 시작
  NEXT_BLK = '';
  SS.ses = Object.assign({ kind, steps, i: 0, res: {}, t0: Date.now(), sec: 0, said: 0, missed: {} }, extra);
  SS.tick = Date.now();
  persistSes();
  go('lesson');
}
function startDay(d) {
  const review = dueIds(store.cards, today(), store.settings.rev, d);
  newSession('day', planDay(d, { review, warm: store.settings.warm }), { d });
}
function startReview() {
  const ids = dueIds(store.cards, today(), 40);
  if (!ids.length) { toast('오늘 복습할 문장이 없어요.'); return; }
  newSession('review', [...ids.map(id => ({ t: 'r', id })), { t: 'done' }]);
}
function startFocus(fid) { newSession('focus', [...focusSteps(fid, { quiz: 3 }), { t: 'done' }], { fid }); }
function startMine(ids) { newSession('mine', [...ids.map(id => ({ t: 's', mine: id })), { t: 'done' }]); }
// 문장 따라하기만(발음 포인트·우리말 보고 말하기·복습 없이)
function startFollow(ids, label = '') { if (ids.length) newSession('follow', [...ids.map(id => ({ t: 's', id })), { t: 'done' }], { label }); }
// 쉐도잉 문장(st.h)
function hardIds(max = 10) {
  const sc = {};
  for (const [id, e] of Object.entries(store.fol)) if (sentOf(id) && e.n) sc[id] = Math.min(sc[id] ?? 100, e.g === false ? Math.min(e.l, GOOD - 1) : e.l);
  for (const [id, c] of Object.entries(store.cards)) if (sentOf(id) && c.n && c.last != null) sc[id] = Math.min(sc[id] ?? 100, c.last);
  return Object.keys(sc).filter(id => sc[id] < GOOD).sort((a, b) => sc[a] - sc[b] || ALL_IDS.indexOf(a) - ALL_IDS.indexOf(b)).slice(0, max);
}
function startRetry(ids) { newSession('retry', [...ids.map(id => ({ t: 's', id })), ...shuffled(ids).map(id => ({ t: 'k', id })), { t: 'done' }]); }
function persistSes() {
  const s = SS.ses;
  store.ses = s && s.steps[s.i] && s.steps[s.i].t !== 'done' ? sesForSave(s) : null;
  save();
}
// 연습 시간: 단계마다 지난 시간(한 단계 최대 2분)
function addTime() {
  const now = Date.now(), dt = Math.min(120, (now - (SS.tick || now)) / 1000);
  SS.tick = now;
  if (!SS.ses || dt <= 0) return;
  SS.ses.sec += dt;
  logToday().sec += dt;
}
function stepRes(i = SS.ses.i) { return (SS.ses.res[i] = SS.ses.res[i] || {}); }
// 말한 횟수·약한 낱말 기록(세션 밖 — 교정 목록·말하기 평가의 읽기 — 에서도 부른다)
function noteSaid(r) {
  if (SS.ses) SS.ses.said++;
  logToday().said++;
  noteWeak(store.weak, r.toks, today());
  if (SS.ses) for (const t of r.toks) if ((t.st === 'miss' || t.st === 'sub') && !FN_WORDS.has(t.w)) SS.ses.missed[t.w] = (SS.ses.missed[t.w] || 0) + 1;
  save();
}
function quitLesson() { addTime(); persistSes(); go('home'); }
function nextStep() {
  const s = SS.ses;
  if (!s) return;
  addTime();
  finishStep(s.i);
  if (s.i < s.steps.length - 1) s.i++;
  persistSes();
  renderLesson();
}
function prevStep() {
  const s = SS.ses;
  if (!s || s.i === 0) return;
  addTime();
  s.i--;
  persistSes();
  renderLesson();
}
// 단계를 떠날 때 기록: 우리말 보고 말하기·복습은 복습 상자에 반영
function finishStep(i) {
  const s = SS.ses, st = s.steps[i], r = s.res[i] || {};
  // 패턴 복습: 패턴 카드에 반영(새 패턴 카드는 연습을 마칠 때 만든다)
  if (st.t === 'pr' && st.p && r.first != null && !r.graded) {
    store.pcards[st.p] = gradeCard(store.pcards[st.p], r.first >= PASS && !r.peek, r.first, today());
    r.graded = true;
    save();
  }
  if ((st.t === 'k' || st.t === 'r') && st.id && r.first != null && !r.graded) {
    const pass = r.first >= PASS && !r.peek;
    const c = store.cards[st.id];
    store.cards[st.id] = st.t === 'k' && !c ? newCard(r.peek ? Math.min(r.first, 60) : r.first, today()) : gradeCard(c, pass, r.first, today());
    r.graded = true;
    save();
  }
  if (st.t === 'fq' || st.t === 'fs' || st.t === 'fr') { const f = (store.focus[st.f] = store.focus[st.f] || { n: 0 }); f.l = today(); }
}
function stageCount(s) {
  const st = s.steps[s.i], same = s.steps.map((x, k) => [x, k]).filter(([x]) => x.t === st.t);
  return { n: same.findIndex(([, k]) => k === s.i) + 1, of: same.length };
}
function renderLesson() {
  const s = SS.ses;
  if (!s) { go('home'); return; }
  const st = s.steps[s.i];
  if (!st) { go('home'); return; }
  if (st.t === 'done') { renderDone(); return; }
  const { n, of } = stageCount(s);
  let label = ['s', 'k', 'r', 'pr', 'qa', 'fx'].includes(st.t) ? `${STAGE[st.t]} ${n}/${of}` : STAGE[st.t];
  if (st.h) { const hs = [...new Set(s.steps.filter(x => x.h).map(x => x.h))]; if (hs.length > 1) label += ` · ${hs.indexOf(st.h) + 1}/${hs.length}`; }
  if (st.t === 'rp') label = `${STAGE.rp} ${st.k + 1}/${s.steps.filter(x => x.t === 'rp').length}`;
  if (st.t === 'pk') { const same = s.steps.map((x, k) => [x, k]).filter(([x]) => x.t === 'pk' && x.p === st.p); label = `${STAGE.pk} ${same.findIndex(([, k]) => k === s.i) + 1}/${same.length}`; }
  const total = s.steps.length - 1;
  const bar = h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': s.i }, h('i', { style: `width:${Math.round((s.i / total) * 100)}%` }));
  const body = h('section', { class: 'step step-' + st.t });
  const foot = h('footer', { class: 'stepfoot' });
  const el = screen('lesson', topBar(label, { back: quitLesson, backIcon: 'close', backLabel: '그만하고 나가기(이어서 할 수 있어요)', right: s.i > 0 ? h('button', { class: 'textbtn', type: 'button', 'aria-label': '앞 단계로', onclick: prevStep }, '이전') : null }), bar, body, foot);
  el.dataset.step = st.t;
  ({ fi: viewFocusIntro, fq: viewFocusQuiz, fs: viewFocusSay, fr: viewFocusRepeat, s: viewLearn, k: viewRecall, r: viewRecall,
    pi: viewPatIntro, pc: viewLearn, ps: viewPatList, pk: viewRecall, pm: viewPatMake, pr: viewRecall, qw: viewQuickWarm, qa: viewQuick,
    sh1: viewSh1, sh2: viewSh2, sh3: viewLearn, sh4: viewRecall, sh5: viewSh5, rp: viewRoleTurn, fx: viewFix })[st.t](st, body, foot);
}
function nextBtn(label = '다음', o = {}) {
  return h('button', { id: 'sNext', class: 'btn primary wide' + (o.quiet ? ' quietbtn' : ''), type: 'button', onclick: nextStep }, h('span', null, label), icEl('next', 20));
}
function nextLabel() {
  const s = SS.ses, cur = s.steps[s.i], nx = s.steps[s.i + 1];
  if (!nx || nx.t === 'done') return '마치기';
  if (nx.t === 'pi' && cur.p && nx.p !== cur.p) return '다음 패턴';
  if (nx.t === 'qa' && cur.t === 'qa') return '다음 질문';
  if (nx.t === 'rp' && cur.t === 'rp') return '다음 차례';
  if (nx.t === 'sh1' && cur.h) return '다음 문장';
  if (STAGE[nx.t] !== STAGE[cur.t] || (nx.t === 'pk' && cur.t === 'pk' && nx.p !== cur.p)) return `다음: ${STAGE[nx.t]}`;
  return cur.t === 's' ? '다음 문장' : '다음';
}
// 마이크 단추(누르고 말하기 → 저절로 멈춤 → 결과)
function micButton(o) {
  const wrap = h('div', { class: 'micwrap' + (o.small ? ' small' : '') });
  const b = h('button', { class: 'mic', type: 'button', 'aria-label': o.label || '누르고 말하기' }, icEl('mic', o.small ? 20 : 30));
  const hint = h('div', { class: 'michint' }, o.small ? '' : o.hint || '누르고 말하기');
  const live = h('div', { class: 'live', lang: 'en', 'aria-live': 'polite' });
  let on = false;
  b.addEventListener('click', async () => {
    if (on) { stopListen(); return; }
    if (!canListen()) { toast(noListenMsg(), 7000); return; }
    on = true;
    b.classList.add('on');
    if (!o.small) hint.textContent = '듣고 있어요 — 말이 끝나면 저절로 멈춰요';
    live.textContent = '';
    const r = await listen({ onPartial: t => { live.textContent = t; }, maxMs: o.maxMs });
    on = false;
    b.classList.remove('on');
    if (!o.small) hint.textContent = o.hint || '누르고 말하기';
    live.textContent = '';
    if (!b.isConnected) return;
    if (!r.alts.length) { if (r.msg) toast(r.msg, 6500); if (r.off) setTimeout(refreshView, 60); return; }
    o.onResult(r.alts);
  });
  wrap.append(b, hint, live);
  return wrap;
}
const maxMsFor = P => Math.min(16000, 4500 + P.words.length * 600);

// ── 발음 포인트 소개 ──
function viewFocusIntro(st, body, foot) {
  const f = FOCUS[st.f];
  body.append(h('h2', { class: 'ftitle' }, f.title), h('p', { class: 'fwhat' }, f.what));
  body.append(h('ul', { class: 'fhow' }, f.how.map(x => h('li', null, inlineMarks(x)))));
  if (f.pairs) {
    body.append(h('h3', { class: 'sub' }, '눌러서 들어 보세요'));
    body.append(h('div', { class: 'pairs' }, f.pairs.map(([a, b]) => h('div', { class: 'pair' }, wordChip(a), h('span', { class: 'vs' }, '↔'), wordChip(b)))));
  }
  if (f.items) {
    body.append(h('h3', { class: 'sub' }, f.pairs ? '이렇게도 들어 보세요' : '눌러서 들어 보세요'));
    body.append(h('div', { class: 'items' }, f.items.map(src => { const P = parseMarkup(src); return h('div', { class: 'item' }, playBtn(() => P.text, { text: '', label: '듣기', cls: 'ghost round' }), scoreEl(P, { size: 'sm' })); })));
  }
  foot.append(nextBtn('연습하기'));
}
// 설명 글 안의 *강세* 표시를 굵게
function inlineMarks(text) {
  const out = [];
  String(text).split(/(\S*\*[^*\s]+\*\S*)/).forEach(part => {
    if (!/\*/.test(part)) { if (part) out.push(part); return; }
    out.push(scoreEl(parseMarkup(part), { size: 'in', arrows: false }));
  });
  return out;
}
function wordChip(w) {
  return h('button', { class: 'chip', type: 'button', lang: 'en', onclick: () => speak(w, store.settings.rate * 0.9) }, icEl('sound', 16), h('span', null, w));
}
// ── 듣고 고르기 ──
function viewFocusQuiz(st, body, foot) {
  const f = FOCUS[st.f], pair = f.pairs[st.p], target = pair[st.say], r = stepRes();
  body.append(h('h2', { class: 'ask' }, '어느 낱말이 들렸나요?'));
  const replay = h('button', { class: 'btn big', type: 'button', onclick: () => speak(target, store.settings.rate * 0.9) }, icEl('sound', 24), h('span', null, '다시 듣기'));
  const fb = h('div', { class: 'qfb', role: 'status' });
  const choices = h('div', { class: 'choices' }, pair.map(w => h('button', { class: 'choice', type: 'button', lang: 'en', dataset: { k: w }, onclick: () => pick(w) }, w)));
  body.append(h('div', { class: 'center' }, replay), choices, fb);
  const both = () => h('button', { class: 'btn ghost', type: 'button', onclick: async () => { await speak(pair[0]); await new Promise(z => setTimeout(z, 350)); speak(pair[1]); } }, icEl('sound', 18), h('span', null, `둘 다 듣기: ${pair[0]} → ${pair[1]}`));
  function show() {
    for (const b of $$('.choice', choices)) {
      b.disabled = true;
      b.classList.toggle('right', b.dataset.k === target);
      b.classList.toggle('wrong', b.dataset.k === r.pick && r.pick !== target);
    }
    fb.innerHTML = '';
    fb.append(h('p', { class: r.ok ? 'good' : 'bad' }, r.ok ? `맞아요. ‘${target}’였어요.` : `‘${target}’였어요. ${CAT[catOfFocus(st.f)] ? CAT[catOfFocus(st.f)].tip : ''}`), both());
  }
  function pick(w) { if (r.pick) return; r.pick = w; r.ok = w === target; show(); }
  if (r.pick) show();
  else { clearTimeout(AUTO.t); AUTO.t = setTimeout(() => { AUTO.t = 0; if (replay.isConnected) speak(target, store.settings.rate * 0.9); }, 350); }
  foot.append(nextBtn(nextLabel()));
}
const catOfFocus = fid => Object.keys(CAT).find(k => CAT[k].focus === fid) || '';
// ── 낱말 하나씩 말해 보기 ──
function viewFocusSay(st, body, foot) {
  const f = FOCUS[st.f], r = stepRes();
  r.w = r.w || {};
  body.append(h('h2', { class: 'ask' }, '하나씩 말해 보세요'), h('p', { class: 'muted' }, '낱말 하나만 또렷하게. 짝 낱말로 들리면 알려 드려요.'));
  const list = h('div', { class: 'saylist' });
  for (const pi of st.ps) {
    const [a, b] = f.pairs[pi];
    for (const [w, other] of [[a, b], [b, a]]) {
      const res = h('div', { class: 'sayres', role: 'status' });
      const draw = () => {
        res.innerHTML = '';
        const x = r.w[w];
        if (!x) return;
        if (x.ok === true) res.append(h('span', { class: 'good' }, icEl('check', 16), ' 잘 들렸어요'));
        else if (x.ok === false) res.append(h('span', { class: 'bad' }, `‘${other}’처럼 들렸어요. `), h('span', { class: 'muted' }, x.cat && CAT[x.cat] ? CAT[x.cat].tip : ''));
        else res.append(h('span', { class: 'near' }, `‘${x.heard}’(으)로 들렸어요. 한 번 더!`));
      };
      list.append(h('div', { class: 'sayrow' },
        h('div', { class: 'sayw', lang: 'en' }, w),
        h('div', { class: 'sayctl' }, playBtn(() => w, { text: '', cls: 'ghost round', label: `${w} 듣기` }), micButton({ small: true, label: `${w} 말하기`, maxMs: 4000, onResult: alts => { r.w[w] = judgeWord(w, other, alts); SS.ses.said++; logToday().said++; save(); draw(); } })),
        res));
      draw();
    }
  }
  body.append(list);
  if (!canListen()) body.append(h('p', { class: 'warn' }, noListenMsg() + ' 듣고 소리 내어 따라 해 보세요.'));
  foot.append(nextBtn(nextLabel()));
}
// ── 따라 하기(낱말·짧은 말) — 억양 포인트는 녹음해서 끝 억양 확인 ──
function viewFocusRepeat(st, body, foot) {
  const f = FOCUS[st.f], r = stepRes(), usePitch = f.pitch && canRecord();
  r.it = r.it || {};
  body.append(h('h2', { class: 'ask' }, usePitch ? '듣고 녹음해서 억양을 맞춰 보세요' : '듣고 따라 말해 보세요'));
  if (usePitch) body.append(h('p', { class: 'muted' }, '화살표대로 끝을 올리거나 내려요. 녹음은 이 기기 안에서만 써요.'));
  const list = h('div', { class: 'saylist' });
  for (const k of st.items) {
    const P = parseMarkup(f.items[k]), res = h('div', { class: 'sayres', role: 'status' });
    const draw = () => {
      res.innerHTML = '';
      const x = r.it[k];
      if (x == null) return;
      if (usePitch) { for (const m of x.fb || []) res.append(h('div', { class: m.ok ? 'good' : 'near' }, m.text)); return; }
      res.append(h('span', { class: x.score >= GOOD ? 'good' : x.score >= 55 ? 'near' : 'bad' }, `${x.score}점 `), h('span', { class: 'muted' }, x.tip || ''));
    };
    const ctl = usePitch
      ? recButton({ small: true, onDone: async rec => { const an = rec.buf ? analyzeTrack(pitchTrack(rec.buf.getChannelData(0), rec.buf.sampleRate)) : null; r.it[k] = { fb: intoFeedback(P.end, an, textSyllables(P.text), modelDur(P.text)).slice(0, 2) }; save(); draw(); } })
      : micButton({ small: true, maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts); r.it[k] = { score: j.score, tip: j.tips[0] ? j.tips[0].text : '' }; noteSaid(j); draw(); } });
    list.append(h('div', { class: 'sayrow' }, scoreEl(P, { size: 'sm' }), h('div', { class: 'sayctl' }, playBtn(() => P.text, { text: '', cls: 'ghost round' }), ctl), res));
    draw();
  }
  body.append(list);
  foot.append(nextBtn(nextLabel()));
}
// 녹음 단추(작은 것: 목록용)
function recButton(o) {
  const wrap = h('div', { class: 'micwrap' + (o.small ? ' small' : '') });
  const b = h('button', { class: 'mic rec', type: 'button', 'aria-label': '녹음' }, icEl('rec', o.small ? 18 : 26));
  const hint = h('div', { class: 'michint' }, o.small ? '' : o.hint || '눌러서 녹음');
  const lvl = h('div', { class: 'lvl' }, h('i'));
  let on = false;
  b.addEventListener('click', async () => {
    if (on) { stopRecord(); return; }
    on = true; b.classList.add('on'); b.innerHTML = ''; b.append(icEl('stop', o.small ? 18 : 26));
    if (!o.small) hint.textContent = '녹음 중 — 말이 끝나면 저절로 멈춰요';
    const rec = await record({ onLevel: v => { lvl.firstChild.style.width = Math.round(v * 100) + '%'; } });
    on = false; b.classList.remove('on'); b.innerHTML = ''; b.append(icEl('rec', o.small ? 18 : 26));
    lvl.firstChild.style.width = '0';
    if (!o.small) hint.textContent = o.hint || '다시 녹음';
    if (!b.isConnected) return;
    if (rec.err) { toast(rec.msg, 5500); return; }
    o.onDone(rec);
  });
  wrap.append(b, hint, lvl);
  return wrap;
}

// ── 따라 말하기(새 문장) ──
function viewLearn(st, body, foot) {
  const P = sentP(st), info = sentInfo(st), r = stepRes();
  const scoreBox = h('div', { class: 'scorebox' });
  const drawScore = () => { scoreBox.innerHTML = ''; scoreBox.append(scoreEl(P, { size: 'lg', marks: r.last ? r.last.words : null })); };
  drawScore();
  if (st.t === 'pc') body.append(h('p', { class: 'patlead' }, '이 덩어리를 한 낱말처럼 — 막힘 없이 세 번 말해요. 뒷부분은 다음 단계에서 붙여요.'));
  body.append(scoreBox);
  if (info.ko && store.settings.ko) body.append(h('p', { class: 'ko' }, info.ko));
  if (info.note && store.settings.notes) body.append(h('p', { class: 'note' }, icEl('wave', 16), h('span', null, info.note)));
  body.append(h('div', { class: 'row listen' }, playBtn(() => P.text, { text: '듣기', cls: 'ghost' }), playBtn(() => P.text, { text: '천천히', slow: true, cls: 'ghost' })));
  const out = h('div', { class: 'out' });
  const dots = h('div', { class: 'dots', 'aria-label': '잘 말한 횟수' });
  // 한 번 따라 말한 결과(큰 마이크·코치의 ‘전체’ 단계 모두)
  const take = j => {
    r.tries = (r.tries || 0) + 1;
    r.best = Math.max(r.best || 0, j.score);
    if (j.good) r.good = (r.good || 0) + 1;
    else r.coach = { at: r.tries, st: {} };   // 새로 틀리면 코치 단계를 새로
    r.last = j;
    noteSaid(j);
    noteRepeat(st, j);
    drawScore(); drawOut();
    persistSes();
  };
  const drawOut = () => {
    out.innerHTML = '';
    const coaching = !!(r.last && !isGood(r.last) && canListen());
    if (r.last) out.append(resultEl(r.last, P, { noTips: coaching }));
    if (coaching) out.append(coachEl(P, r, info.note, take));
    else if (r.last && r.coach && r.tries > 1) out.append(h('p', { class: 'coachok' }, icEl('check', 16), h('span', null, '요령이 통했어요! 같은 느낌으로 한두 번 더 하면 입에 붙어요.')));
    dots.innerHTML = '';
    const NEED = st.need || 3;
    for (let k = 0; k < NEED; k++) dots.append(h('i', { class: k < (r.good || 0) ? 'on' : '' }));
    dots.append(h('span', null, (r.good || 0) >= NEED ? `${NEED === 5 ? '다섯' : '세'} 번 잘 말했어요!` : `잘 말한 횟수 ${r.good || 0}/${NEED} (80점 이상, 소리 실수 없이)`));
  };
  if (canListen()) {
    body.append(micButton({ hint: r.tries ? '다시 따라 말하기' : '누르고 따라 말하기', maxMs: maxMsFor(P), onResult: alts => take(judge(P, alts)) }), dots, out);
  } else {
    body.append(h('p', { class: 'warn' }, noListenMsg() + (canRecord() ? ' 아래 ‘녹음해서 억양 비교’로 내 소리를 들어 볼 수 있어요.' : ' 듣고 소리 내어 따라 해 보세요.')));
  }
  if (st.t !== 'pc') body.append(intonationPanel(P, r));
  drawOut();
  foot.append(nextBtn(nextLabel()));
  if (store.settings.auto && !r.heardOnce) { r.heardOnce = true; autoSpeak(P.text); }
}
// 문장마다 따라 말하기 점수(어려웠던 문장 고르기에 씀): fol[id] = { b 최고, l 마지막, g 마지막이 잘 말함인지, n 횟수 }
function noteRepeat(st, j) {
  if (!st || !st.id) return;
  const e = (store.fol[st.id] = store.fol[st.id] || { b: 0, l: 0, n: 0 });
  e.b = Math.max(e.b || 0, j.score); e.l = j.score; e.g = isGood(j); e.n = (e.n || 0) + 1;
}
// 따라하기 코치: 요령(많아야 셋) + 단계(낱말 → 덩어리 → 뒤에서부터 늘려 가기 → 전체). 단계마다 천천히 듣고 따라 말하기
function coachEl(P, r, note, take) {
  const plan = coachOf(P, r.last, note);
  if (!r.coach) r.coach = { at: r.tries || 0, st: {} };
  const state = r.coach.st;
  const box = h('section', { class: 'coach', 'aria-label': '따라하기 요령' });
  box.append(h('h3', { class: 'coachttl' }, '이렇게 해 보세요'));
  box.append(h('ul', { class: 'coachtips' }, plan.tips.map(t => h('li', null, t.text))));
  box.append(h('p', { class: 'coachhow' }, '아래 단계를 차례로 해요. 천천히 듣고 따라 말해서 80점이 넘으면 다음 단계로.'));
  const list = h('ol', { class: 'coachsteps' });
  const nextOpen = () => plan.steps.findIndex((s, k) => !(state[k] && state[k].good));
  plan.steps.forEach((s, k) => {
    const SP = s.kind === 'all' ? P : subSent(P, s.a, s.b);
    const done = !!(state[k] && state[k].good);
    const li = h('li', { class: 'cstep' + (done ? ' done' : '') + (k === nextOpen() ? ' cur' : ''), dataset: { kind: s.kind } });
    const res = h('div', { class: 'cres', role: 'status' });
    const drawRes = () => {
      res.innerHTML = '';
      const x = state[k];
      if (!x) return;
      if (x.good) res.append(h('span', { class: 'good' }, `${x.score}점, 좋아요${s.kind === 'all' ? '' : '. 다음 단계로'}`));
      else res.append(h('span', { class: x.score >= 55 ? 'near' : 'bad' }, `${x.score}점 `), h('span', { class: 'muted' }, x.tip || '천천히 한 번 더 듣고 다시 해 봐요.'));
    };
    const label = s.kind === 'build' ? `${COACH_LABEL.build} ${plan.steps.filter(x => x.kind === 'build').indexOf(s) + 1}` : COACH_LABEL[s.kind];
    li.append(
      h('span', { class: 'cnum', 'aria-hidden': 'true' }, done ? h('span', { html: ic('check', 14) }) : String(k + 1)),
      h('div', { class: 'cbody' }, h('span', { class: 'ckind' }, label), scoreEl(SP, { size: 'sm' })),
      h('div', { class: 'sayctl' },
        playBtn(() => SP.text, { text: '', cls: 'ghost round', slow: s.kind !== 'all', label: s.kind === 'all' ? '보통 빠르기로 듣기' : '천천히 듣기' }),
        micButton({ small: true, label: `${label} 따라 말하기`, maxMs: maxMsFor(SP), onResult: alts => {
          const j = judge(SP, alts);
          if (s.kind === 'all') { state[k] = { score: j.score, good: isGood(j) }; take(j); return; }
          state[k] = { score: j.score, good: isGood(j), tip: j.tips[0] ? j.tips[0].text : '' };
          noteSaid(j);
          persistSes();
          const fresh = coachEl(P, r, note, take);
          box.replaceWith(fresh);
        } })),
      res);
    drawRes();
    list.append(li);
  });
  box.append(list);
  return box;
}
// 녹음해서 억양 비교: 내 곡선 + (구글 목소리면) 원어민 곡선, 끝 억양·높낮이·빠르기 풀이, 번갈아 듣기
function intonationPanel(P, r) {
  const box = h('details', { class: 'into' + (canRecord() ? '' : ' off') });
  box.append(h('summary', null, icEl('wave', 18), h('span', null, '녹음해서 억양 비교')));
  if (!canRecord()) { box.append(noRecordEl()); return box; }
  const view = h('div', { class: 'intoview' });
  const draw = async () => {
    view.innerHTML = '';
    const x = r.rec;
    if (!x) { view.append(h('p', { class: 'muted' }, `원어민 소리를 듣고 녹음해 보세요. 끝 억양은 ${P.end === '↗' ? '올림 ↗' : '내림 ↘'}이에요.`)); return; }
    const model = await modelAnalysis(P.text);
    view.innerHTML = '';
    const mine = contourOf(x.an, 60), mc = model ? contourOf(model, 60) : null;
    view.append(pitchSvg(mine, mc, P.end));
    const sim = mc ? contourMatch(mine, mc) : null;
    const fb = intoFeedback(P.end, x.an, textSyllables(P.text), modelDur(P.text));
    if (sim != null) fb.unshift({ ok: sim >= 60, text: `원어민 억양과 닮은 정도 ${sim}%` });
    view.append(h('ul', { class: 'intofb' }, fb.map(m => h('li', { class: m.ok ? 'good' : 'near' }, m.text))));
    const mineBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => { stopSpeak(); const a = audioEl(); if (a) { a.onended = a.onpause = a.onerror = null; a.src = x.url; a.playbackRate = 1; a.play().catch(() => {}); } } }, icEl('play', 16), h('span', null, '내 소리'));
    const swap = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      await speak(P.text, store.settings.rate);
      await new Promise(z => setTimeout(z, 300));
      const a = audioEl(); if (a) { a.onended = a.onpause = a.onerror = null; a.src = x.url; a.playbackRate = 1; a.play().catch(() => {}); }
    } }, icEl('sound', 16), h('span', null, '원어민 → 나'));
    view.append(h('div', { class: 'row' }, mineBtn, swap));
  };
  const rb = recButton({ hint: '눌러서 녹음', onDone: rec => {
    if (r.rec && r.rec.url) try { URL.revokeObjectURL(r.rec.url); } catch (e) { /* 무시 */ }
    r.rec = { url: rec.url, an: rec.buf ? analyzeTrack(pitchTrack(rec.buf.getChannelData(0), rec.buf.sampleRate)) : null };
    draw();
  } });
  box.append(h('div', { class: 'intoctl' }, rb), view);
  box.addEventListener('toggle', () => { if (box.open) draw(); });
  return box;
}
// 녹음 기록은 화면을 떠나면 버리므로 기록 저장에서 뺀다
function sesForSave(s) { return JSON.parse(JSON.stringify(s, (k, v) => (k === 'rec' ? undefined : v))); }

// ── 우리말 보고 말하기 · 복습 ──
function viewRecall(st, body, foot) {
  const P = sentP(st), info = sentInfo(st), r = stepRes(), pat = st.p ? patOf(st.p) : null;
  if (st.t === 'r' && info.d) body.append(h('p', { class: 'from' }, `Day ${info.d} ${DAYS[info.d - 1].t}`));
  if (st.t === 'pr') body.append(h('p', { class: 'from' }, '핵심 패턴 복습 — 어떤 패턴으로 말할지 떠올려 영어로'));
  if (st.t === 'pk' && pat) body.append(h('div', { class: 'patcue' }, h('span', { class: 'lbl' }, '이 패턴으로'), patCueEl(pat, 'sm')));
  body.append(h('p', { class: 'koq' }, info.ko || '(뜻 없음)'));
  const hintBox = h('div', { class: 'hintbox' });
  const drawHint = () => {
    hintBox.innerHTML = '';
    if (r.done) return;
    if (r.peek === 1 && pat && st.t === 'pr') hintBox.append(h('div', { class: 'patcue' }, h('span', { class: 'lbl' }, '패턴'), patCueEl(pat, 'sm')));
    else if (r.peek === 1 && pat) {
      // 패턴은 그대로, 뒷부분은 첫 글자만
      const mask = t => { let seen = false; return t.replace(/[A-Za-z]/g, c => { if (seen) return '·'; seen = true; return c; }); };
      hintBox.append(h('p', { class: 'hintline', lang: 'en' }, P.words.map(w => (w.pat ? w.t : mask(w.t))).join(' ')));
    } else if (r.peek === 1) {
      const ws = P.words.map((w, i) => (i < Math.max(1, Math.ceil(P.words.length / 3)) ? w.t : w.t.replace(/[A-Za-z]/g, '·')));
      hintBox.append(h('p', { class: 'hintline', lang: 'en' }, ws.join(' ')));
    }
    if (!r.peek || r.peek < 2) hintBox.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => { r.peek = (r.peek || 0) + 1; if (r.peek >= 2) { r.done = true; drawAns(); } drawHint(); persistSes(); } }, icEl('eye', 16), h('span', null, r.peek ? '정답 보기' : '힌트')));
  };
  const ans = h('div', { class: 'ans' });
  const drawAns = () => {
    ans.innerHTML = '';
    if (!r.done) return;
    ans.append(h('div', { class: 'scorebox' }, scoreEl(P, { size: 'md', marks: r.last ? r.last.words : null })));
    ans.append(h('div', { class: 'row listen' }, playBtn(() => P.text, { text: '듣기', cls: 'ghost' }), playBtn(() => P.text, { text: '천천히', slow: true, cls: 'ghost' })));
    if (r.last) ans.append(resultEl(r.last, P));
    const pass = r.first >= PASS && !r.peek;
    const gradeMsg = st.t === 'sh4' ? (r.peek >= 2 ? '정답을 보고 말했어요. 듣고 한 번 더 따라 해 보세요.' : pass ? '통과 — 보지 않고 말했어요.' : '조금 더 — 정답을 듣고 한 번 더 말해 보세요.')
      : st.t === 'pk'
      ? (r.peek >= 2 ? '정답을 보고 말했어요. 듣고 한 번 더 따라 해 보세요.' : pass ? '통과 — 패턴으로 잘 말했어요.' : '조금 더 — 정답을 듣고 한 번 더 말해 보세요.')
      : r.peek >= 2 ? '정답을 보고 말했으니 내일 다시 나와요.' : pass ? (st.t === 'r' || st.t === 'pr' ? '복습 통과 — 다음엔 더 나중에 나와요.' : '통과 — 복습 일정에 넣었어요.') : '조금 더 연습해요 — 내일 다시 나와요.';
    if (r.first != null) ans.append(h('p', { class: 'grade ' + (pass ? 'good' : 'near') }, gradeMsg));
    else if (!canListen()) ans.append(h('div', { class: 'row selfgrade' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { r.first = 100; r.self = true; drawAns(); persistSes(); } }, icEl('check', 16), h('span', null, '맞게 말했어요')),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { r.first = 0; r.self = true; drawAns(); persistSes(); } }, icEl('x', 16), h('span', null, '못 했어요'))));
  };
  if (canListen()) {
    body.append(micButton({ hint: '영어로 말해 보세요', maxMs: maxMsFor(P), onResult: alts => {
      const j = judge(P, alts);
      if (r.first == null) r.first = j.score;
      r.best = Math.max(r.best || 0, j.score);
      r.last = j;
      r.done = true;
      noteSaid(j);
      drawHint(); drawAns();
      persistSes();
    } }));
  } else {
    body.append(h('p', { class: 'muted' }, '소리 내어 영어로 말해 본 뒤 정답을 확인하세요.'));
    if (!r.done) body.append(h('div', { class: 'center' }, h('button', { class: 'btn', type: 'button', onclick: () => { r.done = true; drawHint(); drawAns(); } }, icEl('eye', 18), h('span', null, '정답 보기'))));
  }
  body.append(hintBox, ans);
  drawHint(); drawAns();
  foot.append(nextBtn(nextLabel()));
}

// ── 마침 ──
function renderDone() {
  if (SS.ses && SS.ses.kind === 'pattern') { renderPatDone(SS.ses); return; }
  if (SS.ses && SS.ses.kind === 'quick') { renderQuickDone(SS.ses); return; }
  if (SS.ses && SS.ses.kind === 'shadow') { renderShadowDone(SS.ses); return; }
  if (SS.ses && SS.ses.kind === 'role') { renderRoleDone(SS.ses); return; }
  if (SS.ses && SS.ses.kind === 'fix') { renderFixDone(SS.ses); return; }
  const s = SS.ses, t = today();
  addTime();
  const resOf = type => s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === type);
  const learn = resOf('s'), recall = resOf('k'), review = resOf('r');
  const tried = learn.filter(([, r]) => r.best != null);
  const avg = tried.length ? Math.round(tried.reduce((a, [, r]) => a + r.best, 0) / tried.length) : null;
  const recPass = recall.filter(([, r]) => r.first >= PASS && !r.peek).length;
  const revPass = review.filter(([, r]) => r.first >= PASS && !r.peek).length;
  if (!s.closed) {
    s.closed = true;
    if (s.kind === 'day') {
      const e = (store.days[s.d] = obj(store.days[s.d]));
      e.n = (e.n || 0) + 1; e.cy = Math.max(e.cy || 0, store.cycle); e.at = t; e.sc = avg; e.rc = recPass;
      // 우리말 보고 말하기를 건너뛴 문장도 복습에 넣는다
      for (const [x, r] of recall) if (!store.cards[x.id]) store.cards[x.id] = newCard(r.first != null ? r.first : 0, t);
      if (!nextDayNum(store)) store.cycle++;
    }
    if (s.kind === 'focus') { const f = (store.focus[s.fid] = obj(store.focus[s.fid])); f.n = (f.n || 0) + 1; f.l = t; }
    const lg = logToday();
    if (s.kind !== 'mine') { lg.done = true; bumpStreak(store.streak, t); }
    markBlock(blockOf(s));
    store.ses = null;
    save();
  }
  const missed = Object.entries(s.missed || {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w]) => w);
  const low = learn.filter(([x, r]) => x.id && r.best != null && r.best < PASS).map(([x]) => x.id);
  const skipped = learn.filter(([x, r]) => x.id && r.best == null).map(([x]) => x.id);
  const redo = [...low, ...skipped];
  const redoLabel = low.length && skipped.length ? `덜 익힌 ${redo.length}문장 다시` : low.length ? `75점 안 된 ${low.length}문장 다시` : `건너뛴 ${skipped.length}문장 연습`;
  const nd = nextDayNum(store);
  const title = s.kind === 'day' ? `Day ${s.d} 마침` : s.kind === 'review' ? '복습 마침' : s.kind === 'focus' ? '발음 연습 마침' : s.kind === 'follow' ? '문장 따라하기 마침' : '연습 마침';
  const stats = h('dl', { class: 'stats' });
  const stat = (k, v) => stats.append(h('div', null, h('dt', null, k), h('dd', null, v)));
  if (avg != null) stat('따라 말하기 평균', `${avg}점`);
  if (recall.length) stat('우리말 보고 말하기', `${recPass} / ${recall.length} 통과`);
  if (review.length) stat('복습', `${revPass} / ${review.length} 통과`);
  stat('연습 시간', fmtMin(s.sec));
  stat('연속 학습', `${streakFromLog(store.log, t)}일`);
  const el = screen('done', topBar(title, { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, avg == null ? '수고했어요.' : avg >= 85 ? '아주 잘했어요. 내일도 이 리듬으로!' : avg >= 65 ? '좋아요. 빨간 낱말만 다시 들어 보세요.' : '처음엔 다 그래요. 천천히 듣고 다시 해 봐요.'),
      stats,
      missed.length ? h('div', { class: 'missed' }, h('h3', { class: 'sub' }, '오늘 잘 안 들린 낱말'), h('div', { class: 'chips' }, missed.map(w => wordChip(w)))) : null,
      s.kind === 'day' && nd ? h('p', { class: 'tomorrow' }, `내일은 Day ${nd} ${DAYS[nd - 1].t} — 발음 포인트 ${FOCUS[DAYS[nd - 1].f].name}`) : null),
    h('footer', { class: 'stepfoot col' },
      redo.length ? h('button', { id: 'redoBtn', class: 'btn', type: 'button', onclick: () => (s.kind === 'follow' ? startFollow(redo) : startRetry(redo)) }, icEl('retry', 18), h('span', null, redoLabel)) : null,
      h('button', { id: 'doneHome', class: 'btn primary wide', type: 'button', onclick: () => go('home') }, h('span', null, '처음 화면으로'))));
  el.dataset.kind = s.kind;
}
