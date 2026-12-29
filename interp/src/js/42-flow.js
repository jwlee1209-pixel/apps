// ───────────────────────── 계속 듣기: 단추를 다시 누를 때까지, 들리는 대로 바로 번역해 이어 보여 주기 ─────────────────────────
// 차례: 단추를 누름 → 말하는 대로 한 토막씩 판에 쌓이고 우리말이 곧바로 붙음 → 단추를 다시 누르면 듣기를 끝내고 답 보기
// 듣는 동안에는 말을 따라가는 번역이 먼저다: 빠른 모델에만 묻고, 답 보기는 만들지 않는다(설정에서 켰을 때만, 그것도 번역이 다 끝나 있을 때)
// 흔한 말 사전에 맞은 토막은 묻지 않고 정해 둔 우리말을 바로 붙인다. 이번에 들은 말이 모두 그런 말이면 답 보기도 정해 둔 것으로 바로
// 아직 말하는 중인 글도 초벌로 번역해 맨 아래에 흐리게 보인다. 말이 이어지면 새로 고치고, 토막이 끊기면 그 줄로 올라가 제 번역이 올 때까지 자리를 지킨다
//  Claude 키가 있으면 초벌도 Claude 에게 끊긴 토막과 함께 묻고, 없으면 앱 번역기가 맡는다
// 듣다가 한마디 단추 등을 누르면 듣기를 잠시 멈추고 외국어로 말한 뒤 이어서 듣는다. 앱 인식기는 그때까지 난 소리를 뒤에서 마저 적어, 내 답 앞의 제자리에 넣는다(lateLine)
// T.flow = { t 이번에 들은 말 묶음(대화의 말마다 t), n 토막 수, heard 글이 마지막으로 바뀐 때, fresh 답 보기를 만든 뒤 새로 들은 말이 있는지, lag 잠깐 못 듣는 까닭, open 앞 토막을 문장 도중에 끊었는지, err 듣다가 난 키 문제, ending 끝내는 중,
//   conv 이 말이 들어갈 대화, cut 듣기를 끊은 자리(-1 아직 안 끊음), sound 소리가 마지막으로 들린 때, vol 지금 소리 크기 }
const flowOn = () => (T.flow && (T.live || T.flow.t) ? T.flow : null);   // 한 마디라도 들려 화면이 바뀌었는지
const ASK_MS = 1000, TURN_MS = 1700, LONG_MS = 4000;   // 듣는 중에도 답 보기(flowAsk)를 켰을 때 만들 만큼 조용한 시간: 물었을 때, 짧은 대화(세 토막까지), 길게 말하는 중
const lagText = why => (why === 'network' ? '인터넷을 기다리는 중' : '마이크를 다시 여는 중');

function hearLong(auto) {
  quitMic(); hush(); dropMake(); leaveAsk();
  const F = T.flow = { t: '', n: 0, heard: Date.now(), fresh: false, lag: '', open: false, err: null, ending: false, iv: 0, conv: cur(), cut: -1, sound: Date.now(), vol: 0 }, me = {}, on = () => T.flow === F;
  Object.assign(T, { st: 'hear', live: '', open: false, stick: true, onAt: Date.now() });
  newDraft(true);
  showDown(false);
  keepAwake();
  me.h = hear({ lang: 'fo', flow: true, quiet: auto && !T.back ? MIC.quiet * 0.3 : MIC.quiet,   // 저절로 켜진 듣기는 조용하면 3분 뒤, 누른 것은 10분 뒤 끝낸다
    onOpen: () => { if (on()) { F.sound = Date.now(); T.open = true; renderDock(); paintTalk(); } },
    onVol: v => { if (!on()) return; if (v > LOW_VOL) F.sound = Date.now(); F.vol = v; paintVol(v); },
    onText: t => { if (!on() || t === T.live) return; T.live = t; if (t) { F.heard = Date.now(); ownDraft(); } if (T.busy && sizeOf(t) > 2) { leaveAsk(); F.fresh = true; } paintTalk(); },
    onLine: (t, open) => { if (on()) addLine(F, t, open); else if (F.cut >= 0) lateLine(F, t, open); },
    onWait: why => { if (on() && F.lag !== why) { F.lag = why; renderDock(); paintTalk(); } } });
  T.mic = me.h;
  F.iv = setInterval(() => { watchTurn(F); pumpLines(); watchSound(F); }, 250);
  renderAll();
  me.h.done.then(r => { if (T.mic === me.h) endFlow(F, r, auto); });
}
// 만들던 답 보기를 그만둔다: 상대 말을 듣는 데 자리를 내준다
function leaveAsk() { if (T.busy || T.more) { stopAsk(); T.busy = T.more = false; renderSide(); } }
function dropFlow() { if (!T.flow) return; clearInterval(T.flow.iv); T.flow = null; }
function endFlow(F, r, auto) {
  T.mic = null; T.st = ''; T.live = ''; T.open = false;
  newDraft(true);
  dropFlow();
  if (F.t && F.fresh) replyTalk();
  pumpLines();
  renderAll();
  if (F.t) followTalk();
  if (auto && ['not-allowed', 'service-not-allowed', 'busy'].includes(r.err)) T.autoOff = true;
  else if (r.msg && !(auto && r.err === 'no-speech')) toast(r.msg, 4500);
}
// 소리가 들어오는지 단추 둘레로 보이고(앱 인식기), 오래 들리지 않거나 글이 밀리면 알린다
function paintVol(v) { const b = $('#btnHear'); if (b) { b.style.setProperty('--v', Math.min(1, Math.sqrt(v * 6)).toFixed(2)); } }
function watchSound(F) {
  const own = !!(T.mic && T.mic.own), late = own ? Math.round(T.mic.lag()) : 0, hush7 = own && T.open && !F.ending && Date.now() - F.sound > 7000, k = `${own}|${own && KIT.ear.st === 'ok'}|${late > 3 ? late : ''}|${hush7}`;
  if (F.look !== k) { F.look = k; F.late = late > 3 ? late : 0; F.mute = hush7; renderDock(); paintTalk(); }
}
// 한 토막을 들음(부호까지 붙은 글). open 문장 도중에 끊었는지
function addLine(F, text, open) {
  const it = { id: uid(), who: 'you', fo: cleanFo(text, open), ko: '', raw: '', at: Date.now(), t: F.t };
  if (F.open && lowerStart(text)) it.fo = it.fo.charAt(0).toLowerCase() + it.fo.slice(1);
  F.open = open;
  if (!F.t) it.t = F.t = it.id;
  if (F.cut >= 0) return it;
  // 새 말이 왔으니 앞말의 답 보기는 치운다. 맞장구(세 낱말까지)나, 답을 누르거나 듣기를 끝내면서 나온 끝말이면 그대로 둔다
  if (!F.n || !F.ending && sizeOf(text) > 3) { stopAsk(); Object.assign(T, { opts: [], busy: false, more: false, basic: false, set: false, err: F.err, wait: false, skip: false }); }   // 이번에 듣다가 난 키 문제의 알림은 남긴다
  Object.assign(F, { n: F.n + 1, heard: Date.now(), fresh: true });
  T.item = addItem(it); T.live = '';
  const w = sizeOf(text), { ko, of } = DR;
  DR.last = { gen: DR.gen, it, w };
  newDraft();
  sendLine(it);
  hintLine(it, ko, of, w);
  if (F.t === it.id) renderDock();      // 첫 토막: 단추의 ‘외국어를 기다려요’가 ‘누르면 답 보기’로
  paintTalk();
  return it;
}
const GONE = new WeakSet();                                // 지운 대화: 뒤늦게 적힌 말이 되살리지 않게
// 듣기를 끊은 뒤에 마저 적은 말: 그 대화의 제자리(이 묶음의 끝, 묶음이 비었으면 끊은 자리)에 넣고 번역한다
function lateLine(F, text, open) {
  if (GONE.has(F.conv)) return;
  const xs = F.conv.items, it = addLine(F, text, open), k = xs.findLastIndex(x => x.t === it.t);
  xs.splice(k < 0 ? Math.min(F.cut, xs.length) : k + 1, 0, it);
  F.n++;
  save();
  sendLine(it);
  if (F.conv !== cur()) { if (store.settings.keep && !store.past.includes(F.conv)) { store.past = pushPast(store.past, F.conv); save(); } return; }
  const same = !!T.item && T.item.t === it.t;
  if (!(T.flow && T.flow.t) && (same || !T.item || T.item.at <= F.cutAt)) { if (!same) { stopAsk(); Object.assign(T, { opts: [], busy: false, more: false, basic: false, set: false, err: null }); } T.item = it; }      // 그새 더 새로운 말을 듣지 않았으면 이 말이 답할 말
  if (VIEW !== 'talk') return;
  calm(() => { if (VIEW !== 'talk') return; renderFeed(); if (T.make) return; renderSide(); if (!T.flow) focusNow(); });      // 글을 쓰는 중이면 그 자리는 건드리지 않는다
}
// 듣는 중에도 답 보기(설정에서 켰을 때): 상대가 묻거나 말을 멈춘 듯하고 번역이 다 끝나 있으면 만든다
function watchTurn(F) {
  if (!store.settings.flowAsk || T.flow !== F || !F.t || !F.fresh || T.live || F.ending || F.lag || LN.busy || LN.wait.length) return;
  if (Date.now() - F.heard > (isAsk(T.item.fo) ? ASK_MS : F.n <= 3 ? TURN_MS : LONG_MS) + (T.mic && T.mic.own ? 600 : 0)) { F.fresh = false; replyTalk(); }
}
// 들은 말 전체를 보고 답 보기를 만든다(번역은 토막마다 따로 한다)
async function replyTalk() {
  const it = T.item, n = store.settings.nopt;
  if (!it || !it.t || cur().items.filter(x => x.t === it.t && x.who === 'you').every(x => x.none)) return;      // 외국어가 하나도 들리지 않았으면 답할 것이 없다
  const { first, said, long } = talkTail(cur().items, it.t), sit = cur().sit;
  stopAsk();
  const my = T.gen, ctl = T.ctl = new AbortController(), best = mainTier() === 'default', live = () => my === T.gen && !ctl.signal.aborted;
  const paint = () => calm(() => { renderSide(); if (T.flow || T.stick) followTalk(); });
  const bank = () => { T.busy = false; if (!T.opts.length) { T.basic = true; T.opts = bankReplies(long ? it.fo : said, n, sit, long ? it.en : cur().items.filter(x => x.t === it.t && x.who === 'you').map(x => x.en || '').join(' ')); } }, set = !long && cur().items.filter(x => x.t === it.t && x.who === 'you').every(x => x.src === 'set') ? setOf({ fo: said }) : null;
  Object.assign(T, { tab: '', opts: [], err: null, busy: true, more: false, basic: false, set: false, wait: false, skip: false });
  if (set && !(set.ai && aiOn())) { T.set = true; bank(); paint(); warmVoices(T.opts); return; }
  if (!aiOn()) { bank(); paint(); return; }
  paint();
  const eat = text => { if (!live() || T.skip) return; const list = parseTurn(text, n).opts; if (list.length > T.opts.length) { T.opts = list; paint(); } };
  try {
    eat(await ask(askReply(said, ctxOf(first), n, long), { tier: mainTier(), max: best ? 5000 : 2000, signal: ctl.signal, onText: eat }));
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
  pumpLines();
  warmVoices(T.opts);
}

// ── 말하는 중인 글의 초벌 번역 ── Claude 를 쓸 수 있으면 끊긴 토막을 물을 때 끝에 붙여 함께 묻고, 물을 토막이 없으면 따로 묻는다. 없으면 앱 번역기로
// gen 지금 말의 번호(토막이 끊길 때마다 바뀜), t·hit 마지막으로 사전에서 찾아본 글과 거기 있었는지, n·at 마지막으로 물은 글의 길이와 때, seq·got 물은 차례·받은 차례, ko 초벌, of 초벌에 든 글의 길이, last 바로 앞에 끊긴 토막, on 앱 번역기에 묻는 중
const DR = { gen: 0, n: 0, at: 0, seq: 0, got: 0, ko: '', of: 0, last: null, on: null, t: '', hit: false };
const DRAFT_MIN = 3, DRAFT_MORE = 3;   // 세 낱말부터, 세 낱말 넘게 늘면 새로 묻는다
const fits = (of, w) => of >= w * 0.6 && of <= w + 3;   // 초벌이 그 토막의 말을 거의 담았는지
function newDraft(all) { DR.gen++; Object.assign(DR, { n: 0, ko: '', of: 0, t: '', hit: false }); if (all) { DR.last = null; DR.at = 0; } }
const draftRest = () => LN.gap || LN.jams && Date.now() - LN.hit < 6e4 * Math.pow(2, Math.min(LN.jams, 5) - 1);   // 막힌 적이 있으면 1분, 또 막히면 2분·4분… 초벌을 쉰다
const draftBy = () => (aiOn() && !draftRest() ? 'ai' : koNow() ? 'own' : '');   // 초벌을 맡을 쪽
const behind = sec => !!(T.mic && T.mic.own && T.mic.lag() > sec);               // 외국어 적기가 이만큼 밀려 있는지: 그때는 외국어가 먼저다
// 말하는 중인 글이 그대로 흔한 말 사전에 있으면 묻지 않고 그 우리말을 초벌로 보인다
function setDraft(t) {
  if (DR.t === t) return DR.hit;
  const h = setOf({ fo: t });
  DR.t = t; DR.hit = !!h;
  if (h) { const w = sizeOf(t); Object.assign(DR, { ko: h.ko, of: w, n: w, got: ++DR.seq }); paintTalk(); }
  return DR.hit;
}
function draftText() {
  let t = T.flow && !T.flow.ending ? T.live : '';
  if (t && T.mic && T.mic.own && !/[.,;:?!]$/.test(t)) t = t.replace(/\s*\S+$/, '');      // 앱 인식기의 맨 끝 낱말은 아직 덜 나온 것일 수 있다
  if (t && setDraft(t)) return '';
  return t && draftBy() && sizeOf(t) >= DRAFT_MIN ? t : '';
}
async function ownDraft() {
  if (DR.on || draftBy() !== 'own') return;
  const t = draftText(), w = sizeOf(t);
  if (!t || w <= DR.n || Date.now() - DR.at < Math.max(PACE.own, KOWN.ms * 3) || behind(1)) return;      // 번역이 오래 걸리는 기기면 그만큼 뜸하게
  const d = DR.on = { gen: DR.gen, seq: ++DR.seq, w };
  DR.n = w; DR.at = Date.now();
  try { putDraft(d, (await mtOwn(t, cur().sit, true)).ko, true); } catch (e) { DR.at = Date.now() + 3000; }
  if (DR.on === d) DR.on = null;
}
function draftDue() { const t = draftBy() === 'ai' ? draftText() : ''; return !!t && LN.busy < LINE_ROOM && sizeOf(t) >= DR.n + DRAFT_MORE && Date.now() - Math.max(DR.at, LN.at) >= PACE.beat; }
function putDraft(d, ko, done) {
  if (!ko) return;
  if (d.gen === DR.gen) {
    if (d.seq < DR.got || !done && ko.length <= DR.ko.length) return;   // 늦게 온 옛것, 아직 짧아 글이 줄어 보일 것
    Object.assign(DR, { got: d.seq, ko, of: d.w });
    paintTalk();
  } else if (done && DR.last && DR.last.gen === d.gen) hintLine(DR.last.it, ko, d.w, DR.last.w);   // 그새 토막이 끊겼으면 그 줄에
}
// 끊긴 줄에 초벌을 올려 둔다(읽던 우리말이 사라지지 않게). of 초벌에 든 글의 길이, w 그 토막의 길이
function hintLine(it, ko, of, w) {
  const had = LN.hint.get(it.id);
  if (!ko || it.ko || !lineBusy(it) || had && had.of >= of) return;
  LN.hint.set(it.id, { ko, of, full: fits(of, w) });
  paintTalk(it);
}
// ── 토막마다 번역 ── 온 차례대로 바로 묻고, 밀리면 묶어서 묻는다. 안 되면 조금씩 늦춰 가며 스스로 다시 해 보고, 끝내 안 되면 ‘다시 하기’
// 토막 { it 그 말, raw 들린 글, tries, solo 따로 물을 것, done }
// LN: st 말의 id → 'wait' 번역하는 중·'bad' 못 함, hint 말의 id → 제 번역이 올 때까지 보일 초벌 { ko, of, full }, slow 3초 넘게 쉬었다가 다시 물을 때(까닭을 보인다), gap 물음 사이에 둘 시간(너무 잦다고 막힌 뒤에만), hit·jams 마지막으로 막힌 때와 막힌 횟수
const LN = { wait: [], busy: 0, st: new Map(), hint: new Map(), timer: 0, pump: 0, slow: false, why: '', gap: 0, at: 0, hit: 0, jams: 0 };
// 한 박자(beat)에 한 번, 끊긴 토막과 말하는 중인 글을 함께 묻는다. 너무 자주 물으면 막히고(내 키는 분당 50번쯤부터), 드물면 말을 놓친다
// 초벌이 자리를 지키고 있는 토막은 다음 박자를 기다리고, 초벌이 없거나 말이 멈췄으면 서둘러 묻는다
const PACE = { beat: 2200, haste: 900, rest: 400, own: 900 };
const lineWait = () => LN.at + Math.max(LN.gap, !T.live ? PACE.rest : LN.wait.every(c => (LN.hint.get(c.it.id) || {}).full) ? PACE.beat : PACE.haste) - Date.now();
const PACK = 8, LINE_ROOM = 3;   // 한 번에 묶어 물을 토막 수, 한꺼번에 물을 수 있는 횟수
const lineBusy = it => LN.st.get(it.id) === 'wait', lineBad = it => LN.st.get(it.id) === 'bad';
function sendLine(it) {
  const set = setOf(it);
  if (set) { it.ko = set.ko; it.src = 'set'; LN.st.delete(it.id); LN.hint.delete(it.id); saveSoon(); paintTalk(it); return; }
  it.src = '';
  LN.st.set(it.id, 'wait'); LN.wait.push({ it, raw: it.fo, tries: 0 }); clearTimeout(LN.pump); LN.pump = setTimeout(pumpLines, 0);   // 함께 끊긴 토막과 남은 말까지 보고 한 번에 묻는다
}
function pumpLines() {
  ownDraft();
  if (LN.timer) return;
  if (!LN.wait.length) { if (draftDue()) askChunks([], draftText()); return; }
  if (!aiOn()) { plainLines(); return; }
  while (LN.busy < LINE_ROOM && LN.wait.length) {
    const rest = lineWait(), i = LN.wait.findIndex(c => c.solo);
    if (rest > 0) { if (LN.gap || !T.flow) holdLines(rest); return; }   // 듣는 동안에는 0.25초마다 다시 본다(그새 말이 멈출 수 있다)
    const list = LN.wait.splice(0, i === 0 ? 1 : clamp(i < 0 ? LN.wait.length : i, 1, PACK));
    askChunks(list, LN.wait.length || list[0].solo || draftBy() !== 'ai' ? '' : draftText());
  }
}
function holdLines(ms) { clearTimeout(LN.timer); LN.slow = ms >= 3000; LN.timer = setTimeout(() => { LN.timer = 0; LN.slow = false; pumpLines(); }, ms); }
// list 끊긴 토막들, tail 아직 말하는 중인 글(있으면 맨 끝 번호로 함께 물어 초벌을 받는다)
async function askChunks(list, tail) {
  const all = list.length + (tail ? 1 : 0), d = tail ? { gen: DR.gen, seq: ++DR.seq, w: sizeOf(tail) } : null;
  LN.busy++; LN.at = Date.now();
  if (d) { DR.n = d.w; DR.at = LN.at; }
  let err = null;
  const put = (text, over) => {
    for (const r of parseLive(text, all)) {
      const c = list[r.n - 1], done = over || r.done;
      if (!c) { putDraft(d, r.ko, done); continue; }
      const it = c.it;
      if (r.none) { if (done && !c.done) { c.done = it.none = true; it.ko = ''; LN.st.delete(it.id); LN.hint.delete(it.id); paintTalk(it); tellMine(); } continue; }
      if (c.done || !done && (it.ko === r.ko || LN.hint.has(it.id))) continue;   // 초벌이 자리를 지키고 있으면 다 온 뒤에 바꾼다
      it.ko = r.ko;
      if (done) { c.done = true; LN.st.delete(it.id); LN.hint.delete(it.id); }
      paintTalk(it);
    }
  };
  try { put(await ask(askLive([...list.map(c => c.raw), ...(tail ? [tail + '…'] : [])], ctxOf(list.length ? list[0].it : null)), { tier: 'quick', max: 1500, onText: t => put(t, false) }), true); } catch (e) { err = e || {}; }
  LN.busy--;
  if (!list.length) { if (err) draftFail(err); pumpLines(); return; }
  if (LN.gap && !err && Date.now() - LN.hit > 45000) LN.gap = LN.gap > 3000 ? LN.gap / 2 : 0;
  const left = list.filter(c => !c.done);
  for (const c of left) c.it.ko = '';   // 오다 만 것은 버린다
  if (left.length) againLines(left, err || { code: 'empty', text: '번역이 비어 있어요.' }, list.length > 1); else LN.why = '';
  saveSoon();
  pumpLines();
}
// 상대 말을 듣는 동안 외국어가 아닌 소리가 들어왔다: 내가 우리말로 말한 것일 때가 많으므로 어느 단추인지 알려 준다(1분에 한 번)
let toldAt = 0;
function tellMine() { if (!T.flow || Date.now() - toldAt < 60000 || !micKind('ko')) return; toldAt = Date.now(); toast('지금은 상대의 외국어를 듣고 있어요. 내 말은 ‘우리말로 말하기’를 누르고 하세요.', 6000); }
// 초벌만 물은 것이 안 되면: 막힌 것이면 쉬고(뒤이은 토막의 번역이 먼저), 키 문제면 알린다. 그 밖에는 조금 뒤 다시
function draftFail(e) {
  noteKeyErr(e);
  if (['rate', 'rate_limited'].includes(e.code)) jamLines(e); else DR.at = Date.now() + 2500;
  if (e.fatal) flowErr(e);
}
// 키·사용량처럼 내가 풀어야 할 문제: 다음 토막이 와도 알림이 지워지지 않게 이번 듣기에 적어 둔다
function flowErr(e) { if (T.flow) T.flow.err = e; if (!T.opts.length && !T.busy) { T.err = e; calm(renderSide); } }
// 너무 잦다고 하면 뜸하게, 대신 더 많이 묶어서 묻고 초벌은 쉰다
function jamLines(e) {
  LN.gap = clamp(LN.gap * 1.6 || 2500, 2500, 8000); LN.jams++;
  const wait = Math.round(clamp(e.wait || 5, 2, 60));
  LN.hit = Date.now(); LN.why = `요청이 몰려 ${wait}초쯤 뒤에 이어서 번역해요.`;
  holdLines(wait * 1000);
}
// 번역이 안 온 토막: 다시 줄을 세운다. 묶어서 물었다가 거절당했으면 하나씩
function againLines(list, e, pack) {
  noteKeyErr(e);
  LN.why = e.text || '';
  const no = ['refused', 'prompt_too_large', 'invalid_request', 'model'].includes(e.code), dry = e.fatal || e.code === 'rate_limited' && /다 썼/.test(LN.why), jam = !dry && ['rate', 'rate_limited'].includes(e.code);
  let next = list.filter(c => homeOf(c.it).items.includes(c.it)).map(c => ({ it: c.it, raw: c.raw, tries: c.tries + 1, solo: no && pack }));
  if (koHere() && ['have', 'ok'].includes(KIT.ko.st) && (dry || no && !pack || next[0] && next[0].tries > 1)) { ownLines(next); next = []; }      // 두 번 물어도 안 되면(인터넷이 끊김 등) 받아 둔 앱 번역기의 번역으로 마무리한다
  const more = next.filter(c => (dry ? !aiOn() && canKo() : no ? pack : c.tries < 5));
  for (const c of next) if (!more.includes(c)) { LN.st.set(c.it.id, 'bad'); LN.hint.delete(c.it.id); }
  LN.wait.unshift(...more);
  if (jam) jamLines(e); else if (more.length && !dry && !no) holdLines([600, 1500, 4000, 9000][more[0].tries - 1] || 600);
  if (dry) flowErr(e);
  paintTalk(list[0].it);
}
function retryLines() {
  for (const it of talkNow()) if (!it.ko && !it.none && !lineBusy(it)) { LN.st.set(it.id, 'wait'); LN.wait.push({ it, raw: it.fo, tries: 0 }); }
  clearTimeout(LN.timer); LN.timer = 0; LN.slow = false;
  pumpLines(); paintTalk();
}
async function ownLines(list) {
  for (const { it } of list) {
    try { const r = await kitLoad('ko') ? await mtOwn(it.fo, homeOf(it).sit) : null; if (r && !it.ko) { it.ko = r.ko; it.src = r.by; it.en = r.en || ''; } } catch (e) { /* 아래에서 */ }
    if (it.ko) LN.st.delete(it.id); else LN.st.set(it.id, 'bad');
    LN.hint.delete(it.id);
    paintTalk(it);
  }
  saveSoon();
}
// Claude 를 쓸 수 없을 때: 앱 번역기 → 간이 번역(켰으면, 말을 따라가게 둘씩 나란히)
async function plainLines() {
  const own = koNow() || koSoon() && KIT.ko.st !== 'load';
  if (LN.busy > (own ? 0 : 1)) return;
  LN.busy++;
  while (LN.wait.length && !aiOn()) {
    if (own && behind(2.5)) { holdLines(600); break; }                      // 외국어 적기가 밀려 있으면 번역은 틈이 날 때까지 쉰다
    if (koSoon() && KIT.ko.st === 'load' && !mtOn()) { holdLines(1500); LN.slow = true; LN.why = '앱 번역기를 다 받으면 우리말을 붙여요.'; paintTalk(); break; }
    const { it } = LN.wait.shift();
    let ko = '';
    if (canKo()) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
      try { const r = await mtKo(it.fo, homeOf(it).sit, ctl.signal); ko = r.ko; it.src = r.by; it.en = r.en || ''; LN.why = ''; } catch (e) { LN.why = (e && e.text) || '번역이 너무 늦어요.'; }
      clearTimeout(timer);
      if (!ko) LN.st.set(it.id, 'bad');
    }
    it.ko = ko || '';
    if (ko || !canKo()) LN.st.delete(it.id);
    paintTalk(it);
  }
  LN.busy--;
  saveSoon();
  if (LN.wait.length) pumpLines();
}

// ── 문장 목록 판 ── 줄은 새로 붙이기만 하고, 바뀐 글자만 고친다
const talkNow = () => { const F = T.flow, t = F && flowOn() ? F.t : T.item && T.item.t; return t ? cur().items.filter(x => x.t === t && x.who === 'you') : []; };
function lineRow(it) { const el = h('div', { class: 'ln', dataset: { id: it.id } }, h('p', { class: 'fo', lang: LANG.tag }), h('div', null), h('p', { class: 'ko' }), h('p', { class: 'en', lang: 'en', hidden: true })); dressLine(el, it); return el; }
function dressLine(el, it) {
  const [fo, nm, ko, en] = el.children, e = enOf(it), nk = it.fo + '|' + it.ko, hint = !it.ko && lineBusy(it) && LN.hint.has(it.id) ? LN.hint.get(it.id).ko : '', say = it.ko || hint, k = say || (lineBusy(it) ? '…' : lineBad(it) ? '!' : it.none ? '?' : '');
  if (el.fo !== it.fo) { el.fo = it.fo; fo.textContent = it.fo; }
  if (el.nk !== nk) { el.nk = nk; nm.replaceChildren(...[numRow(it)].filter(Boolean)); }
  if (el.k !== k) { el.k = k; ko.replaceChildren(...(say ? rich(say) : k ? [k === '…' ? h('span', { class: 'dots' }, '번역하는 중') : h('span', { class: 'none' }, k === '?' ? NOT_FO : '번역하지 못했어요')] : [])); }
  ko.classList.toggle('soft', !!hint);
  if (el.e !== e) { el.e = e; en.textContent = e; en.hidden = !e; }
}
function talkBoard(list) {
  const F = flowOn(), last = list[list.length - 1];
  // 다 들은 뒤에는 어느 문장이든 누르면 소리로 듣기·고치기·크게 보기. ‘…’ 단추는 마지막 문장
  const pick = e => { const r = !flowOn() && e.target.closest('.ln'), it = r && cur().items.find(x => x.id === r.dataset.id); if (it) openAct(it); };
  const b = h('article', { class: 'board run', id: 'board', 'aria-label': '상대가 한 말' },
    h('div', { id: 'lines', class: 'lines', role: 'log', 'aria-live': 'polite', 'aria-label': '들은 문장', onclick: pick }, list.map(lineRow)),
    F ? h('div', { id: 'liveBox', class: 'livebox' }, h('p', { id: 'bLive', class: 'liverow' }), h('p', { id: 'bLiveKo', class: 'liveko' })) : null,
    h('div', { id: 'lineFoot' }),
    F ? null : moreBtn(() => openAct(T.item)));
  b.flow = F; b.dataset.t = last ? last.t : '';
  dressTalk(b, list);
  return b;
}
function dressTalk(b, list) {
  const F = b.flow, live = $('#bLive', b), foot = $('#lineFoot', b), one = !F && list.length < 2, x = list[0];
  b.className = 'board run' + (one ? ' solo' + (x ? longOf(x.ko || x.fo) : '') : '');
  if (live) {
    const say = T.live, txt = say || (F.ending ? '마치는 중' : F.lag ? lagText(F.lag) : F.mute ? '소리가 거의 들리지 않아요. 휴대폰을 상대 쪽으로 더 가까이 두세요' : T.open ? '외국어를 듣는 중' : '마이크 여는 중');
    if (live.txt !== txt) { live.txt = txt; live.classList.toggle('idle', !say); live.lang = say ? LANG.tag : 'ko'; live.replaceChildren(h('span', { class: say ? null : 'dots' }, txt)); if (live.isConnected) live.classList.toggle('over', live.firstChild.offsetHeight + 9 > live.clientHeight); }   // 두 줄을 넘으면 끝쪽을 보인다
    const ko = $('#bLiveKo', b), k = say ? DR.ko : '';
    if (ko.txt !== k) { ko.txt = k; ko.replaceChildren(...rich(k)); }
  }
  // 번역 못 한 문장이 있으면 한꺼번에 다시
  const bad = aiOn() || canKo() ? list.filter(it => !it.ko && !it.none && !lineBusy(it)).length : 0, why = bad || LN.slow && list.some(lineBusy) ? LN.why : '', via = list.some(viaNote), key = (bad || '') + why + (via ? '~' : '');
  if ((foot.key || '') !== key) { foot.key = key; foot.replaceChildren(via ? h('p', { class: 'why' }, MT_NOTE) : '', why ? h('p', { class: 'why' }, why) : '', bad ? h('button', { id: 'btnLines', class: 'act', type: 'button', onclick: retryLines }, icEl('retry', 17), h('span', null, `번역 안 된 문장 ${bad}개 다시 하기`)) : ''); }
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
    const side = !g.wide && (T.tab === 'ex' || T.busy || T.opts.length > 0 || !!T.err), row = $$('.ln', g.b).pop();
    let over = g.end - (side ? g.B.top + g.B.height * 0.5 : g.B.bottom);   // 한 줄 화면에서 답 보기가 있거나 예시 문구를 고르는 중이면 아래 절반을 비워 준다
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
