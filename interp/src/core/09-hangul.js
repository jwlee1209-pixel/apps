// ───────────────────────── 한글 발음: 소리 조각 → 한글 ─────────────────────────
// 글 → 소리 조각은 src/lang/*/07-read.js(규칙), 규칙으로 안 되는 낱말은 07-read-x.js(소리 조각의 표, tools/read.js 가 만든다)
// 소리 조각(한 글자씩): 모음 a e i o u y(ü) O(ö·eu) @(약한 e) A(an) E(in) W(on) · 반모음 j w Y(ɥ) · 자음 p b t d k g f v s z S(ʃ) Z(ʒ) C(ich) X(ach) h m n N(ng) J(ñ·gn) l r T(ts) H(tsch·ch) R(말끝의 -er) q(rr)
const HG_V = { a: 0, e: 5, i: 20, o: 8, u: 13, y: 16, O: 11, '@': 18, A: 0, E: 1, W: 8, R: 4 }, HG_J = { a: 2, e: 7, o: 12, u: 17, O: 11, i: 20, y: 17, '@': 17, A: 2, E: 3, W: 12, R: 6 }, HG_W = { a: 9, e: 15, i: 16, o: 14, E: 10, O: 15, A: 9 };
const HG_ON = { p: 17, b: 7, t: 16, d: 3, k: 15, g: 0, f: 17, v: 7, s: 9, z: 12, S: 9, Z: 12, h: 18, X: 18, C: 18, m: 6, n: 2, J: 2, l: 5, r: 5, q: 5, T: 14, H: 14, N: 11 };
const HG_HARD = { p: 8, t: 4, k: 1 };                       // 된소리(스페인어·불어의 p t k 는 우리 귀에 ㅃ ㄸ ㄲ 로 들린다)
const isV = u => u in HG_V, syl = (on, v, end = 0) => String.fromCharCode(0xac00 + (on * 21 + v) * 28 + end);
// 소리 조각 글 → 한글. o.hard 된소리로, o.rEnd 말끝의 r 을 ‘어’로(독일어)
function toHangul(u, o = {}) {
  const out = [], last = () => out[out.length - 1], openS = () => { const s = last(); return s && s.end === 0 && !s.shut; };
  const put = (on, v, end = 0) => { out.push({ on, v, end }); return last(); };
  const onset = (c, next) => (o.hard && c in HG_HARD && next !== 'r' ? HG_HARD[c] : HG_ON[c]);
  const vow = (on, c) => { const s = put(on, HG_V[c]); if (/[AEW]/.test(c)) s.end = 21; return s; };
  for (let i = 0; i < u.length; i++) {
    const c = u[i], n = u[i + 1] || '', n2 = u[i + 2] || '';
    if (c === '-') { if (last()) last().shut = true; continue; }                                   // 낱말 이음매: 앞 받침으로 붙이지 않는다
    if (isV(c)) { vow(11, c); continue; }
    if (/[jwY]/.test(c)) {
      if (isV(n)) {
        if (c === 'j') { const s = put(11, n === '@' && o.jo || HG_J[n]); if (/[AEW]/.test(n)) s.end = 21; }
        else if (c === 'Y') { if (n === 'i') put(11, 16); else { put(11, 16); vow(11, n); } }
        else if (n in HG_W && !o.wOpen) { const s = put(11, HG_W[n]); if (/[AEW]/.test(n)) s.end = 21; }
        else { put(11, 13); vow(11, n); }
        i++;
      } else if (c === 'j') put(11, last() && last().v === 20 && !last().end ? 17 : 20); else put(11, 13);
      continue;
    }
    if (c === 'N' && isV(n)) { if (openS()) last().end = 21; continue; }                             // jung-e: 융에
    // 자음 + (반모음) + 모음
    const semi = /[jwY]/.test(n) && isV(n2);
    if (isV(n) || semi) {
      if (c === 'l' && openS()) last().end = 8;                                                    // 모음 사이의 l 은 ㄹㄹ
      const on = onset(c, n);
      if (semi) {
        if (n === 'Y' && n2 === 'i') put(on, 16);
        else if (n === 'j' && c === 'J') { const s = put(on, HG_J[n2]); if (/[AEW]/.test(n2)) s.end = 21; }
        else { put(on, n === 'j' ? 20 : n === 'w' ? 13 : 16); vow(11, n2); }
        i += 2; continue;
      }
      const j = c === 'S' ? { a: 2, e: 7, i: 20, o: 12, u: 17, y: 16, O: 11, '@': 17, A: 2, E: 3, W: 12, R: 6 }[n] : c === 'J' ? (n === '@' && o.jo || HG_J[n]) : c === 'Z' && n === '@' ? 13 : HG_V[n];
      const s = put(on, j);
      if (/[AEW]/.test(n)) s.end = 21;
      i++; continue;
    }
    // 모음이 따르지 않는 자음
    if (/[mnN]/.test(c)) { if (openS()) last().end = { m: 16, n: 4, N: 21 }[c]; else put(HG_ON[c], c === 'N' ? 18 : 18); continue; }
    if (c === 'l') { if (openS()) last().end = 8; else put(5, 18); continue; }
    if (c === 'r' || c === 'q') { if (o.rEnd && !n && last() && last().v !== 18 && last().v !== 0 && !last().end) put(11, 4); else put(5, 18); continue; }
    if (o.stop && /[ptkbdg]/.test(c) && openS() && !/[rl]/.test(n)) { last().end = { p: 17, b: 17, t: 19, d: 19, k: 1, g: 1 }[c]; continue; }       // 인도네시아어의 닫는 소리: selamat 슬라맛, tidak 띠닥
    if (/[kp]/.test(c) && openS() && last().v !== 18 && /[tTsdk]/.test(n) && (o.hard || n !== 's')) { last().end = c === 'k' ? 1 : 17; continue; }
    if (c === 'S') { put(9, 17); continue; }
    if (c === 'Z') { put(12, 13); continue; }
    if (c === 'J') { put(2, 17); continue; }
    if (c === 'C') { put(18, 20); continue; }
    if (c === 'H') { put(14, 20); continue; }
    if (c === 'h') continue;
    put(onset(c, n), 18);
  }
  return out.map(s => syl(s.on, s.v, s.end)).join('');
}
// 외국어 글 → 한글로 읽는 소리. 낱말마다 표 → 규칙. 수는 우리말로 읽지 않고 숫자 그대로 둔다(칩과 크게 보기에서 숫자를 보여 주면 된다)
const readMemo = new Map();
// 줄여 붙은 말(j'ai·l'hôtel)과 이어 읽느라 붙은 소리(les z'enfants)는 뒷말의 첫소리가 된다
const soundAll = k => { const m = READ_OPT.pre && READ_OPT.pre.exec(k); return m && k.length > m[0].length ? soundOf(m[1]).replace(/@$/, '') + soundAll(k.slice(m[0].length)) : READ_X[k] && !hasHangul(READ_X[k]) ? READ_X[k] : soundOf(k); };
function readWord(w) {
  const k = w.toLowerCase().normalize('NFC').replace(/[‘’`´]/g, "'").replace(/'$/, '');
  let r = readMemo.get(k);
  if (r === undefined) {
    r = hasHangul(READ_X[k]) ? READ_X[k] : READ_X[k] || !k.includes('-') ? toHangul(soundAll(k), READ_OPT) : k.split('-').filter(Boolean).map(readWord).join('');
    if (readMemo.size > 3000) readMemo.clear();
    readMemo.set(k, r);
  }
  return r;
}
function readFo(text) {
  const s = readJoin(sayNums(String(text || '').replace(/[\u00a0\u202f]/g, ' ')));
  return squash(s.replace(/[\p{L}][\p{L}'’‘-]*/gu, w => (hasHangul(w) ? w : readWord(w))).replace(/[«»„“”"¿¡]/g, '').replace(/\s+([.,?!:;])/g, '$1'));
}
