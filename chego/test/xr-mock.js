// 가짜 WebXR(시험용): immersive-ar · hit-test(바닥 평면) · anchors · dom-overlay.
// 휴대폰 자세는 window.__xr 로 시험이 정한다(aim(위치, 목표): 화면 가운데 시선이 목표를 지나게).
// 투영은 실제 휴대폰처럼 가운데가 조금 어긋나게 둔다(앱이 화면 가운데 광선을 제대로 쓰는지 보려고).
(() => {
  const M = window.__xr = {
    floorY: -1.4, pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, frames: 0, glErrors: [],
    emulated: false, noPose: false, domOverlay: true, anchors: true, drift: [0, 0, 0], anchorList: [],
    session: null, hitRange: 8, show: true, unsupported: false, failRequest: false, failName: 'NotSupportedError', lastOpts: null,
    requestCount: 0, requestDelay: 0, requestHang: false, pending: null,
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function mul4(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  const mul4v = (m, v) => [0, 1, 2, 3].map(r => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]);
  // 강체 변환의 역(회전은 전치)
  function invRigid(m) {
    const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
    const t = mul4v(r, [-m[12], -m[13], -m[14], 0]);
    r[12] = t[0]; r[13] = t[1]; r[14] = t[2];
    return r;
  }
  function persp(fovY, aspect, n, f, px, py) {
    const t = n * Math.tan(fovY / 2), r = t * aspect;
    const l = -r + px * r, rr = r + px * r, b = -t + py * t, tt = t + py * t;
    return [2 * n / (rr - l), 0, 0, 0, 0, 2 * n / (tt - b), 0, 0, (rr + l) / (rr - l), (tt + b) / (tt - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0];
  }
  M.proj = persp(1.05, 412 / 915, 0.05, 1000, 0.03, -0.025);
  function camMatrix(pos = M.pos, yaw = M.yaw, pitch = M.pitch, roll = M.roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const Ry = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
    const Rx = [1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1];
    const Rz = [cr, sr, 0, 0, -sr, cr, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const R = mul4(mul4(Ry, Rx), Rz);
    R[12] = pos[0]; R[13] = pos[1]; R[14] = pos[2];
    return R;
  }
  // 화면 가운데(NDC 0,0)를 지나는 시선의 카메라 좌표 방향: 투영식을 거꾸로 풀어 수치로 찾는다
  function ndcCenterDir() {
    const P = M.proj;
    let d = [0, 0, -1];
    for (let i = 0; i < 30; i++) {
      const c = mul4v(P, [d[0], d[1], d[2], 1]);
      const nx = c[0] / c[3], ny = c[1] / c[3];
      d = [d[0] - nx * (-d[2]) / P[0], d[1] - ny * (-d[2]) / P[5], d[2]];
    }
    return norm(d);
  }
  M.centerDir = ndcCenterDir;
  M.aim = (pos, target, roll = 0) => {
    const dv = ndcCenterDir(), want = norm(sub(target, pos));
    let yaw = Math.atan2(-want[0], -want[2]), pitch = Math.asin(want[1]);
    for (let i = 0; i < 40; i++) {
      const m = camMatrix(pos, yaw, pitch, roll);
      const d = norm(mul4v(m, [dv[0], dv[1], dv[2], 0]));
      yaw += Math.atan2(-want[0], -want[2]) - Math.atan2(-d[0], -d[2]);
      pitch += Math.asin(want[1]) - Math.asin(d[1]);
    }
    Object.assign(M, { pos: pos.slice(), yaw, pitch, roll });
  };
  const T = p => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p[0], p[1], p[2], 1]);
  const pt = p => ({ x: p[0], y: p[1], z: p[2], w: 1 });

  class Frame {
    constructor(s) { this.session = s; this.trackedAnchors = new Set(M.anchorList); }
    getViewerPose() {
      if (M.noPose) return null;
      const m = camMatrix();
      const t = { matrix: new Float32Array(m), position: pt([m[12], m[13], m[14]]), inverse: { matrix: new Float32Array(invRigid(m)) } };
      return { transform: t, views: [{ eye: 'none', projectionMatrix: new Float32Array(M.proj), transform: t }], emulatedPosition: M.emulated };
    }
    getHitTestResults(src) {
      if (src.cancelled) return [];
      const m = camMatrix();
      const r = src.offsetRay ? src.offsetRay.direction : { x: 0, y: 0, z: -1 };
      const o = [m[12], m[13], m[14]], d = norm(mul4v(m, [r.x, r.y, r.z, 0]));
      if (d[1] > -1e-4) return [];
      const t = (M.floorY - o[1]) / d[1];
      if (t <= 0 || t > M.hitRange) return [];
      const p = [o[0] + t * d[0], M.floorY, o[2] + t * d[2]];
      const res = { getPose: () => ({ transform: { matrix: T(p), position: pt(p) } }) };
      if (M.anchors) {
        res.createAnchor = async () => {
          const a = { base: p.slice(), anchorSpace: { __anchor: true }, delete() { M.anchorList = M.anchorList.filter(x => x !== a); } };
          a.anchorSpace.a = a;
          M.anchorList.push(a);
          return a;
        };
      }
      return [res];
    }
    getPose(space) {
      if (space && space.__anchor) { const p = space.a.base.map((v, i) => v + M.drift[i]); return { transform: { matrix: T(p), position: pt(p) } }; }
      return null;
    }
  }
  class Session extends EventTarget {
    constructor(opts) {
      super();
      this.opts = opts;
      this.renderState = { baseLayer: null };
      this.domOverlayState = M.domOverlay && opts.domOverlay ? { type: 'screen' } : null;
      this.ended = false;
      this.cbs = [];
      this.timer = setInterval(() => this.tick(), 16);
    }
    requestAnimationFrame(cb) { this.cbs.push(cb); return this.cbs.length; }
    cancelAnimationFrame() {}
    tick() {
      if (this.ended) return;
      const cbs = this.cbs;
      this.cbs = [];
      const f = new Frame(this);
      M.frames++;
      for (const cb of cbs) cb(performance.now(), f);
      if (M.gl) { const e = M.gl.getError(); if (e && !M.gl.isContextLost()) M.glErrors.push(e); }
    }
    updateRenderState(s) { Object.assign(this.renderState, s); }
    async requestReferenceSpace(type) { return { type }; }
    async requestHitTestSource(o) { return { offsetRay: o.offsetRay || null, cancelled: false, cancel() { this.cancelled = true; } }; }
    async end() {
      if (this.ended) return;
      this.ended = true;
      clearInterval(this.timer);
      M.session = null;
      const c = document.getElementById('xrCanvas');
      if (c) c.remove();
      this.dispatchEvent(new Event('end'));
    }
    select() { this.dispatchEvent(new Event('select')); }
  }
  window.XRRay = class { constructor(o, d) { this.origin = o; this.direction = d; } };
  window.XRWebGLLayer = class {
    constructor(session, gl) {
      this.framebuffer = null;
      const c = gl.canvas;
      c.width = 412; c.height = 915;
      this.framebufferWidth = c.width; this.framebufferHeight = c.height;
      M.gl = gl;
      if (M.show) {
        c.id = 'xrCanvas';
        c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:49;pointer-events:none;background:linear-gradient(#a9bfd1 0 38%,#8f7a5a 38%)';
        document.body.append(c);
      }
    }
    getViewport() { return { x: 0, y: 0, width: this.framebufferWidth, height: this.framebufferHeight }; }
  };
  // 진짜 XR 장치가 없으니 WebGL 의 XR 호환 요청은 그냥 통과시킨다
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (C) C.prototype.makeXRCompatible = function () { return Promise.resolve(); };
  const xr = new EventTarget();
  xr.isSessionSupported = async mode => mode === 'immersive-ar' && !M.unsupported;
  // 실제 크롬처럼: 여는 중인 요청이 있으면 두 번째 요청은 InvalidStateError
  let outstanding = false;
  xr.requestSession = async (mode, opts) => {
    M.requestCount++;
    if (outstanding || M.session) { const e = new Error("Failed to execute 'requestSession' on 'XRSystem': There is already an active, immersive XRSession."); e.name = 'InvalidStateError'; throw e; }
    if (M.failRequest) { const e = new Error('mock'); e.name = M.failName; throw e; }
    M.lastOpts = opts;
    outstanding = true;
    try {
      if (M.requestHang) await new Promise(res => { M.release = res; });      // 삼성 인터넷처럼 멈춤(시험이 release() 로 풀기 전까지)
      else if (M.requestDelay) await new Promise(res => setTimeout(res, M.requestDelay));
    } finally { outstanding = false; }
    const s = new Session(opts);
    M.session = s;
    return s;
  };
  Object.defineProperty(Navigator.prototype, 'xr', { get: () => (M.noXr ? undefined : xr), configurable: true });
})();
