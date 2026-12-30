// ───────────────────────── 시험: 모의시험과 유형 연습 ─────────────────────────
let MOCK = null, mockTick = 0;
function viewExam() {
  const main = h('div', { id: 'exam', class: 'view' }), lv = S().goal, m = loadMock(), last = store.tests.filter(t => t.lv === lv).slice(-1)[0];
  main.append(h('header', { class: 'top' }, h('h1', null, '시험')));
  const box = h('section', { class: 'mockbox' }, h('h2', null, '모의시험'), h('p', { class: 'muted' }, `${LEVELS[lv]} 실제 시험과 같은 ${EXAM[lv].total}문항에 ${EXAM[lv].min}분, 합격은 ${EXAM[lv].pass}개예요.`));
  if (m) box.append(h('div', { class: 'resume' }, h('p', null, h('b', null, `풀던 시험이 있어요`), h('small', null, `${LEVELS[m.lv]}, ${m.ans.filter(x => x !== null).length} / ${m.qs.length}문항`)), h('div', { class: 'row' }, btn('이어서 풀기', () => { MOCK = m; showMock(); }, 'primary', { id: 'mResume' }), btn('버리기', () => askFirst('풀던 시험을 버릴까요?', '지금까지 적은 답이 지워져요.', '버리기', () => { saveMock(null); refreshView(); }, true)))));
  box.append(h('div', { class: 'row' }, btn('모의시험 시작', openMockSet, m ? '' : 'primary', { id: 'mNew' }), last ? btn('지난 결과', () => showResult(last, true), '', { id: 'mLast' }) : null)); main.append(box);
  main.append(h('section', null, h('h2', null, '유형 연습'), h('div', { class: 'trows' }, typesOf(lv).map(t => { const a = typeAcc(store, t.id); return h('button', { type: 'button', class: 'trow', dataset: { t: t.id }, onclick: () => startDrill(t.id) }, h('span', { class: 'tname' }, h('b', null, t.name), h('small', null, t.tip)), h('span', { class: 'tnum' }, `${EXAM[lv].n[t.id]}문항`), h('span', { class: 'tacc' + (a.p !== null && a.p < 0.7 && a.n >= 5 ? ' weak' : '') }, a.n >= 5 ? `${Math.round(a.p * 100)}%` : '–')); }),
    writesLeft() ? h('button', { type: 'button', class: 'trow', dataset: { t: 'hand' }, onclick: startHand }, h('span', { class: 'tname' }, h('b', null, '손으로 쓰기'), h('small', null, `쓰기 범위 ${comma(EXAM[lv].write)}자를 외워 써요`)), h('span', { class: 'tnum' }, '10자'), h('span', { class: 'tacc' }, icEl('pen', 18))) : null)),
    h('p', { class: 'fine' }, '오른쪽 비율은 최근 40문제에서 맞은 비율이에요. 틀린 것은 오늘의 공부에 다시 나와요.'));
  setMain(main, 'exam');
}
const writesLeft = () => EXAM[S().goal].write > 0;
function startDrill(t) {
  const lv = S().goal, used = new Set(), now = nowMin(), k = TYPE_KIND[t], old = shuffled(Object.keys(store.cards).filter(x => x[0] === k && k !== 'r' && inScope(x, lv) && store.cards[x][5] > 0 && store.cards[x][3] <= addDays(dayStart(now), 3)), Math.random).slice(0, 3), qs = [];
  for (const x of old) { const q = quizOfKey(x, lv); if (q) { used.add(x); qs.push(q); } }
  while (qs.length < 10) { const q = makeQuiz(t, lv, Math.random, used); if (!q) break; qs.push(q); }
  if (!qs.length) { toast('이 급수에는 낼 문제가 없어요.'); return; }
  runQueue(shuffled(qs, Math.random).map(q => ({ t: 'quiz', q, key: q.key })), { title: TYPE[t].name, onEnd: () => go('exam', false) });
}
function startHand() {
  const lv = S().goal, now = nowMin(), L = WRITESET(lv), seen = L.filter(o => store.cards['w' + o.c]).sort((a, b) => recallNow(store, 'w' + a.c, now) - recallNow(store, 'w' + b.c, now)).slice(0, 7), fresh = shuffled(L.filter(o => !store.cards['w' + o.c]).slice(-120), Math.random).slice(0, 10 - seen.length);
  runQueue(shuffled([...seen, ...fresh], Math.random).map(o => ({ t: 'write', key: 'w' + o.c, c: o.c })), { title: '손으로 쓰기', onEnd: () => go('exam', false) });
}
// ── 모의시험 고르기 ──
function openMockSet() {
  let lv = S().goal, size = 1, how = store.tips.how || 'pick'; const info = h('p', { class: 'fine', id: 'mInfo' });
  const show = () => { const n = sum(Object.values(mockCounts(lv, size))), e = EXAM[lv]; info.textContent = `${n}문항, ${size === 1 ? e.min : Math.round(e.min * n / e.total)}분. ${how === 'pick' ? '보기에서 고르니 빨리 풀 수 있어요.' : '독음과 훈음은 한글로 적고 한자는 손가락으로 써요. 실제 시험에 가까워요.'}`; };
  const sel = h('select', { id: 'mLv', onchange: e => { lv = +e.target.value; show(); } }, EXAM.map(e => h('option', { value: e.lv, selected: e.lv === lv || null }, e.name))); show();
  openDialog(dlgBox('모의시험', h('label', { class: 'field' }, h('span', null, '급수'), sel), h('div', { class: 'field' }, h('span', null, '길이'), seg('mSize', [[1, '실제처럼'], [0.25, '짧게']], size, v => { size = v; show(); }, '길이')), h('div', { class: 'field' }, h('span', null, '답하기'), seg('mHow', [['pick', '고르기'], ['write', '적기']], how, v => { how = v; show(); }, '답하기')), info,
    h('div', { class: 'dlgbtns' }, btn('그만두기', closeDialog), btn('시작', () => { store.tips.how = how; save(); const begin = () => { MOCK = makeMock(lv, size, how, nowMin()); saveMock(MOCK); closeDialog(); showMock(); }; if (loadMock()) askFirst('풀던 시험이 있어요', '새로 시작하면 풀던 시험이 지워져요.', '새로 시작', begin, true); else begin(); }, 'primary', { id: 'mStart' }))));
}
// ── 시험지 ──
const clock = s => `${s < 0 ? '+' : ''}${Math.floor(Math.abs(s) / 60)}:${pad2(Math.abs(s) % 60)}`;
function showMock() {
  const m = MOCK, s = stage('study mock'); m.ink = m.ink || {};
  s.replaceChildren(h('header', { class: 'shead' }, iconBtn('sClose', '나가기', 'close', leaveMock), h('span', { class: 'mtime', id: 'mTime' }), h('button', { type: 'button', class: 'btn small', id: 'mSheet', onclick: openSheet }, '답안지')), h('div', { id: 'sBody', class: 'sbody' }), h('footer', { id: 'sFoot', class: 'sfoot' }));
  armBack('stage', leaveMock); clearInterval(mockTick); let said = m.used > m.sec;
  const paint = () => { const l = m.sec - m.used, el = $('#mTime'); if (!el) return; el.textContent = clock(l); el.classList.toggle('late', l < 60); if (l < 0 && !said) { said = true; toast('시험 시간이 끝났어요. 남은 문제를 마저 풀거나 채점하세요.', 5000); } };
  mockTick = setInterval(() => { if (!MOCK) { clearInterval(mockTick); return; } if (document.visibilityState !== 'visible') return; m.used++; if (m.used % 10 === 0) saveMock(m); paint(); }, 1000); paint(); mockQ();
}
function leaveMock() { if (MOCK) saveMock(MOCK); MOCK = null; clearInterval(mockTick); leaveStage(); go('exam', false); toast('여기까지 저장했어요. 이어서 풀 수 있어요.', 3500); }
function mockQ() {
  const m = MOCK, i = m.pos, body = $('#sBody'), foot = $('#sFoot'), q = fullQuiz(m.qs[i], m.lv), byHand = m.how === 'write' && WRITE_TYPES.includes(q.type) && !q.from; body.replaceChildren(); foot.replaceChildren(); body.className = 'sbody'; body.scrollTop = 0;
  const move = d => { m.pos = clamp(m.pos + d, 0, m.qs.length - 1); saveMock(m); mockQ(); }, ask = q.type === 'eum' && byHand ? '읽는 소리를 적으세요' : q.type === 'hun' && byHand ? '훈과 음을 적으세요' : byHand ? { wri: '한자로 쓰세요', yak: '약자로 쓰세요', opp: '빈칸에 뜻이 맞서는 글자를 쓰세요', syn: '빈칸에 뜻이 비슷한 글자를 쓰세요', idi: '빈칸에 들어갈 글자를 쓰세요' }[q.type] : askText(q);
  body.append(h('p', { class: 'ask' }, h('span', { class: 'tag' }, `${i + 1}번 ${TYPE[q.type].name}`), ask), quizFace(q));
  const lastQ = i === m.qs.length - 1, goNext = () => (lastQ ? openSheet() : move(1));
  if (!byHand) {
    const box = quizOpts(q, (o, k) => { const same = m.ans[i] === o; m.ans[i] = same ? null : o; $$('.opt', box).forEach((b, j) => b.classList.toggle('pick', !same && j === k)); saveMock(m); if (!same && !lastQ) setTimeout(() => { if (MOCK === m && m.pos === i) move(1); }, 260); });
    $$('.opt', box).forEach((b, j) => b.classList.toggle('pick', m.ans[i] === q.opts[j])); body.append(box);
  } else if (q.type === 'eum' || q.type === 'hun') {
    const inp = h('input', { type: 'text', class: 'kin', id: 'mIn', value: m.ans[i] || '', placeholder: q.type === 'eum' ? '예: 학교' : '예: 배울 학', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': '답', oninput: e => { m.ans[i] = e.target.value.trim() || null; }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); goNext(); } } });
    body.append(inp); setTimeout(() => { if (inp.isConnected) inp.focus({ preventScroll: true }); }, 30);
  } else body.append(handAnswer(m, i, q, goNext));
  foot.append(h('div', { class: 'fbar' }, btn('앞 문제', () => move(-1), '', { id: 'mPrev', disabled: i === 0 || null }), btn(lastQ ? '답안지 보기' : '다음 문제', goNext, 'primary', { id: 'mNext' })));
}
// 손으로 적는 답: 낱말이면 한 자씩 이어서 쓴다. 쓴 획을 남겨 두고 채점 때 보여 준다
function handAnswer(m, i, q, goNext) {
  const want = [...q.target], box = h('div', { class: 'hans' }); let at = 0, got = (m.ink[i] || []).slice();
  const store1 = () => { m.ink[i] = got.slice(); const full = want.every((_, k) => got[k] && got[k].length); m.ans[i] = got.some(x => x && x.length) ? (full && want.every((c, k) => (q.type === 'yak' ? yakOk(got[k], c) : checkInk(got[k], c).ok)) ? 'ok' : 'no') : null; saveMock(m); };
  const paint = () => {
    const pad = handPad({ onChange: p => { const s = p.ink().map(t => simplifyInk(t)); got[at] = s; clearTimeout(box.t); box.t = setTimeout(store1, 350); mini(); } }); if (got[at]) { pad.strokes = got[at].map(s => s.map(p => [p[0], p[1], 0])); }
    const row = h('div', { class: 'hrow' }), mini = () => row.replaceChildren(...want.map((_, k) => h('button', { type: 'button', class: 'hcell' + (k === at ? ' on' : ''), 'aria-label': `${k + 1}째 글자`, onclick: () => { store1(); at = k; paint(); } }, got[k] && got[k].length ? inkSvg(got[k]) : null))); mini();
    box.replaceChildren(want.length > 1 ? row : '', pad.el, h('div', { class: 'ptools' }, btn('한 획 지우기', () => pad.undo(), 'small'), btn('모두 지우기', () => pad.clear(), 'small'), want.length > 1 && at < want.length - 1 ? btn('다음 글자', () => { store1(); at++; paint(); }, 'small', { id: 'hNext' }) : null)); requestAnimationFrame(() => pad.redraw());
  }; paint(); return box;
}
const yakOk = (ink, c) => { const r = refBox(c); return !!r && ink.length > 0 && inkCost(fitBox(ink), r) < HAND_NEAR; };
// 손글씨 점을 100칸으로 줄여 저장을 가볍게
function simplifyInk(s) { const out = []; let a = null; for (const p of s) { if (!a || Math.hypot(p[0] - a[0], p[1] - a[1]) > 0.025) { a = p; out.push([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]); } } const e = s[s.length - 1], z = out[out.length - 1]; if (Math.hypot(e[0] - z[0], e[1] - z[1]) > 0.008 || out.length === 1) out.push([Math.round(e[0] * 100) / 100, Math.round((e[1] + (out.length === 1 ? 0.01 : 0)) * 100) / 100]); return out; }
const inkSvg = ink => sv('svg', { viewBox: '0 0 1 1', class: 'ink', 'aria-hidden': 'true' }, ink.map(s => sv('polyline', { points: s.map(p => p.join(',')).join(' '), 'stroke-width': 0.045 })));
// 답안지: 빈 문제를 한눈에
function openSheet() {
  const m = MOCK, no = m.ans.filter(x => x === null).length;
  openDialog(dlgBox('답안지', h('p', { class: 'muted' }, no ? `아직 답하지 않은 문제가 ${no}개 있어요.` : '모두 답했어요.'), h('div', { class: 'omr' }, m.ans.map((a, i) => h('button', { type: 'button', class: 'om' + (a !== null ? ' on' : '') + (i === m.pos ? ' now' : ''), onclick: () => { m.pos = i; closeDialog(); mockQ(); } }, String(i + 1)))), h('div', { class: 'dlgbtns' }, btn('계속 풀기', closeDialog), btn('채점하기', () => { closeDialog(); finishMock(); }, 'primary', { id: 'mDone' }))));
}
function finishMock() {
  const m = MOCK, g = gradeMock(m), now = nowMin(); clearInterval(mockTick);
  m.qs.forEach((s, i) => { const ok = !g.wrong.includes(i), t = KIND_TYPE[s.k[0]]; noteType(store, t, ok); if (m.ans[i] !== null || !ok) { if (!ok) gradeCard(store, s.k, 1, now); else if (store.cards[s.k]) gradeCard(store, s.k, 3, now); else { touchDay(store, now, 1); touchDay(store, now, 2); } } });
  const rec = { at: now, lv: m.lv, size: m.size, how: m.how, ok: g.ok, total: g.total, pass: g.pass, sec: m.used, by: g.by, wrong: g.wrong.map(i => ({ q: m.qs[i], a: m.ans[i], ink: (m.ink || {})[i] || null })) };
  store.tests.push(rec); if (store.tests.length > 60) store.tests.shift(); store.tests.slice(0, -5).forEach(t => { delete t.wrong; }); touchDay(store, now, 3, m.used); saveNow(); saveMock(null); MOCK = null; showResult(rec);
}
// ── 결과 ──
function showResult(r, old) {
  const s = stage('study result'), pass = r.ok >= r.pass, close = () => { leaveStage(); go('exam', false); }, body = h('div', { id: 'sBody', class: 'sbody' }); armBack('stage', close);
  const head = () => h('div', { class: 'rhead' }, h('span', { class: 'seal' + (r.ok >= r.pass ? '' : ' no'), lang: 'ko-Hani', 'aria-hidden': 'true' }, r.ok >= r.pass ? '合格' : '再試'), h('div', null, h('p', { class: 'rscore' }, h('b', null, String(r.ok)), ` / ${r.total}`), h('p', null, r.ok >= r.pass ? `합격선 ${r.pass}개를 넘었어요` : `합격까지 ${r.pass - r.ok}개 모자라요`), h('small', { class: 'muted' }, `${LEVELS[r.lv]}, ${r.size >= 1 ? '실제 문항 수' : '짧은 시험'}, ${Math.max(1, Math.round(r.sec / 60))}분`)));
  const hd = h('div', null, head());
  body.append(hd, h('div', { class: 'tbars' }, MOCK_ORDER.filter(t => r.by[t]).map(t => h('div', { class: 'tbar' }, h('span', null, TYPE[t].name), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(r.by[t][0] / r.by[t][1] * 100)}%` })), h('span', { class: 'tn' }, `${r.by[t][0]} / ${r.by[t][1]}`)))));
  const W = (r.wrong || []).map(x => Object.assign({ f: fullQuiz(x.q, r.lv) }, x)).filter(x => x.f);
  if (W.length) body.append(h('h2', null, `틀린 문제 ${W.length}개`), h('div', { class: 'wlist' }, W.map(x => { const q = x.f, row = h('div', { class: 'wq' }, h('p', { class: 'wqh' }, h('span', { class: 'tag' }, TYPE[q.type].name), q.type === 'mean' || q.type === 'hom' ? (q.type === 'hom' ? q.sub : q.face) : q.type === 'wri' ? q.face : q.type === 'gil' ? '첫소리를 길게 읽는 낱말' : q.type === 'ord' ? h('span', null, hz(q.face), ' 붉은 획의 차례') : q.hole != null ? hz([...q.face].map((c, i) => (i === q.hole ? '□' : c)).join('')) : hz(q.face)),
    h('p', { class: 'wqa' }, markSmall(1), h('span', null, x.ink && x.ink.length ? h('span', { class: 'inks' }, x.ink.map(k => (k ? inkSvg(k) : null))) : x.a === null ? '답하지 않음' : isHz(x.a) ? hz(x.a) : x.a), markSmall(3), h('b', null, isHz(q.a) ? hz(q.a) : q.a)), quizWhy(q, null));
    if (x.ink && x.a === 'no') row.append(btn('맞게 썼어요', e => { r.ok++; r.by[q.type][0]++; r.wrong = r.wrong.filter(y => y.q !== x.q); saveNow(); row.remove(); hd.replaceChildren(head()); toast('맞은 것으로 고쳤어요'); }, 'small')); return row; })));
  else if (old && r.ok < r.total) body.append(h('p', { class: 'muted' }, '틀린 문제는 최근 다섯 번 것만 남겨 둬요.'));
  s.replaceChildren(h('header', { class: 'shead' }, iconBtn('sClose', '닫기', 'close', close), h('b', { class: 'stitle' }, '모의시험 결과'), h('span')), body, h('footer', { id: 'sFoot', class: 'sfoot' }, W.length ? h('div', { class: 'fbar' }, btn('닫기', close, '', { id: 'sEnd' }), btn('틀린 것 다시 풀기', () => runQueue(W.map(x => { const q = quizOfKey(x.q.k, r.lv); return q ? { t: 'quiz', q, key: q.key } : null; }).filter(Boolean), { title: '틀린 문제', onEnd: () => go('exam', false) }), 'primary', { id: 'rAgain' })) : btn('닫기', close, 'primary big', { id: 'sEnd' })));
}
