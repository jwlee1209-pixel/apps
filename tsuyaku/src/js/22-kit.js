// ───────────────────────── 앱 인식기·앱 번역기: 받기와 켜기(웹 판) ─────────────────────────
// 브라우저 음성 인식은 가까이 대고 하는 말에 맞춘 것이라 빠르거나 먼 말을 자주 놓친다. 앱이 소리를 직접 받아 이 기기 안에서 글로 바꾼다. 키가 없으면 우리말도 이 기기 안에서 붙인다
// 소리도 글도 밖으로 나가지 않고 돈도 한도도 없으며, 한 번 받아 두면 인터넷이 없어도 된다. 나란히 일본어 v1.7 의 53-kit.js 를 옮겨 통역에 맞게 고친 것
//  · 인식기 160MB: ReazonSpeech k2 v2(Apache 2.0) + Silero VAD(MIT) + ONNX Runtime Web(MIT) — 일꾼 nihongo/src/asr/ear-worker.js + src/asr/ear-bias.js
//  · 번역기 156MB: Mozilla Firefox Translations 일→영→한(MPL 2.0) — 일꾼 nihongo/src/asr/mt-worker.js. Claude 키가 있으면 받지도 켜지도 않는다(기억 자리를 아낀다)
//  · 처음 한 번 받아 이 브라우저의 창고(IndexedDB nihongo-asr)에 둔다. 나란히 일본어·일본어 입 트기와 같은 창고라 어느 앱에서 받든 한 번만 받는다
//  · 함께 쓰는 창고라서: 모르는 열쇠는 절대 지우지 않는다. ‘받아 둔 것 지우기’도 이 앱이 쓰는 파일의 열쇠만 지운다
//  · 큰 파일은 8MB씩 셋이 나누어 받고 토막마다 저장한다 → 끊기거나 앱을 닫아도 받은 데서 잇는다. 다 받은 뒤 지문(sha256)이 맞아야 쓴다
const KIT_SRC = '/*@KIT@*/';                             // build.js 가 채운다(웹 판만): 일꾼 코드 { ear, mt, pcm }, models 모형 파일들, files asr/ 폴더 파일의 { n 크기, sha 지문 }
const PIECE = 8388608;
const ownFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: ['asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/tsuyaku/asr/' + f] }; };
const kitOf = (name, k, mine) => ({ name, files: [...((KIT_SRC.models || {})[k] || []), ...mine], st: '', got: 0, all: 0, miss: 0, err: '', ms: 0, p: null, w: null, on: null, hear: null });
// st '' 모름 · 'no' 이 브라우저에서는 안 됨 · 'need' 아직 안 받음 · 'have' 받아 둠 · 'load' 받는 중 · 'boot' 켜는 중 · 'ok' · 'bad' 실패(err)
const KIT = {
  ear: kitOf('인식기', 'ear', [ownFile('vad', 'vad.bin'), ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')]),
  ko: kitOf('번역기', 'ko', [ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')]),
  slow: false,                                           // 이 기기가 말을 못 따라가 이번에는 브라우저 인식기로 듣는지
};
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
// 쓸 수 있는 브라우저인지. 파일 판은 키를 지키는 규칙(CSP)을 풀지 않으려고 뺐다
const ownCan = () => !!KIT_SRC.ear && SIMD && !!(window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const kitDied = k => !!(store.kitDied && store.kitDied[k]);   // 켜다가 화면이 통째로 죽은 적이 있는지(기억 자리가 모자란 기기)
const ownOk = () => ownCan() && KIT.ear.st !== 'bad' && !kitDied('ear') && !(SR_CLASS && (store.settings.eng === 'web' || KIT.slow));      // 앱 인식기로 들을 것인지(브라우저 인식기를 고르지 않았고 고장 나지 않음)
const ownReady = () => ownOk() && ['have', 'boot', 'ok'].includes(KIT.ear.st);        // 받아 두어 바로 들을 수 있는지
const needKo = () => !AI.key && KIT.ko.st === 'need' && !kitDied('ko');               // 앱 번역기도 받아야 하는지(키가 있으면 쓰지 않는다)
const mb = n => Math.round(n / 1e6), kitPct = K => (K.all ? Math.min(99, Math.floor(K.got / K.all * 100)) : 0);
const kitMiss = () => { const seen = new Set(), n = [...(KIT.ear.miss ? KIT.ear.files : []), ...(needKo() ? KIT.ko.files : [])].reduce((a, f) => (seen.has(f.sha) ? a : (seen.add(f.sha), a + (f.miss === undefined ? f.dl : f.miss))), 0); return Math.max(1, mb(n)); };      // 두 가지에 함께 드는 실행기는 한 번만 센다
const kitDisk = () => mb([...new Map([...KIT.ear.files, ...(KIT.ko.st === 'need' ? [] : KIT.ko.files)].map(f => [f.sha, f])).values()].reduce((a, f) => a + f.dl, 0));
const kitWord = K => (K.st === 'load' && K.all ? `앱 ${K.name}를 받는 중 ${kitPct(K)}%` : K.st === 'load' || K.st === 'boot' ? `앱 ${K.name}를 켜는 중` : '');

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('nihongo-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장소')); }); };
const pieces = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; paintKit(); }, 200); };
const kitKeys = async () => { try { return new Set(await kdbDo('readonly', s => s.getAllKeys())); } catch (e) { return new Set(); } };      // 저장소를 못 쓰는 창
const missOf = (K, keys) => { for (const f of K.files) f.miss = pieces(f).reduce((a, p) => a + (keys.has(p.key) ? 0 : p.b - p.a), 0); return K.files.reduce((a, f) => a + f.miss, 0); };
async function kitCheck() {                             // 무엇을 받아 두었는지
  const keys = ownCan() ? await kitKeys() : new Set();
  for (const K of [KIT.ear, KIT.ko]) {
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
  const u = new Uint8Array(f.dl), all = pieces(f), todo = [];
  for (const p of all) { let b = null; try { const x = await kdbDo('readonly', s => s.get(p.key)); b = x ? await bytesOf(x) : null; } catch (e) { b = null; } if (b && b.length === p.b - p.a) u.set(b, p.a); else todo.push(p); }
  const fresh = todo.length;
  let bad = null;
  const one = async () => { while (todo.length && !bad) { const p = todo.shift(); try { await pullPiece(f, p, all.length > 1, u, count); const v = u.slice(p.a, p.b); await kdbDo('readwrite', s => s.put(new Blob([v]), p.key)).catch(() => kdbDo('readwrite', s => s.put(v.buffer, p.key))).catch(() => {}); } catch (e) { bad = bad || e; } } };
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
  const u = URL.createObjectURL(new Blob([k === 'ear' ? KIT_SRC.ear : KIT_SRC.mt], { type: 'text/javascript' })), w = K.w = new Worker(u);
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
  if (K.st === 'ok') return Promise.resolve(true);
  if (K.p) return K.p;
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
      for (const f of K.files) buf[f.id] = await kitFile(f, n => { K.got += n; kitPaint(); });
      K.st = 'boot'; K.miss = 0; for (const f of K.files) f.miss = 0; kitPaint();
      if (document.visibilityState === 'visible') kitMark(k, true);
      await new Promise((ok, no) => {
        const w = kitWorker(k), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 120000);
        K.on = m => { if (m.ready || m.fail) { clearTimeout(t); K.on = null; if (m.ready) { K.ms = m.ms; ok(); } else no(new Error(m.fail)); } };
        w.postMessage({ kit: buf }, Object.values(buf));
      });
      kitMark(k, false);
      K.st = 'ok';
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
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify(K) {
  for (const f of K.files) try {
    const u = new Uint8Array(f.dl); let ok = true;
    for (const p of pieces(f)) { const x = await kdbDo('readonly', s => s.get(p.key)), b = x ? await bytesOf(x) : null; if (!b || b.length !== p.b - p.a) { ok = false; break; } u.set(b, p.a); }
    const v = ok && u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
    if (ok && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) await kitForget(f);
  } catch (e) { /* 무시 */ }
}
// 받아 둔 것 지우기: 이 앱이 쓰는 파일의 열쇠만(창고에 다른 앱이 넣어 둔 것이 있으면 그대로)
async function kitErase() {
  for (const k of ['ear', 'ko']) { kitDrop(k); KIT[k].st = ''; for (const f of KIT[k].files) await kitForget(f); }
  delete store.kitDied; save();
  await kitCheck();
}

// ── 언제 받고 언제 켜나 ── 대화 중에 기다리게 하지 않는다: 받는 동안은 브라우저 인식기로 듣고, 다 되면 말이 쉴 때 옮긴다(anyFlow)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
const wifiSure = () => !cellNow() && (!A2ENV.mobile || !!(navigator.connection && navigator.connection.type && navigator.connection.type !== 'unknown'));      // 아이폰은 무엇으로 이어졌는지 알 수 없다
async function kitGet() {
  store.settings.kit = ''; delete store.kitDied; save();
  for (const K of [KIT.ear, KIT.ko]) if (K.st === 'bad') K.st = 'need';
  if (await kitLoad('ear') && !AI.key) await kitLoad('ko');
  if (KIT.ear.st === 'ok' && VIEW === 'talk') toast('앱 인식기를 켰어요. 이제 소리는 이 기기 밖으로 나가지 않아요.', 5000);
}
// ‘상대 말 듣기’를 처음 누를 때: 와이파이나 컴퓨터면 저절로 받기 시작한다. 휴대폰 데이터거나 알 수 없으면 아래쪽 띠에서 물어본다
function kitAuto() { if (KIT.ear.st === 'need' && ownOk() && store.settings.kit !== 'no' && wifiSure()) kitGet(); }
// 받아 두었으면 미리 켜 둔다 → 누르면 바로 알아듣는다. 10분 동안 쓰지 않거나 화면을 3분 넘게 벗어나 있으면 기억 자리를 비운다(받아 둔 파일은 그대로)
async function kitWarm() {
  if (VIEW !== 'talk' || document.visibilityState !== 'visible') return;
  kitRest();
  if (ownReady() && !(await kitLoad('ear'))) return;
  if (KIT.ko.st === 'have' && !aiOn() && !kitDied('ko')) kitLoad('ko');
}
let restT = 0;
function kitRest(ms = 600000) { clearTimeout(restT); restT = setTimeout(() => { if (OWN.size || T.flow || T.st) { kitRest(ms); return; } kitDrop('ear'); if (!MTQ.size) kitDrop('ko'); }, ms); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kitWarm(); else kitRest(180000); });
