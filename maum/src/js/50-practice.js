// ───────────────────────── 혼자 연습하기 ─────────────────────────
// 정해진 대로: 앱에 든 말로 여는 말 → 상대의 답 → 이어 할 말 → 맺는 말까지 한 바퀴. 인터넷도 키도 필요 없다
// 자유롭게: Claude 가 상대가 되어 받아 준다. 막히면 답 보기를 볼 수 있고, 끝나면 잘한 점과 다음에 해 볼 것을 하나씩 알려 준다
// 내 차례에는 마이크로 말하거나, 소리 내어 말한 뒤 ‘말했어요’를 누른다. 점수는 매기지 않는다
const P = { free: false, turns: [], step: 0, line: null, busy: false, hint: false, coach: null, err: '', mic: null, live: '', ctl: null, mute: false, end: false, src: null };
const pSound = () => hasSynth && !P.mute && store.settings.psound;      // 상대의 말을 소리로 들려줄지
const FREE_MAX = 6;                                        // 자유 연습에서 내가 말하는 차례의 수
const NODS = { new: ['네, 그러네요.', '하하, 그렇죠.', '네, 고맙습니다.'], know: ['네, 그러게요.', '하하, 맞아요.', '고마워요.'], up: ['그래요, 고마워요.', '하하, 그렇네요.', '네, 그래요.'], down: ['네, 감사합니다.', '네, 맞아요.', '하하, 그러게요.'], kin: ['그래, 고맙다.', '하하, 그렇구나.', '그래그래.'], pal: ['응, 그러게.', '하하, 맞아.', '응, 고마워.'] };
const BYES = { new: '네, 들어가세요.', know: '네, 또 봬요.', up: '그래요, 수고해요.', down: '네, 들어가세요.', kin: '그래, 조심히 가라.', pal: '응, 또 보자.' };
function pStart(free, given) {
  pQuit();
  const all = linesOf(placeNow(), whoNow(), 'open', { mine: store.mine }), xs = all.filter(x => x.a), open = Object.assign({}, given || pickAt(xs.length ? xs : all, Math.floor(Math.random() * 99)));
  Object.assign(P, { free, turns: [], step: 0, line: open, busy: false, hint: false, coach: null, err: '', live: '', end: false, src: open });
  pPaint();
}
function pQuit() { if (P.ctl) P.ctl.abort(); P.ctl = null; if (P.mic) P.mic.cancel(); P.mic = null; hushVoice(); }
const viewPractice = given => { pStart(!(given && given.s) && P.free && aiOn(), given && given.s ? given : null); };
function pPaint() {
  if (VIEW !== 'practice') return;
  const w = whoNow(), done = P.end;
  pageOf('practice', '혼자 연습하기',
    h('div', { class: 'prow' }, h('button', { id: 'pPlace', class: 'btn small', type: 'button', onclick: () => { pQuit(); openPracticePlace(); } }, `${placeNow().name}, ${w.name}`, icEl('down', 16)), h('span', { class: 'grow' }), hasSynth ? h('button', { id: 'pSound', class: 'iconbtn', type: 'button', 'aria-label': '상대 목소리', 'aria-pressed': String(pSound()), title: '상대 목소리', onclick: () => { store.settings.psound = !pSound(); P.mute = false; save(); if (!pSound()) hushVoice(); toast(pSound() ? '상대의 말을 소리로 들려 드려요.' : '소리 없이 글로만 보여 드려요.'); pPaint(); }, html: ic(pSound() ? 'sound' : 'mute') }) : null),
    aiOn() ? seg('연습 방식', [[false, '정해진 대로'], [true, '자유롭게']], P.free, v => pStart(v)) : null,
    P.turns.length ? h('div', { class: 'talked', id: 'talked' }, P.turns.map(x => h('p', { class: x.who === 'me' ? 'm' : 'y' }, h('b', null, x.who === 'me' ? '나' : '상대'), x.who === 'me' ? say1(x.t) : h('span', null, x.t)))) : null,
    P.busy ? waitRow('상대가 답하고 있어요') : done ? pEnd() : pTurn(),
    P.err ? failRow(P.err, P.free ? () => pPartner() : null) : null);
  const t = $('#pNow'); if (t && P.turns.length) t.scrollIntoView({ block: 'end' });
}
// 내 차례
function pTurn() {
  const on = !!P.mic, free = P.free && P.turns.length > 0, lead = P.free ? (P.turns.length ? '이번에는 내 차례예요. 떠오르는 대로 답해 보세요.' : '먼저 말을 걸어 보세요. 다르게 말해도 돼요.') : ['소리 내어 말을 걸어 보세요.', '이어서 이렇게 말해 보세요.', '이제 대화를 맺어 보세요.'][P.step];
  return h('section', { class: 'pnow', id: 'pNow' }, h('p', { class: 'muted' }, on ? '듣고 있어요. 말을 마치면 넘어가요.' : lead),
    free ? (P.hint ? h('div', { class: 'lines' }, bankReply(P.turns[P.turns.length - 1].t).opts.map(o => lineBtn(o, () => pSaid(o.s)))) : null) : h('p', { class: 'bigsay' }, say1(P.line.s)),
    on ? h('p', { class: 'plive', id: 'pLive' }, P.live) : null,
    h('div', { class: 'row' }, micKind() || ownCan() ? h('button', { id: 'pMic', type: 'button', class: 'btn primary', onclick: pMic }, icEl(on ? 'stop' : 'mic', 18), on ? '다 말했어요' : '마이크로 말하기') : null,
      free ? btn('pHint', P.hint ? '답 보기 닫기' : '막혔어요. 답 보기', () => { P.hint = !P.hint; pPaint(); }) : btn('pSaid', '말했어요', () => pSaid(P.line.s), micKind() || ownCan() ? '' : 'primary')),
    free ? h('div', { class: 'keyrow' }, h('input', { id: 'pText', type: 'text', maxlength: '200', placeholder: '글로 적어도 돼요', 'aria-label': '내가 할 말', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); pSaid(e.target.value); } } }), btn('pSend', '보내기', () => pSaid($('#pText').value))) : null,
    P.free && P.turns.length > 1 ? h('div', { class: 'foot' }, footBtn('pStop', 'check', '여기서 마치기', pFinish)) : null);
}
function pMic() {
  if (P.mic) { P.mic.stop(); return; }
  if (earBusy()) { toast(`${kitWord()}이에요. 그동안 소리 내어 말하고 ‘말했어요’를 누르세요.`, 3500); return; }
  if (!store.seen.hear || !micKind()) { openHearAsk(pMic); return; }
  hushVoice();
  P.live = ''; P.err = '';
  keepAwake();
  const c = P.mic = hear({ onText: t => { P.live = t; const e = $('#pLive'); if (e) e.textContent = t; }, onVol: () => {} });
  pPaint();
  c.done.then(r => { if (P.mic !== c) return; P.mic = null; if (!store.quiet) letSleep(); if (VIEW !== 'practice') return; if (r.text) pSaid(r.text); else { pPaint(); if (r.err === 'own-fail') openHearAsk(pMic, r.msg); else if (r.msg) toast(r.msg, 5000); } });
}
function pSaid(t) {
  t = squash(t);
  if (!t || P.busy) return;
  if (mindDark(t)) { openCare(); return; }
  P.turns.push({ who: 'me', t }); P.hint = false; P.err = '';
  if (P.free) pPartner(); else pScript();
}
const pWait = ms => new Promise(r => setTimeout(r, ms));
async function pAnswer(t) { P.turns.push({ who: 'you', t }); P.busy = false; pPaint(); if (pSound()) { const r = await speakKo(t); if (r === 'mute' && pSound()) { P.mute = true; toast('이 기기에 우리말 목소리가 없어 글로만 보여 드려요.', 4000); } } }
async function pScript() {
  const w = whoNow(), lv = w.lv, me = P.src;
  P.busy = true; pPaint();
  await pWait(500);
  if (VIEW !== 'practice' || P.src !== me) return;
  if (P.step === 0 && P.line.a) { const x = Math.random() < 0.5 ? P.line.a : P.line.b; P.step = 1; P.line = { s: x[1] }; pAnswer(x[0]); return; }
  if (P.step < 2) { P.step = 2; P.line = pickAt(w.end, Math.floor(Math.random() * w.end.length)); pAnswer(pickAt(NODS[lv], P.turns.length)); return; }
  P.end = true; pAnswer(BYES[lv]);
}
async function pPartner() {
  const w = whoNow(), mine = P.turns.filter(x => x.who === 'me').length, last = mine >= FREE_MAX, src = P.src;
  P.busy = true; P.err = ''; pPaint();
  P.ctl = new AbortController();
  try {
    const t = cleanTalk(await ask(askPartner({ place: placeNow().name, who: w.name, lv: w.lv }, P.turns, last), { tier: mainTier(), max: 400, signal: P.ctl.signal }));
    if (P.src !== src || VIEW !== 'practice') return;
    if (!last) { pAnswer(t); return; }
    P.turns.push({ who: 'you', t }); pPaint();
    if (pSound()) await speakKo(t);
    if (P.src === src) { P.busy = false; pFinish(); }
  } catch (e) { if (P.src !== src || e && e.code === 'cancelled') return; P.busy = false; P.err = (e && e.text) || '상대의 답을 받지 못했어요.'; pPaint(); }
}
async function pFinish() {
  if (P.end) return;
  pQuit();
  const src = P.src;
  P.end = true; P.coach = 'ask'; pPaint();
  P.ctl = new AbortController();
  try { const r = parseCoach(await ask(askCoach({ place: placeNow().name, who: whoNow().name }, P.turns), { tier: mainTier(), max: askMax(), signal: P.ctl.signal })); if (P.src === src) P.coach = r.length ? r : null; } catch (e) { if (P.src === src) P.coach = null; }
  if (P.src === src) pPaint();
}
const COACH = { good: '잘한 점', next: '다음에는', say: '이렇게도' };
function pEnd() {
  return h('section', { class: 'pnow', id: 'pNow' }, h('h2', null, '한 바퀴를 마쳤어요'),
    P.coach === 'ask' ? waitRow('방금 나눈 말을 돌아보고 있어요') : P.coach ? h('div', { class: 'coach' }, P.coach.map(x => h('p', null, h('b', null, COACH[x.k]), x.k === 'say' ? say1(x.t) : x.t))) : h('p', null, '실제로 할 때도 이만큼이면 충분해요. 소리 내어 한 번 더 해 보면 입에 붙어요.'),
    h('div', { class: 'row' }, btn('pAgain', '같은 말로 한 번 더', () => pStart(P.free, P.src), 'primary'), btn('pNext', '다른 말로', () => pStart(P.free)), btn('pLeave', '대화 화면으로', () => go('talk', true))));
}
function openPracticePlace() {
  const pick = (p, w) => { closeDialog(); store.at = { p, w }; save(); T.extra = null; T.rest = {}; pStart(P.free && aiOn()); }, now = whoNow(), all = [...PLACES, ...store.own];
  openSheet('pPlaceSheet', '어디에서 누구와 연습할까요?', all.map(p => h('section', { class: 'group' }, h('h3', null, p.name), h('div', { class: 'chips' }, p.who.map(w => h('button', { type: 'button', class: w === now ? 'on' : '', onclick: () => pick(p.id, w.id) }, w.name))))));
}
