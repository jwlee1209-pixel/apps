// 시험용 가짜: 기기 목소리(speechSynthesis)·브라우저 음성 인식·음성 인식 없음
const SPEECH_MOCK = `(() => {
  const log = []; window.__speech = log;
  const voices = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'Samantha', localService: true, default: true },
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'Daniel', localService: true, default: false },
    { name: 'Bubbles', lang: 'en-US', voiceURI: 'Bubbles', localService: true, default: false },
    { name: 'Yuna', lang: 'ko-KR', voiceURI: 'Yuna', localService: true, default: false },
  ];
  let speaking = false, cur = null, timer = 0;
  const synth = {
    get speaking() { return speaking; }, get pending() { return false; }, paused: false,
    getVoices: () => voices.slice(),
    speak(u) { speaking = true; cur = u; log.push({ text: u.text, rate: u.rate, voice: u.voice && u.voice.name, lang: u.lang });
      setTimeout(() => u.onstart && u.onstart({}), 5);
      timer = setTimeout(() => { speaking = false; cur = null; u.onend && u.onend({}); }, window.__speechMs || 40); },
    cancel() { if (cur) { clearTimeout(timer); const u = cur; cur = null; speaking = false; u.onerror && u.onerror({ error: 'interrupted' }); } },
    pause() {}, resume() {}, onvoiceschanged: null, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.voice = null; this.lang = ''; this.onend = null; this.onerror = null; this.onstart = null; };
})();`;
// 음성 인식 흉내: window.__heard 에 넣은 후보 글을 차례로 ‘들은’ 것으로 돌려준다(없으면 no-speech)
const SR_MOCK = `(() => {
  window.__heard = []; window.__srLog = [];
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      window.__srLog.push({ lang: this.lang, max: this.maxAlternatives, interim: this.interimResults, cont: this.continuous });
      if (this.continuous) { this._long(); return; }
      // 후보 글 배열, 또는 { alts, delay(말을 시작하기까지 ms) }
      const raw = window.__heard.length ? window.__heard.shift() : { error: 'no-speech' };
      const item = Array.isArray(raw) ? raw : raw.alts || raw;
      const delay = raw.delay != null ? raw.delay : window.__srMs || 40;
      setTimeout(() => this.onaudiostart && this.onaudiostart(), 5);
      this._spoke = false;
      if (!raw.error) this._s = setTimeout(() => { this._spoke = true; this.onspeechstart && this.onspeechstart(); }, delay);
      this._t = setTimeout(() => {
        if (raw.error) { this.onerror && this.onerror({ error: raw.error }); this.onend && this.onend(); return; }
        const alts = item.map(t => ({ transcript: t, confidence: 0.9 }));
        const part = Object.assign([alts[0]], { isFinal: false });
        this.onresult && this.onresult({ resultIndex: 0, results: [part] });
        const fin = Object.assign(alts.slice(), { isFinal: true });
        this.onresult && this.onresult({ resultIndex: 0, results: [fin] });
        this.onend && this.onend();
      }, raw.error ? window.__srMs || 40 : delay + 30);
    }
    // 길게 듣기(4-3-2·이메일 1분 말하기): 새 인식기마다 window.__srLongs 의 대본을 하나씩 쓴다(다시 켜면 같은 대본을 이어서).
    // 대본: [{ at: 처음 켠 뒤 ms, text, conf?, alts?(다른 후보) } | { at, interim }(굳지 않은 글만) | { at, end: true }(인식기가 스스로 끝남 → 앱이 다시 켬) | { at, error }]
    _long() {
      if (!this._script) { this._script = ((window.__srLongs || []).shift() || []).slice(); this._t0 = performance.now(); }
      this._alive = true;
      setTimeout(() => this.onaudiostart && this.onaudiostart(), 5);
      const next = () => {
        const it = this._script[0];
        if (!this._alive || !it) return;
        this._tm = setTimeout(() => {
          if (!this._alive) return;
          this._script.shift();
          if (it.end) { this._alive = false; this.onend && this.onend(); return; }
          if (it.error) { this._alive = false; this.onerror && this.onerror({ error: it.error }); this.onend && this.onend(); return; }
          if (it.interim) { this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: it.interim, confidence: 0 }], { isFinal: false })] }); next(); return; }
          const alt = { transcript: it.text, confidence: it.conf != null ? it.conf : 0.9 };
          const more = (it.alts || []).slice(1).map(a => ({ transcript: a, confidence: 0 }));
          this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([alt], { isFinal: false })] });
          this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([alt, ...more], { isFinal: true })] });
          next();
        }, Math.max(0, this._t0 + it.at - performance.now()));
      };
      next();
    }
    // 말을 시작하기 전에 멈추면(실제 인식기처럼) 아무 글 없이 끝난다
    stop() {
      if (this.continuous) { if (this._alive) { this._alive = false; clearTimeout(this._tm); setTimeout(() => this.onend && this.onend(), 5); } return; } if (!this._spoke && this._s) { clearTimeout(this._t); clearTimeout(this._s); this._s = null; setTimeout(() => this.onend && this.onend(), 5); } }
    abort() { if (this.continuous) { this._alive = false; clearTimeout(this._tm); this.onend && this.onend(); return; } clearTimeout(this._t); clearTimeout(this._s); this.onend && this.onend(); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;

module.exports = { SPEECH_MOCK, SR_MOCK, NO_SR };
