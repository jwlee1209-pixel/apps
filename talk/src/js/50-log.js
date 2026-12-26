// ───────────────────────── 지난 대화 ─────────────────────────
const allTalks = () => [...(store.cur && store.cur.items.length ? [store.cur] : []), ...store.past];
const topBar = title => h('header', { class: 'top page' }, iconBtn('btnBack', '돌아가기', 'back', () => history.back()), h('h1', { class: 'ttl' }, title), h('span', { class: 'pad' }));
function pageOf(id, title, ...kids) { $('#app').replaceChildren(h('div', { id, class: 'page' }, topBar(title), ...kids)); window.scrollTo(0, 0); }
function viewLog(id) {
  const one = id && allTalks().find(c => c.id === id);
  if (one) { viewOne(one); return; }
  const list = allTalks();
  pageOf('log', '지난 대화',
    list.length ? h('div', { class: 'talks' }, list.map(c => {
      const last = [...c.items].reverse().find(x => x.who === 'you') || c.items[c.items.length - 1];
      return h('button', { class: 'talkrow', type: 'button', dataset: { id: c.id }, onclick: () => go('log', true, c.id) },
        h('span', { class: 'when' }, c === store.cur ? '지금 대화' : dateLabel(c.at)), h('span', { class: 'what' }, `${sitOf(c.sit).ko} ${c.items.length}마디`),
        h('span', { class: 'last' }, last.ko || last.en));
    })) : h('p', { class: 'muted blank' }, store.settings.keep ? '아직 지난 대화가 없어요. 통역한 대화가 여기에 남아요.' : '기록 남기기를 꺼 두었어요. 설정에서 켤 수 있어요.'),
    h('p', { class: 'fine' }, `대화는 이 브라우저에만 최근 ${CONV_MAX}개까지 남아요.`));
}
function viewOne(c) {
  let armed = false;
  const del = h('button', { id: 'logDel', class: 'btn ghost danger', type: 'button', onclick: () => {
    if (!armed) { armed = true; del.lastChild.textContent = '한 번 더 누르면 지워요'; setTimeout(() => { if (del.isConnected) { armed = false; del.lastChild.textContent = '지우기'; } }, 4000); return; }
    GONE.add(c);
    if (c === store.cur) { resetTurn(); store.cur = newConv(store.sit, Date.now()); } else store.past = store.past.filter(x => x.id !== c.id);
    save(); toast('대화를 지웠어요.'); history.back();
  } }, icEl('trash', 18), h('span', null, '지우기'));
  pageOf('one', c === store.cur ? '지금 대화' : dateLabel(c.at),
    h('p', { class: 'muted' }, `${sitOf(c.sit).ko} ${c.items.length}마디`),
    h('div', { class: 'row wrap' },
      h('button', { id: 'logCopy', class: 'btn small', type: 'button', onclick: () => copyText(convText(c), '대화를 복사했어요.') }, icEl('copy', 17), '복사'),
      navigator.share && !IN_CLAUDE ? h('button', { id: 'logShare', class: 'btn small', type: 'button', onclick: () => navigator.share({ text: convText(c) }).catch(() => { /* 닫음 */ }) }, icEl('share', 17), '보내기') : null,
      c === store.cur ? null : h('button', { id: 'logGo', class: 'btn small', type: 'button', onclick: () => resumeTalk(c) }, icEl('mic', 17), '이어서 하기')),
    h('div', { class: 'hist full' }, c.items.map(x => h('div', { class: 'h ' + (x.who === 'me' ? 'me' : 'you') }, h('p', { class: 'ko' }, x.ko || x.en), x.ko ? h('p', { class: 'en', lang: 'en' }, x.en) : null))),
    h('div', { class: 'row' }, del));
}
function resumeTalk(c) {
  resetTurn();
  const now = store.cur;
  store.past = store.past.filter(x => x.id !== c.id);
  if (now && now.items.length && store.settings.keep) store.past = pushPast(store.past, now);
  store.cur = c; store.sit = c.sit;
  save();
  go('talk');
}
