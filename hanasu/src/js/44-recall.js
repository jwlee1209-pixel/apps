// ───────────────────────── 우리말 보고 말하기: 한 덩이씩 → 한 번에 ─────────────────────────
// 우리말 덩이를 일본어 차례대로 보인다(저는 · 학교에 · 갑니다). 어순이 같아서 앞에서부터 그대로 옮기면 된다
// 덩이 하나를 맞히면 마이크가 켜진 채 다음 덩이로 넘어간다. 두 번 막히면 답을 보여 주고 따라 하게 한다
STEP.k = ctx => {
  const s = SENT_BY.get(ctx.st.s); if (!s) { ctx.next(); return; }
  const n = s.chunks.length, row = h('div', { class: 'sent', id: 'slots' }), ask = h('p', { class: 'ask' }), under = h('div'), ctl = h('div', { class: 'row listen' });
  const slot = (i, mark) => { const c = s.chunks[i], el = h('div', { class: 'slot' + (c.pred ? ' pred' : '') + (mark ? ' ok' : ''), dataset: { c: i } }); if (mark) el.append(...chunkEl(s, i, { mark, ko: false, beat: false }).childNodes); el.append(h('div', { class: 'ck-k' }, c.ko, c.kp && c.kp[0] !== '(' ? h('b', { class: 'p', text: c.kp }) : null)); return el; };
  const marks = new Array(n).fill(null), tries = new Array(n).fill(0); let i = 0, peeked = 0;
  const draw = () => { row.replaceChildren(...s.chunks.map((_, k) => slot(k, marks[k]))); const c = row.children[i]; if (c && !marks[i]) c.classList.add('cur'); };
  const word = k => s.chunks[k].ko + (s.chunks[k].kp && s.chunks[k].kp[0] !== '(' ? s.chunks[k].kp : '');
  ctx.body.append(ask, row, under, ctl);

  // ② 한 번에
  const whole = () => {
    ask.replaceChildren('이제 한 번에 말해 보세요', h('small', { text: '글을 보지 말고 앞에서부터 차례로.' }));
    marks.fill(null); i = -1; draw(); const line = h('div', { id: 'line' }); let seen = false;
    const say = sayBox(ctx, { s, line, hideText: true, onDone: (v, fixed) => { if (v.unsure) return; row.hidden = true; const sc = seen && v.score > 60 ? 60 : v.score; done(sc, v.good && !seen, fixed); } });
    under.replaceChildren(line, say.el);
    const peek = h('button', { class: 'btn', type: 'button', id: 'btnPeek', onclick: () => { seen = true; row.hidden = true; line.replaceChildren(sentEl(s)); saySent(s); peek.remove(); } }, icEl('eye', 20), h('span', null, '답 보기'));
    ctl.replaceChildren(earEng() === 'self' ? '' : peek);
  };
  // 복습 상자에는 처음 말한 점수로 넣는다(코치로 고친 점수는 그날 것으로만). 맞게 말했다고 알리면 그 점수로 고친다
  const card = 's:' + sentText(s), was = store.cards[card] ? Object.assign({}, store.cards[card]) : null; let kept = false;
  const done = (sc, good, fixed) => {
    ctx.score(sc, good); if (!kept || fixed) store.cards[card] = was ? Object.assign({}, was, { last: sc, best: Math.max(was.best || 0, sc) }) : newCard(sc, today());
    kept = true; save(); if (good) ctx.ready(); ctl.replaceChildren(playBtn(sayKey(s), () => saySent(s), { text: '듣기' }), playBtn(sayKey(s, true), () => saySent(s, true), { text: '천천히', slow: true }));
  };
  if (n < 2 || earEng() === 'self') { ask.textContent = ''; draw(); whole(); return; }

  // ① 한 덩이씩
  const o = { T: null, more: null, wait: 12, rest: 0.9, hold: 15000, keep: true };
  const M = micButton(Object.assign(o, { onResult: (v, x) => {
    const T = x.r && x.r.alt ? o.more[x.r.alt - 1] : o.T, bad = !saidOk(v);
    if (!bad) { for (let k = T.a; k <= T.b; k++) marks[k] = Object.assign({}, v.chunks[k - T.a]); note.replaceChildren(v.tips[0] ? mixEl(v.tips[0].text) : ''); i = T.b + 1; peeked = 0; if (i >= n) { draw(); setTimeout(() => { if (ctx.live()) whole(); }, 700); return; } step(true); return; }
    tries[i]++;
    note.replaceChildren(v.unsure ? v.verdict : mixEl(v.chunks[0] && v.chunks[0].jp && v.tips[0] ? v.tips[0].text : `‘${v.heard}’로 들렸어요.`), tries[i] < 2 ? ' 다시 말해 보세요.' : '');
    if (tries[i] >= 2) peek();
  }, onFail: x => { if (x.none) { tries[i]++; note.textContent = '막히면 ‘이 덩이 보기’를 누르세요.'; } } }));
  const note = h('p', { class: 'fb', role: 'status' });
  const step = auto => {
    o.T = taskOf(s, { a: i, b: i }); const ends = [...new Set([i + 1, n - 1])].filter(b => b > i && b < n); o.more = ends.map(b => taskOf(s, { a: i, b }));
    ask.replaceChildren(i ? '다음 덩이' : '우리말을 보고 한 덩이씩', h('small', { text: `‘${word(i)}’를 일본어로` })); draw();
    ctl.replaceChildren(h('button', { class: 'btn', type: 'button', id: 'btnPeek', onclick: peek }, icEl('eye', 20), h('span', null, '이 덩이 보기')), h('button', { class: 'btn quiet', type: 'button', id: 'btnWhole', onclick: () => { stopListen(true); whole(); } }, h('span', null, '바로 한 번에')));
    if (auto) setTimeout(() => { if (ctx.live() && M.st === 'off') M.start(true); });
  };
  // 이 덩이의 답을 보여 주고 들려준다 → 따라 말하면 넘어간다
  const peek = () => {
    peeked++; const sub = subSent(s, i, i), c = row.children[i]; if (!c) return;
    c.replaceChildren(...chunkEl(s, i, { ko: true }).childNodes); note.replaceChildren('듣고 따라 말하세요.');
    saySent(sub);
    ctl.replaceChildren(playBtn(sayKey(sub), () => saySent(sub), { text: '듣기' }), h('button', { class: 'btn quiet', type: 'button', id: 'btnSkip', onclick: () => { stopListen(true); marks[i] = { st: 'near', slips: [], jp: '', heard: '' }; i++; peeked = 0; note.textContent = ''; if (i >= n) whole(); else step(false); } }, h('span', null, '넘어가기')));
  };
  under.append(M.el, note);
  step(false);
};
