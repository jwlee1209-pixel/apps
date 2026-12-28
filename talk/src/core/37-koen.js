// ───────────────────────── 내 우리말 → 영어(인터넷이 없을 때): 묻는 말 가리기, 정해 둔 문장 찾기, 번역기 앞뒤 다듬기 ─────────────────────────
// 길은 둘이고 앞의 것이 이긴다: ① 정해 둔 문장(36-say.js·예시 문구·답 보기 은행)과 같은 말이면 그것 ② 앱 번역기(우리말→영어, 35-mt.js). 번역기가 만든 말은 틀릴 수 있어 사실이 맞는지 견준다(sayDoubt)
// 인식기는 띄어쓰기도 부호도 들쭉날쭉하므로 모두 붙인 글(koKey)로 견주고, 번역기에는 물음표를 달아 넣는다(없으면 “바꿀 수 있어요”를 “You can change”로 옮긴다)
// 중국어 통역(kouyi/src/core/39-say.js)의 방법을 영어에 맞춰 옮긴 것

// ── 우리말 수 → 숫자: 삼백이십 → 320, 오만 → 50000, 두 명 → 2명 ──
const KD = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 }, KU = { 십: 10, 백: 100, 천: 1000 };
const KN = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 네: 4, 넷: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 }, KT = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50 };
function sinoNum(s) {
  if (/^[영공일이삼사오육륙칠팔구]+$/.test(s)) return +[...s].map(c => KD[c]).join('');
  let sum = 0, part = 0, d = null;
  for (const c of s) {
    if (c in KD) { if (d !== null) return null; d = KD[c]; } else if (c in KU) { part += (d === null ? 1 : d) * KU[c]; d = null; } else if (c === '만') { sum += (part + (d || 0) || 1) * 10000; part = 0; d = null; } else return null;
  }
  return sum + part + (d || 0);
}
const NATIVE = '(?:열한|열두|열세|열네|(?:열|스물|서른|마흔|쉰)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|한|두|세|네|석|넉|다섯|여섯|일곱|여덟|아홉|열|스무|서른|마흔|쉰)';
const nativeNum = s => { const m = /^(열|스물|스무|서른|마흔|쉰)?(.*)$/.exec(s); return (m[1] ? KT[m[1]] : 0) + (m[2] ? KN[m[2]] || 0 : 0); };
const NAT_UNIT = '개월|개|명|분|사람|병|잔|컵|장|그릇|공기|인분|접시|켤레|벌|대|마리|박|주일|주|달|캔|상자|봉지|줄|군데|가지|권|시간|시|번째|번|정거장|살|두|바퀴|펄롱|알(?=씩|을 |만 |이 |도 | |$)', SINO_UNIT = '달러|센트|원|만|일|월|년|층|번|호|분|초|킬로미터|킬로그램|킬로|미터|센티미터|센티|그램|세|퍼센트|프로|인분|인실|박|개월|주|등|착|마신|두|도|시간|시|마일|피트|인치|파운드|펄롱|핸드|살|개|명|마리|장|대|권|경주';
const DAYS_KO = { 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 열흘: 10, 보름: 15 };
// 수로 바꾸면 안 되는 말: 오세요·사세요(5세·4세), 이분(2분), 이번(2번), 이 번호, 한 번 해 볼게요, 천만에요, 구두·공원·사원(9두·0원·4원). 한 글자 수는 헷갈리지 않는 단위이거나(삼 층), 띄어 쓴 삼~구(오 분, 삼 주 뒤)일 때만
const SINO = '[일이삼사오육륙칠팔구십백천만영공]', SINO_SAFE = /^(?:달러|센트|년|층|킬로미터|킬로그램|킬로|미터|센티미터|센티|그램|퍼센트|프로|인분|인실|박|개월|등|마신|마일|피트|인치|파운드|펄롱|핸드|경주)$/;
const oneNum = (n, u, gap, rest) => /^[십백천]$/.test(n) || SINO_SAFE.test(u) && !(n === '이' && u === '경주') && !(u === '등' && n === '이' && !/^(?:으로|을|했|안에|이에요|이었)/.test(rest)) || u === '월' && !/^[공영]/.test(n) || u === '분' && /^[일이]$/.test(n) && /^\s?\S+\s?초/.test(rest) || gap && (/^[삼오육칠팔]$/.test(n) && /^(?:분|일|번|호|시|초|도|세)$/.test(u) || /^[이삼사오육칠팔]$/.test(n) && u === '주' && /^\s?(?:정도|동안|뒤|후|전|안에|쯤|만에|간|째|더|걸|있|$)/.test(rest));
// 인식기가 소리대로 적거나 틀리게 적은 것을 먼저 고친다: 쪼금 → 조금, 거에요 → 거예요
const numKo = t => String(t || '').replace(/쪼끔|쪼금|쬐끔|조끔/g, '조금').replace(/몇일/g, '며칠').replace(/됬/g, '됐').replace(/거에요/g, '거예요').replace(/([할될갈올볼줄살먹을앉찾받낼쓸])께요/g, '$1게요')
  .replace(/(^|[\s,.(~])(이틀|사흘|나흘|닷새|엿새|열흘|보름)(?!달)/g, (m, h, d) => `${h}${DAYS_KO[d]}일`)
  .replace(/(\d),(?=\d{3})/g, '$1').replace(/(^|\s)유월(?=\s|에|은|이|부|까|$)/g, (m, h) => h + '6월').replace(/(^|\s)시월(?=\s|에|은|이|부|까|$)/g, (m, h) => h + '10월')
  .replace(new RegExp(`(^|[\\s,.(~])(${NATIVE})\\s?(${NAT_UNIT})(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, u) => (n === '한' && /^(?:번|분|시|대|주|장)$/.test(u) ? m : `${h}${nativeNum(n)}${u}`))
  .replace(new RegExp(`(^|[\\s,.(~])(${SINO}*[십백천만]) (?=${SINO}+\\s?(?:${SINO_UNIT}))`, 'g'), '$1$2')
  .replace(new RegExp(`(^|[\\s,.(~])(${SINO}+)(\\s?)(${SINO_UNIT})(?!세?요|호\\s|천)(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, gap, u, at, all) => { const rest = all.slice(at + m.length); if (u === '일' && !gap && /[십백천]$/.test(n) && !/^\s?(?:동안|간|전|후|뒤|에|까지|부터|쯤|정도|만에|걸|있|이나|씩|째)/.test(rest)) return h + (sinoNum(n) + 1); const v = sinoNum(n); return v === null || /^천만$/.test(n + u) || n.length === 1 && !oneNum(n, u, gap, rest) ? m : `${h}${v}${u}`; })
  .replace(/(^|\s)([일이삼사오육칠팔구]?[백천만][일이삼사오육칠팔구십백천]*|[이삼사오육칠팔구]십[일이삼사오육칠팔구]?)(?=\s?(?:있|정도|사이즈|신어|이요|이에요|짜리|부터|까지|으로|로 |은요|만 |$)|에 ?[일이삼사오육칠팔구]십)/g, (m, h, n) => { const v = n.length > 1 ? sinoNum(n) : null; return v === null || /^(?:만일|천만|백만|이백만)$/.test(n) ? m : h + v; })
  .replace(/(\d+)만\s?(\d{1,4})(?=\D|$)/g, (m, a, b) => String(+a * 10000 + +b)).replace(/(\d+)만(?=\s?(?:달러|원|명|마리|두|킬로|마일))/g, (m, a) => a + '0000')
  .replace(/(\d+)\s+(?=(?:달러|센트|원|시|분|일|월|층|번|호|명|개|병|잔|장|박|인분|킬로|그램|시간|그릇|마리|두|만|천|%|퍼센트|살|세)(?![가-힣]*\d))/g, '$1');

// ── 문장으로 나누기 ── 부호, 그리고 인식기가 부호를 빼먹은 ‘…요 …’ ‘…다 …’. 필요·중요·담요의 ‘요’는 끝이 아니다
const koParts = t => squash(t).replace(/([.?!])(?!(?<=\d\.)\d)\s*(?=\S)/g, '$1\n').replace(/((?:(?<![필중주담소수개동])요|니다|[습입합됩갑옵십봅줍납랍립]니까|죠))\s+(?=[가-힣\d]{2,}(?:\s|$|[.?!]))/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean)
  .reduce((out, x) => { const last = out[out.length - 1]; if (last && /^(?:저는|제가|근데|그런데|그래서|있잖아|저기|그게|그러면|그럼|일단|혹시)요$/.test(last)) out[out.length - 1] = last + ' ' + x; else out.push(x); return out; }, []);

// ── 이음말에서 나누기 ── 작은 번역기는 두 마디로 이어진 긴 말에서 앞마디를 통째로 빠뜨리거나 뒤섞는다(발목이 부어서 쉬게 하고 싶어요 → I'd like to rest the horse). 까닭·맞섬으로 이어진 곳에서 끊어 따로 옮긴다
// 차례를 잇는 ‘…서’(가서 보세요, 앉아서 기다릴게요, 사진을 찍어서 보내 주세요)와 ‘…면’, 인사(와 주셔서 정말 감사합니다)는 끊지 않는다. 짧은 앞마디와 묻는 말이 든 앞마디(뭘 먹었는데 배가 아파요)도 그대로 둔다
const KO_THEN = /(?:^|\s)(?:\S*(?:들어|나|올라|내려|돌아|걸어|뛰어|찾아|다녀|데려|가져)?(?:가|와)|만나|\S*앉아|서|타|내려|걸어|일어나|찾아|써|모아|사|\S*열어|\S*닫아|꺼내|골라|잘라|구워|익혀|볶아|섞어|나눠|합쳐|기다려|전화해|확인해|연락해|신청해|\S*(?:위|대|통|관|비|의|인|계속)해|따라|이어|건너|눌러|올려|놓아|두어|둬|봐|입어|신어|적어|모셔|불러|빌려|정리해|포장해|계산해|준비해|주문해|처음으로 해|혼자 해|다시 해|잘해|다 해|\S*고 나)$/;
const KO_COME = /(?:비|눈|손님|연락|전화|메일|소식|기침|잠)(?:가|이)? ?(?:\S+ )?(?:와|안 와)$|(?:안|못) (?:나|들어|돌아|가져)?와$/;      // 비가 와서, 가방이 안 나와서
// 이미 일어난 일이면 지난 일로(버스를 놓쳐서 → 놓쳤어요). 받침 없는 끝 글자에 ㅆ을 붙인다
const KO_DONE = /(?:져|놓쳐|다쳐|버려|뜨려|막혀|부어|삐어|데어|체해|취소돼|지연돼|연기돼|바뀌어|고장 ?나|잘못돼|멈춰|도둑맞아|(?:두고|놓고|안|못) (?:나|가져)?와|못 자|(?:아침|점심|저녁|밥|약|아무것도|하나도|제대로)(?:을|를|도)? (?:\S+ )?못 먹어|생겨|끊겨|도착해|끝나|늘어|줄어|잃어|잊어|틀려|쏟아|엎질러|(?:값|가격|요금|비용|환율)이 (?:\S+ )?올라|(?:감기|독감|몸살|장염|병)에 걸려)$/, KO_PAST = /(?:^|\s)(?:어제|그제|그저께|아까|방금|지난 ?\S+|작년|전에|어젯밤)(?:에|에는|부터)?\s/;
// 뒷마디가 지난 일이면 까닭도 지난 일로 옮긴다(늦게 도착해서 놓쳤어요 → 늦게 도착했어요. 놓쳤어요). 앞날·늘 그런 것·타고난 것은 그대로
const KO_STILL = /(?:^|\s)(?:다음|내일|모레|이따|곧|앞으로|지금|요즘|매일|매주|항상|늘|원래|평소)|(?:알레르기|알러지|채식|당뇨|천식|고혈압|임신|영어|한국어|[가-힣]+말)(?:이|가|를|을|은|는)?\s/;
const hasSs = c => (c.charCodeAt(0) - 0xAC00) % 28 === 20 && !/[있겠]/.test(c);
const koPast = s => { const m = /^(?:\S+ )*?\S*?([가-힣])(?:는데|지만|고|으니까)(?= )/.exec(s) || /([가-힣])(?:어요|어|습니다|습니까|지요|죠|네요|거든요|더라고요|는데요|나요)[.?!]?$/.exec(s); return !!m && hasSs(m[1]); };
// 까닭이 되는 말(못·안·없다·…야 해서·이미 일어난 일). 이것이 아니면서 ‘…을 …서’이고 뒷마디가 지난 일이 아니면 차례다
const KO_WHY = /(?:^|\s)(?:못|안) |못해$|없어$|몰라$|모자라$|싫어|필요해$|야 (?:해|돼)$/, KO_THANK = /^(?:(?:정말|진짜|너무|참|대단히|진심으로|다시 한번|오늘|모두|여러모로) ?)*(?:고마|고맙|감사|죄송|미안|반가|반갑|기뻐|기쁘|기쁩|영광|행복|다행|즐거)/;
const pastOf = w => { const c = w.charCodeAt(w.length - 1); return (c - 0xAC00) % 28 ? w : w.slice(0, -1) + String.fromCharCode(c + 20); };
const KO_SS = '없' + Array.from({ length: 399 }, (_, i) => String.fromCharCode(0xAC00 + i * 28 + 20)).filter(c => c !== '겠').join('');      // 받침 ㅆ으로 끝난 글자 모두(았·었·했·갔·꿨…)와 없
const KO_SSN = new RegExp(`[${KO_SS}]$`), KO_SSE = new RegExp(`[${KO_SS}]으$`);
const KO_BE = /^(?:여기|거기|저기)는$/;
const KO_NDE = [[/싶은$/, '싶어'], [new RegExp(`([겠${KO_SS}])는$`), '$1어'], [/아픈$/, '아파'], [/바쁜$/, '바빠'], [/([가-힣]*)(?:좋|많|작|짧|괜찮|같|높|낮|얇|밝|맑)은$/, m => m.slice(0, -1) + '아'], [/늦은$/, '늦어'], [/(?:적|싫|넓|깊|젊|늙)은$/, m => m.slice(0, -1) + '어'], [/비싼$/, '비싸'], [/큰$/, '커'], [/건$/, '거예'], [/(\S)인$/, '$1이에'], [/맞는$/, '맞아'], [/모르는$/, '몰라'], [/하는$/, '해'], [/가는$/, '가'], [/되는$/, '돼'], [/드는$/, '들어'], [/필요한$/, '필요해'], [/급한$/, '급해'], [/피곤한$/, '피곤해']];
const ndeTo = w => { for (const [re, to] of KO_NDE) if (re.test(w)) return w.replace(re, to); return ''; };
function clauseKo(ko) {
  const out = [];
  let rest = squash(ko);
  for (let i = 0; i < 3; i++) {
    let hit = null;
    for (const m of rest.matchAll(/(\S*[가-힣])(서|는데|데|지만|고|니까)(?: 그런데| 그러는데)? (?=\S+ \S)/g)) {
      const head = rest.slice(0, m.index), w = m[1], all = head + w, last = w.slice(-1);
      if (all.replace(/\s/g, '').length < 4 || KO_WH.test(' ' + all) && !KO_WH_NOT.test(' ' + all + ' ')) continue;
      const tail = rest.slice(m.index + m[0].length), was = koPast(tail);
      let a = '', link = '';
      if (m[2] === '서') { if (/(?:거|이)라$/.test(w)) a = head + w.slice(0, -2) + (w.endsWith('거라') ? '거예요' : '이에요'); else if (/[아어여해워와봐줘져쳐려켜펴겨러라커꺼써떠퍼파짜싸싼가나차돼뻐빠퍼파혀셔쪄]$/.test(last) && (KO_COME.test(all) || !KO_THEN.test(all)) && !KO_THANK.test(tail) && (was || KO_DONE.test(all) || KO_WHY.test(all) || !/[을를] (?:\S+ )?\S+$/.test(all))) a = (KO_DONE.test(all) || KO_PAST.test(' ' + all) || was && !KO_STILL.test(all + ' ') ? pastOf(all) + '어' : all) + '요'; } else if (m[2] === '는데' || m[2] === '데') { const x = ndeTo(m[2] === '는데' ? w + '는' : w); if (x) a = head + x + '요'; } else if (KO_SSN.test(last) || m[2] === '고' && /싶$/.test(w)) { a = all + '어요'; link = m[2] === '지만' ? 'But' : ''; } else if (m[2] === '니까' && KO_SSE.test(w)) a = all.slice(0, -1) + '어요';
      if (!a) continue;
      if (/^(?:(?:어제|아까|방금|지난 ?\S+|아침에|여기서|거기서) )*(?:산|받은|주문한|예약한|빌린|가져온|고른) \S+이에요$/.test(a)) a = '이건 ' + a;      // 어제 산 셔츠인데
      hit = { ko: a, link, at: m.index + m[0].length };
      break;
    }
    if (!hit) break;
    out.push({ ko: hit.ko + '.', link: hit.link }); rest = rest.slice(hit.at);
  }
  if (!out.length) return null;
  if (out.some(x => /(?:^|\s)열이? ?(?:나|났|있)/.test(x.ko))) rest = rest.replace(/^(?=(?:(?:아직도?|계속|잘) )?안 (?:내려가|떨어져))/, '열이 ');      // 열이 나서 약을 먹었는데 안 내려가요
  out.push({ ko: rest, link: '' });
  // ‘이 연구는 작년에 시작했는데 내년에 끝나요’: 뒷마디에 임자가 없으면 앞의 ‘…는’을 이어 준다. 부탁·전하는 말·상대에게 묻는 말은 그대로
  const top = /^((?:(?:이|그|저|우리|저희|제) )?[가-힣]*[가-힣](?:은|는|건)) /.exec(out[0].ko), head = top && !/(?:오늘|어제|내일|지금|아까|요즘|이번|다음|지난|올해|작년|내년|에|서|로|때|면|고|지|사실|원래|보통|처음|나중)\S{0,2}(?:은|는)$/.test(top[1]) && (!KO_BE.test(top[1]) || /^(?:저|나|우리|저희)는$/.test(top[1])) ? top[1] : '';
  if (head) for (const x of out.slice(1)) if (!KO_SUBJ.test(x.ko) && !KO_ME.test(' ' + x.ko) && !koMood(x.ko).q && !/(?:주세요|주시\S*|주실\S*(?: \S+){0,2}|십시오|하세요|부탁\S*|[달대래]요|래요|라고 \S+|다고 \S+|시나요|세요|셨어요|까요)[.?!]?$/.test(x.ko)) x.ko = `${head} ${x.ko}`;
  return out.map((x, i) => ({ ko: x.ko, lead: i ? out[i - 1].link : '' }));
}

// ── 묻는 말인지 ── { q 1 묻는 말·0 아닌 말, sure 끝맺음만 보아도 확실한지 }. 앱들에 적어 둔 우리말 6,183문장으로 재면 확실한 것은 98.5%, 짐작한 것은 85%가 맞다
const KO_WH = /(?:^|\s)(?:어디|어딜|언제|얼마|얼만|몇|무엇|무슨|무얼|뭐|뭘|뭔|왜|어떻게|어떡해|어떤|어떨|어떠|어때|누구|누가|누굴|어느|어쩌|어쩐|웬)/;
const KO_WH_NOT = /(?:^|\s)(?:뭐 ?좀|뭐든|뭔가|누군가|누구나|누구든|언젠가|언제든|언제나|어딘가|어디든|어디서든|얼마든|얼마 ?전|얼마 ?안|왜냐|어떻게든|어떤 ?때는|몇 ?가지|몇 ?군데|몇몇|몇 (?:번|개|달|주|년|시간|분|명|사람|마리|두)(?:은|만|쯤|정도|씩|이나|을|를)?\s(?!\S*(?:요|까|죠)$)|무슨 일이 있어도|어느 정도|(?:어디|언제|왜|무엇|뭐|누구|어떤|어떻게|얼마)\S*(?:\s\S+){0,3}?\s?(?:지|건지|는지|은지|인지|을지|할지)(?:는|를|도)?\s?(?:모르|몰라|궁금|알려 ?주|말해 ?주|말씀해 ?주|설명해 ?주|보여 ?주|적어 ?주|확인해))/;
const KO_ME = /(?:^|\s)(?:저|저는|전|제가|저도|저만|나는|난|내가|나도|우리|우리는|우리가|저희|저희는|저희가|저희도)(?=\s|$)/;
const KO_ASK = [/까요?$/, /[가-힣](?<!(?:^|\s)하)나요$/, /[가-힣]셨나요$/, /(?:[을를이가도] |[어아]서 |게 |고 )\S+나요$/, /(?<!거)냐$/, /(?:있|없|했|갔|왔|하|되|맞|같|좋|싶|았|었|겠)니$/, /(?:[은는인한던쁜픈큰긴먼싼운른린간온단]가|건가|던가)요?$/, /(?:(?:하시|되시|가시|오시|보시|드시|으시|이시|계시|주시)|[하있없했겠았었되])나요?$/, /[을할갈볼줄올살될릴실]래요?$/, /시겠(?:어요|습니까)$/, /시겠어$/, /신가요?$/, /(?:어때|어떠세|어떠신가|어떠셨어|어떨까|어떡하죠|어떡해)요?$/];
const KO_TELL = [/(?:주세요|십시오|부탁(?:해요|합니다|드려요|드립니다|드릴게요|할게요)|니다|게요|네요|거든요|군요|구나|더라고요|더라구요|잖아요|싶어요|싶은데요|같아요|합시다|갑시다|봅시다|시죠|야겠어요|려고요|려구요|고요|든요)$/, /(?:모르겠어요|몰라요|못 (?:해요|먹어요|들었어요|찾겠어요|가요)|안 (?:맞아요|돼요|나와요|열려요|닫혀요|켜져요|보여요|들려요|와요|먹어요|마셔요))$/];
const KO_STATE = /(?:있으|없으|계|아|모르|괜찮으|좋으|바쁘|필요하|좋아하|싫어하|원하|아프|힘드|피곤하|배고프|배부르|불편하|편하|이|되|사|기억하|생각하|추우|더우|많으|어떠|궁금하|지내|들리|보이)(?:세요|신가요|시죠|시지요)$/;
const KO_HAVE = /(?:버릇|습관|증상|기록|부상|이력|전적|예약|알레르기|알러지|약속|일|문제|질문|부탁|병|통증|염증|절음|파행|부기|열감|기침|골절|상처|열|회의|아들|딸|아이|애|형|누나|언니|오빠|동생|가족|친구|경험|계획|생각|관심|고민|일정|말씀|보험|혈압|당뇨|천식|지병|상처|흠|이상|벌레|소음|얼룩|구멍|흠집|머리카락|먼지|곰팡이|차이|이유|사정|건|게|편|수술|여행|집|한국)(?:이|가|은|는|도)?(?: \S+){0,2} ?있어요$/;
// 끝나요·떠나요·만나요: ‘…나요’로 묻는 꼴이 아니라 ‘나’로 끝나는 움직임말이다(내일 떠나요 → Do you leave ✗)
const KO_NA = /(?:끝|만|떠|일어|태어|늘어|살아|자라|벗어|깨어|혼|화|겁|신|빛|생각|기억|고장)나요$/;
function koMood(t) {
  const s = squash(t), b = s.replace(/[.!?~…]+$/, ''), is = (q, sure) => ({ q, sure });
  if (/[?？]\s*$/.test(s)) return is(1, true);
  if (/[.!]\s*$/.test(s)) return is(0, true);
  if (/^(?:안녕하세요|안녕히 ?(?:계세요|가세요)|여보세요|건강하세요|수고하세요)$/.test(b)) return is(0, true);
  if (KO_TELL.some(r => r.test(b))) return is(0, true);
  if (KO_NA.test(b) && !(KO_WH.test(' ' + b) && !KO_WH_NOT.test(' ' + b))) return is(0, false);
  if (KO_ASK.some(r => r.test(b))) return is(1, true);
  if (/거 ?아니(?:에요|예요|야|죠|지요|었어요)$/.test(b)) return is(KO_ME.test(' ' + b) ? 0 : 1, false);
  if (/(?:^|\s)(?:몇|얼마나|며칠)\s?.*야 ?(?:해요|돼요|하죠|되죠|합니까|됩니까)$/.test(b)) return is(1, true);
  const w = ' ' + b;
  if (KO_WH.test(w) && !KO_WH_NOT.test(w)) return is(1, /(?:요|죠|지|야|니|데|어|아|해|돼|까|나|가|냐|래)$/.test(b));
  if (/(?:고생|수고|애|잘|돌아가)\s?(?:하|쓰)?셨어요$/.test(b)) return is(0, true);
  if (/셨(?:어요|죠|지요)$/.test(b) || KO_STATE.test(b) && !/(?:감사|죄송|건강|안녕|행복)/.test(b)) return is(1, true);
  if (/(?:^|\s)며칠(?:이나|동안| 동안|간)?\s/.test(w) && !/(?:지|한) 며칠|며칠 ?(?:전|뒤|후|만|있다|안|됐)/.test(w) && !/(?:게요|있었어요|[았었했]어요)$/.test(b)) return is(1, false);
  if (/세요$/.test(b)) return is(0, true);
  if (/실 수 있(?:어요|죠|습니까)$|[시신] 거(?:예요|에요|죠)$/.test(b)) return is(1, true);
  const me = KO_ME.test(w);
  if (/실 거(?:예요|에요|죠)$/.test(b) && !me) return is(1, false);
  if (/\s?수 (?:있|없)(?:어요|죠|어)$/.test(b)) return is(me ? 0 : 1, false);
  if (/(?:도|면) ?(?:돼요|되죠|되요|돼|괜찮아요)$/.test(b)) return is(1, !me && /도 ?(?:돼요|되요|돼|괜찮아요)$/.test(b));
  if (/(?:때문에|려고|위해서?|[아어해]서|제가|라서) .*(?:는|은|된|인|던|한|산|간|온|본|쓴) ?거(?:예요|에요|죠)$/.test(b) || /^(?:이건|그건|저건|(?:이|그|저) \S+[은는])\s.*[가-힣] ?거(?:예요|에요)$/.test(b)) return is(0, false);
  if (/^(?:이거|이게|그거|저거|여기|(?:이|저) \S+)\s.*(?:는|은|된|인|던) ?거(?:예요|에요|죠)$/.test(b) && !me) return is(1, false);
  if (/(?:맞아요|맞죠|맞지요|그렇죠|그죠)$/.test(b)) return is(/^(?:네|예|아)?\s?(?:맞아요|그렇죠|그죠|맞죠)$/.test(b) ? 0 : 1, false);
  if (/(?:적|경험)(?:이|은|도)? ?(?:있|없)(?:어요|죠)$/.test(b)) return is(me ? 0 : 1, false);
  if (/(?:\d+|(?:^|\s)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)) ?(?:개|명|마리|두|군데|곳|분|장|대|가지|번|시간)(?:이|가|은|는|나)? ?있어요$/.test(b) && !me) return is(/^(?:방|표|자리)/.test(b) ? 1 : 0, false);
  if (/있(?:어요|죠)$/.test(b)) return is(me || /여기 ?있어요$|(?:고|[져어아해혀려]) ?있어요$|에(?:서)? ?있어요$/.test(b) || KO_HAVE.test(b) ? 0 : 1, false);
  return is(0, false);
}
// 번역기에 넣을 문장: 끝에 부호를 단다
const koEnd = s => (/[.?!]$/.test(s) ? s : s.replace(/[,~…]+$/, '') + (koMood(s).q ? '?' : '.'));

// ── 우리말을 한 꼴로(견주기용): 채움말을 빼고 끝맺음을 모은다. …주실래요·주시겠어요 → 주세요 ──
const KO_FILL = /^(?:(?:저기요?|음+|어+|아+|그|혹시|네|예|자|사장님|선생님|기사님|여기요)[\s,.]+)+(?=.)/;
const KO_ENDS = [
  [/(?:주십시오|주실래요|주시겠어요|주시겠습니까|주실수있(?:어요|나요|을까요|습니까)|주시면(?:돼요|됩니다|감사하겠습니다|안될까요|안돼요|좋겠어요|좋겠습니다)|줄래요|줄수있(?:어요|나요|을까요)|줘요?|주셔요|주시죠|주시기바랍니다)$/, '주세요'],
  [/(?:부탁해요|부탁합니다|부탁드려요|부탁드립니다|부탁드릴게요|부탁드려도될까요|부탁할게요)$/, '주세요'],
  [/어디(?:에|에서)?(?:있(?:어요|나요|습니까|죠|을까요|는지(?:알려주세요|아세요)?)|예요|에요|입니까|인가요|인지(?:알려주세요|아세요)?|죠|야|있어|요)?$|어딘가요$|어딥니까$|어딨어요$/, '어디예요'],
  [/얼마(?:예요|에요|입니까|인가요|죠|야|나해요|나하나요|요)?$|얼맙니까$/, '얼마예요'],
  [/(있|없|맛있|재미있)(?:나요|습니까|으세요|으신가요|을까요|죠|습니다|는데요|네요|어|으십니까)$/, '$1어요'],
  [/(?:될까요|되나요|됩니까|되죠|돼|되겠습니까|될지요|되요|(?<=[도면]|^)(?:괜찮을까요|괜찮나요|괜찮아요|괜찮습니까|괜찮으세요))$/, '돼요'],
  [/괜찮(?:을까요|나요|습니까|습니다|으신가요|죠|은가요)$/, '괜찮아요'],
  [/싶(?:습니다|은데요?|네요|어|었어요|거든요)$/, '싶어요'],
  [/(?:이에요|이예요|예요|에요|입니다|인데요?|이요|입니까|인가요|이죠|이야|이라고합니다|이라고해요|일까요)$/, '예요'],
  [/(?:할게요|하겠습니다|할께요|하려고요|하려고합니다|하려고해요|할거예요|할겁니다)$/, '할게요'],
  [/(하|가|되)(?:나요|죠)$/, (m, a) => ({ 하: '해요', 가: '가요', 되: '돼요' })[a]],
  [/합니까$|합니다$/, '해요'], [/갑니까$|갑니다$/, '가요'], [/됩니다$/, '돼요'], [/습니다$|습니까$/, '어요'], [/나요$/, '아요'],
];
function koKey(t) {
  let s = numKo(squash(String(t || '').normalize('NFC'))).replace(KO_FILL, '').replace(/[\s.,!?…~'"“”‘’()·:;]/g, '');
  for (const [re, to] of KO_ENDS) if (re.test(s)) { s = s.replace(re, to); break; }
  return s;
}
// 조사는 있어도 없어도 같은 말로 본다(화장실이 어디예요 · 화장실 어디예요)
const koCore = t => koKey(numKo(squash(String(t || '').normalize('NFC'))).replace(/[.,!?…~'"“”‘’()·:;]/g, ' ').split(/\s+/).map((w, i, a) => (i < a.length - 1 && w.length > 1 ? w.replace(/(?<=[가-힣\d]{2})(?:은|는|이|가|을|를)$|(?<=^(?:방|물|차|표|문|불|약|술|배|목|말|짐|돈|밥|국|이거|저거|여기|저기))(?:은|는|이|가|을|를)$/, '').replace(/^(?:이거|이것|이건|이게)$/, '이거') : w)).filter(w => w && !/^(?:좀|한번|혹시|조금|제발|그냥)$/.test(w)).join(' '));
const koGrams = k => { const s = new Set(); for (let i = 0; i < k.length - 1; i++) s.add(k.slice(i, i + 2)); if (k.length === 1) s.add(k); return s; };
// 부탁하는 말(물어도 부탁이고 아니어도 부탁)
const KO_BEG = /(?:주세요|주십시오|주시겠어요|주시겠습니까|주실래요|주실 ?수 ?있(?:어요|나요|을까요)|부탁(?:드려요|드립니다|해요|합니다)|하세요|오세요|가세요|마세요)[.?!]?$/;
// ── 정해 둔 문장들 { ko, en, at 맞는 상황들(null 어디서나), ask 1 묻는 말·0 아닌 말·-1 부탁, k 한 꼴로 고친 글, g 두 글자 조각 } ──
let poolMade = null;
function sayPool() {
  if (poolMade) return poolMade;
  const seen = new Set(), list = [], put = (ko, en, at) => {
    const id = ko.replace(/[.!]$/, '') + '|' + (at || '') + '|' + /\?$/.test(en);
    if (!ko || !en || /[○…_]/.test(ko + en) || seen.has(id)) return;
    seen.add(id);
    const m = koMood(ko);
    list.push({ ko, en, at, ask: KO_BEG.test(ko) ? -1 : m.sure ? m.q : /\?$/.test(en) ? 1 : 0 });
  };
  for (const x of sayList()) put(x.ko, x.en, x.at);
  for (const o of QUICK) put(o.ko, o.en, null);
  for (const s of SITS) for (const [, xs] of PHRASES[s.id] || []) for (const [en, ko] of xs) put(ko, en, [s.id]);
  const horse = SITS.filter(s => s.g === 'horse').map(s => s.id);
  for (const [bank, at] of [[BANK, null], [ENTRY_BANK, ['entry', 'air']], [HORSE_BANK, horse]]) for (const b of bank) for (const [, en, ko] of b.r) put(ko, en, at);
  const df = new Map();
  for (const x of list) { x.k = koCore(x.ko); x.g = koGrams(x.k); for (const g of x.g) df.set(g, (df.get(g) || 0) + 1); }
  poolMade = { list, w: g => Math.log((list.length + 1) / ((df.get(g) || 0) + 1)) + 0.3 };
  return poolMade;
}
// 이 상황에서 써도 되는 문장인지: 말(馬) 이야기는 경마·목장에서만(‘성격이 어때요’가 말의 성격이 되므로), 내 몸이 아프다는 말은 거꾸로 여행·생활에서만
const okSit = (x, sit) => !x.at || x.at.includes(sit) || (isHorse(x.at[0]) ? isHorse(sit) : !(isHorse(sit) && x.at.includes('health')));
const digitsIn = k => (k.match(/\d+/g) || []).join(','), KO_NOT = /안|못|없|아니|말고|지마|빼|싫/;
// 우리말 한 문장과 가까운 정해 둔 문장들 [{ x 문장, s 0~1 }]
function sayNear(ko, sit, max = 4) {
  const P = sayPool(), k = koCore(ko), g = koGrams(k), d = digitsIn(k), no = KO_NOT.test(k), out = [];
  let mine = 0;
  for (const x of g) mine += P.w(x);
  for (const x of P.list) {
    if (digitsIn(x.k) !== d || !okSit(x, sit)) continue;
    let hit = 0, all = 0;
    for (const y of x.g) { const w = P.w(y); all += w; if (g.has(y)) hit += w; }
    if (!hit) continue;
    let s = 2 * hit / (mine + all);
    if (KO_NOT.test(x.k) !== no) s *= 0.6;
    out.push({ x, s: s + (x.at && x.at.includes(sit) ? 0.03 : x.at ? -0.02 : 0) });
  }
  const seen = new Set();
  return out.sort((a, b) => b.s - a.s).filter(({ x }) => !seen.has(x.en) && seen.add(x.en)).slice(0, max);
}
const SAME_AT = 0.86, NEAR_AT = 0.55;                      // 이만큼 같으면 그 말로 본다, 이만큼 비슷하면 ‘비슷한 말’로 곁들인다
// 고른 문장이 내 말의 때를 빠뜨리거나 짝이 되는 다른 말로 바꾸지 않았는지(왼쪽 ↔ 오른쪽)
const FACT_KO = ['어제', '그제|그저께', '오늘', '내일', '모레', '올해', '내년', '작년|지난해', '지난 ?주', '이번 ?주', '다음 ?주', '지난 ?달', '이번 ?달', '다음 ?달', '주말', '아침|조식', '점심', '저녁', '밤', '새벽', '오전', '오후', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일', '매일|날마다', '부터', '까지'].map(x => new RegExp(x));
const PAIR_KO = [['왼', '오른'], ['앞다리', '뒷다리'], ['위층', '아래층'], ['수말', '암말'], ['수망아지', '암망아지'], ['부마', '모마'], ['남자', '여자'], ['입구', '출구'], ['출발', '도착'], ['뜨거운', '차가운|시원한'], ['큰', '작은'], ['편도', '왕복'], ['사고 싶', '팔고 싶'], ['켜', '꺼'], ['열어', '닫아'], ['넣', '빼'], ['앞에', '뒤에'], ['올려', '내려']].map(x => x.map(y => new RegExp(y)));
function sameFacts(mine, got) {
  const m = squash(mine), g = squash(got), thanks = /감사|고맙|고마|반갑/.test(m);
  for (const re of FACT_KO) if (!(thanks && /오늘/.test(re.source)) && (re.test(m) && !re.test(g) || !re.test(m) && re.test(g) && !/까지|부터/.test(re.source))) return false;
  return !PAIR_KO.some(([a, b]) => a.test(m) && !b.test(m) && b.test(g) && !a.test(g) || b.test(m) && !a.test(m) && a.test(g) && !b.test(g));
}
// 고른 문장에 내가 하지 않은 낱말이 끼었거나 한 낱말이 빠졌는지: 바꿀 수 있어요? → ‘방을’ 바꿀 수 있어요?
const KO_FREE = /^(?:네|예|아니요|아뇨|그럼|저|저는|전|제가|제|저희|저희는|좀|한번|혹시|조금|잠깐|잠깐만|정말|아주|너무|참|다시|여기|여기는|여기가|여기에|여기서|여기요|이거|이것|이건|이게|그거|저거|이|그|거기|지금|한|안녕하세요|감사합니다|고맙습니다|죄송합니다|죄송하지만|죄송한데요|실례지만|저기요|저기|음|어|아|자|사장님|선생님|기사님)$/;
const koStem = w => w.replace(/(?<=.)(?:으로|에서|에게|한테|까지|부터|이랑|하고|이나|은|는|이|가|을|를|에|로|도|만|의|와|과|랑|나)$/, '');
function strayKo(a, b) {                                   // b 에만 있는 낱말들(끝말은 빼고)
  const flat = s => numKo(squash(s)).replace(/주실 ?수 ?있[가-힣]+|주시겠[가-힣]+|주실래[가-힣]+/g, '주세요'), raw = flat(a).replace(/[\s.,!?]/g, ''), ws = flat(b).replace(/[.,!?~…]/g, ' ').split(/\s+/).filter(Boolean);
  return ws.slice(0, -1).filter(w => { const t = koStem(w); return !KO_FREE.test(w) && !KO_FREE.test(t) && !raw.includes(t) && !(t.length > 2 && raw.includes(t.slice(0, 2))); });
}
// 서로에게 없는 낱말의 수가 같고, 있다면 소리가 비슷해야(잘못 들은 것이어야) 같은 말로 본다: 비용은 저희가 → 제품은 저희가 ✗, 창가 자리로 → 참가자리로 ✓
function sameWords(a, b) { const x = strayKo(b, a), y = strayKo(a, b); return x.length === y.length && (!x.length || sameSound(x.join(''), y.join('')) >= 0.6); }
// 한 문장 → { x 정해 둔 문장, twin 글자가 같은데 물음인 말(또는 물음이 아닌 말) } 또는 null
// here 이면 이 상황의 문장과 어디서나 쓰는 문장만(긴 말에서 떼어 낸 마디: ‘아직 안 나와서’가 식당의 ‘음식이 안 나왔어요’가 되지 않게)
function sayOne(ko, sit, here) {
  const m = koMood(ko), ok = ({ x }) => sameFacts(ko, x.ko) && sameWords(ko, x.ko) && !(here && x.at && !x.at.includes(sit));
  const list = sayNear(ko, sit, 8).filter(ok).filter(o => o.s >= SAME_AT), fits = o => o.x.ask < 0 || o.x.ask === m.q || KO_BEG.test(squash(ko));
  const hit = list.find(fits) || (m.sure ? null : list[0]);
  if (!hit) return null;
  const twin = m.sure || hit.x.ask < 0 ? null : list.find(o => o.x.ask === 1 - hit.x.ask && o.s > hit.s - 0.05);
  return { x: hit.x, twin: twin ? twin.x : null };
}
// 인식기가 끝에 덧붙인 뜻 없는 토막(감사합니다 내게): 온전한 말이 따로 있으면 버린다
const KO_SCRAP = /^(?:내게|네게|제게|내|네|예|응|음|어|아|에|으|그|저|제|이|그게|이게|저기|뭐|좀|또|자|막|나|너|게|요|거|것|다|고|가|를|은|는|도)[.?!]?$/;
const noScrap = parts => { let n = parts.length; while (n > 1 && KO_SCRAP.test(parts[n - 1])) n--; return parts.slice(0, n); };
// 잘못 들은 것 같은지: 소리(닿소리·홀소리)로 견주어 정해 둔 문장과 거의 같은데 낱말이 하나 다르다(참가자리로 바꿔 주세요 ↔ 창가 자리로 바꿔 주세요)
const jamoOf = k => [...k].map(c => { const x = c.charCodeAt(0) - 0xAC00; return x < 0 || x > 11171 ? c : String.fromCharCode(0x1100 + Math.floor(x / 588), 0x1161 + Math.floor(x % 588 / 28)) + (x % 28 ? String.fromCharCode(0x11A7 + x % 28) : ''); }).join('');
function sameSound(a, b) {                                 // 0~1. 1 이면 소리가 같다
  const x = jamoOf(a), y = jamoOf(b), n = Math.max(x.length, y.length);
  let d = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) { const q = [i]; for (let j = 1; j <= y.length; j++) q[j] = Math.min(d[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1), d[j] + 1, q[j - 1] + 1); d = q; }
  return n ? 1 - d[y.length] / n : 1;
}
const SOUND_AT = 0.88;
function misheard(ko, sit) {
  const k = koCore(ko);
  if (k.length < 6) return null;
  let best = null;
  for (const { x } of sayNear(ko, sit, 12)) { if (Math.abs(x.k.length - k.length) > 1) continue; const s = sameSound(k, x.k); if (s >= SOUND_AT && s < 1 && (!best || s > best.s)) best = { x, s }; }
  return best && best.x;
}
// 내 말 전체 → { set 모두 정해 둔 문장이면 { en, ko, twin }, parts [{ ko, x }], near 비슷한 말 [{ en, ko }] }
function sayOf(text, sit) {
  const whole = sayOne(text, sit), parts = whole ? [{ ko: squash(text), x: whole.x }] : noScrap(koParts(text)).map(ko => { const r = sayOne(ko, sit); return { ko, x: r && r.x, twin: r && r.twin }; });
  const set = whole ? { en: whole.x.en, ko: whole.x.ko, twin: whole.twin } : parts.length && parts.every(p => p.x) ? { en: [...new Set(parts.map(p => p.x.en))].join(' '), ko: parts.map(p => p.x.ko).join(' '), twin: null } : null;
  const said = new Set(), near = sayNear(text, sit, 6).filter(o => o.s >= NEAR_AT && !(set && !wordsDiffer(set.en, o.x.en)) && !said.has(o.x.k) && said.add(o.x.k)).slice(0, 2).map(o => ({ en: o.x.en, ko: o.x.ko }));
  return { set, parts, near };
}

// ── 번역기에 넣기 전 ── 뜻이 여럿인 말은 쉬운 우리말이나 영어 낱말로 바꿔 넣는다. 이 번역기는 우리말에 섞인 영어 낱말을 그대로 살려 옮긴다(이 mare는 임신 중인가요 → Is this mare pregnant?)
const EN_JONG = w => /[lmnbpktgdcfsxz]$|sh$|ch$/i.test(w) && !/(?:[aeiou][^aeiou]e|[aeiouy]r|re|ss|se|ce|ge)$/i.test(w);
const JOSA = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['으로', '로'], ['이에요', '예요'], ['이랑', '랑']];
const iga = w => w + (/[가-힣]$/.test(w) ? ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '’이' : '’가') : /[013678]$/.test(w) ? '’이' : '’가');      // 따옴표를 닫고 이·가를 붙인다
const josaEn = (w, j) => { const p = JOSA.find(x => x.includes(j)); return p ? p[EN_JONG(w) ? 0 : 1] : j || ''; };
const TAIL_KO = '(은|는|이에요|이랑|이|가|을|를|과|와|으로|로|예요|랑|에서|에게|한테|에|의|도|만|들|하고|부터|까지|입니다|인가요|인데요|이고|이나|처럼|보다)?(?=$|[\\s.,?!]|들|은|는|이|가|을|를|의|도|만|에|과|와|로)';
// 어디서나 [우리말, 영어]
const GLOSS = `똥=poop|대변=stool|소변=urine|오줌=urine|지름길=shortcut|서울=Seoul|부산=Busan|인천=Incheon|대구=Daegu|대전=Daejeon|광주=Gwangju|울산=Ulsan|제주도=Jeju Island|제주=Jeju|수원=Suwon|성남=Seongnam|용인=Yongin|안양=Anyang|안산=Ansan|평택=Pyeongtaek|과천=Gwacheon|창원=Changwon|김해=Gimhae|포항=Pohang|경주시=Gyeongju|영천=Yeongcheon|여수=Yeosu|순천=Suncheon|목포=Mokpo|강릉=Gangneung|춘천=Chuncheon|속초=Sokcho|경기도=Gyeonggi Province|강원도=Gangwon Province|경상도=Gyeongsang Province|전라도=Jeolla Province|충청도=Chungcheong Province|오칼라=Ocala|킨랜드=Keeneland|키랜드=Keeneland|처칠다운스=Churchill Downs|처칠 다운스=Churchill Downs|새러토가=Saratoga|사라토가=Saratoga|우리말=Korean|입국 심사=immigration|입국심사=immigration|수하물 찾는 곳=baggage claim|이어폰=earphones|렌터카=rental car|버스 정류장=bus stop|정류장=bus stop|사거리=intersection|교차로=intersection|트렁크=trunk|타이어=tires|드라이기=hair dryer|헤어드라이어=hair dryer|옷걸이=hangers|로비=lobby|계단=stairs|세탁기=washing machine|간식=snacks|안주=snacks|백화점=department store|운동화=sneakers|구두=dress shoes|티셔츠=T-shirt|치수=size|쇼핑백=shopping bag|포장지=wrapping paper|해열제=fever medicine|파스=pain relief patches|생년월일=date of birth|열쇠고리=key ring|체온=temperature|공원=park|쉬는 날=day off|휴무일=day off|불고기=bulgogi|칫솔=toothbrush|칼=knife|지문=fingerprints|시장=market|요리=dish|표=ticket|입장권=ticket|짐=luggage|수하물=baggage|거스름돈=change|잔돈=change|사장님=the owner|기사님=the driver|보조 배터리=power bank|보조배터리=power bank|콘센트=outlet|명함=business card|견적서=quote|계약금=deposit|선금=advance payment|잔금=balance|카드 키=key card|카드키=key card|방 키=room key|택배=package|봉투=bag|진단서=medical certificate|처방전=prescription|혈압약=blood pressure medicine|당뇨약=diabetes medicine|감기약=cold medicine|두통약=headache medicine|소화제=digestive medicine|통역사=interpreter|김=dried seaweed|김치=kimchi|라면=instant noodles|고추장=red pepper paste|된장=soybean paste|소주=soju|창가 자리=window seat|창가 쪽 자리=window seat|통로 쪽 자리=aisle seat|통로 자리=aisle seat|계산서=bill|메뉴판=menu|앞접시=small plate|양=portion|환승=transfer|탑승구=gate|탑승권=boarding pass|여행 가방=suitcase|캐리어=suitcase|노트북=laptop|핸드폰=phone|휴대폰=phone|충전기=charger|와이파이=Wi-Fi|엑스레이=X-ray|수의사=vet|검역=quarantine|검역소=quarantine station|운송비=shipping cost|수수료=commission|담당자=the person in charge|셔틀버스=shuttle bus|셔틀=shuttle|주차장=parking lot|주유소=gas station|편의점=convenience store|약국=pharmacy|헬스장=gym|수영장=pool|세탁소=dry cleaner|1층 로비=lobby`;
// 말(馬) 이야기에서만. 32-sits.js 의 용어(영어=우리말)도 거꾸로 함께 쓴다
const GLOSS_HORSE = `엉덩이=hindquarters|말똥=manure|똥=manure|장제사=farrier|재갈=bit|귀리=oats|건초=hay|영양제=supplements|안장=saddle|고삐=reins|굴레=bridle|눈가리개=blinkers|채찍=whip|굴건=tendon|인대=ligament|절음=lameness|파행=lameness|고름=abscess|농=abscess|발정=heat|젖=milk|초유=colostrum|시계=time|발목=ankle|회색=gray|클레이밍 경주=claiming race|클레이밍=claiming race|대상경주=stakes race|스테이크스=stakes race|새끼=foal|최저가격=reserve price|형제=siblings|반자매=half sister|반형제=half brother|상처=wound|골격=frame|근육=muscle|씨수말=stallion|종마=stallion|씨암말=mare|번식마=broodmare|망아지=foal|수망아지=colt|암망아지=filly|당세마=foal|1세마=yearling|한 살 말=yearling|2세마=two-year-old|두 살 말=two-year-old|경주마=racehorse|부마=the sire|아비마=the sire|아버지 말=the sire|모마=the dam|어미마=the dam|어미 말=the dam|외조부마=the damsire|외조부=the damsire|자마=foal|자마들=foals|형제마=siblings|교배료=stud fee|교배권=breeding right|조교사=the trainer|조교사님=the trainer|조교=training|훈련=training|기수=the jockey|마주=the owner|관리사=the groom|마방=barn|마사=barn|마구간=barn|예시장=paddock|방목지=paddock|출발대=starting gate|게이트=starting gate|모래 주로=dirt track|냉찜질=icing|예정일=due date|분만 예정일=due date|출산 예정일=due date|더트=dirt|잔디=turf|구보=gallop|속보=trot|브리즈=breeze|습보=breeze|편자=horseshoes|발굽=hooves|구절=fetlock|비절=hock|앞무릎=knee|굴건염=bowed tendon|계인대=suspensory ligament|힘줄=tendon|골편=bone chip|산통=colic|열감=heat|부기=swelling|혈통=pedigree|혈통표=pedigree|체형=conformation|기질=temperament|성격=temperament|최저 낙찰가=reserve price|최저가=reserve price|최저 가격=reserve price|낙찰가=hammer price|경매=sale|펄롱=furlongs|마체중=body weight|체고=height|레포지토리=repository|내시경=scope|수의 검사=vet exam|왼쪽 앞다리=left front leg|오른쪽 앞다리=right front leg|왼쪽 뒷다리=left hind leg|오른쪽 뒷다리=right hind leg|왼 앞다리=left front leg|오른 앞다리=right front leg|앞다리=front legs|뒷다리=hind legs|경주 성적=race record|성적=race record|상금=prize money|우승=win|성질=temperament|지름길=shortcut`;
// 왼쪽 앞다리 발목 → left front ankle: 두 낱말을 따로 바꾸면 번역기가 헤맨다
const legWords = () => { const out = []; for (const [a, x] of [['왼쪽 ', 'left '], ['오른쪽 ', 'right '], ['왼 ', 'left '], ['오른 ', 'right '], ['', '']]) for (const [b, y] of [['앞다리', 'front'], ['뒷다리', 'hind']]) for (const [c, z] of [['발목', 'ankle'], ['구절', 'fetlock'], ['무릎', 'knee'], ['앞무릎', 'knee'], ['비절', 'hock'], ['힘줄', 'tendon'], ['굴건', 'tendon'], ['발굽', 'hoof'], ['발', 'foot']]) out.push([`${a}${b} ${c}`, `${x}${y} ${z}`]); return out; };
const glossOf = t => t.split('|').map(x => x.split('='));
// 쉬운 우리말로 [정규식, 바꿀 말]
// 앞으로의 꼴(바꾸 → 바꿀, 받 → 받을, 듣 → 들을, 눕 → 누울)
const KO_WILL = { 듣: '들을', 걷: '걸을', 싣: '실을', 눕: '누울', 굽: '구울', 돕: '도울', 낫: '나을', 짓: '지을' };
const koWill = w => { const c = w.slice(-1), j = jongOf(c); return KO_WILL[c] ? w.slice(0, -1) + KO_WILL[c] : !j ? w.slice(0, -1) + String.fromCharCode(c.charCodeAt(0) + 8) : j === 'ㄹ' ? w : w + '을'; };
const PLAIN_SAY = [
  // 임자가 없으면 it 으로 지어낸다(30분쯤 늦을 것 같아요 → it's half an hour late) · 열이 안 내려가요 → I'm not getting a fever
  [/(트렁크|차)에서 (.*?)내려 ?(?=주[세시십])/g, '$1에서 $2꺼내 '], [/^(?!.*(?:[을를] |짐|가방|층))((?:\S+ )*?\S+?)(?:에서|에) (?:좀 )?내려 ?(?=주[세시십]|도 )/, '$1에서 차를 멈춰 '], [/통역 ?(?:앱|어플|프로그램)(?:으)?로 (?:말하|말씀드리|대화하|이야기하|얘기하|통역하)고 있/g, '통역 앱을 사용하고 있'],
  // 누가 하는지 뒤집힌다(보내 주시면 좋겠어요 → I'd like to send you) → 부탁하는 꼴로. ‘몇 가닥 뽑아도 돼요’는 몇인지 묻는 말이 아니다
  [/주시면 (?:정말 |참 )?(?:좋겠(?:어요|습니다|네요)|감사하겠(?:어요|습니다)|고맙겠(?:어요|습니다))/g, '주세요'], [/몇 ?(?:가닥|올)/g, '조금'], [/카드로 냈/g, '카드로 결제했'],
  // 바꾸고 싶은데 가능할까요 → 바꿀 수 있을까요
  [/(\S+)고 싶은데(?:요)? (?:가능할까요|가능한가요|가능해요|괜찮을까요|될까요|돼요|되나요)(?=[.?!]?$)/g, (m, w) => `${koWill(w)} 수 있을까요`],
  [/(약|해열제|진통제|항생제|소화제|영양제)(?:을|를)? 먹(였|여|이)(?=어|습|는|고|요|서|야|도|려|면|기)/g, (m, a, v) => `${a}${a === '약' ? '을' : '를'} ${{ 였: '줬', 여: '줘', 이: '주' }[v]}`],
  [/^((?:조금|좀|많이|\d+분 ?(?:쯤|정도)?|(?:\d+|한) ?시간 ?(?:쯤|정도)?) )?늦을 것 같/g, '제가 $1늦을 것 같'], [/열이 ((?:아직도?|계속|잘) )?안 (?:내려가|떨어져)(?=요|서|네)/g, (m, b = '') => `열이 ${b}내려가지 않아`], [/성적이 (?:별로 |그다지 )?안 좋(아|았|은|네|습)/g, (m, v) => `성적이 ${{ 아: '나빠', 았: '나빴', 은: '나쁜', 네: '나쁘네', 습: '나쁩' }[v]}`],
  [/계산(?=하고 싶|하려|해도 ?돼|해야)/g, '지불'],  [/찍어 ?볼 ?수/g, '찍을 수'],
  [/태워 ?주(?=세|시|실)/g, '데리러 와 주'], [/불(?:을|은|도)? ?(?=꺼|끄)/g, '조명을 '], [/매운 (?:걸|것을|거|음식을|음식) 잘 ?먹어요/g, '매운 음식을 좋아해요'], [/얌전/g, '온순'], [/시킨 (?=게|것|거|음식|메뉴)/g, '주문한 '], [/(며칠|몇 주|몇 달|몇 년|한 달|일주일) 전부터/g, '$1 동안'],
  [/바싹 ?(?:구워|익혀|요리해)/g, 'well done으로 구워'], [/싸 ?(?=갈|가도|가고|가져)/g, '포장해 '], [/(?<=너무 |좀 |많이 |조금 |약간 )짜(서|요|고|네요|네)/g, (m, v) => `salty${{ 서: '해서', 요: '해요', 고: '하고', 네요: '하네요', 네: '하네' }[v]}`], [/(\S+) 말고 (?=\S+(?:으로|로) )/g, '$1 대신 '],
  [/(^|\s)다려(야|도|서| ?주)/g, '$1다림질해$2'], [/(^|\s)다리(고 싶|면 |는 데)/g, '$1다림질하$2'], [/(아내|남편|아들|딸|손주|손자|손녀|부모님|친구|어머니|아버지|동료|직원|가족) 선물(?=을|이|로| )/g, '$1를 위한 선물'], [/보험 처리/g, '보험 적용'], [/아침(은|을)? (?=\S* ?\S* ?먹)/g, '아침 식사$1 '], [/잘 나가는/g, '인기 있는'], [/나눠(?:서)? 낼/g, '분할해서 낼'],
  [/몇 번 (?=(?:게이트|탑승구|출구|경주|플랫폼|방|창구|버스))/g, '어느 '], [/깨지기 쉬운 (?:물건|거|것)/g, 'fragile items'], [/깨지는 (?:물건|거|것)/g, 'fragile items'], [/깨지기 쉬(?:워요|운|우)/g, 'fragile해요'], [/진공 ?포장(했|한|해|된|됐)/g, 'vacuum packed $1'],
  [/몇 ?분(?:마다| 간격으로)/g, '얼마나 자주'], [/몇 ?분 간격(?:이에요|인가요|입니까|이죠)/g, '얼마나 자주 와요'], [/고속도로로 ?가/g, '고속도로를 타'], [/(\S+?)(?:은|는) 어떤 (?:걸|것을|거|거를) ?(?:쓰|써|사용하|사용해)(요|세요|시나요|나요|시죠)?/g, (m, a, v) => `어떤 ${a}을 사용${/^(?:세|시)/.test(v || '') ? '하' : v === '나요' ? '하' : '해'}${v || '요'}`],
  [/(비행기|버스|택시|기차|지하철)(?:은|는) ((?:\S+ ){0,3})(?=탔|탈|타야|타요)/g, (m, a, b) => `${a}${a === '지하철' ? '을' : '를'} ${b}`], [/실밥(?:을|은)? ?(뽑아|뽑|빼|풀)/g, (m, v) => ({ 뽑아: '실밥을 제거해', 뽑: '실밥을 제거하', 빼: '실밥을 제거해', 풀: '실밥을 제거하' })[v]], [/세일(?= ?(?:하|중|이에요))/g, '할인'], [/(^|\s)(머리|배|귀|목|허리|무릎|어깨|가슴|발목|발|손|눈|다리|치아)(가|이) (?=아(?:픈데|파서|프고))/g, '$1제 $2$3 '],
  [/((?:가방|짐)(?:은|는|을|를|도)? (?:\S+ ){0,2})(?:쌌|싸(?= ?(?:놨|뒀))|꾸렸)/g, '$1꾸렸'], [/배가 ((?:너무|정말|아주|많이) )?불러/g, '$1배불러'], [/잠이 ((?:잘|통|도무지) )?안 ?와(?=요|서|$)/g, '잠을 못 자'], [/잠이 ((?:잘|통) )?안 ?(?:옵니다|와요)/g, '잠을 못 잡니다'],
  [/(혈압|체온|열|키|몸무게|체중|치수|사이즈|길이)(을|를|도)? ?(재|잴|쟀)(?=[\s주고면는도요야볼봐어]|$)/g, (m, a, j, v) => `${a}${j || '을'} ${{ 재: '측정해', 잴: '측정할', 쟀: '측정했' }[v]}`], [/측정해(고|면|는)/g, '측정하$1'],
  [/기름(을|이|도)? ?(?=넣|없|떨어)/g, 'gas$1 '], [/(?:차|길)가? ?(?:가|이) ((?:많이|너무|좀|꽉) )?막(혀|히|혔|힐|힙)(?=요|서|네|나|는|고|었|어|습|니|까|거|것|면| |$)/g, (m, a = '', v) => `교통 체증이 ${a || ''}${{ 혀: '있어', 히: '있', 혔: '있었', 힐: '있을', 힙: '있습' }[v]}`],
  [/너무 달(아요|아서|네요|았어요)/g, '너무 달콤했$1'], [/달콤했아(요|서)/g, '달콤해$1'], [/달콤했네요/g, '달콤하네요'], [/달콤했았/g, '달콤했'],
  [/익혀(?= ?(?:주|드))/g, '요리해'], [/(?<=다 |덜 |안 |잘 )익(?=었|은|어)/g, '요리됐'], [/요리됐었/g, '요리됐'], [/요리됐은/g, '요리된'], [/요리됐어(?!요)/g, '요리돼'],
  [/ ?(?:은|는|을|를)? ?빼고 ?(?=주|부탁|만들|해)/g, ' 없이 '], [/소리가 ((?:너무|좀|많이|아주) )?커(?=요|서)/g, '$1시끄러워'], [/속이 ((?:너무|좀|많이|계속) )?안 ?좋(아|습|은|네|았)/g, (m, a, v) => `속이 ${a || ''}${{ 아: '메스꺼워', 습: '메스껍습', 은: '메스꺼운', 네: '메스껍네', 았: '메스꺼웠' }[v]}`],
  [/계산은? ?어디(?:서|에서) ?하/g, '어디서 돈을 내'], [/계산은? ?어디(?:서|에서) ?(?:해요|합니까)/g, '어디서 돈을 내요'], [/(^|\s)이가 ?(?=아[파프픈팠]|시려|시린|부러|흔들)/g, '$1치아가 '], [/밥(?:을|은|도)? ?먹(었|고|으러|을|어|습|는|자|읍)/g, (m, v) => `식사${{ 었: '했', 고: '하고', 으러: '하러', 을: '할', 어: '해', 습: '합', 는: '하는', 자: '하자', 읍: '합' }[v]}`],
  [/(가방|짐)(?:을|를)? ?들어 ?(드릴까요|드릴게요|드리겠습니다)/g, '$1 옮기는 것을 도와 $2'], [/버려 ?(?=주)/g, '쓰레기통에 버려 '], [/여기 ?온 ?지 (?:벌써 |이제 )?(\S+) ?(?:이 )?(?:됐|되었)/g, '여기에 $1 동안 있었'], [/얼마나 됐/g, '얼마나 오래 됐'],
  [/깎아 ?(?=주|달)/g, '할인해 '], [/깎아요/g, '할인해요'], [/세워 ?주/g, '차를 멈춰 주'], [/계산해 ?주/g, '계산서를 주'], [/싸 ?주(?=세|실|시)/g, '포장해 주'], [/(?<=^|\s)놀러 ?/g, '여행하러 '], [/맡아 ?주/g, '보관해 주'], [/(안|못) ?터져요/g, '신호가 없어요'],
  [/제가 살게요/g, '제가 돈을 낼게요'], [/(?<=[를을] ?|\s)(?<!(?:몇|\d) ?)살 ?(수 ?(?:있|없)|게요|까요|까 |래요|거)/g, '구매할 $1'], [/(?<=[를을] )사(려고|러|고 싶)/g, (m, a) => ({ 려고: '구매하려고', 러: '구매하러', '고 싶': '구매하고 싶' })[a]], [/태(워|울|우)(?=\s|주|려|고|면|수| )/g, (m, a) => ({ 워: '타게 해', 울: '타게 할', 우: '타게 하' })[a]],
  [/빨아(?=도|서|요|\s|$)/g, '세탁해'], [/빨래/g, '세탁물'], [/(여기|저기|앞에|옆에) ?세워(?=도|요|\s)/g, '$1 주차해'], [/식후/g, '식사 후'], [/식전/g, '식사 전'], [/계산할게요/g, '지불할게요'], [/(^|\s)저녁(까지|부터|에|에는)(?=\s)/g, '$1evening$2'], [/머리가 ?아프(고|면|다)/g, '두통이 있$1'], [/배가 ?아프(고|면|다)/g, '복통이 있$1'],
];
const SAY_MA = [
  // 무릎이 아픈 것 같아요: 부었다와 같이 빠뜨린다 → 통증이 있다
  [/((?:다리|무릎|발목|발굽|구절|비절|어깨|허리|등|엉덩이|힘줄|굴건|인대|발|목))(?:이|가) ((?:좀|조금|많이|너무|아직|아직도) )?아(픈(?= ?[것거])|파(?=요|서)|프(?=네|고)|픕(?=니))/g, (m, a, b = '', v) => `${a}에 통증이 ${b}${{ 픈: '있는', 파: '있어', 프: '있', 픕: '있습' }[v]}`],
  [/(?:먼저 )?약으로 (?:먼저 )?치료(?:해 보|하)고 싶/g, '먼저 약을 써 보고 싶'], [/임신 ?중(?:이에요|입니다|이예요)/g, '임신했어요'], [/수태(가|도|를)? ?(?=안|못|됐|되|돼|했|하)/g, (m, j = '') => `임신${j === '를' ? '을' : j === '가' ? '이' : j} `], [/여물/g, '건초'], [/편자(를|도)? ?못 (?:박아|신겨|달아)(?=요|서)/g, (m, j = '를') => `편자${j} 달 수 없어`],
  [/((?:다리|발목|무릎|발굽|구절|비절|힘줄|굴건|인대|발|목|등))에 ((?:조금|좀|약간|많이|아직) )?열감?이/g, (m, a, b = '') => `${a}에 ${b}heat이`], [/종마로 (?:쓸|삼을|만들) 말/g, 'stallion이 될 말'],
  [/단거리 ?말(?=[은이을도과에의]|\s|$)/g, 'sprinter'], [/장거리 ?말(?=[은이을도과에의]|\s|$)/g, 'distance horse'], [/(^|\s)(걷는|뛰는|달리는|서 있는) (것|거|모습|걸)(을)? ?(?=보[고려러]|볼|봐)/g, (m, h, a, b, j = '') => `${h}말이 ${a} ${b === '걸' ? '것을' : b === '거' ? '것' + (j || '을') : b + (j || '을')} `],
  // 다리를 절다: 자르다·부러지다로 옮긴다(I cut his leg) → 절뚝거리다, 어느 다리인지 있으면 lameness
  [/(\S*다리)를 ((?:조금|좀|많이|심하게|살짝|약간|계속|아직) )?절(?:뚝(?:거|이|여)|룩거)?(었|렸|어|려|고 있|네|기)/g, (m, a, b = '', v) => (v !== '기' && /[앞뒷]다리$/.test(a) ? `${a}에 lameness가 ${b}있${{ 었: '었', 렸: '었', '고 있': '', 네: '네' }[v] ?? '어'}` : `${/[앞뒷]다리$/.test(a) ? a + '를 ' : ''}${b}절뚝거${{ 었: '렸', 렸: '렸', '고 있': '리고 있', 네: '리네', 기: '리기' }[v] || '려'}`)], [/(^|\s)절(었|어)(?=요|서|습)/g, (m, h, v) => `${h}절뚝거${v === '었' ? '렸어' : '려'}`],
  // 경주에 내보내다: 경주에서 빼는 것으로 뒤집힌다(get the horse out of the race) → 경주에서 달리게 하다
  [/(경주|더트|잔디|주로|레이스|스테이크스|단거리|장거리)에(는|도|만)? (?=(?:꼭 |다시 |한번 |바로 )?(?:내보[내낸낼냈]|출전시[키킨킬켰켜]))/g, '$1에서$2 '], [/(?:내보내|출전시켜)(?= ?주|도 |서 |요)/g, '달리게 해'], [/(?:내보내|출전시키)(?=기|고|려|지|는|면|나|자)/g, '달리게 하'], [/내보낼|출전시킬/g, '달리게 할'], [/내보낸|출전시킨/g, '달리게 한'], [/내보냈|출전시켰/g, '달리게 했'],
  // 잘 안 먹어요: 먹는 것이 말이 되어 버린다(I don't eat the horse) → 사료를
  [/(^|\s)(?<![을를]\s)(?:(?:사료|밥|먹이)(?:를|을)? )?잘 안 먹(?=어|었|네|고)/g, '$1사료를 잘 안 먹'],
  [/주사(?:를|도)? ?맞(?=았|은|아|고|는)/g, 'injection을 받'], [/숨소리가 거칠어/g, '숨을 거칠게 쉬어'], [/산통이 ?(?:왔|있)/g, 'colic이 있'], [/(^|\s)거리(가|를|는|도|에)?(?=\s|$)/g, (m, h, j = '') => `${h}distance${j}`],
  // 부었어요: 번역기가 통째로 빠뜨린다(The horse has a left front ankle) → swelling이 있어요
  [/(\S+?)(?:이|가|은|는|도|만)? ((?:좀|조금|많이|약간|살짝|심하게|아직|계속|여전히) )?(안 )?(?:부었|부어 ?올랐|부어 ?있)(?=어|네|습|나|는|고|던)/g, (m, a, b = '', no) => `${a}에 swelling이 ${b}${no ? '없' : '있'}`], [/(\S+?)(?:이|가|은|는)? ((?:좀|조금|많이|약간) )?부은 (?=것|거)/g, (m, a, b = '') => `${a}에 swelling이 ${b}있는 `],
  [/(^|\s)주로(?=(?:가|는|를|에|에서|의|도|로) )/g, '$1track'], [/뼈가 붙/g, '뼈가 낫'],
  [/젖(?:을)? ?떼(나요|요|는|고|었|죠)/g, (m, v) => `weaning을 ${{ 나요: '하나요', 요: '해요', 는: '하는', 고: '하고', 었: '했', 죠: '하죠' }[v]}`], [/(^|\s)밥(을|은|도|이)?(?=\s)/g, (m, h, j = '을') => `${h}사료${j === '은' ? '는' : j === '이' ? '가' : j === '을' ? '를' : j}`], [/힘이 ?(?:다 )?빠졌/g, '지쳤'], [/(사진|엑스레이)(?:를|을)? 다시 찍/g, 'X-ray를 다시 찍'],
  [/걸려 ?(?=주|보여|봐)/g, '걷게 해 '], [/세워 ?(?=주|보세|봐|보여)/g, '똑바로 서 있게 해 '], [/순(해|한|하)(?=요|서|네|고|다| |$)/g, '온순$1'], [/차(?=요$|는 버릇|서 다)/g, '발로 차'], [/조교(?=했|하|할|해|한|시)/g, '훈련'],
  [/몇 ?등(?:을|으로)? ?(?:했|들어왔)/g, '몇 번째로 들어왔'], [/(\d+)등(?:을|으로)? ?(?:했|들어왔)/g, (m, n) => `${n === '1' ? '1등으로 이겼' : `${n}번째로 들어왔`}`], [/꼴찌(?:를|로)? ?(?:했|들어왔)/g, '마지막으로 들어왔'],
  [/살이 ((?:좀|많이|너무|조금) )?빠(진|졌|지)/g, (m, a = '', v) => `체중이 ${a || ''}${{ 진: '줄어든', 졌: '줄었', 지: '줄' }[v]}`], [/살이 ((?:좀|많이|너무|조금) )?(찐|쪘|찌)/g, (m, a = '', v) => `체중이 ${a || ''}${{ 찐: '늘어난', 쪘: '늘었', 찌: '늘' }[v]}`],
  [/주로(?:가|는)? ?((?:많이|좀) )?질(?:어졌|척|었)\S*/g, 'track이 젖었어요'], [/유찰(?:됐|되었)/g, '팔리지 않았'], [/수술(?:을)? ?하는 ?동안/g, 'the horse가 surgery를 받는 동안'], [/이유(?=(?:는|은|를)? ?(?:언제|했|시|할|한 |하))/g, 'weaning'], [/공태마?(?=예요|입니|이에요|였|인|$)/g, '임신하지 않은 mare'], [/곪(았|은|아|고)/g, (m, v) => `감염${{ 았: '됐', 은: '된', 아: '돼', 고: '되고' }[v]}`], [/농이 ?찼/g, 'abscess가 생겼'],
];
// 말(馬): 이 말·그 말·우리 말 → horse. ‘제 말은 그게 아니라’, ‘말씀’, ‘무슨 말’, ‘말이 너무 빨라요’는 하는 말이다
const MA_RE = new RegExp(`(^|\\s)(이 |그 |저 |우리 |저희 |제 |다른 |좋은 |두 |세 |모든 |어떤 |어느 |새 |아픈 |다친 |암|수|젊은 |비싼 |싼 )?말${TAIL_KO}`, 'g');
const MA_NOT = /(?:무슨|어떤|그런|이런|하는|했던|하신|드릴|드리는|한국|영어|우리나라) ?말(?:이|을|인지|씀)|말(?:이|은|을)? ?(?:너무 ?)?(?:빨라|빨리 하|하기|하고 싶|해|했|하면|안 통|맞아요|맞죠|그게 아니|아니에요)|말씀|거짓말|정말|주말|양말|반말/;
// 여행·생활 자리에서도 말(馬) 이야기인 것이 분명하면 말 쪽으로 옮긴다(이 말은 작년에 무릎 수술을 받았나요)
const MA_SURE = /(?:^|\s)(?:경주마|씨수말|종마|번식마|암말|수말|거세마|망아지|[12]세 ?마|일세마|이세마|마방|마필|마주|조교사|장제사|말 ?(?:한|두|세|\d+) ?마리)/;
const MA_THIS = /(?:^|\s)(?:이|그|저|제|우리|그쪽|어떤|좋은|어린|젊은) 말(?:은|이|을|의|도|한테|에게)?(?=\s|$)/, MA_TALK = /다리|무릎|발굽|수술|경주|걸음|걷|뛰|달리|마방|목장|기수|혈통|부마|모마|몇 ?살|\d ?살|상금|절어|절뚝|절름|안장|교배|훈련|조교|임신|데뷔|유전|육종|경매|품종|개량|고르|골라|사려|사러|사고 ?싶|살 ?수|팔고|팔려|구매|도입/;
const sitSay = (ko, sit) => (isHorse(sit) || !(MA_SURE.test(ko) || MA_THIS.test(ko) && MA_TALK.test(ko) && !MA_NOT.test(ko)) ? sit : 'mare');
const MA_OF = /(^|\s)((?:이|그|저|우리|저희|제) )?말 (?=(?:형|동생|누나|언니|아버지|어머니|아비|어미|부마|모마|다리|주인|자마|기록|성적|혈통|상태|나이|이름|눈|몸|체중|값|가격|성격|기질|컨디션|발목|무릎|발굽)(?:$|[\s.,?!]|은|는|이|가|을|를|도|에|의))/g;
const jongOf = c => { const x = String(c || '').charCodeAt(0) - 0xAC00; return x < 0 || x > 11171 ? '' : ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'][x % 28]; };
const maEn = s => (MA_NOT.test(s) ? s : s.replace(MA_OF, '$1$2말의 ').replace(MA_RE, (m, h, d = '', j = '', i, all) => { const who = { '암': 'the mare', '수': 'the male horse' }[d], w = who || 'horse'; const at = all.slice(0, i + h.length).trimEnd().slice(-1), bare = /[a-z\d]/i.test(at) || /[ㄴㄹ]/.test(jongOf(at)); return `${h}${who ? '' : d || (bare ? '' : 'the ')}${w}${josaEn(w, j)}`; }));
// 바꿔 넣을 짝들: 내가 적은 용어 → 그 자리의 용어 → 말 분야 → 어디서나. 긴 말부터
const glossMade = new Map();
function glossFor(sit, mine) {
  const key = sit + '|' + (mine || '');
  if (glossMade.has(key)) return glossMade.get(key);
  const seen = new Set(), out = [], put = (ko, en) => { ko = squash(ko.replace(/\(.*?\)/g, '')); en = squash(String(en || '').replace(/\(.*?\)/g, '')); if (ko.length && ko.length < 13 && ko.split(' ').length < 4 && en && en.length < 40 && !hasHangul(en) && hasHangul(ko) && !/다$/.test(ko) && !seen.has(ko)) { seen.add(ko); out.push([ko, en]); } };
  for (const p of pairsOf(clip(mine, TERMS_MAX))) { const i = p.indexOf('='); if (i > 0) { const a = p.slice(0, i), b = p.slice(i + 1); if (hasHangul(b)) put(b, a); else put(a, b); } }
  if (isHorse(sit)) { if (/^(?:stud|mare|vet|rehab)$/.test(sit)) put('암말', 'mare'); for (const [k, e] of legWords()) put(k, e); for (const [k, e] of glossOf(GLOSS_HORSE)) put(k, e); for (const p of [...pairsOf(sitOf(sit).terms), ...pairsOf(HORSE_TERMS)]) { const i = p.indexOf('='); if (i > 0) put(p.slice(i + 1), p.slice(0, i)); } }
  for (const [k, e] of glossOf(GLOSS)) put(k, e);
  out.sort((a, b) => b[0].length - a[0].length);
  const by = new Map(out), re = new RegExp(`(^|[\\s(])((?:이|그|저|제|저희|우리|다른) )?(${out.map(x => x[0].replace(/[.*+?^$()[\]{}|\\]/g, '\\$&')).join('|')})${TAIL_KO}`, 'g');
  const made = s => s.replace(re, (m, h, d = '', w, j = '') => { let e = by.get(w); if (d && /^the /.test(e)) e = e.slice(4); return `${h}${d}${e}${josaEn(e, j)}`; });
  if (glossMade.size > 40) glossMade.clear();
  glossMade.set(key, made);
  return made;
}
// 말(馬) 이야기에서 임자말이 없으면 번역기가 I·you 로 지어낸다(임신했어요 → I'm pregnant) → 말의 몸·경주 이야기면 임자말을 넣어 준다
const MA_DOES = /swelling|통증|콧물|설사|털이|마[시셔신]|숨을|colic|injection|열이 (?:내|올)|버릇|습관|임신|태어|낳|뛰|뛸|뛴|이겼|우승|출전|데뷔|다쳤|다친|절어|절뚝|아파|아픈|아프|부었|부어|열이 ?(?:있|나)|땀|씹|절뚝|lameness|breeze|bone chip|골편|상처|흉터|염증|먹[어나었지고는]|나아|좋아졌|건강|회복|쉬[어게고었]|체중|몸무게|키가|몇 살|\d살|나이|순[해한하]|온순|얌전|예민|어려서|어린|컸[어네습]|자랐|분만|출발|나아|좋아졌|겁이|물어요|차요|걸어|걷|누워|눕|기침|숨|(?:수술|surgery)(?:을|은|를)? ?(?:했|한|하면|받)|은퇴|교배했|컨디션|상태가|잘 ?자|서 ?있|들어왔|교배했/;
const maWho = sit => ({ mare: 'the mare', stud: 'the stallion' }[sit] || 'the horse');
const MA_SELF = /데뷔할|뛸 ?수|이길 ?수|나을 ?수|회복할|출전할|완주|분만할 ?때/;
const maLead = (s, sit) => (MA_DOES.test(s) && !KO_ME.test(' ' + s) && !/(?:^|\s)(?:제|내) /.test(s) && !/\b(?:horse|mare|stallion|foal|sire|dam|jockey|trainer|vet|owner|colt|filly|yearling|barn|race)/i.test(s) && (MA_SELF.test(s) || !/(?:주세요|주시겠어요|싶어요|싶습니다|게요|겠습니다|까요\?|볼 ?수 ?있|봐도|드릴|합시다)/.test(s)) && !/(?:^|\s)(?:사람|손님|선생님|누가|누구|아내|남편|아들|딸|친구|직원)/.test(s) ? `${maWho(sit)}는 ${s}` : s);
// ‘다음 달에 경마장으로 보낼 수 있을까요’처럼 무엇을이 빠졌으면 말을 넣는다(넣지 않으면 you 로 지어낸다)
// 이 말은 잔디를 좋아해요 → I love this horse ✗ : 임자가 바뀌었으면(whoLikes) 제 생각에는 …, …하는 것으로 보여요, …합니까? 로 넣어 다시 옮긴다
const whoLikes = (ko, en) => /(?:^|\s)(?:말|암말|수말|종마|씨수말|망아지|아들|딸|아내|남편|아이|아기|친구|부모님|어머니|아버지|손님)(?:은|는|이|가|도) .*(?:좋아|싫어|무서워)[하해했]/.test(ko) && !KO_ME.test(' ' + ko) && /^(?:I|We|You|Do you|Don't you|Did you) (?:(?:really|also|don't|do not|didn't) )*(?:like|love|hate|enjoy|dislike|loved|liked|hated)\b/i.test(en);
const maLike = s => (/\?$/.test(s) ? s.replace(/(좋아|싫어|무서워)(?:해요|하나요|하는 편(?:인가요|이에요|이예요))\?$/, '$1합니까?') : s.replace(/(좋아|싫어|무서워)하는 (?:것|거) 같아요\.$/, '$1하는 것으로 보여요.').replace(/^(?!제 생각)(.*(?:좋아|싫어|무서워)해요\.)$/, '제 생각에는 $1'));
const maObj = s => (/달리게 [하해할한했]|데뷔시/.test(s) && !/[을를](?=\s)|(?:horse|mare|stallion|foal|colt|filly|yearling)(?:은|는|이|가)/i.test(s) ? s.replace(/^((?:.*(?:면|[아어해]서|는데|은데|니까|고) )?)(?=.*(?:달리게|데뷔시))/, '$1the horse를 ') : /보[내낼냈]|내보|출전시|뛰게|쉬게|걷게|데려|태우/.test(s) && !/[을를](?=\s)|말(?=[은이을도의과와하에들]|\s)|horse|mare|stallion|foal|colt|filly|yearling|메일|문자|연락|사람|사진|영상/i.test(s) ? s.replace(/(^|\s)(?=(?:(?:가볍게|천천히|조금|좀|며칠|한 달|경마장|목장|한국|미국|병원)\S* )?(?:보[내낼냈]|내보|출전시|뛰게|쉬게|걷게|데려|태우))/, '$1the horse를 ') : s);
// 말에게 먹이는 이야기인데 누구에게인지 없으면 넣어 준다(이 약은 얼마나 먹여야 돼요 → 내가 먹는 말이 되므로)
const maFeed = s => { if (!/먹[여이일였]/.test(s)) return s; if (/(?:약|medicine|진통제|항생제|supplements|영양제|사료|feed|hay|oats)/.test(s)) s = s.replace(/먹(여|이|일|였)/g, (m, v) => ({ 여: '줘', 이: '주', 일: '줄', 였: '줬' })[v]).replace(/(^|\s)((?:이|그) )?약(은|을|도)?(?= )/, (m, h, d = '', j) => `${h}${d}medicine${j === '도' ? '도' : '을'}`); return /(?:에게|한테)/.test(s) ? s : `the horse에게 ${s}`; };
// 수는 영어로 적는 꼴로 넣어야 틀리지 않는다: 50000달러 → five hundred dollars ✗, $50,000 → $50,000 ✓
const comma = n => String(n).replace(/\B(?=(\d{3})+$)/g, ','), JOSA_N = '(은|는|이에요|이|가|을|를|과|와|으로|로|예요|이요|이고|입니다|인데요|인가요|이나|까지|부터|에서|에|의|도|만|정도|쯤)?';
const LETTER_KO = { 에이: 'A', 비: 'B', 씨: 'C', 시: 'C', 디: 'D', 이: 'E', 에프: 'F', 지: 'G' };
function numSay(s, sit) {
  const H = isHorse(sit), num = (word, n, j) => `${word} ${n}${j ? josaEn(/[136780]$/.test(n) ? 'bat' : 'bee', j) : ''}`;
  s = s.replace(/(\d+(?:\.\d+)?) ?달러(짜리)?(?= (\d+)장)?/g, (m, n, a, c) => `$${comma(n)}${a ? '짜리' + (c ? ' 지폐' : '') : ''}`).replace(new RegExp(`(\\d+) ?원(?!래|하)${JOSA_N}(?=$|[\\s.,?!짜])`, 'g'), (m, n, j) => `${comma(n)} won${j ? josaEn('won', j) : ''}`).replace(/(\d+) ?(?:퍼센트|프로)(?!그|젝|포)/g, '$1%');
  s = s.replace(/(^|\s)(에이|비|씨|시|디|이|에프|지) ?(\d+)번? ?(?:탑승구|게이트)/g, (m, h, a, n) => `${h}gate ${LETTER_KO[a]}${n}`).replace(new RegExp(`(\\d+)번 ?(?:탑승구|게이트)${JOSA_N}(?=$|[\\s.,?!])`, 'g'), (m, n, j) => num('gate', n, j)).replace(new RegExp(`(\\d+)번 ?출구${JOSA_N}(?=$|[\\s.,?!])`, 'g'), (m, n, j) => (j === '에서' ? `exit ${n} 앞에서` : num('exit', n, j)));
  s = s.replace(new RegExp(`((?:방|객실|상장|전화|예약|편명|항공편) ?번호(?:가|는|이|은)?|hip number(?:가|는)?) ?(\\d+)(?:호|번)${JOSA_N}`, 'g'), (m, a, n, j) => `${a} ${n}${j ? josaEn(/[136780]$/.test(n) ? 'bat' : 'bee', j) : ''}`).replace(new RegExp(`(\\d+)호(?:실)?${JOSA_N}(?=$|[\\s.,?!])`, 'g'), (m, n, j) => num('room', n, j));
  s = s.replace(/케이 ?이 ?(?=\d)/g, 'KE ').replace(/(?:오즈|오제트|오 ?지) ?(?=\d)/g, 'OZ ').replace(/에이 ?에이 ?(?=\d)/g, 'AA ').replace(/유 ?에이 ?(?=\d)/g, 'UA ').replace(/델타 ?(?:항공 ?)?(?=\d)/g, 'DL ').replace(/(?:편명|항공편 번호|비행기 번호)(?=은|이|는|가|\s)/g, 'flight number').replace(/(\d+) ?펄롱/g, '$1 furlongs');
  s = s.replace(/(\d+)시 ?반(?=$|[\s.,?!에으쯤까부])/g, '$1:30').replace(/(\d+)(일|주일|주|달|개월|시간|년) ?전부터(?: 계속)?/g, '$1$2 동안').replace(/혈압(이|은)? ?(\d+)에 ?(\d+)/g, '혈압$1 $2 over $3').replace(/(\d+)(명|개|마리)/g, (m, n, u) => comma(n) + u);
  s = s.replace(/(\d+(?:\.\d+)?) ?킬로그램/g, '$1kg').replace(/(\d+(?:\.\d+)?) ?킬로미터/g, '$1km').replace(/(\d+(?:\.\d+)?) ?킬로(?=$|[\s.,?!]|이|예|를|가|는|나|정|쯤|로|만|입|였)/g, (m, n) => n + (/체중|몸무게|무게|가방|짐|luggage|나가|나갔|수하물|baggage|빠졌|쪘/.test(s) ? 'kg' : 'km')).replace(/(\d+) ?미터/g, (m, n) => comma(n) + ' meters');
  if (H) {
    s = s.replace(/^(?=\d+살(?:이|예|인|입))/, `${maWho(sit)}는 `).replace(/(\d+)초 ?([이삼사오육칠팔구일\d])(?=에|로|예요|였|이에요|입니|$|[.?!])/g, (m, n, d) => `${n}.${d in KD ? KD[d] : d}초`).replace(/(\d+)두(?=\s|와|의|를|가|나|예요|였|한|하|$)/g, '$1마리').replace(/(\d+)경주(?:에)? ?(\d+)번 ?(?:말|마)(?=$|[\s.,?!]|이|은|을|예)/g, 'race $1에 출전하는 number $2 말').replace(/(\d+)경주/g, 'race $1').replace(/(\d+)번 ?(?:말|마)(이|은|을|에게|의|도|이에요|예요)?(?=$|[\s.,?!])/g, (m, n, j = '') => (sit === 'sale' ? `hip number ${n}${josaEn(/[136780]$/.test(n) ? 'bat' : 'bee', j)}` : `number ${n} 말${j}`));
    if (sit === 'stud') s = s.replace(/(\d+)마리(와|과|하고|랑|를|을)? ?교배/g, '$1 mares를 교배').replace(/mares를 교배(했|하|할|해)/g, (m, v) => `mares를 cover${v}`).replace(/^(?!.*(?:stallion|씨수말|이 말|은 |는 ))(?=.*mares를 cover)/, 'the stallion은 ');
  }
  return s;
}
// 약은 먹는(eat) 것이 아니라 복용하는(take) 것
const PILL_KO = /(?:^|\s)(?:\S*(?:감기약|두통약|혈압약|당뇨약|수면제|진통제|해열제|소화제|항생제|지사제|멀미약|영양제|비타민|알약)|약|\S*알씩|\S*정씩)(?:을|은|이|도|만|를|는)?(?=\s)[^.?!]*먹/;
const pillKo = s => (PILL_KO.test(s) ? s.replace(/먹(었|고|으러|을|어|습|는|지|으면|던|나)/g, (m, v) => `복용${{ 었: '했', 고: '하고', 으러: '하러', 을: '할', 어: '해', 습: '합', 는: '하는', 지: '하지', 으면: '하면', 던: '하던', 나: '하나' }[v]}`) : s);
// 한 문장을 번역기에 넣을 꼴로
function forEn(ko, sit, mine) {
  let s = koEnd(numKo(squash(ko)));
  s = pillKo(numSay(s, sit));
  if (isHorse(sit)) for (const [re, to] of SAY_MA) s = s.replace(re, to);
  for (const [re, to] of PLAIN_SAY) s = s.replace(re, to);
  s = glossFor(sit, mine)(s);
  return isHorse(sit) ? maFeed(maObj(maLead(maEn(s), sit))) : s;
}

// ── 번역기에서 나온 영어 ── 공손하게, 그리고 늘 같은 꼴로 틀리는 것
const EN_FIX = [
  [/[’‘]/g, "'"], [/\s+([.,?!])/g, '$1'], [/\b(a) (?=(?:aisle|X-ray|hour|orange|egg|apple|umbrella|elevator|outlet|interpreter|advance|injured|old|empty|early|extra)\b)/gi, (m, a) => (a === 'A' ? 'An ' : 'an ')],
  [/\bthe the\b/gi, 'the'], [/\b(this|that|my|our|your|his|her|another|other) the\b/gi, '$1'], [/\b(\w+)( \1\b)+(?=[\s.,?!]|$)/gi, '$1'], [/\bstudy fee\b/gi, 'stud fee'], [/\b(has|have) been (?:inter|in|cross)breeding with\b/gi, '$1 been bred to'], [/\b(?:was |were |did )?(?:inter|in|cross)bre(?:eding|d) with\b/gi, 'was bred to'], [/\bpony\b/gi, 'foal'], [/\bponies\b/gi, 'foals'],
  [/^Give me (?!a (?:minute|second|moment))(.+?)\.?$/i, (m, x) => `Could I have ${x.replace(/,? please$/i, '')}, please?`], [/^I need you to (.+?)\.?$/i, (m, x) => `Could you ${x}, please?`], [/^(?:Show|Tell|Bring) me (.+?)\.?$/i, m => `Could you ${m.charAt(0).toLowerCase()}${m.slice(1).replace(/,? please\.?$|\.$/i, '')}, please?`],
  [/\bI'm gonna\b/gi, "I'm going to"], [/\bgonna\b/gi, 'going to'], [/\bwanna\b/gi, 'want to'], [/\bYou're got to\b/g, "You've got to"],
];
const EN_ART = /(^|[.?!] |\b(?:is|are|was|were|has|have|had|does|did|do|when|where|how|will|can|and|but|if|to|for|of|with|about|at|in|on|by|from|see|buy|rest|ride|sell|ship|send|call|ask|meet|since|after|before|than|while|because|that|think|hope|give|feed|put|keep|bring|take|check|like|know|sure|love|let|got|get|or|as) )(horse|mare|stallion|foal|sire|dam|damsire|jockey|trainer|farrier|yearling|filly|colt|racehorse|paddock|barn|starting gate|due date|stud fee|pedigree|temperament)(?=[\s.,?!']|$)(?! (?:race|racing|farm|breeding|sale|auction|feed|transport))/gi;
// 욕이나 낯 뜨거운 말로 옮기기도 한다(엉덩이가 힘 있어 보여요 → Your ass …). 엉덩이는 점잖은 말로 바꾸고, 나머지는 소리 내지 않게 한다(sayDoubt)
const EN_RUDE = /\b(?:asshole|shit\w*|bullshit|fuck\w*|bitch\w*|bastards?|dicks?|cocks?|pussy|cunt|sluts?|whores?|nigg\w*|fag\w*|penis|boobs?|tits?|jerk off|damn\w*|goddamn|crap\w*)\b/i;
function tidySay(en, ko, sit) {
  let s = squash(String(en || '').replace(/\ufffd+/g, '')).replace(/\b(ass|arse|butt)(es|s)?\b/gi, m => (isHorse(sit) ? 'hindquarters' : /s$/i.test(m) && !/^ass$/i.test(m) ? 'hips' : 'hip'));
  for (const [re, to] of EN_FIX) s = s.replace(re, to);
  if (isHorse(sit)) s = s.replace(EN_ART, (m, a, w) => `${a}${a && !/[.?!] $/.test(a) ? 'the ' : 'The '}${w.toLowerCase()}`);
  const k = squash(ko).replace(/[.?!]+$/, '');
  // 말(馬) 이야기인데 임자가 없으면 번역기가 내 몸이나 상대의 몸으로 지어낸다(목 상태는 어때요 → How's your neck?)
  if (isHorse(sit) && !/(?:^|\s)(?:저|제|내|나|당신|선생님|아내|남편|아이|아들|딸|친구|기수|직원)(?=\s|는|의|가|도|이)/.test(k)) s = s.replace(/\b(my|your) ((?:left |right |front |hind |fore |back )*(?:necks?|legs?|knees?|ankles?|fetlocks?|hocks?|hoof|hooves|feet|foot|back|mouth|teeth|tooth|tongue|shoulders?|hips?|hindquarters|belly|stomach|chest|ribs?|lungs?|heart|eyes?|ears?|nose|nostrils?|tendons?|muscles?|hair|coat|tail|pelvis|spine|wound|stitches|bandages?|pedigree|gait|stride|weight|appetite|temperature|pregnancy)\b)/gi, (m, a, b) => `${/^[A-Z]/.test(m) ? (sit === 'mare' ? 'Her' : 'His') : sit === 'mare' ? 'her' : 'his'} ${b}`);
  if (/드릴까요$/.test(k)) s = s.replace(/^(?:Can|May|Could|Should|Shall) I (.+)\?$/, 'Would you like me to $1?');
  if (/(?:주세요|주시겠어요|주실 ?수 ?있\S*|주십시오)$/.test(k)) s = s.replace(/\b(measure|check|take|examine|test) your (blood pressure|temperature|pulse|eyes?|teeth|tooth|back|knee|ankle|leg|arm|hand|foot|bag|luggage|baggage|picture|photo)\b/gi, '$1 my $2');
  if (!isHorse(sit) && !koMood(k).q && !/(?:^|\s)(?:아내|남편|아들|딸|아이|친구|어머니|아버지|부모|손님)/.test(k)) s = s.replace(/^(?:The|Your) (chest|head|stomach|back|throat|leg|legs|arm|knee|knees|ankle|foot|feet|ear|ears|eye|eyes|tooth|teeth|shoulder|neck|finger|wrist|hand|skin|nose|heart|belly|body) (hurts?|is|are|aches?|feels?|itch|has|have)\b/, 'My $1 $2').replace(/\bwhen you (breathe|walk|swallow|eat|sit|move|cough|run|stand|sleep|bend|touch)\b/, 'when I $1');
  if (/싶/.test(k)) s = s.replace(/^(I|We) want (?=to |a |an |the |some |my |this |that )/, "$1'd like ");
  if (/언제까지|며칠까지|몇 시까지/.test(k) && /야 ?(?:해|돼|하|되|합|됩)/.test(k)) s = s.replace(/^How (?:long|many days) (?:will|do|should|would) (I|we) (?:(?:have|need) to )?/, 'By when do $1 have to ');
  if (/(?:겠습니다|게요)$/.test(k)) s = s.replace(/^Let's /, "I'll ");
  s = s.replace(/\bThere (?:was|were) traffic jams?\b/, 'There was a lot of traffic');
  if (koMood(k).q) s = s.replace(/^((?:How|What|Where|When|Who|Which|Why) (?:is|are|was|were|do|does|did|can|could|should|will|would|much|many|long|far|old|big|often)\b.*)\.$/, '$1?');
  // 내가 할 일인데 you 로 짓는다(본사에 물어봐야 해요 → You have to ask). ‘…하셔야 해요’는 상대가 할 일
  if (!koMood(k).q && !/셔야|시어야/.test(k) && !KO_SUBJ.test(k) && /(?:물어|여쭤|확인|상의|의논|보고|허락|결정|전화|연락|준비|돌아|출발|나가|들어가|갈아타|일어나|찾아|끝내|보내|바꿔|(?:^|\s)(?:가|타|사|먹|자|받아|내))\S* ?(?:봐|보)?야 ?(?:해|돼|합|됩|하|되)\S*$/.test(k)) s = s.replace(/^You (have to|need to|should|must)\b(.*)$/, (m, a, b) => `I ${a}${b.replace(/\byour\b/g, 'my')}`);
  if (isHorse(sit) && !KO_ME.test(' ' + k)) s = s.replace(/\bI have (an?|some|the) ((?:[\w-]+ ){1,4}(?:in|on) (?:his|her|the|its) )/, "There's $1 $2");
  // ‘볼 수 있어요?’는 내가 볼 수 있는지, ‘봐 주실 수 있어요?’는 상대가 해 줄 수 있는지 묻는 말
  if (/(?:주실|줄) ?수 ?있/.test(k)) s = s.replace(/^Can (?:I|you) /, 'Could you '); else if (/(?:볼|갈|탈|살|받을|쓸|앉을|먹을|마실|이용할|예약할|주문할|빌릴|만날|걸을|찍을|맡길|낼|알|들을|들어갈|나갈|입어 볼|신어 볼|체크인할|주차할|구매할|둘|놓을|가져갈|옮길|바꿀) ?수 ?있(?:어요|나요|을까요|습니까)$|고 싶은데요? \S+$/.test(k)) s = s.replace(/^Can you /, 'Can I '); else if (/(?:낮출|깎을|할인할|고칠|배달할|해 줄|도와줄|만들) ?수 ?있(?:어요|나요|을까요|습니까)$/.test(k)) s = s.replace(/^Can I /, 'Can you ');
  if (/(?:도|면) ?(?:돼요|되나요|될까요|괜찮아요|괜찮을까요)$/.test(k)) s = s.replace(/^Can (?:you|I) /, 'May I ');
  if (/(?:주세요|십시오)[.?!]?$/.test(squash(ko)) && /^[A-Z][a-z]+ /.test(s) && !/[?]$/.test(s) && !/\bplease\b/i.test(s) && !/^(?:I|We|You|He|She|It|They|The|This|That|My|Our|There|No|Yes|Just|Don't|Two|One|More|If|When|Once|After|Before|As)\b/.test(s)) s = 'Please ' + s.charAt(0).toLowerCase() + s.slice(1);
  return cleanEn(s);
}

// ── 틀린 데가 없어 보이는지 ── 바로 소리 내어도 되는지 가른다. 어긋난 것이 있으면 그 까닭(화면에 보이는 말), 없으면 ''
const EN_NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, both: 2, couple: 2, pair: 2, twice: 2, half: 30, noon: 12 };
function numsEn(en) {
  const out = new Set(), s = toDigits(en).replace(/(\d),(?=\d{3})/g, '$1').toLowerCase();
  for (const m of s.matchAll(/\d+(?:\.\d+)?/g)) out.add(+m[0]);
  let big = 0, part = 0, on = false;
  const shut = () => { if (on) out.add(big + part); big = part = 0; on = false; };
  for (const w of s.split(/[^a-z0-9]+/)) {
    if (w in EN_NUM) { out.add(EN_NUM[w]); part += EN_NUM[w]; on = true; } else if (w === 'hundred' && on) part *= 100; else if (w === 'thousand') { big += (part || 1) * 1000; part = 0; on = true; } else if (w === 'million') { big += (part || 1) * 1e6; part = 0; on = true; } else if (w !== 'and') shut();
  }
  shut();
  return out;
}
// [우리말에 이것이 있으면, 영어에 이것이 있어야, 화면에 보일 말]
const FACT_EN = [
  ['왼', 'left', '왼쪽'], ['오른', 'right', '오른쪽'], ['앞다리', 'front|fore', '앞다리'], ['뒷다리', 'hind|back|rear', '뒷다리'], ['어제', 'yesterday|last night|last evening', '어제'], ['그제|그저께', 'day before|two days ago', '그저께'], ['오늘', "today|tonight|this (?:morning|afternoon|evening)", '오늘'], ['내일', 'tomorrow', '내일'], ['모레', 'day after|two days|in two', '모레'],
  ['지난 ?주', 'last week|past week', '지난주'], ['이번 ?주', 'this week|weekend', '이번 주'], ['다음 ?주', 'next week|next (?:mon|tues|wednes|thurs|fri|satur|sun)', '다음 주'], ['작년|지난해', 'last (?:year|season|spring|summer|fall|autumn|winter)', '작년'], ['올해', 'this (?:year|season|spring|summer|fall|autumn|winter)', '올해'], ['내년', 'next (?:year|season|spring|summer|fall|autumn|winter)', '내년'],
  ['월요일', 'monday', '월요일'], ['화요일', 'tuesday', '화요일'], ['수요일', 'wednesday', '수요일'], ['목요일', 'thursday', '목요일'], ['금요일', 'friday', '금요일'], ['토요일', 'saturday', '토요일'], ['일요일', 'sunday', '일요일'], ['주말', 'weekend', '주말'],
  ['오전', 'morning|a\\.?m', '오전'], ['오후', 'afternoon|p\\.?m', '오후'], ['달러', '\\$|dollar|buck|grand', '달러'], ['(?<=\\d)원', 'won|₩', '원'], ['화장실', 'restroom|bathroom|toilet|washroom|lavatory', '화장실'], ['공항', 'airport', '공항'], ['호텔', 'hotel', '호텔'], ['병원', 'hospital|clinic|doctor', '병원'], ['약국', 'pharmacy|drugstore', '약국'], ['여권', 'passport', '여권'], ['예약', 'reserv|book|appointment', '예약'], ['한국', 'korea', '한국'], ['비행기', 'flight|plane|air', '비행기'],
  ['택시', 'taxi|cab', '택시'], ['버스', 'bus|shuttle', '버스'], ['기차', 'train|railway', '기차'], ['열쇠|방 ?키', 'key', '열쇠'], ['수술', 'surger|operat|surgical', '수술'], ['임신', 'pregnan|in foal|expecting', '임신'], ['회의', 'meeting|conference', '회의'], ['계약', 'contract|agreement|deposit|down payment', '계약'], ['영수증', 'receipt', '영수증'], ['경찰', 'police', '경찰'], ['알레르기|알러지', 'allerg', '알레르기'], ['목장', 'farm|ranch', '목장'], ['농장', 'farm', '농장'],
].map(([k, e, n]) => [new RegExp(k), new RegExp(`(?:^|[^a-z])(?:${e})`, 'i'), n]);
const EN_NEG = /\b(?:not|no|never|nothing|none|nobody|without|neither|nor|cannot|unable|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|can't|couldn't|won't|wouldn't|haven't|hasn't|hadn't|shouldn't|ain't)\b|n't\b|\b(?:un(?:comfortable|available|able|happy|sure|safe)|out of|too \w+ to|sold out|missing|lost|instead|except|dis\w+|im\w+|broken|closed|declined?|refuse|fail(?:ed)?|barely|hardly|other than|rather than|stop(?:ped)?|gone|locked|empty|dead|less)\b/i;
const KO_NEG = /(?:^|\s)(?:안|못) (?!에 |의 |쪽)[가-힣]|(?:^|\s)(?:안|못)(?=[되돼하해했할먹가와왔갔갈맞좋아보봤볼들샀사쓰써썼나열닫매춥커비마줘줬줄나])|없|아니(?!에요\?|예요\?|죠\?)|지 ?않|지 ?마|말고|싫|모르|몰라|마세요|모자라|글쎄|아닐|아닌/;
const EN_MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const KO_GIVE = /(?:주세요|주십시오|주시겠어요|주시겠습니까|주실래요|주실 ?수 ?있\S*|주시면 .+|부탁\S*)[.?!]?$/;
function sayDoubt(ko, en) {
  const k = numKo(squash(ko)).replace(/(\d+)초 ?([일이삼사오육칠팔구])(?=에|로|예요|였|$)/g, (m, a, b) => `${a}.${KD[b]}초`), e = squash(en), m = koMood(ko);
  if (!e || !/[a-z]/i.test(e) || hasHangul(e)) return '영어로 바뀌지 않은 말이 있어요';
  if (EN_RUDE.test(e)) return '거친 말이 섞였어요';
  if (wordsOf(e).length < 2 && k.replace(/\s/g, '').length > 7) return '말이 많이 줄었어요';
  const ne = numsEn(e);
  for (const m of k.matchAll(/(?<!\d)(1[0-2]|[1-9])월/g)) if (!new RegExp(`\\b${EN_MONTH[m[1] - 1]}`, 'i').test(e) && !ne.has(+m[1])) return `‘${m[1]}월’이 달라졌을 수 있어요`;
  for (const x of k.replace(/\d+월/g, '').matchAll(/\d+(?:\.\d+)?/g)) { const v = +x[0]; if (v !== 1 && !ne.has(v) && !(v > 12 && v < 24 && ne.has(v - 12))) return `숫자 ‘${iga(x[0])} 달라졌을 수 있어요`; }
  if (![...k.matchAll(/\d|반|둘|두 |쌍|정오/g)].length) for (const v of ne) if (v > 3 && !/[일이삼사오육칠팔구십백천만]|열|셋|넷|다섯|여섯|일곱|여덟|아홉|스물|몇/.test(k)) return '하지 않은 숫자가 들어갔어요';
  for (const [a, b, name] of FACT_EN) if (a.test(k) && !b.test(e)) return `‘${iga(name)} 빠졌을 수 있어요`;
  if (whoLikes(squash(ko), e)) return '누가 그러는지가 바뀌었을 수 있어요';
  if (KO_GIVE.test(squash(ko)) && /^(?:(?:I|We)(?:'d| would|'ll| will|'m| am| want| can| could)?(?: like| going| want| trying)?(?: to)?|Let me|Shall I|May I|Can I) (?:send|give|help|show|tell|bring|call|take|lend|teach|make) you\b/i.test(e)) return '누가 하는지가 바뀌었을 수 있어요';
  if (/\b(?:like|want|wants|going|need|needs|have|plan|trying|try) to (?:lose|miss|fall|break|spill|drop|forget|get (?:hurt|sick|lost))\b/i.test(e) && !/체중|살을|몸무게|감량/.test(k)) return '뜻이 달라졌을 수 있어요';
  if (KO_NEG.test(k.replace(/밖에 ?(?:안|못|없)/g, '')) && !EN_NEG.test(e) && !/(?:지 ?않(?:을까요|나요|아요\?)|안 ?될까요|없(?:을까요|나요|어요\?)|아닌가요)/.test(k) && !(/얼마 ?안|별로|거의/.test(k) && /\b(?:little|few|almost|nearly)\b/i.test(e)) && !(/안 ?좋/.test(k) && /\b(?:bad|badly|poor|poorly|worse|terrible|wrong|sick|ill|sore|unwell|awful)\b/i.test(e))) return '‘아니다’라는 뜻이 빠졌을 수 있어요';
  if (!KO_NEG.test(k) && /\b(?:not|never|don't|doesn't|didn't|can't|cannot|won't|haven't|hasn't|isn't|aren't|wasn't)\b/i.test(e) && !/\?$/.test(e) && !/어렵|힘들|곤란|아직|전혀|별로|그만|서투|서툴|부족|빼고|빼 ?[주달]/.test(k)) return '‘아니다’라는 뜻이 끼어들었어요';
  if (m.sure && m.q && !KO_BEG.test(squash(ko)) && !/\?/.test(e)) return '묻는 말이 아니게 되었어요';
  if (m.sure && !m.q && /\?$/.test(e) && !KO_BEG.test(squash(ko)) && !/^(?:Could|Can|May|Would|Shall) /i.test(e)) return '묻는 말이 되었어요';
  return '';
}

// ── 낱말이 빠졌는지 ── 36-words.js 의 짝으로 견준다. 빠진 낱말을 영어로 바꿔 넣어 다시 옮기면(patchKo) 대개 고쳐진다: 서울 → Seattle ✗ → ‘Seoul에서 오래 살았습니다’ → Seoul ✓
const LEX_TAIL = '(?=$|[\\s.,?!]|은|는|이|가|을|를|과|와|으로|로|에|의|도|만|들|하|했|할|한|해|합|되|됐|돼|된|될|예요|입니|인|랑|부터|까지|처럼|보다|씩|쯤|님|나|받|중|동안|때|있|없|좀)', LEX_TAIL1 = '(?=$|[\\s.,?!]|은(?=$|\\s)|는(?=$|\\s)|이(?=$|\\s|에|예|나|랑)|가(?=$|\\s)|을(?=$|\\s)|를(?=$|\\s)|에|으로|로(?=$|\\s)|도(?=$|\\s)|만(?=$|\\s)|예요|이에|입니|하고)';
const rxEsc = s => s.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&');
let lexMade = null;
function sayLex() {
  if (lexMade) return lexMade;
  const read = (t, horse) => t.split(/[;\n]/).filter(x => x.includes('=')).map(x => { const i = x.indexOf('='), many = x[0] === '~', alts = x.slice(i + 1).split('/'); return { ko: x.slice(many ? 1 : 0, i), ins: many ? '' : alts[0], re: new RegExp(`(?:^|[^a-z])(?:${alts.join('|')})`, 'i'), horse }; });
  const make = list => { const by = new Map(); for (const x of list) if (!by.has(x.ko)) by.set(x.ko, x); const ks = [...by.keys()].sort((a, b) => b.length - a.length), one = ks.filter(k => k.length === 1), more = ks.filter(k => k.length > 1); return { by, re: new RegExp(`(?<=^|[\\s(])(?:(${more.map(rxEsc).join('|')})${LEX_TAIL}|(${one.map(rxEsc).join('|')})${LEX_TAIL1})`, 'g') }; };
  const life = read(SAY_WORDS, false), horse = read(SAY_WORDS_HORSE, true);
  return lexMade = { life: make(life), horse: make([...horse, ...life]), verbs: readVerbs(SAY_VERBS) };
}
// ‘기다리|기다려=wait/…’ : 줄기 가운데 하나로 시작하는 낱말이 있으면 이 영어 가운데 하나가 있어야 한다
const readVerbs = t => t.split(';').map(x => { const i = x.indexOf('='), ko = x.slice(0, i); return { ko: ko.split('|')[0].replace(/\[.*$/, ''), re: new RegExp(`(?:^|[\\s(]|안 ?|못 ?)(?:${ko})`), en: new RegExp(`(?:^|[^a-z])(?:${x.slice(i + 1).split('/').join('|')})`, 'i') }; });
// 빠진 낱말을 영어로 바꿔 넣은 우리말
const patchKo = (src, lost) => lost.filter(x => x.ins).reduce((s, x) => s.replace(new RegExp(`(^|[\\s(])${rxEsc(x.ko)}${TAIL_KO}`, 'g'), (m, h, j = '') => `${h}${x.ins}${josaEn(x.ins, j)}`), src);
// 말끝을 격식 있는 꼴로(…해요 → …합니다). 같은 뜻인데 번역기가 다르게 옮길 때가 있다
const KO_FORMAL = [[/(있|없|했|갔|왔|됐|었|았|겠|싶|좋|많|같|괜찮|맞|높|작|넓|좁)(?:어요|아요)(?=[.?!]?$)/, '$1습니다'], [/이에요(?=[.?!]?$)/, '입니다'], [/예요(?=[.?!]?$)/, '입니다'], [/해요(?=[.?!]?$)/, '합니다'], [/돼요(?=[.?!]?$)/, '됩니다'], [/가요(?=[.?!]?$)/, '갑니다'], [/와요(?=[.?!]?$)/, '옵니다'], [/려고요(?=[.?!]?$)/, '려고 합니다']];
const koFormal = s => { for (const [re, to] of KO_FORMAL) if (re.test(s)) return s.replace(re, to).replace(/니다\?$/, '니까?'); return s; };
// 우리말에 있는데 영어에 없는 낱말들 [{ ko, ins 넣을 영어(없으면 '') }]
function lostWords(ko, en, sit) {
  const L = sayLex(), H = isHorse(sit), { by, re } = H ? L.horse : L.life, s = numKo(squash(ko)), out = [];
  const act = s.replace(/((?:두|놓)고) ?(?:내|나[오왔온올]|왔|온|올|오)[가-힣]*/g, '$1').replace(/(마음에|맘에) ?들[가-힣]*/g, '$1').replace(/(통역 ?(?:앱|어플|프로그램))(?:으)?로 말(?:하|씀)\S*/g, '$1');      // 두고 내렸어요 → left 하나로 옮긴다. 마음에 들었어요는 듣다가 아니다
  let seen = 0;
  for (const m of s.matchAll(re)) { const x = by.get(m[1] || m[2]); seen++; if (x.ko === '주로' && /^주로(?=\s|$)/.test(s.slice(m.index)) || x.ko === '비' && /^비 ?\d/.test(s.slice(m.index)) || x.ko === '말' && MA_NOT.test(s) || x.ko === '사고' && /사고 ?(?:싶|팔|파)/.test(s) || x.ko === '이유' && H && !/이유(?:가|를|도)? ?(?:뭐|무엇|알|있|없|때문)/.test(s)) continue; if (!x.re.test(en) && !out.includes(x)) out.push(x); }
  if (out.length === 1 && out[0].ko === '말' && seen > 2) out.pop();               // 다른 낱말이 다 맞으면 ‘말’이 it·he 로 바뀐 것은 괜찮다
  for (const v of L.verbs) { const m = v.re.exec(act); if (m && !v.en.test(en)) { const i = m.index + (/^[\s(]/.test(m[0]) ? 1 : 0); out.push({ ko: act.slice(i).split(/[\s.,?!]/)[0] || v.ko, ins: '', verb: true }); } }
  return out;
}
// 임자말이 빠진 영어인지(내일 떠나요 → Leave tomorrow). 부탁하는 말이면 괜찮다
const EN_BARE = /^(?:Missed|Fell|Fall|Hurt|Broke|Slipped|Tripped|Caught|Keeps?|Think|Have|Feels?|Felt|Heard|Found|Brought|Ran|Run|Gets?|Can't|Couldn't|Didn't|Haven't|Won't|Go(?:ing)?|Went|Leave|Left|Arrived?|Return(?:ed)?|Back|Live[ds]?|Came|Come|Took|Eat|Ate|Stay(?:ed|ing)?|Start(?:ed|ing)?|Got|Made|Saw|Bought|Work(?:ed|s)?|Waited|Slept|Look(?:ed|ing)|Travell?ing|Want(?:ed|s)?|Need(?:ed|s)?|Had|Did|Been|Was|Were|Rest(?:ed)?|Met|Called|Sent|Paid|Used|Lost|Forgot|Booked|Reserved|Ordered|Checked|Changed|Buy|Learn(?:ed|ing)?|Stud(?:y|ied|ying)|Just|Only|Still|Already|Not|Never|Do not|Don't|Too|So|Very|Really|Try|Trying|Leaving|Coming|Arriving|Flying|Taking|Getting|Heading|Planning|Thinking|Hoping)\b/, KO_SUBJ = /(?:^|\s)\S+(?:은|는|이|가|께서)(?=\s)/;
const noSubject = (ko, en) => { const k = numKo(squash(ko)); return !koMood(k).q && !KO_BEG.test(k) && !/세요[.!]?$/.test(k) && !KO_SUBJ.test(k) && (EN_BARE.test(en) || /^It /.test(en) && /(?:있을|있었|묵|머물|지낼|지내|갈|떠날|돌아갈) ?(?:거|게|예정|겁)/.test(k)); };
// 땅 이름이 다른 땅 이름으로 바뀌었으면 되돌린다(서울 → Seattle: ‘Seoul에서’라고 넣어도 그렇게 옮긴다)
function placeBack(en, lost, ko, sit) {
  const gone = lost.filter(x => /^[A-Z]/.test(x.ins)), L = sayLex().life.by;
  if (gone.length !== 1) return en;
  const others = [...L.values()].filter(x => /^[A-Z]/.test(x.ins) && x.ins !== gone[0].ins && !ko.includes(x.ko) && new RegExp(`\\b${rxEsc(x.ins)}\\b`).test(en));
  return others.length === 1 ? en.replace(new RegExp(`\\b${rxEsc(others[0].ins)}\\b`, 'g'), gone[0].ins) : en;
}
// 한 문장을 번역기(run: 우리말 → 영어)로 옮긴다. 걸리는 데가 있으면 빠진 낱말을 영어로 바꿔 넣어 다시, 그래도 걸리면 말끝을 바꿔 한 번 더 옮기고 가장 덜 걸리는 것을 고른다
// → { en, why 걸리는 까닭(없으면 '') }
async function sayRun(ko, sit, mine, run) {
  const tries = [], best = () => tries.reduce((a, b) => (b.bad < a.bad ? b : a));
  const go = async src => {
    if (!src || tries.some(t => t.src === src)) return;
    let en = tidySay(await run(src), ko, sit), lost = lostWords(ko, en, sit);
    if (lost.length) { const back = placeBack(en, lost, ko, sit); if (back !== en) lost = lostWords(ko, en = back, sit); }
    const why = sayDoubt(ko, en), bare = noSubject(ko, en);
    tries.push({ src, en, lost, bare, why: why || (lost.length ? `‘${iga(lost[0].ko)} 빠졌거나 달라졌을 수 있어요` : ''), bad: lost.length + (why ? 1.5 : 0) + (bare ? 0.5 : 0) });
  };
  await go(forEn(ko, sit, mine));
  if (whoLikes(ko, best().en)) await go(maLike(best().src));
  if (best().bare) await go(`${isHorse(sit) && !/(?:갈|올|떠|돌아가|보낼|보내|연락|전화|살|묵|려고|시키|시킬|팔|찾|맡기)/.test(ko) ? maWho(sit) + josaEn('horse', '는') : '저는'} ${best().src}`);
  if (best().bad >= 1) await go(patchKo(tries[0].src, tries[0].lost));
  if (best().bad >= 1) await go(koFormal(best().src));
  const b = best();
  return { en: b.en, why: b.why, src: b.src, n: tries.length };
}

// ── 되옮겨 보기 ── 영어를 우리말로 다시 옮긴 글(back)에 내 말의 낱말이 남아 있는지. 표(36-words.js)에 있는 낱말은 이미 견주었으므로 표에 없는 것만 본다
// 옷을 다려야 하는데 → I have to wear clothes → 옷을 입어야 하는데 : ‘다려야’가 사라졌다
// 한 문장 옮기기: 이음말로 이어진 긴 말이면 나누어 옮기고, 어긋난 데가 있으면 통째로도 옮겨 보아 어긋나지 않은 쪽을 쓴다 → { en, why }
async function sayLine(ko, sit, mine, run) {
  const parts = clauseKo(ko);
  if (!parts) return sayRun(ko, sit, mine, run);
  const got = [];
  for (const p of parts) { const x = sayOne(p.ko, sit, true), y = x ? { en: x.x.en, why: '' } : await sayRun(p.ko, sit, mine, run); got.push({ en: p.lead ? `${p.lead} ${/^I\b/.test(y.en) ? y.en : y.en.charAt(0).toLowerCase() + y.en.slice(1)}` : y.en, why: y.why }); }
  const en = got.map(x => x.en).join(' '), why = (got.find(x => x.why) || {}).why || '';
  if (!why) return { en, why };
  const whole = await sayRun(ko, sit, mine, run);
  return whole.why || wordsOf(whole.en).length < wordsOf(en).length * 0.65 ? { en, why } : { en: whole.en, why: '' };
}
const KO_LIGHT = /^(?:하|했|할|한|해|되|됐|될|된|돼|있|없|이|그|저|제|내|네|예|우리|저희|보|봤|볼|본|봐|주|줄|줘|드리|드릴|가|갔|갈|간|오|왔|올|온|와|같|좋|싶|수|거|것|건|게|걸|때|중|뒤|전|후|더|덜|안|못|잘|좀|많|너무|정말|진짜|아주|매우|조금|다시|지금|이제|아직|벌써|또|왜|뭐|뭘|무|어디|언제|누|어떤|어떻|어때|어느|몇|얼마|여기|거기|저기|이거|그거|저거|이건|그건|이게|이런|그런|저런|아니|네|예|혹시|그냥|바로|먼저|일단|계속|아마|만|개|번|명|분|시|일|월|년|데|지|만한|경우|정도|대부분|보통|요즘|나중|다음|지난|이번|하루|직접|같이|함께|모두|다|꼭|참|전혀|별로|제일|가장|새|약간|잠깐|잠시|알|모르|들|나|한테|때문|덕분|위해|통해|대해|처럼|둘|셋|하나|그렇|이렇|그래|그러)/;
const CV = c => { const x = String(c || '').charCodeAt(0) - 0xAC00; return x < 0 || x > 11171 ? c : Math.floor(x / 28); };
function backLost(ko, back, sit) {
  const L = sayLex(), { by } = isHorse(sit) ? L.horse : L.life, s = numKo(squash(ko)).replace(/[.,!?~…]/g, ' '), bk = squash(back).split(/[\s.,!?]+/).filter(Boolean), flat = bk.join(''), heads = new Set(bk.flatMap(w => [CV(w[0]), CV(w[1])]));
  const known = w => by.has(w) || [...by.keys()].some(k => k.length > 1 && w.startsWith(k)) || L.verbs.some(v => v.re.test(w));
  for (const w0 of s.split(/\s+/)) {
    const w = koStem(w0);
    if (w.length < 1 || !hasHangul(w) || /\d/.test(w) || KO_LIGHT.test(w0) || known(w0) || known(w)) continue;
    if (flat.includes(w.slice(0, 2)) || heads.has(CV(w[0]))) continue;
    return w0;
  }
  return '';
}
