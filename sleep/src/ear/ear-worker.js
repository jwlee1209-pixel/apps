// 코골이 듣기 일꾼: 밤새 들어오는 소리에서 코 고는 소리와, 코골이가 10초 넘게 끊겼다가 다시 이어진 곳을 가려낸다. 소리는 이 기기 밖으로 나가지 않는다
//  소리 → 16kHz → 0.01초마다 크기와 멜 특징 → 방의 조용한 크기보다 커진 토막(소리 하나) → YAMNet 이 무슨 소리인지 점수를 매김 → 숨 쉬는 박자로 되풀이되면 코골이로 셈
//  · 토막 하나만 보고 코골이라고 하지 않는다: 1.5~12초 간격으로 셋 넘게 이어져야 센다(문 삐걱거림·기침·말소리를 거른다)
//  · 끊긴 곳: 고르게 골던 코골이(넷 넘게)가 10~90초 조용했다가 코골이로 돌아온 것. 돌아온 뒤 15초 안에 한 번 더 골아야 센다
//    조용한 동안 숨을 쉬었는지는 소리로 알 수 없다 → 무호흡의 수가 아니라 ‘끊겼다 이어진 수’로만 보인다. 이 약속을 깨지 말 것
//  · 앱이 소리를 틀어 주는 동안(mask)은 세지 않는다
//  받는 말  { kit: { ort, wasm, net } } 싣기 · { open: { rate, port, t, tell } } 듣기 시작(소리는 port 로, t 는 첫 분이 시작한 시각, tell 이면 소리마다 { ev } 도) · { mask: true|false } · { end: true } 끝
//  보내는 말 { ready, ms } · { fail } · { min: { i, sec, mask, lv, fl, sn, n, gp } } 1분마다(이틀 뒤가 아니라 3분 뒤에 굳은 값) · { gap: { t, d, up } } · { clip: { id, kind, t, d, sec, db, u8, drop } } · { over: { … } }
const RATE = 16000, WIN = 400, HOP = 160, NFFT = 512, MEL = 64, PATCH = 96, FMS = 10;      // YAMNet 의 특징과 같아야 한다(16kHz, 25ms 창, 10ms 마다, 멜 64칸 125~7500Hz)
const CLS = { talk: 0, breath: 36, wheeze: 37, snore: 38, gasp: 39, snort: 41, cough: 42, throat: 43, sneeze: 44 };      // AudioSet 갈래 번호(yamnet_class_map.csv)
// 고르는 기준. on·off 방의 조용한 크기보다 이만큼(dB) 커지면 소리의 시작·끝, drop 가장 컸던 데서 이만큼 작아져도 끝, rest 이만큼(틀) 조용해야 끝, max 이보다 긴 소리는 숨이 아니다
//  dip·rise 소리가 이만큼 작아졌다가 다시 이만큼 커지면 거기서 둘로 나눈다(들숨과 날숨이 붙어 이어질 때), room 방의 조용한 크기를 재는 칸 수(0.1초씩)
//  snore 코골이로 보는 점수, soft 이어지던 코골이 가운데에서는 이만큼이어도, back 끊겼다 돌아온 소리로 보는 점수(코골이·컥 하는 소리·헐떡임의 합), ioi 숨과 숨 사이(초), run 이만큼 이어져야 센다
const CUT = { on: 7, off: 4, drop: 20, dip: 8, rise: 6, rest: 20, min: 18, max: 600, room: 200, snore: 0.3, soft: 0.12, back: 0.2, ioi: [1.5, 12], run: 3, gap: [10, 90], pre: 4, again: 15, hold: 6 };
const LOUD = 0.1, GAIN = 300;      // 작은 소리는 이 크기(RMS)로 키워서 가린다, 이만큼까지만
const KEEP = 110;                  // 뒤로 되돌아볼 수 있는 소리(초)

const Spec = (() => {
  const win = new Float32Array(WIN), cos = new Float32Array(NFFT / 2), sin = new Float32Array(NFFT / 2), rev = new Uint16Array(NFFT);
  for (let i = 0; i < WIN; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN);
  for (let i = 0; i < NFFT / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / NFFT); sin[i] = Math.sin(2 * Math.PI * i / NFFT); }
  for (let i = 0, b = Math.log2(NFFT); i < NFFT; i++) { let r = 0; for (let k = 0; k < b; k++) r |= ((i >> k) & 1) << (b - 1 - k); rev[i] = r; }
  const mel = f => 1127 * Math.log(1 + f / 700), lo = mel(125), hi = mel(7500), d = (hi - lo) / (MEL + 1), banks = [];
  for (let b = 0; b < MEL; b++) {
    const l = lo + b * d, c = l + d, r = c + d, w = []; let first = 1;
    for (let i = 1; i <= NFFT / 2; i++) { const m = mel(RATE / NFFT * i), v = Math.max(0, Math.min((m - l) / d, (r - m) / d)); if (v > 0) { if (!w.length) first = i; w.push(v); } }
    banks.push([first, Float32Array.from(w)]);
  }
  const A = Math.ceil(80 / (RATE / NFFT)), B = Math.floor(4000 / (RATE / NFFT)), re = new Float32Array(NFFT), im = new Float32Array(NFFT), mag = new Float32Array(NFFT / 2 + 1);
  // 소리 x 의 o 부터 400개 → 멜 64칸(크기 그대로, 로그는 나중에)을 out[p…] 에, 80~4000Hz 의 힘을 돌려준다
  return (x, o, out, p) => {
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) re[rev[i]] = x[o + i] * win[i];
    for (let n = 2; n <= NFFT; n <<= 1) {
      const h = n >> 1, st = NFFT / n;
      for (let i = 0; i < NFFT; i += n) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    let e = 0;
    for (let i = 0; i <= NFFT / 2; i++) { const q = re[i] * re[i] + im[i] * im[i]; mag[i] = Math.sqrt(q); if (i >= A && i <= B) e += q; }
    for (let b = 0; b < MEL; b++) { const [f, w] = banks[b]; let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * mag[f + i]; out[p + b] = s; }
    return e / 38400;      // 이 띠만의 RMS²
  };
})();
// 다른 표본율(44.1·48kHz)로 온 소리를 16kHz 로: 창을 씌운 sinc 로 낮은 소리만 남기며 솎는다(나란히 일본어의 것과 같음)
function resampler(from) {
  if (from === RATE) return x => x;
  const step = from / RATE, cutf = Math.min(1, 1 / step) * 0.94, half = Math.ceil(12 * Math.max(1, step)), tab = new Map();
  const taps = f => { const q = Math.round(f * 256) / 256; let t = tab.get(q); if (!t) { t = new Float32Array(half * 2); let g = 0; for (let k = -half + 1; k <= half; k++) { const u = k - q, a = Math.PI * u * cutf; t[k + half - 1] = Math.abs(u) >= half ? 0 : (a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * u / half)); g += t[k + half - 1]; } for (let i = 0; i < t.length; i++) t[i] /= g; tab.set(q, t); } return t; };
  let buf = new Float32Array(half), pos = half;
  return x => {
    const b = new Float32Array(buf.length + x.length), out = new Float32Array(Math.ceil(x.length / step) + 2); b.set(buf); b.set(x, buf.length);
    let n = 0;
    for (; pos + half < b.length; pos += step) { const c = Math.floor(pos), t = taps(pos - c); let s = 0; for (let k = 0, i = c - half + 1; k < t.length; k++, i++) s += t[k] * b[i]; out[n++] = s; }
    const cutAt = Math.max(0, Math.floor(pos) - half); buf = b.slice(cutAt); pos -= cutAt;
    return out.subarray(0, n);
  };
}
// 소리 한 표본을 8비트로(μ-law). 화면 쪽의 unMu 와 짝
function toMu(v) { const s = v < 0 ? 0x80 : 0, a = Math.min(32635, Math.abs(v) * 32767) + 132; let e = 7; for (let m = 0x4000; e > 0 && !(a & m); m >>= 1) e--; return ~(s | e << 4 | (a >> e + 3) & 15) & 255; }
const db = x => 10 * Math.log10(x + 1e-12);
const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : -120; };

class Night {
  // judge(특징 n×96×64, n) → 점수 n×521(약속), out(보낼 말), t 시작 시각(ms)
  constructor(judge, out, t) {
    Object.assign(this, { judge, out, t0: t });
    this.x = new Float32Array(WIN + HOP * 64); this.xn = 0;                       // 아직 틀이 되지 못한 소리
    this.f = 0; this.ft = t; this.fa = 0;                                         // 지금 틀 번호, 틀 fa 의 시각이 ft
    this.R = 2048; this.mel = new Float32Array(this.R * MEL); this.pw = new Float32Array(this.R);      // 지난 20초의 특징과 힘
    this.ring = new Int16Array(RATE * KEEP); this.rn = 0;                          // 지난 소리
    this.lv = []; this.fl = -120; this.e = null; this.q = []; this.masked = false; this.busy = null;
    this.sn = []; this.last = null; this.chain = 0; this.held = []; this.wait = null;
    this.M = new Map(); this.sent = -1; this.gid = 0; this.clips = []; this.hour = new Map(); this.jobs = []; this.gaps = 0;
  }
  at(f) { return this.ft + (f - this.fa) * FMS; }                                  // 틀의 시각(ms)
  min(t) { const i = Math.max(0, Math.floor((t - this.t0) / 60000)); let m = this.M.get(i); if (!m) this.M.set(i, m = { i, sec: 0, mask: 0, L: [], sn: 0, n: 0, gp: 0 }); return m; }
  // 소리가 끊겼다 다시 들어옴(전화·다른 앱). 그 앞뒤를 이어진 것으로 보지 않는다
  skip(t) { this.shut(); this.cut(); this.xn = 0; this.fa = this.f; this.ft = t; }
  mask(on) { if (on === this.masked) return; this.shut(); if (on) this.cut(); this.masked = on; }
  push(x) {
    for (let i = 0; i < x.length; i++) this.ring[(this.rn + i) % this.ring.length] = Math.max(-32768, Math.min(32767, x[i] * 32767));
    this.rn += x.length;
    for (let i = 0; i < x.length;) {
      const n = Math.min(x.length - i, this.x.length - this.xn);
      this.x.set(x.subarray(i, i + n), this.xn); this.xn += n; i += n;
      let o = 0;
      for (; o + WIN <= this.xn; o += HOP) this.frame(o);
      this.x.copyWithin(0, o, this.xn); this.xn -= o;
    }
  }
  frame(o) {
    const f = this.f++, k = f % this.R, p = this.pw[k] = Spec(this.x, o, this.mel, k * MEL);
    if (f % 100 === 0) { const m = this.min(this.at(f)); if (this.masked) m.mask++; else m.sec++; }
    if (this.masked) return;
    let s = 0;
    for (let i = 0; i < 5; i++) s += this.pw[(f - i + this.R) % this.R];
    const L = db(s / 5);
    if (f % 10 === 0) { this.lv.push(L); if (this.lv.length > CUT.room) this.lv.shift(); if (this.lv.length === 20 || f % 100 === 0) { this.fl = pct(this.lv, 0.12); this.min(this.at(f)).L.push(this.fl); } }
    if (this.lv.length < 20) return;
    const e = this.e;
    if (!e) { if (L > this.fl + CUT.on) this.e = { a: f - 3, b: f, pk: L, at: f, fl: this.fl, q: 0, lo: L, lf: f }; return; }
    if (L > e.pk) { e.pk = L; e.at = f; }
    if (L < e.lo || e.at === f) { e.lo = L; e.lf = f; } else if (L > e.lo + CUT.rise && e.pk > e.lo + CUT.dip) { e.b = e.lf; this.shut(); this.e = { a: e.lf, b: f, pk: L, at: f, fl: this.fl, q: 0, lo: L, lf: f }; return; }
    if (L > Math.max(e.fl + CUT.off, e.pk - CUT.drop)) { e.b = f; e.q = 0; } else if (++e.q >= CUT.rest) this.shut();
    if (this.e && f - e.a > CUT.max) { e.long = true; this.shut(); this.fl = pct(this.lv.slice(-40), 0.25); this.lv = this.lv.slice(-40); }      // 쉬지 않고 이어지는 소리(선풍기를 켬): 방의 크기를 다시 잰다
  }
  shut() { const e = this.e; this.e = null; if (e && e.b - e.a >= CUT.min) this.q.push(e); }
  // 닫힌 소리들이 무엇인지 가린다. 뒤로 0.5초가 더 담겨야 하므로 조금 기다린다
  async work(all) {
    while (this.busy) await this.busy;
    let done; this.busy = new Promise(r => { done = r; });
    try {
      while (this.q.length && (all || this.f >= this.q[0].b + PATCH / 2 + 2)) {
        const e = this.q.shift();
        if (e.long || this.f - e.a > this.R - 8) { this.heard(e, null); continue; }
        const mid = Math.round((e.a + e.b) / 2), at = e.b - e.a > 60 ? [e.at, e.a + 30, e.b - 20] : [mid, mid + 24];
        const X = new Float32Array(at.length * PATCH * MEL);
        let top = 0;
        for (let i = e.a; i <= e.b; i++) top = Math.max(top, this.pw[(i + this.R) % this.R]);
        const g = Math.min(GAIN, LOUD / Math.sqrt(top + 1e-12));
        at.forEach((c, n) => { const s = Math.max(0, Math.min(this.f - PATCH, c - PATCH / 2)); for (let i = 0; i < PATCH; i++) { const k = (s + i) % this.R * MEL, o = (n * PATCH + i) * MEL; for (let j = 0; j < MEL; j++) X[o + j] = Math.log(this.mel[k + j] * g + 0.001); } });
        const y = await this.judge(X, at.length), V = y.length / at.length, S = {};
        for (const c in CLS) { S[c] = 0; for (let n = 0; n < at.length; n++) S[c] = Math.max(S[c], y[n * V + CLS[c]]); }
        this.heard(e, S);
      }
    } finally { this.busy = null; done(); }
    if (all) this.cut();
    this.tick(all);
  }
  heard(e, S) {
    e.S = S; e.t = this.at(e.a); e.up = e.pk - e.fl;
    if (this.spy) this.spy(e);
    if (!S) return;
    const p = this.last, gap = p ? (e.a - p.b) / 100 : 1e9, ioi = p ? (e.a - p.a) / 100 : 1e9, run = this.chain >= CUT.run;
    const back = p && this.chain >= CUT.pre && gap >= CUT.gap[0] && gap <= CUT.gap[1];
    const yes = S.snore >= CUT.snore || (run && ioi <= CUT.ioi[1] && S.snore >= CUT.soft && S.talk < 0.3) || (back && S.snore + S.snort + S.gasp >= CUT.back && S.talk < 0.3 && S.cough < 0.4);
    if (!yes) return;
    if (p && ioi < CUT.ioi[0]) { if (e.b > p.b) p.b = e.b; if (e.pk > p.pk) p.pk = e.pk; return; }      // 한 숨 안의 두 토막(들숨과 날숨)
    if (back) { this.wait = { a: p.b, b: e.a, t: this.at(p.b), d: gap, pk: e.pk, was: this.avg() }; this.credit(p, CUT.hold / 2); this.chain = 1; this.held = [e]; } else if (p && ioi <= CUT.ioi[1]) {
      if (this.wait && ioi <= CUT.again) this.paused(this.wait);
      this.wait = null;
      this.chain++;
      if (this.chain > CUT.run || this.kept) this.count(e); else { this.held.push(e); if (this.chain === CUT.run) { this.held.forEach(x => this.count(x)); this.held = []; } }
      if (p.on) this.credit(p, ioi);
    } else { if (p && p.on) this.credit(p, CUT.hold / 2); this.wait = null; this.chain = 1; this.held = [e]; this.kept = false; }
    this.last = e;
  }
  avg() { const a = this.sn.slice(-8); return a.length ? a.reduce((n, e) => n + e.pk, 0) / a.length : -120; }
  count(e) { if (e.on) return; e.on = true; const m = this.min(e.t); m.n++; this.sn.push(e); if (this.sn.length > 40) this.sn.shift(); this.loud(e); }
  credit(e, sec) { if (e.paid || !e.on) return; e.paid = true; this.min(e.t).sn += Math.min(sec, CUT.hold); }      // 다음 숨까지를 코 곤 시간으로
  paused(w) {
    this.gaps++; this.min(w.t).gp++; this.kept = true;                             // 돌아온 코골이는 셋을 기다리지 않고 센다
    this.held.forEach(x => this.count(x)); this.held = [];
    const up = Math.round(w.pk - w.was);
    this.out({ gap: { t: w.t, d: Math.round(w.d * 10) / 10, up } });
    const sec = Math.min(KEEP - 8, w.d + 12), id = ++this.gid, c = { id, kind: 'gap', d: w.d };
    let drop = 0;
    if (this.clips.length >= 8) { const s = this.clips.reduce((a, b) => (b.d < a.d ? b : a)); if (s.d + 2 > w.d) return; drop = s.id; this.clips.splice(this.clips.indexOf(s), 1); }
    this.clips.push(c);
    this.jobs.push({ f: w.b + 600, go: () => this.clip(c, w.a - 600, sec, w.t, drop) });
  }
  // 가장 크게 곤 소리를 한 시간에 하나씩 12초
  loud(e) {
    const h = Math.floor((e.t - this.t0) / 3600000), was = this.hour.get(h);
    if (e.up < 8 || was && (e.pk < was.pk + 3 || e.a - was.f < 6000)) return;
    const id = was ? was.id : ++this.gid;
    this.hour.set(h, { id, pk: e.pk, f: e.a });
    this.jobs = this.jobs.filter(j => j.id !== id);
    this.jobs.push({ id, f: e.a + 700, go: () => this.clip({ id, kind: 'snore', d: 0 }, e.a - 500, 12, e.t, 0, e.up) });
  }
  clip(c, f, sec, t, drop, up) {
    const n = Math.round(sec * RATE), end = this.rn - (this.f - f) * HOP - this.xn + n, s = Math.max(0, end - n, this.rn - this.ring.length + 1), m = Math.min(this.rn, end) - s;
    if (m < RATE) return;
    let top = 1;
    for (let i = 0; i < m; i++) top = Math.max(top, Math.abs(this.ring[(s + i) % this.ring.length]));
    const g = Math.min(200, 23000 / top) / 32767, u8 = new Uint8Array(m);          // 들을 수 있게 키워 담는다
    for (let i = 0; i < m; i++) u8[i] = toMu(this.ring[(s + i) % this.ring.length] * g);
    this.out({ clip: { id: c.id, kind: c.kind, t, d: Math.round(c.d * 10) / 10, sec: m / RATE, up: Math.round(up || 0), u8, drop } }, [u8.buffer]);
  }
  cut() { if (this.last && this.last.on) this.credit(this.last, CUT.hold / 2); this.last = null; this.chain = 0; this.held = []; this.wait = null; this.kept = false; }
  tick(all) {
    this.jobs = this.jobs.filter(j => { if (!all && this.f < j.f) return true; j.go(); return false; });
    if (this.last && (this.f - this.last.b) / 100 > CUT.gap[1] + 1) this.cut();
    const now = Math.floor((this.at(this.f) - this.t0) / 60000);
    for (const i of [...this.M.keys()].sort((a, b) => a - b)) if (all || i <= now - 3) { const m = this.M.get(i); this.M.delete(i); this.out({ min: { i, sec: m.sec, mask: m.mask, fl: m.L.length ? Math.round(pct(m.L, 0.5)) : null, sn: Math.round(m.sn), n: m.n, gp: m.gp } }); }
  }
  async end() { this.shut(); await this.work(true); this.out({ over: { gaps: this.gaps } }); }
}

let run = null, judge = null;
async function boot(k) {
  const t = performance.now(), url = URL.createObjectURL(new Blob([k.ort], { type: 'text/javascript' })), ort = await import(url);
  URL.revokeObjectURL(url);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = k.wasm; ort.env.logLevel = 'error';
  const net = await ort.InferenceSession.create(new Uint8Array(k.net), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  judge = async (X, n) => (await net.run({ patches: new ort.Tensor('float32', X, [n, PATCH, MEL]) })).scores.data;
  await judge(new Float32Array(PATCH * MEL).fill(-6.9), 1);
  postMessage({ ready: true, ms: Math.round(performance.now() - t) });
}
function open(o) {
  const re = resampler(o.rate), N = new Night(judge, (m, tr) => postMessage(m, tr || []), o.t); if (o.tell) N.spy = e => { if (e.S) postMessage({ ev: { snore: e.S.snore, up: Math.round(e.up) } }); }      // 시험해 보기: 소리 하나마다 점수를
  const me = run = { N, port: o.port, seen: 0 };
  o.port.onmessage = e => {
    if (run !== me) { o.port.close(); return; }
    const now = Date.now(), d = e.data, ms = d.length / o.rate * 1000;
    if (!me.seen || now - me.seen > 3000 + ms) N.skip(now - ms);                   // 한동안 소리가 오지 않았다
    me.seen = now;
    N.push(re(d));
    N.work(false).catch(x => postMessage({ fail: String((x && x.message) || x) }));
  };
}
if (typeof self !== 'undefined' && typeof postMessage === 'function') self.onmessage = e => {
  const m = e.data;
  if (m.kit) boot(m.kit).catch(x => postMessage({ fail: String((x && x.message) || x) }));
  if (m.open) open(m.open);
  if ('mask' in m && run) run.N.mask(!!m.mask);
  if (m.end) { const me = run; run = null; if (me) me.N.end().catch(x => postMessage({ fail: String((x && x.message) || x) })); else postMessage({ over: { gaps: 0 } }); }
};
