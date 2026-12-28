// ───────────────────────── 문장 은행: 인터넷·키가 없어도 되는 답 보기 ─────────────────────────
// 글은 src/data/bank.txt: ‘[갈래] 조건…’ 아래에 ‘? 정규식’(그 말 · 영어)과 ‘꼬리표 | 우리말 | 독일어 | 스페인어 | 불어’
// 갈래는 이 차례로 고른다: ① 흔한 말 사전에 적힌 갈래  ② 들린 글의 낱말(정규식)  ③ 앱 번역기의 영어(말은 달라도 뜻으로)  ④ 문장의 모양(언제·얼마를 묻는지, 해 달라는지)
//  · 조건: ask 상대가 물을 때만, say 묻지 않을 때만, in:상황,… 그 상황에서만(horses 말 자리 모두, life 나머지 모두)
const BANK_ALL = [], BANK_TYPE = {};
(() => {
  let x = null;
  for (const l of D_BANK.trim().split('\n')) {
    if (!l.trim() || l.startsWith('//')) continue;
    const m = /^\[(\w+)\]\s*(.*)$/.exec(l);
    if (m) { x = { id: m[1], r: [], in: null }; for (const f of m[2].split(/\s+/).filter(Boolean)) { const [k, v] = f.split(':'); x[k] = v ? v.split(',') : true; } if (x.type) BANK_TYPE[x.id] = x.r; else BANK_ALL.push(x); continue; }
    if (l[0] === '?') { const [, fo, en] = l.split('||'); if (squash(fo)) x.re = new RegExp(`(?<![\\p{L}])(?:${squash(fo)})`, 'iu'); if (squash(en)) x.en = new RegExp(`\\b(?:${squash(en)})`, 'i'); continue; }
    const [tag, ko, fo] = l.split('|').map(squash); x.r.push({ tag, fo, ko });
  }
})();
const hereAt = (list, sit) => !list || list.includes(sit) || list.includes(isHorse(sit) ? 'horses' : 'life');
const bankById = (id, sit) => BANK_ALL.find(x => x.id === id && x.in && hereAt(x.in, sit)) || BANK_ALL.find(x => x.id === id) || (BANK_TYPE[id] ? { id, r: BANK_TYPE[id], type: true } : null);
// 상대 말의 갈래: 물음이 여럿이면 마지막 물음이 답해야 할 말이라 뒤 문장부터 본다. en 번역기의 영어
function bankHit(fo, sit, en) {
  const parts = partsFo(fo), order = [...parts].reverse().sort((a, b) => (isAsk(b) ? 1 : 0) - (isAsk(a) ? 1 : 0)), asked = order.some(isAsk), sorted = [...BANK_ALL.filter(x => x.in), ...BANK_ALL.filter(x => !x.in)].filter(x => hereAt(x.in, sit));
  const look = (s, ask, key) => sorted.find(x => x[key] && !(x.say && (ask || asked)) && !(x.ask && !ask) && x[key].test(s));
  for (const p of order) { const hit = look(deaccentKey(p), isAsk(p), 're'); if (hit) return hit; }
  for (const p of String(en || '').split(/(?<=[.?!])\s+/).filter(Boolean).reverse()) { const hit = look(p.toLowerCase(), /\?\s*$/.test(p), 'en'); if (hit) return hit; }
  const last = order[0] || '', type = id => ({ id, r: BANK_TYPE[id], type: true });
  return isAsk(last) ? type(askShape(last)) : type(isRequest(last) ? 'request' : 'say');
}
const deaccentKey = s => (LANG.id === 'de' ? bareFo(s) : deaccent(bareFo(s)));
const bankKind = (fo, sit, en) => { const said = phrasesOf(fo, sit); return said && said.kind || bankHit(fo, sit, en).id; };
function bankReplies(fo, max = 4, sit, en) {
  const said = phrasesOf(fo, sit) || en && phraseEn(en, fo, sit), hit = said && said.kind && bankById(said.kind, sit) || bankHit(fo, sit, en), list = hit.r.slice();
  if (!hit.type && list.length < max) list.push(QUICK_RAW.find(o => o.tag === '다시 한번'));
  return uniqOpts(list.map(optOf), max);
}
const typeReplies = k => (BANK_TYPE[k] || []).map(optOf);
// 어디서나 쓰는 한마디(꼬리표가 단추 글자): 예시 문구의 ‘기본’ 묶음에 나온다. DOCK 은 상대와 말하는 동안 맨 아래에도 두는 것
const QUICK_RAW = BANK_TYPE.quick || [], DOCK = ['다시 한번', '천천히', '잠깐만요', '감사합니다'], QUICK = QUICK_RAW.map(optOf);
// 통역 앱을 쓴다고 상대에게 알리는 말. 계속 듣기(flow)에서는 길게 말해도 되고, 한마디씩(turn)에서는 짧게 끊어 말해야 한다
const INTRO = { flow: optOf(BANK_TYPE.intro[0]), turn: optOf(BANK_TYPE.intro[1]) };
