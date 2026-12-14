// ───────────────────────── 목소리 높낮이(억양)·말 빠르기 재기 ─────────────────────────
// 녹음한 소리(PCM) → 10ms 마다 기본 주파수(자기상관) → 반음 단위 곡선 → 끝 억양(오름·내림·평평)
function decimate(x, sr, target = 16000) {
  const f = Math.max(1, Math.floor(sr / target));
  if (f === 1) return { x, sr };
  const n = Math.floor(x.length / f), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < f; k++) s += x[i * f + k]; y[i] = s / f; }
  return { x: y, sr: sr / f };
}
function median(a) { if (!a.length) return 0; const b = a.slice().sort((p, q) => p - q), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
function quantile(a, q) { if (!a.length) return 0; const b = a.slice().sort((p, r) => p - r); return b[Math.min(b.length - 1, Math.max(0, Math.round(q * (b.length - 1))))]; }
function pitchTrack(samples, sampleRate, o = {}) {
  const { x, sr } = decimate(samples, sampleRate);
  const H = Math.round((o.hop || 0.01) * sr), W = Math.round((o.win || 0.04) * sr);
  const lagMin = Math.floor(sr / (o.fmax || 420)), lagMax = Math.ceil(sr / (o.fmin || 70));
  const frames = [];
  for (let s = 0; s + W + lagMax < x.length; s += H) {
    let e = 0;
    for (let i = 0; i < W; i++) e += x[s + i] * x[s + i];
    frames.push({ t: (s + W / 2) / sr, rms: Math.sqrt(e / W), f: 0, s });
  }
  if (!frames.length) return { frames, thr: 0, sr };
  const peak = Math.max(...frames.map(f => f.rms));
  const floor = quantile(frames.map(f => f.rms), 0.1);
  const thr = Math.max(0.006, floor * 2.5, peak * 0.08);
  for (const fr of frames) {
    if (fr.rms < thr) continue;
    const s = fr.s;
    let e0 = 0;
    for (let i = 0; i < W; i++) e0 += x[s + i] * x[s + i];
    let best = 0, bestLag = 0;
    const cor = new Float32Array(lagMax + 2);
    for (let lag = lagMin; lag <= lagMax; lag++) {
      let c = 0, e1 = 0;
      for (let i = 0; i < W; i++) { const b = x[s + i + lag]; c += x[s + i] * b; e1 += b * b; }
      const v = c / Math.sqrt(e0 * e1 + 1e-12);
      cor[lag] = v;
      if (v > best) { best = v; bestLag = lag; }
    }
    if (best < 0.55 || !bestLag) continue;
    // 한 옥타브 낮게 잘못 잡는 일 줄이기: 절반 지연에서도 거의 같으면 그쪽
    const half = Math.round(bestLag / 2);
    if (half >= lagMin && cor[half] > 0.9 * best) bestLag = half;
    let lag = bestLag;
    if (lag > lagMin && lag < lagMax) {
      const a = cor[lag - 1], b = cor[lag], c = cor[lag + 1], den = a - 2 * b + c;
      if (den) lag += Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den));
    }
    fr.f = sr / lag;
  }
  // 튀는 값 다듬기: 옥타브 뜀 바로잡기 + 5칸 중앙값
  const voiced = frames.filter(f => f.f > 0).map(f => f.f), med = median(voiced);
  if (med) for (const fr of frames) { if (!fr.f) continue; if (fr.f > med * 1.8) fr.f /= 2; else if (fr.f < med * 0.55) fr.f *= 2; }
  const raw = frames.map(f => f.f);
  frames.forEach((fr, i) => {
    if (!fr.f) return;
    const win = [];
    for (let k = i - 2; k <= i + 2; k++) if (raw[k] > 0) win.push(raw[k]);
    fr.f = median(win);
  });
  return { frames: frames.map(({ t, rms, f }) => ({ t, rms, f })), thr, sr };
}
// 말한 구간(소리가 난 처음~끝)과 반음 곡선
function analyzeTrack(tr) {
  const fr = tr.frames || [];
  const loud = fr.filter(f => f.rms >= tr.thr);
  if (!loud.length) return null;
  const t0 = loud[0].t, t1 = loud[loud.length - 1].t;
  const vf = fr.filter(f => f.f > 0 && f.t >= t0 && f.t <= t1);
  if (vf.length < 6) return { t0, t1, dur: t1 - t0, med: 0, pts: [], range: 0, dir: 'flat', delta: 0 };
  const med = median(vf.map(f => f.f));
  const pts = vf.map(f => ({ t: f.t, st: 12 * Math.log2(f.f / med) }));
  const sts = pts.map(p => p.st);
  const range = quantile(sts, 0.9) - quantile(sts, 0.1);
  const { dir, delta } = finalDir(pts);
  return { t0, t1, dur: t1 - t0, med, pts, range, dir, delta };
}
// 끝 억양: 마지막 소리 덩어리의 뒤쪽 35%(적어도 8칸)에서 앞 1/3 평균과 뒤 1/3 평균의 차이(반음)
function finalDir(pts) {
  if (!pts || pts.length < 6) return { dir: 'flat', delta: 0 };
  // 마지막 덩어리(0.25초 넘게 끊기면 새 덩어리)
  let k = pts.length - 1;
  while (k > 0 && pts[k].t - pts[k - 1].t < 0.25) k--;
  let seg = pts.slice(k);
  if (seg.length < 8) seg = pts.slice(-Math.min(pts.length, 12));
  const span = seg[seg.length - 1].t - seg[0].t;
  const tail = seg.filter(p => p.t >= seg[seg.length - 1].t - Math.max(0.3, span * 0.45));
  const w = tail.length >= 6 ? tail : seg.slice(-6);
  const third = Math.max(2, Math.floor(w.length / 3));
  const avg = a => a.reduce((s, p) => s + p.st, 0) / a.length;
  const delta = avg(w.slice(-third)) - avg(w.slice(0, third));
  return { dir: delta >= 1.5 ? 'up' : delta <= -1.5 ? 'down' : 'flat', delta };
}
// 그림용: 말한 구간을 n 칸으로 나눈 반음 값(소리 없는 칸은 null)
function contourOf(an, n = 60) {
  if (!an || !an.pts.length || an.dur <= 0) return [];
  const out = new Array(n).fill(null), sum = new Array(n).fill(0), cnt = new Array(n).fill(0);
  for (const p of an.pts) {
    const k = Math.min(n - 1, Math.max(0, Math.floor(((p.t - an.t0) / an.dur) * n)));
    sum[k] += p.st; cnt[k]++;
  }
  for (let k = 0; k < n; k++) if (cnt[k]) out[k] = sum[k] / cnt[k];
  // 튀는 칸 빼기(앞뒤와 4반음 넘게 다르면)
  const v = out.slice();
  for (let k = 0; k < n; k++) {
    if (v[k] == null) continue;
    const a = v[k - 1], b = v[k + 1];
    if (a != null && b != null ? Math.abs(v[k] - (a + b) / 2) > 4 : a != null ? Math.abs(v[k] - a) > 5 : b != null ? Math.abs(v[k] - b) > 5 : false) out[k] = null;
  }
  return out;
}
// 억양 모양이 얼마나 닮았나(두 곡선의 상관, 0~100)
function contourMatch(a, b) {
  const xs = [], ys = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] != null && b[i] != null) { xs.push(a[i]); ys.push(b[i]); }
  if (xs.length < 8) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  if (!sxx || !syy) return 0;
  return Math.round(Math.max(0, sxy / Math.sqrt(sxx * syy)) * 100);
}
// 억양·빠르기 풀이. want: '↗'·'↘', an: analyzeTrack, sylls: 음절 수, modelDur: 원어민 길이(초, 모르면 0)
function intoFeedback(want, an, sylls, modelDur) {
  const out = [];
  if (!an || !an.pts.length) return [{ ok: false, text: '목소리를 충분히 잡지 못했어요. 마이크 가까이에서 조금 더 크게 말해 보세요.' }];
  const up = want === '↗';
  if (an.dir === (up ? 'up' : 'down')) out.push({ ok: true, text: up ? '끝을 잘 올렸어요 ↗' : '끝을 잘 내렸어요 ↘' });
  else if (an.dir === 'flat') out.push({ ok: false, text: up ? '끝이 평평해요. 질문이니 마지막 강세부터 쭉 올려 보세요 ↗' : '끝이 평평해요. 마지막 강세 뒤에서 툭 떨어뜨려 보세요 ↘' });
  else out.push({ ok: false, text: up ? '끝이 내려갔어요. Yes/No 질문은 끝을 올려요 ↗' : '끝이 올라갔어요. 이 문장은 끝을 내려요 ↘' });
  if (an.range < 3.5) out.push({ ok: false, text: '높낮이가 단조로워요. 강세 음절에서 목소리를 더 높이고 길게 끌어 보세요.' });
  else if (an.range >= 5) out.push({ ok: true, text: '높낮이가 살아 있어요.' });
  if (an.dur > 0.3 && sylls > 0) {
    const ratio = modelDur > 0 ? an.dur / modelDur : 0, rate = sylls / an.dur;
    if (ratio ? ratio > 1.6 : rate < 2.2) out.push({ ok: false, text: '많이 느려요. 덩어리 안의 낱말을 끊지 말고 이어서 말해 보세요.' });
    else if (ratio ? ratio > 1.3 : rate < 2.8) out.push({ ok: false, text: '조금 느려요. 약한 낱말(to·a·the)을 더 짧게 지나가 보세요.' });
    else if (ratio ? ratio < 0.75 : rate > 6) out.push({ ok: false, text: '조금 빨라요. 강세 음절은 충분히 길게 말해요.' });
    else out.push({ ok: true, text: '빠르기 좋아요.' });
  }
  return out;
}
