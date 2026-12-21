// 영어 입 트기 핵심 시험: node test/unit.js
//  · 내용: 30일 × 10문장, 표기(강세 *·이어 말하기 _·쉼 |·억양 ↗↘) 짝 맞음, 물음표 문장엔 끝 억양, 발음 포인트 모두 있음
//  · 비교용 낱말: 줄임말·숫자·시각·서수·하이픈·약어
//  · 채점: 맞음·비슷함·다름·빠짐, 붙여 쓴 말(check out ↔ checkout), 같은 소리 낱말, 원인 찾기(r/l·th·f/p·v/b·sh/s·-ed·-s·13/30·work/walk·모음)
//  · 복습 일정·연속 학습·약한 낱말·하루 학습 짜기
//  · 억양: 합성한 오름·내림 소리에서 끝 억양 찾기, 곡선 닮음
const assert = require('assert');
const load = require('./load');
const C = load();
let fails = 0, n = 0;
const t = (name, fn) => { n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };

t('30일 × 10문장, 뜻·도움말 모두 있음', () => {
  assert.strictEqual(C.DAYS.length, 30);
  for (const [d, day] of C.DAYS.entries()) {
    assert.strictEqual(day.s.length, 10, `Day ${d + 1}`);
    assert.ok(C.FOCUS[day.f], `Day ${d + 1} 발음 포인트 ${day.f}`);
    for (const s of day.s) { assert.strictEqual(s.length, 3); assert.ok(s[1] && s[2], s[0]); }
  }
  assert.strictEqual(C.ALL_IDS.length, 300);
  assert.strictEqual(new Set(C.DAYS.map(d => d.f)).size, 30, '날마다 다른 발음 포인트');
});
t('표기 짝 맞음: * 짝수, 빈 낱말 없음, 화살표는 따로', () => {
  const all = [...C.DAYS.flatMap(d => d.s.map(s => s[0])), ...Object.values(C.FOCUS).flatMap(f => f.items || [])];
  for (const src of all) {
    for (const raw of src.split(/\s+/)) {
      if (raw === '|' || raw === '↗' || raw === '↘') continue;
      assert.ok(!/[↗↘|]/.test(raw), `붙은 기호: ${raw} in ${src}`);
      for (const p of raw.split('_')) { assert.ok(p, `빈 조각: ${src}`); assert.strictEqual((p.match(/\*/g) || []).length % 2, 0, `* 짝: ${p} in ${src}`); }
    }
    const P = C.parseMarkup(src);
    assert.ok(P.words.length > 0 && P.words.every(w => w.t), src);
    assert.ok(P.words.some(w => w.parts.some(x => x.st)), `강세 없음: ${src}`);
  }
});
t('물음표 문장엔 반드시 끝 억양, 질문 아닌 문장엔 끝 ↗ 없음', () => {
  for (const day of C.DAYS) for (const [src] of day.s) {
    const P = C.parseMarkup(src), last = P.words[P.words.length - 1];
    if (P.q) assert.ok(last.arrow, `끝 억양 없음: ${src}`);
    else assert.ok(last.arrow !== '↗', `평서문 끝 ↗: ${src}`);
  }
});
t('같은 문장 두 번 없음', () => {
  const seen = new Map();
  for (const id of C.ALL_IDS) { const k = C.parseMarkup(C.sentOf(id).src).text.toLowerCase(); assert.ok(!seen.has(k), `${id} = ${seen.get(k)}: ${k}`); seen.set(k, id); }
});
t('표기 읽기: 부분 강세·이어 말하기·쉼·가운데 화살표', () => {
  const P = C.parseMarkup('Is_it thir*teen*, ↗ | or *thir*ty? ↘');
  assert.strictEqual(P.text, 'Is it thirteen, or thirty?');
  assert.strictEqual(P.words[0].link, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(P.words[2].parts.map(x => [x.s, x.st]))), [['thir', false], ['teen', true], [',', false]]);
  assert.strictEqual(P.words[2].arrow, '↗');
  assert.strictEqual(P.words[2].pause, true);
  assert.strictEqual(P.end, '↘');
  assert.strictEqual(C.parseMarkup('*Take*_*care*.').words[0].link, true);
  assert.strictEqual(C.parseMarkup('Are_you *free*?').end, '↗');
  assert.strictEqual(C.parseMarkup('*Take*_it_*eas*y.').text, 'Take it easy.');
});
t('비교용 낱말: 줄임말·숫자·시각·서수·약어·하이픈', () => {
  const N = s => C.normWords(s).join(' ');
  assert.strictEqual(N("I'm doing well, thanks."), 'i am doing well thanks');
  assert.strictEqual(N("Let's meet at 3:30."), 'let us meet at three thirty');
  assert.strictEqual(N('The flight is at 6:15'), 'the flight is at six fifteen');
  assert.strictEqual(N("It's the 21st."), 'it is the twenty first');
  assert.strictEqual(N("It's the twenty-first."), 'it is the twenty first');
  assert.strictEqual(N('May I speak to Mr. Brown?'), 'may i speak to mister brown');
  assert.strictEqual(N('The Wi-Fi doesn\'t work'), 'the wifi does not work');
  assert.strictEqual(N('a ten-minute walk'), 'a ten minute walk');
  assert.strictEqual(N('$90 a day'), 'ninety dollars a day');
  assert.strictEqual(N('20% down'), 'twenty percent down');
  assert.strictEqual(N("I'm gonna go"), 'i am going to go');
  assert.strictEqual(N('OK'), 'okay');
  assert.strictEqual(N('The X-rays look clean.'), 'the xrays look clean');
  assert.strictEqual(N('It’s 50,000'), 'it is fifty thousand');
  const v = C.normVariants('hip 240').map(x => x.join(' '));
  assert.ok(v.includes('hip two hundred forty') && v.includes('hip two forty'), v.join(' / '));
  assert.strictEqual(C.ordWords(12), 'twelfth');
  assert.strictEqual(C.ordWords(30), 'thirtieth');
  assert.strictEqual(C.ordWords(8), 'eighth');
});
const S = id => C.parseMarkup(C.sentOf(id).src);
t('채점: 그대로 말하면 100점', () => {
  for (const id of C.ALL_IDS) {
    const P = S(id), r = C.judge(P, [P.text]);
    assert.strictEqual(r.score, 100, `${id}: ${P.text} → ${r.score}`);
    assert.ok(r.words.every(w => w === 'ok'));
  }
});
t('채점: 인식기 표기 차이(숫자·줄임·붙여 쓰기·같은 소리)는 맞음', () => {
  assert.strictEqual(C.judge(S('4-2'), ["let's meet at 3:30"]).score, 100);
  assert.strictEqual(C.judge(S('4-7'), ['the flight is at 6:15']).score, 100);
  assert.strictEqual(C.judge(S('8-7'), ['what time is check out']).score, 100);
  assert.strictEqual(C.judge(S('22-2'), ["I'd like to see hip 240"]).score, 100);
  assert.strictEqual(C.judge(S('19-5'), ["it's the 21st"]).score, 100);
  assert.strictEqual(C.judge(S('25-3'), ['he one his last 2 starts']).score, 100);
  assert.strictEqual(C.judge(S('12-2'), ["it's gonna rain this afternoon"]).score, 100);
  assert.strictEqual(C.judge(S('8-9'), ["the wifi doesn't work"]).score, 100);
});
t('채점: 틀린 낱말 표시와 원인', () => {
  let r = C.judge(S('5-5'), ["it's on your light"]);
  assert.ok(r.score < 100 && r.score >= 50, String(r.score));
  const w = r.toks.find(x => x.w === 'right');
  assert.strictEqual(w.got, 'light'); assert.strictEqual(w.cat, 'rl');
  assert.ok(r.tips[0].text.includes('right') && r.tips[0].text.includes('light'));
  r = C.judge(S('3-1'), ['I sink so too']);
  assert.strictEqual(r.toks.find(x => x.w === 'think').cat, 'th');
  r = C.judge(S('20-1'), ['I just check my email']);
  assert.strictEqual(r.toks.find(x => x.w === 'checked').cat, 'ed');
  r = C.judge(S('4-3'), ["I'll be there in fifty minutes"]);
  assert.strictEqual(r.toks.find(x => x.w === 'fifteen').cat, 'teen');
  r = C.judge(S('6-1'), ['can I get a copy please']);
  assert.strictEqual(r.toks.find(x => x.w === 'coffee').cat, 'fp');
  r = C.judge(S('7-5'), ["it's a berry good value"]);
  assert.strictEqual(r.toks.find(x => x.w === 'very').cat, 'vb');
  r = C.judge(S('25-2'), ['he needs a little more walk']);
  assert.strictEqual(r.toks.find(x => x.w === 'work').cat, 'er');
  r = C.judge(S('11-1'), ["I don't fill well"]);
  assert.strictEqual(r.toks.find(x => x.w === 'feel').cat, 'ii');
  r = C.judge(S('10-2'), ["that's too bed"]);
  assert.strictEqual(r.toks.find(x => x.w === 'bad').cat, 'ae');
  r = C.judge(S('1-4'), ["I'm doing well thank"]);
  assert.strictEqual(r.toks.find(x => x.w === 'thanks').cat, 's');
});
t('채점: 빠진 낱말·덧붙은 낱말·엉뚱한 말', () => {
  let r = C.judge(S('1-1'), ['nice meet you']);
  assert.strictEqual(r.toks.find(x => x.w === 'to').st, 'miss');
  assert.ok(r.score >= 70 && r.score < 100);
  assert.ok(r.tips.some(x => x.text.includes('to')));
  r = C.judge(S('1-1'), ['banana']);
  assert.ok(r.score <= 25, String(r.score));
  r = C.judge(S('1-1'), []);
  assert.strictEqual(r.score, 0);
  assert.ok(r.words.every(w => w === 'miss'));
  const a = C.judge(S('1-1'), ['nice to meet you uh']).score;
  assert.ok(a >= 90 && a < 100, String(a));
});
t('채점: 후보 여럿 중 가장 맞는 것', () => {
  const r = C.judge(S('5-5'), ["it's on your light", "it's on your right"]);
  assert.strictEqual(r.score, 100);
  assert.strictEqual(r.heard, "it's on your right");
});
t('원인 찾기 낱말 단위', () => {
  const W = C.whyWrong;
  assert.strictEqual(W('right', 'light'), 'rl');
  assert.strictEqual(W('correct', 'collect'), 'rl');
  assert.strictEqual(W('three', 'tree'), 'th');
  assert.strictEqual(W('mouth', 'mouse'), 'th');
  assert.strictEqual(W('they', 'day'), 'th');
  assert.strictEqual(W('see', 'she'), 'shs');
  assert.strictEqual(W('sheep', 'ship'), 'ii');
  assert.strictEqual(W('leave', 'live'), 'ii');
  assert.strictEqual(W('man', 'men'), 'ae');
  assert.strictEqual(W('sad', 'said'), 'ae');
  assert.strictEqual(W('bag', 'back'), 'fin');
  assert.strictEqual(W('need', 'neat'), 'fin');
  assert.strictEqual(W('prize', 'price'), 'z');
  assert.strictEqual(W('shipped', 'ship'), 'ed');
  assert.strictEqual(W('updated', 'update'), 'ed');
  assert.strictEqual(W('vote', 'boat'), 'vb');
  assert.strictEqual(W('fork', 'pork'), 'fp');
  assert.strictEqual(W('word', 'ward'), 'er');
  assert.strictEqual(W('hello', 'yellow'), '');
  assert.strictEqual(W('right', 'right'), '');
});
t('낱말 판정(최소 대립쌍)', () => {
  assert.strictEqual(C.judgeWord('right', 'light', ['Right.']).ok, true);
  assert.strictEqual(C.judgeWord('right', 'light', ['write']).ok, true);
  const r = C.judgeWord('right', 'light', ['light']);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.cat, 'rl');
  assert.strictEqual(C.judgeWord('right', 'light', ['bright side']).ok, null);
  assert.strictEqual(C.judgeWord("can't", 'can', ["I can't"]).ok, true);
  assert.strictEqual(C.judgeWord('can', "can't", ["can't"]).ok, false);
  assert.strictEqual(C.judgeWord('thirteen', 'thirty', ['13']).ok, true);
  assert.strictEqual(C.judgeWord('thirteen', 'thirty', ['30']).ok, false);
  assert.strictEqual(C.judgeWord('fifth', 'five', ['5th']).ok, true);
  assert.strictEqual(C.judgeWord('x', 'y', []).ok, null);
});
t('복습 상자', () => {
  const today = 20000;
  let c = C.newCard(90, today);
  assert.strictEqual(c.b, 1); assert.strictEqual(c.d, today + 2);
  c = C.newCard(60, today);
  assert.strictEqual(c.b, 0); assert.strictEqual(c.d, today + 1);
  c = C.gradeCard(c, true, 80, today + 1);
  assert.strictEqual(c.b, 1); assert.strictEqual(c.d, today + 3);
  c = C.gradeCard(c, true, 80, today + 3);
  assert.strictEqual(c.b, 2); assert.strictEqual(c.d, today + 7);
  c = C.gradeCard(c, false, 40, today + 7);
  assert.strictEqual(c.b, 0); assert.strictEqual(c.d, today + 8);
  const cards = { '1-1': { b: 0, d: today - 1 }, '1-2': { b: 2, d: today - 3 }, '2-1': { b: 0, d: today + 1 }, '3-4': { b: 1, d: today - 3 }, 'x-9': { b: 0, d: 0 } };
  assert.deepStrictEqual([...C.dueIds(cards, today, 10)], ['3-4', '1-2', '1-1']);
  assert.deepStrictEqual([...C.dueIds(cards, today, 2)], ['3-4', '1-2']);
  assert.deepStrictEqual([...C.dueIds(cards, today, 10, 1)], ['3-4']);
});
t('다음 날·연속 학습', () => {
  const st = { cycle: 1, days: { 1: { cy: 1 }, 2: { cy: 1 }, 4: { cy: 1 } } };
  assert.strictEqual(C.nextDayNum(st), 3);
  const all = { cycle: 1, days: {} };
  for (let d = 1; d <= 30; d++) all.days[d] = { cy: 1, n: 3 };
  assert.strictEqual(C.nextDayNum(all), 0);
  all.cycle = 2;
  assert.strictEqual(C.nextDayNum(all), 1);
  const s = { last: 0, n: 0 };
  C.bumpStreak(s, 100); assert.strictEqual(s.n, 1);
  C.bumpStreak(s, 100); assert.strictEqual(s.n, 1);
  C.bumpStreak(s, 101); assert.strictEqual(s.n, 2);
  assert.strictEqual(C.streakNow(s, 102), 2);
  assert.strictEqual(C.streakNow(s, 103), 0);
  C.bumpStreak(s, 105); assert.strictEqual(s.n, 1);
  assert.strictEqual(C.dateOfNo(C.dayNo(new Date(2026, 11, 14, 23, 50))), '2026-12-14');
  assert.strictEqual(C.dateOfNo(C.dayNo(new Date(2026, 11, 15, 0, 10))), '2026-12-15');
});
t('약한 낱말', () => {
  const weak = {};
  C.noteWeak(weak, C.judge(S('5-5'), ["it's on your light"]).toks, 1);
  C.noteWeak(weak, C.judge(S('5-5'), ["it's on your light"]).toks, 2);
  assert.strictEqual(weak.right.n, 2); assert.strictEqual(weak.right.c, 'rl'); assert.strictEqual(weak.right.g, 'light');
  assert.ok(!weak.on && !weak.your, '기능어는 넣지 않음');
  C.noteWeak(weak, C.judge(S('5-5'), ["it's on your right"]).toks, 3);
  assert.strictEqual(weak.right.ok, 1);
  assert.strictEqual(C.weakList(weak)[0].w, 'right');
  C.noteWeak(weak, C.judge(S('5-5'), ["it's on your right"]).toks, 4);
  C.noteWeak(weak, C.judge(S('5-5'), ["it's on your right"]).toks, 5);
  assert.strictEqual(C.weakList(weak).length, 0, '세 번 맞히면 빠짐');
});
t('하루 학습 짜기', () => {
  let k = 0;
  const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
  const steps = C.planDay(5, { review: ['1-1', '2-3'], rnd });
  const kinds = steps.map(s => s.t);
  assert.strictEqual(kinds[0], 'fi');
  assert.strictEqual(kinds.filter(x => x === 'fq').length, 2);
  assert.strictEqual(kinds.filter(x => x === 'fs').length, 1);
  assert.strictEqual(kinds.filter(x => x === 's').length, 10);
  assert.strictEqual(kinds.filter(x => x === 'k').length, 10);
  assert.deepStrictEqual([...steps.filter(s => s.t === 'r').map(s => s.id)], ['1-1', '2-3']);
  assert.strictEqual(kinds[kinds.length - 1], 'done');
  assert.deepStrictEqual([...steps.filter(s => s.t === 'k').map(s => s.id).sort()], [...steps.filter(s => s.t === 's').map(s => s.id).sort()]);
  const noWarm = C.planDay(9, { warm: false });
  assert.strictEqual(noWarm[0].t, 's');
  const q = C.focusSteps('qint');
  assert.deepStrictEqual([...q.map(s => s.t)], ['fi', 'fr']);
  for (const fid of C.FOCUS_IDS) assert.ok(C.focusSteps(fid).length >= 2, fid);
});
// 억양: 소리를 만들어 재 본다
function tone(segs, sr = 16000) {
  const total = segs.reduce((a, s) => a + s.d, 0), x = new Float32Array(Math.round(total * sr));
  let i = 0, ph = 0;
  for (const s of segs) {
    const n = Math.round(s.d * sr);
    for (let k = 0; k < n; k++, i++) {
      if (!s.f0) { x[i] = (Math.random() - 0.5) * 0.002; continue; }
      const f = s.f0 + (s.f1 - s.f0) * (k / n);
      ph += 2 * Math.PI * f / sr;
      x[i] = 0.3 * Math.sin(ph) + 0.12 * Math.sin(2 * ph) + 0.06 * Math.sin(3 * ph);
    }
  }
  return x;
}
t('억양: 오름·내림·평평 찾기', () => {
  const sr = 16000;
  const up = C.analyzeTrack(C.pitchTrack(tone([{ d: 0.2 }, { d: 0.9, f0: 140, f1: 130 }, { d: 0.5, f0: 130, f1: 210 }, { d: 0.2 }], sr), sr));
  assert.strictEqual(up.dir, 'up', `delta ${up.delta}`);
  const down = C.analyzeTrack(C.pitchTrack(tone([{ d: 0.2 }, { d: 0.6, f0: 200, f1: 210 }, { d: 0.6, f0: 210, f1: 130 }, { d: 0.2 }], sr), sr));
  assert.strictEqual(down.dir, 'down', `delta ${down.delta}`);
  const flat = C.analyzeTrack(C.pitchTrack(tone([{ d: 0.2 }, { d: 1.2, f0: 160, f1: 162 }, { d: 0.2 }], sr), sr));
  assert.strictEqual(flat.dir, 'flat', `delta ${flat.delta}`);
  assert.ok(Math.abs(flat.med - 161) < 6, `med ${flat.med}`);
  assert.ok(flat.dur > 1.0 && flat.dur < 1.4, `dur ${flat.dur}`);
  // 48kHz 도 줄여서 잰다
  const up48 = C.analyzeTrack(C.pitchTrack(tone([{ d: 0.2 }, { d: 0.8, f0: 120, f1: 118 }, { d: 0.5, f0: 118, f1: 190 }, { d: 0.2 }], 48000), 48000));
  assert.strictEqual(up48.dir, 'up');
  const fb = C.intoFeedback('↗', up, 6, 0);
  assert.ok(fb[0].ok, fb[0].text);
  assert.ok(!C.intoFeedback('↘', up, 6, 0)[0].ok);
  assert.ok(C.intoFeedback('↘', null, 6, 0)[0].text.includes('마이크'));
  const ca = C.contourOf(up, 40), cb = C.contourOf(up, 40);
  assert.strictEqual(C.contourMatch(ca, cb), 100);
  assert.ok(C.contourMatch(C.contourOf(up, 40), C.contourOf(down, 40)) < 50);
});
t('음절 세기', () => {
  assert.strictEqual(C.syllables('computer'), 3);
  assert.strictEqual(C.syllables('nice'), 1);
  assert.strictEqual(C.syllables('beautiful'), 3);
  assert.ok(C.textSyllables('Nice to meet you.') === 4);
});
t('두 기기 기록 합치기', () => {
  const A = { ts: 200, cycle: 1, days: { 1: { n: 1, cy: 1, sc: 80 } }, cards: { '1-1': { b: 2, n: 3 }, '1-2': { b: 0, n: 1 } }, log: { 100: { said: 10, sec: 300, done: true } },
    streak: { last: 100, n: 3 }, weak: { right: { n: 2, ok: 0, l: 100 } }, focus: { rl: { n: 1 } }, mine: [{ id: 'm1', en: 'Hello there.' }], settings: { cvoice: 'airy' } };
  const B = { ts: 300, cycle: 1, days: { 2: { n: 1, cy: 1, sc: 70 } }, cards: { '1-1': { b: 1, n: 2 }, '2-1': { b: 1, n: 1 } }, log: { 100: { said: 4, sec: 500, done: false }, 101: { said: 3, sec: 60, done: true } },
    streak: { last: 101, n: 1 }, weak: { right: { n: 1, ok: 2, l: 101 }, think: { n: 1, ok: 0 } }, focus: {}, mine: [{ id: 'm2', en: 'See you.' }], settings: { cvoice: 'glassy' } };
  const o = JSON.parse(JSON.stringify(C.mergeStore(A, B)));
  assert.strictEqual(o.ts, 300);
  assert.strictEqual(o.settings.cvoice, 'glassy', '설정은 나중 것');
  assert.ok(o.days[1] && o.days[2], '두 날 모두');
  assert.strictEqual(o.cards['1-1'].n, 3, '더 많이 한 카드');
  assert.ok(o.cards['1-2'] && o.cards['2-1']);
  assert.deepStrictEqual(o.log[100], { said: 10, sec: 500, done: true });
  assert.ok(o.log[101].done);
  assert.deepStrictEqual([o.weak.right.n, o.weak.right.ok], [2, 2]);
  assert.ok(o.weak.think);
  assert.ok(o.focus.rl);
  assert.deepStrictEqual(o.mine.map(m => m.id).sort(), ['m1', 'm2']);
  assert.strictEqual(o.streak.last, 101);
  // 차례가 바뀌어도 결과가 같은 내용
  const o2 = JSON.parse(JSON.stringify(C.mergeStore(B, A)));
  assert.deepStrictEqual(Object.keys(o2.days).sort(), ['1', '2']);
  assert.strictEqual(o2.cards['1-1'].n, 3);
});
t('연속 학습 일수(날 기록에서)', () => {
  const log = { 98: { done: true }, 99: { done: true }, 100: { done: true }, 101: { said: 3, done: false } };
  assert.strictEqual(C.streakFromLog(log, 101), 3, '오늘 아직 안 했으면 어제까지');
  log[101].done = true;
  assert.strictEqual(C.streakFromLog(log, 101), 4);
  assert.strictEqual(C.streakFromLog(log, 103), 0, '하루 건너뛰면 0');
  assert.strictEqual(C.streakFromLog({}, 5), 0);
});
t('따라하기 코치: 덩어리 나누기(이어 말하는 곳·관사 뒤는 자르지 않음, 한 낱말 덩어리 없음)', () => {
  for (const id of C.ALL_IDS) {
    const P = C.parseMarkup(C.sentOf(id).src), ch = C.chunksOf(P);
    assert.ok(ch.length >= 1, id);
    assert.strictEqual(ch[0][0], 0, id);
    assert.strictEqual(ch[ch.length - 1][1], P.words.length - 1, id);
    for (let k = 1; k < ch.length; k++) assert.strictEqual(ch[k][0], ch[k - 1][1] + 1, id);
    for (const [, b] of ch.slice(0, -1)) {
      assert.ok(!P.words[b].link, `이어 말하는 곳에서 자름: ${id}`);
      const atMark = P.words[b].pause || /[,;:]$/.test(P.words[b].t);
      if (!atMark) assert.ok(!['a', 'an', 'the', 'to'].includes(C.normWords(P.words[b].t).pop()), `관사·to 뒤에서 자름: ${id}`);
    }
    if (ch.length > 1) assert.ok(ch.every(([a, b]) => b > a), `한 낱말 덩어리: ${id}`);
  }
  const P = C.parseMarkup(C.sentOf('30-3').src);
  assert.deepStrictEqual([...C.chunksOf(P).map(([a, b]) => P.words.slice(a, b + 1).map(w => w.t).join(' '))], ["I'm looking forward", 'to seeing you', 'at the sale next month.']);
});
t('따라하기 코치: 떼어 낸 덩어리(쉼표 빼고, 그대로 말하면 100점)', () => {
  const P = C.parseMarkup(C.sentOf('16-5').src), ch = C.chunksOf(P);
  const sub = C.subSent(P, ch[1][0], ch[1][1]);
  assert.strictEqual(sub.text, 'in my email');
  assert.strictEqual(C.judge(sub, ['in my email']).score, 100);
  assert.strictEqual(C.subSent(P, 0, P.words.length - 1), P);
});
t('따라하기 코치: 요령과 단계', () => {
  const S = id => C.parseMarkup(C.sentOf(id).src);
  // r/l: 원인 요령 + 낱말 → 전체
  let P = S('5-5'), r = C.judge(P, ["it's on your light"]), c = C.coachOf(P, r, C.sentOf('5-5').note);
  assert.strictEqual(c.tips[0].cat, 'rl');
  assert.ok(c.tips[0].text.includes('right') && c.tips[0].text.includes('light'));
  assert.deepStrictEqual([...c.steps.map(s => s.kind)], ['word', 'all']);
  assert.strictEqual(P.words[c.steps[0].a].t, 'right.');
  // 이어 말하기에서 빠짐(get‿it)
  P = S('18-2'); r = C.judge(P, ['did I get right']); c = C.coachOf(P, r, C.sentOf('18-2').note);
  assert.ok(c.tips.some(x => x.cat === 'link' && x.text.includes('get‿it')), JSON.stringify(c.tips));
  // 약한 낱말 빠짐
  P = S('1-1'); r = C.judge(P, ['nice meet you']); c = C.coachOf(P, r);
  assert.ok(c.tips.some(x => x.cat === 'weak' && x.text.includes('to')));
  // 긴 문장 뒷부분이 통째로 빠짐 → 뒤에서부터 늘려 가기
  P = S('30-3'); r = C.judge(P, ["I'm looking forward to"]); c = C.coachOf(P, r);
  assert.ok(c.tips.some(x => x.cat === 'tail'), JSON.stringify(c.tips));
  const kinds = c.steps.map(s => s.kind);
  assert.ok(kinds.includes('build') && kinds[kinds.length - 1] === 'all', kinds.join(','));
  const builds = c.steps.filter(s => s.kind === 'build');
  assert.ok(builds.every(s => s.b === P.words.length - 1), '늘려 가기는 끝까지');
  assert.ok(builds.length === 1 || builds[0].a > builds[1].a, '뒤에서부터');
  // 거의 다 다름 → 천천히 듣기 요령
  P = S('2-2'); r = C.judge(P, ['banana']); c = C.coachOf(P, r);
  assert.ok(c.tips.some(x => x.cat === 'listen'));
  assert.ok(c.tips.length <= 3);
  // 거의 다 됨
  P = S('1-2'); r = C.judge(P, ['how are you going']); c = C.coachOf(P, r);
  assert.ok(c.tips.length >= 1);
  assert.strictEqual(c.steps[c.steps.length - 1].kind, 'all');
});

// ── 핵심 패턴 100 ──
t('핵심 패턴 100: 갖춘 것(뜻·요령·묶음·예문 5개·우리말), 번호·id 겹침 없음', () => {
  assert.strictEqual(C.PATTERNS.length, 100);
  assert.strictEqual(new Set(C.PATTERNS.map(p => p.id)).size, 100);
  C.PATTERNS.forEach((p, i) => {
    assert.strictEqual(p.id, 'p' + (i + 1)); assert.strictEqual(p.n, i + 1);
    assert.ok(p.m && p.p && p.ko && p.tip, p.id);
    assert.ok(p.g >= 0 && p.g < C.PGROUPS.length, p.id);
    assert.strictEqual(p.ex.length, 5, p.id);
    for (const e of p.ex) { assert.strictEqual(e.length, 2); assert.ok(/^[A-Z]/.test(e[0]) && /[.?!]$/.test(e[0]), e[0]); assert.ok(/[가-힣]/.test(e[1]), e[1]); }
    assert.ok(!p.q || p.q === '↘', p.id);
  });
  // 먼저 익힐 10개는 받은 표의 차례 그대로
  const first = ['I was wondering if', 'What do you think about', "I'm concerned about", "I'm not sure if", "I'd rather", 'It depends on', 'As far as I know,', 'What makes you think', 'Is there any chance', 'Let me make sure'];
  assert.deepStrictEqual([...C.PATTERNS.slice(0, 10).map(p => C.parseMarkup(p.m).text)], first);
  const all = C.PATTERNS.flatMap(p => p.ex.map(e => e[0].toLowerCase()));
  assert.strictEqual(new Set(all).size, 500, '예문 겹침');
  assert.ok(!/keeneland|kentucky/i.test(JSON.stringify(C.PATTERNS)), '공개 앱에 특정 장소 없음');
});
t('핵심 패턴: 덩어리 표기 짝 맞음·강세 있음, 예문 500개 모두 덩어리로 시작, 보이는 꼴도 덩어리로 시작', () => {
  for (const p of C.PATTERNS) {
    for (const raw of p.m.split(/\s+/)) for (const piece of raw.split('_')) { assert.ok(piece, p.m); assert.strictEqual((piece.match(/\*/g) || []).length % 2, 0, p.m); }
    const Cm = C.parseMarkup(p.m);
    assert.ok(Cm.words.some(w => w.parts.some(x => x.st)), `강세 없음: ${p.m}`);
    assert.ok(p.p.startsWith(Cm.text) && p.p.includes('~'), p.p);
    for (const [en] of p.ex) assert.strictEqual(C.patPrefixLen(p, en), Cm.words.length, `${p.id}: ${en}`);
  }
});
t('핵심 패턴: 예문 소리 악보 — 덩어리 낱말만 띠(pat), 글자 그대로, 질문 끝 억양(yes/no ↗, 의문사 ↘)', () => {
  for (const p of C.PATTERNS) for (const [en] of p.ex) {
    const P = C.patSent(p, en);
    assert.strictEqual(P.text, en);
    assert.strictEqual(P.words.map(w => w.parts.map(x => x.s).join('')).join(' '), en);
    assert.strictEqual(P.words.filter(w => w.pat).length, C.parseMarkup(p.m).words.length, en);
    assert.ok(P.words.every((w, i) => !!w.pat === i < P.patN), en);
    assert.ok(!P.words[P.patN - 1].link, `덩어리 끝은 뒷부분과 잇지 않음: ${en}`);
    if (P.q) assert.ok(P.words[P.words.length - 1].arrow, `끝 억양: ${en}`);
  }
  const p3 = C.patOf('p3'), P = C.patSent(p3, "I'm concerned about his weight.");
  assert.deepStrictEqual([...P.words.map(w => w.parts.filter(x => x.st).map(x => x.s).join(''))], ['', 'cerned', 'bout', '', '']);
  assert.ok(P.words[1].link && !P.words[2].link);
  assert.strictEqual(C.patSent(C.patOf('p2'), 'What do you think about this colt?').end, '↘');
  assert.strictEqual(C.patSent(C.patOf('p9'), 'Is there any chance of rain tomorrow?').end, '↗');
  assert.strictEqual(C.patSent(C.patOf('p44'), 'Just to clarify, who pays for shipping?').end, '↘');
  assert.strictEqual(C.patSent(C.patOf('p44'), 'Just to clarify, the price includes the vet check?').end, '↗');
  // 인식기가 줄임말을 풀어 적어도(I am) 덩어리를 찾는다. 다른 패턴으로 시작하면 띠 없음
  assert.strictEqual(C.patSent(p3, 'I am concerned about the weather').patN, 4);
  assert.strictEqual(C.patSent(p3, 'I think it is fine').patN, 0);
  assert.strictEqual(C.patTail(p3, "I'm concerned about the risk of injury."), 'the risk of injury');
});
t('핵심 패턴: 내 문장 채점 — 덩어리 또렷함 + 뒷부분 두 낱말 이상', () => {
  const p3 = C.patOf('p3');
  let j = C.judgePattern(p3, ["I'm concerned about the weather tomorrow"]);
  assert.ok(j.ok && j.patOk && j.score === 100 && j.tailN === 3, JSON.stringify(j));
  j = C.judgePattern(p3, ['I am concerned about the weather']);   // 줄임말 풀어 적음
  assert.ok(j.ok, JSON.stringify(j));
  j = C.judgePattern(p3, ['I am concern about the weather']);      // -ed 빠짐 → 소리 실수
  assert.ok(!j.patOk && j.starts && j.chunk.cats.includes('ed'), JSON.stringify(j.chunk.cats));
  j = C.judgePattern(p3, ["I'm concerned about"]);                // 뒷부분 없음
  assert.ok(j.patOk && !j.ok && j.tailN === 0);
  j = C.judgePattern(p3, ['I think it is fine']);                  // 다른 말
  assert.ok(!j.ok && !j.starts);
  // 여러 후보 중 덩어리가 맞는 쪽
  j = C.judgePattern(C.patOf('p1'), ['I was wandering if you could come', 'I was wondering if you could come']);
  assert.ok(j.ok && /wondering/.test(j.heard));
  // 한 낱말 덩어리(Unless)·쉼표 덩어리(As far as I know,)
  assert.ok(C.judgePattern(C.patOf('p53'), ['unless you have questions let us finish']).ok);
  assert.ok(C.judgePattern(C.patOf('p7'), ['as far as I know the office is closed']).ok);
});
t('핵심 패턴: 하루 짜기 — 새 패턴은 앞에서부터, 단계 차례, 복습은 기한 순·다른 예문', () => {
  assert.deepStrictEqual([...C.nextNewPatterns({}, 3)], ['p1', 'p2', 'p3']);
  assert.deepStrictEqual([...C.nextNewPatterns({ p1: {}, p3: {} }, 3)], ['p2', 'p4', 'p5']);
  assert.deepStrictEqual([...C.nextNewPatterns({}, 2, ['p1'])], ['p2', 'p3']);
  const st = C.planPatterns(['p1'], { review: ['p5', 'p9'], pcards: { p5: { n: 7 }, p9: {} }, rnd: () => 0.3 });
  assert.deepStrictEqual([...st.map(x => x.t)], ['pi', 'pc', 'ps', 'pk', 'pk', 'pk', 'pk', 'pk', 'pm', 'pr', 'pr', 'done']);
  assert.deepStrictEqual([...st.filter(x => x.t === 'pk').map(x => x.e)].sort(), [0, 1, 2, 3, 4]);
  assert.deepStrictEqual([...st.filter(x => x.t === 'pr').map(x => x.e)], [2, 0]);
  const T = 20000, cards = { p4: { b: 2, d: T - 1 }, p2: { b: 0, d: T }, p8: { b: 1, d: T - 1 }, p30: { b: 4, d: T + 3 }, p1: { b: 0, d: T } };
  assert.deepStrictEqual([...C.duePatterns(cards, T)], ['p8', 'p4', 'p1', 'p2']);
  assert.deepStrictEqual([...C.duePatterns(cards, T, 2)], ['p8', 'p4']);
  assert.deepStrictEqual([...C.duePatterns(cards, T, 9, ['p8'])], ['p4', 'p1', 'p2']);
  const pr = C.patProgress({ p1: { b: 3 }, p2: { b: 1 }, p3: { b: 6 }, zz: { b: 5 } });
  assert.deepStrictEqual({ ...pr }, { started: 3, auto: 2, total: 100 });
});
t('핵심 패턴: 기록 합치기(패턴 카드·내 문장·오늘의 패턴)', () => {
  const a = { ts: 10, pcards: { p1: { n: 3, b: 2 }, p2: { n: 1 } }, pown: [{ id: 'q1', p: 'p1', en: 'A' }], pday: { d: 100, ids: ['p1', 'p2', 'p3'], done: false } };
  const b = { ts: 20, pcards: { p1: { n: 2, b: 1 }, p4: { n: 1 } }, pown: [{ id: 'q2', p: 'p4', en: 'B' }], pday: { d: 100, ids: ['p1', 'p2', 'p3'], done: true } };
  const m = C.mergeStore(a, b);
  assert.strictEqual(m.pcards.p1.n, 3);
  assert.ok(m.pcards.p2 && m.pcards.p4);
  assert.deepStrictEqual([...m.pown.map(x => x.id)].sort(), ['q1', 'q2']);
  assert.strictEqual(m.pday.done, true);
  const m2 = C.mergeStore({ ts: 30, pday: { d: 99, ids: [], done: true } }, { ts: 5, pday: { d: 101, ids: ['p7'], done: false } });
  assert.strictEqual(m2.pday.d, 101);
  const m3 = C.mergeStore({ ts: 1 }, { ts: 2 });   // 예전 기록(패턴 없음)
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m3.pcards)), {});
  assert.ok(Array.isArray(m3.pown) && !m3.pown.length);
});

// ── 3초 즉문즉답 ──
t('즉문즉답: 질문 100개(10묶음 × 10)·뜻·예시 답 둘(뜻), 받은 예시 다섯은 그대로 첫 예시 답', () => {
  assert.strictEqual(C.QUESTIONS.length, 100);
  assert.deepStrictEqual([...C.QGROUPS.map((_, g) => C.QUESTIONS.filter(q => q.g === g).length)], Array(10).fill(10));
  assert.strictEqual(new Set(C.QUESTIONS.map(q => q.q.toLowerCase())).size, 100, '질문 겹침');
  for (const q of C.QUESTIONS) {
    assert.ok(/^[A-Z].*\?$/.test(q.q), q.q);
    assert.ok(/[가-힣]/.test(q.ko), q.q);
    assert.strictEqual(q.a.length, 2, q.q);
    for (const [en, ko] of q.a) { assert.ok(/^[A-Z].*[.?!]$/.test(en), en); assert.ok(/[가-힣]/.test(ko), en); }
  }
  const given = [['How was your weekend?', 'It was pretty relaxing.'], ['What do you do for a living?', 'I work in horse industry research.'], ['How often do you visit the States?', 'Usually once or twice a year.'],
    ['What are you looking for at this sale?', "We're looking for young horses with a lot of potential."], ['Why do you like this colt?', 'I like his balance and the way he walks.']];
  for (const [qq, aa] of given) { const q = C.QUESTIONS.find(x => x.q === qq); assert.ok(q, qq); assert.strictEqual(q.a[0][0], aa); }
  assert.deepStrictEqual([...C.QORDER.slice(0, 5).map(id => C.qOf(id).q)], given.map(x => x[0]), '받은 예시 다섯이 먼저');
  assert.strictEqual(new Set(C.QORDER).size, 100);
  assert.strictEqual(new Set(C.QORDER.slice(5, 15).map(id => C.qOf(id).g)).size, 10, '그다음은 묶음을 돌아가며');
  assert.ok(!/keeneland|kentucky/i.test(JSON.stringify(C.QUESTIONS)));
  // 생각이 필요한 질문의 예시 답은 시간 버는 표현으로 시작하는 것이 많다
  assert.ok(C.QUESTIONS.filter(q => q.g === 9).filter(q => q.a.some(([en]) => C.fillerOf(en))).length >= 8);
});
t('즉문즉답: 시간 버는 표현 — 받은 다섯이 먼저, 표기 짝 맞음, 질문꼴은 끝 화살표', () => {
  assert.deepStrictEqual([...C.FILLERS.slice(0, 5).map(f => C.parseMarkup(f[0]).text)], ['Well, let me think.', "That's a good question.", 'The thing is…', 'What I mean is…', 'Let me put it this way.']);
  assert.deepStrictEqual([...C.FILLERS.slice(0, 5).map(f => f[1])], ['글쎄요, 생각해 볼게요.', '좋은 질문이네요.', '문제는(실은) 말이죠.', '제 말은요.', '이렇게 설명해 볼게요.']);
  for (const [m, ko, tip] of C.FILLERS) {
    for (const raw of m.split(/\s+/)) for (const piece of raw.split('_')) assert.strictEqual((piece.match(/\*/g) || []).length % 2, 0, m);
    const P = C.parseMarkup(m);
    assert.ok(P.words.some(w => w.parts.some(x => x.st)), m);
    assert.ok(ko && tip, m);
    if (/\?/.test(P.text)) assert.ok(P.words[P.words.length - 1].arrow, m);
  }
});
t('즉문즉답: 답 첫머리의 시간 버는 표현 찾기(긴 것부터)·표현 뺀 낱말 수', () => {
  const f = C.fillerOf;
  assert.strictEqual(f('Well, let me think. Probably the costs.'), 'Well, let me think');
  assert.strictEqual(f('well let me think probably the costs'), 'Well, let me think');
  assert.strictEqual(f('That is a good question I would say yes'), "That's a good question");
  assert.strictEqual(f('good question let me think about it'), 'Good question. Let me think about it');
  assert.strictEqual(f('the thing is it takes time'), 'The thing is');
  assert.strictEqual(f('let me put it this way we need fans'), 'Let me put it this way');
  assert.strictEqual(f('um I think so'), 'Um');
  assert.strictEqual(f('I think so'), '');
  assert.strictEqual(f('It was pretty relaxing'), '');
  assert.strictEqual(C.answerWords('Well, let me think. Probably the costs.'), 3);
  assert.strictEqual(C.answerWords('Well, let me think.'), 0);
  assert.strictEqual(C.answerWords('It was pretty relaxing.'), 4);
});
t('즉문즉답: 답 시작 시간 — 말소리 신호 먼저, 없으면 첫 글에서 늦게 잡는 만큼 빼고, 마이크 연 때보다 이르지 않게', () => {
  const s = C.answerStart;
  assert.strictEqual(s({ t0: 1000, open: 1150, speech: 2300, first: 2900 }), 1300);
  assert.strictEqual(s({ t0: 1000, open: 1150, first: 2600, how: 'result' }), 1200);
  assert.strictEqual(s({ t0: 1000, open: 2500, first: 2700, how: 'dict' }), 1500, '누른 때보다 이르지 않음');
  assert.strictEqual(s({ t0: 1000, open: 1500, first: 3600, how: 'dict' }), 2100);
  assert.strictEqual(s({ t0: 1000, open: 1100 }), null);
  assert.strictEqual(s({ t0: 1000, open: 900, speech: 950 }), 0);
  assert.strictEqual(C.fmtSec(2349), '2.3'); assert.strictEqual(C.fmtSec(null), '–'); assert.strictEqual(C.fmtSec(1000), '1.0');
});
t('즉문즉답: 질문 고르기 — 처음엔 받은 다섯부터, 지난날 느렸던 질문 먼저(40%까지), 묶음만, 다 해 봤으면 오래된 것부터', () => {
  const T = 20000, r = () => 0.5;
  assert.deepStrictEqual([...C.planQuick({}, T, { n: 10, rnd: r })].sort(), [...C.QORDER.slice(0, 10)].sort());
  const qa = { q1: { n: 1, last: 4200, d: T - 1 }, q2: { n: 2, last: null, d: T - 3 }, q3: { n: 1, last: 5000, d: T }, q11: { n: 1, last: 1500, d: T - 1 }, q12: { n: 1, last: 3500, d: T - 2 } };
  const p = C.planQuick(qa, T, { n: 5, target: 3000, rnd: r });
  assert.strictEqual(p.length, 5);
  assert.ok(p.includes('q2') && p.includes('q1'), '답 없음·느림');
  assert.ok(!p.includes('q3'), '오늘 이미 한 질문은 빼고');
  assert.ok(!p.includes('q11'), '빨랐던 질문은 빼고');
  assert.strictEqual(p.filter(id => qa[id]).length, 2, '느렸던 질문은 5개 중 2개까지(40%)');
  const g = C.planQuick({}, T, { n: 10, group: 3, rnd: r });
  assert.ok(g.every(id => C.qOf(id).g === 3) && g.length === 10);
  const all = Object.fromEntries(C.QUESTIONS.map((q, i) => [q.id, { n: 1, last: 1000, d: T - 1 - (i % 7) }]));
  const old = C.planQuick(all, T, { n: 10, rnd: r });
  assert.ok(old.every(id => all[id].d === T - 7), '가장 오래전에 한 질문부터');
});
t('즉문즉답: 기록 — 처음 답만 하루 평균에, 다시 답한 것은 최고 기록에만, 답 없음은 10초로', () => {
  const T = 20000, qa = {}, lg = {};
  C.noteQuickStat(qa, lg, 'q1', 2500, 3000, T, true);
  C.noteQuickStat(qa, lg, 'q1', 1800, 3000, T, false);
  C.noteQuickStat(qa, lg, 'q2', null, 3000, T, true);
  C.noteQuickStat(qa, lg, 'q3', 3400, 3000, T, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(qa.q1)), { n: 2, ok: 2, best: 1800, last: 1800, d: T });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(qa.q2)), { n: 1, ok: 0, best: null, last: null, d: T });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lg)), { qn: 3, qok: 1, qms: 2500 + 10000 + 3400 });
  const days = C.quickDays({ [T]: lg, [T - 2]: { qn: 2, qok: 2, qms: 3000 } }, T, 14);
  assert.strictEqual(days.length, 14);
  assert.deepStrictEqual([days[13].avg, days[11].avg, days[12].avg], [5300, 1500, null]);
  assert.deepStrictEqual({ ...C.quickSummary({ [T]: lg, [T - 2]: { qn: 2, qok: 2, qms: 3000 } }, T, 7) }, { n: 5, ok: 3, avg: Math.round((15900 + 3000) / 5), pct: 60 });
  assert.deepStrictEqual({ ...C.quickSummary({}, T) }, { n: 0, ok: 0, avg: null, pct: null });
});
t('즉문즉답: 기록 합치기 — 하루 기록 숫자는 큰 쪽·마침은 어느 쪽이든, 질문 기록은 더 많이 답한 쪽', () => {
  const a = { ts: 5, log: { 100: { said: 3, sec: 60, done: false, qn: 4, qok: 2, qms: 9000 } }, qa: { q1: { n: 3, last: 2000 }, q2: { n: 1 } } };
  const b = { ts: 9, log: { 100: { said: 5, sec: 30, done: true, qn: 2, qok: 2, qms: 4000 } }, qa: { q1: { n: 1, last: 5000 }, q3: { n: 1 } } };
  const m = C.mergeStore(a, b);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m.log[100])), { said: 5, sec: 60, done: true, qn: 4, qok: 2, qms: 9000 });
  assert.strictEqual(m.qa.q1.n, 3);
  assert.ok(m.qa.q2 && m.qa.q3);
});
// ───────── v1.5: 쉐도잉·상황 대화·4-3-2·하루 30분·로드맵·성과지표 ─────────
const DE = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
const markupOk = src => {
  for (const raw of src.split(/\s+/)) {
    if (raw === '|' || raw === '↗' || raw === '↘') continue;
    assert.ok(!/[↗↘|]/.test(raw), `붙은 기호: ${raw} in ${src}`);
    for (const p of raw.split('_')) { assert.ok(p, `빈 조각: ${src}`); assert.strictEqual((p.match(/\*/g) || []).length % 2, 0, `* 짝: ${p} in ${src}`); }
  }
  const P = C.parseMarkup(src);
  assert.ok(P.words.length && P.words.some(w => w.parts.some(x => x.st)), `강세 없음: ${src}`);
  if (/\?/.test(P.text)) assert.ok(P.words[P.words.length - 1].arrow, `끝 억양 없음: ${src}`);
  return P;
};
t('쉐도잉: 문장 30개(h1~h30)·뜻·바꿔 말하기 4~5개, 표기 짝·질문 끝 억양, 첫 문장은 받은 예문과 바꿔 말하기 다섯', () => {
  assert.strictEqual(C.SHADOW.length, 30);
  DE(C.SHADOW.map(x => x.id), Array.from({ length: 30 }, (_, i) => 'h' + (i + 1)));
  for (const x of C.SHADOW) {
    markupOk(x.m);
    assert.ok(x.ko, x.m);
    assert.ok(x.v.length >= 4 && x.v.length <= 5, x.m);
    for (const [en, ko] of x.v) { assert.ok(/^[A-Z]/.test(en) && /[.?!]$/.test(en) && ko, en); assert.ok(C.varCheck(C.parseMarkup(x.m).text, en).keep >= 25, `너무 다른 바꿔 말하기: ${en}`); }
    assert.strictEqual(C.shOf(x.id), x);
  }
  const first = C.SHADOW[0];
  assert.strictEqual(C.parseMarkup(first.m).text, 'What do you think we should do?');
  DE(first.v.map(v => v[0]), ['What do you think we should buy?', 'What do you think we should change?', 'When do you think we should start?', 'How much do you think we should pay?', 'Which horse do you think we should choose?']);
  assert.strictEqual(new Set(C.SHADOW.map(x => C.parseMarkup(x.m).text)).size, 30, '겹치는 문장 없음');
});
t('쉐도잉: 하루 짜기(안 해 본 것 차례로 → 다 했으면 들린 비율 낮은 것부터)·5단계·들린 낱말·바꿔 말하기 확인', () => {
  DE([...C.planShadow({}, 3)], ['h1', 'h2', 'h3']);
  DE([...C.planShadow({ h1: { n: 1, cap: 90 }, h2: { n: 1, cap: 40 } }, 3)], ['h3', 'h4', 'h5']);
  const all = Object.fromEntries(C.SHADOW.map((x, i) => [x.id, { n: 1, cap: 100 - i, d: 10 }]));
  all.h7.cap = 20; all.h3.cap = 30;
  DE([...C.planShadow(all, 3)], ['h7', 'h3', 'h30']);
  const fresh = Object.fromEntries(C.SHADOW.slice(0, 29).map(x => [x.id, { n: 1, cap: 50 }]));
  DE([...C.planShadow(fresh, 2)], ['h30', 'h1']);
  DE(JSON.parse(JSON.stringify(C.shadowSteps('h2'))), ['sh1', 'sh2', 'sh3', 'sh4', 'sh5'].map(t => ({ t, h: 'h2' })));
  DE({ ...C.caughtOf({ words: ['ok', 'near', 'miss', 'sub'] }) }, { got: 1.5, total: 4, pct: 38 });
  DE({ ...C.caughtOf({ words: [] }) }, { got: 0, total: 0, pct: 0 });
  const m = 'What do you think we should do?';
  assert.strictEqual(C.varCheck(m, 'what do you think we should do').ok, false);
  assert.strictEqual(C.varCheck(m, 'what do you think we should do').same, true);
  assert.strictEqual(C.varCheck(m, 'What do you think we should eat?').ok, true);
  assert.strictEqual(C.varCheck(m, 'I like horses very much.').ok, false);
  assert.strictEqual(C.varCheck(m, '').ok, false);
});
t('상황 대화: 10개(r1~r10)·목표·상대·대본(뜻), 받은 조교사 통화 대본 그대로, 대본을 내 차례로 나누기', () => {
  assert.strictEqual(C.ROLES.length, 10);
  for (const r of C.ROLES) {
    assert.ok(r.g && r.t && r.who && r.whoKo && r.goal && r.role && r.aim, r.t);
    assert.ok(r.lines.length >= 4 && r.lines.every(l => (l[0] === 'p' || l[0] === 'u') && l[1] && l[2]), r.t);
    assert.ok(r.lines.some(l => l[0] === 'u'), r.t);
    const turns = C.roleTurns(r);
    assert.strictEqual(turns.length, r.lines.filter(l => l[0] === 'u').length);
    assert.ok(turns.every(x => x.en && x.ko), r.t);
    for (const [, en] of r.lines) assert.ok(/^[A-Z"']/.test(en) && /[.?!]["']?$/.test(en), `문장 꼴: ${en}`);
  }
  DE(C.ROLES.map(r => r.id), Array.from({ length: 10 }, (_, i) => 'r' + (i + 1)));
  const r7 = C.roleOf('r7');
  assert.strictEqual(r7.t, '미국 조교사와 통화');
  DE(r7.lines.slice(0, 4).map(l => l[1]), ["How did the colt come out of Saturday's breeze?", 'He ate well that night, but he was a little stiff the next morning.', 'I missed that last part. Did you say he was a little stiff on Sunday?', "That's right. He's moving fine now, but I'd give him a few more days."]);
  const turns = C.roleTurns(r7);
  assert.strictEqual(turns.length, 3);
  assert.strictEqual(turns[0].pre.length, 0, '내가 먼저 묻는 상황');
  assert.strictEqual(turns[2].post.length, 1, '끝에 남은 상대 말');
  assert.strictEqual(C.roleScore([80, null, 70]), 50);
  assert.strictEqual(C.roleScore([]), 0);
  assert.strictEqual(C.roleOf('r99'), null);
});
t('4-3-2: 시간표(2:00·1:30·1:00 / 4·3·2분)·주제 12(뜻·말할 거리), 멈춤(3초)·분당 낱말·시간 버는 표현 재기', () => {
  DE([...C.FLU_TIMES.short], [120, 90, 60]);
  DE([...C.FLU_TIMES.long], [240, 180, 120]);
  assert.strictEqual(C.FLU_TOPICS.length, 12);
  assert.ok(C.FLU_TOPICS.every(x => x.t && x.ko && x.guide.length >= 3));
  assert.ok(C.FLU_TOPICS.some(x => x.t === 'What makes a good racehorse') && C.FLU_TOPICS.some(x => x.t === 'How to select a yearling at an auction'));
  // 0초 시작 → 1초·2초에 말 → 6초에 말(4초 멈춤) → 7초 → 끝 11초(4초 멈춤)
  const st = C.fluStats('Well, let me think. The horse is good. To be honest, I would say he is fast.', [1000, 2000, 6000, 7000], 0, 11000);
  DE({ ...st }, { sec: 11, words: 17, wpm: 93, pauses: 2, perMin: 10.9, longest: 4, fills: 3 });
  // 처음 3초 넘게 말이 없어도 멈춤
  assert.strictEqual(C.fluStats('hello', [3500], 0, 4000).pauses, 1);
  assert.strictEqual(C.fluStats('', [], 0, 60000).pauses, 1);
  assert.strictEqual(C.countFillers('the horse did well and I think so'), 0, '문장 속 well');
  assert.strictEqual(C.countFillers('Well I mean it was good. Let me think.'), 2);
  assert.strictEqual(C.countFillers('Hmm, that is a good question. Um, let me see.'), 4);
});
t('하루 30분·요일별 주제: 다섯 칸(5분·5·5·10·5), 요일 7개(받은 요일 주제 그대로)·가리키는 질문 묶음·상황·주제가 있음', () => {
  DE(C.DAY30.map(b => b.k), ['rev', 'shd', 'pat', 'talk', 'fix']);
  DE(C.DAY30.map(b => b.at), ['0~5분', '5~10분', '10~15분', '15~25분', '25~30분']);
  DE(C.WEEKDAY.map(w => w.t), ['주간 복습 및 실력 평가', '일상생활 및 주말 이야기', '해외출장 및 여행', '경주마 구매·조교·혈통', '비즈니스 및 회의', '연구·정책·창업 관련 토론', '자유회화 및 반복 스피킹']);
  for (const w of C.WEEKDAY) {
    for (const g of w.qg) assert.ok(g >= 0 && g < C.QGROUPS.length, w.t);
    for (const r of w.roles) assert.ok(C.roleOf(r), `${w.t} ${r}`);
    if (w.flu != null) assert.ok(C.FLU_TOPICS[w.flu], w.t);
  }
  assert.ok(C.WEEKDAY[0].eval && C.WEEKDAY[6].flu432);
  const dn = s => C.dayNo(new Date(s + 'T12:00:00'));
  assert.strictEqual(C.weekdayOf(dn('2026-12-16')), 3);
  assert.strictEqual(C.weekdayOf(dn('2026-12-20')), 0);
});
t('로드맵·성과지표: 6개월·지표 6(받은 기준), 몇째 달, 지표 값(최근 기록)·목표 닿음', () => {
  DE(C.ROADMAP.map(r => r.t), ['기본 패턴 자동화', '즉문즉답·연음', '상황별 역할극', '업무 영어', '토론 및 협상', '실전 종합 훈련']);
  DE(C.KPIS.map(k => [k.k, k.goal]), [['resp', 80], ['listen', 80], ['pause', 2], ['pat', 200], ['talk', 20], ['task', 8]]);
  DE({ ...C.monthOf({ 100: {}, 130: {} }, 140) }, { start: 100, m: 2 });
  DE({ ...C.monthOf({}, 140) }, { start: 140, m: 1 });
  const T = 1000;
  const st = {
    log: { [T]: { qn: 10, qok: 9 }, [T - 1]: { qn: 10, qok: 7 }, [T - 2]: { qn: 10, qok: 0 } },
    shd: { h1: { n: 1, cap: 60, d: T }, h2: { n: 2, cap: 100, d: T - 1 }, h3: { n: 1, d: T } },
    flu: [{ d: T - 1, rounds: [{ sec: 120, pauses: 6 }, { sec: 90, pauses: 3 }, { sec: 20, pauses: 0 }] }, { d: T, rounds: [{ sec: 60, pauses: 1 }] }],
    pcards: {}, talks: [{ d: T - 40, sec: 1500 }, { d: T - 3, sec: 330 }, { d: T, sec: 125 }],
    roles: { r1: { best: 80 }, r2: { best: 60, free: true }, r3: { best: 70 } },
  };
  const v = C.kpiValues(st, T);
  DE({ ...v.resp }, { v: 80, n: 20 });
  DE({ ...v.listen }, { v: 80, n: 2 });
  DE({ ...v.pause }, { v: 2, n: 3 });
  assert.strictEqual(v.pat.v, 0);
  DE({ ...v.talk }, { v: 5.5, n: 2 });
  DE({ ...v.task }, { v: 2, n: 10 });
  const e = C.kpiValues({}, T);
  assert.ok(e.resp === null && e.listen === null && e.pause === null && e.talk === null && e.task.v === 0);
  const K = Object.fromEntries(C.KPIS.map(k => [k.k, k]));
  assert.ok(C.kpiMet(K.pause, 2) && !C.kpiMet(K.pause, 2.5) && C.kpiMet(K.resp, 80) && !C.kpiMet(K.resp, 79) && !C.kpiMet(K.resp, null));
});
t('하루 30분 칸 잇기·교정 문장 고르기', () => {
  assert.strictEqual(C.blockOf({ kind: 'review' }), 'rev');
  assert.strictEqual(C.blockOf({ kind: 'pattern', label: '패턴 복습' }), 'rev');
  assert.strictEqual(C.blockOf({ kind: 'pattern', label: '' }), 'pat');
  assert.strictEqual(C.blockOf({ kind: 'shadow' }), 'shd');
  assert.strictEqual(C.blockOf({ kind: 'quick' }), 'talk');
  assert.strictEqual(C.blockOf({ kind: 'role' }), 'talk');
  assert.strictEqual(C.blockOf({ kind: 'fix' }), 'fix');
  assert.strictEqual(C.blockOf({ kind: 'day' }), '');
  assert.strictEqual(C.blockOf({ kind: 'day', blk: 'rev' }), 'rev');
  const fx = [{ id: 'a', at: 5, ok: false }, { id: 'b', at: 3, ok: true }, { id: 'c', at: 4, ok: false }, { id: 'd', at: 9, ok: false }, { id: 'e', at: 1, ok: false }];
  DE(C.pickFixes(fx, 3).map(f => f.id), ['e', 'c', 'a']);
  DE(C.pickFixes(null, 3).length, 0);
});
t('기록 합치기(v1.5): 쉐도잉·상황(최고 점수·Claude 해결)·대화·4-3-2·교정(다시 말함)·내 주제·달 기록·하루 30분 칸', () => {
  const a = { ts: 5, log: { 100: { said: 1, blk: { rev: true } } }, shd: { h1: { n: 2, cap: 50 } }, roles: { r1: { n: 3, best: 70 }, r2: { n: 1, best: 90 } },
    talks: [{ id: 't1', d: 100 }], flu: [{ id: 'l2', d: 102 }], fixes: [{ id: 'f1', ok: false, n: 1 }, { id: 'f2', ok: false, n: 0 }], ftopics: [{ id: 'u1', t: 'A' }], kpi: { '2026-12': { at: 100, resp: 50 } } };
  const b = { ts: 9, log: { 100: { said: 2, blk: { shd: true } } }, shd: { h1: { n: 1, cap: 90 }, h2: { n: 1, cap: 70 } }, roles: { r1: { n: 1, best: 80, free: true } },
    talks: [{ id: 't2', d: 99 }], flu: [{ id: 'l1', d: 101 }], fixes: [{ id: 'f1', ok: true, n: 0 }], ftopics: [{ id: 'u2', t: 'B' }], kpi: { '2026-12': { at: 90, resp: 40 }, '2026-11': { at: 80 } } };
  const m = JSON.parse(JSON.stringify(C.mergeStore(a, b)));
  DE(m.log[100].blk, { rev: true, shd: true });
  DE(m.shd, { h1: { n: 2, cap: 50 }, h2: { n: 1, cap: 70 } });
  DE(m.roles.r1, { n: 3, best: 80, free: true });
  assert.strictEqual(m.roles.r2.best, 90);
  DE(m.talks.map(x => x.id), ['t2', 't1']);
  DE(m.flu.map(x => x.id), ['l1', 'l2']);
  DE(m.fixes.find(x => x.id === 'f1'), { id: 'f1', ok: true, n: 1 });
  assert.ok(m.fixes.find(x => x.id === 'f2'));
  DE(m.ftopics.map(x => x.id).sort(), ['u1', 'u2']);
  assert.strictEqual(m.kpi['2026-12'].resp, 50);
  assert.ok(m.kpi['2026-11']);
});
t('코치 지시문: 받은 12가지 원칙·비율·진단, 내 소개(기본은 일반 소개), 앱 안 대화 규칙', () => {
  const p = C.coachPrompt('');
  assert.strictEqual(C.COACH_RULES.length, 12);
  for (let i = 1; i <= 12; i++) assert.ok(p.includes(`\n${i}. `), `원칙 ${i}`);
  assert.ok(p.startsWith('당신은 나의 미국 영어 전문 회화 코치입니다.'));
  assert.ok(p.includes('일상생활 40%, 비즈니스 30%, 경주마 및 전문 분야 30%'));
  assert.ok(p.includes(C.COACH_INTRO_DEFAULT));
  assert.ok(C.coachPrompt('나는 연구자입니다.').includes('나는 연구자입니다.'));
  const r = C.talkRules(C.roleOf('r7'));
  assert.ok(r.includes(C.roleOf('r7').role) && r.includes('one question at a time') && r.includes('70 percent'));
});
t('공개 내용에 개인 정보 없음(쉐도잉·상황·4-3-2 주제·코치 소개) — 개인 설정 파일의 내 주제·내 소개는 아티팩트 판에만', () => {
  const txt = JSON.stringify([C.SHADOW, C.ROLES, C.FLU_TOPICS, C.COACH_INTRO_DEFAULT, C.WEEKDAY, C.ROADMAP]).toLowerCase();
  for (const bad of ['keeneland', 'kentucky']) assert.ok(!txt.includes(bad), bad);
  const pf = require('path').join(__dirname, '..', 'private', 'personal.json'), fs = require('fs');
  if (fs.existsSync(pf)) {
    const P = JSON.parse(fs.readFileSync(pf, 'utf8'));
    for (const w of [...(P.topics || []).map(x => x.t), P.intro].filter(Boolean)) assert.ok(!txt.includes(String(w).toLowerCase()), '공개 내용에 개인 설정 글');
  }
});
// ───────── v2.0: 말하기 평가(문법·발음·유창성) ─────────
const DE2 = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
t('유창성: 1분에 낱말·짧은/긴 멈춤·가장 긴 멈춤·평균 연속 낱말·되풀이·군말·말한 시간 비율 → 점수(빠르기30·긴 멈춤30·이어 말하기25·군말15)', () => {
  const text = 'Well I think I think a good horse is strong and um the the horse needs a big heart';
  // 0.5~1.3초 6낱말 → 1.5초 멈춤 → 2.8~3.2초 6낱말 → 4초 멈춤 → 7.2~7.6초 7낱말 → 8초 끝
  const marks = [{ t: 500, n: 2 }, { t: 900, n: 4 }, { t: 1300, n: 6 }, { t: 2800, n: 9 }, { t: 3200, n: 12 }, { t: 7200, n: 15 }, { t: 7600, n: 19 }];
  const m = C.fluencyOf(text, marks, 0, 8000);
  DE2(m, { sec: 8, words: 19, wpm: 143, p1: 1, p3: 1, perMin3: 7.5, longest: 4, mlr: 6.3, rep: 2, um: 1, talk: 31 });
  assert.strictEqual(C.fluScore(m), 48);
  assert.strictEqual(C.fluScore({ wpm: 120, perMin3: 0, mlr: 8, rep: 0, um: 0, words: 100 }), 100);
  assert.strictEqual(C.fluScore({ wpm: 50, perMin3: 4, mlr: 2, rep: 10, um: 0, words: 100 }), 0);
  assert.strictEqual(C.fluScore({ wpm: 100, perMin3: 1, mlr: 5, rep: 1, um: 1, words: 100 }), 68);
  assert.strictEqual(C.fluScore({ wpm: 100, perMin3: 0, mlr: 5, rep: 0, um: 0, words: 2 }), 0, '두 낱말 이하는 0');
  // 시각 기록이 없으면 한 덩어리로
  assert.strictEqual(C.fluencyOf('one two three four', [], 0, 6000).mlr, 4);
  assert.strictEqual(C.flu100({ rep: 2, um: 1, words: 50 }), 6);
  DE2(C.FLU_TARGETS.map(x => x.k), ['wpm', 'perMin3', 'p1', 'mlr', 'dis', 'talk']);
});
t('문법 규칙 검사(웹 판): 한국어 화자가 자주 틀리는 유형을 찾고 고친 말·힌트·까닭', () => {
  const R = x => C.ruleErrors(x).map(e => `${e.said} -> ${e.better}${e.major ? '' : ' (작음)'}`);
  DE2(R('I am agree with you'), ['I am agree -> I agree']);
  DE2(R('He go to the track every day and she have two horses'), ['He go -> He goes', 'she have -> she has']);
  DE2(R('Yesterday I go to the farm and I buy a apple'), ['I go -> I went (작음)', 'I buy -> I bought (작음)', 'a apple -> an apple']);
  DE2(R('I want check the horse because it make me happy'), ['want check -> want to check', 'it make -> it makes']);
  DE2(R('We discussed about the plan and he explained me the result'), ['discussed about -> discussed', 'explained me -> explained to me']);
  DE2(R('I have went there since three years'), ['have went -> have gone', 'since three years -> for three years']);
  DE2(R('It is more better than an horse'), ['more better -> better', 'an horse -> a horse']);
  DE2(R("Did you went to the sale? He doesn't has time"), ['Did you went -> Did you go', "doesn't has -> doesn't have"]);
  DE2(R('I look forward to see you and I recommend to buy this colt'), ['look forward to see -> look forward to seeing', 'recommend to buy -> recommend buying']);
  DE2(R('There is many horses and much people'), ['There is many horses -> There are many horses (작음)', 'much people -> many people']);
  DE2(R('I very like it. Can you listen the music? I can to ride.'), ['I very like -> I really like', 'listen the -> listen to the (작음)', 'can to ride -> can ride']);
  DE2(R("I'm work at the farm. It's depend on the horse. He don't know. Everyone are here."), ["I'm work -> I'm working", "It's depend -> It depends", "He don't -> He doesn't", 'Everyone are -> Everyone is']);
  DE2(R('He said me that the informations were wrong'), ['said me -> told me', 'informations -> information']);
  // 맞는 문장에는 아무것도 없어야(잘못 짚지 않기)
  for (const ok of ['He can go and she will come.', 'What is it like? Let it go. Make it work.', 'I agree. She agrees.', 'It depends on the horse.', 'I want to go and I need help.',
    'It took an hour to reach a university and an MBA program.', 'We signed a one-year contract with a European buyer.', "I'm going to the sale. He has gone home.",
    'Since 2019 I have worked here.', 'Yesterday I went there and today I go again.', 'I will go there tomorrow.', 'I listen to music.', 'Almost all horses are healthy.',
    'There are many horses.', 'I really like it.', 'Did he go? Does she have time?', 'I think it is a good horse.', 'I usually go there on weekends.']) {
    DE2(C.ruleErrors(ok), [], ok);
  }
  const e = C.ruleErrors('he go')[0];
  assert.ok(e.type === '주어-동사 일치' && e.hint && e.why && e.major === true && e.i === 0);
  assert.ok(!e.hint.includes('goes'), '힌트는 답을 말하지 않음');
});
t('문법 점수(100낱말당 오류, 작은 것은 반)·오류 없는 문장 비율·문장 나누기', () => {
  assert.strictEqual(C.gramScore([], 50), 100);
  assert.strictEqual(C.gramScore([{ major: true }, { major: true }, { major: false }], 50), 80);
  assert.strictEqual(C.gramScore([{ major: true }], 5), 80, '낱말이 적으면 20낱말로');
  assert.strictEqual(C.gramScore(Array(30).fill({ major: true }), 50), 0);
  DE2(C.splitSents('Hello there. How are you? fine thanks'), ['Hello there.', 'How are you?', 'fine thanks']);
  assert.strictEqual(C.efsOf('I go home. It is good. He go there.', [{ said: 'I go' }, { said: 'He go' }]), 33);
  assert.strictEqual(C.efsOf('', []), null);
});
t('발음(인식 명료도): Claude가 고친 ‘실제로 한 말’과 맞추기 / 인식기 신뢰도·다른 후보 → 의심 낱말(원인), 읽기 점수와 합치기', () => {
  DE2(C.clarityFromSaid('I raced the horse at the lace track yesterday', 'I raced the horse at the race track yesterday.'), { score: 72, sus: [{ w: 'race', got: 'lace', cat: 'rl' }], n: 9, bad: 1 });
  assert.strictEqual(C.clarityFromSaid('same words here', 'Same words here.').score, 100);
  assert.strictEqual(C.clarityFromSaid('', 'Hello.'), null);
  DE2(C.clarityFromSegs([{ text: 'the race track', conf: 0.9, alts: ['the race track', 'the lace track'] }, { text: 'is long', conf: 0.7, alts: [] }]), { score: 84, sus: [{ w: 'race', got: 'lace', cat: 'rl' }] });
  DE2(C.clarityFromSegs([{ text: 'hello', conf: 0 }]), { score: null, sus: [] }, '신뢰도가 없으면 점수 없음');
  assert.strictEqual(C.pronScore(80, null), 80);
  assert.strictEqual(C.pronScore(null, 90), 90);
  assert.strictEqual(C.pronScore(70, 90), 82);
  assert.strictEqual(C.pronScore(null, null), null);
});
t('종합·수준(참고용)·고친 문장 차이·읽을 문장 고르기', () => {
  assert.strictEqual(C.totalOf(80, null, 60), 70);
  assert.strictEqual(C.totalOf(null, null, null), 0);
  DE2([0, 37, 38, 54, 55, 71, 72, 87, 88, 100].map(x => C.levelOf(x).lv), ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'C1', 'C1']);
  assert.strictEqual(C.levelKo('B2'), '중상급');
  DE2(C.wordDiff('I go to home yesterday', 'I went home yesterday.'), [{ t: 'same', w: 'I' }, { t: 'del', w: 'go' }, { t: 'del', w: 'to' }, { t: 'ins', w: 'went' }, { t: 'same', w: 'home' }, { t: 'same', w: 'yesterday.' }]);
  DE2(C.wordDiff('', 'Hi.'), [{ t: 'ins', w: 'Hi.' }]);
  DE2(C.pickRead('I like horses. Yesterday I went to the farm with my trainer. The colt looked very strong and calm. We talked about his next race at the track. Bye.', ['colt', 'race'], 2),
    ['The colt looked very strong and calm.', 'We talked about his next race at the track.']);
  DE2(C.pickRead('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone twentytwo'.split(' ').join(' '), [], 3).length, 1, '끝 부호 없이 길면 앞부분만');
});
t('Claude 평가 묻기·답 다듬기·기록 한 줄·평균', () => {
  const p = C.assessPrompt({ q: 'How was your weekend?' }, 'i go to the farm', 42);
  assert.ok(p.includes('Transcript: "i go to the farm"') && p.includes('How was your weekend?') && p.includes('42 seconds') && p.includes('"misheard"') && p.includes('"corrected"') && p.includes('"errors"'));
  assert.ok(C.assessPrompt({ topic: 'My job' }, 'x', 60).includes('topic: "My job"'));
  assert.ok(C.assessPrompt({ kind: 'flu', topic: 'My job' }, 'x', 60).includes('last round of a 4-3-2 speaking exercise'));
  assert.ok(C.assessPrompt({}, 'x', 60).includes('The learner spoke freely.'));
  const v = C.cleanAssess({ said: 'I go to the farm.', corrected: 'I went to the farm.', errors: [{ said: 'I go', better: 'I went', type: '시제', hint: 'h', why: 'w', major: true }, { said: 'x', better: 'x' }, { said: 'a', better: 'b', type: '이상한 것', major: false }], misheard: [{ heard: 'lace', meant: 'race' }, { heard: 'a', meant: 'a' }], level: 'B1', good: ' 좋아요 ' }, 'i go to the farm');
  DE2(v.errs.map(e => [e.said, e.type, e.major]), [['I go', '시제', true], ['a', '기타', false]]);
  DE2(v.mis, [{ heard: 'lace', meant: 'race' }]);
  assert.strictEqual(v.good, '좋아요');
  assert.strictEqual(v.level, 'B1');
  const w = C.cleanAssess(null, 'raw text');
  assert.ok(w.said === 'raw text' && w.corrected === 'raw text' && !w.errs.length && w.level === '');
  const r = C.evalRecord({ ts: 1000, d: 5, kind: 'q', topic: 'How was your weekend?', flu: { sec: 40, words: 60, wpm: 90, p1: 2, p3: 1, mlr: 5, rep: 1, um: 0, talk: 80 }, g: 80, p: 70, f: 60, src: 'claude', errs: [1, 2], text: 'hello' });
  assert.ok(/^e/.test(r.id));
  DE2({ ...r, id: '' }, { id: '', d: 5, ts: 1000, task: 'q', topic: 'How was your weekend?', sec: 40, words: 60, g: 80, p: 70, f: 60, t: 70, lv: 'B1', src: 'claude', e: 2, m: { wpm: 90, p1: 2, p3: 1, mlr: 5, rep: 1, um: 0, talk: 80 }, x: 'hello' });
  assert.strictEqual(C.evalRecord({ ts: 1, d: 1, kind: 'f', flu: {}, g: null, p: null, f: 50, keepText: false, text: 'secret' }).x, '');
  DE2(C.evalAvg([{ d: 3, g: 80, p: null, f: 60, t: 70 }, { d: 4, g: 60, p: 90, f: 40, t: 63 }, { d: 9, g: 0, p: 0, f: 0, t: 0 }], 1, 5), { g: 70, p: 90, f: 50, t: 67, n: 2 });
  assert.strictEqual(C.evalAvg([], 1, 5), null);
});
t('성과지표 유창성에 말하기 평가 기록도(4-3-2 마지막 라운드 평가는 겹치지 않게 뺌)·기록 합치기(evals)', () => {
  const T = 500;
  const st = { flu: [{ d: T - 2, rounds: [{ sec: 120, pauses: 4 }] }], evals: [{ d: T - 1, sec: 60, m: { p3: 2 }, task: 'q' }, { d: T, sec: 60, m: { p3: 9 }, task: 'flu' }, { d: T, sec: 20, m: { p3: 0 }, task: 'f' }], log: {}, shd: {}, pcards: {}, talks: [], roles: {} };
  DE2(C.kpiValues(st, T).pause, { v: 2, n: 2 });
  const a = { ts: 1, evals: [{ id: 'e1', ts: 5 }] }, b = { ts: 2, evals: [{ id: 'e2', ts: 3 }, { id: 'e1', ts: 5 }] };
  DE2(C.mergeStore(a, b).evals.map(e => e.id), ['e2', 'e1']);
});
// ── 홈 화면에 추가(v2.1)
const A2UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  kakaoA: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  kakaoI: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK/25.9.2 (INAPP)',
  line: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.1.0',
  naver: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.3)',
  webview: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36',
  samsungInKakao: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
};
t('홈 화면에 추가: 브라우저 알아보기(안드로이드 크롬·삼성 인터넷·아이폰·아이패드·카카오톡·라인·네이버·웹뷰·컴퓨터) → 안내 종류', () => {
  const kind = (ua, tp) => { const e = C.a2hsEnvOf(ua, tp); return [e.mobile, C.a2hsKindOf(e)]; };
  DE(kind(A2UA.chrome, 5), [true, 'android']);
  DE(kind(A2UA.samsung, 5), [true, 'samsung']);
  DE(kind(A2UA.iphone, 5), [true, 'ios']);
  DE(kind(A2UA.ipad, 5), [true, 'ios']);          // 아이패드는 맥이라고 알려 오지만 손가락 터치가 있다
  DE(kind(A2UA.mac, 0), [false, 'android']);      // 진짜 맥: 휴대폰이 아니라 카드를 보이지 않는다
  assert.strictEqual(C.a2hsEnvOf(A2UA.desktop, 0).mobile, false);
  for (const k of ['kakaoA', 'kakaoI', 'line', 'naver', 'webview', 'samsungInKakao']) DE(kind(A2UA[k], 5), [true, 'inapp'], k);
  const e = C.a2hsEnvOf(A2UA.samsungInKakao, 5);
  assert.ok(e.kakao && e.inapp && !e.samsung, '카카오톡 안에서는 삼성 인터넷 안내를 쓰지 않음');
  assert.ok(C.a2hsEnvOf(A2UA.kakaoI, 5).ios && C.a2hsEnvOf(A2UA.kakaoA, 5).android);
  DE(kind('', 0), [false, 'android']);
  DE(kind(undefined, undefined), [false, 'android']);
});
t('홈 화면에 추가: 안내 순서(세 줄·메뉴 이름·공유 그림)', () => {
  const text = st => st.map(line => line.map(x => (typeof x === 'string' ? x : x.b || (x.k === 'share' ? '[공유]' : `[${x.k}]`))).join(''));
  const env = k => C.a2hsEnvOf(A2UA[k], 5);
  const steps = k => text(C.a2hsStepsOf(C.a2hsKindOf(env(k)), env(k)));
  for (const k of Object.keys(A2UA)) assert.strictEqual(steps(k).length, 3, k);
  assert.ok(steps('chrome')[0].includes('[⋮]') && steps('chrome')[1].includes('홈 화면에 추가') && steps('chrome')[1].includes('앱 설치'));
  assert.ok(steps('samsung')[0].includes('[≡]') && steps('samsung')[1].includes('현재 페이지 추가 → 홈 화면'));
  assert.ok(steps('iphone')[0].includes('[공유]') && steps('iphone')[1].includes('홈 화면에 추가') && steps('iphone')[2].includes('추가'));
  assert.ok(steps('kakaoA')[1].includes('다른 브라우저로 열기') && steps('kakaoI')[1].includes('Safari'));
  assert.ok(steps('line')[1].includes('Safari로 열기') && steps('naver')[1].includes('Chrome으로 열기'));
  // 굵은 글자(메뉴 이름)는 조각으로 따로
  assert.ok(C.a2hsStepsOf('ios', env('iphone'))[1].some(x => x.b === '홈 화면에 추가'));
  // 문장마다 마침표로 끝남
  for (const k of Object.keys(A2UA)) for (const l of steps(k)) assert.ok(/[.]$/.test(l), `${k}: ${l}`);
});
t('홈 화면에 추가: 앱 안 화면에서 옮겨 갈 주소(카카오톡·라인만, ?add=home)·알림(기록 따로·음성 인식)', () => {
  const U = 'https://example.test/apps/speak/';
  const env = k => C.a2hsEnvOf(A2UA[k], 5);
  assert.strictEqual(C.a2hsExternalOf(env('kakaoA'), U), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(U + '?add=home'));
  assert.strictEqual(C.a2hsExternalOf(env('line'), U), U + '?add=home&openExternalBrowser=1');
  assert.strictEqual(C.a2hsExternalOf(env('naver'), U), null);
  assert.strictEqual(C.a2hsExternalOf(env('webview'), U), null);
  // 알림
  assert.strictEqual(C.a2hsNoteOf('inapp', env('kakaoA'), { has: false, hear: true }), '');
  assert.ok(C.a2hsNoteOf('inapp', env('kakaoA'), { has: true }).startsWith('카카오톡 안 화면에서 연습한 기록'));
  assert.ok(C.a2hsNoteOf('inapp', env('naver'), { has: true }).startsWith('앱 안 화면에서 연습한 기록'));
  const ios = C.a2hsNoteOf('ios', env('iphone'), { has: false, hear: true });
  assert.ok(ios.includes('음성 인식') && ios.includes('Safari') && !ios.includes('기록을 따로'));
  assert.ok(C.a2hsNoteOf('ios', env('iphone'), { has: true, hear: true }).includes('기록을 따로'));
  assert.strictEqual(C.a2hsNoteOf('android', env('chrome'), { has: true, hear: true }), '');
  assert.ok(C.a2hsNoteOf('samsung', env('samsung'), { has: false, hear: false }).includes('크롬에서'));
  assert.ok(C.a2hsNoteOf('android', env('chrome'), {}).includes('크롬에서'));
  assert.strictEqual(C.A2HS_HIDE_DAYS, 60);
});
console.log(fails ? `\n${fails}/${n} 실패` : `\n모두 통과 (${n})`);
process.exit(fails ? 1 : 0);
