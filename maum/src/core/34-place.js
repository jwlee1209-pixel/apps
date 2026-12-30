// ───────────────────────── 자리와 상대: 열기 · 잇기 · 맺기 ─────────────────────────
// 표는 src/data/places.txt. 직접 적은 자리(own, Claude 가 채움)도 같은 꼴이다
const STAGES = [['open', '열기'], ['more', '잇기'], ['end', '맺기']];
const PLACE_GROUPS = [...new Set(PLACES.map(p => p.g))];
const placeOf = (id, own) => PLACES.find(p => p.id === id) || (own || []).find(p => p.id === id) || PLACES[0];
const whoOf = (p, id) => p.who.find(w => w.id === id) || p.who[0];
// 철과 요일의 말이 어울리지 않는 자리(문상, 용건이 있는 전화, 처음 보는 사람에게 도움을 청할 때 …)
const NO_NOW = new Set(['cere/mourn', 'cere/wed', 'call/ask', 'call/got', 'any/help', 'any/thing', 'any/wait', 'meet/speak', 'class/group', 'event/speaker', 'trip/seat', 'trip/tour', 'ride/taxi', 'town/walk', 'kin/young', 'kin/peer']);
// 한 단계에서 보여 줄 말들: 내가 간직한 말 → 지금에 맞는 말 → 표. o { mine 간직한 말들, d 지금 }
//  간직한 말이 표의 말을 고친 것이면(from) 그 자리의 말은 빼고, 이어지는 말(a·b)은 물려받는다
function linesOf(p, w, k, { mine = [], d = new Date() } = {}) {
  const bank = (w[k] || []).map(x => Object.assign({ src: 'bank' }, x)), kept = mine.filter(x => x.p === p.id && x.w === w.id && x.k === k);
  const seen = k === 'open' && !p.own && !NO_NOW.has(p.id + '/' + w.id) ? nowLines(d, w.lv).slice(0, 1).map(x => ({ s: x.s, a: x.a, b: x.b, src: 'now' })) : [];
  const base = [...seen, ...bank], out = kept.map(x => { const from = base.find(y => y.s === (x.from || x.s)) || {}; return Object.assign({}, from, { s: x.s, src: 'mine', id: x.id }, x.tag ? { tag: x.tag } : {}); });
  const hide = new Set(kept.flatMap(x => [x.s, x.from || x.s]));
  return [...out, ...base.filter(x => !hide.has(x.s))];
}
// 어느 자리에서나 쓸 수 있는 말(src/data/talk.txt): ‘다른 말 더 보기’를 누를 때마다 셋씩. 날마다 다른 것부터 나오고, 이미 보인 말은 뺀다. 문상처럼 말이 정해진 자리에는 없다
const MORE_STEP = 3;
function restLines(p, w, k, { shown = [], d = new Date() } = {}) {
  if (NO_NOW.has(p.id + '/' + w.id)) return [];
  const all = (TALK[w.lv] || TALK.new)[k] || [], n = all.length ? Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5) % all.length : 0, seen = new Set(shown.map(x => bareKo(x.s)));
  return [...all.slice(n), ...all.slice(0, n)].filter(x => !seen.has(bareKo(x.s))).map(x => Object.assign({ src: 'any' }, x));
}
