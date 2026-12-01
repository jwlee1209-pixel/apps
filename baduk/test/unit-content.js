// 배우기·문제 자료 시험: node test/unit-content.js [--show]
//  · 문제마다: 둘 차례가 목표를 이룰 수 있고(수읽기), 이기는 첫 수가 적으며(좋은 문제), 한 수 쉬면 못 이룸(꼭 두어야 하는 수)
//  · 배우기 단계마다: 따내기·단수·달아나기·잇기·둘 수 없는 곳·문제 풀기의 답이 규칙대로 맞음
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const X = require('./load')();
const show = process.argv.includes('--show');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '50-content.js'), 'utf8');
const C = vm.runInNewContext(src + ';({ LESSONS, PROBLEMS })', {});
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const { BLACK, WHITE, PASS } = X;
const nm = (pos, p) => X.ptName(pos, p);

function checkProblem(item, label) {
  const spec = X.probSpec(item);
  const { pos } = spec;
  if (show) console.log(`\n${label} ${item.title || ''}\n${pos.toString()}`);
  assert(spec.t > 0 && pos.col[spec.t] === 3 - spec.A, '목표 돌이 잡히는 쪽 돌이 아님: ' + item.target);
  if (item.kind === 'life') assert(spec.region.length > 0, '영역 없음');
  const start = X.probWins(pos, spec);
  assert(start.meWins, '둘 차례가 목표를 이룰 수 없음');
  const wins = X.winningMoves(pos, spec);
  if (show) console.log('  이기는 첫 수:', wins.map(p => nm(pos, p)).join(' '));
  assert(wins.length >= 1 && wins.length <= (item.many || 2), '이기는 첫 수가 ' + wins.length + '개: ' + wins.map(p => nm(pos, p)).join(' '));
  if (item.answer) assert(item.answer.every(a => wins.includes(X.nameToPt(pos, a))), '정한 답이 이기는 수가 아님');
  // 한 수 쉬면 상대가 막는다(꼭 두어야 하는 문제 — 쉰 뒤 둘 차례인 상대가 이김). 잡기는 쉰 것도 공격의 한 수
  const c = pos.clone(); c.pass();
  const r = X.probWins(c, spec, spec.me === spec.A ? 1 : 0);
  assert(r.meWins === true, '한 수 쉬어도 이김(문제가 아님)');
  return wins.map(p => nm(pos, p));
}

console.log('문제');
for (const p of C.PROBLEMS) t(`${p.id} ${p.cat} — ${p.title}`, () => { const w = checkProblem(p, p.id); if (!show) process.stdout.write(''); p._wins = w; });

console.log('배우기');
for (const L of C.LESSONS) {
  L.steps.forEach((st, i) => {
    t(`${L.id} ${L.title} ${i + 1}단계(${st.task})`, () => {
      const { pos } = X.parseBoard(st.board.length ? st.board : Array(st.size).fill('.'.repeat(st.size)), st.size);
      pos.toPlay = X.colorOf(st.toPlay || 'B');
      if (st.after) { pos.toPlay = X.colorOf(st.after.color); pos.play(X.nameToPt(pos, st.after.play), pos.toPlay); }
      const me = pos.toPlay;
      const P = s => X.nameToPt(pos, s);
      if (st.task === 'capture') {
        const h = pos.head[P(st.target)];
        assert.strictEqual(pos.col[P(st.target)], 3 - me);
        assert.strictEqual(pos.libCount(h), 1, '목표가 단수가 아님');
        const a = pos.atariLib(h);
        assert(pos.legal(a, me), '따내는 수를 둘 수 없음');
      } else if (st.task === 'atari') {
        assert.strictEqual(pos.libCount(pos.head[P(st.target)]), 2, '목표 활로가 둘이 아님');
      } else if (st.task === 'escape') {
        const h = pos.head[P(st.target)];
        assert.strictEqual(pos.col[P(st.target)], me);
        assert.strictEqual(pos.libCount(h), 1);
        const a = pos.atariLib(h), c = pos.clone(); c.play(a, me);
        assert(c.libCount(c.head[a]) >= 3, '늘어도 활로가 셋이 안 됨');
      } else if (st.task === 'connect') {
        const ok = [];
        for (let i2 = 0; i2 < pos.ne; i2++) { const m = pos.empt[i2]; if (!pos.legal(m, me)) continue; const c = pos.clone(); c.play(m, me); if (c.head[P(st.a)] === c.head[P(st.b)]) ok.push(nm(pos, m)); }
        assert(ok.length >= 1 && ok.length <= 2, '잇는 수: ' + ok.join(' '));
      } else if (st.task === 'pts') {
        assert(st.answer.every(a => pos.legal(P(a), me)), '답 자리에 둘 수 없음');
      } else if (st.task === 'illegal') {
        assert(st.answer.every(a => !pos.legal(P(a), me)), '답 자리에 둘 수 있음(둘 수 없는 곳이어야 함)');
        const any = []; for (let i2 = 0; i2 < pos.ne; i2++) { const m = pos.empt[i2]; if (!pos.legal(m, me)) any.push(nm(pos, m)); }
        assert.deepStrictEqual(any.sort(), JSON.parse(JSON.stringify(st.answer)).sort(), '둘 수 없는 곳이 다름: ' + any.join(' '));
      } else if (st.task === 'solve') {
        checkProblem({ ...st, title: L.title }, L.id + '-' + (i + 1));
      } else if (st.task === 'quiz') {
        assert(st.choices.length >= 2 && st.answer < st.choices.length);
      }
    });
  });
}
// 집 세기 문제(l8) 숫자 확인
t('l8 집 세기: 흑 9·백 18', () => {
  const st = C.LESSONS.find(l => l.id === 'l8').steps[1];
  const { pos } = X.parseBoard(st.board, st.size);
  const r = X.territoryScore(pos, new Set(), 0);
  assert.deepStrictEqual([r.tb, r.tw], [9, 18]);
});

console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
