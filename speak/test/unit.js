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
console.log(fails ? `\n${fails}/${n} 실패` : `\n모두 통과 (${n})`);
process.exit(fails ? 1 : 0);
