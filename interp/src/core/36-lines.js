// ───────────────────────── 상황별 예시 문구: 내가 먼저 꺼내거나 말을 이을 때 누르는 말 ─────────────────────────
// 글은 src/data/lines.txt: [상황] 아래에 ‘# 묶음 이름’과 ‘우리말 | 다섯 말’. 첫 묶음의 앞쪽이 그 자리에서 가장 먼저 쓸 말이다
const LINES = (() => {
  const out = {};
  let gs = null;
  for (const l of D_LINES.trim().split('\n')) {
    const m = /^\[(\w+)\]$/.exec(l.trim());
    if (!l.trim()) continue;
    if (m) gs = out[m[1]] = [];
    else if (l[0] === '#') gs.push({ name: l.slice(1).trim(), list: [] });
    else { const [ko, fo] = l.split('|'); gs[gs.length - 1].list.push({ tag: '', fo: squash(fo), ko: squash(ko) }); }
  }
  return out;
})();
const linesOf = id => (LINES[sitOf(id).id] || LINES.daily).map(g => ({ name: g.name, list: g.list.map(optOf) }));
