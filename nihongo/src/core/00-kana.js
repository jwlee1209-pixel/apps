// ───────────────────────── 가나: 표·한글 소리·히라가나↔가타카나 ─────────────────────────
// 한글 소리는 처음 배우는 사람이 소리 내기 쉽게 적는다.
//  · か=카·た=타·ぱ=파(거센소리로 통일), つ=츠, す=스
//  · ん은 앞 글자 받침: 다음이 ま·ば·ぱ 행이면 ㅁ(さんぽ 삼포), か·が 행이면 ㅇ(ぎんこう 깅코-), 그 밖은 ㄴ(にほん 니혼)
//  · っ도 받침: 다음이 か행이면 ㄱ(がっこう 각코-), ぱ행이면 ㅂ(きっぷ 킵푸), 그 밖은 ㅅ(きって 킷테)
//  · 긴소리는 '-': せんせい 센세-, ありがとう 아리가토-, コーヒー 코-히-(히라가나 모음 겹침과 가타카나 ー)
//  · 조사 は·へ·を 는 와·에·오
const KANA_ROWS = [
  ['あいうえお', '아이우에오'], ['かきくけこ', '카키쿠케코'], ['さしすせそ', '사시스세소'], ['たちつてと', '타치츠테토'],
  ['なにぬねの', '나니누네노'], ['はひふへほ', '하히후헤호'], ['まみむめも', '마미무메모'], ['や　ゆ　よ', '야　유　요'],
  ['らりるれろ', '라리루레로'], ['わ　　　を', '와　　　오'], ['ん　　　　', '응　　　　'],
];
const KANA_DAKU = [['がぎぐげご', '가기구게고'], ['ざじずぜぞ', '자지즈제조'], ['だぢづでど', '다지즈데도'], ['ばびぶべぼ', '바비부베보'], ['ぱぴぷぺぽ', '파피푸페포']];
const KANA_YOON = ['き캬큐쿄', 'し샤슈쇼', 'ち차추초', 'に냐뉴뇨', 'ひ햐휴효', 'み먀뮤묘', 'り랴류료', 'ぎ갸규교', 'じ자주조', 'び뱌뷰뵤', 'ぴ퍄퓨표']
  .map(s => [...'ゃゅょ'].map((y, i) => [s[0] + y, s[1 + i]]));

const MORA_KO = (() => {
  const m = {};
  for (const [k, v] of [...KANA_ROWS, ...KANA_DAKU]) [...k].forEach((c, i) => { if (c !== '　') m[c] = v[i]; });
  for (const row of KANA_YOON) for (const [k, v] of row) m[k] = v;
  Object.assign(m, {
    ぢゃ: '자', ぢゅ: '주', ぢょ: '조', ゐ: '이', ゑ: '에', ゔ: '부',
    ふぁ: '화', ふぃ: '휘', ふぇ: '훼', ふぉ: '훠', てぃ: '티', でぃ: '디', とぅ: '투', どぅ: '두', うぃ: '위', うぇ: '웨', うぉ: '워',
    しぇ: '셰', じぇ: '제', ちぇ: '체', つぁ: '차', ゔぁ: '바', ゔぃ: '비', ゔぇ: '베', ゔぉ: '보', でゅ: '듀', てゅ: '튜', いぇ: '예', くぁ: '콰', ぐぁ: '과',
    ぁ: '아', ぃ: '이', ぅ: '우', ぇ: '에', ぉ: '오', ゃ: '야', ゅ: '유', ょ: '요', ゎ: '와',
  });
  return m;
})();

// 히라가나(ぁ U+3041 ~ ゖ U+3096) ↔ 가타카나(ァ U+30A1 ~ ヶ U+30F6)
const toHira = s => String(s).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const toKata = s => String(s).replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const isKata = c => /[ァ-ヺー]/.test(c);

const KANA_SMALL = 'ゃゅょぁぃぅぇぉゎ';
// 소리 단위(모라)로 나누기: 'きゃ'·'ふぁ' 는 한 덩이. [히라가나로 바꾼 것, 가타카나였나]
function moraSplit(src) {
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const c = toHira(src[i]), n = src[i + 1] ? toHira(src[i + 1]) : '';
    if (n && KANA_SMALL.includes(n) && MORA_KO[c + n]) { out.push([c + n, isKata(src[i])]); i++; }
    else out.push([c, isKata(src[i])]);
  }
  return out;
}
const KANA_K = 'かきくけこがぎぐげご', KANA_P = 'ぱぴぷぺぽばびぶべぼ', KANA_M = 'まみむめも';
const kanaCons = m => (KANA_K.includes(m[0]) ? 'k' : KANA_P.includes(m[0]) ? 'p' : KANA_M.includes(m[0]) ? 'm' : 'x');
// 한글 음절의 모음(긴소리 판단용)
function koVowel(ch) {
  const c = ch.charCodeAt(0) - 0xAC00;
  if (c < 0 || c > 11171) return '';
  const j = Math.floor((c % 588) / 28);
  return [0, 2, 9].includes(j) ? 'a' : [5, 7, 15].includes(j) ? 'e' : [8, 12, 14].includes(j) ? 'o' : [13, 17, 18].includes(j) ? 'u' : 'i';
}
const KANA_LONG = { a: 'あ', i: 'い', u: 'う', e: 'いえ', o: 'うお' };
const KANA_PUNCT = { '、': ', ', '。': '. ', '？': '? ', '！': '! ', '・': '·', '　': ' ', '〜': '~' };

// 가나 → 한글 소리. particle: 조사 덩이(は·へ → 와·에), verb: 동사 기본형(끝 う 를 긴소리로 합치지 않는다: おもう 오모우)
// '+' 는 낱말 경계(て+います 테이마스 — 긴소리로 합치지 않음)
function kanaHangul(src, { particle = false, verb = false } = {}) {
  const s = String(src).replace(/こんにちは/g, 'こんにちわ').replace(/こんばんは/g, 'こんばんわ');
  const ms = moraSplit(s), out = [];
  let lastV = '', soku = false, nasal = false;
  const attach = j => {
    const i = out.length - 1;
    if (i >= 0 && koJong(out[i]) === 0) { out[i] = koWithJong(out[i], j); return true; }
    return false;
  };
  // 앞의 ん·っ 를 다음 소리를 보고 받침으로
  const flush = next => {
    if (nasal) {
      const c = next ? kanaCons(next) : 'x';
      if (!attach(c === 'p' || c === 'm' ? 'ㅁ' : c === 'k' ? 'ㅇ' : 'ㄴ')) out.push('응');
      nasal = false;
    }
    if (soku) {
      if (next) { const c = kanaCons(next); attach(c === 'k' ? 'ㄱ' : c === 'p' && 'ぱぴぷぺぽ'.includes(next[0]) ? 'ㅂ' : 'ㅅ'); }
      soku = false;
    }
  };
  for (let i = 0; i < ms.length; i++) {
    const [m, kata] = ms[i];
    if (m === '+') { lastV = ''; continue; }
    if (m === 'っ') { soku = true; continue; }
    if (m === 'ん') { if (nasal || soku) flush(m); nasal = true; lastV = ''; continue; }
    if (m === 'ー') { flush(null); out.push('-'); continue; }
    const ko = particle && !kata && m === 'は' ? '와' : particle && !kata && m === 'へ' ? '에' : MORA_KO[m];
    if (!ko) { flush(null); out.push(KANA_PUNCT[m] != null ? KANA_PUNCT[m] : m); lastV = ''; continue; }
    if (!kata && !soku && !nasal && lastV && 'あいうえお'.includes(m) && KANA_LONG[lastV].includes(m) && !(verb && i === ms.length - 1)) {
      out.push('-'); lastV = ''; continue;
    }
    flush(m);
    out.push(ko);
    lastV = koVowel(ko);
  }
  flush(null);
  return out.join('').trim();
}
// 가나 한 글자(표·퀴즈): ん 은 '응'
const kanaSound = k => MORA_KO[toHira(k)] || kanaHangul(k);
// 표·퀴즈에 쓰는 가나 목록: [{ k, ko, set: 'basic'|'daku'|'yoon' }] (히라가나)
const KANA_LIST = (() => {
  const out = [];
  for (const [k, v] of KANA_ROWS) [...k].forEach((c, i) => { if (c !== '　') out.push({ k: c, ko: v[i], set: 'basic' }); });
  for (const [k, v] of KANA_DAKU) [...k].forEach((c, i) => out.push({ k: c, ko: v[i], set: 'daku' }));
  for (const row of KANA_YOON) for (const [k, v] of row) out.push({ k, ko: v, set: 'yoon' });
  return out;
})();
// 가나를 익히는 묶음(하루에 한 묶음): 히라가나 기본 → 탁음 → 요음 → 가타카나 기본 → 탁음 → 요음
const KANA_GROUPS = (() => {
  const g = [];
  const rows = (list, kata) => list.map(([k]) => [...k].filter(c => c !== '　').map(c => (kata ? toKata(c) : c)));
  const add = (name, ks) => g.push({ name, ks });
  for (const kata of [false, true]) {
    const nm = kata ? '가타카나' : '히라가나';
    const t = kata ? ['ア·カ행', 'サ·タ행', 'ナ·ハ행', 'マ·ヤ행', 'ラ·ワ·ン', '탁음 ガ·ザ·ダ', '탁음 バ·パ'] : ['あ·か행', 'さ·た행', 'な·は행', 'ま·や행', 'ら·わ·ん', '탁음 が·ざ·だ', '탁음 ば·ぱ'];
    const basic = rows(KANA_ROWS, kata), daku = rows(KANA_DAKU, kata);
    add(`${nm} ${t[0]}`, [...basic[0], ...basic[1]]);
    add(`${nm} ${t[1]}`, [...basic[2], ...basic[3]]);
    add(`${nm} ${t[2]}`, [...basic[4], ...basic[5]]);
    add(`${nm} ${t[3]}`, [...basic[6], ...basic[7]]);
    add(`${nm} ${t[4]}`, [...basic[8], ...basic[9], ...basic[10]]);
    add(`${nm} ${t[5]}`, [...daku[0], ...daku[1], ...daku[2]]);
    add(`${nm} ${t[6]}`, [...daku[3], ...daku[4]]);
    const yo = KANA_YOON.map(r => r.map(([k]) => (kata ? toKata(k) : k)));
    add(`${nm} 요음 ①`, yo.slice(0, 5).flat());
    add(`${nm} 요음 ②`, yo.slice(5).flat());
  }
  return g;
})();
