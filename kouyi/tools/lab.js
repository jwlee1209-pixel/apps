// 도구와 시험이 함께 쓰는 것: 앱의 일꾼 코드(알아듣기·번역)를 Node 에서 그대로 돌린다. 소리를 만드는 것은 tools/say.py
//  모형은 시험 폴더(임시 폴더 kouyi-kit, 약 570MB)에 받아 둔 것을 쓴다(없으면 받는다). 실행기는 앱과 같은 웹어셈블리
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const root = path.join(__dirname, '..'), ASR = path.join(root, '..', 'nihongo', 'src', 'asr'), MODELS = require('../src/asr/models.js'), K = require('../test/kit-server.js');
const raw = f => new Uint8Array(fs.readFileSync(path.join(K.KITDIR, f.sha)));
async function runtime() {
  K.fetchModels();
  const ort = await import(path.join(ASR, 'ort.mjs'));
  if (!ort.env.wasm.wasmBinary) { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = zlib.gunzipSync(fs.readFileSync(path.join(ASR, 'ort.bin'))); ort.env.logLevel = 'error'; }
  return { ort, mk: u => ort.InferenceSession.create(u, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
}
const take = (code, out) => vm.runInThisContext('(function(self,postMessage){' + code + `;return {${out}}})`)({ postMessage() {} }, () => {});
// 앱 인식기: lang zh 상대의 중국어(kit ear), ko 내 우리말(kit my)
async function openEar(lang = 'zh', edit) {
  const { ort, mk } = await runtime(), by = Object.fromEntries(MODELS[lang === 'ko' ? 'my' : 'ear'].map(f => [f.id, f])), S = {}, code = fs.readFileSync(path.join(root, 'src', 'asr', 'ear-worker.js'), 'utf8');
  const { Ear } = take(edit ? edit(code) : code, 'Ear');
  for (const n of ['enc', 'dec', 'join']) S[n] = await mk(raw(by[n]));
  S.vad = await mk(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(ASR, 'vad.bin')))));
  return new Ear(ort, S, Buffer.from(raw(by.tok)).toString('utf8').split('\n').filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))), lang);
}
// 앱 번역기: kit ko 중국어 → 우리말, zh 우리말 → 중국어. 글 → { en, to }
async function openMt(kit = 'ko') {
  const { ort, mk } = await runtime(), by = Object.fromEntries(MODELS[kit].map(f => [f.id, f])), T = id => Buffer.from(raw(by[id])).toString('utf8');
  const { Nmt, Pieces } = take(fs.readFileSync(path.join(ASR, 'mt-worker.js'), 'utf8'), 'Nmt, Pieces');
  const J = new Nmt(ort, await mk(raw(by.je)), await mk(raw(by.jd)), new Pieces(T('js'), T('jw'), T('jt'))), E = new Nmt(ort, await mk(raw(by.ke)), await mk(raw(by.kd)), new Pieces(T('ks'), T('kw'), T('kt')));
  return async x => { const en = await J.run(x); return { en, to: await E.run(en) }; };
}
// 소리(16kHz)를 앱처럼 끊어 들어 적는다 → 굳은 글과 걸린 때(ms). live 면 말하는 도중의 초벌도 거친다(굳힐 때 초벌의 값을 쓰는 길까지 앱과 같게. 두 배 넘게 걸린다)
async function hear(ear, x, live) {
  const y = new Float32Array(x.length + 24000), out = [], cuts = [], t0 = performance.now();
  y.set(x, 6400); ear.reset();
  const shut = async () => { while (ear.shut.length) { const s = ear.shut[0]; let w = await ear.settle(s); ear.shut.shift(); if (ear.hum(w.map(v => v[0]))) w = []; out.push(...w); cuts.push(w.length); } };
  for (let i = 0; i < y.length; i += 2048) { ear.push(y.slice(i, i + 2048)); while (ear.have() > 0) await ear.listen(); if (ear.shut.length) await shut(); else if (live && ear.due(0.45)) await ear.sketch(); }
  if (ear.st >= 0) { ear.close(ear.p0 + ear.p.length, true); ear.st = -1; }
  await shut();
  return { w: out, cuts, ms: performance.now() - t0 };
}
const pcm = f => { const b = fs.readFileSync(f), x = new Float32Array(b.length >> 1); for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(i * 2) / 32768; return x; };
// 글조각 → 글(한자 사이는 붙이고 영어·우리말은 띄어쓰기를 살린다)
const joinW = w => w.map(x => x[0]).join('').replace(/▁/g, ' ').trim().replace(/(?<=[\u3400-\u9fff，。？！、])\s+|\s+(?=[\u3400-\u9fff，。？！、])/g, '').replace(/\s+([,.?!:;])/g, '$1');
// test/said.txt → [{ no, kind, sit, zh, say, ko, need: [[어느 쪽이든…]…] }]
const said = () => fs.readFileSync(path.join(root, 'test', 'said.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map((l, no) => { const [kind, sit, zh, say, ko, need] = l.split('|'); return { no, kind, sit, zh, say: say || zh, ko, need: (need || '').split(',').filter(Boolean).map(x => x.split('/')) }; });
module.exports = { root, MODELS, openEar, openMt, hear, pcm, joinW, said, take, runtime };
