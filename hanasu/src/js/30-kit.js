// ───────────────────────── 앱 안 인식기: 받기·켜기(나란히 일본어의 53-kit.js 를 옮겨 와 고침) ─────────────────────────
// 소리가 밖으로 나가지 않고, 휴대폰의 일본어 음성 자료도 크롬도 필요 없다
//  · 처음 한 번 받아 이 브라우저의 창고(IndexedDB ‘nihongo-asr’)에 둔다. 나란히 일본어와 같은 창고라 어느 앱에서 받든 한 번만 받는다
//  · 함께 쓰는 창고라서: 모르는 열쇠(그 앱의 번역기 등)는 절대 지우지 않는다. ‘받아 둔 것 지우기’도 인식기 파일의 열쇠만 지운다
//  · 큰 파일은 8MB씩 셋이 나누어 받고 토막마다 저장한다 → 끊기거나 앱을 닫아도 받은 데서 잇는다. 다 받은 뒤 지문(sha256)이 맞아야 쓴다
const KIT_SRC = '@KIT@';                                // build.js 가 채운다: { say 일꾼 코드, pcm 소리 받는 토막, models 모형 파일들, files asr/ 폴더 파일의 크기·지문 }
const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/hanasu/', PIECE = 8388608;
const ownFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: [(/^https?:$/.test(location.protocol) ? '' : WEB_URL) + 'asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/hanasu/asr/' + f] }; };
// st '' 아직 모름 · 'no' 이 브라우저에서는 못 씀 · 'need' 받아야 함 · 'load' 받는 중 · 'have' 받아 둠 · 'boot' 켜는 중 · 'ok' 켜짐 · 'bad' 켜지 못함
const KIT = { st: '', got: 0, all: 0, miss: 0, err: '', ms: 0, p: null, w: null, on: null, hear: null, files: [...(KIT_SRC.models || []), ownFile('vad', 'vad.bin'), ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')] };
const AC = window.AudioContext || window.webkitAudioContext;
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
const ownCan = () => SIMD && !!(KIT_SRC.say && window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const ownOk = () => ownCan() && KIT.st !== 'bad' && !store.kitDied;
const mb = n => Math.round(n / 1e6), kitPct = () => (KIT.all ? Math.min(99, Math.floor(KIT.got / KIT.all * 100)) : 0);
// 휴대폰 데이터로 이어져 있는지(안드로이드 크롬만 알려 준다)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('nihongo-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장하지 못함')); }); };
const pieces = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
const kitWatch = new Set();
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; for (const f of [...kitWatch]) f(); }, 200); };
const kitKeys = async () => { try { return new Set(await kdbDo('readonly', s => s.getAllKeys())); } catch (e) { return new Set(); } };
const kitMiss = keys => KIT.files.reduce((n, f) => n + pieces(f).reduce((a, p) => a + (keys.has(p.key) ? 0 : p.b - p.a), 0), 0);
async function kitCheck() {                             // 무엇을 받아 두었는지
  if (!ownCan()) KIT.st = 'no'; else { KIT.miss = kitMiss(await kitKeys()); if (!['load', 'boot', 'ok'].includes(KIT.st)) KIT.st = KIT.miss ? 'need' : 'have'; }
  kitPaint();
}
const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytesOf = async x => new Uint8Array(x instanceof Blob ? await x.arrayBuffer() : x);
// 압축 풀기: 디스크를 쓰는 Response.blob() 은 저장 공간이 막힌 브라우저에서 실패한다 → 기억 자리에서 바로 푼다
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
async function kitFile(f, keep) {
  const u = new Uint8Array(f.dl), all = pieces(f), todo = [];
  for (const p of all) { let b = null; try { const x = await kdbDo('readonly', s => s.get(p.key)); b = x ? await bytesOf(x) : null; } catch (e) { b = null; } if (b && b.length === p.b - p.a) u.set(b, p.a); else todo.push(p); }
  const fresh = todo.length;
  let bad = null;
  const one = async () => { while (todo.length && !bad) { const p = todo.shift(); try { await pullPiece(f, p, all.length > 1, u, keep); const v = u.slice(p.a, p.b); await kdbDo('readwrite', s => s.put(new Blob([v]), p.key)).catch(() => kdbDo('readwrite', s => s.put(v.buffer, p.key))).catch(() => {}); } catch (e) { bad = bad || e; } } };
  await Promise.all([one(), one(), one()]);
  if (bad) throw bad;
  const v = u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
  if (fresh && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) { await kitForget(f); throw new Error(`${f.at[0].replace(/[?].*/, '').split('/').pop()}: 받은 것이 상했음`); }
  return v.buffer;
}
const kitForget = f => kdbDo('readwrite', s => { for (const p of pieces(f)) s.delete(p.key); }).catch(() => {});
function kitWorker() {
  if (KIT.w) return KIT.w;
  const u = URL.createObjectURL(new Blob([KIT_SRC.say], { type: 'text/javascript' })), w = KIT.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const put = m => { if (KIT.w !== w) return; if (KIT.on) KIT.on(m); if (KIT.hear) KIT.hear(m); };
  w.onmessage = e => put(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); put({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop() { if (KIT.w) { KIT.w.terminate(); KIT.w = null; } if (KIT.st === 'ok') KIT.st = 'have'; }
// 켜는 도중에 화면이 통째로 죽었는지(기억 자리가 모자란 기기): 켜기 전에 적어 두고 켜지면 지운다. 스스로 화면을 벗어난 것은 치지 않는다
const kitMark = on => { if (on) store.kitBoot = 1; else delete store.kitBoot; save(); };
if (store.kitBoot) { store.kitDied = 1; kitMark(false); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store.kitBoot) kitMark(false); });
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다 → 쓸 수 있으면 true
function kitLoad() {
  if (KIT.st === 'ok') return Promise.resolve(true);
  if (KIT.p) return KIT.p;
  if (!ownCan()) { KIT.st = 'no'; return Promise.resolve(false); }
  Object.assign(KIT, { st: 'load', err: '', got: 0, all: 0 });
  return KIT.p = (async () => {
    try {
      const buf = {}; KIT.all = kitMiss(await kitKeys());
      if (!KIT.all) KIT.st = 'boot';
      kitPaint();
      if (KIT.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of KIT.files) buf[f.id] = await kitFile(f, n => { KIT.got += n; kitPaint(); });
      KIT.st = 'boot'; KIT.miss = 0; kitPaint();
      if (document.visibilityState === 'visible') kitMark(true);
      await new Promise((ok, no) => {
        const w = kitWorker(), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 120000);
        KIT.on = m => { if (m.ready || m.fail) { clearTimeout(t); KIT.on = null; if (m.ready) { KIT.ms = m.ms; ok(); } else no(new Error(m.fail)); } };
        w.postMessage({ kit: buf }, Object.values(buf));
      });
      kitMark(false);
      KIT.st = 'ok';
    } catch (e) {
      const boot = KIT.st === 'boot';
      KIT.st = 'bad'; KIT.err = String((e && e.message) || e); KIT.on = null; kitMark(false);
      if (KIT.w) { KIT.w.terminate(); KIT.w = null; }
      if (boot) kitVerify();
    }
    KIT.p = null; kitPaint(); kitRest();
    return KIT.st === 'ok';
  })();
}
// 켜지 못했으면 받아 둔 것이 상했는지 보고, 상한 것은 지워 다음에 다시 받는다
async function kitVerify() {
  for (const f of KIT.files) try {
    const u = new Uint8Array(f.dl); let ok = true;
    for (const p of pieces(f)) { const x = await kdbDo('readonly', s => s.get(p.key)), b = x ? await bytesOf(x) : null; if (!b || b.length !== p.b - p.a) { ok = false; break; } u.set(b, p.a); }
    const v = ok && u[0] === 0x1f && u[1] === 0x8b ? await gunzip(u) : u;
    if (ok && hexOf(await crypto.subtle.digest('SHA-256', v)) !== f.sha) await kitForget(f);
  } catch (e) { /* 무시 */ }
}
// 받아 둔 인식기 지우기: 이 앱이 쓰는 파일의 열쇠만(창고에 함께 있는 다른 파일은 그대로)
async function kitErase() {
  kitDrop(); KIT.st = ''; delete store.kitDied; save();
  for (const f of KIT.files) await kitForget(f);
  await kitCheck();
}
// 다시 해 보기: 켜지 못했던 자국을 지우고 처음부터
async function kitRetry() { delete store.kitDied; save(); KIT.st = ''; await kitCheck(); return kitLoad(); }
// 5분 동안 쓰지 않으면 일꾼을 거두어 기억 자리를 비운다(받은 파일은 그대로)
let restT = 0;
function kitRest() { clearTimeout(restT); restT = setTimeout(() => { if (EAR.cur || KIT.p) { kitRest(); return; } kitDrop(); kitPaint(); }, 300000); }
