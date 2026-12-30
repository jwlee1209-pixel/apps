// ───────────────────────── 하룻밤의 기록 ─────────────────────────
// { id 저녁 날짜, bed 잠자리에 든 때, up 일어난 때, goal 그날의 할 일 id, ev: [{ t, k }], ear: { min: [[분, 들은 초, 소리를 튼 초, 방의 크기, 코 곤 초, 코 곤 수, 끊긴 수]…], gap: [[때, 초, 돌아온 소리가 커진 정도]…] }, am: 아침에 적은 것 }
//  k: calm 다시 잠들기를 누름 · wc 화장실에 감 · back 돌아옴 · hard 잠이 안 온다고 누름 · sit 잠깐 일어나 앉음 · hide 화면이 꺼지거나 다른 앱으로 감 · show 돌아옴
//  am: { q 잠의 느낌 1~5, sol 잠드는 데 걸린 분, wake 깬 수, wc 화장실, waso 깨어 있던 분, tags: [술 alcohol, 커피 coffee, 늦은 물·국물 water, 야식 snack, 낮잠 nap, 유튜브 tube, 옆으로 잠 side, 양압기 pap, 머리 아픔 head, 입 마름 dry], sleepy 낮 졸림 0~3 }
const AWAY = 25;      // 앞의 누름에서 이만큼(분) 안에 또 누르면 아직 깨어 있던 것으로 본다
const newNight = id => ({ id, ev: [] });
// 누른 자취를 깬 때마다 묶는다 → [{ a 첫 누름, b 마지막 누름, wc 화장실에 갔는지 }]
function wakesOf(n) {
  const out = [];
  for (const e of (n.ev || []).filter(e => ['calm', 'wc', 'back', 'hard', 'sit'].includes(e.k)).sort((x, y) => x.t - y.t)) {
    if (e.first) continue;                                                      // 처음 누울 때 튼 소리
    const w = out[out.length - 1];
    if (w && e.t - w.b <= AWAY * MIN) { w.b = e.t; if (e.k === 'wc') w.wc++; } else out.push({ a: e.t, b: e.t, wc: e.k === 'wc' ? 1 : 0 });
  }
  return out;
}
// 아침 기록의 처음 값: 깬 때마다 마지막 누름 뒤 10분쯤 더 깨어 있었다고 어림한다
function guessOf(n) {
  const w = wakesOf(n);
  return { wake: w.length, wc: w.reduce((a, x) => a + x.wc, 0), waso: Math.round(w.reduce((a, x) => a + (x.b - x.a) / MIN + 10, 0) / 5) * 5 };
}
const earOf = n => {
  const e = n.ear;
  if (!e || !e.min || !e.min.length) return null;
  const heard = e.min.reduce((a, m) => a + m[1], 0) / 60, masked = e.min.reduce((a, m) => a + m[2], 0) / 60, snore = e.min.reduce((a, m) => a + m[4], 0) / 60;
  if (heard < 20) return null;                                                  // 스무 분도 듣지 못했으면 말하지 않는다
  return { heard, masked, snore, gaps: (e.gap || []).length, longest: (e.gap || []).reduce((a, g) => Math.max(a, g[1]), 0) };
};
// 잠자리에 있던 시간 등. 적지 않은 것은 null
function sumOf(n) {
  const a = n.am || {}, g = guessOf(n), done = !!n.am, tib = n.bed && n.up ? (n.up - n.bed) / MIN : null;
  const wake = done ? a.wake : g.wake, wc = done ? a.wc : g.wc, sol = done ? a.sol : null, waso = done ? a.waso : null;
  const tst = tib != null && done ? Math.max(0, tib - (sol || 0) - (waso || 0)) : null;
  return { tib, wake, wc, sol, waso, tst, se: tst != null && tib > 0 ? Math.round(tst / tib * 100) : null, q: a.q || 0, ear: earOf(n), done };
}
// 코골이를 slot 분씩 묶는다: [{ at 처음부터의 분, snore 코 곤 비율 0~1, heard 들은 비율, gap }]
function slotsOf(n, slot = 10) {
  const e = n.ear, out = [];
  if (!e || !e.min) return out;
  for (const [i, sec, , , sn, , gp] of e.min) { const k = Math.floor(i / slot), s = out[k] || (out[k] = { at: k * slot, sn: 0, sec: 0, gp: 0 }); s.sn += sn; s.sec += sec; s.gp += gp; }
  return out.filter(Boolean).map(s => ({ at: s.at, snore: s.sec ? Math.min(1, s.sn / s.sec) : 0, heard: s.sec / (slot * 60), gap: s.gp }));
}
// 코골이가 가장 잦던 한 시간의 가운데 때
function peakOf(n) {
  const s = slotsOf(n); let best = null;
  for (let i = 0; i + 5 < s.length; i++) { const v = s.slice(i, i + 6).reduce((a, x) => a + x.snore, 0); if (!best || v > best.v) best = { v, at: s[i].at + 30 }; }
  return best && best.v > 0.3 ? n.earAt + best.at * MIN : null;
}
// 지난밤을 두세 마디로
function tellNight(n) {
  const s = sumOf(n), out = [], e = s.ear;
  if (s.tib != null) out.push(`${lenText(s.tib)} 누워 있었고, ${s.wake ? `${times(s.wake)} 깼어요` : '한 번도 깨지 않았어요'}.${s.wc ? ` 화장실은 ${times(s.wc)}.` : ''}`);
  if (e) {
    const p = peakOf(n);
    out.push(e.snore >= 1 ? `코골이는 ${lenText(e.snore)}${p ? `, ${clockText(Math.round(minOf(p) / 30) * 30)}쯤 가장 잦았어요` : '이에요'}.` : '코골이는 거의 들리지 않았어요.');
    if (e.gaps) out.push(`코를 골다 10초 넘게 끊겼다 이어진 것이 ${times(e.gaps)}, 가장 긴 것은 ${Math.round(e.longest)}초예요.`);
  }
  return out;
}
