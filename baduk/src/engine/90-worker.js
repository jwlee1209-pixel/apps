// ───────────────────────── AI 작업자(worker) ─────────────────────────
// 화면과 따로 도는 작업자에서 AI 를 찾는다. 받는 것: { id, cmd: move|hint|estimate|dead|review, st, opt } 또는 { cmd: 'stop', id }.
// 보내는 것: { id, type: progress|item|done|error, … }. 찾기 사이사이 MessageChannel 로 한 번씩 쉬어 ‘그만’을 받는다.
const AI_CMDS = { move: aiMove, hint: aiHint, estimate: aiEstimate, dead: aiDead, review: aiReview };
const stopped = new Set();
const tick = (() => {
  const ch = new MessageChannel(), q = [];
  ch.port1.onmessage = () => { const r = q.shift(); if (r) r(); };
  return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
})();
self.onmessage = async e => {
  const m = e.data || {};
  if (m.cmd === 'stop') { stopped.add(m.id); return; }
  const fn = AI_CMDS[m.cmd];
  if (!fn) { self.postMessage({ id: m.id, type: 'error', message: 'unknown ' + m.cmd }); return; }
  const hooks = {
    yieldFn: tick,
    shouldStop: () => stopped.has(m.id),
    onProgress: s => self.postMessage({ id: m.id, type: 'progress', playouts: s.playouts, top: topMoves(s, 3), wr: s.winrate() }),
    onItem: it => self.postMessage({ id: m.id, type: 'item', item: it }),
  };
  try {
    const r = await fn(m.st, m.opt || {}, hooks);
    self.postMessage({ id: m.id, type: 'done', result: r, stopped: stopped.has(m.id) });
  } catch (err) {
    self.postMessage({ id: m.id, type: 'error', message: String((err && err.message) || err) });
  }
  stopped.delete(m.id);
};
