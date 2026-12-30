// ───────────────────────── 처음: 목표 급수 → 시험일 → 하루 분량, 그리고 실력 재기 ─────────────────────────
const SET = { step: 'goal', lv: -1, day: '', known: true, place: null };
function viewSetup() {
  const main = h('div', { id: 'setup', class: 'view' });
  if (SET.step === 'goal') {
    const nextB = btn('다음', () => { SET.step = 'day'; viewSetup(); }, 'primary big', { id: 'suNext', disabled: SET.lv < 0 || null }), info = h('p', { class: 'fine', id: 'suInfo' }, SET.lv < 0 ? '' : levelLine(SET.lv));
    main.append(h('div', { class: 'hero' }, h('div', { class: 'hglyph', 'aria-hidden': 'true' }, ['漢', '字'].map(c => cell(c))), h('h1', null, '한자 눈 트기'), h('p', null, '한자능력검정시험 8급부터 1급까지, 아는 글자는 건너뛰고 모르는 글자만 잊을 만할 때 다시 물어요.')), a2hsCardOn() ? installCard() : '',
      h('button', { type: 'button', class: 'linkrow strong', id: 'suPlace', onclick: () => startPlace() }, h('span', null, h('b', null, '3분 실력 재기'), h('small', null, '몇 급부터 시작할지 모를 때')), icEl('next', 20)),
      h('h2', null, '또는 급수를 바로 고르세요'), goalPicker(SET.lv, v => { SET.lv = v; info.textContent = levelLine(v); nextB.disabled = false; }), info, nextB, h('p', { class: 'fine mid' }, '한국어문회의 급수별 배정한자를 따르지만 한국어문회가 만든 앱은 아니에요.'));
  } else {
    const st = freshStore({ set: { goal: SET.lv, exam: SET.day, per: S().per }, place: SET.place }), out = h('p', { class: 'pace', id: 'suPace' }), now = nowMin(), box = h('div', { id: 'suPer' });
    const calc = () => { st.set.exam = SET.day; const p = paceOf(st, now); box.replaceChildren(...(SET.day ? [] : [h('div', { class: 'field' }, h('span', null, '하루 새 글자'), stepper('suStep', st.set.per, { min: 3, max: 40, label: '하루 새 글자' }, v => { st.set.per = v; S().per = v; calc2(); }))])); calc2(); };
    const calc2 = () => { const p = paceOf(st, now); out.textContent = SET.day ? (p.per > PACE_MAX ? `시험일까지 ${p.left}일이라 하루 ${p.per}자를 배워야 해요. 빠듯해요. 급수나 시험일을 다시 생각해 보세요.` : `시험일까지 ${p.left}일이에요. 하루 새 글자 ${p.per}자${p.perW ? `, 새 쓰기 ${p.perW}자` : ''}씩이면 열흘쯤 남기고 모두 배워요.`) : `${comma(p.learn)}자를 배우는 데 ${p.days > 60 ? `${Math.round(p.days / 30)}달` : `${p.days}일`}쯤 걸려요.`; };
    const inp = h('input', { type: 'date', id: 'suDay', value: SET.day, min: ymd(new Date()), onchange: e => { SET.day = ymdOk(e.target.value) ? e.target.value : ''; calc(); } });
    main.append(h('header', { class: 'top sub' }, iconBtn('suBack', '앞으로', 'back', () => { SET.step = 'goal'; viewSetup(); }), h('h1', null, `${LEVELS[SET.lv]} 준비`)), h('label', { class: 'field' }, h('span', null, '시험 보는 날(정했다면)'), inp), box, out);
    if (SET.place && SET.place.sure >= 0) main.append(check('suKnown', SET.known, `${LEVELS[Math.min(SET.place.sure, SET.lv)]}까지 ${comma(EXAM[Math.min(SET.place.sure, SET.lv)].read)}자는 아는 글자로 넣기`, '거의 다 아는 급수예요. 두 달에 걸쳐 한 번씩 확인해요.', v => { SET.known = v; }));
    main.append(btn('시작하기', () => finishSetup(), 'primary big', { id: 'suGo' })); calc();
  }
  setMain(main, '');
}
function finishSetup() {
  const s = S(), now = nowMin(); s.goal = SET.lv; s.exam = SET.day; if (SET.place) store.place = SET.place;
  if (SET.place && SET.known && SET.place.sure >= 0) for (const o of CLIST) if (o.lv <= Math.min(SET.place.sure, SET.lv)) siftKnown(store, o.c, now);
  SET.step = 'goal'; BOARD.lv = -1; saveNow(); go('home', false);
}
// ── 실력 재기 ──
function startPlace() {
  const q = placeNew(), s = stage('study'), body = h('div', { id: 'sBody', class: 'sbody' }), foot = h('footer', { id: 'sFoot', class: 'sfoot' }), bar = h('i', { id: 'sBar' }), close = () => { leaveStage(); refreshView(); };
  s.replaceChildren(h('header', { class: 'shead' }, iconBtn('sClose', '그만하기', 'close', close), h('div', { class: 'sprog' }, bar), h('span')), body, foot); armBack('stage', close);
  const ask = () => {
    if (placeDone(q)) { showPlace(q); return; } bar.style.width = `${Math.round(q.n / PLACE_MAX * 100)}%`;
    const o = placeNext(q), z = QUIZ.hun(o, Math.max(o.lv, 4), Math.random); let hit = false; const ans = v => { if (hit) return; hit = true; placeAnswer(q, o, v === z.a); $$('.opt', body).forEach((b, i) => { b.disabled = true; if (z.opts[i] === v) b.classList.add('pick'); }); setTimeout(ask, 160); };
    body.className = 'sbody'; body.replaceChildren(h('p', { class: 'ask' }, '훈과 음은?'), cell(o.c, 'big'), quizOpts(z, ans)); foot.replaceChildren(btn('모르겠어요', () => ans(null), 'big', { id: 'sDunno' }));
  }; ask();
}
function showPlace(q) {
  const r = placeResult(q), body = $('#sBody'), foot = $('#sFoot'), use = lv => { SET.lv = lv; SET.place = { th: r.th, sd: r.sd, at: nowMin(), n: q.n, sure: r.sure }; store.place = SET.place; leaveStage(); if (S().goal < 0) { SET.step = 'day'; viewSetup(); } else {
    S().goal = lv; BOARD.lv = -1; saveNow(); go('home', false); const top = Math.min(r.sure, lv), L = CLIST.filter(o => o.lv <= top && !store.cards['r' + o.c]);
    if (L.length) askFirst('아는 급수는 건너뛸까요?', `${LEVELS[top]}까지 아직 안 본 ${comma(L.length)}자를 아는 글자로 넣어요. 두 달에 걸쳐 한 번씩 확인해요.`, '넣기', () => { const now = nowMin(); for (const o of L) siftKnown(store, o.c, now); saveNow(); refreshView(); }); else toast(`목표를 ${LEVELS[lv]}${roOf(LEVELS[lv])} 정했어요`);
  } };
  $('#sBar').style.width = '100%'; let lv = r.goal; const go1 = btn(`${LEVELS[lv]} 준비하기`, () => use(lv), 'primary big', { id: 'plGo' });
  body.className = 'sbody fin'; body.replaceChildren(h('h2', null, r.now < 0 ? '이제 시작이에요' : `지금 실력은 ${LEVELS[r.now]}쯤이에요`), h('p', null, `3,500자 가운데 ${comma(r.total)}자쯤 아는 것으로 어림해요.`),
    h('div', { class: 'tbars' }, LEVELS.map((n, i) => h('div', { class: 'tbar' }, h('span', null, n), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(knowAt(r.th, i) * 100)}%` })), h('span', { class: 'tn' }, `${Math.round(knowAt(r.th, i) * 100)}%`)))),
    h('h3', null, '목표 급수'), goalPicker(lv, v => { lv = v; go1.textContent = `${LEVELS[v]} 준비하기`; }), h('p', { class: 'fine' }, `스물 남짓한 문제로 어림한 것이라 한 급수쯤 다를 수 있어요. 알맞은 목표로 ${LEVELS[r.goal]}${josa(LEVELS[r.goal], '을', '를')} 골라 두었어요.`)); foot.replaceChildren(go1);
}
