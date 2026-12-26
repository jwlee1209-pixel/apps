// 도구와 시험이 함께 쓰는 것: 앱의 일꾼 코드(알아듣기·번역)를 Node 에서 그대로 돌린다. 소리를 만드는 것은 tools/say.py
//  모형은 나란히 일본어의 시험 폴더(임시 폴더 nihongo-kit, 약 310MB)에 받아 둔 것을 쓴다(없으면 받는다). 실행기는 앱과 같은 웹어셈블리
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const B = require('../build.js'), K = require('../../nihongo/test/kit-server.js'), M = require('../test/load.js');
const ASR = path.join(B.NI, 'src', 'asr'), raw = f => new Uint8Array(fs.readFileSync(path.join(K.KITDIR, f.sha)));
async function runtime() {
  K.fetchModels();
  const ort = await import(path.join(ASR, 'ort.mjs'));
  if (!ort.env.wasm.wasmBinary) { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = zlib.gunzipSync(fs.readFileSync(path.join(ASR, 'ort.bin'))); ort.env.logLevel = 'error'; }
  return { ort, mk: u => ort.InferenceSession.create(u, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
}
const take = (code, out) => vm.runInThisContext('(function(self,postMessage){' + code + `;return {${out}}})`)({ postMessage() {} }, () => {});
// 앱 인식기 { ear, words(귀 기울일 말들) }
async function openEar() {
  const { ort, mk } = await runtime(), by = Object.fromEntries(B.modelFiles().ear.map(f => [f.id, f])), S = {};
  const w = take(B.earWorker(), 'Ear, set: x => { WORDS = x; WORDS_NO++; }');
  for (const n of ['enc', 'dec', 'join']) S[n] = await mk(raw(by[n]));
  S.vad = await mk(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(ASR, 'vad.bin')))));
  const ear = new w.Ear(ort, S, Buffer.from(raw(by.tok)).toString('utf8').split('\n').filter(Boolean).map(l => l.replace(/\s+\d+\s*$/, '')));
  return { ear, words: w.set };
}
// 앱 번역기: 일본어 → { en, ko }
async function openMt() {
  const { ort, mk } = await runtime(), by = Object.fromEntries(B.modelFiles().ko.map(f => [f.id, f])), T = id => Buffer.from(raw(by[id])).toString('utf8');
  const { Nmt, Pieces } = take(fs.readFileSync(path.join(ASR, 'mt-worker.js'), 'utf8'), 'Nmt, Pieces');
  const J = new Nmt(ort, await mk(raw(by.je)), await mk(raw(by.jd)), new Pieces(T('js'), T('jw'), T('jt'))), E = new Nmt(ort, await mk(raw(by.ke)), await mk(raw(by.kd)), new Pieces(T('ks'), T('kw'), T('kt')));
  return async ja => { const en = await J.run(ja); return { en, ko: await E.run(en) }; };
}
// 소리(16kHz)를 앱처럼 끊어 들어 적는다 → 굳은 글을 이은 것과 걸린 때(ms). live 면 말하는 도중의 초벌도 거친다(굳힐 때 초벌의 값을 쓰는 길까지 앱과 같게. 두 배 넘게 걸린다)
async function hear(E, x, live) {
  const { ear } = E, y = new Float32Array(x.length + 24000), out = [], t0 = performance.now();
  y.set(x, 6400); ear.reset();
  const shut = async () => { while (ear.shut.length) { const s = ear.shut[0], w = await ear.settle(s); ear.shut.shift(); out.push(...w); } };
  for (let i = 0; i < y.length; i += 2048) { ear.push(y.slice(i, i + 2048)); while (ear.have() > 0) await ear.listen(); if (ear.shut.length) await shut(); else if (live && ear.due(0.45)) await ear.sketch(); }
  if (ear.st >= 0) { ear.close(ear.p0 + ear.p.length, true); ear.st = -1; }
  await shut();
  return { w: out, ms: performance.now() - t0 };
}
const pcm = f => { const b = fs.readFileSync(f), x = new Float32Array(b.length >> 1); for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(i * 2) / 32768; return x; };
// test/said.txt → [{ no, kind, sit, ja, say, ko, need: [[어느 쪽이든…]…] }]
const said = () => fs.readFileSync(path.join(B.root, 'test', 'said.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map((l, no) => { const [kind, sit, ja, say, ko, need] = l.split('|'); return { no, kind, sit, ja, say: say || ja, ko, need: need.split(',').map(x => x.split('/')) }; });
module.exports = { B, M, openEar, openMt, hear, pcm, said };
