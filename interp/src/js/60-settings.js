// ───────────────────────── 설정 ─────────────────────────
// 첫 화면은 이름과 지금 값만 보이는 목록이고, 누르면 그것만 든 화면이 열린다. ‘돌아가기’는 한 단계씩
function seg(name, opts, now, onPick) {
  return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name }, opts.map(([v, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), class: v === now ? 'on' : '', dataset: { v: String(v) }, onclick: () => onPick(v) }, label)));
}
const setRow = (label, sub, ctl) => h('div', { class: 'srow' }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), ctl);
function toggleRow(id, label, sub, key, after) {
  const inp = h('input', { type: 'checkbox', id, checked: !!store.settings[key], onchange: () => { store.settings[key] = inp.checked; save(); if (after) after(inp.checked); } });
  return h('label', { class: 'srow', for: id }, h('div', null, h('b', null, label), sub ? h('small', null, sub) : null), inp);
}
const linkTo = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const TRY = () => LANG.hello();
// 다시 그려도 보던 자리를 지킨다
function redraw() { const y = window.scrollY; viewSettings(VIEW_ARG, true); window.scrollTo(0, y); }
const placeLabel = () => (LANG.places.length > 1 ? (LANG.places.find(p => p[0] === store.settings.place) || ['', ''])[1] : '');
const setIt = (k, v, after) => { store.settings[k] = v; save(); if (after) after(); redraw(); };

// 칸 { id(열 때 쓰는 이름), name, body 내용, now 목록에 보일 지금 값 }. 묶음마다 사이를 띄운다
const READ_NAME = { ko: '켬', '': '끔' };
const SETS = [
  [{ id: 'away', name: '인터넷 없이 쓰기', body: () => awaySection(), now: () => (!ownCan() ? '' : !KIT.ear.st ? '' : kitNeed().length ? `받을 것 ${kitMiss()}MB` : '모두 받아 둠') }],
  [{ id: 'ai', name: '번역과 답 보기', body: () => aiSection(), now: () => (AI.key && AI.err ? '키 확인 필요' : aiOn() ? `Claude · ${aiMode() === 'best' ? '꼼꼼하게' : '빠르게'}` : koNow() || koSoon() ? '앱 번역기' : mtOn() ? '간이 번역' : aiAway() ? '지금은 쓸 수 없음' : '연결 안 됨') },
    { id: 'hear', name: '듣기', body: () => listenSection(), now: () => `${store.settings.listen === 'flow' ? '계속 듣기' : '한마디씩'} · ${{ own: '앱 인식기', sr: '브라우저 인식기' }[micKind('fo')] || '마이크 못 씀'}` },
    { id: 'ko', name: '우리말로 말하기', body: () => koSection(), now: () => `자동 말하기 ${store.settings.koAuto ? '켜짐' : '꺼짐'}${placeLabel() ? ' · ' + placeLabel() : ''}` },
    { id: 'voice', name: '외국어 목소리', body: () => voiceSection(), now: () => `${engine() === 'gc' ? '구글' : '기기'} · ${store.settings.rate.toFixed(2)}배` },
    { id: 'me', name: '내 소개와 용어', body: () => meSection(), now: () => (store.settings.me.trim() || store.settings.terms.trim() ? '적어 둠' : '비어 있음') }],
  [{ id: 'look', name: '화면', body: () => lookSection(), now: () => `글자 ${{ m: '보통', l: '크게', xl: '아주 크게' }[store.settings.size]} · 발음 ${READ_NAME[store.settings.read]} · ${{ auto: '밝기 자동', light: '밝게', dark: '어둡게' }[store.settings.theme] || '밝기 자동'}` },
    { id: 'log', name: '대화 기록', body: () => recordSection(), now: () => (store.settings.keep ? `남기기 · ${allTalks().length}개` : '남기지 않음') }],
  [{ id: 'phone', name: '휴대폰에 앱으로 설치', body: () => a2hsSettings(), now: () => (isStandalone() && A2ENV.mobile ? '설치됨' : '') },
    { id: 'where', name: '내 말이 어디로 가나요', body: () => whereSection(), now: () => '' }],
  [{ id: 'reset', name: '초기화', body: () => resetSection(), now: () => '' }],
];
// arg 열 칸의 이름, 'key' 는 번역 칸을 열고 Claude 키 넣는 자리로. again 다시 그리는 것(자리를 옮기지 않는다)
function viewSettings(arg, again) {
  const one = SETS.flat().find(x => x.id === (arg === 'key' ? 'ai' : arg));
  if (one) pageOf('settings', one.name, h('div', { class: 'set', id: 'set-' + one.id }, one.body()));
  else pageOf('settings', '설정', SETS.map(g => h('div', { class: 'setlist' }, g.map(x => h('button', { class: 'setrow', type: 'button', dataset: { set: x.id }, onclick: () => go('settings', true, x.id) }, h('b', null, x.name), h('small', null, x.now()), icEl('next', 18))))),
    h('p', { class: 'fine foot' }, `외국어 통역 v${APP_VER}`));
  if (!KIT.ear.st) kitCheck().then(() => { if (VIEW === 'settings' && (!one || one.id === 'away')) redraw(); }); else paintKitSet();
  if (arg === 'key' && !again) { const k = $('#aiKey'); if (k) { k.scrollIntoView({ block: 'center' }); k.focus({ preventScroll: true }); } }
}
function lookSection() {
  const S = store.settings;
  return [setRow('한글 발음', `내가 할 외국어 아래에 읽는 소리를 붙여요. ${LANG.readNote}`, seg('한글 발음', ['ko', ''].map(k => [k, READ_NAME[k]]), S.read, v => setIt('read', v))),
    toggleRow('optViaEn', '기계 번역이면 영어도 보기', '앱 번역기는 영어를 거쳐 우리말로 옮겨요. 가운데의 영어가 더 정확할 때가 많아요.', 'viaEn'),
    setRow('글자 크기', '', seg('글자 크기', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], S.size, v => setIt('size', v, applyLook))),
    setRow('밝기', '', seg('밝기', [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => setIt('theme', v, applyLook)))];
}

// ── 번역과 답 보기 ──
function aiSection() {
  const S = store.settings, box = h('div', { id: 'aiSet' });
  box.append(...keyBox());
  if (AI.key && !AI.err && ownCan()) box.append(setRow('누가 옮길까요', aiAway() ? '지금 있는 곳에서는 Claude를 쓸 수 없어 앱 번역기로 옮기고 있어요.' : S.way === 'own' ? '늘 이 기기 안의 앱 번역기로 옮겨요. 글이 밖으로 나가지 않지만 틀리는 일이 더 많아요.' : 'Claude가 옮겨요. 인터넷이 없거나 Claude에 닿지 않으면 받아 둔 앱 번역기가 이어받아요.', seg('누가 옮길까요', [['', 'Claude 먼저'], ['own', '앱 번역기만']], S.way, v => setIt('way', v, kitWarm))));
  if (aiAway()) box.append(h('div', { class: 'row' }, h('button', { id: 'aiBack', class: 'btn small', type: 'button', onclick: () => { AI.away = 0; AI.nap = 0; AI.keep(); toast('다음 말부터 Claude에게 다시 물어볼게요.'); redraw(); } }, icEl('retry', 16), 'Claude 다시 써 보기')));
  const best = aiMode() === 'best';
  box.append(setRow('방식', best ? '번역을 먼저 보여 주고, 답 보기는 Sonnet이 만들어요. 몇 초 늦고 값이 더 들어요.' + (S.listen === 'flow' || S.koAuto ? ` ${[S.listen === 'flow' ? '계속 듣기의 번역' : '', S.koAuto ? '자동 말하기' : ''].filter(Boolean).join('과 ')}${S.koAuto ? '는' : '은'} 늘 빠르게 해요.` : '') : '번역과 답 보기를 가장 빨리 만들어요.',
    seg('번역 방식', [['fast', '빠르게'], ['best', '꼼꼼하게']], aiMode(), v => setIt('mode', v))),
    setRow('답 보기 수', '', seg('답 보기 수', [[3, '3개'], [4, '4개'], [5, '5개']], S.nopt, v => setIt('nopt', v))));
  return box;
}
function keyBox() {
  const S = store.settings, other = AI.key ? null : AI.otherKey(), key = h('input', { id: 'aiKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', 'aria-label': 'Claude API 키', value: AI.key });
  const stat = h('p', { class: 'stat', id: 'aiStat', role: 'status' });
  const draw = (t, cls) => { stat.textContent = t; stat.className = 'stat ' + (cls || ''); };
  const m = store.use[monthKey()];
  if (AI.err) draw(AI.err, 'bad'); else if (AI.key) draw(`연결됨. 이번 달 ${m ? `${m.n.toLocaleString()}번 묻고 ${costLabel(costOf(m))}` : '아직 쓰지 않았어요'}`, 'good');
  const check = async given => {
    const k = given || key.value.trim(), bad = keyShape(k);
    if (!k) { draw('키를 붙여 넣어 주세요.', 'bad'); return; }
    if (bad) { draw(bad, 'bad'); return; }
    draw('확인하는 중이에요…');
    btn.disabled = true;
    try { if (await useKey(k)) { btn.disabled = false; draw(KEY_AWAY, 'bad'); } else { toast(KEY_ON, 3500); redraw(); } }
    catch (e) { btn.disabled = false; draw((e && e.text) || '확인하지 못했어요. 다시 해 보세요.', 'bad'); }
  };
  const btn = h('button', { id: 'aiCheck', class: 'btn primary', type: 'button', onclick: () => check() }, '확인');
  key.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
  return [h('p', { class: 'muted' }, 'Claude API 키를 넣으면 번역이 더 정확하고, 상황에 맞는 답 보기가 나와요. 키는 이 브라우저에만 저장하고 Claude 서버로만 보내요.'),
    other ? h('div', { class: 'row' }, h('button', { id: 'aiReuse', class: 'btn small primary', type: 'button', onclick: () => check(other.key) }, `‘${other.from}’에 넣은 키 가져오기`)) : null,
    h('div', { class: 'keyrow' }, key, btn), stat,
    AI.key ? h('div', { class: 'row' }, h('button', { id: 'aiForget', class: 'btn small ghost danger', type: 'button', onclick: () => { AI.key = ''; AI.err = ''; AI.keep(); toast('이 브라우저에서 키를 지웠어요.'); redraw(); } }, '키 지우기')) : null,
    h('details', { class: 'howto', id: 'aiHow' }, h('summary', null, '키 만드는 방법과 값'), h('ol', null,
      h('li', null, linkTo('https://platform.claude.com/', 'platform.claude.com'), '에 로그인해요.'),
      h('li', null, linkTo('https://platform.claude.com/settings/billing', '결제(Billing)'), '에서 크레딧을 조금 사 두어요. Claude Max·Ultra·Team 요금제라면 claude.ai 설정의 결제에서 매달 주는 API 크레딧을 먼저 받을 수 있어요.'),
      h('li', null, linkTo('https://platform.claude.com/keys/api-keys', 'API keys'), '에서 ‘Create key’를 눌러요. 연결 방법을 먼저 물으면 ‘Somewhere else’를 골라요.'),
      h('li', null, '이름을 쓰고 Linked account는 내 이름(you), Scope는 워크스페이스 하나를 골라요. Organization을 고르면 이 앱에서 쓸 수 없어요.'),
      h('li', null, '키는 한 번만 보여요. 복사해서 위 칸에 붙여 넣고 ‘확인’을 누르세요.')),
      h('p', { class: 'fine' }, '값은 쓴 만큼 나가요. 상대 말 한 번에 ‘빠르게’는 1원 안팎, ‘꼼꼼하게’는 10~20원쯤으로 어림해요(2026년 12월 요금). Claude Console에서 한 달 사용 한도를 정해 두면 안심이에요.')),
    toggleRow('optMt', '간이 번역(무료 번역 서버)', (S.mt ? '키가 없을 때 무료 번역 서버로도 번역해요.' : '켜기 전에 안내를 보여 드려요.') + (ownCan() ? ' 앱 번역기를 받아 두었으면 쓸 일이 없어요.' : ' 답 보기는 기본 문장이에요.'), 'mt', on => { if (on) { store.settings.mt = false; save(); redraw(); openMt(); } else redraw(); })].filter(Boolean);
}
// 받아 두기: 네 가지를 골라 한꺼번에 받는다. 받지 못하는 브라우저면 무료 번역 서버를 권한다
const openFree = () => (ownCan() ? openKit() : openMt());
function openKit() {
  if (!ownCan()) { openMt(); return; }
  const on = Object.fromEntries(KITS.map(k => [k, KIT[k].st === 'need' || KIT[k].st === 'bad'])), sum = h('p', { class: 'stat', id: 'kitSum', role: 'status' }), go1 = h('button', { id: 'freeGo', class: 'btn primary', type: 'button' }, '받기');
  const pick = () => KITS.filter(k => on[k]);
  const draw = async () => {
    const list = pick(), need = list.length ? kitMiss(list) : 0;
    go1.disabled = !need;
    sum.className = 'stat';
    sum.textContent = need ? `모두 약 ${need}MB${cellNow() ? '. 지금은 휴대폰 데이터로 이어져 있으니 와이파이에서 받는 것이 좋아요' : ''}` : KITS.every(k => !['need', 'bad'].includes(KIT[k].st)) ? '모두 받아 두었어요.' : '받을 것을 고르세요.';
    try { const e = await navigator.storage.estimate(), left = mb(e.quota - e.usage); if (need && left < need * 1.05) { sum.className = 'stat bad'; sum.textContent = `저장 공간이 모자라요. ${need}MB가 드는데 ${Math.max(0, left)}MB만 쓸 수 있어요. 휴대폰을 비운 뒤 다시 해 보세요.`; } } catch (e) { /* 알 수 없는 브라우저 */ }
  };
  go1.onclick = () => { const list = pick(), M = T.make; store.settings.eng = ''; closeDialog(); if (list.length) kitGet(list, M && M.err && M.err.kit && list.includes('out') ? 'out' : ''); };      // 우리말로 말하다가 온 것이면 그 번역기부터 받는다
  const row = k => {
    const K = KIT[k], had = !['need', 'bad'].includes(K.st), box = h('input', { type: 'checkbox', id: 'kit-' + k, checked: had || on[k], disabled: had, onchange: () => { on[k] = box.checked; draw(); } });
    return h('label', { class: 'srow', for: 'kit-' + k }, h('div', null, h('b', null, K.name), h('small', null, had ? (K.st === 'load' ? '받는 중' : '받아 두었어요') : `${KIT_FOR[k]} · ${kitMiss([k])}MB`)), box);
  };
  openDialog(h('div', { class: 'dlgbox pick', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'freeT' },
    h('h2', { id: 'freeT' }, '이 기기에 받아 두기'),
    h('p', { class: 'muted' }, '처음 한 번만 와이파이에서 받으면 인터넷이 없어도 듣고 옮겨요. 소리와 글은 밖으로 나가지 않아요. 독일어·스페인어·불어·이탈리아어·인도네시아어 통역은 겹치는 것을 함께 써서, 둘째 앱부터는 덜 받아요.'),
    KITS.map(row), sum,
    h('p', { class: 'fine' }, '흔한 말은 정해 둔 우리말로 바르게 나오지만, 그 밖의 말은 기계 번역이라 틀릴 수 있어요.'),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'freeNo', class: 'btn', type: 'button', onclick: closeDialog }, '닫기'),
      !AI.key && !mtOn() && KIT.ko.st === 'need' && SR_CLASS ? h('button', { id: 'freeMt', class: 'btn', type: 'button', onclick: openMt }, '받지 않고 쓰기') : null, go1)));
  draw();
}
// ── 인터넷 없이 쓰기 ── 무엇이 되고 안 되는지, 떠나기 전에 할 일
function awaySection() {
  const need = ownCan() && KIT.ear.st ? kitNeed() : [], all = ownCan() && !!KIT.ear.st && !need.length, local = VOX.all.some(v => v.localService !== false);
  const step = (ok, name, sub, ctl) => h('div', { class: 'step' + (ok ? ' ok' : '') }, h('span', { class: 'mark', html: ic(ok ? 'check' : 'next', 18) }), h('div', null, h('b', null, name), h('small', null, sub), ctl || null));
  return [h('p', { class: 'muted' }, '기차나 지하, 시골 목장처럼 인터넷이 끊기는 곳에서, 로밍을 하지 않아도 쓸 수 있게 미리 받아 두세요.'),
    h('div', { class: 'steps', id: 'steps' },
      step(all, '인식기와 번역기 받아 두기', !ownCan() ? '이 브라우저에서는 받을 수 없어요. 휴대폰의 새 크롬이나 사파리에서 웹 주소로 여세요.' : all ? `모두 받아 두었어요(${kitDisk()}MB).` : `네 가지 가운데 ${need.length}가지가 남았어요. 약 ${kitMiss()}MB예요.`, ownCan() && need.length ? h('div', { class: 'row' }, h('button', { id: 'awayGo', class: 'btn primary small', type: 'button', onclick: openKit }, icEl('get', 17), '받아 두기')) : null),
      step(local, '외국어 목소리 확인하기', local ? '이 기기 안에 외국어 목소리가 있어요. 비행기 모드로 바꾸고 들어 보면 확실해요.' : '이 기기 안에서 외국어 목소리를 찾지 못했어요. 휴대폰 설정에서 ‘텍스트 음성 변환’을 찾아 외국어 음성을 받으세요. 소리가 안 나면 ‘크게 보여 주기’로 글을 보여 주면 돼요.', h('div', { class: 'row' }, h('button', { id: 'awayTry', class: 'btn small', type: 'button', onclick: () => speak(TRY(), undefined, true) }, icEl('sound', 17), '들어 보기'))),
      step(false, '비행기 모드로 한 번 써 보기', '비행기 모드를 켜고 이 앱을 다시 열어 보세요. 첫 화면의 ‘혼자 연습하기’와 ‘우리말로 말하기’가 되면 준비가 끝났어요.')),
    h('h3', { class: 'sub' }, '인터넷이 없을 때 되는 것과 안 되는 것'),
    h('ul', { class: 'where' }, h('li', null, '되는 것(받아 두었을 때): 상대 말 알아듣기, 우리말로 보기, 예시 문구와 답 보기, 내 우리말을 외국어로 바꾸기, 기기 목소리로 말하기'), h('li', null, '안 되는 것: Claude, 상대 말의 브라우저 음성 인식, 구글 클라우드 목소리. 앱이 알아서 이 기기 안의 것으로 바꿔 써요. 내 우리말은 휴대폰에 우리말 음성이 받아져 있으면 브라우저 인식기가 그대로 듣고, 없으면 앱 인식기가 들어요.'), h('li', null, '흔한 말은 정해 둔 우리말로 바르게 나오지만, 그 밖의 말은 기계 번역이라 Claude보다 틀리는 일이 많아요.'))];
}
// 켜기 전에 무엇이 어디로 가는지 알린다
function openMt() {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mtT' },
    h('h2', { id: 'mtT' }, '간이 번역'),
    h('p', null, '들린 외국어와 내가 한 우리말이 MyMemory라는 무료 번역 서버로 가요. 이름·금액·계약처럼 남이 보면 안 되는 이야기에는 쓰지 마세요.'),
    h('p', { class: 'muted' }, '번역이 거칠고 하루에 쓸 수 있는 양이 정해져 있어요. 답 보기는 앱에 든 기본 문장이 나와요. 컴퓨터의 크롬·엣지에 번역기가 들어 있으면 그것을 먼저 써요.'),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'mtNo', class: 'btn', type: 'button', onclick: closeDialog }, '쓰지 않기'),
      h('button', { id: 'mtYes', class: 'btn primary', type: 'button', onclick: () => { store.settings.mt = true; save(); warmMt(); closeDialog(); toast('간이 번역을 켰어요.'); refreshView(); } }, '켜기'))));
}

// ── 듣기 ──
function listenSection() {
  const S = store.settings, mic = !!micKind('fo');
  return [
    mic ? null : h('p', { class: 'muted' }, '이 브라우저는 음성 인식이 안 돼요. 크롬에서 열어 주세요.'),
    h('div', { id: 'kitSet' }),
    setRow('상대 말 듣기', S.listen === 'flow' ? '단추를 다시 누를 때까지 들으면서 바로 번역해요. 다시 누르면 답 보기가 나와요.' : '말이 멈추면 듣기를 끝내고 한꺼번에 번역해요.', seg('상대 말 듣기', [['flow', '계속 듣기'], ['turn', '한마디씩']], S.listen, v => setIt('listen', v))),
    S.listen === 'flow' ? toggleRow('optFlowAsk', '듣는 중에도 답 보기', '상대가 묻거나 말을 멈추면 단추를 누르지 않아도 답 보기를 만들어요.', 'flowAsk') : null,
    toggleRow('optAuto', '내가 말한 뒤 저절로 다시 듣기', '마이크를 한 번 허락한 뒤부터', 'auto', () => { T.autoOff = false; })];
}

// ── 우리말로 말하기 ──
function koSection() {
  const mic = !!micKind('ko'), S = store.settings;
  return [mic ? null : h('p', { class: 'muted' }, '이 화면에서는 우리말을 알아들을 수 없어요. 우리말 인식기를 받거나 ‘글로 쓰기’를 쓰세요.'),
    toggleRow('optKoAuto', '자동 말하기', '켜면 우리말이 멈추자마자 외국어로 말해요. 끄면 외국어 문장을 보여 드리고, 고른 것을 말해요.', 'koAuto'),
    h('p', { class: 'fine' }, '켜 두면 잘못 알아들은 말도 그대로 나가요. 돈·약·계약 이야기는 끄고 보면서 고르세요. 앱 번역기가 옮긴 말은 뜻을 되옮겨 견주어 보고, 어긋나 보이면 말하지 않고 고르게 해요. 글로 쓴 말은 늘 고른 뒤에 말해요.'),
    LANG.places.length > 1 ? setRow('어디 말로 할까요', LANG.placeNote, seg('어디 말로 할까요', LANG.places, S.place, v => setIt('place', v, loadVoices))) : null,
    LANG.sexNote ? setRow('말하는 사람', LANG.sexNote, seg('말하는 사람', [['m', '남자'], ['f', '여자']], S.sex, v => setIt('sex', v))) : null,
    ownCan() && SR_CLASS && myReady() ? setRow('내 우리말 알아듣기', S.mine === 'own' ? '늘 이 기기 안의 우리말 인식기로 들어요. 소리가 밖으로 나가지 않아요.' : `브라우저 인식기로 듣다가, 안 되면(${SRV}에 닿지 않고 휴대폰에 우리말 음성도 없을 때) 앱 인식기로 바꿔요. 짧은 말은 브라우저 쪽이 더 잘 알아들어요.`, seg('내 우리말 알아듣기', [['', '저절로'], ['own', '앱 인식기만']], S.mine, v => setIt('mine', v))) : null];
}

// 상대 말을 무엇으로 알아들을지: 앱 인식기(이 기기 안) · 브라우저 인식기. 받아 둔 것과 시험해 보기
const SRV = /Edg\//.test(navigator.userAgent) ? '마이크로소프트 서버' : A2ENV.ios || !CHROME_VER && /Safari/.test(navigator.userAgent) ? '애플 서버' : '구글 서버';      // 브라우저 인식기가 소리를 보내는 곳
function paintKitSet() {
  const box = $('#kitSet'), S = store.settings, E = KIT.ear, Ks = KITS.map(k => KIT[k]);
  if (!box || !E.st) return;
  const web = !ownCan() || SR_CLASS && S.eng === 'web', busy = Ks.find(K => K.st === 'load' || K.st === 'boot' && JOB.on), bad = Ks.find(K => K.st === 'bad'), need = kitNeed(), died = KITS.filter(kitDied), key = [web, busy && kitWord(busy), bad && bad.err, need, Ks.map(K => K.st), KIT.slow, died].join('|');
  if (box.key === key) return;
  box.key = key;
  const btn = (id, label, f, cls = '') => h('button', { id, class: 'btn small ' + cls, type: 'button', onclick: f }, label);
  const word = K => (K.st === 'need' ? `받지 않음 · ${kitMiss([K.k])}MB` : K.st === 'load' ? `받는 중 ${kitPct(K)}%` : K.st === 'boot' ? '켜는 중' : K.st === 'ok' ? '받아 둠 · 켜져 있음' : K.st === 'bad' ? '실패' : kitDied(K.k) ? '쉬는 중' : '받아 둠');
  box.replaceChildren(...[
    setRow('상대 말 알아듣기', web ? `브라우저가 소리를 ${SRV}로 보내 글로 바꿔요. 인터넷이 있어야 해요.` : '앱이 소리를 직접 받아 이 기기 안에서 글로 바꿔요. 빠르거나 먼 말도 이어서 적고, 소리는 밖으로 나가지 않아요.',
      ownCan() && SR_CLASS ? seg('상대 말 알아듣기', [['', '앱 인식기'], ['web', '브라우저 인식기']], S.eng === 'web' ? 'web' : '', v => { KIT.slow = false; setIt('eng', v); }) : null),
    !ownCan() ? h('p', { class: 'fine' }, '이 브라우저에서는 앱 인식기를 쓸 수 없어요. 새 크롬·엣지·사파리에서 웹 주소로 열면 쓸 수 있어요.')
      : h('div', { class: 'kitst' },
        h('div', { class: 'kits', id: 'kits' }, Ks.map(K => h('div', { class: 'kit' + (K.st === 'need' ? '' : K.st === 'bad' ? ' bad' : ' had'), dataset: { k: K.k } }, h('b', null, K.name), h('small', null, word(K))))),
        h('p', { class: 'stat' + (bad || died.length ? ' bad' : busy || need.length ? '' : ' good'), id: 'kitStat', role: 'status' }, bad ? `${josa(bad.name, '을/를')} 받거나 켜지 못했어요(${bad.err}).` : busy ? kitWord(busy) + (busy.st === 'load' ? '. 다른 화면에 있어도 이어서 받아요.' : '') : died.length ? '켜다가 화면이 꺼진 적이 있어 쉬게 해 두었어요. 기억 자리가 모자란 기기일 수 있어요.' : need.length ? `약 ${kitMiss()}MB가 남았어요. 와이파이에서 받으세요.` : KIT.slow ? '이 기기에서는 말을 따라가지 못해 이번에는 브라우저 인식기로 들어요.' : `모두 받아 두었어요(${kitDisk()}MB). 인터넷이 없어도 통역해요.`),
        h('div', { class: 'row' }, bad || (need.length || died.length) && !busy ? btn('kitGo2', bad ? '다시 받기' : died.length && !need.length ? '다시 켜 보기' : '받기', () => (bad ? kitGet() : died.length && !need.length ? kitGet(died) : openKit()), 'primary') : null, !kitDied('ear') && (E.st === 'have' || E.st === 'ok') ? btn('kitTry', '시험해 보기', openTrial) : null, !busy && kitDisk() && !bad ? btn('kitDel', '받아 둔 것 지우기', askErase, 'ghost danger') : null)),
    h('details', { class: 'howto' }, h('summary', null, '앱 인식기와 번역기에 쓰인 것'), h('p', { class: 'fine' }, `외국어 인식은 ${LANG.earBy || 'Banafo의 Kroko ASR Community(CC BY-SA)'}, 우리말 인식은 icefall의 KsponSpeech 모형(Apache 2.0), 말소리 가리기는 Silero VAD(MIT), 번역은 영어를 거치는 Mozilla Firefox Translations 모형(MPL 2.0)${LANG.mtBy || ''}, 실행기는 ONNX Runtime(MIT)이에요. 모형은 허깅페이스에서 받아요. `, linkTo('asr/NOTICE.txt', '자세한 목록')))].filter(Boolean));
}
function askErase() {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'delT' }, h('h2', { id: 'delT' }, '받아 둔 것을 지울까요?'),
    h('p', null, `인식기와 번역기(${kitDisk()}MB)를 이 브라우저에서 지워요. 다시 쓰려면 새로 받아야 해요. 독일어·스페인어·불어·이탈리아어·인도네시아어 통역이 함께 쓰는 것은 다른 앱에 필요하면 남겨 둬요. 대화와 설정은 그대로예요.`),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'delNo', class: 'btn', type: 'button', onclick: closeDialog }, '그대로 두기'),
      h('button', { id: 'delYes', class: 'btn danger', type: 'button', onclick: async () => { closeDialog(); store.settings.kit = 'no'; save(); await kitErase(); toast('지웠어요. 다시 쓰려면 ‘받기’를 누르세요.', 4000); } }, '지우기'))));
}
// 시험해 보기: 녹음해 둔 외국어 말을 틀면서 그 소리를 그대로 인식기에 넣는다(마이크를 쓰지 않고 저장하지 않는다). 이 기기가 빠른 말을 따라가는지 알려 준다
async function openTrial() {
  quitMic(); hush();
  const cx = new AC(), out = cx.createMediaStreamDestination(), box = h('div', { id: 'trialTx', class: 'trial', role: 'log' }), stat = h('p', { id: 'trialSt', class: 'stat', role: 'status' }, '인식기를 켜는 중이에요…');
  if (cx.resume) cx.resume().catch(() => {});
  let gone = false;
  const row = () => { const r = h('div', null, h('p', { class: 'fo', lang: LANG.tag }), h('p', { class: 'ko' })); box.append(r); return r; };
  let live = row();
  const cut = pieceCutter(t => { const r = live, fo = cleanFo(neatHeard(t, '')); r.firstChild.textContent = fo; live = row(); if (KIT.ko.st === 'ok') mtOwn(fo, '').then(k => { r.lastChild.textContent = k.ko; box.scrollTop = box.scrollHeight; }).catch(() => {}); box.scrollTop = box.scrollHeight; });
  const m = ownMic({ track: out.stream.getAudioTracks()[0], onHeard: ({ w, till }) => { cut.add(w); cut.till(till); live.firstChild.textContent = neatHeard(cut.rest(), ''); box.scrollTop = box.scrollHeight; },
    onEnd: code => {
      cut.flush(); cx.close().catch(() => {});
      if (gone) return;
      const x = m.rtf() ? 1 / m.rtf() : 0;
      stat.className = 'stat ' + (code === 'own-fail' || x < 1.5 ? 'bad' : 'good');
      stat.textContent = code === 'own-fail' ? `앱 인식기를 켜지 못했어요(${KIT.ear.err}).` : `이 기기는 말하는 빠르기의 ${x < 10 ? x.toFixed(1) : Math.round(x)}배로 알아들어요. ${x < 1.5 ? '느린 편이라 글이 밀릴 수 있어요. 밀리면 ‘브라우저 인식기’를 고르세요.' : '이어지는 말도 밀리지 않아요.'}`;
    } });
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'trialT' }, h('h2', { id: 'trialT' }, '시험해 보기'), h('p', { class: 'muted' }, '녹음해 둔 외국어 말을 들려주고, 이 기기가 얼마나 빨리 알아듣는지 봐요. 마이크는 쓰지 않아요.'), box, stat,
    h('div', { class: 'dlgbtns' }, h('button', { id: 'trialNo', class: 'btn', type: 'button', onclick: closeDialog }, '닫기'))), () => { gone = true; m.stop('aborted'); cx.close().catch(() => {}); });
  try {
    const a = await cx.decodeAudioData(await (await fetch(ownFile('', 'try.mp3').at[0])).arrayBuffer());
    if (!(await kitLoad('ear')) || gone) return;
    stat.textContent = '듣는 중이에요…';
    const src = cx.createBufferSource();
    src.buffer = a; src.connect(out); src.connect(cx.destination);
    src.onended = () => setTimeout(() => m.stop('stopped'), 700);
    src.start(cx.currentTime + 0.4);
  } catch (e) { if (!gone) { m.stop('aborted'); stat.className = 'stat bad'; stat.textContent = '시험할 소리를 받지 못했어요. 인터넷 연결을 확인해 주세요.'; gone = true; } }
}

// ── 목소리 ──
function voiceSection() {
  const S = store.settings, box = h('div', { id: 'voiceSet' });
  const kinds = [hasSynth ? ['dev', '기기'] : null, GC.ready() ? ['gc', '구글'] : null].filter(Boolean), play = () => speak(TRY());
  if (kinds.length > 1) box.append(setRow('목소리', '', seg('목소리', kinds, S.vSrc, v => setIt('vSrc', v))));
  if (S.vSrc === 'gc' && GC.ready()) {
    const sel = h('select', { id: 'gcVoice', 'aria-label': '구글 목소리' }, GC.voices.map(v => h('option', { value: v.id, selected: v.id === GC.voice() }, `${v.label}${v.g === 'f' ? ' (여)' : v.g === 'm' ? ' (남)' : ''}`)));
    sel.onchange = () => { S.gvoice = sel.value; save(); play(); };
    box.append(setRow('고르기', GC.err || (GC.full() ? '이번 달 무료 양을 거의 다 써서 기기 목소리로 말해요.' : `이번 달 ${GC.used().toLocaleString()}자 사용`), sel));
  } else if (hasSynth) {
    const sel = h('select', { id: 'devVoice', 'aria-label': '기기 목소리' }), sub = h('small', null, '');
    const fill = () => { sel.replaceChildren(h('option', { value: '' }, VOX.list.length ? '자동(가장 자연스러운 목소리)' : '외국어 목소리를 찾는 중'), ...VOX.list.map(v => h('option', { value: v.voiceURI, selected: v.voiceURI === S.dvoice }, devVoiceLabel(v.name)))); const v = devVoice(); sub.textContent = !VOX.list.length ? '외국어 목소리가 없으면 휴대폰 설정의 ‘텍스트 음성 변환’에서 외국어를 받으세요.' : v && v.localService === false ? '이 목소리는 인터넷이 있어야 소리가 나요. 없을 때는 기기 안의 목소리로 바꿔 말해요.' : ''; };
    fill();
    const watch = () => { if (!sel.isConnected) { VOX.watch.delete(watch); return; } fill(); };
    VOX.watch.add(watch);
    sel.onchange = () => { S.dvoice = sel.value; save(); fill(); play(); };
    box.append(h('div', { class: 'srow' }, h('div', null, h('b', null, '고르기'), sub), sel));
  }
  const lbl = h('output', null, `${S.rate.toFixed(2)}배`);
  box.append(h('div', { class: 'srow col' }, h('label', { for: 'rate' }, h('b', null, '빠르기 '), lbl), h('input', { id: 'rate', type: 'range', min: 0.7, max: 1.2, step: 0.05, value: S.rate, oninput: e => { S.rate = +e.target.value; lbl.textContent = `${S.rate.toFixed(2)}배`; save(); }, onchange: play })),
    h('div', { class: 'row' }, h('button', { id: 'voiceTry', class: 'btn small', type: 'button', onclick: play }, icEl('sound', 17), '들어 보기')), gcBox());
  return box;
}
// 구글 클라우드 목소리(선택)
function gcBox() {
  const S = store.settings, other = GC.key ? '' : GC.otherKey(), stat = h('p', { class: 'stat' + (GC.err ? ' bad' : ''), id: 'gcStat', role: 'status' }, GC.err || '');
  const key = h('input', { id: 'gcKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'AIza…', 'aria-label': '구글 API 키', value: GC.key });
  const check = async k => {
    if (!k) { stat.textContent = '키를 붙여 넣어 주세요.'; stat.className = 'stat bad'; return; }
    if (/^sk-ant-/.test(k)) { stat.textContent = 'Claude 키예요. 설정의 ‘번역과 답 보기’에 넣어 주세요.'; stat.className = 'stat bad'; return; }
    stat.textContent = '확인하는 중이에요…'; stat.className = 'stat';
    try { GC.voices = await GC.check(k); GC.key = k; GC.err = ''; GC.hold = 0; GC.keep(); S.vSrc = 'gc'; save(); toast('구글 목소리를 켰어요.'); redraw(); }
    catch (e) { stat.textContent = (e && e.text) || '확인하지 못했어요.'; stat.className = 'stat bad'; }
  };
  return h('details', { class: 'howto', id: 'gcSet', open: !!GC.err || !!other }, h('summary', null, '구글 클라우드 목소리 쓰기(선택)'),
    h('p', { class: 'muted' }, '사람에 더 가까운 목소리예요. 다른 통역 앱에 넣은 구글 키를 그대로 쓸 수 있어요. 말할 외국어 문장만 구글로 보내요.'),
    other ? h('div', { class: 'row' }, h('button', { id: 'gcReuse', class: 'btn small', type: 'button', onclick: () => check(other) }, '다른 앱에 넣어 둔 구글 키 쓰기')) : null,
    h('div', { class: 'keyrow' }, key, h('button', { id: 'gcCheck', class: 'btn', type: 'button', onclick: () => check(key.value.trim()) }, '확인')), stat,
    GC.key ? h('div', { class: 'row' }, h('button', { id: 'gcForget', class: 'btn small ghost danger', type: 'button', onclick: () => { GC.key = ''; GC.voices = []; GC.err = ''; GC.keep(); if (S.vSrc === 'gc') S.vSrc = 'dev'; save(); redraw(); } }, '구글 키 지우기')) : null);
}

// ── 내 소개와 용어 ──
// 다른 통역 앱에 적어 둔 내 소개(설정 화면에서 단추를 보일 때와 눌렀을 때만 읽는다). 용어는 그 말의 짝이라 가져오지 않는다
const otherMe = () => { for (const [k, from] of OTHER_APPS.me) try { const x = JSON.parse(localStorage.getItem(k) || 'null'), me = squash(x && x.settings && x.settings.me); if (me) return { me, from }; } catch (e) { /* 다음 */ } return null; };
function meSection() {
  const S = store.settings;
  const area = (id, key, rows, ph, max) => { const t = h('textarea', { id, rows, maxlength: max, placeholder: ph }); t.value = S[key]; t.addEventListener('input', () => { S[key] = t.value; save(); }); return t; };
  const from = !S.me ? otherMe() : null;
  return [h('p', { class: 'muted' }, '답 보기를 만들 때 참고해요. 쓰지 않아도 돼요.'),
    from ? h('div', { class: 'row' }, h('button', { id: 'meReuse', class: 'btn small', type: 'button', onclick: () => { S.me = clip(from.me, ME_MAX); save(); toast(`‘${from.from}’의 내 소개를 가져왔어요.`); redraw(); } }, `‘${from.from}’의 내 소개 가져오기`)) : null,
    h('label', { class: 'lbl', for: 'setMe' }, '내 소개'), area('setMe', 'me', 3, '예: 하는 일, 자주 만나는 사람, 잘 아는 분야', ME_MAX),
    h('label', { class: 'lbl', for: 'setTerms' }, '용어(한 줄에 하나)'), area('setTerms', 'terms', 3, '예: ' + LANG.termEx, TERMS_MAX),
    h('p', { class: 'fine' }, '외국어=우리말로 적어요. 여기 적은 외국어는 앱 인식기도 귀 기울여 들어요. 경마장·목장처럼 말과 관련된 상황에서는 자마, 부마, 1세마 같은 낱말을 앱이 알아서 맞춰요.')];
}

// ── 기록 ──
function recordSection() {
  const n = allTalks().length;
  const keep = h('input', { type: 'checkbox', id: 'optKeep', checked: store.settings.keep, onchange: () => {
    const on = keep.checked, set = () => { store.settings.keep = on; save(); redraw(); };
    if (on || !store.past.length) { set(); return; }
    keep.checked = true;                                   // 끄면 쌓인 대화가 바로 지워지므로 먼저 묻는다
    askFirst('기록 남기기를 끌까요?', [`지난 대화 ${store.past.length}개도 지워져요. 되돌릴 수 없어요.`, '지금 대화는 화면에 있는 동안만 남아요.'], '끄고 지우기', () => { for (const c of store.past) GONE.add(c); store.past = []; store.settings.keep = false; save(); toast('기록 남기기를 끄고 지난 대화를 지웠어요.'); redraw(); });
  } });
  return [h('label', { class: 'srow', for: 'optKeep' }, h('div', null, h('b', null, '기록 남기기'), h('small', null, `켜면 이 브라우저에 ${CONV_MAX}개까지 남아요. 끄면 앱을 닫을 때 대화가 사라져요.`)), keep),
    h('div', { class: 'row' }, h('button', { id: 'wipeBtn', class: 'btn small ghost danger', type: 'button', disabled: !n, onclick: askWipe }, n ? `대화 ${n}개 모두 지우기` : '지울 대화가 없어요'))];
}
function whereSection() {
  return h('ul', { class: 'where' },
    h('li', null, '상대 말: 앱 인식기를 받아 두었으면 소리가 이 기기 밖으로 나가지 않아요. 브라우저 인식기로 들을 때는 브라우저가 소리를 구글 같은 회사의 서버로 보내 글로 바꿔요.'), h('li', null, '내 우리말: 브라우저 인식기가 먼저 맡아요. 설정의 ‘우리말로 말하기’에서 앱 인식기만 쓰게 할 수 있어요.'), h('li', null, 'Claude를 쓸 때는 글과 최근 여덟 마디, 내 소개·메모를 번역과 답 보기를 만들려고 Claude로 보내요. 앱 번역기와 흔한 말 사전은 이 기기 안에서 옮겨요.'), h('li', null, '간이 번역을 켰을 때만 문장이 MyMemory로, 구글 목소리를 켰을 때만 말할 외국어가 구글로 가요.'),
    h('li', null, '대화 기록·키·설정은 이 브라우저에만 있어요.'), h('li', null, '상대에게 통역 앱을 쓴다고 먼저 알려 주세요. 첫 화면의 ‘통역 앱을 쓴다고 알리기’를 누르면 앱이 대신 말해요.'));
}

// ── 초기화 ── 무엇을 지우고 무엇을 남기는지 적어 두고, 지우는 것은 한 번 더 묻는다
//  · 키와 앱 인식기는 저절로 지우지 않는다: 키는 다시 볼 수 없고, 앱 인식기는 다시 받는 데 오래 걸린다
function askFirst(title, lines, yes, f, more) {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cfT' }, h('h2', { id: 'cfT' }, title), lines.map(x => h('p', null, x)), more || null,
    h('div', { class: 'dlgbtns' }, h('button', { id: 'cfNo', class: 'btn', type: 'button', onclick: closeDialog }, '그대로 두기'), h('button', { id: 'cfYes', class: 'btn danger', type: 'button', onclick: () => { closeDialog(); f(); } }, yes))));
}
// 대화를 모두 버리고 빈 대화로. 뒤늦게 적힌 말이 되살리지 않게 표시해 둔다(GONE)
function dropTalks() { for (const c of [store.cur, ...store.past]) if (c) GONE.add(c); resetTurn(); store.past = []; store.cur = newConv(store.sit, Date.now()); }
const askWipe = () => askFirst('대화를 모두 지울까요?', [`지금 대화와 지난 대화, 모두 ${allTalks().length}개를 이 브라우저에서 지워요. 되돌릴 수 없어요.`, '설정과 키는 그대로예요.'], '모두 지우기', () => { dropTalks(); save(); toast('대화를 모두 지웠어요.'); redraw(); });
// 처음 값과 다른 설정의 이름들
const SET_NAME = { viaEn: '영어도 보기', sex: '말하는 사람', place: '어디 말', mode: '번역 방식', nopt: '답 보기 수', mt: '간이 번역', eng: '알아듣기', kit: '', listen: '상대 말 듣기', flowAsk: '듣는 중에도 답 보기', auto: '저절로 다시 듣기', koAuto: '자동 말하기', mine: '내 우리말 알아듣기', way: '누가 옮길지', read: '발음', vSrc: '목소리', dvoice: '목소리', gvoice: '목소리', rate: '말하는 빠르기', size: '글자 크기', theme: '밝기', keep: '기록 남기기' };
const firstSet = () => freshStore({}).settings;
const setDiff = () => { const d = firstSet(); return [...new Set(Object.keys(SET_NAME).filter(k => store.settings[k] !== d[k]).map(k => SET_NAME[k]).filter(Boolean))]; };
function afterReset() { T.autoOff = false; KIT.slow = false; applyLook(); loadVoices(); save(); }
function askSettings() {
  const names = setDiff();
  if (!names.length) { toast('설정이 이미 모두 처음 값이에요.'); return; }
  askFirst('설정을 처음 값으로 돌릴까요?', [`돌아가는 것: ${names.join(', ')}`, '대화, 내 소개와 용어, 키는 그대로예요.'], '처음 값으로', () => { const { me, terms } = store.settings; Object.assign(store.settings, firstSet(), { me, terms }); afterReset(); toast('설정을 처음 값으로 돌렸어요.'); redraw(); });
}
function askAll() {
  const has = [AI.key ? 'Claude' : '', GC.key ? '구글' : ''].filter(Boolean), box = h('input', { type: 'checkbox', id: 'cfKeys' });
  askFirst('모두 지우고 처음부터 할까요?', [`대화 ${allTalks().length}개, 설정, 내 소개와 용어, 오늘 메모를 지워요. 되돌릴 수 없어요.`], '모두 지우기', () => {
    const keys = box.checked, use = store.use;
    dropTalks();
    store = freshStore({});
    if (!keys) store.use = use;                            // 키를 그대로 두면 이번 달에 쓴 양도 이어서 센다
    store.cur = newConv(store.sit, Date.now());
    if (keys) { AI.key = ''; AI.err = ''; AI.keep(); GC.key = ''; GC.voices = []; GC.err = ''; GC.keep(); }
    try { localStorage.removeItem(A2HS_KEY); } catch (e) { /* 무시 */ }
    Object.assign(EX, { sit: '', g: 0 }); DRILL.sit = '';
    afterReset();
    go('talk');
    toast(keys ? '모두 지웠어요. 키도 다시 넣어야 해요.' : '처음 상태로 돌렸어요.', 3500);
  }, has.length ? h('label', { class: 'srow', for: 'cfKeys' }, h('div', null, h('b', null, `${has.join('·')} 키도 지우기`), h('small', null, '지우면 키를 다시 넣어야 해요. 그대로 두려면 비워 두세요.')), box) : null);
}
function resetSection() {
  const n = allTalks().length, now = !!store.cur && store.cur.items.length > 0, keep = store.settings.keep;
  const row = (id, name, sub, f, off, cls = '') => h('button', { id, class: 'rsrow ' + cls, type: 'button', disabled: off, onclick: f }, h('b', null, name), h('small', null, sub));
  return [h('p', { class: 'muted' }, '무엇을 처음으로 돌릴지 고르세요. 지우기 전에 한 번 더 물어요.'),
    row('rsTalk', '지금 대화 비우기', !now ? '지금은 비울 대화가 없어요.' : keep ? '화면을 비우고 새 대화를 시작해요. 하던 대화는 ‘지난 대화’에 남아요.' : '화면을 비우고 새 대화를 시작해요. 기록을 남기지 않으므로 하던 대화는 사라져요.', keep ? newTalk : () => askFirst('지금 대화를 비울까요?', ['기록을 남기지 않으므로 하던 대화는 사라져요. 되돌릴 수 없어요.'], '비우기', newTalk), !now),
    row('rsLogs', '대화 기록 모두 지우기', n ? `지금 대화와 지난 대화, 모두 ${n}개를 지워요.` : '지울 대화가 없어요.', askWipe, !n),
    row('rsSet', '설정을 처음 값으로', '번역 방식, 듣기, 목소리, 화면이 처음 값으로 돌아가요. 대화, 내 소개와 용어, 키는 그대로예요.', askSettings),
    row('rsAll', '모두 지우고 처음부터', '대화, 설정, 내 소개와 용어, 오늘 메모를 모두 지워요.', askAll, false, 'danger'),
    ownCan() && KIT.ear.st !== 'need' ? h('p', { class: 'fine' }, `받아 둔 인식기와 번역기(${kitDisk()}MB)는 지우지 않아요. 지우려면 설정의 ‘듣기’에서 지우세요.`) : null];
}
