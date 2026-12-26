// ───────────────────────── 글로만 채점하기(브라우저 인식기) ─────────────────────────
// 브라우저 인식기는 들린 글만 준다 → 한자를 읽기로 바꿔 박 단위로 맞춰 본다. 인식기가 문맥으로 고쳐 적은 실수는 잡지 못한다(그래서 앱 안 인식기를 먼저 쓴다)
const READ = (() => { let m = null; return () => { if (m) return m; m = new Map(); const put = ja => { const t = furiText(ja).replace(/\+/g, ''); if (hasKanji(t) && !m.has(t)) m.set(t, furiKana(ja)); }; for (const s of SENTS) for (const c of s.chunks) put(c.ja); for (const w of WORDS) put(w.ja); return m; }; })();
const DIGIT_KANA = { 0: 'ゼロ', 1: 'いち', 2: 'に', 3: 'さん', 4: 'よん', 5: 'ご', 6: 'ろく', 7: 'なな', 8: 'はち', 9: 'きゅう', 10: 'じゅう' };
// 들린 글 → 가나. own: 이 문장의 덩이들(다른 표기까지)
function heardKana(text, own = []) {
  let s = String(text).normalize('NFKC').replace(/[\s、。,.!?！？「」・~〜]/g, ''); const D = new Map(READ()), out = [];
  for (const c of own) for (const w of spellsOf(c)) if (/[^ぁ-ゖァ-ヺー]/.test(w)) D.set(w, furiKana(c.ja));
  const keys = [...D.keys()].sort((a, b) => b.length - a.length); s = [...s];
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i).join(''), k = keys.find(x => rest.startsWith(x)), n = /^\d+/.exec(rest);
    if (k) { out.push(D.get(k)); i += [...k].length; } else if (n) { out.push(DIGIT_KANA[+n[0]] || [...n[0]].map(d => DIGIT_KANA[d]).join('')); i += n[0].length; } else out.push(s[i++]);
  }
  return out.join('');
}
const SAME_SOUND = { は: 'わ', へ: 'え', を: 'お', ぢ: 'じ', づ: 'ず' };
// 소리 칸: 긴소리는 앞 모음의 글자로 고치고(とう → と·お), 적힌 글자도 함께 둔다. 낱말이 갈리는 곳을 들린 글에서는 알 수 없어 둘 가운데 하나만 같아도 같은 소리로 본다
const VOWEL_KANA = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' };
const soundTok = q => { const r = SAME_SOUND[q.m] || q.m; return q.kind === 'long' ? [VOWEL_KANA[q.v] || r, r] : [r, r]; };
const soundTokens = kana => morasOf(kana).map(soundTok);
const sameTok = (x, y) => x[0] === y[0] || x[1] === y[1] && x[1] !== 'ー';
const softPair = (a, b) => { const f = m => { for (const k in DAK) if (m[0] === k) return DAK[k] + m.slice(1); return m; }; return f(a) === f(b) || (ZA[a] || a) === (ZA[b] || b) || (a === 'つ' && b === 'ちゅ') || (b === 'つ' && a === 'ちゅ'); };
// 두 소리 줄 맞추기 → a 의 칸마다 { to: 맞은 b 의 칸 또는 -1, ok }, 끼어든 b 의 칸들
function alignSound(a, b) {
  const n = a.length, m = b.length, C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), sub = (x, y) => (sameTok(x, y) ? 0 : softPair(x[0], y[0]) ? 0.5 : 1.1);
  for (let i = 1; i <= n; i++) C[i][0] = i; for (let j = 1; j <= m; j++) C[0][j] = j * 0.8;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) C[i][j] = Math.min(C[i - 1][j - 1] + sub(a[i - 1], b[j - 1]), C[i - 1][j] + 1, C[i][j - 1] + 0.8);
  const at = a.map(() => ({ to: -1, ok: false })), extra = []; let i = n, j = m;
  while (i || j) {
    if (i && j && Math.abs(C[i][j] - C[i - 1][j - 1] - sub(a[i - 1], b[j - 1])) < 1e-9) { at[i - 1] = { to: j - 1, ok: sameTok(a[i - 1], b[j - 1]) }; i--; j--; } else if (i && Math.abs(C[i][j] - C[i - 1][j] - 1) < 1e-9) i--; else { extra.push([i, j - 1]); j--; }
  }
  return { at, extra, cost: C[n][m] };
}
// alts 들린 글 후보들 → judgeOf 와 같은 꼴의 결과(가장 잘 맞는 후보로)
function judgeText(T, alts, strict = 1) {
  const cs = T.s.chunks.slice(T.a, T.b + 1), list = (Array.isArray(alts) ? alts : [alts]).map(x => String(x || '').trim()).filter(Boolean);
  if (!list.length) return { heard: '', chunks: cs.map(() => ({ st: 'miss', slips: [], jp: '', heard: '' })), tips: [], score: 0, good: false, unsure: true, verdict: '말소리가 없었어요', raw: null };
  const want = [], who = []; cs.forEach((c, i) => { const w = wordMoras(c); chunkMoras(c).forEach((q, k) => { want.push(soundTok(q)); who.push([i, k < w ? 'w' : 'p', k, q]); }); });
  let best = null; for (const t of list) { const got = soundTokens(heardKana(t, cs)), al = alignSound(want, got); if (!best || al.cost < best.al.cost) best = { t, got, al }; }
  const { got, al } = best, rows = cs.map((c, i) => {
    const x = { st: 'ok', slips: [], jp: '', heard: '', w: 0 }, W = [], P = []; who.forEach(([ci, part, k, q], n) => { if (ci !== i) return; (part === 'w' ? W : P).push({ k, q, n, a: al.at[n] }); }); x.w = W.length + P.length;
    const hit = W.filter(y => y.a.ok).length, off = W.filter(y => !y.a.ok), first = who.findIndex(y => y[0] === i), extra = al.extra.filter(([p]) => p > first && p < first + W.length).length;
    const slip = off.map(({ k, q, a }) => { const g = a.to < 0 ? '' : got[a.to][0]; return !g && q.kind === 'long' ? 'long' : !g && q.kind === 'soku' ? 'soku' : g && ZA[q.m] && ZA[q.m] === g ? 'za' : g && q.m === 'つ' && g === 'ちゅ' ? 'tsu' : g && !k && softPair(q.m, g) ? 'dak' : ''; });
    if (off.length && slip.every(Boolean) && hit) x.slips = off.map((y, z) => ({ i: y.k, kind: slip[z], key: `${i}${slip[z]}${y.k}`, right: furiKana(cs[i].ja) }));
    else { const v = hit ? (hit + slip.filter(Boolean).length * 0.5) / Math.max(1, W.length) : 0; x.st = v >= 0.99 && extra < 2 ? 'ok' : v >= 0.6 ? 'near' : v > 0.2 ? 'sub' : 'miss'; }
    if (x.st !== 'miss' && P.length && !P.every(y => y.a.ok)) { const g = P.map(y => (y.a.to < 0 ? '' : got[y.a.to][0])).join(''), by = [...JP_ONE, 'へ', 'から', 'まで', 'より'].find(p => soundTokens(p).map(t => t[0]).join('') === g); x.jp = by || (g ? '?' : '-'); x.jpOnly = x.st === 'ok'; if (x.jpOnly) x.st = 'sub'; }
    if (x.st !== 'ok') { const idx = [...W, ...P].map(y => y.a.to).filter(v => v >= 0); x.heard = idx.length ? got.slice(Math.min(...idx), Math.max(...idx) + 1).map(t => t[1]).join('') : ''; }
    return x;
  });
  return scoreRows(T, cs, rows, best.t, null);
}
