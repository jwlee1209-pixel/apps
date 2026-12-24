// ───────────────────────── 듣기: 상대의 영어, 내 우리말을 글로 ─────────────────────────
// 웹 판은 브라우저 음성 인식(크롬은 소리를 구글 인식 서버로 보내 글로 바꾼다), 아티팩트 판은 Claude 음성 입력
// hear({ lang 'en'·'ko', hold 단추로 끝낼 때까지, onText(지금까지 글), onOpen() }) → { done: Promise<{ text, err, msg }>, stop(), cancel() }
const SR_CLASS = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
const MIC = { h: null, granted: false };   // h 지금 듣는 것, granted 이번에 마이크가 한 번이라도 열렸는지
const srLang = l => (l === 'ko' ? 'ko-KR' : store.settings.accent === 'gb' ? 'en-GB' : 'en-US');
// 듣기 방식: 'dict' Claude 음성 입력, 'sr' 브라우저, '' 없음
function micKind(lang) {
  if (IN_CLAUDE) return CL.dict && !CL.dictOff && !CL.dictBad[lang || 'en'] ? 'dict' : '';
  return SR_CLASS ? 'sr' : '';
}
const MIC_MSG = {
  'not-allowed': '마이크가 꺼져 있어요. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
  'service-not-allowed': '이 브라우저에서 음성 인식을 쓸 수 없어요. 아이폰은 설정 → Siri(받아쓰기)를 켜 주세요.',
  'no-speech': '말소리가 들리지 않았어요. 단추를 누르고 다시 말해 보세요.',
  'audio-capture': '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
  network: '음성 인식 서버에 닿지 않아요. 인터넷 연결을 확인하거나 글로 써 주세요.',
  'language-not-supported': '이 기기에서 이 말의 음성 인식을 쓸 수 없어요. 글로 써 주세요.',
  busy: '마이크를 다른 곳에서 쓰고 있어요. 잠시 뒤 다시 눌러 보세요.',
  not_granted: '음성 입력이 꺼져 있어요. 아티팩트의 권한 메뉴에서 켜 주세요.',
  dismissed: '허락 창이 닫혔어요. 다시 누르면 다시 물어요.',
  unavailable: '이 화면에서는 이 말의 음성 입력을 쓸 수 없어요. 글로 써 주세요.',
  rate_limited: '음성 입력을 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.',
  upstream_error: '음성 입력이 잠시 안 돼요. 다시 눌러 보세요.',
  no_gesture: '마이크 단추를 직접 눌러 주세요.',
  time_limit: '너무 오래 들어서 멈췄어요. 다시 눌러 주세요.',
};
const micMsg = c => MIC_MSG[c] || '알아듣지 못했어요. 다시 눌러 보세요.';
const QUIET = ['', 'aborted', 'stopped', 'viewer_stopped', 'hidden'];   // 알리지 않는 까닭

function hear(o) {
  if (MIC.h) MIC.h.cancel();
  const kind = micKind(o.lang), c = kind === 'dict' ? hearClaude(o) : hearWeb(o);
  MIC.h = c;
  c.done.then(() => { if (MIC.h === c) MIC.h = null; });
  return c;
}
// ── 브라우저 음성 인식
const SIL_MS = 1500, WAIT_MS = 12000;   // 말이 끝났다고 보는 조용한 시간, 말을 기다리는 시간
function hearWeb(o) {
  const cont = !A2ENV.mobile;   // 휴대폰의 연속 인식은 같은 글이 겹쳐 나와, 한 번씩 끊어 듣고 이어 붙인다
  let finals = [], sess = [], rec = null, stopping = 0, over = false, last = 0, opened = 0, err = '', tries = 0, resolve;
  const t0 = Date.now(), done = new Promise(r => { resolve = r; });
  const text = () => joinHeard([...finals, ...sess]);
  const commit = () => { const t = joinHeard(sess); if (t) finals.push(t); sess = []; };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    const t = code === 'aborted' ? '' : text(), c = t ? '' : code || err || 'no-speech';
    resolve({ text: t, err: c, msg: QUIET.includes(c) ? '' : micMsg(c) });
  };
  const start = () => {
    try { rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    const me = rec;
    rec.lang = srLang(o.lang); rec.continuous = cont; rec.interimResults = true; rec.maxAlternatives = 1;
    err = '';
    rec.onstart = () => { if (me !== rec) return; MIC.granted = true; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    rec.onresult = ev => {
      if (me !== rec || over) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = squash(ev.results[i][0] && ev.results[i][0].transcript); if (t || !sess[i]) sess[i] = t; }
      last = Date.now();
      if (o.onText) o.onText(text());
    };
    rec.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    rec.onend = () => {
      if (me !== rec || over) return;
      commit();
      const got = text(), fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network'].includes(err);
      if (stopping || fatal || (!o.hold && got)) { finish(got ? '' : stopping && !fatal ? 'stopped' : err); return; }
      const limit = o.hold ? 300000 : WAIT_MS, from = opened || t0;
      if (tries < (o.hold ? 80 : 3) && Date.now() - from < limit) { tries++; setTimeout(() => { if (!over && !stopping) start(); else finish('stopped'); }, 150); return; }
      finish(err || 'no-speech');
    };
    try { rec.start(); } catch (e) { finish('busy'); }
  };
  const stop = () => { if (over || stopping) return; stopping = Date.now(); try { rec.stop(); } catch (e) { finish('stopped'); } };
  const iv = setInterval(() => {
    const now = Date.now(), t = text();
    if (stopping) { if (now - stopping > 1600) finish('stopped'); return; }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (t && !o.hold && now - last > (cont ? SIL_MS : SIL_MS + 1100)) { stop(); return; }
    if (!t && opened && !o.hold && cont && now - opened > WAIT_MS) { finish('no-speech'); return; }
    if (!opened && now - t0 > 60000) { finish('no-speech'); return; }
    if (now - t0 > (o.hold ? 300000 : 90000)) stop();
  }, 200);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else start();
  return { done, stop, cancel: () => finish('aborted'), hold: !!o.hold };
}
// ── Claude 음성 입력: 누른 그 자리에서만 시작할 수 있다. 말이 1.3초 멈추면 저절로 끝낸다
function hearClaude(o) {
  const d = CL.dict, lang = o.lang || 'en';
  let heard = '', part = '', last = 0, mine = false, over = false, openAt = 0, stopped = false, resolve;
  const offs = [], t0 = Date.now(), done = new Promise(r => { resolve = r; });
  const text = () => squash(heard + ' ' + part);
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv);
    for (const f of offs) try { f(); } catch (e) { /* 무시 */ }
    const t = code === 'aborted' ? '' : text();
    if (!t && code === 'not_granted') CL.dictOff = true;
    if (!t && code === 'unavailable') CL.dictBad[lang] = true;
    const c = t ? '' : code || 'no-speech';
    resolve({ text: t, err: c, msg: QUIET.includes(c) ? '' : micMsg(c) });
  };
  const stop = () => {
    if (over || stopped) return;
    stopped = true;
    Promise.resolve().then(() => d.stop()).catch(() => {}).then(() => setTimeout(() => finish('stopped'), 400));
  };
  const cancel = () => { finish('aborted'); try { if (d.active()) d.stop().catch(() => {}); } catch (e) { /* 무시 */ } };
  offs.push(d.onPartial(e => { part = (e && e.text) || ''; if (part) { last = Date.now(); if (o.onText) o.onText(text()); } }));
  offs.push(d.onFinal(e => { heard += (e && e.text) || ''; part = ''; last = Date.now(); if (o.onText) o.onText(text()); }));
  offs.push(d.onState(e => {
    const st = e && e.state;
    if (st === 'starting' || st === 'listening') mine = true;
    if (st === 'listening' && !openAt) { openAt = Date.now(); MIC.granted = true; if (o.onOpen) o.onOpen(); }
    if (st === 'idle' && mine) finish(e.reason === 'stopped' ? 'stopped' : e.reason || 'upstream_error');
  }));
  const iv = setInterval(() => {
    const now = Date.now();
    if (!openAt) { if (now - t0 > 60000) cancel(); return; }
    if (o.hold) { if (now - openAt > 300000) stop(); return; }
    if (text() ? now - last > 1300 : now - openAt > WAIT_MS) { if (text()) stop(); else { finish('no-speech'); try { d.stop().catch(() => {}); } catch (e) { /* 무시 */ } } }
    else if (now - openAt > 90000) stop();
  }, 150);
  let p;
  try { p = d.start({ language: lang === 'ko' ? 'ko-KR' : srLang('en') }); } catch (e) { p = Promise.reject(e); }
  Promise.resolve(p).catch(e => finish((e && e.code) || 'upstream_error'));
  return { done, stop, cancel, hold: !!o.hold };
}
// 이미 마이크를 허락해 둔 브라우저면 말한 뒤 저절로 이어 들어도 허락 창이 뜨지 않는다
try { if (!IN_CLAUDE && navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'microphone' }).then(s => { if (s.state === 'granted') MIC.granted = true; }).catch(() => {}); } catch (e) { /* 무시 */ }
