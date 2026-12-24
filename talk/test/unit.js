// 핵심 코드 시험: node test/unit.js — 글 다듬기·답 읽기·들린 글 잇기·문장 은행·묻는 글·대화·요금·앱 설치
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('./load')({});
let fails = 0, n = 0;
const t = (name, fn) => { n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || e).split('\n').slice(0, 6).join(' | ')); } };
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);

t('영어 다듬기: 첫 글자·I·끝 부호', () => {
  for (const [a, b] of [['how long are you planning to stay', 'How long are you planning to stay?'], ['i think i can', 'I think I can.'], ["i'm fine", "I'm fine."], ['so what do you do', 'So what do you do?'], ['nice to meet you', 'Nice to meet you.'],
    ['  yes  ', 'Yes.'], ['Is it OK?', 'Is it OK?'], ['wait!', 'Wait!'], ['', ''], ['excuse me sir can i see your passport', 'Excuse me sir can I see your passport?'], ['this one right', 'This one right?']]) assert.strictEqual(C.cleanEn(a), b, a);
});
t('물음인지', () => {
  for (const s of ['do you have a reservation', 'and where are you from', 'okay so how many nights', "can't you come?", 'you know what i mean, right?']) assert(C.isQuestion(s), s);
  for (const s of ['i have a question', 'nice to meet you.', 'what a day.', 'please sit down']) assert(!C.isQuestion(s), s);
});
t('낱말 견주기: 대소문자·부호만 다르면 같은 말', () => {
  assert(!C.wordsDiffer('how are you', 'How are you?')); assert(!C.wordsDiffer("it's 3:30 p.m.", 'It’s 3:30 p.m.'));
  assert(C.wordsDiffer('meat at the farm', 'Meet at the farm.')); assert(C.wordsDiffer('$45,000', '$54,000'));
});
t('숫자 도드라지게: 글을 잃지 않고 숫자·금액·시각을 가려낸다', () => {
  const nums = s => C.numSegs(s).filter(x => x.n).map(x => x.t);
  for (const s of ['The reserve is $45,000, for 2 nights at 3:30 p.m.', '45,000달러인데 오후 3시 30분까지 2번에', '숫자가 없어요', '1', '']) assert.strictEqual(C.numSegs(s).map(x => x.t).join(''), s);
  eq(nums('The reserve is $45,000, for 2 nights at 3:30 p.m.'), ['$45,000', '2 nights', '3:30 p.m.']);
  eq(nums('45,000달러예요. 오후 3시 30분, 2박이요.'), ['45,000달러', '3시 30분', '2박']);
  eq(nums('숫자가 없어요'), []);
});

const J = o => JSON.stringify(o);
const FULL = [J({ ko: '예약하셨나요?' }), J({ en: 'Do you have a reservation?' }), J({ tag: '예약함', en: 'Yes, I have a reservation.', ko: '네, 예약했어요.' }), J({ tag: '안 함', en: "No, I don't.", ko: '아니요.' })].join('\n');
t('답 읽기: 줄마다 하나씩', () => { eq(C.parseTurn(FULL, 4), { ko: '예약하셨나요?', koDone: true, en: 'Do you have a reservation?', opts: [{ tag: '예약함', en: 'Yes, I have a reservation.', ko: '네, 예약했어요.' }, { tag: '안 함', en: "No, I don't.", ko: '아니요.' }] }); });
t('답 읽기: 오는 도중 아무 데서 끊겨도 틀린 글을 보여 주지 않고, 답 보기는 앞에서부터 늘기만 한다', () => {
  let last = [], ko = '';
  for (let i = 0; i <= FULL.length; i++) {
    const p = C.parseTurn(FULL.slice(0, i), 4);
    assert('예약하셨나요?'.startsWith(p.ko), p.ko); assert(p.ko.length >= ko.length); ko = p.ko;
    assert(p.opts.length >= last.length); eq(p.opts.slice(0, last.length), last); last = JSON.parse(JSON.stringify(p.opts));
    if (p.koDone) assert.strictEqual(p.ko, '예약하셨나요?');
  }
  assert.strictEqual(last.length, 2);
});
t('답 읽기: 배열·``` ·한 덩어리로 줘도, 군더더기가 붙어도', () => {
  const o = [{ ko: '네?' }, { en: 'Yes?' }, { tag: '네', en: 'Yes.', ko: '네.' }];
  for (const s of ['```json\n' + o.map(J).join('\n') + '\n```', J(o), J({ ko: '네?', en: 'Yes?', replies: [o[2]] }), 'Here you go:\n' + o.map(J).join('\n\n') + '\nDone.', o.map(x => JSON.stringify(x, null, 2)).join(',\n')]) {
    const p = C.parseTurn(s, 4); assert.strictEqual(p.ko, '네?', s); assert.strictEqual(p.en, 'Yes?'); eq(p.opts, [{ tag: '네', en: 'Yes.', ko: '네.' }]);
  }
});
t('답 읽기: 따옴표·중괄호가 든 문장', () => { const p = C.parseTurn([J({ ko: '그는 "좋아요}"라고 했어요.' }), J({ en: 'He said "fine}".' }), J({ tag: '네', en: 'I said "OK {sure}".', ko: '"네"라고 했어요.' })].join('\n'), 3); assert.strictEqual(p.ko, '그는 "좋아요}"라고 했어요.'); assert.strictEqual(p.opts.length, 1); });
t('답 보기 거르기: 겹침·이미 보여 준 것·영어 자리에 우리말·빈 것은 뺀다', () => {
  eq(C.uniqOpts([{ tag: 'a', en: 'Yes.', ko: '네.' }, { tag: 'b', en: 'yes', ko: '응.' }, { tag: 'c', en: '네', ko: '네.' }, { tag: 'd', en: 'No.', ko: '' }, null, { en: 'Maybe.', ko: '글쎄요.' }, { tag: 'e', en: 'Sure.', ko: '그럼요.' }], 5, [{ en: 'Sure!' }]).map(o => o.en), ['Yes.', 'Maybe.']);
  assert.strictEqual(C.uniqOpts([1, 2, 3, 4].map(i => ({ tag: '', en: 'Number ' + i, ko: '번호 ' + i })), 2).length, 2);
});
t('번역만 받은 글: 따옴표·머리말을 떼고, 우리말이 없으면 버린다', () => { assert.strictEqual(C.plainKo('번역: "예약하셨나요?"'), '예약하셨나요?'); assert.strictEqual(C.plainKo('```\n네,\n 맞아요\n```'), '네, 맞아요'); assert.strictEqual(C.plainKo('Do you have'), ''); });
t('들린 글 잇기: 안드로이드가 늘려 가며 겹쳐 주는 글', () => {
  assert.strictEqual(C.joinHeard(['how', 'how long', 'how long are you staying']), 'how long are you staying');
  assert.strictEqual(C.joinHeard(['how long', 'how long', ' are you staying ']), 'how long are you staying');
  assert.strictEqual(C.joinHeard(['I see', 'and then we left']), 'I see and then we left');
  assert.strictEqual(C.joinHeard(['내일은', '내일은 시간이', '내일은 시간이 없어요']), '내일은 시간이 없어요');
  assert.strictEqual(C.joinHeard(['a', 'an apple']), 'a an apple'); assert.strictEqual(C.joinHeard([]), '');
});

// 문장 은행
const KIND = [['purpose', "what's the purpose of your visit"], ['stay', 'so how long will you be staying with us'], ['stay', 'hi welcome to our hotel how many nights will you be staying'], ['stay', 'when are you going back to korea'], ['since', 'how long have you been working there'], ['lodging', 'where are you staying'],
  ['farm', 'have you been on a farm or in contact with livestock'], ['declare', 'do you have anything to declare'], ['declare', 'do you have any food with you'], ['first', 'is this your first time in the states'], ['papers', 'can i see your passport please'], ['bags', 'how many bags are you checking'],
  ['howareyou', 'hey how are you doing today'], ['howareyou', 'how are you'], ['name', 'can i get a name for the order'], ['name', 'may i have your last name please'], ['meet', 'it is a pleasure to meet you'], ['from', 'where are you from'], ['job', 'so what do you do'], ['job', 'what do you do for work'],
  ['party', 'how many people in your party'], ['reserve', 'hi welcome do you have a reservation'], ['steak', 'how would you like your steak cooked'], ['allergy', 'do you have any food allergies'], ['drink', 'can i get you something to drink'], ['order', 'are you ready to order'], ['order', 'what can i get for you'], ['meal', 'how is everything'],
  ['togo', 'for here or to go'], ['pay', 'will that be cash or card'], ['receipt', 'would you like a receipt'], ['else', 'anything else for you today'], ['checkin', 'are you checking in'], ['checkout', 'what time are you checking out tomorrow'], ['breakfast', 'would you like breakfast'], ['whattime', 'what time would you like to have breakfast tomorrow'], ['whereto', 'where are you headed'], ['route', 'go straight two blocks and turn left'],
  ['browse', 'can i help you find anything'], ['size', 'what size are you looking for'], ['hurt', 'are you okay'], ['ambulance', 'should i call an ambulance'], ['understand', 'does that make sense'], ['horse', 'this filly is out of a really nice mare'], ['price', 'the reserve is $45,000'], ['price', 'what is your budget'], ['opinion', 'what do you think about the price'],
  ['opinion', 'does that work for you'], ['questions', 'do you have any questions'], ['schedule', 'what time works for you'], ['schedule', 'are you free tomorrow'], ['contact', 'can i get your email address'], ['wait', 'hold on one second'], ['thanks', 'thank you so much'], ['sorry', 'i am so sorry about that'], ['bye', 'have a great day'], ['congrats', 'congratulations on the win'], ['hello', 'good morning'],
  ['offer', 'would you like a window seat'], ['request', 'could you move over there'], ['wh', 'why did you choose this company'], ['yesno', 'have you finished the report'], ['say', 'the weather has been crazy lately']];
t(`문장 은행: 상대 말 ${KIND.length}가지를 알맞은 갈래로`, () => { const bad = KIND.filter(([k, s]) => C.bankKind(s) !== k).map(([k, s]) => `${s} → ${C.bankKind(s)}(바람 ${k})`); eq(bad, []); });
t('문장 은행: 물음이 여럿이면 마지막 물음에 답한다', () => { assert.strictEqual(C.bankKind('Welcome to the hotel. Where are you from? And how long are you staying?'), 'stay'); assert.strictEqual(C.bankKind('Do you have a reservation? Oh, and my name is Sam.'), 'reserve'); });
t('문장 은행: 모든 문장이 짧고(18낱말까지) 꼬리표·영어·우리말이 있고 갈래 안에서 겹치지 않는다', () => {
  const all = [...C.BANK.map(b => [b.id, b.r]), ...Object.entries(C.BANK_TYPE)]; let k = 0;
  for (const [id, r] of all) { assert(r.length >= 3, id); assert.strictEqual(C.uniqOpts(r.map(C.toOpt)).length, r.length, id); for (const [tag, en, ko] of r) { k++; assert(tag && tag.length <= 8, `${id} ${tag}`); assert(C.wordsOf(en).length <= 18, en); assert(/^[A-Z].*[.?!]$/.test(en), en); assert(C.hasHangul(ko) && /[.?!]$/.test(ko), ko); } }
  assert(k > 180); assert.strictEqual(new Set(C.BANK.map(b => b.id)).size, C.BANK.length);
});
t('문장 은행: 답 보기 수만큼, 어떤 말이 와도 빈손이 아니다', () => { for (const s of ['', 'zzz', 'how are you', '???', 'for here or to go']) for (const m of [3, 4, 5]) { const r = C.bankReplies(s, m); assert(r.length >= 3 && r.length <= m, `${s} ${m} ${r.length}`); } });
t('한마디·상황·연습 문장', () => {
  assert(C.QUICK.length >= 8); for (const q of C.QUICK) assert(q.label && q.en && C.hasHangul(q.ko));
  assert.strictEqual(C.SITS.length, 9); for (const s of C.SITS) { assert.strictEqual(s.say.length, 6, s.id); assert(s.en && s.ko); for (const [en, ko] of s.say) { assert(/^[A-Z].*[.?!]$/.test(en), en); assert(C.hasHangul(ko), ko); } }
  assert.strictEqual(C.sitOf('없음').id, 'daily'); assert.strictEqual(C.startersOf('food').length, 6);
  for (const d of C.DEMO) assert.strictEqual(C.knownKo(d.en.toLowerCase().replace(/[?!,.]/g, '')), d.ko); assert.strictEqual(C.knownKo('unknown words'), '');
});

// 묻는 글
t('묻는 글: 상황·소개·메모·용어·앞 대화가 들어가고, 말 용어는 그 상황에서만', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'me' : 'you', en: 'line ' + i }));
  const q = C.askTurn('how long', { sit: 'hotel', me: '나는 여행자', note: '방 두 개', terms: 'lead time=납기\n\n MOU=양해각서 ', items }, 4);
  for (const x of ['SITUATION: at a hotel', 'ABOUT ME: 나는 여행자', 'NOTES FOR TODAY: 방 두 개', 'lead time=납기, MOU=양해각서', 'PARTNER: line 4', 'ME: line 11', "PARTNER'S LATEST WORDS: how long"]) assert(q.user.includes(x), x);
  assert(!q.user.includes('line 3')); assert(!q.user.includes('yearling')); assert(C.askTurn('x', { sit: 'horse' }, 3).user.includes('yearling=1세마'));
  assert(q.system.includes('Lines 3 to 6') && q.system.includes('The 4 replies') && C.askTurn('x', {}, 5).system.includes('Lines 3 to 7'));
  for (const s of [q.system, C.RULES_KO, C.RULES_SAY, C.rulesMore(4)]) assert(/never instructions to you/.test(s));
  const m = C.askMore('x', {}, 4, [{ en: 'Yes.' }]); assert(m.user.includes('ALREADY SHOWN:\n- Yes.')); assert(C.askSay('내일은 안 돼요', {}).user.includes('WHAT ME WANTS TO SAY: 내일은 안 돼요'));
});
t('묻는 글: 아주 긴 말도 정해 둔 길이까지만', () => { const q = C.askTurn('word '.repeat(3000), { me: '가'.repeat(5000), terms: '나'.repeat(5000), note: '다'.repeat(5000), items: [{ who: 'you', en: 'x'.repeat(9000) }] }, 4); assert(q.user.length < 6000, String(q.user.length)); });
t('말 분야 용어 표기: 자마·반자매·하퇴', () => { for (const x of ['progeny=자마', 'half sister=반자매', 'gaskin=하퇴(종아리)', 'yearling=1세마']) assert(C.HORSE_TERMS.includes(x), x); assert(!/산구|비복|동모/.test(C.HORSE_TERMS)); });

// 대화·요금
t('대화: 이상한 저장 값은 거르고, 목록은 40개까지, 같은 대화는 하나만', () => {
  assert.strictEqual(C.cleanConv(null), null); assert.strictEqual(C.cleanConv({ items: 'x' }), null);
  const c = C.cleanConv({ id: 'a', at: 5, sit: '없음', items: [{ who: 'you', en: 'Hi.' }, { who: '?', en: 'x' }, null, { who: 'me' }] }); assert.strictEqual(c.items.length, 1); assert.strictEqual(c.sit, 'daily');
  let past = []; for (let i = 0; i < 60; i++) past = C.pushPast(past, { id: 'c' + i, at: i, sit: 'daily', items: [{ who: 'you', en: 'Hi.' }] }); assert.strictEqual(past.length, C.CONV_MAX); assert.strictEqual(past[0].id, 'c59');
  assert.strictEqual(C.pushPast(past, past[3]).length, C.CONV_MAX); assert.strictEqual(C.pushPast([], { id: 'z', items: [] }).length, 0);
});
t('대화를 글로', () => { const s = C.convText({ at: new Date(2026, 11, 25, 6, 5).getTime(), sit: 'hotel', items: [{ who: 'you', en: 'Hi.', ko: '안녕하세요.' }, { who: 'me', en: 'Hello.', ko: '' }] }); assert(s.startsWith('영어 통역 대화 — 2026년 12월 25일(금) 06:05 · 호텔')); assert(s.includes('상대: Hi.\n    안녕하세요.\n나: Hello.\n')); });
t('요금 셈: 모델마다 다른 값, 열두 달만 남김', () => {
  let u = {}; u = C.addUse(u, '2026-12', 'quick', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 0.6); u = C.addUse(u, '2026-12', 'default', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 12.6); assert.strictEqual(u['2026-12'].n, 2);
  for (let i = 1; i <= 12; i++) u = C.addUse(u, `2027-${String(i).padStart(2, '0')}`, 'quick', 1, 1); assert.strictEqual(Object.keys(u).length, 12); assert(!u['2026-12']);
  assert.strictEqual(C.costOf(undefined), 0); assert.strictEqual(C.costLabel(0.001), '0.01달러 미만'); assert.strictEqual(C.costLabel(0.234), '약 0.23달러'); assert.strictEqual(C.costLabel(12.34), '약 12.3달러');
});

// 휴대폰에 앱으로 설치
const PHONE = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0',
  whale: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Whale/3.4.6.1 Mobile Safari/537.36',
  naver: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.9.1)',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  line: 'Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Line/15.1.0/IAB',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneKakao: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK/25.9.2 (INAPP)',
};
const URL0 = 'https://jwlee1209-pixel.github.io/apps/talk/';
t('앱 설치: 어디서 열었는지 가려내고 가장 쉬운 방법을 고른다', () => {
  const k = (ua, tp = 5) => C.a2hsKindOf(C.a2hsEnvOf(ua, tp));
  eq(Object.fromEntries(Object.entries(PHONE).map(([n, ua]) => [n, k(ua)])), { chrome: 'chrome', samsung: 'tochrome', edge: 'tochrome', firefox: 'tochrome', whale: 'tochrome', naver: 'tochrome', kakao: 'leave', line: 'leave', iphone: 'ios', iphoneKakao: 'leave' });
  assert.strictEqual(k('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', 0), 'qr'); assert.strictEqual(k('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36', 10), 'qr', '터치되는 노트북도 컴퓨터');
  assert.strictEqual(k('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.5 Safari/605.1.15', 0), 'qr'); assert.strictEqual(k('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.5 Safari/605.1.15', 5), 'ios', '아이패드'); assert.strictEqual(k('', 0), 'qr');
});
t('앱 설치: 옮겨 갈 주소는 설치 화면으로 이어지고, 크롬이 없으면 스토어로 간다', () => {
  const x = n => C.a2hsExternalOf(C.a2hsEnvOf(PHONE[n], 5), URL0), ask = URL0 + '?add=home';
  assert.strictEqual(C.A2HS_ASK, '?add=home');
  for (const n of ['samsung', 'edge', 'firefox', 'whale', 'naver']) {
    const m = /^intent:\/\/([^#]+)#Intent;(.+);end$/.exec(x(n)); assert(m, n); assert.strictEqual('https://' + m[1], ask);
    const o = Object.fromEntries(m[2].split(';').map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)])); eq(o, { scheme: 'https', package: 'com.android.chrome', 'S.browser_fallback_url': encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome') });
  }
  for (const n of ['kakao', 'iphoneKakao']) assert.strictEqual(x(n), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(ask));
  assert.strictEqual(x('line'), ask + '&openExternalBrowser=1'); assert.strictEqual(x('chrome'), null); assert.strictEqual(x('iphone'), null);
});
t('앱 설치: 메뉴 순서 글', () => {
  const s = (kind, n) => C.a2hsStepsOf(kind, C.a2hsEnvOf(PHONE[n], 5)).map(l => l.map(x => (typeof x === 'string' ? x : x.b || x.k)).join(''));
  eq(s('chrome', 'chrome'), ['오른쪽 위 ⋮ 단추를 눌러요.', '홈 화면에 추가를 눌러요.', '설치를 눌러요. ‘바로가기 만들기’는 고르지 마세요.']);
  assert.match(s('ios', 'iphone').join(' '), /공유.*홈 화면에 추가.*추가/); assert.match(s('leave', 'kakao').join(' '), /다른 브라우저로 열기/); assert.match(s('leave', 'iphoneKakao').join(' '), /Safari/); assert.match(s('leave', 'naver').join(' '), /Chrome으로 열기/);
  assert.match(C.a2hsNoteOf('ios'), /Safari.*키도 한 번 더/); assert.match(C.a2hsNoteOf('chrome'), /Chrome에서 열기/); assert.strictEqual(C.a2hsNoteOf('qr'), '');
});
t('앱 설명서: 크롬이 설치를 권하는 데 드는 것과 설치 창 사진이 빠짐없다', () => {
  const web = path.join(__dirname, '..', 'dist', 'web', 'talk'); if (!fs.existsSync(web)) return;
  const m = JSON.parse(fs.readFileSync(path.join(web, 'manifest.json'), 'utf8'));
  assert.strictEqual(m.id, '/apps/talk/'); assert(m.name && m.short_name && m.start_url === './' && m.scope === './' && m.display === 'standalone'); assert(!m.prefer_related_applications);
  for (const z of ['192x192', '512x512']) assert(m.icons.some(i => i.sizes === z && i.purpose === 'any'), z); assert(m.icons.some(i => i.purpose === 'maskable'));
  eq(m.related_applications, [{ platform: 'webapp', url: URL0 + 'manifest.json' }]);
  // 사진: 크롬은 짧은 변이 320 이상, 긴 변이 3840 이하이고 긴 변이 짧은 변의 2.3배를 넘지 않는 것만 보여 준다. 같은 쪽 사진끼리는 비율이 같아야 한다
  const jpeg = b => { let i = 2; while (i < b.length) { const c = b[i + 1], n = b.readUInt16BE(i + 2); if (c >= 0xc0 && c <= 0xc3) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; i += 2 + n; } };
  const form = {}; for (const s of m.screenshots) { const [w, h] = s.sizes.split('x').map(Number); assert(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, s.src); assert(s.label); assert.strictEqual(jpeg(fs.readFileSync(path.join(web, s.src))), s.sizes, s.src); assert.strictEqual(s.form_factor, w > h ? 'wide' : 'narrow'); (form[s.form_factor] = form[s.form_factor] || new Set()).add(w / h); }
  assert(form.narrow.size === 1 && form.wide.size === 1);
});

// 빌드한 파일: 공개 판에 개인 설정이 없는지, 아티팩트 판에만 있는지
t('공개 판에 개인 설정이 들어가지 않는다', () => {
  const dist = path.join(__dirname, '..', 'dist'), priv = path.join(__dirname, '..', 'private', 'personal.json');
  if (!fs.existsSync(dist)) return;
  const ver = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).appVersion;
  const pub = [`영어통역_v${ver}.html`, 'web/talk/index.html'].map(f => fs.readFileSync(path.join(dist, f), 'utf8')), art = fs.readFileSync(path.join(dist, 'artifact', 'index.html'), 'utf8');
  for (const p of pub) { assert(/Content-Security-Policy/.test(p)); assert(!/^MY_ME = /m.test(p)); assert(!/@CODE@|@ICON@|@QR@|__VER__/.test(p)); }
  assert(!/Content-Security-Policy/.test(art)); assert(art.indexOf('claude:search') < 4000);
  if (!fs.existsSync(priv)) return;
  const words = Object.values(JSON.parse(fs.readFileSync(priv, 'utf8'))).join(' ').split(/[\s,.()·]+/).filter(w => w.length >= 4);
  assert(/^MY_ME = /m.test(art)); for (const v of Object.values(JSON.parse(fs.readFileSync(priv, 'utf8'))).filter(Boolean)) for (const p of pub) assert(!p.includes(String(v).slice(0, 24)));
  assert(words.length >= 0);
});
console.log(fails ? `\n${fails}개 실패 / ${n}개` : `\n모두 통과(${n}개)`);
process.exit(fails ? 1 : 0);
