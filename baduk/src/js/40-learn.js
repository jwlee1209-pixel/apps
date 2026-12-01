// ───────────────────────── 배우기·문제 ─────────────────────────
// 문제 풀기(Session): 내가 두면 수읽기(50-solver)로 그 수가 목표를 이룰 수 있는지 보고, 컴퓨터가 응수한다 —
// 맞는 수면 가장 오래 버티는 수(첫 후보), 틀린 수면 그 수를 깨는 수. 목표를 이루면(따냄·무조건 삶) 정답.
class Session {
  constructor(item) {
    this.item = item;
    this.spec = probSpec(item);
    this.start = this.spec.pos.clone();
    this.reset();
  }
  reset() { this.pos = this.start.clone(); this.used = 0; this.state = 'play'; this.last = 0; this.trail = []; }
  get me() { return this.spec.me; }
  // 목표가 이루어졌나: 'win' | 'lose' | ''
  verdict() {
    const d = probDone(this.pos, this.spec);
    if (!d) return '';
    return d === this.me ? 'win' : 'lose';
  }
  // 컴퓨터의 수: 풀이가 고른 수, 없으면(진 쪽이 쉰다고 나오면) 영역 안 첫 후보
  reply() {
    const { spec } = this;
    let r;
    try { r = probWins(this.pos, spec, this.used); }
    catch (e) { return { mv: PASS, win: null }; }
    let mv = r.best;
    if (mv === PASS) {
      const c = this.pos.toPlay;
      const cand = spec.kind === 'life' ? ldMoves(this.pos, { region: spec.region, inRegion: (() => { const a = new Uint8Array(this.pos.S); spec.region.forEach(p => { a[p] = 1; }); return a; })() }).filter(p => p !== PASS)
        : (spec.A === c ? capAttacks(this.pos, this.pos.head[spec.t], c, spec.net) : capDefends(this.pos, this.pos.head[spec.t], c));
      if (cand.length) mv = cand[0];
    }
    return { mv, win: r.meWins };
  }
  // 내 수 → { ok(맞는 수였나), reply(컴퓨터 수), result('win'|'lose'|'') }
  play(p) {
    const me = this.me;
    this.pos.play(p, me);
    this.trail.push(p);
    if (me === this.spec.A) this.used++;
    let v = this.verdict();
    if (v) { this.state = v; return { ok: v === 'win', reply: 0, result: v }; }
    const r = this.reply();
    const ok = r.win === false || r.win === null;           // 컴퓨터가 못 이기면 내 수가 맞다
    // 사활은 맞는 수를 두면 거기서 정답(수읽기로 결과가 정해졌다 — 백이 두 집을 못 내거나, 두 집이 난다)
    if (ok && this.spec.kind === 'life' && r.win === false) { this.state = 'win'; return { ok: true, reply: 0, result: 'win', proven: true }; }
    if (r.mv !== PASS && this.pos.legal(r.mv, this.pos.toPlay)) { this.pos.play(r.mv, this.pos.toPlay); this.trail.push(r.mv); }
    else this.pos.pass();
    if (this.spec.A !== me && this.spec.kind === 'cap') this.used++;
    v = this.verdict();
    if (v) this.state = v;
    else if (!ok) this.state = 'lose';
    return { ok, reply: r.mv, result: this.state === 'play' ? '' : this.state };
  }
  // 처음 판에서 이기는 첫 수
  answers() { try { return winningMoves(this.start, this.spec); } catch (e) { return (this.item.answer || []).map(a => nameToPt(this.start, a)); } }
}

// ── 배우기 목록 ──
function showLessons() {
  const app = $('#app');
  app.textContent = '';
  const done = LESSONS.filter(l => store.lessons[l.id]).length;
  app.append(h('section', { class: 'screen', id: 'lessons' },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '처음 화면', onclick: () => go('home'), html: ic('back') }), h('h1', null, '규칙 배우기', h('span', { class: 'sub num', text: `${done}/${LESSONS.length}` }))),
    h('div', { class: 'body' },
      h('p', { class: 'hint', style: 'margin:0 2px 12px', text: '차례대로 직접 두어 보며 익힙니다. 한 과는 1~3분입니다.' }),
      h('div', { class: 'list' }, ...LESSONS.map((L, i) => h('button', { class: 'item' + (store.lessons[L.id] ? ' done' : ''), type: 'button', onclick: () => openLesson(i) },
        h('span', { class: 'no num', text: store.lessons[L.id] ? '✓' : String(i + 1) }),
        h('span', null, h('b', { text: L.title }), h('small', { text: L.sum })),
        h('span', { class: 'st', text: `${L.steps.length}단계` })))))));
}
// ── 한 과 ──
const LS = { i: 0, k: 0, board: null, pos: null, st: null, sess: null, ok: false, fb: '', fbOk: false };
function openLesson(i, k = 0) {
  LS.i = i; LS.k = k;
  const L = LESSONS[i];
  const app = $('#app');
  app.textContent = '';
  app.append(h('section', { class: 'screen', id: 'lesson' },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '배우기 목록', onclick: showLessons, html: ic('back') }), h('h1', null, `${i + 1}. ${L.title}`)),
    h('div', { class: 'body' },
      h('div', { class: 'dots', id: 'lsDots' }),
      h('p', { class: 'lesson-text', id: 'lsText' }),
      h('div', { id: 'lsBoard', class: 'lessonboard', style: 'margin:0 auto' }),
      h('div', { class: 'choices', id: 'lsChoices' }),
      h('p', { class: 'feedback', id: 'lsFb', role: 'status', 'aria-live': 'polite' }),
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('button', { class: 'btn', type: 'button', id: 'lsRetry', onclick: () => openStep(), html: ic('retry', 20) + '<span>다시</span>' }),
        h('button', { class: 'btn btn--primary', type: 'button', id: 'lsNext', onclick: nextStep, text: '다음' })))));
  openStep();
}
function openStep() {
  const L = LESSONS[LS.i], st = L.steps[LS.k];
  LS.st = st; LS.ok = st.task === 'info'; LS.fb = ''; LS.fbOk = false; LS.sess = null;
  const rows = st.board.length ? st.board : Array(st.size).fill('.'.repeat(st.size));
  const { pos } = parseBoard(rows, st.size);
  pos.toPlay = colorOf(st.toPlay || 'B');
  if (st.after) { pos.toPlay = colorOf(st.after.color); pos.play(nameToPt(pos, st.after.play), pos.toPlay); }
  LS.pos = pos;
  LS.lastMv = st.after ? nameToPt(pos, st.after.play) : 0;
  if (st.task === 'solve') LS.sess = new Session({ ...st });
  LS.board = new BoardView({ n: st.size, coords: true, onTap: lessonTap, label: '배우기 바둑판' });
  $('#lsBoard').replaceChildren(LS.board.el);
  $('#lsDots').replaceChildren(...L.steps.map((_, j) => h('i', { class: j === LS.k ? 'on' : null })));
  $('#lsText').textContent = st.text;
  const ch = $('#lsChoices');
  ch.textContent = '';
  if (st.task === 'quiz') st.choices.forEach((c, j) => ch.append(h('button', { class: 'btn btn--block', type: 'button', text: c, onclick: () => { if (j === st.answer) { LS.ok = true; feedback(st.ok, true); } else feedback(st.no || '다시 생각해 보세요.', false); } })));
  drawLesson();
}
function drawLesson() {
  const st = LS.st, pos = LS.sess ? LS.sess.pos : LS.pos;
  const marks = (st.marks || []).map(m => ({ p: nameToPt(pos, m.at), t: m.t }));
  LS.board.hoverColor = ['info', 'quiz'].includes(st.task) || LS.ok ? 0 : pos.toPlay;
  LS.board.draw(pos, { marks, last: LS.sess ? LS.sess.trail[LS.sess.trail.length - 1] || 0 : LS.lastMv });
  const fb = $('#lsFb');
  fb.textContent = LS.fb; fb.className = 'feedback' + (LS.fb ? (LS.fbOk ? ' feedback--ok' : ' feedback--no') : '');
  const nx = $('#lsNext');
  nx.disabled = !LS.ok;
  nx.textContent = LS.k === LESSONS[LS.i].steps.length - 1 ? '배우기 마침' : '다음';
  $('#lsRetry').hidden = ['info', 'quiz'].includes(st.task);
}
function feedback(text, ok) { LS.fb = text; LS.fbOk = ok; if (ok) clack(); drawLesson(); }
function lessonTap(p) {
  const st = LS.st;
  if (LS.ok || st.task === 'info' || st.task === 'quiz') return;
  const pos = LS.sess ? LS.sess.pos : LS.pos, me = pos.toPlay;
  if (st.task === 'illegal') {
    if (pos.legal(p, me)) { feedback(st.no || '그곳에는 둘 수 있습니다.', false); return; }
    if (pos.col[p] !== EMPTY) { feedback('돌이 없는 빈 곳 가운데에서 찾아보세요.', false); return; }
    LS.ok = true; feedback(st.ok, true); return;
  }
  if (!pos.legal(p, me)) { feedback(illegalReason(pos, p, me), false); return; }
  if (st.task === 'solve') {
    if (LS.sess.state !== 'play') return;
    const r = LS.sess.play(p);
    clack();
    if (r.result === 'win') { LS.ok = true; feedback(st.ok, true); return; }
    if (!r.ok || r.result === 'lose') { feedback('틀렸습니다. 상대가 막았습니다. ‘다시’를 눌러 다른 곳을 찾아보세요.', false); return; }
    feedback('좋습니다. 상대가 응수했습니다. 계속 두세요.', true); LS.fbOk = true;
    return;
  }
  const c = pos.clone();
  c.play(p, me);
  const P = s2 => nameToPt(pos, s2);
  let ok = false;
  if (st.task === 'any') ok = true;
  else if (st.task === 'pts') ok = st.answer.some(a => P(a) === p);
  else if (st.task === 'capture') ok = c.col[P(st.target)] === EMPTY;
  else if (st.task === 'atari') ok = c.col[P(st.target)] !== EMPTY && c.libCount(c.head[P(st.target)]) === 1;
  else if (st.task === 'escape') ok = c.libCount(c.head[P(st.target)]) >= 3;
  else if (st.task === 'connect') ok = c.head[P(st.a)] === c.head[P(st.b)];
  if (ok) { LS.pos = c; LS.lastMv = p; LS.ok = true; feedback(st.ok || '잘했습니다.', true); }
  else { LS.pos = c; LS.lastMv = p; drawLesson(); setTimeout(() => { if (LS.st === st && !LS.ok) { openStep(); feedback(st.no || '다시 해 보세요.', false); } }, 650); }
}
function nextStep() {
  const L = LESSONS[LS.i];
  if (LS.k < L.steps.length - 1) { LS.k++; openStep(); return; }
  store.lessons[L.id] = Date.now(); save();
  toast(`‘${L.title}’를 마쳤습니다`);
  if (LS.i < LESSONS.length - 1) openLesson(LS.i + 1); else showLessons();
}

// ── 문제 목록 ──
const PROB_STATE = { solved: '맞힘', tried: '다시 풀기' };
function showProblems() {
  const app = $('#app');
  app.textContent = '';
  const solved = PROBLEMS.filter(p => store.probs[p.id] === 'solved').length;
  const body = h('div', { class: 'body' }, h('p', { class: 'hint', style: 'margin:0 2px 4px', text: '틀리면 상대가 왜 안 되는지 응수해 보여 줍니다. 별이 많을수록 어렵습니다.' }));
  const cats = [...new Set(PROBLEMS.map(p => p.cat))];
  for (const cat of cats) {
    body.append(h('div', { class: 'cat', text: cat }), h('div', { class: 'list' }, ...PROBLEMS.filter(p => p.cat === cat).map(p => {
      const st = store.probs[p.id];
      return h('button', { class: 'item' + (st === 'solved' ? ' done' : ''), type: 'button', onclick: () => openProblem(PROBLEMS.indexOf(p)) },
        h('span', { class: 'no num', text: st === 'solved' ? '✓' : p.id.slice(1) }),
        h('span', null, h('b', { text: p.title }), h('small', null, `${colorName(colorOf(p.toPlay))} 차례 · `, h('span', { class: 'stars', text: '★'.repeat(p.lv) + '☆'.repeat(3 - p.lv) }))),
        h('span', { class: 'st', text: PROB_STATE[st] || '' }));
    })));
  }
  app.append(h('section', { class: 'screen', id: 'problems' },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '처음 화면', onclick: () => go('home'), html: ic('back') }), h('h1', null, '문제 풀기', h('span', { class: 'sub num', text: `${solved}/${PROBLEMS.length}` }))),
    body));
}
// ── 문제 하나 ──
const PS = { i: 0, sess: null, board: null, fb: '', fbOk: false, show: null, busy: false };
function openProblem(i) {
  PS.i = i; PS.fb = ''; PS.show = null;
  const p = PROBLEMS[i];
  PS.sess = new Session(p);
  const goalText = p.kind === 'cap' ? `${colorName(PS.sess.me)} 차례: 표시한 ${colorName(3 - PS.sess.me)} 돌을 잡으세요.`
    : p.want === 'kill' ? `${colorName(PS.sess.me)} 차례: ${colorName(3 - PS.sess.me)}을 잡으세요(두 집을 못 내게).` : `${colorName(PS.sess.me)} 차례: ${colorName(PS.sess.me)}을 살리세요(두 집).`;
  const app = $('#app');
  app.textContent = '';
  PS.board = new BoardView({ n: p.size, coords: true, onTap: probTap, label: '문제 바둑판' });
  app.append(h('section', { class: 'screen', id: 'problem' },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '문제 목록', onclick: showProblems, html: ic('back') }),
      h('h1', null, p.title, h('span', { class: 'sub' }, `${p.cat} `, h('span', { class: 'stars', text: '★'.repeat(p.lv) })))),
    h('div', { class: 'body' },
      h('p', { class: 'lesson-text', id: 'pbGoal', text: goalText }),
      h('div', { class: 'lessonboard', style: 'margin:0 auto' }, PS.board.el),
      h('p', { class: 'feedback', id: 'pbFb', role: 'status', 'aria-live': 'polite' }),
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('button', { class: 'btn', type: 'button', id: 'pbRetry', onclick: () => { PS.sess.reset(); PS.fb = ''; PS.show = null; drawProblem(); }, html: ic('retry', 20) + '<span>다시</span>' }),
        h('button', { class: 'btn', type: 'button', id: 'pbTip', onclick: () => { PS.fb = '도움말: ' + p.tip; PS.fbOk = true; drawProblem(); }, text: '도움말' }),
        h('button', { class: 'btn', type: 'button', id: 'pbAns', onclick: showAnswer, text: '정답 보기' })),
      h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'pbNext', style: 'margin-top:10px', onclick: () => openProblem((PS.i + 1) % PROBLEMS.length), text: '다음 문제' }))));
  drawProblem();
}
function drawProblem() {
  const s0 = PS.sess, pos = s0.pos;
  const marks = [];
  if (s0.spec.kind === 'cap' && pos.col[s0.spec.t] === 3 - s0.spec.A) marks.push({ p: s0.spec.t, t: '△' });
  if (PS.show) PS.show.forEach((p, i) => marks.push({ p, t: '○', color: '#1E9A57' }));
  PS.board.hoverColor = s0.state === 'play' ? pos.toPlay : 0;
  PS.board.draw(pos, { marks, last: s0.trail[s0.trail.length - 1] || 0 });
  const fb = $('#pbFb');
  fb.textContent = PS.fb; fb.className = 'feedback' + (PS.fb ? (PS.fbOk ? ' feedback--ok' : ' feedback--no') : '');
}
function probTap(p) {
  const s0 = PS.sess, pos = s0.pos;
  if (s0.state !== 'play' || PS.busy) return;
  if (!pos.legal(p, pos.toPlay)) { PS.fb = illegalReason(pos, p, pos.toPlay); PS.fbOk = false; drawProblem(); return; }
  PS.show = null;
  // 내 수를 먼저 보이고, 조금 뒤 상대 응수
  const before = s0.pos.clone();
  const shown = before.clone(); shown.play(p, before.toPlay);
  clack();
  PS.busy = true;
  PS.board.draw(shown, { last: p });
  setTimeout(() => {
    const r = s0.play(p);
    PS.busy = false;
    const id = PROBLEMS[PS.i].id;
    if (r.result === 'win') {
      const p0 = PROBLEMS[PS.i];
      PS.fb = '정답입니다! ' + (r.proven ? (p0.want === 'kill' ? `이제 ${colorName(3 - s0.me)}은 두 집을 낼 수 없습니다.` : '두 집이 나서 살았습니다.') : `${colorName(3 - s0.me)} 돌을 잡았습니다.`);
      PS.fbOk = true; store.probs[id] = 'solved'; save();
    }
    else if (r.result === 'lose' || !r.ok) { PS.fb = `틀렸습니다. ${colorName(3 - s0.me)}이 ${r.reply ? ptName(pos, r.reply) + '에 두어 ' : ''}막았습니다. ‘다시’로 다른 수를 찾아보세요.`; PS.fbOk = false; if (store.probs[id] !== 'solved') { store.probs[id] = 'tried'; save(); } }
    else { PS.fb = `좋습니다. ${colorName(3 - s0.me)}이 ${r.reply ? ptName(pos, r.reply) : '한 수 쉼'}으로 버팁니다. 계속 두세요.`; PS.fbOk = true; }
    if (r.reply) clack();
    drawProblem();
  }, 380);
}
function showAnswer() {
  PS.sess.reset();
  PS.show = PS.sess.answers();
  PS.fb = PS.show.length ? `정답: ${PS.show.map(p => ptName(PS.sess.pos, p)).join(' 또는 ')}(초록 동그라미)부터 두어 보세요.` : '정답을 찾지 못했습니다.';
  PS.fbOk = true;
  drawProblem();
}
