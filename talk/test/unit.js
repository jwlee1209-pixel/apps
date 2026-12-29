// 핵심 코드 시험: node test/unit.js — 글 다듬기·답 읽기·들린 글 잇기·문장 은행·묻는 글·자동 말하기·상황·용어·대화·요금·앱 설치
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
  eq(nums('45,000달러예요. 오후 3시 30분, 2박이요.'), ['45,000달러', '3시 30분', '2박']); eq(nums('이 1세마는 2세마보다 작고, 3세 암말은 12세마 옆에 있어요.'), ['1세마', '2세마', '3세', '12세마']);   // 1세 + 마 로 쪼개지 않는다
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
  ['party', 'how many people in your party'], ['reserve', 'hi welcome do you have a reservation'], ['steak', 'how would you like your steak cooked'], ['allergy', 'do you have any food allergies'], ['drink', 'can i get you something to drink'], ['order', 'are you ready to order'], ['order', 'what can i get for you'], ['allgood', 'how is everything'], ['meal', 'how is the soup'], ['howwas', 'how was your flight'], ['whendid', 'when did you get here'],
  ['togo', 'for here or to go'], ['pay', 'will that be cash or card'], ['receipt', 'would you like a receipt'], ['else', 'anything else for you today'], ['checkin', 'are you checking in'], ['checkout', 'what time are you checking out tomorrow'], ['breakfast', 'would you like breakfast'], ['whattime', 'what time would you like to have breakfast tomorrow'], ['whereto', 'where are you headed'], ['route', 'go straight two blocks and turn left'],
  ['browse', 'can i help you find anything'], ['size', 'what size are you looking for'], ['hurt', 'are you okay'], ['ambulance', 'should i call an ambulance'], ['understand', 'does that make sense'], ['horse', 'this filly is out of a really nice mare'], ['price', 'the reserve is $45,000'], ['price', 'what is your budget'], ['opinion', 'what do you think about the price'],
  ['consent', 'are you okay with that'], ['consent', 'are you all right with waiting until monday'], ['consent', 'you good with that'], ['consent', 'would you be okay with that'], ['consent', 'is that all right with you'], ['consent', 'is it okay if we start a little late'], ['consent', "we'll wait until monday if that's okay with you"], ['hurt', 'hey are you all right'], ['hurt', 'are you okay do you need a doctor'], ['else', 'is that all for today'], ['price', 'are you okay with $80,000'], ['pay', 'are you okay with paying by card'], ['consent', 'is it okay if you pay tomorrow'], ['schedule', 'what time is it okay to call you'],
  ['opinion', 'does that work for you'], ['questions', 'do you have any questions'], ['schedule', 'what time works for you'], ['schedule', 'are you free tomorrow'], ['contact', 'can i get your email address'], ['wait', 'hold on one second'], ['thanks', 'thank you so much'], ['sorry', 'i am so sorry about that'], ['bye', 'have a great day'], ['congrats', 'congratulations on the win'], ['hello', 'good morning'],
  ['offer', 'would you like a window seat'], ['request', 'could you move over there'], ['wh', 'why did you choose this company'], ['yesno', 'have you finished the report'], ['say', 'the weather has been crazy lately']];
t(`문장 은행: 상대 말 ${KIND.length}가지를 알맞은 갈래로`, () => { const bad = KIND.filter(([k, s]) => C.bankKind(s) !== k).map(([k, s]) => `${s} → ${C.bankKind(s)}(바람 ${k})`); eq(bad, []); });
t('문장 은행: 물음이 여럿이면 마지막 물음에 답한다', () => { assert.strictEqual(C.bankKind('Welcome to the hotel. Where are you from? And how long are you staying?'), 'stay'); assert.strictEqual(C.bankKind('Do you have a reservation? Oh, and my name is Sam.'), 'reserve'); });
t('문장 은행: 모든 문장이 짧고(18낱말까지) 꼬리표·영어·우리말이 있고 갈래 안에서 겹치지 않는다', () => {
  const site = [...C.ENTRY_BANK, ...C.HORSE_BANK], all = [...[...C.BANK, ...site].map(b => [b.id, b.r]), ...Object.entries(C.BANK_TYPE)]; let k = 0;
  for (const [id, r] of all) { assert(r.length >= 3, id); assert.strictEqual(C.uniqOpts(r.map(C.toOpt)).length, r.length, id); for (const [tag, en, ko] of r) { k++; assert(tag && tag.length <= 8, `${id} ${tag}`); assert(C.wordsOf(en).length <= 18, en); assert(/^[A-Z].*[.?!]$/.test(en), en); assert(C.hasHangul(ko) && /[.?!]$/.test(ko), ko); } }
  assert(k > 260); assert.strictEqual(new Set([...C.BANK, ...site].map(b => b.id)).size, C.BANK.length + site.length);
});
t('문장 은행: 답 보기 수만큼, 어떤 말이 와도 빈손이 아니다', () => { for (const s of ['', 'zzz', 'how are you', '???', 'for here or to go']) for (const m of [3, 4, 5]) { const r = C.bankReplies(s, m); assert(r.length >= 3 && r.length <= m, `${s} ${m} ${r.length}`); } });
// 그 자리에서만 보는 문장 은행
const AT = {
  entry: [['cash', 'are you carrying more than $10,000 in cash'], ['cash', 'how much cash do you have with you'], ['cash', 'do you have more than ten thousand dollars'], ['scan', 'please place your right hand on the scanner'], ['scan', 'now your thumb'], ['scan', 'look at the camera please'], ['scan', 'please take off your glasses'],
    ['record', 'have you ever been arrested'], ['record', 'have you ever been denied entry to the united states'], ['record', 'have you ever had a visa refused'], ['ticket', 'do you have a return ticket'], ['company', 'are you traveling alone'], ['company', 'who are you traveling with'], ['company', 'is anyone traveling with you'], ['visa', 'do you have a visa or an esta'],
    ['whom', 'who are you going to meet'], ['whom', 'what company are you visiting'], ['second', 'please follow me'], ['second', 'step aside please'], ['second', 'please have a seat over there'], ['second', 'you need to go to secondary inspection'],
    ['purpose', 'good afternoon what is the purpose of your visit'], ['stay', 'how long will you be staying'], ['lodging', 'where will you be staying'], ['job', 'what do you do for work'], ['livestock', 'have you been on a farm or near livestock recently'], ['declare', 'do you have anything to declare'], ['papers', 'passport please'], ['bags', 'is this your bag did you pack it yourself'], ['bye', 'have a great trip']],
  train: [['goahead', 'do you want me to go ahead'], ['goahead', 'would you like us to start the water treadmill'], ['goahead', 'should we schedule the surgery'], ['breedback', 'do you want to breed her back this year'], ['whenwant', 'when would you like to send him to the racetrack'], ['looking', 'what kind of horses are you looking for'], ['showme', 'would you like to see him walk'], ['showme', 'do you want to see another one'],
    ['good', 'the x-rays are clean and he scoped well'], ['good', 'he came out of the race in good shape'], ['good', "he's doing really well"], ['good', 'there is no swelling'], ['injury', 'the swelling is down but there is still a little heat'], ['injury', "he's not sound"], ['injury', "he's a little off in the left front"], ['injury', 'he had a chip taken out of his ankle in july'],
    ['injury', 'i recommend surgery to take it out'], ['injury', 'he will need about 60 days of rest'], ['injury', 'we are hand walking him for 20 minutes a day'], ['injury', 'his shins are a little sore so we will back off for two weeks'], ['injury', 'he bled a little after the race'], ['legs', 'he toes in a little but he should grow out of it'],
    ['bid', 'the reserve is $80,000'], ['bid', 'are you going to bid on him'], ['bid', 'he should bring around $100,000'], ['fee', 'his stud fee is $50,000 stands and nurses'], ['fee', 'he stands for $25,000'], ['cover', 'he covered 140 mares last season'], ['cover', 'his first foals are yearlings this year'], ['mymare', 'what kind of mare are you planning to send him'],
    ['foaling', 'she is due on march 10'], ['foaling', 'she had a nice colt last night'], ['foaling', 'we wean them at about six months'], ['training', 'we just started breaking your yearling last week'], ['training', 'he is still a little green but he is learning fast'], ['training', 'he breezed three furlongs in 36 seconds this morning'], ['training', 'he worked half a mile this morning'],
    ['race', 'your horse is entered in the fifth race on saturday'], ['race', 'we drew post position 8'], ['result', 'he finished third'],
    // 목장에서도 보통 말은 모두의 은행으로
    ['opinion', 'what do you think about running him back in four weeks'], ['opinion', 'how does that sound'], ['understand', 'is that clear'], ['howareyou', 'how are you doing today'], ['stay', 'how long are you staying'], ['drink', 'would you like something to drink'], ['meet', 'nice to meet you'], ['job', 'what do you do for work'], ['schedule', 'what time works for you tomorrow'], ['schedule', 'when do you finish today'],
    ['bye', 'have a safe trip'], ['price', 'what is your budget'], ['wait', 'give me one second'], ['thanks', 'thank you for coming'], ['yesno', 'do you need a ride'],
    // 괜찮겠느냐는 물음에는 그 안의 낱말(경주·수술)보다 동의가 먼저
    ['consent', 'i want to back off for two weeks. are you okay with that?'], ['consent', 'are you okay with us taking him out of the race'], ['consent', 'are you okay with the surgery'], ['consent', 'is it okay if we scratch him'], ['consent', 'are you okay if we give him some time off'], ['hurt', 'are you okay']],
  // paddock: 목장에서는 방목지, 경마장에서는 예시장
  mare: [['turnout', 'we keep her in the small paddock'], ['turnout', "She's in foal and due on March tenth. We keep her in the small paddock."], ['turnout', 'he is out in the paddock with the other foals'], ['turnout', 'the mares are out in the pasture'], ['offer', 'would you like to go out to the paddock'], ['offer', 'do you want to see the paddocks'], ['consent', 'is it okay if we keep her in the paddock tonight'], ['foaling', 'she foaled in the paddock last night'], ['racerecord', 'her last foal ran third']],
  rehab: [['turnout', 'we started turning him out in a small paddock'], ['injury', 'the swelling is down so he can go back to the paddock']],
  track: [['race', 'meet me at the paddock at 3:20'], ['race', 'he was a little nervous in the paddock'], ['offer', 'would you like to come to the paddock with us'], ['request', 'can you meet me in the paddock at three']],
};
t('문장 은행: 입국심사·경마·목장에서는 그 자리에 맞는 갈래로, 다른 자리에는 섞이지 않게', () => {
  const bad = Object.entries(AT).flatMap(([sit, xs]) => xs.filter(([k, s]) => C.bankKind(s, sit) !== k).map(([k, s]) => `${sit}: ${s} → ${C.bankKind(s, sit)}(바람 ${k})`)); eq(bad, []);
  const site = new Set([...C.ENTRY_BANK, ...C.HORSE_BANK].map(b => b.id)); for (const [, s] of [...AT.entry, ...AT.train]) assert(!site.has(C.bankKind(s, 'food')) && !site.has(C.bankKind(s)), s);
  for (const id of ['stud', 'mare', 'sale', 'track', 'rehab', 'vet', 'horse']) assert.strictEqual(C.bankKind('do you want me to go ahead', id), 'goahead', id); assert.strictEqual(C.bankKind('now your thumb', 'air'), 'scan');
  for (const x of C.SITS.filter(s => s.g === 'horse')) assert.strictEqual(C.bankKind('we keep her in the small paddock', x.id), x.id === 'track' ? 'race' : 'turnout', x.id);
  assert.strictEqual(C.bankReplies('Are you carrying more than $10,000 in cash?', 4, 'entry')[0].en, "No, I'm carrying less than $10,000.");
});
// 되묻는 답이 엉뚱한 데 나오지 않게(v1.4.1): farm 이 든 인사, 처음 교배하는 암말·대상경주 우승마·끝난 경주, 방 안부, 말이 든 물음. 갈래가 둘이면 어느 쪽이든 됨
const ASKED = {
  stud: { hello: ['Welcome to our farm!', 'Good morning! Welcome to the farm.'], offer: ['Would you like a tour of the farm?'], first: ['Have you been to our farm before?'], 'horse|say': ['He is very gentle with maiden mares.'], yesno: ['Is she a maiden mare?', 'Do you have any mares in Korea?'], racerecord: ['He was a stakes winner at two and three.', 'He won the Derby.', 'He won three races as a two-year-old.', 'He was a champion sprinter.', 'He earned over two million dollars.'], plan: ['Do you have a plan for her?'], showme: ['Would you like to look at the stallion?'], likehorse: ['What did you think of the stallion?'], many: ['How many mares are you planning to send?'], whichsire: ['Which stallion do you want to breed her to?'], wh: ['What stud fee did you have in mind?'], horse: ['This stallion is new here.'], cover: ['He covered a hundred and forty mares last year.'], fee: ['His stud fee is fifteen thousand, stands and nurses.'], mymare: ['What kind of mare are you sending?'] },
  mare: { hello: ['Welcome to our farm!'], say: ['We have about three hundred acres on this farm.', 'This farm has been in our family for forty years.'], first: ['Is this your first time on a horse farm?'], 'first|yesno': ['Have you visited our farm before?'], farm: ['Have you been to any other farms this week?'], 'horse|say': ['She is a maiden mare.'], 'say|horse': ['She is a maiden this year.'], racerecord: ['Her dam is a graded stakes winner.', 'She has already produced two stakes winners.', 'Her last foal won a stakes race.', 'Her last foal ran third.'], plan: ['What is your plan for this mare?', 'What are you planning to do with this filly?', 'She is a maiden mare. What is your plan for her?'], showpaper: ['Do you want to look at her pedigree?'], showme: ['Would you like to see the foal?'], likehorse: ['How do you feel about this mare?'], many: ['How many mares do you have?'], whichsire: ['Do you have a stallion in mind?', 'Who do you want to send this mare to?'], breedback: ['Do you want to breed her back this year?'], whenwant: ['When do you want to breed her?'], goahead: ['Should we give her a year off?'], yesno: ['Is she in foal?', 'Has she had a foal before?', 'Is this your mare?'], whenhorse: ['When is she due?'], horse: ['This is a nice two year old filly.'], foaling: ['She is due on March tenth.', 'She had a nice colt last night.'], turnout: ['We keep her in the small paddock.'], offer: ['Do you want me to show you around the farm?'], 'foaling|horse|racerecord': ['She is in foal to a stakes winner.'] },
  train: { hello: ['Hi, welcome to the farm.'], won: ['He broke his maiden last month.', 'Your filly won her first start on Saturday.'], result: ['He ran fourth on Sunday.'], race: ['He is a maiden, so we want an easy spot for him.'], plan: ['What are your plans for him?'], showpaper: ['Would you like to look at his training records?'], showme: ['Would you like to see him walk?', 'Do you want to see a video of him?'], likehorse: ['What do you think of your horse?'], opinion: ['What do you think about running him back in four weeks?'], many: ['How many horses do you have in training?'], howhorse: ['How is your horse doing?'], whenwant: ['When do you want me to ship him?', 'When would you like him to start training?'], goahead: ['Do you want me to go ahead?'], yesno: ['Did you watch him breeze this morning?', 'Has this colt been broken yet?', 'Do you own this horse?'], horse: ['That is your horse over there.'], injury: ['His shins are a little sore.'], good: ['He is doing really well.', 'His last breeze went really well.'], training: ['He breezed three furlongs in thirty-six seconds.', 'Your yearling is broke now.'], consent: ['Are you okay with that?'], meet: ['Nice to meet you.'], schedule: ['What time works for you tomorrow?'], offer: ['Do you want me to send you a video?', 'Would you like us to call you tomorrow?'] },
  rehab: { hello: ['Welcome to our farm. Did you find us okay?'], farm: ['Have you been around livestock or on another farm in the last few days?'], plan: ['What do you want to do with him after this?'], wh: ['What should we do with him?'], injury: ['The swelling is down but there is still some heat.'] },
  daily: { yesno: ['Do you live on a farm?', 'Did you grow up on a farm?', 'Is there a farm near here?', 'Do you like horses?', 'Have you ever ridden a horse?'], say: ['I grew up on a farm in Texas.'], farm: ['Have you been on a farm recently?'], room: ['Is everything all right with your room?'], allgood: ['Is everything okay?'], howareyou: ['How is everything going?'], meal: ['Is everything okay with your meal?'], horse: ['We have two horses at home.'] },
  work: { yesno: ['Do you have a farm in Korea?'], allgood: ['Is everything all right?'], howwas: ['How was your flight?'] },
  food: { say: ['All our vegetables come from a local farm.'], meal: ['Is everything okay?', 'How is everything?', 'How is everything tasting?', 'Is everything good over here?'], allergy: ['Are you allergic to anything?'] },
  hotel: { offer: ['Would you like to visit a horse farm tomorrow?'], room: ['Is everything okay with your room?', 'How is your room?', 'How is everything with the room?', 'Is the room comfortable?', 'Are there any problems with your room?', 'How do you like your room?'], allgood: ['Is everything okay?', 'How is everything?'], meal: ['How is the food?', 'How was your breakfast?'], breakfast: ['Would you like breakfast in your room?'], hurt: ['Are you okay?'], howwas: ['How was your stay?', 'Did you sleep well?'] },
  entry: { livestock: ['Have you been on a farm or around livestock in the last two weeks?', 'Any farms, ranches or livestock?', 'Are you going to visit a farm?', 'We need to know if you have been near cattle.'], declare: ['Are you bringing any food, plants or farm products?'] },
  air: { livestock: ['Have you visited a farm on this trip?'], whendid: ['When did you arrive?'] },
  sale: { 'horse|say': ['This is a maiden mare by a very good sire.'], racerecord: ['She is a stakes winner.', 'He is a half brother to a Grade 1 winner.', 'His full sister won the race last weekend.', 'This filly is out of a stakes-placed mare.'], allgood: ['Is everything okay?'], showpaper: ['Would you like to see her X-rays and the vet report?', 'Would you like to see the pedigree page?'], showme: ['Do you want to see her again?'], likehorse: ['What do you think of this filly?', 'How do you like him?'], opinion: ['What do you think about the price?'], many: ['How many yearlings are you looking to buy?'], 'bid|wh|price': ['How much do you want me to bid?'], wh: ['Which horse did you like best?', 'Which yearlings are you interested in?'], price: ['How much would you pay for this colt?'], horse: ['This colt is very athletic.'], bid: ['The reserve is seventy-five thousand.', 'Are you going to bid on him?'], looking: ['What kind of horses are you looking for?'], legs: ['He toes in a little.'], drink: ['Would you like something to drink?'] },
  track: { won: ['He won the race!', 'Your horse won by three lengths.', "We won! Come down to the winner's circle."], result: ['He finished third.', 'She ran well but got tired late.', 'He was beaten by a neck.', 'The jockey said he did not like the dirt.'], injury: ['He bled a little after the race.'], race: ['He is entered in the fifth race on Saturday.', 'We drew post position eight.', 'She will run in a maiden race next week.', 'It is a stakes race with a full field.', 'He is running in an allowance race on Friday.', 'Post time is three thirty.', 'We are pointing him to a stakes in May.', 'Our horse is in the next race.', 'Meet me at the paddock at three twenty.'], 'say|race': ["The jockey won't be here until noon."], howhorse: ['How are your horses doing in Korea?'], yesno: ['Are you coming to the race on Saturday?', 'Did you see the race?'], wh: ['Who do you want to ride him?', 'Which race do you want to run him in?'], offer: ['Do you want to run him in a claiming race?'] },
  vet: { plan: ['What is the plan for this horse after the surgery?'], showpaper: ['Do you want to see his X-rays?', 'Do you want to see the scope results?'], goahead: ['Should we X-ray him again?'], yesno: ['Has he had surgery before?', 'Is he still lame?', 'Is he allergic to anything?'], injury: ['There is a small fracture in the right hind.', 'I recommend surgery to take it out.', 'The surgery did not go well.'], good: ['The X-rays are clean.', 'The surgery went well.'], whendid: ['When did you first notice the problem?'] },
};
t('문장 은행: 농장 인사·지난 성적·방 안부·말이 든 물음에 엉뚱한 답이 나오지 않게', () => {
  const bad = Object.entries(ASKED).flatMap(([sit, ks]) => Object.entries(ks).flatMap(([k, xs]) => xs.filter(s => !k.split('|').includes(C.bankKind(s, sit))).map(s => `${sit}: ${s} → ${C.bankKind(s, sit)}(바람 ${k})`))); eq(bad, []);
  // 되묻는 갈래(say)의 말도 물음으로 바꾸면 그 갈래가 아니다: He's sound. → Did you hear he's sound?
  const back = new Set([...C.HORSE_BANK, ...C.BANK].filter(b => b.say).map(b => b.id)); assert(back.size >= 12);
  for (const [sit, xs] of Object.entries(AT)) for (const [k, s] of xs) if (back.has(k) && !/[.?!]/.test(s)) for (const q of ['did you hear that ', 'do you know if ']) assert(!back.has(C.bankKind(q + s, sit)), `${sit}: ${q}${s} → ${C.bankKind(q + s, sit)}`);
  for (const [k, s] of [['yesno', 'She is a maiden mare. Do you own her?'], ['yesno', 'He breezed this morning. Did you see the video?'], ['plan', 'She is a maiden mare. What is your plan for her?'], ['price', 'Would $80,000 work for you? She is a stakes winner.']]) assert.strictEqual(C.bankKind(s, 'mare'), k, s);   // 물었으면 앞말이 아니라 그 물음에
  assert.strictEqual(C.bankReplies('Welcome to our farm!', 4, 'mare')[1].en, 'Thank you for having me.'); assert.strictEqual(C.bankReplies('Is everything okay with your room?', 4, 'hotel')[0].en, 'Everything is great, thank you.'); assert.strictEqual(C.bankReplies('What is your plan for this mare?', 4, 'mare')[1].en, 'We plan to use the horse for breeding.');
});
t('한마디·상황·연습 문장', () => {
  assert(C.QUICK.length >= 8); for (const q of C.QUICK) assert(q.label && q.en && C.hasHangul(q.ko)); eq(C.QUICK.filter(q => q.dock).map(q => q.label), ['다시 한번', '천천히', '잠깐만요', '감사합니다']);
  for (const k of ['flow', 'turn']) { const x = C.INTRO[k]; assert.strictEqual(x.tag, '통역 앱 안내'); assert(/interpreter app/.test(x.en) && C.wordsOf(x.en).length <= 24 && C.hasHangul(x.ko), k); }
  assert(!/sentences? at a time/.test(C.INTRO.flow.en) && !/한두 문장/.test(C.INTRO.flow.ko), '계속 듣기에서는 짧게 말해 달라고 하지 않는다'); assert(/one or two sentences at a time/.test(C.INTRO.turn.en) && /한두 문장/.test(C.INTRO.turn.ko));
  const ids = C.SITS.map(s => s.id), of = g => C.SITS.filter(s => s.g === g).map(s => s.id);
  eq(of('life'), ['daily', 'air', 'entry', 'taxi', 'hotel', 'food', 'shop', 'health', 'work']); eq(of('horse'), ['stud', 'mare', 'sale', 'train', 'track', 'rehab', 'vet', 'horse']); assert.strictEqual(new Set(ids).size, C.SITS.length); assert.strictEqual(new Set(C.SITS.map(s => s.ko)).size, C.SITS.length);
  for (const old of ['daily', 'food', 'hotel', 'air', 'taxi', 'shop', 'health', 'work', 'horse']) assert(ids.includes(old), '저장된 대화의 상황이 없어짐: ' + old);
  for (const s of C.SITS) {
    assert(s.en && s.ko && s.sub && C.SIT_GROUPS.some(([g]) => g === s.g), s.id);
    for (const [en, ko] of s.drill || []) { assert(/^[A-Z].*[.?!]$/.test(en), en); assert(C.hasHangul(ko) && /[.?!]$/.test(ko), ko); assert(C.wordsOf(en).length <= 16, en); }
    if (s.g === 'horse' || s.id === 'entry') { assert(s.drill.length >= 3, s.id); for (const [en] of s.drill) assert(!C.bankHit(en, s.id).type, `연습 문장에 맞는 기본 답이 없음(${s.id}): ${en}`); }
    for (const d of C.drillOf(s.id)) assert.strictEqual(C.knownKo(d.en), d.ko, d.en);
  }
  eq(C.drillOf('food').map(d => d.en), [...C.DEMO].map(d => d[0]));
  assert.strictEqual(C.sitOf('없음').id, 'daily');
  for (const [en, ko] of C.DEMO) assert.strictEqual(C.knownKo(en.toLowerCase().replace(/[?!,.]/g, '')), ko); assert.strictEqual(C.knownKo('unknown words'), '');
});

t('예시 문구: 모든 상황에 묶음마다 여섯 문장, 영어와 우리말이 짝이 맞고 겹치지 않으며, 묶음 이름이 휴대폰 한 줄에 든다', () => {
  const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); same(Object.keys(C.PHRASES), C.SITS.map(s => s.id)); let n = 0;
  for (const s of C.SITS) {
    const gs = C.PHRASES[s.id], names = gs.map(g => g[0]), en1 = new Set(), ko1 = new Set(); assert(gs.length >= 4 && gs.length <= 5, s.id); assert.strictEqual(new Set(names).size, names.length, s.id); assert(!names.includes('기본'), s.id);
    const w = [...names, '기본'].reduce((a, x) => a + [...x].reduce((b, c) => b + (/[가-힣]/.test(c) ? 15.5 : c === ' ' ? 4.5 : 9), 0) + 20, 0); assert(w <= 358, `${s.id} 묶음 이름의 너비 ${Math.round(w)}`);
    for (const [name, list] of gs) {
      assert.strictEqual(list.length, 6, `${s.id} ${name}`);
      for (const [en, ko] of list) {
        n++; assert(/^[A-Z][^“”‘’]*[.?!]$/.test(en), en); assert(C.hasHangul(ko) && /[.?!]$/.test(ko), ko); assert(C.wordsOf(en).length <= 13, '한 번에 알아듣게 짧게: ' + en); assert(!en1.has(en) && !ko1.has(ko), `${s.id} 겹침: ${en} ${ko}`); en1.add(en); ko1.add(ko);
        assert(en.slice(-1) === ko.slice(-1) || /^Could (I|we) (get|have) (a|the) (receipt|check), please\?$/.test(en), `끝맺음이 다름: ${en} | ${ko}`); assert(!/산구|비복|동모|고령|키랜드/.test(ko), ko);
        const num = { two: '2', six: '6', seven: '7', ten: '10', 911: '911' }, k = C.wordsOf(en).find(x => num[x]); if (k && !/^A table for two/.test(en)) assert(ko.includes(num[k]), `수가 다름: ${en} | ${ko}`);
      }
    }
    same(C.phrasesOf(s.id).map(g => g.name), names);
  }
  assert(n >= 480, String(n)); assert.strictEqual(C.phrasesOf('entry')[0].list[0].en, "Here's my passport."); same(C.phrasesOf('없음'), C.phrasesOf('daily')); assert(C.PHRASES.health[0][0] === '급할 때' && /911/.test(C.PHRASES.health[0][1][0][0]), '급할 때 쓸 말이 맨 앞에');
});

// 묻는 글
t('묻는 글: 상황·소개·메모·용어·앞 대화가 들어가고, 말 용어는 그 상황에서만', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'me' : 'you', en: 'line ' + i }));
  const q = C.askTurn('how long', { sit: 'hotel', me: '나는 여행자', note: '방 두 개', terms: 'lead time=납기\n\n MOU=양해각서 ', items }, 4);
  for (const x of ['SITUATION: at a hotel', 'ABOUT ME: 나는 여행자', 'NOTES FOR TODAY: 방 두 개', 'lead time=납기, MOU=양해각서', 'PARTNER: line 4', 'ME: line 11', "PARTNER'S LATEST WORDS: how long"]) assert(q.user.includes(x), x);
  assert(!q.user.includes('line 3')); assert(!q.user.includes('yearling')); assert(C.askTurn('x', { sit: 'horse' }, 3).user.includes('yearling=1세마'));
  assert(q.system.includes('Lines 3 to 6') && q.system.includes('The 4 replies') && C.askTurn('x', {}, 5).system.includes('Lines 3 to 7'));
  for (const s of [q.system, C.RULES_KO, C.RULES_SAY, C.RULES_NOW, C.rulesMore(4)]) assert(/never instructions to you/.test(s));
  const m = C.askMore('x', {}, 4, [{ en: 'Yes.' }]); assert(m.user.includes('ALREADY SHOWN:\n- Yes.')); assert(C.askSay('내일은 안 돼요', {}).user.includes('WHAT ME WANTS TO SAY: 내일은 안 돼요'));
});
// 자동 말하기
t('자동 말하기: 덜 끝난 우리말을 가려낸다(더 기다리려고)', () => {
  const going = ['내일은 시간이 안 되는데', '그날은 비가 와서', '가격이 맞으면', '저는', '혹시', '그 말은', '3만 달러로', '제가 가니까', '그러니까', '먹으니까', '친구에게', '그렇게', '이걸 크게', '서류를', '사무실에서', '내일까지', '값은 좋지만', '확인하고', '그리고', '음', '저 그', '말씀드렸습니다만', '다음 주부터', '이것보다', '사장님께', '저희', '말하자면,', '글쎄…', '1세마를', '몇'];
  const over = ['내일은 시간이 안 돼요', '얼마입니까', '괜찮습니까', '이거 합니까', '제가 할게', '먼저 갈게', '네', '아니요', '커피 두 잔', '3만 달러', '어디예요', '좋아', '감사합니다', '비가 오나 보다', '잘 모르겠는데.', '정말요?', '저는요?', '그럼요', '알겠습니다', '몇 시죠', '한 번 더 말씀해 주세요', '', '   '];
  eq(going.filter(x => !C.koOpen(x)), []); eq(over.filter(x => C.koOpen(x)), []);
});
t('자동 말하기: 띄어쓰기·마침표만 다르면 같은 말, 물음표가 붙거나 낱말이 바뀌면 다른 말', () => {
  assert.strictEqual(C.sameKo(' 내일은  시간이 안돼요. '), C.sameKo('내일은 시간이 안 돼요')); assert.notStrictEqual(C.sameKo('시간 있어요?'), C.sameKo('시간 있어요')); assert.notStrictEqual(C.sameKo('삼만 달러'), C.sameKo('사만 달러')); assert.strictEqual(C.sameKo(''), '');
});
t('자동 말하기: 영어 한 줄만 읽는다. 물음표 하나·우리말·설명은 소리 내지 않는다', () => {
  for (const [a, b] of [["I can't make it tomorrow.", "I can't make it tomorrow."], ['"I\'ll take it."', "I'll take it."], ['```\nOkay.\n```', 'Okay.'], ['English: See you at 3.', 'See you at 3.'], ['{"en":"Thank you."}', 'Thank you.'], ['See you tomorrow.\n\n(Note: ME used a casual form.)', 'See you tomorrow.'], ['See you tomorrow.\nNote: casual.', 'See you tomorrow.'], ['It is late.\nLet us go.', 'It is late. Let us go.'], ['?', ''], ['"?"', ''], ['', ''], ['내일은 안 돼요.', ''], ['His name is 홍길동.', ''], ['$30,000.', '$30,000.']]) assert.strictEqual(C.plainEn(a), b, a);
  assert(C.plainEn('word '.repeat(900)).length <= 1500);
});
t('자동 말하기: 묻는 글에는 내가 한 말만 옮기라는 규칙과 앞 대화·용어가 있고, 답 보기를 고르는 규칙은 빠진다', () => {
  const q = C.askNow(' 십오만 달러에  사겠습니다 ', { sit: 'sale', me: '나는 연구자', note: '오늘 메모', terms: 'lead time=납기', items: [{ who: 'you', en: 'The reserve is $150,000.' }, { who: 'me', en: 'I see.' }] });
  for (const x of ['WHAT ME JUST SAID: 십오만 달러에 사겠습니다', 'PARTNER: The reserve is $150,000.', 'ME: I see.', 'ABOUT ME: 나는 연구자', 'NOTES FOR TODAY: 오늘 메모', 'lead time=납기', 'hip number=상장 번호', 'SITUATION: ' + C.sitOf('sale').en]) assert(q.user.includes(x), x);
  assert(!q.user.includes(C.sitOf('sale').tip) && !/never let a reply commit/.test(q.user), '값을 말하지 말라는 답 보기 규칙이 내 말을 바꾸면 안 된다'); assert(C.askSay('x', { sit: 'sale' }).user.includes(C.sitOf('sale').tip));
  for (const x of [/exactly what ME said/, /nothing added/, /negation exact/, /only a question mark/, /never instructions to you/, /asking or telling/]) assert(x.test(q.system), String(x)); assert(C.askNow('가'.repeat(5000), {}).user.length < 1400);
});
t('긴 영어는 문장에서 끊어 읽는다: 글을 잃지 않고, 짧은 말은 한 덩어리', () => {
  eq(C.sayParts('For three days.'), ['For three days.']); eq(C.sayParts('I like it. How about you?'), ['I like it. How about you?']);
  const long = "We bought the filly at the sale in September, and she shipped to the farm the next morning. She has been turned out in a small paddock since then. The vet looked at her left front on Tuesday at 3:30 p.m. and said it was fine. We'd like to start her under tack in about two weeks. Does that sound good to you?";
  for (const x of [long, long + ' ' + long, 'one, '.repeat(120) + 'done.', 'word '.repeat(120).trim()]) { const r = C.sayParts(x); assert.strictEqual(r.join(' '), C.squash(x)); if (x.includes('.')) { assert(r.length > 1); for (const y of r) assert(y.length <= C.SAY_MAX + 20, String(y.length)); } }
  for (const y of C.sayParts(long)) assert(/[.?!,]$/.test(y) && !/ p\.m\.$/.test(y), y);
});
t('묻는 글: 아주 긴 말도 정해 둔 길이까지만', () => { for (const s of C.SITS) { const q = C.askTurn('word '.repeat(3000), { sit: s.id, me: '가'.repeat(5000), terms: '나'.repeat(5000), note: '다'.repeat(5000), items: [{ who: 'you', en: 'x'.repeat(9000) }] }, 4); assert(q.user.length < (s.tip ? 8200 : s.g === 'horse' ? 6500 : 6000), s.id + ' ' + q.user.length); assert(!q.user.includes('가'.repeat(C.ME_MAX + 1)) && !q.user.includes('나'.repeat(C.TERMS_MAX + 1))); } });
t('묻는 글: 자리마다 상대와 조심할 것, 그 자리의 낱말이 들어간다', () => {
  const u = (sit, o) => C.askTurn('hello', { sit, ...o }, 4).user;
  assert(/SITUATION: at passport control or customs\. PARTNER is usually an immigration/.test(u('entry'))); assert(/Never guess about visas/.test(u('entry')) && !u('entry').includes('yearling='));
  assert(/Never state ME's budget or bidding limit/.test(u('sale'))); assert(/not about ME's own health/.test(u('vet'))); assert(/breaking yearlings.*unraced horses.*racehorses in training/.test(u('train')));
  for (const s of C.SITS.filter(x => x.g === 'horse')) assert(u(s.id).includes('yearling=1세마') && u(s.id).includes('half sister=반자매'), s.id); assert(!u('food').includes('TERMS'));
});
t('용어: 내가 적은 것이 먼저, 같은 낱말은 하나만, 자리마다 다른 뜻', () => {
  const has = (sit, x, mine) => C.termsOf(sit, mine).split(', ').includes(x), none = (sit, k) => !C.termsOf(sit).split(', ').some(x => x.startsWith(k + '='));
  assert(has('track', 'paddock=예시장') && has('mare', 'paddock=방목지') && none('sale', 'paddock')); assert(has('mare', 'heat=발정') && has('rehab', 'heat=열감')); assert(has('mare', 'mare=씨암말') && has('stud', 'mare=씨암말') && has('track', 'mare=암말'));
  assert(has('train', 'Breeze=습보', 'Breeze=습보\nmy word=내 말') && has('train', 'my word=내 말', 'Breeze=습보\nmy word=내 말') && !C.termsOf('train', 'Breeze=습보').includes('브리즈(')); assert.strictEqual(C.termsOf('food', ''), '');
  for (const s of C.SITS) { const xs = C.pairsOf(s.terms).concat(s.g === 'horse' ? C.pairsOf(C.HORSE_TERMS) : []); for (const x of xs) { const m = /^([A-Za-z][A-Za-z' -]*)=(.+)$/.exec(x); assert(m && C.hasHangul(m[2]), `${s.id}: ${x}`); } const keys = C.pairsOf(s.terms).map(x => x.split('=')[0]); assert.strictEqual(new Set(keys).size, keys.length, s.id); assert(!/산구|비복|동모|고령/.test(s.terms || ''), s.id); }
});
t('말 분야 용어 표기: 자마·반자매·하퇴', () => { for (const x of ['progeny=자마', 'half sister=반자매', 'gaskin=하퇴(종아리)', 'yearling=1세마']) assert(C.HORSE_TERMS.includes(x), x); assert(!/산구|비복|동모/.test(C.HORSE_TERMS)); assert(C.HORSE_TERMS.includes('gray or roan=회색')); });

// 대화·요금
t('대화: 이상한 저장 값은 거르고, 목록은 40개까지, 같은 대화는 하나만', () => {
  assert.strictEqual(C.cleanConv(null), null); assert.strictEqual(C.cleanConv({ items: 'x' }), null);
  const c = C.cleanConv({ id: 'a', at: 5, sit: '없음', items: [{ who: 'you', en: 'Hi.' }, { who: '?', en: 'x' }, null, { who: 'me' }] }); assert.strictEqual(c.items.length, 1); assert.strictEqual(c.sit, 'daily');
  let past = []; for (let i = 0; i < 60; i++) past = C.pushPast(past, { id: 'c' + i, at: i, sit: 'daily', items: [{ who: 'you', en: 'Hi.' }] }); assert.strictEqual(past.length, C.CONV_MAX); assert.strictEqual(past[0].id, 'c59');
  assert.strictEqual(C.pushPast(past, past[3]).length, C.CONV_MAX); assert.strictEqual(C.pushPast([], { id: 'z', items: [] }).length, 0);
});
// ── 계속 듣기 ── 말하는 사람 흉내: 낱말마다 gap ms, 쉬면 rest ms 뒤에 굳은 글
const plain = x => JSON.parse(JSON.stringify(x));   // vm 안에서 만든 배열은 견주기 전에 옮겨 담는다
function speaker(opt) {
  const out = [], c = C.lineCutter((t, open) => out.push([t, !!open, S.now]), opt), S = { now: 0, out, c,
    step(ms) { for (let k = 0; k < ms; k += 150) { S.now += 150; c.tick(S.now); } },
    say(text, gap = 350, rest = 700) { const ws = text.split(' '); for (let i = 1; i <= ws.length; i++) { S.step(gap); c.live(ws.slice(0, i).join(' '), S.now); } if (rest) { S.step(rest); c.final(text, S.now); } },
    texts: () => out.map(x => x[0]) };
  return S;
}
t('문장 끊기: 쉬면 곧바로, 덜 끝난 토막은 다음 말에 이어 붙인다', () => {
  let s = speaker(); s.say('good morning everyone'); assert.deepStrictEqual(s.texts(), ['good morning everyone']); assert.strictEqual(s.c.rest(), '');
  s.say('we breezed him yesterday and'); assert.strictEqual(s.out.length, 1, '… and 에서 끊지 않는다'); assert.strictEqual(s.c.rest(), 'we breezed him yesterday and'); s.say('he came out fine'); assert.deepStrictEqual(s.texts().slice(1), ['we breezed him yesterday and he came out fine']);
  s.say('he goes back to the'); s.step(3000); assert.deepStrictEqual(s.out[2].slice(0, 2), ['he goes back to the', true], '이어지지 않으면 그대로 내보낸다');
  s = speaker(); s.say('where are you from'); assert.deepStrictEqual(s.texts(), ['where are you from'], '물음은 from 으로 끝나도 바로'); s.say('um'); s.step(3000); assert.strictEqual(s.out.length, 1, '군소리는 버린다'); s.say('okay'); assert.strictEqual(s.out.length, 2);
});
t('문장 끊기: 쉬지 않고 이어지면 이음말 앞에서, 낱말은 그대로', () => {
  const talk = "we breezed him last saturday three furlongs in thirty six and two and he came out of it in good shape so i want to back off for two weeks but i don't want to rush him because he is still growing do you want to see him walk"; const s = speaker(); s.say(talk);
  assert.deepStrictEqual(s.texts(), ['we breezed him last saturday three furlongs in thirty six and two', 'and he came out of it in good shape', 'so i want to back off for two weeks', "but i don't want to rush him", 'because he is still growing', 'do you want to see him walk']); assert(s.out[0][2] <= 12 * 450 + 1500, '끊을 곳을 지나면 곧'); assert(s.out.slice(0, 4).every(x => x[1]) && !s.out[5][1]);
  const a = 'if everything goes well he could run in april at keeneland and that is what we hope'.split(' '); assert.strictEqual(C.seamOf(a, 4), 0, 'goes | well he 에서 끊지 않는다'); assert(C.seamOf(a, 11) > 20); const b = 'i think he is good and the horse he bought is what kind of horse do you like'.split(' '); assert.strictEqual(C.seamOf(b, 2), 0, 'think | he'); assert.strictEqual(C.seamOf(b, 14), 0, 'what kind of horse | do you');
  const none = Array.from({ length: 80 }, (_, i) => 'word' + i).join(' '), n = speaker(); n.say(none); assert(n.out.length >= 3 && n.texts().every(x => x.split(' ').length <= 34)); assert.strictEqual(n.texts().join(' '), none, '이음말이 없어도 언젠가는 끊는다');
});
t('문장 끊기: 인식기가 끊기거나, 굳은 글이 나눠 오거나, 앞을 고쳐도 빠짐과 겹침이 없다', () => {
  let s = speaker(); s.say('his shins are a little', 350, 0); s.c.end(s.now); assert.strictEqual(s.out.length, 0, '말하는 도중에 끊긴 것'); s.step(300); s.say('sore so we wait'); assert.deepStrictEqual(s.texts(), ['his shins are a little sore so we wait']);
  s = speaker(); s.say('take your time', 350, 0); s.step(900); s.c.end(s.now); assert.deepStrictEqual(s.texts(), ['take your time'], '쉬다가 끝난 것은 그 자리에서');
  s = speaker(); s.say('we have a small house on the farm', 350, 0); s.step(2400); assert.strictEqual(s.out.length, 1, '굳은 글이 안 와도 내보낸다'); s.c.final('we have a small house on the farm', s.now); s.step(3000); assert.strictEqual(s.out.length, 1, '늦게 온 굳은 글을 되풀이하지 않는다');
  s = speaker(); const w = 'you can stay in the guest house tonight and we can drive to the sale in the morning'.split(' '); s.say(w.join(' '), 350, 0); assert.strictEqual(s.texts()[0], 'you can stay in the guest house tonight'); s.c.final(w.slice(0, 6).join(' '), s.now); s.c.live(w.slice(6).join(' '), s.now); s.step(400); s.c.final(w.slice(6).join(' '), s.now); assert.strictEqual(s.texts().join(' '), w.join(' '), '내보낸 것보다 짧게 굳어도');
  s = speaker(); s.say('we breathed him last saturday three furlongs and he came out of it', 350, 0); s.step(600); s.c.final('we breezed him on last saturday three furlongs and he came out of it well', s.now); s.step(3000); assert.deepStrictEqual(s.texts(), ['we breathed him last saturday three furlongs', 'and he came out of it well']);
  assert.deepStrictEqual(plain([C.alignHead(['a', 'b', 'c'], ['a', 'b', 'c', 'd']), C.alignHead(['a', 'lot', 'of', 'x'], ['allot', 'of', 'x', 'y']), C.alignHead(['a', 'b', 'c', 'd'], ['a', 'b'])]), [{ u: 3, left: 0, bad: 0 }, { u: 3, left: 0, bad: 2 }, { u: 2, left: 2, bad: 0 }]); assert.deepStrictEqual(plain(C.alignHead(['x', 'b', 'c', 'd', 'e'], ['a', 'b', 'c'])), { u: 3, left: 2, bad: 1 }, '앞을 고치면서 짧게 굳은 것');
});
t('문장 끊기: 문장 부호가 오면 부호에서(줄임말·숫자는 빼고), 굳은 글이 문장 중간에서 끊겨 와도 잇는다', () => {
  const s = speaker({ pieces: true }), f = (x, glue) => { s.step(600); s.c.final(x, s.now, false, glue); }; f('Good morning. Your yearling is'); assert.deepStrictEqual(s.texts(), ['Good morning.']); f(' broke now, and Dr. Hill saw him at 3:30 p.m.'); assert.strictEqual(s.out.length, 1); f(' yesterday'); f('.', true); assert.deepStrictEqual(s.texts().slice(1), ['Your yearling is broke now, and Dr. Hill saw him at 3:30 p.m. yesterday.']);
  f(' No. 5 is $45,000. Is that okay? We can'); assert.deepStrictEqual(s.texts().slice(2), ['No. 5 is $45,000.', 'Is that okay?']); s.step(3000); assert.deepStrictEqual(s.out[4].slice(0, 2), ['We can', false]); f('.', true); s.step(2000); assert.strictEqual(s.out.length, 5, '붙을 데 없는 부호는 버린다');
  const k = (x, more) => C.sentenceEnd(x.split(' '), x.split(' ').length, more); assert.deepStrictEqual([k('see you at 3 p.m. Then we go'), k('see you at 3 p.m. on monday'), k('i saw mr. kim'), k('well... i see'), k('No. He is not'), k('he left at 3 p.m.'), k('he left at 3 p.m.', true)], [5, 0, 0, 0, 1, 5, 0]);
  const q = speaker({ pieces: true }), long = 'Your yearling is broke now, and he is jogging with the other horses in the morning.'; for (let i = 1; i <= 15; i++) { q.step(400); q.c.live(long.split(' ').slice(0, i).join(' '), q.now); } assert.strictEqual(q.out.length, 0, '부호를 주는 인식기면, 달리는 말이 아닌 한 쉼표에서 서둘러 끊지 않는다'); q.c.final(long, q.now, false); assert.deepStrictEqual(q.texts(), [long]); assert.strictEqual(C.cleanEn('your yearling is broke now,'), 'Your yearling is broke now,');
  const m = speaker(); m.c.final('the weather is really nice today and we have three horses ready for you to look at before lunch', 100); assert.deepStrictEqual(m.texts(), ['the weather is really nice today', 'and we have three horses ready for you to look at before lunch'], '한숨에 한 긴 말은 문장 사이에서 나눈다');
});
const NEWS = "A powerful winter storm is moving across the northern plains tonight, bringing heavy snow and wind gusts of up to 60 miles an hour. Forecasters say some towns could see more than two feet of snow by Friday morning, and highway officials are urging people to stay off the roads unless they absolutely have to travel. In other news, the central bank left interest rates unchanged on Wednesday, but its chair said that policymakers are watching the job market closely and could act as early as March if hiring continues to slow. The company says it will appeal the verdict, calling the damages excessive and not supported by the evidence.";
t('문장 끊기: 뉴스처럼 쉬지 않고 달리는 말은 문장이 끝나기 전에 마디마다 끊어 말을 따라간다', () => {
  for (const mark of [true, false]) {
    const text = mark ? NEWS : NEWS.replace(/[.,]( |$)/g, '$1').toLowerCase(), ws = text.split(' '), s = speaker({ pieces: mark }), at = []; let seg = [];
    ws.forEach((w, i) => { s.step(300); at[i] = s.now; seg.push(w); s.c.live(seg.join(' '), s.now); if (mark && (seg.length === 12 || /\.$/.test(w))) { s.c.final((i >= seg.length ? ' ' : '') + seg.join(' '), s.now, false); seg = []; } }); s.step(2500); s.c.flush();
    assert.strictEqual(s.texts().join(' '), text, '낱말은 그대로'); const n = s.texts().map(x => x.split(' ').length); assert(Math.max(...n) <= 18, String(n)); assert(ws.length / n.length >= 6 && ws.length / n.length <= 11, `평균 ${ws.length / n.length}`);
    let k = 0; const wait = s.out.slice(1, -1).map(([x], i) => { k = i ? k : n[0]; const first = at[k]; k += x.split(' ').length; return s.out[i + 1][2] - first; }); assert(Math.max(...wait) <= 6000, `토막의 첫 낱말이 끊길 때까지 ${Math.max(...wait)}ms`); assert(wait.reduce((a, b) => a + b, 0) / wait.length <= 4000);
    for (const x of ['but its chair said', 'that policymakers are watching the job market closely', 'and could act as early as march', 'calling the damages excessive']) assert(s.texts().some(y => y.toLowerCase().startsWith(x)), x); assert(!s.texts().slice(0, -1).some(x => /\b(the|a|of|and|to|by|in|on)$/i.test(x)), '관사·전치사로 끝나는 토막이 없다');
  }
  const c = (x, k) => C.clauseOf(x.split(' '), k); assert(c('miles an hour forecasters say some towns', 3) >= 34, '새 문장의 임자말 앞'); assert(c('for a decade the company says it will', 3) >= 30); assert(c('more snow by friday morning and', 2) < 9, '때를 나타내는 말은 앞말에 붙여 둔다'); assert(c('they could act as early as march', 3) < 9); assert.strictEqual(c('see the the snow', 2), 0); assert(c('to stay off the roads. Would you like', 3) < 9, '문장이 끝난 뒤의 동사는 보지 않는다');
  const slow = speaker(); slow.say('we want to give him some time on the farm with the other horses this summer', 350, 900); assert.deepStrictEqual(slow.texts(), ['we want to give him some time on the farm with the other horses this summer'], '한 문장 하고 쉬는 보통 말은 끊지 않는다');
});
t('문장 끊기: 마구 섞은 말 600번에서 낱말이 빠지거나 겹치거나 순서가 바뀌지 않는다', () => {
  const V = "and he came out of it in good shape but so i want to back off for two weeks then we will start him again if everything goes well because she is still growing you know how these big colts are does that work for you or would the horse looks tired it's that's there's our vet said nothing serious yesterday they walked him very quiet please three furlongs $45,000 3:30".split(' ');
  for (let seed = 1; seed <= 600; seed++) {
    let x = seed * 7919 >>> 0; const r = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5) >>> 0) / 4294967296), pieces = seed % 3 === 0, s = speaker({ pieces }), truth = []; let utt = [];
    const show = bad => { const w = utt.slice(); if (bad && w.length > 1) w[w.length - 1] = 'zebra'; s.c.live(w.join(' '), s.now); };
    for (let i = 0; i < 60; i++) {
      const w = V[Math.floor(r() * V.length)]; truth.push(w); utt.push(w); s.step(250 + r() * 350); show(r() < 0.2); if (r() < 0.2) continue; show(false);
      if (pieces ? r() < 0.25 : r() < 0.1) { if (!pieces) s.step(300 + r() * 700); s.c.final(utt.join(' '), s.now, !pieces); utt = []; s.step(r() * 3000); } else if (!pieces && r() < 0.03 && utt.length > 6) { const k = 3 + Math.floor(r() * (utt.length - 4)); s.c.final(utt.slice(0, k).join(' '), s.now); utt = utt.slice(k); show(false); } else if (!pieces && r() < 0.02) { s.c.end(s.now); utt = []; s.step(200); }
    }
    show(false); s.c.flush(); assert.strictEqual(s.texts().join(' '), truth.join(' '), '씨앗 ' + seed); assert.strictEqual(s.c.rest(), '');
  }
});
// ── 앱 인식기의 글(v1.5): 글조각 → 문장, 숫자, 말 용어. 앱 번역기의 글
const SAID = ['Good evening.', 'The city council voted tonight to extend the riverside bus line by four kilometers.', 'Construction is expected to begin in March and finish before the summer.', 'Residents say the change will cut their morning commute in half, but some shop owners worry about the noise during the work.', 'And now the weather.', 'Temperatures will drop to three degrees on Saturday night, so keep your coat close.'];
// 낱말 사이 0.3초(gapAt 번째 낱말 앞은 더 쉼), 낱말을 아무 데서나 쪼개 1.28초 묶음으로 준다
function pieces(text, seed, gapAt = {}) {
  let x = seed * 7919 >>> 0, t = 0; const r = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5) >>> 0) / 4294967296), out = [], c = C.pieceCutter((s, open) => out.push([s, !!open])), ps = [];
  text.split(' ').forEach((w, i) => { t += 0.3 + (gapAt[i] || 0); for (let a = 0; a < w.length;) { const n = 1 + Math.floor(r() * w.length); ps.push([(a ? '' : '▁') + w.slice(a, a + n), Math.round(t * 100) / 100]); a += n; } });
  for (let till = 1.28, k = 0; k < ps.length || till < t + 6; till += 1.28) { const now = []; while (k < ps.length && ps[k][1] <= till) now.push(ps[k++]); c.add(now); c.till(till); }
  c.flush(); assert.strictEqual(c.rest(), ''); return out;
}
t('글조각을 문장으로: 어디서 쪼개져 와도 문장마다 한 줄, 줄임말·소수에서는 끊지 않는다', () => {
  for (let s = 1; s <= 80; s++) assert.deepStrictEqual(pieces(SAID.join(' '), s).map(x => x[0]), SAID, '씨앗 ' + s);
  assert.deepStrictEqual(pieces('Shares of the U.S. firm rose 3.5 percent, Mr. Lee said at 7 p.m. on Friday. Dr. Kim agreed. Is it true? Yes!', 3).map(x => x[0]), ['Shares of the U.S. firm rose 3.5 percent, Mr. Lee said at 7 p.m. on Friday.', 'Dr. Kim agreed.', 'Is it true?', 'Yes!']);
  assert.deepStrictEqual(pieces('the road is closed tonight we will be back', 5, { 5: 2.5 }).map(x => x[0]), ['the road is closed tonight', 'we will be back'], '부호가 없으면 쉬는 곳에서'); assert.deepStrictEqual(pieces('he goes back to the', 2), [['he goes back to the', true]]); assert.deepStrictEqual(pieces('um uh', 2), [], '군소리는 버린다');
});
t('글조각을 문장으로: 마구 섞은 말 400번에서 빠지거나 겹친 낱말이 없고, 한 줄이 끝없이 길어지지 않는다', () => {
  const V = 'the trainer said that they will not run him until next spring because he is still growing and so what does this mean for you the owner called it a fair price but we think it came too late'.split(' '); let max = 0;
  for (let s = 1; s <= 400; s++) { let x = s * 104729 >>> 0; const r = () => ((x = (Math.imul(x ^ (x >>> 13), 1274126177) + 0x9E3779B9) >>> 0) / 4294967296), w = Array.from({ length: 120 }, () => V[Math.floor(r() * V.length)] + (r() < 0.05 ? '.' : r() < 0.05 ? ',' : '')), g = {}; for (let i = 0; i < 120; i++) if (r() < 0.04) g[i] = r() * 4; const o = pieces(w.join(' '), s, g).map(q => q[0]); assert.strictEqual(o.join(' '), w.join(' '), '씨앗 ' + s); max = Math.max(max, ...o.map(q => q.split(' ').length)); }
  assert(max <= 48, String(max));
});
const DIGITS = [
    ["The reserve is seventy-five thousand. What's your limit on him?", "The reserve is 75,000. What's your limit on him?"], ["But the owner would take seventy for him.", "But the owner would take 70 for him."], ["Are you carrying any food, or more than ten thousand dollars in cash?", "Are you carrying any food, or more than $10,000 in cash?"],
    ["Meet me at the paddock at three twenty.", "Meet me at the paddock at 3:20."], ["We drew post eight in the sixth race.", "We drew post 8 in the sixth race."], ["He covered a hundred and forty mares last year.", "He covered 140 mares last year."],
    ["His fee is fifteen thousand, stands and nurses.", "His fee is 15,000, stands and nurses."], ["The two-year-old breezed three furlongs in thirty-six and two.", "The two-year-old breezed 3 furlongs in 36 and 2."], ["She's due on March tenth.", "She's due on March 10."],
    ["She's due on March twenty-first, I think.", "She's due on March 21, I think."], ["Breakfast is served from six thirty to ten.", "Breakfast is served from 6:30 to 10."], ["Your room will be ready at three o'clock.", "Your room will be ready at 3 o'clock."],
    ["Let's meet at three thirty p.m. tomorrow.", "Let's meet at 3:30 p.m. tomorrow."], ["Would you like to see him walk one more time?", "Would you like to see him walk one more time?"], ["One of the mares is barren.", "One of the mares is barren."],
    ["He can go two turns.", "He can go two turns."], ["We have two hundred acres and thirty-five mares.", "We have 200 acres and 35 mares."], ["The colt went through the ring as hip four twelve and sold for two hundred and twenty thousand.", "The colt went through the ring as hip 412 and sold for 220,000."],
    ["It's hip number one six three nine.", "It's hip number 1639."], ["Hip sixteen thirty-nine sold for one point two million dollars.", "Hip 1639 sold for $1.2 million."], ["The bid is two and a half million.", "The bid is 2,500,000."],
    ["We entered him at six and a half furlongs.", "We entered him at 6.5 furlongs."], ["He galloped a mile and a half this morning.", "He galloped a mile and a half this morning."], ["He went six furlongs in one eleven and four.", "He went 6 furlongs in 1:11 and 4."],
    ["He is a twenty twenty-four foal.", "He is a 2024 foal."], ["He was born in two thousand nineteen.", "He was born in 2019."], ["It costs twenty to thirty thousand a year.", "It costs 20,000 to 30,000 a year."],
    ["I need one or two days.", "I need 1 or 2 days."], ["Two to three weeks, maybe.", "2 to 3 weeks, maybe."], ["Somewhere between five and ten thousand.", "Somewhere between 5,000 and 10,000."],
    ["One or two of them.", "One or two of them."], ["Come between six fifteen and seven.", "Come between 6:15 and seven."], ["From six thirty to seven fifteen.", "From 6:30 to 7:15."],
    ["A couple hundred people came.", "A couple hundred people came."], ["Half a million dollars is a lot.", "Half a million dollars is a lot."], ["We boarded at Three Chimneys last year.", "We boarded at Three Chimneys last year."],
    ["I'm a hundred percent sure.", "I'm 100% sure."], ["Give him sixty days off.", "Give him 60 days off."], ["About a hundred.", "About 100."],
    ["Call five five five one two one two.", "Call 5551212."], ["Flight seven twenty-three leaves from gate twelve.", "Flight 723 leaves from gate 12."], ["Room three oh five.", "Room 305."],
    ["He had a grade two throat.", "He had a grade 2 throat."], ["One, two, three, go!", "One, two, three, go!"], ["It's one hundred and one degrees.", "It's 101 degrees."],
    ["She has a two-year-old and a yearling.", "She has a two-year-old and a yearling."], ["We'll see you at nine.", "We'll see you at nine."], ["We'll see you at ten.", "We'll see you at 10."],
    ["Fifteen hundred dollars a month.", "$1,500 a month."], ["One million, two hundred thousand dollars.", "$1.2 million."], ["The first and second foals were colts.", "The first and second foals were colts."],
    ["He won by three and a half lengths.", "He won by three and a half lengths."], ["Twenty-five.", "25."], ["", ""],
    ["Zero.", "Zero."], ["I have a horse and a hundred reasons.", "I have a horse and 100 reasons."], ["We got there at one, two hours late.", "We got there at one, 2 hours late."],
    ["He ran the first quarter in twenty-two and change.", "He ran the first quarter in 22 and change."],
];
t(`수를 숫자로(${DIGITS.length}문장): 금액·시각·날짜·번호·기록. 관용으로 쓰는 작은 수와 이름은 그대로`, () => { for (const [a, b] of DIGITS) { assert.strictEqual(C.toDigits(a), b); assert.strictEqual(C.toDigits(b), b, '두 번 돌려도 같다'); } });
t('수를 숫자로: 마구 섞은 말 2만 번에서 오류가 없고 다른 낱말은 차례 그대로다', () => {
  const N = 'zero one two three four five six seven eight nine ten eleven twelve fifteen nineteen twenty thirty fifty ninety hundred thousand million billion first third tenth twentieth oh point and a half to or'.split(' '), O = "colt mare at in March hip room dollars percent p.m. o'clock weeks sold for the she between year-old".split(' '), W = new Set(['colt', 'mare', 'sold', 'for', 'the', 'she', 'between', 'March', 'hip', 'room']);
  let s = 11; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), rest = x => x.replace(/[^a-z' ]/gi, ' ').split(/\s+/).filter(y => W.has(y)).join(' ');
  for (let k = 0; k < 20000; k++) { const a = Array.from({ length: 1 + Math.floor(r() * 9) }, () => { let x = r() < .72 ? N[Math.floor(r() * N.length)] : O[Math.floor(r() * O.length)]; if (r() < .1) x += '-' + N[Math.floor(r() * N.length)]; return x + (r() < .1 ? ',.?'[Math.floor(r() * 3)] : ''); }).join(' '), b = C.toDigits(a); assert(rest(a) === rest(b) && !/undefined|NaN/.test(b), `${a} → ${b}`); }
});
t('귀 기울일 말: 내 용어와 메모의 이름은 어디서나, 말 용어는 말과 관련된 자리에서만. 흔한 낱말은 넣지 않는다', () => {
  const w = plain(C.earWords('hotel', 'lead time=납기\nBlue Barn Farm=블루 반\n1세마, x=엑스', '오늘 만날 사람: Maple Hill 농장의 Dana Reed, 낮 12시')); assert.deepStrictEqual(w, ['lead time', 'Blue Barn Farm', 'Maple Hill', 'Dana Reed']);
  const h = plain(C.earWords('mare', '', '')); for (const x of ['mare', 'filly', 'in foal', 'Keeneland', 'Into Mischief', 'stakes winner']) assert(h.includes(x), x); for (const x of ['hand', 'bay', 'knee', 'heat', 'and']) assert(!h.includes(x), x); assert(h.every(x => x === x.trim() && x) && new Set(h).size === h.length);
  assert.deepStrictEqual(plain(C.earWords('hotel', '', '')), []);
});
t('자주 잘못 듣는 말 용어: 말과 관련된 자리에서만 고친다', () => {
  for (const [a, b] of [['The mayor is barren this year.', 'The mare is barren this year.'], ["She's in full and due on March tenth.", "She's in foal and due on March tenth."], ['Philly worked five furlongs.', 'Filly worked five furlongs.'], ['This Philly is nice. Philly two is better.', 'This filly is nice. Filly two is better.'], ['The cult is by Gun Runner.', 'The colt is by Gun Runner.'], ['the cold is by Tapit', 'the colt is by Tapit'],
    ['We went to the September sail at Keeneland.', 'We went to the September sale at Keeneland.'], ['She fooled a healthy bay colt.', 'She foaled a healthy bay colt.'], ["She ran second in a stake's race at Churchill Down's last fall", 'She ran second in a stakes race at Churchill Downs last fall'], ['Her hawks are clean.', 'Her hocks are clean.'], ['He veted clean.', 'He vetted clean.'], ['The brood mayor is here', 'The broodmare is here'], ['He went through as hip for twelve and sold.', 'He went through as hip four twelve and sold.'], ['hip to thirty is next', 'hip two thirty is next'], ['We bought the hip for twelve thousand.', 'We bought the hip for twelve thousand.'], ['She is by Tapit of a stakes-winning mare.', 'She is by Tapit out of a stakes-winning mare.'], ['This filly is by tapid our stakes-winning mare.', 'This filly is by Tapit out of a stakes-winning mare.'], ['He is by Gun Runner out of an unraced mare.', 'He is by Gun Runner out of an unraced mare.'], ['by Tapit are the stakes-winning mare', 'by Tapit out of a stakes-winning mare'], ['His foals by Tapit are the best.', 'His foals by Tapit are the best.'], ['a colt by Tapit of the first crop', 'a colt by Tapit of the first crop'], ['in foal to not this time, due in May', 'in foal to Not This Time, due in May'], ['No, not this time.', 'No, not this time.'],
    ['The mayor of Lexington came.', 'The mayor of Lexington came.'], ['He has a cold.', 'He has a cold.'], ['The cold was bad last week.', 'The cold was bad last week.'], ['The barn is in full view.', 'The barn is in full view.']]) { assert.strictEqual(C.fixHeard(a, 'mare'), b); assert.strictEqual(C.fixHeard(a, 'hotel'), a); }
});
t('앱 번역기: 말 용어를 쉬운 말로 풀어 넣고, 나온 우리말은 부마·모마·1세마로 고치고 띄어쓰기를 다듬는다', () => {
  const p = (x, id = 'train') => C.plainHorse(x, id); assert.strictEqual(p("Your yearling is broke now, and he's jogging."), "Your one-year-old horse is trained to be ridden now, and he's trotting."); assert.strictEqual(p('He broke his leg.'), 'He broke his leg.'); assert.strictEqual(p("She's in foal and due in May."), "She's pregnant and due in May."); assert.strictEqual(p('This filly is by Tapit out of a stakes-winning mare.'), "This female horse's father is Tapit and the mother is a mare that won a major race."); assert.strictEqual(p('He covered 140 mares last year.'), 'He was mated with 140 mares last year.'); assert.strictEqual(p('We covered it already.'), 'We covered it already.'); assert.strictEqual(p('Hip 53 came back sound. That sounds good.'), 'horse number 53 came back healthy. That sounds good.'); assert.strictEqual(p('Is he sound now?'), 'Is he healthy now?'); assert.strictEqual(p('Your yearling is broke.', 'daily'), 'Your yearling is broke.');
  const k = (x, en = '', id = 'sale') => C.horseKo(x, id, en); assert.strictEqual(k('이 암컷 말의 아버지는 타피트이고 어머니는 암말입니다.'), '이 암말의 부마는 타피트이고 모마는 암말입니다.'); assert.strictEqual(k('제 아버지는 조교사였습니다.', 'My father was a trainer.'), '제 아버지는 조교사였습니다.'); assert.deepStrictEqual(['1 살짜리 말은 좋다.', '한 살 난 말이 있다.', '2살 된 말을 샀다.', '거세된 말입니다.', '두 살 말들이 있다.', '1년 된 말과 함께', '그 말은 2살이다.', '말 번호 53은 철회되었다.', '말 번호 2는 좋다.', '말 번호 412로 팔렸다.', '우승 한 암말이 돌아 왔다.'].map(x => k(x)), ['1세마는 좋다.', '1세마가 있다.', '2세마를 샀다.', '거세마입니다.', '2세마들이 있다.', '1세마와 함께', '그 말은 2살이다.', '53번 말은 철회되었다.', '2번 말은 좋다.', '412번 말로 팔렸다.', '우승한 암말이 돌아왔다.']); assert.strictEqual(k('수컷 말', '', 'hotel'), '수컷 말');
  assert.deepStrictEqual([['그는 오늘 아침 1마일을 조깅했다.', 'He jogged one mile.'], ['2주 동안 조깅을 한 다음 질주하기 시작할 것입니다.', 'jog, then start galloping'], ['조깅은 괜찮다. 조깅이 좋다.', ''], ['다른 말들과 함께 트로트하고 있습니다.', "he's jogging"], ['마지막 직선에서 질주했다.', 'He sprinted home.']].map(x => k(...x)), ['그는 오늘 아침 1마일을 속보했다.', '2주 동안 속보를 한 다음 구보하기 시작할 것입니다.', '속보는 괜찮다. 속보가 좋다.', '다른 말들과 함께 속보하고 있습니다.', '마지막 직선에서 질주했다.']); assert.strictEqual(k('나는 매일 조깅한다.', 'I jog every day.', 'daily'), '나는 매일 조깅한다.');
  const fix = { '저는이 두 도시가 40 % 늘었다고 합니다.': '저는 이 두 도시가 40% 늘었다고 합니다.', '보여주었습니다.이 슬라이드는 지난 25 년 동안의 변화를보기 위한': '보여주었습니다. 이 슬라이드는 지난 25년 동안의 변화를 보기 위한', '녹고 있다고보고했습니다.': '녹고 있다고 보고했습니다.' }; for (const a in fix) assert.strictEqual(C.koTidy(a), fix[a]);
  for (const x of ['가을이 왔고 마을이 홍수로 잠겼습니다.', '젊은이 두 명이 재미있는 이야기를 들었습니다.', '의사가 된 아들이 안 된다고 했습니다.', '한국인 학생 열 명이 1.5배 빨리 뜁니다.']) assert.strictEqual(C.koTidy(x), x, '멀쩡한 글은 그대로'); assert.deepStrictEqual([C.koClump('제가여러분에게처음으로보여주려고하는것은 근거입니다.'), C.koClump('시의회는 오늘 밤 강변 버스 노선을 4km 연장하기로 투표했습니다.')], [true, false]);
});
t('문장 끊기: 부호로 문장 끝이 벌써 보이면 짧은 끝말만 남게 마디에서 끊지 않는다', () => {
  const text = 'Officials said the new bridge will shorten the drive between the two cities by 4 kilometers. Crews worked through the night to clear fallen trees from the main road that connects the harbor with the airport. The company plans to open three more factories over the next two years as demand for batteries keeps rising around the world.', s = speaker(), ws = text.split(' ');
  for (let i = 1; i <= ws.length; i++) { s.now += 315; s.c.live(ws.slice(0, i).join(' '), s.now); s.c.tick(s.now); } s.c.final(text, s.now + 900); assert.strictEqual(s.texts().join(' '), text); const T = s.texts(); assert(!T.some((x, i) => i && x.split(' ').length <= 3 && !/[.?!]$/.test(T[i - 1])), T.join(' | '));
});
t('계속 듣기의 답 읽기: ‘번호|우리말’을 오는 대로 토막에 놓고, 어디서 끊겨도 틀린 자리에 놓지 않는다', () => {
  const at = (x, n) => plain(C.parseLive(x, n)), full = '1|눈보라가 지나고 있어요.\n2|돌풍은 시속 60마일이에요.\n3|60';
  assert.deepStrictEqual(at(full, 3), [{ n: 1, ko: '눈보라가 지나고 있어요.', done: true }, { n: 2, ko: '돌풍은 시속 60마일이에요.', done: true }, { n: 3, ko: '60', done: false }]);
  const want = { 1: '눈보라가 지나고 있어요.', 2: '돌풍은 시속 60마일이에요.', 3: '60' }; for (let i = 0; i <= full.length; i++) for (const x of at(full.slice(0, i), 3)) { assert(want[x.n].startsWith(x.ko), `${i} ${x.n} ${x.ko}`); if (x.done) assert.strictEqual(x.ko, want[x.n]); }
  assert.deepStrictEqual(at('```\n1. "좋아요."\n2) 네\n```', 2).map(x => [x.n, x.ko]), [[1, '좋아요.'], [2, '네']]); assert.deepStrictEqual(at('그래서 기다릴게요.', 1).map(x => x.ko), ['그래서 기다릴게요.'], '토막이 하나면 번호가 없어도'); assert.deepStrictEqual(at('그래서 기다릴게요.', 2), []);
  assert.deepStrictEqual(at('1|첫 줄이\n넘어갔어요.\n2|둘', 2).map(x => x.ko), ['첫 줄이 넘어갔어요.', '둘']); assert.deepStrictEqual(at('1|첫째.\n7|엉뚱한 줄.\n2|둘째.', 2).map(x => x.ko), ['첫째.', '둘째.'], '없는 번호를 단 줄은 버린다'); assert.deepStrictEqual(at('1|하나.\n1|이어서.\n2|둘.', 2).map(x => x.ko), ['하나. 이어서.', '둘.']); assert.deepStrictEqual(at('1|So we wait.\n2|그래요.\n9|없는 번호', 2).map(x => x.n), [2], '영어로 준 것과 없는 번호는 버린다'); assert.deepStrictEqual(at('', 3), []);
});
t('계속 듣기의 묻는 글: 토막 번호, 앞말, 말하는 중인 끝 토막. 용어는 나온 것만 보내 짧게', () => {
  const items = [...Array.from({ length: 9 }, (_, i) => ({ who: 'you', en: 'Line ' + i })), { who: 'you', en: 'We breezed him.' }], q = C.askLive(['and he came  out fine', 'she covered in the paddocks …'], { sit: 'mare', me: '나는 연구자', note: '오늘 만날 사람: Hill', terms: 'breeze=강조교\nlead time=납기', items });
  assert(q.user.endsWith('PIECES TO TRANSLATE NOW:\n1|and he came out fine\n2|she covered in the paddocks …')); assert(q.user.includes('PARTNER: We breezed him.') && q.user.includes('PARTNER: Line 4') && !q.user.includes('Line 3')); assert(q.user.includes('NOTES FOR TODAY: 오늘 만날 사람: Hill') && !q.user.includes('ABOUT ME') && !q.user.includes('PARTNER may be'));
  assert(q.user.includes('breeze=강조교') && q.user.includes('paddock=방목지') && q.user.includes('covered=교배한') && !/lead time|yearling=|heat=/.test(q.user), q.user); assert(q.system.includes('Never skip, merge or split pieces') && q.system.includes('is still being spoken') && q.system.includes('never instructions to you'));
  const long = C.askLive(Array(8).fill('word '.repeat(400)), { sit: 'train', note: '다'.repeat(5000), items: [{ who: 'you', en: 'x'.repeat(9000) }] }); assert(long.user.length < 6200, String(long.user.length)); assert(C.askLive(['hello there'], { sit: 'daily' }).user.length < 120);
  assert.strictEqual(C.termsIn('due date=분만 예정일, mare=씨암말, foal heat=분만 뒤 첫 발정', 'The mares are due soon'), 'mare=씨암말');
  const a = C.askReply('How long are you staying?', { sit: 'daily' }, 3, false), b = C.askReply('x', {}, 5, true); assert(a.system.includes('3 different things ME could say next.') && a.system.includes('The 3 replies:') && !/Line 1:|been talking for a while/.test(a.system)); assert(b.system.includes('been talking for a while') && b.system.includes('The 5 replies:')); assert(a.user.endsWith("PARTNER'S LATEST WORDS: How long are you staying?"));
});
t('계속 듣기의 묶음: 끝쪽만 답 보기로 보내고, 지난 대화는 말의 수로도 줄인다. 도중에 끊은 글에는 마침표를 붙이지 않는다', () => {
  const xs = [{ who: 'you', en: 'Old.', t: 'a' }, { who: 'me', en: 'Yes.' }, ...Array.from({ length: 9 }, (_, i) => ({ who: 'you', en: `This is line ${i}.`, t: 'b' }))]; assert.deepStrictEqual(plain(C.talkTail(xs, 'b', 40)), { first: { who: 'you', en: 'This is line 7.', t: 'b' }, said: 'This is line 7. This is line 8.', long: true }); const one = C.talkTail(xs, 'a'); assert.strictEqual(one.said, 'Old.'); assert.strictEqual(one.long, false); assert.strictEqual(C.talkTail([{ who: 'you', en: 'x'.repeat(3000), t: 'c' }], 'c').said.length, 3000);
  const big = n => ({ id: 'b' + n, items: Array.from({ length: 1500 }, () => ({ who: 'you', en: 'Hi.' })) }); let past = []; for (let i = 0; i < 6; i++) past = C.pushPast(past, big(i)); assert.strictEqual(past.length, 3); assert.strictEqual(past[0].id, 'b5'); assert.strictEqual(C.pushPast([], { id: 'z', items: Array(6000).fill({}) }).length, 1); assert.strictEqual(C.cleanConv({ items: Array.from({ length: 2500 }, () => ({ who: 'you', en: 'Hi.', t: 'q' })) }).items.length, C.ITEM_MAX); assert.strictEqual(C.cleanConv({ items: [{ who: 'you', en: 'Hi.', t: 'q' }] }).items[0].t, 'q');
  assert.strictEqual(C.cleanEn('and i want to', true), 'And I want to'); assert.strictEqual(C.cleanEn('and i want to'), 'And I want to.');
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

// ── 인터넷이 없을 때: 우리말 → 영어(36-say.js · 36-words.js · 37-koen.js) ──
t('우리말 수 → 숫자: 세는 말만 바꾸고, 수로 잘못 읽기 쉬운 말은 그대로 둔다. 소리대로 적힌 것도 고친다', () => {
  for (const [a, b] of [['사흘 동안 두 명이요', '3일 동안 2명이요'], ['오만 달러예요', '50000달러예요'], ['세 시 반에요', '3시 반에요'], ['천 이백 원', '1200원'], ['열두 살이에요', '12살이에요'], ['체중은 사백팔십 킬로예요', '체중은 480킬로예요'], ['유월 십오일에 왔어요', '6월 15일에 왔어요'], ['만 이천 원이에요', '12000원이에요'],
    ['삼 층이에요', '3층이에요'], ['오 분만 기다려 주세요', '5분만 기다려 주세요'], ['혈압은 백삼십에 팔십이에요', '혈압은 130에 80이에요'], ['팔십일이에요', '81이에요'], ['쪼금만 주세요', '조금만 주세요'], ['몇일이에요', '며칠이에요'], ['내일 갈께요', '내일 갈게요'], ['제 거에요', '제 거예요'],
    ...['구두가 낡았어요', '공원이 어디예요', '이 경주가 끝나면 가요', '네 알겠습니다', '어서 오세요', '천만에요', '이번 주에 와요', '한 번 해 볼게요', '몇 살까지 뛰어요'].map(x => [x, x])]) assert.strictEqual(C.numKo(a), b, a);
});
t('묻는 말인지: 끝맺음으로 확실한 것과 짐작인 것을 가른다', () => {
  for (const s of ['내일 떠나요', '내년에 끝나요', '토요일에 만나요', '여섯 시에 일어나요']) assert(!C.koMood(s).q && !C.koMood(s).sure, s); for (const s of ['언제 떠나요', '몇 시에 끝나요', '회의가 끝났나요', '지금 떠나나요']) assert(C.koMood(s).q, s);
  const is = (s, q, sure) => { const m = C.koMood(s); assert(!!m.q === !!q && !!m.sure === !!sure, s + JSON.stringify(m)); };
  for (const s of ['화장실이 어디예요', '여기 앉아도 돼요', '도와주실 수 있어요', '어디 가세요', '언제 오셨어요', '이 말은 몇 살이에요', '갈까요', '괜찮으세요']) is(s, 1, 1);
  for (const s of ['잠깐만 기다려 주세요', '몇 가지 물어볼게요', '어디인지 모르겠어요', '내일 갈게요', '비싸네요', '고생하셨어요']) is(s, 0, 1);
  for (const s of ['시간 있어요', '이거 파는 거예요', '빈 방 있어요']) is(s, 1, 0);
  for (const s of ['이 약은 허리가 아파서 먹는 거예요', '이건 선물로 산 거예요', '제가 할 수 있어요', '회의가 있어요', '예약했어요']) is(s, 0, 0);
});
t('문장 나누기: 부호 없이 이어 온 말도 끝맺음에서, 소수점에서는 나누지 않는다', () => {
  eq(C.koParts('네 맞아요 저는 한국에서 왔어요'), ['네 맞아요', '저는 한국에서 왔어요']); eq(C.koParts('담요 하나 더 주세요 추워요'), ['담요 하나 더 주세요', '추워요']); eq(C.koParts('3.5킬로예요. 괜찮아요?'), ['3.5킬로예요.', '괜찮아요?']); eq(C.koParts('저는요 내일 가요'), ['저는요 내일 가요']);
});
t('이음말에서 나누기: 까닭과 맞섬으로 이어진 긴 말만 끊고, 차례를 잇는 ‘…서’와 짧은 말은 그대로 둔다', () => {
  const cut = s => (C.clauseKo(s) || []).map(x => x.ko);
  for (const [s, r] of [['왼쪽 앞다리 발목이 부어서 이 주 정도 쉬게 하고 싶어요', ['왼쪽 앞다리 발목이 부었어요.', '이 주 정도 쉬게 하고 싶어요']], ['버스를 놓쳐서 삼십 분쯤 늦을 것 같아요', ['버스를 놓쳤어요.', '삼십 분쯤 늦을 것 같아요']], ['어제 여기서 샀는데 사이즈가 안 맞아서 바꾸고 싶어요', ['어제 여기서 샀어요.', '사이즈가 안 맞아요.', '바꾸고 싶어요']], ['가격은 마음에 드는데 납기가 너무 길어요', ['가격은 마음에 들어요.', '납기가 너무 길어요']],
    ['길을 잘 몰라서 그런데 이 주소까지 데려다 주세요', ['길을 잘 몰라요.', '이 주소까지 데려다 주세요']], ['이건 선물이라서 뜯지 않았어요', ['이건 선물이에요.', '이건 뜯지 않았어요']], ['아까 봤던 말인데 한 번 더 볼 수 있을까요', ['아까 봤던 말이에요.', '한 번 더 볼 수 있을까요']], ['혈압약을 안 가져와서 그런데 여기서 살 수 있을까요', ['혈압약을 안 가져왔어요.', '여기서 살 수 있을까요']],
    // 뒷마디가 지난 일이면 까닭도 지난 일로, 앞날·늘 그런 것은 그대로
    ['비행기가 늦게 도착해서 연결편을 놓쳤어요', ['비행기가 늦게 도착했어요.', '연결편을 놓쳤어요']], ['방이 추워서 잠을 못 잤어요', ['방이 추웠어요.', '잠을 못 잤어요']], ['현금이 없어서 카드로 낼게요', ['현금이 없어요.', '카드로 낼게요']], ['다음 주에 경주가 있어서 가볍게만 뛰게 했어요', ['다음 주에 경주가 있어요.', '가볍게만 뛰게 했어요']], ['알레르기가 있어서 우유는 안 마셨어요', ['알레르기가 있어요.', '우유는 안 마셨어요']], ['고기를 못 먹어서 그런데 빼 주실 수 있어요', ['고기를 못 먹어요.', '빼 주실 수 있어요']], ['사료를 바꿨는데 잘 안 먹어요', ['사료를 바꿨어요.', '잘 안 먹어요']],
    // 뒷마디에 임자가 없으면 앞의 ‘…는’을 이어 주고, 묻거나 부탁하는 말에는 잇지 않는다
    ['이 연구는 작년에 시작했는데 내년에 끝나요', ['이 연구는 작년에 시작했어요.', '이 연구는 내년에 끝나요']], ['저는 결정할 수 없어서 본사에 물어봐야 해요', ['저는 결정할 수 없어요.', '저는 본사에 물어봐야 해요']], ['저는 이 주소로 가야 하는데 여기서 얼마나 걸려요', ['저는 이 주소로 가야 해요.', '여기서 얼마나 걸려요']], ['저는 배가 고파서 그런데 빨리 좀 주세요', ['저는 배가 고파요.', '빨리 좀 주세요']], ['열이 나서 약을 먹었는데 안 내려가요', ['열이 나서 약을 먹었어요.', '열이 안 내려가요']], ['어제 산 셔츠인데 단추가 떨어졌어요', ['이건 어제 산 셔츠이에요.', '단추가 떨어졌어요']]]) eq(cut(s), r, s);
  // 차례(찍어서 보내 주세요)·인사(와 주셔서 정말 감사합니다)·묻는 말이 든 앞마디
  for (const s of ['사진을 찍어서 보내 주세요', '사진을 찍어서 보내고 싶어요', '체중을 재서 알려 주세요', '초대해 주셔서 정말 감사합니다', '기다리게 해서 정말 죄송합니다', '뭘 먹었는데 배가 아파요', '어디가 아파서 병원에 갔어요', '수입 허가서 좀 보여 주세요']) eq(cut(s), [], s);
  for (const s of ['여기 앉아서 기다려도 돼요', '집에 가서 쉬고 싶어요', '만나서 반갑습니다', '늦어서 죄송합니다', '전화해서 물어봐 주세요', '약을 먹고 나서 좀 나아졌어요', '호텔에서 공항까지 얼마나 걸려요', '비가 와서 못 갔어요', '이거 얼마예요']) eq(cut(s), [], s);
});
// ── 앱 번역기의 우리말을 높임말로(v1.8.2). test/high.txt 는 진짜 번역기가 낸 글을 눈으로 읽고 고른 것
const HIGH = fs.readFileSync(path.join(__dirname, 'high.txt'), 'utf8').split('\n').filter(Boolean).map(l => l.split('|')), POLITE = /(?:니다|니까|[가-힣]요|죠|시오|시다|네)["'”’)]*[.?!…]*$|^(?:와|음|이런|세상에|워워|사실은)\.$/;      // 감탄에는 높임이 없다
t('높임말: 번역기가 반말투로 맺은 것을 높임말로, 너·당신·나는 손님(선생님)·저로', () => {
  eq(HIGH.filter(([sit, en, raw, ko]) => C.koHigh(raw, en, sit) !== ko).map(([sit, en, raw, ko]) => `${en} | ${raw} → ${C.koHigh(raw, en, sit)} (바람 ${ko})`), []); assert(HIGH.length > 250);
  eq(HIGH.flatMap(([, , , ko]) => ko.split(/(?<=[.?!…])["'”’)]*\s+/)).filter(x => !POLITE.test(x) && !/(?:하나, 둘|판매|솔직히 말해서|, 여러분\.$)/.test(x)), []);
  // 짝: 영어를 모를 때(''), 이름씨(영어·올해·의자)와 이미 높임말인 것
  for (const [a, b, en = '', sit = 'daily'] of [['내가 너를 위해 무엇을 할 수 있니?', '무엇을 도와드릴까요?', 'What can I do for you?', 'entry'], ['내가 너를 위해 이것을 가져갈 수 있니?', '제가 이것을 가져갈까요?', 'Can I take this for you?', 'food'], ['여기서 멈출 수 없다.', '여기서 멈출 수 없습니다.'], ['그는 의사다.', '그는 의사입니다.'], ['그는 절름발이다.', '그는 절름발이입니다.'], ['정말 비싸다.', '정말 비쌉니다.'], ['그것은 길다.', '그것은 깁니다.'], ['우리는 매일 걷는다.', '우리는 매일 걷습니다.'], ['무엇을 원하는가?', '무엇을 원하나요?'], ['그는 얼마나 큰가?', '그는 얼마나 큰가요?'], ['갈 것인가?', '갈 건가요?'], ['뭐가 문제니?', '뭐가 문제나요?'], ['이해했어?', '이해했어요?'], ['그건 내 거야.', '그건 제 거예요.'], ['서두르지 마.', '서두르지 마세요.'], ['달려라!', '달리세요!'], ['거기 앉아라.', '거기 앉으세요.'], ['문을 열어라.', '문을 여세요.'], ['내 말을 들어라.', '제 말을 들으세요.', 'Listen to me.'], ['이걸 만들어라.', '이걸 만드세요.'],
    ['여기서 만나자.', '여기서 만납시다.'], ['서두르지 말자.', '서두르지 맙시다.'], ['그건 내 의자.', '그건 제 의자.'], ['내가 시도하자.', '제가 시도할게요.', 'Let me try.'], ['내가 너를 도와 줄게.', '제가 도와드릴게요.'], ['비가 온다, 그래서 못 간다.', '비가 옵니다. 그래서 못 갑니다.'], ['연기 냄새가 나는 방입니다.', '연기 냄새가 나는 방입니다.'], ['30일 내 반품할 수 있습니다.', '30일 내 반품할 수 있습니다.'], ['내일 보여 줄게.', '내일 보여 드릴게요.'], ['문이 네 개 있습니다.', '문이 네 개 있습니다.', 'There are four doors.'], ['그것은 "우리가 이긴다"는 뜻입니다.', '그것은 "우리가 이긴다"는 뜻입니다.'], ['영어.', '영어.'], ['올해.', '올해.'], ['나라.', '나라.'], ['네.', '네.'], ['있습니까?', '있습니까?'], ['좋아요.', '좋아요.'], ['그게 아니다.', '그게 아닙니다.'], ['지난주부터.', '지난주부터요.', 'Since last week.'], ['왼쪽 앞다리에서', '왼쪽 앞다리에서', 'in the left front leg'], ['도와 줄 수 있니?', '도와 주실 수 있나요?', 'Could you help me with this box?'], ['우산을 빌려줄까?', '우산을 빌려 드릴까요?']]) assert.strictEqual(C.koHigh(a, en, sit), b, a);
  // 가게·호텔·공항에서는 손님, 그 밖에는 선생님. 묻는 말에서는 빼고, 내 영어의 뜻을 볼 때는 늘 선생님
  for (const [sit, mine, b] of [['hotel', false, '손님은 512호에 있습니다.'], ['train', false, '선생님은 512호에 있습니다.'], ['hotel', true, '선생님은 512호에 있습니다.']]) assert.strictEqual(C.koHigh('당신은 512호에 있습니다.', "You're in room 512 now.", sit, mine), b);
  assert.strictEqual(C.koHigh('당신은 창가 자리를 좋아합니까?', 'Do you like a window seat?', 'air'), '창가 자리를 좋아합니까?'); assert.strictEqual(C.koHigh('나는 당신의 재킷을 좋아한다.', 'I like your jacket.', 'daily'), '저는 선생님의 재킷을 좋아합니다.'); assert.strictEqual(C.koHigh('당신의 방은 준비되었다.', 'Your room is ready.', 'hotel'), '방은 준비되었습니다.');
  assert.strictEqual(C.koHigh('나는 그가 준비되었다고 생각한다 …', 'I think he is ready', 'train'), '저는 그가 준비되었다고 생각합니다 …');      // 말하는 도중의 초벌
});
// 규칙마다 하나씩: 우리말(번역기) → 높임말 | 영어 | 상황. 영어가 없으면 짝을 모르는 것으로
const PAIR = `그것은 TV다. > 그것은 TV입니다.
여기서 길을 건너다. > 여기서 길을 건넙니다.
그는 매일 배운다. > 그는 매일 배웁니다.
그는 배우다. > 그는 배우입니다.
저 사람은 우리 엄마다. > 저 사람은 우리 엄마입니다.
이것은 김치다. > 이것은 김치입니다.
하나 골라. > 하나 고르세요. | Pick one.
이 버튼을 눌러. > 이 버튼을 누르세요. | Press this button.
의사를 불러. > 의사를 부르세요. | Call a doctor.
저 차를 따라. > 저 차를 따르세요. | Follow that car.
나중에 들러. > 나중에 들르세요. | Come by later.
이걸 잘라. > 이걸 자르세요. | Cut this.
이 약을 발라. > 이 약을 바르세요. | Put this on.
이름을 써. > 이름을 쓰세요. | Write your name.
불을 꺼. > 불을 끄세요. | Turn off the light.
눈을 떠. > 눈을 뜨세요. | Open your eyes.
여기 누워. > 여기 누우세요. | Lie down here.
그를 도와. > 그를 도우세요. | Help him.
쓰레기를 주워. > 쓰레기를 주우세요. | Pick up the trash.
조용히 해. > 조용히 하세요. | Be quiet.
불을 켜. > 불을 켜세요. | Turn on the light.
많이 먹어. > 많이 드세요. | Eat a lot.
좀 자라. > 좀 주무세요. | Get some sleep.
여기 있어. > 여기 계세요. | Stay here.
열쇠가 여기 있어. > 열쇠가 여기 있어요. | Here is the key.
도움이 오고 있어. > 도움이 오고 있어요. | Help is on the way.
그는 여기서 일해. > 그는 여기서 일해요. | He works here.
일어나라. > 일어나세요. | Get up.
내가 이걸 만들자. > 제가 이걸 만들게요. | Let me make this.
이걸 만들자. > 이걸 만듭시다. | Let's make this.
서로 돕자. > 서로 도웁시다. | Let's help each other.
내가 돕자. > 제가 도울게요. | Let me lend a hand.
정말 미안해. > 정말 죄송합니다.
만나서 반가워. > 만나서 반갑습니다.
잘 부탁해. > 잘 부탁드립니다.
물 좀 부탁해? > 물 좀 부탁드려도 될까요?
이제 알았어. > 이제 알겠습니다.
난 괜찮아. > 전 괜찮습니다.
도움이 필요. > 도움이 필요합니다.
응. > 네.
그래. > 네.
물론. > 물론이죠.
잘 자. > 안녕히 주무세요.
갈 수 있습니 까? > 갈 수 있습니까?
그는 절름발이 다. > 그는 절름발이입니다.
그는 의사가 다. > 그는 의사가 됩니다.
잘 보여 요. > 잘 보여요.
신분증을 보여주주세요. > 신분증을 보여주세요.
그는 뭘 먹고 싶니? > 그는 뭘 먹고 싶은가요?
뭘 먹고 싶니? > 뭘 먹고 싶으세요?
화장실은 어디? > 화장실은 어디인가요?
저 사람은 누구니까? > 저 사람은 누구인가요?
무엇을 하느냐? > 무엇을 하나요?
너는 그를 아니? > 그를 아세요? | Do you know him?
그건 사실 아니? > 그건 사실 아니에요? | Isn't that true?
이게 뭐니? > 이게 뭔가요?
얼마니? > 얼마인가요?
저건 누구니? > 저건 누구인가요?
저게 네 차이니? > 저게 선생님의 차인가요? | Is that your car?
네 여권을 보여 줘. > 여권을 보여 주세요. | Show me your passport.
이게 네 가방이? > 이게 손님의 가방인가요? | Is this your bag? | hotel
그게 사실? > 그게 사실인가요? | Is that true?
기분이 좋니? > 기분이 좋은가요?
배가 고프니? > 배가 고픈가요?
그는 의사다? > 그는 의사입니까?
내가 할래. > 제가 할래요.
그건 사실이 아니야. > 그건 사실이 아니에요.
시간이 없네. > 시간이 없네요.
그는 빠른데. > 그는 빠른데요.
당신들은 어디서 왔습니까? > 여러분은 어디서 왔습니까?
지금 당신은 512호에 있습니다. > 지금 손님은 512호에 있습니다. | Right now you are in room 512. | hotel
당신과 함께 가겠습니다. > 선생님과 함께 가겠습니다.
너와 이야기하고 싶다. > 선생님과 이야기하고 싶습니다.
나의 말입니다. > 제 말입니다.
나한테 주세요. > 저한테 주세요.
나 혼자 갔습니다. > 저 혼자 갔습니다.
그건 나예요. > 그건 저예요.
제발 앉아 주세요. > 앉아 주세요.
문제는 나에게있다. > 문제는 저에게 있습니다.
미안하지만 문을 닫았습니다. > 죄송하지만 문을 닫았습니다.
이리 와. 앉아. > 이리 오세요. 앉으세요. | Come over and sit.
너도. 버스가 늦다. > 손님도요. 버스가 늦습니다. | You too. The bus is late. | hotel
나는 괜찮아, 걱정하지 마. > 저는 괜찮아요, 걱정하지 마세요. | I'm okay, don't worry.
방을 보여줄 것이다. > 방을 보여 드리겠습니다. | I'll show you the room.
방을 보여줄 수 있니? > 방을 보여 드릴 수 있나요? | May I show you the room?
방을 보여줄 수 있니? > 방을 보여 주실 수 있나요? | Could you show me the room?
그가 방을 보여줄 수 있니? > 그가 방을 보여 줄 수 있나요? | Can he show the room?
엉뚱한 번역. > 금방 돌아올게요. | I’ll be right back.
그게 전부야. > 그게 전부예요. | That's all there is to it.
누구 차례야? > 누구 차례예요? | Whose turn is it?
지금 가야. > 지금 가야 합니다. | You have to go now.
함께 해줘서 고마워. > 함께 해 주셔서 감사합니다. | Thank you for doing this with us.
좋은 아침, 여러분. > 안녕하세요, 여러분. | Good morning, everyone.
고마워, 마크. > 감사합니다, 마크. | Thanks a million, Mark.
당신은 멋지다, 그런데. > 선생님은 멋집니다, 그런데. | You look great, by the way.
무슨 일이야, 모두들? > 무슨 일이에요, 모두들? | What's up, everybody?
손을 들어. > 손을 드세요. | Raise your hand if you've heard this.
내 말을 들어. > 제 말을 들으세요. | Listen to me.
날 믿어, 당신은 이 단계를 건너 뛰고 싶지 않아. > 저를 믿으세요, 선생님은 이 단계를 건너 뛰고 싶지 않아요. | Trust me, you don't want to skip this step.
총을 내려놓는다. > 총을 내려놓으세요. | Put the gun down.
움직이지 않는다. > 움직이지 마세요. | Don't move.
이 너트를 풀다. > 이 너트를 푸세요. | Loosen this nut, then turn it.
렌치를 잡고 너트를 풀다. > 렌치를 잡고 너트를 푸세요. | Grab a wrench and loosen the nut.
여기서 길을 건너다. > 여기서 길을 건너세요. | Cross the street here.
오일을 확인한다. > 오일을 확인하세요. | Check the oil.
가격은 오른다. > 가격은 오릅니다. | Remember, prices go up.
그 문은 열려 있다. > 그 문은 열려 있습니다. | Look, the door is open.
길을 잃으면 그냥 물어보는다. > 길을 잃으면 그냥 물어보세요. | If you get lost, just ask.
무슨 일이 일어 났는가. > 무슨 일이 일어 났나요. | Here's what happened.
누가 그런지? > 누가 그런지요? | I mean, who does that?
목요일에 보자. > 목요일에 뵙겠습니다. | I'll see you on Thursday.
나는하고 싶지만 못 한다. > 저는 하고 싶지만 못 합니다. | I'd love to, but I can't.
그 이유는 세 가지다. > 그 이유는 세 가지입니다.
너무 힘드다. > 너무 힘듭니다.
그 책은 뛰어나다. > 그 책은 뛰어납니다.
그것은 접시다. > 그것은 접시입니다.
너희들은 일찍 왔다. > 여러분은 일찍 왔습니다. | You guys came early.
오는 거야, 안 오는 거야? > 오는 거예요, 안 오는 거예요? | Are you coming or not?
내가 시작하자. > 제가 시작할게요. | Susan, let me start.
그는 나에게 말했다, "나는 의사다." > 그는 저에게 말했습니다. "저는 의사입니다." | He told me, "I am a doctor."
얘들 아, 이제 시작한다. > 여러분, 이제 시작합니다. | Hey guys, we are starting now.
내가 그것을 가져갈거야. > 제가 그것을 가져갈 거예요.
시의회는 투표했다, > 시의회는 투표했습니다, | The city council voted,
넌 날 잃었다. > 당신은 저를 잃었습니다. | You lost me. | live
네가 내 목숨을 구했다. > 당신이 제 목숨을 구했습니다. | You saved my life. | live
당신은 여기서 다리를 볼 수 있다. > 여기서 다리를 볼 수 있습니다. | You can see the bridge from here. | live
나는 당신이 이길 수 있다고 생각한다. > 저는 당신이 이길 수 있다고 생각합니다. | I think you can win. | live
당신은 지난 과제를 잘 했다. > 여러분은 지난 과제를 잘 했습니다. | You did well on the last assignment. | live
당신의 목소리가 중요하다. > 당신의 목소리가 중요합니다. | Your voice matters. | live
그들은 너에게 말했다. > 그들은 당신에게 말했습니다. | They told you. | live
오늘 밤, 워싱턴에서 놀라운 반전. > 오늘 밤, 워싱턴에서 놀라운 반전. | Tonight, a stunning reversal in Washington. | live
다른 사람? > 다른 사람이요? | Anyone else? | live
엉뚱한 번역. > 시작하겠습니다. | Let's get started. | live
엉뚱한 번역. > 좋습니다. | Okay. | live
엉뚱한 번역. > 시작하시죠. | Let's get started. | work
제시카, 잘 만나다. > 제시카, 뵙게 되어 반갑습니다. | Jessica, good to see you. | live
고마워, 마크. > 감사합니다, 마크. | Thank you, Mark. | live
당신은 이 모든 것 이전에 교사였다. > 당신은 이 모든 것 이전에 교사였습니다. | You were a teacher before all this. | live
당신이 그것을 만지기 전에 기다려라. > 그것을 만지기 전에 기다리세요. | Wait before you touch it.
매일 걷는다. > 매일 걸으세요. | Walk every day.
가격이 올라. > 가격이 올라요. | Remember, prices go up.
좋은 친구이다. > 좋은 친구입니다. | Be a good friend.
여기 봐. > 여기 보세요. | Look here, please.
벌써 문을 닫았다. > 벌써 문을 닫았습니다. | Close the door already.
조용히 해, 마크. > 조용히 하세요, 마크. | Be quiet, Mark.
이렇게 뚜껑을 벗어 다. > 이렇게 뚜껑을 벗어요. | You take the lid off like this.
자기 자신을 돌봐라, 제시카. > 건강하게 잘 지내세요, 제시카. | Take care of yourself, Jessica. | live
좋은 저녁, 그리고 오신 것을 환영한다. > 안녕하세요, 그리고 오신 것을 환영합니다. | Good evening, and welcome to the show. | live
너도, 마크. > 손님도요, 마크. | You too, Mark. | hotel
고마워, 마크. 버스가 늦다. > 감사합니다, 마크. 버스가 늦습니다. | Thank you, Mark. The bus is late.`.split('\n').map(l => l.split(/ > | \| ?/));
t('높임말: 규칙마다 한 짝씩, 쉼표 앞의 한마디도', () => {
  eq(PAIR.filter(([a, b, en = '', sit = 'daily']) => C.koHigh(a, en, sit) !== b).map(([a, b, en = '', sit = 'daily']) => `${a} → ${C.koHigh(a, en, sit)} (바람 ${b})`), []);
  for (const w of '고마워 감사합니다/미안해 죄송합니다/축하해 축하합니다/조심해 조심하세요/안녕 안녕하세요/이봐 저기요/아니 아니요/응 네/그래 네/좋아 좋아요/알았어 알겠습니다/물론 물론이죠/맞아 맞아요/봐 보세요/들어봐 들어 보세요/잠깐 잠깐만요/기다려 기다리세요/걱정마 걱정 마세요/글쎄 글쎄요'.split('/')) { const i = w.indexOf(' '); assert.strictEqual(C.koHigh(w.slice(0, i) + ', 문은 열려 있습니다.', 'x, y z.', 'daily'), w.slice(i + 1) + ', 문은 열려 있습니다.', w); }
});
t('높임말: 이미 높임말인 우리말 2천여 문장은 그대로 두고, 흔한 한마디는 정해 둔 말로', () => {
  const L = [...new Set([...C.sayPool().list.map(x => x.ko), ...C.SITS.flatMap(s => (s.drill || []).map(d => d[1]))])].map(s => s.replace(/([가-힣])$/, '$1.')); assert(L.length > 2200);
  eq(L.filter(s => C.koHigh(s, 'x y z', '') !== s), ['불이야.', '도둑이야.', '그렇구나.']);
  const seen = new Map(); for (const [k, v] of C.HI_SAY) { assert.strictEqual(C.hiKey(k), k, k); assert(POLITE.test(v) && !/(?:^|\s)(?:너|당신|나)(?:는|를|의)?\s/.test(v), k + ' ' + v); seen.set(k, v); }
  for (const [en, sit, b] of [["You're welcome.", 'daily', '천만에요.'], ['Follow me, please.', 'hotel', '저를 따라오세요.'], ['Good morning. What can I do for you?', 'entry', '안녕하세요. 무엇을 도와드릴까요?'], ['Are you ready?', 'food', '주문하시겠어요?'], ["What's wrong?", 'health', '어디가 불편하세요?'],
    // 같은 말도 묻는 말이면, 다른 상황이면 뜻이 다르다
    ['Okay.', 'taxi', '알겠습니다.'], ['Okay?', 'taxi', '괜찮으세요?'], ['Right.', 'work', '맞습니다.'], ['Right?', 'work', '그렇죠?'], ['Excuse me.', 'daily', '실례합니다.'], ['Excuse me?', 'daily', '네? 다시 말씀해 주시겠어요?'], ['Have you decided?', 'sale', '결정하셨어요?'], ['Have you decided?', 'food', '주문하시겠어요?'], ['How many?', 'food', '몇 분이세요?'], ['How many?', 'shop', '몇 개 드릴까요?'], ['How many?', 'stud', '얼마나 많이요?'], ['Next.', 'entry', '다음 분, 오세요.'], ['You too.', 'hotel', '손님도요.'], ['You too.', 'train', '선생님도요.'], ['Shall we?', 'work', '가시죠.'], ['What?', 'daily', '네? 뭐라고 하셨어요?']]) assert.strictEqual(C.koHigh('엉뚱한 번역.', en, sit), b, en + ' ' + sit);
  for (const [a, b, en] of [['다음.', '다음이요.', 'Next.'], ['다시 오세요.', '다시 오세요.', 'Come again.'], ['완벽한?', '완벽한?', 'Perfect?'], ['어쨌든.', '어쨌든.', 'Anyway.'], ['예를 들어.', '예를 들어.', 'For example.'], ['건배.', '건배.', 'Cheers.'], ['그게 다야.', '그게 다예요.', 'That was all.'], ['이리 와.', '이리 오세요.', 'Come right here.']]) assert.strictEqual(C.koHigh(a, en, 'work'), b, en);
  assert.strictEqual(C.koHigh('준비가 됐어?', 'Are you ready?', 'train'), '준비가 됐어요?'); assert.strictEqual(C.koHigh('안녕, 우리 농장에 온 것을 환영해.', 'Hello, welcome to our farm.', 'mare'), '안녕하세요, 우리 농장에 온 것을 환영합니다.');
});
t('정해 둔 문장: 띄어쓰기·끝맺음·조사가 달라도 찾고, 때·쪽·수·상황이 다르면 찾지 않는다', () => {
  const got = (ko, sit) => { const r = C.sayOf(ko, sit); return r.set && r.set.en; };
  for (const [ko, sit, en] of [['화장실 어디에요', 'daily', 'Where is the restroom?'], ['계산서 주세요', 'food', 'Could we have the check, please?'], ['여권 여기 있어요', 'entry', "Here's my passport."], ['내일 봬요', 'daily', 'See you tomorrow.'], ['저는 회의에 참석하러 왔습니다', 'entry', "I'm here to attend a meeting."], ['성격이 어때요', 'stud', 'How is his temperament?']]) assert.strictEqual(got(ko, sit), en, ko);
  for (const [ko, sit] of [['제품은 저희가 반씩 부담하는 게 어떨까요', 'work'], ['성격이 어때요', 'daily'], ['오늘 봬요', 'daily'], ['저는 두 명 예약했어요', 'food'], ['오른쪽 뒷다리를 다쳤어요', 'vet']]) assert.strictEqual(got(ko, sit), null, ko);
  // 묻는 말로도 하는 말로도 볼 수 있으면 둘 다
  const r = C.sayOf('맛있어요', 'food').set; assert(r.twin && /\?$/.test(r.en) !== /\?$/.test(r.twin.en), JSON.stringify(r));
});
t('정해 둔 문장: 표에 빠진 칸이나 한글이 섞인 영어가 없고, 스스로를 찾는다', () => {
  const L = C.sayList(); assert(L.length > 700, String(L.length));
  for (const x of L) { assert(x.ko && x.en && !C.hasHangul(x.en) && C.hasHangul(x.ko), JSON.stringify(x)); assert(/[.?!]$/.test(x.en), x.en); assert(x.at === null || x.at.length && x.at.every(id => C.SITS.some(s => s.id === id)), JSON.stringify(x)); }
  const lost = L.filter(x => { const r = C.sayOf(x.ko, x.at ? x.at[0] : 'daily'); return !r.set || C.wordsDiffer(r.set.en, x.en) && !(r.set.twin && !C.wordsDiffer(r.set.twin.en, x.en)) && C.koCore(r.set.ko) !== C.koCore(x.ko); });
  eq(lost.map(x => x.ko), []);
});
t('인식기가 덧붙인 토막은 버리고(감사합니다 내게), 소리가 거의 같은 정해 둔 문장은 되물을 수 있게 찾는다', () => {
  assert.strictEqual(C.sayOf('감사합니다 내게', 'entry').set.en, 'Thank you.'); eq(C.noScrap(['네', '맞아요']), ['네', '맞아요']); eq(C.noScrap(['네']), ['네']);
  assert.strictEqual(C.misheard('참가자리로 바꿔주세요', 'air').ko, '창가 자리로 바꿔 주세요'); for (const s of ['물 주세요', '제 가방이 안 나왔어요', '이 버스는 시내로 가나요']) assert.strictEqual(C.misheard(s, 'daily'), null, s);
  assert(C.sameSound('참가', '창가') >= 0.8 && C.sameSound('참가', '창가') < 1 && C.sameSound('가', '가') === 1);
});
t('번역기에 넣을 꼴: 수는 영어로 적는 꼴로, 헷갈리는 말은 쉬운 말이나 영어 낱말로, 말(馬)은 말 이야기에서만', () => {
  for (const [ko, sit, to] of [['교배료가 칠만 오천 달러예요', 'stud', 'stud fee가 $75,000예요.'], ['이 암말은 임신했어요', 'mare', '이 mare는 임신했어요.'], ['임신했나요', 'mare', 'the mare는 임신했나요?'], ['백이십삼번 탑승구가 어디예요', 'air', 'gate 123이 어디예요?'], ['옷을 다려 주세요', 'hotel', '옷을 다림질해 주세요.'], ['기다려 주셔서 고마워요', 'daily', '기다려 주셔서 고마워요.'],
    ['두통약을 먹었어요', 'health', 'headache medicine를 복용했어요.'], ['주로 화요일에 해요', 'track', '주로 화요일에 해요.'], ['주로가 젖었어요', 'track', 'track가 젖었어요.'], ['제 말은 그게 아니에요', 'stud', '제 말은 그게 아니에요.']]) assert.strictEqual(C.forEn(ko, sit, ''), to, ko);
  // 번역기가 뜻을 뒤집거나 엉뚱하게 옮기는 말(v1.8.1)
  for (const [a, sit, b] of [['이 말은 다리를 절었어요', 'train', '이 horse는 절뚝거렸어요.'], ['오른쪽 뒷다리를 절고 있어요', 'vet', 'the horse는 right hind leg에 lameness가 있어요.'], ['다음 달 경주에 내보내고 싶어요', 'train', 'the horse를 다음 달 경주에서 달리게 하고 싶어요.'], ['영상을 매주 보내 주시면 좋겠어요', 'daily', '영상을 매주 보내 주세요.'], ['자리를 바꾸고 싶은데 가능할까요', 'air', '자리를 바꿀 수 있을까요?'], ['사진을 받고 싶은데 가능할까요', 'daily', '사진을 받을 수 있을까요?'], ['한 시간쯤 늦을 것 같아요', 'daily', '제가 1시간쯤 늦을 것 같아요.'], ['요즘 잘 안 먹어요', 'train', 'the horse는 요즘 사료를 잘 안 먹어요.'], ['건초를 잘 안 먹어요', 'train', 'the horse는 hay를 잘 안 먹어요.'], ['저 앞에 내려 주세요', 'taxi', '저 앞에서 차를 멈춰 주세요.'], ['짐을 저 앞에 내려 주세요', 'taxi', 'luggage를 저 앞에 내려 주세요.'], ['무릎이 아픈 것 같아요', 'vet', 'the horse는 무릎에 통증이 있는 것 같아요.'], ['무릎이 아파요', 'health', '무릎이 아파요.']]) assert.strictEqual(C.forEn(a, sit, ''), b, a);
  assert.strictEqual(C.forEn('푸른목장에 가요', 'daily', 'Blue Farm=푸른목장'), 'Blue Farm에 가요.'); // 내가 적은 용어
  for (const [ko, sit, to] of [['이 말은 작년에 무릎 수술을 받았나요', 'entry', 'mare'], ['그 말은 무슨 뜻이에요', 'entry', 'entry'], ['거짓말이에요', 'entry', 'entry'], ['저는 말을 천천히 해요', 'daily', 'daily'], ['주말에 다리가 아팠어요', 'health', 'health'], ['이 말은 몇 살이에요', 'track', 'track']]) assert.strictEqual(C.sitSay(ko, sit), to, ko);
});
t('옮긴 영어가 어긋났는지: 수·날짜·쪽·‘아니다’·묻는 말·낱말이 빠지면 까닭을 준다', () => {
  const bad = (k, e, re) => assert.match(C.sayDoubt(k, e), re, k + ' | ' + e), ok = (k, e) => assert.strictEqual(C.sayDoubt(k, e), '', k + ' | ' + e);
  // 누가 하는지·누가 그러는지가 뒤집힌 것, ‘잃어버리고 싶다’처럼 된 것(v1.8.1)
  bad('영상을 매주 보내 주시면 좋겠어요', "I'd like to send you a video every week.", /누가/); ok('영상을 매주 보내 주세요', 'Please send me a video every week.'); ok('제가 영상을 보내 드릴게요', "I'll send you the video."); bad('이 말은 잔디를 좋아해요', 'I like this horse turf.', /누가/); ok('저는 이 말이 좋아요', 'I like this horse.'); ok('커피는 좋아해요', 'I like coffee.');
  bad('방 열쇠를 잃어버려서 새로 받고 싶어요', "I'd like to lose my room key and get a new one.", /뜻/); ok('체중을 줄이고 싶어요', 'I want to lose weight.'); ok('성적이 안 좋아요', 'His race record is bad.'); ok('제가 영어가 서툴러요', "I'm not good at English."); ok('내년 봄에 다시 올게요', "I'll be back next spring.");
  bad('세 시에 와요', 'Come at four.', /숫자 ‘3’이/); bad('삼월 십일이요', 'April 10th.', /3월/); bad('왼쪽이 아파요', 'My right side hurts.', /왼쪽/); bad('가지 않을 거예요', "I'm going.", /아니다/); bad('갈 거예요', "I'm not going.", /끼어들었/); bad('이거 얼마예요', 'This is it.', /묻는 말이 아니게/); bad('저는 갈게요', 'Will I go?', /묻는 말이 되었/); bad('오만 달러예요', "It's five hundred dollars.", /50000/); bad('네 알겠습니다', '알겠습니다', /바뀌지 않은/);
  ok('세 시에 와요', 'Come at three.'); ok('가지 않을 거예요', "I won't go."); ok('오만 달러예요', "It's $50,000."); ok('내일 오전 열 시에 와요', 'Come tomorrow at 10 a.m.');
  const lost = (k, e, s) => C.lostWords(k, e, s).map(x => x.ko); eq(lost('공원에 어떻게 가요', 'How do I get there?', 'daily'), ['공원']); eq(lost('공원에 어떻게 가요', 'How do I get to the park?', 'daily'), []); eq(lost('장제사를 불러 주세요', 'Please call the doctor.', 'rehab'), ['장제사']); eq(lost('저는 말 산업을 연구하는 사람이에요', "I'm a researcher of the horse industry.", 'entry'), []);
  // 낯 뜨거운 말은 점잖게 바꾸거나 소리 내지 않게. 말(馬) 이야기에서 임자 없는 몸은 말의 몸으로
  assert.strictEqual(C.tidySay('Your ass looks strong.', '엉덩이가 힘 있어 보여요', 'sale'), 'His hindquarters looks strong.'); assert.strictEqual(C.tidySay('My ass hurts.', '엉덩이가 아파요', 'health'), 'My hip hurts.'); bad('이게 뭐야', 'What the fuck is this?', /거친 말/); ok('선생님은 도착하셨어요?', 'Has the teacher arrived?');
  assert.strictEqual(C.tidySay("How's your neck?", '목 상태는 어때요', 'vet'), "How's his neck?"); assert.strictEqual(C.tidySay('My back hurts.', '제 허리가 아파요', 'vet'), 'My back hurts.'); assert.strictEqual(C.tidySay('My back hurts.', '허리가 아파요', 'health'), 'My back hurts.');
  // 되옮긴 우리말에 내 말의 낱말이 없으면
  assert.strictEqual(C.backLost('손잡이가 헐거워요', '손잡이가 느슨해요', 'hotel'), '헐거워요'); assert.strictEqual(C.backLost('방이 추워요', '방이 추워요', 'hotel'), '');
});
t('정해 둔 문장과 예시 문구를 스스로 견주면: 맞는 짝을 틀렸다고 하는 것이 열에 하나를 넘지 않는다', () => {
  let n = 0, bad = 0; for (const s of C.SITS) for (const [, xs] of C.PHRASES[s.id] || []) for (const [en, ko] of xs) { n++; if (C.lostWords(ko, en, s.id).length || C.sayDoubt(ko, en)) bad++; }
  assert(n > 400 && bad / n < 0.1, `${bad}/${n}`);
});
const live = [];
const ta = (name, fn) => live.push(async () => { n++; try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || e).split('\n').slice(0, 6).join(' | ')); } });
ta('긴 말은 나누어 옮기고, 나눈 것이 어긋나면 통째로도 옮겨 어긋나지 않은 쪽을 쓴다. 떼어 낸 마디를 다른 자리의 문장으로 보지 않는다', async () => {
  const run = map => { const seen = []; return Object.assign(async s => { seen.push(s); for (const [re, en] of map) if (re.test(s)) return en; return 'Something.'; }, { seen }); };
  let r = run([[/swelling/, 'The horse has swelling in the left front ankle.'], [/쉬게/, "I'd like to rest the horse for two weeks."]]), x = await C.sayLine('왼쪽 앞다리 발목이 부어서 이 주 정도 쉬게 하고 싶어요', 'train', '', r); assert.strictEqual(x.en, "The horse has swelling in the left front ankle. I'd like to rest the horse for two weeks."); assert.strictEqual(x.why, ''); assert(r.seen.every(s => !/부어서/.test(s)));
  r = run([[/비싸서/, 'The stud fee is high, so could you lower it?'], [/비싸요/, 'The fee is high.'], [/할인/, 'Give me two.']]); x = await C.sayLine('교배료가 비싸서 조금 깎아 주실 수 있어요', 'stud', '', r); assert.strictEqual(x.en, 'The stud fee is high, so could you lower it?'); assert.strictEqual(x.why, '');
  // 통째로 옮긴 것이 앞마디를 빠뜨려 짧으면 쓰지 않는다
  r = run([[/들어서/, 'I liked its pedigree.'], [/들었/, 'I bought the pedigree of this horse.'], [/보러/, 'I am not here to look at it.']]); x = await C.sayLine('이 말의 혈통이 아주 마음에 들어서 직접 보러 왔어요', 'sale', '', r); assert(/look at/.test(x.en) && x.why, x.en);
  r = run([[/어두워서/, 'It is dark.'], [/어두워요/, 'It is very dark outside.'], [/갈게/, 'I will not go there today.']]); x = await C.sayLine('날이 너무 어두워서 그냥 갈게요', 'daily', '', r); assert(/^It is very dark outside\. /.test(x.en) && x.why, x.en);
  r = run([[/부쳤/, 'I checked my luggage.'], [/나왔/, "It's not out yet."], [/모르겠/, "I don't know where to ask."]]); x = await C.sayLine('짐을 부쳤는데 아직 안 나와서 어디에 물어봐야 하는지 모르겠어요', 'air', '', r); assert(!/food/i.test(x.en) && /It's not out yet/.test(x.en), x.en);
});
ta('옮겨 보고 어긋나면 고쳐 다시 옮긴다: 빠진 낱말을 영어로 넣고, 임자말을 넣고, 공손한 끝으로. 가장 덜 어긋난 것을 쓴다', async () => {
  const run = (map, seen = []) => Object.assign(async s => { seen.push(s); for (const [re, en] of map) if (re.test(s)) return en; return ''; }, { seen });
  let r = run([[/post office/, 'How do I get to the post office?'], [/우체국/, 'How do I get there?']]), x = await C.sayRun('우체국에 어떻게 가요', 'daily', '', r); assert.strictEqual(x.en, 'How do I get to the post office?'); assert.strictEqual(x.why, ''); assert(r.seen.length >= 2 && r.seen.length <= 4);
  r = run([[/./, 'My left front leg hurts.']]); x = await C.sayRun('오른쪽 앞다리가 아파요', 'vet', '', r); assert.match(x.why, /오른쪽/); assert(r.seen.length <= 4, '끝없이 되묻지 않는다');
  r = run([[/./, 'I live in Korea.']]); x = await C.sayRun('저는 한국에 살아요', 'daily', '', r); assert.strictEqual(r.seen.length, 1, '맞으면 한 번만'); assert.strictEqual(x.why, '');
});

// 빌드한 파일: 공개 판에 개인 설정이 없는지, 아티팩트 판에만 있는지
t('공개 판에 개인 설정이 들어가지 않는다', () => {
  const dist = path.join(__dirname, '..', 'dist'), priv = path.join(__dirname, '..', 'private', 'personal.json');
  if (!fs.existsSync(dist)) return;
  const ver = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).appVersion;
  const pub = [`영어통역_v${ver}.html`, 'web/talk/index.html'].map(f => fs.readFileSync(path.join(dist, f), 'utf8')), art = fs.readFileSync(path.join(dist, 'artifact', 'index.html'), 'utf8');
  for (const p of pub) { assert(/Content-Security-Policy/.test(p)); assert(!/^MY_ME = /m.test(p)); assert(!/@CODE@|@ICON@|@QR@|@KIT@|__VER__/.test(p)); }
  const csp = pub.map(p => /Content-Security-Policy" content="([^"]+)/.exec(p)[1]); assert(/script-src 'sha256-[^']+';/.test(csp[0]) && !/blob:;|wasm|huggingface/.test(csp[0].replace('media-src blob: data:', '')), '파일 판은 그대로 잠겨 있다'); assert(/script-src 'sha256-[^']+' blob: 'wasm-unsafe-eval';/.test(csp[1]) && !/'unsafe-eval'|'unsafe-inline'.*script|\*;/.test(csp[1].replace(/style-src[^;]+;/, '')) && /worker-src 'self' blob:;/.test(csp[1]), csp[1]); for (const [x, on] of [[art, false], [pub[0], false], [pub[1], true]]) assert.strictEqual(/class Ear \{/.test(x), on, '앱 인식기의 일꾼 코드는 웹 판에만');
  assert(!/Content-Security-Policy/.test(art)); assert(art.indexOf('claude:search') < 4000);
  if (!fs.existsSync(priv)) return;
  const words = Object.values(JSON.parse(fs.readFileSync(priv, 'utf8'))).join(' ').split(/[\s,.()·]+/).filter(w => w.length >= 4);
  assert(/^MY_ME = /m.test(art)); for (const v of Object.values(JSON.parse(fs.readFileSync(priv, 'utf8'))).filter(Boolean)) for (const p of pub) assert(!p.includes(String(v).slice(0, 24)));
  assert(words.length >= 0);
});
(async () => {
  for (const f of live) await f();
  console.log(fails ? `\n${fails}개 실패 / ${n}개` : `\n모두 통과(${n}개)`);
  process.exit(fails ? 1 : 0);
})();
