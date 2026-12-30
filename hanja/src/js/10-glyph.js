// ───────────────────────── 글자 칸·필순 그림·손글씨 판 ─────────────────────────
// 습자지 한 칸. hole 이면 빈칸
const cell = (c, cls = '') => h('span', { class: ('cell ' + cls).trim(), 'aria-hidden': c === '' ? 'true' : null }, h('span', { class: 'hz', lang: 'ko-Hani' }, c));
const cells = (w, { hole = -1, cls = '' } = {}) => h('span', { class: `cells n${[...w].length} ${cls}`.trim() }, [...w].map((c, i) => cell(i === hole ? '' : c, i === hole ? 'hole' : '')));
const hz = (t, cls = '') => h('span', { class: ('hz ' + cls).trim(), lang: 'ko-Hani' }, t);
// 예문: ^ 자리에 한자 낱말
const exEl = (w, blank) => { if (!w.ex) return null; const [a, b] = w.ex.split('^'); return h('p', { class: 'ex' }, a, blank ? h('span', { class: 'gap' }, w.s) : hz(w.w), b); };

// 중심선을 부드러운 길로: 꺾인 곳(55° 넘게)은 그대로, 나머지는 둥글게
function smoothPath(p) {
  const f = v => Math.round(v * 10) / 10, n = p.length; let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  const turn = i => { if (i <= 0 || i >= n - 1) return true; const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); return Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 0.95; };
  for (let i = 0; i < n - 1; i++) {
    const a = p[i], b = p[i + 1], ta = turn(i) ? [(b[0] - a[0]) / 3, (b[1] - a[1]) / 3] : [(b[0] - p[i - 1][0]) / 6, (b[1] - p[i - 1][1]) / 6], tb = turn(i + 1) ? [(b[0] - a[0]) / 3, (b[1] - a[1]) / 3] : [(p[i + 2][0] - a[0]) / 6, (p[i + 2][1] - a[1]) / 6];
    d += `C${f(a[0] + ta[0])} ${f(a[1] + ta[1])} ${f(b[0] - tb[0])} ${f(b[1] - tb[1])} ${f(b[0])} ${f(b[1])}`;
  }
  return d;
}
// 획 그림. upto 획까지만, red 는 붉게 할 획, faint 면 흐리게
function strokeSvg(c, { upto = 99, red = -1, faint = false, w = 7, nums = false } = {}) {
  const ms = strokesOf(c); if (!ms) return null;
  const g = ms.slice(0, upto).map((m, i) => sv('path', { d: smoothPath(m), class: i === red ? 'st red' : 'st', 'stroke-width': w }));
  return sv('svg', { viewBox: '-3 -5 95 95', class: 'strokes' + (faint ? ' faint' : ''), 'aria-hidden': 'true' }, g, nums ? ms.map((m, i) => sv('text', { x: clamp(m[0][0] - 3, 0, 84), y: clamp(m[0][1] - 1, 6, 88), class: 'num' }, String(i + 1))) : null);
}
// 필순 움직임: 틀(흐린 글자) 위에 한 획씩. 돌려주는 것은 { el, play, stop }
// rest 는 다 그린 뒤에 남길 획 수(따라 쓰는 판에서는 0: 흐린 틀만 남긴다)
function strokePlayer(c, { onEnd, rest = 99 } = {}) {
  const ms = strokesOf(c); if (!ms) return null;
  const len = m => sum(m.slice(1).map((p, i) => Math.hypot(p[0] - m[i][0], p[1] - m[i][1])));
  const paths = ms.map(m => sv('path', { d: smoothPath(m), class: 'st', 'stroke-width': 7 })), svg = sv('svg', { viewBox: '-3 -5 95 95', class: 'strokes', 'aria-hidden': 'true' }, ms.map(m => sv('path', { d: smoothPath(m), class: 'st bg', 'stroke-width': 7 })), paths), box = h('span', { class: 'cell play' }, svg), cnt = h('span', { class: 'pcount' }, `${ms.length}획`);
  let run = 0; const show = k => paths.forEach((p, i) => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.style.opacity = i < k ? 1 : 0; });
  async function play() {
    const id = ++run; show(0); const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < ms.length; i++) {
      if (id !== run || !svg.isConnected) return; const p = paths[i], L = p.getTotalLength ? p.getTotalLength() : 100; p.style.opacity = 1; p.classList.add('now'); cnt.textContent = `${ms.length}획 가운데 ${i + 1}`;
      if (!still && p.animate) { p.style.strokeDasharray = L; await p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 160 + len(ms[i]) * 5.5, easing: 'ease-in-out' }).finished.catch(() => {}); p.style.strokeDasharray = ''; } else await new Promise(r => setTimeout(r, 420));
      p.classList.remove('now'); await new Promise(r => setTimeout(r, 90));
    }
    if (id === run) { cnt.textContent = `${ms.length}획`; if (rest < 99) { await new Promise(r => setTimeout(r, 350)); if (id === run) show(rest); } if (onEnd) onEnd(); }
  }
  const pb = h('button', { type: 'button', class: 'btn small', onclick: play }, icEl('play', 16), '필순 보기');
  show(rest); return { el: h('div', { class: 'player' }, box, h('div', { class: 'prow' }, pb, cnt)), svg, btn: pb, cnt, play, stop() { run++; show(rest); } };
}
let warming = false; const warmInk = () => { if (warming) return; warming = true; const go = () => { if (featsWarm(120)) setTimeout(go, 24); }; setTimeout(go, 200); };
// 손글씨 판. 손가락 하나만 받는다. under 는 글씨 밑에 깔 그림(따라 쓰기의 흐린 글자)
function handPad({ under = null, onChange, onStart } = {}) {
  const cv = h('canvas', { class: 'pad', role: 'img', 'aria-label': '여기에 손가락으로 쓰세요' }), back = h('div', { class: 'padback' }, under), box = h('div', { class: 'cell padbox' }, back, cv);
  const P = { el: box, strokes: [], done: false }; warmInk(); let cur = null, id = null, R = 0;
  const fit = () => { const r = box.getBoundingClientRect(); if (!r.width) return; const d = Math.min(3, window.devicePixelRatio || 1); if (Math.round(r.width * d) !== cv.width) { cv.width = cv.height = Math.round(r.width * d); } R = cv.width; };
  // 먹 자국: 느리면 굵고 빠르면 가늘게, 끝은 뾰족하게
  function draw() {
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = getComputedStyle(box).color;
    for (const s of cur ? [...P.strokes, cur] : P.strokes) {
      let w = 0.034; const dot = (x, y, r) => { g.beginPath(); g.arc(x * R, y * R, Math.max(0.6, r * R), 0, 7); g.fill(); };
      if (s.length === 1) { dot(s[0][0], s[0][1], 0.02); continue; }
      for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), v = L / Math.max(1, (b[2] || 0) - (a[2] || 0)), tail = Math.min(1, 0.45 + (s.length - 1 - i) / 6), w2 = clamp(0.036 - v * 6, 0.016, 0.036) * tail, n = Math.max(1, Math.ceil(L / 0.004)), w1 = w; w = w1 + (w2 - w1) * 0.35; for (let k = 0; k <= n; k++) { const t = k / n; dot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (w1 + (w - w1) * t) / 1.45); } }
    }
  }
  const at = e => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1), e.timeStamp]; };
  cv.addEventListener('pointerdown', e => { if (P.done || id !== null || (e.button && e.button > 0)) return; e.preventDefault(); fit(); id = e.pointerId; try { cv.setPointerCapture(id); } catch (x) { /* 무시 */ } cur = [at(e)]; draw(); if (onStart) onStart(); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== id || !cur) return; e.preventDefault(); const L = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const x of L.length ? L : [e]) { const p = at(x), q = cur[cur.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.006) cur.push(p); } draw(); });
  const up = e => { if (e.pointerId !== id) return; id = null; if (cur) { P.strokes.push(cur); cur = null; draw(); if (onChange) onChange(P); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  P.clear = () => { P.strokes = []; cur = null; fit(); draw(); if (onChange) onChange(P); }; P.undo = () => { P.strokes.pop(); draw(); if (onChange) onChange(P); }; P.redraw = () => { fit(); draw(); };
  P.ink = () => P.strokes.map(s => s.map(p => [p[0], p[1]]));
  // 쓴 것 밑에 바른 글자를 붉게 겹쳐 보인다
  P.reveal = c => { P.done = true; const s = strokeSvg(c, { w: 5 }); box.classList.add('shown'); back.replaceChildren(s || hz(c)); };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { fit(); draw(); }).observe(box);
  return P;
}
// 한 글자의 짜임을 한 줄로: 氵(물 수)가 뜻, 靑(푸를 청)이 소리
function compLine(o) {
  const k = compOf(o); if (!k) return null; const nm = x => { const n = partName(x); return !n || n.startsWith('–') ? '' : n; }, one = (x, tail) => h('span', { class: 'part' }, hz(x), h('small', null, [nm(x), tail].filter(Boolean).join(', ') || '모양'));
  if (k.kind === 'sound') return h('div', { class: 'comp' }, one(k.mean, '뜻'), h('span', { class: 'plus' }, '+'), one(k.sound, k.near === 3 ? '소리' : '소리(닮음)'));
  return h('div', { class: 'comp' }, k.parts.map((x, i) => [i ? h('span', { class: 'plus' }, '+') : null, one(x)]));
}
const knownNow = c => { const k = store.cards['r' + c]; return !!k && k[0] >= 2; };
// 낱말의 글자마다 훈음(그 낱말에서 읽는 소리에 맞는 것)
const eachEl = (w, s) => h('div', { class: 'each' }, [...w].map((c, i) => h('span', null, hz(c), ' ' + hunAs(CH.get(c), s[i]))));
// 낱말 한 줄: 學校 학교 — 뜻
const wordRow = (w, c) => h('div', { class: 'wrow' }, h('span', { class: 'ww', lang: 'ko-Hani' }, [...w.w].map(x => h('span', { class: x === c ? 'hz me' : 'hz' }, x))), h('span', { class: 'ws' }, w.s), h('span', { class: 'wg' }, w.g));
const markEl = g => h('span', { class: 'mark m' + g, html: ic(g === 1 ? 'x' : g === 2 ? 'd' : 'o', 96) });
