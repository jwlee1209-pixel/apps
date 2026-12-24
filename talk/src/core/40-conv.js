// ───────────────────────── 대화 저장(이 기기에만) ─────────────────────────
// 대화 = { id, at 시작, sit 상황, items: [{ id, who 'you'(상대)·'me'(나), en, ko, raw 들린 그대로, at, src 번역한 곳 }] }
const CONV_MAX = 40, ITEM_MAX = 400, CONV_REST = 6 * 3600e3;
const newConv = (sit, now) => ({ id: 'c' + now.toString(36), at: now, sit: sit || 'daily', items: [] });
function cleanConv(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.items)) return null;
  const items = c.items.filter(x => x && typeof x.en === 'string' && (x.who === 'you' || x.who === 'me')).slice(-ITEM_MAX);
  return { id: String(c.id || 'c0'), at: +c.at || 0, sit: sitOf(c.sit).id, items };
}
const p2 = n => String(n).padStart(2, '0');
const dateLabel = t => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]}) ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// 대화 하나를 글로(복사·공유)
function convText(c) {
  const d = new Date(c.at), out = [`영어 통역 대화 — ${d.getFullYear()}년 ${dateLabel(c.at)} · ${sitOf(c.sit).ko}`, ''];
  for (const x of c.items) { out.push(`${x.who === 'me' ? '나' : '상대'}: ${x.en}`); if (x.ko) out.push(`    ${x.ko}`); }
  return out.join('\n') + '\n';
}
// 지난 대화 목록에 넣기: 말이 오간 대화만, 같은 것은 바꾸고, 오래된 것부터 버린다
function pushPast(past, c) {
  const list = (past || []).filter(x => x.id !== c.id);
  if (c.items.length) list.unshift(c);
  return list.slice(0, CONV_MAX);
}
// 내 소개·용어의 기본값: 공개 판은 비어 있고, 아티팩트 판은 빌드가 개인 설정(private/personal.json)을 넣는다
let MY_ME = '', MY_TERMS = '';
