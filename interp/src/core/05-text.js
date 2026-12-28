// ───────────────────────── 글 다듬기: 들린 외국어, 견주기 ─────────────────────────
// 말마다 다른 것(묻는 말인지, 문장 부호의 버릇)은 src/lang/*/04-text.js
const hasHangul = s => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(s || ''));
const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };
const hasFo = s => /\p{Script=Latin}/u.test(String(s || ''));
const deaccent = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/ß/g, 'ss');
// 견주기용: 소문자, 부호 뺌, 작은따옴표 맞춤. 수의 쉼표·점은 남긴다
const bareFo = s => squash(String(s || '').normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'").replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}'%€$£.,:/ -]+/gu, ' ').replace(/[.,:/](?!\d)/g, ' ').replace(/(^|\s)['-]+|['-]+(?=\s|$)/g, '$1 '));
const wordsOf = s => bareFo(s).split(' ').filter(Boolean);
const sizeOf = s => wordsOf(s).length;
// 두 글의 낱말이 다른지(대소문자·문장 부호만 다르면 같은 것)
const foDiffer = (a, b) => wordsOf(a).join(' ') !== wordsOf(b).join(' ');
const Q_END = /[?？]["'”’»)]*\s*$/, STOP_END = /[.!…]["'”’»)]*\s*$/;
// 문장으로 나눈다. 줄임말(LANG.abbr: Dr. Sra. M.)과 차례를 나타내는 수(am 15. März) 뒤에서는 끊지 않는다
function sentencesFo(text) {
  const w = squash(text).split(' '), out = [];
  let from = 0;
  for (let i = 0; i < w.length; i++) {
    const last = i === w.length - 1;
    if (!last && !stopsAt(w[i], w[i + 1])) continue;
    if (last || /[.?!…]["'”’»)]*$/.test(w[i])) { out.push(w.slice(from, i + 1).join(' ')); from = i + 1; }
  }
  return out.filter(s => /[\p{L}\p{N}]/u.test(s));
}
// 이 낱말에서 문장이 끝나는지(next 다음 낱말, 없으면 '')
function stopsAt(x, next = '') {
  const b = String(x || '').replace(/["'”’»)]+$/, '');
  if (!/[.?!…]$/.test(b)) return false;
  if (/[?!…]$/.test(b)) return !next || !/^[\p{Ll}]/u.test(next) || /[?!]$/.test(b);
  if (LANG.abbr.test(b)) return false;
  if (/^\p{Lu}\.$/u.test(b) || /^(?:\p{L}\.){2,}$/u.test(b)) return !next;                       // z.B. · A. Müller
  if (/^\d{1,3}\.$/.test(b) && next) return !LANG.ordNext.test(next);                             // am 15. März
  return true;
}
const capFo = s => s.replace(/^([¿¡"“«(\s]*)(\p{Ll})/u, (m, a, b) => a + b.toUpperCase());
// 화면에 보일 글: 문장마다 첫 글자를 크게, 끝에 부호를. open 말하는 도중에 끊은 글이면 끝에 부호를 붙이지 않는다
function cleanFo(text, open) {
  const s = squash(text);
  if (!s || !hasFo(s) && !/\d/.test(s)) return s;
  const xs = sentencesFo(s);
  return LANG.neat(xs.map((x, i) => { let y = capFo(x); if (!(open && i === xs.length - 1) && !/[.?!…,;:–—-]["'”’»)]*$/.test(y)) y += isAsk(y) || askBook(y) ? '?' : '.'; return y; }).join(' '));
}
// 도중에 끊은 토막 다음 말이면 작은 글자로 잇는다. 이름씨(독일어)나 이름일 수 있는 말은 그대로
const lowerStart = t => /^\p{Ll}/u.test(squash(t));
const sayText = s => (LANG.say ? LANG.say(String(s || '')) : String(s || ''));
// 인사·대답 뒤에 쉼표로 이어진 말은 두 문장으로 본다: Guten Tag, haben Sie reserviert? / De acuerdo, espere un momento.
const partsFo = text => sentencesFo(text).flatMap(x => { const out = []; let s = x; for (let m; (m = LANG.greet.exec(s)) && out.length < 2;) { out.push(m[1] + '.'); s = capFo(s.slice(m[0].length)); } return [...out, s]; });
// \b 는 é·ü 같은 글자를 낱말로 보지 않는다(parió 뒤에서 어긋난다) → 표의 규칙은 모든 글자를 아는 꼴로 바꿔 쓴다
const EDGE = '(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))';
const uni = list => list.map(([re, to]) => [new RegExp(re.source.replace(/\\b/g, EDGE), re.flags.includes('u') ? re.flags : re.flags + 'u'), to]);
