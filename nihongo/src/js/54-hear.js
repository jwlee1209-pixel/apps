// ───────────────────────── 실시간 자막: 일본어를 쉬지 않고 받아 적기 ─────────────────────────
// 브라우저 음성 인식(크롬·엣지는 소리를 구글·MS 인식 서버로 보내 글로 바꾼다)을 끝낼 때까지 이어 켠다.
//  · 마이크: 휴대폰·컴퓨터 모두  · 컴퓨터 소리: 크롬·엣지 135부터 화면 공유로 받은 탭·시스템 소리를 바로 넣을 수 있다(그 전 판은 넣은 소리를 못 본 체하고 마이크를 켜므로 아예 내놓지 않는다)
//  · 크롬 139부터는 일본어 꾸러미를 받아 소리를 서버로 보내지 않고 이 컴퓨터 안에서 알아들을 수도 있다(사용자가 켰을 때만. 안 되면 서버로 몰래 바꾸지 않고 알린다)
//  · 컴퓨터 크롬은 1분쯤마다 저절로 끝난다 → 바로 다시 켠다. 안드로이드 크롬은 157부터 말을 쉬어도 이어지고, 그 전 판은 한마디씩 끊어 듣는다
const SR_CLASS = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const DEV = (() => {
  const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  return { ios, android, mobile: ios || android || /Mobile/.test(ua), win: /Windows/.test(ua), chrome: +((/Chrome\/(\d+)/.exec(ua) || [])[1] || 0) };
})();
const HEAR = { quiet: 900000, rest: 60 };   // 이만큼(ms) 아무 말도 안 들리면 끝낸다, 휴대폰이 다시 켤 때 쉬는 시간
const longOk = () => !DEV.mobile || (DEV.android && DEV.chrome >= 157);
const canTab = () => !!SR_CLASS && !DEV.mobile && DEV.chrome >= 135 && !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
const HEAR_MSG = {
  'not-allowed': '마이크가 꺼져 있습니다. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
  'service-not-allowed': '이 브라우저에서는 음성 인식을 쓸 수 없습니다. 컴퓨터와 안드로이드는 크롬으로, 아이폰은 사파리로 열고 설정 → Siri(받아쓰기)를 켜 주세요.',
  'audio-capture': '마이크를 찾지 못했습니다. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
  network: '음성 인식 서버에 닿지 않습니다. 인터넷 연결을 확인해 주세요.',
  'language-not-supported': '이 기기에서는 일본어 음성 인식을 쓸 수 없습니다.',
  busy: '마이크나 음성 인식을 다른 곳에서 쓰고 있습니다. 잠시 뒤 다시 눌러 주세요.',
  idle: '15분 동안 말소리가 없어 듣기를 마쳤습니다.',
  ended: '소리 공유가 끝나 듣기를 마쳤습니다.',
  local: '이 컴퓨터 안에서는 알아듣지 못했습니다. ‘이 컴퓨터 안에서 알아듣기’를 끄고 다시 들어 보세요.',
};
const hearMsg = c => HEAR_MSG[c] || '음성 인식이 멈췄습니다. 다시 눌러 주세요.';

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
// o { track 넣을 소리(없으면 마이크), local 이 컴퓨터 안에서, onLine(문장), onText(아직 말하는 중인 글), onOpen(), onWait(잠깐 못 듣는 까닭, 다시 들리면 '') }
// → { done: Promise<{ err, msg }>, stop() 하던 말까지 받고 끝, cancel() 바로 끝 }
function hearJa(o) {
  const cut = jaCutter(o.onLine), t0 = Date.now(), LONG = longOk(), track = o.track || null;
  let rec = null, over = false, stopping = 0, opened = 0, heard = Date.now(), away = 0, bad = 0, ever = false, startAt = 0, endBy = 0, resolve;
  const done = new Promise(r => { resolve = r; });
  const wait = why => { if (o.onWait) o.onWait(why); };
  const finish = code => {
    if (over) return;
    over = true;
    off();
    document.removeEventListener('visibilitychange', seen);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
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
    if (track && track.readyState !== 'live') { finish('ended'); return; }
    const born = Date.now();
    let me, nf = 0, err = '', got = false;
    try { me = rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    me.lang = 'ja-JP'; me.continuous = LONG; me.interimResults = true; me.maxAlternatives = 1;
    if ('unspokenPunctuation' in me) try { me.unspokenPunctuation = true; } catch (e) { /* 무시 */ }   // 문장 부호를 넣어 주는 인식기면 더 잘 끊는다
    if (o.local) me.processLocally = true;
    me.onstart = () => { if (me !== rec) return; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    me.onresult = ev => {
      if (me !== rec || over) return;
      const now = Date.now(), fin = [], live = [];
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i], t = String((r[0] && r[0].transcript) || '').trim();
        if (t) (LONG && r.isFinal && !live.length ? fin : live).push(t);
        if (!LONG && r.isFinal) endBy = now + 2500;
      }
      if (fin.length || live.length) { got = ever = true; bad = 0; heard = now; wait(''); }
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
    if (track && track.readyState !== 'live') { finish('ended'); return; }
    if (startAt && now >= startAt) start();
    if (cut.tick(now)) o.onText(cut.rest());
    if (rec && (endBy && now > endBy || DEV.ios && ever && now - heard > 8000)) { const r = rec; heard = now; r.onend(); try { r.abort(); } catch (e) { /* 무시 */ } }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (!opened) { if (now - t0 > 60000) finish('busy'); } else if (!away && now - heard > HEAR.quiet) finish('idle');
  }, 150);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else start();
  return { done, stop, cancel: () => finish('aborted') };
}

// ── 컴퓨터에서 나는 소리 받기 ── 고르는 창에서 탭(탭 오디오도 공유)이나 전체 화면(시스템 오디오도 공유, 윈도)을 고른다
// → { track, stream, kind 'browser'·'window'·'monitor' } 또는 { err: 'cancel'·'nosound'·'fail' }
async function grabSound() {
  let ctl = null;
  try { if (window.CaptureController) { ctl = new CaptureController(); ctl.setFocusBehavior('no-focus-change'); } } catch (e) { /* 고른 탭으로 넘어가도 된다 */ }
  const opt = { video: { frameRate: 2 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
    systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' };
  if (ctl) opt.controller = ctl;
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia(opt); } catch (e) { return { err: e && e.name === 'NotAllowedError' ? 'cancel' : 'fail' }; }
  const track = stream.getAudioTracks()[0], v = stream.getVideoTracks()[0];
  let kind = '';
  try { kind = (v && v.getSettings && v.getSettings().displaySurface) || ''; } catch (e) { kind = ''; }
  if (!track) { stream.getTracks().forEach(t => t.stop()); return { err: 'nosound', kind }; }
  return { track, stream, kind };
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
