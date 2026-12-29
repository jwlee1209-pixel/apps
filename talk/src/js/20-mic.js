// ───────────────────────── 듣기: 상대의 영어, 내 우리말을 글로 ─────────────────────────
// 웹 판에서 상대의 영어는 앱 인식기(24-own.js, 이 기기 안)가 맡고, 아직 받지 않았거나 안 되면 브라우저 음성 인식(크롬은 소리를 구글 인식 서버로 보내 글로 바꾼다). 내 우리말은 브라우저 음성 인식이 먼저이고, 인터넷이 없어 안 되면 앱의 우리말 인식기(24-own.js 의 hearKo). 아티팩트 판은 Claude 음성 입력
// 한마디씩: hear({ lang 'en'·'ko', onText(지금까지 글), onOpen(), auto() }) → { done: Promise<{ text, err, msg }>, stop(), cancel() } — 말이 멈추면 저절로 끝난다
//   auto() 가 참이면(자동 말하기) 끝난 글이 바로 영어로 나간다: 말이 덜 끝나 보이면(koOpen) 더 기다리고, 조용한 시간은 글이 마지막으로 바뀐 때부터 센다(같은 글을 굳혀 다시 보내느라 늦어지지 않게)
// 계속 듣기: hear({ lang, flow: true, onLine(문장이 된 글, 도중에 끊었는지), onText(아직 말하는 중인 글), onWait(잠깐 못 듣는 까닭, 다시 들리면 ''), quiet 이만큼 조용하면 끝, split }) — stop()·cancel() 할 때까지
const SR_CLASS = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
const MIC = { h: null, granted: false, quiet: 600000, freeAt: 0, koOwn: 0, mute: 0, muteAt: 0, held: new Set() };   // h 지금 듣는 것, granted 이번에 마이크가 한 번이라도 열렸는지, quiet 계속 듣기를 끝낼 만큼 조용한 시간, freeAt 앱 인식기가 놓은 마이크를 브라우저 인식기가 잡을 수 있는 때, koOwn 브라우저 인식기가 서버에 닿지 못해 이때까지는 우리말도 앱 인식기로, mute 브라우저 인식기가 잇달아 한 소리도 듣지 못한 횟수·muteAt 그 마지막 때, held 마이크를 쥐고 있는 앱 인식기의 듣기들
const srLang = l => (l === 'ko' ? 'ko-KR' : store.settings.accent === 'gb' ? 'en-GB' : 'en-US');
// 듣기 방식: 'dict' Claude 음성 입력, 'own' 앱 인식기(영어만), 'sr' 브라우저, '' 없음
function micKind(lang) {
  if (IN_CLAUDE) return CL.dict && !CL.dictOff && !CL.dictBad[lang || 'en'] ? 'dict' : '';
  if (lang === 'ko') return myReady() && (!SR_CLASS || store.settings.mine === 'own' || Date.now() < MIC.koOwn || MIC.mute > 1 && Date.now() - MIC.muteAt < 600000) ? 'own' : SR_CLASS ? 'sr' : '';
  if (ownReady()) return 'own';
  return SR_CLASS ? 'sr' : ownOk() ? 'own' : '';
}
const MIC_MSG = {
  'not-allowed': '마이크가 꺼져 있어요. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
  'service-not-allowed': '이 브라우저에서 음성 인식을 쓸 수 없어요. 아이폰은 설정 → Siri(받아쓰기)를 켜 주세요.',
  'no-speech': '말소리가 들리지 않았어요. 단추를 누르고 다시 말해 보세요.',
  'no-sound': '말소리가 전혀 들어오지 않았어요. 다른 통역 앱이나 녹음 앱이 마이크를 쓰고 있으면 닫고, 단추를 눌러 다시 말해 보세요.',
  'audio-capture': '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
  network: '음성 인식 서버에 닿지 않아요. 인터넷 연결을 확인하거나 글로 써 주세요.',
  'no-net': '인터넷이 없어 우리말을 알아듣지 못했어요. 인터넷이 될 때 설정의 ‘인터넷 없이 쓰기’에서 우리말 인식기를 받아 두거나, 글로 써 주세요.',
  'language-not-supported': '이 기기에서 이 말의 음성 인식을 쓸 수 없어요. 글로 써 주세요.',
  busy: '마이크를 다른 곳에서 쓰고 있어요. 잠시 뒤 다시 눌러 보세요.',
  not_granted: '음성 입력이 꺼져 있어요. 아티팩트의 권한 메뉴에서 켜 주세요.',
  dismissed: '허락 창이 닫혔어요. 다시 누르면 다시 물어요.',
  unavailable: '이 화면에서는 이 말의 음성 입력을 쓸 수 없어요. 글로 써 주세요.',
  rate_limited: '음성 입력을 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.',
  upstream_error: '음성 입력이 잠시 안 돼요. 다시 눌러 보세요.',
  no_gesture: '마이크 단추를 직접 눌러 주세요.',
  time_limit: '너무 오래 들어서 멈췄어요. 다시 눌러 주세요.',
  idle: '오랫동안 말소리가 없어 듣기를 멈췄어요.',
  'own-fail': '앱 인식기를 받거나 켜지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
};
// 설치한 앱에는 주소창이 없다: 마이크 허락은 크롬에서 같은 주소를 열어 바꾼다
const micMsg = c => (c === 'not-allowed' && isStandalone() && !A2ENV.ios ? '마이크가 꺼져 있어요. 크롬에서 이 앱의 주소를 열고, 주소창 왼쪽 단추에서 마이크를 ‘허용’으로 바꿔 주세요.' : '') || MIC_MSG[c] || '알아듣지 못했어요. 다시 눌러 보세요.';
const QUIET = ['', 'aborted', 'stopped', 'viewer_stopped', 'hidden'];   // 알리지 않는 까닭

// 통역 앱끼리 마이크 넘겨주기(휴대폰): 같은 브라우저에 열어 둔 통역 앱 가운데 나중에 듣기 시작한 것이 쓴다. 화면을 벗어난 앱은 스스로 놓지만(24-own.js 의 flowOwn), 화면을 나눠 쓰면 둘 다 보이므로 서로 알린다. 통로 이름과 꼴은 통역 앱 여덟이 같다
const MIC_LINE = (() => { try { return A2ENV.mobile && !IN_CLAUDE ? new BroadcastChannel('interp-mic') : null; } catch (e) { return null; } })();
if (MIC_LINE) MIC_LINE.onmessage = e => {
  const m = e.data || {};
  if (m.gave) { MIC.freeAt = Math.max(MIC.freeAt, Date.now() + 250); return; }
  if (!m.take || !T.mic || document.visibilityState !== 'visible' && !MIC.held.size) return;      // 화면을 벗어나 이미 놓았으면 그대로 둔다(돌아오면 이어서 듣는다)
  quitMic();
  if (T.make && T.make.kind === 'ko') dropMake();
  if (VIEW === 'talk') renderAll();
  MIC_LINE.postMessage({ gave: 'talk' });
  toast('다른 통역 앱이 마이크를 써서 듣기를 멈췄어요.', 5000);
};
function hear(o) {
  if (MIC.h) MIC.h.cancel();
  if (MIC_LINE) { MIC_LINE.postMessage({ take: 'talk' }); MIC.freeAt = Math.max(MIC.freeAt, Date.now() + 60); }      // 놓았다는 답이 올 틈
  const kind = micKind(o.lang), c = kind === 'dict' ? (o.flow ? flowClaude(o) : hearClaude(o)) : o.lang === 'ko' ? hearKo(o) : o.flow ? anyFlow(o, flowOwn, flowWeb, true) : anyFlow(o, hearOwn, hearWeb, false);
  MIC.h = c;
  c.done.then(() => { if (MIC.h === c) MIC.h = null; });
  return c;
}
// ── 브라우저 음성 인식
const SIL_MS = 1500, WAIT_MS = 12000, MORE_MS = 1500, DEAF_MS = 6000;   // 말이 끝났다고 보는 조용한 시간, 말을 기다리는 시간, 덜 끝나 보이는 말을 더 기다리는 시간, 한 소리도 없으면 듣지 못하는 것으로 보는 시간(o.deaf 가 참일 때만: 바꿔 들을 앱 인식기가 있음)
const moreMs = (o, t) => (o.auto && o.auto() && koOpen(t) ? MORE_MS : 0);
const grew = (o, was, now) => !(o.auto && o.auto()) || sameKo(was) !== sameKo(now);   // 조용한 시간을 처음부터 다시 셀 만큼 글이 바뀌었는지
function hearWeb(o) {
  const cont = !A2ENV.mobile || LONG_OK && !!(o.auto && o.auto());   // 휴대폰의 연속 인식은 같은 글이 겹쳐 나와, 한 번씩 끊어 듣고 이어 붙인다. 자동 말하기는 문장 사이의 짧은 쉼에서 끝나면 안 되므로, 연속 인식이 되는 안드로이드 크롬이면 그것으로
  let finals = [], sess = [], rec = null, stopping = 0, over = false, last = 0, opened = 0, err = '', tries = 0, busy = 0, seen = '', held = '', settled = false, sound = false, resolve;
  const t0 = Date.now(), done = new Promise(r => { resolve = r; });
  const text = () => joinHeard([...finals, ...sess]);
  const commit = () => { const t = joinHeard(sess); if (t) finals.push(t); sess = []; };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    const t = code === 'aborted' ? '' : text(), c = t ? '' : code || err || 'no-speech';
    resolve({ text: t, err: c, msg: QUIET.includes(c) ? '' : micMsg(c), still: c === 'no-speech' && !sound && A2ENV.android });      // still 말소리가 시작됐다는 알림이 한 번도 없었는지
  };
  const deaf = () => !sound && A2ENV.android && !!(o.deaf && o.deaf());
  const start = () => {
    try { rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    const me = rec;
    rec.lang = srLang(o.lang); rec.continuous = cont; rec.interimResults = true; rec.maxAlternatives = 1;
    err = '';
    rec.onstart = () => { if (me !== rec) return; MIC.granted = true; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    rec.onsoundstart = rec.onspeechstart = () => { sound = true; };
    rec.onresult = ev => {
      if (me !== rec || over) return;
      sound = true;
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = squash(ev.results[i][0] && ev.results[i][0].transcript); if (t || !sess[i]) sess[i] = t; }
      settled = true;
      for (let i = 0; i < ev.results.length; i++) if (!ev.results[i].isFinal) settled = false;
      const t = text();
      if (grew(o, seen, t)) last = Date.now();
      seen = t;
      if (o.onText) o.onText(t);
    };
    rec.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    rec.onend = () => {
      if (me !== rec || over) return;
      commit();
      const got = text(), fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network'].includes(err);
      if (got && got !== held && !stopping && !fatal && moreMs(o, got)) { held = got; setTimeout(() => { if (over) return; if (stopping) finish('stopped'); else start(); }, 60); return; }   // 휴대폰은 잠깐만 쉬어도 끝난다 → 덜 끝난 말이면 한 번 더 켜고 기다린다
      if (err === 'audio-capture' && !got && !stopping && busy < 3) { busy++; setTimeout(() => { if (stopping) finish('stopped'); else if (!over) start(); }, 400); return; }   // 앞 듣기를 막 끝내 마이크나 인식기가 아직 바쁘다(안드로이드의 RECOGNIZER_BUSY)
      if (stopping || fatal || got) { finish(got ? '' : stopping && !fatal ? 'stopped' : err); return; }
      if (err === 'no-speech' && deaf()) { finish('no-speech'); return; }
      if (tries < 3 && Date.now() - (opened || t0) < WAIT_MS) { tries++; setTimeout(() => { if (!over && !stopping) start(); else finish('stopped'); }, 150); return; }
      finish(err === 'aborted' ? 'busy' : err || 'no-speech');      // 인식기가 스스로 그만둔 것이면 까닭을 알린다
    };
    try { rec.start(); } catch (e) { finish('busy'); }
  };
  const stop = () => { if (over || stopping) return; stopping = Date.now(); if (rec) try { rec.stop(); } catch (e) { finish('stopped'); } };
  const iv = setInterval(() => {
    const now = Date.now(), t = text();
    if (stopping) { if (now - stopping > 1600) finish('stopped'); return; }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (t && now - last > (cont ? SIL_MS : SIL_MS + 1100) + moreMs(o, t)) { if (settled && o.auto && o.auto()) finish(''); else stop(); return; }   // 자동 말하기: 글이 다 굳었으면 인식기가 끝났다고 알리기를 기다리지 않는다
    if (!t && opened && (cont && now - opened > WAIT_MS || now - opened > DEAF_MS && deaf())) { finish('no-speech'); return; }
    if (!opened && now - t0 > 60000) { finish('no-speech'); return; }
    if (now - t0 > 90000) stop();
  }, 200);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else whenFree(() => { if (stopping) finish('stopped'); else if (!over) start(); });
  return { done, stop, cancel: () => finish('aborted') };
}
// 앱 인식기가 마이크를 놓을 때까지 기다렸다가(휴대폰은 두 곳에서 함께 쓰지 못한다). 여는 중에 끊은 마이크는 열리고 나서야 놓을 수 있다. 3초가 넘으면 그냥 켠다
function whenFree(f, t0 = Date.now()) { const ms = MIC.freeAt - Date.now(); if (MIC.held.size && A2ENV.mobile && Date.now() - t0 < 3000) setTimeout(() => whenFree(f, t0), 60); else if (ms > 0) setTimeout(f, ms); else f(); }
// ── Claude 음성 입력: 누른 그 자리에서만 시작할 수 있다. 말이 1.3초 멈추면 저절로 끝낸다
function hearClaude(o) {
  const d = CL.dict, lang = o.lang || 'en';
  let heard = '', part = '', seen = '', last = 0, mine = false, over = false, openAt = 0, stopped = false, resolve;
  const offs = [], t0 = Date.now(), done = new Promise(r => { resolve = r; });
  const text = () => squash(heard + ' ' + part), got = () => { const t = text(); if (grew(o, seen, t)) last = Date.now(); seen = t; if (o.onText) o.onText(t); };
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
  offs.push(d.onPartial(e => { part = (e && e.text) || ''; if (part) got(); }));
  offs.push(d.onFinal(e => { heard += (e && e.text) || ''; part = ''; got(); }));
  offs.push(d.onState(e => {
    const st = e && e.state;
    if (st === 'starting' || st === 'listening') mine = true;
    if (st === 'listening' && !openAt) { openAt = Date.now(); MIC.granted = true; if (o.onOpen) o.onOpen(); }
    if (st === 'idle' && mine) finish(e.reason === 'stopped' ? 'stopped' : e.reason || 'upstream_error');
  }));
  const iv = setInterval(() => {
    const now = Date.now();
    if (!openAt) { if (now - t0 > 60000) cancel(); return; }
    if (text() ? now - last > 1300 + moreMs(o, text()) : now - openAt > WAIT_MS) { if (text()) stop(); else { finish('no-speech'); try { d.stop().catch(() => {}); } catch (e) { /* 무시 */ } } }
    else if (now - openAt > 90000) stop();
  }, 150);
  let p;
  try { p = d.start({ language: lang === 'ko' ? 'ko-KR' : srLang('en') }); } catch (e) { p = Promise.reject(e); }
  Promise.resolve(p).catch(e => finish((e && e.code) || 'upstream_error'));
  return { done, stop, cancel };
}

// ── 계속 듣기(브라우저): 인식기가 제 맘대로 끝나도 바로 다시 켠다
// 컴퓨터 크롬은 1분쯤마다 끝난다. 안드로이드 크롬은 157부터 말을 쉬어도 끊기지 않고(5분까지), 그 전 판에서 연속으로 켜면 바뀌는 글이 모두 굳은 글로 겹쳐 와서 한마디씩 끊어 듣는다(크로미움 SpeechRecognitionImpl.java 로 확인)
const CHROME_VER = +((/Chrome\/(\d+)/.exec(navigator.userAgent) || [])[1] || 0);
const LONG_OK = !A2ENV.mobile || (A2ENV.android && CHROME_VER >= 157);
function flowWeb(o) {
  const cut = lineCutter(o.onLine), t0 = Date.now(), quiet = o.quiet || MIC.quiet;
  let rec = null, over = false, stopping = 0, opened = 0, heard = Date.now(), away = 0, bad = 0, ever = false, timer = 0, endBy = 0, resolve;
  const done = new Promise(r => { resolve = r; });
  const wait = why => { if (o.onWait) o.onWait(why); };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv); clearTimeout(timer);
    document.removeEventListener('visibilitychange', seen);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    cut.flush();
    resolve({ text: '', err: code, msg: QUIET.includes(code) ? '' : micMsg(code) });
  };
  // 저절로 끝난 것은 바로 다시 켜고, 막힌 것(인터넷·다른 앱이 마이크를 씀·너무 잦음)은 늦춰 가며 다시 해 본다
  const again = (err, soon) => {
    if (['service-not-allowed', 'language-not-supported'].includes(err) || !opened && ['not-allowed', 'audio-capture'].includes(err)) { finish(err); return; }
    bad = err && err !== 'no-speech' || soon ? bad + 1 : 0;
    if (bad > (!ever ? 3 : err === 'network' ? 14 : 5)) { finish(err === 'aborted' ? 'busy' : err || 'upstream_error'); return; }   // 다른 탭이 마이크를 가져가면 aborted
    if (bad > 1) wait(err || 'upstream_error');
    timer = setTimeout(start, bad ? [200, 600, 1500, 3000][bad - 1] || 4000 : A2ENV.mobile ? 60 : 0);
  };
  const start = () => {
    if (over) return;
    const born = Date.now();
    let me, nf = 0, err = '', got = false;
    try { me = rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    me.lang = srLang(o.lang); me.continuous = LONG_OK; me.interimResults = true; me.maxAlternatives = 1;
    if ('unspokenPunctuation' in me) me.unspokenPunctuation = true;   // 문장 부호를 넣어 주는 인식기면 문장을 더 잘 끊는다(크롬 151부터 있으나 아직 기기 안 인식에서만)
    me.onstart = () => { if (me !== rec) return; MIC.granted = true; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    me.onresult = ev => {
      if (me !== rec || over) return;
      const now = Date.now(), fin = [], live = [];
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i], t = squash(r[0] && r[0].transcript);
        if (t) (LONG_OK && r.isFinal && !live.length ? fin : live).push(t);
        if (!LONG_OK && r.isFinal) endBy = now + 2500;
      }
      if (fin.length || live.length) { got = ever = true; bad = 0; heard = now; wait(''); }
      for (; nf < fin.length; nf++) cut.final(fin[nf], now);
      if (live.length) cut.live(LONG_OK ? live.join(' ') : joinHeard(live), now);
      o.onText(cut.rest());
    };
    me.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    me.onend = () => {
      if (me !== rec || over) return;
      rec = null; endBy = 0;
      cut.end(Date.now(), !LONG_OK && (!err || err === 'no-speech') ? true : undefined);   // 한마디씩 듣는 휴대폰은 끝난 곳이 곧 쉰 곳이다
      o.onText(cut.rest());
      if (stopping) { finish('stopped'); return; }
      if (A2ENV.mobile && document.visibilityState !== 'visible') { away = Date.now(); return; }   // 휴대폰은 화면을 벗어나면 끊긴다 → 돌아오면 다시 켠다
      again(err, !got && Date.now() - born < 300);
    };
    try { me.start(); } catch (e) { rec = null; again('busy'); }
  };
  const seen = () => {
    if (over || !away || document.visibilityState !== 'visible') return;
    const gone = Date.now() - away;
    away = 0;
    if (gone > quiet) finish('idle'); else { heard = Date.now(); timer = setTimeout(start, 200); }
  };
  document.addEventListener('visibilitychange', seen);
  const stop = () => {
    if (over || stopping) return;
    stopping = Date.now();
    clearTimeout(timer);
    if (!rec) { finish('stopped'); return; }
    try { rec.stop(); } catch (e) { finish('stopped'); }
  };
  const iv = setInterval(() => {
    const now = Date.now();
    if (stopping) { if (now - stopping > 1600) finish('stopped'); return; }
    if (cut.tick(now)) o.onText(cut.rest());
    if (rec && (endBy && now > endBy || A2ENV.ios && ever && now - heard > 8000)) { const r = rec; heard = now; r.onend(); try { r.abort(); } catch (e) { /* 무시 */ } }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (!opened) { if (now - t0 > 60000) finish('no-speech'); } else if (!away && now - heard > quiet) finish('idle');
  }, 150);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else whenFree(start);
  return { done, stop, cancel: () => finish('aborted'), calm: () => Date.now() - heard > 700 };
}
// ── 계속 듣기(Claude 음성 입력): 한 번에 한 시간까지. 화면을 벗어나면 끝나고, 다시 켜려면 직접 눌러야 한다
function flowClaude(o) {
  const d = CL.dict, lang = o.lang || 'en', cut = lineCutter(o.onLine, { pieces: true }), t0 = Date.now(), quiet = o.quiet || MIC.quiet;
  let mine = false, over = false, openAt = 0, stopped = false, heard = Date.now(), resolve;
  const offs = [], done = new Promise(r => { resolve = r; });
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv);
    for (const f of offs) try { f(); } catch (e) { /* 무시 */ }
    cut.flush();
    if (code === 'not_granted') CL.dictOff = true;
    if (code === 'unavailable') CL.dictBad[lang] = true;
    resolve({ text: '', err: code, msg: QUIET.includes(code) ? '' : micMsg(code) });
  };
  const halt = () => { try { if (d.active()) d.stop().catch(() => {}); } catch (e) { /* 무시 */ } };
  const stop = () => {
    if (over || stopped) return;
    stopped = true;
    Promise.resolve().then(() => d.stop()).catch(() => {}).then(() => setTimeout(() => finish('stopped'), 400));
  };
  offs.push(d.onPartial(e => { const t = (e && e.text) || ''; if (t.trim()) { heard = Date.now(); cut.live(t, heard); } o.onText(cut.rest()); }));
  offs.push(d.onFinal(e => { const t = (e && e.text) || ''; heard = Date.now(); cut.final(t, heard, false, /^[^\sA-Za-z0-9$]/.test(t)); o.onText(cut.rest()); }));
  offs.push(d.onState(e => {
    const st = e && e.state;
    if (st === 'starting' || st === 'listening') mine = true;
    if (st === 'listening' && !openAt) { openAt = Date.now(); MIC.granted = true; if (o.onOpen) o.onOpen(); }
    if (st === 'idle' && mine) finish(e.reason === 'stopped' ? 'stopped' : e.reason || 'upstream_error');
  }));
  const iv = setInterval(() => {
    const now = Date.now();
    if (!openAt) { if (now - t0 > 60000) { finish('no-speech'); halt(); } return; }
    if (stopped) return;
    if (cut.tick(now)) o.onText(cut.rest());
    if (now - heard > quiet) { finish('idle'); halt(); }
  }, 150);
  let p;
  try { p = d.start({ language: srLang(lang) }); } catch (e) { p = Promise.reject(e); }
  Promise.resolve(p).catch(e => finish((e && e.code) || 'upstream_error'));
  return { done, stop, cancel: () => { finish('aborted'); halt(); } };
}
// 이미 마이크를 허락해 둔 브라우저면 말한 뒤 저절로 이어 들어도 허락 창이 뜨지 않는다
try { if (!IN_CLAUDE && navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'microphone' }).then(s => { if (s.state === 'granted') MIC.granted = true; }).catch(() => {}); } catch (e) { /* 무시 */ }
