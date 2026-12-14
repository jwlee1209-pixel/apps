// ───────────────────────── 마이크: 음성 인식(채점) · 녹음(억양 비교) ─────────────────────────
// 음성 인식은 브라우저 기능(크롬·엣지·사파리)을 쓴다. 크롬은 소리를 구글 인식 서버로 보내 글로 바꾼다(인터넷 필요).
// 녹음은 이 기기 안에서만: 다시 듣기와 높낮이 재기에 쓰고 어디에도 보내지 않는다.
const SR_CLASS = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
const canListen = () => !!SR_CLASS;
const canRecord = () => typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== 'undefined';
const MIC = { rec: null, on: false, watch: new Set() };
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
function stopListen() { if (MIC.rec) try { MIC.rec.stop(); } catch (e) { /* 무시 */ } }
// 한 번 듣기: { alts 후보 글(최대 5), err, msg }. o.onPartial(글) 로 듣는 중의 글
function listen(o = {}) {
  stopSpeak();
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
    rec.onresult = ev => {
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
