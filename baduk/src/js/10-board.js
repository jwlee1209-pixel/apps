// ───────────────────────── 바둑판 그림(SVG) ─────────────────────────
// 나무 바탕·줄·화점·좌표(위 A~, 왼쪽 숫자), 돌(빛을 넣은 둥근 돌과 그림자), 마지막 수(인주빛 점), 수 번호,
// 덧그림: 집 주인(작은 네모), 죽은 돌(흐리게 + ×), 추천 수(A·B·C 동그라미), 놓을 자리 미리 보기, 배우기 표시(○ △ × 글자).
// 손가락: 누른 곳에서 가장 가까운 교차점(판 밖 반 칸까지). 키보드: 화살표로 옮기고 Enter·Space 로 둔다.
const HINT_COLORS = ['#2F6FDE', '#1E9A57', '#D9822B'];
function starPoints(n) {
  if (n === 19) return [3, 9, 15].flatMap(y => [3, 9, 15].map(x => [x, y]));
  if (n === 13) return [[3, 3], [9, 3], [6, 6], [3, 9], [9, 9]];
  if (n === 9) return [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]];
  if (n === 7) return [[3, 3]];
  return [];
}
let boardSeq = 0;
class BoardView {
  constructor({ n, coords = true, onTap = null, label = '바둑판' }) {
    this.n = n; this.coords = coords; this.onTap = onTap;
    // 왼쪽·위는 좌표 자리, 오른쪽·아래는 돌 반지름만큼
    this.U = 40; this.M = coords ? 46 : 26; this.E = 26;
    this.S = (n - 1) * this.U + this.M + this.E;
    this.id = 'bd' + (++boardSeq);
    this.cursor = null; this.hoverColor = 0; this.pos = null; this.opts = {};
    const S = this.S;
    this.svg = s('svg', { class: 'board', viewBox: `0 0 ${S} ${S}`, role: 'img', 'aria-label': label });
    const defs = s('defs', null,
      s('radialGradient', { id: this.id + 'b', cx: '35%', cy: '30%', r: '70%' }, s('stop', { offset: '0', 'stop-color': '#6a6a6a' }), s('stop', { offset: '.45', 'stop-color': '#262626' }), s('stop', { offset: '1', 'stop-color': '#050505' })),
      s('radialGradient', { id: this.id + 'w', cx: '35%', cy: '30%', r: '75%' }, s('stop', { offset: '0', 'stop-color': '#ffffff' }), s('stop', { offset: '.6', 'stop-color': '#efede6' }), s('stop', { offset: '1', 'stop-color': '#c9c5ba' })),
      s('linearGradient', { id: this.id + 'k', x1: '0', y1: '0', x2: '1', y2: '1' }, s('stop', { offset: '0', 'stop-color': 'var(--wood)' }), s('stop', { offset: '1', 'stop-color': 'var(--wood-2)' })));
    const bg = s('rect', { x: 0, y: 0, width: S, height: S, rx: 10, fill: `url(#${this.id}k)` });
    const grid = s('g', { stroke: 'var(--grid)', 'stroke-width': 1.3, 'stroke-linecap': 'square' });
    const a = this.M, b = this.M + (n - 1) * this.U;
    for (let i = 0; i < n; i++) {
      const v = this.M + i * this.U, edge = i === 0 || i === n - 1;
      grid.append(s('line', { x1: a, y1: v, x2: b, y2: v, 'stroke-width': edge ? 2.2 : 1.3 }), s('line', { x1: v, y1: a, x2: v, y2: b, 'stroke-width': edge ? 2.2 : 1.3 }));
    }
    for (const [x, y] of starPoints(n)) grid.append(s('circle', { cx: this.M + x * this.U, cy: this.M + y * this.U, r: 4.6, fill: 'var(--grid)', stroke: 'none' }));
    const lab = s('g', { fill: 'var(--grid)', 'font-size': 17, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'system-ui, sans-serif', opacity: '.78' });
    if (coords) for (let i = 0; i < n; i++) {
      const v = this.M + i * this.U;
      lab.append(s('text', { x: v, y: this.M - 22 }, COLS[i]), s('text', { x: this.M - 26, y: v + 6 }, String(n - i)));
    }
    this.gStones = s('g'); this.gOver = s('g'); this.gTop = s('g', { 'pointer-events': 'none' });
    this.svg.append(defs, bg, grid, lab, this.gStones, this.gOver, this.gTop);
    this.el = h('div', { class: 'boardwrap', tabindex: '0' });
    this.el.append(this.svg);
    // 누르기
    let down = null;
    this.svg.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
    this.svg.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 14) return;
      const p = this.pointAt(e.clientX, e.clientY);
      if (p > 0 && this.onTap) this.onTap(p);
    });
    this.svg.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || !this.hoverColor) return;
      const p = this.pointAt(e.clientX, e.clientY);
      if (p !== this.hoverP) { this.hoverP = p; this.drawTop(); }
    });
    this.svg.addEventListener('pointerleave', () => { if (this.hoverP) { this.hoverP = 0; this.drawTop(); } });
    this.el.addEventListener('keydown', e => {
      const k = e.key;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(k)) return;
      e.preventDefault();
      const P = this.pos || new Pos(n);
      if (!this.cursor) this.cursor = P.pt((n / 2) | 0, (n / 2) | 0);
      let [x, y] = P.xy(this.cursor);
      if (k === 'ArrowLeft') x = Math.max(0, x - 1); else if (k === 'ArrowRight') x = Math.min(n - 1, x + 1);
      else if (k === 'ArrowUp') y = Math.max(0, y - 1); else if (k === 'ArrowDown') y = Math.min(n - 1, y + 1);
      else { if (this.onTap) this.onTap(this.cursor); return; }
      this.cursor = P.pt(x, y);
      this.drawTop();
    });
    this.el.addEventListener('blur', () => { this.cursor = null; this.drawTop(); });
  }
  xyOf(p) { const W = this.n + 2; return [this.M + (p % W - 1) * this.U, this.M + (((p / W) | 0) - 1) * this.U]; }
  pointAt(cx, cy) {
    const r = this.svg.getBoundingClientRect(), k = this.S / r.width;
    const x = Math.round(((cx - r.left) * k - this.M) / this.U), y = Math.round(((cy - r.top) * k - this.M) / this.U);
    if (x < 0 || y < 0 || x >= this.n || y >= this.n) return 0;
    return (y + 1) * (this.n + 2) + (x + 1);
  }
  stone(p, c, extra = {}) {
    const [x, y] = this.xyOf(p), r = this.U * 0.48;
    return s('g', { opacity: extra.opacity },
      s('circle', { cx: x + 1.6, cy: y + 2.4, r, fill: 'rgba(40,25,5,.35)' }),
      s('circle', { cx: x, cy: y, r, fill: `url(#${this.id}${c === BLACK ? 'b' : 'w'})`, stroke: c === WHITE ? 'rgba(0,0,0,.28)' : 'none', 'stroke-width': 1 }));
  }
  // opts: last, numbers(Map 점→번호), owner(배열 −1~1), dead(Set), hints([{p,label}]), marks([{p,t,color}]), ghost({p,c}), better(점)
  draw(pos, opts = {}) {
    this.pos = pos; this.opts = opts;
    const { gStones, gOver } = this;
    gStones.textContent = ''; gOver.textContent = '';
    const n = this.n, W = n + 2, U = this.U, dead = opts.dead || new Set();
    for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) {
      const p = y * W + x, c = pos.col[p];
      if (c === BLACK || c === WHITE) gStones.append(this.stone(p, c, { opacity: dead.has(p) ? 0.42 : null }));
    }
    // 집 주인
    if (opts.owner) {
      for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) {
        const p = y * W + x, o = opts.owner[p], c = pos.col[p];
        if (Math.abs(o) < 0.22) continue;
        const own = o > 0 ? BLACK : WHITE;
        if ((c === BLACK || c === WHITE) && c === own && !dead.has(p)) continue;
        // 확실할수록 크고 진하게
        const [cx, cy] = this.xyOf(p), a = U * (0.16 + 0.22 * Math.min(1, Math.abs(o)));
        gOver.append(s('rect', { x: cx - a / 2, y: cy - a / 2, width: a, height: a, rx: 2, fill: own === BLACK ? '#151515' : '#FBFAF6', stroke: own === WHITE ? 'rgba(0,0,0,.35)' : 'none', opacity: Math.min(0.95, 0.4 + Math.abs(o) * 0.55) }));
      }
    }
    for (const p of dead) {
      const [cx, cy] = this.xyOf(p), a = U * 0.17, col = pos.col[p] === BLACK ? '#F6F5F1' : '#1A1A1A';
      gOver.append(s('path', { d: `M${cx - a} ${cy - a}L${cx + a} ${cy + a}M${cx + a} ${cy - a}L${cx - a} ${cy + a}`, stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round' }));
    }
    // 수 번호
    if (opts.numbers) for (const [p, k] of opts.numbers) {
      const c = pos.col[p];
      if (c !== BLACK && c !== WHITE) continue;
      const [cx, cy] = this.xyOf(p);
      gOver.append(s('text', { x: cx, y: cy + 6.5, 'text-anchor': 'middle', 'font-size': k >= 100 ? 15 : 18, 'font-weight': 800, 'font-family': 'system-ui, sans-serif', fill: c === BLACK ? '#F6F5F1' : '#1A1A1A' }, String(k)));
    }
    // 마지막 수
    if (opts.last && !opts.numbers && (pos.col[opts.last] === BLACK || pos.col[opts.last] === WHITE)) {
      const [cx, cy] = this.xyOf(opts.last);
      gOver.append(s('circle', { cx, cy, r: U * 0.17, fill: 'var(--mark)', stroke: pos.col[opts.last] === BLACK ? '#F6F5F1' : 'none', 'stroke-width': 1.5 }));
    }
    // 더 좋았던 수(복기)
    if (opts.better) {
      const [cx, cy] = this.xyOf(opts.better);
      gOver.append(s('circle', { cx, cy, r: U * 0.44, fill: 'none', stroke: '#1E9A57', 'stroke-width': 4, 'stroke-dasharray': '6 4' }));
    }
    // 추천 수
    (opts.hints || []).forEach((hn, i) => {
      if (!hn.p) return;
      const [cx, cy] = this.xyOf(hn.p), col = HINT_COLORS[i % 3];
      gOver.append(s('circle', { cx, cy, r: U * 0.44, fill: col, opacity: 0.88 }),
        s('text', { x: cx, y: cy + 7, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 900, 'font-family': 'system-ui, sans-serif', fill: '#fff' }, hn.label));
    });
    // 배우기 표시
    for (const m of opts.marks || []) {
      const [cx, cy] = this.xyOf(m.p), c = pos.col[m.p], col = m.color || (c === BLACK ? '#F6F5F1' : c === WHITE ? '#1A1A1A' : 'var(--accent)');
      const r = U * 0.26;
      if (m.t === '○') gOver.append(s('circle', { cx, cy, r, fill: 'none', stroke: col, 'stroke-width': 3.4 }));
      else if (m.t === '△') gOver.append(s('path', { d: `M${cx} ${cy - r}L${cx + r * 0.95} ${cy + r * 0.7}L${cx - r * 0.95} ${cy + r * 0.7}Z`, fill: 'none', stroke: col, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }));
      else if (m.t === '×') gOver.append(s('path', { d: `M${cx - r} ${cy - r}L${cx + r} ${cy + r}M${cx + r} ${cy - r}L${cx - r} ${cy + r}`, stroke: col, 'stroke-width': 3.4, 'stroke-linecap': 'round' }));
      else if (m.t === '□') gOver.append(s('rect', { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r, fill: 'none', stroke: col, 'stroke-width': 3.2 }));
      else gOver.append(s('text', { x: cx, y: cy + 7, 'text-anchor': 'middle', 'font-size': 21, 'font-weight': 900, fill: col, 'font-family': 'system-ui, sans-serif' }, m.t));
    }
    this.drawTop();
  }
  // 미리 보기 돌·키보드 자리
  drawTop() {
    const g = this.gTop;
    g.textContent = '';
    const o = this.opts || {};
    const ghost = o.ghost || (this.hoverP && this.hoverColor && this.pos && this.pos.col[this.hoverP] === EMPTY ? { p: this.hoverP, c: this.hoverColor } : null);
    if (ghost && ghost.p) g.append(this.stone(ghost.p, ghost.c, { opacity: 0.55 }));
    if (this.cursor) {
      const [cx, cy] = this.xyOf(this.cursor), a = this.U * 0.5;
      g.append(s('rect', { x: cx - a, y: cy - a, width: 2 * a, height: 2 * a, rx: 6, fill: 'none', stroke: '#E2A93B', 'stroke-width': 3.5 }));
    }
  }
}
// 작은 판 그림(첫 화면의 이어 두기·지난 대국 목록): 돌만
function miniBoard(n, setup, moves, size = 86) {
  const pos = buildPos({ n, setup, moves });
  const U = 10, M = 6, S = (n - 1) * U + 2 * M;
  const g = s('svg', { viewBox: `0 0 ${S} ${S}`, width: size, height: size, 'aria-hidden': 'true' });
  g.append(s('rect', { width: S, height: S, fill: 'var(--wood)' }));
  for (let i = 0; i < n; i++) { const v = M + i * U; g.append(s('line', { x1: M, y1: v, x2: S - M, y2: v, stroke: 'var(--grid)', 'stroke-width': 0.6 }), s('line', { x1: v, y1: M, x2: v, y2: S - M, stroke: 'var(--grid)', 'stroke-width': 0.6 })); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = pos.col[pos.pt(x, y)];
    if (c === BLACK || c === WHITE) g.append(s('circle', { cx: M + x * U, cy: M + y * U, r: U * 0.47, fill: c === BLACK ? '#151515' : '#F6F5F1', stroke: c === WHITE ? '#777' : 'none', 'stroke-width': 0.6 }));
  }
  return g;
}
