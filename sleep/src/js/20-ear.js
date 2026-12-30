// ───────────────────────── 코골이 듣기: 마이크와 일꾼 ─────────────────────────
// 가려내는 일은 src/ear/ear-worker.js 가 한다. 여기서는 마이크를 열고, 일꾼을 켜고, 돌려받은 것을 그 밤의 기록에 적는다
//  · 소리는 이 기기 밖으로 나가지 않는다. 들을 수 있게 남기는 것은 하룻밤에 짧은 도막 열여섯까지(끊긴 곳 여덟, 한 시간에 하나씩 크게 곤 것)
//  · 휴대폰은 화면이 꺼지거나 다른 앱으로 가면 마이크를 끊을 수 있다 → 검은 화면으로 켜 두고, 끊긴 동안은 듣지 못한 것으로 적는다
const KIT_SRC = '@KIT@';      // build.js 가 채운다: { ear 일꾼 코드, files: { 이름: { n, sha } } }
const EAR = { st: '', why: '', w: null, ctx: null, mic: null, node: null, n: null, masked: false, over: null, retry: 0, run: 0, ms: 0, peek: null, id: 0 };      // st '' 꺼짐·load 켜는 중·on 듣는 중·bad 안 됨
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
const earCan = () => SIMD && !!(KIT_SRC.ear && window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const EAR_MSG = {
  no: '이 브라우저에서는 코골이 듣기를 쓸 수 없어요. 크롬에서 열어 주세요.', deny: '마이크가 꺼져 있어요. 크롬에서 이 앱의 주소를 열고, 주소창 왼쪽 단추에서 마이크를 ‘허용’으로 바꿔 주세요.',
  mic: '마이크를 열지 못했어요. 다른 앱이 쓰고 있지 않은지 확인해 주세요.', kit: '코골이를 가려내는 파일을 받지 못했어요. 인터넷이 될 때 한 번 켜 두면 그 뒤로는 받지 않아도 돼요.', run: '코골이 듣기가 도중에 멈췄어요.' };
const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function kitFile(name) {
  const f = KIT_SRC.files[name], url = `ear/${name}?${f.sha.slice(0, 12)}`;
  let c = null, r = null, fresh = false;
  try { c = await caches.open('danjam-ear'); r = await c.match(url); } catch (e) { c = null; }
  if (!r) { r = await fetch(url); if (!r.ok) throw new Error('받지 못함'); fresh = true; }
  const u = new Uint8Array(await r.arrayBuffer());
  if (fresh) {
    if (hexOf(await crypto.subtle.digest('SHA-256', u)) !== f.sha) throw new Error('받은 것이 상했음');
    if (c) try { for (const k of await c.keys()) if (new URL(k.url).pathname.endsWith('/' + name)) await c.delete(k); await c.put(url, new Response(u)); } catch (e) { /* 이번만 */ }
  }
  return u[0] === 0x1f && u[1] === 0x8b ? new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : u;
}
// 일꾼을 미리 켜 둔다(저녁에 앱을 열어 두면 누울 때 기다리지 않는다)
let kitP = null;
function earKit() {
  if (EAR.w) return Promise.resolve(true);
  if (kitP) return kitP;
  kitP = (async () => {
    const [ort, wasm, net] = await Promise.all(['ort.mjs', 'ort.bin', 'yamnet.bin'].map(kitFile));
    const u = URL.createObjectURL(new Blob([KIT_SRC.ear], { type: 'text/javascript' })), w = new Worker(u);
    try {
      await new Promise((ok, no) => {
        const t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 60000);
        w.onmessage = e => { if (e.data.ready) { clearTimeout(t); EAR.ms = e.data.ms; ok(); } else if (e.data.fail) { clearTimeout(t); no(new Error(e.data.fail)); } };
        w.onerror = e => { clearTimeout(t); no(new Error(e.message || '일꾼을 켜지 못함')); };
        w.postMessage({ kit: { ort, wasm: wasm.buffer, net: net.buffer } }, [wasm.buffer, net.buffer]);
      });
    } catch (e) { w.terminate(); throw e; } finally { URL.revokeObjectURL(u); }
    w.onmessage = e => earMsg(e.data);
    w.onerror = () => earBad('run');
    EAR.w = w;
    return true;
  })().finally(() => { kitP = null; });
  return kitP;
}
const PCM = `registerProcessor('danjam-pcm', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(8192); this.n = 0; this.port.onmessage = e => { this.out = e.data; }; }
  process(ins) { const c = ins[0]; if (!this.out || !c || !c.length) return true; for (let i = 0; i < c[0].length; i++) { this.b[this.n++] = c[0][i]; if (this.n === 8192) { this.out.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(8192); this.n = 0; } } return true; }
});`;
// 통역 앱들이 마이크를 쥐고 있으면 놓게 한다(그 앱들과의 약속: 이름 interp-mic, 꼴 { take }·{ gave })
const MIC_LINE = (() => { try { return new BroadcastChannel('interp-mic'); } catch (e) { return null; } })();
if (MIC_LINE) MIC_LINE.onmessage = e => { const m = e.data || {}; if (m.take && m.take !== 'sleep' && EAR.mic) { earDrop(); EAR.st = 'load'; MIC_LINE.postMessage({ gave: 'sleep' }); EAR.retry = Date.now() + 20 * MIN; } };
// 듣기 시작. n 적을 밤, peek 시험해 보기(기록하지 않고 들은 것을 알려 준다)
async function earStart(n, peek) {
  const id = ++EAR.id;
  EAR.n = n; EAR.peek = peek || null; EAR.why = '';
  if (!earCan()) return earBad('no');
  EAR.st = 'load';
  try { await earOpen(); } catch (e) { return earBad(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'deny' : 'mic'); }
  try { await earKit(); } catch (e) { return earBad('kit'); }
  if (id !== EAR.id) return false;
  earWire();
  EAR.st = 'on'; EAR.retry = 0;
  if (n && !n.ear) { n.ear = { min: [], gap: [] }; n.earAt = Date.now(); }
  return true;
}
async function earOpen() {
  if (EAR.mic) return;
  if (MIC_LINE) MIC_LINE.postMessage({ take: 'sleep' });
  // 울림·잡음 없애기와 크기 맞추기를 끈다: 켜져 있으면 휴대폰이 코골이를 잡음으로 보고 지우고, 스피커 소리도 통화처럼 바뀐다
  const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  EAR.mic = s;
  const t = s.getAudioTracks()[0];
  t.onended = () => { if (EAR.mic === s) { earDrop(); EAR.retry = Date.now() + 5000; } };
}
function earWire() {
  const c = EAR.ctx = new AC({ latencyHint: 'playback' }), my = EAR.id, u = URL.createObjectURL(new Blob([PCM], { type: 'text/javascript' }));
  c.audioWorklet.addModule(u).then(() => {
    URL.revokeObjectURL(u);
    if (my !== EAR.id || EAR.ctx !== c || !EAR.mic) { c.close().catch(() => {}); return; }
    const src = c.createMediaStreamSource(EAR.mic), nd = EAR.node = new AudioWorkletNode(c, 'danjam-pcm', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }), z = c.createGain(), ch = new MessageChannel();
    z.gain.value = 0; src.connect(nd); nd.connect(z); z.connect(c.destination);
    nd.port.postMessage(ch.port1, [ch.port1]);
    EAR.t0 = EAR.n && EAR.n.earAt || Date.now(); EAR.run = Date.now();      // run: 하룻밤에 여러 번 켜져도 남긴 소리의 이름이 겹치지 않게
    EAR.w.postMessage({ open: { rate: c.sampleRate, port: ch.port2, t: EAR.t0, tell: !!EAR.peek } }, [ch.port2]);
    if (EAR.masked) EAR.w.postMessage({ mask: true });
    c.onstatechange = () => { if (EAR.ctx === c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); };
  }).catch(() => { if (EAR.ctx === c) earBad('run'); });
}
EAR.mask = on => { EAR.masked = on; if (EAR.w && EAR.st === 'on') EAR.w.postMessage({ mask: on }); };
function earMsg(m) {
  const n = EAR.n;
  if (m.fail) { earBad('run'); return; }
  if (m.over) { if (EAR.over) EAR.over(m.over); return; }
  if (EAR.peek) { EAR.peek(m); return; }
  if (!n || !n.ear) return;
  if (m.min) {
    const a = [m.min.i, m.min.sec, m.min.mask, m.min.fl, m.min.sn, m.min.n, m.min.gp], old = n.ear.min.find(x => x[0] === a[0]);
    if (old) { for (const k of [1, 2, 4, 5, 6]) old[k] += a[k]; if (a[3] != null) old[3] = a[3]; } else n.ear.min.push(a);
    putNight(n);
  }
  if (m.gap) n.ear.gap.push([m.gap.t, m.gap.d, m.gap.up]);
  if (m.clip) { const c = m.clip, key = id => `${n.id}#${EAR.run}.${id}`; if ((n.ear.cn = (n.ear.cn || 0) + 1) > 40) return; if (c.drop) dropClips(x => x.key === key(c.drop)); putClip({ key: key(c.id), night: n.id, kind: c.kind, t: c.t, d: c.d, sec: c.sec, up: c.up, u8: c.u8 }); }
}
function earDrop() {
  if (EAR.mic) { for (const t of EAR.mic.getTracks()) { t.onended = null; t.stop(); } EAR.mic = null; }
  if (EAR.ctx) { const c = EAR.ctx; EAR.ctx = null; c.close().catch(() => {}); }
  EAR.node = null;
}
function earBad(why) { EAR.st = 'bad'; EAR.why = why; earDrop(); if (why === 'run' && EAR.w) { EAR.w.terminate(); EAR.w = null; EAR.retry = Date.now() + 30000; } return false; }
// 듣기를 마친다: 남은 소리까지 세고 난 뒤에(길어도 4초)
async function earEnd() {
  EAR.id++; EAR.retry = 0;
  const on = EAR.st === 'on' && EAR.w;
  earDrop();
  if (on) await new Promise(r => { const t = setTimeout(r, 4000); EAR.over = () => { clearTimeout(t); r(); }; EAR.w.postMessage({ end: true }); });
  EAR.over = null; EAR.st = ''; EAR.n = null; EAR.peek = null; EAR.masked = false;
  if (EAR.w) { EAR.w.terminate(); EAR.w = null; }      // 낮 동안 기억 자리를 비운다
}
// 밤 화면이 5초마다 부른다: 마이크가 끊겼으면 다시 연다(화면이 보일 때만)
async function earCare() {
  if (!EAR.n || document.visibilityState !== 'visible') return;
  if (EAR.ctx && EAR.ctx.state !== 'running') EAR.ctx.resume().catch(() => {});
  if (!EAR.retry || Date.now() < EAR.retry || EAR.st === 'bad' && EAR.why !== 'run') return;
  EAR.retry = Date.now() + 60000;
  const n = EAR.n;
  if (EAR.w) EAR.w.postMessage({ end: true });
  await earStart(n);
}
const earText = () => (EAR.st === 'on' ? '코골이를 듣고 있어요' : EAR.st === 'load' ? '코골이 듣기를 켜는 중' : EAR.st === 'bad' ? EAR_MSG[EAR.why] || '' : '');
// ── 남겨 둔 소리 듣기 ──
const unMu = (() => { const t = new Float32Array(256); for (let i = 0; i < 256; i++) { const u = ~i & 255, s = u & 0x80, e = (u >> 4) & 7, m = u & 15, v = ((m << 3) + 132 << e) - 132; t[i] = (s ? -v : v) / 32768; } return t; })();
const HEAR = { s: null, key: '' };
function clipStop() { if (HEAR.s) { try { HEAR.s.onended = null; HEAR.s.stop(); } catch (e) { /* 이미 */ } } HEAR.s = null; HEAR.key = ''; sndPaint(); }
function clipPlay(c) {
  const same = HEAR.key === c.key; clipStop(); if (same) return;
  sndStop(0.2);
  const x = sndCtx(), b = x.createBuffer(1, c.u8.length, 16000), d = b.getChannelData(0), s = x.createBufferSource(), g = x.createGain();
  for (let i = 0; i < d.length; i++) d[i] = unMu[c.u8[i]];
  s.buffer = b; g.gain.value = 0.9; s.connect(g); g.connect(x.destination); s.onended = () => { if (HEAR.s === s) clipStop(); }; s.start();
  HEAR.s = s; HEAR.key = c.key; sndPaint();
}
function wavOf(c) {
  const n = c.u8.length, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((q, i) => b.setUint8(o + i, q.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(unMu[c.u8[i]] * 32767), true);
  return b.buffer;
}
