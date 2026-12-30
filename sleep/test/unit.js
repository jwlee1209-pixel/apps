// 핵심 코드 시험: node test/unit.js [이름의 일부] — 시각·하룻밤 셈·저녁 할 일·이번 주 할 일·견주기·소리 만들기·들려줄 차례·Word·글꼴에 든 글자·이야기 글
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('./load'), { made, add } = require('./fake'), SRC = path.join(__dirname, '..', 'src');
let fails = 0, n = 0; const only = process.argv[2] || '';
const t = (name, fn) => { if (only && !name.includes(only)) return; n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || String(e)).split('\n').slice(0, 12).join(' | ')); } };
const eq = assert.deepStrictEqual, at = (d, h, m = 0) => +new Date(2031, 2, d, h, m), MIN = 60000;

t('하룻밤은 저녁의 날짜로 부르고 낮 12시에 넘어간다', () => {
  eq([C.nightId(at(14, 23, 10)), C.nightId(at(15, 0, 20)), C.nightId(at(15, 11, 59)), C.nightId(at(15, 12, 0))], ['2031-03-14', '2031-03-14', '2031-03-14', '2031-03-15']);
  eq([C.atMin('2031-03-14', 1390), C.atMin('2031-03-14', 420), C.atMin('2031-03-31', 0)], [at(14, 23, 10), at(15, 7), +new Date(2031, 3, 1, 0, 0)]);
  eq([C.addDays('2031-02-27', 2), C.addDays('2031-03-14~2', -1), C.addDays('2031-12-31', 1)], ['2031-03-01', '2031-03-13', '2032-01-01']);
});
t('시각과 길이를 우리말로', () => {
  eq([1350, 0, 200, 420, 660, 720, 750, 1080, 1260].map(C.clockText), ['밤 10시 30분', '밤 12시', '새벽 3시 20분', '아침 7시', '오전 11시', '낮 12시', '낮 12시 30분', '저녁 6시', '밤 9시']);
  eq([0, 59, 60, 432].map(C.lenText), ['0분', '59분', '1시간', '7시간 12분']); eq([1, 2, 10, 11].map(C.times), ['한 번', '두 번', '열 번', '11번']);
  eq([C.josa('물', '을/를'), C.josa('커피', '을/를'), C.josa('길', '으로/로'), C.josa('3', '이/가')], ['물을', '커피를', '길로', '3이']);
});
t('누른 자취에서 깬 수와 화장실: 처음 튼 소리는 빼고, 25분 안의 누름은 한 번으로, 화장실은 다녀온 수대로', () => {
  const n = { id: '2031-03-14', bed: at(14, 23, 10), up: at(15, 7), ev: [{ t: at(14, 23, 10), k: 'calm', first: 1 }, { t: at(15, 1, 30), k: 'wc' }, { t: at(15, 1, 35), k: 'back' }, { t: at(15, 1, 55), k: 'calm' }, { t: at(15, 4, 0), k: 'calm' }, { t: at(15, 4, 10), k: 'hide' }, { t: at(15, 5, 30), k: 'wc' }] };
  eq(C.wakesOf(n).map(w => [w.a, w.b, w.wc]), [[at(15, 1, 30), at(15, 1, 55), 1], [at(15, 4), at(15, 4), 0], [at(15, 5, 30), at(15, 5, 30), 1]]);
  eq(C.guessOf(n), { wake: 3, wc: 2, waso: 55 }); eq(C.sumOf(n).tib, 470); eq(C.sumOf(n).tst, null, '아침 기록 전에는 잔 시간을 말하지 않는다');
  n.am = { q: 3, sol: 15, wake: 2, wc: 1, waso: 30, tags: [] }; const s = C.sumOf(n); eq([s.wake, s.wc, s.tst, s.se], [2, 1, 425, 90], '아침에 적은 것이 먼저');
});
t('코골이 모으기: 20분도 못 들었으면 말하지 않고, 10분 칸과 가장 잦은 때', () => {
  const e = k => ({ id: '2031-03-14', bed: at(14, 23, 0), up: at(15, 7), earAt: at(14, 23, 0), ev: [], ear: { min: Array.from({ length: k }, (_, i) => [i, 60, 0, -60, i >= 120 && i < 180 ? 48 : 0, 10, i === 130 ? 1 : 0]), gap: k > 130 ? [[at(15, 1, 10), 23.4, 9]] : [] } });
  eq(C.earOf(e(19)), null); const s = C.earOf(e(400)); eq([s.heard, s.snore, s.gaps, s.longest], [400, 48, 1, 23.4]);
  const L = C.slotsOf(e(400)); eq([L.length, L[12].snore, L[12].gap, L[13].gap, L[11].snore], [40, 0.8, 0, 1, 0]); eq(C.peakOf(e(400)), at(15, 1, 30));
  const txt = C.tellNight(e(400)).join(' '); for (const w of ['8시간 누워', '한 번도 깨지 않았어요', '코골이는 48분, 새벽 1시 30분쯤', '10초 넘게 끊겼다 이어진 것이 한 번', '23초']) assert(txt.includes(w), w + ' 없음: ' + txt);
  assert(!/무호흡/.test(txt), '끊긴 것을 무호흡이라고 부르지 않는다');
});
t('저녁에 할 일은 눕는 때에서 거꾸로, 해당하는 것만', () => {
  const all = C.prepOf(1410, { snore: 1, apnea: 1, wc: 1, tube: 1 }, ''), by = Object.fromEntries(all.map(p => [p.id, C.prepWhen(p)]));
  eq(by, { coffee: '오후 2시 30분 뒤로', soup: '저녁 먹을 때', alcohol: '저녁에', water: '저녁 8시 30분부터', light: '밤 10시 30분부터', toilet: '밤 11시 20분에', side: '밤 11시 30분에' });
  eq(C.prepOf(1410, {}, '').map(p => p.id), ['coffee', 'light', 'toilet']); const pap = C.prepOf(30, { apnea: 1 }, 'use'); eq(pap.map(p => p.id), ['coffee', 'alcohol', 'light', 'mask', 'toilet']); eq(C.prepWhen(pap[3]), '밤 12시 10분에');
});
t('이번 주에 해 볼 것: 해당하는 것 가운데 안 해 본 것부터, 이레를 채우면 다음 것, 근거가 모두 있다', () => {
  const has = { snore: 1, apnea: 1, wc: 1, tube: 1 }; eq(C.nextGoal(has, '', {}), 'sound'); eq(C.nextGoal(has, '', { sound: 'x' }), 'water'); eq(C.nextGoal({}, '', {}), 'rise'); assert(!C.goalsFor(has, 'use').some(g => g.id === 'side'), '양압기를 쓰면 옆으로 눕기는 권하지 않는다');
  const N = made('2031-03-15', 9), r = C.goalRun({ id: 'water', from: N[2].id }, N, { up: 420 }); eq([r.days, r.over, r.good], [7, true, N.slice(2).filter(x => !x.am.tags.includes('water')).length]);
  for (const g of C.GOALS) assert(C.factOf(g.fact), g.id + ' 의 근거 없음'); const past = Object.fromEntries(C.GOALS.map(g => [g.id, 'x'])); assert(C.goalOf(C.nextGoal(has, '', past, N, { up: 420 })), '다 해 봤으면 가장 못 지킨 것');
});
t('견주기: 셋씩 모이지 않았거나 차이가 작으면 말하지 않고, 뚜렷한 것은 찾아낸다', () => {
  const N = made('2031-03-30', 28), L = C.comparisons(N); assert(L.length > 0 && L.length <= 4); assert(L.some(c => c.tag === 'alcohol' && c.m === 'snore' && c.a > c.b), JSON.stringify(L.map(c => [c.tag, c.m])));
  eq(C.comparisons(N.slice(0, 4)), []); const flat = N.map(x => Object.assign({}, x, { ear: null, am: Object.assign({}, x.am, { wake: 2, wc: 1 }) })); eq(C.comparisons(flat), []);
  const w = C.weekTrend(N, '2031-03-29'); assert(w && w.now.n >= 3 && w.was.n >= 3); eq(C.weekTrend(N.slice(-5), '2031-03-29'), null); eq(C.slept([{ id: 'a', bed: 1, nap: true }, { id: 'b', bed: 1 }]).length, 1, '낮잠은 평균에 넣지 않는다');
});
t('만드는 소리: 크기가 고르고, 튀지 않고, 이은 자리가 매끈하고, 휴대폰에서 들리는 높이에 힘이 있다', () => {
  for (const k of C.NOISES) {
    const [L, R] = C.noiseOfKind(k.id, 24000), rms = Math.sqrt(L.reduce((a, v) => a + v * v, 0) / L.length), top = L.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    assert(L.length === k.sec * 24000 && R.length === L.length, k.id + ' 길이'); assert(rms > 0.05 && rms < 0.11, `${k.id} 세기 ${rms}`); assert(top < 0.7, `${k.id} 가장 큰 값 ${top}`); assert(L.every(Number.isFinite), k.id);
    let d = 0; for (let i = 1; i < 4000; i++) d += (L[i] - L[i - 1]) ** 2; d = Math.sqrt(d / 4000); assert(Math.abs(L[0] - L[L.length - 1]) < d * 6, k.id + ' 이은 자리가 튐');
  }
  const b = C.breathOf(24000), part = (a, z) => Math.sqrt(b.slice(a * 24000, z * 24000).reduce((s, v) => s + v * v, 0) / ((z - a) * 24000)); eq(b.length, 240000); assert(part(3.5, 4.5) > part(0, 0.5) * 2.5 && part(3.5, 4.5) > part(9, 9.9) * 2.5, '숨의 오르내림'); assert(C.BREATH.out > C.BREATH.inn, '내쉬는 것이 더 길다');
  const c = C.chimeOf(24000); assert(c.length === 144000 && Math.max(...c.slice(0, 50000)) < 0.8);
});
t('들려줄 차례: 그 밤에 안 들은 것, 오래전에 들은 것부터. 낱말은 모두 한 번씩, 첫 글자가 잇달지 않게', () => {
  const T = ['a', 'b', 'c']; eq(C.nextStory(T, [], { a: 5, b: 3 }), 'c'); eq(C.nextStory(T, ['c'], { a: 5, b: 3, c: 9 }), 'b'); eq(C.nextStory(T, ['c', 'b', 'a'], { a: 9, b: 8, c: 7 }), 'c');
  const W = fs.readFileSync(path.join(SRC, 'audio/words.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').join(' ').trim().split(/\s+/); eq(new Set(W).size, W.length, '겹친 낱말'); assert(W.length >= 100);
  for (let s = 1; s < 20; s++) { const r = C.rng(s), o = C.wordOrder(W, r); eq(new Set(o).size, W.length); assert(o.slice(0, 60).every((x, i) => !i || W[x][0] !== W[o[i - 1]][0]), '첫 글자가 잇달음'); }
  assert(C.wordGap(0) < C.wordGap(10) && C.wordGap(100) < 12);
});
t('이야기 글: 일곱 편, 저마다 정해진 길이, 시각·숫자·물음·느낌표가 없고 의학 이야기가 없다', () => {
  const raw = fs.readFileSync(path.join(SRC, 'audio/stories.txt'), 'utf8').split('\n== ').slice(1), T = raw.map(b => [b.split('|')[0].trim(), b.slice(b.indexOf('\n') + 1)]), tales = T.filter(([id]) => !['body', 'breath', 'words'].includes(id)); eq(tales.length, 7);
  for (const [id, b] of T) { assert(!/[0-9?!A-Za-z]/.test(b), id + ' 에 숫자·물음·느낌표·영문'); assert(!/무호흡|치료|처방|진단|의사|효과/.test(b), id + ' 에 의학 이야기'); }
  for (const [id, b] of tales) { const k = b.replace(/[^가-힣]/g, '').length; assert(k > 800 && k < 2200, `${id} ${k}자`); }
});
t('진료용 Word: 조각이 다 있고, 글이 맞고, 특수 글자를 가리고, 끊긴 수를 AHI 라고 하지 않는다', () => {
  const N = made('2031-03-15', 14); N[3].am = null; const x = C.reportBody(N, '2031-03-15', { pap: '' }), b = Buffer.from(C.docxOf(x, 'A & B <c>', new Date(2031, 2, 15))); eq(b.readUInt32LE(0), 0x04034b50);
  const s = b.toString('utf8'); for (const f of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml']) assert(s.includes(f), f); assert(s.includes('A &amp; B &lt;c&gt;'));
  const plain = x.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''); for (const w of ['14일 밤의 기록', '밤에 화장실 가는 수', '적지 않음', '무호흡·저호흡 지수(AHI)와 다릅니다', '수면다원검사를 받아야 하는지', '검사나 진단 결과가 아닙니다']) assert(plain.includes(w), w + ' 없음'); assert(!/undefined|NaN|null/.test(plain), plain.match(/.{20}(undefined|NaN|null).{10}/));
  assert(!C.reportBody(N, '2031-03-15', { pap: 'use' }).includes('수면다원검사를 받아야')); const bare = made('2031-03-15', 5).map(n => Object.assign({}, n, { ear: null })); assert(!/undefined|NaN|null/.test(C.reportBody(bare, '2031-03-15', {}).replace(/<[^>]+>/g, '')));
});
t('제목 글꼴에 화면 글의 모든 글자가 들어 있다(없으면 tools/font.py)', () => {
  const have = new Set(fs.readFileSync(path.join(SRC, 'web/batang.txt'), 'utf8')), text = ['core', 'js'].flatMap(d => fs.readdirSync(path.join(SRC, d)).map(f => fs.readFileSync(path.join(SRC, d, f), 'utf8'))).join('') + fs.readFileSync(path.join(SRC, 'audio/stories.txt'), 'utf8').split('\n').filter(l => l.startsWith('== ')).join('');
  eq([...new Set(text)].filter(c => c >= '가' && c <= '힣' && !have.has(c)).join(''), '');
});
t('근거마다 출처가 있고 https 주소다', () => { for (const f of C.FACTS) { assert(f.p.length && f.src.length, f.id); for (const [n, u] of f.src) assert(n && /^https:\/\//.test(u), f.id); } });
t('이야기 색인: 두 목소리가 모두 있고 낱말마다 자리가 있다', () => {
  const A = JSON.parse(fs.readFileSync(path.join(SRC, 'audio/index.json'), 'utf8')); eq(A.stories.map(s => s.id).sort(), ['body', 'breath', 'cabin', 'books', 'farm', 'orchard', 'summer', 'train', 'turf', 'wordlist', 'words'].sort());
  for (const s of A.stories) for (const v of ['f', 'm']) { assert(s.file[v] && s.file[v].n > 5000 && s.sec[v] > 5, s.id + v); assert.strictEqual(fs.statSync(path.join(SRC, 'audio', v, s.id + '.webm')).size, s.file[v].n); }
  const w = A.stories.find(s => s.id === 'wordlist'); for (const v of ['f', 'm']) { eq(w.at[v].length, A.words.length); for (let i = 0; i < w.at[v].length; i++) { const [a, d] = w.at[v][i]; assert(d > 0.25 && d < 2.2 && a + d <= w.sec[v] + 0.6, `${v} ${A.words[i]} ${a} ${d}`); } }
});
console.log(`\n${n - fails}/${n} 통과`); process.exit(fails ? 1 : 0);
