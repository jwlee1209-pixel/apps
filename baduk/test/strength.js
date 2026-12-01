// AI 수준 시험(느림, 선택): node test/strength.js [판 수]
//  9줄에서 중급(흑·백 번갈아) 대 입문 — 중급이 대부분 이겨야 하고, 대국이 쉼·쉼이나 기권으로 끝나야 한다(쉬는 판단)
const X = require('./load')();
const games = +(process.argv[2] || 4);
(async () => {
  let midWins = 0;
  for (let g = 0; g < games; g++) {
    const st = { n: 9, komi: 6.5, setup: [], moves: [] }, mid = g % 2 ? X.BLACK : X.WHITE;
    let end = '';
    for (let k = 0; k < 160; k++) {
      const pos = X.buildPos(st);
      if (pos.passes >= 2) { end = 'pass'; break; }
      const lv = pos.toPlay === mid ? 3 : 1;
      const r = await X.aiMove(st, { level: lv, seed: g * 1000 + k, ms: 4000, rand: ((g * 7919 + k * 104729) % 1000) / 1000 });
      if (r.resign) { end = 'resign:' + (pos.toPlay === X.BLACK ? 'B' : 'W'); break; }
      st.moves.push(r.move);
    }
    const pos = X.buildPos(st);
    let winner;
    if (end.startsWith('resign')) winner = end.endsWith('B') ? X.WHITE : X.BLACK;
    else { const d = await X.aiDead(st, { playouts: 3000 }); winner = X.territoryScore(pos, new Set(d.dead), 6.5).diff > 0 ? X.BLACK : X.WHITE; }
    if (winner === mid) midWins++;
    console.log(`판 ${g + 1}: 중급=${mid === X.BLACK ? '흑' : '백'}, ${st.moves.length}수, 끝=${end || '수 한도'}, 이긴 쪽=${winner === mid ? '중급' : '입문'}`);
  }
  console.log(`중급 ${midWins}/${games} 승`);
  process.exit(midWins >= Math.ceil(games * 0.75) ? 0 : 1);
})();
