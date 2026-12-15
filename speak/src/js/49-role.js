// ───────────────────────── 상황 대화: 대본 연습 + (Claude 판) Claude와 자유 대화 ─────────────────────────
const canTalk = () => IN_CLAUDE && !!CL.sample && !CL.sampleOff;
function startRole(id) {
  const role = roleOf(id);
  if (!role) return;
  newSession('role', [...roleTurns(role).map((_, k) => ({ t: 'rp', r: id, k })), { t: 'done' }], { label: role.t, r: id });
}
// 말풍선: 상대 말은 글을 가려 두고(귀로 먼저) 누르면 보여 준다
function bubble(who, en, ko, o = {}) {
  const hide = who === 'p' && !o.show;
  const txt = h('p', { class: 'btxt' + (hide ? ' veil' : ''), lang: 'en' }, en);
  const el = h('div', { class: 'bub ' + (who === 'p' ? 'them' : 'me') },
    h('div', { class: 'bwho' }, o.name || (who === 'p' ? '상대' : '나')),
    txt, ko && !hide ? h('p', { class: 'ko small' }, ko) : null,
    h('div', { class: 'row' }, playBtn(() => en, { text: '', cls: 'ghost round', label: '듣기' }), hide ? h('button', { class: 'btn ghost small', type: 'button', onclick: e => { txt.classList.remove('veil'); if (ko) txt.after(h('p', { class: 'ko small' }, ko)); e.currentTarget.remove(); } }, icEl('eye', 16), h('span', null, '글 보기')) : null));
  return el;
}
// 대본 한 차례: 앞선 상대 말을 듣고 → 내 말(우리말 뜻을 보고 영어로)
function viewRoleTurn(st, body, foot) {
  const role = roleOf(st.r), turns = roleTurns(role), turn = turns[st.k], r = stepRes(), s = SS.ses;
  const P = plainSent(turn.en);
  body.append(h('p', { class: 'from' }, `${role.g} · ${role.t} · 상대: ${role.whoKo}`));
  if (st.k === 0) body.append(h('p', { class: 'note' }, icEl('target', 16), h('span', null, `목표: ${role.goal}`)));
  // 지난 차례(짧게)
  const log = h('div', { class: 'chat' });
  for (let k = 0; k < st.k; k++) { turns[k].pre.forEach(([en]) => log.append(bubble('p', en, '', { show: true, name: role.who }))); log.append(bubble('u', turns[k].en, '', { name: '나' })); }
  turn.pre.forEach(([en, ko]) => log.append(bubble('p', en, ko, { show: !!store.settings.talkText, name: role.who })));
  body.append(log);
  const ans = h('div', { class: 'ans' });
  const drawAns = () => {
    ans.innerHTML = '';
    if (r.first == null && !r.peek) return;
    ans.append(bubble('u', turn.en, turn.ko, { name: '이렇게 말해요' }));
    if (r.last) ans.append(h('p', { class: 'grade ' + (r.first >= PASS && !r.peek ? 'good' : 'near') }, `${r.last.score}점 `, h('span', { class: 'muted' }, r.peek ? '(글을 보고 말함)' : r.first >= PASS ? '— 잘 이어 갔어요' : '— 한 번 더 말해 보세요')));
    if (turn.post && (r.first != null || r.peek)) turn.post.forEach(([en, ko]) => ans.append(bubble('p', en, ko, { show: true, name: role.who })));
  };
  body.append(h('div', { class: 'myturn' }, h('span', { class: 'lbl' }, '내 차례'), h('p', { class: 'koq' }, turn.ko)));
  if (canListen()) body.append(micButton({ hint: '영어로 말해 보세요', maxMs: maxMsFor(P), onResult: alts => {
    const j = judge(P, alts);
    noteSaid(j);
    r.last = j;
    if (r.first == null) r.first = r.peek ? Math.min(j.score, 60) : j.score;
    persistSes(); drawAns();
    if (turn.post && !r.postPlayed) { r.postPlayed = true; setTimeout(() => { if (ans.isConnected) speak(turn.post.map(x => x[0]).join(' ')); }, 300); }
  } }));
  else body.append(h('p', { class: 'warn' }, noListenMsg() + ' 소리 내어 말한 뒤 ‘정답 보기’로 확인하세요.'));
  body.append(h('div', { class: 'row center' }, h('button', { class: 'btn ghost small', type: 'button', onclick: () => { if (r.first == null) r.first = 0; r.peek = true; persistSes(); drawAns(); } }, icEl('eye', 16), h('span', null, '정답 보기'))), ans);
  drawAns();
  foot.append(nextBtn(nextLabel()));
  if (!r.played && turn.pre.length) { r.played = true; setTimeout(() => { if (body.isConnected) speak(turn.pre.map(x => x[0]).join(' ')); }, 250); }
}
function renderRoleDone(s) {
  const t = today(), role = roleOf(s.r);
  addTime();
  const rows = s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === 'rp');
  const score = roleScore(rows.map(([, r]) => (r.first == null ? null : r.peek ? Math.min(r.first, 60) : r.first)));
  if (!s.closed) {
    s.closed = true;
    const c = store.roles[role.id] || { n: 0, best: 0 };
    store.roles[role.id] = { ...c, n: (c.n || 0) + 1, best: Math.max(c.best || 0, score), last: score, d: t };
    logToday().done = true; bumpStreak(store.streak, t); markBlock(blockOf(s)); store.ses = null; save();
  }
  const solved = kpiValues(store, t).task.v;
  const el = screen('done', topBar('상황 대화 마침', { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, score >= PASS ? `‘${role.t}’ 상황을 영어로 해결했어요!` : '한 번 더 하면 입에 붙어요. 이번엔 상대 말을 글 없이 먼저 들어 봐요.'),
      h('dl', { class: 'stats' },
        h('div', null, h('dt', null, '평균 점수'), h('dd', null, `${score}점`)),
        h('div', null, h('dt', null, '내 차례'), h('dd', null, `${rows.length}번`)),
        h('div', null, h('dt', null, '해결한 업무 상황'), h('dd', null, `${solved} / ${ROLES.length}`)),
        h('div', null, h('dt', null, '연속 학습'), h('dd', null, `${streakFromLog(store.log, t)}일`)))),
    h('footer', { class: 'stepfoot col' },
      h('button', { id: 'roleAgain', class: 'btn', type: 'button', onclick: () => startRole(role.id) }, icEl('retry', 18), h('span', null, '다시 연습')),
      canTalk() ? h('button', { id: 'roleTalk', class: 'btn', type: 'button', onclick: () => go('talk', true, role.id) }, h('span', null, 'Claude와 자유 대화')) : null,
      h('button', { id: 'roleList', class: 'btn primary wide', type: 'button', onclick: () => go('role') }, h('span', null, '상황 대화 목록'))));
  el.dataset.kind = s.kind;
}
// ── 상황 대화 목록 ──
function viewRoleHub() {
  const t = today(), wd = WEEKDAY[weekdayOf(t)];
  const el = screen('role', topBar('상황 대화', { back: () => history.back() }));
  el.append(h('section', { class: 'qhead' }, h('p', { class: 'muted' }, '실제 업무 상황을 정해 두고 대화해요. 상대 말은 귀로 먼저 듣고, 내 차례에는 우리말 뜻을 보고 영어로 말해요.' + (canTalk() ? ' 익숙해지면 같은 상황으로 Claude와 자유롭게 대화해요 — 상대가 매번 다르게 답하고, 끝나면 틀린 표현을 스스로 고쳐 보게 해 줘요.' : '')),
    wd.roles.length ? h('p', { class: 'note' }, icEl('cal', 16), h('span', null, `오늘(${WEEK_KO[weekdayOf(t)]}) 주제: ${wd.t} — `, h('b', null, wd.roles.map(id => roleOf(id).t).join(' · ')))) : null));
  el.append(h('section', { class: 'coursebox' }, h('ol', { class: 'course rolelist' }, ROLES.map(role => {
    const c = store.roles[role.id], ok = c && (c.best >= PASS || c.free);
    return h('li', { class: ok ? 'done' : '' }, h('div', { class: 'rolerow' },
      h('span', { class: 'dnum' }, ok ? h('span', { html: ic('check', 16) }) : String(role.n)),
      h('span', { class: 'dtxt' }, h('b', null, role.t), h('small', null, `${role.g} · ${role.goal}`), c ? h('small', { class: 'muted' }, `최고 ${c.best || 0}점${c.free ? ' · Claude 대화 해결' : ''}`) : null),
      h('span', { class: 'rolebtns' },
        h('button', { class: 'btn ghost small', type: 'button', dataset: { role: role.id }, onclick: () => startRole(role.id) }, h('span', null, '대본')),
        canTalk() ? h('button', { class: 'btn small talkbtn', type: 'button', dataset: { talk: role.id }, onclick: () => go('talk', true, role.id) }, h('span', null, 'Claude')) : null)));
  }))));
  // 코치 지시문(Claude 앱의 음성 대화에서 쓰기)
  const intro = h('textarea', { id: 'coachIntro', rows: 3, 'aria-label': '내 소개' });
  intro.value = store.settings.coachIntro || COACH_INTRO_DEFAULT;
  const pre = h('pre', { class: 'coachtxt' });
  const draw = () => { pre.textContent = coachPrompt(intro.value); };
  intro.addEventListener('input', () => { store.settings.coachIntro = intro.value.slice(0, 400); save(); draw(); });
  draw();
  const copy = h('button', { id: 'coachCopy', class: 'btn ghost small', type: 'button' }, icEl('copy', 16), h('span', null, '지시문 복사'));
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pre.textContent); toast('복사했어요. Claude 앱 새 대화에 붙여 넣고 음성으로 대화해 보세요.'); }
    catch (e) { const rg = document.createRange(); rg.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); toast('글을 골라 두었어요. 복사해서 쓰세요.'); }
  });
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '음성 대화 코치 지시문'),
    h('p', { class: 'muted small' }, 'Claude 앱에서 영어회화 전용 대화를 하나 만들고 이 지시문을 처음에 붙여 넣으면, 매일 음성으로 회화 훈련을 이어 갈 수 있어요. 내 소개는 고쳐 써도 돼요.'),
    h('label', { class: 'lbl2', for: 'coachIntro' }, '내 소개'), intro, pre, h('div', { class: 'row' }, copy)));
}
// ── Claude와 자유 대화(아티팩트 판) ──
const TALK_MAX = 12;
function viewTalk(id) {
  const role = roleOf(id);
  if (!role || !canTalk()) { go('role', false); return; }
  const msgs = [];   // { who: 'p'|'u', en }
  let t0 = 0, busy = false, ended = false, gen = 0;
  const el = screen('talk', topBar(role.t, { back: () => history.back() }));
  const clock = h('span', { class: 'talkclock' }, '0:00');
  const chat = h('div', { class: 'chat talkchat' });
  const status = h('p', { class: 'qstatus', role: 'status' });
  const live = h('p', { class: 'live qlive', lang: 'en' });
  const mic = h('button', { id: 'talkMic', class: 'qact', type: 'button', 'aria-label': '누르고 답하기' }, icEl('mic', 30));
  const endBtn = h('button', { id: 'talkEnd', class: 'btn ghost small', type: 'button' }, h('span', null, '대화 마치기'));
  const fb = h('div', { class: 'talkfb' });
  el.append(h('section', { class: 'talkhead' }, h('p', { class: 'note' }, icEl('target', 16), h('span', null, `목표: ${role.goal} · 상대: ${role.whoKo}`)), h('p', { class: 'muted small' }, '상대 말은 귀로 먼저 들어요(글은 눌러서). 못 알아들었으면 “Sorry, could you say that again?”처럼 다시 물어보세요. ', clock)),
    chat, h('div', { class: 'qstage talkctl' }, status, mic, live, h('div', { class: 'row center' }, endBtn)), fb);
  const alive = () => el.isConnected;
  const sec = () => (t0 ? Math.round((performance.now() - t0) / 1000) : 0);
  const tick = setInterval(() => { if (!alive()) { clearInterval(tick); return; } const s = sec(); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
  const setMic = (on, label, fn) => { mic.disabled = !fn; mic.className = 'qact' + (on ? ' on' : fn ? ' ready' : ''); mic.setAttribute('aria-label', label); mic.onclick = fn; };
  const addMsg = (who, en) => { msgs.push({ who, en }); chat.append(bubble(who, en, '', { show: who === 'u' || !!store.settings.talkText, name: who === 'p' ? role.who : '나' })); chat.lastChild.scrollIntoView({ block: 'nearest' }); };
  const input = () => {
    const turns = [{ role: 'user', content: talkRules(role) + '\n\nStart the conversation now with your first line.' }];
    for (const m of msgs) turns.push({ role: m.who === 'p' ? 'assistant' : 'user', content: m.en });
    return turns;
  };
  async function partner() {
    const my = ++gen;
    busy = true; setMic(false, 'Claude가 말할 차례', null); status.textContent = 'Claude가 생각 중…';
    let text = '';
    try { const r = await CL.sample(input(), { modelTier: 'quick', cache: false }); text = String((r && r.text) || '').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim().slice(0, 400); }
    catch (e) {
      busy = false;
      if (!alive() || my !== gen) return;
      const c = e && e.code;
      if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c)) { CL.sampleOff = true; toast('Claude와 대화할 수 없어요. 설정 → ‘Claude 기능 권한’에서 켤 수 있어요.', 6500); go('role', false); return; }
      status.textContent = c === 'rate_limited' ? 'Claude가 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.' : 'Claude가 답하지 못했어요. 다시 눌러 주세요.';
      setMic(false, '다시 시도', () => partner());
      return;
    }
    if (!alive() || my !== gen) return;
    if (!t0) t0 = performance.now();
    busy = false;
    if (!text) { status.textContent = 'Claude가 답하지 못했어요. 다시 눌러 주세요.'; setMic(false, '다시 시도', () => partner()); return; }
    addMsg('p', text);
    status.textContent = '듣는 중…';
    await speak(text);
    if (!alive() || my !== gen || ended) return;
    yourTurn();
  }
  function yourTurn() {
    status.textContent = msgs.filter(m => m.who === 'u').length >= TALK_MAX ? '이제 대화를 마치고 교정을 받아 봐요.' : '내 차례 — 마이크를 누르고 말해요';
    setMic(false, '누르고 답하기', answer);
  }
  function answer() {
    if (busy) return;
    busy = true; setMic(true, '그만 듣기', () => stopListen()); status.textContent = '듣고 있어요 — 말이 끝나면 저절로 멈춰요';
    listen({ maxMs: 30000, waitMs: 9000, onPartial: txt => { live.textContent = txt; } }).then(res => {
      busy = false; live.textContent = '';
      if (!alive() || ended) return;
      const said = (res.alts && res.alts[0]) || '';
      if (!said) { if (res.msg) toast(res.msg, 5000); if (res.off) { toast('음성 입력을 쓸 수 없어 대화를 이어 갈 수 없어요.', 6000); } yourTurn(); return; }
      addMsg('u', tidySent(said, false));
      if (msgs.filter(m => m.who === 'u').length >= TALK_MAX) { finish(); return; }
      partner();
    });
  }
  async function finish() {
    if (ended) return;
    ended = true; gen++;
    stopSpeak(); stopListen();
    const said = msgs.filter(m => m.who === 'u').length;
    setMic(false, '대화 끝', null); mic.hidden = true; endBtn.remove(); status.textContent = said ? 'Claude가 교정을 준비하는 중… (조금 걸려요)' : '';
    if (!said) { fb.append(h('p', { class: 'muted' }, '아직 말한 것이 없어요. 다음엔 한마디라도 해 봐요.')); return; }
    const seconds = sec();
    const conv = msgs.map(m => `${m.who === 'p' ? 'Partner' : 'Learner'}: ${m.en}`).join('\n');
    const prompt = [
      'Here is a spoken role-play conversation between a Korean adult English learner and a partner (the learner\'s lines come from speech recognition, so ignore capitalization and punctuation, and do not count likely mis-hearings of sound-alike words as errors).',
      `Partner's role: ${role.role}. Learner's goal: ${role.aim}.`,
      'Conversation:', conv, '',
      'Give feedback for the learner. Choose the 3 to 5 most important mistakes or unnatural phrases (fewer if there are fewer).',
      'Reply with only this JSON object:',
      '{"task": true, "good": "잘한 점 한두 문장(한국어)", "fixes": [{"said": "the learner\'s exact words", "hint": "스스로 고칠 수 있게 주는 한국어 힌트(고친 문장은 말하지 말 것)", "better": "the natural corrected sentence", "why": "한국어 한 문장 설명"}], "next": "다음 대화에서 써 볼 영어 표현 하나와 뜻"}',
      'task: true if the learner accomplished the goal in English.',
    ].join('\n');
    let v = null, msg = '';
    try { v = await CL.sample.json(prompt, { cache: false }); } catch (e) { msg = e && e.code === 'rate_limited' ? 'Claude가 잠시 쉬어야 해요. 대화 기록만 남겼어요.' : 'Claude가 교정을 주지 못했어요. 대화 기록만 남겼어요.'; }
    if (!alive()) return;
    const fixes = cleanFixes(v && v.fixes), task = !!(v && v.task);
    store.talks.push({ id: 't' + Date.now().toString(36), d: today(), r: role.id, sec: seconds, turns: said, task });
    if (task) { const c = store.roles[role.id] || { n: 0, best: 0 }; store.roles[role.id] = { ...c, free: true, d: today() }; }
    fixes.forEach(f => addFix(f, 'talk'));
    logToday().done = true; bumpStreak(store.streak, today()); markBlock('talk');
    save();
    status.textContent = '';
    fb.append(h('h2', { class: 'sec' }, '대화를 마쳤어요'),
      h('p', { class: 'grade ' + (task ? 'good' : 'near') }, `${Math.floor(seconds / 60)}분 ${seconds % 60}초 · 내가 말한 차례 ${said}번 · ` + (v ? (task ? '목표를 이뤘어요 ✓' : '목표까지 조금 더') : '')),
      v && v.good ? h('p', { class: 'note' }, icEl('check', 16), h('span', null, String(v.good).slice(0, 300))) : '',
      msg ? h('p', { class: 'warn' }, msg) : '',
      fixes.length ? h('h3', { class: 'sub' }, '먼저 스스로 고쳐 보세요') : '', fixes.length ? fixListEl(fixes) : '',
      v && v.next ? h('p', { class: 'muted' }, '다음에 써 볼 표현: ', h('span', { lang: 'en' }, String(v.next).slice(0, 200))) : '',
      fixes.length ? h('p', { class: 'muted small' }, '고친 문장은 ‘교정 및 반복’ 시간에 다시 나와요.') : '',
      h('div', { class: 'row center' }, h('button', { class: 'btn', type: 'button', onclick: () => viewTalk(role.id) }, icEl('retry', 18), h('span', null, '다시 대화')), h('button', { class: 'btn primary', type: 'button', onclick: () => go('role') }, h('span', null, '목록으로'))));
    fb.scrollIntoView({ block: 'start' });
  }
  endBtn.addEventListener('click', finish);
  status.textContent = '상대가 먼저 말을 걸어요…';
  setMic(false, '시작', null);
  partner();
}
