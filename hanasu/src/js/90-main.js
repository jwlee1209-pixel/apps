// ───────────────────────── 화면 이동·시작 ─────────────────────────
const VIEWS = { home: showHome, run: showRun, units: showUnits, unit: showUnit, pats: showPats, pat: showPat, points: showPoints, hard: showHard, review: showReview, settings: showSettings, rec: showRec };
const AT = { v: 'home', a: null };
function go(v, a = null, { replace = false } = {}) {
  if (!VIEWS[v]) { v = 'home'; a = null; }
  if (sheetOpen) sheetOpen();
  try { history[replace || (AT.v === v && AT.a === a) ? 'replaceState' : 'pushState']({ v, a }, ''); } catch (e) { /* 파일 판 등 */ }
  render(v, a);
}
function render(v, a) { if (AT.v === 'run' && v !== 'run') { countTime(); keepAwake(false); } AT.v = v; AT.a = a; VIEWS[v](a); }
// 뒤로: 열린 창이 있으면 창만 닫고 화면은 그대로
const goBack = () => { if (AT.v !== 'home' && history.length > 1 && history.state && history.state.v !== 'home') history.back(); else go('home', null, { replace: true }); };
window.addEventListener('popstate', e => {
  if (ownPop > 0) { ownPop--; return; }      // 창을 닫으며 우리가 되돌린 것
  if (sheetOpen) { sheetOpen('pop'); return; }
  const s = e.state && VIEWS[e.state.v] ? e.state : { v: 'home', a: null };
  if (s.v === 'run' && !store.ses) render('home', null); else render(s.v, s.a);
});
// 다른 앱에 다녀오면 시간 재기를 끊고, 날이 바뀌었으면 오늘 것을 새로 짠다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (AT.v === 'run') countTime(); return; }
  if (AT.v === 'run') STEP_T = Date.now(); else if (AT.v === 'home' && !sheetOpen && (!store.day || store.day.d !== today())) showHome();
});
applyTheme();
TTS.init();
try { history.replaceState({ v: 'home', a: null }, ''); } catch (e) { /* 무시 */ }
showHome();
initA2hs();
kitCheck().then(() => { if (KIT.st === 'have' && ownOk() && store.settings.eng !== 'web' && store.settings.eng !== 'self') kitLoad(); });      // 받아 두었으면 미리 켜 둔다 → 첫 문장부터 바로 채점
// 시험용
window.__hanasu = { get store() { return store; }, save, go, startRun, startDay, KIT, EAR, TTS, GC, AT, today, todayPlan, showHome, kitLoad, kitErase, kitCheck, kitDrop, testOwn, judgeOf, judgeText, taskOf, SENT_BY, POINTS, PATS, UNITS, pointSteps, hardSents, pieces, earEng, shutMic };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
