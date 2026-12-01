// ───────────────────────── 시작 ─────────────────────────
applyTheme();
window.addEventListener('popstate', () => {
  // 휴대폰 뒤로 가기: 열린 칸이 있으면 닫고, 아니면 첫 화면으로
  const bg = $('.sheet-bg');
  if (bg) { bg.remove(); try { history.pushState({ s: 'x' }, ''); } catch (e) { /* 무시 */ } return; }
  if (!$('#home')) go('home', false);
});
try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
go('home', false);
// 시험·디버깅용
window.__baduk = { store, go, startGame, getAI, gPos, PROBLEMS, LESSONS, openProblem, openLesson, openReview, newGameSheet, renderGame, GS, PS, LS, RV, ptName, nameToPt, Pos, probWins, winningMoves, PASS };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
