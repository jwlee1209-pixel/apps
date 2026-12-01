// ───────────────────────── 복기 ─────────────────────────
// 끝난 대국을 한 수씩 다시 본다. AI 가 수마다 그 수를 두기 전 판을 읽어 흑 승률을 매기고(차례로, 다 읽으면 대국에 저장),
// 둔 사람 쪽 승률이 15%p 넘게 떨어진 수는 ‘실수’(30%p 넘으면 ‘큰 실수’)로 표시하고 AI 가 고른 수를 초록 점선으로 보여 준다.
const RV = { g: null, k: 0, board: null, job: null };
const reviewItems = g => (g.review && g.review.items) || [];
function openReview(g) {
  stopAI();
  RV.g = g; RV.k = 0;
  const app = $('#app');
  app.textContent = '';
  RV.board = new BoardView({ n: g.n, coords: store.settings.coords, onTap: () => {}, label: '복기 바둑판' });
  const sub = `${g.n}줄 · ${LEVEL_NAMES[g.level]}${g.result ? ' · ' + (g.result.by === 'resign' ? `${colorName(g.result.winner)} 불계승` : g.result.text) : ''}`;
  app.append(h('section', { class: 'screen', id: 'review' },
    h('header', { class: 'top' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '뒤로', onclick: () => { stopReview(); go(store.cur === g ? 'game' : 'records'); }, html: ic('back') }),
      h('h1', null, '복기', h('span', { class: 'sub', text: sub })),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '기보 저장', onclick: () => downloadSgf(g), html: ic('save') })),
    h('div', { class: 'body' },
      RV.board.el,
      s('svg', { class: 'graph', id: 'rvGraph', viewBox: '0 0 600 120', role: 'img', 'aria-label': '흑 승률 그래프' }),
      h('div', { class: 'progress', id: 'rvProg', hidden: true }, h('i', { style: 'width:0' })),
      h('div', { class: 'nav5' },
        h('button', { class: 'btn', type: 'button', 'aria-label': '처음', onclick: () => rvGo(0), html: ic('first') }),
        h('button', { class: 'btn', type: 'button', 'aria-label': '앞 수', id: 'rvPrev', onclick: () => rvGo(RV.k - 1), html: ic('prev') }),
        h('button', { class: 'btn', type: 'button', 'aria-label': '다음 수', id: 'rvNext', onclick: () => rvGo(RV.k + 1), html: ic('next') }),
        h('button', { class: 'btn', type: 'button', 'aria-label': '끝', onclick: () => rvGo(g.moves.length), html: ic('last') })),
      h('div', { class: 'note', id: 'rvNote', role: 'status', 'aria-live': 'polite' }),
      h('div', { class: 'cat', text: '실수한 수' }),
      h('div', { class: 'list', id: 'rvList' }))));
  const graph = $('#rvGraph');
  const pick = e => { const r = graph.getBoundingClientRect(); rvGo(Math.round((e.clientX - r.left) / r.width * g.moves.length)); };
  graph.addEventListener('pointerdown', e => { pick(e); graph.setPointerCapture(e.pointerId); });
  graph.addEventListener('pointermove', e => { if (e.buttons) pick(e); });
  RV.board.el.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' && e.shiftKey) rvGo(RV.k - 1); });
  rvGo(0);
  if (reviewItems(g).length < g.moves.length + 1 && !(g.review && g.review.complete)) runReview();
}
function stopReview() { if (RV.job) { getAI().stop(RV.job.id); RV.job = null; } }
async function runReview() {
  const g = RV.g;
  const items = reviewItems(g).slice();
  const prog = $('#rvProg');
  prog.hidden = false;
  const total = g.moves.length + 1;
  const job = RV.job = getAI().run('review', gState(g), {}, {
    onItem: it => {
      if (RV.g !== g) return;
      items[it.i] = it;
      g.review = { items, complete: false };
      prog.firstChild.style.width = pct(items.filter(Boolean).length / total);
      rvDraw();
    },
  });
  try { await job.done; } catch (e) { toast('복기 분석을 마치지 못했습니다'); }
  if (RV.job !== job) return;
  RV.job = null;
  g.review = { items, complete: true };
  save();
  prog.hidden = true;
  rvDraw();
}
// 수 i(0부터)의 평가: 둔 사람, 두기 전·뒤 그 사람 승률, 떨어진 정도, AI 수
function moveEval(g, i) {
  const items = reviewItems(g), a = items[i], b = items[i + 1];
  if (!a || !b) return null;
  const mover = a.toPlay, before = mover === BLACK ? a.black : 1 - a.black, after = mover === BLACK ? b.black : 1 - b.black;
  const loss = before - after;
  return { mover, before, after, loss, best: a.best, bad: loss >= 0.3 ? 2 : loss >= 0.15 ? 1 : 0 };
}
function rvGo(k) {
  const g = RV.g;
  RV.k = Math.max(0, Math.min(g.moves.length, k));
  rvDraw();
}
function rvDraw() {
  const g = RV.g, k = RV.k;
  if (!$('#review')) return;
  const pos = buildPos({ ...gState(g), moves: g.moves.slice(0, k) });
  const ev = k > 0 ? moveEval(g, k - 1) : null;
  const opts = { last: k > 0 ? g.moves[k - 1] : 0 };
  if (ev && ev.bad && ev.best && ev.best !== g.moves[k - 1]) opts.better = ev.best;
  if (store.settings.numbers) { const nums = new Map(); g.moves.slice(0, k).forEach((m, i) => { if (m) nums.set(m, i + 1); }); opts.numbers = nums; }
  if (k === g.moves.length && g.result && g.result.by === 'count') opts.dead = new Set(g.dead || []);
  RV.board.draw(pos, opts);
  $('#rvPrev').disabled = k === 0; $('#rvNext').disabled = k === g.moves.length;
  // 알림
  const note = $('#rvNote');
  note.textContent = '';
  if (k === 0) note.append(`처음 판입니다. ‘다음 수’로 한 수씩 보세요. 모두 ${g.moves.length}수.`);
  else {
    const m = g.moves[k - 1], mover = colorName(buildPos({ ...gState(g), moves: g.moves.slice(0, k - 1) }).toPlay);
    note.append(h('b', { class: 'num', text: `${k}수 ${mover} ${m === PASS ? '한 수 쉼' : ptName(pos, m)}` }));
    if (ev) {
      note.append(` — ${mover} 승률 ${pct(ev.before)} → ${pct(ev.after)} `);
      if (ev.bad) note.append(h('span', { class: 'tag tag--bad', text: ev.bad === 2 ? '큰 실수' : '실수' }), ` AI 는 ${ev.best ? ptName(pos, ev.best) : '한 수 쉼'}(초록 점선)를 골랐습니다.`);
      else if (ev.loss <= 0.02) note.append(h('span', { class: 'tag tag--good', text: '좋은 수' }));
    } else if (RV.job) note.append(' — AI 가 살피는 중…');
  }
  rvGraph();
  // 실수 목록(둘이 두기면 둘 다, 아니면 내 수만)
  const list = $('#rvList');
  list.textContent = '';
  const p0 = new Pos(g.n);
  for (let i = 0; i < g.moves.length; i++) {
    const e = moveEval(g, i);
    if (!e || !e.bad || (g.human && e.mover !== g.human)) continue;
    list.append(h('button', { class: 'item', type: 'button', onclick: () => rvGo(i + 1) },
      h('span', { class: 'no num', text: String(i + 1) }),
      h('span', null, h('b', { text: `${colorName(e.mover)} ${g.moves[i] === PASS ? '한 수 쉼' : ptName(p0, g.moves[i])} → AI ${e.best ? ptName(p0, e.best) : '쉼'}` }), h('small', { class: 'num', text: `승률 ${pct(e.before)} → ${pct(e.after)}` })),
      h('span', { class: 'tag tag--bad', text: e.bad === 2 ? '큰 실수' : '실수' })));
  }
  if (!list.children.length) list.append(h('p', { class: 'hint', text: reviewItems(g).filter(Boolean).length > g.moves.length ? '크게 떨어진 수가 없습니다. 잘 두었습니다!' : 'AI 가 살핀 수부터 나타납니다.' }));
}
function rvGraph() {
  const g = RV.g, svg = $('#rvGraph'), items = reviewItems(g), N = Math.max(1, g.moves.length);
  // 화면 너비대로 그린다(늘이면 점·글자가 찌그러진다)
  const Wd = Math.max(240, Math.round(svg.getBoundingClientRect().width) || 600);
  svg.setAttribute('viewBox', `0 0 ${Wd} 120`);
  svg.textContent = '';
  const X = i => 4 + (i / N) * (Wd - 8), Y = v => 112 - v * 104;
  svg.append(s('rect', { x: 0, y: 0, width: Wd, height: 120, fill: 'var(--surface)' }), s('line', { x1: 0, y1: Y(0.5), x2: Wd, y2: Y(0.5), stroke: 'var(--line)', 'stroke-dasharray': '4 4' }));
  const pts = items.map((it, i) => (it ? `${X(i).toFixed(1)},${Y(it.black).toFixed(1)}` : null)).filter(Boolean);
  if (pts.length > 1) {
    svg.append(s('polyline', { points: `0,${Y(0)} ${pts.join(' ')} ${X(items.length - 1).toFixed(1)},${Y(0)}`, fill: 'rgba(20,20,20,.12)', stroke: 'none' }),
      s('polyline', { points: pts.join(' '), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2 }));
  }
  for (let i = 0; i < g.moves.length; i++) {
    const e = moveEval(g, i);
    if (e && e.bad && (!g.human || e.mover === g.human)) svg.append(s('circle', { cx: X(i + 1), cy: Y(items[i + 1].black), r: e.bad === 2 ? 5 : 3.5, fill: 'var(--bad)' }));
  }
  svg.append(s('line', { x1: X(RV.k), y1: 0, x2: X(RV.k), y2: 120, stroke: 'var(--accent)', 'stroke-width': 2 }),
    s('text', { x: 6, y: 16, 'font-size': 13, fill: 'var(--ink-3)' }, '흑 승률'));
}
