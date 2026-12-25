// 실시간 자막 시험용 흉내: 일본어 음성 인식 · 컴퓨터 소리 받기(getDisplayMedia) · Claude API(오는 대로 흘려 보냄)
// 인식기: window.__voice.say(글, { gap 글자 사이 ms, pause 말한 뒤 쉬는 ms }) — 말하는 사람은 따로 있고, 인식기는 켜져 있는 동안 들린 글자만 받는다
//   · 말하는 동안 글을 늘려 가며 주고(가끔 끝 글자를 틀렸다가 고침), rest ms 쉬면 굳힌다. 연속이 아니면 거기서 끝난다
//   · limit ms 마다 스스로 끊긴다. err 를 넣으면 다음에 켤 때 그 오류, drop(오류) 지금 끊김. lost 는 꺼져 있을 때 한 말
const SR_JA = `(() => {
  window.__srLog = []; window.__srLive = 0;
  const units = t => t.match(/[A-Za-z0-9]+(?:[.,%][0-9]+)?%?|[^\\s]/g) || [];
  const V = window.__voice = { rest: 260, limit: 0, err: [], lost: [], at: 0, ear: null, slip: true,
    drop(e) { const x = V.ear; if (!x) return; if (e && x.onerror) x.onerror({ error: e }); x._end(); },
    say(text, { gap = 14, pause = 420 } = {}) { let t = Math.max(Date.now(), V.at); for (const w of units(text)) { t += gap; setTimeout(() => { if (V.ear) V.ear._word(w); else V.lost.push(w); }, t - Date.now()); } V.at = t + pause; return V.at - Date.now(); } };
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start(track) {
      window.__srLog.push({ lang: this.lang, cont: this.continuous, interim: this.interimResults, track: track ? track.kind + ':' + track.readyState : '', local: !!this.processLocally, at: Date.now() });
      window.__srLive++; this._on = true; this._ts = []; this._fin = []; this._utt = []; this._res = [];
      const later = (f, ms) => this._ts.push(setTimeout(() => { if (this._on) f(); }, ms)), e = V.err.shift();
      if (e) { later(() => { this.onerror && this.onerror({ error: e }); this._end(); }, 15); return; }
      later(() => { V.ear = this; this.onstart && this.onstart({}); }, 5);
      if (V.limit) later(() => this._end(), V.limit);
    }
    _word(w) {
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
    stop() { if (!this._on) return; if (V.ear === this) V.ear = null; setTimeout(() => { this._close(); this._end(); }, 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;
// 화면 공유: window.__cap.mode 'ok' 소리까지 · 'nosound' 영상만 · 'cancel' 창에서 취소
const CAP_MOCK = `(() => {
  const C = window.__cap = { mode: 'ok', log: [], tracks: [], focus: [] };
  window.CaptureController = class { setFocusBehavior(b) { C.focus.push(b); } };
  const md = navigator.mediaDevices || {};
  md.getDisplayMedia = async o => {
    C.log.push({ audio: !!o.audio, systemAudio: o.systemAudio, self: o.selfBrowserSurface, ctl: !!o.controller });
    await new Promise(r => setTimeout(r, 30));
    if (C.mode === 'cancel') throw new DOMException('Permission denied', 'NotAllowedError');
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; cv.getContext('2d').fillRect(0, 0, 16, 16);
    const s = cv.captureStream(1);
    if (C.mode === 'ok') { const ac = new AudioContext(), d = ac.createMediaStreamDestination(); s.addTrack(d.stream.getAudioTracks()[0]); }
    C.tracks = s.getTracks();
    return s;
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
