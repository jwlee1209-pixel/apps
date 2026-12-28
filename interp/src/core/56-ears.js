// ───────────────────────── 앱 인식기·앱 번역기가 말(馬) 이야기와 여행 말을 알아듣게 ─────────────────────────
// 앱 번역기는 외국어 → 영어 → 우리말로 옮긴다. 손볼 곳이 네 군데다
//  ① 넣기 전의 외국어(easyFo: halb 7 → 6:30 Uhr, 말 용어 → 쉬운 말. 표는 src/lang/*/55-easy.js)  ② 가운데의 영어(EN_TO_KO, 일꾼 안에서)  ③ 나온 영어가 사전에 있으면 사전의 우리말로(phraseEn)  ④ 나온 우리말(ownKo)
// 우리말 → 영어 → 외국어도 같다: 영어까지는 영어 통역의 방법(KOEN, koen.js) → EN_TO_FO → ownFo
// 이번 듣기에서 귀 기울일 말: 내가 적어 둔 용어(외국어 쪽)와 오늘 메모에 적힌 이름은 어디서나, 말 용어(EAR_HORSE)는 말과 관련된 자리에서
function earWords(id, mine, note) {
  const own = pairsOf(clip(mine, TERMS_MAX)).filter(x => x.includes('=')).map(x => squash(x.split('=')[0])).filter(x => /^\p{Script=Latin}[\p{Script=Latin}' -]{3,40}$/u.test(x));
  const names = (String(note || '').match(/\p{Lu}[\p{Ll}']+(?: (?:de |du |von |del |of |the )?\p{Lu}[\p{Ll}']+)*/gu) || []).filter(x => x.length > 3);
  return [...new Set([...own, ...names, ...(isHorse(id) ? EAR_HORSE.split(/[,\n]/).map(squash).filter(Boolean) : [])])];
}
// 그래도 늘 같은 꼴로 잘못 적는 것(HEARD_LIFE·HEARD_HORSE, 말마다). 말과 관련된 것은 말 자리에서만 고친다
const RULES = { heard: uni(HEARD_LIFE), heardHorse: uni(HEARD_HORSE), easy: uni(EASY_LIFE), easyHorse: uni(EASY_HORSE) };
const fixHeard = (text, id) => { const t = [...RULES.heard, ...(isHorse(id) ? RULES.heardHorse : [])].reduce((s, [re, to]) => s.replace(re, to), String(text || '')); return /^\p{Lu}/u.test(text || '') ? capFo(t) : t; };
const easyFo = (fo, id) => capFo(squash([...(isHorse(id) ? RULES.easyHorse : []), ...RULES.easy].reduce((s, [re, to]) => s.replace(re, to), digitsFo(String(fo || '')))));

// ── ② 외국어 → 영어 → 우리말의 가운데 영어 ── 그대로 넣으면 “Here you go” 를 “여기 가세요”로 옮긴다. 말 이야기 표는 영어 통역(talk)의 것
const EN_LIFE = [
  [/\bhere you go\b/gi, 'here it is'], [/\bthere you go\b/gi, 'here it is'], [/\byou're welcome\b/gi, 'my pleasure'], [/\b(\d{1,2}) ?h ?([0-5]\d)\b/g, '$1:$2'], [/\b(?:would you like|do you want|would you care for) (?:something|anything) else\b/gi, 'anything else'], [/\bhave no (?:more )?places?\b/gi, 'have no room left'], [/\b(?:fully|completely|all) booked(?: up| out)?\b/gi, 'full'], [/\bto go\b(?=[.?,]|$)/gi, 'to take away'], [/\bcheck,? please\b/gi, 'bill, please'],
  [/\bmake(?:s)? (?=(?:€|\d)[\d,.]*(?: euros?)?)/gi, 'costs '], [/\bdoes (?:it|that) (?:fit|suit) you\b/gi, 'is that okay for you'], [/\bthat fits\b/gi, 'that is okay'], [/\btrain track\b/gi, 'platform'], [/\bon the ground floor\b/gi, 'on the ground-level floor'],
  [/\bcall (you|me|us|him|her|them) (a|the) (?:taxi|cab)\b/gi, 'get $2 taxi for $1'], [/\b(small|smaller|large|larger|bigger) (?:bills?|notes?|bank ?notes?|tickets?)(?=[?.!,]|$)/gi, '$1 money'], [/\bI (answer|call|contact|write|email|reply|respond)( to)? you (?=tomorrow|later|soon|tonight|next)/gi, 'I will $1$2 you '],
  [/\byou (?:can |will )?(?:get|receive|find|take|drink|eat) (?=(?:some |hot )?(?:coffee|tea|food|drinks?|breakfast|lunch|dinner|sandwiches|snacks|water|wine|beer)\b)/gi, 'you can have '], [/\byou'll find (?=(?:some )?(?:coffee|tea|food|drinks?|sandwiches|snacks)\b)/gi, 'you can have '],
  [/\btell me when (the |your |his |her |my )?(\w+) has (?:had )?(a )?(fever|pain|cough|headache|stomachache)\b/gi, 'tell me when $1$2 started to have $3$4'], [/\band (?:answered|called|replied|contacted|emailed|wrote)( to)? you (?=tomorrow|later|next)/gi, 'and I will contact you '],
  [/\b(?:since when|how long) (the |your |his |her |my )?(\w+) has (?:had |been having )?(a )?(fever|pain|cough|headache|stomachache)\b/gi, 'when $1$2 started to have $3$4'], [/\bsince when (?:has|does|did) (the |your |his |her |my )?(\w+) (?:had |have |been having )?(a )?(fever|pain|cough|headache|stomachache)\b/gi, 'when did $1$2 start to have $3$4'],
];
const EN_HORSE = [
  [/\b(calm|quiet|easy|gentle|relaxed) (?:in|to|when|with) (?:handling|dealing|dealings|handle|manage|contact|drive|held|being handled|be handled|it comes to handling)\b/gi, '$1 with people'],
  [/\bdeck tax(es)?\b|\bcover(?:ing)? (?:tax|fee)s?\b|\bservice fees?\b|\bprojection (?:price|fee)s?\b|\bbreeding fees?\b/gi, 'stud fee'], [/\bnon-?pregnant\b/gi, 'not pregnant'],
  [/\b(is|are|was|were|not|yet|got|get|getting|now|be|isn't|he's|she's) broke\b(?! down| his| her| a\b)/gi, '$1 trained to be ridden'], [/\bbreak(ing)? (yearlings|him|her|them) in\b/gi, 'start$1 to train $2'],
  [/\bin foal to\b/gi, 'pregnant by'], [/\b(is|are|was|she's|back|still|got|get|be|not) in foal\b/gi, '$1 pregnant'], [/\bin foal\b/gi, 'pregnant'], [/\bbarren\b/gi, 'not pregnant'], [/\bfoaled\b/gi, 'gave birth to'], [/\bfoaling\b/gi, 'giving birth'],
  [/\b([\w'-]+) is by ([A-Z][\w']+(?: [A-Z][\w']+)*) and (?=an? |the )/g, "$1's father is $2 and the mother is "], [/\b(?:has|have) (?:a lot of|much|great|good) speed\b/gi, 'is very fast'], [/\bpregnant with (?=[A-Z])/g, 'pregnant by '], [/\b(?:will have|must have|has to have|gets|is getting) (?:her|his|its|the|a) (?:baby|little one|calf|puppy|young|foal)\b/gi, 'will give birth'], [/\b(?:has had|had|got) (?:her|his|its|the|a) (?:baby|little one|calf|puppy|young)\b/gi, 'gave birth'], [/\bchestnut(?:[- ]brown)?(?: horse)?\b/gi, 'reddish-brown horse'], [/\bred horse\b/gi, 'reddish-brown horse'],
  [/\bhe's by (?=[A-Z])/gi, 'his father is '], [/\bshe's by (?=[A-Z])/gi, 'her father is '], [/\b(\w+) is by (?=[A-Z])/g, "$1's father is "], [/\bout of an? (?=[^.,?!]*\bmare\b)/gi, 'and the mother is a '],
  [/\bstakes[- ]winning (\w+)/gi, '$1 that won a major race'], [/\b(graded )?stakes winners?\b/gi, 'winner of a major race'], [/\b(graded )?stakes( races?)?\b/gi, 'major race'],
  [/\bbreezed\b/gi, 'ran a fast workout of'], [/\bbreez(e|es|ing)\b/gi, 'fast workout'], [/\bscoped\b/gi, 'examined the throat of'], [/\bvetted clean\b/gi, 'passed the veterinary examination'], [/\bbucked (his|her) shins\b/gi, 'had sore shins'],
  [/\bcovered (?=[\w, ]*\bmares?\b)/gi, 'was mated with '], [/\bcovers (?=[\w, ]*\bmares?\b)/gi, 'is mated with '], [/\bstud fee\b/gi, 'breeding fee'], [/\bstands and nurses\b/gi, 'paid after a live foal is born'], [/\bbroodmare/gi, 'breeding mare'], [/\bwean(?:ed)? (the |our |his |her |all )?(foals?|babies)\b/gi, 'separate $1$2 from the mother'],
  [/\b(the|his|her|its) reserve(?: price)?\b/gi, '$1 minimum price'], [/\b(was|is|been|were|be) (?:covered|paired|mated) (?:by|with)\b/gi, '$1 mated with'], [/\bcovers (?=(?:about |around )?\d+ mares)/gi, 'is mated with '], [/\b(\d+) boxes\b/gi, '$1 horse stalls'], [/\bmating season\b/gi, 'breeding season'], [/\bworked (\d[\d,.]*) met(?:er|re)s\b(?: (?:at|in) (?:the|a) gallop| galloping)?/gi, 'galloped $1 meters in training'], [/\bpost (?=\d|position)/gi, 'gate number '], [/\btoes in\b/gi, 'turns the front hooves inward'], [/\btoes out\b/gi, 'turns the front hooves outward'],
  [/\bfillies\b/gi, 'female horses'], [/\bfilly\b/gi, 'female horse'], [/\bcolts\b/gi, 'male horses'], [/\bcolt\b/gi, 'male horse'], [/\byearlings\b/gi, 'one-year-old horses'], [/\byearling\b/gi, 'one-year-old horse'], [/\btwo-year-olds\b/gi, 'two-year-old horses'], [/\btwo-year-old\b(?! \w*(horse|filly|colt))/gi, 'two-year-old horse'],
  [/\bhip (?:number )?(?=\d)/gi, 'horse number '], [/\b(was|were|is|are|been|got|be) scratched\b(?! (his|her|the|my|by)\b)/gi, '$1 withdrawn'], [/\b(has|have|had|'s got|with) a (really |very )?(big|long|great|good|nice) walk\b/gi, '$1 a long stride'], [/\bkind eye\b/gi, 'gentle look'], [/\bthrough the ring\b/gi, 'through the auction'], [/\b(january|february|march|april|may|june|july|august|september|october|november|december) cover date\b/gi, 'mating date in $1'], [/\bcover date\b/gi, 'mating date'], [/\bbreed (her|him|the mare|them) back\b/gi, 'mate $1 again'],
  [/\b(came back|come back|comes back|is|isn't|was|wasn't|are|not|been|he's|she's|stay|stayed|looks|looked|still|very|perfectly|completely|totally|vetted|jogged|trotted|galloped|walks|walked) sound\b(?!s| asleep| like| advice)/gi, '$1 healthy'], [/\bfetlock(s?)\b/gi, 'ankle joint$1'], [/\bpastern(s?)\b/gi, 'lower leg$1'], [/\b(is|are|was) (he|she|it|the \w+) sound\b/gi, '$1 $2 healthy'], [/\bstifle\b/gi, 'hind knee joint'],
  [/\bweanlings?\b/gi, 'weaned foal'], [/\b(this|that|the|a) males?\b(?! \w*(?:horse|foal))/gi, '$1 stallion'], [/\bgeldings?\b/gi, 'castrated horse'], [/\bhocks\b/gi, 'hind leg joints'], [/\bhock\b/gi, 'hind leg joint'], [/\bfarrier\b/gi, 'blacksmith'], [/\bconsignors?\b/gi, 'seller'], [/\bjogging\b/gi, 'trotting'], [/\bfilling\b/gi, 'swelling'],
];
const EN_TO_KO = { any: EN_LIFE, horse: EN_HORSE };
// ── 우리말 → 영어 → 외국어의 가운데 영어 ── 시키는 꼴(Give me…)로 나오면 외국어가 반말이 된다 → 부탁하는 꼴로
const EN_DO = 'give|bring|show|tell|call|take|open|close|wait|write|help|check|change|fix|repair|turn|put|let|send|clean|pack|wrap|recommend|explain|speak|say|stop|pull|drop|pick|carry|look|come|go|keep|make|add|remove|leave|lend|cut|wash|move|print|repeat|follow|drive|walk|bring|prepare|reserve|book|cancel|confirm|calculate|charge|fill|refill|refund|exchange|deliver|warm|heat|iron|hold|replace|measure|examine|treat|feed|brush|bathe|trot|use|try|teach|introduce|share|scan|order|choose|describe|contact|inform|translate|spell|read|guide|pour|cook|grill|slice|split|separate|store|unlock|lock|extend|postpone|arrange|set|weigh|sign|stamp|pack|empty|dry|sew|shorten|leave|raise|lower|adjust|avoid|reduce|increase';
const EN_TO_FO = { any: [      // 일꾼에게 그대로 보내는 표라 바꿀 말에 함수를 쓸 수 없다
  [new RegExp(`^(?:please,? )?(${EN_DO}) (me|us|it|him|her|them|this|that|the|a|an|some|my|your|one|two|three|up|down|off|on|out|over|back|here|there|in|to|more|slowly|for|with|\\d)\\b(.*?)(?:,? please)?[.!]*$`, 'i'), 'Could you please $1 $2$3?'], [new RegExp(`^(?:please,? )(${EN_DO})\\b(.*?)[.!]*$`, 'i'), 'Could you please $1$2?'],
  [/^(.{2,40}?),? please[.!]*$/i, "I would like $1, please."], [/^i want\b/i, 'I would like'], [/\bgive me a discount\b/gi, 'give me a lower price'], [/\b(?:change|switch|swap) (it|this|that|them|these|those|(?:the|this|that|these|those|my) (?:shirt|t-shirt|shoes|jacket|coat|pants|dress|hat|bag|sweater|skirt|socks|gloves|belt|ring|item|product|clothes|one)s?) (?:to|for|into|with) (something (?:else|bigger|smaller|larger|different)|another one|(?:a |an )?(?:different|smaller|bigger|larger|other) (?:one|size|colou?r|pair)s?)\b/gi, 'exchange $1 for $2'], [/\bwon\b(?= *(?:in|won|korean))/gi, 'won'],
  [/\bat (\S+(?: thirty| fifteen)?) o'clock tomorrow (morning|afternoon|evening|night)\b/gi, "tomorrow $2 at $1 o'clock"], [/\b((?:can|could|would|will) you (?:please )?(?:keep|store|hold|watch|carry|take|bring|wrap|fix|repair|look after|clean|wash|move|park|fill|charge|pack|iron|dry)\b[^.?!]*?)\byour (luggage|baggage|bags?|suitcases?|car|coat|shoes|clothes|phone|room|things)\b/gi, '$1my $2'],
], horse: [      // 경마 말은 이 번역기가 모른다(dam → 둑, hip number → 엉덩이 번호, sire → 희생자): 쉬운 영어로 풀어 넣는다. 그 말에서만 틀리는 것은 src/lang/*/55-easy.js 의 EN_FO_HORSE
  [/\b(?:mating|breeding|cover(?:ing)?|service) (?:cost|fee|price|expense)s?\b/gi, 'stud fee'], [/\b(?:damsire|broodmare sire)\b/gi, "mother's father"], [/\bfather racehorse\b|\bsire\b/gi, 'father'], [/\bsires\b/gi, 'fathers'], [/\bmother racehorse\b|\bdam\b/gi, 'mother'], [/\bdams\b/gi, 'mothers'],
  [/\bracehorses\b/gi, 'horses'], [/\byearlings\b/gi, 'one-year-old horses'], [/\byearling\b|\bone-year-old racehorse\b/gi, 'one-year-old horse'], [/\b(?:brood ?|breeding )mare(s?)\b/gi, 'mare$1'], [/\bhip (?:number |no\.? ?)?(\d+)\b/gi, 'horse number $1'], [/\bfetlock(s?)\b/gi, 'ankle$1'],
  [/\bbarrier trial(s?)\b|\b(?:start(?:ing)?|gate) (?:test|exam|examination)(s?)\b/gi, 'practice race$1$2'], [/\bturf\b/gi, 'grass'], [/\bdirt\b/gi, 'sand'], [/\b(?:breezed|worked) (?=(?:\w+|[\d.]+) furlongs?)/gi, 'galloped '], [/\bcovered (?=[^.?!]*\bmares?\b)/gi, 'was mated with '],
  [/\btake (?:a )?(?:picture|photo)s? of (?:the )?(?:films|x-?rays?)\b/gi, 'take X-rays'], [/\b(?:the )?films\b/gi, 'X-rays'], [/\brunning well\b/gi, 'racing well'], [/\bbarn(s?)\b/gi, 'stable$1'], [/\bgroom(s?)\b/gi, 'stable worker$1'],
  [/\bthere(?:'s| is) (?:a little|a bit of) lameness (?:in|on)\b/gi, 'The horse is a little lame in'], [/\bthere(?:'s| is) (?:some )?lameness (?:in|on)\b/gi, 'The horse is lame in'], [/\bhas (?:a little |some )?lameness (?:in|on)\b/gi, 'is lame in'], [/\bhad (?:a little |some )?lameness (?:in|on)\b/gi, 'was lame in'],
  [/\bcame in for the (first|second|third|fourth|fifth|sixth|last) time\b/gi, 'finished $1'], [/\bto breed(?= again| before| after| once| one more| next| in | this (?:month|year|season)|[.?!]|$)/gi, 'to breed the mare'],
  ...EN_FO_HORSE,
] };
// ── ④ 나온 우리말을 우리가 쓰는 말로 ──
const JOSA_MA = { 은: '는', 이: '가', 을: '를', 과: '와', 으로: '로' };   // 말은 → 마는
const KO_HORSE = [[/조깅(은|이(?!었|에|다)|을|과|으로)?/g, (m, x) => '속보' + (JOSA_MA[x] || '')], [/트로[트팅]/g, '속보'], [/(?:젊은 |어린 )?(?:수컷|남성) 말/g, '수말'], [/(?:젊은 |어린 )?(?:암컷|여성) 말/g, '암말'], [/번식(?:용)? 암말/g, '씨암말'], [/이복 ?(?:자매|누이|여동생|언니)/g, '반자매'], [/이복 ?(?:형제|동생|형)/g, '반형제'], [/펄[롱론]/g, '펄롱'], [/말 번호 (\d[\d,]*)(은|는|이|가|을|를|과|와|으로|로)?(?=[\s.,?!]|에|의|$)/g, (m, n, x) => `${n}번 말${{ 는: '은', 가: '이', 를: '을', 와: '과', 으로: '로' }[x] || x || ''}`], [/(우승|출전|임신|합격|통과|건강|완치|출산|낙찰|훈련) (한|된)(?= [가-힣])/g, '$1$2'], [/(돌아|들어|나아|다가|걸어|뛰어|내려|올라) (왔|갔|오[는고면]|가[는고면]|온 |간 )/g, '$1$2'],
  ...[['거세된', '거세마'], ['(?:1 ?|한 )(?:살|년)(?: 난| 된|짜리|배기)?', '1세마'], ['(?:2 ?|두 )(?:살|년)(?: 난| 된|짜리|배기)?', '2세마']].map(([a, b]) => [new RegExp(a + ' 말(은|이|을|과|으로)?(?=[\\s.,?!]|들|의|에|도|만|입|이|$)', 'g'), (m, x) => b + (JOSA_MA[x] || '')])];
// 낱말을 바꾸며 뒤의 조사도 맞춘다: 종마는 → 씨수말은
const swapKo = (re, to) => [new RegExp(`(?<![가-힣])(?:${re})(은|는|이|가|을|를|과|와|으로|로)?(?![가-힣])|(?<![가-힣])(?:${re})(?=이[다고며었에예]|입니|인 |의|에|도|만|들)`, 'g'), (m, j) => (j ? josa(to, ['은/는', '이/가', '을/를', '과/와', '으로/로'].find(x => x.split('/').includes(j))) : to)];
const KO_HORSE_MORE = [swapKo('(?:종마|스터드|교배|번식|사육|재생산|생식) ?(?:수수료|비용|요금|비|가격)', '교배료'), swapKo('번식기|번식 ?(?:시즌|철|기간)', '교배 시즌'), swapKo('종마(?!장)|수컷 종마', '씨수말'), swapKo('자손', '자마'), swapKo('마구간', '마방'), swapKo('(?:중성화|거세)(?: ?된)? 말|거세마 말', '거세마'), swapKo('밤나무(?:색)? ?말?', '밤색 말'), [/젊은 (암말|수말)/g, '어린 $1'], [/(\d+) ?(?:살|년) ?(?:짜리|된|난)? ?(?=거세마|암말|수말)/g, '$1세 '], [/임신 중/g, '임신 중'], swapKo('대장장이|편자공', '장제사'), swapKo('말 ?상자|말 ?박스', '마방 칸'), swapKo('(?:스터드|종마|말 ?번식|번식|씨수말) ?농장', '목장'), swapKo('(?:붉은|적) ?갈색(?: ?말)?', '밤색 말'), [/((?:앞|뒷)다리|왼발|오른발|앞발|뒷발)(?:에서|에|의) (?:절름발이(?:입니다|이다)|절뚝 ?거?(?:립니다|리고 있(?:습니다|다)|린다|리(?:입니다|다)|거리(?:입니다|다))\.?)/g, (m, a) => `${josa(a, '을/를')} 절고 있습니다${/\.$/.test(m) ? '.' : ''}`], [/([가-힣A-Za-z]+(?: [가-힣A-Za-z]+)?)에 의해 임신/g, '$1의 자마를 임신'], swapKo('발목 관절', '구절(발목 관절)'), [/완전히 마구간/g, '마방']];
const KO_LIFE = [[/(?<![가-힣])(?:자동차|마차|객차|차량|코치|왜건|마차 번호|차) (\d{1,2})(?=의|에|은|는|이|입|번| )번?/g, '$1호차'], [/(?:식사|식당) ?(?:차량|차|칸)(?=[에는가의])/g, '식당 칸'], [/(\d) ?유로 (\d{2})(?![\d,.분시]| ?(?:센트|명|개|분|시|월|일))(?=[가-힣 .,]|$)/g, '$1유로 $2센트'], [/(\d ?(?:유로|센트|루피아|페소))에서(?= )/g, '$1부터'],[/(?<!\d)(\d{1,2}):([0-5]\d)(?!\d|:) ?(?=(입니다|이에요|이다)?)/g, (m, h, x, e) => `${+h}시${+x ? ` ${+x}분` : ''}${/ $/.test(m) && !e ? ' ' : ''}`], [/(\d ?[만억천백조]*) ?IDR/g, '$1루피아'], [/(\d ?[만억천백조]*) (?=(?:유로|루피아|페소|프랑)(?!화|존))/g, '$1'], [/플랫폼 (\d+)/g, '$1번 승강장'], [/트랙 (\d+)/g, '$1번 승강장'], [/완전히 예약(?:되었|됐|된)/g, '모두 예약됐'], [/불행히도,? ?/g, '아쉽게도 '], [/휴대용 충전기/g, '보조 배터리'], [/수하물/g, '짐'], [/무선 네트워크/g, '와이파이'], [/티켓/g, '표'], [/당신의? 여권/g, '여권'], [/영수증을 원하/g, '영수증이 필요하'], [/그건 당신에게 적합|당신에게 맞/g, '괜찮으']];
// en 가운데의 영어: 말이 부모(father·mother)로 옮겨진 것인지, gallop 인지 가린다
function horseKo(ko, id, en) {
  ko = KO_LIFE.reduce((s, [re, to]) => s.replace(re, to), String(ko || ''));
  if (!isHorse(id)) return ko;
  if (!/\b(father|mother|dad|mom)\b/i.test(en || '') || /\b(?:father|mother) (?:is|was) (?:an? |the )?(?:[A-Z]|[\w-]+ mare)|\bas (?:his|her|its|a|the) (?:father|mother)\b/.test(en || '')) ko = ko.replace(/아버지/g, '부마').replace(/어머니/g, '모마');
  if (/\bgallop/i.test(en || '')) ko = ko.replace(/질주/g, '구보');
  return [...KO_HORSE, ...KO_HORSE_MORE].reduce((s, [re, to]) => s.replace(re, to), ko);
}
// 앱 번역기가 낸 우리말 다듬기. src 넣은 외국어, en 가운데의 영어. 영어가 사전에 있으면 사전의 우리말이 먼저다
function ownKo(k, src, en, sit, draft) {
  const known = draft ? null : phraseEn(en, src, sit);
  if (known) return known.ko;
  let s = koSpace(k);
  if (/€|\beuros?\b/i.test(src) && !/\$|d[oó]lar|dollar/i.test(src)) s = s.replace(/[$＄€]\s?([\d,.]+\d)(\s?[만억천])?/g, '$1$2유로').replace(/([\d,.]*\d(?:\s?[만억천])?)\s?(?:달러|파운드|원)(?=[ .,?!]|이|입|을|를|은|의|에|짜|$)/g, '$1유로');
  s = s.replace(/([\d,.]+\d(?:\s?[만억천])?)\s?유로를 만[듭든][가-힣]*/g, '$1유로예요');
  if (!LANG.dayPart.test(src)) s = s.replace(/(?:오전|오후|아침|저녁|밤|새벽) ?(?=(?:약 ?)?\d{1,2}(?:시(?!간)|:\d))/g, '');      // 말하지 않은 오전·오후를 지어내는 일이 있다
  s = horseKo(koHigh(koWho(s)), sit, en);
  return draft ? s.replace(/\s*(?:\.{2,}|…|[.,])$/, '') : s;
}
// 앱 번역기가 낸 외국어 다듬기: 반말 → 존댓말, 우리말에 없던 오전·오후 빼기(표는 말마다)
// 큰돈은 천 단위를 끊어 적는다: € 150000 → 150.000 €(불어는 칸)
const cutFo = n => n.replace(/\B(?=(\d{3})+$)/g, LANG.id === 'fr' ? '\u202f' : '.');
const cashFo = s => s.replace(/(?<![\d.,])\d{1,3}(?:[.,]\d{3})+(?![\d.,]*\d)(?=\s?(?:€|euros?\b|rupiah\b|pesos\b|wons?\b))/gi, m => cutFo(m.replace(/[.,]/g, ''))).replace(/€\s?(\d{1,3}(?:[.,]\d{3})+)(?![\d.,]*\d)/g, (m, n) => cutFo(n.replace(/[.,]/g, '')) + ' €').replace(/€\s?(\d{4,})(?![\d.,]\d|\d)/g, (m, n) => cutFo(n) + ' €').replace(/(?<![\d.,])(\d{4,})(?=\s?(?:€|euros?\b|rupiah\b|pesos\b))/gi, (m, n) => cutFo(n)).replace(/(?<![\d.,])€\s?(\d{1,3}(?:[.,]\d{1,3})*)(?![\d.,]*\d|\s?€)/g, '$1 €');
const ownFo = (fo, ko, sit) => LANG.neat(OWN_FO(cashFo(squash(String(fo || '').replace(/\ufffd+/g, ' '))), ko, isHorse(sit)));
// 우리말은 영어 통역의 방법(KOEN.sayLine)이 다듬는다. 그것이 모르는 것만 먼저 바꾼다
const PRE_KO = [[/기름(?:을|를|이|도)? ?(?=(?:\S+ )?(?:가득|만땅|채워|채우))/g, '휘발유를 '], [/휴지가 ?(?:다 )?떨어졌/g, '휴지가 없'], [/거스름돈/g, '돌려받은 돈'], [/(^|\s)기사님/g, '$1운전기사님'],
  [/(돈|금액|요금)(이|은) ((?:\S+ ){0,2}?)빠져나갔/g, '$1$2 $3청구됐'], [/(일정|약속|예약|날짜|시간|출발|회의|비행기|항공편)(을|를) ((?:\S+ )?)미(루|뤄|룰|뤘|룬)/g, (m, a, j, b, v) => `${a}${j} ${b}${{ 루: '연기하', 뤄: '연기해', 룰: '연기할', 뤘: '연기했', 룬: '연기한' }[v]}`],
  [/(에어컨|히터|난방|와이파이|인터넷|텔레비전|티브이|리모컨|충전기|샤워기|엘리베이터|변기|전등|카드키|열쇠|자판기|정수기|냉장고|세탁기|콘센트)(이|가|도|은|는)? 안 ?(되|돼|됩|될|된|됐)/g, (m, a, j, v) => `${a}${j || '이'} 작동하지 ${{ 되: '않', 돼: '않아', 됩: '않습', 될: '않을', 된: '않는', 됐: '않았' }[v]}`],
  [/살을? ((?:조금|좀|많이|더|약간) ?)*찌(우|워|울|웠)/g, (m, a, v) => `체중을 ${/더/.test(m) ? '더 ' : ''}${{ 우: '늘리', 워: '늘려', 울: '늘릴', 웠: '늘렸' }[v]}`], [/(^|\s)엄마(?=를 닮|처럼|도 |는 |가 (?:경주|몇|누구))/g, '$1모마'],
  [/얼마나 ?(나와|나오|나올)(?=요|나요|까요|죠|는지)/g, (m, v) => `요금이 얼마${{ 나와: '예', 나오: '인가', 나올: '일' }[v]}`], [/얼마인가나요/g, '얼마인가요'], [/주셨으면 (?:좋겠(?:어요|습니다|네요)|해요|합니다|하는데요?)/g, '주세요'], [/어지럽고 /g, '현기증이 나요. '], [/어지러(워요|워서|웠)/g, (m, v) => `현기증이 ${{ 워요: '나요', 워서: '나서', 웠: '났' }[v]}`], [/메스껍고 /g, '메스꺼워요. '], [/못 먹으니까 /g, '저는 못 먹어요. '], [/(^|[.?!] ?)너무 매우면/g, '$1음식이 너무 매우면'], [/^(주문한|시킨) (?=\S+(?:이|가) 아니)/, '이건 $1 '],
  [/(?<![가-힣])(\d+|[일이삼사오육칠팔구십]{1,3}) ?번 ?(?:승강장|플랫폼|홈)/g, (m, n) => `platform ${/^\d/.test(n) ? n : cashOf(n)}`], [/주시면 안 ?(?:돼요|될까요|되나요|됩니까|돼죠|되겠습니까)/g, '주실 수 있어요'],
  [/^((?:\S+ )*?)(\S+ ?동안) 있을 ?(거|겁|게)/, (m, a, b, v) => `${/저|제가|우리|저희/.test(a) ? a : a + '저는 '}${b} 머물 ${v}`], [/(^|\s)([일이삼])세 ?마(?!리)/g, (m, h, n) => `${h}${{ 일: 1, 이: 2, 삼: 3 }[n]}세마`], [/걸려 ?봐 ?(?=주)/g, '걷게 해 '], [/(단거리|장거리|거리)에 (잘 )?맞(을|아|는|았)/g, (m, a, b = '', v) => `${a === '단거리' ? '짧은 거리' : a === '장거리' ? '긴 거리' : a}에 ${b}적합${{ 을: '할', 아: '해', 는: '한', 았: '했' }[v]}`]];
// 돈은 영어로 적는 꼴로 넣어야 틀리지 않는다: 십오만 유로 → €150,000
const CASH_D = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 }, CASH_U = { 십: 10, 백: 100, 천: 1000 }, CASH_BIG = { 만: 1e4, 억: 1e8 };
function cashOf(s) {                                       // 이만 오천 · 12만 · 1억 2천만 · 3.5 → 수
  let sum = 0, part = 0, d = null;
  for (const [c] of s.replace(/[\s,]/g, '').matchAll(/\d+(?:\.\d+)?|./g)) {
    if (/^\d/.test(c)) d = +c; else if (c in CASH_D) d = (d === null ? 0 : d * 10) + CASH_D[c]; else if (c in CASH_U) { part += (d === null ? 1 : d) * CASH_U[c]; d = null; } else if (c in CASH_BIG) { sum += (part + (d || 0) || 1) * CASH_BIG[c]; part = 0; d = null; } else return 0;
  }
  return Math.round((sum + part + (d || 0)) * 100) / 100;
}
const CASH_N = '(?:\\d[\\d,]*(?:\\.\\d+)?|[일이삼사오육륙칠팔구십백천만억])(?:[ ,]?(?:\\d[\\d,]*(?:\\.\\d+)?|[일이삼사오육륙칠팔구십백천만억]))*';
const CASH_KO = s => s.replace(new RegExp(`(?<![가-힣])(${CASH_N}) ?(유로|루피아|페소)(?: ?(${CASH_N}) ?센트)?`, 'g'), (m, n, u, c, i, all) => {
  if (/^이 /.test(m) && /^(?:화|[를로는가]| ?(?:지폐|동전))/.test(all.slice(i + m.length))) return m;      // 이 유로화를
  const x = cashOf(n), y = c ? cashOf(c) : 0;
  return !x ? m : u === '유로' ? '€' + (y ? (x + y / 100).toFixed(2) : x.toLocaleString('en-US')) : x.toLocaleString('en-US') + (u === '페소' ? ' pesos' : ' rupiah');
});
const preKo = ko => PRE_KO.reduce((t, [re, to]) => t.replace(re, to), CASH_KO(squash(ko)));
