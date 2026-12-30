// ───────────────────────── 글자: 찾기(음·훈·한자·낱말·손글씨)와 글자 카드 ─────────────────────────
const DICT = { q: '', tab: 'char', lv: -1, more: 60 };
// 찾기: 한 글자면 음이 먼저, 두 글자부터는 낱말 소리와 훈
function searchAll(q) {
  const t = squeeze(q), out = { chars: [], words: [], idioms: [] }; if (!t) return out;
  const hanja = [...t].filter(c => CH.has(c));
  if (hanja.length) {
    out.chars = [...new Set(hanja)].map(c => CH.get(c)); const w = [...t].join('');
    out.words = hanja.length === 1 && t.length === 1 ? wordsFor(t, { lv: TOP, max: 40 }) : WORDS.filter(x => x.w.includes(w)).slice(0, 40); out.idioms = IDIOMS.filter(x => x.w.includes(w)).slice(0, 20);
    if (hanja.length === 1) { const back = YAKBACK.get(t); if (back) out.chars.unshift(CH.get(back)); } return out;
  }
  const back = [...t].map(c => YAKBACK.get(c)).filter(Boolean); if (back.length) { out.chars = back.map(c => CH.get(c)); return out; }
  if (t.length === 1) out.chars = (BYSOUND.get(t) || []).slice();
  const e = t.slice(-1), hh = t.slice(0, -1), seen = new Set(out.chars), rank = [[], [], []];
  for (const o of CLIST) { if (seen.has(o)) continue; let r = 9; for (const x of o.hun) for (const y of x.h) { const s = squeeze(y); if (s === t || (hh && x.e === e && (s === hh || sameForm(s, hh)))) r = Math.min(r, 0); else if (sameForm(s, t)) r = Math.min(r, 1); else if (t.length > 1 && s.startsWith(t)) r = Math.min(r, 2); } if (r < 3) rank[r].push(o); }
  out.chars.push(...rank.flat()); out.chars = out.chars.slice(0, 60);
  if (t.length > 1) { out.words = [...(WSOUND.get(t) || []), ...WORDS.filter(x => x.s !== t && x.s.startsWith(t)).slice(0, 20)].slice(0, 40); out.idioms = IDIOMS.filter(x => x.s.includes(t)).slice(0, 20); }
  return out;
}
const charRow = (o, list) => h('button', { type: 'button', class: 'crw', onclick: () => openChar(o.c, list) }, h('span', { class: `hz i${inkOf(store, o.c, nowMin())}` }, o.c), h('span', { class: 'cn' }, h('b', null, hunFull(o)), o.note ? h('small', null, o.note) : null), h('span', { class: 'cl' }, LEVELS[o.lv]));
const wordRowBig = w => h('button', { type: 'button', class: 'crw w', onclick: () => openWord(w) }, h('span', { class: 'hz' }, w.w), h('span', { class: 'cn' }, h('b', null, w.s), h('small', null, w.g)), h('span', { class: 'cl' }, LEVELS[w.lv]));
function viewDict() {
  const main = h('div', { id: 'dict', class: 'view' }), res = h('div', { id: 'dres' }), inp = h('input', { type: 'search', id: 'dq', value: DICT.q, placeholder: '음, 훈, 낱말', autocomplete: 'off', 'aria-label': '글자 찾기', oninput: e => { DICT.q = e.target.value; DICT.more = 60; paint(); } });
  main.append(h('header', { class: 'top' }, h('h1', null, '글자')), h('div', { class: 'find' }, h('span', { class: 'fic', html: ic('find', 20) }), inp, h('button', { type: 'button', class: 'btn small', id: 'dHand', onclick: openHand }, icEl('pen', 17), '손으로')), res);
  const head = (t, n) => h('h2', null, t, n ? h('span', { class: 'cnt' }, comma(n)) : null);
  function paint() {
    res.replaceChildren();
    if (squeeze(DICT.q)) {
      const r = searchAll(DICT.q), ids = r.chars.map(o => o.c);
      if (!r.chars.length && !r.words.length && !r.idioms.length) { res.append(h('p', { class: 'empty' }, '찾은 것이 없어요. 음만(학), 훈과 음(배울 학), 낱말 소리(학교)로 찾아보세요.')); return; }
      if (r.chars.length) res.append(head('글자', r.chars.length), h('div', { class: 'crows' }, r.chars.map(o => charRow(o, ids)))); if (r.words.length) res.append(head('낱말', 0), h('div', { class: 'crows' }, r.words.map(wordRowBig))); if (r.idioms.length) res.append(head('사자성어', 0), h('div', { class: 'crows' }, r.idioms.map(wordRowBig))); return;
    }
    if (DICT.lv < 0) DICT.lv = S().goal;
    res.append(seg('dTab', [['char', '한자'], ['idiom', '사자성어'], ['rad', '부수']], DICT.tab, v => { DICT.tab = v; DICT.more = 60; paint(); }, '무엇을 볼지'));
    if (DICT.tab !== 'rad') res.append(h('div', { class: 'chips lvs' }, LEVELS.map((n, lv) => h('button', { type: 'button', class: 'chip' + (lv === DICT.lv ? ' on' : ''), 'aria-pressed': String(lv === DICT.lv), onclick: () => { DICT.lv = lv; DICT.more = 60; paint(); } }, n))));
    if (DICT.tab === 'char') { const L = CBYLV[DICT.lv], ids = L.map(o => o.c); res.append(head(`${LEVELS[DICT.lv]} 새 한자`, L.length), h('div', { class: 'crows' }, L.slice(0, DICT.more).map(o => charRow(o, ids))), moreBtn(L.length)); }
    else if (DICT.tab === 'idiom') { const L = IDIOMS.filter(x => x.lv === DICT.lv); res.append(head(`${LEVELS[DICT.lv]} 사자성어`, L.length), h('div', { class: 'crows' }, L.slice(0, DICT.more).map(wordRowBig)), moreBtn(L.length)); }
    else { const L = [...RADS.keys()].filter(r => (BYRAD.get(r) || []).length); res.append(head('부수', L.length), h('div', { class: 'radgrid' }, L.map(r => h('button', { type: 'button', class: 'rb', onclick: () => openRad(r) }, hz(r), h('small', null, radName(r)))))); }
  }
  const moreBtn = n => (n > DICT.more ? h('div', { class: 'row mid' }, btn(`더 보기(${comma(n - DICT.more)})`, () => { DICT.more += 120; paint(); }, '')) : '');
  paint(); setMain(main, 'dict');
}
function openRad(r) { const L = (BYRAD.get(r) || []).slice().sort((a, b) => a.n - b.n || a.lv - b.lv), ids = L.map(o => o.c); openDialog(dlgBox(`${r} ${RADS.get(r)}`, h('div', { class: 'chips' }, L.map(o => h('button', { type: 'button', class: 'chip', onclick: () => openChar(o.c, ids) }, hz(o.c), h('small', null, hunMain(o))))), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, 'primary')))); }
// 손으로 써서 찾기
function openHand() {
  const out = h('div', { class: 'chips hits', id: 'hHits', 'aria-live': 'polite' }, h('p', { class: 'muted' }, '획을 이어 써도 찾아요')); let t = 0;
  const pad = handPad({ onChange: p => { clearTimeout(t); if (!p.strokes.length) { out.replaceChildren(h('p', { class: 'muted' }, '획을 이어 써도 찾아요')); return; } t = setTimeout(() => { const L = findByInk(p.ink(), 10).map(x => (CH.has(x.c) ? x.c : YAKBACK.get(x.c))).filter(Boolean); out.replaceChildren(...[...new Set(L)].map(c => h('button', { type: 'button', class: 'chip', onclick: () => openChar(c, L) }, hz(c), h('small', null, hunMain(CH.get(c)))))); }, 180); } });
  openDialog(dlgBox('손으로 써서 찾기', pad.el, h('div', { class: 'ptools' }, btn('한 획 지우기', () => pad.undo(), 'small'), btn('모두 지우기', () => pad.clear(), 'small')), out, h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, 'primary'))));
}
function openWord(w) {
  const known = IDMAP.has(w.w) ? 'i' : 'm', key = known + w.w, has = !!store.cards[key];
  openDialog(dlgBox(w.s, cells(w.w), h('p', { class: 'note' }, w.g), w.ex ? exEl(w) : null, h('div', { class: 'chips' }, [...new Set(w.w)].map(c => h('button', { type: 'button', class: 'chip', onclick: () => openChar(c, [...new Set(w.w)]) }, hz(c), h('small', null, hunMain(CH.get(c)))))),
    h('div', { class: 'dlgbtns' }, has ? h('span', { class: 'muted' }, `${daysText(Math.max(1, daysBetween(dayStart(nowMin()), store.cards[key][3])))} 다시 나와요`) : btn('외울 것에 넣기', e => { store.cards[key] = [0.4, 6, nowMin(), dayStart(nowMin()), 0, 0]; save(); e.target.replaceWith(h('span', { class: 'muted' }, '오늘의 공부에 넣었어요')); }), btn('닫기', closeDialog, 'primary'))));
}
// ── 글자 카드 ── list 가 있으면 앞뒤로 넘긴다
function openChar(c, list = [c]) {
  const o = CH.get(c); if (!o) return; const at = Math.max(0, list.indexOf(c)), pl = strokePlayer(c), fam = familyOf(o), al = alikeOf(c), key = 'r' + c, k = cardOf(store, key), now = nowMin(), L = wordsFor(c, { lv: Math.max(S().goal, o.lv), max: 8 }), id = IDIOMS.filter(x => x.w.includes(c)).sort((a, b) => a.lv - b.lv).slice(0, 4);
  const chips = (cs, f = x => hunMain(CH.get(x))) => h('div', { class: 'chips' }, cs.map(x => h('button', { type: 'button', class: 'chip', onclick: () => openChar(x, cs) }, hz(x), h('small', null, f(x))))), sec = (t, ...x) => h('section', { class: 'csec' }, h('h3', null, t), x);
  const pairs = (m, sign) => { const a = [...(m.get(c) || [])].filter(x => CH.has(x)); return a.length ? a : null; }, opp = pairs(OPPOF), syn = pairs(SYNOF), yak = YAK.get(c), len = { L: '첫소리로 쓰일 때 길게 읽어요', S: '첫소리로 쓰일 때 짧게 읽어요', M: '첫소리로 쓰일 때 낱말에 따라 길거나 짧아요' }[o.len];
  const mem = !k ? '아직 배우지 않았어요' : k.sift ? `아는 글자로 골랐어요. ${daysText(Math.max(1, daysBetween(dayStart(now), k.due)))} 확인해요` : `${k.reps}번 보고 ${k.laps}번 틀렸어요. ${daysText(Math.max(1, daysBetween(dayStart(now), k.due)))} 다시 나와요`;
  const act = h('div', { class: 'row' }, !k ? [btn('먼저 배우기', () => { if (!store.want.includes(c)) store.want.unshift(c); save(); toast('새 글자의 맨 앞에 넣었어요'); }, 'small'), btn('아는 글자로 넣기', () => { siftKnown(store, c, now); save(); again(); }, 'small', { id: 'cKnow' })] : btn('처음부터 다시 외우기', () => { delete store.cards[key]; if (!store.want.includes(c)) store.want.unshift(c); save(); again(); toast('새 글자의 맨 앞에 넣었어요'); }, 'small', { id: 'cReset' }), btn('써 보기', () => { closeDialog(); runQueue([{ t: 'trace', c }, { t: 'write', key: 'w' + c, c }].filter((x, i) => i || !store.cards['w' + c]), { title: '써 보기', onEnd: () => refreshView() }); }, 'small', { id: 'cWrite' }));
  const again = () => openChar(c, list), box = h('div', { class: 'dlgbox cbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${c} ${hunFull(o)}`, dataset: { c } },
    h('header', { class: 'chead' }, h('button', { type: 'button', class: 'iconbtn', 'aria-label': '앞 글자', disabled: at === 0 || null, onclick: () => openChar(list[at - 1], list), html: ic('back') }), h('span', { class: 'muted' }, list.length > 1 ? `${at + 1} / ${list.length}` : LEVELS[o.lv]), h('button', { type: 'button', class: 'iconbtn', 'aria-label': '다음 글자', disabled: at >= list.length - 1 || null, onclick: () => openChar(list[at + 1], list), html: ic('next') }), iconBtn('cClose', '닫기', 'close', closeDialog)),
    h('div', { class: 'ctop' }, cell(c, 'big'), h('div', null, h('p', { class: 'hun' }, o.hun.map((x, i) => h('span', { class: 'hl' }, `${x.h.join('·')} `, h('b', null, x.e)))), o.note ? h('p', { class: 'note' }, o.note) : null)),
    h('dl', { class: 'meta' }, [['급수', LEVELS[o.lv]], ['부수', h('span', null, hz(o.rad), ` ${radName(o.rad)}`)], ['총획', `${o.n}획`], ['쓰기', (() => { const w = range(0, TOP + 1).find(lv => writeIn(c, lv)); return w === undefined ? '1급까지 쓰기 범위 밖' : `${LEVELS[w]}부터`; })()]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    compLine(o) ? sec('짜임', compLine(o)) : null, sec('필순', pl ? pl.el : h('p', { class: 'muted' }, '획 자료가 없어요'), strokesOf(c) && strokesOf(c).length !== o.n ? h('p', { class: 'fine' }, '그림의 획수가 공식 총획과 달라요. 모양은 같아요.') : null),
    L.length ? sec('낱말', h('div', { class: 'wrows' }, L.map(w => wordRow(w, c)))) : null, id.length ? sec('사자성어', h('div', { class: 'wrows' }, id.map(w => wordRow(w, c)))) : null,
    fam ? sec('같은 소리 부분', chips([...(CH.has(fam.key) && fam.key !== c ? [fam.key] : []), ...fam.list.map(x => x.c)].slice(0, 14))) : null, al.length ? sec('모양이 비슷한 글자', chips(al)) : null, opp ? sec('뜻이 맞서는 글자', chips(opp)) : null, syn ? sec('뜻이 비슷한 글자', chips(syn.slice(0, 14))) : null,
    yak ? sec('약자', h('p', { class: 'yakp' }, hz(yak))) : null, len ? sec('장단음', h('p', null, len)) : null, sec('내 기억', h('p', null, mem), act));
  openDialog(box);
}
