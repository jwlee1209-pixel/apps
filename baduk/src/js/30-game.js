// ───────────────────────── AI와 대국 ─────────────────────────
// 대국 G = { id, n, komi, handicap, setup:[[점,색]], first, moves:[점…](PASS=0), human(흑·백, 0이면 둘이 두기), level, undos, hints,
//           result:{ by:count|resign, winner, diff, text, black, white }, dead:[점…], created, updated }
// 저장: store.cur(두는 중), 끝나면 store.games 맨 앞(40판까지)
const LEVEL_NAMES = { 0: '둘이 두기', 1: '입문', 2: '초급', 3: '중급', 4: '상급' };
const GS = { board: null, pending: 0, job: null, thinking: false, hint: null, est: null, scoring: null, aiWr: null, lastMsg: '', busy: false };

// 접바둑 돌 자리(화점): 2 오른위·왼아래, 3 + 오른아래, 4 + 왼위, 5 + 가운데, 6 + 왼·오른 변, 7 + 가운데, 8 + 위·아래 변, 9 + 가운데
function handicapPoints(n, k) {
  const a = n >= 13 ? 3 : 2, b = n - 1 - a, m = (n - 1) / 2;
  const P = { tr: [b, a], bl: [a, b], br: [b, b], tl: [a, a], c: [m, m], l: [a, m], r: [b, m], t: [m, a], d: [m, b] };
  const order = { 2: ['tr', 'bl'], 3: ['tr', 'bl', 'br'], 4: ['tr', 'bl', 'br', 'tl'], 5: ['tr', 'bl', 'br', 'tl', 'c'], 6: ['tr', 'bl', 'br', 'tl', 'l', 'r'],
    7: ['tr', 'bl', 'br', 'tl', 'l', 'r', 'c'], 8: ['tr', 'bl', 'br', 'tl', 'l', 'r', 't', 'd'], 9: ['tr', 'bl', 'br', 'tl', 'l', 'r', 't', 'd', 'c'] }[k] || [];
  const pos = new Pos(n);
  return order.map(k2 => pos.pt(P[k2][0], P[k2][1]));
}
const maxHandicap = n => (n === 9 ? 5 : 9);
const gState = g => ({ n: g.n, komi: g.komi, setup: g.setup, first: g.first, moves: g.moves });
const gPos = g => buildPos(gState(g));
const aiColor = g => (g.human ? 3 - g.human : 0);
const humanTurn = (g, pos) => !g.result && !GS.scoring && (!g.human || pos.toPlay === g.human);

function newGameSheet() {
  const st = store.settings;
  const o = { size: st.size, color: st.color, level: st.level, handicap: st.handicap };
  sheet('새 대국', (box, close) => {
    const hc = h('output', { class: 'num' });
    const hcNote = h('p', { class: 'hint' });
    const drawHc = () => {
      o.handicap = Math.min(o.handicap, maxHandicap(o.size));
      hc.textContent = o.handicap ? `${o.handicap}점` : '없음';
      hcNote.textContent = o.handicap ? `흑이 화점에 ${o.handicap}점을 먼저 놓고 백이 먼저 둡니다. 덤 0.5집.` : '맞바둑: 흑이 먼저 두고 백이 덤 6.5집을 받습니다.';
    };
    box.append(
      h('div', { class: 'field' }, h('div', { class: 'lab', text: '바둑판' }), seg([[9, '9줄'], [13, '13줄'], [19, '19줄']], o.size, v => { o.size = +v; drawHc(); }, '바둑판 크기'),
        h('p', { class: 'hint', text: '처음에는 9줄이 좋습니다. 한 판이 짧고 AI도 더 셉니다.' })),
      h('div', { class: 'field' }, h('div', { class: 'lab', text: '내 돌' }), seg([['B', '흑(먼저)'], ['W', '백'], ['R', '아무거나']], o.color, v => { o.color = v; }, '내 돌')),
      h('div', { class: 'field' }, h('div', { class: 'lab', text: '상대' }), seg([[1, '입문'], [2, '초급'], [3, '중급'], [4, '상급'], [0, '둘이']], o.level, v => { o.level = +v; }, 'AI 수준'),
        h('p', { class: 'hint', text: '입문은 가끔 실수하고, 상급은 한 수에 10초까지 생각합니다. ‘둘이’는 한 기기로 두 사람이 번갈아 둡니다.' })),
      h('div', { class: 'field' }, h('div', { class: 'lab', text: '접바둑(흑이 먼저 놓는 돌)' }),
        h('div', { class: 'stepper' },
          h('button', { type: 'button', 'aria-label': '줄이기', onclick: () => { o.handicap = o.handicap <= 2 ? 0 : o.handicap - 1; drawHc(); }, text: '−' }), hc,
          h('button', { type: 'button', 'aria-label': '늘리기', onclick: () => { o.handicap = o.handicap === 0 ? 2 : Math.min(maxHandicap(o.size), o.handicap + 1); drawHc(); }, text: '+' })),
        hcNote),
      h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'startGame', onclick: () => { Object.assign(store.settings, o); save(); close(); startGame(o); } }, h('span', { html: ic('play', 20) }), '대국 시작'));
    drawHc();
  });
}
function startGame(o) {
  const n = o.size, hcp = o.handicap >= 2 ? Math.min(o.handicap, maxHandicap(n)) : 0;
  let human = o.color === 'W' ? WHITE : o.color === 'R' ? (Math.random() < 0.5 ? BLACK : WHITE) : BLACK;
  if (+o.level === 0) human = 0;
  const g = {
    id: 'g' + Date.now().toString(36), n, komi: hcp ? 0.5 : 6.5, handicap: hcp, setup: handicapPoints(n, hcp).map(p => [p, BLACK]),
    first: hcp ? WHITE : BLACK, moves: [], human, level: +o.level, undos: 0, hints: 0, result: null, dead: [], created: Date.now(), updated: Date.now(),
  };
  store.cur = g; save();
  GS.aiWr = null;
  showGame();
  if (o.color === 'R' && human) toast(`${colorName(human)}을 잡았습니다`);
}
function saveCur() { if (store.cur) { store.cur.updated = Date.now(); save(); } }

// 대국 화면
function showGame() {
  const g = store.cur;
  if (!g) { go('home'); return; }
  stopAI();
  GS.pending = 0; GS.hint = null; GS.est = null; GS.scoring = null; GS.thinking = false;
  const sub = `${g.n}줄 · ${LEVEL_NAMES[g.level]}${g.handicap ? ` · ${g.handicap}점` : ''}`;
  const app = $('#app');
  app.textContent = '';
  GS.board = new BoardView({ n: g.n, coords: store.settings.coords, onTap: onBoardTap, label: `${g.n}줄 바둑판` });
  const scr = h('section', { class: 'screen', id: 'game' },
    h('header', { class: 'top' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '처음 화면', onclick: () => { stopAI(); go('home'); }, html: ic('back') }),
      h('h1', null, '대국', h('span', { class: 'sub', text: sub })),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '메뉴', id: 'gMenu', onclick: gameMenu, html: ic('more') })),
    h('div', { class: 'body' },
      h('div', { class: 'players', id: 'gPlayers' }),
      h('div', { class: 'wrbar', id: 'gWr', title: 'AI 가 본 승률', hidden: true }, h('i', { style: 'width:50%' }), h('span', { class: 'wb num' }), h('span', { class: 'ww num' })),
      GS.board.el,
      h('div', { class: 'confirm', id: 'gConfirm', hidden: true },
        h('button', { class: 'btn', type: 'button', onclick: () => { GS.pending = 0; renderGame(); }, text: '취소' }),
        h('button', { class: 'btn btn--primary', type: 'button', id: 'gPlace', onclick: () => { const p = GS.pending; GS.pending = 0; humanPlay(p); }, text: '여기에 두기' })),
      h('div', { class: 'msg', id: 'gMsg', role: 'status', 'aria-live': 'polite' }),
      h('div', { id: 'gExtra' })),
    h('nav', { class: 'actions', id: 'gActs' }));
  app.append(scr);
  renderGame();
  continueTurn();
}
const needConfirm = g => (store.settings.confirm === 'on' ? true : store.settings.confirm === 'off' ? false : g.n >= 13 && matchMedia('(pointer: coarse)').matches);

function renderGame() {
  const g = store.cur;
  if (!g || !$('#game')) return;
  const pos = gPos(g), lastMv = g.moves.length ? g.moves[g.moves.length - 1] : 0;
  // 대국자 줄
  const pl = (c, right) => {
    const who = !g.human ? '' : g.human === c ? '나' : `AI · ${LEVEL_NAMES[g.level]}`;
    const cap = pos.cap[c];
    const on = !g.result && !GS.scoring && pos.toPlay === c;
    return h('div', { class: 'pl' + (right ? ' pl--right' : '') + (on ? ' on' : ''), 'aria-current': on ? 'true' : null },
      h('span', { class: 'st st--' + (c === BLACK ? 'b' : 'w') }),
      h('div', { style: 'min-width:0' }, h('b', { text: `${colorName(c)}${who ? ' ' + who : ''}` }), h('small', { class: 'num', text: `잡은 돌 ${cap}${c === WHITE ? ` · 덤 ${g.komi}` : ''}` })));
  };
  $('#gPlayers').replaceChildren(pl(BLACK, false), h('div', { class: 'vs num', text: `${g.moves.length}수` }), pl(WHITE, true));
  // 승률 막대
  const bar = $('#gWr');
  bar.hidden = !(store.settings.wrbar && GS.aiWr != null && g.human);
  if (!bar.hidden) {
    bar.firstChild.style.width = pct(GS.aiWr);
    bar.querySelector('.wb').textContent = GS.aiWr >= 0.12 ? `흑 ${pct(GS.aiWr)}` : '';
    bar.querySelector('.ww').textContent = GS.aiWr <= 0.88 ? `백 ${pct(1 - GS.aiWr)}` : '';
  }
  // 판
  const opts = { last: lastMv };
  if (store.settings.numbers) { const nums = new Map(); g.moves.forEach((m, i) => { if (m) nums.set(m, i + 1); }); opts.numbers = nums; }
  if (GS.hint && GS.hint.at === g.moves.length) opts.hints = GS.hint.top.map((t, i) => ({ p: t.mv, label: 'ABC'[i] }));
  if (GS.est && GS.est.at === g.moves.length) { opts.owner = GS.est.owner; opts.dead = new Set(GS.est.dead); }
  if (GS.scoring) { opts.owner = GS.scoring.terrOwner; opts.dead = GS.scoring.dead; opts.last = 0; }
  if (GS.pending) opts.ghost = { p: GS.pending, c: pos.toPlay };
  GS.board.hoverColor = humanTurn(g, pos) && !GS.thinking ? pos.toPlay : 0;
  GS.board.draw(pos, opts);
  $('#gConfirm').hidden = !GS.pending;
  // 알림 줄
  const msg = $('#gMsg');
  msg.className = 'msg';
  msg.textContent = '';
  if (GS.thinking) msg.append(h('span', { class: 'spin' }), h('span', { text: GS.thinkText || 'AI가 생각하는 중…' }));
  else if (g.result) { msg.className = 'msg ' + (g.human && g.result.winner === g.human ? 'msg--good' : g.human ? 'msg--bad' : ''); msg.append(h('b', { text: resultLine(g) })); }
  else if (GS.scoring) msg.append(h('span', { text: '계가: 죽은 돌이 맞지 않으면 그 돌을 눌러 고치세요.' }));
  else if (GS.hint && GS.hint.at === g.moves.length) msg.append(h('span', { text: '추천 수 ' + GS.hint.top.map((t, i) => `${'ABC'[i]} ${ptName(pos, t.mv)} ${pct(t.wr)}`).join(' · ') + ` (${colorName(pos.toPlay)} 승률)` }));
  else if (GS.est && GS.est.at === g.moves.length) msg.append(h('span', { text: '형세: ' + estLine(GS.est.diff) + ' — 작은 네모가 그 색의 집이 될 곳, ×는 잡힐 돌입니다.' }));
  else if (GS.lastMsg) msg.append(h('span', { text: GS.lastMsg }));
  else msg.append(h('span', { text: !g.human ? `${colorName(pos.toPlay)} 차례입니다.` : pos.toPlay === g.human ? `${colorName(g.human)} 차례입니다. 둘 곳을 누르세요${needConfirm(g) ? '(두 번 누르면 놓입니다)' : ''}.` : '' }));
  // 아래 단추
  const acts = $('#gActs');
  acts.textContent = '';
  const extra = $('#gExtra');
  extra.textContent = '';
  if (GS.scoring) {
    const sc = GS.scoring.score;
    if (sc) extra.append(scoreCard(g, sc, false));
    acts.style.gridTemplateColumns = '1fr 1fr';
    acts.append(
      h('button', { class: 'act', type: 'button', onclick: resumePlay }, h('span', { html: ic('undo') }), '이어 두기'),
      h('button', { class: 'act act--on', type: 'button', id: 'gConfirmScore', onclick: confirmScore, disabled: sc ? null : true }, h('span', { html: ic('check') }), '계가 확정'));
    return;
  }
  if (g.result) {
    if (g.result.by === 'count' && g.result.score) extra.append(scoreCard(g, g.result.score, true));
    acts.style.gridTemplateColumns = '1fr 1fr 1fr';
    acts.append(
      h('button', { class: 'act', type: 'button', onclick: () => openReview(g) }, h('span', { html: ic('eye') }), 'AI 복기'),
      h('button', { class: 'act', type: 'button', onclick: newGameSheet }, h('span', { html: ic('plus') }), '새 대국'),
      h('button', { class: 'act', type: 'button', onclick: () => go('home') }, h('span', { html: ic('back') }), '처음으로'));
    return;
  }
  acts.style.gridTemplateColumns = '';
  const myTurn = humanTurn(g, pos);
  const A = (id, icon, label, fn, on, dis) => h('button', { class: 'act' + (on ? ' act--on' : ''), type: 'button', id, onclick: fn, disabled: dis || null, 'aria-pressed': on ? 'true' : null }, h('span', { html: ic(icon) }), label);
  acts.append(
    A('gUndo', 'undo', '무르기', undoMove, false, !g.moves.length),
    A('gHint', 'bulb', '힌트', toggleHint, GS.hint && GS.hint.at === g.moves.length, !myTurn || GS.thinking),
    A('gEst', 'map', '형세', toggleEst, GS.est && GS.est.at === g.moves.length, GS.thinking),
    A('gPass', 'pass', '한 수 쉼', humanPass, false, !myTurn || GS.thinking),
    A('gMore', 'more', '더보기', gameMenu, false, false));
}
const estLine = d => (Math.abs(d) < 1 ? '비슷합니다' : `${d > 0 ? '흑' : '백'} 약 ${Math.round(Math.abs(d))}집 우세`);
function resultLine(g) {
  const r = g.result;
  if (!r) return '';
  if (r.by === 'resign') return `${colorName(r.winner)} 불계승 — ${colorName(3 - r.winner)}${g.human === 3 - r.winner ? '(내가)' : g.human ? '(AI가)' : ''} 기권했습니다.`;
  const me = g.human ? (r.winner === g.human ? ' 이겼습니다!' : ' 졌습니다.') : '';
  return `${r.text}.${me}`;
}
function scoreCard(g, sc, done) {
  const row = (a, b) => h('tr', null, h('td', { text: a }), h('td', { class: 'num', text: b }));
  const f = v => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  return h('div', { class: 'score', id: 'gScore' },
    h('h3', { text: done ? resultText(sc.diff) : `지금 세면 ${resultText(sc.diff)}` }),
    h('table', null,
      row('흑 집', `${sc.tb}`), row('흑이 잡은 돌(따낸 돌 + 죽은 백)', `${sc.capB}`),
      row('백 집', `${sc.tw}`), row('백이 잡은 돌(따낸 돌 + 죽은 흑)', `${sc.capW}`), row('덤', `${g.komi}`),
      row('합계', `흑 ${f(sc.black)} : 백 ${f(sc.white)}`)));
}

function continueTurn() {
  const g = store.cur;
  if (!g || g.result || GS.scoring || GS.thinking) return;
  const pos = gPos(g);
  const n = g.moves.length;
  if (n >= 2 && g.moves[n - 1] === PASS && g.moves[n - 2] === PASS) { startScoring(); return; }
  if (g.human && pos.toPlay !== g.human) aiTurn();
}
function stopAI() {
  if (GS.job) { getAI().stop(GS.job.id); GS.job = null; }
  GS.thinking = false;
}
async function aiTurn() {
  const g = store.cur;
  if (!g) return;
  GS.thinking = true; GS.thinkText = 'AI가 생각하는 중…'; GS.lastMsg = '';
  renderGame();
  const t0 = Date.now();
  const job = GS.job = getAI().run('move', gState(g), { level: g.level }, {
    onProgress: m => { if (GS.job === job) { GS.thinkText = `AI가 생각하는 중… ${m.playouts.toLocaleString('ko-KR')}판 읽음`; const el = $('#gMsg span:last-child'); if (el && GS.thinking) el.textContent = GS.thinkText; } },
  });
  let r;
  try { r = await job.done; } catch (e) { if (GS.job === job) { GS.job = null; GS.thinking = false; GS.lastMsg = 'AI 가 수를 찾지 못했습니다: ' + e.message; renderGame(); } return; }
  if (GS.job !== job || store.cur !== g || r.stopped) return;
  const wait = 450 - (Date.now() - t0);
  if (wait > 0) await new Promise(res => setTimeout(res, wait));
  if (GS.job !== job || store.cur !== g) return;
  GS.job = null; GS.thinking = false;
  const me = aiColor(g);
  GS.aiWr = me === BLACK ? r.wr : 1 - r.wr;
  if (r.resign) { finishGame({ by: 'resign', winner: g.human }); return; }
  g.moves.push(r.move);
  saveCur();
  const pos = gPos(g);
  if (r.move === PASS) {
    GS.lastMsg = g.moves.length >= 2 && g.moves[g.moves.length - 2] === PASS ? '' : 'AI가 한 수 쉬었습니다. 더 둘 곳이 없으면 나도 ‘한 수 쉼’을 누르세요. 둘이 이어 쉬면 계가합니다.';
  } else {
    clack();
    GS.lastMsg = `AI: ${ptName(pos, r.move)}${pos.cap[me] > gPos({ ...g, moves: g.moves.slice(0, -1) }).cap[me] ? ' — 돌을 따냈습니다' : ''}`;
  }
  renderGame();
  continueTurn();
}
function illegalReason(pos, p, c) {
  if (pos.col[p] !== EMPTY) return '이미 돌이 있습니다.';
  if (p === pos.ko) return '패: 방금 따낸 자리는 바로 되따낼 수 없습니다. 다른 곳에 한 수 두세요.';
  return '자충수: 활로가 없는 곳에는 둘 수 없습니다.';
}
function onBoardTap(p) {
  const g = store.cur;
  if (!g) return;
  const pos = gPos(g);
  if (GS.scoring) { toggleDead(p); return; }
  if (g.result) return;
  if (GS.thinking) { toast('AI 차례입니다'); return; }
  if (!humanTurn(g, pos)) return;
  if (!pos.legal(p, pos.toPlay)) { toast(illegalReason(pos, p, pos.toPlay)); GS.pending = 0; renderGame(); return; }
  if (needConfirm(g) && GS.pending !== p) { GS.pending = p; renderGame(); return; }
  GS.pending = 0;
  humanPlay(p);
}
function humanPlay(p) {
  const g = store.cur, pos = gPos(g);
  if (!pos.legal(p, pos.toPlay)) return;
  const before = pos.cap[pos.toPlay];
  pos.play(p, pos.toPlay);
  g.moves.push(p);
  clack();
  GS.hint = null; GS.est = null;
  GS.lastMsg = pos.cap[3 - pos.toPlay] > before ? `${pos.cap[3 - pos.toPlay] - before}점을 따냈습니다.` : '';
  saveCur();
  renderGame();
  continueTurn();
}
function humanPass() {
  const g = store.cur;
  if (!g || GS.thinking) return;
  g.moves.push(PASS);
  GS.hint = null; GS.est = null; GS.lastMsg = '';
  saveCur();
  renderGame();
  continueTurn();
}
function undoMove() {
  const g = store.cur;
  if (!g || !g.moves.length) return;
  if (GS.thinking) stopAI();
  // 둘이 두기는 한 수, AI 와는 내 차례가 될 때까지(내 마지막 수까지)
  if (!g.human) g.moves.pop();
  else do { g.moves.pop(); } while (g.moves.length && gPos(g).toPlay !== g.human);
  g.undos++;
  GS.hint = null; GS.est = null; GS.lastMsg = '한 수 물렀습니다.'; GS.pending = 0;
  saveCur();
  renderGame();
  continueTurn();
}
async function toggleHint() {
  const g = store.cur;
  if (!g || GS.busy) return;
  if (GS.hint && GS.hint.at === g.moves.length) { GS.hint = null; renderGame(); return; }
  GS.busy = true; GS.est = null;
  const msg = $('#gMsg');
  msg.replaceChildren(h('span', { class: 'spin' }), h('span', { text: 'AI가 좋은 수를 찾는 중…' }));
  try {
    const at = g.moves.length;
    const r = await getAI().run('hint', gState(g), {}).done;
    if (store.cur === g && g.moves.length === at) { GS.hint = { at, top: r.top }; g.hints++; saveCur(); }
  } catch (e) { toast('힌트를 찾지 못했습니다'); }
  GS.busy = false;
  renderGame();
}
async function toggleEst() {
  const g = store.cur;
  if (!g || GS.busy) return;
  if (GS.est && GS.est.at === g.moves.length) { GS.est = null; renderGame(); return; }
  GS.busy = true; GS.hint = null;
  const msg = $('#gMsg');
  msg.replaceChildren(h('span', { class: 'spin' }), h('span', { text: '형세를 보는 중…' }));
  try {
    const at = g.moves.length;
    const r = await getAI().run('estimate', gState(g), {}).done;
    if (store.cur === g && g.moves.length === at) GS.est = { at, owner: r.owner, dead: r.dead, diff: r.diff };
  } catch (e) { toast('형세를 보지 못했습니다'); }
  GS.busy = false;
  renderGame();
}
function gameMenu() {
  const g = store.cur;
  sheet('대국 메뉴', (box, close) => {
    const M = (icon, text, fn, cls) => h('button', { type: 'button', class: cls || null, onclick: () => { close(); fn(); } }, h('span', { html: ic(icon) }), text);
    const menu = h('div', { class: 'menu' });
    if (g && !g.result) menu.append(M('flag', '기권하기', resignGame, 'danger'));
    menu.append(M('plus', '새 대국', newGameSheet),
      M('coord', store.settings.coords ? '좌표 숨기기' : '좌표 보이기', () => { store.settings.coords = !store.settings.coords; save(); showGame(); }),
      M('list', store.settings.numbers ? '수 번호 숨기기' : '수 번호 보기', () => { store.settings.numbers = !store.settings.numbers; save(); renderGame(); }),
      M('save', '기보 저장(SGF)', () => downloadSgf(g)),
      M('gear', '설정', settingsSheet));
    box.append(menu);
  });
}
async function resignGame() {
  const g = store.cur;
  if (!g || g.result) return;
  if (!(await ask('기권할까요? 이 대국은 상대의 불계승으로 끝납니다.', { ok: '기권', danger: true }))) return;
  stopAI();
  const pos = gPos(g);
  finishGame({ by: 'resign', winner: g.human ? 3 - g.human : 3 - pos.toPlay });
}

// 계가
async function startScoring() {
  const g = store.cur;
  GS.scoring = { dead: new Set(), score: null, terrOwner: null, wait: true };
  renderGame();
  const msg = $('#gMsg');
  msg.replaceChildren(h('span', { class: 'spin' }), h('span', { text: '둘 다 쉬었습니다. 죽은 돌을 찾는 중…' }));
  let dead = [];
  try { dead = (await getAI().run('dead', gState(g), {}).done).dead || []; } catch (e) { dead = []; }
  if (store.cur !== g || !GS.scoring) return;
  GS.scoring.dead = new Set(dead);
  rescore();
  renderGame();
}
function rescore() {
  const g = store.cur, pos = gPos(g), sc = territoryScore(pos, GS.scoring.dead, g.komi);
  const own = new Float32Array(pos.S);
  for (let p = 0; p < pos.S; p++) own[p] = sc.terr[p] === BLACK ? 1 : sc.terr[p] === WHITE ? -1 : 0;
  GS.scoring.score = sc; GS.scoring.terrOwner = own;
}
function toggleDead(p) {
  const g = store.cur, pos = gPos(g), c = pos.col[p];
  if (c !== BLACK && c !== WHITE) return;
  const st = pos.stones(pos.head[p]), d = GS.scoring.dead, on = !d.has(p);
  for (const q of st) { if (on) d.add(q); else d.delete(q); }
  rescore();
  renderGame();
}
function resumePlay() {
  const g = store.cur;
  // 마지막 쉼을 거두고 이어 둔다(쉰 사람이 다시 둔다)
  while (g.moves.length && g.moves[g.moves.length - 1] === PASS) g.moves.pop();
  GS.scoring = null; GS.lastMsg = '이어 둡니다. 더 둘 곳을 마저 두세요.';
  saveCur();
  renderGame();
  continueTurn();
}
function confirmScore() {
  const g = store.cur, sc = GS.scoring && GS.scoring.score;
  if (!sc) return;
  g.dead = [...GS.scoring.dead];
  const score = { tb: sc.tb, tw: sc.tw, capB: sc.capB, capW: sc.capW, black: sc.black, white: sc.white, diff: sc.diff };
  GS.scoring = null;
  finishGame({ by: 'count', winner: sc.diff > 0 ? BLACK : WHITE, diff: sc.diff, text: resultText(sc.diff), score });
}
function finishGame(result) {
  const g = store.cur;
  if (!g) return;
  g.result = result; g.updated = Date.now();
  store.games = [g, ...store.games.filter(x => x.id !== g.id)].slice(0, 40);
  save();
  GS.hint = null; GS.est = null; GS.lastMsg = '';
  renderGame();
}

// SGF 기보(다른 바둑 프로그램에서 열 수 있다)
function toSgf(g) {
  const pos = new Pos(g.n), a = p => { const [x, y] = pos.xy(p); return String.fromCharCode(97 + x) + String.fromCharCode(97 + y); };
  let s2 = `(;GM[1]FF[4]CA[UTF-8]AP[바둑배움터]SZ[${g.n}]KM[${g.komi}]`;
  if (g.handicap) s2 += `HA[${g.handicap}]AB` + g.setup.map(([p]) => `[${a(p)}]`).join('');
  s2 += `PB[${g.human === BLACK ? '나' : g.human ? 'AI' : '흑'}]PW[${g.human === WHITE ? '나' : g.human ? 'AI' : '백'}]DT[${new Date(g.created).toISOString().slice(0, 10)}]`;
  if (g.result) s2 += `RE[${g.result.by === 'resign' ? (g.result.winner === BLACK ? 'B' : 'W') + '+R' : (g.result.diff > 0 ? 'B+' : 'W+') + Math.abs(g.result.diff)}]`;
  let c = g.first;
  for (const m of g.moves) { s2 += `;${c === BLACK ? 'B' : 'W'}[${m === PASS ? '' : a(m)}]`; c = 3 - c; }
  return s2 + ')';
}
function downloadSgf(g) {
  if (!g) return;
  const blob = new Blob([toSgf(g)], { type: 'application/x-go-sgf' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `바둑_${new Date(g.created).toISOString().slice(0, 10)}_${g.n}줄.sgf` });
  document.body.append(a); a.click(); a.remove();
  toast('기보 파일(SGF)을 저장했습니다');
}
