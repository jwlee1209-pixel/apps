// 시험용으로 지어낸 밤들. 실제 사람의 기록이 아니다
//  made(오늘 id, 며칠) → 하룻밤 기록 배열. 술·옆으로 자기·유튜브에 따라 코골이와 깬 수가 달라지게 꾸몄다
const MIN = 60000, HOUR = 3600000;
const p2 = n => String(n).padStart(2, '0');
const dateOf = id => { const [y, m, d] = id.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (id, n) => { const d = dateOf(id); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
function made(today, days, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
  for (let k = days; k >= 1; k--) {
    const id = add(today, -k), z = +dateOf(id), bed = z + (22.6 + rnd() * 0.9) * HOUR, up = z + (30.4 + rnd() * 0.7) * HOUR, tags = [];
    if (rnd() < 0.35) tags.push('alcohol'); if (rnd() < 0.5) tags.push('side'); if (rnd() < 0.45) tags.push('water'); if (rnd() < 0.4) tags.push('tube'); if (rnd() < 0.3) tags.push('coffee');
    const wet = tags.includes('water'), drunk = tags.includes('alcohol'), side = tags.includes('side'), wake = 1 + (wet ? 1 : 0) + (rnd() < 0.4 ? 1 : 0), ev = [{ t: bed + 1000, k: 'calm', first: 1 }], wc = Math.min(wake, wet ? 2 : rnd() < 0.6 ? 1 : 0);
    for (let w = 0; w < wake; w++) { const t = bed + (1.6 + w * 2.1 + rnd() * 0.8) * HOUR; if (w < wc) ev.push({ t, k: 'wc' }, { t: t + 4 * MIN, k: 'back' }); else ev.push({ t, k: 'calm' }); }
    const min = [], gap = [], N = Math.floor((up - bed) / MIN), base = (drunk ? 0.5 : 0.22) * (side ? 0.6 : 1);
    for (let i = 0; i < N; i++) {
      const u = i / N, part = Math.max(0, Math.sin(u * Math.PI * 3.1 + k) * 0.5 + 0.5), away = i < 20, sn = away ? 0 : Math.round(60 * base * part * (0.6 + rnd() * 0.8)), g = sn > 14 && rnd() < (drunk ? 0.09 : 0.035) ? 1 : 0;
      min.push([i, away ? 0 : 60, away ? 60 : 0, -62, Math.min(60, sn), Math.round(sn / 1.5), g]); if (g) gap.push([bed + i * MIN + 20000, 11 + Math.round(rnd() * 24), 6 + Math.round(rnd() * 9)]);
    }
    out.push({ id, bed, up, earAt: bed, ev, ear: { min, gap }, am: { q: Math.max(1, Math.min(5, 5 - wake + (drunk ? -1 : 1))), sol: [5, 15, 30][Math.floor(rnd() * 3)], wake, wc, waso: wake * 15 > 60 ? 60 : [0, 15, 30, 60][wake] || 60, tags, sleepy: drunk ? 2 : 1, at: up + 10 * MIN } });
  }
  return out;
}
module.exports = { made, add };
