// ───────────────────────── 골라서 연습: 단원 · 문형 · 발음 · 어려웠던 문장 · 복습 상자 ─────────────────────────
const numRow = (no, title, small, { done = false, cur = false, right = '', onclick, ja = false }) => h('li', null, h('button', { class: 'li' + (done ? ' done' : '') + (cur ? ' cur' : ''), type: 'button', onclick }, h('span', { class: 'no', text: String(no) }), h('span', null, h('b', null, ja ? h('span', { lang: 'ja', text: title }) : title), h('small', null, mixEl(small))), h('span', { class: 'sc', text: right })));
function showUnits() {
  const learned = learnedUnits(), next = nextUnit(store.units, store.settings.unit | 0);
  screen('units', topBar('단원 문장'), h('p', { class: 'lead', text: learned ? `나란히 일본어에서 ${learned}단원까지 배웠어요. 배운 단원부터 소리 내어 말해 보세요.` : '나란히 일본어와 같은 37단원이에요. 1단원부터 차례로 하면 돼요.' }),
    h('ul', { class: 'list' }, UNITS.map((u, i) => { const o = store.units[i]; return numRow(u.no, u.title, o ? `${o.n}번 함 · 마지막 ${dateOf(o.d)}` : i < learned ? '배움 · 아직 말해 보지 않음' : u.gram || '', { done: !!o, cur: i === next, right: o && o.sc ? `${o.sc}점` : '', onclick: () => go('unit', i) }); })));
}
function showUnit(i) {
  const u = UNITS[i]; if (!u) { go('units', null, { replace: true }); return; }
  const all = unitSents(i), own = all.filter(s => s.from === 'unit'), five = daySents(i), run = t => { startRun('free', `${u.no}단원 ${u.title}`, (t === 'k' ? shuffled(five) : five).map(s => ({ t, s }))); if (t === 'k') { store.ses.unit = i; save(); } };
  screen('unit', topBar(`${u.no}단원 ${u.title}`), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', id: 'uFollow', onclick: () => run('s') }, h('span', null, '따라 말하기')), h('button', { class: 'btn primary', type: 'button', id: 'uRecall', onclick: () => run('k') }, h('span', null, '우리말 보고 말하기'))),
    h('p', { class: 'hint', text: `문장 다섯으로 연습해요. 아래에서 하나씩 들어 볼 수도 있어요.` }), h('div', null, own.map(s => sentRow(s, meta(s)))), all.length > own.length ? h('h2', { class: 'sec', text: '낱말 예문' }) : null, h('div', null, all.filter(s => s.from !== 'unit').map(s => sentRow(s, meta(s)))));
  function meta(s) { const f = store.fol[sentKey(s)]; return f ? `따라 말하기 최고 ${f.b}점` : ''; }
}
function showPats() {
  screen('pats', topBar('문형 20'), h('p', { class: 'lead', text: '틀은 그대로 두고 낱말만 갈아 끼우면 한 문형으로 열 마디가 돼요.' }),
    h('ul', { class: 'list' }, PATS.map((p, i) => { const o = store.pats[p.id]; return numRow(i + 1, p.name, p.ko, { ja: true, done: !!o, right: o ? `${Object.keys(obj(o.w)).length}낱말` : '', onclick: () => go('pat', p.id) }); })));
}
function showPat(id) {
  const p = PAT[id]; if (!p) { go('pats', null, { replace: true }); return; }
  const items = patItems(id), upto = Math.max(learnedUnits(), nextUnit(store.units, store.settings.unit | 0) + 1);
  screen('pat', topBar('문형'), h('p', { class: 'ask' }, patTitle(p), h('small', { text: p.ko })), mixEl(p.tip, 'p', { class: 'lead' }),
    h('button', { class: 'btn primary wide big', type: 'button', id: 'pGo', onclick: () => startRun('free', p.ko, [{ t: 'ni', id }, ...patWords(id, upto, obj((store.pats[id] || {}).w)).map(w => ({ t: 'n', id, w }))]) }, h('span', null, '다섯 마디 말하기')),
    h('h2', { class: 'sec', text: `이 문형의 문장 ${items.length}개` }), h('div', null, items.map(x => sentRow(x.s))));
}
function showPoints() {
  screen('points', topBar('발음 연습실'), h('p', { class: 'lead', text: '한국 사람이 자주 틀리는 소리예요. 듣고 고른 다음 말해 봐요.' }),
    h('ul', { class: 'list' }, POINTS.map((p, i) => { const o = store.pts[p.id]; return numRow(i + 1, p.name, p.pairs ? pairWord(p.pairs[0][0]).text + ' / ' + pairWord(p.pairs[0][1]).text : '듣고 따라 하기', { done: !!o, right: o && o.of ? `${Math.round(o.ok / o.of * 100)}%` : '', onclick: () => startRun('free', p.name, pointSteps(p.id, Math.random, 4)) }); })));
}
// 마지막에 잘 말하지 못한 문장(최근 것부터)
function hardSents() {
  const out = new Map(), put = (k, d, sc) => { if (SENT_BY.has(k) && (!out.has(k) || out.get(k).d < d)) out.set(k, { k, d, sc }); };
  for (const k in store.fol) if (!store.fol[k].g) put(k, store.fol[k].l || 0, store.fol[k].b || 0);
  for (const k in store.cards) if (k.startsWith('s:') && store.cards[k].last < PASS) put(k.slice(2), store.cards[k].d || 0, store.cards[k].last);
  return [...out.values()].sort((a, b) => b.d - a.d);
}
function showHard() {
  const list = hardSents();
  screen('hard', topBar('어려웠던 문장'), list.length ? h('p', { class: 'lead', text: '마지막에 잘 되지 않은 문장이에요. 한 번 잘 말하면 여기서 빠져요.' }) : h('p', { class: 'lead', text: '아직 없어요. 연습하다 막힌 문장이 여기에 모여요.' }),
    list.length ? h('button', { class: 'btn primary wide big', type: 'button', id: 'hGo', onclick: () => startRun('free', '어려웠던 문장', list.slice(0, 8).map(x => ({ t: 's', s: x.k }))) }, h('span', null, `${Math.min(8, list.length)}개 다시 말하기`)) : null,
    h('div', null, list.slice(0, 40).map(x => sentRow(SENT_BY.get(x.k), `최고 ${x.sc}점`))));
}
function showReview() {
  const d = today(), all = Object.keys(store.cards).filter(cardOk), due = dueCards(store.cards, d), name = k => (k.startsWith('s:') ? k.slice(2) : PAT[k.slice(2)].name), by = BOX_DAYS.map((_, b) => all.filter(k => (store.cards[k].b || 0) === b).length);
  screen('review', topBar('복습 상자'), h('p', { class: 'lead', text: all.length ? '맞히면 다음 상자로 가고(1·2·4·7·15·30·60일 뒤), 틀리면 첫 상자로 돌아와요.' : '우리말 보고 말하기를 하면 그 문장이 상자에 들어와요.' }),
    due.length ? h('button', { class: 'btn primary wide big', type: 'button', id: 'rGo', onclick: () => startRun('free', '복습', due.slice(0, 20).map(k => reviewStep(k, Math.random, usedWords(k.slice(2))))) }, h('span', null, `${Math.min(20, due.length)}개 복습하기`)) : all.length ? h('p', { class: 'hint', text: '오늘 볼 것은 다 봤어요.' }) : null,
    all.length ? h('dl', { class: 'stats' }, BOX_DAYS.map((n, b) => h('div', null, h('dt', { text: `${n}일 상자` }), h('dd', { text: `${by[b]}개` })))) : null,
    h('ul', { class: 'list' }, all.sort((a, b) => store.cards[a].d - store.cards[b].d).slice(0, 60).map(k => { const c = store.cards[k]; return h('li', { class: 'sayrow' }, h('div', null, h('span', { lang: 'ja', text: name(k) }), h('small', { class: 'muted', text: ` ${c.d <= d ? '오늘' : dateOf(c.d)}` })), h('span', { class: 'muted num', text: `${c.last}점` })); })));
}
