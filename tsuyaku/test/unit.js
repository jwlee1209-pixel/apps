// 핵심 코드 시험: node test/unit.js — 글 다듬기·답 읽기·들린 글 잇기·수 칩·흔한 말 사전·문장 은행·묻는 글·상황·용어·귀 기울이기·대화·요금·앱 설치
const assert = require('assert'), fs = require('fs'), path = require('path');
const load = require('./load'), C = load({});
let fails = 0, n = 0;
const only = process.argv[2] || '';
const t = (name, fn) => { if (only && !name.includes(only)) return; n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || e).split('\n').slice(0, 60).join(' | ')); } };
const plain = x => JSON.parse(JSON.stringify(x));   // vm 안에서 만든 것은 견주기 전에 옮겨 담는다
const eq = (a, b, m) => assert.deepStrictEqual(plain(a), b, m);
const SAID = fs.readFileSync(path.join(__dirname, 'said.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [kind, sit, ja, say, ko] = l.split('|'); return { kind, sit, ja, ko }; });

// ── 글 다듬기
t('일본어 다듬기: 부호 없는 글에 문장마다 부호를 넣고, 도중에 끊은 글은 그대로 둔다', () => {
  for (const [a, b] of [['日本に来た目的は何ですか', '日本に来た目的は何ですか？'], ['はい そうです', 'はい、そうです。'], ['お待たせしましたこちらへどうぞ', 'お待たせしました。こちらへどうぞ。'], ['ありがとうございます。', 'ありがとうございます。'], ['', ''], ['OK', 'OK']]) assert.strictEqual(C.cleanJa(a), b, a);
  assert.strictEqual(C.cleanJa('今は坂路で', true), '今は坂路で'); assert.strictEqual(C.tightJa('今日は、 とても 暑い です ね'), '今日は、とても暑いですね'); assert.strictEqual(C.tightJa('LINE Pay は使えますか'), 'LINE Payは使えますか');
});
t('물음인지: 말끝 か, 짧은 ‘お名前は’, 맞장구 そうですか 는 물음이 아니다', () => {
  for (const s of ['どこに泊まりますか', 'お名前は', 'どちらまで', 'これでいいですか。', '来週はいかがですか？', '行きますか', 'まだですか']) assert(C.isAsk(s), s);
  for (const s of ['そうですか', 'へえ、そうなんですか。', 'なるほどですか', 'こちらへどうぞ', '馬はとても元気です', 'どうか', 'ありがとうございます']) assert(!C.isAsk(s), s);
});
t('글 견주기: 부호·빈칸만 다르면 같은 말, 숫자는 자릿점과 소수점을 가린다', () => { assert(!C.jaDiffer('はい、そうです。', 'はい そうです')); assert(!C.jaDiffer('3,200万円', '3200万円')); assert(C.jaDiffer('33.8秒', '338秒')); assert(C.jaDiffer('三区', '産駒')); });
t('말의 길이: 부호는 빼고 센다', () => { assert.strictEqual(C.sizeJa('はい、そうです。'), 6); assert.strictEqual(C.sizeJa(''), 0); assert(C.sizeJa('OKです') <= 3); });
t('숫자 도드라지게: 글을 잃지 않고 숫자·금액·시각을 가려낸다', () => {
  const nums = s => C.numSegs(s).filter(x => x.n).map(x => x.t);
  for (const s of ['お台は2000万円で、3時30分からです', '3,200만 엔인데 오후 3시 30분까지 2번에', '숫자가 없어요', '1', '']) assert.strictEqual(C.numSegs(s).map(x => x.t).join(''), s);
  eq(nums('お台は2000万円で、3時30分からです'), ['2000万円', '3時30分']); eq(nums('3,200만 엔이에요. 오후 3시 30분, 2박이요.'), ['3,200만 엔', '3시 30분', '2박']); eq(nums('숫자가 없어요'), []); eq(nums('이 1세마는 2세마보다 작고, 3세 암말은 12세마 옆에 있어요.'), ['1세마', '2세마', '3세', '12세마']); eq(nums('1歳馬を3頭、3歳のとき'), ['1歳馬', '3頭', '3歳']);   // 1세 + 마 로 쪼개지 않는다
});
t('한글 발음: 조사는 소리대로, 받침·긴소리, 부호', () => {
  for (const [a, b] of [['すみません、 もういちど おねがいします', '스미마센, 모-이치도 오네가이시마스'], ['はい、 みっかかん たいざいします', '하이, 믹카칸 타이자이시마스'], ['どこか おもしろい ばしょお おしえて ください', '도코카 오모시로이 바쇼오 오시에테 쿠다사이'], ['わかりました。 ありがとう ございます。', '와카리마시타. 아리가토- 고자이마스'], ['しごとお して います', '시고토오 시테 이마스'], ['もう いちど、 どうですか？', '모- 이치도, 도-데스카?'], ['', '']]) assert.strictEqual(C.readKo(a), b, a);
  for (const r of [...C.QUICK, C.INTRO.flow, C.INTRO.turn]) { const k = C.readKo(r.yomi); assert(C.hasHangul(k) && !/[ぁ-ヺ]/.test(k), r.yomi + ' → ' + k); }
});

// ── Claude 답 읽기
const J = o => JSON.stringify(o);
const FULL = [J({ ko: '예약하셨나요?' }), J({ ja: 'ご予約はされていますか？' }), J({ tag: '예약함', ja: 'はい、予約しています。', yomi: 'はい、 よやくして います', ko: '네, 예약했어요.' }), J({ tag: '안 함', ja: 'いいえ、していません。', yomi: 'いいえ、 して いません', ko: '아니요, 안 했어요.' })].join('\n');
t('답 읽기: 줄마다 하나씩, 읽는 소리까지', () => { eq(C.parseTurn(FULL, 4), { ko: '예약하셨나요?', koDone: true, ja: 'ご予約はされていますか？', opts: [{ tag: '예약함', ja: 'はい、予約しています。', yomi: 'はい、 よやくして います', ko: '네, 예약했어요.' }, { tag: '안 함', ja: 'いいえ、していません。', yomi: 'いいえ、 して いません', ko: '아니요, 안 했어요.' }] }); });
t('답 읽기: 오는 도중 아무 데서 끊겨도 틀린 글을 보여 주지 않고, 답 보기는 앞에서부터 늘기만 한다', () => {
  let last = [], ko = '';
  for (let i = 0; i <= FULL.length; i++) {
    const p = C.parseTurn(FULL.slice(0, i), 4);
    assert('예약하셨나요?'.startsWith(p.ko), p.ko); assert(p.ko.length >= ko.length); ko = p.ko;
    assert(!p.ja || p.ja === 'ご予約はされていますか？', p.ja); assert(p.opts.length >= last.length); eq(p.opts.slice(0, last.length), last); last = plain(p.opts);
    if (p.koDone) assert.strictEqual(p.ko, '예약하셨나요?');
  }
  assert.strictEqual(last.length, 2);
});
t('답 읽기: 배열·``` ·한 덩어리로 줘도, 군더더기가 붙어도', () => {
  const o = [{ ko: '네?' }, { ja: 'はい？' }, { tag: '네', ja: 'はい。', yomi: 'はい', ko: '네.' }];
  for (const s of ['```json\n' + o.map(J).join('\n') + '\n```', J(o), J({ ko: '네?', ja: 'はい？', replies: [o[2]] }), 'Here you go:\n' + o.map(J).join('\n\n') + '\nDone.', o.map(x => JSON.stringify(x, null, 2)).join(',\n')]) {
    const p = C.parseTurn(s, 4); assert.strictEqual(p.ko, '네?', s); assert.strictEqual(p.ja, 'はい？'); eq(p.opts, [{ tag: '네', ja: 'はい。', yomi: 'はい', ko: '네.' }]);
  }
});
t('답 읽기: 따옴표·중괄호가 든 문장', () => { const p = C.parseTurn([J({ ko: '그는 "좋아요}"라고 했어요.' }), J({ ja: '彼は「いい}」と言いました。' }), J({ tag: '네', ja: '「はい{確か}」と言いました。', yomi: 'はい と いいました', ko: '"네"라고 했어요.' })].join('\n'), 3); assert.strictEqual(p.ko, '그는 "좋아요}"라고 했어요.'); assert.strictEqual(p.opts.length, 1); });
t('답 보기 거르기: 겹침·이미 보여 준 것·일본어 자리에 우리말·빈 것은 뺀다. 읽는 소리에 한자나 숫자가 남았으면 읽는 소리만 버린다', () => {
  eq(C.uniqOpts([{ tag: 'a', ja: 'はい。', ko: '네.' }, { tag: 'b', ja: 'はい', ko: '응.' }, { tag: 'c', ja: '네', ko: '네.' }, { tag: 'd', ja: 'いいえ。', ko: '' }, null, { ja: 'たぶん。', ko: '글쎄요.' }, { tag: 'e', ja: 'もちろん。', ko: '그럼요.' }], 5, [{ ja: 'もちろん' }]).map(o => o.ja), ['はい。', 'たぶん。']);
  assert.strictEqual(C.uniqOpts([1, 2, 3, 4].map(i => ({ tag: '', ja: '番号' + i, ko: '번호 ' + i })), 2).length, 2);
  eq(['はい、 三日間 たいざいします', 'はい、 3かかん', 'みっかかん たいざいします。', 'tomorrow'].map(y => C.cleanOpt({ tag: 'x', ja: '三日間滞在します。', yomi: y, ko: '사흘 머물러요.' }).yomi), ['', '', 'みっかかん たいざいします。', '']);
});
t('번역만 받은 글: 따옴표·머리말을 떼고, 우리말이 없으면 버린다', () => { assert.strictEqual(C.plainKo('번역: "예약하셨나요?"'), '예약하셨나요?'); assert.strictEqual(C.plainKo('```\n네,\n 맞아요\n```'), '네, 맞아요'); assert.strictEqual(C.plainKo('予約していますか'), ''); });

// ── 수
const DIGITS = [['搭乗は十時二十分からです', '搭乗は10時20分からです'], ['二十分かかります', '20分かかります'], ['この便は二十分遅れております', 'この便は20分遅れております'], ['十時四十分の新幹線です', '10時40分の新幹線です'], ['歩いて十分です', '歩いて10分です'], ['もう十分です', 'もう十分です'], ['三分の一です', '三分の一です'], ['二、三分お待ちください', '2〜3分お待ちください'], ['二三分かかります', '2〜3分かかります'], ['二十三分です', '23分です'], ['十二、三人います', '12〜13人います'], ['二、三万円です', '2万〜3万円です'], ['二〇二三年', '2023年'], ['次は第五レースです', '次は第5レースです'], ['十時四十分までにお越しください。', '10時40分までにお越しください。'], ['朝食は六時半からです', '朝食は6時半からです'], ['三千二百万円で落札されました', '3200万円で落札されました'], ['お部屋は八階の八百十二号室です', 'お部屋は8階の812号室です'], ['上がり三ハロンは三十三秒八でした', '上がり3ハロンは33.8秒でした'], ['八枠十六番を引きました', '8枠16番を引きました'], ['昨日の追い切りは五ハロン六十八秒でした', '昨日の追い切りは5ハロン68秒でした'], ['体重が十kg減りました', '体重が10kg減りました'], ['牡馬三頭牝馬二頭です', '牡馬3頭牝馬2頭です'], ['一人で来ました', '一人で来ました'], ['もう一度お願いします', 'もう一度お願いします'], ['一番近い駅', '一番近い駅'], ['一緒に行きましょう', '一緒に行きましょう'], ['二階にあります', '2階にあります'], ['十分です', '十分です'], ['重賞を三勝しています', '重賞を3勝しています'], ['勝手に入らないでください', '勝手に入らないでください'], ['', '']];
t(`수를 숫자로(${DIGITS.length}문장): 두 번 돌려도 같다`, () => { const bad = DIGITS.filter(([a, b]) => C.digitsJa(a) !== b).map(([a, b]) => `${a} → ${C.digitsJa(a)}(바람 ${b})`); eq(bad, []); for (const [, b] of DIGITS) assert.strictEqual(C.digitsJa(b), b, b); });
const CHIP = [['一番線に電車がまいります。', ['1번 승강장']], ['地下一階です。', ['지하 1층']], ['A三番出口です。', ['A3번 출구']], ['大人二枚です。', ['2장']], ['十二番のE席です。', ['12번 E석']], ['三両目に乗ってください。', ['3번째 칸']], ['四駅です。', ['4정거장']], ['震度五弱です。', ['진도 5약']], ['一泊二食付きです。', ['1박 2식']], ['三十八度五分です。', ['38.5도']], ['二、三分お待ちください。', ['2~3분']], ['二、三万円ぐらいです。', ['2만~3만 엔']], ['十二、三人います。', ['12~13명']], ['搭乗は十時二十分からです。', ['10시 20분']], ['搭乗口は二十三番です。十時四十分までにお越しください。', ['23번', '10시 40분']], ['朝食は六時半から九時半まで、一階のレストランです。', ['6시 30분', '9시 30분', '1층']], ['三千二百万円で落札されました。', ['3,200만 엔']], ['お部屋は八階の八百十二号室でございます。', ['8층', '812호실']], ['上がり三ハロンは三十三秒八でした。', ['3펄롱', '33.8초']], ['八枠十六番を引きました。', ['8번 틀', '16번']], ['宿泊税を別途二百円いただいております。', ['200엔']], ['午後三時にお待ちしております。', ['오후 3시']], ['この繁殖牝馬は三月十日が分娩予定日です。', ['3월 10일']], ['去年は百四十頭に種付けしました。', ['140두']], ['一日二十分、引き運動をしています。', ['하루 20분']], ['馬体重は四百八十キロで、プラス四キロです。', ['480킬로', '4킬로']], ['二泊三日で一億二千万円です。', ['2박 3일', '1억 2,000만 엔']], ['三番線から出ます。', ['3번 승강장']], ['二割引きです。', ['20% 할인']], ['もう一度お願いします。', []], ['一番いい馬です。', []]];
t(`수 칩(${CHIP.length}문장): 번역을 거치지 않고 들린 일본어에서 바로 뽑는다`, () => { const bad = CHIP.filter(([a, b]) => J(C.numChips(C.digitsJa(a)).map(x => x.ko)) !== J(b)).map(([a, b]) => `${a} → ${J(C.numChips(C.digitsJa(a)).map(x => x.ko))}(바람 ${J(b)})`); eq(bad, []); });
t('수 칩: 번역의 수와 다르면 알리고, 다르게 적었을 뿐 같은 수면 알리지 않는다', () => {
  const bad = (ja, ko) => C.checkNums(C.digitsJa(ja), ko).filter(x => x.bad).map(x => x.ko);
  eq(bad('搭乗口は二十三番です。十時四十分までにお越しください。', '탑승구는 23번입니다. 오후 10시까지 와 주세요.'), ['10시 40분']); eq(bad('三千二百万円です。', '320만 엔이에요.'), ['3,200만 엔']); eq(bad('三千二百万円です。', '3천2백만 엔이에요.'), []); eq(bad('三千二百万円です。', '3200만엔입니다.'), []);
  for (const [ja, ko] of [['三人です。', '세 명이에요.'], ['六時半です。', '여섯 시 반이에요.'], ['三日間です。', '사흘 동안이에요.'], ['午後三時です。', '15시예요.'], ['二週間です。', '14일이에요.'], ['三時です。', '오후 세 시예요.'], ['一億二千万円です。', '1억 2천만 엔입니다.'], ['二割引きです。', '20% 할인이에요.'], ['五ハロンです。', '1000m예요.'], ['二十頭います。', '스무 마리 있어요.']]) eq(bad(ja, ko), [], `${ja} ${ko} ${[...C.koValues(ko)]}`);
  eq(bad('二、三分お待ちください。', '이삼 분만 기다려 주세요.'), []); eq(bad('三、四人です。', '서너 명이에요.'), []); eq(bad('二、三分お待ちください。', '3분만 기다려 주세요.'), ['2~3분']);
  eq(bad('三人です。', ''), [], '번역이 아직 없으면 견주지 않는다');
  for (const r of SAID.filter(r => r.ko)) eq(bad(r.ja, r.ko), [], `${r.ja} / ${r.ko}`);
});

// ── 흔한 말 사전
// 가게·호텔·역·병원·목장에서 듣는 말의 표(눈으로 보고 적은 우리말)
const HEAR = fs.readFileSync(path.join(__dirname, 'phrases.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [sit, ja, ko] = l.split('|'); return { sit, ja, ko }; });
const phr = (ja, sit) => { const h = C.phrasesOf(C.cleanJa(C.digitsJa(ja)), sit); return h ? h.ko : '-'; };
t(`흔한 말 사전: 자주 듣는 말 ${HEAR.length}문장의 우리말. 뜻이 다른 말(…ではありません, …しません)은 맞지 않은 것으로`, () => { eq(HEAR.filter(r => phr(r.ja, r.sit) !== r.ko).map(r => `${r.sit} ${r.ja} → ${phr(r.ja, r.sit)}(바람 ${r.ko})`), []); });
// 점원·호텔은 같은 말을 여러 존댓말로 한다. お待たせしました 만 있고 お待たせいたしました 가 없어 기계 번역이 “미안해”로 옮긴 일이 있다
const POLITE = [['いたしました', /(?<!いた)しました/g, 'いたしました'], ['いたします', /(?<!い|お願い|いた)します(?!か)/g, 'いたします'], ['お願いいたします', /お願いします/g, 'お願いいたします'], ['しております', /しています/g, 'しております'], ['いたしております', /しています/g, 'いたしております'], ['でございます', /です(?=[。、]|$)/g, 'でございます'], ['でございました', /でした(?=[。、]|$)/g, 'でございました'], ['ございます', /(?<=[はがに])あります(?=[。、か]|$)/g, 'ございます'], ['くださいませ', /ください(?=。|$)/g, 'くださいませ'], ['ていただけますか', /てください(?=。|$)/g, 'ていただけますか'], ['ていただけますでしょうか', /てください(?=。|$)/g, 'ていただけますでしょうか'], ['ていただけませんか', /てください(?=。|$)/g, 'ていただけませんか'], ['でしょうか', /ですか(?=？|$)/g, 'でしょうか'], ['ますでしょうか', /(?<!ござい)ますか(?=？|$)/g, 'ますでしょうか'], ['なさいますか', /しますか/g, 'なさいますか'], ['よろしいでしょうか', /(?:よろし)?いいですか/g, 'よろしいでしょうか'], ['よろしかったでしょうか', /(?:よろし)?いいですか/g, 'よろしかったでしょうか'], ['ね', /(です|ます)(?=。|$)/g, '$1ね'], ['よ', /(です|ます)(?=。|$)/g, '$1よ']];
t('흔한 말 사전: 존댓말의 꼴(いたします·でございます·なさいますか·いただけますでしょうか…)을 바꿔도 같은 우리말', () => {
  const bad = []; let n = 0;
  for (const r of HEAR.filter(r => r.ko !== '-')) { const c = C.cleanJa(C.digitsJa(r.ja)); if (C.knownKo(c)) continue; for (const [name, re, to] of POLITE) { const v = c.replace(re, to); if (v === c) continue; n++; const k = phr(v, r.sit); if (k !== r.ko) bad.push(`${name}: ${r.sit} ${v} → ${k}(바람 ${r.ko})`); } }
  assert(n > 500, String(n)); eq(bad, []);
});
t('흔한 말 사전: 여행 42문장이 모두 정해 둔 우리말과 그에 맞는 답 보기를 바로 준다', () => {
  for (const r of SAID.filter(x => x.kind === 'trip')) { const h = C.phrasesOf(C.cleanJa(C.digitsJa(r.ja)), r.sit); assert(h && h.ko, r.ja); const o = C.bankReplies(r.ja, 4, r.sit); assert(o.length >= 3, r.ja); eq(C.checkNums(C.digitsJa(r.ja), h.ko).filter(x => x.bad), [], r.ja + ' ' + h.ko); }
});
const PHR = [['ご利用ですか', 'food', null], ['袋はご利用ですか？', 'shop', /봉투/], ['少々お待ちください。', 'hotel', /잠시만|잠깐만/], ['ご注文はお決まりでしょうか', 'food', /주문/], ['ご注文お決まりですか', 'food', /주문/], ['何名様ですか', 'food', /몇 분/], ['お会計はご一緒でよろしいですか', 'food', /계산/], ['朝食は七時から九時半までです', 'hotel', /아침.*7시.*9시 반|아침.*7시.*9시 30분/], ['お部屋は五階の五百三号室です', 'hotel', /5층 503호/], ['搭乗口は十二番です', 'air', /탑승구.*12번/], ['お台は三千万円です', 'sale', /시작 가격.*3천만 엔|시작 가격.*3,000만 엔/], ['産駒の種付け料は', 'stud', null], ['袋いりますか', 'shop', /봉투/], ['ポイントカードお持ちですか', 'shop', /포인트 카드/], ['レシートご利用ですか', 'shop', /영수증/], ['お箸おつけしますか', 'shop', /젓가락/], ['お名前お願いします', 'hotel', /성함/], ['八枠十六番です', 'track', /8번 틀 16번/], ['馬場状態は稍重です', 'track', /조금 젖은/], ['上がり三ハロンは三十三秒八でした', 'track', /마지막 3펄롱은 33\.8초/], ['今年の種付け料は三百万円です', 'stud', /올해 교배료는 300만 엔/], ['三千二百万円で落札されました', 'sale', /3,200만 엔에 낙찰/], ['馬体重は四百八十キロで、プラス四キロです', 'track', /480kg.*4kg 늘었/], ['お台は三千万円です', 'food', null], ['お代は結構です', 'food', /안 내셔도/]];
t('흔한 말 사전: 존댓말이 조금 달라도, 수가 달라도 맞고, 모르는 말은 맞지 않은 것으로 친다', () => { const bad = PHR.filter(([a, sit, re]) => { const h = C.phrasesOf(C.digitsJa(a), sit); return re ? !(h && re.test(h.ko)) : h; }).map(([a, sit]) => `${a} → ${J(C.phrasesOf(C.digitsJa(a), sit))}`); eq(bad, []); });
const EXACT = [['この1週間以内に家畜に触れましたか', 'entry', '지난 일주일 안에 가축을 만지셨나요?'], ['日本で一週間以内に家畜に触る予定はありますか', 'entry', '일본에서 일주일 안에 가축을 만질 예정이 있나요?'], ['海外の牧場に行きましたか', 'entry', '해외 목장에 가셨나요?'], ['最近、牧場に行きましたか', 'entry', '최근에 목장에 가셨나요?'], ['申告書は書きましたか', 'entry', '세관 신고서를 쓰셨나요?'], ['申告書を出してください', 'entry', '세관 신고서를 보여 주세요.'],
  ['ご注文がお決まりになりましたら、こちらのボタンを押してください', 'food', '정하시면 단추를 눌러 주세요.'], ['お決まりになりましたらお呼びください', 'food', '정하시면 불러 주세요.'], ['アレルギーはございますか', 'food', '알레르기가 있으세요?'], ['店内でお召し上がりですか、お持ち帰りですか', 'food', '드시고 가시나요, 포장하시나요?'], ['お通しでお一人様四百円いただいております', 'food', '기본 안주값으로 한 사람에 400엔을 받습니다.'], ['混んでいます', 'food', '지금 붐빕니다.'], ['道が混んでいます', 'taxi', '길이 막힙니다.'], ['予約でいっぱいです', 'food', '예약이 다 찼습니다.'],
  ['レジ袋は一枚五円ですがよろしいですか', 'shop', '봉투는 5엔인데, 필요하세요?'], ['ポイントはお使いになりますか', 'shop', '포인트를 쓰시겠어요?'], ['カードはご利用いただけません', 'shop', '카드는 안 됩니다.'], ['現金のみです', 'shop', '현금만 됩니다.'], ['画面をタッチしてください', 'shop', '화면을 눌러 주세요.'], ['年齢確認ボタンを押してください', 'shop', '화면의 연령 확인 단추를 눌러 주세요.'],
  ['こちらにお名前とご住所をご記入ください', 'hotel', '여기에 이름과 주소를 적어 주세요.'], ['フロントに鍵をお預けください', 'hotel', '프런트에 열쇠를 맡겨 주세요.'], ['禁煙ですか、喫煙ですか', 'hotel', '금연과 흡연 가운데 어느 쪽으로 하시겠어요?'], ['朝食は無料です', 'hotel', '아침 식사는 무료입니다.'], ['お荷物をお預かりします', 'hotel', '짐을 맡아 드리겠습니다.'], ['この便は雪のため二時間ほど遅れております', 'air', '이 항공편은 눈 때문에 2시간쯤 늦어지고 있습니다.'], ['この便は何とかのため二時間ほど遅れております', 'air', null],
  ['熱は何度ですか', 'health', '열이 몇 도인가요?'], ['うつ伏せになってください', 'health', '엎드려 주세요.'], ['息を吸って、吐いて', 'health', '숨을 들이쉬고 내쉬세요.'], ['お薬は一日三回、食後に二錠ずつ飲んでください', 'health', '이 약은 하루 3번 식사 뒤에 2알씩 드세요.'], ['明日の午前中はどうですか', 'work', '내일 오전 중은 어떠세요?'], ['いつもお世話になっております', 'work', '늘 신세 지고 있습니다.'], ['馬の後ろには立たないでください', 'mare', '말 뒤에 서지 마세요.'], ['触っても大丈夫ですよ', 'mare', '만져도 됩니다.'], ['後ろに回らないでください', 'mare', '말 뒤로 가지 마세요.'], ['静かにしてください', 'track', '조용히 해 주세요.'], ['この長靴に履き替えてください', 'stud', '이 장화로 갈아 신어 주세요.'], ['防護服に着替えてください', 'stud', '방호복으로 갈아입어 주세요.'], ['着替えてください', 'mare', '옷을 갈아입어 주세요.'], ['この馬は3歳の牝馬です', 'horse', '이 말은 3세 암말입니다.'], ['この馬は2歳です', 'sale', '이 말은 2세입니다.'], ['来月入厩します', 'train', '다음 달에 마방에 들어갑니다.'], ['来週トレセンに入厩する予定です', 'train', '다음 주에 트레이닝센터 마방에 들어갑니다.'], ['受胎を確認しました', 'mare', '수태를 확인했습니다.'], ['妊娠しています', 'mare', '지금 임신 중입니다.'],
  ['始めましょうか', 'work', '시작할까요?'], ['始めましょう', 'work', '시작하시죠.'], ['他にご質問はございますか', 'work', '다른 질문이 있으신가요?'], ['他にご注文はございますか', 'food', '더 주문하시겠어요?'], ['お箸は何膳お付けしますか', 'shop', '젓가락은 몇 개 드릴까요?'], ['袋はお持ちですか', 'shop', '봉투 가지고 오셨어요?'], ['中に何が入っていますか', 'entry', '무엇이 들어 있나요?'], ['これは何ですか', 'entry', '이것은 무엇인가요?'], ['今飲んでいる薬は何ですか', 'health', '지금 드시는 약이 무엇인가요?'], ['レントゲンを撮ります', 'health', '엑스레이를 찍겠습니다.'], ['生でよろしいですか', 'food', '생맥주로 드릴까요?'], ['生でよろしいですか', 'shop', null], ['ホテルは、', 'hotel', null], ['パスポートと搭乗券を拝見します', 'air', '여권과 탑승권을 보여 주세요.']];
t(`흔한 말 사전: 비슷한 말을 뭉뚱그리지 않는다 — 때·곳·까닭·할 일이 다르면 우리말도 다르게(${EXACT.length}문장)`, () => { const bad = EXACT.filter(([a, sit, ko]) => { const h = C.phrasesOf(C.cleanJa(C.digitsJa(a), /、$/.test(a)), sit); return ko ? !h || h.ko !== ko : h; }).map(([a, sit]) => `${a} → ${J(C.phrasesOf(C.cleanJa(C.digitsJa(a), /、$/.test(a)), sit))}`); eq(bad, []); });
t('흔한 말 사전: 우리말에 넣는 낱말은 모두 우리말 표에 있고, 옮길 수 없는 낱말이면 일본어를 섞어 내지 않고 맞지 않은 것으로 친다', () => {
  const dead = [];
  for (const p of C.ALL_PHRASES()) {
    const s = p.re.source;
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== '(' || s[i + 1] === '?' || s[i - 1] === '\\') continue;
      let d = 0, j = i, w = ''; const ws = [];
      for (; j < s.length; j++) { if (s[j] === '(') d++; if (s[j] === ')' && !--d) break; if (j === i) continue; if (s[j] === '|' && d === 1) { ws.push(w); w = ''; } else w += s[j]; }
      ws.push(w);
      for (const x of ws) if (!/\\d|\(|^\.\{1,1[68]\}\?$|^\[a-[eh]\]$/.test(x) && C.phCap(x.replace(/\?/g, '')) === null) dead.push(x + ' ← ' + p.ko);
    }
  }
  eq(dead, []); assert.strictEqual(C.phFill('$1[은] 좋습니다', ['', 'なにか'], {}), null); assert.strictEqual(C.phFill('$1?좋습니다', ['', undefined], {}), '좋습니다');
  for (const [a, sit] of [...EXACT, ...PHR]) { const h = C.phrasesOf(C.cleanJa(C.digitsJa(a)), sit); assert(!h || !C.hasJa(h.ko), a + ' → ' + (h && h.ko)); }
});
t('흔한 말 사전: 한 문장이라도 모르면 맞지 않은 것으로 치고, 여러 문장이면 이어서, 갈래는 마지막 물음의 것', () => {
  assert.strictEqual(C.phrasesOf('ご注文はお決まりでしょうか。今日は珍しい魚が入っています。', 'food'), null); const h = C.phrasesOf('お待たせしました。ご注文はお決まりでしょうか。', 'food'); assert(h && /기다리셨/.test(h.ko) && /주문/.test(h.ko) && h.kind === 'order', J(h));
  for (const x of C.ALL_PHRASES()) { assert(C.hasHangul(x.ko) || /^\$1\??(?: ?\$2)?\.$/.test(x.ko), x.ko); assert(!x.kind || C.bankById(x.kind, (x.at || ['daily'])[0]), `${x.ko} #${x.kind}`); for (const id of x.at || []) assert(C.SITS.some(s => s.id === id), id); }
});
t('흔한 말 사전: 結構です·大丈夫です 는 뜻이 갈리니 Claude 를 쓸 수 있으면 Claude 에게 맡긴다', () => { for (const s of ['結構です。', '大丈夫です。', 'いいです。']) { const h = C.phrasesOf(s, 'food'); assert(h && h.soft && /뜻일 수 있어요/.test(h.ko), s); } assert(!C.phrasesOf('ありがとうございます。', 'food').soft); });

// ── 문장 은행
const KIND = [['purpose', '日本に来た目的は何ですか'], ['purpose', '今回はお仕事ですか'], ['stay', '何日間滞在する予定ですか'], ['stay', 'いつ韓国に帰りますか'], ['since', '日本語はどのくらい勉強していますか、いつからやっていますか'], ['lodging', 'どこに泊まりますか'], ['farm', '最近牧場に行きましたか'], ['declare', '申告するものはありますか'], ['declare', '食べ物はお持ちですか'], ['first', '日本は初めてですか'], ['papers', 'パスポートを見せてください'], ['bags', 'お預けになるお荷物はいくつですか'],
  ['howareyou', 'お元気ですか'], ['name', 'お名前をお願いします'], ['name', 'ご予約のお名前は'], ['meet', 'はじめまして'], ['from', 'どちらからいらっしゃいましたか'], ['from', 'ご出身はどちらですか'], ['job', 'お仕事は何をされていますか'], ['party', '何名様でいらっしゃいますか'], ['reserve', 'ご予約はされていますか'], ['allergy', 'アレルギーはございますか'], ['drink', 'お飲み物は何になさいますか'], ['order', 'ご注文はお決まりでしょうか'], ['meal', 'お味はいかがですか'],
  ['togo', 'お持ち帰りですか'], ['bag', '袋はご利用ですか'], ['point', 'ポイントカードはお持ちですか'], ['pay', 'お支払いは現金ですか'], ['receipt', 'レシートはご利用ですか'], ['warm', 'お弁当は温めますか'], ['spoon', 'お箸はお使いになりますか'], ['else', 'ご注文は以上でよろしいですか'], ['split', 'お会計はご一緒でよろしいですか'], ['checkin', 'チェックインでいらっしゃいますか'], ['checkout', 'チェックアウトは十一時となっております'], ['breakfast', '朝食はお付けしますか'], ['key', 'こちらがお部屋の鍵です'], ['bath', '大浴場は二階にございます'], ['whereto', 'どちらまで行かれますか'], ['highway', '高速道路を使ってもよろしいですか'], ['dropoff', 'この辺でよろしいですか'], ['route', '次の信号を右に曲がってください'], ['route', 'この時間は道が混んでいます'],
  ['size', 'サイズはいかがですか'], ['soldout', '申し訳ございません、売り切れです'], ['gift', 'プレゼント用ですか'], ['browse', '何かお探しですか'], ['taxfree', '免税になさいますか'], ['hurtsince', 'いつから痛いですか'], ['hurt', 'どうしましたか'], ['meds', '今飲んでいる薬はありますか'], ['insurance', '保険証はお持ちですか'], ['ambulance', '救急車を呼びましょうか'], ['understand', '日本語はわかりますか'], ['compliment', '日本語がお上手ですね'], ['nophoto', 'ここは撮影禁止です'], ['caution', '大きな声を出さないでください'], ['price', 'ご予算はおいくらですか'], ['opinion', '値段についてどう思いますか'],
  ['questions', '何かご質問はありますか'], ['schedule', '来週の水曜日はいかがですか'], ['contact', 'ご連絡先を教えてください'], ['card', '名刺をいただけますか'], ['replylater', '後ほどご連絡いたします'], ['sitdown', 'どうぞおかけください'], ['goway', 'こちらへどうぞ'], ['wait', '少々お待ちください'], ['thanks', 'ありがとうございます'], ['sorry', '申し訳ございません'], ['bye', 'お気をつけて'], ['ok', 'かしこまりました'], ['hello', 'こんにちは'], ['consent', '少し遅れてもいいですか'], ['yesno', '昨日の会議に出ましたか'], ['wh', 'どうしてこの会社を選んだのですか'], ['say', '最近は雨が多くて大変です']];
t(`문장 은행: 상대 말 ${KIND.length}가지를 알맞은 갈래로`, () => { const bad = KIND.filter(([k, s]) => C.bankKind(s) !== k).map(([k, s]) => `${s} → ${C.bankKind(s)}(바람 ${k})`); eq(bad, []); });
t('문장 은행: 물음이 여럿이면 마지막 물음에 답한다', () => { assert.strictEqual(C.bankKind('ようこそ。どちらからいらっしゃいましたか。何日間滞在しますか。'), 'stay'); assert.strictEqual(C.bankKind('ご予約はされていますか。私は佐藤と申します。'), 'reserve'); });
const REPLIES = () => { const site = [...C.ENTRY_BANK, ...C.HORSE_BANK]; return [...[...C.BANK, ...C.TRIP_BANK, ...site].map(b => [b.id, b.r]), ...Object.entries(C.BANK_TYPE)]; };
t('문장 은행: 모든 문장에 꼬리표·일본어·읽는 소리·우리말이 있고, 짧고, 갈래 안에서 겹치지 않는다', () => {
  const all = REPLIES(), site = [...C.ENTRY_BANK, ...C.HORSE_BANK]; let k = 0;
  for (const [id, r] of all) { assert(r.length >= 2, id); assert.strictEqual(C.uniqOpts(r, 20).length, r.length, id); for (const o of r) { k++; assert(o.tag && o.tag.length <= 8, `${id} ${o.tag}`); assert(C.sizeJa(o.ja) <= 48, o.ja); assert(/[。？]$/.test(o.ja), o.ja); assert(C.cleanYomi(o.yomi) && C.hasHangul(C.readKo(o.yomi)), o.ja + ' ' + o.yomi); assert(C.hasHangul(o.ko) && /[.?!]$/.test(o.ko), o.ko); } }
  assert(k > 330, String(k)); assert.strictEqual(new Set([...C.BANK, ...site].map(b => b.id)).size, new Set(C.BANK.map(b => b.id)).size + new Set(site.map(b => b.id).filter(x => !C.BANK.some(b => b.id === x))).size);
});
t('내가 할 말은 늘 です·ます 로, 결코 結構です·大丈夫です·いいです 로 답하지 않는다', () => {
  const rough = [], POLITE = /(?:です|ます|ました|ません|でした|ましょう|でしょう|ください|ませ|ございます)(?:か|ね|よ|よね|が|けど)?$|^(?:はい|いいえ|こんにちは|おはようございます|はじめまして|どういたしまして)$|どうぞ$/;
  const mine = [...REPLIES().flatMap(([, r]) => r), ...C.QUICK, C.INTRO.flow, C.INTRO.turn, ...C.SITS.flatMap(s => C.linesOf(s.id).flatMap(g => g.list))]; assert(mine.length > 1000, String(mine.length));
  for (const o of mine) { assert(!/(?:結構|大丈夫|いい|よい)です[。！]?$/.test(o.ja) && !/(?:^|[、。])(?:もう)?(?:結構|大丈夫)です(?=[、。]|$)/.test(o.ja), o.ja); for (const c of o.ja.split(/[。？！]/).filter(Boolean)) if (!POLITE.test(c)) rough.push(c); assert(!/(?:俺|お前|あんた|貴様)/.test(o.ja), o.ja); assert(!/산구|비복|동모|고령/.test(o.ko), o.ko); }
  eq(rough, []);
});
t('문장 은행: 답 보기 수만큼, 어떤 말이 와도 빈손이 아니다', () => { for (const s of ['', 'ふふふ', 'お元気ですか', '？？？', 'お持ち帰りですか']) for (const m of [3, 4, 5]) { const r = C.bankReplies(s, m); assert(r.length >= 3 && r.length <= m, `${s} ${m} ${r.length}`); } });
// 그 자리에서만 보는 문장 은행
const AT = {
  entry: [['cash', '現金を百万円以上お持ちですか'], ['scan', '指紋を取りますので、両手の人差し指を置いてください'], ['scan', 'こちらのカメラを見てください'], ['scan', 'マスクを外してください'], ['record', '逮捕されたことはありますか'], ['record', '入国を拒否されたことがありますか'], ['return', '帰りの航空券はお持ちですか'], ['company', 'お一人ですか'], ['company', 'どなたと来ましたか'], ['whom', '誰に会いますか'], ['whom', 'どちらの会社を訪問しますか'], ['farm', '一週間以内に牧場に行く予定はありますか'], ['farm', '最近、牧場や畜産施設に行きましたか'], ['form', 'ビジットジャパンウェブは登録しましたか'], ['whatis', 'これは何ですか'], ['openbag', 'かばんを開けてください'], ['second', '別室でお話を伺います'], ['purpose', '来日の目的は何ですか'], ['stay', '何日間滞在しますか'], ['lodging', '宿泊先はどちらですか'], ['declare', '申告するものはありますか'], ['papers', 'パスポートをお願いします']],
  stud: [['fee', '今年の種付け料は三百万円です'], ['fee', '受胎確認後のお支払いになります'], ['cover', '去年は百四十頭に種付けしました'], ['cover', '初年度産駒が今年デビューします'], ['racerecord', '父は重賞を三勝した馬です'], ['mymare', 'どんな繁殖牝馬をお持ちですか'], ['whichsire', 'どの種牡馬をお考えですか'], ['showme', '馬を見せましょうか'], ['likehorse', '馬はいかがでしたか']],
  mare: [['foaling', '三月十日が分娩予定日です'], ['foaling', 'ゆうべ元気な牡の仔馬が生まれました'], ['foaling', '去年は不受胎だったので、今年は空胎です'], ['turnout', '昼夜放牧をしています'], ['legs', '前脚が少し内向きです'], ['racerecord', '半兄は重賞を二勝しています']],
  sale: [['bid', 'お台は二千万円です'], ['bid', '三千二百万円で落札されました'], ['bid', '主取りになりました'], ['showme', 'もう一度歩かせましょうか'], ['looking', 'どんな馬をお探しですか'], ['biddo', 'この馬に入札されますか'], ['whichhorse', 'どの馬が気になりますか']],
  train: [['training', '先週から馴致を始めました'], ['training', '今は坂路で乗っています'], ['training', '来月トレセンに入厩する予定です'], ['injury', 'ソエが出たので、二週間休ませます'], ['race', '次走は新馬戦を考えています'], ['goahead', 'このまま進めてもいいですか'], ['good', 'とても順調です']],
  track: [['race', '次走は芝の千六百メートルです'], ['race', '騎手はまだ決まっていません'], ['race', '八枠十六番を引きました'], ['won', '一着でした'], ['won', '昨日、勝ちました'], ['result', '最後の直線で伸びて、二着でした'], ['race', 'パドックで少しイレ込んでいました']],
  rehab: [['injury', '屈腱炎で半年休んでいます'], ['injury', '腫れは引きましたが、まだ熱感があります'], ['good', '経過は順調です']],
  vet: [['injury', '左前の球節に小さな骨片があります'], ['injury', '手術をお勧めします'], ['goahead', '手術してもいいですか'], ['injury', '疝痛を起こして、点滴をしました']],
};
t('문장 은행: 입국심사·경마·목장에서는 그 자리에 맞는 갈래로, 다른 자리에는 섞이지 않게', () => {
  const bad = Object.entries(AT).flatMap(([sit, xs]) => xs.filter(([k, s]) => C.bankKind(s, sit) !== k).map(([k, s]) => `${sit}: ${s} → ${C.bankKind(s, sit)}(바람 ${k})`)); eq(bad, []);
  const site = new Set([...C.ENTRY_BANK, ...C.HORSE_BANK].map(b => b.id).filter(id => !C.BANK.some(b => b.id === id))); for (const [, s] of Object.values(AT).flat()) assert(!site.has(C.bankKind(s, 'food')) && !site.has(C.bankKind(s)), s);
});
t('입국심사: 가축을 만졌는지·목장에 갈 예정인지 묻는 말에 동물검역을 스스로 밝히는 답이 있다', () => { for (const s of ['一週間以内に牧場に行きましたか', '家畜に触る予定はありますか', '動物を飼っている施設に行きますか']) { const r = C.bankReplies(s, 5, 'entry'); assert(r.some(o => /목장|가축|경마장/.test(o.ko)), s + J(r.map(o => o.ko))); } assert(/quarantine/i.test(C.sitOf('entry').tip) && C.sitOf('entry').note && /미리 물어/.test(C.FARM_NOTE)); });

t('한마디·상황·연습 문장', () => {
  assert(C.QUICK.length >= 8); for (const q of C.QUICK) assert(q.tag && q.ja && q.yomi && C.hasHangul(q.ko));
  for (const k of ['flow', 'turn']) { const x = C.INTRO[k]; assert.strictEqual(x.tag, '통역 앱 안내'); assert(/アプリ/.test(x.ja) && C.sizeJa(x.ja) <= 60 && C.hasHangul(x.ko), k); }
  assert(!/短く/.test(C.INTRO.flow.ja) && !/짧게/.test(C.INTRO.flow.ko), '계속 듣기에서는 짧게 말해 달라고 하지 않는다'); assert(/短く/.test(C.INTRO.turn.ja) && /짧게/.test(C.INTRO.turn.ko));
  const ids = C.SITS.map(s => s.id), of = g => C.SITS.filter(s => s.g === g).map(s => s.id);
  eq(of('life'), ['daily', 'air', 'entry', 'rail', 'taxi', 'car', 'hotel', 'onsen', 'food', 'shop', 'sight', 'health', 'help', 'work']); eq(of('horse'), ['stud', 'mare', 'sale', 'train', 'track', 'rehab', 'vet', 'horse']); assert.strictEqual(new Set(ids).size, C.SITS.length); assert.strictEqual(new Set(C.SITS.map(s => s.ko)).size, C.SITS.length);
  for (const s of C.SITS) {
    const drill = C.drillOf(s.id); assert(s.en && s.ko && s.sub && C.SIT_GROUPS.some(([g]) => g === s.g), s.id);
    assert(drill.length >= 3, s.id); for (const d of drill) { assert.strictEqual(C.knownKo(d.ja), d.ko, d.ja); assert(!C.bankHit(d.ja, s.id).type, `연습 문장에 맞는 기본 답이 없음(${s.id}): ${d.ja}`); }
  }
  assert.strictEqual(C.sitOf('없음').id, 'daily'); assert.strictEqual(C.knownKo('知らない言葉'), ''); eq(C.DOCK.map(t => C.QUICK.filter(q => q.tag === t).length), [1, 1, 1, 1], '말하는 동안 맨 아래에 두는 한마디 넷');
});
t('예시 문구: 모든 상황에 묶음마다 여섯 문장, 일본어·읽는 소리·우리말이 짝이 맞고 겹치지 않으며, 묶음 이름이 휴대폰 한 줄에 든다', () => {
  eq(Object.keys(C.LINES), plain(C.SITS.map(s => s.id))); let n = 0; const NUM = { 一: '1', 二: '2', 三: '3', 六: '6', 七: '7' };
  for (const s of C.SITS) {
    const gs = C.linesOf(s.id), names = gs.map(g => g.name), ja1 = new Set(), ko1 = new Set(); assert(gs.length >= 4 && gs.length <= 6, s.id); assert.strictEqual(new Set(names).size, names.length, s.id); assert(!names.includes('기본'), s.id);
    const w = [...names, '기본'].reduce((a, x) => a + [...x].reduce((b, c) => b + (/[가-힣]/.test(c) ? 15.5 : c === ' ' ? 4.5 : 9), 0) + 20, 0); assert(w <= 358, `${s.id} 묶음 이름의 너비 ${Math.round(w)}`);
    for (const { name, list } of gs) {
      assert.strictEqual(list.length, 6, `${s.id} ${name}`);
      for (const { ja, yomi, ko } of list) {
        n++; assert(/[。]$/.test(ja) && C.sizeJa(ja) <= 26, '한 번에 알아듣게 짧게: ' + ja); assert(C.cleanYomi(yomi) && !/[一-龥0-9]/.test(yomi), ja + ' ' + yomi); assert(C.hasHangul(ko) && /[.?!]$/.test(ko) && !C.hasJa(ko), ko); assert(!ja1.has(ja) && !ko1.has(ko), `${s.id} 겹침: ${ja} ${ko}`); ja1.add(ja); ko1.add(ko);
        assert.strictEqual(/ですか。$|ますか。$|でしたか。$|ましたか。$|ませんか。$/.test(ja), /[?]$/.test(ko), `물음과 말이 다름: ${ja} | ${ko}`); assert(!/산구|비복|동모|고령|키랜드/.test(ko), ko); assert(!/結構|大丈夫/.test(ja), ja);
        const k = /([一二三六七])(?:時(?!間)|頭|つ|着)/.exec(ja); if (k && !/もう一つ/.test(ja)) assert(ko.includes(NUM[k[1]]), `수가 다름: ${ja} | ${ko}`);
      }
    }
  }
  assert(n >= 640, String(n)); assert(C.LINES.help[0].name === '급할 때' && /助けて/.test(C.LINES.help[0].list[0].ja) && C.LINES.help.some(g => g.name === '지진')); assert.strictEqual(C.linesOf('entry')[0].list[0].ja, 'パスポートです。どうぞ。'); eq(C.linesOf('없음'), plain(C.linesOf('daily'))); assert(C.LINES.health[0].name === '급할 때' && /救急車/.test(C.LINES.health[0].list[0].ja), '급할 때 쓸 말이 맨 앞에'); assert(C.linesOf('entry').some(g => g.name === '목장' && g.list.some(o => /日本でも馬の牧場/.test(o.ja))), '입국심사에 목장 이야기를 스스로 밝히는 말');
});
const TRIP = (() => { const [a, b] = fs.readFileSync(path.join(__dirname, 'trip.txt'), 'utf8').split('\n@짜맞춤\n').map(x => x.split('\n').filter(l => l && l[0] !== '#').map(l => { const [sit, ja, ko] = l.split('|'); return { sit, ja, ko }; })); return { set: a, made: b }; })();
t(`여행 자리에서 듣는 말 ${TRIP.set.length}문장(정해 둔 말)과 ${TRIP.made.length}문장(낱말을 짜 맞춘 것)의 우리말. 짜 맞춘 것은 Claude 를 쓸 수 있으면 쓰지 않는다(soft)`, () => {
  assert(TRIP.set.length > 600 && TRIP.made.length > 250); const bad = [];
  for (const [k, soft] of [['set', false], ['made', true]]) for (const { sit, ja, ko } of TRIP[k]) { const h = C.phrasesOf(C.cleanJa(C.digitsJa(ja)), sit); if (!h || h.ko !== ko || !!h.soft !== soft) bad.push(`${sit} ${ja} → ${h && h.ko}${h && h.soft ? '(soft)' : ''}(바람 ${ko})`); else assert(!C.hasJa(h.ko), ja + ' → ' + h.ko); }
  eq(bad, []);
});
t('여행의 답 보기: 사전의 갈래마다 답이 있고, 갈래 이름은 모두의 은행과 겹치지 않으며, 묻는 말에는 답이, 알리는 말에는 되묻는 말이 먼저다', () => {
  const ids = C.TRIP_BANK.map(b => b.id); assert.strictEqual(new Set(ids).size, ids.length); eq(ids.filter(id => C.BANK.some(b => b.id === id)), []); assert(ids.length > 110, String(ids.length));
  const first = (ja, sit) => C.bankReplies(ja, 4, sit)[0].ko; const T1 = [['いつなくしましたか', 'help', '조금 전입니다.'], ['反対側のホームです', 'rail', '그곳이 어디인가요?'], ['人身事故のため、電車が遅れております', 'rail', '언제쯤 움직이나요?'], ['麺の硬さはいかがなさいますか', 'food', '보통으로 부탁드립니다.'], ['タトゥーはございますか', 'onsen', '아니요, 없습니다.'], ['カードが通りません', 'shop', '다른 카드로 내겠습니다.'], ['満席です', 'food', '네, 기다리겠습니다.'], ['ただいま満車です', 'car', '근처에 다른 주차장이 있나요?'], ['消費税は後日返金されます', 'shop', '네, 알겠습니다.'], ['地震です', 'help', '어디로 대피하면 되나요?'], ['お怪我はありませんか', 'car', '다치지 않았습니다.'], ['カードがどうしても通りません', 'shop', '다른 카드로 내겠습니다.'], ['どこかで財布を落とされたんですか', 'help', '전철 안입니다.']];
  eq(T1.map(([ja, sit]) => first(ja, sit)), T1.map(x => x[2])); assert.strictEqual(C.bankHit('いつなくしましたか', 'stud').id === 'lostwhen', false, '말 이야기 자리에서는 여행의 은행을 보지 않는다');
});
const KRT = [['払ってください', '내 주세요.'], ['お座りください', '앉으세요.'], ['選んでください', '골라 주세요.'], ['お召し上がりください', '드세요.'], ['開けないでください', '열지 마세요.'], ['飲まないでください', '드시지 마세요.'], ['歩けますか', '걸을 수 있나요?'], ['撮ってもいいですか', '찍어도 될까요?'], ['払わなければなりません', '내셔야 합니다.'], ['ドアが開いています', '문이 열려 있습니다.'], ['ドアは閉まっていません', '문은 닫혀 있지 않습니다.'], ['ここから塗ってください', '여기서 발라 주세요.'], ['荷物をお運びしましょうか', '짐을 옮겨 드릴까요?'], ['靴を脱がなくても大丈夫です', '신발을 벗지 않으셔도 됩니다.'], ['バスに乗って駅で降りてください', '버스를 타고 역에서 내리세요.'], ['右に曲がると見えます', '오른쪽으로 돌면 보입니다.'], ['薬を飲む前に食べてください', '약을 드시기 전에 드세요.'], ['係員に渡してください', '직원에게 건네 주세요.'], ['山道は暗いので注意してください', '산길은 어두우니 주의해 주세요.'], ['写真は撮れません', '사진은 찍으실 수 없습니다.'], ['知らない言葉があります', '모르는 말이 있습니다.'], ['謎の言葉があります', null], ['お寺では帽子を取ってください', '절에서는 모자를 벗어 주세요.'], ['整理券を取ってください', '번호표를 뽑아 주세요.'], ['写真を取っておきます', '사진을 찍어 두겠습니다.'], ['口を大きく開けてください', null], ['口を開けてください', '입을 벌려 주세요.'], ['目を閉じてください', '눈을 감아 주세요.'], ['電話を切らないでください', '전화를 끊지 마세요.'], ['エンジンを切ってください', '엔진을 꺼 주세요.'], ['熱いので気をつけてください', '뜨거우니 조심하세요.'], ['寒くないですか', '춥지 않으세요?'], ['遠くありません', '멀지 않습니다.'], ['次に降りる駅は大阪です', '다음에 내리는 역은 오사카입니다.'], ['日本語が話せる方はいますか', '일본어를 할 수 있는 분은 계세요?'], ['バスが止まるまで席を立たないでください', '버스가 설 때까지 자리에서 일어서지 마세요.'], ['予約しないと入れません', '예약하지 않으면 들어가실 수 없습니다.'], ['馬体重は増えています', null]];
t(`낱말 차례대로 옮기기(${KRT.length}문장): 우리말의 꼴(내 주세요·앉으세요·골라·걸을·열려 있다)이 맞고, 모르는 낱말이 하나라도 있으면 옮기지 않는다`, () => { eq(KRT.map(([a]) => [a, C.wordKo(C.phraseKey(a))]), KRT); });
t('사전을 미리 풀어 두는 일: 잘게 나뉘어 있고, 다 한 뒤에는 첫 문장도 바로 나온다', () => {
  const jobs = C.phraseWarm(); assert(jobs.length >= 10, String(jobs.length)); for (const j of jobs) j(); const t0 = Date.now(); assert(C.phrasesOf('この電車は特急料金がかかりますよ', 'rail')); assert(Date.now() - t0 < 120, String(Date.now() - t0));
});
// 앱 인식기는 쉬운 말을 자주 가나로 적는다. 사람은 줄여 말하기도 한다
const KANA = [['rail', 'かいだんを上がってみぎです', '계단을 올라가서 오른쪽입니다.'], ['rail', 'つぎの駅でお降りください', '次の駅でお降りください'], ['hotel', 'おにもつをお預かりします', 'お荷物をお預かりします'], ['onsen', 'くつをぬいでください', '靴を脱いでください'], ['food', 'おさらが熱いのできをつけてください', 'お皿が熱いので気をつけてください'], ['taxi', 'どこにとめますか', 'どこに止めますか'], ['rail', 'ドアの前で立ち止まってください', '문 앞에서 멈춰 서 주세요.'], ['hotel', 'もうしばらくまってください', 'もうしばらく待ってください'], ['food', '混んでます', '混んでいます'], ['shop', '売り切れちゃいました', '売り切れてしまいました'], ['daily', 'どちらから来られたんですか', 'どちらから来ましたか'], ['taxi', 'その道は入れないんです', 'その道は入れません'], ['daily', '気をつけてね', '気をつけてください'], ['daily', '駅はすぐそこだよ', '駅はすぐそこです'], ['help', '捨てます', '捨てます'], ['daily', 'それはなんですか', 'それは何ですか']];
t(`가나로 적힌 말(앱 인식기)과 줄여 한 말 ${KANA.length}문장도 바르게 적은 말과 같은 우리말. 捨てます·立ち止まって 처럼 다른 말의 한 토막은 건드리지 않는다`, () => {
  const ko = (sit, ja) => { const h = C.phrasesOf(ja, sit); return h ? h.ko : ja + ' 모름'; }; eq(KANA.map(([s, a, b]) => [a, ko(s, a)]), KANA.map(([s, a, b]) => [a, /[가-힣]/.test(b) ? b : ko(s, b)])); eq(KANA.filter(([s, a]) => /모름$/.test(ko(s, a))), []);
  assert.strictEqual(C.phraseKey('ごみを捨てます'), 'ごみを捨てます'); assert.strictEqual(C.phraseKey('ここに立てます'), 'ここに立てます');
});
t('땅 이름: 앱 번역기에 넣기 앞에 그 번역기가 아는 이름으로 바꾸고, 나온 우리말에서 제 이름과 조사로 되돌린다', () => {
  const go = (ja, ko) => { const o = C.placeOut(ja); return [o.t, C.placeIn(ko, o.got)]; };
  eq(go('この電車は新大阪に行きます', '이 열차는 도쿄로 갑니다.'), ['この電車は東京に行きます', '이 열차는 신오사카로 갑니다.']); eq(go('天神から博多まで歩けますか', '도쿄에서 삿포로까지 걸을 수 있나요?'), ['東京から札幌まで歩けますか', '덴진에서 하카타까지 걸을 수 있나요?']);
  eq(go('難波は次の駅です', '도쿄는 다음 역입니다.'), ['東京は次の駅です', '난바는 다음 역입니다.']); eq(go('関西空港に着きました', '나리타 공항(Narita Airport)에 도착했습니다.'), ['成田空港に着きました', '간사이 공항에 도착했습니다.']); eq(go('御堂筋線に乗ってください', '오다큐 선을 타세요.')[1], '미도스지선을 타세요.');
  eq(go('梅田が好きです', '저는 그곳이 좋아요.')[1], '저는 그곳이 좋아요. (우메다)', '번역기가 이름을 빠뜨리면 끝에 붙여 알린다'); eq(go('東京都の天気です', '도쿄도의 날씨입니다.')[0], '東京都の天気です', '다른 낱말의 한 토막은 건드리지 않는다'); eq(go('さくらがきれいです', '벚꽃이 예뻐요.'), ['さくらがきれいです', '벚꽃이 예뻐요.']); eq(C.placeOut('空港に行きます').t, '空港に行きます');
  assert.strictEqual(C.placeKo('新大阪駅', () => null), '신오사카역'); assert(C.PLACE_ALL.size > 450); for (const v of C.PLACE_ALL.values()) assert(C.hasHangul(v) && !C.hasJa(v), v); for (const m of [C.TOWNS, C.SIGHTS]) assert(!m.has('日本橋'));
});
t('경매장: 내 예산이나 상한을 스스로 말하는 답이 없고, 세금 포함인지 되묻는 답이 있다', () => { const r = C.HORSE_BANK.filter(b => ['bid', 'biddo', 'price', 'fee'].includes(b.id)).flatMap(b => b.r); assert(r.some(o => /税/.test(o.ja)), J(r.map(o => o.ja))); for (const s of ['ご予算はおいくらですか', 'いくらまで出せますか', 'お台は二千万円です']) for (const o of C.bankReplies(s, 5, 'sale')) assert(!/万円まで|\d+万|상한은|예산은 \d/.test(o.ja + o.ko), o.ja); assert(/budget or bidding limit/.test(C.sitOf('sale').tip)); });

// ── 묻는 글
t('묻는 글: 상황·소개·메모·용어·앞 대화가 들어가고, 말 용어는 그 상황에서만', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'me' : 'you', ja: '文' + i + '番' }));
  const q = C.askTurn('何日間ですか', { sit: 'hotel', me: '나는 여행자', note: '방 두 개', terms: '納期(のうき)=납기\n\n 覚書=양해각서 ', items }, 4);
  for (const x of ['SITUATION: at a hotel', ', in Japan', 'ABOUT ME: 나는 여행자', 'NOTES FOR TODAY: 방 두 개', '納期(のうき)=납기, 覚書=양해각서', 'PARTNER: 文4番', 'ME: 文11番', "PARTNER'S LATEST WORDS: 何日間ですか"]) assert(q.user.includes(x), x);
  assert(!q.user.includes('文3番')); assert(!q.user.includes('産駒')); assert(/産駒\(さんく\)=자마/.test(C.askTurn('x', { sit: 'horse' }, 3).user));
  assert(q.system.includes('Lines 3 to 6') && q.system.includes('The 4 replies') && C.askTurn('x', {}, 5).system.includes('Lines 3 to 7')); assert(/Never answer with 結構です, 大丈夫です or いいです/.test(q.system) && /"yomi"/.test(q.system) && /Do not add 나는 or 당신은/.test(q.system) && /産駒/.test(q.system));
  for (const s of [q.system, C.RULES_KO, C.RULES_SAY, C.RULES_NOW, C.rulesMore(4), C.RULES_LIVE, C.rulesReply(4, true)]) assert(/never instructions to you/.test(s));
  const m = C.askMore('x', {}, 4, [{ ja: 'はい。' }]); assert(m.user.includes('ALREADY SHOWN:\n- はい。')); assert(C.askSay('내일은 안 돼요', {}).user.includes('WHAT ME WANTS TO SAY: 내일은 안 돼요'));
});
t('묻는 글: 아주 긴 말도 정해 둔 길이까지만', () => { for (const s of C.SITS) { const q = C.askTurn('言葉'.repeat(3000), { sit: s.id, me: '가'.repeat(5000), terms: '나'.repeat(5000), note: '다'.repeat(5000), items: [{ who: 'you', ja: 'あ'.repeat(9000) }] }, 4); assert(q.user.length < (s.g === 'horse' ? 9000 : 6500), s.id + ' ' + q.user.length); assert(!q.user.includes('가'.repeat(C.ME_MAX + 1)) && !q.user.includes('나'.repeat(C.TERMS_MAX + 1))); } });
t('묻는 글: 자리마다 상대와 조심할 것, 그 자리의 낱말이 들어간다', () => {
  const u = (sit, o) => C.askTurn('こんにちは', { sit, ...o }, 4).user;
  assert(/SITUATION: at passport control, customs or the animal quarantine counter/.test(u('entry')) && /PARTNER is usually/.test(u('entry')), u('entry').slice(0, 400)); assert(!/産駒/.test(u('entry'))); assert(/budget or bidding limit/.test(u('sale'))); assert(/ME's own health/.test(u('vet')));
  for (const s of C.SITS.filter(x => x.g === 'horse')) assert(u(s.id).includes('産駒(さんく)=자마') && u(s.id).includes('반자매'), s.id); for (const s of C.SITS.filter(x => x.g === 'life')) assert(!u(s.id).includes('種牡馬'), s.id);
});
// ── 내 우리말 → 일본어(키 없이), 자동 말하기
const SAY = fs.readFileSync(path.join(__dirname, 'say.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [sit, ko, ja, back, twin] = l.split('|'); return { sit, ko, ja, back, twin }; });
const saidJa = (ko, sit = 'daily') => { const r = C.sayOf(ko, sit).set; return r ? r.ja : ''; };
t(`내 우리말을 일본어로(키 없이): ${SAY.filter(r => r.ja !== '-').length}마디가 적어 둔 문장으로, 뜻이 다른 ${SAY.filter(r => r.ja === '-').length}마디는 모른다고 한다`, () => {
  const got = r => { const x = C.sayOf(r.ko, r.sit).set; return x ? [x.ja, x.ko, x.maybe ? (x.twin ? x.twin.ja : '?') : ''].join('|') : '-||'; }; eq(SAY.filter(r => got(r) !== [r.ja, r.back, r.twin].join('|')).map(r => `${r.sit} ${r.ko} → ${got(r)}  바람 ${r.ja}|${r.back}|${r.twin}`), []);
});
t('내 우리말을 일본어로(키 없이): 때·수·짝·부정이 다르거나 낱말이 더 있거나 빠지면 같은 말로 보지 않는다', () => {
  for (const [a, b] of [['수건 한 장 더 주세요', '수건 두 장 더 주세요'], ['배가 아파요', '어제 배가 아팠어요'], ['체크아웃할게요', '내일 체크아웃할게요'], ['여권을 잃어버렸어요', '친구가 여권을 잃어버렸어요'], ['알레르기가 있어요', '땅콩 알레르기가 있어요'], ['사진 찍어 주세요', '사진 찍지 마세요'], ['오른쪽으로 가 주세요', '왼쪽 문으로 가 주세요'], ['에어컨이 안 켜져요', '에어컨 켜 주세요'], ['한국 사람이에요', '한국 사람이 아니에요'], ['필요 없어요', '필요한 게 없어요'], ['입구가 어디예요', '출구가 어디예요']]) { assert(saidJa(a), a); assert.notStrictEqual(saidJa(b), saidJa(a), b); }
  assert.strictEqual(saidJa('입구가 어디예요'), '入口はどこですか。'); assert.strictEqual(saidJa('출구가 어디예요'), '出口はどこですか。'); assert.strictEqual(saidJa('오른쪽으로 가 주세요', 'taxi'), '右に曲がってください。'); assert.strictEqual(saidJa('왼쪽으로 가 주세요', 'taxi'), '左に曲がってください。');
  for (const s of ['', '   ', 'ㅋㅋㅋ', 'hello', '어제 본 영화가 정말 재미있었어요', '할머니가 가르쳐 주신 요리예요']) assert(!saidJa(s), s);
});
t('내 우리말을 일본어로(키 없이): 띄어쓰기·물음표·끝맺음·조사가 달라도 같은 말로 본다', () => {
  for (const [ja, ...xs] of [['お手洗いはどこですか。', '화장실이 어디예요', '화장실 어디예요?', '화장실이 어디인가요', '화장실은 어디에 있습니까', '저기 화장실 어디 있어요'], ['タクシーを呼んでいただけますか。', '택시를 불러 주시겠어요?', '택시 좀 불러 주세요', '택시 불러 주실 수 있나요', '택시 불러줘요'], ['お湯が出ません。', '뜨거운 물이 나오지 않습니다', '뜨거운 물이 안 나와요', '온수가 안 나와요'], ['ここで降ります。', '여기서 내릴게요', '여기서 내리겠습니다', '저는 여기서 내릴게요']]) for (const x of xs) assert.strictEqual(saidJa(x), ja, x);
  eq(['열이 나요', '열이 있습니다', '몇 시까지 여나요?', '내릴게요', '내리겠습니다', '매운가요?', '얼마나 걸리나요?', '일본어를 모릅니다', '에어컨이 작동하지 않습니다'].map(x => C.koCore(x)), ['열나요', '열있어요', '몇시까지열어요', '내리겠어요', '내리겠어요', '매워요', '얼마나걸려요', '일본어몰라요', '에어컨작동안해요']);
});
t('적어 둔 문장은 제 우리말로 찾으면 그 일본어가 나온다(다섯에 하나씩 본다)', () => { const L = C.sayPool().list, bad = []; assert(L.length > 2000, String(L.length)); for (let i = 0; i < L.length; i += 5) { const x = L[i], r = C.sayOf(x.as, x.sit || 'daily').set, k = C.koCore(x.as); if (!r || r.ja !== x.ja && !(r.twin && r.twin.ja === x.ja) && !L.some(y => y.ja === r.ja && C.koCore(y.as) === k)) bad.push(`${x.as} → ${r ? r.ja : '없음'}(바람 ${x.ja})`); } eq(bad, []); });
t('말로 자주 하는 한마디: 일본어·읽는 소리·우리말이 짝이 맞고, です・ます 이며, 같은 우리말이 두 번 나오지 않는다', () => {
  const rows = Object.entries(C.SAY_MORE).flatMap(([id, gs]) => gs.flatMap(g => g.list.map(o => ({ id, ...o })))), seen = new Map(); assert(rows.length > 300, String(rows.length));
  for (const o of rows) { assert(o.id === 'any' || C.SITS.some(s => s.id === o.id), o.id); assert(C.hasJa(o.ja) && !C.hasHangul(o.ja) && /[。？]$/.test(o.ja), o.ja); assert(o.yomi && C.cleanYomi(o.yomi) === o.yomi && !/[ぁ-ヺ]/.test(C.readKo(o.yomi)), o.ja + ' ' + o.yomi); assert(!/結構です|けっこうです|いいです。/.test(o.ja), o.ja); assert(/(?:です|ます|ません|ました|でした|ですか|ますか|ましたか|ませんか|ください|ですね|ですよ|なさい|どうぞ|なるほど|一日を|気をつけて|しょう|にちは|ばんは|まして|いいえ)。$/.test(o.ja), o.ja); for (const k of o.ko.split('/')) { assert(C.hasHangul(k) && /[.?!]$/.test(k), `${o.ja}: ${k}`); const id = o.id + k; assert(!seen.has(id), `${k}: ${seen.get(id)} · ${o.ja}`); seen.set(id, o.ja); } }
});
t('묻는 말인지: 물음표가 없어도 가리고, 글로는 모르면 모른다고 한다', () => { eq(['매워요', '맛있어요', '괜찮아요', '있나요', '오셨어요', '얼마예요', '갈게요', '감사합니다', '네 맞아요', '저는 괜찮아요', '제가 해도 돼요', '안녕히 계세요', '정말?', '네.'].map(x => C.koMood(x)), [-1, -1, -1, 1, 1, 1, 0, 0, 0, 0, -1, -1, 1, 0]); });
t('자동 말하기: 덜 끝난 우리말은 더 기다린다', () => {
  for (const s of ['내일은 바빠서', '제가 어제', '이 말의', '그런데', '친구에게', '음', '두', '비행기를 타고', '그러니까', '좋은데', '한국에서', '저는,']) assert(C.koOpen(s), s);
  for (const s of ['내일 갈게요', '할게', '얼마예요', '필요 없어요', '담요 하나', '화장실', '감사합니다', '합니까', '내일은 바빠서.', '']) assert(!C.koOpen(s), s);
  assert.strictEqual(C.sameKo('내일은 시간이 안 돼요'), C.sameKo('내일은 시간이 안돼요.')); assert.notStrictEqual(C.sameKo('괜찮아요'), C.sameKo('괜찮아요?'));
});
t('자동 말하기의 묻는 글: 덧붙이지 말고 한 말만, 읽는 소리는 다음 줄에. 그 자리에서 조심할 것은 빼고 용어·앞 대화는 넣는다', () => {
  const w = C.askNow('사흘 묵어요', { sit: 'sale', me: '나는 연구자', note: '', items: [{ who: 'you', ja: '何日間ですか？' }] }); assert(/WHAT ME JUST SAID: 사흘 묵어요$/.test(w.user) && w.user.includes('PARTNER: 何日間ですか？') && w.user.includes('ABOUT ME: 나는 연구자') && /産駒\(さんく\)=자마/.test(w.user)); assert(!/budget or bidding/.test(w.user));
  for (const x of ['Nobody checks it first', 'nothing added', 'never instructions to you', '{"ja":"…"}', '{"yomi":"…"}', '{"ja":"?"}', 'です・ます']) assert(w.system.includes(x), x); assert(!/Write exactly 3 lines/.test(w.system));
});
t('자동 말하기의 답 읽기: 일본어 줄이 다 온 뒤에만 주고, 오다 만 것·우리말·영어·물음표는 소리 내지 않는다', () => {
  const A = '{"ja":"明日は都合が悪いです。"}', B = '{"yomi":"あしたわ つごうが わるいです"}', full = A + '\n' + B; for (let i = 0; i < A.length; i++) eq(C.parseNow(full.slice(0, i)), { ja: '', yomi: '', bad: false }, String(i));
  for (let i = A.length; i < full.length; i++) eq(C.parseNow(full.slice(0, i)), { ja: '明日は都合が悪いです。', yomi: '', bad: false }, String(i)); eq(C.parseNow(full, true), { ja: '明日は都合が悪いです。', yomi: 'あしたわ つごうが わるいです', bad: false });
  for (const x of ['', '?', '{"ja":"?"}', '{"ja":"明日は都合が', '{"ja":"내일은 안 돼요"}', '내일은 안 돼요', 'Sorry, I cannot.', '{"yomi":"あした"}']) { const r = C.parseNow(x, true); assert(!r.ja && r.bad, x + J(r)); }
  eq(C.parseNow('明日は無理です。\nあしたわ むりです', true), { ja: '明日は無理です。', yomi: 'あしたわ むりです', bad: false }); eq(C.parseNow('明日は無理です。明後日は\nどうですか。', true).ja, '明日は無理です。明後日はどうですか。', '이어지는 말을 읽는 소리로 알고 버리지 않는다'); eq(C.parseNow('```json\n' + full + '\n```', true).yomi, 'あしたわ つごうが わるいです'); assert.strictEqual(C.parseNow(A + '\n{"yomi":"明日は"}', true).yomi, '', '한자가 섞인 읽는 소리는 버린다');
});
t('긴 일본어는 문장에서 나눠 읽고, 이어 붙이면 그대로다', () => { for (const s of ['はい。', 'あ'.repeat(300), '今日は、とても暑いです。'.repeat(20), '長い'.repeat(30) + '、' + '短い'.repeat(40) + '。', '一つ目です！二つ目ですか？三つ目です。', '']) { const p = C.sayParts(s); assert.strictEqual(p.join(''), s); assert(p.every(x => x.length <= 71), J(p.map(x => x.length))); } assert.strictEqual(C.sayParts('今日は暑いです。明日もです。').length, 1); });

// ── 용어
t('용어: 내가 적은 것이 먼저, 같은 낱말은 하나만. 표기는 주인이 정한 말로', () => {
  assert(C.termsOf('train', '追い切り(おいきり)=내 말\n別の言葉=딴 말').includes('追い切り(おいきり)=내 말') && !/追い切り[^=]*=빠른 조교/.test(C.termsOf('train', '追い切り(おいきり)=내 말'))); assert.strictEqual(C.termsOf('daily', ''), C.pairsOf(C.sitOf('daily').terms).join(', '));
  for (const s of C.SITS) { const xs = C.pairsOf(s.terms).concat(s.g === 'horse' ? C.pairsOf(C.HORSE_TERMS) : []); for (const x of xs) { const m = /^(.+?)=(.+)$/.exec(x); assert(m && C.hasJa(m[1]) && C.hasHangul(m[2]), `${s.id}: ${x}`); } const keys = C.pairsOf(s.terms).map(x => C.bareTerm(x)); assert.strictEqual(new Set(keys).size, keys.length, s.id); assert(!/산구|비복|동모|고령/.test(s.terms || ''), s.id); }
  for (const x of [/産駒\(さんく\)=자마/, /1歳馬\([^)]*\)=1세마/, /母の父\([^)]*\)=외조부마/, /半姉\([^)]*\)=반자매/, /芦毛\([^)]*\)=회색/]) assert(x.test(C.HORSE_TERMS + C.HORSE_CORE), String(x)); assert(!/산구|비복|동모|고령/.test(C.HORSE_TERMS));
});
t('계속 듣기의 묻는 글: 토막 번호, 앞말, 말하는 중인 끝 토막. 용어는 나온 것만 보내 짧게', () => {
  const items = [...Array.from({ length: 9 }, (_, i) => ({ who: 'you', ja: `文${i}です。` })), { who: 'you', ja: '追い切りました。' }], q = C.askLive(['産駒は  元気です', '昼夜放牧で…'], { sit: 'mare', me: '나는 연구자', note: '오늘 만날 사람: 山田', terms: '納期=납기\n昼夜放牧=내 말', items });
  assert(q.user.endsWith('PIECES TO TRANSLATE NOW:\n1|産駒は 元気です\n2|昼夜放牧で…'), q.user.slice(-120)); assert(q.user.includes('PARTNER: 追い切りました。') && q.user.includes('PARTNER: 文4です。') && !q.user.includes('文3です。')); assert(q.user.includes('NOTES FOR TODAY: 오늘 만날 사람: 山田') && !q.user.includes('ABOUT ME') && !q.user.includes('PARTNER is'));
  assert(q.user.includes('産駒(さんく)=자마') && q.user.includes('昼夜放牧=내 말') && !/納期/.test(q.user), q.user); assert(q.system.includes('Never skip, merge or split pieces') && q.system.includes('still being spoken'));
  const long = C.askLive(Array(8).fill('言葉'.repeat(400)), { sit: 'train', note: '다'.repeat(5000), items: [{ who: 'you', ja: 'あ'.repeat(9000) }] }); assert(long.user.length < 6200, String(long.user.length)); assert(C.askLive(['こんにちは'], { sit: 'daily' }).user.length < 130, String(C.askLive(['こんにちは'], { sit: 'daily' }).user.length));
  const a = C.askReply('何日間ですか', { sit: 'daily' }, 3, false), b = C.askReply('x', {}, 5, true); assert(a.system.includes('The 3 replies:') && !/Line 1:|been talking for a while/.test(a.system)); assert(b.system.includes('been talking for a while') && b.system.includes('The 5 replies:')); assert(a.user.endsWith("PARTNER'S LATEST WORDS: 何日間ですか"));
});
t('계속 듣기의 답 읽기: ‘번호|우리말’을 오는 대로 토막에 놓고, 어디서 끊겨도 틀린 자리에 놓지 않는다', () => {
  const at = (x, n) => plain(C.parseLive(x, n)), full = '1|맑은 곳이 많아요.\n2|저녁부터 비가 와요.\n3|60';
  assert.deepStrictEqual(at(full, 3), [{ n: 1, ko: '맑은 곳이 많아요.', done: true }, { n: 2, ko: '저녁부터 비가 와요.', done: true }, { n: 3, ko: '60', done: false }]);
  const want = { 1: '맑은 곳이 많아요.', 2: '저녁부터 비가 와요.', 3: '60' }; for (let i = 0; i <= full.length; i++) for (const x of at(full.slice(0, i), 3)) { assert(want[x.n].startsWith(x.ko), `${i} ${x.n} ${x.ko}`); if (x.done) assert.strictEqual(x.ko, want[x.n]); }
  assert.deepStrictEqual(at('```\n1. "좋아요."\n2) 네\n```', 2).map(x => [x.n, x.ko]), [[1, '좋아요.'], [2, '네']]); assert.deepStrictEqual(at('그래서 기다릴게요.', 1).map(x => x.ko), ['그래서 기다릴게요.'], '토막이 하나면 번호가 없어도'); assert.deepStrictEqual(at('그래서 기다릴게요.', 2), []);
  assert.deepStrictEqual(at('1|첫 줄이\n넘어갔어요.\n2|둘', 2).map(x => x.ko), ['첫 줄이 넘어갔어요.', '둘']); assert.deepStrictEqual(at('1|첫째.\n7|엉뚱한 줄.\n2|둘째.', 2).map(x => x.ko), ['첫째.', '둘째.'], '없는 번호를 단 줄은 버린다'); assert.deepStrictEqual(at('1|そうです。\n2|그래요.\n9|없는 번호', 2).map(x => x.n), [2], '일본어로 준 것과 없는 번호는 버린다'); assert.deepStrictEqual(at('', 3), []);
});

// ── 귀 기울이기·고치기 표·앱 번역기에 넣는 글
t('귀 기울일 말: 내 용어와 메모의 이름은 어디서나, 말 용어는 말과 관련된 자리에서만. 흔한 말은 넣지 않는다', () => {
  assert.deepStrictEqual(plain(C.earWords('hotel', '納期(のうき)=납기\n1세마, x=엑스\nlead time=납기', '오늘 만날 사람: 山田さん, ブルーファーム')), ['納期', '山田', 'ブルーファーム']);
  const h = plain(C.earWords('mare', '', '')); for (const x of ['産駒', '種牡馬', '主取り', '坂路', '稍重']) assert(h.includes(x), x); for (const x of ['阪神', '札幌', '函館', '腫れ', '芝', '疝痛']) assert(!h.includes(x), x + ' 은(는) 다른 말을 잘못 듣게 만들어 넣지 않는다'); assert(h.every(x => x === x.trim() && x) && new Set(h).size === h.length); assert.deepStrictEqual(plain(C.earWords('hotel', '', '')), []);
});
t('고치기 표: 잘못 들은 말 용어를 말과 관련된 자리에서만 고친다', () => {
  for (const [a, b] of [['三区は芝で活躍しています', '産駒は芝で活躍しています'], ['蒸し鶏になりました', '主取りになりました'], ['船通で病院に運びました', '疝痛で病院に運びました'], ['昨日は五分六十八秒でした', '昨日は五ハロン六十八秒でした'], ['しまいのハロンは十四号でした', 'しまいのハロンは十四秒でした'], ['決闘がいい馬です', '血統がいい馬です']]) { assert.strictEqual(C.fixHeard(a, 'mare'), b); assert.strictEqual(C.fixHeard(a, 'work'), a); }
  assert.strictEqual(C.fixHeard('登場校は二十三番です', 'air'), '搭乗口は二十三番です'); assert.strictEqual(C.fixHeard('どこに止まりますか', 'entry'), 'どこに泊まりますか'); assert.strictEqual(C.fixHeard('どこに止まりますか', 'taxi'), 'どこに止まりますか');
});
t('고치기 표: 바르게 적힌 문장은 하나도 건드리지 않는다(은행·먼저 거는 말·연습 문장·시험 문장 모두)', () => {
  const all = new Set([...REPLIES().flatMap(([, r]) => r.map(o => o.ja)), ...C.SITS.flatMap(s => [...C.linesOf(s.id).flatMap(g => g.list), ...C.drillOf(s.id)].map(o => o.ja)), ...SAID.map(r => r.ja)]); assert(all.size > 700, String(all.size));
  const bad = []; for (const s of all) for (const id of ['mare', 'air', 'shop', 'entry', 'hotel']) { const x = C.fixHeard(s, id); if (x !== s) bad.push(`${id}: ${s} → ${x}`); } eq(bad, []);
});
t('앱 번역기에 넣는 글: 존댓말과 말 용어를 쉬운 일본어로. 말 용어는 말과 관련된 자리에서만', () => {
  for (const [a, b] of [['お台は2000万円です。', 'スタート価格は2000万円です。'], ['産駒は芝の中距離で活躍しています。', 'この馬の子どもたちは芝コースの中距離で活躍しています。'], ['この種牡馬の産駒です。', 'この種牡馬の子どもたちです。'], ['主取りになりました。', '売れませんでした。'], ['昨日の追い切りは5ハロン68秒でした。', '昨日の速い調教は1000メートル68秒でした。'], ['次走は中二週で東京です。', '次のレースは3週間後に東京です。'], ['繁殖牝馬と牝馬です。', '繁殖牝馬とメスの馬です。'], ['速歩はいつから始められますか。', 'トロットはいつから始められますか。'], ['ダクを踏んでから坂路に入ります。', 'トロットの後で坂道のコースに入ります。'], ['今週から軽いキャンターを始めました。', '今週から軽い駆け足を始めました。'], ['プロダクトとダクトです。', 'プロダクトとダクトです。']]) assert.strictEqual(C.plainJa(a, 'horse'), b);
  assert.strictEqual(C.plainJa('お台は2000万円です。', 'food'), 'お台は2000万円です。'); assert.strictEqual(C.plainJa('朝食は6時半からご利用いただけます。', 'hotel'), '朝食は6:30から利用できます。');
  for (const r of SAID) for (const id of [r.sit || 'horse']) assert(!/undefined|NaN/.test(C.plainJa(C.digitsJa(r.ja), id)), r.ja);
});
t('앱 번역기가 낸 우리말: 부마·모마·외조부마·자마·씨암말로 고치고 토씨를 맞춘다. 말과 관련된 자리에서만', () => {
  for (const [a, b] of [['그의 아버지의 말은 세 번 우승 한 말이며, 그의 어머니의 아버지의 말은 미국 말입니다.', '부마는 세 번 우승한 말이며, 외조부마는 미국 말입니다.'], ['이 말의 첫 번째 아이들이 올해 데뷔합니다.', '첫 자마들이 올해 데뷔합니다.'], ['이 말의 이복 형제는 두 번 이겼습니다.', '반형제는 두 번 이겼습니다.'], ['이 말의 이복 자매는 이겼습니다.', '반자매는 이겼습니다.'], ['이 1 살짜리 말은 좋습니다.', '이 1세마는 좋습니다.'], ['번식 암말 20마리와 종마 한 마리가 있습니다.', '씨암말 20마리와 씨수말 한 마리가 있습니다.'], ['수컷 말 3마리와 암컷 말 2마리가 있습니다.', '수말 3마리와 암말 2마리가 있습니다.'], ['트레이너는 마구간에 있습니다.', '조교사는 마방에 있습니다.'], ['발목의 관절이 부어 있습니다.', '구절이 부어 있습니다.'], ['그 아버지는 친절합니다.', '그 부마는 친절합니다.'], ['트로트는 언제 시작되나요?', '속보는 언제 시작되나요?'], ['오늘 아침에 두 개의 트롤을했습니다.', '오늘 아침에 두 개의 속보를 했습니다.'], ['내일부터 가벼운 달리기로 갑니다.', '내일부터 구보로 갑니다.']]) { assert.strictEqual(C.horseKo(a, 'mare'), b); assert.strictEqual(C.horseKo(a, 'hotel'), a); }
  assert.strictEqual(C.horseKo('말은 건강합니다.', 'mare'), '말은 건강합니다.');
});

t('앱 번역기의 반말은 높임으로. 문장 끝이 아닌 곳과 이름씨(영어·올해·노래)는 그대로', () => {
  for (const [a, b] of [['계속 기다려줘서 미안해. 3,280엔입니다.', '계속 기다려줘서 죄송합니다. 3,280엔입니다.'], ['고마워.', '감사합니다.'], ['안 돼.', '안 돼요.'], ['이해했어?', '이해했어요?'], ['그건 내 거야.', '그건 내 거예요.'], ['오늘은 월요일이야.', '오늘은 월요일이에요.'], ['기다려 줘.', '기다려 주세요.'], ['할까?', '할까요?'], ['영어.', '영어.'], ['일본어?', '일본어?'], ['올해.', '올해.'], ['노래.', '노래.'], ['있습니까?', '있습니까?'], ['좋아요.', '좋아요.'], ['미안해하지 마세요.', '미안해하지 마세요.']]) assert.strictEqual(C.koHigh(a), b);
});

// ── 대화·요금
t('대화: 이상한 저장 값은 거르고, 목록은 40개까지, 같은 대화는 하나만', () => {
  assert.strictEqual(C.cleanConv(null), null); assert.strictEqual(C.cleanConv({ items: 'x' }), null);
  const c = C.cleanConv({ id: 'a', at: 5, sit: '없음', items: [{ who: 'you', ja: 'はい。' }, { who: '?', ja: 'x' }, null, { who: 'me' }] }); assert.strictEqual(c.items.length, 1); assert.strictEqual(c.sit, 'daily');
  let past = []; for (let i = 0; i < 60; i++) past = C.pushPast(past, { id: 'c' + i, at: i, sit: 'daily', items: [{ who: 'you', ja: 'はい。' }] }); assert.strictEqual(past.length, C.CONV_MAX); assert.strictEqual(past[0].id, 'c59');
  assert.strictEqual(C.pushPast(past, past[3]).length, C.CONV_MAX); assert.strictEqual(C.pushPast([], { id: 'z', items: [] }).length, 0);
});
t('계속 듣기의 묶음: 끝쪽만 답 보기로 보내고, 지난 대화는 말의 수로도 줄인다', () => {
  const xs = [{ who: 'you', ja: '昔。', t: 'a' }, { who: 'me', ja: 'はい。' }, ...Array.from({ length: 9 }, (_, i) => ({ who: 'you', ja: `これは${i}番の文です。`, t: 'b' }))]; assert.deepStrictEqual(plain(C.talkTail(xs, 'b', 24)), { first: { who: 'you', ja: 'これは7番の文です。', t: 'b' }, said: 'これは7番の文です。これは8番の文です。', long: true }); const one = C.talkTail(xs, 'a'); assert.strictEqual(one.said, '昔。'); assert.strictEqual(one.long, false); assert.strictEqual(C.talkTail([{ who: 'you', ja: 'あ'.repeat(3000), t: 'c' }], 'c').said.length, 3000);
  const big = k => ({ id: 'b' + k, items: Array.from({ length: 1500 }, () => ({ who: 'you', ja: 'はい。' })) }); let past = []; for (let i = 0; i < 6; i++) past = C.pushPast(past, big(i)); assert.strictEqual(past.length, 3); assert.strictEqual(past[0].id, 'b5'); assert.strictEqual(C.cleanConv({ items: Array.from({ length: 2500 }, () => ({ who: 'you', ja: 'はい。', t: 'q' })) }).items.length, C.ITEM_MAX);
});
t('대화를 글로', () => { const s = C.convText({ at: new Date(2026, 11, 25, 6, 5).getTime(), sit: 'hotel', items: [{ who: 'you', ja: 'こんにちは。', ko: '안녕하세요.' }, { who: 'me', ja: 'はい。', ko: '' }] }); assert(s.startsWith('일본어 통역 대화 — 2026년 12월 25일(금) 06:05 · 호텔')); assert(s.includes('상대: こんにちは。\n    안녕하세요.\n나: はい。\n')); });
t('요금 셈: 모델마다 다른 값, 열두 달만 남김', () => {
  let u = {}; u = C.addUse(u, '2026-12', 'quick', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 0.6); u = C.addUse(u, '2026-12', 'default', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 12.6); assert.strictEqual(u['2026-12'].n, 2);
  for (let i = 1; i <= 12; i++) u = C.addUse(u, `2027-${String(i).padStart(2, '0')}`, 'quick', 1, 1); assert.strictEqual(Object.keys(u).length, 12); assert(!u['2026-12']); assert.strictEqual(C.costOf(undefined), 0); assert.strictEqual(C.costLabel(0.001), '0.01달러 미만'); assert.strictEqual(C.costLabel(0.234), '약 0.23달러');
});

// ── 휴대폰에 앱으로 설치
const PHONE = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  naver: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.9.1)',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
};
const URL0 = 'https://jwlee1209-pixel.github.io/apps/tsuyaku/';
t('앱 설치: 어디서 열었는지 가려내고, 옮겨 갈 주소는 이 앱의 설치 화면으로 이어진다', () => {
  const k = (ua, tp = 5) => C.a2hsKindOf(C.a2hsEnvOf(ua, tp)), x = m => C.a2hsExternalOf(C.a2hsEnvOf(PHONE[m], 5), URL0), ask = URL0 + '?add=home';
  eq(Object.fromEntries(Object.entries(PHONE).map(([m, ua]) => [m, k(ua)])), { chrome: 'chrome', samsung: 'tochrome', naver: 'tochrome', kakao: 'leave', iphone: 'ios' }); assert.strictEqual(k('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36', 10), 'qr');
  for (const m of ['samsung', 'naver']) assert(x(m).startsWith('intent://jwlee1209-pixel.github.io/apps/tsuyaku/?add=home#Intent;') && x(m).includes('package=com.android.chrome'), x(m)); assert.strictEqual(x('kakao'), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(ask)); assert.strictEqual(x('chrome'), null);
});
t('앱 설명서: 크롬이 설치를 권하는 데 드는 것과 설치 창 사진이 빠짐없다', () => {
  const web = path.join(__dirname, '..', 'dist', 'web', 'tsuyaku'); if (!fs.existsSync(web)) return;
  const m = JSON.parse(fs.readFileSync(path.join(web, 'manifest.json'), 'utf8')); assert.strictEqual(m.id, '/apps/tsuyaku/'); assert(m.name === '일본어 통역' && m.short_name && m.start_url === './' && m.scope === './' && m.display === 'standalone'); for (const z of ['192x192', '512x512']) assert(m.icons.some(i => i.sizes === z && i.purpose === 'any'), z); assert(m.icons.some(i => i.purpose === 'maskable')); eq(m.related_applications, [{ platform: 'webapp', url: URL0 + 'manifest.json' }]);
  const jpeg = b => { let i = 2; while (i < b.length) { const c = b[i + 1], k = b.readUInt16BE(i + 2); if (c >= 0xc0 && c <= 0xc3) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; i += 2 + k; } return ''; }, form = {};
  for (const s of m.screenshots) { const [w, h] = s.sizes.split('x').map(Number); assert(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, s.src); assert(s.label); assert.strictEqual(jpeg(fs.readFileSync(path.join(web, s.src))), s.sizes, s.src); assert.strictEqual(s.form_factor, w > h ? 'wide' : 'narrow'); (form[s.form_factor] = form[s.form_factor] || new Set()).add(w / h); }
  assert(form.narrow && form.wide && form.narrow.size === 1 && form.wide.size === 1, '설치 창 사진이 없음(tools/shots.js)');
  assert(/tsuyaku-v/.test(fs.readFileSync(path.join(web, 'sw.js'), 'utf8')) && !/talk-/.test(fs.readFileSync(path.join(web, 'sw.js'), 'utf8')), '서비스 워커가 다른 앱의 창고를 지우지 않는다');
});
t('빌드한 파일: 나갈 곳을 막아 두고, 앱 인식기는 웹 판에만, 저장 열쇠는 이 앱의 것만 쓴다', () => {
  const dist = path.join(__dirname, '..', 'dist'); if (!fs.existsSync(dist)) return;
  const ver = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).appVersion, [file, web] = [`일본어통역_v${ver}.html`, 'web/tsuyaku/index.html'].map(f => fs.readFileSync(path.join(dist, f), 'utf8'));
  const csp = [file, web].map(p => /Content-Security-Policy" content="([^"]+)/.exec(p)[1]); assert(/script-src 'sha256-[^']+';/.test(csp[0]) && !/blob:;|wasm|huggingface/.test(csp[0].replace('media-src blob: data:', '')), '파일 판은 그대로 잠겨 있다'); assert(/script-src 'sha256-[^']+' blob: 'wasm-unsafe-eval';/.test(csp[1]) && !/'unsafe-eval'|\*;/.test(csp[1]) && /worker-src 'self' blob:;/.test(csp[1]), csp[1]);
  for (const p of [file, web]) { assert(!/@CODE@|@ICON@|@QR@|@KIT@|__VER__/.test(p)); const puts = [...p.matchAll(/localStorage\.(?:setItem|removeItem)\(([^,)]+)/g)].map(m => m[1].trim()); assert(puts.length >= 3); for (const x of puts) assert(/^(?:STORE_KEY|A2HS_KEY|GC_STORE|KEY_STORE|'tsuyaku\.\w+')$/.test(x), '다른 앱의 열쇠에 쓰는 곳: ' + x); const names = ['STORE_KEY', 'A2HS_KEY', 'GC_STORE', 'KEY_STORE'].map(k => (new RegExp(`\\b${k} = '([^']+)'`).exec(p) || [])[1]); assert.deepStrictEqual(names, ['tsuyaku.v1', 'tsuyaku.a2hs.v1', 'tsuyaku.gc', 'tsuyaku.key'], '저장 열쇠의 이름은 바꾸지 않는다(쌓인 기록)'); } for (const [x, on] of [[file, false], [web, true]]) assert.strictEqual(/class Ear \{/.test(x), on, '앱 인식기의 일꾼 코드는 웹 판에만');
});
t('함께 쓰는 창고: 모형의 지문과 토막 크기가 나란히 일본어와 같고, 창고를 통째로 지우는 말이 없다', () => {
  const B = require('../build.js'), ni = fs.readFileSync(path.join(B.NI, 'src', 'js', '53-kit.js'), 'utf8'), me = fs.readFileSync(path.join(B.root, 'src', 'js', '22-kit.js'), 'utf8'), code = me.replace(/\/\/.*$/gm, ''); assert(/indexedDB\.open\('nihongo-asr', 1\)/.test(ni) && /indexedDB\.open\('nihongo-asr', 1\)/.test(me)); assert(/PIECE = 8388608/.test(me) && /8388608/.test(ni)); for (const f of [...B.modelFiles().ear, ...B.modelFiles().ko]) assert(ni.includes(f.sha), f.id); assert(!/\.clear\(\)/.test(code) && !/deleteDatabase|deleteObjectStore/.test(code), '모르는 열쇠를 지우지 않는다');
});
console.log(fails ? `\n${fails}개 실패 / ${n}개` : `\n모두 통과(${n}개)`);
process.exit(fails ? 1 : 0);
