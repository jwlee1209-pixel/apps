// ───────────────────────── 간격 복습(FSRS-5): 잊을 만할 때 다시 묻는다 ─────────────────────────
// s 는 기억이 90%로 줄 때까지의 날수(안정), d 는 어려움 1~10. 값은 FSRS-5 의 공개된 처음 값이고 test/fsrs.json 으로 ts-fsrs 와 맞는지 본다
const FW = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DAY = 1440;                                                      // 때는 모두 ‘분’으로 적는다(1970년부터)
const recallOf = (s, days) => Math.pow(1 + (19 / 81) * Math.max(0, days) / s, -0.5);
const fsrsD0 = g => clamp(FW[4] - Math.exp(FW[5] * (g - 1)) + 1, 1, 10);
// g: 1 몰랐어요 · 2 가물가물 · 3 알았어요 · 4 아주 쉬움. c: { s, d, last } 또는 null
function fsrsNext(c, g, now) {
  if (!c) return { s: FW[g - 1], d: fsrsD0(g) };
  const days = (now - c.last) / DAY;
  let d = c.d - FW[6] * (g - 3) * (10 - c.d) / 9; d = clamp(FW[7] * fsrsD0(4) + (1 - FW[7]) * d, 1, 10);
  let s;
  if (days < 0.4) { const k = Math.exp(FW[17] * (g - 3 + FW[18])); s = c.s * (g >= 3 ? Math.max(1, k) : k); }        // 같은 날 다시 본 것
  else {
    const r = recallOf(c.s, days);
    if (g === 1) s = Math.min(c.s, FW[11] * Math.pow(c.d, -FW[12]) * (Math.pow(c.s + 1, FW[13]) - 1) * Math.exp(FW[14] * (1 - r)));
    else s = c.s * (1 + Math.exp(FW[8]) * (11 - c.d) * Math.pow(c.s, -FW[9]) * (Math.exp(FW[10] * (1 - r)) - 1) * (g === 2 ? FW[15] : 1) * (g === 4 ? FW[16] : 1));
  }
  return { s: clamp(s, 0.01, 3650), d };
}
