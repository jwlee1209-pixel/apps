// ───────────────────────── 후리가나 표기: '学校[がっこう]' ─────────────────────────
// 한자 바로 뒤 [읽기]. '+' 는 낱말 경계(한글 소리에서 긴소리로 합치지 않게, 화면에는 안 보임)
const KANJI_RE = /[㐀-䶿一-鿿々〆ヶ]/;
// [{ b: 글자, r: 읽기(한자 덩이만) }]
function furiParse(s) {
  const out = [];
  let buf = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '[') {
      const j = s.indexOf(']', i);
      if (j < 0) { buf += s.slice(i); break; }
      const r = s.slice(i + 1, j);
      let k = buf.length;
      while (k > 0 && KANJI_RE.test(buf[k - 1])) k--;
      if (k < buf.length) { if (k > 0) out.push({ b: buf.slice(0, k) }); out.push({ b: buf.slice(k), r }); buf = ''; }
      else buf += r;
      i = j;
    } else buf += c;
  }
  if (buf) out.push({ b: buf });
  return out;
}
// 화면 글자(한자 그대로)
const furiText = s => furiParse(s).map(t => t.b).join('').replace(/\+/g, '');
// 읽기(가나만). keep: '+' 남기기(한글 소리용)
const furiKana = (s, keep) => { const k = furiParse(s).map(t => t.r || t.b).join(''); return keep ? k : k.replace(/\+/g, ''); };
const hasKanji = s => KANJI_RE.test(furiText(s));
// 소리 내어 읽을 글: 한 글자 한자·읽기가 여럿인 낱말은 가나로(今日 → きょう), 나머지는 한자 그대로(억양이 자연스럽게)
const FURI_SPEAK_KANA = new Set(['今日', '明日', '昨日', '今年', '上手', '下手', '大人', '一人', '二人', '一日', '風邪', '何時', '一緒', '毎朝', '来年', '去年', '今週']);
const furiSpeak = s => furiParse(s).map(t => (t.r && (t.b.length === 1 || FURI_SPEAK_KANA.has(t.b)) ? t.r : t.b)).join('').replace(/\+/g, '');
