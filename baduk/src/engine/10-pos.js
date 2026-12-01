// ───────────────────────── 바둑판(규칙) ─────────────────────────
// 화면과 AI(작업자)가 함께 쓰는 빠른 판. 둘레를 한 줄 더 둔 (n+2)×(n+2) 배열에 돌을 두고, 이어진 돌(사슬)마다
// 가짜 활로(돌과 빈 점이 맞닿은 수)와 그 번호의 합·제곱 합을 들고 다닌다 — 활로가 하나뿐인지(단수)를 바로 안다
// (가짜 활로 수 × 제곱 합 = 합² 이면 모든 가짜 활로가 같은 점).
//  · 자충수(둘 곳에 활로가 없고 따내지도 못하는 수)는 둘 수 없고, 패는 바로 되따낼 수 없다(한 점 따낸 한 점이 단수일 때).
//  · 점 번호 p = (y+1)·(n+2) + (x+1), x 는 왼쪽부터, y 는 위부터(0부터). 한 수 쉼은 PASS(0 — 판 밖 점).
const EMPTY = 0, BLACK = 1, WHITE = 2, EDGE = 3, PASS = 0;

class Pos {
  constructor(n) {
    this.n = n;
    const W = this.W = n + 2, S = this.S = W * W;
    this.col = new Uint8Array(S);
    this.head = new Int16Array(S);
    this.next = new Int16Array(S);
    this.size = new Int16Array(S);
    this.libs = new Int16Array(S);
    this.lsum = new Int32Array(S);
    this.lsq = new Int32Array(S);
    this.empt = new Int16Array(n * n);
    this.epos = new Int16Array(S);
    this.mark = new Int32Array(S);   // 겹치지 않게 세기용 도장
    this.stamp = 1;
    this.ne = 0;
    this.ko = 0; this.toPlay = BLACK; this.passes = 0; this.last = 0; this.last2 = 0; this.moves = 0;
    this.cap = [0, 0, 0];             // 색마다 따낸 돌 수
    this.alist = [];                  // 단수일 수 있는 사슬의 돌(둘 때 곁의 사슬만 새로 단수가 된다 — 플레이아웃이 판 전체 단수를 본다)
    for (let i = 0; i < S; i++) {
      const x = i % W, y = (i / W) | 0;
      this.col[i] = x === 0 || y === 0 || x === W - 1 || y === W - 1 ? EDGE : EMPTY;
    }
    for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) { const p = y * W + x; this.epos[p] = this.ne; this.empt[this.ne++] = p; }
  }
  copyFrom(o) {
    this.col.set(o.col); this.head.set(o.head); this.next.set(o.next); this.size.set(o.size);
    this.libs.set(o.libs); this.lsum.set(o.lsum); this.lsq.set(o.lsq); this.empt.set(o.empt); this.epos.set(o.epos);
    this.ne = o.ne; this.ko = o.ko; this.toPlay = o.toPlay; this.passes = o.passes; this.last = o.last; this.last2 = o.last2; this.moves = o.moves;
    this.cap[1] = o.cap[1]; this.cap[2] = o.cap[2];
    this.alist = o.alist.slice();
    return this;
  }
  clone() { return new Pos(this.n).copyFrom(this); }
  pt(x, y) { return (y + 1) * this.W + (x + 1); }
  xy(p) { return [p % this.W - 1, ((p / this.W) | 0) - 1]; }
  onBoard(p) { return p > 0 && p < this.S && this.col[p] !== EDGE; }

  // 사슬 h(대표점)가 단수면 그 활로, 아니면 0
  atariLib(h) {
    const l = this.libs[h];
    if (l <= 0) return 0;
    const s = this.lsum[h];
    return l * this.lsq[h] === s * s ? s / l : 0;
  }
  addLib(h, p) { this.libs[h]++; this.lsum[h] += p; this.lsq[h] += p * p; }
  remLib(h, p) { this.libs[h]--; this.lsum[h] -= p; this.lsq[h] -= p * p; }

  // 사슬 h 의 참 활로 수(겹치지 않게). max 까지만 센다
  libCount(h, max = 999) {
    const st = ++this.stamp, W = this.W, col = this.col, mark = this.mark;
    let k = 0, s = h;
    do {
      for (let d = 0; d < 4; d++) {
        const q = d === 0 ? s + 1 : d === 1 ? s - 1 : d === 2 ? s + W : s - W;
        if (col[q] === EMPTY && mark[q] !== st) { mark[q] = st; if (++k >= max) return k; }
      }
      s = this.next[s];
    } while (s !== h);
    return k;
  }
  // 사슬 h 의 활로 목록
  libList(h) {
    const st = ++this.stamp, W = this.W, col = this.col, mark = this.mark, out = [];
    let s = h;
    do {
      for (let d = 0; d < 4; d++) {
        const q = d === 0 ? s + 1 : d === 1 ? s - 1 : d === 2 ? s + W : s - W;
        if (col[q] === EMPTY && mark[q] !== st) { mark[q] = st; out.push(q); }
      }
      s = this.next[s];
    } while (s !== h);
    return out;
  }
  // 사슬 h 의 돌 목록
  stones(h) { const out = []; let s = h; do { out.push(s); s = this.next[s]; } while (s !== h); return out; }

  // 둘 수 있나: 빈 점·패 자리 아님·자충수 아님(따내는 수는 된다)
  legal(p, c) {
    if (p === PASS) return true;
    if (this.col[p] !== EMPTY || p === this.ko) return false;
    const W = this.W, col = this.col;
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      const k = col[q];
      if (k === EMPTY) return true;
      if (k === EDGE) continue;
      const a = this.atariLib(this.head[q]);
      if (k === c) { if (a !== p) return true; } else if (a === p) return true;
    }
    return false;
  }

  removeEmpty(p) { const i = this.epos[p], l = this.empt[--this.ne]; this.empt[i] = l; this.epos[l] = i; }
  addEmpty(p) { this.epos[p] = this.ne; this.empt[this.ne++] = p; }

  // 둔다(둘 수 있는 수라고 본다). 따낸 돌 수
  play(p, c = this.toPlay) {
    if (p === PASS) { this.pass(); return 0; }
    const W = this.W, col = this.col, head = this.head, o = 3 - c;
    this.removeEmpty(p);
    col[p] = c; head[p] = p; this.next[p] = p; this.size[p] = 1; this.libs[p] = 0; this.lsum[p] = 0; this.lsq[p] = 0;
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      const k = col[q];
      if (k === EMPTY) this.addLib(p, q);
      else if (k !== EDGE) this.remLib(head[q], p);
    }
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      if (col[q] === c) { const a = head[q], b = head[p]; if (a !== b) this.merge(a, b); }
    }
    let capN = 0, capP = 0;
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      if (col[q] === o) { const h = head[q]; if (this.libs[h] === 0) { capN += this.size[h]; capP = q; this.capture(h); } }
    }
    const hp = head[p];
    this.ko = capN === 1 && this.size[hp] === 1 && this.libs[hp] === 1 ? capP : 0;
    // 새로 단수가 된 사슬(둔 돌의 사슬과 곁의 상대 사슬)
    this.noteAtari(p);
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      if (col[q] === o) this.noteAtari(q);
    }
    this.cap[c] += capN;
    this.last2 = this.last; this.last = p; this.passes = 0; this.moves++; this.toPlay = o;
    return capN;
  }
  noteAtari(q) {
    const h = this.head[q];
    if (!this.atariLib(h)) return;
    const L = this.alist;
    for (let i = 0; i < L.length; i++) if (this.head[L[i]] === h && this.col[L[i]] === this.col[q]) return;
    L.push(q);
  }
  // 지금 단수인 사슬의 돌 목록(지난 것은 지운다)
  ataris() {
    const L = this.alist, col = this.col;
    let k = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i], c = col[q];
      if ((c === BLACK || c === WHITE) && this.atariLib(this.head[q])) {
        let dup = false;
        for (let j = 0; j < k; j++) if (this.head[L[j]] === this.head[q]) { dup = true; break; }
        if (!dup) L[k++] = q;
      }
    }
    L.length = k;
    return L;
  }
  pass() { this.ko = 0; this.passes++; this.last2 = this.last; this.last = PASS; this.moves++; this.toPlay = 3 - this.toPlay; }
  merge(a, b) {
    if (this.size[a] < this.size[b]) { const t = a; a = b; b = t; }
    let s = b;
    do { this.head[s] = a; s = this.next[s]; } while (s !== b);
    const na = this.next[a]; this.next[a] = this.next[b]; this.next[b] = na;
    this.size[a] += this.size[b]; this.libs[a] += this.libs[b]; this.lsum[a] += this.lsum[b]; this.lsq[a] += this.lsq[b];
  }
  capture(h) {
    const W = this.W, col = this.col;
    let s = h;
    do { col[s] = EMPTY; this.addEmpty(s); s = this.next[s]; } while (s !== h);
    s = h;
    do {
      for (let d = 0; d < 4; d++) {
        const q = d === 0 ? s + 1 : d === 1 ? s - 1 : d === 2 ? s + W : s - W;
        const k = col[q];
        if (k === BLACK || k === WHITE) this.addLib(this.head[q], s);
      }
      s = this.next[s];
    } while (s !== h);
  }
  // 놓기만(접바둑·문제 놓기): 둘 차례·수 번호는 그대로
  put(p, c) { const t = this.toPlay, m = this.moves, l = this.last, l2 = this.last2, cp = this.cap[c]; this.play(p, c); this.toPlay = t; this.moves = m; this.last = l; this.last2 = l2; this.cap[c] = cp; this.ko = 0; }

  // c 의 눈 같은 곳: 네 이웃이 c 나 판 밖, 대각선의 상대 돌이 가장자리면 0개·안쪽이면 1개까지
  isEye(p, c) {
    const W = this.W, col = this.col;
    if (col[p] !== EMPTY) return false;
    for (let d = 0; d < 4; d++) {
      const k = col[d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W];
      if (k !== c && k !== EDGE) return false;
    }
    let bad = 0, edge = 0;
    for (let d = 0; d < 4; d++) {
      const k = col[d === 0 ? p + W + 1 : d === 1 ? p + W - 1 : d === 2 ? p - W + 1 : p - W - 1];
      if (k === EDGE) edge = 1; else if (k === 3 - c) bad++;
    }
    return bad + edge < 2;
  }
  // c 가 p 에 두면 그 사슬이 단수(활로 하나)가 되나 — 따내는 수는 아니다. 단수가 되면 그 사슬 돌 수, 아니면 0
  // (플레이아웃에서 많이 불러 메모리를 새로 잡지 않는다)
  selfAtari(p, c) {
    const W = this.W, col = this.col, mark = this.mark, head = this.head;
    const st = ++this.stamp;
    let libs = 0, size = 1, h0 = 0, h1 = 0, h2 = 0;
    mark[p] = st;      // p 자체는 활로가 아니다
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      const k = col[q];
      if (k === EMPTY) { if (mark[q] !== st) { mark[q] = st; if (++libs >= 2) return 0; } }
      else if (k === 3 - c) { if (this.atariLib(head[q]) === p) return 0; }      // 따낸다
    }
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W;
      if (col[q] !== c) continue;
      const h = head[q];
      if (h === h0 || h === h1 || h === h2) continue;
      if (!h0) h0 = h; else if (!h1) h1 = h; else h2 = h;
      // 활로가 둘 넘게 다른 사슬이면 p 를 막아도 하나는 남는다 — 그래도 겹치지 않게 세어야 하므로 돌을 돈다
      size += this.size[h];
      let s = h;
      do {
        for (let e = 0; e < 4; e++) {
          const r = e === 0 ? s + 1 : e === 1 ? s - 1 : e === 2 ? s + W : s - W;
          if (col[r] === EMPTY && mark[r] !== st) { mark[r] = st; if (++libs >= 2) return 0; }
        }
        s = this.next[s];
      } while (s !== h);
    }
    return libs <= 1 ? size : 0;
  }

  // 집(면적) 세기: 돌 + 한 색으로만 둘러싸인 빈 곳. 흑 − 백(덤 빼기 전)
  areaScore(owner) {
    const n = this.n, W = this.W, col = this.col;
    let b = 0, w = 0;
    for (let y = 1; y <= n; y++) for (let x = 1; x <= n; x++) {
      const p = y * W + x, k = col[p];
      let o = 0;
      if (k === BLACK) o = 1; else if (k === WHITE) o = 2;
      else {
        let sb = 0, sw = 0;
        for (let d = 0; d < 4; d++) { const c = col[d === 0 ? p + 1 : d === 1 ? p - 1 : d === 2 ? p + W : p - W]; if (c === BLACK) sb = 1; else if (c === WHITE) sw = 1; }
        o = sb && !sw ? 1 : sw && !sb ? 2 : 0;
      }
      if (o === 1) b++; else if (o === 2) w++;
      if (owner) owner[p] = o;
    }
    return b - w;
  }
  // 판 그림(시험·디버깅): X 흑, O 백, . 빈 점
  toString() {
    const rows = [];
    for (let y = 1; y <= this.n; y++) { let r = ''; for (let x = 1; x <= this.n; x++) r += '.XO'[this.col[y * this.W + x]] + (x < this.n ? ' ' : ''); rows.push(r); }
    return rows.join('\n');
  }
  // 그림에서 판 만들기: X 흑, O 백, 그 밖(. , + 등)은 빈 점. 줄마다 빈칸은 무시
  static from(rows, toPlay = BLACK) {
    const g = rows.map(r => r.replace(/\s+/g, ''));
    const n = g.length, pos = new Pos(n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const ch = g[y][x];
      if (ch === 'X') pos.put(pos.pt(x, y), BLACK); else if (ch === 'O') pos.put(pos.pt(x, y), WHITE);
    }
    pos.toPlay = toPlay;
    return pos;
  }
}

// 좌표 이름: 가로는 A~T(I 없음), 세로는 아래에서부터 1~n(바둑 프로그램이 흔히 쓰는 꼴)
const COLS = 'ABCDEFGHJKLMNOPQRST';
function ptName(pos, p) {
  if (p === PASS) return '한 수 쉼';
  const [x, y] = pos.xy(p);
  return COLS[x] + (pos.n - y);
}
function nameToPt(pos, s) {
  const m = /^([A-HJ-T])(\d{1,2})$/i.exec(String(s).trim());
  if (!m) return -1;
  const x = COLS.indexOf(m[1].toUpperCase()), y = pos.n - +m[2];
  return x >= 0 && x < pos.n && y >= 0 && y < pos.n ? pos.pt(x, y) : -1;
}
