// 앱 안 인식기·번역기의 핵심 시험(모형 없이): node test/unit-own.js
//  · 숫자 바꾸기(숫자가 아닌 말은 그대로), 쉬는 자리에 부호, 번역기에 넣을 글, 우리말 다듬기(띄어쓰기·말끝·없는 임자말·정해 둔 말)
//  · 끊기: 글자마다 들린 때를 받으면 그때로 적는지, 잡음을 거두는지, 문장 끝이 보이면 마디에서 끊지 않는지
//  · 알아듣기 일꾼: 말소리 구간 나누기(쉼·긴 말·끊을 데 없는 말), 초벌을 그대로 굳히기, 빠뜨린 말 다시 듣기, 오래 들어도 자리가 쌓이지 않는지, 표본율 맞추기, 특징 뽑기
//  · 번역 일꾼: 낱말 조각 나누기·바이트·되풀이 막기
// 시험 문장은 모두 지어낸 것이다
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('./load.js')({ TextDecoder, Uint8Array, URL });
let fails = 0, count = 0;
const t = async (name, fn) => { count++; try { await fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const J = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'asr', f), 'utf8');

(async () => {
  // ── 숫자 ──
  await t('한자 숫자를 아라비아 숫자로', () => {
    for (const [a, b] of [['きょう午前九時三十分ごろ震度四の地震がありました', 'きょう午前9時30分ごろ震度4の地震がありました'], ['円相場は一時一ドル百五十五円台まで値下がりしました', '円相場は一時1ドル155円台まで値下がりしました'], ['総額は百二十兆円を超えます', '総額は120兆円を超えます'],
      ['二千二十七年一月から仕組みが一部変わります', '2027年1月から仕組みが一部変わります'], ['二〇二七年', '2027年'], ['一億二千万円', '1億2000万円'], ['三千五百人', '3500人'], ['去年より二割増えました', '去年より2割増えました'], ['平均は二．五で偏差は零．八でした', '平均は2.5で偏差は0.8でした'], ['一点二キロ', '1.2キロ'],
      ['三十三パーセント', '33%'], ['二点五パーセント', '2.5%'], ['マグニチュード六．二', 'マグニチュード6.2'], ['八時十分', '8時10分'], ['十分間', '10分間'], ['第三回', '第3回'], ['午後一時に', '午後1時に'], ['一時間', '1時間'], ['十二月二十五日', '12月25日'], ['一一〇番', '110番'], ['二種類', '2種類'], ['三万二千円', '3万2000円']]) eq(L.numJa(a), b, a);
  });
  await t('숫자가 아닌 말은 건드리지 않는다', () => {
    for (const s of ['十分に注意してください', '一部', '一方', '一番大切', '一人の男性', '二人とも', '百貨店', '千葉県', '三菱', '四国', '九州', '五輪', '七夕', '八百屋', '万が一', '数十人', '十数人', '三分の一', '四半期', '二酸化炭素', '五十嵐さん', '二三日', '九頭竜', '八百万の神', '一枚岩', '三重県', '六本木', '第一に', '一緒に', '一般的', '1,200円', '3時間', '']) eq(L.numJa(s), s);
  });

  // ── 쉬는 자리의 부호 ──
  const W = (s, rests = {}) => [...s].map((c, i) => [c, i * 0.15, rests[i] || 0]);
  await t('쉰 자리가 말의 마디면 쉼표, 문장 끝이면 마침표를 넣고 글자는 그대로 둔다', () => {
    const s = '科学の目的は仕組みを解明することです実際この方法は広く使われています', i = s.indexOf('実際'); eq(L.penJa(W(s, { [i]: 0.4 })).s, '科学の目的は仕組みを解明することです。実際この方法は広く使われています');
    const a = '警察は男を逮捕し動機などを調べています', k = a.indexOf('動機'); eq(L.penJa(W(a, { [k]: 0.3 })).s, '警察は男を逮捕し、動機などを調べています'); eq(L.penJa(W(a, { [k + 1]: 0.3 })).s, '警察は男を逮捕し、動機などを調べています', '한 글자 어긋난 쉼');
    eq(L.penJa(W(a, { [k]: 0.1 })).s, a, '짧은 쉼'); eq(L.penJa(W('東京都', { 2: 0.5 })).s, '東京都', '낱말 가운데');
  });
  await t('글자마다 들린 때가 부호까지 짝이 맞고, 소수점은 마침표로 읽지 않는다', () => {
    const p = L.penJa(W('警察は男を逮捕し動機などを調べています', { 8: 0.3 })); eq(p.s.length, p.at.length); eq(p.at[p.s.indexOf('動')], 8 * 0.15); assert(p.at.every((x, i) => !i || x >= p.at[i - 1]));
    eq(L.penJa(W('長さは一．二キロです')).s, '長さは一点二キロです'); eq(L.penJa([]).s, ''); eq(L.penJa(W('〈雪が≫降りました')).s, '雪が降りました'); eq(L.numJa('「雪が降りました'), '雪が降りました'); eq(L.numJa('首相は「急ぐ」と述べました'), '首相は「急ぐ」と述べました');
  });

  // ── 번역기 앞뒤 ──
  await t('번역기에 넣을 때만 마디에 쉼표를 넣고 割 를 %로 바꾼다', () => {
    eq(L.commaJa('ここは火曜日に伐採される予定だったが緊急判決によって救われました。'), 'ここは火曜日に伐採される予定だったが、緊急判決によって救われました。'); eq(L.commaJa('雪です。'), '雪です。'); eq(L.commaJa('雨ですが、風は弱いです。'), '雨ですが、風は弱いです。');
    eq(L.forMt('2割ほど増えました。'), '20%ほど増えました。'); eq(L.forMt('3割5分'), '35%'); eq(L.forMt('割引です。'), '割引です。');
    for (const s of ['今回の研究では高齢者およそ300人を対象に運動の習慣と記憶力の関係を調べましたがはっきりした差は見られませんでした。', 'deep learning を使った研究です。']) eq(L.commaJa(s).replace(/[、\s]/g, ''), s.replace(/[、\s]/g, ''));
  });
  await t('말끝을 -습니다로 고르게 하되, 반말로 끝난 일본어는 그대로 둔다', () => {
    for (const [k, j, w] of [['오늘은 도쿄에 눈이 내렸다.', '雪が降りました。', '오늘은 도쿄에 눈이 내렸습니다.'], ['다음은 스포츠다.', '次はスポーツですね。', '다음은 스포츠입니다.'], ['매우 중요하다.', 'とても重要です。', '매우 중요합니다.'], ['길이 멀다.', '遠いです。', '길이 멉니다.'], ['그렇지 않는다.', 'そうしません。', '그렇지 않습니다.'], ['학생이 아니다.', '学生ではありません。', '학생이 아닙니다.'],
      ['"설명하겠다"고 말했다.', '「…」と述べました。', '"설명하겠다"고 말했습니다.'], ['갔다. 그리고 왔다.', '行って来ました。', '갔습니다. 그리고 왔습니다.'], ['그것이 사실이다.', 'それが事実である。', '그것이 사실이다.'], ['눈이 내렸다.', '雪が降った。', '눈이 내렸다.'], ['감사합니다.', 'どうも。', '감사합니다.']]) eq(L.tidyOwnKo(k, j), w, k);
  });
  await t('띄어쓰기·바다 이름·그림 번호를 바로잡고, 일본어에 없는 임자말을 뺀다', () => {
    for (const [k, j, w] of [['관광객이 20 % 증가 할 것으로 예상합니다.', '…見込んでいます。', '관광객이 20% 증가할 것으로 예상합니다.'], ['개장 할 예정입니다.', '開きます。', '개장할 예정입니다.'], ['얼리는 것에주의해야합니다.', '注意が必要です。', '얼리는 것에 주의해야 합니다.'], ['약 2 천 명입니다.', '約2000人です。', '약 2천 명입니다.'], ['일본해 측에 눈이 옵니다.', '日本海側で雪が降ります。', '동해 쪽에 눈이 옵니다.'],
      ['Figure II를 보세요.', '図2をご覧ください。', '그림 2를 보세요.'], ['Met Office는 경계를 촉구했습니다.', '気象庁は呼びかけました。', '기상청은 경계를 촉구했습니다.'], ['나는 건넜습니다.', '渡りました。', '건넜습니다.'], ['그것은 밤 뉴스입니다.', '夜のニュースです。', '밤 뉴스입니다.'], ['그것은 밤 뉴스입니다.', 'それは夜のニュースです。', '그것은 밤 뉴스입니다.'], ['나는 학생입니다.', '私は学生です。', '나는 학생입니다.'], ['최대가되었습니다.', '最大となりました。', '최대가 되었습니다.'], ['중앙 아메리카에서이 나라에 온 부정확 한 말입니다.', '言葉です。', '중앙 아메리카에서 이 나라에 온 부정확한 말입니다.'], ['예정 이었지만 받아 들여 졌습니다.', '受け入れられました。', '예정이었지만 받아들여졌습니다.']]) eq(L.tidyOwnKo(k, j), w, k);
    eq(L.tidyOwnKo('정부는 예산을 …', '政府は予算を', true), '정부는 예산을');
  });
  await t('늘 쓰는 짧은 말은 정해 둔 대로', () => { eq(L.setKo('こんばんは。'), '안녕하세요.'); eq(L.setKo('続いて天気です'), '이어서 날씨입니다.'); eq(L.setKo('そうですか？'), '그렇습니까?'); eq(L.setKo('今日は雪です。'), ''); eq(L.setKo(''), ''); });

  // ── 끊기 ──
  const cutter = need => { const out = []; return [L.jaCutter(x => out.push(x), need), out]; };
  const tm = (s, a, d = 0.1) => [...s].map((_, i) => Math.round((a + i * d) * 1000));
  await t('글자마다 들린 때를 주면 줄의 때가 그것이 된다(몰아서 적어도)', () => {
    const [c, out] = cutter(), a = '今日は東京で雪が降りました', b = '警察は原因を調べています'; c.final(a, 9e6, true, tm(a, 3)); c.final(b, 9e6 + 5, true, tm(b, 8));
    eq(out.map(x => [x.ja, x.t0, x.t1]), [[a + '。', 3000, 3000 + (a.length - 1) * 100], [b + '。', 8000, 8000 + (b.length - 1) * 100]]);
    const [d, o2] = cutter(); d.final('雪です', 1000); eq([o2[0].t0, o2[0].t1], [1000, 1000], '때를 모르면 글이 온 때');
  });
  await t('잡음에서 나온 초벌은 줄로 남기지 않는다', () => { const [c, out] = cutter(); c.live('ああ', 1000); c.drop(); c.tick(9000); c.flush(); eq(out, []); c.final('雪です', 10000); eq(out.map(x => x.ja), ['雪です。']); });
  await t('문장 끝이 벌써 보이면 마디에서 끊지 않고, 앱 안 인식기는 더 길게 기다린다', () => {
    const s = '式にはおよそ三百人の住民が集まり橋の上を歩いて渡りました町は観光客が増えると'; for (const need of [undefined, L.needOwn]) { const [c, out] = cutter(need); c.live('式にはおよそ三百人の住民が集まり橋の上を歩い', 1000); c.live(s, 1800); assert(!out.some(x => /歩いて[、。…]?$/.test(x.ja)), JSON.stringify(out)); c.live(s + '見込んで', 2600); eq(out[out.length - 1].ja.replace(/.*、/, '').slice(-6), '渡りました。'); }
    const q = '政府は物価高への対策として電気代とガス代の補助を来年', n = x => { const [c, out] = cutter(x); for (let k = 5, T = 1000; k <= q.length; k += 3, T += 600) c.live(q.slice(0, k), T); return out.length; }; assert(n(undefined) >= 1); eq(n(L.needOwn), 0);
  });

  // ── 알아듣기 일꾼(모형 없이) ──
  const E = new Function('self', 'postMessage', src('ear-worker.js') + '\n;return { Ear, CUT, feats, resampler, vb, VS, VB, RATE, HUM };')({}, () => {});
  const fake = { Tensor: class { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } } };
  // p 32ms 마다의 확률을 바로 준다. say(x, p) 가 들은 글자
  const ear = say => { const e = new E.Ear(fake, {}, ['<blk>', ...'abcdefghijklmnopqrstuvwxyz']); e.calls = 0; e.hear = async x => { e.calls++; return say ? say(x) : []; }; return e; };
  const feed = (e, probs) => { e.push(new Float32Array(probs.length * E.VB)); e.p.push(...probs); e.scan(); };
  const S = (...xs) => xs.flatMap(([v, sec]) => Array(Math.round(sec / E.VS)).fill(v)), sec = s => (s.e - s.a) * E.VS;
  await t('0.5초 쉬면 끊고(앞뒤로 조금 더 담아), 짧은 틈에서는 끊지 않는다', () => {
    const e = ear(); feed(e, S([0, 1], [0.9, 1], [0.1, 0.3], [0.9, 1], [0.1, 0.8])); eq(e.shut.length, 1); assert.strictEqual(e.shut[0].rest, true); assert(Math.abs(e.shut[0].a * E.VS - 0.75) < 0.05); assert(Math.abs(sec(e.shut[0]) - 2.75) < 0.1, sec(e.shut[0])); eq(e.st, -1); eq(e.shut[0].x.length, (e.shut[0].e - e.shut[0].a) * E.VB);
  });
  await t('말이 길어질수록 짧은 틈에서도 끊고, 틈이 없으면 12초에서 가장 조용한 곳에서 끊는다. 소리는 하나도 버리지 않는다', () => {
    const a = ear(); feed(a, S([0.9, 4], [0.1, 0.4], [0.9, 1])); eq(a.shut.length, 1); eq(a.shut[0].rest, false); const b = ear(); feed(b, S([0.9, 7.3], [0.1, 0.26], [0.9, 1])); eq(b.shut.length, 1); const d = ear(); feed(d, S([0.9, 7.3], [0.1, 0.13], [0.9, 1])); eq(d.shut.length, 0);
    const c = ear(); feed(c, S([0.9, 10], [0.6, 0.1], [0.9, 5])); eq(c.shut.length, 1); assert(Math.abs(c.shut[0].e * E.VS - 10.05) < 0.15, c.shut[0].e * E.VS); eq(c.st, c.shut[0].e, '이어지는 구간은 끊은 자리에서'); assert(sec(c.shut[0]) <= 12.1);
  });
  await t('말끝까지 들은 초벌은 다시 듣지 않고 그대로 굳힌다. 덜 들었으면 다시 듣는다', async () => {
    const e = ear(() => [[1, 0], [2, 0.5], [3, 0.9], [4, 1.3]]); feed(e, S([0.9, 1.5], [0.1, 0.25])); assert(e.due(9), '말이 멎는 듯하면 바로'); await e.sketch(); eq(e.calls, 1); assert(!e.due(9)); feed(e, S([0.1, 0.4])); eq(e.shut.length, 1); assert(e.shut[0].w && !e.shut[0].x); eq((await e.settle(e.shut[0])).map(x => x[0]), ['a', 'b', 'c', 'd']); eq(e.calls, 1);
    const f = ear(x => Array.from({ length: Math.floor(x.length / 6400) }, (_, i) => [1, i * 0.4])); feed(f, S([0.9, 1])); await f.sketch(); feed(f, S([0.9, 1], [0.1, 0.6])); eq(f.shut[0].w, null); await f.settle(f.shut[0]); eq(f.calls, 2);
  });
  await t('초벌은 새 소리가 와야 하고, 굳힐 것이 있으면 쉰다', () => { const e = ear(); feed(e, S([0.9, 0.3])); assert(!e.due(0.45)); feed(e, S([0.9, 0.6])); assert(e.due(0.45)); feed(e, S([0.1, 0.6], [0.9, 1])); eq(e.shut.length, 1); assert(!e.due(0.45)); });
  await t('두 문장 가운데 한쪽을 건너뛰면 그 쉼에서 잘라 양쪽을 다시 듣는다', async () => {
    const p = S([0.9, 3], [0.1, 0.4], [0.9, 1.2]), x = new Float32Array(p.length * E.VB), mk = (n, a, b, k) => Array.from({ length: n }, (_, i) => [k, a + (b - a) * i / n]);
    const e = ear(y => (y.length > 16000 * 4 ? mk(12, 0, 2.9, 1) : y.length > 16000 * 2 ? mk(12, 0, 2.9, 1) : mk(5, 0, 1.1, 2))); const w = await e.read(x, p, 100); eq(w.map(v => v[0]).join(''), 'a'.repeat(12) + 'b'.repeat(5)); assert(w[12][1] > 103 && w[12][1] < 103.5, w[12][1]); eq(e.calls, 3);
    const ok = ear(() => [...mk(12, 0, 2.9, 1), ...mk(5, 3.4, 4.5, 2)]); await ok.read(x, p, 0); eq(ok.calls, 1, '멀쩡하면 한 번만');
    const none = ear(() => []); await none.read(x, p, 0); assert(none.calls <= 15, '끝없이 되풀이하지 않는다 ' + none.calls);
  });
  await t('쉬는 자리를 다음 글자에 붙여 준다', async () => { const p = S([0.9, 1], [0.1, 0.3], [0.9, 1]), e = ear(() => [[1, 0], [2, 0.8], [3, 0.95], [4, 1.6]]), w = await e.read(new Float32Array(p.length * E.VB), p, 0); eq(w.map(v => v[2] > 0.2), [false, false, true, false]); });
  await t('한 시간을 들어도 소리와 확률이 쌓이지 않는다', () => { const e = ear(), one = S([0.9, 3], [0.1, 0.7]); for (let i = 0; i < 1000; i++) { feed(e, one); e.shut.length = 0; } assert(e.n < 16000 * 30, e.n); assert(e.p.length < 1200, e.p.length); eq(e.at % E.VB, 0); eq(e.p0 * E.VB, e.at); eq(e.end(), e.p0 + e.p.length); });
  await t('다른 표본율의 소리를 16kHz 로(높이와 길이가 그대로)', () => {
    for (const r of [48000, 44100]) { const f = E.resampler(r), n = r * 2; let out = []; for (let i = 0; i < n; i += 2048) out.push(...f(Float32Array.from({ length: Math.min(2048, n - i) }, (_, k) => Math.sin(2 * Math.PI * 440 * (i + k) / r)))); assert(Math.abs(out.length - 32000) < 40, out.length); let z = 0; for (let i = 1; i < out.length; i++) if (out[i - 1] < 0 && out[i] >= 0) z++; assert(Math.abs(z - 879) < 4, z); assert(Math.max(...out.slice(1000, 9000)) > 0.97); }
    const same = E.resampler(16000), x = new Float32Array(10); assert.strictEqual(same(x), x);
  });
  await t('특징: 틀 수와 높이 자리', () => { const x = Float32Array.from({ length: 16000 }, (_, i) => 0.5 * Math.sin(2 * Math.PI * 1000 * i / 16000)), { f, n } = E.feats(x); eq(n, 100); eq(f.length, 8000); const at = 50 * 80; let b = 0; for (let i = 1; i < 80; i++) if (f[at + i] > f[at + b]) b = i; assert(b >= 26 && b <= 30, b); assert(f.every(Number.isFinite)); const z = E.feats(new Float32Array(1600)); assert(z.f.every(v => Math.abs(v + 15.9424) < 0.001)); });
  await t('숨소리에서 나온 한두 글자를 가린다', () => { for (const s of ['あ', 'んん', 'はあ']) assert(E.HUM.test(s), s); for (const s of ['はい', '雪', 'ですね']) assert(!E.HUM.test(s), s); });

  // ── 번역 일꾼 ──
  const N = new Function('self', 'postMessage', src('mt-worker.js') + '\n;return { Pieces, loops };')({}, () => {});
  await t('낱말 조각: 점수의 합이 가장 큰 나눔, 모르는 글자는 바이트로', () => {
    const list = [['</s>', 0], ['<unk>', 0], ['<0xE9>', 0], ['<0x9B>', 0], ['<0xAA>', 0], ['▁', -3], ['▁今日', -4], ['今', -6], ['日', -5], ['は', -2], ['▁今', -5], ['日は', -4.5], ['▁a', -3], ['b', -4]], tsv = list.map(x => x.join('\t')).join('\n'), ids = JSON.stringify(Object.fromEntries(list.map((x, i) => [x[0], i + 100]))), out = JSON.stringify({ '</s>': 0, '▁눈': 1, '이': 2, '<0xEC>': 3, '<0x98>': 4, '<0xA4>': 5, '▁': 6, '<pad>': 7 });
    const P = new N.Pieces(tsv, ids, out); eq(P.encode('今日は').map(i => list[i - 100][0]), ['▁今日', 'は']); eq(P.encode('雪').map(i => list[i - 100][0] || '?'), ['▁', '<0xE9>', '<0x9B>', '<0xAA>']); eq(P.encode(' a  a ').map(i => list[i - 100][0]), ['▁a', '▁a']); eq(P.decode([1, 2, 6, 3, 4, 5]), '눈이 오'); eq(P.pad, 7);
  });
  await t('같은 말을 되풀이하면 멈춘다', () => { assert(N.loops(Array(24).fill(5))); assert(N.loops(Array.from({ length: 30 }, (_, i) => i % 3))); assert(!N.loops(Array.from({ length: 30 }, (_, i) => i))); });

  console.log(fails ? `\n${count}개 가운데 ${fails}개 실패` : `모두 통과 (${count}개)`);
  process.exit(fails ? 1 : 0);
})();
