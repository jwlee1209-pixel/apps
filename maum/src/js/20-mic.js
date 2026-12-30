// ───────────────────────── 듣기: 말소리를 글로 ─────────────────────────
// 두 가지 가운데 사용자가 고른다(42-sheets.js 의 openHearAsk): 앱 인식기(22-kit.js·24-own.js, 이 기기 안. 소리가 밖으로 나가지 않고 ‘띵’ 하는 알림 소리도 없다) · 브라우저 음성 인식(크롬은 소리를 구글 인식 서버로 보내 글로 바꾼다)
// 앱 인식기를 고른 사람의 소리를 말없이 브라우저 인식기로 넘기지 않는다: 켜지지 않으면 다시 묻는다. 거꾸로(브라우저가 안 되어 앱 인식기로)는 소리가 밖으로 나가지 않으므로 바로 바꾼다
// 한마디: hear({ onText(지금까지 글), onOpen(), onVol(크기) }) → { done: Promise<{ text, err, msg }>, stop(), cancel() }. 말이 멈추면 저절로 끝나고, 덜 끝나 보이는 말(koOpen)이면 조금 더 기다린다
// 이어 듣기: hear({ flow: true, onTurn(한 차례의 말), onText(말하는 중인 글), onWait(잠깐 못 듣는 까닭, 다시 들리면 '') }). stop()·cancel() 할 때까지
const SR_CLASS = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
const MIC = { h: null, granted: false, quiet: 600000, freeAt: 0, held: new Set() };      // h 지금 듣는 것, granted 이번에 마이크가 한 번이라도 열렸는지, quiet 이어 듣기를 끝낼 만큼 조용한 시간, freeAt 앱 인식기가 놓은 마이크를 브라우저 인식기가 잡을 수 있는 때, held 마이크를 쥐고 있는 앱 인식기의 듣기들
// 무엇으로 듣나: 'own' 앱 인식기, 'sr' 브라우저, '' 아직 쓸 수 없음(고르게 하거나 받게 한다)
const micKind = () => (store.settings.eng === 'web' ? (SR_CLASS ? 'sr' : '') : ownReady() ? 'own' : '');
const MIC_MSG = {
  'not-allowed': '마이크가 꺼져 있어요. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
  'service-not-allowed': '이 브라우저에서 음성 인식을 쓸 수 없어요. 아이폰은 설정의 Siri(받아쓰기)를 켜 주세요.',
  'no-speech': '말소리가 들리지 않았어요. 다시 누르거나 ‘상대 말 고르기’를 써 보세요.',
  'audio-capture': '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
  network: '브라우저의 음성 인식 서버에 닿지 않아요. 인터넷이 없는 곳에서는 앱 인식기를 받아 두어야 들을 수 있어요.',
  'language-not-supported': '이 기기에서 우리말 음성 인식을 쓸 수 없어요. ‘상대 말 고르기’를 써 주세요.',
  busy: '마이크를 다른 곳에서 쓰고 있어요. 잠시 뒤 다시 눌러 보세요.',
  idle: '오랫동안 말소리가 없어 듣기를 멈췄어요.',
  'own-fail': '이 기기 안의 인식기를 켜지 못했어요. 다시 해 보거나 브라우저로 들을 수 있어요.',
};
// 설치한 앱에는 주소창이 없다: 마이크 허락은 크롬에서 같은 주소를 열어 바꾼다
const micMsg = c => (c === 'not-allowed' && isStandalone() && !A2ENV.ios ? '마이크가 꺼져 있어요. 크롬에서 이 앱의 주소를 열고, 주소창 왼쪽 단추에서 마이크를 ‘허용’으로 바꿔 주세요.' : MIC_MSG[c] || '알아듣지 못했어요. 다시 눌러 보세요.');
const QUIET = ['', 'aborted', 'stopped'];   // 알리지 않는 까닭
const endMsg = code => (QUIET.includes(code) ? '' : micMsg(code));

// 통역 앱끼리 마이크 넘겨주기(휴대폰): 같은 브라우저에 열어 둔 통역 앱 가운데 나중에 듣기 시작한 것이 쓴다. 다른 앱들과 같은 이름(interp-mic)으로 알린다
const MIC_LINE = (() => { try { return A2ENV.mobile ? new BroadcastChannel('interp-mic') : null; } catch (e) { return null; } })();
if (MIC_LINE) MIC_LINE.onmessage = e => {
  const m = e.data || {};
  if (m.gave) { MIC.freeAt = Math.max(MIC.freeAt, Date.now() + 250); return; }
  if (!m.take || !MIC.h || document.visibilityState !== 'visible' && !MIC.held.size) return;
  quitMic();
  MIC_LINE.postMessage({ gave: DIR_NAME });
  toast('다른 통역 앱이 마이크를 써서 듣기를 멈췄어요.', 5000);
};
function quitMic() { if (MIC.h) MIC.h.cancel(); }
function hear(o) {
  quitMic();
  if (MIC_LINE) { MIC_LINE.postMessage({ take: DIR_NAME }); MIC.freeAt = Math.max(MIC.freeAt, Date.now() + 60); }      // 놓았다는 답이 올 틈
  const c = MIC.h = anyEar(o);
  c.done.then(() => { if (MIC.h === c) MIC.h = null; });
  return c;
}
// 브라우저 인식기가 서버에 닿지 못하면(인터넷 끊김) 받아 둔 앱 인식기로 한 번 바꿔 듣는다
function anyEar(o) {
  let c = null, off = false, turned = false, resolve;
  const done = new Promise(r => { resolve = r; }), start = own => {
    const me = c = own ? (o.flow ? flowOwn(o) : hearOwn(o)) : (o.flow ? flowWeb(o) : hearWeb(o));
    me.done.then(r => {
      if (me !== c) return;
      if (off || turned || own || !['network', 'service-not-allowed', 'language-not-supported'].includes(r.err) || !earHere()) { resolve(r); return; }
      turned = true;
      toast('브라우저 인식기가 안 돼서 이 기기 안의 인식기로 들어요. 다시 말해 주세요.', 4500);
      start(true);
    });
  };
  start(micKind() === 'own');
  return { done, get own() { return !!(c && c.own); }, stop: () => { off = true; c.stop(); }, cancel: () => { off = true; c.cancel(); } };
}
// 인식기가 주는 조각들을 한 글로. 안드로이드 크롬은 앞 글을 되풀이해 늘려 가며 주기도 하고 같은 글을 두 번 주기도 해서, 앞 조각을 품은 조각이 오면 바꿔 넣는다
function joinHeard(parts) {
  const out = [];
  for (const p of parts || []) {
    const t = squash(p), last = out[out.length - 1];
    if (!t || last && (last === t || last.startsWith(t + ' '))) continue;
    if (last && t.startsWith(last)) out[out.length - 1] = t; else out.push(t);
  }
  return out.join(' ');
}
// ── 한마디(브라우저)
const SIL_MS = 1500, WAIT_MS = 12000, MORE_MS = 1500;   // 말이 끝났다고 보는 조용한 시간, 말을 기다리는 시간, 덜 끝나 보이는 말을 더 기다리는 시간
const moreMs = t => (koOpen(t) ? MORE_MS : 0);
const CHROME_VER = +((/Chrome\/(\d+)/.exec(navigator.userAgent) || [])[1] || 0);
const LONG_OK = !A2ENV.mobile || (A2ENV.android && CHROME_VER >= 157);      // 연속 인식이 제대로 되는지: 안드로이드 크롬은 157부터 말을 쉬어도 끊기지 않는다. 그 전 판은 같은 글이 겹쳐 와서 한 번씩 끊어 듣고 이어 붙인다
function hearWeb(o) {
  let finals = [], sess = [], rec = null, stopping = 0, over = false, last = 0, opened = 0, err = '', tries = 0, busy = 0, seen = '', held = '', resolve;
  const t0 = Date.now(), done = new Promise(r => { resolve = r; }), text = () => joinHeard([...finals, ...sess]);
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    const t = code === 'aborted' ? '' : text(), c = t ? '' : code || err || 'no-speech';
    resolve({ text: t, err: c, msg: endMsg(c) });
  };
  const start = () => {
    try { rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    const me = rec;
    rec.lang = 'ko-KR'; rec.continuous = LONG_OK; rec.interimResults = true; rec.maxAlternatives = 1;
    err = '';
    rec.onstart = () => { if (me !== rec) return; MIC.granted = true; if (!opened) { opened = Date.now(); if (o.onOpen) o.onOpen(); } };
    rec.onresult = ev => {
      if (me !== rec || over) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = squash(ev.results[i][0] && ev.results[i][0].transcript); if (t || !sess[i]) sess[i] = t; }
      const t = text();
      if (sameKo(t) !== sameKo(seen)) last = Date.now();
      seen = t;
      if (o.onText) o.onText(t);
    };
    rec.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    rec.onend = () => {
      if (me !== rec || over) return;
      const s = joinHeard(sess); if (s) finals.push(s); sess = [];
      const got = text(), fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network'].includes(err);
      if (got && got !== held && !stopping && !fatal && moreMs(got)) { held = got; setTimeout(() => { if (over) return; if (stopping) finish('stopped'); else start(); }, 60); return; }   // 휴대폰은 잠깐만 쉬어도 끝난다: 덜 끝난 말이면 한 번 더 켜고 기다린다
      if (err === 'audio-capture' && !got && !stopping && busy < 3) { busy++; setTimeout(() => { if (stopping) finish('stopped'); else if (!over) start(); }, 400); return; }   // 앞 듣기를 막 끝내 마이크나 인식기가 아직 바쁘다
      if (stopping || fatal || got) { finish(got ? '' : stopping && !fatal ? 'stopped' : err); return; }
      if (tries < 3 && Date.now() - (opened || t0) < WAIT_MS) { tries++; setTimeout(() => { if (!over && !stopping) start(); else finish('stopped'); }, 150); return; }
      finish(err === 'aborted' ? 'busy' : err || 'no-speech');
    };
    try { rec.start(); } catch (e) { finish('busy'); }
  };
  const stop = () => { if (over || stopping) return; stopping = Date.now(); if (rec) try { rec.stop(); } catch (e) { finish('stopped'); } };
  const iv = setInterval(() => {
    const now = Date.now(), t = finals.length || sess.some(Boolean);
    if (stopping) { if (now - stopping > 1600) finish('stopped'); return; }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (t && now - last > (LONG_OK ? SIL_MS : SIL_MS + 1100) + moreMs(text())) { stop(); return; }
    if (!t && opened && LONG_OK && now - opened > WAIT_MS) { finish('no-speech'); return; }
    if (!opened && now - t0 > 60000) { finish('no-speech'); return; }
    if (now - t0 > 90000) stop();
  }, 200);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else whenFree(() => { if (stopping) finish('stopped'); else if (!over) start(); });
  return { done, stop, cancel: () => finish('aborted') };
}
// 앱 인식기가 마이크를 놓을 때까지 기다렸다가(휴대폰은 두 곳에서 함께 쓰지 못한다). 3초가 넘으면 그냥 켠다
function whenFree(f, t0 = Date.now()) { const ms = MIC.freeAt - Date.now(); if (MIC.held.size && A2ENV.mobile && Date.now() - t0 < 3000) setTimeout(() => whenFree(f, t0), 60); else if (ms > 0) setTimeout(f, ms); else f(); }
// ── 이어 듣기(브라우저): 인식기가 제 맘대로 끝나도 바로 다시 켠다. 한 차례의 말은 core/58-korean.js 의 turnCutter 가 묶는다
function flowWeb(o) {
  const cut = turnCutter(t => o.onTurn(t)), t0 = Date.now(), quiet = o.quiet || MIC.quiet, show = () => o.onText(cut.text());
  let rec = null, over = false, stopping = 0, opened = 0, heard = Date.now(), away = 0, bad = 0, ever = false, timer = 0, endBy = 0, tail = '', resolve;
  const done = new Promise(r => { resolve = r; }), wait = why => { if (o.onWait) o.onWait(why); };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv); clearTimeout(timer);
    document.removeEventListener('visibilitychange', seen);
    if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } }
    if (code !== 'aborted') cut.end(Date.now());
    o.onText('');
    resolve({ text: '', err: code, msg: endMsg(code) });
  };
  // 저절로 끝난 것은 바로 다시 켜고, 막힌 것(인터넷·다른 앱이 마이크를 씀·너무 잦음)은 늦춰 가며 다시 해 본다
  const again = (err, soon) => {
    if (['service-not-allowed', 'language-not-supported'].includes(err) || !opened && ['not-allowed', 'audio-capture'].includes(err)) { finish(err); return; }
    bad = err && err !== 'no-speech' || soon ? bad + 1 : 0;
    if (bad > (!ever ? 3 : err === 'network' ? 14 : 5)) { finish(err === 'aborted' ? 'busy' : err || 'busy'); return; }
    if (bad > 1) wait(err || 'busy');
    timer = setTimeout(start, bad ? [200, 600, 1500, 3000][bad - 1] || 4000 : A2ENV.mobile ? 60 : 0);
  };
  const start = () => {
    if (over) return;
    const born = Date.now();
    let me, nf = 0, err = '', got = false;
    try { me = rec = new SR_CLASS(); } catch (e) { finish('service-not-allowed'); return; }
    me.lang = 'ko-KR'; me.continuous = LONG_OK; me.interimResults = true; me.maxAlternatives = 1;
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
      for (; nf < fin.length; nf++) cut.add(fin[nf], now);
      tail = LONG_OK ? live.join(' ') : joinHeard(live);
      cut.live(tail, now);
      show();
    };
    me.onerror = ev => { if (me === rec) err = (ev && ev.error) || 'error'; };
    me.onend = () => {
      if (me !== rec || over) return;
      rec = null; endBy = 0;
      if (tail) cut.add(tail, Date.now());
      tail = '';
      show();
      if (stopping) { finish('stopped'); return; }
      if (A2ENV.mobile && document.visibilityState !== 'visible') { away = Date.now(); return; }   // 휴대폰은 화면을 벗어나면 끊긴다: 돌아오면 다시 켠다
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
    if (cut.tick(now)) show();
    if (rec && (endBy && now > endBy || A2ENV.ios && ever && now - heard > 8000)) { const r = rec; heard = now; r.onend(); try { r.abort(); } catch (e) { /* 무시 */ } }   // 끝났다는 신호가 안 오는 브라우저(아이폰)
    if (!opened) { if (now - t0 > 60000) finish('no-speech'); } else if (!away && now - heard > quiet) finish('idle');
  }, 150);
  if (!SR_CLASS) setTimeout(() => finish('service-not-allowed'), 0); else whenFree(start);
  return { done, stop, cancel: () => finish('aborted') };
}
