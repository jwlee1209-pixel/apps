// ───────────────────────── 화면 이동·시작 ─────────────────────────
let VIEW = '';
const VIEWS = { home: viewHome, lesson: renderLesson, day: viewDay, lab: viewLab, mine: viewMine, settings: viewSettings };
function go(name, push = true, arg) {
  if (!VIEWS[name]) name = 'home';
  if (VIEW === 'lesson' && name !== 'lesson' && SS.ses) { addTime(); persistSes(); }
  VIEW = name;
  if (push) try { history.pushState({ s: name, a: arg }, ''); } catch (e) { /* 파일 판 등 */ }
  VIEWS[name](arg);
}
window.addEventListener('popstate', e => {
  const s = (e.state && e.state.s) || 'home';
  go(s === 'lesson' && !SS.ses ? 'home' : s, false, e.state && e.state.a);
});
// 다른 탭·앱으로 갔다 오면 시간 재기를 끊는다
document.addEventListener('visibilitychange', () => { if (document.hidden && VIEW === 'lesson') { addTime(); persistSes(); stopListen(); stopRecord(); } else SS.tick = Date.now(); });
applyTheme();
initTTS();
try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
go('home', false);
// 시험·디버깅용
window.__speak = { get store() { return store; }, save, go, SS, scoreEl, DAYS, FOCUS, CAT, parseMarkup, judge, judgeWord, sentOf, startDay, startFocus, startReview, startMine, nextStep, today, dueIds, speak, PLAY, MIC, GC, VOX };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
