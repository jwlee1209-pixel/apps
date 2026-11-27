// 사진으로 재기: 기준 막대(길이를 아는 막대를 말 가슴 앞 가운데에 세움)와 함께 찍은 옆모습 사진에
// ① 막대 아래 끝 ② 막대 위 끝 ③ 기갑 꼭대기 (④ 막대 가운데 표시 — 휴대폰 기울기 보정)를 찍어 Geom.photoHeight 로 잰다.
// 점은 끌어 옮기고(돋보기), 두 손가락·휠로 크게 본다. 좌표는 모두 사진 화소.
const Photo = (() => {
  const ORDER = ['A', 'B', 'W'];
  const NAME = { A: '막대 아래 끝', B: '막대 위 끝', W: '기갑 꼭대기', M: '가운데 표시' };
  let img = null, url = null;
  let P = { A: null, B: null, W: null, M: null };
  let sel = null;
  const view = { k: 1, x: 0, y: 0 };            // 화면(css px) = 사진 화소 × k + (x, y)
  let cv, ctx, Wc = 0, Hc = 0, dpr = 1, fitK = 1;
  const ptrs = new Map();
  let g = null;                                   // 지금 손짓: drag | pan | pinch
  let loupe = null;                               // 끌고 있는 점(돋보기)
  let res = null;                                 // 계산 결과
  let raf = 0;
  const coarse = () => matchMedia('(pointer: coarse)').matches;

  function init() {
    cv = $('#pCanvas');
    ctx = cv.getContext('2d');
    new ResizeObserver(resize).observe($('#pStage'));
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    cv.addEventListener('keydown', key);
    cv.tabIndex = 0;
    $('#pCam').onclick = () => $('#fileCam').click();
    $('#pPick').onclick = () => $('#filePick').click();
    for (const id of ['#fileCam', '#filePick']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
    $('#pZoomIn').onclick = () => zoomAt(Wc / 2, Hc / 2, 1.6);
    $('#pZoomOut').onclick = () => zoomAt(Wc / 2, Hc / 2, 1 / 1.6);
    $('#pFit').onclick = fit;
    $('#pUndo').onclick = undo;
    $('#pOther').onclick = () => UI.go('photo', {}, true);
    $('#pSave').onclick = save;
    $('#pNote').addEventListener('click', e => { if (e.target.closest('.stickset')) editStick(); });
    for (const li of $$('#pPts li')) li.addEventListener('click', () => focusPoint(li.dataset.k));
    $('#pStick').addEventListener('change', () => fieldChange('#pStick', 'stickCm', 20, 400));
    $('#pMidIn').addEventListener('change', () => fieldChange('#pMidIn', 'midCm', 0, 400));
  }
  function fieldChange(id, key, lo, hi) {
    const v = parseFloat(String($(id).value).replace(',', '.'));
    if (Number.isFinite(v) && v >= lo && v <= hi) { SET[key] = v; saveSettings(); } else $(id).value = SET[key];
    compute();
  }
  function syncFields() { $('#pStick').value = SET.stickCm; $('#pMidIn').value = SET.midCm; compute(); }

  // 화면에 들어올 때: 점 찍기(mark)는 사진이 있을 때만
  function enter(mark) {
    syncFields();
    const m = mark && !!img;
    $('#pSetup').hidden = m;
    $('#pMark').hidden = !m;
    if (m) { resize(); compute(); }
  }
  async function load(file) {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.decoding = 'async';
    im.src = u;
    try { await im.decode(); } catch (e) { URL.revokeObjectURL(u); toast('이 사진은 열 수 없습니다. JPG·PNG 사진을 고르세요', 3800); return; }
    if (url) URL.revokeObjectURL(url);
    img = im; url = u;
    P = { A: null, B: null, W: null, M: null };
    sel = null; res = null;
    UI.go('photo', { mark: true }, true);   // 점 찍기는 사진 화면 기록을 바꿔 쓴다(뒤로 = 사진 화면에 오기 전)
    requestAnimationFrame(() => { resize(); fit(); compute(); });
  }
  function reset() {
    if (url) URL.revokeObjectURL(url);
    img = null; url = null; P = { A: null, B: null, W: null, M: null }; res = null;
  }

  // ── 보기(확대·이동) ──
  function resize() {
    const box = $('#pStage').getBoundingClientRect();
    if (!box.width || !box.height) return;
    const first = !Wc;
    Wc = box.width; Hc = box.height; dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr);
    if (img) {
      fitK = Math.min(Wc / img.naturalWidth, Hc / img.naturalHeight);
      if (first || view.k < fitK * 0.5) fit();
    }
    paint();
  }
  function fit() {
    if (!img) return;
    fitK = Math.min(Wc / img.naturalWidth, Hc / img.naturalHeight);
    view.k = fitK;
    view.x = (Wc - img.naturalWidth * fitK) / 2;
    view.y = (Hc - img.naturalHeight * fitK) / 2;
    paint();
  }
  const kMax = () => Math.max(fitK * 2, 4);
  function zoomAt(sx, sy, f) {
    const k = Math.max(fitK * 0.5, Math.min(kMax(), view.k * f));
    const ix = (sx - view.x) / view.k, iy = (sy - view.y) / view.k;
    view.k = k; view.x = sx - ix * k; view.y = sy - iy * k;
    paint();
  }
  // 점 칩을 누르면 그 점으로 크게 다가간다(정밀하게 맞추기)
  function focusPoint(k) {
    if (!P[k]) { if (k === 'M' && P.A && P.B && P.W) toast('막대의 가운데 표시를 누르세요'); return; }
    sel = k;
    const z = Math.max(view.k, Math.min(kMax(), fitK * 4));
    view.k = z; view.x = Wc / 2 - P[k][0] * z; view.y = Hc / 2 - P[k][1] * z;
    paint();
  }
  const toImg = (x, y) => [(x - view.x) / view.k, (y - view.y) / view.k];
  const toScr = p => [p[0] * view.k + view.x, p[1] * view.k + view.y];
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function hitPoint(x, y) {
    const lim = coarse() ? 30 : 14;
    let best = null, bd = lim;
    for (const k of ['W', 'M', 'B', 'A']) {
      if (!P[k]) continue;
      const [sx, sy] = toScr(P[k]), d = Math.hypot(sx - x, sy - y);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  // ── 손짓 ──
  function down(e) {
    if (!img) return;
    cv.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    ptrs.set(e.pointerId, [x, y]);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      g = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k0: view.k, im: toImg(mid[0], mid[1]) };
      loupe = null;
    } else if (ptrs.size === 1) {
      const k = hitPoint(x, y);
      if (k) { g = { type: 'drag', key: k, x0: x, y0: y, p0: P[k].slice(), moved: false }; sel = k; loupe = k; }
      else g = { type: 'pan', x0: x, y0: y, vx: view.x, vy: view.y, moved: false };
    }
    paint();
  }
  function move(e) {
    if (!g || !ptrs.has(e.pointerId)) return;
    const [x, y] = local(e);
    ptrs.set(e.pointerId, [x, y]);
    if (g.type === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const k = Math.max(fitK * 0.5, Math.min(kMax(), g.k0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d0));
      view.k = k; view.x = mid[0] - g.im[0] * k; view.y = mid[1] - g.im[1] * k;
    } else if (g.type === 'drag') {
      const dx = x - g.x0, dy = y - g.y0;
      if (Math.hypot(dx, dy) > 2) g.moved = true;
      P[g.key] = [clamp(g.p0[0] + dx / view.k, 0, img.naturalWidth), clamp(g.p0[1] + dy / view.k, 0, img.naturalHeight)];
      compute();
    } else if (g.type === 'pan') {
      const dx = x - g.x0, dy = y - g.y0;
      if (Math.hypot(dx, dy) > 8) g.moved = true;
      if (g.moved) { view.x = g.vx + dx; view.y = g.vy + dy; }
    }
    paint();
  }
  function up(e) {
    if (!ptrs.has(e.pointerId)) return;
    const [x, y] = local(e);
    ptrs.delete(e.pointerId);
    if (g && g.type === 'pan' && !g.moved && e.type === 'pointerup') tap(x, y);
    if (g && g.type === 'pinch' && ptrs.size === 1) {
      const [p] = [...ptrs.values()];
      g = { type: 'pan', x0: p[0], y0: p[1], vx: view.x, vy: view.y, moved: true };
    } else if (!ptrs.size) { g = null; loupe = null; }
    paint();
  }
  function wheel(e) {
    if (!img) return;
    e.preventDefault();
    const [x, y] = local(e);
    zoomAt(x, y, Math.exp(-e.deltaY * 0.0015));
  }
  function key(e) {
    if (!sel || !P[sel]) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const step = (e.shiftKey ? 10 : 1) / Math.max(1, view.k);
    P[sel] = [P[sel][0] + d[0] * step, P[sel][1] + d[1] * step];
    compute(); paint();
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function tap(x, y) {
    const p = toImg(x, y);
    if (p[0] < 0 || p[1] < 0 || p[0] > img.naturalWidth || p[1] > img.naturalHeight) return;
    const next = ORDER.find(k => !P[k]);
    if (next) { P[next] = p; sel = next; vibrate(12); }
    else if (!P.M) {
      // 가운데 표시는 막대 위에만: 막대 축에서 화면으로 36 px 안
      const md = Geom.photoModel(P.A, P.B, 100);
      const sA = toScr(P.A), sB = toScr(P.B);
      const ux = sB[0] - sA[0], uy = sB[1] - sA[1], L = Math.hypot(ux, uy) || 1;
      const off = Math.abs((x - sA[0]) * uy - (y - sA[1]) * ux) / L;
      const along = md ? md.sOf(p) / md.sb : -1;
      if (off < 36 && along > 0.05 && along < 0.95) { P.M = p; sel = 'M'; vibrate(12); }
      else toast('가운데 표시는 막대 위를 누르세요. 표시가 없으면 그대로 저장해도 됩니다', 3200);
    }
    compute();
  }
  function undo() {
    const k = ['M', 'W', 'B', 'A'].find(x => P[x]);
    if (!k) return;
    P[k] = null;
    if (sel === k) sel = null;
    compute(); paint();
  }

  // ── 계산·안내 ──
  function compute() {
    if (!$('#pVal')) return;
    const L = SET.stickCm, m = SET.midCm;
    res = img && P.A && P.B && P.W ? Geom.photoHeight(P.A, P.B, P.W, L, P.M, m, [img.naturalWidth / 2, img.naturalHeight / 2]) : null;
    const okv = res && Number.isFinite(res.cm) && res.cm > 40 && res.cm < 260;
    $('#pVal').textContent = okv ? fmtCm(res.cm) : '–';
    $('#pSave').disabled = !okv;
    const note = $('#pNote');
    note.textContent = '';
    const stickBtn = h('button', { class: 'stickset', type: 'button' }, `막대 ${fmtCm(L)} cm`);
    if (!img) return;
    if (!res) note.append(stickBtn, ' 기준');
    else if (!okv) note.append('점이 맞지 않습니다. 막대 아래·위 끝과 기갑을 다시 확인하세요.');
    else if (res.corrected) note.append(stickBtn, ` 기준, 휴대폰 기울기 보정 ${res.cm - res.linear >= 0 ? '+' : '−'}${fmtCm(Math.abs(res.cm - res.linear))} cm`);
    else if (res.warn === 'mid-out') note.append(stickBtn, ' 기준. 가운데 표시가 막대 끝에 너무 가까워 쓰지 않았습니다.');
    else if (res.warn === 'mid-far') note.append(stickBtn, ` 기준. 가운데 표시(${fmtCm(m)} cm)가 맞지 않아 쓰지 않았습니다. 높이를 확인하세요.`);
    else note.append(stickBtn, ' 기준. 막대 가운데 표시를 찍으면 휴대폰 기울기를 바로잡습니다.');
    for (const li of $$('#pPts li')) {
      const k = li.dataset.k;
      li.classList.toggle('done', !!P[k]);
      li.classList.toggle('now', !P[k] && (k === ORDER.find(x => !P[x]) || (k === 'M' && ORDER.every(x => P[x]))));
    }
    const next = ORDER.find(k => !P[k]);
    $('#pPrompt').textContent = next === 'A' ? '① 막대 아래 끝(바닥에 닿은 곳)을 누르세요'
      : next === 'B' ? '② 막대 위 끝을 누르세요'
      : next === 'W' ? '③ 기갑 꼭대기를 누르세요'
      : !P.M ? '④ 막대 가운데 표시가 있으면 누르세요(선택)'
      : '점을 끌어 정확히 맞추세요. 두 손가락으로 벌리면 크게 보입니다';
  }
  async function editStick() {
    const v = await askText('막대 길이 (cm)', String(SET.stickCm), true);
    const n = v == null ? NaN : parseFloat(v.replace(',', '.'));
    if (Number.isFinite(n) && n >= 20 && n <= 400) { SET.stickCm = n; saveSettings(); }
    if (P.M) {
      const v2 = await askText('가운데 표시 높이 (cm, 막대 아래 끝부터)', String(SET.midCm), true);
      const n2 = v2 == null ? NaN : parseFloat(v2.replace(',', '.'));
      if (Number.isFinite(n2) && n2 > 0 && n2 < SET.stickCm) { SET.midCm = n2; saveSettings(); }
    }
    syncFields(); paint();
  }

  // ── 그리기 ──
  function paint() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  function draw() {
    if (!ctx) return;
    $('#pStage').classList.toggle('dragging', !!loupe);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, Wc, Hc);
    if (!img) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, view.x, view.y, img.naturalWidth * view.k, img.naturalHeight * view.k);
    marks(ctx, view.k, view.x, view.y, 1, Wc, Hc);
    if (loupe && P[loupe]) drawLoupe(P[loupe]);
  }
  // 표시 그리기: 사진 화소 → 화면 (k, ox, oy), u = 선 굵기 배율, (cw, ch) = 그리는 곳 크기
  function marks(c, k, ox, oy, u, cw, ch) {
    const S = p => [p[0] * k + ox, p[1] * k + oy];
    const line = (a, b, color, w, dash) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.strokeStyle = color; c.lineWidth = w * u; c.setLineDash(dash ? dash.map(d => d * u) : []); c.stroke(); };
    const halo = (a, b, color, w, dash) => { line(a, b, 'rgba(0,0,0,.55)', w + 2.5, dash); line(a, b, color, w, dash); };
    const text = (t, p, color, align = 'left', size = 13) => {
      c.font = `600 ${size * u}px ChegoNum, "Arial Narrow", sans-serif`;
      c.textAlign = align; c.textBaseline = 'middle';
      c.lineWidth = 3.5 * u; c.strokeStyle = 'rgba(0,0,0,.75)'; c.setLineDash([]);
      c.strokeText(t, p[0], p[1]); c.fillStyle = color; c.fillText(t, p[0], p[1]);
    };
    const STICK = '#FFC233', RED = '#FF3B3B';
    const L = SET.stickCm;
    if (P.A && P.B) {
      const md = Geom.photoModel(P.A, P.B, L, res && res.corrected ? P.M : null, SET.midCm, [img.naturalWidth / 2, img.naturalHeight / 2]);
      if (md) {
        const topCm = Math.max(L, res && Number.isFinite(res.cm) ? res.cm + 10 : 0);
        const sTop = md.toS(topCm);
        if (Number.isFinite(sTop) && sTop > md.sb) halo(S(P.B), S(md.at(sTop)), STICK, 1.5, [6, 5]);
        halo(S(P.A), S(P.B), STICK, 2.5);
        // 10 cm 눈금(50 cm 마다 길게, 숫자)
        const hd = md.hdir;
        const scrH = Math.hypot(hd[0], hd[1]);
        for (let y = 10; y <= topCm + 1e-6; y += 10) {
          const sy = md.toS(y);
          if (!Number.isFinite(sy)) break;
          const p = S(md.at(sy)), long = y % 50 === 0;
          const len = (long ? 14 : 7) * u / scrH;
          halo([p[0] - hd[0] * len, p[1] - hd[1] * len], [p[0] + hd[0] * len, p[1] + hd[1] * len], STICK, long ? 2 : 1.4);
          if (long) text(String(y), [p[0] - hd[0] * (len + 6 * u) , p[1] - hd[1] * (len + 6 * u)], STICK, hd[0] > 0 ? 'right' : 'left', 12);
        }
        if (P.W && res && Number.isFinite(res.cm)) {
          // 같은 높이 선: 기갑을 지나 막대까지, 사진 끝까지
          const s0 = md.sOf(P.W), q = md.at(s0);
          const far = Math.max(cw, ch) * 3 / k;
          const a = [q[0] - hd[0] * far, q[1] - hd[1] * far], b = [q[0] + hd[0] * far, q[1] + hd[1] * far];
          halo(S(a), S(b), RED, 1.6, [8, 6]);
          const sq = S(q);
          c.beginPath(); c.arc(sq[0], sq[1], 4 * u, 0, Math.PI * 2); c.fillStyle = RED; c.fill();
        }
      }
    }
    for (const kk of ['A', 'B', 'M', 'W']) {
      if (!P[kk]) continue;
      const p = S(P[kk]), col = kk === 'W' ? RED : STICK, r = 10 * u, on = kk === sel;
      c.setLineDash([]);
      c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2);
      c.lineWidth = 5 * u; c.strokeStyle = 'rgba(0,0,0,.55)'; c.stroke();
      c.lineWidth = (on ? 3 : 2.2) * u; c.strokeStyle = col; c.stroke();
      line([p[0] - r - 6 * u, p[1]], [p[0] - r * 0.35, p[1]], col, 1.6);
      line([p[0] + r * 0.35, p[1]], [p[0] + r + 6 * u, p[1]], col, 1.6);
      line([p[0], p[1] - r - 6 * u], [p[0], p[1] - r * 0.35], col, 1.6);
      line([p[0], p[1] + r * 0.35], [p[0], p[1] + r + 6 * u], col, 1.6);
      const n = { A: '1', B: '2', W: '3', M: '4' }[kk];
      text(n, [p[0] + r + 9 * u, p[1] - r - 2 * u], col, 'left', 15);
    }
    if (P.W && res && Number.isFinite(res.cm)) text(`${fmtCm(res.cm)} cm`, S([P.W[0], P.W[1]]).map((v, i) => v + (i ? -26 * u : 0)), RED, 'center', 22);
  }
  // 끄는 점 둘레를 4배로 보여 주는 돋보기(손가락이 가리는 곳을 피해 위쪽 구석)
  function drawLoupe(p) {
    const R = 62, z = Math.max(view.k * 4, Math.min(3, view.k * 8));
    const sp = toScr(p);
    const cx = sp[0] < Wc / 2 ? Wc - R - 12 : R + 12, cy = R + 60;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#000'; ctx.fill();
    ctx.clip();
    const ox = cx - p[0] * z, oy = cy - p[1] * z;
    ctx.imageSmoothingEnabled = z < 2;
    ctx.drawImage(img, ox, oy, img.naturalWidth * z, img.naturalHeight * z);
    ctx.imageSmoothingEnabled = true;
    marks(ctx, z, ox, oy, 0.8, R * 2, R * 2);
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.setLineDash([]); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12);
    ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
  }

  // ── 저장: 표시를 그린 작은 사진(긴 변 1280 px)과 함께 ──
  async function save() {
    if (!res || !Number.isFinite(res.cm)) return;
    const maxSide = 1280, sc = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * sc), hh = Math.round(img.naturalHeight * sc);
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, w, hh);
    const keepSel = sel; sel = null;
    marks(x, sc, 0, 0, Math.max(1, Math.max(w, hh) / 640), w, hh);
    sel = keepSel;
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    UI.openSave({ method: 'photo', cm: Geom.round1(res.cm), samples: [Geom.round1(res.cm)], photo: blob, meta: { stickCm: SET.stickCm, midCm: res.corrected ? SET.midCm : null, corrected: res.corrected, linearCm: Geom.round1(res.linear) } });
  }
  return { init, enter, load, reset, syncFields, get points() { return P; }, get view() { return view; }, get result() { return res; }, toScr, fit };
})();
