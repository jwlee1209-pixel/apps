// 앱 인식기·앱 번역기 흉내: 진짜 일꾼 대신 넣어, 언제 무슨 글이 오는지 시험이 정한다(마이크 소리는 진짜 길로 들어온다)
//  일꾼과 주고받는 말은 src/asr/ear-worker.js 의 것과 같다: 1.28초마다 새 글조각만 오고, 나온 글은 바뀌지 않는다
//  ear { boot 켜지는 데 걸리는 ms, fail 켜지지 않음, tail 듣기를 끊은 뒤에 마저 적을 말, late 그것을 적는 데 걸리는 ms }
const FAKE_EAR = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, tail: '', late: 300 }, cfg))}, runs = [];
const pieces = (text, at) => text.split(' ').map((w, i) => ['▁' + w, at + i * 0.3]);
self.onmessage = e => { const m = e.data;
  if (m.kit) setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot);
  if (m.open) { const r = { gen: m.open.gen, n: 0, till: 0 }; runs.push(r); postMessage({ opened: { gen: r.gen, rate: m.open.rate, words: m.open.words } }); m.open.port.onmessage = x => { if (!r.n) postMessage({ sound: r.gen }); r.n += x.data.length || 0; }; }
  if (m.end) { const r = runs.find(x => x.gen === m.end); if (r) setTimeout(() => { if (C.tail && r.n) postMessage({ gen: r.gen, w: pieces(C.tail, r.till), till: r.till + 3, lag: 0, rtf: 0.1 }); postMessage({ gen: r.gen, over: true }); }, C.late); }
  if (m.die) postMessage({ fail: '도중에 죽음' });
  if (m.cfg) Object.assign(C, m.cfg);
  if (m.fake) { const r = runs.find(x => x.gen === m.fake.gen); if (r) { r.till = m.fake.till; postMessage(m.fake); } } };`;
// 우리말 인식기(중국어 통역의 일꾼): 말하는 동안 고칠 수 있는 초벌(fin 아님)을 되풀이해 주고, 쉬면 굳은 글(fin)
const FAKE_MY = `const runs = [], glyphs = (text, at) => [...('▁' + text.replace(/ /g, '▁'))].map((c, i) => [c, Math.round((at + i * 0.12) * 100) / 100, 0]);
self.onmessage = e => { const m = e.data;
  if (m.kit) setTimeout(() => postMessage({ ready: true, ms: 1 }), 20);
  if (m.open) { const r = { gen: m.open.gen, n: 0 }; runs.push(r); postMessage({ opened: { gen: r.gen, rate: m.open.rate, words: m.open.words } }); m.open.port.onmessage = x => { if (!r.n) postMessage({ sound: r.gen }); r.n += x.data.length || 0; }; }
  if (m.end) setTimeout(() => postMessage({ gen: m.end, over: true }), 100);
  if (m.fake) { m.fake.w = glyphs(m.fake.text, 0); delete m.fake.text; postMessage(m.fake); } };`;
//  mt { boot, fail, ms 한 번에 걸리는 ms, die 이만큼 옮긴 뒤 멎음, say 우리말을 옮긴 영어, back 외국어를 되옮긴 우리말 }. 우리말이 오면 그 외국어로(mach), 외국어가 오면 우리말로
const FAKE_MT = (cfg = {}, mach = '') => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, ms: 15, die: 0, say: 'This is what I said.', back: '' }, cfg))}; let n = 0;
self.onmessage = e => { const m = e.data; if (m.kit) setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot); if (m.t) { n++; if (C.die && n > C.die) { postMessage({ fail: '번역기 멎음' }); return; } const say = C.say; setTimeout(() => postMessage({ id: m.id, k: m.only === 'a' ? [] : m.t.map(t => (m.only === 'b' || /[가-힣]/.test(t) ? ${JSON.stringify(mach)} : C.back ? C.back : /xqzt/i.test(t) ? '깨진 \\ufffd\\ufffd글자 ' + t.replace(/[.?!]$/, '') + ' 입니다.' : '앱뜻 ' + t.replace(/\\s*[.?!]$/, '') + ' 입니다.')), e: m.t.map(t => (m.only === 'a' ? say : m.only === 'b' ? t : 'the meaning is ' + t)) }), C.ms); } };`;
// 화면 쪽 도우미: window.__own.say(글, 묶음마다 ms) 말하는 사람. 0.3초에 한 낱말, 1.28초 묶음으로 글조각이 온다. rest(초) 말을 쉼. my(글) 우리말 인식기 쪽
const OWN_PAGE = `(() => { window.__own = { till: 0, gen: () => [...window.__interp.OWN.keys()].pop(),
  put(w, till, more) { window.__interp.KIT.ear.w.postMessage({ fake: Object.assign({ gen: this.gen(), w, till, lag: 0, rtf: 0.1 }, more) }); this.till = till; },
  say(text, real = 60, per = 0.3) { const g = this.gen(), t0 = this.till, ws = text.split(' ').map((w, i) => ['▁' + w, Math.round((t0 + (i + 1) * per) * 100) / 100]), end = t0 + ws.length * per; let k = 0, till = t0;
    return new Promise(ok => { const go = () => { if (this.gen() !== g || till >= end) { ok(); return; } till = Math.round((till + 1.28) * 100) / 100; const now = []; while (k < ws.length && ws[k][1] <= till) now.push(ws[k++]); this.put(now, till); setTimeout(go, real); }; go(); }); },
  rest(sec = 2.6) { for (let i = 0; i < sec; i += 1.28) this.put([], Math.round((this.till + 1.28) * 100) / 100); },
  my(text, more) { window.__interp.KIT.my.w.postMessage({ fake: Object.assign({ gen: this.gen(), text, lag: 0, rtf: 0.1, fin: true, rest: true, on: false }, more) }); } }; })();`;
// 일꾼이 보낸 말을 엿듣는다: 듣기를 열 때 받은 것(opened: 용어·표본율)과 소리가 정말 일꾼에게 닿았는지(sound)
const SPY = `(() => { const W = window.Worker; window.__opened = []; window.__sound = []; window.__workers = 0; window.Worker = class extends W { constructor(u) { super(u); window.__workers++; this.addEventListener('message', e => { const m = e.data || {}; if (m.opened) window.__opened.push(m.opened); if (m.sound) window.__sound.push(m.sound); }); } }; })();`;
module.exports = { FAKE_EAR, FAKE_MY, FAKE_MT, OWN_PAGE, SPY };
