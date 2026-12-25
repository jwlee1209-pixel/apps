// 실시간 자막 시험용 흉내: 일본어 음성 인식 · 컴퓨터 소리 받기(getDisplayMedia) · Claude API(오는 대로 흘려 보냄)
// 인식기: window.__voice.say(글, { gap 글자 사이 ms, pause 말한 뒤 쉬는 ms }) — 말하는 사람은 따로 있고, 인식기는 켜져 있는 동안 들린 글자만 받는다
//   · 말하는 동안 글을 늘려 가며 주고(가끔 끝 글자를 틀렸다가 고침), rest ms 쉬면 굳힌다. 연속이 아니면 거기서 끝난다
//   · limit ms 마다 스스로 끊긴다. err 를 넣으면 다음에 켤 때 그 오류, drop(오류) 지금 끊김. lost 는 꺼져 있을 때 한 말
//   · numb 이면 다음에 켜는 인식기는 켜져 있어도 아무 글도 주지 않는다(멎은 인식기), auto 는 켜자마자 들리는 말(알아듣기 시험의 소리, 말마다 다르게 하려면 { 'ko-KR': … })
//   · 넣은 소리(track)가 있으면 진짜 크롬처럼 그 트랙에 소리가 흐르기 시작해야 켜진다(v1.5.1까지 ‘알아듣기 시험’이 켜졌다는 신호를 기다렸다가 소리를 틀어 끝내 켜지지 않았다)
//   · held 는 다 말했다고 알려야(stop) 그제야 오는 글(소리를 모아 두었다 보내는 인터넷)
//   · dead 는 켰다는 신호 뒤로 아무 신호도 주지 않는 말('ja-JP'). 그 언어의 자료가 없는 휴대폰의 크롬 159까지가 이렇다
const SR_JA = `(() => {
  window.__srLog = []; window.__srLive = 0;
  const flows = async track => { if (!track || !self.MediaStreamTrackProcessor) return; const c = track.clone(), r = new MediaStreamTrackProcessor({ track: c }).readable.getReader(); const x = await r.read(); if (x.value) x.value.close(); r.cancel().catch(() => {}); c.stop(); };
  const units = t => t.match(/[A-Za-z0-9]+(?:[.,%][0-9]+)?%?|[^\\s]/g) || [];
  const V = window.__voice = { rest: 260, limit: 0, err: [], lost: [], at: 0, ear: null, slip: true, numb: false, auto: '', dead: '', held: '',
    drop(e) { const x = V.ear; if (!x) return; if (e && x.onerror) x.onerror({ error: e }); x._end(); },
    say(text, { gap = 14, pause = 420 } = {}) { let t = Math.max(Date.now(), V.at); for (const w of units(text)) { t += gap; setTimeout(() => { if (V.ear) V.ear._word(w); else V.lost.push(w); }, t - Date.now()); } V.at = t + pause; return V.at - Date.now(); } };
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start(track) {
      window.__srLog.push({ lang: this.lang, cont: this.continuous, interim: this.interimResults, track: track ? track.kind + ':' + track.readyState : '', local: !!this.processLocally, at: Date.now() });
      window.__srLive++; this._on = true; this._ts = []; this._fin = []; this._utt = []; this._res = [];
      const later = (f, ms) => this._ts.push(setTimeout(() => { if (this._on) f(); }, ms)), e = V.err.shift();
      if (e) { later(() => { this.onerror && this.onerror({ error: e }); this._end(); }, 15); return; }
      this._numb = V.numb; V.numb = false;
      flows(track).then(() => later(() => { V.ear = this; this.onstart && this.onstart({}); if (V.dead === this.lang) { this._numb = true; return; } this.onaudiostart && this.onaudiostart({}); const auto = typeof V.auto === 'string' ? V.auto : V.auto[this.lang] || ''; if (auto) units(auto).forEach((w, i) => later(() => this._word(w), 60 + i * 12)); }, 5));
      if (V.limit) later(() => this._end(), V.limit);
    }
    _word(w) {
      if (this._numb) return;
      if (!this._snd) { this._snd = true; this.onsoundstart && this.onsoundstart({}); }
      this._utt.push(w); clearTimeout(this._r);
      const slip = V.slip && this._utt.length % 7 === 5 ? [...this._utt.slice(0, -1), 'ぬ'] : this._utt;
      this._res = [...this._fin.map(t => this._mk(t, true)), this._mk(slip.join(''), false)]; this._emit(this._fin.length);
      this._r = setTimeout(() => this._close(), V.rest);
    }
    _close() {
      if (!this._on || !this._utt.length) return;
      this._fin.push(this._utt.join('')); this._utt = []; this._res = this._fin.map(t => this._mk(t, true)); this._emit(this._fin.length - 1);
      if (!this.continuous) this._end();
    }
    _mk(t, fin) { return Object.assign([{ transcript: t, confidence: 0.9 }], { isFinal: fin }); }
    _emit(i) { this.onresult && this.onresult({ resultIndex: i, results: this._res.slice() }); }
    _off() { if (!this._on) return false; this._on = false; if (V.ear === this) V.ear = null; clearTimeout(this._r); window.__srLive--; this._ts.forEach(clearTimeout); return true; }
    _end() { if (this._off()) this.onend && this.onend(); }
    stop() { if (!this._on) return; if (V.held) this._utt = units(V.held); if (V.ear === this) V.ear = null; setTimeout(() => { this._close(); this._end(); }, 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;
// 화면 공유: window.__cap.mode 'ok' 소리까지 · 'nosound' 영상만 · 'cancel' 창에서 취소. 소리는 gain(크기)로 바꾼다(0 이면 조용)
// 마이크: window.__mic.mode 'ok' · 'deny' 막아 둠 · 'none' 마이크 없음 · 'odd' 뜻밖의 오류
const CAP_MOCK = `(() => {
  const C = window.__cap = { mode: 'ok', log: [], tracks: [], focus: [], vol: 0.2, gains: [], gain(v) { this.vol = v; this.gains.forEach(g => { g.gain.value = v; }); } }, M = window.__mic = { mode: 'ok', log: [], tracks: [] };
  const hum = () => { const ac = new AudioContext(), d = ac.createMediaStreamDestination(), o = ac.createOscillator(), g = ac.createGain(); g.gain.value = C.vol; C.gains.push(g); o.connect(g); g.connect(d); o.start(); return d.stream.getAudioTracks()[0]; };
  window.CaptureController = class { setFocusBehavior(b) { C.focus.push(b); } };
  const md = navigator.mediaDevices || {};
  md.getDisplayMedia = async o => {
    C.log.push({ audio: !!o.audio, systemAudio: o.systemAudio, self: o.selfBrowserSurface, ctl: !!o.controller, cur: !!o.preferCurrentTab, act: navigator.userActivation.isActive });
    await new Promise(r => setTimeout(r, 30));
    if (C.mode === 'cancel') throw new DOMException('Permission denied', 'NotAllowedError');
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; cv.getContext('2d').fillRect(0, 0, 16, 16);
    const s = cv.captureStream(1);
    if (C.mode === 'ok') s.addTrack(hum());
    C.tracks = s.getTracks();
    return s;
  };
  md.getUserMedia = async o => {
    M.log.push(o.audio);
    await new Promise(r => setTimeout(r, 20));
    if (M.mode !== 'ok') throw new DOMException('mic', { deny: 'NotAllowedError', none: 'NotFoundError', odd: 'OverconstrainedError' }[M.mode]);
    const t = hum(); M.tracks.push(t); return new MediaStream([t]);
  };
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true });
})();`;
// Claude: 말하는 중인 글(TEXT)이면 초벌 한 줄, 번호 붙은 토막마다 { n, ja, ko }. ‘気者会見’은 記者会見으로 고치고, ｜ 가 든 토막은 두 문장으로 나눈다. 뜻에는 일본어를 넣어 어느 줄의 번역인지 알 수 있게
const CLAUDE_JA = `(() => {
  const api = window.__api = { log: [], gap: 3, size: 24, first: 15, fail: null, dead: false };
  const real = window.fetch.bind(window), L = o => JSON.stringify(o);
  const brain = p => {
    const pc = p.split('PIECES:\\n')[1], dr = /TEXT: (.*)$/.exec(p);
    if (dr) return '초벌(' + dr[1] + ')';
    if (!pc) return 'OK';
    return pc.split('\\n').flatMap(row => { const m = /^(\\d+)\\. (.*)$/.exec(row); if (!m) return [];
      const ja = m[2].replace('気者会見', '記者会見'), two = /^(.*です)(次に.*)$/.exec(ja);
      return (two ? [two[1] + '。', two[2]] : [ja]).map(s => L({ n: +m[1], ja: s, ko: '뜻(' + s.replace(/[。、？…]$/, '') + ')입니다.' })); }).join('\\n');
  };
  window.fetch = (url, o = {}) => {
    if (String(url).indexOf('https://api.anthropic.com/') !== 0) return real(url, o);
    const body = JSON.parse(o.body); api.log.push({ headers: o.headers, body, at: Date.now() });
    if (api.dead) return Promise.reject(new TypeError('Failed to fetch'));
    const f = Array.isArray(api.fail) ? api.fail.shift() : api.fail;
    if (f) return Promise.resolve(new Response(L({ type: 'error', error: { type: f.type || '', message: f.message || '' } }), { status: f.status, headers: f.headers || {} }));
    const text = api.reply ? api.reply(body) : brain(body.messages[0].content), enc = new TextEncoder(), ev = x => 'event: ' + x.type + '\\ndata: ' + L(x) + '\\n\\n';
    const parts = [ev({ type: 'message_start', message: { usage: { input_tokens: 800, output_tokens: 1 } } }), ev({ type: 'ping' })];
    for (let i = 0; i < text.length; i += api.size) parts.push(ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(i, i + api.size) } }));
    parts.push(ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 120 } }), ev({ type: 'message_stop' }));
    const cutAt = api.cut || 0; api.cut = 0;
    return new Promise(res => setTimeout(() => {
      let i = 0;
      res(new Response(new ReadableStream({ start(c) { const tick = () => { if (cutAt && i >= cutAt) { c.error(new TypeError('network error')); return; } if (i < parts.length) { c.enqueue(enc.encode(parts[i++])); setTimeout(tick, api.gap); } else c.close(); }; tick(); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } }));
    }, api.first));
  };
})();`;
module.exports = { SR_JA, NO_SR, CAP_MOCK, CLAUDE_JA };
