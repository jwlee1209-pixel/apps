// ───────────────────────── 화면 이동·시작 ─────────────────────────
let VIEW = '', VIEW_ARG;
const VIEWS = { talk: viewTalk, log: viewLog, settings: viewSettings };
function go(name, push = true, arg) {
  if (!VIEWS[name]) name = 'talk';
  if (VIEW === 'talk' && name !== 'talk') { quitMic(); hush(); }
  closeBig();
  VIEW = name; VIEW_ARG = arg;
  if (push) try { history.pushState({ s: name, a: arg }, ''); } catch (e) { /* 파일 판 등 */ }
  VIEWS[name](arg);
}
// 한 단계 앞으로. 잇달아 두 번 눌리면 앱 밖으로 나가 버리므로, 앞 화면이 뜰 때까지 다음 것은 받지 않는다
let leaving = 0;
function goBack() { if (Date.now() - leaving < 900) return; leaving = Date.now(); history.back(); }
window.addEventListener('popstate', e => {
  leaving = 0;
  if (dialogOpen()) closeDialog();
  go((e.state && e.state.s) || 'talk', false, e.state && e.state.a);
});
// 지금 화면 다시 그리기(Claude 기능이 늦게 켜졌을 때 등). 듣거나 글을 쓰는 중이면 끝난 뒤에
let refreshT = 0;
function refreshView() {
  clearTimeout(refreshT);
  refreshT = setTimeout(() => {
    if (VIEW === 'talk') {
      const a = document.activeElement;
      if (T.mic || (a && a.id === 'mkText')) { refreshView(); return; }
      const side = $('#side');
      if (side) side.dataset.key = '';
      renderAll(); paintKit(); placeSound();
    } else if (VIEW === 'settings') { const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox') { refreshView(); return; } redraw(); }
  }, 150);
}
// 아티팩트: 권한 메뉴를 열고, 닫으면 다시 켤 수 있는지 본다
function managePerm() {
  if (!CL.perm) return;
  Promise.resolve().then(() => CL.perm.manage()).then(() => {
    CL.sampleOff = ''; CL.dictOff = false; CL.dictBad = {};   // 다음에 쓸 때 다시 확인한다
    refreshView();
  }).catch(() => toast('아티팩트 위쪽의 권한 메뉴에서 바꿀 수 있어요.'));
}
// 플랫폼이 소리 단추를 직접 그리는 곳(휴대폰 앱 등)이면 자리를 내준다
function placeSound() {
  const slot = $('#soundSlot');
  if (!slot || !CL.tts || typeof CL.tts.soundButton !== 'function') return;
  slot.hidden = false;
  Promise.resolve().then(() => CL.tts.soundButton(slot)).then(own => { if (!own) slot.hidden = true; }).catch(() => { slot.hidden = true; });
}

// 키보드: 빈칸 상대 말 듣기, 1~9 답 고르기, K 우리말로, Esc 멈추기
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || VIEW !== 'talk' || e.ctrlKey || e.metaKey || e.altKey || dialogOpen()) return;
  const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (e.repeat && !typing) return;                         // 누르고 있어도 한 번만(빈칸을 오래 누르면 듣기가 켜졌다 꺼지기를 되풀이했다)
  if (e.key === 'Escape') {
    if (closeBig()) { e.preventDefault(); return; }
    if (T.flow) { e.preventDefault(); if (!T.flow.ending) hearPartner(false); return; }   // 계속 듣기는 단추를 누른 것과 같게(들은 것을 살리고 답 보기를 낸다)
    if (T.st) { e.preventDefault(); quitMic(); hush(); if (T.make && T.make.kind === 'ko') dropMake(); renderAll(); return; }
    if (T.make) { e.preventDefault(); closeMake(); }
    return;
  }
  if (typing || $('#big')) return;
  if (e.key === ' ' && !(a && a.tagName === 'BUTTON')) { e.preventDefault(); hearPartner(false); return; }
  if (/^[1-9]$/.test(e.key)) { const b = $$('#side .opt[data-i] .say')[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } return; }
  if (/^k$/i.test(e.key) || e.key === 'ㅏ') { e.preventDefault(); hearMine(); }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (lockWant) keepAwake(); } else if (T.flow) save(); else if (T.mic) { quitMic(); if (T.make && T.make.kind === 'ko') dropMake(); if (VIEW === 'talk') renderAll(); } });

// 인터넷이 끊기거나 이어지면 옮기는 쪽이 바뀐다(30-ai.js 의 aiRest). 말하거나 듣는 중이면 그대로 두고, 쉬는 화면만 새로 그린다
// 와이파이에서 데이터로 넘어갈 때처럼 잠깐 끊긴 것은 알리지 않는다
let netWas = netOff(), netT = 0;
for (const ev of ['online', 'offline']) window.addEventListener(ev, () => {
  AI.nap = 0; MIC.koOwn = 0; kitAgain();
  if (VIEW === 'settings') refreshView(); else if (VIEW === 'talk') { paintKit(); kitWarm(); }
  clearTimeout(netT);
  netT = setTimeout(() => {
    if (netOff() === netWas) return;
    netWas = netOff();
    if (VIEW === 'talk' && !IN_CLAUDE && aiHas() && kitGot('ko')) toast(netWas ? '인터넷이 끊겨 이 기기 안에서 통역할게요.' : '인터넷이 이어져 다시 Claude가 옮겨요.', 3500);
  }, 1500);
});
AI.load();
applyLook();
initVoice();
if (store.settings.mt) warmMt();
try { history.replaceState({ s: 'talk' }, ''); } catch (e) { /* 무시 */ }
go('talk', false);
initA2hs();
// claude.ai 아티팩트 안: 화면을 먼저 그리고, Claude 기능은 준비되는 대로 켠다
if (IN_CLAUDE) {
  const use = n => Promise.resolve().then(() => window.claude.use(n)).catch(() => null);
  setTimeout(() => { if (!CL.dictReady || !CL.sampleReady) { CL.dictReady = CL.sampleReady = true; refreshView(); } }, 15000);   // 답이 없으면 없는 것으로 보고, 늦게 오면 그때 켠다
  CL.sampleWait = use('sample').then(x => { CL.sample = typeof x === 'function' ? x : null; CL.sampleReady = true; refreshView(); });
  use('dictation').then(x => { CL.dict = x || null; CL.dictReady = true; refreshView(); });
  use('tts').then(x => { CL.tts = x || null; refreshView(); });
  use('permissions').then(x => { CL.perm = x && typeof x.manage === 'function' ? x : null; refreshView(); });
}
// 아티팩트를 새 판으로 바꿔 화면이 다시 열릴 때: 쓰던 글을 되돌린다(대화와 설정은 이미 저장돼 있다)
if (IN_CLAUDE) try {
  const hot = window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (T.make && T.make.kind !== 'ko' && T.make.text ? { make: { kind: T.make.kind === 'auto' ? 'type' : T.make.kind, text: T.make.text } } : {}));
  if (hot && hot.ready) hot.ready(d => { const m = d && d.make; if (m && m.text && MAKE_HEAD[m.kind] && !T.make && VIEW === 'talk') openMake(m.kind, String(m.text)); });
} catch (e) { /* 없는 화면 */ }
// 시험·디버깅용
window.__talk = { get store() { return store; }, T, CL, AI, GC, MT, MIC, LN, DR, PACE, PLAY, VOX, KIT, KIT_SRC, KITS, JOB, ROOM, HEAP, OWN, KOWN, MTQ, ownSay, kitPack, kitSave, kitGot, netOff, kitCheck, kitLoad, kitDrop, kitRest, mtOwn, save, go, engine, aiOn, aiMode, partnerSaid, runTurn, say, openMake, cur, A2ENV, INST };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
