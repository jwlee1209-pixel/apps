// 잰 숫자 다루기: 지어낸 목소리를 채점 일꾼에 넣어 잰 것(tools/measure.js). 폴더/raw/*.json 에서, 폴더를 주지 않으면 묶어 둔 tools/cal.br 에서 읽는다
//  그래서 채점 규칙이나 기준값만 고칠 때는 소리를 다시 만들지 않아도 된다. 내용(문장)이나 인식기 모형이 바뀌면 다시 잴 것
const fs = require('fs'), path = require('path'), zlib = require('zlib'), PACK = path.join(__dirname, 'cal.br'), HELD = /_mei$/;      // HELD: 기준을 정할 때 쓰지 않고 성적만 보는 목소리(Open JTalk)
function load(root) {
  if (!root) return JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(PACK)));
  const d = path.join(root, 'raw'); return Object.fromEntries(fs.readdirSync(d).filter(f => f.endsWith('.json')).sort().map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))]));
}
const pack = all => { fs.writeFileSync(PACK, zlib.brotliCompressSync(JSON.stringify(all), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } })); return fs.statSync(PACK).size; };
const pick = (all, set, held = false) => Object.keys(all).filter(k => k.startsWith(set + '_') && HELD.test(k) === held).flatMap(k => all[k]);
// 잰 줄 하나를 앱의 규칙 그대로 채점(N: test/load.js 가 준 핵심 코드)
function judge(N, x, strict = 1) {
  const s = N.SENT_BY.get(x.t); if (!s) return undefined; const T = N.taskOf(s, x.a != null ? { a: x.a, b: x.a, all: true } : { all: true }); if (x.none || !x.parts) return N.judgeOf(T, null, strict);
  const at = new Map(); T.meta.forEach((m, c) => m.slips.forEach((q, k) => at.set(q.key, { c, k })));
  return N.judgeOf(T, { heard: x.h, d: x.d, form: x.form, parts: x.parts.map(p => ({ d: p[0], del: p[1], heard: p[2], gone: !!p[3] })), jps: x.jps.map(j => ({ c: j[0], m: j[1], by: j[2] })), slips: x.slips.filter(z => at.has(z[0])).map(z => Object.assign({ m: z[1] }, at.get(z[0]))) }, strict);
}
// f 에 맞는 것이 [몇 개, 모두 몇 개]
const rate = (N, rows, f, strict) => { let n = 0, k = 0; for (const x of rows) { const v = judge(N, x, strict); if (!v) continue; n++; if (f(v, x)) k++; } return [k, n]; };
const pairRate = (N, rows, f) => { let n = 0, k = 0; for (const x of rows) { if (x.d == null) continue; const id = /^([a-z]+)(\d)$/.exec(x.pr), a = x.s === 'a', v = N.judgePair({ heard: x.h, m: a ? x.d : -x.d, top: x.top }, N.pairBar(id[1], +id[2], a ? 0 : 1)); n++; if (f(v)) k++; } return [k, n]; };
// 무엇을 볼지
const IS = { good: v => v.good, pass: v => v.score >= 75, core: v => !v.unsure && v.chunks.every(c => c.st === 'ok'), jp: (v, x) => !!v.chunks[x.c].jp, miss: (v, x) => v.chunks[x.c].st === 'miss', sub: (v, x) => v.chunks[x.c].st !== 'ok', told: (v, x) => v.chunks[x.c].slips.some(q => q.key === x.g) };
module.exports = { load, pack, pick, judge, rate, pairRate, IS };
