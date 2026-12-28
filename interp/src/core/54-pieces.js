// ───────────────────────── 앱 인식기의 글: 글조각 → 문장 ─────────────────────────
// 앱 인식기(src/asr)는 1.28초(인도네시아어는 0.64초)마다 글조각을 주고, 한 번 준 글은 고치지 않으며, 문장 부호와 대문자를 넣어 준다(인도네시아어는 부호 없이 작은 글자로만). 수는 모두 낱말로 적는다(→ 06-num.js 가 숫자로)
// ── 글조각을 문장으로: 부호에서, 부호 없이 길어지면 이음말이나 마디에서, 말을 쉬면 거기서. 낱말마다 들린 때를 안다 — 영어 귀 트기 v1.15 의 flowCutter 를 옮긴 것
// 부호를 주지 않는 인식기(LANG.plain, 인도네시아어)는 말을 쉰 곳과 이음말로만 끊을 수 있다 → 더 짧게 쉬어도 끊고, 덜 긴 글에서도 마디를 찾는다
const CALM = LANG.plain ? [0.9, 1.5, 2.3] : [1.7, 1.7, 3];                                             // 말이 덜 끝나 보이는 정도(openEnd 0~2)마다 기다릴 초
const LONG_RUN = LANG.plain ? [[32, 1], [24, 13], [16, 28], [11, 44]] : [[44, 1], [36, 13], [30, 26]];     // [낱말 수, 그때 끊으려면 넘어야 할 마디 점수]
// onLine(글, 문장 도중에 끊었는지)
function pieceCutter(onLine) {
  let W = [], last = 0;                                 // 아직 내보내지 않은 낱말, 마지막 글조각이 들린 때(초)
  const take = (k, open) => { const out = W.splice(0, k).filter(Boolean); if (out.some(x => nw(x) && !FILLER.has(nw(x)))) onLine(out.join(' '), !!open); };
  return {
    // 글조각 [글, 들린 때]. 낱말의 첫 조각은 ▁ 로 시작한다
    add(pieces) {
      for (const [p, at] of pieces) {
        const s = p.replace(/▁/g, ''), head = p[0] === '▁' || !W.length;
        if (LANG.plain && head && W.length) { const o = openEnd(W); if (at - last >= CALM[o] + 0.2) take(W.length, o === 2); }      // 쉰 뒤의 말이 같은 묶음에 실려 오면 till 이 쉰 것을 보지 못한다
        if (head) W.push(s); else W[W.length - 1] += s;
        last = at;
      }
    },
    // t 초까지 들었다. 내보낼 것이 있으면 내보낸다
    till(t) {
      for (;;) {
        const n = W.length;
        if (!n) return;
        const calm = t - last, k = sentenceEnd(W, calm >= 0.3 ? n : n - 1, true);
        if (k) { take(k); continue; }
        const o = openEnd(W);
        if (calm >= CALM[o]) { take(n, o === 2); return; }
        const run = LONG_RUN.find(x => n >= x[0]), j = run ? seamAt(W, LANG.plain ? 4 : 9, n - (LANG.plain ? 3 : 5), run[1], true) : 0;   // 문장이 너무 길게 이어지면 마디에서
        if (!j) return;
        take(j, true);
      }
    },
    flush() { if (W.length) take(W.length, openEnd(W) === 2); W = []; },
    rest: () => W.join(' ').trim(),
    calm: t => t - last,
  };
}
// 말하듯 긴 문장은 가끔 띄어쓰기를 통째로 빼먹는다 → 앞에 줄표를 달아 한 번 더 시키면 제대로 나온다
const koClump = s => { const t = s.split(' '), n = x => (x.match(/[가-힣]/g) || []).length; return Math.max(...t.map(n)) > 10 || t.length > 3 && n(s) / t.length > 4.8; };
