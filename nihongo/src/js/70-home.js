// ───────────────────────── 첫 화면·설정·화면 옮기기 ─────────────────────────
let depth = 0;   // 앱 안에서 쌓인 화면 수(뒤로 가기)
function go(name, arg, push = true) {
  if (typeof arg === 'boolean') { push = arg; arg = undefined; }
  hush();
  clearTimeout(SS.timer);
  if (name !== 'session') setKeys(null);
  if (push && name !== 'home') { try { history.pushState({ s: name, a: arg }, ''); depth++; } catch (e) { /* 무시 */ } }
  if (name === 'home') { depth = 0; try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ } }
  render(name, arg);
}
function render(name, arg) {
  if (name === 'home') showHome();
  else if (name === 'session') renderSession();
  else if (name === 'words') showWords();
  else if (name === 'particles') showParticles();
  else if (name === 'particle') showParticle(arg | 0);
  else if (name === 'conj') showConj();
  else if (name === 'sents') showSents();
  else if (name === 'kana') showKana();
  else if (name === 'subs') showSubs();
  else if (name === 'subseg') showSubSeg(arg | 0);
  else if (name === 'live') showLive();
  else if (name === 'livelog') showLiveLog(String(arg));
  else showHome();
  window.scrollTo(0, 0);
}
function goBack() { if (depth > 0) history.back(); else go('home', false); }
window.addEventListener('popstate', e => {
  // 휴대폰 뒤로 가기: 열린 칸이 있으면 닫고, 학습 중이면 그만할지 묻는다
  const bg = $('.sheet-bg');
  if (bg) { bg.remove(); try { history.pushState(e.state, ''); } catch (er) { /* 무시 */ } return; }
  depth = Math.max(0, depth - 1);
  if ($('#session') && SS.ses && !SS.ses.practice && SS.ses.i < SS.ses.steps.length - 1 && SS.ses.n > 0) {
    try { history.pushState({ s: 'session' }, ''); depth++; } catch (er) { /* 무시 */ }
    quitSession();
    return;
  }
  if (LV.on && $('#live')) { try { history.pushState({ s: 'live' }, ''); depth++; } catch (er) { /* 무시 */ } leaveLive(); return; }
  const st = e.state || { s: 'home' };
  if (st.s === 'session' && !SS.ses) { go('home', false); return; }
  render(st.s, st.a);
});

// 오늘의 문장: 배우는 단원 문장 가운데 날마다 하나
function heroSent() {
  const u = Math.min(store.next, UNITS.length - 1), pool = [...UNITS[Math.max(1, u)].sents];
  return pool[dayNo() % pool.length];
}
function showHome() {
  const app = $('#app');
  app.textContent = '';
  const day = dayNo();
  const due = srsDue(store.cards, day).length;
  const done = !!(store.days[day] && store.days[day].done);
  const U = UNITS[store.next];
  const learned = Object.keys(store.cards).length;
  const S = heroSent();
  // 본 단추: 이어서 하기 / 오늘의 학습 / 마침
  let cta;
  if (resumable()) {
    const s = store.ses;
    cta = h('button', { class: 'cta', type: 'button', id: 'btnStart', onclick: () => startSession() },
      h('span', null, h('b', { text: '하던 학습 이어서 하기' }), h('span', { class: 'num', text: `${s.i + 1}/${s.steps.length - 1} 단계 · ${s.unit != null ? `${UNITS[s.unit].no}단원 ${UNITS[s.unit].title}` : '복습'}` })),
      h('span', { class: 'go', html: ic('arrow', 28) }));
  } else if (!done) {
    const parts = [];
    if (due) parts.push(`복습 ${due}개`);
    if (U && !todayUnitDone()) parts.push(`새 단원 ${U.no}. ${U.title}`);
    if (!U) parts.push('모든 단원을 배웠습니다');
    cta = h('button', { class: 'cta', type: 'button', id: 'btnStart', onclick: () => startSession() },
      h('span', null, h('b', { text: '오늘의 학습' }), h('span', { text: parts.join(' · ') + ' · 약 15분' })),
      h('span', { class: 'go', html: ic('arrow', 28) }));
  } else {
    cta = h('div', { class: 'cta cta--done', id: 'btnStart' }, h('span', null, h('b', { text: '오늘 학습을 마쳤습니다' }), h('span', { text: due ? `아직 복습할 낱말 ${due}개` : '내일 다시 만나요' })), h('span', { class: 'go', html: ic('check', 28) }));
  }
  const sub = done && !resumable() ? h('div', { class: 'subrow' },
    due ? h('button', { class: 'btn', type: 'button', id: 'btnReview', text: `복습하기 (${due})`, onclick: () => startSession({ reviewOnly: true }) }) : null,
    U ? h('button', { class: 'btn', type: 'button', id: 'btnMore', text: `다음 단원: ${U.title}`, onclick: () => startSession({ unit: store.next }) }) : null) : null;
  const tile = (id, glyph, title, small, fn, meter, wide) => h('button', { class: 'tile' + (wide ? ' tile--wide' : ''), type: 'button', id, onclick: fn },
    h('span', { class: 'glyph', lang: 'ja', 'aria-hidden': 'true' }, glyph), h('span', null, h('b', { text: title }), h('small', { text: small }), meter != null ? h('span', { class: 'meter' }, h('i', { style: `width:${Math.round(meter * 100)}%` })) : null));
  const kanaGot = Object.values(store.kana).filter(c => c.b >= 2).length;
  app.append(h('section', { class: 'screen', id: 'home' },
    h('header', { class: 'top' }, h('span', { style: 'flex:1' }), h('button', { class: 'iconbtn', type: 'button', 'aria-label': '설정', id: 'btnSettings', onclick: settingsSheet, html: ic('gear') })),
    h('div', { class: 'body' },
      h('div', { class: 'hero' }, h('h1', { text: '나란히 일본어' }), h('p', { class: 'lead' }, '순서는 우리말 그대로,', h('br'), '조사만 바꿔 끼웁니다.'),
        h('div', { class: 'stage' }, nrEl(S, { size: 'hero' }), h('div', { class: 'cap' }, sayBtn(() => saySent(S), { label: '오늘의 문장 듣기' }), h('span', { text: `오늘의 문장 · ${UNITS[S.unit].no}단원` })))),
      cta, sub,
      h('p', { class: 'streak' }, h('span', null, h('b', { class: 'num', text: `${store.streak.last >= day - 1 ? store.streak.n : 0}일` }), ' 이어서'), h('span', null, h('b', { class: 'num', text: String(learned) }), ` / ${WORDS.length} 낱말`), h('span', null, h('b', { class: 'num', text: `${Math.min(store.next, UNITS.length)}` }), ` / ${UNITS.length} 단원`)),
      h('div', { class: 'tiles' },
        tile('tWords', '語', '단어장', `${UNITS.length}단원 · ${WORDS.length}낱말`, () => go('words'), learned / WORDS.length),
        tile('tParticles', [h('span', { class: 'p', text: 'は' }), h('span', { class: 'p', text: 'を' })], '조사', '우리말 조사와 짝 맞추기', () => go('particles')),
        tile('tConj', '書く', '활용', 'ます·ない·て·た', () => go('conj')),
        tile('tSents', '文', '문장', '덩이 차례대로 문장 만들기', () => go('sents')),
        tile('tKana', 'あア', '가나', `${kanaGot}/${KANA_LIST.length * 2}자`, () => go('kana'), kanaGot / (KANA_LIST.length * 2)),
        tile('tSubs', '字幕', '애니 자막', '자막·영상으로 장면 듣기' + (store.saved.length ? ` · 모은 문장 ${store.saved.length}` : ''), () => go('subs')),
        tile('tLive', '聴', '실시간 자막', '뉴스·학술 발표를 들으며 자막 보기', () => go('live'), null, true)),
      h('p', { class: 'foot', text: `나란히 일본어 v${APP_VER} · 기록은 이 브라우저에만 저장됩니다. 소리는 ${GC.on() ? '구글 클라우드 목소리' : '기기의 일본어 목소리'}로 냅니다(설정 → 목소리).` }))));
}

function settingsSheet() {
  sheet('설정', (box, close) => {
    const S = store.settings;
    const set = (k, v, redraw = true) => { S[k] = v; save(); if (k === 'theme') applyTheme(); if (redraw && $('#home')) showHome(); };
    box.append(
      switchRow('한글 발음 보이기', 'がっこう → 각코-', S.yomi, v => set('yomi', v)),
      switchRow('후리가나 보이기', '한자 위에 작은 가나 읽기', S.furi, v => set('furi', v)),
      switchRow('새 낱말 자동으로 읽기', '낱말 카드를 열면 바로 소리', S.auto, v => set('auto', v, false)),
      switchRow('가나도 함께 익히기', '오늘의 학습에 하루 한 묶음', S.kana, v => set('kana', v)),
      h('div', { class: 'field', style: 'margin-top:14px' }, h('span', { class: 'lab', text: '읽는 빠르기' }),
        seg([[0.7, '느리게'], [0.9, '보통'], [1.1, '빠르게']], S.rate, v => { set('rate', v, false); TTS.speak(TEST_LINE); }, '읽는 빠르기')),
      h('div', { class: 'field' }, h('span', { class: 'lab', text: '화면' }), seg([['auto', '기기 따라'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => set('theme', v, false), '화면')));
    const ja = TTS.hasJa();
    box.append(h('div', { class: 'field' }, h('span', { class: 'lab', text: '목소리' }),
      h('p', { class: 'vnow', id: 'voiceNow', text: TTS.nowText() }),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', id: 'btnVoices', onclick: () => { close(); voiceSheet(); } }, h('span', { html: ic('sound', 20) }), '목소리 고르기'),
        h('button', { class: 'btn', type: 'button', text: '소리 시험', onclick: () => TTS.speak(TEST_LINE) })),
      h('p', { class: 'hint', text: GC.on() ? '구글 클라우드의 사람 같은 목소리로 읽습니다. 인터넷이 안 되면 기기 목소리로 읽습니다.'
        : !GC.key && GC.otherKey() ? '‘영어 입 트기’에 넣은 구글 키를 여기서도 쓸 수 있습니다. ‘목소리 고르기 → 구글 클라우드’에서 켜세요.'
        : !TTS.dev ? '이 브라우저는 기기 목소리(음성 합성)를 지원하지 않습니다. ‘목소리 고르기’에서 구글 클라우드 목소리를 쓸 수 있습니다.'
          : ja === false ? '이 기기에서 일본어 목소리를 찾지 못했습니다. ‘목소리 고르기’에서 좋은 목소리 받는 법을 보세요.'
            : ja ? '여러 사람 목소리·더 자연스러운 목소리는 ‘목소리 고르기’에서 고릅니다.' : '일본어 목소리를 찾는 중입니다.' })));
    box.append(h('div', { class: 'field' }, h('span', { class: 'lab', text: '기록' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', id: 'btnExport', onclick: () => { close(); ioSheet(); } }, h('span', { html: ic('save', 20) }), '옮기기'),
        h('button', { class: 'btn', type: 'button', style: 'color:var(--bad)', onclick: async () => {
          if (await ask('배운 기록을 모두 지우고 처음부터 시작할까요?', { ok: '모두 지우기', danger: true })) {
            const keep = store.settings;
            for (const k of Object.keys(store)) delete store[k];
            Object.assign(store, freshStore({ settings: keep }));
            save(); close(); go('home');
          }
        } }, h('span', { html: ic('trash', 20) }), '처음부터')),
      h('p', { class: 'hint', text: '‘옮기기’로 기록을 글로 복사해 다른 기기·다른 판(파일 판 ↔ 웹 판)에 붙여 넣을 수 있습니다.' })));
    box.append(h('button', { class: 'btn btn--primary btn--block', type: 'button', text: '닫기', onclick: close }));
  });
}
// 기록 옮기기: 글로 복사 / 붙여 넣기
function ioSheet() {
  sheet('기록 옮기기', (box, close) => {
    const data = JSON.stringify({ app: 'nihongo', v: 1, cards: store.cards, kana: store.kana, next: store.next, kanaNext: store.kanaNext, units: store.units, days: store.days, streak: store.streak, settings: store.settings, saved: store.saved, subs: store.subs });
    const out = h('textarea', { class: 'io', readonly: true, 'aria-label': '내 기록' });
    out.value = data;
    const inp = h('textarea', { class: 'io', placeholder: '다른 기기에서 복사한 기록을 여기에 붙여 넣으세요', 'aria-label': '가져올 기록' });
    box.append(h('p', { class: 'lead2', style: 'margin:0 0 8px', text: '내 기록(복사해서 다른 곳에 붙여 넣기)' }), out,
      h('div', { class: 'row', style: 'margin:8px 0 18px' }, h('button', { class: 'btn', type: 'button', text: '복사', onclick: async () => {
        try { await navigator.clipboard.writeText(data); toast('복사했습니다.'); } catch (e) { out.select(); toast('글을 길게 눌러 복사하세요.'); }
      } })),
      h('p', { class: 'lead2', style: 'margin:0 0 8px', text: '가져오기(지금 기록을 바꿉니다)' }), inp,
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('button', { class: 'btn', type: 'button', text: '닫기', onclick: close }),
        h('button', { class: 'btn btn--primary', type: 'button', text: '가져오기', onclick: async () => {
          let d;
          try { d = JSON.parse(inp.value); } catch (e) { toast('기록 글이 올바르지 않습니다.'); return; }
          if (!d || d.app !== 'nihongo' || typeof d.cards !== 'object') { toast('나란히 일본어 기록이 아닙니다.'); return; }
          if (!(await ask('지금 기록을 가져온 기록으로 바꿀까요?', { ok: '바꾸기' }))) return;
          const next = freshStore({ settings: Object.assign({}, store.settings, d.settings || {}), cards: d.cards, kana: d.kana, next: d.next, kanaNext: d.kanaNext, units: d.units, days: d.days, streak: d.streak, saved: d.saved, subs: d.subs, kuro: store.kuro });
          for (const k of Object.keys(store)) delete store[k];
          Object.assign(store, next);
          save(); applyTheme(); close(); go('home'); toast('기록을 가져왔습니다.');
        } })));
  });
}
