// 시험용 흉내: 기기 목소리(speechSynthesis) · 브라우저 음성 인식 · Claude API(오는 대로 흘려 보냄). 상대의 말은 모두 지어낸 것
//  말하는 사람의 글은 말마디마다 빈칸을 두고 적는다(‘今日は どの辺りを’). 인식기는 빈칸 없이 붙여서 준다
const SPEECH_MOCK = `(() => {
  const log = []; window.__speech = log;
  const voices = [
    { name: 'Yuna', lang: 'ko-KR', voiceURI: 'Yuna', localService: true, default: true },
    { name: 'Eddy (일본어(일본))', lang: 'ja-JP', voiceURI: 'Eddy', localService: true, default: false },
    { name: 'Kyoko', lang: 'ja-JP', voiceURI: 'Kyoko', localService: true, default: false },
    { name: 'Samantha', lang: 'en-US', voiceURI: 'Samantha', localService: true, default: false },
  ];
  // 진짜 브라우저처럼 줄을 세워 하나씩 읽는다(긴 말은 여럿으로 나뉘어 온다). __spoken 끝까지 읽은 글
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
// { say: ['今日は', '今日はどの辺りを'], gap(조각 사이 ms), error, dup(안드로이드처럼 늘려 가며 겹쳐 줌), noEnd(끝났다는 신호가 없음), lateEnd(멈추라고 한 뒤 끝났다고 알리기까지 ms) }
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
      this._res = [...this._fin.map(t => this._mk(t, true, 0.9)), this._mk(slip.join(''), false, 0.5)]; this._emit(this._fin.length);
      this._r = setTimeout(() => this._close(), V.rest);
    }
    _close() {
      if (!this._on || !this._utt || !this._utt.length) return;
      this._fin.push(this._utt.join('')); this._utt = []; this._res = this._fin.map(t => this._mk(t, true, 0.9)); this._emit(this._fin.length - 1);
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
  // 계속 듣기: ‘번호|일본어’ 토막마다 ‘번호|우리말’ 한 줄. 뜻에는 그 일본어를 넣어 어느 토막의 번역인지 알 수 있게(가나·한자가 든 줄은 앱이 버리므로 꺾쇠 안에)
  const pc = prompt.split('PIECES TO TRANSLATE NOW:\\n')[1];
  if (pc) return pc.split('\\n').map(row => { const m = /^(\\d+)\\|(.*)$/.exec(row); if (!m) return ''; const t = m[2].replace(/[、。？！…]+$/, ''); return m[1] + '|뜻 ' + t + ' 이에요' + (/か$/.test(t) ? '?' : '.'); }).filter(Boolean).join('\\n');
  const m = /PARTNER'S LATEST WORDS: (.*)/.exec(prompt), ja = m ? m[1].trim() : '';
  const PAIRS = {
    '今日はどの辺りを回る予定ですか': { ko: '오늘은 어느 쪽을 돌아보실 예정인가요?', ja: '今日はどの辺りを回る予定ですか？', r: [['시내', '市内を回る予定です。', 'しないお まわる よていです', '시내를 돌아볼 예정이에요.'], ['목장', '牧場に行く予定です。', 'ぼくじょうに いく よていです', '목장에 갈 예정이에요.'], ['미정', 'まだ決めていません。', 'まだ きめて いません', '아직 정하지 않았어요.'], ['되묻기', 'どこか面白い場所を教えていただけますか。', 'どこか おもしろい ばしょお おしえて いただけますか', '재미있는 곳을 알려 주시겠어요?'], ['보여 주기', 'こちらが予定表です。', 'こちらが よていひょうです', '여기 일정표예요.']] },
    'お台は4500万円ですが午後3時半までに2回に分けて払うこともできます': { ko: '시작 가격은 4,500만 엔인데, 오후 3시 반까지 2번에 나눠 내실 수도 있어요.', ja: 'お台は4500万円ですが、午後3時半までに2回に分けて払うこともできます。', r: [['생각할 시간', '少し考える時間をいただけますか。', 'すこし かんがえる じかんお いただけますか', '생각할 시간을 조금 주시겠어요?'], ['되묻기', '金額を紙に書いていただけますか。', 'きんがくお かみに かいて いただけますか', '금액을 종이에 적어 주시겠어요?'], ['세금', '4500万円は税込みですか。', 'よんせん ごひゃくまんえんわ ぜいこみですか', '4,500만 엔은 세금 포함인가요?'], ['어려움', 'すみませんが、難しいです。', 'すみませんが、 むずかしいです', '죄송하지만 어려워요.']] },
    'お台は4500万円ですが支払いは今日の午後3時半までにお願いします': { ko: '시작 가격은 4,500만 엔인데, 대금은 오늘 오후 3시 30분까지 부탁드려요.', ja: 'お台は4500万円ですが、支払いは今日の午後3時半までにお願いします。', r: [['세금 확인', '税込みの金額ですか。', 'ぜいこみの きんがくですか', '세금이 포함된 금액인가요?'], ['내는 방법', '振り込みでもいいですか。', 'ふりこみでも いいですか', '계좌로 보내도 되나요?'], ['적어 달라기', '金額を紙に書いていただけますか。', 'きんがくお かみに かいて いただけますか', '금액을 종이에 적어 주시겠어요?'], ['시간', 'もう少し時間をいただけますか。', 'もうすこし じかんお いただけますか', '시간을 조금 더 주시겠어요?']] },
    'その決闘に興味がありますか': { ko: '그 혈통에 관심이 있으세요?', ja: 'その血統に興味がありますか？', r: [['네', 'はい、興味があります。', 'はい、 きょうみが あります', '네, 관심이 있어요.'], ['자세히', '詳しく教えていただけますか。', 'くわしく おしえて いただけますか', '자세히 알려 주시겠어요?'], ['아니요', '今はあまりありません。', 'いまわ あまり ありません', '지금은 별로 없어요.'], ['자료', '資料を見せていただけますか。', 'しりょうお みせて いただけますか', '자료를 보여 주시겠어요?']] },
  };
  const bare = s => s.replace(/[、。？！…\\s]/g, ''), only = /ME could say next, \\d in all, each different/.test(prompt) && !/Line 1:/.test(prompt);
  const key = bare(ja), hit = PAIRS[Object.keys(PAIRS).find(k => key === k || only && key.endsWith(k))];
  const P = hit || { ko: '(번역) 상대가 한 말이에요.', ja: ja ? (/[。？]$/.test(ja) ? ja : ja + (/か$/.test(ja) ? '？' : '。')) : '', r: [['네', 'はい、もちろんです。', 'はい、 もちろんです', '네, 그럼요.'], ['아니요', 'いいえ、そうは思いません。', 'いいえ、 そうわ おもいません', '아니요, 그렇지 않아요.'], ['되묻기', 'もう少し教えていただけますか。', 'もうすこし おしえて いただけますか', '조금 더 말씀해 주시겠어요?'], ['생각할 시간', 'ちょっと考えさせてください。', 'ちょっと かんがえさせて ください', '생각해 볼게요.'], ['고마워요', '教えてくださってありがとうございます。', 'おしえて くださって ありがとう ございます', '알려 주셔서 고마워요.']] };
  const rows = xs => xs.map(([tag, ja, yomi, ko]) => L({ tag, ja, yomi, ko })).join('\\n');
  if (/Ready\\?/.test(prompt)) return 'OK';
  if (/Output only the Korean translation/.test(prompt)) return '(빠른) ' + P.ko;
  // 자동 말하기: 들린 우리말마다 다른 일본어를 주어, 어느 글을 옮긴 것인지 알 수 있게. 말이 안 되는 소리면 물음표 하나. 읽는 소리는 다음 줄에
  const said = (/WHAT ME JUST SAID: (.*)/.exec(prompt) || [])[1];
  if (said) { const x = { '내일은': ['明日のことです。', 'あしたの ことです'], '내일은 시간이 안 돼요': ['明日は都合が悪いです。', 'あしたわ つごうが わるいです'], '내일은 시간이 안 돼요 모레 어때요': ['明日は都合が悪いです。明後日はいかがですか？', 'あしたわ つごうが わるいです。 あさってわ いかがですか'], '내일은 시간이 안 되는데': ['明日は都合が悪いのですが。', 'あしたわ つごうが わるいのですが'], '내일은 시간이 안 되는데 모레는 어떠세요': ['明日は都合が悪いのですが、明後日はいかがですか？', 'あしたわ つごうが わるいのですが、 あさってわ いかがですか'], '으어어': ['?'] }[said.trim()] || ['はい、' + said.replace(/[^가-힣]/g, '').length + '文字です。', 'はい、 もじです'];
    return x.length > 1 ? L({ ja: x[0] }) + '\\n' + L({ yomi: x[1] }) : L({ ja: '?' }); }
  if (/WHAT ME WANTS TO SAY: /.test(prompt)) return rows([['짧게', '明日は無理です。', 'あしたわ むりです', '내일은 안 돼요.'], ['공손하게', '申し訳ありませんが、明日は難しいです。', 'もうしわけ ありませんが、 あしたわ むずかしいです', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'すみません、明日は都合が悪いです。別の日にできますか。', 'すみません、 あしたわ つごうが わるいです。 べつの ひに できますか', '죄송해요, 내일은 어려워요. 다른 날로 할 수 있을까요?']]);
  const n = +(/The (\\d) replies:/.exec(prompt) || [0, 4])[1];
  if (/ALREADY SHOWN:/.test(prompt)) return rows([['차근차근', '一つずつ確認してもいいですか。', 'ひとつずつ かくにんしても いいですか', '하나씩 확인해도 될까요?'], ['고마움', '待ってくださってありがとうございます。', 'まって くださって ありがとう ございます', '기다려 주셔서 감사합니다.'], ['겹침', ...P.r[0].slice(1)], ['전화', 'あとで電話してもいいですか。', 'あとで でんわしても いいですか', '나중에 전화드려도 될까요?'], ['동료', '同僚に確認してみます。', 'どうりょうに かくにんして みます', '동료에게 확인해 보겠습니다.']].slice(0, n + 1));
  if (only) return rows(P.r.slice(0, n));
  return [L({ ko: P.ko }), L({ ja: P.ja }), rows(P.r.slice(0, n))].join('\\n');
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

module.exports = { SPEECH_MOCK, SR_MOCK, NO_SR, API_MOCK, BRAIN };
