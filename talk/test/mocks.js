// 시험용 흉내: 기기 목소리(speechSynthesis) · 브라우저 음성 인식 · Claude API(오는 대로 흘려 보냄) · Claude 아티팩트 기능
const SPEECH_MOCK = `(() => {
  const log = []; window.__speech = log;
  const voices = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'Samantha', localService: true, default: true },
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'Daniel', localService: true, default: false },
    { name: 'Bubbles', lang: 'en-US', voiceURI: 'Bubbles', localService: true, default: false },
    { name: 'Yuna', lang: 'ko-KR', voiceURI: 'Yuna', localService: true, default: false },
  ];
  // 진짜 브라우저처럼 줄을 세워 하나씩 읽는다(긴 말은 여럿으로 나뉘어 온다). done 끝까지 읽은 글
  let speaking = false, cur = null, timer = 0, queue = []; window.__spoken = [];
  const next = () => { const u = cur = queue.shift() || null; speaking = !!u; if (!u) return; setTimeout(() => u.onstart && u.onstart({}), 5);
    timer = setTimeout(() => { cur = null; speaking = queue.length > 0; window.__spoken.push(u.text); u.onend && u.onend({}); if (!cur) next(); }, window.__speechMs || 120); };
  const synth = {
    get speaking() { return speaking; }, get pending() { return false; }, paused: false,
    getVoices: () => voices.slice(),
    speak(u) { log.push({ text: u.text, rate: u.rate, volume: u.volume, voice: u.voice && u.voice.name, lang: u.lang, at: Date.now(), gesture: !!(navigator.userActivation && navigator.userActivation.isActive) }); queue.push(u); if (!cur) next(); },
    cancel() { const all = cur ? [cur, ...queue] : []; clearTimeout(timer); cur = null; queue = []; speaking = false; all.forEach(u => u.onerror && u.onerror({ error: 'interrupted' })); },
    pause() {}, resume() {}, onvoiceschanged: null, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.volume = 1; this.voice = null; this.lang = ''; this.onend = null; this.onerror = null; this.onstart = null; };
})();`;
// 음성 인식: window.__sr 에 넣은 대본을 켤 때마다 하나씩 쓴다. 없으면 아무 말도 안 들린 것
// { say: ['how', 'how long are you'], gap(조각 사이 ms), error, dup(안드로이드처럼 늘려 가며 겹쳐 줌), noEnd(끝났다는 신호가 없음), lateEnd(멈추라고 한 뒤 끝났다고 알리기까지 ms) }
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
    stop() { if (!this._on || (this._it && this._it.noEnd)) return; if (V.ear === this) V.ear = null; setTimeout(() => { if (this._fin) this._close(); this._end(); }, (this._it && this._it.lateEnd) || 10); }
    abort() { if (this._off()) setTimeout(() => { if (this.onerror) this.onerror({ error: 'aborted' }); if (this.onend) this.onend(); }, 5); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const NO_SR = `(() => { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; })();`;

// Claude 가 줄 만한 답(지어낸 것). 물음 글로 다섯 가지를 가려 준다
const BRAIN = `const brain = (prompt, better) => {
  const L = o => JSON.stringify(o);
  // 계속 듣기: ‘번호|영어’ 토막마다 ‘번호|우리말’ 한 줄. 뜻에는 그 영어를 넣어 어느 토막의 번역인지 알 수 있게
  const pc = prompt.split('PIECES TO TRANSLATE NOW:\\n')[1];
  if (pc) return pc.split('\\n').map(row => { const m = /^(\\d+)\\|(.*)$/.exec(row); if (!m) return ''; const t = m[2].replace(/[.,?!…]+$/, ''); return m[1] + '|뜻 ' + t + ' 이에요' + (/^(does|do|how|what|where|are|is|can|would)\\b/i.test(t) ? '?' : '.'); }).filter(Boolean).join('\\n');
  const m = /PARTNER'S LATEST WORDS: (.*)/.exec(prompt), en = m ? m[1].trim() : '';
  const PAIRS = {
    'how long are you planning to stay': { ko: '얼마나 머무르실 예정인가요?', en: 'How long are you planning to stay?', r: [['사흘', 'For three days.', '사흘 동안이요.'], ['일주일', 'For about a week.', '일주일쯤이요.'], ['미정', "I haven't decided yet.", '아직 정하지 않았어요.'], ['되묻기', 'Do I need to tell you the exact dates?', '정확한 날짜를 말씀드려야 하나요?'], ['보여 주기', "Here is my hotel booking.", '여기 호텔 예약이에요.']] },
    'the reserve is $45,000 but we could take 2 payments by 3:30 p.m.': { ko: '최저 낙찰가는 45,000달러인데, 오후 3시 30분까지 2번에 나눠 내실 수 있어요.', en: 'The reserve is $45,000, but we could take 2 payments by 3:30 p.m.', r: [['생각할 시간', 'Could I have some time to think about it?', '생각할 시간을 조금 주시겠어요?'], ['되묻기', 'Could you write the numbers down for me?', '숫자를 적어 주시겠어요?'], ['깎기', 'Is there any room on the $45,000?', '45,000달러에서 조정할 여지가 있나요?'], ['어려움', "I'm sorry, that's over my budget.", '죄송하지만 예산을 넘어요.']] },
    'do you want to meat at the farm': { ko: '농장에서 만날까요?', en: 'Do you want to meet at the farm?', r: [['네', 'Yes, that works for me.', '네, 좋아요.'], ['시간 묻기', 'What time should we meet?', '몇 시에 만날까요?'], ['다른 날', 'Could we do it tomorrow instead?', '내일로 할 수 있을까요?'], ['길 묻기', 'Could you send me the address?', '주소를 보내 주시겠어요?']] },
  };
  const only = /different things ME could say next\\./.test(prompt) && !/Line 1:/.test(prompt);
  const key = en.toLowerCase().replace(/[?!]$/, ''), hit = PAIRS[key] || PAIRS[key.replace(/\\.$/, '')] || (only && PAIRS[Object.keys(PAIRS).find(k => key.endsWith(k))]);
  const P = hit || { ko: '(번역) ' + '상대가 한 말이에요.', en: en ? en.charAt(0).toUpperCase() + en.slice(1) : '', r: [['네', 'Yes, of course.', '네, 그럼요.'], ['아니요', "No, I don't think so.", '아니요, 그렇지 않아요.'], ['되묻기', 'Could you tell me more?', '조금 더 말씀해 주시겠어요?'], ['생각할 시간', 'Let me think about it.', '생각해 볼게요.'], ['고마워요', 'Thank you for telling me.', '알려 주셔서 고마워요.']] };
  if (/Ready\\?/.test(prompt)) return 'OK';
  if (/Output only the Korean translation/.test(prompt)) return '(빠른) ' + P.ko;
  // 자동 말하기: 들린 우리말마다 다른 영어를 주어, 어느 글을 옮긴 것인지 알 수 있게. 말이 안 되는 소리면 물음표 하나
  const said = (/WHAT ME JUST SAID: (.*)/.exec(prompt) || [])[1];
  if (said) return { '내일은': 'About tomorrow.', '내일은 시간이 안 돼요': "I can't make it tomorrow.", '내일은 시간이 안 돼요 모레 어때요': "I can't make it tomorrow. How about the day after?", '내일은 시간이 안 되는데': "I'm not free tomorrow, though.", '내일은 시간이 안 되는데 모레는 어떠세요': "I'm not free tomorrow, but how about the day after?", '으어어': '?' }[said.trim()] || 'Okay, ' + said.replace(/[^가-힣]/g, '').length + ' letters.';
  if (/WHAT ME WANTS TO SAY: /.test(prompt)) return [L({ tag: '짧게', en: "I can't make it tomorrow.", ko: '내일은 안 돼요.' }), L({ tag: '공손하게', en: "I'm sorry, but I won't be able to make it tomorrow.", ko: '죄송하지만 내일은 어려울 것 같습니다.' }), L({ tag: '자세히', en: "I'm sorry, tomorrow doesn't work for me. Could we find another day?", ko: '죄송해요, 내일은 어려워요. 다른 날로 잡을 수 있을까요?' })].join('\\n');
  const n = +(/The (\\d) replies:/.exec(prompt) || [0, 4])[1];
  if (/ALREADY SHOWN:/.test(prompt)) return [['차근차근', 'Could we go over it step by step?', '차근차근 살펴볼 수 있을까요?'], ['고마움', 'Thank you for your patience.', '기다려 주셔서 감사합니다.'], ['겹침', P.r[0][1], P.r[0][2]], ['전화', 'Can I call you about it later?', '나중에 전화드려도 될까요?'], ['동료', 'Let me check with my colleague.', '동료에게 확인해 보겠습니다.']].slice(0, n + 1).map(([tag, en, ko]) => L({ tag, en, ko })).join('\\n');
  if (only) return P.r.slice(0, n).map(([tag, en, ko]) => L({ tag, en, ko })).join('\\n');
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
    const text = api.reply ? api.reply(body) : brain(body.system + '\\n' + body.messages[0].content, body.model.includes('sonnet')), enc = new TextEncoder();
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
  const log = window.__claude = { sample: [], tts: [], dict: [], manage: 0, off: window.__capsOff || [], sampleFail: null, ttsFail: null, slow: 0, ttsMs: 60, now: 0, peak: 0, cut: [] };   // now·peak 한꺼번에 돌고 있는 물음 수, cut 도중에 거둔 물음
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
      const text = log.reply ? log.reply(String(input)) : brain(String(input), opts.modelTier === 'default'), ts = []; let on = true; const out = () => { if (on) { on = false; log.now--; } };
      if (opts.signal) { if (opts.signal.aborted) { rej({ code: 'cancelled', message: '' }); return; } opts.signal.addEventListener('abort', () => { if (on) log.cut.push(opts.modelTier); out(); ts.forEach(clearTimeout); rej({ code: 'cancelled', message: '' }); }); }
      log.now++; log.peak = Math.max(log.peak, log.now);
      const base = (opts.modelTier === 'quick' ? 20 + (log.first || 0) : 60 + log.slow), step = 40;
      for (let i = 0, k = 0; i < text.length; i += 60, k++) { const upto = text.slice(0, i + 60); ts.push(setTimeout(() => opts.onText && opts.onText({ text: upto, delta: upto.slice(-60) }), base + k * step)); }
      ts.push(setTimeout(() => { out(); res({ text, truncated: false, modelTierApplied: opts.modelTier }); }, base + Math.ceil(text.length / 60) * step + 5));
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
  // 계속 듣기: window.__voice.say(글, 낱말 사이 ms, 쉬는 ms). piece 낱말마다 굳은 글을 주고(문장 중간일 수 있다), 띄어 쓸 곳에는 앞에 빈칸을 둔다
  const V = window.__voice = { on: false, piece: 6, at: 0, seg: null, any: false, lost: [],
    say(text, gap = 70, pause = 420) { V.on = true; let t = Math.max(Date.now(), V.at); for (const w of text.split(' ')) { t += gap; setTimeout(() => V.word(w), t - Date.now()); } V.at = t + pause; },
    word(w) { if (dictState !== 'listening' || !V.seg) { V.lost.push(w); return; } V.seg.push(w); clearTimeout(V.t); emit(H.p, { text: V.seg.join(' ') }); if (V.seg.length >= V.piece) V.settle(); else V.t = setTimeout(V.settle, 260); },
    settle() { clearTimeout(V.t); if (!V.seg || !V.seg.length) return; const t = V.seg.join(' '); V.seg = []; emit(H.p, { text: '' }); emit(H.f, { text: (V.any ? ' ' : '') + t }); V.any = true; },
    end(reason) { V.settle(); V.seg = null; setState('idle', reason); } };
  const dict = {
    start(o) {
      log.dict.push({ lang: o && o.language, gesture: !!(navigator.userActivation && navigator.userActivation.isActive) });
      if (V.on) { setState('starting'); return new Promise(res => setTimeout(() => { V.seg = []; setState('listening'); res(); }, 10)); }
      const it = window.__dictQ.shift() || {};
      setState('starting');
      if (it.error) { setTimeout(() => setState('idle', it.error), 5); return Promise.reject({ code: it.error, message: '' }); }
      return new Promise(res => setTimeout(() => { setState('listening'); cur = it; res(); (it.say || []).forEach((t, i) => setTimeout(() => { if (cur === it) emit(H.p, { text: t }); }, 30 * (i + 1))); }, 10));
    },
    stop() {
      if (dictState === 'idle') return Promise.resolve();
      setState('finishing');
      if (V.seg) return new Promise(res => setTimeout(() => { V.end('stopped'); res(); }, 15));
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
