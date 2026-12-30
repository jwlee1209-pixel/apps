// ───────────────────────── 알아 두기: 근거와 출처(2026-12-30 에 확인) ─────────────────────────
// 진단·치료를 대신하는 글이 아니다. 숫자는 출처에 적힌 것만 쓴다
const FACTS = [
  { id: 'wc', t: '화장실 때문에 깨는 걸까, 숨 때문에 깨는 걸까', p: ['자다가 숨길이 막히면 심장이 당겨져 늘어나고, 소변을 늘리는 호르몬(ANP)이 더 나온다고 봐요. 그래서 무호흡이 있으면 밤에 화장실을 자주 가는 사람이 많아요.', '무호흡 환자 274명이 양압기를 쓴 뒤, 밤에 두 번 이상 화장실에 가는 사람이 73%에서 51.5%로 줄었어요. 전립선·방광·당뇨·먹는 약이 까닭일 수도 있어 진료 때 함께 말하는 것이 좋아요.'],
    src: [['Neurourol Urodyn 2020', 'https://cris.maastrichtuniversity.nl/en/publications/the-effect-of-continuous-positive-airway-pressure-on-nocturia-in-/'], ['PLoS One 2015', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4582090']] },
  { id: 'bed', t: '깼을 때 누워서 영상을 보면', p: ['불면을 다루는 행동 치료에서는 침대를 잠자는 데만 쓰라고 해요. 졸릴 때 눕고, 말똥말똥하면 나왔다가, 졸리면 다시 눕는 방법이에요. 미국수면의학회 지침이 권하는 것 가운데 하나예요.', '같은 지침은 커피 줄이기나 방 어둡게 하기 같은 잠 습관만으로 오래된 불면을 치료하지는 말라고 해요. 그래서 이 앱은 깼을 때 하는 일부터 바꿔요.'],
    src: [['미국수면의학회 지침 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7853203'], ['지침 풀이(AAFP)', 'https://www.aafp.org/pubs/afp/issues/2022/0100/p97.html']] },
  { id: 'sound', t: '소리를 틀고 자도 될까', p: ['잠들기 어려운 어른 1,007명을 모은 연구 13편에서, 잔잔한 음악은 스스로 느끼는 잠의 질을 좋게 했어요. 자다 깨는 수까지 줄이는지는 아직 몰라요.', '이야기나 낱말을 듣는 것은 연구가 더 적어요. 이 앱에서는 화면을 보지 않게 하려고 써요. 밤새 틀어 두지 않고 저절로 꺼지게 해 두었어요.'],
    src: [['코크란 리뷰 2022', 'https://www.cochrane.org/CD010459/SLEEP_music-for-insomnia-adults']] },
  { id: 'water', t: '저녁의 물', p: ['잠자기 두세 시간 전부터는 물과 과일, 국물을 줄이고 눕기 전에 화장실에 다녀오라고 해요. 하루에 마실 물은 낮에 드세요.', '심장이나 콩팥이 안 좋거나 물을 많이 마시라는 처방을 받았으면 의사의 말을 따르세요. 이뇨제를 저녁에 먹고 있으면 먹는 때를 바꿀 수 있는지 물어보세요.'],
    src: [['서울아산병원', 'https://news.amc.seoul.kr/news/con/detail.do?cntId=6541'], ['일산병원', 'https://www.nhimc.or.kr/ilsan_news/Hello_2024_Summer/section1_10.html']] },
  { id: 'alcohol', t: '술과 수면제', p: ['잠자기 전의 술과 안정제는 무호흡을 더 심하게 할 수 있어 피하라고 해요.', '수면제를 먹고 있거나 먹으려면 무호흡이 있다는 것을 의사에게 꼭 말하세요. 먹던 약을 스스로 끊지는 마세요.'],
    src: [['질병관리청 국가건강정보포털', 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6308']] },
  { id: 'side', t: '옆으로 누워 자기', p: ['바로 누우면 코골이와 무호흡이 심해지는 사람이 많아요. 옆으로 눕고 머리를 조금 높이면 도움이 되기도 하지만, 질병관리청은 효과가 제한적이라고 적었어요. 치료를 대신할 수는 없어요.'],
    src: [['질병관리청 국가건강정보포털', 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6308']] },
  { id: 'coffee', t: '커피는 언제까지', p: ['연구 24편을 모아 보니 커피 한 잔(카페인 107mg)도 잠자기 8.8시간 전에는 마셔야 잠이 줄지 않았어요. 카페인을 먹으면 잠이 평균 45분 짧아졌어요.'],
    src: [['Sleep Med Rev 2023', 'https://eprints.leedsbeckett.ac.uk/id/eprint/9625/1/TheEffectOfCaffeineOnSubsequentSleepASystematicReviewAndMetaanalysisPV-WEAKLEY.pdf']] },
  { id: 'limit', t: '누워 있는 시간 줄이기는 혼자 하지 마세요', p: ['불면 치료에는 누워 있는 시간을 일부러 줄이는 방법(수면 제한)도 있어요. 한동안 더 피곤하고 집중이 안 될 수 있어 위험한 일을 하는 사람은 피하라고 해요. 무호흡으로 이미 낮에 졸리다면 의사와 상의해서만 하세요. 이 앱은 그 방법을 시키지 않아요.'],
    src: [['지침 풀이(AAFP)', 'https://www.aafp.org/afp/2022/0100/p97']] },
];
const factOf = id => FACTS.find(f => f.id === id);
// 병원 화면에 쓰는 것
const NHIS = 'https://www.nhis.or.kr/nhis/policy/wbhada17600m01.do';
const PAPRULE = [['15 이상', '바로 해당'], ['10 이상', '불면증, 낮 졸음, 인지기능 감소, 기분장애 가운데 하나가 있을 때'], ['5 이상', '고혈압, 빈혈성 심장질환(협심증 등), 뇌졸중을 앓은 적, 산소포화도 85% 미만 가운데 하나가 있을 때']];
const HURRY = ['운전하다가 졸거나, 졸음 때문에 사고가 날 뻔했다', '숨이 막혀 놀라서 깨는 일이 잦다', '소변에 피가 섞이거나, 아프거나, 갑자기 양이 늘고 목이 자주 마르다', '다리가 붓고 누우면 숨이 차다'];
