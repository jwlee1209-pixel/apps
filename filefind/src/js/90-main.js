// ───────────────────────── 시작 ─────────────────────────
applyTheme();
Pool.init();
setupControls();
setupDrop();
renderRoots();
renderResults();

document.addEventListener('keydown', e => {
  const t = e.target, tag = (t.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
  const dlg = $('#dlg').open;
  if (e.key === '/' && !typing && !dlg && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); $('#q').focus(); $('#q').select(); return; }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !dlg) {
    const k = { KeyC: 'cs', KeyW: 'word', KeyR: 'regex' }[e.code];
    if (k) { e.preventDefault(); setOpt(k, !S.prefs[k]); return; }
  }
  if (e.key === 'F3' && S.V && !dlg) { e.preventDefault(); stepMark(e.shiftKey ? -1 : 1); return; }
  if (e.key === 'Escape' && S.V && !dlg && !$('.menu') && !(t === $('#q') && $('#q').value)) closeViewer(true);
});
// 휴대폰 뒤로 가기: 파일 보기를 닫는다
addEventListener('popstate', () => { if (S.V) { S.V.pushed = false; closeViewer(false); } });
// 다른 창(에디터 따위)에 다녀오면: 다음 찾기 전에 폴더를 다시 읽는다(새로 만든·고친 파일도 찾게)
let blurred = false;
addEventListener('blur', () => { blurred = true; });
addEventListener('focus', () => { if (blurred) { blurred = false; S.staleAt = Date.now(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') S.staleAt = Date.now(); });
// 넓이가 바뀌면(보기 칸 ↔ 전체 화면) 보이는 줄을 다시
addEventListener('resize', debounce(() => { if (S.V && S.V.virtual && S.V.scroller) drawVirtual(S.V, true); }, 120));

(async () => {
  await DB.open();
  await restoreRoots();
  countExts();
  renderChips();
  renderRoots();
  if (S.roots.length) runSearch(false); else renderResults();
})();

// 시험·살펴보기용
window.__ff = { S, Pool, DB, runSearch, stopSearch, openViewer, closeViewer, buildMatcher, sortedHits, resultsCSV, fullPath, addFilesRoot, addHandleRoot, pickFolder, get ver() { return APP_VER; } };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
