// ───────────────────────── 문장 은행: 인터넷·키가 없어도 되는 답 보기 ─────────────────────────
// · BANK: 상대 말의 갈래(정규식) → 답 보기 네 개. Claude 가 답을 못 만들 때(키 없음·끊김·오류) 쓴다
// · QUICK: 어디서나 쓰는 한마디, INTRO: 통역 앱을 쓴다고 알리는 말(듣는 방식에 따라 둘)
// · 상황마다 다른 것은 32-sits.js(낱말·연습 문장·그 자리의 답 보기)와 34-phrases.js(예시 문구)
// 보기 하나 = [꼬리표, 영어, 우리말]
const BANK = [
  // 괜찮겠느냐고 동의를 묻는 말(Are you okay with that?). 아픈지 묻는 "Are you okay?"(hurt)와 다르다. first: 그 안에 어떤 낱말(경주·수술…)이 있어도 그 자리의 은행보다 먼저. 값과 내는 방법은 price·pay 로, "What time is it okay to…" 는 schedule 로
  { id: 'consent', first: true, not: /\$ ?\d|\b\d[\d,.]* ?(dollars|bucks|grand|thousand|million)\b|\bpay(ing)? (by|with|in)\b|\b(what|which|when|where|how|why)\b.*\b(is|would|will) (that|this|it)\b/, re: /\byou (be )?(okay|ok|all right|alright|good|fine|comfortable|cool) (with|if)\b|\b(is|would|will) (that|this|it) (be )?(okay|ok|all right|alright|fine)\b|\b(okay|ok|all right|alright|fine|good|cool) (with|by) you\b/, r: [
    ['좋아요', "Yes, that's fine with me.", '네, 저는 괜찮습니다.'],
    ['어려워요', "I'm sorry, but that doesn't work for me.", '죄송하지만 그건 어렵습니다.'],
    ['생각할 시간', 'I need some time to think about it.', '생각할 시간이 조금 필요합니다.'],
    ['더 설명', 'Could you explain it a little more?', '조금 더 설명해 주시겠어요?']] },
  // ── 출입국·여행
  { id: 'purpose', re: /purpose of (your )?(visit|trip|travel)|why are you (visiting|here|in (the|this))|what brings you|what are you here for|business or pleasure|reason for (your )?(visit|trip)/, r: [
    ['업무', "I'm here on business.", '업무로 왔습니다.'],
    ['관광', "I'm here for sightseeing.", '관광하러 왔어요.'],
    ['회의', "I'm here to attend a meeting.", '회의에 참석하러 왔습니다.'],
    ['방문', "I'm visiting friends.", '친구를 만나러 왔어요.']] },
  { id: 'since', re: /how long have you|how many years have you|since when/, r: [
    ['몇 년', 'For about two years.', '2년쯤 됐어요.'],
    ['10년 넘게', 'For more than ten years.', '10년이 넘었어요.'],
    ['최근', 'Just since last week.', '지난주부터예요.'],
    ['처음', 'This is my first time.', '이번이 처음이에요.']] },
  { id: 'stay', re: /how long (are|will|do|would) you|how many (days|nights|weeks)|length of (your )?stay|when (are you|do you|will you) (leaving|leave|going (back|home)|go (back|home)|head(ing)? (back|home)|fly(ing)? (back|home))/, r: [
    ['사흘', 'For three days.', '사흘 동안이요.'],
    ['일주일', 'For about a week.', '일주일쯤이요.'],
    ['2주', 'For about two weeks.', '2주쯤이요.'],
    ['미정', "I haven't decided yet.", '아직 정하지 않았어요.']] },
  { id: 'lodging', re: /where (are|will|do|would) you (be )?(plan(ning)? to )?(stay|staying)|address (where|while) you/, r: [
    ['시내 호텔', 'At a hotel downtown.', '시내 호텔에 묵어요.'],
    ['공항 근처', 'At a hotel near the airport.', '공항 근처 호텔이요.'],
    ['주소', "I'll show you the address.", '주소를 보여 드릴게요.'],
    ['지인 집', 'At a friend\'s place.', '친구 집에 있어요.']] },
  // 농장에 다녀왔는지 묻는 말만(목장에서도 방역 때문에 묻는다). "Welcome to our farm!" 처럼 farm 이 들었을 뿐인 말은 아니다. 입국심사·공항은 32-sits.js 의 livestock
  { id: 'farm', ask: true, not: /\b(our|this|the|your|my) (\w+ )?(farms?|ranch(es)?)\b|\bfirst (time|visit)\b|\b(grow|grew|live[ds]?|living|own(ed)?|buy|bought|raised?)\b/, re: /\b(have|has|had|did|were|was) (you|anyone|anybody|any of you)\b.*\b(farms?|ranch(es)?|livestock|farm animals?|cattle)\b/, r: [
    ['다녀옴', 'Yes, I visited a horse farm recently.', '네, 얼마 전에 말 농장에 다녀왔어요.'],
    ['안 감', "No, I haven't been to a farm.", '아니요, 농장에 가지 않았어요.'],
    ['깨끗함', 'Yes, but my shoes and clothes are clean.', '네, 하지만 신발과 옷은 깨끗해요.'],
    ['되묻기', 'Is there anything I need to do?', '제가 해야 할 일이 있나요?']] },
  { id: 'declare', re: /anything to declare|(carrying|bringing|have) any (food|fruit|meat|plants?|cash|alcohol|medicine)\b(?! (allerg|restriction))|any (food|fruit|meat|plants?) (with|in)/, r: [
    ['없음', 'No, nothing to declare.', '아니요, 신고할 것이 없어요.'],
    ['음식', 'Yes, I have some food.', '네, 음식이 조금 있어요.'],
    ['약', 'I have some medicine for myself.', '제가 먹는 약이 조금 있어요.'],
    ['잘 모름', "I'm not sure. Could you take a look?", '잘 모르겠어요. 봐 주시겠어요?']] },
  { id: 'first', re: /(is|was) (this|it|that) your first|have you (ever )?(been (here|there|to)|visited)|first (time|visit|trip) (here|in|to|on|at)/, r: [   // "처음이세요?"에도 "와 보셨어요?"에도 맞게 네·아니요 없이
    ['처음', 'This is my first time.', '이번이 처음이에요.'],
    ['와 봄', "I've been here before.", '전에 와 봤어요.'],
    ['작년', 'I came here last year, too.', '작년에도 왔어요.'],
    ['가 보고 싶음', "No, but I'd love to go someday.", '아니요, 하지만 언젠가 가 보고 싶어요.']] },
  { id: 'papers', re: /\b(passport|photo id|identification|driver'?s license|boarding pass|some id|your id)\b/, r: [
    ['여기요', 'Here you go.', '여기 있어요.'],
    ['잠깐만', 'Just a moment, please.', '잠깐만 기다려 주세요.'],
    ['두고 옴', 'I left it at the hotel.', '호텔에 두고 왔어요.'],
    ['되묻기', 'Which document do you need?', '어떤 서류가 필요하세요?']] },
  { id: 'bags', re: /\b(bags?|luggage|suitcases?|carry ?on)\b.*\b(check|checking|pack|packed|how many|scale|open)\b|\b(check|checking|how many|open|packed)\b.*\b(bags?|luggage|suitcases?)\b/, r: [
    ['하나', 'Just one bag to check.', '부칠 짐은 하나예요.'],
    ['기내용만', 'I only have a carry-on.', '기내용 가방만 있어요.'],
    ['직접 쌈', 'Yes, I packed it myself.', '네, 제가 직접 쌌어요.'],
    ['추가 요금', 'Is there an extra charge?', '추가 요금이 있나요?']] },
  // ── 인사·소개
  { id: 'howareyou', re: /how('s| is) (it going|everything going|your day)|how are you( doing| today| feeling)?$|how are you (doing|today|this)|how have you been|how are things|what's up|how do you do/, r: [
    ['잘 지내요', "I'm doing well, thank you. How are you?", '잘 지내요. 잘 지내시죠?'],
    ['아주 좋아요', 'Great, thank you!', '아주 좋아요. 감사합니다!'],
    ['조금 피곤', 'Good, but a little tired from the flight.', '좋아요. 비행기를 타고 와서 조금 피곤하네요.'],
    ['바빠요', 'Busy, but good.', '바쁘지만 잘 지내요.']] },
  { id: 'name', re: /(what's|what is|may i have|can i (get|have)|could i (get|have)) (your|a|the) (full |last |first )?name|name for the (order|reservation)|who am i speaking|spell (your|that|it)/, r: [
    ['보여 주기', "I'll show you my name.", '제 이름을 보여 드릴게요.'],
    ['명함', "Here's my business card.", '제 명함입니다.'],
    ['여권', "It's on my passport.", '여권에 적혀 있어요.'],
    ['적기', 'Could I write it down for you?', '제가 적어 드려도 될까요?']] },
  { id: 'meet', re: /(nice|good|great|pleased|pleasure|glad|happy) (to|meeting|seeing) (meet|see|you)|(nice|good|great) (meeting|seeing) you|my name is|let me introduce/, r: [
    ['반가워요', 'Nice to meet you, too.', '저도 만나서 반갑습니다.'],
    ['영광', "It's a pleasure to meet you.", '뵙게 되어 기쁩니다.'],
    ['말씀 들음', "I've heard a lot about you.", '말씀 많이 들었습니다.'],
    ['감사', 'Thank you for making time today.', '오늘 시간 내 주셔서 감사합니다.']] },
  { id: 'from', re: /where (are|r) you (guys )?from|where do you come from|which country|what country|where's home/, r: [
    ['한국', "I'm from Korea.", '한국에서 왔어요.'],
    ['되묻기', "I'm from Korea. Have you ever been there?", '한국에서 왔어요. 가 보신 적 있으세요?'],
    ['어제 도착', 'I came from Korea yesterday.', '어제 한국에서 왔어요.'],
    ['당신은요', "I'm from Korea. How about you?", '한국에서 왔어요. 당신은요?']] },
  { id: 'job', re: /what do you do( for (a living|work))?$|what do you do for|what's your (job|occupation|line of work)|what is your (job|occupation)|where do you work|what kind of (work|business)|who do you work for/, r: [
    ['회사원', 'I work for a company in Korea.', '한국에 있는 회사에 다녀요.'],
    ['연구', 'I do research.', '연구 일을 해요.'],
    ['사업', 'I run my own business.', '제 사업을 하고 있어요.'],
    ['명함', "Here's my business card.", '제 명함입니다.']] },
  // ── 식당·카페
  { id: 'party', re: /how many (people|persons|guests|in your party|of you)|party of|table for (how many|one|two|three|four)/, r: [
    ['한 명', 'Just one.', '한 명이요.'],
    ['두 명', 'Two, please.', '두 명이요.'],
    ['네 명', 'Four, please.', '네 명이요.'],
    ['더 옴', "We're waiting for one more person.", '한 명이 더 올 거예요.']] },
  { id: 'reserve', re: /(have|got|make|made) a reservation|do you have a booking|under what name|what name is (it|the)|reservation (name|number|under)|confirmation number/, r: [
    ['예약함', 'Yes, I have a reservation.', '네, 예약했어요.'],
    ['예약 안 함', "No, I don't. Is there anything available?", '아니요. 자리가 있을까요?'],
    ['화면 보여 주기', "I'll show you my confirmation.", '예약 확인 화면을 보여 드릴게요.'],
    ['지금 예약', 'Could I make one now?', '지금 예약할 수 있을까요?']] },
  { id: 'steak', re: /(steak|burger|meat|eggs?|it|that) (cooked|done|prepared)|how (would|do) you (like|want) (your|the) (steak|burger|eggs?|meat)|medium rare|well done or/, r: [
    ['미디엄', 'Medium, please.', '미디엄으로 주세요.'],
    ['미디엄 레어', 'Medium rare, please.', '미디엄 레어로 주세요.'],
    ['완전히 익힘', 'Well done, please.', '완전히 익혀 주세요.'],
    ['추천', 'How do you recommend it?', '어떻게 먹는 게 좋아요?']] },
  { id: 'allergy', not: /\b(he|she|him|her|the (horse|mare|colt|filly|foal))\b/, re: /allerg|dietary|anything you (don't|can't|cannot) eat|food restrictions/, r: [
    ['없음', "No, I don't have any allergies.", '아니요, 알레르기는 없어요.'],
    ['갑각류', "I can't eat shellfish.", '갑각류를 못 먹어요.'],
    ['견과류', "I can't eat nuts.", '견과류를 못 먹어요.'],
    ['안 맵게', 'Not too spicy, please.', '너무 맵지 않게 해 주세요.']] },
  { id: 'drink', re: /(something|anything) to drink|start (you|off|with).*drink|drinks?( for you)?$|coffee or tea|still or sparkling|(get|like|want) (you )?(some )?(water|coffee|tea|wine|a drink)/, r: [
    ['물', 'Just water, please.', '물만 주세요.'],
    ['커피', 'Coffee, please.', '커피 주세요.'],
    ['맥주', "I'll have a beer, please.", '맥주로 할게요.'],
    ['괜찮아요', "I'm fine for now, thank you.", '지금은 괜찮아요. 감사합니다.']] },
  { id: 'order', re: /ready to order|(take|get) your order|what (can|could|would|may) (i|we) (get|bring|make)( for)? (you|started)|what (would|will|do) you (like|have|want) (to (eat|order|have)|for (dinner|lunch|breakfast|dessert))|what would you like$|what'll (it|you)|decided (yet|on)/, r: [
    ['추천', 'What do you recommend?', '추천해 주실 게 있나요?'],
    ['이걸로', "I'll have this one, please.", '이걸로 주세요.'],
    ['조금 뒤', 'Could I have a few more minutes?', '조금 있다가 주문할게요.'],
    ['같은 걸로', 'The same for me, please.', '저도 같은 걸로 주세요.']] },
  // 방이 어떤지, 다 괜찮은지 묻는 말. 음식 이야기(meal)는 식당이거나 음식이라고 말했을 때만
  { id: 'howwas', ask: true, re: /\bhow (was|did you like) (your|the) (stay|flight|trip|drive|ride|visit|tour|night|weekend|show)\b|\bdid you (sleep (well|okay|ok|all right)|have a (good|nice|great|safe|pleasant)|enjoy (your|the))\b/, r: [
    ['좋았어요', 'It was great, thank you.', '아주 좋았어요. 감사합니다.'],
    ['피곤', "It was good, but I'm a little tired.", '좋았는데 조금 피곤하네요.'],
    ['괜찮았어요', 'Not bad, thank you.', '괜찮았어요. 감사합니다.']] },
  { id: 'room', ask: true, not: /\b(breakfast|dinner|lunch|meals?|food|key|rate|price)\b/, re: /\b(everything|how('s| is| are| was| do you like| did you like))\b.*\b(your|the) (room|suite)\b|\b(is|are|was) (the|your) (room|suite|bed)s?\b.*\b(okay|ok|all right|alright|fine|good|comfortable|clean|warm|quiet|nice)\b|\b(problems?|issues?|trouble|wrong) with (your|the) (room|suite)\b/, r: [
    ['좋아요', 'Everything is great, thank you.', '다 좋아요. 감사합니다.'],
    ['수건', 'Could I get some more towels, please?', '수건을 더 주시겠어요?'],
    ['고장', "Something isn't working. Could you send someone?", '안 되는 것이 있어요. 사람을 보내 주시겠어요?'],
    ['다른 방', 'Could I move to another room?', '다른 방으로 옮길 수 있을까요?']] },
  { id: 'allgood', ask: true, out: ['food'], not: /\b(food|meals?|order|dish|steak|table|drinks?|coffee|tast(e|es|ing))\b/, re: /\beverything (is |was |going )?(okay|ok|all right|alright|good|fine)\b|\bhow('s| is| are| was) everything\b/, r: [
    ['괜찮아요', 'Everything is fine, thank you.', '다 괜찮아요. 감사합니다.'],
    ['도움', 'I need a little help, please.', '조금 도와주시겠어요?'],
    ['질문', 'May I ask you something?', '뭐 좀 여쭤봐도 될까요?']] },
  { id: 'meal', at: { food: /\beverything\b.*\b(okay|ok|all right|alright|good|fine)\b|\bhow('s| is| are| was) everything\b/ }, re: /how (is|was|are|were|'s) (the (food|meal|steak|soup|coffee)|your (food|meal|steak|lunch|dinner|breakfast))|how's (the food|your (meal|food))|enjoy(ing|ed)? (your|the) (meal|food)|everything (is )?tast|everything (is |was )?(okay|ok|all right|alright|good|fine) with (your|the) (food|meals?|order|dish|steak|table|drinks?|coffee)/, r: [
    ['맛있어요', "It's delicious, thank you.", '맛있어요. 감사합니다.'],
    ['물 더', 'Could I get some more water, please?', '물 좀 더 주시겠어요?'],
    ['계산서', 'Could we have the check, please?', '계산서 부탁드려요.'],
    ['주문과 다름', "I'm sorry, but this isn't what I ordered.", '죄송하지만 제가 주문한 것이 아니에요.']] },
  { id: 'togo', re: /(for )?here or to go|to go or (for )?here|eat(ing)? in or|dine in/, r: [
    ['먹고 갈게요', 'For here, please.', '여기서 먹고 갈게요.'],
    ['포장', 'To go, please.', '포장해 주세요.'],
    ['반반', 'This one to go, please.', '이건 포장해 주세요.']] },
  { id: 'pay', re: /cash or|card or|credit or debit|how (would|will|are|do) you (like to |want to |going to )?pay|pay(ing)? (by|with|in)|tap or insert|insert (your|the) card|swipe|put (this|that|it) on (your|the)/, r: [
    ['카드', 'By card, please.', '카드로 할게요.'],
    ['현금', 'Cash, please.', '현금으로 할게요.'],
    ['이 카드', 'Do you take this card?', '이 카드 되나요?'],
    ['따로', 'Separate checks, please.', '따로 계산할게요.']] },
  { id: 'receipt', re: /receipt/, r: [
    ['네', 'Yes, please.', '네, 주세요.'],
    ['괜찮아요', "No, that's okay.", '아니요, 괜찮아요.'],
    ['이메일', 'Could you email it to me?', '이메일로 보내 주시겠어요?']] },
  { id: 'else', re: /(anything|something) else|(is|will|would) that (be )?(all|everything|it)|need anything/, r: [
    ['그게 다예요', "That's all, thank you.", '그게 다예요. 감사합니다.'],
    ['하나 더', 'One more thing, please.', '하나만 더 부탁드려요.'],
    ['계산', "I'd like to pay now, please.", '이제 계산할게요.'],
    ['없어요', "No, I'm good. Thank you.", '아니요, 괜찮아요. 감사합니다.']] },
  // ── 호텔
  { id: 'checkin', re: /check(ing)? ?in\b/, r: [
    ['예약함', 'Yes, I have a reservation.', '네, 예약했어요.'],
    ['여권', "Here's my passport.", '여권 여기 있어요.'],
    ['일찍', 'Is early check-in possible?', '일찍 체크인할 수 있나요?'],
    ['짐 맡기기', 'Could I leave my bags here?', '짐을 여기 맡길 수 있을까요?']] },
  { id: 'checkout', re: /check(ing)? ?out\b/, r: [
    ['늦게', 'Could I get a late checkout?', '늦게 체크아웃할 수 있을까요?'],
    ['열쇠', "Yes, here's my key.", '네, 키 여기 있어요.'],
    ['짐 맡기기', 'Could you hold my bags for a while?', '짐을 잠시 맡아 주시겠어요?'],
    ['영수증', 'Could I get a receipt, please?', '영수증 부탁드려요.']] },
  { id: 'whattime', re: /what time (would|do|will|should|shall|can) (you|we|i)\b|when (would|do) you (like|want)/, r: [
    ['일곱 시', 'At seven, please.', '일곱 시요.'],
    ['여덟 시', 'At eight, please.', '여덟 시요.'],
    ['아무 때나', 'Any time is fine with me.', '저는 아무 때나 괜찮아요.'],
    ['되묻기', 'What time do you recommend?', '몇 시가 좋을까요?']] },
  { id: 'breakfast', re: /breakfast|wake ?up call/, r: [
    ['몇 시', 'What time does it start?', '몇 시에 시작해요?'],
    ['네', 'Yes, please.', '네, 부탁드려요.'],
    ['포함', 'Is it included?', '포함되어 있나요?'],
    ['괜찮아요', 'No, thank you.', '아니요, 괜찮습니다.']] },
  // ── 택시·길
  { id: 'whereto', re: /where (to|are you (going|headed|heading|off to)|can i take you|would you like to go|do you (need|want) to go)|what's the address|which (hotel|terminal|airline)/, r: [
    ['주소', 'To this address, please.', '이 주소로 가 주세요.'],
    ['공항', 'To the airport, please.', '공항으로 가 주세요.'],
    ['걸리는 시간', 'How long will it take?', '얼마나 걸려요?'],
    ['요금', 'How much will it be?', '요금이 얼마나 나올까요?']] },
  { id: 'route', re: /turn (left|right)|go straight|\bblocks?\b|on (your|the) (left|right)|across from|next to the|around the corner|down the (street|hall|road)/, r: [
    ['지도로', 'Could you show me on the map?', '지도에서 보여 주시겠어요?'],
    ['걸어서', 'How far is it on foot?', '걸어서 얼마나 걸려요?'],
    ['알겠어요', "Got it. Thank you so much.", '알겠어요. 정말 감사합니다.'],
    ['다시', 'Could you say that again, slowly?', '천천히 다시 말씀해 주시겠어요?']] },
  // ── 쇼핑
  { id: 'browse', re: /(can|may|could) i help you|how (can|may|could) i help|help you (find|with)|looking for (anything|something)|are you being helped|what are you looking for/, r: [
    ['구경 중', "I'm just looking, thank you.", '그냥 구경하고 있어요. 감사합니다.'],
    ['선물', "I'm looking for a gift.", '선물을 찾고 있어요.'],
    ['도움 부탁', 'Yes, please. I need some help.', '네, 도움이 필요해요.'],
    ['화장실', 'Where is the restroom?', '화장실이 어디예요?']] },
  { id: 'size', re: /(what|which) size|small,? medium|try (it|this|them|that|these) on|fitting room/, r: [
    ['작은 것', 'A small, please.', '작은 걸로 주세요.'],
    ['중간', 'A medium, please.', '중간 걸로 주세요.'],
    ['큰 것', 'A large, please.', '큰 걸로 주세요.'],
    ['입어 보기', 'Could I try it on?', '입어 봐도 될까요?']] },
  // ── 병원·위급
  { id: 'hurt', re: /what's (wrong|the (matter|problem))|what is (wrong|the (matter|problem))|where does it hurt|are you (hurt|sick|(ok|okay|alright|all right)\b(?! (with|if)\b))|what (are your )?symptoms|what seems to be|how do you feel/, r: [
    ['괜찮아요', "I'm okay, thank you.", '괜찮아요. 감사합니다.'],
    ['여기 아픔', 'It hurts here.', '여기가 아파요.'],
    ['열·두통', 'I have a fever and a headache.', '열이 나고 머리가 아파요.'],
    ['병원', 'I need to see a doctor.', '병원에 가야 해요.']] },
  { id: 'ambulance', re: /ambulance|call (911|a doctor|the police|for help)/, r: [
    ['네', 'Yes, please. Right away.', '네, 바로 불러 주세요.'],
    ['괜찮아요', "No, I'm okay. Thank you.", '아니요, 괜찮아요. 감사합니다.'],
    ['주소 도움', 'Could you tell them where we are?', '우리가 있는 곳을 말해 주시겠어요?']] },
  // ── 알아들었는지·언어
  { id: 'understand', re: /(do|did|can) you (understand|follow|hear)|make(s)? sense|speak (any )?english|was that clear|is that clear|know what i mean/, r: [
    ['이해함', 'Yes, I understand.', '네, 이해했어요.'],
    ['다시', "Not quite. Could you say it again, please?", '잘 이해하지 못했어요. 다시 말씀해 주시겠어요?'],
    ['통역 앱', "A little. I'm using an interpreter app.", '조금요. 통역 앱을 쓰고 있어요.'],
    ['적어 주세요', 'Could you write it down for me?', '적어 주시겠어요?']] },
  // ── 말·경주마
  // 되묻는 답이라 상대가 물을 때는 아니다("What is your plan for this mare?" 에 걸음을 보여 달라고 하지 않게)
  { id: 'horse', say: true, re: /\b(colt|filly|mare|yearling|weanling|foal|stallion|gelding|horses?|two year old)\b/, r: [
    ['걸음 보기', 'Could I see the horse walk, please?', '말이 걷는 모습을 볼 수 있을까요?'],
    ['수의 검사', 'May I see the vet report?', '수의 검사 결과를 볼 수 있을까요?'],
    ['성격', "What's the temperament like?", '성격은 어떤가요?'],
    ['혈통', 'Could you tell me about the pedigree?', '혈통을 설명해 주시겠어요?']] },
  // ── 업무
  { id: 'price', re: /(what's|what is|do you have) (your|the|a) (budget|price|offer|price range)|how much (are|would|do|can|were) you|make (me )?an offer|\$ ?\d|\b\d[\d,.]* ?(dollars|bucks|grand|thousand|million)\b|\b(asking|reserve|starting) (price|for)\b/, r: [
    ['깎기', 'Is there any room on the price?', '가격을 조금 조정할 수 있을까요?'],
    ['생각해 보기', 'Let me think about it.', '생각해 보겠습니다.'],
    ['적어 달라기', 'Could you write the number down for me?', '숫자를 적어 주시겠어요?'],
    ['예산 초과', "That's a little over my budget.", '제 예산을 조금 넘네요.']] },
  { id: 'opinion', re: /what do you think|how does (that|this|it) (sound|look)|(does|would) (that|this|it) (work|sound)|sound(s)? good|do you agree|what's your (opinion|take|view)/, r: [
    ['좋아요', 'That sounds good to me.', '저는 좋습니다.'],
    ['생각할 시간', 'I need some time to think about it.', '생각할 시간이 조금 필요합니다.'],
    ['더 설명', 'Could you explain it a little more?', '조금 더 설명해 주시겠어요?'],
    ['걱정', 'I have one concern about it.', '한 가지 걱정되는 점이 있습니다.']] },
  { id: 'questions', re: /(any|have|got) (other )?(questions|concerns|thoughts|feedback|comments)/, r: [
    ['없음', 'No questions for now, thank you.', '지금은 질문이 없습니다. 감사합니다.'],
    ['하나 있음', 'Yes, I have one question.', '네, 질문이 하나 있습니다.'],
    ['이메일로', "I'll email you if I have any.", '생기면 이메일로 여쭤볼게요.'],
    ['자료', 'Could you send me the details?', '자세한 자료를 보내 주시겠어요?']] },
  { id: 'whendid', ask: true, re: /\b(when|what (time|day|date)) (did|was|were)\b/, r: [
    ['오늘', 'This morning.', '오늘 아침이요.'],
    ['어제', 'Yesterday.', '어제요.'],
    ['지난주', 'Last week.', '지난주예요.'],
    ['기억 안 남', "I don't remember exactly.", '정확히 기억나지 않아요.']] },
  { id: 'schedule', re: /(when|what (time|day|date)) (can|could|should|would|do|does|is|are|will|works|did)|are you (free|available)|(what|how) about (tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next)|(meet|see you|call) (tomorrow|next|on)|your schedule/, r: [
    ['내일 오전', 'Tomorrow morning works for me.', '내일 오전이 좋습니다.'],
    ['오늘 오후', 'This afternoon would be better.', '오늘 오후가 더 좋습니다.'],
    ['확인해 볼게요', 'Let me check my schedule.', '일정을 확인해 보겠습니다.'],
    ['되묻기', 'What time is good for you?', '몇 시가 편하세요?']] },
  { id: 'contact', re: /(your|an?) (email|e mail|phone number|contact|number|business card)|email (you|address)|reach you|keep in touch|stay in touch/, r: [
    ['명함', "Here's my business card.", '제 명함입니다.'],
    ['적어 주세요', 'Could you type it here for me?', '여기에 적어 주시겠어요?'],
    ['이메일', "I'll send you an email.", '이메일을 보내 드릴게요.'],
    ['상대 연락처', 'Could I have your contact information?', '연락처를 알 수 있을까요?']] },
  // ── 주고받는 말
  { id: 'wait', re: /\bhold on\b|\b(one|just a|a|give me a|wait a) (moment|second|minute|sec)\b|be right (back|with you)|please wait|bear with me/, r: [
    ['천천히', 'Sure, take your time.', '네, 천천히 하세요.'],
    ['괜찮아요', 'No problem.', '괜찮습니다.'],
    ['얼마나', 'About how long will it take?', '얼마나 걸릴까요?']] },
  { id: 'thanks', re: /\bthank(s| you)\b|appreciate/, r: [
    ['천만에요', "You're welcome.", '천만에요.'],
    ['저도요', 'Thank you, too.', '저도 감사합니다.'],
    ['기뻐요', "I'm glad I could help.", '도움이 되어 기뻐요.']] },
  { id: 'sorry', re: /\bsorry\b|apologi[sz]e|my (bad|mistake)|pardon me/, r: [
    ['괜찮아요', "That's okay.", '괜찮아요.'],
    ['문제없어요', 'No problem at all.', '전혀 문제없어요.'],
    ['걱정 마세요', "Please don't worry about it.", '신경 쓰지 마세요.']] },
  { id: 'bye', re: /good ?bye|\bbye\b|see you|take care|have a (good|nice|great|safe|wonderful)|good night|safe (travels|trip|flight)/, r: [
    ['감사', 'Thank you. You, too.', '감사합니다. 당신도요.'],
    ['또 봬요', 'I hope to see you again.', '또 뵙기를 바랍니다.'],
    ['반가웠어요', 'It was great to meet you.', '만나서 반가웠습니다.'],
    ['좋은 하루', 'Have a nice day!', '좋은 하루 보내세요!']] },
  { id: 'congrats', re: /congratulations|(great|good|nice) job|well done|that's (awesome|amazing|wonderful) (news)?/, r: [
    ['감사', 'Thank you so much.', '정말 감사합니다.'],
    ['덕분', "Thanks to everyone's help.", '모두 도와주신 덕분입니다.'],
    ['기뻐요', "I'm really happy about it.", '저도 정말 기쁩니다.']] },
  { id: 'hello', re: /^(hi|hello|hey|good (morning|afternoon|evening)|welcome)\b/, r: [
    ['인사', 'Hello! Nice to meet you.', '안녕하세요. 만나서 반갑습니다.'],
    ['감사', 'Thank you for having me.', '초대해 주셔서 감사합니다.'],
    ['통역 앱', "Hi! I'm using an interpreter app. Please speak slowly.", '안녕하세요. 통역 앱을 쓰고 있어요. 천천히 말씀해 주세요.'],
    ['질문', 'Hi, may I ask you something?', '안녕하세요. 뭐 좀 여쭤봐도 될까요?']] },
];
// 갈래에 안 걸리면 문장 모양으로: 권함 · 부탁 · 네/아니요 질문 · 의문사 질문 · 그냥 말
const BANK_TYPE = {
  offer: [['네', 'Yes, please.', '네, 부탁드려요.'], ['괜찮아요', 'No, thank you.', '아니요, 괜찮습니다.'], ['생각해 볼게요', 'Let me think about it.', '생각해 볼게요.'], ['더 설명', 'Could you tell me more about it?', '조금 더 말씀해 주시겠어요?']],
  request: [['그럼요', 'Sure, no problem.', '그럼요, 괜찮습니다.'], ['어려워요', "I'm sorry, but I can't.", '죄송하지만 어렵습니다.'], ['잠깐만요', 'Just a moment, please.', '잠깐만 기다려 주세요.'], ['다시', 'Sorry, could you say that again?', '죄송하지만 다시 말씀해 주시겠어요?']],
  yesno: [['네', "Yes, that's right.", '네, 맞아요.'], ['아니요', 'No, not really.', '아니요, 그렇지는 않아요.'], ['잘 모르겠어요', "I'm not sure.", '잘 모르겠어요.'], ['다시', 'Sorry, could you say that again?', '죄송하지만 다시 말씀해 주시겠어요?']],
  wh: [['생각 중', "Let me think for a moment.", '잠깐 생각해 볼게요.'], ['알아볼게요', "I'm not sure, but I'll find out.", '잘 모르지만 알아보겠습니다.'], ['예를 들어', 'Could you give me an example?', '예를 들어 주시겠어요?'], ['다시', 'Sorry, could you say that again?', '죄송하지만 다시 말씀해 주시겠어요?']],
  say: [['그렇군요', 'I see.', '그렇군요.'], ['더 듣기', "That's interesting. Please tell me more.", '흥미롭네요. 더 말씀해 주세요.'], ['같은 생각', 'I think so, too.', '저도 그렇게 생각해요.'], ['다시', 'Sorry, could you say that again?', '죄송하지만 다시 말씀해 주시겠어요?']],
};
const toOpt = ([tag, en, ko]) => ({ tag, en, ko });
// 상대 말의 갈래: 물음이 여럿이면 마지막 물음이 답해야 할 말이라 뒤 문장부터 본다
function bankKind(en, sit) { return bankHit(en, sit).id; }
// 어디서나 먼저 보는 갈래(first) → 그 자리의 은행(32-sits.js) → 모두의 은행 → 문장 모양 차례로 찾는다. { id, r 답 보기 }
// 갈래의 조건: say 물음이 없는 말에만(되묻는 답이라, 물었으면 그 물음에 답해야 한다), ask 물을 때만, not 이 말이 있으면 아님, at 그 상황에서만 더 보는 말, in 그 상황에서만, out 그 상황에서는 아님
function bankHit(en, sit) {
  const banks = [BANK.filter(x => x.first), siteBank(sit), BANK];
  const parts = squash(en).split(/(?<=[.?!])\s+/).filter(Boolean);
  const order = [...parts].reverse().sort((a, b) => (isQuestion(b) ? 1 : 0) - (isQuestion(a) ? 1 : 0));
  const strip = s => normEn(s).replace(LEAD, ''), asked = order.some(isQuestion);
  for (const p of order) {
    const n = normEn(p), s = strip(p);
    const ask = isQuestion(p), here = x => !(x.in && !x.in.includes(sit)) && !(x.out && x.out.includes(sit)) && !(x.say && asked) && !(x.ask && !ask);
    const is = x => here(x) && (x.re.test(s) || x.re.test(n) || !!(x.at && x.at[sit] && x.at[sit].test(n))) && !(x.not && x.not.test(n));
    for (const b of banks) { const hit = b.find(is); if (hit) return hit; }
  }
  const type = id => ({ id, r: BANK_TYPE[id], type: true });
  const s = strip(order[0] || '');
  if (/^(would you like|do you want|would you care|shall (i|we)|should (i|we)|may i|can i (get|bring|offer|help)|could i (get|bring|offer)|want (me|some|a|to)|care for)\b/.test(s)) return type('offer');
  if (/^(can|could|would|will) you\b|^please\b|\bplease$/.test(s)) return type('request');
  if (/^(who|whom|whose|what|which|when|where|why|how)\b/.test(s)) return type('wh');
  return type(isQuestion(order[0] || '') ? 'yesno' : 'say');
}
function bankReplies(en, max = 4, sit) {
  const hit = bankHit(en, sit), list = hit.r.map(toOpt);
  if (!hit.type && list.length < max) list.push(toOpt(['다시', 'Sorry, could you say that again?', '죄송하지만 다시 말씀해 주시겠어요?']));
  return uniqOpts(list, max);
}

// 통역 앱을 쓴다고 상대에게 알리는 말. 계속 듣기(flow)에서는 길게 말해도 되고, 한마디씩(turn)에서는 짧게 끊어 말해야 한다
const INTRO = {
  flow: { tag: '통역 앱 안내', en: "Hi! I'm using an interpreter app because my English is limited. Please speak naturally, and give me a moment to answer.", ko: '제 영어가 서툴러서 통역 앱을 쓰고 있어요. 편하게 말씀하시고, 제가 답할 때 잠시만 기다려 주세요.' },
  turn: { tag: '통역 앱 안내', en: "Hi! I'm using an interpreter app because my English is limited. Please say one or two sentences at a time.", ko: '제 영어가 서툴러서 통역 앱을 쓰고 있어요. 한두 문장씩 말씀해 주세요.' },
};
// 어디서나 쓰는 한마디(label 은 단추 글자): 예시 문구의 ‘기본’ 묶음에 나온다. dock 은 상대와 말하는 동안 맨 아래에도 두는 것
const QUICK = [
  { dock: true, label: '다시 한번', en: 'Sorry, could you say that again?', ko: '죄송하지만 다시 말씀해 주시겠어요?' },
  { dock: true, label: '천천히', en: 'Could you speak a little more slowly, please?', ko: '조금 더 천천히 말씀해 주시겠어요?' },
  { dock: true, label: '잠깐만요', en: 'Just a moment, please.', ko: '잠깐만 기다려 주세요.' },
  { label: '네', en: 'Yes.', ko: '네.' },
  { label: '아니요', en: 'No.', ko: '아니요.' },
  { dock: true, label: '감사합니다', en: 'Thank you very much.', ko: '정말 감사합니다.' },
  { label: '좋아요', en: 'That sounds good.', ko: '좋습니다.' },
  { label: '잘 모르겠어요', en: "I'm not sure.", ko: '잘 모르겠어요.' },
  { label: '적어 주세요', en: 'Could you write it down for me, please?', ko: '적어 주시겠어요?' },
  { label: '괜찮습니다', en: "No, thank you. I'm fine.", ko: '아니요, 괜찮습니다.' },
];
