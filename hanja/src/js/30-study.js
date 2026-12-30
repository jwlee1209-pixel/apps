// ───────────────────────── 오늘의 공부: 떠올리기 → 새 글자 → 쓰기 → 시험 문제 ─────────────────────────
// 차례(RUN.q)의 하나하나: card 떠올리고 스스로 채점 · write 외워 쓰기 · trace 따라 쓰기 · quiz 보기 문제 · new 새 글자 꾸리기 · sift 가려내기 한 쪽 · meet 새 글자 보기
let RUN = null;
const GROUP = 5, SIFT_N = 12, PAGES = 8;
function stage(cls = '') {
  const t = $('#toast'); if (t) t.classList.remove('on');
  let s = $('#stage'); if (!s) { s = h('div', { id: 'stage' }); document.body.append(s); }
  s.className = cls; s.hidden = false; document.body.classList.add('staged'); return s;
}
function leaveStage() { const s = $('#stage'); if (s) { s.hidden = true; s.replaceChildren(); } document.body.classList.remove('staged'); disarmBack('stage'); }
const itemOf = key => { const x = key.slice(1); if (key[0] === 'r') return cardItem(key); if (key[0] === 'w') return { t: 'write', key, c: x }; if (key[0] === 'm') return WMAP.has(x) ? { t: 'card', key, mode: 'word', w: WMAP.get(x) } : null; const q = quizOfKey(key, S().goal); return q ? { t: 'quiz', q, key } : null; };
// 글자 카드: 어느 만큼 익으면 낱말 읽기와 번갈아 묻는다(시험에서 가장 많이 나오는 것이 독음)
function cardItem(key) {
  const c = key.slice(1), k = cardOf(store, key);
  if (k && k.s >= 6 && k.reps % 2 === 0) { const w = pick(wordsFor(c, { lv: S().goal, known: knownNow, max: 4 }).filter(w => w.ez <= 3 && w.lv <= S().goal), Math.random); if (w) return { t: 'card', key, mode: 'word', w, c }; }
  return { t: 'card', key, mode: 'char', c };
}
function startStudy({ more = 0 } = {}) {
  const now = nowMin(), p = planOf(store, now), rev = p.due.map(itemOf).filter(Boolean), n = more || p.fresh, half = Math.min(25, Math.ceil(rev.length / 2)), q = [];
  q.push(...rev.slice(0, half)); if (n) q.push({ t: 'new', n }); q.push(...rev.slice(half));
  if (!more && p.wfresh) q.push({ t: 'newwrite', n: p.wfresh });
  if (!more) q.push(...p.idioms.map(x => ({ t: 'idiom', x })), { t: 'types', n: p.types, idioms: p.idioms });
  runQueue(q, { title: '오늘의 공부' });
}
// 고른 것만 공부(글자 카드의 ‘외우기’, 모의시험에서 틀린 것)
function runQueue(q, { title = '', onEnd = null } = {}) {
  RUN = { q, i: 0, title, onEnd, ok: 0, no: 0, fresh: 0, sec: 0, t0: performance.now(), last: null, pages: 0, missed: new Map(), done: false, sifted: [0, 0] };
  const s = stage('study');
  s.replaceChildren(h('header', { class: 'shead' }, iconBtn('sClose', '그만하기', 'close', stopStudy), h('div', { class: 'sprog', role: 'progressbar', 'aria-label': '진행' }, h('i', { id: 'sBar' })), iconBtn('sUndo', '방금 것 되돌리기', 'undo', undoLast)), h('div', { id: 'sBody', class: 'sbody' }), h('footer', { id: 'sFoot', class: 'sfoot' }));
  armBack('stage', stopStudy); showItem();
}
function stopStudy() { if (!RUN) { leaveStage(); refreshView(); return; } if (RUN.done || RUN.i === 0) { endRun(); return; } tick(); saveNow(); const f = RUN.sifted, only = RUN.title === '아는 글자 빼기'; endRun(); toast(only && f[0] + f[1] ? siftLine(f) : '여기까지 저장했어요. 남은 것은 다음에 이어서 나와요.', 4000); }
function endRun() { const f = RUN && RUN.onEnd; RUN = null; leaveStage(); if (f) f(); else go('home', false); }
function tick() { if (!RUN) return; const d = Math.min(60, (performance.now() - RUN.t0) / 1000); RUN.t0 = performance.now(); RUN.sec += d; touchDay(store, nowMin(), 3, Math.round(d)); }
const left = () => sum(RUN.q.slice(RUN.i).map(x => (x.t === 'new' ? x.n * 3 : x.t === 'types' || x.t === 'newwrite' ? x.n : 1)));
function showItem() {
  const it = RUN.q[RUN.i], body = $('#sBody'), foot = $('#sFoot');
  $('#sBar').style.width = `${Math.round(RUN.i / Math.max(1, RUN.i + left()) * 100)}%`; $('#sUndo').disabled = !RUN.last;
  body.replaceChildren(); foot.replaceChildren(); body.scrollTop = 0; body.className = 'sbody'; RUN.key = null; RUN.t0 = performance.now();
  if (!it) { finishRun(); return; }
  ({ card: showCard, write: showWrite, trace: showTrace, quiz: showQuiz, new: showNew, newwrite: showNewWrite, types: showTypes, sift: showSift, meet: showMeet, idiom: showIdiom })[it.t](it, body, foot);
}
function next() { tick(); RUN.i++; save(); showItem(); }
// 되돌리기: 점수를 매기기 앞의 모습을 하나만 간직한다
function snap(key) { const k = dayKey(nowMin()); RUN.last = { i: RUN.i, q: RUN.q.slice(), key, card: store.cards[key], day: k, days: store.days[k] && store.days[k].slice(), types: Object.assign({}, store.types), want: store.want.slice(), ok: RUN.ok, no: RUN.no, fresh: RUN.fresh }; }
function undoLast() {
  const u = RUN && RUN.last; if (!u) return;
  if (u.card) store.cards[u.key] = u.card; else delete store.cards[u.key];
  if (u.days) store.days[u.day] = u.days; else delete store.days[u.day];
  store.types = u.types; store.want = u.want; Object.assign(RUN, { q: u.q, i: u.i, ok: u.ok, no: u.no, fresh: u.fresh, last: null }); save(); showItem();
}
// 다시 볼 날을 미리 보여 준다
function preview(key, g) { const n = fsrsNext(cardOf(store, key), g, nowMin()); return n.s < 1.5 ? 1 : Math.min(365, Math.round(n.s)); }
const daysText = n => (n >= 60 ? `${Math.round(n / 30)}달 뒤` : n === 1 ? '내일' : `${n}일 뒤`);
function grade(key, g, { again = null, quiet = false } = {}) {
  snap(key); const isNew = !store.cards[key]; gradeCard(store, key, g, nowMin());
  if (key[0] === 'r' && isNew) RUN.fresh++;
  if (g === 1) { RUN.no++; RUN.missed.set(key, 1); if (again) RUN.q.splice(Math.min(RUN.q.length, RUN.i + 5 + Math.floor(Math.random() * 3)), 0, again); } else RUN.ok++;
  if (!quiet) flash(g);
}
// 맞혔지만 따로 되풀이할 것까지는 없는 것(틀렸을 때만 기록 열쇠를 만든다)
function passed(key, g = 3) { snap(key); RUN.ok++; touchDay(store, nowMin(), 1); touchDay(store, nowMin(), 2); flash(g); }
// 붉은 채점 표시를 잠깐
function flash(g) { const b = $('#sBody'); if (!b) return; const m = markEl(g); b.append(m); setTimeout(() => m.remove(), 420); }

// ── 떠올리기 ──
function showCard(it, body, foot) {
  const key = it.key, c = it.c || key.slice(1), o = CH.get(c), word = it.mode === 'word'; RUN.key = key;
  body.classList.add('flip'); body.append(h('p', { class: 'ask' }, word ? '읽어 보세요' : '훈과 음은?'), word ? cells(it.w.w) : cell(c, 'big'), word && it.w.ex ? exEl(it.w) : '');
  const show = () => {
    if (body.dataset.shown === String(RUN.i)) return; body.dataset.shown = String(RUN.i); body.onclick = null;
    body.append(word ? wordBack(it.w) : charBack(o)); foot.replaceChildren(gradeBar(key, g => { if (it.soft && g > 1 && !store.cards[key]) passed(key, g); else grade(key, g, { again: Object.assign({}, it, { re: true }) }); setTimeout(next, 230); })); body.scrollTop = 0;
  };
  body.dataset.shown = ''; body.onclick = show; foot.append(btn('답 보기', show, 'primary big', { id: 'sShow' }));
}
function gradeBar(key, onpick) {
  let hit = false; const one = (g, t) => h('button', { type: 'button', class: 'gb g' + g, dataset: { g }, onclick: () => { if (hit) return; hit = true; onpick(g); } }, h('span', { class: 'gm', html: ic(g === 1 ? 'x' : g === 2 ? 'd' : 'o', 26) }), h('b', null, t), h('small', null, g === 1 ? '조금 뒤 다시' : daysText(preview(key, g))));
  return h('div', { class: 'gbar', role: 'group', 'aria-label': '채점' }, one(1, '몰랐어요'), one(2, '가물가물'), one(3, '알았어요'));
}
function charBack(o, { words = 3 } = {}) {
  const al = alikeOf(o.c).slice(0, 4), yk = EXAM[S().goal].n.yak ? YAK.get(o.c) : null, L = wordsFor(o.c, { lv: Math.max(S().goal, o.lv), known: knownNow, max: words });
  return h('div', { class: 'back' }, h('p', { class: 'hun' }, o.hun.map((x, i) => [i ? h('span', { class: 'sl' }, ' / ') : null, `${x.h.join('·')} `, h('b', null, x.e)])), o.note ? h('p', { class: 'note' }, o.note) : null, compLine(o), yk ? h('p', { class: 'yk' }, '약자 ', hz(yk)) : null,
    L.length ? h('div', { class: 'wrows' }, L.map(w => wordRow(w, o.c))) : null,
    al.length ? h('p', { class: 'alike' }, '헷갈리는 글자 ', al.map(x => h('span', null, hz(x), ' ' + hunMain(CH.get(x))))) : null);
}
const wordBack = w => h('div', { class: 'back' }, h('p', { class: 'hun' }, h('b', null, w.s), w.alt.length ? h('small', null, ` (${w.alt.join('·')})`) : null), h('p', { class: 'note' }, w.g), eachEl(w.w, w.s));

// ── 새 글자 ── 아는 것이 섞여 있을 만하면 먼저 한 쪽을 가려내고, 다섯 자씩 보기 → 떠올리기 → 낱말로 읽기
function showNew(it) {
  const L = newChars(store), want = L.filter(o => store.want.includes(o.c)), rest = L.filter(o => !store.want.includes(o.c)), take = Math.min(it.n, L.length);
  if (!take) { RUN.q.splice(RUN.i, 1); showItem(); return; }
  let sifting = false; if (want.length < take && rest.length) { const lv = rest[0].lv; sifting = !store.sift[lv] || guessKnown(store, lv) >= 0.15; if (sifting && RUN.pages < PAGES) { RUN.pages++; RUN.q.splice(RUN.i, 0, { t: 'sift', list: rest.slice(0, SIFT_N) }); showItem(); return; } }
  const list = [...want, ...(sifting ? [] : rest)].slice(0, Math.min(take, GROUP)); if (!list.length) { RUN.q.splice(RUN.i, 1); showItem(); return; }      // 여러 쪽을 봐도 다 아는 글자면 오늘은 여기까지
  const rec = shuffled(list, Math.random), read = rec.map(o => pick(wordsFor(o.c, { lv: Math.max(S().goal, o.lv), known: c => knownNow(c) || list.some(x => x.c === c), max: 3 }), Math.random)).filter(Boolean), more = take - list.length;
  RUN.q.splice(RUN.i, 1, ...list.map((o, i) => ({ t: 'meet', c: o.c, at: i + 1, of: list.length })), ...rec.map(o => ({ t: 'card', key: 'r' + o.c, mode: 'char', c: o.c })), ...read.map(w => ({ t: 'read', w })).map(x => ({ t: 'card', key: 'm' + x.w.w, mode: 'word', w: x.w, soft: true })), ...(more > 0 ? [{ t: 'new', n: more }] : []));
  showItem();
}
function showMeet(it, body, foot) {
  const o = CH.get(it.c); if (store.cards['r' + it.c]) { next(); return; }
  body.append(h('p', { class: 'ask' }, `새 글자 ${it.at} / ${it.of}`), cell(o.c, 'big'), charBack(o, { words: 3 }));
  foot.append(h('div', { class: 'fbar' }, btn('이미 알아요', () => { snap('r' + it.c); siftKnown(store, it.c, nowMin()); siftNote(store, it.c, true); RUN.q = RUN.q.filter((x, i) => i <= RUN.i || !(x.key === 'r' + it.c || (x.soft && x.w.w.includes(it.c)))); next(); }, '', { id: 'sKnow' }), btn('다음', next, 'primary', { id: 'sNext' })));
}
// ── 가려내기 한 쪽 ── 모르는 글자만 누른다. 답을 보고 틀리게 안 것도 누른다
function showSift(it, body, foot) {
  const list = it.list.filter(o => !store.cards['r' + o.c]), no = new Set(); if (!list.length) { next(); return; }
  body.classList.add('siftv'); let shown = false; const n = h('span', { class: 'sn' });
  const bs = list.map(o => h('button', { type: 'button', class: 'sc', 'aria-pressed': 'false', dataset: { c: o.c }, onclick: e => { const b = e.currentTarget, on = !no.has(o.c); if (on) no.add(o.c); else no.delete(o.c); b.classList.toggle('no', on); b.setAttribute('aria-pressed', String(on)); paint(); } }, hz(o.c), h('small', null, hunMain(o))));
  const act = btn('답 보기', () => { if (!shown) { shown = true; body.classList.add('ans'); $('.ask', body).textContent = '틀리게 알았던 것도 누르세요'; paint(); return; } const now = nowMin(); for (const o of list) { const k = !no.has(o.c); siftNote(store, o.c, k); RUN.sifted[k ? 0 : 1]++; if (k) siftKnown(store, o.c, now); } RUN.last = null; next(); }, 'primary big', { id: 'sSift' });
  const paint = () => { n.textContent = no.size ? `모르는 글자 ${no.size}` : '모두 아는 글자'; act.textContent = shown ? (no.size ? `${no.size}자만 배우기` : '모두 알아요') : '답 보기'; };
  body.append(h('p', { class: 'ask' }, '모르는 글자만 누르세요'), h('div', { class: 'sgrid' }, bs), h('p', { class: 'fine mid' }, '안다고 한 글자는 두 주에서 두 달 사이에 한 번 다시 물어 확인해요.')); foot.append(n, act); paint();
}
// ── 쓰기 ──
function showNewWrite(it) { const L = newWrites(store).filter(o => { const k = store.cards['r' + o.c]; return k && (k[0] >= 2 || k[6]); }), list = (L.length ? L : newWrites(store)).slice(0, it.n); RUN.q.splice(RUN.i, 1, ...list.flatMap(o => [{ t: 'trace', c: o.c }, { t: 'write', key: 'w' + o.c, c: o.c, first: true }])); showItem(); }
function writeAsk(c) {
  const o = CH.get(c), w = wordsFor(c, { lv: Math.max(S().goal, o.lv), known: knownNow, max: 3 }).filter(x => x.ez <= 3)[0];
  return h('div', { class: 'wask' }, h('p', { class: 'hun' }, `${o.hun[0].h.join('·')} `, h('b', null, o.hun[0].e)), w ? h('p', { class: 'wword' }, h('span', { class: 'hz' }, [...w.w].map(x => (x === c ? '□' : x)).join('')), ` ${w.s}`) : o.note ? h('p', { class: 'note' }, o.note) : null);
}
function showTrace(it, body, foot) {
  if (store.cards['w' + it.c]) { next(); return; }
  const pl = strokePlayer(it.c, { rest: 0 }), go1 = btn('외워서 써 보기', next, 'primary', { id: 'sNext', disabled: true }), pad = handPad({ under: pl && pl.svg, onStart: () => { if (pl) pl.stop(); }, onChange: p => { go1.disabled = p.strokes.length < 1; } });
  body.append(h('p', { class: 'ask' }, '흐린 글자를 따라 쓰세요'), writeAsk(it.c), pad.el, h('div', { class: 'ptools' }, pl ? [pl.btn, pl.cnt] : null, btn('지우기', () => pad.clear(), 'small'))); foot.append(go1); go1.classList.add('big'); if (pl) setTimeout(() => pl.play(), 250);
}
function showWrite(it, body, foot) {
  const key = it.key, c = it.c; RUN.key = key; const ok1 = btn('확인', () => judge(false), 'primary', { id: 'sCheck', disabled: true }), pad = handPad({ onChange: p => { ok1.disabled = !p.strokes.length; } }), msg = h('div', { class: 'wmsg', role: 'status' });
  body.append(h('p', { class: 'ask' }, '한자로 쓰세요'), writeAsk(c), pad.el, msg);
  const tools = h('div', { class: 'ptools' }, btn('한 획 지우기', () => pad.undo(), 'small'), btn('모두 지우기', () => pad.clear(), 'small')); body.insertBefore(tools, msg);
  foot.append(h('div', { class: 'fbar' }, btn('모르겠어요', () => judge(true), '', { id: 'sGiveup' }), ok1));
  function judge(giveup) {
    const r = giveup ? { ok: false, giveup: true } : checkInk(pad.ink(), c), pl = strokePlayer(c); pad.reveal(c); tools.remove(); body.classList.add('judged');
    const good = r.ok, end = g => { grade(key, g, { again: { t: 'write', key, c, re: true }, quiet: true }); next(); };
    msg.append(h('p', { class: good ? 'good' : 'bad' }, markSmall(good ? 3 : 1), good ? (r.yak ? `약자로 썼어요. 정자는 ${c}예요.` : '맞게 썼어요') : giveup ? '붉은 글자를 보고 한 번 더 익혀요' : r.other ? `‘${r.other}’에 더 가까워 보여요` : r.few > 2 ? `획이 모자라 보여요(${strokesOf(c).length}획)` : '모양이 달라 보여요'));
    if (!good && pl) msg.append(pl.el); $('.ask', body).textContent = good ? '붉은 글자와 견주어 보세요' : '바른 모양을 보세요';
    foot.replaceChildren(h('div', { class: 'fbar' }, giveup ? null : btn(good ? '틀리게 썼어요' : '맞게 썼어요', () => end(good ? 1 : 3), '', { id: 'sFlip' }), btn('다음', () => end(good ? 3 : 1), 'primary', { id: 'sNext' })));
  }
}
const markSmall = g => h('span', { class: 'ms m' + g, html: ic(g === 1 ? 'x' : g === 2 ? 'd' : 'o', 22) });

// ── 시험 유형 문제 ──
function showTypes(it) { const used = new Set(), qs = pickTypes(store, it.n).map(t => makeQuiz(t, S().goal, Math.random, used)).filter(Boolean); const idi = (it.idioms || []).map(x => quizOfKey('i' + x.w, S().goal)).filter(Boolean).map(q => ({ t: 'quiz', q, key: q.key, keep: true })); RUN.q.splice(RUN.i, 1, ...qs.slice(0, 4).map(q => ({ t: 'quiz', q, key: q.key })), ...idi, ...qs.slice(4).map(q => ({ t: 'quiz', q, key: q.key }))); showItem(); }
// 새 사자성어 보기. 조금 뒤 빈칸 문제로 다시 묻고 그때부터 되풀이한다
function showIdiom(it, body, foot) {
  body.append(h('p', { class: 'ask' }, '새 사자성어'), cells(it.x.w), h('div', { class: 'back' }, h('p', { class: 'hun' }, h('b', null, it.x.s)), h('p', { class: 'note' }, it.x.g), eachEl(it.x.w, it.x.s)));
  foot.append(btn('다음', next, 'primary big', { id: 'sNext' }));
}
// 문제의 얼굴
function quizFace(q) {
  const f = h('div', { class: 'qface t-' + q.type });
  if (q.type === 'eum') f.append(cells(q.face), q.word.ex ? exEl(q.word) : '');
  else if (q.type === 'hun' || q.type === 'rad' || q.type === 'yak') f.append(cell(q.face, 'big'));
  else if (q.type === 'wri') f.append(h('p', { class: 'qh' }, q.face), h('p', { class: 'note' }, q.sub), q.word.ex ? exEl(q.word, true) : '');
  else if (q.from) f.append(cells(q.face));
  else if (q.type === 'opp' || q.type === 'syn') f.append(cells(q.face, { hole: q.hole }));
  else if (q.type === 'idi') f.append(cells(q.face, { hole: q.hole }), h('p', { class: 'note' }, q.idiom.g));
  else if (q.type === 'hom') f.append(h('p', { class: 'homw' }, hz(q.face), ` ${q.word.s}`), h('p', { class: 'note' }, q.sub));
  else if (q.type === 'mean') f.append(h('p', { class: 'qmean' }, q.face));
  else if (q.type === 'ord') f.append(h('span', { class: 'cell big' }, strokeSvg(q.face, { red: q.stroke })));
  return f;
}
const isHz = t => /[\u3400-\u9fff\u2e80-\u2fdf]/.test(t);
const NO = ['①', '②', '③', '④', '⑤'];
function quizOpts(q, onpick) {
  const long = q.opts.some(o => !isHz(o) && o.length > 9), box = h('div', { class: 'opts' + (long ? ' one' : '') + (q.opts.some(o => isHz(o) && o.length > 3) ? ' w4' : ''), role: 'group', 'aria-label': '보기' });
  q.opts.forEach((o, i) => box.append(h('button', { type: 'button', class: 'opt', dataset: { i }, onclick: () => onpick(o, i) }, h('i', null, NO[i]), isHz(o) ? hz(o) : h('span', null, o)))); return box;
}
// 풀이: 맞은 답과 까닭. 고른 것이 다른 글자면 그 훈음도
function quizWhy(q, a) {
  const L = [], ch = q.target && q.target.length === 1 && CH.has(q.target) ? CH.get(q.target) : null;
  if (q.type === 'eum') L.push(h('p', null, h('b', null, q.word.s), ' ' + q.word.g), eachEl(q.word.w, q.word.s));
  else if (q.type === 'hun') L.push(compLine(q.char), h('div', { class: 'wrows' }, wordsFor(q.char.c, { lv: Math.max(S().goal, q.char.lv), known: knownNow, max: 2 }).map(w => wordRow(w, q.char.c))));
  else if (q.type === 'wri' || q.type === 'hom' || q.type === 'mean') L.push(h('p', null, hz(q.word.w), ` ${q.word.s}`, q.type === 'mean' ? '' : `: ${q.word.g}`), eachEl(q.word.w, q.word.s));
  else if (q.type === 'idi') L.push(h('p', null, hz(q.idiom.w), ` ${q.idiom.s}`), eachEl(q.idiom.w, q.idiom.s));
  else if (q.from) L.push(...[q.from, q.word].map(w => h('p', null, hz(w.w), ` ${w.s}: ${w.g}`)));
  else if (q.type === 'opp' || q.type === 'syn') L.push(h('p', null, hz(q.pair.w), ` ${q.pair.s}`), eachEl(q.pair.w, q.pair.s));
  else if (q.type === 'rad') L.push(h('p', null, hz(q.target), ` ${RADS.get(q.target)}`), h('p', { class: 'note' }, `${q.char.c} ${hunMain(q.char)}, ${q.char.n}획`));
  else if (q.type === 'gil') L.push(h('p', null, hz(q.word.w), ` [${q.word.s[0]}ː${q.word.s.slice(1)}] ${q.word.g}`));
  else L.push(h('p', null, q.why));
  if (a && a !== q.a && isHz(a)) { const t = [...a].filter(c => CH.has(c)); if (t.length === 1) L.push(h('p', { class: 'note' }, `고른 글자 ${a}${josa(hunMain(CH.get(a)), '은', '는')} ${hunMain(CH.get(a))}`)); else if (WMAP.has(a) && q.type !== 'gil') L.push(h('p', { class: 'note' }, `고른 낱말 ${a}(${WMAP.get(a).s}): ${WMAP.get(a).g}`)); }
  return h('div', { class: 'why' }, L);
}
const askText = q => (q.type === 'hom' ? '소리가 같고 뜻이 아래와 같은 낱말은?' : q.ask);
function showQuiz(it, body, foot) {
  const q = it.q; RUN.key = q.key; let done = false; const dunno = btn('모르겠어요', () => answer(null, -1), 'big', { id: 'sDunno' });
  const box = quizOpts(q, (o, i) => answer(o, i)); body.append(h('p', { class: 'ask' }, h('span', { class: 'tag' }, TYPE[q.type].name), askText(q)), quizFace(q), box); foot.append(dunno);
  function answer(o, i) {
    if (done) return; done = true; const ok = o === q.a, bs = $$('.opt', box); bs.forEach((b, k) => { b.disabled = true; if (k === q.ai) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); });
    if (it.re !== true) noteType(store, q.type, ok);
    if (!ok || it.keep || store.cards[q.key]) grade(q.key, ok ? 3 : 1, { again: Object.assign({}, it, { q: quizOfKey(q.key, S().goal) || q, re: true }) }); else passed(q.key);
    if (ok) { setTimeout(next, 620); return; }
    body.append(quizWhy(q, o)); foot.replaceChildren(btn('다음', next, 'primary big', { id: 'sNext' })); requestAnimationFrame(() => { const w = $('.why', body); if (w) w.scrollIntoView({ block: 'nearest' }); });
  }
}
// ── 끝 ──
function finishRun() {
  tick(); RUN.done = true; saveNow(); const n = RUN.ok + RUN.no, st = streakOf(store, nowMin()), body = $('#sBody'), foot = $('#sFoot'), miss = [...RUN.missed.keys()].filter(k => k[0] === 'r').map(k => k.slice(1)); $('#sBar').style.width = '100%';
  body.classList.add('fin'); body.append(h('span', { class: 'seal', lang: 'ko-Hani', 'aria-hidden': 'true' }, '完'), h('h2', null, RUN.title === '오늘의 공부' ? '오늘 몫을 마쳤어요' : '다 했어요'), RUN.sifted[0] + RUN.sifted[1] && RUN.title !== '오늘의 공부' ? h('p', null, siftLine(RUN.sifted)) : '',
    h('dl', { class: 'plan fin' }, [['푼 것', n], RUN.fresh ? ['새 글자', RUN.fresh] : null, n ? ['맞은 비율', `${Math.round(RUN.ok / n * 100)}%`] : null, ['걸린 시간', RUN.sec < 60 ? `${Math.round(RUN.sec)}초` : `${Math.round(RUN.sec / 60)}분`]].filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, String(b))))),
    h('p', { class: 'muted' }, `${st > 1 ? `${st}일째 이어서 공부했어요. ` : ''}${tomorrowLine()}.`), miss.length ? h('div', { class: 'missed' }, h('p', null, '오늘 헷갈린 글자'), h('div', { class: 'chips' }, miss.slice(0, 24).map(c => h('button', { type: 'button', class: 'chip', onclick: () => openChar(c, miss) }, hz(c), h('small', null, hunMain(CH.get(c))))))) : '');
  foot.append(btn('처음 화면으로', endRun, 'primary big', { id: 'sEnd' }));
}
// 자판: 스페이스·엔터로 답 보기, 1·2·3 채점, 1~4 보기 고르기
document.addEventListener('keydown', e => {
  if ($('#stage') == null || $('#stage').hidden || dialogOpen() || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key, hit = q => { const b = $(q, $('#stage')); if (b && !b.disabled) { e.preventDefault(); b.click(); return true; } return false; };
  if (k === ' ' || k === 'Enter') { if (e.target.tagName === 'BUTTON' && k === 'Enter') return; hit('#sShow') || hit('#sNext') || hit('#sSift') || hit('#sCheck') || hit('.gb.g3') || hit('#sEnd'); } else if (/^[1-5]$/.test(k)) hit(`.gb.g${k}`) || hit(`.opt[data-i="${k - 1}"]`); else if (k === 'Escape') hit('#sClose'); else if (k === 'z' || k === 'Z') hit('#sUndo');
});
