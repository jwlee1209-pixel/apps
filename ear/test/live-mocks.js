// 실시간 자막 시험용 흉내(모두 지어낸 것): 말하는 사람 · 브라우저 음성 인식(탭 소리·이 기기 안 인식·영어 꾸러미) · 탭 고르기(화면 공유) · 크롬 번역기 · Claude 음성 입력과 묻기
// 지어낸 뉴스 문장과 우리말
const NEWS = [
  ['Good evening, and welcome to the program.', '안녕하십니까, 시청해 주셔서 감사합니다.'],
  ['The city council voted tonight to extend the riverside bus line by 4 kilometers.', '시의회는 오늘 밤 강변 버스 노선을 4킬로미터 늘리기로 의결했습니다.'],
  ['Construction is expected to begin in March and finish before the summer.', '공사는 3월에 시작해 여름 전에 끝날 예정입니다.'],
  ['Residents say the change will cut their morning commute in half.', '주민들은 아침 출근 시간이 절반으로 줄 것이라고 말합니다.'],
  ['But some shop owners worry about the noise during the work.', '하지만 일부 상인들은 공사 소음을 걱정하고 있습니다.'],
  ['Now let us take a look at the weather for the weekend.', '이제 주말 날씨를 살펴보겠습니다.'],
  ['Temperatures will drop to 3 degrees on Saturday night, so keep your coat close.', '토요일 밤에는 기온이 3도까지 떨어지니 외투를 챙기시기 바랍니다.'],
  ['That is all for tonight.', '오늘 소식은 여기까지입니다.'],
];
const KEYF = `const keyOf = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const NEWS = ${JSON.stringify(NEWS)}, KO_OF = {}; for (const [e, k] of NEWS) KO_OF[keyOf(e)] = k;
  const koOf = t => (globalThis.__koSay || {})[t] || KO_OF[keyOf(t)] || '뜻 ' + String(t).replace(/[.?!…]+$/, '') + '.';`;

// 말하는 사람: window.__voice.say(글, 낱말 사이 ms, 쉬는 ms). 인식기는 켜져 있는 동안 들린 낱말만 받는다
//  · 부호 붙은 문장을 넣으면, 부호 넣기가 켜진 이 기기 안 인식은 그대로, 구글 서버는 부호 없이 소문자로 준다
//  · rest ms 쉬면 굳힌다. limit ms 마다 스스로 끊긴다. err 다음에 켤 때 낼 오류. deaf 켜지지만 한마디도 못 알아들음. localBad 이 기기 안 인식이 안 됨
const SR_LIVE = `(() => {
  window.__srLog = []; window.__srLive = 0; window.__pack = window.__pack || 'unavailable'; window.__packLog = [];
  const V = window.__voice = { rest: 260, limit: 0, err: [], got: [], lost: [], at: 0, ear: null, deaf: false, localBad: '', slip: true,
    drop(e) { const x = V.ear; if (!x) return; if (e && x.onerror) x.onerror({ error: e }); x._end(); },
    say(text, gap = 40, pause = 420) { const ws = text.split(' '); let t = Math.max(Date.now(), V.at); for (const w of ws) { t += gap; setTimeout(() => { if (V.ear && !(V.deaf === true || (V.deaf === 'local' && V.ear.processLocally))) { V.got.push(w); V.ear._word(w); } else V.lost.push(w); }, t - Date.now()); } V.at = t + pause; return V.at - Date.now(); } };
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start(track) {
      window.__srLog.push({ lang: this.lang, cont: this.continuous, interim: this.interimResults, track: track ? track.kind + ':' + track.readyState : '', local: !!this.processLocally, punc: !!this.unspokenPunctuation, at: Date.now() });
      if (track && track.readyState === 'ended') throw new DOMException('ended', 'InvalidStateError');
      window.__srLive++; this._on = true; this._ts = []; this._fin = []; this._utt = [];
      const later = (f, ms) => this._ts.push(setTimeout(() => { if (this._on) f(); }, ms));
      const e = V.err.shift() || (this.processLocally && (window.__pack !== 'available' ? 'language-not-supported' : V.localBad)) || '';
      if (e) { later(() => { this.onerror && this.onerror({ error: e }); this._end(); }, 15); return; }
      later(() => { V.ear = this; this.onstart && this.onstart({}); }, 5);
      if (V.limit) later(() => this._end(), V.limit);
      if (track) { this._tr = track; this._te = () => this._end(); track.addEventListener('ended', this._te); }
    }
    _t(ws) { const t = ws.join(' '); return this.processLocally && this.unspokenPunctuation ? t : t.replace(/[.,?!]+(?= |$)/g, '').toLowerCase(); }
    _word(w) {
      this._utt.push(w); clearTimeout(this._r);
      const slip = V.slip && this._utt.length % 6 === 4 ? [...this._utt.slice(0, -1), 'zzz'] : this._utt;      // 끝 낱말은 가끔 틀렸다가 고친다(slip)
      this._res = [...this._fin.map(t => this._mk(t, true, 0.9)), this._mk(this._t(slip), false, 0.5)]; this._emit(this._fin.length);
      this._r = setTimeout(() => this._close(), V.rest);
    }
    _close() {
      if (!this._on || !this._utt || !this._utt.length) return;
      this._fin.push(this._t(this._utt)); this._utt = []; this._res = this._fin.map(t => this._mk(t, true, 0.9)); this._emit(this._fin.length - 1);
      if (!this.continuous) this._end();
    }
    _mk(t, fin, c) { return Object.assign([{ transcript: t, confidence: c }], { isFinal: fin }); }
    _emit(i) { this.onresult && this.onresult({ resultIndex: i, results: this._res.slice() }); }
    _off() { if (!this._on) return false; this._on = false; if (V.ear === this) V.ear = null; clearTimeout(this._r); if (this._tr) this._tr.removeEventListener('ended', this._te); window.__srLive--; this._ts.forEach(clearTimeout); return true; }
    _end() { if (this._off()) this.onend && this.onend(); }
    stop() { if (!this._on) return; if (V.ear === this) V.ear = null; setTimeout(() => { this._close(); this._end(); }, 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
    static available(o) { window.__packLog.push(['available', JSON.stringify(o)]); return Promise.resolve(window.__pack); }
    static install(o) {
      const g = navigator.userActivation.isActive; window.__packLog.push(['install', JSON.stringify(o), g, !!window.event]);
      if (!g || window.__packDeny) { window.__packDeny = 0; return Promise.reject(new DOMException('needs gesture', 'NotAllowedError')); }      // __packDeny 다른 기능이 그 누름을 써 버린 때
      window.__pack = 'downloading';
      return new Promise(r => setTimeout(() => { const good = window.__packBad ? false : true; window.__pack = good ? 'available' : 'unavailable'; r(good); }, window.__packMs || 60));
    }
  }
  FakeSR.prototype.processLocally = false; FakeSR.prototype.unspokenPunctuation = false;
  if (window.__srOldApi) { delete FakeSR.available; delete FakeSR.install; delete FakeSR.prototype.processLocally; delete FakeSR.prototype.unspokenPunctuation; }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;

// 탭 고르기: window.__pick 'ok' · 'noaudio' 소리 없이 · 'cancel' 취소 · 'system' 컴퓨터가 막음 · 'monitor' 화면 전체. __tabVol 소리 크기(0 이면 무음)
const TAB_MOCK = `(() => {
  window.__pick = window.__pick || 'ok'; window.__pickLog = []; window.__tabs = [];
  if (window.__tabVol == null) window.__tabVol = 0.2;
  const md = navigator.mediaDevices || (Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true }), navigator.mediaDevices);
  md.getDisplayMedia = async o => {
    window.__pickLog.push({ now: !!window.event, gesture: navigator.userActivation.isActive, audio: o.audio, video: o.video, sys: o.systemAudio, self: o.selfBrowserSurface, sw: o.surfaceSwitching, ctl: !!o.controller });
    await new Promise(r => setTimeout(r, window.__pickMs || 30));
    if (window.__pick === 'cancel') throw new DOMException('Permission denied', 'NotAllowedError');
    if (window.__pick === 'system') throw new DOMException('Permission denied by system', 'NotAllowedError');
    const c = document.createElement('canvas'); c.width = 960; c.height = 540; const g = c.getContext('2d');
    let n = 0; const draw = () => { const s = g.createLinearGradient(0, 0, 960, 540); s.addColorStop(0, '#173a63'); s.addColorStop(1, '#2f6f8f'); g.fillStyle = s; g.fillRect(0, 0, 960, 540); g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 9; i++) g.fillRect(60 + i * 100, 330 - (i * 53 % 150), 62, 210); g.fillStyle = '#e9c9a8'; g.beginPath(); g.arc(480, 210, 62, 0, 7); g.fill(); g.fillStyle = '#26304f'; g.beginPath(); g.moveTo(330, 470); g.quadraticCurveTo(480, 230, 630, 470); g.fill(); g.fillStyle = '#c62f3b'; g.fillRect(0, 452, 960, 88); g.fillStyle = '#fff'; g.font = '700 34px sans-serif'; g.fillText('EVENING NEWS', 34, 508); g.fillRect(900, 490 + (n++ % 2) * 6, 20, 6); };
    draw(); const iv = setInterval(draw, 200);
    const st = c.captureStream(5), v = st.getVideoTracks()[0], gs = v.getSettings.bind(v);
    v.getSettings = () => ({ ...gs(), displaySurface: window.__pick === 'monitor' ? 'monitor' : 'browser' });
    const out = new MediaStream([v]);
    if (window.__pick !== 'noaudio') { const ac = new AudioContext(), os = ac.createOscillator(), ga = ac.createGain(), d = ac.createMediaStreamDestination(); os.connect(ga); ga.connect(d); os.start(); const setV = () => { ga.gain.value = window.__tabVol; }; setV(); setInterval(setV, 50); out.addTrack(d.stream.getAudioTracks()[0]); }
    // 진짜 브라우저처럼: 한 번만 끝나고, 공유를 끊으면 모든 트랙에 ended
    window.__tabs.push(out); out._iv = iv;
    window.__unshare = () => { clearInterval(iv); for (const t of out.getTracks()) { t.stop(); t.dispatchEvent(new Event('ended')); } };
    return out;
  };
})();`;

// 크롬 번역기: window.__tr 'available' · 'downloadable'(누른 자리에서만, 받는 데 __trMs) · 'unavailable'. __trBreak 번째 문장에서 멈춤
const TR_MOCK = `(() => { ${KEYF}
  window.__trLog = { create: [], text: [], draft: [] }; window.__tr = window.__tr || 'available';
  self.Translator = { availability: async o => window.__tr, create: async o => {
    const g = navigator.userActivation.isActive; window.__trLog.create.push({ from: o.sourceLanguage, to: o.targetLanguage, gesture: g, was: window.__tr, now: !!window.event });
    if (window.__tr !== 'available') {
      if (!g) throw new DOMException('needs gesture', 'NotAllowedError');
      const m = new EventTarget(); if (o.monitor) o.monitor(m);
      if (window.__trHang) await new Promise(r => { window.__trGo = r; });       // 되지도 실패하지도 않은 채 멎음
      if (window.__trFail) { await new Promise(r => setTimeout(r, 80)); throw new DOMException('download failed', 'NetworkError'); }
      for (let i = 1; i <= 4; i++) { await new Promise(r => setTimeout(r, (window.__trMs || 200) / 4)); m.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: i / 4, total: 1 })); }
      window.__tr = 'available';
    }
    return { translate: async (t, o) => { if (o && o.signal) { window.__trLog.draft.push(t); await new Promise((r, no) => { const id = setTimeout(r, window.__trSlow || 15); o.signal.addEventListener('abort', () => { clearTimeout(id); no(new DOMException('aborted', 'AbortError')); }); }); return koOf(t); } window.__trLog.text.push(t); await new Promise(r => setTimeout(r, window.__trSlow || 15)); if (window.__trBreak && window.__trLog.text.length >= window.__trBreak) { if (!window.__trDead) window.__trBreak = 0; throw new DOMException('dead', 'UnknownError'); } return koOf(t); }, destroy() {} };
  } };
})();`;
const NO_TR = 'try { delete self.Translator; } catch (e) {} self.Translator = undefined;';

// Claude 가 줄 답: 토막마다 ‘번호|우리말’, 영어도 달라고 하면 ‘번호|우리말|부호를 넣은 영어’. 지어낸 뉴스 문장이면 그 우리말, 아니면 ‘뜻 …’
const BRAIN = `${KEYF}
  const brainLive = prompt => { const pc = String(prompt).split('PIECES TO SUBTITLE NOW:\\n')[1] || '', both = /another vertical bar, and the English/.test(prompt); return pc.split('\\n').flatMap(row => { const m = /^(\\d+)\\|(.*)$/.exec(row); if (!m) return []; const live = /…$/.test(m[2]), t = m[2].replace(/ …$/, ''), hit = NEWS.find(x => keyOf(x[0]) === keyOf(t));
    return [m[1] + '|' + koOf(t) + (both && !live ? '|' + (hit ? hit[0] : t) : '')]; }).join('\\n'); };`;

// claude.ai 아티팩트 안: 음성 입력(마이크)·묻기. window.__capsOff 에 넣은 것은 없음
const CLAUDE_LIVE = `(() => { ${BRAIN}
  const log = window.__claude = { sample: [], dict: [], fail: null, off: window.__capsOff || [], slow: 40, now: 0, peak: 0, short: 0 };      // now·peak 한꺼번에 묻고 있는 수, short 토막을 둘 넘게 물었을 때 이만큼은 첫 줄만 답함
  let st = 'idle';
  const H = { p: new Set(), f: new Set(), s: new Set() }, emit = (s, e) => { for (const f of [...s]) f(e); }, setState = (s, reason) => { st = s; emit(H.s, reason ? { state: s, reason } : { state: s }); };
  const V = window.__voice = { piece: 6, at: 0, seg: null, any: false, lost: [], err: '',
    say(text, gap = 40, pause = 420) { let t = Math.max(Date.now(), V.at); for (const w of text.split(' ')) { t += gap; setTimeout(() => V.word(w), t - Date.now()); } V.at = t + pause; return V.at - Date.now(); },
    word(w) { if (st !== 'listening' || !V.seg) { V.lost.push(w); return; } V.seg.push(w); clearTimeout(V.t); emit(H.p, { text: V.seg.join(' ') }); if (V.seg.length >= V.piece) V.settle(); else V.t = setTimeout(V.settle, 260); },
    settle() { clearTimeout(V.t); if (!V.seg || !V.seg.length) return; const t = V.seg.join(' '); V.seg = []; emit(H.p, { text: '' }); emit(H.f, { text: (V.any ? ' ' : '') + t }); V.any = true; },
    end(reason) { V.settle(); V.seg = null; setState('idle', reason); } };
  const dictation = {
    start(o) { log.dict.push({ lang: o && o.language, gesture: navigator.userActivation.isActive }); setState('starting'); if (V.err) { const e = V.err; V.err = ''; setTimeout(() => setState('idle', e), 5); return Promise.reject({ code: e, message: '' }); } return new Promise(res => setTimeout(() => { V.seg = []; V.any = false; setState('listening'); res(); }, 10)); },
    stop() { if (st === 'idle') return Promise.resolve(); setState('finishing'); return new Promise(res => setTimeout(() => { V.end('stopped'); res(); }, 15)); },
    active: () => st !== 'idle', onPartial(f) { H.p.add(f); return () => H.p.delete(f); }, onFinal(f) { H.f.add(f); return () => H.f.delete(f); }, onState(f) { H.s.add(f); return () => H.s.delete(f); } };
  const sample = (input, o = {}) => { log.sample.push({ input, tier: o.modelTier }); log.peak = Math.max(log.peak, ++log.now); return new Promise((res, rej) => setTimeout(() => { log.now--; const f = Array.isArray(log.fail) ? log.fail.shift() : log.fail; if (f) rej(typeof f === 'string' ? { code: f } : f); else { const t = brainLive(input); res({ text: log.short > 0 && input.split('NOW:\\n')[1].split('\\n').filter(y => !/ …$/.test(y)).length > 1 ? (log.short--, t.split('\\n')[0]) : t, truncated: false }); } }, log.slow)); };
  const caps = { sample, dictation };
  window.claude = Object.freeze({ use: n => new Promise(r => setTimeout(() => r(log.off.includes(n) ? null : caps[n] || null), window.__capsMs || 30)) });
  window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;
})();`;
module.exports = { NEWS, SR_LIVE, TAB_MOCK, TR_MOCK, NO_TR, BRAIN, CLAUDE_LIVE };
