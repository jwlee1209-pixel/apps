// ───────────────────────── 내 우리말 → 외국어(Claude 없이) ─────────────────────────
// 키가 없거나 인터넷이 끊겨도 내가 하는 말을 이 기기 안에서 외국어로 바꾼다. 길은 셋이고 앞의 것이 이긴다
//  ① 앱에 적어 둔 문장(예시 문구·답 보기·한마디·more.txt)과 같은 말이면 그것   ② 틀(forms.txt)에 낱말·수·때를 끼운 것   ③ 앱 번역기(우리말 → 영어 → 외국어, 틀릴 수 있다)
//  ①②는 뜻이 맞는 말이라 바로 써도 된다(by 'set'). ③은 뜻을 되옮겨 보여 주고 고르게 한다(by 'own')
// 인식기는 띄어쓰기도 물음표도 들쭉날쭉하므로 모두 붙인 글(koKey)로 견준다. 끝맺음은 한 꼴로 모은다: …주실래요·주시겠어요 → 주세요. 중국어 통역의 것을 옮겼다
// ── 우리말 수 → 숫자 ──
const K1 = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 }, KU = { 십: 10, 백: 100, 천: 1000 };
const KN = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 네: 4, 넷: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 }, KT = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50 };
function sinoKo(s) {                                      // 삼백이십 → 320, 오만 → 50000, 칠공팔 → 708
  if (/^[영공일이삼사오육륙칠팔구]+$/.test(s) && (s.length > 1 || s in K1)) return +[...s].map(c => K1[c]).join('');
  let sum = 0, part = 0, d = null;
  for (const c of s) {
    if (c in K1) { if (d !== null) return null; d = K1[c]; } else if (c in KU) { part += (d === null ? 1 : d) * KU[c]; d = null; } else if (c === '만') { sum += (part + (d || 0) || 1) * 10000; part = 0; d = null; } else return null;
  }
  return sum + part + (d || 0);
}
const NATIVE = '(?:열한|열두|열세|열네|(?:열|스물|서른)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|한|두|세|네|석|넉|다섯|여섯|일곱|여덟|아홉|열|스무)';
const nativeKo = s => { const m = /^(열|스물|스무|서른|마흔|쉰)?(.*)$/.exec(s); return (m[1] ? KT[m[1]] : 0) + (m[2] ? KN[m[2]] || 0 : 0); };
const NAT_UNIT = '개월|개|명|분|사람|병|잔|컵|장|그릇|공기|인분|접시|켤레|벌|대|마리|박|주일|주|달|캔|상자|봉지|봉|갑|줄|군데|가지|권|시간|시|번째|번|정거장|살';
const SINO_UNIT = '유로|루피아|원|달러|페소|센트|만|일|월|년|층|번|호|호선|분|킬로미터|킬로그램|킬로|미터|센티|그램|세|퍼센트|프로|인분|인실|박|개월|주|등|착|마신|두|도';
const DAYS_NAT = { 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 열흘: 10, 보름: 15 };
const numKo = t => String(t || '')
  .replace(/(^|[\s,.(~])(이틀|사흘|나흘|닷새|엿새|열흘|보름)(?!달)/g, (m, h, d) => `${h}${DAYS_NAT[d]}일`).replace(/조식/g, '아침 식사')
  .replace(/(\d),(?=\d{3})/g, '$1')
  .replace(new RegExp(`(^|[\\s,.(~]|[가-힣](?=(?:열|스물|서른)?(?:두|세|네|다섯|여섯|일곱|여덟|아홉)\\s?(?:병|잔|장|그릇|인분|접시|켤레)))(${NATIVE})\\s?(${NAT_UNIT})(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, u) => (/^한$/.test(n) && /^(?:번|분|시|대|주|장)$/.test(u) && !/^(?:번|시|대|장)$/.test(u) ? m : `${h}${nativeKo(n)}${u}`))
  .replace(new RegExp(`(^|[\\s,.(~])([일이삼사오육륙칠팔구십백천만영공]+)\\s?(${SINO_UNIT})(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, u) => { const v = sinoKo(n); return v === null || /^(?:이|일|사|만)$/.test(n) && /^(?:분|일|주|도|두|번|원|만)$/.test(u) && !/^일(?:일|분|번)$|^이(?:일|분|번)$|^사(?:일|분|번)$/.test(n + u) ? m : `${h}${v}${u}`; })
  .replace(/(\d+)\s+(?=(?:유로|루피아|원|달러|페소|센트|시|분|일|월|층|번|호|명|개|병|잔|장|박|인분|킬로|그램|시간|그릇|마리|두|만|천|%|퍼센트))/g, '$1');
// ── 우리말을 한 꼴로 ──
const KO_FILL = /^(?:(?:저기요?|저(?!\s(?:건물|사람|분|옷|가방|신발|색|식당|가게|집|산|강|차|버스|말|그림|꽃|나무|간판|표지판|글자|음식|요리|방|자리|테이블|줄|문)(?:[은는이가을를도]|\s))|음+|어+|아+|그|혹시|저기 죄송한데요?|네|예|자|아저씨|아주머니|사장님|선생님|기사님|여기요)[\s,.]+)+(?=.)/;
const KO_SORRY = /^(?:죄송하지만|죄송한데요?|실례지만|실례합니다만?|미안하지만|미안한데요?)[\s,.]*(?=.{2})/;
// 끝맺음 → 한 꼴. 앞에서부터 맞는 것 하나
const KO_ENDS = [
  [/(?:주십시오|주실래요|주시겠어요|주시겠습니까|주실수있(?:어요|나요|을까요|습니까)|주시면(?:돼요|됩니다|감사하겠습니다|안될까요|안돼요|좋겠어요|좋겠습니다)|줄래요|줄수있(?:어요|나요|을까요)|줘요?|주셔요|주시죠|주시길바랍니다|주시기바랍니다)$/, '주세요'],
  [/(?:부탁해요|부탁합니다|부탁드려요|부탁드립니다|부탁드릴게요|부탁드려도될까요|부탁할게요)$/, '주세요'],
  [/어디(?:에|에서)?(?:있(?:어요|나요|습니까|죠|을까요|는지(?:알려주세요|아세요)?)|예요|에요|입니까|인가요|인지(?:알려주세요|아세요)?|죠|야|있어|요)?$|어딘가요$|어딥니까$|어딨어요$/, '어디예요'],
  [/얼마(?:예요|에요|입니까|인가요|죠|야|나해요|나하나요|요)?$|얼맙니까$/, '얼마예요'],
  [/(있|없|맛있|재미있)(?:나요|습니까|으세요|으신가요|을까요|죠|습니다|는데요|네요|어|으십니까)$/, '$1어요'],
  [/(?:될까요|되나요|됩니까|되죠|돼|되겠습니까|될지요|되요|(?<=[도면]|^)(?:괜찮을까요|괜찮나요|괜찮아요|괜찮습니까|괜찮으세요))$/, '돼요'],
  [/괜찮(?:을까요|나요|습니까|습니다|으세요|으신가요|죠|은가요)$/, '괜찮아요'],
  [/싶(?:습니다|은데요?|네요|어|었어요|거든요)$/, '싶어요'],
  [/(?:이에요|이예요|예요|에요|입니다|인데요?|이요|입니까|인가요|이죠|이야|이라고합니다|이라고해요|일까요)$/, '예요'],
  [/(?:할게요|하겠습니다|할께요|하려고요|하려고합니다|하려고해요|할거예요|할겁니다)$/, '할게요'],
  [/(하|가|되)(?:나요|죠|ㅂ니까)$/, (m, a) => ({ 하: '해요', 가: '가요', 되: '돼요' })[a]],
  [/합니까$|합니다$/, '해요'], [/갑니까$|갑니다$/, '가요'], [/됩니다$/, '돼요'], [/습니다$|습니까$/, '어요'], [/나요$/, '아요'],
];
function koKey(t) {
  let s = numKo(squash(String(t || '').normalize('NFC'))).replace(KO_FILL, '').replace(/[\s.,!?…~'"“”‘’()·:;]/g, '');
  for (const [re, to] of KO_ENDS) if (re.test(s)) { s = s.replace(re, to); break; }
  return s.replace(/(?<=[가-힣])(하나|둘|셋)(?=(?:만|더|씩)?(?:주세요|예요|살게요|있어요|할게요)$)/, (m, a) => ({ 하나: 1, 둘: 2, 셋: 3 }[a]) + '개');
}
// ── 적어 둔 문장과 견주기 ── 조사는 있어도 없어도 같은 말로 본다(출구가 어디예요 · 출구 어디예요)
const koCore = t => koKey(numKo(squash(String(t || '').normalize('NFC'))).replace(/[.,!?…~'"“”‘’()·:;]/g, ' ').split(/\s+/).map((w, i, a) => (i < a.length - 1 && w.length > 1 ? w.replace(/(?<=[가-힣\d]{2})(?:은|는|이|가|을|를)$|(?<=^(?:방|물|차|표|문|불|약|술|배|목|말|짐|돈|밥|국|이거|저거|여기|저기))(?:은|는|이|가|을|를)$/, '').replace(/^(?:이거|이것|이건|이게)$/, '이거') : w)).filter(w => w && !/^(?:좀|한번|혹시|조금|제발|그냥)$/.test(w)).join(' ')).replace(/사람(?=있어요)/, '분');
let poolMade = null;
function sayPool() {                                      // { ko, fo, k 한 꼴로 고친 글, g 두 글자 조각, sit }
  if (poolMade) return poolMade;
  const seen = new Set(), list = [], put = (o, sit) => { const id = o.ko + '|' + sit; if (!o.ko || !o.fo || /[○…_]/.test(o.fo + o.ko) || seen.has(id)) return; seen.add(id); list.push({ ko: o.ko, fo: o.fo, sit }); };
  for (const o of QUICK_RAW) put(o, '');
  for (const s of SITS) for (const g of LINES[s.id] || []) for (const o of g.list) put(o, s.id);
  const more = blocksOf(D_MORE);
  for (const sit in more) for (const [ko, fo] of more[sit]) put({ ko, fo }, sit);
  for (const b of BANK_ALL) for (const o of b.r) put(o, b.in ? (b.in.includes('horses') ? 'horse' : b.in[0]) : '');
  const df = new Map();
  for (const x of list) { x.k = koCore(x.ko); x.g = gramsOf(x.k); for (const g of x.g) df.set(g, (df.get(g) || 0) + 1); }
  poolMade = { list, w: g => Math.log((list.length + 1) / ((df.get(g) || 0) + 1)) + 0.3 };
  return poolMade;
}
const gramsOf = k => { const s = new Set(); for (let i = 0; i < k.length - 1; i++) s.add(k.slice(i, i + 2)); if (k.length === 1) s.add(k); return s; };
const digitsIn = k => (k.match(/\d+/g) || []).join(',');
const NOT_KO = /안|못|없|아니|말고|지마|빼|싫/;
// 우리말 한 문장과 가까운 적어 둔 문장들 [{ ko, fo, s 0~1 }]
function sayNear(ko, sit, max = 3) {
  const P = sayPool(), k = koCore(ko), g = gramsOf(k), d = digitsIn(k), no = NOT_KO.test(k);
  let mine = 0;
  for (const x of g) mine += P.w(x);
  const out = [];
  for (const x of P.list) {
    if (digitsIn(x.k) !== d) continue;
    let hit = 0, all = 0;
    for (const y of x.g) { const w = P.w(y); all += w; if (g.has(y)) hit += w; }
    if (!hit) continue;
    let s = 2 * hit / (mine + all);
    if (NOT_KO.test(x.k) !== no) s *= 0.6;
    if (x.sit === sit) s += 0.03; else if (x.sit && isHorse(sit) !== (x.sit === 'horse' || isHorse(x.sit))) s -= 0.05;
    out.push({ ko: x.ko, fo: x.fo, s, sit: x.sit });
  }
  const seen = new Set();
  return out.sort((a, b) => b.s - a.s).filter(x => !seen.has(x.fo) && seen.add(x.fo)).slice(0, max);
}
const SAME_AT = 0.86, NEAR_AT = 0.5;                       // 이만큼 같으면 그 말로 본다, 이만큼 비슷하면 ‘비슷한 말’로 곁들인다
// 잘못 들은 것 같은지: 소리로 견주어 적어 둔 문장과 거의 같은데 낱말이 하나 다르다(참가자리로 주세요 ↔ 창가 자리로 주세요). 없으면 null
const SOUND_AT = 0.88;
function misheard(ko, sit) {
  const k = koCore(ko);
  if (k.length < 6) return null;
  let best = null;
  for (const x of sayNear(ko, sit, 12)) { const b = koCore(x.ko); if (Math.abs(b.length - k.length) > 1) continue; const s = KOEN.sameSound(k, b); if (s >= SOUND_AT && s < 1 && (!best || s > best.s)) best = { ko: x.ko, fo: x.fo, s }; }
  return best && optOf({ ko: best.ko, fo: best.fo });
}
// 우리말을 문장으로: 부호, 그리고 인식기가 부호를 빼먹은 ‘…요 …’ ‘…다 …’. 필요·중요·담요의 ‘요’는 끝이 아니다
const koParts = t => squash(t).replace(/([.?!。])\s*/g, '$1\n').replace(/((?:(?<![필중주담소수개동])요|니다|[습입합됩갑옵십봅줍납랍립]니까|죠|네요|세요))\s+(?=[가-힣\d]{2,}(?:\s|$))/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean);
// 고른 문장이 내 말의 때를 빠뜨리거나(어제부터 설사를 해요 → 설사를 해요) 짝이 되는 다른 말로 바꾸지 않았는지(왼쪽 ↔ 오른쪽). 그렇다면 그 문장을 쓰지 않는다
const FACT_KO = ['어제', '그제|그저께', '오늘', '내일', '모레', '글피', '올해', '내년', '작년|지난해', '지난 ?주', '이번 ?주', '다음 ?주', '지난 ?달', '이번 ?달', '다음 ?달', '주말', '아침|조식', '점심', '저녁', '밤', '새벽', '오전', '오후', '정오', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일', '매일|날마다', '부터', '까지', '마다'].map(x => new RegExp(x));
const PAIR_KO = [['왼', '오른'], ['앞다리', '뒷다리'], ['위층', '아래층'], ['수말', '암말'], ['수망아지', '암망아지'], ['부마', '모마'], ['남자', '여자'], ['입구', '출구'], ['출발', '도착'], ['뜨거운', '차가운|시원한'], ['큰', '작은'], ['편도', '왕복'], ['입금', '출금'], ['사고 싶', '팔고 싶'], ['켜', '꺼'], ['열어', '닫아'], ['넣', '빼']].map(x => x.map(y => new RegExp(y)));
function sameFacts(mine, got, near) {
  const m = squash(mine), g = squash(got), thanks = /감사|고맙|고마|반갑/.test(m);
  for (const re of FACT_KO) if (!(thanks && /오늘/.test(re.source)) && (re.test(m) && !re.test(g) || near && !re.test(m) && re.test(g) && !/까지|부터/.test(re.source))) return false;
  return !PAIR_KO.some(([a, b]) => a.test(m) && !b.test(m) && b.test(g) && !a.test(g) || b.test(m) && !a.test(m) && a.test(g) && !b.test(g));
}
// 묻는 말인지: 1 묻는 말, 0 아닌 말, -1 글만으로는 모름. ‘매워요’는 끝을 올리면 묻는 말인데 인식기는 물음표를 적지 않는다
const KO_TELLS = /(?:니다|게요|네요|거든요|군요|구나|래요|주세요|십시오|시오|시죠|합시다|갑시다|말고요)$/, KO_SURE = /(?:(?<=[^만끝어떠지신\s])나요|까요?|니까|은가요|는가요|인가요|건가요|한가요|을래요|실래요|(?<!고생하|수고하|잘하|애쓰)셨어요|(?:좋아하|아|계|필요하|바쁘|피곤하|배고프|괜찮으|있으|없으|불편하|아프|원하|기억하)세요)$/;
const isAskKo = s => /\?\s*$/.test(s), isBegKo = s => /(?:주세요|주시겠어요|주실래요|주실 ?수 ?있(?:어요|나요|을까요)|부탁(?:드려요|드립니다|해요|합니다)|하세요|오세요|가세요|마세요)[.?!]?$/.test(s);
function koMood(s) {
  const t = squash(s).replace(/[~…]+$/, '');
  return /죠\?$/.test(t) ? -1 : /\?$/.test(t) ? 1 : /[.!。]$/.test(t) ? 0 : KO_SURE.test(t) ? 1 : KO_TELLS.test(t) ? 0 : KO_WH.test(t) ? 1 : -1;
}
const moodFits = (m, ko) => m < 0 || isBegKo(ko) || (m === 1) === isAskKo(ko);
// 고른 문장에 내가 하지 않은 낱말이 끼었는지: 바꿀 수 있어요? → ‘방을’ 바꿀 수 있어요?, 잃어버렸어요 → ‘표를’ 잃어버렸어요. 다른 말로 바꾸어 적은 것(핸드폰 → 휴대폰)은 내 쪽에도 짝이 없는 낱말이 남으므로 괜찮다
const FREE_KO = /^(?:네|예|아니요|아뇨|그럼|저|저는|전|제가|제|저희|저희는|좀|한번|혹시|조금|잠깐|잠깐만|정말|아주|너무|참|다시|여기|여기는|여기가|여기에|여기서|여기요|이거|이것|이건|이게|그거|저거|이|그|거기|지금|한|안녕하세요|감사합니다|고맙습니다|죄송합니다|죄송하지만|죄송한데요|실례지만|손님|선생님|기사님|저기요)$/;
const stemKo = w => w.replace(/(?<=.)(?:으로|에서|에게|한테|까지|부터|이랑|하고|이나|은|는|이|가|을|를|에|로|도|만|의|와|과|랑|나)$/, '');
function strayKo(a, b) {                                   // b 에만 있는 낱말(끝말은 빼고) 수
  const flat = s => numKo(squash(s)).replace(/주실 ?수 ?있[가-힣]+|주시겠[가-힣]+|주실래[가-힣]+/g, '주세요'), raw = flat(a).replace(/[\s.,!?]/g, ''), ws = flat(b).replace(/[.,!?~…]/g, ' ').split(/\s+/).filter(Boolean);
  return ws.slice(0, -1).filter(w => { const t = stemKo(w); return !FREE_KO.test(w) && !FREE_KO.test(t) && !raw.includes(t) && !(t.length > 2 && raw.includes(t.slice(0, 2))); }).length;
}
const addsWord = (mine, got) => strayKo(mine, got) > strayKo(got, mine), losesWord = (mine, got) => strayKo(got, mine) > strayKo(mine, got);      // 배가 어제부터 아파요 → ‘배’를 빠뜨리고 어제부터 아팠어요
const withSorry = x => ({ fo: LANG.neat(LANG.sorry + lowerHead(optOf(x).fo.replace(LANG.sorryRe, ''))), ko: '죄송하지만 ' + x.ko });
// 한 문장 → { fo, ko } 또는 null
function sayOne(ko, sit) {
  const s = squash(ko), m = koMood(s), sorry = KO_SORRY.exec(numKo(s)), body = sorry ? numKo(s).replace(KO_SORRY, '') : s, fits = (mine, x, near) => moodFits(m, x.ko) && sameFacts(mine, x.ko, near) && !(near && (addsWord(mine, x.ko) || losesWord(mine, x.ko)));
  const list = sayNear(s, sit, 6).filter(x => fits(s, x, true)), top = list[0], want = m < 0 && top ? /\s/.test(s) && !/(?:맛|멋|재미)있어요$/.test(s) && isAskKo(askKoEnd(s)) : null;
  const near = want === null ? top : list.find(x => x.s > top.s - 0.02 && isAskKo(x.ko) === want) || top;      // 글자가 같은 물음과 말이 둘 다 있으면 끝맺음으로 고르고, 나머지 하나는 ‘비슷한 말’로 곁들인다
  const same = near && near.s >= SAME_AT;
  if (same && (!near.sit || near.sit === sit)) return optOf({ fo: near.fo, ko: near.ko });
  const f = sayForm(koKey(body), x => fits(numKo(body), x));
  if (same && !(f && (/환불|취소|변경|바꾸|바꿀/.test(s)))) return optOf({ fo: near.fo, ko: near.ko });        // 자리에 매인 말은 틀이 낫다: ‘체크인할게요’는 공항이 아니면 호텔, 가게의 ‘환불돼요?’는 표를 물리는 말(退票)이 아니다
  if (f) return sorry ? withSorry(f) : f;
  const nb = sorry ? sayNear(body, sit, 6).find(x => fits(body, x, true)) : null;
  return nb && nb.s >= SAME_AT ? withSorry(nb) : null;
}
// ‘…는데 …’로 이은 말은 두 문장으로: 머리가 아픈데 약국이 어디예요 → 머리가 아파요. / 약국이 어디예요. 앞말은 끝맺은 꼴로 바꾼다. 못 나누면 null
const DE_KO = { 싶은: '싶어요', 아닌: '아니에요', 아픈: '아파요', 고픈: '고파요', 비싼: '비싸요', 싼: '싸요', 큰: '커요', 바쁜: '바빠요', 나쁜: '나빠요', 먼: '멀어요', 긴: '길어요', 짠: '짜요', 단: '달아요', 찬: '차요', 좋은: '좋아요', 많은: '많아요', 작은: '작아요', 늦은: '늦었어요', 괜찮은: '괜찮아요', 같은: '같아요', 하는: '해요', 되는: '돼요', 오는: '와요', 모르는: '몰라요', 드는: '들어요', 나는: '나요', 가는: '가요', 찾는: '찾아요', 먹는: '먹어요', 기다리는: '기다려요', 보이는: '보여요', 들리는: '들려요', 걸리는: '걸려요', 마시는: '마셔요' };
function endDe(w) {
  const code = c => c.charCodeAt(0) - 0xac00, tail = c => (/[가-힣]/.test(c) ? code(c) % 28 : -1);
  for (let n = Math.min(4, w.length); n; n--) if (Object.prototype.hasOwnProperty.call(DE_KO, w.slice(-n))) return w.slice(0, -n) + DE_KO[w.slice(-n)];
  const a = w.at(-1), b = w.at(-2) || '', j = tail(b);
  if (a === '는' && j >= 0) return j === 20 || j === 18 ? w.slice(0, -1) + '어요' : j ? w + '다' : w.slice(0, -2) + String.fromCharCode(b.charCodeAt(0) + 4) + '다';      // 있는·했는·없는 → …어요, 놓는 → 놓는다, 쓰는 → 쓴다
  if (a === '은' && j > 0) return w.slice(0, -1) + '다';
  if (a === '인' && j >= 0) return w.slice(0, -1) + (j ? '이에요' : '예요');
  if (a === '한' && b) return w.slice(0, -1) + '해요';
  return a === '운' && b && w !== '가운' ? w.slice(0, -1) + '워요' : '';
}
function splitDe(s) {
  const m = /^(\S.*?[는은인한운픈싼큰쁜먼긴짠단찬닌])데(?:요)?,?\s+(\S.*)$/.exec(squash(s));
  if (!m || Math.min(...m.slice(1).map(x => x.replace(/\s/g, '').length)) < 3) return null;
  const i = m[1].lastIndexOf(' ') + 1, e = endDe(m[1].slice(i));
  return e ? [m[1].slice(0, i) + e + '.', m[2]] : null;
}
// 한 문장을 통째로 모르면 나누어 본다. 두 쪽을 다 알 때만: 한쪽만 알면 번역기에 통째로 주는 편이 앞뒤를 살린다(표를 샀는데 바꿀 수 있어요)
function sayHalves(ko, sit) {
  const hit = sayOne(ko, sit), two = hit ? null : splitDe(ko), hs = two && two.map(x => sayOne(x, sit));
  return hs && hs.every(Boolean) ? two.map((x, i) => ({ ko: x, hit: hs[i] })) : [{ ko, hit }];
}
// 내 말 전체 → { set 모두 아는 문장이면 { fo, ko, twin 글자가 같은데 물음인 말(또는 물음이 아닌 말)도 있으면 그것 { fo, ko } }, parts [{ ko, hit }], near 비슷한 말 [{ fo, ko }] }
function sayOf(text, sit) {
  const parts = koParts(text).flatMap(ko => sayHalves(ko, sit)), set = parts.length && parts.every(p => p.hit) ? (xs => ({ fo: xs.map(p => p.hit.fo).join(' '), ko: xs.map(p => p.hit.ko).join(' ') }))(parts.filter((p, i) => !i || !bareFo(parts[i - 1].hit.fo).includes(bareFo(p.hit.fo)))) : null;
  const near = sayNear(text, sit, 4).filter(x => x.s >= NEAR_AT && !(set && bareFo(set.fo) === bareFo(x.fo))).slice(0, 2).map(x => optOf({ fo: x.fo, ko: x.ko }));
  if (set && parts.length === 1 && koMood(text) < 0) {
    const other = x => isAskKo(x.ko) !== isAskKo(set.ko) && !isBegKo(x.ko) && sameFacts(text, x.ko, true), t = sayNear(text, sit, 8).find(x => x.s >= SAME_AT && other(x) && !addsWord(text, x.ko)) || sayForm(koKey(text), other);
    if (t) set.twin = optOf({ fo: t.fo, ko: t.ko });
  }
  return { set, parts, near };
}
// 인식기는 물음표를 빼먹는다 → 묻는 말이면 붙인다(없으면 번역기가 ‘셔틀버스가 있습니다’로 옮긴다)
const KO_WH = /어디|언제|얼마|몇|무엇|뭐|뭘|왜|어떻게|누구|누가|어느|무슨|어떤|어때/, KO_ASKS = /(?:나요|까요?|니까|은가요|는가요|인가요|건가요|죠|지요|을래요|실래요|(?:좋아하|아|계|있으|하|드|오|가|되)(?:세요|셨어요|시나요)|수 ?있어요|수 ?있습니까|(?:도|면) ?(?:돼요|되나요)|있어요|있나요|맞아요)$/;
const askKoEnd = s => { const t = squash(s).replace(/[.。]$/, ''); return /[?!]$/.test(t) ? t : (KO_WH.test(t) && !/(?:주세요|습니다|십시오|드릴게요|할게요)$/.test(t)) || (KO_ASKS.test(t) && !/(?:^|\s)(?:저|저는|전|제|제가|저도|우리|저희)(?:\s|$)/.test(t) && !/(?:예약|알레르기|약속|일|문제|표|보험)(?:이|가)? ?있어요$/.test(t)) ? t + '?' : t; };
