// ───────────────────────── 인식기에게 물어볼 것: 다른 표기·견줄 조사·자주 틀리는 소리 ─────────────────────────
// 인식기는 같은 말도 여러 표기로 적는다(いす·椅子·イス). 목표 글을 그 가운데 인식기가 잘 적는 표기로 맞춰야 점수가 깎이지 않는다
const SPELL = {
  いす: ['椅子', 'イス'], ください: ['下さい'], おいしい: ['美味しい'], きれい: ['綺麗', 'キレイ'], 子供: ['子ども'], めがね: ['メガネ', '眼鏡'], かばん: ['カバン', '鞄'], いただきます: ['頂きます'], ありがとう: ['有難う'],
  やさしい: ['優しい', '易しい'], トイレ: ['といれ'], 一つ: ['ひとつ', '1つ'], 九時: ['9時'], 六時: ['6時'], 一時間: ['1時間'], もう一度: ['もう1度'], 卵: ['玉子'], 後ろ: ['うしろ'], 誰: ['だれ'], 何: ['なに'], 会い: ['合い'], 会う: ['合う'], 降り: ['下り'], 早く: ['速く'],
  にぎやか: ['賑やか'], どのくらい: ['どの位'], まっすぐ: ['真っ直ぐ'], ゆっくり: [], はじめまして: ['初めまして'], よろしく: ['宜しく'], 泳ぎ: ['およぎ'], ラーメン: ['拉麺'], 皆さん: ['みなさん'], さようなら: ['さよなら'], 暑い: ['熱い', '厚い'], 撮: ['取', '録'], 夫: [], 妻: [],
};
// 소리가 똑같아 어느 쪽으로 적혀도 맞는 말(인식기가 문맥으로 잘못 고른 것)
const HOMO = { 昨日: ['機能'], 痛い: ['遺体'], 兄: ['アニ'], 姉: ['アネ'], 彼女: [], 風邪: ['風'], 花: ['鼻', 'はな'], 橋: ['箸', '端'], 熱: [], 川: ['皮', '側'], 紙: ['髪', '神'], 国: [], 来: ['着'], 着: ['付'], 書: ['描'] };
const kanaWord = c => furiKana(c.ja);
// 덩이의 낱말 표기들(첫째가 앱에 적힌 것)
function spellsOf(c, more) {
  const t = furiText(c.ja), out = [t], add = x => { if (x && !out.includes(x)) out.push(x); };
  if (more) for (const x of more) add(x);
  for (const D of [SPELL, HOMO]) for (const k in D) if (t.includes(k)) for (const x of D[k]) add(t.replace(k, x));
  add(kanaWord(c));
  return out.slice(0, 7);
}
// 목소리에 읽힐 글: 한자를 그대로 둔다. 가나로 풀면 ‘ははは’(母は)·‘ではしって’(で走って)처럼 は 를 조사로 잘못 끊어 읽기 쉽다
//  읽기가 여럿이라 틀리게 읽을 수 있는 것만 가나로(나란히 일본어의 FURI_SPEAK_KANA + 아래). 何 은 뒤에 で 가 올 때만(なんで 가 아니라 なにで)
const SPEAK_KANA = new Set(['家', '角', '降']);
const speakOf = (ja, jp = '') => furiParse(ja).map(t => (t.r && (FURI_SPEAK_KANA.has(t.b) || SPEAK_KANA.has(t.b) || (t.b === '何' && jp === 'で')) ? t.r : t.b)).join('').replace(/\+/g, '');
// 조사: 바꿔 말하지 않았는지 견줄 것들. に와 へ는 서로 바꿔도 맞다
const JP_ONE = ['は', 'が', 'を', 'に', 'で', 'の', 'と', 'も'];
const JP_SAME = { に: ['へ'], へ: ['に'] };
const jpAlts = c => {
  if (!c.jp) return [];
  if (JP_ONE.includes(c.jp) || c.jp === 'へ') return [...JP_ONE, 'から'].filter(p => p !== c.jp && !(JP_SAME[c.jp] || []).includes(p));
  if (c.jp === 'から') return ['まで', 'に', 'で', 'は', 'が'];
  if (c.jp === 'まで') return ['から', 'に', 'で', 'は', 'も'];
  if (c.jp === 'より') return ['から', 'は', 'が', 'も', 'に'];
  return [];
};
// 문장(또는 a~b 덩이)을 일꾼에게 넘길 꼴로. gate: 문장별 기준(src/data/gate.js), all 이면 기준이 없는 소리까지 모두(기준을 잴 때)
function taskOf(s, { a = 0, b = s.chunks.length - 1, all = false } = {}) {
  const g = gateOf(s), slips = sentSlips(s), chunks = [], meta = [], one = a === b;
  for (let i = a; i <= b; i++) {
    const c = s.chunks[i], mine = slips.filter(x => x.c === i && (all || slipGate(s, x, one) != null));
    chunks.push({ w: spellsOf(c, g && g.w && g.w[i]), jp: c.jp, ps: jpAlts(c), slips: mine.map(x => ({ right: x.right, wrong: x.wrong, eat: !!x.eat })) });
    meta.push({ c: i, slips: mine });
  }
  return { task: { chunks }, meta, s, a, b };
}
// 문장별 기준: { w: { 덩이: [인식기가 잘 적는 다른 표기…] }, s: { 소리 열쇠: 기준값 }, d: { 덩이: 너그럽게 볼 값 } }
const gateOf = s => (typeof GATE === 'undefined' ? null : GATE[sentText(s)] || null);
// one: 덩이 하나만 말했을 때. 앞뒤 말이 없으면 숫자가 달라져 따로 잰 기준(GATE1[덩이 글][소리])으로 본다
const slipGate = (s, x, one = false) => {
  if (one && s.chunks.length > 1) { const g = typeof GATE1 === 'undefined' ? null : GATE1[furiText(s.chunks[x.c].ja).replace(/\+/g, '') + s.chunks[x.c].jp]; return g && g[x.kind + x.i] != null ? g[x.kind + x.i] : null; }
  const g = gateOf(s); return g && g.s && g.s[x.key] != null ? g.s[x.key] : null;
};
