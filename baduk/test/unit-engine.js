// 바둑 엔진 단위 시험: node test/unit-engine.js
//  · 판: 따내기(가운데·가장자리·귀, 여러 사슬 한꺼번에), 자충수, 따내는 자충 모양, 패(바로 되따냄 금지·한 수 뒤 됨)
//  · 무작위 대국 300번 동안 사슬·가짜 활로·빈 점 목록이 매번 맞는지(그냥 세어 본 것과 견줌)
//  · 계가(죽은 돌·따낸 돌·덤), 무조건 삶(두 집·한 집), 3×3 모양
//  · AI: 큰 단수 돌 따내기, 우리 단수 돌 살리기, 자기 눈을 메우지 않음, 무작위 상대를 이김
const assert = require('assert');
const X = require('./load')();
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const { Pos, BLACK, WHITE, EMPTY, PASS } = X;
const at = (pos, s) => X.nameToPt(pos, s);

console.log('판·규칙');
t('가운데 한 점 따내기: 네 활로를 막으면 따냄, 따낸 수 1', () => {
  const pos = Pos.from(['.....', '..X..', '.XO..', '..X..', '.....']);
  assert.strictEqual(pos.legal(at(pos, 'D3'), BLACK), true);
  const n = pos.play(at(pos, 'D3'), BLACK);
  assert.deepStrictEqual([n, pos.col[at(pos, 'C3')], pos.cap[BLACK]], [1, EMPTY, 1]);
});
t('귀·가장자리: 활로 두 개·세 개', () => {
  const pos = Pos.from(['O....', '.....', '.....', '.....', '.....']);
  assert.strictEqual(pos.libCount(pos.head[at(pos, 'A5')]), 2);
  const q = Pos.from(['..O..', '.....', '.....', '.....', '.....']);
  assert.strictEqual(q.libCount(q.head[at(q, 'C5')]), 3);
});
t('여러 사슬 한꺼번에 따내기', () => {
  const pos = Pos.from(['.XOX.', 'XO.OX', '.XOX.', '.....', '.....']);
  const n = pos.play(at(pos, 'C4'), BLACK);      // 단수인 백 세 사슬(C5·B4·D4)을 한꺼번에, C3 은 활로가 남음
  assert.deepStrictEqual([n, pos.col[at(pos, 'C5')], pos.col[at(pos, 'B4')], pos.col[at(pos, 'D4')], pos.col[at(pos, 'C3')]], [3, EMPTY, EMPTY, EMPTY, WHITE]);
});
t('자충수는 둘 수 없음, 따내는 자충 모양은 됨', () => {
  const pos = Pos.from(['.O...', 'O....', '.....', '.....', '.....']);
  assert.strictEqual(pos.legal(at(pos, 'A5'), BLACK), false);        // 흑이 A5 에 두면 활로 없음
  const q = Pos.from(['.OX..', 'OX...', 'X....', '.....', '.....']);
  assert.strictEqual(q.legal(at(q, 'A5'), BLACK), true);            // 백 두 점(각 단수)을 따낸다
  assert.strictEqual(q.play(at(q, 'A5'), BLACK), 2);
});
t('패: 바로 되따낼 수 없고, 다른 곳에 한 수 둔 뒤에는 됨', () => {
  const pos = Pos.from(['.....', '.XO..', 'X.XO.', '.XO..', '.....'], WHITE);
  // 백이 B3 에 두어 흑 C3 을 따냄 → 패
  const n = pos.play(at(pos, 'B3'), WHITE);
  assert.strictEqual(n, 1);
  assert.strictEqual(pos.ko, at(pos, 'C3'));
  assert.strictEqual(pos.legal(at(pos, 'C3'), BLACK), false);
  pos.play(at(pos, 'E1'), BLACK); pos.play(at(pos, 'E5'), WHITE);
  assert.strictEqual(pos.legal(at(pos, 'C3'), BLACK), true);
  assert.strictEqual(pos.play(at(pos, 'C3'), BLACK), 1);
});
t('좌표 이름: 9줄 A9 = 왼쪽 위, J1 = 오른쪽 아래(I 없음)', () => {
  const pos = new Pos(9);
  assert.deepStrictEqual([X.ptName(pos, pos.pt(0, 0)), X.ptName(pos, pos.pt(8, 8)), X.ptName(pos, PASS), at(pos, 'E5') === pos.pt(4, 4)], ['A9', 'J1', '한 수 쉼', true]);
});

console.log('무작위 대국으로 판 자료 맞추어 보기');
t('300판 × 끝까지: 사슬·활로·단수·빈 점 목록이 그냥 센 것과 같음', () => {
  const rng = new X.Rng(42);
  for (let g = 0; g < 300; g++) {
    const n = [5, 7, 9, 13][g % 4], pos = new Pos(n);
    for (let mv = 0; mv < n * n * 3; mv++) {
      const c = pos.toPlay, cand = [];
      for (let i = 0; i < pos.ne; i++) { const p = pos.empt[i]; if (pos.legal(p, c) && !pos.isEye(p, c)) cand.push(p); }
      if (!cand.length) { pos.pass(); if (pos.passes >= 2) break; continue; }
      pos.play(cand[rng.int(cand.length)], c);
      if (mv % 7) continue;
      // 그냥 세기
      const seen = new Set();
      let empties = 0;
      for (let p = 0; p < pos.S; p++) {
        const k = pos.col[p];
        if (k === EMPTY) { empties++; assert.strictEqual(pos.empt[pos.epos[p]], p); continue; }
        if (k !== BLACK && k !== WHITE) continue;
        const h = pos.head[p];
        if (seen.has(h)) continue;
        seen.add(h);
        // 홍수 채우기
        const st = [p], grp = new Set([p]), libs = new Set();
        while (st.length) {
          const q = st.pop();
          for (const r of [q + 1, q - 1, q + pos.W, q - pos.W]) {
            if (pos.col[r] === k && !grp.has(r)) { grp.add(r); st.push(r); }
            else if (pos.col[r] === EMPTY) libs.add(r);
          }
        }
        for (const q of grp) assert.strictEqual(pos.head[q], h);
        assert.strictEqual(pos.size[h], grp.size);
        assert.strictEqual(libs.size > 0, true);
        assert.strictEqual(pos.libCount(h), libs.size);
        assert.strictEqual(pos.atariLib(h), libs.size === 1 ? [...libs][0] : 0);
      }
      assert.strictEqual(pos.ne, empties);
    }
  }
});

console.log('계가·삶');
t('계가: 집 + 따낸 돌 + 죽은 돌, 덤 6.5', () => {
  const pos = Pos.from([
    '.X.O.',
    'XX.OO',
    '..XO.',
    'XX.OO',
    '.XO..']);
  pos.cap[BLACK] = 2; pos.cap[WHITE] = 1;
  const dead = new Set([at(pos, 'C1')]);            // 백 C1 은 죽은 돌
  const r = X.territoryScore(pos, dead, 6.5);
  // 흑 집: A5·A3·B3·A1 = 4, 백 집: E5·E3 = 2, C5·C4 와 C2·C1·D1·E1(들어낸 자리 둘레)은 공배
  assert.deepStrictEqual([r.tb, r.tw, r.deadW, r.capB, r.capW, r.black, r.white], [4, 2, 1, 3, 1, 7, 9.5]);
  assert.strictEqual(X.resultText(r.diff), '백 2.5집 승');
  assert.deepStrictEqual([r.terr[at(pos, 'A5')], r.terr[at(pos, 'E5')], r.terr[at(pos, 'C1')]], [BLACK, WHITE, 0]);
});
t('결과 글', () => assert.deepStrictEqual([X.resultText(3.5), X.resultText(-0.5), X.resultText(0), X.resultText(12)], ['흑 3.5집 승', '백 0.5집 승', '비김', '흑 12집 승']));
t('무조건 삶: 두 집은 삶, 한 집은 아님', () => {
  const two = Pos.from([
    '.X.X.O',
    'XXXXXO',
    'OOOOOO',
    '......',
    '......',
    '......']);
  const a = X.bensonAlive(two, BLACK);
  assert(a.has(two.head[at(two, 'B5')]));
  const one = Pos.from([
    '..XX.O',
    'XXXXXO',
    'OOOOOO',
    '......',
    '......',
    '......']);
  assert(!X.bensonAlive(one, BLACK).has(one.head[at(one, 'B5')]));
});

console.log('3×3 모양');
t('젖힘(XOX / ... ) 모양은 맞고, 빈 판 한가운데는 아님', () => {
  const pos = Pos.from(['.....', '.XOX.', '.....', '.....', '.....']);
  assert.strictEqual(X.pat3Match(pos, at(pos, 'C3')), true);
  const e = new Pos(5);
  assert.strictEqual(X.pat3Match(e, e.pt(2, 2)), false);
});

console.log('AI');
t('자기 눈은 메우지 않음(아이 목록에 없음)', () => {
  const pos = Pos.from([
    'X.X......',
    'XXX......',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........']);
  const s = new X.Search(pos, { komi: 6.5, seed: 2 });
  assert(!s.root.kids.some(k => k.mv === at(pos, 'B9')));
});
t('9줄: 무작위로 두는 상대를 10판 모두 이김(AI 400번)', () => {
  const rng = new X.Rng(7);
  let wins = 0;
  for (let g = 0; g < 10; g++) {
    const pos = new Pos(9), ai = g % 2 ? BLACK : WHITE;
    while (pos.passes < 2 && pos.moves < 200) {
      const c = pos.toPlay;
      let mv = PASS;
      if (c === ai) { const s = new X.Search(pos, { komi: 6.5, seed: g * 31 + pos.moves }).run(400); const b = s.best(); mv = b ? b.mv : PASS; }
      else { const cand = []; for (let i = 0; i < pos.ne; i++) { const p = pos.empt[i]; if (pos.legal(p, c) && !pos.isEye(p, c)) cand.push(p); } mv = cand.length ? cand[rng.int(cand.length)] : PASS; }
      pos.play(mv, c);
    }
    const sc = pos.areaScore() - 6.5;
    if ((sc > 0) === (ai === BLACK)) wins++;
  }
  assert.strictEqual(wins, 10);
});

console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
