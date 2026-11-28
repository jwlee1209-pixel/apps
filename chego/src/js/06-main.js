// 시작: 저장소 → 설정 → 화면 → AR 가능 여부 → 설치형 앱(서비스 워커·설치 단추)
function initPwa() {
  const web = !!document.querySelector('link[rel="manifest"]');
  if (web && 'serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('서비스 워커:', e));
  }
  let deferred = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    $('#installBox').hidden = false;
  });
  $('#bInstall').onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (e) { /* 닫음 */ }
    deferred = null;
    $('#installBox').hidden = true;
  };
  addEventListener('appinstalled', () => { $('#installBox').hidden = true; toast('앱으로 설치했습니다. 홈 화면에서 여세요'); });
}

(async () => {
  for (const id of ['#ver', '#sVer']) $(id).textContent = 'v' + APP_VERSION;
  await DB.open();
  if (DB.memory()) $('#memWarn').hidden = false;
  try { await loadSettings(); } catch (e) { /* 기본값 */ }
  Photo.init();
  AR.initUi();
  UI.init();
  AR.check().then(r => UI.setArSupport(r.ok, r.why, r.short, r.env));
  initPwa();
  // 시험용 손잡이(화면에는 영향 없음)
  window.__chego = { DB, Geom, SET, UI, AR, Photo, buildCsv, buildBackup, restoreBackup, version: APP_VERSION };
})();
