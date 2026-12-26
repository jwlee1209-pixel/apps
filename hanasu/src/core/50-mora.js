// ───────────────────────── 박(소리 한 칸)·긴소리·높낮이 ─────────────────────────
// 일본어는 글자 하나하나를 같은 길이로 말한다: とうきょう 는 と·う·きょ·う 네 박, ちょっと 는 ちょ·っ·と 세 박
// 가나 읽기에 든 '+' 는 낱말 경계라 박이 아니고, 긴소리로 잇지도 않는다
const VOW_ROWS = { a: 'あかさたなはまやらわがざだばぱぁゃゎ', i: 'いきしちにひみりぎじぢびぴぃゐ', u: 'うくすつぬふむゆるぐずづぶぷぅゅゔ', e: 'えけせてねへめれげぜでべぺぇゑ', o: 'おこそとのほもよろをごぞどぼぽぉょ' };
const VOW_OF = (() => { const m = {}; for (const v in VOW_ROWS) for (const c of VOW_ROWS[v]) m[c] = v; return m; })();
const moraVowel = m => VOW_OF[m.slice(-1)] || '';
// 앞 박을 길게 끄는 박인지: ー, 같은 모음(え+い, お+う 도)
const LONG_BY = { a: 'あ', i: 'い', u: 'う', e: 'えい', o: 'おう' };
// 가나 읽기 → [{ m 히라가나로 고친 박, kind '' · 'long' 긴소리 · 'soku' っ · 'n' ん, w 낱말 경계 뒤의 첫 박인지 }]
function morasOf(kana) {
  const out = [];
  let edge = false;
  for (const [m] of moraSplit(String(kana))) {
    if (m === '+') { edge = true; continue; }
    if (/^[\s、。？！?!.,·]$/.test(m)) continue;
    const p = out[out.length - 1];
    const kind = m === 'っ' ? 'soku' : m === 'ん' ? 'n' : m === 'ー' || (p && !edge && 'あいうえお'.includes(m) && p.kind !== 'n' && p.kind !== 'soku' && p.v && LONG_BY[p.v].includes(m)) ? 'long' : '';
    out.push({ m, kind, v: kind === 'long' ? (p ? p.v : '') : kind ? '' : moraVowel(m), w: edge });
    edge = false;
  }
  return out;
}
const moraCount = kana => morasOf(kana).length;
// 덩이의 소리 나는 가나(조사는 소리대로: は → わ, へ → え, を → お). 조사는 낱말과 잇지 않는다('+')
const JP_SOUND = { は: 'わ', へ: 'え', を: 'お', には: 'にわ', では: 'でわ' };
const chunkSound = c => furiKana(c.ja, true).replace(TE_IRU, '$1+$2') + (c.jp ? '+' + (JP_SOUND[c.jp] || c.jp) : '');
const wordMoras = c => morasOf(furiKana(c.ja, true).replace(TE_IRU, '$1+$2')).length;
// 인사말 끝의 は 도 わ 소리
const greetSound = k => k.replace(/こんにちは/g, 'こんにちわ').replace(/こんばんは/g, 'こんばんわ');
const chunkMoras = c => morasOf(greetSound(chunkSound(c)));
const sentMoras = s => s.chunks.reduce((n, c) => n + chunkMoras(c).length, 0);

// ── 높낮이 ── src/data/accent.js 의 ACCENT: 글 → 덩이마다 박의 높낮이('0111 01110 …', 0 낮음 1 높음). 도구(tools/accent.py)가 단 것이라 틀릴 수 있다
const accentOf = s => {
  const a = typeof ACCENT === 'undefined' ? null : ACCENT[sentText(s)];
  if (!a) return null;
  const cs = a.split(' ');
  return cs.length === s.chunks.length && cs.every((x, i) => x.length === chunkMoras(s.chunks[i]).length) ? cs.map(x => [...x].map(Number)) : null;
};
