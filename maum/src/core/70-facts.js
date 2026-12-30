// ───────────────────────── 이렇게 권하는 까닭(근거) ─────────────────────────
// 2026-12-30 에 논문 초록과 기사로 확인한 것. 숫자나 결론을 고칠 때는 출처를 다시 볼 것
const FACTS = [
  { t: '상대는 내 생각보다 나를 좋게 봐요', s: '처음 만난 사람들이 이야기를 나눈 뒤, 상대가 나를 얼마나 좋아하는지를 실제보다 낮게 짐작했어요. 말하고 나서 후회가 밀려올 때 떠올려 보세요.', by: 'Boothby 외, Psychological Science, 2018', url: 'https://pubmed.ncbi.nlm.nih.gov/30183512/' },
  { t: '되묻는 말 하나가 호감을 키워요', s: '상대가 방금 한 말에 이어서 묻는 사람을 상대가 더 좋게 보았어요. 말을 많이 할 필요 없이 한 번 되물으면 돼요.', by: 'Huang 외, Journal of Personality and Social Psychology, 2017', url: 'https://www.hks.harvard.edu/centers/cpl/publications/it-doesnt-hurt-ask-question-asking-increases-liking' },
  { t: '해 볼수록 덜 무서워져요', s: '일주일 동안 모르는 사람에게 말 걸기를 되풀이한 사람들은 거절당할 걱정이 줄고, 대화를 잘할 수 있다는 마음이 커졌어요.', by: 'Sandstrom 외, Journal of Experimental Social Psychology, 2022', url: 'https://sussex.figshare.com/articles/journal_contribution/Talking_to_strangers_a_week-long_intervention_reduces_psychological_barriers_to_social_connection/23490227' },
  { t: '먼저 맺어도 괜찮아요', s: '대화가 두 사람 모두 바란 때에 끝난 것은 100번에 2번쯤이었어요. 상대도 언제 끝내야 할지 몰라 기다리고 있을 수 있어요.', by: 'Mastroianni 외, PNAS, 2021', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7958231/' },
  { t: '친한 사이의 침묵은 나쁜 신호가 아니에요', s: '낯선 사이에서는 2초 넘는 침묵이 어색하게 보였지만, 친구 사이에서는 오히려 가까움이 느껴지는 순간이었어요.', by: 'Templeton 외, Philosophical Transactions B, 2023', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9985966/' },
  { t: '처음에는 묻지 않는 게 좋은 것', s: '취업 준비생 1,733명에게 상사가 물으면 불편한 것을 물었더니 정치, 연애와 결혼, 취미와 여가, 종교, 외모 차례로 많았어요. 그래서 이 앱은 이런 것을 먼저 묻는 말을 권하지 않아요.', by: '진학사 캐치 조사, 한국경제매거진 보도, 2025', url: 'https://magazine.hankyung.com/business/article/202508015698b' },
];
const FACTS_NOTE = '앞의 다섯은 대부분 미국과 영국에서 한 연구예요. 우리나라에서는 조금 다를 수 있어요.';
