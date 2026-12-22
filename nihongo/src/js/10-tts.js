// ───────────────────────── 일본어 소리: 기기 목소리 + (고르면) 구글 클라우드 목소리 ─────────────────────────
// · 기기 목소리: 기기에 깔린 일본어 목소리를 품질 순으로 매겨(12-voice.js) 가장 자연스러운 것을 쓴다.
//   ‘여러 목소리로 듣기’를 켜면 낱말·문장마다 번갈아, 대화(자막·예시)는 말하는 사람마다 다른 목소리로 읽는다.
//   기기에 목소리가 하나뿐이면 대화는 높낮이를 바꿔 다른 사람처럼 읽는다.
// · 구글 클라우드 목소리(사용자 키): Chirp 3 HD 같은 사람 같은 목소리. 만든 소리는 이 기기(IndexedDB)에 두고 다시 쓴다.
//   키·사용량은 이 브라우저에만 두고(기록 옮기기에도 넣지 않음), 읽을 일본어 글만 texttospeech.googleapis.com 으로 보낸다.
//   안 되면(인터넷·키·사용량) 그 자리에서 기기 목소리로 읽는다.
const TEST_LINE = 'こんにちは。今日も一緒に日本語を勉強しましょう。';
const GC_API = 'https://texttospeech.googleapis.com/v1/';
const GC_STORE = 'nihongo.gc';
const GC = {
  key: '', voices: [], use: {}, err: '', hold: 0, said: '',
  load() {
    try {
      const x = JSON.parse(localStorage.getItem(GC_STORE) || 'null');
      if (x && typeof x === 'object') {
        this.key = String(x.key || '');
        this.voices = Array.isArray(x.voices) ? x.voices : [];
        this.use = x.use && typeof x.use === 'object' ? x.use : {};
        this.err = String(x.err || '');
      }
    } catch (e) { /* 무시 */ }
  },
  keep() { try { localStorage.setItem(GC_STORE, JSON.stringify({ key: this.key, voices: this.voices, use: this.use, err: this.err })); } catch (e) { /* 무시 */ } },
  // 같은 사이트의 ‘영어 입 트기’에 넣어 둔 키(파일 판에서는 보이지 않음)
  otherKey() { try { const x = JSON.parse(localStorage.getItem('speak.gc') || 'null'); return x && x.key ? String(x.key) : ''; } catch (e) { return ''; } },
  ready() { return !!this.key && this.voices.length > 0; },
  // 구글 목소리로 읽을 차례인가(키를 고칠 때까지 막힌 오류가 없으면)
  on() { return store.settings.vSrc === 'gc' && this.ready() && !this.err; },
  month() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; },
  used() { return this.use[this.month()] || 0; },
  async req(path, body, key) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 12000);
    let r, j = null;
    try {
      const url = GC_API + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(key || this.key);
      const sig = ctl ? { signal: ctl.signal } : {};
      r = await fetch(url, body ? Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) }, sig) : sig);
      try { j = await r.json(); } catch (e) { j = null; }
    } catch (e) { throw { net: true, hold: 10000, text: '인터넷에 닿지 않아 기기 목소리로 읽습니다.' }; }
    finally { clearTimeout(timer); }
    if (!r.ok) throw gcErr(r.status, j);
    return j || {};
  },
  // 키 확인 = 일본어 목소리 목록 받기
  async check(key) {
    const j = await this.req('voices?languageCode=ja-JP', null, key);
    const vs = (j.voices || []).filter(v => /^ja-JP-/.test(String(v.name || ''))).map(v => ({ name: String(v.name), ssmlGender: String(v.ssmlGender || '') }));
    if (!vs.length) throw { text: '일본어 목소리를 찾지 못했습니다.' };
    return vs;
  },
  // 한 마디를 MP3 로(빠르기는 틀 때 맞춘다 — 하나 만들어 두고 느리게·빠르게 다시 쓰게)
  async synth(name, text) {
    const j = await this.req('text:synthesize', { input: { text }, voice: { languageCode: 'ja-JP', name }, audioConfig: { audioEncoding: 'MP3' } });
    if (!j.audioContent) throw { text: '구글 목소리를 만들지 못했습니다.' };
    const bin = atob(j.audioContent), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    this.use[this.month()] = this.used() + text.length;
    this.keep();
    return b.buffer;
  },
  fail(e) {
    const text = (e && e.text) || '구글 목소리를 만들지 못했습니다.';
    if (e && e.fatal) { this.err = text; this.keep(); }
    if (e && e.hold) this.hold = Date.now() + e.hold;
    if (this.said !== text) { this.said = text; toast(e && e.fatal ? `${text} 그동안은 기기 목소리로 읽습니다(설정 → 목소리).` : text, 6000); }
  },
};
// 구글이 준 오류 → 우리말 풀이(fatal: 키를 고칠 때까지 쓰지 않음, hold: 잠시 쉬었다 다시)
function gcErr(status, j) {
  const e = (j && j.error) || {}, msg = String(e.message || ''), why = `${e.status || ''} ${msg} ${JSON.stringify(e.details || '')}`;
  const tail = msg ? ` — ${msg.slice(0, 140)}` : '';
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(why)) return { fatal: true, text: '키가 올바르지 않습니다. 복사한 키를 다시 붙여 넣어 주세요.' };
  if (/REFERRER|referer/i.test(why)) return { fatal: true, text: '키의 웹사이트 제한에 이 앱 주소가 없습니다. 키 설정의 웹사이트 제한에 https://jwlee1209-pixel.github.io/* 를 넣어 주세요(파일 판은 웹사이트 제한이 걸린 키를 쓸 수 없습니다).' };
  if (/BILLING/i.test(why)) return { fatal: true, text: '프로젝트에 결제 계정이 연결되지 않았습니다. 무료 사용량 안에서도 결제 계정 연결이 필요합니다.' };
  if (/SERVICE_DISABLED|has not been used|is disabled|SERVICE_BLOCKED/i.test(why)) return { fatal: true, text: 'Cloud Text-to-Speech API 가 꺼져 있거나 이 키로 쓸 수 없게 되어 있습니다. 콘솔에서 이 API 를 ‘사용’으로 켜고, 키 제한에 이 API 가 들어 있는지 보세요(켠 뒤 몇 분 걸릴 수 있음).' };
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(why)) return { hold: 60000, text: '요청이 몰려 1분 동안은 기기 목소리로 읽습니다.' };
  if (status >= 500) return { hold: 30000, text: '구글 쪽이 잠시 답하지 않아 30초 동안은 기기 목소리로 읽습니다.' };
  if (status === 401 || status === 403) return { fatal: true, text: `구글이 요청을 막았습니다(${status}). 키와 API 설정을 확인해 주세요.${tail}` };
  return { text: `구글 목소리를 만들지 못했습니다(${status}).${tail}` };
}

// 만든 소리 보관(IndexedDB, 못 쓰면 메모리에만) — 열쇠는 '목소리|글'
const CLIPS = {
  db: null, mem: new Map(),
  open() {
    if (!this.db) this.db = new Promise(res => {
      try {
        const r = indexedDB.open('nihongo-voice', 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore('clips'); } catch (e) { /* 이미 있음 */ } };
        r.onsuccess = () => res(r.result);
        r.onerror = r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return this.db;
  },
  remember(k, b) { this.mem.delete(k); this.mem.set(k, b); if (this.mem.size > 80) this.mem.delete(this.mem.keys().next().value); },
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
  async stat() {
    const db = await this.open();
    if (!db) return { n: this.mem.size, bytes: [...this.mem.values()].reduce((a, b) => a + b.byteLength, 0) };
    return new Promise(res => {
      let n = 0, bytes = 0;
      try {
        const q = db.transaction('clips').objectStore('clips').openCursor();
        q.onsuccess = () => { const c = q.result; if (!c) { res({ n, bytes }); return; } n++; bytes += (c.value && c.value.b && c.value.b.byteLength) || 0; c.continue(); };
        q.onerror = () => res({ n, bytes });
      } catch (e) { res({ n, bytes }); }
    });
  },
  async clear() {
    this.mem.clear();
    const db = await this.open();
    if (db) await new Promise(res => { try { const t = db.transaction('clips', 'readwrite'); t.objectStore('clips').clear(); t.oncomplete = t.onerror = () => res(); } catch (e) { res(); } });
  },
};

// 구글 목소리를 트는 오디오 하나. 아이폰은 처음 누를 때 한 번 소리 길을 열어 두면 그 뒤로는 코드에서 틀 수 있다
const AUD = { el: null, url: '', open: false };
function audEl() { if (!AUD.el && typeof Audio !== 'undefined') { AUD.el = new Audio(); AUD.el.preload = 'auto'; } return AUD.el; }
function silentWav() {
  const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
  b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
function unlockAudio() {
  if (AUD.open || !GC.key || TTS.job) return;
  const el = audEl();
  if (!el) return;
  AUD.open = true;
  try {
    el.onended = el.onerror = null;
    el.src = silentWav();
    const p = el.play();
    if (p && p.catch) p.catch(() => { AUD.open = false; });
  } catch (e) { AUD.open = false; }
}

const TTS = {
  dev: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined',
  get ok() { return this.dev || GC.on(); },
  voice: null, voices: [], checked: false, sig: '', job: null, turn: 0, who: new Map(), last: null, watch: new Set(),
  pick() {
    if (!this.dev) return;
    let vs = [];
    try { vs = speechSynthesis.getVoices() || []; } catch (e) { vs = []; }
    this.voices = rankDevVoices(vs);
    this.checked = this.checked || vs.length > 0;
    const c = this.devCast();
    this.voice = c.length ? c[0].v : null;
    const sig = this.voices.map(v => v.voiceURI || v.name).join('|');
    if (sig !== this.sig) { this.sig = sig; for (const f of [...this.watch]) try { f(); } catch (e) { /* 무시 */ } }
  },
  init() {
    this.t0 = Date.now();
    GC.load();
    if (typeof document !== 'undefined') { document.addEventListener('pointerdown', unlockAudio, true); document.addEventListener('keydown', unlockAudio, true); }
    if (!this.dev) return;
    this.pick();
    try { speechSynthesis.addEventListener('voiceschanged', () => this.pick()); } catch (e) { /* 옛 브라우저 */ }
  },
  // 기기에 일본어 목소리가 있나(목록을 아직 못 받았으면 null)
  hasJa() { if (!this.dev) return false; this.pick(); return this.voice ? true : this.checked || Date.now() - (this.t0 || 0) > 2500 ? false : null; },
  devItems() { return this.voices.map(v => ({ id: v.voiceURI || v.name, v, label: devVoiceLabel(v.name), g: devVoiceGender(v), q: devVoiceScore(v), nice: VOICE_NICE.test(v.name) })); },
  devCast(mix = store.settings.vMix) { const c = castPick(this.devItems(), store.settings.vDev); return mix ? pitchCast(c) : c.slice(0, 1); },
  gcItems() { return rankGcVoices(GC.voices); },
  gcCast(mix = store.settings.vMix) { const c = castPick(this.gcItems(), store.settings.vGc); return mix ? c : c.slice(0, 1); },
  // 지금 쓰는 목소리 차례(k 번째, src 'gc'·'dev'). alt 는 같은 목소리의 높낮이만 바꾼 것
  cast() { const gc = GC.on(); return (gc ? this.gcCast() : this.devCast()).map((x, k) => Object.assign({}, x, { k, src: gc ? 'gc' : 'dev' })); },
  // 누구 목소리로 읽을까: 말하는 사람(who) → 사람마다 하나, 줄 번호(n) → 앞의 두 목소리를 줄마다 엇갈려, 아니면 번갈아
  slot(o) {
    const c = this.cast(), real = c.filter(x => !x.alt);
    if (o.who && c.length > 1) return c[whoSlot(this.who, o.who, c.length)];
    if (real.length < 2) return real[0] || c[0] || null;
    if (o.n != null) return real[o.n % Math.min(2, real.length)];   // 누가 말하는지 모르는 줄: 두 사람이 주고받듯
    return real[this.turn++ % real.length];
  },
  nowText() {
    const c = this.cast(), real = c.filter(x => !x.alt);
    if (!real.length) return this.dev ? '기기 목소리(일본어 목소리를 아직 찾지 못함)' : '쓸 수 있는 목소리가 없습니다';
    return `${c[0].src === 'gc' ? '구글 클라우드' : '기기'} · ${real[0].label}${real.length > 1 ? ` 외 ${real.length - 1}` : ''}${c.length > real.length ? ' · 대화는 높낮이를 바꿔' : ''}`;
  },
  speak(text, o = {}) {
    if (!text) { if (o.onend) o.onend(); return false; }
    this.stop();
    const job = { onend: o.onend, done: false };
    this.job = job;
    const sl = o.voice || this.slot(o);
    if (sl && sl.src === 'gc') { this.gcSay(text, sl, o, job); return true; }
    return this.devSay(text, sl, o, job);
  },
  end(job) {
    if (!job || job.done) return;
    job.done = true;
    if (this.job === job) this.job = null;
    if (job.onend) try { job.onend(); } catch (e) { /* 무시 */ }
  },
  // 구글 목소리 자리에 대신 쓸 기기 목소리(같은 차례)
  devFor(sl) { const c = this.devCast(); return c.length ? Object.assign({}, c[((sl && sl.k) || 0) % c.length], { src: 'dev' }) : null; },
  devSay(text, sl, o, job) {
    if (!this.dev) { this.end(job); return false; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      const v = sl && sl.src === 'dev' ? sl.v : this.voice;
      if (v) u.voice = v;
      u.rate = o.rate || store.settings.rate || 0.9;
      u.pitch = (sl && sl.src === 'dev' && sl.pitch) || 1;
      u.onend = u.onerror = () => this.end(job);
      this.last = { src: 'dev', name: v ? v.name : '', pitch: u.pitch, text };
      speechSynthesis.speak(u);
      return true;
    } catch (e) { this.end(job); return false; }
  },
  async gcSay(text, sl, o, job) {
    const key = sl.id + '|' + text;
    let buf = await CLIPS.get(key);
    if (job.done) return;
    if (!buf) {
      if (Date.now() < GC.hold) { this.devSay(text, this.devFor(sl), o, job); return; }
      try { buf = await GC.synth(sl.id, text); CLIPS.put(key, buf); }
      catch (e) { GC.fail(e); if (!job.done) this.devSay(text, this.devFor(sl), o, job); return; }
      if (job.done) return;
    }
    this.play(buf, o.rate || store.settings.rate || 0.9, job, text, sl, o);
  },
  play(buf, rate, job, text, sl, o) {
    const el = audEl();
    const fallback = () => { if (!job.done && this.job === job) this.devSay(text, this.devFor(sl), o, job); };
    if (!el) { fallback(); return; }
    if (AUD.url) URL.revokeObjectURL(AUD.url);
    AUD.url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    el.onended = () => this.end(job);
    el.onerror = fallback;
    el.src = AUD.url;
    try { el.defaultPlaybackRate = rate; el.playbackRate = rate; } catch (e) { /* 무시 */ }
    this.last = { src: 'gc', name: sl.id, text };
    try {
      const p = el.play();
      if (p && p.catch) p.catch(fallback);
    } catch (e) { fallback(); }
  },
  stop() {
    const j = this.job;
    this.job = null;
    if (this.dev) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ }
    const el = AUD.el;
    if (el) { el.onended = el.onerror = null; try { el.pause(); } catch (e) { /* 무시 */ } }
    if (j) this.end(j);
  },
};
// 소리 내기: 낱말은 가나 읽기로(기기 목소리가 한자 읽기를 틀리지 않게). 구글 목소리는 두 글자 이상 한자어를 한자로 보내 억양을 살린다.
// 문장은 표기대로(읽기가 여럿인 말만 가나로)
const sayWord = w => TTS.speak(GC.on() ? furiSpeak(w.ja) : w.kana);
const saySent = s => TTS.speak(sentSpeak(s));
const sayJa = markup => TTS.speak(furiSpeak(markup));
// 소리 단추
function sayBtn(fn, { big = false, label = '듣기' } = {}) {
  const b = h('button', { class: 'say' + (big ? ' say--big' : ''), type: 'button', 'aria-label': label, html: ic('sound'), onclick: e => { e.stopPropagation(); b.classList.add('on'); fn(); setTimeout(() => b.classList.remove('on'), 600); } });
  return b;
}
