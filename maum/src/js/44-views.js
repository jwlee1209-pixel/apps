// ───────────────────────── 곁의 화면: 이어 갈 이야기 · 간직한 말 · 내 소개 준비 · 이렇게 권하는 까닭 ─────────────────────────
function pageOf(name, title, ...kids) {
  $('#app').replaceChildren(h('div', { class: 'page', dataset: { view: name } },
    h('header', { class: 'phead' }, iconBtn('btnPageBack', '돌아가기', 'back', goBack), h('h1', null, title)),
    h('main', { class: 'pbody' }, kids)));
  window.scrollTo(0, 0);
}
// ── 이어 갈 이야기 ── 지난번에 들은 것 하나가 다음에 만날 때의 첫마디가 된다
function viewNotes() {
  const who = h('input', { id: 'nWho', type: 'text', maxlength: '20', placeholder: '예: 옆 팀 동료', 'aria-label': '누구와' }), what = h('input', { id: 'nWhat', type: 'text', maxlength: '60', placeholder: '예: 목공 수업', 'aria-label': '무슨 이야기' });
  const add = () => { const x = squash(what.value); if (!x) { what.focus(); return; } addNote(squash(who.value), x); save(); viewNotes(); toast('적어 두었어요.'); };
  what.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
  pageOf('notes', '이어 갈 이야기',
    h('p', { class: 'muted' }, '지난번에 들은 이야기를 하나 적어 두면, 다음에 만날 때 첫마디가 돼요. 이름 대신 나만 알아보는 말로 적어도 돼요.'),
    h('div', { class: 'pair' }, h('label', null, h('span', null, '누구와'), who), h('label', null, h('span', null, '무슨 이야기'), what)), h('div', { class: 'row' }, btn('nAdd', '적어 두기', add, 'primary')),
    store.notes.length ? store.notes.map(n => h('section', { class: 'group' }, h('div', { class: 'ghead' }, h('h2', null, n.who ? `${n.who}, ${n.what}` : n.what, h('small', null, dayLabel(n.at))), iconBtn('', '지우기', 'trash', () => askFirst('지울까요?', `‘${n.what}’ 이야기를 지워요.`, '지우기', () => { store.notes = store.notes.filter(x => x !== n); save(); viewNotes(); }))),
      h('div', { class: 'lines' }, noteLines(n.what).map(s => h('button', { type: 'button', class: 'ln', onclick: () => openBig(s) }, say1(s)))))) : h('p', { class: 'empty' }, '아직 적어 둔 이야기가 없어요. 대화를 마칠 때도 적을 수 있어요.'));
}
// ── 간직한 말 ──
function viewKept() {
  const at = x => { const p = PLACES.find(y => y.id === x.p) || store.own.find(y => y.id === x.p); return p ? `${p.name}${p.who.length > 1 ? ', ' + whoOf(p, x.w).name : ''}` : '지운 자리'; };
  pageOf('kept', '간직한 말', store.mine.length ? h('div', { class: 'kept' }, store.mine.map(x => h('div', { class: 'krow' }, h('button', { type: 'button', class: 'ln', onclick: () => openBig(x.s) }, h('small', null, at(x)), say1(x.s)), iconBtn('', '지우기', 'trash', () => askFirst('지울까요?', `“${x.s}”`, '지우기', () => { store.mine = store.mine.filter(y => y !== x); save(); viewKept(); }))))) : h('p', { class: 'empty' }, '마음에 드는 말을 누르고 별을 누르면 여기에 모여요. 말투를 고쳐서 간직할 수도 있어요.'));
}
// ── 내 소개 준비 ── 적은 칸만으로 길이가 다른 세 가지를 지어 둔다
function viewIntro() {
  const out = h('div', { class: 'lines', id: 'introOut', 'aria-live': 'polite' }), draw = () => out.replaceChildren(...introLines(store.intro).map(o => lineBtn(o, () => openBig(o.s))));
  const fields = INTRO_ASK.map(([k, name, ph]) => { const i = h('input', { id: 'in-' + k, type: 'text', maxlength: String(INTRO_MAX), placeholder: ph, 'aria-label': name, value: store.intro[k] || '', oninput: () => { store.intro[k] = squash(i.value); save(); draw(); } }); return h('label', null, h('span', null, name), i); });
  draw();
  pageOf('intro', '내 소개 준비', h('p', { class: 'muted' }, '돌아가며 소개하는 자리가 제일 떨리죠. 미리 지어 두고 그날 고르기만 하세요. 비운 칸은 빼고 지어요.'), h('div', { class: 'pair' }, fields), h('p', { class: 'fine' }, '이 기기에만 저장해요.'), out);
}
// ── 근거 ──
function viewFacts() {
  pageOf('facts', '이렇게 권하는 까닭', FACTS.map(f => h('section', { class: 'fact' }, h('h2', null, f.t), h('p', null, f.s), h('p', { class: 'fine' }, linkTo(f.url, f.by)))), h('p', { class: 'fine' }, FACTS_NOTE));
}
