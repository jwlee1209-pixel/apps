// ───────────────────────── 말하기 평가(v2.0): 말한 글 → 문법·발음·유창성 ─────────────────────────
// 음성 인식이 준 글과, 글이 새로 온 때(marks: [{ t, n 그때까지 낱말 수 }]) · 굳은 구간(segs: [{ t0, t1, text, conf, alts }])으로 잰다.
//  · 유창성: 1분에 낱말, 멈춤(1~3초 짧은 · 3초+ 긴), 평균 연속 낱말(멈추지 않고 이어 말한 낱말 수), 되풀이·군말
//  · 문법: Claude 판은 Claude가 찾은 오류, 웹 판은 한국어 화자가 자주 틀리는 유형의 규칙 검사 → 100낱말당 오류로 점수
//  · 발음: 소리 자체는 볼 수 없어서 ‘인식 명료도’(Claude가 고친 ‘실제로 한 말’과 인식 글을 맞춤, 또는 인식기 신뢰도·다른 후보)
//          + 고친 문장을 소리 내어 읽은 점수(기존 채점기 judge)
const AS_GAP = 1000, AS_LONG = 3000;   // 1초 넘게 새 글이 없으면 멈춤, 3초 넘으면 긴 멈춤(성과지표 ‘3초+ 침묵’)
const AS_UM = new Set(['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'uhm', 'ah', 'hmm', 'mm']);
const AS_TIMES = [30, 60, 120];
const clamp01 = x => Math.max(0, Math.min(1, x));
const round1 = x => Math.round(x * 10) / 10;
const lowToks = text => String(text || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);

// ── 유창성 ──
function fluencyOf(text, marks, startAt, endAt) {
  const sec = Math.max(1, (endAt - startAt) / 1000), min = sec / 60;
  const toks = lowToks(text), words = normWords(text).length;
  const ms = (marks || []).filter(m => m && m.t >= startAt && m.t <= endAt).sort((a, b) => a.t - b.t);
  const ts = [startAt, ...ms.map(m => m.t), endAt];
  let p1 = 0, p3 = 0, longest = 0, silent = 0;
  for (let i = 1; i < ts.length; i++) {
    const g = ts[i] - ts[i - 1];
    if (g >= AS_LONG) p3++; else if (g >= AS_GAP) p1++;
    if (g >= AS_GAP) silent += g;
    if (g > longest) longest = g;
  }
  // 멈추지 않고 이어 말한 덩어리마다 낱말 수(1초 넘게 멈추면 끊긴다)
  const runs = [];
  let prev = 0;
  for (let i = 0; i < ms.length; i++) {
    if (i === ms.length - 1 || ms[i + 1].t - ms[i].t >= AS_GAP) { runs.push(Math.max(0, ms[i].n - prev)); prev = Math.max(prev, ms[i].n); }
  }
  const rr = runs.filter(x => x > 0);
  const mlr = rr.length ? round1(rr.reduce((a, b) => a + b, 0) / rr.length) : toks.length;
  let rep = 0, um = 0;
  for (let i = 0; i < toks.length; i++) {
    if (AS_UM.has(toks[i])) { um++; continue; }
    if (i >= 1 && toks[i] === toks[i - 1]) { rep++; continue; }
    if (i >= 3 && toks[i] === toks[i - 2] && toks[i - 1] === toks[i - 3]) rep++;   // I think I think
  }
  return { sec: Math.round(sec), words, wpm: Math.round(words / min), p1, p3, perMin3: round1(p3 / min), longest: round1(longest / 1000), mlr, rep, um, talk: Math.round(100 * clamp01(1 - silent / 1000 / sec)) };
}
// 유창성 점수: 빠르기 30 · 긴 멈춤 30 · 이어 말하기 25 · 되풀이·군말 15
function fluScore(m) {
  if (!m || m.words < 3) return 0;
  const sRate = clamp01((m.wpm - 50) / 70);            // 1분에 50낱말 → 0, 120낱말 → 만점
  const sLong = clamp01(1 - m.perMin3 / 4);            // 1분에 긴 멈춤 0번 → 만점, 4번 → 0
  const sRun = clamp01((m.mlr - 2) / 6);               // 평균 연속 2낱말 → 0, 8낱말 → 만점
  const sDis = clamp01(1 - ((m.rep + m.um) / m.words) * 10);   // 100낱말에 되풀이·군말 10번 → 0
  return Math.round(100 * (0.3 * sRate + 0.3 * sLong + 0.25 * sRun + 0.15 * sDis));
}
// 유창성 칸마다 목표(화면 표와 시험이 같이 쓴다)
const FLU_TARGETS = [
  { k: 'wpm', t: '1분에 낱말', goal: 100, unit: '개', fmt: v => `${v}개` },
  { k: 'perMin3', t: '긴 멈춤(3초+) · 1분에', goal: 2, lower: true, fmt: v => `${v}번` },
  { k: 'p1', t: '짧은 멈춤(1~3초)', fmt: v => `${v}번` },
  { k: 'mlr', t: '평균 연속 낱말', goal: 6, fmt: v => `${v}개` },
  { k: 'dis', t: '되풀이·군말 · 100낱말에', goal: 3, lower: true, fmt: v => `${v}번` },
  { k: 'talk', t: '말한 시간 비율', goal: 70, fmt: v => `${v}%` },
];
const flu100 = m => (m && m.words ? round1(((m.rep + m.um) / m.words) * 100) : 0);

// ── 문법(웹 판 규칙 검사): 한국어 화자가 자주 틀리는 유형만 — Claude 판은 Claude가 전부 본다 ──
const AS_IRR = { go: ['went', 'gone'], come: ['came', 'come'], see: ['saw', 'seen'], do: ['did', 'done'], have: ['had', 'had'], make: ['made', 'made'], take: ['took', 'taken'], get: ['got', 'gotten'], say: ['said', 'said'], eat: ['ate', 'eaten'], run: ['ran', 'run'], buy: ['bought', 'bought'], think: ['thought', 'thought'], tell: ['told', 'told'], give: ['gave', 'given'], know: ['knew', 'known'], write: ['wrote', 'written'], feel: ['felt', 'felt'], leave: ['left', 'left'], win: ['won', 'won'], lose: ['lost', 'lost'], find: ['found', 'found'], bring: ['brought', 'brought'], sell: ['sold', 'sold'], pay: ['paid', 'paid'], meet: ['met', 'met'], keep: ['kept', 'kept'], begin: ['began', 'begun'], speak: ['spoke', 'spoken'], become: ['became', 'become'], send: ['sent', 'sent'], spend: ['spent', 'spent'], understand: ['understood', 'understood'], ride: ['rode', 'ridden'], drive: ['drove', 'driven'], fly: ['flew', 'flown'], break: ['broke', 'broken'], choose: ['chose', 'chosen'], forget: ['forgot', 'forgotten'], grow: ['grew', 'grown'], fall: ['fell', 'fallen'], throw: ['threw', 'thrown'], wear: ['wore', 'worn'], drink: ['drank', 'drunk'], sing: ['sang', 'sung'], swim: ['swam', 'swum'], teach: ['taught', 'taught'], catch: ['caught', 'caught'], hear: ['heard', 'heard'] };
const AS_PAST = Object.fromEntries(Object.entries(AS_IRR).map(([b, [p]]) => [p, b]));          // went → go
const AS_PP = Object.fromEntries(Object.entries(AS_IRR).filter(([, [p, pp]]) => p !== pp && p !== 'got').map(([, [p, pp]]) => [p, pp]));   // went → gone
const AS_REG_PAST = { visit: 'visited', watch: 'watched', train: 'trained', race: 'raced', work: 'worked', talk: 'talked', start: 'started', finish: 'finished', play: 'played', stay: 'stayed', check: 'checked', call: 'called', ask: 'asked', walk: 'walked', move: 'moved', try: 'tried' };
const pastOf = b => (AS_IRR[b] ? AS_IRR[b][0] : AS_REG_PAST[b] || b + 'ed');
function thirdS(v) {
  if (v === 'have') return 'has';
  if (v === 'do' || v === 'go') return v + 'es';
  if (/(s|sh|ch|x|z)$/.test(v)) return v + 'es';
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + 'ies';
  return v + 's';
}
const S3 = Object.fromEntries(['go', 'do', 'have', 'make', 'want', 'need', 'like', 'know', 'think', 'say', 'work', 'run', 'eat', 'come', 'take', 'get', 'look', 'seem', 'live', 'feel', 'help', 'play', 'train', 'race', 'win', 'mean', 'use', 'try', 'keep', 'show', 'give', 'buy', 'sell', 'see', 'talk', 'speak', 'understand', 'agree', 'believe', 'remember', 'love', 'hate', 'enjoy', 'start', 'finish', 'plan', 'study', 'teach', 'watch', 'ride', 'walk', 'drive', 'find', 'tell', 'ask', 'call', 'send', 'pay', 'spend', 'grow', 'change', 'move', 'become', 'check', 'depend', 'hope', 'include', 'matter', 'prefer', 'look', 'sound', 'stay', 'wait', 'wish'].map(v => [thirdS(v), v]));   // goes → go
const ING = { go: 'going', come: 'coming', work: 'working', study: 'studying', live: 'living', train: 'training', ride: 'riding', eat: 'eating', watch: 'watching', plan: 'planning', try: 'trying', talk: 'talking', run: 'running', wait: 'waiting', look: 'looking', make: 'making', take: 'taking', see: 'seeing', meet: 'meeting', hear: 'hearing', visit: 'visiting', buy: 'buying', sell: 'selling', use: 'using', check: 'checking', do: 'doing', get: 'getting', have: 'having', write: 'writing', drive: 'driving' };
const BASE_V = new Set(Object.values(S3));
const IT_V = new Set(['make', 'take', 'mean', 'seem', 'look', 'work', 'help', 'have', 'need', 'sound', 'matter', 'go']);
const IT_OBJ_BEFORE = new Set(['is', 'was', 'are', 'were', 'like', 'want', 'wants', 'keep', 'get', 'got', 'find', 'found', 'leave', 'left', 'put', 'call', 'called', 'think', 'thought', 'need', 'needs', 'saw']);
const AUX_BEFORE = new Set(['is', 'was', 'are', 'were', 'can', 'could', 'will', 'would', 'should', 'shall', 'may', 'might', 'must', 'did', 'does', 'do', "didn't", "doesn't", "don't", "won't", "can't", "couldn't", "wouldn't", "shouldn't", "mustn't", 'to', 'let', 'lets', "let's", 'make', 'makes', 'made', 'help', 'helps', 'helped', 'saw', 'see', 'sees', 'watch', 'watched', 'hear', 'heard', 'have', 'has', 'had', 'that', 'why', 'where', 'when', 'what', 'how', 'whether']);
const PRON_SUBJ = new Set(['i', 'you', 'we', 'they']);
const AS_TIME_PAST = /^(yesterday|ago)$/;
const AS_LAST = new Set(['night', 'week', 'month', 'year', 'time', 'weekend', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'season', 'summer', 'winter', 'spring', 'fall']);
const AS_NOW = new Set(['today', 'now', 'tomorrow', 'tonight', 'usually', 'always', 'often', 'sometimes', 'every', 'next', 'these', 'nowadays', 'still', 'again']);
const PAST_HINT_V = ['go', 'come', 'buy', 'see', 'meet', 'visit', 'watch', 'ride', 'train', 'race', 'work', 'talk', 'eat', 'take', 'get', 'make', 'win', 'lose', 'find', 'tell', 'start', 'finish', 'play', 'stay', 'spend', 'sell', 'check', 'call', 'ask'];
const NOT_PAST_BEFORE = new Set(['will', 'would', "i'll", "we'll", "they'll", "you'll", 'can', 'could', 'should', 'must', 'to', 'did', "didn't", "don't", 'do', 'might', 'may', 'usually', 'always', 'often', 'sometimes', 'never', "i'd", "we'd", "they'd", "you'd", 'if', 'that', 'when']);
// 규칙: re 는 소문자 낱말을 빈칸 하나로 이은 글에 맞춘다. fix(m) → 고친 말
const GR_RULES = [
  { re: /\b(i am|i'm|we are|we're|they are|they're|you are|you're) (agree|disagree)\b/g, fix: m => `${m[1].replace(/ am$| are$|'m$|'re$/, '')} ${m[2]}`, type: '동사 형태', hint: 'agree 앞에 필요 없는 말이 있어요.', why: 'agree는 동사라 be 동사 없이 써요: I agree.' },
  { re: /\b(he is|he's|she is|she's|it is|it's) (agree|disagree)\b/g, fix: m => `${m[1].split(/ |'/)[0]} ${m[2]}s`, type: '동사 형태', hint: 'agree 앞에 필요 없는 말이 있어요.', why: 'agree는 동사라 be 동사 없이, he·she 뒤에는 agrees.' },
  { re: /\b(it is|it's) depend(s)?\b/g, fix: () => 'it depends', type: '동사 형태', hint: 'depend는 동사예요.', why: '‘~에 달렸어요’는 It depends (on ~).' },
  { re: /\b(i'm|i am|he's|she's|we're|they're|you're|he is|she is|we are|they are|you are) (go|come|work|study|live|train|ride|eat|watch|plan|try|talk|run|wait|look)\b/g, fix: m => `${m[1]} ${ING[m[2]]}`, type: '동사 형태', hint: 'be 동사 바로 뒤 동사 모양을 보세요.', why: 'be 동사 뒤에 동사원형을 바로 쓰지 않아요: I\'m going(하는 중) 또는 I go(평소).' },
  { re: /\b(he|she|it) don't\b/g, fix: m => `${m[1]} doesn't`, type: '주어-동사 일치', hint: 'he·she·it 뒤 부정형을 보세요.', why: 'he·she·it 뒤에는 doesn\'t를 써요.' },
  { re: /\b(did|didn't|did not|does|doesn't|does not|do|don't|do not) (went|came|saw|did|took|ate|bought|gave|made|got|had|told|said|thought|knew|wrote|felt|left|won|lost|found|brought|sold|paid|met|kept|began|spoke|became|sent|spent|understood|rode|drove)\b/g, fix: m => `${m[1]} ${AS_PAST[m[2]]}`, type: '동사 형태', hint: 'do·does·did 뒤 동사 모양을 보세요.', why: 'do·does·did 뒤에는 동사원형을 써요: didn\'t go.' },
  { re: /\b(did|didn't) (i|you|he|she|it|we|they) (went|came|saw|did|took|ate|bought|gave|made|got|had|told|said|thought|knew|wrote|felt|left|won|lost|found|brought|sold|paid|met|kept|began|spoke|became|sent|spent|rode|drove)\b/g, fix: m => `${m[1]} ${m[2]} ${AS_PAST[m[3]]}`, type: '동사 형태', hint: 'did가 이미 과거를 나타내요.', why: 'Did you go? — did 뒤 동사는 원형.' },
  { re: new RegExp(`\\b(does|doesn't|does not|did|didn't|did not) (?:(he|she|it) )?(${Object.keys(S3).join('|')})\\b`, 'g'), fix: m => `${m[1]} ${m[2] ? m[2] + ' ' : ''}${S3[m[3]]}`, type: '동사 형태', hint: 'does·did 뒤 동사 모양을 보세요.', why: 'does·did 뒤에는 -s 없는 동사원형을 써요.' },
  { re: /\b(can|could|should|must|will|would|may|might) to ([a-z]+)\b/g, fix: m => `${m[1]} ${m[2]}`, type: '동사 형태', hint: 'can·will 같은 말 뒤를 보세요.', why: 'can·will·should 뒤에는 to 없이 동사원형.' },
  { re: /\b(can|could|should|must|will|would|may|might|can't|won't|couldn't|shouldn't|wouldn't) (went|came|saw|took|ate|bought|gave|made|had|goes|does|has|makes|wants|takes|comes|gets|says)\b/g, fix: m => `${m[1]} ${AS_PAST[m[2]] || S3[m[2]]}`, type: '동사 형태', hint: 'can·will 뒤 동사 모양을 보세요.', why: 'can·will·should 뒤에는 동사원형.' },
  { re: /\b(have|has|had|i've|we've|they've|you've) (went|saw|did|ate|wrote|took|gave|came|ran|began|spoke|became|rode|drove|flew|broke|chose|forgot|grew|fell|threw|wore|drank|sang|swam|knew)\b/g, fix: m => `${m[1]} ${AS_PP[m[2]]}`, type: '시제', hint: 'have 뒤 동사 모양(과거분사)을 보세요.', why: 'have·has 뒤에는 과거분사: have gone, have seen.' },
  { re: /\b(want|wants|wanted|need|needs|needed|try|tries|tried|plan|plans|planned|decide|decided|hope|hopes|hoped|like|likes|liked) (go|do|buy|see|make|check|ask|talk|meet|visit|sell|eat|get|take|know|send|start|finish|learn|study|speak|watch|find|bring|show|tell|come|use|improve|build|join|travel|stay|keep)\b/g, fix: m => `${m[1]} to ${m[2]}`, type: '빠진 말', hint: '두 동사 사이에 빠진 말이 있어요.', why: 'want·need·try·plan·hope 뒤에 동사가 오면 to를 붙여요: want to go.' },
  { re: /\blook(ing|s|ed)? forward to (see|meet|hear|work|talk|visit)\b/g, fix: m => `look${m[1] || ''} forward to ${ING[m[2]] || m[2] + 'ing'}`, type: '동사 형태', hint: 'look forward to 뒤 동사 모양을 보세요.', why: 'look forward to 의 to는 전치사라 -ing: look forward to seeing you.' },
  { re: /\b(suggest|suggested|suggests|recommend|recommended|recommends) to (buy|go|use|check|wait|try|sell|keep|do|see|visit|take)\b/g, fix: m => `${m[1]} ${ING[m[2]] || m[2] + 'ing'}`, type: '동사 형태', hint: 'suggest·recommend 뒤 동사 모양을 보세요.', why: 'suggest·recommend 뒤에는 -ing(또는 that절): I recommend buying.' },
  { re: /\bdiscuss(es|ed|ing)? about\b/g, fix: m => `discuss${m[1] || ''}`, type: '전치사', hint: 'discuss 뒤에 필요 없는 말이 있어요.', why: 'discuss는 바로 목적어를 받아요(about 없이).' },
  { re: /\bexplain(s|ed|ing)? about\b/g, fix: m => `explain${m[1] || ''}`, type: '전치사', hint: 'explain 뒤에 필요 없는 말이 있어요.', why: 'explain은 바로 목적어를 받아요: explain the plan.', major: false },
  { re: /\bexplain(s|ed|ing)? (me|us|him|her|them)\b/g, fix: m => `explain${m[1] || ''} to ${m[2]}`, type: '전치사', hint: 'explain 뒤에 빠진 말이 있어요.', why: '‘~에게 설명하다’는 explain (무엇) to me.' },
  { re: /\bmarried with\b/g, fix: () => 'married to', type: '전치사', hint: 'married 뒤 전치사를 보세요.', why: '‘~와 결혼한’은 married to.' },
  { re: /\bsince (\d+|two|three|four|five|six|seven|eight|nine|ten|a few|several|many) (years|months|weeks|days|hours)\b/g, fix: m => `for ${m[1]} ${m[2]}`, type: '전치사', hint: '기간 앞 전치사를 보세요.', why: 'since 뒤에는 시작 시점, 기간에는 for: for three years.' },
  { re: /\b(go|goes|went|going|come|comes|came|coming|get|gets|got|getting|arrive|arrived) to home\b/g, fix: m => `${m[1]} home`, type: '전치사', hint: 'home 앞에 필요 없는 말이 있어요.', why: 'home은 ‘집으로’라는 뜻까지 있어 to 없이: go home.' },
  { re: /\blisten(s|ed|ing)? (music|the|my|your|his|their|our|him|them|me|us|this)\b/g, fix: m => `listen${m[1] || ''} to ${m[2]}`, type: '전치사', hint: 'listen 뒤에 빠진 말이 있어요.', why: '‘~을 듣다’는 listen to ~.', major: false },
  { re: /\bsaid (me|us|him|her|them)\b/g, fix: m => `told ${m[1]}`, type: '어휘', hint: '‘~에게 말했다’를 다른 동사로.', why: '사람이 바로 오면 told me, said는 said to me.' },
  { re: /\bmore (better|worse|bigger|smaller|faster|slower|easier|harder|cheaper|older|younger|stronger|weaker|longer|shorter|higher|lower|larger|heavier|lighter|earlier|happier|busier)\b/g, fix: m => m[1], type: '비교급', hint: '비교하는 말이 겹쳤어요.', why: 'better·bigger는 이미 비교급이라 more를 쓰지 않아요.' },
  { re: /\b(?:the )?most (best|worst|biggest|smallest|fastest|slowest|easiest|hardest|cheapest|oldest|youngest|strongest|longest|highest|largest|happiest)\b/g, fix: m => `the ${m[1]}`, type: '비교급', hint: '최상급 말이 겹쳤어요.', why: 'best·biggest는 이미 최상급이라 most를 쓰지 않아요.' },
  { re: /\b(informations|advices|equipments|furnitures|luggages|baggages|knowledges|homeworks|feedbacks|evidences|softwares|machineries)\b/g, fix: m => m[1].replace(/s$/, ''), type: '단수·복수', hint: '셀 수 없는 명사예요.', why: 'information·advice·equipment는 셀 수 없어 -s를 붙이지 않아요.' },
  { re: /\bmuch (people|horses|times|things|questions|problems|cars|students|countries|years|days|races|friends|ideas|trainers|owners)\b/g, fix: m => `many ${m[1]}`, type: '단수·복수', hint: '셀 수 있는 것의 ‘많은’이에요.', why: '셀 수 있는 명사(복수) 앞에는 many, 셀 수 없으면 much.' },
  { re: /\bmany (information|advice|money|homework|equipment|furniture|luggage|knowledge|feedback|research)\b/g, fix: m => `a lot of ${m[1]}`, type: '단수·복수', hint: '셀 수 없는 것의 ‘많은’이에요.', why: '셀 수 없는 명사 앞에는 much 또는 a lot of.' },
  { re: /\bpeople (is|was)\b/g, fix: m => `people ${m[1] === 'is' ? 'are' : 'were'}`, type: '주어-동사 일치', hint: 'people은 몇 명일까요?', why: 'people은 복수라 are·were.' },
  { re: /\b(everyone|everybody|nobody|someone|somebody|anyone|anybody) (are|were|have)\b/g, fix: m => `${m[1]} ${{ are: 'is', were: 'was', have: 'has' }[m[2]]}`, type: '주어-동사 일치', hint: 'everyone은 단수로 봐요.', why: 'everyone·nobody는 단수 취급: everyone is.' },
  { re: /\bthere (is|was|'s) (many|several|two|three|four|five|six|seven|eight|nine|ten) ([a-z]+s)\b/g, fix: m => `there ${m[1] === 'was' ? 'were' : 'are'} ${m[2]} ${m[3]}`, type: '주어-동사 일치', hint: '뒤에 오는 것이 몇 개인지 보세요.', why: '뒤가 복수면 there are·there were.', major: false },
  { re: /\b(am|is|are|was|were|i'm|he's|she's|we're|they're|you're|be|been|very|so|really) interesting in\b/g, fix: m => `${m[1]} interested in`, type: '어휘', hint: '‘관심 있는’ 사람의 느낌이에요.', why: '사람이 관심 있으면 interested in, interesting은 ‘흥미로운(것)’.' },
  { re: /\b(i|we|they|you) very (like|love|want|enjoy|hate)\b/g, fix: m => `${m[1]} really ${m[2]}`, type: '어순', hint: 'very는 동사를 꾸미지 못해요.', why: '동사를 강조할 때는 really like, 또는 like ~ very much.' },
  { re: /\balmost (people|students|horses|trainers|owners|companies|countries|koreans|americans)\b/g, fix: m => `most ${m[1]}`, type: '어휘', hint: '‘대부분의’를 나타내는 말을 보세요.', why: '‘대부분의 ~’는 most ~(almost는 almost all ~).' },
  { re: /\breturn(s|ed|ing)? back\b/g, fix: m => `return${m[1] || ''}`, type: '어휘', hint: '같은 뜻이 겹쳤어요.', why: 'return에 이미 ‘돌아가다’가 있어 back을 붙이지 않아요.', major: false },
  { re: /\baccording to me\b/g, fix: () => 'in my opinion', type: '어휘', hint: '내 생각을 말할 때 쓰는 표현이 따로 있어요.', why: 'according to는 남의 말·자료에. 내 생각은 in my opinion.', major: false },
];
// 규칙 검사. text: 말한 글. 돌려줌 [{ said, better, type, hint, why, major, i(낱말 위치) }]
function ruleErrors(text) {
  const orig = String(text || '').replace(/[’‘]/g, "'").replace(/[^A-Za-z0-9' ]+/g, ' ').split(/\s+/).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
  const low = orig.map(w => w.toLowerCase());
  const line = low.join(' ') + ' ';
  const used = new Array(low.length).fill(false), out = [];
  const tokAt = idx => (line.slice(0, idx).match(/ /g) || []).length;
  const add = (i, k, better, r) => {
    if (k <= 0 || i < 0 || i + k > low.length) return;
    for (let x = i; x < i + k; x++) if (used[x]) return;
    for (let x = i; x < i + k; x++) used[x] = true;
    const said = orig.slice(i, i + k).join(' ');
    if (/^[A-Z]/.test(orig[i]) && orig[i] !== 'I') better = better[0].toUpperCase() + better.slice(1);
    better = better.replace(/\bi\b/g, 'I').replace(/\bi'(m|ve|ll|d)\b/g, "I'$1");
    if (said.toLowerCase() !== better.toLowerCase()) out.push({ said, better, type: r.type, hint: r.hint, why: r.why, major: r.major !== false, i });
  };
  for (const r of GR_RULES) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(line))) {
      const s = m[0].replace(/ $/, '');
      add(tokAt(m.index), s.split(' ').length, r.fix(m), r);
    }
  }
  // he·she·it + 동사원형(-s 빠짐). it은 목적어로도 쓰여(make it work, like it like that) 자주 틀리는 동사만
  for (let i = 0; i + 1 < low.length; i++) {
    if (!['he', 'she', 'it'].includes(low[i]) || !BASE_V.has(low[i + 1])) continue;
    if (low[i] === 'it' && (!IT_V.has(low[i + 1]) || (i > 0 && IT_OBJ_BEFORE.has(low[i - 1])))) continue;
    if (i > 0 && AUX_BEFORE.has(low[i - 1])) continue;
    add(i, 2, `${low[i]} ${thirdS(low[i + 1])}`, { type: '주어-동사 일치', hint: 'he·she·it 뒤 동사 모양을 보세요.', why: 'he·she·it 뒤 현재형 동사에는 -s를 붙여요: he goes, she has.' });
  }
  // a / an
  for (let i = 0; i + 1 < low.length; i++) {
    const nx = orig[i + 1], nl = low[i + 1];
    if (/^\d/.test(nl) || (nx.length > 1 && nx === nx.toUpperCase() && /[A-Z]/.test(nx))) continue;   // 숫자·약어는 소리로 정해져 건너뜀
    if (low[i] === 'a' && /^[aeiou]/.test(nl) && !/^(uni|use|usu|uti|ure|uro|eu|ewe|one|once|ufo)/.test(nl)) add(i, 2, `an ${nl}`, { type: '관사', hint: '뒤 낱말의 첫소리를 보세요.', why: '모음 소리로 시작하면 an: an apple, an hour.' });
    else if (low[i] === 'an' && /^[b-df-hj-np-tv-z]/.test(nl) && !/^(hour|honest|honor|honour|heir|herb)/.test(nl)) add(i, 2, `a ${nl}`, { type: '관사', hint: '뒤 낱말의 첫소리를 보세요.', why: '자음 소리로 시작하면 a: a horse, a big race.' });
  }
  // 지난 때(yesterday·last week·~ ago) 가까이에 현재형 — 과거형으로
  const timeAt = [];
  for (let i = 0; i < low.length; i++) {
    if (AS_TIME_PAST.test(low[i]) || (low[i] === 'last' && AS_LAST.has(low[i + 1]))) timeAt.push(i);
  }
  if (timeAt.length) for (let i = 0; i + 1 < low.length; i++) {
    if (!PRON_SUBJ.has(low[i]) || !PAST_HINT_V.includes(low[i + 1])) continue;
    if (i > 0 && NOT_PAST_BEFORE.has(low[i - 1])) continue;
    // 지난 때와 이 말 사이(와 바로 뒤)에 지금·앞으로·늘 하는 일을 뜻하는 말이 있으면 그대로 둔다(today I go again, I go there every week)
    if (!timeAt.some(t => Math.abs(t - i) <= 8 && !low.slice(Math.min(t, i), Math.max(t, i) + 5).some(w => AS_NOW.has(w)))) continue;
    add(i, 2, `${low[i]} ${pastOf(low[i + 1])}`, { type: '시제', hint: '언제 일인지 보세요.', why: '어제·지난주·~ 전 일은 과거형으로 말해요.', major: false });
  }
  return out.sort((a, b) => a.i - b.i);
}
// 규칙 검사로 찾은 곳을 고친 글(소리 내어 읽기·차이 보기용): 첫 글자 대문자, 끝에 마침표
function applyRuleFixes(text, errs) {
  const toks = String(text || '').replace(/[’‘]/g, "'").replace(/[^A-Za-z0-9' ]+/g, ' ').split(/\s+/).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
  for (const e of [...(errs || [])].sort((a, b) => b.i - a.i)) toks.splice(e.i, String(e.said).split(' ').length, ...String(e.better).split(' '));
  const s = toks.join(' ').replace(/\bi\b/g, 'I').replace(/\bi'(m|ve|ll|d)\b/g, "I'$1");
  return s ? s[0].toUpperCase() + s.slice(1) + (/[.?!]$/.test(s) ? '' : '.') : '';
}
// 100낱말당 오류(사소한 것은 반)로 문법 점수. 낱말이 적으면 20낱말로 본다
function gramScore(errs, words) {
  const w = Math.max(20, words || 0);
  const e = (errs || []).reduce((a, x) => a + (x.major === false ? 0.5 : 1), 0);
  return Math.max(0, Math.min(100, Math.round(100 - 4 * (e / w) * 100)));
}
// 문장 나누기(끝 부호 뒤)
function splitSents(text) {
  return (String(text || '').replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || []).map(s => s.trim()).filter(s => /[a-z]/i.test(s));
}
// 오류 없는 문장 비율(%)
function efsOf(said, errs) {
  const ss = splitSents(said);
  if (!ss.length) return null;
  const bad = ss.filter(s => (errs || []).some(e => e.said && s.toLowerCase().includes(String(e.said).toLowerCase()))).length;
  return Math.round(100 * (1 - bad / ss.length));
}

// ── 발음(인식 명료도) ──
const susKey = s => s.w + '>' + s.got;
const dedupeSus = list => { const seen = new Set(); return list.filter(s => (seen.has(susKey(s)) ? false : (seen.add(susKey(s)), true))); };
// Claude 판: Claude가 ‘실제로 한 말’(인식 실수만 고친 글)을 주면 인식 글과 맞춰, 잘못 알아들은 낱말 = 발음을 의심할 곳
function clarityFromSaid(heard, said) {
  const P = plainSent(said);
  if (!P.words.length || !normWords(heard).length) return null;
  const j = judge(P, [heard]);
  const n = j.toks.length, bad = j.toks.filter(t => t.st !== 'ok');
  const sus = bad.filter(t => t.st !== 'miss' && t.got).map(t => ({ w: t.w, got: t.got, cat: t.cat || '' }));
  return { score: Math.round(100 * clamp01(1 - (2.5 * bad.length) / Math.max(n, 1))), sus: dedupeSus(sus).slice(0, 10), n, bad: bad.length };
}
// 웹 판: 인식기 신뢰도(낱말 수로 가중 평균)와, 같은 구간의 다른 후보가 비슷한 소리로 갈린 낱말
function clarityFromSegs(segs) {
  let w = 0, c = 0;
  for (const s of segs || []) if (s && s.conf > 0 && s.text) { const n = Math.max(1, normWords(s.text).length); w += n; c += s.conf * n; }
  const sus = [];
  for (const s of segs || []) {
    const alts = ((s && s.alts) || []).filter(Boolean);
    if (alts.length < 2) continue;
    const a0 = normWords(alts[0]);
    for (const alt of alts.slice(1, 3)) {
      const a = align(a0, normWords(alt));
      a.st.forEach((st, k) => {
        if ((st !== 'near' && st !== 'sub') || !a.got[k]) return;
        const cat = whyWrong(a0[k], a.got[k]);
        if (cat || st === 'near') sus.push({ w: a0[k], got: a.got[k], cat });
      });
    }
  }
  return { score: w ? Math.round(100 * clamp01((c / w - 0.4) / 0.5)) : null, sus: dedupeSus(sus).slice(0, 10) };
}
// 발음 점수: 명료도 40 + 읽기 60(하나만 있으면 그것)
function pronScore(clarity, read) {
  if (read == null) return clarity == null ? null : clarity;
  if (clarity == null) return read;
  return Math.round(0.4 * clarity + 0.6 * read);
}
// 종합(있는 점수의 평균)과 수준(참고용)
function totalOf(g, p, f) {
  const xs = [g, p, f].filter(x => x != null);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
}
const LEVELS = [[88, 'C1', '상급'], [72, 'B2', '중상급'], [55, 'B1', '중급'], [38, 'A2', '초급'], [0, 'A1', '입문']];
const levelOf = t => { const l = LEVELS.find(x => t >= x[0]); return { lv: l[1], ko: l[2] }; };
const levelKo = lv => (LEVELS.find(x => x[1] === lv) || [0, lv, ''])[2];

// ── 고친 문장 차이(낱말 단위): [{ t: 'same'|'del'|'ins', w }] ──
function wordDiff(a, b) {
  const A = String(a || '').split(/\s+/).filter(Boolean), B = String(b || '').split(/\s+/).filter(Boolean);
  const k = w => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  const n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = k(A[i]) === k(B[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (k(A[i]) === k(B[j])) { out.push({ t: 'same', w: B[j] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: 'del', w: A[i++] });
    else out.push({ t: 'ins', w: B[j++] });
  }
  while (i < n) out.push({ t: 'del', w: A[i++] });
  while (j < m) out.push({ t: 'ins', w: B[j++] });
  return out;
}
// 소리 내어 읽을 문장 고르기: 4~20낱말, 의심 낱말·고친 곳이 든 문장 먼저, 차례는 그대로
function pickRead(text, hot, n = 3) {
  const ss = splitSents(text).filter(s => { const c = s.split(/\s+/).length; return c >= 4 && c <= 20; });
  if (!ss.length) { const ws = String(text || '').split(/\s+/).filter(Boolean); return ws.length >= 3 ? [ws.slice(0, 16).join(' ')] : []; }
  const hk = (hot || []).map(w => String(w).toLowerCase()).filter(Boolean);
  const rank = ss.map((s, i) => ({ s, i, hot: hk.filter(w => s.toLowerCase().includes(w)).length, len: s.split(/\s+/).length }));
  const chosen = [...rank].sort((a, b) => b.hot - a.hot || b.len - a.len).slice(0, n);
  return chosen.sort((a, b) => a.i - b.i).map(x => x.s);
}

// ── Claude 판 평가 묻기 ──
const AS_TYPES = ['시제', '주어-동사 일치', '관사', '전치사', '단수·복수', '동사 형태', '어순', '대명사', '어휘', '빠진 말', '비교급', '기타'];
function assessPrompt(task, text, sec) {
  const what = task && task.kind === 'flu' ? `This was the last round of a 4-3-2 speaking exercise (the same topic three times, with less time each round). Topic: "${task.topic || ''}".`
    : task && task.q ? `The learner was answering this question: "${task.q}".`
    : task && task.topic ? `The learner was talking about this topic: "${task.topic}".` : 'The learner spoke freely.';
  return [
    `You are an expert English speaking examiner. A Korean adult learner, who often talks about horses, racing and breeding, spoke English for about ${Math.round(sec || 0)} seconds. ${what}`,
    'Below is an automatic speech-recognition transcript. It has no reliable punctuation and may contain recognition mistakes (words the recognizer misheard).',
    `Transcript: "${String(text || '').replace(/"/g, "'").slice(0, 4000)}"`,
    'Evaluate grammar and word choice. Return JSON only, with these keys:',
    '"said": the transcript with punctuation and capital letters added and ONLY clear speech-recognition mistakes fixed (a word that makes no sense in context but sounds like one that does). Keep every grammar and word-choice error the learner made exactly as spoken. Do not add or remove other words.',
    '"misheard": array (max 8) of {"heard": "word(s) as in the transcript", "meant": "what the learner most likely said"}.',
    '"corrected": a natural, correct version of what the learner meant, close to their own words and order (fix grammar and word choice; do not rewrite or add new ideas).',
    `"errors": array (max 10) of real grammar or word-choice errors in "said", each {"said": "the exact wrong phrase copied from said", "better": "the corrected phrase", "type": one of ${AS_TYPES.map(x => `"${x}"`).join(', ')}, "hint": "a short Korean hint that helps the learner fix it without giving the answer", "why": "a short Korean explanation", "major": true if it changes the meaning or is a basic error, else false}. Do not list punctuation, capitalization, spelling or style preferences.`,
    '"good": one short Korean sentence about what the learner did well.',
    '"tip": one short Korean sentence: the single most useful thing to work on next.',
    '"level": the CEFR level this speech sample shows: "A1", "A2", "B1", "B2" or "C1".',
    'Write the Korean in plain polite style (해요체).',
  ].join('\n');
}
// Claude 답 다듬기(빈 값·잘못된 꼴 거르기)
function cleanAssess(v, text) {
  v = v && typeof v === 'object' ? v : {};
  const str = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const said = str(v.said, 4000) || str(text, 4000);
  const errs = (Array.isArray(v.errors) ? v.errors : []).map(e => ({
    said: str(e && e.said, 200), better: str(e && e.better, 200), type: AS_TYPES.includes(e && e.type) ? e.type : '기타',
    hint: str(e && e.hint, 200), why: str(e && e.why, 300), major: !(e && e.major === false),
  })).filter(e => e.said && e.better && e.said.toLowerCase() !== e.better.toLowerCase()).slice(0, 10);
  const mis = (Array.isArray(v.misheard) ? v.misheard : []).map(x => ({ heard: str(x && x.heard, 80), meant: str(x && x.meant, 80) })).filter(x => x.heard && x.meant && x.heard.toLowerCase() !== x.meant.toLowerCase()).slice(0, 8);
  const level = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(v.level) ? v.level : '';
  return { said, corrected: str(v.corrected, 4000) || said, errs, mis, good: str(v.good, 300), tip: str(v.tip, 300), level };
}
// 평가 기록 한 줄(store.evals): 점수·지표만, 말한 글은 1,500자까지
function evalRecord(o) {
  const m = o.flu || {};
  return {
    id: 'e' + (o.ts || 0).toString(36) + Math.random().toString(36).slice(2, 5), d: o.d, ts: o.ts, task: o.kind, topic: String(o.topic || '').slice(0, 120),
    sec: m.sec || 0, words: m.words || 0, g: o.g == null ? null : o.g, p: o.p == null ? null : o.p, f: o.f, t: totalOf(o.g, o.p, o.f), lv: o.lv || levelOf(totalOf(o.g, o.p, o.f)).lv,
    src: o.src, e: (o.errs || []).length, m: { wpm: m.wpm || 0, p1: m.p1 || 0, p3: m.p3 || 0, mlr: m.mlr || 0, rep: m.rep || 0, um: m.um || 0, talk: m.talk || 0 },
    x: o.keepText === false ? '' : String(o.text || '').slice(0, 1500),
  };
}
// 최근 평가의 평균(로드맵·달 기록)
function evalAvg(evals, fromDay, toDay) {
  const xs = (evals || []).filter(e => e && e.d >= fromDay && e.d <= toDay);
  if (!xs.length) return null;
  const av = k => { const v = xs.map(e => e[k]).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  return { g: av('g'), p: av('p'), f: av('f'), t: av('t'), n: xs.length };
}
