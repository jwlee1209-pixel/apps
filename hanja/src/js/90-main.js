// ───────────────────────── 화면 이동·시작 ─────────────────────────
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
let VIEW = '', VIEW_ARG;
const VIEWS = { home: viewHome, exam: viewExam, dict: viewDict, log: viewLog, settings: viewSettings, setup: viewSetup };
const TABS = [['home', '공부', 'study'], ['exam', '시험', 'exam'], ['dict', '글자', 'book'], ['log', '기록', 'log']];
function setMain(el, tab) {
  $('#main').replaceChildren(el); const nav = $('#tabs'); nav.hidden = !tab; document.body.classList.toggle('tabbed', !!tab);
  if (tab) nav.replaceChildren(...TABS.map(([id, t, i]) => h('button', { type: 'button', id: 'tab_' + id, class: id === tab ? 'on' : '', 'aria-current': id === tab ? 'page' : null, onclick: () => (id === VIEW ? window.scrollTo(0, 0) : go(id)) }, icEl(i, 24), h('span', null, t))));
}
function go(name, push = true, arg) {
  if (S().goal < 0) name = 'setup';
  if (!VIEWS[name]) name = 'home';
  if (dialogOpen()) closeDialog();
  VIEW = name; VIEW_ARG = arg;
  if (push) try { history.pushState({ s: name, a: arg }, ''); } catch (e) { /* 무시 */ }
  applyLook(); VIEWS[name](arg); window.scrollTo(0, 0);
}
// 한 단계 앞으로. 잇달아 두 번 눌려도 앱 밖으로 나가지 않게 앞 화면이 뜰 때까지 받지 않는다
let leaving = 0;
function goBack() { if (Date.now() - leaving < 900) return; leaving = Date.now(); if (history.state && history.state.s && history.length > 1) history.back(); else go('home', false); setTimeout(() => { if (VIEW === 'settings' && Date.now() - leaving > 600 && leaving) { leaving = 0; go('home', false); } }, 700); }
window.addEventListener('popstate', e => {
  leaving = 0;
  // 공부하던 화면에서 ‘뒤로’를 누르면(CloseWatcher 가 없는 브라우저) 그 화면만 닫는다
  const s = $('#stage'); if (s && !s.hidden) { const b = $('#sClose', s); try { history.pushState({ s: VIEW }, ''); } catch (x) { /* 무시 */ } if (dialogOpen()) closeDialog(); else if (b) b.click(); return; }
  if (dialogOpen()) closeDialog(); go((e.state && e.state.s) || 'home', false, e.state && e.state.a);
});
function refreshView() { const y = window.scrollY; VIEWS[VIEW](VIEW_ARG); window.scrollTo(0, y); }
// 날이 바뀌고 돌아오면 할 일을 새로 셈한다
let seenDay = '';
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { if (saveT) saveNow(); return; } applyLook(); const d = dayKey(nowMin()); if (d !== seenDay) { seenDay = d; if (VIEW === 'home' && !dialogOpen() && (!$('#stage') || $('#stage').hidden)) refreshView(); } });
{
  applyLook(); seenDay = dayKey(nowMin());
  try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
  go('home', false); initA2hs();
  window.__ready = true;
}
// 시험·디버깅용
window.__hanja = { get store() { return store; }, set store(x) { store = freshStore(x); }, get RUN() { return RUN; }, get MOCK() { return MOCK; }, get VIEW() { return VIEW; }, go, save, saveNow, loadMock, saveMock, CH, CLIST, WORDS, WMAP, IDIOMS, OPP, SYN, YAK, EXAM, LEVELS, strokesOf, checkInk, findByInk, makeQuiz, quizOfKey, makeMock, planOf, scoreOf, gradeCard, siftKnown, nowMin, startStudy, runQueue, openChar, closeDialog, INST, A2ENV };
if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:' && document.querySelector('link[rel="manifest"]')) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
