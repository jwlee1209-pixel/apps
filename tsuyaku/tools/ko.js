// 앱 번역기의 우리말을 눈으로 보기: node tools/ko.js [묶음] → 시험 문장마다 흔한 말 사전·쉬운 말로 풀기·앱 번역기를 거친 우리말(일본어 → 영어 → 우리말)
const { M, openMt, said } = require('./lab.js');
(async () => {
  const kind = process.argv[2] || '', raw = process.argv.includes('--raw'), mt = await openMt(), t0 = Date.now(); let n = 0;
  const L = M();
  for (const r of said().filter(x => !kind || kind === x.kind)) {
    r.sit = r.sit || 'horse';                              // 자리를 적지 않은 묶음은 말 이야기로
    const out = [], en = [];
    let own = false;
    for (const s of L.partsJa(L.digitsJa(r.ja))) {
      const h = L.phraseOf(s, r.sit);
      if (h && !raw) { out.push(h.ko); continue; }
      const p = L.placeOut(L.plainJa(s, r.sit)), x = await mt(L.forMt(p.t)); own = true; n++; en.push(x.en);
      out.push(L.koHigh(L.placeIn(L.horseKo(L.tidyOwnKo(x.ko, p.t), r.sit), p.got)));
    }
    console.log(`${own ? '번역' : '사전'} ${r.kind} ${r.sit} | ${r.ja}\n     ${out.join(' ')}${en.length ? `\n     (${en.join(' ')})` : ''}\n     = ${r.ko}`);
  }
  console.log('번역기로 옮긴 문장', n, '하나에', Math.round((Date.now() - t0) / Math.max(1, n)) + 'ms');
})();
