// ───────────────────────── AI 부르기 ─────────────────────────
// 작업자(Worker — 같은 엔진 소스를 Blob 으로)에서 찾고, 작업자를 못 쓰면(막힌 곳) 화면에서 조금씩 나누어 찾는다.
// run(cmd, st, opt, { onProgress, onItem }) → { id, done(Promise) }, stop(id)
class AIClient {
  constructor() {
    this.seq = 0; this.jobs = new Map(); this.w = null; this.broken = false;
    try {
      if (typeof ENGINE_SRC === 'string' && typeof Worker !== 'undefined') {
        this.w = new Worker(URL.createObjectURL(new Blob([ENGINE_SRC], { type: 'text/javascript' })));
        this.w.onmessage = e => this.onMsg(e.data);
        this.w.onerror = () => this.toLocal();
      }
    } catch (e) { this.w = null; }
  }
  // 작업자가 쓰러지면 남은 일을 화면에서
  toLocal() {
    if (this.broken) return;
    this.broken = true;
    try { this.w && this.w.terminate(); } catch (e) { /* 무시 */ }
    this.w = null;
    for (const [id, j] of this.jobs) if (!j.localRun) this.local(id);
  }
  run(cmd, st, opt = {}, hooks = {}) {
    const id = ++this.seq;
    let resolve, reject;
    const done = new Promise((a, b) => { resolve = a; reject = b; });
    this.jobs.set(id, { cmd, st, opt, hooks, resolve, reject, stopped: false });
    if (this.w) this.w.postMessage({ id, cmd, st, opt });
    else this.local(id);
    return { id, done };
  }
  stop(id) {
    const j = this.jobs.get(id);
    if (!j) return;
    j.stopped = true;
    if (this.w && !j.localRun) this.w.postMessage({ cmd: 'stop', id });
  }
  stopAll() { for (const id of this.jobs.keys()) this.stop(id); }
  onMsg(m) {
    const j = this.jobs.get(m.id);
    if (!j) return;
    if (m.type === 'progress') { if (j.hooks.onProgress) j.hooks.onProgress(m); return; }
    if (m.type === 'item') { if (j.hooks.onItem) j.hooks.onItem(m.item); return; }
    this.jobs.delete(m.id);
    if (m.type === 'done') j.resolve(Object.assign(m.result || {}, { stopped: j.stopped || m.stopped }));
    else j.reject(new Error(m.message || 'AI 오류'));
  }
  async local(id) {
    const j = this.jobs.get(id);
    if (!j) return;
    j.localRun = true;
    const fn = { move: aiMove, hint: aiHint, estimate: aiEstimate, dead: aiDead, review: aiReview }[j.cmd];
    const hooks = {
      yieldFn: () => new Promise(r => setTimeout(r, 0)),
      shouldStop: () => j.stopped,
      onProgress: s2 => j.hooks.onProgress && j.hooks.onProgress({ playouts: s2.playouts, top: topMoves(s2, 3), wr: s2.winrate() }),
      onItem: it => j.hooks.onItem && j.hooks.onItem(it),
    };
    try { const r = await fn(j.st, j.opt, hooks); this.jobs.delete(id); j.resolve(Object.assign(r, { stopped: j.stopped })); }
    catch (e) { this.jobs.delete(id); j.reject(e); }
  }
}
let ai = null;
const getAI = () => (ai = ai || new AIClient());
