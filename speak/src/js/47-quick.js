// ───────────────────────── 3초 즉문즉답: 질문을 듣고 바로 입을 떼기 ─────────────────────────
// 세션: [시간 버는 표현 준비 운동] → 질문 10개(설정 5~20) → 마침. 질문은 귀로만 듣고, 답한 뒤에 글·뜻·예시 답을 본다.
// 답을 시작하는 방법(qMode): auto 웹 판(질문이 끝나면 마이크가 저절로 열림), dict Claude 판(누르거나 스페이스바 → 바로 말하기),
// self 음성 인식이 없을 때(입을 떼는 순간 누르고 소리 내어 답하기)
const qTarget = () => clamp(store.settings.qsec | 0 || 3, 2, 5) * 1000;
const qCount = () => clamp(store.settings.qn | 0 || 10, 5, 20);
const qMode = () => (CL.dict && !CL.dictOff ? 'dict' : canListen() ? 'auto' : 'self');
const qSec = () => qTarget() / 1000;
function startQuick(o = {}) {
  const ids = (o.ids || planQuick(store.qa, today(), { n: o.n || qCount(), target: qTarget(), group: o.group == null ? null : o.group })).filter(qOf);
  if (!ids.length) { toast('연습할 질문이 없어요.'); return; }
  const warm = o.warm != null ? o.warm : !!store.settings.qwarm;
  newSession('quick', [...(warm ? [{ t: 'qw' }] : []), ...ids.map(id => ({ t: 'qa', q: id })), { t: 'done' }], { label: o.label || '' });
}
// 예시 답이 핵심 패턴으로 시작하면 그 패턴
function patOfText(text) { for (const p of PATTERNS) if (patPrefixLen(p, text)) return p; return null; }

// ── 시간 버는 표현(준비 운동): 줄마다 듣고 따라 말하기 ──
function sayList(items, r) {
  r.it = r.it || {};
  const sum = h('div', { class: 'dots' });
  const drawSum = () => {
    sum.innerHTML = '';
    items.forEach((_, k) => sum.append(h('i', { class: r.it[k] && r.it[k].good ? 'on' : '' })));
    sum.append(h('span', null, `잘 말한 표현 ${Object.values(r.it).filter(x => x.good).length}/${items.length}`));
  };
  const list = h('div', { class: 'saylist' });
  items.forEach((it, k) => {
    const res = h('div', { class: 'sayres', role: 'status' }), sBox = h('div');
    const draw = () => {
      const x = r.it[k];
      sBox.innerHTML = '';
      sBox.append(scoreEl(it.P, { size: 'sm', marks: x && x.marks ? x.marks : null }), h('p', { class: 'ko small' }, it.ko), it.tip ? h('p', { class: 'muted small' }, it.tip) : '');
      res.innerHTML = '';
      if (x) res.append(h('span', { class: x.good ? 'good' : x.score >= 55 ? 'near' : 'bad' }, `${x.score}점 `), h('span', { class: 'muted' }, x.good ? '좋아요' : x.tip || '천천히 듣고 한 번 더'));
    };
    const ctl = h('div', { class: 'sayctl' }, playBtn(() => it.P.text, { text: '', cls: 'ghost round' }));
    if (canListen()) ctl.append(micButton({ small: true, label: '따라 말하기', maxMs: maxMsFor(it.P), onResult: alts => {
      const j = judge(it.P, alts), prev = r.it[k] || {};
      r.it[k] = { score: j.score, good: isGood(j) || !!prev.good, marks: j.words, tip: j.tips[0] ? j.tips[0].text : '' };
      noteSaid(j); draw(); drawSum(); persistSes();
    } }));
    list.append(h('div', { class: 'sayrow' }, sBox, ctl, res));
    draw();
  });
  drawSum();
  return [list, sum];
}
function viewQuickWarm(st, body, foot) {
  const r = stepRes();
  body.append(h('h2', { class: 'ask' }, '시간 버는 표현 — 먼저 입을 떼는 말'),
    h('p', { class: 'muted' }, `처음부터 완벽한 문장을 만들려 하면 말이 늦어져요. 답이 바로 안 떠오르면 이 말로 ${qSec()}초 안에 먼저 시작해요. 빠르게 따라 말해 보세요.`));
  body.append(...sayList(FILLERS.slice(0, FILLER_CORE).map(([m, ko, tip]) => ({ P: parseMarkup(m), ko, tip })), r));
  if (!canListen()) body.append(h('p', { class: 'warn' }, noListenMsg() + ' 듣고 소리 내어 따라 해 보세요.'));
  foot.append(nextBtn(nextLabel()));
}

// ── 시간 고리: 목표 시간(3초)까지 한 바퀴, 넘으면 색이 바뀌고 숫자는 계속 ──
function qRing() {
  const R = 52, C = 2 * Math.PI * R;
  const el = h('div', { class: 'qring', html: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="qr-bg" cx="60" cy="60" r="${R}"/><circle class="qr-fg" cx="60" cy="60" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>` });
  const num = h('div', { class: 'qnum' }, h('b'), h('small'));
  el.append(num);
  const fg = el.querySelector('.qr-fg');
  return {
    el,
    set(ms, target, st) {
      const f = ms == null ? (st === 'slow' ? 1 : 0) : Math.min(1, ms / target);
      fg.setAttribute('stroke-dashoffset', (C * (1 - f)).toFixed(1));
      el.dataset.st = st;
      num.firstChild.textContent = ms == null ? (st === 'slow' ? '–' : '') : fmtSec(ms);
      num.lastChild.textContent = ms == null ? '' : '초';
    },
  };
}
// ── 즉문즉답 한 문장 ──
function viewQuick(st, body, foot) {
  const q = qOf(st.q), r = stepRes(), target = qTarget(), mode = qMode();
  r.tries = r.tries || [];
  const ring = qRing();
  const status = h('p', { class: 'qstatus', role: 'status' });
  const act = h('button', { id: 'qAct', class: 'qact', type: 'button' });
  const live = h('p', { class: 'live qlive', lang: 'en', 'aria-live': 'polite' });
  const qline = h('div', { class: 'qtext' });
  const tools = h('div', { class: 'row center qtools' });
  const res = h('div', { class: 'qres' });
  const stage = h('div', { class: 'qstage' }, ring.el, status, act, live);
  body.append(h('p', { class: 'from' }, QGROUPS[q.g]), stage, qline, tools, res);
  let gen = 0, att = null, raf = 0;
  const alive = () => body.isConnected;
  const startMs = () => (att ? answerStart({ t0: att.t0, open: att.open, speech: att.speech, first: att.first, how: att.how }) : null);
  const showText = () => { qline.innerHTML = ''; qline.append(h('p', { class: 'qq', lang: 'en' }, q.q), h('p', { class: 'ko small' }, q.ko)); };
  if (store.settings.qtext) showText();
  // 숫자·고리: 말소리가 잡히면 그 시간에서 멈춘다
  const tick = () => {
    cancelAnimationFrame(raf);
    const loop = () => {
      if (!att) return;
      if (!alive()) { if (att.listening) stopListen(); att = null; return; }
      const fixed = startMs();
      const ms = fixed != null ? fixed : performance.now() - att.t0;
      ring.set(ms, target, fixed != null ? (fixed <= target ? 'good' : 'slow') : ms <= target ? 'run' : 'late');
      if (fixed == null) raf = requestAnimationFrame(loop);
      else if (att.listening) status.textContent = '말하는 중 — 끝나면 저절로 멈춰요';
    };
    loop();
  };
  const setAct = (icon, label, on, fn) => {
    act.hidden = false; act.innerHTML = ''; act.append(icEl(icon, 30));
    act.setAttribute('aria-label', label); act.className = 'qact' + (on ? ' on' : '');
    act.onclick = fn;
  };
  const toolBtns = () => {
    tools.innerHTML = '';
    tools.append(h('button', { class: 'btn ghost small', type: 'button', onclick: ask }, icEl('retry', 16), h('span', null, '질문 다시 듣기')));
    if (!qline.childNodes.length) tools.append(h('button', { class: 'btn ghost small qpeek', type: 'button', onclick: () => { r.peekNow = true; if (att) att.peek = true; showText(); toolBtns(); } }, icEl('eye', 16), h('span', null, '글 보기')));
  };
  const draw = state => {
    res.innerHTML = '';
    stage.classList.toggle('done', state === 'result');
    if (state === 'idle') {
      status.textContent = r.tries.length ? '한 번 더 — 질문을 듣고 바로 답해요' : `질문을 듣고 ${qSec()}초 안에 답을 시작해요`;
      setAct('play', '질문 듣기', false, ask); tools.innerHTML = ''; ring.set(null, target, 'idle');
    } else if (state === 'asking') {
      status.textContent = '질문을 잘 들어요…';
      setAct('sound', '질문 듣는 중', true, null); tools.innerHTML = ''; live.textContent = '';
    } else if (state === 'wait') {
      status.textContent = mode === 'dict' ? '지금 누르고 바로 답하세요 (스페이스바도 돼요)' : '입을 떼는 순간 누르고, 소리 내어 답하세요';
      setAct('mic', '누르고 답하기', false, begin); act.classList.add('ready'); toolBtns();
    } else if (state === 'listen') {
      status.textContent = '듣고 있어요 — 바로 답하세요';
      setAct('mic', '그만 듣기', true, () => { if (att) att.userStop = true; stopListen(); }); toolBtns();
    } else if (state === 'result') {
      act.hidden = true; tools.innerHTML = ''; live.textContent = '';
    }
  };
  async function ask() {
    const my = ++gen;
    if (att && att.listening) stopListen();
    att = null; cancelAnimationFrame(raf);
    draw('asking');
    ring.set(null, target, 'idle');
    const ok = await speak(q.q, store.settings.rate, 'norm');
    if (my !== gen || !alive()) return;
    if (!ok) { draw('idle'); return; }
    r.asks = (r.asks || 0) + 1;
    att = { my, t0: performance.now(), open: null, speech: null, first: null, how: 'result', peek: !!(store.settings.qtext || r.peekNow), listening: false };
    tick();
    if (mode === 'auto') { draw('listen'); setTimeout(() => { if (att && att.my === my && alive()) begin(); }, 120); }
    else draw('wait');
  }
  // 마이크 열기: Claude 음성 입력은 누른 그 자리에서(기다리지 않고) 시작해야 한다
  function begin() {
    if (!att || att.listening) return;
    const my = att.my;
    att.listening = true;
    att.open = performance.now();
    if (mode === 'self') { att.speech = att.open; att.listening = false; record(startMs(), '', true); return; }
    draw('listen');
    if (mode === 'dict') status.textContent = '듣고 있어요 — 말이 끝나면 저절로 멈춰요';
    listen({
      maxMs: 15000, waitMs: 9000,
      onSpeech: t => { if (att && att.my === my && att.speech == null) att.speech = t; },
      onFirst: t => { if (att && att.my === my && att.first == null) { att.first = t; att.how = mode === 'dict' ? 'dict' : 'result'; } },
      onPartial: txt => { if (att && att.my === my) live.textContent = txt; },
    }).then(res => {
      if (!att || att.my !== my || !alive()) return;
      att.listening = false;
      const heard = (res.alts && res.alts[0]) || '';
      if (!heard && (res.err !== 'no-speech' || att.userStop)) {
        // 멈췄거나(다른 단추·화면 숨김) 마이크 문제: 기록하지 않고 처음으로
        const userStop = att.userStop;
        att = null; cancelAnimationFrame(raf);
        if (res.msg && !userStop && res.err !== 'aborted' && res.err !== 'stopped') toast(res.msg, 6500);
        if (res.off) { setTimeout(refreshView, 60); return; }
        draw('idle');
        return;
      }
      record(heard ? (startMs() != null ? startMs() : Math.round(att.open - att.t0)) : null, heard, false);
    });
  }
  function record(ms, heard, self) {
    cancelAnimationFrame(raf);
    const tr = { ms, heard: heard ? tidySent(heard, false) : '', fill: heard ? fillerOf(heard) : '', words: heard ? answerWords(heard) : 0, peek: !!(att && att.peek), self: !!self };
    const first = !r.tries.length;
    r.tries.push(tr);
    if (first) r.first = ms;
    noteQuickStat(store.qa, logToday(), q.id, ms, target, today(), first);
    att = null;
    save(); persistSes();
    drawResult();
  }
  function drawResult() {
    const tr = r.tries[r.tries.length - 1], good = tr.ms != null && tr.ms <= target;
    draw('result');
    ring.set(tr.ms, target, tr.ms == null ? 'slow' : good ? 'good' : 'slow');
    status.textContent = '';
    const best = r.tries.reduce((a, x) => (x.ms != null && (a == null || x.ms < a) ? x.ms : a), null);
    res.append(h('p', { class: 'qverdict ' + (good ? 'good' : 'near') }, icEl(good ? 'check' : 'clock', 20),
      h('span', null, tr.ms == null ? '답이 들리지 않았어요.' : good ? `${fmtSec(tr.ms)}초 만에 답을 시작했어요 — 목표 ${qSec()}초 안` : `${fmtSec(tr.ms)}초 — 목표보다 ${fmtSec(tr.ms - target)}초 늦었어요`)));
    const notes = h('ul', { class: 'qnotes' });
    if (tr.fill) notes.append(h('li', { class: 'good' }, `시간 버는 표현으로 시작했어요 — “${tr.fill}”`));
    if (tr.fill && tr.words < 2) notes.append(h('li', { class: 'near' }, '표현 뒤에 진짜 답도 한 문장 붙여요.'));
    if (!good && !tr.fill) notes.append(h('li', { class: 'near' }, '완벽한 문장을 기다리지 말고, 막히면 “Well, let me think.”처럼 먼저 입을 떼요.'));
    if (tr.self) notes.append(h('li', { class: 'muted' }, '음성 인식 없이 누른 때로 쟀어요. 소리 내어 끝까지 답해 보세요.'));
    if (tr.peek) notes.append(h('li', { class: 'muted' }, '질문 글을 보고 답했어요. 다음엔 귀로만 들어 봐요.'));
    if (r.tries.length > 1 && best != null) notes.append(h('li', { class: 'muted' }, `${r.tries.length}번 답함 · 가장 빠른 답 ${fmtSec(best)}초`));
    res.append(notes);
    if (tr.heard) res.append(h('p', { class: 'heard' }, '들린 답: ', h('span', { lang: 'en' }, `“${tr.heard}”`)));
    // 질문(이제 보여 줌)과 예시 답
    res.append(h('div', { class: 'qreveal' }, playBtn(() => q.q, { text: '', cls: 'ghost round', label: '질문 듣기' }), h('div', null, h('p', { class: 'qq', lang: 'en' }, q.q), h('p', { class: 'ko small' }, q.ko))));
    res.append(h('h3', { class: 'sub' }, '이렇게 답할 수도 있어요'));
    const exl = h('ul', { class: 'qex' });
    q.a.forEach(([en, ko]) => {
      const P = plainSent(en), out = h('span', { class: 'sayres' }), pat = patOfText(en), fill = fillerOf(en);
      const tags = [fill ? h('span', { class: 'tag' }, '시간 버는 표현') : null, pat ? h('span', { class: 'tag', lang: 'en' }, `패턴 ${pat.p}`) : null].filter(Boolean);
      exl.append(h('li', null, playBtn(() => en, { text: '', cls: 'ghost round', label: '예시 답 듣기' }),
        h('div', null, h('p', { class: 'qa', lang: 'en' }, en), h('p', { class: 'ko small' }, ko), tags.length ? h('p', { class: 'qtags' }, tags) : null, out),
        canListen() ? micButton({ small: true, label: '예시 답 따라 말하기', maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts); noteSaid(j); out.innerHTML = ''; out.append(h('span', { class: isGood(j) ? 'good' : j.score >= 55 ? 'near' : 'bad' }, `${j.score}점 `), h('span', { class: 'muted' }, isGood(j) ? '좋아요' : j.tips[0] ? j.tips[0].text : '천천히 듣고 다시')); } }) : ''));
    });
    res.append(exl);
    // Claude에게 답 봐 달라기(아티팩트)
    const fixBox = h('div');
    if (tr.heard && IN_CLAUDE && CL.sample && !CL.sampleOff) {
      if (tr.fix) fixBox.append(quickFixEl(tr.fix));
      else {
        const fb = h('button', { class: 'btn ghost small fixbtn', type: 'button' }, icEl('pen', 16), h('span', null, 'Claude에게 답 봐 달라기'));
        fb.addEventListener('click', async () => {
          fb.disabled = true; fb.lastChild.textContent = 'Claude가 살펴보는 중…';
          const out = await claudeAnswer(q, tr.heard);
          if (!fb.isConnected) return;
          if (out.fix) { tr.fix = out.fix; persistSes(); fixBox.innerHTML = ''; fixBox.append(quickFixEl(out.fix)); return; }
          fb.disabled = false; fb.lastChild.textContent = 'Claude에게 답 봐 달라기';
          if (out.msg) toast(out.msg, 6000);
          if (out.off) fb.remove();
        });
        fixBox.append(fb);
      }
    }
    res.append(fixBox);
    res.append(h('div', { class: 'row center' }, h('button', { id: 'qAgain', class: 'btn', type: 'button', onclick: ask }, icEl('retry', 18), h('span', null, '다시 답하기'))));
  }
  // 스페이스바·엔터: 기다리는 중이면 답 시작, 처음이면 질문 듣기(단추·입력 칸에 있을 때는 그 단추가 받음)
  const onKey = e => {
    if (!alive()) { document.removeEventListener('keydown', onKey); return; }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.target && e.target.closest && e.target.closest('button, input, textarea, select, a, summary, [contenteditable]')) return;
    if (att && !att.listening && mode !== 'auto') { e.preventDefault(); begin(); }
    else if (!att && !act.hidden && act.onclick === ask) { e.preventDefault(); ask(); }
  };
  document.addEventListener('keydown', onKey);
  foot.append(nextBtn(nextLabel()));
  if (r.tries.length) drawResult();
  else if (!r.autoAsked) { r.autoAsked = true; draw('idle'); setTimeout(() => { if (alive() && !att) ask(); }, 250); }
  else draw('idle');
}
function quickFixEl(f) {
  const box = h('div', { class: 'fixbox', role: 'status' });
  box.append(h('p', { class: 'fixhead ' + (f.ok ? 'good' : 'near') }, f.ok ? 'Claude: 자연스러운 답이에요' : 'Claude: 이렇게 말하면 더 자연스러워요'));
  const P = plainSent(f.better), out = h('div', { class: 'sayres' });
  if (!f.ok) box.append(h('p', { class: 'qa', lang: 'en' }, f.better));
  if (f.why) box.append(h('p', { class: 'fixwhy' }, f.why));
  if (f.ko) box.append(h('p', { class: 'ko small' }, f.ko));
  const row = h('div', { class: 'row wrap' });
  if (!f.ok) row.append(playBtn(() => f.better, { text: '듣기', cls: 'ghost small' }));
  if (!f.ok && canListen()) row.append(micButton({ small: true, label: '따라 말하기', maxMs: maxMsFor(P), onResult: alts => { const j = judge(P, alts); noteSaid(j); out.innerHTML = ''; out.append(h('span', { class: isGood(j) ? 'good' : j.score >= 55 ? 'near' : 'bad' }, `${j.score}점 `), h('span', { class: 'muted' }, isGood(j) ? '좋아요' : j.tips[0] ? j.tips[0].text : '천천히 듣고 다시')); } }));
  box.append(row, out);
  return box;
}
async function claudeAnswer(q, heard) {
  const prompt = [
    'You are an English conversation coach for a Korean adult who is training to start answering questions within three seconds in natural spoken English.',
    `Question the learner heard: "${q.q}"`,
    `The learner's spoken answer (from speech recognition, so ignore capitalization and punctuation, and do not count likely mis-hearings of sound-alike words as errors): "${String(heard).slice(0, 300)}"`,
    'Judge whether it is a natural, relevant spoken answer. Starting with a time-buying phrase such as "Well, let me think" or "That\'s a good question" is good, not an error.',
    '- If it is fine, set ok to true and repeat it as "better" (you may fix only small grammar slips).',
    "- Otherwise set ok to false and give a short, natural spoken answer that keeps the learner's meaning (one or two short sentences).",
    'Reply with only this JSON object:',
    '{"ok": true, "better": "the improved answer, or the same answer", "why": "한국어 한두 문장: 무엇을 왜 고쳤는지, 고칠 것이 없으면 잘된 점 한마디", "ko": "better 문장의 자연스러운 한국어 뜻"}',
  ].join('\n');
  const r = await claudeJSON(prompt);
  if (!r.v) return r;
  const v = r.v, better = v && typeof v.better === 'string' ? v.better.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (!better || !/[a-z]/i.test(better)) return { msg: 'Claude가 답을 주지 못했어요. 한 번 더 눌러 보세요.' };
  const same = better.toLowerCase().replace(/[^a-z0-9' ]/g, '') === String(heard).toLowerCase().replace(/[^a-z0-9' ]/g, '');
  return { fix: { ok: !!v.ok || same, better, why: typeof v.why === 'string' ? v.why.trim().slice(0, 300) : '', ko: typeof v.ko === 'string' ? v.ko.trim().slice(0, 200) : '' } };
}

// ── 마침 ──
function renderQuickDone(s) {
  const t = today(), target = qTarget();
  addTime();
  const qs = s.steps.map((x, i) => [x, s.res[i] || {}]).filter(([x]) => x.t === 'qa');
  const answered = qs.filter(([, r]) => r.tries && r.tries.length);
  const timed = answered.map(([, r]) => r.first).filter(v => v != null);
  const avg = timed.length ? Math.round(timed.reduce((a, b) => a + b, 0) / timed.length) : null;
  const ok = timed.filter(v => v <= target).length;
  const fills = answered.filter(([, r]) => r.tries.some(x => x.fill)).length;
  if (!s.closed) {
    s.closed = true;
    if (answered.length) { logToday().done = true; bumpStreak(store.streak, t); markBlock(blockOf(s)); }
    store.ses = null;
    save();
  }
  const slow = answered.filter(([, r]) => r.first == null || r.first > target).map(([x]) => x.q);
  const stats = h('dl', { class: 'stats' });
  const stat = (k, v) => stats.append(h('div', null, h('dt', null, k), h('dd', null, v)));
  stat('답한 질문', `${answered.length} / ${qs.length}`);
  stat('처음 답 평균', avg == null ? '–' : `${fmtSec(avg)}초`);
  stat(`${qSec()}초 안에 시작`, `${ok} / ${answered.length}`);
  stat('가장 빠른 답', timed.length ? `${fmtSec(Math.min(...timed))}초` : '–');
  stat('시간 버는 표현으로 시작', `${fills}번`);
  stat('연습 시간', fmtMin(s.sec));
  stat('연속 학습', `${streakFromLog(store.log, t)}일`);
  // 질문마다 처음 답까지 걸린 시간(가로 막대, 목표 선)
  const cap = Math.max(target * 2, ...timed, 1);
  const bars = h('ol', { class: 'qbars', 'aria-label': '질문마다 답을 시작하기까지 걸린 시간' }, qs.map(([x, r]) => {
    const q = qOf(x.q), v = r.tries && r.tries.length ? r.first : undefined;
    const w = v == null ? 0 : Math.max(2, Math.round((Math.min(v, cap) / cap) * 100));
    return h('li', null, h('span', { class: 'qbq', lang: 'en' }, q.q),
      h('span', { class: 'qbt' }, h('i', { class: 'qbb', style: `width:${w}%` }), h('i', { class: 'qbm', style: `left:${Math.round((target / cap) * 100)}%` })),
      h('span', { class: 'qbv' }, v === undefined ? '건너뜀' : v == null ? '답 없음' : `${fmtSec(v)}초`));
  }));
  const ratio = answered.length ? ok / answered.length : null;
  const el = screen('done', topBar(s.label ? `즉문즉답 마침 · ${s.label}` : '즉문즉답 마침', { back: () => go('home'), backIcon: 'close', backLabel: '처음 화면' }),
    h('section', { class: 'donebody' },
      h('p', { class: 'cheer' }, ratio == null ? '다음엔 질문을 듣고 바로 입을 떼 봐요.' : ratio >= 0.8 ? `${qSec()}초 안에 척척 — 순발력이 붙고 있어요!` : ratio >= 0.5 ? '좋아요. 느렸던 질문만 한 번 더 하면 빨라져요.' : '처음엔 다 늦어요. 막히면 시간 버는 표현으로 먼저 입을 떼요.'),
      stats,
      h('h3', { class: 'sub' }, `답을 시작하기까지 (세로선 = ${qSec()}초)`), bars),
    h('footer', { class: 'stepfoot col' },
      slow.length ? h('button', { id: 'redoBtn', class: 'btn', type: 'button', onclick: () => startQuick({ ids: slow, warm: false, label: '다시 하기' }) }, icEl('retry', 18), h('span', null, `느렸던 ${slow.length}문장 다시`)) : null,
      h('button', { id: 'quickListBtn', class: 'btn primary wide', type: 'button', onclick: () => go('quick') }, h('span', null, '즉문즉답 화면으로'))));
  el.dataset.kind = s.kind;
}

// ── 날마다 평균 막대(최근 14일, 목표 선) ──
function quickChart(days, target) {
  const W = 320, H = 132, L = 6, Rt = 34, T = 10, B = 20, iw = W - L - Rt, ih = H - T - B;
  const vals = days.map(d => d.avg).filter(v => v != null);
  const ymax = Math.ceil(Math.max(target * 2, ...vals) / 1000) * 1000;
  const y = ms => T + ih - (Math.min(ms, ymax) / ymax) * ih;
  const bw = iw / days.length, w = Math.max(4, bw - 4);
  const parts = [];
  days.forEach((d, i) => {
    const x = L + i * bw + (bw - w) / 2, date = dateOfNo(d.d).slice(5).replace('-', '/'), top = d.avg == null ? null : y(d.avg), base = y(0);
    const tip = d.avg == null ? `${date} · 연습 없음` : `${date} · 평균 ${fmtSec(d.avg)}초 · ${qSec()}초 안 ${d.ok}/${d.n}`;
    if (top == null) parts.push(`<g><title>${tip}</title><rect class="qc-hit" x="${(L + i * bw).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${ih}"/><rect class="qc-none" x="${x.toFixed(1)}" y="${(base - 2).toFixed(1)}" width="${w.toFixed(1)}" height="2" rx="1"/></g>`);
    else {
      const r = Math.min(4, w / 2, base - top), hh = base - top;
      const path = `M${x.toFixed(1)},${base.toFixed(1)}V${(top + r).toFixed(1)}Q${x.toFixed(1)},${top.toFixed(1)} ${(x + r).toFixed(1)},${top.toFixed(1)}H${(x + w - r).toFixed(1)}Q${(x + w).toFixed(1)},${top.toFixed(1)} ${(x + w).toFixed(1)},${(top + r).toFixed(1)}V${base.toFixed(1)}Z`;
      parts.push(`<g><title>${tip}</title><rect class="qc-hit" x="${(L + i * bw).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${ih}"/><path class="qc-bar" d="${hh < 1 ? '' : path}"/></g>`);
    }
    if (i === 0 || i === days.length - 1 || i === Math.floor(days.length / 2)) parts.push(`<text class="qc-x" x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${i === days.length - 1 ? '오늘' : date}</text>`);
  });
  const ty = y(target);
  parts.push(`<line class="qc-base" x1="${L}" x2="${L + iw}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>`);
  parts.push(`<line class="qc-goal" x1="${L}" x2="${L + iw}" y1="${ty.toFixed(1)}" y2="${ty.toFixed(1)}"/><text class="qc-y" x="${L + iw + 4}" y="${(ty + 4).toFixed(1)}">${qSec()}초</text>`);
  parts.push(`<text class="qc-y" x="${L + iw + 4}" y="${(T + 4).toFixed(1)}">${ymax / 1000}초</text>`);
  const s = quickSummary({ ...Object.fromEntries(days.map(d => [d.d, { qn: d.n, qok: d.ok, qms: d.ms }])) }, days[days.length - 1].d, days.length);
  const label = `최근 ${days.length}일 날마다 처음 답을 시작하기까지 평균 시간. 연습한 날 ${days.filter(d => d.n).length}일, 전체 평균 ${fmtSec(s.avg)}초, 목표 ${qSec()}초.`;
  const svg = `<svg class="qchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${parts.join('')}</svg>`;
  const rows = days.filter(d => d.n);
  return h('figure', { class: 'qfig' }, h('div', { html: svg }),
    h('details', { class: 'qtable' }, h('summary', null, '숫자로 보기'),
      h('table', null, h('thead', null, h('tr', null, h('th', null, '날'), h('th', null, '답한 수'), h('th', null, '평균'), h('th', null, `${qSec()}초 안`))),
        h('tbody', null, rows.map(d => h('tr', null, h('td', null, dateOfNo(d.d).slice(5).replace('-', '/')), h('td', null, String(d.n)), h('td', null, `${fmtSec(d.avg)}초`), h('td', null, `${d.ok}`)))))));
}

// ── 즉문즉답 화면 ──
function viewQuickHub() {
  const t = today(), target = qTarget(), sum = quickSummary(store.log, t, 7), days = quickDays(store.log, t, 14);
  const el = screen('quick', topBar('3초 즉문즉답', { back: () => history.back() }));
  el.append(h('section', { class: 'qhead' },
    h('p', { class: 'muted' }, `질문을 듣고 ${qSec()}초 안에 답을 시작하는 연습이에요. 처음부터 완벽한 문장을 만들려 하면 말이 늦어져요 — 막히면 시간 버는 표현으로 먼저 입을 떼요.`),
    sum.n ? h('div', { class: 'qsum' },
      h('div', null, h('p', null, h('b', null, fmtSec(sum.avg)), h('span', null, '초')), h('small', null, '최근 7일 평균 답 시작')),
      h('div', null, h('p', null, h('b', null, String(sum.pct)), h('span', null, '%')), h('small', null, `${qSec()}초 안에 시작 (${sum.ok}/${sum.n})`)))
      : h('p', { class: 'qempty' }, '아직 기록이 없어요. 오늘 첫 즉문즉답부터 해 봐요.'),
    days.some(d => d.n) ? quickChart(days, target) : ''));
  const plan = planQuick(store.qa, t, { n: qCount(), target, rnd: () => 0.5 });
  const fresh = plan.filter(id => !store.qa[id]).length;
  el.append(h('section', { class: 'qstart' },
    h('button', { id: 'quickStart', class: 'btn primary wide big', type: 'button', onclick: () => startQuick() }, h('span', null, `즉문즉답 ${qCount()}문장 시작`)),
    h('p', { class: 'muted center' }, `새 질문 ${fresh}${plan.length - fresh ? ` · 다시 해 볼 질문 ${plan.length - fresh}` : ''} · 약 ${Math.round(plan.length * 0.6 + (store.settings.qwarm ? 1 : 0))}분`),
    h('p', { class: 'muted small center' }, qMode() === 'auto' ? '질문이 끝나면 마이크가 저절로 열려요. 바로 말하면 돼요.' : qMode() === 'dict' ? '질문이 끝나면 마이크를 누르거나 스페이스바를 누르고 바로 말해요. 누르는 시간도 3초에 들어가요.' : '음성 인식이 없어서, 입을 떼는 순간 단추를 눌러 시간을 재요.')));
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '시간 버는 표현'),
    h('p', { class: 'muted small' }, '앞의 다섯 개는 연습마다 준비 운동으로 해요.'),
    h('ul', { class: 'flist' }, FILLERS.map(([m, ko], i) => { const P = parseMarkup(m); return h('li', { class: i < FILLER_CORE ? 'core' : '' }, playBtn(() => P.text, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, scoreEl(P, { size: 'sm' }), h('small', { class: 'muted' }, ko))); }))));
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '질문 묶음'), h('ol', { class: 'course qgroups' }, QGROUPS.map((g, gi) => {
    const qs = QUESTIONS.filter(x => x.g === gi), done = qs.filter(x => store.qa[x.id]);
    const lasts = done.map(x => store.qa[x.id].last).filter(v => v != null);
    const avg = lasts.length ? Math.round(lasts.reduce((a, b) => a + b, 0) / lasts.length) : null;
    return h('li', null, h('button', { type: 'button', class: 'dayrow', dataset: { qg: gi }, onclick: () => startQuick({ group: gi, label: g }) },
      h('span', { class: 'dnum' }, String(gi + 1)),
      h('span', { class: 'dtxt' }, h('b', null, g), h('small', null, `해 본 질문 ${done.length}/${qs.length}${avg != null ? ` · 최근 평균 ${fmtSec(avg)}초` : ''}`)),
      h('span', { class: 'dsc' }, '연습')));
  }))));
}
