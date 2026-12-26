// 번역 일꾼(앱 안 번역기): 모질라 파이어폭스 번역의 영→한 모형을 Bergamot 로 이 기기 안에서 돌린다
//  받는 말  { kit: { js, wasm, model, lex, src, trg } } · { id, t: [영어…] }   보내는 말 { ready, ms } · { fail } · { id, k: [우리말…] }
let B = null, M = null, S = null;
const CFG = `beam-size: 1
normalize: 1.0
word-penalty: 0
max-length-break: 128
mini-batch-words: 1024
workspace: 128
max-length-factor: 2.0
skip-cost: true
cpu-threads: 0
quiet: true
quiet-translation: true
gemm-precision: int8shiftAlphaAll
alignment: soft
`;
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.js], { type: 'text/javascript' })), make = (await import(url)).default;
  URL.revokeObjectURL(url);
  B = await make({ wasmBinary: k.wasm, print: () => {}, printErr: () => {} });
  const mem = (b, a) => { const m = new B.AlignedMemory(b.byteLength, a); m.getByteArrayView().set(new Int8Array(b)); return m; }, v = new B.AlignedMemoryList();
  v.push_back(mem(k.src, 64)); v.push_back(mem(k.trg, 64));
  M = new B.TranslationModel(CFG, mem(k.model, 256), mem(k.lex, 64), v, null); S = new B.BlockingService({ cacheSize: 0 });
  tr(['Hello.']);
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function tr(xs) {
  const v = new B.VectorString(), o = new B.VectorResponseOptions();
  for (const x of xs) { v.push_back(x); o.push_back({ qualityScores: false, alignment: false, html: false }); }
  const r = S.translate(M, v, o), out = xs.map((_, i) => r.get(i).getTranslatedText());
  r.delete(); v.delete(); o.delete();
  return out;
}
self.onmessage = e => {
  const m = e.data;
  if (m.kit) boot(m.kit).catch(x => postMessage({ fail: String((x && x.message) || x) }));
  else if (m.t) { try { postMessage({ id: m.id, k: tr(m.t) }); } catch (x) { postMessage({ fail: String((x && x.message) || x) }); } }
};
