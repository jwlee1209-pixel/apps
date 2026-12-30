// ───────────────────────── 상대의 말 → 이런 뜻일 수 있어요 · 답 보기(Claude 없이) ─────────────────────────
// 자주 듣는 말이면 표(src/data/heard.txt)의 답을, 처음 듣는 말이면 말의 갈래와 그 안의 낱말로 지은 답을 낸다
const RE_MEMO = new Map(), reOf = e => { if (!RE_MEMO.has(e)) RE_MEMO.set(e, new RegExp(e.re, 'i')); return RE_MEMO.get(e); };
const HEARD_GROUPS = ['안부', '나에 대해', '권하는 말', '일 이야기', '상대의 사정', '고마움·사과', '말수 이야기', '곤란한 말', '헤어질 때'];      // 목록에 보이는 차례. 표의 갈래와 같아야 한다(test/unit.js)
const DARK = HEARD.find(e => e.id === 'dark');      // 가볍게 넘기면 안 되는 말: 어디에 있어도 먼저 본다
// 조사와 군말을 뺀 글: ‘식사는 좀 하셨어요’ → 식사하셨어요. 규칙마다 있는 그대로와 이것을 함께 본다
const FILL_WORD = /^(?:혹시|근데|그런데|그나저나|저기|저기요|음|어|아|좀|조금|진짜|정말|참|아주|되게|엄청|꽤|막|그럼|그러면|실례지만|죄송한데)$/, TAIL_JOSA = /(?<=[가-힣])(?:은|는|이|가|을|를|도)$/;
const looseKo = s => { const w = squash(s).replace(/[.,?!…]/g, ' ').split(/\s+/).filter(Boolean); return bareKo(w.filter((x, i) => i === w.length - 1 || !FILL_WORD.test(x)).map((x, i, a) => (i === a.length - 1 ? x : x.replace(TAIL_JOSA, ''))).join('')); };
// 마지막 문장부터 본다(묻는 말은 대개 끝에 온다). ‘네’, ‘그렇죠’처럼 갈래가 없는 말이면 그 앞 문장을 본다
function heardHit(text) {
  if (reOf(DARK).test(bareKo(text))) return DARK;
  const ss = sentencesKo(text).slice(-3).reverse();
  for (const s of ss) { const b = bareKo(s), l = looseKo(s); if (b.length < 2) continue; for (const e of HEARD) if (reOf(e).test(b) || l !== b && l.length > 1 && reOf(e).test(l)) return e; }
  return null;
}
// 처음 듣는 말의 갈래
const ASK_WORD = /뭐|뭘|뭔|무엇|무슨|어디|언제|누구|누가|왜|어떻게|어떤|어느|얼마|몇/;
const K_OFFER = /(?:실래요|할래요|갈래요|볼래요|드릴까요|할까요|갈까요|하시죠|가시죠|드시죠|합시다|갑시다|봅시다|하실래|가실래|어떠세요)$/;
const K_ORDER = /(?:주세요|주십시오|주시겠어요|해줘|해줘요|하세요|하십시오|마세요)$/;
const K_ASK = /(?:까|까요|나요|가요|니|냐|는지요|신가요|세요|으세요|죠|지요|어요|아요|예요|이에요|대요|래요)$/;
const K_GOOD = /좋|기쁘|기뻤|행복|신나|재밌|재미있|즐거|뿌듯|다행|잘됐|잘돼|설레|성공|드디어|최고/;
const K_BAD = /힘들|아프|아파|속상|싫|짜증|슬프|슬펐|걱정|답답|망했|망쳤|실패|떨어졌|잃어버|고장|못했|안됐|억울|무서|외로|지쳤|피곤|큰일|혼났|서운/;
function kindOf(text) {
  const last = sentencesKo(text).pop() || '', b = bareKo(last), all = bareKo(text), q = /[?？]\s*$/.test(squash(text));
  if (K_OFFER.test(b)) return 'offer';
  if (q || ASK_WORD.test(b) && K_ASK.test(b) || /(?:습니까|ㅂ니까|합니까|입니까|나요|는가요|은가요|인가요|신가요|을까요|일까요)$/.test(b)) return 'ask';
  if (K_ORDER.test(b)) return 'order';
  if (K_BAD.test(all)) return 'bad';
  if (K_GOOD.test(all)) return 'good';
  return 'tell';
}
// 상대가 쓴 낱말을 그대로 되풀이해 되묻기(‘목공이요?’): 처음 듣는 이야기에도 통하는 가장 쉬운 되묻기
const ECHO_NO = /^(?:저|나|너|제|내|그|이|거|것|걸|게|뭐|뭘|누구|어디|여기|저기|거기|그거|이거|저거|그것|이것|저것|때|분|데|수|말|일|점|편|쪽|번|우리|저희|자기|오늘|어제|내일|지금|요즘|아침|점심|저녁|주말|사람|생각|정도|조금|많이|하나|둘|모두|다들|이번|다음|지난|처음|마음|이야기|얘기|시간)$/;
function echoOf(text) {
  const ws = squash(text).replace(/[.,?!…]/g, ' ').split(/\s+/).reverse();
  for (const [re, min] of [[/^([가-힣A-Za-z0-9]{2,8})(?:을|를)$/, 2], [/^([가-힣A-Za-z0-9]{2,8})(?:이|가|에|에서|으로|로|랑|하고)$/, 2]]) for (const w of ws) { const m = re.exec(w); if (m && m[1].length >= min && !ECHO_NO.test(m[1]) && !/(?:하|되|보|오|가|있|없|같|싶)$/.test(m[1])) return m[1]; }
  return '';
}
const yoOf = w => w + (jongOf(w.slice(-1)) > 0 ? '이요' : '요');
const GENERIC = {
  ask: [['시간 벌기', '음, 잠깐 생각해 볼게요.'], ['되묻기', '저는 아직 잘 모르겠어요. 어떻게 생각하세요?'], ['솔직히', '그건 제가 잘 몰라요. 알게 되면 말씀드릴게요.'], ['다시 듣기', '한 번만 더 말씀해 주시겠어요? 제대로 듣고 싶어서요.']],
  yn: [['그럴 때', '네, 맞아요.'], ['아닐 때', '아니요, 그렇지는 않아요.'], ['시간 벌기', '음, 잠깐 생각해 볼게요.'], ['되묻기', '글쎄요. 어떻게 생각하세요?']],      // 묻는 낱말(뭐·어디·언제 …)이 없는 물음
  offer: [['좋을 때', '네, 좋아요.'], ['생각해 보기', '고마워요. 조금 생각해 보고 말씀드려도 될까요?'], ['사양', '말씀은 고마운데 이번에는 괜찮아요.'], ['알아보기', '어떤 건지 조금만 더 알려 주시겠어요?']],
  order: [['받을 때', '네, 알겠습니다.'], ['확인하기', '네. 언제까지 하면 될까요?'], ['시간 벌기', '확인해 보고 바로 말씀드릴게요.'], ['사양', '죄송해요. 그건 제가 하기 어려워요.']],
  bad: [['받아 주기', '아이고, 속상하셨겠어요.'], ['들어 주기', '무슨 일이 있으셨어요? 듣고 있을게요.'], ['알아주기', '그럴 만하셨네요.'], ['되묻기', '지금은 좀 어떠세요?']],
  good: [['맞장구', '와, 잘됐네요.'], ['되묻기', '그때 기분이 어떠셨어요?'], ['잇기', '어떻게 하신 거예요?'], ['알아주기', '듣기만 해도 기분이 좋아지네요.']],
  tell: [['맞장구', '아, 그렇군요.'], ['되묻기', '그다음엔 어떻게 됐어요?'], ['궁금해하기', '저는 잘 모르는 이야기라 더 궁금해요.'], ['짧게', '오, 그건 몰랐어요.']],
};
const ECHO_TAIL = { tell: '더 듣고 싶어요.', good: '더 듣고 싶어요.', bad: '어쩌다 그러셨어요?' };      // 상대가 쓴 낱말을 되풀이한 뒤에 붙이는 말
// Claude 의 답을 기다리는 동안 바로 할 수 있는 한마디
const FILLER = { ask: '음, 잠깐 생각해 볼게요.', offer: '아, 고맙습니다.', order: '네, 잠시만요.', bad: '아이고, 그러셨군요.', good: '와, 정말요?', tell: '아, 그렇군요.' };
// → { id 표에서 찾았으면, m 이런 뜻일 수 있어요, opts, care 가볍게 넘기면 안 되는 말인지 }
function bankReply(text) {
  const e = heardHit(text);
  if (e) return { id: e.id, m: e.m || '', opts: e.r.slice(), care: e.id === 'dark' };
  const kind = kindOf(text), k = kind === 'ask' && !ASK_WORD.test(bareKo(sentencesKo(text).pop() || '')) ? 'yn' : kind, noun = ECHO_TAIL[k] ? echoOf(text) : '', opts = GENERIC[k].map(([tag, s]) => ({ tag, s }));
  if (noun) opts.splice(1, 1, { tag: '되묻기', s: `${yoOf(noun)}? ${ECHO_TAIL[k]}` });
  return { id: '', m: '', opts, care: false };
}
const fillerOf = text => ({ tag: '우선', s: FILLER[kindOf(text)] });
