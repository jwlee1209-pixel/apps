// ───────────────────────── 듣기: 앱 인식기(이 기기 안) ─────────────────────────
// 마이크 소리를 그대로 일꾼에게 흘려보낸다. 인식기를 켜는 동안의 소리도 담아 두었다가 몰아서 적는다
// 일꾼은 말하는 동안 고칠 수 있는 초벌을, 말을 0.5초 쉬면 굳은 글을 준다
const OWN = new Map();                                    // 일꾼이 적고 있는 듣기: 번호 → 받는 함수
let ownGen = 0;
async function pcmInto(cx) { const u = URL.createObjectURL(new Blob([KIT_SRC.pcm], { type: 'text/javascript' })); try { await cx.audioWorklet.addModule(u); } finally { URL.revokeObjectURL(u); } }
// o { onOpen, onVol(크기), onHeard({ w 글자들, fin 굳은 글인지, on 말이 이어지는지 }), onTalk(말소리가 시작됨), onTick(때때로), onEnd(까닭) }
function ownMic(o) {
  const gen = ++ownGen, t0 = Date.now();
  let over = false, stopping = 0, how = '', ctx = null, mic = null, src = null, node = null, an = null, buf = null, opened = 0, fresh = t0, lag = 0, rtf = 0;
  MIC.held.add(gen);                                      // 마이크를 달라고 한 때부터 놓을 때까지: 그동안 브라우저 인식기를 켜면 휴대폰이 그쪽에 소리를 주지 않는다(20-mic.js 의 whenFree)
  const free = () => { if (MIC.held.delete(gen)) MIC.freeAt = Date.now() + 250; };
  const hush1 = () => { try { if (src) src.disconnect(); if (node) node.disconnect(); } catch (e) { /* 무시 */ } an = null; if (mic) { mic.getTracks().forEach(t => t.stop()); mic = null; free(); } if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); };
  const finish = code => {
    if (over) return;
    over = true;
    clearInterval(iv); clearInterval(vv); hush1(); OWN.delete(gen);
    document.removeEventListener('visibilitychange', wake);
    if (EAR.w) EAR.w.postMessage({ drop: gen });
    o.onEnd(code);
  };
  OWN.set(gen, m => {
    if (m.fail) { finish('own-fail'); return; }
    fresh = Date.now();
    if (m.w) { lag = m.lag; rtf = m.rtf; o.onHeard(m); } else if (m.on && o.onTalk) o.onTalk();
    if (m.over) finish(how);
  });
  EAR.at = Date.now();
  EAR.hear = m => { if (m.fail) { kitDrop(); EAR.st = 'bad'; EAR.err = m.fail; for (const f of [...OWN.values()]) f(m); kitPaint(); } else { const f = OWN.get(m.gen); if (f) f(m); } };
  const stop = code => {                                  // 소리는 그만 받고, 받아 둔 소리는 끝까지 적는다. 그만둔 것(aborted)은 바로 끝낸다
    if (over) return;
    if (code === 'aborted') { finish(code); return; }
    if (stopping) return;
    stopping = Date.now(); how = code;
    hush1();
    if (opened && EAR.w && ['ok', 'boot'].includes(EAR.st)) EAR.w.postMessage({ end: gen }); else finish(how);
  };
  const eta = () => (EAR.st === 'ok' ? (lag + 12) * Math.max(rtf, 0.1) * 1500 + 2500 : 30000);
  try { ctx = new AC({ sampleRate: 16000, latencyHint: 'playback' }); } catch (e) { ctx = new AC(); }     // 누른 자리에서 만들어야 소리가 돈다(아이폰)
  if (ctx.resume) ctx.resume().catch(() => {});
  const wake = () => { if (!over && !stopping && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') ctx.resume().catch(() => {}); };      // 전화를 받거나 화면을 벗어났다 오면 소리 장치가 멎어 있기도 하다
  document.addEventListener('visibilitychange', wake);
  const iv = setInterval(() => {
    const now = Date.now();
    if (stopping) { if (now - stopping > eta() && now - fresh > 4000) finish(how); }      // 일꾼이 답하지 않으면 여기까지 적은 것으로
    else if (!opened) { if (now - t0 > 60000) finish('busy'); } else if (o.onTick) o.onTick(now);
  }, 200);
  const vv = setInterval(() => { if (!an || !o.onVol) return; an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; o.onVol(Math.sqrt(s / buf.length)); }, 100);
  (async () => {
    let st;
    try { st = mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); }      // 먼 말소리를 잡음으로 보고 지우지 않게. 크기는 일꾼이 맞춘다
    catch (e) { free(); finish({ NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'audio-capture', OverconstrainedError: 'audio-capture', NotReadableError: 'audio-capture' }[e && e.name] || 'busy'); return; }
    if (over || stopping) { hush1(); return; }
    try {
      await pcmInto(ctx);
      try { src = ctx.createMediaStreamSource(st); } catch (e) { ctx.close().catch(() => {}); ctx = new AC(); await pcmInto(ctx); src = ctx.createMediaStreamSource(st); }      // 표본율이 다르면 못 잇는 브라우저(파이어폭스): 일꾼이 맞춘다
      if (over || stopping) { hush1(); return; }
      node = new AudioWorkletNode(ctx, 'nihongo-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const ch = new MessageChannel();
      kitWorker().postMessage({ open: { gen, rate: ctx.sampleRate, port: ch.port1, words: [] } }, [ch.port1]);
      node.port.postMessage(ch.port2, [ch.port2]);
      src.connect(node); node.connect(ctx.destination);
      an = ctx.createAnalyser(); an.fftSize = 2048; buf = new Float32Array(2048); src.connect(an);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      MIC.granted = true;
      mic.getAudioTracks()[0].addEventListener('ended', () => stop('audio-capture'));
      opened = Date.now();
      if (o.onOpen) o.onOpen();
    } catch (e) { EAR.err = String((e && e.message) || e); finish('own-fail'); return; }
    if (!(await kitLoad())) finish('own-fail');
  })();
  return { stop };
}
// 우리말 조각들 → 글. 인식기는 낱말 앞에 ▁ 를 붙여 준다
const koJoin = w => squash(w.map(x => x[0]).join('').replace(/▁/g, ' ')).replace(/\s+([,.?!])/g, '$1');
// ── 한마디: 0.5초 쉰 것을 일꾼이 알려 주면 1초 더 기다려 본다(덜 끝난 말이면 1.5초 더)
function hearOwn(o) {
  const lines = [], t0 = Date.now();
  let part = '', opened = 0, ready = 0, talk = false, restAt = 0, off = false, resolve;
  const done = new Promise(r => { resolve = r; }), text = () => squash([...lines, part].join(' '));
  const m = ownMic({ onOpen: () => { opened = Date.now(); if (o.onOpen) o.onOpen(); }, onVol: o.onVol, onTalk: () => { talk = true; },
    onTick: now => {
      if (off) return;
      if (!ready) { if (EAR.st === 'ok') ready = now; else return; }      // 켜는 동안에는 기다린다
      if (text() ? !talk && restAt && now - restAt > 1000 + moreMs(text()) : !talk && now - Math.max(opened, ready) > WAIT_MS) { off = true; m.stop(text() ? 'stopped' : 'no-speech'); } else if (now - Math.max(t0, ready) > 90000) { off = true; m.stop('stopped'); }
    },
    onHeard: x => {
      const s = koJoin(x.w);
      talk = !!x.on;
      if (x.fin) { if (s) lines.push(s); part = ''; if (!x.on) restAt = Date.now(); } else if (s) part = s;
      if (o.onText && text()) o.onText(text());
    },
    onEnd: code => { const t = code === 'aborted' ? '' : text(), c = t ? '' : code === 'stopped' ? 'stopped' : code || 'no-speech'; resolve({ text: t, err: c, msg: endMsg(c) }); } });
  return { own: true, done, stop: () => { off = true; m.stop('stopped'); }, cancel: () => { off = true; m.stop('aborted'); } };
}
// ── 이어 듣기: 휴대폰에서 화면을 벗어나면 마이크를 놓고, 돌아오면 다시 연다(한 앱이 마이크를 쥐고 있으면 다른 앱의 음성 인식에 소리가 가지 않는다)
function flowOwn(o) {
  const quiet = o.quiet || MIC.quiet, cut = turnCutter(t => o.onTurn(t));
  let heard = Date.now(), talk = false, away = 0, over = false, m = null, resolve;
  const done = new Promise(r => { resolve = r; }), wait = why => { if (o.onWait) o.onWait(why); };
  const end = code => { if (over) return; over = true; document.removeEventListener('visibilitychange', look); if (code !== 'aborted') cut.end(Date.now()); o.onText(''); resolve({ text: '', err: code, msg: endMsg(code) }); };
  const open = () => {
    const me = m = ownMic({ onOpen: () => { heard = Date.now(); wait(''); if (o.onOpen) o.onOpen(); }, onVol: v => { if (me === m && o.onVol) o.onVol(v); }, onTalk: () => { talk = true; heard = Date.now(); },
      onTick: now => { if (EAR.st !== 'ok') heard = now; if (cut.tick(now, talk)) o.onText(cut.text()); if (now - heard > quiet) me.stop('idle'); },
      onHeard: x => {
        const now = Date.now(), s = koJoin(x.w);
        talk = !!x.on;
        if (s) heard = now;
        if (x.fin) cut.add(s, now); else if (s) cut.live(s, now);
        if (!away) o.onText(cut.text());
      },
      onEnd: code => { talk = false; if (code !== 'away') end(code); } });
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
  return { own: true, done, stop: () => quit('stopped'), cancel: () => quit('aborted') };
}
