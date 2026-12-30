// 시험용 흉내: 기기 목소리(speechSynthesis) · 브라우저 음성 인식 · Claude API(오는 대로 흘려 보냄). 상대의 말은 모두 지어낸 것
//  목소리와 음성 인식의 흉내는 외국어 통역(../../interp/test/mocks.js)의 것을 옮긴 것
const SPEECH_MOCK = `(() => {
  const log = []; window.__speech = log;
  const voices = window.__noVoice ? [] : [{ name: 'Google 한국의', lang: 'ko-KR', voiceURI: 'g-ko', localService: false, default: false }, { name: 'Korean Yuna', lang: 'ko-KR', voiceURI: 'yuna', localService: true, default: false }, { name: 'Samantha', lang: 'en-US', voiceURI: 'sam', localService: true, default: true }];
  let speaking = false, cur = null, timer = 0;
  const synth = {
    get speaking() { return speaking; }, get pending() { return false; }, paused: false,
    getVoices: () => voices.slice(),
    speak(u) { speaking = true; cur = u; log.push({ text: u.text, rate: u.rate, voice: u.voice && u.voice.name, lang: u.lang, at: Date.now(), gesture: !!(navigator.userActivation && navigator.userActivation.isActive) });
      setTimeout(() => u.onstart && u.onstart({}), 5);
      timer = setTimeout(() => { speaking = false; cur = null; u.onend && u.onend({}); }, window.__speechMs || 120); },
    cancel() { if (cur) { clearTimeout(timer); const u = cur; cur = null; speaking = false; u.onerror && u.onerror({ error: 'interrupted' }); } },
    pause() {}, resume() {}, onvoiceschanged: null, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.voice = null; this.lang = ''; this.onend = null; this.onerror = null; this.onstart = null; };
})();`;
// 음성 인식: window.__sr 에 넣은 대본을 켤 때마다 하나씩 쓴다. 없으면 아무 말도 안 들린 것
// { say: ['Haben Sie', 'Haben Sie reserviert'], gap(조각 사이 ms), error, dup(안드로이드처럼 늘려 가며 겹쳐 줌), noEnd(끝났다는 신호가 없음) }
// 계속 듣기는 window.__voice 로: 말하는 사람이 따로 있고(say(글, 낱말 사이 ms)), 인식기는 켜져 있는 동안 들린 낱말만 받는다
//   · 말하는 동안 글을 늘려 가며 주고(끝 낱말은 가끔 틀렸다가 고침), rest ms 쉬면 굳힌다. 연속이 아니면 거기서 끝난다
//   · limit ms 마다 스스로 끊긴다(굳히지 않은 채). err 를 넣으면 다음에 켤 때 그 오류, drop(오류) 지금 끊김. got 들은 낱말, lost 못 들은 낱말(켜져 있지 않을 때 한 말)
const SR_MOCK = `(() => {
  window.__sr = []; window.__srLog = []; window.__srLive = 0;
  const V = window.__voice = { on: false, rest: 260, limit: 0, err: [], lost: [], got: [], at: 0, ear: null, slip: true,
    drop(e) { const x = V.ear; if (!x) return; if (x.onerror) x.onerror({ error: e }); x._end(); },
    say(text, gap = 70, pause = 420) { V.on = true; const ws = text.split(' '); let t = Math.max(Date.now(), V.at); for (const w of ws) { t += gap; setTimeout(() => { if (V.ear) { V.got.push(w); V.ear._word(w); } else V.lost.push(w); }, t - Date.now()); } V.at = t + pause; return V.at - Date.now(); } };
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start() {
      const it = this._it = window.__sr.length ? window.__sr.shift() : {};
      window.__srLog.push({ lang: this.lang, cont: this.continuous, interim: this.interimResults, at: Date.now() });
      window.__srLive++; this._on = true; this._res = []; this._ts = [];
      const later = (f, ms) => this._ts.push(setTimeout(() => { if (this._on) f(); }, ms));
      if (V.on && !window.__srOld) {
        const e = V.err.shift(); this._fin = []; this._utt = [];
        if (e) { later(() => { this.onerror && this.onerror({ error: e }); this._end(); }, 15); return; }
        later(() => { V.ear = this; this.onstart && this.onstart({}); }, 5);
        if (V.limit) later(() => this._end(), V.limit);
        return;
      }
      if (it.error) { later(() => { this.onerror && this.onerror({ error: it.error }); this._end(); }, 20); return; }
      later(() => this.onstart && this.onstart({}), 5);
      const say = it.say || [], gap = it.gap || 30, wait = it.wait || 0;
      say.forEach((t, i) => later(() => {
        const last = i === say.length - 1;
        if (it.dup) { this._res.push(this._mk(t, true, 0)); this._emit(this._res.length - 1); }
        else { this._res = [this._mk(t, last && !it.noFinal, 0.9)]; this._emit(0); }
        if (last && !this.continuous && !it.noEnd) later(() => this._end(), 20);
      }, wait + gap * (i + 1)));
      if (!say.length && !it.noEnd && !this.continuous) later(() => { this.onerror && this.onerror({ error: 'no-speech' }); this._end(); }, window.__srQuiet || 200);
    }
    _word(w) {
      this._utt.push(w); clearTimeout(this._r);
      const slip = V.slip && this._utt.length % 5 === 3 ? [...this._utt.slice(0, -1), 'zzz'] : this._utt;
      this._res = [...this._fin.map(t => this._mk(t, true, 0.9)), this._mk(slip.join(' '), false, 0.5)]; this._emit(this._fin.length);
      this._r = setTimeout(() => this._close(), V.rest);
    }
    _close() {
      if (!this._on || !this._utt || !this._utt.length) return;
      this._fin.push(this._utt.join(' ')); this._utt = []; this._res = this._fin.map(t => this._mk(t, true, 0.9)); this._emit(this._fin.length - 1);
      if (!this.continuous) this._end();
    }
    _mk(t, fin, c) { return Object.assign([{ transcript: t, confidence: c }], { isFinal: fin }); }
    _emit(i) { this.onresult && this.onresult({ resultIndex: i, results: this._res.slice() }); }
    _off() { if (!this._on) return false; this._on = false; if (V.ear === this) V.ear = null; clearTimeout(this._r); window.__srLive--; this._ts.forEach(clearTimeout); return true; }
    _end() { if (this._off()) this.onend && this.onend(); }
    stop() { if (!this._on || (this._it && this._it.noEnd)) return; if (V.ear === this) V.ear = null; setTimeout(() => { if (this._fin) this._close(); this._end(); }, 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;

// Claude 가 줄 만한 답(지어낸 것): 묻는 글의 갈래를 보고 그 꼴로 답한다. window.__api.reply 를 넣으면 그 함수가 대신 답한다
const BRAIN = `const brain = (sys, msgs) => {
  const u = msgs[msgs.length - 1].content, line = (re) => (re.exec(u) || [])[1] || '';
  if (/Ready\\?/.test(u)) return 'OK';
  const said = (line(/상대의 말: (.*)/) || line(/방금 들린 말: (.*)/)).trim(), n = +((/답을 (\\d)개|내가 할 말        ← 이런 줄을 (\\d)개/.exec(sys) || []).slice(1).find(Boolean) || 4);
  const opts = [['맞장구', '와, 그러셨군요. 멋지네요.'], ['되묻기', '그건 어떻게 시작하셨어요?'], ['궁금해하기', '처음엔 어떠셨어요?'], ['맺기', '이야기 고마워요. 다음에 또 들려주세요.'], ['짧게', '재미있으셨겠어요.']];
  if (/누가 한 말인지 적혀 있지 않다/.test(sys)) return (/제가|저는/.test(said) ? '누구|나' : ['누구|상대', '뜻|이야기를 나누고 싶다는 뜻일 수 있어요.', ...opts.slice(0, n).map(x => x.join('|'))].join('\\n'));
  if (/내가 할 수 있는 답을/.test(sys)) return ['뜻|자랑하고 싶은 마음일 수 있어요.', ...(/이미 본 답/.test(u) && /어떻게 시작/.test(u) ? [['공감', '저도 듣다 보니 해 보고 싶어지네요.'], ['되묻기', '그건 어떻게 시작하셨어요?'], ['잇기', '다음엔 뭘 만드실 거예요?']] : opts.slice(0, n)).map(x => x.join('|'))].join('\\n');
  if (/내 속마음을 상대에게 건넬 말로/.test(sys)) return /사라지고/.test(u) ? '멈춤|-' : '짧게|저는 오늘은 여기까지 할게요.\\n부드럽게|즐거웠어요. 저는 먼저 들어가 볼게요.\\n분명하게|저는 2차는 가지 않을게요.\\n요령|고맙다는 말을 먼저 하면 편해요.';
  if (/처음 건넬 말을/.test(sys)) return ['창밖에 눈이 오네요. 오시는 길은 괜찮으셨어요?|보이는 것에서 시작해요|네, 괜찮았어요.|다행이네요.|버스가 한참 안 오더라고요.|한참이요? 많이 추우셨겠어요.', '등산화를 신으셨네요. 산에 자주 가세요?|눈에 띄는 것을 물어요|가끔요.|가까운 데로 가세요?|주말마다 가요.|주말마다요? 어디가 제일 좋으셨어요?'].join('\\n');
  if (/말 묶음을 만들어라/.test(sys)) return ['요령|거울로 눈이 마주치면 가볍게 웃는 것으로 충분해요.', '열기|오늘은 조금만 다듬어 주세요.|바라는 것을 먼저 말하면 편해요|네, 알겠어요.|고맙습니다.|어떤 느낌이 좋으세요?|지금 모양에서 끝만요.', '열기|오늘 손님이 많으셨어요?|하루 이야기는 답하기 쉬워요|네, 좀요.|쉬지도 못하셨겠네요.|아침부터 줄을 섰어요.|아침부터요? 힘드셨겠어요.', '잇기|맞장구|아, 그렇군요.', '잇기|되묻기|이 일은 어떤 게 재미있으세요?', '맺기|마음에 들어요. 고맙습니다.', '맺기|수고하셨어요. 다음에 또 올게요.'].join('\\n');
  if (/말하기 연습의 상대 역할/.test(sys)) return /마무리한다/.test(sys) ? '네, 즐거웠어요. 들어가세요.' : ['네, 안녕하세요. 여기 자주 오세요?', '저는 요즘 목공을 배워요.', '의자를 하나 만들었어요.'][(msgs.length - 1) / 2 % 3];
  if (/말하기 연습을 돌아본다/.test(sys)) return '잘한 점|먼저 인사한 것이 좋았어요.\\n다음에는|상대가 말한 낱말을 하나 짚어 되물어 보세요.\\n이렇게도|목공이요? 처음엔 뭘 만드셨어요?';
  return '알 수 없음';
};`;
// Claude API: 진짜처럼 조각조각 흘려 보낸다. window.__api 로 느리게·오류로 바꾼다
const API_MOCK = `(() => { ${BRAIN}
  const api = window.__api = { log: [], gap: 4, size: 26, first: 20, fail: null, dead: false, refusal: false };
  const real = window.fetch.bind(window);
  window.fetch = (url, o = {}) => {
    if (String(url).indexOf('https://api.anthropic.com/') !== 0) return real(url, o);
    const body = JSON.parse(o.body); api.log.push({ headers: o.headers, body, at: Date.now() });
    const sig = o.signal, aborted = () => new DOMException('aborted', 'AbortError');
    if (sig && sig.aborted) return Promise.reject(aborted());
    if (api.dead) return Promise.reject(new TypeError('Failed to fetch'));
    const f = Array.isArray(api.fail) ? api.fail.shift() : api.fail;
    if (f) return Promise.resolve(new Response(JSON.stringify({ type: 'error', error: { type: f.type || '', message: f.message || '' } }), { status: f.status, headers: f.headers || {} }));
    const text = api.reply ? api.reply(body) : brain(body.system, body.messages), enc = new TextEncoder();
    const ev = x => 'event: ' + x.type + '\\ndata: ' + JSON.stringify(x) + '\\n\\n';
    const parts = [ev({ type: 'message_start', message: { usage: { input_tokens: 900, output_tokens: 1 } } }), ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }), ev({ type: 'ping' })];
    for (let i = 0; i < text.length; i += api.size) parts.push(ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(i, i + api.size) } }));
    parts.push(ev({ type: 'content_block_stop', index: 0 }), ev({ type: 'message_delta', delta: { stop_reason: api.refusal ? 'refusal' : 'end_turn' }, usage: { output_tokens: 300 } }), ev({ type: 'message_stop' }));
    const slow = body.model.includes('sonnet') ? api.slow || 0 : 0;
    return new Promise((res, rej) => {
      const t0 = setTimeout(() => {
        let i = 0, dead = false;
        const stream = new ReadableStream({ start(c) {
          const tick = () => { if (dead) return; if (i < parts.length) { c.enqueue(enc.encode(parts[i++])); setTimeout(tick, api.gap); } else c.close(); };
          if (sig) sig.addEventListener('abort', () => { dead = true; try { c.error(aborted()); } catch (e) {} });
          tick();
        } });
        res(new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
      }, api.first + slow);
      if (sig) sig.addEventListener('abort', () => { clearTimeout(t0); rej(aborted()); });
    });
  };
})();`;

module.exports = { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK };
