// ───────────────────────── 앱 인식기·앱 번역기: 받기와 켜기(웹 판) ─────────────────────────
// 브라우저 음성 인식은 가까이 대고 하는 말에 맞춘 것이라 빠르거나 먼 말을 자주 놓친다. 앱이 소리를 직접 받아 이 기기 안에서 글로 바꾸고, 우리말 초벌도 이 기기 안에서 붙인다
// 소리도 글도 밖으로 나가지 않고 돈도 한도도 없으며, 한 번 받아 두면 인터넷이 없어도 된다. 영어 귀 트기 v1.15 의 ‘앱 안 인식기·번역기’ 구획을 옮긴 것
//  · 인식기: Kroko ASR Community 영어(Banafo, CC BY-SA) + ONNX Runtime Web(MIT) — 일꾼 src/asr/ear-worker.js
//  · 번역기: Mozilla Firefox Translations 영→한(MPL 2.0) + Bergamot(MPL 2.0) — 일꾼 src/asr/mt-worker.js
//  · 모형은 허깅페이스에서, 실행기는 이 앱의 asr/ 폴더에서 처음 한 번 받아 이 브라우저(IndexedDB gwi-teugi-asr)에 둔다. 영어 귀 트기와 같은 창고라 한쪽에서 받아 두면 다른 쪽은 받지 않는다. 받은 것은 지문(sha256)을 견준다
const KIT_SRC = '/*@KIT@*/';                             // build.js 가 채운다(웹 판만): 일꾼 코드 { ear, mt, pcm }, asr/ 폴더 파일의 { n 크기, sha 지문 }
const HF = 'https://huggingface.co/', two2 = (a, b, f) => [HF + a + f, HF + b + f];
const krokoAt = f => two2('csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06/resolve/572aaf4e2e0c603c3fc2a574d096e755a178faa1/', 'woodlg/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06/resolve/d919669d3f497937c9cda5ea6b6dd67479c262a7/', f);
const mozAt = f => [HF + 'mukowaty/firefox-translations/resolve/e43e74a227e023469fb1d1c0e560dd69c0408410/en-ko/' + f + '.gz', HF + 'midudev/firefox-translations/resolve/6f6acd72c26975a06a8e61b72d1fbacbd184c23f/en-ko/' + f];
const kitFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: ['asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/talk/asr/' + f] }; };
const kitOf = (name, files) => ({ name, files, st: '', got: 0, all: 0, miss: 0, err: '', p: null, w: null, on: null, hear: null });
// st '' 모름 · 'no' 이 브라우저에서는 안 됨 · 'need' 아직 안 받음 · 'have' 받아 둠 · 'load' 받는 중 · 'boot' 켜는 중 · 'ok' · 'bad' 실패(err)
const KIT = {
  ear: kitOf('인식기', [
    { id: 'enc', dl: 70092599, sha: 'd4881c57449d581e0770fd53fa66c2fdc6cd167d92ece7c715e603defc96d9d4', at: krokoAt('encoder.onnx') },
    { id: 'dec', dl: 617488, sha: '455ba38466fce8d5a57e7db68a323b684079ca4d9e1dd93a740d9b2429aae3b1', at: krokoAt('decoder.onnx') },
    { id: 'join', dl: 336817, sha: 'd406f616736350e2a7df3e39398b78eb2fc1a2ca6973a19d3853fa3227e25b52', at: krokoAt('joiner.onnx') },
    { id: 'tok', dl: 6310, sha: '396dbeb5f4858875690716084f54e90d339679d0ba3e6b5b584f3d7589254d2d', at: krokoAt('tokens.txt') },
    kitFile('ort', 'ort.mjs'), kitFile('wasm', 'ort.bin')]),
  ko: kitOf('번역기', [
    { id: 'model', dl: 33738001, sha: 'ffe5ef2ce3f2e944055e35310bab186f6a70d533a0ee4394adf716a0e383afbb', at: mozAt('model.enko.intgemm.alphas.bin') },
    { id: 'lex', dl: 3471311, sha: '96efba97d4bb93ab362e5569bea0f115184d2f68d63b67305ee663c18e32fbeb', at: mozAt('lex.50.50.enko.s2t.bin') },
    { id: 'src', dl: 402480, sha: '8d4e3141868efd410eb86c2b60d41aa6bc6b46e4c4b2c0b85e3792493c69d802', at: mozAt('srcvocab.enko.spm') },
    { id: 'trg', dl: 412614, sha: '2ece21b28dd7022d36127d17423a74dabf544787dfc1cf614f7b565f93a4a1d3', at: mozAt('trgvocab.enko.spm') },
    kitFile('js', 'mt.mjs'), kitFile('wasm', 'mt.bin')]),
  slow: false,                                           // 이 기기가 말을 못 따라가 이번에는 브라우저 인식기로 듣는지
};
const KIT_DISK = 143;                                    // 받아 두는 크기(MB, 푼 뒤)
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
// 쓸 수 있는 브라우저인지. 아티팩트 판은 바깥에서 받을 수도 마이크 소리를 직접 받을 수도 없고, 파일 판은 키를 지키는 규칙(CSP)을 풀지 않으려고 뺐다
const ownCan = () => !IN_CLAUDE && !!KIT_SRC.ear && SIMD && !!(window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const ownOk = () => ownCan() && KIT.ear.st !== 'bad' && !(SR_CLASS && (store.settings.eng === 'web' || KIT.slow));      // 앱 인식기로 들을 것인지(브라우저 인식기를 고르지 않았고 고장 나지 않음)
const ownReady = () => ownOk() && ['have', 'boot', 'ok'].includes(KIT.ear.st);        // 받아 두어 바로 들을 수 있는지
const mb = n => Math.round(n / 1e6), kitMiss = () => mb(KIT.ear.miss + KIT.ko.miss), kitPct = K => (K.all ? Math.min(99, Math.floor(K.got / K.all * 100)) : 0);
const kitWord = K => (K.st === 'load' && K.all ? `앱 ${K.name}를 받는 중 ${kitPct(K)}%` : K.st === 'load' || K.st === 'boot' ? `앱 ${K.name}를 켜는 중` : '');

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('gwi-teugi-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장소')); }); };
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; paintKit(); }, 200); };
async function kitCheck() {                             // 무엇을 받아 두었는지
  let keys = [];
  try { if (ownCan()) keys = await kdbDo('readonly', s => s.getAllKeys()); } catch (e) { /* 저장소를 못 쓰는 창 */ }
  for (const K of [KIT.ear, KIT.ko]) {
    K.miss = K.files.reduce((a, f) => a + (keys.includes(f.sha) ? 0 : f.dl), 0);
    if (!ownCan()) K.st = 'no'; else if (!['load', 'boot', 'ok'].includes(K.st)) K.st = K.miss ? 'need' : 'have';
  }
  paintKit();
}
const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
function joinBytes(parts, n) { const u = new Uint8Array(n); let o = 0; parts.forEach((p, i) => { u.set(p, o); o += p.length; parts[i] = null; }); return u; }
// 압축 풀기: Response.blob() 은 디스크를 써서 저장 공간이 없거나 막힌 브라우저에서 ‘Failed to fetch’로 실패한다 → 기억 자리에서 바로 푼다
async function gunzip(u) {
  const z = new DecompressionStream('gzip'), w = z.writable.getWriter(), rd = z.readable.getReader(), out = [];
  const put = (async () => { for (let i = 0; i < u.length; i += 262144) await w.write(u.subarray(i, i + 262144)); await w.close(); })();
  let n = 0;
  put.catch(() => {});
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; }
  await put;
  return joinBytes(out, n);
}
// 파일 하나 받기: 끊기거나 20초 동안 오지 않으면 다음 주소로, 네 번까지. 눌러 담은 것(gzip)은 풀고 지문이 맞아야 쓴다
async function pull(f, count) {
  let last = null;
  for (let t = 0; t < 4; t++) {
    const ctl = new AbortController(), url = f.at[t % f.at.length], far = /^https?:/.test(url);
    let got = 0, timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, far ? { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' } : { signal: ctl.signal });
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      const parts = [], rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 20000); parts.push(value); got += value.length; count(value.length); }
      clearTimeout(timer);
      let u = joinBytes(parts, got);
      if (u[0] === 0x1f && u[1] === 0x8b) u = await gunzip(u);
      if (hexOf(await crypto.subtle.digest('SHA-256', u)) !== f.sha) throw new Error('지문이 다름');
      return u.buffer;
    } catch (e) { clearTimeout(timer); last = new Error(`${url.replace(/[?].*/, '').split('/').pop()}: ${e && e.name === 'AbortError' ? '20초 동안 오지 않음' : (e && e.message) || e}`); count(-got); if (t < 3) await new Promise(r => setTimeout(r, [400, 1500, 4000][t])); }
  }
  throw last;
}
function kitWorker(k) {
  const K = KIT[k];
  if (K.w) return K.w;
  const u = URL.createObjectURL(new Blob([k === 'ear' ? KIT_SRC.ear : KIT_SRC.mt], { type: 'text/javascript' })), w = K.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const tell = m => { if (K.w !== w) return; if (K.on) K.on(m); if (K.hear) K.hear(m); };
  w.onmessage = e => tell(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); tell({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop(k) { const K = KIT[k]; if (K.w) { K.w.terminate(); K.w = null; } if (K.st === 'ok') K.st = 'have'; }
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다 → 쓸 수 있으면 true
function kitLoad(k) {
  const K = KIT[k];
  if (K.st === 'ok') return Promise.resolve(true);
  if (K.p) return K.p;
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  Object.assign(K, { st: 'load', err: '', got: 0, all: 0 });
  kitPaint();
  return K.p = (async () => {
    const buf = {}, miss = [];
    try {
      for (const f of K.files) { let b = null; try { b = await kdbDo('readonly', s => s.get(f.sha)); } catch (e) { /* 새로 받는다 */ } if (b) try { buf[f.id] = b instanceof Blob ? await b.arrayBuffer() : b; } catch (e) { b = null; } if (!b) miss.push(f); }      // 저장은 됐는데 못 읽는 것도 다시 받는다
      K.all = miss.reduce((a, f) => a + f.dl, 0);
      kitPaint();
      if (miss.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of miss) { buf[f.id] = await pull(f, n => { K.got += n; kitPaint(); }); await kdbDo('readwrite', s => s.put(new Blob([buf[f.id]]), f.sha)).catch(() => kdbDo('readwrite', s => s.put(buf[f.id], f.sha))).catch(() => {}); }
      K.st = 'boot'; K.miss = 0; kitPaint();
      await new Promise((ok, no) => {
        const w = kitWorker(k), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 90000);
        K.on = m => { if (m.ready || m.fail) { clearTimeout(t); K.on = null; if (m.ready) ok(); else no(new Error(m.fail)); } };
        w.postMessage({ kit: buf }, Object.values(buf));
      });
      K.st = 'ok';
    } catch (e) {
      const boot = K.st === 'boot';
      K.st = 'bad'; K.err = String((e && e.message) || e); K.on = null;
      if (K.w) { K.w.terminate(); K.w = null; }
      if (boot) kitVerify(K);
    }
    K.p = null; kitPaint(); pumpLines();
    return K.st === 'ok';
  })();
}
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify(K) {
  for (const f of K.files) try { const b = await kdbDo('readonly', s => s.get(f.sha)); if (b && hexOf(await crypto.subtle.digest('SHA-256', b instanceof Blob ? await b.arrayBuffer() : b)) !== f.sha) await kdbDo('readwrite', s => s.delete(f.sha)); } catch (e) { /* 무시 */ }
}
async function kitErase() { for (const k of ['ear', 'ko']) { kitDrop(k); KIT[k].st = ''; } try { await kdbDo('readwrite', s => s.clear()); } catch (e) { /* 무시 */ } await kitCheck(); }

// ── 언제 받고 언제 켜나 ── 대화 중에 기다리게 하지 않는다: 받는 동안은 지금까지처럼 브라우저 인식기로 듣고, 다 되면 말이 쉴 때 옮긴다(flowAny)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
const wifiSure = () => !cellNow() && (!A2ENV.mobile || !!(navigator.connection && navigator.connection.type && navigator.connection.type !== 'unknown'));      // 아이폰은 무엇으로 이어졌는지 알 수 없다
async function kitGet() { store.settings.kit = ''; save(); for (const K of [KIT.ear, KIT.ko]) if (K.st === 'bad') K.st = 'need'; if (await kitLoad('ear')) await kitLoad('ko'); if (KIT.ear.st === 'ok' && VIEW === 'talk') toast('앱 인식기를 켰어요. 이제 빠른 말도 이어서 적고, 소리는 이 기기 밖으로 나가지 않아요.', 5000); }
// ‘상대 말 듣기’를 처음 누를 때: 와이파이나 컴퓨터면 저절로 받기 시작한다. 휴대폰 데이터거나 알 수 없으면 아래쪽 띠에서 물어본다
function kitAuto() { if (KIT.ear.st === 'need' && ownOk() && store.settings.kit !== 'no' && wifiSure()) kitGet(); }
// 받아 두었으면 미리 켜 둔다 → 누르면 바로 알아듣는다. 10분 동안 쓰지 않거나 화면을 3분 넘게 벗어나 있으면 기억 자리를 비운다(받아 둔 파일은 그대로)
async function kitWarm() {
  if (VIEW !== 'talk' || document.visibilityState !== 'visible') return;
  kitRest();
  if (ownReady() && !(await kitLoad('ear'))) return;
  if (KIT.ko.st === 'have') kitLoad('ko');
}
let restT = 0;
function kitRest(ms = 600000) { clearTimeout(restT); restT = setTimeout(() => { if (OWN.size || T.flow || T.st) { kitRest(ms); return; } kitDrop('ear'); if (!MTQ.size) kitDrop('ko'); }, ms); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kitWarm(); else kitRest(180000); });
