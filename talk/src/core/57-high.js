// ───────────────────────── 앱 번역기의 우리말을 높임말로 ─────────────────────────
// 앱 번역기(이 기기 안, 영→한)는 셋에 하나꼴로 반말투로 맺는다: “내가 너를 위해 무엇을 할 수 있니?”, “여기서 멈출 수 없다.”, “나를 따르라.”
//   지어낸 상대 말 2,650문장에서 933문장, 뉴스·강의 605문장에서 294문장이 그랬다 → 문장의 끝과 너·당신·나를 높임으로 고친다. 뜻(누가·무엇을·하는지 묻는지)은 바꾸지 않는다
// Claude 의 번역은 처음부터 높임말이라 여기를 지나지 않는다(35-mt.js 의 mtOwn 만 부른다)
// 영어 귀 트기의 실시간 자막도 이 파일을 함께 쓴다(ear/build.js 가 넣음, sit 'live') → 고치면 두 앱의 시험을 모두 돌릴 것(test/high.txt·unit.js 의 PAIR, ear/test/high.txt)
const hiJ = c => (c.charCodeAt(0) - 0xac00) % 28, hiV = c => Math.floor((c.charCodeAt(0) - 0xac00) / 28) % 21, hiKo = c => /^[가-힣]$/.test(c || '');
const hiSet = (c, k) => String.fromCharCode(c.charCodeAt(0) - hiJ(c) + k), hiVow = (c, v) => String.fromCharCode(c.charCodeAt(0) + (v - hiV(c)) * 28);
const hiLast = (s, f) => s.slice(0, -1) + f(s.slice(-1));       // 끝 글자만 바꾼다

// ── …다 → …ㅂ니다·습니다 ── 받침이 없는 것은 움직임말·그림씨인지 이름씨인지 가려야 한다: 아프다 → 아픕니다, 의사다 → 의사입니다
const HI_VERB = /(?:하|이|르|프|쁘|히|되|힘드|멋지|값지|비싸|아니|흐리|느리|어리|여리|시리|보이|[커꺼켜]지|[어아여]지|(?:^|\s|나|들어|돌아|올라|내려|가져|데려|걸어|다녀|지나|찾아|따라|다가|넘어|뛰어|날아|건너|이어|흘러)[가오]|(?:^|\s)[싸크쓰끄뜨트시세차짜자사서보주되쉬뛰켜펴두내빼매재깨떼베]|(?:만|떠|끝|지|빛|태어|일어|뛰어|드러|벗어|깨어|살아|달아|나타)나|자라|건너|(?:나|앞|맞|일어|돌아|들어|넘어|물러)서|나누|바꾸|[외태채세키피비치지싸깨재데]우|기다리|[걸달빌돌알올내때버]리|마시|[뜨두건]드리|뜨리|그리|계시|드시|모시|(?:가르|부딪|[고마다그거걸미해지놓넘겹합펼외떨닥뭉끼바훔])치|[던만가빠]지|떨어지|[이남넘맡옮챙즐당생숨]기|[느아]끼|[지시삼]키|[멈맞낮갖]추)$/;
const HI_NOUN = /(?:절름발이|고양이|아이|차이|나이|사이|종이|어린이|젊은이|높이|길이|깊이|넓이|놀이|먹이|오이|호랑이|쌍둥이|장르|아버지|망아지|강아지|송아지|(?:이번|다음|지난|매|\d ?|몇|한|두|세|네) ?주|(?:네|열|스무) ?시|\d ?시|(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇|여러|\d) ?가지)$/;
function hiDa(s) {                                       // s 끝의 ‘다’를 뺀 것
  const c = s.slice(-1), a = s.slice(-2, -1);
  if (!hiKo(c)) return s + '입니다';
  const k = hiJ(c);
  if (c === '는' && hiKo(a) && hiJ(a)) return s.slice(0, -1) + '습니다';       // 걷는다, 않는다
  if (k === 4 || k === 8) return hiLast(s, x => hiSet(x, 17)) + '니다';       // 한다 → 합니다, 길다 → 깁니다
  if (k) return s + '습니다';
  return (HI_VERB.test(s) || c === '리' && hiKo(a) && hiJ(a) === 8) && !HI_NOUN.test(s) ? hiLast(s, x => hiSet(x, 17)) + '니다' : s + '입니다';
}
const hiSoft = s => s.replace(/[돕눕줍굽]$/, c => ({ 돕: '도우', 눕: '누우', 줍: '주우', 굽: '구우' }[c]));      // 돕자 → 도웁시다
// ── 시키는 말 → …세요 ── 해체(들어와)나 ‘…라’를 뗀 것(달려, 따르)에서 줄기를 찾아 붙인다
const HI_STEM = { 골라: '고르', 눌러: '누르', 불러: '부르', 서둘러: '서두르', 따라: '따르', 들러: '들르', 잘라: '자르', 발라: '바르', 써: '쓰', 꺼: '끄', 떠: '뜨', 도와: '도우', 놔: '놓' };
function hiStem(w) {
  for (const n of [3, 2, 1]) { const x = w.slice(-n); if (x.length === n && HI_STEM[x]) return w.slice(0, -n) + HI_STEM[x]; }
  const c = w.slice(-1), a = w.slice(-2, -1);
  if (!hiKo(c) || hiJ(c)) return w;
  if (c === '해') return hiLast(w, () => '하');
  if (/[아어]/.test(c) && hiKo(a)) return w.slice(0, -1);
  if (/[켜펴]/.test(c) && !hiKo(a)) return w;                // 불을 켜 → 켜세요(지켜 → 지키세요)
  const v = { 6: 20, 9: 8, 14: 13, 10: 11 }[hiV(c)];         // 달려 → 달리, 와 → 오, 멈춰 → 멈추
  return v == null ? w : hiLast(w, x => hiVow(x, v));
}
function hiAsk(w, en) {
  if (/들어$/.test(w) && /\b(?:listen|hear)/i.test(en) && !/(?:손|팔|머리|고개|다리|발|가방|짐|상자|잔)[을를]? 들어$/.test(w)) return w.slice(0, -1) + '으세요';
  if (/걸어$/.test(w) && /\bwalk/i.test(en)) return w.slice(0, -1) + '으세요';
  return hiBid(hiStem(w), en);
}
function hiBid(s, en) {                                   // s 줄기(하 · 놓 · 만들)
  s = hiSoft(s).replace(/(^|\s)(걷|듣)$/, (m, a, c) => a + { 걷: '걸으', 듣: '들으' }[c]);
  const c = s.slice(-1), k = hiKo(c) ? hiJ(c) : 0;
  if (/(?:^|\s)먹$/.test(s)) return s.slice(0, -1) + '드세요';
  if (/(?:^|\s)있$/.test(s)) return s.slice(0, -1) + (/\b(?:stay|wait|keep|be|remain|hold|sit|stand|lie|hang)\b/i.test(en) ? '계세요' : '있어요');
  if (/(?:^|\s)자$/.test(s)) return s.slice(0, -1) + '주무세요';
  return !k ? s + '세요' : k === 8 ? hiLast(s, x => hiSet(x, 0)) + '세요' : s + '으세요';
}
// ── …자 → …ㅂ시다 ── 의자·여자·혼자 같은 이름씨가 많아 아는 움직임말만
const HI_LET = /((?:^|\s|[가-힣])(?:하|(?:[아어여해와워져려] ?|^|\s|찾아|바라|살펴)보|(?:^|\s|나|들어|돌아|올라|내려|가져|데려|걸어|찾아|따라)[가오]|만나|떠나|일어나|끝내|보내|지내|꺼내|나누|바꾸|멈추|맞추|기다리|마시|달리|돌리|내리|올리|즐기|지키|시키|움직이|모이|줄이|높이|붙이|마치|고치|합치|만들|(?:^|\s)[타사주두서내쉬치자]|(?:^|\s)(?:먹|앉|찍|말|놀|걷|열|닫|듣|웃|잡|놓|넣|믿|잊|씻|읽|찾|받|묻)|(?:붙|사로)잡|둘러앉))자$/;
const hiLet = s => { s = hiSoft(s); const c = s.slice(-1), k = hiJ(c); return !k || k === 8 ? hiLast(s, x => hiSet(x, 17)) + '시다' : s + '읍시다'; };
const hiWill = s => { s = hiSoft(s); const c = s.slice(-1), k = hiJ(c); return (!k ? hiLast(s, x => hiSet(x, 8)) : k === 8 ? s : s + '을') + '게요'; };       // Let me try → 시도할게요
// ── 해체 → …요 ── 문장 끝에서만, 이름씨(영어·올해·노래·샤워·병원)는 건드리지 않게 하나씩(중국어 통역의 KO_RAISE 를 옮겨 다듬은 것)
const HI_YO = new RegExp('(?:(?<![이오피올북동남서손방유견침공한분화])해|(?<![영본국언상단용연문장잉전광숭북민])어|[앉좋많같않작높받팔놀남닫잡찾맞알얕낮깎괜찮]아|몰라|달라|빨라|골라|올라|놀라|잘라|발라|갈라|따라|도와|[눌불둘들]러|만나|떠나|일어나|끝나|비싸|아파|바빠|나빠|고파|커|예뻐|기뻐|슬퍼|(?:^|\\s)(?:써|꺼|떠|사|자|타|서|가|와|봐|나|안 ?가|안 ?나|안 ?와)|둬|놔|춰|켜|펴|(?<![샤파타라하])워|[다버걸열들살돌올내느틀달흘알누질졸매물잘불울팔]려|[가-힣]져|돼|(?:나|들어|돌아|올라|내려|걸어|다녀|가져|데려)[가와]|[마하]셔|[보쓰먹높줄붙]여|내|어때|어떡해|빼|[밝뒤]혀|[지미치]쳐|냄새나|기억나|생각나|가져)$');
const HI_FIX = [                                          // 통째로 굳은 말
  [/(^|\s)고마워$|(^|\s)고맙다$/, '$1감사합니다'], [/(^|\s)미안(?:해|하다)$/, '$1죄송합니다'], [/(^|\s)반가워$|(^|\s)반갑다$/, '$1반갑습니다'], [/(^|\s)축하(?:해|한다)$/, '$1축하합니다'], [/(^|\s)부탁(?:해|한다)$/, q => (q ? '$1부탁드려도 될까요' : '$1부탁드립니다')], [/(^|\s)환영(?:해|한다)$/, '$1환영합니다'], [/(^|\s)(?:알았어|알겠어|알다)$/, '$1알겠습니다'], [/(^|\s)괜찮아$/, '$1괜찮습니다'], [/(^|\s)필요$/, '$1필요합니다'], [/(^|\s)(?:응|그래)$/, '$1네'], [/^아니$/, '아니요'], [/^물론$/, '물론이죠'], [/(^|\s)(?:잘 ?자|좋은 밤)$/, '$1안녕히 주무세요'],
];
const HI_FIRST = { 고마워: '감사합니다', 미안해: '죄송합니다', 축하해: '축하합니다', 조심해: '조심하세요', 안녕: '안녕하세요', 이봐: '저기요', 아니: '아니요', 응: '네', 그래: '네', 좋아: '좋아요', 알았어: '알겠습니다', 물론: '물론이죠', 맞아: '맞아요', 봐: '보세요', 들어봐: '들어 보세요', 잠깐: '잠깐만요', 기다려: '기다리세요', 걱정마: '걱정 마세요', 글쎄: '글쎄요' };       // 쉼표 앞의 한마디
const HI_DO = /^(?:(?:please|just|now|then|okay|ok|so|well|and|first|next|here|if [^,]+|when [^,]+|once [^,]+|after [^,]+),? )*(?:don't |do not |never |always )?(?:please )?(?!(?:do|have) (?:you|i|we|they|he|she)\b)(?:ask|be|add|answer|apply|attach|avoid|bake|bid|boil|breathe|bring|buy|call|check|choose|clean|click|climb|close|come|compare|connect|consider|continue|cook|count|cover|cross|cut|describe|do|download|draw|drink|drop|eat|enjoy|enter|feed|fill|finish|focus|follow|forget|get|give|go|grab|guess|hang|have|heat|help|hold|hop|hurry|imagine|insert|install|join|jump|keep|lead|leave|let|lie|lift|listen|look|loosen|lower|make|meet|mix|move|notice|open|park|pay|peel|pick|picture|plug|pour|press|pull|push|put|raise|read|relax|remember|remove|repeat|rinse|roll|run|say|scan|see|select|send|show|shut|sign|sit|slow|smile|speak|spread|stand|start|stay|step|stir|stop|swipe|take|tap|tell|think|throw|tie|tighten|touch|trust|try|turn|type|unplug|use|visit|vote|wait|walk|wash|watch|wear|write)\b(?! (?:is|are|was|were|will|has|had|can|could|would|should|may|might)\b)/i;      // Help is coming. 은 시키는 말이 아니다
// Trust me, you don't … · Remember, prices go up · Be careful, it's hot 는 앞의 한마디만 시키는 말이다
const HI_CALL = /^(?:(?:and|so|but|now|well|okay|ok|oh|yeah),? )*(?:remember|look|see|listen|wait|hold on|trust me|believe me|guess what|be careful|watch out|come on|think about it|don't worry|relax|imagine|ask yourself)[^,.?!]{0,12}, (.+)$/i;
const HI_THEN = /, (?:and |but |so |then |because )?(?:you|i|we|they|he|she|it|there|this|that|these|those|the|my|your|his|her|our|their|nobody|no one|everyone|everybody|someone)(?:'\w+)? /i;
const hiDo = en => { const m = HI_CALL.exec(en), x = m && m[1].split(' ').length > 2 ? m[1] : en; return HI_DO.test(x) && !HI_THEN.test(x); };
const HI_SUBJ = /(?:^|\s)(?!(?:하는|있는|없는|같은|작은|많은|좋은|높은|많이|같이|높이|깊이|가까이|똑같이) )[가-힣A-Za-z0-9]+(?:은|는|이|가) /;      // 우리말에 임자가 있으면 시키는 말로 고치지 않는다
// 시키는 영어인데 알리는 말로 나온 것(총을 내려놓는다 · 길을 건너다) → …세요. 지난 일·있다·없다·이다는 아니다. 아니면 ''
function hiOrder(s, en) {                                 // s 끝의 ‘다’를 뺀 것
  let m;
  if ((m = /^(.*지) ?않는?$/.exec(s))) return /\b(?:don't|do not|never)\b/i.test(en) ? m[1] + ' 마세요' : '';
  if (/(?:[있없같많좋싫싶않았었였했갔왔됐겠]|[가-힣]이|아니|프|쁘|비싸|빠르|다르|느리)$/.test(s)) return '';
  if (/는$/.test(s)) return hiBid(s.slice(0, -1), en);
  const c = s.slice(-1), k = hiKo(c) ? hiJ(c) : 1;
  if (k === 4) return hiBid(hiLast(s, x => hiSet(x, 0)), en);
  return k || HI_VERB.test(s) && !HI_NOUN.test(s) ? (/[먹앉찾놓닫받읽잡넣씻벗신입걷듣풀돌열들만밀끌불걸팔달털갈말]$/.test(s) || !k ? hiBid(s, en) : '') : '';
}
const HI_MUST = /\b(?:must|have to|has to|had to|should|need|needs|got to|gotta|ought)\b/i;
const HI_BARE = /(?:^|\s)(?:여러분|네|예|아|오|와|음|흠|와우|우와|워|이런|저런|세상에|마이 갓|아이고|안녕|건배|크리스마스|만세|어쨌든|아무튼|그건 그렇고|예를 들어|즉|사실|하지만|그러나|그래서|그리고|또한|먼저|우선|마지막으로|첫째|둘째|셋째|반면에|한편|결국|게다가|말해서)$/;      // 감탄과 이음말에는 ‘요’를 붙이지 않는다
// 문장 하나의 끝. b 부호를 뗀 글, q 물음, en 그 문장의 영어(짝을 모르면 ''), whole 영어가 온전한 한 문장인지(마디에서 끊긴 토막이 아닌지)
// 맨 끝에 덧붙은 부르는 말(…, 마크. · …, 여러분?)과 이음말(…, 그런데.)은 떼어 놓고 그 앞을 맺는다
const HI_VOC = /, (?:[A-Z][a-z]+(?: [A-Z][a-z]+)?|sir|ma'am|madam|doctor|everyone|everybody|folks|guys|all|friends|my friends?|ladies and gentlemen|man|dude|buddy|honey|dear|kids)(?=["”’)]*[.?!]*["”’)]*$)/;
function hiEnd(b, q, en, whole, shout, live) {
  const v = /^(.+), ([^,]{1,16})$/.exec(b);
  if (v && (HI_VOC.test(en) || /^(?:그런데|어쨌든|하지만|그래도|물론|사실)$/.test(v[2]))) return hiEnd(v[1], q, en, whole, shout, live) + ', ' + v[2];
  b = b.replace(/니 까$/, '니까').replace(/([가-힣][아어여]) 다$/, '$1').replace(/([가-힣])는가요$/, '$1나요').replace(/([가-힣]이) 다$/, '$1다').replace(/([가-힣]가) 다$/, '$1 된다').replace(/([가-힣]) 요$/, '$1요').replace(/주주세요$/, '주세요');
  if (/(?:시오|세요|[가-힣]죠)$/.test(b) || /[가-힣](?:니다|니까|시다)$/.test(b) && hiJ(b.slice(-3, -2)) === 17 && !/(?:^|\s)접시다$/.test(b) || /[가-힣]요$/.test(b) && !/(?:필|중|수|소|담|주|동|강|개|조)요$/.test(b)) return b;
  if (/(?:^|\s)예를 들어$/.test(b)) return b;
  for (const [re, to] of HI_FIX) if (re.test(b)) return b.replace(re, (m, a, c) => (typeof to === 'function' ? to(q) : to).replace('$1', a || (typeof c === 'string' ? c : '') || ''));
  if (q || /(?:[가-힣]는가|[가-힣]인가|한가|은가)$/.test(b)) {
    if (/는가$/.test(b)) return b.slice(0, -2) + '나요';
    if (/싶(?:은가|니|냐|어)$/.test(b)) return b.replace(/싶(?:은가|니|냐|어)$/, /(?:^|\s)(?:우리|내|나|제|저|그|그녀|그들)[가는은이] /.test(b) ? '싶은가요' : '싶으세요');
    if (/(?:은|는|이|가) (?:언제|어디|누구|얼마)$/.test(b)) return b + '인가요';
    if (/(?:누구|뭐|무엇|어디|얼마)니까$/.test(b)) return b.slice(0, -2) + '인가요';
    if (/[가-힣] ?줄까$/.test(b) && !/(?:^|\s)(?:그|그녀|그들|누)[가는이은] /.test(b)) return b.replace(/ ?줄까$/, ' 드릴까요');
    if (/것인가$/.test(b)) return b.slice(0, -3) + '건가요';
    if (/[가-힣]가$/.test(b) && hiJ(b.slice(-2, -1)) === 4) return b + '요';                     // 큰가 · 누구인가
    if (/[가-힣][니냐]$/.test(b)) {
      const s = b.slice(0, -1), c = s.slice(-1), k = hiJ(c);
      if (/느$/.test(s)) return s.slice(0, -1) + '나요';
      if (/(?:^|\s)아$/.test(s)) return whole && /\bknow\b/i.test(en) ? s + '세요' : s + '니에요';
      if (/(?:이|거|뭐|누구|어디|얼마)$/.test(s)) return /거$|뭐$/.test(s) ? hiLast(s, x => hiSet(x, 4)) + '가요' : /이$/.test(s) ? hiLast(s, () => '인') + '가요' : s + '인가요';
      if (/[좋많작높낮싫같괜찮넓좁짧얇젊]$/.test(s) && k) return s + '은가요';
      if (/(?:아프|나쁘|바쁘|예쁘|기쁘|슬프|고프|(?:^|\s)크|비싸|빠르|다르|느리|어떠)$/.test(s)) return hiLast(s, x => hiSet(x, 4)) + '가요';
      return s + '나요';
    }
    if (/까$/.test(b)) return b + '요';
  }
  const order = !q && whole && hiDo(en) && !HI_SUBJ.test(b);
  if (order && /[가-힣]다$/.test(b)) { const x = hiOrder(b.slice(0, -1), en); if (x) return x; }
  if (/[가-힣A-Za-z0-9%℃)]다$/.test(b) && !/(?:^|\s)(?:바다|판다|소다|수다)$|(?<!바)보다$|(?<!엄)마다$/.test(b)) { const x = hiDa(b.slice(0, -1)); return q ? x.replace(/니다$/, '니까') : x; }
  if (/(?:^|\s|지 ?)(?:마|말아|마라|말라|말아라)$/.test(b) && /지 ?(?:마|말아|마라|말라|말아라)$/.test(b)) return b.replace(/ ?(?:말아라|마라|말라|말아|마)$/, ' 마세요');
  if (/[가-힣]라$/.test(b) && !/(?:(?:^|\s|우리)나|몰|달|빨|골|올|놀|잘|발|따|갈|콜|한|신|오일러|파|벨|고릴|엄|소|선크)라$/.test(b)) return hiAsk(b.replace(/거라$|라$/, ''), en);       // 달려라 · 따르라. 나라·콜라는 이름씨
  if (/ ?줘$/.test(b)) return b.replace(/\s?줘$/, '').replace(/([가-힣])$/, '$1 ') + '주세요';
  if (/(?:^|\s)보자$/.test(b) && /\bsee (?:you|ya)\b/i.test(en)) return b.slice(0, -2) + '뵙겠습니다';
  if (HI_LET.test(b) || /[가-힣]자$/.test(b) && /(?:^|[?.!,] )(?:let's|let us|let me|shall we)\b/i.test(en)) return /(?:^|, )let me\b/i.test(en) ? hiWill(b.slice(0, -1)) : hiLet(b.slice(0, -1));
  if (/[가-힣]게$/.test(b) && hiJ(b.slice(-2, -1)) === 8) return b.replace(/(^|\s)도와 ?줄게$/, '$1도와드릴게').replace(/(^|[가-힣]) ?줄게$/, (x, a) => (a ? a + ' ' : '') + '드릴게') + '요';
  if (/[가-힣][래걸]$/.test(b) && hiJ(b.slice(-2, -1)) === 8 && !/(?:빨래|갈래|비둘래)$/.test(b)) return b + '요';
  if (/아니야$/.test(b)) return b.slice(0, -1) + '에요';
  if (/[가-힣]이야$/.test(b)) return b.slice(0, -1) + '에요';
  if (/[가-힣]야$/.test(b) && !hiJ(b.slice(-2, -1)) && !/(?:^|\s)(?:시|평|이)야$/.test(b)) return HI_MUST.test(en) && /[해가와봐사자타서돼아어여워져려켜써꺼]야$/.test(b) ? b + ' 합니다' : b.slice(0, -1) + '예요';      // 그게 전부야 · 누구 차례야? / 지금 가야
  if (/구나$/.test(b)) return b.slice(0, -2) + '군요';
  if (/[가-힣]지$/.test(b) && (/는지$/.test(b) || q && hiJ(b.slice(-2, -1)) === 4)) return b + '요';                              // 누가 그런지? · 얼마나 걸리는지
  if ((q || /[렇맞있없했하되았었겠났봤갔왔됐뭐구이않같좋물]지$/.test(b)) && /[가-힣]지$/.test(b) && !/(?:아버|망아|강아|편|잡|돼|휴|먼|반|바|단|토|목적|거|여|의|처|까|이미|메시|패키|소시|페이|마사)지$/.test(b)) return b.slice(0, -1) + '죠';
  if (/(?:[있없했겠같많좋하가오되았었]네|거든|잖아|[하있없되가오]군)$/.test(b) || /[가-힣]데$/.test(b) && hiJ(b.slice(-2, -1)) === 4) return b + '요';
  if (HI_YO.test(b)) return !q && hiDo(en) && !/(?:^|\s)(?:나는|저는|내가|제가|그는|그녀는|우리는|그것은)\s/.test(b) && !/(?:[않없같좋많싫작높낮짧]아|[없었았였했갔왔됐겠]어|아파|바빠|나빠|고파|커|예뻐|기뻐|슬퍼|비싸|어때)$/.test(b) ? hiAsk(b, en) : b + '요';
  // 이게 네 가방이? · 그게 사실? → …인가요
  if (q && whole && /^(?:이게|그게|저게|이건|그건|저건|[이그저]것[은이]) (?:.* )?[가-힣]+$/.test(b) && !/뭐$/.test(b)) return (/이$/.test(b) && hiJ(b.slice(-2, -1)) ? b.slice(0, -1) : b) + '인가요';
  // 끝맺지 않은 짧은 말(지난주부터. · 어디로?)은 ‘요’만 붙인다. 듣는 중에 마디에서 끊긴 토막에는 붙이지 않는다. 자막에서는 묻는 말에만(워싱턴에서 놀라운 반전. 은 그대로)
  if (live && !q) return b;
  if (whole && !shout && hiKo(b.slice(-1)) && b.split(' ').length <= 5 && !HI_BARE.test(b) && !/[가-힣](?:[는은던]|[한된난쁜린른운])$/.test(b)) return b + (/(?:에서?|에게서?|까지|부터|만|도|으?로|처럼|보다|하고|[이그저]렇게|어떻게|언제|어디|누구|왜|정말|바로|빨리|곧|조금|멀리|가까이|나중에|아마|절대|함께|같이|다시|자마자|있도록|라고|이고|면|[가-힣]는)$/.test(b) || !hiJ(b.slice(-1)) ? '요' : '이요');
  return b;
}
// ── 너·당신·나 ── you 는 상황에 따라 손님(가게·호텔·식당·택시·공항)이나 선생님으로. 묻거나 시키는 말에서는 임자를 뺀다. 내 영어의 뜻을 보여 줄 때(mine)는 늘 선생님
// 뉴스·강의 자막(sit 'live', 영어 귀 트기)에서 you 는 듣는 내가 아니다: 여럿에게 하는 말이 뚜렷하면 여러분, 아니면 당신. ‘…할 수 있다·해야 한다’에서는 뺀다
const HI_CROWD = /\b(?:you guys|you all|y'all|(?:all|some|many|most|each|both|none|one) of you|you(?:'re|'ve| are| have) all|before you (?:today|tonight)|everyone|everybody|folks|ladies and gentlemen|fellow \w+|viewers|joining us|tuning in|watching|our (?:website|show|program|broadcast)|(?:my|this|our) channel|subscribe|keep you (?:updated|posted)|homework|assignment|the exam|this chapter|textbook|yourselves)\b/i;
const HI_MAY = /^((?:[^,.?!]{1,14}, |(?:그리고|하지만|그러나|그래서|이제|자|그럼|그러면) )?)(?:당신은|너는|넌) (?=[^,.?!]*(?:수(?:도|는)? ?(?:있|없)|야 ?(?:합|하|한|해|했|할|됩|된)|필요(?:가|는)? ?(?:있|없|합|하)|것이 좋|게 좋|게 될|고 싶|수밖에))/;
const HI_MINE = /^(?:방|객실|가방|짐|수하물|여권|비자|티켓|표|탑승권|좌석|자리|이름|성|성함|생일|주소|전화|이메일|예약|주문|음식|음료|식사|계산서|영수증|카드|신용|돈|차|차량|신발|옷|코트|재킷|안경|노트북|휴대폰|핸드폰|손|왼손|오른손|엄지|손가락|발|발걸음|팔|다리|머리|목|허리|등|배|눈|입|얼굴|혈압|체온|열|상태|통증|증상|몸|건강|체류|여행|휴가|비행|항공편|비행기|일정|계획|목적|일|직업|회사|사무실|연구|발표|보고서|의견|생각|질문|대답|답|결정|선택|도움|영어|한국어|크기|사이즈|취향|시간|잔돈|열쇠|서명|비밀번호|돌아오는|왕복|다음|첫|마지막)/;
function hiWho(s, name, q, ask, en, live) {
  if (live) s = s.replace(HI_MAY, '$1');
  // ‘나는 당신의 재킷을 …’에서 ‘당신의’를 빼면 내 것이 되고, 누구 것인지 묻는 말(Is this your bag?)에서 빼면 묻는 뜻이 없어진다
  const drop = q || ask, keep = live || !drop && (/(?:^|\s)(?:나는|내가|난|저는|제가|우리는|우리가) /.test(s) || /^(?:I|we)\b/i.test(en)) || /\b(?:is|are|was|were) (?:this|that|these|those|it|he|she)\b[^.?!,]*\byour\b|\b(?:this|that|these|those|it|he|she)(?:'s| is| are| was| were)\b[^.?!,]*\byour\b/i.test(en);
  if (/\byour?\b/i.test(en) && !/\bfour\b|4/i.test(en)) s = s.replace(/(^|[^.?!,\s] )(?:네|니) (?=([가-힣]\S*))/g, (m, a, n) => a + (HI_MINE.test(n) && !keep ? '' : name + '의 '));       // 이게 네 암말인가
  return s.replace(/(^|[\s"“(])(?:당신|너)를 위해 /g, '$1').replace(/(^|[\s"“(])(?:당신을|너를|널) (?=도와|돕)/g, '$1')
    .replace(/(^|[\s"“(])당신들(?=[은이을의에과도]|\s)/g, '$1여러분').replace(/(^|[\s"“(])너희(?:들)?(은|는|이|가|을|를|의|과|와|도|만)?(?=[\s,.?!]|에게|한테)/g, (m, a, j) => a + '여러분' + ({ 는: '은', 가: '이', 를: '을', 와: '과' }[j] || j || ''))
    .replace(/(^|[\s"“(])(?:당신의|너의) (?=(\S+))/g, (m, a, n) => a + (HI_MINE.test(n) && !keep ? '' : name + '의 '))
    .replace(/(^|[\s"“(])(?:당신은|당신이|너는|네가|니가) (?=(?:[^\s,.?!]+ ){0,8}[^\s,.?!]*(?:면|때|때는|때마다|동안|동안에|기 전에|[한된난간온운린] 후에|경우|경우에|더라도)[ ,])/g, '$1')      // …하면·…할 때 속의 you 는 듣는 사람을 콕 집는 말이 아니다
    .replace(/(^|[,.] |[면고서] )(?:당신은|당신이|당신께서는?|너는|네가|니가|넌) (?=\S)/g, (m, a) => a + (drop ? '' : name + (/[은는넌]\s$/.test(m) ? '은 ' : '이 ')))
    .replace(/(^|[\s"“(])(?:당신은|당신께서는|너는|넌)(?=\s)/g, `$1${name}은`).replace(/(^|[\s"“(])(?:당신이|당신께서|네가|니가)(?=\s)/g, `$1${name}이`).replace(/(^|[\s"“(])(?:당신을|너를|널)(?=[\s,.?!]|$)/g, `$1${name}을`)
    .replace(/(^|[\s"“(])(?:당신|너)(?:에게|한테|께)(?=[\s,.?!는도만]|$)/g, `$1${name}${name === '당신' ? '에게' : '께'}`).replace(/(^|[\s"“(])(?:당신|너)(과|와|도|만|랑|이라면|라면)(?=[\s,.?!]|$)/g, (m, a, j) => a + name + ({ 와: '과', 랑: '이랑', 라면: '이라면' }[j] || j)).replace(/(^|[\s"“(])당신(?=[입인이처보에]|[\s,.?!]|$)/g, `$1${name}`).replace(new RegExp(`(${name}[이은]) ${name}의 `, 'g'), '$1 ');
}
const HI_ME = [[/(^|[\s"“(])나는(?=\s)/g, '저는'], [/(^|[\s"“(])난(?=\s)/g, '전'], [/(^|[\s"“(])내가(?=\s)/g, '제가'], [/(^|[\s"“(])나를(?=[\s,.?!]|$)/g, '저를'], [/(^|[\s"“(])나의(?=\s)/g, '제'], [/(^|[\s"“(])(?:나에게|내게)(?=[\s,.?!는도만]|$)/g, '저에게'], [/(^|[\s"“(])나한테(?=[\s,.?!는도만]|$)/g, '저한테'], [/(^|[\s"“(])나(와|랑|도|만|보다|처럼|까지)(?=[\s,.?!]|$)(?! (?:있|주|버|야 |보))/g, '저$2'], [/(^|[\s"“(])나 (?=자신|혼자|없이|때문|대신)/g, '저 '], [/(^|[\s"“(])나(?=입니다|예요)/g, '저']];
function hiMe(s) {
  s = s.replace(/(^|, |(?:^|\s)(?:누가|그가|그녀가|그들이|(?:당신|여러분|선생님|손님)[은이]|왜|너머로|여기서?|저기서?|지금|좀|내일|언제|어디서) )날 (?=[가-힣])/g, '$1저를 ');
  for (const [re, to] of HI_ME) s = s.replace(re, (m, a, b, i) => (/나(?:는|도|와|만)$/.test(m) && /(?:[이가을를]|냄새|소리|연기|열|땀|피)$/.test(s.slice(0, typeof i === 'number' ? i : b)) ? m : a + to.replace('$2', typeof b === 'string' ? b : '')));      // ‘연기 냄새가 나는 방’의 나는
  return s.replace(/(\d ?[가-힣]{0,3}|[년월일주간안]) 내(?=\s)|(^|[\s"“(])내(?=\s[가-힣])/g, (m, a, b) => (a ? m : b + '제'));      // 30일 내에 는 그대로
}
// ── 흔한 한마디 ── 영어가 통째로 같을 때만. 말 그대로 옮기면 높임말로 고쳐도 어색한 것(나는 너를 위해 무엇을 할 수 있니 → 무엇을 도와드릴까요)
const HI_SAY = new Map(`what can i do for you|how can i help you|how may i help you|can i help you|may i help you|how can i help|what can i help you with|how can i help you today|what can i do for you today|how may i help you today|is there anything i can help you with=무엇을 도와드릴까요?
hi|hello|hey|hi there|hello there|good morning|good afternoon|good evening=안녕하세요.
how are you|how are you doing|how's it going|hey how's it going|hi how are you|hello how are you|how are you today|how are you doing today|how is everything going|how's everything going=어떻게 지내세요?
how have you been|what have you been up to=그동안 어떻게 지내셨어요?
long time no see|it's been a long time|it's been a while=오랜만이에요.
nice to meet you|it's nice to meet you|good to meet you|pleased to meet you|great to meet you|nice to meet you too=만나서 반갑습니다.
nice to see you|good to see you|great to see you=뵙게 되어 반갑습니다.
nice to see you again|good to see you again|great to see you again=다시 뵙게 되어 반갑습니다.
good night=안녕히 주무세요.
goodbye|bye|bye bye|goodbye now=안녕히 가세요.
see you|see you later|see you soon|see you again|see you around=또 뵙겠습니다.
see you tomorrow=내일 뵙겠습니다.
see you then=그때 뵙겠습니다.
take care|take care of yourself=건강하게 잘 지내세요.
have a nice day|have a good day|have a great day|have a good one|have a nice one=좋은 하루 보내세요.
have a good evening|have a nice evening|have a good night|have a great night|have a nice night=좋은 저녁 보내세요.
have a good weekend|have a nice weekend|have a great weekend=좋은 주말 보내세요.
have a safe trip|have a safe flight|safe travels|have a good trip|have a good flight|have a nice trip|have a nice flight=조심히 가세요.
enjoy your stay|have a nice stay|enjoy your trip=즐겁게 지내다 가세요.
enjoy your meal|bon appetit=맛있게 드세요.
come in|come on in|please come in=들어오세요.
make yourself at home|make yourself comfortable|please make yourself at home=편하게 계세요.
have a seat|take a seat|please have a seat|please take a seat|sit down|please sit down|have a seat please|please be seated=앉으세요.
have a seat wherever you like|sit wherever you like|sit anywhere you like|you can sit anywhere=편하신 자리에 앉으세요.
anything else|is there anything else=그 밖에 또 있으세요?
is that all=그게 다인가요?
will that be all|can i get you anything else|do you need anything else|would you like anything else|is there anything else you need|is there anything else i can help you with=더 필요하신 것 있으세요?
here you are|here you go|there you go|there you are=여기 있습니다.
you're welcome|you are welcome|my pleasure|it's my pleasure|don't mention it|you're very welcome|you're so welcome=천만에요.
no worries|that's okay|that's ok|that's fine|that's all right|that's alright|it's okay|it's ok|it's fine|it's all right|it's alright=괜찮습니다.
don't worry|don't worry about it|please don't worry=걱정하지 마세요.
thank you|thanks|thank you very much|thank you so much|thanks a lot|thanks so much|many thanks=감사합니다.
i'm sorry|sorry|i'm so sorry|i am sorry|i'm really sorry=죄송합니다.
sorry about that|i'm sorry about that|my apologies=그건 죄송합니다.
excuse me|pardon me=실례합니다.
pardon|i beg your pardon=네? 다시 말씀해 주시겠어요?
what=네? 뭐라고 하셨어요?
what else=그 밖에는요?
where=어디요?
what time|at what time=몇 시요?
what for|for what=무슨 일로요?
how come=왜요?
like what=예를 들면 어떤 거요?
who is it=누구세요?
do you|are you|have you|were you|you do|you are=그러세요?
did you|you did=그러셨어요?
can you|could you=하실 수 있으세요?
would you=그러시겠어요?
please come again|come again soon|please come back|please come back again=또 오세요.
hold on|hold on a second|hold on a minute|hold on please|hang on|hang on a second|hang on a minute|just a moment|just a moment please|one moment|one moment please|just a second|just a minute|one second|one minute|give me a second|give me a minute|give me one second|give me a moment|wait a second|wait a minute|please wait a moment=잠시만 기다려 주세요.
bear with me|please bear with me|just bear with me|bear with me for a minute|bear with me for a second|bear with me for a moment=잠시만 기다려 주세요.
thanks for having me|thank you for having me|thanks for having me on|thank you for having me on|thank you so much for having me=초대해 주셔서 감사합니다.
thanks for being here|thank you for being here|thank you so much for being here|thanks for being with us|thank you for being with us|thanks for joining us|thank you for joining us=함께해 주셔서 감사합니다.
take your time|please take your time|there's no rush|no rush|no hurry|there's no hurry=천천히 하세요.
follow me|please follow me|follow me please=저를 따라오세요.
come with me|please come with me|come with me please=저와 함께 가시죠.
right this way|this way|this way please|come this way|come this way please|right this way please|please come this way|come here|come over here=이쪽으로 오세요.
over there|right over there=저쪽이요.
over here|right over here=이쪽이요.
step aside|step aside please|please step aside=옆으로 비켜 주세요.
after you|you first|please go first=먼저 하세요.
go ahead|please go ahead|go right ahead=네, 하세요.
are you sure=확실하세요?
really|is that right|is that so=정말요?
of course|sure|absolutely|certainly|definitely|sure thing|of course you can=물론이죠.
okay|ok|all right|alright|got it|i got it|i understand|understood|will do=알겠습니다.
i see|oh i see|i see i see=그렇군요.
i do|i am|yes i do|yes i am|it is|yes it is=네, 그렇습니다.
i will|yes i will=그렇게 하겠습니다.
i won't=안 그럴게요.
fair enough=일리 있는 말씀이네요.
good point|that's a good point=좋은 지적이세요.
no way=말도 안 돼요.
not really=꼭 그렇지는 않아요.
whatever=아무거나요.
oh no|uh oh|oops=이런.
oh my god|oh my gosh|oh my goodness|my goodness=세상에.
wow|oh wow=와.
whoa=워워.
hmm|hm|um|uh|well=음.
actually=사실은.
listen=들어 보세요.
look=보세요.
sit|sit here=앉으세요.
easy=천천히요.
slow down|please slow down=천천히 하세요.
turn around|please turn around=뒤로 도세요.
allow me|let me do that for you|let me do that=제가 해 드릴게요.
i'd like to introduce myself|let me introduce myself=제 소개를 하겠습니다.
around the corner|it's around the corner|just around the corner|it's just around the corner=모퉁이를 돌면 있습니다.
across the street|it's across the street|just across the street=길 건너편에 있습니다.
that's right|right|exactly|correct|that's correct|you're right|you are right|that's true=맞습니다.
maybe|perhaps=아마도요.
i don't know|i have no idea|no idea|i'm not sure=잘 모르겠습니다.
i think so=그런 것 같아요.
i don't think so=아닌 것 같아요.
me too|same here=저도요.
you too|same to you=선생님도요.
thank you you too|thanks you too=감사합니다. 선생님도요.
good luck|good luck to you=행운을 빕니다.
good job|great job|well done|nice job|you did a great job|you did a good job|good work=정말 잘하셨어요.
be careful|careful|please be careful|watch out|look out=조심하세요.
watch your step|please watch your step|mind your step=발밑을 조심하세요.
that's it|that's all|that'll be all=그게 다예요.
you're all set|you are all set|all set|we're all set|you're good to go|you're good|okay you're good|you are good to go=다 됐습니다.
let's go|shall we|shall we go=가시죠.
let's get started|let's start|let's begin|shall we start|shall we begin|let's get going=시작하시죠.
may i take a look|can i take a look|may i have a look|can i have a look|mind if i take a look=한번 봐도 될까요?
i'll take a look|let me see|let me have a look|let me take a look|let me look at it=한번 볼게요.
i'll check|let me check|let me check that|let me check that for you|let me check for you|let me check on that=확인해 볼게요.
i'll help you|let me help you|let me help|let me help you with that|i can help you with that=제가 도와드릴게요.
i'll think about it|let me think|let me think about it=생각해 볼게요.
i'll be right back|be right back|i'll be back in a minute=금방 돌아올게요.
i'll be right there|i'm coming|i'm on my way=지금 갈게요.
what's wrong|what's the matter|is something wrong|what's going on=무슨 일이세요?
what happened|what happened to you=무슨 일이 있었어요?
what's your name|may i have your name|can i have your name|could i have your name|your name please|can i get your name|may i have your name please|what is your name|can i have your name please=성함이 어떻게 되세요?
can i have your last name|may i have your last name|what's your last name|your last name please|can i get your last name=성이 어떻게 되세요?
where are you from|where do you come from=어디에서 오셨어요?
what do you do|what do you do for a living|what do you do for work|what's your job|what's your occupation|what is your occupation=무슨 일을 하세요?
how old are you=나이가 어떻게 되세요?
where are you staying|where will you be staying|where are you going to stay|where are you going to be staying=어디에서 묵으세요?
how long are you staying|how long will you be staying|how long are you going to stay|how long will you stay|how long do you plan to stay|how long are you going to be here|how long will you be here|how long are you here for=얼마나 계실 예정이세요?
what brings you here|what brings you here today=무슨 일로 오셨어요?
next please|next in line|next in line please=다음 분, 오세요.
for here or to go|is that for here or to go=드시고 가세요, 가져가세요?
how many=얼마나 많이요?
how many nights|for how many nights=몇 박 하세요?
how many days|for how many days=며칠이요?
how much|how much is it|how much is this|how much is that=얼마예요?
how many in your party|how many people|how many are in your party|for how many=몇 분이세요?
are you ready to order|ready to order=주문하시겠어요?
have you decided|did you decide|have you made up your mind|have you made a decision=결정하셨어요?
cash or card|cash or credit|will that be cash or card|cash or charge|how would you like to pay=현금으로 하시겠어요, 카드로 하시겠어요?
where to|where are you headed|where are we going=어디로 가세요?
hop in|get in|jump in|climb in=타세요.
here we are|we're here|we have arrived=다 왔습니다.
it's up to you|that's up to you|up to you|it's your call|your call|it's your decision=편하신 대로 하세요.
you can't miss it=쉽게 찾으실 거예요.
your english is very good|your english is good|your english is great|you speak english very well|you speak good english|your english is excellent|you speak very good english=영어를 아주 잘하시네요.
your korean is very good|your korean is good|you speak korean very well=한국어를 아주 잘하시네요.
that's very kind of you|you're too kind|you're very kind|how kind of you|that's so kind of you=정말 친절하시네요.
how is everything|how's everything|how is everything so far|how was everything|is everything okay|is everything all right|is everything ok|is everything good=다 괜찮으세요?
i'm just kidding|just kidding|i'm kidding|i'm joking=농담이에요.
i'm sorry to hear that|sorry to hear that|that's too bad|too bad|oh that's too bad|what a shame=안타깝네요.
can you hear me|can you hear me okay|can you hear me now=제 말 들리세요?
do you understand|does that make sense|is that clear|did you get that|do you follow me=이해되셨어요?
do you have any questions|any questions|do you have any other questions=질문 있으세요?
sounds good|sounds great|that sounds good|that sounds great|that works|that works for me|that's great|great|perfect|good|very good|excellent=좋습니다.
stop=멈추세요.
wait|please wait=기다려 주세요.
yes|yeah|yep|yes sir|yes ma'am=네.
no|nope|no sir|no ma'am=아니요.
no thank you|no thanks=아니요, 괜찮습니다.
not yet=아직이요.
please=부탁드립니다.
yes please=네, 부탁드립니다.`.split('\n').flatMap(l => { const i = l.lastIndexOf('='); return l.slice(0, i).split('|').map(k => [k, l.slice(i + 1)]); }));
// 상황에 따라 뜻이 갈리는 것. 묻는 말(?)일 때 뜻이 다른 것은 HI_ASK
const HI_ALSO = { 'anything else': '더 필요하신 것 있으세요?', 'is there anything else': '더 필요하신 것 있으세요?', 'is that all': '더 필요하신 것 있으세요?', next: '다음 분, 오세요.' };
const HI_AT = { live: { okay: '좋습니다.', ok: '좋습니다.', 'all right': '좋습니다.', alright: '좋습니다.', next: '다음입니다.', "let's go": '갑시다.', "let's get started": '시작하겠습니다.', "let's start": '시작하겠습니다.', "let's begin": '시작하겠습니다.', 'you too': '마찬가지입니다.', 'same to you': '마찬가지입니다.', 'there you go': '됐습니다.', "we'll be right back": '잠시 후 다시 뵙겠습니다.', 'stay with us': '계속 함께해 주세요.' }, food: { ...HI_ALSO, 'are you ready': '주문하시겠어요?', 'have you decided': '주문하시겠어요?', 'how many': '몇 분이세요?', 'how much': '얼마나 드릴까요?', enjoy: '맛있게 드세요.' }, shop: { ...HI_ALSO, 'how many': '몇 개 드릴까요?' }, hotel: HI_ALSO, air: HI_ALSO, entry: { next: '다음 분, 오세요.' }, health: { next: '다음 분, 오세요.', "what's wrong": '어디가 불편하세요?', "what's the matter": '어디가 불편하세요?' } };
const HI_ASK = new Map(`hello=여보세요?
okay|ok|all right|alright|good|is that okay|is that ok|is that all right=괜찮으세요?
right|exactly|correct=그렇죠?
got it|understood=이해되셨어요?
sure=확실하세요?
all set|you're all set|are you all set=다 되셨어요?
that's it|that's all=그게 다예요?
not yet=아직이요?
it is|is it=그래요?
i do|i am=제가요?
sorry|excuse me|pardon me|i'm sorry=네? 다시 말씀해 주시겠어요?`.split('\n').flatMap(l => l.slice(0, l.lastIndexOf('=')).split('|').map(k => [k, l.slice(l.lastIndexOf('=') + 1)])));
const hiKey = en => squash(en).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function hiSay(en, sit) {
  const k = hiKey(en), q = /\?["”’)]*$/.test(en), v = (q && HI_ASK.get(k)) || (HI_AT[sit] || {})[k] || HI_SAY.get(k) || '';
  return q && !/(?:\?|시죠\.)$/.test(v) ? '' : v;                // Okay? · Right? 를 ‘알겠습니다. · 맞습니다.’로 하지 않는다(Shall we? 는 가시죠)
}

// 부르는 말이 붙은 한마디: Jessica, good to see you. · Thank you, Mark. → 한마디는 정해 둔 말로, 이름은 번역기가 적은 대로. 아니면 ''
function hiCall(b, en, sit) {
  let m, n, k;
  if ((m = /^([A-Z][a-z]+), (.+)$/.exec(en)) && !/^(?:Okay|Ok|Well|Yes|Yeah|No|So|And|But|Now|Then|Right|Oh|Hey|Hi|Hello|Good|Great|Thanks|Sorry|Sure|Look|Listen|Wait|Alright|Please|Actually|Really|Anyway|Here|There|First|Second|Finally)$/.test(m[1]) && (k = hiSay(m[2], sit)) && (n = /^([가-힣]{1,6}), /.exec(b))) return n[1] + ', ' + k;
  if (HI_VOC.test(en) && (k = hiSay(en.replace(HI_VOC, ''), sit)) && (n = /, ([가-힣 ]{1,8})$/.exec(b))) return k.replace(/([.?!])$/, (x, p) => ', ' + n[1] + p);
  return '';
}

const hiCut = s => s.match(/[^.?!…]*(?:[.](?=\d)[^.?!…]*)*(?:[.?!…]+["'”’)\]]*(?=\s|$)|[.?!…]+(?=\S)|$)\s*/g).filter(Boolean);
// ko 앱 번역기의 우리말, en 넣은 영어, sit 상황(자막이면 'live'), mine 내 영어의 뜻인지
function koHigh(ko, en, sit, mine) { try { return hiAll(String(ko || ''), String(en || ''), sit, mine); } catch (e) { return ko; } }
function hiAll(ko, en, sit, mine) {
  const live = sit === 'live', name = live ? (HI_CROWD.test(en) ? '여러분' : '당신') : !mine && /^(?:hotel|food|shop|taxi|air)$/.test(sit) ? '손님' : '선생님', E = squash(en).split(/(?<=[.?!]["”’)]*)\s+/), whole = /^["“(]?[A-Z0-9$]/.test(en) && /[.?!]["”’)]?$/.test(squash(en));
  const known = E.map(x => hiSay(x, sit));
  if (known.every(Boolean)) return known.join(' ').replace(/선생님/g, name);
  let s = squash(ko).replace(/,? 제발(?=[.?!]|$)/g, '').replace(/(^|[.?!] )제발 /g, '$1').replace(/(에게|한테)(?=있[다는습었])/g, '$1 ').replace(/((?:[있없같]|[았었였했갔왔됐겠]|[는한된간온인운진]|습니|것이)다), (?=[가-힣"“])/g, '$1. ').replace(/(^|[\s"“])미안하지만/g, '$1죄송하지만')       // …할 수 없다, 나는… → 두 문장으로
    .replace(/(^|[.?!,] )(나는|저는|우리는|그는|그녀는|그들은|당신은|너는)(?=[가-힣])(?!데|지|군|구|걸)/g, '$1$2 ').replace(/얘들 ?아(?=[ ,.!?]|$)/g, '여러분');                  // 나는하고 싶지만
  if (/\bgood (?:morning|afternoon|evening)\b/i.test(en)) s = s.replace(/(^|[.?!] )좋은 (?:아침|오후|저녁)(?=[,.!]|$| 여러분)/g, '$1안녕하세요');
  if (/\b(?:thank|thanks|appreciate|grateful)\b/i.test(en)) s = s.replace(/([가-힣]) ?줘서(?= (?:정말 |너무 |매우 |대단히 |진심으로 )?(?:감사|고맙|고마))/g, '$1 주셔서');
  const S = hiCut(s), one = S.length === E.length;
  s = S.map((x, i) => {
    const m = /^([\s\S]*?)([.?!…,;:]*["'”’)\]]*\s*)$/.exec(x); let b = m[1], p = m[2]; const e = one ? E[i] : E.length === 1 ? E[0] : '', q = p.includes('?');
    if (one && known[i]) return known[i].replace(/선생님/g, name) + (/\s$/.test(p) ? ' ' : '');
    if (!/[가-힣]/.test(b)) return x;
    const c = one && hiCall(b, e, sit); if (c) return c.replace(/선생님/g, name) + (/\s$/.test(p) ? ' ' : '');
    b = b.replace(/^(["“(]?)([가-힣]{1,3})(?=, )/, (y, a, w) => a + (HI_FIRST[w] || w));
    // 날 믿어, … · 기억해, … : 쉼표 앞의 시키는 한마디
    const h = /^(["“(]?)([^,.?!]{2,16}), (?=\S)/.exec(b);
    if (h && /^[^,.?!]{2,32}, /.test(e) && HI_DO.test(e) && /[가-힣] ?(?:[어아해와춰둬줘려라]|마)$/.test(h[2])) b = h[1] + hiEnd(h[2], false, e.slice(0, e.indexOf(',')), true) + b.slice(h[1].length + h[2].length);
    b = b.replace(/([가-힣]) ?(괜찮아|충분해|좋아|미안해|고마워|조심해|맞아|안 ?돼|몰라|아니야|반가워|않아|다야|거야)(?=, )/g, (y, a, w) => a + ' ' + ({ 다야: '다예요', 거야: '거예요', 미안해: '죄송합니다', 고마워: '감사합니다', 조심해: '조심하세요', 아니야: '아니에요', 반가워: '반갑습니다' }[w] || w + '요'));
    // I'll show you … → 보여 드리겠습니다
    if (/\b(?:I|we)(?:'ll| will|'m going to| am going to| are going to)\b.*\byou\b/i.test(e)) b = b.replace(/([아어여해와워려져겨켜쳐]) ?줄 것(?:이다|입니다)$/, '$1 드리겠습니다');
    // Could you …? → …해 주실 수 있나요 / May I show you? → 보여 드릴 수 있을까요
    if (q) b = b.replace(/([아어여해와워려져겨켜쳐려]) ?줄 수 ?있/g, (y, a) => a + (/\b(?:can|could|will|would) you\b/i.test(e) ? ' 주실 수 있' : /\b(?:can|could|may|shall) (?:I|we)\b/i.test(e) ? ' 드릴 수 있' : ' 줄 수 있'));
    // Can I … for you? → 제가 …할까요?
    if (q && /\b(?:can|could|may|shall) I\b.*\bfor you\b/i.test(e)) b = b.replace(/^(?:내가|제가|나는|저는)? ?((?:너를|당신을) 위해) (.*[가-힣]) 수 ?있(?:니|을까|나요|습니까|는가)$/, (y, a, z) => (hiJ(z.slice(-1)) === 8 ? `제가 ${z}까요` : y));
    const tail = / +$/.exec(b), end = hiEnd(b.trimEnd(), q, e, (one || E.length === 1) && whole, p.includes('!'), live).replace(/([가-힣])거예요$/, (y, a) => (hiJ(a) === 8 ? a + ' 거예요' : y)), ask = /(?:세요|시오|주십시오)$/.test(end) && !q;
    return hiMe(hiWho(end, name, q, ask, e || en, live)) + (tail ? tail[0] : '') + p;
  }).join('');
  return squash(s).replace(/([가-힣])$/, (m, c) => c + (whole ? (/([.?!])["”’)]?$/.exec(squash(en)) || [])[1] || '' : ''));      // 번역기가 빼먹은 끝 부호
}
