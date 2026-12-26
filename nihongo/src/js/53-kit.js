// ───────────────────────── 앱 안 인식기·번역기: 받기·켜기 ─────────────────────────
// 소리 → 일본어(인식기), 일본어 → 우리말(번역기)을 이 기기 안에서 돌린다. 소리가 밖으로 나가지 않고, 휴대폰의 일본어 음성 자료도 크롬도 필요 없다
//  · 처음 한 번 받아 이 브라우저(IndexedDB ‘nihongo-asr’)에 둔다. 모형은 허깅페이스의 정해진 판에서, 실행기는 웹 판의 asr/ 에서. 다 받은 뒤 지문(sha256)이 맞아야 쓴다
//  · 큰 파일은 8MB씩 셋이 나누어 받고 토막마다 저장한다 → 끊기거나 앱을 닫아도 받은 데서 잇는다
//  · 일꾼(Worker) 둘이 따로 돈다. 다 듣고 3분이 지나면 일꾼을 거두어 기억 자리를 비운다(받은 파일은 그대로)
const KIT_SRC = '@KIT@';                                // build.js 가 채운다: 일꾼 코드 { ear, mt, pcm }, asr/ 폴더 파일의 { n 크기, sha 지문 }
const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/nihongo/', HF = 'https://huggingface.co/', PIECE = 8388608;
const ownFile = (id, f) => { const x = (KIT_SRC.files || {})[f] || { n: 0, sha: '' }; return { id, dl: x.n, sha: x.sha || f, at: [(/^https?:$/.test(location.protocol) ? '' : WEB_URL) + 'asr/' + f + '?' + x.sha.slice(0, 8), 'https://raw.githubusercontent.com/jwlee1209-pixel/apps/claude/apps/docs/nihongo/asr/' + f] }; };
const reazonAt = f => [HF + 'reazon-research/reazonspeech-k2-v2/resolve/291488c8151be24d7da4bf7af26e533fad96e407/' + f, HF + 'csukuangfj/reazonspeech-k2-v2/resolve/7ebed8f70b8ef67f656aa08e3084e5885202d0e6/' + f];
const mozAt = f => [HF + 'marcosremar2/firefox-translations-ucast-onnx/resolve/d707691b639524258251741d551bce12d51701e6/' + f];
const KIT = {
  ear: { name: '인식기', st: '', got: 0, all: 0, miss: 0, err: '', p: null, w: null, on: null, hear: null, files: [
    { id: 'enc', dl: 154670139, sha: '2c7bd08a8a99f9ddd0d9e458456577b1f6279214e51426f114f9eced44c54e1d', at: reazonAt('encoder-epoch-99-avg-1.int8.onnx') },
    { id: 'dec', dl: 2959337, sha: '8f0bff94d38797b03b762634ed03211a8e303d06cc4603cdd0cf4199d6eb1485', at: reazonAt('decoder-epoch-99-avg-1.int8.onnx') },
    { id: 'join', dl: 2696970, sha: '49cc7ea1d3d35a40a27442db5e89996da64bf0e683a903dce76e99e57a12e4de', at: reazonAt('joiner-epoch-99-avg-1.int8.onnx') },
    { id: 'tok', dl: 45754, sha: '2c3ac659818a48a0c04010e0593bbc4d7c8a24a054340b01131499c05fd52def', at: reazonAt('tokens.txt') },
    ownFile('vad', 'vad.bin'), ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')] },
  ko: { name: '번역기', st: '', got: 0, all: 0, miss: 0, err: '', p: null, w: null, on: null, hear: null, files: [
    { id: 'je', dl: 36593790, sha: '8b776d8be4e8f8f566a885d8dcb2de6bcf234d550cea00060f027df9da5ec6bb', at: mozAt('ja-en/encoder_model.int8.onnx') },
    { id: 'jd', dl: 56645463, sha: '0583577979390a05cef9a66b1eb6d41403bd97bd99ca9cdd6984b2d3b1640f0a', at: mozAt('ja-en/decoder_model_merged.int8.onnx') },
    { id: 'js', dl: 1953273, sha: 'bbbd950c222ac52096c2d0118fb8b9091ff6d29463f5340bb3920fd3c282dd1a', at: mozAt('ja-en/source.tsv') },
    { id: 'jw', dl: 1321707, sha: '78111077a693c47561b0a8c66c2698cd238be09bacf2dfa6b2f1698845ae7f0d', at: mozAt('ja-en/vocab.json') },
    { id: 'jt', dl: 1321723, sha: 'd5da0a1f82da87296a63065da9ffbed979f4fcc2fea1a2fa62b7979ae43031e1', at: mozAt('ja-en/target_vocab.json') },
    { id: 'ke', dl: 23135745, sha: '2fafd012fdff22f0f07819a5c239331163fe21c8a03f16d4a91eeeb216a75e22', at: mozAt('en-ko/encoder_model.int8.onnx') },
    { id: 'kd', dl: 33146027, sha: '4bb731df158b4488c01418460d70621bfafdce7f92994e5346b2ce763ed11ec3', at: mozAt('en-ko/decoder_model_merged.int8.onnx') },
    { id: 'ks', dl: 923824, sha: 'd8d457f7f53c80fde5bf82075d6028cd04110467207e564e2b3334b9304d6aea', at: mozAt('en-ko/source.tsv') },
    { id: 'kw', dl: 605802, sha: 'edcc93bf3217dc3f25c8ec1a2b18b468e1424adc465c8507d4ec199eeb8e7f19', at: mozAt('en-ko/vocab.json') },
    { id: 'kt', dl: 629881, sha: '1faf8dbbb3775477d09890b6b87d8446cb764c8bfe2a02318960a92053cbdff9', at: mozAt('en-ko/target_vocab.json') },
    ownFile('ort', 'ort.mjs'), ownFile('wasm', 'ort.bin')] },
};
const AC = window.AudioContext || window.webkitAudioContext;
// 쓸 수 있는 브라우저인지(WASM SIMD·일꾼·AudioWorklet·압축 풀기·저장소)
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
const ownCan = () => SIMD && !!(KIT_SRC.ear && window.Worker && AC && window.AudioWorkletNode && window.DecompressionStream && window.indexedDB && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.crypto && crypto.subtle);
const ownOk = () => ownCan() && KIT.ear.st !== 'bad' && !(store.kitDied && store.kitDied.ear);     // 앱 안 인식기를 쓸 수 있는지
const mb = n => Math.round(n / 1e6), kitPct = K => (K.all ? Math.min(99, Math.floor(K.got / K.all * 100)) : 0);
const kitText = K => (K.st === 'load' ? (K.all ? `${K.name}를 받는 중 ${kitPct(K)}%` : `${K.name}를 여는 중`) : K.st === 'boot' || K.st === 'have' ? `${K.name}를 켜는 중` : '');
// 휴대폰 데이터로 이어져 있는지(안드로이드 크롬만 알려 준다)
const cellNow = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
const CELL = { ok: false };                             // 휴대폰 데이터로 받아도 된다고 했는지(이번만)

let kdbP = null;
const kdb = () => kdbP || (kdbP = new Promise((ok, no) => { const q = indexedDB.open('nihongo-asr', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(e => { kdbP = null; throw e; }));
const kdbDo = async (mode, f) => { const db = await kdb(); return new Promise((ok, no) => { const t = db.transaction('f', mode), q = f(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장하지 못함')); }); };
const pieces = f => Array.from({ length: Math.ceil(f.dl / PIECE) || 1 }, (_, i) => ({ key: `${f.sha}:${i}`, a: i * PIECE, b: Math.min(f.dl, (i + 1) * PIECE) }));
const kitWatch = new Set();
let kitT = 0;
const kitPaint = () => { if (!kitT) kitT = setTimeout(() => { kitT = 0; for (const f of [...kitWatch]) f(); }, 200); };
async function kitCheck() {                             // 무엇을 받아 두었는지
  let keys = new Set();
  try {
    if (ownCan()) keys = new Set(await kdbDo('readonly', s => s.getAllKeys()));
    const live = new Set(Object.values(KIT).flatMap(K => K.files.flatMap(f => pieces(f).map(p => p.key)))), old = [...keys].filter(k => !live.has(k));
    if (old.length) await kdbDo('readwrite', s => { for (const k of old) s.delete(k); });      // 앞 판에서 쓰던 파일
  } catch (e) { /* 저장소를 못 쓰는 창: 들을 때마다 받는다 */ }
  for (const K of Object.values(KIT)) {
    K.miss = K.files.reduce((n, f) => n + pieces(f).reduce((a, p) => a + (keys.has(p.key) ? 0 : p.b - p.a), 0), 0);
    if (!ownCan()) K.st = 'no'; else if (!['load', 'boot', 'ok'].includes(K.st)) K.st = K.miss ? 'need' : 'have';
  }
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
// 파일 하나를 모은다: 받아 둔 토막은 저장소에서, 없는 토막은 셋이 나누어 받는다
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
function kitWorker(k) {
  const K = KIT[k];
  if (K.w) return K.w;
  const u = URL.createObjectURL(new Blob([k === 'ear' ? KIT_SRC.ear : KIT_SRC.mt], { type: 'text/javascript' })), w = K.w = new Worker(u);
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  const put = m => { if (K.w !== w) return; if (K.on) K.on(m); if (K.hear) K.hear(m); };
  w.onmessage = e => put(e.data);
  w.onerror = e => { if (e.preventDefault) e.preventDefault(); put({ fail: e.message || '일꾼을 켜지 못함' }); };
  return w;
}
function kitDrop(k) { const K = KIT[k]; if (K.w) { K.w.terminate(); K.w = null; } if (K.st === 'ok') K.st = 'have'; }
// 켜는 도중에 화면이 통째로 죽었는지(기억 자리가 모자란 기기): 켜기 전에 적어 두고 켜지면 지운다. 스스로 화면을 벗어난 것은 치지 않는다
const kitMark = k => { if (k) store.kitBoot = k; else delete store.kitBoot; save(); };
if (store.kitBoot) { store.kitDied = Object.assign({}, store.kitDied, { [store.kitBoot]: 1 }); kitMark(''); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store.kitBoot) kitMark(''); });
// 받아서(받아 둔 것은 그대로) 일꾼에게 싣는다 → 쓸 수 있으면 true
function kitLoad(k) {
  const K = KIT[k];
  if (K.st === 'ok') return Promise.resolve(true);
  if (K.p) return K.p;
  if (!ownCan()) { K.st = 'no'; return Promise.resolve(false); }
  const keys = async () => { try { return new Set(await kdbDo('readonly', s => s.getAllKeys())); } catch (e) { return new Set(); } };
  Object.assign(K, { st: 'load', err: '', got: 0, all: 0 });
  return K.p = (async () => {
    try {
      const had = await keys(), buf = {};
      K.all = K.files.reduce((n, f) => n + pieces(f).reduce((a, p) => a + (had.has(p.key) ? 0 : p.b - p.a), 0), 0);
      kitPaint();
      if (K.all && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const f of K.files) buf[f.id] = await kitFile(f, n => { K.got += n; kitPaint(); });
      K.st = 'boot'; K.miss = 0; kitPaint();
      if (document.visibilityState === 'visible') kitMark(k);
      await new Promise((ok, no) => {
        const w = kitWorker(k), t = setTimeout(() => no(new Error('켜는 데 너무 오래 걸림')), 120000);
        K.on = m => { if (m.ready || m.fail) { clearTimeout(t); K.on = null; if (m.ready) { K.ms = m.ms; ok(); } else no(new Error(m.fail)); } };
        w.postMessage({ kit: buf }, Object.values(buf));
      });
      kitMark('');
      K.st = 'ok';
    } catch (e) {
      const boot = K.st === 'boot';
      K.st = 'bad'; K.err = String((e && e.message) || e); K.on = null; kitMark('');
      if (K.w) { K.w.terminate(); K.w = null; }
      if (boot) kitVerify(K);
    }
    K.p = null; kitPaint();
    if (k === 'ko') { if (K.st === 'ok' && LV.on && wantKo()) sendKo(LV.T, noKo(LV.T)); pumpKo(); }      // 그동안 옮기지 못한 줄까지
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
async function kitErase() {
  for (const k in KIT) { kitDrop(k); KIT[k].st = ''; }
  delete store.kitDied; save();
  try { await kdbDo('readwrite', s => s.clear()); } catch (e) { /* 무시 */ }
  await kitCheck();
}
// 받아 두었으면 화면을 열 때 미리 켜 둔다 → ‘듣기 시작’을 누르면 바로 알아듣는다
async function kitWarm() {
  if (!$('#live') || hearEng() !== 'own' || KIT.ear.st !== 'have') return;
  kitRest();
  if (await kitLoad('ear') && wantOwnKo() && KIT.ko.st === 'have') kitLoad('ko');
}
let restT = 0;
function kitRest() { clearTimeout(restT); restT = setTimeout(() => { if (LV.on) return; for (const k in KIT) if (!KIT[k].p) kitDrop(k); kitPaint(); }, 180000); }

// ── 우리말로 한 번 ── 일꾼이 죽거나 멎으면 다시 켜 보고, 세 번째면 그만 쓴다(다른 번역으로)
const MTQ = { m: new Map(), id: 0, ms: 0, bad: 0 };
function mtAsk(t) {
  const w = kitWorker('ko'), id = ++MTQ.id;
  KIT.ko.hear = m => { if (m.fail) { mtFell(m.fail); return; } const q = MTQ.m.get(m.id); if (q) { MTQ.m.delete(m.id); q.ok(m.k[0]); } };
  return new Promise((ok, no) => { MTQ.m.set(id, { ok, no }); w.postMessage({ id, t: [t] }); });
}
function mtFell(why) {
  const K = KIT.ko, qs = [...MTQ.m.values()];
  if (K.st !== 'ok') return;
  kitDrop('ko'); MTQ.m.clear();
  if (++MTQ.bad > 2) { K.st = 'bad'; K.err = String(why); kitPaint(); } else kitLoad('ko');
  for (const q of qs) q.no(new Error(why));
}
// draft 말하는 도중의 글
async function mtOwn(ja, draft) {
  const set = setKo(ja);
  if (set) return set;
  const t0 = Date.now(), k = await mtAsk(forMt(ja) + (draft && !/[。、！？]$/.test(ja) ? '…' : ''));
  MTQ.ms = MTQ.ms ? MTQ.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
  return tidyOwnKo(k, ja, draft);
}
