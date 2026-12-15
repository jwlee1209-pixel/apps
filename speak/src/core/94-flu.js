// ───────────────────────── 4-3-2 반복 스피킹(유창성) ─────────────────────────
// 같은 주제를 세 번, 말하는 시간을 줄여 가며(처음엔 2분 → 1분 30초 → 1분, 익숙해지면 4 → 3 → 2분).
// 이미 잘 아는 주제로 해야 영어 표현에 집중할 수 있다. 3초 넘게 멈춘 횟수·분당 낱말 수·시간 버는 표현을 잰다.
const FLU_TIMES = { short: [120, 90, 60], long: [240, 180, 120] };
const FLU_PAUSE = 3000;   // 이만큼 아무 말이 없으면 ‘멈춤’ 한 번
// 주제(누구나 쓰는 일반 주제). guide: 말할 거리(우리말)
const FLU_TOPICS = [
  { t: 'What makes a good racehorse', ko: '좋은 경주마의 조건', guide: ['혈통', '체형과 걸음', '성격(마인드)', '건강한 다리', '조교에 대한 반응'] },
  { t: 'How to select a yearling at an auction', ko: '경매에서 1세마 고르는 법', guide: ['카탈로그·혈통 미리 보기', '걸음 보기', '체형', '수의 검사·엑스레이', '예산과 입찰'] },
  { t: 'Introduce yourself and your work', ko: '나와 내 일 소개', guide: ['하는 일', '팀', '하루 일과', '보람 있었던 일'] },
  { t: 'My last business trip', ko: '지난 출장', guide: ['어디로·왜', '무엇을 했는지', '만난 사람', '배운 점'] },
  { t: 'How data is changing horse breeding', ko: '데이터가 바꾸는 말 번식', guide: ['어떤 데이터', '어떻게 쓰는지', '좋은 점', '한계'] },
  { t: 'The best horse I have ever seen', ko: '내가 본 최고의 말', guide: ['언제·어디서', '어떤 말', '왜 인상적이었는지'] },
  { t: 'A problem I solved at work', ko: '일에서 해결한 문제', guide: ['무슨 문제', '어떻게 풀었는지', '결과', '배운 점'] },
  { t: 'My plan for the next five years', ko: '앞으로 5년 계획', guide: ['일', '배우고 싶은 것', '건강·가족', '꿈'] },
  { t: 'What I would change about horse racing', ko: '경마에서 바꾸고 싶은 것', guide: ['지금의 문제', '바꿀 점', '기대 효과'] },
  { t: 'How I study English', ko: '나의 영어 공부법', guide: ['언제·얼마나', '무엇으로', '어려운 점', '목표'] },
  { t: 'My favorite way to relax', ko: '내가 쉬는 법', guide: ['무엇을', '언제', '왜 좋은지'] },
  { t: 'A memorable meal abroad', ko: '해외에서 기억에 남는 식사', guide: ['어디서·누구와', '무엇을 먹었는지', '기억에 남는 이유'] },
];
// 말소리 시간표(글이 새로 온 때들)로 한 라운드를 잰다: 3초 넘게 비면 멈춤 한 번(처음 입 떼기 전·끝난 뒤 포함)
function fluStats(text, events, startAt, endAt) {
  const sec = Math.max(1, Math.round((endAt - startAt) / 1000));
  const ts = [startAt, ...events.filter(t => t >= startAt && t <= endAt).sort((a, b) => a - b), endAt];
  let pauses = 0, longest = 0;
  for (let i = 1; i < ts.length; i++) { const gap = ts[i] - ts[i - 1]; if (gap >= FLU_PAUSE) pauses++; if (gap > longest) longest = gap; }
  const words = normWords(text).length;
  const fills = countFillers(text);
  return { sec, words, wpm: Math.round(words / (sec / 60)), pauses, perMin: Math.round((pauses / (sec / 60)) * 10) / 10, longest: Math.round(longest / 100) / 10, fills };
}
// 시간 버는 표현이 몇 번 나왔는지(문장 처음·중간 어디서든)
function countFillers(text) {
  const g = normWords(text);
  let n = 0;
  for (let i = 0; i < g.length; i++) {
    for (const f of FILLER_KEYS) {
      if (f.k.length < 2 && !['well', 'hmm', 'um', 'uh'].includes(f.k[0])) continue;
      if (f.k.length === 1 && f.k[0] === 'well' && i > 0) continue;   // 문장 속 well(잘)은 빼고
      if (f.k.every((w, k) => g[i + k] === w)) { n++; i += f.k.length - 1; break; }
    }
  }
  return n;
}
