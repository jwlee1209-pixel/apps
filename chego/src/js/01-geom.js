// 기하 계산 — 화면·DOM 을 쓰지 않는다(test/unit.js 가 이 파일만 읽어 시험한다).
// 좌표: WebXR 기준 공간(미터, +Y 가 위, 오른손 좌표). 행렬은 WebXR·WebGL 처럼 열 우선 16칸.
const Geom = (() => {
  const v3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  function mul4v(m, v) {
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
      m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3],
    ];
  }
  function mul4(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  function inv4(m) {
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    return [
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det,
      (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det,
      (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det,
      (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det,
      (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ];
  }
  // 화면 위치(NDC x, y; 화면 가운데가 0, 0)를 지나는 카메라 시선의 방향(카메라 좌표). 휴대폰 AR 의
  // 투영은 가운데가 조금 어긋날 수 있어(-Z 방향 ≠ 화면 가운데) 투영 행렬을 거꾸로 풀어 구한다.
  function viewDir(proj, nx = 0, ny = 0) {
    const ip = inv4(proj);
    if (!ip) return [0, 0, -1];
    const p = mul4v(ip, [nx, ny, -1, 1]);
    return v3.norm([p[0] / p[3], p[1] / p[3], p[2] / p[3]]);
  }
  // 카메라 행렬(카메라→세계)로 시선(원점 o, 단위 방향 d)을 세계 좌표로
  function worldRay(camMatrix, dView) {
    const o = mul4v(camMatrix, [0, 0, 0, 1]);
    const d = mul4v(camMatrix, [dView[0], dView[1], dView[2], 0]);
    return { o: [o[0], o[1], o[2]], d: v3.norm([d[0], d[1], d[2]]) };
  }
  // 체고 = 시선이 바닥 점 F 위로 세운 수직선(+Y)을 지나는 높이. 3차원 최근접점과 같다: 수직선은 높이가
  // 자유로우므로 수평면에서 시선이 F 에 가장 가까운 곳(s)을 찾고, 그곳의 시선 높이 − 바닥 높이.
  // miss: 그곳에서 시선과 수직선의 수평 거리(기갑이 바닥 점에서 옆으로 떨어진 정도), dist: 휴대폰→F 수평 거리.
  function heightOnVertical(o, d, F) {
    const hx = d[0], hz = d[2], hh = hx * hx + hz * hz;
    if (hh < 1e-8) return null;
    const s = ((F[0] - o[0]) * hx + (F[2] - o[2]) * hz) / hh;
    if (!(s > 0)) return null;
    const q = [o[0] + s * d[0], o[1] + s * d[1], o[2] + s * d[2]];
    return { h: q[1] - F[1], miss: Math.hypot(q[0] - F[0], q[2] - F[2]), dist: Math.hypot(F[0] - o[0], F[2] - o[2]), q };
  }
  // 바닥 점을 휴대폰에서 먼 쪽으로(수평) delta 미터 옮긴 점: 가까운 앞발굽 앞 → 말 몸 중심선(기갑 아래)
  function shiftAway(F, o, delta) {
    const dx = F[0] - o[0], dz = F[2] - o[2], l = Math.hypot(dx, dz);
    if (l < 1e-6 || !delta) return F.slice();
    return [F[0] + dx / l * delta, F[1], F[2] + dz / l * delta];
  }
  // 시선의 위아래 각도(도): + 위로, − 아래로
  const elevDeg = d => Math.asin(Math.max(-1, Math.min(1, d[1] / (v3.len(d) || 1)))) * 180 / Math.PI;
  function median(a) {
    if (!a.length) return NaN;
    const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
  const spread = a => a.length ? Math.max(...a) - Math.min(...a) : 0;
  const round1 = x => Math.round(x * 10) / 10;

  // 사진: 기준 막대 아래 끝 A, 위 끝 B(길이 L cm), (선택) 가운데 표시 M(높이 m cm). 점은 그림 화소 [x, y](y 는 아래로).
  // 막대 위 높이: A 에서 막대를 따라 잰 화소 거리 s. M 이 없으면 비례(y = s·L / sB, 휴대폰이 수평일 때 정확).
  // M 이 있으면 1차원 사영 변환 y = a·s / (c·s + 1): 바늘구멍 사진기로 찍은 직선 위 점은 정확히 이 꼴로 옮겨지므로
  // 휴대폰을 위아래로 기울여 찍은 원근이 풀린다. 이때 수직선이 모이는 점(소실점)도 막대 위 s = −1/c 로 나온다.
  // 기갑 W 의 높이는 ‘같은 높이 선’을 따라 막대로 옮겨 읽는다. 같은 높이 선은 사진 안에서 서로 나란하고, 사진 가운데
  // (center)에서 수직 소실점으로 가는 방향과 직각이다(휴대폰 화면이 말 옆면과 나란할 때). M 이 없으면 막대와 직각.
  function photoModel(A, B, L, M, m, center) {
    const ux = B[0] - A[0], uy = B[1] - A[1], sb = Math.hypot(ux, uy);
    if (!(sb > 4) || !(L > 0)) return null;
    const u = [ux / sb, uy / sb];
    const along = P => (P[0] - A[0]) * u[0] + (P[1] - A[1]) * u[1];
    let a = L / sb, c = 0, corrected = false, warn = null;
    if (M && m > 0 && m < L) {
      const sm = along(M);
      if (sm > 0.02 * sb && sm < 0.98 * sb) {
        const cc = (m / sm - L / sb) / (L - m), aa = m / sm + m * cc;
        // 원근이 지나치면(표시를 잘못 찍었을 때) 쓰지 않는다: 막대 끝에서 비례가 25% 넘게 달라지는 경우
        if (Number.isFinite(cc) && Math.abs(cc * sb) < 0.25) { a = aa; c = cc; corrected = true; }
        else warn = 'mid-far';
      } else warn = 'mid-out';
    }
    // g ∝ (수직 소실점 − 사진 가운데) = u − c·(A − 가운데); c = 0 이면 막대 방향
    let g = u;
    if (c && center) g = [u[0] - c * (A[0] - center[0]), u[1] - c * (A[1] - center[1])];
    const gl = Math.hypot(g[0], g[1]) || 1;
    const hdir = [-g[1] / gl, g[0] / gl];          // 같은 높이 선의 방향
    const den = u[0] * hdir[1] - u[1] * hdir[0];
    // 점 P 와 같은 높이인 막대 위 점까지의 s
    const sOf = P => { const wx = P[0] - A[0], wy = P[1] - A[1]; return (wx * hdir[1] - wy * hdir[0]) / den; };
    const toCm = s => { const d = c * s + 1; return d > 0.05 ? a * s / d : NaN; };
    const toS = y => { const d = a - c * y; return d > 1e-12 ? y / d : NaN; };
    const at = s => [A[0] + u[0] * s, A[1] + u[1] * s];
    return { u, hdir, sb, sOf, toCm, toS, at, corrected, warn, a, c };
  }
  function photoHeight(A, B, W, L, M, m, center) {
    const md = photoModel(A, B, L, M, m, center);
    if (!md || !W) return null;
    const lin = photoModel(A, B, L);
    return { cm: md.toCm(md.sOf(W)), linear: lin.toCm(lin.sOf(W)), corrected: md.corrected, warn: md.warn, model: md };
  }
  return { v3, mul4v, mul4, inv4, viewDir, worldRay, heightOnVertical, shiftAway, elevDeg, median, mean, spread, round1, photoModel, photoHeight };
})();
