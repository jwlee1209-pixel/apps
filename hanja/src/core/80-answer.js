// ───────────────────────── 한글로 적은 답 맞추어 보기 ─────────────────────────
// ‘로/으로’, ‘이에요/예요’를 앞말에 맞춘다
const tailOf = w => { const i = w.charCodeAt(w.length - 1) - 0xac00; return i >= 0 && i < 11172 ? i % 28 : -1; };
const roOf = w => (tailOf(w) > 0 && tailOf(w) !== 8 ? '으로' : '로'), yeyo = w => (tailOf(w) > 0 ? '이에요' : '예요');
const squeeze = s => String(s || '').normalize('NFC').replace(/[\s·,.()/]/g, '');
// 훈의 끝 꼴이 달라도 같은 말로 본다: 배울 = 배우다 = 배운, 밝을 = 밝다 = 밝은, 공경 = 공경할. 이름씨(물·바다)는 그대로여야 한다
const openEnd = t => t.slice(0, -1) + String.fromCharCode(t.charCodeAt(t.length - 1) - tailOf(t));
const hunBase = t => (/[을은]$/.test(t) && t.length > 1 && tailOf(t.slice(0, -1)) > 0 ? t.slice(0, -1) : [4, 8].includes(tailOf(t)) ? openEnd(t) : null);
function sameForm(ref, inp) {
  if (ref === inp) return true; if (!inp) return false;
  const ha = t => t.replace(/(하는|하다|할|한|함)$/, ''); if (ha(ref).length > 1 && ha(ref) === ha(inp)) return true;
  const r = hunBase(ref); if (r === null) return false;
  if (/(는|다)$/.test(inp) && inp.length > 1) { const x = inp.slice(0, -1); return x === r || x === ref; }
  return hunBase(inp) === r && (ref.length > 1 || r === '크');
}
// 훈음: { ok, why }. 음과 훈이 같은 읽기에 있어야 맞다
function checkHun(c, input) {
  const o = CH.get(c), t = squeeze(input), main = hunMain(o); if (!t) return { ok: false, why: '' };
  const e = t.slice(-1), h = t.slice(0, -1), same = o.hun.filter(x => x.e === e);
  if (!same.length) return { ok: false, why: o.hun.some(x => x.h.some(y => sameForm(squeeze(y), t))) ? '훈은 맞았어요. 음까지 적어야 해요.' : '' };
  if (!h) return { ok: false, why: '음은 맞았어요. 훈까지 적어야 해요.' };
  for (const x of same) for (const y of x.h) { if (squeeze(y) === h) return { ok: true, why: '' }; if (sameForm(squeeze(y), h)) return { ok: true, why: `시험에는 ‘${main}’${roOf(main)} 적으세요.` }; }
  if (o.note && squeeze(o.note).includes(h) && h.length > 1) return { ok: true, why: `뜻은 맞아요. 대표 훈음은 ‘${main}’${yeyo(main)}.` };
  return { ok: false, why: '음은 맞았어요. 훈이 달라요.' };
}
// 독음: 사전의 소리(두음법칙이 들어간 꼴). 두음법칙을 빠뜨리면 틀린 것으로 하고 까닭을 알려 준다
function checkEum(w, input) {
  const x = WMAP.get(w) || IDMAP.get(w), t = squeeze(input); if (!x || !t) return { ok: false, why: '' };
  if (t === x.s || (x.alt || []).includes(t)) return { ok: true, why: '' };
  if (initialForm(t[0]) + t.slice(1) === x.s) return { ok: false, why: `낱말의 첫소리는 두음법칙에 따라 ‘${x.s}’${roOf(x.s)} 적어요.` };
  return { ok: false, why: '' };
}
