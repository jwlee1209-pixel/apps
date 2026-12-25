// ───────────────────────── 상황: 어디서 누구와 말하는지 ─────────────────────────
// 상황 하나 = {
//   id    저장되는 이름(지난 대화에 남으므로 바꾸지 말 것), g 묶음(SIT_GROUPS), ko 단추 글자, sub 고를 때 보이는 한 줄
//   en    Claude 에게 알리는 자리, tip 그 자리의 상대와 오가는 이야기·조심할 것, terms 그 자리에서만 쓰는 낱말 짝(영어=우리말)
//   note  첫 화면에서 나에게 알리는 말(있으면)
//   say   먼저 거는 말 [영어, 우리말, 꼬리표(있으면)], drill 혼자 해 보는 연습 문장 [영어, 우리말](없으면 DEMO)
// }
// 같은 낱말도 자리마다 뜻이 다르다: paddock 은 경마장에서 예시장·목장에서 방목지, heat 는 생산목장에서 발정·재활목장에서 열감
const SIT_GROUPS = [['life', '여행·생활'], ['horse', '경마·목장']];
const SITS = [
  { id: 'daily', g: 'life', ko: '일상', sub: '인사와 가벼운 이야기', en: 'everyday small talk', say: [
    ['Excuse me, may I ask you something?', '실례합니다. 뭐 좀 여쭤봐도 될까요?'], ['Where is the restroom?', '화장실이 어디예요?'], ["What's the Wi-Fi password?", '와이파이 비밀번호가 뭐예요?'],
    ['Is this seat taken?', '여기 자리 있나요?'], ['Could you take a picture for us?', '사진 좀 찍어 주시겠어요?'], ["It's great to meet you.", '만나서 반갑습니다.']] },
  { id: 'air', g: 'life', ko: '공항', sub: '체크인, 보안 검색, 탑승, 짐', en: 'at an airport: check-in, security, boarding or baggage', say: [
    ['Where is the check-in counter for this flight?', '이 항공편 체크인 카운터가 어디예요?'], ['Which gate does it leave from?', '몇 번 탑승구에서 출발하나요?'], ['Is the flight on time?', '비행기가 제시간에 뜨나요?'],
    ['Could I get an aisle seat?', '통로 쪽 자리로 주실 수 있나요?'], ["My bag didn't arrive.", '제 짐이 안 나왔어요.'], ['I missed my connection.', '연결편을 놓쳤어요.']] },
  { id: 'entry', g: 'life', ko: '입국심사', sub: '입국 심사관과 세관', en: 'at passport control or customs',
    note: '심사대 앞에서는 휴대폰을 못 쓸 수 있어요. ‘혼자 해 보기’로 미리 연습하세요. 미국에 들어갈 때는 목장에 다녀온 일도 알려야 해요.',
    tip: 'PARTNER is usually an immigration or customs officer. Replies are short, direct and honest. Never guess about visas, past refusals, arrests, money or goods: give yes, no and ask-back replies. If PARTNER asks about farms or animals, offer visited, will visit and did not visit. When the question is complicated, let one reply ask for a Korean interpreter.',
    terms: 'immigration officer=입국 심사관, customs=세관, declare=신고하다, secondary inspection=2차 심사, fingerprints=지문, livestock=가축, ESTA=전자여행허가(ESTA), overstay=체류 기간을 넘기다', say: [
      ["Here's my passport.", '여권 여기 있습니다.'], ["I'm here on business.", '업무로 왔습니다.'], ["I'm staying for about a week.", '일주일쯤 머무를 예정입니다.'],
      ["Here's the address where I'm staying.", '묵을 곳 주소가 여기 있습니다.'], ["I've been to a horse farm recently.", '최근에 말 목장에 다녀왔습니다.'], ['Could I have a Korean interpreter, please?', '한국어 통역을 부탁할 수 있을까요?']], drill: [
      ['Good afternoon. What is the purpose of your visit?', '안녕하세요. 방문 목적이 무엇인가요?'], ['How long will you be staying?', '얼마나 머무르실 예정인가요?'], ['Where will you be staying?', '어디에서 묵으시나요?'],
      ['What do you do for work?', '어떤 일을 하세요?'], ['Have you been on a farm or near livestock recently?', '최근에 농장에 가거나 가축 가까이에 간 적이 있나요?'], ['Are you carrying more than $10,000 in cash?', '현금을 1만 달러 넘게 가지고 계신가요?'],
      ['Do you have anything to declare?', '신고할 것이 있나요?'], ['Please place your right hand on the scanner.', '오른손을 스캐너에 올려 주세요.']] },
  { id: 'taxi', g: 'life', ko: '택시·길', sub: '택시와 길 묻기', en: 'taking a taxi or asking for directions', say: [
    ['To this address, please.', '이 주소로 가 주세요.'], ['How long will it take?', '얼마나 걸려요?'], ['Please drop me off here.', '여기서 내려 주세요.'],
    ['How do I get to this place?', '여기에 어떻게 가나요?'], ['Is it within walking distance?', '걸어갈 수 있는 거리인가요?'], ['Could I get a receipt, please?', '영수증 부탁드려요.']] },
  { id: 'hotel', g: 'life', ko: '호텔', sub: '체크인부터 체크아웃까지', en: 'at a hotel', say: [
    ['Hi, I have a reservation.', '안녕하세요. 예약했습니다.'], ['Could I get a late checkout?', '늦게 체크아웃할 수 있을까요?'], ['Could I leave my bags here?', '짐을 여기 맡길 수 있을까요?'],
    ["The air conditioner isn't working.", '에어컨이 안 돼요.'], ['Could I get more towels, please?', '수건을 더 받을 수 있을까요?'], ['Could you call a taxi for me?', '택시를 불러 주시겠어요?']] },
  { id: 'food', g: 'life', ko: '식당', sub: '식당과 카페', en: 'at a restaurant or cafe', say: [
    ['A table for two, please.', '두 명 자리 부탁해요.'], ['Could I see the menu, please?', '메뉴를 볼 수 있을까요?'], ['What do you recommend?', '추천해 주실 게 있나요?'],
    ['Not too salty, please.', '너무 짜지 않게 해 주세요.'], ['Could I get this to go?', '이거 포장해 주시겠어요?'], ['Could we have the check, please?', '계산서 부탁드려요.']] },
  { id: 'shop', g: 'life', ko: '쇼핑', sub: '가게에서 고르고 사기', en: 'shopping', say: [
    ['How much is this?', '이거 얼마예요?'], ['Do you have this in another size?', '다른 사이즈 있나요?'], ['Could I try this on?', '입어 봐도 될까요?'],
    ['Is this on sale?', '할인하나요?'], ["I'll take this one.", '이걸로 할게요.'], ['Could I get a refund?', '환불할 수 있을까요?']] },
  { id: 'health', g: 'life', ko: '병원·약국', sub: '내가 아플 때', en: 'at a clinic, hospital or pharmacy', say: [
    ['I need to see a doctor.', '병원 진료를 받고 싶어요.'], ['It hurts here.', '여기가 아파요.'], ['I have a fever.', '열이 나요.'],
    ['Do you have medicine for a cold?', '감기약 있나요?'], ['How often should I take this?', '이 약은 하루에 몇 번 먹어요?'], ['I need a receipt for my insurance.', '보험에 낼 영수증이 필요해요.']] },
  { id: 'work', g: 'life', ko: '업무·회의', sub: '회의와 업무 협의', en: 'a business meeting', say: [
    ['Thank you for your time today.', '오늘 시간 내 주셔서 감사합니다.'], ['Could you walk me through the details?', '자세히 설명해 주시겠어요?'], ["What's the timeline?", '일정이 어떻게 되나요?'],
    ['Let me summarize what we discussed.', '지금까지 나눈 이야기를 정리해 보겠습니다.'], ['Could you send me that by email?', '이메일로 보내 주시겠어요?'], ["I'd like to set up a follow-up meeting.", '후속 회의를 잡고 싶습니다.']] },

  { id: 'stud', g: 'horse', ko: '종마목장', sub: '씨수말, 교배료, 교배 상담', en: 'at a stallion farm',
    tip: 'PARTNER may be a stallion manager or a nominations secretary. Common topics: a stallion, his pedigree, race record and temperament, the stud fee and its terms, how many mares he covers, fertility, how his foals look and run, and which mares suit him.',
    terms: 'stud fee=교배료, live foal guarantee=살아 있는 망아지가 태어나야 교배료를 내는 조건, stands and nurses=망아지가 일어서서 젖을 먹으면 교배료를 내는 조건, mare=씨암말, nomination=교배권, stallion share=종마 지분, syndicate=종마 공동 소유, cover=교배하다, his book=한 해 교배 두수, breeding shed=교배소, teaser=시정마, fertility=수태 능력, conception rate=수태율, first crop=첫해 자마들, freshman sire=자마가 처음 경주에 나온 씨수말, proven sire=자마 성적으로 검증된 씨수말, black type=블랙타입(대상경주 입상), nick=잘 맞는 혈통 배합, inbreeding=근친교배, outcross=이계교배, retired to stud=은퇴해 씨수말이 됨, pensioned=씨수말에서 은퇴함', say: [
      ['Could we see this stallion, please?', '이 씨수말을 볼 수 있을까요?'], ['What is his stud fee this year?', '올해 교배료가 얼마인가요?'], ['Does the fee come with a live foal guarantee?', '살아 있는 망아지가 태어나야 내는 조건인가요?'],
      ['How many mares did he cover last season?', '지난 시즌에 씨암말 몇 두와 교배했나요?'], ['How are his foals turning out?', '자마들은 어떻게 나오고 있나요?'], ['What kind of mares suit him best?', '어떤 씨암말과 잘 맞나요?']], drill: [
      ['Would you like to see him walk?', '걷는 모습을 보시겠어요?'], ['His stud fee is $50,000, stands and nurses.', '교배료는 5만 달러이고, 망아지가 일어서서 젖을 먹으면 내는 조건이에요.'], ['He covered 140 mares last season.', '지난 시즌에 씨암말 140두와 교배했어요.'],
      ['What kind of mare are you planning to send him?', '어떤 씨암말을 보내려고 하세요?']] },
  { id: 'mare', g: 'horse', ko: '생산목장', sub: '씨암말, 분만, 망아지', en: 'at a broodmare farm',
    tip: 'PARTNER may be a farm manager or a foaling manager. Common topics: mares in foal, pregnancy checks, due dates, foaling, the health and legs of foals, weaning, breeding plans for next season and boarding fees.',
    terms: 'mare=씨암말, in foal=임신 중, barren=공태(임신하지 않음), maiden mare=처음 교배하는 암말, foaling=분만, due date=분만 예정일, heat=발정, foal heat=분만 뒤 첫 발정, covered=교배한, breed back=분만한 해에 다시 교배하다, slipped=유산한, colostrum=초유, nurse mare=대신 젖을 먹이는 암말, suckling=젖먹이 망아지, weaning=이유, produce record=자마 성적, paddock=방목지, turnout=방목, board=위탁 관리비, farrier=장제사, toes in=발끝이 안으로 향함, toes out=발끝이 바깥으로 향함', say: [
      ['When is this mare due to foal?', '이 씨암말은 분만 예정일이 언제인가요?'], ['Which stallion is she in foal to?', '어느 씨수말의 망아지를 배고 있나요?'], ['Could I see the foal walk, please?', '망아지가 걷는 모습을 볼 수 있을까요?'],
      ['How have her foals done at the races?', '이 씨암말의 자마들은 경주 성적이 어떤가요?'], ['When do you wean the foals?', '망아지 이유는 언제 하나요?'], ['How much is the board per day?', '하루 위탁 관리비는 얼마인가요?']], drill: [
      ['She is due on March 10.', '분만 예정일은 3월 10일이에요.'], ['She had a nice colt last night.', '어젯밤에 좋은 수망아지를 낳았어요.'], ['He toes in a little, but he should grow out of it.', '발끝이 조금 안으로 향하지만, 크면서 좋아질 거예요.'],
      ['Do you want to breed her back this year?', '올해 다시 교배하시겠어요?']] },
  { id: 'sale', g: 'horse', ko: '경매장', sub: '말 보기, 수의 자료, 응찰', en: 'at a horse auction',
    tip: "PARTNER may be a consignor, an agent, a vet or sales staff. Common topics: looking at a horse and having it walk, X-rays and scopes in the repository, past surgery, the reserve, price expectations, bidding, paperwork after a purchase and shipping. Never state ME's budget or bidding limit, even if NOTES or ABOUT ME give one, and never let a reply commit ME to a price.",
    terms: 'hip number=상장 번호, repository=수의 자료실(레포지토리), scope=내시경 검사, vetting=수의 검사, withdrawn=상장 취소, bid=응찰, RNA=유찰(최저 낙찰가에 못 미침), buy back=판매자가 되삼(유찰), bring=(얼마에) 팔리다, short list=후보 명단, pinhook=사서 키워 되팔기(핀후킹), private sale=경매 뒤 개별 거래, session=세션(경매 회차), sales ticket=매매 확인서, chip=골편, ankle=구절, fetlock=구절, sesamoid=종자골, toes in=발끝이 안으로 향함, toes out=발끝이 바깥으로 향함, back at the knee=앞무릎이 뒤로 들어감, over at the knee=앞무릎이 앞으로 나옴, offset knees=앞무릎 아래가 바깥으로 치우침, correct=(다리가) 바른, good bone=뼈대가 튼튼함', say: [
      ['Could I see this horse, please?', '이 말을 볼 수 있을까요?'], ['Could you walk the horse for me, please?', '말이 걷는 모습을 보여 주시겠어요?'], ['Are the X-rays and the scope in the repository?', '엑스레이와 내시경 자료가 레포지토리에 있나요?'],
      ['Has the horse had any surgery?', '이 말은 수술한 적이 있나요?'], ['What do you think this horse will bring?', '이 말이 얼마쯤에 팔릴 것 같으세요?'], ['Could you help me arrange the shipping?', '말 수송을 도와주실 수 있나요?']], drill: [
      ['Would you like to see him walk again?', '걷는 모습을 다시 보시겠어요?'], ['The X-rays are clean, and he scoped well.', '엑스레이는 깨끗하고 내시경 결과도 좋아요.'], ['He had a chip taken out of his ankle in July.', '7월에 구절에서 골편을 제거했어요.'],
      ['The reserve is $80,000.', '최저 낙찰가는 8만 달러예요.'], ['Are you going to bid on him?', '이 말에 응찰하실 건가요?']] },
  { id: 'train', g: 'horse', ko: '트레이닝센터', sub: '1세마 순치, 신마, 경주마 조교', en: 'at a Thoroughbred training center',
    tip: 'PARTNER may be a trainer, a center manager or a rider. Common topics: breaking yearlings (first saddle, first rider, manners), unraced horses (gallops, gate schooling, first breezes, the first race), racehorses in training (works, soundness, going back to the racetrack), daily rates and videos.',
    terms: 'breaking=순치(브레이킹), round pen=원형 마장, long lines=긴 고삐 훈련, under tack=안장을 얹고 사람이 탄, jog=속보, two-minute lick=1마일을 2분에 달리는 구보, gate schooling=출발대 연습, first set=첫 번째 조교 조, unraced horse=신마(첫 경주 전의 말), first start=첫 출전, legged up=기초 체력이 잡힌, race fit=출전할 몸이 된, sound=다리에 이상이 없는, a little off=걸음이 조금 고르지 않은, lame=파행, sore shins=앞 정강이 통증, bucked shins=중수골 골막염(앞 정강이 통증), back off=운동량을 줄이다, turn out=방목해 쉬게 하다, green=아직 서툰, precocious=조숙한, late developer=만숙형(늦게 크는 말), day rate=하루 위탁비, stride=보폭', say: [
      ['How is the breaking going?', '순치는 잘 되고 있나요?', '1세마'], ['When will you start riding the yearling?', '언제부터 사람을 태우나요?', '1세마'], ['What is the temperament like?', '성격은 어떤가요?', '1세마'],
      ['Has the horse had any gate schooling yet?', '출발대 연습은 했나요?', '신마'], ['When will the horse start breezing?', '브리즈는 언제부터 하나요?', '신마'], ['When do you think the first race will be?', '첫 경주는 언제쯤으로 보세요?', '신마'],
      ['How did the last breeze go?', '지난번 브리즈는 어땠나요?', '경주마'], ['What is the training plan for this week?', '이번 주 조교 계획은 어떻게 되나요?', '경주마'], ['When can the horse go back to the racetrack?', '언제 경마장으로 돌아갈 수 있나요?', '경주마']], drill: [
      ['We just started breaking your yearling last week.', '지난주에 1세마 순치를 막 시작했어요.'], ['He is still a little green, but he is learning fast.', '아직 조금 서툴지만 빨리 배우고 있어요.'], ['He breezed three furlongs in 36 seconds this morning.', '오늘 아침에 3펄롱(600m) 브리즈를 36초에 했어요.'],
      ['His shins are a little sore, so we will back off for two weeks.', '앞 정강이가 조금 아파서 2주 동안 운동을 줄일게요.'], ['When would you like to send him to the racetrack?', '언제 경마장으로 보내고 싶으세요?']] },
  { id: 'track', g: 'horse', ko: '경마장', sub: '마방, 아침 조교, 경주', en: 'at a racetrack, around the barns, the paddock or the races',
    tip: 'PARTNER may be a trainer, an assistant trainer, a jockey, a groom or a racing official, and ME may be visiting a horse that ME owns or works with. Common topics: how the horse is doing, morning workouts, race plans, post positions, the ride and the result.',
    terms: 'barn=마방, backside=마사 지역, paddock=예시장, starting gate=출발대, post position=게이트 번호, post time=출발 시각, jockey=기수, groom=말 관리사, exercise rider=조교 기승자, stewards=심판위원, enter=출전 신청을 하다, scratch=출전 취소, maiden=미승리마, claiming race=클레이밍 경주, allowance race=얼라우언스 경주(조건 경주), stakes race=대상경주, purse=총상금, length=마신, place bet=2착 안에 들면 맞는 마권, show bet=3착 안에 들면 맞는 마권, dirt=더트 주로, turf=잔디 주로, homestretch=결승 직선 주로, condition book=경주 조건표, photo finish=사진 판정, silks=기수복, sound=다리에 이상이 없는, came out of the race=경주를 뛴 뒤 상태가 (어떠하다)', say: [
      ['Which barn is our horse in?', '저희 말은 어느 마방에 있나요?'], ['How is the horse doing these days?', '요즘 말 상태는 어떤가요?'], ['When is the next race, and what is the distance?', '다음 경주는 언제이고, 거리는 얼마인가요?'],
      ['Who is going to ride?', '어느 기수가 타나요?'], ['Could I watch the workout tomorrow morning?', '내일 아침 조교를 볼 수 있을까요?'], ['How did the horse come out of the race?', '경주를 뛴 뒤 말 상태는 어떤가요?']], drill: [
      ['Your horse is entered in the fifth race on Saturday.', '말이 토요일 5경주에 출전 신청이 되어 있어요.'], ['We drew post position 8.', '8번 게이트를 받았어요.'], ['He came out of the race in good shape.', '경주를 뛰고 나서도 말 상태가 좋아요.'],
      ['What do you think about running him back in four weeks?', '4주 뒤에 다시 출전시키는 건 어떠세요?']] },
  { id: 'rehab', g: 'horse', ko: '휴양·재활목장', sub: '쉬는 말, 다친 말의 회복', en: 'at a layup and rehabilitation farm for horses',
    tip: "PARTNER may be a farm manager, a therapist or a vet talking about a horse. Common topics: how the injury looks today, swelling and heat, rest and exercise, treatments, the next recheck, when training can start again, and costs. Keep limbs, sides (left or right), days and numbers exact. Let one reply ask for the X-rays, the vet report or the vet's opinion.",
    terms: "layup=휴양, stall rest=마방 안에서 쉬기, hand walking=손으로 끌며 걷기, tack walking=사람을 태우고 걷기, turnout=방목, paddock=방목지, heat=열감, filling=부기, fetlock=구절, ankle=구절, suspensory=계인대, tendon=힘줄(건), bowed tendon=굴건염, sesamoid=종자골, cannon bone=관골(중수골·중족골), splint=관골류(스플린트), chip=골편, bone bruise=뼈 타박상, cold saltwater spa=찬 소금물 스파, water treadmill=수중 트레드밀, shockwave=충격파 치료, hyperbaric chamber=고압 산소 치료, recheck=재검, prognosis=예후, sound=다리에 이상이 없는, cleared=운동해도 좋다는 확인을 받은", say: [
      ['How is the leg today?', '오늘 다리 상태는 어떤가요?'], ['Is there still any heat or swelling?', '아직 열감이나 부기가 있나요?'], ['What treatment is the horse getting now?', '지금 어떤 치료를 받고 있나요?'],
      ['When is the next recheck?', '다음 재검은 언제인가요?'], ['When can the horse go back into training?', '언제 조교를 다시 시작할 수 있나요?'], ['Could you send me the X-rays and the vet report?', '엑스레이와 수의사 소견서를 보내 주시겠어요?']], drill: [
      ['The swelling is down, but there is still a little heat.', '부기는 빠졌지만 아직 열감이 조금 있어요.'], ['We are hand walking him for 20 minutes a day.', '하루에 20분씩 손으로 끌며 걷게 하고 있어요.'], ['The vet wants to take X-rays again in 30 days.', '수의사가 30일 뒤에 엑스레이를 다시 찍자고 해요.'],
      ['Would you like us to start the water treadmill?', '수중 트레드밀을 시작할까요?']] },
  { id: 'vet', g: 'horse', ko: '말 병원', sub: '수의사, 검사, 수술', en: 'at an equine hospital or with a horse vet',
    tip: "PARTNER may be an equine vet or surgeon. The talk is about a horse, not about ME's own health. Keep findings, limbs, sides (left or right), days and numbers exact. When PARTNER proposes surgery or a treatment, let one reply ask about the risks or the cost and one ask for time to decide.",
    terms: 'films=엑스레이(방사선 사진), ultrasound=초음파, scope=내시경 검사, bone scan=뼈 스캔, nerve block=신경 차단 검사, flexion test=굴곡 검사, lameness=파행, hairline fracture=실금, condylar fracture=관절융기 골절, displaced=어긋난, chip=골편, arthroscopic surgery=관절경 수술, fetlock=구절, ankle=구절, stifle=무릎 관절(슬관절), suspensory=계인대, sesamoid=종자골, colic=산통, bled=폐출혈이 있었다, roaring=천명증(후두 마비), tie-back=후두 수술(타이백), tying up=운동 뒤 근육 경직(횡문근융해증), physitis=골단염, OCD=박리성 골연골염(OCD), cyst=뼈 낭종, bute=소염진통제(뷰트), sedation=진정, anesthesia=마취, prognosis=예후, guarded prognosis=장담하기 어려운 예후', say: [
      ['What did the X-rays show?', '엑스레이 결과가 어떻게 나왔나요?'], ['How serious is it?', '얼마나 심각한가요?'], ['Does the horse need surgery?', '수술을 해야 하나요?'],
      ['What are the chances of racing again?', '다시 경주를 뛸 가능성은 어느 정도인가요?'], ['How long will the horse need to rest?', '얼마나 쉬어야 하나요?'], ['How much will it cost?', '비용은 얼마나 드나요?']], drill: [
      ['There is a small chip in the left front fetlock.', '왼쪽 앞다리 구절에 작은 골편이 있어요.'], ['I recommend surgery to take it out.', '수술로 빼내는 것이 좋겠어요.'], ['He will need about 60 days of rest.', '60일쯤 쉬어야 해요.'],
      ['Do you want me to go ahead?', '진행할까요?']] },
  { id: 'horse', g: 'horse', ko: '말·경주마', sub: '그 밖의 말 이야기', en: 'talking about racehorses, pedigrees and the horse business', say: [
    ['Could I see the horse walk, please?', '말이 걷는 모습을 볼 수 있을까요?'], ['Could you tell me about the pedigree?', '혈통을 설명해 주시겠어요?'], ['May I see the vet report and X-rays?', '수의 검사 결과와 엑스레이를 볼 수 있을까요?'],
    ['How has the training been going?', '요즘 조교는 어떻게 되고 있나요?'], ['When is the next race?', '다음 경주는 언제인가요?'], ['Has the horse had any injuries?', '다친 적이 있나요?']], drill: [
    ['What do you do for work?', '어떤 일을 하세요?'], ['What kind of horses are you looking for?', '어떤 말을 찾고 계세요?'], ['What do you think about the price?', '가격은 어떻게 생각하세요?']] },
];
const sitOf = id => SITS.find(s => s.id === id) || SITS[0];
const isHorse = id => sitOf(id).g === 'horse';
const startersOf = id => sitOf(id).say.map(([en, ko, tag]) => ({ tag: tag || '', en, ko }));
// 말 분야 낱말: 경마·목장 묶음의 모든 상황에서 Claude 에게 알리는 우리말 짝
const HORSE_TERMS = 'yearling=1세마, two-year-old=2세마, weanling=이유한 망아지, foal=망아지, colt=수말, filly=암말, mare=암말, broodmare=씨암말, stallion=씨수말, gelding=거세마, sire=부마, dam=모마, damsire=외조부마, half sister=반자매, half brother=반형제, progeny=자마, breeze=브리즈(빠른 조교), workout=조교, gallop=구보, trainer=조교사, consignor=판매 대리인, hammer price=낙찰가, reserve=최저 낙찰가, conformation=체형, gaskin=하퇴(종아리), hock=비절, knee=앞무릎, pastern=발목(계부), furlong=펄롱(200m), hand=핸드(약 10cm), bay=갈색, dark bay=흑갈색, chestnut=밤색, gray or roan=회색';
const pairsOf = t => String(t || '').split(/[\n,]/).map(squash).filter(Boolean);
// 묻는 글에 넣을 낱말 짝: 내가 적은 것 → 그 자리 것 → 말 분야. 같은 영어 낱말은 앞엣것만
function termsOf(id, mine) {
  const s = sitOf(id), seen = new Set(), out = [];
  for (const x of [...pairsOf(clip(mine, TERMS_MAX)), ...pairsOf(s.terms), ...(s.g === 'horse' ? pairsOf(HORSE_TERMS) : [])]) {
    const k = x.split('=')[0].trim().toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(x); }
  }
  return out.join(', ');
}

// 낱말 짝 가운데 이 글에 나온 것만(paddocks·covered 처럼 꼴이 바뀐 것도). 짝이 아닌 줄은 그대로 둔다
function termsIn(terms, text) {
  const t = ' ' + normEn(text);
  return pairsOf(terms).filter(p => !p.includes('=') || wordsOf(p.split('=')[0]).every(w => t.includes(' ' + (w.length > 5 ? w.slice(0, -2) : w)))).join(', ');
}

// ── 그 자리에서만 보는 문장 은행(30-bank.js 의 BANK 보다 먼저). 조건(say·ask·not·at·in)은 bankHit 앞의 설명 ──
const ENTRY_BANK = [
  { id: 'cash', re: /\b(cash|currency)\b|more than \$ ?10[, ]?000|over \$ ?10[, ]?000|ten thousand dollars/, r: [
    ['아니요', "No, I'm carrying less than $10,000.", '아니요, 1만 달러보다 적게 가지고 있습니다.'],
    ['조금 있음', 'I have a few hundred dollars in cash.', '현금은 몇백 달러 있습니다.'],
    ['네', 'Yes. How do I declare it?', '네. 어떻게 신고하면 되나요?'],
    ['다시', 'Could you ask me that again, please?', '다시 한번 물어봐 주시겠어요?']] },
  { id: 'scan', re: /\b(fingers?|thumbs?|fingerprints?|scanner)\b|(right|left|your|other) hand\b|look (at|into|straight)\b.*\b(camera|me|here|ahead)|\bcamera\b|(take|remove).*\b(glasses|hat|cap|mask)\b/, r: [
    ['이렇게', 'Like this?', '이렇게 하면 되나요?'],
    ['알겠습니다', 'Okay.', '네, 알겠습니다.'],
    ['어느 손', 'Which hand, please?', '어느 손인가요?'],
    ['보여 주세요', 'Could you show me how, please?', '어떻게 하는지 보여 주시겠어요?']] },
  { id: 'record', re: /\b(arrested|convicted|deported|overstay(ed)?)\b|criminal record|\b(been|visa) .*\b(denied|refused|cancel(l)?ed|turned away)\b|(denied|refused) (entry|a visa)/, r: [
    ['없음', 'No, never.', '아니요, 한 번도 없습니다.'],
    ['있음', 'Yes. I can explain.', '네. 설명해 드리겠습니다.'],
    ['다시', 'Could you ask me that again, please?', '다시 한번 물어봐 주시겠어요?'],
    ['통역', 'Could I have a Korean interpreter, please?', '한국어 통역을 부탁할 수 있을까요?']] },
  { id: 'ticket', re: /return (ticket|flight)|round ?trip|ticket (home|back)|flight (home|back)/, r: [
    ['여기 있음', "Yes, here's my return ticket.", '네, 돌아가는 표가 여기 있습니다.'],
    ['화면으로', "Yes. It's on my phone. May I show you?", '네. 휴대폰에 있는데 보여 드려도 될까요?'],
    ['다음 주', "Yes, I'm flying home next week.", '네, 다음 주에 돌아갑니다.'],
    ['잠깐만', 'Just a moment, please.', '잠깐만 기다려 주세요.']] },
  { id: 'company', re: /\b(alone|by yourself)\b|who (are|is|s) .*\b(with|travel(l)?ing)\b|(anyone|anybody|someone|family) .*\bwith you\b|travel(l)?ing with/, r: [
    ['혼자', "I'm traveling alone.", '혼자 왔습니다.'],
    ['동료', "I'm traveling with a colleague.", '동료와 함께 왔습니다.'],
    ['가족', "I'm traveling with my family.", '가족과 함께 왔습니다.']] },
  { id: 'visa', re: /\b(visa|esta)\b/, r: [
    ['ESTA', 'I have an ESTA.', '전자여행허가(ESTA)를 받았습니다.'],
    ['비자', 'I have a visa in my passport.', '여권에 비자가 있습니다.'],
    ['되묻기', 'Which document do you need?', '어떤 서류가 필요하신가요?'],
    ['통역', 'Could I have a Korean interpreter, please?', '한국어 통역을 부탁할 수 있을까요?']] },
  { id: 'whom', re: /who (are|will) you (be )?(going to )?(meet|see|visit)|who invited you|(what|which) company/, r: [
    ['거래처', "I'm meeting business partners.", '업무로 만나는 분들이 있습니다.'],
    ['조교사', "I'm meeting a racehorse trainer.", '경주마 조교사를 만납니다.'],
    ['자료', 'I have the details here.', '자세한 내용이 여기 있습니다.'],
    ['명함', "Here's my business card.", '제 명함입니다.']] },
  { id: 'second', re: /\b(follow|come with) (me|him|her|the officer)\b|step (aside|over|to the)|(have|take) a seat|\bsecondary\b|(additional|more|few) (questions|screening)|(go|wait|stand) (over |right )?(there|here|in|at|behind)\b/, r: [
    ['알겠습니다', 'Okay. Which way should I go?', '네, 어느 쪽으로 가면 되나요?'],
    ['까닭', 'Is there a problem?', '무슨 문제가 있나요?'],
    ['얼마나', 'About how long will it take?', '얼마나 걸릴까요?'],
    ['통역', 'Could I have a Korean interpreter, please?', '한국어 통역을 부탁할 수 있을까요?']] },
  { id: 'livestock', not: /\b(food|fruit|meat|plants?|products?)\b/, re: /\b(farms?|ranch(es)?|livestock|farm animals?|cattle)\b/, r: [
    ['다녀옴', 'Yes, I visited a horse farm. My shoes are clean.', '네, 말 농장에 다녀왔어요. 신발은 깨끗해요.'],
    ['안 감', "No, I haven't been to a farm.", '아니요, 농장에 가지 않았어요.'],
    ['갈 예정', "I'm going to visit a farm on this trip.", '이번 여행 중에 농장에 갈 거예요.'],
    ['되묻기', 'What do I need to do about that?', '그러면 제가 어떻게 해야 하나요?']] },
];
const NOT_GOOD = /\b(not|never|bad|worse|worst|sore|lame|swollen|don't|doesn't|didn't|isn't|wasn't|aren't|weren't|can't|won't|but)\b/;
// 말 이야기의 은행. 답이 ‘되묻는 말’인 갈래(말 상태·부상·조교·혈통…)는 say 로 두어, 상대가 물을 때는 묻는 말에 답하는 갈래나 문장 모양으로 간다
const WH_ASK = /\b(what|when|where|which|who|how|why)\b.*\b(do|does|did|would|should|will|can|could|are) (you|i|we)\b/;   // When do you want me to…: 네·아니요로 답할 수 없는 물음
const THAT_ONE = "(him|her|it|them|(this|that|these|those|the|my|our|your) (\\w+ )?(one|horse|colt|filly|fillie|mare|yearling|weanling|foal|stallion|gelding|two year old|racehorse)s?)( (so far|now|today|here|yesterday|in person|overall))?$";
const PAPERS = "(x ?rays?|reports?|pedigree|scopes?|papers?|paperwork|page|records?|results?|ultrasound|catalog(ue)?|scans?|images?)";
const MAIDEN = /\bmaiden\b(?! mares?\b)/;   // 아직 이긴 적 없는 말. maiden mare(처음 교배하는 암말)는 경주 이야기가 아니다
// 이미 끝난 경주: WON 이겼다, RAN 뛴 결과. KIN 집안 말이나 지난 여러 해의 기록이면 혈통·성적 이야기(racerecord)
const WON = /\bwon\b(?!')|\bwinner'?s circle\b|\b(broke|broken|breaks?) (his|her|its|the|your) maiden\b/;
const RAN = /\bfinished (first|second|third|fourth|fifth|sixth|seventh|eighth|last|in|up|well|strong)\b|\bran (well|good|great|bad|badly|poorly|okay|big|hard|second|third|fourth|fifth|last|in|at|an? (very |really )?(good|great|big|bad|nice|decent|huge|okay) (race|one))\b|\b(was|got|were) (just |only |barely )?(beaten|beat|nosed)\b|\bbeaten (by|a|less|only)\b|\bcame in (first|second|third|fourth|fifth|last)\b|\bafter (the|his|her|that|this) (last )?race\b|\b(his|her|the|that) last race\b|\bjockey (said|says|told|thought)\b|\blost (by|the race)\b/;
const KIN = /\b(dam|granddam|sire|grandsire|mother|father|brothers?|sisters?|siblings?|family)\b|\b(\d+|two|three|four|five|six|seven|eight|nine|ten|several|many|multiple) (races|times|stakes|graded)\b|\b(19|20)\d\d\b|\b(as a|at) (two|three|four|five)\b|\bcareer\b/;
const RECORD = /\b(stakes|graded|group|listed|grade) (\w+ ){0,2}(winners?|winning|placed|producers?|performers?|caliber)\b|\bblack type\b|\bchampions?\b|\b(his|her|its|the|a) (\w+ )?(dam|granddam|sire|grandsire)\b|\b(half|full|his|her) (brother|sister|sibling)s?\b|\bout of an? \w+|\bearn(ed|ings)\b|\b(leading|top) (\w+ )?(sire|stallion)s?\b|\b(female|deep|strong|live|active) family\b/;
const AFTER_RACE = ['말 상태', 'How did the horse come out of the race?', '경주를 뛴 뒤 말 상태는 어떤가요?'], NEXT_RACE = ['다음 경주', 'When will the horse run next?', '다음에는 언제 뛰나요?'], REPLAY = ['영상', 'Could you send me the replay?', '경주 영상을 보내 주시겠어요?'];
const HORSE_BANK = [
  // ── 상대가 물을 때
  { id: 'goahead', not: new RegExp(`${WH_ASK.source}|\\b(want|like) (me|us) to (show|take|bring|get|give|send|tell|explain|drive|call|email|text|help|wait for) you\\b`), re: /\b(want|like) (me|us) to\b|\bshould (i|we)\b|\bgo ahead\b/, r: [
    ['진행', 'Yes, please go ahead.', '네, 진행해 주세요.'],
    ['기다리기', 'Please wait. I need to talk to my team first.', '기다려 주세요. 먼저 우리 팀과 의논해야 합니다.'],
    ['비용', 'How much will it cost?', '비용은 얼마나 드나요?'],
    ['위험', 'Could you explain the risks first?', '위험한 점을 먼저 설명해 주시겠어요?']] },
  { id: 'whichsire', ask: true, not: /\b(by|sired)\b/, re: /\b(which|what) (stallion|sire)s?\b|\b(stallion|sire)s? (in mind|picked|chosen)\b|\bwho (do|would|did|are|will) (you|we)\b.*\b(breed|send|book) (her|(the|this|that|your) (\w+ )?mare)\b/, r: [
    ['추천', 'Which stallion do you recommend?', '어떤 씨수말을 추천하세요?'],
    ['스피드', "I'm looking for a stallion with speed.", '스피드가 있는 씨수말을 찾고 있습니다.'],
    ['명단', 'Could I see your stallion list?', '씨수말 명단을 볼 수 있을까요?'],
    ['미정', "I haven't decided yet.", '아직 정하지 않았습니다.']] },
  { id: 'breedback', not: WH_ASK, re: /\bbreed (her|him|the mare|this mare|back)\b|\bbreeding (her|him|the mare)\b/, r: [
    ['네', 'Yes, I would like to do that.', '네, 그렇게 하고 싶습니다.'],
    ['한 해 쉬기', "No, let's give her a year off.", '아니요, 한 해 쉬게 하죠.'],
    ['씨수말', 'Which stallion do you recommend?', '어떤 씨수말을 추천하세요?'],
    ['생각해 보기', 'Let me think about it.', '생각해 보겠습니다.']] },
  { id: 'whenwant', re: /\bwhen (would|do) you (like|want|plan|hope)\b|\bwhen are you (planning|hoping) to\b|\bwhen should (i|we)\b/, r: [
    ['되는 대로', 'As soon as the horse is ready.', '말이 준비되는 대로요.'],
    ['맡기기', "I'll leave that up to you.", '판단에 맡기겠습니다.'],
    ['되묻기', 'When do you think is best?', '언제가 가장 좋을까요?'],
    ['확인', 'Let me check and get back to you.', '확인하고 알려 드리겠습니다.']] },
  { id: 'whenhorse', ask: true, re: /\bwhen (is|will|does) (he|she|it|they|the (horse|mare|colt|filly|foal))\b/, r: [
    ['확인', 'Let me check the exact date.', '정확한 날짜를 확인해 보겠습니다.'],
    ['곧', 'Very soon.', '곧입니다.'],
    ['다음 달', 'Sometime next month.', '다음 달쯤입니다.'],
    ['모름', "I don't know yet.", '아직 모릅니다.']] },
  { id: 'looking', re: /\b(what|which) (kind|type|sort)s? of (horses?|yearlings?|colts?|fill(y|ies)|two year olds?)\b|\bwhat are you looking for\b|\blooking for (a|any|something|anything)\b/, r: [
    ['건강한 말', 'A sound horse that can race for years.', '오래 뛸 수 있는 건강한 말이요.'],
    ['스피드', 'A horse with natural speed.', '타고난 스피드가 있는 말이요.'],
    ['수말', "I'm looking for a colt.", '수말을 찾고 있습니다.'],
    ['되묻기', 'What do you have?', '어떤 말이 있나요?']] },
  { id: 'showpaper', not: WH_ASK, re: new RegExp(`\\b(like|want) to (see|look at|check|review|read|go over)\\b.*\\b${PAPERS}\\b|\\b(show|send|email|text) you (the|his|her|its|some|those|these|all)\\b.*\\b${PAPERS}\\b`), r: [
    ['네', 'Yes, please.', '네, 부탁드려요.'],
    ['파일로', 'Could you send me the files?', '파일로 보내 주시겠어요?'],
    ['내용 먼저', 'What does it say?', '뭐라고 나와 있나요?'],
    ['나중에', 'Could I look at it a little later?', '조금 뒤에 봐도 될까요?']] },
  { id: 'showme', not: WH_ASK, re: /\b(like|want) to (see|look at|watch|meet)\b.*\b(him|her|it|horse|colt|filly|foal|mare|stallion|walk|video|another|again|more)\b|\bcome (and )?see\b/, r: [
    ['네', 'Yes, please.', '네, 부탁드려요.'],
    ['걷기', 'Yes, could you walk the horse for me, please?', '네, 말이 걷는 모습을 보여 주시겠어요?'],
    ['충분함', "I've seen enough, thank you.", '충분히 봤습니다. 감사합니다.'],
    ['나중에', 'Could I come back a little later?', '조금 뒤에 다시 와도 될까요?']] },
  { id: 'plan', ask: true, not: /\b(for|with) (this |the |next |your )?(week(end)?|month|today|tonight|tomorrow|dinner|lunch|evening|afternoon|morning|day|trip|stay|meeting)\b/, re: /\b(plans?|goals?)\b.*\b(for|with)\b|\b(going|planning|plan|want|like|hope|hoping) to do with\b/, r: [
    ['경주', "I'd like to race the horse.", '경주에 내보내고 싶습니다.'],
    ['번식', 'We plan to use the horse for breeding.', '번식에 쓸 계획입니다.'],
    ['한국으로', 'We plan to take the horse to Korea.', '한국으로 데려갈 계획입니다.'],
    ['미정', "I haven't decided yet. What do you recommend?", '아직 정하지 않았습니다. 어떻게 하는 게 좋을까요?']] },
  { id: 'likehorse', ask: true, re: new RegExp(`\\b(what (do|did) you think (of|about)|how (do|did) you (like|feel about)|(do|did) you like) ${THAT_ONE}`), r: [
    ['마음에 듦', 'I like this horse a lot.', '이 말이 아주 마음에 듭니다.'],
    ['걸음 보기', 'Could I see the horse walk, please?', '말이 걷는 모습을 볼 수 있을까요?'],
    ['걱정', 'I have one concern.', '한 가지 걱정되는 점이 있습니다.'],
    ['생각 중', 'I need some time to think about it.', '생각할 시간이 조금 필요합니다.']] },
  { id: 'many', ask: true, re: /\bhow many (\w+ )?(horses|mares|broodmares|yearlings|weanlings|foals|colts|fillies|two year olds|racehorses|stallions|runners|head)\b.*\b(you|your)\b/, r: [
    ['한둘', 'Just one or two.', '한두 마리입니다.'],
    ['열쯤', 'About ten.', '열 마리쯤입니다.'],
    ['미정', "It's not decided yet.", '아직 정해지지 않았습니다.'],
    ['확인', 'Let me check the exact number.', '정확한 수를 확인해 보겠습니다.']] },
  { id: 'howhorse', ask: true, re: /\bhow('s| is| are| have| has) (your|the|his|her) (\w+ )?(horses?|mares?|colts?|fill(y|ies)|yearlings?|foals?)\b.*\b(doing|coming along|going|feeling|been)\b|\bhow('s| is| are) (he|she|they) doing\b/, r: [
    ['잘 지냄', 'Very well, thank you.', '아주 잘 지냅니다. 감사합니다.'],
    ['조교 중', 'The horse is in training now.', '지금 조교 중입니다.'],
    ['쉬는 중', 'The horse is resting now.', '지금은 쉬고 있습니다.'],
    ['확인', "I'm not sure. Let me check.", '잘 모르겠습니다. 확인해 보겠습니다.']] },
  { id: 'mymare', re: /\b(what|which) (kind|type|sort) of mares?\b|\bwhat mares?\b/, r: [
    ['단거리', 'A mare with speed.', '스피드가 있는 씨암말입니다.'],
    ['장거리', 'A mare with stamina.', '지구력이 있는 씨암말입니다.'],
    ['혈통표', "I'll show you her pedigree.", '씨암말의 혈통표를 보여 드릴게요.'],
    ['되묻기', 'What do you recommend?', '어떤 말이 좋을까요?']] },
  // ── 상대가 알려 줄 때(되묻는 답)
  { id: 'good', say: true, not: NOT_GOOD, re: /\b(clean|clear|scoped (well|good|great|fine)|good shape|healthy|(doing|looks?|looking|moving|walks?|training|worked|galloped|breezed|went|going|healing|healed|recovering|recovered) (really |very |pretty )?(well|good|great|super|smooth(ly)?|nice(ly)?|perfect(ly)?)|no (more )?(swelling|heat|filling|issues?|problems?|chips?|lameness)|sound)\b/, r: [
    ['다행', "That's good to hear.", '다행이네요.'],
    ['다음 단계', 'What is the next step?', '다음 단계는 무엇인가요?'],
    ['영상', 'Could you send me a video?', '영상을 보내 주시겠어요?'],
    ['자료', 'Could I see the report, please?', '결과지를 볼 수 있을까요?']] },
  { id: 'bid', re: /\bbid(s|ding)?\b|\bhammer\b|\bhip\b|\breserve\b|\brna\b|sales ticket|short list|\b(will|should|might|would) bring\b/, r: [
    ['생각 중', "I'm still thinking about it.", '아직 생각 중입니다.'],
    ['다시 보기', 'Could I see the horse one more time?', '말을 한 번 더 볼 수 있을까요?'],
    ['예상 값', 'What do you think the horse will bring?', '이 말이 얼마쯤에 팔릴 것 같으세요?'],
    ['자료', 'Are the X-rays in the repository?', '엑스레이가 레포지토리에 있나요?']] },
  { id: 'fee', say: true, re: /\b(stud|breeding|his) fee\b|\bfee (is|was|will|for)\b|live foal|stands? and nurses?|\bstands for\b|\bnominations?\b/, r: [
    ['조건', 'Is that with a live foal guarantee?', '살아 있는 망아지가 태어나야 내는 조건인가요?'],
    ['깎기', 'Is there any room on the fee?', '교배료를 조금 조정할 수 있을까요?'],
    ['교배 두수', 'How many mares will he cover this year?', '올해 씨암말 몇 두와 교배하나요?'],
    ['생각해 보기', 'Let me think about it.', '생각해 보겠습니다.']] },
  { id: 'cover', say: true, re: /\bcover(s|ed|ing)?\b.*\bmares?\b|\bmares?\b.*\b(cover(ed)?|book)\b|\bfertil|\bconception\b|\bfirst (crop|foals)\b|\bhis (foals|yearlings|runners|book)\b/, r: [
    ['수태율', 'What is his conception rate?', '수태율은 얼마나 되나요?'],
    ['자마', 'How are his foals turning out?', '자마들은 어떻게 나오고 있나요?'],
    ['맞는 말', 'What kind of mares suit him best?', '어떤 씨암말과 잘 맞나요?'],
    ['보기', 'Could I see him walk, please?', '걷는 모습을 볼 수 있을까요?']] },
  { id: 'foaling', say: true, re: /\bin foal\b|\bdue (on|in|to foal|date|any)\b|\bfoal(ed|ing)\b|\b(had|has|got) a (nice |good |healthy |big |little |beautiful |strong )*(colt|filly|foal)\b|\b(barren|slipped|ovulat\w*|wean(ed|ing|s)?)\b/, r: [
    ['씨암말', 'How is the mare doing?', '씨암말 상태는 어떤가요?'],
    ['망아지', 'Could I see the foal?', '망아지를 볼 수 있을까요?'],
    ['사진', 'Could you send me some pictures?', '사진을 보내 주시겠어요?'],
    ['다음 교배', 'Which stallion would suit her next?', '다음에는 어떤 씨수말이 잘 맞을까요?']] },
  { id: 'legs', say: true, re: /\btoe(s|d|ing)? (in|out)\b|\b(back|over) at the knee\b|\boffset\b|\bcrooked\b|\bpigeon toed\b/, r: [
    ['영향', 'How much will it affect the horse?', '말에게 얼마나 영향이 있을까요?'],
    ['장제', 'Can the farrier correct it?', '장제로 바로잡을 수 있나요?'],
    ['걷기', 'Could I see the horse walk toward me?', '저를 향해 걷는 모습을 볼 수 있을까요?'],
    ['수의사', 'What does the vet say?', '수의사는 뭐라고 하나요?']] },
  { id: 'injury', say: true, re: /\b(swelling|swollen|filling|sore(ness)?|lame(ness)?|tendons?|suspensory|ligament|sesamoids?|fractured?|cyst|x ?rays?|ultrasound|scoped?|surgery|colic(ked)?|fever|cough(ing)?|abscess|stitches|shins?|splints?|recheck|stall rest|hand walk(ing|ed)?|treadmill|shockwave|rehab|bled|unsound)\b|\bnot (quite |completely )?(sound|right)\b|\boff (in|on|behind)\b|\bchips? (in|out|taken|removed)\b|\b(bone|small|little|a) chips?\b|\b(some|little|any|still|no) heat\b|\bheat in\b|\b(days|weeks|months) (off|of rest)\b|\btime off\b/, r: [
    ['심한지', 'How serious is it?', '얼마나 심각한가요?'],
    ['기간', 'How long will the recovery take?', '회복하는 데 얼마나 걸릴까요?'],
    ['자료', 'Could you send me the X-rays and the report?', '엑스레이와 소견서를 보내 주시겠어요?'],
    ['의견', 'What do you recommend?', '어떻게 하는 게 좋을까요?']] },
  { id: 'won', say: true, in: ['track', 'train', 'rehab', 'vet', 'horse'], not: KIN, re: WON, r: [
    ['축하', "That's wonderful news!", '정말 반가운 소식이네요!'], AFTER_RACE, NEXT_RACE, REPLAY] },
  { id: 'result', say: true, in: ['track', 'train', 'rehab', 'vet', 'horse'], not: KIN, re: RAN, r: [
    AFTER_RACE, ['기수', 'What did the jockey say?', '기수는 뭐라고 했나요?'], NEXT_RACE, REPLAY] },
  // 혈통과 지난 성적. 이긴 이야기·뛴 이야기도 종마·생산목장·경매장이거나 집안 말이면 여기(이긴 말·여러 번 뛴 기록은 어디서나)
  { id: 'racerecord', say: true, at: Object.fromEntries(['stud', 'mare', 'sale', 'track', 'train', 'rehab', 'vet', 'horse'].map(k => [k, new RegExp(`${WON.source}|${RAN.source}`)])), re: RECORD, r: [
    ['혈통표', 'Could I see the pedigree page?', '혈통표를 볼 수 있을까요?'],
    ['경주 성적', 'Could I see the race record?', '경주 성적을 볼 수 있을까요?'],
    ['거리', 'What distance suits this family?', '이 혈통은 어느 거리에 잘 맞나요?'],
    ['감탄', "That's impressive.", '대단하네요.']] },
  { id: 'training', say: true, re: /\b(breez(e|es|ed|ing)|gallop(s|ed|ing)?|jogg?(s|ed|ing)?|workouts?|under tack|breaking|broke|furlongs?|two minute lick|green|legged up)\b|\bgate (school(ing|ed)?|work|training)\b|\bwork(ed|s) (a|an|in|half|three|four|five|well|great|good|fast|slow|\d)\b/, r: [
    ['뒤 상태', 'How is the horse doing after that?', '그 뒤에 말 상태는 어떤가요?'],
    ['다음 단계', 'What is the next step?', '다음 단계는 무엇인가요?'],
    ['영상', 'Could you send me a video?', '영상을 보내 주시겠어요?'],
    ['평가', 'What do you think of the horse so far?', '지금까지 이 말을 어떻게 보세요?']] },
  // 앞으로 뛸 경주. paddock 은 경마장에서만 경주 이야기(예시장)이고, 목장에서는 방목지다(아래 turnout)
  { id: 'race', say: true, at: { track: /\bpaddock\b|\bmaiden\b(?! mares?\b)/, train: MAIDEN, rehab: MAIDEN, vet: MAIDEN, horse: MAIDEN }, re: /\bpost (position|time)\b|\b(entered|entries|scratched|jockeys?|odds|purse|stakes|allowance|claiming|racetrack)\b|\bmaiden (race|special|claiming|allowance|field)\b|\bruns? (again|back|next|on|this)\b|\b(the|a|next|first|last|this|his|her|\w+(st|nd|rd|th)) race\b|\braces?\b.*\b(saturday|sunday|today|tomorrow|week|month)\b|\brid(e|es|ing) (him|her|this horse|the horse|your horse)\b/, r: [
    ['언제', 'When is the race?', '경주는 언제인가요?'],
    ['기수', 'Who is going to ride?', '어느 기수가 타나요?'],
    ['말 상태', 'How is the horse doing?', '말 상태는 어떤가요?'],
    ['승산', 'How do you like our chances?', '저희 말의 승산을 어떻게 보세요?']] },
  { id: 'turnout', say: true, re: /\b(paddock|pasture)s?\b/, r: [
    ['얼마나', 'How long does the horse stay out?', '말이 밖에 얼마나 나가 있나요?'],
    ['다른 말과', 'Is the horse turned out alone or with others?', '혼자 방목하나요, 다른 말들과 함께 하나요?'],
    ['보기', 'Could I see the horse in the paddock?', '방목지에 있는 모습을 볼 수 있을까요?'],
    ['상태', 'How is the horse doing out there?', '나가 있을 때 상태는 어떤가요?']] },
];
const siteBank = id => (id === 'entry' || id === 'air' ? ENTRY_BANK : isHorse(id) ? HORSE_BANK : []);

// ── 혼자 해 보기: 상대가 이렇게 말한 것으로 하고 끝까지 해 본다(번역이 준비되지 않아도 우리말이 나온다) ──
const DEMO = [
  ['Hi, welcome! Do you have a reservation?', '안녕하세요, 어서 오세요! 예약하셨나요?'],
  ['How long are you planning to stay?', '얼마나 머무르실 예정인가요?'],
  ['What do you think about the price?', '가격은 어떻게 생각하세요?'],
  ['What do you do for work?', '어떤 일을 하세요?'],
];
const drillOf = id => (sitOf(id).drill || DEMO).map(([en, ko]) => ({ en, ko }));
const KNOWN = new Map([...DEMO, ...SITS.flatMap(s => s.drill || [])].map(([en, ko]) => [wordsOf(en).join(' '), ko]));
const knownKo = en => KNOWN.get(wordsOf(en).join(' ')) || '';
