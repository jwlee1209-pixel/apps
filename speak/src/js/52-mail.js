// ───────────────────────── 이메일로 말하기: 실제 업무 이메일을 스피킹 교재로 ─────────────────────────
// ① 이메일을 읽고 핵심 파악 → ② 답장을 쓰기 전에 전화라고 생각하고 1분 동안 영어로 말하기 → ③ 교정 → ④ 상대가 물을 만한 질문 5개에 답하기 → ⑤ 다음 날 다시 말하기
// 이메일 글은 이 화면에만 있고 저장하지 않는다(Claude에게 보낼 때만 그 글이 간다). ‘다음 날 다시 말하기’에는 핵심과 고친 답만 남긴다
function viewMail() {
  const el = screen('mail', topBar('이메일로 말하기', { back: () => history.back() }));
  const st = { mail: '', sum: null, said: '', better: '', qs: [] };
  el.append(h('section', { class: 'qhead' }, h('p', { class: 'muted' }, '실제로 받은 영문 이메일로 말하기를 연습해요. 답장을 쓰기 전에 영어로 먼저 말해 보면, 실제로 쓸 표현을 그대로 익힐 수 있어요. 이메일은 이 화면에만 있고 저장하지 않아요.')));
  const box = h('textarea', { id: 'mailText', rows: 7, lang: 'en', placeholder: '받은 영문 이메일을 붙여 넣으세요', 'aria-label': '받은 이메일' });
  const s1 = h('section', { class: 'mailstep' }, h('h2', { class: 'sec' }, '① 이메일 읽고 핵심 파악'), box);
  const sumBox = h('div', { class: 'mailsum' });
  const s2 = h('section', { class: 'mailstep' }, h('h2', { class: 'sec' }, '② 영어로 먼저 답해 보기(1분)'), h('p', { class: 'muted small' }, '전화로 답한다고 생각하고 말해요. 막히면 시간 버는 표현으로 이어 가요.'));
  const s3 = h('section', { class: 'mailstep' });
  const s4 = h('section', { class: 'mailstep' });
  const s5 = h('section', { class: 'mailstep' });
  el.append(s1, s2, s3, s4, s5);
  const alive = () => el.isConnected;
  const mailText = () => box.value.replace(/\r/g, '').trim().slice(0, 4000);
  if (canTalk()) {
    const sb = h('button', { id: 'mailSum', class: 'btn ghost small fixbtn', type: 'button' }, icEl('pen', 16), h('span', null, 'Claude에게 핵심 정리'));
    sb.addEventListener('click', async () => {
      const m = mailText();
      if (m.length < 20) { toast('이메일을 먼저 붙여 넣어 주세요.'); return; }
      sb.disabled = true; sb.lastChild.textContent = 'Claude가 읽는 중…';
      const r = await claudeJSON([
        'A Korean adult will practice speaking a reply to this work email out loud before writing it. Help them prepare.',
        'Email:', '"""', m, '"""',
        'Reply with only this JSON object:',
        '{"summary": ["핵심 내용 한국어로 2~4개"], "points": ["답장에 담을 내용 한국어로 2~3개"], "phrases": [{"en": "a useful English phrase for the spoken reply", "ko": "뜻"}]}',
        'Give 3 to 5 phrases.',
      ].join('\n'));
      if (!alive()) return;
      sb.disabled = false; sb.lastChild.textContent = 'Claude에게 핵심 정리';
      if (!r.v) { if (r.msg) toast(r.msg, 6000); if (r.off) sb.remove(); return; }
      const v = r.v, arr = x => (Array.isArray(x) ? x : []).map(y => String(y)).slice(0, 5);
      st.sum = { summary: arr(v.summary), points: arr(v.points), phrases: (Array.isArray(v.phrases) ? v.phrases : []).filter(p => p && p.en).slice(0, 5).map(p => ({ en: String(p.en).slice(0, 200), ko: String(p.ko || '').slice(0, 100) })) };
      sumBox.innerHTML = '';
      sumBox.append(h('h3', { class: 'sub' }, '핵심'), h('ul', { class: 'qnotes left' }, st.sum.summary.map(x => h('li', null, x))),
        st.sum.points.length ? h('h3', { class: 'sub' }, '답장에 담을 것') : '', st.sum.points.length ? h('ul', { class: 'qnotes left' }, st.sum.points.map(x => h('li', null, x))) : '',
        st.sum.phrases.length ? h('h3', { class: 'sub' }, '쓸 만한 표현') : '',
        st.sum.phrases.length ? h('ul', { class: 'qex' }, st.sum.phrases.map(p => h('li', null, playBtn(() => p.en, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, h('p', { class: 'qa', lang: 'en' }, p.en), h('p', { class: 'ko small' }, p.ko))))) : '');
    });
    s1.append(h('div', { class: 'row' }, sb));
  } else s1.append(h('p', { class: 'muted small' }, '핵심을 우리말로 짧게 떠올려 본 뒤 ②로 가요.'));
  s1.append(sumBox);
  // ② 1분 말하기
  const clock = h('p', { class: 'fluclock small' }, '1:00'), live = h('p', { class: 'flulive', lang: 'en' }), saidBox = h('div');
  let ctl = null, timer = 0, t0 = 0;
  const go1 = h('button', { id: 'mailSpeak', class: 'btn primary', type: 'button' }, icEl('mic', 18), h('span', null, '1분 말하기 시작'));
  const stopB = h('button', { id: 'mailStop', class: 'btn ghost small', type: 'button', hidden: true }, h('span', null, '끝내기'));
  const finish = async () => {
    clearInterval(timer); stopB.hidden = true; go1.hidden = false; go1.lastChild.textContent = '다시 말하기';
    const r = ctl ? await ctl.stop() : { text: '' };
    ctl = null;
    if (!alive()) return;
    st.said = tidySent(r.text || '', false);
    live.textContent = '';
    saidBox.innerHTML = '';
    if (!st.said) { saidBox.append(h('p', { class: 'warn' }, '들린 말이 없어요. 마이크를 누르고 바로 말해 보세요.')); return; }
    saidBox.append(h('p', { class: 'heard' }, '내 답: ', h('span', { lang: 'en' }, `“${st.said}”`)));
    drawFix();
  };
  go1.addEventListener('click', () => {
    if (!canListen()) { toast(noListenMsg(), 6000); return; }
    go1.hidden = true; stopB.hidden = false; saidBox.innerHTML = '';
    ctl = listenLong({ onText: txt => { live.textContent = txt.slice(-220); } });
    t0 = performance.now();
    timer = setInterval(() => { if (!alive()) { clearInterval(timer); if (ctl) ctl.stop(); return; } const left = Math.max(0, 60 - Math.floor((performance.now() - t0) / 1000)); clock.textContent = fmtClock(left); if (!left) finish(); }, 250);
  });
  stopB.addEventListener('click', finish);
  s2.append(clock, live, h('div', { class: 'row center' }, go1, stopB), saidBox);
  // ③ 교정, ④ 추가 질문, ⑤ 다음 날 다시 말하기
  function drawFix() {
    s3.innerHTML = ''; s4.innerHTML = ''; s5.innerHTML = '';
    if (canTalk()) {
      s3.append(h('h2', { class: 'sec' }, '③ 자연스러운 영어로 교정'));
      const fb = h('button', { id: 'mailFix', class: 'btn fixbtn', type: 'button' }, icEl('pen', 18), h('span', null, 'Claude에게 교정 받기'));
      fb.addEventListener('click', async () => {
        fb.disabled = true; fb.lastChild.textContent = 'Claude가 살펴보는 중…';
        const r = await claudeJSON([
          'A Korean adult practiced replying to a work email out loud, as if on the phone. Their spoken reply came from speech recognition (ignore capitalization and punctuation, and do not count likely mis-hearings as errors).',
          'Email they received:', '"""', mailText() || '(not given)', '"""', `Their spoken reply: "${st.said.slice(0, 2000)}"`, '',
          'Choose the 3 to 5 most important mistakes or unnatural phrases (fewer if there are fewer), and write a natural spoken version of their reply (keep their meaning, about 60 to 100 words).',
          'Reply with only this JSON object:',
          '{"fixes": [{"said": "their exact words", "hint": "스스로 고칠 수 있게 주는 한국어 힌트(고친 문장은 말하지 말 것)", "better": "the natural corrected sentence", "why": "한국어 한 문장 설명"}], "better": "the natural spoken reply", "ko": "그 답의 한국어 뜻 한두 문장"}',
        ].join('\n'));
        if (!alive()) return;
        if (!r.v) { fb.disabled = false; fb.lastChild.textContent = 'Claude에게 교정 받기'; if (r.msg) toast(r.msg, 6000); if (r.off) fb.remove(); return; }
        const fixes = cleanFixes(r.v.fixes);
        fixes.forEach(f => addFix(f, 'mail'));
        st.better = typeof r.v.better === 'string' ? r.v.better.replace(/\s+/g, ' ').trim().slice(0, 1200) : '';
        st.betterKo = typeof r.v.ko === 'string' ? r.v.ko.trim().slice(0, 300) : '';
        save();
        fb.remove();
        if (fixes.length) s3.append(h('h3', { class: 'sub' }, '먼저 스스로 고쳐 보세요'), fixListEl(fixes));
        if (st.better) {
          const P = plainSent(st.better), out = h('div', { class: 'sayres' });
          s3.append(h('h3', { class: 'sub' }, '자연스러운 답'), h('p', { class: 'flutext', lang: 'en' }, st.better), st.betterKo ? h('p', { class: 'ko small' }, st.betterKo) : '',
            h('div', { class: 'row wrap' }, playBtn(() => st.better, { text: '듣기', cls: 'ghost small' }), canListen() ? micButton({ small: true, label: '따라 말하기', maxMs: 30000, onResult: alts => { const j = judge(P, alts); noteSaid(j); out.innerHTML = ''; out.append(...scoreSpan(j)); } }) : null), out);
        }
        drawQs();
        drawSave();
      });
      s3.append(fb);
    } else drawSave();
  }
  function drawQs() {
    s4.innerHTML = '';
    s4.append(h('h2', { class: 'sec' }, '④ 상대가 물을 만한 질문 5개'));
    const qb = h('button', { id: 'mailQs', class: 'btn ghost small fixbtn', type: 'button' }, icEl('pen', 16), h('span', null, 'Claude에게 질문 받기'));
    qb.addEventListener('click', async () => {
      qb.disabled = true; qb.lastChild.textContent = 'Claude가 질문을 만드는 중…';
      const r = await claudeJSON([
        'Based on this work email and the learner\'s reply, write 5 follow-up questions the other person might ask on the phone. Keep them short and natural.',
        'Email:', '"""', mailText() || '(not given)', '"""', `Learner's reply: "${(st.better || st.said).slice(0, 1500)}"`,
        'Reply with only this JSON array: [{"q": "question in English", "ko": "한국어 뜻"}]',
      ].join('\n'));
      if (!alive()) return;
      if (!r.v || !Array.isArray(r.v)) { qb.disabled = false; qb.lastChild.textContent = 'Claude에게 질문 받기'; if (r.msg) toast(r.msg, 6000); return; }
      st.qs = r.v.filter(x => x && x.q).slice(0, 5).map(x => ({ q: String(x.q).slice(0, 200), ko: String(x.ko || '').slice(0, 120) }));
      qb.remove();
      s4.append(h('ol', { class: 'qex mailqs' }, st.qs.map(x => {
        const out = h('div', { class: 'sayres' });
        return h('li', null, playBtn(() => x.q, { text: '', cls: 'ghost round', label: '질문 듣기' }), h('div', null, h('p', { class: 'qa', lang: 'en' }, x.q), h('p', { class: 'ko small' }, x.ko), out),
          canListen() ? micButton({ small: true, label: '답하기', maxMs: 20000, onResult: async alts => {
            const said = alts[0] || ''; out.innerHTML = '';
            if (!said) return;
            out.append(h('p', { class: 'heard' }, h('span', { lang: 'en' }, `“${tidySent(said, false)}”`)));
            const res = await claudeAnswer({ q: x.q }, said);
            if (res.fix) out.append(quickFixEl(res.fix));
          } }) : null);
      })));
    });
    s4.append(qb);
  }
  function drawSave() {
    s5.innerHTML = '';
    s5.append(h('h2', { class: 'sec' }, '⑤ 다음 날 다시 말하기'), h('p', { class: 'muted small' }, '내일 ‘교정 및 반복’ 시간에 이 답을 다시 말해요.'));
    const b = h('button', { id: 'mailSave', class: 'btn', type: 'button' }, icEl('save', 18), h('span', null, '내일 다시 말하기에 넣기'));
    b.addEventListener('click', () => {
      const en = st.better || st.said;
      if (!en) { toast('먼저 ②에서 답을 말해 주세요.'); return; }
      const hint = st.sum && st.sum.summary.length ? `이메일 핵심: ${st.sum.summary.join(' / ')}`.slice(0, 300) : '어제 이메일에 했던 답을 다시 말해 보세요.';
      addFix({ said: st.said, better: en, hint, ko: st.betterKo || '' }, 'mail');
      save();
      b.disabled = true; b.lastChild.textContent = '넣었어요';
      toast('내일 ‘교정 및 반복’에서 다시 말해요.');
    });
    s5.append(b);
  }
}
