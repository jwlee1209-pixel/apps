// 앱 인식기·앱 번역기 흉내: 진짜 일꾼 대신 넣어, 언제 무슨 글조각이 오는지 시험이 정한다(마이크 소리는 진짜 길로 들어온다)
//  ear { boot 켜지는 데 걸리는 ms, fail 켜지지 않음, tail 듣기를 끊은 뒤에 마저 적을 말, late 그것을 적는 데 걸리는 ms, v 소리 크기 }
const FAKE_EAR = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, tail: '', late: 300, v: 0.02 }, cfg))}, runs = [];
let on = false;
const pieces = (text, at) => text.split(' ').map((w, i) => ['▁' + w, at + i * 0.3]);
self.onmessage = e => { const m = e.data;
  if (m.kit) setTimeout(() => { if (C.fail) postMessage({ fail: '흉내 고장' }); else { on = true; postMessage({ ready: true, ms: 1 }); for (const r of runs) begin(r); } }, C.boot);
  if (m.open) { const r = { gen: m.open.gen, n: 0, till: 0 }; runs.push(r); postMessage({ opened: { gen: r.gen, rate: m.open.rate, words: m.open.words } }); m.open.port.onmessage = x => { if (!r.n) postMessage({ sound: r.gen }); r.n += x.data.length || 0; }; if (on) begin(r); }
  if (m.end) { const r = runs.find(x => x.gen === m.end); if (r) { clearInterval(r.iv); setTimeout(() => { if (C.tail && r.n) postMessage({ gen: r.gen, w: pieces(C.tail, r.till), till: r.till + 1, lag: 0, rtf: 0.1 }); postMessage({ gen: r.gen, over: true, heardAudio: r.n }); }, C.late); } }
  if (m.drop) { const r = runs.find(x => x.gen === m.drop); if (r) clearInterval(r.iv); }
  if (m.die) postMessage({ fail: '도중에 죽음' });
  if (m.cfg) Object.assign(C, m.cfg);
  if (m.fake) { const r = runs.find(x => x.gen === m.fake.gen); if (r) { r.till = m.fake.till; postMessage(m.fake); } } };
function begin(r) { r.iv = setInterval(() => { if (C.v != null) postMessage({ gen: r.gen, v: C.v }); }, 100); }`;
//  mt { boot, fail, ms 문장 하나에 걸리는 ms, die 이만큼 옮긴 뒤 멎음 }
const FAKE_MT = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, ms: 15, die: 0 }, cfg))}; let n = 0;
self.onmessage = e => { const m = e.data; if (m.kit) setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot); if (m.t) { n++; if (C.die && n > C.die) { postMessage({ fail: '번역기 멎음' }); return; } setTimeout(() => postMessage({ id: m.id, k: m.t.map(t => (/garbled/.test(t) && !/^- /.test(t) ? '깨진 \\ufffd지 뜻' : '앱뜻 ' + t)) }), C.ms); } };`;
// 화면 쪽 도우미: window.__own.say(글, 낱말마다 초, 묶음마다 ms) 말하는 사람. 0.3초에 한 낱말, 1.28초 묶음으로 글조각이 온다
const OWN_PAGE = `(() => { window.__own = { opened: [], till: 0, gen: () => [...window.__talk.OWN.keys()].pop(),
  put(w, till, more) { window.__talk.KIT.ear.w.postMessage({ fake: Object.assign({ gen: this.gen(), w, till, lag: 0, rtf: 0.1 }, more) }); this.till = till; },
  say(text, per = 0.3, real = 70) { const g = this.gen(), t0 = this.till, ws = text.split(' ').map((w, i) => ['▁' + w, Math.round((t0 + (i + 1) * per) * 100) / 100]), end = t0 + ws.length * per; let k = 0, till = t0, n = 0;
    return new Promise(ok => { const go = () => { if (this.gen() !== g || till >= end) { ok(); return; } till = Math.round((till + 1.28) * 100) / 100; const now = []; while (k < ws.length && ws[k][1] <= till) now.push(ws[k++]); this.put(now, till); setTimeout(go, real); }; go(); }); },
  rest(sec = 2.6) { for (let i = 0; i < sec; i += 1.28) this.put([], Math.round((this.till + 1.28) * 100) / 100); } }; })();`;
// 일꾼이 보낸 말을 엿듣는다: 듣기를 열 때 받은 것(opened: 용어·표본율)과 소리가 정말 일꾼에게 닿았는지(sound)
const SPY = `(() => { const W = window.Worker; window.__opened = []; window.__sound = []; window.Worker = class extends W { constructor(u) { super(u); this.addEventListener('message', e => { const m = e.data || {}; if (m.opened) window.__opened.push(m.opened); if (m.sound) window.__sound.push(m.sound); }); } }; })();`;
module.exports = { FAKE_EAR, FAKE_MT, OWN_PAGE, SPY };
