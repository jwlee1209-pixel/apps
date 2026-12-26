// ───────────────────────── 한국 사람이 자주 틀리는 소리: 맞는 가나 → 틀리게 말했을 때의 가나 ─────────────────────────
// 문장마다 이 꼴들을 만들어 두고, 인식기에게 ‘들은 소리가 맞는 가나와 틀린 가나 가운데 어느 쪽에 가까운지’ 묻는다(기준값은 src/data/gate.js)
const DAK = { が: 'か', ぎ: 'き', ぐ: 'く', げ: 'け', ご: 'こ', だ: 'た', で: 'て', ど: 'と', ば: 'ぱ', び: 'ぴ', ぶ: 'ぷ', べ: 'ぺ', ぼ: 'ぽ', じ: 'ち' };
const ZA = { ざ: 'じゃ', ず: 'じゅ', ぜ: 'じぇ', ぞ: 'じょ', づ: 'じゅ' };
const SLIP = {
  long: { name: '긴소리', tip: '긴소리는 한 박을 더 끌어요. 손가락으로 박을 세면서 말해 보세요.' },
  soku: { name: 'っ(막는 소리)', tip: 'っ에서 숨을 한 박 막았다가 다음 소리를 내요.' },
  dak: { name: '첫소리 탁음', tip: '목을 먼저 울린 채로 시작해요. 앞에 ‘으’를 아주 짧게 붙인다고 생각하면 쉬워요.' },
  za: { name: 'ざ·ず·ぜ·ぞ', tip: '혀끝을 윗니 뒤에 가볍게 대고 목을 울려요. ‘자·주·제·조’보다 혀가 앞에 있어요.' },
  tsu: { name: 'つ', tip: '혀끝을 윗니 뒤에 붙였다가 ‘쓰’에 가깝게 터뜨려요. ‘추·츄’가 아니에요.' },
  yoon: { name: '요음', tip: '작은 ゃ·ゅ·ょ는 앞 글자와 한 박에 붙여 말해요.' },
  n: { name: 'ん', tip: 'ん도 한 박이에요. 다음 소리에 이어 붙이지 말고 콧소리로 한 박을 채워요.' },
};
// 낱말 읽기(가나, '+' 있음) → [{ kind, i 틀린 박의 자리(0부터), at 가나에서의 자리, wrong 틀린 가나 }]. first: 숨을 쉬고 시작하는 첫소리인지
function slipsOf(kana, first = true) {
  const src = [...String(kana)], out = [], ms = [];
  // 박마다 원래 글자 자리
  let k = 0;
  while (k < src.length) {
    if (src[k] === '+') { ms.push({ edge: true, a: k, b: k + 1 }); k++; continue; }
    const c = toHira(src[k]), n = src[k + 1] ? toHira(src[k + 1]) : '', two = n && KANA_SMALL.includes(n) && MORA_KO[c + n];
    ms.push({ m: two ? c + n : c, kata: isKata(src[k]) && src[k] !== 'ー' || src[k] === 'ー', a: k, b: k + (two ? 2 : 1) });
    k += two ? 2 : 1;
  }
  const info = morasOf(kana);
  let i = -1, begin = true;
  for (const x of ms) {
    if (x.edge) continue;
    i++;
    const q = info[i], put = (kind, rep) => { const r = x.kata ? toKata(rep) : rep; out.push({ kind, i, at: x.a, wrong: src.slice(0, x.a).join('') + r + src.slice(x.b).join('') }); };
    if (q.kind === 'long') put('long', '');
    else if (q.kind === 'soku') put('soku', '');
    else if (begin && first && DAK[x.m[0]] && !ZA[x.m]) put('dak', DAK[x.m[0]] + x.m.slice(1));
    if (ZA[x.m]) put('za', ZA[x.m]);
    if (x.m === 'つ') put('tsu', 'ちゅ');
    begin = false;
  }
  return out.map(o => Object.assign(o, { wrong: o.wrong }));
}
// 문장에서 살필 곳: [{ c 덩이, kind, i, right 맞는 가나(낱말), wrong 틀린 가나(낱말), key }]. 조사는 빼고 낱말만
//  덩이마다 숨을 쉴 수 있으므로 첫소리는 모든 덩이에서 본다
//  ‘ん + は·を’ 는 조사까지: 本は 를 이어 말하면 ほな 처럼 들린다
const N_LINK = { は: 'な', を: 'の' };
function sentSlips(s) {
  const out = [];
  s.chunks.forEach((c, ci) => {
    const right = furiKana(c.ja), last = right.slice(-1);
    if (N_LINK[c.jp] && (last === 'ん' || last === 'ン')) out.push({ c: ci, kind: 'n', i: morasOf(right).length - 1, right, wrong: right.slice(0, -1) + (last === 'ン' ? toKata(N_LINK[c.jp]) : N_LINK[c.jp]), eat: true, key: `${ci}n` });      // eat: 조사까지 삼킨 꼴
    for (const x of slipsOf(furiKana(c.ja, true).replace(TE_IRU, '$1+$2'), !/^です/.test(right))) out.push({ c: ci, kind: x.kind, i: x.i, right, wrong: x.wrong.replace(/\+/g, ''), key: `${ci}${x.kind}${x.i}` });
  });
  return out;
}
