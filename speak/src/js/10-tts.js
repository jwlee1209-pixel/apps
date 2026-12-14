// ───────────────────────── 원어민 소리: 기기 목소리 + (고르면) 구글 클라우드 목소리 ─────────────────────────
// · 기기 목소리: 기기에 깔린 영어 목소리 중 자연스러운 것(Natural·Neural·Google·Samantha …)을 미국/영국 설정에 맞춰 고른다.
// · 구글 클라우드 목소리(사용자 키): 키는 이 브라우저에만 둔다(기록 옮기기에도 넣지 않음). 영어 문장만 texttospeech.googleapis.com 으로 보낸다.
//   만든 소리는 이 기기(IndexedDB)에 두고 다시 쓰며, 그 소리로 원어민 억양 곡선도 그린다. 안 되면 그 자리에서 기기 목소리로.
const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|pipe organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|princess|bruce|agnes|vicki|victoria|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const VOX = { list: [], known: false, t0: 0, watch: new Set() };
function voiceQ(v) { return /natural|neural|premium|enhanced|online/i.test(v.name) ? 0 : /google|microsoft|samantha|alex|ava|allison|susan|tom|daniel|karen|moira|tessa|serena|kate|oliver|aria|jenny|guy|zoe|evan|nathan|libby|sonia|ryan/i.test(v.name) ? 1 : 2; }
function loadVoices() {
  if (!hasSynth) return;
  let vs = [];
  try { vs = speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)); } catch (e) { vs = []; }
  const good = vs.filter(v => !NOVELTY.test(v.name));
  if (good.length) vs = good;
  const gb = store.settings.accent === 'gb';
  const reg = v => (/^en[-_]us/i.test(v.lang) ? (gb ? 0.3 : 0) : /^en[-_]gb/i.test(v.lang) ? (gb ? 0 : 0.3) : /^en[-_](au|ca|ie|nz)/i.test(v.lang) ? 0.5 : 0.7);
  VOX.list = vs.sort((a, b) => voiceQ(a) + reg(a) - voiceQ(b) - reg(b));
  try { VOX.known = VOX.known || speechSynthesis.getVoices().length > 0; } catch (e) { /* 무시 */ }
  for (const f of [...VOX.watch]) try { f(); } catch (e) { /* 무시 */ }
}
function devVoice() { return VOX.list.find(v => v.voiceURI === store.settings.dvoice) || VOX.list[0] || null; }
const voiceLabel = v => `${String(v.name).replace(/^(Microsoft|Google)\s+/i, '').replace(/\s+Online\s+\(Natural\)/i, ' (Natural)').replace(/\s*-\s*English.*$/i, '')} · ${String(v.lang).replace('_', '-')}`;

const GC_API = 'https://texttospeech.googleapis.com/v1/';
const GC_STORE = 'speak.gc';
const GC = {
  key: '', voices: [], use: {}, err: '', hold: 0, said: '',
  load() {
    try {
      const x = JSON.parse(localStorage.getItem(GC_STORE) || 'null');
      if (x && typeof x === 'object') { this.key = String(x.key || ''); this.voices = Array.isArray(x.voices) ? x.voices : []; this.use = obj(x.use); this.err = String(x.err || ''); }
    } catch (e) { /* 무시 */ }
  },
  keep() { try { localStorage.setItem(GC_STORE, JSON.stringify({ key: this.key, voices: this.voices, use: this.use, err: this.err })); } catch (e) { /* 무시 */ } },
  // 같은 사이트의 ‘나란히 일본어’에 넣어 둔 키
  otherKey() { try { const x = JSON.parse(localStorage.getItem('nihongo.gc') || 'null'); return x && x.key ? String(x.key) : ''; } catch (e) { return ''; } },
  ready() { return !!this.key && this.voices.length > 0; },
  on() { return store.settings.vSrc === 'gc' && this.ready() && !this.err && Date.now() > this.hold; },
  month() { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; },
  used() { return this.use[this.month()] || 0; },
  lang() { return store.settings.accent === 'gb' ? 'en-GB' : 'en-US'; },
  voice() { const want = store.settings.gvoice; const vs = this.voices.filter(v => v.name.startsWith(this.lang())); return (vs.find(v => v.name === want) || vs[0] || this.voices[0] || {}).name || ''; },
  async req(path, body, key) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 12000);
    let r, j = null;
    try {
      const url = GC_API + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(key || this.key);
      const sig = ctl ? { signal: ctl.signal } : {};
      r = await fetch(url, body ? Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) }, sig) : sig);
      try { j = await r.json(); } catch (e) { j = null; }
    } catch (e) { throw { net: true, hold: 10000, text: '인터넷에 닿지 않아 기기 목소리로 읽어요.' }; }
    finally { clearTimeout(timer); }
    if (!r.ok) throw gcErr(r.status, j);
    return j || {};
  },
  async check(key) {
    const j = await this.req('voices', null, key);
    const vs = (j.voices || []).map(v => ({ name: String(v.name || ''), g: String(v.ssmlGender || '') })).filter(v => /^en-(US|GB)-/.test(v.name));
    if (!vs.length) throw { text: '영어 목소리를 찾지 못했어요.' };
    const rank = v => (/Chirp3-HD|Chirp-HD/.test(v.name) ? 0 : /Studio/.test(v.name) ? 1 : /Neural2/.test(v.name) ? 2 : /Wavenet/.test(v.name) ? 3 : /News|Journey|Polyglot/.test(v.name) ? 4 : 5);
    return vs.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  },
  async synth(name, text) {
    const j = await this.req('text:synthesize', { input: { text }, voice: { languageCode: name.slice(0, 5), name }, audioConfig: { audioEncoding: 'MP3' } });
    if (!j.audioContent) throw { text: '구글 목소리를 만들지 못했어요.' };
    const bin = atob(j.audioContent), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    this.use[this.month()] = this.used() + text.length;
    this.keep();
    return b.buffer;
  },
  fail(e) {
    const text = (e && e.text) || '구글 목소리를 만들지 못했어요.';
    if (e && e.fatal) { this.err = text; this.keep(); }
    if (e && e.hold) this.hold = Date.now() + e.hold;
    if (this.said !== text) { this.said = text; toast(e && e.fatal ? `${text} 그동안은 기기 목소리로 읽어요(설정 → 목소리).` : text, 6500); }
  },
};
function gcErr(status, j) {
  const e = (j && j.error) || {}, msg = String(e.message || ''), why = `${e.status || ''} ${msg} ${JSON.stringify(e.details || '')}`;
  const tail = msg ? ` — ${msg.slice(0, 140)}` : '';
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(why)) return { fatal: true, text: '키가 올바르지 않아요. 복사한 키를 다시 붙여 넣어 주세요.' };
  if (/REFERRER|referer/i.test(why)) return { fatal: true, text: '키의 웹사이트 제한에 이 앱 주소가 없어요. 키 설정의 웹사이트 제한에 https://jwlee1209-pixel.github.io/* 를 넣어 주세요.' };
  if (/BILLING/i.test(why)) return { fatal: true, text: '프로젝트에 결제 계정이 연결되지 않았어요. 무료 사용량 안에서도 결제 계정 연결이 필요해요.' };
  if (/SERVICE_DISABLED|has not been used|is disabled|SERVICE_BLOCKED/i.test(why)) return { fatal: true, text: 'Cloud Text-to-Speech API가 꺼져 있거나 이 키로 쓸 수 없어요. 콘솔에서 이 API를 ‘사용’으로 켜 주세요(켠 뒤 몇 분 걸릴 수 있음).' };
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(why)) return { hold: 60000, text: '요청이 몰려 1분 동안은 기기 목소리로 읽어요.' };
  if (status >= 500) return { hold: 30000, text: '구글 쪽이 잠시 답하지 않아 30초 동안은 기기 목소리로 읽어요.' };
  if (status === 401 || status === 403) return { fatal: true, text: `구글이 요청을 막았어요(${status}). 키와 API 설정을 확인해 주세요.${tail}` };
  return { text: `구글 목소리를 만들지 못했어요(${status}).${tail}` };
}
// 만든 소리 보관(IndexedDB, 못 쓰면 메모리) — 열쇠 '목소리|글'
const CLIPS = {
  db: null, mem: new Map(),
  open() {
    if (!this.db) this.db = new Promise(res => {
      try {
        const r = indexedDB.open('speak-voice', 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore('clips'); } catch (e) { /* 이미 있음 */ } };
        r.onsuccess = () => res(r.result);
        r.onerror = r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return this.db;
  },
  remember(k, b) { this.mem.delete(k); this.mem.set(k, b); if (this.mem.size > 60) this.mem.delete(this.mem.keys().next().value); },
  async get(k) {
    if (this.mem.has(k)) return this.mem.get(k);
    const db = await this.open();
    if (!db) return null;
    return new Promise(res => {
      try {
        const q = db.transaction('clips').objectStore('clips').get(k);
        q.onsuccess = () => { const b = q.result && q.result.b; if (b) this.remember(k, b); res(b || null); };
        q.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  },
  async put(k, b) {
    this.remember(k, b);
    const db = await this.open();
    if (db) try { db.transaction('clips', 'readwrite').objectStore('clips').put({ b, t: Date.now() }, k); } catch (e) { /* 꽉 차면 그만 */ }
  },
  async clear() {
    this.mem.clear();
    const db = await this.open();
    if (db) await new Promise(res => { try { const t = db.transaction('clips', 'readwrite'); t.objectStore('clips').clear(); t.oncomplete = t.onerror = () => res(); } catch (e) { res(); } });
  },
};
async function gcClip(text) {
  const name = GC.voice(), k = `${name}|${text}`;
  let b = await CLIPS.get(k);
  if (!b) { b = await GC.synth(name, text); await CLIPS.put(k, b); }
  return b;
}

// 소리 내기(한 번에 하나). 듣는 동안 단추를 바꾸도록 알림
const PLAY = { gen: 0, on: false, text: '', watch: new Set(), dur: new Map(), el: null, url: '' };
function setPlaying(on, text = '') { PLAY.on = on; PLAY.text = on ? text : ''; for (const f of [...PLAY.watch]) try { f(on, text); } catch (e) { /* 무시 */ } }
function audioEl() { if (!PLAY.el && typeof Audio !== 'undefined') { PLAY.el = new Audio(); PLAY.el.preload = 'auto'; } return PLAY.el; }
// 화면에 들어올 때 저절로 들려주기(사용자가 먼저 무언가 누르면 취소)
const AUTO = { t: 0 };
function autoSpeak(text, ms = 400) { clearTimeout(AUTO.t); AUTO.t = setTimeout(() => { AUTO.t = 0; speak(text, store.settings.rate, 'norm'); }, ms); }
// 소리를 내는 곳: 'claude'(아티팩트 안 Claude 목소리) · 'gc'(구글 클라우드) · 'dev'(기기 목소리)
// 아티팩트 안에서는 따로 고르지 않았으면 Claude 목소리, 고른 사람은 고른 대로
const CL_VOICES = ['buttery', 'airy', 'glassy', 'rounded'];
const CL_NAME = { buttery: '버터리', airy: '에어리', glassy: '글래시', rounded: '라운디드' };
function engine() {
  const s = store.settings;
  if (CL.tts && (s.vSrc === 'claude' || (!s.vSet && IN_CLAUDE))) return 'claude';
  if (s.vSrc === 'gc' && GC.on()) return 'gc';
  return 'dev';
}
const clVoice = () => (CL_VOICES.includes(store.settings.cvoice) ? store.settings.cvoice : 'buttery');
const clLang = () => (store.settings.accent === 'gb' ? 'en-GB' : 'en-US');
function stopSpeak(replacingClaude) {
  clearTimeout(AUTO.t);
  PLAY.gen++;
  if (hasSynth) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ }
  if (PLAY.el) try { PLAY.el.pause(); } catch (e) { /* 무시 */ }
  if (CL.tts && !replacingClaude) try { if (CL.tts.active()) CL.tts.stop().catch(() => {}); } catch (e) { /* 무시 */ }
  if (PLAY.on) setPlaying(false);
}
// Claude 목소리가 못 읽었을 때: 'stopped' 멈춤 · 'off' 안내만(기기 목소리로 대신 읽지 않음) · 'fallback' 이번엔 기기 목소리로
function claudeErr(e) {
  const c = e && e.code;
  if (c === 'stopped') return 'stopped';
  if (c === 'not_granted') { toast('이 아티팩트의 Claude 목소리가 꺼져 있어요. 설정 → ‘Claude 기능 권한’에서 켜거나, 설정에서 ‘기기 목소리’를 고르세요.', 7000); return 'off'; }
  if (c === 'no_gesture') { toast('듣기 단추를 눌러 들어 보세요.'); return 'off'; }
  if (c === 'busy') { toast('마이크를 쓰는 중이에요. 끝난 뒤 다시 들어 보세요.'); return 'off'; }
  return 'fallback';
}
let fbNoteT = 0;
function fallbackNote() { if (Date.now() - fbNoteT > 60000) { fbNoteT = Date.now(); toast('Claude 목소리를 잠시 쓸 수 없어 기기 목소리로 들려 드려요.'); } }
function devSay(text, rate, my) {
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text), v = devVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = store.settings.accent === 'gb' ? 'en-GB' : 'en-US';
    u.rate = rate;
    let done = false, t0 = 0;
    const timer = setTimeout(() => fin(), 4000 + text.length * 120 / rate);
    const fin = ok => {
      if (done) return;
      done = true; clearTimeout(timer);
      if (ok && t0) PLAY.dur.set(text, ((Date.now() - t0) / 1000) * rate);   // 보통 빠르기로 환산한 길이(초)
      res();
    };
    u.onstart = () => { t0 = Date.now(); };
    u.onend = () => fin(true);
    u.onerror = () => fin(false);
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      speechSynthesis.cancel();
      setTimeout(() => { if (!done && my === PLAY.gen) speechSynthesis.speak(u); else fin(false); }, 60);
    } else speechSynthesis.speak(u);
  });
}
function playBuf(buf, rate, my) {
  return new Promise((res, rej) => {
    const el = audioEl();
    if (!el) { rej({ text: '소리를 틀 수 없어요.' }); return; }
    if (PLAY.url) URL.revokeObjectURL(PLAY.url);
    PLAY.url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    el.src = PLAY.url;
    el.playbackRate = rate;
    try { el.preservesPitch = true; } catch (e) { /* 무시 */ }
    el.onended = () => res();
    el.onerror = () => rej({ text: '소리를 틀지 못했어요.' });
    el.onpause = () => { if (my !== PLAY.gen) res(); };
    const p = el.play();
    if (p && p.catch) p.catch(e => rej({ text: e && e.name === 'NotAllowedError' ? '소리 단추를 눌러 들어 보세요.' : '소리를 틀지 못했어요.' }));
  });
}
// 한 문장 들려주기. 소리를 못 냈으면 false
async function speak(text, rate = store.settings.rate, tag = 'norm') {
  const eng = engine();
  stopSpeak(eng === 'claude');
  stopListen();
  const my = ++PLAY.gen;
  PLAY.rate = tag;
  setPlaying(true, text);
  try {
    if (eng === 'claude') {
      const r = clamp(rate, 0.7, 1.5);
      try {
        const res = await CL.tts.speak([{ text, voice: clVoice() }], { rate: r, language: clLang() });
        if (res && res.playedMs > 0) PLAY.dur.set(text, (res.playedMs / 1000) * r);   // 보통 빠르기로 환산한 길이(초)
        return true;
      } catch (e) {
        if (my !== PLAY.gen || claudeErr(e) !== 'fallback' || !hasSynth) return false;
        fallbackNote();
      }
    }
    if (eng === 'gc') {
      try {
        const b = await gcClip(text);
        if (my !== PLAY.gen) return false;
        await playBuf(b, rate, my);
        return true;
      } catch (e) { GC.fail(e); if (my !== PLAY.gen) return false; }
    }
    if (!hasSynth) { toast('이 브라우저는 소리 내기를 지원하지 않아요. 크롬이나 사파리에서 열어 주세요.', 5000); return false; }
    await devSay(text, rate, my);
    return true;
  } finally { if (my === PLAY.gen) setPlaying(false); }
}
// 원어민 길이(초, 보통 빠르기). 모르면 0
const modelDur = text => PLAY.dur.get(text) || 0;
// 원어민 억양 곡선: 구글 목소리일 때만(기기 목소리는 소리를 받아 볼 수 없음)
const MODEL_AN = new Map();
async function modelAnalysis(text) {
  if (!GC.on()) return null;
  const k = `${GC.voice()}|${text}`;
  if (MODEL_AN.has(k)) return MODEL_AN.get(k);
  try {
    const b = await gcClip(text);
    const buf = await decodeAudio(b.slice(0));
    const an = buf ? analyzeTrack(pitchTrack(buf.getChannelData(0), buf.sampleRate)) : null;
    if (an && !PLAY.dur.get(text)) PLAY.dur.set(text, an.dur);
    MODEL_AN.set(k, an);
    return an;
  } catch (e) { return null; }
}
let decodeCtx = null;
async function decodeAudio(arrayBuf) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!decodeCtx) try { decodeCtx = new AC(); } catch (e) { return null; }
  return new Promise(res => {
    try {
      const p = decodeCtx.decodeAudioData(arrayBuf, b => res(b), () => res(null));
      if (p && p.then) p.then(res, () => res(null));
    } catch (e) { res(null); }
  });
}
// 아이폰: 처음 누를 때 한 번 소리 길을 열어 두면 그 뒤로는 구글 목소리를 코드에서 틀 수 있다
function silentWav() {
  const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
  b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
let audioOpen = false;
function unlockAudio() {
  if (audioOpen || !GC.key || PLAY.on) return;
  const el = audioEl();
  if (!el) return;
  audioOpen = true;
  try { el.onended = el.onerror = el.onpause = null; el.src = silentWav(); const p = el.play(); if (p && p.catch) p.catch(() => { audioOpen = false; }); } catch (e) { audioOpen = false; }
}
function initTTS() {
  VOX.t0 = Date.now();
  GC.load();
  if (typeof document !== 'undefined') { document.addEventListener('pointerdown', unlockAudio, true); document.addEventListener('keydown', unlockAudio, true); }
  if (!hasSynth) return;
  loadVoices();
  try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) { speechSynthesis.onvoiceschanged = loadVoices; }
}
