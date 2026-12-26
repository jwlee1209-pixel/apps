// ───────────────────────── 명사 갈아 끼우기: 문형 하나에 낱말 다섯 · 복습 ─────────────────────────
// 문형 틀 보이기(〜をください 의 〜 자리)
const patTitle = p => h('span', { lang: 'ja', text: p.name });
STEP.ni = ctx => {
  const p = PAT[ctx.st.id], S = store.ses, words = S.steps.filter(x => x.t === 'n' && x.id === p.id).map(x => x.w), one = patItem(p.id, words[0]);
  ctx.body.append(h('p', { class: 'ask' }, patTitle(p), h('small', { text: p.ko })), mixEl(p.tip, 'p', { class: 'lead' }), sentEl(one.s), sentBtns(one.s),
    h('h3', { class: 'sec', text: '오늘 끼울 낱말' }),
    h('ul', { class: 'list' }, words.map(w => { const x = WORD[w]; return h('li', { class: 'sayrow' }, h('div', null, h('div', { class: 'ck-j' }, jaEl(x.ja)), h('small', { class: 'muted', text: `${kanaHangul(furiKana(x.ja, true)).trim()} · ${x.head}` })), playBtn(x.ja, () => sayWordOf(x))); })));
  ctx.ready('말해 보기');
  if (store.settings.auto) saySent(one.s);
};
// 우리말 문장. 갈아 끼울 말에 표시
const koLine = (s, slot) => h('p', { class: 'koq' }, s.chunks.map((c, i) => [i ? ' ' : '', i === slot ? h('mark', { text: c.ko }) : c.ko, c.kp && c.kp[0] !== '(' ? h('span', { class: 'p', text: c.kp }) : '']));
// 우리말만 보고 말하기(문형·복습). 답을 먼저 보면 60점이 천장
function askBox(ctx, s, slot, title, onScore) {
  const line = h('div', { id: 'line' }), ctl = h('div', { class: 'row listen' }); let seen = false;
  const after = () => ctl.replaceChildren(playBtn(sayKey(s), () => saySent(s), { text: '듣기' }), playBtn(sayKey(s, true), () => saySent(s, true), { text: '천천히', slow: true }));
  const say = sayBox(ctx, { s, line, hideText: true, onDone: (v, fixed) => { if (v.unsure) return; const sc = seen ? Math.min(60, v.score) : v.score; ctx.score(sc, v.good && !seen); after(); onScore(sc, v, fixed); if (v.good) ctx.ready(); } });
  const peek = h('button', { class: 'btn', type: 'button', id: 'btnPeek', onclick: () => { seen = true; line.replaceChildren(sentEl(s)); saySent(s); after(); } }, icEl('eye', 20), h('span', null, '답 보기'));
  if (earEng() !== 'self') ctl.append(peek);
  ctx.body.append(h('p', { class: 'ask' }, title), koLine(s, slot), line, say.el, ctl);
}
STEP.n = ctx => { const x = patItem(ctx.st.id, ctx.st.w); askBox(ctx, x.s, x.slot, ['일본어로 말해 보세요', h('small', null, patTitle(PAT[ctx.st.id]))], () => {}); };
// 복습: 처음 말한 점수로 상자를 옮긴다(맞게 말했다고 알리면 고친다)
STEP.r = ctx => {
  const st = ctx.st, x = st.id ? patItem(st.id, st.w) : null, s = x ? x.s : SENT_BY.get(st.s); if (!s) { ctx.next(); return; }
  let was = null;
  askBox(ctx, s, x ? x.slot : -1, ['복습', h('small', { text: '글 없이 우리말만 보고' })], (sc, v, fixed) => {
    if (was && !fixed) return;
    const old = was || (store.cards[st.card] ? JSON.parse(JSON.stringify(store.cards[st.card])) : null); was = was || old || {};
    store.cards[st.card] = gradeCard(old && old.d != null ? JSON.parse(JSON.stringify(old)) : null, sc >= PASS, sc, today()); save();
  });
};
