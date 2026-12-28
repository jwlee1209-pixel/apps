// ───────────────────────── 내 우리말 → 적어 둔 일본어(Claude 없이) ─────────────────────────
// Claude 키가 없거나 Claude 에 닿지 않을 때: 내가 한 우리말이 앱에 적어 둔 문장(예시 문구·답 보기·한마디)과 같은 말이면 그 일본어를 쓴다. 뜻이 맞는 문장이라 자동 말하기에서 바로 말해도 된다
// 중국어 통역의 39-say.js 에서 견주는 쪽만 옮긴 것. 낱말을 갈아 끼우는 틀(수건 2장 → 수건 3장)은 아직 없다: 수·때·낱말이 하나라도 다르면 같은 말로 보지 않는다
// 인식기는 띄어쓰기도 물음표도 들쭉날쭉하므로 모두 붙인 글(koKey)로 견준다. 끝맺음은 한 꼴로 모은다: …주실래요·주시겠어요 → 주세요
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
const SINO_UNIT = '엔|원|달러|만|일|월|년|층|번|호|호선|분|킬로미터|킬로그램|킬로|미터|센티|그램|세|퍼센트|프로|인분|인실|박|개월|주|등|착|두|도';
const DAYS_NAT = { 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 열흘: 10, 보름: 15 };
const numKo = t => String(t || '')
  .replace(/(^|[\s,.(~])(이틀|사흘|나흘|닷새|엿새|열흘|보름)(?!달)/g, (m, h, d) => `${h}${DAYS_NAT[d]}일`).replace(/조식/g, '아침 식사').replace(/석식/g, '저녁 식사')
  .replace(/(\d),(?=\d{3})/g, '$1')
  .replace(new RegExp(`(^|[\\s,.(~]|[가-힣](?=(?:열|스물|서른)?(?:두|세|네|다섯|여섯|일곱|여덟|아홉)\\s?(?:병|잔|장|그릇|인분|접시|켤레)))(${NATIVE})\\s?(${NAT_UNIT})(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, u) => (/^한$/.test(n) && /^(?:번|분|시|대|주|장)$/.test(u) && !/^(?:번|시|대|장)$/.test(u) ? m : `${h}${nativeKo(n)}${u}`))
  .replace(new RegExp(`(^|[\\s,.(~])([일이삼사오육륙칠팔구십백천만영공]+)\\s?(${SINO_UNIT})(?=$|[\\s.,?!]|[가-힣])`, 'g'), (m, h, n, u) => { const v = sinoKo(n); return v === null || /^(?:이|일|사|만)$/.test(n) && /^(?:분|일|주|도|두|번|원|만)$/.test(u) && !/^일(?:일|분|번)$|^이(?:일|분|번)$|^사(?:일|분|번)$/.test(n + u) ? m : `${h}${v}${u}`; })
  .replace(/(\d+)\s+(?=(?:엔|원|달러|시|분|일|월|층|번|호|명|개|병|잔|장|박|인분|킬로|그램|시간|그릇|마리|두|만|천|%|퍼센트))/g, '$1');
// ── 우리말을 한 꼴로 ──
const KO_FILL = /^(?:(?:저기요?|저(?!\s(?:건물|사람|분|옷|가방|신발|색|식당|가게|집|산|강|차|버스|말|그림|꽃|나무|간판|표지판|글자|음식|요리|방|자리|테이블|줄|문)(?:[은는이가을를도]|\s))|음+|어+|아+|그|혹시|저기 죄송한데요?|네|예|자|사장님|선생님|기사님|여기요)[\s,.]+)+(?=.)/;
const KO_SORRY = /^(?:죄송하지만|죄송한데요?|죄송합니다만|실례지만|실례합니다만?|미안하지만|미안한데요?)[\s,.]*(?=.{2})/;
// 끝맺음 → 한 꼴. 앞에서부터 맞는 것 하나. 적어 둔 문장은 거의 ‘…습니다·…나요?’이고 말할 때는 ‘…어요’이므로 모두 해요체로 모은다
const KO_ENDS = [
  [/(?:주십시오|주실래요|주시겠어요|주시겠습니까|주시겠나요|주실수있(?:어요|나요|을까요|습니까|으세요|으신가요)|주시면(?:돼요|됩니다|감사하겠습니다|안될까요|안돼요|좋겠어요|좋겠습니다)|줄래요|줄수있(?:어요|나요|을까요)|줘요?|주셔요|주시죠|주시길바랍니다|주시기바랍니다)$/, '주세요'],
  [/(?:부탁해요|부탁합니다|부탁드려요|부탁드립니다|부탁드릴게요|부탁드려도될까요|부탁할게요)$/, '주세요'],
  [/어디(?:에|에서)?(?:있(?:어요|나요|습니까|죠|을까요|는지(?:알려주세요|아세요)?)|예요|에요|입니까|인가요|인지(?:알려주세요|아세요)?|죠|야|있어|요)?$|어딘가요$|어딥니까$|어딨어요$/, '어디예요'],
  [/얼마(?:예요|에요|입니까|인가요|죠|야|나해요|나하나요|요)?$|얼맙니까$/, '얼마예요'],
  [/(있|없)(?:나요|습니까|으세요|으신가요|으십니까|을까요|죠|습니다|는데요|네요|어)$/, '$1어요'],
  [/(?:될까요|되나요|됩니까|됩니다|되죠|돼|되겠습니까|될지요|되요|(?<=[도면])(?:괜찮을까요|괜찮나요|괜찮아요|괜찮습니까|괜찮으세요))$/, '돼요'],
  [/괜찮(?:을까요|나요|습니까|습니다|으세요|으신가요|죠|은가요)$/, '괜찮아요'],
  [/싶(?:습니다|은데요?|네요|어|었어요|거든요)$/, '싶어요'],
  [/어떤가요$|어떠세요$|어떻습니까$|어떠십니까$|어떨까요$/, '어때요'], [/건가요$|겁니까$|겁니다$/, '거예요'],
  [/(?:이에요|이예요|예요|에요|입니다|인데요?|이요|입니까|인가요|이죠|이야|이라고합니다|이라고해요|일까요)$/, '예요'],
];
// 줄기 → 해요체: 아프 → 아파요, 마시 → 마셔요, 춥 → 추워요, 모르 → 몰라요
const KO_PIRR = /(?:춥|덥|맵|어지럽|고맙|무섭|가볍|무겁|쉽|어렵|귀엽|아름답|반갑|가깝|시끄럽|뜨겁|차갑|더럽|싱겁|즐겁|미끄럽|가렵|어둡|부드럽|두껍)$/;
const korean = (i, v, j) => String.fromCharCode(0xac00 + i * 588 + v * 28 + j);
function haeyo(st) {
  const n = st ? st.charCodeAt(st.length - 1) - 0xac00 : -1, head = st.slice(0, -1);
  if (n < 0 || n > 11171) return st + '어요';
  const i = Math.floor(n / 588), v = Math.floor(n % 588 / 28), j = n % 28, a = x => (x === 0 || x === 8 ? 0 : 4);      // ㅏ·ㅗ 뒤에는 아, 나머지는 어
  if (/하$/.test(st)) return head + '해요';
  if (j) return KO_PIRR.test(st) ? head + korean(i, v, 0) + '워요' : /[듣걷]$/.test(st) ? head + korean(i, v, 8) + '어요' : st + (j !== 20 && a(v) === 0 ? '아요' : '어요');
  if (/[^따들]르$/.test(st)) { const p = head.charCodeAt(head.length - 1) - 0xac00; return p % 28 ? st + '어요' : head.slice(0, -1) + String.fromCharCode(0xac00 + p + 8) + (a(Math.floor(p % 588 / 28)) ? '러요' : '라요'); }
  if (v === 18) { const p = head ? head.charCodeAt(head.length - 1) - 0xac00 : -1; return head + korean(i, p >= 0 ? a(Math.floor(p % 588 / 28)) : 4, 0) + '요'; }
  return head + korean(i, { 8: 9, 13: 14, 20: 6, 11: 10 }[v] || v, 0) + '요';      // 오 → 와, 주 → 줘, 내리 → 내려, 되 → 돼
}
const KO_FEEL = /(?:열|기침|콧물|땀|피|냄새|소리|연기|고장|사고|불|멀미|화|생각|기억)[이가]?나요$/;      // ‘열이 나요’의 나요는 물음이 아니라 ‘나다’
function endKo(s) {
  if (KO_FEEL.test(s)) return s.replace(/[이가](?=나요$)/, '');
  let m = /^(.+?)(?:습니다|습니까)$/.exec(s) || /^(.*[았었했갔왔됐겠있없])(?:는데요?|네요|거든요|죠|나요)$/.exec(s);
  if (m) return haeyo(m[1]);
  const jong = (re, j) => { m = re.exec(s); return !!m && lastJong(m[2]) === j; }, open = c => String.fromCharCode(c.charCodeAt(0) - lastJong(c));
  if (jong(/^(.*)([가-힣])(?:니다|니까)$/, 17)) return haeyo(m[1] + open(m[2]));
  if (jong(/^(.*)([가-힣])(?:게요|께요|래요|거예요)$/, 8)) return (m[2] === '을' && m[1] ? m[1] : m[1] + open(m[2])) + '겠어요';      // 내릴게요·내릴 거예요 → 내리겠어요(내리겠습니다)
  if (/(?:까지|부터|에|시|은|언제)여나요$/.test(s)) return s.slice(0, -3) + '열어요';
  if (/운가요$/.test(s)) return s.slice(0, -3) + '워요';
  if ((m = /^(.+)(?:은가요|나요)$/.exec(s))) return haeyo(m[1]);
  if (jong(/^(.*)([가-힣])가요$/, 4)) return m[2] === '먼' ? m[1] + '멀어요' : m[2] === '긴' ? m[1] + '길어요' : haeyo(m[1] + open(m[2]));      // 큰가요 → 커요, 필요한가요 → 필요해요
  if ((m = /^(.+)네요$/.exec(s))) return haeyo(m[1]);
  return s;
}
function koKey(t) {
  const s = numKo(squash(String(t || '').normalize('NFC'))).replace(KO_FILL, '').replace(/[\s.,!?…~'"“”‘’()·:;]/g, ''), row = KO_ENDS.find(([re]) => re.test(s));
  return (row ? s.replace(row[0], row[1]) : endKo(s)).replace(/(?<=[가-힣])(하나|둘|셋)(?=(?:만|더|씩)?(?:주세요|예요|살게요|사겠어요|있어요|하겠어요)$)/, (m, a) => ({ 하나: 1, 둘: 2, 셋: 3 }[a]) + '개');
}
// ── 적어 둔 문장과 견주기 ── 조사는 있어도 없어도 같은 말로 본다(출구가 어디예요 · 출구 어디예요)
const KO_MONO = '방|물|차|표|문|불|약|술|배|목|말|짐|돈|밥|국|이거|저거|여기|저기|색|길|역|값|열|옷|집|컵|키|빵|손|발|코|눈|귀|이|피|비|면|탕|칼|팁|책';
const KO_JOSA = new RegExp(`(?<=[가-힣\\d]{2})(?:은|는|이|가|을|를)$|(?<=^(?:${KO_MONO}))(?:은|는|이|가|을|를)$`);
const KO_SOFT = /^(?:좀|한번|혹시|제발|그냥)$/;      // 뜻을 바꾸지 않는 말. ‘조금’은 부탁할 때만 뺀다(조금 깎아 주세요 · 조금 아파요)
const KO_ME = /^(?:저는|전|저희는|우리는|나는)\s+(?=.*\S)/;          // 일본어 문장에는 임자말이 없다: 저는 한국에서 왔어요 → 한국에서 왔어요
const koCore = t => {
  const ws = numKo(squash(String(t || '').normalize('NFC')).replace(KO_FILL, '').replace(KO_ME, '')).replace(/[.,!?…~'"“”‘’()·:;]/g, ' ').split(/\s+/).filter(Boolean), n = ws.length;
  if (n > 1 && /^않/.test(ws[n - 1]) && /.지$/.test(ws[n - 2])) { const st = ws[n - 2].slice(0, -1); ws.splice(n - 2, 2, ...(/.하$/.test(st) ? [st.slice(0, -1), '안', '해요'] : ['안', haeyo(st)])); }      // 나오지 않습니다 → 안 나와요, 작동하지 않습니다 → 작동 안 해요
  return koKey(ws.map((w, i) => (i < ws.length - 1 && w.length > 1 ? w.replace(KO_JOSA, '').replace(/^(?:이거|이것|이건|이게)$/, '이거') : w)).filter(w => !KO_SOFT.test(w) && !(w === '조금' && isBegKo(ws[ws.length - 1]))).join(' ')).replace(/사람(?=있어요)/, '분');
};
const gramsOf = k => { const s = new Set(); for (let i = 0; i < k.length - 1; i++) s.add(k.slice(i, i + 2)); if (k.length === 1) s.add(k); return s; };
const digitsIn = k => (k.match(/\d+/g) || []).join(',');
const NOT_KO = /안|못|없|아니|말고|지마|빼|싫/;
let poolMade = null;
function sayPool() {                                      // { ko 보일 우리말, as 견줄 우리말, ja, yomi, sit, k 한 꼴로 고친 글, g 두 글자 조각 }
  if (poolMade) return poolMade;
  const seen = new Set(), list = [], put = (o, sit, as = o.ko) => { const id = as + '|' + sit; if (seen.has(id)) return; seen.add(id); list.push({ ko: o.ko, as, ja: o.ja, yomi: o.yomi || '', sit }); };
  for (const o of QUICK) put(o, '');
  for (const s of SITS) for (const g of LINES[s.id] || []) for (const o of g.list) put(o, s.id);
  for (const [B, sit] of [[BANK, ''], [TRIP_BANK, ''], [ENTRY_BANK, 'entry'], [HORSE_BANK, 'horse']]) for (const b of B) for (const o of b.r) put(o, sit);
  for (const k in BANK_TYPE) for (const o of BANK_TYPE[k]) put(o, '');
  for (const id in SAY_MORE) for (const g of SAY_MORE[id]) for (const o of g.list) { const ks = o.ko.split('/'); for (const as of ks) put({ ja: o.ja, yomi: o.yomi, ko: ks[0] }, id === 'any' ? '' : id, as); }
  const df = new Map();
  for (const x of list) { x.k = koCore(x.as); x.g = gramsOf(x.k); for (const g of x.g) df.set(g, (df.get(g) || 0) + 1); }
  poolMade = { list, w: g => Math.log((list.length + 1) / ((df.get(g) || 0) + 1)) + 0.3 };
  return poolMade;
}
// 우리말 한 문장과 가까운 적어 둔 문장들 [{ ko, as, ja, yomi, s 0~1 }]
function sayNear(ko, sit, max = 3) {
  const P = sayPool(), k = koCore(ko), g = gramsOf(k), d = digitsIn(k), no = NOT_KO.test(k), flat = x => x.replace(/[\s.,!?]/g, ''), me = flat(ko), yes = x => /^(?:네|예)[,.\s]/.test(x);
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
    if (yes(x.as) !== yes(ko)) s -= 0.02;                 // 아픕니다 → ‘네, 아픕니다’가 아니라 ‘아픕니다’
    if (flat(x.as) === me) s += 0.02;
    out.push({ ko: x.ko, as: x.as, ja: x.ja, yomi: x.yomi, s, sit: x.sit });
  }
  const seen = new Set();
  return out.sort((a, b) => b.s - a.s).filter(x => !seen.has(x.ja) && seen.add(x.ja)).slice(0, max);
}
const SAME_AT = 0.86, NEAR_AT = 0.5;                       // 이만큼 같으면 그 말로 본다, 이만큼 비슷하면 ‘비슷한 말’로 보여 준다
// 우리말을 문장으로: 부호, 그리고 인식기가 부호를 빼먹은 ‘…요 …’ ‘…다 …’. 필요·중요·담요의 ‘요’는 끝이 아니다
const koParts = t => squash(t).replace(/([.?!。])\s*/g, '$1\n').replace(/((?:(?<![필중주담소수개동])요|니다|[습입합됩갑옵십봅줍납랍립]니까|죠|네요|세요))\s+(?=[가-힣\d]{2,}(?:\s|$)|(?:잘|또|네|제|이|그|저|좀|더|꼭|못|안|다|왜|몇|한|두|세)\s)/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean);
// 고른 문장이 내 말의 때를 빠뜨리거나(어제부터 설사를 해요 → 설사를 해요) 짝이 되는 다른 말로 바꾸지 않았는지(왼쪽 ↔ 오른쪽). 그렇다면 그 문장을 쓰지 않는다
const FACT_KO = ['어제', '그제|그저께', '오늘', '내일', '모레', '글피', '올해', '내년', '작년|지난해', '지난 ?주', '이번 ?주', '다음 ?주', '지난 ?달', '이번 ?달', '다음 ?달', '주말', '아침|조식', '점심', '저녁|석식', '밤', '새벽', '오전', '오후', '정오', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일', '매일|날마다', '부터', '까지', '마다'].map(x => new RegExp(x));
const PAIR_KO = [['왼', '오른'], ['앞다리', '뒷다리'], ['위층', '아래층'], ['수말', '암말'], ['수망아지', '암망아지'], ['부마', '모마'], ['남자', '여자'], ['입구', '출구'], ['출발', '도착'], ['뜨거운|따뜻한', '차가운|시원한|찬'], ['큰', '작은'], ['편도', '왕복'], ['입금', '출금'], ['입국', '출국'], ['사고 싶', '팔고 싶'], ['켜', '꺼'], ['열어', '닫아'], ['넣', '빼'], ['흡연', '금연'], ['체크인', '체크아웃'], ['한국어', '영어|일본어'], ['늦게', '일찍'], ['창가', '통로']].map(x => x.map(y => new RegExp(y)));
function sameFacts(mine, got, near) {
  const m = squash(mine), g = squash(got), thanks = /감사|고맙|고마|반갑/.test(m);
  for (const re of FACT_KO) if (!(thanks && /오늘/.test(re.source)) && (re.test(m) && !re.test(g) || near && !re.test(m) && re.test(g) && !/까지|부터/.test(re.source))) return false;
  return !PAIR_KO.some(([a, b]) => a.test(m) && !b.test(m) && b.test(g) && !a.test(g) || b.test(m) && !a.test(m) && a.test(g) && !b.test(g));
}
// 묻는 말인지: 1 묻는 말, 0 아닌 말, -1 글만으로는 모름. ‘매워요’는 끝을 올리면 묻는 말인데 인식기는 물음표를 적지 않는다
const KO_WH = /어디|언제|얼마|몇|무엇|뭐|뭘|왜|어떻게|누구|누가|어느|무슨|어떤|어때/, KO_ASKS = /(?:나요|까요?|니까|은가요|는가요|인가요|건가요|죠|지요|을래요|실래요|(?:좋아하|아|계|있으|하|드|오|가|되)(?:세요|셨어요|시나요)|수 ?있어요|수 ?있습니까|(?:도|면) ?(?:돼요|되나요)|있어요|있나요|맞아요)$/;
const KO_TELLS = /(?:니다|게요|네요|거든요|군요|구나|(?<!그)래요|주세요|십시오|시오|시죠|합시다|갑시다|말고요)$/, KO_SURE = /(?:(?<=[^만끝어떠지신\s])나요|까요?|니까|은가요|는가요|인가요|건가요|한가요|을래요|실래요|(?<!고생하|수고하|잘하|애쓰)셨어요|(?:좋아하|아|(?<!안녕히 ?)계|필요하|바쁘|피곤하|배고프|괜찮으|있으|없으|불편하|아프|원하|기억하)세요)$/;
const askKoEnd = s => { const t = squash(s).replace(/[.。]$/, ''); return /[?!]$/.test(t) ? t : (KO_WH.test(t) && !/(?:주세요|습니다|십시오|드릴게요|할게요)$/.test(t)) || (KO_ASKS.test(t) && !/(?:^|\s)(?:저|저는|전|제|제가|저도|우리|저희)(?:\s|$)/.test(t) && !/(?:예약|알레르기|약속|일|문제|표|보험)(?:이|가)? ?있어요$/.test(t)) || /\S ?돼요$/.test(t) && !/(?:안|못) ?돼요$/.test(t) ? t + '?' : t; };      // 카드 돼요 → 카드 돼요?
const isAskKo = s => /\?\s*$/.test(s), isBegKo = s => /(?:주세요|주시겠어요|주실래요|주실 ?수 ?있(?:어요|나요|을까요)|부탁(?:드려요|드립니다|해요|합니다)|하세요|오세요|가세요|마세요)[.?!]?$/.test(s);
function koMood(s) {
  const t = squash(s).replace(/[~…]+$/, '');
  return /죠\?$/.test(t) ? -1 : /\?$/.test(t) ? 1 : /[.!。]$/.test(t) ? 0 : KO_SURE.test(t) ? 1 : KO_TELLS.test(t) ? 0 : KO_WH.test(t) ? 1 : /^(?:네|예|아니요|아뇨)[,\s]/.test(t) || /^(?:저는|전|저희는|우리는|저도)\s/.test(t) && !/(?:도|면) ?돼요$/.test(t) ? 0 : -1;      // ‘네 맞아요’는 답이고, ‘저는 괜찮아요’는 내 이야기다
}
const moodFits = (m, ko) => m < 0 || isBegKo(ko) || (m === 1) === isAskKo(ko);
// 고른 문장에 내가 하지 않은 낱말이 끼었는지: 바꿀 수 있어요? → ‘방을’ 바꿀 수 있어요?, 잃어버렸어요 → ‘표를’ 잃어버렸어요. 다른 말로 바꾸어 적은 것(핸드폰 → 휴대폰)은 내 쪽에도 짝이 없는 낱말이 남으므로 괜찮다
const FREE_KO = /^(?:네|예|아니요|아뇨|그럼|저|저는|전|제가|제|저희|저희는|좀|한번|혹시|조금|잠깐|잠깐만|정말|아주|너무|참|다시|여기|여기는|여기가|여기에|여기서|여기요|이거|이것|이건|이게|그거|저거|이|그|거기|지금|한|안녕하세요|감사합니다|고맙습니다|죄송합니다|죄송하지만|죄송한데요|실례지만|손님|선생님|기사님|저기요)$/;
const stemKo = w => w.replace(/(?<=.)(?:으로|에서|에게|한테|까지|부터|이랑|하고|이나|은|는|이|가|을|를|에|로|도|만|의|와|과|랑|나)$/, '');
function strayKo(a, b) {                                   // b 에만 있는 낱말(끝말은 빼고) 수
  const flat = s => numKo(squash(s).replace(KO_FILL, '')).replace(/주실 ?수 ?있[가-힣]+|주시겠[가-힣]+|주실래[가-힣]+/g, '주세요'), raw = flat(a).replace(/[\s.,!?]/g, ''), ws = flat(b).replace(/[.,!?~…]/g, ' ').split(/\s+/).filter(Boolean);
  return ws.slice(0, -1).filter(w => { const t = stemKo(w); return !FREE_KO.test(w) && !FREE_KO.test(t) && !raw.includes(t) && !(t.length > 2 && raw.includes(t.slice(0, 2))); }).length;
}
const addsWord = (mine, got) => strayKo(mine, got) > strayKo(got, mine), losesWord = (mine, got) => strayKo(got, mine) > strayKo(mine, got);      // 배가 어제부터 아파요 → ‘배’를 빠뜨리고 어제부터 아팠어요
// 한 문장 → { ja, yomi, ko } 또는 null
function sayOne(ko, sit) {
  const s = squash(ko), m = koMood(s), sorry = KO_SORRY.exec(numKo(s)), fits = (mine, x) => moodFits(m, x.as) && sameFacts(mine, x.as, true) && !addsWord(mine, x.as) && !losesWord(mine, x.as);
  const list = sayNear(s, sit, 6).filter(x => fits(s, x)), top = list[0], want = m < 0 && top ? /\s/.test(s) && !/(?:맛|멋|재미)있어요$/.test(s) && isAskKo(askKoEnd(s)) : null;
  const near = want === null ? top : list.find(x => x.s > top.s - 0.02 && isAskKo(x.as) === want) || top;      // 글자가 같은 물음과 말이 둘 다 있으면 끝맺음으로 고르고, 나머지 하나는 twin 으로 곁들인다
  if (near && near.s >= SAME_AT) return { ja: near.ja, yomi: near.yomi, ko: near.ko };
  if (!sorry) return null;
  const body = numKo(s).replace(KO_SORRY, ''), nb = sayNear(body, sit, 6).find(x => fits(body, x));            // ‘죄송하지만 …’은 떼고 견준 뒤 일본어에도 붙인다
  return nb && nb.s >= SAME_AT ? { ja: 'すみません、' + nb.ja.replace(/^すみません、/, ''), yomi: nb.yomi && 'すみません、 ' + nb.yomi.replace(/^すみません、\s*/, ''), ko: '죄송하지만 ' + nb.ko } : null;
}
// 내 말 전체 → { set 모두 아는 문장이면 { ja, yomi, ko, twin 글자가 같은데 물음인 말(또는 물음이 아닌 말)도 있으면 그것, maybe 묻는 말인지 글로는 모름(이거 매워요) }, near 비슷한 말 [{ ja, yomi, ko }] }
function sayOf(text, sit) {
  const whole = sayOne(text, sit), parts = whole ? [text] : koParts(text), hits = whole ? [whole] : parts.map(p => sayOne(p, sit)), known = hits.length && hits.every(Boolean) ? hits.filter((h, i) => !i || !bareJa(hits[i - 1].ja).includes(bareJa(h.ja))) : null;
  const set = known ? { ja: known.map(h => h.ja).join(''), yomi: known.every(h => h.yomi) ? known.map(h => h.yomi).join('。 ') : '', ko: known.map(h => h.ko).join(' ') } : null;
  const near = sayNear(text, sit, 4).filter(x => x.s >= NEAR_AT && !(set && bareJa(set.ja) === bareJa(x.ja))).slice(0, 2).map(x => ({ ja: x.ja, yomi: x.yomi, ko: x.ko }));
  if (set && parts.length === 1 && koMood(text) < 0) {
    const t = sayNear(text, sit, 8).find(x => x.s >= SAME_AT && isAskKo(x.as) !== isAskKo(set.ko) && !isBegKo(x.as) && sameFacts(text, x.as, true) && !addsWord(text, x.as));
    if (t) set.twin = { ja: t.ja, yomi: t.yomi, ko: t.ko };
    set.maybe = !!t || isAskKo(set.ko) && !isBegKo(set.ko) && !isAskKo(askKoEnd(text));
  }
  return { set, near };
}
