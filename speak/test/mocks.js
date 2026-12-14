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
      window.__srLog.push({ lang: this.lang, max: this.maxAlternatives, interim: this.interimResults });
      const item = window.__heard.length ? window.__heard.shift() : { error: 'no-speech' };
      this._t = setTimeout(() => {
        if (item.error) { this.onerror && this.onerror({ error: item.error }); this.onend && this.onend(); return; }
        const alts = item.map(t => ({ transcript: t, confidence: 0.9 }));
        const part = Object.assign([alts[0]], { isFinal: false });
        this.onresult && this.onresult({ resultIndex: 0, results: [part] });
        const fin = Object.assign(alts.slice(), { isFinal: true });
        this.onresult && this.onresult({ resultIndex: 0, results: [fin] });
        this.onend && this.onend();
      }, window.__srMs || 40);
    }
    stop() {}
    abort() { clearTimeout(this._t); this.onend && this.onend(); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;

module.exports = { SPEECH_MOCK, SR_MOCK, NO_SR };
