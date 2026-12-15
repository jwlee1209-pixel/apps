// ───────────────────────── 마이크: 음성 인식(채점) · 녹음(억양 비교) ─────────────────────────
// 음성 인식은 브라우저 기능(크롬·엣지·사파리)을 쓴다. 크롬은 소리를 구글 인식 서버로 보내 글로 바꾼다(인터넷 필요).
// 녹음은 이 기기 안에서만: 다시 듣기와 높낮이 재기에 쓰고 어디에도 보내지 않는다.
const SR_CLASS = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
// 아티팩트(샌드박스 틀) 안에서는 마이크가 막혀 있다: 브라우저 음성 인식·녹음 대신 Claude 음성 입력을 쓴다
function micPolicyOk() {
  try {
    const pp = document.permissionsPolicy || document.featurePolicy;
    if (pp && typeof pp.allowsFeature === 'function') return !!pp.allowsFeature('microphone');
  } catch (e) { /* 무시 */ }
  return !IN_CLAUDE;
}
const canListen = () => !!(CL.dict && !CL.dictOff) || (!!SR_CLASS && micPolicyOk());
const canRecord = () => typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== 'undefined' && micPolicyOk();
const MIC = { rec: null, on: false, stopFn: null, watch: new Set() };
function micState(on) { MIC.on = on; for (const f of [...MIC.watch]) try { f(on); } catch (e) { /* 무시 */ } }
function micMsg(code) {
  return ({
    'not-allowed': '마이크 권한이 꺼져 있어요. 주소창의 자물쇠(또는 사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.',
    'service-not-allowed': '이 브라우저에서 음성 인식을 쓸 수 없어요. 아이폰은 설정 → Siri(받아쓰기)를 켜 주세요.',
    'no-speech': '소리가 들리지 않았어요. 마이크 단추를 누른 뒤 바로 말해 보세요.',
    'audio-capture': '마이크를 찾지 못했어요. 마이크가 연결되어 있는지, 다른 앱이 쓰고 있지 않은지 확인해 주세요.',
    network: '음성 인식 서버에 닿지 않아요. 인터넷 연결을 확인해 주세요.',
    'language-not-supported': '이 기기에서 영어 음성 인식을 쓸 수 없어요.',
    busy: '마이크를 다른 곳에서 쓰고 있어요. 잠시 뒤 다시 눌러 보세요.',
    init: '음성 인식을 시작하지 못했어요. 페이지를 새로 고친 뒤 다시 해 보세요.',
  })[code] || '알아듣지 못했어요. 한 번 더 말해 보세요.';
}
function stopListen() {
  if (MIC.stopFn) { MIC.stopFn(); return; }
  if (MIC.rec) try { MIC.rec.stop(); } catch (e) { /* 무시 */ }
}
// Claude 음성 입력: 말하는 동안 글이 들어오고, 글이 1.3초 넘게 멈추면(말이 끝나면) 저절로 멈춘다. 소리는 페이지에 오지 않고 글만 온다
const DICT_MSG = {
  not_granted: '음성 입력이 꺼져 있어요. 설정 → ‘Claude 기능 권한’에서 켤 수 있어요. 그동안은 소리 내어 말한 뒤 스스로 확인해요.',
  dismissed: '허락 창이 닫혔어요. 마이크를 다시 누르면 다시 물어요.',
  unavailable: '이 화면에서는 영어 음성 입력을 쓸 수 없어요.',
  rate_limited: '음성 입력을 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.',
  upstream_error: '음성 입력이 잠시 안 돼요. 다시 해 보세요.',
  no_gesture: '마이크 단추를 직접 눌러 주세요.',
  'no-speech': '소리가 들리지 않았어요. 마이크 단추를 누른 뒤 바로 말해 보세요.',
};
function listenClaude(o) {
  const d = CL.dict, lang = CL.dictLang || (store.settings.accent === 'gb' ? 'en-GB' : 'en-US');
  return new Promise(res => {
    let heard = '', partial = '', last = 0, any = false, mine = false, done = false, listenAt = 0;
    const offs = [], t0 = Date.now();
    const fin = code => {
      if (done) return;
      done = true;
      clearInterval(iv);
      for (const f of offs) try { f(); } catch (e) { /* 무시 */ }
      MIC.stopFn = null;
      micState(false);
      const text = (heard + ' ' + partial).replace(/\s+/g, ' ').trim();
      if (text) { res({ alts: [text], err: '', msg: '' }); return; }
      if (code === 'not_granted') CL.dictOff = true;
      if (code === 'unavailable') { if (lang !== 'en') CL.dictLang = 'en'; else CL.dictOff = true; }
      const msg = code === 'unavailable' && lang !== 'en' ? '음성 입력 언어를 바꿨어요. 마이크를 한 번 더 눌러 주세요.' : DICT_MSG[code || 'no-speech'] || '';
      res({ alts: [], err: code || 'no-speech', msg, off: !!CL.dictOff });
    };
    const stop = () => { if (!mine) { fin('stopped'); try { d.stop().catch(() => {}); } catch (e) { /* 무시 */ } return; } try { d.stop().catch(() => fin('upstream_error')); } catch (e) { fin('upstream_error'); } };
    // 즉문즉답 시간 재기: 처음 글이 온 때(onFirst), 듣기 시작한 때(onOpen) — performance.now() 기준
    let firstAt = 0;
    const gotText = t => { if (t && !firstAt) { firstAt = performance.now(); if (o.onFirst) o.onFirst(firstAt); } };
    offs.push(d.onPartial(e => { partial = (e && e.text) || ''; if (partial) { any = true; last = Date.now(); gotText(partial); } if (o.onPartial) o.onPartial((heard + ' ' + partial).trim()); }));
    offs.push(d.onFinal(e => { heard += (e && e.text) || ''; partial = ''; any = true; last = Date.now(); gotText(heard); if (o.onPartial) o.onPartial(heard.trim()); }));
    offs.push(d.onState(e => {
      const st = e && e.state;
      if (st === 'starting' || st === 'listening') mine = true;
      if (st === 'listening' && !listenAt) { listenAt = Date.now(); if (o.onOpen) o.onOpen(performance.now()); }
      if (st === 'idle' && mine) fin(e.reason === 'stopped' ? 'no-speech' : e.reason === 'viewer_stopped' || e.reason === 'hidden' ? 'stopped' : e.reason || 'upstream_error');
    }));
    MIC.stopFn = stop;
    // 허락 묻는 동안은 기다리고(최대 1분), 듣기 시작한 뒤: 말이 1.3초 멈추면, 7초(o.waitMs) 동안 아무 말이 없으면, 문장 길이에 맞춘 최대 시간이 지나면 멈춤
    const iv = setInterval(() => {
      const now = Date.now();
      if (!listenAt) { if (now - t0 > 60000) stop(); return; }
      if (any ? now - last > 1300 : now - listenAt > (o.waitMs || 7000)) stop();
      else if (now - listenAt > (o.maxMs || 10000)) stop();
    }, 150);
    micState(true);
    let p;
    try { p = d.start({ language: lang }); } catch (e) { fin('upstream_error'); return; }
    Promise.resolve(p).catch(err => fin((err && err.code) || 'upstream_error'));
  });
}
// 한 번 듣기: { alts 후보 글(최대 5), err, msg }. o.onPartial(글) 로 듣는 중의 글
function listen(o = {}) {
  stopSpeak();
  if (CL.dict && !CL.dictOff) {
    // 이미 듣는 중이면 그것을 멈추기만(다른 마이크 단추를 눌렀을 때)
    if (MIC.stopFn || CL.dict.active()) { stopListen(); return Promise.resolve({ alts: [], err: 'aborted', msg: '' }); }
    return listenClaude(o);
  }
  if (MIC.rec) try { MIC.rec.abort(); } catch (e) { /* 무시 */ }
  return new Promise(res => {
    if (!SR_CLASS) { res({ alts: [], err: 'unsupported', msg: '이 브라우저는 음성 인식을 지원하지 않아요.' }); return; }
    let rec;
    try { rec = new SR_CLASS(); } catch (e) { res({ alts: [], err: 'init', msg: micMsg('init') }); return; }
    MIC.rec = rec;
    rec.lang = store.settings.accent === 'gb' ? 'en-GB' : 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    const finals = [];
    let interim = '', err = '', done = false;
    const timer = setTimeout(() => { try { rec.stop(); } catch (e) { /* 무시 */ } }, o.maxMs || 10000);
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (MIC.rec === rec) MIC.rec = null;
      micState(false);
      const fin = finals.filter(Boolean);
      let alts = [];
      if (fin.length) {
        const K = Math.max(...fin.map(f => f.length));
        for (let k = 0; k < K; k++) alts.push(fin.map(f => (f[k] || f[0]).trim()).join(' ').replace(/\s+/g, ' ').trim());
      } else if (interim.trim()) alts = [interim.trim()];
      alts = [...new Set(alts.filter(Boolean))].slice(0, 5);
      const code = alts.length ? '' : err || 'no-speech';
      res({ alts, err: code, msg: code && code !== 'aborted' ? micMsg(code) : '' });
    };
    // 즉문즉답 시간 재기: 소리를 받기 시작(onOpen), 말소리가 잡힘(onSpeech), 처음 글(onFirst) — performance.now() 기준
    let firstAt = 0;
    rec.onaudiostart = () => { if (o.onOpen) o.onOpen(performance.now()); };
    rec.onspeechstart = () => { if (o.onSpeech) o.onSpeech(performance.now()); };
    rec.onresult = ev => {
      if (!firstAt) { firstAt = performance.now(); if (o.onFirst) o.onFirst(firstAt); }
      interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) { const a = []; for (let k = 0; k < r.length; k++) a.push(r[k].transcript); finals[i] = a; }
        else interim += r[0].transcript;
      }
      if (o.onPartial) o.onPartial([...finals.filter(Boolean).map(f => f[0]), interim].join(' ').replace(/\s+/g, ' ').trim());
    };
    rec.onerror = ev => { err = (ev && ev.error) || 'error'; };
    rec.onend = finish;
    try { rec.start(); micState(true); } catch (e) { err = 'busy'; finish(); }
  });
}

// 녹음: 말이 끝나고 1.2초 조용하면 저절로 멈춘다(길어도 12초)
const RECORD = { mr: null, stream: null, on: false, stopNow: null, watch: new Set() };
function recState(on) { RECORD.on = on; for (const f of [...RECORD.watch]) try { f(on); } catch (e) { /* 무시 */ } }
function stopRecord() { if (RECORD.stopNow) RECORD.stopNow(); }
async function record(o = {}) {
  stopSpeak();
  stopListen();
  if (!canRecord()) return { err: 'unsupported', msg: '이 브라우저는 녹음을 지원하지 않아요.' };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { return { err: 'not-allowed', msg: e && e.name === 'NotFoundError' ? micMsg('audio-capture') : micMsg('not-allowed') }; }
  RECORD.stream = stream;
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const type = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
  let mr;
  try { mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch (e) { stream.getTracks().forEach(t => t.stop()); return { err: 'init', msg: '녹음을 시작하지 못했어요.' }; }
  RECORD.mr = mr;
  const chunks = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  // 소리 크기 보기·저절로 멈추기
  let actx = null, an = null, raf = 0, spoke = false, quietSince = 0;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) try {
    actx = new AC();
    const src = actx.createMediaStreamSource(stream);
    an = actx.createAnalyser(); an.fftSize = 1024; src.connect(an);
  } catch (e) { an = null; }
  const t0 = Date.now(), maxMs = o.maxMs || 12000;
  return new Promise(res => {
    let stopped = false;
    const stop = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); try { mr.stop(); } catch (e) { mr.onstop && mr.onstop(); } };
    RECORD.stopNow = stop;
    mr.onstop = async () => {
      RECORD.stopNow = null; RECORD.mr = null;
      stream.getTracks().forEach(t => t.stop());
      RECORD.stream = null;
      if (actx) try { actx.close(); } catch (e) { /* 무시 */ }
      recState(false);
      const blob = new Blob(chunks, { type: (chunks[0] && chunks[0].type) || type || 'audio/webm' });
      if (!blob.size) { res({ err: 'empty', msg: '녹음된 소리가 없어요. 다시 해 보세요.' }); return; }
      const buf = await decodeAudio(await blob.arrayBuffer());
      res({ blob, url: URL.createObjectURL(blob), buf, err: '' });
    };
    const tick = () => {
      if (stopped) return;
      const el = Date.now() - t0;
      if (an) {
        const a = new Float32Array(an.fftSize);
        an.getFloatTimeDomainData(a);
        let e = 0; for (const v of a) e += v * v;
        const rms = Math.sqrt(e / a.length);
        if (o.onLevel) o.onLevel(Math.min(1, rms * 8));
        if (rms > 0.03) { spoke = true; quietSince = 0; } else if (spoke) { quietSince = quietSince || Date.now(); if (Date.now() - quietSince > 1200) { stop(); return; } }
        if (!spoke && el > 6000) { stop(); return; }
      }
      if (el > maxMs) { stop(); return; }
      raf = requestAnimationFrame(tick);
    };
    try { mr.start(); recState(true); } catch (e) { stream.getTracks().forEach(t => t.stop()); res({ err: 'init', msg: '녹음을 시작하지 못했어요.' }); return; }
    raf = requestAnimationFrame(tick);
  });
}

// ── 길게 듣기(4-3-2 말하기·이메일 답): 시간이 다 될 때까지 멈춤이 있어도 계속 듣는다 ──
// 글이 새로 올 때마다 o.onText(지금까지 글). 반환 { stop() → Promise<{ text, events(글이 온 때들, performance.now), err }> }
// 웹: 연속 인식이 저절로 끝나면(크롬은 1분 남짓·긴 침묵에서 끝냄) 바로 다시 켠다.
// Claude 판: 누른 그 자리에서 시작. 저절로 멈추면 o.onPaused(까닭) — 다시 누르면 resume()으로 이어 듣는다
function listenLong(o = {}) {
  stopSpeak();
  if (MIC.stopFn) MIC.stopFn();
  // events: 글이 새로 온 때, marks: 그때까지 낱말 수(유창성), segs: 굳은 구간 { t0, t1, text, conf 확신도, alts 다른 후보 }(발음 명료도·멈춤 표시)
  const events = [], marks = [], segs = [];
  let finals = '', interim = '', stopped = false, ended = false, resolveDone, segT0 = null;
  const done = new Promise(r => { resolveDone = r; });
  const full = () => (finals + ' ' + interim).replace(/\s+/g, ' ').trim();
  const emit = () => { const now = performance.now(), f = full(); events.push(now); marks.push({ t: now, n: f ? f.split(' ').length : 0 }); if (segT0 == null) segT0 = now; if (o.onText) o.onText(f); };
  const seg = (text, conf, alts) => { const now = performance.now(); text = String(text || '').trim(); if (text) segs.push({ t0: segT0 == null ? now : segT0, t1: now, text, conf: typeof conf === 'number' ? conf : null, alts: alts && alts.length > 1 ? alts.map(a => String(a || '').trim()) : null }); segT0 = null; };
  const end = err => { if (ended) return; ended = true; MIC.stopFn = null; micState(false); if (interim) seg(interim); resolveDone({ text: full(), events, marks, segs, err: err || '' }); };
  if (CL.dict && !CL.dictOff) {
    const d = CL.dict, lang = CL.dictLang || (store.settings.accent === 'gb' ? 'en-GB' : 'en-US');
    const offs = [];
    offs.push(d.onPartial(e => { const t = (e && e.text) || ''; if (t !== interim) { interim = t; if (t) emit(); } }));
    offs.push(d.onFinal(e => { const t = (e && e.text) || ''; if (t) { finals = (finals + ' ' + t).trim(); interim = ''; emit(); seg(t); } }));
    offs.push(d.onState(e => { if (e && e.state === 'idle' && !stopped && o.onPaused) o.onPaused((e && e.reason) || ''); }));
    const go = () => { let p; try { p = d.start({ language: lang }); } catch (e) { p = Promise.reject(e); } if (p && p.catch) p.catch(e => { const c = (e && e.code) || 'failed'; if (c === 'not_granted') CL.dictOff = true; if (!stopped && o.onPaused) o.onPaused(c); }); };
    const ctl = {
      done,
      resume: () => { if (!stopped && !d.active()) go(); },
      stop: () => {
        if (stopped) return done;
        stopped = true;
        Promise.resolve().then(() => d.stop()).catch(() => {}).then(() => setTimeout(() => { offs.forEach(f => { try { f(); } catch (e) { /* 무시 */ } }); end(''); }, 350));
        return done;
      },
    };
    MIC.stopFn = () => ctl.stop();
    micState(true);
    go();
    return ctl;
  }
  if (!SR_CLASS) { setTimeout(() => end('no-sr'), 0); return { done, stop: () => done, resume() {} }; }
  const rec = new SR_CLASS();
  rec.lang = store.settings.accent === 'gb' ? 'en-GB' : 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 3;
  rec.onresult = ev => {
    let tmp = '';
    const fin = [];
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) { finals = (finals + ' ' + r[0].transcript).trim(); fin.push(r); } else tmp += ' ' + r[0].transcript;
    }
    interim = tmp.trim();
    emit();
    for (const r of fin) seg(r[0].transcript, r[0].confidence, Array.from(r, a => a.transcript));
  };
  let fatal = '';
  rec.onerror = ev => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(ev.error)) { fatal = ev.error; stopped = true; } };
  rec.onend = () => {
    if (interim) { finals = (finals + ' ' + interim).trim(); seg(interim); interim = ''; }
    if (stopped) { end(fatal); return; }
    setTimeout(() => { if (stopped) { end(fatal); return; } try { rec.start(); } catch (e) { end('restart'); } }, 120);
  };
  const ctl = { done, resume() {}, stop: () => { if (!stopped) { stopped = true; try { rec.stop(); } catch (e) { end(''); } setTimeout(() => end(''), 2500); } return done; } };
  MIC.stopFn = () => ctl.stop();
  micState(true);
  try { rec.start(); } catch (e) { setTimeout(() => end('start'), 0); }
  return ctl;
}
