// ───────────────────────── 3초 즉문즉답: 질문을 듣고 3초 안에 답을 시작하기 ─────────────────────────
// 처음부터 완벽한 문장을 만들려 하지 말고 먼저 입을 연다. 생각할 시간이 필요하면 ‘시간 버는 표현’으로 시작한다.
// 질문은 눈으로 보지 않고 듣기만(답한 뒤에 글과 뜻을 보여 줌). 예시 답은 짧은 것과 조금 긴 것 두 가지.
const QGROUPS = ['인사·근황', '나와 일', '여행·출장', '경매장에서', '조교·경주', '의견 묻기', '경험', '계획·약속', '취미·생활', '생각이 필요한 질문'];
// [질문, 뜻, [[예시 답, 뜻], [예시 답, 뜻]]]
const QBANK = [
  // ── 0 인사·근황 ──
  [0, 'How was your weekend?', '주말 어떻게 보냈어요?', [['It was pretty relaxing.', '꽤 편하게 쉬었어요.'], ['Great, thanks. I spent time with my family.', '좋았어요. 가족이랑 시간을 보냈어요.']]],
  [0, 'How are you doing today?', '오늘 어떠세요?', [["I'm doing well, thanks. How about you?", '잘 지내요, 고마워요. 당신은요?'], ['Pretty good. A little busy, but good.', '꽤 좋아요. 조금 바쁘지만 좋아요.']]],
  [0, 'How have you been?', '그동안 어떻게 지냈어요?', [["I've been good. Busy with work, as usual.", '잘 지냈어요. 늘 그렇듯 일로 바빴어요.'], ["Not bad at all. It's good to see you again.", '아주 괜찮았어요. 다시 만나서 반가워요.']]],
  [0, 'How was your flight?', '비행은 어땠어요?', [['It was long, but I slept most of the way.', '길었지만 거의 내내 잤어요.'], ['Not bad. It was right on time.', '괜찮았어요. 딱 제시간에 도착했어요.']]],
  [0, 'Did you sleep well last night?', '어젯밤 잘 잤어요?', [["Not really. I'm still on Korean time.", '별로요. 아직 한국 시간에 맞춰져 있어요.'], ['Yes, I slept like a baby.', '네, 푹 잤어요.']]],
  [0, 'Is this your first time here?', '여기 처음이세요?', [["No, I've been here a few times.", '아니요, 몇 번 와 봤어요.'], ["Yes, it's my first time. It's beautiful.", '네, 처음이에요. 아름답네요.']]],
  [0, 'Have you had lunch yet?', '점심 드셨어요?', [['Not yet. Do you want to grab something?', '아직요. 뭐 좀 같이 드실래요?'], ['Yes, I just had a sandwich.', '네, 방금 샌드위치 먹었어요.']]],
  [0, 'What have you been up to lately?', '요즘 뭐 하고 지내요?', [["Mostly work. We've had a busy season.", '주로 일이요. 바쁜 시즌이었어요.'], ["I've been learning English, actually.", '실은 영어 공부를 하고 있어요.']]],
  [0, "How's the weather back home?", '그쪽(고향) 날씨는 어때요?', [["It's getting cold. Winter is coming.", '추워지고 있어요. 겨울이 오네요.'], ["It's been raining a lot this week.", '이번 주에 비가 많이 왔어요.']]],
  [0, 'Are you enjoying the trip so far?', '지금까지 여행 즐거우세요?', [["Yes, very much. Everyone's been so kind.", '네, 아주요. 다들 정말 친절해요.'], ["So far, so good. It's been busy, though.", '지금까진 좋아요. 바쁘긴 했지만요.']]],
  // ── 1 나와 일 ──
  [1, 'What do you do for a living?', '무슨 일 하세요?', [['I work in horse industry research.', '말산업 연구 분야에서 일해요.'], ["I'm a researcher. I mostly study racehorse breeding.", '연구원이에요. 주로 경주마 번식을 연구해요.']]],
  [1, 'Where are you from?', '어디서 오셨어요?', [["I'm from South Korea.", '한국에서 왔어요.'], ["I'm from Korea. Have you ever been there?", '한국에서 왔어요. 가 보신 적 있어요?']]],
  [1, 'How long have you been in this job?', '이 일 하신 지 얼마나 됐어요?', [['For about fifteen years now.', '이제 15년쯤 됐어요.'], ['Quite a while. More than ten years.', '꽤 됐어요. 10년 넘었어요.']]],
  [1, 'What does your team do?', '팀은 무슨 일을 해요?', [['We analyze data to pick better horses.', '더 좋은 말을 고르려고 데이터를 분석해요.'], ['We support breeders with research.', '연구로 생산자들을 도와요.']]],
  [1, "What's a typical day like for you?", '보통 하루는 어때요?', [['I usually start with meetings, then data work.', '보통 회의로 시작하고 그다음 데이터 작업을 해요.'], ["It's busy. Lots of emails and reports.", '바빠요. 이메일과 보고서가 많아요.']]],
  [1, 'Do you enjoy your work?', '일이 즐거우세요?', [['Yes, I really do. I love working with horses.', '네, 정말요. 말과 일하는 게 좋아요.'], ["Most days, yes. It's never boring.", '대부분은요. 지루할 틈이 없어요.']]],
  [1, 'How did you get into this field?', '이 분야에 어떻게 들어오셨어요?', [['I studied animal science in college.', '대학에서 동물과학을 공부했어요.'], ['By chance, really. I just loved horses.', '사실 우연히요. 그냥 말이 좋았어요.']]],
  [1, "What's the most interesting part of your job?", '일에서 가장 흥미로운 부분이 뭐예요?', [['Finding a great horse before anyone else does.', '남들보다 먼저 좋은 말을 찾는 거요.'], ['Seeing our research help real horses.', '우리 연구가 실제 말에 도움이 되는 걸 볼 때요.']]],
  [1, 'Do you travel a lot for work?', '일로 출장을 많이 다니세요?', [['Yes, a few times a year.', '네, 1년에 몇 번이요.'], ['Not too much. Mostly to sales in the States.', '많지는 않아요. 주로 미국 경매에 가요.']]],
  [1, 'What are you working on these days?', '요즘 무슨 일 하세요?', [["I'm working on a breeding project.", '번식 프로젝트를 하고 있어요.'], ["A big report. It's due next month.", '큰 보고서요. 다음 달이 마감이에요.']]],
  // ── 2 여행·출장 ──
  [2, 'How often do you visit the States?', '미국에는 얼마나 자주 가세요?', [['Usually once or twice a year.', '보통 1년에 한두 번이요.'], ['Not often. Maybe once a year.', '자주는 아니에요. 1년에 한 번쯤이요.']]],
  [2, 'How long are you staying?', '얼마나 머무르세요?', [['About a week.', '일주일쯤이요.'], ['Just five days this time.', '이번엔 닷새만요.']]],
  [2, 'Where are you staying?', '어디서 묵으세요?', [['At a hotel near the airport.', '공항 근처 호텔에서요.'], ['At a hotel downtown.', '시내 호텔에서요.']]],
  [2, 'Is this a business trip?', '출장이에요?', [["Yes, I'm here for the sale.", '네, 경매 때문에 왔어요.'], ["Mostly business, but I'll do some sightseeing.", '주로 일이지만 구경도 좀 할 거예요.']]],
  [2, 'How do you deal with jet lag?', '시차는 어떻게 이겨요?', [['I try to stay awake until night.', '밤까지 안 자려고 해요.'], ['Lots of coffee, honestly.', '솔직히 커피를 많이 마셔요.']]],
  [2, 'When are you flying back?', '언제 돌아가세요?', [['On Sunday morning.', '일요일 아침에요.'], ['The day after tomorrow.', '모레요.']]],
  [2, 'Which city do you like best in the States?', '미국에서 어느 도시가 제일 좋아요?', [['I like small towns more than big cities.', '큰 도시보다 작은 마을이 더 좋아요.'], ["Probably New York. There's so much to see.", '아마 뉴욕이요. 볼 게 아주 많아요.']]],
  [2, 'Do you travel with your team?', '팀이랑 같이 다니세요?', [['Usually, yes. We travel in a small group.', '보통은요. 몇 명이 함께 다녀요.'], ['Sometimes. This time I came alone.', '가끔요. 이번엔 혼자 왔어요.']]],
  [2, 'What do you do on a free day during a trip?', '출장 중 쉬는 날엔 뭐 하세요?', [['I like to walk around and try local food.', '돌아다니면서 현지 음식을 먹어 봐요.'], ['I usually just rest at the hotel.', '보통 호텔에서 쉬어요.']]],
  [2, 'How was the drive from the airport?', '공항에서 오는 길은 어땠어요?', [["Easy. There wasn't much traffic.", '수월했어요. 차가 별로 안 막혔어요.'], ['It took longer than I expected.', '생각보다 오래 걸렸어요.']]],
  // ── 3 경매장에서 ──
  [3, 'What are you looking for at this sale?', '이번 경매에서 뭘 찾으세요?', [["We're looking for young horses with a lot of potential.", '잠재력이 큰 어린 말을 찾고 있어요.'], ['Mainly fillies with good pedigrees.', '주로 혈통 좋은 암망아지요.']]],
  [3, 'Why do you like this colt?', '이 수망아지가 왜 좋으세요?', [['I like his balance and the way he walks.', '균형이 좋고 걷는 모습이 마음에 들어요.'], ['He has a great walk and a good mind.', '걸음이 좋고 성격이 좋아요.']]],
  [3, "What's your budget?", '예산이 얼마예요?', [['We have a set budget, but it depends on the horse.', '정해진 예산은 있지만 말에 따라 달라요.'], ["I'd rather not say, but it's reasonable.", '말하긴 좀 그렇지만 적당한 편이에요.']]],
  [3, 'Have you seen anything you like?', '마음에 드는 말 보셨어요?', [["Yes, a few. I'd like to see them again.", '네, 몇 마리요. 다시 보고 싶어요.'], ["Not yet. We're still looking.", '아직요. 계속 보고 있어요.']]],
  [3, 'What do you look for in a yearling?', '1세마에서 뭘 보세요?', [['Balance, good feet, and a good walk.', '균형, 좋은 발굽, 좋은 걸음이요.'], ['First, the walk. Then the pedigree.', '먼저 걸음이요. 그다음 혈통이요.']]],
  [3, 'Do you prefer colts or fillies?', '수망아지가 좋으세요, 암망아지가 좋으세요?', [['Fillies, because we need them for breeding.', '암망아지요, 번식에 필요해서요.'], ['It depends on the horse.', '말에 따라 달라요.']]],
  [3, 'Did you get the vet report?', '수의 검사 결과 받았어요?', [['Yes, and it looks clean.', '네, 깨끗해 보여요.'], ["Not yet. I'm waiting for the X-rays.", '아직요. 엑스레이를 기다리고 있어요.']]],
  [3, 'Are you going to bid on him?', '그 말에 입찰하실 거예요?', [['Yes, if the price is right.', '네, 가격이 맞으면요.'], ["Maybe. I'll decide after the vet check.", '아마도요. 수의 검사 뒤에 정할게요.']]],
  [3, 'How many horses do you plan to buy?', '몇 마리 살 계획이에요?', [['Three or four, if we find the right ones.', '맞는 말을 찾으면 서너 마리요.'], ['Just a few this year.', '올해는 몇 마리만요.']]],
  [3, 'Which one is your favorite so far?', '지금까지 어느 말이 제일 좋아요?', [['The bay filly we saw this morning.', '오늘 아침에 본 갈색 암망아지요.'], ['Hip 245. She moves beautifully.', '245번이요. 움직임이 아름다워요.']]],
  // ── 4 조교·경주 ──
  [4, 'How is he training?', '그 말 조교는 어때요?', [["He's training really well.", '아주 잘하고 있어요.'], ['Better this week. He looks stronger.', '이번 주엔 더 좋아요. 더 강해 보여요.']]],
  [4, 'When will he race next?', '다음 경주는 언제예요?', [['Probably in about three weeks.', '아마 3주쯤 뒤에요.'], ["We're thinking of next month.", '다음 달을 생각하고 있어요.']]],
  [4, 'What distance suits her best?', '그 말은 어떤 거리가 제일 잘 맞아요?', [['I think a mile is perfect for her.', '1마일이 딱이라고 생각해요.'], ['She likes longer races.', '긴 거리를 좋아해요.']]],
  [4, 'How did he come out of the race?', '경주 뒤에 그 말 상태는 어때요?', [['He came out of it fine.', '괜찮게 회복했어요.'], ["A little tired, but he's sound.", '조금 지쳤지만 다리는 괜찮아요.']]],
  [4, 'Is he eating well?', '그 말 잘 먹어요?', [['Yes, he cleans up every meal.', '네, 매번 다 먹어요.'], ['Not as well as last week.', '지난주만큼은 아니에요.']]],
  [4, "Who's going to ride him?", '누가 기승해요?', [["We haven't decided yet.", '아직 안 정했어요.'], ['The same jockey as last time.', '지난번과 같은 기수요.']]],
  [4, 'Does he like the turf?', '그 말 잔디 좋아해요?', [["We don't know yet. He's never tried it.", '아직 몰라요. 뛰어 본 적이 없어요.'], ['Yes, he seems to love it.', '네, 아주 좋아하는 것 같아요.']]],
  [4, 'How fast did he work this morning?', '오늘 아침 조교 기록은 어땠어요?', [['He went five furlongs in a minute flat.', '5펄롱을 딱 1분에 갔어요.'], ['Pretty fast, and he finished well.', '꽤 빨랐고 끝도 좋았어요.']]],
  [4, 'What did you think of his last race?', '지난 경주 어떻게 보셨어요?', [['He ran well, but he started slowly.', '잘 뛰었는데 출발이 늦었어요.'], ['I was happy with it. He tried hard.', '만족했어요. 열심히 뛰었어요.']]],
  [4, 'Is she ready to run?', '그 말 뛸 준비 됐어요?', [['Almost. She needs one more work.', '거의요. 조교 한 번만 더 하면 돼요.'], ["Yes, she's ready.", '네, 준비됐어요.']]],
  // ── 5 의견 묻기 ──
  [5, 'What do you think about this plan?', '이 계획 어떻게 생각하세요?', [["I think it's a good start.", '좋은 출발이라고 생각해요.'], ['It looks good, but it might be too expensive.', '좋아 보이는데 너무 비쌀 수도 있어요.']]],
  [5, "Do you think he'll win?", '그 말이 이길 것 같아요?', [['He has a good chance.', '승산이 충분해요.'], ["It's hard to say. The field is strong.", '말하기 어려워요. 상대들이 강해요.']]],
  [5, 'Which one would you choose?', '어느 쪽을 고르시겠어요?', [["I'd choose the first one.", '첫 번째 것을 고르겠어요.'], ["Probably the filly. She's more balanced.", '아마 암망아지요. 균형이 더 좋아요.']]],
  [5, 'Is it worth the price?', '그 가격만 한 가치가 있어요?', [["I think so. She's a special filly.", '그렇다고 봐요. 특별한 암망아지예요.'], ["Maybe not. It's a bit too high.", '아닐 수도 있어요. 조금 비싸요.']]],
  [5, 'How do you see the market this year?', '올해 시장은 어떻게 보세요?', [["It's strong at the top, but slow in the middle.", '상위권은 강한데 중간은 느려요.'], ['Prices are a little higher than last year.', '가격이 작년보다 조금 높아요.']]],
  [5, 'Do you agree with the trainer?', '조교사 의견에 동의하세요?', [['Mostly, yes. He knows the horse well.', '대체로요. 그 말을 잘 알아요.'], ['Not completely. I want to wait a bit.', '완전히는 아니에요. 조금 기다리고 싶어요.']]],
  [5, 'What would you change?', '뭘 바꾸시겠어요?', [["I'd give him more time between races.", '경주 사이에 시간을 더 주겠어요.'], ["Nothing much. It's working well.", '별로 없어요. 잘 되고 있어요.']]],
  [5, 'Is data important in breeding?', '번식에서 데이터가 중요해요?', [['Very important. But you still need good eyes.', '아주 중요해요. 그래도 보는 눈이 필요해요.'], ['Yes, it helps us make better choices.', '네, 더 나은 선택을 하게 해 줘요.']]],
  [5, 'Should we wait or buy now?', '기다릴까요, 지금 살까요?', [["I'd wait until after the vet check.", '수의 검사 뒤까지 기다리겠어요.'], ["Let's buy now before the price goes up.", '가격이 오르기 전에 지금 사요.']]],
  [5, "What's your opinion on the new rules?", '새 규정에 대해 어떻게 생각하세요?', [["I think they're good for the horses.", '말에게 좋다고 생각해요.'], ['Honestly, I need more time to understand them.', '솔직히 이해하려면 시간이 더 필요해요.']]],
  // ── 6 경험 ──
  [6, 'Have you ever owned a racehorse?', '경주마를 가져 본 적 있어요?', [["No, but I've worked with many.", '아니요, 하지만 많이 다뤄 봤어요.'], ['Not personally, but my organization has.', '개인적으론 아니지만 저희 기관은 있어요.']]],
  [6, 'What was your best purchase?', '가장 잘 산 말은 뭐였어요?', [['A filly we bought for a low price. She won a stakes race.', '싸게 산 암말이요. 스테이크스 경주에서 우승했어요.'], ['Probably a colt we bought three years ago.', '아마 3년 전에 산 수망아지요.']]],
  [6, 'Have you been to a big race in the States?', '미국에서 큰 경주를 보신 적 있어요?', [['Yes, once. The crowd was amazing.', '네, 한 번이요. 관중이 대단했어요.'], ["Not yet, but I'd love to go.", '아직요. 꼭 가 보고 싶어요.']]],
  [6, 'How did you learn English?', '영어는 어떻게 배우셨어요?', [['Mostly at work, by talking with people.', '주로 일하면서 사람들과 이야기하면서요.'], ["I'm still learning. I practice every day.", '아직 배우는 중이에요. 매일 연습해요.']]],
  [6, "What's the best race you've ever seen?", '본 경주 중 최고는 뭐였어요?', [['A race where a long shot won by a nose.', '인기 없던 말이 코 차이로 이긴 경주요.'], ['Hard to pick one, but I remember a great finish last year.', '하나만 고르긴 어렵지만 작년의 멋진 결승이 기억나요.']]],
  [6, 'Have you worked with American trainers before?', '미국 조교사들과 일해 본 적 있어요?', [['Yes, for several years now.', '네, 이제 몇 년 됐어요.'], ["Yes, a few. It's been a great experience.", '네, 몇 분이랑요. 좋은 경험이었어요.']]],
  [6, 'What did you do last weekend?', '지난 주말에 뭐 했어요?', [['I went hiking with my family.', '가족이랑 등산 갔어요.'], ['Nothing special. I just rested at home.', '별거 없었어요. 집에서 쉬었어요.']]],
  [6, 'When did you start working with horses?', '말과 일하기 시작한 건 언제예요?', [['Right after college.', '대학 졸업 직후에요.'], ['A long time ago, in my twenties.', '오래전, 20대 때요.']]],
  [6, 'What was your first job?', '첫 직장은 뭐였어요?', [['I worked at a farm for a year.', '목장에서 1년 일했어요.'], ['I was a research assistant.', '연구 보조원이었어요.']]],
  [6, 'Have you ever made a big mistake at a sale?', '경매에서 큰 실수를 한 적 있어요?', [['Yes, I once paid too much for a colt.', '네, 한번은 수망아지를 너무 비싸게 샀어요.'], ["Of course. Everyone has. That's how you learn.", '물론이죠. 누구나 있어요. 그렇게 배우는 거죠.']]],
  // ── 7 계획·약속 ──
  [7, 'What are your plans for tomorrow?', '내일 계획이 뭐예요?', [["I'm visiting a farm in the morning.", '아침에 목장을 방문해요.'], ["More meetings, I'm afraid.", '아쉽지만 회의가 더 있어요.']]],
  [7, 'What are you doing this weekend?', '이번 주말에 뭐 해요?', [['Nothing much. I just want to rest.', '별거 없어요. 그냥 쉬고 싶어요.'], ["I'm going to the races on Saturday.", '토요일에 경마장에 가요.']]],
  [7, 'When is your next trip?', '다음 출장은 언제예요?', [['Probably in the spring.', '아마 봄에요.'], ['Next month, if everything goes well.', '다 잘 되면 다음 달에요.']]],
  [7, "What's next for this horse?", '이 말의 다음 계획은 뭐예요?', [["We'll give him a short break first.", '먼저 잠깐 쉬게 할 거예요.'], ['A bigger race, if he trains well.', '조교가 잘 되면 더 큰 경주요.']]],
  [7, 'Are you coming to the dinner tonight?', '오늘 저녁 식사에 오세요?', [["Yes, I'll be there.", '네, 갈게요.'], ["I'd love to, but I have another meeting.", '가고 싶은데 다른 회의가 있어요.']]],
  [7, 'What time do you want to meet?', '몇 시에 만날까요?', [["How about ten o'clock?", '10시 어때요?'], ['Any time after lunch is fine.', '점심 이후 아무 때나 좋아요.']]],
  [7, 'Do you have any plans for the holidays?', '연휴에 계획 있어요?', [["I'm going to visit my parents.", '부모님 댁에 갈 거예요.'], ['Not yet. Maybe a short trip.', '아직요. 짧은 여행 정도요.']]],
  [7, 'How long will the project take?', '그 프로젝트는 얼마나 걸려요?', [['About six months, I think.', '6개월쯤 걸릴 것 같아요.'], ['It depends on the funding.', '예산에 달려 있어요.']]],
  [7, 'When can you send me the report?', '보고서 언제 보내 주실 수 있어요?', [["By Friday, if that's okay.", '괜찮으시면 금요일까지요.'], ["I'll send it tomorrow morning.", '내일 아침에 보낼게요.']]],
  [7, "What's your goal for this year?", '올해 목표가 뭐예요?', [['To finish our new breeding program.', '새 번식 프로그램을 마무리하는 거요.'], ['To speak English more comfortably.', '영어를 더 편하게 말하는 거요.']]],
  // ── 8 취미·생활 ──
  [8, 'What do you do in your free time?', '여가 시간에 뭐 하세요?', [['I like hiking and reading.', '등산과 독서를 좋아해요.'], ['I usually go for a walk or watch movies.', '보통 산책하거나 영화를 봐요.']]],
  [8, "What's your favorite Korean dish?", '가장 좋아하는 한국 음식이 뭐예요?', [["Probably kimchi stew. It's spicy but great.", '아마 김치찌개요. 맵지만 최고예요.'], ['Bulgogi. Have you tried it?', '불고기요. 드셔 보셨어요?']]],
  [8, 'Would you like coffee or tea?', '커피 드릴까요, 차 드릴까요?', [['Coffee, please. Black is fine.', '커피 주세요. 블랙이면 돼요.'], ['Tea would be nice, thanks.', '차가 좋겠어요, 고마워요.']]],
  [8, 'What kind of music do you like?', '어떤 음악 좋아하세요?', [['I like old pop songs.', '옛날 팝송을 좋아해요.'], ['A bit of everything, really.', '사실 이것저것 다요.']]],
  [8, 'Do you play any sports?', '하는 운동 있어요?', [['I go to the gym a few times a week.', '일주일에 몇 번 헬스장에 가요.'], ['Not really. I just walk a lot.', '별로요. 많이 걷기만 해요.']]],
  [8, 'Are you a morning person?', '아침형이세요?', [['Yes, I get up early every day.', '네, 매일 일찍 일어나요.'], ['Not at all. I need coffee first.', '전혀요. 커피부터 마셔야 해요.']]],
  [8, 'Do you have any pets?', '반려동물 있어요?', [['Yes, I have a dog.', '네, 개를 키워요.'], ['No, but I work with horses all day.', '아니요, 하지만 하루 종일 말과 일해요.']]],
  [8, 'What do you like to do on weekends?', '주말엔 뭐 하는 걸 좋아해요?', [['I like to spend time outdoors.', '밖에서 시간 보내는 걸 좋아해요.'], ['Usually I relax and catch up on sleep.', '보통 쉬면서 밀린 잠을 자요.']]],
  [8, 'Do you cook at home?', '집에서 요리하세요?', [["Sometimes, but I'm not very good.", '가끔요, 그런데 잘하진 못해요.'], ['Not much. I usually eat out.', '별로요. 보통 밖에서 먹어요.']]],
  [8, "What's the best place you've ever visited?", '가 본 곳 중 가장 좋았던 곳은 어디예요?', [['Probably the countryside in Ireland.', '아마 아일랜드 시골이요.'], ["It's hard to choose, but I loved Japan.", '고르기 어렵지만 일본이 정말 좋았어요.']]],
  // ── 9 생각이 필요한 질문(시간 버는 표현으로 시작) ──
  [9, "What's the biggest challenge in your industry?", '업계의 가장 큰 과제는 뭐예요?', [["That's a good question. I'd say it's attracting young fans.", '좋은 질문이네요. 젊은 팬을 끌어들이는 거라고 봐요.'], ['Well, let me think. Probably the rising costs.', '글쎄요, 생각해 볼게요. 아마 오르는 비용이요.']]],
  [9, 'How would you improve horse racing in Korea?', '한국 경마를 어떻게 발전시키겠어요?', [['Let me put it this way. We need better horses and more fans.', '이렇게 말해 볼게요. 더 좋은 말과 더 많은 팬이 필요해요.'], ['The thing is, it takes time. We need to invest in breeding.', '문제는 시간이 걸린다는 거예요. 번식에 투자해야 해요.']]],
  [9, 'What makes a good racehorse?', '좋은 경주마의 조건은 뭐예요?', [["That's a good question. Talent, soundness, and a good mind.", '좋은 질문이네요. 재능, 건강한 다리, 좋은 성격이요.'], ["Well, let me think. I'd say heart is the most important.", '글쎄요, 생각해 볼게요. 투지가 제일 중요하다고 봐요.']]],
  [9, 'Can you explain how your breeding program works?', '번식 프로그램이 어떻게 돌아가는지 설명해 주실래요?', [['Let me put it this way. We use data to choose the best matches.', '이렇게 설명해 볼게요. 데이터로 가장 좋은 짝을 골라요.'], ['Sure. Basically, we test the horses and pick the best pairs.', '물론이죠. 기본적으로 말들을 검사해서 가장 좋은 짝을 골라요.']]],
  [9, "What's the future of horse racing?", '경마의 미래는 어떨까요?', [["That's a good question. I think technology will change a lot.", '좋은 질문이네요. 기술이 많은 걸 바꿀 거라고 생각해요.'], ['Well, let me think. It needs to become more fan-friendly.', '글쎄요, 생각해 볼게요. 팬들에게 더 친근해져야 해요.']]],
  [9, 'What advice would you give a new owner?', '새 마주에게 어떤 조언을 하겠어요?', [['Be patient. Horses take time.', '인내하세요. 말은 시간이 걸려요.'], ["The thing is, it's not just about money. Find a good trainer.", '문제는 돈만의 문제가 아니라는 거예요. 좋은 조교사를 찾으세요.']]],
  [9, 'How do you measure success?', '성공을 어떻게 판단하세요?', [["Well, let me think. For us, it's better horses every year.", '글쎄요, 생각해 볼게요. 저희에겐 해마다 더 좋은 말이에요.'], ['It depends. But mostly, results on the track.', '경우에 따라 다르지만 주로 경주 결과요.']]],
  [9, "What's the most important thing in a yearling?", '1세마에서 가장 중요한 건 뭐예요?', [["That's a good question. For me, it's the walk.", '좋은 질문이네요. 저는 걸음이에요.'], ['Let me put it this way. A good walk tells you a lot.', '이렇게 말해 볼게요. 좋은 걸음은 많은 걸 말해 줘요.']]],
  [9, 'Why should we work with you?', '왜 당신과 일해야 하죠?', [['Well, let me think. We bring good data and long-term support.', '글쎄요, 생각해 볼게요. 저희는 좋은 데이터와 오랜 지원을 드려요.'], ['The thing is, we really care about the horses.', '중요한 건 저희가 말을 정말 아낀다는 거예요.']]],
  [9, 'What did you mean by that?', '그게 무슨 뜻이었어요?', [['What I mean is, we should wait a little longer.', '제 말은, 조금 더 기다려야 한다는 거예요.'], ['Let me put it this way. The price is too high for now.', '이렇게 말해 볼게요. 지금은 가격이 너무 높아요.']]],
];
const QUESTIONS = QBANK.map(([g, q, ko, a], i) => ({ id: 'q' + (i + 1), n: i + 1, g, q, ko, a }));
const Q_BY_ID = new Map(QUESTIONS.map(x => [x.id, x]));
const qOf = id => Q_BY_ID.get(id) || null;
// 새 질문 차례: 받은 예시 다섯(주말·직업·미국·경매·수망아지)부터, 그다음은 묶음을 돌아가며 하나씩(한 번에 여러 화제가 섞이게)
const Q_FIRST = ['How was your weekend?', 'What do you do for a living?', 'How often do you visit the States?', 'What are you looking for at this sale?', 'Why do you like this colt?']
  .map(t => QUESTIONS.find(x => x.q === t).id);
const QORDER = (() => {
  const rest = QGROUPS.map((_, g) => QUESTIONS.filter(x => x.g === g && !Q_FIRST.includes(x.id)).map(x => x.id));
  const out = Q_FIRST.slice();
  for (let k = 0; rest.some(r => k < r.length); k++) for (const r of rest) if (k < r.length) out.push(r[k]);
  return out;
})();

// ── 시간 버는 표현: 받은 다섯이 먼저(준비 운동), 나머지는 더 알아 두면 좋은 것 ──
const FILLERS = [
  ['*Well*, let me *think*.', '글쎄요, 생각해 볼게요.', '가장 무난해요. Well 뒤에 살짝 쉬고 think를 또렷하게.'],
  ["That's a *good* *ques*tion.", '좋은 질문이네요.', '어려운 질문을 받았을 때. good과 ques에 힘.'],
  ['The *thing*_is…', '문제는(실은) 말이죠.', '핵심 사정을 꺼낼 때. thing‿is를 이어 ‘씽이즈’ 하고 잠깐 멈춰요.'],
  ['*What* I *mean*_is…', '제 말은요.', '앞에서 한 말을 다시 풀 때. mean‿is ‘미니즈’.'],
  ['*Let* me *put*_it *this* *way*.', '이렇게 설명해 볼게요.', '다른 방식으로 설명할 때. put‿it ‘푸릿’.'],
  ['*Let* me *see*.', '어디 보자.', '아주 짧게 시간을 벌 때.'],
  ['*Give* me a *sec*ond.', '잠깐만요.', '정말 생각할 시간이 필요할 때.'],
  ['*How* can I *put*_it? ↘', '뭐라고 해야 할까요?', '적당한 말을 찾는 동안. 끝은 내려요.'],
  ["I'd *say*…", '제 생각엔…', '의견을 부드럽게 시작할 때.'],
  ['*Off* the *top*_of my *head*…', '지금 바로 떠오르는 건…', '깊이 생각하지 않고 떠오르는 대로 말할 때.'],
  ["It's *hard* to *say*, but…", '딱 잘라 말하긴 어렵지만…', '확실하지 않을 때.'],
  ['*Good* *ques*tion. *Let* me *think*_a*bout*_it.', '좋은 질문이네요. 생각해 볼게요.', '두 표현을 이어서. 바로 답이 안 나올 때.'],
];
const FILLER_CORE = 5;
// 답 첫머리가 시간 버는 표현인지(긴 것부터): 화면에 보일 글
const FILLER_KEYS = [
  ...FILLERS.map(f => parseMarkup(f[0]).text.replace(/[…?.]+$/, '')),
  'Good question', 'Let me think', 'Let me think about it', 'To be honest', 'Well', 'Hmm', 'Um', 'Uh',
].map(t => ({ t, k: normWords(t) })).filter(x => x.k.length).sort((a, b) => b.k.length - a.k.length);
function fillerOf(text) {
  const g = normWords(text);
  for (const f of FILLER_KEYS) if (f.k.length <= g.length && f.k.every((w, i) => w === g[i])) return f.t;
  return '';
}
// 답을 문장으로 했는지: 시간 버는 표현을 뺀 낱말 수
function answerWords(text) {
  const g = normWords(text), f = fillerOf(text);
  return Math.max(0, g.length - (f ? normWords(f).length : 0));
}

// ── 시간 재기: 질문이 끝난 때(t0)부터 말을 시작한 때까지 ──
// 마이크가 열린 때(open: 웹은 저절로, Claude 판은 누른 때)보다 이를 수는 없다.
// 말소리 신호가 있으면(speech) 그때, 없으면 처음 들린 글이 온 때에서 인식이 늦게 잡는 만큼(lag)을 뺀다
const QLAG = { speech: 0, result: 400, dict: 500 };
function answerStart({ t0, open, speech, first, how = 'result' }) {
  let t = speech != null ? speech : first != null ? first - (QLAG[how] || 0) : null;
  if (t == null) return null;
  t = Math.max(t, open != null ? open : t0, t0);
  return Math.max(0, Math.round(t - t0));
}
const fmtSec = ms => (ms == null ? '–' : (Math.round(ms / 100) / 10).toFixed(1));

// ── 하루 짜기: 느렸던 질문(지난날) 먼저 조금, 나머지는 새 질문, 다 해 봤으면 오래된 것부터. 순서는 섞는다 ──
function planQuick(qa, today, { n = 10, target = 3000, group = null, rnd = Math.random } = {}) {
  const pool = group == null ? QORDER : QORDER.filter(id => qOf(id).g === group);
  const st = id => qa && qa[id];
  const slow = pool.filter(id => st(id) && st(id).d < today && (st(id).last == null || st(id).last > target))
    .sort((a, b) => (st(b).last == null ? 1e9 : st(b).last) - (st(a).last == null ? 1e9 : st(a).last));
  const pick = slow.slice(0, Math.ceil(n * 0.4));
  for (const id of pool) { if (pick.length >= n) break; if (!st(id) && !pick.includes(id)) pick.push(id); }
  if (pick.length < n) {
    const rest = pool.filter(id => !pick.includes(id)).sort((a, b) => ((st(a) && st(a).d) || 0) - ((st(b) && st(b).d) || 0) || QORDER.indexOf(a) - QORDER.indexOf(b));
    for (const id of rest) { if (pick.length >= n) break; pick.push(id); }
  }
  return shuffled(pick, rnd);
}
// 질문 하나 기록: 처음 답(first)만 하루 기록에 더하고, 다시 답한 것은 최고 기록에만
function noteQuickStat(qa, log, id, ms, target, today, first) {
  const c = qa[id] || { n: 0, ok: 0, best: null, last: null, d: 0 };
  c.n++;
  c.last = ms;
  if (ms != null && (c.best == null || ms < c.best)) c.best = ms;
  if (ms != null && ms <= target) c.ok++;
  c.d = today;
  qa[id] = c;
  if (first && log) {
    log.qn = (log.qn || 0) + 1;
    if (ms != null && ms <= target) log.qok = (log.qok || 0) + 1;
    log.qms = (log.qms || 0) + Math.min(ms == null ? QNONE : ms, QNONE);
  }
  return c;
}
const QNONE = 10000;   // 답이 없으면 평균에 10초로 넣는다
// 최근 며칠: 날마다 평균(처음 답) — [{ d, n, ok, avg }]
function quickDays(log, today, days = 14) {
  const out = [];
  for (let d = today - days + 1; d <= today; d++) {
    const l = log && log[d];
    out.push({ d, n: (l && l.qn) || 0, ok: (l && l.qok) || 0, ms: (l && l.qms) || 0, avg: l && l.qn ? Math.round(l.qms / l.qn) : null });
  }
  return out;
}
function quickSummary(log, today, days = 7) {
  let n = 0, ok = 0, ms = 0;
  for (const x of quickDays(log, today, days)) { n += x.n; ok += x.ok; ms += x.ms; }
  return { n, ok, avg: n ? Math.round(ms / n) : null, pct: n ? Math.round((ok / n) * 100) : null };
}
