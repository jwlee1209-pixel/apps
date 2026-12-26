// 흉내: 앱 안 인식기의 일꾼 · 브라우저 인식기 · 기기 목소리. 마이크 소리는 진짜 길(가짜 장치 → 소리 토막 → 포트)로 들어온다
//  window.__ear { boot 켜지는 데 ms, fail 켜지지 않음, tasks 받은 물음들, chunks 포트로 온 소리 토막 수, next 다음 답들(함수 또는 결과 이름), die 다음 듣기에서 죽음 }
//   답 이름: 'ok' 맞음 · 'none' 말 없음 · 'jp:덩이:조사' 조사 틀림 · 'miss:덩이' 빠뜨림 · 'sub:덩이:들린글' 다름 · 'slip:덩이:번호' 소리 실수 · 'blank' 못 알아들음 · 'alt:번호' 이어 말함 · 'pair:값'
const FAKE_WORKER = `(() => {
  const E = window.__ear = { boot: 20, fail: false, tasks: [], chunks: 0, next: [], die: false, delay: 60, tri: false, opened: 0, lasts: [], dropped: [], ended: 0 };
  const word = c => c.w[0] + c.jp;
  const make = (task, a) => {
    if (task.pair) { const v = String(a || 'pair:9').split(':'); const m = v[0] === 'pair' ? +v[1] : 9; return { heard: m >= 0 ? task.pair.a[0] : task.pair.b[0], m, top: -1, a: m >= 0 ? 0 : m, sec: 0.6, ms: 120, rtf: 0.05 }; }
    const [k, i, x] = String(a || 'ok').split(':'); let cs = task.chunks, alt = 0;
    if (k === 'alt') { alt = +i; cs = task.more[alt - 1].chunks; }
    const r = { heard: cs.map(word).join(''), d: 0, form: cs.map(word), parts: cs.map(c => ({ d: 0, del: cs.length > 1 ? -15 : 0, heard: word(c) })), jps: cs.map((c, n) => (c.ps && c.ps.length ? { c: n, m: 9, by: c.ps[0] } : null)).filter(Boolean), slips: cs.flatMap((c, n) => (c.slips || []).map((s, q) => ({ c: n, k: q, m: 60 }))), sec: 1.6, ms: 300, rtf: 0.1 };
    if (alt) r.alt = alt;
    if (k === 'blank') return { heard: '', d: -99, parts: [], jps: [], slips: [], sec: 0.4, ms: 90, rtf: 0.1 };
    if (k === 'jp') { const j = r.jps.find(z => z.c === +i); j.m = -6; j.by = x; r.parts[i].d = -5; r.d = -5; r.parts[i].heard = cs[i].w[0] + x; r.heard = cs.map((c, n) => (n === +i ? c.w[0] + x : word(c))).join(''); }
    if (k === 'miss') { r.parts[i] = { d: -30, del: 32, heard: '', gone: true }; r.d = -30; r.heard = cs.map((c, n) => (n === +i ? '' : word(c))).join(''); }
    if (k === 'sub') { r.parts[i] = { d: -19, del: 3, heard: x || '電話' }; r.d = -19; r.heard = cs.map((c, n) => (n === +i ? x || '電話' : word(c))).join(''); }
    if (k === 'near') { r.parts[i] = { d: -9, del: -3, heard: x || '?' }; r.d = -9; r.heard = cs.map((c, n) => (n === +i ? x || '?' : word(c))).join(''); }
    if (k === 'slip') { const z = r.slips.find(q => q.c === +i && q.k === +(x || 0)); if (z) z.m = -60; }
    return r;
  };
  window.Worker = class { constructor() { this.onmessage = null; this.dead = false; E.w = this; this.cur = null; }
    out(m) { if (!this.dead && this.onmessage) this.onmessage({ data: m }); }
    terminate() { this.dead = true; }
    postMessage(m) {
      if (m.kit) setTimeout(() => this.out(E.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), E.boot);
      if (m.drop && this.cur && this.cur.gen === m.drop) { E.dropped.push(m.drop); clearTimeout(this.cur.t); this.cur = null; }
      if (m.end && this.cur && this.cur.gen === m.end) { E.ended++; this.go(this.cur, true); }
      if (m.open) { const o = m.open, me = this.cur = { gen: o.gen, o, n: 0, said: false }; E.opened++; E.tasks.push(o.task); E.last = o; E.lasts.push({ gen: o.gen, after: o.after, keep: o.keep });
        o.port.onmessage = () => { E.chunks++; me.n++; if (this.cur !== me) return; this.out({ gen: me.gen, lv: 0.4, talk: me.n > 1 && !me.said }); if (me.n === 3 && !me.said) { if (E.hold) return; this.go(me); } }; }
    }
    go(me, ended) { if (me.said) return; me.said = true; const a = E.next.length ? E.next.shift() : 'ok';
      if (E.die) { E.die = false; this.out({ fail: '도중에 죽음' }); return; }
      if (a === 'none') { this.out({ gen: me.gen, none: true }); return; }
      const r = typeof a === 'function' ? a(me.o.task) : make(me.o.task, a); this.out({ gen: me.gen, busy: true });
      me.t = setTimeout(() => { if (this.cur !== me) return; if (E.tri && !ended) { this.out({ gen: me.gen, tri: r }); if (this.cur === me) me.t = setTimeout(() => { this.out({ gen: me.gen, done: r }); this.cur = null; }, 200); return; } this.out({ gen: me.gen, done: r }); if (this.cur === me) this.cur = null; }, E.delay); }
  };
})();`;
// 기기 목소리: 말한 글을 적어 두고 금방 끝낸다
const FAKE_TTS = `(() => { const L = window.__said = []; const vs = [{ name: 'Google 日本語', lang: 'ja-JP', voiceURI: 'g-ja', localService: false, default: true }, { name: 'Kyoko', lang: 'ja-JP', voiceURI: 'kyoko', localService: true, default: false }]; let cur = null;
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.rate = 1; this.pitch = 1; } };
  const S = { speaking: false, pending: false, paused: false, getVoices: () => vs, addEventListener() {}, removeEventListener() {}, resume() {}, pause() {}, cancel() { const c = cur; cur = null; S.speaking = false; if (c && c.onerror) setTimeout(() => c.onerror({ error: 'interrupted' })); }, speak(u) { L.push({ t: u.text, r: u.rate, v: u.voice && u.voice.name }); cur = u; S.speaking = true; setTimeout(() => { if (cur !== u) return; if (u.onstart) u.onstart({}); setTimeout(() => { if (cur !== u) return; cur = null; S.speaking = false; if (u.onend) u.onend({}); }, window.__ttsMs || 60); }, 5); } };
  Object.defineProperty(window, 'speechSynthesis', { value: S, configurable: true }); })();`;
// 브라우저 음성 인식: window.__sr.next 에 넣은 글을 돌려준다. '!network' 처럼 적으면 오류, null 이면 아무 답도 하지 않음
const FAKE_SR = `(() => { const R = window.__sr = { next: [], log: [], abort: 0 }; class SR { start() { R.log.push({ lang: this.lang, cont: this.continuous }); this.on = true; const a = R.next.length ? R.next.shift() : ''; if (a === null) return; setTimeout(() => { if (!this.on) return; if (this.onaudiostart) this.onaudiostart({}); if (String(a)[0] === '!') { if (this.onerror) this.onerror({ error: String(a).slice(1) }); if (this.onend) this.onend({}); return; }
      if (a) { if (this.onspeechstart) this.onspeechstart({}); const list = Array.isArray(a) ? a : [a], res = Object.assign(list.map(t => ({ transcript: t, confidence: 0.9 })), { isFinal: true }); if (this.onresult) this.onresult({ resultIndex: 0, results: [res] }); } setTimeout(() => { if (this.on && this.onend) this.onend({}); }, a ? 500 : 30); }, 60); }
    stop() { setTimeout(() => { if (this.on && this.onend) this.onend({}); }, 20); } abort() { this.on = false; R.abort++; } }
  window.SpeechRecognition = window.webkitSpeechRecognition = SR; })();`;
const NO_SR = 'try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;';
module.exports = { FAKE_WORKER, FAKE_TTS, FAKE_SR, NO_SR };
