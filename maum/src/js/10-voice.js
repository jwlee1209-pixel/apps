// ───────────────────────── 연습 상대의 목소리(기기 목소리) ─────────────────────────
// 소리는 연습할 때만 난다. 대화를 돕는 화면(40-talk.js)에서는 어떤 소리도 내지 않는다
const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
const VOX = { list: [], gen: 0, on: false };
const netOff = () => navigator.onLine === false;
// 우리말 목소리의 차례: 사람 목소리에 가까운 것(자연·신경망·구글)이 먼저, 인터넷이 없으면 기기 안의 것만
const voxRank = v => (/natural|neural|enhanced|premium|online/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : /yuna|sora|heami|sunhi|injoon|suna/i.test(v.name) ? 2 : 3);
function loadVoices() {
  if (!hasSynth) return;
  try { const all = speechSynthesis.getVoices().filter(v => /^ko([-_]|$)/i.test(v.lang)), near = all.filter(v => v.localService !== false); VOX.list = (netOff() && near.length ? near : all).sort((a, b) => voxRank(a) - voxRank(b)); } catch (e) { VOX.list = []; }
}
const koVoice = () => VOX.list.find(v => v.voiceURI === store.settings.dvoice) || VOX.list[0] || null;
const voiceName = v => String(v.name).replace(/^Microsoft\s+|\s*\(.*?\)|\s*-\s*Korean.*$/gi, '').replace(/^Google.*/i, '구글').trim() || v.name;
function hushVoice() { VOX.gen++; VOX.on = false; if (hasSynth) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ } }
// 한마디 말하기 → 'ok' 끝까지 · 'cut' 다른 일로 멈춤 · 'mute' 소리를 못 냄
function speakKo(text) {
  hushVoice();
  const my = VOX.gen;
  if (!hasSynth) return Promise.resolve('mute');
  if (!VOX.list.length) loadVoices();
  VOX.on = true;
  return new Promise(res => {
    let done = false;
    const fin = r => { if (done) return; done = true; clearTimeout(t); if (my === VOX.gen) VOX.on = false; res(my === VOX.gen ? r : 'cut'); }, t = setTimeout(() => fin('ok'), 4000 + text.length * 190);      // 끝났다는 신호가 안 오는 기기가 있다
    const u = new SpeechSynthesisUtterance(text), v = koVoice();
    if (v) u.voice = v;
    u.lang = 'ko-KR'; u.rate = 1;
    u.onend = () => fin('ok'); u.onerror = () => fin('mute');
    setTimeout(() => { if (my !== VOX.gen) { fin('cut'); return; } try { speechSynthesis.speak(u); } catch (e) { fin('mute'); } }, 40);
  });
}
function initVoice() {
  if (!hasSynth) return;
  loadVoices();
  for (const ev of ['online', 'offline']) window.addEventListener(ev, loadVoices);
  try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) { speechSynthesis.onvoiceschanged = loadVoices; }
}
