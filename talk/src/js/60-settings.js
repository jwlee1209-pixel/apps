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
const TRY = 'Nice to meet you. Thank you for your time today.';
// 다시 그려도 보던 자리를 지킨다
function redraw() { const y = window.scrollY; viewSettings(VIEW_ARG, true); window.scrollTo(0, y); }
const setIt = (k, v, after) => { store.settings[k] = v; save(); if (after) after(); redraw(); };

// 칸 { id(열 때 쓰는 이름), name, body 내용, now 목록에 보일 지금 값 }. 묶음마다 사이를 띄운다
const SETS = [
  [{ id: 'ai', name: '번역과 답 보기', body: () => aiSection(), now: () => `${IN_CLAUDE ? (aiOn() ? '내 Claude 계정' : CL.sampleReady ? '쓸 수 없음' : '연결하는 중') : AI.key ? (AI.err ? '키 확인 필요' : aiRest() ? '이 기기 안에서(인터넷 없음)' : 'Claude 연결됨') : koNow() || koSoon() ? '앱 번역기' : mtOn() ? '간이 번역' : '연결 안 됨'} · ${aiMode() === 'best' ? '꼼꼼하게' : '빠르게'}` },
    { id: 'hear', name: '듣기', body: () => listenSection(), now: () => `${store.settings.listen === 'flow' ? '계속 듣기' : '한마디씩'} · ${{ dict: 'Claude 음성 입력', own: '앱 인식기', sr: '브라우저 인식기' }[micKind('en')] || '마이크 못 씀'}` },
    { id: 'ko', name: '우리말로 말하기', body: () => koSection(), now: () => `자동 말하기 ${store.settings.koAuto ? '켜짐' : '꺼짐'}` },
    { id: 'off', name: '인터넷 없이 쓰기', body: () => offSection(), now: () => (!ownCan() ? '웹 판에서 돼요' : JOB.on ? '받는 중' : !KIT.ear.st ? '' : KITS.every(kitGot) ? '받아 둠' : KITS.some(kitGot) ? '일부만 받아 둠' : '받지 않음') },
    { id: 'voice', name: '영어 목소리', body: () => voiceSection(), now: () => `${{ claude: 'Claude', gc: '구글' }[engine()] || '기기'} · ${store.settings.rate.toFixed(2)}배` },
    { id: 'me', name: '내 소개와 용어', body: () => meSection(), now: () => (store.settings.me.trim() || store.settings.terms.trim() ? '적어 둠' : '비어 있음') }],
  [{ id: 'look', name: '화면', body: () => lookSection(), now: () => `글자 ${{ m: '보통', l: '크게', xl: '아주 크게' }[store.settings.size]} · ${{ auto: '밝기 자동', light: '밝게', dark: '어둡게' }[store.settings.theme] || '밝기 자동'}` },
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
    h('p', { class: 'fine foot' }, `영어 통역 v${APP_VER}`));
  if (!KIT.ear.st) kitCheck(); else { paintKitSet(); paintOff(); }
  if (arg === 'key' && !again) { const k = $('#aiKey'); if (k) { k.scrollIntoView({ block: 'center' }); k.focus({ preventScroll: true }); } }
}
function lookSection() {
  const S = store.settings;
  return [setRow('글자 크기', '', seg('글자 크기', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], S.size, v => setIt('size', v, applyLook))),
    setRow('밝기', '', seg('밝기', [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => setIt('theme', v, applyLook)))];
}

// ── 번역과 답 보기 ──
function aiSection() {
  const S = store.settings, box = h('div', { id: 'aiSet' });
  if (IN_CLAUDE) {
    box.append(h('p', { class: 'muted' }, CL.sample && !CL.sampleOff ? '내 Claude 계정으로 번역하고 답 보기를 만들어요. 따로 넣을 키는 없고, 내 Claude 사용량을 조금 써요.' : CL.sampleOff || (CL.sampleReady ? '이 화면에서는 Claude에게 물을 수 없어요.' : 'Claude에 연결하는 중이에요.')));
    if (CL.perm) box.append(h('div', { class: 'row' }, h('button', { id: 'permBtn', class: 'btn small', type: 'button', onclick: managePerm }, '권한 보기')));
  } else box.append(...keyBox());
  const best = aiMode() === 'best';
  box.append(setRow('방식', best ? (IN_CLAUDE ? '번역을 먼저 빠르게 보여 주고, 답 보기는 더 나은 모델로 만들어요. 답 보기가 몇 초 늦어요.' : '번역을 먼저 보여 주고, 답 보기는 Sonnet이 만들어요. 몇 초 늦고 값이 더 들어요.') + (S.listen === 'flow' || S.koAuto ? ` ${[S.listen === 'flow' ? '계속 듣기의 번역' : '', S.koAuto ? '자동 말하기' : ''].filter(Boolean).join('과 ')}${S.koAuto ? '는' : '은'} 늘 빠르게 해요.` : '') : '번역과 답 보기를 가장 빨리 만들어요.',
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
    toggleRow('optMt', '간이 번역(무료 번역 서버)', (S.mt ? '키가 없을 때 무료 번역 서버로도 번역해요.' : '켜기 전에 안내를 보여 드려요.') + (ownCan() ? ' 상대 말은 앱 번역기가 먼저 맡고, 내 우리말을 영어로 바꿀 때 주로 써요.' : ' 답 보기는 기본 문장이에요.'), 'mt', on => { if (on) { store.settings.mt = false; save(); redraw(); openMt(); } else redraw(); })].filter(Boolean);
}
// 키 없이 쓰기: 앱 인식기와 앱 번역기를 받는 길이 먼저. 받지 못하는 브라우저거나 받고 싶지 않으면 무료 번역 서버
function openFree() {
  if (!ownCan()) { openMt(); return; }
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'freeT' },
    h('h2', { id: 'freeT' }, SR_CLASS ? '키 없이 쓰기' : '앱 인식기 받기'),
    h('p', null, '앱 인식기와 앱 번역기를 이 기기에 받아요. 빠르거나 먼 말도 영어로 이어 적고 우리말로 보여 줘요. 소리와 글이 밖으로 나가지 않고, 돈도 한도도 없어요.'),
    h('p', { class: 'muted' }, `처음 한 번 약 ${kitMiss()}MB${cellNow() ? '예요. 지금은 휴대폰 데이터로 이어져 있으니 와이파이에서 받는 것이 좋아요' : '를 받아요. 와이파이에서 받으세요'}. 그 뒤로는 인터넷이 없어도 돼요. 답 보기는 앱에 든 기본 문장이 나와요.`),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'freeNo', class: 'btn', type: 'button', onclick: closeDialog }, '닫기'),
      SR_CLASS && !mtOn() ? h('button', { id: 'freeMt', class: 'btn', type: 'button', onclick: openMt }, '받지 않고 쓰기') : null,
      h('button', { id: 'freeGo', class: 'btn primary', type: 'button', onclick: () => { store.settings.eng = ''; closeDialog(); kitGet(); } }, '받기'))));
}
// 켜기 전에 무엇이 어디로 가는지 알린다
function openMt() {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mtT' },
    h('h2', { id: 'mtT' }, '간이 번역'),
    h('p', null, '들린 영어 문장이 MyMemory라는 무료 번역 서버로 가요. 이름·금액·계약처럼 남이 보면 안 되는 이야기에는 쓰지 마세요.'),
    h('p', { class: 'muted' }, '번역이 거칠고 하루에 쓸 수 있는 양이 정해져 있어요. 답 보기는 앱에 든 기본 문장이 나와요. 컴퓨터의 크롬·엣지에 번역기가 들어 있으면 그것을 먼저 써요.'),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'mtNo', class: 'btn', type: 'button', onclick: closeDialog }, '쓰지 않기'),
      h('button', { id: 'mtYes', class: 'btn primary', type: 'button', onclick: () => { store.settings.mt = true; save(); warmMt(); closeDialog(); toast('간이 번역을 켰어요.'); refreshView(); } }, '켜기'))));
}

// ── 듣기 ──
function listenSection() {
  const S = store.settings, mic = !!micKind('en');
  return [
    mic ? null : h('p', { class: 'muted' }, IN_CLAUDE ? (CL.dictReady ? '이 화면에서는 마이크를 쓸 수 없어요. 컴퓨터의 크롬·엣지나 Claude 데스크톱 앱에서 열거나, 휴대폰에서는 웹 판을 쓰세요.' : '마이크를 쓸 수 있는지 알아보는 중이에요.') : '이 브라우저는 음성 인식이 안 돼요. 크롬에서 열어 주세요.'),
    IN_CLAUDE ? (mic ? webCard() : null) : h('div', { id: 'kitSet' }),
    setRow('상대 말 듣기', S.listen === 'flow' ? '단추를 다시 누를 때까지 들으면서 바로 번역해요. 다시 누르면 답 보기가 나와요.' : '말이 멈추면 듣기를 끝내고 한꺼번에 번역해요.', seg('상대 말 듣기', [['flow', '계속 듣기'], ['turn', '한마디씩']], S.listen, v => setIt('listen', v))),
    S.listen === 'flow' ? toggleRow('optFlowAsk', '듣는 중에도 답 보기', '상대가 묻거나 말을 멈추면 단추를 누르지 않아도 답 보기를 만들어요.', 'flowAsk') : null,
    IN_CLAUDE ? null : toggleRow('optAuto', '내가 말한 뒤 저절로 다시 듣기', '마이크를 한 번 허락한 뒤부터', 'auto', () => { T.autoOff = false; }),
    setRow('상대 영어', '', seg('상대 영어', [['us', '미국'], ['gb', '영국']], S.accent, v => setIt('accent', v, loadVoices)))];
}

// ── 우리말로 말하기 ──
function koSection() {
  const mic = !!micKind('ko') || IN_CLAUDE && !CL.dictReady;
  return [mic ? null : h('p', { class: 'muted' }, '이 화면에서는 우리말을 알아들을 수 없어요. 크롬에서 열거나 ‘글로 쓰기’를 쓰세요.'),
    myReady() && SR_CLASS ? setRow('알아듣기', store.settings.mine === 'own' ? '앱의 우리말 인식기가 이 기기 안에서 알아들어요. 소리가 밖으로 나가지 않아요.' : `브라우저 인식기가 ${SRV}로 보내 알아들어요. 인터넷이 없어 안 되면 앱의 우리말 인식기로 들어요.`, seg('우리말 알아듣기', [['', '브라우저 먼저'], ['own', '앱 인식기']], store.settings.mine, v => setIt('mine', v))) : null,
    toggleRow('optKoAuto', '자동 말하기', '켜면 우리말이 멈추자마자 영어로 말해요. 끄면 영어 문장 셋을 보여 드리고, 고른 것을 말해요.', 'koAuto'),
    h('p', { class: 'fine' }, '켜 두면 잘못 알아들은 말도 그대로 나가요. 돈·약·계약 이야기는 끄고 보면서 고르세요. 글로 쓴 말은 늘 고른 뒤에 말해요. 인터넷이 없을 때는 기계 번역이라 더 자주 틀려요. 어긋나 보이는 문장은 말하지 않고 먼저 보여 드려요.')];
}

// 상대 말을 무엇으로 알아들을지: 앱 인식기(이 기기 안) · 브라우저 인식기. 받아 둔 것과 시험해 보기
const SRV = /Edg\//.test(navigator.userAgent) ? '마이크로소프트 서버' : A2ENV.ios || !CHROME_VER && /Safari/.test(navigator.userAgent) ? '애플 서버' : '구글 서버';      // 브라우저 인식기가 소리를 보내는 곳
function paintKitSet() {
  const box = $('#kitSet'), S = store.settings, E = KIT.ear, O = KIT.ko;
  if (!box || !E.st) return;
  const web = !ownCan() || SR_CLASS && S.eng === 'web', busy = [E, O].find(K => K.st === 'load' || K.st === 'boot') || (JOB.on ? KIT[JOB.list.find(k => KIT[k].st === 'load')] : null), bad = [E, O].find(K => K.st === 'bad'), need = E.st === 'need' || O.st === 'need', key = [web, busy && kitWord(busy), bad && bad.err, need && kitMiss(), kitDisk(), E.st === 'ok', KIT.slow].join('|');
  if (box.key === key) return;
  box.key = key;
  const btn = (id, label, f, cls = '') => h('button', { id, class: 'btn small ' + cls, type: 'button', onclick: f }, label);
  box.replaceChildren(...[
    setRow('알아듣기', web ? `브라우저가 소리를 ${SRV}로 보내 글로 바꿔요. 가까이 대고 하는 말에 맞춘 것이라 빠르거나 먼 말은 자주 놓쳐요.` : '앱이 소리를 직접 받아 이 기기 안에서 글로 바꿔요. 빠르거나 먼 말도 이어서 적고, 소리는 밖으로 나가지 않아요. 글은 말보다 1~2초 늦게 나와요.',
      ownCan() && SR_CLASS ? seg('알아듣기', [['', '앱 인식기'], ['web', '브라우저 인식기']], S.eng === 'web' ? 'web' : '', v => { KIT.slow = false; setIt('eng', v); }) : null),
    !ownCan() ? h('p', { class: 'fine' }, '이 브라우저에서는 앱 인식기를 쓸 수 없어요. 새 크롬·엣지·사파리에서 웹 주소로 열면 쓸 수 있어요.')
      : web ? null : h('div', { class: 'kitst' },
        h('p', { class: 'stat' + (bad ? ' bad' : busy || need ? '' : ' good'), id: 'kitStat', role: 'status' }, bad ? `${kitMine(bad === E ? 'ear' : 'ko')}를 받거나 켜지 못했어요(${bad.err}).` : busy ? kitWord(busy) + (busy.st === 'load' ? '. 다른 화면에 있어도 이어서 받아요.' : '') : need ? `${E.st === 'need' ? '아직 받지 않았어요' : '앱 번역기를 받으면 우리말 초벌이 바로 나와요'}. 처음 한 번 약 ${kitMiss()}MB이니 와이파이에서 받으세요.` : KIT.slow ? '이 기기에서는 말을 따라가지 못해 이번에는 브라우저 인식기로 들어요.' : `받아 두었어요(${kitDisk()}MB). 인터넷이 없어도 상대 말을 알아듣고 옮겨요.${enHere() ? '' : ' 내 우리말까지 옮기려면 ‘인터넷 없이 쓰기’에서 더 받으세요.'}`),
        h('div', { class: 'row' }, bad || need && !busy ? btn('kitGo2', bad ? '다시 받기' : '받기', kitGet, 'primary') : null, E.st === 'have' || E.st === 'ok' ? btn('kitTry', '시험해 보기', openTrial) : null, !busy && !need && !bad ? btn('kitDel', '받아 둔 것 지우기', askErase, 'ghost danger') : null)),
    web ? null : h('details', { class: 'howto' }, h('summary', null, '앱 인식기에 쓰인 것'), h('p', { class: 'fine' }, '음성 인식은 Kroko ASR Community 영어 모형(Banafo, CC BY-SA)과 ONNX Runtime(MIT), 번역은 Mozilla Firefox Translations 영한·한영 모형과 Bergamot(MPL 2.0), 우리말 인식은 k2 zipformer(KsponSpeech, Apache 2.0)와 Silero VAD(MIT)예요. 모형은 허깅페이스에서 받아요. 영어 귀 트기와 함께 써서 한쪽에서 받아 두면 다시 받지 않아요. ', linkTo('asr/NOTICE.txt', '자세한 목록')))].filter(Boolean));
}
// ── 인터넷 없이 쓰기 ── 받아 둘 것 넷과 지금 상태, 기기에 든 영어 목소리, 떠나기 전에 해 볼 것
function offSection() {
  if (!ownCan()) return [h('p', { class: 'muted' }, IN_CLAUDE ? '이 창(Claude 판)은 인터넷이 있어야 해요. 휴대폰에서 웹 판을 열어 받아 두면 비행기 안에서도 쓸 수 있어요.' : '이 브라우저나 파일 판에서는 받아 둘 수 없어요. 휴대폰의 크롬에서 웹 판을 여세요. 예시 문구와 앱에 든 문장은 여기서도 인터넷 없이 돼요.'), h('div', { class: 'row' }, h('a', { class: 'btn small', href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판 열기'))];
  return [h('p', { class: 'muted' }, '받아 두면 비행기 안이나 로밍을 끈 곳에서도 상대 말을 알아듣고, 내 우리말을 영어로 말해요. 떠나기 전에 와이파이에서 받으세요.'),
    h('div', { id: 'offSet' }), offVoice(),
    h('details', { class: 'howto', open: true }, h('summary', null, '떠나기 전에 해 볼 것'), h('ol', null, h('li', null, '위에서 ‘모두 받아 두기’를 눌러 다 받아요.'), h('li', null, '비행기 모드를 켜고 와이파이도 끈 뒤, 이 앱을 닫았다가 다시 열어요.'), h('li', null, '‘우리말로 말하기’를 눌러 한마디 해 보고, 영어 소리가 나는지 들어요.'))),
    h('details', { class: 'howto' }, h('summary', null, '인터넷이 없을 때 되는 것과 안 되는 것'), h('ul', { class: 'where' }, h('li', null, '되는 것: 상대 영어 듣고 우리말로 보기, 우리말을 영어로 바꿔 말하기, 예시 문구, 기본 답 보기, 기기 목소리.'), h('li', null, '안 되는 것: Claude의 번역과 답 보기, 구글 목소리, 간이 번역.'), h('li', null, '기계 번역이라 Claude보다 자주 틀려요. 특히 길거나 낯선 문장이 그래요. 짧게 끊어 말하면 나아져요.')))];
}
function paintOff() {
  const box = $('#offSet');
  if (!box || !KIT.ear.st) return;
  const st = k => { const K = KIT[k]; return kitDied(k) ? 'died' : K.st === 'load' && K.miss || JOB.on && JOB.list.includes(k) && K.st === 'need' ? 'load' : K.st === 'bad' ? 'bad' : kitGot(k) ? 'have' : 'need'; }, sts = KITS.map(st), need = KITS.filter((k, i) => sts[i] === 'need' || sts[i] === 'bad' && KIT[k].miss || sts[i] === 'load'), busy = JOB.on || sts.includes('load'), K0 = KITS.map(k => KIT[k]).find(K => K.st === 'load' && K.miss);
  const key = sts.join() + (busy && K0 ? kitWord(K0) : '') + kitMiss(KITS);
  if (box.key === key) return;
  box.key = key;
  const size = {}, seen = new Set();                       // 여럿이 함께 쓰는 실행기는 처음 것에만 센다 → 더하면 단추의 크기와 같다
  for (const k of KITS) { size[k] = mb(KIT[k].files.reduce((a, f) => a + (seen.has(f.sha) ? 0 : f.miss === undefined ? f.dl : f.miss), 0)); for (const f of KIT[k].files) seen.add(f.sha); }
  const word = (k, x) => ({ have: '받아 둠', load: KIT[k].st === 'load' ? `받는 중 ${kitPct(KIT[k])}%` : '기다리는 중', bad: KIT[k].miss ? '받다가 멈춤' : '켜지 못함', died: '켜지 못함', need: `${size[k]}MB` })[x];
  box.replaceChildren(h('ul', { class: 'packs' }, KITS.map((k, i) => h('li', { dataset: { k, st: sts[i] } }, h('div', null, h('b', null, kitMine(k)), h('small', null, KIT_FOR[k])), h('span', null, sts[i] === 'have' ? icEl('check', 18) : null, word(k, sts[i]))))),
    h('p', { class: 'stat' + (sts.includes('bad') || sts.includes('died') ? ' bad' : !need.length ? ' good' : ''), id: 'offStat', role: 'status' }, busy ? `${K0 ? kitWord(K0) : '받는 중'}. 다른 화면에 있어도 이어서 받아요.` : sts.includes('died') ? '켜다가 화면이 꺼진 적이 있어 쓰지 않고 있어요. 이 기기의 기억 자리가 모자랄 수 있어요. 다른 앱을 닫고 ‘다시 해 보기’를 누르세요.'
      : sts.includes('bad') ? `${KITS.map(k => KIT[k]).find(K => K.st === 'bad').err}. 다시 해 보세요. 받은 데서 이어서 받아요.` : need.length ? '' : `모두 받아 두었어요(${kitDisk()}MB). 인터넷이 없어도 돼요.`),
    busy ? '' : h('div', { class: 'row' }, need.length || sts.includes('bad') || sts.includes('died') ? h('button', { id: 'offGo', class: 'btn primary', type: 'button', onclick: () => { store.settings.eng = ''; kitPack(); paintOff(); } }, sts.includes('died') || !need.length ? '다시 해 보기' : `모두 받아 두기(약 ${kitMiss(KITS)}MB)`) : null, KITS.some(kitGot) ? h('button', { id: 'offDel', class: 'btn small ghost danger', type: 'button', onclick: askErase }, '받아 둔 것 지우기') : null),
    !busy && need.length && cellNow() ? h('p', { class: 'fine' }, '지금은 휴대폰 데이터로 이어져 있어요. 와이파이에서 받는 것이 좋아요.') : '');
}
// 인터넷이 없을 때 쓸 영어 목소리가 이 기기에 들어 있는지
function offVoice() {
  const n = nearVoices(), play = () => { const v = n.find(x => x.voiceURI === store.settings.dvoice) || n[0]; if (!v) { toast('이 기기에 든 영어 목소리를 찾지 못했어요.'); return; } stopSpeak(); PLAY.on = true; devSay(TRY, store.settings.rate, PLAY.gen, v); };
  return setRow('영어 목소리', !hasSynth ? '이 브라우저는 소리를 낼 수 없어요.' : n.length ? `이 기기의 목소리로 말해요(${voiceLabel(n[0])}). 비행기 모드에서도 소리가 나는지 한번 들어 보세요.` : '이 기기에 든 영어 목소리를 찾지 못했어요. 휴대폰 설정에서 ‘글자 읽어주기(TTS)’를 찾아 영어 음성을 내려받아 두세요.', n.length ? h('button', { id: 'offVoice', class: 'btn small', type: 'button', onclick: play }, icEl('sound', 17), '들어 보기') : null);
}
function askErase() {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'delT' }, h('h2', { id: 'delT' }, '받아 둔 것을 지울까요?'),
    h('p', null, `인식기와 번역기(${kitDisk()}MB)를 이 브라우저에서 모두 지워요. 인터넷이 없으면 쓸 수 없게 돼요. 앱 인식기와 앱 번역기는 영어 귀 트기와 함께 쓰는 것이라 그 앱에서도 다시 받아야 해요. 대화와 설정은 그대로예요.`),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'delNo', class: 'btn', type: 'button', onclick: closeDialog }, '그대로 두기'),
      h('button', { id: 'delYes', class: 'btn danger', type: 'button', onclick: async () => { closeDialog(); store.settings.kit = store.settings.pack = 'no'; save(); await kitErase(); toast('지웠어요. 다시 쓰려면 ‘받기’를 누르세요.', 4000); } }, '지우기'))));
}
// 시험해 보기: 지어낸 뉴스 20초를 틀면서 그 소리를 그대로 인식기에 넣는다(마이크를 쓰지 않고 저장하지 않는다). 이 기기가 빠른 말을 따라가는지 알려 준다
async function openTrial() {
  quitMic(); hush();
  const cx = new AC(), out = cx.createMediaStreamDestination(), box = h('div', { id: 'trialTx', class: 'trial', role: 'log' }), stat = h('p', { id: 'trialSt', class: 'stat', role: 'status' }, '인식기를 켜는 중이에요…');
  if (cx.resume) cx.resume().catch(() => {});
  let gone = false;
  const row = () => { const r = h('div', null, h('p', { class: 'en', lang: 'en' }), h('p', { class: 'ko' })); box.append(r); return r; };
  let live = row();
  const cut = pieceCutter(t => { const r = live, en = toDigits(t); r.firstChild.textContent = cleanEn(en); live = row(); if (KIT.ko.st !== 'need') kitLoad('ko').then(ok => ok ? mtOwn(en, '') : '').then(k => { r.lastChild.textContent = k; box.scrollTop = box.scrollHeight; }).catch(() => {}); });
  const m = ownMic({ track: out.stream.getAudioTracks()[0], onHeard: (w, till) => { cut.add(w); cut.till(till); live.firstChild.textContent = toDigits(cut.rest()); box.scrollTop = box.scrollHeight; },
    onEnd: code => {
      cut.flush(); cx.close().catch(() => {});
      if (gone) return;
      const x = m.rtf() ? 1 / m.rtf() : 0;
      stat.className = 'stat ' + (code === 'own-fail' || x < 1.3 ? 'bad' : 'good');
      stat.textContent = code === 'own-fail' ? `앱 인식기를 켜지 못했어요(${KIT.ear.err}).` : `이 기기는 말하는 빠르기의 ${x < 10 ? x.toFixed(1) : Math.round(x)}배로 알아들어요. ${x < 1.3 ? '느린 편이라 글이 밀릴 수 있어요. 밀리면 ‘브라우저 인식기’를 고르세요.' : '빠른 뉴스도 밀리지 않아요.'}`;
    } });
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'trialT' }, h('h2', { id: 'trialT' }, '시험해 보기'), h('p', { class: 'muted' }, '지어낸 뉴스 20초를 들려주고, 이 기기가 얼마나 빨리 알아듣는지 봐요. 마이크는 쓰지 않아요.'), box, stat,
    h('div', { class: 'dlgbtns' }, h('button', { id: 'trialNo', class: 'btn', type: 'button', onclick: closeDialog }, '닫기'))), () => { gone = true; m.stop('aborted'); cx.close().catch(() => {}); });
  try {
    const a = await cx.decodeAudioData(await (await fetch(kitFile('', 'news.mp3').at[0])).arrayBuffer());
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
  const S = store.settings, eng = engine(), box = h('div', { id: 'voiceSet' });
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
    if (/^sk-ant-/.test(k)) { stat.textContent = 'Claude 키예요. 설정의 ‘번역과 답 보기’에 넣어 주세요.'; stat.className = 'stat bad'; return; }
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
  return [h('p', { class: 'muted' }, '답 보기를 만들 때 참고해요. 쓰지 않아도 돼요.'),
    h('label', { class: 'lbl', for: 'setMe' }, '내 소개'), area('setMe', 'me', 3, '예: 하는 일, 자주 만나는 사람, 잘 아는 분야', ME_MAX),
    h('label', { class: 'lbl', for: 'setTerms' }, '용어(한 줄에 하나)'), area('setTerms', 'terms', 3, '예: lead time=납기', TERMS_MAX),
    h('p', { class: 'fine' }, '경마장·목장처럼 말과 관련된 상황에서는 1세마, 부마, 조교 같은 낱말을 앱이 알아서 맞춰요.')];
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
    IN_CLAUDE ? [h('li', null, '소리는 Claude의 음성 입력이 글로 바꿔요. 이 화면은 소리를 받지 않아요.'), h('li', null, '글과 최근 여덟 마디, 내 소개·메모는 번역과 답 보기를 만들려고 Claude로 보내요.')]
      : [h('li', null, '상대 말: 앱 인식기를 받아 두었으면 소리가 이 기기 밖으로 나가지 않아요. 브라우저 인식기로 들을 때는 브라우저가 소리를 구글 같은 회사의 서버로 보내 글로 바꿔요.'), h('li', null, '내 우리말: 브라우저 인식기가 먼저 맡아요. 인터넷이 없어 앱의 우리말 인식기로 들을 때는 소리가 밖으로 나가지 않아요.'), h('li', null, 'Claude 키를 넣었으면 글과 최근 여덟 마디, 내 소개·메모를 번역과 답 보기를 만들려고 Claude로 보내요. 앱 번역기와 우리말→영어 번역기는 이 기기 안에서 옮겨요.'), h('li', null, '간이 번역을 켰을 때만 문장이 MyMemory로, 구글 목소리를 켰을 때만 말할 영어가 구글로 가요.')],
    h('li', null, IN_CLAUDE ? '대화 기록과 설정은 이 브라우저에만 있어요.' : '대화 기록·키·설정은 이 브라우저에만 있어요.'), h('li', null, '상대에게 통역 앱을 쓴다고 먼저 알려 주세요. 첫 화면의 ‘통역 앱을 쓴다고 알리기’를 누르면 앱이 대신 말해요.'));
}

// ── 초기화 ── 무엇을 지우고 무엇을 남기는지 적어 두고, 지우는 것은 한 번 더 묻는다
//  · 키와 앱 인식기는 저절로 지우지 않는다: 키는 다시 볼 수 없고, 앱 인식기는 영어 귀 트기와 함께 쓴다
function askFirst(title, lines, yes, f, more) {
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cfT' }, h('h2', { id: 'cfT' }, title), lines.map(x => h('p', null, x)), more || null,
    h('div', { class: 'dlgbtns' }, h('button', { id: 'cfNo', class: 'btn', type: 'button', onclick: closeDialog }, '그대로 두기'), h('button', { id: 'cfYes', class: 'btn danger', type: 'button', onclick: () => { closeDialog(); f(); } }, yes))));
}
// 대화를 모두 버리고 빈 대화로. 뒤늦게 적힌 말이 되살리지 않게 표시해 둔다(GONE)
function dropTalks() { for (const c of [store.cur, ...store.past]) if (c) GONE.add(c); resetTurn(); store.past = []; store.cur = newConv(store.sit, Date.now()); }
const askWipe = () => askFirst('대화를 모두 지울까요?', [`지금 대화와 지난 대화, 모두 ${allTalks().length}개를 이 브라우저에서 지워요. 되돌릴 수 없어요.`, IN_CLAUDE ? '설정은 그대로예요.' : '설정과 키는 그대로예요.'], '모두 지우기', () => { dropTalks(); save(); toast('대화를 모두 지웠어요.'); redraw(); });
// 처음 값과 다른 설정의 이름들
const SET_NAME = { mode: '번역 방식', nopt: '답 보기 수', mt: '간이 번역', eng: '알아듣기', kit: '', listen: '상대 말 듣기', flowAsk: '듣는 중에도 답 보기', auto: '저절로 다시 듣기', koAuto: '자동 말하기', mine: '우리말 알아듣기', pack: '', accent: '상대 영어', vSrc: '목소리', dvoice: '목소리', cvoice: '목소리', gvoice: '목소리', rate: '말하는 빠르기', size: '글자 크기', theme: '밝기', keep: '기록 남기기' };
const firstSet = () => freshStore({}).settings, KEPT = IN_CLAUDE ? '대화, 내 소개와 용어는 그대로예요.' : '대화, 내 소개와 용어, 키는 그대로예요.';
const setDiff = () => { const d = firstSet(); return [...new Set(Object.keys(SET_NAME).filter(k => store.settings[k] !== d[k]).map(k => SET_NAME[k]).filter(Boolean))]; };
function afterReset() { T.autoOff = false; KIT.slow = false; applyLook(); loadVoices(); save(); }
function askSettings() {
  const names = setDiff();
  if (!names.length) { toast('설정이 이미 모두 처음 값이에요.'); return; }
  askFirst('설정을 처음 값으로 돌릴까요?', [`돌아가는 것: ${names.join(', ')}`, KEPT], '처음 값으로', () => { const { me, terms } = store.settings; Object.assign(store.settings, firstSet(), { me, terms }); afterReset(); toast('설정을 처음 값으로 돌렸어요.'); redraw(); });
}
function askAll() {
  const has = [AI.key ? 'Claude' : '', !IN_CLAUDE && GC.key ? '구글' : ''].filter(Boolean), box = h('input', { type: 'checkbox', id: 'cfKeys' });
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
    row('rsSet', '설정을 처음 값으로', `번역 방식, 듣기, 목소리, 화면이 처음 값으로 돌아가요. ${KEPT}`, askSettings),
    row('rsAll', '모두 지우고 처음부터', '대화, 설정, 내 소개와 용어, 오늘 메모를 모두 지워요.', askAll, false, 'danger'),
    ownCan() && KIT.ear.st !== 'need' ? h('p', { class: 'fine' }, `받아 둔 앱 인식기(${kitDisk()}MB)는 지우지 않아요. 지우려면 설정의 ‘듣기’에서 ‘받아 둔 것 지우기’를 누르세요.`) : null];
}
