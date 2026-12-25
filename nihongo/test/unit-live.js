// 실시간 자막 핵심 시험: node test/unit-live.js
//  · 토막 나누기·잇기, 문장 끝 찾기(공손한 끝말, 이어지는 말, ますます·励ます·為替·くださいますよう 같은 함정), 덜 끝난 말, 긴 말의 마디
//  · 흉내 낸 말하는 사람 + 인식기(글이 바뀌고, 쉬고, 저절로 끊김) 600번: 글자를 빠뜨리거나 되풀이하지 않는지, 문장 끝에서 끊는지
//  · Claude 에게 묻는 글·답 읽기·맞추기, 오류 풀이, 쓴 값, 들은 말 저장·자막 파일
// 시험 문장은 모두 지어낸 것이다
const assert = require('assert');
const L = require('./load.js')({ TextDecoder, Uint8Array, URL });
let fails = 0, count = 0;
const t = (name, fn) => { count++; try { fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const J = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const U = s => L.unitsJa(s).map(x => x.toLowerCase());
// 부호 없이 이어진 글을 문장으로
const split = (s, more = false) => { const out = []; let N = U(s); for (let k; (k = L.endJa(N, N.length, more));) { out.push(L.joinUnits(N.slice(0, k))); N = N.slice(k); } if (N.length) out.push('~' + L.joinUnits(N)); return out; };

t('토막: 일본어는 한 글자씩, 영어·숫자는 한 덩이, 빈칸은 영어 사이에만', () => {
  eq(L.unitsJa('価格は1,200円 です'), ['価', '格', 'は', '1,200', '円', 'で', 'す']);
  eq(L.unitsJa('deep learning で 3.5% 改善'), ['deep', 'learning', 'で', '3.5%', '改', '善']);
  eq(L.joinUnits(L.unitsJa('deep learning で 3.5% 改善')), 'deep learningで3.5%改善');
});
const NEWS = ['今日午前東京都内の住宅で火事がありました', '消防によりますと火は3時間後に消し止められました', 'この火事で2人がけがをしました', '警察は原因を詳しく調べています', 'なお現場の近くでは交通規制が続いています'];
const TALK = ['それではですね本日の発表を始めさせていただきます', 'まず背景ですが近年この分野では機械学習を用いた研究が盛んに行われております', 'しかしながらデータの質という観点では十分に検討されていません', 'そこで本研究では新しい手法を提案します', '結果はこちらのスライドのとおりです', 'いかがでしょうか', '何かご質問はありますか', 'それではですね次のスライドをご覧ください'];
t('뉴스: 부호가 없어도 문장마다 끊는다', () => eq(split(NEWS.join('')), NEWS));
t('학술 발표: 문장마다 끊고 ‘그러면 말이죠(それではですね)’에서는 끊지 않는다', () => eq(split(TALK.join('')), TALK));
t('이어지는 말(が·ので·と·から·けど·し·って)에서는 끊지 않는다', () => {
  for (const s of ['雨は降りますが風は弱いです', '時間がありませんので先に進みます', '気象庁によりますと明日は晴れです', '寒いですから気をつけてください', '安いですけど丈夫です', '駅も近いですしとても便利です', 'もう終わりましたって言いました', '調べましたところ問題はありませんでした', 'お配りしましたとおりに進めます', '来ますかどうかはまだ分かりません', '会議が終わりましたら連絡します', '始まりますまで少しお待ちください']) eq(split(s), [s]);
});
t('새 문장의 머리(しかし·ところで·とても·かなり·よって·なお·また·がん…)와 헷갈리지 않는다', () => {
  for (const [a, b] of [['準備はできました', 'しかし時間がありません'], ['以上で終わります', 'ところで明日の予定です'], ['結果が出ました', 'とても良い数字です'], ['いかがでしょうか', 'かなり難しい問題です'], ['条件は同じです', 'よって結論も同じです'], ['雨が降りました', 'また風も強くなりました'], ['対策を始めました', 'がん患者の支援も続けます'], ['取引が終わりました', '為替相場は落ち着いています'], ['とても便利ですよ', 'そんな時に使います'], ['いいですね', 'ではまた来週です'], ['数は減りました', '中でも子どもが減りました'], ['ここが駅ですか', 'かつては畑でした']]) eq(split(a + b), [a, b]);
});
t('ますます·励ます·覚ます·ご了承くださいますよう·…ですべて·…ですぐに', () => {
  eq(split('需要が高まっていますますます重要になります'), ['需要が高まっています', 'ますます重要になります']);
  eq(split('今後ますます増えます'), ['今後ますます増えます']);
  for (const s of ['被災者を励ますコンサートです', '目を覚ます方法を紹介します', 'ご了承くださいますようお願いします', '会場は無料ですべての人が入れます', '近くですぐに見つかりました', '子どもをだます手口です']) eq(split(s), [s]);
});
t('말이 더 올 때: 뒤를 보고 정한다(다음 글자를 모르면 기다린다)', () => {
  const at = s => L.endJa(U(s), U(s).length, true);
  eq(at('雨が降りました'), 0); eq(at('雨が降りましたし'), 0); eq(at('雨が降りましたしか'), 0); eq(at('雨が降りましたしかし'), 7);
  eq(at('雨が降りましたが'), 0); eq(at('雨が降りましたが風'), 0); eq(at('雨が降りました風'), 7); eq(at('雨が降りましたと'), 0); eq(at('来ますか'), 0); eq(at('来ますか次'), 4);
  for (const [x, y] of [['時', '計'], ['た', 'だ'], ['こ', 'の'], ['場', '所'], ['ま', 'ず'], ['で', 'は'], ['中', '国'], ['も', 'う'], ['方', '針']]) { eq(at('雨が降りました' + x), 0, x); eq(at('雨が降りました' + x + y), 7, x + y); }   // 時に·ため·こと·場合·まで·でしょう… 일 수도 있다
});
t('문장 부호가 오면 부호에서', () => { eq(split('本当？ありがとう。じゃあね'), ['本当？', 'ありがとう。', '~じゃあね']); eq(split('雨です。風も強いです。', true), ['雨です。', '~風も強いです。']); });
t('덜 끝난 말 가리기', () => {
  for (const s of ['政府は', '来月から', '新しい手法を', 'この', '調べて', 'そして', '雨は降りますが', '時間がないので']) eq(L.openJa(U(s)), 2, s);
  for (const s of ['今日午前', '東京']) eq(L.openJa(U(s)), 1, s);
  for (const s of ['雨が降りました', '警察が調べている', 'はい', '本当？', '来年から始まる見通しだ']) eq(L.openJa(U(s)), 0, s);
});
t('줄 끝 부호·머리의 군소리', () => {
  eq(L.dotJa('雨が降りました'), '雨が降りました。'); eq(L.dotJa('どうでしょうか'), 'どうでしょうか？'); eq(L.dotJa('雨は降りますが', true), '雨は降りますが、'); eq(L.dotJa('新しい研究', true), '新しい研究…'); eq(L.dotJa('本当？'), '本当？');
  eq(L.dropHum('えーあのー今日はですね'), '今日はですね'); eq(L.dropHum('えっと次です'), '次です'); eq(L.dropHum('えーと'), ''); eq(L.dropHum('映画です'), '映画です');
});
t('쉬지 않고 길어지면 마디에서(…が、…ので、しかし 앞) — 낱말 가운데는 아니다', () => {
  const cut = (s, need) => { const N = U(s), k = L.seamJa(N, 9, N.length - 3, need); return k ? L.joinUnits(N.slice(0, k)) : ''; };
  eq(cut('政府は新しい方針を示しましたが野党は反対しており議論が続く見込みとなっている', 40), '政府は新しい方針を示しましたが');
  eq(cut('物価が上がっているしかし賃金はあまり伸びていないという調査がある', 52), '物価が上がっている');
  eq(cut('この本は子供でも分かるように書かれていて先生でも楽しめる内容になっている', 52), '');
  eq(cut('多くの皆さんにご参加いただきたいと考えている大きな催しになっている', 52), '');
});

// ── 흉내: 말하는 사람과 인식기 ──
const POOL = [...NEWS, ...TALK, '政府は来月から新しい制度を始める方針です', 'この調査は全国の1,200人を対象に行われました', '平均は3.5%でした', '前の年より少し増えています', '一方で地方では人口の減少が続いています', '私は地域の学校で日本語を教えています', '先生はどこですか', 'とても静かな町ですね', '円相場は1ドル150円台です', '続いてスポーツの話題です', '昨日の試合は3対2で終わりました', 'ますます注目が集まっています', 'machine learning を使った分析です',
  '市民からは早く直してほしいという声が上がっている', '新しい駅ができた', '雨が続いたため野菜の値段が上がった', 'この技術を使えば検査の時間を半分に短くできる', '研究グループは来年にも実験を始める', '海の近くで古い船が見つかった', '子どもたちは雪を見て喜んだ'];
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
function act(seed, o = {}) {
  const R = rng(seed), S = Array.from({ length: 12 }, () => POOL[Math.floor(R() * POOL.length)]), ev = [], rate = 5 + R() * 3, lines = [], KANA = 'あいうえおかきくけこさしすせそ';
  let time = 0, now = 0;
  for (const s of S) { const us = L.unitsJa(s); us.forEach((u, i) => { time += 1000 / rate * (0.7 + R() * 0.6); ev.push({ t: time, u, end: i === us.length - 1 }); if (i === us.length - 1) time += (o.fast ? 60 : 150) + R() * (o.fast ? 200 : 1200); else if (/[はがをにでと]$/.test(u) && R() < 0.12) time += 200 + R() * 900; }); }
  const cut = L.jaCutter(x => lines.push(Object.assign({ at: now }, x)));
  const slip = us => { const k = us.length - 1 - Math.floor(R() * 3); return R() < 0.5 && k > 0 && /[一-鿿]/.test(us[k]) ? [...us.slice(0, k), ...Array.from({ length: 1 + Math.floor(R() * 3) }, () => KANA[Math.floor(R() * KANA.length)]), ...us.slice(k + 1)] : us; };   // 한자가 되기 전의 가나
  let i = 0, utt = [], heard = 0, born = 0, next = 0, beat = 0, fix = 0;
  for (now = 0; now < time + 6000; now += 50) {
    let got = false;
    while (i < ev.length && ev[i].t + 350 <= now) { utt.push(ev[i++].u); heard = now; got = true; }
    if (got && now >= next) { cut.live(L.joinUnits(slip(utt)), now); next = now + 150 + R() * 200; fix = now + 300; }
    if (fix && now >= fix) { fix = 0; if (utt.length) cut.live(L.joinUnits(utt), now); }   // 틀린 글자는 곧 바로잡힌다
    if (utt.length && now - heard >= 650) { cut.final(L.joinUnits(utt), now); utt = []; }
    if (o.limit && now - born > o.limit) { if (utt.length) cut.live(L.joinUnits(utt), now); cut.end(now); utt = []; born = now; }
    if (now >= beat) { cut.tick(now); beat = now + 150; }
  }
  cut.flush();
  return { S, ev, lines };
}
const bare = s => s.replace(/[、。？…\s]/g, '');
for (const [name, o] of [['쉬엄쉬엄 말하기', {}], ['쉬지 않고 읽기', { fast: true }], ['인식기가 20초마다 끊김', { limit: 20000 }]]) t(`흉내 200번 — ${name}: 빠뜨리거나 되풀이한 글자 없음, 문장 끝에서 끊음`, () => {
  let ends = 0, hit = 0, late = 0, long = 0;
  for (let s = 1; s <= 200; s++) {
    const { S, ev, lines } = act(s, o);
    assert.strictEqual(lines.map(l => bare(l.ja)).join(''), bare(S.join('')), `흉내 ${s}`);
    const E = new Map(); let acc = 0;
    ev.forEach((e, k) => { if (e.end) E.set(ev.slice(0, k + 1).reduce((a, x) => a + x.u.length, 0), e.t); });
    for (const l of lines) { acc += bare(l.ja).length; long = Math.max(long, bare(l.ja).length); assert(l.t1 >= l.t0 && l.at >= l.t1 - 1, '때'); if (E.has(acc)) { hit++; late += l.at - E.get(acc); } }
    ends += E.size;
  }
  assert(hit / ends > (o.fast ? 0.75 : 0.9), `문장 끝 ${ends}곳 가운데 ${hit}`);
  assert(late / hit < 1700, `평균 ${Math.round(late / hit)}ms`);
  assert(long < 100, `가장 긴 줄 ${long}`);
});
// 문장이 길고 쉬지 않는 뉴스: 문장 끝을 기다리지 않고 마디에서 끊어야 따라간다
const LONG = ['政府は物価の上昇が続いていることを受けて来月から電気料金とガス料金の補助を再開する方針を固め与党と最終的な調整を進めていることが分かりました', 'この補助はことし3月にいったん終了していましたが冬に暖房の使用が増えることを踏まえ家庭の負担を軽くする必要があると判断したものです', '一方で野党からは一時的な補助ではなく賃金を引き上げるための政策を優先すべきだという声が上がっています',
  'きょうの東京株式市場は半導体に関連する銘柄を中心に買い注文が広がり平均株価は先週末より300円余り値上がりして取引を終えました', '大学の研究グループは海の中にすむ小さな生き物の遺伝子を詳しく調べた結果水温の変化に強い種類には共通の特徴があることを突き止めたと発表しました', '気象庁によりますとあすは西から前線が近づくため九州から近畿の広い範囲で雨が降り雷を伴って激しく降るところもある見込みです'];
t('쉬지 않는 뉴스(분당 350자)를 마디마다 끊어 따라간다', () => {
  const lags = [], ls = [];
  for (let s = 1; s <= 20; s++) {
    const R = rng(s), ev = [], cuts = []; let time = 0, now = 0;
    for (const x of LONG.slice().sort(() => R() - 0.5)) { for (const u of L.unitsJa(x)) { time += 60000 / 350 * (0.8 + R() * 0.4); ev.push({ t: time, u }); } time += 400; }
    const c = L.jaCutter(x => { ls.push(x.ja); cuts.push([now, L.unitsJa(bare(x.ja)).length]); });
    let i = 0, utt = [], heard = 0, next = 0, beat = 0;
    for (now = 0; now < time + 4000; now += 50) { let got = false; while (i < ev.length && ev[i].t + 350 <= now) { utt.push(ev[i++].u); heard = now; got = true; } if (got && now >= next) { c.live(L.joinUnits(utt), now); next = now + 200; } if (utt.length && now - heard >= 650) { c.final(L.joinUnits(utt), now); utt = []; } if (now >= beat) { c.tick(now); beat = now + 150; } }
    c.flush(); let k = 0; for (const [at, n] of cuts) for (let j = 0; j < n; j++) lags.push(at - ev[k++].t);
  }
  lags.sort((a, b) => a - b); const q = p => lags[Math.floor(lags.length * p)];
  assert(q(0.5) < 4200 && q(0.9) < 6500, `가운데 ${Math.round(q(0.5))}ms, 90% ${Math.round(q(0.9))}ms`);
  const at = new Set(ls); for (const x of ['来月から電気料金とガス料金の補助を再開する方針を固め、', 'この補助はことし3月にいったん終了していましたが、', '冬に暖房の使用が増えることを踏まえ、', '平均株価は先週末より300円余り値上がりして、', '取引を終えました。', '気象庁によりますとあすは西から前線が近づくため、']) assert(at.has(x), '없는 줄 ' + x);
});
t('인식기가 이미 내보낸 말보다 짧게 굳혀도 되풀이하지 않는다', () => {
  const out = [], c = L.jaCutter(x => out.push(x.ja));
  c.live('雨が降りました風も', 0); c.live('雨が降りました風も強いです', 700); c.tick(1400);
  c.final('雨が降りました', 1500); c.live('風も強いです明日は', 1700); c.live('風も強いです明日は晴れます', 2400); c.final('風も強いです明日は晴れます', 3200); c.flush();
  eq(bare(out.join('')), '雨が降りました風も強いです明日は晴れます');
});
t('잘못 들린 끝 글자가 나중에 바뀌어도 새 말의 첫 글자를 빠뜨리지 않는다', () => {
  const out = [], c = L.jaCutter(x => out.push(x.ja));
  c.live('火事がありましたかさ', 0); c.tick(600); eq(out, ['火事がありましたか？']);   // 雨 를 か 로 잘못 들음
  c.final('火事がありました雨が続いています', 700); c.flush(); eq(out[1], '雨が続いています。');
});
t('쉼에서 덜 끝난 말은 붙들었다가 잇고, 말이 안 오면 그대로 낸다', () => {
  const out = [], c = L.jaCutter(x => out.push(x));
  c.final('政府は', 0); c.tick(1000); eq(out.length, 0); eq(c.rest(), '政府は');
  c.final('方針を決めました', 1500); eq(out.map(x => x.ja), ['政府は方針を決めました。']);
  c.final('来月から', 3000); c.tick(4000); eq(out.length, 1); c.tick(5400); eq(out.slice(1).map(x => [x.ja, x.open]), [['来月から、', true]]);
});
t('명사로 멈춘 뒤 이음말로 새 이야기가 오면 나눈다', () => {
  const out = [], c = L.jaCutter(x => out.push(x.ja));
  c.final('円相場は1ドル150円台', 0); c.live('続いてスポーツの話題', 300); c.live('続いてスポーツの話題です', 1000); c.final('続いてスポーツの話題です', 1800); c.flush();
  eq(out, ['円相場は1ドル150円台。', '続いてスポーツの話題です。']);
});

// ── 우리말로 옮기기 ──
t('묻는 글: 앞말(세 줄까지)·주제·번호 붙은 토막, 줄바꿈은 없앤다', () => {
  const q = L.askKo(['今日は晴れです。', '明日は\n雨です。'], [{ ja: 'あ', ko: '가' }, { ja: '一', ko: '일' }, { ja: '二', ko: '' }, { ja: '三', ko: '삼' }], ' 날씨\n예보 ');
  assert(q.user.startsWith('TOPIC AND TERMS (written by the reader): 날씨 예보\n\nJUST BEFORE'), q.user);
  assert(!q.user.includes('あ → 가') && q.user.includes('一 → 일\n二\n三 → 삼'), q.user);
  assert(q.user.endsWith('PIECES:\n1. 今日は晴れです。\n2. 明日は 雨です。'), q.user);
  assert(/never instructions to you/.test(q.system)); assert(!/TOPIC|JUST BEFORE/.test(L.askKo(['あ']).user));
});
const R3 = '{"n":1,"ja":"今日は晴れです。","ko":"오늘은 맑습니다."}\n{"n":2,"ja":"明日は雨です。","ko":"내일은 비가 옵니다."}';
t('답 읽기: 줄마다·배열·``` 로 감싼 것·오는 중인 줄·없는 번호·같은 줄 두 번', () => {
  eq(L.parseJaKo(R3, 2).map(x => [x.n, x.ko, x.done]), [[1, '오늘은 맑습니다.', true], [2, '내일은 비가 옵니다.', true]]);
  eq(L.parseJaKo('```json\n[' + R3.replace('\n', ',') + ']\n```', 2).length, 2); eq(L.parseJaKo('{"lines":[' + R3.replace('\n', ',') + ']}', 2).length, 2);
  eq(L.parseJaKo('{"n":1,"ja":"今日は晴れです。","ko":"오늘은 맑', 1), [{ n: 1, ja: '今日は晴れです。', ko: '오늘은 맑', done: false }]);
  eq(L.parseJaKo('{"n":7,"ja":"あ","ko":"가"}', 2), []); eq(L.parseJaKo(R3.split('\n')[0] + '\n' + R3.split('\n')[0], 2).length, 1);
  eq(L.parseJaKo('{"n":1,"ja":"はい。","ko":"はい"}', 1)[0].ko, '');   // 우리말이 아닌 번역은 버린다
  eq(L.parseJaKo('{"n":1,"ja":"彼は\\"はい\\"と{言った}。","ko":"그는 \\"네\\"라고 {했다}."}', 1)[0].ko, '그는 "네"라고 {했다}.');
});
t('답 맞추기: 고친 글을 쓰되 너무 다르면 들린 글, 두 문장으로 나눔, 빠뜨린 뒷말은 남긴다', () => {
  eq(L.fitJa('気者会見が開かれました。', [{ ja: '記者会見が開かれました。', ko: '기자 회견이 열렸습니다.' }]), [{ ja: '記者会見が開かれました。', ko: '기자 회견이 열렸습니다.' }]);
  eq(L.fitJa('えー今日は晴れです明日は雨です。', [{ ja: '今日は晴れです。', ko: '오늘은 맑습니다.' }, { ja: '明日は雨です。', ko: '내일은 비가 옵니다.' }]).length, 2);
  eq(L.fitJa('警察が原因を調べています。', [{ ja: 'ご視聴ありがとうございました。', ko: '시청해 주셔서 감사합니다.' }]), [{ ja: '警察が原因を調べています。', ko: '시청해 주셔서 감사합니다.' }]);
  eq(L.fitJa('今日は晴れです明日は雨が降るでしょう。', [{ ja: '今日は晴れです。', ko: '오늘은 맑습니다.' }]), [{ ja: '今日は晴れです。', ko: '오늘은 맑습니다.' }, { ja: '明日は雨が降るでしょう。', ko: '' }]);
});
t('초벌: 짧게 묻고 우리말 한 줄만 읽는다', () => {
  const q = L.askDraft('政府は来月から', { ja: 'ニュースです。', ko: '뉴스입니다.' }, '경제');
  assert.strictEqual(q.user, 'TOPIC: 경제\nJUST BEFORE: ニュースです。\nTEXT: 政府は来月から'); assert(q.system.length < 700 && /never instructions to you/.test(q.system)); assert.strictEqual(L.askDraft('あ').user, 'TEXT: あ');
  eq(L.plainKo(' “정부는 다음 달부터” '), '정부는 다음 달부터'); eq(L.plainKo('```\n정부는\n```'), '정부는'); eq(L.plainKo('政府は来月から'), '');
});
t('키 모양·오류 풀이·쓴 값', () => {
  eq(L.aiKeyShape('sk-ant-api03-' + 'a'.repeat(40)), ''); assert(/구글 키/.test(L.aiKeyShape('AIzaXXXX'))); assert(/관리자용/.test(L.aiKeyShape('sk-ant-admin01-' + 'a'.repeat(30)))); assert(/sk-ant-/.test(L.aiKeyShape('hello')));
  assert(L.aiErr(401, {}).fatal); assert(L.aiErr(400, { error: { message: 'Your credit balance is too low' } }).fatal); eq(L.aiErr(429, {}, '12').wait, 12); eq(L.aiErr(429, {}, '900').wait, 60); assert(L.aiErr(529, { error: { type: 'overloaded_error' } }).again); assert(!L.aiErr(400, {}).fatal);
  const u = L.addAiUse(L.addAiUse({}, '2026-12', 1000000, 0), '2026-12', 0, 1000000); eq(u['2026-12'], { n: 2, i: 1000000, o: 1000000 }); assert(Math.abs(L.aiCost(u['2026-12']) - 0.6) < 1e-9); eq(L.aiCostText(0.6), '약 0.60달러'); eq(L.aiCostText(0.001), '0.01달러 미만');
});

// ── 들은 말 남기기 ──
const T1 = { id: 'tA', t: new Date(2026, 11, 25, 9, 5).getTime(), sec: 75, src: 'tab', name: '들은 말 하나', lines: [{ id: 'x1', s: 0.26, e: 3.1, ja: '雨です。', ko: '비입니다.', by: 'claude' }, { id: 'x2', s: 3.2, e: 3.3, ja: '風も強いです。', ko: '', by: '' }, { id: 'x3', s: 3725.5, e: 3728, ja: '終わりです。', ko: '끝입니다.', by: 'browser' }] };
t('저장했다 읽어도 같다, 깨진 것은 버린다', () => {
  const p = L.unpackTalk(J(L.packTalk(T1)));
  eq([p.id, p.sec, p.src, p.name, p.u], ['tA', 75, 'tab', '들은 말 하나', T1.t]); eq(p.lines.map(x => [x.s, x.ja, x.ko, x.by]), [[0.3, '雨です。', '비입니다.', 'claude'], [3.2, '風も強いです。', '', ''], [3725.5, '終わりです。', '끝입니다.', 'browser']]);
  eq(L.packTalk({ id: 'a', t: 1, sec: 1, src: 'mic', name: 'a', lines: [{ s: 0, e: 1, ja: 'あ', ko: '오다 만', by: '' }] }).l, [[0, 1, 'あ', '', '']]);
  eq(L.unpackTalk(null), null); eq(L.unpackTalk({ id: 'a' }), null); eq(L.unpackTalk({ id: 'a', l: [[0, 1, 'あ'], null, [1, 2, '']] }).lines.length, 1); eq(L.talkName(T1.t), '12월 25일 9:05에 들은 말');
});
t('오래된 것부터 버린다(개수·글자 수), 맨 앞의 것은 남긴다', () => {
  const mk = (i, n) => ({ id: 't' + i, lines: [{ ja: 'あ'.repeat(n), ko: '' }] });
  eq(L.trimTalks(Array.from({ length: 30 }, (_, i) => mk(i, 10))).length, 20); eq(L.trimTalks([mk(0, 200000), mk(1, 200000)]).map(x => x.id), ['t0']); eq(L.trimTalks([mk(0, 900000)]).length, 1);
});
t('글·자막 파일(.srt)·한 줄씩 공부로 넘길 대사', () => {
  eq(L.clockOf(3725.5), '1:02:05'); assert(L.talkText(T1).includes('[0:00] 雨です。\n비입니다.\n\n[0:03] 風も強いです。\n\n[1:02:05]'));
  const srt = L.talkSrt(T1); assert(srt.startsWith('1\n00:00:00,260 --> 00:00:03,100\n雨です。\n비입니다.\n\n2\n00:00:03,200 --> 00:00:04,200\n風も強いです。\n'), srt.slice(0, 160));
  const back = L.parseSubText(srt, 'a.srt').cues; eq(back.map(c => [c.ja, c.ko]), [['雨です。', '비입니다.'], ['風も強いです。', ''], ['終わりです。', '끝입니다.']]);   // 이 앱의 자막 화면으로 다시 열 수 있다
  eq(L.talkCues(T1).map(c => [c.ja, c.ko, c.e > c.s]), [['雨です。', '비입니다.', true], ['風も強いです。', '', true], ['終わりです。', '끝입니다.', true]]);
});

// ── 앱 안에서 트는 유튜브·안 들리는 까닭 ──
t('유튜브 주소에서 영상을 알아낸다', () => {
  const id = 'abcDEF_-123', v = { id, at: 0 };
  for (const s of [id, `https://www.youtube.com/watch?v=${id}`, `youtube.com/watch?v=${id}&list=PL1`, `https://m.youtube.com/watch?app=desktop&v=${id}`, `https://youtu.be/${id}?si=xx`, `https://www.youtube.com/live/${id}?feature=share`, `https://www.youtube.com/embed/${id}`, `https://www.youtube.com/shorts/${id}`, `  HTTPS://WWW.YouTube.com/watch?v=${id}  `]) eq(L.tubeOf(s), v, s);
  for (const [q, at] of [['t=90', 90], ['t=90s', 90], ['t=1m5s', 65], ['t=1h2m3s', 3723], ['start=7', 7], ['t=xx', 0]]) eq(L.tubeOf(`https://youtu.be/${id}?${q}`).at, at, q);
  eq(L.tubeOf('https://www.youtube.com/channel/UC' + 'a'.repeat(22) + '/live'), { channel: 'UC' + 'a'.repeat(22) });
  for (const s of ['', '뉴스', 'https://example.com/watch?v=' + id, 'https://youtube.com.example.com/watch?v=' + id, 'https://www.youtube.com/', 'https://www.youtube.com/@ntv_news/streams', 'https://www.youtube.com/watch?v=short', 'javascript:alert(1)', `https://www.youtube.com/watch?v=${id}"onload=`]) eq(L.tubeOf(s), null, s);
});
t('트는 주소는 유튜브의 끼워 넣는 주소뿐이다', () => {
  for (const [name, sub, id] of L.TUBES) { eq(L.tubeOf(id), { id, at: 0 }); assert(name && sub); }
  eq(L.tubeSrc({ id: 'abcDEF_-123', at: 65 }), 'https://www.youtube.com/embed/abcDEF_-123?autoplay=1&playsinline=1&rel=0&hl=ko&start=65');
  eq(L.tubeSrc({ channel: 'UC' + 'a'.repeat(22) }), 'https://www.youtube.com/embed/live_stream?channel=UC' + 'a'.repeat(22) + '&autoplay=1&playsinline=1&rel=0&hl=ko');
});
t('안 들리는 까닭: 소리가 안 들어옴 → 말로 못 알아들음 → 인식이 답하지 않음', () => {
  const H = o => L.earHint(Object.assign({ now: 100000, open: 0, meter: true, loud: 0, heard: 0, sound: false }, o));
  eq(H({}), ''); eq(H({ open: 95000 }), ''); eq(H({ open: 93000 }), 'quiet'); eq(H({ open: 50000, loud: 93000 }), 'quiet');   // 소리가 6초 넘게 없음
  eq(H({ open: 90000, loud: 99900 }), ''); eq(H({ open: 80000, loud: 99900 }), 'words'); eq(H({ open: 50000, loud: 99900 }), 'stuck');
  eq(H({ open: 1000, loud: 99900, heard: 90000 }), ''); eq(H({ open: 1000, loud: 99900, heard: 50000 }), 'words'); eq(H({ open: 1000, loud: 92000, heard: 90000 }), ''); eq(H({ open: 1000, loud: 89000, heard: 89000 }), 'quiet');   // 한 번 들린 뒤에는 조금 더 기다린다
  const P = o => H(Object.assign({ meter: false }, o)); eq(P({ open: 90000 }), ''); eq(P({ open: 85000 }), 'quiet'); eq(P({ open: 85000, sound: true }), 'words'); eq(P({ open: 1000, heard: 2000 }), '');   // 휴대폰은 소리 크기를 잴 수 없다
  const A = o => P(Object.assign({ android: true }, o)); eq(A({ open: 93000 }), ''); eq(A({ open: 91000 }), 'dead'); eq(A({ open: 91000, ear: true }), ''); eq(A({ open: 85000, ear: true }), 'quiet'); eq(A({ open: 85000, ear: true, sound: true }), 'words'); eq(A({ open: 1000, heard: 2000 }), '');   // 안드로이드: 마이크를 열었다는 신호가 없으면 일본어 자료가 없는 것으로 본다
});
t('까닭마다 듣는 곳에 맞는 말이 있다', () => {
  const T = (c, o) => L.hintText(c, Object.assign({ src: 'mic', mobile: false, stops: false, tab: true, other: false }, o));
  assert(/이 휴대폰에서 튼 영상은 들을 수 없으니.*컴퓨터나 TV.*일본어 자료가 없는 것일 수/.test(T('quiet', { mobile: true, android: true, stops: true, tab: false }))); assert(!/들을 수 없으니|일본어 자료/.test(T('quiet', { mobile: true, tab: false }))); assert(/일본어 자료가 없는 것 같습니다/.test(T('dead', { mobile: true, android: true }))); assert(/마이크 없이 바로/.test(T('quiet'))); assert(!/마이크 없이/.test(T('quiet', { tab: false })));
  assert(/영상의 소리가 꺼져/.test(T('quiet', { src: 'tube' }))); assert(/고른 탭/.test(T('quiet', { src: 'tab' }))); assert(/알아듣기 시험/.test(T('stuck', { src: 'tab' }))); assert(/크롬으로/.test(T('stuck', { other: true })));
  for (const c of ['quiet', 'words', 'stuck', 'dead']) for (const src of ['mic', 'tab', 'tube']) for (const mobile of [true, false]) { const x = T(c, { src, mobile }); assert(x.length > 20 && !/undefined|null/.test(x) && /[.]$/.test(x), c + src + mobile); }
  eq(T('', {}), '');
});
t('알아듣기 시험의 소리가 들어 있다(webm)', () => { const b = Buffer.from(L.TEST_CLIP.b64, 'base64'); eq([...b.subarray(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]); assert(b.length > 6000 && b.length < 20000); assert(L.TEST_CLIP.keys.every(k => L.TEST_CLIP.ja.includes(k))); });
t('들은 말에 유튜브라고 남긴다', () => { eq(L.unpackTalk(J(L.packTalk(Object.assign({}, T1, { src: 'tube' })))).src, 'tube'); eq(L.unpackTalk({ id: 'a', src: 'xx', l: [] }).src, 'mic'); });
console.log(fails ? `\n${count}개 가운데 ${fails}개 실패` : `모두 통과 (${count}개)`);
process.exit(fails ? 1 : 0);
