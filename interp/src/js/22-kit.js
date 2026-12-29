// ───────────────────────── 앱 인식기·앱 번역기: 받기와 켜기(웹 판) ─────────────────────────
// 기차·지하·시골 목장처럼 인터넷이 끊기는 곳에서도, 로밍을 하지 않아도 쓰게 듣기도 번역도 이 기기 안에서 하도록 네 가지를 떠나기 전에 받아 둔다
// 소리도 글도 밖으로 나가지 않고 돈도 한도도 없으며, 한 번 받아 두면 인터넷이 없어도 된다
//  · ear 외국어 인식기: Kroko ASR Community(Banafo, CC BY-SA)의 스트리밍 zipformer + ONNX Runtime Web(MIT) — 일꾼 src/asr/ear-worker.js. 부호와 대문자를 넣어 준다
//  · ko  외국어 → 우리말 번역기: Mozilla Firefox Translations 외국어→영어→우리말(MPL 2.0) — 일꾼 src/asr/mt-worker.js. 가운데의 영어를 다듬고 함께 돌려준다
//  · out 우리말 → 외국어 번역기: 같은 것의 우리말→영어→외국어
//  · my  우리말 인식기 76MB: icefall zipformer korean(KsponSpeech, Apache 2.0) + Silero VAD(MIT) — 일꾼은 중국어 통역의 것(kouyi/src/asr/ear-worker.js)
//  · 독일어·스페인어·불어·이탈리아어·인도네시아어 통역이 함께 쓰는 창고(IndexedDB interp-asr)에 둔다: 실행기, 영→한, 한→영, 우리말 인식기는 한 앱에서 받으면 다른 앱은 받지 않는다. 중국어 통역(kouyi-asr)과 나란히 일본어(nihongo-asr)의 창고에 같은 조각이 있으면 거기서 읽어 온다(그 창고에는 쓰지도 지우지도 않는다)
//  · 큰 파일은 8MB씩 셋이 나누어 받고 토막마다 저장한다 → 끊기거나 앱을 닫아도 받은 데서 잇는다. 다 받은 뒤 지문(sha256)이 맞아야 쓴다
const KIT_SRC = '/*@KIT@*/';                             // build.js 가 채운다(웹 판만): 일꾼 코드 { ear, my, mt, pcm }, arch 인식기의 짜임, models 모형 파일들, files asr/ 폴더 파일의 { n 크기, sha 지문 }
const PIECE = 8388608;
const ownFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, both: true, at: ['asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/' + LANG.dir + '/asr/' + f] }; };
const kitOf = (name, k, mine) => ({ k, name, files: [...((KIT_SRC.models || {})[k] || []), ...mine], st: '', got: 0, all: 0, miss: 0, err: '', ms: 0, p: null, w: null, on: null, hear: null, at: 0 });
// st '' 모름 · 'no' 이 브라우저에서는 안 됨 · 'need' 아직 안 받음 · 'have' 받아 둠 · 'load' 받는 중 · 'boot' 켜는 중 · 'ok' · 'bad' 실패(err). at 마지막으로 쓴 때
const RUN = () => [ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')];
const KIT = {
  ear: kitOf('외국어 인식기', 'ear', RUN()),
  ko: kitOf('외국어→우리말 번역기', 'ko', RUN()),
  out: kitOf('우리말→외국어 번역기', 'out', RUN()),
  my: kitOf('우리말 인식기', 'my', [ownFile('vad', 'vad.bin'), ...RUN()]),
  slow: false,                                           // 이 기기가 말을 못 따라가 이번에는 브라우저 인식기로 듣는지
};
const KITS = ['ear', 'ko', 'out', 'my'], KIT_FOR = { ear: '상대가 하는 외국어를 글로 적어요', ko: '적은 외국어를 우리말로 옮겨요', out: '내 우리말을 외국어로 옮겨요', my: '브라우저가 못 들을 때 내 우리말을 알아들어요' };
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
// 쓸 수 있는 브라우저인지. 파일 판은 키를 지키는 규칙(CSP)을 풀지 않으려고 뺐다
const ownCan = () => !!KIT_SRC.ear && SIMD && !!(window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const kitDied = k => !!(store.kitDied && store.kitDied[k]);   // 켜다가 화면이 통째로 죽은 적이 있는지(기억 자리가 모자란 기기)
const ownOk = () => ownCan() && KIT.ear.st !== 'bad' && !kitDied('ear') && !(SR_CLASS && (store.settings.eng === 'web' || KIT.slow));      // 앱 인식기로 들을 것인지(브라우저 인식기를 고르지 않았고 고장 나지 않음)
const ownReady = () => ownOk() && ['have', 'boot', 'ok'].includes(KIT.ear.st);        // 받아 두어 바로 들을 수 있는지
const myReady = () => ownCan() && !kitDied('my') && ['have', 'boot', 'ok'].includes(KIT.my.st);      // 우리말 인식기를 쓸 수 있는지
const mb = n => Math.round(n / 1e6), kitPct = K => (K.all ? Math.min(99, Math.floor(K.got / K.all * 100)) : 0);
const kitNeed = () => KITS.filter(k => KIT[k].st === 'need');                          // 아직 받지 않은 것
// 받을 양(MB): 여럿에 함께 드는 실행기는 한 번만 센다
const kitMiss = (list = kitNeed()) => Math.max(1, mb([...new Map(list.flatMap(k => KIT[k].files).map(f => [f.sha, f])).values()].reduce((a, f) => a + (f.miss === undefined ? f.dl : f.miss), 0)));
const kitDisk = () => mb([...new Map(KITS.filter(k => !['need', 'no', ''].includes(KIT[k].st)).flatMap(k => KIT[k].files).map(f => [f.sha, f])).values()].reduce((a, f) => a + f.dl, 0));
// 한꺼번에 받는 중이면 모두 합쳐 얼마나 왔는지
const JOB = { on: false, list: [], all: 0, got: 0, at: 0, want: null };      // at 몇 번째를 받는 중인지, want 받으라고 했는데 아직 다 못 받은 것(끊기면 다시 이어 받는다)
const jobPct = () => Math.min(99, Math.floor(JOB.got / (JOB.all || 1) * 100));
const kitWord = K => (JOB.on && JOB.list.length > 1 && K.st === 'load' ? `받아 두는 중 ${jobPct()}% (${mb(JOB.got)}/${mb(JOB.all)}MB)` : K.st === 'load' && K.all ? `${josa(K.name, '을/를')} 받는 중 ${kitPct(K)}%` : K.st === 'load' || K.st === 'boot' ? `${josa(K.name, '을/를')} 켜는 중` : '');

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('interp-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장소')); }); };
// 다른 앱의 창고(중국어 통역·나란히 일본어): 있을 때만 열어 읽는다(없는데 열면 빈 창고가 생겨 그 앱을 헷갈리게 한다)
const oldP = {};
const oldKdb = name => oldP[name] || (oldP[name] = (async () => {
  try {
    if (!indexedDB.databases || !(await indexedDB.databases()).some(d => d.name === name)) return null;
    const db = await new Promise((ok, no) => { const q = indexedDB.open(name); q.onupgradeneeded = () => q.transaction.abort(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    db.onversionchange = () => { db.close(); delete oldP[name]; };
    return db.objectStoreNames.contains('f') ? db : null;
  } catch (e) { return null; }
})());
const oldOne = async (name, f) => { const db = await oldKdb(name); if (!db) return null; return new Promise(ok => { try { const t = db.transaction('f', 'readonly'), q = f(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
const OLD_KDB = ['kouyi-asr', 'nihongo-asr'];
const oldKeys = async () => (await Promise.all(OLD_KDB.map(n => oldOne(n, s => s.getAllKeys())))).flatMap(x => x || []);
const oldGet = async key => { for (const n of OLD_KDB) { const x = await oldOne(n, s => s.get(key)); if (x) return x; } return null; };
const pieces = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; paintKit(); }, 200); };
const kitKeys = async () => { let mine = []; try { mine = await kdbDo('readonly', s => s.getAllKeys()); } catch (e) { mine = []; } return new Set([...mine, ...(await oldKeys())]); };      // 저장소를 못 쓰는 창
const missOf = (K, keys) => { for (const f of K.files) f.miss = pieces(f).reduce((a, p) => a + (keys.has(p.key) ? 0 : p.b - p.a), 0); return K.files.reduce((a, f) => a + f.miss, 0); };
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
const bytesOf = async x => new Uint8Array(x instanceof Blob ? await x.arrayBuffer() : x);
// 압축 풀기: Response.blob() 은 디스크를 써서 저장 공간이 없거나 막힌 브라우저에서 ‘Failed to fetch’로 실패한다 → 기억 자리에서 바로 푼다
async function gunzip(u) {
  const z = new DecompressionStream('gzip'), w = z.writable.getWriter(), rd = z.readable.getReader(), out = [];
  const put = (async () => { for (let i = 0; i < u.length; i += 262144) await w.write(u.subarray(i, i + 262144)); await w.close(); })();
  let n = 0;
  put.catch(() => {});
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; }
  await put;
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of out) { all.set(p, o); o += p.length; }
  return all;
}
// 파일의 한 토막 받기: 끊기거나 20초 동안 오지 않으면 다음 주소로, 다섯 번까지
async function pullPiece(f, p, many, into, count) {
  let last = null;
  for (let t = 0; t < 5; t++) {
    const ctl = new AbortController(), url = f.at[t % f.at.length], far = /^https?:/.test(url), size = p.b - p.a;
    let got = 0, timer = 0;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 20000); };
    try {
      wait();
      const r = await fetch(url, Object.assign({ signal: ctl.signal }, far ? { credentials: 'omit', referrerPolicy: 'no-referrer' } : {}, many ? { headers: { Range: `bytes=${p.a}-${p.b - 1}` } } : {}));
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      let skip = many && r.status !== 206 ? p.a : 0;      // 토막으로 주지 않는 곳이면 앞을 흘려보낸다
      const rd = r.body.getReader();
      while (got < size) {
        const { done, value } = await rd.read();
        if (done) break;
        wait();
        let v = value;
        if (skip) { const k = Math.min(skip, v.length); skip -= k; v = v.subarray(k); }
        if (got + v.length > size) v = v.subarray(0, size - got);
        into.set(v, p.a + got); got += v.length; count(v.length);
      }
      clearTimeout(timer); if (many) ctl.abort();
      if (got !== size) throw new Error('도중에 끊김');
      return;
    } catch (e) {
      clearTimeout(timer); count(-got);
      last = new Error(`${url.replace(/[?].*/, '').split('/').pop()}: ${e && e.name === 'AbortError' ? '20초 동안 오지 않음' : (e && e.message) || e}`);
      if (t < 4) await new Promise(r => setTimeout(r, [400, 1500, 4000, 8000][t]));
    }
  }
  throw last;
}
// 파일 하나를 모은다: 받아 둔 토막은 창고에서, 없는 토막은 셋이 나누어 받는다
async function kitFile(f, count) {
  const u = new Uint8Array(f.dl), all = pieces(f), todo = [], put = (key, v) => kdbDo('readwrite', s => s.put(new Blob([v]), key)).catch(() => kdbDo('readwrite', s => s.put(v.buffer, key))).catch(() => {});
  for (const p of all) { let b = null; try { const x = await kdbDo('readonly', s => s.get(p.key)); b = x ? await bytesOf(x) : null; } catch (e) { b = null; } if (!b) { const x = await oldGet(p.key); if (x) try { b = await bytesOf(x); if (b.length === p.b - p.a) await put(p.key, b.slice()); } catch (e) { b = null; } } if (b && b.length === p.b - p.a) u.set(b, p.a); else todo.push(p); }
  const fresh = todo.length;
  let bad = null;
  const one = async () => { while (todo.length && !bad) { const p = todo.shift(); try { await pullPiece(f, p, all.length > 1, u, count); await put(p.key, u.slice(p.a, p.b)); } catch (e) { bad = bad || e; } } };
  await Promise.all([one(), one(), one()]);
  if (bad) throw bad;
  const v = u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
  if (fresh && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) { await kitForget(f); throw new Error(`${f.at[0].replace(/[?].*/, '').split('/').pop()}: 받은 것이 상했음`); }
  return v.buffer;
}
const kitForget = f => kdbDo('readwrite', s => { for (const p of pieces(f)) s.delete(p.key); }).catch(() => {});
function kitWorker(k) {
  const K = KIT[k];
  if (K.w) return K.w;
  const u = URL.createObjectURL(new Blob([k === 'ear' ? KIT_SRC.ear : k === 'my' ? KIT_SRC.my : KIT_SRC.mt], { type: 'text/javascript' })), w = K.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const tell = m => { if (K.w !== w) return; if (K.on) K.on(m); if (K.hear) K.hear(m); };
  w.onmessage = e => tell(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); tell({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop(k) { const K = KIT[k]; if (K.w) { K.w.terminate(); K.w = null; } if (K.st === 'ok') K.st = 'have'; }
// 켜는 도중에 화면이 통째로 죽었는지: 켜기 전에 적어 두고 켜지면 지운다. 스스로 화면을 벗어난 것은 치지 않는다
function kitMark(k, on) { const m = obj(store.kitBoot); if (on) m[k] = 1; else delete m[k]; if (Object.keys(m).length) store.kitBoot = m; else delete store.kitBoot; save(); }
if (store.kitBoot) { store.kitDied = Object.assign(obj(store.kitDied), store.kitBoot); delete store.kitBoot; save(); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store.kitBoot) { delete store.kitBoot; save(); } });
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다 → 쓸 수 있으면 true
function kitLoad(k) {
  const K = KIT[k];
  K.at = Date.now();
  if (K.st === 'ok') return Promise.resolve(true);
  if (K.p) return K.p.then(ok => (ok === 'saved' ? kitLoad(k) : ok));      // 받아 두기만 하던 중이면 다 받은 뒤 켠다
  kitRoom(k);
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  Object.assign(K, { st: K.st === 'have' ? 'boot' : 'load', err: '', got: 0, all: 0 });      // 받아 둔 것이면 곧바로 ‘켜는 중’으로: 그사이 단추를 눌러도 브라우저 인식기로 새지 않게
  kitPaint();
  return K.p = (async () => {
    try {
      const buf = {};
      K.all = missOf(K, await kitKeys());
      K.st = K.all ? 'load' : 'boot';
      kitPaint();
      if (K.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of K.files) buf[f.id] = await kitFile(f, n => { K.got += n; JOB.got += n; kitPaint(); });
      K.st = 'boot'; K.miss = 0; for (const f of K.files) f.miss = 0; kitPaint();
      if (document.visibilityState === 'visible') kitMark(k, true);
      await new Promise((ok, no) => {
        const w = kitWorker(k), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 120000);
        K.on = m => { if (m.ready || m.fail) { clearTimeout(t); K.on = null; if (m.ready) { K.ms = m.ms; ok(); } else no(new Error(m.fail)); } };
        w.postMessage({ kit: Object.assign(k === 'my' ? { lang: 'ko' } : k === 'ear' ? { arch: KIT_SRC.arch } : { fix: k === 'ko' ? EN_TO_KO : EN_TO_FO }, buf) }, Object.values(buf));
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
// 받아 두기만 한다(켜지 않는다): 파일 하나씩 받아 저장하고 버리므로 기억 자리를 적게 쓴다 → 다 받았으면 'saved'
function kitSave(k) {
  const K = KIT[k];
  if (K.p) return K.p;
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  if (['have', 'boot', 'ok'].includes(K.st)) return Promise.resolve('saved');
  Object.assign(K, { st: 'load', err: '', got: 0, all: 0 });
  return K.p = (async () => {
    let ok = false;
    try {
      K.all = missOf(K, await kitKeys());
      kitPaint();
      if (K.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of K.files) if (f.miss) await kitFile(f, n => { K.got += n; JOB.got += n; kitPaint(); });
      K.miss = missOf(K, await kitKeys());
      if (K.miss) throw new Error('저장 공간이 모자라 담지 못함');
      K.st = 'have'; ok = 'saved';
    } catch (e) { K.st = 'bad'; K.err = String((e && e.message) || e); }
    K.p = null; kitPaint();
    return ok;
  })();
}
// 네 가지를 모두 켜면 기억 자리를 1.5~1.9GB 쓴다(컴퓨터의 크롬에서 잰 값. HEAP 은 하나를 켤 때마다 는 MB, 아무것도 켜지 않은 화면은 125). 휴대폰은 화면이 통째로 꺼질 수 있으므로 정해 둔 만큼만 켜 두고, 새로 켜기 전에 덜 급한 것부터 내려놓는다
const SMALL = A2ENV.ios || (navigator.deviceMemory || 8) <= 4, HEAP = { ear: LANG.heap, ko: 380, out: 390, my: 200 }, ROOM = { heap: HEAP, cap: SMALL ? 1130 : A2ENV.mobile ? 1520 : 4000 };      // 듣기와 번역(ear+ko)은 늘 함께 켤 수 있어야 한다
function kitRoom(k) {
  const on = x => x !== k && (KIT[x].st === 'ok' || KIT[x].st === 'boot'), order = { out: ['my', 'ear', 'ko'], my: ['ko', 'out', 'ear'], ear: ['my', 'out', 'ko'], ko: ['my', 'out', 'ear'] }[k];      // 내 말을 옮길 때는 둘(out·ko)이 함께 있어야 하고, 상대 말을 들을 때는 ear·ko 가 함께 있어야 한다
  let sum = HEAP[k] + KITS.filter(on).reduce((a, x) => a + HEAP[x], 0);
  for (const x of order) { if (sum <= ROOM.cap) return; if (on(x) && KIT[x].st === 'ok' && !kitBusy(x)) { kitDrop(x); sum -= HEAP[x]; } }
}
// 쓰는 중이라 내려놓지 못한 것이 있었으면, 일이 끝난 뒤 오래 안 쓴 것부터 내려놓는다
function kitTrim() {
  const on = KITS.filter(k => KIT[k].st === 'ok').sort((a, b) => (KIT[a].at || 0) - (KIT[b].at || 0));
  let sum = on.reduce((a, k) => a + HEAP[k], 0);
  for (const k of on) { if (sum <= ROOM.cap) return; if (!kitBusy(k)) { kitDrop(k); sum -= HEAP[k]; } }
}
const kitBusy = k => (k === 'ear' || k === 'my' ? [...OWN.values()].some(o => o.k === k) : MTQ.size > 0 && [...MTQ.values()].some(q => q.k === k));
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify(K) {
  for (const f of K.files) try {
    const u = new Uint8Array(f.dl); let ok = true;
    for (const p of pieces(f)) { const x = await kdbDo('readonly', s => s.get(p.key)), b = x ? await bytesOf(x) : null; if (!b || b.length !== p.b - p.a) { ok = false; break; } u.set(b, p.a); }
    const v = ok && u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
    if (ok && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) await kitForget(f);
  } catch (e) { /* 무시 */ }
}
// 받아 둔 것 지우기: 이 말의 것만 지우고, 세 앱이 함께 쓰는 조각은 다른 말의 것이 남아 있으면 그대로 둔다
async function kitErase() {
  const own = [], both = [];
  for (const k of KITS) { kitDrop(k); KIT[k].st = ''; for (const f of KIT[k].files) (f.both ? both : own).push(f); }
  for (const f of own) await kitForget(f);
  const share = new Set(both.flatMap(f => pieces(f).map(p => p.key)));
  let left = [];
  try { left = (await kdbDo('readonly', s => s.getAllKeys())).filter(k => !share.has(k)); } catch (e) { left = []; }
  if (!left.length) for (const f of both) await kitForget(f);
  delete store.kitDied; save();
  await kitCheck();
  return left.length > 0;                                  // 다른 통역 앱의 것이 남아 있는지
}

// ── 언제 받고 언제 켜나 ── 대화 중에 기다리게 하지 않는다: 받는 동안은 브라우저 인식기로 듣고, 다 되면 말이 쉴 때 옮긴다(anyFlow)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
const wifiSure = () => !cellNow() && (!A2ENV.mobile || !!(navigator.connection && navigator.connection.type && navigator.connection.type !== 'unknown'));      // 아이폰은 무엇으로 이어졌는지 알 수 없다
// list 받을 것들. 상대 말을 알아듣고 옮기는 둘이 먼저이고, 다 받으면 그 둘만 켜 둔다(나머지는 쓸 때 켠다). first 먼저 받을 것: 우리말로 말하다가 받는 것이면 'out' 부터
// 화면이 꺼지면 받기가 멎으므로 받는 동안은 켜 둔다
async function kitGet(list = kitNeed(), first = '') {
  store.settings.kit = ''; for (const k of list) if (store.kitDied) delete store.kitDied[k]; save();
  for (const k of KITS) if (KIT[k].st === 'bad') KIT[k].st = KIT[k].miss ? 'need' : 'have';
  const more = !JOB.on, before = KIT.ear.st === 'ok', awake = lockWant, line = [first, ...(first === 'out' ? ['ko'] : []), ...KITS].filter((k, i, a) => list.includes(k) && a.indexOf(k) === i);
  if (more) Object.assign(JOB, { on: true, list: line, got: 0, all: 0, at: 0 });
  else { const past = JOB.list.slice(0, JOB.at + 1), rest = JOB.list.slice(JOB.at + 1); JOB.list = [...new Set([...past, ...(first ? [...line, ...rest] : [...rest, ...line])])]; }      // 이미 받는 중이면 목록에 보태기만 한다
  JOB.want = [...new Set([...(JOB.want || []), ...line])];
  const keys = await kitKeys();
  for (const k of JOB.list) missOf(KIT[k], keys);
  JOB.all = kitMiss(JOB.list) * 1e6 + JOB.got;
  if (!more) return;
  keepAwake(); kitPaint();
  let bad = false;
  for (; JOB.at < JOB.list.length && !bad; JOB.at++) {
    const k = JOB.list[JOB.at];
    if (KIT[k].st === 'ok') continue;
    bad = !(k === 'ear' || k === 'ko' && !aiOn() ? await kitLoad(k) : await kitSave(k));
    kitPaint();
  }
  JOB.on = false; kitPaint();
  if (!awake && !T.st && !cur().items.length) letSleep();
  if (bad) { if (KITS.some(k => /공간/.test(KIT[k].err))) JOB.want = null; return; }      // 자리가 없어 못 담는 것은 되풀이하지 않는다
  JOB.want = null;
  if (VIEW === 'talk' || VIEW === 'settings') toast(!kitNeed().length ? '모두 받아 두었어요. 이제 인터넷이 없어도 통역할 수 있어요.' : !before && KIT.ear.st === 'ok' ? '외국어 인식기를 켰어요. 이제 소리는 이 기기 밖으로 나가지 않아요.' : '받아 두었어요.', 5000);
  kitWarm();
}
// 받다가 끊긴 것은 인터넷이 이어지거나 화면으로 돌아왔을 때 저절로 잇는다(휴대폰 데이터로 바뀌었으면 묻는다)
function kitAgain() { if (JOB.want && !JOB.on && !netOff() && !cellNow() && document.visibilityState === 'visible' && store.settings.kit !== 'no') kitGet(JOB.want); }
// ‘상대 말 듣기’를 처음 누를 때: 와이파이나 컴퓨터면 저절로 받기 시작한다. 휴대폰 데이터거나 알 수 없으면 아래쪽 띠에서 물어본다
function kitAuto() { if (KIT.ear.st === 'need' && ownOk() && store.settings.kit !== 'no' && wifiSure()) kitGet(['ear', ...(KIT.ko.st === 'need' ? ['ko'] : [])]); }
// 받아 두었으면 미리 켜 둔다 → 누르면 바로 알아듣는다. 10분 동안 쓰지 않거나 화면을 3분 넘게 벗어나 있으면 기억 자리를 비운다(받아 둔 파일은 그대로)
async function kitWarm() {
  if (VIEW !== 'talk' || document.visibilityState !== 'visible') return;
  kitRest();
  if (ownReady() && !(await kitLoad('ear'))) return;
  if (KIT.ko.st === 'have' && !aiOn() && !kitDied('ko') && T.st !== 'ko' && !(await kitLoad('ko'))) return;
  if (KIT.out.st === 'have' && !aiOn() && !kitDied('out') && !SMALL && !T.st) kitLoad('out');      // 내 말을 옮길 것도 미리: 우리말로 말하자마자 외국어가 나오게
}
let restT = 0;
function kitRest(ms = 600000) { clearTimeout(restT); restT = setTimeout(() => { if (OWN.size || T.flow || T.st) { kitRest(ms); return; } for (const k of KITS) if (!kitBusy(k)) kitDrop(k); }, ms); }
// 우리말 인식기는 3분, 우리말→외국어 번역기는 Claude 가 옮기거나 기억 자리가 적은 기기면 3분(아니면 kitRest 의 10분) 동안 쓰지 않으면 내려놓는다
setInterval(() => { for (const k of ['out', 'my']) if (KIT[k].st === 'ok' && (k === 'my' || aiOn() || SMALL) && Date.now() - KIT[k].at > 180000 && !kitBusy(k) && !(T.make && T.st === 'ko')) kitDrop(k); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { kitWarm(); kitAgain(); } else kitRest(180000); });
