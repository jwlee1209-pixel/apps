// 도구와 시험이 함께 쓰는 것: 채점 일꾼의 코드를 Node 에서 그대로 돌린다
//  모형은 나란히 일본어의 시험 폴더(임시 폴더 nihongo-kit)에 받아 둔 것을 쓴다(없으면 받는다). ORT_NODE 에 onnxruntime-node 폴더를 주면 빠르게, 없으면 앱과 같은 웹어셈블리로
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const B = require('../build.js'), K = require('../../nihongo/test/kit-server.js');
async function openMouth(threads = 1) {
  K.fetchModels();
  const file = Object.fromEntries(B.earFiles().map(f => [f.id, path.join(K.KITDIR, f.sha)])), asr = path.join(B.NI, 'src', 'asr');
  let ort, opt;
  if (process.env.ORT_NODE) { ort = require(process.env.ORT_NODE); opt = { executionProviders: ['cpu'], intraOpNumThreads: threads, interOpNumThreads: 1, graphOptimizationLevel: 'all' }; }
  else { ort = await import(path.join(asr, 'ort.mjs')); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = zlib.gunzipSync(fs.readFileSync(path.join(asr, 'ort.bin'))); ort.env.logLevel = 'error'; opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }; }
  const { Say } = vm.runInThisContext('(function(self,postMessage){' + B.workerCode() + ';return {Say}})')({}, () => {}), S = {};
  for (const n of ['enc', 'dec', 'join']) S[n] = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(file[n])), opt);
  S.vad = await ort.InferenceSession.create(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(asr, 'vad.bin')))), opt);
  return new Say(ort, S, fs.readFileSync(file.tok, 'utf8').split('\n').filter(Boolean).map(l => l.replace(/\s+\d+\s*$/, '')));
}
const pcm = f => { const b = fs.readFileSync(f), x = new Float32Array(b.length >> 1); for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(i * 2) / 32768; return x; };
// 소리(16kHz)를 듣고 채점 → 결과(말소리가 없으면 null)
async function hear(M, x, task) {
  M.reset();
  const y = new Float32Array(x.length + 16000); y.set(x, 4800); M.push(y);
  while (M.have() > 0) await M.listen();
  return M.a < 0 ? null : M.judge(task);
}
module.exports = { openMouth, pcm, hear, B, K };
