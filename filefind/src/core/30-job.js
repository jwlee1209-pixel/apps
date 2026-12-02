// 파일 읽어 찾기(작업자와, 작업자를 못 띄울 때의 화면 쪽이 함께 쓴다)
// 읽은 글은 크기 한도 안에서 기억해 두었다가(가장 오래 안 쓴 것부터 버림) 다음 찾기에 다시 쓴다.
// 기억하는 열쇠에 파일 크기·고친 때가 들어 있어, 파일이 바뀌면 새로 읽는다.
const TEXT_CACHE = new Map();
let textCacheSize = 0, textCacheMax = 64e6;

function cacheGet(key) {
  const v = TEXT_CACHE.get(key);
  if (v) { TEXT_CACHE.delete(key); TEXT_CACHE.set(key, v); }
  return v;
}
function cachePut(key, v) {
  const sz = v.text ? v.text.length : 64;
  if (sz > textCacheMax / 3) return;
  const old = TEXT_CACHE.get(key);
  if (old) { TEXT_CACHE.delete(key); textCacheSize -= old.text ? old.text.length : 64; }
  TEXT_CACHE.set(key, v);
  textCacheSize += sz;
  while (textCacheSize > textCacheMax && TEXT_CACHE.size) {
    const [k, o] = TEXT_CACHE.entries().next().value;
    TEXT_CACHE.delete(k);
    textCacheSize -= o.text ? o.text.length : 64;
  }
}
function cacheClear() { TEXT_CACHE.clear(); textCacheSize = 0; }

// job: { id, key(경로|크기|고친 때), name, file(File) }
async function readText(job, fallback) {
  const key = job.key + '|' + (fallback || '');
  const hit = cacheGet(key);
  if (hit) return hit;
  const f = job.file;
  let v = null;
  if (f.size > 65536) {   // 큰 파일은 앞부분만 먼저 보고 바이너리면 다 읽지 않는다
    const head = new Uint8Array(await f.slice(0, SNIFF).arrayBuffer());
    if (sniffBytes(head) === 'binary') v = { binary: true };
  }
  if (!v) v = decodeBytes(new Uint8Array(await f.arrayBuffer()), fallback);
  cachePut(key, v);
  return v;
}

// o: { scope: 'both'|'content', ctx, maxRows, fallback }
// → { id, ok, enc, count, nr(이름 강조), rows, more } | { id, enc }(맞지 않음) | { id, skip: 'binary'|'stale'|'error', msg }
async function searchOne(job, M, o) {
  try {
    const hn = o.scope === 'both' ? scanName(job.name, M) : null;
    const v = await readText(job, o.fallback);
    if (v.binary) return { id: job.id, skip: 'binary' };
    const st = scanText(v.text, M);
    if (!judge(M, hn && hn.hit, st.hit)) return { id: job.id, enc: v.enc };
    const b = st.count ? buildRows(v.text, st.pos, o.ctx, o.maxRows) : { rows: [], more: 0 };
    return { id: job.id, ok: true, enc: v.enc, count: st.count, nr: hn && hn.r.length ? hn.r : null, rows: b.rows, more: b.more };
  } catch (err) {
    const nm = err && err.name;
    return { id: job.id, skip: nm === 'NotReadableError' || nm === 'NotFoundError' ? 'stale' : 'error', msg: String(err && err.message || err) };
  }
}

// 일감 여럿을 넷씩 함께 읽으며 찾고, 결과는 모아서(50개 또는 0.1초마다) emit 으로
async function runJobs(jobs, M, o, live, emit) {
  const out = [];
  let next = 0, last = Date.now();
  const flush = () => { if (out.length) emit(out.splice(0)); last = Date.now(); };
  const lane = async () => {
    while (next < jobs.length && live()) {
      const job = jobs[next++];
      const r = await searchOne(job, M, o);
      if (!live()) return;
      out.push(r);
      if (out.length >= 50 || Date.now() - last > 100) flush();
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()]);
  if (live()) flush();
}
