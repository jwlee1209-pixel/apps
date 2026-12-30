// ───────────────────────── 대화 화면 ─────────────────────────
// 위는 상대 자리(해 질 녘 창밖), 아래는 내 자리(방). 창턱의 등불 셋이 대화의 차례다: 열기 · 잇기 · 맺기
//  말 걸기  자리와 상대를 고르면 여는 말이 나온다 → 하나를 누르면 상대가 짧게 답할 때와 이야기를 해 줄 때 이어 할 말까지 미리 보인다
//  답하기  상대 말을 듣거나(마이크) 고르거나 적으면 → 이런 뜻일 수 있어요 + 답 보기. 앱에 든 말이 바로 나오고, Claude 를 연결했으면 그 아래에 맞춤 답이 이어 붙는다(먼저 나온 줄은 움직이지 않는다)
//  속마음  하고 싶은 말을 그대로 적거나 고르면 → 건넬 말 셋
// 여기서는 어떤 소리도 내지 않는다. 상대의 말은 저장하지 않는다
const T = {
  items: [],       // 지금까지 대화 [{ who, t }]. 화면을 여는 동안만
  stage: 'open',   // 켜진 등불: open(들은 말이 있으면 ‘답하기’)·more·end
  heard: null,     // 상대가 방금 한 말 { t, id 표에서 찾은 것, m 뜻, care, bank 앱에 든 답, opts 보이는 답, st ''·'ask'·'err', err, who ''(누구 말인지 가리는 중)·'you', flow, prev 앞의 것 }
  mind: null,      // 바꾸는 중인 속마음 { t, e 표의 것, opts, tip, near 비슷한 것, st, err }
  pick: null,      // 고른 말 { s, k 단계, why, a, b, tag, said 이미 건넨 말로 셌는지 }
  extra: null,     // 이 자리에 맞춰 더 만든 여는 말 { list, st, err }
  rest: {},        // 등불마다 더 보인 말의 수(어느 자리에서나 쓸 수 있는 말)
  note: '',        // 지금 보이는 것, 상대에 대해 아는 것(이번 대화만)
  st: '', live: '', wait: '', mic: null,      // 'hear' 듣는 중, 듣는 중인 글, 잠깐 못 듣는 까닭
  n: 0, ctl: null,                            // 내가 건넨 말의 수, Claude 에게 묻는 중인 것을 끊는 손잡이
};
const placeNow = () => placeOf(store.at.p, store.own), whoNow = () => whoOf(placeNow(), store.at.w);
const talking = () => T.items.length > 0 || !!T.heard;
const askCtx = items => { const p = placeNow(), w = whoNow(), S = store.settings; return { place: p.name, who: w.name, lv: w.lv, tone: S.tone, me: S.me, note: T.note, items: items || T.items, when: whenLabel(new Date()) }; };
function newCtl() { if (T.ctl) T.ctl.abort(); T.ctl = new AbortController(); return T.ctl.signal; }
const askMax = () => (store.settings.mode === 'best' ? 3000 : 900);
// ○○ 는 내가 채워 말할 자리: 눈에 띄게
const say1 = s => h('span', { class: 'sayt' }, String(s).split(/(○+)/).map(x => (/^○/.test(x) ? h('mark', null, x) : x)));
const tagOf = o => (o.src === 'mine' ? '간직한 말' : o.src === 'now' ? NOW_TAG : o.tag || (o.src === 'any' ? '어느 자리에서나' : ''));
const lineBtn = (o, onPick, extra = '') => h('button', { type: 'button', class: ('ln ' + extra).trim(), onclick: onPick }, tagOf(o) ? h('small', null, tagOf(o)) : null, say1(o.s));

function viewTalk() {
  $('#app').replaceChildren(h('div', { id: 'talk', class: 'talk' },
    h('header', { class: 'win' },
      h('div', { class: 'top' },
        h('button', { id: 'btnPlace', class: 'place', type: 'button', 'aria-haspopup': 'dialog', onclick: openPlaces }, h('span', { id: 'placeName' }), icEl('down', 18)),
        h('span', { class: 'grow' }),
        h('button', { id: 'btnEnd', class: 'topbtn', type: 'button', hidden: true, onclick: finishTalk }, '마치기'),
        iconBtn('btnQuiet', '조용한 화면', 'hush', toggleQuiet),
        iconBtn('btnMenu', '메뉴', 'menu', openMenu)),
      h('div', { id: 'who', class: 'who', role: 'radiogroup', 'aria-label': '상대' }),
      h('div', { id: 'pane', class: 'pane' }),
      h('div', { id: 'lamps', class: 'lamps', role: 'tablist', 'aria-label': '대화의 차례' }, STAGES.map(([k, name]) => h('button', { type: 'button', class: 'lamp', role: 'tab', id: 'lamp-' + k, 'aria-controls': 'room', dataset: { k }, onclick: () => goStage(k) }, h('i'), h('span', null, name)))),
      h('div', { class: 'sill', id: 'sill', 'aria-hidden': 'true' })),
    h('main', { id: 'room', class: 'room', role: 'tabpanel' }),
    h('footer', { class: 'dock' },
      h('div', { id: 'kitBar', class: 'kitbar', hidden: true, role: 'status' }),
      h('div', { class: 'keys' },
        h('button', { id: 'btnMind', class: 'key mind', type: 'button', 'aria-haspopup': 'dialog', onclick: openMinds }, '속마음을', h('br'), '말로'),
        h('button', { id: 'btnHear', class: 'key hear', type: 'button', onclick: hearPartner }),
        h('button', { id: 'btnSaid', class: 'key said', type: 'button', 'aria-haspopup': 'dialog', onclick: openHeard }, '상대 말', h('br'), '고르기'))),
    h('p', { id: 'sr', class: 'offs', role: 'status' })));
  paint();
  paintKit();
  if (!EAR.st) kitCheck();
}
const tell = t => { const e = $('#sr'); if (e) e.textContent = t; };
function paint(top = true) { if (VIEW !== 'talk') return; paintWin(); paintRoom(top); paintDock(); }

// ── 위: 상대 자리 ──
function paintWin() {
  const p = placeNow(), w = whoNow(), H = T.heard, on = T.st === 'hear', busy = talking();
  $('#talk').dataset.st = on ? 'hear' : '';
  $('#placeName').replaceChildren(p.name, ...(busy ? [h('small', null, w.name)] : []));
  $('#btnPlace').setAttribute('aria-label', `자리 바꾸기. 지금은 ${p.name}, ${w.name}`);
  $('#btnEnd').hidden = !busy;
  const q = $('#btnQuiet'); q.setAttribute('aria-pressed', String(store.quiet)); q.innerHTML = ic(store.quiet ? 'bright' : 'hush');
  const who = $('#who');
  who.hidden = busy || on || p.who.length < 2;
  who.replaceChildren(...p.who.map(x => h('button', { type: 'button', role: 'radio', class: x === w ? 'on' : '', 'aria-checked': String(x === w), dataset: { w: x.id }, onclick: () => setWho(x.id) }, x.name)));
  const pane = $('#pane'), acts = [];
  // 듣는 중이면 들리는 글을, 들은 말이 있으면 그 말과 뜻을. 이어 듣기에서는 방금 들은 말 아래에 지금 들리는 글을 작게
  if (on && !(H && store.settings.flow)) pane.replaceChildren(h('p', { id: 'live', class: 'heard live' }), h('p', { id: 'liveNote', class: 'mean' }));
  else if (H) {
    acts.push(h('button', { id: 'btnFix', class: 'act', type: 'button', onclick: openFix }, icEl('pen', 16), '상대 말 고치기'));
    if (H.flow && H.who) acts.push(h('button', { id: 'btnMineSaid', class: 'act', type: 'button', onclick: () => flipMine(H) }, icEl('person', 16), '내가 한 말이에요'));
    pane.replaceChildren(h('p', { class: 'heard' + (H.t.length > 60 ? ' long' : '') }, H.t), H.m ? h('p', { class: 'mean' }, H.m) : '', h('div', { class: 'acts' }, acts), on ? h('p', { id: 'live', class: 'live mini' }) : '');
  } else pane.replaceChildren(w.tip ? h('p', { class: 'hint' }, w.tip) : '');
  if (on) paintLive();
  for (const b of $$('#lamps .lamp')) { const me = !T.mind && b.dataset.k === T.stage; b.classList.toggle('on', me); b.setAttribute('aria-selected', String(me)); }
  $('#lamp-open span').textContent = H ? '답하기' : '열기';
}
const LIVE_NOTE = { back: '다시 듣고 있어요', network: '인터넷이 끊겨 잠깐 못 듣고 있어요', busy: '마이크를 기다리고 있어요', 'audio-capture': '마이크를 기다리고 있어요' };
function paintLive() {
  const el = $('#live'), n = $('#liveNote');
  if (!el) return;
  el.textContent = T.live.length > 160 ? '…' + T.live.slice(-150) : T.live;
  el.classList.toggle('none', !T.live);
  if (!T.live) el.textContent = T.wait ? LIVE_NOTE[T.wait] || '다시 듣는 중이에요' : EAR.st === 'boot' && micKind() === 'own' ? '듣고 있어요. 글은 잠시 뒤에 나와요' : n ? '듣고 있어요' : '이어서 듣고 있어요';
  if (n) n.textContent = store.settings.flow ? '말이 멈출 때마다 답 보기가 나와요.' : '말이 멈추면 답 보기가 나와요.';
}
// 들어오는 소리의 크기만큼 창턱의 빛이 넓어진다. 크기를 알 수 없는 브라우저 인식기면 천천히 숨 쉰다
function paintVol(v) { const s = $('#sill'); if (s) { s.classList.toggle('vol', v !== null); s.style.setProperty('--v', v === null ? '' : clamp(Math.sqrt(v) * 2.4, 0.08, 1).toFixed(2)); } }

// ── 아래: 내 자리 ──
function paintRoom(top) {
  const room = $('#room');
  room.replaceChildren(...(T.pick ? [pickView()] : T.mind ? mindView() : T.stage === 'open' && T.heard ? replyView() : stageView()));
  room.setAttribute('aria-labelledby', 'lamp-' + T.stage);
  if (top) room.scrollTop = 0;
}
const waitRow = t => h('p', { class: 'wait', role: 'status' }, h('span', { class: 'dots' }, t));
const failRow = (t, again) => h('div', { class: 'fail', role: 'alert' }, h('p', null, t), AI.err ? h('button', { class: 'textbtn', type: 'button', onclick: () => go('settings', true, 'ai') }, '설정 열기') : again ? h('button', { class: 'textbtn', type: 'button', onclick: again }, icEl('retry', 16), '다시 해 보기') : null);
const footBtn = (id, icon, text, onclick) => h('button', { id, type: 'button', class: 'textbtn', onclick }, icEl(icon, 18), text);
// 열기·잇기·맺기의 말들
function stageView() {
  const p = placeNow(), w = whoNow(), k = T.stage, d = new Date(), lines = linesOf(p, w, k, { mine: store.mine, d }), X = k === 'open' ? T.extra : null, foot = [];
  const rest = restLines(p, w, k, { shown: lines, d }), n = T.rest[k] || 0;
  const out = [h('div', { class: 'lines', id: 'lines' }, [...lines, ...rest.slice(0, n)].map(o => lineBtn(o, () => pickLine(o, k))), X ? X.list.map(o => lineBtn(Object.assign({ tag: '새로 만든 말' }, o), () => pickLine(o, k))) : null)];
  if (X && X.st === 'ask') out.push(waitRow('이 자리에 맞춰 만들고 있어요'));
  if (X && X.st === 'err') out.push(failRow(X.err, () => moreOpen()));
  if (rest.length > n) foot.push(footBtn('btnRest', 'down', '다른 말 더 보기', () => { T.rest[k] = n + MORE_STEP; paintRoom(false); }));
  if (k === 'open' && store.notes.length && w.lv !== 'new') foot.push(footBtn('btnNotes', 'knot', '지난번 이야기로 열기', openNotePick));
  if (k === 'open' && aiOn() && !(X && X.st === 'ask')) foot.push(footBtn('btnMoreOpen', 'plus', '지금 상황에 맞춰 더 만들기', openNow));
  if (foot.length) out.push(h('div', { class: 'foot' }, foot));
  if (k === 'open' && !talking()) { const c = offerNow(); if (c) out.push(c); }
  return out;
}
// 답 보기
const telRow = () => h('div', { class: 'tels' }, h('a', { class: 'btn primary', href: 'tel:109' }, icEl('call', 18), '109 자살예방 상담전화'), h('a', { class: 'btn', href: 'tel:119' }, icEl('call', 18), '119'));
function replyView() {
  const H = T.heard, foot = [];
  if (!H.who) return [waitRow('누가 한 말인지 가려 보고 있어요')];
  const out = [H.care ? telRow() : null, h('div', { class: 'lines', id: 'lines' }, H.opts.map(o => lineBtn(o, () => pickLine(o, 'reply'))))];
  if (H.st === 'ask') out.push(waitRow('상대 말에 맞춘 답을 만들고 있어요'));
  if (H.st === 'err') out.push(failRow(H.err, () => askReplies()));
  if (!H.st && aiOn() && !H.care) foot.push(footBtn('btnMoreReply', 'plus', '다른 답 더 보기', () => askReplies(true)));
  if (foot.length) out.push(h('div', { class: 'foot' }, foot));
  return out.filter(Boolean);
}
// 속마음 → 건넬 말
function mindView() {
  const M = T.mind, out = [h('div', { class: 'mindhead' }, h('p', null, h('small', null, '내 속마음'), M.t), iconBtn('btnMindX', '속마음 닫기', 'close', () => { T.mind = null; paint(); }))];
  if (M.opts.length) out.push(h('div', { class: 'lines', id: 'lines' }, M.opts.map(o => lineBtn(o, () => pickLine(o, 'mind')))));
  if (M.st === 'ask') out.push(waitRow('건넬 말로 바꾸고 있어요'));
  if (M.st === 'err') out.push(failRow(M.err, () => askMinds()));
  if (M.tip) out.push(h('p', { class: 'tip' }, M.tip));
  if (M.near && M.near.length && M.st !== 'ask') out.push(h('div', { class: 'near' }, h('p', { class: 'muted' }, M.opts.length ? '이런 마음이었나요?' : aiOn() ? '비슷한 속마음이에요.' : '꼭 맞는 말이 없어 비슷한 속마음을 골랐어요. Claude를 연결하면 적은 그대로 바꿔 드려요.'), h('div', { class: 'chips' }, M.near.map(e => h('button', { type: 'button', onclick: () => mindSaid(e.name) }, e.name)))));
  if (!M.opts.length && !M.st && !(M.near && M.near.length)) out.push(h('div', { class: 'near' }, h('p', { class: 'muted' }, aiOn() ? '건넬 말을 찾지 못했어요. 조금 더 자세히 적어 보세요.' : '맞는 말을 찾지 못했어요. 다른 말로 적거나 목록에서 골라 보세요.'), h('div', { class: 'row' }, btn('btnMindAgain', '다시 적기', openMinds))));
  return out;
}

// ── 고른 말 ── 흘깃 보고 말할 수 있게 크게. 그다음에 할 말까지 미리 보인다
const keptOf = P => store.mine.find(x => x.s === P.s && x.p === placeNow().id && x.w === whoNow().id);
const isEnd = P => P.k === 'end' || /^(맺기|보내 드리기|끝내기|먼저 가기|헤어지기)$/.test(P.tag || '') || !!P.leave;
function pickView() {
  const P = T.pick, kept = keptOf(P), end = isEnd(P);
  const fork = (k, label) => h('div', { class: 'br' }, h('p', { class: 'q' }, h('b', null, label), h('span', null, `“${P[k][0]}”`)), h('button', { type: 'button', class: 'ln', dataset: { br: k }, onclick: () => branch(k) }, say1(P[k][1])));
  return h('section', { class: 'pick', 'aria-label': '건넬 말' },
    h('div', { class: 'pickbar' }, h('button', { id: 'btnBack', class: 'textbtn', type: 'button', onclick: unpick }, icEl('back', 18), '다른 말 보기'), h('span', { class: 'grow' }),
      iconBtn('btnKeep', kept ? '간직한 말에서 빼기' : '간직하기', kept ? 'starOn' : 'star', toggleKeep), iconBtn('btnEdit', '내 말투로 고치기', 'pen', openEdit), iconBtn('btnBig', '크게 보기', 'big', () => openBig(P.s))),
    h('p', { id: 'bigsay', class: 'bigsay' + (P.s.length > 44 ? ' long' : ''), tabindex: '-1' }, say1(P.s)),
    P.why ? h('p', { class: 'why' }, P.why) : null,
    P.a ? h('div', { class: 'fork' }, fork('a', '짧게 답하면'), fork('b', '이야기를 해 주면')) : null,
    end ? h('div', { class: 'row' }, btn('btnDone', '대화 마치기', finishTalk, 'primary')) : P.a ? null : h('p', { class: 'tip' }, '상대가 말하면 ‘상대 말 듣기’를 누르세요. 이어 갈 말은 ‘잇기’에, 마칠 말은 ‘맺기’에 있어요.'),
    P.k === 'open' && !talking() ? h('div', { class: 'foot' }, footBtn('btnTry', 'sound', '이 말로 먼저 연습하기', () => go('practice', true, { s: P.s, why: P.why, a: P.a, b: P.b }))) : null);
}
function pickLine(o, k) {
  commitPick();
  T.pick = { s: o.s, k, why: o.why, a: o.a, b: o.b, tag: o.tag, said: false, leave: k === 'mind' ? !!(T.mind && T.mind.e && T.mind.e.g === '자리 뜨기') : k === 'reply' && !!T.heard && ['leave', 'wereglad'].includes(T.heard.id) };      // leave 이 말로 헤어지게 되는지
  store.seen.pick = 1; save();
  paint();
  const b = $('#bigsay'); if (b) b.focus({ preventScroll: true });
  kitWarm();
}
// 건넨 말로 친다: 상대의 말을 듣거나, 이어 할 말을 고르거나, 다른 등불로 가거나, 마칠 때. ‘다른 말 보기’로 돌아가면 치지 않는다
function commitPick() { const P = T.pick; if (P && !P.said) { P.said = true; T.n++; pushTalk(T.items, 'me', P.s); } }
function unpick() { T.pick = null; paint(); }
function branch(k) {
  const P = T.pick, x = P[k];
  commitPick();
  pushTalk(T.items, 'you', k === 'a' ? '(짧게 답했다)' : '(이야기를 들려주었다)');      // 상대가 정말로 한 말은 모른다
  T.pick = null;
  pickLine({ s: x[1] }, 'next');
}
function goStage(k) { commitPick(); T.pick = T.mind = null; T.stage = k; paint(); }
function setWho(id) { store.at = { p: placeNow().id, w: id }; T.extra = null; T.rest = {}; T.pick = null; save(); paint(); const b = $('#who .on'); if (b) b.focus({ preventScroll: true }); }
function setPlace(id) { const p = placeOf(id, store.own); store.at = { p: p.id, w: p.who[0].id }; save(); newTalk(); }
function newTalk() {
  if (T.ctl) T.ctl.abort();
  quitMic();
  Object.assign(T, { items: [], stage: 'open', heard: null, mind: null, pick: null, extra: null, rest: {}, note: '', st: '', live: '', wait: '', mic: null, n: 0, ctl: null });
  paint();
}
function toggleKeep() {
  const P = T.pick, had = keptOf(P);
  if (had) { store.mine = store.mine.filter(x => x !== had); toast('간직한 말에서 뺐어요.'); } else { keepLine(P); toast(P.k === 'open' || P.k === 'more' || P.k === 'end' ? '간직했어요. 이 자리에서는 맨 위에 보여 드릴게요.' : '간직했어요. 메뉴의 ‘간직한 말’에 있어요.', 3500); }
  save(); paintRoom(false);
}
function keepLine(P, from) { store.mine = [Object.assign({ id: newId(), s: P.s, k: P.k, p: placeNow().id, w: whoNow().id, at: Date.now() }, P.tag ? { tag: P.tag } : {}, from ? { from } : {}), ...store.mine].slice(0, KEEP_MAX); }

// ── 상대가 한 말 ──
function partnerSaid(text, o = {}) {
  const t = squash(text), old = T.heard;
  if (!t) return;
  if (o.fix && old) { const i = T.items.map(x => x.who === 'you' && x.t === clip(old.t, 1500)).lastIndexOf(true); if (i >= 0) T.items.splice(i, 1); } else commitPick();
  pushTalk(T.items, 'you', t);
  const b = bankReply(t), ai = aiOn() && !b.care;
  if (T.ctl) T.ctl.abort();
  T.heard = { t, id: b.id, m: b.m, care: b.care, bank: b.opts, opts: !ai ? b.opts : b.id ? b.opts.slice(0, 2) : [fillerOf(t)], st: '', err: '', who: o.flow && ai ? '' : 'you', flow: !!o.flow, prev: o.fix ? old && old.prev : old ? Object.assign({}, old, { prev: null }) : null, was: o.fix ? '' : T.stage };
  T.pick = T.mind = null; T.stage = 'open';
  paint();
  if (T.heard.who) { buzz(); tell(`답 보기 ${T.heard.opts.length}개`); }
  if (ai) askReplies();
}
async function askReplies(more) {
  const H = T.heard, signal = newCtl(), n = Math.max(2, store.settings.nopt - (H.id && !more ? 1 : 0)), keep = H.opts.slice(), shown = H.id || more ? keep : [];
  Object.assign(H, { st: 'ask', err: '' });
  paintRoom(false);
  const i = T.items.map(x => x.who !== 'me' && x.t === clip(H.t, 1500)).lastIndexOf(true), c = askCtx(i < 0 ? T.items : T.items.slice(0, i)), q = H.who ? askReply(H.t, c, n, shown) : askFlow(H.t, c, n, H.prev ? H.prev.opts : []);
  const take = (t, done) => {
    if (T.heard !== H) return false;
    const r = parseReply(t, done);
    if (!H.who && r.who) { if (r.who === 'me') { flipMine(H); return false; } H.who = 'you'; buzz(); paint(false); }
    const fresh = uniqSay(r.opts, keep).slice(0, n + 1), m = !H.m && r.m;
    if (m) { H.m = r.m; if (!T.pick) paintWin(); }
    if (keep.length + fresh.length !== H.opts.length) { H.opts = [...keep, ...fresh]; if (H.who) addLines(H.opts, 'reply'); }
    return true;
  };
  try {
    const t = await ask(q, { tier: mainTier(), max: askMax(), signal, onText: x => take(x, false) });
    if (!take(t, true)) return;
    H.st = '';
    if (H.opts.length === keep.length) H.opts = [...H.opts, ...uniqSay(H.bank, H.opts)];      // 읽을 수 없는 답이면 앱에 든 말로
  } catch (e) {
    if (T.heard !== H) return;
    H.opts = [...H.opts, ...uniqSay(H.bank, H.opts)];
    if (e && e.code === 'cancelled') { Object.assign(H, { st: '', who: 'you' }); return; }      // 속마음을 적는 것처럼 다른 것을 묻느라 끊은 것: 돌아오면 앱에 든 답이 있게
    Object.assign(H, { st: 'err', err: (e && e.text) || '답을 만들지 못했어요.', who: 'you' });
  }
  if (!H.who) H.who = 'you';
  tell(`답 보기 ${H.opts.length}개`);
  if (VIEW === 'talk') { if (!T.pick && !T.mind && T.stage === 'open') paint(false); else paintWin(); }
}
// 새로 온 줄만 아래에 붙인다(읽거나 누르려던 줄이 밀리지 않게)
function addLines(opts, k) {
  const box = $('#lines');
  if (VIEW !== 'talk' || !box || T.pick || k === 'reply' && (T.mind || T.stage !== 'open')) return;
  for (const o of opts.slice(box.children.length)) box.append(lineBtn(o, () => pickLine(o, k), 'new'));
}
// 이어 듣기에서 내가 한 말을 상대의 말로 본 것이면 앞의 답 보기로 되돌린다
function flipMine(H) {
  if (T.ctl) T.ctl.abort();
  const x = T.items[T.items.length - 1];
  if (x && x.who === 'you' && x.t === clip(H.t, 1500)) { x.who = 'me'; T.n++; }
  T.heard = H.prev; T.stage = H.was || 'open'; T.pick = null;
  paint();
}

// ── 듣기 ──
function hearPartner() {
  if (T.st === 'hear') { if (T.mic) T.mic.stop(); return; }
  if (earBusy()) { toast(`${kitWord()}이에요. 그동안 ‘상대 말 고르기’를 쓰세요.`, 3500); return; }
  if (!store.seen.hear || !micKind()) { openHearAsk(); return; }
  startHear();
}
// 화면에 보이는 말들: 이어 듣기에서 내 목소리를 가려낼 때 견준다
const shownLines = () => $$('#room .sayt').map(e => e.textContent);
function startHear() {
  const flow = store.settings.flow;
  closeDialog();
  Object.assign(T, { st: 'hear', live: '', wait: '' });
  keepAwake();
  const c = T.mic = hear({ flow, onText: t => { T.live = t; if (T.mic === c) paintLive(); }, onVol: v => paintVol(v), onWait: w => { T.wait = w; paintLive(); },
    onTurn: t => { if (soundsMine(t, shownLines())) { if (T.pick && soundsMine(t, [T.pick.s])) commitPick(); else { pushTalk(T.items, 'me', t); T.n++; } T.live = ''; paintLive(); } else { T.live = ''; partnerSaid(t, { flow: true }); } } });
  paintVol(null);
  paintWin(); paintDock();
  c.done.then(r => {
    if (T.mic !== c) return;
    Object.assign(T, { mic: null, st: '', live: '', wait: '' });
    if (!store.quiet) letSleep();
    if (!flow && r.text) partnerSaid(r.text); else { if (VIEW === 'talk') { paintWin(); paintDock(); } if (r.err === 'own-fail' && VIEW === 'talk') openHearAsk(startHear, r.msg); else if (r.msg) toast(r.msg, 5000); }
  });
}

// ── 속마음 ──
function mindSaid(text) {
  const t = squash(text);
  if (!t) return;
  if (mindDark(t)) { openCare(); return; }
  const e = mindHit(t), exact = !!e && bareKo(e.name) === bareKo(t), ai = aiOn() && !exact;
  if (T.ctl) T.ctl.abort();
  T.pick = null;
  T.mind = { t, e, opts: e && !ai ? e.r.slice() : [], tip: e && !ai ? e.tip || '' : '', near: ai ? [] : e ? [] : mindNear(t), st: '', err: '' };
  paint();
  if (ai) askMinds();
}
async function askMinds() {
  const M = T.mind, signal = newCtl();
  Object.assign(M, { st: 'ask', err: '', opts: [], near: [] });
  paint();
  const take = (t, done) => {
    if (T.mind !== M) return false;
    const r = parseMind(t, done);
    if (r.stop) { T.mind = null; T.ctl.abort(); paint(); openCare(); return false; }
    if (r.opts.length !== M.opts.length) { M.opts = r.opts; if (!$('#lines')) paintRoom(false); else addLines(M.opts, 'mind'); }
    if (r.tip) M.tip = r.tip;
    return true;
  };
  try {
    const t = await ask(askMind(M.t, askCtx()), { tier: mainTier(), max: askMax(), signal, onText: x => take(x, false) });
    if (!take(t, true)) return;
    M.st = '';
    if (!M.opts.length && M.e) { M.opts = M.e.r.slice(); M.tip = M.e.tip || ''; }
  } catch (e) {
    if (T.mind !== M || e && e.code === 'cancelled') return;
    Object.assign(M, { st: 'err', err: (e && e.text) || '바꾸지 못했어요.' }, M.e ? { opts: M.e.r.slice(), tip: M.e.tip || '' } : { near: mindNear(M.t) });
  }
  tell(`건넬 말 ${M.opts.length}개`);
  if (VIEW === 'talk' && !T.pick) paintRoom(false);
}
// ── 여는 말 더 만들기 ──
async function moreOpen(note) {
  if (note !== undefined) T.note = squash(note);
  const X = T.extra = { list: T.extra ? T.extra.list : [], st: 'ask', err: '' }, signal = newCtl(), keep = X.list.slice(), shown = [...linesOf(placeNow(), whoNow(), 'open', { mine: store.mine }), ...keep];
  T.stage = 'open'; T.pick = T.mind = null;
  paint(false);
  const box = $('#room'); box.scrollTop = box.scrollHeight;
  const take = (t, done) => { const r = uniqSay(parseOpen(t, done), shown); if (T.extra === X && keep.length + r.length !== X.list.length) { X.list = [...keep, ...r]; if (VIEW === 'talk' && !T.pick && T.stage === 'open' && !T.heard) paintRoom(false); } };
  try { take(await ask(askOpen(askCtx([]), 4, shown), { tier: mainTier(), max: askMax() * 2, signal, onText: x => take(x, false) }), true); X.st = ''; } catch (e) {
    if (T.extra !== X) return;
    if (e && e.code === 'cancelled') X.st = ''; else Object.assign(X, { st: 'err', err: (e && e.text) || '만들지 못했어요.' });
  }
  if (VIEW === 'talk' && !T.pick && !T.heard && T.stage === 'open') paintRoom(false);
}

// ── 맨 아래 ──
function paintDock() {
  const b = $('#btnHear'), on = T.st === 'hear';
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
  b.replaceChildren(icEl(on ? 'stop' : 'ear', 26), h('span', null, on ? (store.settings.flow ? '그만 듣기' : '다 들었어요') : '상대 말 듣기'));
}
// 인식기를 받는 동안의 띠
function paintKit() {
  const bar = $('#kitBar');
  if (bar) {
    const st = EAR.st, bad = st === 'bad' && EAR.want;
    bar.hidden = !(st === 'load' && EAR.all || bad);
    if (!bar.hidden) bar.replaceChildren(h('span', null, bad ? (/공간/.test(EAR.err) ? '저장 공간이 모자라 다 받지 못했어요.' : '받다가 끊겼어요.') : `${kitWord()}. 그동안 ‘상대 말 고르기’를 쓰세요.`), ...(bad ? [h('button', { class: 'textbtn', type: 'button', onclick: () => kitGet() }, '이어 받기')] : []), h('i', { style: `width:${kitPct()}%` }));
  }
  if (T.st === 'hear') paintLive();
  if (VIEW === 'settings') paintKitSet();
}
function toggleQuiet() {
  store.quiet = !store.quiet; save(); applyLook(); paintWin();
  if (store.quiet) { keepAwake(); toast('어둡고 조용한 화면으로 바꿨어요. 화면이 저절로 꺼지지 않아요.', 3500); } else if (!T.mic) letSleep();
}
