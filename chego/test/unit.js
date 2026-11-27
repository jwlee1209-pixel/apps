// 계산 시험: node test/unit.js — 합성한 카메라 자세·사진으로 체고 계산을 확인한다(기기 없이).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '01-geom.js'), 'utf8');
const Geom = vm.runInNewContext(code + '\n;Geom', { Math, Number, Array });
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const near = (a, b, tol, msg) => { assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} (±${tol})`); n++; };

// ── 카메라 모형 ──
// 비대칭 원근 투영(주점이 화면 가운데에서 px, py 만큼 어긋남; NDC 단위)
function proj(fovY, aspect, nearZ, farZ, px = 0, py = 0) {
  const t = nearZ * Math.tan(fovY / 2), r = t * aspect;
  const l = -r + px * r, rr = r + px * r, b = -t + py * t, tt = t + py * t;
  return [2 * nearZ / (rr - l), 0, 0, 0, 0, 2 * nearZ / (tt - b), 0, 0, (rr + l) / (rr - l), (tt + b) / (tt - b), -(farZ + nearZ) / (farZ - nearZ), -1, 0, 0, -2 * farZ * nearZ / (farZ - nearZ), 0];
}
// 카메라→세계 행렬: 위치 p, 방위 yaw(+Y 축), pitch(+X 축, 위로 +), roll(-Z 축)
function cam(p, yaw, pitch, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const Ry = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
  const Rx = [1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1];
  const Rz = [cr, sr, 0, 0, -sr, cr, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const R = Geom.mul4(Geom.mul4(Ry, Rx), Rz);
  R[12] = p[0]; R[13] = p[1]; R[14] = p[2];
  return R;
}
// 화면 가운데 시선이 목표점을 지나도록 yaw·pitch 를 맞춘다(주점 어긋남 때문에 -Z 로 겨누면 안 됨)
function aimCenter(P, p, target, roll = 0) {
  const dv = Geom.viewDir(P);
  const want = Geom.v3.norm(Geom.v3.sub(target, p));
  let yaw = Math.atan2(-want[0], -want[2]), pitch = Math.asin(want[1]);
  for (let i = 0; i < 40; i++) {
    const r = Geom.worldRay(cam(p, yaw, pitch, roll), dv);
    yaw += Math.atan2(-want[0], -want[2]) - Math.atan2(-r.d[0], -r.d[2]);
    pitch += Math.asin(want[1]) - Math.asin(r.d[1]);
  }
  return cam(p, yaw, pitch, roll);
}

// ── 행렬 ──
{
  const M = cam([1, 2, 3], 0.3, -0.2, 0.1), I = Geom.mul4(M, Geom.inv4(M));
  for (let i = 0; i < 16; i++) near(I[i], i % 5 === 0 ? 1 : 0, 1e-9, '역행렬');
  const P = proj(1.1, 0.5, 0.05, 100);
  const d = Geom.viewDir(P);
  near(d[0], 0, 1e-9, '대칭 투영의 가운데 시선 x'); near(d[1], 0, 1e-9, '대칭 투영의 가운데 시선 y'); near(d[2], -1, 1e-9, '대칭 투영의 가운데 시선 z');
  const d2 = Geom.viewDir(proj(1.1, 0.5, 0.05, 100, 0.06, -0.04));
  ok(Math.abs(d2[0]) > 1e-3 && Math.abs(d2[1]) > 1e-3, '주점이 어긋나면 가운데 시선이 -Z 에서 벗어남');
}

// ── AR: 시선 × 수직선 ──
{
  const floorY = -1.38;                       // 기준 공간 원점(처음 휴대폰 위치)보다 1.38 m 아래가 바닥
  const P = proj(1.15, 0.47, 0.05, 1000, 0.05, -0.03);
  const W = [0.12, floorY + 1.584, -2.62];     // 기갑(몸 중심선 위), 체고 158.4 cm
  const Fmid = [W[0], floorY, W[2]];           // 기갑 바로 아래 바닥
  const dv = Geom.viewDir(P);
  for (const [pos, label] of [[[0.3, floorY + 1.584, 0.1], '휴대폰이 기갑 높이'], [[-0.4, floorY + 1.15, 0.4], '휴대폰이 낮음'], [[0.8, floorY + 1.9, -0.2], '휴대폰이 높음']]) {
    for (const roll of [0, 0.15]) {
      const r = Geom.worldRay(aimCenter(P, pos, W, roll), dv);
      const hv = Geom.heightOnVertical(r.o, r.d, Fmid);
      near(hv.h * 100, 158.4, 1e-6, `${label}, 기울임 ${roll}: 체고`);
      near(hv.miss, 0, 1e-6, `${label}: 수직선과 어긋남 0`);
      // 바닥 점이 시선과 직각 방향(옆)으로 30 cm 어긋나도 체고는 같다(1차 오차 없음)
      const side = Geom.v3.norm([-r.d[2], 0, r.d[0]]);
      const Fside = Geom.v3.add(Fmid, Geom.v3.mul(side, 0.3));
      near(Geom.heightOnVertical(r.o, r.d, Fside).h * 100, 158.4, 1e-6, `${label}: 옆으로 어긋난 바닥 점`);
      // 깊이로 12 cm 어긋나면 오차 = 12 cm × tan(올려본 각)
      const toward = Geom.v3.norm([r.o[0] - Fmid[0], 0, r.o[2] - Fmid[2]]);
      const Fnear = Geom.v3.add(Fmid, Geom.v3.mul(toward, 0.12));
      const e = Geom.elevDeg(r.d) * Math.PI / 180;
      const hn = Geom.heightOnVertical(r.o, r.d, Fnear).h * 100;
      near(hn - 158.4, -12 * Math.tan(e) / Math.cos(0), 0.05, `${label}: 깊이 오차 = 12 cm·tanθ`);
      // shiftAway 로 몸 중심선으로 옮기면 다시 정확
      near(Geom.heightOnVertical(r.o, r.d, Geom.shiftAway(Fnear, r.o, 0.12)).h * 100, 158.4, 0.02, `${label}: 몸 중심 보정`);
    }
  }
  ok(Geom.heightOnVertical([0, 0, 0], [0, 0, 1], [0, -1, -2]) === null, '뒤쪽 수직선은 없음');
  ok(Geom.heightOnVertical([0, 0, 0], [0, -1, 0], [0, -1, -2]) === null, '똑바로 아래를 보면 없음');
  near(Geom.elevDeg([0, Math.sin(0.1), -Math.cos(0.1)]), 0.1 * 180 / Math.PI, 1e-9, '올려본 각');
}

// ── 사진: 기준 막대 ──
// 세계: 말 몸 중심면 z = D(휴대폰 앞쪽), x 오른쪽, y 위. 휴대폰 위치 (cx, hc, 0), +z 를 보며 pitch(위로 +)·roll.
function shoot(points, { D = 5, hc = 1.2, cx = 0.4, pitch = 0, roll = 0, f = 3200, W0 = 4000, H0 = 3000 } = {}) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  return points.map(([x, y, z = D]) => {
    let X = x - cx, Y = y - hc, Z = z;
    const Y1 = Y * cp - Z * sp, Z1 = Y * sp + Z * cp; Y = Y1; Z = Z1;   // 위로 들면 장면은 아래로
    const X2 = X * cr + Y * sr, Y2 = -X * sr + Y * cr;               // 옆으로 기울임
    return [W0 / 2 + f * X2 / Z, H0 / 2 - f * Y2 / Z];
  });
}
{
  const L = 2.0, m = 1.0, H = 1.584, xs = 0, xw = 1.1;   // 막대(가슴 앞)와 기갑은 같은 면, 기갑은 막대에서 1.1 m 뒤
  const cm = (opt, useMid) => {
    const [A, B, M, W] = shoot([[xs, 0], [xs, L], [xs, m], [xw, H]], opt);
    return Geom.photoHeight(A, B, W, L * 100, useMid ? M : null, m * 100, [2000, 1500]);
  };
  near(cm({}).cm, 158.4, 1e-6, '수평으로 찍으면 비례로 정확');
  near(cm({ roll: 0.08 }).cm, 158.4, 1e-6, '옆으로 기울여도 비례로 정확(막대 방향이 위)');
  for (const deg of [-12, -6, 6, 12]) {
    const p = deg * Math.PI / 180;
    const lin = cm({ pitch: p }), cor = cm({ pitch: p }, true);
    ok(Math.abs(lin.cm - 158.4) > 0.3, `위아래로 ${deg}° 기울이면 비례는 틀림 (${lin.cm.toFixed(2)})`);
    ok(cor.corrected, `${deg}°: 가운데 표시로 보정함`);
    near(cor.cm, 158.4, 1e-6, `${deg}°: 가운데 표시로 보정하면 정확`);
    near(cm({ pitch: p, roll: 0.05 }, true).cm, 158.4, 1e-6, `${deg}° + 옆 기울임 3°: 보정하면 정확`);
    near(cm({ pitch: p, cx: -1.5 }, true).cm, 158.4, 1e-6, `${deg}°, 막대가 사진 가장자리: 보정하면 정확`);
    ok(Math.abs(cor.model.c * cor.model.sb) < 0.25, `${deg}°: 원근 크기 ${(cor.model.c * cor.model.sb).toFixed(3)} 는 허용 범위`);
  }
  // 막대가 말보다 짧아도(위로 늘려 재기) 보정은 정확
  {
    const [A, B, M, W] = shoot([[xs, 0], [xs, 1.2], [xs, 0.6], [xw, H]], { pitch: 0.15 });
    near(Geom.photoHeight(A, B, W, 120, M, 60, [2000, 1500]).cm, 158.4, 1e-6, '짧은 막대 + 보정');
  }
  // 가운데 표시가 막대 밖이면 쓰지 않는다
  {
    const [A, B, W] = shoot([[xs, 0], [xs, L], [xw, H]]);
    const r = Geom.photoHeight(A, B, W, 200, [A[0], A[1] + 50], 100);
    ok(!r.corrected && r.warn === 'mid-out', '막대 밖 가운데 표시는 무시');
    const md = Geom.photoModel(A, B, 200);
    near(md.toCm(md.toS(150)), 150, 1e-9, '높이↔화소 거리 되돌리기(비례)');
    const [A2, B2, M2] = shoot([[xs, 0], [xs, L], [xs, m]], { pitch: 0.2 });
    const md2 = Geom.photoModel(A2, B2, 200, M2, 100);
    near(md2.toCm(md2.toS(170)), 170, 1e-9, '높이↔화소 거리 되돌리기(사영)');
    ok(Geom.photoModel(A, A, 200) === null, '막대 길이 0 이면 계산 안 함');
  }
}

// ── 통계 ──
near(Geom.median([3, 1, 2]), 2, 0, '중앙값(홀수)'); near(Geom.median([4, 1, 2, 3]), 2.5, 0, '중앙값(짝수)');
near(Geom.mean([1, 2, 3, 4]), 2.5, 0, '평균'); near(Geom.spread([158.2, 157.8, 158.9]), 1.1, 1e-9, '범위'); near(Geom.round1(158.449), 158.4, 0, '반올림');
console.log(`unit: ${n}개 확인 통과`);
