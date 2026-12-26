// ───────────────────────── 일본어 소리: 기기 목소리 + (고르면) 구글 클라우드 목소리 ─────────────────────────
// 나란히 일본어의 10-tts.js 를 옮겨 와 고침(말하는 사람 가르기를 빼고, 듣는 중인지 단추에 보이게 하고, 높낮이 짝은 앱에 든 소리로)
// · 기기 목소리: 기기에 깔린 일본어 목소리를 품질 순으로 매겨(12-voice.js) 가장 자연스러운 것을 쓴다
// · 구글 클라우드 목소리(사용자 키): 만든 소리는 이 기기(IndexedDB ‘hanasu-voice’)에 두고 다시 쓴다. 키는 이 브라우저(hanasu.gc)에만 두고 기록 옮기기에 넣지 않는다
//   안 되면(인터넷·키·사용량) 그 자리에서 기기 목소리로 읽는다
const TEST_LINE = 'こんにちは。きょうも一緒に日本語を話しましょう。';
const GC_API = 'https://texttospeech.googleapis.com/v1/';
const GC_STORE = 'hanasu.gc';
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
  // 같은 주소의 내 다른 앱에 넣어 둔 키(읽기만. 파일 판에서는 보이지 않음) → { key, from }
  otherKey() { for (const [k, from] of [['nihongo.gc', '나란히 일본어'], ['speak.gc', '영어 입 트기'], ['talk.gc', '영어 통역']]) try { const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && x.key) return { key: String(x.key), from }; } catch (e) { /* 다음 */ } return null; },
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
        const r = indexedDB.open('hanasu-voice', 1);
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
  if (AUD.open || TTS.job) return;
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
  voice: null, voices: [], checked: false, sig: '', job: null, turn: 0, last: null, watch: new Set(), now: '', nowSet: new Set(),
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
  devCast(mix = store.settings.vMix) { const c = castPick(this.devItems(), store.settings.vDev); return mix ? c : c.slice(0, 1); },
  gcItems() { return rankGcVoices(GC.voices); },
  gcCast(mix = store.settings.vMix) { const c = castPick(this.gcItems(), store.settings.vGc); return mix ? c : c.slice(0, 1); },
  // 지금 쓰는 목소리 차례(k 번째, src 'gc'·'dev'). alt 는 같은 목소리의 높낮이만 바꾼 것
  cast() { const gc = GC.on(); return (gc ? this.gcCast() : this.devCast()).map((x, k) => Object.assign({}, x, { k, src: gc ? 'gc' : 'dev' })); },
  // 누구 목소리로 읽을까: 여러 목소리로 듣기를 켜면 번갈아, 아니면 첫째 목소리
  slot(o) { const c = this.cast().filter(x => !x.alt); if (o.same || c.length < 2) return c[0] || null; return c[this.turn++ % c.length]; },
  nowText() {
    const c = this.cast(), real = c.filter(x => !x.alt);
    if (!real.length) return this.dev ? '기기 목소리(일본어 목소리를 아직 찾지 못함)' : '쓸 수 있는 목소리가 없습니다';
    return `${c[0].src === 'gc' ? '구글 클라우드' : '기기'} · ${real[0].label}${real.length > 1 ? ` 외 ${real.length - 1}` : ''}`;
  },
  speak(text, o = {}) {
    if (!text) { if (o.onend) o.onend(); return false; }
    stopListen(true); if (DEV.ios) shutMic(); this.stop();      // 들려주는 소리를 마이크로 듣지 않게. 아이폰은 마이크가 열려 있으면 소리가 작아진다
    const job = { onend: o.onend, done: false };
    this.job = job; this.mark(o.key || text);
    const sl = o.voice || this.slot(o);
    if (sl && sl.src === 'gc') { this.gcSay(text, sl, o, job); return true; }
    return this.devSay(text, sl, o, job);
  },
  end(job) {
    if (!job || job.done) return;
    job.done = true;
    if (this.job === job) { this.job = null; this.mark(''); }
    if (job.onend) try { job.onend(); } catch (e) { /* 무시 */ }
  },
  // 지금 듣는 것(단추에 보이게)
  mark(k) { this.now = k; for (const f of [...this.nowSet]) f(k); },
  // 앱에 든 소리(높낮이 짝, 시험 문장)를 튼다
  clip(b64, key) {
    stopListen(true); this.stop();
    const job = { done: false }, el = audEl(); this.job = job; this.mark(key);
    if (!el) { this.end(job); return; }
    if (AUD.url) URL.revokeObjectURL(AUD.url);
    AUD.url = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'audio/mpeg' }));
    el.onended = el.onerror = () => this.end(job); el.src = AUD.url; el.playbackRate = 1; this.last = { src: 'clip', text: key };
    const p = el.play(); if (p && p.catch) p.catch(() => this.end(job));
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
    this.job = null; if (this.now) this.mark('');
    if (this.dev) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ }
    const el = AUD.el;
    if (el) { el.onended = el.onerror = null; try { el.pause(); } catch (e) { /* 무시 */ } }
    if (j) this.end(j);
  },
};
// 문장을 읽을 글(speakOf 는 src/core/54-task.js). 물음이면 끝을 올리게 물음표
const speakText = s => { const t = s.chunks.map(c => speakOf(c.ja, c.jp) + c.jp).join(''); return /か$/.test(t) ? t + '？' : t; };
const saySent = (s, slow, o = {}) => TTS.speak(speakText(s), Object.assign({ rate: slow ? store.settings.slow : store.settings.rate, key: sayKey(s, slow) }, o));
const sayKey = (s, slow) => (slow ? '~' : '') + sentJa(s);
const sayWordOf = (w, o = {}) => TTS.speak(speakOf(w.ja), Object.assign({ rate: store.settings.rate * 0.95, key: w.ja, same: true }, o));
// 듣기 단추(듣는 중이면 멈춤으로 바뀐다). key 지금 듣는 것과 견줄 열쇠
function playBtn(key, play, { text = '', label = '듣기', slow = false, cls = '' } = {}) {
  const b = h('button', { class: text ? 'btn ' + cls : 'say ' + cls, type: 'button', 'aria-label': text ? null : label });
  const draw = now => { const on = !!now && now === key; b.classList.toggle('on', on); b.replaceChildren(icEl(on ? 'stop' : slow ? 'slow' : 'sound', 20), text ? h('span', null, on ? '멈추기' : text) : ''); };
  const f = now => { if (!b.isConnected) { if (b.dataset.was) TTS.nowSet.delete(f); return; } b.dataset.was = '1'; draw(now); };
  TTS.nowSet.add(f); draw(TTS.now);
  b.addEventListener('click', e => { e.stopPropagation(); if (TTS.now === key) TTS.stop(); else play(); });
  return b;
}
const sentBtns = s => h('div', { class: 'row listen' }, playBtn(sayKey(s), () => saySent(s), { text: '듣기' }), playBtn(sayKey(s, true), () => saySent(s, true), { text: '천천히', slow: true }));
