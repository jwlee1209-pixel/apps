// 애니 자막 시험: node test/unit-subs.js
//  · 자막 글자 꼴(UTF-8·Shift_JIS·EUC-KR·UTF-16), .srt·.smi(일본어+우리말)·.ass 읽기, 대사 다듬기(화자·소리 설명·노래)
//  · 파일 이름으로 자막과 영상이 같은 회차인지, 자막을 바꿔 열 때 영상을 둘지
//  · 우리말 자막 붙이기, 공부할 줄 고르기, 후리가나 맞추기, 사전 없이 배운 낱말 찾기, 예시 자막
//  · 읽기 사전(kuromoji, `npm install --no-save kuromoji@0.1.2` 가 있으면): 덩이·조사·배운 낱말·한글 소리·조사 고르기 덩이
const assert = require('assert');
const fs = require('fs'), path = require('path');
const L = require('./load.js')({ TextDecoder, Uint8Array });
let fails = 0, count = 0;
const t = (name, fn) => { count++; try { fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const J = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const FX = f => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', f)));
const dec = (f, lang) => L.decodeSubBytes(FX(f), lang);

t('글자 꼴: UTF-8·Shift_JIS·UTF-16 은 일본어, EUC-KR 은 우리말로 읽힌다', () => {
  assert(dec('ja.srt').includes('学校で試験'));
  assert(dec('ja-sjis.srt').includes('学校で試験'));
  assert(dec('dual.smi').includes('JPCC') && dec('dual.smi').includes('학교에서'));
  assert(dec('ko-euckr.srt', 'ko').includes('학교에서 시험이'));
});
t('.srt: 화자 (太郎)·소리 설명 （足音） 빼고, 노래 줄 표시', () => {
  const { cues } = L.parseSubText(dec('ja.srt'), 'ja.srt');
  eq(cues.map(c => c.ja), ['おはよう！ 今日は早いね。', 'うん、学校で試験があるんだ。', '朝の歌', '電車に乗って駅まで行こう。', 'えっ？', '友達に会いに行くんだ。', '私は日本語を勉強しています。', 'お茶を飲みませんか？']);
  eq(cues.map(c => c.song), [false, false, true, false, false, false, false, false]);
  eq(cues[0].s, 1); eq(cues[0].e, 3);
});
t('Shift_JIS 자막도 같게', () => eq(L.parseSubText(dec('ja-sjis.srt'), 'a.srt').cues.length, 8));
t('.smi: 일본어(JPCC)와 우리말(KRCC)을 한 번에', () => {
  const { cues } = L.parseSubText(dec('dual.smi'), 'dual.smi');
  eq(cues.length, 8);
  eq([cues[1].ja, cues[1].ko], ['うん、学校で試験があるんだ。', '응, 학교에서 시험이 있거든.']);
});
t('.ass: 꾸밈 태그·줄바꿈(\\N), OP 스타일은 노래', () => {
  const { cues } = L.parseSubText(dec('sample.ass'), 'sample.ass');
  eq(cues.map(c => [c.ja, c.song]), [['おはよう！ 今日は早いね。', false], ['朝の光の中で', true], ['電車に乗って、駅まで行こう。', false]]);
});
t('우리말 자막을 시간이 겹치는 줄에 붙인다', () => {
  const { cues } = L.parseSubText(dec('ja.srt'), 'ja.srt');
  const ko = L.parseKoText(dec('ko-euckr.srt', 'ko'), 'ko.srt');
  eq(L.attachKo(cues, ko, true), 8);
  eq(cues[5].ko, '친구를 만나러 가거든.');
});
t('우리말 자막만 열면 일본어 대사 없음(koOnly)', () => { const r = L.parseSubText(dec('ko-euckr.srt', 'ko'), 'ko.srt'); eq([r.cues.length, r.koOnly], [0, true]); });
t('공부할 줄: 노래·짧은 소리(えっ？) 빼기', () => {
  const { cues } = L.parseSubText(dec('ja.srt'), 'ja.srt');
  eq(cues.map(c => (L.studyable(c) ? 1 : 0)).join(''), '11010111');
  eq(L.studyable(cues[2], true), true);
});
t('대사 다듬기: 【화자】·太郎：·≪ ≫·줄 앞 대시', () => eq([L.cleanJa('【花子】行くよ'), L.cleanJa('太郎：待って！'), L.cleanJa('≪もしもし？≫'), L.cleanJa('－ほんとに？\n－うん')], ['行くよ', '待って！', 'もしもし？', 'ほんとに？ うん']));
t('후리가나 맞추기: 한자 덩이에만 읽기', () => eq([L.alignFuri('食べ', 'タベ'), L.alignFuri('引っ越し', 'ヒッコシ'), L.alignFuri('お茶', 'オチャ'), L.alignFuri('今日', 'キョウ'), L.alignFuri('3時', 'サンジ'), L.alignFuri('テレビ', 'テレビ')], ['食[た]べ', '引[ひ]っ越[こ]し', 'お茶[ちゃ]', '今日[きょう]', '3時', 'テレビ']));
t('사전 없이 배운 낱말 찾기(긴 것부터, 한 글자 줄기는 뒤가 가나일 때만)', () => eq(L.fallbackKnown('明日、友達に会いに行くんだ！会社の電車'), ['友達', '会社', '電車', '明日', '行く', '会う']));
t('다른 표기·가나 표기 사전이 낱말을 가리킨다', () => {
  for (const [k, v] of Object.entries(L.ALT_SPELL)) assert(L.WORD[v], `${k} → ${v}`);
  eq([L.KANA2WORD['わたし'], L.KANA2WORD['たべる'], L.KANA2WORD['いい']], ['私', '食べる', 'いい']);
});
t('파일 이름에서 회차: S01E03·第3話·3화·EP3·#3·[03]·- 03, 화질·제작진·판(v2)은 버린다', () => {
  const ep = n => L.fileEp(n).ep;
  eq(['[Raws] Sora no Uta - 03 (1080p) [A1B2C3D4].mkv', 'Sora.no.Uta.S01E03.WEBRip.Netflix.ja[cc].srt', '空のうた 第０３話.ass', '하늘 노래 3화.smi', 'Sora EP03.mp4', 'Sora #3.srt', '[Raws] 86 [03][1080p][x265 10bit AAC2.0].mkv', 'Sora no Uta 03v2.mkv', '03.srt', 'Mob 100 - 03.mkv', 'Sora - 03 - Title Two 2.mkv'].map(ep), Array(11).fill(3));
  eq(['test.webm', 'ja-sjis.srt', '1000012345.mp4', '하늘 노래.srt', 'movie 2026 1080p.mp4'].map(ep), Array(5).fill(-1));
});
t('자막과 영상이 같은 회차인지: 같음·다름·이름으로는 모름', () => {
  const same = [['[Raws] Sora no Uta - 03 (1080p).mkv', 'Sora.no.Uta.S01E03.ja[cc].srt'], ['空のうた 第03話.mp4', '空のうた 第3話.ass'], ['03.mp4', '하늘 노래 3화.smi'], ['movie_title.mp4', 'Movie Title.ja.srt'], ['Sora 04.mkv', 'Sora 04 (수정).srt'], ['하늘 노래 3화.mp4'.normalize('NFD'), '하늘 노래 3화.srt']];
  const diff = [['[Raws] Sora no Uta - 02 (1080p).mkv', 'Sora.no.Uta.S01E03.ja[cc].srt'], ['하늘 노래 2화.mp4', 'sora no uta 03.srt'], ['Mob 100 - 05.mkv', 'Mob 100 - 06.srt']];
  const dunno = [['하늘 노래 3화.mp4', 'sora no uta 03.srt'], ['test.webm', 'ja-sjis.srt'], ['1000012345.mp4', 'Sora 03.srt']];
  for (const [xs, w] of [[same, 1], [diff, -1], [dunno, 0]]) for (const [a, b] of xs) { eq(L.sameEp(a, b), w, a + ' | ' + b); eq(L.sameEp(b, a), w, b + ' | ' + a); }
});
t('자막을 바꿔 열 때: 다른 회차의 영상은 떼고, 이름으로 모르면 앞 자막으로 틀어 본 것만 뗀다', () => {
  eq([L.keepsVideo('Sora 02.mp4', 'Sora 03', false), L.keepsVideo('Sora 02.mp4', 'Sora 03', true)], [false, false]);
  eq([L.keepsVideo('Sora 03.mp4', 'Sora 03', false), L.keepsVideo('Sora 03.mp4', 'Sora 03 (수정)', true)], [true, true]);
  eq([L.keepsVideo('1000012345.mp4', 'Sora 03', false), L.keepsVideo('1000012345.mp4', 'Sora 03', true)], [true, false]);
});
t('예시 자막: 모든 한자에 읽기·우리말', () => {
  for (const [mk, ko] of L.SAMPLE_SUB.cues) { assert(!/[㐀-鿿]/.test(L.furiKana(mk)), mk); assert(ko && /[가-힣]/.test(ko), mk); }
  eq(L.SAMPLE_SUB.cues.length, 12);
});

// ── 읽기 사전으로 덩이 나누기 ──
let kuromoji = null;
try { kuromoji = require('kuromoji'); } catch (e) { /* 없으면 건너뜀 */ }
function finish() { console.log(fails ? `unit-subs: ${fails}/${count} 실패` : `unit-subs: ${count}개 모두 통과`); process.exit(fails ? 1 : 0); }
if (!kuromoji) { console.log('  (kuromoji 가 없어 읽기 사전 시험은 건너뜀: npm install --no-save kuromoji@0.1.2)'); finish(); }
else kuromoji.builder({ dicPath: path.join(path.dirname(require.resolve('kuromoji')), '..', 'dict') }).build((err, tk) => {
  if (err) { console.log('  FAIL 사전 열기', err.message); fails++; finish(); return; }
  const S = line => L.tokensToSent(tk.tokenize(line));
  const show = r => r.chunks.map(c => L.furiText(c.ja) + (c.jp ? '|' + c.jp : '') + (c.tail || ''));
  t('덩이: 내용어 + 조사·조동사, 끝 기호는 뒤에', () => {
    eq(show(S('明日、友達に会いに行くんだ！')), ['明日、', '友達|に', '会い|に', '行くんだ！']);
    eq(show(S('電車に乗って学校へ行った')), ['電車|に', '乗っ|て', '学校|へ', '行った']);
    eq(show(S('私は日本語を勉強しています')), ['私|は', '日本語|を', '勉強しています']);
  });
  t('배운 낱말: 기본형·する 낱말·가나 표기·다른 표기', () => {
    eq(S('私は日本語を勉強しています').known, ['私', '日本語', '勉強する']);
    eq(S('わたしもたべたい').known, ['私', '食べる']);
    eq(S('すごく美味しかったです').known, ['おいしい']);
    eq(S('ある日、海に行った').known, ['海', '行く']);   // ある日 의 ある(연체사)는 ‘있다’가 아님
  });
  t('덩이 아래 뜻(배운 낱말)·서술어 표시', () => {
    const r = S('友達に会いに行くんだ');
    eq(r.chunks.map(c => c.ko), ['친구', '만나다', '가다']);
    eq(r.chunks.map(c => c.pred), [false, true, true]);
  });
  t('한글 소리: 조사 앞 받침(놋테)·조사 は(와)·동사 끝 う(오모우)', () => {
    eq(S('電車に乗って学校へ行った').chunks.map(L.chunkYomi), ['덴샤니', '놋테', '각코-에', '잇타']);
    eq(S('私はそう思う').chunks.map(L.chunkYomi), ['와타시와', '소-', '오모우']);
    eq(S('日本語を勉強しています').chunks.map(L.chunkYomi), ['니홍고오', '벵쿄-시테이마스']);
  });
  t('후리가나: 한자 덩이에만', () => eq(S('引っ越しを手伝ってくれた').chunks.map(c => c.ja), ['引[ひ]っ越[こ]し', '手伝[てつだ]ってくれた']));
  t('조사 고르기 덩이: 명사 + 조사 하나', () => {
    eq(S('電車に乗って学校へ行った').pq, [0, 2]);
    eq(S('東京にも行きたい').pq, []);
    eq(S('なんでだよ').pq, []);
  });
  t('예시 자막 줄이 모두 덩이로 나뉜다', () => {
    for (const [mk] of L.SAMPLE_SUB.cues) { const r = S(L.furiText(mk)); assert(r.chunks.length >= 1 && r.chunks.every(c => c.ja || c.jp), mk); }
  });
  finish();
});
