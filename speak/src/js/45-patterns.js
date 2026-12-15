// ───────────────────────── 핵심 패턴 100: 앞부분(덩어리)은 그대로, 뒷부분만 바꿔 말하기 ─────────────────────────
// 하루 새 패턴 3개(설정 1~5) × [소개 → 덩어리 익히기 → 바꿔 말하기 5문장 따라 하기 → 우리말 보고 패턴으로 말하기 5 → 내 문장 만들기] + 지난 패턴 복습
const PAT_REV_MAX = 9;
const patNew = () => clamp(store.settings.pnew | 0 || 3, 1, 5);
// 덩어리 + ~ (보라색 띠)
function patCueEl(pat, size = 'sm') {
  const C = parseMarkup(pat.m);
  C.words.forEach(w => { w.pat = true; });
  const el = scoreEl(C, { size, arrows: false });
  el.append(' ', h('span', { class: 'tilde', 'aria-hidden': 'true' }, '~'));
  return el;
}
// 덩어리 꼴과 보이는 꼴(~ing, ~ as ~ 등)이 다르면 보이는 꼴도 적는다
const patShapeEl = pat => (pat.p !== parseMarkup(pat.m).text + ' ~' ? h('p', { class: 'pshape', lang: 'en' }, pat.p) : '');
function patToday() {
  const t = today(), pd = store.pday && store.pday.d === t ? store.pday : null;
  const ids = pd ? pd.ids.filter(patOf) : nextNewPatterns(store.pcards, patNew());
  return { t, ids, done: !!(pd && pd.done), due: duePatterns(store.pcards, t, 99, ids), prog: patProgress(store.pcards) };
}
function startPatterns(ids, o = {}) {
  ids = (ids || []).filter(patOf);
  const review = o.review || [];
  if (!ids.length && !review.length) { toast('연습할 패턴이 없어요.'); return; }
  if (o.daily) store.pday = { d: today(), ids: ids.slice(), done: false };
  newSession('pattern', planPatterns(ids, { review, pcards: store.pcards }), { newP: ids.slice(), daily: !!o.daily, label: o.label || '' });
}
function startPatternToday() {
  const p = patToday();
  startPatterns(p.done ? [] : p.ids, { daily: !p.done, review: p.due.slice(0, PAT_REV_MAX), label: '오늘의 패턴' });
}
function startPatternReview() {
  const due = duePatterns(store.pcards, today(), 30);
  if (!due.length) { toast('오늘 복습할 패턴이 없어요.'); return; }
  startPatterns([], { review: due, label: '패턴 복습' });
}
// 덜 익힌 문장만 다시(패턴을 보여 주고 우리말 보고 말하기)
function startPatternRedo(items) { newSession('pattern', [...items.map(x => ({ t: 'pk', p: x.p, e: x.e })), { t: 'done' }], { newP: [], label: '다시 하기' }); }
const tidySent = (s, q) => { let t = String(s || '').replace(/\s+/g, ' ').trim(); if (!t) return t; t = t[0].toUpperCase() + t.slice(1); return /[.!?]$/.test(t) ? t : t + (q ? '?' : '.'); };

// ── 패턴 소개 ──
function viewPatIntro(st, body, foot) {
  const pat = patOf(st.p), s = SS.ses;
  const pats = [...new Set(s.steps.filter(x => x.p && x.t !== 'pr').map(x => x.p))];
  body.append(h('div', { class: 'pattag' }, h('span', { class: 'daypill' }, pats.length > 1 ? `패턴 ${pats.indexOf(st.p) + 1}/${pats.length}` : `패턴 ${pat.n}`), h('span', null, PGROUPS[pat.g]), h('span', { class: 'muted' }, `${pat.n}/100`)));
  body.append(h('div', { class: 'scorebox' }, patCueEl(pat, 'hero')), patShapeEl(pat), h('p', { class: 'ko patko' }, pat.ko));
  const chunkText = parseMarkup(pat.m).text;
  body.append(h('div', { class: 'row listen' }, playBtn(() => chunkText, { text: '듣기', cls: 'ghost' }), playBtn(() => chunkText, { text: '천천히', slow: true, cls: 'ghost' })));
  body.append(h('p', { class: 'note' }, icEl('wave', 16), h('span', null, pat.tip)));
  body.append(h('h3', { class: 'sub' }, '앞부분은 그대로, 뒷부분만 바꿔요'));
  body.append(h('ol', { class: 'sents pex' }, pat.ex.map(([en, ko]) => { const P = patSent(pat, en); return h('li', null, playBtn(() => P.text, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, scoreEl(P, { size: 'sm' }), h('p', { class: 'ko' }, ko))); })));
  foot.append(nextBtn('덩어리 익히기'));
  const r = stepRes();
  if (store.settings.auto && !r.heardOnce) { r.heardOnce = true; autoSpeak(chunkText); }
}
// ── 바꿔 말하기: 예문 다섯을 듣고 따라 말하기(덩어리는 같고 뒷부분만 바뀌는 것을 입으로) ──
function viewPatList(st, body, foot) {
  const pat = patOf(st.p), r = stepRes();
  r.it = r.it || {};
  body.append(h('h2', { class: 'ask' }, '듣고 따라 말해 보세요'), h('p', { class: 'muted' }, '보라색 띠(패턴)는 매번 같게, 뒷부분만 바뀌어요. 띠 부분을 막힘 없이 한 번에.'));
  const sum = h('div', { class: 'dots' });
  const drawSum = () => {
    const good = Object.values(r.it).filter(x => x.good).length;
    sum.innerHTML = '';
    for (let k = 0; k < pat.ex.length; k++) sum.append(h('i', { class: r.it[k] && r.it[k].good ? 'on' : '' }));
    sum.append(h('span', null, `잘 말한 문장 ${good}/${pat.ex.length}`));
  };
  const list = h('div', { class: 'saylist' });
  pat.ex.forEach(([en, ko], k) => {
    const P = patSent(pat, en), res = h('div', { class: 'sayres', role: 'status' }), sBox = h('div');
    const draw = () => {
      const x = r.it[k];
      sBox.innerHTML = '';
      sBox.append(scoreEl(P, { size: 'sm', marks: x && x.marks ? x.marks : null }), h('p', { class: 'ko small' }, ko));
      res.innerHTML = '';
      if (!x) return;
      res.append(h('span', { class: x.good ? 'good' : x.score >= 55 ? 'near' : 'bad' }, `${x.score}점 `), h('span', { class: 'muted' }, x.good ? '좋아요' : x.tip || '천천히 듣고 한 번 더'));
    };
    const ctl = h('div', { class: 'sayctl' }, playBtn(() => P.text, { text: '', cls: 'ghost round' }));
    if (canListen()) ctl.append(micButton({ small: true, label: '따라 말하기', maxMs: maxMsFor(P), onResult: alts => {
      const j = judge(P, alts);
      const prev = r.it[k] || {};
      r.it[k] = { score: j.score, best: Math.max(prev.best || 0, j.score), good: isGood(j) || !!prev.good, marks: j.words, tip: j.tips[0] ? j.tips[0].text : '' };
      noteSaid(j); draw(); drawSum(); persistSes();
    } }));
    list.append(h('div', { class: 'sayrow' }, sBox, ctl, res));
    draw();
  });
  body.append(list, sum);
  drawSum();
  if (!canListen()) body.append(h('p', { class: 'warn' }, noListenMsg() + ' 듣고 소리 내어 따라 해 보세요.'));
  foot.append(nextBtn(nextLabel()));
}
// ── 내 문장 만들기: 패턴으로 시작해 뒷부분은 내 말로. 아티팩트에서는 Claude가 다듬어 준다 ──
function viewPatMake(st, body, foot) {
  const pat = patOf(st.p), r = stepRes(), q = /\?$/.test(pat.p);
  r.made = r.made || [];
  body.append(h('h2', { class: 'ask' }, '내 문장을 만들어 말해 보세요'));
  body.append(h('div', { class: 'patcue big' }, patCueEl(pat, 'md')), patShapeEl(pat), h('p', { class: 'ko patko' }, pat.ko));
  const tails = pat.ex.map(([en]) => patTail(pat, en)).filter(Boolean).slice(0, 5);
  body.append(h('p', { class: 'muted' }, '업무·일상에서 실제로 쓸 말이면 더 좋아요. 뒷부분 예: ', h('span', { class: 'tails', lang: 'en' }, tails.join(' · '))));
  const list = h('div', { class: 'made' });
  const count = h('p', { class: 'madecount muted', role: 'status' });
  const drawAll = () => {
    list.innerHTML = '';
    r.made.slice().reverse().forEach(m => list.append(madeCard(pat, m, drawAll)));
    const saved = store.pown.filter(x => x.p === pat.id).length;
    count.textContent = r.made.length ? `만든 문장 ${r.made.length}${saved ? ` · 이 패턴으로 저장한 문장 ${saved}` : ''}${r.made.length < 2 ? ' — 하나 더 만들어 봐요' : ''}` : '두 문장을 목표로 해요.';
  };
  const add = (alts, typed) => {
    const j = judgePattern(pat, alts);
    const en = tidySent(typed ? alts[0] : j.heard || alts[0], q);
    r.made.push({ en, typed: !!typed, patOk: typed ? j.score >= 90 : j.patOk, starts: j.starts, tailN: j.tailN, sc: j.score, tip: j.chunk && j.chunk.tips[0] ? j.chunk.tips[0].text : '' });
    if (!typed && j.chunk) noteSaid(j.chunk);
    persistSes(); drawAll();
  };
  if (canListen()) body.append(micButton({ hint: '패턴으로 시작해 말해 보세요', maxMs: 14000, onResult: alts => add(alts, false) }));
  else body.append(h('p', { class: 'warn' }, noListenMsg() + ' 아래 칸에 써서 넣을 수도 있어요.'));
  const inp = h('input', { id: 'patType', type: 'text', lang: 'en', autocapitalize: 'sentences', spellcheck: 'true', placeholder: `${parseMarkup(pat.m).text} …` });
  const putTyped = () => { const t = inp.value.replace(/\s+/g, ' ').trim(); if (!/[a-z]/i.test(t)) { toast('영어 문장을 써 주세요.'); return; } inp.value = ''; add([t.slice(0, 300)], true); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) putTyped(); });
  body.append(h('details', { class: 'typein', open: !canListen() ? true : null }, h('summary', null, '말 대신 써서 넣기'), h('div', { class: 'row' }, inp, h('button', { id: 'patTypeAdd', class: 'btn', type: 'button', onclick: putTyped }, h('span', null, '넣기')))));
  body.append(count, list);
  drawAll();
  foot.append(nextBtn(nextLabel()));
}
// 만든 문장 하나: 패턴 확인 → 듣기·Claude에게 다듬기·저장 → (다듬었으면) 고친 문장 듣고 따라 말하기
function madeCard(pat, m, redraw) {
  const box = h('div', { class: 'madecard' });
  box.append(scoreEl(patSent(pat, m.en), { size: 'sm' }));
  const checks = h('ul', { class: 'mchecks' });
  if (m.typed) checks.append(h('li', { class: m.patOk ? 'good' : 'near' }, m.patOk ? '패턴으로 시작했어요(써서 넣은 문장).' : `‘${parseMarkup(pat.m).text}’로 시작하게 써 보세요.`));
  else if (m.patOk) checks.append(h('li', { class: 'good' }, '패턴 덩어리를 또렷하게 말했어요.'));
  else if (m.starts) checks.append(h('li', { class: 'near' }, `패턴 부분이 조금 다르게 들렸어요(${m.sc}점). ${m.tip}`));
  else checks.append(h('li', { class: 'bad' }, `‘${parseMarkup(pat.m).text}’로 시작하지 않은 것 같아요. 덩어리를 먼저 말하고 뒤를 붙여요.`));
  if (m.tailN < 2 && (m.patOk || m.starts)) checks.append(h('li', { class: 'near' }, '뒷부분을 두 낱말 이상 붙여 말해 보세요.'));
  box.append(checks);
  const fixBox = h('div', { class: 'fixbox', role: 'status' });
  const saveIt = (en, ko) => {
    if (store.pown.some(x => x.p === pat.id && x.en === en)) { toast('이미 저장한 문장이에요.'); return; }
    store.pown.unshift({ id: 'q' + Date.now().toString(36), p: pat.id, en, ko: ko || '', at: today() });
    m.saved = en;
    save(); persistSes(); redraw();
    toast('패턴 목록의 이 패턴에 저장했어요.');
  };
  const row = h('div', { class: 'row wrap' }, playBtn(() => m.en, { text: '듣기', cls: 'ghost small' }));
  if (IN_CLAUDE && CL.sample && !CL.sampleOff && !m.fix) {
    const fb = h('button', { class: 'btn ghost small fixbtn', type: 'button' }, icEl('pen', 16), h('span', null, 'Claude에게 다듬기'));
    fb.addEventListener('click', async () => {
      fb.disabled = true; fb.lastChild.textContent = 'Claude가 살펴보는 중…';
      const res = await claudeFix(pat, m.en, m.typed);
      if (!fb.isConnected) return;
      if (res.fix) { m.fix = res.fix; persistSes(); redraw(); return; }
      fb.disabled = false; fb.lastChild.textContent = 'Claude에게 다듬기';
      if (res.msg) toast(res.msg, 6000);
      if (res.off) redraw();
    });
    row.append(fb);
  }
  // 패턴으로 시작하고 뒷부분이 있는 문장만 저장(Claude가 고쳤으면 고친 문장을 저장)
  const usable = (m.typed ? m.patOk : m.patOk || m.starts) && m.tailN >= 2;
  if (usable && m.saved !== m.en && !(m.fix && !m.fix.ok)) row.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => saveIt(m.en, m.fix ? m.fix.ko : '') }, icEl('save', 16), h('span', null, '저장')));
  box.append(row);
  if (m.fix) {
    const f = m.fix, P = patSent(pat, f.fixed);
    fixBox.append(h('p', { class: 'fixhead ' + (f.ok ? 'good' : 'near') }, f.ok ? 'Claude: 자연스러운 문장이에요' : 'Claude가 고친 문장'));
    if (!f.ok) fixBox.append(scoreEl(P, { size: 'sm' }));
    if (f.why) fixBox.append(h('p', { class: 'fixwhy' }, f.why));
    if (f.ko) fixBox.append(h('p', { class: 'ko small' }, f.ko));
    const out = h('div', { class: 'sayres' });
    const ctl = h('div', { class: 'row wrap' });
    if (!f.ok) ctl.append(playBtn(() => P.text, { text: '고친 문장 듣기', cls: 'ghost small' }));
    if (canListen()) ctl.append(micButton({ small: true, label: '고친 문장 따라 말하기', maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts); noteSaid(j); out.innerHTML = ''; out.append(h('span', { class: isGood(j) ? 'good' : j.score >= 55 ? 'near' : 'bad' }, `${j.score}점 `), h('span', { class: 'muted' }, isGood(j) ? '좋아요' : j.tips[0] ? j.tips[0].text : '천천히 듣고 다시')); } }));
    if (!f.ok && m.saved !== f.fixed) ctl.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => saveIt(f.fixed, f.ko) }, icEl('save', 16), h('span', null, '고친 문장 저장')));
    fixBox.append(ctl, out);
    box.append(fixBox);
  }
  if (m.saved) box.append(h('p', { class: 'savedline good' }, icEl('check', 14), h('span', null, '저장했어요')));
  return box;
}
// Claude에게 다듬기(아티팩트에서만): 짧은 JSON 하나. 실패해도 연습은 계속
async function claudeFix(pat, sentence, typed) {
  const chunk = parseMarkup(pat.m).text;
  const prompt = [
    'You are an English speaking coach helping a Korean adult make common conversation patterns automatic.',
    `Pattern being practiced: "${pat.p}" (Korean meaning: ${pat.ko}).`,
    `The learner's sentence (${typed ? 'typed by the learner' : 'from speech recognition, so ignore capitalization and punctuation, and do not count likely mis-hearings of sound-alike words as errors'}): "${String(sentence).slice(0, 300)}"`,
    'Check whether it is natural, grammatical English that uses the pattern correctly.',
    '- If it is fine, keep it (you may fix only capitalization and punctuation) and set ok to true.',
    `- Otherwise give the smallest natural correction that keeps the learner's meaning and still starts with "${chunk}", and set ok to false.`,
    'Reply with only this JSON object:',
    '{"ok": true, "fixed": "the corrected sentence, or the same sentence", "why": "한국어 한두 문장: 무엇을 왜 고쳤는지, 고칠 것이 없으면 잘된 점이나 이 패턴의 쓰임 한마디", "ko": "고친 문장의 자연스러운 한국어 뜻"}',
  ].join('\n');
  const r = await claudeJSON(prompt);
  if (!r.v) return r;
  const v = r.v, fixed = v && typeof v.fixed === 'string' ? v.fixed.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (!fixed || !/[a-z]/i.test(fixed)) return { msg: 'Claude가 답을 주지 못했어요. 한 번 더 눌러 보세요.' };
  const same = fixed.toLowerCase().replace(/[^a-z0-9' ]/g, '') === String(sentence).toLowerCase().replace(/[^a-z0-9' ]/g, '');
  return { fix: { ok: !!v.ok || same, fixed, why: typeof v.why === 'string' ? v.why.trim().slice(0, 300) : '', ko: typeof v.ko === 'string' ? v.ko.trim().slice(0, 200) : '' } };
}
// Claude에게 짧은 JSON 하나 묻기(빠른 모델) → { v } 또는 { msg, off }. 허락하지 않으면 이 화면에서는 다시 묻지 않는다
async function claudeJSON(prompt, opts) {
  try { return { v: await CL.sample.json(prompt, Object.assign({ modelTier: 'quick' }, opts || {})) }; }
  catch (e) {
    const c = e && e.code;
    if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c)) { CL.sampleOff = true; return { off: true, msg: 'Claude에게 묻기를 쓸 수 없어요. 설정 → ‘Claude 기능 권한’에서 켤 수 있어요.' }; }
    if (c === 'cancelled') return {};
    if (c === 'rate_limited') return { msg: 'Claude가 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.' };
    if (c === 'session_expired') return { msg: 'Claude에 다시 로그인한 뒤 눌러 주세요.' };
    return { msg: 'Claude가 답하지 못했어요. 한 번 더 눌러 보세요.' };
  }
}

// ── 패턴 연습 마침 ──
function renderPatDone(s) {
  const t = today();
  addTime();
  const rows = type => s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === type);
  const pk = rows('pk'), pr = rows('pr'), ps = rows('ps'), pm = rows('pm');
  const psSc = ps.flatMap(([, r]) => Object.values(r.it || {}).map(x => x.best != null ? x.best : x.score)).filter(v => v != null);
  const psAvg = psSc.length ? Math.round(psSc.reduce((a, b) => a + b, 0) / psSc.length) : null;
  const passed = ([, r]) => r.first >= PASS && !r.peek;
  const kPass = pk.filter(passed).length, rPass = pr.filter(passed).length;
  const made = pm.reduce((a, [, r]) => a + (r.made || []).length, 0);
  if (!s.closed) {
    s.closed = true;
    for (const pid of s.newP || []) {
      if (store.pcards[pid]) continue;
      const fs = pk.filter(([x]) => x.p === pid).map(([, r]) => (r.first == null ? 0 : r.peek ? Math.min(r.first, 60) : r.first));
      store.pcards[pid] = newCard(fs.length ? Math.round(fs.reduce((a, b) => a + b, 0) / fs.length) : 0, t);
    }
    if (s.daily) store.pday = { d: t, ids: (s.newP || []).slice(), done: true };
    markBlock(blockOf(s));
    logToday().done = true;
    bumpStreak(store.streak, t);
    store.ses = null;
    save();
  }
  const prog = patProgress(store.pcards);
  const redo = [...pk, ...pr].filter(([, r]) => !passed([, r])).map(([x]) => ({ p: x.p, e: x.e }));
  const stats = h('dl', { class: 'stats' });
  const stat = (k, v) => stats.append(h('div', null, h('dt', null, k), h('dd', null, v)));
  if ((s.newP || []).length) stat('새 패턴', `${s.newP.length}개`);
  if (psAvg != null) stat('바꿔 말하기 평균', `${psAvg}점`);
  if (pk.length) stat('우리말 보고 말하기', `${kPass} / ${pk.length} 통과`);
  if (pm.length) stat('내가 만든 문장', `${made}개`);
  if (pr.length) stat('패턴 복습', `${rPass} / ${pr.length} 통과`);
  stat('입에 붙은 패턴', `${prog.auto} / ${prog.total}`);
  stat('연습 시간', fmtMin(s.sec));
  stat('연속 학습', `${streakFromLog(store.log, t)}일`);
  const total = pk.length + pr.length, ratio = total ? (kPass + rPass) / total : null;
  const next = s.daily ? nextNewPatterns(store.pcards, patNew()) : [];
  const title = s.label === '패턴 복습' ? '패턴 복습 마침' : '핵심 패턴 마침';
  const el = screen('done', topBar(title, { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, ratio == null ? '수고했어요.' : ratio >= 0.8 ? '패턴이 입에 붙고 있어요. 내일 복습에서 다시 만나요!' : ratio >= 0.5 ? '좋아요. 덜 익힌 문장만 한 번 더 하면 단단해져요.' : '처음엔 덩어리가 잘 안 나와요. 소리 내어 몇 번만 더!'),
      stats,
      (s.newP || []).length ? h('div', { class: 'patdone' }, h('h3', { class: 'sub' }, '오늘 익힌 패턴'), h('ul', { class: 'plist' }, s.newP.map(id => { const pat = patOf(id); return h('li', null, playBtn(() => parseMarkup(pat.m).text, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, patCueEl(pat, 'sm'), h('small', { class: 'muted' }, pat.ko))); }))) : null,
      next.length ? h('p', { class: 'tomorrow' }, `내일 새 패턴: `, h('span', { lang: 'en' }, next.map(id => patOf(id).p).join(' · '))) : null),
    h('footer', { class: 'stepfoot col' },
      redo.length ? h('button', { id: 'redoBtn', class: 'btn', type: 'button', onclick: () => startPatternRedo(redo) }, icEl('retry', 18), h('span', null, `덜 익힌 ${redo.length}문장 다시`)) : null,
      h('button', { id: 'patListBtn', class: 'btn primary wide', type: 'button', onclick: () => go('pat') }, h('span', null, '패턴 목록으로'))));
  el.dataset.kind = s.kind;
}

// ── 핵심 패턴 100 목록 ──
function patStatusText(c, t) {
  if (!c) return '';
  if (patAuto(c)) return c.d <= t ? '입에 붙음 · 복습' : '입에 붙음';
  return c.d <= t ? '오늘 복습' : `복습 ${dateOfNo(c.d).slice(5).replace('-', '/')}`;
}
function viewPatterns() {
  const p = patToday(), t = p.t;
  const el = screen('pat', topBar('핵심 패턴 100', { back: () => history.back() }));
  const pct = Math.round((p.prog.auto / p.prog.total) * 100);
  el.append(h('section', { class: 'pathead' },
    h('p', { class: 'muted' }, '자주 쓰는 문장의 앞부분(패턴)을 한 덩어리로 입에 붙이고, 뒷부분만 바꿔 말해요. 하루 새 패턴 ' + patNew() + '개, 패턴마다 다섯 문장. 목표는 생각하지 않고 나오는 패턴 100개.'),
    h('div', { class: 'pprog' }, h('b', null, String(p.prog.auto)), h('span', null, ` / ${p.prog.total} 입에 붙은 패턴`)),
    h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': p.prog.total, 'aria-valuenow': p.prog.auto, 'aria-label': '입에 붙은 패턴' }, h('i', { style: `width:${pct}%` })),
    h('p', { class: 'muted small' }, `시작한 패턴 ${p.prog.started}개 · 복습을 세 번 넘게 이어서 통과하면 ‘입에 붙음’이에요.`)));
  // 오늘의 패턴
  const today_ = h('section', { class: 'pattoday' }, h('h2', { class: 'sec' }, p.done ? '오늘의 패턴 (마침)' : '오늘의 패턴'));
  if (p.ids.length) today_.append(h('ul', { class: 'plist' }, p.ids.map(id => { const pat = patOf(id); return h('li', null, h('button', { type: 'button', class: 'prow', dataset: { pid: id }, onclick: () => go('patd', true, id) }, h('span', { class: 'pn' }, String(pat.n)), h('span', { class: 'pcue' }, patCueEl(pat, 'sm'), h('small', { class: 'muted' }, pat.ko)))); })));
  if (!p.done && p.ids.length) {
    today_.append(h('button', { id: 'patStart', class: 'btn primary wide big', type: 'button', onclick: startPatternToday }, h('span', null, '오늘 패턴 연습 시작')),
      h('p', { class: 'muted center' }, `새 패턴 ${p.ids.length}${p.due.length ? ` · 복습 ${Math.min(PAT_REV_MAX, p.due.length)}` : ''} · 약 ${p.ids.length * 5 + Math.round(Math.min(PAT_REV_MAX, p.due.length) * 0.5)}분`));
    if (p.due.length) today_.append(h('div', { class: 'row center' }, h('button', { id: 'patReview', class: 'btn ghost small', type: 'button', onclick: startPatternReview }, h('span', null, `복습만 하기 (${p.due.length})`))));
  } else {
    if (p.done) today_.append(h('p', { class: 'donebadge' }, icEl('check', 18), h('span', null, '오늘 패턴을 마쳤어요.')));
    else if (!p.ids.length) today_.append(h('p', { class: 'donebadge' }, icEl('check', 18), h('span', null, '100개 패턴을 모두 시작했어요. 이제 복습으로 입에 붙여요.')));
    const nx = nextNewPatterns(store.pcards, patNew());
    today_.append(h('div', { class: 'row wrap' },
      p.due.length ? h('button', { id: 'patReview', class: 'btn primary', type: 'button', onclick: startPatternReview }, h('span', null, `패턴 복습 ${p.due.length}개`)) : null,
      nx.length ? h('button', { id: 'patAhead', class: 'btn ghost', type: 'button', onclick: () => startPatterns(nx, { label: '미리 하기' }) }, h('span', null, `다음 ${nx.length}개 미리 하기`)) : null));
  }
  el.append(today_);
  // 묶음별 목록
  PGROUPS.forEach((g, gi) => {
    const list = h('ol', { class: 'course plist100' });
    PATTERNS.filter(x => x.g === gi).forEach(pat => {
      const c = store.pcards[pat.id], auto = patAuto(c);
      list.append(h('li', { class: (auto ? 'done' : '') + (c && !auto ? ' cur' : '') }, h('button', { type: 'button', class: 'dayrow', dataset: { pid: pat.id }, onclick: () => go('patd', true, pat.id) },
        h('span', { class: 'dnum' }, auto ? h('span', { html: ic('check', 16) }) : String(pat.n)),
        h('span', { class: 'dtxt' }, h('b', { lang: 'en', class: 'pp' }, pat.p), h('small', null, pat.ko)),
        h('span', { class: 'dsc' }, patStatusText(c, t)))));
    });
    el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, g), list));
  });
}
// ── 패턴 하나 보기 ──
function viewPattern(pid) {
  const pat = patOf(pid);
  if (!pat) { go('pat', false); return; }
  const c = store.pcards[pid], t = today();
  const el = screen('patd', topBar(`패턴 ${pat.n}`, { back: () => history.back() }));
  const chunkText = parseMarkup(pat.m).text;
  el.append(h('section', { class: 'hero pathero' },
    h('div', { class: 'herotag' }, h('span', { class: 'daypill' }, PGROUPS[pat.g]), h('span', { class: 'muted' }, `${pat.n}/100`)),
    h('div', { class: 'scorebox' }, patCueEl(pat, 'hero')), patShapeEl(pat), h('p', { class: 'ko' }, pat.ko),
    h('div', { class: 'row listen' }, playBtn(() => chunkText, { text: '듣기', cls: 'ghost' }), playBtn(() => chunkText, { text: '천천히', slow: true, cls: 'ghost' })),
    h('p', { class: 'note' }, icEl('wave', 16), h('span', null, pat.tip)),
    h('p', { class: 'muted small pstat' }, !c ? '아직 시작하지 않은 패턴이에요.' : patAuto(c) ? `입에 붙은 패턴이에요. 다음 복습 ${c.d <= t ? '오늘' : dateOfNo(c.d).slice(5).replace('-', '/')}` : `연습 ${c.n}번 · 다음 복습 ${c.d <= t ? '오늘' : dateOfNo(c.d).slice(5).replace('-', '/')}`)));
  el.append(h('h3', { class: 'sub pad' }, '예문'));
  el.append(h('ol', { class: 'sents pex' }, pat.ex.map(([en, ko]) => { const P = patSent(pat, en); return h('li', null, playBtn(() => P.text, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, scoreEl(P, { size: 'sm' }), h('p', { class: 'ko' }, ko))); })));
  const mine = store.pown.filter(x => x.p === pid);
  el.append(h('h3', { class: 'sub pad' }, '내가 만든 문장'));
  if (mine.length) el.append(h('ol', { class: 'sents mine' }, mine.map(m => h('li', null,
    playBtn(() => m.en, { text: '', cls: 'ghost round', label: '듣기' }),
    h('div', null, scoreEl(patSent(pat, m.en), { size: 'sm' }), m.ko ? h('p', { class: 'ko' }, m.ko) : null),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': '지우기', html: ic('trash', 18), onclick: () => { store.pown = store.pown.filter(x => x.id !== m.id); save(); viewPattern(pid); } })))));
  else el.append(h('p', { class: 'muted pad' }, '연습의 마지막 단계 ‘내 문장 만들기’에서 만든 문장을 저장하면 여기에 모여요.'));
  el.append(h('footer', { class: 'stepfoot' }, h('button', { id: 'patPractice', class: 'btn primary wide', type: 'button', onclick: () => startPatterns([pid], { label: `패턴 ${pat.n}` }) }, icEl('mic', 18), h('span', null, '이 패턴 연습하기'))));
}
