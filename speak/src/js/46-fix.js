// ───────────────────────── 교정 문장 · 스스로 고쳐 보기 · 하루 30분 칸 ─────────────────────────
// 정답을 바로 보기 전에 스스로 고쳐 보는 것이 효과가 크다(자기 수정을 이끄는 피드백). 그래서 Claude의 교정은
// ‘내가 한 말 + 힌트’를 먼저 보여 주고, 고쳐 말해 본 뒤에 고친 문장을 연다. 모은 교정 문장은 ‘교정 및 반복’ 시간에 다시 말한다.
const FIX_SRC = { eval: '말하기 평가', flu: '4-3-2 말하기', talk: 'Claude와 상황 대화', mail: '이메일로 말하기', pm: '핵심 패턴 내 문장', qa: '즉문즉답', sh: '쉐도잉' };
let NEXT_BLK = '';   // 하루 30분 칸에서 시작한 세션이면 그 칸 이름(newSession이 가져감)
function withBlk(b, fn) { NEXT_BLK = b; try { fn(); } finally { NEXT_BLK = ''; } }
function markBlock(b) { if (!b) return; const lg = logToday(); lg.blk = Object.assign({}, lg.blk || {}, { [b]: true }); }
function addFix(f, src) {
  const en = String(f.better || f.en || '').replace(/\s+/g, ' ').trim().slice(0, 600), said = String(f.said || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!en || !/[a-z]/i.test(en)) return null;
  const old = store.fixes.find(x => x.en === en && x.said === said);
  if (old) return old;
  const x = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), said, en, hint: String(f.hint || '').slice(0, 300), why: String(f.why || '').slice(0, 300), ko: String(f.ko || '').slice(0, 300), src, at: today(), n: 0, ok: false };
  store.fixes.unshift(x);
  return x;
}
// Claude가 준 교정 목록 → 가지런히(내가 한 말·힌트·고친 문장·까닭)
function cleanFixes(list) {
  return (Array.isArray(list) ? list : []).map(f => ({ said: String((f && f.said) || '').trim().slice(0, 400), hint: String((f && f.hint) || '').trim().slice(0, 300), better: String((f && f.better) || '').replace(/\s+/g, ' ').trim().slice(0, 400), why: String((f && f.why) || '').trim().slice(0, 300) }))
    .filter(f => f.better && /[a-z]/i.test(f.better)).slice(0, 5);
}
const scoreSpan = j => [h('span', { class: isGood(j) ? 'good' : j.score >= 55 ? 'near' : 'bad' }, `${j.score}점 `), h('span', { class: 'muted' }, isGood(j) ? '좋아요' : j.tips[0] ? j.tips[0].text : '천천히 듣고 다시')];
// 스스로 고쳐 보기 목록: 내가 한 말 + 힌트 → [고쳐 말하기] → 잘 말하면(또는 ‘고친 문장 보기’) 고친 문장·까닭
function fixListEl(fixes) {
  return h('ol', { class: 'fixlist' }, fixes.map(f => {
    const P = plainSent(f.better), out = h('div', { class: 'sayres', role: 'status' }), ans = h('div', { class: 'fixans', hidden: true });
    ans.append(h('p', { class: 'qa', lang: 'en' }, f.better), f.why ? h('p', { class: 'fixwhy' }, f.why) : '', h('div', { class: 'row wrap' }, playBtn(() => f.better, { text: '듣기', cls: 'ghost small' })));
    const showBtn = h('button', { class: 'btn ghost small fixshow', type: 'button' }, icEl('eye', 16), h('span', null, '고친 문장 보기'));
    const reveal = () => { ans.hidden = false; showBtn.remove(); };
    showBtn.addEventListener('click', reveal);
    return h('li', { class: 'fixitem' },
      h('p', { class: 'said' }, h('span', { class: 'lbl' }, '내가 한 말'), h('span', { lang: 'en' }, f.said ? `“${f.said}”` : '—')),
      f.hint ? h('p', { class: 'fhint' }, h('span', { class: 'lbl' }, '힌트'), h('span', null, f.hint)) : null,
      h('div', { class: 'row wrap' }, canListen() ? micButton({ small: true, label: '먼저 스스로 고쳐 말하기', maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts); noteSaid(j); out.innerHTML = ''; out.append(...scoreSpan(j)); if (isGood(j)) reveal(); } }) : null, showBtn),
      out, ans);
  }));
}
// ── 교정 및 반복: 모은 교정 문장 3개를 힌트만 보고 다시 말하기. 없으면 어려웠던 문장 따라 말하기 ──
function startFix(n = 3) {
  const picks = pickFixes(store.fixes, n);
  if (picks.length) { newSession('fix', [...picks.map(f => ({ t: 'fx', f: f.id })), { t: 'done' }], { label: '교정 문장' }); return; }
  const hard = hardIds(n);
  if (hard.length) { NEXT_BLK = NEXT_BLK || 'fix'; startFollow(hard, '어려웠던 문장'); return; }
  toast('아직 모인 교정 문장이 없어요. 말하기 평가·4-3-2 말하기·상황 대화에서 고칠 문장이 나오면 여기에 모여요.', 6500);
}
function viewFix(st, body, foot) {
  const f = store.fixes.find(x => x.id === st.f), r = stepRes();
  if (!f) { body.append(h('p', { class: 'muted' }, '이 교정 문장은 지워졌어요.')); foot.append(nextBtn(nextLabel())); return; }
  const P = plainSent(f.en);
  // 고칠 것이 없던 답(이메일 답을 다음 날 다시 말하기 등)이면 그때 한 말을 보여 주지 않는다 — 보고 읽게 되므로
  const same = !f.said || normWords(f.said).join(' ') === normWords(f.en).join(' ');
  body.append(h('p', { class: 'from' }, `${FIX_SRC[f.src] || '교정'}에서 · ${dateOfNo(f.at).slice(5).replace('-', '/')}`));
  body.append(h('h2', { class: 'ask' }, same ? '보지 않고 다시 말해 보세요' : '고쳐서 다시 말해 보세요'));
  if (!same) body.append(h('p', { class: 'said big' }, h('span', { class: 'lbl' }, '그때 한 말'), h('span', { lang: 'en' }, `“${f.said}”`)));
  if (f.hint) body.append(h('p', { class: 'fhint' }, h('span', { class: 'lbl' }, '힌트'), h('span', null, f.hint)));
  if (f.ko) body.append(h('p', { class: 'koq' }, f.ko));
  const ans = h('div', { class: 'ans' });
  const drawAns = () => {
    ans.innerHTML = '';
    if (!r.done && !r.peek) return;
    ans.append(h('div', { class: 'scorebox' }, scoreEl(P, { size: 'md', marks: r.last ? r.last.words : null })), h('div', { class: 'row listen' }, playBtn(() => P.text, { text: '듣기', cls: 'ghost' }), playBtn(() => P.text, { text: '천천히', slow: true, cls: 'ghost' })));
    if (f.why) ans.append(h('p', { class: 'fixwhy' }, f.why));
    if (r.first != null) ans.append(h('p', { class: 'grade ' + (r.first >= PASS && !r.peek ? 'good' : 'near') }, r.peek ? '고친 문장을 보고 말했어요. 다음에 다시 나와요.' : r.first >= PASS ? (same ? '통과 — 보지 않고 다시 말했어요.' : '통과 — 스스로 고쳐 말했어요.') : '조금 더 — 고친 문장을 듣고 한 번 더 말해 보세요.'));
  };
  if (canListen()) body.append(micButton({ hint: '고친 문장으로 말해 보세요', maxMs: maxMsFor(P), onResult: alts => {
    const j = judge(P, alts);
    noteSaid(j);
    r.last = j; r.done = true;
    if (r.first == null) {
      r.first = j.score;
      f.n = (f.n || 0) + 1;
      if (j.score >= PASS && !r.peek) f.ok = true;
      save();
    }
    persistSes(); drawAns();
  } }));
  else body.append(h('p', { class: 'warn' }, noListenMsg() + ' 소리 내어 고쳐 말한 뒤 고친 문장을 확인하세요.'));
  body.append(h('div', { class: 'row center' }, h('button', { class: 'btn ghost small', type: 'button', onclick: () => { r.peek = true; persistSes(); drawAns(); } }, icEl('eye', 16), h('span', null, '고친 문장 보기'))), ans);
  drawAns();
  foot.append(nextBtn(nextLabel()));
}
function renderFixDone(s) {
  const t = today();
  addTime();
  const rows = s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === 'fx');
  const ok = rows.filter(([, r]) => r.first >= PASS && !r.peek).length;
  if (!s.closed) { s.closed = true; logToday().done = true; bumpStreak(store.streak, t); markBlock(blockOf(s)); store.ses = null; save(); }
  const left = (store.fixes || []).filter(f => !f.ok).length;
  const el = screen('done', topBar('교정 및 반복 마침', { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, ok === rows.length ? '스스로 다 고쳐 말했어요!' : '고친 문장을 소리 내어 한 번 더 말해 두면 오래가요.'),
      h('dl', { class: 'stats' }, h('div', null, h('dt', null, '스스로 고쳐 말함'), h('dd', null, `${ok} / ${rows.length}`)), h('div', null, h('dt', null, '남은 교정 문장'), h('dd', null, `${left}개`)), h('div', null, h('dt', null, '연속 학습'), h('dd', null, `${streakFromLog(store.log, t)}일`)))),
    h('footer', { class: 'stepfoot col' }, h('button', { id: 'doneHome', class: 'btn primary wide', type: 'button', onclick: () => go('home') }, h('span', null, '처음 화면으로'))));
  el.dataset.kind = s.kind;
}
// ── 하루 30분 칸 시작 ──
function startBlock(k) {
  const t = today(), wd = WEEKDAY[weekdayOf(t)];
  if (k === 'rev') withBlk('rev', () => {
    if (dueIds(store.cards, t, store.settings.rev).length) { startReview(); return; }
    if (duePatterns(store.pcards, t, 30).length) { startPatternReview(); return; }
    // 어제 익힌 패턴을 보지 않고 말하기
    const y = store.pday && store.pday.d === t - 1 ? store.pday.ids.filter(patOf) : [];
    if (y.length) { startPatternRedo(y.map((p, i) => ({ p, e: (i + 2) % 5 }))); return; }
    const hard = hardIds(5);
    if (hard.length) { startFollow(hard, '어려웠던 문장'); return; }
    toast('복습할 것이 아직 없어요. 쉐도잉부터 해요.');
  });
  else if (k === 'shd') withBlk('shd', () => startShadow());
  else if (k === 'pat') withBlk('pat', () => startPatternToday());
  else if (k === 'fix') withBlk('fix', () => startFix());
  else if (k === 'talk') {
    if (wd.eval) withBlk('talk', () => startQuick({ n: 20, warm: false, label: '실력 평가' }));
    else withBlk('talk', () => startQuick({ group: wd.qg.length ? wd.qg[t % wd.qg.length] : null, label: wd.t }));
  }
}
