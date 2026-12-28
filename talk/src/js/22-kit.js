// ───────────────────────── 앱 인식기·앱 번역기: 받기와 켜기(웹 판) ─────────────────────────
// 브라우저 음성 인식은 가까이 대고 하는 말에 맞춘 것이라 빠르거나 먼 말을 자주 놓친다. 앱이 소리를 직접 받아 이 기기 안에서 글로 바꾸고, 우리말 초벌도 이 기기 안에서 붙인다
// 소리도 글도 밖으로 나가지 않고 돈도 한도도 없으며, 한 번 받아 두면 인터넷이 없어도 된다. 영어 귀 트기 v1.15 의 ‘앱 안 인식기·번역기’ 구획을 옮긴 것
//  · ear 인식기: Kroko ASR Community 영어(Banafo, CC BY-SA) + ONNX Runtime Web(MIT) — 일꾼 src/asr/ear-worker.js
//  · ko  번역기: Mozilla Firefox Translations 영→한(MPL 2.0) + Bergamot(MPL 2.0) — 일꾼 src/asr/mt-worker.js
// 아래 둘은 인터넷이 없을 때 내 말을 맡는다(v1.8). 늘 쓰는 것이 아니므로 쓸 때 켜고 한동안 쓰지 않으면 내려놓는다
//  · en  우리말→영어 번역기: Mozilla Firefox Translations 한→영을 ONNX 로 바꾼 것(MPL 2.0) — 일꾼 src/asr/en-worker.js. 옮기기 전후의 다듬기는 core/37-koen.js
//  · my  우리말 인식기: k2 zipformer korean(KsponSpeech, Apache 2.0) + Silero VAD(MIT) — 일꾼 src/asr/my-worker.js. 브라우저 인식기가 서버에 닿지 못할 때 듣는다
//    이 둘의 큰 파일은 8MB씩 셋이 나누어 받고 토막마다(열쇠 ‘지문:번호’) 저장한다 → 끊기거나 앱을 닫아도 받은 데서 잇는다. 중국어 통역(kouyi-asr)에 같은 토막이 있으면 거기서 읽어 온다(그 창고에는 쓰지도 지우지도 않는다)
//  · 모형은 허깅페이스에서, 실행기는 이 앱의 asr/ 폴더에서 처음 한 번 받아 이 브라우저(IndexedDB gwi-teugi-asr)에 둔다. 영어 귀 트기와 같은 창고라 한쪽에서 받아 두면 다른 쪽은 받지 않는다. 받은 것은 지문(sha256)을 견준다
const KIT_SRC = '/*@KIT@*/';                             // build.js 가 채운다(웹 판만): 일꾼 코드 { ear, mt, pcm }, asr/ 폴더 파일의 { n 크기, sha 지문 }
const HF = 'https://huggingface.co/', two2 = (a, b, f) => [HF + a + f, HF + b + f];
const krokoAt = f => two2('csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06/resolve/572aaf4e2e0c603c3fc2a574d096e755a178faa1/', 'woodlg/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06/resolve/d919669d3f497937c9cda5ea6b6dd67479c262a7/', f);
const mozAt = f => [HF + 'mukowaty/firefox-translations/resolve/e43e74a227e023469fb1d1c0e560dd69c0408410/en-ko/' + f + '.gz', HF + 'midudev/firefox-translations/resolve/6f6acd72c26975a06a8e61b72d1fbacbd184c23f/en-ko/' + f];
const kitFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: ['asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/talk/asr/' + f] }; };
const oneAt = (repo, rev) => (id, f, dl, sha) => ({ id, dl, sha, big: true, at: [`${HF}${repo}/resolve/${rev}/${f}`] });
const koenAt = oneAt('marcosremar2/firefox-translations-ucast-onnx', 'd707691b639524258251741d551bce12d51701e6'), myAt = oneAt('k2-fsa/sherpa-onnx-zipformer-korean-2024-06-24', '4eecf29bd7799383116985ee57ec79239dbab8b4');
const kitOf = (name, files) => ({ name, files, st: '', got: 0, all: 0, miss: 0, err: '', p: null, w: null, on: null, hear: null, at: 0 });
// st '' 모름 · 'no' 이 브라우저에서는 안 됨 · 'need' 아직 안 받음 · 'have' 받아 둠 · 'load' 받는 중 · 'boot' 켜는 중 · 'ok' · 'bad' 실패(err). at 마지막으로 쓴 때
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
  en: kitOf('우리말→영어 번역기', [
    koenAt('enc', 'ko-en/encoder_model.int8.onnx', 36593791, 'f39fc4335025e07a75a431afc911b1ed270f123c6329e9fe14932a7c1c47c222'),
    koenAt('dec', 'ko-en/decoder_model_merged.int8.onnx', 56645464, '91d25f7877eb1add2e65e92b098b2a4d8be389c65dbbe7c0b36d6b5aaf3f27ec'),
    koenAt('src', 'ko-en/source.tsv', 1920162, '05dabe93c653016efe90df60071971faddd08e499df09188d543d65d97a6c154'),
    koenAt('voc', 'ko-en/vocab.json', 1288558, '983c460b6cd2c9e0f5a30c0aaf957f452f7892c965ea1703cb05ef3b85f146da'),
    koenAt('trg', 'ko-en/target_vocab.json', 1288574, '97a1acc6f9abccd560a4fbe9ce5cb2c7279e59bfccce1699b41f8b8ecbad7e6b'),
    kitFile('ort', 'ort.mjs'), kitFile('wasm', 'ort.bin')]),
  my: kitOf('우리말 인식기', [
    myAt('enc', 'encoder-epoch-99-avg-1.int8.onnx', 70784728, '8b196d723421a0513c98ec25da2c43420c029e817f5e4a90b29ff80291c0af2b'),
    myAt('dec', 'decoder-epoch-99-avg-1.int8.onnx', 2844692, '2cc8c04ea080a657c18ebc59702e6b049cef08163eba5d68ac5bf707925cb0fb'),
    myAt('join', 'joiner-epoch-99-avg-1.int8.onnx', 2581421, 'eb654db1ea2cc9d63474855f65958b6059084692a9f2eb4f3812aceb1e416a20'),
    myAt('tok', 'tokens.txt', 60246, '016bdf0965029263b7ad01b742366ee542ef0bef38261510e8176ff6f2e9e668'),
    kitFile('vad', 'vad.bin'), kitFile('ort', 'ort.mjs'), kitFile('wasm', 'ort.bin')]),
  slow: false,                                           // 이 기기가 말을 못 따라가 이번에는 브라우저 인식기로 듣는지
};
// 넷의 차례와 하는 일. 앞의 둘은 늘 쓰고(대화), 뒤의 둘은 인터넷이 없을 때
const KITS = ['ear', 'ko', 'en', 'my'], KIT_FOR = { ear: '상대가 하는 영어를 글로 적어요', ko: '적은 영어를 우리말로 옮겨요', en: '내 우리말을 영어로 옮겨요', my: '브라우저가 못 들을 때 내 우리말을 알아들어요' };
const kitMine = k => (k === 'en' || k === 'my' ? '' : '앱 ') + KIT[k].name;                // 화면에 보일 이름: 앱 인식기 · 앱 번역기 · 우리말→영어 번역기 · 우리말 인식기
const KIT_MB = { ear: 96, ko: 47, en: 98, my: 77 };      // 받아 두는 크기(MB, 푼 뒤). 넷이 함께 쓰는 실행기는 ear 에 넣어 셌다
const kitDisk = () => KITS.reduce((a, k) => a + (['have', 'boot', 'ok'].includes(KIT[k].st) ? KIT_MB[k] : 0), 0);
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
// 쓸 수 있는 브라우저인지. 아티팩트 판은 바깥에서 받을 수도 마이크 소리를 직접 받을 수도 없고, 파일 판은 키를 지키는 규칙(CSP)을 풀지 않으려고 뺐다
const ownCan = () => !IN_CLAUDE && !!KIT_SRC.ear && SIMD && !!(window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const ownOk = () => ownCan() && KIT.ear.st !== 'bad' && !(SR_CLASS && (store.settings.eng === 'web' || KIT.slow));      // 앱 인식기로 들을 것인지(브라우저 인식기를 고르지 않았고 고장 나지 않음)
const ownReady = () => ownOk() && ['have', 'boot', 'ok'].includes(KIT.ear.st);        // 받아 두어 바로 들을 수 있는지
const kitDied = k => !!(store.kitDied && store.kitDied[k]);   // 켜다가 화면이 통째로 죽은 적이 있는지(기억 자리가 모자란 기기). 뒤의 둘만 본다
const kitGot = k => ownCan() && !kitDied(k) && (['have', 'boot', 'ok'].includes(KIT[k].st) || KIT[k].st === 'load' && !KIT[k].miss);      // 받아 두어 쓸 수 있는지(창고에서 꺼내는 중도)
const enHere = () => kitGot('en'), myReady = () => kitGot('my');
// 받을 양(MB): 여럿에 함께 드는 실행기는 한 번만 센다
const mb = n => Math.round(n / 1e6), kitMiss = (list = ['ear', 'ko']) => mb([...new Map(list.flatMap(k => KIT[k].files).map(f => [f.sha, f])).values()].reduce((a, f) => a + (f.miss === undefined ? f.dl : f.miss), 0));
const kitPct = K => (K.all ? Math.min(99, Math.floor(K.got / K.all * 100)) : 0);
const JOB = { on: false, list: [], all: 0, got: 0, want: null };      // 여럿을 한꺼번에 받아 두는 중이면 모두 합쳐 얼마나 왔는지(kitPack). want 받으라고 했는데 아직 다 받지 못한 것
const jobPct = () => Math.min(99, Math.floor(JOB.got / (JOB.all || 1) * 100));
const kitWord = K => { const n = kitMine(KITS.find(k => KIT[k] === K)); return JOB.on && K.st === 'load' ? `받아 두는 중 ${jobPct()}% (${mb(JOB.got)}/${mb(JOB.all)}MB)` : K.st === 'load' && K.all ? `${n}를 받는 중 ${kitPct(K)}%` : K.st === 'load' || K.st === 'boot' ? `${n}를 켜는 중` : ''; };

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('gwi-teugi-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장소')); }); };
// 중국어 통역의 창고: 있을 때만 열어 읽는다(없는데 열면 빈 창고가 생겨 그 앱을 헷갈리게 한다)
let sibP = null;
const sibKdb = () => sibP || (sibP = (async () => {
  try {
    if (!indexedDB.databases || !(await indexedDB.databases()).some(d => d.name === 'kouyi-asr')) return null;
    const db = await new Promise((ok, no) => { const q = indexedDB.open('kouyi-asr'); q.onupgradeneeded = () => q.transaction.abort(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    db.onversionchange = () => { db.close(); sibP = null; };
    return db.objectStoreNames.contains('f') ? db : null;
  } catch (e) { return null; }
})());
const sibDo = async f => { const db = await sibKdb(); if (!db) return null; return new Promise(ok => { try { const t = db.transaction('f', 'readonly'), q = f(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
const PIECE = 8388608, piecesOf = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
// 아직 받지 않은 양을 파일마다 적고 모두 더한다. keys 창고에 있는 열쇠들
const missOf = (K, keys) => K.files.reduce((a, f) => a + (f.miss = f.big ? piecesOf(f).reduce((n, p) => n + (keys.has(p.key) ? 0 : p.b - p.a), 0) : keys.has(f.sha) ? 0 : f.dl), 0);
// 받아 둔 파일은 다른 것에서도 받을 것이 아니다(실행기는 여럿이 함께 쓴다)
function haveNow(K) { const got = new Set(K.files.map(f => f.sha)); for (const k of KITS) for (const f of KIT[k].files) if (got.has(f.sha)) f.miss = 0; }
const kitKeys = async () => { let mine = []; try { mine = await kdbDo('readonly', s => s.getAllKeys()); } catch (e) { mine = []; } return new Set([...mine, ...(await sibDo(s => s.getAllKeys()) || [])]); };      // 저장소를 못 쓰는 창
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; paintKit(); }, 200); };
async function kitCheck() {                             // 무엇을 받아 두었는지
  const keys = ownCan() ? await kitKeys() : new Set();
  for (const k of KITS) {
    const K = KIT[k];
    K.miss = missOf(K, keys);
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
// 큰 파일의 한 토막 받기: 끊기거나 20초 동안 오지 않으면 다음 주소로, 다섯 번까지
async function pullPiece(f, p, into, count) {
  let last = null;
  for (let t = 0; t < 5; t++) {
    const ctl = new AbortController(), url = f.at[t % f.at.length], size = p.b - p.a, many = f.dl > PIECE;
    let got = 0, timer = 0;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 20000); };
    try {
      wait();
      const r = await fetch(url, Object.assign({ signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }, many ? { headers: { Range: `bytes=${p.a}-${p.b - 1}` } } : {}));
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      let skip = many && r.status !== 206 ? p.a : 0;      // 토막으로 주지 않는 곳이면 앞을 흘려보낸다
      const rd = r.body.getReader();
      while (got < size) {
        const { done, value } = await rd.read();
        if (done) break;
        wait();
        let v = value;
        if (skip) { const n = Math.min(skip, v.length); skip -= n; v = v.subarray(n); }
        if (got + v.length > size) v = v.subarray(0, size - got);
        into.set(v, p.a + got); got += v.length; count(v.length);
      }
      clearTimeout(timer); if (many) ctl.abort();
      if (got !== size) throw new Error('도중에 끊김');
      return;
    } catch (e) {
      clearTimeout(timer); count(-got);
      last = new Error(`${url.split('/').pop()}: ${e && e.name === 'AbortError' ? '20초 동안 오지 않음' : (e && e.message) || e}`);
      if (t < 4) await new Promise(r => setTimeout(r, [400, 1500, 4000, 8000][t]));
    }
  }
  throw last;
}
const bytesOf = async x => new Uint8Array(x instanceof Blob ? await x.arrayBuffer() : x);
const kitForget = f => kdbDo('readwrite', s => { for (const p of piecesOf(f)) s.delete(p.key); }).catch(() => {});
// 큰 파일 하나를 모은다: 받아 둔 토막은 창고에서, 없는 토막은 셋이 나누어 받는다
async function bigFile(f, count) {
  const u = new Uint8Array(f.dl), todo = [], put = (key, v) => kdbDo('readwrite', s => s.put(new Blob([v]), key)).catch(() => kdbDo('readwrite', s => s.put(v.buffer, key))).catch(() => {});
  for (const p of piecesOf(f)) {
    const read = async from => { try { const x = await from(s => s.get(p.key)), b = x ? await bytesOf(x) : null; return b && b.length === p.b - p.a ? b : null; } catch (e) { return null; } };
    let b = await read(g => kdbDo('readonly', g));
    if (!b) { b = await read(sibDo); if (b) await put(p.key, b.slice()); }
    if (b) u.set(b, p.a); else todo.push(p);
  }
  const fresh = todo.length;
  let bad = null;
  const one = async () => { while (todo.length && !bad) { const p = todo.shift(); try { await pullPiece(f, p, u, count); await put(p.key, u.slice(p.a, p.b)); } catch (e) { bad = bad || e; } } };
  await Promise.all([one(), one(), one()]);
  if (bad) throw bad;
  if (fresh && hexOf(await crypto.subtle.digest('SHA-256', u)) !== f.sha) { await kitForget(f); throw new Error(`${f.at[0].split('/').pop()}: 받은 것이 상했음`); }
  return u.buffer;
}
function kitWorker(k) {
  const K = KIT[k];
  if (K.w) return K.w;
  const u = URL.createObjectURL(new Blob([KIT_SRC[k === 'ko' ? 'mt' : k]], { type: 'text/javascript' })), w = K.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const tell = m => { if (K.w !== w) return; if (K.on) K.on(m); if (K.hear) K.hear(m); };
  w.onmessage = e => tell(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); tell({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop(k) { const K = KIT[k]; if (K.w) { K.w.terminate(); K.w = null; } if (K.st === 'ok') K.st = 'have'; }
// 뒤의 둘(en·my)을 켜는 도중에 화면이 통째로 죽었는지: 켜기 전에 적어 두고 켜지면 지운다. 스스로 화면을 벗어난 것은 치지 않는다
function kitMark(k, on) { if (k !== 'en' && k !== 'my') return; const m = obj(store.kitBoot); if (on) m[k] = 1; else delete m[k]; if (Object.keys(m).length) store.kitBoot = m; else delete store.kitBoot; save(); }
if (store.kitBoot) { store.kitDied = Object.assign(obj(store.kitDied), store.kitBoot); delete store.kitBoot; save(); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store.kitBoot) { delete store.kitBoot; save(); } });
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다 → 쓸 수 있으면 true
function kitLoad(k) {
  const K = KIT[k];
  K.at = Date.now();
  if (K.st === 'ok') return Promise.resolve(true);
  if (K.p) return K.p.then(ok => (ok === 'saved' ? kitLoad(k) : ok));      // 받아 두기만 하던 중이면 다 받은 뒤 켠다
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  kitRoom(k);
  Object.assign(K, { st: 'load', err: '', got: 0, all: 0 });
  kitPaint();
  return K.p = (async () => {
    const buf = {}, miss = [];
    try {
      if (K.files.some(f => f.big)) missOf(K, await kitKeys());
      for (const f of K.files) { if (f.big) continue; let b = null; try { b = await kdbDo('readonly', s => s.get(f.sha)); } catch (e) { /* 새로 받는다 */ } if (b) try { buf[f.id] = b instanceof Blob ? await b.arrayBuffer() : b; } catch (e) { b = null; } if (!b) miss.push(f); }      // 저장은 됐는데 못 읽는 것도 다시 받는다
      K.all = miss.reduce((a, f) => a + f.dl, 0) + K.files.reduce((a, f) => a + (f.big ? f.miss : 0), 0);
      kitPaint();
      if (K.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      const count = n => { K.got += n; JOB.got += n; kitPaint(); };
      for (const f of miss) buf[f.id] = await keepFile(f, count);
      for (const f of K.files) if (f.big) buf[f.id] = await bigFile(f, count);
      K.st = 'boot'; K.miss = 0; haveNow(K); kitPaint();
      if (document.visibilityState === 'visible') kitMark(k, true);
      await new Promise((ok, no) => {
        const w = kitWorker(k), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 90000);
        K.on = m => { if (m.ready || m.fail) { clearTimeout(t); K.on = null; if (m.ready) ok(); else no(new Error(m.fail)); } };
        w.postMessage({ kit: buf }, Object.values(buf));
      });
      kitMark(k, false);
      K.st = 'ok';
      kitRoom(k);                                          // 켜는 사이에 다른 것도 켜졌으면 다시 맞춘다
    } catch (e) {
      const boot = K.st === 'boot';
      K.st = 'bad'; K.err = String((e && e.message) || e); K.on = null; kitMark(k, false);
      if (K.w) { K.w.terminate(); K.w = null; }
      if (boot) kitVerify(K);
    }
    K.p = null; kitPaint(); pumpLines();
    return K.st === 'ok';
  })();
}
// 작은 파일(과 앞의 둘)은 통째로 받아 지문을 열쇠로 저장한다
async function keepFile(f, count) { const b = await pull(f, count); await kdbDo('readwrite', s => s.put(new Blob([b]), f.sha)).catch(() => kdbDo('readwrite', s => s.put(b, f.sha))).catch(() => {}); return b; }
// 받아 두기만 한다(켜지 않는다): 파일 하나씩 받아 저장하고 버리므로 기억 자리를 적게 쓴다 → 다 받았으면 'saved'
function kitSave(k) {
  const K = KIT[k];
  if (K.p) return K.p;
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  if (['have', 'boot', 'ok'].includes(K.st)) return Promise.resolve('saved');
  Object.assign(K, { st: 'load', err: '', got: 0, all: 0 });
  return K.p = (async () => {
    let ok = false;
    const count = n => { K.got += n; JOB.got += n; kitPaint(); };
    try {
      K.all = missOf(K, await kitKeys());
      kitPaint();
      if (K.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of K.files) if (f.miss) { if (f.big) await bigFile(f, count); else await keepFile(f, count); }
      K.miss = missOf(K, await kitKeys());
      if (K.miss) throw new Error('저장 공간이 모자라 담지 못함');
      haveNow(K); K.st = 'have'; ok = 'saved';
    } catch (e) { K.st = 'bad'; K.err = String((e && e.message) || e); }
    K.p = null; kitPaint();
    return ok;
  })();
}
// 넷을 모두 켜 두면 기억 자리를 많이 쓴다(HEAP 은 컴퓨터의 크롬에서 하나를 켤 때마다 는 MB). 정해 둔 만큼(cap)만 켜 두고, 새로 켜기 전에 덜 급한 것부터 내려놓는다. 듣기와 우리말(ear+ko)은 늘 함께 켤 수 있어야 한다
const SMALL = A2ENV.ios || (navigator.deviceMemory || 8) <= 4, HEAP = { ear: 290, ko: 560, en: 240, my: 260 }, ROOM = { cap: SMALL ? 1100 : A2ENV.mobile ? 1450 : 4000 };
const kitBusy = k => (k === 'ear' || k === 'my' ? [...OWN.values()].some(f => f.k === k) : [...MTQ.values()].some(q => q.k === k));
function kitRoom(k) {
  const on = x => x !== k && (KIT[x].st === 'ok' || KIT[x].st === 'boot'), order = { en: ['my', 'ko', 'ear'], my: ['en', 'ko', 'ear'], ear: ['my', 'en', 'ko'], ko: ['my', 'en', 'ear'] }[k];
  let sum = HEAP[k] + KITS.filter(on).reduce((a, x) => a + HEAP[x], 0);
  for (const x of order) { if (sum <= ROOM.cap) return; if (on(x) && KIT[x].st === 'ok' && !kitBusy(x)) { kitDrop(x); sum -= HEAP[x]; } }
}
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify(K) {
  for (const f of K.files) try {
    if (f.big) {
      const u = new Uint8Array(f.dl); let ok = true;
      for (const p of piecesOf(f)) { const x = await kdbDo('readonly', s => s.get(p.key)), b = x ? await bytesOf(x) : null; if (!b || b.length !== p.b - p.a) { ok = false; break; } u.set(b, p.a); }
      if (ok && hexOf(await crypto.subtle.digest('SHA-256', u)) !== f.sha) await kitForget(f);
      continue;
    }
    const b = await kdbDo('readonly', s => s.get(f.sha)); if (b && hexOf(await crypto.subtle.digest('SHA-256', b instanceof Blob ? await b.arrayBuffer() : b)) !== f.sha) await kdbDo('readwrite', s => s.delete(f.sha));
  } catch (e) { /* 무시 */ }
}
async function kitErase() { for (const k of KITS) { kitDrop(k); KIT[k].st = ''; } delete store.kitDied; save(); try { await kdbDo('readwrite', s => s.clear()); } catch (e) { /* 무시 */ } await kitCheck(); }

// ── 언제 받고 언제 켜나 ── 대화 중에 기다리게 하지 않는다: 받는 동안은 지금까지처럼 브라우저 인식기로 듣고, 다 되면 말이 쉴 때 옮긴다(flowAny)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
const wifiSure = () => !cellNow() && (!A2ENV.mobile || !!(navigator.connection && navigator.connection.type && navigator.connection.type !== 'unknown'));      // 아이폰은 무엇으로 이어졌는지 알 수 없다
async function kitGet() { store.settings.kit = ''; save(); for (const K of [KIT.ear, KIT.ko]) if (K.st === 'bad') K.st = 'need'; if (await kitLoad('ear')) await kitLoad('ko'); if (KIT.ear.st === 'ok' && VIEW === 'talk') toast('앱 인식기를 켰어요. 이제 빠른 말도 이어서 적고, 소리는 이 기기 밖으로 나가지 않아요.', 5000); }
// 인터넷 없이 쓸 것을 한꺼번에 받아 둔다(켜지는 않는다). 받지 않은 것만, 앞의 것부터
async function kitPack(list = KITS) {
  store.settings.pack = ''; for (const k of list) if (store.kitDied) delete store.kitDied[k]; save();
  for (const k of KITS) if (KIT[k].st === 'bad') KIT[k].st = KIT[k].miss ? 'need' : 'have';
  const todo = KITS.filter(k => list.includes(k) && KIT[k].st === 'need'), keys = await kitKeys();
  for (const k of todo) missOf(KIT[k], keys);
  if (JOB.on) { for (const k of todo) if (!JOB.list.includes(k)) JOB.list.push(k); JOB.all = JOB.got + kitMiss(JOB.list) * 1e6; return; }      // 이미 받는 중이면 목록에 보태기만 한다
  const awake = lockWant, room = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null, need = kitMiss(todo) * 1e6;
  if (JOB.on) return;
  if (room && room.quota && room.quota - (room.usage || 0) < need * 1.1) { JOB.want = null; toast(`이 기기의 저장 공간이 모자라요. ${mb(need)}MB쯤 비운 뒤 다시 눌러 주세요.`, 7000); return; }
  Object.assign(JOB, { on: true, list: todo, got: 0, all: need, want: list });
  keepAwake();                                             // 화면이 꺼지면 받기가 멎는다
  let ok = true;
  for (let i = 0; i < JOB.list.length && ok; i++) ok = !!(await kitSave(JOB.list[i]));
  JOB.on = false; kitPaint();
  if (!awake && !T.st && !cur().items.length) letSleep();
  if (!ok) { if (KITS.some(k => /저장 공간/.test(KIT[k].err))) JOB.want = null; return; }      // 자리가 없어 못 담는 것은 되풀이하지 않는다
  JOB.want = null;
  if (KITS.every(kitGot)) toast('모두 받아 두었어요. 이제 인터넷이 없어도 듣고, 옮기고, 말할 수 있어요.', 5000);
  kitWarm();
}
// 받다가 끊긴 것은 인터넷이 이어지거나 화면으로 돌아왔을 때 저절로 잇는다(휴대폰 데이터로 바뀌었으면 묻는다)
function kitAgain() { if (JOB.want && !JOB.on && !netOff() && !cellNow() && document.visibilityState === 'visible') kitPack(JOB.want); }
// ‘상대 말 듣기’를 처음 누를 때: 와이파이나 컴퓨터면 저절로 받기 시작한다. 휴대폰 데이터거나 알 수 없으면 아래쪽 띠에서 물어본다
function kitAuto() { if (KIT.ear.st === 'need' && ownOk() && store.settings.kit !== 'no' && wifiSure()) kitGet(); }
// 받아 두었으면 미리 켜 둔다 → 누르면 바로 알아듣는다. 10분 동안 쓰지 않거나 화면을 3분 넘게 벗어나 있으면 기억 자리를 비운다(받아 둔 파일은 그대로)
async function kitWarm() {
  if (VIEW !== 'talk' || document.visibilityState !== 'visible') return;
  kitRest();
  if (ownReady() && !(await kitLoad('ear'))) return;
  if (KIT.ko.st === 'have') await kitLoad('ko');
  if (enHere() && KIT.en.st === 'have' && !aiOn() && !SMALL && !T.st) kitLoad('en');      // 인터넷이 없으면 내 말을 옮길 것도 미리
}
let restT = 0;
function kitRest(ms = 600000) { clearTimeout(restT); restT = setTimeout(() => { if (OWN.size || T.flow || T.st) { kitRest(ms); return; } for (const k of KITS) if (!kitBusy(k)) kitDrop(k); }, ms); }
// 우리말 인식기와 우리말→영어 번역기는 가끔 쓰므로 4분 동안 쓰지 않으면 내려놓는다
setInterval(() => { for (const k of ['en', 'my']) if (KIT[k].st === 'ok' && Date.now() - KIT[k].at > 240000 && !kitBusy(k)) kitDrop(k); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { kitWarm(); kitAgain(); } else kitRest(180000); });
