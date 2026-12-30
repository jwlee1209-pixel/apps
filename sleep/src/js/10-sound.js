// ───────────────────────── 밤에 듣는 소리 ─────────────────────────
// 이야기와 안내 말은 미리 만들어 둔 목소리 파일(웹 판의 audio/ 에서 받아 Cache ‘danjam-audio’ 에 둔다 → 그 뒤로는 인터넷이 없어도), 바람·모닥불 같은 소리는 이 기기 안에서 만든다(50-synth.js)
//  · 정해 둔 시간이 되면 천천히 작아지다가 꺼진다. 밤새 틀어 두지 않는다
//  · 소리가 나는 동안에는 코골이를 세지 않는다(EAR.mask)
const AUDIO = '@AUDIO@';      // build.js 가 채운다: { stories: [{ id, title, sub, sec, file, at }], words }
const SYNTH_SRC = '@SYNTH@';  // 소리 만드는 일꾼의 코드(50-synth.js)
const AC = window.AudioContext || window.webkitAudioContext;
const STORY = AUDIO.stories || [], TALES = STORY.filter(s => !['body', 'breath', 'words', 'wordlist'].includes(s.id)).map(s => s.id);
const storyOf = id => STORY.find(s => s.id === id) || null;
const SND = { noise: '', miss: false, word: '', ctx: null, out: null, on: false, gen: 0, kind: '', what: '', nodes: [], el: null, end: 0, from: 0, heard: [], tick: 0, watch: new Set(), fade: 0 };
const sndPaint = () => { for (const f of [...SND.watch]) f(); };
function sndCtx() {
  if (!SND.ctx) {
    const c = SND.ctx = new AC({ latencyHint: 'playback' }), lim = c.createDynamicsCompressor();
    lim.threshold.value = -8; lim.ratio.value = 8; lim.attack.value = 0.005; lim.release.value = 0.2;
    SND.out = c.createGain(); SND.out.gain.value = 0; SND.out.connect(lim); lim.connect(c.destination);
  }
  if (SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {});
  return SND.ctx;
}
const volOf = v => Math.pow(v, 1.7) * 2.2;      // 고른 크기(0~1)를 귀에 고르게 들리는 세기로
// ── 만드는 소리: 일꾼이 만들어 두고 되쓴다(48초짜리를 화면에서 만들면 휴대폰이 잠깐 멈춘다)
const NOISE = { have: new Map(), wait: new Map(), w: null, id: 0 };
function makeNoise(id) {
  if (NOISE.have.has(id)) return Promise.resolve(NOISE.have.get(id));
  if (NOISE.wait.has(id)) return NOISE.wait.get(id);
  const p = new Promise((ok, no) => {
    try {
      if (!NOISE.w) { const u = URL.createObjectURL(new Blob([SYNTH_SRC], { type: 'text/javascript' })); NOISE.w = new Worker(u); NOISE.q = new Map(); NOISE.w.onmessage = e => { const f = NOISE.q.get(e.data.n); NOISE.q.delete(e.data.n); if (f) f(e.data.ch); }; setTimeout(() => URL.revokeObjectURL(u), 10000); }
      const n = ++NOISE.id, t = setTimeout(() => no(new Error('늦음')), 20000);
      NOISE.q.set(n, ch => { clearTimeout(t); const b = sndCtx().createBuffer(ch.length, ch[0].length, 24000); ch.forEach((c, i) => b.copyToChannel(c, i)); NOISE.have.set(id, b); ok(b); });
      NOISE.w.postMessage({ n, id, rate: 24000 });
    } catch (e) { no(e); }
  }).finally(() => NOISE.wait.delete(id));
  NOISE.wait.set(id, p);
  return p;
}
// ── 목소리 파일 ──
const AUD = { store: 'danjam-audio', got: new Map(), busy: null, done: 0, all: 0, err: '' };
const audUrl = (id, v) => { const s = storyOf(id), f = s && s.file && s.file[v]; return f ? `audio/${v}-${id}.webm?${f.sha}` : ''; };
async function audBlob(id, v = S().voice) {
  const url = audUrl(id, v);
  if (!url) throw new Error('없는 이야기');
  if (AUD.got.has(url)) return AUD.got.get(url);
  let c = null, r = null;
  try { c = await caches.open(AUD.store); r = await c.match(url); } catch (e) { c = null; }
  if (!r) { r = await fetch(url); if (!r.ok) throw new Error('받지 못함 ' + r.status); if (c) try { await c.put(url, r.clone()); } catch (e) { /* 저장 공간이 없으면 이번만 */ } }
  const b = await r.blob();
  if (AUD.got.size > 3) AUD.got.delete(AUD.got.keys().next().value);
  AUD.got.set(url, b);
  return b;
}
async function audHave(v = S().voice) { try { const c = await caches.open(AUD.store), keys = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/').pop() + new URL(r.url).search)); return STORY.filter(s => keys.has(audUrl(s.id, v).replace('audio/', ''))).length; } catch (e) { return 0; } }
const audSize = (v = S().voice) => STORY.reduce((n, s) => n + ((s.file && s.file[v] && s.file[v].n) || 0), 0);
// 고른 목소리의 것을 모두 받아 둔다. 휴대폰 데이터로 이어져 있으면 먼저 묻는다(force 면 묻지 않음)
const onCell = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
function audAll(force) {
  if (AUD.busy || !STORY.length || (!force && onCell())) return AUD.busy || Promise.resolve(false);
  const v = S().voice;
  AUD.busy = (async () => {
    AUD.err = ''; AUD.all = STORY.length; AUD.done = 0;
    try { const c = await caches.open(AUD.store), live = new Set(['f', 'm'].flatMap(x => STORY.map(s => audUrl(s.id, x)))); for (const r of await c.keys()) if (!live.has('audio/' + new URL(r.url).pathname.split('/').pop() + new URL(r.url).search)) await c.delete(r); } catch (e) { /* 다음에 */ }
    for (const s of STORY) { try { await audBlob(s.id, v); AUD.done++; } catch (e) { AUD.err = netOff() ? '인터넷이 없어 받지 못했어요.' : '받다가 멈췄어요. 잠시 뒤 다시 해 보세요.'; break; } sndPaint(); }
    AUD.got.clear(); AUD.busy = null; sndPaint();
    return !AUD.err;
  })();
  return AUD.busy;
}
const netOff = () => navigator.onLine === false;
// ── 틀기 ──
//  o: { kind, id 이야기를 콕 집어서, mins 저절로 꺼지는 때(0 이면 그 이야기가 끝날 때까지), noise, first 누울 때 }
async function sndPlay(o = {}) {
  const c = sndCtx(), g = ++SND.gen, kind = o.kind || S().play, mins = o.mins == null ? S().mins : o.mins;
  sndDrop(0.25);
  Object.assign(SND, { on: true, kind, what: '', miss: false, noise: o.noise || S().noise, end: mins ? Date.now() + mins * MIN : 0, from: Date.now(), fade: 0 });
  if (typeof EAR !== 'undefined') EAR.mask(true);
  level(volOf(S().vol), 0.8);
  clearInterval(SND.tick); SND.tick = setInterval(sndTick, 1000);
  sndPaint();
  const live = () => g === SND.gen && SND.on;
  try {
    if (kind === 'noise') { await loopNoise(SND.noise, 1, live); return; }
    if (kind !== 'breath' && S().under) loopNoise(S().noise, 0.2, live).catch(() => {});
    if (kind === 'story') { let id = o.id || nextStory(TALES, SND.heard, store.seen); while (live()) { SND.what = id; if (!SND.heard.includes(id)) SND.heard.push(id); store.seen[id] = Date.now(); save(); sndPaint(); await voice(id, live); if (!live()) return; if (!SND.end) { sndStop(2); return; } if (SND.end - Date.now() < 90000) return; await nap(5000); id = nextStory(TALES, SND.heard, store.seen); } } else if (kind === 'body') { SND.what = 'body'; sndPaint(); await voice('body', live); if (live() && !SND.end) sndStop(3); } else if (kind === 'breath') { SND.what = 'breath'; sndPaint(); await voice('breath', live).catch(() => {}); if (live()) breathe(live); } else if (kind === 'words') { SND.what = 'words'; sndPaint(); await voice('words', live); if (live()) await wordsRun(live); }
  } catch (e) {
    if (!live()) return;
    // 목소리를 받지 못했으면(인터넷이 없고 받아 둔 것도 없음) 소리만이라도
    SND.kind = 'noise'; SND.what = ''; SND.miss = true; sndPaint();
    loopNoise(S().noise, 1, live).catch(() => {});
  }
}
const nap = ms => new Promise(r => setTimeout(r, ms));
function level(v, sec) { const p = SND.out.gain, t = SND.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(Math.max(p.value, 0.0001), t); p.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + sec); }
async function loopNoise(id, gain, live) {
  const b = await makeNoise(id);
  if (!live()) return;
  const c = SND.ctx, s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.linearRampToValueAtTime(gain, c.currentTime + 2.5); s.connect(g); g.connect(SND.out); s.start(0, Math.random() * b.duration * 0.5);
  SND.nodes.push({ stop: () => { try { s.stop(); } catch (e) { /* 이미 */ } g.disconnect(); }, g });
}
// 목소리 파일 하나를 끝까지
async function voice(id, live) {
  const b = await audBlob(id);
  if (!live()) return;
  if (!SND.el) { SND.el = new Audio(); SND.el.preload = 'auto'; const s = SND.ctx.createMediaElementSource(SND.el); SND.vg = SND.ctx.createGain(); s.connect(SND.vg); SND.vg.connect(SND.out); }
  const el = SND.el, u = URL.createObjectURL(b);
  SND.vg.gain.cancelScheduledValues(SND.ctx.currentTime); SND.vg.gain.value = 1;
  await new Promise((ok, no) => {
    const fin = f => () => { el.onended = el.onerror = el.onpause = null; URL.revokeObjectURL(u); f(); };
    el.onended = fin(ok); el.onerror = fin(() => no(new Error('소리를 틀지 못함'))); el.onpause = () => { if (!live()) fin(ok)(); };
    el.src = u; el.play().catch(e => { if (live()) fin(() => no(e))(); else fin(ok)(); });
  });
}
function breathe(live) {
  const c = SND.ctx, y = breathOf(24000), b = c.createBuffer(1, y.length, 24000), s = c.createBufferSource(), g = c.createGain();
  b.copyToChannel(y, 0); s.buffer = b; s.loop = true; g.gain.value = 1.15; s.connect(g); g.connect(SND.out); s.start();
  SND.nodes.push({ stop: () => { try { s.stop(); } catch (e) { /* 이미 */ } g.disconnect(); }, g });
}
let wordBuf = { v: '', b: null };
async function wordsRun(live) {
  const v = S().voice, at = storyOf('wordlist').at[v];
  if (wordBuf.v !== v) wordBuf = { v, b: await SND.ctx.decodeAudioData(await (await audBlob('wordlist')).arrayBuffer()) };
  const order = wordOrder(AUDIO.words, Math.random);
  for (let k = 0; live(); k = (k + 1) % order.length) {
    const [a, d] = at[order[k]], s = SND.ctx.createBufferSource(), g = SND.ctx.createGain();
    SND.word = AUDIO.words[order[k]];
    s.buffer = wordBuf.b; s.connect(g); g.connect(SND.out); s.start(0, a, d + 0.05);
    await nap(wordGap((Date.now() - SND.from) / MIN) * 1000);
  }
}
// 1초마다: 끝나기 앞의 몇 분은 천천히 작아진다
function sndTick() {
  if (!SND.on) { clearInterval(SND.tick); return; }
  if (SND.end) {
    const left = SND.end - Date.now(), len = Math.min(4 * MIN, (SND.end - SND.from) * 0.3);
    if (left <= 0) { sndStop(1); return; }
    if (left <= len && !SND.fade) { SND.fade = 1; level(0.0025, left / 1000); }
  }
}
function sndDrop(sec) {
  const old = SND.nodes; SND.nodes = [];
  for (const n of old) { n.g.gain.cancelScheduledValues(SND.ctx.currentTime); n.g.gain.setTargetAtTime(0, SND.ctx.currentTime, sec / 3); setTimeout(() => n.stop(), sec * 1000 + 100); }
  if (SND.el && !SND.el.paused) SND.el.pause();
}
function sndStop(sec = 0.6) {
  if (!SND.on) return;
  SND.on = false; SND.gen++; clearInterval(SND.tick);
  level(0.0001, sec);
  const g = SND.gen; setTimeout(() => { if (SND.gen === g) { sndDrop(0.05); if (typeof EAR !== 'undefined') setTimeout(() => { if (!SND.on) EAR.mask(false); }, 1500); } }, sec * 1000);
  SND.kind = SND.what = ''; SND.end = 0; sndPaint();
}
function sndVol(v) { S().vol = clamp(v, 0.05, 1); save(); if (SND.on && !SND.fade) level(volOf(S().vol), 0.3); sndPaint(); }
const sndName = () => (SND.what && storyOf(SND.what) ? storyOf(SND.what).title : SND.kind === 'noise' ? noiseOf(SND.noise).name : SND.kind ? playOf(SND.kind).name : '');
function chime(gain) { const c = sndCtx(), y = chimeOf(24000), b = c.createBuffer(1, y.length, 24000), s = c.createBufferSource(), g = c.createGain(); b.copyToChannel(y, 0); s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(c.destination); s.start(); return () => { try { s.stop(); } catch (e) { /* 이미 */ } }; }
