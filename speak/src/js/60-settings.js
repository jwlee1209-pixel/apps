// ───────────────────────── 설정: 목소리·빠르기·마이크 시험·학습 방식·화면·기록 옮기기 ─────────────────────────
function seg(name, opts, cur, onPick) {
  return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name }, opts.map(([v, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === cur), class: v === cur ? 'on' : '', dataset: { v: String(v) }, onclick: () => onPick(v) }, label)));
}
function toggleRow(id, label, sub, key) {
  const inp = h('input', { type: 'checkbox', id, checked: !!store.settings[key], onchange: () => { store.settings[key] = inp.checked; save(); } });
  return h('label', { class: 'trow', for: id }, h('span', null, h('b', null, label), sub ? h('small', null, sub) : null), inp);
}
function viewSettings() {
  const S = store.settings;
  const el = screen('settings', topBar('설정', { back: () => history.back() }));
  // 목소리
  const voice = h('section', { class: 'set' }, h('h2', { class: 'sec' }, '목소리'));
  if (CL.tts) {
    const eng = engine();
    voice.append(h('div', { class: 'srow' }, h('span', null, '읽는 목소리'), seg('읽는 목소리', [['claude', 'Claude'], ['dev', '기기']], eng === 'claude' ? 'claude' : 'dev', v => { S.vSrc = v; S.vSet = true; save(); viewSettings(); })));
    if (eng === 'claude') {
      voice.append(h('div', { class: 'srow col' }, h('span', { class: 'lbl2' }, 'Claude 목소리'),
        h('div', { class: 'chips', id: 'clVoices' }, CL_VOICES.map(v => h('button', { type: 'button', class: 'chip vchip' + (clVoice() === v ? ' on' : ''), 'aria-pressed': String(clVoice() === v), dataset: { v }, onclick: () => { S.cvoice = v; S.vSrc = 'claude'; S.vSet = true; save(); viewSettings(); speak('Nice to meet you. How are you doing?'); } }, icEl('sound', 16), h('span', null, CL_NAME[v]))))));
      voice.append(h('p', { class: 'muted small' }, '많이 들으면 Claude 목소리가 잠시 쉬어야 할 때가 있어요. 그때는 기기 목소리로 이어서 들려 드려요. 빠르기는 0.7~1.5배 안에서 적용돼요.'));
    }
  }
  voice.append(h('div', { class: 'srow' }, h('span', null, '억양'), seg('억양', [['us', '미국'], ['gb', '영국']], S.accent, v => { S.accent = v; save(); loadVoices(); viewSettings(); })));
  const devSel = h('select', { id: 'devVoice', 'aria-label': '기기 목소리' });
  const fillDev = () => {
    devSel.innerHTML = '';
    if (!VOX.list.length) devSel.append(h('option', { value: '' }, hasSynth ? '영어 목소리를 찾는 중…' : '이 브라우저는 소리 내기를 지원하지 않아요'));
    devSel.append(h('option', { value: '' }, '자동(가장 자연스러운 목소리)'));
    for (const v of VOX.list) devSel.append(h('option', { value: v.voiceURI, selected: v.voiceURI === S.dvoice }, voiceLabel(v)));
  };
  fillDev();
  const watch = () => { if (!devSel.isConnected) { VOX.watch.delete(watch); return; } fillDev(); };
  VOX.watch.add(watch);
  devSel.onchange = () => { S.dvoice = devSel.value; save(); speak('Nice to meet you. How are you doing?'); };
  voice.append(h('div', { class: 'srow col' }, h('label', { for: 'devVoice' }, '기기 목소리'), devSel));
  const rateLbl = h('output', null, `${S.rate.toFixed(2)}배`), slowLbl = h('output', null, `${S.slow.toFixed(2)}배`);
  voice.append(h('div', { class: 'srow col' }, h('label', { for: 'rate' }, '보통 빠르기 ', rateLbl), h('input', { id: 'rate', type: 'range', min: 0.8, max: 1.2, step: 0.05, value: S.rate, oninput: e => { S.rate = +e.target.value; rateLbl.textContent = `${S.rate.toFixed(2)}배`; save(); }, onchange: () => speak('Could you speak a little slower?') })));
  voice.append(h('div', { class: 'srow col' }, h('label', { for: 'slow' }, '천천히 ', slowLbl), h('input', { id: 'slow', type: 'range', min: 0.5, max: 0.85, step: 0.05, value: S.slow, oninput: e => { S.slow = +e.target.value; slowLbl.textContent = `${S.slow.toFixed(2)}배`; save(); }, onchange: () => speak('Could you speak a little slower?', S.slow, 'slow') })));
  el.append(voice);
  if (!IN_CLAUDE) el.append(gcSection());
  // 마이크 시험
  const test = h('section', { class: 'set' }, h('h2', { class: 'sec' }, '마이크 시험'));
  const P = parseMarkup('*Nice* to *meet*_you.');
  const out = h('div', { class: 'out' });
  test.append(h('p', { class: 'muted' }, canListen() ? `단추를 누르고 “Nice to meet you.”라고 말해 보세요.${CL.dict ? ' 처음 한 번은 Claude가 음성 입력을 허락할지 물어요.' : ''}` : noListenMsg()));
  if (canListen()) test.append(micButton({ hint: '누르고 말하기', maxMs: 6000, onResult: alts => { out.innerHTML = ''; out.append(resultEl(judge(P, alts), P)); } }), out);
  el.append(test);
  if (IN_CLAUDE && CL.perm) el.append(h('section', { class: 'set' }, h('h2', { class: 'sec' }, 'Claude 기능 권한'),
    h('p', { class: 'muted' }, 'Claude 목소리·음성 입력·문장 다듬기(핵심 패턴 ‘내 문장 만들기’)를 이 아티팩트에서 켜고 끌 수 있어요.'),
    h('button', { id: 'permBtn', class: 'btn ghost', type: 'button', onclick: () => { CL.perm.manage().then(async () => { try { const st = await CL.perm.state('dictation'); if (st === 'granted' || (st && st.dictation === 'granted')) CL.dictOff = false; const ss = await CL.perm.state('sample'); if (ss === 'granted' || (ss && ss.sample === 'granted')) CL.sampleOff = false; } catch (e) { /* 무시 */ } viewSettings(); }).catch(() => toast('아티팩트 위쪽의 권한 메뉴에서 바꿀 수 있어요.')); } }, h('span', null, '권한 보기'))));
  // 학습 방식
  const learn = h('section', { class: 'set' }, h('h2', { class: 'sec' }, '학습 방식'));
  learn.append(toggleRow('optWarm', '발음 포인트로 시작', '하루 학습 앞에 그날의 발음 연습(2분)', 'warm'),
    toggleRow('optAuto', '문장이 나오면 먼저 들려주기', '', 'auto'),
    toggleRow('optKo', '따라 말하기에서 우리말 뜻 보기', '', 'ko'),
    toggleRow('optNotes', '발음 도움말 보기', '‘미츄’처럼 이어 말하기·강세 설명', 'notes'));
  const revLbl = h('output', null, `${S.rev}문장`);
  learn.append(h('div', { class: 'srow col' }, h('label', { for: 'rev' }, '하루 복습 최대 ', revLbl), h('input', { id: 'rev', type: 'range', min: 0, max: 30, step: 2, value: S.rev, oninput: e => { S.rev = +e.target.value; revLbl.textContent = `${S.rev}문장`; save(); } })));
  const pnLbl = h('output', null, `${patNew()}개`);
  learn.append(h('div', { class: 'srow col' }, h('label', { for: 'pnew' }, '핵심 패턴: 하루 새 패턴 ', pnLbl), h('input', { id: 'pnew', type: 'range', min: 1, max: 5, step: 1, value: patNew(), oninput: e => { S.pnew = +e.target.value; pnLbl.textContent = `${S.pnew}개`; save(); } })));
  const qnLbl = h('output', null, `${qCount()}문장`), qsLbl = h('output', null, `${qSec()}초`);
  learn.append(h('div', { class: 'srow col' }, h('label', { for: 'qn' }, '즉문즉답: 한 번에 질문 ', qnLbl), h('input', { id: 'qn', type: 'range', min: 5, max: 20, step: 5, value: qCount(), oninput: e => { S.qn = +e.target.value; qnLbl.textContent = `${S.qn}문장`; save(); } })),
    h('div', { class: 'srow col' }, h('label', { for: 'qsec' }, '즉문즉답: 목표 시간 ', qsLbl), h('input', { id: 'qsec', type: 'range', min: 2, max: 5, step: 1, value: qSec(), oninput: e => { S.qsec = +e.target.value; qsLbl.textContent = `${S.qsec}초`; save(); } })),
    toggleRow('optQwarm', '즉문즉답 앞에 시간 버는 표현 준비 운동', 'Well, let me think. 등 다섯 표현 따라 말하기', 'qwarm'),
    toggleRow('optQtext', '즉문즉답 질문 글 먼저 보기', '끄면 귀로만 듣고, 답한 뒤에 글을 보여 줘요', 'qtext'));
  const shLbl = h('output', null, `${shN()}문장`);
  learn.append(h('div', { class: 'srow col' }, h('label', { for: 'shn' }, '쉐도잉: 한 번에 문장 ', shLbl), h('input', { id: 'shn', type: 'range', min: 2, max: 5, step: 1, value: shN(), oninput: e => { S.shn = +e.target.value; shLbl.textContent = `${S.shn}문장`; save(); } })),
    toggleRow('optTalkText', '상황 대화 상대 말 글 먼저 보기', '끄면 귀로 먼저 듣고, 눌러서 글을 봐요', 'talkText'));
  el.append(learn);
  // 화면
  el.append(h('section', { class: 'set' }, h('h2', { class: 'sec' }, '화면'), h('div', { class: 'srow' }, h('span', null, '밝기'), seg('밝기', [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => { S.theme = v; save(); applyTheme(); viewSettings(); }))));
  // 기록
  const file = h('input', { type: 'file', accept: 'application/json,.json', id: 'importFile', class: 'hide', onchange: () => importRecords(file) });
  let wipeArmed = false;
  const wipe = h('button', { id: 'wipeBtn', class: 'btn ghost danger', type: 'button', onclick: () => {
    if (!wipeArmed) { wipeArmed = true; wipe.lastChild.textContent = '한 번 더 누르면 모두 지워요'; setTimeout(() => { if (wipe.isConnected) { wipeArmed = false; wipe.lastChild.textContent = '기록 모두 지우기'; } }, 4000); return; }
    const keep = store.settings, syncTs = store.syncTs;
    store = freshStore({ settings: keep });
    store.syncTs = syncTs;
    save();
    toast('기록을 모두 지웠어요.');
    go('home', false);
  } }, icEl('trash', 18), h('span', null, '기록 모두 지우기'));
  const canExport = !IN_CLAUDE || !!CL.dl;
  el.append(h('section', { class: 'set' }, h('h2', { class: 'sec' }, '기록 옮기기'),
    h('p', { class: 'muted' }, IN_CLAUDE
      ? (DB.state === 'on' ? '기록은 Claude 저장소의 내 칸에 저장돼 PC·휴대폰 어디서 이 아티팩트를 열어도 이어져요. 웹 판에서 내보낸 기록 파일을 가져와 합칠 수도 있어요.' : '지금은 기록이 이 브라우저에만 있어요. 웹 판에서 내보낸 기록 파일을 가져올 수 있어요.')
      : '기록은 이 브라우저에만 있어요. 다른 기기로 옮기려면 내보낸 파일을 그 기기에서 가져오세요(구글 키는 넣지 않아요). Claude 아티팩트 판으로 옮길 때도 이 파일을 써요.'),
    h('div', { class: 'row wrap' },
      canExport ? h('button', { id: 'exportBtn', class: 'btn ghost', type: 'button', onclick: exportRecords }, icEl('save', 18), h('span', null, '내보내기')) : null,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => file.click() }, icEl('load', 18), h('span', null, '가져오기')), file),
    h('div', { class: 'row' }, wipe)));
  el.append(a2hsSettings());
  el.append(h('footer', { class: 'foot' }, h('p', null, `영어 입 트기 v${APP_VER}`)));
}
function exportRecords() {
  const data = JSON.stringify({ app: 'speak', v: 1, at: new Date().toISOString(), store: Object.assign({}, store, { ses: null, syncTs: 0 }) }, null, 1);
  const fname = `영어입트기_기록_${dateOfNo(today())}.json`;
  if (IN_CLAUDE) {
    if (!CL.dl) { toast('이 화면에서는 파일로 내보낼 수 없어요.'); return; }
    CL.dl.save({ filename: fname, data }).then(() => toast('기록 파일을 내려받았어요.')).catch(e => { const c = e && e.code; if (c !== 'declined') toast(c === 'host_unavailable' ? '이 앱에서는 파일을 저장할 수 없어요. 브라우저나 컴퓨터에서 열어 주세요.' : '내보내지 못했어요. 잠시 뒤 다시 해 보세요.'); });
    return;
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: fname });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('기록 파일을 내려받았어요.');
}
function importRecords(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(String(rd.result || ''));
      if (!j || j.app !== 'speak' || !j.store) throw new Error('bad');
      const inc = freshStore(j.store), syncTs = store.syncTs, ses = store.ses;
      store = IN_CLAUDE ? freshStore(mergeStore(store, Object.assign(inc, { ts: 0 }))) : inc;
      store.syncTs = syncTs; store.ses = ses;
      save();
      toast('기록을 가져왔어요.');
      go('home', false);
    } catch (e) { toast('영어 입 트기 기록 파일이 아니에요.'); }
  };
  rd.readAsText(f);
}
// 구글 클라우드 목소리(선택)
function gcSection() {
  const S = store.settings;
  const box = h('section', { class: 'set', id: 'gcSet' }, h('h2', { class: 'sec' }, '구글 클라우드 목소리(선택)'));
  box.append(h('p', { class: 'muted' }, '사람 같은 목소리로 듣고, 원어민 억양 곡선을 내 녹음과 겹쳐 볼 수 있어요. 구글 클라우드 키가 필요해요(매달 무료 사용량이 있어요). 키는 이 브라우저에만 저장해요.'));
  const key = h('input', { id: 'gcKey', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'API 키 붙여 넣기', value: GC.key });
  const status = h('p', { class: 'gcstat', role: 'status' });
  const draw = () => {
    status.textContent = GC.err ? GC.err : GC.ready() ? `연결됨 · 이번 달 ${GC.used().toLocaleString()}자 사용` : GC.key ? '확인이 필요해요' : '';
    status.className = 'gcstat ' + (GC.err ? 'bad' : GC.ready() ? 'good' : '');
  };
  const check = async k => {
    status.textContent = '확인하는 중…'; status.className = 'gcstat';
    try {
      GC.voices = await GC.check(k); GC.key = k; GC.err = ''; GC.hold = 0; GC.keep();
      S.vSrc = 'gc'; save(); toast('구글 목소리를 켰어요.'); viewSettings();
    } catch (e) { status.textContent = (e && e.text) || '확인하지 못했어요.'; status.className = 'gcstat bad'; }
  };
  const other = GC.otherKey();
  box.append(h('div', { class: 'row' }, key, h('button', { id: 'gcCheck', class: 'btn', type: 'button', onclick: () => { const k = key.value.trim(); if (!k) { toast('키를 붙여 넣어 주세요.'); return; } check(k); } }, h('span', null, '확인'))));
  if (other && !GC.key) box.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => check(other) }, h('span', null, '‘나란히 일본어’에 넣은 키 쓰기')));
  box.append(status);
  if (GC.ready()) {
    box.append(h('div', { class: 'srow' }, h('span', null, '쓸 목소리'), seg('목소리 종류', [['dev', '기기'], ['gc', '구글']], S.vSrc, v => { S.vSrc = v; save(); viewSettings(); })));
    const sel = h('select', { id: 'gcVoice', 'aria-label': '구글 목소리' });
    const lang = GC.lang();
    for (const v of GC.voices.filter(x => x.name.startsWith(lang))) sel.append(h('option', { value: v.name, selected: v.name === GC.voice() }, `${v.name.replace(lang + '-', '')}${v.g ? ` (${v.g === 'FEMALE' ? '여' : v.g === 'MALE' ? '남' : '중립'})` : ''}`));
    sel.onchange = () => { S.gvoice = sel.value; save(); speak('Nice to meet you. How are you doing?'); };
    box.append(h('div', { class: 'srow col' }, h('label', { for: 'gcVoice' }, `구글 목소리(${lang === 'en-GB' ? '영국' : '미국'})`), sel));
    box.append(h('div', { class: 'row' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: async () => { await CLIPS.clear(); MODEL_AN.clear(); toast('저장해 둔 소리를 지웠어요.'); } }, h('span', null, '저장한 소리 지우기')),
      h('button', { class: 'btn ghost small danger', type: 'button', onclick: () => { GC.key = ''; GC.voices = []; GC.err = ''; GC.keep(); S.vSrc = 'dev'; save(); viewSettings(); } }, h('span', null, '키 지우기'))));
  }
  box.append(h('details', { class: 'howto' }, h('summary', null, '키 만드는 방법'), h('ol', null,
    h('li', null, 'console.cloud.google.com 에서 프로젝트를 만들고 결제 계정을 연결해요.'),
    h('li', null, '‘Cloud Text-to-Speech API’를 찾아 사용으로 켜요.'),
    h('li', null, 'API 및 서비스 → 사용자 인증 정보 → API 키 만들기.'),
    h('li', null, '키 제한: 웹사이트 제한에 https://jwlee1209-pixel.github.io/* , API 제한에 Cloud Text-to-Speech API.'),
    h('li', null, '키를 복사해 위 칸에 붙여 넣고 ‘확인’.'))));
  draw();
  return box;
}
