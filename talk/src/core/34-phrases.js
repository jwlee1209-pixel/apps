// ───────────────────────── 상황별 예시 문구: 내가 먼저 꺼내거나 말을 이을 때 누르는 말 ─────────────────────────
// 상황(32-sits.js 의 id)마다 [묶음 이름, [[영어, 우리말], …]] 여러 개. 첫 묶음의 앞쪽이 그 자리에서 가장 먼저 쓸 말이다
//  · 묶음 이름은 네 글자까지(휴대폰 한 줄에 다 보이게), 한 묶음은 여섯 문장(화면을 넘기지 않고 다 보이게)
//  · 영어는 상대가 한 번에 알아듣는 짧은 미국 영어로, 우리말은 그 영어와 뜻이 똑같게. 숫자는 우리말에서 숫자로 쓴다
//  · 어디서나 쓰는 한마디(다시 한번·천천히…)는 30-bank.js 의 QUICK 이 맡아 맨 끝 ‘기본’ 묶음에 나온다
const PHRASES = {
  daily: [
    ['묻기', [
      ['Excuse me, may I ask you something?', '실례합니다. 뭐 좀 여쭤봐도 될까요?'], ['Where is the restroom?', '화장실이 어디예요?'], ["What's the Wi-Fi password?", '와이파이 비밀번호가 뭐예요?'],
      ['Is this seat taken?', '여기 자리 있나요?'], ['Is there a convenience store near here?', '이 근처에 편의점이 있나요?'], ['May I take pictures here?', '여기서 사진을 찍어도 되나요?']]],
    ['부탁', [
      ['Could you help me, please?', '저 좀 도와주시겠어요?'], ['Could you take a picture for us?', '사진 좀 찍어 주시겠어요?'], ['Could you show me how to do this?', '이거 어떻게 하는지 보여 주시겠어요?'],
      ['Could I charge my phone here?', '여기서 휴대폰을 충전해도 될까요?'], ['Could you write down the address for me?', '주소를 적어 주시겠어요?'], ['Could you call me a taxi, please?', '택시를 불러 주시겠어요?']]],
    ['인사', [
      ["It's great to meet you.", '만나서 반갑습니다.'], ['May I have your name?', '성함이 어떻게 되세요?'], ["I'm from Korea.", '저는 한국에서 왔어요.'],
      ['This is my first time here.', '여기는 처음이에요.'], ["I'm sorry, my English isn't very good.", '죄송해요. 제가 영어를 잘하지 못해요.'], ['How have you been?', '그동안 잘 지내셨어요?']]],
    ['이야기', [
      ['The weather is really nice today.', '오늘 날씨가 정말 좋네요.'], ['What do you do for work?', '어떤 일을 하세요?'], ['How long have you lived here?', '여기 사신 지 얼마나 됐어요?'],
      ['What is there to see around here?', '이 근처에 볼 만한 곳이 있나요?'], ['Have you ever been to Korea?', '한국에 가 보신 적 있으세요?'], ['I really like this town.', '이 동네가 정말 마음에 들어요.']]],
    ['마무리', [
      ['Thank you for all your help.', '여러모로 도와주셔서 감사합니다.'], ['I had a great time today.', '오늘 정말 즐거웠어요.'], ['Could I have your contact information?', '연락처를 알 수 있을까요?'],
      ["Let's keep in touch.", '계속 연락하고 지내요.'], ['I have to go now.', '이제 가 봐야 해요.'], ['Have a great day!', '좋은 하루 보내세요!']]],
  ],
  air: [
    ['체크인', [
      ['Where is the check-in counter for this flight?', '이 항공편 체크인 카운터가 어디예요?'], ["I'd like to check in, please.", '체크인해 주세요.'], ['Could I get an aisle seat?', '통로 쪽 자리로 주실 수 있나요?'],
      ['Could I get a window seat?', '창가 쪽 자리로 주실 수 있나요?'], ['I have two bags to check.', '부칠 짐이 2개예요.'], ['How much is it for one more bag?', '짐을 하나 더 부치면 얼마예요?']]],
    ['탑승', [
      ['Which gate does it leave from?', '몇 번 탑승구에서 출발하나요?'], ['Is the flight on time?', '비행기가 제시간에 뜨나요?'], ['When does boarding start?', '탑승은 언제 시작해요?'],
      ['Is this the line for security?', '보안 검색 줄이 여기인가요?'], ['Do I need to take out my laptop?', '노트북을 꺼내야 하나요?'], ['Do I need to take off my shoes?', '신발을 벗어야 하나요?']]],
    ['기내', [
      ['Excuse me, I think this is my seat.', '실례지만 여기가 제 자리인 것 같아요.'], ['Could you help me put this in the overhead bin?', '이거 선반에 올리는 것 좀 도와주시겠어요?'], ['Could I get some water, please?', '물 좀 주시겠어요?'],
      ['Could I get a blanket, please?', '담요 좀 주시겠어요?'], ['Excuse me, may I get by?', '실례합니다. 좀 지나가도 될까요?'], ['What time do we land?', '몇 시에 도착해요?']]],
    ['짐', [
      ['Where is the baggage claim?', '짐 찾는 곳이 어디예요?'], ["My bag didn't arrive.", '제 짐이 안 나왔어요.'], ['Where do I report a missing bag?', '없어진 짐은 어디에 신고하나요?'],
      ["Here's my baggage claim tag.", '수하물 표 여기 있어요.'], ['My suitcase is damaged.', '제 여행 가방이 망가졌어요.'], ['Could you send it to my hotel?', '호텔로 보내 주실 수 있나요?']]],
    ['지연', [
      ['I missed my connection.', '연결편을 놓쳤어요.'], ['Could you put me on the next flight?', '다음 비행기로 바꿔 주실 수 있나요?'], ['How long is the delay?', '얼마나 늦어지나요?'],
      ['My flight was canceled. What should I do?', '비행기가 취소됐어요. 어떻게 해야 하나요?'], ['Where do I go for my connecting flight?', '연결편을 타려면 어디로 가야 하나요?'], ['Do I need to check my bags again?', '짐을 다시 부쳐야 하나요?']]],
  ],
  entry: [
    ['목적', [
      ["Here's my passport.", '여권 여기 있습니다.'], ["I'm here on business.", '업무로 왔습니다.'], ["I'm here to attend a meeting.", '회의에 참석하러 왔습니다.'],
      ["I'm here to visit horse farms.", '말 목장을 방문하러 왔습니다.'], ["I'm here for sightseeing.", '관광하러 왔습니다.'], ['This is my first visit.', '이번이 첫 방문입니다.']]],
    ['숙소', [
      ["I'm staying for about a week.", '일주일쯤 머무를 예정입니다.'], ["Here's the address where I'm staying.", '묵을 곳 주소가 여기 있습니다.'], ["I'm staying at a hotel.", '호텔에 묵습니다.'],
      ["Here's my return ticket.", '돌아가는 항공권이 여기 있습니다.'], ["I'm traveling alone.", '혼자 왔습니다.'], ["I'm traveling with my colleagues.", '동료들과 함께 왔습니다.']]],
    ['세관', [
      ['I have nothing to declare.', '신고할 것이 없습니다.'], ['I have some food to declare.', '신고할 음식이 조금 있습니다.'], ['Do I need to declare this?', '이것도 신고해야 하나요?'],
      ['These are gifts.', '이것은 선물입니다.'], ['This is medicine for my own use.', '제가 쓰는 약입니다.'], ['May I close my bag now?', '이제 가방을 닫아도 될까요?']]],
    ['농장', [
      ["I've been to a horse farm recently.", '최근에 말 목장에 다녀왔습니다.'], ["I'm going to visit a horse farm on this trip.", '이번 여행에서 말 목장에 갈 예정입니다.'], ["I haven't been to a farm recently.", '최근에 농장에 간 적이 없습니다.'],
      ['I wore these shoes on a farm.', '이 신발을 신고 농장에 갔습니다.'], ['My shoes and clothes are clean.', '신발과 옷은 깨끗합니다.'], ['What do I need to do?', '제가 어떻게 해야 하나요?']]],
    ['도움', [
      ['Could I have a Korean interpreter, please?', '한국어 통역을 부탁할 수 있을까요?'], ["I'm sorry, I don't understand the question.", '죄송하지만 질문을 이해하지 못했습니다.'], ['May I use my phone to translate?', '휴대폰으로 번역해도 될까요?'],
      ['How long will this take?', '얼마나 걸릴까요?'], ['I have a connecting flight.', '연결편을 타야 합니다.'], ['Where do I go next?', '다음에는 어디로 가야 하나요?']]],
  ],
  taxi: [
    ['택시', [
      ['To this address, please.', '이 주소로 가 주세요.'], ['How long will it take?', '얼마나 걸려요?'], ['How much will it be?', '요금이 얼마나 나올까요?'],
      ['Are you here to pick me up?', '저를 태우러 오셨나요?'], ['Could you open the trunk, please?', '트렁크 좀 열어 주시겠어요?'], ["I'm in a hurry.", '제가 좀 급해요.']]],
    ['가는 중', [
      ['Please drop me off here.', '여기서 내려 주세요.'], ['Please stop at the entrance.', '입구 앞에서 세워 주세요.'], ['Could you wait here for ten minutes?', '여기서 10분만 기다려 주시겠어요?'],
      ['Could you turn on the air conditioner?', '에어컨 좀 켜 주시겠어요?'], ['Can I pay by card?', '카드로 내도 되나요?'], ['Could I get a receipt, please?', '영수증 부탁드려요.']]],
    ['길', [
      ['How do I get to this place?', '여기에 어떻게 가나요?'], ['Is it within walking distance?', '걸어갈 수 있는 거리인가요?'], ['Could you show me on the map?', '지도에서 보여 주시겠어요?'],
      ["I think I'm lost.", '길을 잃은 것 같아요.'], ['Am I going the right way?', '이쪽으로 가는 게 맞나요?'], ['Where is the main entrance?', '정문이 어디예요?']]],
    ['대중교통', [
      ['Where can I buy a ticket?', '표는 어디서 사요?'], ['Does this bus go downtown?', '이 버스가 시내로 가나요?'], ['Where should I get off for this place?', '여기에 가려면 어디서 내려야 하나요?'],
      ['When is the next train?', '다음 기차는 언제예요?'], ['Where do I transfer?', '어디서 갈아타요?'], ['When does the last bus leave?', '막차는 언제 떠나요?']]],
    ['렌터카', [
      ['I reserved a car.', '차를 예약했어요.'], ["I'd like full coverage, please.", '보험은 모두 보장되는 걸로 해 주세요.'], ["There's already a scratch here.", '여기 이미 긁힌 자국이 있어요.'],
      ['Where do I return the car?', '차는 어디에 반납하나요?'], ['How do I use this gas pump?', '이 주유기는 어떻게 써요?'], ['Where can I park?', '어디에 주차할 수 있나요?']]],
  ],
  hotel: [
    ['체크인', [
      ['Hi, I have a reservation.', '안녕하세요. 예약했습니다.'], ["Here's my passport and credit card.", '여권과 신용카드 여기 있어요.'], ['Could I check in early?', '일찍 체크인할 수 있을까요?'],
      ['Could I get a quiet room?', '조용한 방으로 주실 수 있나요?'], ['What time is breakfast?', '아침 식사는 몇 시예요?'], ["What's the Wi-Fi password?", '와이파이 비밀번호가 뭐예요?']]],
    ['방', [
      ["The air conditioner isn't working.", '에어컨이 안 돼요.'], ["There's no hot water.", '뜨거운 물이 안 나와요.'], ['The toilet is clogged.', '변기가 막혔어요.'],
      ["My key card doesn't work.", '카드 키가 안 돼요.'], ['The room next door is too noisy.', '옆방이 너무 시끄러워요.'], ['Could I change rooms?', '방을 바꿀 수 있을까요?']]],
    ['부탁', [
      ['Could I get more towels, please?', '수건을 더 받을 수 있을까요?'], ['Could I get another pillow?', '베개를 하나 더 받을 수 있을까요?'], ['Could you call a taxi for me?', '택시를 불러 주시겠어요?'],
      ['Could I get a wake-up call at six?', '6시에 모닝콜을 부탁해도 될까요?'], ['Could you print this for me?', '이것 좀 인쇄해 주시겠어요?'], ['Could you recommend a restaurant nearby?', '근처 식당을 추천해 주시겠어요?']]],
    ['시설', [
      ['Is there a gym in the hotel?', '호텔에 헬스장이 있나요?'], ['Is there a laundry room?', '세탁실이 있나요?'], ['Where is the ice machine?', '제빙기는 어디에 있어요?'],
      ['Is parking free?', '주차는 무료인가요?'], ['Is there a shuttle to the airport?', '공항 가는 셔틀버스가 있나요?'], ['Is the front desk open all night?', '프런트는 밤새 열려 있나요?']]],
    ['체크아웃', [
      ["I'd like to check out, please.", '체크아웃할게요.'], ['Could I get a late checkout?', '늦게 체크아웃할 수 있을까요?'], ['Could I leave my bags here?', '짐을 여기 맡길 수 있을까요?'],
      ['What is this charge for?', '이 요금은 뭐예요?'], ['Could I stay one more night?', '하루 더 묵을 수 있을까요?'], ['Could I get a receipt, please?', '영수증 부탁드려요.']]],
  ],
  food: [
    ['자리', [
      ['A table for two, please.', '두 명 자리 부탁해요.'], ['I have a reservation at seven.', '7시에 예약했어요.'], ["We don't have a reservation.", '예약은 안 했어요.'],
      ['How long is the wait?', '얼마나 기다려야 해요?'], ['Could we sit by the window?', '창가에 앉을 수 있을까요?'], ['Could we sit outside?', '바깥 자리에 앉을 수 있을까요?']]],
    ['주문', [
      ['Could I see the menu, please?', '메뉴를 볼 수 있을까요?'], ['What do you recommend?', '추천해 주실 게 있나요?'], ["I'll have this one, please.", '이걸로 주세요.'],
      ['We need a few more minutes.', '조금 더 보고 주문할게요.'], ["We'd like to share this.", '이건 나눠 먹을게요.'], ["I'd like a cup of coffee, please.", '커피 한 잔 주세요.']]],
    ['입맛', [
      ['Not too salty, please.', '너무 짜지 않게 해 주세요.'], ['Is this spicy?', '이거 매워요?'], ['Medium, please.', '미디엄으로 구워 주세요.'],
      ['No onions, please.', '양파는 빼 주세요.'], ['Does this have nuts in it?', '여기에 견과류가 들어 있나요?'], ['Could I get the sauce on the side?', '소스는 따로 주시겠어요?']]],
    ['식사 중', [
      ['Could I get some more water, please?', '물 좀 더 주시겠어요?'], ["It's delicious.", '맛있어요.'], ["I'm sorry, but this isn't what I ordered.", '죄송하지만 제가 주문한 게 아니에요.'],
      ["Our food hasn't come yet.", '음식이 아직 안 나왔어요.'], ['Could I get another fork, please?', '포크를 하나 더 주시겠어요?'], ['This is a little cold.', '음식이 조금 식었어요.']]],
    ['계산', [
      ['Could we have the check, please?', '계산서 부탁드려요.'], ['Could I get this to go?', '이거 포장해 주시겠어요?'], ['Could we pay separately?', '따로 계산할 수 있을까요?'],
      ['Is the tip included?', '팁이 포함되어 있나요?'], ['Do you take credit cards?', '신용카드 되나요?'], ["It's on me today.", '오늘은 제가 살게요.']]],
  ],
  shop: [
    ['찾기', [
      ["I'm just looking, thank you.", '그냥 구경하고 있어요. 감사합니다.'], ["I'm looking for a gift.", '선물을 찾고 있어요.'], ['Where can I find vitamins?', '비타민은 어디에 있어요?'],
      ['What is popular here?', '여기서 뭐가 인기 있어요?'], ['Do you have this in stock?', '이거 재고가 있나요?'], ['What time do you close?', '몇 시에 닫아요?']]],
    ['고르기', [
      ['Could I see that one, please?', '저것 좀 보여 주시겠어요?'], ['Could I try this on?', '입어 봐도 될까요?'], ['Do you have this in another size?', '다른 사이즈 있나요?'],
      ['Do you have this in black?', '이거 검은색으로 있나요?'], ["It's a little too big.", '조금 커요.'], ['Which one is better?', '어느 것이 더 좋아요?']]],
    ['값', [
      ['How much is this?', '이거 얼마예요?'], ['Is this on sale?', '할인하나요?'], ['Does the price include tax?', '세금이 포함된 값인가요?'],
      ['Do you have anything less expensive?', '더 싼 것도 있나요?'], ["That's a little over my budget.", '제 예산을 조금 넘네요.'], ['Is there a discount if I buy two?', '2개 사면 할인되나요?']]],
    ['계산', [
      ["I'll take this one.", '이걸로 할게요.'], ["I'll pay by card.", '카드로 낼게요.'], ['Could I get a bag, please?', '봉투 하나 주시겠어요?'],
      ['Could you gift-wrap this?', '선물 포장해 주시겠어요?'], ['Could you ship this to Korea?', '이거 한국으로 부쳐 주실 수 있나요?'], ['Could I get a receipt, please?', '영수증 부탁드려요.']]],
    ['환불', [
      ['Could I get a refund?', '환불할 수 있을까요?'], ["I'd like to exchange this.", '이거 교환하고 싶어요.'], ["It doesn't work.", '작동이 안 돼요.'],
      ["It's the wrong size.", '사이즈가 안 맞아요.'], ['I bought this yesterday.', '어제 산 거예요.'], ["Here's the receipt.", '영수증 여기 있어요.']]],
  ],
  health: [
    ['급할 때', [
      ['Please call 911.', '911에 전화해 주세요.'], ['I need a doctor right away.', '지금 바로 의사가 필요해요.'], ["I can't breathe well.", '숨쉬기가 힘들어요.'],
      ['My chest hurts.', '가슴이 아파요.'], ["I'm bleeding a lot.", '피가 많이 나요.'], ['Where is the nearest emergency room?', '가장 가까운 응급실이 어디예요?']]],
    ['접수', [
      ['I need to see a doctor.', '의사 선생님께 진료를 받아야 해요.'], ["I don't have an appointment.", '예약은 안 했어요.'], ['I have travel insurance.', '여행자 보험이 있어요.'],
      ['How long is the wait?', '얼마나 기다려야 해요?'], ['Does anyone here speak Korean?', '여기 한국어 하시는 분이 계신가요?'], ['I need a receipt for my insurance.', '보험에 낼 영수증이 필요해요.']]],
    ['증상', [
      ['It hurts here.', '여기가 아파요.'], ['I have a fever.', '열이 나요.'], ['I have a stomachache.', '배가 아파요.'],
      ['I have a cough and a sore throat.', '기침이 나고 목이 아파요.'], ['I feel dizzy.', '어지러워요.'], ['It started yesterday.', '어제부터 그랬어요.']]],
    ['알릴 것', [
      ['I have high blood pressure.', '고혈압이 있어요.'], ['I have diabetes.', '당뇨병이 있어요.'], ["I'm allergic to penicillin.", '페니실린 알레르기가 있어요.'],
      ["I don't have any allergies.", '알레르기는 없어요.'], ['I take this medicine every day.', '이 약을 매일 먹어요.'], ["I've had surgery before.", '전에 수술을 받은 적이 있어요.']]],
    ['약국', [
      ['Do you have medicine for a cold?', '감기약 있나요?'], ['Do you have a pain reliever?', '진통제 있나요?'], ['How often should I take this?', '이 약은 얼마나 자주 먹어야 하나요?'],
      ['Should I take it after meals?', '밥을 먹고 나서 먹어야 하나요?'], ['Are there any side effects?', '부작용이 있나요?'], ['Can I take this with my other medicine?', '제가 먹는 다른 약과 같이 먹어도 되나요?']]],
  ],
  work: [
    ['인사', [
      ['Thank you for your time today.', '오늘 시간 내 주셔서 감사합니다.'], ['Thank you for inviting us.', '초대해 주셔서 감사합니다.'], ["Here's my business card.", '제 명함입니다.'],
      ['Let me introduce my colleague.', '제 동료를 소개하겠습니다.'], ["I'm looking forward to our discussion.", '오늘 나눌 이야기가 기대됩니다.'], ['Shall we get started?', '시작할까요?']]],
    ['묻기', [
      ['Could you walk me through the details?', '자세히 설명해 주시겠어요?'], ['Could you give me an example?', '예를 들어 주시겠어요?'], ['What exactly does that mean?', '그게 정확히 무슨 뜻인가요?'],
      ['How much will it cost?', '비용은 얼마나 드나요?'], ['Who is in charge of this?', '이 일은 누가 맡고 계신가요?'], ['What would you like us to do?', '저희가 무엇을 하면 될까요?']]],
    ['의견', [
      ['I agree with you.', '저도 같은 생각입니다.'], ['I see it a little differently.', '저는 조금 다르게 봅니다.'], ["That's a good point.", '좋은 말씀입니다.'],
      ['We need to discuss this with our team.', '저희 팀과 의논해야 합니다.'], ["We can't decide this right now.", '지금 바로 결정하기는 어렵습니다.'], ["I'll check and get back to you.", '확인하고 알려 드리겠습니다.']]],
    ['일정', [
      ["What's the timeline?", '일정이 어떻게 되나요?'], ['When is the deadline?', '마감이 언제인가요?'], ['Could you send me that by email?', '이메일로 보내 주시겠어요?'],
      ['Could I have a copy of the slides?', '발표 자료를 받을 수 있을까요?'], ["I'd like to set up a follow-up meeting.", '후속 회의를 잡고 싶습니다.'], ['What time works best for you?', '몇 시가 가장 좋으세요?']]],
    ['마무리', [
      ['Let me summarize what we discussed.', '지금까지 나눈 이야기를 정리해 보겠습니다.'], ['What is the next step?', '다음 단계는 무엇인가요?'], ["I'll send you a summary by email.", '정리한 내용을 이메일로 보내 드리겠습니다.'],
      ['It was a very helpful meeting.', '큰 도움이 된 회의였습니다.'], ['We look forward to working with you.', '함께 일하게 되기를 기대합니다.'], ['Please come and visit us in Korea.', '한국에 꼭 한번 와 주세요.']]],
  ],
  stud: [
    ['보기', [
      ['Could we see this stallion, please?', '이 씨수말을 볼 수 있을까요?'], ['Could you walk him for us, please?', '걷는 모습을 보여 주시겠어요?'], ['What is his temperament like?', '성격은 어떤가요?'],
      ['How tall is he?', '키가 얼마나 되나요?'], ['Could I have his pedigree page?', '혈통표를 받을 수 있을까요?'], ['May I take pictures and videos?', '사진과 영상을 찍어도 될까요?']]],
    ['교배료', [
      ['What is his stud fee this year?', '올해 교배료가 얼마인가요?'], ['Does the fee come with a live foal guarantee?', '살아 있는 망아지가 태어나야 내는 조건인가요?'], ['When is the fee due?', '교배료는 언제까지 내야 하나요?'],
      ['Is there a discount for two or more mares?', '씨암말을 2두 이상 보내면 할인이 되나요?'], ['Is there any room on the fee?', '교배료를 조금 조정할 수 있을까요?'], ['Do you offer foal shares?', '망아지를 함께 소유하는 조건도 있나요?']]],
    ['자마', [
      ['How are his foals turning out?', '자마들은 어떻게 나오고 있나요?'], ['What distance suits his runners?', '자마들은 어느 거리에 잘 맞나요?'], ['How did his yearlings sell this year?', '올해 1세마 자마들은 어떻게 팔렸나요?'],
      ['Which of his runners has done the best?', '자마 가운데 어느 말이 가장 잘 뛰었나요?'], ['How was his own racing career?', '이 씨수말 자신의 경주 성적은 어땠나요?'], ['Why was he retired from racing?', '왜 경주에서 은퇴했나요?']]],
    ['교배', [
      ['How many mares did he cover last season?', '지난 시즌에 씨암말 몇 두와 교배했나요?'], ['What kind of mares suit him best?', '어떤 씨암말과 잘 맞나요?'], ['What is his conception rate?', '수태율은 얼마나 되나요?'],
      ['Is his book full for this season?', '이번 시즌 교배 예약이 다 찼나요?'], ['When does the breeding season start?', '교배 시즌은 언제 시작하나요?'], ['What health papers does the mare need?', '씨암말은 어떤 검사 서류가 필요한가요?']]],
    ['마무리', [
      ['Could you send me the contract?', '계약서를 보내 주시겠어요?'], ['Who should I contact about a booking?', '교배 예약은 어느 분께 연락하면 되나요?'], ['Is there another stallion you would recommend?', '추천하실 만한 다른 씨수말이 있나요?'],
      ['I need to talk it over with my team.', '팀과 의논해야 합니다.'], ["I'll call you next week.", '다음 주에 전화드리겠습니다.'], ['Thank you for showing us around.', '안내해 주셔서 감사합니다.']]],
  ],
  mare: [
    ['씨암말', [
      ['When is this mare due to foal?', '이 씨암말은 분만 예정일이 언제인가요?'], ['Which stallion is she in foal to?', '어느 씨수말의 망아지를 배고 있나요?'], ['How old is she?', '몇 살인가요?'],
      ['How many foals has she had?', '지금까지 망아지를 몇 두 낳았나요?'], ['How have her foals done at the races?', '이 씨암말의 자마들은 경주 성적이 어떤가요?'], ['Does she get in foal easily?', '임신은 잘 되는 편인가요?']]],
    ['망아지', [
      ['Could I see the foal walk, please?', '망아지가 걷는 모습을 볼 수 있을까요?'], ['When was this foal born?', '이 망아지는 언제 태어났나요?'], ['Is it a colt or a filly?', '수망아지인가요, 암망아지인가요?'],
      ['How do the legs look?', '다리는 어때 보이나요?'], ['When do you wean the foals?', '망아지 이유는 언제 하나요?'], ['Are you going to sell this foal?', '이 망아지는 파실 건가요?']]],
    ['건강', [
      ['Did the foaling go well?', '분만은 순조로웠나요?'], ['Is the foal nursing well?', '망아지는 젖을 잘 먹나요?'], ['Are her vaccinations up to date?', '예방 접종은 제때 다 했나요?'],
      ['How often does the vet come?', '수의사는 얼마나 자주 오나요?'], ['How often are the hooves trimmed?', '발굽은 얼마나 자주 깎나요?'], ['What do you feed them?', '무엇을 먹이나요?']]],
    ['교배', [
      ['Which stallion is she going to this year?', '올해는 어느 씨수말과 교배하나요?'], ['When will you check her for pregnancy?', '임신 확인은 언제 하나요?'], ['Which stallion would suit her?', '어떤 씨수말이 잘 맞을까요?'],
      ['Could I see her produce record?', '이 씨암말의 자마 성적표를 볼 수 있을까요?'], ["We're looking for a mare with speed.", '스피드가 있는 씨암말을 찾고 있습니다.'], ['Is this mare for sale?', '이 씨암말은 파시나요?']]],
    ['목장', [
      ['How much is the board per day?', '하루 위탁 관리비는 얼마인가요?'], ['How many mares do you have here?', '여기에 씨암말이 몇 두 있나요?'], ['How big is the farm?', '목장은 얼마나 넓은가요?'],
      ['How long do they stay out each day?', '하루에 얼마나 밖에 나가 있나요?'], ['Could you show us the foaling barn?', '분만 마사를 보여 주시겠어요?'], ['May I take pictures here?', '여기서 사진을 찍어도 될까요?']]],
  ],
  sale: [
    ['보기', [
      ['Could I see this horse, please?', '이 말을 볼 수 있을까요?'], ['Could you walk the horse for me, please?', '말이 걷는 모습을 보여 주시겠어요?'], ['Could you walk the horse one more time?', '한 번 더 걷게 해 주시겠어요?'],
      ['Could you stand the horse up for me?', '말을 바르게 세워 주시겠어요?'], ['How is the temperament?', '성격은 어떤가요?'], ['May I take a video?', '영상을 찍어도 될까요?']]],
    ['혈통', [
      ['Could you tell me about the family?', '이 말의 집안을 설명해 주시겠어요?'], ['Are there any updates to the pedigree page?', '혈통표에 새로 더해진 성적이 있나요?'], ['How have the siblings done?', '형제자매들은 성적이 어떤가요?'],
      ['What distance suits this family?', '이 혈통은 어느 거리에 잘 맞나요?'], ['Is the dam still being bred?', '모마는 지금도 번식을 하고 있나요?'], ['How is the sire doing this year?', '부마는 올해 성적이 어떤가요?']]],
    ['수의', [
      ['Are the X-rays and the scope in the repository?', '엑스레이와 내시경 자료가 레포지토리에 있나요?'], ['Is there anything I should know about the X-rays?', '엑스레이에서 알아 둘 점이 있나요?'], ['Has the horse had any surgery?', '이 말은 수술한 적이 있나요?'],
      ['Did the horse scope well?', '내시경 결과는 좋았나요?'], ['Could my vet examine the horse?', '저희 수의사가 이 말을 검사해도 될까요?'], ['Does the horse have any bad habits?', '나쁜 버릇이 있나요?']]],
    ['응찰', [
      ['What do you think this horse will bring?', '이 말이 얼마쯤에 팔릴 것 같으세요?'], ['What is the reserve?', '최저 낙찰가는 얼마인가요?'], ['About what time will this horse sell?', '이 말은 몇 시쯤 경매하나요?'],
      ['Where do I register to bid?', '응찰 등록은 어디서 하나요?'], ["I'm still thinking about it.", '아직 생각 중입니다.'], ['Is the horse still for sale?', '이 말을 지금도 살 수 있나요?']]],
    ['산 뒤', [
      ['Where do I sign the sales ticket?', '매매 확인서는 어디서 서명하나요?'], ['When do I have to pay?', '대금은 언제까지 내야 하나요?'], ['Could you help me arrange the shipping?', '말 수송을 도와주실 수 있나요?'],
      ['When does the horse have to leave here?', '말을 언제까지 데려가야 하나요?'], ["I'd like to insure the horse today.", '오늘 말 보험을 들고 싶습니다.'], ['What papers do I need to export the horse?', '말을 수출하려면 어떤 서류가 필요한가요?']]],
  ],
  train: [
    ['1세마', [
      ['How is the breaking going?', '순치는 잘 되고 있나요?'], ['When will you start riding the yearling?', '언제부터 사람을 태우나요?'], ['What is the temperament like?', '성격은 어떤가요?'],
      ['Is the horse used to the saddle now?', '이제 안장에 익숙해졌나요?'], ['Is the horse eating well?', '잘 먹고 있나요?'], ['How much has the horse grown?', '얼마나 자랐나요?']]],
    ['신마', [
      ['Has the horse had any gate schooling yet?', '출발대 연습은 했나요?'], ['When will the horse start breezing?', '브리즈는 언제부터 하나요?'], ['When do you think the first race will be?', '첫 경주는 언제쯤으로 보세요?'],
      ['Does this horse look like a sprinter or a router?', '단거리형으로 보이나요, 장거리형으로 보이나요?'], ['Is this horse precocious or a late developer?', '조숙한 편인가요, 늦게 크는 편인가요?'], ['How does this one compare with the others?', '다른 말들과 비교하면 어떤가요?']]],
    ['경주마', [
      ['How did the last breeze go?', '지난번 브리즈는 어땠나요?'], ['What is the training plan for this week?', '이번 주 조교 계획은 어떻게 되나요?'], ['When can the horse go back to the racetrack?', '언제 경마장으로 돌아갈 수 있나요?'],
      ['Is the horse completely sound?', '다리에 이상은 전혀 없나요?'], ['How far did the horse gallop today?', '오늘 구보는 얼마나 했나요?'], ['Who usually rides the horse?', '평소에 누가 타나요?']]],
    ['보기', [
      ['Could I watch the horse train this morning?', '오늘 아침에 조교하는 모습을 볼 수 있을까요?'], ['What time does the horse go out to train?', '몇 시에 조교하러 나가나요?'], ['Could I see the horse walk, please?', '말이 걷는 모습을 볼 수 있을까요?'],
      ['Could I see the training log?', '조교 기록을 볼 수 있을까요?'], ['Could you send me a video every week?', '매주 영상을 보내 주시겠어요?'], ['May I take pictures here?', '여기서 사진을 찍어도 될까요?']]],
    ['비용', [
      ['What is your day rate?', '하루 위탁비는 얼마인가요?'], ['What does the day rate include?', '하루 위탁비에는 무엇이 포함되나요?'], ['Are vet bills separate?', '진료비는 따로 내나요?'],
      ['Please call me before any treatment.', '치료하기 전에 먼저 전화해 주세요.'], ['When can you ship the horse?', '말을 언제 보내실 수 있나요?'], ['Please send me the bill by email.', '청구서를 이메일로 보내 주세요.']]],
  ],
  track: [
    ['마방', [
      ['Which barn is our horse in?', '저희 말은 어느 마방에 있나요?'], ['How is the horse doing these days?', '요즘 말 상태는 어떤가요?'], ['Is the horse eating well?', '잘 먹고 있나요?'],
      ['May I pet the horse?', '말을 쓰다듬어도 될까요?'], ['May I give the horse a carrot?', '당근을 줘도 될까요?'], ['Where do I get a visitor pass?', '출입증은 어디서 받나요?']]],
    ['조교', [
      ['Could I watch the workout tomorrow morning?', '내일 아침 조교를 볼 수 있을까요?'], ['What time does the horse go out to train?', '몇 시에 조교하러 나가나요?'], ['How did the horse work today?', '오늘 조교는 어땠나요?'],
      ['What was the time for that work?', '그 조교의 기록은 얼마였나요?'], ['Who rode the horse this morning?', '오늘 아침에는 누가 탔나요?'], ['Is the horse ready to run?', '출전할 준비가 됐나요?']]],
    ['출전', [
      ['When is the next race, and what is the distance?', '다음 경주는 언제이고, 거리는 얼마인가요?'], ['Who is going to ride?', '어느 기수가 타나요?'], ['What post position did we get?', '몇 번 게이트를 받았나요?'],
      ['How do you plan to run the race?', '경주는 어떻게 풀어 갈 계획인가요?'], ['How do you like our chances?', '저희 말의 승산을 어떻게 보세요?'], ['Why was the horse scratched?', '왜 출전이 취소됐나요?']]],
    ['경주 뒤', [
      ['How did the horse come out of the race?', '경주를 뛴 뒤 말 상태는 어떤가요?'], ['What did the jockey say?', '기수는 뭐라고 했나요?'], ['What happened in the race?', '경주에서 무슨 일이 있었나요?'],
      ['When will the horse run next?', '다음에는 언제 뛰나요?'], ['Could you send me the replay?', '경주 영상을 보내 주시겠어요?'], ['Congratulations on the win!', '우승을 축하합니다!']]],
    ['관람', [
      ['Where is the paddock?', '예시장이 어디예요?'], ['What time is the first race?', '첫 경주는 몇 시예요?'], ['Which horse do you like in this race?', '이 경주에서는 어느 말이 좋아 보이세요?'],
      ['Where can I get a program?', '출마표 책자는 어디서 구해요?'], ['How do I place a bet?', '마권은 어떻게 사요?'], ['Which way is the grandstand?', '관람대는 어느 쪽이에요?']]],
  ],
  rehab: [
    ['상태', [
      ['How is the leg today?', '오늘 다리 상태는 어떤가요?'], ['Is there still any heat or swelling?', '아직 열감이나 부기가 있나요?'], ['Does the horse seem to be in pain?', '말이 아파하는 것 같나요?'],
      ['Is the horse walking normally?', '정상으로 걷고 있나요?'], ['Is the horse better than last week?', '지난주보다 나아졌나요?'], ['Is the horse eating well?', '잘 먹고 있나요?']]],
    ['치료', [
      ['What treatment is the horse getting now?', '지금 어떤 치료를 받고 있나요?'], ['How often do you do the treatment?', '치료는 얼마나 자주 하나요?'], ['How long will the treatment take?', '치료는 얼마나 걸리나요?'],
      ['Is the horse on any medication?', '지금 쓰는 약이 있나요?'], ['Is there another treatment we could try?', '해 볼 만한 다른 치료가 있나요?'], ['Please call me before any new treatment.', '새 치료를 하기 전에 먼저 전화해 주세요.']]],
    ['운동', [
      ['How long do you walk the horse each day?', '하루에 얼마나 걷게 하나요?'], ['When can the horse go out in the paddock?', '언제 방목지에 나갈 수 있나요?'], ['Is the horse ready for the water treadmill?', '이제 수중 트레드밀을 해도 되나요?'],
      ['When can the horse start jogging?', '속보는 언제 시작할 수 있나요?'], ['How does the horse look at the jog?', '속보할 때 걸음은 어때 보이나요?'], ["Let's not rush it.", '서두르지 말고 가죠.']]],
    ['복귀', [
      ['When is the next recheck?', '다음 재검은 언제인가요?'], ['When can the horse go back into training?', '언제 조교를 다시 시작할 수 있나요?'], ['What does the vet say about racing again?', '다시 경주를 뛰는 것에 대해 수의사는 뭐라고 하나요?'],
      ['Could the injury come back?', '부상이 재발할 수도 있나요?'], ['What should we be careful about?', '무엇을 조심해야 하나요?'], ['What is the next step?', '다음 단계는 무엇인가요?']]],
    ['자료', [
      ['Could you send me the X-rays and the vet report?', '엑스레이와 수의사 소견서를 보내 주시겠어요?'], ['Could you send me a video of the horse walking?', '말이 걷는 영상을 보내 주시겠어요?'], ['Please let me know if anything changes.', '달라지는 것이 있으면 알려 주세요.'],
      ['What is the daily rate?', '하루 비용은 얼마인가요?'], ['Is the treatment charged separately?', '치료비는 따로 내나요?'], ['Thank you for taking such good care of the horse.', '말을 잘 돌봐 주셔서 감사합니다.']]],
  ],
  vet: [
    ['검사', [
      ['What did the X-rays show?', '엑스레이 결과가 어떻게 나왔나요?'], ['How serious is it?', '얼마나 심각한가요?'], ['Which leg is it?', '어느 다리인가요?'],
      ['What caused it?', '원인이 무엇인가요?'], ['Could you show me on the screen?', '화면에서 보여 주시겠어요?'], ['Do you need to run more tests?', '검사를 더 해야 하나요?']]],
    ['수술', [
      ['Does the horse need surgery?', '수술을 해야 하나요?'], ['What are the risks?', '어떤 위험이 있나요?'], ["What happens if we don't operate?", '수술하지 않으면 어떻게 되나요?'],
      ['How long will the surgery take?', '수술은 얼마나 걸리나요?'], ['When could you do the surgery?', '수술은 언제 할 수 있나요?'], ['How did the surgery go?', '수술은 어떻게 됐나요?']]],
    ['회복', [
      ['What are the chances of racing again?', '다시 경주를 뛸 가능성은 어느 정도인가요?'], ['How long will the horse need to rest?', '얼마나 쉬어야 하나요?'], ['When can the horse leave the hospital?', '언제 퇴원할 수 있나요?'],
      ['What should we watch for?', '무엇을 눈여겨봐야 하나요?'], ['When should we come back for a recheck?', '재검은 언제 받으러 오면 되나요?'], ['Does the horse need any medicine?', '약을 써야 하나요?']]],
    ['결정', [
      ['How much will it cost?', '비용은 얼마나 드나요?'], ['I need to talk to the owner first.', '먼저 마주와 의논해야 합니다.'], ['Please go ahead.', '진행해 주세요.'],
      ['Please wait until I call you back.', '제가 다시 전화드릴 때까지 기다려 주세요.'], ["I'd like to get a second opinion.", '다른 수의사의 의견도 듣고 싶습니다.'], ['Could you email me the report?', '소견서를 이메일로 보내 주시겠어요?']]],
  ],
  horse: [
    ['보기', [
      ['Could I see the horse walk, please?', '말이 걷는 모습을 볼 수 있을까요?'], ['How old is this horse?', '이 말은 몇 살인가요?'], ['How tall is the horse?', '키가 얼마나 되나요?'],
      ['What is the temperament like?', '성격은 어떤가요?'], ['Has the horse had any injuries?', '다친 적이 있나요?'], ['What a beautiful horse!', '정말 멋진 말이네요!']]],
    ['혈통', [
      ['Could you tell me about the pedigree?', '혈통을 설명해 주시겠어요?'], ['Who is the sire?', '부마는 어떤 말인가요?'], ['Who is the dam?', '모마는 어떤 말인가요?'],
      ['Are there any good runners in the family?', '집안에 잘 뛴 말이 있나요?'], ['Does this family have speed or stamina?', '이 혈통은 스피드가 좋은가요, 지구력이 좋은가요?'], ['Could I see the pedigree page?', '혈통표를 볼 수 있을까요?']]],
    ['경주', [
      ['How has the training been going?', '요즘 조교는 어떻게 되고 있나요?'], ['When is the next race?', '다음 경주는 언제인가요?'], ['What is the best distance for this horse?', '이 말에게 가장 잘 맞는 거리는 얼마인가요?'],
      ['How many times has the horse raced?', '지금까지 몇 번 뛰었나요?'], ['Does the horse prefer dirt or turf?', '더트와 잔디 가운데 어느 쪽을 더 좋아하나요?'], ['Could I see the race record?', '경주 성적을 볼 수 있을까요?']]],
    ['거래', [
      ['Is this horse for sale?', '이 말은 파시나요?'], ['How much are you asking?', '얼마를 생각하고 계세요?'], ['May I see the vet report and X-rays?', '수의 검사 결과와 엑스레이를 볼 수 있을까요?'],
      ["We're looking for a sound horse with speed.", '건강하고 스피드가 있는 말을 찾고 있습니다.'], ['I need some time to think about it.', '생각할 시간이 조금 필요합니다.'], ['Could you help me ship the horse to Korea?', '말을 한국으로 보내는 일을 도와주실 수 있나요?']]],
    ['한국', [
      ['Have you ever seen a race in Korea?', '한국 경마를 보신 적 있으세요?'], ['Most races in Korea are run on sand.', '한국 경주는 대부분 모래 주로에서 열려요.'], ['Many racehorses in Korea come from the United States.', '한국에는 미국에서 온 경주마가 많아요.'],
      ['Korea has races almost every weekend.', '한국에서는 거의 주말마다 경마가 열려요.'], ['Are you interested in Korean racing?', '한국 경마에 관심이 있으세요?'], ['Please come and visit us in Korea.', '한국에 꼭 한번 와 주세요.']]],
  ],
};
const phrasesOf = id => (PHRASES[sitOf(id).id] || PHRASES.daily).map(([name, list]) => ({ name, list: list.map(([en, ko]) => ({ tag: '', en, ko })) }));
