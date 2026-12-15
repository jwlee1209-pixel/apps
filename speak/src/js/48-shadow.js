// ───────────────────────── 쉐도잉 5단계 화면 ─────────────────────────
const shN = () => clamp(store.settings.shn | 0 || 3, 2, 5);
function startShadow(o = {}) {
  const ids = (o.ids || planShadow(store.shd, shN())).filter(shOf);
  if (!ids.length) { toast('쉐도잉할 문장이 없어요.'); return; }
  newSession('shadow', [...ids.flatMap(id => shadowSteps(id).map(x => (x.t === 'sh3' ? { ...x, need: 5 } : x))), { t: 'done' }], { label: o.label || '' });
}
// 같은 문장의 ① 결과(안 들린 낱말 표시용)
const sh1Res = (s, id) => { const i = s.steps.findIndex(x => x.t === 'sh1' && x.h === id); return i < 0 ? null : s.res[i] || null; };
const maskWord = t => { let seen = false; return t.replace(/[A-Za-z]/g, c => { if (seen) return '·'; seen = true; return c; }); };
// ① 글 없이 듣기: 들린 만큼 따라 말하면 들린 낱말 비율을 잰다(처음 한 번이 듣기 이해력 기록)
function viewSh1(st, body, foot) {
  const sh = shOf(st.h), P = parseMarkup(sh.m), r = stepRes();
  body.append(h('h2', { class: 'ask' }, '① 글 없이 들어 보세요'), h('p', { class: 'muted' }, '자막 없이 듣고, 들린 만큼 그대로 따라 말해 보세요. 안 들린 곳은 넘어가도 돼요. 여러 번 들어도 괜찮아요.'));
  const out = h('div', { class: 'shout', role: 'status' });
  const draw = () => {
    out.innerHTML = '';
    if (r.cap == null) return;
    const marks = r.marks || [];
    if (marks.length) out.append(h('p', { class: 'shmask', lang: 'en' }, P.words.map((w, i) => h('span', { class: marks[i] === 'ok' || marks[i] === 'near' ? 'got' : 'miss' }, marks[i] === 'ok' || marks[i] === 'near' ? w.t : maskWord(w.t))).flatMap((e, i) => (i ? [' ', e] : [e]))));
    const again = !r.self && r.tries > 1 ? ` · 이번 ${r.lastGot}/${r.capTotal}` : '';
    out.append(h('p', { class: 'grade ' + (r.cap >= 80 ? 'good' : 'near') }, r.self ? `스스로 매긴 들린 정도: ${r.cap}%` : `${r.tries > 1 ? '처음 ' : ''}들린 낱말 ${r.capGot}/${r.capTotal} (${r.cap}%)${again}`),
      h('p', { class: 'muted small' }, r.cap >= 100 ? '다 들렸어요! 다음 단계에서 리듬을 확인해요.' : '가린 곳을 다시 들어 봐도 좋아요. 다음 단계에서 글로 확인해요.'));
  };
  body.append(h('div', { class: 'row listen' }, playBtn(() => P.text, { text: '듣기', cls: 'ghost' })));
  // 처음 한 번이 기록(듣기 이해력)이고 ②에서 보여 줄 ‘안 들렸던 곳’이다. 다시 들으면 가린 낱말만 새로 보여 준다
  const record = (cap, got, total, marks, self) => {
    r.tries = (r.tries || 0) + 1;
    if (r.cap == null) {
      r.cap = cap; r.capGot = got; r.capTotal = total; r.self = !!self; r.marks1 = marks || null;
      const c = store.shd[sh.id] || { n: 0 };
      store.shd[sh.id] = { n: (c.n || 0) + 1, cap, d: today() };
      save();
    }
    r.marks = marks || r.marks; r.lastGot = got;
    persistSes(); draw();
  };
  if (canListen()) body.append(micButton({ hint: '들린 대로 따라 말하기', maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts), c = caughtOf(j); noteSaid(j); record(c.pct, c.got, c.total, j.words, false); } }));
  else body.append(h('p', { class: 'muted' }, '얼마나 들렸나요?'), h('div', { class: 'row wrap center' }, [['거의 다', 90], ['반쯤', 50], ['거의 못 들음', 15]].map(([t, v]) => h('button', { class: 'btn ghost small', type: 'button', onclick: () => record(v, 0, 0, null, true) }, h('span', null, t)))));
  body.append(out);
  draw();
  foot.append(nextBtn(nextLabel()));
  if (store.settings.auto && !r.heardOnce) { r.heardOnce = true; autoSpeak(P.text); }
}
// ② 글 확인: 안 들린 낱말 표시 + 이어 말하는 곳
function viewSh2(st, body, foot) {
  const sh = shOf(st.h), P = parseMarkup(sh.m), r1 = sh1Res(SS.ses, sh.id), m1 = r1 && (r1.marks1 || r1.marks);
  body.append(h('h2', { class: 'ask' }, '② 글로 확인해요'), h('p', { class: 'muted' }, '안 들렸던 곳(빨간 밑줄)과 이어 말하는 곳(‿)을 보며 다시 들어 보세요. 아는 낱말도 이어지면 다르게 들려요.'));
  body.append(h('div', { class: 'scorebox' }, scoreEl(P, { size: 'lg', marks: m1 ? m1.map(m => (m === 'ok' || m === 'near' ? 'ok' : 'miss')) : null })), h('p', { class: 'ko' }, sh.ko));
  body.append(h('div', { class: 'row listen' }, playBtn(() => P.text, { text: '듣기', cls: 'ghost' }), playBtn(() => P.text, { text: '천천히', slow: true, cls: 'ghost' })));
  // 이어 말하는 곳: ‿로 묶인 낱말들
  const runs = [];
  let cur = [];
  P.words.forEach(w => { cur.push(w.t.replace(/[.,!?]/g, '')); if (!w.link) { if (cur.length > 1) runs.push(cur.join('‿')); cur = []; } });
  if (runs.length) body.append(h('div', { class: 'note' }, icEl('wave', 16), h('span', null, '이어 말하는 곳: ', h('b', { lang: 'en' }, runs.join(' · ')), ' — 한 낱말처럼 붙여 말해요.')));
  if (r1 && r1.cap != null) body.append(h('p', { class: 'muted small' }, r1.self ? `처음 들었을 때 스스로 매긴 정도 ${r1.cap}%` : `처음 들었을 때 들린 낱말 ${r1.cap}%`));
  foot.append(nextBtn(nextLabel()));
}
// ⑤ 바꿔 말하기: 문장 일부를 바꿔 내 이야기로
function viewSh5(st, body, foot) {
  const sh = shOf(st.h), P = parseMarkup(sh.m), r = stepRes(), q = /\?\s*$/.test(P.text);
  r.made = r.made || [];
  body.append(h('h2', { class: 'ask' }, '⑤ 바꿔 말하기 — 내 이야기로'), h('p', { class: 'muted' }, '문장의 틀은 살리고 한두 곳을 바꿔, 실제로 쓸 내 문장을 만들어 말해 보세요.'));
  body.append(h('div', { class: 'scorebox' }, scoreEl(P, { size: 'md' })), h('p', { class: 'ko' }, sh.ko));
  const list = h('div', { class: 'made' });
  const drawAll = () => { list.innerHTML = ''; r.made.slice().reverse().forEach(m => list.append(varCard(sh, m, drawAll))); };
  const add = (alts, typed) => {
    const best = (alts || []).map(a => ({ a, c: varCheck(P.text, a) })).sort((x, y) => (y.c.ok - x.c.ok) || (y.c.keep - x.c.keep))[0];
    if (!best) return;
    r.made.push({ en: tidySent(best.a, q), typed: !!typed, ok: best.c.ok, same: best.c.same, keep: best.c.keep });
    persistSes(); drawAll();
  };
  if (canListen()) body.append(micButton({ hint: '바꾼 문장을 말해 보세요', maxMs: 12000, onResult: alts => add(alts, false) }));
  const inp = h('input', { id: 'shType', type: 'text', lang: 'en', autocapitalize: 'sentences', placeholder: P.text });
  const put = () => { const t = inp.value.replace(/\s+/g, ' ').trim(); if (!/[a-z]/i.test(t)) { toast('영어 문장을 써 주세요.'); return; } inp.value = ''; add([t.slice(0, 300)], true); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) put(); });
  body.append(h('details', { class: 'typein', open: !canListen() ? true : null }, h('summary', null, '말 대신 써서 넣기'), h('div', { class: 'row' }, inp, h('button', { id: 'shTypeAdd', class: 'btn', type: 'button', onclick: put }, h('span', null, '넣기')))));
  body.append(list);
  drawAll();
  body.append(h('h3', { class: 'sub' }, '이렇게 바꿀 수도 있어요'), h('ul', { class: 'qex' }, sh.v.map(([en, ko]) => {
    const VP = plainSent(en), out = h('span', { class: 'sayres' });
    return h('li', null, playBtn(() => en, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, h('p', { class: 'qa', lang: 'en' }, en), h('p', { class: 'ko small' }, ko), out),
      canListen() ? micButton({ small: true, label: '따라 말하기', maxMs: maxMsFor(VP), onResult: alts => { const j = judge(VP, alts); noteSaid(j); out.innerHTML = ''; out.append(...scoreSpan(j)); } }) : null);
  })));
  foot.append(nextBtn(nextLabel()));
}
function varCard(sh, m, redraw) {
  const box = h('div', { class: 'madecard' });
  box.append(h('p', { class: 'qa', lang: 'en' }, m.en));
  box.append(h('ul', { class: 'mchecks' }, h('li', { class: m.ok ? 'good' : 'near' }, m.ok ? '틀을 살려 잘 바꿨어요.' : m.same ? '원래 문장과 같아요. 한두 곳을 바꿔 보세요.' : '원래 문장의 틀이 조금 더 남게 바꿔 보세요.')));
  const row = h('div', { class: 'row wrap' }, playBtn(() => m.en, { text: '듣기', cls: 'ghost small' }));
  if (m.ok && !m.saved) row.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => { if (!store.mine.some(x => x.en === m.en)) store.mine.unshift({ id: 'm' + Date.now().toString(36), en: m.en, ko: (m.fix && m.fix.ko) || '' }); m.saved = true; save(); persistSes(); redraw(); toast('‘내 문장 연습’에 넣었어요.'); } }, icEl('save', 16), h('span', null, '내 문장에 넣기')));
  if (m.ok && IN_CLAUDE && CL.sample && !CL.sampleOff && !m.fix) {
    const fb = h('button', { class: 'btn ghost small fixbtn', type: 'button' }, icEl('pen', 16), h('span', null, 'Claude에게 다듬기'));
    fb.addEventListener('click', async () => {
      fb.disabled = true; fb.lastChild.textContent = 'Claude가 살펴보는 중…';
      const res = await claudeVar(parseMarkup(sh.m).text, m.en, m.typed);
      if (!fb.isConnected) return;
      if (res.fix) { m.fix = res.fix; persistSes(); redraw(); return; }
      fb.disabled = false; fb.lastChild.textContent = 'Claude에게 다듬기';
      if (res.msg) toast(res.msg, 6000);
      if (res.off) fb.remove();
    });
    row.append(fb);
  }
  box.append(row);
  if (m.fix) box.append(quickFixEl({ ok: m.fix.ok, better: m.fix.fixed, why: m.fix.why, ko: m.fix.ko }));
  if (m.saved) box.append(h('p', { class: 'savedline good' }, icEl('check', 14), h('span', null, '내 문장에 넣었어요')));
  return box;
}
async function claudeVar(model, sentence, typed) {
  const prompt = [
    'You are an English speaking coach for a Korean adult doing a shadowing exercise: after repeating a model sentence, they change part of it to make their own sentence.',
    `Model sentence: "${model}"`,
    `The learner's new sentence (${typed ? 'typed by the learner' : 'from speech recognition, so ignore capitalization and punctuation, and do not count likely mis-hearings as errors'}): "${String(sentence).slice(0, 300)}"`,
    'If it is natural, grammatical English, set ok to true and keep it (fix only capitalization and punctuation). Otherwise set ok to false and give the smallest natural correction that keeps their meaning.',
    'Reply with only this JSON object:',
    '{"ok": true, "fixed": "the corrected sentence, or the same sentence", "why": "한국어 한두 문장: 무엇을 왜 고쳤는지, 고칠 것이 없으면 잘된 점 한마디", "ko": "고친 문장의 자연스러운 한국어 뜻"}',
  ].join('\n');
  const r = await claudeJSON(prompt);
  if (!r.v) return r;
  const v = r.v, fixed = v && typeof v.fixed === 'string' ? v.fixed.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (!fixed || !/[a-z]/i.test(fixed)) return { msg: 'Claude가 답을 주지 못했어요. 한 번 더 눌러 보세요.' };
  const same = fixed.toLowerCase().replace(/[^a-z0-9' ]/g, '') === String(sentence).toLowerCase().replace(/[^a-z0-9' ]/g, '');
  return { fix: { ok: !!v.ok || same, fixed, why: typeof v.why === 'string' ? v.why.trim().slice(0, 300) : '', ko: typeof v.ko === 'string' ? v.ko.trim().slice(0, 200) : '' } };
}
function renderShadowDone(s) {
  const t = today();
  addTime();
  const ids = [...new Set(s.steps.filter(x => x.h).map(x => x.h))];
  const caps = ids.map(id => { const r = sh1Res(s, id); return r && r.cap != null ? r.cap : null; }).filter(v => v != null);
  const rows = type => s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === type);
  const five = rows('sh3').filter(([, r]) => (r.good || 0) >= 5).length;
  const blind = rows('sh4').filter(([, r]) => r.first >= PASS && !r.peek).length;
  const made = rows('sh5').reduce((a, [, r]) => a + (r.made || []).filter(m => m.ok).length, 0);
  if (!s.closed) { s.closed = true; logToday().done = true; bumpStreak(store.streak, t); markBlock(blockOf(s)); store.ses = null; save(); }
  const avg = caps.length ? Math.round(caps.reduce((a, b) => a + b, 0) / caps.length) : null;
  const el = screen('done', topBar('쉐도잉 마침', { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, avg == null ? '수고했어요. 내일은 글 없이 먼저 들어 봐요.' : avg >= 80 ? '처음 듣고도 거의 다 들렸어요!' : '안 들렸던 이어 말하기를 입으로 따라 하면 귀도 열려요.'),
      h('dl', { class: 'stats' },
        h('div', null, h('dt', null, '문장'), h('dd', null, `${ids.length}개`)),
        h('div', null, h('dt', null, '처음 들었을 때 들린 낱말'), h('dd', null, avg == null ? '–' : `${avg}%`)),
        h('div', null, h('dt', null, '따라 5번 잘 말함'), h('dd', null, `${five} / ${ids.length}`)),
        h('div', null, h('dt', null, '보지 않고 말하기 통과'), h('dd', null, `${blind} / ${ids.length}`)),
        h('div', null, h('dt', null, '바꿔 만든 문장'), h('dd', null, `${made}개`)),
        h('div', null, h('dt', null, '연습 시간'), h('dd', null, fmtMin(s.sec))))),
    h('footer', { class: 'stepfoot col' },
      h('button', { id: 'shMore', class: 'btn', type: 'button', onclick: () => startShadow() }, h('span', null, '다음 문장 더 하기')),
      h('button', { id: 'doneHome', class: 'btn primary wide', type: 'button', onclick: () => go('home') }, h('span', null, '처음 화면으로'))));
  el.dataset.kind = s.kind;
}
