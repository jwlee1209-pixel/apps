// ───────────────────────── 우리말 풀이 활용(먹다 → 먹습니다·먹었습니다·먹고 싶다…) ─────────────────────────
// 표기 'ko': '기본형 해형 [u=으-줄기] [n=부정 기본형,부정 해형] [p=v|a]' (빈칸은 '_')
//  · 해형: 먹다 → 먹어, 가다 → 가, 하다 → 해 — 이것으로 과거(먹었·갔·했)와 '-어서'를 만든다
//  · u=: ㄷ·ㅂ·ㅅ·ㅎ 불규칙의 '으' 앞 줄기(듣다 들으, 춥다 추우, 빨갛다 빨가)
//  · n=: 부정을 다른 말로(있다 → 없다, 알다 → 모르다)
//  · p=: 품사(v 동사·a 형용사). 일본어 品詞와 다를 때(好き → 좋아하다 = 동사)
function koSpec(spec) {
  const toks = String(spec).trim().split(/\s+/).map(t => t.replace(/_/g, ' '));
  const o = { dict: toks[0], hae: toks[1] };
  for (const t of toks.slice(2)) { const i = t.indexOf('='); o[t.slice(0, i)] = t.slice(i + 1); }
  if (o.n) { const [d, h] = o.n.split(','); o.neg = { dict: d, hae: h }; }
  return o;
}
function koForms(spec, pos) {
  const o = typeof spec === 'string' ? koSpec(spec) : spec;
  pos = o.p || pos || 'v';
  const stem = o.dict.slice(0, -1), last = stem.slice(-1), pre = stem.slice(0, -1);
  const j = koJong(last), lStem = j === 8;
  const noL = pre + koWithJong(last, null);                          // ㄹ 탈락(살 → 사)
  const uStem = o.u || (j === 0 ? stem : lStem ? noL : stem + '으');   // '으' 앞 줄기
  const polite = (j === 0 || lStem ? pre + koWithJong(last, 'ㅂ') : stem + '습') + '니다';
  const past = koSetLast(o.hae, 'ㅆ');                                // 먹었·갔·했
  const itda = /(있|없)다$/.test(o.dict);
  const verb = pos === 'v';
  const mod = verb || itda ? (lStem ? noL : stem) + '는' : koSetLast(uStem, 'ㄴ');
  const plain = verb && !itda ? (j === 0 || lStem ? pre + koWithJong(last, 'ㄴ') + '다' : stem + '는다') : o.dict;
  const r = {
    dict: o.dict, plain, polite,
    past: past + '다', politePast: past + '습니다',
    te: stem + '고', teSo: o.hae + '서',
    want: stem + '고 싶다', wantPolite: stem + '고 싶습니다',
    lets: koSetLast(uStem, 'ㅂ') + '시다',
    mod, prog: stem + '고 있습니다',
    please: o.hae + ' 주세요', dont: stem + '지 마세요',
  };
  if (o.neg) {
    const n = koForms({ dict: o.neg.dict, hae: o.neg.hae }, pos);
    Object.assign(r, { neg: n.plain, pastNeg: n.past, politeNeg: n.polite, politePastNeg: n.politePast });
  } else {
    Object.assign(r, { neg: stem + (verb ? '지 않는다' : '지 않다'), pastNeg: stem + '지 않았다', politeNeg: stem + '지 않습니다', politePastNeg: stem + '지 않았습니다' });
  }
  return r;
}
