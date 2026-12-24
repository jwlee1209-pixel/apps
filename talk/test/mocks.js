// 시험용 흉내: 기기 목소리(speechSynthesis) · 브라우저 음성 인식 · Claude API(오는 대로 흘려 보냄) · Claude 아티팩트 기능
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
// { say: ['how', 'how long are you'], gap(조각 사이 ms), error, dup(안드로이드처럼 늘려 가며 겹쳐 줌), noEnd(끝났다는 신호가 없음) }
const SR_MOCK = `(() => {
  window.__sr = []; window.__srLog = []; window.__srLive = 0;
  class FakeSR {
    constructor() { this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false; this.onstart = this.onresult = this.onerror = this.onend = null; }
    start() {
      const it = this._it = window.__sr.length ? window.__sr.shift() : {};
      window.__srLog.push({ lang: this.lang, cont: this.continuous, interim: this.interimResults, at: Date.now() });
      window.__srLive++; this._on = true; this._res = []; this._ts = [];
      const later = (f, ms) => this._ts.push(setTimeout(() => { if (this._on) f(); }, ms));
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
    _mk(t, fin, c) { return Object.assign([{ transcript: t, confidence: c }], { isFinal: fin }); }
    _emit(i) { this.onresult && this.onresult({ resultIndex: i, results: this._res.slice() }); }
    _off() { if (!this._on) return false; this._on = false; window.__srLive--; this._ts.forEach(clearTimeout); return true; }
    _end() { if (this._off()) this.onend && this.onend(); }
    stop() { if (!this._on || (this._it && this._it.noEnd)) return; setTimeout(() => this._end(), 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;

// Claude 가 줄 만한 답(지어낸 것). 물음 글로 네 가지를 가려 준다
const BRAIN = `const brain = (prompt) => {
  const L = o => JSON.stringify(o);
  const m = /PARTNER'S LATEST WORDS: (.*)/.exec(prompt), en = m ? m[1].trim() : '';
  const PAIRS = {
    'how long are you planning to stay': { ko: '얼마나 머무르실 예정인가요?', en: 'How long are you planning to stay?', r: [['사흘', 'For three days.', '사흘 동안이요.'], ['일주일', 'For about a week.', '일주일쯤이요.'], ['미정', "I haven't decided yet.", '아직 정하지 않았어요.'], ['되묻기', 'Do I need to tell you the exact dates?', '정확한 날짜를 말씀드려야 하나요?'], ['보여 주기', "Here is my hotel booking.", '여기 호텔 예약이에요.']] },
    'the reserve is $45,000 but we could take 2 payments by 3:30 p.m.': { ko: '최저 낙찰가는 45,000달러인데, 오후 3시 30분까지 2번에 나눠 내실 수 있어요.', en: 'The reserve is $45,000, but we could take 2 payments by 3:30 p.m.', r: [['생각할 시간', 'Could I have some time to think about it?', '생각할 시간을 조금 주시겠어요?'], ['되묻기', 'Could you write the numbers down for me?', '숫자를 적어 주시겠어요?'], ['깎기', 'Is there any room on the $45,000?', '45,000달러에서 조정할 여지가 있나요?'], ['어려움', "I'm sorry, that's over my budget.", '죄송하지만 예산을 넘어요.']] },
    'do you want to meat at the farm': { ko: '농장에서 만날까요?', en: 'Do you want to meet at the farm?', r: [['네', 'Yes, that works for me.', '네, 좋아요.'], ['시간 묻기', 'What time should we meet?', '몇 시에 만날까요?'], ['다른 날', 'Could we do it tomorrow instead?', '내일로 할 수 있을까요?'], ['길 묻기', 'Could you send me the address?', '주소를 보내 주시겠어요?']] },
  };
  const key = en.toLowerCase().replace(/[?!]$/, ''), hit = PAIRS[key] || PAIRS[key.replace(/\\.$/, '')];
  const P = hit || { ko: '(번역) ' + '상대가 한 말이에요.', en: en ? en.charAt(0).toUpperCase() + en.slice(1) : '', r: [['네', 'Yes, of course.', '네, 그럼요.'], ['아니요', "No, I don't think so.", '아니요, 그렇지 않아요.'], ['되묻기', 'Could you tell me more?', '조금 더 말씀해 주시겠어요?'], ['생각할 시간', 'Let me think about it.', '생각해 볼게요.'], ['고마워요', 'Thank you for telling me.', '알려 주셔서 고마워요.']] };
  if (/Ready\\?/.test(prompt)) return 'OK';
  if (/Output only the Korean translation/.test(prompt)) return '(빠른) ' + P.ko;
  if (/WHAT ME WANTS TO SAY: /.test(prompt)) return [L({ tag: '짧게', en: "I can't make it tomorrow.", ko: '내일은 안 돼요.' }), L({ tag: '공손하게', en: "I'm sorry, but I won't be able to make it tomorrow.", ko: '죄송하지만 내일은 어려울 것 같습니다.' }), L({ tag: '자세히', en: "I'm sorry, tomorrow doesn't work for me. Could we find another day?", ko: '죄송해요, 내일은 어려워요. 다른 날로 잡을 수 있을까요?' })].join('\\n');
  const n = +(/The (\\d) replies:/.exec(prompt) || [0, 4])[1];
  if (/ALREADY SHOWN:/.test(prompt)) return [['차근차근', 'Could we go over it step by step?', '차근차근 살펴볼 수 있을까요?'], ['고마움', 'Thank you for your patience.', '기다려 주셔서 감사합니다.'], ['겹침', P.r[0][1], P.r[0][2]], ['전화', 'Can I call you about it later?', '나중에 전화드려도 될까요?'], ['동료', 'Let me check with my colleague.', '동료에게 확인해 보겠습니다.']].slice(0, n + 1).map(([tag, en, ko]) => L({ tag, en, ko })).join('\\n');
  return [L({ ko: P.ko }), L({ en: P.en }), ...P.r.slice(0, n).map(([tag, en, ko]) => L({ tag, en, ko }))].join('\\n');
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
    const text = api.reply ? api.reply(body) : brain(body.system + '\\n' + body.messages[0].content), enc = new TextEncoder();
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

// claude.ai 아티팩트 안: sample(묻기)·tts(목소리)·dictation(음성 입력)·permissions
const CLAUDE_MOCK = `(() => { ${BRAIN}
  const log = window.__claude = { sample: [], tts: [], dict: [], manage: 0, off: window.__capsOff || [], sampleFail: null, ttsFail: null, slow: 0, ttsMs: 60 };
  window.__dictQ = [];
  let dictState = 'idle', cur = null;
  const H = { p: new Set(), f: new Set(), s: new Set() };
  const emit = (set, e) => { for (const f of [...set]) f(e); };
  const setState = (s, reason) => { dictState = s; emit(H.s, reason ? { state: s, reason } : { state: s }); };
  const sample = (input, opts = {}) => {
    log.sample.push({ input, tier: opts.modelTier, effort: opts.effort, cache: opts.cache });
    return new Promise((res, rej) => {
      const fail = Array.isArray(log.sampleFail) ? log.sampleFail.shift() : log.sampleFail;
      if (fail) { setTimeout(() => rej(typeof fail === 'string' ? { code: fail, message: 'mock' } : fail), 10); return; }
      const text = brain(String(input)), ts = [];
      if (opts.signal) { if (opts.signal.aborted) { rej({ code: 'cancelled', message: '' }); return; } opts.signal.addEventListener('abort', () => { ts.forEach(clearTimeout); rej({ code: 'cancelled', message: '' }); }); }
      const base = (opts.modelTier === 'quick' ? 20 : 60 + log.slow), step = 40;
      for (let i = 0, k = 0; i < text.length; i += 60, k++) { const upto = text.slice(0, i + 60); ts.push(setTimeout(() => opts.onText && opts.onText({ text: upto, delta: upto.slice(-60) }), base + k * step)); }
      ts.push(setTimeout(() => res({ text, truncated: false, modelTierApplied: opts.modelTier }), base + Math.ceil(text.length / 60) * step + 5));
    });
  };
  const tts = { speak(lines, o) {
      const t = (Array.isArray(lines) ? lines.map(l => l.text).join(' ') : lines);
      log.tts.push({ text: t, voice: lines[0] && lines[0].voice, rate: o && o.rate, language: o && o.language, dict: dictState });
      if (dictState !== 'idle') return Promise.reject({ code: 'busy', message: '' });
      if (log.ttsFail) return Promise.reject({ code: log.ttsFail, message: '' });
      tts._on = true;
      return new Promise((res, rej) => { tts._rej = rej; tts._t = setTimeout(() => { tts._on = false; res({ playedMs: 900 }); }, log.ttsMs); });
    }, stop() { if (tts._on) { tts._on = false; clearTimeout(tts._t); tts._rej({ code: 'stopped', reason: 'stopped', message: '' }); } return Promise.resolve(); }, active: () => !!tts._on, setRate: () => Promise.resolve(), voices: () => Promise.resolve(['buttery', 'airy', 'glassy', 'rounded']), onState: () => () => {} };
  const dict = {
    start(o) {
      log.dict.push({ lang: o && o.language, gesture: !!(navigator.userActivation && navigator.userActivation.isActive) });
      const it = window.__dictQ.shift() || {};
      setState('starting');
      if (it.error) { setTimeout(() => setState('idle', it.error), 5); return Promise.reject({ code: it.error, message: '' }); }
      return new Promise(res => setTimeout(() => { setState('listening'); cur = it; res(); (it.say || []).forEach((t, i) => setTimeout(() => { if (cur === it) emit(H.p, { text: t }); }, 30 * (i + 1))); }, 10));
    },
    stop() {
      if (dictState === 'idle') return Promise.resolve();
      setState('finishing');
      return new Promise(res => setTimeout(() => { const it = cur; cur = null; if (it && it.say) { emit(H.p, { text: '' }); emit(H.f, { text: it.say[it.say.length - 1] }); } setState('idle', 'stopped'); res(); }, 15));
    },
    active: () => dictState !== 'idle', onPartial(f) { H.p.add(f); return () => H.p.delete(f); }, onFinal(f) { H.f.add(f); return () => H.f.delete(f); }, onState(f) { H.s.add(f); return () => H.s.delete(f); },
  };
  const permissions = { manage: () => { log.manage++; return Promise.resolve(); }, state: () => Promise.resolve('granted') };
  const caps = { sample, tts, dictation: dict, permissions };
  const hot = { snapshot(f) { window.__snap = f; }, ready(f) { setTimeout(() => f(window.__hotData || {}), 5); } };
  window.claude = Object.freeze({ hot, use: n => new Promise(r => setTimeout(() => r(log.off.includes(n) ? null : caps[n] || null), 30)) });
  try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {}
})();`;
module.exports = { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK, CLAUDE_MOCK };
