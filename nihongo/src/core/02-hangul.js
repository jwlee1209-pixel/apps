// ───────────────────────── 한글 음절·받침·조사 고르기 ─────────────────────────
const koIsSyl = ch => { const k = ch ? ch.charCodeAt(0) : 0; return k >= 0xAC00 && k <= 0xD7A3; };
// 받침 번호(0: 없음, 8: ㄹ) — 한글 음절이 아니면 -1
const koJong = ch => (koIsSyl(ch) ? (ch.charCodeAt(0) - 0xAC00) % 28 : -1);
const KO_JONG = { 'ㄱ': 1, 'ㄴ': 4, 'ㄹ': 8, 'ㅁ': 16, 'ㅂ': 17, 'ㅅ': 19, 'ㅆ': 20, 'ㅇ': 21 };
// 받침 바꾸기(j 가 없으면 받침 빼기)
function koWithJong(ch, j) {
  const k = ch.charCodeAt(0) - 0xAC00;
  return String.fromCharCode(0xAC00 + k - (k % 28) + (j ? KO_JONG[j] : 0));
}
// 끝 글자 받침 붙이기·바꾸기
const koSetLast = (w, j) => w.slice(0, -1) + koWithJong(w.slice(-1), j);
// 낱말의 마지막 한글 음절(괄호 풀이·공백 뒤는 빼고)
function koLastSyl(w) {
  const s = String(w).replace(/\s*\([^)]*\)\s*$/, '');
  for (let i = s.length - 1; i >= 0; i--) if (koIsSyl(s[i])) return s[i];
  return '';
}
// 조사 고르기: 앞말 받침에 따라 을/를·이/가·은/는·과/와·(으)로·(이)나·(이)랑·(이)라고
function josa(word, p) {
  const c = koLastSyl(word), j = c ? koJong(c) : 0, has = j > 0, isL = j === 8;
  const pairs = [['을', '를'], ['이', '가'], ['은', '는'], ['과', '와'], ['이나', '나'], ['이랑', '랑'], ['이라고', '라고'], ['이에요', '예요']];
  for (const [a, b] of pairs) if (p === a || p === b) return has ? a : b;
  for (const [a, b] of [['으로', '로']]) {
    if (p.startsWith(a) || p.startsWith(b)) { const rest = p.startsWith(a) ? p.slice(a.length) : p.slice(b.length); return (has && !isL ? a : b) + rest; }
  }
  return p;
}
const withJosa = (word, p) => word + josa(word, p);
