// ───────────────────────── 설정 ─────────────────────────
// 첫 화면은 이름과 지금 값만 보이는 목록이고, 누르면 그것만 든 화면이 열린다
const setRow = (label, sub, ctl) => h('div', { class: 'srow' }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), ctl);
function toggleRow(id, label, sub, key, after) {
  const inp = h('input', { type: 'checkbox', id, checked: !!store.settings[key], onchange: () => { store.settings[key] = inp.checked; save(); if (after) after(inp.checked); } });
  return h('label', { class: 'srow', for: id }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), inp);
}
const setIt = (k, v, after) => { store.settings[k] = v; save(); if (after) after(); redraw(); };
const earNow = () => (micKind() === 'own' ? '이 기기 안에서' : micKind() === 'sr' ? '브라우저로' : earBusy() ? kitWord() : ownCan() ? '인식기를 아직 받지 않음' : SR_CLASS ? '아직 고르지 않음' : '이 브라우저에서는 안 돼요');
const TONE_NAME = { yo: '해요체', ni: '합니다체' };
const SETS = [
  [{ id: 'ai', name: 'Claude 연결', body: () => aiSection(), now: () => (AI.key ? (AI.err ? '확인이 필요해요' : aiAway() ? '지금 있는 곳에서는 쓸 수 없음' : `연결됨, ${store.settings.mode === 'best' ? '꼼꼼하게' : '빠르게'}`) : '연결 안 됨') },
    { id: 'hear', name: '듣기', body: () => hearSection(), now: () => `${earNow()}${store.settings.flow ? ', 이어 듣기' : ''}` },
    { id: 'me', name: '내 말투', body: () => meSection(), now: () => TONE_NAME[store.settings.tone] },
    { id: 'look', name: '화면', body: () => lookSection(), now: () => `글자 ${{ m: '보통', l: '크게', xl: '아주 크게' }[store.settings.size]}, ${{ auto: '밝기 자동', light: '밝게', dark: '어둡게' }[store.settings.theme]}` },
    { id: 'voice', name: '연습 상대의 목소리', body: () => voiceSection(), now: () => (koVoice() ? voiceName(koVoice()) : '없음') }],
  [{ id: 'where', name: '내 말이 어디로 가나요', body: () => whereSection(), now: () => '' }, { id: 'phone', name: '휴대폰에 앱으로 설치', body: () => a2hsSettings(), now: () => (isStandalone() && A2ENV.mobile ? '설치됨' : '') }, { id: 'reset', name: '지우기', body: () => resetSection(), now: () => '' }],
];
// arg 열 칸의 이름, 'key' 는 Claude 칸을 열고 키 넣는 자리로
function viewSettings(arg, again) {
  const one = SETS.flat().find(x => x.id === (arg === 'key' ? 'ai' : arg));
  if (one) pageOf('settings', one.name, h('div', { class: 'set', id: 'set-' + one.id }, one.body()));
  else pageOf('settings', '설정', SETS.map(g => h('div', { class: 'setlist' }, g.map(x => h('button', { class: 'setrow', type: 'button', dataset: { set: x.id }, onclick: () => go('settings', true, x.id) }, h('b', null, x.name), h('small', null, x.now()), icEl('next', 18))))), h('p', { class: 'fine foot1' }, `마음 통역 v${APP_VER}`));
  paintKitSet();
  if (!EAR.st) kitCheck().then(() => { if (VIEW === 'settings') redraw(); });
  if (arg === 'key' && !again) { const k = $('#aiKey'); if (k) k.focus(); }
}
// 다시 그려도 보던 자리를 지킨다
function redraw() { const y = window.scrollY; viewSettings(VIEW_ARG, true); window.scrollTo(0, y); }

// ── Claude 연결 ──
function aiSection() {
  const S = store.settings, other = AI.key ? null : AI.otherKey(), key = h('input', { id: 'aiKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', 'aria-label': 'Claude API 키' }), stat = h('p', { class: 'stat', id: 'aiStat', role: 'status' }), m = store.use[monthKey()];
  const draw = (t, cls) => { stat.textContent = t; stat.className = 'stat ' + (cls || ''); };
  if (AI.err) draw(AI.err, 'bad'); else if (AI.key) draw(`연결됐어요. 이번 달 ${m ? `${m.n.toLocaleString()}번 묻고 ${costLabel(costOf(m))}` : '아직 쓰지 않았어요'}.`, 'good');
  const check = async given => {
    const k = given || key.value.trim(), bad = keyShape(k);
    if (!k || bad) { draw(k ? bad : '키를 붙여 넣어 주세요.', 'bad'); return; }
    draw('확인하는 중이에요.'); go1.disabled = true;
    try { const r = await useKey(k); store.seen.key = 1; save(); toast(r ? '지금 있는 곳에서는 Claude를 쓸 수 없어요. 키는 넣어 두었어요.' : KEY_ON, 4000); redraw(); } catch (e) { go1.disabled = false; draw((e && e.text) || '확인하지 못했어요. 다시 해 보세요.', 'bad'); }
  };
  const go1 = btn('aiCheck', '확인', () => check(), 'primary');
  key.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
  return [h('p', { class: 'muted' }, 'Claude API 키를 넣으면 상대가 방금 한 말에 꼭 맞춘 답, 적은 그대로 바꾼 속마음, 자유롭게 주고받는 연습이 돼요. 넣지 않아도 앱에 든 말로 쓸 수 있어요. 키는 이 브라우저에만 저장하고 Claude 서버로만 보내요.'),
    other ? h('div', { class: 'row' }, btn('aiReuse', `‘${other.from}’에 넣은 키 가져오기`, () => check(other.key), 'primary')) : null,
    h('div', { class: 'keyrow' }, key, go1), stat,
    AI.key ? h('div', { class: 'row' }, aiAway() ? btn('aiBack', 'Claude 다시 써 보기', () => { AI.away = AI.nap = 0; AI.keep(); redraw(); }) : null, btn('aiForget', '키 지우기', () => { AI.key = AI.err = ''; AI.keep(); toast('이 브라우저에서 키를 지웠어요.'); redraw(); }, 'ghost danger')) : null,
    AI.key ? setRow('방식', S.mode === 'best' ? 'Sonnet이 만들어요. 말이 더 자연스럽지만 몇 초 늦어요.' : 'Haiku가 만들어요. 대화를 따라가기에 가장 빨라요.', seg('답 만드는 방식', [['fast', '빠르게'], ['best', '꼼꼼하게']], S.mode, v => setIt('mode', v))) : null,
    AI.key ? setRow('답 보기 수', '', seg('답 보기 수', [[3, '3개'], [4, '4개'], [5, '5개']], S.nopt, v => setIt('nopt', v))) : null,
    h('details', { class: 'howto', id: 'aiHow' }, h('summary', null, '키 만드는 방법과 값'), h('ol', null,
      h('li', null, linkTo('https://platform.claude.com/', 'platform.claude.com'), '에 로그인해요.'),
      h('li', null, linkTo('https://platform.claude.com/settings/billing', '결제(Billing)'), '에서 크레딧을 조금 사 두어요. Claude Max·Ultra·Team 요금제라면 claude.ai 설정의 결제에서 매달 주는 API 크레딧을 먼저 받을 수 있어요.'),
      h('li', null, linkTo('https://platform.claude.com/keys/api-keys', 'API keys'), '에서 ‘Create key’를 눌러요. 연결 방법을 먼저 물으면 ‘Somewhere else’를 골라요.'),
      h('li', null, '이름을 쓰고 Linked account는 내 이름(you), Scope는 워크스페이스 하나를 골라요. Organization을 고르면 이 앱에서 쓸 수 없어요.'),
      h('li', null, '키는 한 번만 보여요. 복사해서 위 칸에 붙여 넣고 ‘확인’을 누르세요.')),
    h('p', { class: 'fine' }, '값은 쓴 만큼 나가요. 답 보기 한 번에 ‘빠르게’는 1원 안쪽, ‘꼼꼼하게’는 10~20원쯤으로 어림해요(2026년 12월 요금). Claude Console에서 한 달 사용 한도를 정해 두면 안심이에요.'))];
}
// ── 듣기 ──
function hearSection() {
  const S = store.settings, both = ownCan() && !!SR_CLASS;
  return [micKind() || ownCan() ? null : h('p', { class: 'muted' }, '이 브라우저는 음성 인식이 안 돼요. 휴대폰의 크롬에서 웹 주소로 열어 주세요.'),
    both ? setRow('무엇으로 듣나요', S.eng === 'web' ? `들은 소리가 ${A2ENV.ios ? '애플' : '구글'} 서버로 가서 글로 바뀌어요. 휴대폰에서는 듣기 시작할 때 소리가 날 수 있어요.` : '소리가 이 기기 밖으로 나가지 않고, 듣기 시작할 때 소리도 나지 않아요.', seg('무엇으로 듣나요', [['own', '이 기기 안에서'], ['web', '브라우저로']], S.eng === 'web' ? 'web' : 'own', v => setIt('eng', v))) : null,
    ownCan() ? h('div', { id: 'kitSet' }) : null,
    toggleRow('optFlow', '이어 듣기', '단추를 다시 누를 때까지 계속 듣고, 말이 멈출 때마다 답 보기를 보여 드려요. 내 목소리도 함께 들려서, 화면의 말과 비슷하면 내가 한 말로 보아요.', 'flow'),
    toggleRow('optBuzz', '답이 나오면 살짝 떨림', '화면을 보고 있지 않아도 손으로 알 수 있어요. 소리는 나지 않아요.', 'buzz', on => { if (on) buzz(); }),
    h('p', { class: 'fine' }, '내가 함께하는 대화에서만 쓰세요. 내가 끼지 않은 이야기를 기계로 듣거나 녹음하는 것은 통신비밀보호법으로 금지돼 있어요.')].filter(Boolean);
}
function paintKitSet() {
  const box = $('#kitSet');
  if (!box) return;
  const st = EAR.st, died = !!store.earDied, get1 = t => btn('kitGo', t, () => { kitGet(); redraw(); }, 'primary', 'get');
  const word = died ? ['지난번에 인식기를 켜다가 앱이 꺼졌어요. 이 기기의 기억 자리가 모자랄 수 있어요. 또 꺼지면 ‘브라우저로’를 고르세요.', get1('다시 켜 보기')]
    : st === 'need' ? [`우리말 인식기를 아직 받지 않았어요. ${mb(EAR.miss)}MB라 와이파이에서 받는 것이 좋아요.`, get1('받기')]
      : st === 'load' ? [kitWord()] : st === 'bad' ? [`받거나 켜지 못했어요(${EAR.err}).`, get1('다시 해 보기')]
        : ['have', 'boot', 'ok'].includes(st) ? ['우리말 인식기를 받아 두었어요. 인터넷이 없어도 들을 수 있어요.', btn('kitDel', '받은 것 지우기', () => askFirst('인식기를 지울까요?', '다시 쓰려면 81MB를 또 받아야 해요. 다른 통역 앱이 받아 둔 것은 지우지 않아요.', '지우기', () => kitErase().then(() => { toast('지웠어요.'); redraw(); })), 'ghost')] : ['확인하는 중이에요.'];
  box.replaceChildren(h('p', { class: 'stat' }, word[0]), ...(word[1] ? [h('div', { class: 'row' }, word[1])] : []), ...(st === 'load' ? [h('div', { class: 'bar' }, h('i', { style: `width:${kitPct()}%` }))] : []));
}
// ── 내 말투 ──
function meSection() {
  const S = store.settings, ta = h('textarea', { id: 'meText', rows: '4', maxlength: String(ME_MAX), placeholder: '예: 도서관에서 일한다. 산책과 커피를 좋아한다. 농담은 잘 못한다', 'aria-label': '나에 대해', oninput: () => { S.me = ta.value; save(); } });
  ta.value = S.me;
  return [setRow('평소 말투', '윗사람에게는 늘 합니다체, 말을 놓은 사이에는 반말로 만들어요.', seg('평소 말투', [['yo', '해요체'], ['ni', '합니다체']], S.tone, v => setIt('tone', v))),
    h('div', { class: 'field' }, h('label', { for: 'meText' }, h('b', null, '나에 대해')), h('p', { class: 'muted' }, '적어 두면 Claude가 지어내지 않고 내 이야기로 답을 만들어요. 남이 알면 안 되는 것은 적지 마세요.'), ta), AI.key ? null : h('p', { class: 'fine' }, '말투와 나에 대해 적은 글은 Claude를 연결했을 때 쓰여요.')];
}
// ── 화면 ──
function lookSection() {
  const S = store.settings;
  return [setRow('글자 크기', '', seg('글자 크기', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], S.size, v => setIt('size', v, applyLook))),
    h('p', { class: 'bigsay sample' }, say1('안녕하세요. 옆자리네요.')),
    setRow('밝기', '', seg('밝기', [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => setIt('theme', v, applyLook))),
    h('p', { class: 'muted' }, '대화 화면 위쪽의 눈 그림을 누르면 어둡고 조용한 화면이 돼요. 글자가 흐려지고, 화면이 저절로 꺼지지 않아요.')];
}
function voiceSection() {
  loadVoices();
  if (!VOX.list.length) return [h('p', { class: 'muted' }, '이 기기에서 우리말 목소리를 찾지 못했어요. 휴대폰 설정에서 ‘텍스트 음성 변환’을 찾아 한국어 음성을 받으세요. 없어도 글로 연습할 수 있어요.')];
  const now = koVoice(), sel = h('select', { id: 'voicePick', 'aria-label': '목소리', onchange: () => { store.settings.dvoice = sel.value; save(); } }, VOX.list.map(v => h('option', { value: v.voiceURI, selected: v === now }, voiceName(v))));
  return [h('p', { class: 'muted' }, '목소리는 혼자 연습할 때만 나요. 대화를 돕는 화면에서는 어떤 소리도 나지 않아요.'), h('div', { class: 'keyrow' }, sel, btn('voiceTry', '들어 보기', () => speakKo('네, 안녕하세요. 만나서 반가워요.'), 'primary', 'sound'))];
}
function whereSection() {
  const li = (b, t) => h('li', null, h('b', null, b), ' ', t);
  return [h('ul', { class: 'where' }, li('상대의 말은 저장하지 않아요.', '화면에 있는 동안만 쓰고, 대화를 마치거나 앱을 닫으면 사라져요.'), li('소리는', '이 기기 안의 인식기로 들으면 밖으로 나가지 않아요. 브라우저로 들으면 구글이나 애플의 서버로 가요.'), li('Claude를 연결했다면', '글로 바뀐 상대의 말, 내가 고른 말, 적은 속마음, 자리와 상대, 나에 대해 적은 글을 Claude에게 보내 답을 만들어요. 연결하지 않으면 아무것도 보내지 않아요.'), li('힘든 마음을 적은 글은', '저장하지도 보내지도 않고 도움받을 곳을 알려 드려요.'), li('이 기기에 남는 것은', '설정, 간직한 말, 이어 갈 이야기, 내 소개, 직접 적은 자리, 대화를 마친 때와 건넨 말의 수뿐이에요.')),
    h('p', { class: 'fine' }, '키와 기록은 이 브라우저 안에만 있어요. 브라우저의 사이트 데이터를 지우면 함께 지워져요.')];
}
function resetSection() {
  const ask1 = (id, name, q, text, f) => h('div', { class: 'row' }, btn(id, name, () => askFirst(q, text, '지우기', () => { f(); save(); toast('지웠어요.'); redraw(); }), 'ghost danger'));
  return [ask1('rsTalk', '이어 갈 이야기 지우기', '이어 갈 이야기를 지울까요?', '적어 둔 이야기와 대화를 마친 기록을 모두 지워요.', () => { store.notes = []; store.log = []; }), ask1('rsMine', '간직한 말 지우기', '간직한 말을 지울까요?', '간직한 말과 고쳐 둔 말을 모두 지워요.', () => { store.mine = []; }), ask1('rsIntro', '내 소개 지우기', '내 소개를 지울까요?', '내 소개와 ‘나에 대해’에 적은 글을 지워요.', () => { store.intro = {}; store.settings.me = ''; }),
    ask1('rsAll', '모두 지우고 처음으로', '모두 지울까요?', '설정, 적어 둔 것, Claude 키를 모두 지워요. 받아 둔 인식기는 ‘듣기’에서 지울 수 있어요.', () => { AI.key = AI.err = ''; AI.away = 0; AI.keep(); store = freshStore(null); applyLook(); newTalk(); })];
}
