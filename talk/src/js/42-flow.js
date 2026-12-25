// ───────────────────────── 계속 듣기: 단추를 다시 누를 때까지, 문장마다 바로 번역해 이어 보여 주기 ─────────────────────────
// 차례: 단추를 누름 → 말하는 대로 한 문장씩 판에 쌓이고 우리말이 곧바로 붙음 → 상대가 묻거나 말을 멈추면 답 보기 → 단추를 다시 누르면 끝(답 보기)
// 듣다가 답을 누르면 듣기를 잠시 멈추고 영어로 말한 뒤 이어서 듣는다(웹 판)
// T.flow = { t 이번에 들은 문장 묶음(대화의 말마다 t), n 문장 수, heard 글이 마지막으로 바뀐 때, fresh 답 보기를 만든 뒤 새로 들은 말이 있는지, lag 잠깐 못 듣는 까닭, ending 끝내는 중 }
const flowOn = () => (T.flow && (T.live || T.flow.t) ? T.flow : null);   // 한 마디라도 들려 화면이 바뀌었는지
const ASK_MS = 1000, TURN_MS = 1700, LONG_MS = 4000;   // 답 보기를 만들 만큼 조용한 시간: 물었을 때, 짧은 대화(세 문장까지), 길게 말하는 중
const lagText = why => (why === 'network' ? '인터넷을 기다리는 중' : '마이크를 다시 여는 중');

function hearLong(auto) {
  quitMic(); hush(); dropMake();
  const F = T.flow = { t: '', n: 0, heard: Date.now(), fresh: false, lag: '', ending: false, iv: 0 }, me = {}, on = () => T.flow === F;
  Object.assign(T, { st: 'hear', live: '', open: false, stick: true });
  showDown(false);
  keepAwake();
  me.h = hear({ lang: 'en', flow: true, split: !aiOn(), quiet: auto && !T.back ? MIC.quiet * 0.3 : MIC.quiet,   // 저절로 켜진 듣기는 조용하면 3분 뒤, 누른 것은 10분 뒤 끝낸다
    onOpen: () => { if (on()) { T.open = true; renderDock(); paintTalk(); } },
    onText: t => { if (!on() || t === T.live) return; T.live = t; if (t) F.heard = Date.now(); paintTalk(); },
    onLine: (t, open) => { if (on()) addLine(F, t, open); },
    onWait: why => { if (on() && F.lag !== why) { F.lag = why; renderDock(); paintTalk(); } } });
  T.mic = me.h;
  F.iv = setInterval(() => watchTurn(F), 250);
  renderAll();
  me.h.done.then(r => { if (T.mic === me.h) endFlow(F, r, auto); });
}
function dropFlow() { if (!T.flow) return; clearInterval(T.flow.iv); T.flow = null; fineLines(true); }
function endFlow(F, r, auto) {
  T.mic = null; T.st = ''; T.live = ''; T.open = false;
  dropFlow();
  if (F.t && F.fresh) replyTalk();
  renderAll();
  if (F.t) followTalk();
  if (auto && ['not-allowed', 'service-not-allowed', 'busy'].includes(r.err)) T.autoOff = true;
  else if (r.err === 'hidden') onSeen(() => toast('화면을 벗어나 있는 동안 듣기가 멈췄어요. 이어서 들으려면 다시 누르세요.', 5000));
  else if (r.msg && !(auto && r.err === 'no-speech')) toast(r.msg, 4500);
  if (IN_CLAUDE && !micKind('en')) renderAll();
}
function onSeen(f) {
  if (document.visibilityState === 'visible') { f(); return; }
  const g = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', g); f(); } };
  document.addEventListener('visibilitychange', g);
}
// 문장 하나를 들음
function addLine(F, text, open) {
  const it = { id: uid(), who: 'you', en: cleanEn(text, open), ko: '', raw: squash(text), at: Date.now(), t: F.t };
  if (!F.t) it.t = F.t = it.id;
  // 새 말이 왔으니 앞말의 답 보기는 치운다. 맞장구(세 낱말까지)나, 답을 누르거나 듣기를 끝내면서 나온 끝말이면 그대로 둔다
  if (!F.n || !F.ending && wordsOf(text).length > 3) { stopAsk(); Object.assign(T, { opts: [], busy: false, more: false, basic: false, err: null, wait: false, skip: false }); }
  Object.assign(F, { n: F.n + 1, heard: Date.now(), fresh: true });
  T.item = addItem(it); T.live = '';
  sendLine(it);
  paintTalk();
}
// 상대가 묻거나 말을 멈춘 듯하면 듣는 채로 답 보기를 만든다(길게 말하는 중에는 더 기다린다)
function watchTurn(F) {
  if (T.flow !== F || !F.t || T.live || F.ending || F.lag) return;
  const quiet = Date.now() - F.heard;
  if (quiet > 1200) fineLines(true);
  if (F.fresh && quiet > (isQuestion(T.item.en) ? ASK_MS : F.n <= 3 ? TURN_MS : LONG_MS)) { F.fresh = false; replyTalk(); }
}
// 들은 말 전체를 보고 답 보기를 만든다(번역은 문장마다 따로 한다)
async function replyTalk() {
  const it = T.item, n = store.settings.nopt;
  if (!it || !it.t) return;
  const { first, said, long } = talkTail(cur().items, it.t), sit = cur().sit;
  stopAsk();
  const my = T.gen, ctl = T.ctl = new AbortController(), best = mainTier() === 'default', live = () => my === T.gen && !ctl.signal.aborted;
  const paint = () => calm(() => { renderSide(); if (T.flow || T.stick) followTalk(); });
  const bank = () => { T.busy = false; if (!T.opts.length) { T.basic = true; T.opts = bankReplies(it.en, n, sit); } };
  Object.assign(T, { opts: [], err: null, busy: true, more: false, basic: false, wait: false, skip: false });
  if (!aiOn()) { bank(); paint(); return; }
  paint();
  const eat = text => { if (!live() || T.skip) return; const list = parseTurn(text, n).opts; if (list.length > T.opts.length) { T.opts = list; paint(); } };
  try {
    eat(await ask(askReply(said, ctxOf(first), n, long), { tier: mainTier(), max: best ? 4000 : 1500, signal: ctl.signal, onText: eat }));
    if (live() && !T.opts.length) throw { code: 'empty', text: '답 보기를 만들지 못했어요.' };
  } catch (e) {
    noteKeyErr(e);
    if (!live()) return;
    T.err = e && e.text ? e : { code: 'odd', text: '답 보기를 만들지 못했어요. 다시 해 보세요.' };
    bank();
  }
  if (!live()) return;
  T.busy = false;
  paint();
  warmVoices(T.opts);
}

// ── 문장마다 번역 ── 온 차례대로 바로 묻고(한꺼번에 둘까지), 밀리면 묶어서 묻는다. 안 되면 조금씩 늦춰 가며 스스로 다시 해 보고, 끝내 안 되면 ‘다시 하기’
// 토막 { it 그 말, items 토막을 나눈 문장들, raw 들린 글, tries, solo 따로 물을 것 }
const LN = { wait: [], busy: 0, st: new Map(), timer: 0, slow: false, fine: [], fineBusy: false, why: '' };   // st 말의 id → 'wait' 번역하는 중·'bad' 못 함, slow 3초 넘게 쉬었다가 다시 물을 때(까닭을 보인다)
const lineBusy = it => LN.st.get(it.id) === 'wait', lineBad = it => LN.st.get(it.id) === 'bad';
function sendLine(it) { LN.st.set(it.id, 'wait'); LN.wait.push({ it, items: [it], raw: it.raw || it.en, tries: 0 }); pumpLines(); }
function pumpLines() {
  if (LN.timer || !LN.wait.length) return;
  if (IN_CLAUDE && !CL.sampleReady) { holdLines(300); return; }   // Claude 기능을 알아보는 중
  if (!aiOn()) { if (!LN.busy) plainLines(); return; }
  while (LN.busy < 2 && LN.wait.length) {
    const i = LN.wait.findIndex(c => c.solo);
    askChunks(LN.wait.splice(0, i === 0 ? 1 : clamp(i < 0 ? LN.wait.length : i, 1, 6)));
  }
}
function holdLines(ms) { clearTimeout(LN.timer); LN.slow = ms >= 3000; LN.timer = setTimeout(() => { LN.timer = 0; LN.slow = false; pumpLines(); }, ms); }
async function askChunks(list) {
  LN.busy++;
  let err = null;
  const put = (text, all) => {
    const rows = parseLines(text, list.length), last = rows.length ? rows[rows.length - 1].n : 0;
    list.forEach((c, i) => { const r = rows.filter(x => x.n === i + 1), done = all || last > i + 1; if (r.length && !c.done) { c.done = done; setChunk(c, fitLines(c.raw, r, done), done); } });   // 다음 번호가 나오면 그 토막은 다 온 것
  };
  try { put(await ask(askLines(list.map(c => c.raw), ctxOf(list[0].it)), { tier: 'quick', max: 1800, onText: t => put(t, false) }), true); } catch (e) { err = e || {}; }
  LN.busy--;
  for (const c of list) if (!c.done) setChunk(c, [{ en: cleanEn(c.raw), ko: '' }], false);   // 도중에 끊겼으면 오다 만 것은 버리고 들린 글로
  const left = list.filter(c => c.items.some(x => !x.ko));
  if (left.length) againLines(left, err || { code: 'empty', text: '번역이 비어 있어요.' }, list.length > 1); else LN.why = '';
  saveSoon();
  fineLines(!T.flow);
  pumpLines();
}
// 토막의 문장들을 대화에 놓는다: 첫 문장은 그 자리에, 나머지는 바로 뒤에 끼운다
function setChunk(c, lines, done) {
  const xs = homeOf(c.it).items;
  if (!xs.includes(c.it)) return;   // 그새 지운 대화
  lines.forEach((x, i) => {
    let it = c.items[i];
    if (!it) {
      const prev = c.items[i - 1];
      it = { id: uid(), who: 'you', en: '', ko: '', raw: '', at: c.it.at, t: c.it.t };
      xs.splice(xs.indexOf(prev) + 1, 0, it); c.items.push(it); LN.st.set(it.id, 'wait');
      if (T.item === prev) T.item = it;
    }
    it.en = x.en; it.ko = x.ko || (done ? it.ko : '');
  });
  while (c.items.length > Math.max(1, lines.length)) { const it = c.items.pop(), i = xs.indexOf(it); if (i >= 0) xs.splice(i, 1); LN.st.delete(it.id); if (T.item === it) T.item = c.items[c.items.length - 1]; }
  if (done) {
    c.it.raw = c.items.length === 1 && wordsDiffer(c.raw, c.it.en) ? c.raw : '';
    for (const it of c.items) if (it.ko) { LN.st.delete(it.id); if (!c.fine) LN.fine.push(it); }
  }
  paintTalk(c.it);
}
// 번역이 안 온 문장: 다시 줄을 세운다. 묶어서 물었다가 거절당했으면 하나씩
function againLines(list, e, pack) {
  noteKeyErr(e);
  LN.why = e.text || '';
  const no = ['refused', 'prompt_too_large', 'invalid_request', 'model'].includes(e.code), dry = e.fatal || e.code === 'rate_limited' && /다 썼/.test(LN.why);
  const next = list.flatMap(c => c.items.filter(x => !x.ko && homeOf(x).items.includes(x)).map(it => ({ it, items: [it], raw: it.raw || it.en, tries: c.tries + 1, solo: no && pack })));
  const more = next.filter(c => (dry ? !aiOn() && mtOn() : no ? pack : c.tries < 5));
  for (const c of next) if (!more.includes(c)) LN.st.set(c.it.id, 'bad');
  LN.wait.unshift(...more);
  if (e.wait && !dry) LN.why = `요청이 몰려 ${clamp(e.wait, 2, 60)}초쯤 뒤에 이어서 번역해요.`;
  if (more.length && !dry && !no) holdLines(e.wait ? clamp(e.wait, 2, 60) * 1000 : [600, 1500, 4000, 9000][more[0].tries - 1] || 600);
  if (dry && !T.opts.length && !T.busy) { T.err = e; calm(renderSide); }
  paintTalk(list[0].it);
}
function retryLines() {
  for (const it of talkNow()) if (!it.ko && !lineBusy(it)) { LN.st.set(it.id, 'wait'); LN.wait.push({ it, items: [it], raw: it.raw || it.en, tries: 0 }); }
  clearTimeout(LN.timer); LN.timer = 0; LN.slow = false;
  pumpLines(); paintTalk();
}
// Claude 를 쓸 수 없을 때: 앱이 아는 문장 → 간이 번역(켰으면) 하나씩
async function plainLines() {
  LN.busy++;
  while (LN.wait.length && !aiOn()) {
    const { it } = LN.wait.shift();
    it.ko = knownKo(it.en);
    if (!it.ko && mtOn()) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
      try { it.ko = await mt(it.en, 'en', 'ko', ctl.signal); LN.why = ''; } catch (e) { LN.why = (e && e.text) || '번역이 너무 늦어요.'; }
      clearTimeout(timer);
      if (!it.ko) LN.st.set(it.id, 'bad');
    }
    if (it.ko || !mtOn()) LN.st.delete(it.id);
    if (!wordsDiffer(it.raw, it.en)) it.raw = '';
    paintTalk(it);
  }
  LN.busy--;
  saveSoon();
  if (LN.wait.length) pumpLines();
}
// 꼼꼼하게: 빠른 번역을 먼저 보여 주고, 네 문장이 모이거나 말이 멈추면(force) 나은 모델의 번역으로 바꾼다
async function fineLines(force) {
  if (LN.fineBusy || mainTier() !== 'default' || !aiOn()) { if (mainTier() !== 'default') LN.fine = []; return; }
  LN.fine = LN.fine.filter(it => it.ko);
  if (!LN.fine.length || !force && LN.fine.length < 4) return;
  const list = LN.fine.splice(0, 8).map(it => ({ it, items: [it], raw: it.raw || it.en, fine: true }));
  LN.fineBusy = true;
  try {
    const rows = parseLines(await ask(askLines(list.map(c => c.raw), ctxOf(list[0].it)), { tier: 'default', max: 4000 }), list.length);
    list.forEach((c, i) => { const r = rows.filter(x => x.n === i + 1), lines = r.length ? fitLines(c.raw, r, true) : []; if (lines.length && lines.every(x => x.ko)) setChunk(c, lines, true); });
  } catch (e) { noteKeyErr(e); }   // 빠른 번역을 그대로 둔다
  LN.fineBusy = false;
  saveSoon();
  if (LN.fine.length) fineLines(force);
}

// ── 문장 목록 판 ── 줄은 새로 붙이기만 하고, 바뀐 글자만 고친다
const talkNow = () => { const F = T.flow, t = F && flowOn() ? F.t : T.item && T.item.t; return t ? cur().items.filter(x => x.t === t && x.who === 'you') : []; };
function lineRow(it) { const el = h('div', { class: 'ln', dataset: { id: it.id } }, h('p', { class: 'en', lang: 'en' }), h('p', { class: 'ko' })); dressLine(el, it); return el; }
function dressLine(el, it) {
  const [en, ko] = el.children, k = it.ko || (lineBusy(it) ? '…' : lineBad(it) ? '!' : '');
  if (el.en !== it.en) { el.en = it.en; en.replaceChildren(...rich(it.en)); }
  if (el.k !== k) { el.k = k; ko.replaceChildren(...(it.ko ? rich(it.ko) : k ? [k === '…' ? h('span', { class: 'dots' }, '번역하는 중') : h('span', { class: 'none' }, '번역하지 못했어요')] : [])); }
}
function talkBoard(list) {
  const F = flowOn(), last = list[list.length - 1], act = (icon, label, f, id) => h('button', { id, class: 'act', type: 'button', onclick: f }, icEl(icon, 18), h('span', null, label));
  const b = h('article', { class: 'board run', id: 'board', 'aria-label': '상대가 한 말' },
    h('div', { id: 'lines', class: 'lines', role: 'log', 'aria-live': 'polite', 'aria-label': '들은 문장' }, list.map(lineRow)),
    F ? h('p', { id: 'bLive', class: 'liverow' }) : null,
    h('div', { id: 'lineFoot' }),
    F ? null : h('div', { class: 'acts' }, h('span', { class: 'lastof' }, '마지막 문장'), act('sound', '듣기', () => replay(T.item), 'bPlay'), act('pen', '고치기', () => openMake('fix', T.item.en), 'bFix'), act('big', '크게', () => openBig(T.item), 'bBig')));
  b.flow = F; b.dataset.t = last ? last.t : '';
  dressTalk(b, list);
  return b;
}
function dressTalk(b, list) {
  const F = b.flow, live = $('#bLive', b), foot = $('#lineFoot', b), one = list.length < 2, x = list[0];
  b.className = 'board run' + (one ? ' solo' + (x ? longOf(x.ko || x.en) : '') : '');
  if (live) {
    const say = T.live, txt = say || (F.ending ? '마치는 중' : F.lag ? lagText(F.lag) : T.open ? '듣는 중' : '마이크 여는 중');
    if (live.txt !== txt) { live.txt = txt; live.classList.toggle('idle', !say); live.lang = say ? 'en' : 'ko'; live.replaceChildren(h('span', { class: say ? null : 'dots' }, txt)); if (live.isConnected) live.classList.toggle('over', live.firstChild.offsetHeight + 9 > live.clientHeight); }   // 두 줄을 넘으면 끝쪽을 보인다
  }
  // 번역 못 한 문장이 있으면 한꺼번에 다시
  const bad = aiOn() || mtOn() ? list.filter(it => !it.ko && !lineBusy(it)).length : 0, why = bad || LN.slow && list.some(lineBusy) ? LN.why : '', key = bad ? bad + why : why;
  if ((foot.key || '') !== key) { foot.key = key; foot.replaceChildren(why ? h('p', { class: 'why' }, why) : '', bad ? h('button', { id: 'btnLines', class: 'act', type: 'button', onclick: retryLines }, icEl('retry', 17), h('span', null, `번역 안 된 문장 ${bad}개 다시 하기`)) : ''); }
}
// 지금 상태를 판에 옮긴다. it 가 있으면 그 말이 바뀐 것(앞의 묶음일 수 있다)
function paintTalk(it) {
  calm(() => {
    const b = $('#board'), F = flowOn();
    if (!b || VIEW !== 'talk') return;
    if (F && b.flow !== F) { renderFeed(); renderSide(); focusNow(); return; }   // 이번 묶음의 첫 말
    const list = talkNow();
    if (it && (!list.length || list[0].t !== it.t)) { if ($('.hist')) renderFeed(); return; }
    if (!b.classList.contains('run') || b.dataset.t && b.dataset.t !== (list.length ? list[0].t : '')) { if (list.length > 1) renderFeed(); else if (it) paintBoard(); return; }
    if (list.length) b.dataset.t = list[0].t;
    let el = $('#lines', b).firstElementChild;
    for (const x of list) {
      if (el && el.dataset.id === x.id) { dressLine(el, x); el = el.nextElementSibling; } else $('#lines', b).insertBefore(lineRow(x), el);
    }
    while (el) { const n = el.nextElementSibling; el.remove(); el = n; }
    dressTalk(b, list);
    if (F) { renderSide(); followTalk(); }
  });
}

// ── 보던 자리 ── 새 문장이 늘 보이게 따라가되, 위로 올려 읽는 동안에는 그대로 두고 ‘새 문장’ 단추를 낸다. 손가락이 눌려 있는 동안에는 화면을 움직이지 않는다
const PRESS = { on: false, q: [], t: 0 }, SCROLL = { until: 0, user: 0, raf: 0, timer: 0 };   // until 앱이 옮기는 중인 때까지, user 손으로 움직인 때
const calm = f => { if (PRESS.on) { if (!PRESS.q.includes(f)) PRESS.q.push(f); } else f(); };
function letGo() { clearTimeout(PRESS.t); PRESS.on = false; const q = PRESS.q; PRESS.q = []; for (const f of q) f(); }
document.addEventListener('pointerdown', () => { PRESS.on = true; clearTimeout(PRESS.t); PRESS.t = setTimeout(letGo, 1200); }, true);
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(PRESS.t); PRESS.t = setTimeout(letGo, 60); }, true);
function boardBox() {
  const sc = $('#scroll'), b = $('#board');
  if (!sc || !b) return null;
  const wide = getComputedStyle(sc).display === 'grid', box = wide ? $('#feed') : sc;
  return { wide, box, b, B: box.getBoundingClientRect(), end: b.getBoundingClientRect().bottom };
}
function followTalk() {
  if (SCROLL.raf) return;
  SCROLL.raf = requestAnimationFrame(() => {
    SCROLL.raf = 0;
    const g = boardBox();
    if (!g || !g.b.classList.contains('run')) return;
    if (Date.now() - SCROLL.user < 400) { clearTimeout(SCROLL.timer); SCROLL.timer = setTimeout(followTalk, 420); return; }   // 손으로 올리는 중이면 어디로 가는지 보고 나서
    if (!T.stick) { showDown(!!T.flow); return; }
    showDown(false);
    const side = !g.wide && (T.busy || T.opts.length > 0 || !!T.err), row = $$('.ln', g.b).pop();
    let over = g.end - (side ? g.B.top + g.B.height * 0.5 : g.B.bottom);   // 한 줄 화면에서 답 보기가 있으면 아래 절반을 비워 준다
    if (side && row) over = Math.min(over, row.getBoundingClientRect().top - g.B.top - 6);
    if (over < 1) return;
    SCROLL.until = Date.now() + 600;
    const top = g.box.scrollTop + over;
    try { g.box.scrollTo({ top, behavior: over > 24 && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' }); } catch (e) { g.box.scrollTop = top; }
  });
}
// 내가 직접 올리거나 내린 것만 본다(앱이 옮긴 것은 빼고)
function watchScroll(el) {
  for (const ev of ['wheel', 'touchmove', 'pointerdown', 'keydown']) el.addEventListener(ev, () => { SCROLL.until = 0; if (ev !== 'pointerdown') SCROLL.user = Date.now(); }, { passive: true });
  el.addEventListener('scroll', () => {
    if (Date.now() < SCROLL.until) return;
    const g = boardBox();
    if (!g || g.box !== el || !g.b.classList.contains('run')) return;
    T.stick = g.end - g.B.bottom < 48;
    if (T.stick) showDown(false);
  }, { passive: true });
}
function showDown(on) {
  const dock = $('.dock');
  let b = $('#btnDown');
  if (!dock || !on && !b) return;
  if (!b) { b = h('button', { id: 'btnDown', class: 'downbtn', type: 'button', onclick: () => { T.stick = true; SCROLL.user = 0; showDown(false); followTalk(); } }, icEl('down', 18), '새 문장'); dock.append(b); }
  b.hidden = !on;
}
addEventListener('resize', () => { if (flowOn()) followTalk(); });
