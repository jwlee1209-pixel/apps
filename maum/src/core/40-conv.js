// ───────────────────────── 지금 하는 대화(화면을 여는 동안만) ─────────────────────────
// 상대의 말은 저장하지 않는다. items [{ who 'you' 상대·'me' 나·'' 모름, t }]
const ITEM_MAX = 60;
const pushTalk = (items, who, t) => { const s = squash(t); if (s) items.push({ who, t: clip(s, 1500) }); if (items.length > ITEM_MAX) items.splice(0, items.length - ITEM_MAX); return items; };
const talkLines = (items, n = 8) => (n ? (items || []).slice(-n) : []).map(x => `${x.who === 'me' ? '나' : x.who === 'you' ? '상대' : '누구인지 모름'}: ${clip(squash(x.t), 300)}`);
// 이어 듣기에는 내 목소리도 들어온다: 방금 고른 말이나 화면에 있던 답 보기와 닮았으면 내가 한 말로 본다
const MINE_LIKE = 0.62;
const soundsMine = (t, lines) => (lines || []).some(s => likeness(t, s) >= MINE_LIKE || bareKo(s).length > 7 && bareKo(t).includes(bareKo(s)));
