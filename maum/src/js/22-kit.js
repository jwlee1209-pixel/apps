// ───────────────────────── 앱 인식기: 받기와 켜기(웹 판) ─────────────────────────
// 우리말 인식기: icefall zipformer korean(KsponSpeech, Apache 2.0) + Silero VAD(MIT) + ONNX Runtime Web(MIT). 일꾼은 중국어 통역의 것(kouyi/src/asr/ear-worker.js)을 그대로 쓴다
// 소리가 이 기기 밖으로 나가지 않고, 한 번 받아 두면 인터넷이 없어도 된다. 모두 81MB
//  · 큰 파일은 8MB씩 셋이 나누어 받고 토막마다 이 앱의 창고(IndexedDB maum-asr)에 둔다: 끊기거나 앱을 닫아도 받은 데서 잇는다. 다 받은 뒤 지문(sha256)이 맞아야 쓴다
//  · 통역 앱들이 같은 토막을 받아 둔 것이 있으면 거기서 읽는다(그 창고에는 쓰지도 지우지도 않는다)
const KIT_SRC = '/*@KIT@*/';                             // build.js 가 채운다(웹 판만): 일꾼 코드 { ear, pcm }, models 모형 파일들, files asr/ 폴더 파일의 { n 크기, sha 지문 }
const PIECE = 8388608;
const ownFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: ['asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/' + DIR_NAME + '/asr/' + f] }; };
// st '' 모름 · 'no' 이 브라우저에서는 안 됨 · 'need' 아직 안 받음 · 'have' 받아 둠 · 'load' 받는 중 · 'boot' 켜는 중 · 'ok' · 'bad' 실패(err). at 마지막으로 쓴 때, miss 받을 크기
const EAR = { files: [...(KIT_SRC.models || []), ownFile('vad', 'vad.bin'), ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')], st: '', got: 0, all: 0, miss: 0, err: '', ms: 0, p: null, w: null, on: null, hear: null, at: 0, want: false };
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
// 쓸 수 있는 브라우저인지. 파일 판은 키를 지키는 규칙(CSP)을 풀지 않으려고 뺐다
const ownCan = () => !!KIT_SRC.ear && SIMD && !!(window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const earHere = () => ownCan() && !store.earDied && ['have', 'boot', 'ok'].includes(EAR.st);      // 받아 두어 바로 들을 수 있는지
const ownReady = () => store.settings.eng !== 'web' && earHere();
const earBusy = () => store.settings.eng !== 'web' && EAR.st === 'load' && EAR.all > 0;      // 받는 중인지
const mb = n => Math.max(1, Math.round(n / 1e6)), kitPct = () => (EAR.all ? Math.min(99, Math.floor(EAR.got / EAR.all * 100)) : 0);
const kitWord = () => (EAR.st === 'load' && EAR.all ? `우리말 인식기를 받는 중 ${kitPct()}%` : EAR.st === 'load' || EAR.st === 'boot' ? '우리말 인식기를 켜는 중' : '');

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('maum-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장소')); }); };
// 다른 앱의 창고: 있을 때만 열어 읽는다(없는데 열면 빈 창고가 생겨 그 앱을 헷갈리게 한다)
const OLD_KDB = ['interp-asr', 'kouyi-asr', 'gwi-teugi-asr', 'nihongo-asr'], oldP = {};
const oldKdb = name => oldP[name] || (oldP[name] = (async () => {
  try {
    if (!indexedDB.databases || !(await indexedDB.databases()).some(d => d.name === name)) return null;
    const db = await new Promise((ok, no) => { const q = indexedDB.open(name); q.onupgradeneeded = () => q.transaction.abort(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    db.onversionchange = () => { db.close(); delete oldP[name]; };
    return db.objectStoreNames.contains('f') ? db : null;
  } catch (e) { return null; }
})());
const oldOne = async (name, f) => { const db = await oldKdb(name); if (!db) return null; return new Promise(ok => { try { const t = db.transaction('f', 'readonly'), q = f(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
const oldKeys = async () => (await Promise.all(OLD_KDB.map(n => oldOne(n, s => s.getAllKeys())))).flatMap(x => x || []);
const oldGet = async key => { for (const n of OLD_KDB) { const x = await oldOne(n, s => s.get(key)); if (x) return x; } return null; };
const pieces = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; paintKit(); }, 200); };
const kitKeys = async () => { let mine = []; try { mine = await kdbDo('readonly', s => s.getAllKeys()); } catch (e) { mine = []; } return new Set([...mine, ...(await oldKeys())]); };      // 저장소를 못 쓰는 창
const missOf = keys => { for (const f of EAR.files) f.miss = pieces(f).reduce((a, p) => a + (keys.has(p.key) ? 0 : p.b - p.a), 0); return EAR.files.reduce((a, f) => a + f.miss, 0); };
async function kitCheck() {                             // 무엇을 받아 두었는지
  if (!ownCan()) { EAR.st = 'no'; return; }
  EAR.miss = missOf(await kitKeys());
  if (!['load', 'boot', 'ok'].includes(EAR.st)) EAR.st = EAR.miss ? 'need' : 'have';
  paintKit();
}
const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytesOf = async x => new Uint8Array(x instanceof Blob ? await x.arrayBuffer() : x);
// 압축 풀기: Response.blob() 은 디스크를 써서 저장 공간이 없거나 막힌 브라우저에서 실패한다. 기억 자리에서 바로 푼다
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
  for (const p of all) { let b = null; try { const x = await kdbDo('readonly', s => s.get(p.key)); b = x ? await bytesOf(x) : null; } catch (e) { b = null; } if (!b) try { const x = await oldGet(p.key); b = x ? await bytesOf(x) : null; } catch (e) { b = null; } if (b && b.length === p.b - p.a) u.set(b, p.a); else todo.push(p); }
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
function kitWorker() {
  if (EAR.w) return EAR.w;
  const u = URL.createObjectURL(new Blob([KIT_SRC.ear], { type: 'text/javascript' })), w = EAR.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const tell = m => { if (EAR.w !== w) return; if (EAR.on) EAR.on(m); if (EAR.hear) EAR.hear(m); };
  w.onmessage = e => tell(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); tell({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop() { if (EAR.w) { EAR.w.terminate(); EAR.w = null; } if (EAR.st === 'ok') EAR.st = 'have'; }
// 켜는 도중에 화면이 통째로 죽었는지(기억 자리가 모자란 기기): 켜기 전에 적어 두고 켜지면 지운다. 스스로 화면을 벗어난 것은 치지 않는다
function kitMark(on) { if (on) store.earBoot = 1; else delete store.earBoot; save(); }
if (store.earBoot) { store.earDied = 1; delete store.earBoot; save(); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store.earBoot) kitMark(false); });
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다: 쓸 수 있으면 true
function kitLoad() {
  EAR.at = Date.now();
  if (EAR.st === 'ok') return Promise.resolve(true);
  if (EAR.p) return EAR.p;
  if (!ownCan()) { EAR.st = 'no'; return Promise.resolve(false); }
  Object.assign(EAR, { st: EAR.st === 'have' ? 'boot' : 'load', err: '', got: 0, all: 0 });
  kitPaint();
  return EAR.p = (async () => {
    try {
      const buf = {};
      EAR.all = missOf(await kitKeys());
      EAR.st = EAR.all ? 'load' : 'boot';
      kitPaint();
      if (EAR.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of EAR.files) buf[f.id] = await kitFile(f, n => { EAR.got += n; kitPaint(); });
      EAR.st = 'boot'; EAR.miss = 0; for (const f of EAR.files) f.miss = 0; kitPaint();
      if (document.visibilityState === 'visible') kitMark(true);
      await new Promise((ok, no) => {
        const w = kitWorker(), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 120000);
        EAR.on = m => { if (m.ready || m.fail) { clearTimeout(t); EAR.on = null; if (m.ready) { EAR.ms = m.ms; ok(); } else no(new Error(m.fail)); } };
        w.postMessage({ kit: Object.assign({ lang: 'ko' }, buf) }, Object.values(buf));
      });
      kitMark(false);
      EAR.st = 'ok'; EAR.want = false;
    } catch (e) {
      const boot = EAR.st === 'boot';
      EAR.st = 'bad'; EAR.err = String((e && e.message) || e); EAR.on = null; kitMark(false);
      if (EAR.w) { EAR.w.terminate(); EAR.w = null; }
      if (boot) kitVerify();
    }
    EAR.p = null; kitPaint();
    return EAR.st === 'ok';
  })();
}
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify() {
  for (const f of EAR.files) try {
    const u = new Uint8Array(f.dl); let ok = true;
    for (const p of pieces(f)) { const x = await kdbDo('readonly', s => s.get(p.key)), b = x ? await bytesOf(x) : null; if (!b || b.length !== p.b - p.a) { ok = false; break; } u.set(b, p.a); }
    const v = ok && u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
    if (ok && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) await kitForget(f);
  } catch (e) { /* 무시 */ }
}
// 이 앱이 받아 둔 것만 지운다
async function kitErase() { quitMic(); kitDrop(); EAR.st = ''; EAR.want = false; for (const f of EAR.files) await kitForget(f); delete store.earDied; save(); await kitCheck(); }

// ── 언제 받고 언제 켜나 ──
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
// 받기: 화면이 꺼지면 받기가 멎으므로 받는 동안은 켜 둔다. 끊기면 인터넷이 이어지거나 화면으로 돌아왔을 때 저절로 잇는다
async function kitGet() {
  store.settings.eng = 'own'; delete store.earDied; save();
  if (EAR.st === 'bad') EAR.st = EAR.miss ? 'need' : 'have';
  const had = !EAR.miss, awake = lockWant;
  EAR.want = true;
  keepAwake();
  const ok = await kitLoad();
  if (!awake && !MIC.h && !store.quiet) letSleep();
  if (ok) { if (!had) toast('준비됐어요. 이제 ‘상대 말 듣기’를 누르면 이 기기 안에서 들어요. 소리는 밖으로 나가지 않아요.', 6000); } else if (/공간/.test(EAR.err)) EAR.want = false;
  kitRest();
  return ok;
}
function kitAgain() { if (EAR.want && !EAR.p && EAR.st === 'bad' && !netOff() && !cellNow() && document.visibilityState === 'visible') kitGet(); }
// 받아 두었으면 말을 고를 때 미리 켜 둔다: ‘상대 말 듣기’를 누르면 바로 알아듣는다. 10분 동안 쓰지 않거나 화면을 3분 넘게 벗어나 있으면 기억 자리를 비운다(받아 둔 파일은 그대로)
function kitWarm() { if (store.settings.eng === 'own' && ownReady() && EAR.st === 'have' && document.visibilityState === 'visible') kitLoad(); kitRest(); }
let restT = 0;
function kitRest(ms = 600000) { clearTimeout(restT); restT = setTimeout(() => { if (OWN.size || MIC.h) { kitRest(ms); return; } kitDrop(); }, ms); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { kitAgain(); kitRest(); } else kitRest(180000); });
for (const ev of ['online', 'offline']) window.addEventListener(ev, () => { kitAgain(); });
