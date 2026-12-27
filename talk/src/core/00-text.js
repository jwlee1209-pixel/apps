// ───────────────────────── 글 다듬기: 인식된 영어, 숫자 강조, 견주기 ─────────────────────────
const hasHangul = s => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(s || ''));
const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
// 견주기용: 소문자, 따옴표 맞춤, 문장 부호 뺌
const normEn = s => squash(String(s || '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^a-z0-9'$%.,: ]+/g, ' ').replace(/[.,:](?!\d)/g, ' ').replace(/(^|\s)'|'(?=\s|$)/g, '$1'));
const wordsOf = s => normEn(s).split(' ').filter(Boolean);
// 두 글의 낱말이 다른지(대소문자·문장 부호만 다르면 같은 것)
const wordsDiffer = (a, b) => wordsOf(a).join(' ') !== wordsOf(b).join(' ');
const Q_START = /^(who|whom|whose|what|which|when|where|why|how|do|does|did|are|is|am|was|were|have|has|had|can|could|would|will|shall|should|may|might|don't|doesn't|didn't|aren't|isn't|wasn't|weren't|haven't|hasn't|can't|couldn't|won't|wouldn't|shouldn't)\b/;
const LEAD = /^((so|and|but|well|okay|ok|oh|um|uh|hey|hi|hello|sir|ma'am|excuse me|sorry|now|then|also|by the way)\s+)+/;
function isQuestion(en) {
  const s = squash(en);
  if (/\?\s*$/.test(s)) return true;
  if (/[.!]\s*$/.test(s)) return false;
  const last = normEn(s).replace(LEAD, '');
  return Q_START.test(last) || /\b(right|okay|correct)$/.test(last) && /\b(you|it|this|that)\b/.test(last);
}
// 인식기는 문장 부호 없이 소문자로 주기도 한다 → 첫 글자·I 를 크게, 끝에 부호(open: 말하는 도중에 끊은 글이면 붙이지 않는다. 쉼표로 끝난 글에도)
function cleanEn(en, open) {
  let s = squash(en);
  if (!s) return '';
  s = s.replace(/\bi\b(?=$|[\s'’.,?!])/g, 'I');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (!open && !/[.?!…,;:–—-]["'”’]?$/.test(s)) s += isQuestion(s) ? '?' : '.';
  return s;
}
// 숫자·금액·시각은 통역에서 가장 틀리면 안 되는 것 → 화면에서 도드라지게. [{ t 글, n 숫자인지 }]
const NUM_RE = /[$€£₩]?\d[\d,.:/]*\d(?:\s?(?:%|퍼센트|달러|유로|원|만|천|억|시간|시|분|초|일|월|년|주|박|명|분|개|마리|두|살|세마|세|번|호|층|마일|킬로미터|킬로그램|킬로|미터|피트|파운드|percent|dollars?|bucks?|grand|hundred|thousand|million|billion|a\.?m\.?|p\.?m\.?|hours?|minutes?|days?|nights?|weeks?|months?|years?|miles?|feet|foot|pounds?|hands?|furlongs?|people|times?))*(?![\d])|[$€£₩]?\d(?:\s?(?:%|퍼센트|달러|유로|원|만|천|억|시간|시|분|초|일|월|년|주|박|명|개|마리|두|살|세마|세|번|호|층|마일|킬로미터|킬로그램|킬로|미터|피트|파운드|percent|dollars?|bucks?|grand|hundred|thousand|million|billion|a\.?m\.?|p\.?m\.?|hours?|minutes?|days?|nights?|weeks?|months?|years?|miles?|feet|foot|pounds?|hands?|furlongs?|people|times?))*/gi;
function numSegs(text) {
  const s = String(text || ''), out = [];
  let i = 0;
  for (const m of s.matchAll(NUM_RE)) {
    const gap = s.slice(i, m.index), last = out[out.length - 1];
    i = m.index + m[0].length;
    if (gap === ' ' && last && last.n && last.t.length + m[0].length < 16) { last.t += ' ' + m[0]; continue; }   // ‘3시 30분’은 한 덩어리로
    if (gap) out.push({ t: gap, n: false });
    out.push({ t: m[0], n: true });
  }
  if (i < s.length) out.push({ t: s.slice(i), n: false });
  return out;
}
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };
// 소리 낼 영어가 길면 문장에서(문장 하나가 길면 쉼표에서) 끊어 잇달아 읽힌다: 컴퓨터 크롬의 구글 목소리는 한 번에 15초쯤에서 끊긴다. 짧은 말은 그대로 한 덩어리
const SAY_MAX = 180;
function sayParts(text) {
  const s = squash(text), out = [];
  if (s.length <= SAY_MAX) return [s];
  for (const t of s.split(/(?<=[.?!]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/).flatMap(x => (x.length > SAY_MAX ? x.split(/(?<=[,;:])\s+/) : [x]))) {
    const last = out[out.length - 1];
    if (last && last.length + t.length < SAY_MAX) out[out.length - 1] = last + ' ' + t; else out.push(t);
  }
  return out;
}
