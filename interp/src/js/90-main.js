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
// 지금 화면 다시 그리기. 듣거나 글을 쓰는 중이면 끝난 뒤에
let refreshT = 0;
function refreshView() {
  clearTimeout(refreshT);
  refreshT = setTimeout(() => {
    if (VIEW === 'talk') {
      const a = document.activeElement;
      if (T.mic || (a && a.id === 'mkText')) { refreshView(); return; }
      const side = $('#side');
      if (side) side.dataset.key = '';
      renderAll(); paintKit();
    } else if (VIEW === 'settings') { const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox') { refreshView(); return; } redraw(); }
  }, 150);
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

// 인터넷이 이어지거나 끊기면: 끊긴 동안 앱 인식기로 듣던 우리말을 다시 브라우저 인식기로, 받다가 멈춘 것은 이어 받는다
for (const ev of ['online', 'offline']) window.addEventListener(ev, () => { AI.nap = 0; MIC.koOwn = 0; kitAgain(); if (VIEW === 'talk') { paintKit(); kitWarm(); } });
AI.load();
applyLook();
initVoice();
if (store.settings.mt) warmMt();
try { history.replaceState({ s: 'talk' }, ''); } catch (e) { /* 무시 */ }
go('talk', false);
initA2hs();
// 흔한 말 사전을 한가할 때 조금씩 풀어 둔다(34-phrase.js 의 phraseWarm)
setTimeout(() => { const jobs = phraseWarm(), idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 3000 }) : f => setTimeout(f, 60), next = () => { const j = jobs.shift(); if (!j) return; try { j(); } catch (e) { return; } idle(next); }; idle(next); }, 700);
// 시험·디버깅용
window.__interp = { get store() { return store; }, T, AI, GC, MT, MIC, LN, DR, PACE, PLAY, VOX, KIT, KIT_SRC, OWN, KOWN, kitCheck, kitLoad, kitDrop, kitRest, mtOwn, save, go, engine, aiOn, aiMode, partnerSaid, runTurn, say, openMake, cur, addLine, sendLine, retryLines, replyTalk, numChips, phrasesOf, readFo, sayText, sayOf, ownSay, sayNow, koToFo, makeFo, kitAgain, outHere, paintKit, KITS, JOB, ROOM, kitSave, kitGet, kitNeed, kitErase, micKind, hear, aiAway, closeDialog, A2ENV, INST };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
