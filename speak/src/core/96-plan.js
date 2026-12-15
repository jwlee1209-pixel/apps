// ───────────────────────── 하루 30분 프로그램 · 요일별 주제 · 6개월 로드맵 · 성과지표 ─────────────────────────
// 하루 30분: 복습 5 → 쉐도잉 5 → 패턴 5 → 실전 회화 10 → 교정·반복 5. 하루 30분 중 20분 넘게 직접 말하기.
const DAY30 = [
  { k: 'rev', at: '0~5분', t: '복습', d: '전날 배운 표현을 보지 않고 말하기' },
  { k: 'shd', at: '5~10분', t: '쉐도잉', d: '짧은 문장을 듣고 리듬·억양 따라 말하기' },
  { k: 'pat', at: '10~15분', t: '패턴 자동화', d: '패턴 3개로 15문장 만들기' },
  { k: 'talk', at: '15~25분', t: '실전 회화', d: '즉문즉답과 상황극' },
  { k: 'fix', at: '25~30분', t: '교정 및 반복', d: '틀린 표현 3개를 스스로 고쳐 다시 말하기' },
];
// 요일별 주제(0 = 일요일). qg: 즉문즉답 묶음, roles: 상황극, flu: 4-3-2 주제 번호
const WEEKDAY = [
  { t: '주간 복습 및 실력 평가', qg: [], roles: [], flu: null, eval: true },
  { t: '일상생활 및 주말 이야기', qg: [0, 8], roles: ['r1', 'r2', 'r10'], flu: 10 },
  { t: '해외출장 및 여행', qg: [2], roles: ['r3', 'r4'], flu: 3 },
  { t: '경주마 구매·조교·혈통', qg: [3, 4], roles: ['r6', 'r7'], flu: 1 },
  { t: '비즈니스 및 회의', qg: [1, 7], roles: ['r5'], flu: 2 },
  { t: '연구·정책·창업 관련 토론', qg: [5, 9], roles: ['r8', 'r9'], flu: 4 },
  { t: '자유회화 및 반복 스피킹', qg: [6], roles: ['r10'], flu: 0, flu432: true },
];
const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
// 날 번호(dayNo) → 요일
const weekdayOf = dn => new Date(dateOfNo(dn) + 'T12:00:00').getDay();
const ROADMAP = [
  { m: 1, t: '기본 패턴 자동화', goal: '핵심 패턴 50개 활용' },
  { m: 2, t: '즉문즉답·연음', goal: '핵심 패턴 100개 활용' },
  { m: 3, t: '상황별 역할극', goal: '일상 주제로 5분 대화' },
  { m: 4, t: '업무 영어', goal: '전문 분야에 대해 10분 대화' },
  { m: 5, t: '토론 및 협상', goal: '의견 제시, 반론 및 설득' },
  { m: 6, t: '실전 종합 훈련', goal: '통역 없이 20분간 업무 협의 도전' },
];
// 성과지표: goal 6개월 목표, lower: 작을수록 좋음
const KPIS = [
  { k: 'resp', t: '응답 순발력', how: '질문 20개 중 3초 안에 답 시작', goal: 80, unit: '%' },
  { k: 'listen', t: '듣기 이해력', how: '처음 듣는 문장에서 들린 낱말(쉐도잉 ①)', goal: 80, unit: '%' },
  { k: 'pause', t: '유창성', how: '1분 말하기 중 3초 넘게 멈춤(4-3-2)', goal: 2, unit: '번', lower: true },
  { k: 'pat', t: '표현 활용력', how: '준비 없이 쓰는 핵심 패턴(입에 붙은 패턴)', goal: 200, unit: '개' },
  { k: 'talk', t: '대화 지속력', how: '영어로만 이어 간 대화 시간(Claude와 상황 대화)', goal: 20, unit: '분' },
  { k: 'task', t: '실무 수행력', how: '영어로 해결한 업무 상황(상황 대화 10개)', goal: 8, unit: '/10' },
];
// 연습을 처음 한 날부터 몇째 달인지(30일 = 한 달)
function monthOf(log, today) {
  const days = Object.keys(log || {}).map(Number).filter(d => d > 0 && d <= today);
  const start = days.length ? Math.min(...days) : today;
  return { start, m: Math.floor((today - start) / 30) + 1 };
}
// 지표 값(없으면 null): 최근 기록으로
function kpiValues(st, today) {
  const out = {};
  // 응답 순발력: 최근 날부터 거슬러 질문 20개가 찰 때까지
  let n = 0, ok = 0;
  for (let d = today; d > today - 120 && n < 20; d--) { const l = st.log && st.log[d]; if (l && l.qn) { n += l.qn; ok += l.qok || 0; } }
  out.resp = n ? { v: Math.round((ok / n) * 100), n } : null;
  // 듣기 이해력: 최근 쉐도잉 ① 20문장 평균
  const sh = Object.values(st.shd || {}).filter(x => x && x.cap != null).sort((a, b) => (b.d || 0) - (a.d || 0)).slice(0, 20);
  out.listen = sh.length ? { v: Math.round(sh.reduce((a, x) => a + x.cap, 0) / sh.length), n: sh.length } : null;
  // 유창성: 최근 라운드 5번의 1분당 멈춤 평균(4-3-2 라운드 + 말하기 평가 — 4-3-2 마지막 라운드 평가는 라운드에 이미 있어 뺀다)
  const rounds = [
    ...(st.flu || []).flatMap(s => (s.rounds || []).map((r, i) => ({ sec: r.sec, pauses: r.pauses, d: s.d, o: i }))),
    ...(st.evals || []).filter(e => e && e.task !== 'flu' && e.m).map(e => ({ sec: e.sec, pauses: e.m.p3 || 0, d: e.d, o: 9 })),
  ].filter(r => r.sec >= 30).sort((a, b) => a.d - b.d || a.o - b.o).slice(-5);
  out.pause = rounds.length ? { v: Math.round((rounds.reduce((a, r) => a + r.pauses / (r.sec / 60), 0) / rounds.length) * 10) / 10, n: rounds.length } : null;
  // 표현 활용력: 입에 붙은 패턴 수
  out.pat = { v: patProgress(st.pcards).auto, n: PATTERNS.length };
  // 대화 지속력: 최근 30일 가장 길게 이어 간 Claude 상황 대화(분)
  const talks = (st.talks || []).filter(x => x.d > today - 30);
  out.talk = talks.length ? { v: Math.round(Math.max(...talks.map(x => x.sec)) / 6) / 10, n: talks.length } : null;
  // 실무 수행력: 해결한 상황 수(대본 75점 이상 또는 Claude 대화에서 목표 달성)
  const solved = ROLES.filter(r => { const c = st.roles && st.roles[r.id]; return c && (c.best >= PASS || c.free); }).length;
  out.task = { v: solved, n: ROLES.length };
  return out;
}
// 지표가 목표에 닿았는지
const kpiMet = (k, v) => (v == null ? false : k.lower ? v <= k.goal : v >= k.goal);
// 하루 30분 칸을 마쳤는지: 세션이 끝날 때 log[d].blk[칸] = true
function blockOf(s) {
  if (s.blk) return s.blk;
  if (s.kind === 'review') return 'rev';
  if (s.kind === 'pattern') return s.label === '패턴 복습' ? 'rev' : 'pat';
  return { shadow: 'shd', quick: 'talk', role: 'talk', fix: 'fix' }[s.kind] || '';
}
// 교정 문장 고르기: 아직 다시 말하지 못한 것부터 오래된 순으로 n개
function pickFixes(fixes, n = 3) {
  return (fixes || []).filter(f => f && !f.ok).slice().sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, n);
}
// ── Claude 음성 대화용 회화 코치 지시문(받은 문서의 지시문을 Claude에 맞게). 내 소개는 설정에서 고칠 수 있다 ──
let COACH_INTRO_DEFAULT = '나는 말산업 분야에서 일하며 미국 출장과 해외 전문가와의 업무 협의를 자주 합니다. 간단한 영어회화는 가능하지만 듣기와 즉흥적인 말하기가 부족합니다.';
const COACH_RULES = [
  '기본적으로 영어로만 대화합니다.',
  '처음에는 쉬운 미국식 영어와 약간 느린 속도를 사용합니다.',
  '한 번에 질문 하나만 하고 내가 대답할 때까지 기다립니다.',
  '내가 말을 하는 도중에는 끼어들지 않습니다.',
  '내가 전체 대화의 70% 정도를 말할 수 있도록 유도합니다.',
  '예상하지 못한 추가 질문을 통해 순발력을 훈련합니다.',
  '내가 이해하지 못하면 쉬운 영어로 다시 설명합니다.',
  '대화가 끝난 후 주요 오류 3~5개를 한국어로 설명합니다.',
  '내가 스스로 수정할 기회를 준 후 자연스러운 미국식 표현을 알려줍니다.',
  '교정된 문장을 활용해 새로운 질문을 합니다.',
  '이전에 배운 표현을 다음 훈련에서 다시 사용하도록 유도합니다.',
  '매주 유창성, 문법, 어휘, 이해력, 의사소통 능력을 평가합니다.',
];
function coachPrompt(intro) {
  return ['당신은 나의 미국 영어 전문 회화 코치입니다.', '', String(intro || COACH_INTRO_DEFAULT).trim(), '', '다음 원칙에 따라 매일 영어회화 훈련을 진행해 주세요.', '',
    ...COACH_RULES.map((r, i) => `${i + 1}. ${r}`), '', '일상생활 40%, 비즈니스 30%, 경주마 및 전문 분야 30%의 비율로 진행합니다. 첫날에는 영어회화 수준 진단부터 시작해 주세요.'].join('\n');
}
// 앱 안 Claude 상황 대화의 규칙(영어로 Claude에게): 같은 원칙을 대화 한 번에 맞게
function talkRules(role) {
  return [
    'You are role-playing a spoken conversation to help a Korean adult practice American English.',
    `Stay in character as ${role.role}.`,
    `The learner's goal in this conversation: ${role.aim}.`,
    'Rules:',
    '- Speak only English: easy, natural American English, a little slow, one or two short sentences (under 30 words).',
    '- Ask only one question at a time, then stop and wait for the learner.',
    '- Let the learner do most of the talking (about 70 percent).',
    '- Now and then add a natural but unexpected follow-up question.',
    '- If the learner does not understand or asks you to repeat, say it again more simply.',
    '- Do not correct mistakes during the conversation; just keep it natural.',
    '- Reply with only your next spoken line: no names, stage directions or quotation marks.',
  ].join('\n');
}
