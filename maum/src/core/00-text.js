// ───────────────────────── 우리말 글 다듬기·견주기 ─────────────────────────
const squash = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };
const p2 = n => String(n).padStart(2, '0');
const isHan = c => /^[가-힣]$/.test(c || ''), jongOf = c => (isHan(c) ? (c.charCodeAt(0) - 0xac00) % 28 : -1);      // 받침 번호: 0 없음, 8 ㄹ, 17 ㅂ
// 이름씨 뒤의 조사: josa('무릎', '은/는') → 무릎은. 숫자로 끝나면 읽는 소리로 본다
const DIGIT_END = { 0: 21, 1: 8, 2: 0, 3: 16, 4: 0, 5: 0, 6: 1, 7: 8, 8: 8, 9: 0 };
function josa(w, pair) {
  const [a, b] = pair.split('/'), s = String(w || '').replace(/[)\]」』"'”’\s]+$/, ''), c = s.slice(-1), k = isHan(c) ? jongOf(c) : c in DIGIT_END ? DIGIT_END[c] : /[lmnr]$/i.test(c) ? 8 : 0;
  return w + (a === '으로' ? (k && k !== 8 ? a : b) : k ? a : b);
}
// 견주기용: 띄어쓰기와 부호를 모두 뺀 글. 인식기는 띄어쓰기가 들쭉날쭉하고 부호를 거의 넣지 않는다
const bareKo = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z0-9]+/g, '');
// 두 글이 얼마나 닮았는지 0~1(두 글자씩 겹치는 정도)
function likeness(a, b) {
  a = bareKo(a); b = bareKo(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const m = new Map();
  for (let i = 0; i < a.length - 1; i++) { const k = a.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); }
  let n = 0;
  for (let i = 0; i < b.length - 1; i++) { const k = b.slice(i, i + 2), v = m.get(k) || 0; if (v) { n++; m.set(k, v - 1); } }
  return 2 * n / (a.length + b.length - 2);
}
// 문장으로 나누기: 부호가 있으면 부호에서, 없으면 말끝에서(…요 …습니다 …죠). ‘필요 없어요’의 ‘필요’, ‘하니까’의 ‘니까’에서는 나누지 않는다
const NOT_YO = /(?:필|중|주|수|소|강|동|개|고|민|부|가)요$/;
function endsHere(w) {
  if (/[.?!…]["'”’)]*$/.test(w)) return true;
  if (/(?:요|죠)$/.test(w)) return w.length > 1 && !(w.length === 2 && NOT_YO.test(w));
  if (/(?:니다|십시오|시오)$/.test(w)) return true;
  if (/니까$/.test(w)) return jongOf(w.slice(-3, -2)) === 17;
  return false;
}
function sentencesKo(text) {
  const w = squash(text).split(' ').filter(Boolean), out = [];
  let from = 0;
  w.forEach((x, i) => { if (i === w.length - 1 || endsHere(x)) { out.push(w.slice(from, i + 1).join(' ')); from = i + 1; } });
  return out;
}
const pickAt = (list, n) => list[((n % list.length) + list.length) % list.length];
