// ───────────────────────── 발음 포인트(날마다 하나) + 한국어 화자가 자주 헷갈리는 소리 찾기 ─────────────────────────
// pairs: 두 낱말 중 들린 쪽 고르기 + 하나씩 말해 보기(최소 대립쌍)
// items: 듣고 따라 하기(표기는 문장과 같음). pitch: true 면 녹음해서 끝 억양을 본다
const FOCUS = {
  stress: { name: '강세', title: '강세 — 힘 줄 곳에만 힘 주기',
    what: '영어는 힘 준 음절(강세)을 길고 크고 높게, 나머지는 짧고 약하게 말해요. 우리말처럼 모든 음절을 똑같이 말하면 알아듣기 어려워요. 내용어(명사·동사·형용사·부사·의문사·not)는 세게, 기능어(to·a·the·you·are·of)는 약하게 말해요.',
    how: ['진하게 표시된 음절에서 손뼉을 치듯 길고 높게.', '약한 낱말은 입을 덜 벌리고 빨리 지나가요(to → 터, you → 여).', '낱말 안에서도 강세 자리를 지켜요: ho*tel*, *cam*era, to*mor*row.'],
    items: ['com*pu*ter', 'ho*tel*', '*cam*era', 'to*mor*row', 'mu*se*um', '*choc*olate', 'i*de*a', 'Ko*re*a'] },
  tyou: { name: 't·d + you', title: 't·d 뒤의 you — ‘츄’ ‘쥬’',
    what: 't로 끝나는 낱말 뒤에 you가 오면 ‘츄’, d 뒤면 ‘쥬’처럼 붙어요. meet you → 미츄, did you → 디쥬, would you → 우쥬, what you → 와츄.',
    how: ['낱말 사이를 띄지 말고 한 번에 이어요.', 'you는 힘을 빼고 짧게.'],
    items: ['Could_you *help*? ↗', 'Would_you *mind*? ↗', 'Did_you *eat*? ↗', 'Nice to *meet*_you.', '*What* do_you *need*? ↘', 'I *got*_you.'] },
  th: { name: 'th', title: 'th — 혀를 이 사이로',
    what: 'th는 우리말에 없는 소리예요. 혀끝을 윗니와 아랫니 사이에 살짝 내밀고 바람만 내면 [θ](think), 목을 울리면 [ð](this). ㅅ·ㄸ·ㄷ로 바꾸면 think가 sink, three가 tree로 들려요.',
    how: ['거울을 보며 혀끝이 살짝 보이게.', '바람이 혀와 윗니 사이로 새어 나가게 — 소리를 길게 늘여 연습해요.', '[ð]는 같은 자세에서 목을 울려요(this, that, they).'],
    pairs: [['think', 'sink'], ['three', 'tree'], ['thank', 'tank'], ['mouth', 'mouse'], ['they', 'day'], ['then', 'den']] },
  teen: { name: '13 vs 30', title: '13과 30 — -teen과 -ty',
    what: '13~19(-teen)는 뒤에 힘을 주고 ‘틴’을 길게, 30~90(-ty)은 앞에 힘을 주고 t를 부드럽게(미국식 ‘써리’) 말해요. 숫자를 잘못 들으면 시간·가격이 틀어져요.',
    how: ['thir*teen*: ‘써r틴-’ 뒤를 길게 끌어요.', '*thir*ty: ‘써r리’ 앞을 세게, 뒤는 짧게.', '헷갈리면 one-three(1·3)처럼 다시 말해 확인해요.'],
    pairs: [['thirteen', 'thirty'], ['fourteen', 'forty'], ['fifteen', 'fifty'], ['sixteen', 'sixty'], ['seventeen', 'seventy'], ['eighteen', 'eighty'], ['nineteen', 'ninety']] },
  rl: { name: 'r / l', title: 'r과 l',
    what: 'r은 혀끝을 어디에도 대지 않고 뒤로 살짝 말며 입술을 오므려요. l은 혀끝을 윗니 뒤 잇몸에 꼭 붙여요. 우리말 ‘ㄹ’ 하나로 두 소리를 내면 right와 light가 구별되지 않아요.',
    how: ['r: ‘(우)라잇’처럼 입술을 살짝 오므리고 시작해요.', 'l: 혀끝을 붙인 채 ‘(을)라잇’처럼 소리를 내고 떼요.', '끝의 r(car·here)도 혀를 만 채로 끝내요.'],
    pairs: [['right', 'light'], ['rice', 'lice'], ['road', 'load'], ['pray', 'play'], ['grass', 'glass'], ['correct', 'collect'], ['arrive', 'alive'], ['wrong', 'long']] },
  fp: { name: 'f / p', title: 'f와 p',
    what: 'f는 윗니를 아랫입술에 가볍게 대고 바람을 내보내는 소리예요. 우리말 ‘ㅍ’는 두 입술을 터뜨리는 p에 가까워서 coffee가 copy처럼 들려요.',
    how: ['윗니로 아랫입술 안쪽을 살짝 누르고 “f-” 바람을 길게.', 'p는 두 입술을 붙였다 터뜨려요.', 'f 다음 모음으로 부드럽게 이어요(fine, fast).'],
    pairs: [['coffee', 'copy'], ['fan', 'pan'], ['fork', 'pork'], ['fine', 'pine'], ['fast', 'past'], ['full', 'pull'], ['fair', 'pair']] },
  vb: { name: 'v / b', title: 'v와 b',
    what: 'v는 f와 같은 입 모양(윗니 + 아랫입술)에 목을 울리는 소리예요. 두 입술을 붙이면 b가 돼서 very가 berry처럼 들려요.',
    how: ['윗니를 아랫입술에 대고 “v-” 하며 입술이 간지럽게 떨리게.', 'b는 두 입술을 붙였다 떼요.'],
    pairs: [['very', 'berry'], ['vest', 'best'], ['vote', 'boat'], ['van', 'ban'], ['vet', 'bet'], ['curve', 'curb']] },
  final: { name: '끝 자음', title: '끝 자음 — ‘으’를 붙이지 않기',
    what: '끝 자음 뒤에 ‘으’를 붙이면(desk → 데스크) 음절이 늘어나요. 반대로 끝 자음을 삼키면 bag과 back, need와 neat가 구별되지 않아요. 울리는 끝소리(g·d·b·z) 앞 모음은 조금 길게, 안 울리는 끝소리(k·t·p·s) 앞은 짧게 말해요.',
    how: ['끝 자음에서 입 모양만 만들고 ‘으’ 소리는 내지 않아요.', 'bag: ‘배-ㄱ’ 모음을 길게, back: ‘백’ 짧게 끊어요.', '복수 -s, 과거 -ed 끝소리도 살려요.'],
    pairs: [['bag', 'back'], ['need', 'neat'], ['card', 'cart'], ['prize', 'price'], ['leave', 'leaf'], ['eyes', 'ice']] },
  qint: { name: '질문 억양', title: '질문 억양 — 올릴까 내릴까', pitch: true,
    what: 'Yes/No로 답하는 질문은 끝을 올리고(↗), what·where·how 같은 의문사 질문은 끝을 내려요(↘). 평서문도 끝을 내려요. 억양이 평평하면 질문인지 말인지 알기 어려워요.',
    how: ['↗: 마지막 강세 음절부터 목소리를 쭉 끌어올려요.', '↘: 의문사와 마지막 강세에 힘을 주고 끝을 툭 떨어뜨려요.', '녹음해서 끝 억양이 화살표대로 가는지 확인해 보세요.'],
    items: ['Are_you *free*? ↗', '*Where* are_you? ↘', 'Can_I *help*_you? ↗', '*What* *time*_is_it? ↘', 'Is_it *far*? ↗', '*How* *much*_is_it? ↘'] },
  ae: { name: '애 / 에', title: '[æ]와 [e] — bad와 bed',
    what: '[æ]는 턱을 크게 내리고 입꼬리를 옆으로 벌려 ‘애’를 길게 내는 소리, [e]는 입을 덜 벌린 ‘에’예요. 둘 다 ‘애/에’로 말하면 bad와 bed, man과 men이 같아져요.',
    how: ['[æ]: 손가락 두 개가 들어갈 만큼 입을 벌려요.', '[e]: 손가락 하나 정도로 덜 벌려요.'],
    pairs: [['bad', 'bed'], ['man', 'men'], ['sad', 'said'], ['pan', 'pen'], ['bat', 'bet'], ['had', 'head']] },
  ii: { name: '이: / 이', title: '긴 이[iː]와 짧은 이[ɪ]',
    what: 'feel·seat·leave의 [iː]는 입꼬리를 당겨 길게, fill·sit·live의 [ɪ]는 힘을 빼고 ‘이’와 ‘에’ 사이로 짧게 내요. 길이와 입 모양이 함께 달라요.',
    how: ['[iː]: 웃는 입으로 ‘이-’ 길게.', '[ɪ]: 입에 힘을 빼고 짧게, ‘으이’에 가까운 느낌.'],
    pairs: [['sheep', 'ship'], ['leave', 'live'], ['feel', 'fill'], ['seat', 'sit'], ['heat', 'hit'], ['eat', 'it']] },
  reduce: { name: '줄여 말하기', title: '줄여 말하기 — gonna, wanna',
    what: '원어민은 자주 쓰는 말을 줄여 말해요: going to → gonna(거너), want to → wanna(워너), have to → hafta(해프터), got to → gotta(가러), kind of → kinda(카인더), let me → lemme(레미). 알아듣고 따라 할 수 있어야 해요.',
    how: ['쓸 때는 원래대로, 말할 때만 줄여요.', '줄인 부분은 힘을 빼고 빨리.'],
    items: ['I\'m *go*ing to *go*.', 'I *want*_to *eat*.', 'I *have*_to *work*.', 'I\'ve *got*_to *go*.', 'It\'s *kind*_of *hot*.', '*Let* me *try*.'] },
  flap: { name: '부드러운 t', title: '모음 사이 t — 부드러운 ‘ㄹ’',
    what: '미국 영어에서 모음 사이의 t(와 d)는 혀끝으로 잇몸을 살짝 튕기는 ‘ㄹ’ 같은 소리가 돼요: water → 워러, better → 베러, get it → 게릿.',
    how: ['혀끝을 윗잇몸에 아주 짧게 한 번 튕겨요.', '낱말 사이에서도 일어나요: what about → 와러바웃.'],
    items: ['*wa*ter', '*bet*ter', '*cit*y', '*get*_it', 'a *lot*_of', 'what_a*bout*'] },
  contr: { name: '줄임말', title: '줄임말 — I\'m, can\'t, won\'t',
    what: '대화에서는 I am → I\'m, do not → don\'t처럼 줄여 말해요. can은 약하게 ‘큰’, can\'t는 [æ]를 크고 길게 ‘캐앤(ㅌ)’ — 이 차이로 긍정·부정이 갈려요. won\'t(워운트)와 want(원트)도 구별해요.',
    how: ['줄임말은 한 음절처럼 짧게.', 'can\'t의 t는 터뜨리지 않아도 모음을 길고 세게.'],
    pairs: [['can', 'can\'t'], ['won\'t', 'want']],
    items: ['I\'m *fine*.', '*Don\'t* *wor*ry.', 'I *can* *come*.', 'I *can\'t* *come*.'] },
  wstress: { name: '낱말 강세', title: '낱말 강세 — 긴 낱말의 힘 자리',
    what: '긴 낱말은 강세 자리가 정해져 있어요. 자리를 틀리면 아는 낱말도 못 알아들어요: *in*dustry, de*vel*opment, ex*pe*rience. -tion·-ic으로 끝나면 바로 앞 음절에 강세가 와요(infor*ma*tion, eco*nom*ic).',
    how: ['강세 음절은 길고 높게, 나머지 모음은 ‘어’처럼 약하게.', '-tion·-sion·-ic 앞 음절이 강세예요.'],
    items: ['*in*dustry', 'de*vel*opment', 'ex*pe*rience', 're*spon*sible', 'infor*ma*tion', 'eco*nom*ic', '*man*ager', 'tech*nol*ogy'] },
  chunk: { name: '끊어 말하기', title: '끊어 말하기 — 의미 덩어리', pitch: true,
    what: '영어는 의미 덩어리(주어 / 동사구 / 전치사구)마다 살짝 쉬고, 덩어리 안은 한 호흡으로 이어 말해요. 낱말마다 끊으면 로봇처럼 들려요.',
    how: ['| 표시에서만 쉬어요.', '덩어리 끝은 살짝 올려 ‘아직 안 끝났다’를 알려요.'],
    items: ['The *main* *goal* | is to *fin*ish the re*port*.', 'As_I *said* | in my *e*mail, | the *dead*line_is *Fri*day.', 'I\'ll *send*_it | *af*ter the *meet*ing.'] },
  soft: { name: '부드러운 억양', title: '부드럽게 반대하기', pitch: true,
    what: '반대 의견을 말할 때 끝을 내렸다 살짝 올리면(↘↗) “하지만…” 하는 여지가 생겨 부드럽게 들려요. 단정하게 뚝 떨어뜨리면 강하게 들려요. Maybe, I think, I\'m not sure 같은 완충 표현을 앞에 두면 더 공손해요.',
    how: ['I see what you *mean* ↘↗ — mean에서 내렸다 올리기.', '완충 표현은 천천히, 부드럽게.'],
    items: ['I *see* your *point*.', '*May*be.', 'I\'m *not* *sure*.', 'That *might* *work*.'] },
  link: { name: '이어 말하기', title: '자음 + 모음 잇기',
    what: '앞 낱말이 자음으로 끝나고 뒤 낱말이 모음으로 시작하면 하나로 붙여요: check it out → 체키라웃, an apple → 어내플, turn it off → 터니러프.',
    how: ['끝 자음을 다음 낱말의 첫소리로 옮긴다고 생각해요.', '‿ 표시는 한 낱말처럼 이어요.'],
    items: ['*check*_it_*out*', 'an_*ap*ple', '*turn*_it_*off*', '*pick*_it_*up*', '*come*_on_*in*', '*hold*_*on*'] },
  ord: { name: '날짜·서수', title: '날짜·서수 — fifth, twelfth',
    what: '날짜는 서수로 말해요: May fifth, the twelfth. -th는 혀를 이 사이로, 자음이 몰린 fifth[fɪfθ]·twelfth[twelfθ]·sixth[sɪksθ]는 천천히 하나씩 소리 내요.',
    how: ['fifth: f → th 차례로, 중간에 ‘으’ 없이.', 'first·third는 r을 말고 끝 st·d까지.'],
    pairs: [['three', 'third'], ['five', 'fifth'], ['twelve', 'twelfth'], ['six', 'sixth']],
    items: ['*May* *fifth*', 'the *twelfth*', 'the *twen*ty-*first*', '*June* *thir*tieth'] },
  ed: { name: '-ed', title: '-ed 끝소리 세 가지',
    what: '과거형 -ed는 세 가지로 소리 나요: 안 울리는 소리 뒤 [t](worked 웍트, asked 애스크트), 울리는 소리 뒤 [d](called 콜드, played), t·d 뒤 [ɪd](wanted 워니드, needed 니디드). ‘드’를 크게 붙이지 마세요.',
    how: ['[t]·[d]는 음절을 늘리지 않고 끝에 살짝 붙여요.', '[ɪd]만 음절이 하나 늘어요.'],
    items: ['*worked*', '*asked*', '*called*', '*played*', '*want*ed', '*need*ed', '*fin*ished', 'at*tached*'] },
  contrast: { name: '대조 강세', title: '대조 강세 — 다른 점에 힘',
    what: '새로운 정보나 대조되는 낱말에 가장 센 강세를 줘요: I said *Tues*day, not *Thurs*day. 같은 문장도 강세 자리에 따라 뜻이 달라져요.',
    how: ['대조되는 두 낱말을 다른 낱말보다 확 세게.', '나머지는 평소보다 더 약하게.'],
    items: ['I said *Tues*day, | not *Thurs*day.', '*Sales* went *up*, | not *down*.', 'It\'s *not* *my* i*de*a, | it\'s *hers*.'] },
  schwa: { name: '약모음 [ə]', title: '약모음 [ə] — 힘 빠진 ‘어’',
    what: '강세 없는 모음은 대부분 짧고 흐린 [ə](어)로 바뀌어요: about(어바웃), today(터데이), banana(버내너). a·the·of·to·for도 [ə]로 약하게. 모든 모음을 또박또박 말하면 리듬이 깨져요.',
    how: ['[ə]는 입을 거의 벌리지 않고 아주 짧게.', '강세 모음과의 길이 차이를 크게.'],
    items: ['a*bout*', 'to*day*', 'ba*na*na', '*prob*lem', 'sup*port*', 'po*lice*', '*Can*ada', 'a *cup*_of *tea*'] },
  hdrop: { name: 'h 약화', title: 'h 약화 — tell him → 텔림',
    what: 'him·her·his·he 같은 대명사는 문장 안에서 h가 약해지거나 사라져 앞 낱말에 붙어요: tell him → 텔림, give her → 기버, is he → 이지.',
    how: ['h를 빼고 앞 자음과 이어요.', '문장 처음이나 강조할 때는 h를 살려요.'],
    items: ['*tell*_him', '*give*_her', '*ask*_him', '*What\'s*_his *name*? ↘', 'Did_he *call*? ↗', 'Is_he *here*? ↗'] },
  shs: { name: 'sh / s', title: 'sh와 s',
    what: '우리말 ‘시’는 sh에 가까워서 see가 she처럼 들릴 수 있어요. s는 입꼬리를 옆으로 당겨 이 사이로 바람을 내고, sh는 입술을 둥글게 내밀어요.',
    how: ['s: 웃는 입 모양으로 “스-”.', 'sh: 입술을 쭉 내밀고 “쉬-”.', 'see·seat·sit은 s로 시작해요 — ‘씨’보다 ‘쓰이’에 가깝게.'],
    pairs: [['see', 'she'], ['sip', 'ship'], ['sore', 'shore'], ['sell', 'shell'], ['save', 'shave'], ['sock', 'shock']] },
  w: { name: 'w · work', title: 'w와 [ɜːr] — work와 walk',
    what: 'w는 입술을 둥글게 쭉 내밀었다가 펴며 내요(would, woman, week). work·word·world의 [ɜːr]는 혀를 말아 ‘워r’, walk·ward의 [ɔː]는 입을 둥글게 벌린 ‘워-’예요. work를 walk처럼 말하는 실수가 흔해요.',
    how: ['w: “우” 입에서 시작해 다음 모음으로 미끄러지듯.', '[ɜːr]: 입을 작게 벌리고 혀를 뒤로 말아요.'],
    pairs: [['work', 'walk'], ['word', 'ward'], ['worm', 'warm'], ['bird', 'board'], ['hurt', 'heart'], ['shirt', 'short']] },
  nt: { name: 'nt', title: 'nt의 t — twenty → 트웨니',
    what: '미국 영어에서 n 다음 t는 자주 사라져요: twenty → 트웨니, internet → 이너넷, interview → 이너뷰, wanted → 워니드. 너무 또박또박 t를 넣으면 오히려 어색해요.',
    how: ['n에서 혀를 떼지 말고 바로 다음 모음으로.', '공식 발표에서는 t를 살려도 괜찮아요.'],
    items: ['*twen*ty', '*nine*ty', '*in*ternet', '*in*terview', '*cen*ter', '*want*ed', '*plen*ty', 'inter*na*tional'] },
  z: { name: 'z 소리', title: 'z — 벌처럼 울리기',
    what: 'z는 s와 같은 입 모양에 목을 울려요(윙-). 우리말 ‘ㅈ’로 말하면 zero·busy가 다른 소리가 돼요. usually·pleasure의 [ʒ]도 ‘쥐’가 아니라 혀를 떼고 울려요.',
    how: ['“스-” 하다가 목을 울려 “즈-”로.', 'lose·rise·raise의 끝도 [z].'],
    pairs: [['lose', 'loose'], ['rise', 'rice'], ['raise', 'race'], ['peas', 'peace']],
    items: ['*ze*ro', '*bus*y', '*mu*sic', 'be*cause*', '*u*sually', '*plea*sure'] },
  listint: { name: '나열·선택 억양', title: '나열·선택 억양', pitch: true,
    what: '여러 개를 나열할 때는 앞은 올리고(↗) 마지막만 내려요(↘). 둘 중 고르는 질문도 앞은 올리고 마지막은 내려요: Tea ↗ or coffee ↘?',
    how: ['나열 항목 사이는 살짝 쉬어요.', '마지막 항목에서 끝을 확실히 떨어뜨려요.'],
    items: ['*Tea*, ↗ | or *cof*fee? ↘', '*Red*, ↗ | *white*, ↗ | and *blue*. ↘', '*Cash*, ↗ | or *card*? ↘', '*Mon*day, ↗ | *Tues*day, ↗ | or *Wednes*day? ↘'] },
  tag: { name: '꼬리 질문', title: '꼬리 질문 억양', pitch: true,
    what: '꼬리 질문(isn\'t it?, didn\'t you?)은 동의를 구할 때는 끝을 내리고(↘), 정말 몰라서 물을 때는 올려요(↗).',
    how: ['확인·맞장구: It\'s nice, isn\'t it? ↘', '진짜 질문: You\'re coming, aren\'t you? ↗'],
    items: ['It\'s *nice*, | *is*n\'t_it? ↘', 'You\'re *com*ing, | *are*n\'t you? ↗', 'That was *fun*, | *was*n\'t_it? ↘', 'You *got*_it, | *did*n\'t you? ↗'] },
  rhythm: { name: '긴 문장 리듬', title: '긴 문장 리듬 — 모두 모아서', pitch: true,
    what: '긴 문장도 지금까지 배운 것을 모으면 돼요: 의미 덩어리로 끊고(|), 강세는 세게, 기능어는 약하게, 자음+모음은 잇고(‿), 끝 억양을 분명히.',
    how: ['먼저 덩어리별로 따라 하고, 다음에 이어서 한 번에.', '녹음해서 끊기는 곳과 끝 억양을 확인해요.'],
    items: ['If you have_any *ques*tions, | *feel* *free* to *call* me.', 'I\'m *look*ing *for*ward | to *see*ing you *soon*.', 'Let me *get* *back* to you | by the *end*_of the *day*.'] },
};
const FOCUS_IDS = Object.keys(FOCUS);

// ── 틀린 낱말 → 원인 짐작(한국어 화자에게 흔한 것) ──
const CAT = {
  teen: { name: '-teen / -ty', focus: 'teen', tip: '13~19(-teen)는 뒤 ‘틴’에 힘을 주고 길게, 30~90(-ty)은 앞에 힘을 주고 t를 약하게(‘써리’).' },
  ed: { name: '-ed 끝소리', focus: 'ed', tip: '과거형 -ed를 살려요: worked [t] ‘웍트’, called [d] ‘콜드’, wanted [ɪd] ‘워니드’.' },
  s: { name: '-s 끝소리', focus: 'final', tip: '끝의 -s를 살려요: thanks·minutes·days — 짧게 ‘스’나 ‘즈’로 붙여요.' },
  er: { name: 'work / walk', focus: 'w', tip: '[ɜːr](work·word)는 혀를 말아 ‘워r’, [ɔː](walk·ward)는 입을 둥글게 벌린 ‘워-’.' },
  th: { name: 'th', focus: 'th', tip: 'th는 혀끝을 이 사이에 살짝 물고 바람(think) 또는 목 울림(this) — ㅅ·ㄸ·ㄷ로 바꾸지 마세요.' },
  rl: { name: 'r / l', focus: 'rl', tip: 'r은 혀끝을 어디에도 대지 않고 입술을 살짝 오므려 ‘(우)r’, l은 혀끝을 윗니 뒤 잇몸에 붙여요.' },
  fp: { name: 'f / p', focus: 'fp', tip: 'f는 윗니를 아랫입술에 대고 바람을 내요. 두 입술을 붙였다 떼면 p가 돼요.' },
  vb: { name: 'v / b', focus: 'vb', tip: 'v는 윗니를 아랫입술에 대고 목을 울려요. 두 입술을 붙이면 b가 돼요.' },
  shs: { name: 'sh / s', focus: 'shs', tip: 'sh는 입술을 둥글게 내밀고, s는 입꼬리를 옆으로 당겨 이 사이로 바람을 내요.' },
  z: { name: 'z / s', focus: 'z', tip: 'z는 s 입 모양에 목 울림(윙-). lose·rise·raise의 끝은 [z]예요.' },
  fin: { name: '끝 자음', focus: 'final', tip: '끝 자음을 흐리지 마세요: bag·need는 앞 모음을 조금 길게, back·neat는 짧게 끊고, ‘으’는 붙이지 않아요.' },
  ii: { name: '긴 이 / 짧은 이', focus: 'ii', tip: '긴 [iː](feel·seat)는 입꼬리를 당겨 길게, 짧은 [ɪ](fill·sit)는 힘을 빼고 짧게.' },
  ae: { name: '애 / 에', focus: 'ae', tip: '[æ](bad·man)는 턱을 크게 내려 ‘애’를 길게, [e](bed·men)는 입을 덜 벌린 ‘에’.' },
};
const TEENS = ['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TIES = ['thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ER_PAIRS = [['work', 'walk'], ['works', 'walks'], ['worked', 'walked'], ['working', 'walking'], ['word', 'ward'], ['words', 'wards'], ['worm', 'warm'], ['bird', 'board'], ['hurt', 'heart'], ['turn', 'torn'], ['burn', 'born'], ['shirt', 'short'], ['first', 'fast'], ['were', 'war']];
// 소리 뼈대: 철자 차이(ph·ck·겹자음·묵음 e)를 지우고 모음 묶음은 V 하나로 — 자음이 어떻게 바뀌었는지만 보기 좋게
function skel(w) {
  let s = String(w || '').toLowerCase().replace(/[^a-z]/g, '');
  s = s.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/gh(?=t|$)/g, '').replace(/^wh/, 'w').replace(/^kn/, 'n').replace(/^wr/, 'r');
  s = s.replace(/([b-df-hj-np-tv-z])\1+/g, '$1');
  s = s.replace(/ce$/, 's');
  if (s.length > 3) s = s.replace(/([^aeiouy])e$/, '$1');
  return s.replace(/^y/, 'Y').replace(/[aeiouy]+/g, 'V').replace(/^Y/, 'y');
}
// 자음 하나를 바꿔 보는 규칙(뼈대에서): [찾을 소리, 바꿀 소리들, 원인]
const CSWAPS = [['th', ['s', 't', 'd', 'f', 'z'], 'th'], ['sh', ['s', 'ch'], 'shs'], ['r', ['l'], 'rl'], ['l', ['r'], 'rl'], ['f', ['p'], 'fp'], ['p', ['f'], 'fp'], ['v', ['b'], 'vb'], ['b', ['v'], 'vb'], ['s', ['sh'], 'shs']];
function swapsOf(w, from, tos) {
  const out = [];
  for (let i = w.indexOf(from); i >= 0; i = w.indexOf(from, i + 1)) {
    if (from.length === 1 && 'st'.includes(from) && w[i + 1] === 'h') continue;   // th·sh 의 일부는 건너뜀
    for (const t of tos) out.push(w.slice(0, i) + t + w.slice(i + from.length));
  }
  return out;
}
const vowelsOf = w => (String(w).match(/[aeiou]+/g) || []).join('|');
const hasV = (vs, re) => vs.split('|').some(v => re.test(v));
// 기대한 낱말 e 가 got 으로 들렸을 때 원인(CAT 의 열쇠) 또는 ''
function whyWrong(e, got) {
  e = String(e || '').toLowerCase(); got = String(got || '').toLowerCase();
  if (!e || !got || e === got) return '';
  const ti = TEENS.indexOf(e), yi = TIES.indexOf(e);
  if ((ti >= 0 && TIES[ti] === got) || (yi >= 0 && TEENS[yi] === got)) return 'teen';
  if (e.length > 4 && /ed$/.test(e) && (got === e.slice(0, -2) || got === e.slice(0, -1) || (e[e.length - 3] === e[e.length - 4] && got === e.slice(0, -3)))) return 'ed';
  if (e.length > 3 && /s$/.test(e) && !/ss$/.test(e) && (got === e.slice(0, -1) || (/es$/.test(e) && got === e.slice(0, -2)))) return 's';
  for (const [a, b] of ER_PAIRS) if ((e === a && got === b) || (e === b && got === a)) return 'er';
  const se = skel(e), sg = skel(got);
  if (se === sg) {
    const ve = vowelsOf(e), vg = vowelsOf(got);
    const longI = /^(ee|ea|ie)$/, shortI = /^i$/, ae = /^a$/, eh = /^(e|ai|ea)$/;
    if ((hasV(ve, longI) && hasV(vg, shortI)) || (hasV(vg, longI) && hasV(ve, shortI))) return 'ii';
    if ((hasV(ve, ae) && hasV(vg, eh)) || (hasV(vg, ae) && hasV(ve, eh))) return 'ae';
  }
  for (const [from, tos, cat] of CSWAPS) for (const v of swapsOf(se, from, tos)) {
    if (v === sg) return cat;
    if (se.length >= 6 && lev(v, sg) <= 1 && lev(v, sg) < lev(se, sg)) return cat;
  }
  const fm = /^(.*)([bdgkptfvsz])$/.exec(se);
  if (fm) {
    const flip = { b: 'p', p: 'b', d: 't', t: 'd', g: 'k', k: 'g', v: 'f', f: 'v', z: 's', s: 'z' }[fm[2]];
    if (fm[1] + flip === sg) return 'sz'.includes(fm[2]) ? 'z' : 'fin';
  }
  if (got.length >= 2 && e.length - got.length >= 1 && e.length - got.length <= 2 && e.startsWith(got) && !/[aeiouy]$/.test(e)) return 'fin';
  return '';
}
