// 작업자(Web Worker) 쪽: 화면이 보낸 일감을 찾고 결과를 돌려준다. 새 찾기가 오면(gen 이 바뀌면) 하던 것은 그만둔다
let curGen = 0;
self.onmessage = e => {
  const m = e.data;
  if (m.type === 'search') {
    curGen = Math.max(curGen, m.gen);
    const M = buildMatcher(m.spec);
    const live = () => curGen === m.gen;
    if (M.error || M.empty) { self.postMessage({ type: 'done', gen: m.gen, bid: m.bid }); return; }
    runJobs(m.jobs, M, m.opt, live, items => self.postMessage({ type: 'res', gen: m.gen, bid: m.bid, items }))
      .then(() => { if (live()) self.postMessage({ type: 'done', gen: m.gen, bid: m.bid }); });
  } else if (m.type === 'cancel') {
    curGen = Math.max(curGen, m.gen);
    self.postMessage({ type: 'idle', gen: m.gen });
  } else if (m.type === 'text') {
    readText(m.job, m.fallback).then(
      v => self.postMessage({ type: 'text', rid: m.rid, v }),
      err => self.postMessage({ type: 'text', rid: m.rid, err: String(err && err.message || err), stale: !!err && (err.name === 'NotReadableError' || err.name === 'NotFoundError') }));
  } else if (m.type === 'cfg') {
    textCacheMax = m.cacheMax;
  } else if (m.type === 'clear') {
    cacheClear();
  }
};
self.postMessage({ type: 'ready' });
