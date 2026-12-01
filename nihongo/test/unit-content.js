// 내용 점검: node test/unit-content.js
//  · 37단원 × 8낱말, 낱말 이름·뜻이 겹치지 않음, 모든 낱말에 예문
//  · 모든 한자에 읽기(후리가나)와 훈음, 한글 소리에 가나가 남지 않음
//  · 동사 그룹(2그룹은 い·え단 + る, 1그룹 예외 帰る·入る·走る·知る), 형용사 끝
//  · 우리말 활용·활용표에 빈 곳 없음, 문장 덩이마다 우리말
//  · 단원마다 조사 연습 문장, 조사 공부 15가지
const assert = require('assert');
const L = require('./load.js')();
let fails = 0, count = 0;
const t = (name, fn) => { count++; try { fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const KJ = /[㐀-鿿々]/, KANA = /[぀-ヿ]/;
const allSents = [...L.SENTS, ...L.PARTICLES.flatMap(P => P.sents)];

t('37단원, 단원마다 8낱말·문장 3개 이상', () => {
  assert.strictEqual(L.UNITS.length, 37);
  for (const U of L.UNITS) { assert.strictEqual(U.words.length, 8, U.title); assert(U.sents.length >= 3, U.title); assert(U.gram && U.tip, U.title); }
  assert.strictEqual(L.WORDS.length, 296);
});
t('단원 번호가 차례대로', () => L.UNITS.forEach((U, i) => assert.strictEqual(U.no, i + 1)));
t('낱말 이름(id)·뜻이 겹치지 않음', () => {
  assert.strictEqual(new Set(L.WORDS.map(w => w.id)).size, L.WORDS.length);
  const seen = new Map();
  for (const w of L.WORDS) { assert(!seen.has(w.mean), `${w.id} ↔ ${seen.get(w.mean)}: ${w.mean}`); seen.set(w.mean, w.id); }
});
t('명사가 절반 넘게(자주 쓰는 명사 위주), 동사·형용사·인사', () => {
  const n = L.WORDS.filter(w => w.kind === 'n').length, v = L.WORDS.filter(w => w.kind === 'v').length, a = L.WORDS.filter(w => w.kind === 'i' || w.kind === 'na').length;
  assert(n > L.WORDS.length / 2, `명사 ${n}`); assert(v >= 55, `동사 ${v}`); assert(a >= 30, `형용사 ${a}`);
});
t('모든 낱말에 예문, 예문에 그 낱말이 들어 있음', () => {
  for (const w of L.WORDS) {
    assert(w.ex, w.id);
    if (w.cat === '인사') continue;
    const txt = L.sentText(w.ex), d = L.furiText(w.ja);
    const stem = w.kind === 'v' ? (d.endsWith('する') ? d.slice(0, -2) : d.slice(0, -1)) : w.kind === 'i' ? d.slice(0, -1) : d;
    assert(txt.includes(stem) || (w.id === '早い' && txt.includes('早')), `${w.id}: ${txt}`);
  }
});
t('모든 한자에 읽기(문장·낱말)', () => {
  for (const s of allSents) for (const c of s.chunks) assert(!KJ.test(L.furiKana(c.ja)), `${c.ja} | ${s.src}`);
  for (const w of L.WORDS) assert(!KJ.test(w.kana), w.id);
});
t('후리가나 괄호 짝·빈칸 없음', () => {
  for (const s of allSents) for (const c of s.chunks) {
    assert.strictEqual((c.ja.match(/\[/g) || []).length, (c.ja.match(/\]/g) || []).length, c.ja);
    assert(!/\s/.test(c.ja + c.jp), `빈칸: ${s.src}`);
    assert(c.ja || c.jp, `빈 덩이: ${s.src}`);
    assert(c.ko || c.kp, `우리말 없음: ${s.src}`);
  }
});
t('한글 소리에 가나가 남지 않음', () => {
  for (const w of L.WORDS) assert(!KANA.test(w.yomi), `${w.id} ${w.yomi}`);
  for (const s of allSents) for (const c of s.chunks) assert(!KANA.test(L.chunkYomi(c)), `${c.ja}${c.jp} ${L.chunkYomi(c)}`);
});
t('낱말의 한자 훈음이 모두 있음', () => {
  const miss = new Set();
  for (const w of L.WORDS) for (const [k, v] of L.kanjiOf(w.ja)) if (!v) miss.add(k);
  assert.strictEqual([...miss].join(''), '');
});
t('동사 그룹', () => {
  const G1_RU = ['帰る', '入る', '走る', '知る'];
  for (const w of L.WORDS.filter(x => x.kind === 'v')) {
    const k = w.kana, end = k.slice(-1), prev = k.slice(-2, -1);
    assert('うくぐすつぬぶむる'.includes(end), w.id);
    if (w.g === 2) assert(end === 'る' && /[いきぎしじちにひびみりえけげせぜてでねべめれ]/.test(prev), `2그룹? ${w.id}`);
    if (w.g === 1 && end === 'る' && /[いきしちにひみりえけせてねへめれ]/.test(prev)) assert(G1_RU.includes(w.id), `1그룹 예외 목록에 없음: ${w.id}`);
    if (w.g === 3) assert(w.kana.endsWith('する') || w.kana === 'くる', w.id);
  }
});
t('형용사 끝: い형용사는 い, な형용사 중 글자가 い로 끝나는 것은 嫌い·きれい만', () => {
  for (const w of L.WORDS.filter(x => x.kind === 'i')) assert(w.kana.endsWith('い'), w.id);
  assert.deepStrictEqual(L.WORDS.filter(x => x.kind === 'na' && x.id.endsWith('い')).map(x => x.id).join(','), '嫌い,きれい');
});
t('우리말 활용·활용표에 빈 곳 없음', () => {
  for (const w of L.WORDS.filter(x => x.kind !== 'n')) {
    assert(w.ko, `우리말 활용 없음 ${w.id}`);
    const f = L.koForms(w.ko, w.kind === 'v' ? 'v' : 'a');
    for (const k in f) assert(f[k] && !/undefined|NaN/.test(f[k]), `${w.id} ${k}`);
    for (const r of L.jaTable(w)) assert(r.ja && r.ko && !/undefined/.test(r.ja + r.ko), `${w.id} ${r.f}`);
  }
});
t('조사 연습 문장: 단원마다(인사 단원 빼고) 둘 이상', () => {
  for (const U of L.UNITS.slice(1)) {
    const n = L.SENTS.filter(s => s.unit === U.i && s.chunks.some(L.drillable)).length;
    assert(n >= 2, `${U.no} ${U.title}: ${n}`);
  }
});
t('조사 공부 15가지, 예문 모두 읽힘', () => {
  assert.strictEqual(L.PARTICLES.length, 15);
  for (const P of L.PARTICLES) { assert(P.pts.length >= 1, P.p); assert.strictEqual(P.sents.length, P.pts.length); }
  for (const p of ['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'から', 'まで', 'より', 'や']) assert(L.sentsWithParticle(p).length >= 3, p);
});
t('주의할 짝이 고루 들어 있음(に乗る·に会う·が好き·が分かる·を降りる·になる)', () => {
  const pits = new Set();
  for (const s of L.SENTS) for (const c of s.chunks) if (L.isPitfall(c)) pits.add(c.jp + ':' + c.kp);
  for (const k of ['に:을', 'に:를', 'が:을', 'が:를', 'を:에서', 'に:가']) assert(pits.has(k), k);
});
t('우리말 조사가 앞말 받침에 맞음', () => {
  for (const s of allSents) for (const c of s.chunks) if (c.kp && c.kp[0] !== '(') assert.strictEqual(c.kp, L.josa(c.ko, c.kp), `${c.ko}|${c.kp}`);
});
t('조사 고르기·활용 문제가 모든 문장·낱말에서 만들어짐', () => {
  for (const s of L.SENTS) for (let i = 0; i < 3; i++) {
    const q = L.particleQ(s);
    if (!q) break;
    assert.strictEqual(q.choices.length, 4, s.src);
    assert.strictEqual(new Set(q.choices).size, 4, s.src);
    const eqv = { に: 'へ', へ: 'に', と: 'や', や: 'と' }[q.ans];
    assert(!eqv || !q.choices.includes(eqv), s.src);
  }
  for (const w of L.WORDS.filter(x => x.kind !== 'n')) for (const f of L.conjForms(w, 99)) {
    const q = L.conjQ(w, f);
    assert.strictEqual(new Set(q.choices.map(L.furiKana)).size, 4, `${w.id} ${f}`);
  }
});
t('활용 우리말 풀이가 꼴마다 다름(문제가 하나로 정해짐)', () => {
  for (const w of L.WORDS.filter(x => x.kind !== 'n')) {
    const fs = L.conjForms(w, 99), kos = fs.map(f => L.conjKo(w, f));
    assert.strictEqual(new Set(kos).size, kos.length, `${w.id}: ${kos.join(' / ')}`);
  }
});

console.log(fails ? `unit-content: ${fails}/${count} 실패` : `unit-content: ${count}개 모두 통과`);
process.exit(fails ? 1 : 0);
