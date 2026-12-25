// ───────────────────────── 설정 ─────────────────────────
function seg(name, opts, now, onPick) {
  return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name }, opts.map(([v, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), class: v === now ? 'on' : '', dataset: { v: String(v) }, onclick: () => onPick(v) }, label)));
}
const setRow = (label, sub, ctl) => h('div', { class: 'srow' }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), ctl);
function toggleRow(id, label, sub, key, after) {
  const inp = h('input', { type: 'checkbox', id, checked: !!store.settings[key], onchange: () => { store.settings[key] = inp.checked; save(); if (after) after(inp.checked); } });
  return h('label', { class: 'srow', for: id }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), inp);
}
const linkTo = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const TRY = 'Nice to meet you. Thank you for your time today.';
// 다시 그려도 보던 자리를 지킨다
function redraw() { const y = window.scrollY; viewSettings(); window.scrollTo(0, y); }
const setIt = (k, v, after) => { store.settings[k] = v; save(); if (after) after(); redraw(); };

function viewSettings(focus) {
  const S = store.settings;
  pageOf('settings', '설정', aiSection(), listenSection(), voiceSection(), meSection(),
    h('section', { class: 'set' }, h('h2', null, '화면'),
      setRow('글자 크기', '', seg('글자 크기', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], S.size, v => setIt('size', v, applyLook))),
      setRow('밝기', '', seg('밝기', [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => setIt('theme', v, applyLook)))),
    recordSection(), a2hsSettings(), whereSection(),
    h('p', { class: 'fine foot' }, `영어 통역 v${APP_VER}`));
  if (focus === 'key') { const k = $('#aiKey'); if (k) { k.scrollIntoView({ block: 'center' }); k.focus({ preventScroll: true }); } }
}

// ── 번역과 답 보기 ──
function aiSection() {
  const S = store.settings, box = h('section', { class: 'set', id: 'aiSet' }, h('h2', null, '번역과 답 보기'));
  if (IN_CLAUDE) {
    box.append(h('p', { class: 'muted' }, CL.sample && !CL.sampleOff ? '내 Claude 계정으로 번역하고 답 보기를 만들어요. 따로 넣을 키는 없고, 내 Claude 사용량을 조금 써요.' : CL.sampleOff || (CL.sampleReady ? '이 화면에서는 Claude에게 물을 수 없어요.' : 'Claude에 연결하는 중이에요.')));
    if (CL.perm) box.append(h('div', { class: 'row' }, h('button', { id: 'permBtn', class: 'btn small', type: 'button', onclick: managePerm }, '권한 보기')));
  } else box.append(...keyBox());
  const best = aiMode() === 'best';
  box.append(setRow('방식', best ? (IN_CLAUDE ? '번역을 먼저 빠르게 보여 주고, 답 보기는 더 나은 모델로 만들어요. 답 보기가 몇 초 늦어요.' : '번역을 먼저 보여 주고, 답 보기는 Sonnet이 만들어요. 몇 초 늦고 값이 더 들어요.') + (S.listen === 'flow' ? ' 계속 듣기의 번역은 늘 빠르게 해요.' : '') : '번역과 답 보기를 가장 빨리 만들어요.',
    seg('번역 방식', [['fast', '빠르게'], ['best', '꼼꼼하게']], aiMode(), v => setIt('mode', v))),
    setRow('답 보기 수', '', seg('답 보기 수', [[3, '3개'], [4, '4개'], [5, '5개']], S.nopt, v => setIt('nopt', v))));
  return box;
}
function keyBox() {
  const S = store.settings, key = h('input', { id: 'aiKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', 'aria-label': 'Claude API 키', value: AI.key });
  const stat = h('p', { class: 'stat', id: 'aiStat', role: 'status' });
  const draw = (t, cls) => { stat.textContent = t; stat.className = 'stat ' + (cls || ''); };
  const m = store.use[monthKey()];
  if (AI.err) draw(AI.err, 'bad'); else if (AI.key) draw(`연결됨. 이번 달 ${m ? `${m.n.toLocaleString()}번 묻고 ${costLabel(costOf(m))}` : '아직 쓰지 않았어요'}`, 'good');
  const check = async () => {
    const k = key.value.trim(), bad = keyShape(k);
    if (!k) { draw('키를 붙여 넣어 주세요.', 'bad'); return; }
    if (bad) { draw(bad, 'bad'); return; }
    draw('확인하는 중이에요…');
    btn.disabled = true;
    try { await checkAiKey(k); AI.key = k; AI.err = ''; AI.keep(); T.err = null; toast('Claude를 연결했어요. 이제 통역할 수 있어요.', 3500); redraw(); }
    catch (e) { btn.disabled = false; draw((e && e.text) || '확인하지 못했어요. 다시 해 보세요.', 'bad'); }
  };
  const btn = h('button', { id: 'aiCheck', class: 'btn primary', type: 'button', onclick: check }, '확인');
  key.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
  return [h('p', { class: 'muted' }, 'Claude API 키를 넣으면 번역과 상황에 맞는 답 보기가 나와요. 키는 이 브라우저에만 저장하고 Claude 서버로만 보내요.'),
    h('div', { class: 'keyrow' }, key, btn), stat,
    AI.key ? h('div', { class: 'row' }, h('button', { id: 'aiForget', class: 'btn small ghost danger', type: 'button', onclick: () => { AI.key = ''; AI.err = ''; AI.keep(); toast('이 브라우저에서 키를 지웠어요.'); redraw(); } }, '키 지우기')) : null,
    h('details', { class: 'howto', id: 'aiHow' }, h('summary', null, '키 만드는 방법과 값'), h('ol', null,
      h('li', null, linkTo('https://platform.claude.com/', 'platform.claude.com'), '에 로그인해요.'),
      h('li', null, linkTo('https://platform.claude.com/settings/billing', '결제(Billing)'), '에서 크레딧을 조금 사 두어요. Claude Max·Ultra·Team 요금제라면 claude.ai 설정의 결제에서 매달 주는 API 크레딧을 먼저 받을 수 있어요.'),
      h('li', null, linkTo('https://platform.claude.com/keys/api-keys', 'API keys'), '에서 ‘Create key’를 눌러요. 연결 방법을 먼저 물으면 ‘Somewhere else’를 골라요.'),
      h('li', null, '이름을 쓰고 Linked account는 내 이름(you), Scope는 워크스페이스 하나를 골라요. Organization을 고르면 이 앱에서 쓸 수 없어요.'),
      h('li', null, '키는 한 번만 보여요. 복사해서 위 칸에 붙여 넣고 ‘확인’을 누르세요.')),
      h('p', { class: 'fine' }, '값은 쓴 만큼 나가요. 상대 말 한 번에 ‘빠르게’는 1원 안팎, ‘꼼꼼하게’는 10~20원쯤으로 어림해요(2026년 12월 요금). Claude Console에서 한 달 사용 한도를 정해 두면 안심이에요.')),
    toggleRow('optMt', '키 없이 쓰기(간이 번역)', S.mt ? '키가 없을 때 무료 번역 서버로 번역해요. 답 보기는 기본 문장이에요.' : '무료 번역 서버를 써요. 켜기 전에 안내를 보여 드려요.', 'mt', on => { if (on) { store.settings.mt = false; save(); redraw(); openMt(); } else redraw(); })].filter(Boolean);
}
// 켜기 전에 무엇이 어디로 가는지 알린다
function openMt() {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mtT' },
    h('h2', { id: 'mtT' }, '키 없이 쓰기'),
    h('p', null, '들린 영어 문장이 MyMemory라는 무료 번역 서버로 가요. 이름·금액·계약처럼 남이 보면 안 되는 이야기에는 쓰지 마세요.'),
    h('p', { class: 'muted' }, '번역이 거칠고 하루에 쓸 수 있는 양이 정해져 있어요. 답 보기는 앱에 든 기본 문장이 나와요. 컴퓨터의 크롬·엣지에 번역기가 들어 있으면 그것을 먼저 써요.'),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'mtNo', class: 'btn', type: 'button', onclick: closeDialog }, '쓰지 않기'),
      h('button', { id: 'mtYes', class: 'btn primary', type: 'button', onclick: () => { store.settings.mt = true; save(); warmMt(); closeDialog(); toast('간이 번역을 켰어요.'); refreshView(); } }, '켜기'))));
}

// ── 듣기 ──
function listenSection() {
  const S = store.settings, mic = !!micKind('en');
  return h('section', { class: 'set' }, h('h2', null, '듣기'),
    mic ? null : h('p', { class: 'muted' }, IN_CLAUDE ? (CL.dictReady ? '이 화면에서는 마이크를 쓸 수 없어요. 컴퓨터의 크롬·엣지나 Claude 데스크톱 앱에서 열거나, 휴대폰에서는 웹 판을 쓰세요.' : '마이크를 쓸 수 있는지 알아보는 중이에요.') : '이 브라우저는 음성 인식이 안 돼요. 크롬에서 열어 주세요.'),
    setRow('상대 말 듣기', S.listen === 'flow' ? '단추를 다시 누를 때까지 들으면서 들리는 대로 바로 번역해요. 답 보기는 단추를 눌러 듣기를 끝내면 나와요.' : '말이 1초 반쯤 멈추면 듣기를 끝내고 한꺼번에 번역해요.', seg('상대 말 듣기', [['flow', '계속 듣기'], ['turn', '한마디씩']], S.listen, v => setIt('listen', v))),
    S.listen === 'flow' ? toggleRow('optFlowAsk', '듣는 중에도 답 보기', '상대가 묻거나 말을 멈추면 단추를 누르지 않아도 답 보기를 만들어요.', 'flowAsk') : null,
    IN_CLAUDE ? null : toggleRow('optAuto', '내가 말한 뒤 저절로 다시 듣기', '마이크를 한 번 허락한 뒤부터', 'auto', () => { T.autoOff = false; }),
    setRow('상대 영어', '', seg('상대 영어', [['us', '미국'], ['gb', '영국']], S.accent, v => setIt('accent', v, loadVoices))));
}

// ── 목소리 ──
function voiceSection() {
  const S = store.settings, eng = engine(), box = h('section', { class: 'set', id: 'voiceSet' }, h('h2', null, '영어로 말하는 목소리'));
  const kinds = [CL.tts ? ['claude', 'Claude'] : null, hasSynth ? ['dev', '기기'] : null, !IN_CLAUDE && GC.ready() ? ['gc', '구글'] : null].filter(Boolean);
  const pick = CL.tts && !S.vSet ? 'claude' : S.vSrc;
  if (kinds.length > 1) box.append(setRow('목소리', '', seg('목소리', kinds, pick, v => { S.vSet = true; setIt('vSrc', v); })));
  const play = () => speak(TRY);
  if (eng === 'claude') {
    const sel = h('select', { id: 'clVoice', 'aria-label': 'Claude 목소리' }, CL_VOICES.map(v => h('option', { value: v, selected: v === clVoice() }, CL_NAME[v])));
    sel.onchange = () => { S.cvoice = sel.value; save(); play(); };
    box.append(setRow('고르기', '', sel));
  } else if (pick === 'gc' && GC.ready()) {
    const lang = GC.lang(), sel = h('select', { id: 'gcVoice', 'aria-label': '구글 목소리' }, GC.voices.filter(v => v.name.startsWith(lang)).map(v => h('option', { value: v.name, selected: v.name === GC.voice() }, `${v.name.replace(lang + '-', '')}${v.g === 'FEMALE' ? ' (여)' : v.g === 'MALE' ? ' (남)' : ''}`)));
    sel.onchange = () => { S.gvoice = sel.value; save(); play(); };
    box.append(setRow('고르기', GC.err || (GC.full() ? '이번 달 무료 양을 거의 다 써서 기기 목소리로 말해요.' : `이번 달 ${GC.used().toLocaleString()}자 사용`), sel));
  } else if (hasSynth) {
    const sel = h('select', { id: 'devVoice', 'aria-label': '기기 목소리' });
    const fill = () => sel.replaceChildren(h('option', { value: '' }, VOX.list.length ? '자동(가장 자연스러운 목소리)' : '영어 목소리를 찾는 중'), ...VOX.list.map(v => h('option', { value: v.voiceURI, selected: v.voiceURI === S.dvoice }, voiceLabel(v))));
    fill();
    const watch = () => { if (!sel.isConnected) { VOX.watch.delete(watch); return; } fill(); };
    VOX.watch.add(watch);
    sel.onchange = () => { S.dvoice = sel.value; save(); play(); };
    box.append(setRow('고르기', '', sel));
  }
  const lbl = h('output', null, `${S.rate.toFixed(2)}배`);
  box.append(h('div', { class: 'srow col' }, h('label', { for: 'rate' }, h('b', null, '빠르기 '), lbl), h('input', { id: 'rate', type: 'range', min: 0.7, max: 1.2, step: 0.05, value: S.rate, oninput: e => { S.rate = +e.target.value; lbl.textContent = `${S.rate.toFixed(2)}배`; save(); }, onchange: play })),
    h('div', { class: 'row' }, h('button', { id: 'voiceTry', class: 'btn small', type: 'button', onclick: play }, icEl('sound', 17), '들어 보기')));
  if (!IN_CLAUDE) box.append(gcBox());
  return box;
}
// 구글 클라우드 목소리(선택)
function gcBox() {
  const S = store.settings, other = GC.key ? '' : GC.otherKey(), stat = h('p', { class: 'stat' + (GC.err ? ' bad' : ''), id: 'gcStat', role: 'status' }, GC.err || '');
  const key = h('input', { id: 'gcKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'AIza…', 'aria-label': '구글 API 키', value: GC.key });
  const check = async k => {
    if (!k) { stat.textContent = '키를 붙여 넣어 주세요.'; stat.className = 'stat bad'; return; }
    if (/^sk-ant-/.test(k)) { stat.textContent = 'Claude 키예요. 위 ‘번역과 답 보기’ 칸에 넣어 주세요.'; stat.className = 'stat bad'; return; }
    stat.textContent = '확인하는 중이에요…'; stat.className = 'stat';
    try { GC.voices = await GC.check(k); GC.key = k; GC.err = ''; GC.hold = 0; GC.keep(); S.vSrc = 'gc'; S.vSet = true; save(); toast('구글 목소리를 켰어요.'); redraw(); }
    catch (e) { stat.textContent = (e && e.text) || '확인하지 못했어요.'; stat.className = 'stat bad'; }
  };
  return h('details', { class: 'howto', id: 'gcSet', open: !!GC.err || !!other }, h('summary', null, '구글 클라우드 목소리 쓰기(선택)'),
    h('p', { class: 'muted' }, '사람에 더 가까운 목소리예요. 영어 입 트기에 넣은 구글 키를 그대로 쓸 수 있어요. 말할 영어 문장만 구글로 보내요.'),
    other ? h('div', { class: 'row' }, h('button', { id: 'gcReuse', class: 'btn small', type: 'button', onclick: () => check(other) }, '다른 앱에 넣어 둔 구글 키 쓰기')) : null,
    h('div', { class: 'keyrow' }, key, h('button', { id: 'gcCheck', class: 'btn', type: 'button', onclick: () => check(key.value.trim()) }, '확인')), stat,
    GC.key ? h('div', { class: 'row' }, h('button', { id: 'gcForget', class: 'btn small ghost danger', type: 'button', onclick: () => { GC.key = ''; GC.voices = []; GC.err = ''; GC.keep(); if (S.vSrc === 'gc') S.vSrc = 'dev'; save(); redraw(); } }, '구글 키 지우기')) : null);
}

// ── 내 소개와 용어 ──
function meSection() {
  const S = store.settings;
  const area = (id, key, rows, ph, max) => { const t = h('textarea', { id, rows, maxlength: max, placeholder: ph }); t.value = S[key]; t.addEventListener('input', () => { S[key] = t.value; save(); }); return t; };
  return h('section', { class: 'set' }, h('h2', null, '내 소개와 용어'),
    h('p', { class: 'muted' }, '답 보기를 만들 때 참고해요. 쓰지 않아도 돼요.'),
    h('label', { class: 'lbl', for: 'setMe' }, '내 소개'), area('setMe', 'me', 3, '예: 하는 일, 자주 만나는 사람, 잘 아는 분야', ME_MAX),
    h('label', { class: 'lbl', for: 'setTerms' }, '용어(한 줄에 하나)'), area('setTerms', 'terms', 3, '예: lead time=납기', TERMS_MAX),
    h('p', { class: 'fine' }, '경마장·목장처럼 말과 관련된 상황에서는 1세마, 부마, 조교 같은 낱말을 앱이 알아서 맞춰요.'));
}

// ── 기록 ──
function recordSection() {
  let armed = false;
  const wipe = h('button', { id: 'wipeBtn', class: 'btn small ghost danger', type: 'button', onclick: () => {
    if (!armed) { armed = true; wipe.textContent = '한 번 더 누르면 모두 지워요'; setTimeout(() => { if (wipe.isConnected) { armed = false; wipe.textContent = '대화 모두 지우기'; } }, 4000); return; }
    resetTurn(); store.past = []; store.cur = newConv(store.sit, Date.now()); save(); toast('대화를 모두 지웠어요.'); redraw();
  } }, '대화 모두 지우기');
  return h('section', { class: 'set' }, h('h2', null, '대화 기록'),
    toggleRow('optKeep', '기록 남기기', `끄면 앱을 닫을 때 대화가 사라져요. 켜면 이 브라우저에 ${CONV_MAX}개까지 남아요.`, 'keep'),
    h('div', { class: 'row' }, wipe));
}
function whereSection() {
  return h('section', { class: 'set' }, h('details', { class: 'howto', id: 'where' }, h('summary', null, '내 말과 상대 말이 어디로 가나요'), h('ul', null,
    IN_CLAUDE ? [h('li', null, '소리는 Claude의 음성 입력이 글로 바꿔요. 이 화면은 소리를 받지 않아요.'), h('li', null, '글과 최근 여덟 마디, 내 소개·메모는 번역과 답 보기를 만들려고 Claude로 보내요.')]
      : [h('li', null, '소리는 브라우저의 음성 인식이 맡아요. 크롬은 보통 소리를 구글 서버로 보내 글로 바꿔요.'), h('li', null, '글과 최근 여덟 마디, 내 소개·메모는 번역과 답 보기를 만들려고 Claude로 보내요.'), h('li', null, '간이 번역을 켰을 때만 문장이 MyMemory로, 구글 목소리를 켰을 때만 말할 영어가 구글로 가요.')],
    h('li', null, '대화 기록·키·설정은 이 브라우저에만 있어요.'), h('li', null, '상대에게 통역 앱을 쓴다고 먼저 알려 주세요. ‘통역 앱 안내’를 누르면 앱이 대신 말해요.'))));
}
