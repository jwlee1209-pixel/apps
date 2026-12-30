// ───────────────────────── 화면 이동·시작 ─────────────────────────
let VIEW = '', VIEW_ARG;
const VIEWS = { talk: viewTalk, practice: viewPractice, notes: viewNotes, kept: viewKept, intro: viewIntro, facts: viewFacts, settings: viewSettings };
function go(name, push = true, arg) {
  if (!VIEWS[name]) name = 'talk';
  if (VIEW === 'talk' && name !== 'talk') quitMic();
  if (VIEW === 'practice') pQuit();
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
// 키보드: 빈칸 상대 말 듣기, 1~9 말 고르기, Esc 뒤로
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || VIEW !== 'talk' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || dialogOpen()) return;
  const a = document.activeElement;
  if (e.key === 'Escape') { if (closeBig()) e.preventDefault(); else if (T.st === 'hear') { e.preventDefault(); hearPartner(); } else if (T.pick) { e.preventDefault(); unpick(); } return; }
  if ($('#big')) return;
  if (e.key === ' ' && !(a && /^(BUTTON|A)$/.test(a.tagName))) { e.preventDefault(); hearPartner(); return; }
  if (/^[1-9]$/.test(e.key)) { const b = $$('#room .ln')[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (lockWant) keepAwake(); return; }
  if (!store.settings.flow && MIC.h) quitMic();            // 한마디 듣기는 화면을 벗어나면 그만둔다(이어 듣기는 20-mic.js·24-own.js 가 스스로 놓고 다시 잡는다)
});
AI.load();
applyLook();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook); } catch (e) { /* 옛 브라우저 */ }
initVoice();
if (store.quiet) keepAwake();
try { history.replaceState({ s: 'talk' }, ''); } catch (e) { /* 무시 */ }
go('talk', false);
initA2hs();
// 시험·디버깅용
window.__maum = { KIT_SRC, OWN, get store() { return store; }, get view() { return VIEW; }, T, P, AI, MIC, EAR, VOX, INST, A2ENV, go, save, aiOn, micKind, partnerSaid, mindSaid, pickLine, setPlace, setWho, newTalk, kitCheck, kitGet, kitLoad, kitErase, openInstall, closeDialog, ownCan };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
