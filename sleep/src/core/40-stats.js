// ───────────────────────── 여러 밤을 견주기 ─────────────────────────
const mean = a => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
const r1 = v => (v == null ? null : Math.round(v * 10) / 10);
// 잠자리에 들었던 밤만(낮잠은 빼고), 날짜 차례로
const slept = nights => nights.filter(n => n.bed && !n.nap).sort((a, b) => (a.id < b.id ? -1 : 1));
function avgOf(nights) {
  const s = nights.map(sumOf), up = nights.filter(n => n.up).map(n => minOf(n.up)), bed = nights.filter(n => n.bed).map(n => mod(minOf(n.bed) + 720, DAYM));
  const heard = s.filter(x => x.ear), h = heard.reduce((a, x) => a + x.ear.heard, 0) / 60;
  return { n: nights.length, tib: mean(s.map(x => x.tib)), tst: mean(s.map(x => x.tst)), se: mean(s.map(x => x.se)), wake: r1(mean(s.map(x => x.wake))), wc: r1(mean(s.map(x => x.wc))), q: r1(mean(s.map(x => x.q || null))),
    snore: mean(heard.map(x => x.ear.snore)), gaps: r1(mean(heard.map(x => x.ear.gaps))), gapHour: h >= 1 ? r1(heard.reduce((a, x) => a + x.ear.gaps, 0) / h) : null, heardN: heard.length, bed: bed.length ? mod(mean(bed) - 720, DAYM) : null, up: up.length ? mean(up) : null };
}
// 그 일을 한 밤과 안 한 밤: 셋씩은 있어야 견준다. 차이가 뚜렷하지 않으면 말하지 않는다
const PAIRS = [
  { tag: 'alcohol', yes: '술 마신 밤', no: '안 마신 밤' }, { tag: 'side', yes: '옆으로 잔 밤', no: '그러지 않은 밤' }, { tag: 'water', yes: '물·국물 마신 밤', no: '안 마신 밤' },
  { tag: 'tube', yes: '유튜브 본 밤', no: '안 본 밤' }, { tag: 'coffee', yes: '오후 커피 마신 밤', no: '안 마신 밤' }, { tag: 'pap', yes: '양압기 쓴 밤', no: '안 쓴 밤' }];
const MEAS = [
  { id: 'snore', name: '코골이', get: s => (s.ear ? s.ear.snore : null), big: 20, show: v => lenText(v) },
  { id: 'gaps', name: '끊겼다 이어진 수', get: s => (s.ear ? s.ear.gaps : null), big: 3, show: v => `${r1(v)}번` },
  { id: 'wc', name: '화장실', get: s => (s.done ? s.wc : null), big: 0.7, show: v => `${r1(v)}번` },
  { id: 'wake', name: '깬 수', get: s => (s.done ? s.wake : null), big: 0.7, show: v => `${r1(v)}번` }];
function comparisons(nights) {
  const N = nights.filter(n => n.am && n.bed).slice(-42), out = [];
  for (const p of PAIRS) {
    const A = N.filter(n => tag(n, p.tag)), B = N.filter(n => !tag(n, p.tag));
    if (A.length < 3 || B.length < 3) continue;
    for (const m of MEAS) {
      const a = A.map(n => m.get(sumOf(n))).filter(v => v != null), b = B.map(n => m.get(sumOf(n))).filter(v => v != null);
      if (a.length < 3 || b.length < 3) continue;
      const x = mean(a), y = mean(b), sd = Math.sqrt((mean(a.map(v => (v - x) ** 2)) + mean(b.map(v => (v - y) ** 2))) / 2) || 0.001;
      if (Math.abs(x - y) < m.big || Math.abs(x - y) / sd < 0.8) continue;       // 들쭉날쭉한 폭보다 작은 차이는 우연일 수 있다
      out.push({ tag: p.tag, m: m.id, yes: p.yes, no: p.no, name: m.name, a: x, b: y, na: a.length, nb: b.length, aText: m.show(x), bText: m.show(y), size: Math.abs(x - y) / sd });
    }
  }
  return out.sort((p, q) => q.size - p.size).slice(0, 4);
}
// 지난주와 이번 주
function weekTrend(nights, today) {
  const cut = addDays(today, -7), old = addDays(today, -14), D = slept(nights).filter(n => n.am), now = D.filter(n => n.id > cut), was = D.filter(n => n.id > old && n.id <= cut);
  return now.length >= 3 && was.length >= 3 ? { now: avgOf(now), was: avgOf(was) } : null;
}
