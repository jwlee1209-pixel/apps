// ───────────────────────── 나란히 문장: 덩이·조사·서술어 ─────────────────────────
// 표기: 덩이를 ' · ' 로 나누고, 덩이는 '일본어/우리말', 조사는 '|' 뒤('学校[がっこう]|で/학교|에서').
//  · 우리말 조사가 괄호면 흔히 빠지는 말('駅[えき]|の/역|(의)')
//  · 덩이 앞 '*' 는 가운데 서술어(安[やす]くて/싸고). 끝 덩이는 조사가 없으면 서술어
//  · ' # 풀이' 는 문장에 붙는 설명
// 우리말 조사는 앞말 받침에 맞게 고친다(을/를·이/가…)
function parseSent(src) {
  const cut = src.indexOf(' # ');
  const body = cut < 0 ? src : src.slice(0, cut), note = cut < 0 ? '' : src.slice(cut + 3).trim();
  const chunks = body.trim().split(/\s+·\s+/).map(c => {
    let pred = false;
    if (c[0] === '*') { pred = true; c = c.slice(1); }
    const sl = c.indexOf('/');
    const J = sl < 0 ? c : c.slice(0, sl), K = sl < 0 ? '' : c.slice(sl + 1);
    const [ja, jp = ''] = J.split('|');
    const [ko, kp0 = ''] = K.split('|');
    const kp = kp0 && kp0[0] !== '(' ? josa(ko, kp0) : kp0;
    return { ja, jp, ko, kp, pred };
  });
  const last = chunks[chunks.length - 1];
  if (!last.jp) last.pred = true;
  return { src, chunks, note };
}
const sentJa = s => s.chunks.map(c => c.ja + c.jp).join('');                    // 후리가나 표기
const sentText = s => furiText(sentJa(s));                                       // 화면 글자
const sentKo = s => s.chunks.map(c => c.ko + (c.kp && c.kp[0] !== '(' ? c.kp : '')).join(' ').replace(/\s+/g, ' ').trim();
// 덩이 한글 소리: 낱말 + 조사(は·へ 는 와·에)
const TE_IRU = /([てで])(い[まるたなけ])/g;
// 낱말과 조사를 이어서 읽되(っ·ん 받침이 조사 앞에서도 맞게) '+' 로 나눠 긴소리로 합치지 않는다. 조사 は·へ 는 わ·え 소리
const chunkYomi = c => kanaHangul(furiKana(c.ja, true).replace(TE_IRU, '$1+$2') + (c.jp ? '+' + c.jp.replace(/は/g, 'わ').replace(/へ/g, 'え') : '')).trim();
const sentSpeak = s => s.chunks.map(c => furiSpeak(c.ja) + c.jp).join('');

// 일본어 조사 → 우리말 조사(흔한 짝). 여기에 없으면 '주의할 짝'
const PARTICLE_KO = {
  は: ['은', '는'], が: ['이', '가', '께서'], を: ['을', '를'], に: ['에', '에게', '한테', '께', '에다', '로', '으로'], で: ['에서', '로', '으로'],
  へ: ['로', '으로', '에'], と: ['와', '과', '하고', '랑', '이랑', '라고', '이라고', '고'], も: ['도'], の: ['의'],
  から: ['부터', '에서', '에게서', '한테서', '니까', '으니까'], まで: ['까지'], より: ['보다'], や: ['나', '이나', '랑', '이랑'], か: ['까', '나', '이나'],
};
// 우리말 조사가 흔한 짝인가(끝이 같으면 — '에는'·'에도' 처럼 겹친 것도)
function particleOk(jp, kp) {
  if (!jp) return true;
  if (!kp || kp[0] === '(') return true;
  const last = PARTICLE_KO[jp] ? jp : jp.length > 1 && PARTICLE_KO[jp.slice(-1)] ? jp.slice(-1) : jp;
  const list = PARTICLE_KO[last];
  if (!list) return true;
  return list.some(x => kp === x || kp.endsWith(x));
}
const isPitfall = c => !!c.jp && !particleOk(c.jp, c.kp);
// 주의할 짝 풀이(문장에 풀이가 없을 때)
function pitfallNote(c) {
  const k = c.kp;
  if (c.jp === 'に' && /^(을|를)$/.test(k)) return '우리말은 ‘을/를’이지만 일본어는 に: 乗る(타다)·会う(만나다)는 に를 씁니다.';
  if (c.jp === 'に' && /^(이|가)$/.test(k)) return '‘~이/가 되다’는 일본어로 ~になる.';
  if (c.jp === 'に' && /하러$/.test(k)) return '‘~하러 가다’는 ~に行く.';
  if (c.jp === 'が' && /^(을|를)$/.test(k)) return '좋아하다·싫어하다·잘하다·알다처럼 마음과 능력의 대상은 が로 받습니다.';
  if (c.jp === 'を' && /에서$/.test(k)) return '내리는 탈것·떠나는 곳은 を: 電車を降りる(전철에서 내리다), 家を出る(집을 나서다).';
  if (c.jp === 'を' && /^에$/.test(k)) return '風邪をひく(감기에 걸리다)처럼 통째로 외우는 말입니다.';
  return `우리말 ‘${k}’ 자리에 일본어는 ${c.jp}를 씁니다.`;
}
