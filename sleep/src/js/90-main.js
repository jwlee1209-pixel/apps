// ───────────────────────── 화면 이동·시작 ─────────────────────────
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
let VIEW = '', VIEW_ARG;
const VIEWS = { home: viewHome, log: viewLog, listen: viewListen, care: viewCare, settings: viewSettings, morning: viewMorning, setup: viewSetup };
function go(name, push = true, arg) {
  if (!S().ready) name = 'setup';
  if (!VIEWS[name]) name = 'home';
  if (dialogOpen()) closeDialog();
  if (EAR.st && !NT.on && VIEW === 'settings' && name !== 'settings') earEnd();
  if (VIEW === 'listen' && name !== 'listen' && !NT.on) sndStop(0.4);      // 들어 보던 것은 그 화면을 떠나면 끈다
  VIEW = name; VIEW_ARG = arg;
  if (push) try { history.pushState({ s: name, a: arg }, ''); } catch (e) { /* 무시 */ }
  applyLook();
  VIEWS[name](arg);
  window.scrollTo(0, 0);
}
// 한 단계 앞으로. 잇달아 두 번 눌려도 앱 밖으로 나가지 않게 앞 화면이 뜰 때까지 받지 않는다
let leaving = 0;
function goBack() { if (Date.now() - leaving < 900) return; leaving = Date.now(); history.back(); }
window.addEventListener('popstate', e => { leaving = 0; if (NT.on) { try { history.pushState({ s: 'home' }, ''); } catch (x) { /* 무시 */ } if (!['black', 'ring'].includes(NT.view)) nightView('black'); return; } if (dialogOpen()) closeDialog(); go((e.state && e.state.s) || 'home', false, e.state && e.state.a); });
function refreshView() { if (NT.on) return; const y = window.scrollY; VIEWS[VIEW](VIEW_ARG); window.scrollTo(0, y); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !NT.on) { applyLook(); if (VIEW === 'home') refreshView(); } });

(async () => {
  applyLook();
  document.body.append(h('div', { id: 'night', class: 'night', hidden: true, onclick: nightTap }));
  await loadNights();
  try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
  go('home', false);
  initA2hs();
  if (S().ready) setTimeout(() => { audAll(false); sweepClips(); }, 1500);
  setInterval(() => { if (!NT.on && VIEW === 'home' && document.visibilityState === 'visible' && !dialogOpen()) applyLook(); }, 60000);
  window.__ready = true;
})();
// 시험·디버깅용
window.__danjam = { get store() { return store; }, NIGHTS, NT, SND, EAR, AUD, NOISE, DB, go, save, putNight, putClip, clipsOf, sndPlay, sndStop, nightStart, nightEnd, nightView, nightTick, nightTap, earStart, earEnd, earMsg, earKit, kitFile, clipPlay, wavOf, HEAR, sumOf, wakesOf, tellNight, upAt, sweepClips, closeDialog, A2ENV, INST, audHave, makeNoise, get VIEW() { return VIEW; } };
if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:' && document.querySelector('link[rel="manifest"]')) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
