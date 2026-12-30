// ───────────────────────── 저녁에 할 일: 눕는 시각에서 거꾸로 센다 ─────────────────────────
// 근거와 출처는 60-facts.js. has 는 처음에 고른 해당 사항(snore 코골이, apnea 무호흡, wc 밤중 화장실, tube 깨면 유튜브), pap 양압기 'use'|'no'|''
function prepOf(bed, has = {}, pap = '') {
  const back = m => mod(bed - m, DAYM), half = m => Math.floor(m / 30) * 30, L = [];
  L.push({ id: 'coffee', at: half(back(528)), when: '뒤로', text: '커피·녹차·콜라 마시지 않기' });
  if (has.wc) L.push({ id: 'soup', at: null, when: '저녁 먹을 때', text: '국물은 남기고 건더기만' });
  if (has.snore || has.apnea || has.wc) L.push({ id: 'alcohol', at: null, when: '저녁에', text: '술은 건너뛰기' });
  if (has.wc) L.push({ id: 'water', at: back(180), when: '부터', text: '물은 목만 축이고 과일도 그만' });
  L.push({ id: 'light', at: back(60), when: '부터', text: has.tube ? '불을 낮추고, 유튜브는 여기까지' : '불을 낮추고 화면 멀리하기' });
  if (pap === 'use') L.push({ id: 'mask', at: back(20), when: '에', text: '양압기 마스크 챙기기' });
  L.push({ id: 'toilet', at: back(10), when: '에', text: '화장실 다녀오기' });
  if ((has.snore || has.apnea) && pap !== 'use') L.push({ id: 'side', at: bed, when: '에', text: '등 뒤에 베개를 받치고 옆으로 눕기' });
  return L;
}
const prepWhen = p => (p.at == null ? p.when : `${clockText(p.at)}${p.when}`.replace('뒤로', ' 뒤로'));
