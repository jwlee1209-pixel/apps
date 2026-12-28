// ───────────────────────── 중국어로 말하기: 구글 클라우드 목소리(내 키) · 기기 목소리 ─────────────────────────
// 고른 목소리가 안 되면 그 자리에서 기기 목소리로 말한다. 대화 중이라 말이 안 나가는 것이 가장 나쁘다
// 기기 목소리의 순위(rankDevVoices)와 이름 다듬기, 구글 목소리의 순위(rankGcVoices)는 core/14-voice.js. 대만·홍콩 목소리는 쓰지 않는다
// 중국 본토에서는 구글에 닿지 않고, 인터넷이 없으면 온라인 목소리도 소리가 나지 않는다 → 그때는 기기에 받아 둔 목소리만 고른다
const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
const VOX = { list: [], all: [], watch: new Set(), open: false, near: false };      // near 온라인 목소리가 소리를 못 냈다(중국 본토) → 그 뒤로는 이 기기 안의 목소리만
const netOff = () => navigator.onLine === false;
function loadVoices() {
  if (!hasSynth) return;
  try { const vs = speechSynthesis.getVoices(); VOX.all = rankDevVoices(vs); VOX.list = rankDevVoices(vs, netOff() || VOX.near); if (!VOX.list.length) VOX.list = VOX.all; } catch (e) { VOX.list = VOX.all = []; }
  for (const f of [...VOX.watch]) try { f(); } catch (e) { /* 무시 */ }
}
const pickVoice = l => l.find(v => v.voiceURI === store.settings.dvoice) || l[0] || null;
const devVoice = () => pickVoice(VOX.list), nearVoice = () => pickVoice(VOX.all.filter(v => v.localService !== false));
// 방·번호처럼 한 자리씩 읽는 수는 한자로 풀어 보낸다(1208号 → 一二零八号, ‘천이백팔 호’로 읽지 않게). 화면의 글은 숫자 그대로
const sayText = zh => String(zh || '').replace(/(?<![\d.])(\d{3,4})(?=号?(?:房|号))|(?<=[A-Za-z])(\d{3,5})(?!\d)/g, x => [...x].map(c => '零一二三四五六七八九'[c]).join('')).replace(/\bA(?=[一二零])/g, 'A ');

// ── 구글 클라우드 목소리(내 키). 키는 이 브라우저에만 두고, 말할 중국어 문장만 texttospeech.googleapis.com 으로 보낸다
const GC_API = 'https://texttospeech.googleapis.com/v1/';
const GC_STORE = 'kouyi.gc';
const GC_CAP = 900000;   // 한 달에 이만큼(글자) 보내면 스스로 멈춘다 — HD 목소리 무료 100만 자를 넘지 않게
const GC = {
  key: '', voices: [], use: {}, err: '', hold: 0, said: '',
  load() {
    try {
      const x = JSON.parse(localStorage.getItem(GC_STORE) || 'null');
      if (x && typeof x === 'object') { this.key = String(x.key || ''); this.voices = Array.isArray(x.voices) ? x.voices : []; this.use = obj(x.use); this.err = String(x.err || ''); }
    } catch (e) { /* 무시 */ }
  },
  keep() { try { localStorage.setItem(GC_STORE, JSON.stringify({ key: this.key, voices: this.voices, use: this.use, err: this.err })); } catch (e) { /* 무시 */ } },
  // 같은 주소의 다른 앱(일본어 통역·영어 통역·영어 입 트기·나란히 일본어)에 넣어 둔 키. 설정 화면에서 단추를 보일 때와 눌렀을 때만 읽는다
  otherKey() { for (const k of ['tsuyaku.gc', 'talk.gc', 'speak.gc', 'nihongo.gc']) try { const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && x.key) return String(x.key); } catch (e) { /* 다음 */ } return ''; },
  ready() { return !!this.key && this.voices.length > 0; },
  used() { return this.use[monthKey()] || 0; },
  full() { return this.used() >= GC_CAP; },
  on() { return store.settings.vSrc === 'gc' && this.ready() && !this.err && !this.full() && !netOff() && Date.now() > this.hold; },
  voice() { return (this.voices.find(v => v.id === store.settings.gvoice) || this.voices[0] || {}).id || ''; },
  async req(path, body, key) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), body ? 5000 : 9000);   // 중국 본토에서는 막혔다는 답도 오지 않는다 → 오래 기다리지 않고 기기 목소리로
    let r, j = null;
    try {
      const url = GC_API + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(key || this.key);
      r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal } : { signal: ctl.signal });
      try { j = await r.json(); } catch (e) { j = null; }
    } catch (e) { throw { net: true, hold: body ? Math.min(this.away = (this.away || 15000) * 2, 600000) : 10000, text: '구글에 닿지 않아 기기 목소리로 말해요. 중국 본토에서는 구글 목소리가 나오지 않아요.' }; }
    finally { clearTimeout(timer); }
    if (!r.ok) throw gcErr(r.status, j);
    this.away = 0;
    return j || {};
  },
  async check(key) {
    const vs = rankGcVoices((await this.req('voices?languageCode=cmn-CN', null, key)).voices).filter(v => v.q >= 60).map(({ id, label, g }) => ({ id, label, g }));
    if (!vs.length) throw { text: '중국어 목소리를 찾지 못했어요.' };
    return vs;
  },
  async synth(name, text) {
    const j = await this.req('text:synthesize', { input: { text }, voice: { languageCode: 'cmn-CN', name }, audioConfig: { audioEncoding: 'MP3' } });
    if (!j.audioContent) throw { text: '구글 목소리를 만들지 못했어요.' };
    const bin = atob(j.audioContent), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    this.use[monthKey()] = this.used() + text.length;
    this.keep();
    return b.buffer;
  },
  fail(e) {
    const text = (e && e.text) || '구글 목소리를 만들지 못했어요.';
    if (e && e.fatal) { this.err = text; this.keep(); }
    if (e && e.hold) this.hold = Date.now() + e.hold;
    if (this.said !== text) { this.said = text; toast(e && e.fatal ? `${text} 그동안은 기기 목소리로 말해요.` : text, 5000); }
  },
};
function gcErr(status, j) {
  const e = (j && j.error) || {}, msg = String(e.message || ''), why = `${e.status || ''} ${msg} ${JSON.stringify(e.details || '')}`;
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(why)) return { fatal: true, text: '구글 키가 올바르지 않아요. 키를 다시 붙여 넣어 주세요.' };
  if (/REFERRER|referer/i.test(why)) return { fatal: true, text: '구글 키의 웹사이트 제한에 이 앱 주소가 없어요. https://jwlee1209-pixel.github.io/* 를 넣어 주세요.' };
  if (/BILLING/i.test(why)) return { fatal: true, text: '구글 프로젝트에 결제 계정이 연결되지 않았어요.' };
  if (/SERVICE_DISABLED|has not been used|is disabled|SERVICE_BLOCKED/i.test(why)) return { fatal: true, text: 'Cloud Text-to-Speech API가 꺼져 있거나 이 키로 쓸 수 없어요.' };
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(why)) return { hold: 60000, text: '구글 요청이 몰려 1분 동안은 기기 목소리로 말해요.' };
  if (status >= 500) return { hold: 30000, text: '구글 쪽이 잠시 답하지 않아 기기 목소리로 말해요.' };
  if (status === 401 || status === 403) return { fatal: true, text: `구글이 요청을 막았어요(${status}). 키와 API 설정을 확인해 주세요.` };
  return { text: `구글 목소리를 만들지 못했어요(${status}).` };
}
// 만든 소리는 메모리에만(대화 문장이라 기기에 남기지 않는다)
const CLIPS = new Map();
async function gcClip(text) {
  const name = GC.voice(), k = `${name}|${text}`;
  if (!CLIPS.has(k)) {
    const p = GC.synth(name, text);
    CLIPS.set(k, p);
    p.catch(() => CLIPS.delete(k));
    if (CLIPS.size > 80) CLIPS.delete(CLIPS.keys().next().value);
  }
  return CLIPS.get(k);
}
// 답 보기가 나오면 소리를 미리 받아 두어 누르자마자 말하게 한다
function warmVoices(opts) { if (GC.on()) for (const o of opts.slice(0, 5)) gcClip(sayText(o.zh)).catch(() => {}); }

// 긴 말은 문장에서 나눠 차례로 말하게 한다: 크롬의 온라인 목소리는 15초쯤 지나면 도중에 멎는다
function sayParts(text, max = 60) {
  const out = [];
  for (const s of (String(text).match(/[^。？！；]+[。？！；]*/g) || [String(text)]).flatMap(x => (x.length > max ? x.match(new RegExp(`[^，]{1,${max}}，?`, 'g')) || [x] : [x]))) { const last = out.length - 1; if (last >= 0 && out[last].length + s.length <= max) out[last] += s; else out.push(s); }
  return out.filter(x => x.trim());
}
// 소리 내기(한 번에 하나)
const PLAY = { gen: 0, on: false, text: '', el: null, url: '' };
const engine = () => (GC.on() ? 'gc' : 'dev');
function audioEl() { if (!PLAY.el && typeof Audio !== 'undefined') { PLAY.el = new Audio(); PLAY.el.preload = 'auto'; } return PLAY.el; }
function stopSpeak() {
  PLAY.gen++;
  if (hasSynth) try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ }
  if (PLAY.el) try { PLAY.el.pause(); } catch (e) { /* 무시 */ }
  PLAY.on = false;
}
function devSay(text, rate, my, v = devVoice()) {
  return new Promise(res => {
    let done = false;
    const fin = ok => { if (done) return; done = true; clearTimeout(timer); res(ok); };
    const timer = setTimeout(() => fin(true), 4000 + text.length * 300 / rate);   // 끝났다는 신호가 안 오는 기기가 있다
    const us = sayParts(text).map((t, i, all) => {
      const u = new SpeechSynthesisUtterance(t);
      if (v) u.voice = v;
      u.lang = v ? String(v.lang).replace('_', '-') : 'zh-CN';
      u.rate = rate;
      if (i === all.length - 1) u.onend = () => fin(true);
      u.onerror = () => fin(false);
      return u;
    }), go = () => us.forEach(u => speechSynthesis.speak(u));
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      speechSynthesis.cancel();
      setTimeout(() => { if (!done && my === PLAY.gen) go(); else fin(false); }, 60);
    } else go();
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
    if (p && p.catch) p.catch(() => rej({ text: '소리를 틀지 못했어요.' }));
  });
}
// 중국어 목소리가 없는 기기에서는 다른 나라 목소리가 엉뚱하게 읽는다 → 한 번 알린다
let noVoiceSaid = false;
// 한 문장 말하기 → 'ok' 끝까지 말함 · 'cut' 다른 일로 멈춤 · 'mute' 소리를 못 냄
async function speak(zh, rate = store.settings.rate, near) {      // near 이 기기 안의 목소리로만(중국에 가기 전에 들어 보기)
  const eng = near ? 'dev' : engine(), text = sayText(zh);
  stopSpeak();
  const my = PLAY.gen;
  PLAY.on = true; PLAY.text = text;
  const cut = () => my !== PLAY.gen;
  try {
    if (eng === 'gc') {
      try {
        const b = await gcClip(text);
        if (cut()) return 'cut';
        await playBuf(b, rate, my);
        return cut() ? 'cut' : 'ok';
      } catch (e) { GC.fail(e); if (cut()) return 'cut'; }
    }
    if (!hasSynth) { toast('이 화면에서는 소리를 낼 수 없어요. ‘크게 보여 주기’로 글을 보여 주거나 크롬에서 여세요.', 5000); return 'mute'; }
    if (!VOX.list.length) loadVoices();
    if (!VOX.list.length && !noVoiceSaid) { noVoiceSaid = true; toast('이 기기에 중국어 목소리가 없는 것 같아요. 소리가 이상하면 ‘크게 보여 주기’로 글을 보여 주세요. 휴대폰 설정의 ‘텍스트 음성 변환’에서 중국어(중국)를 받을 수 있어요.', 8000); }
    const v = near || (aiAway() && nearVoice()) ? nearVoice() : devVoice();
    let ok = await devSay(text, rate, my, v);
    if (!ok && !cut() && v && v.localService === false && nearVoice()) { VOX.near = true; loadVoices(); ok = await devSay(text, rate, my, nearVoice()); }
    return cut() ? 'cut' : ok ? 'ok' : 'mute';
  } finally { if (my === PLAY.gen) PLAY.on = false; }
}
// 아이폰: 처음 누를 때 소리 길을 열어 두면 그 뒤로 구글 목소리를 코드에서 틀 수 있다
function silentWav() {
  const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
  b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
// 아이폰의 기기 목소리는 맨 처음 한 번은 누른 그 자리에서 시작해야 소리가 난다. 자동 말하기는 누른 지 한참 뒤에 말하므로, 누를 때 소리 없는 한마디로 길을 열어 둔다
function openSynth() {
  if (VOX.open || !hasSynth || !A2ENV.ios) return;
  VOX.open = true;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* 무시 */ }
}
let audioOpen = false;
function unlockAudio() {
  if (audioOpen || !GC.key || PLAY.on) return;
  const el = audioEl();
  if (!el) return;
  audioOpen = true;
  try { el.onended = el.onerror = el.onpause = null; el.src = silentWav(); const p = el.play(); if (p && p.catch) p.catch(() => { audioOpen = false; }); } catch (e) { audioOpen = false; }
}
function initVoice() {
  GC.load();
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);
  if (!hasSynth) return;
  loadVoices();
  for (const ev of ['online', 'offline']) window.addEventListener(ev, loadVoices);
  try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) { speechSynthesis.onvoiceschanged = loadVoices; }
}
