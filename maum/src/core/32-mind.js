// ───────────────────────── 내 속마음 → 건넬 말(Claude 없이) ─────────────────────────
const MIND_GROUPS = [...new Set(MINDS.map(e => e.g))];
// 스스로를 해칠 생각이면 건넬 말보다 도움이 먼저다: 다른 것보다 먼저 보고, 밖으로 보내지 않는다
const MIND_DARK = new RegExp(DARK.re + '|자해|나를해치|스스로를해치|죽어버릴|죽는게나', 'i');
const mindDark = t => MIND_DARK.test(bareKo(t));
const CARE_LINES = ['지금 혼자 있기 어려워요. 와 줄 수 있어요?', '요즘 많이 힘들어요. 이야기 좀 들어 줄래요?', '지금 통화할 수 있어요? 목소리가 듣고 싶어요.'];
// 표에서 찾기. 목록의 이름 그대로면 그것
function mindHit(text) {
  const b = bareKo(text);
  if (!b) return null;
  const l = looseKo(text);
  return MINDS.find(e => bareKo(e.name) === b) || MINDS.find(e => reOf(e).test(b) || l.length > 1 && reOf(e).test(l)) || null;
}
// 꼭 맞는 것이 없을 때 비슷한 것 셋(글자가 닮은 것)
const mindNear = (text, n = 3) => MINDS.map(e => [likeness(text, e.name), e]).filter(x => x[0] > 0.12).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
