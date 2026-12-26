// ───────────────────────── 듣기: 마이크 → 앱 안 인식기(채점까지) 또는 브라우저 인식기 ─────────────────────────
// ㉮ 'own' 앱 안 인식기: 소리를 그대로 일꾼에게 흘려보낸다. 일꾼이 말이 끝난 곳을 찾아 채점 숫자를 돌려준다(src/asr/say-worker.js)
// ㉯ 'web' 브라우저의 음성 인식: 들린 글만 온다(소리는 구글·애플 서버로 간다). 휴대폰에 일본어 자료가 없으면 크롬 159까지는 아무 답도 없다
// ㉰ 'self' 스스로 확인: 마이크 없이 말해 보고 답을 견준다
const SR_CLASS = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const longOk = () => !DEV.mobile || (DEV.android && DEV.chrome >= 157);      // 한마디를 쉬며 말해도 끊기지 않는 크롬
function earEng() {
  const e = store.settings.eng;
  if (e === 'self') return 'self';
  if (e === 'web' && SR_CLASS) return 'web';
  if (ownOk() && ['have', 'boot', 'ok'].includes(KIT.st)) return 'own';      // 받는 동안에는 다른 길로
  return SR_CLASS ? 'web' : 'self';
}
const EAR_MSG = {
  'not-allowed': () => (DEV.android ? '마이크가 꺼져 있어요. 주소창 왼쪽 단추(설치한 앱은 아이콘을 길게 눌러 ‘앱 정보 → 권한’)에서 마이크를 허용해 주세요.' : '마이크가 꺼져 있어요. 주소창 왼쪽 단추(사이트 설정)에서 마이크를 ‘허용’으로 바꿔 주세요.'),
  'audio-capture': () => '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있는지 봐 주세요.',
  'service-not-allowed': () => '이 브라우저의 음성 인식은 쓸 수 없어요. 설정에서 앱 안 인식기를 받아 주세요.',
  'language-not-supported': () => '이 휴대폰에는 일본어 음성 인식 자료가 없어요. 설정에서 앱 안 인식기를 받으면 바로 쓸 수 있어요.',
  network: () => '음성 인식 서버에 닿지 않아요. 인터넷을 확인하거나 설정에서 앱 안 인식기를 받아 주세요.',
  silent: () => '브라우저의 음성 인식이 답하지 않아요(휴대폰에 일본어 자료가 없을 때 그래요). 설정에서 앱 안 인식기를 받아 주세요.',
  busy: () => '마이크나 음성 인식을 다른 곳에서 쓰고 있어요. 잠시 뒤 다시 눌러 주세요.',
  own: () => '앱 안 인식기가 멈췄어요. 다시 켜 볼게요.',
};
const earMsg = c => (EAR_MSG[c] || (() => '듣지 못했어요. 다시 눌러 주세요.'))();
const EAR = { gen: 0, cur: null, cx: null, stream: null, src: null, node: null, used: false, shutT: 0, fell: 0 };
async function pcmInto(cx) {                            // 소리 받는 토막 싣기. 파일로 연 판에서는 blob 주소를 못 싣는다 → data 주소로
  const u = URL.createObjectURL(new Blob([KIT_SRC.pcm], { type: 'text/javascript' }));
  try { await cx.audioWorklet.addModule(u); } catch (e) { await cx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(KIT_SRC.pcm)); }
  URL.revokeObjectURL(u);
}
function shutMic() {
  clearTimeout(EAR.shutT);
  try { if (EAR.src) EAR.src.disconnect(); if (EAR.node) EAR.node.disconnect(); } catch (e) { /* 무시 */ }
  if (EAR.stream) EAR.stream.getTracks().forEach(t => t.stop());
  if (EAR.cx && EAR.cx.state !== 'closed') EAR.cx.close().catch(() => {});
  Object.assign(EAR, { cx: null, stream: null, src: null, node: null, used: false });
}
// 마이크를 연다(열려 있으면 그대로). 덩이를 이어 말할 때 첫소리가 잘리지 않게 쓰고 나서 잠시 열어 둔다
async function openMic() {
  clearTimeout(EAR.shutT);
  if (EAR.node && EAR.stream && EAR.stream.getAudioTracks().some(t => t.readyState === 'live')) { if (EAR.cx.state !== 'running') await EAR.cx.resume().catch(() => {}); return ''; }
  shutMic();
  let cx; try { cx = new AC({ sampleRate: 16000, latencyHint: 'interactive' }); } catch (e) { cx = new AC(); }
  if (cx.state === 'suspended') cx.resume().catch(() => {});      // 누른 그 자리에서 열어야 한다
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    EAR.stream = stream; await pcmInto(cx);
    let src; try { src = cx.createMediaStreamSource(stream); } catch (e) { cx.close().catch(() => {}); cx = new AC(); await pcmInto(cx); src = cx.createMediaStreamSource(stream); }      // 표본율이 다르면 못 잇는 브라우저: 일꾼이 맞춘다
    const node = new AudioWorkletNode(cx, 'nihongo-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    src.connect(node); node.connect(cx.destination); Object.assign(EAR, { cx, src, node, used: false });
    if (cx.state === 'suspended') cx.resume().catch(() => {});
    return '';
  } catch (e) {
    cx.close().catch(() => {}); shutMic(); const n = e && e.name;
    return n === 'NotAllowedError' || n === 'SecurityError' ? 'not-allowed' : n === 'NotFoundError' || n === 'NotReadableError' || n === 'OverconstrainedError' ? 'audio-capture' : 'busy';
  }
}
const restMic = ms => { clearTimeout(EAR.shutT); EAR.shutT = setTimeout(() => { if (!EAR.cur) shutMic(); }, ms); };
// 듣기 하나. o { task 일꾼에게 물을 것, wait 말을 기다리는 시간, rest 이만큼 쉬면 끝, max 가장 길게, onState(st, lv, talk), onTri(r) → true 면 그 결과로 끝, hold 끝난 뒤 마이크를 열어 둘 시간 }
//  after 앞 듣기의 번호(이어서 들을 때), keep 다음 듣기로 이어질 것
//  st: 'load' 인식기 켜는 중 · 'open' 마이크 여는 중 · 'on' 듣는 중 · 'busy' 채점 중 · 'off'
// → { r 숫자들 } · { alts 들린 글들 } · { none } 말이 없음 · { cancel } · { err, msg }
function listen(o) {
  stopListen(true); TTS.stop();
  const eng = earEng(), me = { gen: ++EAR.gen, over: false, o, stop: null, cancel: null, t0: Date.now() };
  EAR.cur = me;
  const p = new Promise(res => { me.finish = x => { if (me.over) return; me.over = true; if (me.off) me.off(!!x.r); if (EAR.cur === me) EAR.cur = null; o.onState('off', 0, false); res(x); }; });
  me.cancel = () => me.finish({ cancel: true });
  (eng === 'own' ? hearOwn : hearWeb)(me, o); p.gen = me.gen;
  return p;
}
// 그만 듣기. now 면 버리고, 아니면 말한 데까지 채점한다
function stopListen(now) { const me = EAR.cur; if (!me) return; if (now || !me.stop) me.cancel(); else me.stop(); }
async function hearOwn(me, o) {
  const st = (s, lv = 0, talk = false) => { if (!me.over) o.onState(s, lv, talk); };
  let live = 0, busy = false, timer = 0;
  const hear = m => {
    if (me.over) return;
    if (m.fail) { KIT.err = m.fail; kitDrop(); if (++EAR.fell > 2) KIT.st = 'bad'; else kitLoad(); kitPaint(); me.finish({ err: 'own', msg: earMsg('own') }); return; }
    if (m.gen !== me.gen) return;
    live = Date.now();
    if (m.lv != null) { st(busy ? 'busy' : 'on', m.lv, m.talk); if (m.talk) busy = false; return; }
    if (m.busy) { busy = true; st('busy'); return; }
    if (m.tri) { busy = false; if (o.onTri && o.onTri(m.tri)) me.finish({ r: m.tri }, true); else st('on'); return; }
    if (m.none) { me.finish({ none: true }); return; }
    if (m.done) { EAR.fell = 0; me.finish({ r: m.done }); }
  };
  me.off = got => { clearInterval(timer); if (KIT.hear === hear) KIT.hear = null; if (KIT.w && !(got && o.keep)) KIT.w.postMessage({ drop: me.gen }); restMic(o.hold || 9000); kitRest(); };
  me.stop = () => { if (KIT.st === 'ok' && KIT.w && live) { st('busy'); KIT.w.postMessage({ end: me.gen }); } else me.cancel(); };
  st(KIT.st === 'ok' ? 'open' : 'load');
  const [err] = await Promise.all([openMic(), KIT.st === 'ok' ? true : kitLoad()]);
  if (me.over) { restMic(9000); return; }
  if (err) { me.finish({ err, msg: earMsg(err) }); return; }
  if (KIT.st !== 'ok') { me.finish({ err: 'own', msg: '앱 안 인식기를 켜지 못했어요. 설정의 ‘알아듣기’에서 다시 켜 볼 수 있어요.' }); return; }
  KIT.hear = hear;
  const ch = new MessageChannel();
  KIT.w.postMessage({ open: { gen: me.gen, rate: EAR.cx.sampleRate, port: ch.port1, task: o.task, wait: o.wait || 9, rest: o.rest || store.settings.rest, max: o.max || 16, stale: EAR.used && !o.after, after: o.after || 0, keep: !!o.keep } }, [ch.port1]);
  EAR.node.port.postMessage(ch.port2, [ch.port2]); EAR.used = true;
  const t1 = Date.now();
  timer = setInterval(() => {
    if (EAR.cx && EAR.cx.state !== 'running' && EAR.cx.state !== 'closed') EAR.cx.resume().catch(() => {});
    if (!live && Date.now() - t1 > 8000) { shutMic(); me.finish({ err: 'busy', msg: earMsg('busy') }); }      // 소리가 하나도 오지 않음
    else if (live && Date.now() - live > 45000) { kitDrop(); me.finish({ err: 'own', msg: '채점이 너무 오래 걸려 멈췄어요. 다시 눌러 주세요.' }); }
  }, 500);
}
function hearWeb(me, o) {
  let rec = null, alts = [], last = 0, opened = 0, sound = false, err = '', timer = 0; const LONG = longOk(), rest = (o.rest || store.settings.rest) * 1000 + 300;
  const end = () => { if (me.over) return; if (alts.length) me.finish({ alts }); else if (err && err !== 'no-speech' && err !== 'aborted') me.finish({ err, msg: earMsg(err) }); else me.finish(sound || err === 'no-speech' || opened ? { none: true } : { err: 'silent', msg: earMsg('silent') }); };
  me.off = () => { clearInterval(timer); if (rec) { rec.onresult = rec.onerror = rec.onend = rec.onstart = rec.onaudiostart = rec.onspeechstart = null; try { rec.abort(); } catch (e) { /* 무시 */ } } };
  me.stop = () => { o.onState('busy', 0, false); try { rec.stop(); } catch (e) { end(); } setTimeout(end, 1800); };
  o.onState('open', 0, false);
  try {
    rec = new SR_CLASS(); rec.lang = 'ja-JP'; rec.continuous = LONG; rec.interimResults = true; rec.maxAlternatives = 5;
    rec.onaudiostart = () => { opened = Date.now(); o.onState('on', 0.15, false); };
    rec.onspeechstart = () => { sound = true; o.onState('on', 0.6, true); };
    rec.onresult = ev => {
      const rs = [...ev.results]; let list = [''];
      for (const r of rs) { const cs = [...r].map(x => String(x.transcript || '')); list = list.flatMap(a => cs.map(b => a + b)).slice(0, 6); }
      if (list.some(x => x.trim())) { alts = list; last = Date.now(); o.onState('on', 0.6, true); }
      if (!LONG && rs.length && rs[rs.length - 1].isFinal) setTimeout(end, 120);
    };
    rec.onerror = ev => { err = (ev && ev.error) || 'error'; };
    rec.onend = end;
    rec.start();
  } catch (e) { me.finish({ err: 'service-not-allowed', msg: earMsg('service-not-allowed') }); return; }
  timer = setInterval(() => { const n = Date.now(); if (LONG && last && n - last > rest) me.stop(); else if (!last && n - me.t0 > (o.wait || 9) * 1000) end(); else if (n - me.t0 > (o.max || 16) * 1000 + 4000) end(); }, 150);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { stopListen(true); shutMic(); } });

// 말하는 동안 화면이 꺼지지 않게
const AWAKE = { want: false, lock: null };
async function keepAwake(on) {
  AWAKE.want = on;
  if (!on) { const l = AWAKE.lock; AWAKE.lock = null; if (l) l.release().catch(() => {}); return; }
  if (AWAKE.lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { const l = await navigator.wakeLock.request('screen'); if (!AWAKE.want) { l.release().catch(() => {}); return; } AWAKE.lock = l; l.addEventListener('release', () => { if (AWAKE.lock === l) AWAKE.lock = null; }); } catch (e) { AWAKE.lock = null; }
}
document.addEventListener('visibilitychange', () => { if (AWAKE.want && document.visibilityState === 'visible') keepAwake(true); });

// ── 마이크 단추 ── o { T taskOf 결과 · pair 짝, task 넘길 것(없으면 T.task), small, hint, wait, onResult(판정, 온 것), onFail(온 것), label }
// 판정: 앱 안 인식기는 judgeOf, 브라우저 인식기는 judgeText. 짝은 { ok, unsure, other, heard }
const strictNow = () => store.settings.strict;
const gradeOf = (o, x) => (o.pair ? (x.r ? judgePair(x.r, o.bar || 0, strictNow()) : pairText(o.pair, x.alts)) : x.r ? judgeOf(x.r.alt ? o.more[x.r.alt - 1] : o.T, x.r, strictNow(), easeOf(o.T.s.of || o.T.s)) : judgeText(o.T, x.alts, strictNow()));
function pairText(P, alts) { const has = L => alts.some(t => L.some(w => heardKana(t) === heardKana(w))); const a = has(P.a), b = has(P.b); return { ok: a, unsure: !a && !b, other: !a && b, heard: alts[0] || '' }; }
function micButton(o) {
  const btn = h('button', { class: 'mic', type: 'button', 'aria-label': o.label || '말하기' }), hint = h('p', { class: 'michint', role: 'status' }), wrap = h('div', { class: 'micwrap' + (o.small ? ' small' : '') }, btn, hint);
  const M = { el: wrap, btn, st: 'off', busyBy: null };
  const say = t => { hint.textContent = t; if (o.onHint) o.onHint(t); };
  const paint = (st, lv, talk) => {
    M.st = st; btn.classList.toggle('on', st === 'on'); btn.classList.toggle('busy', st === 'busy' || st === 'open' || st === 'load'); btn.style.setProperty('--lv', st === 'on' ? lv.toFixed(2) : 0);
    const want = st === 'on' ? 'stop' : 'mic'; if (btn.dataset.ic !== want) { btn.dataset.ic = want; btn.innerHTML = ic(want, o.small ? 22 : 38); }
    btn.setAttribute('aria-pressed', String(st === 'on'));
    if (st === 'on') { if (M.said !== 'on') { M.said = 'on'; buzz(12); say(o.onText || '지금 말하세요'); } } else if (st === 'busy') { M.said = st; say('채점하는 중'); } else if (st === 'open') { M.said = st; say('마이크를 여는 중'); } else if (st === 'load') { M.said = st; say('인식기를 켜는 중(처음 한 번 몇 초)'); } else { M.said = ''; say(o.hint || '누르고 말하기'); }
  };
  M.start = async on => {      // on: 앞 듣기에 바로 이어서
    if (M.st !== 'off') return;
    const task = o.pair ? { pair: o.pair } : o.more ? Object.assign({ more: o.more.map(t => t.task) }, o.T.task) : o.T.task;
    const p = listen({ task, after: on ? M.gen : 0, keep: o.keep, wait: o.wait, rest: o.rest, max: o.max, hold: o.hold, onState: (s, lv, talk) => { if (wrap.isConnected) paint(s, lv, talk); }, onTri: r => { const v = gradeOf(o, { r }); return o.pair ? v.ok && !v.unsure : v.good && !v.chunks.some(c => c.dim); } });
    M.gen = p.gen; const x = await p;
    if (!wrap.isConnected) return;
    paint('off', 0, false);
    if (x.cancel) return;
    if (x.err) { say(x.msg); hint.classList.add('bad'); if (o.onFail) o.onFail(x); return; }
    hint.classList.remove('bad');
    if (x.none) { say('말소리가 들리지 않았어요. 다시 눌러 주세요.'); if (o.onFail) o.onFail(x); return; }
    logToday().said++; save();
    o.onResult(gradeOf(o, x), x);
  };
  btn.addEventListener('click', () => { if (M.st === 'off') M.start(false); else if (M.st === 'on') stopListen(); else stopListen(true); });
  paint('off', 0, false);
  return M;
}
