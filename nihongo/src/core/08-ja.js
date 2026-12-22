// ───────────────────────── 일본어 활용: 동사(1·2·3그룹)·い형용사·な형용사 ─────────────────────────
// 낱말은 후리가나 표기 그대로('食[た]べる') 바꾼다 — 끝의 가나만 바뀌므로 읽기 표시가 그대로 남는다.
const G1_I = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
const G1_A = { う: 'わ', く: 'か', ぐ: 'が', す: 'さ', つ: 'た', ぬ: 'な', ぶ: 'ば', む: 'ま', る: 'ら' };
const G1_TE = { う: 'って', つ: 'って', る: 'って', む: 'んで', ぶ: 'んで', ぬ: 'んで', く: 'いて', ぐ: 'いで', す: 'して' };
// 활용 이름(화면)과 우리말 풀이 짝(koForms 의 열쇠)
const VERB_FORMS = [
  ['masu', 'ます', '합니다(공손)', 'polite'], ['masen', 'ません', '하지 않습니다', 'politeNeg'],
  ['mashita', 'ました', '했습니다(과거)', 'politePast'], ['masendeshita', 'ませんでした', '하지 않았습니다', 'politePastNeg'],
  ['te', 'て형', '하고·해서', 'te'], ['ta', 'た형', '했다(과거)', 'past'],
  ['nai', 'ない형', '하지 않는다', 'neg'], ['nakatta', 'なかった', '하지 않았다', 'pastNeg'],
  ['tai', 'たい', '하고 싶다', 'want'], ['mashou', 'ましょう', '합시다', 'lets'],
  ['teiru', 'ています', '하고 있습니다', 'prog'], ['dict', '기본형', '한다', 'plain'],
];
const ADJ_FORMS = [
  ['desu', 'です', '합니다', 'polite'], ['neg', '부정', '하지 않습니다', 'politeNeg'],
  ['past', '과거', '했습니다', 'politePast'], ['pastNeg', '과거 부정', '하지 않았습니다', 'politePastNeg'],
  ['te', 'て형', '하고·해서', 'te'], ['mod', '명사 앞', '한 …', 'mod'],
];
// 동사: g 1·2·3. 3그룹은 する(…する)와 来る
function jaVerb(w, g) {
  const end = w.slice(-1), head = w.slice(0, -1);
  let i, a, te;
  if (g === 3 && w.endsWith('する')) { const b = w.slice(0, -2); i = b + 'し'; a = b + 'し'; te = b + 'して'; }
  else if (g === 3) {
    const kanji = w.endsWith('来[く]る'), b = kanji ? w.slice(0, -5) : w.slice(0, -2);
    i = b + (kanji ? '来[き]' : 'き'); a = b + (kanji ? '来[こ]' : 'こ'); te = i + 'て';
  } else if (g === 2) { i = a = head; te = head + 'て'; }
  else {
    i = head + G1_I[end]; a = head + G1_A[end];
    te = head + (/^(行\[い\]く|いく)$/.test(w) ? 'って' : G1_TE[end]);
  }
  const ta = te.replace(/て$/, 'た').replace(/で$/, 'だ');
  const aru = g === 1 && w === 'ある';
  return {
    dict: w, masu: i + 'ます', masen: i + 'ません', mashita: i + 'ました', masendeshita: i + 'ませんでした',
    te, ta, nai: aru ? 'ない' : a + 'ない', nakatta: aru ? 'なかった' : a + 'なかった',
    tai: i + 'たい', mashou: i + 'ましょう', teiru: te + '+います', please: te + 'ください', dont: (aru ? 'ない' : a + 'ない') + 'でください',
  };
}
// 형용사: k 'i'(い형용사)·'na'(な형용사). いい 는 よ- 로 바뀐다
function jaAdj(w, k) {
  if (k === 'i') {
    const b = w === 'いい' ? 'よ' : w.slice(0, -1);
    return { dict: w, desu: w + 'です', neg: b + 'くないです', past: b + 'かったです', pastNeg: b + 'くなかったです', te: b + 'くて', mod: w, adv: b + 'く' };
  }
  return { dict: w, desu: w + 'です', neg: w + 'じゃないです', past: w + 'でした', pastNeg: w + 'じゃなかったです', te: w + 'で', mod: w + 'な', adv: w + 'に' };
}
// 틀리기 쉬운 꼴(보기용): 그룹을 잘못 본 활용, て형 소리를 잘못 바꾼 것, い·な 형용사를 바꿔 쓴 것
const JA_SUF = { masu: 'ます', masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした', tai: 'たい', mashou: 'ましょう', nai: 'ない', nakatta: 'なかった' };
function jaWrong(word, form) {
  const w = word.ja, out = new Set();
  if (word.kind === 'v') {
    const g = word.g, end = w.slice(-1), head = w.slice(0, -1);
    if (g === 2) out.add(jaVerb(w, 1)[form]);                       // 食べります·食べって·食べらない
    if (g === 1 && end === 'る') out.add(jaVerb(w, 2)[form]);       // 帰ます·帰て·帰ない
    if (g === 1 && (form === 'te' || form === 'ta' || form === 'teiru')) {
      const right = jaVerb(w, 1).te;
      for (const alt of ['って', 'んで', 'いて', 'して', 'いで', G1_I[end] + 'て']) {   // 書って·書んで·書きて
        let f = head + alt;
        if (f === right) continue;
        if (form === 'ta') f = f.replace(/て$/, 'た').replace(/で$/, 'だ');
        if (form === 'teiru') f += '+います';
        out.add(f);
      }
    }
    if (g === 1 && JA_SUF[form] && !/^na/.test(form)) out.add(w + JA_SUF[form]);   // 書くます·書くたい
    if (g === 1 && /^na/.test(form) && w !== 'ある') {
      out.add(head + G1_I[end] + JA_SUF[form]);                    // 書きない
      out.add(w + JA_SUF[form]);                                  // 書くない
      if (end === 'う') out.add(head + 'あ' + JA_SUF[form]);       // 買あない
    }
    if (w === 'ある' && /^na/.test(form)) { out.add('あらない'.replace('ない', JA_SUF[form])); out.add('ありない'.replace('ない', JA_SUF[form])); }
    if (g === 3 && w.endsWith('する')) {                          // 勉強するます·勉強さない
      const b = w.slice(0, -2), rest = jaVerb(w, 3)[form].slice(b.length + 1);
      for (const x of ['する', 'さ', 'す']) out.add(b + x + rest);
    }
    if (g === 3 && !w.endsWith('する')) {                         // 来[く]ます·来[き]ない
      const f = jaVerb(w, 3)[form];
      for (const r of ['き', 'く', 'こ']) out.add(f.replace(/来\[[きくこ]\]/, `来[${r}]`).replace(/^[きくこ](?=[^\]])/, r));
    }
  } else if (word.kind === 'i') {
    out.add({ neg: w + 'じゃないです', past: w + 'でした', pastNeg: w + 'じゃなかったです', te: w + 'で', mod: w + 'な' }[form]);   // 高いでした
    if (form === 'neg') out.add(w + 'ません');
    if (form === 'past') out.add(w + 'かったです');
  } else if (word.kind === 'na') {
    const b = /い$/.test(w) ? w.slice(0, -1) : w;                 // きれい → きれくないです
    out.add({ desu: w + 'いです', neg: b + 'くないです', past: b + 'かったです', pastNeg: b + 'くなかったです', te: b + 'くて', mod: w + 'の' }[form]);
    if (form === 'neg' && b !== w) out.add(w + 'くないです');
    if (form === 'mod') out.add(b === w ? w + 'い' : w);
  }
  out.delete(undefined);
  return [...out].filter(x => x && furiKana(x) !== furiKana(jaFormOf(word, form)));
}
const jaFormOf = (word, form) => (word.kind === 'v' ? jaVerb(word.ja, word.g) : jaAdj(word.ja, word.kind))[form];
// 낱말의 활용표: [{ f, name, ja, ko }]
function jaTable(word) {
  if (word.kind === 'v') {
    const ja = jaVerb(word.ja, word.g), ko = koForms(word.ko, 'v');
    return VERB_FORMS.map(([f, name, , kk]) => ({ f, name, ja: ja[f], ko: ko[kk] }));
  }
  if (word.kind === 'i' || word.kind === 'na') {
    const ja = jaAdj(word.ja, word.kind), ko = koForms(word.ko, 'a');
    return ADJ_FORMS.map(([f, name, , kk]) => ({ f, name, ja: ja[f], ko: kk === 'mod' ? ko.mod + ' …' : ko[kk] }));
  }
  return [];
}
const groupName = w => (w.kind === 'v' ? `${w.g}그룹 동사` : w.kind === 'i' ? 'い형용사' : w.kind === 'na' ? 'な형용사' : '');
// 활용 문제를 풀고 나서 보여 줄 규칙 한 줄(활용 이름 form 은 VERB_FORMS·ADJ_FORMS 의 열쇠)
const NA_END = { desu: 'です', neg: 'じゃないです', past: 'でした', pastNeg: 'じゃなかったです', te: 'で' };
const I_END = { neg: 'くないです', past: 'かったです', pastNeg: 'くなかったです', te: 'くて' };
function conjRule(w, form) {
  if (w.kind === 'v') {
    const end = w.kana.slice(-1);
    if (w.g === 3) return w.ja.endsWith('する') ? 'する는 し로 바뀝니다: します·して·しない.' : '来る는 来(き)ます·来(き)て·来(こ)ない처럼 읽기가 바뀝니다.';
    if (form === 'te' || form === 'ta' || form === 'teiru') {
      const tail = form === 'ta' ? ' (た형은 て형의 て를 た로)' : form === 'teiru' ? ' + います' : '';
      if (w.g === 2) return `2그룹: る → て${tail}`;
      return (w.ja.startsWith('行') ? '行く는 예외로 行って' : `1그룹 て형: ${end} → ${G1_TE[end]}`) + tail;
    }
    if (form === 'nai' || form === 'nakatta') {
      const tail = form === 'nakatta' ? ' (과거는 ない → なかった)' : '';
      if (w.ja === 'ある') return 'ある의 부정은 ない(없다)' + tail;
      return (w.g === 2 ? '2그룹: る를 떼고 ない' : `1그룹: 끝소리 ${end} → ${G1_A[end]}${end === 'う' ? '(う는 わ)' : ''}, 그다음 ない`) + tail;
    }
    if (JA_SUF[form]) return w.g === 2 ? `2그룹: る를 떼고 ${JA_SUF[form]}` : `1그룹: 끝소리 ${end} → ${G1_I[end]}, 그다음 ${JA_SUF[form]}`;
    return '';
  }
  if (w.kind === 'i') return ({ desu: '그대로 です', neg: 'い → くないです', past: 'い → かったです', pastNeg: 'い → くなかったです', te: 'い → くて', mod: '명사 앞에는 그대로' }[form] || '') + (w.ja === 'いい' ? ' (いい는 よ로 바뀝니다: よくない·よかった)' : '');
  if (w.kind === 'na') {
    // な형용사는 낱말이 바뀌지 않는다. 헷갈리기 쉬운 い형용사 꼴(보기의 틀린 꼴)과 견준다
    const t = furiText(w.ja);
    return (form === 'mod' ? '명사 앞에서는 낱말 뒤에 な를 붙입니다. い형용사는 붙이지 않고 그대로 씁니다.'
      : NA_END[form] ? `낱말은 그대로 두고 뒤에 ${NA_END[form]}를 붙입니다.` + (I_END[form] ? ` ${I_END[form]}는 い형용사에 쓰는 꼴입니다.` : '') : '')
      + (/い$/.test(t) ? ` ${t}는 い로 끝나도 な형용사입니다.` : '');
  }
  return '';
}
