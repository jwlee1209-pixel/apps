// ───────────────────────── 실시간 자막: 일본어를 쉬지 않고 받아 적기 ─────────────────────────
// ㉮ 앱 안 인식기(v1.7부터 처음 값, 맨 아래 hearOwn): 앱이 소리를 직접 받아 이 기기 안에서 글로 바꾼다. 받기·켜기는 53-kit.js, 알아듣기는 src/asr/ear-worker.js
// ㉯ 브라우저 음성 인식(앱 안 인식기를 쓸 수 없거나 사용자가 골랐을 때): 크롬·엣지는 소리를 구글·MS 인식 서버로 보내 글로 바꾼다. 끝낼 때까지 이어 켠다.
//  · 컴퓨터 소리: 크롬 135부터 화면 공유로 받은 이 탭(앱 안에서 튼 유튜브)·다른 탭·시스템 소리를 바로 넣을 수 있다(그 전 판은 넣은 소리를 못 본 체하고 마이크를 켜므로 아예 내놓지 않는다)
//  · 마이크: 컴퓨터는 손대지 않은 소리(메아리·잡음 없애기를 끔)를 직접 받아 넣고, 휴대폰은 인식기가 스스로 연다
//  · 안드로이드 크롬은 159까지 듣기를 시작하면 같은 휴대폰에서 나던 소리를 멈추게 한다(인식 서비스가 소리 자리를 가져감). 160부터는 멈추지 않아 제 스피커 소리도 들을 수 있다(크로미움 소스로 확인)
//  · 안드로이드 12부터 크롬은 휴대폰에 든 ‘Google 음성 인식 및 합성’으로 알아듣는다. 거기에 일본어 자료가 없으면 크롬 159까지는 오류도 끝도 알리지 않고 가만히 있는다(160부터 language-not-supported)
//  · 크롬이 아닌 브라우저(엣지 147부터 등)는 인식 서버에 닿지 못해 network 오류만 날 수 있다
//  · 크롬 139부터는 일본어 꾸러미를 받아 소리를 서버로 보내지 않고 이 컴퓨터 안에서 알아들을 수도 있다(사용자가 켰을 때만. 안 되면 서버로 몰래 바꾸지 않고 알린다)
//  · 컴퓨터 크롬은 1분쯤마다 저절로 끝난다 → 바로 다시 켠다. 안드로이드 크롬은 157부터 말을 쉬어도 이어지고, 그 전 판은 한마디씩 끊어 듣는다
const SR_CLASS = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const DEV = (() => {
  const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [], edge = /Edg(?:A|iOS)?\//.test(ua), samsung = /SamsungBrowser\//.test(ua);
  return { ios, android, mobile: ios || android || /Mobile/.test(ua), win: /Windows/.test(ua), chrome: +((/Chrome\/(\d+)/.exec(ua) || [])[1] || 0),
    other: edge || samsung || brands.length > 0 && !brands.some(b => b.brand === 'Google Chrome'), name: edge ? '엣지' : samsung ? '삼성 인터넷' : '' };   // other 구글 크롬이 아닌 크로미움(홈 화면에 설치한 앱은 설치한 브라우저로 열린다)
})();
// 안드로이드에서 이 화면을 크롬으로 여는 주소(크롬이 없으면 스토어)
const chromeUrl = () => (DEV.android && /^https?:$/.test(location.protocol) ? `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome')};end` : '');
const HEAR = { quiet: 900000, rest: 60, stall: 15000, held: 6000 };   // 이만큼(ms) 아무 말도 안 들리면 끝낸다, 휴대폰이 다시 켤 때 쉬는 시간, 소리는 나는데 이만큼 글이 없으면 인식기를 새로 켠다(held 는 다 말했다고 알려야 글이 오는 인터넷에서)
const longOk = () => !DEV.mobile || (DEV.android && DEV.chrome >= 157);
// 무엇으로 알아듣나: 'own' 앱 안 인식기 · 'sr' 브라우저의 음성 인식 · '' 없음
const hearEng = () => (ownOk() && (store.settings.lvEar !== 'web' || !SR_CLASS) ? 'own' : SR_CLASS ? 'sr' : '');
const canTab = () => !DEV.mobile && !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && (hearEng() === 'own' ? DEV.chrome >= 94 : !!SR_CLASS && DEV.chrome >= 135);
const muffles = () => hearEng() !== 'own' && DEV.android && DEV.chrome > 0 && DEV.chrome < 160;   // 듣는 동안 이 휴대폰의 다른 소리를 멈추는 크롬(브라우저 인식기가 소리 자리를 가져간다)
const canTube = () => /^https?:$/.test(location.protocol) && (canTab() || DEV.android && (hearEng() === 'own' || !!SR_CLASS && DEV.chrome >= 160));   // 유튜브는 파일로 연 화면(file:)에는 영상을 내주지 않는다
const HEAR_MSG = {
  'not-allowed': '마이크가 꺼져 있습니다. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
  'service-not-allowed': '이 브라우저에서는 음성 인식을 쓸 수 없습니다. 컴퓨터와 안드로이드는 크롬으로, 아이폰은 사파리로 열고 설정 → Siri(받아쓰기)를 켜 주세요.',
  'audio-capture': '마이크를 찾지 못했습니다. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
  network: '음성 인식 서버에 닿지 않습니다. 인터넷 연결을 확인해 주세요.',
  'language-not-supported': '이 기기에서는 일본어 음성 인식을 쓸 수 없습니다.',
  busy: '마이크나 음성 인식을 다른 곳에서 쓰고 있습니다. 잠시 뒤 다시 눌러 주세요.',
  idle: '15분 동안 말소리가 없어 듣기를 마쳤습니다.',
  ended: '소리 공유가 끝나 듣기를 마쳤습니다.',
  unplug: '마이크가 끊겨 듣기를 마쳤습니다.',
  early: '인식기를 다 받기 전에 멈춰서 자막이 없습니다. 받기는 뒤에서 이어집니다.',
  local: '이 컴퓨터 안에서는 알아듣지 못했습니다. ‘이 컴퓨터 안에서 알아듣기’를 끄고 다시 들어 보세요.',
};
const hearMsg = c => (c === 'language-not-supported' && DEV.android ? '휴대폰에 일본어 음성 인식 자료가 없습니다. ‘알아듣기 시험’을 누르면 넣는 법이 나옵니다.'
  : c === 'not-allowed' && DEV.android ? '마이크가 꺼져 있습니다. 주소창 왼쪽 단추(설치한 앱은 아이콘을 길게 눌러 ‘앱 정보 → 권한’)에서 마이크를 허용해 주세요. 그래도 안 되면 ‘Google 음성 인식 및 합성’ 앱의 마이크 권한도 봐 주세요.'
  : c === 'network' && DEV.other && !DEV.android ? `${DEV.name || '이 브라우저'}에서는 음성 인식 서버에 닿지 못합니다. 크롬으로 열어 주세요.` : HEAR_MSG[c] || '음성 인식이 멈췄습니다. 다시 눌러 주세요.');

// 일본어 꾸러미. st '' 모름·'no' 쓸 수 없음·'need' 받아야 함·'load' 받는 중·'ok'
const PACK = { st: '', watch: new Set() }, PACK_Q = { langs: ['ja-JP'], processLocally: true };
const packNotify = () => { for (const f of [...PACK.watch]) f(); };
async function packCheck() {
  if (PACK.st) return;
  // 구글 크롬에서만 묻는다. 이 기능이 덜 갖춰진 크로미움에서는 묻는 것만으로 화면이 죽는 것을 보았다(시험용 크로미움 159). 그래서 묻다가 죽은 적이 있으면 다시 묻지 않는다
  const brand = ((navigator.userAgentData && navigator.userAgentData.brands) || []).some(b => b.brand === 'Google Chrome');
  if (DEV.mobile || !brand || store.packAsk || !SR_CLASS || typeof SR_CLASS.available !== 'function' || typeof SR_CLASS.install !== 'function' || !('processLocally' in SR_CLASS.prototype)) { PACK.st = 'no'; return; }
  let a = '';
  store.packAsk = true; save();
  try { a = await SR_CLASS.available(PACK_Q); } catch (e) { a = 'unavailable'; }
  delete store.packAsk; save();
  if (!PACK.st) { PACK.st = a === 'available' ? 'ok' : a === 'unavailable' ? 'no' : 'need'; packNotify(); }
}
async function packGet() {   // 누른 그 자리에서 불러야 한다
  if (PACK.st !== 'need') return;
  PACK.st = 'load'; packNotify();
  let ok = false;
  try { ok = await SR_CLASS.install(PACK_Q); } catch (e) { ok = false; }
  PACK.st = ok ? 'ok' : 'need'; packNotify();
  if (!ok) toast('일본어 꾸러미를 받지 못했습니다. 잠시 뒤 다시 켜 보세요.', 4000);
}

// 다른 탭을 보고 있어도 늦어지지 않는 초침(숨은 탭의 setInterval 은 1초~1분으로 늦춰진다). 못 만들면 보통 초침
function ticker(fn, ms) {
  let w = null, alive = true, beat = 0;
  const iv = setInterval(() => { if (alive && Date.now() - beat > ms * 3) fn(); }, ms);
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms | 0})`], { type: 'text/javascript' }));
    w = new Worker(url);
    w.onmessage = () => { beat = Date.now(); if (alive) fn(); };
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { w = null; }
  return () => { alive = false; clearInterval(iv); if (w) w.terminate(); };
}
// 겹쳐 오는 글 잇기(옛 안드로이드는 앞말을 품은 채 새 줄로 준다)
function joinJaHeard(parts) {
  const out = [];
  for (const p of parts) {
    const t = String(p || '').trim(), last = out[out.length - 1];
    if (!t || last && (last === t || last.startsWith(t))) continue;
    if (last && t.startsWith(last)) out[out.length - 1] = t; else out.push(t);
  }
  return out.join('');
}
// o { track 넣을 소리(없으면 마이크), gone 그 소리가 끊겼을 때의 까닭, loud() 마지막으로 소리가 난 때(잴 수 있을 때만), local 이 컴퓨터 안에서,
//     onLine(문장), onText(아직 말하는 중인 글), onOpen(), onEar() 인식기가 마이크를 엶, onSound() 인식기가 소리를 들음, onWait(잠깐 못 듣는 까닭, 다시 들리면 '') }
// → { done: Promise<{ err, msg }>, stop() 하던 말까지 받고 끝, cancel() 바로 끝 }
function hearJa(o) {
  const cut = jaCutter(o.onLine), t0 = Date.now(), LONG = longOk(), track = o.track || null;
  let rec = null, over = false, stopping = 0, opened = 0, heard = Date.now(), away = 0, bad = 0, ever = false, startAt = 0, endBy = 0, bornAt = 0, asked = 0, held = false, resolve;
  const done = new Promise(r => { resolve = r; });
  const wait = why => { if (o.onWait) o.onWait(why); };
  const finish = code => {
    if (over) return;
    over = true;
    off();
    document.removeEventListener('visibilitychange', seen);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = rec.onaudiostart = rec.onsoundstart = rec.onspeechstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    cut.flush();
    resolve({ err: code, msg: ['', 'stopped', 'aborted'].includes(code) ? '' : hearMsg(code) });
  };
  // 저절로 끝난 것은 바로 다시 켜고, 막힌 것(인터넷·다른 앱이 마이크를 씀·너무 잦음)은 늦춰 가며 다시 해 본다
  const again = (err, soon) => {
    if (o.local && ['service-not-allowed', 'language-not-supported', 'network'].includes(err)) { finish('local'); return; }
    if (['service-not-allowed', 'language-not-supported'].includes(err) || !opened && ['not-allowed', 'audio-capture'].includes(err)) { finish(err); return; }
    bad = err && err !== 'no-speech' || soon ? bad + 1 : 0;
    if (bad > (!ever ? 3 : err === 'network' ? 14 : 5)) { finish(err === 'aborted' ? 'busy' : err || 'upstream'); return; }   // 다른 탭이 마이크를 가져가면 aborted
    if (bad > 1) wait(err || 'upstream');
    const ms = bad ? [200, 600, 1500, 3000][bad - 1] || 4000 : DEV.mobile ? HEAR.rest : 0;
    if (ms) startAt = Date.now() + ms; else start();
  };
  const start = () => {
    startAt = 0;
    if (over || stopping) return;
    if (track && track.readyState !== 'live') { finish(o.gone || 'ended'); return; }
    const born = bornAt = Date.now(); asked = 0;
    let me, nf = 0, err = '', got = false;
    try { me = rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    me.lang = 'ja-JP'; me.continuous = LONG; me.interimResults = true; me.maxAlternatives = 1;
    if ('unspokenPunctuation' in me) try { me.unspokenPunctuation = true; } catch (e) { /* 무시 */ }   // 문장 부호를 넣어 주는 인식기면 더 잘 끊는다
    if (o.local) me.processLocally = true;
    me.onstart = () => { if (me !== rec) return; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    me.onaudiostart = () => { if (me === rec && o.onEar) o.onEar(); };
    me.onsoundstart = me.onspeechstart = () => { if (me === rec && o.onSound) o.onSound(); };
    me.onresult = ev => {
      if (me !== rec || over) return;
      const now = Date.now(), fin = [], live = [];
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i], t = String((r[0] && r[0].transcript) || '').trim();
        if (t) (LONG && r.isFinal && !live.length ? fin : live).push(t);
        if (!LONG && r.isFinal) endBy = now + 2500;
      }
      if (fin.length || live.length) { got = ever = true; bad = 0; heard = now; wait(''); if (asked) held = true; }
      for (; nf < fin.length; nf++) cut.final(fin[nf], now);
      if (live.length) cut.live(LONG ? live.join('') : joinJaHeard(live), now);
      o.onText(cut.rest());
    };
    me.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    me.onend = () => {
      if (me !== rec || over) return;
      rec = null; endBy = 0;
      cut.end(Date.now(), !LONG && (!err || err === 'no-speech') ? true : undefined);   // 한마디씩 듣는 휴대폰은 끝난 곳이 곧 쉰 곳이다
      o.onText(cut.rest());
      if (stopping) { finish('stopped'); return; }
      if (DEV.mobile && document.visibilityState !== 'visible') { away = Date.now(); return; }   // 휴대폰은 화면을 벗어나면 끊긴다 → 돌아오면 다시 켠다
      again(err, !got && Date.now() - born < 300);
    };
    try { if (track) me.start(track); else me.start(); } catch (e) { rec = null; again(track ? 'upstream' : 'busy'); }
  };
  const seen = () => {
    if (over || !away || document.visibilityState !== 'visible') return;
    const gone = Date.now() - away;
    away = 0;
    if (gone > HEAR.quiet) finish('idle'); else { heard = Date.now(); startAt = Date.now() + 200; }
  };
  document.addEventListener('visibilitychange', seen);
  const stop = () => {
    if (over || stopping) return;
    stopping = Date.now(); startAt = 0;
    if (!rec) { finish('stopped'); return; }
    try { rec.stop(); } catch (e) { finish('stopped'); }
  };
  const off = ticker(() => {
    if (over) return;
    const now = Date.now();
    if (stopping) { if (now - stopping > 1600) finish('stopped'); return; }
    if (track && track.readyState !== 'live') { finish(o.gone || 'ended'); return; }
    if (startAt && now >= startAt) start();
    if (cut.tick(now)) o.onText(cut.rest());
    if (rec && (endBy && now > endBy || DEV.ios && ever && now - heard > 8000)) { const r = rec; heard = now; r.onend(); try { r.abort(); } catch (e) { /* 무시 */ } }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (rec && asked) { if (now - asked > 3000) { const r = rec; r.onend(); try { r.abort(); } catch (e) { /* 무시 */ } } }   // 알려도 답이 없으면 버리고 새로 켠다
    else if (rec && opened && o.loud && now - Math.max(heard, bornAt) > (held ? HEAR.held : HEAR.stall) && now - o.loud() < 2500) { asked = now; try { rec.stop(); } catch (e) { asked = 1; } }   // 소리는 나는데 글이 뚝 끊긴 인식기: 다 말했다고 알려 모아 둔 답을 받고(소리를 모아 두었다 보내는 인터넷) 새로 켠다
    if (!opened) { if (now - t0 > 60000) finish('busy'); } else if (!away && now - heard > HEAR.quiet) finish('idle');
  }, 150);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else start();
  return { done, stop, cancel: () => finish('aborted') };
}

// ── 컴퓨터에서 나는 소리 받기 ── 고르는 창에서 탭(탭 오디오도 공유)이나 전체 화면(시스템 오디오도 공유, 윈도)을 고른다
// self 이면 이 탭(앱 안에서 튼 영상)의 소리. 고를 것 없이 ‘허용’만 누르는 작은 창이 뜨고 ‘탭 오디오도 허용’은 처음부터 켜져 있다
// → { track, stream, kind 'browser'·'window'·'monitor' } 또는 { err: 'cancel'·'nosound'·'fail' }
async function grabSound(self) {
  let ctl = null;
  try { if (!self && window.CaptureController) { ctl = new CaptureController(); ctl.setFocusBehavior('no-focus-change'); } } catch (e) { /* 고른 탭으로 넘어가도 된다 */ }
  const opt = Object.assign({ video: { frameRate: 2 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false } },
    self ? { preferCurrentTab: true, selfBrowserSurface: 'include' } : { systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' });
  if (ctl) opt.controller = ctl;
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia(opt); } catch (e) { return { err: e && e.name === 'NotAllowedError' ? 'cancel' : 'fail' }; }
  const track = stream.getAudioTracks()[0], v = stream.getVideoTracks()[0];
  let kind = '';
  try { kind = (v && v.getSettings && v.getSettings().displaySurface) || ''; } catch (e) { kind = ''; }
  if (!track) { stream.getTracks().forEach(t => t.stop()); return { err: 'nosound', kind }; }
  return { track, stream, kind };
}
// 마이크: 통화용 메아리 없애기를 끈다(켜 두면 스피커에서 나는 뉴스를 메아리로 알고 지운다). 브라우저 인식기에 줄 때만 작은 소리를 키운다(앱 안 인식기는 스스로 크기를 맞춘다)
// → { track, stream, kind 'mic' } 또는 { err: 'not-allowed'·'audio-capture'·'fail'(인식기가 여는 보통 마이크로 듣는다) }
async function grabMic() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false }, hearEng() === 'own' ? { autoGainControl: false, channelCount: 1 } : { autoGainControl: true }) });
    return { track: stream.getAudioTracks()[0], stream, kind: 'mic' };
  } catch (e) { const n = e && e.name; return { err: n === 'NotAllowedError' ? 'not-allowed' : n === 'NotFoundError' || n === 'NotReadableError' ? 'audio-capture' : 'fail' }; }
}
// 들어오는 소리의 크기(dB, 0 이 가장 큼). 소리를 내보내지는 않는다. 잴 수 없으면 null
function gauge(track) {
  let ac = null;
  try {
    ac = new AudioContext();
    const src = ac.createMediaStreamSource(new MediaStream([track])), an = ac.createAnalyser(), buf = new Float32Array(2048);
    an.fftSize = 2048; src.connect(an);
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return {
      db() { if (ac.state !== 'running') return null; an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; return 10 * Math.log10(sum / buf.length + 1e-12); },
      stop() { src.disconnect(); ac.close().catch(() => {}); },
    };
  } catch (e) { if (ac) ac.close().catch(() => {}); return null; }
}
// ── 알아듣기 시험 ── 앱에 든 일본어 두 문장을 인식기에 바로 넣어 본다. 마이크도 탭도 거치지 않으므로, 되면 인식은 멀쩡한 것이다
// 말하는 동안 글이 오지 않으면 다 말했다고 알리고 조금 더 기다린다: 그제야 글이 오면(late) 인식은 되는데 중간에서 소리를 모아 두었다 보내는 인터넷(회사 보안 장비 등)이다
// → { ok, text 돌아온 글, late, snd 인식기가 소리를 들었는지, err 'network'… ·'timeout', ms }
async function testEar(local) {
  const t0 = Date.now(), ac = new AudioContext(), out = ac.createMediaStreamDestination(), track = out.stream.getAudioTracks()[0];
  let buf;
  try { if (ac.state === 'suspended') await ac.resume(); buf = await ac.decodeAudioData(Uint8Array.from(atob(TEST_CLIP.b64), c => c.charCodeAt(0)).buffer); } catch (e) { ac.close().catch(() => {}); return { ok: false, text: '', late: false, snd: false, err: 'clip', ms: 0 }; }
  const hush0 = ac.createConstantSource(); hush0.offset.value = 0; hush0.connect(out); hush0.start();   // 이어진 것이 없으면 트랙에 소리가 흐르지 않고, 크롬은 소리가 흘러야 인식을 시작한다(시작했다는 신호도 그때 온다)
  return new Promise(resolve => {
    let text = '', err = '', over = false, played = 0, late = false, snd = false, rec = null;
    const good = () => TEST_CLIP.keys.filter(k => text.includes(k)).length >= 2;
    const end = () => {
      if (over) return;
      over = true; clearInterval(iv);
      if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = rec.onaudiostart = rec.onsoundstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
      track.stop(); ac.close().catch(() => {});
      resolve({ ok: good(), text, late: late && !!text, snd, err: text ? '' : err || 'timeout', ms: Date.now() - t0 });
    };
    const play = () => { if (played || over) return; played = Date.now(); const s = ac.createBufferSource(); s.buffer = buf; s.connect(out); s.start(ac.currentTime + 0.2); };
    const iv = setInterval(() => {
      const n = Date.now(), done = played && n - played > buf.duration * 1000 + 2500;
      if (n - t0 > 24000 || done && text && !late) end(); else if (done && !late) { late = true; try { rec.stop(); } catch (e) { end(); } }
    }, 200);
    try {
      rec = new SR_CLASS();
      rec.lang = 'ja-JP'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      if (local) rec.processLocally = true;
      rec.onstart = () => setTimeout(play, 400);
      rec.onaudiostart = play;
      rec.onsoundstart = () => { snd = true; };
      rec.onresult = ev => { text = [...ev.results].map(r => (r[0] && r[0].transcript) || '').join(''); if (good() && text.includes(TEST_CLIP.keys[TEST_CLIP.keys.length - 1])) setTimeout(end, 700); };
      rec.onerror = ev => { err = (ev && ev.error) || 'error'; };
      rec.onend = end;
      rec.start(track);
    } catch (e) { err = 'service-not-allowed'; end(); }
  });
}
// 휴대폰은 소리를 넣어 볼 수 없으니 그 말로 한마디 해 보게 한다 → { text 들은 글, err, ear 마이크를 열었는지, snd 소리를 들었는지 }
const EAR_WAIT = { ms: 9000, stop: null };   // stop 하던 시험 그만두기
function tryEar(lang) {
  return new Promise(resolve => {
    let r = null, text = '', err = '', ear = false, snd = false, over = false;
    const end = () => {
      if (over) return;
      over = true; clearTimeout(tm); EAR_WAIT.stop = null;
      if (r) { r.onresult = r.onerror = r.onend = r.onaudiostart = r.onsoundstart = null; try { r.abort(); } catch (e) { /* 무시 */ } }
      resolve({ text, err, ear, snd });
    };
    const tm = setTimeout(end, EAR_WAIT.ms);
    EAR_WAIT.stop = end;
    try {
      r = new SR_CLASS();
      r.lang = lang; r.continuous = false; r.interimResults = true; r.maxAlternatives = 1;
      r.onaudiostart = () => { ear = true; };
      r.onsoundstart = () => { snd = true; };
      r.onresult = ev => { const a = [...ev.results]; text = a.map(x => (x[0] && x[0].transcript) || '').join('').trim(); if (text && a[a.length - 1].isFinal) setTimeout(end, 150); };
      r.onerror = ev => { err = (ev && ev.error) || 'error'; };
      r.onend = end;
      r.start();
    } catch (e) { err = 'service-not-allowed'; end(); }
  });
}
// 듣는 동안 화면이 꺼지지 않게(쓸 수 있는 브라우저에서)
const AWAKE = { want: false, lock: null };
async function keepAwake(on) {
  AWAKE.want = on;
  if (!on) { const l = AWAKE.lock; AWAKE.lock = null; if (l) l.release().catch(() => {}); return; }
  if (AWAKE.lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!AWAKE.want) { l.release().catch(() => {}); return; }
    AWAKE.lock = l; l.addEventListener('release', () => { if (AWAKE.lock === l) AWAKE.lock = null; });
  } catch (e) { AWAKE.lock = null; }
}
document.addEventListener('visibilitychange', () => { if (AWAKE.want && document.visibilityState === 'visible') keepAwake(true); });

// ── 앱 안 인식기로 듣기 ── 소리를 그대로 일꾼에게 흘려보낸다. 인식기를 받거나 켜는 동안의 소리도 일꾼이 담아 두었다가 몰아서 적는다(말하는 것보다 몇 배 빠르다)
// o 는 hearJa 와 같다(track 은 꼭 있어야 한다). 켜지 못하거나 도중에 죽으면 { err: 'own' } 으로 끝난다 → 부른 쪽이 브라우저 인식기로 잇는다
let ownGen = 0;
async function pcmInto(cx) {                            // 소리 받는 토막 싣기. 파일로 연 판에서는 blob 주소를 못 싣는다 → data 주소로
  const u = URL.createObjectURL(new Blob([KIT_SRC.pcm], { type: 'text/javascript' }));
  try { await cx.audioWorklet.addModule(u); } catch (e) { await cx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(KIT_SRC.pcm)); }
  URL.revokeObjectURL(u);
}
function hearOwn(o) {
  const K = KIT.ear, gen = ++ownGen, t0 = Date.now(), st = new MediaStream([o.track]);
  let ctx = null, src = null, node = null, base = 0, lag = 0, rtf = 0, heard = t0, fresh = t0, talk = false, over = false, stopping = 0, how = 'stopped', resolve = null;   // base 소리를 받기 시작한 때, talk 말이 이어지는 중인지(그동안은 줄을 서둘러 끊지 않는다)
  const done = new Promise(r => { resolve = r; }), cut = jaCutter(x => o.onLine(Object.assign({}, x, { ja: numJa(x.ja) })), needOwn), text = () => o.onText(numJa(cut.rest()));
  const shut = () => { try { if (src) src.disconnect(); if (node) node.disconnect(); } catch (e) { /* 무시 */ } if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); };
  const wake = () => { if (!over && !stopping && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') ctx.resume().catch(() => {}); };   // 전화를 받거나 화면을 벗어났다 오면 소리 장치가 멎어 있기도 하다
  const finish = code => {
    if (over) return;
    over = true; off(); shut();
    document.removeEventListener('visibilitychange', wake);
    if (K.hear === hear) K.hear = null;
    if (K.w) K.w.postMessage({ drop: gen });
    cut.flush(); o.onText(''); kitRest();
    resolve({ err: code, msg: ['', 'stopped', 'aborted', 'own'].includes(code) ? '' : hearMsg(code) });
  };
  const hear = m => {
    if (over) return;
    if (m.fail) { K.err = m.fail; kitDrop('ear'); K.st = 'bad'; finish('own'); return; }
    if (m.gen !== gen) return;
    if (m.over) { finish(how); return; }
    const now = fresh = Date.now();
    talk = !!m.on;
    if (!m.w) return;
    const { s, at } = penJa(m.w), tm = at.map(t => base + t * 1000);
    lag = m.lag; rtf = m.rtf;
    if (s) heard = now;
    if (m.fin) { if (s) cut.final(s, now, m.rest, tm); else cut.drop(); } else if (s) cut.live(s, now, tm);
    text();
  };
  // 소리는 그만 받고, 받아 둔 소리는 끝까지 적는다
  const stop = code => {
    if (over || stopping) return;
    stopping = Date.now(); how = code || 'stopped'; shut();
    if (K.st === 'ok' && K.w && base) K.w.postMessage({ end: gen }); else finish(how === 'stopped' && K.p ? 'early' : how);
  };
  document.addEventListener('visibilitychange', wake);
  const off = ticker(() => {
    if (over) return;
    const now = Date.now();
    if (stopping) { if (now - stopping > (lag + 12) * Math.max(rtf, 0.1) * 1500 + 2500 && now - fresh > 4000) finish(how); return; }
    if (o.track.readyState !== 'live') { stop(o.gone || 'ended'); return; }
    if (!talk && cut.tick(now)) text();
    if (!base && now - t0 > 60000) finish('busy');
    if (K.st === 'ok' && now - heard > HEAR.quiet) finish('idle');
  }, 150);
  try { ctx = new AC({ sampleRate: 16000, latencyHint: 'playback' }); } catch (e) { ctx = new AC(); }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  (async () => {
    try {
      await pcmInto(ctx);
      try { src = ctx.createMediaStreamSource(st); } catch (e) { ctx.close().catch(() => {}); ctx = new AC(); await pcmInto(ctx); src = ctx.createMediaStreamSource(st); }   // 표본율이 다르면 못 잇는 브라우저(파이어폭스): 일꾼이 맞춘다
      if (over || stopping) { shut(); return; }
      node = new AudioWorkletNode(ctx, 'nihongo-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const ch = new MessageChannel();
      K.hear = hear;
      kitWorker('ear').postMessage({ open: { gen, rate: ctx.sampleRate, port: ch.port1 } }, [ch.port1]);
      node.port.postMessage(ch.port2, [ch.port2]);
      src.connect(node); node.connect(ctx.destination);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      base = Date.now(); o.onOpen();
    } catch (e) { K.err = String((e && e.message) || e); finish('own'); return; }
    if (!(await kitLoad('ear'))) { finish('own'); return; }
    heard = Date.now();
    if (!over && wantOwnKo() && !(KIT.ko.miss && cellNow())) kitLoad('ko');      // 휴대폰 데이터로는 번역기까지 받지 않는다(무료 번역 서버로)
  })();
  return { done, own: true, stop: () => stop(), cancel: () => finish('aborted'), lag: () => lag, rtf: () => rtf };
}
