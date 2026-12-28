// 앱 인식기·앱 번역기 흉내: 진짜 일꾼 대신 넣어, 언제 무슨 글이 오는지 시험이 정한다(마이크 소리는 진짜 길로 들어온다)
//  일꾼과 주고받는 말은 src/asr/ear-worker.js 의 것과 같다: 말하는 동안 고칠 수 있는 초벌(fin 아님)을 되풀이해 주고, 쉬면 굳은 글(fin)
//  ear { boot 켜지는 데 걸리는 ms, fail 켜지지 않음, tail 듣기를 끊은 뒤에 마저 적을 말, late 그것을 적는 데 걸리는 ms }
const FAKE_EAR = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, tail: '', late: 300 }, cfg))}, runs = [];
const glyphs = (text, at) => [...(/[가-힣]/.test(text) ? '▁' + text.replace(/ /g, '▁') : text.replace(/ /g, ''))].map((c, i) => [c, Math.round((at + i * 0.12) * 100) / 100, 0]);
self.onmessage = e => { const m = e.data;
  if (m.kit) setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot);
  if (m.open) { const r = { gen: m.open.gen, n: 0, till: 0 }; runs.push(r); postMessage({ opened: { gen: r.gen, rate: m.open.rate, words: m.open.words } }); m.open.port.onmessage = x => { if (!r.n) postMessage({ sound: r.gen }); r.n += x.data.length || 0; }; }
  if (m.end) { const r = runs.find(x => x.gen === m.end); if (r) setTimeout(() => { if (C.tail && r.n) postMessage({ gen: r.gen, w: glyphs(C.tail, r.till), fin: true, rest: true, on: false, lag: 0, rtf: 0.1 }); postMessage({ gen: r.gen, over: true }); }, C.late); }
  if (m.die) postMessage({ fail: '도중에 죽음' });
  if (m.cfg) Object.assign(C, m.cfg);
  if (m.fake) { const r = runs.find(x => x.gen === m.fake.gen); if (r) { if (m.fake.text !== undefined) { m.fake.w = glyphs(m.fake.text, r.till); if (m.fake.fin) r.till += m.fake.w.length * 0.12 + 0.6; delete m.fake.text; } postMessage(m.fake); } } };`;
//  mt { boot, fail, ms 한 번에 걸리는 ms, die 이만큼 옮긴 뒤 멎음 }. 우리말이 오면 중국어로, 중국어가 오면 우리말로
const FAKE_MT = (cfg = {}) => `const C = ${JSON.stringify(Object.assign({ boot: 20, fail: false, ms: 15, die: 0 }, cfg))}; let n = 0;
self.onmessage = e => { const m = e.data; if (m.kit) setTimeout(() => postMessage(C.fail ? { fail: '흉내 고장' } : { ready: true, ms: 1 }), C.boot); if (m.t) { n++; if (C.die && n > C.die) { postMessage({ fail: '번역기 멎음' }); return; } setTimeout(() => postMessage({ id: m.id, k: m.t.map(t => (/[가-힣]/.test(t) ? '机器翻译的第' + t.length + '句话。' : /乱码/.test(t) ? '깨진 \\ufffd\\ufffd글자 ' + t.replace(/[。？]$/, '') + ' 입니다.' : '앱뜻 ' + t.replace(/[。？]$/, '') + ' 입니다.')), e: m.t }), C.ms); } };`;
// 화면 쪽 도우미: window.__own.say(글, 말마디마다 ms) 말하는 사람. put(보낼 것, 'my') 는 우리말 인식기 쪽. 말마디(빈칸)마다 초벌이 늘고, 끝나면 굳는다(fin). 끝내 굳히지 않으려면 say(글, ms, false)
const OWN_PAGE = `(() => { window.__own = { gen: () => [...window.__kouyi.OWN.keys()].pop(),
  put(m, k = 'ear') { window.__kouyi.KIT[k].w.postMessage({ fake: Object.assign({ gen: this.gen(), lag: 0, rtf: 0.1, rest: false, on: true, fin: false }, m) }); },
  async say(text, ms = 40, end = true) { const g = this.gen(), ws = text.split(' '); this.put({ on: true }); for (let i = 1; i <= ws.length; i++) { await new Promise(r => setTimeout(r, ms)); if (this.gen() !== g) return; this.put({ text: ws.slice(0, i).join('') }); } if (!end) return; await new Promise(r => setTimeout(r, ms)); this.put({ text, fin: true, rest: true, on: false }); } }; })();`;
// 일꾼이 보낸 말을 엿듣는다: 듣기를 열 때 받은 것(opened: 용어·표본율)과 소리가 정말 일꾼에게 닿았는지(sound)
const SPY = `(() => { const W = window.Worker; window.__opened = []; window.__sound = []; window.__workers = 0; window.Worker = class extends W { constructor(u) { super(u); window.__workers++; this.addEventListener('message', e => { const m = e.data || {}; if (m.opened) window.__opened.push(m.opened); if (m.sound) window.__sound.push(m.sound); }); } }; })();`;
module.exports = { FAKE_EAR, FAKE_MT, OWN_PAGE, SPY };
