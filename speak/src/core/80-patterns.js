// ───────────────────────── 핵심 회화 패턴 100: 문장 앞부분을 덩어리로 익히고 뒷부분을 바꿔 말하기 ─────────────────────────
// m: 덩어리 표기(문장과 같은 표기: *강세*, 낱말_낱말 이어 말하기), p: 보이는 꼴(~ 자리), ko: 뜻, tip: 쓰임·발음 요령, g: 묶음,
// q: 의문사 질문이면 '↘'(끝을 내림), ex: [영어 예문(덩어리로 시작), 우리말 뜻] × 5
const PGROUPS = ['먼저 익힐 10개', '공손한 부탁·질문', '의견 말하기', '걱정·문제', '제안·선호·조언', '확인·되묻기', '조건·가능성', '계획·의도', '경험·변화', '이유·비교', '감정·인사'];
const PATTERNS = [
  // ── 0 먼저 익힐 10개 ──
  { g: 0, m: 'I was *won*dering_if', p: 'I was wondering if ~', ko: '혹시 ~할 수 있을까 해서요', tip: '부탁이나 문의를 아주 공손하게 꺼낼 때. wondering‿if를 이어 ‘원더링이프’, was는 약하게 ‘워즈’.', ex: [
    ['I was wondering if you could help me with this.', '이 일 좀 도와주실 수 있을까 해서요.'],
    ['I was wondering if we could meet tomorrow.', '내일 만날 수 있을까 해서요.'],
    ['I was wondering if the colt is still available.', '그 수망아지가 아직 팔리지 않았는지 궁금해서요.'],
    ['I was wondering if you had time to talk.', '이야기할 시간이 있으신지 해서요.'],
    ['I was wondering if you could send me his workout times.', '그 말 조교 기록을 보내 주실 수 있을까 해서요.'],
  ] },
  { g: 0, m: '*What* do_you *think*_a*bout*', p: 'What do you think about ~?', q: '↘', ko: '~에 대해 어떻게 생각하세요?', tip: '상대 의견을 물을 때. do you는 ‘드유’로 약하게, think‿about ‘씽커바웃’으로 이어요.', ex: [
    ['What do you think about this colt?', '이 수망아지 어떻게 보세요?'],
    ['What do you think about the new plan?', '새 계획 어떻게 생각하세요?'],
    ['What do you think about running him on turf?', '그 말을 잔디 주로에 뛰게 하는 거 어떻게 생각하세요?'],
    ['What do you think about meeting in the morning?', '아침에 만나는 거 어떠세요?'],
    ['What do you think about his last race?', '지난 경주 어떻게 보셨어요?'],
  ] },
  { g: 0, m: 'I\'m con*cerned*_a*bout*', p: 'I\'m concerned about ~', ko: '~이 걱정돼요', tip: '걱정을 차분하고 정중하게 말할 때(worried보다 공식적). concerned‿about ‘컨썬더바웃’.', ex: [
    ['I\'m concerned about his weight.', '그 말의 체중이 걱정돼요.'],
    ['I\'m concerned about his recovery.', '그 말의 회복이 걱정돼요.'],
    ['I\'m concerned about the training schedule.', '조교 일정이 걱정돼요.'],
    ['I\'m concerned about the risk of injury.', '부상 위험이 걱정돼요.'],
    ['I\'m concerned about whether he\'s ready to race.', '그 말이 경주할 준비가 됐는지 걱정돼요.'],
  ] },
  { g: 0, m: 'I\'m *not* *sure*_if', p: 'I\'m not sure if ~', ko: '~인지 잘 모르겠어요', tip: '확신이 없을 때 부드럽게. not sure를 또렷하게, sure‿if ‘슈어리프’.', ex: [
    ['I\'m not sure if he\'s ready to race.', '그 말이 경주에 나갈 준비가 됐는지 모르겠어요.'],
    ['I\'m not sure if I can make it.', '갈 수 있을지 모르겠어요.'],
    ['I\'m not sure if this is the right file.', '이게 맞는 파일인지 모르겠어요.'],
    ['I\'m not sure if the price includes shipping.', '가격에 운송비가 포함인지 모르겠어요.'],
    ['I\'m not sure if I understood correctly.', '제가 제대로 이해했는지 모르겠어요.'],
  ] },
  { g: 0, m: 'I\'d *rath*er', p: 'I\'d rather ~', ko: '저는 차라리 ~하고 싶어요', tip: '둘 중 하나를 고를 때. I\'d는 ‘아이드’ 짧게, rather는 ‘래더’ — th는 [ð].', ex: [
    ['I\'d rather wait until next year.', '차라리 내년까지 기다리고 싶어요.'],
    ['I\'d rather not say.', '말하지 않는 게 낫겠어요.'],
    ['I\'d rather buy a filly.', '차라리 암망아지를 사고 싶어요.'],
    ['I\'d rather stay in tonight.', '오늘 밤은 차라리 집에 있고 싶어요.'],
    ['I\'d rather talk about it in person.', '차라리 직접 만나서 이야기하고 싶어요.'],
  ] },
  { g: 0, m: 'It de*pends*_on', p: 'It depends on ~', ko: '~에 달려 있어요', tip: '바로 답하기 어려울 때 조건을 말해요. depends‿on을 이어 ‘디펜즈온’.', ex: [
    ['It depends on the price.', '가격에 달려 있어요.'],
    ['It depends on the weather.', '날씨에 달려 있어요.'],
    ['It depends on how he trains this week.', '이번 주 조교가 어떤지에 달려 있어요.'],
    ['It depends on the vet\'s report.', '수의사 소견에 달려 있어요.'],
    ['It depends on what you need.', '무엇이 필요하신지에 달려 있어요.'],
  ] },
  { g: 0, m: 'As *far*_as_I *know*,', p: 'As far as I know, ~', ko: '제가 알기로는', tip: '아는 범위에서 조심스럽게 말할 때. far‿as‿I를 이어 ‘파래자이’.', ex: [
    ['As far as I know, he\'s still in training.', '제가 알기로는 그 말은 아직 조교 중이에요.'],
    ['As far as I know, the sale starts at ten.', '제가 알기로는 경매는 10시에 시작해요.'],
    ['As far as I know, nobody has bid yet.', '제가 알기로는 아직 아무도 입찰하지 않았어요.'],
    ['As far as I know, she\'s never been injured.', '제가 알기로는 그 말은 다친 적이 없어요.'],
    ['As far as I know, the office is closed today.', '제가 알기로는 오늘 사무실은 문을 닫았어요.'],
  ] },
  { g: 0, m: '*What* *makes*_you *think*', p: 'What makes you think ~?', q: '↘', ko: '왜 ~라고 생각하세요?', tip: 'why보다 부드럽게 근거를 물을 때. makes‿you ‘메익쓔’, think의 th.', ex: [
    ['What makes you think he\'s lame?', '왜 그 말이 파행한다고 보세요?'],
    ['What makes you think so?', '왜 그렇게 생각하세요?'],
    ['What makes you think the price will drop?', '왜 가격이 떨어질 거라고 보세요?'],
    ['What makes you think she prefers longer races?', '왜 그 말이 긴 거리를 좋아한다고 보세요?'],
    ['What makes you think it won\'t work?', '왜 안 될 거라고 생각하세요?'],
  ] },
  { g: 0, m: 'Is there_any *chance*', p: 'Is there any chance ~?', ko: '혹시 ~할 가능성이 있나요?', tip: '가능성을 조심스럽게 물을 때. there‿any ‘데어레니’, chance에서 끝을 올려요.', ex: [
    ['Is there any chance we could finish early?', '혹시 일찍 끝낼 수 있을까요?'],
    ['Is there any chance he\'ll run next month?', '혹시 그 말이 다음 달에 뛸 가능성이 있나요?'],
    ['Is there any chance the price will go down?', '혹시 가격이 내려갈 가능성이 있나요?'],
    ['Is there any chance you could come to Korea?', '혹시 한국에 오실 수 있을까요?'],
    ['Is there any chance of rain tomorrow?', '혹시 내일 비 올 가능성이 있나요?'],
  ] },
  { g: 0, m: '*Let* me *make* *sure*', p: 'Let me make sure ~', ko: '~인지 확인할게요', tip: '오해 없이 확인하고 넘어갈 때. Let me는 ‘레미’, make sure를 또렷하게.', ex: [
    ['Let me make sure I understand.', '제가 이해한 게 맞는지 확인할게요.'],
    ['Let me make sure everything is ready.', '다 준비됐는지 확인할게요.'],
    ['Let me make sure the van is booked.', '수송차가 예약됐는지 확인할게요.'],
    ['Let me make sure I have the right number.', '번호가 맞는지 확인할게요.'],
    ['Let me make sure he\'s eating well.', '그 말이 잘 먹고 있는지 확인할게요.'],
  ] },
  // ── 1 공손한 부탁·질문 ──
  { g: 1, m: 'Would_you *mind*', p: 'Would you mind ~ing?', ko: '~해 주시겠어요?', tip: '정중한 부탁. 뒤에 -ing가 와요. Would‿you ‘우쥬’, mind에서 올려요.', ex: [
    ['Would you mind sending me the file?', '그 파일 좀 보내 주시겠어요?'],
    ['Would you mind walking him one more time?', '한 번 더 걸려 보여 주시겠어요?'],
    ['Would you mind waiting a few minutes?', '몇 분만 기다려 주시겠어요?'],
    ['Would you mind speaking a little slower?', '조금만 천천히 말씀해 주시겠어요?'],
    ['Would you mind checking the schedule again?', '일정을 한 번 더 확인해 주시겠어요?'],
  ] },
  { g: 1, m: 'Could_you *pos*sibly', p: 'Could you possibly ~?', ko: '혹시 ~해 주실 수 있을까요?', tip: '무리한 부탁일 때 더 공손하게. Could‿you ‘쿠쥬’, possibly는 첫 ‘파’에 힘.', ex: [
    ['Could you possibly move the meeting to Friday?', '혹시 회의를 금요일로 옮겨 주실 수 있을까요?'],
    ['Could you possibly send the X-rays today?', '혹시 엑스레이를 오늘 보내 주실 수 있을까요?'],
    ['Could you possibly lower the price a little?', '혹시 가격을 조금 낮춰 주실 수 있을까요?'],
    ['Could you possibly give me a ride to the station?', '혹시 역까지 태워 주실 수 있을까요?'],
    ['Could you possibly check it before noon?', '혹시 정오 전에 확인해 주실 수 있을까요?'],
  ] },
  { g: 1, m: 'Do_you *hap*pen to *know*', p: 'Do you happen to know ~?', ko: '혹시 ~ 아세요?', tip: '모를 수도 있는 것을 부담 없이 물을 때. happen to는 ‘해쁜터’로 약하게.', ex: [
    ['Do you happen to know his sire?', '혹시 그 말의 부마를 아세요?'],
    ['Do you happen to know where the office is?', '혹시 사무실이 어디인지 아세요?'],
    ['Do you happen to know when the sale starts?', '혹시 경매가 언제 시작하는지 아세요?'],
    ['Do you happen to know a good vet nearby?', '혹시 근처에 좋은 수의사 아세요?'],
    ['Do you happen to know her phone number?', '혹시 그분 전화번호 아세요?'],
  ] },
  { g: 1, m: 'Would_it be *pos*sible to', p: 'Would it be possible to ~?', ko: '~하는 게 가능할까요?', tip: '규정·일정에 예외를 부탁할 때. Would‿it ‘우딧’, possible 첫 음절에 힘.', ex: [
    ['Would it be possible to see him gallop?', '그 말이 달리는 걸 볼 수 있을까요?'],
    ['Would it be possible to change my seat?', '자리를 바꿀 수 있을까요?'],
    ['Would it be possible to get a discount?', '할인을 받을 수 있을까요?'],
    ['Would it be possible to extend the deadline?', '마감을 연장할 수 있을까요?'],
    ['Would it be possible to talk to the trainer directly?', '조교사와 직접 이야기할 수 있을까요?'],
  ] },
  { g: 1, m: 'I\'d ap*pre*ciate_it_if you could', p: 'I\'d appreciate it if you could ~', ko: '~해 주시면 감사하겠습니다', tip: '메일·공식 부탁의 단골. appreciate‿it‿if를 이어 ‘어프리시에이리리프’.', ex: [
    ['I\'d appreciate it if you could reply by Friday.', '금요일까지 답장 주시면 감사하겠습니다.'],
    ['I\'d appreciate it if you could keep me updated.', '계속 소식 알려 주시면 감사하겠습니다.'],
    ['I\'d appreciate it if you could send the invoice.', '청구서를 보내 주시면 감사하겠습니다.'],
    ['I\'d appreciate it if you could check his legs.', '그 말 다리를 봐 주시면 감사하겠습니다.'],
    ['I\'d appreciate it if you could explain it again.', '다시 한번 설명해 주시면 감사하겠습니다.'],
  ] },
  { g: 1, m: 'Do_you *mind*_if_I', p: 'Do you mind if I ~?', ko: '제가 ~해도 될까요?', tip: '허락을 구할 때. 대답 ‘No’가 ‘괜찮아요’라는 뜻이에요. mind‿if‿I ‘마인디파이’.', ex: [
    ['Do you mind if I take a photo?', '사진 한 장 찍어도 될까요?'],
    ['Do you mind if I sit here?', '여기 앉아도 될까요?'],
    ['Do you mind if I ask a few questions?', '몇 가지 여쭤봐도 될까요?'],
    ['Do you mind if I record this meeting?', '이 회의를 녹음해도 될까요?'],
    ['Do you mind if I call you tomorrow?', '내일 전화드려도 될까요?'],
  ] },
  { g: 1, m: 'Is_it o*kay*_if_I', p: 'Is it okay if I ~?', ko: '~해도 괜찮을까요?', tip: '가볍게 허락을 구할 때. Is‿it‿okay‿if‿I 모두 이어 한 덩어리로.', ex: [
    ['Is it okay if I come a little late?', '조금 늦게 가도 괜찮을까요?'],
    ['Is it okay if I bring a colleague?', '동료를 데려가도 괜찮을까요?'],
    ['Is it okay if I use your phone?', '전화 좀 써도 괜찮을까요?'],
    ['Is it okay if I touch his legs?', '그 말 다리를 만져 봐도 괜찮을까요?'],
    ['Is it okay if I send it next week?', '다음 주에 보내도 괜찮을까요?'],
  ] },
  { g: 1, m: 'Would_you *like* me to', p: 'Would you like me to ~?', ko: '제가 ~해 드릴까요?', tip: '도움을 먼저 제안할 때. like me to는 ‘라익미터’로 빠르게.', ex: [
    ['Would you like me to send you the data?', '데이터를 보내 드릴까요?'],
    ['Would you like me to book a table?', '자리를 예약해 드릴까요?'],
    ['Would you like me to pick you up?', '데리러 갈까요?'],
    ['Would you like me to explain the results?', '결과를 설명해 드릴까요?'],
    ['Would you like me to call the vet?', '수의사를 불러 드릴까요?'],
  ] },
  // ── 2 의견 말하기 ──
  { g: 2, m: 'In my o*pin*ion,', p: 'In my opinion, ~', ko: '제 생각에는', tip: '자기 의견을 분명히 할 때. opinion은 둘째 ‘피’에 힘: 어‘피’니언.', ex: [
    ['In my opinion, he needs more time.', '제 생각에는 그 말은 시간이 더 필요해요.'],
    ['In my opinion, the price is too high.', '제 생각에는 가격이 너무 높아요.'],
    ['In my opinion, we should wait.', '제 생각에는 기다리는 게 좋겠어요.'],
    ['In my opinion, data is the key.', '제 생각에는 데이터가 핵심이에요.'],
    ['In my opinion, she\'s the best filly here.', '제 생각에는 여기서 그 암망아지가 최고예요.'],
  ] },
  { g: 2, m: 'I *feel* like', p: 'I feel like ~', ko: '~인 것 같아요', tip: '느낌으로 말할 때 아주 자주 써요. feel은 길게 ‘f이-얼’.', ex: [
    ['I feel like he\'s getting stronger.', '그 말이 점점 강해지는 것 같아요.'],
    ['I feel like we\'re missing something.', '우리가 뭔가 놓치고 있는 것 같아요.'],
    ['I feel like this is a good deal.', '좋은 거래인 것 같아요.'],
    ['I feel like I need a break.', '좀 쉬어야 할 것 같아요.'],
    ['I feel like my English is improving.', '제 영어가 늘고 있는 것 같아요.'],
  ] },
  { g: 2, m: 'It *seems* like', p: 'It seems like ~', ko: '~인 것 같네요', tip: '보이는 상황으로 짐작할 때. seems의 끝 s는 [z] ‘씸즈’.', ex: [
    ['It seems like he\'s tired today.', '오늘은 그 말이 피곤해 보이네요.'],
    ['It seems like everyone agrees.', '다들 동의하는 것 같네요.'],
    ['It seems like the market is slow this year.', '올해는 시장이 느린 것 같네요.'],
    ['It seems like it\'s going to rain.', '비가 올 것 같네요.'],
    ['It seems like there\'s a problem with the file.', '파일에 문제가 있는 것 같네요.'],
  ] },
  { g: 2, m: 'To be *hon*est,', p: 'To be honest, ~', ko: '솔직히 말하면', tip: '조금 불편한 말을 꺼낼 때. honest의 h는 소리 나지 않아요 ‘아니스트’.', ex: [
    ['To be honest, I don\'t like his walk.', '솔직히 그 말 걸음걸이가 마음에 안 들어요.'],
    ['To be honest, I forgot about it.', '솔직히 그걸 깜빡했어요.'],
    ['To be honest, it\'s over our budget.', '솔직히 예산을 넘어요.'],
    ['To be honest, I\'m a little nervous.', '솔직히 조금 긴장돼요.'],
    ['To be honest, I expected more.', '솔직히 더 기대했어요.'],
  ] },
  { g: 2, m: 'I *don\'t* *think*', p: 'I don\'t think ~', ko: '~가 아닌 것 같아요', tip: '영어는 부정을 앞에 둬요(I think it\'s not보다 자연스러움). don\'t의 t는 거의 안 들려요.', ex: [
    ['I don\'t think he\'s sound.', '그 말 다리 상태가 괜찮지 않은 것 같아요.'],
    ['I don\'t think that\'s a good idea.', '그건 좋은 생각이 아닌 것 같아요.'],
    ['I don\'t think we have enough time.', '시간이 충분하지 않은 것 같아요.'],
    ['I don\'t think she\'ll like the turf.', '그 말은 잔디를 좋아하지 않을 것 같아요.'],
    ['I don\'t think I can go this week.', '이번 주는 못 갈 것 같아요.'],
  ] },
  { g: 2, m: '*How* do_you *feel*_a*bout*', p: 'How do you feel about ~?', q: '↘', ko: '~에 대해 어떻게 생각하세요?', tip: '상대의 느낌·입장을 물을 때. feel‿about ‘f일러바웃’.', ex: [
    ['How do you feel about the new trainer?', '새 조교사 어떻게 생각하세요?'],
    ['How do you feel about working late?', '늦게까지 일하는 거 어떠세요?'],
    ['How do you feel about his chances?', '그 말의 승산을 어떻게 보세요?'],
    ['How do you feel about the results?', '결과에 대해 어떻게 생각하세요?'],
    ['How do you feel about Korean food?', '한국 음식 어떠세요?'],
  ] },
  { g: 2, m: 'The *thing*_is,', p: 'The thing is, ~', ko: '실은(문제는) ~예요', tip: '핵심 사정을 꺼낼 때. thing‿is ‘씽이즈’ 뒤에서 잠깐 쉬어요.', ex: [
    ['The thing is, we don\'t have enough data.', '실은 데이터가 충분하지 않아요.'],
    ['The thing is, he\'s never run on dirt.', '문제는 그 말이 모래 주로에서 뛴 적이 없다는 거예요.'],
    ['The thing is, I\'m busy that day.', '실은 그날 제가 바빠요.'],
    ['The thing is, the budget is fixed.', '문제는 예산이 정해져 있다는 거예요.'],
    ['The thing is, nobody told me.', '실은 아무도 저한테 말해 주지 않았어요.'],
  ] },
  // ── 3 걱정·문제 ──
  { g: 3, m: 'I\'m *wor*ried that', p: 'I\'m worried that ~', ko: '~할까 봐 걱정이에요', tip: '구체적인 일을 걱정할 때. worried ‘워리드’ — r을 말고 -ed는 [d].', ex: [
    ['I\'m worried that he\'s losing weight.', '그 말 체중이 줄고 있어서 걱정이에요.'],
    ['I\'m worried that we\'ll miss the deadline.', '마감을 놓칠까 봐 걱정이에요.'],
    ['I\'m worried that the track is too hard.', '주로가 너무 딱딱할까 봐 걱정이에요.'],
    ['I\'m worried that the price is too high.', '가격이 너무 높을까 봐 걱정이에요.'],
    ['I\'m worried that I\'ll forget his name.', '그분 이름을 잊어버릴까 봐 걱정이에요.'],
  ] },
  { g: 3, m: 'The *prob*lem_is', p: 'The problem is ~', ko: '문제는 ~예요', tip: '문제의 핵심을 짚을 때. problem 첫 ‘프라’에 힘, problem‿is ‘프라블러미즈’.', ex: [
    ['The problem is the cost.', '문제는 비용이에요.'],
    ['The problem is that he doesn\'t like the gate.', '문제는 그 말이 게이트를 싫어한다는 거예요.'],
    ['The problem is we don\'t have time.', '문제는 시간이 없다는 거예요.'],
    ['The problem is that the data is incomplete.', '문제는 데이터가 불완전하다는 거예요.'],
    ['The problem is my flight leaves at six.', '문제는 제 비행기가 6시에 떠난다는 거예요.'],
  ] },
  { g: 3, m: 'I\'m_a*fraid*', p: 'I\'m afraid ~', ko: '아쉽지만 ~예요', tip: '안 좋은 소식을 부드럽게 전할 때(무섭다는 뜻이 아님). I\'m‿afraid ‘아이머f레이드’.', ex: [
    ['I\'m afraid I can\'t make it.', '아쉽지만 못 갈 것 같아요.'],
    ['I\'m afraid he\'s not for sale.', '아쉽지만 그 말은 팔지 않아요.'],
    ['I\'m afraid we\'re out of time.', '아쉽지만 시간이 다 됐어요.'],
    ['I\'m afraid the results aren\'t good.', '아쉽지만 결과가 좋지 않아요.'],
    ['I\'m afraid I have some bad news.', '아쉽지만 안 좋은 소식이 있어요.'],
  ] },
  { g: 3, m: 'There\'s_a *chance*', p: 'There\'s a chance ~', ko: '~할 가능성이 있어요', tip: '가능성을 알릴 때. There\'s‿a ‘데어저’, chance의 a는 [æ] 크게.', ex: [
    ['There\'s a chance he\'ll be scratched.', '그 말이 출주 취소될 가능성이 있어요.'],
    ['There\'s a chance it\'ll rain this afternoon.', '오후에 비 올 가능성이 있어요.'],
    ['There\'s a chance we can get a better price.', '더 좋은 가격을 받을 가능성이 있어요.'],
    ['There\'s a chance I\'ll be late.', '제가 늦을 가능성이 있어요.'],
    ['There\'s a chance the meeting will be canceled.', '회의가 취소될 가능성이 있어요.'],
  ] },
  { g: 3, m: '*What*_if', p: 'What if ~?', q: '↘', ko: '~하면 어떡하죠? / ~하면 어때요?', tip: '걱정도 제안도 돼요. What‿if는 ‘와립’처럼 t가 부드러워요.', ex: [
    ['What if he doesn\'t break well?', '그 말이 출발을 잘 못하면 어떡하죠?'],
    ['What if we try a different jockey?', '다른 기수를 써 보면 어때요?'],
    ['What if the flight is delayed?', '비행기가 늦어지면 어떡하죠?'],
    ['What if we change the plan?', '계획을 바꾸면 어때요?'],
    ['What if nobody bids on her?', '아무도 그 말에 입찰하지 않으면 어떡하죠?'],
  ] },
  { g: 3, m: 'I\'m *hav*ing *trou*ble', p: 'I\'m having trouble ~ing', ko: '~하는 데 애를 먹고 있어요', tip: '어려움을 설명할 때. 뒤에 -ing. having의 v는 윗니로 아랫입술.', ex: [
    ['I\'m having trouble understanding his accent.', '그분 억양을 알아듣는 데 애를 먹고 있어요.'],
    ['I\'m having trouble opening the file.', '파일을 여는 데 애를 먹고 있어요.'],
    ['I\'m having trouble finding the barn.', '마방을 찾는 데 애를 먹고 있어요.'],
    ['I\'m having trouble sleeping these days.', '요즘 잠을 잘 못 자요.'],
    ['I\'m having trouble getting him to eat.', '그 말에게 먹이를 먹이는 데 애를 먹고 있어요.'],
  ] },
  { g: 3, m: 'It\'s *hard* to', p: 'It\'s hard to ~', ko: '~하기 어려워요', tip: '판단·설명이 어렵다고 할 때. hard의 r을 말고 to는 약하게 ‘터’.', ex: [
    ['It\'s hard to say right now.', '지금은 말하기 어려워요.'],
    ['It\'s hard to judge from a video.', '영상만 보고 판단하기는 어려워요.'],
    ['It\'s hard to find good help these days.', '요즘은 좋은 일손을 구하기 어려워요.'],
    ['It\'s hard to believe he\'s only two.', '그 말이 겨우 두 살이라니 믿기 어려워요.'],
    ['It\'s hard to explain in English.', '영어로 설명하기 어려워요.'],
  ] },
  { g: 3, m: 'I\'m *not* *com*fortable with', p: 'I\'m not comfortable with ~', ko: '~는 좀 내키지 않아요', tip: '정중하게 거리를 둘 때. comfortable은 3음절 ‘컴f터블’.', ex: [
    ['I\'m not comfortable with that price.', '그 가격은 좀 내키지 않아요.'],
    ['I\'m not comfortable with that idea.', '그 생각은 좀 내키지 않아요.'],
    ['I\'m not comfortable with the contract terms.', '계약 조건이 좀 불편해요.'],
    ['I\'m not comfortable with public speaking.', '사람들 앞에서 말하는 게 좀 불편해요.'],
    ['I\'m not comfortable with this plan yet.', '아직은 이 계획이 좀 내키지 않아요.'],
  ] },
  { g: 3, m: 'There\'s *some*thing *wrong* with', p: 'There\'s something wrong with ~', ko: '~에 뭔가 문제가 있어요', tip: '이상을 알릴 때. wrong의 w는 소리 나지 않고 r로 시작 ‘(우)롱’.', ex: [
    ['There\'s something wrong with his left foreleg.', '그 말 왼쪽 앞다리에 뭔가 문제가 있어요.'],
    ['There\'s something wrong with my phone.', '제 휴대폰에 뭔가 문제가 있어요.'],
    ['There\'s something wrong with the numbers.', '숫자에 뭔가 문제가 있어요.'],
    ['There\'s something wrong with the Wi-Fi.', '와이파이에 뭔가 문제가 있어요.'],
    ['There\'s something wrong with this invoice.', '이 청구서에 뭔가 문제가 있어요.'],
  ] },
  // ── 4 제안·선호·조언 ──
  { g: 4, m: 'I\'d pre*fer* to', p: 'I\'d prefer to ~', ko: '저는 ~하는 게 좋아요', tip: '선호를 공손하게. prefer는 둘째 ‘퍼r’에 힘.', ex: [
    ['I\'d prefer to meet in the morning.', '아침에 만나는 게 좋아요.'],
    ['I\'d prefer to pay by wire transfer.', '송금으로 지불하는 게 좋아요.'],
    ['I\'d prefer to keep him with this trainer.', '그 말을 이 조교사에게 두는 게 좋겠어요.'],
    ['I\'d prefer to see the X-rays first.', '엑스레이를 먼저 보는 게 좋겠어요.'],
    ['I\'d prefer to sit by the window.', '창가에 앉는 게 좋아요.'],
  ] },
  { g: 4, m: '*Why* *don\'t* we', p: 'Why don\'t we ~?', q: '↘', ko: '우리 ~하는 게 어때요?', tip: '함께 하자고 제안할 때(이유를 묻는 게 아님). don\'t we ‘돈위’.', ex: [
    ['Why don\'t we take a short break?', '잠깐 쉬는 게 어때요?'],
    ['Why don\'t we ask the vet?', '수의사한테 물어보는 게 어때요?'],
    ['Why don\'t we meet at the hotel?', '호텔에서 만나는 게 어때요?'],
    ['Why don\'t we look at the data first?', '데이터를 먼저 보는 게 어때요?'],
    ['Why don\'t we grab lunch together?', '같이 점심 먹는 게 어때요?'],
  ] },
  { g: 4, m: '*How*_a*bout*', p: 'How about ~ing?', ko: '~하는 건 어때요?', tip: '가볍게 제안할 때. 뒤에 -ing나 명사. How‿about ‘하워바웃’.', ex: [
    ['How about running him next month?', '다음 달에 뛰게 하는 건 어때요?'],
    ['How about meeting at three?', '3시에 만나는 건 어때요?'],
    ['How about trying a longer race?', '더 긴 경주를 해 보는 건 어때요?'],
    ['How about having dinner tonight?', '오늘 저녁 같이 먹는 건 어때요?'],
    ['How about sharing the costs?', '비용을 나누는 건 어때요?'],
  ] },
  { g: 4, m: '*May*be we *should*', p: 'Maybe we should ~', ko: '~하는 게 좋겠어요', tip: '부드럽게 제안할 때. should의 l은 소리 나지 않아요 ‘슈드’.', ex: [
    ['Maybe we should wait a little longer.', '조금 더 기다리는 게 좋겠어요.'],
    ['Maybe we should call him first.', '그분께 먼저 전화하는 게 좋겠어요.'],
    ['Maybe we should get a second opinion.', '다른 의견도 들어 보는 게 좋겠어요.'],
    ['Maybe we should give him a few days off.', '그 말을 며칠 쉬게 하는 게 좋겠어요.'],
    ['Maybe we should check the contract again.', '계약서를 다시 보는 게 좋겠어요.'],
  ] },
  { g: 4, m: 'It *might* be *bet*ter to', p: 'It might be better to ~', ko: '~하는 게 나을지도 몰라요', tip: '조심스럽게 대안을 말할 때. better의 t는 ‘ㄹ’처럼 ‘베러’.', ex: [
    ['It might be better to skip this race.', '이번 경주는 건너뛰는 게 나을지도 몰라요.'],
    ['It might be better to ask in writing.', '서면으로 묻는 게 나을지도 몰라요.'],
    ['It might be better to leave early.', '일찍 출발하는 게 나을지도 몰라요.'],
    ['It might be better to try a shorter distance.', '더 짧은 거리를 해 보는 게 나을지도 몰라요.'],
    ['It might be better to wait for the results.', '결과를 기다리는 게 나을지도 몰라요.'],
  ] },
  { g: 4, m: 'I sug*gest* we', p: 'I suggest we ~', ko: '~할 것을 제안합니다', tip: '회의에서 공식적으로 제안할 때. suggest는 둘째 ‘제스트’에 힘.', ex: [
    ['I suggest we start with the budget.', '예산부터 시작할 것을 제안합니다.'],
    ['I suggest we buy two fillies this year.', '올해는 암망아지 두 마리를 사는 걸 제안합니다.'],
    ['I suggest we meet again next week.', '다음 주에 다시 만나는 걸 제안합니다.'],
    ['I suggest we review the data together.', '데이터를 함께 검토하는 걸 제안합니다.'],
    ['I suggest we keep it simple.', '단순하게 가는 걸 제안합니다.'],
  ] },
  { g: 4, m: 'If_I were *you*, I\'d', p: 'If I were you, I\'d ~', ko: '제가 당신이라면 ~하겠어요', tip: '조언할 때. was가 아니라 were예요. you에 힘을 줘요.', ex: [
    ['If I were you, I\'d take the offer.', '저라면 그 제안을 받겠어요.'],
    ['If I were you, I\'d call the trainer.', '저라면 조교사에게 전화하겠어요.'],
    ['If I were you, I\'d wait until spring.', '저라면 봄까지 기다리겠어요.'],
    ['If I were you, I\'d get it checked.', '저라면 검사를 받아 보겠어요.'],
    ['If I were you, I\'d book early.', '저라면 일찍 예약하겠어요.'],
  ] },
  { g: 4, m: 'You *might* *want* to', p: 'You might want to ~', ko: '~하시는 게 좋을 거예요', tip: '명령 대신 부드러운 조언. want to는 ‘워너’.', ex: [
    ['You might want to bring a jacket.', '재킷을 챙기시는 게 좋을 거예요.'],
    ['You might want to check his feet.', '그 말 발굽을 확인해 보시는 게 좋을 거예요.'],
    ['You might want to read the contract carefully.', '계약서를 꼼꼼히 읽어 보시는 게 좋을 거예요.'],
    ['You might want to leave a little early.', '조금 일찍 출발하시는 게 좋을 거예요.'],
    ['You might want to talk to her first.', '그분과 먼저 이야기해 보시는 게 좋을 거예요.'],
  ] },
  { g: 4, m: 'It\'s *worth*', p: 'It\'s worth ~ing', ko: '~할 만해요', tip: '가치를 말할 때. worth의 끝 th [θ], ‘워r θ’ — 혀를 이 사이로.', ex: [
    ['It\'s worth trying.', '해 볼 만해요.'],
    ['It\'s worth waiting for.', '기다릴 만해요.'],
    ['It\'s worth looking at his pedigree.', '그 말 혈통은 볼 만해요.'],
    ['It\'s worth paying a little more.', '조금 더 낼 만해요.'],
    ['It\'s worth asking the breeder.', '생산자에게 물어볼 만해요.'],
  ] },
  // ── 5 확인·되묻기 ──
  { g: 5, m: '*Just* to *clar*ify,', p: 'Just to clarify, ~', ko: '확실히 하자면', tip: '오해를 막으려고 확인할 때. clarify는 첫 ‘클래’에 힘.', ex: [
    ['Just to clarify, the price includes the vet check?', '확실히 하자면, 가격에 수의 검사가 포함이죠?'],
    ['Just to clarify, we\'re meeting at ten.', '확실히 하자면, 10시에 만나는 거예요.'],
    ['Just to clarify, who pays for shipping?', '확실히 하자면, 운송비는 누가 내나요?'],
    ['Just to clarify, he hasn\'t raced yet.', '확실히 하자면, 그 말은 아직 경주한 적이 없어요.'],
    ['Just to clarify, the deadline is Friday.', '확실히 하자면, 마감은 금요일이에요.'],
  ] },
  { g: 5, m: 'Do_you *mean*', p: 'Do you mean ~?', ko: '~라는 뜻이에요?', tip: '상대 말을 확인할 때. mean을 길게, 끝을 올려요.', ex: [
    ['Do you mean next Friday?', '다음 주 금요일 말씀이세요?'],
    ['Do you mean the bay colt?', '갈색 수망아지 말씀이세요?'],
    ['Do you mean he needs surgery?', '수술이 필요하다는 뜻이에요?'],
    ['Do you mean the total cost?', '총비용 말씀이세요?'],
    ['Do you mean we should wait?', '기다려야 한다는 뜻이에요?'],
  ] },
  { g: 5, m: 'So *what*_you\'re *say*ing_is', p: 'So what you\'re saying is ~', ko: '그러니까 ~라는 말씀이죠', tip: '상대 말을 정리해 확인할 때. what‿you\'re ‘와츄어’로 이어요.', ex: [
    ['So what you\'re saying is he needs more time.', '그러니까 그 말은 시간이 더 필요하다는 말씀이죠.'],
    ['So what you\'re saying is the price is final.', '그러니까 그 가격이 최종이라는 말씀이죠.'],
    ['So what you\'re saying is we should wait.', '그러니까 기다려야 한다는 말씀이죠.'],
    ['So what you\'re saying is the X-rays are clean.', '그러니까 엑스레이는 깨끗하다는 말씀이죠.'],
    ['So what you\'re saying is it\'s not my fault.', '그러니까 제 잘못이 아니라는 말씀이죠.'],
  ] },
  { g: 5, m: 'Cor*rect* me_if_I\'m *wrong*, but', p: 'Correct me if I\'m wrong, but ~', ko: '제가 틀렸다면 말씀해 주세요, 그런데 ~', tip: '확신이 없는 사실을 공손하게 확인할 때. me‿if‿I\'m을 이어요.', ex: [
    ['Correct me if I\'m wrong, but isn\'t he a gelding?', '제가 틀렸으면 말씀해 주세요, 그 말 거세마 아닌가요?'],
    ['Correct me if I\'m wrong, but the meeting is tomorrow.', '제가 틀렸으면 말씀해 주세요, 회의는 내일이죠.'],
    ['Correct me if I\'m wrong, but you said ninety dollars.', '제가 틀렸으면 말씀해 주세요, 90달러라고 하셨죠.'],
    ['Correct me if I\'m wrong, but this was your idea.', '제가 틀렸으면 말씀해 주세요, 이건 당신 아이디어였죠.'],
    ['Correct me if I\'m wrong, but she won last time.', '제가 틀렸으면 말씀해 주세요, 지난번에 그 말이 이겼죠.'],
  ] },
  { g: 5, m: 'If_I under*stand* cor*rect*ly,', p: 'If I understand correctly, ~', ko: '제가 제대로 이해했다면', tip: '들은 내용을 정리할 때. understand 끝 ‘스탠’, correctly 둘째 ‘렉’에 힘.', ex: [
    ['If I understand correctly, he worked five furlongs.', '제가 제대로 이해했다면, 그 말은 5펄롱 조교했네요.'],
    ['If I understand correctly, you want to sell her.', '제가 제대로 이해했다면, 그 말을 파시려는 거죠.'],
    ['If I understand correctly, the fee is monthly.', '제가 제대로 이해했다면, 비용은 월 단위네요.'],
    ['If I understand correctly, we need two signatures.', '제가 제대로 이해했다면, 서명이 두 개 필요하네요.'],
    ['If I understand correctly, the flight was canceled.', '제가 제대로 이해했다면, 비행기가 취소됐네요.'],
  ] },
  { g: 5, m: 'Are_you *say*ing', p: 'Are you saying ~?', ko: '~라는 말씀이세요?', tip: '놀라움을 담아 되물을 때. saying에 힘, 끝을 올려요.', ex: [
    ['Are you saying he\'s not for sale?', '그 말을 안 판다는 말씀이세요?'],
    ['Are you saying we\'re too late?', '우리가 너무 늦었다는 말씀이세요?'],
    ['Are you saying the price went up?', '가격이 올랐다는 말씀이세요?'],
    ['Are you saying I need a visa?', '비자가 필요하다는 말씀이세요?'],
    ['Are you saying the test was positive?', '검사가 양성이었다는 말씀이세요?'],
  ] },
  { g: 5, m: 'Could_you ex*plain*', p: 'Could you explain ~?', ko: '~를 설명해 주시겠어요?', tip: '자세한 설명을 부탁할 때. explain은 둘째 ‘플레인’에 힘.', ex: [
    ['Could you explain how this works?', '이게 어떻게 되는 건지 설명해 주시겠어요?'],
    ['Could you explain the payment terms?', '지불 조건을 설명해 주시겠어요?'],
    ['Could you explain why he stopped?', '그 말이 왜 멈췄는지 설명해 주시겠어요?'],
    ['Could you explain this chart?', '이 차트를 설명해 주시겠어요?'],
    ['Could you explain it in simpler words?', '더 쉬운 말로 설명해 주시겠어요?'],
  ] },
  { g: 5, m: '*What* do_you *mean* by', p: 'What do you mean by ~?', q: '↘', ko: '~가 무슨 뜻이에요?', tip: '모르는 말을 짚어 물을 때. mean by ‘민바이’, 끝은 내려요.', ex: [
    ['What do you mean by that?', '그게 무슨 뜻이에요?'],
    ['What do you mean by sore?', '아프다는 게 어떤 뜻이에요?'],
    ['What do you mean by later?', '나중이라는 게 언제를 말씀하시는 거예요?'],
    ['What do you mean by a good price?', '좋은 가격이라는 게 어느 정도를 말씀하세요?'],
    ['What do you mean by not ready?', '준비가 안 됐다는 게 무슨 뜻이에요?'],
  ] },
  // ── 6 조건·가능성 ──
  { g: 6, m: 'As *long*_as', p: 'As long as ~', ko: '~하기만 하면', tip: '조건을 걸 때. long‿as ‘롱애즈’로 이어요.', ex: [
    ['As long as he stays sound, he\'ll run.', '다리 상태만 괜찮으면 뛸 거예요.'],
    ['As long as you\'re happy, I\'m happy.', '당신이 좋다면 저도 좋아요.'],
    ['As long as the price is right, we\'ll buy.', '가격만 맞으면 살 거예요.'],
    ['As long as we finish by Friday, it\'s fine.', '금요일까지만 끝내면 괜찮아요.'],
    ['As long as it doesn\'t rain, we\'ll go.', '비만 안 오면 갈 거예요.'],
  ] },
  { g: 6, m: 'Un*less*', p: 'Unless ~', ko: '~하지 않는 한', tip: 'if not의 뜻. 둘째 ‘레스’에 힘: 언‘레스’.', ex: [
    ['Unless something changes, he\'ll run Saturday.', '별일 없으면 토요일에 뛸 거예요.'],
    ['Unless you have questions, let\'s finish here.', '질문 없으시면 여기서 마치죠.'],
    ['Unless the price drops, we\'ll pass.', '가격이 내리지 않으면 넘길게요.'],
    ['Unless I hear from you, I\'ll call tomorrow.', '연락 없으시면 내일 전화할게요.'],
    ['Unless it\'s urgent, please email me.', '급하지 않으면 메일 주세요.'],
  ] },
  { g: 6, m: 'In *case*', p: 'In case ~', ko: '~할 경우에 대비해', tip: '만일을 대비할 때. case의 a는 ‘에이’, In case ‘인케이스’.', ex: [
    ['In case you need me, here\'s my number.', '필요하실 경우를 대비해 제 번호 드릴게요.'],
    ['In case it rains, bring an umbrella.', '비가 올지 모르니 우산 챙기세요.'],
    ['In case he gets nervous, keep him calm.', '그 말이 긴장할 수 있으니 진정시켜 주세요.'],
    ['In case the flight is late, I\'ll text you.', '비행기가 늦으면 문자 드릴게요.'],
    ['In case you forgot, the meeting is at two.', '혹시 잊으셨을까 봐, 회의는 2시예요.'],
  ] },
  { g: 6, m: 'There\'s *no* *way*', p: 'There\'s no way ~', ko: '~할 리가 없어요(절대 안 돼요)', tip: '강하게 부정할 때. no와 way 둘 다 세게.', ex: [
    ['There\'s no way he can run next week.', '그 말이 다음 주에 뛸 수는 절대 없어요.'],
    ['There\'s no way we can finish today.', '오늘 끝낼 수는 없어요.'],
    ['There\'s no way I\'m paying that much.', '그렇게 많이는 절대 못 내요.'],
    ['There\'s no way it\'s that expensive.', '그렇게 비쌀 리가 없어요.'],
    ['There\'s no way to know for sure.', '확실히 알 방법은 없어요.'],
  ] },
  { g: 6, m: 'It\'s *like*ly that', p: 'It\'s likely that ~', ko: '~할 가능성이 커요', tip: '근거 있는 예상을 말할 때. likely는 첫 ‘라익’에 힘.', ex: [
    ['It\'s likely that he\'ll go off as the favorite.', '그 말이 인기마가 될 가능성이 커요.'],
    ['It\'s likely that prices will rise.', '가격이 오를 가능성이 커요.'],
    ['It\'s likely that we\'ll need more time.', '시간이 더 필요할 가능성이 커요.'],
    ['It\'s likely that she\'ll prefer turf.', '그 말은 잔디를 좋아할 가능성이 커요.'],
    ['It\'s likely that the meeting will run late.', '회의가 늦게 끝날 가능성이 커요.'],
  ] },
  { g: 6, m: 'I *doubt*', p: 'I doubt ~', ko: '~일지 의문이에요', tip: '안 될 것 같다고 할 때. doubt의 b는 소리 나지 않아요 ‘다웃’.', ex: [
    ['I doubt he\'ll be ready by May.', '그 말이 5월까지 준비될지 의문이에요.'],
    ['I doubt that\'s true.', '그게 사실일지 의문이에요.'],
    ['I doubt we can get it cheaper.', '더 싸게 살 수 있을지 의문이에요.'],
    ['I doubt she\'ll come back.', '그분이 돌아올 것 같지 않아요.'],
    ['I doubt the weather will improve.', '날씨가 좋아질 것 같지 않아요.'],
  ] },
  { g: 6, m: '*Chan*ces_are', p: 'Chances are ~', ko: '아마 ~일 거예요', tip: '꽤 그럴 거라고 할 때. Chances‿are ‘챈시즈아r’.', ex: [
    ['Chances are he\'ll need a break.', '아마 그 말은 쉬어야 할 거예요.'],
    ['Chances are you\'ve heard of him.', '아마 그분 얘기 들어 보셨을 거예요.'],
    ['Chances are the price will go up.', '아마 가격이 오를 거예요.'],
    ['Chances are we\'ll be late.', '아마 우리 늦을 거예요.'],
    ['Chances are she\'ll win easily.', '아마 그 말이 쉽게 이길 거예요.'],
  ] },
  { g: 6, m: 'It\'s *up* to', p: 'It\'s up to ~', ko: '~에게 달렸어요', tip: '결정권이 누구에게 있는지 말할 때. up에 힘, to는 약하게.', ex: [
    ['It\'s up to you.', '당신이 결정하세요.'],
    ['It\'s up to the trainer.', '조교사가 결정할 일이에요.'],
    ['It\'s up to the owner to decide.', '결정은 마주에게 달렸어요.'],
    ['It\'s up to us now.', '이제 우리에게 달렸어요.'],
    ['It\'s up to the vet whether he runs.', '뛸지는 수의사에게 달렸어요.'],
  ] },
  { g: 6, m: 'No *mat*ter *what*', p: 'No matter what ~', ko: '무엇이(무슨 일이) ~하든', tip: '어떤 경우에도라는 뜻. matter의 t는 ‘ㄹ’처럼 ‘매러’.', ex: [
    ['No matter what happens, stay calm.', '무슨 일이 있어도 침착하세요.'],
    ['No matter what the price is, we want her.', '가격이 얼마든 그 말을 원해요.'],
    ['No matter what I do, he won\'t eat.', '제가 무엇을 해도 그 말이 안 먹어요.'],
    ['No matter what they say, I trust you.', '그들이 뭐라 하든 저는 당신을 믿어요.'],
    ['No matter what time it is, call me.', '몇 시든 전화 주세요.'],
  ] },
  // ── 7 계획·의도 ──
  { g: 7, m: 'I\'m *plan*ning to', p: 'I\'m planning to ~', ko: '~할 계획이에요', tip: '정해진 계획을 말할 때. planning의 a는 [æ] ‘플래닝’.', ex: [
    ['I\'m planning to visit the farm next month.', '다음 달에 목장을 방문할 계획이에요.'],
    ['I\'m planning to buy two yearlings.', '1세마 두 마리를 살 계획이에요.'],
    ['I\'m planning to retire her next year.', '내년에 그 말을 은퇴시킬 계획이에요.'],
    ['I\'m planning to take a few days off.', '며칠 쉴 계획이에요.'],
    ['I\'m planning to finish the report by Friday.', '금요일까지 보고서를 끝낼 계획이에요.'],
  ] },
  { g: 7, m: 'I\'m *think*ing_a*bout*', p: 'I\'m thinking about ~ing', ko: '~할까 생각 중이에요', tip: '아직 정하지 않은 생각. thinking‿about ‘씽킹어바웃’.', ex: [
    ['I\'m thinking about changing trainers.', '조교사를 바꿀까 생각 중이에요.'],
    ['I\'m thinking about selling the colt.', '그 수망아지를 팔까 생각 중이에요.'],
    ['I\'m thinking about learning Spanish.', '스페인어를 배울까 생각 중이에요.'],
    ['I\'m thinking about going to the sale.', '경매에 갈까 생각 중이에요.'],
    ['I\'m thinking about running him on dirt.', '그 말을 모래 주로에 뛰게 할까 생각 중이에요.'],
  ] },
  { g: 7, m: 'I\'m_a*bout* to', p: 'I\'m about to ~', ko: '막 ~하려던 참이에요', tip: '바로 직전을 말할 때. about to의 t는 겹쳐 한 번만 ‘어바우터’.', ex: [
    ['I\'m about to leave the office.', '막 사무실을 나가려던 참이에요.'],
    ['I\'m about to call the vet.', '막 수의사에게 전화하려던 참이에요.'],
    ['I\'m about to start the meeting.', '막 회의를 시작하려던 참이에요.'],
    ['I\'m about to board the plane.', '막 비행기에 타려던 참이에요.'],
    ['I\'m about to send you the file.', '막 파일을 보내려던 참이에요.'],
  ] },
  { g: 7, m: 'I\'ve de*cid*ed to', p: 'I\'ve decided to ~', ko: '~하기로 했어요', tip: '결정을 알릴 때. I\'ve의 v를 살리고, decided는 [ɪd] ‘디사이디드’.', ex: [
    ['I\'ve decided to keep him.', '그 말을 데리고 있기로 했어요.'],
    ['I\'ve decided to take the job.', '그 일을 맡기로 했어요.'],
    ['I\'ve decided to give him a rest.', '그 말을 쉬게 하기로 했어요.'],
    ['I\'ve decided to study English every day.', '매일 영어 공부를 하기로 했어요.'],
    ['I\'ve decided to accept your offer.', '제안을 받아들이기로 했어요.'],
  ] },
  { g: 7, m: 'I\'m *look*ing *for*ward to', p: 'I\'m looking forward to ~', ko: '~를 기대해요', tip: '뒤에 명사나 -ing가 와요(to 다음 동사원형 아님). forward 첫 ‘포r’에 힘.', ex: [
    ['I\'m looking forward to meeting you.', '만나기를 기대해요.'],
    ['I\'m looking forward to seeing him run.', '그 말이 뛰는 걸 보기를 기대해요.'],
    ['I\'m looking forward to working together.', '함께 일하기를 기대해요.'],
    ['I\'m looking forward to your reply.', '답장 기다리겠습니다.'],
    ['I\'m looking forward to the sale.', '경매가 기대돼요.'],
  ] },
  { g: 7, m: 'I\'m sup*posed* to', p: 'I\'m supposed to ~', ko: '~하기로 되어 있어요', tip: '약속·의무를 말할 때. supposed to는 d가 묻혀 ‘써포우스터’.', ex: [
    ['I\'m supposed to meet him at noon.', '정오에 그분을 만나기로 되어 있어요.'],
    ['I\'m supposed to send the report today.', '오늘 보고서를 보내기로 되어 있어요.'],
    ['I\'m supposed to check on him tonight.', '오늘 밤 그 말을 살펴보기로 되어 있어요.'],
    ['I\'m supposed to be there by eight.', '8시까지 거기 가기로 되어 있어요.'],
    ['I\'m supposed to call her back.', '그분께 다시 전화드리기로 되어 있어요.'],
  ] },
  { g: 7, m: 'I was *go*ing to', p: 'I was going to ~', ko: '~하려고 했는데', tip: '하려다 못 한 일을 말할 때. going to는 ‘거너’로 줄여요.', ex: [
    ['I was going to call you, but I got busy.', '전화하려고 했는데 바빴어요.'],
    ['I was going to ask the same thing.', '저도 같은 걸 물어보려고 했어요.'],
    ['I was going to buy her, but the price was too high.', '그 말을 사려고 했는데 가격이 너무 높았어요.'],
    ['I was going to email you today.', '오늘 메일 드리려고 했어요.'],
    ['I was going to suggest that too.', '저도 그걸 제안하려고 했어요.'],
  ] },
  { g: 7, m: 'I\'m *try*ing to', p: 'I\'m trying to ~', ko: '~하려고 하고 있어요', tip: '노력 중인 일을 말할 때. trying의 tr은 ‘츄’처럼 ‘츄라잉’.', ex: [
    ['I\'m trying to improve my English.', '영어 실력을 늘리려고 하고 있어요.'],
    ['I\'m trying to understand the data.', '데이터를 이해하려고 하고 있어요.'],
    ['I\'m trying to find a good trainer.', '좋은 조교사를 찾으려고 하고 있어요.'],
    ['I\'m trying to keep costs down.', '비용을 줄이려고 하고 있어요.'],
    ['I\'m trying to reach Mr. Brown.', '브라운 씨와 연락하려고 하고 있어요.'],
  ] },
  { g: 7, m: 'My *goal*_is to', p: 'My goal is to ~', ko: '제 목표는 ~하는 거예요', tip: '목표를 밝힐 때. goal‿is ‘고울리즈’로 이어요.', ex: [
    ['My goal is to win a stakes race.', '제 목표는 스테이크스 경주에서 우승하는 거예요.'],
    ['My goal is to speak English without fear.', '제 목표는 두려움 없이 영어로 말하는 거예요.'],
    ['My goal is to breed a champion.', '제 목표는 챔피언을 생산하는 거예요.'],
    ['My goal is to finish this by June.', '제 목표는 6월까지 이걸 끝내는 거예요.'],
    ['My goal is to build a strong team.', '제 목표는 강한 팀을 만드는 거예요.'],
  ] },
  { g: 7, m: 'The *plan*_is to', p: 'The plan is to ~', ko: '계획은 ~하는 거예요', tip: '정해진 계획을 설명할 때. plan‿is ‘플래니즈’.', ex: [
    ['The plan is to run him in April.', '계획은 4월에 그 말을 뛰게 하는 거예요.'],
    ['The plan is to leave at seven.', '계획은 7시에 떠나는 거예요.'],
    ['The plan is to ship her next week.', '계획은 다음 주에 그 말을 수송하는 거예요.'],
    ['The plan is to finish the analysis first.', '계획은 분석을 먼저 끝내는 거예요.'],
    ['The plan is to meet the breeders in person.', '계획은 생산자들을 직접 만나는 거예요.'],
  ] },
  // ── 8 경험·변화 ──
  { g: 8, m: 'Have_you *ev*er', p: 'Have you ever ~?', ko: '~해 본 적 있어요?', tip: '경험을 물을 때. 뒤에 과거분사. Have‿you ‘해뷰’, ever에서 올려요.', ex: [
    ['Have you ever been to Korea?', '한국에 가 본 적 있어요?'],
    ['Have you ever trained a horse like this?', '이런 말을 조교해 본 적 있어요?'],
    ['Have you ever tried kimchi?', '김치 먹어 본 적 있어요?'],
    ['Have you ever seen him race?', '그 말이 경주하는 거 본 적 있어요?'],
    ['Have you ever worked with this vet?', '이 수의사와 일해 본 적 있어요?'],
  ] },
  { g: 8, m: 'I\'ve *nev*er', p: 'I\'ve never ~', ko: '~해 본 적이 없어요', tip: '처음이라고 할 때. I\'ve의 v와 never의 v를 살려요.', ex: [
    ['I\'ve never seen a horse move like that.', '저렇게 움직이는 말은 본 적이 없어요.'],
    ['I\'ve never tried that before.', '그건 해 본 적이 없어요.'],
    ['I\'ve never heard of that farm.', '그 목장은 들어 본 적이 없어요.'],
    ['I\'ve never worked with data like this.', '이런 데이터로 일해 본 적이 없어요.'],
    ['I\'ve never had this problem before.', '전에는 이런 문제가 없었어요.'],
  ] },
  { g: 8, m: 'I *used* to', p: 'I used to ~', ko: '예전에는 ~했어요', tip: '지금은 아닌 예전 습관. used to는 ‘유스터’ — d가 소리 나지 않아요.', ex: [
    ['I used to ride horses.', '예전에는 말을 탔어요.'],
    ['I used to live near the track.', '예전에는 경마장 근처에 살았어요.'],
    ['I used to drink a lot of coffee.', '예전에는 커피를 많이 마셨어요.'],
    ['I used to work on weekends.', '예전에는 주말에도 일했어요.'],
    ['I used to be afraid of speaking English.', '예전에는 영어로 말하는 게 두려웠어요.'],
  ] },
  { g: 8, m: 'I\'m *used* to', p: 'I\'m used to ~', ko: '~에 익숙해요', tip: 'I used to(예전에)와 달리 ‘익숙하다’. 뒤에 명사나 -ing.', ex: [
    ['I\'m used to early mornings.', '이른 아침에 익숙해요.'],
    ['I\'m used to working with data.', '데이터로 일하는 데 익숙해요.'],
    ['I\'m used to long flights.', '긴 비행에 익숙해요.'],
    ['I\'m used to the noise.', '소음에 익숙해요.'],
    ['I\'m used to dealing with problems like this.', '이런 문제를 다루는 데 익숙해요.'],
  ] },
  { g: 8, m: 'I\'m *get*ting *used* to', p: 'I\'m getting used to ~', ko: '~에 익숙해지고 있어요', tip: '적응해 가는 중일 때. getting의 t는 ‘ㄹ’처럼 ‘게링’.', ex: [
    ['I\'m getting used to the time difference.', '시차에 익숙해지고 있어요.'],
    ['I\'m getting used to the new system.', '새 시스템에 익숙해지고 있어요.'],
    ['I\'m getting used to driving here.', '여기서 운전하는 데 익숙해지고 있어요.'],
    ['I\'m getting used to his style.', '그분 방식에 익숙해지고 있어요.'],
    ['I\'m getting used to speaking English at work.', '직장에서 영어로 말하는 데 익숙해지고 있어요.'],
  ] },
  { g: 8, m: 'It\'s been_a *while* since', p: 'It\'s been a while since ~', ko: '~한 지 꽤 됐네요', tip: '오랜만일 때. been‿a ‘비너’, while의 w.', ex: [
    ['It\'s been a while since we last met.', '마지막으로 만난 지 꽤 됐네요.'],
    ['It\'s been a while since he raced.', '그 말이 경주한 지 꽤 됐네요.'],
    ['It\'s been a while since I spoke English.', '영어로 말한 지 꽤 됐네요.'],
    ['It\'s been a while since our last call.', '지난번 통화한 지 꽤 됐네요.'],
    ['It\'s been a while since I visited the farm.', '목장에 가 본 지 꽤 됐네요.'],
  ] },
  { g: 8, m: 'It *takes*', p: 'It takes ~ (to ~)', ko: '(~하는 데) ~가 걸려요', tip: '시간·노력이 드는 것을 말할 때. takes의 끝 ks를 살려요.', ex: [
    ['It takes about an hour to get there.', '거기 가는 데 한 시간쯤 걸려요.'],
    ['It takes time to build trust.', '신뢰를 쌓는 데는 시간이 걸려요.'],
    ['It takes two weeks to get the results.', '결과가 나오는 데 2주 걸려요.'],
    ['It takes a lot of patience to train a young horse.', '어린 말을 조교하는 데는 인내가 많이 필요해요.'],
    ['It takes practice to speak naturally.', '자연스럽게 말하려면 연습이 필요해요.'],
  ] },
  { g: 8, m: 'It\'s the *first* *time*', p: 'It\'s the first time ~', ko: '~하는 건 처음이에요', tip: '처음 경험을 말할 때. first time은 t가 겹쳐 ‘퍼r스타임’.', ex: [
    ['It\'s the first time I\'ve seen him this relaxed.', '그 말이 이렇게 편안한 건 처음 봐요.'],
    ['It\'s the first time I\'ve been here.', '여기 온 건 처음이에요.'],
    ['It\'s the first time she\'s run on turf.', '그 말이 잔디에서 뛰는 건 처음이에요.'],
    ['It\'s the first time we\'ve worked together.', '우리가 함께 일하는 건 처음이네요.'],
    ['It\'s the first time I\'ve given a talk in English.', '영어로 발표하는 건 처음이에요.'],
  ] },
  { g: 8, m: 'I *can\'t* *wait* to', p: 'I can\'t wait to ~', ko: '빨리 ~하고 싶어요', tip: '기대와 설렘. can\'t의 a는 [æ] 크게 — can과 구별.', ex: [
    ['I can\'t wait to see him run.', '그 말이 뛰는 걸 빨리 보고 싶어요.'],
    ['I can\'t wait to meet you in person.', '빨리 직접 뵙고 싶어요.'],
    ['I can\'t wait to try the new system.', '새 시스템을 빨리 써 보고 싶어요.'],
    ['I can\'t wait to go home.', '빨리 집에 가고 싶어요.'],
    ['I can\'t wait to hear the results.', '결과를 빨리 듣고 싶어요.'],
  ] },
  { g: 8, m: 'I *did*n\'t ex*pect*', p: 'I didn\'t expect ~', ko: '~할 줄은 몰랐어요', tip: '예상 밖일 때. didn\'t ‘디든(ㅌ)’, expect 둘째 ‘펙’에 힘.', ex: [
    ['I didn\'t expect him to win.', '그 말이 이길 줄은 몰랐어요.'],
    ['I didn\'t expect so many people.', '사람이 이렇게 많을 줄은 몰랐어요.'],
    ['I didn\'t expect the price to be this high.', '가격이 이렇게 높을 줄은 몰랐어요.'],
    ['I didn\'t expect to see you here.', '여기서 뵐 줄은 몰랐어요.'],
    ['I didn\'t expect it to rain today.', '오늘 비가 올 줄은 몰랐어요.'],
  ] },
  // ── 9 이유·비교 ──
  { g: 9, m: '*That\'s* *why*', p: 'That\'s why ~', ko: '그래서 ~예요', tip: '결과를 이어 말할 때. why에 힘, 끝은 내려요.', ex: [
    ['That\'s why I called you.', '그래서 전화드렸어요.'],
    ['That\'s why he needs a rest.', '그래서 그 말은 쉬어야 해요.'],
    ['That\'s why the price is so high.', '그래서 가격이 그렇게 높아요.'],
    ['That\'s why we chose this farm.', '그래서 이 목장을 골랐어요.'],
    ['That\'s why I\'m learning English.', '그래서 영어를 배우고 있어요.'],
  ] },
  { g: 9, m: 'The *main* *rea*son_is', p: 'The main reason is ~', ko: '주된 이유는 ~예요', tip: '이유를 정리해 말할 때. reason‿is ‘리즈니즈’.', ex: [
    ['The main reason is his pedigree.', '주된 이유는 그 말의 혈통이에요.'],
    ['The main reason is the cost.', '주된 이유는 비용이에요.'],
    ['The main reason is that he\'s still growing.', '주된 이유는 그 말이 아직 자라고 있다는 거예요.'],
    ['The main reason is the weather.', '주된 이유는 날씨예요.'],
    ['The main reason is that we need more data.', '주된 이유는 데이터가 더 필요하다는 거예요.'],
  ] },
  { g: 9, m: '*That\'s* be*cause*', p: 'That\'s because ~', ko: '그건 ~ 때문이에요', tip: '앞 일의 이유를 댈 때. because는 둘째 ‘커즈’에 힘, s는 [z].', ex: [
    ['That\'s because he was sick last month.', '그건 그 말이 지난달에 아팠기 때문이에요.'],
    ['That\'s because the track was wet.', '그건 주로가 젖어 있었기 때문이에요.'],
    ['That\'s because I missed the bus.', '그건 제가 버스를 놓쳤기 때문이에요.'],
    ['That\'s because demand is high.', '그건 수요가 많기 때문이에요.'],
    ['That\'s because we changed the formula.', '그건 계산식을 바꿨기 때문이에요.'],
  ] },
  { g: 9, m: 'Com*pared* to', p: 'Compared to ~, ~', ko: '~에 비해', tip: '비교할 때. compared to는 d가 묻혀 ‘컴페어r터’.', ex: [
    ['Compared to last year, prices are higher.', '작년에 비해 가격이 높아요.'],
    ['Compared to his brother, he\'s much bigger.', '형제에 비해 그 말이 훨씬 커요.'],
    ['Compared to the city, it\'s very quiet here.', '도시에 비해 여기는 아주 조용해요.'],
    ['Compared to other fillies, she\'s calm.', '다른 암망아지에 비해 그 말은 차분해요.'],
    ['Compared to the first plan, this is cheaper.', '처음 계획에 비해 이게 더 싸요.'],
  ] },
  { g: 9, m: 'It\'s *not*_as', p: 'It\'s not as ~ as ~', ko: '~만큼 ~하지 않아요', tip: '비교해 덜하다고 할 때. not‿as ‘나래즈’로 이어요.', ex: [
    ['It\'s not as easy as it looks.', '보기만큼 쉽지 않아요.'],
    ['It\'s not as expensive as I thought.', '생각만큼 비싸지 않아요.'],
    ['It\'s not as crowded as last year.', '작년만큼 붐비지 않아요.'],
    ['It\'s not as bad as it sounds.', '들리는 것만큼 나쁘지 않아요.'],
    ['It\'s not as cold as yesterday.', '어제만큼 춥지 않아요.'],
  ] },
  { g: 9, m: 'The *more*', p: 'The more ~, the more ~', ko: '~할수록 더 ~해요', tip: '두 덩어리를 같은 리듬으로. 앞 덩어리 끝은 살짝 올리고 뒤는 내려요.', ex: [
    ['The more you practice, the easier it gets.', '연습할수록 쉬워져요.'],
    ['The more he runs, the stronger he gets.', '그 말은 뛸수록 강해져요.'],
    ['The more data we have, the better.', '데이터는 많을수록 좋아요.'],
    ['The more I think about it, the more I like it.', '생각할수록 마음에 들어요.'],
    ['The more you listen, the more you understand.', '들을수록 더 많이 이해해요.'],
  ] },
  { g: 9, m: '*Thanks* to', p: 'Thanks to ~, ~', ko: '~ 덕분에', tip: '좋은 결과의 원인을 말할 때. thanks의 th, 끝 ks를 살려요.', ex: [
    ['Thanks to you, everything went well.', '덕분에 모든 게 잘 됐어요.'],
    ['Thanks to the rain, the track is soft.', '비 덕분에 주로가 부드러워요.'],
    ['Thanks to his trainer, he\'s improved a lot.', '조교사 덕분에 그 말이 많이 좋아졌어요.'],
    ['Thanks to the new data, we found the problem.', '새 데이터 덕분에 문제를 찾았어요.'],
    ['Thanks to your help, I finished on time.', '도와주신 덕분에 제시간에 끝냈어요.'],
  ] },
  { g: 9, m: '*Due* to', p: 'Due to ~, ~', ko: '~ 때문에(공식)', tip: '공지·보고에서 원인을 말할 때. due는 ‘듀-’ 길게.', ex: [
    ['Due to the weather, the race was canceled.', '날씨 때문에 경주가 취소됐어요.'],
    ['Due to a minor injury, he\'ll miss the race.', '가벼운 부상 때문에 그 말은 경주에 못 나가요.'],
    ['Due to high demand, prices went up.', '수요가 많아서 가격이 올랐어요.'],
    ['Due to the delay, we\'ll start at three.', '지연 때문에 3시에 시작하겠습니다.'],
    ['Due to budget cuts, we bought fewer horses.', '예산 삭감 때문에 말을 덜 샀어요.'],
  ] },
  { g: 9, m: 'In*stead*_of', p: 'Instead of ~, ~', ko: '~하는 대신', tip: '대안을 말할 때. instead‿of ‘인스테더브’.', ex: [
    ['Instead of waiting, let\'s call them.', '기다리는 대신 전화해 봐요.'],
    ['Instead of buying a colt, we bought a filly.', '수망아지를 사는 대신 암망아지를 샀어요.'],
    ['Instead of meeting in person, let\'s do a video call.', '직접 만나는 대신 영상 통화로 해요.'],
    ['Instead of coffee, I\'ll have tea.', '커피 대신 차로 할게요.'],
    ['Instead of running him now, let\'s wait.', '지금 뛰게 하는 대신 기다려요.'],
  ] },
  { g: 9, m: 'On the *oth*er *hand*,', p: 'On the other hand, ~', ko: '반면에', tip: '반대쪽 면을 말할 때. other의 th [ð], hand에 힘.', ex: [
    ['On the other hand, the price is fair.', '반면에 가격은 적당해요.'],
    ['On the other hand, she\'s very sound.', '반면에 그 말은 아주 건강해요.'],
    ['On the other hand, we save time.', '반면에 시간을 아낄 수 있어요.'],
    ['On the other hand, the risk is higher.', '반면에 위험이 더 커요.'],
    ['On the other hand, he loves the turf.', '반면에 그 말은 잔디를 아주 좋아해요.'],
  ] },
  // ── 10 감정·인사 ──
  { g: 10, m: 'I\'m *glad*', p: 'I\'m glad ~', ko: '~해서 다행이에요(기뻐요)', tip: '기쁨·안도를 말할 때. glad의 a는 [æ] 크게.', ex: [
    ['I\'m glad you could make it.', '와 주셔서 기뻐요.'],
    ['I\'m glad he\'s feeling better.', '그 말이 나아져서 다행이에요.'],
    ['I\'m glad we talked.', '이야기 나눠서 다행이에요.'],
    ['I\'m glad the results were good.', '결과가 좋아서 다행이에요.'],
    ['I\'m glad you liked it.', '마음에 드셨다니 기뻐요.'],
  ] },
  { g: 10, m: 'I\'m *sor*ry to *hear*', p: 'I\'m sorry to hear ~', ko: '~라니 안타깝네요', tip: '안 좋은 소식에 공감할 때. sorry ‘사r리’, hear의 r.', ex: [
    ['I\'m sorry to hear about your loss.', '상심이 크시겠어요.'],
    ['I\'m sorry to hear he\'s injured.', '그 말이 다쳤다니 안타깝네요.'],
    ['I\'m sorry to hear that you were sick.', '아프셨다니 안타깝네요.'],
    ['I\'m sorry to hear the deal fell through.', '거래가 무산됐다니 안타깝네요.'],
    ['I\'m sorry to hear about the delay.', '지연됐다니 안타깝네요.'],
  ] },
  { g: 10, m: 'It\'s_a *shame*', p: 'It\'s a shame ~', ko: '~라니 아쉽네요', tip: '아쉬움을 말할 때(창피하다는 뜻 아님). shame의 sh는 입술을 둥글게.', ex: [
    ['It\'s a shame you can\'t come.', '못 오신다니 아쉽네요.'],
    ['It\'s a shame he got hurt.', '그 말이 다쳐서 아쉽네요.'],
    ['It\'s a shame the race was canceled.', '경주가 취소돼서 아쉽네요.'],
    ['It\'s a shame we missed the sale.', '경매를 놓쳐서 아쉽네요.'],
    ['It\'s a shame it rained all day.', '하루 종일 비가 와서 아쉽네요.'],
  ] },
  { g: 10, m: 'I *can\'t* be*lieve*', p: 'I can\'t believe ~', ko: '~라니 믿을 수가 없어요', tip: '놀라움을 말할 때. can\'t의 [æ]를 크게, believe 둘째 ‘리-’를 길게.', ex: [
    ['I can\'t believe he won by ten lengths.', '그 말이 10마신 차로 이겼다니 믿을 수가 없어요.'],
    ['I can\'t believe it\'s already December.', '벌써 12월이라니 믿기지 않아요.'],
    ['I can\'t believe how fast she is.', '그 말이 얼마나 빠른지 믿을 수가 없어요.'],
    ['I can\'t believe we finished on time.', '제시간에 끝냈다니 믿기지 않아요.'],
    ['I can\'t believe I forgot my passport.', '여권을 두고 오다니 믿을 수가 없어요.'],
  ] },
  { g: 10, m: 'I\'m im*pressed* with', p: 'I\'m impressed with ~', ko: '~가 인상적이에요', tip: '칭찬할 때. impressed는 둘째 ‘프레스트’에 힘, -ed는 [t].', ex: [
    ['I\'m impressed with his walk.', '그 말 걸음걸이가 인상적이에요.'],
    ['I\'m impressed with your English.', '영어 실력이 인상적이네요.'],
    ['I\'m impressed with the facilities.', '시설이 인상적이에요.'],
    ['I\'m impressed with how calm she is.', '그 말이 얼마나 차분한지 인상적이에요.'],
    ['I\'m impressed with your team\'s work.', '팀의 성과가 인상적이에요.'],
  ] },
  { g: 10, m: '*Thank*_you for', p: 'Thank you for ~', ko: '~해 주셔서 감사합니다', tip: '감사할 때 무엇에 고마운지 붙여요(-ing나 명사). Thank‿you ‘땡큐’가 아니라 th로.', ex: [
    ['Thank you for coming today.', '오늘 와 주셔서 감사합니다.'],
    ['Thank you for your quick reply.', '빠른 답장 감사합니다.'],
    ['Thank you for showing me around.', '안내해 주셔서 감사합니다.'],
    ['Thank you for taking care of him.', '그 말을 돌봐 주셔서 감사합니다.'],
    ['Thank you for the update.', '소식 알려 주셔서 감사합니다.'],
  ] },
  { g: 10, m: '*Sor*ry for', p: 'Sorry for ~', ko: '~해서 죄송해요', tip: '무엇에 대한 사과인지 붙여요. for는 약하게 ‘퍼’.', ex: [
    ['Sorry for the late reply.', '답장이 늦어 죄송해요.'],
    ['Sorry for the trouble.', '번거롭게 해서 죄송해요.'],
    ['Sorry for calling so early.', '이렇게 일찍 전화해서 죄송해요.'],
    ['Sorry for keeping you waiting.', '기다리게 해서 죄송해요.'],
    ['Sorry for the confusion.', '혼란을 드려 죄송해요.'],
  ] },
  { g: 10, m: 'I\'ll *let*_you *know*', p: 'I\'ll let you know ~', ko: '~를 알려 드릴게요', tip: '나중에 연락을 약속할 때. let‿you ‘레츄’로 이어요.', ex: [
    ['I\'ll let you know by tomorrow.', '내일까지 알려 드릴게요.'],
    ['I\'ll let you know when he arrives.', '그 말이 도착하면 알려 드릴게요.'],
    ['I\'ll let you know if anything changes.', '바뀌는 게 있으면 알려 드릴게요.'],
    ['I\'ll let you know the results.', '결과를 알려 드릴게요.'],
    ['I\'ll let you know as soon as possible.', '최대한 빨리 알려 드릴게요.'],
  ] },
  { g: 10, m: '*Feel* *free* to', p: 'Feel free to ~', ko: '편하게 ~하세요', tip: '부담 갖지 말라고 할 때. feel·free 둘 다 f, 길게.', ex: [
    ['Feel free to call me anytime.', '언제든 편하게 전화 주세요.'],
    ['Feel free to ask questions.', '편하게 질문하세요.'],
    ['Feel free to take a look.', '편하게 둘러보세요.'],
    ['Feel free to bring your family.', '가족과 함께 오셔도 돼요.'],
    ['Feel free to share this with your team.', '팀과 편하게 공유하세요.'],
  ] },
  { g: 10, m: '*Don\'t* *hes*itate to', p: 'Don\'t hesitate to ~', ko: '주저하지 말고 ~하세요', tip: '메일 끝인사로도 자주 써요. hesitate는 첫 ‘헤’에 힘: ‘헤’지테잇.', ex: [
    ['Don\'t hesitate to contact me.', '주저하지 말고 연락 주세요.'],
    ['Don\'t hesitate to ask for help.', '주저하지 말고 도움을 청하세요.'],
    ['Don\'t hesitate to tell me if something\'s wrong.', '문제가 있으면 주저하지 말고 말씀해 주세요.'],
    ['Don\'t hesitate to call the vet.', '주저하지 말고 수의사를 부르세요.'],
    ['Don\'t hesitate to give me feedback.', '주저하지 말고 의견 주세요.'],
  ] },
];
PATTERNS.forEach((p, i) => { p.id = 'p' + (i + 1); p.n = i + 1; });

// ── 패턴 찾기·소리 악보 ──
const PAT_BY_ID = new Map(PATTERNS.map(p => [p.id, p]));
const patOf = id => PAT_BY_ID.get(id) || null;
const PAT_AUTO_BOX = 3;   // 복습을 거듭 통과해 이 상자(7일 간격) 이상이면 ‘입에 붙은 패턴’
// 덩어리의 비교용 낱말(I'm → i am)
function patToks(pat) { const out = []; for (const w of parseMarkup(pat.m).words) out.push(...wordTokens(w.t)); return out; }
const tokEq = (a, b) => a === b || sameSound(a, b);
// 문장 앞에서 덩어리가 끝나는 낱말 수(화면 낱말 기준). 덩어리로 시작하지 않으면 0
function patPrefixLen(pat, en) {
  const exp = patToks(pat), words = String(en || '').trim().split(/\s+/).filter(Boolean);
  const got = [];
  for (let i = 0; i < words.length; i++) {
    got.push(...wordTokens(words[i]));
    if (got.length < exp.length) continue;
    return got.length === exp.length && exp.every((t, k) => tokEq(t, got[k])) ? i + 1 : 0;
  }
  return 0;
}
const WH_WORDS = new Set('who what where when why how which whose whom'.split(' '));
// 예문·내 문장 → 소리 악보: 덩어리 낱말은 덩어리 표기(강세·이어 말하기)대로 pat 표시, 뒷부분은 표기 없는 보통 낱말(n)
function patSent(pat, en) {
  const C = parseMarkup(pat.m), surf = String(en || '').trim().split(/\s+/).filter(Boolean);
  const k = patPrefixLen(pat, en), same = k === C.words.length;
  const key = t => t.toLowerCase().replace(/[^a-z0-9']/g, '');
  const words = surf.map((t, i) => {
    if (i < k) {
      const cw = same ? C.words[i] : null;
      let parts = cw && key(cw.t) === key(t) ? cw.parts.map(p => ({ s: p.s, st: p.st })) : [{ s: t, st: false }];
      // 덩어리 표기와 문장 글자가 조금 다르면(끝 쉼표·대소문자 등) 문장 글자를 따른다
      const joined = parts.map(p => p.s).join('');
      if (joined !== t) parts = t.startsWith(joined) ? [...parts, { s: t.slice(joined.length), st: false }] : [{ s: t, st: false }];
      return { t, parts, link: !!(cw && cw.link && i < k - 1), pause: !!(cw && cw.pause), arrow: '', pat: true };
    }
    return { t, parts: [{ s: t, st: false, n: true }], link: false, pause: false, arrow: '' };
  });
  const text = words.map(w => w.t).join(' '), q = /\?\s*$/.test(text);
  const last = words[words.length - 1];
  if (q && last) {
    const tail = words.slice(k).map(w => w.t.toLowerCase().replace(/[^a-z]/g, ''));
    last.arrow = pat.q || (tail[0] && WH_WORDS.has(tail[0]) ? '↘' : '↗');
  }
  return { words, text, end: last && last.arrow ? last.arrow : q ? '↗' : '↘', q, patN: k };
}
// 덩어리 뒤에 오는 말(예문에서 ‘이런 뒷부분’ 보기)
function patTail(pat, en) {
  const k = patPrefixLen(pat, en);
  return String(en || '').trim().split(/\s+/).slice(k).join(' ').replace(/[.!?]+$/, '');
}
// 내가 만든 문장 채점: 덩어리를 또렷하게 말했는지 + 뒤에 말을 붙였는지(두 낱말 이상)
function judgePattern(pat, alts) {
  const C = parseMarkup(pat.m), exp = patToks(pat);
  let best = null;
  for (const alt of (alts || []).slice(0, 5)) for (const g of normVariants(alt)) {
    for (let L = Math.max(1, exp.length - 1); L <= Math.min(g.length, exp.length + 2); L++) {
      const a = align(exp, g.slice(0, L)), sc = alignScore(a) - Math.abs(L - exp.length) * 0.001;
      if (!best || sc > best.sc + 1e-9) best = { sc, alt, g, L };
    }
  }
  if (!best) return { heard: '', chunk: null, score: 0, patOk: false, tailN: 0, ok: false, starts: false };
  const chunk = judge(C, [best.g.slice(0, best.L).join(' ')]);
  const tailN = best.g.length - best.L;
  const patOk = chunk.score >= 75 && !chunk.cats.length;
  return { heard: best.alt, chunk, score: chunk.score, patOk, tailN, ok: patOk && tailN >= 2, starts: chunk.score >= 50 };
}

// ── 하루 패턴 짜기·진도 ──
const patAuto = c => !!(c && (c.b || 0) >= PAT_AUTO_BOX);
function patProgress(pcards) {
  let started = 0, auto = 0;
  for (const p of PATTERNS) { const c = pcards && pcards[p.id]; if (c) { started++; if (patAuto(c)) auto++; } }
  return { started, auto, total: PATTERNS.length };
}
// 아직 시작하지 않은 패턴을 앞에서부터 n개
function nextNewPatterns(pcards, n = 3, skip = []) {
  const out = [];
  for (const p of PATTERNS) { if (out.length >= n) break; if (!(pcards && pcards[p.id]) && !skip.includes(p.id)) out.push(p.id); }
  return out;
}
// 오늘 복습할 패턴(기한 지난 것 먼저, 같은 날이면 낮은 상자 먼저)
function duePatterns(pcards, today, max = 9, skip = []) {
  return Object.keys(pcards || {})
    .filter(id => patOf(id) && pcards[id] && pcards[id].d <= today && !skip.includes(id))
    .sort((a, b) => pcards[a].d - pcards[b].d || pcards[a].b - pcards[b].b || patOf(a).n - patOf(b).n)
    .slice(0, Math.max(0, max));
}
// 패턴 하나: 소개 → 덩어리 익히기 → 바꿔 말하기 5문장 따라 하기 → 우리말 보고 패턴으로 말하기 5 → 내 문장 만들기
function patternSteps(pid, rnd = Math.random) {
  const pat = patOf(pid);
  if (!pat) return [];
  return [{ t: 'pi', p: pid }, { t: 'pc', p: pid }, { t: 'ps', p: pid }, ...shuffled(pat.ex.map((_, e) => e), rnd).map(e => ({ t: 'pk', p: pid, e })), { t: 'pm', p: pid }];
}
// 복습은 지난번과 다른 예문으로(우리말만 보고 어떤 패턴인지 떠올려 말하기)
function planPatterns(ids, { review = [], pcards = {}, rnd = Math.random } = {}) {
  const steps = [];
  for (const id of ids) steps.push(...patternSteps(id, rnd));
  review.forEach(id => { const c = pcards[id], pat = patOf(id); if (pat) steps.push({ t: 'pr', p: id, e: ((c && c.n) || 0) % pat.ex.length }); });
  steps.push({ t: 'done' });
  return steps;
}
