// ───────────────────────── 고르고 적는 자리(아래에서 올라오는 창) ─────────────────────────
// 자리 고르기 · 상대 말 고르기 · 속마음 고르기 · 고치기 · 크게 보기 · 대화 맺기 · 메뉴 · 듣기 안내
const sheet = (id, title, ...kids) => h('div', { class: 'dlgbox sheetbox', id, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgT' }, h('div', { class: 'sheethead' }, h('h2', { id: 'dlgT' }, title), iconBtn('sheetX', '닫기', 'close', closeDialog)), ...kids);
const openSheet = (id, title, kids, onClose) => openDialog(sheet(id, title, ...kids), onClose, 'sheet');
// 갈래 단추 줄과 그 갈래의 목록
function chooser(groups, now, rowsOf1) {
  const list = h('div', { class: 'rows' }), bar = h('div', { class: 'chips scroll', role: 'tablist', 'aria-label': '갈래' }), draw = g => { bar.replaceChildren(...groups.map(x => h('button', { type: 'button', role: 'tab', 'aria-selected': String(x === g), class: x === g ? 'on' : '', onclick: () => { draw(x); const b = $('.on', bar); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } } }, x))); list.replaceChildren(...rowsOf1(g)); };
  draw(now);
  return [bar, list];
}
const rowBtn = (text, onclick, sub, cls = '') => h('button', { type: 'button', class: ('rowbtn ' + cls).trim(), onclick }, h('span', null, text, sub ? h('small', null, sub) : null));
// 한 줄 적고 누르는 칸
function askField(id, label, ph, yes, onYes, value = '', max = 300) {
  const ta = h('textarea', { id, rows: '2', maxlength: String(max), placeholder: ph, 'aria-label': label });
  ta.value = value;
  const go1 = () => { const t = squash(ta.value); if (t) onYes(t); else ta.focus(); };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go1(); } });
  return h('div', { class: 'field' }, h('label', { for: id }, label), ta, btn(id + 'Go', yes, go1, 'primary'));
}

// ── 자리 ──
const OWN_G = '내가 적은 자리';
function openPlaces() {
  const now = placeNow(), pick = id => { closeDialog(); setPlace(id); }, rows = g => (g === OWN_G ? store.own : PLACES.filter(p => p.g === g)).map(p => rowBtn(p.name, () => pick(p.id), p.own ? '' : p.who.map(w => w.name).join(', '), p === now ? 'on' : ''));
  openSheet('placeSheet', '어디에 계세요?', [
    ...PLACE_GROUPS.map(g => h('section', { class: 'group' }, h('h3', null, g), h('div', { class: 'rows two' }, rows(g)))),
    h('section', { class: 'group' }, h('h3', null, OWN_G), store.own.length ? h('div', { class: 'rows two' }, rows(OWN_G)) : null,
      h('div', { class: 'row' }, btn('btnNewPlace', '다른 자리 적기', openNewPlace, '', 'plus'), store.own.length ? btn('btnDelPlace', '적은 자리 지우기', openDelPlace, 'ghost') : null))]);
  const on = $('#placeSheet .rowbtn.on'); if (on) on.scrollIntoView({ block: 'center' });
}
function openDelPlace() {
  openSheet('delPlace', '적은 자리 지우기', [h('div', { class: 'rows' }, store.own.map(p => rowBtn(p.name, () => askFirst('이 자리를 지울까요?', `‘${p.name}’의 말 묶음과 여기에 간직한 말이 지워져요.`, '지우기', () => { store.own = store.own.filter(x => x !== p); store.mine = store.mine.filter(x => x.p !== p.id); if (store.at.p === p.id) { store.at = {}; } save(); newTalk(); toast('지웠어요.'); }), '누르면 지울지 물어봐요')))]);
}
// 표에 없는 자리: 적어 주면 Claude 가 같은 꼴의 말 묶음을 만든다. 한 번 만들면 인터넷이 없어도 쓴다
function openNewPlace() {
  if (!aiOn()) {
    openDialog(dlgBox('다른 자리 적기', h('p', null, AI.key ? '지금은 Claude에 닿지 않아요. 인터넷을 확인하고 다시 해 보세요.' : '자리와 상대를 적으면 Claude가 그 자리에 맞는 말을 지어 드려요. 먼저 Claude를 연결해 주세요.'), h('p', { class: 'muted' }, '그동안은 ‘어디서나’를 골라 쓰셔도 돼요.'), h('div', { class: 'dlgbtns' }, btn('dlgNo', '닫기', closeDialog), AI.key ? null : btn('dlgKey', '연결하러 가기', () => { closeDialog(); go('settings', true, 'key'); }, 'primary'))));
    return;
  }
  const state = h('div', { id: 'newPlaceState' }), ctl = new AbortController();
  const make = async t => {
    const f = $('#newPlaceGo'); f.disabled = true;
    state.replaceChildren(waitRow('이 자리에 맞는 말을 짓고 있어요. 10초쯤 걸려요'));
    try {
      const r = parsePlace(await ask(askPlace(t, { me: store.settings.me, tone: store.settings.tone, when: whenLabel(new Date()) }), { tier: mainTier(), max: askMax() * 2, signal: ctl.signal }), true);
      if (r.open.length < 2) throw { text: '말을 넉넉히 만들지 못했어요. 자리를 조금 더 자세히 적어 보세요.' };
      const p = { id: 'own-' + newId(), name: clip(t, 24), g: OWN_G, own: true, who: [{ id: 'you', name: '상대', lv: 'new', tip: r.tip, open: r.open, more: r.more, end: r.end.length ? r.end : [{ s: '이야기 고마웠어요. 저는 이만 가 볼게요.' }] }] };
      store.own = [p, ...store.own].slice(0, OWN_MAX); save();
      closeDialog(); setPlace(p.id); toast('이 자리의 말을 만들어 두었어요.');
    } catch (e) { if (e && e.code === 'cancelled') return; f.disabled = false; state.replaceChildren(failRow((e && e.text) || '만들지 못했어요.')); }
  };
  openSheet('newPlaceSheet', '다른 자리 적기', [askField('newPlace', '어디에서 누구와 이야기하나요?', '예: 미용실에서 머리하는 동안 미용사와', '말 만들기', make, '', 120), h('p', { class: 'muted' }, '이름이나 회사처럼 남이 알면 안 되는 것은 적지 마세요. 적은 글은 Claude에게 보내요.'), state], () => ctl.abort());
  $('#newPlace').focus();
}

// ── 상대 말 고르기 ── 마이크를 쓰기 어려운 자리에서, 또는 미리 준비할 때
let heardG = HEARD_GROUPS[0], mindG = MIND_GROUPS[0];
function openHeard() {
  quitMic();
  const pick = t => { closeDialog(); partnerSaid(t); };
  openSheet('heardSheet', '상대가 뭐라고 했나요?', [askField('heardText', '들은 말을 짧게 적기', '예: 이번 주말에 뭐 하세요?', '답 보기', pick, '', 300), h('h3', null, '자주 듣는 말에서 고르기'), ...chooser(HEARD_GROUPS, heardG, g => { heardG = g; return HEARD.filter(e => e.g === g && e.id !== 'dark').map(e => rowBtn(e.name, () => pick(e.name))); })]);
}
function openFix() {
  const H = T.heard;
  openSheet('fixSheet', '상대 말 고치기', [askField('fixText', '잘못 들은 곳을 고치면 답을 다시 보여 드려요', '', '다시 보기', t => { closeDialog(); partnerSaid(t, { fix: true }); }, H.t, 1000)]);
  const ta = $('#fixText'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
}
// ── 속마음 ──
function openMinds() {
  quitMic();
  const pick = t => { closeDialog(); mindSaid(t); };
  openSheet('mindSheet', '지금 어떤 마음이세요?', [askField('mindText', '하고 싶은 말을 거칠게 적어도 돼요', '예: 2차 가기 싫다', '건넬 말로 바꾸기', pick, '', 300), h('h3', null, '비슷한 마음에서 고르기'), ...chooser(MIND_GROUPS, mindG, g => { mindG = g; return MINDS.filter(e => e.g === g).map(e => rowBtn(e.name, () => pick(e.name))); })]);
}
// 스스로를 해칠 생각을 적었을 때: 건넬 말보다 도움이 먼저다. 적은 글은 저장하지도 보내지도 않는다
function openCare() {
  openDialog(dlgBox('많이 힘드셨겠어요', h('p', null, '이 마음은 혼자 견디지 않아도 돼요. 자살예방 상담전화 109는 밤낮없이 받아요. 지금 당장 위험하면 119에 전화하세요.'), telRow(), h('p', null, '가까운 사람에게는 이렇게 말해 보세요.'), h('div', { class: 'lines' }, CARE_LINES.map(s => h('button', { type: 'button', class: 'ln', onclick: () => openBig(s) }, say1(s)))), h('p', { class: 'fine' }, '방금 적은 글은 어디에도 저장하거나 보내지 않았어요.'), h('div', { class: 'dlgbtns' }, btn('dlgNo', '닫기', closeDialog))));
}
// ── 여는 말 더 만들기: 지금 보이는 것을 적으면 거기서 시작한다 ──
function openNow() {
  const ta = h('textarea', { id: 'nowText', rows: '3', maxlength: String(NOTE_MAX), placeholder: '예: 상대가 등산화를 신고 있다. 창밖에 눈이 온다', 'aria-label': '지금 보이는 것' });
  ta.value = T.note;
  openSheet('nowSheet', '지금 상황에 맞춰 더 만들기', [h('div', { class: 'field' }, h('label', { for: 'nowText' }, '눈에 보이는 것이나 상대에 대해 아는 것(안 적어도 돼요)'), ta, btn('nowGo', '말 만들기', () => { const t = ta.value; closeDialog(); moreOpen(t); }, 'primary')), h('p', { class: 'muted' }, '적은 글은 Claude에게 보내고, 이번 대화가 끝나면 지워요. 상대의 이름은 적지 마세요.')]);
  ta.focus();
}
// ── 내 말투로 고치기 ──
function openEdit() {
  const P = T.pick, had = keptOf(P);
  openSheet('editSheet', '내 말투로 고치기', [askField('editText', '고친 말은 간직해 두고 이 자리에서 맨 위에 보여 드려요', '', '이대로 간직하기', t => {
    const from = had ? had.from || had.s : P.s;
    if (had) store.mine = store.mine.filter(x => x !== had);
    P.s = t; keepLine(P, from === t ? '' : from); save(); closeDialog(); paintRoom(false); toast('고쳐서 간직했어요.');
  }, P.s, SAY_MAX)]);
  const ta = $('#editText'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
}
// ── 크게 보기: 흘깃 볼 때, 또는 말 대신 화면을 보여 줄 때 ──
function openBig(s) {
  closeBig();
  document.body.append(h('button', { id: 'big', type: 'button', class: 'big' + (s.length > 40 ? ' long' : ''), 'aria-label': s + ' 닫으려면 누르세요', onclick: () => closeBig() }, say1(s), h('small', null, '누르면 닫혀요')));
  armBack('big', closeBig);
  $('#big').focus({ preventScroll: true });
  keepAwake();
}
function closeBig() { const b = $('#big'); if (!b) return false; b.remove(); disarmBack('big'); if (!store.quiet && !T.mic) letSleep(); return true; }

// ── 지난번 이야기로 열기 ──
function openNotePick() {
  openSheet('notePick', '지난번 이야기로 열기', [h('p', { class: 'muted' }, '기억해 주었다는 것만으로 반가운 말이 돼요.'), ...store.notes.map(n => h('section', { class: 'group' }, h('h3', null, n.who ? `${n.who}, ${dayLabel(n.at)}` : dayLabel(n.at)), h('div', { class: 'lines' }, noteLines(n.what).map(s => h('button', { type: 'button', class: 'ln', onclick: () => { closeDialog(); pickLine({ s }, 'open'); } }, say1(s))))))]);
}
// ── 대화 맺기 ──
const countKo = n => ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][n] || String(n);
function finishTalk() {
  commitPick();
  quitMic();
  const w = whoNow(), n = T.n, d = new Date(), who = h('input', { id: 'noteWho', type: 'text', maxlength: '20', placeholder: '예: 옆 팀 동료', 'aria-label': '누구와' }), what = h('input', { id: 'noteWhat', type: 'text', maxlength: '60', placeholder: '예: 목공 수업', 'aria-label': '무슨 이야기' });
  const done = keep => {
    if (keep) { const x = squash(what.value); if (!x) { what.focus(); return; } addNote(squash(who.value), x); }
    if (n) store.log = [{ at: Date.now(), p: placeNow().id, w: w.id, n }, ...store.log].slice(0, LOG_MAX);
    save(); closeDialog(); newTalk(); toast(keep ? '적어 두었어요. 다음에 만나면 첫마디로 쓸 수 있어요.' : '새 대화를 준비했어요.', 3500);
  };
  const month = store.log.filter(x => { const t = new Date(x.at); return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth(); }).length + 1;
  openDialog(dlgBox(n ? '잘 마치셨어요' : '대화를 마칠까요?',
    n ? h('p', null, `내가 건넨 말은 ${countKo(n)} 마디예요. 이번 달 ${month === 1 ? '첫' : countKo(month)} 번째 대화예요.`) : null,
    n && w.lv === 'new' ? h('p', { class: 'muted' }, '상대는 대개 내가 짐작하는 것보다 나를 좋게 봐요. ', h('button', { class: 'textbtn inline', type: 'button', onclick: () => { closeDialog(); go('facts', true); } }, '왜 그런지 보기')) : null,
    h('div', { class: 'field' }, h('b', null, '다음에 만나면 물어볼 이야기가 있나요?'), h('div', { class: 'pair' }, h('label', null, h('span', null, '누구와'), who), h('label', null, h('span', null, '무슨 이야기'), what))),
    h('div', { class: 'dlgbtns' }, btn('noteNo', '적지 않고 마치기', () => done(false)), btn('noteYes', '적어 두고 마치기', () => done(true), 'primary'))));
}
const addNote = (who, what) => { store.notes = [{ id: newId(), who: clip(who, 20), what: clip(what, 60), at: Date.now() }, ...store.notes].slice(0, NOTE_KEEP); };

// ── 메뉴 ──
function openMenu() {
  const item = (id, icon, name, f) => h('button', { id, type: 'button', class: 'menurow', onclick: () => { closeDialog(); f(); } }, icEl(icon, 20), h('span', null, name));
  openDialog(h('div', { class: 'dlgbox menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': '메뉴' },
    item('mPractice', 'sound', '혼자 연습하기', () => go('practice', true)), item('mIntro', 'person', '내 소개 준비', () => go('intro', true)), item('mNotes', 'knot', '이어 갈 이야기', () => go('notes', true)), item('mKept', 'star', '간직한 말', () => go('kept', true)),
    h('hr'), item('mSettings', 'gear', '설정', () => go('settings', true)), item('mFacts', 'why', '이렇게 권하는 까닭', () => go('facts', true)), a2hsOffer() ? item('mInstall', 'phone', '휴대폰에 앱으로 설치', () => openInstall(true)) : null), null, 'drop');
}

// ── 듣기를 처음 누를 때: 어떻게 듣는지, 소리와 글이 어디로 가는지 알리고 고르게 한다 ──
const TELL_LINE = '제가 말이 서툴러서 들은 말을 글로 보여 주는 앱을 켤게요. 괜찮으세요?';
function openHearAsk(next = startHear, why = '') {
  const own = ownCan(), sr = !!SR_CLASS, begin = (eng, f) => () => { store.seen.hear = 1; store.settings.eng = eng; if (eng === 'own') delete store.earDied; save(); closeDialog(); f(); }, had = own && EAR.st && !EAR.miss;
  const way = (id, title, sub, f, cls) => h('button', { id, type: 'button', class: ('way ' + (cls || '')).trim(), onclick: f }, h('b', null, title), h('span', null, sub));
  if (!why && store.earDied) why = '지난번에 인식기를 켜다가 앱이 꺼졌어요. 이 기기의 기억 자리가 모자랄 수 있어요.';
  openDialog(dlgBox('어떻게 들을까요?',
    why ? h('p', null, why) : null,
    !own && !sr ? h('p', null, '이 브라우저에서는 들을 수 없어요. 휴대폰의 크롬에서 웹 주소로 열거나, ‘상대 말 고르기’를 써 주세요.') : null,
    own ? way('hearOwnWay', '이 기기 안에서 듣기', had ? '받아 둔 인식기를 써요. 소리가 밖으로 나가지 않아요.' : `처음 한 번 ${mb(EAR.miss || 81e6)}MB를 받아요. 와이파이에서 받으세요. 소리가 밖으로 나가지 않고, 인터넷이 없어도 돼요.`, begin('own', had ? next : () => { kitGet(); toast('받는 동안은 ‘상대 말 고르기’를 쓰세요.', 4000); }), 'main') : null,
    sr ? way('hearWebWay', '브라우저로 바로 듣기', `받을 것이 없어요. 들은 소리는 ${A2ENV.ios ? '애플' : '구글'} 서버로 가서 글로 바뀌고, 휴대폰에서는 듣기 시작할 때 소리가 날 수 있어요.`, begin('web', next)) : null,
    h('div', { class: 'note' }, h('p', null, h('b', null, '내가 함께하는 대화에서만 쓰세요.'), ` 내가 끼지 않은 이야기를 기계로 듣거나 녹음하는 것은 법으로 금지돼 있어요. 상대에게는 이렇게 알리는 것이 좋아요. “${TELL_LINE}”`), h('p', null, aiOn() ? '글로 바뀐 말은 답을 만들려고 Claude에게 보내요. 이 앱은 상대의 말을 저장하지 않아요.' : '이 앱은 상대의 말을 저장하지 않아요.')),
    h('div', { class: 'dlgbtns' }, btn('dlgNo', '듣지 않기', closeDialog))));
}

// ── 권하는 카드: 한 번에 하나만, 대화를 시작하기 전에만 ──
function offerNow() {
  const other = !AI.key && !store.seen.key ? AI.otherKey() : null;
  if (other) return h('div', { class: 'offer', id: 'offerKey' }, h('p', null, h('b', null, '상대 말에 꼭 맞는 답을 받아 볼까요?'), ` ‘${other.from}’에 넣어 둔 Claude 키를 여기서도 쓰면 돼요.`), h('div', { class: 'row' }, btn('offerYes', '키 가져오기', async () => { const b = $('#offerYes'); b.disabled = true; b.textContent = '확인하는 중'; try { const r = await useKey(other.key); toast(r ? '지금 있는 곳에서는 Claude를 쓸 수 없어요. 키는 넣어 두었어요.' : KEY_ON, 4000); } catch (e) { toast((e && e.text) || '확인하지 못했어요.', 5000); } store.seen.key = 1; save(); paintRoom(false); }, 'primary'), btn('offerNo', '괜찮아요', () => { store.seen.key = 1; save(); paintRoom(false); })));
  if (!store.seen.pick) return h('p', { class: 'tip first' }, '말을 하나 누르면 크게 보이고, 상대가 답한 뒤에 이어 할 말까지 나와요.');
  if (a2hsCardOn()) return installCard();
  return null;
}
