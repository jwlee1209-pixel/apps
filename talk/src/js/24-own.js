// ───────────────────────── 듣기: 앱 인식기(이 기기 안) ─────────────────────────
// 마이크 소리를 그대로 일꾼에게 흘려보내고, 1.28초마다 글조각을 받는다. 인식기를 켜는 동안의 소리도 일꾼이 담아 두었다가 몰아서 적는다(말하는 것보다 몇 배 빠르다)
// 듣기를 끊어도(답을 누름, 글로 쓰기, 새 대화) 그때까지 난 소리는 끝까지 적는다: cancel() 뒤에도 onLine 이 잠깐 더 온다
// 내 우리말(k 'my')은 인터넷이 없을 때만: 말하는 동안에는 고칠 수 있는 초벌이, 말을 쉬면 굳은 글이 온다(hearMy)
const OWN = new Map();                                    // 일꾼이 적고 있는 듣기: 번호 → 받는 함수(끊긴 것도 다 적을 때까지). 함수의 k 는 어느 인식기인지
let ownGen = 0;
async function pcmInto(cx) { const u = URL.createObjectURL(new Blob([KIT_SRC.pcm], { type: 'text/javascript' })); try { await cx.audioWorklet.addModule(u); } finally { URL.revokeObjectURL(u); } }
// o { k 'ear' 상대의 영어·'my' 내 우리말, words 귀 기울일 용어, track 마이크 대신 들을 소리, onOpen, onVol(크기), onHeard(글조각, 어디까지 들었나(초), 온 것 그대로), onTalk(말소리가 시작됨, my 만), onTick(때때로), onEnd(까닭) }
function ownMic(o) {
  const k = o.k || 'ear', K = KIT[k], gen = ++ownGen, t0 = Date.now();
  let over = false, stopping = 0, how = '', ctx = null, mic = null, src = null, node = null, opened = 0, fresh = t0, lag = 0, rtf = 0, sec = 0;
  if (!o.track) MIC.held.add(gen);                        // 마이크를 달라고 한 때부터 놓을 때까지: 그동안 브라우저 인식기를 켜면 휴대폰이 그쪽에 소리를 주지 않는다(20-mic.js 의 whenFree)
  const free = () => { if (MIC.held.delete(gen)) MIC.freeAt = Date.now() + 250; };
  const hush1 = () => { try { if (src) src.disconnect(); if (node) node.disconnect(); } catch (e) { /* 무시 */ } if (mic) { mic.getTracks().forEach(t => t.stop()); mic = null; free(); } if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv); hush1(); OWN.delete(gen);
    document.removeEventListener('visibilitychange', wake);
    if (K.w) K.w.postMessage({ drop: gen });
    o.onEnd(code);
  };
  OWN.set(gen, Object.assign(m => {
    if (m.fail) { finish('own-fail'); return; }
    if (m.v != null) { if (o.onVol) o.onVol(m.v); return; }
    if (m.w) { lag = m.lag; rtf = m.rtf; sec += 1.28; fresh = Date.now(); o.onHeard(m.w, m.till, m); } else if (m.on && o.onTalk) { fresh = Date.now(); o.onTalk(); }
    if (m.over) finish(how);
  }, { k }));
  K.at = Date.now();
  K.hear = m => { if (m.fail) { K.st = 'bad'; K.err = m.fail; kitDrop(k); for (const f of [...OWN.values()]) if (f.k === k) f(m); kitPaint(); } else { const f = OWN.get(m.gen); if (f) f(m); } };
  const stop = code => {                                  // 소리는 그만 받고, 받아 둔 소리는 끝까지 적는다
    if (code === 'aborted') how = code;
    if (over || stopping) return;
    stopping = Date.now(); how = code;
    hush1();
    if (opened && K.w && (K.st === 'ok' || K.st === 'boot' || K.st === 'load' && !K.all)) setTimeout(() => { if (!over && K.w) K.w.postMessage({ end: gen }); }, 120); else finish(how);     // 넘어가는 중인 마지막 소리까지
  };
  const eta = () => (K.st === 'ok' ? (lag + (k === 'my' ? 12 : 3)) * Math.max(rtf, k === 'my' ? 0.1 : 0.05) * 1400 + 1500 : 20000);
  try { ctx = new AC({ sampleRate: 16000, latencyHint: 'playback' }); } catch (e) { ctx = new AC(); }     // 누른 자리에서 만들어야 소리가 돈다(아이폰)
  if (ctx.resume) ctx.resume().catch(() => {});
  const wake = () => { if (!over && !stopping && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') ctx.resume().catch(() => {}); };      // 전화를 받거나 화면을 벗어났다 오면 소리 장치가 멎어 있기도 하다
  document.addEventListener('visibilitychange', wake);
  const iv = setInterval(() => {
    const now = Date.now();
    if (stopping) { if (now - stopping > Math.max(eta(), 2500) && now - fresh > 4000) finish(how); }      // 일꾼이 답하지 않으면 여기까지 적은 것으로
    else if (!opened) { if (now - t0 > 60000) finish('busy'); } else if (o.onTick) o.onTick(now);
  }, 250);
  (async () => {
    let st;
    try { st = o.track ? new MediaStream([o.track]) : mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); }      // 먼 말소리를 잡음으로 보고 지우지 않게. 크기는 일꾼이 맞춘다
    catch (e) { free(); finish({ NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'audio-capture', OverconstrainedError: 'audio-capture', NotReadableError: 'audio-capture' }[e && e.name] || 'busy'); return; }
    if (over || stopping) { hush1(); return; }
    try {
      await pcmInto(ctx);
      try { src = ctx.createMediaStreamSource(st); } catch (e) { ctx.close().catch(() => {}); ctx = new AC(); await pcmInto(ctx); src = ctx.createMediaStreamSource(st); }      // 표본율이 다르면 못 잇는 브라우저(파이어폭스): 일꾼이 맞춘다
      if (over || stopping) { hush1(); return; }
      node = new AudioWorkletNode(ctx, 'gwi-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const ch = new MessageChannel();
      kitWorker(k).postMessage({ open: { gen, rate: ctx.sampleRate, port: ch.port1, words: o.words || [] } }, [ch.port1]);
      node.port.postMessage(ch.port2, [ch.port2]);
      src.connect(node); node.connect(ctx.destination);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (mic) { MIC.granted = true; mic.getAudioTracks()[0].addEventListener('ended', () => stop('audio-capture')); }
      opened = Date.now();
      if (o.onOpen) o.onOpen();
    } catch (e) { K.err = String((e && e.message) || e); finish('own-fail'); return; }
    if (!(await kitLoad(k))) finish('own-fail');
  })();
  return { stop, lag: () => lag, rtf: () => rtf, sec: () => sec };
}
// 글 다듬기: 잘못 들은 말 용어 → 수를 숫자로
const neatHeard = (t, sit) => toDigits(fixHeard(t, sit)), earList = sit => earWords(sit, store.settings.terms, store.note);
const endMsg = code => (QUIET.includes(code) ? '' : micMsg(code));
const LOW_VOL = 0.0004;                                   // 이보다 작으면 소리가 오지 않는 것으로 본다(마이크가 막힘·꺼짐)

// ── 계속 듣기
// 휴대폰에서 화면을 벗어나면 마이크를 놓고, 돌아오면 다시 연다: 안드로이드는 한 앱이 마이크를 쥐고 있으면 브라우저 인식기(따로 도는 구글 앱)에 소리를 주지 않는다
//  → 뒤에 열어 둔 통역 앱이 ‘듣는 중’이면 지금 쓰는 앱이 내 우리말을 전혀 듣지 못했다(크로미움 SpeechRecognitionImpl.java 의 설명으로 확인). 컴퓨터는 함께 쓸 수 있으므로 다른 탭을 봐도 계속 듣는다
function flowOwn(o) {
  const sit = cur().sit, quiet = o.quiet || MIC.quiet;
  let heard = Date.now(), shown = '', away = 0, over = false, m = null, resolve;
  const done = new Promise(r => { resolve = r; }), wait = why => { if (o.onWait) o.onWait(why); };
  const end = code => { if (over) return; over = true; document.removeEventListener('visibilitychange', look); o.onText(''); resolve({ text: '', err: code, msg: endMsg(code) }); };
  const open = () => {
    const cut = pieceCutter((t, open) => o.onLine(neatHeard(t, sit), open)), me = m = ownMic({ words: earList(sit), onOpen: () => { heard = Date.now(); wait(''); if (o.onOpen) o.onOpen(); }, onVol: v => { if (me === m && o.onVol) o.onVol(v); },
      onTick: now => { if (now - heard > quiet) me.stop('idle'); },
      onHeard: (w, till) => {
        if (w.length) heard = Date.now();
        cut.add(w); cut.till(till);
        const t = me === m && !away ? neatHeard(cut.rest(), sit) : '';
        if (t !== shown) { shown = t; o.onText(t); }
        if (!KIT.slow && me.sec() > 20 && me.rtf() > 0.95 && me.lag() > 10) { KIT.slow = true; toast('이 기기에서는 앱 인식기가 말을 따라가지 못해요. 다음 듣기부터 브라우저 인식기로 들을게요.', 7000); kitPaint(); }
      },
      onEnd: code => { cut.flush(); if (code !== 'away') end(code); } });      // 화면을 벗어난 동안에도 그때까지 난 소리는 마저 적는다
  };
  const look = () => {
    if (over || !A2ENV.mobile) return;
    if (document.visibilityState !== 'visible') { if (!away) { away = Date.now(); m.stop('away'); } return; }
    if (!away) return;
    const gone = Date.now() - away;
    away = 0;
    if (gone > quiet) { end('idle'); return; }
    heard = Date.now(); wait('back'); open();
  };
  document.addEventListener('visibilitychange', look);
  open();
  const quit = code => { if (away) end(code); else m.stop(code); };
  return { own: true, done, stop: () => quit('stopped'), cancel: () => quit('aborted'), lag: () => m.lag() };
}
// ── 한마디씩: 말이 멈추면 끝낸다. 소리 크기로 조용해진 것을 보고(글은 1~2초 늦게 온다), 시끄러운 곳이면 글조각이 들린 때로 본다
function hearOwn(o) {
  const sit = cur().sit, lines = [], cut = pieceCutter(t => lines.push(t)), t0 = Date.now();
  let opened = 0, last = 0, loud = 0, floor = 0.02, off = false, resolve;
  const done = new Promise(r => { resolve = r; }), text = () => neatHeard(squash([...lines, cut.rest()].join(' ')), sit);
  const m = ownMic({ words: earList(sit), onOpen: () => { opened = Date.now(); if (o.onOpen) o.onOpen(); },
    onVol: v => {
      floor = Math.min(v, floor * 1.03);                   // 방의 조용한 크기: 바로 내려가고 천천히 올라간다
      if (v > Math.max(floor * 3, LOW_VOL)) loud = Date.now();
      if (o.onVol) o.onVol(v);
    },
    onTick: now => {
      if (off) return;
      if (text() ? now - loud > SIL_MS : now - opened > WAIT_MS + 1500) { off = true; m.stop(text() ? 'stopped' : 'no-speech'); } else if (now - t0 > 90000) { off = true; m.stop('stopped'); }
    },
    onHeard: (w, till) => { if (w.length) last = w[w.length - 1][1]; cut.add(w); cut.till(till); if (o.onText && text()) o.onText(text()); if (!off && text() && till - last > SIL_MS / 1000 + 0.3) { off = true; m.stop('stopped'); } },
    onEnd: code => { cut.flush(); const t = code === 'aborted' ? '' : text(), c = t ? '' : code === 'stopped' ? 'stopped' : code || 'no-speech'; resolve({ text: t, err: c, msg: endMsg(c) }); } });
  return { own: true, done, stop: () => { off = true; m.stop('stopped'); }, cancel: () => { off = true; m.stop('aborted'); }, lag: m.lag };
}
// ── 내 우리말 한마디(인터넷이 없을 때): 일꾼이 말소리를 가려 0.5초 쉬면 굳힌 글을 준다. 거기서 1초 더 기다려 보고 끝낸다(자동 말하기에서 덜 끝난 말이면 1.5초 더)
const koJoin = w => squash(w.map(x => x[0]).join('').replace(/▁/g, ' ')).replace(/\s+([,.?!])/g, '$1');      // 글조각들 → 글. 낱말 앞에 ▁ 가 붙어 온다
function hearMy(o) {
  const K = KIT.my, lines = [], t0 = Date.now();
  let part = '', opened = 0, ready = 0, talk = false, restAt = 0, off = false, resolve;
  const done = new Promise(r => { resolve = r; }), text = () => squash([...lines, part].join(' ')), end = why => { off = true; m.stop(why); };
  const m = ownMic({ k: 'my', onOpen: () => { opened = Date.now(); if (o.onOpen) o.onOpen(); }, onTalk: () => { talk = true; },
    onTick: now => {
      if (off) return;
      if (!ready) { if (K.st === 'ok') ready = now; else return; }      // 켜는 동안에는 기다린다(그동안 한 말도 담아 두었다가 적는다)
      if (text() ? !talk && restAt && now - restAt > 1000 + moreMs(o, text()) : !talk && now - Math.max(opened, ready) > WAIT_MS) end(text() ? 'stopped' : 'no-speech'); else if (now - Math.max(t0, ready) > 90000) end('stopped');
    },
    onHeard: (w, till, x) => {
      const s = koJoin(w);
      talk = !!x.on;
      if (x.fin) { if (s) lines.push(s); part = ''; if (!x.on) restAt = Date.now(); } else if (s) part = s;
      if (o.onText && text()) o.onText(text());
    },
    onEnd: code => { const t = code === 'aborted' ? '' : text(), c = t ? '' : code === 'stopped' ? 'stopped' : code || 'no-speech'; resolve({ text: t, err: c, msg: endMsg(c) }); } });
  return { own: true, done, stop: () => end('stopped'), cancel: () => end('aborted') };
}
// 내 우리말은 브라우저 인식기가 먼저(휴대폰에 우리말 음성이 내려받아져 있으면 인터넷이 없어도 된다). 서버에 닿지 못하면 그 자리에서 앱의 우리말 인식기로, 그 뒤 30분은 처음부터
//  · 한 소리도 듣지 못했을 때도(다른 앱이 마이크를 쥐고 있으면 휴대폰이 브라우저 인식기에 소리를 주지 않는다. 앱이 직접 여는 마이크에는 온다): 잇달아 두 번 그러면 10분 동안은 처음부터 앱 인식기
function hearKo(o) {
  if (micKind('ko') === 'own') return hearMy(o);
  let c = hearWeb(Object.assign({ deaf: myReady }, o)), off = false, resolve;
  const done = new Promise(r => { resolve = r; }), end = r => { if (r.err === 'network' && !myReady() && ownCan()) r.msg = MIC_MSG['no-net']; if (r.still) r.msg = MIC_MSG['no-sound']; resolve(r); };
  c.done.then(r => {
    if (r.still) { MIC.mute++; MIC.muteAt = Date.now(); } else if (r.text) MIC.mute = 0;
    if (off || !r.still && !['network', 'service-not-allowed', 'language-not-supported'].includes(r.err) || !myReady()) { end(r); return; }
    if (r.still) toast('브라우저 인식기가 소리를 듣지 못해 앱 인식기로 바꿨어요. 처음부터 다시 말해 주세요.', 6000); else MIC.koOwn = Date.now() + 1800000;
    c = hearMy(o);
    c.done.then(end);
  });
  return { done, get own() { return !!c.own; }, stop: () => c.stop(), cancel: () => { off = true; c.cancel(); } };
}
// ── 무엇으로 들을지 고르고, 듣는 중에도 옮긴다
//  · 받아 두었으면 앱 인식기. 아직이면 브라우저 인식기로 듣다가, 다 받아 켜지면 말이 쉴 때(쉬지 않으면 15초 뒤) 앱 인식기로
//  · 앱 인식기가 켜지지 않거나 도중에 죽으면 그 자리에서 브라우저 인식기로
function anyFlow(o, own, web, switchable) {
  let c = null, off = '', since = 0, resolve;
  const done = new Promise(r => { resolve = r; }), end = r => { clearInterval(iv); resolve(r); };
  const use = f => {
    const me = c = f(o);
    me.done.then(r => {
      if (me !== c) return;
      if (!off && r.err === 'own-fail' && SR_CLASS) { toast('앱 인식기를 켜지 못해 브라우저 인식기로 들어요.', 5000); use(web); return; }
      end(r);
    });
  };
  const iv = switchable ? setInterval(() => {
    if (off || !c || c.own || KIT.ear.st !== 'ok' || !ownOk()) { since = 0; return; }
    since = since || Date.now();
    if (!c.calm() && Date.now() - since < 15000) return;
    const old = c;
    c = null;
    old.stop();
    old.done.then(r => { if (off) end(Object.assign({}, r, { err: off, msg: '' })); else use(own); });
  }, 250) : 0;
  use(micKind(o.lang) === 'own' ? own : web);
  return { done, get own() { return !!(c && c.own); }, lag: () => (c && c.lag ? c.lag() : 0),
    stop: () => { off = off || 'stopped'; if (c) c.stop(); }, cancel: () => { off = 'aborted'; if (c) c.cancel(); } };
}
