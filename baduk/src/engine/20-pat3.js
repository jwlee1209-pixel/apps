// ───────────────────────── 3×3 모양 ─────────────────────────
// 바둑 프로그램이 무작위 대국(플레이아웃)에서 흔히 쓰는 3×3 모양(MoGo·Pachi 계열, michi 의 목록과 같은 꼴):
// 젖힘(hane)·끊음(kiri)·나감(de)·가장자리 수. 가운데는 빈 점이고, 8 이웃(왼위·위·오른위·왼·오른·왼아래·아래·오른아래)을
// 2비트씩(0 빈 점·1 흑·2 백·3 판 밖) 묶은 16비트 번호로 표를 찾는다. 돌리기·뒤집기·색 바꾸기를 모두 넣는다.
//   X·O 돌, . 빈 점, # 판 밖, ? 아무것, x 는 X 가 아닌 것, o 는 O 가 아닌 것
const PAT3_SRC = [
  ['XOX', '...', '???'],   // 젖힘 — 감싸는 젖힘
  ['XO.', '...', '?.?'],   // 젖힘 — 끊기지 않는 젖힘
  ['XO?', 'X..', 'x.?'],   // 젖힘 — 꼬부림
  ['.O.', 'X..', '...'],   // 붙임·마늘모 붙임
  ['XO?', 'O.o', '?o?'],   // 끊음 — 지키지 않은 끊음
  ['XO?', 'O.X', '???'],   // 끊음 — 들여다본 끊음
  ['?X?', 'O.O', 'ooo'],   // 나감
  ['OX?', 'o.O', '???'],   // 날일자 끊음
  ['X.?', 'O.?', '##?'],   // 가장자리 — 몰기
  ['OX?', 'X.O', '###'],   // 가장자리 — 옆 끊음 막기
  ['?X?', 'x.O', '###'],   // 가장자리 — 옆 이음 막기
  ['?XO', 'x.x', '###'],   // 가장자리 — 내려섬
  ['?OX', 'X.O', '###'],   // 가장자리 — 끊음
];
const PAT3 = (() => {
  const T = new Uint8Array(65536);
  const rot = p => [p[2][0] + p[1][0] + p[0][0], p[2][1] + p[1][1] + p[0][1], p[2][2] + p[1][2] + p[0][2]];
  const vflip = p => [p[2], p[1], p[0]];
  const hflip = p => p.map(r => r.split('').reverse().join(''));
  const swap = p => p.map(r => r.replace(/[XOxo]/g, ch => ({ X: 'O', O: 'X', x: 'o', o: 'x' }[ch])));
  const opts = { X: [1], O: [2], '.': [0], '#': [3], '?': [0, 1, 2, 3], x: [0, 2, 3], o: [0, 1, 3] };
  const ORDER = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]];    // 8 이웃(가운데 [1,1] 빼고)
  const add = p => {
    if (p[1][1] !== '.') return;
    const each = (i, code) => {
      if (i === 8) { T[code] = 1; return; }
      const [r, c] = ORDER[i];
      for (const v of opts[p[r][c]]) each(i + 1, code | (v << (2 * i)));
    };
    each(0, 0);
  };
  for (const src of PAT3_SRC) {
    let vs = [src, rot(src)];
    vs = vs.flatMap(p => [p, vflip(p)]);
    vs = vs.flatMap(p => [p, hflip(p)]);
    vs = vs.flatMap(p => [p, swap(p)]);
    vs.forEach(add);
  }
  return T;
})();
// p 둘레 8 이웃 번호
function pat3Code(pos, p) {
  const W = pos.W, c = pos.col;
  return c[p - W - 1] | (c[p - W] << 2) | (c[p - W + 1] << 4) | (c[p - 1] << 6) | (c[p + 1] << 8) | (c[p + W - 1] << 10) | (c[p + W] << 12) | (c[p + W + 1] << 14);
}
const pat3Match = (pos, p) => pos.col[p] === EMPTY && PAT3[pat3Code(pos, p)] === 1;
