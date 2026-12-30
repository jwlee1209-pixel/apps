// ───────────────────────── 이번 주에 해 볼 것 하나 ─────────────────────────
// 한꺼번에 여럿을 바꾸지 않는다. 한 주에 하나, 다음 것은 해당 사항과 기록을 보고 고른다
//  good(밤) 그날 해냈는지(모르면 null), why 까닭 한 줄, fact 근거(60-facts.js 의 id)
const tag = (n, t) => (n.am ? (n.am.tags || []).includes(t) : null);
const not = v => (v == null ? null : !v);
const GOALS = [
  { id: 'sound', name: '깨면 유튜브 대신 이 앱 소리', how: '깼을 때 화면을 두 번 두드리면 바로 이야기가 나와요. 눈은 뜨지 않아도 돼요.', why: '누워서 영상을 보면 몸이 침대를 깨어 있는 곳으로 기억해요.', fact: 'bed', good: n => not(tag(n, 'tube')), fit: h => h.tube },
  { id: 'water', name: '저녁 먹고 나서는 목만 축이기', how: '물은 낮에 넉넉히 드세요. 국물과 과일도 저녁 먹은 뒤에는 쉬어요. 물을 많이 마시라는 처방을 받았다면 이것은 건너뛰세요.', why: '밤에 만들어지는 소변이 줄면 깰 일이 하나 줄어요.', fact: 'water', good: n => not(tag(n, 'water')), fit: h => h.wc },
  { id: 'side', name: '옆으로 누워 자기', how: '등 뒤에 긴 베개를 받치면 바로 눕게 되는 일이 줄어요.', why: '바로 누우면 혀와 목젖이 뒤로 처져 숨길이 더 좁아져요. 효과는 사람마다 달라서 코골이 기록으로 견줘 봐요.', fact: 'side', good: n => tag(n, 'side'), fit: (h, pap) => (h.snore || h.apnea) && pap !== 'use' },
  { id: 'alcohol', name: '이번 주는 술 없이 자기', how: '약속이 있으면 그날은 ‘술’에 표시만 하세요. 마신 밤과 안 마신 밤을 견줄 수 있어요.', why: '술은 숨길 근육을 늘어지게 해 코골이와 무호흡이 심해질 수 있어요.', fact: 'alcohol', good: n => not(tag(n, 'alcohol')), fit: h => h.snore || h.apnea },
  { id: 'rise', name: '쉬는 날에도 같은 때 일어나기', how: '못 잔 날에도 일어나는 때는 지켜요. 늦게 자면 이튿날 밤에 채워져요.', why: '일어나는 때가 일정하면 졸음이 오는 때도 일정해져요.', fact: 'bed', good: (n, S) => (n.up && S ? Math.abs(mod(minOf(n.up) - S.up + 720, DAYM) - 720) <= 30 : null), fit: () => true },
  { id: 'leave', name: '말똥말똥하면 잠깐 일어나 앉기', how: '스무 분쯤 지나도 잠이 안 오면 어두운 데 앉아 있다가, 졸리면 다시 누워요. 시각은 보지 않고 느낌으로 해요.', why: '침대에서 뒤척이는 시간이 줄면 눕자마자 잠드는 힘이 돌아와요.', fact: 'bed', good: n => (n.am ? (n.am.waso || 0) <= 30 || (n.ev || []).some(e => e.k === 'sit') : null), fit: () => true },
  { id: 'coffee', name: '오후에는 커피 쉬기', how: '녹차·콜라·에너지 음료도 함께 쉬어요.', why: '커피 한 잔도 여덟아홉 시간 뒤의 잠을 줄여요.', fact: 'coffee', good: n => not(tag(n, 'coffee')), fit: () => true },
];
const goalOf = id => GOALS.find(g => g.id === id) || null;
const goalsFor = (has, pap) => GOALS.filter(g => g.fit(has || {}, pap));
// 이번 할 일이 며칠 되었고 며칠 해냈는지
function goalRun(goal, nights, S) {
  const g = goalOf(goal && goal.id);
  if (!g) return null;
  const mine = nights.filter(n => n.id >= goal.from && n.am), good = mine.filter(n => g.good(n, S) === true).length;
  return { g, days: mine.length, good, over: mine.length >= 7 };
}
// 다음에 할 것: 아직 안 해 본 것부터 차례대로, 다 해 봤으면 가장 못 지킨 것
function nextGoal(has, pap, past = {}, nights = [], S) {
  const list = goalsFor(has, pap), fresh = list.find(g => !past[g.id]);
  if (fresh) return fresh.id;
  const rate = g => { const v = nights.filter(n => n.am).slice(-14).map(n => g.good(n, S)).filter(x => x != null); return v.length ? v.filter(Boolean).length / v.length : 0.5; };
  return list.slice().sort((a, b) => rate(a) - rate(b))[0].id;
}
