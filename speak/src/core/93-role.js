// ───────────────────────── 상황별 실전 회화(역할극) ─────────────────────────
// 대본 연습: 상대 말을 듣고(글은 숨김) → 내 차례는 우리말 뜻을 보고 영어로. Claude 판은 같은 상황으로 Claude와 자유 대화.
// lines: ['p'(상대) | 'u'(나), 영어, 뜻]. role·goal: Claude 자유 대화용 설정(영어)
const ROLES = [
  { g: '일상생활', t: '식당에서 주문하기', who: 'Server', whoKo: '종업원', goal: '음식과 음료를 주문하고 계산서를 부탁하기',
    role: 'a friendly server at a casual American restaurant; the learner is a customer having dinner', aim: 'order food and a drink, and ask for the check', lines: [
    ['p', 'Hi there! Are you ready to order?', '안녕하세요! 주문하시겠어요?'],
    ['u', "Yes, I'd like the steak, please.", '네, 스테이크로 주세요.'],
    ['p', 'How would you like it cooked?', '굽기는 어떻게 해 드릴까요?'],
    ['u', 'Medium, please.', '미디엄으로 주세요.'],
    ['p', 'Would you like anything to drink?', '마실 건 뭘로 드릴까요?'],
    ['u', 'Just water, thanks. And could we get the check after that?', '물이면 돼요. 그리고 다 먹고 계산서 주시겠어요?'],
    ['p', "Sure thing. I'll be right back with your water.", '물론이죠. 물 바로 가져다 드릴게요.']] },
  { g: '일상생활', t: '호텔 체크인', who: 'Front desk', whoKo: '호텔 직원', goal: '예약을 확인하고 아침 식사·층·체크아웃 시간 묻기',
    role: 'a hotel front desk clerk in the US; the learner is checking in', aim: 'check in, ask about breakfast and a room on a higher floor, and ask the checkout time', lines: [
    ['p', 'Good evening. Checking in?', '안녕하세요. 체크인하시나요?'],
    ['u', 'Yes, I have a reservation under Kim.', '네, 김(Kim) 이름으로 예약했어요.'],
    ['p', "Thank you. I see you're staying with us for three nights.", '감사합니다. 3박 하시는군요.'],
    ['u', "That's right. Is breakfast included?", '맞아요. 아침 식사 포함인가요?'],
    ['p', 'Yes, breakfast is served from six to ten on the first floor.', '네, 아침은 1층에서 6시부터 10시까지예요.'],
    ['u', 'Great. Could I get a room on a higher floor?', '좋네요. 높은 층 방으로 받을 수 있을까요?'],
    ['p', 'Let me check. Yes, I can put you on the twelfth floor.', '확인해 볼게요. 네, 12층으로 드릴게요.'],
    ['u', 'Perfect. And what time is checkout?', '좋아요. 체크아웃은 몇 시예요?'],
    ['p', 'Checkout is at eleven. Enjoy your stay!', '체크아웃은 11시예요. 즐거운 시간 되세요!']] },
  { g: '해외출장', t: '입국심사', who: 'Officer', whoKo: '입국심사관', goal: '방문 목적·기간·숙소를 답하기',
    role: 'a US immigration officer at the airport; the learner is arriving for a business trip', aim: 'answer questions about the purpose of the visit, the length of stay and the hotel', lines: [
    ['p', "What's the purpose of your visit?", '방문 목적이 뭔가요?'],
    ['u', "Business. I'm here for a horse sale.", '출장이에요. 말 경매 때문에 왔어요.'],
    ['p', 'How long will you be staying?', '얼마나 머무르실 거예요?'],
    ['u', 'About ten days.', '열흘쯤이요.'],
    ['p', 'Where will you be staying?', '어디에 머무르시나요?'],
    ['u', 'At a hotel near the sale grounds.', '경매장 근처 호텔에요.'],
    ['p', 'Do you have a return ticket?', '돌아가는 표 있으세요?'],
    ['u', 'Yes, here it is.', '네, 여기 있어요.'],
    ['p', 'All right. Enjoy your stay.', '됐습니다. 좋은 시간 보내세요.']] },
  { g: '해외출장', t: '항공편 변경', who: 'Airline agent', whoKo: '항공사 직원', goal: '하루 일찍 떠나게 바꾸고 수수료·좌석 묻기',
    role: 'an airline agent at the airport counter; the learner wants to change a flight', aim: 'change the flight to one day earlier, ask about the fee, and ask for an aisle seat', lines: [
    ['u', 'Hi, I need to change my flight.', '안녕하세요, 비행기 편을 바꿔야 해요.'],
    ['p', 'Sure. Can I see your booking?', '네. 예약 좀 볼 수 있을까요?'],
    ['u', "Here you go. I'd like to leave a day earlier.", '여기요. 하루 일찍 떠나고 싶어요.'],
    ['p', "There's a flight tomorrow at two, but there's a change fee.", '내일 2시 편이 있는데 변경 수수료가 있어요.'],
    ['u', 'How much is the fee?', '수수료가 얼마예요?'],
    ['p', "It's one hundred and fifty dollars.", '150달러예요.'],
    ['u', "That's fine. Could I get an aisle seat?", '괜찮아요. 통로 쪽 좌석으로 받을 수 있을까요?'],
    ['p', "Done. You're all set.", '됐습니다. 다 처리됐어요.']] },
  { g: '비즈니스', t: '회의에서 자기소개·업무 요청', who: 'Partner', whoKo: '협력사 담당자', goal: '자기소개하고 찾아온 목적과 원하는 협력을 말하기',
    role: 'the head of a US horse industry company meeting the learner for the first time', aim: 'introduce themselves, explain why they came, and say what kind of cooperation they want', lines: [
    ['p', 'Thanks for joining us. Could you introduce yourself?', '함께해 주셔서 감사합니다. 자기소개 해 주시겠어요?'],
    ['u', 'Sure. I work in horse industry research in Korea.', '네. 한국에서 말산업 연구를 하고 있어요.'],
    ['p', 'What brings you here today?', '오늘은 무슨 일로 오셨어요?'],
    ['u', "We're looking for partners for a breeding project.", '번식 프로젝트를 함께할 파트너를 찾고 있어요.'],
    ['p', 'Interesting. What exactly would you need from us?', '흥미롭네요. 저희에게 정확히 뭐가 필요하세요?'],
    ['u', "We'd like to share data and work on research together.", '데이터를 공유하고 같이 연구하고 싶어요.'],
    ['p', "That sounds good. Let's set up a follow-up call.", '좋네요. 후속 통화 일정을 잡죠.'],
    ['u', "Great. I'll send you an email with some dates.", '좋아요. 가능한 날짜를 메일로 보낼게요.']] },
  { g: '경주마 구매', t: '경매장에서 판매자와', who: 'Consignor', whoKo: '위탁 판매자', goal: '말을 걸려 보고 성격·건강을 묻고 다시 보기로 하기',
    role: 'a consignor showing yearlings at a big American horse sale; the learner is a buyer', aim: 'ask to see a colt walk, ask about his temperament and health records, and arrange to see him again', lines: [
    ['u', 'Hi, could we see Hip 312 walk?', '안녕하세요, 312번 걷는 걸 볼 수 있을까요?'],
    ['p', 'Of course. Let me bring him out for you.', '물론이죠. 데리고 나올게요.'],
    ['u', "He's a nice colt. What's he like to handle?", '좋은 수망아지네요. 다루기는 어때요?'],
    ['p', "He's very easy. He has a great mind.", '아주 순해요. 성격이 정말 좋아요.'],
    ['u', 'Has he had any health problems?', '건강 문제는 없었어요?'],
    ['p', 'No, his X-rays are clean. You can check them in the repository.', '없어요, 엑스레이는 깨끗해요. 자료실에서 확인하시면 돼요.'],
    ['u', "Thank you. We'll take another look this afternoon.", '감사합니다. 오후에 다시 한번 볼게요.']] },
  { g: '조교 관리', t: '미국 조교사와 통화', who: 'Trainer', whoKo: '조교사', goal: '빠른 조교 뒤 상태를 묻고, 놓친 말을 확인하고, 다음 일정을 정하기',
    role: "an American racehorse trainer on the phone; the learner owns a colt in the trainer's barn that had a breeze (a fast workout) last Saturday", aim: "ask how the colt came out of Saturday's breeze, check anything they missed, and agree on when to breeze him again", lines: [
    ['u', "How did the colt come out of Saturday's breeze?", '토요일 빠른 조교를 마친 후 말 상태는 어땠나요?'],
    ['p', 'He ate well that night, but he was a little stiff the next morning.', '그날 저녁에는 잘 먹었는데 다음 날 아침에 몸이 조금 뻣뻣했습니다.'],
    ['u', 'I missed that last part. Did you say he was a little stiff on Sunday?', '마지막 부분을 놓쳤는데, 일요일에 몸이 조금 뻣뻣했다고 하셨나요?'],
    ['p', "That's right. He's moving fine now, but I'd give him a few more days.", '맞습니다. 지금은 잘 움직이지만 며칠 더 시간을 주고 싶습니다.'],
    ['u', 'That makes sense. When would you breeze him again?', '그게 좋겠네요. 다음 빠른 조교는 언제 하는 게 좋을까요?'],
    ['p', 'Probably next Saturday, if he keeps moving well.', '계속 잘 움직이면 아마 다음 주 토요일이요.']] },
  { g: '연구개발', t: '유전체 연구자와 기술 토론', who: 'Researcher', whoKo: '유전체 연구자', goal: '데이터를 어떻게 쓰는지·정확도를 설명하고 공유 조건을 말하기',
    role: 'an American equine genomics researcher discussing methods with the learner, who runs a racehorse breeding research program', aim: 'explain how they use genomic data, talk about accuracy, and discuss conditions for sharing data', lines: [
    ['p', 'So, how are you using genomic data in your program?', '프로그램에서 유전체 데이터를 어떻게 쓰고 계세요?'],
    ['u', 'We use a model that combines pedigree and genomic data.', '혈통과 유전체 데이터를 함께 쓰는 모형을 써요.'],
    ['p', 'How accurate are your predictions so far?', '지금까지 예측 정확도는 어때요?'],
    ['u', "They're better than pedigree alone, but we need more data.", '혈통만 쓸 때보다는 낫지만 데이터가 더 필요해요.'],
    ['p', 'Would you be interested in sharing data with us?', '저희와 데이터를 공유하는 데 관심 있으세요?'],
    ['u', "Yes, but we'd need to talk about data security first.", '네, 하지만 먼저 데이터 보안에 대해 이야기해야 해요.'],
    ['p', "Of course. Let's set up a call with our team.", '물론이죠. 저희 팀과 통화 일정을 잡아요.']] },
  { g: '창업', t: '투자자에게 사업모델 설명', who: 'Investor', whoKo: '투자자', goal: '무엇을·누구에게·어떻게 돈을 버는지와 차별점을 말하기',
    role: "an investor hearing the learner's pitch for a horse-industry data startup", aim: 'explain what the business does, who the customers are, how it makes money and what makes it different', lines: [
    ['p', 'So, tell me about your business.', '사업에 대해 말씀해 주세요.'],
    ['u', 'We help owners choose better horses using data.', '데이터로 마주들이 더 좋은 말을 고르도록 돕습니다.'],
    ['p', 'Who are your customers?', '고객은 누구예요?'],
    ['u', 'Mainly small owners and breeders in Asia.', '주로 아시아의 소규모 마주와 생산자들이에요.'],
    ['p', 'How do you make money?', '수익은 어떻게 내세요?'],
    ['u', 'We charge a yearly fee for reports and advice.', '보고서와 자문에 연간 이용료를 받습니다.'],
    ['p', 'What makes you different from your competitors?', '경쟁사와 무엇이 다르죠?'],
    ['u', 'Our models are built on real racing results.', '저희 모형은 실제 경주 결과를 바탕으로 만들었어요.'],
    ['p', "Interesting. Send me your numbers and let's talk next week.", '흥미롭네요. 수치를 보내 주시고 다음 주에 이야기하죠.']] },
  { g: '사교 활동', t: '식사하며 자유롭게 대화하기', who: 'Host', whoKo: '저녁 식사 초대한 분', goal: '음식 이야기와 한국 이야기를 나누기',
    role: 'an American host having dinner with the learner after a long day at a horse sale; chat casually and warmly', aim: 'keep a relaxed dinner conversation going about food, Korea and the trip', lines: [
    ['p', 'So, is this your first time trying Southern food?', '남부 음식은 처음 드셔 보세요?'],
    ['u', 'Yes, it is. The fried chicken is really good.', '네, 처음이에요. 프라이드치킨이 정말 맛있네요.'],
    ['p', "I'm glad you like it. What do you usually eat in Korea?", '다행이네요. 한국에서는 보통 뭘 드세요?'],
    ['u', 'A lot of rice and soup. And kimchi, of course.', '밥이랑 국을 많이 먹어요. 물론 김치도요.'],
    ['p', "I've always wanted to visit Korea. Any tips?", '늘 한국에 가 보고 싶었어요. 팁 있어요?'],
    ['u', 'Visit in the fall. The weather is perfect.', '가을에 오세요. 날씨가 최고예요.'],
    ['p', "I'll keep that in mind. Thanks!", '기억해 둘게요. 고마워요!']] },
];
ROLES.forEach((r, i) => { r.id = 'r' + (i + 1); r.n = i + 1; });
const ROLE_BY_ID = new Map(ROLES.map(r => [r.id, r]));
const roleOf = id => ROLE_BY_ID.get(id) || null;
// 대본을 내 차례마다 한 단계로: 앞선 상대 말(들을 것) + 내 말. 끝에 남은 상대 말은 마지막 단계 뒤에 들려준다
function roleTurns(role) {
  const turns = [];
  let pre = [];
  for (const [who, en, ko] of role.lines) {
    if (who === 'p') pre.push([en, ko]);
    else { turns.push({ pre, en, ko }); pre = []; }
  }
  if (turns.length && pre.length) turns[turns.length - 1].post = pre;
  return turns;
}
// 상황 하나 점수: 내 차례 첫 답 평균(힌트·정답 보기는 60점까지). 75점 넘으면 ‘해결’
function roleScore(firsts) {
  const v = firsts.map(x => (x == null ? 0 : x));
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}
