// ───────────────────────── 시작 ─────────────────────────
applyTheme();
TTS.init();
try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
go('home', false);
// 시험·디버깅용
window.__nihongo = { store, save, go, startSession, startPractice, SS, UNITS, WORDS, WORD, SENTS, PARTICLES, KANA_GROUPS, dayNo, planSession, particleQ, buildTiles, conjQ, furiText, chunkJa, parseSent, jaFormOf, kanaSound, TTS, GC, CLIPS, voiceSheet, sayWord, saySent, SUB, KURO, loadKuro, lineModel, setSub, openSample, LV, LOGS, CA, KQ, DF, HEAR, PACK, TR, MT, DEV, TUBES, testEar, tryEar, EAR_WAIT, KIT, KIT_SRC, PIECE, MTQ, CELL, kitCheck, kitLoad, kitDrop, kitErase, kitText, hearEng, ownCan, koEngine, mtOwn, startLive };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
