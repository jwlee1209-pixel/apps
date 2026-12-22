// 핵심 코드 시험: node test/unit-core.js
//  · 가나 → 한글 소리(받침 ん·っ, 긴소리, 조사 は·へ, 동사 끝 う, て+います)
//  · 우리말 조사 고르기·우리말 활용(불규칙 포함)
//  · 일본어 활용(1·2·3그룹, 예외, い·な형용사)과 틀린 보기, 활용 풀이(규칙 한 줄)
//  · 나란히 문장 읽기(조사 고침·서술어·풀이·주의할 짝)
//  · 복습 일정·오늘의 학습 짜기·문제 만들기
const assert = require('assert');
const L = require('./load.js')();
let fails = 0, count = 0;
const t = (name, fn) => { count++; try { fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
// vm 안의 배열·객체는 원형이 달라 JSON 으로 맞춘 뒤 견준다
const J = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ── 가나 → 한글 ──
const H = L.kanaHangul;
t('받침 ん: ㅁ(ま·ば·ぱ 앞)·ㅇ(か·が 앞)·ㄴ', () => eq(['しんぶん', 'さんぽ', 'ぎんこう', 'べんきょう', 'にほん', 'でんわ', 'てんいん'].map(x => H(x)), ['심분', '삼포', '깅코-', '벵쿄-', '니혼', '덴와', '텐인']));
t('받침 っ: ㄱ(か 앞)·ㅂ(ぱ 앞)·ㅅ', () => eq(['がっこう', 'きっぷ', 'きって', 'ざっし', 'ちょっと'].map(x => H(x)), ['각코-', '킵푸', '킷테', '잣시', '촛토']));
t('긴소리: 히라가나 모음 겹침과 ー', () => eq(['せんせい', 'ありがとう', 'おおきい', 'とおい', 'ゆうびん', 'いいえ', 'コーヒー', 'パーティー'].map(x => H(x)), ['센세-', '아리가토-', '오-키-', '토-이', '유-빈', '이-에', '코-히-', '파-티-']));
t('가타카나 모음 겹침은 그대로(ソウル)', () => eq(H('ソウル'), '소우루'));
t('조사 は·へ·を = 와·에·오, こんにちは', () => eq([H('は', { particle: true }), H('へ', { particle: true }), H('を', { particle: true }), H('には', { particle: true }), H('こんにちは')], ['와', '에', '오', '니와', '콘니치와']));
t('동사 기본형 끝 う 는 합치지 않음', () => eq([H('おもう', { verb: true }), H('おもう'), H('かう', { verb: true })], ['오모우', '오모-', '카우']));
t('て+います 는 테이마스', () => eq([H('みて+います'), L.chunkYomi(L.parseSent('住[す]んでいます/살고 있습니다').chunks[0])], ['미테이마스', '슨데이마스']));
t('요음·외래 소리', () => eq(['きょう', 'しゃしん', 'じゅぎょう', 'ファイル', 'ティッシュ'].map(x => H(x)), ['쿄-', '샤신', '주교-', '화이루', '팃슈']));
t('가나 표: 기본 46·탁음 25·요음 33, 묶음 18', () => eq([L.KANA_LIST.filter(x => x.set === 'basic').length, L.KANA_LIST.filter(x => x.set === 'daku').length, L.KANA_LIST.filter(x => x.set === 'yoon').length, L.KANA_GROUPS.length], [46, 25, 33, 18]));
t('히라가나 ↔ 가타카나', () => eq([L.toKata('きゃべつ'), L.toHira('コーヒー')], ['キャベツ', 'こーひー']));

// ── 후리가나 ──
t('후리가나 읽기: 한자 덩이만', () => eq(L.furiParse('お名前[なまえ]は'), [{ b: 'お' }, { b: '名前', r: 'なまえ' }, { b: 'は' }]));
t('글자·읽기·소리 낼 글', () => eq([L.furiText('勉強[べんきょう]します'), L.furiKana('昼[ひる]ご飯[はん]'), L.furiSpeak('今日[きょう]は学校[がっこう]に行[い]きます')], ['勉強します', 'ひるごはん', 'きょうは学校にいきます']));

// ── 우리말 조사·활용 ──
t('조사 고르기', () => eq([L.josa('밥', '를'), L.josa('차', '을'), L.josa('지하철', '으로'), L.josa('택시', '으로'), L.josa('펜', '로'), L.josa('다나카 씨', '은'), L.josa('누', '이'), L.josa('신칸센', '로'), L.josa('학교', '에서')], ['을', '를', '로', '로', '으로', '는', '가', '으로', '에서']));
const K = (s, p) => { const f = L.koForms(s, p); return [f.polite, f.politeNeg, f.politePast, f.lets, f.mod, f.plain]; };
t('우리말 활용: 규칙', () => eq(K('먹다 먹어', 'v'), ['먹습니다', '먹지 않습니다', '먹었습니다', '먹읍시다', '먹는', '먹는다']));
t('우리말 활용: 받침 없음·하다', () => { eq(K('가다 가', 'v'), ['갑니다', '가지 않습니다', '갔습니다', '갑시다', '가는', '간다']); eq(K('공부하다 공부해', 'v'), ['공부합니다', '공부하지 않습니다', '공부했습니다', '공부합시다', '공부하는', '공부한다']); });
t('우리말 활용: ㄹ 탈락', () => { eq(K('살다 살아', 'v'), ['삽니다', '살지 않습니다', '살았습니다', '삽시다', '사는', '산다']); eq(K('길다 길어', 'a').slice(0, 3).concat(K('길다 길어', 'a')[4]), ['깁니다', '길지 않습니다', '길었습니다', '긴']); });
t('우리말 활용: ㄷ·ㅂ·ㅎ 불규칙', () => {
  eq(K('듣다 들어 u=들으', 'v'), ['듣습니다', '듣지 않습니다', '들었습니다', '들읍시다', '듣는', '듣는다']);
  eq(L.koForms('춥다 추워 u=추우', 'a').mod, '추운');
  eq(L.koForms('빨갛다 빨개 u=빨가', 'a').mod, '빨간');
  eq(L.koForms('돕다 도와 u=도우', 'v').lets, '도웁시다');
});
t('우리말 활용: 있다·없다, 알다·모르다', () => {
  const a = L.koForms('있다 있어 n=없다,없어', 'v'), b = L.koForms('알다 알아 n=모르다,몰라', 'v');
  eq([a.politeNeg, a.neg, a.politePastNeg, a.mod], ['없습니다', '없다', '없었습니다', '있는']);
  eq([b.polite, b.politeNeg, b.neg], ['압니다', '모릅니다', '모른다']);
  eq(L.koForms('맛있다 맛있어', 'a').mod, '맛있는');
});
t('품사 바꾸기(好き → 좋아하다 = 동사)', () => eq(L.koForms('좋아하다 좋아해 p=v', 'a').mod, '좋아하는'));

// ── 일본어 활용 ──
const V = (w, g) => { const f = L.jaVerb(w, g); return ['masu', 'te', 'ta', 'nai', 'mashou'].map(k => L.furiText(f[k])); };
t('1그룹: 끝소리 바꾸기', () => {
  eq(V('書[か]く', 1), ['書きます', '書いて', '書いた', '書かない', '書きましょう']);
  eq(V('読[よ]む', 1), ['読みます', '読んで', '読んだ', '読まない', '読みましょう']);
  eq(V('買[か]う', 1), ['買います', '買って', '買った', '買わない', '買いましょう']);
  eq(V('泳[およ]ぐ', 1), ['泳ぎます', '泳いで', '泳いだ', '泳がない', '泳ぎましょう']);
  eq(V('話[はな]す', 1), ['話します', '話して', '話した', '話さない', '話しましょう']);
  eq(V('待[ま]つ', 1), ['待ちます', '待って', '待った', '待たない', '待ちましょう']);
  eq(V('遊[あそ]ぶ', 1), ['遊びます', '遊んで', '遊んだ', '遊ばない', '遊びましょう']);
  eq(V('帰[かえ]る', 1), ['帰ります', '帰って', '帰った', '帰らない', '帰りましょう']);
});
t('예외: 行く → 行って, ある → ない', () => { eq(V('行[い]く', 1).slice(1, 3), ['行って', '行った']); eq(L.jaVerb('ある', 1).nai, 'ない'); });
t('2그룹: る 떼기', () => eq(V('食[た]べる', 2), ['食べます', '食べて', '食べた', '食べない', '食べましょう']));
t('3그룹: する·来る(읽기 바뀜)', () => {
  eq(V('勉強[べんきょう]する', 3), ['勉強します', '勉強して', '勉強した', '勉強しない', '勉強しましょう']);
  const k = L.jaVerb('来[く]る', 3);
  eq([k.masu, k.nai, k.te], ['来[き]ます', '来[こ]ない', '来[き]て']);
});
t('ています 는 낱말 경계(+)', () => eq([L.jaVerb('見[み]る', 2).teiru, L.furiText(L.jaVerb('見[み]る', 2).teiru)], ['見[み]て+います', '見ています']));
t('い형용사·いい·な형용사', () => {
  const a = L.jaAdj('高[たか]い', 'i'), g = L.jaAdj('いい', 'i'), n = L.jaAdj('静[しず]か', 'na');
  eq([a.neg, a.past, a.te].map(L.furiText), ['高くないです', '高かったです', '高くて']);
  eq([g.neg, g.past], ['よくないです', 'よかったです']);
  eq([n.neg, n.past, n.mod].map(L.furiText), ['静かじゃないです', '静かでした', '静かな']);
});
const W = (ja, kind, g) => ({ ja, kind, g });
t('틀린 보기: 그룹을 잘못 본 꼴', () => {
  assert(L.jaWrong(W('食[た]べる', 'v', 2), 'masu').includes('食[た]べります'));
  assert(L.jaWrong(W('帰[かえ]る', 'v', 1), 'masu').includes('帰[かえ]ます'));
  assert(L.jaWrong(W('書[か]く', 'v', 1), 'te').includes('書[か]って'));
  assert(L.jaWrong(W('勉強[べんきょう]する', 'v', 3), 'nai').includes('勉強[べんきょう]さない'));
  assert(L.jaWrong(W('高[たか]い', 'i'), 'past').includes('高[たか]いでした'));
  assert(L.jaWrong(W('きれい', 'na'), 'neg').includes('きれくないです'));
});
t('틀린 보기에 정답이 없다', () => {
  for (const w of L.WORDS.filter(x => x.kind !== 'n')) for (const f of L.conjForms(w, 99)) {
    const right = L.furiKana(L.jaFormOf(w, f));
    assert(!L.jaWrong(w, f).some(x => L.furiKana(x) === right), `${w.id} ${f}`);
  }
});
t('활용 풀이: 모든 동사·형용사 꼴에 규칙이 있다(붙는 끝말만 되풀이하지 않음)', () => {
  for (const w of L.WORDS.filter(x => x.kind !== 'n')) for (const f of L.conjForms(w, 99)) {
    const rule = L.conjRule(w, f), tail = L.furiText(L.jaFormOf(w, f)).replace(L.furiText(w.ja), '');
    assert(/[가-힣→]/.test(rule) && rule.length > 5 && rule !== tail, `${w.id} ${f}: ${rule}`);
  }
});
t('な형용사 풀이: 낱말은 그대로, い형용사 꼴과 견주기, い로 끝나는 말', () => {
  const r = (id, f) => L.conjRule(L.WORD[id], f);
  eq(r('元気', 'pastNeg'), '낱말은 그대로 두고 뒤에 じゃなかったです를 붙입니다. くなかったです는 い형용사에 쓰는 꼴입니다.');
  eq(r('静か', 'desu'), '낱말은 그대로 두고 뒤에 です를 붙입니다.');
  assert(/낱말 뒤에 な를 붙입니다/.test(r('有名', 'mod')));
  assert(/きれい는 い로 끝나도 な형용사입니다/.test(r('きれい', 'neg')) && /嫌い는 い로 끝나도/.test(r('嫌い', 'past')));
  assert(!/끝나도/.test(r('元気', 'neg')));
});

// ── 나란히 문장 ──
t('문장 읽기: 덩이·조사·서술어·풀이', () => {
  const s = L.parseSent('私[わたし]|は/저|가 · 電車[でんしゃ]|に/전철|를 · 乗[の]ります/탑니다 # 풀이');
  eq(s.chunks.map(c => [c.ja, c.jp, c.ko, c.kp, c.pred]), [['私[わたし]', 'は', '저', '가', false], ['電車[でんしゃ]', 'に', '전철', '을', false], ['乗[の]ります', '', '탑니다', '', true]]);
  eq(s.note, '풀이');
  eq([L.sentText(s), L.sentKo(s)], ['私は電車に乗ります', '저가 전철을 탑니다']);
});
t('주의할 짝: に·を(을)·が·を(에서)', () => {
  const pit = src => L.isPitfall(L.parseSent(src).chunks[0]);
  eq([pit('電車[でんしゃ]|に/전철|을 · 乗[の]ります/탑니다'), pit('音楽[おんがく]|が/음악|을 · 好[す]きです/좋아합니다'), pit('電車[でんしゃ]|を/전철|에서 · 降[お]ります/내립니다'), pit('学校[がっこう]|に/학교|에 · 行[い]きます/갑니다'), pit('日本[にほん]|には/일본|에는 · 山[やま]|が/산|이 · 多[おお]いです/많습니다')], [true, true, true, false, false]);
});
t('가운데 서술어(*)', () => eq(L.parseSent('店[みせ]|は/가게|는 · *安[やす]くて/싸고 · おいしいです/맛있습니다').chunks.map(c => c.pred), [false, true, true]));

// ── 복습 일정 ──
t('라이트너 상자: 맞히면 1·2·4·7일 뒤, 틀리면 1번 상자·오늘', () => {
  let c = null;
  const ds = [];
  for (let i = 0; i < 4; i++) { c = L.srsGrade(c, true, 100); ds.push(c.d - 100); }
  eq(ds, [1, 2, 4, 7]);
  c = L.srsGrade(c, false, 100);
  eq([c.b, c.d, c.w], [1, 100, 1]);
});
t('오늘 복습: 밀린 것부터', () => eq(L.srsDue({ 私: { b: 2, d: 99 }, 人: { b: 1, d: 100 }, 本: { b: 1, d: 101 }, 없는말: { b: 1, d: 50 } }, 100), ['私', '人']));

// ── 오늘의 학습 짜기 ──
t('첫날: 문법 → 새 낱말 넷·확인 넷 ×2 → 조사 → 가나 → 끝', () => {
  const p = L.planSession({ cards: {}, next: 0, kana: {}, kanaNext: 0 }, 100, { rand });
  const ts = p.steps.map(s => s.t);
  eq(ts[0], 'tip'); eq(ts.slice(1, 9).join(','), 'learn,learn,learn,learn,q,q,q,q');
  eq(ts.filter(x => x === 'learn').length, 8);
  eq(ts.filter(x => x === 'klearn').length, 1);
  eq(ts.filter(x => x === 'kq').length, L.KANA_GROUPS[0].ks.length);
  eq(ts[ts.length - 1], 'done');
  eq(p.unit, 0);
});
t('배운 뒤: 복습이 먼저, 조사 셋·문장 둘·활용 셋', () => {
  const cards = {};
  for (let u = 0; u < 15; u++) for (const id of L.UNITS[u].words) cards[id] = { b: 2, d: 99 };
  const p = L.planSession({ cards, next: 15, kana: {}, kanaNext: 18 }, 100, { rand, reviewMax: 30 });
  const ts = p.steps.map(s => s.t);
  eq(ts.slice(0, 30).every(x => x === 'q'), true);
  eq([ts.filter(x => x === 'part').length, ts.filter(x => x === 'build').length, ts.filter(x => x === 'conj').length], [3, 2, 3]);
  eq(ts.includes('klearn'), false);
  eq(p.unit, 15);
});
t('복습만(unit: false): 새 단원 없음', () => {
  const p = L.planSession({ cards: { 私: { b: 1, d: 100 } }, next: 3, kana: {}, kanaNext: 0 }, 100, { rand, unit: false, kana: false });
  eq([p.unit, p.steps.some(s => s.t === 'learn' || s.t === 'tip'), p.steps[0].t], [null, false, 'q']);
});
t('활용은 배운 단원만큼 풀린다', () => {
  eq(L.conjForms(L.WORD['食べる'], 7), ['masu', 'masen']);
  eq(L.conjForms(L.WORD['降る'], 99).includes('tai'), false);
  eq(L.conjForms(L.WORD['ある'], 99).includes('teiru'), false);
  eq(L.conjForms(L.WORD['高い'], 18), ['desu', 'neg', 'past', 'pastNeg']);
});

// ── 문제 만들기 ──
t('낱말 보기: 넷, 정답 하나, 뜻이 겹치는 낱말 없음', () => {
  for (const id of ['分かる', '車', '話す', '降りる', 'こんにちは']) {
    const ids = L.wordChoices(id, L.WORDS, rand);
    eq(ids.length, 4); assert(ids.includes(id));
    const w = L.WORD[id];
    for (const x of ids) if (x !== id) assert(!L.WORD[x].alts.some(a => w.alts.includes(a)), `${id}–${x}`);
  }
});
t('조사 보기: 주의할 짝이면 우리말로 짐작한 조사를 넣는다(電車に ← を)', () => {
  const s = L.parseSent('電車[でんしゃ]|に/전철|을 · 乗[の]ります/탑니다');
  for (let i = 0; i < 10; i++) { const q = L.particleQ(s, rand); eq(q.ans, 'に'); assert(q.choices.includes('を')); assert(!q.choices.includes('へ')); eq(q.pitfall, true); }
});
t('문장 만들기 카드: 덩이 모두 + 헷갈리는 카드 하나(電車を)', () => {
  const s = L.parseSent('駅[えき]|で/역|에서 · 電車[でんしゃ]|に/전철|을 · 乗[の]ります/탑니다');
  const tiles = L.buildTiles(s, rand);
  eq(tiles.length, 4);
  eq(tiles.filter(x => x.i < 0).map(x => x.ja), ['電車[でんしゃ]を']);
});
t('활용 보기: 넷, 읽기가 모두 다르다', () => {
  const q = L.conjQ(L.WORD['来る'], 'nai', rand);
  eq(q.choices.length, 4); eq(new Set(q.choices.map(L.furiKana)).size, 4); assert(q.choices.includes('来[こ]ない'));
  eq(L.conjKo(L.WORD['食べる'], 'te'), '먹고 · 먹어서');
});
t('가나 보기: 같은 묶음에서', () => {
  const q = L.kanaChoices('け', rand);
  eq(q.choices.length, 4); assert(q.choices.includes('케'));
  const grp = L.KANA_GROUPS[0].ks.map(L.kanaSound);
  assert(q.choices.every(x => grp.includes(x)));
});

console.log(fails ? `unit-core: ${fails}/${count} 실패` : `unit-core: ${count}개 모두 통과`);
process.exit(fails ? 1 : 0);
