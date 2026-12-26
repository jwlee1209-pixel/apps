// ───────────────────────── 앱 인식기·앱 번역기가 말(馬) 이야기를 알아듣게 ─────────────────────────
// 앱 인식기는 뉴스·대화로 배운 것이라 mare 를 mayor, in foal 을 in full 로 듣는다 → 그 자리의 용어를 알려 주면 그쪽에 점수를 더해 듣는다(src/asr/ear-worker.js 의 termTree)
//   시험(지어낸 말 이야기 24문장을 네 목소리로): 용어 140개 가운데 53개 → 124개를 맞게 들음, 틀린 낱말 9.3% → 3.6%. 흔한 낱말(hand·bay·knee)은 넣지 않는다 — 다른 말까지 그렇게 듣는다
const EAR_HORSE = `mare,mares,colt,colts,filly,fillies,foal,foals,foaled,in foal,broodmare,broodmares,yearling,yearlings,weanling,weanlings,stallion,stallions,gelding,geldings,sire,sires,dam,dams,damsire,furlong,furlongs,breeze,breezed,gallop,galloped,paddock,paddocks,pastern,pasterns,hock,hocks,fetlock,fetlocks,stifle,withers,tendon,sesamoid,sesamoids,suspensory,consignor,consignors,farrier,vetted,scoped,barren,stakes,stakes race,stakes winner,stakes-winning,graded stakes,graded stakes winner,maiden special weight,allowance race,claiming race,stud fee,bucked his shins,round pen,half sister,half brother,black type,jockey,groom,hotwalker,bloodstock agent,out of a
Keeneland,Fasig-Tipton,Ocala,Saratoga,Churchill Downs,Gulfstream,Santa Anita,Belmont,Del Mar,Oaklawn,Aqueduct,Pimlico,Monmouth,Turfway,Fair Grounds,Lexington,Kentucky Derby,Breeders' Cup,Tapit,Into Mischief,Gun Runner,Quality Road,Curlin,Not This Time,Nyquist,Uncle Mo,Storm Cat,War Front,Candy Ride,Street Sense,Hard Spun,Munnings,Twirling Candy,Ghostzapper,Speightstown,Flightline,Arrogate,Seattle Slew,Northern Dancer,Giant's Causeway,American Pharoah`;
// 이번 듣기에서 귀 기울일 말: 내가 적어 둔 용어(영어 쪽)와 오늘 메모에 적힌 이름은 어디서나, 말 용어와 이름은 말과 관련된 자리에서
function earWords(id, mine, note) {
  const own = pairsOf(clip(mine, TERMS_MAX)).map(x => squash(x.split('=')[0])).filter(x => /^[A-Za-z][A-Za-z' -]{3,40}$/.test(x));
  const names = (String(note || '').match(/[A-Z][a-z']+(?: (?:of |the )?[A-Z][a-z']+)*/g) || []).filter(x => x.length > 3);
  return [...new Set([...own, ...names, ...(isHorse(id) ? EAR_HORSE.split(/[,\n]/) : [])])];
}
// 그래도 자주 잘못 적는 것. 말과 관련된 자리에서만 고친다
const HEARD_HORSE = [
  [/\bphill?y\b/gi, 'filly'], [/\bmayor(s?)\b(?! of\b)/gi, 'mare$1'], [/\bbrood[- ]?(mare|mere|mayor)(s?)\b/gi, 'broodmare$2'], [/\bhawk(s?)\b/gi, 'hock$1'], [/\bfar longs?\b/gi, 'furlongs'],
  [/\b(is|she's|be|was|back|got|get|still|mares?|her) in (full|fold|fool)\b(?! (?:view|swing|bloom|force|sun|training|work|control|colou?r|charge|sight|flight|gear|coat|bore)\b)/gi, '$1 in foal'], [/\bfooled a (?=\w+ ?\w* (colt|filly|foal)\b)/gi, 'foaled a '],
  [/\b(sale|sales|yearling|yearlings|january|february|march|april|may|june|july|august|september|october|november|december|mixed|horse|keeneland|dispersal) sail\b/gi, '$1 sale'],
  [/\b(the|this|that|bay|chestnut|gray|grey|nice|big|my|your|our|his) (?:cult|coal)(s?)\b/gi, '$1 colt$2'], [/\b(the|this|that|bay|chestnut|gray|grey|big|your|our) cold(?= (is by|by|is out|vetted|worked|breezed|galloped|walks|walked|ran|sold)\b)/gi, '$1 colt'],
  [/\bv(?:ated|eted|etted) clean\b/gi, 'vetted clean'], [/\bstake's (?=(race|winner|horse|filly|mare|colt)s?\b)/gi, 'stakes '], [/\bsteaks? (?=(race|winner|horse)s?\b)/gi, 'stakes '], [/\bChurchill Down'?s?\b/gi, 'Churchill Downs'], [/\bspecial wait\b/gi, 'special weight'],
  [/\bhip (for|to|too)(?= (?:oh |zero )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|\w+ty)\b(?![^.,?!]*\b(?:hundred|thousand|million|grand|dollars)\b))/gi, (m, x) => (x.toLowerCase() === 'for' ? 'hip four' : 'hip two')],      // hip four twelve → hip for twelve
  [/\btapid\b/gi, 'Tapit'], [/\b(by [A-Z][\w']*(?: [A-Z][\w']*){0,3}),? (?:of|our|or|out|outta|are the)(?: (an?))? (?=(?!of\b)[^.,?!]*\b(?:mare|daughter|dam)\b)/g, (m, x, a) => `${x} out of ${a || 'a'} `],      // by Tapit out of a … mare 를 of a … · our … 로 듣는다
];
const NAME_HORSE = EAR_HORSE.split('\n')[1].split(',').filter(x => / /.test(x)), NAME_RE = new RegExp(`\\b(by|to) (${NAME_HORSE.join('|')})\\b`, 'gi');      // in foal to not this time → Not This Time
function fixHeard(text, id) {
  let s = String(text || '');
  if (!isHorse(id)) return s;
  for (const [re, to] of HEARD_HORSE) s = s.replace(re, to);
  s = s.replace(NAME_RE, (m, a, b) => a + ' ' + NAME_HORSE.find(x => x.toLowerCase() === b.toLowerCase()));
  return s.replace(/(^|[.?!] )([a-z])/g, (m, a, b) => a + (a || /^[A-Z]/.test(text) ? b.toUpperCase() : b));      // 문장 첫머리의 Philly → Filly
}
// 앱 번역기에 넣기 전에 쉬운 말로 푼다. 그대로 넣으면 “He's broke now” 를 “파산했다”로, “in foal” 을 “망아지에 있다”로 옮긴다. Claude 에게는 그대로 묻는다
const PLAIN_HORSE = [
  [/\b(is|are|was|were|not|yet|got|get|getting|now|be|isn't|he's|she's) broke\b(?! down| his| her| a\b)/gi, '$1 trained to be ridden'], [/\bbreak(ing)? (yearlings|him|her|them) in\b/gi, 'start$1 to train $2'],
  [/\bin foal to\b/gi, 'pregnant by'], [/\b(is|are|was|she's|back|still|got|get|be|not) in foal\b/gi, '$1 pregnant'], [/\bin foal\b/gi, 'pregnant'], [/\bbarren\b/gi, 'not pregnant'], [/\bfoaled\b/gi, 'gave birth to'], [/\bfoaling\b/gi, 'giving birth'],
  [/\bhe's by (?=[A-Z])/gi, 'his father is '], [/\bshe's by (?=[A-Z])/gi, 'her father is '], [/\b(\w+) is by (?=[A-Z])/g, "$1's father is "], [/\bout of an? (?=[^.,?!]*\bmare\b)/gi, 'and the mother is a '],
  [/\bstakes[- ]winning (\w+)/gi, '$1 that won a major race'], [/\b(graded )?stakes winners?\b/gi, 'winner of a major race'], [/\b(graded )?stakes( races?)?\b/gi, 'major race'],
  [/\bbreezed\b/gi, 'ran a fast workout of'], [/\bbreez(e|es|ing)\b/gi, 'fast workout'], [/\bscoped\b/gi, 'examined the throat of'], [/\bvetted clean\b/gi, 'passed the veterinary examination'], [/\bbucked (his|her) shins\b/gi, 'had sore shins'],
  [/\bcovered (?=[\w, ]*\bmares?\b)/gi, 'was mated with '], [/\bcovers (?=[\w, ]*\bmares?\b)/gi, 'is mated with '], [/\bstud fee\b/gi, 'breeding fee'], [/\bstands and nurses\b/gi, 'paid after a live foal is born'], [/\bbroodmare/gi, 'breeding mare'], [/\bwean(?:ed)? (the |our |his |her |all )?(foals?|babies)\b/gi, 'separate $1$2 from the mother'],
  [/\b(the) reserve\b/gi, '$1 minimum price'], [/\b(his|her|its) reserve\b/gi, '$1 minimum price'], [/\bpost (?=\d|position)/gi, 'gate number '], [/\btoes in\b/gi, 'turns the front hooves inward'], [/\btoes out\b/gi, 'turns the front hooves outward'],
  [/\bfillies\b/gi, 'female horses'], [/\bfilly\b/gi, 'female horse'], [/\bcolts\b/gi, 'male horses'], [/\bcolt\b/gi, 'male horse'], [/\byearlings\b/gi, 'one-year-old horses'], [/\byearling\b/gi, 'one-year-old horse'], [/\btwo-year-olds\b/gi, 'two-year-old horses'], [/\btwo-year-old\b(?! \w*(horse|filly|colt))/gi, 'two-year-old horse'],
  [/\bhip (?:number )?(?=\d)/gi, 'horse number '], [/\b(was|were|is|are|been|got|be) scratched\b(?! (his|her|the|my|by)\b)/gi, '$1 withdrawn'], [/\b(has|have|had|'s got|with) a (really |very )?(big|long|great|good|nice) walk\b/gi, '$1 a long stride'], [/\bkind eye\b/gi, 'gentle look'], [/\bthrough the ring\b/gi, 'through the auction'], [/\b(january|february|march|april|may|june|july|august|september|october|november|december) cover date\b/gi, 'mating date in $1'], [/\bcover date\b/gi, 'mating date'], [/\bbreed (her|him|the mare|them) back\b/gi, 'mate $1 again'],
  [/\b(came back|come back|comes back|is|isn't|was|wasn't|are|not|been|he's|she's|stay|stayed|looks|looked|still|very|perfectly|completely|totally|vetted|jogged|trotted|galloped|walks|walked) sound\b(?!s| asleep| like| advice)/gi, '$1 healthy'], [/\bfetlock(s?)\b/gi, 'ankle joint$1'], [/\bpastern(s?)\b/gi, 'lower leg$1'], [/\b(is|are|was) (he|she|it|the \w+) sound\b/gi, '$1 $2 healthy'], [/\bstifle\b/gi, 'hind knee joint'],
  [/\bweanlings?\b/gi, 'weaned foal'], [/\bgeldings?\b/gi, 'castrated horse'], [/\bhocks\b/gi, 'hind leg joints'], [/\bhock\b/gi, 'hind leg joint'], [/\bfarrier\b/gi, 'person who shoes horses'], [/\bconsignors?\b/gi, 'seller'], [/\bjogging\b/gi, 'trotting'], [/\bfilling\b/gi, 'swelling'],
];
const JOSA_MA = { 은: '는', 이: '가', 을: '를', 과: '와', 으로: '로' };   // 말은 → 마는
const KO_HORSE = [[/조깅(은|이(?!었|에|다)|을|과|으로)?/g, (m, x) => '속보' + (JOSA_MA[x] || '')], [/트로[트팅]/g, '속보'], [/(?:젊은 |어린 )?(?:수컷|남성) 말/g, '수말'], [/(?:젊은 |어린 )?(?:암컷|여성) 말/g, '암말'], [/번식(?:용)? 암말/g, '씨암말'], [/이복 ?(?:자매|누이|여동생|언니)/g, '반자매'], [/이복 ?(?:형제|동생|형)/g, '반형제'], [/펄[롱론]/g, '펄롱'], [/말 번호 (\d[\d,]*)(은|는|이|가|을|를|과|와|으로|로)?(?=[\s.,?!]|에|의|$)/g, (m, n, x) => `${n}번 말${{ 는: '은', 가: '이', 를: '을', 와: '과', 으로: '로' }[x] || x || ''}`], [/(우승|출전|임신|합격|통과|건강|완치|출산|낙찰|훈련) (한|된)(?= [가-힣])/g, '$1$2'], [/(돌아|들어|나아|다가|걸어|뛰어|내려|올라) (왔|갔|오[는고면]|가[는고면]|온 |간 )/g, '$1$2'],
  ...[['거세된', '거세마'], ['(?:1 ?|한 )(?:살|년)(?: 난| 된|짜리|배기)?', '1세마'], ['(?:2 ?|두 )(?:살|년)(?: 난| 된|짜리|배기)?', '2세마']].map(([a, b]) => [new RegExp(a + ' 말(은|이|을|과|으로)?(?=[\\s.,?!]|들|의|에|도|만|입|이|$)', 'g'), (m, x) => b + (JOSA_MA[x] || '')])];
const plainHorse = (en, id) => (isHorse(id) ? PLAIN_HORSE.reduce((s, [re, to]) => s.replace(re, to), en) : en);
const horseKo = (ko, id, en) => {
  if (!isHorse(id)) return ko;
  if (!/\b(father|mother|dad|mom)\b/i.test(en || '')) ko = ko.replace(/아버지/g, '부마').replace(/어머니/g, '모마');   // 풀어 넣은 father·mother 는 말의 부모
  if (/\bgallop/i.test(en || '')) ko = ko.replace(/질주/g, '구보');
  return KO_HORSE.reduce((s, [re, to]) => s.replace(re, to), ko);
};
